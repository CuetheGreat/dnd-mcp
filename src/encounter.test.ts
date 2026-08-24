import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Encounter, type Combatant } from "./encounter.js";

function makeCombatant(overrides: Partial<Combatant> = {}): Combatant {
  return {
    name: "Combatant",
    ac: 10,
    hp: 10,
    maxHp: 10,
    initiative: 10,
    isPersistedCharacter: false,
    xp: 0,
    ...overrides,
  };
}

describe("Encounter", () => {
  describe("constructor", () => {
    test("sorts combatants by initiative, descending", () => {
      const e = new Encounter([
        makeCombatant({ name: "A", initiative: 5 }),
        makeCombatant({ name: "B", initiative: 20 }),
        makeCombatant({ name: "C", initiative: 10 }),
      ]);
      assert.deepEqual(
        e.combatants.map((c) => c.name),
        ["B", "C", "A"],
      );
    });

    test("does not mutate the input array", () => {
      const input = [
        makeCombatant({ name: "A", initiative: 5 }),
        makeCombatant({ name: "B", initiative: 20 }),
      ];
      new Encounter(input);
      assert.deepEqual(
        input.map((c) => c.name),
        ["A", "B"],
      );
    });

    test("starts at round 1, turnIndex 0", () => {
      const e = new Encounter([makeCombatant()]);
      assert.equal(e.round, 1);
      assert.equal(e.turnIndex, 0);
    });
  });

  describe("getInitiativeOrder", () => {
    test("returns combatants sorted by initiative, descending", () => {
      const e = new Encounter([
        makeCombatant({ name: "A", initiative: 5 }),
        makeCombatant({ name: "B", initiative: 20 }),
      ]);
      assert.deepEqual(
        e.getInitiativeOrder().map((c) => c.name),
        ["B", "A"],
      );
    });
  });

  describe("getCurrentTurn", () => {
    test("returns the combatant at the current turnIndex", () => {
      const e = new Encounter([
        makeCombatant({ name: "A", initiative: 20 }),
        makeCombatant({ name: "B", initiative: 10 }),
      ]);
      assert.equal(e.getCurrentTurn().name, "A");
    });
  });

  describe("nextTurn", () => {
    test("advances through all combatants and wraps to a new round", () => {
      const e = new Encounter([
        makeCombatant({ name: "A", initiative: 20 }),
        makeCombatant({ name: "B", initiative: 10 }),
        makeCombatant({ name: "C", initiative: 5 }),
      ]);

      const order: string[] = [e.getCurrentTurn().name];
      for (let i = 0; i < 4; i++) {
        order.push(e.nextTurn().name);
      }

      assert.deepEqual(order, ["A", "B", "C", "A", "B"]);
      assert.equal(e.round, 2);
    });
  });

  describe("applyDamage", () => {
    test("reduces hp and returns the updated combatant", () => {
      const e = new Encounter([makeCombatant({ name: "A", hp: 10 })]);
      const result = e.applyDamage("A", 4);
      assert.equal(result.hp, 6);
      assert.equal(e.combatants[0].hp, 6);
    });

    test("clamps at 0", () => {
      const e = new Encounter([makeCombatant({ name: "A", hp: 10 })]);
      const result = e.applyDamage("A", 100);
      assert.equal(result.hp, 0);
    });

    test("throws for an unknown combatant name", () => {
      const e = new Encounter([makeCombatant({ name: "A" })]);
      assert.throws(() => e.applyDamage("Ghost", 1));
    });
  });

  describe("heal", () => {
    test("increases hp and returns the updated combatant", () => {
      const e = new Encounter([
        makeCombatant({ name: "A", hp: 3, maxHp: 10 }),
      ]);
      const result = e.heal("A", 4);
      assert.equal(result.hp, 7);
      assert.equal(e.combatants[0].hp, 7);
    });

    test("clamps at maxHp", () => {
      const e = new Encounter([
        makeCombatant({ name: "A", hp: 3, maxHp: 10 }),
      ]);
      const result = e.heal("A", 100);
      assert.equal(result.hp, 10);
    });

    test("throws for an unknown combatant name", () => {
      const e = new Encounter([makeCombatant({ name: "A" })]);
      assert.throws(() => e.heal("Ghost", 1));
    });
  });

  describe("totalXPEarned", () => {
    test("sums xp only for combatants at 0 hp or below", () => {
      const e = new Encounter([
        makeCombatant({ name: "PC", hp: 10, isPersistedCharacter: true, xp: 0 }),
        makeCombatant({ name: "Goblin1", hp: 0, xp: 50 }),
        makeCombatant({ name: "Goblin2", hp: 7, xp: 50 }),
      ]);
      assert.equal(e.totalXPEarned(), 50);

      e.applyDamage("Goblin2", 100);
      assert.equal(e.totalXPEarned(), 100);
    });

    test("is 0 when nothing has been defeated", () => {
      const e = new Encounter([makeCombatant({ hp: 10, xp: 50 })]);
      assert.equal(e.totalXPEarned(), 0);
    });
  });
});
