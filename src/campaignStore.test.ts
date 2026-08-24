import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Campaign } from "./campaign.js";
import { save, load, exists } from "./campaignStore.js";

const campaignFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/campaign.json",
);

afterEach(() => {
  fs.rmSync(campaignFile, { force: true });
});

describe("save / load", () => {
  test("round-trips a campaign through disk", () => {
    const campaign = new Campaign({ name: "The Ember Hollow Saga" });
    campaign.setSummary("The party arrives in Ember Hollow.");
    campaign.addNPC({ name: "Mira", description: "Innkeeper", disposition: "Friendly" });
    save(campaign);

    const restored = load();
    assert.ok(restored instanceof Campaign);
    assert.deepEqual(restored.toJSON(), campaign.toJSON());
  });

  test("load throws when no campaign has been saved", () => {
    assert.throws(() => load(), /No campaign found/);
  });

  test("save overwrites the previously saved campaign", () => {
    save(new Campaign({ name: "First" }));
    save(new Campaign({ name: "Second" }));
    assert.equal(load().name, "Second");
  });
});

describe("exists", () => {
  test("false before save, true after", () => {
    assert.equal(exists(), false);
    save(new Campaign({ name: "T" }));
    assert.equal(exists(), true);
  });
});
