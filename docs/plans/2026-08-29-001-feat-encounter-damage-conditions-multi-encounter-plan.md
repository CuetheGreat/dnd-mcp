---
title: Weapon-material damage conditions and multi-encounter support
type: feat
date: 2026-08-29
---

# Weapon-material damage conditions and multi-encounter support

## Summary

Two items from `ROADMAP.md`'s Encounters section, planned together: (1) `check_damage_type` learns to evaluate the dominant "nonmagical weapons, optionally unless silvered/adamantine" conditional pattern instead of only surfacing raw SRD text; (2) more than one encounter can be tracked at a time, with an active-encounter pointer mirroring the just-shipped multi-campaign pattern. A third roadmap item (making the hardcoded DMG XP-budget/loot-rarity tables "data-driven, sourced from a cache") is closed without a code change -- see Scope Boundaries -- since it's confirmed unachievable and the codebase already carries the citation the item was really asking for.

## Problem Frame

`check_damage_type` (`src/index.ts:1881-1943`) matches a damage type against a monster's `damage_resistances`/`damage_vulnerabilities`/`damage_immunities` arrays and returns the matched raw text, but never evaluates it — a monster resistant to "bludgeoning, piercing, and slashing from nonmagical weapons that aren't silvered" is reported as simply `resistant: true`, leaving the AI/DM to manually decide whether the party's actual weapon defeats that resistance. Across the cached SRD monster set, 69 of the conditional entries follow this exact family (36 plain "nonmagical weapons," 27 "...that aren't silvered," 6 "...that aren't adamantine") — a large, mechanically well-defined majority worth automating. A further 3 entries encode non-weapon conditions (damage source, a temporary spell effect, attacker alignment) that don't reduce to a weapon-material flag.

Every encounter-consuming tool in `src/index.ts` (`start_encounter`, `get_encounter`, `next_turn`, `encounter_apply_damage`, `encounter_heal`, `encounter_add_condition`, `encounter_remove_condition`, `check_damage_type`, `end_encounter`, `discard_encounter`, plus `character_attack`'s target resolution and the `syncEncounterHp` helper used by six `character_*` handlers) reads or mutates a single module-level `let currentEncounter: Encounter | null` (`src/index.ts:1482`). The `Encounter` class itself (`src/encounter.ts:28-184`) has no singleton assumptions — it's already a clean, independently-instantiable class with no name/id field of its own — so the limitation is purely in `index.ts`'s wiring, not the underlying model.

## Requirements

**Weapon-material damage conditions**

- R1. `check_damage_type` accepts optional weapon-material flags (magical, silvered, adamantine) and, for a matched detail string following the "nonmagical weapons" pattern family, returns whether the condition actually applies given those flags -- not just that a resistance/vulnerability/immunity text was matched.
- R2. Non-weapon-material conditional text (damage-source conditions, temporary-effect conditions, attacker-alignment conditions) is left exactly as today -- the raw matched text is surfaced, with an explicit signal that it wasn't auto-evaluated, so the AI/DM knows a manual judgment call is still needed.
- R3. The matching/evaluation logic moves out of `index.ts` into a pure, tested function, since `index.ts` is MCP wiring only per this repo's architecture rule.

**Multi-encounter support**

- R4. More than one encounter can be tracked at a time; exactly one is "active." Every existing encounter-consuming tool continues to operate on "the active encounter" with no new required argument.
- R5. `start_encounter` accepts an optional name (auto-generated if omitted, so existing single-encounter usage needs no change), refuses a name collision with an already-tracked encounter (mirroring `start_campaign`'s refuse-on-duplicate behavior), and makes the new encounter active.
- R6. A new `list_encounters` tool lists every tracked encounter (name + round/turn summary) and marks which is active.
- R7. A new `switch_encounter` tool sets a different tracked encounter as active, throwing a clear error if the named encounter doesn't exist.
- R8. `end_encounter` and `discard_encounter` accept an optional name (defaulting to the active encounter, and throwing the existing "No encounter is currently active" error if neither a name is given nor anything is active) so a DM can conclude a specific encounter without having to switch to it first.
- R9. Hp-syncing from a standalone `character_*` handler (`syncEncounterHp`) finds the right encounter to sync by searching every tracked encounter for a matching combatant, not only the active one -- so a character in a currently-inactive encounter (the split-party scenario this feature exists for) doesn't silently drift out of sync while the DM is running the other encounter.

## Scope Boundaries

- **Weapon-material evaluation covers only the "nonmagical weapons [that aren't silvered/adamantine]" pattern family.** The 3 SRD entries with damage-source, temporary-effect, or attacker-alignment conditions (e.g. `archmage`'s "damage from spells," `rakshasa`'s "...wielded by good creatures") are explicitly out of scope -- building general-purpose conditional-text parsing for those would be speculative complexity for a 3-entry tail.
- **`check_damage_type` still doesn't apply anything automatically.** Its existing description already states this ("this only reports, it doesn't apply anything itself") -- R1's new `*Applies` signal is still advisory; the AI/DM still passes the resulting booleans into `character_attack` manually. No new automatic wiring between the two tools.
- **No tracked weapon-identity model on `Character`/`InventoryItem`.** The weapon-material flags in R1 are caller-supplied per call (mirroring how `vulnerable`/`resistant`/`immune` already work on `character_attack`), not derived from an equipped-weapon lookup -- that would require the broader "parse magic item text into flags" work already flagged as out of scope elsewhere in `ROADMAP.md`.
- **Multi-encounter follows the campaign precedent: many tracked, one active, switchable.** True concurrent operation on two encounters within the same tool call (e.g. an encounter-id parameter on every combat tool) is not in scope -- this supports the real scenario (a split party fighting two separate battles, switching between them) without a much larger API surface change. R9 is the one deliberate exception: `syncEncounterHp` searches all tracked encounters rather than just the active one, because that specific helper is reached from `character_*` handlers that have no way to know (or care) which encounter their target belongs to.
- **No persistence for encounters.** Encounters remain in-memory only, per this repo's existing deliberate design (`CLAUDE.md`: "a deliberate scope choice, unlike `Character`") -- multiple tracked encounters are still lost on process restart, same as today's single one.
- **The "make DMG tables cache-sourced" roadmap item is closed without a code change.** Confirmed against `scripts/fetchSrd.ts`'s two data sources (dnd5eapi.co, Open5e v2): neither exposes an XP-threshold or magic-item-rarity endpoint, and structurally cannot, since both are scoped to SRD-licensed content only, and this data is DMG-exclusive (Chapter 3 and Chapter 7 content, never released in either SRD edition). A relocate-to-JSON alternative was considered and rejected: `src/encounter.ts`'s `XP_THRESHOLDS_BY_LEVEL` and `src/loot.ts`'s `LEVEL_RARITY_CAPS` already carry doc comments stating the DMG source and the same non-cacheable-content finding -- moving the values into JSON files would add a new directory, a runtime loader in two modules, and new load-sanity tests, all to reach output that's behaviorally and informationally identical to what's already there. Nothing about the roadmap item's actual intent (know where the numbers come from, don't mistake them for `fetchSrd.ts`-managed content) is unmet today.
- **Deferred to follow-up work:** an `encounterId` parameter on individual combat tools if a genuine concurrent-operation need arises later.
- **Bundling considered and kept.** U1 and U2+U3 are independently landable (see each unit's Dependencies) and were bundled into one plan by explicit choice, since both trace back to the same `ROADMAP.md` Encounters section reviewed together. An implementer may still land and ship them as separate commits/PRs in any order.

## Key Technical Decisions

- **Weapon-material conditions are parsed from the matched detail string's own text, not a new taxonomy.** The "nonmagical weapons" / "that aren't silvered" / "that aren't adamantine" phrasings are regular enough (69 of 72 conditional entries, confirmed by direct inspection of `srd/monsters/*.json`) to detect with simple substring checks rather than a general grammar -- avoids over-building for a closed, already-fully-enumerated pattern set.
- **`check_damage_type`'s logic moves to `src/srd.ts`, not a new file.** `srd.ts` already owns monster/equipment/magic-item lookups via its `findResource`/`findMonster`/`findEquipment`/`findMagicItem` shape and has no MCP/transport imports (per `CLAUDE.md`); the new evaluation function is a natural extension of that existing neighborhood, not a new architectural layer.
- **All three `*Applies` fields always appear in the response, using `null` (never a missing key) whenever there's no detail to evaluate.** This covers both edge cases uniformly: a combatant with no `monsterName` (today's early-return short-circuit) and a monster whose resistance/vulnerability/immunity text doesn't mention the queried damage type at all. One consistent shape regardless of branch, rather than an implementer inventing a boolean-vs-absent distinction per case.
- **Multi-encounter uses an in-memory Map-based store, not a new filesystem store.** Mirrors `campaignStore.ts`'s named-store-plus-active-pointer *shape* (list/exists/set-active accessors, back-compat zero-arg resolution through the active pointer) without its filesystem mechanics (no `atomicWriteFileSync`, no directory, no legacy-file migration) -- encounters were never file-backed and this doesn't change that. The read accessor is named `getNamed`, deliberately *not* `loadNamed` like `campaignStore.ts`'s -- "load" implies I/O, and this store never touches a filesystem.
- **`start_encounter` refuses a duplicate name, matching `start_campaign`'s precedent.** An earlier draft left this unspecified, which would have let a DM silently destroy a live encounter's round/turn/combatant-hp state by reusing a name (e.g. re-fighting "Ambush" a second time, or an auto-generated "Encounter N" colliding with a manually-chosen name). Refusing on collision is the same choice already made for campaigns, for the same reason: silent mid-session data loss is worse than a one-time naming error.
- **`start_encounter`'s name is optional with an auto-generated default**, unlike `start_campaign`'s always-required name -- campaigns are named playthroughs a player deliberately titles; encounters are more transient, and the common single-encounter case shouldn't require a DM to invent a name just to keep working as before.

## High-Level Technical Design

How the new in-memory encounter store resolves against the "active encounter" pointer, mirroring `campaignStore.ts`'s resolution shape without the filesystem layer:

```mermaid
flowchart TB
  A["get_encounter / next_turn / encounter_apply_damage / etc.\n(existing call sites, no changes)"] --> B{Active encounter set?}
  B -->|No| C["throw 'No encounter is currently active.'"]
  B -->|Yes| D["return/mutate that named Encounter instance"]

  E["start_encounter(name?, combatants)"] --> F{"name given?"}
  F -->|No| G["auto-generate a name\n(e.g. 'Encounter 1', 'Encounter 2', ...)"]
  F -->|Yes| H{"name already tracked?"}
  H -->|Yes| H2["throw 'An encounter named ... already exists.'"]
  H -->|No| I["store new Encounter under that name"]
  G --> I
  I --> J["set it active"]

  K["switch_encounter(name)"] --> L{"name tracked?"}
  L -->|No| M["throw 'No encounter named ...'"]
  L -->|Yes| N["set it active\n(previously-active encounter stays tracked, untouched)"]

  O["syncEncounterHp(character)\n(reached from character_take_damage etc.)"] --> P["search ALL tracked encounters\n(not just active) for a matching combatant"]
  P --> Q["setHp() on every encounter with a match\n(silent no-op if none found anywhere)"]
```

## Implementation Units

### U1. Weapon-material damage condition evaluation

**Goal:** Move `check_damage_type`'s matching logic into `srd.ts` and add evaluation of the "nonmagical weapons [± silvered/adamantine]" pattern family.

**Requirements:** R1, R2, R3

**Dependencies:** none

**Files:** `src/srd.ts`, `src/srd.test.ts`, `src/index.ts`

**Approach:** Add an exported function to `src/srd.ts`, e.g. `evaluateDamageCondition(detail: string, weapon: { isMagical?: boolean; isSilvered?: boolean; isAdamantine?: boolean }): boolean | null`, that: matches `detail` against the "nonmagical weapons" family via substring checks (`"nonmagical weapons"` required; `"that aren't silvered"` / `"that aren't adamantine"` as optional carve-outs); returns `false` when `weapon.isMagical` is true (a magical weapon always defeats a "nonmagical weapons" resistance regardless of silvered/adamantine); returns `false` when the detail carries a silvered/adamantine carve-out the caller's weapon satisfies; returns `true` otherwise when the pattern matched (the condition applies); returns `null` when `detail` doesn't match the pattern family at all, or when there's no `detail` string at all to evaluate (an unparseable/non-weapon condition, or nothing matched -- both signal "still needs manual judgment" per R2, and both render as `null` per the Key Technical Decision above, never a missing field). Wrap the existing `findMatch`-and-lookup logic (currently inline at `src/index.ts:1917-1941`, including the no-`monsterName` early-return branch at `src/index.ts:1900-1916`) into a second exported `srd.ts` function, e.g. `checkDamageType(monster: unknown | null, damageType: string, weapon?)`, accepting `monster: null` for the no-`monsterName` case so that branch produces the same `{ resistant: false, resistantDetail: null, resistantApplies: null, ... }` shape as every other branch, and returns `{ resistant, resistantDetail, resistantApplies, vulnerable, vulnerableDetail, vulnerableApplies, immune, immuneDetail, immuneApplies }` (the three new `*Applies` fields are additive, so existing consumers reading only `resistant`/`resistantDetail`/etc. are unaffected). `index.ts`'s `check_damage_type` handler becomes a thin wrapper: resolve the target/monster (unchanged, now passing `null` through instead of returning early), accept the new optional `isMagical`/`isSilvered`/`isAdamantine` boolean inputs, call `checkDamageType`, return its result.

**Patterns to follow:** `src/srd.ts`'s existing `findMonster`/`findEquipment`/`findMagicItem`/`findResource` shape (pure lookup functions, no MCP imports); `check_damage_type`'s current tool description already documents "pass the result into `character_attack`'s flags" -- extend that description to mention the new weapon-material inputs and `*Applies` outputs rather than rewriting it.

**Test scenarios:**
- A monster with `"bludgeoning, piercing, and slashing from nonmagical weapons"` (plain, e.g. `vampire-spawn`): `resistantApplies: true` with no weapon flags; `resistantApplies: false` when `isMagical: true`.
- A monster with `"...that aren't silvered"` (e.g. `horned-devil`): `resistantApplies: true` with no flags or `isMagical: false, isSilvered: false`; `resistantApplies: false` when `isSilvered: true`; `resistantApplies: false` when `isMagical: true`.
- A monster with `"...that aren't adamantine"` (e.g. `flesh-golem`): same shape as silvered, substituting `isAdamantine`.
- A non-weapon conditional detail (e.g. `archmage`'s `"damage from spells"`, or `rakshasa`'s `"...wielded by good creatures"`): `*Applies: null`, `*Detail` still populated with the raw text (matches today's behavior).
- No detail matched at all (plain resistance/vulnerability/immunity, or a damage type the monster has none of): `resistant: false`, `resistantDetail: null`, `resistantApplies: null` -- same shape as the non-weapon case, per the Key Technical Decision on `*Applies` consistency.
- A combatant with no `monsterName`: all three `*Detail`/`*Applies` fields `null`, `resistant`/`vulnerable`/`immune` all `false` -- same shape family as every other no-match branch.
- `check_damage_type`'s handler with no weapon-material inputs supplied at all behaves identically to today's output for `resistant`/`resistantDetail`/etc. (backward compatibility for existing callers that don't pass the new fields).

**Verification:** New `src/srd.test.ts` coverage for `evaluateDamageCondition`/`checkDamageType` covering the scenarios above; manual MCP smoke test calling `check_damage_type` against a cached monster with a silvered carve-out (e.g. `horned-devil`) with and without `isSilvered: true`.

### U2. In-memory named encounter store

**Goal:** Add a Map-based store for tracking multiple `Encounter` instances by name, with an active-encounter pointer, mirroring `campaignStore.ts`'s accessor shape without any filesystem mechanics.

**Requirements:** R4, R5, R9

**Dependencies:** none

**Files:** `src/encounterStore.ts` (new), `src/encounterStore.test.ts` (new)

**Approach:** New module holding `const encounters = new Map<string, Encounter>()` and `let activeName: string | null = null`, exporting: `existsNamed(name): boolean`, `getNamed(name): Encounter` (throws `No encounter named "X" found.` if missing), `setNamed(name, encounter): void` (throws `An encounter named "X" already exists.` if `existsNamed(name)`, mirroring `start_campaign`'s refuse-on-duplicate; otherwise stores it and also sets it active, mirroring `campaignStore.save`'s "saving makes it active" behavior), `deleteNamed(name): void` (throws if missing; clears the active pointer if the deleted encounter was active), `list(): { name: string; round: number; combatantCount: number }[]`, `getActiveName(): string | null`, `setActive(name): void` (throws if not tracked), `hasActive(): boolean`, `getActive(): Encounter` (throws `No encounter is currently active.` if `activeName` is null) -- the last two are the back-compat accessors every existing `index.ts` call site (except `syncEncounterHp`, see below) uses in place of the raw `currentEncounter` variable (U3). Also export `findEncounterWithCombatant(characterName: string): Encounter[]` (returns every tracked encounter, active or not, containing a combatant with that name -- typically 0 or 1, but not assumed to be at most 1) for `syncEncounterHp` (R9) to call instead of `getActive()`, since a character being synced could belong to an inactive encounter. Auto-name generation (R5) lives in `index.ts`'s `start_encounter` handler, not this module (this store just takes whatever name it's given) -- e.g. an `encounterCounter` incrementing each time `start_encounter` is called with no name, producing `"Encounter 1"`, `"Encounter 2"`, ...; on an auto-generated name colliding with a manually-chosen tracked name, the counter increments past the collision until it finds an untracked one, rather than surfacing `setNamed`'s duplicate error for a name the caller never chose.

**Patterns to follow:** `src/campaignStore.ts`'s `existsNamed`/`deleteNamed`/`list`/`getActiveName`/`setActive` naming and shape (post multi-campaign support) -- same accessor names where the concept matches, so a reader already familiar with that module recognizes this one immediately. The read accessor here is `getNamed`, not `loadNamed` -- see the Key Technical Decision above for why the name deliberately differs.

**Test scenarios:**
- `setNamed` on two differently-named encounters: both remain independently retrievable via `getNamed`, and the second call makes it active.
- `setNamed` with a name that's already tracked throws, and does not replace the existing encounter's state.
- `getActive`/`hasActive` reflect whichever encounter was most recently set active, independent of insertion order.
- `deleteNamed` on the active encounter clears the active pointer; `deleteNamed` on a non-active encounter leaves the pointer untouched.
- `deleteNamed`/`getNamed`/`setActive` all throw a clear, name-specific error for an untracked name.
- `list()` reflects every tracked encounter's current `round` and combatant count, including non-active ones, and updates after combat state changes (e.g. `nextTurn()` on one of them).
- `getActive()` throws when nothing has ever been set active (fresh module state).
- `findEncounterWithCombatant(name)` finds a matching combatant in a non-active tracked encounter (not just the active one), returns an empty array when no tracked encounter has a matching combatant, and returns every match when the same combatant name appears in more than one tracked encounter.

**Verification:** `node --import tsx --test src/encounterStore.test.ts` passes.

### U3. Wire index.ts's encounter tools through the store, plus list_encounters/switch_encounter

**Goal:** Replace every `currentEncounter` reference with the new store's accessors, without changing any existing tool's zero-arg call pattern; add the two new tools; give `end_encounter`/`discard_encounter` an optional name; fix `syncEncounterHp` to search across tracked encounters.

**Requirements:** R4, R6, R7, R8, R9

**Dependencies:** U2

**Files:** `src/index.ts`, `src/encounterCampaignSync.test.ts`, `src/encounterCharacterSync.test.ts`, `src/encounterToolHandlers.test.ts` (new)

**Approach:** Remove `let currentEncounter: Encounter | null = null` (`src/index.ts:1482`). Replace every read in `get_encounter`, `next_turn`, `encounter_apply_damage`, `encounter_heal`, `encounter_add_condition`, `encounter_remove_condition`, `check_damage_type`, and `character_attack`'s targetName resolution with `encounterStore.getActive()`. `syncEncounterHp` is the one exception (R9): instead of `getActive()`, it calls `encounterStore.findEncounterWithCombatant(character.name)` and calls `setHp()` on every encounter returned (silently doing nothing if the array is empty), so a character's cached hp stays correct regardless of which encounter is currently active. `start_encounter` becomes `encounterStore.setNamed(resolvedName, new Encounter(mappedCombatants))` where `resolvedName` is the caller's `name` or an auto-generated one (U2); let `setNamed`'s duplicate-name throw propagate for an explicit caller-chosen collision. `end_encounter`/`discard_encounter` (currently `currentEncounter = null` at lines 2002/2031) take an optional `name` input; resolve `targetName = name ?? encounterStore.getActiveName()`, and if `targetName` is still null (no name given, nothing active), throw the existing `"No encounter is currently active."` message *before* calling `getNamed`/`deleteNamed` -- do not let a null/undefined name reach the store. Once resolved, both handlers operate on `encounterStore.getNamed(targetName)` (replacing the old `currentEncounter` alias) and finish with `encounterStore.deleteNamed(targetName)`. New `list_encounters` tool: no input, returns `encounterStore.list()` plus which entry is active (`getActiveName()`), mirroring `list_campaigns`' shape. New `switch_encounter` tool: `{ name: string }` input, throws via `encounterStore.existsNamed`/`setActive`'s own error if untracked, otherwise calls `setActive(name)` and returns a summary of the newly-active encounter.

**Patterns to follow:** `src/index.ts`'s `list_campaigns`/`switch_campaign` tool registrations (post multi-campaign support) as the direct template for `list_encounters`/`switch_encounter`'s shape and description style. `src/campaignToolHandlers.test.ts` (added for the same multi-campaign work) as the direct template for the new `src/encounterToolHandlers.test.ts` -- `index.ts` can't be imported in tests (per `CLAUDE.md`: it calls `server.connect(transport)` at module load and hangs on stdin), so this new file mirrors `start_encounter`/`end_encounter`/`discard_encounter`/`list_encounters`/`switch_encounter`'s handler logic directly against `encounterStore`'s real exports, the same way `campaignToolHandlers.test.ts` mirrors the campaign tool handlers against `campaignStore`'s real exports. Note that `encounterCampaignSync.test.ts`/`encounterCharacterSync.test.ts` do *not* provide this coverage themselves -- both already mirror handler logic directly against `Campaign`/`Character`/`Encounter` primitives with no reference to `index.ts`, `currentEncounter`, or a store at all, so they'd pass or fail identically regardless of whether U3's `index.ts` rewiring is correct.

**Test scenarios:**
- Starting a second encounter (explicit or auto-named) while a first is still tracked: both remain independently retrievable; the second is active.
- Starting an encounter with a name that collides with an already-tracked one throws, and the original encounter's state is untouched.
- `next_turn`/`encounter_apply_damage` called after `switch_encounter` operate on the newly-active encounter's state, leaving the previously-active one's `round`/combatant hp untouched.
- `character_attack`'s targetName resolution operates against whichever encounter is currently active, matching today's single-encounter behavior when only one exists.
- `character_take_damage` on a character who is a combatant in the *inactive* tracked encounter, while a *different* encounter is active, still updates that inactive encounter's cached combatant hp correctly (the split-party scenario R9 exists for) -- confirms `syncEncounterHp` searches beyond just the active encounter.
- `end_encounter`/`discard_encounter` with an explicit `name` for a non-active tracked encounter concludes/discards that one, leaving the active encounter running.
- `end_encounter`/`discard_encounter` with no `name` behaves exactly as today when an encounter is active (operates on it).
- `end_encounter`/`discard_encounter` with no `name` and nothing active throws `"No encounter is currently active."` -- not a `getNamed`/`deleteNamed` error about a null/undefined name.
- `list_encounters` with two tracked encounters returns both, correctly marking the active one; with zero tracked encounters returns an empty list, not an error.
- `switch_encounter` to an untracked name throws and leaves the active pointer unchanged.
- Existing single-encounter test scenarios in `encounterCampaignSync.test.ts`/`encounterCharacterSync.test.ts` (NPC-fate bridging, hp sync, condition ticking) continue to pass unmodified -- confirms no regression for the common single-encounter case at the primitive level (not a substitute for the new `encounterToolHandlers.test.ts` coverage above, which is what actually exercises the rewired `index.ts` logic).

**Verification:** `node --import tsx --test src/encounterToolHandlers.test.ts src/encounterCampaignSync.test.ts src/encounterCharacterSync.test.ts`; manual MCP smoke test starting two named encounters, switching between them, damaging a character in the inactive one, and confirming both `next_turn` isolation and the split-party hp sync work as described.

## Risks & Dependencies

- **U1's pattern-matching is a closed set today but not guaranteed to stay closed.** If the SRD cache is ever refreshed with new monsters, a novel conditional phrasing could silently fall through to `*Applies: null` (safe -- matches R2's "still needs manual judgment" fallback) rather than being mis-evaluated. No risk of a wrong answer, only of under-coverage; acceptable given R2's explicit fallback design.
- **U3 removes a well-tested module-level variable and its call sites are numerous (12+ across `index.ts`).** The regression safety net is the new `src/encounterToolHandlers.test.ts` (mirroring `campaignToolHandlers.test.ts`'s precedent) plus the existing single-encounter primitive-level tests continuing to pass -- the former proves the `index.ts` wiring itself is correct, the latter proves the underlying `Encounter`/`Character` behavior didn't regress; neither alone would have been sufficient.
