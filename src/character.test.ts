import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Character, abilityModifier, type AbilityScores } from "./character.js";

const baseAbilityScores: AbilityScores = {
  str: 16,
  dex: 12,
  con: 14,
  int: 10,
  wis: 8,
  cha: 13,
};

describe("abilityModifier", () => {
  test("matches the standard 5e modifier table", () => {
    assert.equal(abilityModifier(1), -5);
    assert.equal(abilityModifier(8), -1);
    assert.equal(abilityModifier(9), -1);
    assert.equal(abilityModifier(10), 0);
    assert.equal(abilityModifier(11), 0);
    assert.equal(abilityModifier(12), 1);
    assert.equal(abilityModifier(15), 2);
    assert.equal(abilityModifier(16), 3);
    assert.equal(abilityModifier(20), 5);
  });
});

describe("Character", () => {
  describe("constructor", () => {
    test("hp defaults to maxHP when not provided", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.hp, 10);
    });

    test("respects an explicit hp", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 4, ac: 15 });
      assert.equal(c.hp, 4);
    });

    test("proficiencyBonus defaults to 2, but respects an explicit value", () => {
      const withDefault = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(withDefault.proficiencyBonus, 2);

      const withExplicit = new Character({
        name: "T",
        abilityScores: baseAbilityScores,
        maxHP: 10,
        ac: 15,
        proficiencyBonus: 4,
      });
      assert.equal(withExplicit.proficiencyBonus, 4);
    });
  });

  describe("abilityModifier", () => {
    test("returns the modifier for the character's stored ability score", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.abilityModifier("str"), 3);
      assert.equal(c.abilityModifier("wis"), -1);
    });
  });

  describe("rollAbilityCheck", () => {
    test("uses just the ability modifier when not proficient", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      const result = c.rollAbilityCheck("str", 10);
      assert.equal(result.roll.modifier, 3);
    });

    test("adds the proficiency bonus when proficient", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      const result = c.rollAbilityCheck("str", 10, { proficient: true });
      assert.equal(result.roll.modifier, 3 + c.proficiencyBonus);
    });
  });

  describe("attack", () => {
    test("hit/miss/damage invariants hold across many rolls", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      for (let i = 0; i < 300; i++) {
        const result = c.attack("str", "1d6", 15);
        if (result.roll.isCriticalHit) {
          assert.equal(result.hit, true);
        } else if (result.roll.isCriticalMiss) {
          assert.equal(result.hit, false);
        } else {
          assert.equal(result.hit, result.roll.total >= 15);
        }
        assert.equal(result.damage !== null, result.hit);
      }
    });

    test("crits double the damage dice, not the modifier", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      let sawCrit = false;
      for (let i = 0; i < 300 && !sawCrit; i++) {
        const result = c.attack("str", "2d6+3", 15);
        if (result.roll.isCriticalHit) {
          sawCrit = true;
          assert.ok(result.damage);
          assert.equal(result.damage!.rolls.length, 4);
        }
      }
      assert.ok(sawCrit, "expected at least one critical hit in 300 attacks");
    });
  });

  describe("takeDamage", () => {
    test("reduces hp and returns the new value", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.takeDamage(4), 6);
      assert.equal(c.hp, 6);
    });

    test("clamps at 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.takeDamage(100), 0);
      assert.equal(c.hp, 0);
    });
  });

  describe("heal", () => {
    test("increases hp and returns the new value", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 3, ac: 15 });
      assert.equal(c.heal(4), 7);
      assert.equal(c.hp, 7);
    });

    test("clamps at maxHP", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 3, ac: 15 });
      assert.equal(c.heal(100), 10);
      assert.equal(c.hp, 10);
    });
  });

  describe("rollAbilityScores", () => {
    test("returns a 4d6-drop-lowest result for all six abilities", () => {
      const scores = Character.rollAbilityScores();
      const abilities = ["str", "dex", "con", "int", "wis", "cha"] as const;
      assert.equal(Object.keys(scores).length, 6);
      for (const ability of abilities) {
        const result = scores[ability];
        assert.equal(result.rolls.length, 4);
        assert.equal(result.kept.length, 3);
        assert.equal(result.dropped, Math.min(...result.rolls));
        assert.equal(result.total, result.kept.reduce((a, b) => a + b, 0));
      }
    });
  });

  describe("toJSON / fromJSON", () => {
    test("round-trips through JSON.stringify and JSON.parse", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(3);

      const restored = Character.fromJSON(JSON.parse(JSON.stringify(c)));

      assert.ok(restored instanceof Character);
      assert.deepEqual(restored.toJSON(), c.toJSON());
      assert.equal(restored.hp, 7);
    });
  });
});
