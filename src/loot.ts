/** Pure loot-generation logic built on srd.ts's/srd2024.ts's cached SRD data. No MCP/transport imports. */

import { rollNotation, uniformPick } from "./dice.js"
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

/**
 * Rolls a random magic item appropriate for `partyLevel`, weighted by rarity. Draws from the
 * 2014 SRD's magic-items cache (srd.ts) by default, matching this function's existing behavior --
 * pass `ruleset: "2024"` to draw from the 2024 cache (srd2024.ts) instead. Returns the ruleset
 * actually used alongside the name/rarity, since a caller that didn't pass one explicitly still
 * needs to know which cache produced the result (e.g. to pass the matching ruleset to srd_lookup
 * afterward). Returns just a name and rarity, no mechanical bonuses --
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

interface RawLootMonster {
  name: string
  type: string
  challenge_rating: number
  armor_class: Array<{ armor?: Array<{ name: string }> }>
  actions?: Array<{ name: string }>
}

export interface CreatureLoot {
  creature: string
  items: { name: string; ruleset: MagicItemRuleset; rarity?: Rarity }[]
  /** Coins, in gp (characters track gold as one gp number). */
  gp: number
}

/** Creature types that carry money; anything else only drops gear it visibly uses. */
const COIN_CARRIERS = new Set(["humanoid", "giant"])

/**
 * The monster data names some weapons "Heavy Crossbow" where the equipment list says
 * "Crossbow, heavy": try both orders.
 */
function equipmentNamed(actionName: string, equipment: Map<string, string>): string | undefined {
  const lower = actionName.toLowerCase()
  const words = lower.split(" ")
  const swapped = words.length === 2 ? `${words[1]}, ${words[0]}` : undefined
  return equipment.get(lower) ?? (swapped ? equipment.get(swapped) : undefined)
}

/**
 * Coins by challenge rating.
 * shortcut: our own curve -- the SRD has no treasure tables (same caveat as LEVEL_RARITY_CAPS);
 * move it to a data file if it needs tuning by hand.
 */
function coinsForCR(cr: number): number {
  const n = Math.max(1, Math.ceil(cr))
  if (cr < 1) return rollNotation("1d6").total / 10
  const multiplier = cr <= 4 ? 1 : cr <= 10 ? 10 : 50
  return rollNotation(`${Math.min(n, 100)}d6`).total * multiplier
}

/**
 * What a defeated creature was carrying: the armor its stat block lists, the weapons its attacks
 * are named after, coins by CR (money-carrying types, or anything carrying gear), and a CR-scaled
 * chance of a magic item. Beasts and the like carry nothing. Takes the raw SRD monster (findMonster),
 * since the trimmed stat block doesn't keep armor.
 */
export function lootCreature(raw: unknown): CreatureLoot {
  const monster = raw as RawLootMonster
  const equipment = new Map(listEquipment().map(e => [e.name.toLowerCase(), e.name]))
  const gear = new Set<string>()
  for (const ac of monster.armor_class) for (const armor of ac.armor ?? []) gear.add(armor.name)
  for (const action of monster.actions ?? []) {
    const name = equipmentNamed(action.name, equipment)
    if (name) gear.add(name)
  }
  const items: CreatureLoot["items"] = [...gear].map(name => ({ name, ruleset: "2014" as const }))
  const carriesCoins = COIN_CARRIERS.has(monster.type) || gear.size > 0
  if (!carriesCoins) return { creature: monster.name, items, gp: 0 }
  const cr = monster.challenge_rating
  if (Math.random() < Math.min(0.5, 0.05 + 0.03 * cr)) {
    const item = generateMagicItemLoot(Math.min(20, Math.max(1, Math.ceil(cr))), "2014")
    items.push({ name: item.name, ruleset: item.ruleset, rarity: item.rarity })
  }
  return { creature: monster.name, items, gp: Math.round(coinsForCR(cr) * 100) / 100 }
}
