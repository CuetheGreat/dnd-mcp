---
title: Track zone/range-band positioning on encounter combatants
type: feat
date: 2026-08-30
---

# Track zone/range-band positioning on encounter combatants

## Summary

There's no positioning signal on an encounter combatant today -- `character_attack`'s `withinFiveFeet` is a per-attack, pairwise, non-persisted boolean, and nothing else tracks range at all. This plan adds a DM-declared `zone` field ("melee"/"near"/"far", relative to whoever's turn it is) to `Combatant`, a new `encounter_set_zone` tool to declare it, and an `sizeCategory` field sourced from existing SRD data for a size-aware visual cue. This is idea #3 from the encounter-artifact ideation pass (`docs/ideation/2026-08-30-encounter-artifact-ideation.html#idea-3`).

## Requirements

- R1. `Combatant` gains an optional `zone` field (`"melee" | "near" | "far"`, undefined when undeclared) that `Encounter.setZone()` can overwrite directly.
- R2. A new `encounter_set_zone` MCP tool lets the DM declare a combatant's zone. It works for any combatant, persisted or ad-hoc.
- R3. Zone persists across turns until explicitly re-declared -- `nextTurn()` and every other existing mutating method leave an already-set zone untouched.
- R4. Zone is purely descriptive: it never automatically changes `character_attack`'s `withinFiveFeet` or any other existing mechanic.
- R5. Every combatant constructed via `start_encounter` carries an optional `sizeCategory`, sourced from the SRD monster's `size` field (monster-backed), the persisted character's species SIZE trait (persisted-character-backed), or left undefined (fully ad-hoc).
- R6. `zone` and `sizeCategory` surface automatically in every response that already returns `Combatant`/`combatants` -- no dedicated per-tool wiring needed.

## Key Technical Decisions

- **Zone is DM-declared, never auto-derived from SRD reach/range or `withinFiveFeet`.** `withinFiveFeet` is per-attack and pairwise, too sparse to back a general per-combatant zone. Auto-deriving from SRD monster reach would require parsing free-text attack descriptions -- exactly the fragile-regex risk the ideation pass's own rejected-idea-4 note already flagged and folded out of this idea (see Sources & Research). Mirrors the design philosophy already documented on `withinFiveFeet` itself: the caller affirmatively states range rather than the system silently inferring it.
- **Zone never automatically feeds back into `character_attack`'s mechanics.** Auto-setting `withinFiveFeet: true` whenever zone is "melee" would turn a purely descriptive/positional label into a silent mechanical effect -- the opposite of the "no invented coordinates" spirit this idea is grounded in. See Scope Boundaries.
- **`encounter_set_zone` works for both persisted and ad-hoc combatants, unlike `addCondition`/`removeCondition`.** Those two restrict to ad-hoc combatants because a persisted character's conditions are *owned* by the real `Character` and must stay synced (`character_add_condition` + the sync helpers). Zone has no `Character`-side field at all -- it's purely an `Encounter`/`Combatant` concept -- so there's no second source of truth to drift from, and no restriction is needed. `Encounter.setZone()` mirrors `setHp`/`setConditions` structurally, not `addCondition`/`removeCondition`.
- **Zone persists turn-to-turn, never auto-resets.** Matches how hp and conditions already persist on `Combatant` until explicitly changed. Resetting zone every round would force constant re-declaration, defeating the point of tracking it.
- **`sizeCategory` uses two different SRD sources, both without new fetch/data work.** SRD monster JSON already carries a clean top-level `size` string (`srd/monsters/*.json`). A persisted character's size lives inside its species' `SIZE`-typed trait description (`srd2024/species/*.json`), extracted via a new `parseSizeCategory` helper mirroring the already-established `parseSpeedFeet` leading-token-regex pattern in `src/srd2024.ts` -- with one deviation from that pattern: two cached species (Human, Tiefling) have a *dual-choice* SIZE desc ("Medium... or Small..., chosen when you select this species") rather than a single fixed size, and nothing on `Character` records which one a player actually chose. `parseSizeCategory` must detect that shape and return undefined rather than guessing the leading token -- see U3.
- **Zone is a point-in-time claim, not a guarantee -- it can go stale.** Once declared, zone persists until re-declared (R3), with no clearing mechanism (see Scope Boundaries). A combatant that repositions mid-fight without a matching `encounter_set_zone` call leaves a stale value in place. This is an accepted tradeoff, not an oversight: it's the same staleness risk hp and conditions already carry between real narrative state and the DM remembering to call the matching tool, and it doesn't undermine the "affirmative declaration over silent inference" rationale above -- the system never asserts a zone the DM didn't declare, it just doesn't know when a declared one has expired.

## Scope Boundaries

### Deferred to Follow-Up Work

- Auto-deriving `withinFiveFeet` (or any other mechanic) from a combatant's declared zone -- considered and rejected, see KTD above; zone stays purely descriptive.
- Auto-suggesting or validating a zone value against SRD monster reach / weapon range -- would require either fragile prose parsing of monster attack text or per-equipped-weapon range math; out of scope here.
- The encounter artifact's own visual rendering of zone bands and size silhouettes -- a separate, later consumer, same split idea #2's version signal already established for its own artifact consumer.
- A way to clear a combatant's zone back to "undeclared" once set -- not clearly needed yet; the DM can re-declare when it changes.

## Implementation Units

### U1. Add `Zone` type and `Encounter.setZone()`

**Goal:** Give `Combatant` a settable `zone` field so a DM can declare a combatant's position relative to whoever's turn it is.

**Requirements:** R1, R3

**Dependencies:** none

**Files:**
- `src/encounter.ts`
- `src/encounter.test.ts`

**Approach:** Export `type Zone = "melee" | "near" | "far"`. Add `zone?: Zone` to the `Combatant` interface (undefined = undeclared). Add `setZone(combatantName: string, zone: Zone): Combatant`, mirroring `setConditions`'s exact shape (find-or-throw, direct assign, return target). No other mutating method touches `zone`.

**Patterns to follow:** `Encounter.setConditions` for the method shape; `Combatant.conditions?`'s optional-field precedent for defaulting to undefined.

**Test scenarios:**
- Happy path: `setZone` sets a combatant's zone and returns the updated combatant.
- Happy path: re-declaring overwrites the previous value.
- Edge case: a freshly constructed `Encounter`'s combatants all start with `zone: undefined`.
- Edge case: `nextTurn`/`applyDamage`/`heal`/etc. leave an already-set zone untouched.
- Error path: throws for an unknown combatant name.

**Verification:** `src/encounter.test.ts`'s new `zone` describe block passes; no existing assertions change.

### U2. `encounter_set_zone` MCP tool

**Goal:** Let the DM declare a combatant's zone through a new tool.

**Requirements:** R2, R4

**Dependencies:** U1

**Files:**
- `src/index.ts`
- `src/encounterZone.test.ts` (new)

**Approach:** Register `encounter_set_zone` with `combatantName: string`, `zone: z.enum(["melee", "near", "far"])`. Handler throws when there's no active encounter (mirrors every other `encounter_*` tool's guard), calls `currentEncounter.setZone(combatantName, zone)`, and returns `{ combatantName, zone: combatant.zone }` -- mirrors `encounter_add_condition`'s minimal response shape, deliberately excluding `version` to match the existing `encounter_*_condition` tools' scope boundary. The tool description states plainly that zone is descriptive only and does not change `withinFiveFeet` or any other mechanic.

**Patterns to follow:** `encounter_add_condition`'s registration shape (title/description/inputSchema/handler) and guard-then-call-then-respond structure -- but without its ad-hoc-only restriction (see KTD above).

**Test scenarios:**
- Happy path: declaring a zone for an ad-hoc combatant returns `{ combatantName, zone }`.
- Happy path: declaring a zone for a persisted-character combatant works identically.
- Error path: throws when there's no active encounter.
- Error path: throws for an unknown combatant name.
- Regression: response shape carries no `version` field.

**Verification:** `src/encounterZone.test.ts` passes; full suite green.

### U3. Combatant `sizeCategory` at `start_encounter`

**Goal:** Give every combatant an optional size category sourced from existing SRD data, for a size-aware visual cue.

**Requirements:** R5, R6

**Dependencies:** none logically, but sequence after U1 -- both touch `Combatant`'s interface block in `src/encounter.ts`.

**Files:**
- `src/srd2024.ts`
- `src/srd2024.test.ts`
- `src/encounter.ts`
- `src/index.ts`
- `src/encounterZone.test.ts`

**Approach:** Add `sizeCategory?: string` to `Combatant`. Add `parseSizeCategory(desc: string): string | undefined` to `src/srd2024.ts`, mirroring `parseSpeedFeet`'s leading-token regex, applied to a species' `SIZE`-typed trait (found the same way `findSpeciesHPTrait` finds its trait). Two cached species (Human, Tiefling) have a dual-choice desc ("Medium... or Small..., chosen when you select this species") rather than one fixed size, with no source of truth anywhere on `Character` for which one a given player picked -- detect that shape (a desc containing both a size word and "chosen when you select this species") and return `undefined` rather than the leading token. In `start_encounter`'s handler: for a persisted-character combatant with `character.race` set, wrap the `findSpecies2024(character.race)` lookup and trait parse in a try/catch, falling back to `sizeCategory: undefined` on any failure (unset `race`, an unmatched species name, a missing `SIZE` trait, or the dual-choice case above) -- `findSpecies2024` throws on no match, so this fallback is required, not incidental, to keep this a visual nicety rather than a hard requirement that can abort `start_encounter`. For an SRD-monster combatant, set `sizeCategory` directly from the monster JSON's existing top-level `size` field. A fully ad-hoc combatant gets no `sizeCategory`, matching `monsterName`'s existing undefined-for-ad-hoc precedent.

**Patterns to follow:** `parseSpeedFeet` / `findSpeciesHPTrait` (`src/srd2024.ts`) for the trait-find-and-parse shape; `start_encounter`'s existing narrow cast of `findMonster()`'s result (`src/index.ts`), extended to include `size`.

**Test scenarios:**
- Happy path: `parseSizeCategory` extracts "Small" from Halfling's SIZE trait, and parses every real cached single-size species without throwing (mirrors the existing "parses every real cached X" exhaustive pattern already used in `srd2024.test.ts`, e.g. `parseCoreTraitsTable`) -- asserting the actual returned value per species, not just that it doesn't throw.
- Edge case: `parseSizeCategory` returns `undefined`, not "Medium", for Human's and Tiefling's dual-choice SIZE desc.
- Error path: throws for a genuinely unparseable desc (no recognizable size word at all), consistent with this file's other parsers.
- Happy path: `start_encounter` sets `sizeCategory` on a monster-backed combatant directly from the SRD monster's `size` field.
- Happy path: `start_encounter` sets `sizeCategory` on a persisted-character combatant from their `race`'s SIZE trait.
- Edge case: a persisted character with no `race` set gets `sizeCategory: undefined`, not a thrown error.
- Edge case: a persisted Human or Tiefling character gets `sizeCategory: undefined` via `start_encounter`, not a silently wrong "Medium".
- Edge case: a persisted character whose `race` doesn't match any cached species (stale/renamed value) gets `sizeCategory: undefined` via the try/catch fallback, not a thrown error that aborts `start_encounter`.
- Edge case: a fully ad-hoc combatant gets `sizeCategory: undefined`.

**Verification:** `src/srd2024.test.ts`'s new scenarios pass; `start_encounter`'s three branches are covered in `src/encounterZone.test.ts`; full suite green.

## Sources & Research

- `src/character.ts:639-643` -- `withinFiveFeet`'s own doc comment ("nothing else here tracks range... the conservative default requires the caller to affirmatively state melee range rather than silently upgrading") is the direct precedent for the manual-declaration-over-automation KTDs above.
- `src/index.ts:689-694` -- `character_attack`'s `withinFiveFeet` Zod schema description, confirming it's a per-call, non-persisted flag with no other range signal in the codebase.
- `srd/monsters/goblin.json` -- confirmed monster `size` is a clean top-level string, but `reach` only appears inside free-text `actions[].desc` ("Melee Weapon Attack: +4 to hit, reach 5 ft."). No structured reach field exists anywhere in the cached monster data, confirming the fragility the ideation pass's rejected-idea-4 note already flagged.
- `srd2024/weapons/longbow.json`, `srd2024/weapons/longsword.json` -- confirmed weapon `range`/`long_range` are clean structured numeric fields in the 2024-format cache, unlike monster reach. Not used by this plan (zone stays DM-declared), but recorded since a future plan revisiting auto-derivation would start from a cleaner position on the weapon side than the monster side.
- `srd2024/species/halfling.json` -- confirmed a species' size lives in a `traits[]` entry with `type: "SIZE"` and a `desc` beginning with the category name ("Small (about 2-3 feet tall)") -- structured enough for a safe leading-word parse.
- `srd2024/species/human.json`, `srd2024/species/tiefling.json` -- doc review (feasibility, adversarial) found these two cached species' SIZE trait desc is a dual-choice string ("Medium (about 4-7 feet tall) or Small (about 2-4 feet tall), chosen when you select this species") rather than one fixed size, and `Character` has no field recording which one a player picked -- a naive leading-token parse would silently return "Medium" for a Small-chosen character of either species. Human is very likely the most commonly played species, making this a systematic risk, not an edge case. `parseSizeCategory` now detects and returns undefined for this shape instead (see U3).
- `src/srd2024.ts` `findResource` (backing `findSpecies2024`) -- confirmed it throws (`SRD 2024 species "${name}" not found`) rather than returning undefined on no match, so U3's "best-effort, not throwing" promise required an explicit try/catch at the `start_encounter` call site rather than relying on the lookup's own return behavior.
- `src/srd2024.ts:225-239` (`parseSpeedFeet`, `findSpeciesHPTrait`) -- the established pattern `parseSizeCategory` mirrors.
- `src/character.ts:404` (`race?: string`) and `src/characterBuilder.ts:640-641` (`findSpecies2024(character.race)`) -- confirmed a persisted character's species name is available with an already-established lookup path.
- `src/index.ts:1610-1651` (`start_encounter`'s combatant-mapping branches) -- confirmed the existing narrow-cast pattern for `findMonster()`'s result, which U3 extends to include `size`.
- `src/encounter.ts` (`Encounter.setConditions`) -- the direct structural template for `setZone`.
- `docs/ideation/2026-08-30-encounter-artifact-ideation.html#idea-3` -- this plan's origin idea, including its own rejected-idea-4 fragility warning that grounds the zone-is-DM-declared decision.
