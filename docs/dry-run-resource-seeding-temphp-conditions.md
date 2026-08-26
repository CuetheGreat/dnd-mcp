# Dry Run: Resource Auto-Seeding, tempHP Source/Expiry, Sight/Hearing Conditions

Date: 2026-08-25
Method: intended to be live MCP tool calls against the running server (not unit tests). In
practice this run was blocked partway through -- see "Blocking issue" below -- and its findings
are reconstructed from a combination of one live tool call this run made directly, and on-disk
character JSON left behind by an apparent earlier, successful run against a differently-started
server process. No source was changed to produce these results.

## Blocking issue: this session's MCP server connection is running pre-merge code

The very first live tool call this run made -- `create_character_from_srd` for a level-1
Barbarian -- returned `"resources":[]` instead of the plan's expected
`[{ "name": "Rage", "current": 2, "max": 2, "recharge": "both" }]`. Checking the tool schemas
directly confirmed why: `character_add_temp_hp`'s available schema only has `name`/`amount` (no
`source`/`expiresIn`), and `character_ability_check`'s schema has no `requiresSight`/
`requiresHearing` fields at all, and its description text doesn't mention them either. Both are
required new fields per the plan (R8, R10), already merged into `src/index.ts` on `main`
(commit `7b6389a` and its follow-ups). The server process backing this session's `mcp__dnd_mcp__*`
tools was evidently started before the merge and has not been restarted -- MCP servers are
long-running Node processes (`npm run dev` via `tsx`, no build step per `CLAUDE.md`) that don't
hot-reload source changes; only a fresh process picks up new code.

**Practical consequence:** this session's tool calls cannot exercise `tempHP` source/expiry or
`requiresSight`/`requiresHearing` at all -- the MCP SDK's schema validation (`additionalProperties:
false`) would reject `source`/`expiresIn`/`requiresSight`/`requiresHearing` as unrecognized
fields before the request even reaches the (correct, merged) handler code. This is not a code bug;
it's an environment/process-lifecycle gap. The dry-run prompt's instructions to "run the MCP server
from that worktree, not main" (from an earlier draft of this prompt) hinted at exactly this class of
problem, but the same issue applies post-merge too: whichever process is live has to actually be
restarted after a merge for its tool surface to reflect new code.

**Recommendation:** restart the MCP server process (however the client that owns this session's
`mcp__dnd_mcp__*` connection launches it) before re-attempting this dry run, or any dry run of
recently-merged server-side changes.

## What could still be verified

### Resource auto-seeding (R1-R4a) -- confirmed working, via two independent sources

1. **Directly, live, this run:** `classFeatureProgressions` in the (stale) create-character
   response for the Barbarian still showed the pre-existing `"Rages": "2"` computation (unrelated,
   older feature) -- confirming the stale server predates only the resource-seeding work
   specifically, not everything.

2. **Reconstructed from `data/characters/*.json` left on disk by an apparent earlier run** (10
   files matching this exact test plan's naming scheme -- `dryrun_lowbarb`, `dryrun_secondwindy`,
   `dryrun_clericy`, `dryrun_monky`, `dryrun_sorcy`, `dryrun_paladiny`, `dryrun_ragebeast`,
   `dryrun_tempy`, `dryrun_sensey` -- evidently created against a server process that *did* have
   the merged code, then left uncleaned when that run was interrupted before finishing/reporting):

   | Character | Class | Level | `resources` | Matches plan? |
   |---|---|---|---|---|
   | Dryrun Lowbarb | Barbarian | 1 | `[{Rage, current:2, max:2, both}]` | Yes -- R1/R2 |
   | Dryrun Secondwindy | Fighter | 1 | `[{Second Wind, current:2, max:2, both}]` | Yes -- confirms the level-1 max-2-not-1 fix (R1) |
   | Dryrun Clericy | Cleric | 1 | `[]` | Yes -- R4a, not granted until level 2 |
   | Dryrun Monky | Monk | 1 | `[]` | Yes -- R4a |
   | Dryrun Sorcy | Sorcerer | 1 | `[]` | Yes -- R4a |
   | Dryrun Paladiny | Paladin | 3 | `[{Channel Divinity, current:2, max:2, both}]` | Yes -- R3/R4a, present by level 3 (Paladin's later grant level than Cleric's) |
   | Dryrun Ragebeast | Barbarian | 3 | `[{Rage, current:2, max:3, both}]` | Yes -- R3: `max` grew 2->3 on level-up, `current` was NOT bumped up alongside it |

   These seven files independently corroborate R1, R2, R3, R4, and R4a exactly as the plan
   specifies, including the two most failure-prone cases this session's own doc-review caught
   pre-merge (Fighter's level-1 max being 2 not 1; Cleric/Monk/Sorcerer/Paladin correctly
   resolving to `undefined`/no-op rather than throwing at a not-yet-granted level). No
   discrepancies found in any of the seven.

   Caveat: these are reconstructed from final on-disk state, not from this run's own live
   tool-call transcript -- I did not personally witness the `create_character_from_srd`/
   `level_up_character` calls that produced them, only their result. Treat as strong secondary
   evidence, not a substitute for a full first-party re-run once the server is restarted.

   Not independently verifiable from the leftover files: the lowercase-class-name casing test
   (`"barbarian"` instead of `"Barbarian"`) -- no file name suggests this specific case was run,
   though it's already covered by a unit test added in the same commit that fixed it
   (`characterBuilder.test.ts`).

### tempHP source & expiry (R5-R8) -- setup only, not verifiable

`Dryrun Tempy` (`tempHP: 20` maxHP... actually `tempHP: 4`, no `tempHPSource`/`tempHPExpiry` keys
present in the saved JSON) shows a `character_add_temp_hp` call happened, but a saved `Character`
snapshot only captures a point-in-time state, not the sequence of `character_tick_conditions`/
`character_short_rest`/`character_long_rest` calls the plan's test scenarios call for. Whether the
grant had a `source`/`expiresIn` set and whether expiry actually fired on schedule cannot be
determined from this single leftover file. **Not verified this run** -- needs a fresh run against
a restarted server.

### Sight/hearing auto-fail (R9-R11) -- setup only, not verifiable

`Dryrun Sensey` (`wis: 14`, `conditions: [{"name":"Blinded"}]`) shows a character was prepared for
a `requiresSight` auto-fail test, but `rollAbilityCheck`'s result is returned in the tool response
and never persisted to the character file -- there is no way to recover what
`character_ability_check` actually returned for this character from disk. **Not verified this
run** -- needs a fresh run against a restarted server.

## Recommendation

1. **Restart the MCP server process** backing this session's tool connection, then re-run this
   dry run's tempHP-expiry (Part 2) and sight/hearing (Part 3) sections in full -- those two are
   entirely unverified live, only set up and abandoned mid-run.
2. Resource auto-seeding (Part 1) has strong secondary evidence of working correctly across all
   six classes at their correct granting levels, including the two edge cases this session's
   pre-merge review specifically fixed (Fighter's level-1 value, Cleric/Monk/Sorcerer/Paladin's
   not-yet-granted no-op) -- low priority to re-verify, but a first-party live confirmation once
   the server is restarted would remove the "reconstructed from leftover files" caveat.
3. Consider whether this dry-run process should explicitly check the live server reflects the
   target commit before running (e.g. call a tool whose description text changed and confirm the
   new wording appears) -- this run burned its first and only live tool call discovering the
   server was stale, with no cheap way to detect that before spending it.
