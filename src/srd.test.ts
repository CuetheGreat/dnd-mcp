import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  srdSlugify,
  findMonster,
  findEquipment,
  findMagicItem,
  findCondition,
  listConditions,
  listMagicItems,
  listEquipment,
} from "./srd.js";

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

describe("findCondition", () => {
  test("returns the cached condition data", () => {
    const prone = findCondition("Prone") as { index: string; desc: string[] };
    assert.equal(prone.index, "prone");
    assert.ok(prone.desc.length > 0);
  });

  test("is case-insensitive", () => {
    const prone = findCondition("pRONE") as { index: string };
    assert.equal(prone.index, "prone");
  });

  test("throws for an unknown condition", () => {
    assert.throws(() => findCondition("Nonexistent Condition"), /not found/);
  });
});

describe("listConditions", () => {
  test("returns all 15 SRD conditions", () => {
    const conditions = listConditions();
    assert.equal(conditions.length, 15);
    assert.ok(conditions.includes("Prone"));
    assert.ok(conditions.includes("Poisoned"));
  });
});

describe("listMagicItems", () => {
  test("returns all 362 cached magic items, each with a name and rarity", () => {
    const items = listMagicItems();
    assert.equal(items.length, 362);
    const ring = items.find(i => i.name === "Ring of Protection");
    assert.deepEqual(ring, { name: "Ring of Protection", rarity: "Rare" });
  });
});

describe("listEquipment", () => {
  test("returns all 237 cached equipment entries", () => {
    const items = listEquipment();
    assert.equal(items.length, 237);
    assert.ok(items.some(i => i.name === "Longsword"));
  });
});
