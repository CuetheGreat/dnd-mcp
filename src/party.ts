/**
 * Party-roster logic behind the tools that work on a campaign's partyMembers (get_campaign's
 * partyRoster, party_short_rest/party_long_rest, start_encounter's includeParty,
 * suggest_encounter_difficulty). Lives here, not in index.ts, so tests exercise the real code.
 * No MCP/transport imports.
 */

import type { Campaign } from "./campaign.js"
import type { Character, Resource } from "./character.js"
import { exists, loadOrThrow, save, slugify } from "./characterStore.js"
import type { Encounter } from "./encounter.js"
import { syncEncounterCombatant } from "./encounterService.js"

/**
 * Resolves partyMembers to their saved characters by slug identity, deduping entries that resolve
 * to the same file (e.g. "Grog"/"GROG"), so nothing is applied twice to one character. Skips
 * (rather than throws for) a missing character or one whose file fails to load, so one bad file
 * doesn't abort the whole roster.
 */
export function resolvePartyCharacters(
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
    } catch (err) {
      skipped.push(`${name} (${err instanceof Error ? err.message : String(err)})`)
      continue
    }
    seenSlugs.add(slug)
    resolved.push({ name, character })
  }
  return { resolved, skipped }
}

export function partyShortRest(campaign: Campaign) {
  const { resolved, skipped } = resolvePartyCharacters(campaign.partyMembers)
  const rested: { name: string; resources: Resource[] }[] = []
  for (const { name, character } of resolved) {
    character.shortRest()
    save(character)
    rested.push({ name, resources: character.resources })
  }
  return { rested, skipped }
}

/** party_long_rest. A dead party member is skipped (a rest doesn't revive them) and listed in `skipped`. */
export function partyLongRest(campaign: Campaign, encounter: Encounter | null = null) {
  const { resolved, skipped } = resolvePartyCharacters(campaign.partyMembers)
  const results: { name: string; hp: number; hitDiceRemaining: number; exhaustionLevel: number }[] = []
  for (const { name, character } of resolved) {
    if (character.isDead()) {
      skipped.push(`${name} (dead)`)
      continue
    }
    character.longRest()
    save(character)
    syncEncounterCombatant(encounter, character)
    results.push({
      name,
      hp: character.hp,
      hitDiceRemaining: character.hitDiceRemaining,
      exhaustionLevel: character.exhaustionLevel(),
    })
  }
  return { results, skipped }
}

/** start_encounter's includeParty: appends every living party member not already listed (compared by slug). */
export function expandCombatantsWithParty<T extends { name: string }>(
  combatants: T[],
  includeParty: boolean,
  campaign: Campaign | null,
): (T | { name: string; modifier: number; xp: number })[] {
  if (!includeParty || !campaign) return combatants
  const explicitSlugs = new Set(combatants.map(c => slugify(c.name)))
  const partyAdditions = resolvePartyCharacters(campaign.partyMembers)
    .resolved.filter(({ name, character }) => !character.isDead() && !explicitSlugs.has(slugify(name)))
    .map(({ name }) => ({ name, modifier: 0, xp: 0 }))
  return [...combatants, ...partyAdditions]
}

/** suggest_encounter_difficulty's partyLevels fallback. Throws if no party member has a level. */
export function resolvePartyLevels(campaign: Campaign): number[] {
  const levels = resolvePartyCharacters(campaign.partyMembers)
    .resolved.map(({ character }) => character.level)
    .filter((level): level is number => level !== undefined)
  if (levels.length === 0) {
    throw new Error("No partyMembers resolved to a saved character with a level set -- pass partyLevels explicitly.")
  }
  return levels
}
