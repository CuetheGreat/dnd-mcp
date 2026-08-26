/plan # Dry Run: Character Stat Changes (Equipment, Traits, Conditions, HP, Level-Up, Resources)

Date: 2026-08-25
Method: live MCP tool calls against the running server (not unit tests), using a throwaway
character (`Dryrun Statwell`), deleted from `data/characters/` after the run. No source was
changed to produce these results -- this is a behavioral audit of what's already built.

## Scope note, read first

This is a follow-up to `docs/dry-run-items-loot-vendors.md`, which covered equipment in depth and
found two bugs. Both are now fixed in `src/character.ts` -- this run re-verifies both fixes hold,
then covers everything that dry run didn't: trait bonuses (a mechanic added since), stacking of
traits with equipment, conditions (disadvantage/incapacitation/auto-fail/Exhaustion), temp HP/death
saves, level-up/hit dice/rests, and resources/inspiration.

Baseline character: str 16 (+3), dex 14 (+2), con 14 (+2), int 10, wis 12 (+1), cha 8, maxHP 30,
ac 12, proficiencyBonus 2. No `speed` set (see "Gap" note at the end -- `create_character` has no
`speed` parameter at all).

## Part 1 -- Equipment bonuses (re-verification + new coverage)

| Behavior | Test | Result |
|---|---|---|
| `effectiveAC` sums base `ac` + equipped `acBonus` across items | Ring of Protection (+1) + Shield (+2) on base 12 | `effectiveAC: 15` -- correct |
| `attack()` folds in equipped `attackBonus`/`damageBonus` | Longsword +1 (attackBonus 1, damageBonus 1), str proficient attack | modifier `6` = str+3, prof+2, item+1; damage `flatBonus: 1`, not doubled on a crit (rolled a nat 20) -- correct |
| `rollAbilityCheck(isSavingThrow: true)` folds in equipped `savingThrowBonus` | Con save, Ring of Protection equipped, not proficient | modifier `3` = con+2, item+1 -- correct |
| Unequipping removes the bonus | Unequipped Shield (acBonus 2) | `effectiveAC` dropped from 16 to 14 (loses trait's +1 too at that point -- see Part 2) -- correct |

### Re-verified: slot-eviction bug fix holds

Previously: `makeRoomInSlot` evicted by fixed array (`addItem`) order, not true equip recency, so
re-equipping an item didn't protect it from the next eviction. `character.ts` now stamps
`equippedAt` via a monotonic `equipCounter` on every equip transition and sorts by that.

Repro re-run (weapon slot, cap 2):
1. Equipped Longsword +1, then Dagger (2/2, no eviction) -- correct.
2. Added Handaxe equipped -- evicted **Longsword +1** (oldest `equippedAt`) -- correct, `unequipped: ["Longsword +1"]`.
3. Re-equipped Longsword +1 -- evicted **Dagger** (the item that had been sitting equipped since step 1, i.e. now the true oldest), leaving Handaxe + Longsword +1 equipped -- **this is the case that was broken before** (old code would've evicted Longsword +1 again, immediately after re-equipping it). Confirmed fixed: `unequipped: ["Dagger"]`.

### Re-verified: armor `acBonus` sanity check holds

`character_add_item` with `slot: "armor", acBonus: 18` (the "pasted the full AC rating" mistake)
threw: `"acBonus 18 for a slot:"armor" item looks like a full AC rating, not a bonus..."` -- correct,
no armor item was added.

## Part 2 -- Trait bonuses (new mechanic, not covered by the prior dry run)

| Behavior | Test | Result |
|---|---|---|
| `traitBonusSum` folds trait `acBonus`/`attackBonus`/`damageBonus`/`savingThrowBonus` into the same getters as equipment | Added trait "Fighting Style: Defense" (acBonus 1) on top of the Part 1 setup (effectiveAC 15) | `effectiveAC: 16` -- correct, traits and equipment bonuses are additive, not either/or |
| Traits stack with equipment on attack/damage/save, not just AC | Added trait "Blessed Aim" (attackBonus 1, damageBonus 1, savingThrowBonus 1) alongside the already-equipped Longsword +1 (attackBonus 1, damageBonus 1) and Ring of Protection (savingThrowBonus 1) | attack modifier `7` (str+3, prof+2, item+1, trait+1); damage `flatBonus: 2` (item+1, trait+1); save modifier `4` (con+2, item+1, trait+1) -- all correctly summed across both sources |
| Two traits can share a name (unlike conditions, which dedupe) | Added "Test Stack" (acBonus 1) twice | Both persisted independently; `effectiveAC` went to 18 (both +1's applied) -- correct, matches `addTrait`'s "always pushes" doc comment |
| `removeTrait` removes exactly one match | Removed one "Test Stack" | One instance remained, `effectiveAC` dropped to 17, then removing the second dropped it to 16 -- correct "first match" semantics, mirroring `removeItem`/`equipItem` |

No issues found in the trait path -- it's a clean, symmetric mirror of the equipment bonus path
minus the equip/slot machinery, as the code comments describe.

## Part 3 -- Conditions

| Behavior | Test | Result |
|---|---|---|
| Poisoned gives disadvantage on both attacks and ability checks | Attacked and made a check while Poisoned | Both rolls came back `"mode":"disadvantage"` with two dice rolled, lower kept -- correct |
| Stunned (incapacitating) blocks actions | `character_ability_check` (default `requiresAction: true`) and `character_attack` while Stunned | Both threw `"...is incapacitated and cannot take actions/attack."` -- correct |
| Saving throws bypass the incapacitation throw | Con save while Stunned | Resolved normally (modifier 4, no auto-fail -- Stunned's `autoFailStrDexSaves` only applies to str/dex) -- correct |
| Stunned auto-fails Str/Dex saves regardless of the roll | Dex save with `advantage: true` while Stunned, DC 1 | Rolled 18 (would total 22, way over DC 1) but `success: false` -- the unconditional override works correctly |
| Exhaustion's cumulative -2/level penalty applies to both checks and attacks | Exhaustion level 3, then a wis check and a str attack | Check modifier `-5` (wis+1, minus 2×3=6); attack modifier `1` (str+3, prof+2, item+1, trait+1, minus 6) -- both correct |
| `tick_conditions` decrements `roundsRemaining`, removes at 0, leaves Exhaustion (level-based) untouched | Added Blinded (roundsRemaining 1) and Prone (roundsRemaining 2) alongside Exhaustion; ticked twice | After tick 1: Blinded gone, Prone at 1, Exhaustion still level 3. After tick 2: Prone gone, Exhaustion untouched -- correct |
| `remove_condition` | Removed Poisoned and Stunned explicitly between tests | Condition list updated correctly each time |

No issues found in the conditions path.

### Gap (not a bug): `effectiveSpeed`/Exhaustion's speed reduction couldn't be exercised

`character.ts`'s `effectiveSpeed()` reduces `speed` by 5ft per Exhaustion level (or to 0 if
Grappled/Restrained), but `speed` is only ever set via `create_character_from_srd`'s
`characterBuilder.ts` path (parsed from SRD species trait text) -- the plain `create_character` tool
has no `speed` parameter, and there's no `character_set_speed`/generic stat-update tool. This dry
run's character therefore always had `speed: undefined`, and `get_character`'s response correctly
omits `effectiveSpeed` entirely rather than showing a wrong number -- but it means the reduction
logic itself went unexercised here. Not a bug (the field is genuinely optional, and omitting it
under `undefined` is the right behavior), just a coverage gap worth knowing about; exercising it for
real would require going through `create_character_from_srd` instead.

## Part 4 -- Temp HP, damage, healing, death saves

| Behavior | Test | Result |
|---|---|---|
| Temp HP absorbs damage before hp, partial and full | Granted 5 temp HP, took 3 damage (fully absorbed, hp unchanged, temp HP left at 2), then took 5 more (2 temp HP absorbed, 3 spills to hp) | hp stayed 30, then dropped to 27; `get_character` showed `tempHP: 0` after the second hit -- correct on both partial and full absorption |
| Temp HP doesn't stack additively | (Implied by `addTempHP`'s doc comment; not separately re-tested here since Part 4's temp-HP grant was single-shot -- see Recommendation) | Not directly exercised this run |
| hp reaching 0 auto-adds "Unconscious" | Reduced hp to 0 | `conditions` gained `{"name":"Unconscious"}`, `isUnconscious: true`, `isIncapacitated: true` -- correct |
| Death saves roll flat DC 10, no modifiers | Rolled twice while unconscious | One success, one failure recorded independently -- correct counters |
| `heal()` clears both death-save counters and removes Unconscious | Healed for 10 while at 0 hp with 1 success/1 failure recorded | `deathSaveSuccesses`/`deathSaveFailures` both reset to 0, `Unconscious` removed, `isUnconscious: false` -- correct |
| Death save nat 20 (instant revive to 1 hp, reset both counters) / nat 1 (counts as 2 failures) | Not triggered -- would require forcing a specific d20 roll, which this dry run doesn't have a lever for (no seeded RNG exposed to tools) | **Gap, not tested.** Covered by `character.test.ts` unit tests instead, which can mock the roll; noting here rather than silently skipping. |

## Part 5 -- Level-up, hit dice, rests

| Behavior | Test | Result |
|---|---|---|
| `level_up_character` hp gain (fixed average with `roll: false`) + proficiency bonus recompute | Level 1 -> 2, hitDieSize 10, `roll: false` | `hpGained: 8` (floor(10/2)+1=6, +con mod 2); `newProficiencyBonus: 2` (unchanged -- correct, level 2 is still the +2 tier); `xpForNextLevel: 900` matches the level-3 XP threshold; `maxHP` 30->38, `hp` 10->18, `hitDiceRemaining` 1->2 -- all correct |
| `character_spend_hit_dice` heals via con-mod-adjusted rolls (average with `roll: false`), decrements remaining | Spent 1 hit die (d10, `roll: false`) | `rolls: [6]` (the fixed average), `hpGained: 8` (6 + con mod 2), hp 18->26, `hitDiceRemaining` 2->1 -- correct |
| `character_short_rest` recharges only `shortRest`/`both` resources | Depleted "Rage" (longRest) and "Second Wind" (shortRest) to 0, then short-rested | Second Wind back to 1/1; Rage stayed at 0/3 -- correct selective recharge |
| `character_long_rest` restores hp to max, restores half hit dice (min 1), recharges `longRest`/`both` resources, reduces Exhaustion by 1 | Damaged to 16/38 hp with Exhaustion at level 3, Rage depleted, then long-rested | hp -> 38 (max); `hitDiceRemaining` 1->2 (level 2, half rounded down min 1 = 1 restored); `exhaustionLevel` 3->2; Rage back to 3/3 -- all correct |

No issues found in the level-up/rest path.

## Part 6 -- Resources and inspiration

| Behavior | Test | Result |
|---|---|---|
| `character_use_resource` depletes and reports success | Spent 3/3 Rage in one call | `success: true`, `current: 0` -- correct |
| `character_use_resource` refuses without mutating state when insufficient | Tried to spend 1 more from an already-empty Second Wind | `success: false`, state unchanged (`current: 0`) -- correct, matches the "returns false rather than throwing" doc comment |
| `character_grant_inspiration` / `character_use_inspiration` | Granted, then used twice | First use: `success: true` (consumed); second use: `success: false` (nothing left) -- correct, matches the single yes/no-flag (not a counter) design |

No issues found in the resources/inspiration path.

## Recommendation

- No new bugs found this run -- both previously-fixed equipment bugs (`docs/dry-run-items-loot-vendors.md`) stay fixed, and the newer trait mechanic, conditions, HP/death-save flow, level-up/rest flow, and resources/inspiration all behaved exactly per their code comments and 5e rules.
- Two gaps worth a decision, not fixes: (1) there's no way to set/adjust `speed` outside the SRD character-creation path, so `effectiveSpeed()`'s Exhaustion-driven reduction can only be exercised on SRD-built characters; (2) death save nat 20/nat 1 special-casing wasn't exercised live (no RNG-seeding lever exposed to tools) -- both are already covered by unit tests in `character.test.ts`, so this is a live-tool-surface coverage note rather than an actual gap in test coverage.
- `addTempHP`'s "doesn't stack, takes the higher value" rule wasn't independently re-verified this run (only a single grant was tested) -- worth a quick follow-up if temp HP correctness specifically becomes a concern.
