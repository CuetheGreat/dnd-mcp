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
  equipmentCostInGold,
  evaluateDamageCondition,
  checkDamageType,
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

  test("tolerates a small typo via fuzzy matching", () => {
    const goblin = findMonster("Goblim") as { index: string };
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

  test("resolves a missing hyphen via fuzzy matching", () => {
    const chainmail = findEquipment("Chainmail") as { index: string };
    assert.equal(chainmail.index, "chain-mail");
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

  test("resolves a partial name via fuzzy matching", () => {
    const frightened = findCondition("Frighten") as { index: string };
    assert.equal(frightened.index, "frightened");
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

describe("equipmentCostInGold", () => {
  test("passes a gp cost through unchanged", () => {
    assert.equal(equipmentCostInGold(findEquipment("Longsword")), 15);
  });

  test("converts an sp cost to gp", () => {
    assert.equal(equipmentCostInGold(findEquipment("Spike, iron")), 0.1);
  });

  test("converts a cp cost to gp", () => {
    assert.equal(equipmentCostInGold(findEquipment("Bucket")), 0.05);
  });

  test("throws for an entry with no cost field", () => {
    assert.throws(() => equipmentCostInGold({}), /no cost field/);
  });

  test("throws for an unrecognized currency unit", () => {
    assert.throws(
      () => equipmentCostInGold({ cost: { quantity: 1, unit: "doubloons" } }),
      /Unrecognized currency unit/,
    );
  });
});

describe("listEquipment", () => {
  test("returns all 237 cached equipment entries", () => {
    const items = listEquipment();
    assert.equal(items.length, 237);
    assert.ok(items.some(i => i.name === "Longsword"));
  });
});

describe("evaluateDamageCondition", () => {
  const PLAIN = "bludgeoning, piercing, and slashing from nonmagical weapons";
  const SILVERED = "bludgeoning, piercing, and slashing from nonmagical weapons that aren't silvered";
  const ADAMANTINE = "bludgeoning, piercing, and slashing from nonmagical weapons that aren't adamantine";

  test("plain 'nonmagical weapons': applies with no weapon flags", () => {
    assert.equal(evaluateDamageCondition(PLAIN), true);
  });

  test("plain 'nonmagical weapons': does not apply when the weapon is magical", () => {
    assert.equal(evaluateDamageCondition(PLAIN, { isMagical: true }), false);
  });

  test("'...that aren't silvered': applies with no flags", () => {
    assert.equal(evaluateDamageCondition(SILVERED), true);
  });

  test("'...that aren't silvered': does not apply when the weapon is silvered", () => {
    assert.equal(evaluateDamageCondition(SILVERED, { isSilvered: true }), false);
  });

  test("'...that aren't silvered': does not apply when the weapon is magical (magic defeats it too)", () => {
    assert.equal(evaluateDamageCondition(SILVERED, { isMagical: true }), false);
  });

  test("'...that aren't adamantine': applies with no flags", () => {
    assert.equal(evaluateDamageCondition(ADAMANTINE), true);
  });

  test("'...that aren't adamantine': does not apply when the weapon is adamantine", () => {
    assert.equal(evaluateDamageCondition(ADAMANTINE, { isAdamantine: true }), false);
  });

  test("a non-weapon conditional detail returns null (needs manual judgment)", () => {
    assert.equal(evaluateDamageCondition("damage from spells"), null);
    assert.equal(evaluateDamageCondition("piercing from magic weapons wielded by good creatures"), null);
  });

  test("null detail returns null", () => {
    assert.equal(evaluateDamageCondition(null), null);
  });
});

describe("checkDamageType", () => {
  test("plain nonmagical-weapons resistance (vampire-spawn): applies without a magical weapon, doesn't with one", () => {
    const monster = findMonster("Vampire Spawn");

    const withoutMagic = checkDamageType(monster, "slashing");
    assert.equal(withoutMagic.resistant, true);
    assert.equal(withoutMagic.resistantApplies, true);

    const withMagic = checkDamageType(monster, "slashing", { isMagical: true });
    assert.equal(withMagic.resistant, true);
    assert.equal(withMagic.resistantApplies, false);
  });

  test("silvered carve-out (horned-devil): applies unless the weapon is silvered", () => {
    const monster = findMonster("Horned Devil");

    assert.equal(checkDamageType(monster, "slashing").resistantApplies, true);
    assert.equal(checkDamageType(monster, "slashing", { isSilvered: true }).resistantApplies, false);
  });

  test("adamantine carve-out (flesh-golem): applies unless the weapon is adamantine", () => {
    const monster = findMonster("Flesh Golem");

    assert.equal(checkDamageType(monster, "slashing").immuneApplies, true);
    assert.equal(checkDamageType(monster, "slashing", { isAdamantine: true }).immuneApplies, false);
  });

  test("non-weapon conditional detail (archmage's 'damage from spells'): matched but not evaluated", () => {
    const monster = findMonster("Archmage");

    const result = checkDamageType(monster, "spells");
    assert.equal(result.resistant, true);
    assert.match(result.resistantDetail!, /damage from spells/);
    assert.equal(result.resistantApplies, null);
  });

  test("non-weapon conditional detail (rakshasa's 'wielded by good creatures'): matched but not evaluated", () => {
    const monster = findMonster("Rakshasa");

    const result = checkDamageType(monster, "piercing");
    assert.equal(result.vulnerable, true);
    assert.match(result.vulnerableDetail!, /wielded by good creatures/);
    assert.equal(result.vulnerableApplies, null);
  });

  test("no matching damage type: false/null across the board", () => {
    const monster = findMonster("Goblin");

    const result = checkDamageType(monster, "psychic");
    assert.equal(result.resistant, false);
    assert.equal(result.resistantDetail, null);
    assert.equal(result.resistantApplies, null);
    assert.equal(result.vulnerable, false);
    assert.equal(result.immune, false);
  });

  test("null monster (no linked SRD monster): false/null across the board", () => {
    const result = checkDamageType(null, "fire");
    assert.equal(result.resistant, false);
    assert.equal(result.resistantDetail, null);
    assert.equal(result.resistantApplies, null);
    assert.equal(result.vulnerable, false);
    assert.equal(result.vulnerableDetail, null);
    assert.equal(result.vulnerableApplies, null);
    assert.equal(result.immune, false);
    assert.equal(result.immuneDetail, null);
    assert.equal(result.immuneApplies, null);
  });

  test("with no weapon-material inputs, matches today's resistant/*Detail shape exactly", () => {
    const monster = findMonster("Vampire Spawn");
    const result = checkDamageType(monster, "necrotic");
    assert.equal(result.resistant, true);
    assert.equal(result.resistantDetail, "necrotic");
  });
});
