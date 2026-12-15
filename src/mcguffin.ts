/**
 * The MacGuffin generator's pure logic (see reports/MacGuffin generator plan.md): rolls a campaign-defining
 * quest object from lore/mcguffin-tables.json -- what it is, what it does and costs, who wants it, what the
 * stories say, where it is, how it ends, and what skill checks reveal. No MCP, storage or campaign writes:
 * the generate_mcguffin tool (a later stage) puts the result into the campaign.
 */

import path from "path"
import { fileURLToPath } from "url"
import { readJson } from "./atomicWrite.js"
import type { CampaignTone } from "./campaignTone.js"
import { pickDistinct, rollNotation, uniformPick, type Rng } from "./dice.js"

export const STRENGTHS = ["minor", "major", "legendary", "mythic"] as const
export type Strength = (typeof STRENGTHS)[number]
type Mood = string
type BrakeGroup = "gate" | "meter" | "will" | "pull"
type PowerCell = { spell: string } | { text: string }

interface Form { form: string; detail: string; mood: Mood }
interface Purpose { name: string; truth: string; scale: string; minTier: number }
interface SeekerRow { name: string; goal: string; motive: string; mood: Mood }
interface Curse { name: string; effect: string; kind: "mechanical" | "story" | "pull"; severity: "minor" | "major" }
interface Twist { name: string; reveal: string; mood: Mood; needs?: { seekerGoal?: string[] }; sets?: { pieces?: number; sentient?: boolean; curseBelievedOnly?: boolean } }
interface PowerDomain extends Record<Strength, PowerCell> { domain: string; mood: Mood }
interface Facet { facet: string; reveals: string; skills: string[]; dcByTier: number[] }

interface McGuffinTables {
  moodsByTone: Record<CampaignTone, Mood[]>
  artifactChance: string
  artifactOn: number
  seekerCount: string
  sentienceChance: number
  clockSizes: number[]
  curseDCByTier: number[]
  forms: Form[]
  purposes: Purpose[]
  seekers: SeekerRow[]
  curses: Curse[]
  twists: Twist[]
  legendCount: string
  distortions: { name: string; template: string }[]
  truthValues: { value: string; meaning: string }[]
  powerDomains: PowerDomain[]
  limits: string[]
  limitGroups: BrakeGroup[]
  brakeGroups: BrakeGroup[]
  brakes: Record<BrakeGroup, string[]>
  places: { place: string; scale: string }[]
  complications: string[]
  endings: string[]
  endingRequirements: string[]
  facets: Facet[]
  falseLegendOnFailBy: number
  clueVehicles: string[]
}

let tables: McGuffinTables | undefined
/** lore/mcguffin-tables.json, read once. */
export function mcguffinTables(): McGuffinTables {
  tables ??= readJson(path.join(path.dirname(fileURLToPath(import.meta.url)), "../lore/mcguffin-tables.json"))
  return tables!
}

export interface McGuffin {
  tier: number
  /** The object: a table form, or (artifactOn on artifactChance) one of the player's homebrew artifacts. */
  object: { source: "table"; form: string; detail: string } | { source: "artifact"; name: string }
  pieces: number
  sentient: boolean
  power: {
    domain: string
    strength: Strength
    /** Stronger than the tier usually allows: locked until the object awakens (growth stages, a later stage of the plan). */
    locked: boolean
    limit?: { text: string; group: BrakeGroup }
  } & PowerCell
  /** One brake from a different group than the power's limit, rolled in the same call (every big power has a price). */
  brake: { group: BrakeGroup; text: string }
  curse: Curse & { dc: number; believedOnly: boolean }
  /** Hidden truth: saved as a secret. */
  purpose: Purpose
  twist: Pick<Twist, "name" | "reveal">
  seekers: { name: string; goal: string; motive: string; clock: number }[]
  /** What the player hears first; each legend is spread by one of the seekers. */
  legends: { distortion: string; text: string; truth: string; spreadBy: string }[]
  location: { place: string; complication: string }
  ending: { method: string; requirement: string }
  /** What studying it reveals, in order; failing by falseLegendOnFailBy or more yields a false legend. */
  facets: { facet: string; reveals: string; skills: string[]; dc: number }[]
  /** Three ways to discover each hidden truth. */
  clues: Record<"purpose" | "twist" | "curse" | "ending", string[]>
}

export interface McGuffinOptions {
  /** The campaign's tone: limits mood-tagged rows to the moods it allows. */
  tone?: CampaignTone
  /** Names of the player's homebrew artifacts (rarity Artifact); empty means the object always comes from the tables. */
  artifacts?: string[]
}

const tierFor = (partyLevel: number) => (partyLevel <= 4 ? 1 : partyLevel <= 10 ? 2 : partyLevel <= 16 ? 3 : 4)

/**
 * The strength dial: the tier's usual strength, nudged by the higher of two d20s (advantage, so it leans high).
 * 18+ is one step stronger than the tier allows, so that power starts locked; 1-4 is one step weaker. At tier 4,
 * a high roll is mythic with no limit at all.
 */
export function rollStrength(tier: number, rng: Rng): { strength: Strength; locked: boolean; unlimited: boolean } {
  const usual = tier - 1
  const high = Math.max(rollNotation("1d20", rng).total, rollNotation("1d20", rng).total)
  const step = high >= 18 ? 1 : high <= 4 ? -1 : 0
  const index = Math.min(3, Math.max(0, usual + step))
  return { strength: STRENGTHS[index], locked: index > usual, unlimited: tier === 4 && step === 1 }
}

/** Rolls one MacGuffin for a party of this level. */
export function generateMcGuffin(partyLevel: number, options: McGuffinOptions = {}, rng: Rng = Math.random): McGuffin {
  if (partyLevel < 1 || partyLevel > 20) throw new Error(`partyLevel must be between 1 and 20, got ${partyLevel}.`)
  const t = mcguffinTables()
  const tier = tierFor(partyLevel)
  const moods = options.tone ? new Set(t.moodsByTone[options.tone]) : undefined
  const fitting = <T extends { mood: Mood }>(rows: T[]) => (moods ? rows.filter(r => moods.has(r.mood)) : rows)
  const roll = (notation: string) => rollNotation(notation, rng).total

  const artifacts = options.artifacts ?? []
  const object: McGuffin["object"] =
    artifacts.length > 0 && roll(t.artifactChance) === t.artifactOn
      ? { source: "artifact", name: uniformPick(artifacts, rng) }
      : (({ form, detail }) => ({ source: "table" as const, form, detail }))(uniformPick(fitting(t.forms), rng))

  const purpose = uniformPick(t.purposes.filter(p => p.minTier <= tier), rng)
  const seekerRows = pickDistinct(fitting(t.seekers), roll(t.seekerCount), rng)
  const seekers = seekerRows.map(s => ({ name: s.name, goal: s.goal, motive: s.motive, clock: uniformPick(t.clockSizes, rng) }))
  // A twist whose needs the seekers don't meet is rerolled (e.g. "the villain is right" needs someone who wants it gone).
  const twists = fitting(t.twists).filter(w => !w.needs?.seekerGoal || seekers.some(s => w.needs!.seekerGoal!.includes(s.goal)))
  const twist = uniformPick(twists, rng)

  const domain = uniformPick(fitting(t.powerDomains), rng)
  const { strength, locked, unlimited } = rollStrength(tier, rng)
  const limitIndex = unlimited ? undefined : Math.floor(rng() * t.limits.length)
  const limit = limitIndex === undefined ? undefined : { text: t.limits[limitIndex], group: t.limitGroups[limitIndex] }
  const brakeGroup = uniformPick(t.brakeGroups.filter(g => g !== limit?.group), rng)
  // Stronger powers pay with harsher curses: a major one from legendary up.
  const curseRow = uniformPick(t.curses.filter(c => (STRENGTHS.indexOf(strength) >= 2 ? c.severity === "major" : true)), rng)

  const legends = Array.from({ length: roll(t.legendCount) }, () => {
    const distortion = uniformPick(t.distortions, rng)
    return {
      distortion: distortion.name,
      text: distortion.template.replace("{form}", object.source === "table" ? object.form.toLowerCase() : object.name),
      truth: uniformPick(t.truthValues, rng).value,
      spreadBy: uniformPick(seekers, rng).name,
    }
  })
  const location = { place: uniformPick(t.places, rng).place, complication: uniformPick(t.complications, rng) }
  const ending = { method: uniformPick(t.endings, rng), requirement: uniformPick(t.endingRequirements, rng) }
  const clue = () => pickDistinct(t.clueVehicles, 3, rng)

  return {
    tier,
    object,
    pieces: twist.sets?.pieces ?? 1,
    sentient: twist.sets?.sentient === true || rng() < t.sentienceChance,
    power: { domain: domain.domain, strength, locked, ...domain[strength], ...(limit && { limit }) },
    brake: { group: brakeGroup, text: uniformPick(t.brakes[brakeGroup], rng) },
    curse: { ...curseRow, dc: t.curseDCByTier[tier - 1], believedOnly: twist.sets?.curseBelievedOnly === true },
    purpose,
    twist: { name: twist.name, reveal: twist.reveal },
    seekers,
    legends,
    location,
    ending,
    facets: t.facets.map(f => ({ facet: f.facet, reveals: f.reveals, skills: f.skills, dc: f.dcByTier[tier - 1] })),
    clues: { purpose: clue(), twist: clue(), curse: clue(), ending: clue() },
  }
}
