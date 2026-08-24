#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
import { Character } from "./character.js"
import { exists, loadOrThrow, save } from "./characterStore.js"
import {
  generateInitiativeList,
  roll4d6DropLowest,
  rollCheck,
  rollD20,
  rollDamage,
  rollNotation,
} from "./dice.js"
import { Encounter } from "./encounter.js"
import {
  findLocation,
  findNPC,
  findQuestHook,
  listLocations,
  listNPCs,
  listQuestHooks,
} from "./lore.js"
import { findEquipment, findMagicItem, findMonster } from "./srd.js"

const server = new McpServer({
  name: "dnd-mcp",
  version: "0.1.0",
})

server.registerTool(
  "roll",
  {
    title: "Roll dice",
    description:
      'Roll dice using standard notation, e.g. "2d6+3", "1d20", "4d8-1".',
    inputSchema: {
      notation: z.string().describe('Dice notation, e.g. "2d6+3"'),
    },
  },
  async ({ notation }) => {
    const result = rollNotation(notation)
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "roll_d20",
  {
    title: "Roll a d20",
    description:
      "Roll a d20 for an attack or ability check, with optional advantage/disadvantage.",
    inputSchema: {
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
    },
  },
  async ({ modifier, advantage, disadvantage }) => {
    const result = rollD20({ modifier, advantage, disadvantage })
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "roll_check",
  {
    title: "Roll a check against a DC",
    description:
      "Roll a d20-based ability check, saving throw, or attack and compare it against a target DC/AC.",
    inputSchema: {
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
    },
  },
  async ({ dc, modifier, advantage, disadvantage }) => {
    const result = rollCheck(dc, { modifier, advantage, disadvantage })
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "roll_damage",
  {
    title: "Roll attack damage",
    description: "Roll damage for an attack, using standard dice notation",
    inputSchema: {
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
    },
  },
  async ({ notation, critical, vulnerable, resistant }) => {
    const result = rollDamage(notation, critical, vulnerable, resistant)
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "ability_score_generator",
  {
    title: "Generate ability scores",
    description:
      "Generate a set of ability scores for a D&D character using the standard method (4d6 drop lowest).",
    inputSchema: {},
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
    inputSchema: {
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
    },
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
    inputSchema: {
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
    },
  },
  async ({ name, abilityScores, maxHP, ac }) => {
    if (!exists(name)) {
      const character = new Character({ name, abilityScores, maxHP, ac })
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

const abilitySchema = z
  .enum(["str", "dex", "con", "int", "wis", "cha"])
  .describe("Which ability score to use")

server.registerTool(
  "get_character",
  {
    title: "Get a character's sheet",
    description: "Load and return a saved character by name.",
    inputSchema: {
      name: z.string().describe("Name of the character"),
    },
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    return {
      content: [{ type: "text", text: JSON.stringify(character) }],
    }
  },
)

server.registerTool(
  "character_ability_check",
  {
    title: "Roll an ability check or saving throw for a character",
    description:
      "Load a saved character and roll a d20-based ability check or saving throw using their stored modifier.",
    inputSchema: {
      name: z.string().describe("Name of the character"),
      ability: abilitySchema,
      dc: z.number().int().describe("Target Difficulty Class"),
      proficient: z
        .boolean()
        .default(false)
        .describe("Whether the character is proficient in this check/save"),
      advantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the higher"),
      disadvantage: z
        .boolean()
        .default(false)
        .describe("Roll twice and keep the lower"),
    },
  },
  async ({ name, ability, dc, proficient, advantage, disadvantage }) => {
    // No save() needed here -- rollAbilityCheck doesn't mutate stored state.
    const character = loadOrThrow(name)
    const result = character.rollAbilityCheck(ability, dc, {
      proficient,
      advantage,
      disadvantage,
    })
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "character_attack",
  {
    title: "Make an attack for a character",
    description:
      "Load a saved character and roll an attack (with damage on a hit) using their stored modifier.",
    inputSchema: {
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
    },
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
  }) => {
    // No save() needed here -- attack() doesn't mutate the attacker's stored state
    // (applying resulting damage to whoever got hit is a separate take_damage call).
    const character = loadOrThrow(name)
    const result = character.attack(ability, damageNotation, targetAC, {
      proficient,
      advantage,
      disadvantage,
      vulnerable,
      resistant,
    })
    return {
      content: [{ type: "text", text: JSON.stringify(result) }],
    }
  },
)

server.registerTool(
  "character_take_damage",
  {
    title: "Apply damage to a character",
    description:
      "Load a saved character, reduce their hp (clamped at 0), and save the result.",
    inputSchema: {
      name: z.string().describe("Name of the character"),
      amount: z.number().int().describe("Amount of damage to apply"),
    },
  },
  async ({ name, amount }) => {
    const character = loadOrThrow(name)
    const newHP = character.takeDamage(amount)
    save(character)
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
    inputSchema: {
      name: z.string().describe("Name of the character"),
      amount: z.number().int().describe("Amount to heal"),
    },
  },
  async ({ name, amount }) => {
    const character = loadOrThrow(name)
    const newHP = character.heal(amount)
    save(character)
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
    inputSchema: {
      name: z.string().describe("Name of the character"),
    },
  },
  async ({ name }) => {
    const character = loadOrThrow(name)
    character.rollDeathSave()
    save(character)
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
          }),
        },
      ],
    }
  },
)

/* -- Encounter Tooling -- */

let currentEncounter: Encounter | null = null

server.registerTool(
  "start_encounter",
  {
    title: "Start a combat encounter",
    description:
      "Roll initiative for a group of combatants and start tracking turn order, hp, and XP for the encounter.",
    inputSchema: {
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
                "Current hp. Ignored for a persisted character (their real hp is used); required for an ad-hoc combatant.",
              ),
            maxHp: z
              .number()
              .int()
              .optional()
              .describe(
                "Max hp. Ignored for a persisted character; required for an ad-hoc combatant.",
              ),
            ac: z
              .number()
              .int()
              .optional()
              .describe(
                "Armor Class. Ignored for a persisted character; required for an ad-hoc combatant.",
              ),
            xp: z
              .number()
              .int()
              .default(0)
              .describe(
                "XP awarded if this combatant is defeated (0 for player characters).",
              ),
          }),
        )
        .describe("Combatants entering the encounter"),
    },
  },
  async ({ combatants }) => {
    const mappedCombatants = combatants.map(c => {
      if (exists(c.name)) {
        const char = loadOrThrow(c.name)
        const { name, hp, maxHP: maxHp, ac } = char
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
        }
      } else {
        if (c.hp === undefined || c.maxHp === undefined || c.ac === undefined) {
          throw new Error(
            `Ad-hoc combatant "${c.name}" must have hp, maxHp, and ac defined.`,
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
        }
      }
    })

    currentEncounter = new Encounter(mappedCombatants)
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            round: currentEncounter.round,
            combatants: currentEncounter.combatants,
            currentTurn: currentEncounter.getCurrentTurn(),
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
    description: "Return the current combat encounter's turn order and state.",
    inputSchema: {},
  },
  async () => {
    if (!currentEncounter) {
      throw new Error("No encounter is currently active.")
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(currentEncounter),
        },
      ],
    }
  },
)

server.registerTool(
  "next_turn",
  {
    title: "Advance to the next turn",
    description: "Advance the current encounter to the next combatant's turn.",
    inputSchema: {},
  },
  async () => {
    if (!currentEncounter) {
      throw new Error("No encounter is currently active.")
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
    inputSchema: {
      name: z.string().describe("Name of the combatant"),
      amount: z.number().int().describe("Amount of damage to apply"),
    },
  },
  async ({ name, amount }) => {
    if (!currentEncounter) {
      throw new Error("No encounter is currently active.")
    }

    const updatedCombatant = currentEncounter.applyDamage(name, amount)

    if (updatedCombatant.isPersistedCharacter) {
      const character = loadOrThrow(name)
      character.takeDamage(amount)
      save(character)
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(updatedCombatant),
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
    inputSchema: {
      name: z.string().describe("Name of the combatant"),
      amount: z.number().int().describe("Amount to heal"),
    },
  },
  async ({ name, amount }) => {
    if (!currentEncounter) {
      throw new Error("No encounter is currently active.")
    }

    const updatedCombatant = currentEncounter.heal(name, amount)

    if (updatedCombatant.isPersistedCharacter) {
      const character = loadOrThrow(name)
      character.heal(amount)
      save(character)
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(updatedCombatant),
        },
      ],
    }
  },
)

server.registerTool(
  "end_encounter",
  {
    title: "End the current encounter",
    description:
      "End the current encounter, awarding XP from defeated combatants to surviving persisted characters.",
    inputSchema: {},
  },
  async () => {
    if (!currentEncounter) {
      throw new Error("No encounter is currently active.")
    }
    const encounter = currentEncounter
    const total = encounter.totalXPEarned()
    encounter.combatants.forEach(combatant => {
      if (combatant.isPersistedCharacter && combatant.hp > 0) {
        const character = loadOrThrow(combatant.name)
        character.xp += total
        save(character)
      }
    })

    currentEncounter = null

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            totalXPEarned: total,
            survivingCharacters: encounter.combatants
              .filter(c => c.isPersistedCharacter && c.hp > 0)
              .map(c => c.name),
          }),
        },
      ],
    }
  },
)

/* -- SRD Reference Lookup Tooling -- */

server.registerTool(
  "lookup_monster",
  {
    title: "Look up a monster",
    description: "Look up a D&D 5e SRD monster's stat block by name.",
    inputSchema: {
      name: z.string().describe("Name of the monster, e.g. \"Goblin\""),
    },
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
    inputSchema: {
      name: z.string().describe("Name of the equipment, e.g. \"Longsword\""),
    },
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
    inputSchema: {
      name: z.string().describe("Name of the magic item, e.g. \"Adamantine Armor\""),
    },
  },
  async ({ name }) => {
    const magicItem = findMagicItem(name)
    return {
      content: [{ type: "text", text: JSON.stringify(magicItem) }],
    }
  },
)

/* -- Lore Library Tooling -- */

server.registerTool(
  "list_npcs",
  {
    title: "List NPCs",
    description:
      "List the authored NPC roster available to draw from when the story needs one.",
    inputSchema: {},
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
    inputSchema: {
      name: z.string().describe("Name of the NPC"),
    },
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
    inputSchema: {},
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
    inputSchema: {
      name: z.string().describe("Name of the location"),
    },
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
    inputSchema: {},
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
    inputSchema: {
      name: z.string().describe("Name of the quest hook"),
    },
  },
  async ({ name }) => {
    return {
      content: [{ type: "text", text: JSON.stringify(findQuestHook(name)) }],
    }
  },
)

const transport = new StdioServerTransport()
await server.connect(transport)
