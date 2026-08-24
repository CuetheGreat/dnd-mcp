import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { loadCampaignSeed } from "./campaignSeed.js";

describe("loadCampaignSeed", () => {
  test("returns the committed campaign-seed.json content", () => {
    const seed = loadCampaignSeed();
    assert.equal(typeof seed.currentSummary, "string");
    assert.ok(seed.quests && seed.quests.length > 0);
    assert.ok(seed.npcs && seed.npcs.length > 0);
    assert.ok(seed.locations && seed.locations.length > 0);
  });
});
