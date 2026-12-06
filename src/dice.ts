/** Core dice-rolling mechanics, kept free of MCP/transport concerns so it can be unit-tested directly. */

export class DiceNotationError extends Error {}

export interface ParsedNotation {
  count: number
  sides: number
  modifier: number
}

const NOTATION_RE = /^(\d*)d(\d+)([+-]\d+)?$/i

/** Parses standard dice notation, e.g. "2d6+3", "d20", "4d8-1". */
export function parseNotation(notation: string): ParsedNotation {
  const match = NOTATION_RE.exec(notation.trim())
  if (!match) {
    throw new DiceNotationError(`Invalid dice notation: "${notation}"`)
  }
  const [, countStr, sidesStr, modifierStr] = match
  const count = countStr ? parseInt(countStr, 10) : 1
  const sides = parseInt(sidesStr, 10)
  const modifier = modifierStr ? parseInt(modifierStr, 10) : 0

  if (count < 1 || count > 100) {
    throw new DiceNotationError(
      `Dice count must be between 1 and 100, got ${count}`,
    )
  }
  if (sides < 2 || sides > 1000) {
    throw new DiceNotationError(
      `Die sides must be between 2 and 1000, got ${sides}`,
    )
  }
  return { count, sides, modifier }
}

/** Rolls a single die with the given number of sides. */
export function rollDie(sides: number): number {
  return Math.floor(Math.random() * sides) + 1
}

export interface RollResult {
  notation: string
  rolls: number[]
  modifier: number
  total: number
}

/** Rolls dice notation (e.g. "3d6+2") and returns the individual rolls plus the total. */
export function rollNotation(notation: string): RollResult {
  const { count, sides, modifier } = parseNotation(notation)
  const rolls = Array.from({ length: count }, () => rollDie(sides))
  const total = rolls.reduce((sum, r) => sum + r, 0) + modifier
  return { notation, rolls, modifier, total }
}

export interface D20RollResult {
  rolls: number[]
  chosen: number
  modifier: number
  total: number
  mode: "normal" | "advantage" | "disadvantage"
  isCriticalHit: boolean
  isCriticalMiss: boolean
}

/** Rolls a d20-based check/attack, honoring advantage/disadvantage (roll twice, keep best/worst). */
export function rollD20({
  modifier = 0,
  advantage = false,
  disadvantage = false,
  critOn = 20,
}: {
  modifier?: number
  advantage?: boolean
  disadvantage?: boolean
  /** Lowest face that counts as a critical hit, e.g. 19 for a Champion's Improved Critical. */
  critOn?: number
}): D20RollResult {
  if (advantage && disadvantage) {
    // They cancel per the 5e rules; treat as a normal roll.
    advantage = false
    disadvantage = false
  }

  const mode = advantage
    ? "advantage"
    : disadvantage
    ? "disadvantage"
    : "normal"
  const rolls = mode === "normal" ? [rollDie(20)] : [rollDie(20), rollDie(20)]
  const chosen =
    mode === "advantage"
      ? Math.max(...rolls)
      : mode === "disadvantage"
      ? Math.min(...rolls)
      : rolls[0]

  return {
    rolls,
    chosen,
    modifier,
    total: chosen + modifier,
    mode,
    isCriticalHit: chosen >= critOn,
    isCriticalMiss: chosen === 1,
  }
}

export interface CheckResult {
  roll: D20RollResult
  dc: number
  success: boolean
}

/** Rolls a d20 check against a target DC (ability check, saving throw, or attack vs. AC). */
export function rollCheck(
  dc: number,
  options: {
    modifier?: number
    advantage?: boolean
    disadvantage?: boolean
    critOn?: number
  } = {},
): CheckResult {
  const roll = rollD20(options)
  return { roll, dc, success: roll.total >= dc }
}

export interface DamageRollResult {
  notation: string
  rolls: number[]
  modifier: number
  critical: boolean
  /** A flat bonus added on top of the notation's own modifier, e.g. an equipped item's damage bonus -- not doubled on a critical hit (only dice are), included in `total` before vulnerable/resistant scaling (5e's ordering: resistance/vulnerability applies to the whole damage total). Defaults to 0. */
  flatBonus: number
  total: number
}

/** Damage notation: dice ("1d6+2") or a fixed amount ("1", as some SRD creatures deal), which has no dice to roll or double. */
export function parseDamageNotation(notation: string): ParsedNotation {
  const fixed = /^\s*(\d+)\s*$/.exec(notation)
  return fixed ? { count: 0, sides: 1, modifier: parseInt(fixed[1], 10) } : parseNotation(notation)
}

/** Rolls damage for an attack; on a critical hit the dice (not the modifier or flatBonus) are rolled twice. */
export function rollDamage(
  notation: string,
  critical: boolean = false,
  vulnerable: boolean = false,
  resistant: boolean = false,
  flatBonus: number = 0,
): DamageRollResult {
  const { count, sides, modifier } = parseDamageNotation(notation)
  const rolls = Array.from({ length: critical ? count * 2 : count }, () =>
    rollDie(sides),
  )
  // A big negative modifier (e.g. "1d4-3") can't deal negative damage.
  const total = Math.max(0, rolls.reduce((sum, r) => sum + r, 0) + modifier + flatBonus)
  if (vulnerable && resistant) {
    return { notation, rolls, modifier, critical, flatBonus, total }
  } else if (vulnerable) {
    return { notation, rolls, modifier, critical, flatBonus, total: total * 2 }
  } else if (resistant) {
    return { notation, rolls, modifier, critical, flatBonus, total: Math.floor(total / 2) }
  }
  return { notation, rolls, modifier, critical, flatBonus, total }
}

export interface AbilityScoreRollResult {
  rolls: number[]
  dropped: number
  kept: number[]
  total: number
}

/** Rolls 4d6 and drops the lowest die, the standard 5e ability score method. */
export function roll4d6DropLowest(): AbilityScoreRollResult {
  const { rolls } = rollNotation("4d6")
  const sorted = [...rolls].sort((a, b) => a - b)
  const [dropped, ...kept] = sorted
  const total = kept.reduce((sum, r) => sum + r, 0)

  return { rolls, dropped, kept, total }
}

export interface InitiativeListRollResult {
  sortedList: { name: string; initiative: number }[]
}

export function generateInitiativeList(
  characters: { name: string; modifier?: number }[],
): InitiativeListRollResult {
  const rolls = characters.map(p => {
    const roll = rollD20({ modifier: p.modifier ?? 0 })
    return { name: p.name, initiative: roll.total }
  })
  const sorted = rolls.sort((a, b) => b.initiative - a.initiative)
  return { sortedList: sorted }
}

/** Picks one entry uniformly at random. Throws on an empty list rather than returning undefined. */
export function uniformPick<T>(entries: T[]): T {
  if (entries.length === 0) {
    throw new Error("uniformPick called with no entries.")
  }
  return entries[Math.floor(Math.random() * entries.length)]
}

/** How likely the answer is to be yes, before the dice. */
export const ORACLE_LIKELIHOODS = ["very_unlikely", "unlikely", "even", "likely", "very_likely"] as const
export type OracleLikelihood = (typeof ORACLE_LIKELIHOODS)[number]

const ORACLE_YES_CHANCE: Record<OracleLikelihood, number> = {
  very_unlikely: 15,
  unlikely: 30,
  even: 50,
  likely: 70,
  very_likely: 85,
}

const ORACLE_EVENTS = [
  "an NPC makes a move of their own",
  "a complication arrives",
  "an active quest thread advances",
  "an active quest thread suffers a setback",
  "something from the past resurfaces",
  "an unexpected opportunity appears",
]

export interface OracleResult {
  roll: number
  likelihood: OracleLikelihood
  yesChance: number
  answer: "yes, and" | "yes" | "no" | "no, but"
  /** Set on doubles (11, 22, ... 99): something else happens too, prompted by this focus. */
  randomEvent?: string
}

/**
 * Answers a yes/no question about the world from a d100, so the dice -- not the DM's wish to
 * please -- decide. Yes on a roll at or under the likelihood's chance; the most extreme fifth of
 * each band intensifies it ("yes, and" / "no, but"); doubles add a random event.
 */
export function oracleResult(roll: number, likelihood: OracleLikelihood, pickEvent: () => string = () => uniformPick(ORACLE_EVENTS)): OracleResult {
  const yesChance = ORACLE_YES_CHANCE[likelihood]
  const answer =
    roll <= Math.ceil(yesChance / 5)
      ? "yes, and"
      : roll <= yesChance
        ? "yes"
        : roll > 100 - Math.floor((100 - yesChance) / 5)
          ? "no, but"
          : "no"
  const isDouble = roll < 100 && roll % 11 === 0
  return { roll, likelihood, yesChance, answer, ...(isDouble ? { randomEvent: pickEvent() } : {}) }
}

export function rollOracle(likelihood: OracleLikelihood): OracleResult {
  return oracleResult(rollDie(100), likelihood)
}
