/**
 * Covers the campaign-tool handler logic added/changed in index.ts for multi-campaign support
 * (start_campaign's per-name collision check, delete_campaign's optional name, list_campaigns,
 * switch_campaign). index.ts itself can't be imported in tests (it calls server.connect(transport)
 * at module load and hangs on stdin, per CLAUDE.md), so this replicates each handler's logic
 * directly against the same campaignStore/Campaign primitives they call.
 */
import { describe, test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Campaign } from "./campaign.js";
import {
  save,
  existsNamed,
  deleteNamed,
  list,
  getActiveName,
  setActive,
} from "./campaignStore.js";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data");
const activePointerFile = path.join(dataDir, "active-campaign.json");
const legacyCampaignFile = path.join(dataDir, "campaign.json");
const activePointerFileBackup = `${activePointerFile}.bak`;
const legacyCampaignFileBackup = `${legacyCampaignFile}.bak`;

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
    if (existsNamed(name)) {
      deleteNamed(name);
    }
  }
  createdNames.length = 0;
  fs.rmSync(activePointerFile, { force: true });
});

after(() => {
  if (fs.existsSync(activePointerFileBackup)) {
    fs.renameSync(activePointerFileBackup, activePointerFile);
  }
  if (fs.existsSync(legacyCampaignFileBackup)) {
    fs.renameSync(legacyCampaignFileBackup, legacyCampaignFile);
  }
});

// Mirrors index.ts's start_campaign handler (post-multi-campaign-support).
function startCampaign(name: string): Campaign {
  createdNames.push(name);
  if (existsNamed(name)) {
    throw new Error(`A campaign named "${name}" already exists.`);
  }
  const campaign = new Campaign({ name });
  save(campaign);
  return campaign;
}

// Mirrors index.ts's delete_campaign handler.
function deleteCampaign(name?: string): string {
  const targetName = name ?? getActiveName();
  if (!targetName) {
    throw new Error("No active campaign. Start one with start_campaign or switch_campaign.");
  }
  deleteNamed(targetName);
  return targetName;
}

// Mirrors index.ts's list_campaigns handler.
function listCampaigns(): { name: string; currentSummary: string; active: boolean }[] {
  const activeName = getActiveName();
  return list().map(c => ({ ...c, active: c.name === activeName }));
}

// Mirrors index.ts's switch_campaign handler.
function switchCampaign(name: string): void {
  if (!existsNamed(name)) {
    throw new Error(`No campaign named "${name}" found.`);
  }
  setActive(name);
}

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

describe("delete_campaign optional name", () => {
  test("deleting with no name deletes the active campaign and clears the pointer", () => {
    startCampaign("Active Campaign");

    const deleted = deleteCampaign();

    assert.equal(deleted, "Active Campaign");
    assert.equal(getActiveName(), null);
  });

  test("deleting an explicit, non-active campaign name leaves the active pointer untouched", () => {
    startCampaign("Stays Active");
    startCampaign("Explicitly Deleted");
    setActive("Stays Active");

    deleteCampaign("Explicitly Deleted");

    assert.equal(getActiveName(), "Stays Active");
    assert.equal(existsNamed("Explicitly Deleted"), false);
  });

  test("deleting a name that doesn't exist throws", () => {
    assert.throws(() => deleteCampaign("Never Existed"), /No campaign named/);
  });

  test("deleting with no name and no active campaign throws", () => {
    assert.throws(() => deleteCampaign(), /No active campaign/);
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
