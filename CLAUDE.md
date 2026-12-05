# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install       # install dependencies
npm run dev       # run the server directly from source via tsx (no build step)
npm test          # run the dice mechanics test suite (node:test via tsx)
npm run build     # type-check + compile src/ -> dist/
npm start         # run the compiled server (dist/index.js)
```

Run a single test file directly (faster than the full `npm test` glob):

```bash
node --import tsx --test src/dice.test.ts
```

**Never run `node --test src` (directory form) or `node --test` with no args.** Node's test runner directory discovery in this environment also picks up `index.ts`, which calls `server.connect(transport)` on a `StdioServerTransport` — that opens stdin and hangs forever with no output, since it's waiting for MCP protocol messages, not test input. Always target test files explicitly (a specific file path or the `src/**/*.test.ts` glob used by `npm test`).

`npm test` runs with `--test-concurrency=1`. Several test files (`characterStore.test.ts`, `encounterCharacterSync.test.ts`) exercise real file I/O against the same `data/characters/` directory `characterStore.ts` writes to; Node's test runner otherwise runs test *files* in parallel by default, which caused real, intermittent cross-file races (one file's cleanup deleting another's in-progress data). If you add another test file that touches `data/characters/`, keep character names unique across files rather than relying on concurrency alone.

## Architecture

This is an MCP (Model Context Protocol) server built on `@modelcontextprotocol/sdk`, communicating over stdio. Pure game logic and MCP wiring are split along a hard boundary — logic files never import MCP/transport code, and `index.ts` holds no rolling or rules logic of its own:

- **`src/dice.ts`** — pure dice mechanics (notation parsing, rolling, advantage/disadvantage, DC checks). No MCP/transport imports. This is what `dice.test.ts` exercises directly, without spinning up a server.
- **`src/character.ts`** — a stateful `Character` class (ability scores, HP/AC/proficiency bonus, death saves, XP) whose methods (`rollAbilityCheck`, `attack`, `takeDamage`, `heal`, `rollDeathSave`, ...) wrap `dice.ts`'s functions using the character's own stored modifiers, so callers don't pass a flat modifier by hand every time. No MCP/transport imports; exercised directly by `character.test.ts`.
- **`src/characterStore.ts`** — file-backed persistence for `Character`s. Saves/loads a `Character` as JSON under `data/characters/` (gitignored, like `dist/` — runtime state, not source), keyed by a slugified name. `slugify` rejects a name that would collapse to an empty slug; it does not detect collisions ("Bob"/"bob" share a file), so callers check `exists()` before creating, as `create_character` does. `loadOrThrow` is the shared "load or throw a clear error" helper `index.ts`'s character tools use.
- **`src/encounter.ts`** — a stateful `Encounter` class (turn order, per-combatant hp, XP) for tracking a single active combat. Deliberately storage-agnostic — no `characterStore` import, no knowledge of whether a combatant is a persisted `Character` or an ad-hoc monster. That resolution (loading a persisted character's real hp/ac/dex modifier, or using caller-supplied values for an ad-hoc combatant) lives in `encounterService.ts`. The class itself is storage-agnostic too: `toJSON`/`fromJSON` produce and restore a snapshot, which `encounterService.ts` writes to `data/active-encounter.json`.
- **`src/encounterService.ts`** — orchestration between `index.ts` and `Encounter`: resolving `start_encounter` input into combatants (persisted character, SRD monster, or ad-hoc), the one-active-encounter and delete-character guards, and `end_encounter`'s XP split. Imports `characterStore`/`srd` directly (unlike `encounter.ts`), but no MCP/transport code, so `encounterService.test.ts` covers it without a server. Holds `encounterAttack` (one attack or one target's save resolved entirely in the tracker: AC/conditions from the target combatant, a monster's to-hit/damage/DC from its SRD stat block, damage applied through `applyEncounterDamage`) and the encounter snapshot (`saveEncounterSnapshot`/`loadEncounterSnapshot`; `index.ts` restores it at startup and its `registerTool` wrapper re-saves after any call that changed the encounter). Also holds the encounter tools' handler logic (`applyEncounterDamage`, `healInEncounter`, `endTurn`, the `syncEncounter*` helpers, end_encounter's NPC/log step), so tests import the real code instead of copying it.
- **`src/party.ts`** — the `partyMembers` roster logic (`resolvePartyCharacters`, party rests, start_encounter's `includeParty`, party levels for difficulty), for the same reason.
- **`src/srd.ts`** — read-only lookups (`findMonster`/`findEquipment`/`findMagicItem`) against the D&D 5e SRD data cached under `srd/` (committed to git, unlike `data/` — static reference data, not runtime state). No MCP/transport imports, no network access at runtime.
- **`src/catalog.ts`** — the single router behind `srd_lookup`/`srd_list`/`lore_list`/`lore_find`: maps a category plus ruleset (2024 by default where cached) or a lore kind onto the existing `srd.ts`/`srd2024.ts`/`lore.ts`/`campaignSeed.ts` functions, so a new category is one table row, not a new tool. A monster comes back as `srd.ts`'s `monsterStatBlock` (compact, attacks with to-hit/damage/DC) unless `detail: "full"`.
- **`src/summary.ts`** — one-line readable summaries of results (`d20 14 + 5 = 19 vs AC 15 → hit, 7 (1d8+3: [4] + 3) damage`, `Goblin: 3/7 HP, bloodied`). `index.ts`'s `reply(line, data)` sends the line as the first content block, then the JSON, for every roll and state-changing combat tool, so the DM can show the player real numbers. Distinct from `flavor.ts`, which suggests narration.
- **`src/lore.ts`** — read-only lookups against a hand-authored narrative content library under `lore/` (also committed, like `srd/`): NPCs, locations, and quest hooks the AI can draw from when the story needs one, distinct from the *live* record of what's actually happened in a given campaign. A `LoreNPC` can carry an optional `statBlock` referencing an `srd.ts` monster index (e.g. `"commoner"`) for when it needs mechanical stats, rather than duplicating hp/ac data into `lore/`.
- **`src/campaign.ts`** — a stateful `Campaign` class: the live, evolving record of one specific playthrough (an overwritten `currentSummary`, tracked `quests`/`npcs`/`locations`, and an append-only, self-timestamping `log`). Unlike `lore.ts`'s reusable pool, this is what actually happened -- an NPC pulled in from `lore.ts` gets its own live record here via `addNPC`, evolving independently of its (untouched) library template. `updateNPC`/`updateLocation` only apply keys with *defined* values from their `updates` object, so an untouched optional field from a tool call (`undefined`, not absent) can't blank out an existing value.
- **`src/campaignStore.ts`** — file-backed persistence for campaigns, keyed by slugified name under `data/campaigns/` (mirrors `characterStore.ts`'s one-file-per-name pattern, unlike the old single fixed-path file). Exactly one campaign is "active" at a time, tracked by a small pointer file (`data/active-campaign.json`) so every existing zero-arg `exists()`/`load()` call site keeps working unchanged. A legacy single `data/campaign.json` (this store's shape before multi-campaign support) is migrated in automatically, exactly once, the first time any read entry point (`exists()`/`load()`/`existsNamed()`/`getActiveName()`/`list()`) resolves state -- not gated behind just one of them, so no caller can observe a false "nothing exists" result while an unmigrated legacy file is still on disk.
- **`src/campaignSeed.ts`** — reads the hand-authored `campaign-seeds.json` gallery (committed, like `lore/`/`srd/`): several campaign premises (setting, central conflict, a default `lore/bbegs.json` antagonist), each as a `CampaignOptions`-shaped starting point. `start_campaign` seeds a fresh `Campaign` from the seed named by `seedId` (optionally with `bbegOverride`); omitting `seedId` starts blank. Distinct from `lore.ts` again: a seed is a whole premise for one campaign, not a pool of interchangeable pieces.
- **`src/paths.ts`** — `dataDir`, the root of all runtime state (`data/` by default; `DND_MCP_DATA_DIR` overrides it, e.g. for a packaged install or a throwaway smoke-test folder). Both stores build their paths from it.
- **`src/toolMeta.ts`** — MCP tool annotations (`readOnlyHint`/`destructiveHint`/`idempotentHint`) derived from tool-name conventions, plus the `ALWAYS_LOAD` set. `index.ts` wraps `server.registerTool` once so every registration picks these up; a new tool gets correct hints by following the naming conventions (`get_`/`list_`/`lookup_` read-only, `delete_`/`remove_` destructive, `update_`/`set_` idempotent).
- **`src/index.ts`** — the MCP wiring layer only. Registers each tool via `registerTool` (name, Zod `inputSchema`, handler returning `{ content: [{ type: "text", ... }] }`), then connects a `StdioServerTransport`. Holds no rolling/rules logic itself.

`scripts/fetchSrd.ts` is a separate category from `src/`: a one-time developer tool (`npm run fetch-srd`) that fetches SRD data from the live `dnd5eapi.co` API and writes it to `srd/`. It's outside `tsconfig.json`'s `include`, so it's never part of the `tsc` build or `dist/`, and it never runs at server runtime — only when a developer explicitly wants to resync the cache.

When adding a new mechanic (e.g. saving throws with conditions, damage rolls with resistance), implement and test it in `dice.ts` (or `character.ts`, for anything that depends on a character's persistent state) first, then expose it as a thin tool registration in `index.ts`. Keep that separation — it's what makes the logic testable without an MCP client.

### Module resolution

The project uses `"module": "NodeNext"` with `"type": "module"` in package.json. Relative imports between source files must use `.js` extensions (e.g. `import { rollDie } from "./dice.js"`) even though the source files are `.ts` — this is standard NodeNext/ESM convention and is what lets both `tsc` (compiling to `dist/`) and `tsx` (running `src/` directly) resolve the same import specifiers correctly.

### Dice notation

`parseNotation`/`rollNotation` in `dice.ts` support standard `NdM[+/-K]` notation (count 1-100, sides 2-1000) via a single regex (`NOTATION_RE`). `rollD20` is a separate path specifically for d20 mechanics (advantage/disadvantage, critical hit/miss detection) rather than being generalized into the NdM parser, since 5e's advantage/disadvantage rule (roll twice, keep one) doesn't generalize to arbitrary dice pools.
