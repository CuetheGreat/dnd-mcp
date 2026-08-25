---
title: Resource tracking on Character
type: feat
date: 2026-08-24
---

# Resource tracking on Character

## Summary

Add four resource mechanics to `Character`: temporary hit points, a hit-dice pool with `shortRest()`/`longRest()` methods, a generic named resource-pool concept covering class features like Rage/Ki/Sorcery Points/Superiority Dice/Channel Divinity/Second Wind/Action Surge, and Heroic Inspiration.

---

## Problem Frame

`Character` currently tracks `hp`/`maxHP` and, as of the conditions work, `conditions` -- but nothing else that a 5e character actually spends and recovers over the course of play. `levelUp()` grants max HP once and never again; there's no pool of hit dice to spend on a short rest, no way to represent temporary hit points (Shield of Faith, Heroism, and half the level-1 feat list grant them), no way to track a Barbarian's Rage uses or a Monk's Ki points, and no Heroic Inspiration flag. A DM-facing tool that can't track any of this has to ask the AI to remember these numbers itself instead of reading them off the sheet -- exactly the gap `get_character` just closed for condition-derived status.

This plan closes the resource-tracking gap without touching spellcasting (a separate, larger gap already in `ROADMAP.md`) or multiclassing (explicitly out of scope for this project).

---

## Requirements

**Temporary hit points**

- R1. `Character` carries an optional `tempHP` field (default 0), persisted through `toJSON`/`fromJSON`.
- R2. `addTempHP(amount)` sets `tempHP` to the higher of its current value and `amount` -- temporary hit points don't stack additively.
- R3. `takeDamage` absorbs damage from `tempHP` first; only the remainder reduces `hp`. `heal()` does not restore or otherwise touch `tempHP`.

**Hit dice & rests**

- R4. `Character` carries `hitDiceRemaining` (defaults to the current level), incremented by 1 on each `levelUp()` call.
- R5. `spendHitDice(count, hitDieSize)` rolls (or averages) `count` dice plus the Constitution modifier per die (floored at 0 per die), heals the total via `heal()`, and decrements `hitDiceRemaining` by `count`; throws if `count` is less than 1 or exceeds `hitDiceRemaining`.
- R6. `shortRest()` restores every resource whose recharge is `"shortRest"` or `"both"` to its max; it does not spend hit dice or restore hp itself -- a player still chooses whether and how many hit dice to spend, via a separate `spendHitDice()` call.
- R7. `longRest()` restores hp to `maxHP` (via `heal()`, which also clears death saves and removes Unconscious), restores hit dice equal to half the character's total hit dice rounded down (minimum 1), restores every `"longRest"`/`"both"` resource to max, and reduces Exhaustion by 1 level.

**Generic resource pools**

- R8. `Character` carries a `resources` array of named `{ current, max, recharge }` entries; `addResource(name, max, recharge)` adds a new pool or updates an existing one's `max`/`recharge`.
- R9. `useResource(name, amount)` decrements a pool's `current` value and returns `true` on success; returns `false` without mutating state if `amount` is less than 1, the pool doesn't exist, or the pool doesn't have enough remaining, rather than throwing.

**Heroic Inspiration**

- R10. `Character` carries a `hasInspiration` boolean; `grantInspiration()` sets it `true`; `useInspiration()` clears it and returns `true` if it was set, `false` otherwise. Per the 2024 rules, Heroic Inspiration is spent as a reroll of an already-rolled die (not as advantage granted before rolling), and can apply to any die roll, not just d20 checks/attacks/saves -- `Character` does not model "reroll" as its own mechanic; the caller spends it via `useInspiration()` and then simply invokes the same roll method a second time, discarding the first result and keeping the second.

**Encounter integration**

- R11. `encounter_apply_damage` accounts for a persisted combatant's `tempHP` when applying damage during an active encounter, so the in-combat `Combatant.hp` used by `next_turn`'s skip-at-0 logic and `isCombatOver()`'s conscious count matches the tempHP-absorbed real hp on the underlying `Character`, instead of the two silently diverging.

**MCP tool surface**

- R12. New tools expose `addTempHP`, `spendHitDice`, `shortRest`, `longRest`, `addResource`, `useResource`, `grantInspiration`, and `useInspiration`; `get_character`'s existing response (already returning `toJSON()`'s fields) surfaces the new state automatically with no additional wiring.

---

## Key Technical Decisions

- **Resource pools are a flat generic array, not per-class fields:** `{ name, current, max, recharge }` covers Rage, Ki, Sorcery Points, Superiority Dice, Channel Divinity, Second Wind, and Action Surge with one mechanism, matching `levelUp()`'s existing SRD-agnostic pattern (hit die size is caller-resolved, not hardcoded) rather than encoding class-specific fields onto `Character`.
- **`useResource` returns a boolean rather than throwing:** running out of a class resource (no Rage uses left) is normal gameplay state the AI needs to branch on, not a rule violation. This mirrors the codebase's existing split -- `addCondition`/`removeCondition` no-op silently on redundant calls, while `attack()`/`rollAbilityCheck` throw on true rule violations (acting while incapacitated). Insufficient resource uses is closer to the former.
- **Inspiration is caller-driven, not auto-applied:** unlike conditions (environmental effects imposed on a character), spending inspiration is a player's deliberate choice of which roll to boost. Auto-applying it the way condition-derived advantage is applied in `rollAbilityCheck`/`attack` would take that choice away from the player/AI mid-roll.
- **Inspiration models the 2024 reroll mechanic, not the 2014 advantage mechanic:** verified this session (Gaming Nexus, Arcane Eye -- see Sources & Research) -- the 2024 PHB changed Heroic Inspiration from "roll with advantage" (2014, decided before rolling) to "reroll the die and keep the new result" (2024, decided after seeing the first roll), and widened it from d20-only to any die roll. `useInspiration()` stays a simple boolean spend-gate; it does not return or imply an `advantage: true` flag, since advantage is the wrong mechanic. The caller re-invokes the same roll method a second time to realize the reroll.
- **`encounter_apply_damage` becomes the resolution point for `tempHP` during combat, not `Encounter.applyDamage()` itself:** `Encounter` stays storage/Character-agnostic (per `CLAUDE.md`'s existing architecture note -- it doesn't import `characterStore` and has no concept of `tempHP`). For a persisted combatant, the handler now calls `character.takeDamage(amount)` first (tempHP-aware) and writes the resulting real `hp` into the `Combatant` record via a new `Encounter.setHp()`, instead of letting `Encounter.applyDamage()`'s independent raw-subtraction arithmetic stand as the combat-visible hp. An ad-hoc (non-persisted) combatant has no `tempHP` concept, so it keeps using `Encounter.applyDamage()` unchanged.
- **`shortRest()`/`longRest()` are full `Character` methods, not left to `index.ts` orchestration:** matches `tickConditions()`'s existing pattern of bundling a multi-field state transition into one method the MCP layer just calls and saves. A long rest touches hp, hit dice, resources, and Exhaustion together as one logical operation.
- **`longRest()` reuses `heal(maxHP)` and `removeCondition("Exhaustion", { levels: 1 })`** rather than reimplementing hp-restore/Exhaustion-reduction logic -- those methods already correctly handle death-save clearing, `Unconscious` removal, and Exhaustion's floor-below-1 removal. Reuse avoids duplicating or drifting from that logic.
- **Hit dice restored on a long rest = half of total, rounded down, minimum 1** -- confirmed for both the 2014 and 2024 rules via this session's research (Roll20 Compendium, D&D Beyond forums; see Sources & Research), not applied from memory alone.
- **Each die's Constitution-modifier contribution in `spendHitDice()` is floored at 0 individually before summing** -- prevents a low-Constitution character's hit-die roll from reducing hp when spending a hit die. This specific per-die floor isn't spelled out verbatim in the SRD text; it's a judgment call matching the common table-practice convention, called out here rather than asserted as settled rules text.
- **No automatic temp-HP expiry on rest:** 5e's temporary-hit-points rule has no generic "expires on a rest" clause -- specific sources sometimes state their own duration (e.g., a spell's "until you finish a long rest"), which `Character` doesn't model, consistent with how condition-specific nuances like Frightened's line-of-sight are already left unmodeled.

---

## High-Level Technical Design

`shortRest()` and `longRest()` both drive the `resources` array through the same recharge-trigger field; `longRest()` additionally sequences through hp, hit dice, and Exhaustion.

```mermaid
flowchart TB
  A[longRest called] --> B["heal(maxHP) -- restores hp,<br/>clears death saves, removes Unconscious"]
  B --> C["hitDiceRemaining += max(1, floor(totalHitDice / 2)),<br/>capped at totalHitDice"]
  C --> D["resources: recharge is longRest or both<br/>-> current = max"]
  D --> E["removeCondition('Exhaustion', { levels: 1 })"]

  F[shortRest called] --> G["resources: recharge is shortRest or both<br/>-> current = max"]
```

---

## Implementation Units

### U1. Temporary hit points

**Goal:** Add `tempHP` and its damage-absorption behavior.

**Requirements:** R1, R2, R3

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** Add `tempHP?: number` to `CharacterOptions` (default 0 in the constructor) and to `toJSON()`. `addTempHP(amount)` sets `this.tempHP = Math.max(this.tempHP, amount)`. `takeDamage(amount)` first computes `absorbed = Math.min(this.tempHP, amount)`, subtracts it from `tempHP`, then applies only the remainder to `hp` via the existing clamp-at-0 logic (the existing 0-hp/`Unconscious` sync is unaffected -- it still triggers off the resulting `hp`, not the raw damage amount).

**Patterns to follow:** `heal()`'s existing clamp-and-return shape; `CharacterOptions`'s existing default-via-`??` pattern for optional numeric fields.

**Test scenarios:**
- `addTempHP(5)` on a fresh character (tempHP 0) sets `tempHP` to 5.
- `addTempHP(3)` when `tempHP` is already 5 leaves it at 5 (take-higher, not additive).
- `addTempHP(10)` when `tempHP` is 5 raises it to 10.
- `takeDamage` fully absorbed by `tempHP`: `tempHP=10`, `takeDamage(6)` -> `tempHP=4`, `hp` unchanged.
- `takeDamage` partially absorbed: `tempHP=5`, `takeDamage(8)` -> `tempHP=0`, `hp` reduced by 3.
- `takeDamage` with `tempHP=0` behaves exactly as before (regression against the existing `takeDamage`/`Unconscious`-sync tests).
- `heal()` does not change `tempHP` (healing while `tempHP > 0` leaves it untouched).
- `toJSON`/`fromJSON` round-trips `tempHP`.
- Edge case: `takeDamage(0)` with `tempHP > 0` leaves both `hp` and `tempHP` unchanged.

**Verification:** a new `addTempHP`/`takeDamage`-absorption `describe` block in `character.test.ts`; existing `takeDamage`/`heal` tests still pass unmodified.

---

### U2. Hit dice pool + spendHitDice()

**Goal:** Track a spendable hit-dice pool and let it heal hp on demand.

**Requirements:** R4, R5

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** Add `hitDiceRemaining?: number` to `CharacterOptions` (constructor default: `params.hitDiceRemaining ?? (params.level ?? 1)`) and to `toJSON()`. `levelUp()` gains one line incrementing `this.hitDiceRemaining` by 1 alongside its existing level/HP/proficiency updates. `spendHitDice(count, hitDieSize, options?: { roll?: boolean })` throws if `count` is less than 1 or exceeds `hitDiceRemaining`; otherwise rolls (or averages, matching `levelUp`'s existing `roll: false` convention) `count` independent dice, adds the Constitution modifier to each and floors each at 0, sums the total, calls `this.heal(total)`, decrements `hitDiceRemaining` by `count`, and returns `{ rolls, hpGained }`.

**Patterns to follow:** `levelUp()`'s existing `roll ? rollDie(hitDieSize) : Math.floor(hitDieSize / 2) + 1` averaging convention and its "throws once already at the level cap" error-throwing shape.

**Test scenarios:**
- Constructor defaults `hitDiceRemaining` to `level` (or 1 if `level` is unset).
- `levelUp()` increments `hitDiceRemaining` by 1 alongside the level increase.
- `spendHitDice(1, 10)` rolls 1d10 + Con modifier (floored at 0), heals that amount, decrements `hitDiceRemaining` by 1.
- `spendHitDice(2, 8)` rolls 2 separate dice, each + Con modifier floored at 0, sums, heals the total, decrements by 2.
- `spendHitDice` throws when `count` exceeds `hitDiceRemaining`.
- `spendHitDice` throws when `count` is 0 or negative (rather than decrementing `hitDiceRemaining` by a negative number, which would silently grow the pool past its level-derived total).
- `spendHitDice` with `roll: false` uses the fixed per-die average, still + Con modifier floored at 0.
- `spendHitDice` respects `heal()`'s `maxHP` clamp (spending near-full-hp doesn't overheal past `maxHP`).
- A character with a very negative Con modifier never has a die's contribution go below 0 (hp never decreases from spending a hit die).

**Verification:** a new `spendHitDice` `describe` block; a `hitDiceRemaining` assertion added to the existing `levelUp` tests.

---

### U3. Generic resource pools

**Goal:** Add the named limited-use resource-pool data model and its management methods.

**Requirements:** R8, R9

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Technical design (directional):**

```
Resource: { name: string; current: number; max: number; recharge: "shortRest" | "longRest" | "both" }
```

`addResource(name, max, recharge)`: if a pool with that name exists, update its `max`/`recharge` and clamp `current` to the new `max` if it would now exceed it; otherwise push a new pool at `current = max`. `useResource(name, amount = 1)`: return `false` without mutating if `amount` is less than 1, the pool is absent, or `current < amount`; otherwise decrement `current` by `amount` and return `true`. `getResource(name)`: plain lookup, returns the pool or `undefined`.

**Approach:** Add `resources?: Resource[]` to `CharacterOptions` (constructor default `[]`) and to `toJSON()`.

**Patterns to follow:** `addCondition`'s existing upsert-by-name shape (find-or-push); `hasCondition`'s plain-lookup-helper style for `getResource`.

**Test scenarios:**
- `addResource("Rage", 3, "longRest")` on a fresh character creates `{ name: "Rage", current: 3, max: 3, recharge: "longRest" }`.
- `useResource("Rage")` with `current = 3` decrements to 2 and returns `true`.
- `useResource("Rage", 2)` decrements by 2 in one call.
- `useResource` on a pool at 0 `current` returns `false` and leaves state unchanged.
- `useResource` for a pool name that doesn't exist returns `false`.
- `useResource("Rage", 0)` and `useResource("Rage", -1)` both return `false` and leave `current` unchanged (rather than increasing it, which a bare `current < amount` check would allow through).
- `addResource` called again on an existing name updates `max`/`recharge` and clamps `current` down if the new `max` is smaller than the current `current`.
- `getResource` returns the pool object when present, `undefined` when absent.
- `toJSON`/`fromJSON` round-trips the `resources` array.

**Verification:** a new `resources` (`addResource`/`useResource`/`getResource`) `describe` block in `character.test.ts`.

---

### U4. shortRest() / longRest()

**Goal:** Bundle the per-rest state transitions across hit dice, resources, hp, and Exhaustion.

**Requirements:** R6, R7

**Dependencies:** U2, U3

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** `shortRest()` iterates `resources`, setting `current = max` for every entry whose `recharge` is `"shortRest"` or `"both"`; it touches nothing else. `longRest()` calls `this.heal(this.maxHP)` (reusing the existing hp-restore/death-save-clear/`Unconscious`-removal logic), computes `restored = Math.max(1, Math.floor((this.level ?? 1) / 2))` and sets `hitDiceRemaining = Math.min(this.level ?? 1, hitDiceRemaining + restored)`, restores every `"longRest"`/`"both"` resource to max the same way `shortRest()` does, and finally calls `this.removeCondition("Exhaustion", { levels: 1 })`.

**Patterns to follow:** `tickConditions()`'s existing shape of one method bundling a multi-field state transition; reuse of `heal()`/`removeCondition()` rather than inlining their logic (mirrors how `rollDeathSave`'s nat-20 branch already reuses `removeCondition("Unconscious")`).

**Test scenarios:**
- `shortRest()` restores a `"shortRest"`-recharge resource to max; leaves a `"longRest"`-recharge resource untouched.
- `shortRest()` restores a `"both"`-recharge resource to max.
- `shortRest()` does not change `hp`, `hitDiceRemaining`, or `tempHP`.
- `longRest()` restores `hp` to `maxHP` from a partial-hp state.
- `longRest()` on an unconscious (0 hp) character removes `"Unconscious"` and clears death-save counters (regression coverage of `heal()`'s existing behavior via reuse).
- `longRest()` restores `floor(level / 2)` (minimum 1) hit dice, capped at the character's total (doesn't over-restore past total available).
- `longRest()` at level 1 (1 total hit die) restores exactly 1, not 0.
- `longRest()` restores both `"longRest"`- and `"both"`-recharge resources to max, leaves a `"shortRest"`-only resource untouched.
- `longRest()` reduces Exhaustion by exactly 1 level (Exhaustion 3 -> 2); at Exhaustion 1, removes it entirely (via `removeCondition`'s existing floor-below-1 behavior).
- `longRest()` on a character with no Exhaustion active is a no-op for that condition (`removeCondition` already no-ops safely on an absent condition).

**Verification:** new `shortRest`/`longRest` `describe` blocks in `character.test.ts`, including the cross-mechanic regression cases above (Exhaustion removal, `Unconscious` sync).

---

### U5. Heroic Inspiration

**Goal:** Track Heroic Inspiration as a simple grant/spend resource.

**Requirements:** R10

**Dependencies:** none

**Files:**
- `src/character.ts`
- `src/character.test.ts`

**Approach:** Add `hasInspiration?: boolean` to `CharacterOptions` (constructor default `false`) and to `toJSON()`. `grantInspiration()` sets `this.hasInspiration = true`. `useInspiration()` returns `false` immediately if `!this.hasInspiration`; otherwise sets it `false` and returns `true`. Per the 2024 reroll mechanic (see Key Technical Decisions), `useInspiration()` intentionally does not return or imply advantage -- a `true` result means the caller should re-invoke whichever roll method it just called (`rollAbilityCheck`, `attack`, `rollDamage`, etc.) a second time and use the new result, discarding the first.

**Patterns to follow:** `rollDeathSave`'s boolean-outcome-via-return-value shape (rather than a thrown error) for `useInspiration`'s "nothing to spend" case, consistent with U3's `useResource` decision.

**Test scenarios:**
- `hasInspiration` defaults to `false` on a fresh character.
- `grantInspiration()` sets `hasInspiration` to `true`.
- `useInspiration()` when `true` clears it and returns `true`.
- `useInspiration()` when `false` returns `false` and leaves state unchanged.
- `grantInspiration()` called twice in a row is idempotent (still just `true`, no stacking/count).
- `toJSON`/`fromJSON` round-trips `hasInspiration`.

**Verification:** a new `inspiration` `describe` block in `character.test.ts`.

---

### U6. MCP tool layer updates

**Goal:** Expose U1-U5's new `Character` capabilities through the MCP tool surface.

**Requirements:** R12

**Dependencies:** U1, U2, U3, U4, U5

**Files:**
- `src/index.ts`

**Approach:** Add eight new tools following the existing `character_*` load-mutate-save-return shape (see `character_take_damage`/`character_heal`): `character_add_temp_hp` (name, amount), `character_spend_hit_dice` (name, count, hitDieSize, roll?), `character_short_rest` (name), `character_long_rest` (name), `character_add_resource` (name, resourceName, max, recharge), `character_use_resource` (name, resourceName, amount?), `character_grant_inspiration` (name), `character_use_inspiration` (name). No change needed to `get_character` itself -- it already spreads `toJSON()`, so `tempHP`/`hitDiceRemaining`/`hasInspiration`/`resources` appear automatically once U1-U5 add them to `toJSON()`.

**Test expectation:** none -- these tool handlers are thin pass-throughs already covered by `character.test.ts`'s unit coverage on the underlying methods, matching this codebase's existing convention for `index.ts` wiring (see U7 of the conditions plan).

**Verification:** a `npm run dev` smoke check (or code inspection) confirming each new tool's `inputSchema`/handler correctly forwards its fields to the underlying `Character` method.

---

### U8. Thread tempHP through active-encounter damage

**Goal:** Prevent `tempHP` from silently desyncing a persisted combatant's in-combat hp from their saved `Character.hp` during an active encounter.

**Requirements:** R11

**Dependencies:** U1

**Files:**
- `src/encounter.ts`
- `src/index.ts`

**Approach:** `encounter_apply_damage`'s handler currently calls `Encounter.applyDamage(name, amount)` first (raw subtraction, no `tempHP` awareness) and only afterward, for a persisted character, separately calls `character.takeDamage(amount)` on the saved record -- so the two hp values can diverge the moment `tempHP` is nonzero, and the divergent `Combatant.hp` is what drives `next_turn`'s skip-at-0 check and `isCombatOver()`. Add `Encounter.setHp(targetName, hp): Combatant` (a direct setter mirroring `applyDamage`/`heal`'s find-and-return shape, with no `Character`/`tempHP` awareness of its own -- `Encounter` stays storage-agnostic per its existing architecture). For a persisted combatant, the handler now calls `character.takeDamage(amount)` first, saves the character, then calls `currentEncounter.setHp(name, character.hp)` to sync the combatant's hp to the correct tempHP-absorbed value, instead of calling `applyDamage()`. A non-persisted (ad-hoc monster) combatant has no `tempHP` concept, so it keeps calling `applyDamage()` unchanged.

**Patterns to follow:** `Encounter.heal()`'s existing find-target-and-set-hp shape, as the template for `setHp()`.

**Test scenarios:**
- A persisted combatant with `tempHP=10, hp=20` takes 15 damage via `encounter_apply_damage`; the resulting `Combatant.hp` in the encounter matches the character's real post-absorption `hp` (25 total damage capacity partially absorbed: 10 from tempHP, 5 from hp, leaving `hp=15`), not the raw `20 - 15 = 5` `Encounter.applyDamage()` would produce alone.
- The same scenario's underlying saved `Character` and the in-combat `Combatant` report identical `hp` after the call (no divergence).
- A non-persisted (ad-hoc monster) combatant's damage still goes through the existing `applyDamage()` path unchanged (regression coverage).
- `Encounter.setHp()` clamps at 0, matching `applyDamage()`'s existing clamp behavior.
- `next_turn`'s skip-at-0 logic and `get_encounter`/`isCombatOver()` correctly reflect the tempHP-corrected hp for a persisted combatant (integration coverage across `encounter.ts` and `index.ts`).

**Verification:** new test coverage in `encounter.test.ts` for `setHp()`; a `npm run dev` smoke check (or code inspection) of `encounter_apply_damage`'s updated handler confirming it no longer relies on `Encounter.applyDamage()`'s raw subtraction for a persisted, tempHP-bearing combatant.

---

### U9. ROADMAP.md follow-up entries

**Goal:** Record this plan's deferred scope as concrete follow-up gaps.

**Requirements:** none (documentation only)

**Dependencies:** U6, U8

**Files:**
- `ROADMAP.md`

**Approach:** Add entries under the "Character"/"Encounters" sections for the items named in Scope Boundaries below -- per-effect temp-HP duration/expiry, and resource pools not being auto-seeded from SRD class data. Keep it selective, matching this codebase's standing convention: only the genuine follow-up gaps, not a restatement of every simplification already documented inline in `character.ts`.

**Test expectation:** none -- documentation-only change.

**Verification:** `ROADMAP.md` reads cleanly and doesn't duplicate an existing entry.

---

## Scope Boundaries

**In scope:** everything in Requirements above -- temporary hit points, the hit-dice pool and `spendHitDice()`, `shortRest()`/`longRest()`, generic named resource pools, Heroic Inspiration, threading `tempHP` through active-encounter damage, and the corresponding MCP tool inputs.

**Deferred to Follow-Up Work:**
- Per-effect temp-HP duration/expiry (e.g., a spell's "until you finish a long rest" temp HP) isn't modeled -- `tempHP` is a flat, source-agnostic number.
- Resource pools aren't auto-seeded from SRD class data at character creation or level-up -- a caller (e.g., `create_character_from_srd`/`level_up_character`'s resolution logic) would need to call `addResource()` itself; this plan only adds the primitive.
- Action economy (has this character used their reaction/bonus action this turn) still isn't tracked -- an existing gap from the conditions work, unaffected by this plan.
- Interrupted or partial long/short rests aren't modeled -- `shortRest()`/`longRest()` always apply their full effect; 5e's rule that a long rest's benefits are conditional on completing most of it uninterrupted isn't enforced.

**Out of scope (untouched by this plan):** multiclassing (explicitly scratched), spellcasting/concentration, passive scores/expertise -- separate `ROADMAP.md` items or explicitly descoped.

---

## Risks & Dependencies

- This is the first plan to layer a new multi-field state transition (`longRest()`) on top of the conditions machinery from the prior plan (Exhaustion reduction via `removeCondition`, `heal()`'s `Unconscious`-removal). Regression risk on that interaction is mitigated by reusing those exact methods rather than reimplementing them, and is covered by explicit interaction tests in U4 (Exhaustion-reduction and `Unconscious`-sync scenarios).
- Resource pools aren't SRD-seeded by this plan, so there's no verification that real class resource numbers (e.g., a Barbarian's Rage uses by level) are correct -- that verification is deferred to whenever seeding is built (see Scope Boundaries).
- U8 touches `encounter.ts`, which the original scope of this plan didn't anticipate reaching into -- found only during review. It's a narrow, additive change (one new setter method) but is a real dependency the conditions-focused prior session didn't need to consider.

---

## System-Wide Impact

Eight new MCP tools are added (`character_add_temp_hp`, `character_spend_hit_dice`, `character_short_rest`, `character_long_rest`, `character_add_resource`, `character_use_resource`, `character_grant_inspiration`, `character_use_inspiration`). `get_character`'s response gains four new fields (`tempHP`, `hitDiceRemaining`, `hasInspiration`, `resources`) automatically, since it already spreads `toJSON()`. `encounter_apply_damage`'s handler and `Encounter` gain a new internal code path (U8) for persisted combatants with `tempHP`, with no change to `encounter_apply_damage`'s external input schema. All changes are additive -- no existing tool schema loses or changes a required input, and existing saved characters remain loadable (new fields default sensibly via `??` when absent from older saved data).

---

## Sources & Research

- [Resting | D&D 5th Edition on Roll20 Compendium](https://roll20.net/compendium/dnd5e/Resting) -- confirms half of total hit dice (rounded down, minimum 1) restored on a long rest.
- [Have you been using Long Rests/Hit Dice correctly? -- D&D Beyond Forums](https://www.dndbeyond.com/forums/dungeons-dragons-discussion/rules-game-mechanics/183248-have-you-been-using-long-rests-hit-dice-correctly) -- corroborates the same rule and its persistence into the 2024 rules.
- [Inspiration doesn't roll the same way in D&D 2024 -- Gaming Nexus](https://www.gamingnexus.com/News/65034/Inspiration-doesnt-roll-the-same-way-in-DD-2024) -- confirms the 2024 rules replaced Heroic Inspiration's "roll with advantage" (2014) with "reroll the die and keep the new result," applying to any die roll.
- [Heroic Inspiration in D&D 5e (2024) -- Arcane Eye](https://arcaneeye.com/mechanic-overview/heroic-inspiration-in-dnd-5e-2024/) -- corroborates the reroll mechanic and its any-die scope.
