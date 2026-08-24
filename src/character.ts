/** A stateful player character built on dice.ts's pure mechanics. No MCP/transport imports. */

import {
  roll4d6DropLowest,
  rollCheck,
  rollDamage,
  rollDie,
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

/** Standard 5e proficiency bonus by level: +2 at 1-4, +3 at 5-8, ... +6 at 17-20. */
export function proficiencyBonusForLevel(level: number): number {
  return Math.floor((level - 1) / 4) + 2
}

/** Cumulative XP required to reach a given level (1-20), per the 5e Basic Rules/SRD table. */
const XP_THRESHOLDS: Record<number, number> = {
  1: 0,
  2: 300,
  3: 900,
  4: 2700,
  5: 6500,
  6: 14000,
  7: 23000,
  8: 34000,
  9: 48000,
  10: 64000,
  11: 85000,
  12: 100000,
  13: 120000,
  14: 140000,
  15: 165000,
  16: 195000,
  17: 225000,
  18: 265000,
  19: 305000,
  20: 355000,
}

export function xpThresholdForLevel(level: number): number {
  const threshold = XP_THRESHOLDS[level]
  if (threshold === undefined) {
    throw new Error(`No XP threshold for level ${level} (valid range: 1-20)`)
  }
  return threshold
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
  /**
   * The remaining fields are descriptive only -- set by characterBuilder.ts's SRD-driven
   * creation path, but never read by any mechanic here (rollAbilityCheck/attack still take
   * an explicit `proficient` flag per call). They exist so a character sheet can display
   * what a caller resolved from SRD choice data.
   */
  race?: string
  characterClass?: string
  subclass?: string
  background?: string
  /** The feat granted by the chosen background (e.g. Acolyte -> "Magic Initiate"), if any. */
  backgroundFeat?: string
  /** Defaults to 1. */
  level?: number
  speed?: number
  proficiencies?: string[]
  savingThrowProficiencies?: Ability[]
  equipment?: string[]
  /** Active condition names (e.g. "Prone", "Poisoned") -- tracked, not mechanically enforced. Defaults to []. */
  conditions?: string[]
  /** Feats gained via level-up (e.g. repeated "Ability Score Improvement" picks, "Alert", a Boon at 19). Defaults to []. */
  feats?: string[]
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
  race?: string
  characterClass?: string
  subclass?: string
  background?: string
  backgroundFeat?: string
  level?: number
  speed?: number
  proficiencies?: string[]
  savingThrowProficiencies?: Ability[]
  equipment?: string[]
  conditions: string[]
  feats: string[]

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
    this.race = params.race
    this.characterClass = params.characterClass
    this.subclass = params.subclass
    this.background = params.background
    this.backgroundFeat = params.backgroundFeat
    this.level = params.level
    this.speed = params.speed
    this.proficiencies = params.proficiencies
    this.savingThrowProficiencies = params.savingThrowProficiencies
    this.equipment = params.equipment
    this.conditions = params.conditions ?? []
    this.feats = params.feats ?? []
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
   * `immune` is a third, distinct state from vulnerable/resistant (per the 2024 SRD's own
   * rules text: immunity means no damage of that type at all, not "extra resistant") -- dice
   * are still rolled for narration/transparency, but the total is zeroed afterward.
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
      immune?: boolean
    },
  ): AttackResult {
    const { proficient, advantage, disadvantage, vulnerable, resistant, immune } =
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
    if (damage && immune) {
      damage.total = 0
    }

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

  /**
   * Levels up by one, per the 5e rule: hp max (and current hp) increases by the hit die
   * (rolled, or the fixed average `floor(dieSize / 2) + 1` when `roll: false`) plus the
   * con modifier, and the proficiency bonus is recomputed for the new level. `hitDieSize`
   * is caller-resolved (e.g. from an SRD class's hit die) -- this class stays SRD-agnostic.
   * Throws if already at level 20 (5e's level cap).
   */
  levelUp(
    hitDieSize: number,
    options?: { roll?: boolean },
  ): {
    newLevel: number
    hpGained: number
    newProficiencyBonus: number
    /** XP threshold for the level after this one, or null if already at the level 20 cap. */
    xpForNextLevel: number | null
  } {
    const roll = options?.roll ?? true
    const currentLevel = this.level ?? 1
    if (currentLevel >= 20) {
      throw new Error(`${this.name} is already at the level cap (20).`)
    }
    const newLevel = currentLevel + 1
    const hitDieResult = roll ? rollDie(hitDieSize) : Math.floor(hitDieSize / 2) + 1
    const hpGained = hitDieResult + this.abilityModifier("con")

    this.level = newLevel
    this.maxHP += hpGained
    this.hp += hpGained
    this.proficiencyBonus = proficiencyBonusForLevel(newLevel)

    return {
      newLevel,
      hpGained,
      newProficiencyBonus: this.proficiencyBonus,
      xpForNextLevel: newLevel < 20 ? xpThresholdForLevel(newLevel + 1) : null,
    }
  }

  /** Adds an active condition by name. A no-op if the condition is already present. */
  addCondition(name: string): void {
    if (!this.conditions.includes(name)) {
      this.conditions.push(name)
    }
  }

  /** Removes an active condition by name. A no-op if the condition isn't present. */
  removeCondition(name: string): void {
    this.conditions = this.conditions.filter(c => c !== name)
  }

  /** Records a gained feat by name. Unlike addCondition, this never dedupes -- 5e explicitly allows retaking "Ability Score Improvement" multiple times. */
  addFeat(name: string): void {
    this.feats.push(name)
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
      race: this.race,
      characterClass: this.characterClass,
      subclass: this.subclass,
      background: this.background,
      backgroundFeat: this.backgroundFeat,
      level: this.level,
      speed: this.speed,
      proficiencies: this.proficiencies,
      savingThrowProficiencies: this.savingThrowProficiencies,
      equipment: this.equipment,
      conditions: this.conditions,
      feats: this.feats,
    }
  }
}
