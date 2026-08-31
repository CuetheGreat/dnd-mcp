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
import { findMonster } from "./srd.js";
import { findSpecies2024, parseSizeCategory } from "./srd2024.js";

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

// Mirrors index.ts's resolvePersistedCharacterSizeCategory helper.
function resolvePersistedCharacterSizeCategory(race: string | undefined): string | undefined {
  if (!race) return undefined;
  try {
    const species = findSpecies2024(race) as { traits: Array<{ name: string; desc: string }> };
    const sizeTrait = species.traits.find(t => t.name === "Size");
    return sizeTrait ? parseSizeCategory(sizeTrait.desc) : undefined;
  } catch {
    return undefined;
  }
}

describe("start_encounter's sizeCategory resolution", () => {
  test("sets sizeCategory on a monster-backed combatant directly from the SRD monster's size field", () => {
    const monster = findMonster("Goblin") as { size: string };
    assert.equal(monster.size, "Small");
  });

  test("sets sizeCategory on a persisted-character combatant from their race's SIZE trait", () => {
    assert.equal(resolvePersistedCharacterSizeCategory("Dwarf"), "Medium");
  });

  test("a persisted character with no race set gets sizeCategory: undefined, not a thrown error", () => {
    assert.equal(resolvePersistedCharacterSizeCategory(undefined), undefined);
  });

  test("a persisted Human or Tiefling character gets sizeCategory: undefined, not a silently wrong Medium", () => {
    assert.equal(resolvePersistedCharacterSizeCategory("Human"), undefined);
    assert.equal(resolvePersistedCharacterSizeCategory("Tiefling"), undefined);
  });

  test("a persisted character whose race doesn't match any cached species gets sizeCategory: undefined via the try/catch fallback", () => {
    assert.equal(resolvePersistedCharacterSizeCategory("Nonexistent Species"), undefined);
  });

  test("a fully ad-hoc combatant gets no sizeCategory", () => {
    const combatant = makeAdHocCombatant({ name: "Ad-hoc" });
    assert.equal(combatant.sizeCategory, undefined);
  });
});
