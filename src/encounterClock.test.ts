import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { afterFight, checkForEncounter, emptyCheckOutcome, fightChance, newClock, normalizeClock, type EncounterClock } from "./encounterClock.js";
import { Campaign, campaignBrief } from "./campaign.js";
import { rollEncounter } from "./randomTables.js";
import { encounterCheckLine } from "./summary.js";

const clock = (over: Partial<EncounterClock> = {}): EncounterClock => ({ ...newClock(), ...over });
const party = [3, 3, 3, 3];

describe("fightChance", () => {
  test("rises with quiet checks, is zero in the lull, and is certain on a drought cap or a pending chain", () => {
    assert.equal(fightChance(clock()), 2);
    assert.equal(fightChance(clock({ quietChecks: 2 })), 8);
    assert.equal(fightChance(clock({ quietChecks: 9 })), 20);
    assert.equal(fightChance(clock({ quietChecks: 5, lull: 1 })), 0);
    assert.equal(fightChance(clock({ tempo: "gentle", quietChecks: 1 })), 3);
    assert.equal(fightChance(clock({ tempo: "swingy", quietChecks: 10 })), 5);
    assert.equal(fightChance(clock({ tempo: "swingy", quietChecks: 11 })), 20);
    assert.equal(fightChance(clock({ chainNext: true, lull: 1 })), 20);
  });
});

describe("checkForEncounter", () => {
  test("a high roll is a fight: resets the danger, starts the lull, remembers the type and the group", () => {
    const result = checkForEncounter(clock({ quietChecks: 3 }), party, {}, () => 0.99);
    assert.equal(result.outcome, "fight");
    assert.equal(result.d20, 20);
    const e = result.encounter!;
    assert.deepEqual(e.reaction, { roll: 12, attitude: "friendly" });
    assert.equal(e.distanceFeet, 120);
    assert.equal(e.signsFirst, e.difficulty === "hard" || e.difficulty === "deadly");
    assert.deepEqual(result.clock, { tempo: "steady", quietChecks: 0, lull: 1, recentTypes: [e.type], recentEntries: [], checks: 1, lastFight: { monster: e.monster, count: e.count } });
  });

  test("the next check forgets a fight group that was never started; a saved one survives normalizing", () => {
    const fought = checkForEncounter(clock({ quietChecks: 3 }), party, {}, () => 0.99).clock;
    assert.deepEqual(normalizeClock(fought)!.lastFight, fought.lastFight);
    assert.equal(checkForEncounter(fought, party, {}, () => 0).clock.lastFight, undefined);
    assert.equal(normalizeClock({ ...fought, lastFight: { monster: "Goblin", count: 0 } })!.lastFight, undefined);
  });

  test("a low roll is quiet and raises the danger", () => {
    const result = checkForEncounter(clock({ quietChecks: 1 }), party, {}, () => 0);
    assert.equal(result.outcome, "quiet");
    assert.equal(result.clock.quietChecks, 2);
    assert.equal(encounterCheckLine(result), "Encounter check (steady, 5/20): d20 1 → no fight; d8 1: quiet");
  });

  test("the lull blocks a fight even on a 20 and doesn't raise the danger", () => {
    const result = checkForEncounter(clock({ lull: 1, quietChecks: 0 }), party, {}, () => 0.99);
    assert.equal(result.outcome, "thread");
    assert.deepEqual([result.clock.lull, result.clock.quietChecks], [0, 0]);
  });

  test("an empty check's d8 picks what turns up", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(emptyCheckOutcome), ["quiet", "tracks", "hazard", "discovery", "stranger", "thread", "thread", "thread"]);
  });

  test("signs foreshadow the next fight, which is those same creatures", () => {
    // d20 1 (no fight), d8 2 (signs); the group roll takes the rest.
    const seq = [0, 0.15];
    const signs = checkForEncounter(clock({ quietChecks: 1 }), party, {}, () => seq.shift() ?? 0.4);
    assert.equal(signs.outcome, "tracks");
    assert.deepEqual(signs.clock.foreshadowed, signs.tracksOf);
    const fight = checkForEncounter({ ...signs.clock, quietChecks: 9 }, party, {}, () => 0.99);
    assert.equal(fight.encounter!.monster, signs.tracksOf!.monster);
    assert.equal(fight.encounter!.signsFirst, false);
    assert.equal(fight.clock.foreshadowed, undefined);
  });

  test("foreshadowed creatures that no longer fit the party or the place are replaced", () => {
    const seq = [0, 0.15];
    const signs = checkForEncounter(clock({ quietChecks: 1 }), [1], {}, () => seq.shift() ?? 0.4);
    const later = checkForEncounter({ ...signs.clock, quietChecks: 9 }, [12, 12, 12, 12], {}, () => 0.99);
    assert.notEqual(later.encounter!.monster, signs.tracksOf!.monster);
    assert.equal(later.clock.foreshadowed, undefined);
  });

  test("hazards and discoveries skip recent picks", () => {
    const first = checkForEncounter(clock(), party, {}, (() => { const s = [0, 0.3]; return () => s.shift() ?? 0; })());
    assert.equal(first.outcome, "hazard");
    const second = checkForEncounter(first.clock, party, {}, (() => { const s = [0, 0.3]; return () => s.shift() ?? 0; })());
    assert.notEqual(second.prompt, first.prompt);
    assert.deepEqual(second.clock.recentEntries, [first.prompt, second.prompt]);
  });

  test("swingy can chain one follow-up fight, which doesn't chain again", () => {
    const first = checkForEncounter(clock({ tempo: "swingy", quietChecks: 11 }), party, {}, () => 0.1);
    assert.equal(first.outcome, "fight");
    assert.equal(first.clock.chainNext, true);
    const second = checkForEncounter(first.clock, party, {}, () => 0.1);
    assert.equal(second.chained, true);
    assert.equal(second.d20, undefined);
    assert.equal(second.clock.chainNext, undefined);
    assert.match(encounterCheckLine(second), /^Encounter check \(swingy, 20\/20\): follow-up → encounter/);
  });

  test("the player-facing line never names the monster", () => {
    const result = checkForEncounter(clock({ quietChecks: 9 }), party, {}, () => 0.5);
    assert.ok(!encounterCheckLine(result).includes(result.encounter!.monster));
  });
});

describe("clock memory", () => {
  test("afterFight keeps a pending chain and only the last three types", () => {
    const after = afterFight(clock({ chainNext: true, quietChecks: 4, recentTypes: ["a", "b", "c"] }), "d");
    assert.deepEqual(after, { tempo: "steady", quietChecks: 0, lull: 1, chainNext: true, recentTypes: ["b", "c", "d"], recentEntries: [], checks: 0 });
  });

  test("a hand-edited clock is made safe on load", () => {
    assert.equal(normalizeClock(undefined), undefined);
    assert.deepEqual(normalizeClock({ tempo: "frantic" as never, quietChecks: -3, lull: 1.6, recentTypes: ["beast", 7 as never] }), {
      tempo: "steady", quietChecks: 0, lull: 2, recentTypes: ["beast"], recentEntries: [], checks: 0,
    });
  });

  test("the campaign saves the clock, shows the next chance, and logs a tempo change without losing the danger", () => {
    const campaign = new Campaign({ name: "Clock Test" });
    assert.deepEqual(campaignBrief(campaign, []).encounterClock, { tempo: "steady", nextFightChance: "2/20", quietChecks: 0 });
    campaign.encounterClock = clock({ quietChecks: 2 });
    assert.equal(campaign.setTempo("swingy"), "steady");
    const reloaded = Campaign.fromJSON(JSON.parse(JSON.stringify(campaign)));
    assert.deepEqual(reloaded.encounterClock, { tempo: "swingy", quietChecks: 2, lull: 0, recentTypes: [], recentEntries: [], checks: 0 });
    assert.equal(reloaded.log.at(-1)!.text, "Encounter tempo: steady → swingy");
    const entries = campaign.log.length;
    campaign.setTempo("swingy");
    assert.equal(campaign.log.length, entries); // same tempo: nothing to log
  });
});

describe("rollEncounter wandering options", () => {
  test("a capped deadly group stays within 1.5x the deadly threshold", () => {
    for (let i = 0; i < 20; i++) {
      const r = rollEncounter(party, { difficulty: "deadly", capDeadly: true }, () => i / 20);
      assert.ok(r.adjustedXP <= 1.5 * r.partyThresholds.deadly, `${r.count} × ${r.monster}: ${r.adjustedXP}`);
    }
  });

  test("recent types are skipped when another type fits", () => {
    const first = rollEncounter(party, { difficulty: "medium" }, () => 0.3);
    const next = rollEncounter(party, { difficulty: "medium", avoidTypes: [first.type] }, () => 0.3);
    assert.notEqual(next.type, first.type);
  });
});
