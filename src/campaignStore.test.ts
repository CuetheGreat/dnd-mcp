import { describe, test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Campaign } from "./campaign.js";
import {
  slugify,
  save,
  load,
  exists,
  existsNamed,
  loadNamed,
  deleteNamed,
  list,
  getActiveName,
  setActive,
} from "./campaignStore.js";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data");
const campaignsDir = path.join(dataDir, "campaigns");
const activePointerFile = path.join(dataDir, "active-campaign.json");
const legacyCampaignFile = path.join(dataDir, "campaign.json");
const legacyCampaignFileBackup = `${legacyCampaignFile}.bak`;
const activePointerFileBackup = `${activePointerFile}.bak`;

// Campaigns are isolated by name like characterStore.test.ts isolates by character name -- only
// the campaign files this test file itself creates get deleted. The active-pointer file and the
// legacy data/campaign.json are still process-wide singletons, though, so back those two up before
// the suite runs and restore them after, the same way the old single-file campaignStore.test.ts
// protected a real campaign.json from being clobbered.
const createdNames: string[] = [];

before(() => {
  if (fs.existsSync(activePointerFile)) {
    fs.renameSync(activePointerFile, activePointerFileBackup);
  }
  if (fs.existsSync(legacyCampaignFile)) {
    fs.renameSync(legacyCampaignFile, legacyCampaignFileBackup);
  }
});

afterEach(() => {
  for (const name of createdNames) {
    fs.rmSync(path.join(campaignsDir, `${slugify(name)}.json`), { force: true });
  }
  createdNames.length = 0;
  fs.rmSync(activePointerFile, { force: true });
  fs.rmSync(legacyCampaignFile, { force: true });
});

after(() => {
  if (fs.existsSync(activePointerFileBackup)) {
    fs.renameSync(activePointerFileBackup, activePointerFile);
  }
  if (fs.existsSync(legacyCampaignFileBackup)) {
    fs.renameSync(legacyCampaignFileBackup, legacyCampaignFile);
  }
});

function makeCampaign(name: string): Campaign {
  createdNames.push(name);
  return new Campaign({ name });
}

describe("save / load / exists (active campaign)", () => {
  test("round-trips a campaign through disk and makes it active", () => {
    const campaign = makeCampaign("The Ember Hollow Saga");
    campaign.setSummary("The party arrives in Ember Hollow.");
    campaign.addNPC({ name: "Mira", description: "Innkeeper", disposition: "Friendly" });
    save(campaign);

    const restored = load();
    assert.ok(restored instanceof Campaign);
    assert.deepEqual(restored.toJSON(), campaign.toJSON());
    assert.equal(getActiveName(), "The Ember Hollow Saga");
  });

  test("load throws when no active campaign", () => {
    assert.throws(() => load(), /No active campaign/);
  });

  test("exists is false before any save and no active pointer, true after saving", () => {
    assert.equal(exists(), false);
    save(makeCampaign("T"));
    assert.equal(exists(), true);
  });

  test("saving a second, differently-named campaign makes it active without deleting the first", () => {
    save(makeCampaign("First"));
    save(makeCampaign("Second"));

    assert.equal(load().name, "Second");
    assert.equal(existsNamed("First"), true);
    assert.equal(loadNamed("First").name, "First");
  });
});

describe("named access", () => {
  test("existsNamed/loadNamed work for a non-active saved campaign", () => {
    save(makeCampaign("Active One"));
    save(makeCampaign("Other One"));

    assert.equal(existsNamed("Other One"), true);
    assert.equal(loadNamed("Other One").name, "Other One");
  });

  test("loadNamed throws for a campaign that was never saved", () => {
    assert.throws(() => loadNamed("Nobody Saved This"), /No campaign named/);
  });

  test("two campaigns whose names collide only after slugification resolve to the same file, like characterStore.ts", () => {
    save(makeCampaign("Grog"));
    save(makeCampaign("GROG"));

    assert.equal(loadNamed("Grog").name, "GROG");
  });
});

describe("list", () => {
  test("returns every saved campaign's name and summary, including non-active ones", () => {
    const first = makeCampaign("First Listed");
    first.setSummary("Summary one.");
    save(first);
    const second = makeCampaign("Second Listed");
    second.setSummary("Summary two.");
    save(second);

    const names = list().map(c => c.name).sort();
    assert.deepEqual(names, ["First Listed", "Second Listed"]);
    assert.equal(list().find(c => c.name === "First Listed")?.currentSummary, "Summary one.");
  });

  test("returns an empty list when nothing is saved", () => {
    assert.deepEqual(list(), []);
  });
});

describe("setActive / switching", () => {
  test("setActive followed by zero-arg load returns the newly-active campaign", () => {
    save(makeCampaign("Was Active"));
    save(makeCampaign("Now Active"));
    assert.equal(load().name, "Now Active");

    setActive("Was Active");

    assert.equal(load().name, "Was Active");
    assert.equal(getActiveName(), "Was Active");
  });
});

describe("deleteNamed", () => {
  test("deleting the active campaign clears the active pointer", () => {
    save(makeCampaign("Doomed"));
    assert.equal(exists(), true);

    deleteNamed("Doomed");

    assert.equal(exists(), false);
    assert.equal(getActiveName(), null);
  });

  test("deleting a non-active saved campaign leaves the active pointer untouched", () => {
    save(makeCampaign("Stays Active"));
    save(makeCampaign("Gets Deleted"));
    setActive("Stays Active");

    deleteNamed("Gets Deleted");

    assert.equal(getActiveName(), "Stays Active");
    assert.equal(existsNamed("Gets Deleted"), false);
  });

  test("throws for a campaign that was never saved", () => {
    assert.throws(() => deleteNamed("Never Existed"), /No campaign named/);
  });
});

describe("legacy data/campaign.json migration", () => {
  function writeLegacyCampaign(name: string): void {
    fs.mkdirSync(dataDir, { recursive: true });
    const campaign = new Campaign({ name });
    createdNames.push(name);
    fs.writeFileSync(legacyCampaignFile, JSON.stringify(campaign, null, 2));
  }

  test("load migrates a legacy campaign.json into the per-name store and sets it active", () => {
    writeLegacyCampaign("Legacy Saga");

    const loaded = load();

    assert.equal(loaded.name, "Legacy Saga");
    assert.equal(getActiveName(), "Legacy Saga");
    assert.equal(existsNamed("Legacy Saga"), true);
    assert.equal(fs.existsSync(legacyCampaignFile), false);
  });

  test("a second load call after migration does not re-migrate or duplicate", () => {
    writeLegacyCampaign("Legacy Saga Two");
    load();
    assert.equal(fs.existsSync(legacyCampaignFile), false);

    const loadedAgain = load();

    assert.equal(loadedAgain.name, "Legacy Saga Two");
  });

  test("exists() also triggers migration when no active pointer is set", () => {
    writeLegacyCampaign("Legacy Via Exists");

    assert.equal(exists(), true);
    assert.equal(getActiveName(), "Legacy Via Exists");
  });

  test("no migration attempted when there's no legacy file", () => {
    assert.throws(() => load(), /No active campaign/);
    assert.equal(fs.existsSync(legacyCampaignFile), false);
  });
});
