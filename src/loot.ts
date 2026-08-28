/** Pure loot-generation logic built on srd.ts's/srd2024.ts's cached SRD data. No MCP/transport imports. */

import { listEquipment, listMagicItems } from "./srd.js"
import { listEquipment2024, listMagicItems2024 } from "./srd2024.js"

export type Rarity = "Common" | "Uncommon" | "Rare" | "Very Rare" | "Legendary" | "Artifact"
export type MagicItemRuleset = "2014" | "2024"

/**
 * Relative weights for a random rarity roll among currently-eligible rarities (see
 * LEVEL_RARITY_CAPS). "Varies" -- the 7th rarity value that appears in the cached SRD magic-item
 * data -- is deliberately absent here and is never eligible for a random roll.
 */
const RARITY_WEIGHTS: Record<Rarity, number> = {
  Common: 50,
  Uncommon: 30,
  Rare: 12,
  "Very Rare": 6,
  Legendary: 2,
  Artifact: 0.1,
}

/**
 * Which rarities are in play at a given party level. Hardcoded DMG-derived heuristic, not
 * sourced from any cached SRD data -- same caveat as suggestEncounterDifficulty's XP-budget
 * table in encounter.ts (see ROADMAP.md). The breakpoints (4/10/16/20) are the DMG's own
 * "tiers of play" (Tier 1-4), and rarity unlocking one tier at a time (Rare at Tier 2, Very
 * Rare at Tier 3, Legendary at Tier 4) matches the DMG's magic item guidance for those tiers --
 * verified correct.
 */
const LEVEL_RARITY_CAPS: { maxLevel: number; eligible: Rarity[] }[] = [
  { maxLevel: 4, eligible: ["Common", "Uncommon"] },
  { maxLevel: 10, eligible: ["Common", "Uncommon", "Rare"] },
  { maxLevel: 16, eligible: ["Common", "Uncommon", "Rare", "Very Rare"] },
  { maxLevel: 20, eligible: ["Common", "Uncommon", "Rare", "Very Rare", "Legendary"] },
]

function eligibleRaritiesForLevel(partyLevel: number): Rarity[] {
  const tier = LEVEL_RARITY_CAPS.find(t => partyLevel <= t.maxLevel)
  return tier ? tier.eligible : LEVEL_RARITY_CAPS[LEVEL_RARITY_CAPS.length - 1].eligible
}

/** Picks one entry from `entries`, weighted by each entry's paired weight. Throws on an empty list. */
function weightedPick<T>(entries: [T, number][]): T {
  if (entries.length === 0) {
    throw new Error("weightedPick called with no entries.")
  }
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0)
  let roll = Math.random() * total
  for (const [value, weight] of entries) {
    roll -= weight
    if (roll <= 0) return value
  }
  return entries[entries.length - 1][0]
}

function uniformPick<T>(entries: T[]): T {
  if (entries.length === 0) {
    throw new Error("uniformPick called with no entries.")
  }
  return entries[Math.floor(Math.random() * entries.length)]
}

/**
 * Rolls a random magic item appropriate for `partyLevel`, weighted by rarity. Draws from the
 * 2014 SRD's magic-items cache (srd.ts) by default, matching this function's existing behavior --
 * pass `ruleset: "2024"` to draw from the 2024 cache (srd2024.ts) instead. Returns the ruleset
 * actually used alongside the name/rarity, since a caller that didn't pass one explicitly still
 * needs to know which cache produced the result (e.g. to pick the matching lookup_magic_item vs
 * lookup_magic_item_2024 tool afterward). Returns just a name and rarity, no mechanical bonuses --
 * consistent with create_character_from_srd's unslotted-starting-gear convention (see
 * ROADMAP.md's "Inventory v1 boundaries" note). Throws if partyLevel is out of the valid 1-20
 * range, or if no items exist for the rolled rarity (shouldn't happen given the cached data, but
 * keeps this honest rather than silently returning undefined).
 */
export function generateMagicItemLoot(
  partyLevel: number,
  ruleset: MagicItemRuleset = "2014",
): { name: string; rarity: Rarity; ruleset: MagicItemRuleset } {
  if (partyLevel < 1 || partyLevel > 20) {
    throw new Error(`partyLevel must be between 1 and 20, got ${partyLevel}.`)
  }
  const eligible = eligibleRaritiesForLevel(partyLevel)
  const rarity = weightedPick(eligible.map(r => [r, RARITY_WEIGHTS[r]] as [Rarity, number]))
  const pool = ruleset === "2024" ? listMagicItems2024() : listMagicItems()
  const itemsOfRarity = pool.filter(i => i.rarity === rarity)
  if (itemsOfRarity.length === 0) {
    throw new Error(`No cached magic items found with rarity "${rarity}".`)
  }
  return { name: uniformPick(itemsOfRarity).name, rarity, ruleset }
}

/** Rolls a uniformly-random piece of mundane equipment, from either ruleset's cached equipment. */
export function generateEquipmentLoot(
  ruleset: MagicItemRuleset = "2014",
): { name: string; ruleset: MagicItemRuleset } {
  const pool = ruleset === "2024" ? listEquipment2024() : listEquipment()
  return { name: uniformPick(pool).name, ruleset }
}
