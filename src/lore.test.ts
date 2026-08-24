import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  listNPCs,
  findNPC,
  listLocations,
  findLocation,
  listQuestHooks,
  findQuestHook,
} from "./lore.js";

describe("NPCs", () => {
  test("listNPCs returns the full seeded roster", () => {
    const npcs = listNPCs();
    assert.ok(npcs.length > 0);
    for (const npc of npcs) {
      assert.equal(typeof npc.name, "string");
      assert.equal(typeof npc.description, "string");
      assert.equal(typeof npc.disposition, "string");
    }
  });

  test("findNPC matches by name, case-insensitively", () => {
    const npc = findNPC("mira ashworth");
    assert.equal(npc.name, "Mira Ashworth");
    assert.equal(npc.statBlock, "commoner");
  });

  test("findNPC throws for an unknown name", () => {
    assert.throws(() => findNPC("Nobody"), /not found/);
  });
});

describe("Locations", () => {
  test("listLocations returns the full seeded roster", () => {
    const locations = listLocations();
    assert.ok(locations.length > 0);
    for (const location of locations) {
      assert.equal(typeof location.name, "string");
      assert.equal(typeof location.description, "string");
    }
  });

  test("findLocation matches by name, case-insensitively", () => {
    const location = findLocation("the rusty anchor");
    assert.equal(location.name, "The Rusty Anchor");
  });

  test("findLocation throws for an unknown name", () => {
    assert.throws(() => findLocation("Nowhere"), /not found/);
  });
});

describe("Quest hooks", () => {
  test("listQuestHooks returns the full seeded roster", () => {
    const hooks = listQuestHooks();
    assert.ok(hooks.length > 0);
    for (const hook of hooks) {
      assert.equal(typeof hook.name, "string");
      assert.equal(typeof hook.description, "string");
    }
  });

  test("findQuestHook matches by name, case-insensitively", () => {
    const hook = findQuestHook("the missing shipment");
    assert.equal(hook.name, "The Missing Shipment");
  });

  test("findQuestHook throws for an unknown name", () => {
    assert.throws(() => findQuestHook("Nothing"), /not found/);
  });
});
