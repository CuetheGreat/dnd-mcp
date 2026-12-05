import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Character } from "./character.js";
import { save, slugify } from "./characterStore.js";
import { Encounter, type Combatant } from "./encounter.js";
import { assertNotInEncounter, awardEncounterXP, startEncounter } from "./encounterService.js";

const charactersDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/characters");

// Only delete the files this test creates -- never the whole directory (real saved characters live there).
const createdNames: string[] = [];
afterEach(() => {
  for (const name of createdNames) {
    fs.rmSync(path.join(charactersDir, `${slugify(name)}.json`), { force: true });
  }
  createdNames.length = 0;
});

function persisted(name: string): Character {
  const character = new Character({
    name,
    abilityScores: { str: 10, dex: 14, con: 10, int: 10, wis: 10, cha: 10 },
    maxHP: 10,
    ac: 12,
  });
  save(character);
  createdNames.push(name);
  return character;
}

function combatant(overrides: Partial<Combatant>): Combatant {
  return { name: "X", ac: 10, hp: 10, maxHp: 10, initiative: 10, isPersistedCharacter: false, xp: 0, ...overrides };
}

describe("startEncounter", () => {
  test("refuses to replace an encounter that is still active", () => {
    const active = new Encounter([combatant({ name: "A" })]);
    assert.throws(
      () => startEncounter(active, [{ name: "B", modifier: 0, hp: 5, maxHp: 5, ac: 10 }]),
      /already active/,
    );
  });

  test("resolves ad-hoc, SRD monster, and persisted combatants", () => {
    persisted("ESvc Hero");
    const e = startEncounter(null, [
      { name: "ESvc Hero", modifier: 0 },
      { name: "Goblin 1", modifier: 0, monster: "Goblin", team: "enemies" },
      { name: "Statue", modifier: 0, hp: 7, maxHp: 7, ac: 15 },
    ]);
    const hero = e.combatants.find(c => c.name === "ESvc Hero")!;
    assert.equal(hero.isPersistedCharacter, true);
    assert.equal(hero.ac, 12);
    const goblin = e.combatants.find(c => c.name === "Goblin 1")!;
    assert.equal(goblin.monsterName, "Goblin");
    assert.equal(goblin.hp, goblin.maxHp);
    assert.equal(e.combatants.find(c => c.name === "Statue")!.hp, 7);
  });

  test("an ad-hoc combatant without hp/maxHp/ac is rejected", () => {
    assert.throws(() => startEncounter(null, [{ name: "Ghost", modifier: 0 }]), /must have hp, maxHp, and ac/);
  });

  test("two monsters with the same name are rejected", () => {
    assert.throws(
      () => startEncounter(null, [
        { name: "Goblin", modifier: 0, monster: "Goblin" },
        { name: "Goblin", modifier: 0, monster: "Goblin" },
      ]),
      /Duplicate combatant name/,
    );
  });
});

describe("assertNotInEncounter", () => {
  test("throws for a persisted character in the active encounter, case-insensitively", () => {
    const e = new Encounter([combatant({ name: "Mira", isPersistedCharacter: true })]);
    assert.throws(() => assertNotInEncounter(e, "mira"), /in the active encounter/);
  });

  test("matches by slug, so a differently-spelled name for the same file is still blocked", () => {
    const e = new Encounter([combatant({ name: "Bob Smith", isPersistedCharacter: true })]);
    assert.throws(() => assertNotInEncounter(e, "bob_smith"), /in the active encounter/);
  });

  test("allows deleting anyone when there's no encounter, or they aren't in it", () => {
    assert.doesNotThrow(() => assertNotInEncounter(null, "Mira"));
    const e = new Encounter([combatant({ name: "Mira", isPersistedCharacter: true }), combatant({ name: "Goblin" })]);
    assert.doesNotThrow(() => assertNotInEncounter(e, "Bob"));
    assert.doesNotThrow(() => assertNotInEncounter(e, "Goblin")); // monsters aren't saved characters
  });
});

describe("awardEncounterXP", () => {
  function setup() {
    const a = new Character({ name: "A", abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, maxHP: 10, ac: 10 });
    const b = new Character({ name: "B", abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, maxHP: 10, ac: 10 });
    const encounter = new Encounter([
      combatant({ name: "A", isPersistedCharacter: true, team: "party" }),
      combatant({ name: "B", isPersistedCharacter: true, team: "party" }),
      combatant({ name: "Orc", hp: 0, xp: 101, team: "enemies" }),
    ]);
    const byName: Record<string, Character> = { A: a, B: b };
    return { encounter, byName };
  }

  test("splits the XP evenly (rounded down) among survivors", () => {
    const { encounter, byName } = setup();
    const saved: string[] = [];
    const result = awardEncounterXP(encounter, n => byName[n], c => saved.push(c.name));
    assert.equal(result.total, 101);
    assert.equal(result.xpEach, 50);
    assert.equal(byName.A.xp, 50);
    assert.equal(byName.B.xp, 50);
    assert.deepEqual(saved, ["A", "B"]);
  });

  test("a failed load saves nobody, so a retry can't pay anyone twice", () => {
    const { encounter, byName } = setup();
    const saved: string[] = [];
    const load = (n: string) => {
      if (n === "B") throw new Error('Character "B" does not exist.');
      return byName[n];
    };
    assert.throws(() => awardEncounterXP(encounter, load, c => saved.push(c.name)), /does not exist/);
    assert.deepEqual(saved, []);
    assert.equal(byName.A.xp, 0);
  });

  test("no survivors awards nothing", () => {
    const encounter = new Encounter([
      combatant({ name: "A", isPersistedCharacter: true, hp: 0, isDead: true }),
      combatant({ name: "Orc", xp: 50 }),
    ]);
    const result = awardEncounterXP(encounter, () => { throw new Error("unused"); }, () => { throw new Error("unused"); });
    assert.equal(result.xpEach, 0);
    assert.deepEqual(result.survivors, []);
  });

  test("a hero downed but alive at the end still survives and gets a share", () => {
    const encounter = new Encounter([
      combatant({ name: "Up", isPersistedCharacter: true, hp: 10 }),
      combatant({ name: "Down", isPersistedCharacter: true, hp: 0 }),
      combatant({ name: "Orc", xp: 50, hp: 0 }),
    ]);
    const saved: string[] = [];
    const result = awardEncounterXP(
      encounter,
      name => new Character({ name, abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, maxHP: 10, ac: 10 }),
      c => { saved.push(c.name); },
    );
    assert.deepEqual(result.survivors.sort(), ["Down", "Up"]);
    assert.equal(result.xpEach, 25);
    assert.deepEqual(saved.sort(), ["Down", "Up"]);
  });
});
