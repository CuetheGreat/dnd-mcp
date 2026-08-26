import { describe, test, before, after, afterEach } from "node:test";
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
// On-disk backup, not just an in-memory variable, so a crash mid-suite (kill -9, etc.) between
// before() and after() still leaves a recoverable copy of the real campaign instead of losing it
// silently -- rename it back manually (`mv campaign.json.bak campaign.json`) if that happens.
const campaignFileBackup = `${campaignFile}.bak`;

// Unlike characters (one file per name), there's only ever one campaign.json, so tests can't
// isolate themselves by using a unique name -- they all read/write the same singleton file. To
// avoid clobbering a real, unrelated campaign that happens to be saved when this suite runs, back
// up whatever's there before the first test and restore it after the last one; afterEach still
// clears the file between tests since several tests (e.g. "load throws when no campaign has been
// saved") depend on starting from an empty state.
before(() => {
  if (fs.existsSync(campaignFile)) {
    fs.renameSync(campaignFile, campaignFileBackup);
  }
});

afterEach(() => {
  fs.rmSync(campaignFile, { force: true });
});

after(() => {
  fs.rmSync(campaignFile, { force: true });
  if (fs.existsSync(campaignFileBackup)) {
    fs.renameSync(campaignFileBackup, campaignFile);
  }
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
