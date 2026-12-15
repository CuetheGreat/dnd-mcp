import "./testDataDir.js";
import { describe, test, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { generateMagicItemLoot, generateEquipmentLoot, inventoryName, lootCreature, lootTables, scrollSpellLevel } from "./loot.js";
import { parseNotation } from "./dice.js";
import { findMonster, findEquipment, listMagicItems, listEquipment } from "./srd.js";
import { ammunitionFor, findEquipment2024, listMagicItems2024, listEquipment2024, spellsOfLevel2024 } from "./srd2024.js";
import { lootLine } from "./summary.js";

const ALL_RARITIES = new Set(listMagicItems().map(i => i.rarity));
const MAGIC_ITEM_NAMES = new Set(listMagicItems().map(i => i.name));
const EQUIPMENT_NAMES = new Set(listEquipment().map(i => i.name));
const MAGIC_ITEM_NAMES_2024 = new Set([...listMagicItems2024().map(i => i.name), "Potion of Healing", "Spell Scroll"]);
const EQUIPMENT_NAMES_2024 = new Set(listEquipment2024().map(i => i.name));

describe("generateMagicItemLoot", () => {
  test("throws for a partyLevel outside 1-20", () => {
    assert.throws(() => generateMagicItemLoot(0), /partyLevel must be between 1 and 20/);
    assert.throws(() => generateMagicItemLoot(21), /partyLevel must be between 1 and 20/);
  });

  test("always returns a real cached magic item name and a real rarity", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateMagicItemLoot(10);
      assert.ok(MAGIC_ITEM_NAMES_2024.has(result.name), `${result.name} should be a cached magic item`);
      assert.ok(ALL_RARITIES.has(result.rarity), `${result.rarity} should be a real SRD rarity`);
    }
  });

  test("defaults to the 2024 ruleset and echoes it back", () => {
    const result = generateMagicItemLoot(10);
    assert.equal(result.ruleset, "2024");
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

  test("Common never rolls at level 17+", () => {
    for (let i = 0; i < 100; i++) {
      assert.notEqual(generateMagicItemLoot(17).rarity, "Common");
      assert.notEqual(generateMagicItemLoot(20, "2014").rarity, "Common");
    }
  });
});

describe("generateMagicItemLoot with ruleset: \"2014\"", () => {
  test("always returns a real cached 2014 magic item name", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateMagicItemLoot(10, "2014");
      assert.ok(MAGIC_ITEM_NAMES.has(result.name), `${result.name} should be a cached 2014 magic item`);
      assert.equal(result.ruleset, "2014");
    }
  });

  test("the 2024 Common pool includes Potion of Healing and Spell Scroll", () => {
    const names = new Set(Array.from({ length: 300 }, () => generateMagicItemLoot(1, "2024")).filter(r => r.rarity === "Common").map(r => r.name));
    assert.ok(names.has("Potion of Healing") && names.has("Spell Scroll"), [...names].join(", "));
  });

  test("a low-level party never rolls above Uncommon", () => {
    for (let i = 0; i < 100; i++) {
      const { rarity } = generateMagicItemLoot(2, "2014");
      assert.ok(rarity === "Common" || rarity === "Uncommon", `unexpected rarity ${rarity} at level 2`);
    }
  });
});

describe("spell scrolls roll their spell", () => {
  /** Plays back the given rolls, then 0. */
  const rolls = (...values: number[]) => () => values.shift() ?? 0;
  /** The roll that makes uniformPick land on `entry`. */
  const rollFor = (list: string[], entry: string) => (list.indexOf(entry) + 0.5) / list.length;
  const families = (items: { name: string; rarity: string }[], rarity: string) =>
    [...new Set(items.filter(i => i.rarity === rarity).map(i => i.name.replace(/ \(.*\)$/, "")))];

  test("a 2024 Spell Scroll comes with a real cantrip or level 1 spell", () => {
    const common = families([...listMagicItems2024(), { name: "Potion of Healing", rarity: "Common" }, { name: "Spell Scroll", rarity: "Common" }], "Common");
    for (const [levelRoll, level] of [[0.1, 0], [0.9, 1]] as const) {
      // Level 1: 0.1 lands on Common; then the family, the variant, the spell level, the spell.
      const scroll = generateMagicItemLoot(1, "2024", rolls(0.1, rollFor(common, "Spell Scroll"), 0, levelRoll, 0.5));
      assert.equal(scroll.name, "Spell Scroll");
      assert.ok(spellsOfLevel2024(level).includes(scroll.spell!), `${scroll.spell} should be a level ${level} spell`);
    }
  });

  test("a 2014 Spell Scroll (3rd) gets a level 3 spell", () => {
    const uncommon = families(listMagicItems(), "Uncommon");
    // Level 1: 0.9 lands on Uncommon; the Uncommon scrolls are (2nd) then (3rd).
    const scroll = generateMagicItemLoot(1, "2014", rolls(0.9, rollFor(uncommon, "Spell Scroll"), 0.75, 0.5));
    assert.equal(scroll.name, "Spell Scroll (3rd)");
    assert.ok(spellsOfLevel2024(3).includes(scroll.spell!), `${scroll.spell} should be a level 3 spell`);
  });

  test("scrollSpellLevel reads the bracket and ignores other items", () => {
    assert.equal(scrollSpellLevel("Spell Scroll (Cantrip)"), 0);
    assert.equal(scrollSpellLevel("Spell Scroll (9th)"), 9);
    assert.equal(scrollSpellLevel("Potion of Healing"), undefined);
  });

  test("other items carry no spell key", () => {
    const item = generateMagicItemLoot(1, "2024", rolls(0.1, 0, 0));
    assert.notEqual(item.name, "Spell Scroll");
    assert.ok(!("spell" in item));
  });

  test("the sheet name and the loot line show the spell", () => {
    const scroll = { name: "Spell Scroll", rarity: "Common" as const, ruleset: "2024" as const, spell: "Sleep" };
    assert.equal(inventoryName(scroll), "Spell Scroll: Sleep");
    assert.equal(inventoryName({ name: "Dagger" }), "Dagger");
    assert.equal(lootLine({ creature: "Mage", items: [scroll], gp: 0 }), "Mage carried: Spell Scroll (common magic item, Sleep)");
  });
});

describe("generateEquipmentLoot", () => {
  test("always returns a real cached equipment name", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateEquipmentLoot();
      assert.ok(EQUIPMENT_NAMES_2024.has(result.name), `${result.name} should be cached equipment`);
    }
  });

  test("defaults to the 2024 ruleset and echoes it back", () => {
    assert.equal(generateEquipmentLoot().ruleset, "2024");
  });

  test("an explicit ruleset is echoed back unchanged", () => {
    assert.equal(generateEquipmentLoot("2014").ruleset, "2014");
    assert.equal(generateEquipmentLoot("2024").ruleset, "2024");
  });
});

describe("generateEquipmentLoot never drops a mount or vehicle", () => {
  for (const [ruleset, find] of [["2014", findEquipment], ["2024", findEquipment2024]] as const) {
    test(`${ruleset}: 300 rolls`, () => {
      const excluded = new Set(lootTables().equipmentExcludedCategories);
      for (let i = 0; i < 300; i++) {
        const { name } = generateEquipmentLoot(ruleset);
        const entry = find(name) as { category?: { name: string }; equipment_category?: { name: string } };
        const category = entry.category?.name ?? entry.equipment_category?.name;
        assert.ok(category && !excluded.has(category), `${name} (${category})`);
      }
    });
  }
});

describe("generateEquipmentLoot with ruleset: \"2014\"", () => {
  test("always returns a real cached 2014 equipment name", () => {
    for (let i = 0; i < 50; i++) {
      const result = generateEquipmentLoot("2014");
      assert.ok(EQUIPMENT_NAMES.has(result.name), `${result.name} should be cached 2014 equipment`);
      assert.equal(result.ruleset, "2014");
    }
  });
});

describe("lootCreature", () => {
  afterEach(() => mock.restoreAll());
  const high = () => mock.method(Math, "random", () => 0.99); // dice at max, magic-item roll misses

  test("a goblin drops the weapons it attacks with, their ammunition and the armor it wears", () => {
    high();
    const loot = lootCreature(findMonster("goblin"));
    assert.deepEqual(loot.items.map(i => i.name).sort(), ["Arrows (20)", "Leather Armor", "Scimitar", "Shield", "Shortbow"]);
    assert.ok(loot.items.every(i => i.ruleset === "2024" && EQUIPMENT_NAMES_2024.has(i.name)));
  });

  test("an attack named after something that isn't a weapon or armor drops no gear", () => {
    high();
    const bard = { name: "Satyr Piper", type: "fey", challenge_rating: 1, armor_class: [{}], actions: [{ name: "Horn" }, { name: "Flute" }, { name: "Rope" }] };
    assert.deepEqual(lootCreature(bard), { creature: "Satyr Piper", items: [], gp: 0 });
  });

  test("a beast carries nothing, not even by luck", () => {
    mock.method(Math, "random", () => 0);
    assert.deepEqual(lootCreature(findMonster("wolf")), { creature: "Wolf", items: [], gp: 0 });
  });

  test("a bandit drops a 2024 Light Crossbow and its bolts", () => {
    high();
    const names = lootCreature(findMonster("bandit")).items.map(i => i.name);
    assert.ok(names.includes("Light Crossbow") && names.includes("Bolts (20)"), names.join(", "));
  });

  test("a weapon named the 2014 way round still matches (Crossbow, Heavy -> Heavy Crossbow)", () => {
    high();
    const raw = { name: "Arbalester", type: "humanoid", challenge_rating: 1, armor_class: [{}], actions: [{ name: "Crossbow, Heavy" }] };
    assert.deepEqual(lootCreature(raw).items.map(i => i.name).sort(), ["Bolts (20)", "Heavy Crossbow"]);
  });

  test("coins grow with challenge rating", () => {
    high();
    assert.equal(lootCreature(findMonster("goblin")).gp, 3); // CR 1/4: 1d6 x 0.5 gp
    assert.equal(lootCreature(findMonster("bandit-captain")).gp, 18); // CR 2: 3d6 gp
    assert.equal(lootCreature(findMonster("gladiator")).gp, 42); // CR 5: 7d6 gp
  });

  test("a Pistol or Musket drops firearm bullets, a Sling drops sling bullets", () => {
    assert.equal(ammunitionFor("Pistol"), "Bullets, Firearm (10)");
    assert.equal(ammunitionFor("Musket"), "Bullets, Firearm (10)");
    assert.equal(ammunitionFor("Sling"), "Bullets, Sling (20)");
    assert.ok(EQUIPMENT_NAMES_2024.has("Bullets, Firearm (10)"));
  });

  test("a coin carrier can carry a magic item", () => {
    mock.method(Math, "random", () => 0);
    const magic = lootCreature(findMonster("gladiator")).items.filter(i => i.rarity);
    assert.equal(magic.length, 1);
    assert.ok(MAGIC_ITEM_NAMES_2024.has(magic[0].name));
    assert.equal(magic[0].ruleset, "2024");
  });
});

describe("lore/loot-tables.json", () => {
  const { creatureCoins, rarityWeightsByTier } = lootTables();

  test("every coin row's dice parse", () => {
    for (const row of creatureCoins) assert.doesNotThrow(() => parseNotation(row.dice), row.dice);
  });

  test("coin averages strictly increase, never more than 2.5x a step", () => {
    const avg = (r: (typeof creatureCoins)[number]) => parseNotation(r.dice).count * 3.5 * r.multiplier;
    for (let i = 1; i < creatureCoins.length; i++) {
      const [lo, hi] = [avg(creatureCoins[i - 1]), avg(creatureCoins[i])];
      assert.ok(creatureCoins[i].minCR > creatureCoins[i - 1].minCR);
      assert.ok(hi > lo && hi / lo <= 2.5, `CR ${creatureCoins[i].minCR}: ${lo} -> ${hi}`);
    }
  });

  test("the rarity tiers cover levels 1-20", () => {
    assert.deepEqual(rarityWeightsByTier.map(t => t.maxLevel), [4, 10, 16, 20]);
  });
});
