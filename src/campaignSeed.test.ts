import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { dedupeByName, listCampaignSeeds, loadCampaignSeed } from "./campaignSeed.js";

describe("dedupeByName", () => {
  test("keeps the first occurrence and drops later items with the same name", () => {
    const result = dedupeByName([
      { name: "A", tag: 1 },
      { name: "B", tag: 2 },
      { name: "A", tag: 3 },
    ]);
    assert.deepEqual(result, [
      { name: "A", tag: 1 },
      { name: "B", tag: 2 },
    ]);
  });

  test("leaves a list with no duplicate names untouched", () => {
    const result = dedupeByName([{ name: "A" }, { name: "B" }]);
    assert.deepEqual(result, [{ name: "A" }, { name: "B" }]);
  });

  test("handles an empty list", () => {
    assert.deepEqual(dedupeByName([]), []);
  });
});

describe("listCampaignSeeds", () => {
  test("returns the full seeded gallery as id + teaser", () => {
    const seeds = listCampaignSeeds();
    assert.ok(seeds.length > 0);
    for (const seed of seeds) {
      assert.equal(typeof seed.id, "string");
      assert.equal(typeof seed.teaser, "string");
    }
  });
});

describe("loadCampaignSeed", () => {
  test("composes a full premise from a seed's default BBEG", () => {
    const seed = loadCampaignSeed("blackthorns-secret");
    assert.equal(typeof seed.currentSummary, "string");
    assert.ok(seed.quests && seed.quests.length > 0);
    assert.ok(seed.npcs && seed.npcs.length > 0);
    assert.ok(seed.locations && seed.locations.length > 0);

    const bbegNPC = seed.npcs!.find(npc => npc.name === "Lord Varnas Kell");
    assert.ok(bbegNPC);
    assert.equal(bbegNPC!.statBlock, "vampire-vampire");

    const quest = seed.quests!.find(q => q.name === "Blackthorn's Secret");
    assert.ok(quest);
    assert.match(quest!.notes, /True goal:/);
    assert.ok(quest!.escalationStages && quest!.escalationStages.length > 0);
    assert.equal(quest!.escalationStage, 1);
  });

  test("bbegOverride slots a different BBEG into the seed's setting", () => {
    const seed = loadCampaignSeed("blackthorns-secret", "Ashkar Vell");
    assert.ok(seed.npcs!.some(npc => npc.name === "Ashkar Vell"));
    assert.ok(!seed.npcs!.some(npc => npc.name === "Lord Varnas Kell"));

    const quest = seed.quests!.find(q => q.name === "Blood Money");
    assert.ok(quest);
  });

  test("pulls in the BBEG's minions and tied locations alongside the seed's own", () => {
    const seed = loadCampaignSeed("the-generous-lord");
    assert.ok(seed.npcs!.some(npc => npc.name === "Silas Crook"));
    assert.ok(seed.locations!.some(loc => loc.name === "The Rusty Anchor"));
    assert.ok(seed.locations!.some(loc => loc.name === "The Shattered Vault"));
  });

  test("throws for an unknown seed id", () => {
    assert.throws(() => loadCampaignSeed("nonexistent"), /not found/);
  });
});
