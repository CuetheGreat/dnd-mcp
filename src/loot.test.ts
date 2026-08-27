import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { generateMagicItemLoot, generateEquipmentLoot } from "./loot.js";
import { listMagicItems, listEquipment } from "./srd.js";
import { listMagicItems2024, listEquipment2024 } from "./srd2024.js";

const ALL_RARITIES = new Set(listMagicItems().map(i => i.rarity));
const MAGIC_ITEM_NAMES = new Set(listMagicItems().map(i => i.name));
const EQUIPMENT_NAMES = new Set(listEquipment().map(i => i.name));
const MAGIC_ITEM_NAMES_2024 = new Set(listMagicItems2024().map(i => i.name));
const EQUIPMENT_NAMES_2024 = new Set(listEquipment2024().map(i => i.name));

describe("generateMagicItemLoot", () => {
  test("throws for a partyLevel outside 1-20", () => {
    assert.throws(() => generateMagicItemLoot(0), /partyLevel must be between 1 and 20/);
    assert.throws(() => generateMagicItemLoot(21), /partyLevel must be between 1 and 20/);
  });

  test("always returns a real cached magic item name and a real rarity", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateMagicItemLoot(10);
      assert.ok(MAGIC_ITEM_NAMES.has(result.name), `${result.name} should be a cached magic item`);
      assert.ok(ALL_RARITIES.has(result.rarity), `${result.rarity} should be a real SRD rarity`);
    }
  });

  test("defaults to the 2014 ruleset and echoes it back", () => {
    const result = generateMagicItemLoot(10);
    assert.equal(result.ruleset, "2014");
  });

  test("an explicit ruleset is echoed back unchanged", () => {
    assert.equal(generateMagicItemLoot(10, "2014").ruleset, "2014");
    assert.equal(generateMagicItemLoot(10, "2024").ruleset, "2024");
  });

  test("never returns 'Varies' -- it isn't a real rarity tier", () => {
    for (let i = 0; i < 100; i++) {
      assert.notEqual(generateMagicItemLoot(20).rarity, "Varies");
    }
  });

  test("a low-level party never rolls above Uncommon", () => {
    for (let i = 0; i < 100; i++) {
      const { rarity } = generateMagicItemLoot(2);
      assert.ok(rarity === "Common" || rarity === "Uncommon", `unexpected rarity ${rarity} at level 2`);
    }
  });

  test("Rare only becomes eligible once the party reaches level 5", () => {
    for (let i = 0; i < 100; i++) {
      assert.notEqual(generateMagicItemLoot(4).rarity, "Rare");
    }
    // Not a guarantee any single roll lands Rare, but across many rolls at level 10 it should show up.
    const rarities = Array.from({ length: 300 }, () => generateMagicItemLoot(10).rarity);
    assert.ok(rarities.includes("Rare"), "expected at least one Rare roll across 300 samples at level 10");
  });

  test("Legendary only becomes eligible at level 17+", () => {
    for (let i = 0; i < 100; i++) {
      assert.notEqual(generateMagicItemLoot(16).rarity, "Legendary");
    }
  });
});

describe("generateMagicItemLoot with ruleset: \"2024\" (opt-in)", () => {
  test("always returns a real cached 2024 magic item name and a real rarity", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateMagicItemLoot(10, "2024");
      assert.ok(MAGIC_ITEM_NAMES_2024.has(result.name), `${result.name} should be a cached 2024 magic item`);
      assert.equal(result.ruleset, "2024");
    }
  });

  test("a low-level party never rolls above Uncommon", () => {
    for (let i = 0; i < 100; i++) {
      const { rarity } = generateMagicItemLoot(2, "2024");
      assert.ok(rarity === "Common" || rarity === "Uncommon", `unexpected rarity ${rarity} at level 2`);
    }
  });
});

describe("generateEquipmentLoot", () => {
  test("always returns a real cached equipment name", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateEquipmentLoot();
      assert.ok(EQUIPMENT_NAMES.has(result.name), `${result.name} should be cached equipment`);
    }
  });

  test("defaults to the 2014 ruleset and echoes it back", () => {
    assert.equal(generateEquipmentLoot().ruleset, "2014");
  });

  test("an explicit ruleset is echoed back unchanged", () => {
    assert.equal(generateEquipmentLoot("2014").ruleset, "2014");
    assert.equal(generateEquipmentLoot("2024").ruleset, "2024");
  });
});

describe("generateEquipmentLoot with ruleset: \"2024\" (opt-in)", () => {
  test("always returns a real cached 2024 equipment name", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateEquipmentLoot("2024");
      assert.ok(EQUIPMENT_NAMES_2024.has(result.name), `${result.name} should be cached 2024 equipment`);
      assert.equal(result.ruleset, "2024");
    }
  });
});
