/**
 * Player-added monsters, weapons and items: validates a stat block Claude transcribed from a
 * homebrew page and saves it under dataDir/homebrew/, in the raw 2014 SRD shape so srd.ts's and
 * srd2024.ts's find/list helpers serve it to every tool unchanged. No MCP/transport imports.
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { z } from "zod"
import { atomicWriteFileSync } from "./atomicWrite.js"
import { parseDamageNotation, parseNotation } from "./dice.js"
import { homebrewDir, srdFileFor, srdSlugify } from "./srd.js"

export const HOMEBREW_CATEGORIES = ["monster", "equipment", "magic_item"] as const
export type HomebrewCategory = (typeof HOMEBREW_CATEGORIES)[number]

/** The homebrew folder per category -- the same names srd/ uses, so srd.ts reads both alike. */
const FOLDER: Record<HomebrewCategory, string> = { monster: "monsters", equipment: "equipment", magic_item: "magic-items" }

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
/** Every SRD folder (either rulebook) a homebrew name must not collide with, per category. Equipment and magic items share one list, since weapon/armor lookups read homebrew magic items too. */
const ITEM_FOLDERS = ["srd/equipment", "srd/magic-items", "srd2024/equipment", "srd2024/weapons", "srd2024/armor", "srd2024/magic-items"]
const SRD_FOLDERS: Record<HomebrewCategory, string[]> = {
  monster: ["srd/monsters"],
  equipment: ITEM_FOLDERS,
  magic_item: ITEM_FOLDERS,
}

const parses = (parse: (notation: string) => unknown) =>
  z.string().refine(
    notation => {
      try {
        parse(notation)
        return true
      } catch {
        return false
      }
    },
    notation => ({ message: `invalid dice notation "${notation}" (use e.g. "2d10+5")` }),
  )
const dice = parses(parseNotation)
const named = z.object({ name: z.string().min(1) }).passthrough()
/** Damage may also be a flat number ("1"), as some SRD creatures deal. */
const damage = z.object({ damage_dice: parses(parseDamageNotation), damage_type: named }).passthrough()
const ability = z.object({ name: z.string().min(1), desc: z.string() }).passthrough()
/** SRD equipment and magic items keep desc as an array of paragraphs; a single string is accepted too. */
const paragraphs = z.preprocess(v => (typeof v === "string" ? [v] : v), z.array(z.string())).default([])
const score = z.number().int().min(1).max(30)
/** Worn armor's AC in the 2014 SRD equipment shape (plate: { base: 18, dex_bonus: false }); srd2024.ts turns it into ac_display so AC is computed from it. */
const armorClass = z
  .object({ base: z.number().int().min(1).max(30), dex_bonus: z.boolean(), max_bonus: z.number().int().min(0).max(10).optional() })
  .strict()
  .optional()

const action = ability.extend({
  attack_bonus: z.number().int().min(-5).max(30).optional(),
  damage: z.array(damage).default([]),
  dc: z
    .object({
      dc_type: z.object({ name: z.string().regex(/^(str|dex|con|int|wis|cha)$/i, "must be STR, DEX, CON, INT, WIS or CHA") }).passthrough(),
      dc_value: z.number().int().min(1).max(30),
      success_type: z.enum(["none", "half", "other"]),
    })
    .passthrough()
    .optional(),
  usage: z
    .object({ type: z.string().min(1), dice: z.string().optional(), min_value: z.number().int().min(1).max(6).optional(), times: z.number().int().min(1).optional() })
    .passthrough()
    .optional(),
})

const monster = z
  .object({
    name: z.string().trim().min(1),
    size: z.enum(["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]),
    type: z.string().min(1),
    alignment: z.string().default("unaligned"),
    armor_class: z.array(z.object({ value: z.number().int().min(1).max(30) }).passthrough()).min(1),
    hit_points: z.number().int().min(1),
    hit_dice: dice,
    speed: z.record(z.string()),
    strength: score,
    dexterity: score,
    constitution: score,
    intelligence: score,
    wisdom: score,
    charisma: score,
    challenge_rating: z.number().min(0).max(30),
    xp: z.number().int().min(0),
    proficiencies: z.array(z.object({ value: z.number().int(), proficiency: z.object({ index: z.string() }).passthrough() }).passthrough()).default([]),
    damage_vulnerabilities: z.array(z.string()).default([]),
    damage_resistances: z.array(z.string()).default([]),
    damage_immunities: z.array(z.string()).default([]),
    condition_immunities: z.array(named).default([]),
    senses: z.record(z.union([z.string(), z.number()])).default({}),
    languages: z.string().default(""),
    special_abilities: z.array(ability).default([]),
    actions: z.array(action).default([]),
    legendary_actions: z.array(ability).default([]),
    reactions: z.array(ability).default([]),
  })
  .passthrough()
  // Saves are read only from proficiencies; a natural saving_throws key would be kept and silently ignored.
  .refine(m => !("saving_throws" in m), {
    message: 'put saves in proficiencies, e.g. [{ value: 6, proficiency: { index: "saving-throw-con" } }]',
    path: ["saving_throws"],
  })

const equipment = z
  .object({
    name: z.string().trim().min(1),
    equipment_category: named,
    desc: paragraphs,
    cost: z.object({ quantity: z.number().min(0), unit: z.enum(["cp", "sp", "ep", "gp", "pp"]) }).optional(),
    damage: damage.optional(),
    two_handed_damage: damage.optional(),
    /** Damage added on every hit (e.g. 1d6 fire on a flame tongue), rolled by a weapon attack. */
    extra_damage: z.array(damage).optional(),
    /** 2024 Weapon Mastery (e.g. Topple), kept as text for the DM. */
    mastery: ability.optional(),
    armor_class: armorClass,
  })
  .passthrough()
  .refine(e => e.equipment_category.name !== "Weapon" || e.damage, { message: "a weapon needs damage dice", path: ["damage"] })

const magicItem = z
  .object({
    name: z.string().trim().min(1),
    rarity: z.object({ name: z.enum(["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact", "Varies"]) }).passthrough(),
    equipment_category: named.default({ name: "Wondrous Items" }),
    desc: paragraphs,
    armor_class: armorClass,
    /** A magic weapon's own dice and on-hit extras, as on homebrew equipment; weapon attacks roll them. */
    damage: damage.optional(),
    extra_damage: z.array(damage).optional(),
  })
  .passthrough()

const SCHEMA: Record<HomebrewCategory, z.ZodType<{ name: string }, z.ZodTypeDef, unknown>> = { monster, equipment, magic_item: magicItem }

function homebrewFile(category: HomebrewCategory, slug: string): string {
  return path.join(homebrewDir, FOLDER[category], `${slug}.json`)
}

function slugOrThrow(name: string): string {
  const slug = srdSlugify(name)
  if (!slug) throw new Error(`"${name}" isn't a usable name -- it needs at least one letter or digit.`)
  return slug
}

/** Validates and saves one homebrew entry; returns what was saved. Refuses SRD names, and an existing homebrew name unless `replace`. */
export function addHomebrew(category: HomebrewCategory, entry: unknown, replace = false): { entry: Record<string, unknown>; replaced: boolean } {
  const parsed = SCHEMA[category].safeParse(entry)
  if (!parsed.success) {
    const problems = parsed.error.issues.map(i => `${i.path.join(".") || "(entry)"}: ${i.message}`)
    throw new Error(`Invalid homebrew ${category}: ${problems.join("; ")}`)
  }
  const slug = slugOrThrow(parsed.data.name)
  const srdFolder = SRD_FOLDERS[category].find(folder => srdFileFor(path.join(repoRoot, folder), parsed.data.name))
  if (srdFolder) {
    throw new Error(`"${parsed.data.name}" is already an SRD ${category.replace("_", " ")} (${srdFolder}). Pick a different name, e.g. "${parsed.data.name} (Homebrew)".`)
  }
  const file = homebrewFile(category, slug)
  const replaced = fs.existsSync(file)
  if (replaced && !replace) {
    throw new Error(`Homebrew ${category.replace("_", " ")} "${parsed.data.name}" already exists. Pass replace: true to overwrite it.`)
  }
  const saved = { ...parsed.data, index: slug, homebrew: true }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  atomicWriteFileSync(file, JSON.stringify(saved, null, 2))
  return { entry: saved, replaced }
}

export function removeHomebrew(category: HomebrewCategory, name: string): void {
  const file = homebrewFile(category, slugOrThrow(name))
  if (!fs.existsSync(file)) {
    throw new Error(`No homebrew ${category.replace("_", " ")} named "${name}". srd_list shows homebrew entries marked homebrew: true.`)
  }
  fs.unlinkSync(file)
}
