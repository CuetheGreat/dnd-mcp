/** Random tables the DM rolls on instead of inventing: a passing NPC, and a fight sized to the party. No MCP/transport imports. */

import path from "path"
import { fileURLToPath } from "url"
import { readJson } from "./atomicWrite.js"
import { weightedPick, type Rng } from "./dice.js"
import { suggestEncounterDifficulty, type EncounterDifficulty, type EncounterDifficultyResult } from "./encounter.js"
import { listMonsterXP } from "./srd.js"

interface NpcTables {
  firstNames: string[]
  surnames: string[]
  occupations: string[]
  wants: string[]
  manners: string[]
  quirks: string[]
}

let tables: NpcTables | undefined
function npcTables(): NpcTables {
  tables ??= readJson(path.join(path.dirname(fileURLToPath(import.meta.url)), "../lore/npc-tables.json"))
  return tables!
}

const pick = <T>(entries: T[], rng: Rng) => entries[Math.floor(rng() * entries.length)]

export interface RolledNPC {
  name: string
  occupation: string
  wants: string
  /** How they talk: a register to voice, not lines to quote. */
  manner: string
  quirk: string
}

export function rollNPC(rng: Rng = Math.random): RolledNPC {
  const t = npcTables()
  return {
    name: `${pick(t.firstNames, rng)} ${pick(t.surnames, rng)}`,
    occupation: pick(t.occupations, rng),
    wants: pick(t.wants, rng),
    manner: pick(t.manners, rng),
    quirk: pick(t.quirks, rng),
  }
}

export type RollableDifficulty = Exclude<EncounterDifficulty, "trivial">

// Mostly medium and hard, sometimes easy, rarely deadly.
const DIFFICULTY_WEIGHTS: Record<RollableDifficulty, number> = { easy: 2, medium: 4, hard: 3, deadly: 1 }
const MAX_COUNT = 8

export interface RolledEncounter extends EncounterDifficultyResult {
  monster: string
  type: string
  count: number
  difficultyRolled: boolean
}

/**
 * Rolls a fight: the difficulty (unless given), then a group size that some monster fits, then
 * one monster type that lands exactly on that difficulty for this party. Throws if nothing fits.
 */
export function rollEncounter(
  partyLevels: number[],
  options: { difficulty?: RollableDifficulty; type?: string } = {},
  rng: Rng = Math.random,
): RolledEncounter {
  const difficulty = options.difficulty ?? weightedPick(Object.keys(DIFFICULTY_WEIGHTS) as RollableDifficulty[], d => DIFFICULTY_WEIGHTS[d], rng)
  const type = options.type?.trim().toLowerCase()
  const pool = listMonsterXP().filter(m => m.xp > 0 && (!type || m.type.toLowerCase() === type))
  const fits = new Map<number, typeof pool>()
  for (let count = 1; count <= MAX_COUNT; count++) {
    const matching = pool.filter(m => suggestEncounterDifficulty(partyLevels, Array(count).fill(m.xp)).difficulty === difficulty)
    if (matching.length > 0) fits.set(count, matching)
  }
  if (fits.size === 0) {
    throw new Error(`No ${type ? `${type} ` : ""}monster group of 1-${MAX_COUNT} makes a ${difficulty} fight for party levels [${partyLevels.join(", ")}].`)
  }
  const count = pick([...fits.keys()], rng)
  const monster = pick(fits.get(count)!, rng)
  return {
    monster: monster.name,
    type: monster.type,
    count,
    difficultyRolled: !options.difficulty,
    ...suggestEncounterDifficulty(partyLevels, Array(count).fill(monster.xp)),
  }
}
