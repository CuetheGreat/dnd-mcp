---
title: Resource auto-seeding, tempHP source/duration, and sight/hearing conditions
type: feat
date: 2026-08-25
---

# Resource auto-seeding, tempHP source/duration, and sight/hearing conditions

## Summary

Close three of the four `ROADMAP.md` "Character" gaps identified in this session's dry-run follow-up (spellcasting is deliberately excluded -- large enough to warrant its own plan, see Scope Boundaries): auto-seed class resource pools (Rage, Channel Divinity, Second Wind, Focus Points, Sorcery Points) from cached 2024 SRD class data at character creation and level-up; give `tempHP` an optional source label and expiry (rounds or rest-boundary); and mechanize Blinded/Deafened's "automatically fails any ability check that requires sight/hearing" text, which the prior mechanical-conditions plan deliberately left tracked-only.

---

## Problem Frame

Two prior plans (`docs/plans/2026-08-24-003-feat-character-resource-tracking-plan.md`, `docs/plans/2026-08-24-002-feat-mechanical-conditions-plan.md`) built the primitives this plan builds on -- `addResource`/`useResource`, `shortRest()`/`longRest()`, `tempHP`, and the `Condition`/`CONDITION_EFFECTS` machinery -- and each explicitly deferred exactly the gaps this plan closes:

- Resource-tracking plan, Scope Boundaries: *"Resource pools aren't auto-seeded from SRD class data at character creation or level-up -- a caller ... would need to call `addResource()` itself; this plan only adds the primitive."* and *"Per-effect temp-HP duration/expiry ... isn't modeled -- `tempHP` is a flat, source-agnostic number."*
- Mechanical-conditions plan, Scope Boundaries: *"'Requires sight' check classification for Blinded's auto-fail-on-sight-based-checks clause ... 'requires hearing' classification for Deafened ... stay tracked-only ... since `Character` has no model of check category."*

Today, a caller creating or leveling up a Barbarian has to remember to separately call `character_add_resource("Rage", ...)` with the right max for that level, or the character sheet silently has no Rage pool at all. A `tempHP` grant from a spell with "until you finish a long rest" wording is indistinguishable from a permanent-feeling grant -- nothing clears it. And a Blinded character rolling a Perception check to spot something gets no mechanical enforcement at all, despite the SRD text being an unconditional, easily-evaluated rule (unlike Charmed/Frightened, which need relationship/line-of-sight state `Character` genuinely can't track).

This session's research confirmed real data exists to close the first and third gaps precisely: `srd2024/classes/*.json`'s `CLASS_TABLE_DATA` features already give the exact per-level numeric progressions (`characterBuilder.ts`'s `classFeatureProgressionsAtLevel` already surfaces them, just not persisted), and the cached 2014 `srd/conditions/blinded.json`/`deafened.json` text is unconditional and fully mechanizable.

---

## Requirements

**Resource auto-seeding**

- R1. `characterBuilder.ts` resolves a class's spendable resource pool (name, max, recharge) at a given level from cached 2024 SRD class table data, for the six classes verified this session to have one: Barbarian (Rage), Cleric (Channel Divinity), Fighter (Second Wind), Monk (Focus Points), Paladin (Channel Divinity), Sorcerer (Sorcery Points).
- R2. `create_character_from_srd` seeds the class's resource onto the returned character at level 1 automatically -- no new caller input required. For a class whose resource isn't granted until a later level (Cleric/Monk/Sorcerer at level 2, Paladin at level 3 -- see R4a), this is a no-op at creation, exactly like a class with no resource at all.
- R3. `level_up_character` (`resolveLevelUp`) re-seeds the resource at the new level via the existing `addResource()`, so a resource's `max` grows correctly as the character levels (e.g. Barbarian Rage 2 -> 3 at level 3), and so the resource is granted for the first time on reaching its class's granting level (e.g. a Cleric's Channel Divinity first appears on the level-1-to-2 level-up, not before).
- R4. A class with no recognized spendable resource (Rogue, Wizard, Ranger, Druid, Bard, Warlock -- their resources are spell-slot-shaped and belong to the separate spellcasting plan) is a no-op at both creation and level-up, not an error.
- R4a. A class *with* a recognized resource that simply isn't granted yet at the queried level (Cleric/Monk/Sorcerer below level 2, Paladin below level 3 -- confirmed against the actual cached `data_for_class_table` rows, which have no entry before those levels) resolves the same way as R4's no-op, not an error. Only a `CLASS_RESOURCES` entry naming a column that doesn't exist in the class's data at *any* level is a genuine integrity-bug case.

**tempHP source & duration**

- R5. `addTempHP` optionally accepts a `source` label (display/provenance only, not mechanically read elsewhere) and an expiry: either a rounds-remaining count or a rest-boundary (`"shortRest"` | `"longRest"`).
- R6. Expiry is enforced: `tickConditions()` also decrements a pending rounds-based `tempHP` expiry and zeroes `tempHP` (and its source/expiry) once it reaches 0; `shortRest()`/`longRest()` zero `tempHP` (and its source/expiry) when its rest-boundary expiry matches or is exceeded by the rest taken.
- R7. `takeDamage`'s existing absorption behavior and `addTempHP`'s existing take-the-higher (non-stacking) behavior are unchanged when no source/expiry is supplied -- fully backward compatible with every existing caller and test.
- R8. `character_add_temp_hp` exposes `source`/expiry as optional inputs; `get_character`'s response surfaces the new fields automatically (already spreads `toJSON()`).

**Sight/hearing condition auto-fail**

- R9. `rollAbilityCheck` accepts optional `requiresSight`/`requiresHearing` flags. A Blinded character with `requiresSight: true` automatically fails the check; a Deafened character with `requiresHearing: true` automatically fails it -- both per each condition's unconditional SRD text.
- R10. `character_ability_check` exposes `requiresSight`/`requiresHearing` inputs (default `false`), with tool-description guidance on when to set them.
- R11. Charmed and Frightened remain tracked-only, entirely unchanged by this plan.

---

## Key Technical Decisions

- **Resource-column eligibility is a hardcoded, SRD-verified map, not inferred from the data shape.** `CLASS_TABLE_DATA` also has numeric columns for die sizes and unrelated counts (Bardic Die, Martial Arts, Weapon Mastery, Favored Enemy, Sneak Attack) that look structurally identical to a resource-pool column but aren't spendable pools. There's no structural signal in the cached data to tell them apart; this session verified each of the six candidate classes' feature prose directly (`srd2024/classes/*.json`) to confirm which column is a genuine limited-use resource. This mirrors `CONDITION_EFFECTS`'s existing pattern: a hardcoded table built from verified SRD text, not parsed at runtime.
- **Recharge cadence collapses to `"both"` or `"longRest"`, never a partial short-rest recovery.** Rage/Second Wind/Channel Divinity's real text is "regain **one** expended use on a Short Rest, all on a Long Rest" -- but `Resource`'s existing recharge model only supports full-restore-to-max, no partial-N-uses recovery. Extending `Resource` to model partial recovery is a real feature this plan doesn't build; these three seed as `"both"` (full restore on either rest), which is *more generous* than the real rule on a short rest. Focus Points' text ("Short **or** Long Rest ... regain all") maps cleanly to `"both"` with no simplification. Sorcery Points map to `"longRest"`, but this is *not* a clean, simplification-free mapping the way it first appeared: the cached data also has a level-5 "Sorcerous Restoration" feature ("When you finish a Short Rest, you can regain expended Sorcery Points, but no more than a number equal to half your Sorcerer level, round down") that this plan does not model, making the `"longRest"`-only mapping *less* generous than the real rule from level 5 onward -- the inverse direction from the other three simplifications. Both directions are called out in ROADMAP.md (see U8) rather than silently shipped.
- **Seeding logic lives in `characterBuilder.ts`, not `character.ts`.** Matches the existing architecture boundary (`character.ts` stays SRD-agnostic; `characterBuilder.ts` is the SRD-aware layer already computing `maxHP`/`ac`/`savingThrowProficiencies` from the same class data, per `CLAUDE.md`).
- **Level-up re-seeding calls the existing `addResource()` unchanged, not a new method.** `addResource` already handles "update an existing pool's `max`, clamp `current` down if it shrank" -- it does not bump `current` up when `max` grows. A level-up gained mid-adventure therefore doesn't retroactively grant a "free" extra use; the character has to reach a rest to benefit from the new cap. This is `addResource`'s existing, already-tested behavior -- reused as-is rather than special-cased for the seeding call site.
- **Subclass-granted resources are out of scope.** `classFeatureProgressionsAtLevel` already merges subclass `CLASS_TABLE_DATA` when a subclass is passed, but every currently-cached subclass (per `ROADMAP.md`'s "only one subclass per base class" note) grants no additional numeric resource column distinct from its base class's. Nothing to seed today; the resolver still accepts a `subclassName` parameter so this extends for free once a resource-granting subclass is cached.
- **`tempHP` expiry reuses `tickConditions()` rather than a new `tickTempHP()` method.** Callers already invoke `tickConditions()` once per round (per its existing docstring); a second, separately-invoked tick method for `tempHP` is an easy call site to forget and silently desyncs the two mechanics. `tickConditions()`'s contract is widened from "ticks `conditions`" to "ticks per-round timed state," matching how `longRest()` already bundles unrelated fields (hp, hit dice, resources, Exhaustion) into one call rather than requiring several. Considered and rejected: a parallel `tickTempHP()` -- rejected because it adds a second per-round call site with no enforcement that both get called together.
- **Sight/hearing auto-fail reuses `rollAbilityCheck`'s existing `autoFail` local, generalized beyond saving throws.** The existing saving-throw auto-fail (Paralyzed/Petrified/Stunned/Unconscious's Str/Dex auto-fail) already rolls the d20 for narration/transparency and then forces `success = false` afterward, rather than short-circuiting before rolling. The same shape now also applies for an ability check (not just a saving throw) when `requiresSight`/`requiresHearing` matches an active Blinded/Deafened condition -- this requires restructuring the existing `if (isSavingThrow) { ... }` block that currently computes `autoFail` only for the saving-throw branch, so both branches can set it.
- **No `isSavingThrow` interaction for sight/hearing.** Blinded/Deafened's auto-fail text is specifically about *ability checks*; nothing in either condition's SRD text touches saving throws, so `requiresSight`/`requiresHearing` are ignored when `isSavingThrow: true` (a save is never "an ability check that requires sight").

---

## High-Level Technical Design

Both new auto-fail paths (saving-throw Str/Dex auto-fail from the prior conditions plan, and this plan's sight/hearing ability-check auto-fail) now share one `autoFail` computation inside `rollAbilityCheck`, gated on `isSavingThrow` rather than living in two separate branches.

```mermaid
flowchart TB
  A[rollAbilityCheck called] --> B{isIncapacitated<br/>and not a saving throw?}
  B -- yes --> C[Throw]
  B -- no --> D{isSavingThrow?}
  D -- yes --> E["autoFail = Paralyzed/Petrified/<br/>Stunned/Unconscious AND ability is str/dex"]
  D -- no --> F["autoFail = (requiresSight AND Blinded)<br/>OR (requiresHearing AND Deafened)"]
  E --> G[rollCheck as today]
  F --> G
  G --> H{autoFail?}
  H -- yes --> I[Force success = false]
  H -- no --> J[Use rolled result]
  I --> K[Return CheckResult]
  J --> K
```

`tempHP` expiry: two independent trigger paths converge on the same clear-tempHP behavior.

```mermaid
flowchart LR
  A["addTempHP(amount, { source?, expiresIn?: rounds | rest })"] --> B[tempHP set to max of current/new,<br/>source + expiry stored]
  B --> C{expiry type}
  C -- rounds --> D["tickConditions() decrements it each round"]
  C -- rest --> E["shortRest()/longRest() checks it<br/>against the rest boundary taken"]
  D --> F{reached 0?}
  E --> G{boundary matches/exceeded?}
  F -- yes --> H[tempHP, source, expiry all cleared]
  G -- yes --> H
```

---

## Implementation Units

### U1. Class resource-seed table + resolver

**Goal:** Resolve a class's spendable resource pool (name, max, recharge) at a given level from cached SRD data.

**Requirements:** R1, R4

**Dependencies:** none

**Files:**
- `src/characterBuilder.ts`
- `src/characterBuilder.test.ts`

**Technical design (directional):**

```
CLASS_RESOURCES: Record<string, { resourceName: string; tableColumn: string; recharge: Resource["recharge"] }>
  Barbarian -> { resourceName: "Rage", tableColumn: "Rages", recharge: "both" }
  Cleric    -> { resourceName: "Channel Divinity", tableColumn: "Channel Divinity", recharge: "both" }
  Fighter   -> { resourceName: "Second Wind", tableColumn: "Second Wind", recharge: "both" }
  Monk      -> { resourceName: "Focus Points", tableColumn: "Focus Points", recharge: "both" }
  Paladin   -> { resourceName: "Channel Divinity", tableColumn: "Channel Divinity", recharge: "both" }
  Sorcerer  -> { resourceName: "Sorcery Points", tableColumn: "Sorcery Points", recharge: "longRest" }

seedClassResource(className, level, subclassName?): { name, max, recharge } | undefined
```

**Approach:** `seedClassResource` looks up `className` in `CLASS_RESOURCES`; if absent, returns `undefined` (R4). If present, calls the existing `classFeatureProgressionsAtLevel(className, level, subclassName)` and looks up the `tableColumn` entry in the returned record. `classTableValuesAtLevel` (the function backing `classFeatureProgressionsAtLevel`) already omits a feature entirely when no row qualifies at or below the queried level -- so a class whose resource isn't granted yet (R4a: Cleric/Monk/Sorcerer below level 2, Paladin below level 3) naturally produces a missing entry here, indistinguishable in shape from R4's no-resource case. `seedClassResource` treats a missing entry as `undefined` in both cases -- there is no throw path in the normal flow. (A `CLASS_RESOURCES` entry whose `tableColumn` name doesn't match any feature in the class's cached data at all is a real authoring mistake, but it fails the moment U1's own tests run against live JSON, not at runtime -- no separate runtime guard is needed for it.)

**Patterns to follow:** `classFeatureProgressionsAtLevel`'s existing lookup shape; `CONDITION_EFFECTS`'s existing hardcoded-and-verified table style as the precedent for `CLASS_RESOURCES`.

**Test scenarios:**
- `seedClassResource("Barbarian", 1)` returns `{ name: "Rage", max: 2, recharge: "both" }`.
- `seedClassResource("Barbarian", 3)` returns `max: 3`; `seedClassResource("Barbarian", 12)` returns `max: 5` -- confirms the level lookup, not just level-1.
- `seedClassResource("Fighter", 1)` returns `{ name: "Second Wind", max: 2, recharge: "both" }` (checked directly against the cached JSON -- 2024 Fighters start with two uses, not one).
- `seedClassResource("Cleric", 1)`, `seedClassResource("Monk", 1)`, and `seedClassResource("Sorcerer", 1)` all return `undefined` (R4a: none of these three grant their resource until level 2).
- `seedClassResource("Cleric", 2)` returns `{ name: "Channel Divinity", max: 2, recharge: "both" }`; `seedClassResource("Sorcerer", 2)` returns `{ name: "Sorcery Points", max: 2, recharge: "longRest" }`; `seedClassResource("Monk", 2)` returns `{ name: "Focus Points", max: 2, recharge: "both" }` -- confirms all three become defined exactly at their granting level.
- `seedClassResource("Paladin", 1)` and `seedClassResource("Paladin", 2)` both return `undefined`; `seedClassResource("Paladin", 3)` returns `{ name: "Channel Divinity", max: 2, recharge: "both" }` (Paladin's Channel Divinity grants one level later than Cleric's, despite sharing a column name).
- `seedClassResource("Rogue", 1)` and `seedClassResource("Wizard", 1)` both return `undefined` (R4 no-op classes, for a different reason than R4a's not-yet-granted case -- both currently produce the same `undefined` result).
- `seedClassResource` called with an unrecognized class name behaves the same as any other unrecognized-class call elsewhere in this file (throws, matching `findClass2024`'s existing not-found behavior) -- not a new error shape.

**Verification:** a new `seedClassResource` `describe` block in `characterBuilder.test.ts`, with each of the six classes' level-1 and one higher-level value checked against the actual cached JSON (not hand-copied numbers) to catch drift if `srd2024/classes/*.json` is ever resynced.

---

### U2. Wire resource seeding into character creation

**Goal:** `create_character_from_srd` seeds the class's resource automatically.

**Requirements:** R2

**Dependencies:** U1

**Files:**
- `src/characterBuilder.ts`
- `src/characterBuilder.test.ts`

**Approach:** In `buildCharacterFromSRD`, after `classData`/`options.class` are resolved, call `seedClassResource(options.class, 1)` and set the returned `CharacterOptions.resources` to `[result]` when defined, `[]` otherwise (matching `CharacterOptions.resources`'s existing default).

**Patterns to follow:** how `buildCharacterFromSRD` already threads `classData` into `maxHP`/`ac`/`savingThrowProficiencies` -- one more derived field computed the same way, no new parameters on `BuildCharacterOptions`.

**Test scenarios:**
- Building a level-1 Barbarian via `buildCharacterFromSRD` produces `resources: [{ name: "Rage", current: 2, max: 2, recharge: "both" }]`.
- Building a level-1 Rogue produces `resources: []` (R4: no recognized resource).
- Building a level-1 Cleric (or Monk, or Sorcerer) also produces `resources: []` (R4a: resource not yet granted at level 1) -- same observable result as the Rogue case, but confirms the not-yet-granted path is exercised at the creation call site, not just in `seedClassResource`'s own unit tests.
- The resulting `CharacterOptions` still round-trips correctly through `new Character(built)` (existing `create_character_from_srd` handler behavior, regression check).

**Verification:** extends the existing `buildCharacterFromSRD` test coverage in `characterBuilder.test.ts` with a resource-bearing and a non-resource-bearing class case.

---

### U3. Wire resource re-seeding into level-up

**Goal:** `level_up_character` updates the class's resource `max` at the new level.

**Requirements:** R3

**Dependencies:** U1

**Files:**
- `src/characterBuilder.ts`
- `src/characterBuilder.test.ts`

**Approach:** In `resolveLevelUp`, after `summary.newLevel` is known and `classData` is resolved, call `seedClassResource(character.characterClass, summary.newLevel, character.subclass)`; if defined, call `character.addResource(result.name, result.max, result.recharge)` (existing method, existing update-in-place semantics -- see Key Technical Decisions). No-op if `seedClassResource` returns `undefined`.

**Patterns to follow:** the existing `newLevelFeatures`/`classFeatureProgressions` computation immediately below in the same function -- one more post-level-up side effect computed from the same `classData`/`summary.newLevel` already in scope.

**Test scenarios:**
- Leveling a level-2 Barbarian (Rage max 2) to level 3 updates `resources` to `max: 3`, leaving `current` at whatever it was (not bumped to 3) if it was below 2 beforehand.
- Leveling a Barbarian from level 8 to 9 (Rage max unchanged at 4 per the cached table) leaves the resource entry byte-for-byte unchanged.
- Leveling a level-1 Cleric (`resources: []`, per U2) to level 2 grants Channel Divinity for the first time -- `resources` gains `{ name: "Channel Divinity", current: 2, max: 2, recharge: "both" }` where none existed before, confirming `addResource`'s existing "create if absent" branch handles a first grant correctly, not just a `max` update to an existing pool.
- Leveling a level-2 Paladin (still `resources: []`, since Paladin's Channel Divinity doesn't grant until level 3) to level 3 similarly grants it for the first time only at that level, not one level early.
- Leveling a Rogue (no seeded resource at any level) leaves `resources: []` after level-up, no error.
- Leveling a character with no `characterClass` set (freeform character, `resolveLevelUp`'s early-return branch) is unaffected -- regression check that this branch never calls `seedClassResource`.

**Verification:** extends `resolveLevelUp`'s existing test coverage in `characterBuilder.test.ts`.

---

### U4. tempHP source & expiry data model

**Goal:** `addTempHP` accepts and stores an optional source label and expiry.

**Requirements:** R5, R7

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Technical design (directional):**

```
tempHPSource?: string
tempHPExpiry?: { type: "rounds"; roundsRemaining: number } | { type: "rest"; recharge: "shortRest" | "longRest" }

addTempHP(amount, options?: { source?: string; expiresIn?: { rounds: number } | { rest: "shortRest" | "longRest" } }): number
```

**Approach:** Add `tempHPSource?: string` and `tempHPExpiry?: TempHPExpiry` fields to `Character` (and `CharacterOptions`/`toJSON()`, both optional/undefined by default). `addTempHP` keeps its existing take-the-higher comparison unchanged; when the new grant's amount is the one that wins (i.e. it's `>= ` the pre-existing `tempHP`), it also replaces `tempHPSource`/`tempHPExpiry` with the new grant's values (undefined if not supplied) -- a lower, losing grant's source/expiry metadata is discarded along with its amount, consistent with `tempHP` itself not stacking.

**Patterns to follow:** `Condition`'s existing `{ name, level?, roundsRemaining? }` shape as the precedent for a small optional-metadata object; `Resource`'s existing `recharge` enum reused verbatim for the rest-boundary expiry case rather than inventing new string literals.

**Test scenarios:**
- `addTempHP(10, { source: "Shield of Faith" })` sets `tempHP: 10`, `tempHPSource: "Shield of Faith"`.
- `addTempHP(5)` with no options leaves `tempHPSource`/`tempHPExpiry` `undefined` -- existing callers unaffected (R7).
- `addTempHP(3, { source: "Bardic thing" })` when `tempHP` is already 10 (higher, no source) leaves `tempHP: 10` and does NOT overwrite the existing (absent) source -- the losing grant's metadata never applies.
- `addTempHP(15, { expiresIn: { rounds: 3 } })` when current `tempHP` is 10 raises `tempHP` to 15 and sets the rounds expiry (winning grant's metadata replaces the old).
- `takeDamage`'s existing absorption tests all still pass unmodified (R7 regression).
- `toJSON`/`fromJSON` round-trips `tempHPSource`/`tempHPExpiry` including `undefined` (omitted key on a plain grant).

**Verification:** extends `character.test.ts`'s existing `addTempHP`/`takeDamage` `describe` block.

---

### U5. tempHP expiry enforcement

**Goal:** Timed and rest-boundary `tempHP` grants actually expire.

**Requirements:** R6

**Dependencies:** U4

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** `tickConditions()` gains one additional step: if `tempHPExpiry?.type === "rounds"`, decrement `roundsRemaining`; if it reaches 0, clear `tempHP` to 0 and both metadata fields. `shortRest()` and `longRest()` each gain one additional step: if `tempHPExpiry?.type === "rest"` and the expiry's `recharge` is `"shortRest"` (for `shortRest()`) or `"shortRest"`/`"longRest"` (for `longRest()`, which subsumes a short rest boundary -- `tempHPExpiry.recharge` only ever holds `"shortRest"` or `"longRest"` per U4's type, unlike `Resource.recharge`, which also has `"both"`), clear `tempHP` and both metadata fields the same way. A `tempHP` grant with no `tempHPExpiry` is untouched by all three methods (matches existing behavior exactly).

**Patterns to follow:** `tickConditions()`'s existing decrement-and-filter shape for `roundsRemaining`; `longRest()`'s existing pattern of touching multiple unrelated fields in one bundled method.

**Test scenarios:**
- A `tempHP` grant with `expiresIn: { rounds: 1 }` is cleared (tempHP -> 0, source/expiry -> undefined) after one `tickConditions()` call.
- A grant with `expiresIn: { rounds: 3 }` survives two ticks with `roundsRemaining` at 1, then clears on the third.
- A grant with no expiry survives any number of ticks (regression, matches existing `tempHP` behavior under repeated `tickConditions()` calls).
- A grant with `expiresIn: { rest: "shortRest" }` is cleared by `shortRest()`.
- A grant with `expiresIn: { rest: "shortRest" }` is also cleared by `longRest()` (a long rest subsumes a short rest's boundary).
- A grant with `expiresIn: { rest: "longRest" }` survives `shortRest()` unchanged, then clears on `longRest()`.
- Clearing `tempHP` via expiry does not touch `hp` (only `tempHP` and its metadata) -- distinguishes this from `takeDamage`'s hp-reduction path.
- A character with `tempHP` already at 0 and no expiry set is unaffected by `tickConditions()`/rest calls (no-op, not an error).

**Verification:** extends `character.test.ts`'s `tickConditions`/`shortRest`/`longRest` `describe` blocks with the tempHP-expiry cases above.

---

### U6. requiresSight/requiresHearing auto-fail

**Goal:** Blinded/Deafened automatically fail a marked ability check.

**Requirements:** R9, R11

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** `rollAbilityCheck` gains `requiresSight?: boolean` and `requiresHearing?: boolean` options (default `false`, matching every other boolean option on this method). The existing `autoFail` computation (currently only set inside the `isSavingThrow` branch for Paralyzed/Petrified/Stunned/Unconscious) is restructured so a non-saving-throw call can also set `autoFail = true` when `requiresSight && hasCondition("Blinded")` or `requiresHearing && hasCondition("Deafened")`. The roll still executes via `rollCheck` as today (narration/transparency, matching the existing save-auto-fail pattern); `success` is forced to `false` afterward when `autoFail` is set, regardless of mode.

**Patterns to follow:** the existing `autoFailStrDexSaves` roll-then-override shape in `rollAbilityCheck`; `isIncapacitated()`'s existing plain-boolean-condition-check style for the new `hasCondition("Blinded")`/`hasCondition("Deafened")` checks (no new entry needed in `CONDITION_EFFECTS`, since this is check-mode-gated rather than an always-on effect).

**Test scenarios:**
- A Blinded character's `rollAbilityCheck(..., { requiresSight: true })` reports `success: false` regardless of the rolled total, including a natural 20.
- The same Blinded character's `rollAbilityCheck(..., { requiresSight: false })` (or omitted) is unaffected by Blinded for auto-fail purposes (still normal roll -- Blinded's existing attack-disadvantage effect is untouched, this only concerns the new check-mode auto-fail).
- A Deafened character's `rollAbilityCheck(..., { requiresHearing: true })` auto-fails; `requiresHearing: false` does not.
- A Blinded character's `rollAbilityCheck(..., { requiresHearing: true })` (mismatched flag/condition) is NOT auto-failed -- confirms the two flags map to their own condition only.
- `requiresSight`/`requiresHearing` are ignored when `isSavingThrow: true`, even against a Blinded/Deafened character (per Key Technical Decisions -- neither condition's SRD text touches saves).
- A character with neither condition and either flag set behaves exactly as before (regression, normal roll).
- Combining `requiresSight: true` on a Blinded character with `advantage: true` still reports `success: false` -- auto-fail overrides regardless of roll modifiers, matching the existing saving-throw auto-fail's override behavior.

**Verification:** extends `character.test.ts`'s existing "condition effects" `describe` block under `rollAbilityCheck`.

---

### U7. MCP tool layer updates

**Goal:** Expose U1-U6's new capabilities through the MCP tool surface.

**Requirements:** R8, R10

**Dependencies:** U1, U2, U3, U4, U5, U6

**Files:**
- `src/index.ts`

**Approach:**
- `character_add_temp_hp`: add optional `source` (string) and `expiresIn` (an object input mirroring U4's shape: `{ rounds: number }` or `{ rest: "shortRest" | "longRest" }`) inputs, passed through to `addTempHP`'s options.
- `character_ability_check`: add optional `requiresSight`/`requiresHearing` boolean inputs (default `false`), passed through to `rollAbilityCheck`; tool description gains a line on when to set them (a Perception check to see something sets `requiresSight`; a check to hear something sets `requiresHearing`).
- `create_character_from_srd`/`level_up_character` handlers need no input changes -- U2/U3 make seeding automatic inside `buildCharacterFromSRD`/`resolveLevelUp`, which these handlers already call.

**Test expectation:** none -- these tool handlers are thin pass-throughs already covered by unit coverage on the underlying methods, matching this codebase's existing convention for `index.ts` wiring (see U6/U7 of the two prior character plans).

**Verification:** a `npm run dev` smoke check (or careful code inspection) confirming each updated tool's `inputSchema`/handler correctly forwards its new fields, and that `create_character_from_srd`/`level_up_character`'s responses include the seeded `resources` with no schema change needed.

---

### U8. ROADMAP.md follow-up entries

**Goal:** Record this plan's deferred scope as concrete follow-up gaps.

**Requirements:** none (documentation only)

**Dependencies:** U7

**Files:**
- `ROADMAP.md`

**Approach:** Update the existing "Resource pools ... aren't auto-seeded" line to reflect that six classes now are, with the Rage/Second Wind/Channel Divinity partial-short-rest-recovery simplification and the Sorcery Points Sorcerous Restoration (level-5 partial short-rest recovery, not modeled) simplification both noted as remaining gaps. Update the existing "`tempHP` is a flat, source-agnostic number" line to reflect that source/expiry now exist, with per-effect (as opposed to caller-specified) duration still not auto-derived from spell/feature text as the remaining gap. Add a line under "Blinded/Deafened/Charmed/Frightened's context-dependent condition effects" noting Blinded/Deafened's sight/hearing classification is now mechanized, Charmed/Frightened remain unchanged. Keep it selective, matching this codebase's standing convention: only genuine follow-up gaps, not a restatement of every simplification already documented inline in `character.ts`/`characterBuilder.ts`.

**Test expectation:** none -- documentation-only change.

**Verification:** `ROADMAP.md` reads cleanly and doesn't duplicate an existing entry.

---

## Scope Boundaries

**In scope:** everything in Requirements above -- resource auto-seeding for the six verified classes at creation and level-up, `tempHP` source/expiry with `tickConditions()`/rest-boundary enforcement, and Blinded/Deafened's sight/hearing ability-check auto-fail.

**Deferred to Follow-Up Work:**
- Partial short-rest recovery for Rage/Second Wind/Channel Divinity (regain 1 use, not all) -- `Resource`'s recharge model would need a new shape to support this; this plan simplifies to full recovery on either rest boundary.
- Spell-slot-shaped resources (Bard/Cleric/Druid/Paladin/Sorcerer/Warlock/Wizard spell slots) -- explicitly reserved for the separate spellcasting plan.
- Per-effect `tempHP` duration derived automatically from a spell/feature's own text (e.g. auto-detecting "until you finish a long rest" from `lookup_spell` prose) -- this plan only adds the primitive; the caller still supplies the expiry explicitly, consistent with this codebase's standing convention of caller-supplied mechanical data over free-form SRD-text parsing.
- Charmed's charmer-identity restriction and Frightened's line-of-sight-gated disadvantage remain tracked-only, unchanged -- confirmed out of scope per this session's scoping discussion (Character has no relationship/scene-state model to evaluate either).
- Subclass-granted resource columns distinct from their base class -- none exist in the currently-cached SRD subclasses, so `seedClassResource`'s `subclassName` parameter is plumbed through but has nothing to resolve yet.

**Out of scope (untouched by this plan):** multiclassing, spellcasting/concentration, passive scores/expertise, action economy tracking -- separate `ROADMAP.md` items or explicitly descoped in the prior two character plans.

---

## Risks & Dependencies

- U6's restructuring of `rollAbilityCheck`'s `autoFail` computation touches the same code path the prior conditions plan's saving-throw auto-fail already relies on -- regression risk is mitigated by keeping the existing saving-throw test scenarios unchanged and adding the new ability-check-mode scenarios alongside them (U6 test scenarios explicitly include a saving-throw-mode regression case).
- U1's `CLASS_RESOURCES` table is verified against `srd2024/classes/*.json` as cached today; if that cache is ever resynced from Open5e (see `ROADMAP.md`'s existing "resync/versioning strategy" gap), a column name or value could drift silently. U1's test scenarios deliberately assert against the live cached JSON rather than hand-copied constants, so a resync that breaks this assumption fails loudly in tests rather than silently.
- U5 widens `tickConditions()`'s conceptual scope beyond "conditions" to "per-round timed character state" (see Key Technical Decisions) -- a future duration-bearing mechanic (e.g. a buff/debuff trait with its own rounds) would naturally extend the same method rather than needing a new one, which is the intended shape, but worth flagging since the method's name no longer fully describes what it does.
- `tickConditions()` (and, after U5, its tempHP-expiry responsibility) is only invoked via the explicit `character_tick_conditions` tool call -- it is not wired into `next_turn` (a pre-existing gap from the prior conditions plan, per that plan's own Scope Boundaries). If the calling AI DM doesn't call it every round for every combatant with a timed effect, a rounds-based `tempHP` expiry (like a rounds-based condition duration today) silently never fires -- no error, just quietly-stale state. This plan doesn't change that reliability story, only extends a second mechanic to depend on it; wiring `tickConditions()` into `next_turn` remains a `ROADMAP.md`-tracked follow-up, not new scope here.
- `requiresSight`/`requiresHearing` (U6) depend entirely on the calling AI DM correctly judging which ability checks represent sight- or hearing-based actions -- `character_ability_check` has no skill/check-category field to anchor the flags against, only a raw ability and DC. This matches the existing trust model for every other boolean on this tool (`proficient`, `advantage`, `requiresAction` are all caller-judgment calls with no independent verification), so it's consistent with the codebase's standing convention rather than a new gap this plan introduces, but a caller who forgets to set the flag gets a silent normal roll rather than a visible reminder that Blinded/Deafened might apply.

---

## System-Wide Impact

Two existing MCP tool schemas gain new optional inputs (`character_add_temp_hp`, `character_ability_check`) -- both additive, no existing required input changes. `create_character_from_srd` and `level_up_character`'s responses gain a populated `resources` array for six classes with no schema change (both already return `character.toJSON()` verbatim). `get_character`'s response gains `tempHPSource`/`tempHPExpiry` automatically. Existing saved characters remain loadable -- all new fields are optional and default to `undefined`/unchanged behavior when absent from older saved data.

---

## Sources & Research

Internal only -- no external web research ran this session (strong local precedent from two directly-analogous prior plans, plus real cached SRD data verified directly rather than from memory):
- `srd2024/classes/barbarian.json`, `cleric.json`, `fighter.json`, `monk.json`, `paladin.json`, `sorcerer.json` -- `CLASS_TABLE_DATA` values and feature prose (recharge cadence) verified directly for U1/Key Technical Decisions.
- `srd/conditions/blinded.json`, `deafened.json`, `charmed.json`, `frightened.json` -- verified directly to confirm Blinded/Deafened's auto-fail text is unconditional (mechanizable) while Charmed/Frightened's is relationship/LOS-gated (out of scope), per this session's scoping discussion.
