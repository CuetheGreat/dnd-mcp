import "./testDataDir.js"
import { describe, test } from "node:test";
import { save, deleteCharacter } from "./characterStore.js";
import assert from "node:assert/strict";
import { Character } from "./character.js";
import { Campaign } from "./campaign.js";
import { awardXP } from "./party.js";
import { XP_THRESHOLDS_BY_LEVEL } from "./encounter.js";

const scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

function setup() {
  const thief = new Character({ name: "Thief", abilityScores: scores, maxHP: 10, ac: 10, level: 1 });
  const vet = new Character({ name: "Vet", abilityScores: scores, maxHP: 30, ac: 15, level: 5 });
  const byName: Record<string, Character> = { thief, vet };
  const saved: string[] = [];
  return {
    thief,
    vet,
    saved,
    load: (n: string) => {
      const c = byName[n.toLowerCase()];
      if (!c) throw new Error(`Character "${n}" does not exist.`);
      return c;
    },
    persist: (c: Character) => saved.push(c.name),
  };
}

describe("awardXP", () => {
  test("difficulty pays each character their own level's threshold, and logs it", () => {
    const { thief, vet, saved, load, persist } = setup();
    const campaign = new Campaign({ name: "Test Award" });
    const result = awardXP(campaign, { names: ["Thief", "Vet"], difficulty: "medium", reason: "talked past the gate" }, load, persist);
    assert.equal(thief.xp, 50);
    assert.equal(vet.xp, 500);
    assert.deepEqual(saved, ["Thief", "Vet"]);
    assert.match(campaign.log.at(-1)!.text, /Thief \+50, Vet \+500 -- talked past the gate/);
    assert.equal(result.awards[0].readyToLevel, false);
  });

  test("flags a character whose XP reached the next level, and pays a repeated name once", () => {
    const { thief, load, persist } = setup();
    const result = awardXP(null, { names: ["Thief", "thief"], amount: 300, reason: "milestone" }, load, persist);
    assert.equal(thief.xp, 300);
    assert.equal(result.awards.length, 1);
    assert.equal(result.awards[0].readyToLevel, true);
    assert.equal(result.logEntry, undefined);
  });

  test("a flat award is capped at twice a deadly fight, or enough to reach the next level", () => {
    const { thief, vet, load, persist } = setup();
    assert.throws(() => awardXP(null, { names: ["Thief"], amount: 301, reason: "x" }, load, persist), /at most 300/);
    assert.equal(thief.xp, 0);
    vet.xp = 13_000; // 1,000 short of level 6, so twice a deadly fight (2,200 at level 5) is the larger cap
    const vetCap = 2 * XP_THRESHOLDS_BY_LEVEL[5].deadly;
    assert.throws(() => awardXP(null, { names: ["Vet"], amount: vetCap + 1, reason: "x" }, load, persist), /at most 2200/);
    awardXP(null, { names: ["Thief"], amount: 300, reason: "milestone" }, load, persist);
    assert.equal(thief.xp, 300);
  });

  test("a missing character saves nobody", () => {
    const { thief, saved, load, persist } = setup();
    assert.throws(() => awardXP(null, { names: ["Thief", "Ghost"], amount: 10, reason: "x" }, load, persist), /does not exist/);
    assert.deepEqual(saved, []);
    assert.equal(thief.xp, 0);
  });

  test("refuses both or neither of amount/difficulty, and an empty party", () => {
    const { load, persist } = setup();
    assert.throws(() => awardXP(null, { names: ["Thief"], reason: "x" }, load, persist), /exactly one/);
    assert.throws(() => awardXP(null, { names: ["Thief"], amount: 5, difficulty: "easy", reason: "x" }, load, persist), /exactly one/);
    assert.throws(() => awardXP(new Campaign({ name: "Empty" }), { amount: 5, reason: "x" }, load, persist), /party is empty/);
  });

  test("with no names, the dead party member is not paid", () => {
    const alive = new Character({ name: "AwardXP Alive", abilityScores: scores, maxHP: 10, ac: 10, level: 1 });
    const dead = new Character({ name: "AwardXP Dead", abilityScores: scores, maxHP: 10, ac: 10, level: 1 });
    dead.hp = 0;
    dead.deathSaveFailures = 3;
    save(alive);
    save(dead);
    try {
      const campaign = new Campaign({ name: "Test Dead Award" });
      campaign.partyMembers = [alive.name, dead.name];
      const saved: string[] = [];
      const result = awardXP(campaign, { difficulty: "medium", reason: "x" }, undefined, c => saved.push(c.name));
      assert.deepEqual(result.awards.map(a => a.name), [alive.name]);
      assert.deepEqual(saved, [alive.name]);
      campaign.partyMembers = [dead.name];
      assert.throws(() => awardXP(campaign, { amount: 5, reason: "x" }, undefined, () => {}), /all dead/);
    } finally {
      deleteCharacter(alive.name);
      deleteCharacter(dead.name);
    }
  });
});
