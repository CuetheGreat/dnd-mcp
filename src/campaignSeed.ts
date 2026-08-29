/** Read-only lookup and composition of the hand-authored campaign premise gallery (see campaign-seeds.json). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import type { CampaignOptions, NPC, Quest } from "./campaign.js"
import { findBBEG, findLocation, findNPC, findQuestHook } from "./lore.js"
import { CAMPAIGN_TONES, type CampaignTone } from "./campaignTone.js"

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
}

function readSeeds(): CampaignSeed[] {
  if (!fs.existsSync(seedFile)) {
    throw new Error("No campaign-seeds.json found at the project root.")
  }
  return JSON.parse(fs.readFileSync(seedFile, "utf-8"))
}

function findSeed(id: string): CampaignSeed {
  const normalized = id.trim().toLowerCase()
  const seed = readSeeds().find(s => s.id.toLowerCase() === normalized)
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

function randomItemFromArray<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)]
}

export function randomCampaignSeed(): CampaignSeed {
  return randomItemFromArray(readSeeds())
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
 * replay variety) -- the BBEG's own NPC record, its minions, its tied
 * locations, and a quest carrying the introducing hook plus the BBEG's true
 * goal and escalation stages in its notes.
 */
export function loadCampaignSeed(
  id: string,
  bbegOverride?: string,
): Omit<CampaignOptions, "name"> {
  const seed = findSeed(id)
  const bbeg = findBBEG(bbegOverride ?? seed.bbeg)

  const bbegNPC: NPC = {
    name: bbeg.name,
    description: bbeg.description,
    disposition: bbeg.disposition,
    statBlock: bbeg.statBlock,
  }
  const minionNPCs: NPC[] = bbeg.minions.map(name => {
    const npc = findNPC(name)
    return {
      name: npc.name,
      description: npc.description,
      disposition: npc.disposition,
      statBlock: npc.statBlock,
    }
  })

  const locations = dedupeByName([
    ...seed.startingLocations.map(findLocation),
    ...bbeg.tiedLocations.map(findLocation),
  ])

  const hook = findQuestHook(bbeg.hook)
  const escalationText = bbeg.escalation
    .map((stage, i) => `${i + 1}. ${stage}`)
    .join("\n")
  const quest: Quest = {
    name: hook.name,
    status: "active",
    notes: `${hook.description}\n\nTrue goal: ${bbeg.trueGoal}\n\nIf unchecked:\n${escalationText}`,
    escalationStages: bbeg.escalation,
    escalationStage: 1,
  }

  return {
    currentSummary: seed.currentSummary,
    quests: [quest],
    npcs: dedupeByName([bbegNPC, ...minionNPCs]),
    locations,
  }
}
