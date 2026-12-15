/**
 * Keeps the story moving: an encounter check's "thread" result advances an active threat's escalation
 * on the dice, and when no threat is left (the villain is dead) rolls a successor -- a surviving
 * lieutenant taking up the plan, a new villain or calamity from lore/bbegs.json, or a consequence of
 * the victory from lore/aftermath.json -- and adds it to the campaign. runEncounterCheck ties this to
 * encounterClock.ts. No MCP/transport imports.
 */

import path from "path"
import { fileURLToPath } from "url"
import { readJson } from "./atomicWrite.js"
import { type Campaign, type CampaignArc, type Quest, isActiveThreat, questPull } from "./campaign.js"
import { villainArc } from "./campaignSeed.js"
import { DEFAULT_CHAOS, uniformPick, weightedPick, type Rng } from "./dice.js"
import { checkForEncounter, newClock, type EncounterCheck } from "./encounterClock.js"
import { findQuestHook, listBBEGs, type LoreBBEG } from "./lore.js"
import { findMonster } from "./srd.js"

export type ThreadResult =
  | { kind: "escalation"; quest: string; stage: number; stages: number; text: string; guidance: string }
  | { kind: "climax"; quest: string; text: string; guidance: string }
  | { kind: "new_threat"; source: "lieutenant" | "villain" | "aftermath"; quest: string; villain?: string; text: string; guidance: string }

interface Aftermath {
  name: string
  description: string
  escalation: string[]
}

let aftermaths: Aftermath[] | undefined
function listAftermaths(): Aftermath[] {
  aftermaths ??= readJson(path.join(path.dirname(fileURLToPath(import.meta.url)), "../lore/aftermath.json"))
  return aftermaths!
}

const DEAD = /\b(dead|slain|killed|destroyed|executed|deceased|defeated)\b/i

/** The lore villain whose hook quest this is, if any. */
function villainOf(quest: Quest): LoreBBEG | undefined {
  return listBBEGs().find(b => b.hook === quest.name || findQuestHook(b.hook).name === quest.name)
}

/** A story-thread result: a random active threat moves one stage on; at the last stage it's a climax; with no active threat, a successor joins the campaign. Logs a new threat. */
export function advanceThreats(campaign: Campaign, partyLevels: number[], rng: Rng = Math.random): ThreadResult {
  const active = campaign.quests.filter(isActiveThreat)
  const growing = active.filter(q => (q.escalationStage ?? 1) < q.escalationStages!.length)
  if (growing.length > 0) {
    const quest = uniformPick(growing, rng)
    const stage = (quest.escalationStage ?? 1) + 1
    const stages = quest.escalationStages!.length
    // No log line: the quest's stage is the record, and the brief already shows it.
    campaign.updateQuest(quest.name, { escalationStage: stage })
    return {
      kind: "escalation", quest: quest.name, stage, stages, text: quest.escalationStages![stage - 1],
      guidance: "This has now happened off-screen. Let the party feel it soon -- news, refugees, a changed place, a nervous NPC -- not as a lecture.",
    }
  }
  if (active.length > 0) {
    const quest = uniformPick(active, rng)
    return {
      kind: "climax", quest: quest.name, text: quest.escalationStages!.at(-1)!,
      guidance: "The threat has run its course and acts now. Bring it to the party's door this session.",
    }
  }
  return rollSuccessor(campaign, partyLevels, rng)
}

function rollSuccessor(campaign: Campaign, partyLevels: number[], rng: Rng): ThreadResult {
  const finished = campaign.quests.filter(q => q.status !== "active" && q.escalationStages?.length)
  const fallen = finished.map(q => {
    const villain = villainOf(q)
    return { quest: q, villain, name: q.villain ?? villain?.name }
  })
  const questNames = new Set(campaign.quests.map(q => q.name))
  const npcNames = new Set(campaign.npcs.map(n => n.name))

  type Option = { weight: number; build: () => { arc: CampaignArc; source: "lieutenant" | "villain" | "aftermath"; villain?: string } }
  const options: Option[] = []

  // A lieutenant who outlived their master picks up the stages the master never reached.
  const heirs = fallen.flatMap(({ quest, villain }) => {
    const remaining = quest.escalationStages!.slice(quest.escalationStage ?? 1)
    if (!villain || remaining.length === 0) return []
    return campaign.npcs
      // end_encounter marks a fallen NPC only in lastSeen ("Defeated in the party's last encounter.").
      .filter(n => villain.minions.includes(n.name) && !DEAD.test(`${n.disposition} ${n.description} ${n.lastSeen ?? ""}`))
      .map(n => ({ heir: n.name, villain, remaining }))
      .filter(h => !questNames.has(`${h.heir}'s Inheritance`))
  })
  if (heirs.length > 0) {
    options.push({
      weight: 2,
      build: () => {
        const { heir, villain, remaining } = uniformPick(heirs, rng)
        const name = `${heir}'s Inheritance`
        return {
          source: "lieutenant",
          villain: heir,
          arc: {
            npcs: [],
            locations: [],
            quest: { name, status: "active", notes: `${heir} survived ${villain.name}'s fall and means to finish the work.`, escalationStages: remaining, escalationStage: 1, villain: heir },
            secrets: [`${heir} is carrying out ${villain.name}'s plan: ${villain.trueGoal}`],
          },
        }
      },
    })
  }

  // A new villain or calamity of the campaign's tone (any tone if none is left), unused and not far above the party.
  const topLevel = Math.max(...partyLevels)
  const fits = (b: LoreBBEG) =>
    !npcNames.has(b.name) && !questNames.has(findQuestHook(b.hook).name) &&
    (b.archetype === "calamity" || !b.statBlock || (findMonster(b.statBlock) as { challenge_rating: number }).challenge_rating <= topLevel + 5)
  const unused = listBBEGs().filter(fits)
  const villains = campaign.tone && unused.some(b => b.tone === campaign.tone) ? unused.filter(b => b.tone === campaign.tone) : unused
  if (villains.length > 0) {
    options.push({ weight: 2, build: () => { const b = uniformPick(villains, rng); return { source: "villain", villain: b.name, arc: villainArc(b) } } })
  }

  // The victory's own fallout, named after whoever fell.
  const fresh = listAftermaths().filter(a => !questNames.has(a.name))
  if (fallen.length > 0 && fresh.length > 0) {
    options.push({
      weight: 2,
      build: () => {
        const a = uniformPick(fresh, rng)
        // Build on someone who fell, not on an earlier aftermath ("With the power behind \"The Empty Seat\" gone...").
        const named = fallen.filter(f => f.name)
        const { quest, name: who } = uniformPick(named.length ? named : fallen, rng)
        const fill = (text: string) => text.replaceAll("{villain}", who ?? `the power behind "${quest.name}"`)
        return {
          source: "aftermath",
          arc: { npcs: [], locations: [], quest: { name: a.name, status: "active", notes: fill(a.description), escalationStages: a.escalation.map(fill), escalationStage: 1 }, secrets: [] },
        }
      },
    })
  }

  if (options.length === 0) throw new Error("No successor threat is left to roll: every villain and aftermath is used. Add one with add_quest (with escalationStages).")
  const { arc, source, villain } = weightedPick(options, o => o.weight, rng).build()
  campaign.addArc(arc)
  campaign.addLogEntry(`New threat: ${arc.quest.name}`)
  return {
    kind: "new_threat", source, quest: arc.quest.name, ...(villain ? { villain } : {}), text: arc.quest.escalationStages![0],
    guidance: "A new threat has begun off-screen at stage 1. Seed it soon as a rumor, a sign or a stranger's story; don't reveal its secret.",
  }
}

interface CampaignEncounterCheck extends EncounterCheck {
  thread?: ThreadResult
}

/** encounter_check: roll the campaign's clock, resolve a story thread against the campaign, and keep the new clock on it. */
export function runEncounterCheck(campaign: Campaign, partyLevels: number[], options: { type?: string } = {}, rng: Rng = Math.random): CampaignEncounterCheck {
  const check = checkForEncounter(campaign.encounterClock ?? newClock(), partyLevels, { ...options, chaos: campaign.chaos ?? DEFAULT_CHAOS, pull: questPull(campaign) }, rng)
  const thread = check.outcome === "thread" ? advanceThreats(campaign, partyLevels, rng) : undefined
  campaign.encounterClock = check.clock
  return { ...check, ...(thread ? { thread } : {}) }
}
