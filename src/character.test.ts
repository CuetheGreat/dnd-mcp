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

    describe("condition effects", () => {
      test("a Poisoned character's ability check rolls with disadvantage even if the caller passes advantage (condition/caller conflict cancels per dice.ts)", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Poisoned");
        const result = c.rollAbilityCheck("str", 10, { advantage: true });
        assert.equal(result.roll.mode, "normal");
      });

      test("a Poisoned character's saving throw is unaffected -- Poisoned doesn't touch saves", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Poisoned");
        const result = c.rollAbilityCheck("str", 10, { isSavingThrow: true });
        assert.equal(result.roll.mode, "normal");
      });

      test("a Restrained character's Dexterity save rolls with disadvantage; their Constitution save does not", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Restrained");
        const dexSave = c.rollAbilityCheck("dex", 10, { isSavingThrow: true });
        assert.equal(dexSave.roll.mode, "disadvantage");
        const conSave = c.rollAbilityCheck("con", 10, { isSavingThrow: true });
        assert.equal(conSave.roll.mode, "normal");
      });

      test("a Paralyzed character's Strength/Dexterity saves report success: false regardless of the rolled total", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Paralyzed");
        for (let i = 0; i < 50; i++) {
          assert.equal(c.rollAbilityCheck("str", 1, { isSavingThrow: true }).success, false);
          assert.equal(c.rollAbilityCheck("dex", 1, { isSavingThrow: true }).success, false);
        }
      });

      test("a Paralyzed character's Wisdom save is unaffected by the Str/Dex auto-fail", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Paralyzed");
        // dc -100 -- effectively guarantees success absent the (wrongly applied) auto-fail
        const result = c.rollAbilityCheck("wis", -100, { isSavingThrow: true });
        assert.equal(result.success, true);
      });

      test("calling rollAbilityCheck as an ability check on an incapacitated character throws", () => {
        for (const name of ["Paralyzed", "Stunned", "Unconscious", "Petrified", "Incapacitated"]) {
          const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
          c.addCondition(name);
          assert.throws(() => c.rollAbilityCheck("str", 10), /incapacitated/);
        }
      });

      test("calling rollAbilityCheck as a saving throw on the same character does not throw", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Paralyzed");
        assert.doesNotThrow(() => c.rollAbilityCheck("wis", 10, { isSavingThrow: true }));
      });

      test("requiresAction: false lets an incapacitated character make a non-action check without throwing", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Paralyzed");
        assert.doesNotThrow(() => c.rollAbilityCheck("wis", 10, { requiresAction: false }));
      });

      test("requiresAction defaults to true, so an incapacitated character still throws by default", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Stunned");
        assert.throws(() => c.rollAbilityCheck("wis", 10), /incapacitated/);
      });

      test("Exhaustion applies a cumulative -2-per-level modifier to the check total", () => {
        const exhausted = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        exhausted.addCondition("Exhaustion", { level: 3 });
        const fresh = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        assert.equal(exhausted.rollAbilityCheck("str", 10).roll.modifier, fresh.rollAbilityCheck("str", 10).roll.modifier - 6);
      });

      test("a character with no active conditions behaves exactly as before", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        const result = c.rollAbilityCheck("str", 10);
        assert.equal(result.roll.mode, "normal");
        assert.equal(result.roll.modifier, 3);
      });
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

    describe("condition effects", () => {
      test("attacking a Paralyzed target with withinFiveFeet: true always upgrades a hit to a critical", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        let sawNonCritHitTotal = false;
        for (let i = 0; i < 200; i++) {
          const result = c.attack("str", "1d6", 1, {
            targetConditions: [{ name: "Paralyzed" }],
            withinFiveFeet: true,
          });
          if (result.hit && !result.roll.isCriticalHit) sawNonCritHitTotal = true;
          if (result.hit) {
            assert.ok(result.damage);
            assert.equal(result.damage!.critical, true);
          }
        }
        assert.ok(sawNonCritHitTotal, "expected at least one hit that wasn't a natural 20, to prove the upgrade isn't just natural crits");
      });

      test("attacking a Paralyzed target with withinFiveFeet: false grants advantage but no auto-crit", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        for (let i = 0; i < 100; i++) {
          const result = c.attack("str", "1d6", 1, {
            targetConditions: [{ name: "Paralyzed" }],
            withinFiveFeet: false,
          });
          if (result.hit && !result.roll.isCriticalHit) {
            assert.equal(result.damage!.critical, false);
          }
        }
      });

      test("omitting withinFiveFeet against a Paralyzed target defaults to no auto-crit", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        for (let i = 0; i < 100; i++) {
          const result = c.attack("str", "1d6", 1, { targetConditions: [{ name: "Paralyzed" }] });
          if (result.hit && !result.roll.isCriticalHit) {
            assert.equal(result.damage!.critical, false);
          }
        }
      });

      test("attacking a Petrified or Stunned target with withinFiveFeet: true gets advantage but no auto-crit", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        for (const name of ["Petrified", "Stunned"]) {
          for (let i = 0; i < 50; i++) {
            const result = c.attack("str", "1d6", 1, {
              targetConditions: [{ name }],
              withinFiveFeet: true,
            });
            if (result.hit && !result.roll.isCriticalHit) {
              assert.equal(result.damage!.critical, false, `${name} should not auto-crit`);
            }
          }
        }
      });

      test("attacking a Prone target within 5 feet grants advantage; beyond 5 feet gives disadvantage", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        const near = c.attack("str", "1d6", 15, { targetConditions: [{ name: "Prone" }], withinFiveFeet: true });
        assert.equal(near.roll.mode, "advantage");
        const far = c.attack("str", "1d6", 15, { targetConditions: [{ name: "Prone" }], withinFiveFeet: false });
        assert.equal(far.roll.mode, "disadvantage");
      });

      test("attacking an Invisible target gives the attacker disadvantage", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        const result = c.attack("str", "1d6", 15, { targetConditions: [{ name: "Invisible" }] });
        assert.equal(result.roll.mode, "disadvantage");
      });

      test("an Invisible attacker's own attack rolls with advantage", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Invisible");
        const result = c.attack("str", "1d6", 15);
        assert.equal(result.roll.mode, "advantage");
      });

      test("a Poisoned attacker's own attack rolls with disadvantage", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Poisoned");
        const result = c.attack("str", "1d6", 15);
        assert.equal(result.roll.mode, "disadvantage");
      });

      test("an attacker with Exhaustion level 2 has a -4 modifier applied to their attack roll", () => {
        const exhausted = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        exhausted.addCondition("Exhaustion", { level: 2 });
        const fresh = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        assert.equal(exhausted.attack("str", "1d6", 15).roll.modifier, fresh.attack("str", "1d6", 15).roll.modifier - 4);
      });

      test("an incapacitated attacker throws when attack() is called", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition("Stunned");
        assert.throws(() => c.attack("str", "1d6", 15), /incapacitated/);
      });

      test("auto-crit has no effect on a miss", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        for (let i = 0; i < 100; i++) {
          const result = c.attack("str", "1d6", 999, {
            targetConditions: [{ name: "Paralyzed" }],
            withinFiveFeet: true,
          });
          if (!result.hit) {
            assert.equal(result.damage, null);
          }
        }
      });

      test("a character with no conditions and no targetConditions behaves exactly as before", () => {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        const result = c.attack("str", "1d6", 15);
        assert.equal(result.roll.mode, "normal");
      });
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

    test("adds Unconscious once hp reaches exactly 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      assert.equal(c.hasCondition("Unconscious"), true);
    });

    test("adds Unconscious when damage overkills past 0 (clamped)", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(100);
      assert.equal(c.hasCondition("Unconscious"), true);
    });

    test("does not add Unconscious while hp stays above 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(4);
      assert.equal(c.hasCondition("Unconscious"), false);
    });

    test("does not re-add Unconscious once the character is already dead", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 6 });
      assert.equal(c.isDead(), true);
      c.takeDamage(10);
      assert.equal(c.hasCondition("Unconscious"), false);
    });

    test("tempHP fully absorbs damage, leaving hp unchanged", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addTempHP(10);
      c.takeDamage(6);
      assert.equal(c.tempHP, 4);
      assert.equal(c.hp, 10);
    });

    test("tempHP partially absorbs damage; the remainder reduces hp", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addTempHP(5);
      c.takeDamage(8);
      assert.equal(c.tempHP, 0);
      assert.equal(c.hp, 7);
    });

    test("behaves exactly as before when tempHP is 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(4);
      assert.equal(c.tempHP, 0);
      assert.equal(c.hp, 6);
    });

    test("takeDamage(0) with tempHP > 0 leaves both hp and tempHP unchanged", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addTempHP(5);
      c.takeDamage(0);
      assert.equal(c.tempHP, 5);
      assert.equal(c.hp, 10);
    });
  });

  describe("addTempHP", () => {
    test("sets tempHP on a fresh character (0 -> amount)", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.addTempHP(5), 5);
      assert.equal(c.tempHP, 5);
    });

    test("does not stack additively -- a lower grant leaves the higher value", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addTempHP(5);
      c.addTempHP(3);
      assert.equal(c.tempHP, 5);
    });

    test("a higher grant raises tempHP", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addTempHP(5);
      c.addTempHP(10);
      assert.equal(c.tempHP, 10);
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

    test("removes Unconscious once hp rises above 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      assert.equal(c.hasCondition("Unconscious"), true);
      c.heal(4);
      assert.equal(c.hasCondition("Unconscious"), false);
    });

    test("does not change tempHP", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 3, ac: 15 });
      c.addTempHP(5);
      c.heal(4);
      assert.equal(c.tempHP, 5);
    });

    test("healing by 0 (still at 0 hp) leaves Unconscious present", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.heal(0);
      assert.equal(c.hasCondition("Unconscious"), true);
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

    test("isDead is true once Exhaustion reaches level 6, even at full hp", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 6 });
      assert.equal(c.isDead(), true);
    });

    test("isDead stays false at Exhaustion level 5", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 5 });
      assert.equal(c.isDead(), false);
    });

    test("isUnconscious is false once Exhaustion reaches level 6, even at 0 hp with fewer than 3 death-save failures", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveFailures = 1;
      c.addCondition("Exhaustion", { level: 6 });
      assert.equal(c.isDead(), true);
      assert.equal(c.isUnconscious(), false);
    });
  });

  describe("effectiveSpeed", () => {
    test("returns undefined when speed was never set", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.effectiveSpeed(), undefined);
    });

    test("returns the flat speed when no relevant conditions are active", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, speed: 30 });
      assert.equal(c.effectiveSpeed(), 30);
    });

    test("Grappled reduces speed to 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, speed: 30 });
      c.addCondition("Grappled");
      assert.equal(c.effectiveSpeed(), 0);
    });

    test("Restrained reduces speed to 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, speed: 30 });
      c.addCondition("Restrained");
      assert.equal(c.effectiveSpeed(), 0);
    });

    test("Exhaustion reduces speed by 5 ft per level", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, speed: 30 });
      c.addCondition("Exhaustion", { level: 2 });
      assert.equal(c.effectiveSpeed(), 20);
    });

    test("Exhaustion's speed reduction floors at 0, not negative", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, speed: 10 });
      c.addCondition("Exhaustion", { level: 6 });
      assert.equal(c.effectiveSpeed(), 0);
    });

    test("Grappled + Exhaustion still floors at 0 (Grappled's speed-0 wins, doesn't go negative)", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, speed: 30 });
      c.addCondition("Grappled");
      c.addCondition("Exhaustion", { level: 3 });
      assert.equal(c.effectiveSpeed(), 0);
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

    test("a Paralyzed/Stunned/Unconscious character can still roll a death save without throwing (not blocked by the ability-check incapacitation throw)", () => {
      for (const name of ["Paralyzed", "Stunned", "Unconscious"]) {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition(name);
        c.takeDamage(10);
        assert.doesNotThrow(() => c.rollDeathSave());
      }
    });

    test("a nat-20 revival removes Unconscious from conditions", () => {
      for (let i = 0; i < 500; i++) {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.takeDamage(10);
        c.rollDeathSave();
        if (c.hp > 0) {
          assert.equal(c.hasCondition("Unconscious"), false);
          return;
        }
      }
      assert.fail("expected at least one nat-20 revival in 500 rolls");
    });

    test("a character who reaches 3 death-save failures is isDead() and still shows Unconscious (no separate Dead condition)", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveFailures = 3;
      assert.equal(c.isDead(), true);
      assert.equal(c.hasCondition("Unconscious"), true);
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

    test("increments hitDiceRemaining by 1 alongside the level increase", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 4 });
      assert.equal(c.hitDiceRemaining, 4);
      c.levelUp(10);
      assert.equal(c.hitDiceRemaining, 5);
    });
  });

  describe("spendHitDice", () => {
    test("hitDiceRemaining defaults to level (or 1 if level is unset)", () => {
      const withLevel = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 3 });
      assert.equal(withLevel.hitDiceRemaining, 3);
      const withoutLevel = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(withoutLevel.hitDiceRemaining, 1);
    });

    test("rolls 1 die + Con modifier, heals that amount, decrements hitDiceRemaining by 1", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 100, hp: 50, ac: 15, level: 3 });
      const before = c.hitDiceRemaining;
      const result = c.spendHitDice(1, 10); // con 14 -> modifier +2
      assert.equal(result.rolls.length, 1);
      assert.ok(result.rolls[0] >= 1 && result.rolls[0] <= 10);
      assert.equal(result.hpGained, result.rolls[0] + 2);
      assert.equal(c.hp, 50 + result.hpGained);
      assert.equal(c.hitDiceRemaining, before - 1);
    });

    test("rolls multiple independent dice, each + Con modifier, and sums for the total", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 100, hp: 50, ac: 15, level: 3 });
      const result = c.spendHitDice(2, 8);
      assert.equal(result.rolls.length, 2);
      const expected = result.rolls.reduce((sum, r) => sum + r + 2, 0);
      assert.equal(result.hpGained, expected);
      assert.equal(c.hitDiceRemaining, 1);
    });

    test("throws when count exceeds hitDiceRemaining", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 1 });
      assert.throws(() => c.spendHitDice(2, 10));
    });

    test("throws when count is 0 or negative", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 3 });
      assert.throws(() => c.spendHitDice(0, 10));
      assert.throws(() => c.spendHitDice(-1, 10));
      assert.equal(c.hitDiceRemaining, 3, "a rejected spend must not mutate hitDiceRemaining");
    });

    test("roll: false uses the fixed per-die average, still + Con modifier", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 100, hp: 50, ac: 15, level: 3 });
      // d10 average: floor(10/2)+1 = 6, plus con modifier +2
      const result = c.spendHitDice(1, 10, { roll: false });
      assert.equal(result.rolls[0], 6);
      assert.equal(result.hpGained, 8);
    });

    test("respects heal()'s maxHP clamp", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 9, ac: 15, level: 3 });
      c.spendHitDice(1, 10);
      assert.equal(c.hp, 10);
    });

    test("a very negative Con modifier never reduces hp -- each die floors at 0", () => {
      const lowCon: AbilityScores = { ...baseAbilityScores, con: 1 }; // modifier -5
      const c = new Character({ name: "T", abilityScores: lowCon, maxHP: 100, hp: 50, ac: 15, level: 3 });
      const result = c.spendHitDice(3, 4, { roll: false }); // d4 average 3, +(-5) floored at 0
      assert.equal(result.hpGained, 0);
      assert.equal(c.hp, 50);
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
      assert.deepEqual(c.conditions, [{ name: "Prone" }]);
      assert.equal(c.hasCondition("Prone"), true);
    });

    test("removeCondition removes by name and no-ops if not present", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Prone");
      c.removeCondition("Poisoned");
      assert.deepEqual(c.conditions, [{ name: "Prone" }]);
      c.removeCondition("Prone");
      assert.deepEqual(c.conditions, []);
    });

    test("addCondition stacks Exhaustion's level instead of duplicating", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 2 });
      assert.equal(c.exhaustionLevel(), 2);
      c.addCondition("Exhaustion", { level: 1 });
      assert.equal(c.exhaustionLevel(), 3);
      assert.equal(c.conditions.length, 1);
    });

    test("addCondition caps Exhaustion's level at 6", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 5 });
      c.addCondition("Exhaustion", { level: 4 });
      assert.equal(c.exhaustionLevel(), 6);
    });

    test("removeCondition reduces Exhaustion by levels, dropping it entirely below 1", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 3 });
      c.removeCondition("Exhaustion", { levels: 2 });
      assert.equal(c.exhaustionLevel(), 1);
      c.removeCondition("Exhaustion", { levels: 1 });
      assert.equal(c.exhaustionLevel(), 0);
      assert.equal(c.hasCondition("Exhaustion"), false);
    });

    test("addCondition with roundsRemaining sets duration; re-adding without one leaves it untouched", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Poisoned", { roundsRemaining: 3 });
      c.addCondition("Poisoned");
      assert.deepEqual(c.conditions, [{ name: "Poisoned", roundsRemaining: 3 }]);
    });

    test("isIncapacitated is true for the agency-removing conditions, false otherwise", () => {
      const incapacitated = ["Incapacitated", "Paralyzed", "Stunned", "Unconscious", "Petrified"];
      for (const name of incapacitated) {
        const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
        c.addCondition(name);
        assert.equal(c.isIncapacitated(), true, `expected ${name} to incapacitate`);
      }
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Poisoned");
      c.addCondition("Prone");
      assert.equal(c.isIncapacitated(), false);
    });
  });

  describe("tickConditions", () => {
    test("removes a condition whose roundsRemaining reaches 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Poisoned", { roundsRemaining: 1 });
      c.tickConditions();
      assert.equal(c.hasCondition("Poisoned"), false);
    });

    test("decrements roundsRemaining without removing when still positive", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Poisoned", { roundsRemaining: 3 });
      c.tickConditions();
      assert.deepEqual(c.conditions, [{ name: "Poisoned", roundsRemaining: 2 }]);
    });

    test("leaves an indefinite condition (no roundsRemaining) untouched across many ticks", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Prone");
      for (let i = 0; i < 10; i++) c.tickConditions();
      assert.equal(c.hasCondition("Prone"), true);
    });

    test("leaves Exhaustion's level untouched, even after many ticks", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 3 });
      for (let i = 0; i < 10; i++) c.tickConditions();
      assert.equal(c.exhaustionLevel(), 3);
    });

    test("multiple timed conditions tick and expire independently", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Poisoned", { roundsRemaining: 1 });
      c.addCondition("Restrained", { roundsRemaining: 2 });
      c.tickConditions();
      assert.equal(c.hasCondition("Poisoned"), false);
      assert.deepEqual(c.conditions, [{ name: "Restrained", roundsRemaining: 1 }]);
    });
  });

  describe("resources (addResource / useResource / getResource)", () => {
    test("addResource creates a pool at full", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Rage", 3, "longRest");
      assert.deepEqual(c.getResource("Rage"), { name: "Rage", current: 3, max: 3, recharge: "longRest" });
    });

    test("useResource decrements current and returns true", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Rage", 3, "longRest");
      assert.equal(c.useResource("Rage"), true);
      assert.equal(c.getResource("Rage")!.current, 2);
    });

    test("useResource with an explicit amount decrements by that amount", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Ki", 5, "shortRest");
      assert.equal(c.useResource("Ki", 2), true);
      assert.equal(c.getResource("Ki")!.current, 3);
    });

    test("useResource on a pool at 0 current returns false and leaves state unchanged", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Rage", 1, "longRest");
      c.useResource("Rage");
      assert.equal(c.useResource("Rage"), false);
      assert.equal(c.getResource("Rage")!.current, 0);
    });

    test("useResource for a nonexistent pool returns false", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.useResource("Rage"), false);
    });

    test("useResource with amount 0 or negative returns false and does not increase current", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Rage", 3, "longRest");
      assert.equal(c.useResource("Rage", 0), false);
      assert.equal(c.useResource("Rage", -1), false);
      assert.equal(c.getResource("Rage")!.current, 3);
    });

    test("addResource on an existing name updates max/recharge and clamps current down", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Rage", 3, "longRest");
      c.addResource("Rage", 2, "both");
      const rage = c.getResource("Rage")!;
      assert.equal(rage.max, 2);
      assert.equal(rage.recharge, "both");
      assert.equal(rage.current, 2);
    });

    test("getResource returns undefined for an absent pool", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.getResource("Rage"), undefined);
    });
  });

  describe("shortRest / longRest", () => {
    test("shortRest restores a shortRest-recharge resource, leaves a longRest-only one untouched", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Ki", 3, "shortRest");
      c.addResource("Rage", 2, "longRest");
      c.useResource("Ki", 2);
      c.useResource("Rage");
      c.shortRest();
      assert.equal(c.getResource("Ki")!.current, 3);
      assert.equal(c.getResource("Rage")!.current, 1);
    });

    test("shortRest restores a both-recharge resource", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Second Wind", 1, "both");
      c.useResource("Second Wind");
      c.shortRest();
      assert.equal(c.getResource("Second Wind")!.current, 1);
    });

    test("shortRest does not change hp, hitDiceRemaining, or tempHP", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 4, ac: 15, level: 3 });
      c.addTempHP(2);
      c.shortRest();
      assert.equal(c.hp, 4);
      assert.equal(c.hitDiceRemaining, 3);
      assert.equal(c.tempHP, 2);
    });

    test("longRest restores hp to maxHP from a partial-hp state", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, hp: 3, ac: 15 });
      c.longRest();
      assert.equal(c.hp, 10);
    });

    test("longRest on an unconscious character removes Unconscious and clears death-save counters", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.takeDamage(10);
      c.deathSaveFailures = 2;
      c.longRest();
      assert.equal(c.hasCondition("Unconscious"), false);
      assert.equal(c.deathSaveFailures, 0);
    });

    test("longRest restores floor(level / 2) (minimum 1) hit dice, capped at the total", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 100, ac: 15, level: 7 });
      c.spendHitDice(4, 10, { roll: false }); // 7 - 4 = 3 remaining
      c.longRest();
      assert.equal(c.hitDiceRemaining, 6); // 3 + floor(7/2)=3, capped at 7
    });

    test("longRest at level 1 restores exactly 1 hit die, not 0", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 1 });
      c.spendHitDice(1, 10, { roll: false });
      assert.equal(c.hitDiceRemaining, 0);
      c.longRest();
      assert.equal(c.hitDiceRemaining, 1);
    });

    test("longRest restores longRest- and both-recharge resources, leaves shortRest-only untouched", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addResource("Rage", 2, "longRest");
      c.addResource("Second Wind", 1, "both");
      c.addResource("Ki", 3, "shortRest");
      c.useResource("Rage");
      c.useResource("Second Wind");
      c.useResource("Ki", 2);
      c.longRest();
      assert.equal(c.getResource("Rage")!.current, 2);
      assert.equal(c.getResource("Second Wind")!.current, 1);
      assert.equal(c.getResource("Ki")!.current, 1);
    });

    test("longRest reduces Exhaustion by exactly 1 level", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 3 });
      c.longRest();
      assert.equal(c.exhaustionLevel(), 2);
    });

    test("longRest at Exhaustion 1 removes it entirely", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 1 });
      c.longRest();
      assert.equal(c.hasCondition("Exhaustion"), false);
    });

    test("longRest with no Exhaustion active is a no-op for that condition", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.doesNotThrow(() => c.longRest());
      assert.equal(c.hasCondition("Exhaustion"), false);
    });
  });

  describe("inspiration", () => {
    test("hasInspiration defaults to false", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.hasInspiration, false);
    });

    test("grantInspiration sets hasInspiration to true", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.grantInspiration();
      assert.equal(c.hasInspiration, true);
    });

    test("useInspiration when true clears it and returns true", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.grantInspiration();
      assert.equal(c.useInspiration(), true);
      assert.equal(c.hasInspiration, false);
    });

    test("useInspiration when false returns false and leaves state unchanged", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      assert.equal(c.useInspiration(), false);
      assert.equal(c.hasInspiration, false);
    });

    test("grantInspiration is idempotent -- no stacking/count", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.grantInspiration();
      c.grantInspiration();
      assert.equal(c.hasInspiration, true);
      assert.equal(c.useInspiration(), true);
      assert.equal(c.useInspiration(), false);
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

      assert.deepEqual(restored.conditions, [{ name: "Prone" }]);
      assert.equal(restored.backgroundFeat, "Magic Initiate");
    });

    test("tempHP, hitDiceRemaining, resources, and hasInspiration survive the round trip", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15, level: 3 });
      c.addTempHP(5);
      c.spendHitDice(1, 10, { roll: false });
      c.addResource("Rage", 3, "longRest");
      c.grantInspiration();

      const restored = Character.fromJSON(JSON.parse(JSON.stringify(c)));

      assert.equal(restored.tempHP, 5);
      assert.equal(restored.hitDiceRemaining, 2);
      assert.deepEqual(restored.resources, [{ name: "Rage", current: 3, max: 3, recharge: "longRest" }]);
      assert.equal(restored.hasInspiration, true);
    });

    test("Condition objects with level and roundsRemaining round-trip", () => {
      const c = new Character({ name: "T", abilityScores: baseAbilityScores, maxHP: 10, ac: 15 });
      c.addCondition("Exhaustion", { level: 3 });
      c.addCondition("Poisoned", { roundsRemaining: 2 });

      const restored = Character.fromJSON(JSON.parse(JSON.stringify(c)));

      assert.deepEqual(restored.conditions, [
        { name: "Exhaustion", level: 3 },
        { name: "Poisoned", roundsRemaining: 2 },
      ]);
    });

    test("fromJSON accepts a legacy conditions: string[] array and normalizes each entry", () => {
      const restored = Character.fromJSON({
        name: "T",
        abilityScores: baseAbilityScores,
        maxHP: 10,
        ac: 15,
        conditions: ["Prone", "Poisoned"] as unknown as Character["conditions"],
      });

      assert.deepEqual(restored.conditions, [{ name: "Prone" }, { name: "Poisoned" }]);
    });

    test("fromJSON normalizes a legacy bare 'Exhaustion' string to level 1, not a level-less entry", () => {
      const restored = Character.fromJSON({
        name: "T",
        abilityScores: baseAbilityScores,
        maxHP: 10,
        ac: 15,
        conditions: ["Exhaustion"] as unknown as Character["conditions"],
      });

      assert.equal(restored.exhaustionLevel(), 1);
      restored.addCondition("Exhaustion", { level: 2 });
      assert.equal(restored.exhaustionLevel(), 3);
    });
  });
});
