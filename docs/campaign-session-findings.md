# Campaign Session Findings

Running log of DM-side friction and proposed fixes noticed while actually playing a campaign
through the MCP tools (not a structured dry-run audit -- see `dry-run-*.md` for those). Entries
are appended as they come up in session.

## [FIXED] `characterStore.test.ts` / `encounterCharacterSync.test.ts` / `campaignStore.test.ts` deleted real save data on `npm test`

**Observed, the hard way:** All three test files' `afterEach` hooks unconditionally deleted
storage that isn't test-scoped: the two character-store tests ran `fs.rmSync(charactersDir, {
recursive: true, force: true })` -- wiping the *entire* `data/characters/` directory, not just the
files each test created -- and `campaignStore.test.ts` ran `fs.rmSync(campaignFile, { force: true
})` against the single `data/campaign.json`, which (unlike characters) has no name to scope by at
all. Running `npm test` while a real character (`Bonan Barber`) and a real, actively-played
campaign (`The Frostreaver's Saga`) existed on disk deleted the campaign outright and would have
deleted the character too had the character-store fix not landed first. `data/` is gitignored
(runtime state, not source, per CLAUDE.md), so there was no git history to recover from -- the
campaign was reconstructed by replaying every `add_npc`/`add_log_entry` call from the session
transcript, which only worked because the conversation still had that history.

**Fix applied:**
- `characterStore.test.ts` / `encounterCharacterSync.test.ts`: track every character name each
  test creates in a local array, and in `afterEach` delete only `slugify(name).json` for those
  names, instead of nuking the whole directory.
- `campaignStore.test.ts`: since there's only ever one campaign file (no per-test name to scope
  by), back up whatever's at `data/campaign.json` in a `before()` hook (if anything), keep the
  existing per-test `afterEach` cleanup (several tests, e.g. "load throws when no campaign has
  been saved", depend on starting from an empty file), and restore the backup -- or remove the
  file if none existed -- in an `after()` hook once the suite finishes.

Verified: full `npm test` run (478 tests) leaves both `data/characters/bonan_barber.json` and
`data/campaign.json` (5 NPCs, 2 log entries, matching pre-test state) untouched.

**Residual risk (mitigated):** the `campaignStore.test.ts` fix is a snapshot/restore around the
whole file's test run, not per-test isolation like the character fix, so a crash between
`before()` and `after()` (`kill -9`, etc.) can still leave the suite's restore step unrun. To keep
that from silently losing data, the backup is written to `data/campaign.json.bak` on disk (via
`fs.renameSync`, restored the same way in `after()`) rather than held only in a JS variable -- a
mid-run crash leaves `campaign.json.bak` sitting next to the missing `campaign.json` instead of
losing the campaign outright; recover with `mv data/campaign.json.bak data/campaign.json`.

## `character_ability_check` has no skill-name input, so proficiency must be tracked by hand

**Observed:** Bonan Barber has `Survival` in his `proficiencies` list. Calling
`character_ability_check` with `ability: "wis"` for a Survival check still requires the caller
(the DM/model) to separately pass `proficient: true` -- there's no `skill` parameter on the tool
at all, and passing one (I tried `skill: "Survival"`) is silently accepted by the schema and does
nothing, since `character_ability_check`'s Zod schema has no such field. I initially forgot to
pass `proficient: true` and the check rolled without Bonan's proficiency bonus applied.

**Why it happens:** `src/index.ts`'s `character_ability_check` registration
(`inputSchema`, ~src/index.ts:410-456) only takes a raw `proficient: boolean` flag -- it never
reads the loaded `Character`'s own `proficiencies` array to derive that flag itself. This is
consistent with the rest of the tool (it's a thin wrapper over `character.rollAbilityCheck`), but
it pushes bookkeeping (matching a skill name to whether the character actually has it) onto every
caller, every time, with no error or warning if you get it wrong -- the call just silently rolls
unproficient.

**Proposed fix:** Add an optional `skill` string param to `character_ability_check`'s input
schema. When present, look up the character's `proficiencies` list (case-insensitive match against
the skill name) and use that to set `proficient` automatically, rather than trusting the caller to
compute and pass it. Keep the existing `proficient` boolean as an override for edge cases (e.g.
expertise, or a proficiency not modeled as a skill name string). Low risk, additive change --
doesn't touch `character.ts`'s `rollAbilityCheck` signature at all, just removes a footgun at the
`index.ts` wiring layer.

## `update_quest_status` can only change `status`, not `notes` -- and silently drops extra fields

**Observed:** After a quest's premise develops in play (new information the player's uncovered,
a shift in plan), there's no tool to update the quest's `notes` text -- `update_quest_status` only
takes `name` and `status`. I called it with an extra `notes` field expecting an
`updateNPC`/`updateLocation`-style partial update; the call succeeded (no validation error) but the
result shows the *original* notes unchanged -- the field was silently accepted by MCP's transport
layer and then dropped before ever reaching the tool's actual Zod schema/handler, the same
"unknown key ignored, not rejected" behavior as the `skill` param above. No error told me the
update didn't happen.

**Why it happens:** `Campaign`'s `updateNPC`/`updateLocation` (per `src/campaign.ts`, per
CLAUDE.md) explicitly support partial updates that only apply *defined* keys -- but quests don't
have an equivalent `updateQuest` method or tool; `update_quest_status` in `src/index.ts` is
status-only by design.

**Proposed fix:** Either (a) add a `notes` param to `update_quest_status` (or a separate
`update_quest_notes` tool) mirroring `updateNPC`/`updateLocation`'s defined-keys-only partial
update pattern, so quest notes can evolve without re-adding the whole quest, or (b) if this is
intentionally out of scope for now, have the tool schema reject unknown properties (Zod's
`.strict()`) across the board so a caller gets a validation error instead of a silent no-op --
that second part would also have caught the `skill` param issue above for free.
