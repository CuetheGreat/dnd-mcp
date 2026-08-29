import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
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

function makeCombatant(name: string, overrides: Partial<Combatant> = {}): Combatant {
  return {
    name,
    ac: 12,
    hp: 10,
    maxHp: 10,
    initiative: 10,
    isPersistedCharacter: false,
    xp: 0,
    ...overrides,
  };
}

function makeEncounter(...names: string[]): Encounter {
  return new Encounter(names.map(n => makeCombatant(n)));
}

// encounterStore is a module-level singleton (no per-test isolation primitive exists for it,
// unlike campaignStore's per-name files) -- clear all tracked encounters between tests by
// deleting whatever the previous test left behind.
beforeEach(() => {
  for (const { name } of list()) {
    deleteNamed(name);
  }
});

describe("setNamed / getNamed / existsNamed", () => {
  test("tracks two differently-named encounters independently, second one active", () => {
    setNamed("First", makeEncounter("Goblin"));
    setNamed("Second", makeEncounter("Orc"));

    assert.equal(existsNamed("First"), true);
    assert.equal(getNamed("First").combatants[0].name, "Goblin");
    assert.equal(getActiveName(), "Second");
  });

  test("throws when setting a name that's already tracked, without replacing it", () => {
    setNamed("Taken", makeEncounter("Goblin"));

    assert.throws(() => setNamed("Taken", makeEncounter("Orc")), /already exists/);
    assert.equal(getNamed("Taken").combatants[0].name, "Goblin");
  });

  test("getNamed throws for an untracked name", () => {
    assert.throws(() => getNamed("Nobody"), /No encounter named/);
  });
});

describe("getActive / hasActive", () => {
  test("reflects whichever encounter was most recently set active, independent of insertion order", () => {
    setNamed("First", makeEncounter("Goblin"));
    setNamed("Second", makeEncounter("Orc"));
    setActive("First");

    assert.equal(hasActive(), true);
    assert.equal(getActive().combatants[0].name, "Goblin");
  });

  test("getActive throws when nothing has ever been set active", () => {
    assert.equal(hasActive(), false);
    assert.throws(() => getActive(), /No encounter is currently active/);
  });

  test("setActive throws for an untracked name", () => {
    assert.throws(() => setActive("Nobody"), /No encounter named/);
  });
});

describe("deleteNamed", () => {
  test("deleting the active encounter clears the active pointer", () => {
    setNamed("Doomed", makeEncounter("Goblin"));

    deleteNamed("Doomed");

    assert.equal(hasActive(), false);
    assert.equal(existsNamed("Doomed"), false);
  });

  test("deleting a non-active encounter leaves the active pointer untouched", () => {
    setNamed("Stays Active", makeEncounter("Goblin"));
    setNamed("Gets Deleted", makeEncounter("Orc"));
    setActive("Stays Active");

    deleteNamed("Gets Deleted");

    assert.equal(getActiveName(), "Stays Active");
  });

  test("throws for an untracked name", () => {
    assert.throws(() => deleteNamed("Nobody"), /No encounter named/);
  });
});

describe("list", () => {
  test("reflects every tracked encounter's round and combatant count, including non-active ones", () => {
    setNamed("Active One", makeEncounter("Goblin", "Orc"));
    setNamed("Other One", makeEncounter("Wolf"));

    const entries = list();

    assert.equal(entries.find(e => e.name === "Active One")?.combatantCount, 2);
    assert.equal(entries.find(e => e.name === "Other One")?.combatantCount, 1);
  });

  test("updates after combat state changes on one of the tracked encounters", () => {
    setNamed("A", makeEncounter("Goblin"));
    getNamed("A").nextTurn();

    const entry = list().find(e => e.name === "A");
    assert.equal(entry?.round, 2);
  });

  test("returns an empty list when nothing is tracked", () => {
    assert.deepEqual(list(), []);
  });
});

describe("findEncounterWithCombatant", () => {
  test("finds a matching combatant in a non-active tracked encounter", () => {
    setNamed("Inactive", makeEncounter("Percy"));
    setNamed("Active", makeEncounter("Vex"));

    const matches = findEncounterWithCombatant("Percy");

    assert.equal(matches.length, 1);
    assert.equal(matches[0].combatants[0].name, "Percy");
  });

  test("returns an empty array when no tracked encounter has a matching combatant", () => {
    setNamed("A", makeEncounter("Goblin"));

    assert.deepEqual(findEncounterWithCombatant("Nobody"), []);
  });

  test("returns every match when the same combatant name appears in more than one tracked encounter", () => {
    setNamed("A", makeEncounter("Percy"));
    setNamed("B", makeEncounter("Percy"));

    const matches = findEncounterWithCombatant("Percy");

    assert.equal(matches.length, 2);
  });
});
