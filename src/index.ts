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

const transport = new StdioServerTransport()
await server.connect(transport)
