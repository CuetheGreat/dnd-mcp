/** Read-only lookup and composition of the hand-authored campaign premise gallery (see campaign-seeds.json). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { readJson } from "./atomicWrite.js"
import { uniformPick, type Rng } from "./dice.js"
import type { CampaignArc, CampaignOptions, NPC, Quest } from "./campaign.js"
import { findBBEG, findLocation, findNPC, findQuestHook, listBBEGs, type LoreBBEG } from "./lore.js"
import { findMonster } from "./srd.js"
import { fuzzyMatch } from "./fuzzyMatch.js"
import { CAMPAIGN_TONES, type CampaignTone } from "./campaignTone.js"
import { keepFor, type Pick } from "./recentPicks.js"

export { CAMPAIGN_TONES, type CampaignTone }

const seedFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../campaign-seeds.json",
)

interface CampaignSeed {
  id: string
  teaser: string
  currentSummary: string
  /** Names of LoreLocation entries the campaign starts in, before any of the BBEG's own tied locations. */
  startingLocations: string[]
  /** Name of the LoreBBEG that fills this seed's antagonist slot by default -- see loadCampaignSeed's bbegOverride. */
  bbeg: string
  /** One of CAMPAIGN_TONES. Optional: an untagged seed just never triggers start_campaign's bbegOverride mismatch warning. */
  tone?: CampaignTone
  /** Why the player's character in particular is involved: a patron, a debt, kin, a bounty. Goes into the quest notes. */
  pcHook: string
  /** The scene-sized event that opens session one. Goes into the first log entry. */
  incitingIncident: string
  /** DM-only truths about the setting, written for the default BBEG (whose true goal is seeded as its own secret) without naming it; dropped under bbegOverride. */
  secrets: string[]
  /** Two or three leads toward different places or people. Go into the quest notes. */
  openingLeads: string[]
  /** Suggested character levels for one PC, start to finish. Goes into the quest notes. */
  levelRange: [number, number]
  /** An optional ally the DM can field beside a solo PC; seeded as a friendly NPC. statBlock is an SRD monster index. */
  companion?: { name: string; description: string; statBlock: string; motive: string }
}

/** A seed as the DM browses it with the player: everything but the secrets. */
export type SeedPreview = Omit<CampaignSeed, "secrets">

function preview({ secrets: _secrets, ...rest }: CampaignSeed): SeedPreview {
  return rest
}

function readSeeds(): CampaignSeed[] {
  if (!fs.existsSync(seedFile)) {
    throw new Error("No campaign-seeds.json found at the project root.")
  }
  return readJson<CampaignSeed[]>(seedFile)
}

export function findSeed(id: string): CampaignSeed {
  const normalized = id.trim().toLowerCase()
  const seeds = readSeeds()
  const fuzzyId = fuzzyMatch(normalized, seeds.map(s => s.id))
  const seed = seeds.find(s => s.id.toLowerCase() === normalized) ?? seeds.find(s => s.id === fuzzyId)
  if (!seed) {
    throw new Error(`Campaign seed "${id}" not found`)
  }
  return seed
}

/** Lightweight browsing list -- id + teaser only, so a caller can pick one before loading its full composed content. */
export function listCampaignSeeds(): { id: string; teaser: string }[] {
  return readSeeds().map(({ id, teaser }) => ({ id, teaser }))
}

/** De-duplicates a list by exact `name`, keeping the first occurrence -- used for both locations and NPCs per KTD4. */
export function dedupeByName<T extends { name: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.filter(item => {
    if (seen.has(item.name)) return false
    seen.add(item.name)
    return true
  })
}

export function randomCampaignSeed(recent: string[] = []): SeedPreview {
  return randomCampaignSeeds(1, Math.random, recent)[0]
}

/**
 * `count` different seeds in random order (every seed, if there are fewer), so each new campaign offers a fresh set of choices.
 * Seeds in `recent` (offered or started lately, in any campaign) are left out while enough others remain.
 */
export function randomCampaignSeeds(count: number, rng: Rng = Math.random, recent: string[] = []): SeedPreview[] {
  const all = readSeeds()
  const fresh = all.filter(s => !recent.includes(s.id))
  const pool = fresh.length >= count ? fresh : all
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, count).map(preview)
}

/** Seeds offered or started, for recentPicks.ts to remember. */
export function seedPicks(ids: string[]): Pick[] {
  const keep = keepFor(readSeeds().length)
  return ids.map(value => ({ table: "seeds", value, keep }))
}

/** A villain a seed can be played with: its tone, and (unless it's a calamity, never fought) at most 5 CR above the seed's top level. */
function bbegFitsSeed(seed: CampaignSeed, bbeg: LoreBBEG): boolean {
  if (bbeg.tone !== seed.tone) return false
  if (bbeg.archetype === "calamity" || !bbeg.statBlock) return true
  return (findMonster(bbeg.statBlock) as { challenge_rating: number }).challenge_rating <= seed.levelRange[1] + 5
}

/**
 * Rolls a villain for start_campaign's bbegOverride "random": any BBEG that fits the seed, default
 * included. Returns undefined when the roll lands on the default, so its written secrets survive.
 */
export function rollBBEGForSeed(id: string, rng: Rng = Math.random): string | undefined {
  const seed = findSeed(id)
  const pool = listBBEGs().filter(b => b.name === seed.bbeg || bbegFitsSeed(seed, b))
  const pick = uniformPick(pool, rng).name
  return pick === seed.bbeg ? undefined : pick
}

/** lore_find's view of a seed: no secrets, since it's read while pitching premises to the player. */
export function findSeedPreview(id: string): SeedPreview {
  return preview(findSeed(id))
}

/**
 * Resolves just the tone values for a seed and the BBEG that will actually fill its antagonist
 * slot (bbegOverride if given, else the seed's own default) -- loadCampaignSeed's return type has
 * no room for this (it's shaped as Omit<CampaignOptions, "name">, with no seed/BBEG object), so
 * start_campaign calls this alongside loadCampaignSeed to get a value it can compare.
 */
export function getSeedAndBBEGTone(
  id: string,
  bbegOverride?: string,
): { seedTone?: string; bbegTone?: string } {
  const seed = findSeed(id)
  const bbeg = findBBEG(bbegOverride ?? seed.bbeg)
  return { seedTone: seed.tone, bbegTone: bbeg.tone }
}

/**
 * Compares a seed's tone against the tone of the BBEG that will actually fill its antagonist slot
 * (bbegOverride if given, else the seed's own default), returning a human-readable mismatch note
 * when both sides are tagged and differ, or undefined otherwise (nothing to compare, or they
 * match). Lives here rather than inline in index.ts's start_campaign handler per this repo's rule
 * that index.ts is MCP wiring only, with no rolling/rules logic of its own.
 */
export function getBBEGToneMismatchNote(id: string, bbegOverride?: string): string | undefined {
  const { seedTone, bbegTone } = getSeedAndBBEGTone(id, bbegOverride)
  if (seedTone && bbegTone && seedTone !== bbegTone) {
    return `bbegOverride's tone ("${bbegTone}") differs from seed "${id}"'s tone ("${seedTone}").`
  }
  return undefined
}

/**
 * Composes a full campaign premise: the seed's setting plus its BBEG (or
 * bbegOverride, to slot a different BBEG into this seed's setting for extra
 * replay variety) -- the BBEG's own NPC record (its true goal as its motive),
 * its minions, an optional companion, its tied locations, the BBEG's true goal
 * plus the seed's secrets as campaign secrets, a quest carrying the hook, the
 * PC's way in, the opening leads, level range and escalation stages, and a
 * first log entry with the premise, pitch, tone and opening scene, so they
 * survive the first update_campaign_summary.
 */
export function loadCampaignSeed(
  id: string,
  bbegOverride?: string,
): Omit<CampaignOptions, "name"> {
  const seed = findSeed(id)
  const bbeg = findBBEG(bbegOverride ?? seed.bbeg)
  // Seed secrets were written for the default villain; a swapped-in one brings only its own.
  const defaultBBEG = bbeg.name === seed.bbeg
  const arc = villainArc(bbeg)
  const companionNPCs: NPC[] = seed.companion ? [{ ...seed.companion, disposition: "friendly" }] : []
  const locations = dedupeByName([...seed.startingLocations.map(findLocation), ...arc.locations])

  const hook = findQuestHook(bbeg.hook)
  const [minLevel, maxLevel] = seed.levelRange
  const quest: Quest = {
    ...arc.quest,
    levelRange: seed.levelRange,
    notes: [
      hook.description,
      hook.notes,
      `Why the PC (offer, don't assert): ${seed.pcHook}`,
      `Opening leads:\n${numbered(seed.openingLeads)}`,
      `Suggested levels for one PC: ${minLevel}-${maxLevel}.`,
    ].filter(Boolean).join("\n\n"),
  }

  const premise = [
    `Campaign premise (seed ${seed.id}, tone ${seed.tone ?? "untagged"}): ${seed.currentSummary}`,
    `Pitch: ${seed.teaser}`,
    `Opening scene: ${seed.incitingIncident}`,
  ].join("\n")

  return {
    currentSummary: seed.currentSummary,
    quests: [quest],
    npcs: dedupeByName([...arc.npcs, ...companionNPCs]),
    locations,
    secrets: [...arc.secrets, ...(defaultBBEG ? seed.secrets : [])].map(text => ({ text, revealed: false })),
    log: [{ timestamp: new Date().toISOString(), text: premise }],
    ...(seed.tone ? { tone: seed.tone } : {}),
  }
}

const numbered = (items: string[]) => items.map((item, i) => `${i + 1}. ${item}`).join("\n")

/** The levels a villain of this CR is met at: up to its CR (at least 4), five levels wide. */
export function levelRangeForCR(cr: number): [number, number] {
  const top = Math.min(20, Math.max(4, Math.round(cr)))
  return [Math.max(1, top - 4), top]
}

/**
 * A villain as a campaign threat: its NPC (public motive; the true goal is only a secret), lieutenants (with their motives), tied places, hook quest with its
 * escalation track (gated by a level range from its CR; a calamity, which isn't fought, gets none here), and its true goal as a secret.
 */
export function villainArc(bbeg: LoreBBEG): CampaignArc {
  const hook = findQuestHook(bbeg.hook)
  const lieutenants: NPC[] = bbeg.minions.map(name => {
    const npc = findNPC(name)
    return { name: npc.name, description: npc.description, disposition: npc.disposition, statBlock: npc.statBlock, ...(npc.motive ? { motive: npc.motive } : {}) }
  })
  return {
    npcs: dedupeByName([{ name: bbeg.name, description: bbeg.description, disposition: bbeg.disposition, statBlock: bbeg.statBlock, ...(bbeg.motive ? { motive: bbeg.motive } : {}) }, ...lieutenants]),
    locations: dedupeByName(bbeg.tiedLocations.map(findLocation)),
    quest: {
      name: hook.name,
      status: "active",
      notes: [hook.description, hook.notes].filter(Boolean).join("\n\n"),
      escalationStages: bbeg.escalation,
      escalationStage: 1,
      villain: bbeg.name,
      kind: "villain",
      ...(bbeg.archetype !== "calamity" && bbeg.statBlock
        ? { levelRange: levelRangeForCR((findMonster(bbeg.statBlock) as { challenge_rating: number }).challenge_rating) }
        : {}),
    },
    secrets: [bbeg.trueGoal],
  }
}
