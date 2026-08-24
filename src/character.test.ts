import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  Character,
  abilityModifier,
  proficiencyBonusForLevel,
  xpThresholdForLevel,
  type AbilityScores,
} from "./character.js";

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

describe("proficiencyBonusForLevel", () => {
  test("matches the standard 5e table", () => {
    assert.equal(proficiencyBonusForLevel(1), 2);
    assert.equal(proficiencyBonusForLevel(4), 2);
    assert.equal(proficiencyBonusForLevel(5), 3);
    assert.equal(proficiencyBonusForLevel(8), 3);
    assert.equal(proficiencyBonusForLevel(9), 4);
    assert.equal(proficiencyBonusForLevel(12), 4);
    assert.equal(proficiencyBonusForLevel(13), 5);
    assert.equal(proficiencyBonusForLevel(16), 5);
    assert.equal(proficiencyBonusForLevel(17), 6);
    assert.equal(proficiencyBonusForLevel(20), 6);
  });
});

describe("xpThresholdForLevel", () => {
  test("matches the standard 5e XP table", () => {
    assert.equal(xpThresholdForLevel(1), 0);
    assert.equal(xpThresholdForLevel(2), 300);
    assert.equal(xpThresholdForLevel(5), 6500);
    assert.equal(xpThresholdForLevel(20), 355000);
  });

  test("throws outside the 1-20 range", () => {
    assert.throws(() => xpThresholdForLevel(21), /No XP threshold/);
    assert.throws(() => xpThresholdForLevel(0), /No XP threshold/);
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

    test("immune zeroes damage on a hit, regardless of the roll", () => {
      // AC 1 -- any hit except the nat-1-always-misses override, so loop for a real hit.
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      let sawHit = false;
      for (let i = 0; i < 100 && !sawHit; i++) {
        const result = c.attack("str", "2d6+3", 1, { immune: true });
        if (!result.roll.isCriticalMiss) {
          sawHit = true;
          assert.equal(result.hit, true);
          assert.ok(result.damage);
          assert.equal(result.damage!.total, 0);
          assert.ok(result.damage!.rolls.length > 0); // dice still rolled, just zeroed
        }
      }
      assert.ok(sawHit, "expected at least one non-crit-miss (hit) in 100 attacks");
    });

    test("immune has no effect on a miss (damage stays null)", () => {
      // AC 999 -- unreachable except by the nat-20-always-hits override, so loop for a real miss.
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      let sawMiss = false;
      for (let i = 0; i < 100 && !sawMiss; i++) {
        const result = c.attack("str", "2d6+3", 999, { immune: true });
        if (!result.roll.isCriticalHit) {
          sawMiss = true;
          assert.equal(result.hit, false);
          assert.equal(result.damage, null);
        }
      }
      assert.ok(sawMiss, "expected at least one non-crit (miss) in 100 attacks");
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

    test("clears death save counters", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveSuccesses = 1;
      c.deathSaveFailures = 2;
      c.heal(4);
      assert.equal(c.deathSaveSuccesses, 0);
      assert.equal(c.deathSaveFailures, 0);
    });
  });

  describe("isDead / isUnconscious", () => {
    test("both false while conscious", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.isUnconscious(), false);
      assert.equal(c.isDead(), false);
    });

    test("isUnconscious true, isDead false at 0 hp with fewer than 3 failures", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveFailures = 2;
      assert.equal(c.isUnconscious(), true);
      assert.equal(c.isDead(), false);
    });

    test("isDead true and isUnconscious false once failures reach 3", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveFailures = 3;
      assert.equal(c.isDead(), true);
      assert.equal(c.isUnconscious(), false);
    });
  });

  describe("rollDeathSave", () => {
    test("throws if the character is conscious", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.throws(() => c.rollDeathSave());
    });

    test("throws if the character is already dead", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveFailures = 3;
      assert.throws(() => c.rollDeathSave());
    });

    test("produces one of the four valid 5e outcomes on every roll", () => {
      for (let i = 0; i < 500; i++) {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.takeDamage(10);
        c.rollDeathSave();

        if (c.hp > 0) {
          // nat 20: revives to 1 hp, both counters reset
          assert.equal(c.hp, 1);
          assert.equal(c.deathSaveSuccesses, 0);
          assert.equal(c.deathSaveFailures, 0);
        } else {
          // starting from (0, 0), exactly one of: +1 success, +1 failure, or +2 failures (nat 1)
          const validOutcome =
            (c.deathSaveSuccesses === 1 && c.deathSaveFailures === 0) ||
            (c.deathSaveSuccesses === 0 && c.deathSaveFailures === 1) ||
            (c.deathSaveSuccesses === 0 && c.deathSaveFailures === 2);
          assert.ok(
            validOutcome,
            `unexpected outcome: successes=${c.deathSaveSuccesses} failures=${c.deathSaveFailures}`,
          );
        }
      }
    });

    test("deathSaveFailures never exceeds 3, even from a nat 1 at 2 failures", () => {
      for (let i = 0; i < 300; i++) {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.takeDamage(10);
        c.deathSaveFailures = 2;
        c.rollDeathSave();
        assert.ok(c.deathSaveFailures <= 3);
      }
    });

    test("deathSaveSuccesses never exceeds 3", () => {
      for (let i = 0; i < 300; i++) {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.takeDamage(10);
        c.deathSaveSuccesses = 2;
        c.rollDeathSave();
        assert.ok(c.deathSaveSuccesses <= 3);
      }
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

  describe("levelUp", () => {
    test("increases level, maxHP, and hp by the same rolled amount, and recomputes proficiencyBonus", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 4 });
      const before = { maxHP: c.maxHP, hp: c.hp };
      const result = c.levelUp(10); // con 14 -> modifier +2
      assert.equal(result.newLevel, 5);
      assert.equal(c.level, 5);
      assert.ok(result.hpGained >= 1 + 2 && result.hpGained <= 10 + 2);
      assert.equal(c.maxHP, before.maxHP + result.hpGained);
      assert.equal(c.hp, before.hp + result.hpGained);
      assert.equal(c.proficiencyBonus, 3);
      assert.equal(result.newProficiencyBonus, 3);
      assert.equal(result.xpForNextLevel, xpThresholdForLevel(6));
    });

    test("backfills an undefined starting level to 1, then levels to 2", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      const result = c.levelUp(8, { roll: false });
      assert.equal(result.newLevel, 2);
      assert.equal(c.level, 2);
    });

    test("uses the fixed average, not a roll, when roll: false", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 1 });
      // d10 average per 5e's official alternative: floor(10/2)+1 = 6, plus con modifier +2
      const result = c.levelUp(10, { roll: false });
      assert.equal(result.hpGained, 8);
    });

    test("throws once already at the level 20 cap", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 20 });
      assert.throws(() => c.levelUp(10), /level cap/);
    });

    test("xpForNextLevel is null once the new level is 20", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 19 });
      const result = c.levelUp(10);
      assert.equal(result.newLevel, 20);
      assert.equal(result.xpForNextLevel, null);
    });
  });

  describe("addCondition / removeCondition", () => {
    test("conditions defaults to an empty array", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.deepEqual(c.conditions, []);
    });

    test("addCondition adds by name and dedupes", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Prone");
      c.addCondition("Prone");
      assert.deepEqual(c.conditions, ["Prone"]);
    });

    test("removeCondition removes by name and no-ops if not present", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Prone");
      c.removeCondition("Poisoned");
      assert.deepEqual(c.conditions, ["Prone"]);
      c.removeCondition("Prone");
      assert.deepEqual(c.conditions, []);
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

    test("death save progress survives the round trip", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveSuccesses = 1;
      c.deathSaveFailures = 2;

      const restored = Character.fromJSON(JSON.parse(JSON.stringify(c)));

      assert.equal(restored.deathSaveSuccesses, 1);
      assert.equal(restored.deathSaveFailures, 2);
    });

    test("conditions and backgroundFeat survive the round trip", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Prone");
      c.backgroundFeat = "Magic Initiate";

      const restored = Character.fromJSON(JSON.parse(JSON.stringify(c)));

      assert.deepEqual(restored.conditions, ["Prone"]);
      assert.equal(restored.backgroundFeat, "Magic Initiate");
    });
  });
});
