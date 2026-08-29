/**
 * Covers the NPC-fate-bridging step index.ts's end_encounter handler implements: any campaign NPC
 * whose combatant dropped to 0 hp gets a baseline `lastSeen` note. index.ts itself can't be
 * imported in tests (it calls server.connect(transport) at module load and hangs on stdin, per
 * CLAUDE.md), so this replicates that step directly against the same Campaign/Encounter
 * primitives it calls -- purely in-memory, so unlike campaignStore.test.ts this never touches the
 * real data/campaign.json and needs no backup/restore around it.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Campaign } from "./campaign.js";
import { Encounter } from "./encounter.js";

function makeCampaign(): Campaign {
  return new Campaign({ name: "The Ember Hollow Saga" });
}

// Mirrors index.ts's end_encounter handler's NPC-fate-bridging step.
function bridgeNPCFates(encounter: Encounter, campaign: Campaign): string[] {
  const defeatedNPCs = encounter.combatants
    .filter(
      c => !c.isPersistedCharacter && c.hp <= 0 && campaign.npcs.some(npc => npc.name === c.name),
    )
    .map(c => c.name);
  for (const name of defeatedNPCs) {
    campaign.updateNPC(name, { lastSeen: "Defeated in the party's last encounter." });
  }
  return defeatedNPCs;
}

// Mirrors index.ts's end_encounter handler's log-entry composition step (post richer-logging).
function composeEndEncounterLogText(encounter: Encounter, total: number): string {
  const survivingCharacters = encounter.combatants
    .filter(c => c.isPersistedCharacter && c.hp > 0)
    .map(c => c.name);
  const fallenPartyMembers = encounter.combatants
    .filter(c => c.isPersistedCharacter && c.hp <= 0)
    .map(c => c.name);
  const allDefeatedEnemies = encounter.combatants
    .filter(c => !c.isPersistedCharacter && c.hp <= 0)
    .map(c => c.monsterName ?? c.name);

  return (
    `Encounter ended: ${total} XP earned. ` +
    `Survivors: ${survivingCharacters.length > 0 ? survivingCharacters.join(", ") : "none"}. ` +
    `Fallen: ${fallenPartyMembers.length > 0 ? fallenPartyMembers.join(", ") : "none"}. ` +
    `Defeated: ${allDefeatedEnemies.length > 0 ? allDefeatedEnemies.join(", ") : "none"}.`
  );
}

describe("end_encounter's NPC-fate-bridging sync", () => {
  test("sets lastSeen on a campaign NPC whose combatant dropped to 0 hp", () => {
    const campaign = makeCampaign();
    campaign.addNPC({ name: "Grung the Butcher", description: "A brute", disposition: "Hostile" });
    const encounter = new Encounter([
      { name: "Grung the Butcher", hp: 0, maxHp: 20, ac: 14, initiative: 10, isPersistedCharacter: false, xp: 100 },
    ]);

    const defeatedNPCs = bridgeNPCFates(encounter, campaign);

    assert.deepEqual(defeatedNPCs, ["Grung the Butcher"]);
    assert.equal(
      campaign.npcs.find(n => n.name === "Grung the Butcher")!.lastSeen,
      "Defeated in the party's last encounter.",
    );
  });

  test("leaves a surviving NPC's lastSeen untouched", () => {
    const campaign = makeCampaign();
    campaign.addNPC({ name: "Grung the Butcher", description: "A brute", disposition: "Hostile" });
    const encounter = new Encounter([
      { name: "Grung the Butcher", hp: 5, maxHp: 20, ac: 14, initiative: 10, isPersistedCharacter: false, xp: 100 },
    ]);

    const defeatedNPCs = bridgeNPCFates(encounter, campaign);

    assert.deepEqual(defeatedNPCs, []);
    assert.equal(campaign.npcs.find(n => n.name === "Grung the Butcher")!.lastSeen, undefined);
  });

  test("ignores a defeated ad-hoc combatant that isn't a tracked campaign NPC", () => {
    const campaign = makeCampaign();
    const encounter = new Encounter([
      { name: "Goblin 1", hp: 0, maxHp: 7, ac: 12, initiative: 10, isPersistedCharacter: false, xp: 50 },
    ]);

    const defeatedNPCs = bridgeNPCFates(encounter, campaign);

    assert.deepEqual(defeatedNPCs, []);
  });

  test("ignores a persisted-character combatant at 0 hp, even if its name matches a campaign NPC", () => {
    const campaign = makeCampaign();
    campaign.addNPC({ name: "Percy", description: "A party member", disposition: "Friendly" });
    const encounter = new Encounter([
      { name: "Percy", hp: 0, maxHp: 10, ac: 15, initiative: 10, isPersistedCharacter: true, xp: 0 },
    ]);

    const defeatedNPCs = bridgeNPCFates(encounter, campaign);

    assert.deepEqual(defeatedNPCs, []);
    assert.equal(campaign.npcs.find(n => n.name === "Percy")!.lastSeen, undefined);
  });
});

describe("end_encounter's richer log entry", () => {
  test("names survivors, a fallen party member, a tracked NPC, and an untracked monster", () => {
    const encounter = new Encounter([
      { name: "Percy", hp: 12, maxHp: 12, ac: 15, initiative: 20, isPersistedCharacter: true, xp: 0 },
      { name: "Vex", hp: 0, maxHp: 10, ac: 13, initiative: 15, isPersistedCharacter: true, xp: 0 },
      {
        name: "Grung the Butcher",
        hp: 0,
        maxHp: 20,
        ac: 14,
        initiative: 10,
        isPersistedCharacter: false,
        xp: 100,
      },
      {
        name: "Goblin 1",
        hp: 0,
        maxHp: 7,
        ac: 12,
        initiative: 5,
        isPersistedCharacter: false,
        xp: 50,
        monsterName: "Goblin",
      },
    ]);

    const text = composeEndEncounterLogText(encounter, 150);

    assert.equal(
      text,
      "Encounter ended: 150 XP earned. Survivors: Percy. Fallen: Vex. Defeated: Grung the Butcher, Goblin.",
    );
  });

  test("says 'Fallen: none' when no party member went down", () => {
    const encounter = new Encounter([
      { name: "Percy", hp: 12, maxHp: 12, ac: 15, initiative: 20, isPersistedCharacter: true, xp: 0 },
      { name: "Goblin 1", hp: 0, maxHp: 7, ac: 12, initiative: 5, isPersistedCharacter: false, xp: 50 },
    ]);

    const text = composeEndEncounterLogText(encounter, 50);

    assert.match(text, /Fallen: none\./);
  });

  test("says 'Defeated: none' when every enemy survived", () => {
    const encounter = new Encounter([
      { name: "Percy", hp: 12, maxHp: 12, ac: 15, initiative: 20, isPersistedCharacter: true, xp: 0 },
      { name: "Goblin 1", hp: 3, maxHp: 7, ac: 12, initiative: 5, isPersistedCharacter: false, xp: 50 },
    ]);

    const text = composeEndEncounterLogText(encounter, 0);

    assert.match(text, /Defeated: none\./);
  });
});
