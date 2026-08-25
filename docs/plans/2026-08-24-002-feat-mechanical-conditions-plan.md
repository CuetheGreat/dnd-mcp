---
title: Mechanically enforced conditions on Character
type: feat
date: 2026-08-24
---

# Mechanically enforced conditions on Character

## Summary

Replace `Character.conditions`'s inert `string[]` with structured `Condition` objects, and make `rollAbilityCheck`/`attack`/the hp/death paths automatically apply each active condition's SRD-documented effects -- advantage/disadvantage, auto-failed Strength/Dexterity saves, auto-crit, and a leveled, cumulative Exhaustion -- instead of just tracking condition names for display.

---

## Problem Frame

`Character.conditions` currently exists only so an `addCondition`/`removeCondition` call can be tracked and displayed; nothing else in `character.ts` reads it. `character_add_condition`'s own tool description says so explicitly: "Tracked for reference only -- not mechanically enforced by other tools." That means a Poisoned character rolls attacks with no disadvantage, a Paralyzed character's Strength save can still succeed, and Exhaustion is indistinguishable from any other single-name condition even though it's a stacking 1-6 level in the 2024 rules. Separately, `isUnconscious()`/`isDead()` are computed from `hp`/`deathSaveFailures` but never reflected back into the `conditions` list, so the two "is this character down" representations can silently disagree.

This plan closes both gaps: conditions carry enough structure (level, duration) to model the SRD rules, and the roll/damage/hp methods read that structure automatically rather than leaving enforcement to the caller.

---

## Requirements

**Condition data model & persistence**

- R1. `Character.conditions` is an array of `Condition` objects (`name`, optional exhaustion `level`, optional `roundsRemaining` duration), round-tripping through `toJSON`/`fromJSON`.
- R2. Loading a character whose saved data still has `conditions` as plain strings does not throw; each string normalizes to a nameless-effect condition.
- R3. Re-adding `"Exhaustion"` increases its existing level (capped at 6) rather than duplicating or overwriting it; removing it can reduce the level by a given amount, dropping the condition entirely once the level falls below 1.

**Automatic enforcement -- ability checks & saving throws**

- R4. `rollAbilityCheck` ability-check calls apply each active condition's documented ability-check advantage/disadvantage, merged with caller-supplied advantage/disadvantage.
- R5. `rollAbilityCheck` saving-throw calls (`isSavingThrow: true`) apply each active condition's documented saving-throw-specific effect (auto-fail Strength/Dexterity for the incapacitating conditions, Restrained's Dexterity-save disadvantage) instead of the ability-check effects.
- R6. A character with an incapacitating condition (Incapacitated, Paralyzed, Stunned, Unconscious, Petrified) throws when `rollAbilityCheck` is called as an ability check or when `attack()` is called, but not for a saving-throw call or for `rollDeathSave`.

**Automatic enforcement -- attacks**

- R7. `attack()` applies the attacking character's own condition-derived advantage/disadvantage (e.g. Invisible grants advantage; Poisoned/Restrained/Prone/Blinded grant disadvantage) the same way `rollAbilityCheck` does for ability checks.
- R8. `attack()` accepts the target's active conditions and a within-5-feet flag, and applies the resulting advantage/disadvantage plus an auto-critical-hit override for Paralyzed/Unconscious targets within 5 feet.

**Exhaustion**

- R9. Exhaustion is tracked as a level (1-6), and each level applies a cumulative -2 penalty to the character's d20 Tests (ability checks, attacks, saves) via `rollAbilityCheck`/`attack`, per the 2024 rules.
- R10. `isDead()` is also true once Exhaustion reaches level 6, independent of the existing hp/death-save death path.

**hp/condition sync**

- R11. `takeDamage` adds an `"Unconscious"` condition once hp reaches 0 (unless the character is already dead); `heal` removes it once hp rises above 0.

**Duration**

- R12. A condition can carry an optional rounds-remaining count; `tickConditions()` decrements every timed condition by 1 and removes any that reach 0, leaving Exhaustion's level untouched.

**MCP tool surface**

- R13. `character_add_condition`/`character_remove_condition` expose the new level/duration inputs; `character_ability_check` exposes `isSavingThrow`; `character_attack` exposes `targetConditions`/`withinFiveFeet`; a new `character_tick_conditions` tool wraps `tickConditions()`.

---

## Key Technical Decisions

- **Rich `Condition` objects, not parallel fields:** `{ name: string; level?: number; roundsRemaining?: number }` covers Exhaustion's level and any condition's duration in one structure, rather than bolting on separate `exhaustionLevel`/`durations` fields that could drift out of sync with `conditions`.
- **Legacy-string coercion in `fromJSON`, no migration script:** existing `data/characters/*.json` files predate this change and still have `conditions` as plain strings. `data/` is gitignored runtime state (per `CLAUDE.md`), so a one-time migration script isn't warranted -- `fromJSON` just normalizes a string entry to `{ name: <string> }` on load, and the next `save()` upgrades it to the new shape. A bare `"Exhaustion"` string is the one exception: it normalizes to `{ name: "Exhaustion", level: 1 }` rather than a level-less entry, since Exhaustion's stacking arithmetic (R3) requires a numeric `level` to add to.
- **`isSavingThrow` disambiguates `rollAbilityCheck`'s dual role:** the method already serves both ability checks and saving throws per its existing docstring, but several conditions (Restrained, the incapacitating conditions) treat the two differently -- Restrained gives disadvantage only on Dexterity *saves*, and Paralyzed/Petrified/Stunned/Unconscious auto-fail Strength/Dexterity *saves* while still blocking ability checks outright. Without a discriminator, a saving-throw call couldn't be told apart from an ability-check call.
- **Condition-derived advantage/disadvantage merges into `dice.ts`'s existing cancellation:** `rollD20` already treats simultaneous `advantage`/`disadvantage` as canceling to a normal roll. Condition effects fold into that same boolean OR against the caller-supplied flags rather than introducing separate stacking/priority logic in `character.ts`.
- **Auto-fail saves roll first, then override -- mirrors `immune`'s existing pattern:** `attack()` already rolls damage dice and then zeroes the total for an immune target rather than skipping the roll. Saving-throw auto-fail follows the same shape: the d20 still rolls (for transparency/narration), and `success` is forced to `false` afterward for the affected ability/condition combination.
- **`attack()`'s target-side effects are a new `targetConditions`/`withinFiveFeet` input, not a `Character` reference:** `attack()` has never needed to know about another `Character` instance. Passing the target's condition snapshot (plus a range flag) keeps the method free of a cross-character dependency while still letting the caller supply Blinded/Restrained/Prone/Paralyzed/Unconscious-driven advantage and the Paralyzed/Unconscious auto-crit-within-5-feet rule (per `srd/conditions/paralyzed.json` and `unconscious.json`; Petrified and Stunned grant attacker advantage only -- their cached SRD text has no crit clause).
- **`withinFiveFeet` defaults to `false`:** `character_attack` has no other signal distinguishing a melee attack from a ranged one, so the more conservative default -- requiring the caller to affirmatively state melee range -- avoids silently upgrading every ranged attack against a Paralyzed/Unconscious/Prone target into an unrequested auto-crit or advantage.
- **Exhaustion follows the 2024 PHB's cumulative model, not the cached 2014 SRD table:** `srd/conditions/exhaustion.json` is 2014-flavored (a distinct effect per level: disadvantage on checks, speed halved, disadvantage on attacks/saves, hp max halved, speed 0, death at 6). This codebase's character-creation layer already targets 2024 SRD content (species/class/background/feats), so Exhaustion here implements the simpler 2024 rule instead, for the two mechanics this plan covers: a cumulative -2 penalty to d20 Tests per level (R9) and death at level 6 (R10). The 2024 rule's per-level speed reduction is deliberately not implemented (Scope Boundaries already defers all numeric speed changes). The 2024 rule text itself is applied from memory rather than a fetched/cached source -- no `srd2024/` category covers conditions -- see Risks & Dependencies.
- **Agency-removing conditions throw for actions, not saves:** Incapacitated/Paralyzed/Stunned/Unconscious/Petrified block `rollAbilityCheck` (ability-check mode) and `attack()` outright, since 5e says such a creature can't take actions. Saving throws are exempted -- a paralyzed creature still has to save against effects, it just auto-fails Strength/Dexterity ones (R5/R6).
- **Some SRD conditions stay tracked-only, by design:** Charmed (needs a specific "who is the charmer" relationship), Deafened (needs a "does this check require hearing" classification), and Frightened (its only effects -- disadvantage on ability checks and attacks -- are conditioned on the fear source being within line of sight, which `Character` can't evaluate) get no automatic roll-time effect. Blinded is a partial case: its attack-roll effects (self-disadvantage on attacks, attacker advantage when targeted) are unconditional per the SRD and are enforced automatically in U3/U4; only its "auto-fail ability checks that require sight" clause needs the missing check-category classification and stays tracked-only. Conditions without an automatic effect are still trackable via `addCondition`/`removeCondition` -- these are intentional simplifications, not oversights (see Scope Boundaries).
- **Duration ticks via an explicit `tickConditions()` method, not auto-wired into `next_turn`:** `Character` stays storage/turn-agnostic, mirroring `encounter.ts`'s existing separation (it doesn't import `characterStore` either). `Combatant` in `encounter.ts` has no `conditions` field today, so wiring automatic per-round ticking into `next_turn` is a separate, larger change (see Scope Boundaries).

---

## High-Level Technical Design

The same condition-resolution pipeline drives both `rollAbilityCheck` and `attack()`; `attack()` adds a target-side branch on top.

```mermaid
flowchart TB
  A[rollAbilityCheck / attack called] --> B{Character isIncapacitated?}
  B -- "yes (not a saving throw)" --> C[Throw: character cannot act]
  B -- no --> D[Look up active conditions in the effects table]
  D --> E["Derive condition-side advantage/disadvantage<br/>+ Exhaustion's -2 x level modifier"]
  E --> F{attack only:<br/>targetConditions supplied?}
  F -- yes --> G["Derive target-side advantage/disadvantage<br/>+ auto-crit eligibility"]
  F -- no --> H["Merge condition flags with<br/>caller-supplied advantage/disadvantage"]
  G --> H
  H --> I["dice.ts rollCheck/rollD20<br/>(resolves adv+disadv cancellation)"]
  I --> J{"isSavingThrow and<br/>autoFailStrDexSaves and<br/>ability is str/dex?"}
  J -- yes --> K[Force success = false]
  J -- no --> L[Use the rolled result as-is]
  K --> M{"attack only:<br/>hit and autoCrit and withinFiveFeet?"}
  L --> M
  M -- yes --> N[Treat as a critical hit for the damage roll]
  M -- no --> O[Return the result]
  N --> O
```

---

## Implementation Units

### U1. Condition data model & core add/remove/query API

**Goal:** Replace `conditions: string[]` with `Condition[]`; rewrite `addCondition`/`removeCondition` with Exhaustion stacking; add query helpers; update `toJSON`/`fromJSON`.

**Requirements:** R1, R2, R3

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:**
- `Condition` interface: `{ name: string; level?: number; roundsRemaining?: number }`.
- `addCondition(name, options?: { level?: number; roundsRemaining?: number })`: for `"Exhaustion"`, increases the existing level by `options.level ?? 1` (capped at 6) if already present, else sets it to `options.level ?? 1`. For any other name: pushes `{ name, roundsRemaining: options?.roundsRemaining }` if absent; if already present, refreshes `roundsRemaining` when passed, otherwise no-ops (same dedupe-by-name behavior as today).
- `removeCondition(name, options?: { levels?: number })`: for `"Exhaustion"` with `options.levels` set, decrements the level by that amount and drops the condition once it falls below 1; otherwise removes the condition entirely (matches today's default).
- New helpers: `hasCondition(name)`, `exhaustionLevel()` (0 if absent), `isIncapacitated()` (true if any of Incapacitated/Paralyzed/Stunned/Unconscious/Petrified is present).
- `fromJSON` normalizes each raw `conditions` entry through a small helper accepting either a string or a `Condition`-shaped object, so pre-existing saved characters load without crashing.

**Patterns to follow:** the existing dedupe-by-name shape of `addCondition`/`removeCondition`; `abilityModifier`'s plain-function-plus-method pairing style.

**Test scenarios:**
- `addCondition("Poisoned")` adds `{ name: "Poisoned" }`; `hasCondition("Poisoned")` is true; `removeCondition("Poisoned")` removes it.
- `addCondition("Exhaustion", { level: 2 })` on a fresh character sets level 2; a second `addCondition("Exhaustion", { level: 1 })` increases it to 3.
- `addCondition("Exhaustion", { level: 5 })` then `{ level: 4 }` caps the result at 6, not 9.
- `removeCondition("Exhaustion", { levels: 2 })` on a level-3 Exhaustion reduces it to level 1; a further `removeCondition("Exhaustion", { levels: 1 })` removes it entirely.
- `addCondition("Poisoned", { roundsRemaining: 3 })` followed by `addCondition("Poisoned")` (no duration passed) leaves the existing `roundsRemaining` untouched.
- Edge case: `removeCondition` on an absent condition name is a no-op.
- `isIncapacitated()` is true for Paralyzed/Stunned/Unconscious/Petrified/Incapacitated, false for Poisoned/Prone.
- `toJSON`/`fromJSON` round-trips `Condition` objects including `level` and `roundsRemaining`.
- `fromJSON` accepts a legacy `conditions: ["Prone", "Poisoned"]` array and normalizes each entry to `{ name }`.
- `fromJSON` accepts a legacy `conditions: ["Exhaustion"]` array and normalizes it to `{ name: "Exhaustion", level: 1 }` (not a level-less entry); a subsequent `addCondition("Exhaustion", { level: 2 })` correctly increases it to 3, not `NaN`.

**Verification:** `character.test.ts`'s condition `describe` block covers the above; the existing `addCondition`/`removeCondition` tests are updated for the new shape.

---

### U2. hp/death reconciliation

**Goal:** Sync `isUnconscious()`/`isDead()` into the tracked conditions list; extend `isDead()` with the Exhaustion-6 death path.

**Requirements:** R10, R11

**Dependencies:** U1

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** `takeDamage`, after clamping hp to 0, calls `addCondition("Unconscious")` when the result is 0 and the character isn't already dead. `heal`, after raising hp, calls `removeCondition("Unconscious")` whenever the result is above 0. `rollDeathSave`'s nat-20 revival branch also calls `removeCondition("Unconscious")` alongside its existing counter reset (it doesn't go through `heal()`). `isDead()` becomes `(hp <= 0 && deathSaveFailures >= 3) || exhaustionLevel() >= 6`.

**Test scenarios:**
- `takeDamage` bringing hp to exactly 0 adds `"Unconscious"`.
- `takeDamage` bringing hp below 0 (clamped to 0) also adds `"Unconscious"`.
- `takeDamage` leaving hp above 0 does not add `"Unconscious"`.
- `heal` from 0 hp back above 0 removes `"Unconscious"` (in addition to clearing death-save counters, which `heal` already does).
- `heal` that keeps hp at 0 (amount 0) leaves `"Unconscious"` present.
- `isDead()` is true once `exhaustionLevel()` reaches 6, even at full hp.
- `isDead()` stays false at exhaustion level 5.
- A nat-20 `rollDeathSave` revival removes `"Unconscious"` from the conditions list, matching the hp-1/counters-reset behavior it already has.

**Verification:** `character.test.ts`'s `takeDamage`/`heal`/`isDead`/`rollDeathSave` `describe` blocks cover the sync.

---

### U3. Condition rules table + self-side ability-check/save modifiers

**Goal:** Encode each SRD condition's self-side effects; extend `rollAbilityCheck` with `isSavingThrow` and condition-derived modifiers.

**Requirements:** R4, R5, R6 (check/save half; `attack()` half is U4)

**Dependencies:** U1

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Technical design (directional):**

```
CONDITION_EFFECTS: Record<name, {
  disadvantageOnAbilityChecks?: boolean   // Poisoned
  disadvantageOnAttacks?: boolean         // Poisoned, Restrained, Prone, Blinded
  advantageOnAttacks?: boolean            // Invisible
  disadvantageOnDexSaves?: boolean        // Restrained
  autoFailStrDexSaves?: boolean           // Paralyzed, Petrified, Stunned, Unconscious
  incapacitated?: boolean                 // Incapacitated, Paralyzed, Stunned, Unconscious, Petrified
}>
```

Frightened is deliberately absent from this table -- its only SRD effects (disadvantage on ability checks and attacks) are conditioned on the fear source being within line of sight, which `Character` can't evaluate, so it stays tracked-only (see Key Technical Decisions).

`rollAbilityCheck(ability, dc, { proficient?, advantage?, disadvantage?, isSavingThrow? })` throws if `isIncapacitated() && !isSavingThrow`. It reads the active conditions' check-side or save-side fields (depending on `isSavingThrow`), subtracts `2 * exhaustionLevel()` from the modifier, ORs the condition-derived advantage/disadvantage into the caller-supplied flags, and calls `rollCheck` as today. If `isSavingThrow` and an `autoFailStrDexSaves` condition is active and `ability` is `str`/`dex`, the returned `success` is forced to `false` after the roll.

**Patterns to follow:** `attack()`'s existing `immune` handling (roll first, then override the outcome) as the template for the save auto-fail override.

**Test scenarios:**
- A Poisoned character's `rollAbilityCheck` (ability check) rolls with disadvantage even when the caller passes `advantage: true` (condition and caller conflict; dice.ts's own cancellation applies).
- A Poisoned character's saving throw (`isSavingThrow: true`) is unaffected -- Poisoned doesn't touch saves.
- A Restrained character's Dexterity saving throw rolls with disadvantage; the same character's Constitution saving throw does not.
- A Paralyzed character's Strength and Dexterity saving throws report `success: false` regardless of the rolled total, including a natural 20.
- A Paralyzed character's Wisdom saving throw is unaffected.
- Calling `rollAbilityCheck` as an ability check on a Paralyzed/Stunned/Unconscious/Petrified/Incapacitated character throws.
- Calling `rollAbilityCheck` as a saving throw on the same character does not throw.
- A character with Exhaustion level 3 has a -6 modifier applied to an ability check's total versus an otherwise-identical unexhausted character.
- A character with no active conditions behaves exactly as before (regression coverage for the existing `rollAbilityCheck` tests).

**Verification:** a new "condition effects" `describe` block under `rollAbilityCheck`, plus the existing proficiency-bonus tests confirming unaffected default behavior.

---

### U4. Self-side + target-side attack() modifiers, auto-crit

**Goal:** Apply the attacker's own condition effects to `attack()` the same way U3 does for `rollAbilityCheck`; add target-side advantage/disadvantage and auto-crit.

**Requirements:** R6 (attack half), R7, R8, R9 (attack-roll half -- U3 covers the check/save half)

**Dependencies:** U1, U3

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Technical design (directional):** `attack()` gains `targetConditions?: Condition[]` and `withinFiveFeet?: boolean` (default `false` -- `character_attack` has no other signal distinguishing melee from ranged, so the conservative default requires the caller to affirmatively state melee range rather than silently upgrading every unspecified-range attack). A target-facing effects table maps condition names to `{ attackerAdvantage?; attackerDisadvantage?; autoCritWithinFiveFeet? }`: Blinded/Restrained/Paralyzed/Petrified/Stunned/Unconscious grant `attackerAdvantage`; Invisible grants `attackerDisadvantage`; Prone grants `attackerAdvantage` when `withinFiveFeet` and `attackerDisadvantage` otherwise; only Paralyzed/Unconscious additionally set `autoCritWithinFiveFeet` (Petrified/Stunned grant advantage only -- `srd/conditions/petrified.json` and `stunned.json` have no crit clause, unlike `paralyzed.json`/`unconscious.json`). When a hit lands, the damage roll's critical flag becomes `check.roll.isCriticalHit || (autoCritWithinFiveFeet && withinFiveFeet)`.

**Approach:** `attack()` throws first if the attacker `isIncapacitated()`, matching `rollAbilityCheck`. Self-side advantage/disadvantage (including Invisible's own-attack advantage, per `CONDITION_EFFECTS.advantageOnAttacks`) merges the same way as U3. Target-side advantage/disadvantage folds into the same caller-vs-condition OR before calling `rollCheck`. The modifier also subtracts `2 * exhaustionLevel()` before rolling, matching U3's treatment for ability checks (R9).

**Patterns to follow:** U3's merge-then-delegate-to-`rollCheck` shape; the existing `vulnerable`/`resistant`/`immune` options-bag pattern on `attack()`.

**Test scenarios:**
- Attacking a Paralyzed target with `withinFiveFeet: true`: a hit is always upgraded to a critical hit (damage dice doubled), even on a non-natural-20 total.
- Attacking a Paralyzed target with `withinFiveFeet: false`: advantage still applies, but no auto-crit upgrade.
- Omitting `withinFiveFeet` against a Paralyzed target defaults to no auto-crit (advantage only) -- locks in the conservative default.
- Attacking a Petrified or Stunned target with `withinFiveFeet: true` gets advantage but no auto-crit upgrade, unlike Paralyzed/Unconscious.
- Attacking a Prone target with `withinFiveFeet: true` grants the attacker advantage; the same target with `withinFiveFeet: false` gives the attacker disadvantage.
- Attacking an Invisible target gives the attacker disadvantage.
- An Invisible attacker's own attack rolls with advantage.
- A Poisoned attacker's own attack rolls with disadvantage, matching U3's check behavior.
- An attacker with Exhaustion level 2 has a -4 modifier applied to their attack roll's total, matching U3's ability-check exhaustion penalty.
- An incapacitated attacker (e.g. Stunned) throws when `attack()` is called.
- Auto-crit has no effect on a miss: if the attack doesn't hit, no damage is rolled regardless of the target's conditions.
- A character with no conditions and no `targetConditions` behaves exactly as before (regression coverage for the existing `attack` tests, including crit-doubles-dice-not-modifier and immune-zeroes-damage).

**Verification:** a new "condition effects" `describe` block under `attack`, plus a regression pass on the existing `attack` tests.

---

### U5. rollDeathSave regression coverage

**Goal:** Confirm `rollDeathSave` is unaffected by U3's incapacitation-throw and correctly interacts with U2's `Unconscious` sync.

**Requirements:** R6 (exemption), R10 (interaction)

**Dependencies:** U2, U3

**Files:**
- `src/character.ts` (only if a coupling bug turns up)
- `src/character.test.ts`

**Approach:** `rollDeathSave` calls `dice.ts`'s `rollCheck` directly, not `rollAbilityCheck`, so it should already be exempt from the new incapacitation-throw. This unit is primarily a regression-test pass that locks that invariant in explicitly, since a future change could easily route it through the new shared logic by mistake.

**Test scenarios:**
- A Paralyzed, Stunned, or Unconscious character can still call `rollDeathSave` without throwing.
- `rollDeathSave`'s four outcome branches (success, failure, nat-1 double-failure, nat-20 revival) all still update state correctly alongside the new `Unconscious` sync: a nat-1 doesn't touch the `Unconscious` condition; a nat-20 removes it (per U2) and resets hp to 1.
- A character who reaches 3 death-save failures is both `isDead()` and still shows `"Unconscious"` in conditions (no separate "Dead" condition is introduced).

**Test expectation:** primarily regression/interaction coverage rather than new behavior -- a failing case here surfaces an unintended coupling between U2/U3 and `rollDeathSave`, not an expected production change.

**Verification:** the existing `rollDeathSave` `describe` block gains the above cases; all pass without production changes, or a small fix lands if a case reveals a real coupling bug.

---

### U6. Duration tracking -- roundsRemaining + tickConditions()

**Goal:** Let any non-Exhaustion condition carry a rounds-remaining count, and expose a method to advance it by one round.

**Requirements:** R12

**Dependencies:** U1

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** `tickConditions()` decrements every condition with `roundsRemaining !== undefined` by 1, removing any that reach 0. Conditions with `roundsRemaining === undefined` (including Exhaustion, which uses `level` instead) are left untouched.

**Test scenarios:**
- A condition added with `roundsRemaining: 1` is removed after one `tickConditions()` call.
- A condition added with `roundsRemaining: 3` is still present with `roundsRemaining: 2` after one tick.
- A condition with no `roundsRemaining` (indefinite) survives any number of ticks.
- Exhaustion's level is untouched by `tickConditions()`, even after many ticks.
- Multiple simultaneous timed conditions tick and expire independently.

**Verification:** a new `tickConditions` `describe` block in `character.test.ts`.

---

### U7. MCP tool layer updates

**Goal:** Expose the new `Character` capabilities through the MCP tool surface.

**Requirements:** R13

**Dependencies:** U1, U2, U3, U4, U6

**Files:**
- `src/index.ts`

**Approach:**
- `character_add_condition`: add optional `level` (Exhaustion) and `roundsRemaining` inputs, passed through to `addCondition`'s options.
- `character_remove_condition`: add optional `levels` input (Exhaustion), passed through to `removeCondition`'s options.
- `character_ability_check`: add optional `isSavingThrow` input (default `false`), passed through to `rollAbilityCheck`; update the tool description to instruct callers to set `isSavingThrow: true` for saving throws -- especially against an incapacitated character, where the default (ability-check) mode throws instead of resolving the save.
- `character_attack`: add optional `targetConditions` (condition names, resolved via the existing `findCondition` lookup the same way `character_add_condition` already does) and `withinFiveFeet` (default `false`) inputs.
- New `character_tick_conditions` tool: loads a character, calls `tickConditions()`, saves, and returns the updated conditions list.
- Drop the now-inaccurate "Tracked for reference only -- not mechanically enforced" line from `character_add_condition`'s description.

**Test expectation:** none -- these tool handlers are thin pass-throughs already covered by `character.test.ts`'s unit coverage on the underlying methods; per this codebase's architecture, MCP wiring in `index.ts` isn't exercised by a dedicated test suite.

**Verification:** a `npm run dev` smoke check (or careful code inspection) confirming each updated tool's `inputSchema`/handler correctly forwards the new fields to the underlying `Character` method.

---

### U8. ROADMAP.md follow-up entries

**Goal:** Record this plan's deferred scope as concrete follow-up gaps.

**Requirements:** none (documentation only)

**Dependencies:** U7

**Files:**
- `ROADMAP.md`

**Approach:** Add entries under the existing "Character"/"Encounters" sections for the items named in Scope Boundaries below -- encounter/`Combatant`-level condition tracking, the missing check-category/spatial-context modeling for Blinded/Deafened/Charmed/Frightened, and fetching/verifying 2024 SRD conditions data (extending `scripts/fetchSrd.ts`'s categories, which currently cache neither ruleset's conditions for 2024) to cross-check Exhaustion's redesigned 2024 rule against a real source instead of memory. Keep it selective: only the genuine follow-up gaps, not a restatement of every simplification already documented inline in `character.ts`.

**Test expectation:** none -- documentation-only change.

**Verification:** `ROADMAP.md` reads cleanly and doesn't duplicate an existing entry.

---

## Scope Boundaries

**In scope:** everything in Requirements above -- the `Condition` data model, self- and target-side advantage/disadvantage/auto-crit, saving-throw auto-fail, Exhaustion's leveled penalty and level-6 death, the hp/condition sync, duration ticking, and the corresponding MCP tool inputs.

**Deferred to Follow-Up Work:**
- Encounter/`Combatant`-level condition tracking, so an attacker's `targetConditions` could be auto-resolved from an active encounter instead of supplied by the caller each time -- `Combatant` in `encounter.ts` has no `conditions` field today.
- Wiring `tickConditions()` into `next_turn` automatically, once `Combatant` tracks conditions.
- "Requires sight" check classification for Blinded's auto-fail-on-sight-based-checks clause (its unconditional attack-roll effects are enforced automatically, see Key Technical Decisions), "requires hearing" classification for Deafened, Charmed's charmer-identity restriction, and Frightened's line-of-sight-gated disadvantage -- these stay tracked-only (no self-roll auto-adjustment) since `Character` has no model of check category or spatial/social relationships to evaluate them.
- Incapacitated's SRD text ("can't take actions or reactions") is narrower than this plan's blanket throw on any `rollAbilityCheck` ability-check call for an incapacitated character -- a non-action check (e.g. a reactive Perception check) would be legal under the rules but throws here. Refining `rollAbilityCheck` to distinguish action-triggered checks from passive/reactive ones is deferred; the current behavior is a deliberately conservative approximation.
- Numeric speed reduction from Grappled/Restrained/Exhaustion -- `speed` is already a descriptive-only field per the existing `character.ts` docstring, and this plan doesn't change that.

**Out of scope (untouched by this plan):** Character-level resistance/vulnerability/immunity tracking, temporary hp, spellcasting/concentration -- separate `ROADMAP.md` items.

---

## Risks & Dependencies

- The condition-effects table is built directly from `srd/conditions/*.json`, which is 2014 SRD data (there's no 2024 conditions category cached under `srd2024/`, and `scripts/fetchSrd.ts`'s category list doesn't fetch one either). Everything except Exhaustion uses that 2014 wording as-is; the core mechanical text (advantage/disadvantage roles, auto-fail saves, auto-crit) is materially unchanged between editions. Exhaustion is the exception that matters: its redesigned 2024 rule (Key Technical Decisions) is applied from memory, not a fetched or cached source, so an errata detail or recalled-wrong number would ship silently -- U8 adds a follow-up to fetch and cross-check it.
- This is a breaking shape change to `Character.conditions` (`string[]` -> `Condition[]`). Existing assertions in `character.test.ts` that treat `conditions` as strings need updating alongside the data model change, not just extending.

---

## System-Wide Impact

Four existing MCP tool schemas gain new optional inputs (`character_add_condition`, `character_remove_condition`, `character_ability_check`, `character_attack`) and one new tool is added (`character_tick_conditions`) -- all additive, no existing required inputs change. Saved characters under `data/characters/*.json` remain loadable via `fromJSON`'s legacy-string coercion (R2) and are silently upgraded to the new `Condition[]` shape on their next `save()`.
