/**
 * Covers the encounter-tool handler logic added/changed in index.ts for multi-encounter support
 * (start_encounter's auto-naming and duplicate-name refusal, list_encounters, switch_encounter,
 * end_encounter/discard_encounter's optional name, and syncEncounterHp searching all tracked
 * encounters). index.ts itself can't be imported in tests (it calls server.connect(transport) at
 * module load and hangs on stdin, per CLAUDE.md), so this replicates each handler's logic directly
 * against the same encounterStore/Character/characterStore primitives they call -- the same
 * pattern campaignToolHandlers.test.ts established for the analogous multi-campaign work.
 *
 * encounterCampaignSync.test.ts and encounterCharacterSync.test.ts do NOT provide this coverage:
 * both mirror handler logic directly against Character/Campaign/Encounter primitives with no
 * reference to index.ts, the old currentEncounter variable, or this store at all, so they pass or
 * fail identically regardless of whether the index.ts rewiring this file covers is correct.
 */
import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Character } from "./character.js";
import { save, loadOrThrow, slugify } from "./characterStore.js";
import { Encounter, type Combatant } from "./encounter.js";
import {
  existsNamed,
  getNamed,
  setNamed,
  deleteNamed,
  list,
  getActiveName,
  setActive,
  hasActive,
  getActive,
  findEncounterWithCombatant,
} from "./encounterStore.js";

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
);
const createdCharacterNames: string[] = [];
const trackedEncounterNames: string[] = [];

afterEach(() => {
  for (const name of createdCharacterNames) {
    fs.rmSync(path.join(charactersDir, `${slugify(name)}.json`), { force: true });
  }
  createdCharacterNames.length = 0;
  for (const name of trackedEncounterNames) {
    if (existsNamed(name)) {
      deleteNamed(name);
    }
  }
  trackedEncounterNames.length = 0;
});

function makePersistedCharacter(name: string): Character {
  const character = new Character({
    name,
    abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    maxHP: 10,
    ac: 10,
  });
  save(character);
  createdCharacterNames.push(name);
  return character;
}

function asCombatant(character: Character, overrides: Partial<Combatant> = {}): Combatant {
  return {
    name: character.name,
    hp: character.hp,
    maxHp: character.maxHP,
    ac: character.ac,
    initiative: 10,
    isPersistedCharacter: true,
    xp: 0,
    ...overrides,
  };
}

function adHocCombatant(name: string): Combatant {
  return { name, hp: 7, maxHp: 7, ac: 12, initiative: 5, isPersistedCharacter: false, xp: 50 };
}

// Mirrors index.ts's start_encounter handler's naming logic (post multi-encounter support).
let autoNameCounter = 0;
function nextAutoEncounterName(): string {
  let name: string;
  do {
    autoNameCounter += 1;
    name = `Encounter ${autoNameCounter}`;
  } while (existsNamed(name));
  return name;
}
function startEncounter(combatants: Combatant[], name?: string): string {
  const resolvedName = name ?? nextAutoEncounterName();
  setNamed(resolvedName, new Encounter(combatants));
  trackedEncounterNames.push(resolvedName);
  return resolvedName;
}

// Mirrors index.ts's end_encounter/discard_encounter handlers' name resolution.
function resolveEncounterName(name?: string): string {
  const targetName = name ?? getActiveName();
  if (!targetName) {
    throw new Error("No encounter is currently active.");
  }
  return targetName;
}
function endEncounter(name?: string): string {
  const targetName = resolveEncounterName(name);
  getNamed(targetName); // mirrors end_encounter reading the encounter before deleting it
  deleteNamed(targetName);
  return targetName;
}
function discardEncounter(name?: string): string {
  const targetName = resolveEncounterName(name);
  deleteNamed(targetName);
  return targetName;
}

// Mirrors index.ts's list_encounters handler.
function listEncounters(): { name: string; round: number; combatantCount: number; active: boolean }[] {
  const activeName = getActiveName();
  return list().map(e => ({ ...e, active: e.name === activeName }));
}

// Mirrors index.ts's switch_encounter handler.
function switchEncounter(name: string): void {
  setActive(name);
}

// Mirrors index.ts's syncEncounterHp helper (post multi-encounter fix: searches all tracked
// encounters, not just the active one).
function syncEncounterHp(character: Character): void {
  for (const encounter of findEncounterWithCombatant(character.name)) {
    const combatant = encounter.combatants.find(c => c.name === character.name);
    if (!combatant || !combatant.isPersistedCharacter) continue;
    encounter.setHp(character.name, character.hp);
  }
}

// Mirrors index.ts's character_take_damage handler.
function characterTakeDamage(name: string, amount: number): Character {
  const character = loadOrThrow(name);
  character.takeDamage(amount);
  save(character);
  syncEncounterHp(character);
  return character;
}

// Mirrors index.ts's findCombatantAnywhere helper (used by character_attack's targetName
// resolution and check_damage_type, post-fix: searches every tracked encounter, preferring the
// active one, instead of only the active encounter).
function findCombatantAnywhere(name: string): Combatant | null {
  if (hasActive()) {
    const active = getActive().combatants.find(c => c.name === name);
    if (active) return active;
  }
  for (const encounter of findEncounterWithCombatant(name)) {
    const combatant = encounter.combatants.find(c => c.name === name);
    if (combatant) return combatant;
  }
  return null;
}

// Mirrors index.ts's encounter_apply_damage handler (post-fix: also calls syncEncounterHp so a
// persisted character's cached hp stays correct in every OTHER tracked encounter it belongs to,
// not just the encounter the damage was applied through).
function encounterApplyDamage(encounterName: string, name: string, amount: number): Combatant {
  const encounter = getNamed(encounterName);
  const combatant = encounter.combatants.find(c => c.name === name);
  if (!combatant) throw new Error(`Combatant "${name}" not found.`);
  if (combatant.isPersistedCharacter) {
    const character = loadOrThrow(name);
    character.takeDamage(amount);
    save(character);
    const updated = encounter.setHp(name, character.hp);
    syncEncounterHp(character);
    return updated;
  }
  return encounter.applyDamage(name, amount);
}

// Mirrors index.ts's encounter_heal handler (post-fix: same cross-encounter sync as above).
function encounterHeal(encounterName: string, name: string, amount: number): Combatant {
  const encounter = getNamed(encounterName);
  const updated = encounter.heal(name, amount);
  if (updated.isPersistedCharacter) {
    const character = loadOrThrow(name);
    character.heal(amount);
    save(character);
    syncEncounterHp(character);
  }
  return updated;
}

describe("start_encounter naming", () => {
  test("auto-generates 'Encounter N' when no name is given, and makes it active", () => {
    const name = startEncounter([adHocCombatant("Goblin")]);

    assert.match(name, /^Encounter \d+$/);
    assert.equal(getActiveName(), name);
  });

  test("uses the explicit name when given", () => {
    startEncounter([adHocCombatant("Goblin")], "Ambush");

    assert.equal(getActiveName(), "Ambush");
  });

  test("throws when the name is already tracked, without disturbing the original", () => {
    startEncounter([adHocCombatant("Goblin")], "Ambush");

    assert.throws(() => startEncounter([adHocCombatant("Orc")], "Ambush"), /already exists/);
    assert.equal(getNamed("Ambush").combatants[0].name, "Goblin");
  });

  test("starting a second, differently-named encounter while a first is tracked keeps both, second active", () => {
    startEncounter([adHocCombatant("Goblin")], "First Fight");
    startEncounter([adHocCombatant("Orc")], "Second Fight");

    assert.equal(existsNamed("First Fight"), true);
    assert.equal(getActiveName(), "Second Fight");
  });
});

describe("switch_encounter", () => {
  test("switching leaves the previously-active encounter's state untouched", () => {
    startEncounter([adHocCombatant("Goblin")], "First Fight");
    startEncounter([adHocCombatant("Orc")], "Second Fight");
    getNamed("Second Fight").nextTurn();

    switchEncounter("First Fight");

    assert.equal(getActiveName(), "First Fight");
    assert.equal(getNamed("First Fight").round, 1);
    assert.equal(getNamed("Second Fight").round, 2);
  });

  test("throws for an untracked name and leaves the active pointer unchanged", () => {
    startEncounter([adHocCombatant("Goblin")], "First Fight");

    assert.throws(() => switchEncounter("Nonexistent"), /No encounter named/);
    assert.equal(getActiveName(), "First Fight");
  });
});

describe("list_encounters", () => {
  test("lists every tracked encounter, correctly marking the active one", () => {
    startEncounter([adHocCombatant("Goblin")], "Not Active");
    startEncounter([adHocCombatant("Orc")], "Is Active");

    const encounters = listEncounters();

    assert.equal(encounters.find(e => e.name === "Is Active")?.active, true);
    assert.equal(encounters.find(e => e.name === "Not Active")?.active, false);
  });

  test("returns an empty list when nothing is tracked", () => {
    assert.deepEqual(listEncounters(), []);
  });
});

describe("end_encounter / discard_encounter name resolution", () => {
  test("with an explicit name for a non-active tracked encounter, that one is concluded, active one keeps running", () => {
    startEncounter([adHocCombatant("Goblin")], "Stays Active");
    startEncounter([adHocCombatant("Orc")], "Gets Ended");
    switchEncounter("Stays Active");

    endEncounter("Gets Ended");

    assert.equal(existsNamed("Gets Ended"), false);
    assert.equal(getActiveName(), "Stays Active");
  });

  test("with no name, operates on the active encounter", () => {
    startEncounter([adHocCombatant("Goblin")], "Only Fight");

    endEncounter();

    assert.equal(existsNamed("Only Fight"), false);
  });

  test("with no name and nothing active, throws the 'no active encounter' message, not a null-name store error", () => {
    assert.throws(() => endEncounter(), /No encounter is currently active\./);
    assert.throws(() => discardEncounter(), /No encounter is currently active\./);
  });

  test("discard_encounter with an explicit name discards that one without resolving XP", () => {
    startEncounter([adHocCombatant("Goblin")], "Mistake");

    discardEncounter("Mistake");

    assert.equal(existsNamed("Mistake"), false);
  });
});

describe("syncEncounterHp across multiple tracked encounters (split-party scenario)", () => {
  test("damaging a character in the INACTIVE encounter still updates that encounter's cached hp, while a different encounter is active", () => {
    const percy = makePersistedCharacter("Percy");
    startEncounter([asCombatant(percy)], "Percy's Fight");
    const vex = makePersistedCharacter("Vex");
    startEncounter([asCombatant(vex)], "Vex's Fight"); // now active

    assert.equal(getActiveName(), "Vex's Fight");

    characterTakeDamage("Percy", 4);

    assert.equal(loadOrThrow("Percy").hp, 6);
    assert.equal(getNamed("Percy's Fight").combatants[0].hp, 6);
    // The active encounter's own combatant (Vex) is untouched.
    assert.equal(getNamed("Vex's Fight").combatants[0].hp, 10);
  });

  test("is a silent no-op when the character isn't a combatant in any tracked encounter", () => {
    const bystander = makePersistedCharacter("Bystander");
    startEncounter([adHocCombatant("Goblin")], "Unrelated Fight");

    characterTakeDamage("Bystander", 3);

    assert.equal(loadOrThrow("Bystander").hp, 7);
    assert.equal(getNamed("Unrelated Fight").combatants[0].hp, 7); // Goblin untouched
  });
});

describe("findCombatantAnywhere (character_attack targetName / check_damage_type resolution)", () => {
  test("finds a combatant in the INACTIVE encounter while a different encounter is active", () => {
    startEncounter([adHocCombatant("Goblin")], "Percy's Fight");
    startEncounter([adHocCombatant("Wolf")], "Vex's Fight"); // now active

    assert.equal(getActiveName(), "Vex's Fight");
    const found = findCombatantAnywhere("Goblin");

    assert.ok(found);
    assert.equal(found?.name, "Goblin");
  });

  test("prefers the active encounter's combatant when the same name exists in more than one tracked encounter", () => {
    startEncounter([adHocCombatant("Goblin")], "First Fight");
    startEncounter([adHocCombatant("Goblin")], "Second Fight"); // now active, second Goblin instance

    const found = findCombatantAnywhere("Goblin");

    assert.ok(found);
    assert.equal(getActive().combatants[0], found);
  });

  test("returns null when no tracked encounter has a matching combatant", () => {
    startEncounter([adHocCombatant("Goblin")], "Only Fight");

    assert.equal(findCombatantAnywhere("Nobody"), null);
  });

  test("returns null when nothing is tracked at all", () => {
    assert.equal(findCombatantAnywhere("Anybody"), null);
  });
});

describe("encounter_apply_damage / encounter_heal sync to OTHER tracked encounters (split-party scenario)", () => {
  test("applying damage to a persisted character through one encounter updates that character's cached hp in a different tracked encounter too", () => {
    const percy = makePersistedCharacter("Percy");
    startEncounter([asCombatant(percy)], "Percy's Fight A");
    startEncounter([asCombatant(percy)], "Percy's Fight B"); // now active; same character tracked in both

    encounterApplyDamage("Percy's Fight B", "Percy", 4);

    assert.equal(loadOrThrow("Percy").hp, 6);
    assert.equal(getNamed("Percy's Fight B").combatants[0].hp, 6);
    assert.equal(getNamed("Percy's Fight A").combatants[0].hp, 6);
  });

  test("healing a persisted character through one encounter updates that character's cached hp in a different tracked encounter too", () => {
    const percy = makePersistedCharacter("Percy");
    percy.takeDamage(6);
    save(percy);
    startEncounter([asCombatant(loadOrThrow("Percy"))], "Percy's Fight A");
    startEncounter([asCombatant(loadOrThrow("Percy"))], "Percy's Fight B"); // now active

    encounterHeal("Percy's Fight B", "Percy", 3);

    assert.equal(loadOrThrow("Percy").hp, 7);
    assert.equal(getNamed("Percy's Fight B").combatants[0].hp, 7);
    assert.equal(getNamed("Percy's Fight A").combatants[0].hp, 7);
  });
});

describe("encounterStore 'not found' errors list currently tracked encounter names", () => {
  test("setActive's error names the tracked encounters", () => {
    startEncounter([adHocCombatant("Goblin")], "Real Fight");

    assert.throws(() => setActive("Nonexistent"), /No encounter named "Nonexistent" found\. Tracked encounters: "Real Fight"\./);
  });

  test("getNamed's error reports '(none)' when nothing is tracked", () => {
    assert.throws(() => getNamed("Nonexistent"), /Tracked encounters: \(none\)\./);
  });
});
