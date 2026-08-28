/**
 * Covers the party-roster-aware behavior index.ts's party_short_rest/party_long_rest,
 * get_campaign, start_encounter (includeParty), and suggest_encounter_difficulty handlers
 * implement on top of Campaign.partyMembers -- index.ts itself can't be imported in tests (it
 * calls server.connect(transport) at module load and hangs on stdin, per CLAUDE.md), so this
 * replicates each handler's logic directly against the same Character/characterStore/Campaign/
 * Encounter primitives they call. Campaign objects here are used purely in-memory (like
 * encounterCampaignSync.test.ts) since none of this logic touches campaignStore/campaign.json;
 * characters are real, disk-backed characterStore records (like encounterCharacterSync.test.ts)
 * since the rest tools actually save to them.
 */
import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Character, characterSummary } from "./character.js";
import { save, loadOrThrow, exists, slugify } from "./characterStore.js";
import { Campaign } from "./campaign.js";

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
);

const createdNames: string[] = [];

afterEach(() => {
  for (const name of createdNames) {
    fs.rmSync(path.join(charactersDir, `${slugify(name)}.json`), { force: true });
  }
  createdNames.length = 0;
});

function makePersistedCharacter(name: string, overrides: Partial<Character> = {}): Character {
  const character = new Character({
    name,
    abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    maxHP: 10,
    ac: 10,
  });
  Object.assign(character, overrides);
  save(character);
  createdNames.push(name);
  return character;
}

function makeCampaign(partyMembers: string[]): Campaign {
  const campaign = new Campaign({ name: "The Ember Hollow Saga" });
  for (const name of partyMembers) campaign.addPartyMember(name);
  return campaign;
}

// Mirrors index.ts's resolvePartyCharacters helper -- slug-deduped, load-failure-tolerant.
function resolvePartyCharacters(
  partyMembers: string[],
): { resolved: { name: string; character: Character }[]; skipped: string[] } {
  const seenSlugs = new Set<string>();
  const resolved: { name: string; character: Character }[] = [];
  const skipped: string[] = [];
  for (const name of partyMembers) {
    const slug = slugify(name);
    if (seenSlugs.has(slug)) continue;
    if (!exists(name)) {
      skipped.push(name);
      continue;
    }
    let character: Character;
    try {
      character = loadOrThrow(name);
    } catch {
      skipped.push(name);
      continue;
    }
    seenSlugs.add(slug);
    resolved.push({ name, character });
  }
  return { resolved, skipped };
}

// Mirrors index.ts's get_campaign handler's partyRoster enrichment.
function partyRoster(campaign: Campaign) {
  return resolvePartyCharacters(campaign.partyMembers).resolved.map(({ character }) =>
    characterSummary(character),
  );
}

// Mirrors index.ts's party_short_rest handler.
function partyShortRest(campaign: Campaign) {
  const { resolved, skipped } = resolvePartyCharacters(campaign.partyMembers);
  const rested: { name: string; resources: Character["resources"] }[] = [];
  for (const { name, character } of resolved) {
    character.shortRest();
    save(character);
    rested.push({ name, resources: character.resources });
  }
  return { rested, skipped };
}

// Mirrors index.ts's party_long_rest handler.
function partyLongRest(campaign: Campaign) {
  const { resolved, skipped } = resolvePartyCharacters(campaign.partyMembers);
  const results: { name: string; hp: number; hitDiceRemaining: number; exhaustionLevel: number }[] = [];
  for (const { name, character } of resolved) {
    character.longRest();
    save(character);
    results.push({
      name,
      hp: character.hp,
      hitDiceRemaining: character.hitDiceRemaining,
      exhaustionLevel: character.exhaustionLevel(),
    });
  }
  return { results, skipped };
}

// Mirrors index.ts's start_encounter handler's includeParty expansion.
function expandCombatantsWithParty(
  combatants: { name: string }[],
  includeParty: boolean,
  campaign: Campaign,
): { name: string; modifier: number; xp: number }[] {
  if (!includeParty) return combatants as { name: string; modifier: number; xp: number }[]
  const explicitSlugs = new Set(combatants.map(c => slugify(c.name)));
  const partyAdditions = resolvePartyCharacters(campaign.partyMembers)
    .resolved.filter(({ name }) => !explicitSlugs.has(slugify(name)))
    .map(({ name }) => ({ name, modifier: 0, xp: 0 }));
  return [...(combatants as { name: string; modifier: number; xp: number }[]), ...partyAdditions];
}

// Mirrors index.ts's resolvePartyLevelsFromCampaign helper (suggest_encounter_difficulty).
function resolvePartyLevelsFromCampaign(campaign: Campaign): number[] {
  const levels = resolvePartyCharacters(campaign.partyMembers)
    .resolved.map(({ character }) => character.level)
    .filter((level): level is number => level !== undefined);
  if (levels.length === 0) {
    throw new Error(
      "No partyMembers resolved to a saved character with a level set -- pass partyLevels explicitly.",
    );
  }
  return levels;
}

describe("start_encounter's includeParty expansion", () => {
  test("adds every party member not already listed explicitly", () => {
    makePersistedCharacter("Yasha");
    makePersistedCharacter("Beau");
    const campaign = makeCampaign(["Yasha", "Beau"]);

    const expanded = expandCombatantsWithParty([{ name: "Yasha", modifier: 0, xp: 0 }], true, campaign);

    assert.deepEqual(
      expanded.map(c => c.name).sort(),
      ["Beau", "Yasha"],
    );
  });

  test("does not duplicate a party member already listed explicitly", () => {
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Yasha"]);

    const expanded = expandCombatantsWithParty([{ name: "Yasha", modifier: 0, xp: 0 }], true, campaign);

    assert.equal(expanded.filter(c => c.name === "Yasha").length, 1);
  });

  test("silently skips a party member with no matching character record", () => {
    const campaign = makeCampaign(["Ghost"]);

    const expanded = expandCombatantsWithParty([], true, campaign);

    assert.deepEqual(expanded, []);
  });

  test("does not duplicate an explicit combatant whose name differs only in case from a party member", () => {
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Yasha"]);

    const expanded = expandCombatantsWithParty([{ name: "yasha", modifier: 0, xp: 0 }], true, campaign);

    assert.equal(expanded.length, 1);
  });

  test("leaves combatants untouched when includeParty is false", () => {
    const campaign = makeCampaign(["Yasha"]);
    const combatants = [{ name: "Goblin", modifier: 0, xp: 50 }];

    const expanded = expandCombatantsWithParty(combatants, false, campaign);

    assert.deepEqual(expanded, combatants);
  });
});

describe("suggest_encounter_difficulty's party-level derivation", () => {
  test("derives levels from every party member with a level set", () => {
    makePersistedCharacter("Yasha", { level: 3 });
    makePersistedCharacter("Beau", { level: 4 });
    const campaign = makeCampaign(["Yasha", "Beau"]);

    assert.deepEqual(resolvePartyLevelsFromCampaign(campaign).sort(), [3, 4]);
  });

  test("silently skips a party member with no matching character record", () => {
    makePersistedCharacter("Yasha", { level: 3 });
    const campaign = makeCampaign(["Yasha", "Ghost"]);

    assert.deepEqual(resolvePartyLevelsFromCampaign(campaign), [3]);
  });

  test("throws when no partyMembers resolve to a leveled character", () => {
    makePersistedCharacter("Yasha"); // no level set
    const campaign = makeCampaign(["Yasha", "Ghost"]);

    assert.throws(() => resolvePartyLevelsFromCampaign(campaign), /pass partyLevels explicitly/);
  });

  test("throws for an empty party", () => {
    const campaign = makeCampaign([]);

    assert.throws(() => resolvePartyLevelsFromCampaign(campaign), /pass partyLevels explicitly/);
  });
});

describe("get_campaign's partyRoster enrichment", () => {
  test("resolves each party member into a live characterSummary", () => {
    makePersistedCharacter("Yasha", { level: 2 });
    makePersistedCharacter("Beau");
    const campaign = makeCampaign(["Yasha", "Beau"]);

    const roster = partyRoster(campaign);

    assert.deepEqual(
      roster.map(r => r.name),
      ["Yasha", "Beau"],
    );
    assert.equal(roster[0].level, 2);
  });

  test("silently omits a party member with no matching character record", () => {
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Yasha", "Ghost"]);

    const roster = partyRoster(campaign);

    assert.deepEqual(
      roster.map(r => r.name),
      ["Yasha"],
    );
  });

  test("silently omits a party member whose file exists but fails to load", () => {
    createdNames.push("Corrupt");
    fs.mkdirSync(charactersDir, { recursive: true });
    fs.writeFileSync(path.join(charactersDir, `${slugify("Corrupt")}.json`), "not valid json");
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Corrupt", "Yasha"]);

    const roster = partyRoster(campaign);

    assert.deepEqual(
      roster.map(r => r.name),
      ["Yasha"],
    );
  });

  test("dedupes two partyMembers strings that slugify to the same character", () => {
    makePersistedCharacter("Yasha", { level: 5 });
    const campaign = makeCampaign(["Yasha", "YASHA"]);

    const roster = partyRoster(campaign);

    assert.equal(roster.length, 1);
  });
});

describe("party_short_rest", () => {
  test("rests every party member with a real character record", () => {
    const yasha = makePersistedCharacter("Yasha");
    yasha.addResource("Rage", 2, "shortRest");
    yasha.useResource("Rage");
    save(yasha);
    makePersistedCharacter("Beau");
    const campaign = makeCampaign(["Yasha", "Beau"]);

    const result = partyShortRest(campaign);

    assert.deepEqual(
      result.rested.map(r => r.name),
      ["Yasha", "Beau"],
    );
    const yashaRested = result.rested.find(r => r.name === "Yasha")!;
    assert.deepEqual(yashaRested.resources, [{ name: "Rage", current: 2, max: 2, recharge: "shortRest" }]);
    assert.deepEqual(result.skipped, []);
    assert.equal(loadOrThrow("Yasha").getResource("Rage")?.current, 2);
  });

  test("silently skips a party member with no matching character record", () => {
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Yasha", "Ghost"]);

    const result = partyShortRest(campaign);

    assert.deepEqual(
      result.rested.map(r => r.name),
      ["Yasha"],
    );
    assert.deepEqual(result.skipped, ["Ghost"]);
  });

  test("dedupes two partyMembers strings that slugify to the same character, resting it once", () => {
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Yasha", "YASHA"]);

    const result = partyShortRest(campaign);

    assert.deepEqual(
      result.rested.map(r => r.name),
      ["Yasha"],
    );
  });
});

describe("party_long_rest", () => {
  test("long-rests every party member and reports hp/hitDice/exhaustion", () => {
    const yasha = makePersistedCharacter("Yasha", { level: 2 });
    yasha.takeDamage(8);
    save(yasha);
    makePersistedCharacter("Beau");
    const campaign = makeCampaign(["Yasha", "Beau"]);

    const result = partyLongRest(campaign);

    assert.equal(result.results.length, 2);
    const yashaResult = result.results.find(r => r.name === "Yasha")!;
    assert.equal(yashaResult.hp, 10);
    assert.deepEqual(result.skipped, []);
    assert.equal(loadOrThrow("Yasha").hp, 10);
  });

  test("silently skips a party member with no matching character record", () => {
    makePersistedCharacter("Yasha");
    const campaign = makeCampaign(["Yasha", "Ghost"]);

    const result = partyLongRest(campaign);

    assert.deepEqual(result.results.map(r => r.name), ["Yasha"]);
    assert.deepEqual(result.skipped, ["Ghost"]);
  });

  test("dedupes two partyMembers strings that slugify to the same character, reducing Exhaustion by only 1 level", () => {
    const yasha = makePersistedCharacter("Yasha");
    yasha.addCondition("Exhaustion", { level: 2 });
    save(yasha);
    const campaign = makeCampaign(["Yasha", "YASHA"]);

    const result = partyLongRest(campaign);

    assert.equal(result.results.length, 1);
    assert.equal(loadOrThrow("Yasha").exhaustionLevel(), 1);
  });
});
