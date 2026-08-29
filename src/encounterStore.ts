/**
 * In-memory registry for tracking multiple Encounter instances by name, with an active-encounter
 * pointer -- mirrors campaignStore.ts's named-store-plus-active-pointer shape (existsNamed/
 * deleteNamed/list/getActiveName/setActive) without any filesystem mechanics, since encounters
 * were never file-backed (a deliberate scope choice, unlike Character/Campaign -- see CLAUDE.md).
 * The read accessor here is getNamed, not loadNamed like campaignStore's -- "load" implies I/O,
 * and this store never touches a filesystem.
 */

import type { Encounter } from "./encounter.js"

const encounters = new Map<string, Encounter>()
let activeName: string | null = null

export function existsNamed(name: string): boolean {
  return encounters.has(name)
}

export function getNamed(name: string): Encounter {
  const encounter = encounters.get(name)
  if (!encounter) {
    throw new Error(notFoundMessage(name))
  }
  return encounter
}

/** Shared "not found" message including the currently tracked names, so a caller (agent or human) can self-correct without a separate list_encounters/list() round-trip. */
function notFoundMessage(name: string): string {
  const tracked = Array.from(encounters.keys())
  const trackedList = tracked.length > 0 ? tracked.map((n) => `"${n}"`).join(", ") : "(none)"
  return `No encounter named "${name}" found. Tracked encounters: ${trackedList}.`
}

/**
 * Tracks a new encounter under `name` and makes it active. Throws if `name` is already tracked --
 * mirrors start_campaign's refuse-on-duplicate behavior, since silently overwriting would destroy
 * a live encounter's round/turn/combatant-hp state with no warning.
 */
export function setNamed(name: string, encounter: Encounter): void {
  if (existsNamed(name)) {
    throw new Error(`An encounter named "${name}" already exists.`)
  }
  encounters.set(name, encounter)
  setActive(name)
}

export function deleteNamed(name: string): void {
  if (!existsNamed(name)) {
    throw new Error(notFoundMessage(name))
  }
  encounters.delete(name)
  if (activeName === name) {
    activeName = null
  }
}

/** Every tracked encounter's name, round, and combatant count. Doesn't indicate which is active -- see getActiveName(). */
export function list(): { name: string; round: number; combatantCount: number }[] {
  return Array.from(encounters.entries()).map(([name, encounter]) => ({
    name,
    round: encounter.round,
    combatantCount: encounter.combatants.length,
  }))
}

export function getActiveName(): string | null {
  return activeName
}

export function setActive(name: string): void {
  if (!existsNamed(name)) {
    throw new Error(notFoundMessage(name))
  }
  activeName = name
}

export function hasActive(): boolean {
  return activeName !== null
}

export function getActive(): Encounter {
  if (!activeName) {
    throw new Error("No encounter is currently active.")
  }
  return getNamed(activeName)
}

/**
 * Every tracked encounter (active or not) containing a combatant named `characterName` --
 * typically 0 or 1, but not assumed to be at most 1. Used by syncEncounterHp so a character's
 * cached combatant hp stays correct even while a *different* encounter is active (the split-party
 * scenario multi-encounter support exists for): character_take_damage has no way to know which
 * encounter its target belongs to, so it can't just check getActive().
 */
export function findEncounterWithCombatant(characterName: string): Encounter[] {
  return Array.from(encounters.values()).filter(encounter =>
    encounter.combatants.some(c => c.name === characterName),
  )
}
