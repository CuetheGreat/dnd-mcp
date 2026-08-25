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

/**
 * An active condition on a Character. `level` is only meaningful for "Exhaustion" (1-6, the 2024
 * PHB's cumulative model). `roundsRemaining` is an optional duration, decremented by
 * `tickConditions()`; omitted means indefinite (until explicitly removed).
 */
export interface Condition {
  name: string
  level?: number
  roundsRemaining?: number
}

/** Per-condition self-side effects on ability checks/attacks/saves, keyed by condition name. */
interface ConditionEffect {
  disadvantageOnAbilityChecks?: boolean
  disadvantageOnAttacks?: boolean
  advantageOnAttacks?: boolean
  disadvantageOnDexSaves?: boolean
  autoFailStrDexSaves?: boolean
  incapacitated?: boolean
}

/**
 * Built from `srd/conditions/*.json`'s cached 2014 SRD text (the mechanical text -- advantage/
 * disadvantage roles, auto-fail saves -- is materially unchanged from the 2024 rules). Frightened
 * is deliberately absent: its only effects are conditioned on the fear source being within line of
 * sight, which this class can't evaluate, so it stays tracked-only. Charmed and Deafened are
 * likewise tracked-only (see `character_add_condition`'s description).
 */
const CONDITION_EFFECTS: Record<string, ConditionEffect> = {
  Poisoned: { disadvantageOnAbilityChecks: true, disadvantageOnAttacks: true },
  Restrained: { disadvantageOnAttacks: true, disadvantageOnDexSaves: true },
  Prone: { disadvantageOnAttacks: true },
  Blinded: { disadvantageOnAttacks: true },
  Invisible: { advantageOnAttacks: true },
  Incapacitated: { incapacitated: true },
  Paralyzed: { autoFailStrDexSaves: true, incapacitated: true },
  Petrified: { autoFailStrDexSaves: true, incapacitated: true },
  Stunned: { autoFailStrDexSaves: true, incapacitated: true },
  Unconscious: { autoFailStrDexSaves: true, incapacitated: true },
}

/** Per-condition effects on an attacker targeting a creature with this condition. */
interface TargetConditionEffect {
  attackerAdvantage?: boolean
  attackerDisadvantage?: boolean
  /** Only Paralyzed/Unconscious carry this per the cached SRD text -- Petrified/Stunned grant advantage only. */
  autoCritWithinFiveFeet?: boolean
}

/** Prone isn't listed here -- its advantage/disadvantage depends on range, handled directly in attack(). */
const TARGET_CONDITION_EFFECTS: Record<string, TargetConditionEffect> = {
  Blinded: { attackerAdvantage: true },
  Restrained: { attackerAdvantage: true },
  Petrified: { attackerAdvantage: true },
  Stunned: { attackerAdvantage: true },
  Paralyzed: { attackerAdvantage: true, autoCritWithinFiveFeet: true },
  Unconscious: { attackerAdvantage: true, autoCritWithinFiveFeet: true },
  Invisible: { attackerDisadvantage: true },
}

/**
 * A named limited-use resource pool (Rage, Ki, Sorcery Points, Superiority Dice, Channel
 * Divinity, Second Wind, Action Surge, ...). Generic and SRD-agnostic -- `Character` doesn't
 * know what any given resource means, just how many uses remain and when it recharges.
 */
export interface Resource {
  name: string
  current: number
  max: number
  recharge: "shortRest" | "longRest" | "both"
}

/** A bare legacy condition string (pre-`Condition[]` saved data) normalizes to a nameless-effect entry; a bare "Exhaustion" string gets level 1 so its stacking arithmetic has a number to work with. */
function normalizeCondition(raw: string | Condition): Condition {
  if (typeof raw === "string") {
    return raw === "Exhaustion" ? { name: raw, level: 1 } : { name: raw }
  }
  return raw
}

function activeConditionEffects(conditions: Condition[]): ConditionEffect[] {
  return conditions
    .map(c => CONDITION_EFFECTS[c.name])
    .filter((e): e is ConditionEffect => e !== undefined)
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
  /** Active conditions (e.g. "Prone", "Poisoned", a leveled "Exhaustion") -- mechanically enforced by rollAbilityCheck/attack/takeDamage/heal. Defaults to []. */
  conditions?: Condition[]
  /** Feats gained via level-up (e.g. repeated "Ability Score Improvement" picks, "Alert", a Boon at 19). Defaults to []. */
  feats?: string[]
  /** Absorbs damage before hp; doesn't stack additively (a new grant takes the higher value). Defaults to 0. */
  tempHP?: number
  /** Hit dice available to spend on a short rest. Defaults to the current level (one hit die per level; no multiclassing support). */
  hitDiceRemaining?: number
  /** Named limited-use resource pools (Rage, Ki, Sorcery Points, ...). Defaults to []. */
  resources?: Resource[]
  /** Heroic Inspiration (2024 rules: a reroll, not advantage -- see useInspiration()). Defaults to false. */
  hasInspiration?: boolean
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
  conditions: Condition[]
  feats: string[]
  tempHP: number
  hitDiceRemaining: number
  resources: Resource[]
  hasInspiration: boolean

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
    this.tempHP = params.tempHP ?? 0
    this.hitDiceRemaining = params.hitDiceRemaining ?? (params.level ?? 1)
    this.resources = params.resources ?? []
    this.hasInspiration = params.hasInspiration ?? false
  }

  /* -- status getters -- */

  /**
   * True once death save failures reach 3, or independently once Exhaustion reaches level 6
   * (the 2024 rule's exhaustion-death path). A dead character can no longer roll death saves.
   */
  isDead(): boolean {
    return (this.hp <= 0 && this.deathSaveFailures >= 3) || this.exhaustionLevel() >= 6
  }

  /**
   * True at 0 hp, as long as the character isn't dead -- via either death-save path (3 failures)
   * or independently via Exhaustion reaching level 6, so the two getters never both report true.
   */
  isUnconscious(): boolean {
    return this.hp <= 0 && !this.isDead()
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
      this.removeCondition("Unconscious")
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
   * `isSavingThrow` disambiguates the two: several conditions (Restrained, the incapacitating
   * conditions) treat checks and saves differently -- an incapacitated character throws on an
   * ability-check call but not a saving-throw call, and Restrained/auto-fail effects only apply
   * to saves. Exhaustion's cumulative -2-per-level penalty applies to both.
   *
   * `requiresAction` (default true) narrows the incapacitation throw to match the SRD's actual
   * text -- "can't take actions or reactions" -- rather than blocking every ability check. Pass
   * `requiresAction: false` for a check that isn't part of taking an action (e.g. a reactive
   * Perception check), which an incapacitated character can still legally make.
   */
  rollAbilityCheck(
    ability: Ability,
    dc: number,
    options?: {
      proficient?: boolean
      advantage?: boolean
      disadvantage?: boolean
      isSavingThrow?: boolean
      requiresAction?: boolean
    },
  ): CheckResult {
    const { proficient, advantage, disadvantage, isSavingThrow, requiresAction = true } =
      options ?? {}
    if (this.isIncapacitated() && !isSavingThrow && requiresAction) {
      throw new Error(`${this.name} is incapacitated and cannot take actions.`)
    }

    const effects = activeConditionEffects(this.conditions)
    let conditionDisadvantage = false
    let autoFail = false
    if (isSavingThrow) {
      if ((ability === "str" || ability === "dex") && effects.some(e => e.autoFailStrDexSaves)) {
        autoFail = true
      }
      if (ability === "dex" && effects.some(e => e.disadvantageOnDexSaves)) {
        conditionDisadvantage = true
      }
    } else if (effects.some(e => e.disadvantageOnAbilityChecks)) {
      conditionDisadvantage = true
    }

    let modifier = this.abilityModifier(ability)
    if (proficient) {
      modifier += this.proficiencyBonus
    }
    modifier -= 2 * this.exhaustionLevel()

    const result = rollCheck(dc, {
      modifier,
      advantage,
      disadvantage: disadvantage || conditionDisadvantage,
    })
    if (autoFail) {
      result.success = false
    }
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
   *
   * `targetConditions`/`withinFiveFeet` carry the target's condition snapshot rather than a
   * `Character` reference -- attack() has never needed to know about another Character instance.
   * `withinFiveFeet` defaults to false: there's no other range signal available, so the
   * conservative default requires the caller to affirmatively state melee range rather than
   * silently upgrading every unspecified-range attack into an auto-crit/advantage.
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
      targetConditions?: Condition[]
      withinFiveFeet?: boolean
    },
  ): AttackResult {
    const {
      proficient,
      advantage,
      disadvantage,
      vulnerable,
      resistant,
      immune,
      targetConditions,
      withinFiveFeet = false,
    } = options ?? {}

    if (this.isIncapacitated()) {
      throw new Error(`${this.name} is incapacitated and cannot attack.`)
    }

    const selfEffects = activeConditionEffects(this.conditions)
    const selfAdvantage = selfEffects.some(e => e.advantageOnAttacks)
    const selfDisadvantage = selfEffects.some(e => e.disadvantageOnAttacks)

    let targetAdvantage = false
    let targetDisadvantage = false
    let autoCrit = false
    for (const condition of targetConditions ?? []) {
      if (condition.name === "Prone") {
        if (withinFiveFeet) {
          targetAdvantage = true
        } else {
          targetDisadvantage = true
        }
        continue
      }
      const effect = TARGET_CONDITION_EFFECTS[condition.name]
      if (!effect) continue
      if (effect.attackerAdvantage) targetAdvantage = true
      if (effect.attackerDisadvantage) targetDisadvantage = true
      if (effect.autoCritWithinFiveFeet) autoCrit = true
    }

    let modifier =
      this.abilityModifier(ability) + (proficient ? this.proficiencyBonus : 0)
    modifier -= 2 * this.exhaustionLevel()

    const check = rollCheck(targetAC, {
      modifier,
      advantage: advantage || selfAdvantage || targetAdvantage,
      disadvantage: disadvantage || selfDisadvantage || targetDisadvantage,
    })
    const hit =
      check.roll.isCriticalHit || (check.success && !check.roll.isCriticalMiss)
    const isCrit =
      check.roll.isCriticalHit || (hit && autoCrit && withinFiveFeet)
    const damage = hit
      ? rollDamage(damageNotation, isCrit, vulnerable, resistant)
      : null
    if (damage && immune) {
      damage.total = 0
    }

    return { roll: check.roll, targetAC, hit, damage }
  }

  /**
   * Reduces hp, clamped at 0. `tempHP` absorbs damage first -- only the remainder reduces hp.
   * Also adds the "Unconscious" condition once hp reaches 0, unless the character is already
   * dead (e.g. from Exhaustion 6) -- keeps the conditions list in sync with
   * isUnconscious()/isDead() rather than letting the two "is this character down"
   * representations disagree. Returns the resulting hp.
   */
  takeDamage(amount: number): number {
    const absorbed = Math.min(this.tempHP, amount)
    this.tempHP -= absorbed
    this.hp = Math.max(this.hp - (amount - absorbed), 0)
    if (this.hp === 0 && !this.isDead()) {
      this.addCondition("Unconscious")
    }
    return this.hp
  }

  /** Grants temporary hit points. Doesn't stack additively -- takes the higher of the current and new value, per 5e's rule. Returns the resulting tempHP. */
  addTempHP(amount: number): number {
    this.tempHP = Math.max(this.tempHP, amount)
    return this.tempHP
  }

  /**
   * Increases hp, clamped at maxHP. Also clears both death save counters, since regaining
   * any hp -- even 1 -- ends the dying state in 5e, and removes "Unconscious" once hp rises
   * above 0. Returns the resulting hp.
   */
  heal(amount: number): number {
    this.hp = Math.min(this.hp + amount, this.maxHP)
    this.deathSaveSuccesses = 0
    this.deathSaveFailures = 0
    if (this.hp > 0) {
      this.removeCondition("Unconscious")
    }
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
    this.hitDiceRemaining += 1

    return {
      newLevel,
      hpGained,
      newProficiencyBonus: this.proficiencyBonus,
      xpForNextLevel: newLevel < 20 ? xpThresholdForLevel(newLevel + 1) : null,
    }
  }

  /**
   * Spends `count` hit dice on a short rest to heal: rolls (or averages, matching `levelUp`'s
   * `roll: false` convention) `count` independent `hitDieSize` dice, adds the Constitution
   * modifier to each and floors each individual die's contribution at 0 (so a low-Constitution
   * character never loses hp from spending a hit die), heals the total via `heal()`, and
   * decrements `hitDiceRemaining` by `count`. Throws if `count` is less than 1 or exceeds
   * `hitDiceRemaining`.
   */
  spendHitDice(
    count: number,
    hitDieSize: number,
    options?: { roll?: boolean },
  ): { rolls: number[]; hpGained: number } {
    if (count < 1) {
      throw new Error(`count must be at least 1, got ${count}.`)
    }
    if (count > this.hitDiceRemaining) {
      throw new Error(
        `${this.name} only has ${this.hitDiceRemaining} hit dice remaining, cannot spend ${count}.`,
      )
    }
    const roll = options?.roll ?? true
    const conMod = this.abilityModifier("con")
    const rolls = Array.from({ length: count }, () =>
      roll ? rollDie(hitDieSize) : Math.floor(hitDieSize / 2) + 1,
    )
    const hpGained = rolls.reduce((sum, r) => sum + Math.max(r + conMod, 0), 0)
    this.hitDiceRemaining -= count
    this.heal(hpGained)
    return { rolls, hpGained }
  }

  /**
   * Adds an active condition by name. "Exhaustion" stacks per 5e's rule: re-adding it increases
   * the existing level by `options.level` (default 1), capped at 6, rather than duplicating.
   * Any other condition dedupes by name like before; re-adding one refreshes `roundsRemaining`
   * when passed, otherwise no-ops.
   */
  addCondition(
    name: string,
    options?: { level?: number; roundsRemaining?: number },
  ): void {
    const existing = this.conditions.find(c => c.name === name)
    if (name === "Exhaustion") {
      const increase = options?.level ?? 1
      if (existing) {
        existing.level = Math.min((existing.level ?? 0) + increase, 6)
      } else {
        this.conditions.push({ name, level: Math.min(increase, 6) })
      }
      return
    }
    if (existing) {
      if (options?.roundsRemaining !== undefined) {
        existing.roundsRemaining = options.roundsRemaining
      }
      return
    }
    this.conditions.push(
      options?.roundsRemaining !== undefined
        ? { name, roundsRemaining: options.roundsRemaining }
        : { name },
    )
  }

  /**
   * Removes an active condition by name. "Exhaustion" with `options.levels` set reduces the
   * level by that amount instead, dropping the condition entirely once it falls below 1 (per
   * 5e's rule). A no-op if the condition isn't present.
   */
  removeCondition(name: string, options?: { levels?: number }): void {
    if (name === "Exhaustion" && options?.levels !== undefined) {
      const existing = this.conditions.find(c => c.name === "Exhaustion")
      if (!existing) return
      const newLevel = (existing.level ?? 0) - options.levels
      if (newLevel < 1) {
        this.conditions = this.conditions.filter(c => c.name !== "Exhaustion")
      } else {
        existing.level = newLevel
      }
      return
    }
    this.conditions = this.conditions.filter(c => c.name !== name)
  }

  /** True if a condition with this name is active. */
  hasCondition(name: string): boolean {
    return this.conditions.some(c => c.name === name)
  }

  /** Current Exhaustion level, or 0 if not active. */
  exhaustionLevel(): number {
    return this.conditions.find(c => c.name === "Exhaustion")?.level ?? 0
  }

  /** True if any active condition blocks taking actions (Incapacitated, Paralyzed, Stunned, Unconscious, Petrified). */
  isIncapacitated(): boolean {
    return activeConditionEffects(this.conditions).some(e => e.incapacitated)
  }

  /**
   * `speed` adjusted for active conditions: Grappled/Restrained reduce it to 0 per the SRD;
   * otherwise Exhaustion reduces it by 5 ft per level (2024 rule), floored at 0. Returns
   * undefined when `speed` was never set -- there's nothing to reduce.
   */
  effectiveSpeed(): number | undefined {
    if (this.speed === undefined) return undefined
    if (this.hasCondition("Grappled") || this.hasCondition("Restrained")) {
      return 0
    }
    return Math.max(0, this.speed - 5 * this.exhaustionLevel())
  }

  /** Adds a new named resource pool at full, or updates an existing one's max/recharge (clamping current down if max shrank below it). */
  addResource(name: string, max: number, recharge: Resource["recharge"]): void {
    const existing = this.resources.find(r => r.name === name)
    if (existing) {
      existing.max = max
      existing.recharge = recharge
      existing.current = Math.min(existing.current, max)
      return
    }
    this.resources.push({ name, current: max, max, recharge })
  }

  /**
   * Spends `amount` (default 1) from a named resource pool. Returns false without mutating
   * state if `amount` is less than 1, the pool doesn't exist, or it doesn't have enough
   * remaining -- running out of a class resource is normal gameplay state to branch on, not a
   * rule violation, so this reports failure rather than throwing.
   */
  useResource(name: string, amount = 1): boolean {
    const resource = this.resources.find(r => r.name === name)
    if (amount < 1 || !resource || resource.current < amount) {
      return false
    }
    resource.current -= amount
    return true
  }

  /** Looks up a named resource pool, or undefined if it doesn't exist. */
  getResource(name: string): Resource | undefined {
    return this.resources.find(r => r.name === name)
  }

  /**
   * Advances all timed conditions by one round: decrements `roundsRemaining` for each condition
   * that has one, removing any that reach 0. Exhaustion's level (which uses `level`, not
   * `roundsRemaining`) is untouched -- it only changes via addCondition/removeCondition. Callers
   * (e.g. a per-turn tool handler) invoke this explicitly; Character stays turn-agnostic.
   */
  tickConditions(): void {
    this.conditions = this.conditions
      .map(c =>
        c.roundsRemaining !== undefined
          ? { ...c, roundsRemaining: c.roundsRemaining - 1 }
          : c,
      )
      .filter(c => c.roundsRemaining === undefined || c.roundsRemaining > 0)
  }

  /** Restores every resource pool whose recharge is "shortRest" or "both" to max. Doesn't touch hp, hitDiceRemaining, or tempHP -- spending hit dice on a short rest is a separate, optional spendHitDice() call. */
  shortRest(): void {
    for (const r of this.resources) {
      if (r.recharge === "shortRest" || r.recharge === "both") {
        r.current = r.max
      }
    }
  }

  /**
   * Restores hp to maxHP (via heal(), which also clears death saves and removes Unconscious),
   * restores hit dice equal to half the character's total (current level) rounded down
   * (minimum 1), restores every "longRest"/"both" resource pool to max, and reduces Exhaustion
   * by 1 level.
   */
  longRest(): void {
    this.heal(this.maxHP)
    const totalHitDice = this.level ?? 1
    const restored = Math.max(1, Math.floor(totalHitDice / 2))
    this.hitDiceRemaining = Math.min(totalHitDice, this.hitDiceRemaining + restored)
    for (const r of this.resources) {
      if (r.recharge === "longRest" || r.recharge === "both") {
        r.current = r.max
      }
    }
    this.removeCondition("Exhaustion", { levels: 1 })
  }

  /** Sets Heroic Inspiration. Doesn't stack/count -- 2024's Heroic Inspiration is a single yes/no flag. */
  grantInspiration(): void {
    this.hasInspiration = true
  }

  /**
   * Spends Heroic Inspiration, returning true if it was available. Per the 2024 rules,
   * Heroic Inspiration is a reroll (see a die's result, then reroll and keep the new result --
   * not advantage granted before rolling), and applies to any die roll, not just d20s. This
   * method only tracks whether the resource was available to spend; the caller re-invokes
   * whichever roll it wants to redo and keeps the new result.
   */
  useInspiration(): boolean {
    if (!this.hasInspiration) return false
    this.hasInspiration = false
    return true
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

  /**
   * Reconstructs a Character from the plain data produced by toJSON(). Also accepts
   * pre-existing saved data whose `conditions` is still a plain `string[]` (this class's
   * conditions shape used to be a bare name) -- each entry normalizes through
   * `normalizeCondition` rather than crashing on load.
   */
  static fromJSON(json: CharacterOptions): Character {
    const rawConditions = json.conditions as unknown as (string | Condition)[] | undefined
    const conditions = rawConditions?.map(normalizeCondition)
    return new Character({ ...json, conditions })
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
      tempHP: this.tempHP,
      hitDiceRemaining: this.hitDiceRemaining,
      resources: this.resources,
      hasInspiration: this.hasInspiration,
    }
  }
}
