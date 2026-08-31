/**
 * Covers the version-surfacing behavior added to index.ts's start_encounter/get_encounter/
 * next_turn/encounter_apply_damage/encounter_heal handlers: each of the 4 rich-JSON tools adds a
 * `version` field read from the live Encounter, and get_encounter picks it up automatically via
 * its existing `...currentEncounter` spread. index.ts itself can't be imported in tests (it calls
 * server.connect(transport) at module load and hangs on stdin, per CLAUDE.md), so this mirrors the
 * handlers' response-construction logic directly against the same Character/characterStore/
 * Encounter primitives they call -- same pattern as encounterCharacterSync.test.ts.
 */
import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Character, tickConditionsList } from "./character.js";
import { save, loadOrThrow, slugify } from "./characterStore.js";
import { Encounter, type Combatant } from "./encounter.js";

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
);

const createdNames: string[] = [];

afterEach(() => {
  for (const name of createdNames) {
    fs.rmSync(path.join(charactersDir, `${slugify(name)}.json`), { force: true });
  }
  createdNames.length = 0;
});

function makePersistedCharacter(name: string): Character {
  const character = new Character({
    name,
    abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    maxHP: 10,
    ac: 10,
  });
  save(character);
  createdNames.push(name);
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

function makeAdHocCombatant(overrides: Partial<Combatant> = {}): Combatant {
  return {
    name: "Goblin",
    hp: 7,
    maxHp: 7,
    ac: 12,
    initiative: 5,
    isPersistedCharacter: false,
    xp: 50,
    ...overrides,
  };
}

// Mirrors index.ts's start_encounter handler's response shape.
function startEncounterResponse(combatants: Combatant[]) {
  const encounter = new Encounter(combatants);
  return {
    encounter,
    response: {
      round: encounter.round,
      combatants: encounter.combatants,
      currentTurn: encounter.getCurrentTurn(),
      version: encounter.version,
    },
  };
}

// Mirrors index.ts's get_encounter handler's response shape.
function getEncounterResponse(encounter: Encounter) {
  return { ...encounter, combatOver: encounter.isCombatOver() };
}

// Mirrors index.ts's next_turn handler (post-fix: the ad-hoc branch routes through
// encounter.setConditions() rather than a direct field assignment).
function nextTurnResponse(encounter: Encounter) {
  const endingCombatant = encounter.getCurrentTurn();
  if (endingCombatant.isPersistedCharacter) {
    const character = loadOrThrow(endingCombatant.name);
    character.tickConditions();
    save(character);
    encounter.setConditions(endingCombatant.name, character.conditions);
  } else if (endingCombatant.conditions) {
    encounter.setConditions(endingCombatant.name, tickConditionsList(endingCombatant.conditions));
  }
  encounter.nextTurn();
  return {
    round: encounter.round,
    turnIndex: encounter.turnIndex,
    currentTurn: encounter.getCurrentTurn(),
    combatOver: encounter.isCombatOver(),
    version: encounter.version,
  };
}

// Mirrors index.ts's encounter_apply_damage handler.
function encounterApplyDamageResponse(encounter: Encounter, name: string, amount: number) {
  const combatant = encounter.combatants.find(c => c.name === name)!;
  let updatedCombatant;
  if (combatant.isPersistedCharacter) {
    const character = loadOrThrow(name);
    character.takeDamage(amount);
    save(character);
    updatedCombatant = encounter.setHp(name, character.hp);
    encounter.setConditions(name, character.conditions);
  } else {
    updatedCombatant = encounter.applyDamage(name, amount);
  }
  return { ...updatedCombatant, combatOver: encounter.isCombatOver(), version: encounter.version };
}

// Mirrors index.ts's encounter_heal handler.
function encounterHealResponse(encounter: Encounter, name: string, amount: number) {
  const updatedCombatant = encounter.heal(name, amount);
  if (updatedCombatant.isPersistedCharacter) {
    const character = loadOrThrow(name);
    character.heal(amount);
    save(character);
    encounter.setConditions(name, character.conditions);
  }
  return { ...updatedCombatant, combatOver: encounter.isCombatOver(), version: encounter.version };
}

// Mirrors index.ts's encounter_add_condition/encounter_remove_condition response shape.
function encounterAddConditionResponse(encounter: Encounter, combatantName: string, condition: string) {
  const combatant = encounter.addCondition(combatantName, condition);
  return { combatantName, conditions: combatant.conditions };
}

describe("version surfacing in tool responses", () => {
  test("start_encounter's response includes version: 0 for a freshly constructed encounter", () => {
    const { response } = startEncounterResponse([makeAdHocCombatant({ name: "A" })]);
    assert.equal(response.version, 0);
  });

  test("next_turn's response version is 1 higher after ending an ad-hoc combatant with no conditions set", () => {
    const encounter = new Encounter([
      makeAdHocCombatant({ name: "A" }),
      makeAdHocCombatant({ name: "B" }),
    ]);
    const before = encounter.version;
    const response = nextTurnResponse(encounter);
    assert.equal(response.version, before + 1);
  });

  test("next_turn's response version is 2 higher after ending a persisted-character combatant's turn, regardless of whether they had conditions", () => {
    const character = makePersistedCharacter("Fjord");
    const encounter = new Encounter([
      asCombatant(character),
      makeAdHocCombatant({ name: "Goblin" }),
    ]);
    const before = encounter.version;
    const response = nextTurnResponse(encounter);
    assert.equal(response.version, before + 2);
  });

  test("next_turn's response version is 2 higher after ending an ad-hoc combatant that does have conditions set", () => {
    const encounter = new Encounter([
      makeAdHocCombatant({ name: "A", conditions: [{ name: "Poisoned" }] }),
      makeAdHocCombatant({ name: "B" }),
    ]);
    const before = encounter.version;
    const response = nextTurnResponse(encounter);
    assert.equal(response.version, before + 2);
  });

  test("encounter_apply_damage against a persisted-character combatant raises version by 2, not 1", () => {
    const character = makePersistedCharacter("Jester");
    const encounter = new Encounter([asCombatant(character)]);
    const before = encounter.version;
    const response = encounterApplyDamageResponse(encounter, "Jester", 3);
    assert.equal(response.version, before + 2);
  });

  test("encounter_apply_damage against an ad-hoc combatant raises version by 1", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin" })]);
    const before = encounter.version;
    const response = encounterApplyDamageResponse(encounter, "Goblin", 3);
    assert.equal(response.version, before + 1);
  });

  test("encounter_heal against a persisted-character combatant raises version by 2, not 1", () => {
    const character = makePersistedCharacter("Fjord");
    character.takeDamage(5);
    save(character);
    const encounter = new Encounter([asCombatant(character, { hp: character.hp })]);
    const before = encounter.version;
    const response = encounterHealResponse(encounter, "Fjord", 2);
    assert.equal(response.version, before + 2);
  });

  test("encounter_heal against an ad-hoc combatant raises version by 1", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin", hp: 3 })]);
    const before = encounter.version;
    const response = encounterHealResponse(encounter, "Goblin", 2);
    assert.equal(response.version, before + 1);
  });

  test("get_encounter's response includes the current version with no dedicated code path", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin" })]);
    encounter.applyDamage("Goblin", 1);
    encounter.applyDamage("Goblin", 1);

    const response = getEncounterResponse(encounter);

    assert.equal(response.version, 2);
  });

  test("encounter_add_condition's response shape is unchanged -- no version field, per the scope boundary", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin" })]);
    const response = encounterAddConditionResponse(encounter, "Goblin", "Poisoned");
    assert.deepEqual(Object.keys(response).sort(), ["combatantName", "conditions"]);
  });
});
