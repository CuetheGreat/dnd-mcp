/** Read-only lookups against the hand-authored narrative content library (see lore/). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const loreDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../lore",
)

export interface LoreNPC {
  name: string
  description: string
  disposition: string
  /** An SRD monster index (see srd.ts) to use if this NPC ever needs mechanical stats. */
  statBlock?: string
}

export interface LoreLocation {
  name: string
  description: string
  notes?: string
}

export interface LoreQuestHook {
  name: string
  description: string
  notes?: string
}

function readCategory<T>(fileName: string): T[] {
  const filePath = path.join(loreDir, fileName)
  return JSON.parse(fs.readFileSync(filePath, "utf-8"))
}

function findByName<T extends { name: string }>(
  items: T[],
  name: string,
  category: string,
): T {
  const normalized = name.trim().toLowerCase()
  const match = items.find(item => item.name.toLowerCase() === normalized)
  if (!match) {
    throw new Error(`Lore ${category} "${name}" not found`)
  }
  return match
}

export function listNPCs(): LoreNPC[] {
  return readCategory<LoreNPC>("npcs.json")
}

export function findNPC(name: string): LoreNPC {
  return findByName(listNPCs(), name, "NPC")
}

export function listLocations(): LoreLocation[] {
  return readCategory<LoreLocation>("locations.json")
}

export function findLocation(name: string): LoreLocation {
  return findByName(listLocations(), name, "location")
}

export function listQuestHooks(): LoreQuestHook[] {
  return readCategory<LoreQuestHook>("quests.json")
}

export function findQuestHook(name: string): LoreQuestHook {
  return findByName(listQuestHooks(), name, "quest hook")
}
