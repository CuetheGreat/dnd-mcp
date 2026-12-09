# dnd_mcp repository UX audit (player + AI-DM perspectives)

Method: read README.md, CLAUDE.md, AGENTS.md (a Codex-facing copy of CLAUDE.md's commands and architecture, no persona content, so no contradictions with dm-persona.md), ROADMAP.md, docs/dry-run-*.md headings and recommendations,, dm-persona.md, .claude/skills/dm/*, docs/ (plans, ideation, findings), src/index.ts, src/flavor.ts. Also ran a throwaway MCP client (SDK `StdioClientTransport` spawning `npx tsx src/index.ts`, script kept in the scratchpad, not the repo). It called `listTools` and a set of read-only tools against the live `data/` state. All sizes and response shapes below come from that probe unless a file:line is cited. `npm test` was NOT run, because some test files touch real `data/` (see docs/campaign-session-findings.md:7-40).

Source links use repo-relative paths (root: /Users/clay/Projects/dnd_mcp). "probe" means the live MCP client run on 2026-12-05.

## Onboarding: install, configure, first session

### Takeaway
Installing is a standard `npm install && npm run build`, but the README never says how to register the server with Claude Desktop or Claude Code. It also documents 44 of 103 tools and points at a campaign file path that no longer exists. The DM persona is reachable only through a Claude Code project skill, so a Claude Desktop player gets the server instructions but not Ael.

### Cited Findings
- The README's "Development" section lists `npm install / dev / test / build / start / fetch-srd` and nothing else. It gives no MCP client config snippet (Claude Desktop `claude_desktop_config.json`, `claude mcp add`, or `.mcp.json`) and no "how to start playing" step. — [README.md:61-70](README.md)
- The repo has no `.mcp.json`. The working local registration lives in the user-level `~/.claude.json` (project-scoped `mcpServers.dnd_mcp = {type: stdio, command: node, args: [/Users/clay/Projects/dnd_mcp/dist/index.js]}`). A new user would have to work that out themselves, and it runs the compiled `dist/`, so every source change needs `npm run build` plus a client reconnect. — [~/.claude.json (local config, not in repo)]; [package.json:8-13](package.json)
- A recorded dry run was blocked because the live MCP process was running pre-merge code: new schema fields were rejected by validation, since "MCP servers are long-running Node processes ... that don't hot-reload source changes". — [docs/dry-run-resource-seeding-temphp-conditions.md:10-36](docs/dry-run-resource-seeding-temphp-conditions.md)
- Observation from this audit session (not from the repo): the dnd_mcp tool list attached to the auditing agent's own session had 102 tools and no `encounter_set_zone`, while source registers 103. The connected server was one tool behind source. — auditing session's deferred tool list vs [src/index.ts:1615](src/index.ts)
- A tool rename is "a wire-contract rename -- an already-connected client ... needs to reconnect to see the new tool name". So reconnects are a known part of the workflow, and the README doesn't mention them. — [docs/campaign-session-findings.md:94-97](docs/campaign-session-findings.md)
- The README says the campaign is "persisted to `data/campaign.json`". The code now uses multi-campaign storage under `data/campaigns/` with an `active-campaign.json` pointer (legacy file migrated). — [README.md:50](README.md); [CLAUDE.md "campaignStore.ts" bullet](CLAUDE.md)
- The README names 44 tools in backticks across its bullets (README.md:7-59). The server registers 103. Undocumented areas include conditions, resources, inventory, rests, level-up, loot, shops (`buy_item`/`sell_item`), all 2024 SRD lookups, multi-campaign, party roster, zones, and difficulty. — [README.md:5-59](README.md); probe `count 103`; [src/index.ts registerTool sites 137-2662](src/index.ts)
- The README mentions `campaign-seeds.json`, while CLAUDE.md calls the file `campaign-seed.json` (singular) and documents `src/campaignSeed.ts` as reading a single premise with a `useSeed: false` flag. The current tools are `list_campaign_seeds`/`get_random_campaign_seed`/`start_campaign(seedId)`, so CLAUDE.md's description is stale. — [README.md:50-53](README.md); [CLAUDE.md "campaignSeed.ts" bullet](CLAUDE.md); [src/index.ts:2160,2177,2649](src/index.ts)
- The Ael persona loads through the `dm` skill, which says "Read `dm-persona.md` at the root of this repository". That depends on a Claude Code project skill and on file-read access to the repo. — [.claude/skills/dm/SKILL.md:8](.claude/skills/dm/SKILL.md)
- The server declares only the `tools` capability (`{"tools":{"listChanged":true}}`). There is no MCP prompt that could deliver the persona to Claude Desktop or other clients. — probe `caps`
- The persona's subagent mechanics (companion voicing, adversary) are flagged in the repo's own open questions as "a host-app capability ... In a host without that capability, neither mechanism is followable as written, with no fallback described." — [docs/dm-persona-open-questions.md:7-9](docs/dm-persona-open-questions.md)
- First-session flow according to the skill: call `get_campaign`, and offer `start_campaign` if none exists. Then the persona's SESSION START asks the player about darkness, lethality and hard limits, logs the answer, and carries it verbatim in every summary rewrite. — [.claude/skills/dm/SKILL.md:10-12](.claude/skills/dm/SKILL.md); [dm-persona.md:55](dm-persona.md)
- Character creation has two paths: hand-built `create_character` (name, scores, HP, AC) or `create_character_from_srd` (2024 species/class/background). `ability_score_generator` rolls one 4d6-drop-lowest score per call. — [src/index.ts:237,287,341](src/index.ts)

### Inferences
- A brand-new player needs roughly six steps the README omits: build, register the MCP server in their client, restart the client, invoke `/dm` (Claude Code only), answer the stakes question, and create a character. Only the build step is documented.
- Claude Desktop users get the server `instructions` (pacing and dialogue rules) but none of the persona's style, skill table, companion or adversary guidance. That splits the experience in two depending on the host.

### Gaps
- I did not test an actual Claude Desktop install. Whether `dist/` is committed or must be built is inferred from `.gitignore` per CLAUDE.md, not verified.

## Tool surface: count, overlap, description length, context cost, missing composites

### Takeaway
There are 103 tools. Their schemas cost about 76.6K characters, roughly 19-22K tokens, before any conversation starts. There are real overlap traps (2014 vs 2024 lookups, character_* vs encounter_* damage, list vs find). The most common DM action, resolving an attack in combat, takes 3-5 tool calls because no tool resolves attack, damage and turn advance together, and there is no monster-attack tool at all.

### Cited Findings
- Tool count: 103 (`grep -c registerTool(` on src/index.ts, confirmed by `listTools`). The task brief's "~150" is an overestimate. — probe; [src/index.ts](src/index.ts)
- Full `listTools` JSON is 76,586 characters. A chars/3.5 heuristic gives about 21.9K tokens, and chars/4 gives about 19K. Descriptions alone are 20,355 characters. Server instructions add 2,167 characters. — probe
- Largest tool definitions (total JSON chars): `character_ability_check` 2,927; `create_character_from_srd` 2,847; `start_encounter` 2,686; `character_attack` 2,470; `level_up_character` 2,287; `character_add_item` 2,092. Longest descriptions: `get_campaign` 955 chars, `character_set_persona` 896, `generate_loot` 750, `check_damage_type` 698, `start_campaign` 683, `encounter_set_zone` 612, `next_turn` (about 700, see [src/index.ts:1478-1479](src/index.ts)). — probe
- Descriptions often explain implementation details. For example, `next_turn` says "For a persisted character, this calls Character.tickConditions() and saves the result"; `get_campaign` explains dedupe of case-only variants. — [src/index.ts:1479](src/index.ts); [src/index.ts:2233](src/index.ts)
- 0 tools declare `annotations` (no readOnlyHint, destructiveHint, idempotentHint), even for destructive `delete_campaign`/`delete_character`/`trim_log`/`discard_encounter`. 0 declare `outputSchema`. — probe `withOutputSchema 0 withAnnotations 0`
- Overlap trap, 2014 vs 2024 SRD: `lookup_equipment` and `lookup_magic_item` (2014, "D&D 5e SRD") sit beside `lookup_weapon`, `lookup_gear` and `lookup_magic_item_2024` (2024). The ROADMAP admits "both exist and nothing steers which one gets used". `lookup_monster` is 2014-only, while class/species/spell are 2024-only. — [src/index.ts:1764-1808,1967-2037](src/index.ts); [ROADMAP.md:28](ROADMAP.md)
- Overlap trap, damage/heal/conditions are duplicated across `character_take_damage`/`character_heal`/`character_add_condition` and `encounter_apply_damage`/`encounter_heal`/`encounter_add_condition`. `saveAndSync` keeps them consistent ("Every character_* tool saves through this"), but the model still has to choose. The encounter variants are the only option for ad-hoc monsters. — [src/index.ts:100-104](src/index.ts); [src/index.ts:737,764,814,1499,1527,1551](src/index.ts)
- Overlap trap, list vs find vs lore vs campaign: `list_npcs`/`find_npc` read the authored library, while `add_npc`/`update_npc` touch the live campaign. Same split for locations. The names don't signal library vs live record. — [src/index.ts:2052-2158 vs 2385-2647](src/index.ts); [CLAUDE.md lore.ts/campaign.ts bullets](CLAUDE.md)
- Lists are unpaginated. `list_npcs` returned 32,641 characters (about 9K tokens) in one call. — probe
- Five small `list_*` tools (`list_classes`, `list_species`, `list_feats`, `list_weapons`, `list_conditions`) cost about 270 characters each in schema, could be enum hints or one `list_srd(category)`, and each adds a decision point. — probe bottom5
- Composite gap, player attack: `character_attack` requires `targetAC` even when `targetName` is given. `targetName` resolves only the target's conditions, not its AC, and damage is not applied. The code comment says so: "applying resulting damage to whoever got hit is a separate take_damage call". A player attack is therefore `character_attack` → `encounter_apply_damage` → (`next_turn`), with the AC copied by hand from `get_encounter`/`lookup_monster`. — [src/index.ts:648,678-683,708-720](src/index.ts)
- Composite gap, monster turn: no tool resolves an SRD monster's action. The model has to `lookup_monster` (about 1.8K chars for a goblin), pick an action, `roll_check`, `roll_damage`, `encounter_apply_damage`, then `next_turn`. That's 4-6 calls per monster turn. — probe; [src/index.ts:181,210,1499,1475](src/index.ts)
- `withinFiveFeet` defaults to false "since nothing else here tracks range". The newer `encounter_set_zone` adds DM-declared melee/near/far zones but does not feed `withinFiveFeet`. — [src/index.ts:685-690](src/index.ts); [docs/plans/2026-08-30-003-feat-encounter-zone-positioning-plan.md](docs/plans/2026-08-30-003-feat-encounter-zone-positioning-plan.md)
- Spellcasting (slots, save DC, concentration) is unmodeled, and `lookup_spell` is lookup-only. Casters force manual bookkeeping. — [ROADMAP.md:9](ROADMAP.md)
- Strong points: `start_encounter` resolves SRD monsters (`monster: "Goblin"` auto-fills hp/ac/xp/initiative) and `includeParty` auto-adds the roster. `end_encounter` auto-awards XP and writes a baseline log entry. `party_short_rest`/`party_long_rest` cover the party in one call. `character_ability_check` derives proficiency from `skill`. — [src/index.ts:1420-1440,1681-1690,998,1011,559-563](src/index.ts)
- Ability enum is `str|dex|...`. Passing `"wisdom"` fails with "Invalid enum value. Expected 'str' | 'dex' | ...". The persona's skill table uses "STR/DEX/WIS" column headings, which nudges toward the right short form. — probe; [src/index.ts:481](src/index.ts); [dm-persona.md:28-47](dm-persona.md)

### Inferences
- About 20K tokens of tool schema loads into every turn (unless the host defers tools). Most of it is SRD/lore/admin surface that's rarely used mid-scene. Consolidating 2014/2024 lookups into one `lookup(kind, name, ruleset?)` and folding `list_*` into it could plausibly cut 15-25 tools. This is an estimate, not measured.
- A `resolve_attack(attacker, target, action)` that reads AC and conditions from the encounter, applies damage, and returns a narratable line would remove the most frequent multi-call chain and the hand-copied-AC error class.
- Missing annotations means hosts can't auto-approve read-only lookups or warn before deletes. That's a permission-prompt and safety UX cost.

### Gaps
- Actual token counts weren't measured with a tokenizer. They're character-heuristic estimates only.
- I couldn't observe how often the model picks the wrong overlap variant in practice. No session transcripts are in the repo.

## Tool responses: shape, errors, flavor

### Takeaway
Every response is a single minified JSON text block (`json()` helper). Roll tools add a one-line `flavor` string that's actually useful for narration. SRD lookups pass through raw API JSON with URLs and nested refs. Errors are thrown as plain `Error` messages, surfaced as `isError: true`, and are mostly clear but not always actionable.

### Cited Findings
- All tools return `{content:[{type:"text", text: JSON.stringify(value)}]}`. There's no human-readable summary and no `structuredContent`. — [src/index.ts:93-96](src/index.ts)
- Example `roll 2d6+3` → `{"notation":"2d6+3","rolls":[1,4],"modifier":3,"total":8,"flavor":"Below average, and it shows."}`. Example `roll_check` → nested `roll` object plus `success` and `"flavor":"It clears the mark comfortably."` — probe
- Flavor exists for 7 roll paths: roll, roll_d20, roll_check, roll_damage, character_ability_check, character_attack, character_death_save. — [src/index.ts:148,176,205,232,634,732,808](src/index.ts)
- `flavor.ts` sorts results into five tiers. Target-number rolls use margin thresholds (±5 strong, ±10 critical, nat 20/1 shifts tier but never changes success), and free rolls use percentile of possible range. It picks phrasing via `uniformPick`. — [src/flavor.ts:1-60](src/flavor.ts); exports at [src/flavor.ts:530-593](src/flavor.ts)
- `encounter_apply_damage`, `next_turn`, `start_encounter`, `end_encounter` and campaign writes have no flavor or narration hints. They return raw state (combatant objects, `version`, `upcoming`). — [src/index.ts:1440-1525](src/index.ts)
- `lookup_monster` returns the raw dnd5eapi document, including `"url":"/api/2014/equipment/leather-armor"` refs: 1,777 chars for a goblin. `lookup_spell` (Open5e) is 2,435 chars and includes publisher/permalink metadata. `lookup_class("fighter")` is 10,337 chars. — probe
- Fuzzy matching works: `lookup_monster("goblinn")` returned Goblin (via `src/fuzzyMatch.ts`). — probe; [src/fuzzyMatch.ts](src/fuzzyMatch.ts)
- Error examples: `get_encounter` with none active → "No encounter is currently active." `get_character("nobody-xyz")` → `Character "nobody-xyz" does not exist.` (no did-you-mean, unlike SRD lookups). `roll("d20+banana")` → `Invalid dice notation: "d20+banana"`. `start_encounter([])` → "Encounter requires at least one combatant." Zod errors come back as `MCP error -32602: Input validation error ...`. — probe
- `.strict()` was added to every inputSchema after silent-drop bugs, so unknown keys now error instead of being ignored. — [docs/campaign-session-findings.md:98-104](docs/campaign-session-findings.md)

### Inferences
- Raw SRD JSON wastes context and makes the model do the extraction. A trimmed stat-block summary (AC, HP, attacks with to-hit and damage) would serve both narration and the missing monster-attack path.
- The character-not-found error could reuse `fuzzyMatch` to suggest names, the way SRD lookups already do. That would avoid a `list_characters` round trip.

### Gaps
- I didn't sample every mutating tool's response. Write tools were deliberately not called to avoid changing the user's real campaign data.

## Session flow: start, recap, combat loop, rests, level-up, ending

### Takeaway
Session start is well covered: three separate places say to call `get_campaign`, and it returns a party roster. But that one call returned about 35.6K chars (roughly 10K tokens) for a real campaign. There's no dedicated recap or "previously on" tool, no session-end tool, and the active encounter is lost on server restart. Continuity relies on the model rewriting a 5K-char summary by hand.

### Cited Findings
- "Call get_campaign first" appears in server instructions, in the tool description, and in the skill. — [src/index.ts:113-116](src/index.ts); [src/index.ts:2233](src/index.ts); [.claude/skills/dm/SKILL.md:10](.claude/skills/dm/SKILL.md)
- `get_campaign` paginates only the `log` (default 20). `quests`, `npcs`, `locations` and `partyRoster` are returned in full. On the live "Frostreaver's Saga" campaign: 35,651 chars total, `currentSummary` 5,360 chars, log 20 entries shown. — [src/index.ts:2236-2257](src/index.ts); probe
- `currentSummary` is overwrite-only, and the persona has to tell the model to re-copy the stakes answer verbatim every time "so a plot-focused rewrite can otherwise erase it silently". The live summary does start with "STAKES (player-set, carry forward verbatim)". So the model is doing memory work that a dedicated `tone`/`stakes` field could do. — [src/index.ts:2260-2275](src/index.ts); [dm-persona.md:55](dm-persona.md); probe
- `trim_log` is manual: "never automatic -- call update_campaign_summary first". — [src/index.ts:2295-2300](src/index.ts)
- No recap, session-start or session-end tool exists. The only "session" references in src are instructions text and a doc comment ("The one thing worth reading first when picking a session back up"). — `grep -iE 'recap|previously|session' src/*.ts`; [src/campaign.ts:47](src/campaign.ts)
- The encounter is in-memory only (`let currentEncounter: Encounter | null = null`), "a deliberate scope choice". A client restart or reconnect mid-fight drops initiative and monster HP. Character HP persists because it's synced to disk. — [src/index.ts:98](src/index.ts); [CLAUDE.md encounter.ts bullet](CLAUDE.md)
- Combat loop as designed: `start_encounter` → per turn (player: ask → `character_attack` → `encounter_apply_damage`; companion: optional subagent → tools; monster: manual rolls) → `next_turn`, with the server instructions saying to "STOP and wait for the player's next message" after each round. Downed PCs: `character_death_save` then `next_turn`. — [src/index.ts:120-126](src/index.ts); [src/index.ts:1376,1479](src/index.ts); [dm-persona.md:23](dm-persona.md)
- `end_encounter` auto-awards XP, sets `lastSeen` on fallen campaign NPCs, and appends a baseline log entry. Its description says this is "not a substitute for a richer add_log_entry". — [src/index.ts:1684-1686](src/index.ts)
- Level-up is "GM-triggered (milestone-style) -- not gated on accumulated xp". XP and level are decoupled. The live PC has `xp: 10725` at level 6, below the 14,000 XP 2014 threshold for level 6, which shows milestone leveling running ahead of XP. No tool reports where a character stands against XP thresholds. — [src/index.ts:1308](src/index.ts); probe `get_character`
- Rests: `character_spend_hit_dice`, `character_short_rest`, `character_long_rest`, `party_short_rest` and `party_long_rest` exist. Party rests act on the whole `partyMembers` list in one call. — [src/index.ts:932-1011](src/index.ts)
- Rest caveats: interrupted or partial rests aren't modeled. Rage, Second Wind and Channel Divinity fully restore on either rest (more generous than the rule), and Sorcerer level-5 Sorcerous Restoration isn't modeled. — [ROADMAP.md:13-14](ROADMAP.md)
- A plain `create_character` has no `speed` parameter, and there's no generic stat-update tool, so Exhaustion speed reduction only works on SRD-built characters. — [docs/dry-run-character-stat-changes.md:72-83](docs/dry-run-character-stat-changes.md)
- `isPlayerCharacter` is "Purely descriptive ... never read by any mechanic". On the live data, every character including the obvious PC (Bonan Barber) has `isPlayerCharacter: false`. — [src/index.ts:461-466](src/index.ts); probe `list_characters`
- Historical data-loss incident: `npm test` once deleted the real campaign. It was rebuilt from the session transcript. Fixed, but the ROADMAP still lists "Backups/versioning for data/ ... a bad tool call currently has no undo". — [docs/campaign-session-findings.md:7-40](docs/campaign-session-findings.md); [ROADMAP.md:43](ROADMAP.md)

### Inferences
- A compact `get_session_brief` (stakes, summary, active quests, party HP and conditions, last N log entries, with NPCs and locations by name only) could cut session-start cost from about 10K tokens to about 1-2K. A `close_session(recap)` could write the summary and log atomically, which would replace three manual steps the persona currently scripts.
- Persisting the encounter, or at least snapshotting it, would protect the most fragile stateful moment from host restarts.

### Gaps
- I didn't observe how often hosts restart the stdio server mid-session.

## Player-visible experience: dice, sheets, initiative, HP, maps

### Takeaway
Everything the player sees is model-written chat text. The server renders nothing: no MCP resources, no UI, no images. An encounter artifact (initiative ledger plus zone map) has been ideated and mocked up, and three supporting data plans have landed in code, but the artifact itself was never built. The current branch `feat/encounter-artifact-generation` has no commits beyond main.

### Cited Findings
- `git log main..HEAD` is empty on `feat/encounter-artifact-generation`. The artifact-related commits already on main are docs only: ideation (fd073e7), the mockup (aa49743), plans (b4330f5, 5a0559a, c78114c). — `git log` probe
- The ideation goal: "having the AI create an encounter artifact whenever an encounter starts, showing the initiative tracker + current turn, with an interactive overlay ... on a battle map". It notes the constraint "stdio only — there is no HTTP endpoint an artifact's embedded JavaScript could call back into". — [docs/ideation/2026-08-30-encounter-artifact-ideation.html](docs/ideation/2026-08-30-encounter-artifact-ideation.html)
- The mockup (`encounter-ledger-mockup.html`) shows an initiative ledger, an "Advance turn" button, Far/Near/Melee zone bands per team, a combat-over banner, and "suggested intents relay back through you, the DM". It is labeled "Mockup, not wired to live encounter state". — [docs/ideation/encounter-ledger-mockup.html](docs/ideation/encounter-ledger-mockup.html)
- Supporting server work is implemented. There's an encounter `version` counter (plan 2026-08-30-002), `encounter_set_zone` plus `sizeCategory` (plan -003), `upcoming` lookahead on start/get/next (plan 2026-08-31-001), and condition sync (plan 2026-08-30-001). Each plan explicitly defers "the artifact's own visual template" and the persona wiring ("dm-persona.md is not touched by this plan"). — [docs/plans/2026-08-30-002-feat-encounter-change-signal-plan.md](docs/plans/2026-08-30-002-feat-encounter-change-signal-plan.md); [docs/plans/2026-08-30-003-feat-encounter-zone-positioning-plan.md](docs/plans/2026-08-30-003-feat-encounter-zone-positioning-plan.md); [docs/plans/2026-08-31-001-feat-encounter-turn-lookahead-plan.md](docs/plans/2026-08-31-001-feat-encounter-turn-lookahead-plan.md); [src/index.ts:1440-1495,1615](src/index.ts)
- No plan file carries a status field. Implementation status had to be inferred from code. — `grep '^status:' docs/plans/*.md` (no hits)
- Dice visibility: roll results (individual `rolls`, `total`, `flavor`) go only to the model. Whether the player sees numbers depends entirely on the model choosing to quote them. The persona says "Report the real result" but doesn't say to show the dice. — probe; [dm-persona.md:19](dm-persona.md)
- The persona bans lists in narration "unless the player specifically asks for a list (like a character sheet or inventory)". So character sheets only appear on request, as model-formatted text. — [dm-persona.md:13](dm-persona.md)

### Inferences
- The fastest player-visible win is wiring the existing `version`/`upcoming`/`zone` data into either (a) an MCP resource the host can render, or (b) persona instructions to regenerate a host artifact when `version` changes. The data plumbing is already done.
- Raw JSON in tool results is invisible to the player in most hosts, so dice transparency depends on prompting. A short "show the roll line, e.g. `d20 14 +5 = 19 vs AC 15: hit`" instruction would be a cheap trust win.

### Gaps
- I couldn't verify how Claude Desktop or Code display tool-call payloads to the player (collapsed vs visible). That's host-dependent.

## DM persona/skill quality and contradictions

### Takeaway
The persona is strong on voice (banned words, the sentence-rhythm caveat, plain language), on player agency ("absolute"), on stakes consent, and on anti-sycophancy (adversary subagent). It's weaker on pacing specifics and dice transparency. It depends on subagent dispatch that may not exist in the host, and on manual memory discipline. Style rules are split between the server instructions and the persona, with some redundancy.

### Cited Findings
- Voice rules: mixed sentence length, with a caveat against making long-then-short a tic. Banned words ("delve, tapestry ..."). No throat-clearing. 8th-grade readability. No lists in narration. Name the actor rather than their hands. At most one fragment-beat per scene. — [dm-persona.md:8-16](dm-persona.md)
- Mechanics discipline: never make up a number, look things up before ruling, track state through tools. — [dm-persona.md:19-23](dm-persona.md)
- Agency: "Player agency over their own character is absolute." The player's character "is never voiced" by subagents. — [dm-persona.md:53,69](dm-persona.md)
- Roll policy: "A real risk is enough to roll for -- it doesn't have to be genuinely uncertain first", with clever play allowed to skip the roll. This leans toward frequent rolls. — [dm-persona.md:50](dm-persona.md)
- Pacing: the server instructions mandate stopping after each scene, each piece of NPC dialogue, or each combat round, and "only log campaign events ... once the player's choice is known". The persona's combat flow covers resolving companion turns. Neither gives guidance on scene length, how to offer choices, or when to skip combat rounds for trivial foes. — [src/index.ts:120-126](src/index.ts); [dm-persona.md:23](dm-persona.md)
- Adversary pass: before any turn with a plan, request or stakes, dispatch a subagent with the draft, the player message and campaign state. It checks unpriced outcomes, NPCs agreeing too easily, missing consequences, stalled threat clocks, and prose tells. — [dm-persona.md:71-79](dm-persona.md); [.claude/skills/dm/adversary.md](.claude/skills/dm/adversary.md)
- Companion voicing: dispatch a subagent with the full sheet, the persona and the scene, but skip it for routine lines. — [dm-persona.md:57-67](dm-persona.md)
- Latency: on a stakes turn the persona can require an adversary subagent, plus companion subagent(s), plus 3-5 tool calls per attack, before one reply goes out. — [dm-persona.md:60,72](dm-persona.md); see Tool surface section
- Possible tension: the server instructions tell the model to "STOP and wait" after "one combat round", while the persona's combat flow and companion dispatches resolve several actors per round. "Round" vs "turn" isn't defined consistently. `next_turn` advances one combatant at a time. — [src/index.ts:120-126](src/index.ts); [dm-persona.md:23](dm-persona.md)
- The server instructions spend about half their 2,167 characters on one banned dialogue construction ("That's not X, that's Y"). That's a style rule placed in protocol-level instructions that every client sees, rather than in the persona. — [src/index.ts:126-134](src/index.ts); probe `instructionsChars 2167`
- Known gap noted by the author: subagent dispatch is a host capability with "no fallback described". — [docs/dm-persona-open-questions.md:7-9](docs/dm-persona-open-questions.md)
- `.claude/skills/dm/SKILL.md` has the stakes-check fallback logic ("no record of the darkness/lethality/limits answer in the log or summary") and relies on the model to search text for that record. There is no structured field. — [.claude/skills/dm/SKILL.md:12](.claude/skills/dm/SKILL.md)

### Inferences
- Moving the dialogue ban into the persona, or keeping it in both but shorter, and putting turn-pacing rules into the server instructions would give each layer a clearer job.
- A documented no-subagent fallback (for example, "run the adversary checklist inline as a private self-check") would make the persona portable.

### Gaps
- No playtest transcripts were available to judge whether the adversary pass actually improves play or just adds latency.

## Use of MCP features beyond tools

### Takeaway
The server uses only tools plus the `instructions` string. Resources, prompts, completions, elicitation, sampling, structured output, tool annotations, logging and progress are all unused.

### Cited Findings
- Server capabilities from `initialize`: `{"tools":{"listChanged":true}}` only. — probe
- There are no `registerResource`, `registerPrompt`, `outputSchema`, `structuredContent`, elicitation or sampling calls in src/index.ts (grep found nothing besides `new McpServer` and `instructions`). — [src/index.ts:106-136](src/index.ts)
- The `instructions` field is used for session-start and pacing rules. — [src/index.ts:112-134](src/index.ts)
- 0/103 tools have `annotations` or `outputSchema`. — probe

### Inferences
- **Prompts**: a `dm` prompt (persona text) and a `start_session`/`recap` prompt would deliver Ael to Claude Desktop and any MCP host, closing the onboarding split.
- **Resources**: `campaign://active/summary`, `character://{name}` and `encounter://current` resources (with `listChanged`/subscribe driven by the existing `version` counter) would let hosts render or attach state without spending tool calls. The SRD and lore libraries fit resource templates better than 25+ lookup and list tools.
- **Completions**: argument completion for character, monster, spell and NPC names would cut name-mismatch errors (`Character "x" does not exist.`).
- **Elicitation**: the SESSION START stakes question, `start_campaign` seed choice, and destructive confirmations (`delete_campaign`, `trim_log`) map naturally onto structured elicitation forms.
- **Structured output**: `outputSchema` plus `structuredContent` on roll, encounter and character tools would let hosts render dice and trackers while `content` carries a short narratable line.
- **Annotations**: `readOnlyHint` on all lookup, list and get tools (about 40) and `destructiveHint` on delete, trim and discard would improve host permission UX.

### Gaps
- Client support for elicitation, MCP-UI and resource subscriptions in Claude Desktop/Code as of 2026-12 wasn't checked. That's a web-research question outside this repo audit.
