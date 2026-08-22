import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseNotation,
  rollNotation,
  rollD20,
  rollCheck,
  rollDamage,
  roll4d6DropLowest,
  DiceNotationError,
} from "./dice.js";

test("parseNotation handles implicit count and modifier", () => {
  assert.deepEqual(parseNotation("d20"), { count: 1, sides: 20, modifier: 0 });
  assert.deepEqual(parseNotation("3d6+2"), { count: 3, sides: 6, modifier: 2 });
  assert.deepEqual(parseNotation("2d4-1"), { count: 2, sides: 4, modifier: -1 });
});

test("parseNotation rejects malformed notation", () => {
  assert.throws(() => parseNotation("d"), DiceNotationError);
  assert.throws(() => parseNotation("6"), DiceNotationError);
  assert.throws(() => parseNotation("101d6"), DiceNotationError);
});

test("rollNotation totals match individual rolls plus modifier", () => {
  const result = rollNotation("4d6+3");
  assert.equal(result.rolls.length, 4);
  for (const r of result.rolls) assert.ok(r >= 1 && r <= 6);
  assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3);
});

test("rollD20 advantage keeps the higher of two rolls", () => {
  const result = rollD20({ advantage: true });
  assert.equal(result.rolls.length, 2);
  assert.equal(result.chosen, Math.max(...result.rolls));
});

test("rollD20 disadvantage keeps the lower of two rolls", () => {
  const result = rollD20({ disadvantage: true });
  assert.equal(result.rolls.length, 2);
  assert.equal(result.chosen, Math.min(...result.rolls));
});

test("rollD20 advantage and disadvantage cancel out to a normal roll", () => {
  const result = rollD20({ advantage: true, disadvantage: true });
  assert.equal(result.mode, "normal");
  assert.equal(result.rolls.length, 1);
});

test("rollCheck succeeds only when total meets or beats the DC", () => {
  const failing = rollCheck(999, { modifier: 0 });
  assert.equal(failing.success, false);
  const passing = rollCheck(-999, { modifier: 0 });
  assert.equal(passing.success, true);
});

test("rollDamage totals match individual rolls plus modifier", () => {
  const result = rollDamage("2d6+3");
  assert.equal(result.rolls.length, 2);
  assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3);
});

test("rollDamage on a critical hit doubles the dice, not the modifier", () => {
  const result = rollDamage("2d6+3", true);
  assert.equal(result.rolls.length, 4);
  for (const r of result.rolls) assert.ok(r >= 1 && r <= 6);
  assert.equal(result.total, result.rolls.reduce((a, b) => a + b, 0) + 3);
});

test("rollDamage vulnerable doubles the total", () => {
  const result = rollDamage("2d6+3", false, true, false);
  const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier;
  assert.equal(result.total, base * 2);
});

test("rollDamage resistant halves the total, rounded down", () => {
  const result = rollDamage("2d6+3", false, false, true);
  const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier;
  assert.equal(result.total, Math.floor(base / 2));
});

test("rollDamage vulnerable and resistant cancel out to normal damage", () => {
  const result = rollDamage("2d6+3", false, true, true);
  const base = result.rolls.reduce((a, b) => a + b, 0) + result.modifier;
  assert.equal(result.total, base);
});

test("roll4d6DropLowest drops the lowest die and does not mutate the reported rolls", () => {
  const result = roll4d6DropLowest();
  assert.equal(result.rolls.length, 4);
  for (const r of result.rolls) assert.ok(r >= 1 && r <= 6);
  assert.equal(result.dropped, Math.min(...result.rolls));
  assert.equal(result.kept.length, 3);
  assert.equal(result.total, result.kept.reduce((a, b) => a + b, 0));
  assert.equal(result.total + result.dropped, result.rolls.reduce((a, b) => a + b, 0));
});
