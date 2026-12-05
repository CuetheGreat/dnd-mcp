/**
 * Encounter orchestration that sits between the MCP handlers (index.ts) and the storage-agnostic
 * Encounter class: resolving raw start_encounter input into Combatants (persisted character,
 * SRD monster, or ad-hoc), the "one active encounter" guard, the delete-character guard, and the
 * XP award at end_encounter. Lives here, not in index.ts, so it can be tested without an MCP
 * client. No MCP/transport imports.
 */

import type { Campaign } from "./campaign.js"
import { abilityModifier, tickConditionsList, type Character } from "./character.js"
import { exists, loadOrThrow, save, slugify } from "./characterStore.js"
import { rollD20 } from "./dice.js"
import { Encounter, type Combatant } from "./encounter.js"
import { findMonster } from "./srd.js"
import { findSpecies2024, parseSizeCategory } from "./srd2024.js"

/** One raw combatant as passed to start_encounter, before it's resolved to a persisted character, SRD monster, or ad-hoc entry. */
export interface CombatantInput {
  name: string
  modifier: number
  hp?: number
  maxHp?: number
  ac?: number
  xp?: number
  monster?: string
  team?: string
}

/**
 * Best-effort size category for a persisted-character combatant, sourced from their species' SIZE
 * trait -- a visual nicety, not a hard requirement, so any failure (no race set, an unmatched
 * species name, a missing SIZE trait, or a dual-choice species parseSizeCategory can't resolve)
 * falls back to undefined instead of aborting start_encounter for every combatant.
 */
export function resolvePersistedCharacterSizeCategory(race: string | undefined): string | undefined {
  if (!race) return undefined
  try {
    const species = findSpecies2024(race) as { traits: Array<{ name: string; desc: string }> }
    const sizeTrait = species.traits.find(t => t.name === "Size")
    return sizeTrait ? parseSizeCategory(sizeTrait.desc) : undefined
  } catch {
    return undefined
  }
}

/** Resolves one raw input to a Combatant: a persisted character's real stats win, then an SRD monster's, else the caller-supplied ad-hoc values. */
export function resolveCombatant(c: CombatantInput): Combatant {
  if (exists(c.name)) {
    const char = loadOrThrow(c.name)
    return {
      name: char.name,
      hp: char.hp,
      maxHp: char.maxHP,
      ac: char.effectiveAC(),
      initiative: rollD20({ modifier: char.abilityModifier("dex") }).total,
      isPersistedCharacter: true,
      xp: 0,
      team: c.team,
      conditions: char.conditions,
      sizeCategory: resolvePersistedCharacterSizeCategory(char.race),
      isDead: char.isDead(),
    }
  }
  if (c.monster) {
    const monster = findMonster(c.monster) as {
      name: string
      hit_points: number
      armor_class: Array<{ value: number }>
      xp: number
      dexterity: number
      size: string
    }
    return {
      name: c.name,
      hp: monster.hit_points,
      maxHp: monster.hit_points,
      ac: monster.armor_class[0].value,
      initiative: rollD20({ modifier: abilityModifier(monster.dexterity) }).total,
      isPersistedCharacter: false,
      xp: monster.xp,
      monsterName: monster.name,
      team: c.team,
      sizeCategory: monster.size,
    }
  }
  if (c.hp === undefined || c.maxHp === undefined || c.ac === undefined) {
    throw new Error(`Ad-hoc combatant "${c.name}" must have hp, maxHp, and ac defined (or a monster name).`)
  }
  return {
    name: c.name,
    hp: c.hp,
    maxHp: c.maxHp,
    ac: c.ac,
    initiative: rollD20({ modifier: c.modifier }).total,
    isPersistedCharacter: false,
    xp: c.xp ?? 0,
    team: c.team,
  }
}

/** Builds a new Encounter from raw inputs. Refuses to replace one that's still running -- that would silently drop its XP and campaign log entry. */
export function startEncounter(current: Encounter | null, inputs: CombatantInput[]): Encounter {
  if (current) {
    throw new Error("An encounter is already active. Call end_encounter (awards XP) or discard_encounter first.")
  }
  return new Encounter(inputs.map(resolveCombatant))
}

/** Throws if `name` is a persisted-character combatant in the active encounter -- deleting them would make next_turn/end_encounter fail on every later call. */
export function assertNotInEncounter(encounter: Encounter | null, name: string): void {
  // Compare slugs, not raw names: deleteCharacter resolves the file by slug, so "bob_smith" deletes "Bob Smith".
  const slug = slugify(name)
  const combatant = encounter?.combatants.find(c => c.isPersistedCharacter && slugify(c.name) === slug)
  if (combatant) {
    throw new Error(`"${combatant.name}" is in the active encounter. Call end_encounter or discard_encounter before deleting them.`)
  }
}

/**
 * Splits the encounter's earned XP evenly (rounded down) among surviving (not dead) persisted characters and
 * saves each. Loads every survivor before saving any: a failed load must not leave half the party
 * paid, since a retry would pay them twice. `load`/`persist` default to the real character store;
 * tests inject fakes.
 */
export function awardEncounterXP(
  encounter: Encounter,
  load: (name: string) => Character = loadOrThrow,
  persist: (character: Character) => void = save,
): { total: number; xpEach: number; survivors: string[] } {
  const total = encounter.totalXPEarned()
  // A hero at 0 hp who isn't dead (dying or stable) survived the fight and still earns a share.
  const survivors = encounter.combatants.filter(c => c.isPersistedCharacter && !c.isDead).map(c => load(c.name))
  const xpEach = survivors.length > 0 ? Math.floor(total / survivors.length) : 0
  for (const character of survivors) {
    character.xp += xpEach
    persist(character)
  }
  return { total, xpEach, survivors: survivors.map(c => c.name) }
}

/** The persisted-character combatant matching this character's name in the given encounter, or undefined if there isn't one. */
export function findPersistedCombatant(encounter: Encounter, character: Character): Combatant | undefined {
  const combatant = encounter.combatants.find(c => c.name === character.name)
  return combatant?.isPersistedCharacter ? combatant : undefined
}

/**
 * Copies a persisted character's live state (hp, max hp, effective AC, conditions) onto its
 * combatant in the active encounter, after any character_* tool saved it -- so a mid-fight heal,
 * level-up, or equipped shield shows up in the fight. Silently no-ops with no encounter, or when the
 * character isn't in it -- the common case, since most character_* calls happen outside combat.
 */
export function syncEncounterCombatant(encounter: Encounter | null, character: Character): void {
  const combatant = encounter && findPersistedCombatant(encounter, character)
  if (!encounter || !combatant) return
  combatant.maxHp = character.maxHP
  combatant.ac = character.effectiveAC()
  combatant.isDead = character.isDead()
  encounter.setHp(character.name, character.hp)
  encounter.setConditions(character.name, character.conditions)
}

/** Finds a combatant by name or throws. */
function combatantOrThrow(encounter: Encounter, name: string): Combatant {
  const combatant = encounter.combatants.find(c => c.name === name)
  if (!combatant) {
    throw new Error(`Combatant "${name}" not found.`)
  }
  return combatant
}

/**
 * encounter_apply_damage. For a persisted character, Character.takeDamage() is the source of truth
 * (it absorbs tempHP first): the character is saved, then the combatant is synced to it.
 */
export function applyEncounterDamage(
  encounter: Encounter,
  name: string,
  amount: number,
  options?: { critical?: boolean },
): Combatant {
  if (!combatantOrThrow(encounter, name).isPersistedCharacter) {
    return encounter.applyDamage(name, amount)
  }
  const character = loadOrThrow(name)
  character.takeDamage(amount, options)
  save(character)
  syncEncounterCombatant(encounter, character)
  return combatantOrThrow(encounter, name)
}

/**
 * encounter_heal. Same order as applyEncounterDamage: heal and save the character first (which
 * throws for a dead one), then sync the combatant -- so a refused heal changes nothing.
 */
export function healInEncounter(encounter: Encounter, name: string, amount: number): Combatant {
  if (!combatantOrThrow(encounter, name).isPersistedCharacter) {
    return encounter.heal(name, amount)
  }
  const character = loadOrThrow(name)
  character.heal(amount)
  save(character)
  syncEncounterCombatant(encounter, character)
  return combatantOrThrow(encounter, name)
}

/** next_turn: ticks the timed conditions of the combatant whose turn is ending (saving a persisted character), then advances. */
export function endTurn(encounter: Encounter): void {
  const ending = encounter.getCurrentTurn()
  if (ending.isPersistedCharacter) {
    const character = loadOrThrow(ending.name)
    character.tickConditions()
    save(character)
    encounter.setConditions(ending.name, character.conditions)
  } else if (ending.conditions) {
    encounter.setConditions(ending.name, tickConditionsList(ending.conditions))
  }
  encounter.nextTurn()
}

/** end_encounter: sets a baseline lastSeen on every campaign NPC that fell in the fight (matched by combatant name). Returns their names. */
export function markDefeatedNPCs(encounter: Encounter, campaign: Campaign): string[] {
  const defeated = encounter.combatants
    .filter(c => !c.isPersistedCharacter && c.hp <= 0 && campaign.npcs.some(npc => npc.name === c.name))
    .map(c => c.name)
  for (const name of defeated) {
    campaign.updateNPC(name, { lastSeen: "Defeated in the party's last encounter." })
  }
  return defeated
}

/**
 * end_encounter's baseline campaign log line. A tracked NPC is named by its own name rather than
 * its monsterName (e.g. "Grung the Butcher", not "Bandit Captain").
 */
export function endEncounterLogText(encounter: Encounter, total: number, defeatedNPCs: string[] = []): string {
  const names = (list: Combatant[]) => (list.length > 0 ? list.map(c => c.name).join(", ") : "none")
  const party = encounter.combatants.filter(c => c.isPersistedCharacter)
  const defeatedEnemies = encounter.combatants
    .filter(c => !c.isPersistedCharacter && c.hp <= 0)
    .map(c => (defeatedNPCs.includes(c.name) ? c.name : c.monsterName ?? c.name))
  return (
    `Encounter ended: ${total} XP earned. ` +
    `Survivors: ${names(party.filter(c => !c.isDead))}. ` +
    `Fallen: ${names(party.filter(c => c.isDead))}. ` +
    `Defeated: ${defeatedEnemies.length > 0 ? defeatedEnemies.join(", ") : "none"}.`
  )
}
