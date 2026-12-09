import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  ABILITY_CHECK_FLAVOR,
  ATTACK_FLAVOR,
  DAMAGE_ROLL_FLAVOR,
  DEATH_SAVE_FLAVOR,
  D20_ROLL_FLAVOR,
  GENERIC_CHECK_FLAVOR,
  GENERIC_ROLL_FLAVOR,
  IMMUNE_HIT_FLAVOR,
  SAVING_THROW_FLAVOR,
  flavorForAttack,
  flavorForCheck,
  flavorForD20,
  flavorForDamage,
  flavorForDeathSave,
  flavorForGenericCheck,
  flavorForRoll,
  tierFromMargin,
  tierFromQuality,
} from "./flavor.js";
import type { CheckResult, D20RollResult, DamageRollResult, RollResult } from "./dice.js";
import type { AttackResult } from "./character.js";

function d20(overrides: Partial<D20RollResult> = {}): D20RollResult {
  return {
    rolls: [10],
    chosen: 10,
    modifier: 0,
    total: 10,
    mode: "normal",
    isCriticalHit: false,
    isCriticalMiss: false,
    ...overrides,
  };
}

describe("tierFromMargin", () => {
  test("bands successes by margin", () => {
    assert.equal(tierFromMargin(true, false, false, 12), "criticalSuccess");
    assert.equal(tierFromMargin(true, false, false, 7), "strongSuccess");
    assert.equal(tierFromMargin(true, false, false, 1), "marginalSuccess");
    assert.equal(tierFromMargin(true, false, false, 0), "marginalSuccess");
  });

  test("bands failures by margin", () => {
    assert.equal(tierFromMargin(false, false, false, -1), "failure");
    assert.equal(tierFromMargin(false, false, false, -9), "failure");
    assert.equal(tierFromMargin(false, false, false, -10), "criticalFailure");
  });

  test("a natural 20 is always a critical success, regardless of margin", () => {
    assert.equal(tierFromMargin(true, true, false, 0), "criticalSuccess");
  });

  test("a natural 1 is always a critical failure, regardless of margin", () => {
    assert.equal(tierFromMargin(false, false, true, -1), "criticalFailure");
  });
});

describe("tierFromQuality", () => {
  test("bands by percentile of the possible range", () => {
    assert.equal(tierFromQuality(20, 1, 20), "criticalSuccess");
    assert.equal(tierFromQuality(16, 1, 20), "strongSuccess");
    assert.equal(tierFromQuality(10, 1, 20), "marginalSuccess");
    assert.equal(tierFromQuality(4, 1, 20), "failure");
    assert.equal(tierFromQuality(1, 1, 20), "criticalFailure");
  });

  test("doesn't divide by zero when min equals max", () => {
    assert.equal(tierFromQuality(5, 5, 5), "criticalSuccess");
  });
});

describe("flavorForCheck", () => {
  test("returns an ability-check line for a strong success on a str check", () => {
    const result: CheckResult = { roll: d20({ total: 18 }), dc: 10, success: true };
    const flavor = flavorForCheck(result, "str", false);
    assert.ok(ABILITY_CHECK_FLAVOR.str.strongSuccess.includes(flavor));
  });

  test("returns a saving-throw line (distinct table) when isSavingThrow is true", () => {
    const result: CheckResult = { roll: d20({ total: 18 }), dc: 10, success: true };
    const flavor = flavorForCheck(result, "str", true);
    assert.ok(SAVING_THROW_FLAVOR.str.strongSuccess.includes(flavor));
  });

  test("a nat 1 check that fails picks a critical-failure line", () => {
    const result: CheckResult = {
      roll: d20({ chosen: 1, total: 1, isCriticalMiss: true }),
      dc: 10,
      success: false,
    };
    const flavor = flavorForCheck(result, "cha", false);
    assert.ok(ABILITY_CHECK_FLAVOR.cha.criticalFailure.includes(flavor));
  });
});

describe("flavorForGenericCheck", () => {
  test("has no ability context, uses the generic table", () => {
    const result: CheckResult = { roll: d20({ total: 13 }), dc: 10, success: true };
    const flavor = flavorForGenericCheck(result);
    assert.ok(GENERIC_CHECK_FLAVOR.marginalSuccess.includes(flavor));
  });
});

describe("flavorForAttack", () => {
  test("a hit that does no damage (immune target) never reads as a damaging blow", () => {
    const damage: DamageRollResult = { notation: "1d8", rolls: [8], modifier: 0, critical: true, flatBonus: 0, total: 0 };
    const result: AttackResult = { roll: d20({ total: 25, isCriticalHit: true }), targetAC: 14, hit: true, damage };
    assert.ok(IMMUNE_HIT_FLAVOR.includes(flavorForAttack(result, "str")));
  });

  test("a clean hit well above AC picks a strong-success attack line", () => {
    const result: AttackResult = { roll: d20({ total: 20 }), targetAC: 14, hit: true, damage: null };
    const flavor = flavorForAttack(result, "dex");
    assert.ok(ATTACK_FLAVOR.dex.strongSuccess.includes(flavor));
  });

  test("a miss picks a failure attack line", () => {
    const result: AttackResult = { roll: d20({ total: 8 }), targetAC: 14, hit: false, damage: null };
    const flavor = flavorForAttack(result, "str");
    assert.ok(ATTACK_FLAVOR.str.failure.includes(flavor));
  });
});

describe("flavorForDeathSave", () => {
  test("a nat 20 picks the critical-success death-save line", () => {
    const flavor = flavorForDeathSave({ roll: d20({ chosen: 20, total: 20, isCriticalHit: true }), success: true });
    assert.ok(DEATH_SAVE_FLAVOR.criticalSuccess.includes(flavor));
  });

  test("a nat 1 picks the critical-failure death-save line", () => {
    const flavor = flavorForDeathSave({ roll: d20({ chosen: 1, total: 1, isCriticalMiss: true }), success: false });
    assert.ok(DEATH_SAVE_FLAVOR.criticalFailure.includes(flavor));
  });
});

describe("flavorForRoll", () => {
  test("a near-max roll picks a critical-success generic-roll line", () => {
    const result: RollResult = { notation: "2d6", rolls: [6, 6], modifier: 0, total: 12 };
    const flavor = flavorForRoll(result);
    assert.ok(GENERIC_ROLL_FLAVOR.criticalSuccess.includes(flavor));
  });

  test("a near-min roll picks a critical-failure generic-roll line", () => {
    const result: RollResult = { notation: "2d6", rolls: [1, 1], modifier: 0, total: 2 };
    const flavor = flavorForRoll(result);
    assert.ok(GENERIC_ROLL_FLAVOR.criticalFailure.includes(flavor));
  });
});

describe("flavorForD20", () => {
  test("bands purely on the chosen face value", () => {
    assert.ok(D20_ROLL_FLAVOR.criticalSuccess.includes(flavorForD20(d20({ chosen: 20 }))));
    assert.ok(D20_ROLL_FLAVOR.criticalFailure.includes(flavorForD20(d20({ chosen: 1 }))));
  });

  test("only a natural 20 or 1 gets a line that names one", () => {
    for (const chosen of [2, 3]) assert.ok(D20_ROLL_FLAVOR.failure.includes(flavorForD20(d20({ chosen }))));
    for (const chosen of [18, 19]) assert.ok(D20_ROLL_FLAVOR.strongSuccess.includes(flavorForD20(d20({ chosen }))));
  });
});

describe("flavorForDamage", () => {
  test("a near-max damage roll picks a critical-success damage line", () => {
    const result: DamageRollResult = {
      notation: "2d6",
      rolls: [6, 6],
      modifier: 0,
      critical: false,
      flatBonus: 0,
      total: 12,
    };
    assert.ok(DAMAGE_ROLL_FLAVOR.criticalSuccess.includes(flavorForDamage(result)));
  });

  test("a critical hit is floored at strongSuccess even on weak dice", () => {
    const result: DamageRollResult = {
      notation: "2d6",
      rolls: [1, 1, 1, 1],
      modifier: 0,
      critical: true,
      flatBonus: 0,
      total: 4,
    };
    assert.ok(DAMAGE_ROLL_FLAVOR.strongSuccess.includes(flavorForDamage(result)));
  });

  test("vulnerable/resistant scaling of total doesn't skew the tier off the raw dice", () => {
    const result: DamageRollResult = {
      notation: "2d6",
      rolls: [6, 6],
      modifier: 0,
      critical: false,
      flatBonus: 0,
      total: 24, // doubled by vulnerable, but the dice themselves were max
    };
    assert.ok(DAMAGE_ROLL_FLAVOR.criticalSuccess.includes(flavorForDamage(result)));
  });
});

describe("flavor text", () => {
  // dm-persona.md asks for points stated directly; the suggested lines must model that, never the "not X, but Y" reframe.
  test("no line uses the banned \"not ... but ...\" construction", () => {
    const tables = [
      ...Object.values(ABILITY_CHECK_FLAVOR),
      ...Object.values(SAVING_THROW_FLAVOR),
      ...Object.values(ATTACK_FLAVOR),
      DEATH_SAVE_FLAVOR,
      GENERIC_CHECK_FLAVOR,
      GENERIC_ROLL_FLAVOR,
      D20_ROLL_FLAVOR,
      DAMAGE_ROLL_FLAVOR,
    ];
    const lines = [...tables.flatMap(table => Object.values(table).flat()), ...IMMUNE_HIT_FLAVOR];
    const banned = lines.filter(line => /\bnot\b[^.]*\bbut\b/i.test(line));
    assert.deepEqual(banned, []);
  });
});
