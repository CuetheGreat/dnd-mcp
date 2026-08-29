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

function findResource(category: string, name: string): unknown {
  const slug = srdSlugify(name)
  const filePath = path.join(srdDir, category, `${slug}.json`)
  if (fs.existsSync(filePath)) {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"))
  }

  const categoryDir = path.join(srdDir, category)
  const slugs = fs
    .readdirSync(categoryDir)
    .filter(file => file.endsWith(".json"))
    .map(file => file.slice(0, -".json".length))
  const match = fuzzyMatch(slug, slugs)
  if (match) {
    return JSON.parse(fs.readFileSync(path.join(categoryDir, `${match}.json`), "utf-8"))
  }

  throw new Error(`SRD ${category.replace(/s$/, "")} "${name}" not found`)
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

export interface WeaponMaterial {
  isMagical?: boolean
  isSilvered?: boolean
  isAdamantine?: boolean
}

/**
 * Evaluates whether a matched damage_resistances/vulnerabilities/immunities detail string's
 * "nonmagical weapons [that aren't silvered/adamantine]" condition actually applies, given the
 * attacking weapon's material. Covers the dominant conditional pattern family in the cached SRD
 * monster set (69 of 72 conditional entries, verified by direct inspection of srd/monsters/*.json:
 * 36 plain "nonmagical weapons", 27 "...that aren't silvered", 6 "...that aren't adamantine") --
 * deliberately not a general grammar, since the remaining 3 entries (damage-source conditions like
 * "damage from spells", temporary-effect conditions, attacker-alignment conditions) don't reduce to
 * a weapon-material flag at all.
 *
 * Returns:
 * - `null` when `detail` is null/undefined, or doesn't mention "nonmagical weapons" at all -- an
 *   unparseable or non-weapon condition; the caller still needs to make a manual judgment call.
 * - `false` when the weapon is magical (a magical weapon always defeats a "nonmagical weapons"
 *   resistance, regardless of any silvered/adamantine carve-out), or when the detail's
 *   silvered/adamantine carve-out is satisfied by the given weapon.
 * - `true` when the "nonmagical weapons" condition matched and no carve-out the weapon satisfies
 *   applies -- the resistance/vulnerability/immunity is actually in effect.
 */
export function evaluateDamageCondition(
  detail: string | null,
  weapon: WeaponMaterial = {},
): boolean | null {
  if (!detail || !detail.toLowerCase().includes("nonmagical weapons")) {
    return null
  }
  if (weapon.isMagical) {
    return false
  }
  const lower = detail.toLowerCase()
  if (lower.includes("aren't silvered") && weapon.isSilvered) {
    return false
  }
  if (lower.includes("aren't adamantine") && weapon.isAdamantine) {
    return false
  }
  return true
}

export interface DamageTypeCheck {
  resistant: boolean
  resistantDetail: string | null
  resistantApplies: boolean | null
  vulnerable: boolean
  vulnerableDetail: string | null
  vulnerableApplies: boolean | null
  immune: boolean
  immuneDetail: string | null
  immuneApplies: boolean | null
}

/**
 * Checks a monster's resistance/vulnerability/immunity to a damage type, matching check_damage_type's
 * existing best-effort substring approach, plus evaluateDamageCondition's weapon-material evaluation
 * for each matched detail. `monster: null` covers the case of a combatant with no linked SRD monster
 * (e.g. a persisted character) -- produces the same all-false/all-null shape as any other no-match
 * branch, rather than a special case the caller has to handle separately.
 */
export function checkDamageType(
  monster: unknown | null,
  damageType: string,
  weapon: WeaponMaterial = {},
): DamageTypeCheck {
  const m = monster as {
    damage_resistances?: string[]
    damage_vulnerabilities?: string[]
    damage_immunities?: string[]
  } | null
  const findMatch = (entries: string[] | undefined): string | null =>
    (entries ?? []).find(e => e.toLowerCase().includes(damageType.toLowerCase())) ?? null

  const resistantDetail = findMatch(m?.damage_resistances)
  const vulnerableDetail = findMatch(m?.damage_vulnerabilities)
  const immuneDetail = findMatch(m?.damage_immunities)

  return {
    resistant: resistantDetail !== null,
    resistantDetail,
    resistantApplies: evaluateDamageCondition(resistantDetail, weapon),
    vulnerable: vulnerableDetail !== null,
    vulnerableDetail,
    vulnerableApplies: evaluateDamageCondition(vulnerableDetail, weapon),
    immune: immuneDetail !== null,
    immuneDetail,
    immuneApplies: evaluateDamageCondition(immuneDetail, weapon),
  }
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
