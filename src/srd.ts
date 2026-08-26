/** Read-only lookups against the locally cached D&D 5e SRD data (see scripts/fetchSrd.ts). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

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

function findResource(category: string, name: string): unknown {
  const slug = srdSlugify(name)
  const filePath = path.join(srdDir, category, `${slug}.json`)
  if (!fs.existsSync(filePath)) {
    throw new Error(`SRD ${category.replace(/s$/, "")} "${name}" not found`)
  }
  return JSON.parse(fs.readFileSync(filePath, "utf-8"))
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
