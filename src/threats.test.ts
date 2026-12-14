import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Campaign, campaignBrief } from "./campaign.js";
import { loadCampaignSeed, villainArc } from "./campaignSeed.js";
import { findBBEG } from "./lore.js";
import { advanceThreats, runEncounterCheck } from "./threats.js";

const party = [5];
const seeded = () => new Campaign({ name: "Threat Test", ...loadCampaignSeed("blackthorns-secret") });
/** A campaign whose only threat is Ashkar Vell (who has lieutenants), finished at `stage`. */
function afterAshkar(stage: number, status: "completed" | "failed" = "completed") {
  const campaign = new Campaign({ name: "Heirs", tone: "mystery" });
  const arc = villainArc(findBBEG("Ashkar Vell"), stage);
  campaign.addArc(arc);
  campaign.updateQuest(arc.quest.name, { status });
  return { campaign, arc };
}

describe("advanceThreats", () => {
  test("an active threat moves one stage on the dice, and the log says so", () => {
    const campaign = seeded();
    const quest = campaign.quests[0];
    const before = quest.escalationStage!;
    const result = advanceThreats(campaign, party, () => 0);
    assert.equal(result.kind, "escalation");
    assert.equal(quest.escalationStage, before + 1);
    assert.equal(result.kind === "escalation" && result.text, quest.escalationStages![before]);
    // The quest's stage is the record; no log line crowds the brief's recent log.
    assert.ok(!campaign.log.some(e => e.text.includes(quest.name) && /stage/i.test(e.text)));
  });

  test("a threat at its last stage comes to a head instead of growing", () => {
    const campaign = seeded();
    campaign.updateQuest(campaign.quests[0].name, { escalationStage: 4 });
    const result = advanceThreats(campaign, party, () => 0);
    assert.equal(result.kind, "climax");
    assert.equal(campaign.quests.length, 1);
  });

  test("with the villain beaten, a successor threat joins the campaign", () => {
    const campaign = seeded();
    campaign.updateQuest(campaign.quests[0].name, { status: "completed" });
    assert.equal(campaignBrief(campaign, []).activeThreats, 0);
    const result = advanceThreats(campaign, party, () => 0.3);
    assert.equal(result.kind, "new_threat");
    assert.equal(campaignBrief(campaign, []).activeThreats, 1);
    assert.equal(campaign.log.at(-1)!.text, `New threat: ${result.quest}`);
  });

  test("a surviving lieutenant inherits the stages the villain never reached", () => {
    const { campaign, arc } = afterAshkar(2);
    const result = advanceThreats(campaign, party, () => 0);
    assert.equal(result.kind === "new_threat" && result.source, "lieutenant");
    const quest = campaign.quests.find(q => q.name === result.quest)!;
    assert.deepEqual(quest.escalationStages, arc.quest.escalationStages!.slice(2));
    assert.equal(quest.escalationStage, 1);
  });

  test("a lieutenant the party defeated in a fight inherits nothing", () => {
    const { campaign } = afterAshkar(2);
    // What end_encounter's markDefeatedNPCs writes for a fallen NPC.
    for (const npc of campaign.npcs) campaign.updateNPC(npc.name, { lastSeen: "Defeated in the party's last encounter." });
    const result = advanceThreats(campaign, party, () => 0);
    assert.notEqual(result.kind === "new_threat" && result.source, "lieutenant");
  });

  test("an aftermath is named after the fallen villain", () => {
    const { campaign } = afterAshkar(4, "failed");
    const result = advanceThreats(campaign, party, () => 0.99);
    assert.equal(result.kind === "new_threat" && result.source, "aftermath");
    const quest = campaign.quests.find(q => q.name === result.quest)!;
    assert.ok(!JSON.stringify(quest).includes("{villain}"));
    assert.ok(quest.notes.includes("Ashkar Vell"));
  });

  test("a later aftermath builds on the fallen villain, not on an earlier aftermath", () => {
    const { campaign } = afterAshkar(4, "failed");
    const first = advanceThreats(campaign, party, () => 0.99);
    campaign.updateQuest(first.quest, { status: "completed" });
    const second = advanceThreats(campaign, party, () => 0.99);
    assert.equal(second.kind === "new_threat" && second.source, "aftermath");
    const quest = campaign.quests.find(q => q.name === second.quest)!;
    assert.ok(!quest.notes.includes("the power behind"), quest.notes);
    assert.ok(quest.notes.includes("Ashkar Vell"), quest.notes);
  });

  test("a new villain fits the campaign's tone", () => {
    const campaign = seeded();
    campaign.updateQuest(campaign.quests[0].name, { status: "completed" });
    const result = advanceThreats(campaign, party, () => 0.1);
    assert.equal(result.kind === "new_threat" && result.source, "villain");
    assert.equal(findBBEG((result as { villain: string }).villain).tone, campaign.tone);
  });
});

describe("campaign tone", () => {
  test("a seeded campaign records its tone, and an older save reads it from the premise", () => {
    const campaign = seeded();
    assert.equal(campaign.tone, "gothic-horror");
    const { tone: _tone, ...old } = campaign.toJSON();
    assert.equal(new Campaign(old).tone, "gothic-horror");
  });
});

describe("runEncounterCheck", () => {
  test("a story-thread result changes the campaign and the clock is kept on it", () => {
    const campaign = seeded();
    const stage = campaign.quests[0].escalationStage!;
    // d20 1 (no fight), d8 8 (thread), then the threat pick.
    const seq = [0, 0.99];
    const result = runEncounterCheck(campaign, party, {}, () => seq.shift() ?? 0);
    assert.equal(result.thread!.kind, "escalation");
    assert.equal(campaign.quests[0].escalationStage, stage + 1);
    assert.equal(campaign.encounterClock!.quietChecks, 1);
  });
});

describe("story content", () => {
  test("aftermaths and encounter tables are complete and unique", async () => {
    const { readJson } = await import("./atomicWrite.js");
    const aftermath = readJson<{ name: string; description: string; escalation: string[] }[]>("lore/aftermath.json");
    assert.equal(new Set(aftermath.map(a => a.name)).size, aftermath.length);
    for (const a of aftermath) {
      assert.equal(a.escalation.length, 4, a.name);
      assert.ok([a.description, ...a.escalation].every(t => t.trim().length > 20), a.name);
    }
    const tables = readJson<Record<string, string[]>>("lore/encounter-tables.json");
    for (const [kind, entries] of Object.entries(tables)) {
      assert.ok(entries.length >= 12, kind);
      assert.equal(new Set(entries).size, entries.length, kind);
    }
  });
});
