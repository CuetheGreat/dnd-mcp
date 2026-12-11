/**
 * Covers the campaign-tool handler logic added/changed in index.ts for multi-campaign support
 * (start_campaign's per-name collision check, delete_campaign, list_campaigns,
 * switch_campaign), via the real campaignStore functions those handlers call.
 */
import { describe, test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  existsNamed,
  deleteNamed,
  list,
  getActiveName,
  isActive,
  startCampaign as realStartCampaign,
  switchCampaign,
} from "./campaignStore.js";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data");
const campaignsDir = path.join(dataDir, "campaigns");
const campaignsDirBackup = `${campaignsDir}.bak`;
const activePointerFile = path.join(dataDir, "active-campaign.json");
const legacyCampaignFile = path.join(dataDir, "campaign.json");
const activePointerFileBackup = `${activePointerFile}.bak`;
const legacyCampaignFileBackup = `${legacyCampaignFile}.bak`;

const createdNames: string[] = [];

before(() => {
  // list_campaigns' "empty list" assertion needs a genuinely empty data/campaigns/ -- move any
  // real saved campaigns (e.g. this repo's own, once migrated) aside for the suite's duration.
  if (fs.existsSync(campaignsDir)) {
    fs.renameSync(campaignsDir, campaignsDirBackup);
  }
  if (fs.existsSync(activePointerFile)) {
    fs.renameSync(activePointerFile, activePointerFileBackup);
  }
  if (fs.existsSync(legacyCampaignFile)) {
    fs.renameSync(legacyCampaignFile, legacyCampaignFileBackup);
  }
});

afterEach(() => {
  for (const name of createdNames) {
    if (existsNamed(name)) {
      deleteNamed(name);
    }
  }
  createdNames.length = 0;
  fs.rmSync(activePointerFile, { force: true });
});

after(() => {
  fs.rmSync(campaignsDir, { recursive: true, force: true });
  if (fs.existsSync(campaignsDirBackup)) {
    fs.renameSync(campaignsDirBackup, campaignsDir);
  }
  if (fs.existsSync(activePointerFileBackup)) {
    fs.renameSync(activePointerFileBackup, activePointerFile);
  }
  if (fs.existsSync(legacyCampaignFileBackup)) {
    fs.renameSync(legacyCampaignFileBackup, legacyCampaignFile);
  }
});

// Records each name so afterEach can delete it, then calls the real start_campaign logic.
function startCampaign(name: string, seedId?: string, bbegOverride?: string) {
  createdNames.push(name);
  return realStartCampaign(name, seedId, bbegOverride);
}

const deleteCampaign = deleteNamed;
const listCampaigns = () => list().campaigns;

describe("start_campaign bbegOverride guard", () => {
  test("bbegOverride without seedId throws and saves nothing", () => {
    assert.throws(() => startCampaign("Override No Seed", undefined, "Ashkar Vell"), /requires seedId/);
    assert.equal(existsNamed("Override No Seed"), false);
  });

  test("a seeded start actually carries the seed's quests", () => {
    const { campaign } = startCampaign("Seeded Content", "blackthorns-secret");
    assert.ok(campaign.quests.length > 0);
  });
});

describe("start_campaign name-scoped collision check", () => {
  test("starting a second campaign with a different name succeeds while the first is still saved", () => {
    startCampaign("First Campaign");
    startCampaign("Second Campaign");

    assert.equal(existsNamed("First Campaign"), true);
    assert.equal(getActiveName(), "Second Campaign");
  });

  test("starting a campaign whose name collides with an existing saved campaign throws", () => {
    startCampaign("Taken Name");

    assert.throws(() => startCampaign("Taken Name"), /already exists/);
  });
});

describe("start_campaign tone-mismatch response", () => {
  test("no seedId/bbegOverride: no toneMismatch field", () => {
    const { toneMismatch } = startCampaign("Blank Start");
    assert.equal(toneMismatch, undefined);
  });

  test("seedId with no bbegOverride: no toneMismatch field even though the seed has a tone", () => {
    const { toneMismatch } = startCampaign("Seeded No Override", "blackthorns-secret");
    assert.equal(toneMismatch, undefined);
  });

  test("bbegOverride whose tone matches the seed's tone: no toneMismatch field", () => {
    // blackthorns-secret and Thalos Grimm are both tone: gothic-horror.
    const { toneMismatch } = startCampaign("Matching Tone", "blackthorns-secret", "Thalos Grimm");
    assert.equal(toneMismatch, undefined);
  });

  test("bbegOverride whose tone differs from the seed's tone: toneMismatch names both tones", () => {
    // blackthorns-secret is gothic-horror; Ashkar Vell is mystery.
    const { toneMismatch } = startCampaign("Mismatched Tone", "blackthorns-secret", "Ashkar Vell");
    assert.match(toneMismatch!, /gothic-horror/);
    assert.match(toneMismatch!, /mystery/);
  });
});

describe("delete_campaign", () => {
  test("deleting the active campaign by name clears the pointer", () => {
    startCampaign("Active Campaign");

    deleteCampaign("Active Campaign");

    assert.equal(existsNamed("Active Campaign"), false);
    assert.equal(getActiveName(), null);
  });

  test("deleting an explicit, non-active campaign name leaves the active pointer untouched", () => {
    startCampaign("Stays Active");
    startCampaign("Explicitly Deleted");
    switchCampaign("Stays Active");

    deleteCampaign("Explicitly Deleted");

    assert.equal(getActiveName(), "Stays Active");
    assert.equal(existsNamed("Explicitly Deleted"), false);
  });

  test("isActive (delete_campaign's encounter-guard gate) is true only for the active campaign", () => {
    startCampaign("Inactive One");
    startCampaign("Active One");

    assert.equal(isActive("active one"), true);
    assert.equal(isActive("Inactive One"), false);
  });

  test("deleting a name that doesn't exist throws", () => {
    assert.throws(() => deleteCampaign("Never Existed"), /No campaign named/);
  });
});

describe("list_campaigns", () => {
  test("lists every saved campaign, correctly marking the active one", () => {
    startCampaign("Not Active");
    startCampaign("Is Active");

    const campaigns = listCampaigns();

    assert.equal(campaigns.find(c => c.name === "Is Active")?.active, true);
    assert.equal(campaigns.find(c => c.name === "Not Active")?.active, false);
  });

  test("returns an empty list when nothing is saved", () => {
    assert.deepEqual(listCampaigns(), []);
  });
});

describe("switch_campaign", () => {
  test("switching to an existing, non-active name changes what a subsequent load returns", () => {
    startCampaign("Was Active");
    startCampaign("Will Be Active");

    switchCampaign("Was Active");

    assert.equal(getActiveName(), "Was Active");
  });

  test("switching to a nonexistent name throws and leaves the active pointer unchanged", () => {
    startCampaign("Untouched Active");

    assert.throws(() => switchCampaign("Nonexistent"), /No campaign named/);
    assert.equal(getActiveName(), "Untouched Active");
  });
});
