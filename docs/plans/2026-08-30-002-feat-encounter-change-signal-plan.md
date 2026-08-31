---
title: Track an encounter version number so callers can detect state changes
type: feat
date: 2026-08-30
---

# Track an encounter version number so callers can detect state changes

## Summary

Nothing today tells a caller whether an active encounter's state has changed since they last looked at it -- there's no consistent signal across the encounter- and character-mutating tools, so a DM regenerating a visual encounter artifact has no cheap way to know when a refresh is actually needed. This plan adds a monotonic `version` counter to `Encounter` itself, incremented inside its own mutating methods rather than at each external call site -- which gives automatic coverage of every current and future mutation path, not just the ones a hook is manually wired into.

This is idea #2 from the encounter-artifact ideation pass (`docs/ideation/2026-08-30-encounter-artifact-ideation.html`), narrowed during solo-mode scoping: the signal itself is in scope; wiring `dm-persona.md` to act on it, and the artifact's own template and positioning work, are deferred (see Scope Boundaries).

## Requirements

- R1. Every mutation that changes an active encounter's combatants (hp, conditions, turn/round advance) increments a shared version counter, regardless of which tool triggered it -- directly (`encounter_*` tools) or indirectly (`character_*` tools mutating a combatant via the sync helpers added in PR #19).
- R2. `get_encounter` returns the current version number.
- R3. `start_encounter`, `next_turn`, `encounter_apply_damage`, and `encounter_heal` also return the current version number in their existing JSON response, as an additive field.
- R4. Constructing a new encounter via `start_encounter` starts the version at a known value (0).
- R5. `encounter_add_condition`/`encounter_remove_condition` and every `character_*` tool's response shape are unchanged by this plan -- a caller wanting the version after one of those calls uses `get_encounter`.
- R6. Tearing down the encounter (`end_encounter`/`discard_encounter`) requires no version handling, since the encounter ceases to exist.

## Key Technical Decisions

- **Version lives on `Encounter` itself, incremented inside its own mutating methods** (`nextTurn`, `applyDamage`, `heal`, `setHp`, `setConditions`, `addCondition`, `removeCondition`) rather than as a separate hook called from each `index.ts` handler. Doc review found one existing bypass this decision depends on closing: `next_turn`'s handler ticks an ad-hoc combatant's conditions with a direct field assignment (`endingCombatant.conditions = tickConditionsList(...)`, `src/index.ts` ~line 1733-1734) rather than calling `Encounter.setConditions()` -- and since `getCurrentTurn()` returns a live reference into `this.combatants`, that's a real mutation outside all 7 listed methods. U2 fixes this call site to route through `setConditions()` (see U2's Approach) so the "every mutation path already routes through one of these methods" property becomes true rather than assumed. With that fix, incrementing inside the methods gives complete, automatic coverage of the current call-site surface (`encounter_*`/lifecycle tools directly, and `character_*` tools that mutate an active combatant via `syncEncounterHp`/`syncEncounterConditions`/`syncEncounterHpAndConditions`) and any future call site, without anyone needing to remember to call a hook -- resolving the "trigger surface" call-out from solo-mode scoping by making the surface automatic rather than an enumerated list.
- **A monotonic integer counter, not a boolean "changed" flag.** Lets a caller detect *that* changes happened, not necessarily an exact count of logical changes -- several handlers call two version-incrementing `Encounter` methods per single tool invocation (e.g. `encounter_apply_damage`/`encounter_heal`/`next_turn` against a persisted-character combatant call both `setHp()`/`heal()`/`nextTurn()` and `setConditions()` via the sync helpers), so a single tool call can raise `version` by 2, not 1. The counter is a monotonic activity signal ("something changed, this many `Encounter`-method calls occurred"), not a literal count of distinct field changes -- mirrors the version-stamping approach the ideation pass surfaced independently (cross-domain idea #3, "radar-style incremental redraw"), with that caveat now explicit rather than implied.
- **Response-shape changes limited to `get_encounter` and the 4 tools that already return rich JSON.** `get_encounter` needs no code change at all -- its response already spreads `...currentEncounter`, so `version` appears automatically as soon as it's a property on the class. `start_encounter`/`next_turn`/`encounter_apply_damage`/`encounter_heal` cherry-pick specific fields into their response objects today, so each needs one added line. `encounter_add_condition`/`encounter_remove_condition`'s sparse response and every `character_*` tool's plain-text response are left untouched, keeping this plan's blast radius small; `get_encounter` is always available as the fallback read.
- **`dm-persona.md` is not touched by this plan.** The signal has no consumer yet -- wiring "regenerate the encounter artifact" instructions to it is deferred to a follow-up plan once the artifact itself has a template to regenerate (see Scope Boundaries). Instructing regeneration before that exists would be half-wired guidance.

## Scope Boundaries

### Deferred to Follow-Up Work

- Wiring `dm-persona.md` to consume the version signal and trigger artifact regeneration.
- The battle-map positioning work and the artifact's own visual template (separate ideas from the same ideation pass).
- Extending `encounter_add_condition`/`encounter_remove_condition` and the `character_*` tools' responses to also carry the version inline, rather than requiring a separate `get_encounter` call.

## High-Level Technical Design

Because the increment lives inside `Encounter`'s own mutating methods, every tool that reaches one of them bumps the version correctly -- whether or not that tool's own response surfaces the number. The table shows the full current call-site coverage and which responses this plan actually changes:

| Tool | Reaches `Encounter`'s mutating methods via | Response includes `version`? |
|---|---|---|
| `start_encounter` | constructs a new `Encounter` (version starts at 0) | Yes -- added |
| `get_encounter` | read-only | Yes -- automatic (`...currentEncounter` spread) |
| `next_turn` | `nextTurn()`, plus `setConditions()` for the ending combatant (unconditional for a persisted character; conditional on existing conditions for an ad-hoc one) | Yes -- added |
| `encounter_apply_damage` | `setHp()` or `applyDamage()`; plus `setConditions()` via sync helpers for a persisted-character target | Yes -- added |
| `encounter_heal` | `heal()`; plus `setConditions()` via sync helpers for a persisted-character target | Yes -- added |
| `encounter_add_condition` | `addCondition()` | No -- deferred, use `get_encounter` |
| `encounter_remove_condition` | `removeCondition()` | No -- deferred, use `get_encounter` |
| `character_take_damage`/`heal`/`death_save`/`spend_hit_dice`/`long_rest`/`party_long_rest` | `setHp()` + `setConditions()` via `syncEncounterHpAndConditions()` | No -- deferred, use `get_encounter` |
| `character_add_condition`/`remove_condition`/`tick_conditions` | `setConditions()` via `syncEncounterConditions()` | No -- deferred, use `get_encounter` |
| `end_encounter`/`discard_encounter` | tears down the encounter (`currentEncounter = null`) | N/A -- no active encounter afterward |

The bottom two `character_*` groups and the two `encounter_*_condition` tools still correctly increment the version (their calls reach `Encounter`'s methods the same as every other row) -- they just don't return it inline this round, per the scope boundary above.

## Implementation Units

### U1. Add `Encounter.version`, incremented in every mutating method

**Goal:** Give `Encounter` a monotonic counter that increments on every state change, regardless of which method causes it.

**Requirements:** R1, R4

**Dependencies:** none

**Files:**
- `src/encounter.ts`
- `src/encounter.test.ts`

**Approach:** Add a public `version: number` field, initialized to `0` in the constructor alongside `turnIndex`/`round`. Increment it by 1 at the end of `applyDamage`, `heal`, `setHp`, `setConditions`, `addCondition`, and `removeCondition` -- each has exactly one return statement after its throw guard, so "at the end" is unambiguous. `nextTurn` is different: it has two return points (an early return inside its loop, hit on the common case of finding a conscious combatant immediately, and a fallback return after the loop, hit only when nobody conscious is found in a full lap -- see `src/encounter.ts` lines 73-84). Since `nextTurn()` always performs exactly one call's worth of work regardless of which return fires, increment `version` once, unconditionally, before the loop starts (not tied to either return) rather than "at the end" the way the other six methods are -- placing it only before the line-83 fallback would silently skip the increment on the typical call. Read-only methods (`getCurrentTurn`, `getInitiativeOrder`, `isCombatOver`, `totalXPEarned`) do not touch it.

**Patterns to follow:** The existing `round`/`turnIndex` fields for where a per-encounter counter lives and how it's initialized in the constructor.

**Test scenarios:**
- Happy path: a new `Encounter` starts at `version: 0`.
- Happy path: each of the 7 mutating methods (`nextTurn`, `applyDamage`, `heal`, `setHp`, `setConditions`, `addCondition`, `removeCondition`) increments `version` by exactly 1 per call.
- Happy path: multiple mutations accumulate (3 calls across different methods -> `version: 3`).
- Edge case: read-only methods (`getCurrentTurn`, `getInitiativeOrder`, `isCombatOver`, `totalXPEarned`) leave `version` unchanged.
- Edge case: a method call that throws (e.g. `setHp` on an unknown combatant name) does not increment `version` -- the mutation never happened.

**Verification:** `src/encounter.test.ts`'s new `version` describe block passes; no existing `encounter.test.ts` assertions change (confirmed no test does a full deep-equality assertion against an `Encounter` instance, so adding the field is non-breaking).

### U2. Surface `version` in the 4 rich-JSON encounter-lifecycle responses

**Goal:** Let a caller read the current version from `start_encounter`, `next_turn`, `encounter_apply_damage`, and `encounter_heal`'s own responses, without a separate `get_encounter` round-trip.

**Requirements:** R2, R3, R5

**Dependencies:** U1

**Files:**
- `src/index.ts`
- `src/encounterVersion.test.ts` (new)

**Approach:** Add a `version: currentEncounter.version` field to the response objects of `start_encounter`, `next_turn`, `encounter_apply_damage`, and `encounter_heal` -- each currently cherry-picks specific fields rather than spreading the whole `Encounter`, so each needs one added line. `get_encounter` needs no code change: its response already does `{ ...currentEncounter, combatOver: ... }`, so `version` appears automatically once U1 lands. Leave `encounter_add_condition`/`encounter_remove_condition` and every `character_*` handler's response untouched, per the Scope Boundaries.

Also fix `next_turn`'s ad-hoc-combatant branch (`src/index.ts` ~line 1733-1734) to route through `Encounter.setConditions()` instead of a direct field assignment: replace `endingCombatant.conditions = tickConditionsList(endingCombatant.conditions)` with `currentEncounter.setConditions(endingCombatant.name, tickConditionsList(endingCombatant.conditions))`. This is what makes U1's "every mutation routes through one of `Encounter`'s own methods" property actually true for this path (doc review found it wasn't, prior to this fix) -- it belongs in U2 rather than U1 because the call site being fixed lives in `index.ts`, not `encounter.ts`.

**Patterns to follow:** `combatOver: currentEncounter.isCombatOver()`, already added as a one-line extra field in each of these same 4 responses -- `version` follows the identical shape.

**Test scenarios:**
- Happy path: `start_encounter`'s response includes `version: 0` for a freshly constructed encounter.
- Happy path: after one `next_turn` call ending an ad-hoc combatant with no `conditions` field set at all (the `else if (endingCombatant.conditions)` branch is skipped), only `nextTurn()` fires and the response's `version` is 1 higher than before the call.
- Happy path: after one `next_turn` call ending a persisted-character combatant, `setConditions()` and `nextTurn()` both fire -- the persisted branch calls `tickConditions()`/`setConditions()` unconditionally, with no check for whether the character actually had conditions to tick -- so the response's `version` is 2 higher than before the call, regardless of whether the character had any conditions.
- Happy path: after one `next_turn` call ending an ad-hoc combatant that does have a `conditions` list set, both `setConditions()` (via the U2 fix) and `nextTurn()` fire and the response's `version` is 2 higher than before the call.
- Happy path: `encounter_apply_damage` and `encounter_heal` against a persisted-character combatant (exercising the `setHp`/`heal` + `setConditions` path via the sync helpers) raise `version` by 2, not 1.
- Happy path: `encounter_apply_damage` and `encounter_heal` against an ad-hoc combatant (no sync helper call) raise `version` by 1.
- Happy path: `get_encounter`'s response includes the current version with no dedicated code path -- proves the spread-derived behavior holds.
- Regression: `encounter_add_condition`/`encounter_remove_condition`'s response shape is unchanged (still exactly `{ combatantName, conditions }`), confirming the deliberate scope boundary.

**Verification:** `src/encounterVersion.test.ts` passes; full test suite unaffected elsewhere.

## Sources & Research

- `src/index.ts` -- every `currentEncounter.*` call site was checked for direct field mutation bypassing `Encounter`'s own methods. One was found: `next_turn`'s ad-hoc-combatant branch (~line 1733-1734) assigns `endingCombatant.conditions` directly rather than calling `setConditions()` -- U2 fixes this call site (see U2's Approach) so U1's coverage claim holds in practice, not just in the current handler set. `get_encounter`'s handler already spreads `...currentEncounter`; `start_encounter`/`next_turn`/`encounter_apply_damage`/`encounter_heal` cherry-pick fields into their response objects; `encounter_add_condition`/`encounter_remove_condition` return a minimal `{ combatantName, conditions }`; every `character_*` handler returns a plain text string, not JSON. Doc review (feasibility, adversarial) also found several of these handlers call two version-incrementing `Encounter` methods per single tool invocation for a persisted-character combatant (`setHp`/`heal` + `setConditions` via the sync helpers, or `setConditions` + `nextTurn`) -- reflected in U2's corrected test scenarios and the "monotonic activity counter, not a literal change-count" framing in Key Technical Decisions. A round-2 review pass on this plan (after the fixes above landed in the document) found two more: `nextTurn()`'s two return points mean "increment at the end" is ambiguous for that one method specifically (reflected in U1's Approach), and the persisted-character branch of `next_turn`'s handler calls `setConditions()` unconditionally rather than only when there were conditions to tick, which the original "no conditions to tick -> +1" test scenario didn't distinguish from the ad-hoc case (reflected in U2's corrected test scenarios and the High-Level Technical Design table's `next_turn`/`encounter_apply_damage`/`encounter_heal` rows).
- `src/encounter.ts` -- the `Encounter` class's full mutating-method surface (`nextTurn`, `applyDamage`, `heal`, `setHp`, `setConditions`, `addCondition`, `removeCondition`) and its constructor, where `round`/`turnIndex` already establish the pattern `version` follows.
- `src/encounter.test.ts` -- checked for any full-instance `deepEqual` assertion against an `Encounter` that a new field could break; none exist.
- `docs/ideation/2026-08-30-encounter-artifact-ideation.html` -- idea #2 (this plan's origin) and cross-domain idea #3 (the version-stamping precedent for using a counter over a boolean flag).
