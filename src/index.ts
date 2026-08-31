#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { Campaign, type Quest } from "./campaign.js"
import { listCampaignSeeds, loadCampaignSeed, randomCampaignSeed, getBBEGToneMismatchNote } from "./campaignSeed.js"
import {
  exists as campaignExists,
  load as loadCampaign,
  save as saveCampaign,
  existsNamed as campaignExistsNamed,
  loadNamed as loadCampaignNamed,
  deleteNamed as deleteCampaignNamed,
  list as listCampaignsStore,
  getActiveName as getActiveCampaignName,
  setActive as setActiveCampaign,
} from "./campaignStore.js"
import { Character, abilityModifier, tickConditionsList, characterSummary, type Resource } from "./character.js"
import { buildCharacterFromSRD, classFeatureProgressionsAtLevel, resolveLevelUp } from "./characterBuilder.js"
import { exists, loadOrThrow, save, deleteCharacter, listCharacters, slugify } from "./characterStore.js"
import {
  generateInitiativeList,
  roll4d6DropLowest,
  rollCheck,
  rollD20,
  rollDamage,
  rollNotation,
} from "./dice.js"
import { Encounter, suggestEncounterDifficulty, type Combatant } from "./encounter.js"
import * as encounterStore from "./encounterStore.js"
import {
  flavorForAttack,
  flavorForCheck,
  flavorForD20,
  flavorForDamage,
  flavorForDeathSave,
  flavorForGenericCheck,
  flavorForRoll,
} from "./flavor.js"
import { generateEquipmentLoot, generateMagicItemLoot } from "./loot.js"
import {
  findBBEG,
  findLocation,
  findNPC,
  findQuestHook,
  listBBEGs,
  listLocations,
  listNPCs,
  listQuestHooks,
} from "./lore.js"
import {
  checkDamageType,
  equipmentCostInGold,
  findCondition,
  findEquipment,
  findMagicItem,
  findMonster,
  listConditions,
} from "./srd.js"
import {
  findBackground2024,
  findClass2024,
  findEquipment2024,
  findFeat2024,
  findMagicItem2024,
  findSpecies2024,
  parseSizeCategory,
  findSpell2024,
  findSubclass2024,
  findWeapon2024,
  listBackgrounds2024,
  listClasses2024,
  listFeats2024,
  listMagicItems2024,
  listSpecies2024,
  listSubclasses2024,
  listWeapons2024,
} from "./srd2024.js"

const server = new McpServer(
  {
    name: "dnd-mcp",
    version: "0.1.0",
  },
  {
    instructions:
      "SESSION START: before doing anything else -- before narrating, before answering a question, before any other " +
      "tool call -- call get_campaign to load the current campaign state and pick up where the story actually left off. " +
      "Do this once at the start of a session even if the user's first message seems unrelated to the campaign; skipping " +
      "it risks contradicting established quests/NPCs/locations you haven't loaded yet.\n\n" +
      "You are acting as a Dungeon Master using these tools to run a live, interactive D&D campaign for a human player. " +
      "This is a turn-based conversation, not a story to write in one pass: after narrating a scene, an NPC's dialogue, " +
      "or the outcome of a single action (including one combat round), STOP and wait for the player's next message before " +
      "narrating further or calling more tools. Never resolve multiple player turns, an entire encounter, or an extended " +
      "stretch of the campaign in one uninterrupted burst -- the player must get to decide what their character does at " +
      "each decision point. Use start_encounter/next_turn to advance combat one turn at a time, and only log campaign " +
      "events (add_log_entry, update_quest, etc.) once the player's choice is known, not preemptively.\n\n" +
      "HARD RULE ON DIALOGUE: never write a line in the form \"That's not X, that's Y\" (or \"not... but...\", " +
      "\"no... just...\") -- e.g. NEVER write something like \"that's not a warning shot, that's a killing blow\" or " +
      "\"that's not the Hunger the songs warn of.\" This construction is banned outright, not just discouraged, because " +
      "it's a reflexive habit that creeps back in even when told to write plainly -- if a line you're about to write " +
      "fits this template, stop and rewrite it to state the point directly instead (e.g. \"if we're lucky, that rockslide " +
      "kills it outright\" instead of \"that's not a warning shot, that's a killing blow\"). Also: give each NPC distinct " +
      "phrasing/rhythm instead of letting them all reach for the same rhetorical moves, and don't attach a physical-tell " +
      "gesture to nearly every line of dialogue -- only describe a beat when it changes what the player needs to know or " +
      "decide. Narrate and write dialogue the way a person actually talks, not like literary prose.",
  },
)

server.registerTool(
  "roll",
  {
    title: "Roll dice",
    description:
      'Roll dice using standard notation, e.g. "2d6+3", "1d20", "4d8-1".',
    inputSchema: z.object({
      notation: z.string().describe('Dice notation, e.g. "2d6+3"'),
    }).strict(),
  },
  async ({ notation }) => {
    const result = rollNotation(notation)
    return {
      content: [{ type: "text", text: JSON.stringify({ ...result, flavor: flavorForRoll(result) }) }],
    }
  },
)

server.registerTool(
  "roll_d20",
  {
    title: "Roll a d20",
    description:
      "Roll a d20 for an attack or ability check, with optional advantage/disadvantage.",
    inputSchema: z.object({
      modifier: z
        .number()
        .int()
        .default(0)
        .describe("Flat modifier to add to the roll"),
      advantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the higher"),
      disadvantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the lower"),
    }).strict(),
  },
  async ({ modifier, advantage, disadvantage }) => {
    const result = rollD20({ modifier, advantage, disadvantage })
    return {
      content: [{ type: "text", text: JSON.stringify({ ...result, flavor: flavorForD20(result) }) }],
    }
  },
)

server.registerTool(
  "roll_check",
  {
    title: "Roll a check against a DC",
    description:
      "Roll a d20-based ability check, saving throw, or attack and compare it against a target DC/AC.",
    inputSchema: z.object({
      dc: z.number().int().describe("Target Difficulty Class or Armor Class"),
      modifier: z
        .number()
        .int()
        .default(0)
        .describe("Flat modifier to add to the roll"),
      advantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the higher"),
      disadvantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the lower"),
    }).strict(),
  },
  async ({ dc, modifier, advantage, disadvantage }) => {
    const result = rollCheck(dc, { modifier, advantage, disadvantage })
    return {
      content: [{ type: "text", text: JSON.stringify({ ...result, flavor: flavorForGenericCheck(result) }) }],
    }
  },
)

server.registerTool(
  "roll_damage",
  {
    title: "Roll attack damage",
    description: "Roll damage for an attack, using standard dice notation",
    inputSchema: z.object({
      notation: z.string().describe('Dice notation, e.g. "2d6+3"'),
      critical: z
        .boolean()
        .default(false)
        .describe("Critical hit: roll the damage dice twice"),
      vulnerable: z
        .boolean()
        .default(false)
        .describe("Target is vulnerable: double the damage"),
      resistant: z
        .boolean()
        .default(false)
        .describe("Target is resistant: halve the damage"),
    }).strict(),
  },
  async ({ notation, critical, vulnerable, resistant }) => {
    const result = rollDamage(notation, critical, vulnerable, resistant)
    return {
      content: [{ type: "text", text: JSON.stringify({ ...result, flavor: flavorForDamage(result) }) }],
    }
  },
)

server.registerTool(
  "ability_score_generator",
  {
    title: "Roll one ability score",
    description:
      "Roll a single ability score for a D&D character using the standard method (4d6 drop lowest). Call this once per ability score -- six times total for STR/DEX/CON/INT/WIS/CHA.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const result = roll4d6DropLowest()
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "initiative_list",
  {
    title: "Generate an initiative list",
    description:
      "Generate an initiative list for a group of combatants, rolling a d20 for each and sorting by initiative order.",
    inputSchema: z.object({
      combatants: z
        .array(
          z.object({
            name: z.string().describe("Name of the combatant"),
            modifier: z
              .number()
              .int()
              .default(0)
              .describe("Flat modifier to add to the initiative roll"),
          }),
        )
        .describe("List of combatants with their initiative modifiers"),
    }).strict(),
  },
  async ({ combatants }) => {
    const resolved = combatants.map(({ name, modifier }) => {
      if (exists(name)) {
        const character = loadOrThrow(name)
        return { name, modifier: character.abilityModifier("dex") }
      }
      return { name, modifier }
    })
    const result = generateInitiativeList(resolved)
    return { content: [{ type: "text", text: JSON.stringify(result) }] }
  },
)

/* -- Character Management Tooling -- */

server.registerTool(
  "create_character",
  {
    title: "Create a new character",
    description:
      "Create a new character with a name, ability scores, and hit points.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      abilityScores: z
        .object({
          str: z.number().int().describe("Strength score"),
          dex: z.number().int().describe("Dexterity score"),
          con: z.number().int().describe("Constitution score"),
          int: z.number().int().describe("Intelligence score"),
          wis: z.number().int().describe("Wisdom score"),
          cha: z.number().int().describe("Charisma score"),
        })
        .describe("Ability scores for the character"),
      maxHP: z.number().int().describe("Maximum hit points"),
      ac: z.number().int().describe("Armor Class"),
      isPlayerCharacter: z
        .boolean()
        .default(false)
        .describe("True for the human player's own character, false for a companion/NPC-turned-character."),
    }).strict(),
  },
  async ({ name, abilityScores, maxHP, ac, isPlayerCharacter }) => {
    if (!exists(name)) {
      const character = new Character({ name, abilityScores, maxHP, ac, isPlayerCharacter })
      save(character)
      return {
        content: [
          { type: "text", text: `Character "${name}" created and saved.` },
        ],
      }
    }

    throw new Error(`Character "${name}" already exists. Use a different name.`)
  },
)

const abilityIncreaseSchema = z
  .object({
    str: z.number().int().optional(),
    dex: z.number().int().optional(),
    con: z.number().int().optional(),
    int: z.number().int().optional(),
    wis: z.number().int().optional(),
    cha: z.number().int().optional(),
  })
  .describe(
    "The chosen split of the background's ability score increase, e.g. { int: 2, wis: 1 } or { int: 1, wis: 1, cha: 1 } -- must total +3 across abilities the background allows.",
  )

server.registerTool(
  "create_character_from_srd",
  {
    title: "Create a character from SRD 2024 data",
    description:
      "Create a new level-1 character from real 2024 SRD species/class/background data -- ability score increase, hit points, and armor class are derived rather than freeform.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      species: z.string().describe('SRD species name, e.g. "Elf"'),
      class: z.string().describe('SRD base class name, e.g. "Fighter"'),
      background: z.string().describe('SRD background name, e.g. "Acolyte"'),
      abilityScores: z
        .object({
          str: z.number().int().describe("Strength score"),
          dex: z.number().int().describe("Dexterity score"),
          con: z.number().int().describe("Constitution score"),
          int: z.number().int().describe("Intelligence score"),
          wis: z.number().int().describe("Wisdom score"),
          cha: z.number().int().describe("Charisma score"),
        })
        .describe("Base ability scores, before the background's increase is applied"),
      abilityScoreIncrease: abilityIncreaseSchema,
      armor: z
        .string()
        .optional()
        .describe('SRD 2024 armor name, e.g. "Leather Armor". Omit for unarmored.'),
      shield: z.boolean().default(false).describe("Whether a shield is equipped"),
      skillProficiencies: z
        .array(z.string())
        .describe(
          "Skill names chosen from the class's eligible list (see lookup_class) -- must match its required count exactly, e.g. Fighter needs 2.",
        ),
      toolProficiencies: z
        .array(z.string())
        .default([])
        .describe("Chosen tool proficiencies (informational, not validated)"),
      classEquipmentChoice: z
        .string()
        .describe('Letter chosen from the class\'s Starting Equipment options, e.g. "A"'),
      backgroundEquipmentChoice: z
        .string()
        .describe('Letter chosen from the background\'s Equipment options, e.g. "A"'),
      isPlayerCharacter: z
        .boolean()
        .default(false)
        .describe("True for the human player's own character, false for a companion/NPC-turned-character."),
    }).strict(),
  },
  async ({
    name,
    species,
    class: characterClass,
    background,
    abilityScores,
    abilityScoreIncrease,
    armor,
    shield,
    skillProficiencies,
    toolProficiencies,
    classEquipmentChoice,
    backgroundEquipmentChoice,
    isPlayerCharacter,
  }) => {
    if (exists(name)) {
      throw new Error(`Character "${name}" already exists. Use a different name.`)
    }
    const built = buildCharacterFromSRD({
      name,
      species,
      class: characterClass,
      background,
      abilityScores,
      abilityScoreIncrease,
      armor,
      shield,
      skillProficiencies,
      toolProficiencies,
      classEquipmentChoice,
      backgroundEquipmentChoice,
    })
    const character = new Character({ ...built, isPlayerCharacter })
    save(character)
    const classFeatureProgressions = classFeatureProgressionsAtLevel(characterClass, 1)
    return {
      content: [
        { type: "text", text: JSON.stringify({ ...character.toJSON(), classFeatureProgressions }) },
      ],
    }
  },
)

server.registerTool(
  "character_set_persona",
  {
    title: "Set a character's companion persona",
    description:
      "Load a saved character, merge the given fields into its persona (creating one if absent), and save. Descriptive only, like race/background -- never read by any mechanic. Use this to give a party companion a distinct voice the DM can voice consistently (and dispatch a subagent to roleplay), separate from the human player's own character (isPlayerCharacter: true, see character_set_player_character), which typically has no persona set. Fields omitted here are left untouched on an existing persona; `voice` should be supplied the first time a persona is created. A companion is only voiced in play (dm-persona.md's subagent-dispatch rule) once they're both in the active campaign's party (add_party_member) AND have a persona -- if this is called before add_party_member, the response includes a warning note rather than failing, since a persona is sometimes legitimately set on a non-party NPC.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      voice: z.string().optional().describe("How they talk -- cadence, vocabulary, verbal tics"),
      quirks: z.string().optional().describe("Habits, mannerisms, running jokes"),
      motivation: z.string().optional().describe("What they personally want, independent of the party's current quest"),
      bondToPlayer: z.string().optional().describe("Their read on / relationship to the human player's character"),
    }).strict(),
  },
  async ({ name, voice, quirks, motivation, bondToPlayer }) => {
    const character = loadOrThrow(name)
    const persona = character.setPersona({ voice, quirks, motivation, bondToPlayer })
    save(character)
    let warning: string | undefined
    if (campaignExists()) {
      const campaign = loadCampaign()
      if (!campaign.partyMembers.includes(name)) {
        warning =
          `'${name}' is not currently in this campaign's party (partyMembers). dm-persona.md's companion-voicing ` +
          "rules (dispatching a subagent for their dialogue/reactions) only apply to party members with a persona -- " +
          "without add_party_member, this character won't be treated as a companion in play. Call add_party_member " +
          "if that's the intent."
      }
    }
    return {
      content: [{ type: "text", text: JSON.stringify({ name, persona, ...(warning ? { warning } : {}) }) }],
    }
  },
)

server.registerTool(
  "character_set_player_character",
  {
    title: "Set whether a character is the human player's own",
    description:
      "Load a saved character, set isPlayerCharacter, and save. Purely descriptive, like persona -- never read by any mechanic, and not enforced to be true on exactly one saved character. Use this to (re)designate the human player's own character after creation, since create_character/create_character_from_srd only take isPlayerCharacter at creation time.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      isPlayerCharacter: z
        .boolean()
        .describe("True for the human player's own character, false for a companion/NPC-turned-character"),
    }).strict(),
  },
  async ({ name, isPlayerCharacter }) => {
    const character = loadOrThrow(name)
    character.isPlayerCharacter = isPlayerCharacter
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, isPlayerCharacter: character.isPlayerCharacter }) }],
    }
  },
)

const abilitySchema = z
  .enum(["str", "dex", "con", "int", "wis", "cha"])
  .describe("Which ability score to use")

/** Case-insensitive membership check against a Character's freeform `proficiencies` list (see
 * character.ts's own doc comment: descriptive only, never read by any mechanic in character.ts
 * itself). Used only to auto-derive character_ability_check's `proficient` flag from an optional
 * `skill` param -- not a general skill-name utility. */
function isProficientInSkill(proficiencies: string[] | undefined, skill: string): boolean {
  const target = skill.trim().toLowerCase()
  return (proficiencies ?? []).some(entry => entry.trim().toLowerCase() === target)
}

server.registerTool(
  "get_character",
  {
    title: "Get a character's sheet",
    description:
      "Load and return a saved character by name, including computed status (isDead, isUnconscious, isIncapacitated, exhaustionLevel, effectiveSpeed, effectiveAC) alongside the stored sheet fields.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ...character.toJSON(),
            isDead: character.isDead(),
            isUnconscious: character.isUnconscious(),
            isIncapacitated: character.isIncapacitated(),
            exhaustionLevel: character.exhaustionLevel(),
            effectiveSpeed: character.effectiveSpeed(),
            effectiveAC: character.effectiveAC(),
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "list_characters",
  {
    title: "List all saved characters",
    description:
      "List every saved character's roster summary (name, isPlayerCharacter, level, hp, maxHP, ac, conditions, isDead, isUnconscious) -- for browsing what exists without a get_character call per name.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const summaries = listCharacters().map(characterSummary)
    return { content: [{ type: "text", text: JSON.stringify(summaries) }] }
  },
)

server.registerTool(
  "delete_character",
  {
    title: "Delete a character",
    description: "Delete a saved character by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    deleteCharacter(name)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, deleted: true }) }],
    }
  },
)

server.registerTool(
  "character_ability_check",
  {
    title: "Roll an ability check or saving throw for a character",
    description:
      "Load a saved character and roll a d20-based ability check or saving throw using their stored modifier. Folds in equipped items'/traits' abilityCheckBonus on a check and their savingThrowBonus when isSavingThrow is true (a Stone of Good Luck carries both). Set isSavingThrow: true for a saving throw -- especially against an incapacitated character (Paralyzed/Stunned/Unconscious/Petrified/Incapacitated), where the default ability-check mode throws instead of resolving the save.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      ability: abilitySchema,
      dc: z.number().int().describe("Target Difficulty Class"),
      skill: z
        .string()
        .optional()
        .describe(
          'Skill name (e.g. "Survival") to auto-derive `proficient` from the character\'s proficiencies list, case-insensitive. Ignored if `proficient` is also explicitly passed.',
        ),
      proficient: z
        .boolean()
        .optional()
        .describe(
          "Whether the character is proficient in this check/save. If omitted and `skill` is given, derived from the character's proficiencies list; otherwise defaults to false. Pass this explicitly to override the derived value (e.g. expertise, or a proficiency not modeled as a skill name string).",
        ),
      advantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the higher"),
      disadvantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the lower"),
      isSavingThrow: z
        .boolean()
        .default(false)
        .describe(
          "Whether this is a saving throw rather than an ability check. Saving throws are exempt from the incapacitation throw and instead auto-fail Str/Dex for Paralyzed/Stunned/Unconscious/Petrified.",
        ),
      requiresAction: z
        .boolean()
        .default(true)
        .describe(
          "Whether this check is part of taking an action. Incapacitated characters (per the SRD, \"can't take actions or reactions\") throw when true (the default); pass false for a reactive/passive check (e.g. a passive Perception check) that isn't an action, which an incapacitated character can still make.",
        ),
      requiresSight: z
        .boolean()
        .default(false)
        .describe(
          "Whether this check requires sight (e.g. a Perception check to see something). A Blinded character automatically fails it, per the SRD's unconditional rule. Ignored when isSavingThrow is true.",
        ),
      requiresHearing: z
        .boolean()
        .default(false)
        .describe(
          "Whether this check requires hearing (e.g. a Perception check to hear something). A Deafened character automatically fails it, per the SRD's unconditional rule. Ignored when isSavingThrow is true.",
        ),
    }).strict(),
  },
  async ({
    name,
    ability,
    dc,
    skill,
    proficient,
    advantage,
    disadvantage,
    isSavingThrow,
    requiresAction,
    requiresSight,
    requiresHearing,
  }) => {
    // No save() needed here -- rollAbilityCheck doesn't mutate stored state.
    const character = loadOrThrow(name)
    const resolvedProficient =
      proficient !== undefined
        ? proficient
        : skill !== undefined
          ? isProficientInSkill(character.proficiencies, skill)
          : false
    const result = character.rollAbilityCheck(ability, dc, {
      proficient: resolvedProficient,
      advantage,
      disadvantage,
      isSavingThrow,
      requiresAction,
      requiresSight,
      requiresHearing,
    })
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ ...result, flavor: flavorForCheck(result, ability, isSavingThrow) }),
        },
      ],
    }
  },
)

server.registerTool(
  "character_attack",
  {
    title: "Make an attack for a character",
    description:
      "Load a saved character and roll an attack (with damage on a hit) using their stored modifier, including any equipped items' attackBonus/damageBonus.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      ability: abilitySchema,
      damageNotation: z.string().describe('Damage dice notation, e.g. "1d8+3"'),
      targetAC: z.number().int().describe("Target's Armor Class"),
      proficient: z
        .boolean()
        .default(false)
        .describe("Whether the character is proficient with this attack"),
      advantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the higher"),
      disadvantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the lower"),
      vulnerable: z
        .boolean()
        .default(false)
        .describe("Target is vulnerable: double the damage"),
      resistant: z
        .boolean()
        .default(false)
        .describe("Target is resistant: halve the damage"),
      immune: z
        .boolean()
        .default(false)
        .describe("Target is immune to this damage type: no damage at all"),
      targetConditions: z
        .array(z.string())
        .default([])
        .describe(
          'The target\'s active condition names, e.g. ["Paralyzed", "Prone"] -- drives target-side advantage/disadvantage and the Paralyzed/Unconscious auto-crit-within-5-feet rule. Ignored when targetName is given and resolves to a tracked combatant -- that combatant\'s own tracked conditions are used instead.',
        ),
      targetName: z
        .string()
        .optional()
        .describe(
          "Name of the target combatant in any tracked encounter (see start_encounter/get_encounter/list_encounters) -- checked first against the active encounter, then every other tracked one, so this works even when the target is in a different encounter than the currently active one (e.g. a split party). When given, the target's conditions are auto-resolved from the encounter instead of requiring targetConditions by hand. Throws if no tracked encounter has a combatant by that name.",
        ),
      withinFiveFeet: z
        .boolean()
        .default(false)
        .describe(
          "Whether this attack is within 5 feet of the target (melee range). Defaults to false since nothing else here tracks range -- pass true explicitly for melee attacks against a Prone/Paralyzed/Unconscious target to get their range-dependent effects.",
        ),
    }).strict(),
  },
  async ({
    name,
    ability,
    damageNotation,
    targetAC,
    proficient,
    advantage,
    disadvantage,
    vulnerable,
    resistant,
    immune,
    targetConditions,
    targetName,
    withinFiveFeet,
  }) => {
    // No save() needed here -- attack() doesn't mutate the attacker's stored state
    // (applying resulting damage to whoever got hit is a separate take_damage call).
    const character = loadOrThrow(name)
    let resolvedTargetConditions: { name: string }[]
    if (targetName) {
      const targetCombatant = findCombatantAnywhere(targetName)
      if (!targetCombatant) {
        throw new Error(`Combatant "${targetName}" not found.`)
      }
      resolvedTargetConditions = targetCombatant.conditions ?? []
    } else {
      resolvedTargetConditions = targetConditions.map(c => findCondition(c) as { name: string })
    }
    const result = character.attack(ability, damageNotation, targetAC, {
      proficient,
      advantage,
      disadvantage,
      vulnerable,
      resistant,
      immune,
      targetConditions: resolvedTargetConditions,
      withinFiveFeet,
    })
    return {
      content: [
        { type: "text", text: JSON.stringify({ ...result, flavor: flavorForAttack(result, ability) }) },
      ],
    }
  },
)

server.registerTool(
  "character_take_damage",
  {
    title: "Apply damage to a character",
    description:
      "Load a saved character, reduce their hp (clamped at 0), and save the result.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      amount: z.number().int().describe("Amount of damage to apply"),
    }).strict(),
  },
  async ({ name, amount }) => {
    const character = loadOrThrow(name)
    const newHP = character.takeDamage(amount)
    save(character)
    syncEncounterHpAndConditions(character)
    return {
      content: [
        { type: "text", text: `Character "${name}" now has ${newHP} HP.` },
      ],
    }
  },
)

server.registerTool(
  "character_heal",
  {
    title: "Heal a character",
    description:
      "Load a saved character, increase their hp (clamped at maxHP), and save the result.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      amount: z.number().int().describe("Amount to heal"),
    }).strict(),
  },
  async ({ name, amount }) => {
    const character = loadOrThrow(name)
    const newHP = character.heal(amount)
    save(character)
    syncEncounterHpAndConditions(character)
    return {
      content: [
        { type: "text", text: `Character "${name}" now has ${newHP} HP.` },
      ],
    }
  },
)

server.registerTool(
  "character_death_save",
  {
    title: "Roll a death saving throw for a character",
    description:
      "Load a saved character and roll a d20 death saving throw against DC 10.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    const outcome = character.rollDeathSave()
    save(character)
    syncEncounterHpAndConditions(character)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name: character.name,
            hp: character.hp,
            deathSaveSuccesses: character.deathSaveSuccesses,
            deathSaveFailures: character.deathSaveFailures,
            isUnconscious: character.isUnconscious(),
            isDead: character.isDead(),
            roll: outcome.roll,
            flavor: flavorForDeathSave(outcome),
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "character_add_condition",
  {
    title: "Add a condition to a character",
    description:
      "Load a saved character, add an active condition (e.g. \"Prone\", \"Poisoned\") by name, and save. Mechanically enforced by character_ability_check/character_attack/character_take_damage/character_heal (advantage/disadvantage, auto-fail saves, auto-crit, Exhaustion's cumulative penalty).",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      condition: z.string().describe('Condition name, e.g. "Poisoned"'),
      level: z
        .number()
        .int()
        .optional()
        .describe(
          'Only meaningful for "Exhaustion": the level to add (default 1). Stacks onto an existing Exhaustion level, capped at 6.',
        ),
      roundsRemaining: z
        .number()
        .int()
        .optional()
        .describe("Optional duration in rounds. Omit for an indefinite condition (removed explicitly)."),
    }).strict(),
  },
  async ({ name, condition, level, roundsRemaining }) => {
    const conditionData = findCondition(condition) as { name: string }
    const character = loadOrThrow(name)
    character.addCondition(conditionData.name, { level, roundsRemaining })
    save(character)
    syncEncounterConditions(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, conditions: character.conditions }) }],
    }
  },
)

server.registerTool(
  "character_remove_condition",
  {
    title: "Remove a condition from a character",
    description: "Load a saved character, remove an active condition by name, and save.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      condition: z.string().describe('Condition name, e.g. "Poisoned"'),
      levels: z
        .number()
        .int()
        .optional()
        .describe(
          'Only meaningful for "Exhaustion": reduce the level by this amount instead of removing it entirely, dropping the condition once the level falls below 1. Omit to remove the condition outright.',
        ),
    }).strict(),
  },
  async ({ name, condition, levels }) => {
    const conditionData = findCondition(condition) as { name: string }
    const character = loadOrThrow(name)
    character.removeCondition(conditionData.name, { levels })
    save(character)
    syncEncounterConditions(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, conditions: character.conditions }) }],
    }
  },
)

server.registerTool(
  "character_tick_conditions",
  {
    title: "Advance a character's timed conditions by one round",
    description:
      "Load a saved character, decrement every condition's remaining duration by one round (removing any that expire), and save. Exhaustion's level is untouched -- it only changes via character_add_condition/character_remove_condition.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    character.tickConditions()
    save(character)
    syncEncounterConditions(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, conditions: character.conditions }) }],
    }
  },
)

const tempHPExpirySchema = z
  .union([
    z.object({ rounds: z.number().int().describe("Rounds until this grant expires") }),
    z.object({
      rest: z
        .enum(["shortRest", "longRest"])
        .describe("The rest boundary that clears this grant if still unspent"),
    }),
  ])
  .optional()
  .describe(
    'Optional expiry for this grant -- either { "rounds": N } (decremented by character_tick_conditions) or { "rest": "shortRest" | "longRest" } (cleared by the matching rest tool). Omit for an indefinite grant, cleared only when spent or overwritten by a higher grant.',
  )

server.registerTool(
  "character_add_temp_hp",
  {
    title: "Grant temporary hit points to a character",
    description:
      "Load a saved character, grant temporary hit points, and save. Doesn't stack additively -- takes the higher of the current and new value, per 5e's rule. Absorbed by character_take_damage/character_attack damage before real hp.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      amount: z.number().int().describe("Amount of temporary hit points to grant"),
      source: z
        .string()
        .optional()
        .describe('Display/provenance label for this grant (e.g. "Shield of Faith") -- not mechanically read.'),
      expiresIn: tempHPExpirySchema,
    }).strict(),
  },
  async ({ name, amount, source, expiresIn }) => {
    const character = loadOrThrow(name)
    const tempHP = character.addTempHP(amount, { source, expiresIn })
    save(character)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ name, tempHP, tempHPSource: character.tempHPSource, tempHPExpiry: character.tempHPExpiry }),
        },
      ],
    }
  },
)

server.registerTool(
  "character_spend_hit_dice",
  {
    title: "Spend hit dice to heal on a short rest",
    description:
      "Load a saved character, spend count hit dice (rolling hitDieSize + Constitution modifier per die, floored at 0 each), heal the total, decrement remaining hit dice, and save.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      count: z.number().int().describe("Number of hit dice to spend"),
      hitDieSize: z.number().int().describe('Hit die size (e.g. 10 for a d10)'),
      roll: z
        .boolean()
        .default(true)
        .describe("Roll each hit die (default) instead of taking the fixed average"),
    }).strict(),
  },
  async ({ name, count, hitDieSize, roll }) => {
    const character = loadOrThrow(name)
    const result = character.spendHitDice(count, hitDieSize, { roll })
    save(character)
    syncEncounterHpAndConditions(character)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ name, ...result, hp: character.hp, hitDiceRemaining: character.hitDiceRemaining }),
        },
      ],
    }
  },
)

server.registerTool(
  "character_short_rest",
  {
    title: "Take a short rest",
    description:
      "Load a saved character, restore every resource pool whose recharge is \"shortRest\" or \"both\" to max, and save. Doesn't restore hp or hit dice -- spend hit dice separately via character_spend_hit_dice.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    character.shortRest()
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, resources: character.resources }) }],
    }
  },
)

server.registerTool(
  "character_long_rest",
  {
    title: "Take a long rest",
    description:
      "Load a saved character, restore hp to max, restore half their total hit dice (rounded down, minimum 1), restore every \"longRest\"/\"both\" resource pool to max, reduce Exhaustion by 1 level, and save.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    character.longRest()
    save(character)
    syncEncounterHpAndConditions(character)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name,
            hp: character.hp,
            hitDiceRemaining: character.hitDiceRemaining,
            exhaustionLevel: character.exhaustionLevel(),
            resources: character.resources,
          }),
        },
      ],
    }
  },
)

/**
 * Resolves campaign.partyMembers to their saved characters by slug identity, deduping distinct
 * partyMembers strings that resolve to the same character file (e.g. "Grog"/"GROG"/"Grog!" all
 * slugify to the same saved record) rather than comparing raw strings -- two partyMembers entries
 * differing only in case/punctuation would otherwise double-apply whatever this result feeds into
 * (e.g. a double Exhaustion reduction from two party_long_rest passes over one character). Also
 * skips (rather than throws for) a name whose file exists but fails to load/parse, so one corrupt
 * character doesn't abort every other caller's roster/rest/difficulty result.
 */
function resolvePartyCharacters(
  partyMembers: string[],
): { resolved: { name: string; character: Character }[]; skipped: string[] } {
  const seenSlugs = new Set<string>()
  const resolved: { name: string; character: Character }[] = []
  const skipped: string[] = []
  for (const name of partyMembers) {
    const slug = slugify(name)
    if (seenSlugs.has(slug)) continue
    if (!exists(name)) {
      skipped.push(name)
      continue
    }
    let character: Character
    try {
      character = loadOrThrow(name)
    } catch {
      skipped.push(name)
      continue
    }
    seenSlugs.add(slug)
    resolved.push({ name, character })
  }
  return { resolved, skipped }
}

server.registerTool(
  "party_short_rest",
  {
    title: "Take a short rest for the whole party",
    description:
      "Apply a short rest (character_short_rest's effect) to every character in the active campaign's partyMembers list, and save each. Requires an active campaign. Silently skips any partyMembers name with no matching saved character (e.g. deleted after being added to the party) or whose file fails to load, and dedupes partyMembers entries that resolve to the same character (e.g. a case-only variant).",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const campaign = loadCampaign()
    const { resolved, skipped } = resolvePartyCharacters(campaign.partyMembers)
    const rested: { name: string; resources: Resource[] }[] = []
    for (const { name, character } of resolved) {
      character.shortRest()
      save(character)
      rested.push({ name, resources: character.resources })
    }
    return { content: [{ type: "text", text: JSON.stringify({ rested, skipped }) }] }
  },
)

server.registerTool(
  "party_long_rest",
  {
    title: "Take a long rest for the whole party",
    description:
      "Apply a long rest (character_long_rest's effect) to every character in the active campaign's partyMembers list, and save each. Requires an active campaign. Silently skips any partyMembers name with no matching saved character (e.g. deleted after being added to the party) or whose file fails to load, and dedupes partyMembers entries that resolve to the same character (e.g. a case-only variant).",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const campaign = loadCampaign()
    const { resolved, skipped } = resolvePartyCharacters(campaign.partyMembers)
    const results: { name: string; hp: number; hitDiceRemaining: number; exhaustionLevel: number }[] = []
    for (const { name, character } of resolved) {
      character.longRest()
      save(character)
      syncEncounterHpAndConditions(character)
      results.push({
        name,
        hp: character.hp,
        hitDiceRemaining: character.hitDiceRemaining,
        exhaustionLevel: character.exhaustionLevel(),
      })
    }
    return { content: [{ type: "text", text: JSON.stringify({ results, skipped }) }] }
  },
)

const rechargeSchema = z
  .enum(["shortRest", "longRest", "both"])
  .describe("When this resource pool recharges")

server.registerTool(
  "character_add_resource",
  {
    title: "Add or update a character's resource pool",
    description:
      "Load a saved character, add a named limited-use resource pool (e.g. \"Rage\", \"Ki\") at full, or update an existing one's max/recharge, and save.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      resourceName: z.string().describe('Resource name, e.g. "Rage"'),
      max: z.number().int().describe("Maximum uses"),
      recharge: rechargeSchema,
    }).strict(),
  },
  async ({ name, resourceName, max, recharge }) => {
    const character = loadOrThrow(name)
    character.addResource(resourceName, max, recharge)
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, resources: character.resources }) }],
    }
  },
)

server.registerTool(
  "character_use_resource",
  {
    title: "Spend from a character's resource pool",
    description:
      "Load a saved character and spend amount (default 1) from a named resource pool, saving on success. Returns success: false without mutating state if the pool doesn't exist or doesn't have enough remaining.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      resourceName: z.string().describe('Resource name, e.g. "Rage"'),
      amount: z.number().int().default(1).describe("Amount to spend"),
    }).strict(),
  },
  async ({ name, resourceName, amount }) => {
    const character = loadOrThrow(name)
    const success = character.useResource(resourceName, amount)
    if (success) {
      save(character)
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ name, success, resource: character.getResource(resourceName) }),
        },
      ],
    }
  },
)

const inventoryItemBonusSchema = {
  slot: z
    .enum(["armor", "shield", "weapon", "accessory"])
    .optional()
    .describe(
      '"armor"/"shield" cap at 1 equipped simultaneously, "weapon" caps at 2 (two hands) -- equipping past the cap auto-unequips the oldest-equipped item(s) in that slot. "accessory" and omitted are uncapped.',
    ),
  acBonus: z
    .number()
    .int()
    .optional()
    .describe(
      'Flat AC bonus while equipped, e.g. a Ring of Protection\'s +1 or a +1 Chain Mail\'s magical bonus -- NOT the armor\'s full AC rating (Character.ac already represents base AC; for slot: "armor" this must be the bonus on top of it, capped at 5 -- larger values throw).',
    ),
  attackBonus: z.number().int().optional().describe("Flat attack roll bonus while equipped, e.g. a +1 weapon"),
  damageBonus: z
    .number()
    .int()
    .optional()
    .describe("Flat damage bonus while equipped, e.g. a +1 weapon (not doubled on a critical hit, per 5e rules)"),
  savingThrowBonus: z
    .number()
    .int()
    .optional()
    .describe("Flat bonus to all saving throws while equipped, e.g. a Ring of Protection's +1"),
  abilityCheckBonus: z
    .number()
    .int()
    .optional()
    .describe(
      "Flat bonus to all ability checks while equipped, e.g. a Stone of Good Luck's +1 (which also carries savingThrowBonus: 1). Separate from savingThrowBonus -- pass both for a Luckstone, only the save bonus for a Ring of Protection.",
    ),
}

server.registerTool(
  "character_add_item",
  {
    title: "Add an item to a character's inventory",
    description:
      "Load a saved character, add a named item to their inventory (optionally with mechanical bonuses while equipped), and save. Use lookup_magic_item/lookup_equipment first to decide what bonuses (if any) an item should carry -- this tool doesn't parse item text automatically.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      itemName: z.string().describe('Name of the item, e.g. "Ring of Protection"'),
      equipped: z.boolean().default(false).describe("Whether the item starts equipped"),
      ...inventoryItemBonusSchema,
    }).strict(),
  },
  async ({ name, itemName, equipped, slot, acBonus, attackBonus, damageBonus, savingThrowBonus, abilityCheckBonus }) => {
    const character = loadOrThrow(name)
    const result = character.addItem({
      name: itemName,
      slot,
      acBonus,
      attackBonus,
      damageBonus,
      savingThrowBonus,
      abilityCheckBonus,
      equipped,
    })
    save(character)
    return {
      content: [
        { type: "text", text: JSON.stringify({ name, inventory: character.inventory, ...result }) },
      ],
    }
  },
)

server.registerTool(
  "character_equip_item",
  {
    title: "Equip an item in a character's inventory",
    description:
      "Load a saved character, mark a named inventory item as equipped (auto-unequipping the oldest-equipped item(s) in the same capped slot, if any), and save. Throws if no item with that name exists.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      itemName: z.string().describe("Name of the item to equip"),
    }).strict(),
  },
  async ({ name, itemName }) => {
    const character = loadOrThrow(name)
    const result = character.equipItem(itemName)
    save(character)
    return {
      content: [
        { type: "text", text: JSON.stringify({ name, inventory: character.inventory, ...result }) },
      ],
    }
  },
)

server.registerTool(
  "character_unequip_item",
  {
    title: "Unequip an item in a character's inventory",
    description: "Load a saved character, mark a named inventory item as not equipped, and save. Throws if no item with that name exists.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      itemName: z.string().describe("Name of the item to unequip"),
    }).strict(),
  },
  async ({ name, itemName }) => {
    const character = loadOrThrow(name)
    character.unequipItem(itemName)
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, inventory: character.inventory }) }],
    }
  },
)

server.registerTool(
  "character_remove_item",
  {
    title: "Remove an item from a character's inventory",
    description:
      "Load a saved character, remove a named item from their inventory entirely (dropped, sold, consumed, ...), and save. Throws if no item with that name exists.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      itemName: z.string().describe("Name of the item to remove"),
    }).strict(),
  },
  async ({ name, itemName }) => {
    const character = loadOrThrow(name)
    character.removeItem(itemName)
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, inventory: character.inventory }) }],
    }
  },
)

const traitBonusSchema = {
  acBonus: z.number().int().optional().describe("Flat AC bonus, e.g. the Defense fighting style's +1"),
  attackBonus: z.number().int().optional().describe("Flat attack roll bonus"),
  damageBonus: z.number().int().optional().describe("Flat damage bonus, e.g. the Dueling fighting style's +2"),
  savingThrowBonus: z.number().int().optional().describe("Flat bonus to all saving throws"),
  abilityCheckBonus: z.number().int().optional().describe("Flat bonus to all ability checks (unconditional traits only)"),
}

server.registerTool(
  "character_add_trait",
  {
    title: "Add a permanent trait bonus to a character",
    description:
      "Load a saved character, add a permanent trait-based bonus (from a species trait, class feature, feat, or background -- e.g. the Defense fighting style's +1 AC), and save. Unlike inventory items, a trait is always active once granted -- no equip/slot concept. Bonuses are caller-supplied: this tool doesn't parse SRD trait/feat text, since most trait/feat effects (Rage, Sneak Attack, Fire's Burn, ...) are conditional or resource-gated rather than a flat always-on number -- only add one here for a genuinely unconditional bonus. Use character_add_item instead for anything equippable.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      traitName: z.string().describe('Name of the trait, e.g. "Fighting Style: Defense"'),
      source: z
        .enum(["species", "class", "subclass", "background", "feat"])
        .optional()
        .describe("Where this trait came from -- provenance/display only"),
      ...traitBonusSchema,
    }).strict(),
  },
  async ({ name, traitName, source, acBonus, attackBonus, damageBonus, savingThrowBonus, abilityCheckBonus }) => {
    const character = loadOrThrow(name)
    character.addTrait({ name: traitName, source, acBonus, attackBonus, damageBonus, savingThrowBonus, abilityCheckBonus })
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, traits: character.traits }) }],
    }
  },
)

server.registerTool(
  "character_remove_trait",
  {
    title: "Remove a trait bonus from a character",
    description:
      "Load a saved character, remove a named trait entirely (e.g. a feat retrained away, a curse lifted), and save. Throws if no trait with that name exists.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      traitName: z.string().describe("Name of the trait to remove"),
    }).strict(),
  },
  async ({ name, traitName }) => {
    const character = loadOrThrow(name)
    character.removeTrait(traitName)
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, traits: character.traits }) }],
    }
  },
)

server.registerTool(
  "generate_loot",
  {
    title: "Generate random loot",
    description:
      'Rolls a random item for a given party level: a magic item weighted by rarity (higher rarities only become eligible at higher levels), or a piece of mundane equipment. Draws from the cached 2014 SRD data by default; pass ruleset: "2024" to draw from the 2024 SRD cache instead -- applies to both kinds. By default just returns the roll for the DM to narrate/hand out; pass characterName to also deposit it straight into that character\'s inventory (unequipped, no mechanical bonuses attached -- use character_add_item/character_equip_item afterward if it should carry bonuses). A deposited item\'s ruleset is preserved on the inventory entry, so a later lookup_magic_item vs lookup_magic_item_2024 (or lookup_equipment) call on it doesn\'t have to guess.',
    inputSchema: z.object({
      partyLevel: z.number().int().min(1).max(20).describe("Party level (1-20) -- narrows which rarities can be rolled"),
      kind: z.enum(["magic-item", "equipment"]).default("magic-item").describe("Roll a rarity-weighted magic item, or a piece of mundane equipment"),
      ruleset: z.enum(["2014", "2024"]).default("2014").describe("Which SRD cache to draw from -- applies to both magic-item and equipment rolls"),
      characterName: z.string().optional().describe("If given, add the rolled item directly to this saved character's inventory"),
    }).strict(),
  },
  async ({ partyLevel, kind, ruleset, characterName }) => {
    const result =
      kind === "equipment" ? generateEquipmentLoot(ruleset) : generateMagicItemLoot(partyLevel, ruleset)
    if (!characterName) {
      return { content: [{ type: "text", text: JSON.stringify(result) }] }
    }
    const character = loadOrThrow(characterName)
    character.addItem({ name: result.name, ruleset: result.ruleset })
    save(character)
    return {
      content: [
        { type: "text", text: JSON.stringify({ ...result, characterName, inventory: character.inventory }) },
      ],
    }
  },
)

server.registerTool(
  "character_grant_inspiration",
  {
    title: "Grant Heroic Inspiration to a character",
    description: "Load a saved character, set Heroic Inspiration, and save.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    character.grantInspiration()
    save(character)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, hasInspiration: character.hasInspiration }) }],
    }
  },
)

server.registerTool(
  "character_use_inspiration",
  {
    title: "Spend a character's Heroic Inspiration",
    description:
      "Load a saved character and spend Heroic Inspiration if available, saving on success. Per the 2024 rules this is a reroll, not advantage: a success: true result means the caller should re-invoke whichever roll it just made a second time and keep the new result, discarding the first.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
    }).strict(),
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    const success = character.useInspiration()
    if (success) {
      save(character)
    }
    return {
      content: [{ type: "text", text: JSON.stringify({ name, success }) }],
    }
  },
)

server.registerTool(
  "level_up_character",
  {
    title: "Level up a character",
    description:
      "Load a saved character, increase their level by 1, roll (or average) hit points for the new level, recompute their proficiency bonus, and save. GM-triggered (milestone-style) -- not gated on accumulated xp. Optionally records a subclass choice once the class's subclass-grant level is reached.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      hitDieSize: z
        .number()
        .int()
        .optional()
        .describe(
          "Hit die size (e.g. 10 for a d10). Required unless the character has a characterClass set, in which case it's resolved from SRD 2024 class data automatically.",
        ),
      roll: z
        .boolean()
        .default(true)
        .describe("Roll the hit die for hp gain (default) instead of taking the fixed average"),
      subclass: z
        .string()
        .optional()
        .describe(
          "SRD 2024 subclass name (see lookup_subclass), e.g. \"Champion\" -- only valid at the class's subclass-grant level (3 for every cached class).",
        ),
      featChoice: z
        .string()
        .optional()
        .describe(
          "SRD 2024 feat name (see lookup_feat) -- only valid at a level the class grants a feat choice (4/8/12/16, plus 6/14 for Fighter; 19 for an Epic Boon feat).",
        ),
      abilityScoreIncrease: abilityIncreaseSchema
        .optional()
        .describe(
          "Required only when featChoice is \"Ability Score Improvement\": one ability +2, or two abilities +1 each (that feat's own rule -- distinct from a background's +3-total split).",
        ),
      featAbilityChoice: abilitySchema
        .optional()
        .describe(
          "Which ability gets the +1 from a half-feat (e.g. Great Weapon Master, Athlete, Resilient) that grants a built-in ability score increase. Required only when the chosen feat offers a choice among 2+ abilities, or (for Resilient) among abilities the character lacks saving throw proficiency in; a feat with exactly one eligible ability (e.g. Great Weapon Master -> Strength only) applies automatically without this.",
        ),
    }).strict(),
  },
  async ({ name, hitDieSize, roll, subclass, featChoice, abilityScoreIncrease, featAbilityChoice }) => {
    const character = loadOrThrow(name)
    const result = resolveLevelUp(character, {
      hitDieSize,
      roll,
      subclass,
      featChoice,
      abilityScoreIncrease,
      featAbilityChoice,
    })
    save(character)
    return { content: [{ type: "text", text: JSON.stringify(result) }] }
  },
)

/* -- Encounter Tooling -- */

let encounterAutoNameCounter = 0

/** Generates "Encounter 1", "Encounter 2", ... for start_encounter calls with no explicit name, skipping past any that collide with an already-tracked (e.g. manually-named) encounter. */
function nextAutoEncounterName(): string {
  let name: string
  do {
    encounterAutoNameCounter += 1
    name = `Encounter ${encounterAutoNameCounter}`
  } while (encounterStore.existsNamed(name))
  return name
}

/**
 * Keeps every tracked encounter's cached hp for a persisted-character combatant in sync whenever a
 * character_* handler mutates Character.hp directly outside the dedicated encounter_* tools --
 * mirroring the setHp() sync encounter_apply_damage/encounter_heal already perform. Searches ALL
 * tracked encounters (not just the active one), since a character being synced could belong to an
 * encounter that isn't currently active (the split-party scenario multi-encounter support exists
 * for) -- character_take_damage has no way to know which encounter its target belongs to. Silently
 * no-ops when no tracked encounter has a matching combatant: that's the common case (most
 * character_* calls happen outside combat, or target a character not in any current fight), so it
 * must be cheap and silent, never an error.
 */
function syncEncounterHp(character: Character): void {
  for (const encounter of encounterStore.findEncounterWithCombatant(character.name)) {
    const combatant = encounter.combatants.find((c) => c.name === character.name)
    if (!combatant || !combatant.isPersistedCharacter) continue
    encounter.setHp(character.name, character.hp)
  }
}

/**
 * Keeps every tracked encounter's cached conditions for a persisted-character combatant in sync
 * whenever a character_* handler mutates Character.conditions -- directly (character_add_condition/
 * character_remove_condition/character_tick_conditions), or where hp is already synced through a
 * different path (encounter_apply_damage/encounter_heal's persisted branches, via setHp/
 * Encounter.heal directly). Handlers that mutate both hp and conditions together call
 * syncEncounterHpAndConditions instead, which shares this same cross-encounter search for both
 * fields in one pass. Searches ALL tracked encounters, mirroring syncEncounterHp, for the same
 * split-party reason. Silently no-ops when no tracked encounter has a matching combatant.
 */
function syncEncounterConditions(character: Character): void {
  for (const encounter of encounterStore.findEncounterWithCombatant(character.name)) {
    const combatant = encounter.combatants.find((c) => c.name === character.name)
    if (!combatant || !combatant.isPersistedCharacter) continue
    encounter.setConditions(character.name, character.conditions)
  }
}

/**
 * Keeps both the cached hp and conditions in sync across every tracked encounter for a
 * persisted-character combatant -- the sync point for handlers that mutate both together (taking
 * damage, healing, a death save, spending hit dice, a rest). Every current caller of hp sync also
 * needs conditions sync (takeDamage()/heal() auto-toggle "Unconscious", rollDeathSave() clears it
 * on a critical, longRest() reduces Exhaustion), so this replaces what would otherwise be two
 * separate calls re-scanning the same combatant list. See syncEncounterConditions for the
 * conditions-only case.
 */
function syncEncounterHpAndConditions(character: Character): void {
  for (const encounter of encounterStore.findEncounterWithCombatant(character.name)) {
    const combatant = encounter.combatants.find((c) => c.name === character.name)
    if (!combatant || !combatant.isPersistedCharacter) continue
    encounter.setHp(character.name, character.hp)
    encounter.setConditions(character.name, character.conditions)
  }
}

/**
 * Resolves a combatant by name across every tracked encounter, preferring the active one --
 * mirrors syncEncounterHp's cross-encounter search so target/damage-type lookups don't only see
 * whichever encounter happens to be active (the same split-party scenario multi-encounter support
 * exists for). Returns null if no tracked encounter has a matching combatant.
 */
function findCombatantAnywhere(name: string): Combatant | null {
  if (encounterStore.hasActive()) {
    const active = encounterStore.getActive().combatants.find((c) => c.name === name)
    if (active) return active
  }
  for (const encounter of encounterStore.findEncounterWithCombatant(name)) {
    const combatant = encounter.combatants.find((c) => c.name === name)
    if (combatant) return combatant
  }
  return null
}

/**
 * Best-effort size category for a persisted-character combatant, sourced from their species' SIZE
 * trait -- a visual nicety, not a hard requirement, so any failure (no race set, an unmatched
 * species name, a missing SIZE trait, or a dual-choice species parseSizeCategory can't resolve)
 * falls back to undefined instead of aborting start_encounter for every combatant.
 */
function resolvePersistedCharacterSizeCategory(race: string | undefined): string | undefined {
  if (!race) return undefined
  try {
    const species = findSpecies2024(race) as { traits: Array<{ name: string; desc: string }> }
    const sizeTrait = species.traits.find(t => t.name === "Size")
    return sizeTrait ? parseSizeCategory(sizeTrait.desc) : undefined
  } catch {
    return undefined
  }
}

server.registerTool(
  "start_encounter",
  {
    title: "Start a combat encounter",
    description:
      "Roll initiative for a group of combatants and start tracking turn order, hp, and XP for the encounter, making it active. More than one encounter can be tracked at once (e.g. a split party fighting two separate battles) -- pass name to label this one for later reference via list_encounters/switch_encounter; omit it for an auto-generated name (\"Encounter 1\", \"Encounter 2\", ...). Refuses if an encounter with this exact name is already tracked. Calling this again does NOT replace or discard any previously tracked encounter (even one left over from an earlier fight you forgot to end) -- it always adds a new one. Call end_encounter or discard_encounter first if the intent is to close out the prior fight rather than run it alongside a new one. The response includes currentTurn, combatOver, and `upcoming` -- the next few turns computed with the real skip-the-downed turn logic.",
    inputSchema: z.object({
      name: z.string().min(1).optional().describe("Name for this encounter. Omit for an auto-generated name."),
      combatants: z
        .array(
          z.object({
            name: z.string().describe("Name of the combatant"),
            modifier: z
              .number()
              .int()
              .default(0)
              .describe(
                "Flat modifier for the initiative roll. Ignored if this name matches a persisted character -- their dex modifier is used instead.",
              ),
            hp: z
              .number()
              .int()
              .optional()
              .describe(
                "Current hp. Ignored for a persisted character or a monster (resolved automatically); required for a fully ad-hoc combatant.",
              ),
            maxHp: z
              .number()
              .int()
              .optional()
              .describe(
                "Max hp. Ignored for a persisted character or a monster; required for a fully ad-hoc combatant.",
              ),
            ac: z
              .number()
              .int()
              .optional()
              .describe(
                "Armor Class. Ignored for a persisted character or a monster; required for a fully ad-hoc combatant.",
              ),
            xp: z
              .number()
              .int()
              .default(0)
              .describe(
                "XP awarded if this combatant is defeated (0 for player characters). Ignored for a monster -- its SRD xp is used instead.",
              ),
            monster: z
              .string()
              .optional()
              .describe(
                "SRD monster name (see lookup_monster), e.g. \"Goblin\" -- resolves hp/ac/xp/initiative automatically instead of supplying them by hand. `name` stays the unique combat label (e.g. \"Goblin 1\") for multiple instances of the same monster.",
              ),
            team: z
              .string()
              .optional()
              .describe(
                "Free-text allegiance label, e.g. \"party\"/\"enemies\" -- drives combat-over detection (get_encounter/next_turn's combatOver).",
              ),
          }),
        )
        .describe("Combatants entering the encounter"),
      includeParty: z
        .boolean()
        .default(false)
        .describe(
          "Auto-add every name in the active campaign's partyMembers as a persisted-character combatant, in addition to `combatants` -- a party member already listed explicitly in `combatants` isn't duplicated (compared by slug identity, so a case/punctuation-only difference still counts as the same combatant), and a partyMembers name with no matching saved character is silently skipped. Requires an active campaign.",
        ),
    }).strict(),
  },
  async ({ name, combatants, includeParty }) => {
    let effectiveCombatants = combatants
    if (includeParty) {
      const campaign = loadCampaign()
      const explicitSlugs = new Set(combatants.map(c => slugify(c.name)))
      const partyAdditions = resolvePartyCharacters(campaign.partyMembers)
        .resolved.filter(({ name }) => !explicitSlugs.has(slugify(name)))
        .map(({ name }) => ({ name, modifier: 0, xp: 0 }))
      effectiveCombatants = [...combatants, ...partyAdditions]
    }
    const mappedCombatants = effectiveCombatants.map(c => {
      if (exists(c.name)) {
        const char = loadOrThrow(c.name)
        const { name, hp, maxHP: maxHp } = char
        const ac = char.effectiveAC()
        const initiativeRoll = rollD20({
          modifier: char.abilityModifier("dex"),
        })
        return {
          name,
          hp,
          maxHp,
          ac,
          initiative: initiativeRoll.total,
          isPersistedCharacter: true,
          xp: 0,
          team: c.team,
          conditions: char.conditions,
          sizeCategory: resolvePersistedCharacterSizeCategory(char.race),
        }
      } else if (c.monster) {
        const monster = findMonster(c.monster) as {
          name: string
          hit_points: number
          armor_class: Array<{ value: number }>
          xp: number
          dexterity: number
          size: string
        }
        const initiativeRoll = rollD20({
          modifier: abilityModifier(monster.dexterity),
        })
        return {
          name: c.name,
          hp: monster.hit_points,
          maxHp: monster.hit_points,
          ac: monster.armor_class[0].value,
          initiative: initiativeRoll.total,
          isPersistedCharacter: false,
          xp: monster.xp,
          monsterName: monster.name,
          team: c.team,
          sizeCategory: monster.size,
        }
      } else {
        if (c.hp === undefined || c.maxHp === undefined || c.ac === undefined) {
          throw new Error(
            `Ad-hoc combatant "${c.name}" must have hp, maxHp, and ac defined (or a monster name).`,
          )
        }
        const { name, hp, maxHp, ac } = c
        const initiativeRoll = rollD20({ modifier: c.modifier })
        return {
          name,
          hp,
          maxHp,
          ac,
          initiative: initiativeRoll.total,
          isPersistedCharacter: false,
          xp: c.xp ?? 0,
          team: c.team,
        }
      }
    })

    const resolvedName = name ?? nextAutoEncounterName()
    encounterStore.setNamed(resolvedName, new Encounter(mappedCombatants))
    const encounter = encounterStore.getNamed(resolvedName)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name: resolvedName,
            round: encounter.round,
            combatants: encounter.combatants,
            currentTurn: encounter.getCurrentTurn(),
            upcoming: encounter.upcomingTurns(),
            combatOver: encounter.isCombatOver(),
            version: encounter.version,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "get_encounter",
  {
    title: "Get the current encounter state",
    description:
      "Return the current combat encounter's turn order and state, including currentTurn, combatOver, and `upcoming` -- the next 3 turns computed with the real skip-the-downed turn logic, each tagged with its round and whether it opens a new round.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const currentEncounter = encounterStore.getActive()

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name: encounterStore.getActiveName(),
            ...currentEncounter,
            currentTurn: currentEncounter.getCurrentTurn(),
            upcoming: currentEncounter.upcomingTurns(),
            combatOver: currentEncounter.isCombatOver(),
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "next_turn",
  {
    title: "Advance to the next turn",
    description:
      "Advance the current encounter to the next combatant's turn, ticking the timed conditions of the combatant whose turn just ended. For a persisted character, this calls Character.tickConditions() and saves the result (also ticking tempHP's own expiry). For an ad-hoc/monster combatant, it ticks the Combatant's own conditions list directly (see encounter_add_condition), since there's no persisted character backing them. The response includes currentTurn, combatOver, and `upcoming` -- the next few turns computed with the real skip-the-downed turn logic.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const currentEncounter = encounterStore.getActive()

    const endingCombatant = currentEncounter.getCurrentTurn()
    if (endingCombatant.isPersistedCharacter) {
      const character = loadOrThrow(endingCombatant.name)
      character.tickConditions()
      save(character)
      currentEncounter.setConditions(endingCombatant.name, character.conditions)
    } else if (endingCombatant.conditions) {
      currentEncounter.setConditions(endingCombatant.name, tickConditionsList(endingCombatant.conditions))
    }

    currentEncounter.nextTurn()

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            round: currentEncounter.round,
            turnIndex: currentEncounter.turnIndex,
            currentTurn: currentEncounter.getCurrentTurn(),
            upcoming: currentEncounter.upcomingTurns(),
            combatOver: currentEncounter.isCombatOver(),
            version: currentEncounter.version,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "encounter_apply_damage",
  {
    title: "Apply damage to a combatant in the current encounter",
    description:
      "Reduce a combatant's hp in the current encounter (clamped at 0).",
    inputSchema: z.object({
      name: z.string().describe("Name of the combatant"),
      amount: z.number().int().describe("Amount of damage to apply"),
    }).strict(),
  },
  async ({ name, amount }) => {
    const currentEncounter = encounterStore.getActive()

    const combatant = currentEncounter.combatants.find(c => c.name === name)
    if (!combatant) {
      throw new Error(`Combatant "${name}" not found.`)
    }

    // For a persisted character, Character.takeDamage() is the source of truth for the
    // resulting hp (it absorbs tempHP first) -- setHp() syncs the in-combat Combatant to that
    // value rather than letting applyDamage()'s independent raw subtraction diverge from it.
    let updatedCombatant
    if (combatant.isPersistedCharacter) {
      const character = loadOrThrow(name)
      character.takeDamage(amount)
      save(character)
      updatedCombatant = currentEncounter.setHp(name, character.hp)
      syncEncounterHpAndConditions(character)
    } else {
      updatedCombatant = currentEncounter.applyDamage(name, amount)
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ...updatedCombatant,
            combatOver: currentEncounter.isCombatOver(),
            version: currentEncounter.version,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "encounter_heal",
  {
    title: "Heal a combatant in the current encounter",
    description:
      "Increase a combatant's hp in the current encounter (clamped at maxHp).",
    inputSchema: z.object({
      name: z.string().describe("Name of the combatant"),
      amount: z.number().int().describe("Amount to heal"),
    }).strict(),
  },
  async ({ name, amount }) => {
    const currentEncounter = encounterStore.getActive()

    const updatedCombatant = currentEncounter.heal(name, amount)

    if (updatedCombatant.isPersistedCharacter) {
      const character = loadOrThrow(name)
      character.heal(amount)
      save(character)
      syncEncounterHpAndConditions(character)
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ...updatedCombatant,
            combatOver: currentEncounter.isCombatOver(),
            version: currentEncounter.version,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "encounter_add_condition",
  {
    title: "Add a condition to an ad-hoc combatant in the current encounter",
    description:
      "Add an active condition (e.g. \"Prone\", \"Poisoned\") by name to an ad-hoc/monster combatant in the current encounter, mechanized the same way character_attack reads a target's conditions via targetName. Throws for a persisted character -- use character_add_condition for those instead, which next_turn/targetName already keep synced onto this same combatant.",
    inputSchema: z.object({
      combatantName: z.string().describe("Name of the combatant in the active encounter"),
      condition: z.string().describe('Condition name, e.g. "Poisoned"'),
      level: z
        .number()
        .int()
        .optional()
        .describe(
          'Only meaningful for "Exhaustion": the level to add (default 1). Stacks onto an existing Exhaustion level, capped at 6.',
        ),
      roundsRemaining: z
        .number()
        .int()
        .optional()
        .describe("Optional duration in rounds. Omit for an indefinite condition (removed explicitly)."),
    }).strict(),
  },
  async ({ combatantName, condition, level, roundsRemaining }) => {
    const currentEncounter = encounterStore.getActive()
    const conditionData = findCondition(condition) as { name: string }
    const combatant = currentEncounter.addCondition(combatantName, conditionData.name, {
      level,
      roundsRemaining,
    })
    return {
      content: [
        { type: "text", text: JSON.stringify({ combatantName, conditions: combatant.conditions }) },
      ],
    }
  },
)

server.registerTool(
  "encounter_remove_condition",
  {
    title: "Remove a condition from an ad-hoc combatant in the current encounter",
    description:
      "Remove an active condition by name from an ad-hoc/monster combatant in the current encounter. Throws for a persisted character -- use character_remove_condition for those instead.",
    inputSchema: z.object({
      combatantName: z.string().describe("Name of the combatant in the active encounter"),
      condition: z.string().describe('Condition name, e.g. "Poisoned"'),
      levels: z
        .number()
        .int()
        .optional()
        .describe(
          'Only meaningful for "Exhaustion": reduce the level by this amount instead of removing it entirely, dropping the condition once the level falls below 1. Omit to remove the condition outright.',
        ),
    }).strict(),
  },
  async ({ combatantName, condition, levels }) => {
    const currentEncounter = encounterStore.getActive()
    const conditionData = findCondition(condition) as { name: string }
    const combatant = currentEncounter.removeCondition(combatantName, conditionData.name, { levels })
    return {
      content: [
        { type: "text", text: JSON.stringify({ combatantName, conditions: combatant.conditions }) },
      ],
    }
  },
)

server.registerTool(
  "encounter_set_zone",
  {
    title: "Declare a combatant's position in the current encounter",
    description:
      "Declare a combatant's zone (\"melee\"/\"near\"/\"far\") relative to whoever's turn it is right now. Works for any combatant, persisted or ad-hoc -- zone has no Character-side field, so there's no restriction like encounter_add_condition's. Purely descriptive: it never changes character_attack's withinFiveFeet or any other mechanic, and persists until re-declared -- it is NOT automatically re-anchored to the new active combatant as turns advance, so re-call this both when a combatant's position actually changes AND after the turn moves on to someone else, if the zone should still mean something relative to them.",
    inputSchema: z.object({
      combatantName: z.string().describe("Name of the combatant in the active encounter"),
      zone: z.enum(["melee", "near", "far"]).describe("The combatant's declared position"),
    }).strict(),
  },
  async ({ combatantName, zone }) => {
    const currentEncounter = encounterStore.getActive()
    const combatant = currentEncounter.setZone(combatantName, zone)
    return {
      content: [
        { type: "text", text: JSON.stringify({ combatantName, zone: combatant.zone }) },
      ],
    }
  },
)

server.registerTool(
  "check_damage_type",
  {
    title: "Check a target's resistance to a damage type",
    description:
      "Look up whether a tracked combatant (in any tracked encounter, not just the active one) is resistant/vulnerable/immune to a damage type, derived from its linked SRD monster (if any). The booleans are a best-effort substring match against the monster's damage_resistances/vulnerabilities/immunities text -- the matching *Detail fields carry the actual matched SRD text. For the common \"nonmagical weapons [that aren't silvered/adamantine]\" conditional pattern, pass isMagical/isSilvered/isAdamantine to describe the attacking weapon and the matching *Applies field reports whether the condition actually holds (true/false); *Applies is null when the matched text doesn't follow that pattern (e.g. a damage-source or attacker-alignment condition) or nothing matched, meaning a manual judgment call is still needed. Pass the result into character_attack's vulnerable/resistant/immune flags -- this only reports, it doesn't apply anything itself.",
    inputSchema: z.object({
      targetName: z.string().describe("Name of the combatant to check"),
      damageType: z.string().describe('Damage type, e.g. "fire"'),
      isMagical: z.boolean().optional().describe("Whether the attack is being made with a magical weapon"),
      isSilvered: z.boolean().optional().describe("Whether the attack is being made with a silvered weapon"),
      isAdamantine: z.boolean().optional().describe("Whether the attack is being made with an adamantine weapon"),
    }).strict(),
  },
  async ({ targetName, damageType, isMagical, isSilvered, isAdamantine }) => {
    const target = findCombatantAnywhere(targetName)
    if (!target) {
      throw new Error(`Combatant "${targetName}" not found.`)
    }
    const monster = target.monsterName ? findMonster(target.monsterName) : null
    const result = checkDamageType(monster, damageType, { isMagical, isSilvered, isAdamantine })
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "end_encounter",
  {
    title: "End an encounter",
    description:
      "End an encounter (the active one if name is omitted), awarding XP from defeated combatants to surviving persisted characters. If a campaign is active: also sets lastSeen on any campaign NPC that fell in the fight (hp <= 0, matched by combatant name -- a baseline fate note, not a substitute for a richer update_npc call), and appends a baseline log entry naming XP earned, survivors, any fallen party members, and defeated enemies -- also not a substitute for a richer add_log_entry call describing how the fight actually went.",
    inputSchema: z.object({
      name: z.string().min(1).optional().describe("Name of the encounter to end. Defaults to the active encounter."),
    }).strict(),
  },
  async ({ name }) => {
    const targetName = name ?? encounterStore.getActiveName()
    if (!targetName) {
      throw new Error("No encounter is currently active.")
    }
    const encounter = encounterStore.getNamed(targetName)
    const total = encounter.totalXPEarned()
    encounter.combatants.forEach(combatant => {
      if (combatant.isPersistedCharacter && combatant.hp > 0) {
        const character = loadOrThrow(combatant.name)
        character.xp += total
        save(character)
      }
    })

    const survivingCharacters = encounter.combatants
      .filter(c => c.isPersistedCharacter && c.hp > 0)
      .map(c => c.name)
    const fallenPartyMembers = encounter.combatants
      .filter(c => c.isPersistedCharacter && c.hp <= 0)
      .map(c => c.name)

    let defeatedNPCs: string[] = []
    if (campaignExists()) {
      const campaign = loadCampaign()

      defeatedNPCs = encounter.combatants
        .filter(
          c => !c.isPersistedCharacter && c.hp <= 0 && campaign.npcs.some(npc => npc.name === c.name),
        )
        .map(c => c.name)
      for (const name of defeatedNPCs) {
        campaign.updateNPC(name, { lastSeen: "Defeated in the party's last encounter." })
      }

      // Prefer a tracked NPC's own name over its monsterName (e.g. a stat-block reference like
      // "Bandit Captain") so the log reads "Grung the Butcher" rather than the generic monster type.
      const allDefeatedEnemies = encounter.combatants
        .filter(c => !c.isPersistedCharacter && c.hp <= 0)
        .map(c => (defeatedNPCs.includes(c.name) ? c.name : c.monsterName ?? c.name))

      campaign.addLogEntry(
        `Encounter ended: ${total} XP earned. ` +
        `Survivors: ${survivingCharacters.length > 0 ? survivingCharacters.join(", ") : "none"}. ` +
        `Fallen: ${fallenPartyMembers.length > 0 ? fallenPartyMembers.join(", ") : "none"}. ` +
        `Defeated: ${allDefeatedEnemies.length > 0 ? allDefeatedEnemies.join(", ") : "none"}.`,
      )
      saveCampaign(campaign)
    }

    encounterStore.deleteNamed(targetName)

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name: targetName,
            totalXPEarned: total,
            survivingCharacters,
            defeatedNPCs,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "discard_encounter",
  {
    title: "Discard an encounter",
    description:
      "Discard an encounter (the active one if name is omitted) without awarding XP or otherwise resolving it -- for correcting a mistake (wrong combatants, a bad start_encounter call), not for ending a real fight. Use end_encounter instead when combat actually concluded.",
    inputSchema: z.object({
      name: z.string().min(1).optional().describe("Name of the encounter to discard. Defaults to the active encounter."),
    }).strict(),
  },
  async ({ name }) => {
    const targetName = name ?? encounterStore.getActiveName()
    if (!targetName) {
      throw new Error("No encounter is currently active.")
    }
    encounterStore.deleteNamed(targetName)
    return {
      content: [{ type: "text", text: JSON.stringify({ name: targetName, discarded: true }) }],
    }
  },
)

server.registerTool(
  "list_encounters",
  {
    title: "List every tracked encounter",
    description: "List every tracked encounter's name, round, and combatant count, marking which one is active.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const activeName = encounterStore.getActiveName()
    const encounters = encounterStore.list().map(e => ({ ...e, active: e.name === activeName }))
    return {
      content: [{ type: "text", text: JSON.stringify({ encounters }) }],
    }
  },
)

server.registerTool(
  "switch_encounter",
  {
    title: "Switch the active encounter",
    description:
      "Set a different tracked encounter as active -- e.g. to return to a paused fight while another was being run. Throws if no encounter with that name is tracked -- see list_encounters.",
    inputSchema: z.object({
      name: z.string().min(1).describe("Name of the tracked encounter to make active"),
    }).strict(),
  },
  async ({ name }) => {
    encounterStore.setActive(name)
    const encounter = encounterStore.getNamed(name)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name,
            round: encounter.round,
            combatants: encounter.combatants,
            currentTurn: encounter.getCurrentTurn(),
          }),
        },
      ],
    }
  },
)

/** Derives partyLevels for suggest_encounter_difficulty from the active campaign's partyMembers, when the caller omits it explicitly. */
function resolvePartyLevelsFromCampaign(): number[] {
  const campaign = loadCampaign()
  const levels = resolvePartyCharacters(campaign.partyMembers)
    .resolved.map(({ character }) => character.level)
    .filter((level): level is number => level !== undefined)
  if (levels.length === 0) {
    throw new Error(
      "No partyMembers resolved to a saved character with a level set -- pass partyLevels explicitly.",
    )
  }
  return levels
}

server.registerTool(
  "suggest_encounter_difficulty",
  {
    title: "Suggest an encounter's difficulty",
    description:
      "Estimate an encounter's difficulty (trivial/easy/medium/hard/deadly) for a party against a set of monsters, using the standard D&D 5e (2014 DMG) XP-budget tables. Standalone -- doesn't require an active encounter, so it's usable before calling start_encounter. Omit partyLevels to derive it from the active campaign's partyMembers instead -- throws if there's no active campaign, or if none of partyMembers resolves to a saved character with a level set.",
    inputSchema: z.object({
      partyLevels: z
        .array(z.number().int())
        .optional()
        .describe("Each party member's level, e.g. [3, 3, 3, 4]. Omit to derive from the active campaign's partyMembers."),
      monsters: z
        .array(
          z.object({
            name: z.string().describe('SRD monster name, e.g. "Goblin"'),
            count: z.number().int().describe("How many of this monster"),
          }),
        )
        .describe("Monsters in the encounter"),
    }).strict(),
  },
  async ({ partyLevels, monsters }) => {
    const resolvedPartyLevels = partyLevels ?? resolvePartyLevelsFromCampaign()
    const monsterXPs = monsters.flatMap(({ name, count }) => {
      const monster = findMonster(name) as { xp: number }
      return Array(count).fill(monster.xp)
    })
    const result = suggestEncounterDifficulty(resolvedPartyLevels, monsterXPs)
    return { content: [{ type: "text", text: JSON.stringify(result) }] }
  },
)

/* -- SRD Reference Lookup Tooling -- */

server.registerTool(
  "lookup_monster",
  {
    title: "Look up a monster",
    description: "Look up a D&D 5e SRD monster's stat block by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the monster, e.g. \"Goblin\""),
    }).strict(),
  },
  async ({ name }) => {
    const monster = findMonster(name)
    return {
      content: [{ type: "text", text: JSON.stringify(monster) }],
    }
  },
)

server.registerTool(
  "lookup_equipment",
  {
    title: "Look up equipment",
    description: "Look up a D&D 5e SRD weapon or piece of equipment by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the equipment, e.g. \"Longsword\""),
    }).strict(),
  },
  async ({ name }) => {
    const equipment = findEquipment(name)
    return {
      content: [{ type: "text", text: JSON.stringify(equipment) }],
    }
  },
)

server.registerTool(
  "lookup_magic_item",
  {
    title: "Look up a magic item",
    description: "Look up a D&D 5e SRD magic item by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the magic item, e.g. \"Adamantine Armor\""),
    }).strict(),
  },
  async ({ name }) => {
    const magicItem = findMagicItem(name)
    return {
      content: [{ type: "text", text: JSON.stringify(magicItem) }],
    }
  },
)

server.registerTool(
  "lookup_condition",
  {
    title: "Look up a condition",
    description: "Look up a D&D 5e SRD condition by name, e.g. \"Prone\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the condition, e.g. "Prone"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findCondition(name)) }] }
  },
)

server.registerTool(
  "list_conditions",
  {
    title: "List conditions",
    description: "List the D&D 5e SRD condition names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listConditions()) }] }
  },
)

/* -- SRD 2024 Reference Lookup Tooling (character creation: species/classes/backgrounds/feats) -- */

server.registerTool(
  "lookup_class",
  {
    title: "Look up a class",
    description: "Look up a D&D 5e (2024) SRD base class by name, e.g. \"Fighter\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the class, e.g. "Fighter"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findClass2024(name)) }] }
  },
)

server.registerTool(
  "list_classes",
  {
    title: "List classes",
    description: "List the D&D 5e (2024) SRD base class names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listClasses2024()) }] }
  },
)

server.registerTool(
  "lookup_subclass",
  {
    title: "Look up a subclass",
    description: "Look up a D&D 5e (2024) SRD subclass by name, e.g. \"Champion\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the subclass, e.g. "Champion"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findSubclass2024(name)) }] }
  },
)

server.registerTool(
  "list_subclasses",
  {
    title: "List subclasses",
    description: "List the D&D 5e (2024) SRD subclass names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listSubclasses2024()) }] }
  },
)

server.registerTool(
  "lookup_species",
  {
    title: "Look up a species",
    description: "Look up a D&D 5e (2024) SRD species by name, e.g. \"Elf\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the species, e.g. "Elf"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findSpecies2024(name)) }] }
  },
)

server.registerTool(
  "list_species",
  {
    title: "List species",
    description: "List the D&D 5e (2024) SRD species names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listSpecies2024()) }] }
  },
)

server.registerTool(
  "lookup_background",
  {
    title: "Look up a background",
    description: "Look up a D&D 5e (2024) SRD background by name, e.g. \"Acolyte\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the background, e.g. "Acolyte"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findBackground2024(name)) }] }
  },
)

server.registerTool(
  "list_backgrounds",
  {
    title: "List backgrounds",
    description: "List the D&D 5e (2024) SRD background names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listBackgrounds2024()) }] }
  },
)

server.registerTool(
  "lookup_feat",
  {
    title: "Look up a feat",
    description: "Look up a D&D 5e (2024) SRD feat by name, e.g. \"Alert\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the feat, e.g. "Alert"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findFeat2024(name)) }] }
  },
)

server.registerTool(
  "list_feats",
  {
    title: "List feats",
    description: "List the D&D 5e (2024) SRD feat names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listFeats2024()) }] }
  },
)

server.registerTool(
  "lookup_weapon",
  {
    title: "Look up a weapon",
    description:
      "Look up a D&D 5e (2024) SRD weapon by name, e.g. \"Dagger\" -- includes ready-to-use damage dice notation.",
    inputSchema: z.object({
      name: z.string().describe('Name of the weapon, e.g. "Dagger"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findWeapon2024(name)) }] }
  },
)

server.registerTool(
  "list_weapons",
  {
    title: "List weapons",
    description: "List the D&D 5e (2024) SRD weapon names.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listWeapons2024()) }] }
  },
)

server.registerTool(
  "lookup_gear",
  {
    title: "Look up adventuring gear",
    description:
      "Look up a D&D 5e (2024) SRD piece of general equipment by name (tools, packs, potions, wondrous items, etc.), e.g. \"Calligrapher's Supplies\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the item, e.g. "Calligrapher\'s Supplies"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findEquipment2024(name)) }] }
  },
)

server.registerTool(
  "lookup_spell",
  {
    title: "Look up a spell",
    description:
      "Look up a D&D 5e (2024) SRD spell by name, e.g. \"Fireball\" -- level, school, casting time, range, components, duration, and description.",
    inputSchema: z.object({
      name: z.string().describe('Name of the spell, e.g. "Fireball"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findSpell2024(name)) }] }
  },
)

server.registerTool(
  "lookup_magic_item_2024",
  {
    title: "Look up a magic item (2024)",
    description: "Look up a D&D 5e (2024) SRD magic item by name, e.g. \"Dragon Orb\".",
    inputSchema: z.object({
      name: z.string().describe('Name of the magic item, e.g. "Dragon Orb"'),
    }).strict(),
  },
  async ({ name }) => {
    return { content: [{ type: "text", text: JSON.stringify(findMagicItem2024(name)) }] }
  },
)

server.registerTool(
  "list_magic_items_2024",
  {
    title: "List magic items (2024)",
    description: "List the D&D 5e (2024) SRD magic item names, each with its rarity.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return { content: [{ type: "text", text: JSON.stringify(listMagicItems2024()) }] }
  },
)

/* -- Lore Library Tooling -- */

server.registerTool(
  "list_npcs",
  {
    title: "List NPCs",
    description:
      "List the authored NPC roster available to draw from when the story needs one.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify(listNPCs()) }],
    }
  },
)

server.registerTool(
  "find_npc",
  {
    title: "Find an NPC",
    description: "Look up a single authored NPC by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the NPC"),
    }).strict(),
  },
  async ({ name }) => {
    return {
      content: [{ type: "text", text: JSON.stringify(findNPC(name)) }],
    }
  },
)

server.registerTool(
  "list_locations",
  {
    title: "List locations",
    description:
      "List the authored location roster available to draw from when the story needs one.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify(listLocations()) }],
    }
  },
)

server.registerTool(
  "find_location",
  {
    title: "Find a location",
    description: "Look up a single authored location by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the location"),
    }).strict(),
  },
  async ({ name }) => {
    return {
      content: [{ type: "text", text: JSON.stringify(findLocation(name)) }],
    }
  },
)

server.registerTool(
  "list_quest_hooks",
  {
    title: "List quest hooks",
    description:
      "List the authored quest hook roster available to draw from when the story needs one.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify(listQuestHooks()) }],
    }
  },
)

server.registerTool(
  "find_quest_hook",
  {
    title: "Find a quest hook",
    description: "Look up a single authored quest hook by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the quest hook"),
    }).strict(),
  },
  async ({ name }) => {
    return {
      content: [{ type: "text", text: JSON.stringify(findQuestHook(name)) }],
    }
  },
)

server.registerTool(
  "list_bbegs",
  {
    title: "List BBEGs",
    description:
      "List the authored BBEG (final antagonist) roster -- each with a goal, minions, tied locations, and escalation stages -- available to draw from when the story needs one.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify(listBBEGs()) }],
    }
  },
)

server.registerTool(
  "find_bbeg",
  {
    title: "Find a BBEG",
    description: "Look up a single authored BBEG by name.",
    inputSchema: z.object({
      name: z.string().describe("Name of the BBEG"),
    }).strict(),
  },
  async ({ name }) => {
    return {
      content: [{ type: "text", text: JSON.stringify(findBBEG(name)) }],
    }
  },
)

server.registerTool(
  "list_campaign_seeds",
  {
    title: "List campaign seeds",
    description:
      "List the authored campaign seed gallery (id + one-line teaser) to browse before starting a campaign. Pass a chosen id as start_campaign's seedId.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify(listCampaignSeeds()) }],
    }
  },
)

/* -- Campaign Tooling -- */

const questStatusSchema = z.enum(["active", "completed", "failed"])

server.registerTool(
  "start_campaign",
  {
    title: "Start a campaign",
    description:
      "Start a new campaign and make it active. Refuses only if a campaign with this name already exists (case/whitespace-insensitive, like character names) -- other saved campaigns are unaffected (see list_campaigns/switch_campaign for working with more than one). Call list_campaign_seeds first to browse premises, then pass the chosen id as seedId to seed the campaign from it (setting, BBEG, central conflict); omit seedId to start blank. Pass bbegOverride (a name from list_bbegs) to slot a different BBEG into the seed's setting instead of its default pairing -- if bbegOverride's tone differs from the seed's tone, the response includes a non-blocking toneMismatch field naming both.",
    inputSchema: z.object({
      name: z.string().describe("Title of this campaign/playthrough"),
      seedId: z
        .string()
        .optional()
        .describe("Id of a campaign seed from list_campaign_seeds. Omit to start blank."),
      bbegOverride: z
        .string()
        .optional()
        .describe("Name of a BBEG from list_bbegs to slot into the seed instead of its default."),
    }).strict(),
  },
  async ({ name, seedId, bbegOverride }) => {
    if (campaignExistsNamed(name)) {
      throw new Error(`A campaign named "${name}" already exists.`)
    }
    if (bbegOverride && !seedId) {
      throw new Error(
        "bbegOverride requires seedId -- pass a seedId from list_campaign_seeds, or omit bbegOverride to start blank.",
      )
    }
    const seed = seedId ? loadCampaignSeed(seedId, bbegOverride) : {}
    const campaign = new Campaign({ name, ...seed })
    saveCampaign(campaign)

    const toneMismatch =
      seedId && bbegOverride ? getBBEGToneMismatchNote(seedId, bbegOverride) : undefined

    return {
      content: [
        { type: "text", text: JSON.stringify({ ...campaign.toJSON(), ...(toneMismatch ? { toneMismatch } : {}) }) },
      ],
    }
  },
)

server.registerTool(
  "list_campaigns",
  {
    title: "List every saved campaign",
    description: "List every saved campaign's name and current summary, marking which one is active.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    const activeName = getActiveCampaignName()
    const campaigns = listCampaignsStore().map(c => ({ ...c, active: c.name === activeName }))
    return {
      content: [{ type: "text", text: JSON.stringify({ campaigns }) }],
    }
  },
)

server.registerTool(
  "switch_campaign",
  {
    title: "Switch the active campaign",
    description:
      "Set a different saved campaign as active. Throws if no campaign with that name has been saved -- see list_campaigns.",
    inputSchema: z.object({
      name: z.string().describe("Name of the saved campaign to make active"),
    }).strict(),
  },
  async ({ name }) => {
    if (!campaignExistsNamed(name)) {
      throw new Error(`No campaign named "${name}" found.`)
    }
    const campaign = loadCampaignNamed(name)
    setActiveCampaign(campaign.name)
    return {
      content: [{ type: "text", text: JSON.stringify(campaign) }],
    }
  },
)

server.registerTool(
  "get_campaign",
  {
    title: "Get the current campaign state",
    description:
      "Call this at the start of every session, before doing anything else, to load the current campaign state (summary, quests, NPCs, locations, log) and pick up where the story left off. The log is paginated by default (most recent `limit` entries) since a long campaign's full log can get large -- currentSummary is the fast, curator-maintained gist meant to cover the rest; pass fullLog: true to get every entry regardless of limit. logTotalCount always reflects the true total, even when the returned log is truncated. `partyRoster` resolves `partyMembers` into live summaries (hp, level, conditions, ...) so the whole party's current status is available without a get_character call per name -- a partyMembers name with no matching or loadable saved character is silently omitted from `partyRoster` (but still present in the raw `partyMembers` list), and distinct partyMembers entries resolving to the same character (e.g. a case-only variant) are deduped.",
    inputSchema: z.object({
      limit: z
        .number()
        .int()
        .positive()
        .default(20)
        .describe("Max number of most-recent log entries to return. Ignored if fullLog is true."),
      fullLog: z.boolean().default(false).describe("Return every log entry, ignoring limit."),
    }).strict(),
  },
  async ({ limit, fullLog }) => {
    const campaign = loadCampaign()
    const fullJSON = campaign.toJSON()
    const partyRoster = resolvePartyCharacters(campaign.partyMembers).resolved.map(({ character }) =>
      characterSummary(character),
    )
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            ...fullJSON,
            log: fullLog ? fullJSON.log : fullJSON.log?.slice(-limit),
            logTotalCount: campaign.log.length,
            partyRoster,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "update_campaign_summary",
  {
    title: "Update the campaign summary",
    description:
      "Overwrite the campaign's current \"where we are\" summary. Call this after anything narratively significant happens.",
    inputSchema: z.object({
      summary: z.string().describe("The new current-state summary"),
    }).strict(),
  },
  async ({ summary }) => {
    const campaign = loadCampaign()
    campaign.setSummary(summary)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ currentSummary: campaign.currentSummary }) }],
    }
  },
)

server.registerTool(
  "add_log_entry",
  {
    title: "Add a campaign log entry",
    description: "Append a timestamped entry to the campaign's history.",
    inputSchema: z.object({
      text: z.string().describe("What happened"),
    }).strict(),
  },
  async ({ text }) => {
    const campaign = loadCampaign()
    const entry = campaign.addLogEntry(text)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify(entry) }],
    }
  },
)

server.registerTool(
  "trim_log",
  {
    title: "Trim the campaign's log",
    description:
      "Discards all but the most recent keepLastN log entries. This is never automatic -- call update_campaign_summary first to capture what matters about the entries you're about to discard, since trim_log's removal is permanent.",
    inputSchema: z.object({
      keepLastN: z.number().int().min(0).describe("Number of most-recent log entries to keep"),
    }).strict(),
  },
  async ({ keepLastN }) => {
    const campaign = loadCampaign()
    const result = campaign.trimLog(keepLastN)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "add_quest",
  {
    title: "Add a quest",
    description: "Add a new quest to the campaign.",
    inputSchema: z.object({
      name: z.string().describe("Name of the quest"),
      status: questStatusSchema.default("active"),
      notes: z.string().default("").describe("Any notes about the quest"),
      escalationStages: z
        .array(z.string())
        .optional()
        .describe(
          "Ordered stages describing how this quest escalates if left unchecked. Optional -- most quests have no escalation arc.",
        ),
    }).strict(),
  },
  async ({ name, status, notes, escalationStages }) => {
    const campaign = loadCampaign()
    const quest: Quest = { name, status, notes }
    if (escalationStages) {
      quest.escalationStages = escalationStages
      quest.escalationStage = 1
    }
    campaign.addQuest(quest)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify(quest) }],
    }
  },
)

server.registerTool(
  "update_quest",
  {
    title: "Update a quest",
    description:
      "Update fields on an existing quest in the campaign's live record. `escalationStage` (1-indexed into the quest's own `escalationStages`, e.g. auto-populated from a BBEG's escalation list by start_campaign) advances how far the campaign has actually progressed through that arc -- throws if the quest has no escalation stages or the value is out of range.",
    inputSchema: z.object({
      name: z.string().describe("Name of the quest"),
      status: questStatusSchema.optional(),
      notes: z.string().optional().describe("Updated notes about the quest"),
      escalationStage: z
        .number()
        .int()
        .optional()
        .describe("1-indexed position in the quest's escalationStages the campaign has reached"),
    }).strict(),
  },
  async ({ name, status, notes, escalationStage }) => {
    const campaign = loadCampaign()
    const quest = campaign.updateQuest(name, { status, notes, escalationStage })
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify(quest) }],
    }
  },
)

server.registerTool(
  "remove_quest",
  {
    title: "Remove a quest",
    description: "Remove a quest from the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the quest"),
    }).strict(),
  },
  async ({ name }) => {
    const campaign = loadCampaign()
    campaign.removeQuest(name)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, removed: true }) }],
    }
  },
)

server.registerTool(
  "add_npc",
  {
    title: "Add an NPC",
    description: "Add a new NPC to the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the NPC"),
      description: z.string().describe("Who they are"),
      disposition: z.string().describe("How they feel about the party"),
      lastSeen: z.string().optional().describe("Where/when they were last seen"),
      statBlock: z
        .string()
        .optional()
        .describe("An SRD monster index for their mechanics, if relevant"),
      shop: z
        .array(
          z.object({
            itemName: z.string().describe("Name of the item for sale"),
            price: z.number().describe("Price in gp"),
          }),
        )
        .optional()
        .describe(
          "Makes this NPC a vendor with this stock. Stock is infinite/always-available -- buy_item never decrements it.",
        ),
    }).strict(),
  },
  async ({ name, description, disposition, lastSeen, statBlock, shop }) => {
    const campaign = loadCampaign()
    campaign.addNPC({ name, description, disposition, lastSeen, statBlock, shop })
    saveCampaign(campaign)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ name, description, disposition, lastSeen, statBlock, shop }),
        },
      ],
    }
  },
)

server.registerTool(
  "add_party_member",
  {
    title: "Add a character to the party",
    description:
      "Add a saved character (by name) to the campaign's traveling party. The character must already exist (see create_character/create_character_from_srd). Throws if already in the party.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character to add to the party"),
    }).strict(),
  },
  async ({ name }) => {
    if (!exists(name)) {
      throw new Error(`Character "${name}" does not exist. Create it first.`)
    }
    const campaign = loadCampaign()
    campaign.addPartyMember(name)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ partyMembers: campaign.partyMembers }) }],
    }
  },
)

server.registerTool(
  "remove_party_member",
  {
    title: "Remove a character from the party",
    description: "Remove a character (by name) from the campaign's traveling party. Throws if not currently listed.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character to remove from the party"),
    }).strict(),
  },
  async ({ name }) => {
    const campaign = loadCampaign()
    campaign.removePartyMember(name)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ partyMembers: campaign.partyMembers }) }],
    }
  },
)

server.registerTool(
  "update_npc",
  {
    title: "Update an NPC",
    description: "Update fields on an existing NPC in the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the NPC"),
      description: z.string().optional(),
      disposition: z.string().optional(),
      lastSeen: z.string().optional(),
      statBlock: z.string().optional(),
      shop: z
        .array(
          z.object({
            itemName: z.string().describe("Name of the item for sale"),
            price: z.number().describe("Price in gp"),
          }),
        )
        .optional()
        .describe(
          "Replaces this NPC's shop stock, or adds one to make them a vendor. Stock is infinite/always-available -- buy_item never decrements it.",
        ),
    }).strict(),
  },
  async ({ name, description, disposition, lastSeen, statBlock, shop }) => {
    const campaign = loadCampaign()
    const npc = campaign.updateNPC(name, { description, disposition, lastSeen, statBlock, shop })
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify(npc) }],
    }
  },
)

server.registerTool(
  "remove_npc",
  {
    title: "Remove an NPC",
    description: "Remove an NPC from the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the NPC"),
    }).strict(),
  },
  async ({ name }) => {
    const campaign = loadCampaign()
    campaign.removeNPC(name)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, removed: true }) }],
    }
  },
)

server.registerTool(
  "buy_item",
  {
    title: "Buy an item from a vendor NPC",
    description:
      "Load the campaign's vendor NPC (an NPC with shop stock, set via add_npc/update_npc) and a saved character, charge the character gold for a listed item at its listed price, add the item to their inventory (unequipped, no bonuses), and save. Vendor stock is infinite -- buying never depletes it. Throws if the NPC isn't found, has no shop stock, doesn't sell that item, or the character can't afford it.",
    inputSchema: z.object({
      characterName: z.string().describe("Name of the buying character"),
      npcName: z.string().describe("Name of the vendor NPC"),
      itemName: z.string().describe("Name of the item to buy, as listed in the NPC's shop stock"),
    }).strict(),
  },
  async ({ characterName, npcName, itemName }) => {
    const campaign = loadCampaign()
    const npc = campaign.npcs.find(n => n.name === npcName)
    if (!npc) {
      throw new Error(`NPC "${npcName}" not found in the campaign.`)
    }
    const listing = npc.shop?.find(s => s.itemName === itemName)
    if (!listing) {
      throw new Error(`"${npcName}" doesn't sell "${itemName}".`)
    }
    const character = loadOrThrow(characterName)
    if (!character.spendGold(listing.price)) {
      throw new Error(
        `${characterName} can't afford "${itemName}" (${listing.price}gp, has ${character.gold}gp).`,
      )
    }
    character.addItem({ name: itemName })
    save(character)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            characterName,
            itemName,
            price: listing.price,
            goldRemaining: character.gold,
            inventory: character.inventory,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "sell_item",
  {
    title: "Sell an item for gold",
    description:
      "Load a saved character, remove a named item from their inventory, and grant them gold in exchange. Pass `price` explicitly, or omit it to derive one automatically as half the item's market value from the 2014 srd/equipment cache (5e convention) -- that fallback only covers items in that cache, so magic items and anything not found there still require an explicit `price`. Throws if the character doesn't have that item.",
    inputSchema: z.object({
      name: z.string().describe("Name of the character"),
      itemName: z.string().describe("Name of the item to sell"),
      price: z
        .number()
        .min(0)
        .optional()
        .describe(
          "Gold gained for the item, typically about half its market value. Omit to derive it from the SRD equipment cache -- required for items not in that cache (e.g. magic items).",
        ),
    }).strict(),
  },
  async ({ name, itemName, price }) => {
    const character = loadOrThrow(name)

    let resolvedPrice = price
    if (resolvedPrice === undefined) {
      let equipment: unknown
      try {
        equipment = findEquipment(itemName)
      } catch {
        throw new Error(
          `No price given and "${itemName}" isn't in the SRD equipment cache -- pass "price" explicitly.`,
        )
      }
      resolvedPrice = equipmentCostInGold(equipment) / 2
    }

    character.removeItem(itemName)
    character.addGold(resolvedPrice)
    save(character)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            name,
            itemName,
            price: resolvedPrice,
            gold: character.gold,
            inventory: character.inventory,
          }),
        },
      ],
    }
  },
)

server.registerTool(
  "add_location",
  {
    title: "Add a location",
    description: "Add a new location to the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the location"),
      description: z.string().describe("What it's like"),
      notes: z.string().optional().describe("Anything worth remembering about it"),
    }).strict(),
  },
  async ({ name, description, notes }) => {
    const campaign = loadCampaign()
    campaign.addLocation({ name, description, notes })
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, description, notes }) }],
    }
  },
)

server.registerTool(
  "update_location",
  {
    title: "Update a location",
    description: "Update fields on an existing location in the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the location"),
      description: z.string().optional(),
      notes: z.string().optional(),
    }).strict(),
  },
  async ({ name, description, notes }) => {
    const campaign = loadCampaign()
    const location = campaign.updateLocation(name, { description, notes })
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify(location) }],
    }
  },
)

server.registerTool(
  "remove_location",
  {
    title: "Remove a location",
    description: "Remove a location from the campaign's live record.",
    inputSchema: z.object({
      name: z.string().describe("Name of the location"),
    }).strict(),
  },
  async ({ name }) => {
    const campaign = loadCampaign()
    campaign.removeLocation(name)
    saveCampaign(campaign)
    return {
      content: [{ type: "text", text: JSON.stringify({ name, removed: true }) }],
    }
  },
)

server.registerTool(
  "get_random_campaign_seed",
  {
    title: "Get a random campaign seed",
    description: "Get a random campaign seed from the campaign seeds gallery.",
    inputSchema: z.object({}).strict(),
  },
  async () => {
    return {
      content: [{ type: "text", text: JSON.stringify(randomCampaignSeed()) }],
    }
  }
)


server.registerTool(
  "delete_campaign",
  {
    title: "Delete a campaign",
    description:
      "Delete a saved campaign by name, or the active campaign if name is omitted. If the deleted campaign was active, the active pointer is cleared -- start_campaign or switch_campaign is needed before other campaign tools work again.",
    inputSchema: z.object({
      name: z.string().optional().describe("Name of the campaign to delete. Defaults to the active campaign."),
    }).strict(),
  },
  async ({ name }) => {
    const targetName = name ?? getActiveCampaignName()
    if (!targetName) {
      throw new Error("No active campaign. Start one with start_campaign or switch_campaign.")
    }
    deleteCampaignNamed(targetName)
    return {
      content: [{ type: "text", text: `Campaign "${targetName}" deleted.` }],
    }
  }
)

const transport = new StdioServerTransport()
await server.connect(transport)
