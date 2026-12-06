import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  parseNotation,
  rollNotation,
  rollD20,
  rollCheck,
  rollDamage,
  uniformPick,
  roll4d6DropLowest,
  generateInitiativeList,
  DiceNotationError,
  oracleResult,
} from "./dice.js";

describe("parseNotation", () => {
  test("handles implicit count and modifier", () => {
    assert.deepEqual(parseNotation("d20"), { count: 1, sides: 20, modifier: 0 });
    assert.deepEqual(parseNotation("3d6+2"), { count: 3, sides: 6, modifier: 2 });
    assert.deepEqual(parseNotation("2d4-1"), { count: 2, sides: 4, modifier: -1 });
  });

  test("rejects malformed notation", () => {
    assert.throws(() => parseNotation("d"), DiceNotationError);
    assert.throws(() => parseNotation("6"), DiceNotationError);
    assert.throws(() => parseNotation("101d6"), DiceNotationError);
  });
});

describe("rollNotation", () => {
  test("totals match individual rolls plus modifier", () => {
    const result = rollNotation("4d6+3");
    assert.equal(result.rolls.length, 4);
    for (const r of result.rolls) assert.ok(r >= 1 && r <= 6);
    assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3);
  });
});

describe("rollD20", () => {
  test("advantage keeps the higher of two rolls", () => {
    const result = rollD20({ advantage: true });
    assert.equal(result.rolls.length, 2);
    assert.equal(result.chosen, Math.max(...result.rolls));
  });

  test("disadvantage keeps the lower of two rolls", () => {
    const result = rollD20({ disadvantage: true });
    assert.equal(result.rolls.length, 2);
    assert.equal(result.chosen, Math.min(...result.rolls));
  });

  test("advantage and disadvantage cancel out to a normal roll", () => {
    const result = rollD20({ advantage: true, disadvantage: true });
    assert.equal(result.mode, "normal");
    assert.equal(result.rolls.length, 1);
  });
});

describe("rollCheck", () => {
  test("succeeds only when total meets or beats the DC", () => {
    const failing = rollCheck(999, { modifier: 0 });
    assert.equal(failing.success, false);
    const passing = rollCheck(-999, { modifier: 0 });
    assert.equal(passing.success, true);
  });
});

describe("rollDamage", () => {
  test("totals match individual rolls plus modifier", () => {
    const result = rollDamage("2d6+3");
    assert.equal(result.rolls.length, 2);
    assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3);
  });

  test("on a critical hit, doubles the dice, not the modifier", () => {
    const result = rollDamage("2d6+3", true);
    assert.equal(result.rolls.length, 4);
    for (const r of result.rolls) assert.ok(r >= 1 && r <= 6);
    assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3);
  });

  test("vulnerable doubles the total", () => {
    const result = rollDamage("2d6+3", false, true, false);
    const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier;
    assert.equal(result.total, base * 2);
  });

  test("resistant halves the total, rounded down", () => {
    const result = rollDamage("2d6+3", false, false, true);
    const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier;
    assert.equal(result.total, Math.floor(base / 2));
  });

  test("vulnerable and resistant cancel out to normal damage", () => {
    const result = rollDamage("2d6+3", false, true, true);
    const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier;
    assert.equal(result.total, base);
  });

  test("flatBonus defaults to 0 and is included in the reported result", () => {
    const result = rollDamage("2d6+3");
    assert.equal(result.flatBonus, 0);
  });

  test("flatBonus adds to the total on top of the notation's own modifier", () => {
    const result = rollDamage("2d6+3", false, false, false, 1);
    assert.equal(result.flatBonus, 1);
    assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3 + 1);
  });

  test("on a critical hit, flatBonus is not doubled (only the dice are)", () => {
    const result = rollDamage("2d6+3", true, false, false, 1);
    assert.equal(result.rolls.length, 4);
    assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3 + 1);
  });

  test("resistant halves flatBonus along with the rest of the total", () => {
    const result = rollDamage("2d6+3", false, false, true, 1);
    const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier + result.flatBonus;
    assert.equal(result.total, Math.floor(base / 2));
  });

  test("vulnerable doubles flatBonus along with the rest of the total", () => {
    const result = rollDamage("2d6+3", false, true, false, 1);
    const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier + result.flatBonus;
    assert.equal(result.total, base * 2);
  });
});

describe("roll4d6DropLowest", () => {
  test("drops the lowest die and does not mutate the reported rolls", () => {
    const result = roll4d6DropLowest();
    assert.equal(result.rolls.length, 4);
    for (const r of result.rolls) assert.ok(r >= 1 && r <= 6);
    assert.equal(result.dropped, Math.min(...result.rolls));
    assert.equal(result.kept.length, 3);
    assert.equal(result.total, result.kept.reduce((a, b) => a + b, 0));
    assert.equal(result.total + result.dropped, result.rolls.reduce((a, b) => a + b, 0));
  });
});

describe("generateInitiativeList", () => {
  test("applies each combatant's modifier to their roll", () => {
    const result = generateInitiativeList([
      { name: "Grog", modifier: 100 },
      { name: "Vax", modifier: -100 },
    ]);
    const grog = result.sortedList.find((c) => c.name === "Grog")!;
    const vax = result.sortedList.find((c) => c.name === "Vax")!;
    assert.ok(grog.initiative > 0);
    assert.ok(vax.initiative < 0);
  });

  test("sorts highest initiative first", () => {
    const result = generateInitiativeList([
      { name: "A", modifier: -100 },
      { name: "B", modifier: 100 },
      { name: "C", modifier: 0 },
    ]);
    assert.deepEqual(
      result.sortedList.map((c) => c.name),
      ["B", "C", "A"],
    );
  });

  test("defaults a missing modifier to 0", () => {
    const result = generateInitiativeList([{ name: "Solo" }]);
    assert.equal(result.sortedList.length, 1);
    assert.ok(result.sortedList[0].initiative >= 1 && result.sortedList[0].initiative <= 20);
  });
});

describe("rollDamage floor", () => {
  test("a big negative modifier never deals negative damage", () => {
    for (let i = 0; i < 20; i++) {
      assert.equal(rollDamage("1d2-5").total, 0);
      assert.equal(rollDamage("1d2-5", false, false, true).total, 0);
    }
  });
});

describe("uniformPick", () => {
  test("throws on an empty list instead of returning undefined", () => {
    assert.throws(() => uniformPick([]), /no entries/);
  });

  test("returns one of the entries", () => {
    assert.ok(["a", "b"].includes(uniformPick(["a", "b"])));
  });
});

describe("oracleResult", () => {
  test("bands follow the likelihood: even is 1-10 yes-and, 11-50 yes, 51-90 no, 91-100 no-but", () => {
    assert.equal(oracleResult(10, "even").answer, "yes, and");
    assert.equal(oracleResult(12, "even").answer, "yes");
    assert.equal(oracleResult(50, "even").answer, "yes");
    assert.equal(oracleResult(51, "even").answer, "no");
    assert.equal(oracleResult(90, "even").answer, "no");
    assert.equal(oracleResult(91, "even").answer, "no, but");
  });

  test("likelihood shifts the yes threshold", () => {
    assert.equal(oracleResult(60, "likely").answer, "yes");
    assert.equal(oracleResult(20, "unlikely").answer, "yes");
    assert.equal(oracleResult(31, "unlikely").answer, "no");
  });

  test("doubles add a random event; 100 does not", () => {
    assert.equal(oracleResult(44, "even", () => "a complication arrives").randomEvent, "a complication arrives");
    assert.equal(oracleResult(100, "even").randomEvent, undefined);
    assert.equal(oracleResult(45, "even").randomEvent, undefined);
  });
});

describe("fixed damage", () => {
  test("a plain number deals exactly that, with no dice to double on a crit", () => {
    assert.equal(rollDamage("1").total, 1);
    assert.equal(rollDamage("1", true).total, 1);
    assert.equal(rollDamage("3", false, false, true).total, 1);
    assert.deepEqual(rollDamage("2").rolls, []);
  });
});

describe("rollD20 critOn", () => {
  test("a 19 crits when critOn is 19, and only 20 does by default", () => {
    for (let i = 0; i < 500; i++) {
      const wide = rollD20({ critOn: 19 });
      assert.equal(wide.isCriticalHit, wide.chosen >= 19);
      const plain = rollD20({});
      assert.equal(plain.isCriticalHit, plain.chosen === 20);
    }
  });
});
