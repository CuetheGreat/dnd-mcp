/** Pure loot-generation logic built on srd.ts's/srd2024.ts's cached SRD data. No MCP/transport imports. */

import { rollNotation, uniformPick, weightedPick, type Rng } from "./dice.js"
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

/**
 * How often a magic item comes from the player's homebrew when both homebrew and the SRD have one
 * of the rolled rarity. The SRD's list is thin (one 2024 Common), so the blend leans homebrew.
 * shortcut: one fixed share; make it a campaign setting if a player ever wants a different mix.
 */
const HOMEBREW_SHARE = 0.75

/** "Holy Avenger (Longsword)" -> "Holy Avenger": the 2024 SRD lists one entry per base weapon or armor. */
const itemFamily = (name: string) => name.replace(/ \(.*\)$/, "")

/** Picks a family, then one of its variants, so an item listed 39 times isn't 39 times as likely. */
function pickByFamily<T extends { name: string }>(items: T[], rng: Rng): T {
  const family = uniformPick([...new Set(items.map(i => itemFamily(i.name)))], rng)
  return uniformPick(items.filter(i => itemFamily(i.name) === family), rng)
}

/**
 * Rolls a random magic item appropriate for `partyLevel`, weighted by rarity. Draws from the
 * 2014 SRD's magic-items cache (srd.ts) by default -- pass `ruleset: "2024"` for the 2024 cache
 * (srd2024.ts) -- blended with the player's homebrew: when both have an item of the rolled rarity,
 * HOMEBREW_SHARE of picks come from homebrew. Within a side, items are picked family first. Returns
 * the ruleset actually used alongside the name/rarity, since a caller that didn't pass one still
 * needs to know which cache produced the result (e.g. to pass the matching ruleset to srd_lookup
 * afterward), and `homebrew: true` for a homebrew item. Returns just a name and rarity, no
 * mechanical bonuses -- consistent with create_character_from_srd's unslotted-starting-gear
 * convention (see ROADMAP.md's "Inventory v1 boundaries" note). Throws if partyLevel is out of the
 * valid 1-20 range, or if no items exist for the rolled rarity.
 */
export function generateMagicItemLoot(
  partyLevel: number,
  ruleset: MagicItemRuleset = "2014",
  rng: Rng = Math.random,
): { name: string; rarity: Rarity; ruleset: MagicItemRuleset; homebrew?: true } {
  if (partyLevel < 1 || partyLevel > 20) {
    throw new Error(`partyLevel must be between 1 and 20, got ${partyLevel}.`)
  }
  const eligible = eligibleRaritiesForLevel(partyLevel)
  const rarity = weightedPick(eligible, r => RARITY_WEIGHTS[r], rng)
  const pool = ruleset === "2024" ? listMagicItems2024() : listMagicItems()
  const itemsOfRarity = pool.filter(i => i.rarity === rarity)
  if (itemsOfRarity.length === 0) {
    throw new Error(`No cached magic items found with rarity "${rarity}".`)
  }
  const homebrew = itemsOfRarity.filter(i => i.homebrew)
  const srd = itemsOfRarity.filter(i => !i.homebrew)
  const side = homebrew.length === 0 ? srd : srd.length === 0 ? homebrew : rng() < HOMEBREW_SHARE ? homebrew : srd
  const item = pickByFamily(side, rng)
  return { name: item.name, rarity, ruleset, ...(item.homebrew && { homebrew: true as const }) }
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
  items: { name: string; ruleset: MagicItemRuleset; rarity?: Rarity; homebrew?: true }[]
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
    items.push(item)
  }
  return { creature: monster.name, items, gp: Math.round(coinsForCR(cr) * 100) / 100 }
}
