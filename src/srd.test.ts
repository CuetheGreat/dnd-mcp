import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { srdSlugify, findMonster, findEquipment, findMagicItem } from "./srd.js";

describe("srdSlugify", () => {
  test("lowercases and hyphenates", () => {
    assert.equal(srdSlugify("Goblin"), "goblin");
    assert.equal(srdSlugify("Adamantine Armor"), "adamantine-armor");
  });

  test("strips plus signs and collapses punctuation into hyphens", () => {
    assert.equal(srdSlugify("Ammunition, +1"), "ammunition-1");
  });
});

describe("findMonster", () => {
  test("returns the cached monster data", () => {
    const goblin = findMonster("Goblin") as { index: string; xp: number; hit_points: number };
    assert.equal(goblin.index, "goblin");
    assert.equal(goblin.xp, 50);
    assert.equal(goblin.hit_points, 7);
  });

  test("is case-insensitive", () => {
    const goblin = findMonster("gOBLIN") as { index: string };
    assert.equal(goblin.index, "goblin");
  });

  test("throws for an unknown monster", () => {
    assert.throws(() => findMonster("Nonexistent Creature"), /not found/);
  });
});

describe("findEquipment", () => {
  test("returns the cached equipment data", () => {
    const longsword = findEquipment("Longsword") as {
      index: string;
      damage: { damage_dice: string };
    };
    assert.equal(longsword.index, "longsword");
    assert.equal(longsword.damage.damage_dice, "1d8");
  });

  test("throws for unknown equipment", () => {
    assert.throws(() => findEquipment("Nonexistent Item"), /not found/);
  });
});

describe("findMagicItem", () => {
  test("returns the cached magic item data", () => {
    const armor = findMagicItem("Adamantine Armor") as { index: string };
    assert.equal(armor.index, "adamantine-armor");
  });

  test("throws for an unknown magic item", () => {
    assert.throws(() => findMagicItem("Nonexistent Artifact"), /not found/);
  });
});
