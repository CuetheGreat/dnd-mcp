/** A stateful player character built on dice.ts's pure mechanics. No MCP/transport imports. */

import {
  roll4d6DropLowest,
  rollCheck,
  rollDamage,
  type AbilityScoreRollResult,
  type CheckResult,
  type D20RollResult,
  type DamageRollResult,
} from "./dice.js"

/** The six 5e ability score keys. */
export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha"

export interface AbilityScores {
  str: number
  dex: number
  con: number
  int: number
  wis: number
  cha: number
}

/** Standard 5e ability modifier: floor((score - 10) / 2). */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2)
}

export interface CharacterOptions {
  name: string
  abilityScores: AbilityScores
  maxHP: number
  /** Defaults to maxHP when omitted (a freshly created character starts at full health). */
  hp?: number
  ac: number
  /** Defaults to 2 (the 5e level-1 default) when omitted. */
  proficiencyBonus?: number
  /** Defaults to 0. Only meaningful when restoring an unconscious character from saved data. */
  deathSaveSuccesses?: number
  /** Defaults to 0. Only meaningful when restoring an unconscious character from saved data. */
  deathSaveFailures?: number
  /** Defaults to 0. Only meaningful when restoring a character from saved data. */
  xp?: number
}

/** roll, not a CheckResult -- attack() applies its own hit logic on top of the raw d20 roll (see attack()'s comment). */
interface AttackResult {
  roll: D20RollResult
  targetAC: number
  hit: boolean
  /** null on a miss -- damage is only rolled when the attack actually hits. */
  damage: DamageRollResult | null
}

export class Character {
  name: string
  abilityScores: AbilityScores
  maxHP: number
  hp: number
  ac: number
  proficiencyBonus: number
  deathSaveSuccesses: number
  deathSaveFailures: number
  xp: number

  constructor(params: CharacterOptions) {
    this.name = params.name
    this.abilityScores = params.abilityScores
    this.maxHP = params.maxHP
    this.hp = params.hp ?? params.maxHP
    this.ac = params.ac
    this.proficiencyBonus = params.proficiencyBonus ?? 2
    this.deathSaveSuccesses = params.deathSaveSuccesses ?? 0
    this.deathSaveFailures = params.deathSaveFailures ?? 0
    this.xp = params.xp ?? 0
  }

  /* -- status getters -- */

  /** True once death save failures reach 3. A dead character can no longer roll death saves. */
  isDead(): boolean {
    return this.hp <= 0 && this.deathSaveFailures >= 3
  }

  /** True at 0 hp, as long as the character hasn't accumulated 3 death save failures yet. */
  isUnconscious(): boolean {
    return this.hp <= 0 && this.deathSaveFailures < 3
  }

  /**
   * Rolls a flat d20 death saving throw (DC 10, no modifiers -- 5e death saves never get one).
   * A nat 20 revives the character to 1 hp and resets both counters, rather than just
   * counting as an extra success. A nat 1 counts as two failures. Both counters cap at 3.
   * Throws if the character isn't currently unconscious, or is already dead.
   */
  rollDeathSave(): void {
    if (this.isDead()) {
      throw new Error(`${this.name} is dead and cannot make death saves.`)
    }
    if (!this.isUnconscious()) {
      throw new Error(
        `${this.name} is not unconscious and cannot make death saves.`,
      )
    }
    const result = rollCheck(10)
    if (result.roll.isCriticalHit) {
      this.hp = 1
      this.deathSaveSuccesses = 0
      this.deathSaveFailures = 0
    } else if (result.roll.isCriticalMiss) {
      this.deathSaveFailures = Math.min(this.deathSaveFailures + 2, 3)
    } else if (result.success) {
      this.deathSaveSuccesses = Math.min(this.deathSaveSuccesses + 1, 3)
    } else {
      this.deathSaveFailures = Math.min(this.deathSaveFailures + 1, 3)
    }
  }

  /** The modifier for one of this character's stored ability scores. */
  abilityModifier(ability: Ability): number {
    return abilityModifier(this.abilityScores[ability])
  }

  /**
   * Rolls a d20 ability check or saving throw (the same underlying mechanic in 5e) using this
   * character's stored modifier, adding the proficiency bonus only when `proficient` is set.
   */
  rollAbilityCheck(
    ability: Ability,
    dc: number,
    options?: {
      proficient?: boolean
      advantage?: boolean
      disadvantage?: boolean
    },
  ): CheckResult {
    const { proficient, advantage, disadvantage } = options ?? {}
    let modifier = this.abilityModifier(ability)
    if (proficient) {
      modifier += this.proficiencyBonus
    }
    const result = rollCheck(dc, { modifier, advantage, disadvantage })
    return result
  }

  /**
   * Rolls an attack against a target AC using this character's stored modifier. Unlike
   * rollAbilityCheck, this applies 5e's hit-override rule: a natural 20 always hits and a
   * natural 1 always misses, regardless of the numeric total vs. AC. Damage is only rolled
   * on a hit, with the crit flag passed through so a crit doubles the dice (not the modifier).
   */
  attack(
    ability: Ability,
    damageNotation: string,
    targetAC: number,
    options?: {
      proficient?: boolean
      advantage?: boolean
      disadvantage?: boolean
      vulnerable?: boolean
      resistant?: boolean
    },
  ): AttackResult {
    const { proficient, advantage, disadvantage, vulnerable, resistant } =
      options ?? {}
    let modifier =
      this.abilityModifier(ability) + (proficient ? this.proficiencyBonus : 0)
    const check = rollCheck(targetAC, { modifier, advantage, disadvantage })
    const hit =
      check.roll.isCriticalHit || (check.success && !check.roll.isCriticalMiss)
    const damage = hit
      ? rollDamage(
          damageNotation,
          check.roll.isCriticalHit,
          vulnerable,
          resistant,
        )
      : null

    return { roll: check.roll, targetAC, hit, damage }
  }

  /** Reduces hp, clamped at 0. Returns the resulting hp. */
  takeDamage(amount: number): number {
    this.hp = Math.max(this.hp - amount, 0)
    return this.hp
  }

  /**
   * Increases hp, clamped at maxHP. Also clears both death save counters, since regaining
   * any hp -- even 1 -- ends the dying state in 5e. Returns the resulting hp.
   */
  heal(amount: number): number {
    this.hp = Math.min(this.hp + amount, this.maxHP)
    this.deathSaveSuccesses = 0
    this.deathSaveFailures = 0
    return this.hp
  }

  /** Rolls a full set of 4d6-drop-lowest ability scores, one per ability. */
  static rollAbilityScores(): Record<Ability, AbilityScoreRollResult> {
    const abilities: Ability[] = ["str", "dex", "con", "int", "wis", "cha"]
    const scores: Record<Ability, AbilityScoreRollResult> = {} as Record<
      Ability,
      AbilityScoreRollResult
    >
    for (const ability of abilities) {
      scores[ability] = roll4d6DropLowest()
    }

    return scores
  }

  /** Reconstructs a Character from the plain data produced by toJSON(). */
  static fromJSON(json: CharacterOptions): Character {
    let c = new Character(json)
    return c
  }

  /** Plain-data snapshot of this character, suitable for JSON.stringify and characterStore.ts. */
  toJSON(): CharacterOptions {
    return {
      name: this.name,
      abilityScores: this.abilityScores,
      maxHP: this.maxHP,
      hp: this.hp,
      ac: this.ac,
      proficiencyBonus: this.proficiencyBonus,
      deathSaveSuccesses: this.deathSaveSuccesses,
      deathSaveFailures: this.deathSaveFailures,
      xp: this.xp,
    }
  }
}
