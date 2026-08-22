#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { z } from "zod"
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
            dexterity: z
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
    const result = generateInitiativeList(combatants)
    return { content: [{ type: "text", text: JSON.stringify(result) }] }
  },
)

const transport = new StdioServerTransport()
await server.connect(transport)
