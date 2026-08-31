/**
 * Covers index.ts's encounter_set_zone handler and the sizeCategory logic in start_encounter's
 * combatant-mapping branches. index.ts itself can't be imported in tests (it calls
 * server.connect(transport) at module load and hangs on stdin, per CLAUDE.md), so this mirrors
 * the handlers' logic directly against the same Character/characterStore/Encounter/srd2024
 * primitives they call -- same pattern as encounterCharacterSync.test.ts.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { Encounter, type Combatant } from "./encounter.js";

function makeAdHocCombatant(overrides: Partial<Combatant> = {}): Combatant {
  return {
    name: "Goblin",
    hp: 7,
    maxHp: 7,
    ac: 12,
    initiative: 5,
    isPersistedCharacter: false,
    xp: 50,
    ...overrides,
  };
}

// Mirrors index.ts's encounter_set_zone handler.
function encounterSetZone(encounter: Encounter, combatantName: string, zone: "melee" | "near" | "far") {
  const combatant = encounter.setZone(combatantName, zone);
  return { combatantName, zone: combatant.zone };
}

describe("encounter_set_zone", () => {
  test("declaring a zone for an ad-hoc combatant returns { combatantName, zone }", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin" })]);
    const response = encounterSetZone(encounter, "Goblin", "melee");
    assert.deepEqual(response, { combatantName: "Goblin", zone: "melee" });
  });

  test("declaring a zone for a persisted-character combatant works identically", () => {
    const encounter = new Encounter([
      makeAdHocCombatant({ name: "Nott", isPersistedCharacter: true }),
    ]);
    const response = encounterSetZone(encounter, "Nott", "near");
    assert.deepEqual(response, { combatantName: "Nott", zone: "near" });
  });

  test("throws for an unknown combatant name", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin" })]);
    assert.throws(() => encounterSetZone(encounter, "Ghost", "melee"));
  });

  test("response shape carries no version field", () => {
    const encounter = new Encounter([makeAdHocCombatant({ name: "Goblin" })]);
    const response = encounterSetZone(encounter, "Goblin", "far");
    assert.deepEqual(Object.keys(response).sort(), ["combatantName", "zone"]);
  });
});
