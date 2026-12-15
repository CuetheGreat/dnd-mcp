/**
 * The MacGuffin generator's pure logic (see reports/MacGuffin generator plan.md): rolls a campaign-defining
 * quest object from lore/mcguffin-tables.json -- what it is, what it does and costs, who wants it, what the
 * stories say, where it is, how it ends, and what skill checks reveal. No MCP, storage or campaign writes:
 * addMcGuffinToCampaign (behind generate_mcguffin) puts the result into a Campaign object; saving is the caller's.
 */

import path from "path"
import { fileURLToPath } from "url"
import { readJson } from "./atomicWrite.js"
import type { Campaign, CampaignArc } from "./campaign.js"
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
  /** `says`: the legend as a character would tell it ({form} is the object); `means`: how it's wrong, for the DM only. */
  distortions: { name: string; says: string; means: string }[]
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
  /** `known`: an NPC the campaign already had, cast as this seeker. */
  seekers: { name: string; goal: string; motive: string; clock: number; known?: true }[]
  /** What the player hears first; each legend is spread by one of the seekers. */
  legends: { distortion: string; text: string; means: string; truth: string; spreadBy: string }[]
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

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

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
    const truth = uniformPick(t.truthValues, rng)
    return {
      distortion: distortion.name,
      text: capitalize(distortion.says.replace("{form}", object.source === "table" ? object.form.replace(/^an? /i, "the ") : object.name)),
      // A legend that rolled true isn't wrong at all, whatever kind of story it sounds like.
      means: truth.value === "true" ? `It sounds like a tall tale, but it's true. ${truth.meaning}` : distortion.means,
      truth: truth.value,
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

/** How each kind of seeker moves when its clock fills: the quest's escalation stages are built from these. */
const SEEKER_MOVES: Record<string, string> = {
  possess: "moves to seize it",
  destroy: "moves to destroy it",
  use: "moves to take it and use it",
  sell: "arranges to sell it to the highest bidder",
  hide: "moves to lock it away where no one will find it",
  study: "moves to carry it off for study",
}

/** The name the object goes by in the campaign: "The shard of stained glass", or an artifact's own name. */
export function mcguffinName(m: McGuffin): string {
  return m.object.source === "artifact" ? m.object.name : `The ${m.object.form.replace(/^an? /i, "")}`
}

/**
 * 1 in 3 seekers is someone the campaign already knows (an existing NPC who isn't already seeking it), keeping the
 * rolled goal and motive, so the object pulls the story together instead of starting a parallel one.
 */
export function castExistingSeekers(m: McGuffin, campaignNPCs: string[], rng: Rng = Math.random): McGuffin {
  const unused = [...campaignNPCs]
  const seekers = m.seekers.map(s => {
    if (unused.length === 0 || rng() >= 1 / 3) return s
    const name = unused.splice(Math.floor(rng() * unused.length), 1)[0]
    return { ...s, name, motive: s.motive, known: true as const }
  })
  const renamed = new Map(m.seekers.map((s, i) => [s.name, seekers[i].name]))
  return { ...m, seekers, legends: m.legends.map(l => ({ ...l, spreadBy: renamed.get(l.spreadBy) ?? l.spreadBy })) }
}

/**
 * The public line: what the player can see of the object, never a secret. The legends stay out: the DM voices each
 * one in the world, through the seeker who spreads it, when the party meets them.
 */
export function mcguffinLine(m: McGuffin): string {
  return `MacGuffin: ${m.object.source === "table" ? `${m.object.form}. ${m.object.detail}` : m.object.name}`
}

const powerText = (p: McGuffin["power"]) =>
  `${"spell" in p ? `casts ${p.spell}` : p.text} (${p.strength}${p.locked ? ", locked until it awakens" : ""}; ${p.limit ? p.limit.text : "no limit"})`

/**
 * The MacGuffin as a campaign arc: an active quest (notes the DM reads: object, where it is, power, brake, curse,
 * what study reveals; escalation stages from the seekers, fastest clock first), the seekers as NPCs (new ones only),
 * where it is as a location, and the hidden truths as secrets, each with its three clues.
 */
export function mcguffinArc(m: McGuffin, questName: string): CampaignArc {
  const t = mcguffinTables()
  const bySpeed = [...m.seekers].sort((a, b) => a.clock - b.clock)
  const curse = `${m.curse.name}: ${m.curse.effect} (DC ${m.curse.dc}, ${m.curse.kind}${m.curse.believedOnly ? "; only believed in, not real" : ""})`
  const notes = [
    m.object.source === "table" ? `${m.object.form}: ${m.object.detail}` : `${m.object.name} (a homebrew artifact; its own description applies)`,
    `Where it is: ${m.location.place}. ${m.location.complication}`,
    ...(m.pieces > 1 ? [`It is in ${m.pieces} pieces.`] : []),
    `Power when bonded: ${powerText(m.power)}. Brake (${m.brake.group}): ${m.brake.text}`,
    ...(m.sentient ? ["It is sentient (SRD sentient-item rules; disagreements are a Charisma save against the curse DC)."] : []),
    `Seekers: ${m.seekers.map(s => `${s.name} (${s.goal}, ${s.clock}-segment clock)`).join("; ")}.`,
    `Legends to voice in the world, through whoever spreads them: ${m.legends.map(l => `"${l.text}" (spread by ${l.spreadBy}; ${l.truth}: ${l.means})`).join("; ")}.`,
    `Study reveals, in order: ${m.facets.map(f => `${f.facet} (${f.skills.join(" or ")} DC ${f.dc})`).join(", ")}. Failing by ${t.falseLegendOnFailBy}+ gives a false legend.`,
    "Tell the player a cost exists before they bond with it; bonding is their choice.",
  ].join("\n")
  const clues = (list: string[]) => ` Clues: ${list.join("; ")}.`
  return {
    quest: {
      name: questName,
      status: "active",
      notes,
      villain: bySpeed[0].name,
      escalationStage: 1,
      escalationStages: [
        "Word of it spreads: every seeker starts looking.",
        ...bySpeed.map(s => `${s.name} ${SEEKER_MOVES[s.goal] ?? "moves to take it"}.`),
      ],
    },
    npcs: m.seekers
      .filter(s => !s.known)
      .map(s => ({ name: s.name, description: s.motive, disposition: `Seeks ${questName}`, motive: `${s.goal}: ${s.motive}` })),
    locations: [{ name: m.location.place, description: m.location.complication, notes: `Where ${questName} is.` }],
    secrets: [
      `${questName} -- true purpose (${m.purpose.name}): ${m.purpose.truth}${clues(m.clues.purpose)}`,
      `${questName} -- twist (${m.twist.name}): ${m.twist.reveal}${clues(m.clues.twist)}`,
      `${questName} -- its cost: ${curse}${clues(m.clues.curse)}`,
      `${questName} -- how it ends: ${m.ending.method} ${m.ending.requirement}${clues(m.clues.ending)}`,
    ],
  }
}

/** Rolls a MacGuffin into a campaign: names it uniquely, casts known NPCs as seekers, adds the arc and logs it. */
export function addMcGuffinToCampaign(campaign: Campaign, m: McGuffin, rng: Rng = Math.random): { mcguffin: McGuffin; quest: string } {
  const cast = castExistingSeekers(m, campaign.npcs.map(n => n.name), rng)
  const base = mcguffinName(cast)
  let quest = base
  for (let n = 2; campaign.quests.some(q => q.name === quest); n++) quest = `${base} (${n})`
  campaign.addArc(mcguffinArc(cast, quest))
  campaign.addLogEntry(`MacGuffin rolled: ${quest}. ${cast.seekers.length} seekers want it.`)
  return { mcguffin: cast, quest }
}
