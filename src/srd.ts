/** Read-only lookups against the locally cached D&D 5e SRD data (see scripts/fetchSrd.ts). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { readAllJson, readJson } from "./atomicWrite.js"
import { fuzzyMatch } from "./fuzzyMatch.js"
import { dataDir } from "./paths.js"

const srdDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../srd",
)

/** Player-added stat blocks (see homebrew.ts), saved in the 2014 SRD shape under the same category folder names. Runtime state, so it lives under dataDir, not next to srd/. */
export const homebrewDir = path.join(dataDir, "homebrew")

type HomebrewEntry = { name: string; homebrew?: boolean; equipment_category?: { name: string } }

/** Every homebrew entry in one category folder; none if the folder doesn't exist yet. */
export function readHomebrew<T = HomebrewEntry>(category: string): T[] {
  const dir = path.join(homebrewDir, category)
  if (!fs.existsSync(dir)) return []
  // One hand-edited or sync-damaged file must not break every lookup and list in the category.
  const { items, skipped } = readAllJson<T>(dir)
  for (const problem of skipped) console.error(`Skipping homebrew file: ${problem}`)
  return items
}

/** Carries the homebrew mark through a list helper's projection, so srd_list shows which entries are homebrew. */
export const homebrewMark = (entry: { homebrew?: boolean }) => (entry.homebrew ? { homebrew: true as const } : {})

export const isWeapon = (entry: HomebrewEntry) => entry.equipment_category?.name.toLowerCase() === "weapon"

/**
 * Normalizes a display name to the SRD API's own hyphenated index convention,
 * e.g. "Ammunition, +1" -> "ammunition-1". Distinct from characterStore's
 * slugify, which produces underscores and wouldn't match these index keys.
 */
export function srdSlugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/\+/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/** Per category folder: srdSlugify(entry.name) -> file, for the cached files not named after their entry ("Wererat, Rat Form" is wererat-rat.json). */
const nameIndex = new Map<string, Map<string, string>>()

/** The SRD file in `categoryDir` whose file name or entry name slugs to `name`, if any. Shared with homebrew.ts's SRD-name check. */
export function srdFileFor(categoryDir: string, name: string): string | undefined {
  const slug = srdSlugify(name)
  const direct = path.join(categoryDir, `${slug}.json`)
  if (fs.existsSync(direct)) return direct
  if (!fs.existsSync(categoryDir)) return undefined
  let index = nameIndex.get(categoryDir)
  if (!index) {
    index = new Map()
    for (const file of fs.readdirSync(categoryDir).filter(f => f.endsWith(".json"))) {
      const full = path.join(categoryDir, file)
      index.set(srdSlugify(readJson<{ name: string }>(full).name), full)
    }
    nameIndex.set(categoryDir, index)
  }
  return index.get(slug)
}

/**
 * Looks up `<dir>/<category>/<slug>.json` by exact slug (file name or entry name), then an exact homebrew entry from
 * `homebrew` (a homebrew category folder, optionally filtered), then by fuzzy match over both.
 * Shared with srd2024.ts; `notFoundLabel` is the prefix of the "not found" error (e.g. `SRD monster`).
 */
export function findResourceIn(
  dir: string,
  category: string,
  notFoundLabel: string,
  name: string,
  homebrew?: { category: string; keep?: (entry: HomebrewEntry) => boolean },
): unknown {
  const slug = srdSlugify(name)
  const filePath = srdFileFor(path.join(dir, category), name)
  if (filePath) {
    return readJson(filePath)
  }

  const brew = homebrew ? readHomebrew(homebrew.category).filter(homebrew.keep ?? (() => true)) : []
  const brewBySlug = new Map(brew.map(entry => [srdSlugify(entry.name), entry]))
  const exactBrew = brewBySlug.get(slug)
  if (exactBrew) {
    return exactBrew
  }

  const categoryDir = path.join(dir, category)
  const slugs = fs
    .readdirSync(categoryDir)
    .filter(file => file.endsWith(".json"))
    .map(file => file.slice(0, -".json".length))
  const match = fuzzyMatch(slug, [...slugs, ...brewBySlug.keys()])
  if (match) {
    return brewBySlug.get(match) ?? readJson(path.join(categoryDir, `${match}.json`))
  }

  throw new Error(`${notFoundLabel} "${name}" not found`)
}

/** Every entry in `<dir>/<category>/`, parsed. Shared with srd2024.ts's list helpers. */
export function readCategory<T>(dir: string, category: string): T[] {
  const categoryDir = path.join(dir, category)
  return fs
    .readdirSync(categoryDir)
    .filter(file => file.endsWith(".json"))
    .map(file => readJson<T>(path.join(categoryDir, file)))
}

export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)

/** `withHomebrew` is false only for conditions, which homebrew can't add. */
function findResource(category: string, name: string, withHomebrew = true): unknown {
  return findResourceIn(srdDir, category, `SRD ${category.replace(/s$/, "")}`, name, withHomebrew ? { category } : undefined)
}

/** A 2014 category's cached entries plus that category's homebrew. */
function withHomebrew<T>(category: string): T[] {
  return [...readCategory<T>(srdDir, category), ...readHomebrew<T>(category)]
}

export function findMonster(name: string): unknown {
  return findResource("monsters", name)
}

/** findMonster without its close-guess fallback ("dragon" -> Pseudodragon): a fight, loot or XP needs the exact creature. */
export function findMonsterExact(name: string): unknown {
  const monster = findMonster(name) as { name: string }
  if (srdSlugify(monster.name) !== srdSlugify(name)) {
    throw new Error(`SRD monster "${name}" not found (closest is "${monster.name}"). Use the exact name.`)
  }
  return monster
}

export function findEquipment(name: string): unknown {
  return findResource("equipment", name)
}

export function findMagicItem(name: string): unknown {
  return findResource("magic-items", name)
}

export function findCondition(name: string): unknown {
  return findResource("conditions", name, false)
}

const CP_PER_UNIT: Record<string, number> = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 }

/**
 * Converts a cached equipment entry's `cost` (e.g. `{ quantity: 15, unit: "gp" }`) to a flat gp
 * amount, using standard 5e currency conversion (1gp = 10sp = 50ep... = 100cp = 0.1pp). Throws if
 * the entry has no `cost` or an unrecognized unit -- callers (e.g. sell_item's price-derivation
 * fallback) should treat that as "can't derive a price," not crash. 2024 equipment isn't
 * supported -- srd2024's cost is embedded in free-text names (e.g. "Calligrapher's Supplies (10
 * GP)"), not a typed field like this one.
 */
export function equipmentCostInGold(equipment: unknown): number {
  const cost = (equipment as { cost?: { quantity: number; unit: string } }).cost
  if (!cost) {
    throw new Error("Equipment entry has no cost field")
  }
  const centicopperPerUnit = CP_PER_UNIT[cost.unit]
  if (centicopperPerUnit === undefined) {
    throw new Error(`Unrecognized currency unit "${cost.unit}"`)
  }
  return (cost.quantity * centicopperPerUnit) / 100
}

/**
 * sell_item's default price: half an SRD equipment entry's cost. Only for that exact item (case,
 * spaces and hyphens aside) -- findEquipment's fuzzy fallback would price "Longsword +1" or
 * "Shield +1" as the plain item, so a near-miss throws instead.
 */
export function resaleValueInGold(itemName: string): number {
  const entry = findEquipment(itemName) as { name: string }
  const key = (name: string) => srdSlugify(name).replace(/-/g, "")
  if (key(entry.name) !== key(itemName)) {
    throw new Error(`SRD equipment "${itemName}" not found (closest is "${entry.name}", a different item)`)
  }
  return equipmentCostInGold(entry) / 2
}

/** 15 entries -- small enough to enumerate, unlike monsters/equipment/magic-items. */
export function listConditions(): string[] {
  return readCategory<{ name: string }>(srdDir, "conditions").map(d => d.name).sort()
}

/**
 * 362 entries -- unlike listConditions, too many to eagerly cache, but loot.ts needs the full
 * set (with rarity) to weighted-pick from. Computed at call time; not a hot path.
 */
export function listMagicItems(): { name: string; rarity: string; homebrew?: true }[] {
  return withHomebrew<{ name: string; rarity: { name: string }; homebrew?: boolean }>("magic-items")
    .map(d => ({ name: d.name, rarity: d.rarity.name, ...homebrewMark(d) }))
    .sort(byName)
}

/** 237 entries -- same call-time-computed approach as listMagicItems, for loot.ts's mundane-gear roll. */
export function listEquipment(): { name: string; homebrew?: true }[] {
  return withHomebrew<{ name: string; homebrew?: boolean }>("equipment").map(d => ({ name: d.name, ...homebrewMark(d) })).sort(byName)
}

/** Every cached 2014 monster's name and challenge rating, for srd_list. */
export function listMonsters(): { name: string; cr: number; homebrew?: true }[] {
  return withHomebrew<{ name: string; challenge_rating: number; homebrew?: boolean }>("monsters")
    .map(d => ({ name: d.name, cr: d.challenge_rating, ...homebrewMark(d) }))
    .sort(byName)
}

/** Every cached 2014 monster's name, type and XP, for roll_encounter's pool. */
export function listMonsterXP(): { name: string; type: string; xp: number }[] {
  return withHomebrew<{ name: string; type: string; xp: number }>("monsters").map(({ name, type, xp }) => ({ name, type, xp }))
}

interface RawMonsterAction {
  name: string
  desc: string
  attack_bonus?: number
  dc?: { dc_type: { name: string }; dc_value: number; success_type: string }
  // A versatile weapon's damage is a choose entry: {choose, from: {options: [one-handed, two-handed]}}
  damage?: Array<{ damage_dice?: string; damage_type?: { name: string }; from?: { options: Array<{ damage_dice?: string; damage_type?: { name: string } }> } }>
  usage?: { type: string; dice?: string; min_value?: number; times?: number }
}

interface RawMonster {
  name: string
  size: string
  type: string
  alignment: string
  armor_class: Array<{ value: number }>
  hit_points: number
  hit_dice: string
  speed: Record<string, string>
  strength: number
  dexterity: number
  constitution: number
  intelligence: number
  wisdom: number
  charisma: number
  challenge_rating: number
  xp: number
  damage_vulnerabilities: string[]
  damage_resistances: string[]
  damage_immunities: string[]
  condition_immunities: Array<{ name: string }>
  proficiencies?: Array<{ value: number; proficiency: { index: string } }>
  senses: Record<string, string | number>
  languages: string
  special_abilities?: Array<{ name: string }>
  actions?: RawMonsterAction[]
  legendary_actions?: Array<{ name: string }>
  reactions?: Array<{ name: string }>
}

export interface MonsterAction {
  name: string
  desc: string
  toHit?: number
  /** One entry per damage component, e.g. ["2d10+8 piercing", "2d6 fire"]. */
  damage: string[]
  dc?: { ability: string; value: number; onSave: string }
  usage?: string
}

export interface MonsterStatBlock {
  name: string
  type: string
  ac: number
  hp: number
  hitDice: string
  speed: string
  abilities: Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>
  /** Saving throw bonuses the block lists (proficient saves); other saves use the ability modifier. */
  saves: Partial<Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>>
  cr: number
  xp: number
  vulnerabilities: string[]
  resistances: string[]
  immunities: string[]
  conditionImmunities: string[]
  senses: string
  languages: string
  actions: MonsterAction[]
  specialAbilities: string[]
  legendaryActions: string[]
  reactions: string[]
}

/**
 * What a successful save does. The cached data marks some save-for-half actions (e.g. dragon
 * breath) as success_type "none" while their text says "half as much damage", so the text wins.
 */
function saveOutcome(action: RawMonsterAction): string {
  const type = action.dc?.success_type ?? "none"
  return type === "none" && /half as much damage/i.test(action.desc) ? "half" : type
}

/**
 * The parts of a cached 2014 monster a DM runs a fight from -- AC, HP, speed, ability scores, and
 * attacks with to-hit/damage/save DC -- without the API's urls, indexes and proficiency arrays
 * (about a third the size). Special/legendary/reaction abilities are listed by name; pass
 * detail "full" to srd_lookup for their text.
 */
export function monsterStatBlock(raw: unknown): MonsterStatBlock {
  const m = raw as RawMonster
  const usageText = (u: RawMonsterAction["usage"]) =>
    !u ? undefined : u.type === "recharge on roll" ? `recharge ${u.min_value}-6` : u.times ? `${u.times}/${u.type.replace("per ", "")}` : u.type
  return {
    name: m.name,
    type: `${m.size} ${m.type}, ${m.alignment}`,
    ac: m.armor_class[0]?.value ?? 10,
    hp: m.hit_points,
    hitDice: m.hit_dice,
    speed: Object.entries(m.speed).map(([mode, value]) => `${mode} ${value}`).join(", "),
    abilities: { str: m.strength, dex: m.dexterity, con: m.constitution, int: m.intelligence, wis: m.wisdom, cha: m.charisma },
    saves: Object.fromEntries(
      (m.proficiencies ?? [])
        .filter(p => p.proficiency.index.startsWith("saving-throw-"))
        .map(p => [p.proficiency.index.slice("saving-throw-".length), p.value]),
    ),
    cr: m.challenge_rating,
    xp: m.xp,
    vulnerabilities: m.damage_vulnerabilities,
    resistances: m.damage_resistances,
    immunities: m.damage_immunities,
    conditionImmunities: m.condition_immunities.map(c => c.name),
    senses: Object.entries(m.senses).map(([sense, value]) => `${sense.replace(/_/g, " ")} ${value}`).join(", "),
    languages: m.languages,
    actions: (m.actions ?? []).map(a => ({
      name: a.name,
      desc: a.desc,
      ...(a.attack_bonus !== undefined ? { toHit: a.attack_bonus } : {}),
      damage: (a.damage ?? []).map(d => d.from?.options[0] ?? d).filter(d => d.damage_dice).map(d => `${d.damage_dice}${d.damage_type ? ` ${d.damage_type.name.toLowerCase()}` : ""}`),
      ...(a.dc ? { dc: { ability: a.dc.dc_type.name.toLowerCase(), value: a.dc.dc_value, onSave: saveOutcome(a) } } : {}),
      ...(a.usage ? { usage: usageText(a.usage) } : {}),
    })),
    specialAbilities: (m.special_abilities ?? []).map(s => s.name),
    legendaryActions: (m.legendary_actions ?? []).map(l => l.name),
    reactions: (m.reactions ?? []).map(r => r.name),
  }
}
