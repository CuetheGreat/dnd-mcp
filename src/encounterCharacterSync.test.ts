/**
 * Covers the sync behavior index.ts's encounter_apply_damage/encounter_heal/next_turn handlers
 * implement: when a combatant is a persisted character, damage/healing/condition-ticking applied
 * inside an Encounter must also be applied to the real Character and saved; an ad-hoc combatant's
 * own state changes independently, with no characterStore write at all. Uses the real handler
 * logic from encounterService.ts.
 */
import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Character, tickConditionsList } from "./character.js";
import { save, loadOrThrow, slugify } from "./characterStore.js";
import { Encounter, type Combatant } from "./encounter.js";
import {
  applyEncounterDamage as applyDamage,
  endTurn as endTurnAndTick,
  healInEncounter as heal,
  syncEncounterCombatant,
} from "./encounterService.js";

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
);

// Only the character files this test file itself creates get deleted -- a blanket
// rmSync(charactersDir) would also wipe real, unrelated saved characters that happen to be
// sitting in data/characters/ (e.g. a character from an actual playthrough) when the suite runs.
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

// Mirrors index.ts's character_take_damage handler (post-fix, with the
// syncEncounterHpAndConditions call).
function characterTakeDamage(encounter: Encounter | null, name: string, amount: number) {
  const character = loadOrThrow(name);
  character.takeDamage(amount);
  save(character);
  syncEncounterCombatant(encounter, character);
  return character;
}

// Mirrors index.ts's character_heal handler (post-fix, with the
// syncEncounterHpAndConditions call).
function characterHeal(encounter: Encounter | null, name: string, amount: number) {
  const character = loadOrThrow(name);
  character.heal(amount);
  save(character);
  syncEncounterCombatant(encounter, character);
  return character;
}

// Mirrors index.ts's character_death_save handler.
function characterDeathSave(encounter: Encounter | null, name: string) {
  const character = loadOrThrow(name);
  const result = character.rollDeathSave();
  save(character);
  syncEncounterCombatant(encounter, character);
  return { character, result };
}

// Mirrors index.ts's character_long_rest handler.
function characterLongRest(encounter: Encounter | null, name: string) {
  const character = loadOrThrow(name);
  character.longRest();
  save(character);
  syncEncounterCombatant(encounter, character);
  return character;
}

// Mirrors index.ts's character_add_condition handler.
function characterAddCondition(
  encounter: Encounter | null,
  name: string,
  condition: string,
  options?: { level?: number; roundsRemaining?: number },
) {
  const character = loadOrThrow(name);
  character.addCondition(condition, options);
  save(character);
  syncEncounterCombatant(encounter, character);
  return character;
}

// Mirrors index.ts's character_remove_condition handler.
function characterRemoveCondition(
  encounter: Encounter | null,
  name: string,
  condition: string,
  options?: { levels?: number },
) {
  const character = loadOrThrow(name);
  character.removeCondition(condition, options);
  save(character);
  syncEncounterCombatant(encounter, character);
  return character;
}

// Mirrors index.ts's character_tick_conditions handler.
function characterTickConditions(encounter: Encounter | null, name: string) {
  const character = loadOrThrow(name);
  character.tickConditions();
  save(character);
  syncEncounterCombatant(encounter, character);
  return character;
}

describe("encounter damage/heal syncing to a persisted character", () => {
  test("damage during an encounter updates the character's real, saved hp", () => {
    const character = makePersistedCharacter("Nott");
    const encounter = new Encounter([asCombatant(character)]);

    applyDamage(encounter, "Nott", 7);

    assert.equal(loadOrThrow("Nott").hp, 3);
    assert.equal(encounter.combatants[0].hp, 3);
  });

  test("healing during an encounter updates the character's real, saved hp", () => {
    const character = makePersistedCharacter("Nott");
    character.takeDamage(8);
    save(character);
    const encounter = new Encounter([asCombatant(character, { hp: character.hp })]);

    heal(encounter, "Nott", 3);

    assert.equal(loadOrThrow("Nott").hp, 5);
  });

  test("healing a downed character mid-encounter revives them and clears death saves", () => {
    const character = makePersistedCharacter("Pike");
    character.takeDamage(10);
    character.deathSaveFailures = 2;
    save(character);
    const encounter = new Encounter([
      asCombatant(character, { hp: 0 }),
    ]);

    heal(encounter, "Pike", 5);

    const reloaded = loadOrThrow("Pike");
    assert.equal(reloaded.hp, 5);
    assert.equal(reloaded.deathSaveFailures, 0);
    assert.equal(reloaded.isUnconscious(), false);
  });

  test("does not touch characterStore for a non-persisted (ad-hoc) combatant", () => {
    const encounter = new Encounter([
      {
        name: "Goblin",
        hp: 7,
        maxHp: 7,
        ac: 12,
        initiative: 5,
        isPersistedCharacter: false,
        xp: 50,
      },
    ]);

    applyDamage(encounter, "Goblin", 3);

    assert.equal(encounter.combatants[0].hp, 4);
    assert.throws(() => loadOrThrow("Goblin"));
  });
});

describe("character_take_damage/character_heal syncing to an active encounter", () => {
  test("character_take_damage updates the active encounter's cached combatant hp", () => {
    const character = makePersistedCharacter("Nott");
    const encounter = new Encounter([asCombatant(character)]);

    characterTakeDamage(encounter, "Nott", 7);

    assert.equal(loadOrThrow("Nott").hp, 3);
    assert.equal(encounter.combatants[0].hp, 3);
  });

  test("character_heal updates the active encounter's cached combatant hp", () => {
    const character = makePersistedCharacter("Nott");
    character.takeDamage(8);
    save(character);
    const encounter = new Encounter([asCombatant(character, { hp: character.hp })]);

    characterHeal(encounter, "Nott", 3);

    assert.equal(loadOrThrow("Nott").hp, 5);
    assert.equal(encounter.combatants[0].hp, 5);
  });

  test("is a silent no-op on the encounter when the character isn't a combatant in it", () => {
    makePersistedCharacter("Nott");
    const encounter = new Encounter([
      { name: "Goblin", hp: 7, maxHp: 7, ac: 12, initiative: 5, isPersistedCharacter: false, xp: 50 },
    ]);

    characterTakeDamage(encounter, "Nott", 4);

    assert.equal(loadOrThrow("Nott").hp, 6);
    assert.equal(encounter.combatants[0].hp, 7); // Goblin untouched
  });

  test("still updates the character normally with no active encounter", () => {
    makePersistedCharacter("Nott");

    characterTakeDamage(null, "Nott", 4);

    assert.equal(loadOrThrow("Nott").hp, 6);
  });
});

describe("condition-mutating tools syncing to an active encounter", () => {
  test("character_add_condition updates the active encounter's cached combatant conditions", () => {
    const character = makePersistedCharacter("Nott");
    const encounter = new Encounter([asCombatant(character)]);

    characterAddCondition(encounter, "Nott", "Poisoned");

    assert.deepEqual(encounter.combatants[0].conditions, [{ name: "Poisoned" }]);
  });

  test("character_remove_condition updates the active encounter's cached combatant conditions", () => {
    const character = makePersistedCharacter("Nott");
    character.addCondition("Poisoned");
    save(character);
    const encounter = new Encounter([asCombatant(character, { conditions: character.conditions })]);

    characterRemoveCondition(encounter, "Nott", "Poisoned");

    assert.deepEqual(encounter.combatants[0].conditions, []);
  });

  test("dropping a combatant to 0 hp via character_take_damage mid-round adds Unconscious to the snapshot immediately", () => {
    const character = makePersistedCharacter("Nott");
    const encounter = new Encounter([asCombatant(character)]);

    characterTakeDamage(encounter, "Nott", 10);

    assert.deepEqual(encounter.combatants[0].conditions, [{ name: "Unconscious" }]);
    assert.equal(encounter.combatants[0].hp, 0);
  });

  test("dropping a combatant to 0 hp via encounter_apply_damage's persisted branch adds Unconscious to the snapshot immediately", () => {
    const character = makePersistedCharacter("Nott");
    const encounter = new Encounter([asCombatant(character)]);

    applyDamage(encounter, "Nott", 10);

    assert.deepEqual(encounter.combatants[0].conditions, [{ name: "Unconscious" }]);
  });

  test("healing a downed combatant via character_heal clears Unconscious on the snapshot immediately", () => {
    const character = makePersistedCharacter("Nott");
    character.takeDamage(10);
    save(character);
    const encounter = new Encounter([asCombatant(character, { hp: 0, conditions: character.conditions })]);

    characterHeal(encounter, "Nott", 3);

    assert.deepEqual(encounter.combatants[0].conditions, []);
  });

  test("healing a downed combatant via encounter_heal's persisted branch clears Unconscious on the snapshot immediately", () => {
    const character = makePersistedCharacter("Nott");
    character.takeDamage(10);
    save(character);
    const encounter = new Encounter([asCombatant(character, { hp: 0, conditions: character.conditions })]);

    heal(encounter, "Nott", 3);

    assert.deepEqual(encounter.combatants[0].conditions, []);
  });

  test("a critical death save via character_death_save clears Unconscious on the snapshot immediately", () => {
    // Nat 20 is random -- loop until one lands, same convention character.test.ts uses elsewhere.
    for (let i = 0; i < 500; i++) {
      const character = makePersistedCharacter(`Nott${i}`);
      character.takeDamage(10);
      save(character);
      const encounter = new Encounter([asCombatant(character, { hp: 0, conditions: character.conditions })]);

      const { result } = characterDeathSave(encounter, `Nott${i}`);

      if (result.roll.isCriticalHit) {
        assert.deepEqual(encounter.combatants[0].conditions, []);
        assert.equal(encounter.combatants[0].hp, 1);
        return;
      }
    }
    assert.fail("expected at least one natural 20 in 500 death saves");
  });

  test("character_long_rest reduces Exhaustion on the snapshot immediately -- the same longRest() call party_long_rest loops per member", () => {
    const character = makePersistedCharacter("Nott");
    character.addCondition("Exhaustion", { level: 2 });
    save(character);
    const encounter = new Encounter([asCombatant(character, { conditions: character.conditions })]);

    characterLongRest(encounter, "Nott");

    assert.deepEqual(encounter.combatants[0].conditions, [{ name: "Exhaustion", level: 1 }]);
  });

  test("character_tick_conditions expiring a timed condition updates the snapshot immediately", () => {
    const character = makePersistedCharacter("Nott");
    character.addCondition("Poisoned", { roundsRemaining: 1 });
    save(character);
    const encounter = new Encounter([asCombatant(character, { conditions: character.conditions })]);

    characterTickConditions(encounter, "Nott");

    assert.deepEqual(encounter.combatants[0].conditions, []);
  });

  test("is a silent no-op on the encounter when the character isn't a combatant in it", () => {
    makePersistedCharacter("Nott");
    const encounter = new Encounter([
      { name: "Goblin", hp: 7, maxHp: 7, ac: 12, initiative: 5, isPersistedCharacter: false, xp: 50 },
    ]);

    characterAddCondition(encounter, "Nott", "Poisoned");

    assert.equal(loadOrThrow("Nott").hasCondition("Poisoned"), true);
    assert.deepEqual(encounter.combatants[0].conditions, undefined); // Goblin untouched
  });

  test("still updates the character normally with no active encounter", () => {
    makePersistedCharacter("Nott");

    characterAddCondition(null, "Nott", "Poisoned");

    assert.equal(loadOrThrow("Nott").hasCondition("Poisoned"), true);
  });

  test("does not touch an ad-hoc combatant's own conditions -- encounter_add_condition/encounter_remove_condition remain the only way to set them", () => {
    const encounter = new Encounter([
      { name: "Goblin", hp: 7, maxHp: 7, ac: 12, initiative: 5, isPersistedCharacter: false, xp: 50 },
    ]);

    encounter.addCondition("Goblin", "Poisoned");

    assert.deepEqual(encounter.combatants[0].conditions, [{ name: "Poisoned" }]);
    assert.throws(() => loadOrThrow("Goblin"));
  });
});

describe("next_turn's condition-ticking sync", () => {
  test("ticks an ad-hoc combatant's own conditions when their turn ends", () => {
    const encounter = new Encounter([
      { name: "Goblin", hp: 7, maxHp: 7, ac: 12, initiative: 20, isPersistedCharacter: false, xp: 50 },
      { name: "Rando", hp: 5, maxHp: 5, ac: 10, initiative: 5, isPersistedCharacter: false, xp: 0 },
    ]);
    encounter.addCondition("Goblin", "Poisoned", { roundsRemaining: 1 });

    endTurnAndTick(encounter);

    assert.deepEqual(encounter.combatants.find(c => c.name === "Goblin")!.conditions, []);
  });

  test("still ticks a persisted character's conditions via Character.tickConditions, saved to disk", () => {
    const character = makePersistedCharacter("Nott");
    character.addCondition("Poisoned", { roundsRemaining: 1 });
    save(character);
    const encounter = new Encounter([
      asCombatant(character, { initiative: 20 }),
      { name: "Rando", hp: 5, maxHp: 5, ac: 10, initiative: 5, isPersistedCharacter: false, xp: 0 },
    ]);

    endTurnAndTick(encounter);

    assert.equal(loadOrThrow("Nott").hasCondition("Poisoned"), false);
    assert.deepEqual(encounter.combatants.find(c => c.name === "Nott")!.conditions, []);
  });

  test("clears a persisted character's expired rounds-based temp HP from the combatant too", () => {
    const character = makePersistedCharacter("Tempra Vell");
    character.addTempHP(5, { expiresIn: { rounds: 1 } });
    save(character);
    const encounter = new Encounter([
      asCombatant(character, { initiative: 20, tempHp: 5 }),
      { name: "Rando", hp: 5, maxHp: 5, ac: 10, initiative: 5, isPersistedCharacter: false, xp: 0 },
    ]);

    endTurnAndTick(encounter);

    assert.equal(loadOrThrow("Tempra Vell").tempHP, 0);
    assert.equal(encounter.combatants.find(c => c.name === "Tempra Vell")!.tempHp, undefined);
  });

  test("does not touch characterStore when ticking an ad-hoc combatant's conditions", () => {
    const encounter = new Encounter([
      { name: "Goblin", hp: 7, maxHp: 7, ac: 12, initiative: 20, isPersistedCharacter: false, xp: 50 },
      { name: "Rando", hp: 5, maxHp: 5, ac: 10, initiative: 5, isPersistedCharacter: false, xp: 0 },
    ]);
    encounter.addCondition("Goblin", "Poisoned", { roundsRemaining: 1 });

    endTurnAndTick(encounter);

    assert.throws(() => loadOrThrow("Goblin"));
  });
});

describe("encounter_heal on a dead persisted character", () => {
  test("throws and changes neither the saved character nor the combatant", () => {
    const character = makePersistedCharacter("Fallen Sync");
    character.takeDamage(10);
    character.deathSaveFailures = 3;
    save(character);
    const encounter = new Encounter([asCombatant(character), asCombatant(makePersistedCharacter("Other Sync"))]);

    assert.throws(() => heal(encounter, "Fallen Sync", 5), /dead/);
    assert.equal(encounter.combatants.find(c => c.name === "Fallen Sync")!.hp, 0);
    assert.equal(loadOrThrow("Fallen Sync").isDead(), true);
  });
});

describe("syncEncounterCombatant carries max hp and AC", () => {
  test("equipping a shield and leveling up mid-fight reach the combatant", () => {
    const character = makePersistedCharacter("Shield Sync");
    const encounter = new Encounter([asCombatant(character), asCombatant(makePersistedCharacter("Shield Other"))]);

    character.addItem({ name: "Shield", slot: "shield", acBonus: 2, equipped: true });
    character.levelUp(8);
    save(character);
    syncEncounterCombatant(encounter, character);

    const combatant = encounter.combatants.find(c => c.name === "Shield Sync")!;
    assert.equal(combatant.ac, character.effectiveAC());
    assert.equal(combatant.maxHp, character.maxHP);
    assert.equal(combatant.hp, character.hp);
  });
});

describe("syncEncounterCombatant carries isDead", () => {
  test("a character who dies mid-fight is marked dead on their combatant", () => {
    const character = makePersistedCharacter("Dies Sync");
    const encounter = new Encounter([asCombatant(character), asCombatant(makePersistedCharacter("Lives Sync"))]);
    character.takeDamage(30); // massive damage
    save(character);
    syncEncounterCombatant(encounter, character);
    assert.equal(encounter.combatants.find(c => c.name === "Dies Sync")!.isDead, true);
  });
});
