---
title: Multi-campaign support, richer encounter logging, and BBEG tone checking
type: feat
date: 2026-08-28
---

# Multi-campaign support, richer encounter logging, and BBEG tone checking

## Summary

Three deferred items from `ROADMAP.md`'s Campaign section, planned together: (1) allow more than one saved campaign, with a small "active campaign" pointer so all existing campaign tools keep their current zero-argument call pattern; (2) make `end_encounter`'s auto-generated log entry name defeated enemies and fallen party members, not just XP and survivors; (3) tag BBEGs and campaign seeds with a tone/genre label so `start_campaign`'s `bbegOverride` can surface a soft mismatch warning.

## Problem Frame

`campaignStore.ts` persists exactly one campaign to a single fixed path (`data/campaign.json`), with no name or id anywhere in its four functions (`exists`, `save`, `load`, `deleteStore`). A player who wants to run two playthroughs, or pause one to try another, has no way to do that without deleting the first.

`end_encounter` already computes `total` XP, `survivingCharacters`, and `defeatedNPCs`, then logs one fixed-template string: `` `Encounter ended: ${total} XP earned. Survivors: ${names}.` `` It never mentions what was fought or who among the party went down — that detail exists in `encounter.combatants` at the moment of the call but is discarded.

`start_campaign`'s `bbegOverride` lets any BBEG from `list_bbegs` slot into any seed with zero validation — deliberately, for flexibility (per `ROADMAP.md`), but with no signal at all when the pairing is a tonal stretch (e.g. a whimsical prankster BBEG slotted into a gothic-horror seed). Neither `LoreBBEG` nor `CampaignSeed` carries any genre/tone field today, so there's nothing yet to compare.

## Requirements

**Multi-campaign support**

- R1. A campaign can be saved and loaded by name; two campaigns with different names can both persist on disk at once.
- R2. Exactly one campaign is "active" at a time. Every existing campaign-mutating tool (`get_campaign`, `add_log_entry`, `add_quest`, `add_npc`, `add_party_member`, etc.) continues to operate on "the active campaign" with no new required argument.
- R3. An existing campaign at the legacy fixed path (`data/campaign.json`) is migrated automatically, exactly once, to the new per-name store and set active, with no data loss, the first time the server resolves an active campaign after this ships.
- R4. `start_campaign` refuses only when a campaign with that specific name already exists (not "any campaign exists"), and makes the new campaign active.
- R5. A new `list_campaigns` tool lists every saved campaign (name + a short preview) and marks which one is active.
- R6. A new `switch_campaign` tool sets a different saved campaign as active, throwing a clear error if the named campaign doesn't exist.
- R7. `delete_campaign` accepts an optional campaign name (defaulting to the active campaign) and clears the active pointer if the deleted campaign was the active one.

**Encounter logging**

- R8. `end_encounter`'s auto-generated log entry names defeated enemies (both tracked campaign NPCs and untracked monsters, using `monsterName` where available) in addition to XP and survivors.
- R9. The same log entry names any persisted-character party members who ended the encounter at 0 HP, distinct from the survivors list.

**BBEG tone checking**

- R10. `LoreBBEG` and `CampaignSeed` each carry an optional tone/genre tag drawn from a small, shared, closed vocabulary.
- R11. Every existing entry in `lore/bbegs.json` and `campaign-seeds.json` is tagged.
- R12. When `start_campaign` is called with `bbegOverride` and the override's tone differs from the seed's tone, the tool's response includes a warning noting the mismatch. This never blocks the call — `bbegOverride` remains unrestricted, per the existing deliberate flexibility.

## Scope Boundaries

- **Characters stay global, not scoped per campaign.** `characterStore.ts` has no campaign concept today and this plan doesn't add one — two active campaigns can reference (or collide on) the same character name. Flagged as a known limitation, not solved here.
- **Encounters aren't tagged with a campaign id.** `currentEncounter` is in-memory and orthogonal to which campaign is active. If a player switches the active campaign mid-encounter, `end_encounter` still logs into whatever's active at the moment it's called. Existing behavior, unchanged by this plan.
- **No tone-mismatch check for a seed's own default BBEG pairing** — only `bbegOverride` is checked, since the seed's default pairing is presumed already tonally coherent by whoever authored the seed.
- **Deferred to follow-up work:** locking/concurrency between two tool calls racing on the same campaign file (same open item already tracked in `ROADMAP.md`'s Cross-cutting section for characters); a `rename_campaign` tool; per-campaign backups.
- **Bundling considered and kept.** U1-U3, U4, and U5 are independently landable (see each unit's Dependencies) and were bundled into one plan by explicit choice, not oversight, since all three trace back to the same `ROADMAP.md` Campaign section reviewed together. An implementer may still land and ship them as separate commits/PRs in any order.
- **Tagging all 80 existing BBEG/seed entries (R11) was chosen over a lazy/partial tagging scheme** to keep the mismatch check's coverage consistent from day one — an override paired with an untagged BBEG or seed produces no warning at all (per R12), so partial tagging would silently under-warn rather than fail loudly. The vocabulary is kept small specifically to bound the manual-judgment cost this implies.

## Key Technical Decisions

- **Active-campaign pointer, not a required `name` argument everywhere.** Rather than adding a campaign-name parameter to all ~20 existing campaign tools, `campaignStore.ts`'s existing zero-arg exports `exists()`, `load()`, and `save(campaign)` keep their current signatures, and their call sites in `src/index.ts` (`src/index.ts:2561-3011`, per research) don't change at all. Internally, they resolve "the" campaign through a small new active-campaign pointer file. This mirrors the existing `currentEncounter` singleton pattern (`src/index.ts:1477`) but persists across process restarts, since campaign state (unlike combat) needs to survive a session boundary. `deleteStore()` has exactly one call site (`delete_campaign`), which U2 rewrites to take an optional name and call the new `deleteNamed` directly — `deleteStore()` is superseded, not preserved, and U1 doesn't need to keep it exported.
- **The legacy `data/campaign.json` is migrated lazily, inside `exists()`/`load()`, not as a separate step.** The first time either is called with no active pointer set, check for the legacy file before concluding "no active campaign": if it exists, migrate it into the new per-name store and set it active, then proceed. This guarantees the migration actually runs on the path a real deployed server hits, rather than depending on a separate script someone has to remember to run (see R3, U1).
- **Campaign identity is the slugified name, mirroring `characterStore.ts`.** `characterStore.ts` already solves "many named entities, one file each" via `slugify(name)` (rejects a collision-empty slug) and a per-entity file in a directory. `campaignStore.ts` adopts the identical shape (`data/campaigns/<slug>.json`) instead of inventing a new pattern.
- **`save(campaign)` always sets the active pointer to that campaign's name.** Every one of the ~20 unchanged call sites already round-trips a campaign object it just loaded (same name in, same name out), so this is a no-op for them. It only has a visible effect for `start_campaign` (new campaign becomes active) — `switch_campaign` sets the pointer directly without a save.
- **Tone mismatch is a soft warning, never a hard error.** Preserves `ROADMAP.md`'s explicit "deliberate, for flexibility" stance — the check adds information, not a restriction.
- **`LogEntry`'s shape (`{ timestamp, text }`) is unchanged.** Richer `end_encounter` content is composed into the existing free-text `text` field rather than adding structured fields to `LogEntry` — keeps `add_log_entry`'s public contract and every other `addLogEntry` caller untouched.

## High-Level Technical Design

How the unchanged zero-arg `load()`/`exists()`/`save()` calls resolve against the new active-campaign pointer:

```mermaid
flowchart TB
  A["load() / exists() called\n(existing call site, no changes)"] --> B{Active pointer set?}
  B -->|No| M{"legacy data/campaign.json\nexists?"}
  M -->|Yes| N["migrate it into\ndata/campaigns/&lt;slug&gt;.json,\nset it active"]
  N --> E
  M -->|No| C["throw 'No active campaign.\nStart one with start_campaign\nor switch_campaign.'"]
  B -->|Yes| D{"data/campaigns/&lt;slug&gt;.json\nexists for that name?"}
  D -->|No| C
  D -->|Yes| E["load/return that named campaign"]

  F["save(campaign) called\n(existing call site, no changes)"] --> G["write data/campaigns/&lt;slug(campaign.name)&gt;.json"]
  G --> H["set active pointer = campaign.name"]
```

## Implementation Units

### U1. Named, multi-campaign persistence in `campaignStore.ts`

**Goal:** Replace the single fixed-path store with a per-name store plus an active-campaign pointer, while keeping `exists()`/`load()`/`save(campaign)`'s existing zero-arg signatures working for every current call site.

**Requirements:** R1, R2, R3

**Dependencies:** none

**Files:** `src/campaignStore.ts`, `src/campaignStore.test.ts`

**Approach:** Add `slugify(name)` (mirror `src/characterStore.ts`'s implementation) and store each campaign at `data/campaigns/<slug>.json`. Add a small active-pointer helper (either a second tiny JSON file, e.g. `data/active-campaign.json` holding `{ name: string }`, or a sibling module `src/activeCampaignStore.ts` — either is fine as long as it's a single source of truth read by the existing exports). Keep `exists()` and `load()` as zero-arg functions that resolve the active name first, per the High-Level Technical Design flow — including the legacy-migration branch: if no active pointer is set, check for `data/campaign.json` before throwing, and if present, migrate it (write it to `data/campaigns/<slug(name)>.json`, set it active) before proceeding. `save(campaign)` writes the named file and updates the active pointer. `deleteStore()` is not carried forward as a zero-arg export — U2 replaces its only call site with `deleteNamed`. Add new named-access exports for U2/U3 to use: `existsNamed(name)`, `loadNamed(name)`, `deleteNamed(name)`, `list(): { name: string; currentSummary: string }[]`, `getActiveName(): string | null`, `setActive(name: string): void`.

**Patterns to follow:** `src/characterStore.ts`'s `slugify`/per-file/`listCharacters()` shape; `src/atomicWrite.ts`'s `atomicWriteFileSync` (already used by the current `save`) for both the campaign file and the active-pointer file.

**Test scenarios:**
- Saving two campaigns with different names both persist and can each be loaded back by name (`loadNamed`).
- `save()` on a freshly-created campaign makes it active; a subsequent zero-arg `load()` returns that campaign.
- `exists()`/`load()` with no active pointer set (fresh install) behaves like today's "no campaign found" case, with updated wording.
- `list()` returns every saved campaign's name and summary, including ones that aren't active.
- `setActive(name)` followed by zero-arg `load()` returns the newly-active campaign, not the previously active one.
- `deleteNamed(name)` on the active campaign's name, followed by zero-arg `exists()`, returns `false` (pointer cleared) — covers the U2 `delete_campaign` behavior at the store layer.
- Two campaigns whose names collide only after slugification (mirroring `characterStore.ts`'s existing slug-collision test) — confirm the same rejection behavior.
- A legacy `data/campaign.json` present with no active pointer set: a zero-arg `load()` call migrates it into `data/campaigns/<slug>.json`, sets it active, and returns its content unchanged; a second `load()` call afterward does not re-migrate or duplicate it.

**Verification:** `node --import tsx --test src/campaignStore.test.ts` passes with the rewritten multi-name test suite (replacing the current single-shared-file backup/restore approach with `characterStore.test.ts`-style per-test cleanup of only the names each test created).

### U2. `start_campaign` and `delete_campaign` name semantics

**Goal:** Update the two existing tool handlers whose behavior actually changes under multi-campaign support.

**Requirements:** R4, R7

**Dependencies:** U1

**Files:** `src/index.ts`

**Approach:** `start_campaign` (`src/index.ts:2510-2543`) drops the blanket `if (campaignExists())` refusal and instead checks `existsNamed(name)`, throwing `"A campaign named '<name>' already exists."` only on a real collision. `delete_campaign` (`src/index.ts:3041` per research) gains an optional `name` input; when omitted, resolve via `getActiveName()` (throwing the same "no active campaign" message as `load()` if none is set); delete that named file via `deleteNamed`, and if it was the active campaign, clear the pointer. Update both tools' registered `description`/`title` strings, which currently describe the old semantics ("Start a new campaign. Refuses if one already exists." / "Delete the current campaign and start a new one.") — leaving them stale would mislead any MCP client about the new name-scoped rules.

**Test scenarios:**
- Starting a second campaign with a different name succeeds while a first campaign is still saved (mirrors U1's store-level test, exercised through the tool-handler-equivalent logic).
- Starting a campaign whose name collides with an existing saved campaign throws the new, specific error message.
- `delete_campaign` with no `name` deletes the active campaign and clears the pointer.
- `delete_campaign` with an explicit `name` for a non-active saved campaign deletes it without touching the active pointer.
- `delete_campaign` with a `name` that doesn't exist throws a clear error.

**Verification:** Extend the existing `src/campaignStore.test.ts`-style mirrored-handler tests (per `CLAUDE.md`'s note that `index.ts` can't be imported directly in tests) to cover these two handlers' logic.

### U3. `list_campaigns` and `switch_campaign` tools

**Goal:** Expose U1's new named-access primitives as MCP tools.

**Requirements:** R5, R6

**Dependencies:** U1

**Files:** `src/index.ts`

**Approach:** `list_campaigns` takes no arguments and returns `campaignStore.list()`'s output plus which entry is active (from `getActiveName()`). `switch_campaign` takes `{ name: string }`, throws via the same "no campaign named X" pattern used elsewhere (e.g. `loadOrThrow`'s style in `characterStore.ts`) if `existsNamed(name)` is false, otherwise calls `setActive(name)` and returns the newly-active campaign's summary.

**Test scenarios:**
- `list_campaigns` with two saved campaigns returns both, correctly marking the active one.
- `list_campaigns` with zero saved campaigns returns an empty list (not an error).
- `switch_campaign` to an existing, non-active name changes what a subsequent `get_campaign` returns.
- `switch_campaign` to a nonexistent name throws and leaves the active pointer unchanged.

**Verification:** Mirrored-handler tests alongside U2's, in the same test file(s).

### U4. Richer `end_encounter` log entry

**Goal:** Extend the auto-generated log text to name defeated enemies and fallen party members.

**Requirements:** R8, R9

**Dependencies:** none (independent of U1-U3; can land before, after, or in parallel)

**Files:** `src/index.ts`, `src/encounterCampaignSync.test.ts`

**Approach:** In `end_encounter` (`src/index.ts:1940-2002`), compute two more name lists from `encounter.combatants` already in scope: fallen party members (`isPersistedCharacter && hp <= 0`, distinct from `survivingCharacters`), and *all* defeated enemies (`!isPersistedCharacter && hp <= 0`), not just the subset that match a tracked campaign NPC — using `monsterName` when a combatant has one, falling back to its combat label otherwise. Compose these into the existing single `addLogEntry` call's text, e.g. appending `Fallen: <names or "none">. Defeated: <names or "none">.` to the current `Encounter ended: ... Survivors: ...` sentence. No new fields on `LogEntry` itself (per the KTD above).

**Test scenarios:**
- An encounter where one party member and two enemies (one tracked NPC, one untracked monster) are all defeated: the resulting log text names all three groups correctly (survivors, fallen party member, defeated enemies including the untracked monster's `monsterName`).
- An encounter with no fallen party members: the log text says "Fallen: none" rather than omitting the clause.
- An encounter with no campaign active: `end_encounter` behaves exactly as it does today (no log entry attempted at all — this branch is unchanged).

**Verification:** Extend `src/encounterCampaignSync.test.ts`'s mirrored `end_encounter` logic with assertions on the composed log text, following its existing pattern of replicating handler logic directly.

### U5. BBEG/seed tone metadata and `bbegOverride` mismatch warning

**Goal:** Add a tone tag to BBEGs and seeds, tag every existing entry, and surface a soft warning on a mismatched `bbegOverride`.

**Requirements:** R10, R11, R12

**Dependencies:** none (independent of U1-U4)

**Files:** `src/lore.ts`, `src/campaignSeed.ts`, `lore/bbegs.json`, `campaign-seeds.json`, `src/index.ts`, `src/campaignSeed.test.ts`

**Approach:** Add `tone?: string` to `LoreBBEG` (`src/lore.ts:33-57`) and the module-local `CampaignSeed` interface (`src/campaignSeed.ts:14-22`), drawing from one small closed vocabulary shared by both (e.g. `gothic-horror`, `war-epic`, `whimsical`, `mystery`, `high-fantasy-adventure`, `grimdark`, `political-intrigue`, `cosmic-horror`) — exact vocabulary and per-entry values are a data-authoring pass over all 40 `lore/bbegs.json` entries and all 40 `campaign-seeds.json` entries (e.g. Lord Varnas Kell → `gothic-horror`, Wisp → `whimsical`, Skarde Frostreaver → `war-epic`; `blackthorns-secret` → `gothic-horror`, `festival-of-fools` → `whimsical`).

`loadCampaignSeed(id, bbegOverride?)` (`src/campaignSeed.ts:70-116`) today returns only `Omit<CampaignOptions, "name">` — no seed or BBEG object, so `start_campaign` currently has no way to read either side's tone. Add a new exported function in `src/campaignSeed.ts` (alongside `loadCampaignSeed`, using the same internal `findSeed`/`findBBEG` resolution) that returns just the two tone values needed for the comparison, e.g. `getSeedAndBBEGTone(id: string, bbegOverride?: string): { seedTone?: string; bbegTone?: string }`. In `start_campaign` (`src/index.ts:2528-2542`), when `seedId` is given, call this alongside the existing `loadCampaignSeed` call; if both tones are set and differ, append a `toneMismatch` note to the tool's JSON response rather than throwing.

**Test scenarios:**
- `bbegOverride` with a tone matching the seed's tone: response includes no mismatch warning.
- `bbegOverride` with a tone differing from the seed's tone: response includes a warning naming both tones, and the campaign is still created successfully (never blocked).
- A seed or BBEG missing a `tone` value: no warning is produced (nothing to compare), and campaign creation is unaffected.
- Every entry in `lore/bbegs.json` and `campaign-seeds.json` has a non-empty `tone` value from the defined vocabulary (a data-completeness test, not a behavioral one).

**Verification:** Extend `src/campaignSeed.test.ts`'s existing `bbegOverride` test (`src/campaignSeed.test.ts:58-65`) with the mismatch/no-mismatch cases; add the data-completeness test as a small standalone check.

## Risks & Dependencies

- **Data-authoring risk (U5):** tagging 80 existing entries (40 BBEGs + 40 seeds) with a consistent tone vocabulary is manual judgment work, not mechanical — inconsistent tagging would make the mismatch warning noisy or meaningless. Keep the vocabulary small (aim for 6-8 values) to bound inconsistency.
- **Legacy-file migration is now a spec'd requirement (R3), not just a risk** — see U1's Approach and test scenarios. The residual risk is narrower: confirm during implementation that the migration check only ever runs once per legacy file (the added U1 test scenario covers this), and decide how a colliding slug from a prior partial migration attempt should be handled (overwrite, skip, or error) if that case is hit in practice.
- **Test-suite concurrency:** per `CLAUDE.md`, `npm test` already runs at `--test-concurrency=1` because multiple test files touch the same `data/characters/` directory. The rewritten `campaignStore.test.ts` (U1) now touches a `data/campaigns/` directory too — keep campaign names unique across test files, same discipline already required for character names.
