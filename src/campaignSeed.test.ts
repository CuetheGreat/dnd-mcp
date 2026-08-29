import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  dedupeByName,
  listCampaignSeeds,
  loadCampaignSeed,
  getSeedAndBBEGTone,
  CAMPAIGN_TONES,
} from "./campaignSeed.js";
import { listBBEGs } from "./lore.js";

// Mirrors index.ts's start_campaign handler's tone-mismatch comparison.
function toneMismatchNote(seedId: string, bbegOverride?: string): string | undefined {
  const { seedTone, bbegTone } = getSeedAndBBEGTone(seedId, bbegOverride);
  if (seedTone && bbegTone && seedTone !== bbegTone) {
    return `bbegOverride's tone ("${bbegTone}") differs from seed "${seedId}"'s tone ("${seedTone}").`;
  }
  return undefined;
}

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

describe("getSeedAndBBEGTone / bbegOverride tone-mismatch check", () => {
  test("bbegOverride with a tone matching the seed's tone produces no mismatch note", () => {
    // blackthorns-secret is tone: gothic-horror (its default BBEG, Lord Varnas Kell); Thalos Grimm is also gothic-horror.
    const { seedTone, bbegTone } = getSeedAndBBEGTone("blackthorns-secret", "Thalos Grimm");
    assert.equal(seedTone, "gothic-horror");
    assert.equal(bbegTone, "gothic-horror");
    assert.equal(toneMismatchNote("blackthorns-secret", "Thalos Grimm"), undefined);
  });

  test("bbegOverride with a tone differing from the seed's tone produces a mismatch note naming both tones", () => {
    // Ashkar Vell is tone: mystery, differing from blackthorns-secret's gothic-horror.
    const note = toneMismatchNote("blackthorns-secret", "Ashkar Vell");
    assert.match(note!, /mystery/);
    assert.match(note!, /gothic-horror/);
  });

  test("a seed's own default BBEG pairing (no override) never triggers a mismatch note", () => {
    assert.equal(toneMismatchNote("blackthorns-secret"), undefined);
  });

  test("every BBEG in lore/bbegs.json has a tone value from CAMPAIGN_TONES", () => {
    for (const bbeg of listBBEGs()) {
      assert.ok(bbeg.tone, `${bbeg.name} has no tone`);
      assert.ok(
        (CAMPAIGN_TONES as readonly string[]).includes(bbeg.tone!),
        `${bbeg.name}'s tone "${bbeg.tone}" isn't in CAMPAIGN_TONES`,
      );
    }
  });

  test("every seed in campaign-seeds.json has a tone value from CAMPAIGN_TONES", () => {
    const seedsFile = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "../campaign-seeds.json",
    );
    const seeds = JSON.parse(fs.readFileSync(seedsFile, "utf-8")) as { id: string; tone?: string }[];
    for (const seed of seeds) {
      assert.ok(seed.tone, `${seed.id} has no tone`);
      assert.ok(
        (CAMPAIGN_TONES as readonly string[]).includes(seed.tone!),
        `${seed.id}'s tone "${seed.tone}" isn't in CAMPAIGN_TONES`,
      );
    }
  });
});
