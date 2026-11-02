/** Read-only lookups against the locally cached D&D 5e SRD data (see scripts/fetchSrd.ts). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { fuzzyMatch } from "./fuzzyMatch.js"

const srdDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../srd",
)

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

/**
 * Looks up `<dir>/<category>/<slug>.json` by exact slug, then by fuzzy match. Shared with
 * srd2024.ts; `notFoundLabel` is the prefix of the "not found" error (e.g. `SRD monster`).
 */
export function findResourceIn(dir: string, category: string, notFoundLabel: string, name: string): unknown {
  const slug = srdSlugify(name)
  const filePath = path.join(dir, category, `${slug}.json`)
  if (fs.existsSync(filePath)) {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"))
  }

  const categoryDir = path.join(dir, category)
  const slugs = fs
    .readdirSync(categoryDir)
    .filter(file => file.endsWith(".json"))
    .map(file => file.slice(0, -".json".length))
  const match = fuzzyMatch(slug, slugs)
  if (match) {
    return JSON.parse(fs.readFileSync(path.join(categoryDir, `${match}.json`), "utf-8"))
  }

  throw new Error(`${notFoundLabel} "${name}" not found`)
}

function findResource(category: string, name: string): unknown {
  return findResourceIn(srdDir, category, `SRD ${category.replace(/s$/, "")}`, name)
}

export function findMonster(name: string): unknown {
  return findResource("monsters", name)
}

export function findEquipment(name: string): unknown {
  return findResource("equipment", name)
}

export function findMagicItem(name: string): unknown {
  return findResource("magic-items", name)
}

export function findCondition(name: string): unknown {
  return findResource("conditions", name)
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

/** 15 entries -- small enough to enumerate, unlike monsters/equipment/magic-items. */
export function listConditions(): string[] {
  const conditionsDir = path.join(srdDir, "conditions")
  return fs
    .readdirSync(conditionsDir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const data = JSON.parse(
        fs.readFileSync(path.join(conditionsDir, file), "utf-8"),
      ) as { name: string }
      return data.name
    })
    .sort()
}

/**
 * 362 entries -- unlike listConditions, too many to eagerly cache, but loot.ts needs the full
 * set (with rarity) to weighted-pick from. Computed at call time; not a hot path.
 */
export function listMagicItems(): { name: string; rarity: string }[] {
  const magicItemsDir = path.join(srdDir, "magic-items")
  return fs
    .readdirSync(magicItemsDir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const data = JSON.parse(
        fs.readFileSync(path.join(magicItemsDir, file), "utf-8"),
      ) as { name: string; rarity: { name: string } }
      return { name: data.name, rarity: data.rarity.name }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** 237 entries -- same call-time-computed approach as listMagicItems, for loot.ts's mundane-gear roll. */
export function listEquipment(): { name: string }[] {
  const equipmentDir = path.join(srdDir, "equipment")
  return fs
    .readdirSync(equipmentDir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const data = JSON.parse(
        fs.readFileSync(path.join(equipmentDir, file), "utf-8"),
      ) as { name: string }
      return { name: data.name }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}
