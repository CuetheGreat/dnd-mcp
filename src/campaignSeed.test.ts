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
  getBBEGToneMismatchNote,
  randomCampaignSeed,
  randomCampaignSeeds,
  rollBBEGForSeed,
  findSeed,
  levelRangeForCR,
  villainArc,
  CAMPAIGN_TONES,
} from "./campaignSeed.js";
import { loreFind } from "./catalog.js";
import { findBBEG, findQuestHook, listBBEGs, listLocations, listNPCs, listQuestHooks } from "./lore.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

interface RawSeed {
  id: string;
  teaser: string;
  currentSummary: string;
  startingLocations: string[];
  bbeg: string;
  pcHook: string;
  incitingIncident: string;
  secrets: string[];
  openingLeads: string[];
  levelRange: [number, number];
  companion?: { name: string; statBlock: string };
}
const rawSeeds = (): RawSeed[] => JSON.parse(fs.readFileSync(path.join(root, "campaign-seeds.json"), "utf-8"));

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
    assert.ok(quest!.escalationStages && quest!.escalationStages.length > 0);
    assert.equal(quest!.escalationStage, 1);
  });

  test("the villain's public motive is its motive, its true goal only the first secret, then the seed's own secrets, all unrevealed", () => {
    const raw = rawSeeds().find(s => s.id === "blackthorns-secret")!;
    const { trueGoal, motive, minions } = findBBEG(raw.bbeg);
    const seed = loadCampaignSeed("blackthorns-secret");
    assert.equal(seed.npcs!.find(npc => npc.name === raw.bbeg)!.motive, motive);
    assert.notEqual(motive, trueGoal);
    for (const name of minions) assert.ok(seed.npcs!.find(npc => npc.name === name)!.motive, `${name} carries a motive`);
    assert.deepEqual(seed.secrets!.map(s => s.text), [trueGoal, ...raw.secrets]);
    assert.ok(seed.secrets!.every(s => !s.revealed));
  });

  test("the quest notes keep the hook's notes and add the PC's way in, the opening leads and the level range", () => {
    const raw = rawSeeds().find(s => s.id === "blackthorns-secret")!;
    const notes = loadCampaignSeed("blackthorns-secret").quests![0].notes;
    assert.ok(notes.includes(findQuestHook(findBBEG(raw.bbeg).hook).notes!));
    assert.ok(notes.includes(raw.pcHook));
    raw.openingLeads.forEach(lead => assert.ok(notes.includes(lead), lead));
    assert.ok(notes.includes(`${raw.levelRange[0]}-${raw.levelRange[1]}`));
    assert.ok(!notes.includes("If unchecked"), "the escalation stages already hold the track");
  });

  test("the first log entry holds the premise, the pitch, the tone and the opening scene", () => {
    const raw = rawSeeds().find(s => s.id === "blackthorns-secret")!;
    const { log } = loadCampaignSeed("blackthorns-secret");
    assert.equal(log!.length, 1);
    for (const part of [raw.currentSummary, raw.teaser, "gothic-horror", raw.incitingIncident]) {
      assert.ok(log![0].text.includes(part), part);
    }
    assert.ok(!Number.isNaN(Date.parse(log![0].timestamp)));
  });

  test("a seed's companion joins as a friendly NPC with its stat block", () => {
    const raw = rawSeeds().find(s => s.companion)!;
    const companion = loadCampaignSeed(raw.id).npcs!.find(npc => npc.name === raw.companion!.name)!;
    assert.equal(companion.disposition, "friendly");
    assert.equal(companion.statBlock, raw.companion!.statBlock);
  });

  test("under bbegOverride only the new villain's true goal is seeded as a secret, and its track starts at stage 1", () => {
    const seed = loadCampaignSeed("zombie-apocalypse", "Ashkar Vell");
    assert.deepEqual(seed.secrets!.map(s => s.text), [findBBEG("Ashkar Vell").trueGoal]);
    assert.equal(seed.quests![0].escalationStage, 1);
  });

  test("the seed's villain quest is a villain threat gated by the seed's level range", () => {
    const raw = rawSeeds().find(s => s.id === "zombie-apocalypse")!;
    const quest = loadCampaignSeed("zombie-apocalypse").quests![0];
    assert.equal(quest.escalationStage, 1);
    assert.equal(quest.kind, "villain");
    assert.deepEqual(quest.levelRange, raw.levelRange);
  });

  test("a villain arc on its own takes its level range from the villain's CR; a calamity gets none", () => {
    assert.deepEqual(villainArc(findBBEG("Ashkar Vell")).quest.levelRange, [9, 13]);
    assert.deepEqual(levelRangeForCR(0.125), [1, 4]);
    assert.deepEqual(levelRangeForCR(30), [16, 20]);
    assert.equal(villainArc(findBBEG("The Deep That Waits")).quest.levelRange, undefined);
    assert.equal(villainArc(findBBEG("Ashkar Vell")).quest.kind, "villain");
  });

    test("the views used while pitching a seed to the player leave out its secrets", () => {
    assert.equal("secrets" in (loreFind("campaign_seed", "blackthorns-secret") as object), false);
    assert.equal("secrets" in randomCampaignSeed(), false);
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
    assert.equal(getBBEGToneMismatchNote("blackthorns-secret", "Thalos Grimm"), undefined);
  });

  test("bbegOverride with a tone differing from the seed's tone produces a mismatch note naming both tones", () => {
    // Ashkar Vell is tone: mystery, differing from blackthorns-secret's gothic-horror.
    const note = getBBEGToneMismatchNote("blackthorns-secret", "Ashkar Vell");
    assert.match(note!, /mystery/);
    assert.match(note!, /gothic-horror/);
  });

  test("a seed's own default BBEG pairing (no override) never triggers a mismatch note", () => {
    assert.equal(getBBEGToneMismatchNote("blackthorns-secret"), undefined);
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

describe("lore references", () => {
  // find* falls back to fuzzy matching, so a typo'd reference would silently load the wrong entry -- pin exact names.
  test("every seed's and BBEG's lore references resolve by exact name", () => {
    const seeds = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "../campaign-seeds.json"), "utf-8")) as {
      id: string; bbeg: string; startingLocations: string[];
    }[];
    const bbegs = listBBEGs();
    const names = (items: { name: string }[]) => new Set(items.map(i => i.name));
    const npcs = names(listNPCs()), locations = names(listLocations()), hooks = names(listQuestHooks()), bbegNames = names(bbegs);
    const missing: string[] = [];
    const need = (set: Set<string>, name: string, where: string) => { if (!set.has(name)) missing.push(`${where}: "${name}"`); };
    for (const seed of seeds) {
      need(bbegNames, seed.bbeg, `seed ${seed.id} bbeg`);
      seed.startingLocations.forEach(l => need(locations, l, `seed ${seed.id} startingLocation`));
    }
    for (const bbeg of bbegs) {
      need(hooks, bbeg.hook, `bbeg ${bbeg.name} hook`);
      bbeg.minions.forEach(m => need(npcs, m, `bbeg ${bbeg.name} minion`));
      bbeg.tiedLocations.forEach(l => need(locations, l, `bbeg ${bbeg.name} tiedLocation`));
    }
    assert.deepEqual(missing, []);
  });
});

describe("seed content", () => {
  const seeds = rawSeeds();
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]+/g) ?? []);
  // Titles and place words in villain names that a teaser may use without naming the villain.
  const NOT_NAMES = new Set("lord lady captain magistrate duchess chancellor baroness high regent archmage archivist ringmaster magus general prelate pharaoh sultan warden whoever need unmade undying sovereign court that walks waits deep fallen mind star sleepless rootbound withering collector glass threshold iron oni bladed coin undercity".split(" "));

  test("every seed has a PC hook, an opening scene, at least three secrets, two or three leads and a level range", () => {
    for (const seed of seeds) {
      assert.ok(seed.pcHook?.trim() && seed.incitingIncident?.trim(), seed.id);
      assert.ok(seed.secrets?.length >= 3, `${seed.id} secrets`);
      assert.ok(seed.openingLeads?.length >= 2 && seed.openingLeads.length <= 3, `${seed.id} leads`);
      const [min, max] = seed.levelRange ?? [];
      assert.ok(Number.isInteger(min) && Number.isInteger(max) && min >= 1 && min <= max && max <= 20, `${seed.id} levelRange`);
    }
  });

  test("a teaser or a seed secret never names the default villain", () => {
    const named: string[] = [];
    for (const seed of seeds) {
      const name = [...words(seed.bbeg)].filter(w => w.length >= 4 && !NOT_NAMES.has(w));
      for (const [field, text] of [["teaser", seed.teaser], ["secrets", seed.secrets.join(" ")]]) {
        const hits = name.filter(w => words(text).has(w));
        if (hits.length) named.push(`${seed.id} ${field}: ${hits.join(", ")}`);
      }
    }
    assert.deepEqual(named, []);
  });

  test("a seed secret adds something the villain's true goal (already seeded as a secret) doesn't say", () => {
    const STOP = new Set("about after again their there these those which while would could should every other being where still since never someone something anyone nobody people years before under along night nights first three until whose seems whole".split(" "));
    const content = (text: string) => [...words(text)].filter(w => w.length >= 5 && !STOP.has(w));
    const repeats: string[] = [];
    for (const seed of seeds) {
      const goal = new Set(content(findBBEG(seed.bbeg).trueGoal));
      for (const secret of seed.secrets) {
        const own = content(secret);
        if (own.filter(w => goal.has(w)).length / Math.max(1, own.length) > 0.55) repeats.push(`${seed.id}: ${secret}`);
      }
    }
    assert.deepEqual(repeats, []);
  });

    test("at most two seeds share a starting location", () => {
    const counts = new Map<string, number>();
    seeds.flatMap(s => s.startingLocations).forEach(l => counts.set(l, (counts.get(l) ?? 0) + 1));
    assert.deepEqual([...counts].filter(([, n]) => n > 2), []);
  });

  test("seeds speak to one player, and summaries don't share an opening", () => {
    assert.deepEqual(seeds.filter(s => /\bthe party\b/i.test(JSON.stringify(s))).map(s => s.id), []);
    const openings = new Map<string, number>();
    seeds.forEach(s => {
      const opening = s.currentSummary.split(/\s+/).slice(0, 2).join(" ").toLowerCase();
      openings.set(opening, (openings.get(opening) ?? 0) + 1);
    });
    assert.deepEqual([...openings].filter(([, n]) => n > 2), []);
  });

  test("a villain meant to be faced is at most 5 CR above the top of the seed's level range (calamities are sealed or survived, not fought)", () => {
    const tooStrong: string[] = [];
    for (const seed of seeds) {
      const bbeg = findBBEG(seed.bbeg);
      const { challenge_rating: cr } = JSON.parse(fs.readFileSync(path.join(root, "srd/monsters", `${bbeg.statBlock}.json`), "utf-8"));
      if (bbeg.archetype !== "calamity" && cr > seed.levelRange[1] + 5) tooStrong.push(`${seed.id}: CR ${cr} vs level ${seed.levelRange[1]}`);
    }
    assert.deepEqual(tooStrong, []);
  });

  test("every companion's stat block is an SRD monster, by exact index", () => {
    for (const seed of seeds.filter(s => s.companion)) {
      assert.ok(fs.existsSync(path.join(root, "srd/monsters", `${seed.companion!.statBlock}.json`)), seed.id);
    }
  });

  test("the default villain's quest hook shares a word with the seed's own text, so it belongs to this premise", () => {
    const STOP = new Set("about after again their there these those which while would could should every other being where still since never someone something anyone nobody people years before under along night nights first three until whose seems whole that this with from have been into what when they them than then were your will only just like more most some such over also each very good hook ties".split(" "));
    const content = (text: string) => new Set([...words(text)].filter(w => w.length >= 4 && !STOP.has(w)));
    const unrelated: string[] = [];
    for (const seed of seeds) {
      const hook = findQuestHook(findBBEG(seed.bbeg).hook);
      const hookWords = content(`${hook.name} ${hook.description} ${hook.notes ?? ""}`);
      const seedWords = content([seed.teaser, seed.currentSummary, seed.incitingIncident, seed.pcHook, ...seed.openingLeads].join(" "));
      if (![...hookWords].some(w => seedWords.has(w))) unrelated.push(`${seed.id}: ${hook.name}`);
    }
    assert.deepEqual(unrelated, []);
  });
});

describe("randomCampaignSeeds", () => {
  test("offers the requested number of different seeds, without secrets", () => {
    const picks = randomCampaignSeeds(5);
    assert.equal(picks.length, 5);
    assert.equal(new Set(picks.map(p => p.id)).size, 5);
    assert.ok(picks.every(p => !("secrets" in p)));
  });

  test("different rolls give different sets, and asking for more than exist returns them all", () => {
    let n = 0;
    const counter = () => (n++ * 0.37) % 1;
    const first = randomCampaignSeeds(5, () => 0).map(p => p.id);
    assert.notDeepEqual(randomCampaignSeeds(5, counter).map(p => p.id), first);
    assert.equal(randomCampaignSeeds(1000).length, listCampaignSeeds().length);
  });
});

describe("rollBBEGForSeed", () => {
  test("every roll fits the seed's tone; landing on the default returns undefined so its secrets survive", () => {
    for (const { id } of listCampaignSeeds()) {
      const seed = findSeed(id);
      const seen = new Set<string | undefined>();
      for (let i = 0; i < 20; i++) seen.add(rollBBEGForSeed(id, () => i / 20));
      for (const name of seen) if (name) assert.equal(findBBEG(name).tone, seed.tone, `${id} rolled ${name}`);
      assert.ok(seen.has(undefined), `${id}: the default villain is never rolled`);
    }
  });
});

test("findSeed tolerates typos and partial ids, as lore_find promises", () => {
  assert.equal(findSeed("generous-lord").id, "the-generous-lord");
  assert.equal(findSeed("blackthorns-secrte").id, "blackthorns-secret");
  assert.throws(() => findSeed("zzzzzzzz"), /not found/);
});
