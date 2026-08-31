---
title: Sync character conditions into the active encounter snapshot
type: fix
date: 2026-08-30
---

# Sync character conditions into the active encounter snapshot

## Summary

A persisted character's conditions can change mid-encounter -- directly via `character_add_condition`/`character_remove_condition`, or as a side effect of taking damage, healing, a death save, spending hit dice, or a rest -- without the active encounter's in-memory combatant snapshot ever being told. A combatant dropped to 0 hp mid-round, for instance, silently shows no "Unconscious" condition on the snapshot until `next_turn` finally ticks and re-syncs them. HP already has a proven fix for exactly this shape of drift (`syncEncounterHp`); this plan closes the same gap for conditions by mirroring that pattern, applied at every site conditions can actually change.

Surfaced by a fresh-context review during a broader encounter-artifact ideation pass as "the single most concrete, lowest-risk, highest-confidence idea" in that set (see Sources & Research). Document review of this plan (coherence, feasibility, and adversarial personas) then verified that the initial scope -- wiring the sync only into the two condition-specific tools -- would have missed the bug's most common trigger; the Requirements and Implementation Units below reflect the corrected, complete scope.

## Requirements

- R1. Adding or removing a condition on a persisted character directly (`character_add_condition`/`character_remove_condition`) updates that combatant's snapshot in the active encounter immediately, not just at their next turn.
- R2. The same holds for conditions that change as a *side effect* of another character mutation: `takeDamage()` auto-adding "Unconscious" at 0 hp, `heal()` auto-removing it above 0 hp, and a critical `rollDeathSave()` removing it -- whether triggered via `character_take_damage`/`character_heal`/`character_death_save`/`character_spend_hit_dice` (which heals internally) or via `encounter_apply_damage`/`encounter_heal`'s persisted-character branches.
- R3. `longRest()`'s Exhaustion reduction syncs the same way, whether triggered via `character_long_rest` or `party_long_rest`.
- R4. `character_tick_conditions`'s expiry-driven condition removal syncs into the active encounter the same way, even though it has no hp analog to piggyback on.
- R5. The sync is a silent no-op when there is no active encounter, or the character isn't a combatant in it -- mirroring `syncEncounterHp`'s existing behavior.
- R6. Ad-hoc/monster combatants are unaffected: their conditions continue to be owned by `Encounter.addCondition`/`removeCondition`, not this sync path.

## Key Technical Decisions

- **New `Encounter.setConditions()` method, structurally identical to `setHp`:** find-or-throw by combatant name, direct assignment, no merge logic. Keeps the sync surface consistent with the existing HP pattern rather than introducing a different shape for conditions.
- **New `syncEncounterConditions()` helper in `index.ts`, structurally identical to `syncEncounterHp`:** same no-op guards (no active encounter, no matching combatant, combatant not persisted). Called everywhere a persisted character's `conditions` can actually change -- not just the two condition-specific tools. Document review (coherence/feasibility/adversarial personas) verified that `takeDamage()`, `heal()`, and `rollDeathSave()` all mutate `conditions` as a side effect, and that `character_take_damage`, `character_heal`, `character_death_save`, `character_spend_hit_dice`, `character_long_rest`, `party_long_rest`, `encounter_apply_damage`, and `encounter_heal` all reach one of those methods without going through `character_add_condition`/`character_remove_condition` -- so a partial wiring (only the two condition tools) would leave the plan's own stated bug -- a combatant's mid-round condition change not showing up until `next_turn` -- open for its single most common trigger, taking damage to 0 hp.
- **Scope stays at the minimal patch, applied completely.** The originating ideation pass considered a deeper architectural fix (reading live `Character` state at render/hook time instead of trusting the snapshot at all) and a live-polling variant; the fresh-context review flagged live-polling specifically as over-engineered for this single-threaded, synchronous-per-call server. This plan still closes the gap by mirroring `syncEncounterHp`'s already-shipped, proven pattern rather than redesigning how encounter state is read -- it just applies that pattern at every site conditions can change, the same way `syncEncounterHp` already covers every site hp can change.

## Scope Boundaries

### Deferred to Follow-Up Work

- The broader "render-time join" redesign (reading live `Character` state at render time for every persisted combatant, rather than syncing the snapshot on write) considered in the originating ideation pass. Worth a future design conversation once this specific gap is closed, not part of this plan.
- The encounter-artifact visualization work the ideation pass was ultimately about. This plan is a scoped bug fix carved out of that pass, not the artifact itself.

## Implementation Units

### U1. Add `Encounter.setConditions()`

**Goal:** Give `Encounter` a write-time sync point for conditions, mirroring `setHp` exactly.

**Requirements:** R1, R2, R3, R4

**Dependencies:** none

**Files:**
- `src/encounter.ts`
- `src/encounter.test.ts`

**Approach:** Add a public `setConditions(targetName: string, conditions: Condition[]): Combatant` method to the `Encounter` class, placed directly after `setHp`. Mirror `setHp`'s shape exactly: find the combatant by name, throw `Combatant "<targetName>" not found.` if absent, assign `target.conditions = conditions`, return the target. Mirror `setHp`'s doc comment: this is the sync point a caller uses when conditions were already correctly computed elsewhere (a persisted `Character`'s `addCondition`/`removeCondition`), so the in-combat `Combatant.conditions` doesn't drift from that value.

**Patterns to follow:** `Encounter.setHp` (`src/encounter.ts`) for both the method shape and its doc-comment style.

**Test scenarios:**
- Happy path: `setConditions` on an existing combatant assigns the given conditions array and returns the updated combatant.
- Happy path: `setConditions` overwrites a combatant's existing conditions list entirely, not merged or appended -- matches how `next_turn`'s existing inline assignment (`endingCombatant.conditions = character.conditions`) already behaves.
- Edge case: `setConditions` with an empty array clears the combatant's conditions.
- Error path: `setConditions` on a name with no matching combatant throws `Combatant "<name>" not found.` -- mirrors `setHp`'s error.

**Verification:** `src/encounter.test.ts`'s new `setConditions` describe block passes; no existing `encounter.test.ts` assertions change.

### U2. Wire `syncEncounterConditions` into every condition-mutating path

**Goal:** Close the drift window everywhere a persisted character's conditions can actually change -- not just the two condition-specific tools, but every path that reaches `takeDamage()`, `heal()`, `rollDeathSave()`, `longRest()`, or `tickConditions()` -- so the fix covers the bug's most common real-world trigger (taking damage to 0 hp mid-round), not only its least common one.

**Requirements:** R1, R2, R3, R4, R5, R6

**Dependencies:** U1

**Files:**
- `src/index.ts`
- `src/encounterCharacterSync.test.ts`

**Approach:** Add a `syncEncounterConditions(character: Character): void` function in `index.ts`, placed directly after `syncEncounterHp`, with identical no-op guards: return if there's no active encounter, return if no matching combatant, return if the combatant isn't `isPersistedCharacter`. Otherwise call `currentEncounter.setConditions(character.name, character.conditions)`. Call it, immediately after `save(character)`, from every handler that mutates a persisted character's conditions -- directly or as a side effect:

- `character_add_condition` and `character_remove_condition` (direct).
- `character_take_damage`, `character_heal`, `character_death_save`, `character_spend_hit_dice` (`spendHitDice()` heals internally), `character_long_rest`, and `party_long_rest`'s per-character loop -- the same six handlers that already call `syncEncounterHp` at this position; add the new call alongside each existing one.
- `character_tick_conditions` -- no `syncEncounterHp` counterpart exists here (it doesn't touch hp), so this is a new call site with no existing sync call to sit beside.
- `encounter_apply_damage`'s and `encounter_heal`'s persisted-character branches -- these call `character.takeDamage()`/`character.heal()` directly (bypassing the `character_take_damage`/`character_heal` tools entirely) and today sync only hp (via `setHp` or `Encounter.heal`), never conditions.

**Patterns to follow:** `syncEncounterHp` (`src/index.ts`) and its six existing call sites for the helper shape and call placement; `encounterCharacterSync.test.ts`'s existing local mirror of `syncEncounterHp` and its "character_take_damage/character_heal syncing to an active encounter" describe block for the test-mirroring pattern to extend.

**Test scenarios:**
- Happy path: adding a condition to a persisted character who is a combatant in the active encounter updates that combatant's conditions in the same call, before their turn comes around.
- Happy path: removing a condition likewise updates the combatant's snapshot immediately.
- Integration scenario (the plan's core motivating case): a combatant is dropped to 0 hp mid-round via `character_take_damage` (not on their turn) -- confirm the encounter's combatant snapshot shows "Unconscious" without waiting for `next_turn`.
- Integration scenario: the same via `encounter_apply_damage`'s persisted-character branch, since it reaches `takeDamage()` by a separate path than `character_take_damage`.
- Integration scenario: healing a downed combatant above 0 hp via `character_heal` and via `encounter_heal` both clear "Unconscious" on the combatant snapshot immediately.
- Integration scenario: a critical death save via `character_death_save` clears "Unconscious" on the combatant snapshot immediately.
- Integration scenario: `character_long_rest` and `party_long_rest` reduce Exhaustion on the combatant snapshot immediately, not just at the character's next turn.
- Integration scenario: `character_tick_conditions` expiring a timed condition updates the combatant snapshot immediately.
- Edge case: is a silent no-op on the encounter when the character isn't a combatant in it -- mirrors the equivalent existing HP-sync test.
- Edge case: still updates the character normally with no active encounter -- mirrors the equivalent existing HP-sync test.
- Regression: ad-hoc/monster combatants are untouched by this sync path -- `encounter_add_condition`/`encounter_remove_condition` (`Encounter.addCondition`/`removeCondition`) remain the only way to set their conditions.

**Verification:** `src/encounterCharacterSync.test.ts`'s new describe block passes; the full test suite still passes with none of the existing HP-sync or condition-tick tests changed.

## Sources & Research

- `src/index.ts` -- `syncEncounterHp` and its six call sites (`character_take_damage`, `character_heal`, `character_death_save`, `character_spend_hit_dice`, `character_long_rest`, `party_long_rest`); `character_add_condition`/`character_remove_condition`/`character_tick_conditions` handlers, confirmed to call neither `syncEncounterHp` nor an equivalent; `encounter_apply_damage`/`encounter_heal`'s persisted-character branches, confirmed to call `character.takeDamage()`/`character.heal()` directly and sync only hp; `next_turn`'s existing inline `endingCombatant.conditions = character.conditions` assignment.
- `src/character.ts` -- `takeDamage()` (auto-adds "Unconscious" at 0 hp), `heal()` (auto-removes it above 0 hp), `rollDeathSave()` (removes it on a critical success), `longRest()` (reduces Exhaustion), `tickConditions()` (expires timed conditions) -- the five methods whose side effects on `conditions` this plan's sync coverage was expanded to follow.
- `src/encounter.ts` -- `Encounter.setHp` (the pattern this plan mirrors) and `Encounter.addCondition`/`removeCondition` (the ad-hoc-combatant-only path this plan does not touch, and the reason a persisted combatant is intentionally excluded from those methods).
- `src/encounterCharacterSync.test.ts` -- existing test file already mirroring `syncEncounterHp` and the HP-sync handler behavior locally; this is where U2's new tests extend the same pattern.
- `docs/ideation/2026-08-30-encounter-artifact-ideation.html` -- the originating ideation pass; idea #1 in that ranked list is the direct basis for this plan, including the fresh-context verifier's confidence read and the explicit rejection of the live-polling alternative.
- Document review of this plan (round 1): coherence-reviewer found no issues; feasibility-reviewer and adversarial-document-reviewer independently identified and verified (via direct codebase citation) that the initial U2 scope omitted the condition-mutating side effects of `takeDamage`/`heal`/`rollDeathSave`/`longRest`/`tickConditions` -- both findings are incorporated into the Requirements and U2 above.
