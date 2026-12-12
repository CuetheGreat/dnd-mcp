/**
 * Player-added monsters, weapons and items: validates a stat block Claude transcribed from a
 * homebrew page and saves it under dataDir/homebrew/, in the raw 2014 SRD shape so srd.ts's and
 * srd2024.ts's find/list helpers serve it to every tool unchanged. No MCP/transport imports.
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { z } from "zod"
import { atomicWriteFileSync, readJson } from "./atomicWrite.js"
import { parseDamageNotation, parseNotation } from "./dice.js"
import { homebrewDir, srdFileFor, srdSlugify } from "./srd.js"
import { baseArmor, baseWeaponProfile, itemMechanicsSchema } from "./srd2024.js"

export const HOMEBREW_KINDS = ["monster", "weapon", "armor", "item"] as const
export type HomebrewKind = (typeof HOMEBREW_KINDS)[number]

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
/** Every SRD folder (either rulebook) a homebrew name must not collide with. Weapons, armor and items share one list, since weapon/armor lookups read homebrew magic items too. */
const ITEM_FOLDERS = ["srd/equipment", "srd/magic-items", "srd2024/equipment", "srd2024/weapons", "srd2024/armor", "srd2024/magic-items"]
const srdFolders = (kind: HomebrewKind) => (kind === "monster" ? ["srd/monsters"] : ITEM_FOLDERS)
/** Homebrew folders (the names srd/ uses, so srd.ts reads both alike). A weapon, armor or item with a rarity is a magic item. */
const ITEM_HOMEBREW_FOLDERS = ["equipment", "magic-items"]

const parses = (parse: (notation: string) => unknown) =>
  z.string().trim().refine(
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
const rarity = z.object({ name: z.enum(["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact", "Varies"]) }).passthrough()
const cost = z.object({ quantity: z.number().min(0), unit: z.enum(["cp", "sp", "ep", "gp", "pp"]) })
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
  .describe('Worn AC, e.g. plate { base: 18, dex_bonus: false }, studded leather { base: 12, dex_bonus: true }, half plate { base: 15, dex_bonus: true, max_bonus: 2 }')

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

/** Each kind's fields, in the raw 2014 SRD shape. Plain objects, so index.ts uses them as tool input schemas; cross-field rules live in REFINE. */
export const monsterInput = z
  .object({
    name: z.string().trim().min(1),
    size: z.enum(["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]),
    type: z.string().trim().toLowerCase().min(1).describe('e.g. "construct"'),
    alignment: z.string().default("unaligned"),
    armor_class: z.array(z.object({ value: z.number().int().min(1).max(30), armor: z.array(named).optional() }).passthrough()).min(1),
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
    actions: z
      .array(action)
      .default([])
      .describe(
        'e.g. { name: "Slam", desc, attack_bonus: 7, damage: [{ damage_dice: "2d10+5", damage_type: { name: "Bludgeoning" } }] } or a save ' +
          '{ name: "Cone of Fire", desc, dc: { dc_type: { name: "DEX" }, dc_value: 16, success_type: "half" }, damage: [...], usage: { type: "recharge on roll", dice: "1d6", min_value: 5 } }',
      ),
    legendary_actions: z.array(ability).default([]),
    reactions: z.array(ability).default([]),
  })
  .passthrough()

const itemBase = {
  name: z.string().trim().min(1),
  desc: paragraphs,
  rarity: rarity.optional().describe("Only for a magic item; with it the entry is saved as a magic item"),
  cost: cost.optional(),
  weight: z.number().min(0).optional(),
  mechanics: itemMechanicsSchema.optional(),
}

export const weaponInput = z
  .object({
    ...itemBase,
    damage: damage
      .optional()
      .describe('The weapon\'s own dice, e.g. { damage_dice: "1d8", damage_type: { name: "Slashing" } }. Leave out for a magic weapon built on a base weapon (base_weapon), or on one chosen per copy (an "any sword")'),
    base_weapon: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe('The weapon this magic weapon is built on, whose dice, type and properties it rolls, e.g. "Sickle". Not with damage; leave both out to choose the base per copy'),
    bonus: z.number().int().min(1).max(3).optional().describe("The +N to attack and damage rolls of a +1/+2/+3 weapon"),
    two_handed_damage: damage.optional(),
    extra_damage: z
      .array(damage.extend({ damage_type: named.optional(), vs: z.string().trim().min(1).optional() }))
      .optional()
      .describe(
        'Damage added on every hit, e.g. [{ damage_dice: "1d6", damage_type: { name: "Fire" } }]. No damage_type means the base weapon\'s type; ' +
          'vs limits it to one creature type, e.g. { damage_dice: "3d6", vs: "dragon" }',
      ),
    properties: z.array(named).optional().describe('e.g. [{ name: "Finesse" }, { name: "Light" }]'),
    weapon_category: z.string().optional().describe('"Simple" or "Martial"'),
    weapon_range: z.enum(["Melee", "Ranged"]).optional(),
    range: z.object({ normal: z.number().int().min(0), long: z.number().int().min(0).optional() }).passthrough().optional(),
    mastery: ability.optional().describe("2024 Weapon Mastery (e.g. Topple), kept as text for the DM"),
  })
  .passthrough()

export const armorInput = z
  .object({
    ...itemBase,
    armor_class: armorClass.optional(),
    base_armor: z
      .string()
      .trim()
      .min(1)
      .optional()
      .describe('The armor this magic armor is built on, whose AC it uses, e.g. "Chain Mail". Not with armor_class; leave both out to choose the base per copy (an "any medium or heavy armor")'),
    armor_category: z.string().optional().describe('"Light", "Medium" or "Heavy"'),
    str_minimum: z.number().int().min(0).max(30).optional(),
    stealth_disadvantage: z.boolean().optional(),
  })
  .passthrough()

export const itemInput = z
  .object({
    ...itemBase,
    equipment_category: named.optional().describe('e.g. { name: "Potion" }; defaults to Wondrous Items for a magic item, Adventuring Gear otherwise'),
  })
  .passthrough()

const INPUT: Record<HomebrewKind, z.AnyZodObject> = { monster: monsterInput, weapon: weaponInput, armor: armorInput, item: itemInput }

/** Passthrough keeps unknown keys, and weapon/armor readers act on these ones, so they must come in through the tool that checks them. */
function rejectKeys(entry: Record<string, unknown>, ctx: z.RefinementCtx, keys: string[], tool: string): void {
  for (const key of keys.filter(k => k in entry)) ctx.addIssue({ code: "custom", path: [key], message: `use ${tool} for ${key}` })
}

/** Cross-field rules, kept out of the input schemas so those stay plain objects. */
const REFINE: Partial<Record<HomebrewKind, (entry: Record<string, unknown>, ctx: z.RefinementCtx) => void>> = {
  monster: (m, ctx) => {
    // Saves are read only from proficiencies; a natural saving_throws key would be kept and silently ignored.
    if ("saving_throws" in m) {
      ctx.addIssue({ code: "custom", path: ["saving_throws"], message: 'put saves in proficiencies, e.g. [{ value: 6, proficiency: { index: "saving-throw-con" } }]' })
    }
    ;(m.actions as Array<{ usage?: { type: string; min_value?: number } }>).forEach((a, i) => {
      if (a.usage && /recharge on roll/i.test(a.usage.type) && a.usage.min_value === undefined) {
        ctx.addIssue({ code: "custom", path: ["actions", i, "usage", "min_value"], message: 'a recharge needs min_value (Recharge 5-6 is { type: "recharge on roll", dice: "1d6", min_value: 5 })' })
      }
    })
  },
  weapon: (w, ctx) => {
    if (w.base_weapon === undefined) return
    if (w.damage) ctx.addIssue({ code: "custom", path: ["base_weapon"], message: "give damage or base_weapon, not both" })
    try {
      baseWeaponProfile(w.base_weapon as string)
    } catch (error) {
      ctx.addIssue({ code: "custom", path: ["base_weapon"], message: (error as Error).message })
    }
  },
  armor: (e, ctx) => {
    rejectKeys(e, ctx, ["damage", "extra_damage"], "homebrew_add_weapon")
    if (e.base_armor === undefined) return
    if (e.armor_class) ctx.addIssue({ code: "custom", path: ["base_armor"], message: "give armor_class or base_armor, not both" })
    try {
      baseArmor(e.base_armor as string)
    } catch (error) {
      ctx.addIssue({ code: "custom", path: ["base_armor"], message: (error as Error).message })
    }
  },
  item: (e, ctx) => {
    rejectKeys(e, ctx, ["damage", "extra_damage"], "homebrew_add_weapon")
    rejectKeys(e, ctx, ["armor_class", "base_armor"], "homebrew_add_armor")
    const category = (e.equipment_category as { name: string } | undefined)?.name.toLowerCase()
    if (category === "weapon" || category === "armor") {
      ctx.addIssue({ code: "custom", path: ["equipment_category"], message: `use homebrew_add_${category} for a ${category}` })
    }
  },
}

/** What a saved entry is, read from the fields readers use (so files from before the per-kind tools sort the same way). */
function kindOf(folder: string, entry: { equipment_category?: { name: string }; armor_class?: unknown }): HomebrewKind {
  if (folder === "monsters") return "monster"
  const category = entry.equipment_category?.name.toLowerCase()
  if (category === "weapon") return "weapon"
  if (category === "armor" || (entry.armor_class && !Array.isArray(entry.armor_class))) return "armor"
  return "item"
}

/** The 2014 equipment_category readers (isWeapon, homebrewArmor, loot) expect, and the folder the entry goes in. */
function placement(kind: HomebrewKind, entry: Record<string, unknown>): { folder: string; category?: { name: string } } {
  if (kind === "monster") return { folder: "monsters" }
  const folder = entry.rarity ? "magic-items" : "equipment"
  if (kind === "weapon") return { folder, category: { name: "Weapon" } }
  if (kind === "armor") return { folder, category: { name: "Armor" } }
  return { folder, category: (entry.equipment_category as { name: string } | undefined) ?? { name: entry.rarity ? "Wondrous Items" : "Adventuring Gear" } }
}

const homebrewFile = (folder: string, slug: string) => path.join(homebrewDir, folder, `${slug}.json`)
const foldersFor = (kind: HomebrewKind) => (kind === "monster" ? ["monsters"] : ITEM_HOMEBREW_FOLDERS)
/** The saved file of this kind's slug, in whichever folder it went to. */
function existingFile(kind: HomebrewKind, slug: string): string | undefined {
  return foldersFor(kind).map(folder => homebrewFile(folder, slug)).find(file => fs.existsSync(file))
}

function slugOrThrow(name: string): string {
  const slug = srdSlugify(name)
  if (!slug) throw new Error(`"${name}" isn't a usable name -- it needs at least one letter or digit.`)
  return slug
}

/** Validates and saves one homebrew entry; returns what was saved. Refuses SRD names, and an existing homebrew name unless `replace`. */
export function addHomebrew(kind: HomebrewKind, entry: unknown, replace = false): { entry: Record<string, unknown>; replaced: boolean } {
  const refine = REFINE[kind]
  const parsed = (refine ? INPUT[kind].superRefine(refine) : INPUT[kind]).safeParse(entry)
  if (!parsed.success) {
    const problems = parsed.error.issues.map(i => `${i.path.join(".") || "(entry)"}: ${i.message}`)
    throw new Error(`Invalid homebrew ${kind}: ${problems.join("; ")}`)
  }
  const data = parsed.data as Record<string, unknown> & { name: string }
  const slug = slugOrThrow(data.name)
  const srdFolder = srdFolders(kind).find(folder => srdFileFor(path.join(repoRoot, folder), data.name))
  if (srdFolder) {
    throw new Error(`"${data.name}" is already an SRD entry (${srdFolder}). Pick a different name, e.g. "${data.name} (Homebrew)".`)
  }
  const previous = existingFile(kind, slug)
  // Weapons, armor and items share folders, so the same slug can hold another kind: replace must never cross kinds.
  const previousKind = previous && !unparsable(previous) && kindOf(path.basename(path.dirname(previous)), readJson(previous))
  if (previousKind && previousKind !== kind) {
    throw new Error(`"${data.name}" is already a homebrew ${previousKind}. Pick a different name, or remove_homebrew the ${previousKind} first.`)
  }
  if (previous && !replace) throw new Error(`Homebrew "${data.name}" already exists. Pass replace: true to overwrite it.`)
  const { folder, category } = placement(kind, data)
  const saved = { ...data, ...(category && { equipment_category: category }), index: slug, homebrew: true }
  const file = homebrewFile(folder, slug)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  atomicWriteFileSync(file, JSON.stringify(saved, null, 2))
  // Adding or dropping a rarity moves the entry between equipment and magic-items.
  if (previous && previous !== file) fs.unlinkSync(previous)
  return { entry: saved, replaced: Boolean(previous) }
}

/** A file readHomebrew skips (bad JSON, or not an object with a string name): its kind can't be told, so remove_homebrew may delete it. */
function unparsable(file: string): boolean {
  try {
    const value = readJson<unknown>(file)
    return typeof value !== "object" || value === null || typeof (value as { name?: unknown }).name !== "string"
  } catch {
    return true
  }
}

export function removeHomebrew(kind: HomebrewKind, name: string): void {
  const slug = slugOrThrow(name)
  const file = foldersFor(kind)
    .map(folder => ({ folder, file: homebrewFile(folder, slug) }))
    .find(({ folder, file }) => fs.existsSync(file) && (unparsable(file) || kindOf(folder, readJson(file)) === kind))
  if (!file) throw new Error(`No homebrew ${kind} named "${name}". srd_list shows homebrew entries marked homebrew: true.`)
  fs.unlinkSync(file.file)
}
