import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ALWAYS_LOAD, toolAnnotations } from "./toolMeta.js";

describe("toolAnnotations", () => {
  test("lookups, lists and rolls are read-only and idempotent", () => {
    for (const name of ["get_campaign", "list_characters", "srd_lookup", "lore_find", "roll_d20", "character_ability_check"]) {
      const a = toolAnnotations(name);
      assert.equal(a.readOnlyHint, true, name);
      assert.equal(a.destructiveHint, false, name);
      assert.equal(a.idempotentHint, true, name);
    }
  });

  test("deletes and removals are destructive", () => {
    for (const name of ["delete_character", "delete_campaign", "remove_quest", "remove_homebrew", "trim_log", "discard_encounter", "character_remove_item", "character_remove_trait", "sell_item", "homebrew_add_weapon"]) {
      assert.equal(toolAnnotations(name).destructiveHint, true, name);
    }
    for (const name of ["character_remove_condition", "encounter_remove_condition"]) {
      assert.equal(toolAnnotations(name).destructiveHint, false, name);
    }
  });

  test("ordinary writers are neither read-only nor destructive; setters are idempotent", () => {
    assert.deepEqual(toolAnnotations("character_take_damage"), { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
    for (const name of ["character_remove_condition", "encounter_remove_condition"]) {
      assert.equal(toolAnnotations(name).destructiveHint, false, name);
    }
    assert.equal(toolAnnotations("update_campaign_summary").idempotentHint, true);
    assert.equal(toolAnnotations("encounter_set_zone").idempotentHint, true);
    assert.deepEqual(toolAnnotations("set_campaign_chaos"), { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  });

  test("the always-load set names per-turn tools", () => {
    assert.ok(ALWAYS_LOAD.has("get_campaign") && ALWAYS_LOAD.has("next_turn"));
  });
});
