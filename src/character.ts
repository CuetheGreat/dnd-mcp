import {
  roll4d6DropLowest,
  rollCheck,
  rollDamage,
  type AbilityScoreRollResult,
  type CheckResult,
  type D20RollResult,
  type DamageRollResult,
} from "./dice.js"

export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha"

export interface AbilityScores {
  str: number
  dex: number
  con: number
  int: number
  wis: number
  cha: number
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2)
}

export interface CharacterOptions {
  name: string
  abilityScores: AbilityScores
  maxHP: number
  hp?: number
  ac: number
  proficiencyBonus?: number
  deathSaveSuccesses?: number
  deathSaveFailures?: number
}

interface AttackResult {
  roll: D20RollResult
  targetAC: number
  hit: boolean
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

  constructor(params: CharacterOptions) {
    this.name = params.name
    this.abilityScores = params.abilityScores
    this.maxHP = params.maxHP
    this.hp = params.hp ?? params.maxHP
    this.ac = params.ac
    this.proficiencyBonus = params.proficiencyBonus ?? 2
    this.deathSaveSuccesses = params.deathSaveSuccesses ?? 0
    this.deathSaveFailures = params.deathSaveFailures ?? 0
  }

  /* -- status getters -- */
  isDead(): boolean {
    return this.hp <= 0 && this.deathSaveFailures >= 3
  }

  isUnconscious(): boolean {
    return this.hp <= 0 && this.deathSaveFailures < 3
  }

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

  abilityModifier(ability: Ability): number {
    return abilityModifier(this.abilityScores[ability])
  }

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

  takeDamage(amount: number): number {
    this.hp = Math.max(this.hp - amount, 0)
    return this.hp
  }

  heal(amount: number): number {
    this.hp = Math.min(this.hp + amount, this.maxHP)
    this.deathSaveSuccesses = 0
    this.deathSaveFailures = 0
    return this.hp
  }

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

  static fromJSON(json: CharacterOptions): Character {
    let c = new Character(json)
    return c
  }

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
    }
  }
}
