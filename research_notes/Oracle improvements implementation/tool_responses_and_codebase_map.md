# Structuring MCP tool responses to steer an LLM narrator, and mapping the 5 oracle changes onto dnd_mcp

Local repo facts are cited as `file:line` (paths relative to /Users/clay/Projects/dnd_mcp, read on 2026-12-06 at commit 463a408). Web sources are linked.

## Should the oracle use MCP structuredContent/outputSchema, and how does index.ts shape output today?

### Takeaway
No, not for this server. The SDK supports it (v1.32.2, protocol 2025-11-25). But Claude Code currently passes **only** `structuredContent` to the model and drops the `content` text, and it never shows `outputSchema` to the model. Adopting it would delete the one-line result the server instructions tell the DM to show the player. Keep the existing content-only `reply(line, data)`: a readable line, then a JSON text block.

### Cited Findings
- MCP 2025-06-18 spec: "Structured content is returned as a JSON object in the `structuredContent` field of a result. For backwards compatibility, a tool that returns structured content SHOULD also return the serialized JSON in a TextContent block." With an `outputSchema`, "Servers MUST provide structured results that conform to this schema" and "Clients SHOULD validate". The spec also notes that `structuredContent` is "unrelated to LLM 'structured outputs'" — [MCP spec, Tools 2025-06-18](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
- The same spec says all content types support optional `annotations` (`audience: ["user"|"assistant"]`, `priority`), and that tool annotations are untrusted unless they come from trusted servers — [MCP spec, Tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
- The installed SDK is `@modelcontextprotocol/sdk` 1.32.2 (`package.json:29`, `node_modules/@modelcontextprotocol/sdk/package.json`). `LATEST_PROTOCOL_VERSION = '2025-11-25'`, and the supported versions include '2025-06-18' (`node_modules/@modelcontextprotocol/sdk/dist/esm/types.js:2-4`). `registerTool` accepts `outputSchema` (`dist/esm/server/mcp.js:757-758`).
- SDK trap: `validateToolOutput` throws `Output validation error: Tool X has an output schema but no structured content was provided` when a tool declares `outputSchema` and returns no `structuredContent` (error results are exempt) (`dist/esm/server/mcp.js:239-261`). Declaring a schema "for documentation only" is therefore not an option.
- Claude Code bug, open: "When calling an MCP tool whose response includes both a `structuredContent` block ... and a `content` text block ..., Claude Code appears to surface only the structured block and silently drops the text block." Comments reproduce it on CLI 2.1.222, 2.1.280, 2.1.283 and 2.1.290 over stdio, including "both text blocks dropped" — [anthropics/claude-code#79944](https://github.com/anthropics/claude-code/issues/79944)
- A second report (Gmail connector loses fields because "only structuredContent reaches the model") reproduced on 2.1.332 (2026-11-25) and on the desktop app (2026-12-02). It was closed 2026-12-05 as a duplicate of #79944, not as fixed — [anthropics/claude-code#111999](https://github.com/anthropics/claude-code/issues/111999)
- Feature request, open: Claude Code "parses this schema and uses it internally ... but the tool definition presented to the model contains only `name`, `description`, and `input_schema`. The model never sees the output schema or any of its field descriptions." — [anthropics/claude-code#90150](https://github.com/anthropics/claude-code/issues/90150)
- A related open issue: MCP *error* results drop `structuredContent` — [anthropics/claude-code#86032](https://github.com/anthropics/claude-code/issues/86032) (title only, from `gh search`)
- Cursor has a mirror-image problem: results containing only `structuredContent` are silently dropped — [Cursor forum](https://forum.cursor.com/t/mcp-tool-results-containing-only-structuredcontent-are-silently-dropped/167346) (search snippet only, not fetched)
- How output is shaped today: `json(value)` returns one text block holding `JSON.stringify(value)`, and `reply(line, value)` returns `[ {text: line}, {text: JSON} ]` (`src/index.ts:80-87`). No tool uses `structuredContent` or `outputSchema` (grep of `src/index.ts`, no hits).
- The oracle handler builds `Oracle (${likelihood}): "${question}" d100 ${roll} → ${answer}.${event}` and passes `{ question, ...result }` as the JSON (`src/index.ts:346-350`). `randomEvent` is interpolated into the line as a string (`src/index.ts:348`).
- The server instructions tell the DM: tools that roll "return a one-line result first ... show that line to the player, then narrate it" (`src/index.ts:138-139`).
- Constraint: the encounter tracker UI reads the **last** content block as its JSON payload: `result.content[result.content.length - 1].text` (`ui/encounter.html:112`). Errors read `content[0]` (`ui/encounter.html:123`). `reply()` is shared by encounter tools, so any extra text block (separate guidance or constraints) must go *before* the JSON block or *inside* the JSON, never after it.
- The `registerTool` wrapper (`src/index.ts:158-177`) adds `annotations` (from `toolMeta.ts`) and `_meta["anthropic/alwaysLoad"]`, then persists the encounter in `finally`. It does not touch result shape and does not save campaigns. Campaign tools call `saveCampaign` themselves.

### Inferences
- Recommendation: keep two text blocks, the line first and the JSON second. Put the new oracle fields (`focus`, `referent`, `spark`, `guidance`, `constraints`, `logLine`) inside the JSON object, not in a third block. That is safe for `ui/encounter.html`'s "last block" parsing and survives every client.
- Revisit `structuredContent` only once #79944 is fixed and `outputSchema` reaches the model (#90150). Even then it adds little: the model already reads the JSON text.
- Per-block `annotations.audience` (for example, marking the line as `["user","assistant"]`) is spec-legal but untested here, and no evidence shows Claude clients act on it. Skip it.

### Gaps
- I did not fetch the 2025-11-25 Tools page itself. Only the 2025-06-18 wording is verified, though the SDK negotiates 2025-11-25.
- I found no Anthropic maintainer statement on whether the drop in #79944 is intended (some reporters cite a "prioritizes structuredContent for agent performance" rationale via a GitLab issue I did not read).
- Claude Desktop (non-Code) behavior is not verified separately. #111999 has one desktop "linked to a computer" confirmation.

## What do Anthropic/OpenAI say about writing tool descriptions and results for agents?

### Takeaway
Both vendors say the description is the main lever: what the tool does, when to use it and when not to, what it returns, 3-4+ sentences. Results should be high-signal, use meaningful names over opaque IDs, and push work into code. That supports code-picked referents returned as named fields plus one short guidance sentence, rather than prose.

### Cited Findings
- "Provide extremely detailed descriptions. This is by far the most important factor in tool performance": what it does, "When it should be used (and when it shouldn't)", what each parameter means, caveats. "Aim for at least 3–4 sentences for each tool description, more if the tool is complex." — [Claude docs, Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- "Design tool responses to return only high-signal information. Return semantic, stable identifiers (for example, slugs or UUIDs) rather than opaque internal references, and include only the fields Claude needs to reason about its next step. Bloated responses waste context" — [Claude docs, Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- "tool implementations should take care to return only high signal information back to agents". Agents "grapple with natural language names, terms, or identifiers significantly more successfully" than with UUIDs, and resolving IDs to meaningful language "significantly improves Claude's precision in retrieval tasks by reducing hallucinations" — [Anthropic, Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
- The same article suggests a `response_format` enum (concise/detailed). Its example was 206 tokens detailed vs 72 concise, with concise using "~⅓ of the tokens". It says "Even small refinements to tool descriptions can yield dramatic improvements", recommends describing a tool "to a new hire", recommends error messages with "specific and actionable improvements", and notes Claude Code limits tool responses to 25,000 tokens by default — [Anthropic, Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
- OpenAI: "Offload the burden from the model and use code where possible". "Explicitly describe the purpose of the function and each parameter (and its format), and what the output represents". Output "should typically be a string, where the format is up to you (JSON, error codes, plain text, etc.)" — [OpenAI, Function calling](https://developers.openai.com/api/docs/guides/function-calling)
- Claude docs also offer `input_examples` (about 100-200 tokens each) for complex inputs — [Claude docs, Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). MCP has no equivalent field, so examples belong in the description text.

### Inferences
- **Referents by name, not ID.** This codebase has no entity IDs. NPCs, quests and locations are keyed and fuzzy-matched by name (`src/campaign.ts` uses `fuzzyMatch`, import at line 3). Returning `referent: { kind: "npc", name: "Sera Vane", motive, disposition }` matches both the "semantic identifiers" guidance and the follow-up tools (`update_npc` takes `name`). This connection is my inference.
- **"Offload to code"** directly supports rolling focus, referent and spark in code rather than telling the model to "pick a random NPC" (the report's argument from favorite-number bias).
- **No finished prose.** No source I found tests whether LLMs copy prose from tool results. The guidance is to return high-signal *fields*. I recommend a single imperative `guidance` sentence ("Show Sera acting on her motive; use the obvious consequence first") plus labeled fields. Do not write narration sentences, which the model could repeat verbatim.
- **Constraints as data.** Echo `linesAndVeils` in a `constraints` field only when set, so the safety rule sits next to the content it limits. This follows the "fields Claude needs for its next step" guidance (inference).
- **Description rewrite for `oracle`** (`src/index.ts:336-340`). It should state: when to use it (yes/no with no rule), when not to (character rolls), each of the six answers in one clause each, that doubles may trigger a grounded event whose referent comes from the campaign, that a secret referent means "hint, do not reveal", that it never writes to the log (use `logLine` with `add_log_entry`), and "never reroll; ask a narrower question". About 5-7 sentences is within the 3-4+ guidance.
- A `response_format` concise/detailed parameter isn't worth adding. The oracle result is already small.

### Gaps
- I found no controlled study on response formats (prose vs JSON vs labeled fields) for LLM *narrators* specifically. The guidance above is general agent-tool advice applied by inference.

## Codebase map: which files, functions and tests each of the 5 changes touches

### Takeaway
Change 1 touches `src/dice.ts:231-257`, the tool description at `src/index.ts:336-340` and **five** test assertions, not one as the report implies. Changes 2-3 need a campaign read guarded by `campaignExists()`, a pure candidates helper in `campaign.ts`, and an event-shape change that breaks the string interpolation at `index.ts:348`. Change 4 needs three explicit touch points in `Campaign` (options, constructor, the hand-listed `toJSON`) plus a `set_` tool. Change 5 is a small table plus wiring. The only consumer of `OracleResult` is the oracle handler.

### Cited Findings
**Current oracle (all in `src/dice.ts`):**
- `uniformPick<T>` at 203-208 throws on an empty list (important for empty campaign lists).
- `ORACLE_LIKELIHOODS` at 211, `OracleLikelihood` at 212, `ORACLE_YES_CHANCE` (15/30/50/70/85) at 214-220.
- `ORACLE_EVENTS` (6 strings) at 222-229.
- `interface OracleResult { roll; likelihood; yesChance; answer: "yes, and" | "yes" | "no" | "no, but"; randomEvent?: string }` at 231-237.
- `oracleResult(roll, likelihood, pickEvent = () => uniformPick(ORACLE_EVENTS))` at 245-257: "yes, and" if `roll <= ceil(Y/5)`, "yes" if `<= Y`, "no, but" if `roll > 100 - floor((100-Y)/5)`, else "no". `isDouble = roll < 100 && roll % 11 === 0` (line 255).
- `rollOracle(likelihood)` at 259-261 is the only call path from the server.

**Consumers (grep for oracle/OracleResult/randomEvent):**
- `src/index.ts:29-30` imports `ORACLE_LIKELIHOODS` and `rollOracle`. The registration is at 333-351, the handler at 346-350.
- `src/index.ts:147` server instructions: "A yes/no question about the world that no rule answers -- oracle, instead of choosing yourself."
- `src/toolMeta.ts:11` lists `oracle` in READ_ONLY. `toolAnnotations` makes every read-only tool `idempotentHint: true` as well (`src/toolMeta.ts:27-35`).
- `dm-persona.md:27` covers oracle usage. `README.md:78` has a one-line feature blurb.
- No mentions in `skills/dm/SKILL.md`, `skills/dm/adversary.md`, `src/summary.ts` or `ui/encounter.html`. `manifest.json` uses `"tools_generated": true` (line 33), so it has no hand-maintained tool list.

**Tests (`src/dice.test.ts:192-213`, `describe("oracleResult")`):**
- Title "bands follow the likelihood: even is 1-10 yes-and, 11-50 yes, 51-90 no, 91-100 no-but". Asserts 10→"yes, and", 12→"yes", 50→"yes", 51→"no", 90→"no", 91→"no, but" (194-199).
- "likelihood shifts the yes threshold": 60 likely→"yes", 20 unlikely→"yes", 31 unlikely→"no" (203-205).
- "doubles add a random event; 100 does not": `oracleResult(44, "even", () => "a complication arrives").randomEvent` equals the string, and 100 and 45 give `undefined` (209-211). This uses the positional `pickEvent` seam.

**Campaign state available for grounding (`src/campaign.ts`):**
- `Quest { name; status: "active"|"completed"|"failed"; notes; escalationStages?: string[]; escalationStage?: number }` (5-18).
- `NPC { name; description; disposition; lastSeen?; statBlock?; shop?; motive? }` (20-35).
- `Location { name; description; notes? }` (37-41). `Secret { text; revealed }` (50-53). `LinesAndVeils { lines: string[]; veils: string[] }` (56-61).
- `CampaignOptions` (63-80) has the optional session fields `stakes?`, `linesAndVeils?`, `lastSessionRecap?`, `secrets?`. The constructor defaults arrays with `?? []` and leaves optional scalars `undefined` (95-111).
- `toJSON()` lists every field **explicitly** (no spread) (284-298). `fromJSON` is `new Campaign(json)` (280-282).
- `campaignBrief(campaign, partyRoster, recentLogCount = 5)` (310-331) already derives active quests with an `escalation` string (`${stage}/${len}: ${text}`), NPCs with disposition/motive/lastSeen, location names, unrevealed secret texts and `linesAndVeils ?? null`. This is the template for `oracleCandidates`.
- `setStakes` merges only the parts provided (114-122). That is the existing pattern for a setter.

**Store and tool wiring:**
- `src/campaignStore.ts`: `exists()` (144-147) returns false when no campaign is active. `load()` (155-161) **throws** "No active campaign...". `save()` writes atomically and sets the active campaign (149-153).
- `src/index.ts:10-18` imports `exists as campaignExists`, `load as loadCampaign` and `save as saveCampaign`. All three are already available to the oracle handler.
- Campaign tools: `get_campaign` 2179-2209 (brief via `campaignBrief`), `set_campaign_stakes` 2212-2243, `close_session` 2246-2262, `add_log_entry` 2316+. They follow the pattern `loadCampaign()` → mutate → `saveCampaign()` → `json(...)`.

**Tests touching campaign shape:**
- `src/campaign.test.ts:298-311` checks the round trip with `deepEqual(restored.toJSON(), c.toJSON())`. Line 353-357 checks that an old save without the new fields still loads. Line 359-372 does a session-state round trip. Line 391-405 (`campaignBrief`) asserts individual fields, not a whole-object `deepEqual`, so adding a brief field won't break it.
- `src/campaignStore.test.ts:87` does a store round trip with `deepEqual`. `src/toolMeta.test.ts` checks the naming → hints rules.

**Data-file conventions:**
- `campaignSeed.ts:14-17` resolves `../campaign-seeds.json` from `import.meta.url` and reads it with `readJson` (`./atomicWrite.js`). `lore.ts:87-111` reads named files (`npcs.json`, `locations.json`, `quests.json`, `bbegs.json`) through `readCategory`, not by globbing the directory.
- `package.json:18-27` `files` includes `lore` and `campaign-seeds.json`. `.mcpbignore` excludes neither, so both ship in the bundle.

### Inferences — per-change map

**Change 1: six symmetric outcomes**
- `src/dice.ts:234`: widen the union to `"yes, and" | "yes" | "yes, but" | "no, but" | "no" | "no, and"`.
- `src/dice.ts:246-254`: with `yf = Y/5` and `nf = (100-Y)/5`, the bands are: yes-and if `roll <= yf`; yes-but if `roll > Y - yf` and `roll <= Y`; yes if `roll <= Y`; no-and if `roll > 100 - nf`; no-but if `roll <= Y + nf`; else no. Every Y is a multiple of 5, so `ceil`/`floor` are no longer needed (keep them for safety). I checked this against the report's table, and every row matches (for example, even gives 1-10/11-40/41-50/51-60/61-90/91-100; very_unlikely gives 1-3/4-12/13-15/16-32/33-83/84-100). The qualified rate is 2Y/5 + 2(100-Y)/5 = 40% at every likelihood.
- Update the doc comment at 239-244.
- **Tests: five existing assertions flip, not one.** 50 even becomes "yes, but", 51 even "no, but", 91 even "no, and", 60 likely "yes, but", 31 unlikely "no, but". Lines 194/195/198 (10, 12, 90 even) and 204 (20 unlikely) still pass. Rename the test title at 193. Add boundary assertions at 40/41 and 60/61 (even), plus one row per likelihood. A cheap property test: for each likelihood, count each answer over rolls 1-100 and assert the qualified total is 40.
- `src/index.ts:338-340`: the description must drop "(a silver lining)" for the top band and describe all six.
- `dm-persona.md:27`: optionally add one sentence on reading "but" vs "and".
- No other consumer of `answer` exists, so no other code breaks.

**Change 2: grounded random event**
- `src/campaign.ts`: add `export function oracleCandidates(campaign: Campaign)`, modeled on `campaignBrief` (310-331). It returns plain arrays: `npcs` {name, disposition, motive?}, `activeQuests` {name, nextStage?: escalationStages[escalationStage] (the *next* stage, a suggestion only)}, `unrevealedSecrets` (text), `locations` (names), and `constraints` (linesAndVeils or undefined). It stays pure and is testable in `campaign.test.ts` without the store.
- Event roller: keep `dice.ts` pure (no fs, no campaign value import; `import type` is fine). Either (a) add `rollOracleEvent(candidates, rng = Math.random)` in `dice.ts` next to `uniformPick`, or (b) create a small `src/oracle.ts` holding the event and focus table, the spark loader (which needs fs, like `campaignSeed.ts`) and the price table. (b) keeps `dice.ts` free of file I/O, which CLAUDE.md describes as "pure dice mechanics ... No MCP/transport imports". (b) is my recommendation if the word list is loaded from JSON.
- The seam: `oracleResult`'s third positional param `pickEvent` is used by the test at 209. Add new inputs as an **options object** (`{ pickEvent?, chaos?, candidates? }`) or append them after `pickEvent`, so the test keeps working or changes in one line.
- Empty-list fallback is mandatory because `uniformPick` throws on `[]` (`dice.ts:204-206`). If the rolled focus has no candidates, or no campaign exists, fall back to "current context" + spark.
- Shape break: if `randomEvent` becomes an object `{ focus, referent?, spark, guidance }`, the template at `index.ts:348` would print `[object Object]`. Build the line in a helper. An `oracleLine(question, result)` in `src/summary.ts` fits the house pattern (summary.ts already has `checkLine`, `attackLine`, `lootLine`) and gets a test in `summary.test.ts`. This is optional but tidy.
- Handler (`index.ts:346-350`): `const candidates = campaignExists() ? oracleCandidates(loadCampaign()) : undefined`. Never call `loadCampaign()` unguarded, because it throws when no campaign is active (`campaignStore.ts:155-160`). Today the oracle works with no campaign, and it must keep doing so.
- Guardrails (from the report) belong in data: a secret referent carries `guidance: "hint at this; do not reveal it"`, and a quest referent carries `nextStage` as a suggestion. The oracle never calls `updateQuest`, `revealSecret` or `addLogEntry`, so it stays consistent with READ_ONLY in `toolMeta.ts:11`.
- Return `logLine` (a ready string) in the JSON so the DM can pass it to `add_log_entry` after the player's choice (server instructions, `index.ts:134-135`).

**Change 3: verb + noun spark**
- Data file: put it under `lore/` (for example `lore/oracle-words.json`). That needs no `package.json` `files` change, and `lore.ts` loads files by name, so the new file won't interfere. A root-level JSON file instead needs a new `package.json` `files` entry (`.mcpbignore` doesn't exclude root JSON).
- Loader: copy `campaignSeed.ts:14-36` (path from `import.meta.url`, `readJson`, a clear error if missing), about 15 lines. A test asserts both lists are non-empty and have no duplicates.
- Licensing (from the report): write the words in-house, or adapt the Ironsworn CC-BY lists with attribution. Never copy Mythic.

**Change 4: chaos 1-9**
- `src/campaign.ts`: there are **three** places, plus the brief:
  1. `CampaignOptions` (63-80): add `chaos?: number`.
  2. A class field and the constructor (82-111): `this.chaos = options.chaos`.
  3. `toJSON()` (284-298): add `chaos: this.chaos`. **If you forget this, chaos is silently dropped on every save**, because toJSON lists fields by hand.
  4. `campaignBrief` (310-331): add `chaos: campaign.chaos ?? null` so the DM sees it at session start.
  Add a `setChaos(n)` method that rejects values outside the integers 1-9, following the `setStakes` style.
- Tests: add a chaos round-trip assertion to the session-state test at `campaign.test.ts:359-372`, an old-save-loads-with-chaos-undefined assertion next to 353-357, and a range-rejection test.
- Tool name: `set_chaos` or `set_campaign_chaos`. Both match `^(update|set)_` in IDEMPOTENT (`toolMeta.ts:14`), giving `readOnly:false, destructive:false, idempotent:true`. `set_campaign_chaos` sits naturally next to `set_campaign_stakes`. Optionally add one assertion for it to `toolMeta.test.ts` (the "setters are idempotent" test at lines 20-24).
- The tool takes an absolute `chaos` (1-9). That keeps it truly idempotent, unlike a `+1/-1` delta, which would not be. Its description states Mythic's rule: +1 after a scene the party didn't control, -1 after one it did.
- Gate in the oracle: `isDouble && roll / 11 <= chaos` (doubles 11..99 → digit 1..9). The event chance becomes chaos%.
- **Open decision for the implementer:** what chaos means when unset or when there is no campaign. Treating unset as 5 cuts events from today's 9% to 5% (the report's stance). Treating it as 9 preserves current behavior until someone sets chaos.
- Hooks: there should be no auto-adjustment. The oracle must stay read-only, so it never writes chaos. `close_session` (`index.ts:2246-2262`) and `end_encounter` are natural **description-level nudges** ("consider set_campaign_chaos"). Session end is coarser than Mythic's per-scene adjustment, so the main path is the DM calling the setter at scene ends, as the persona describes. A `chaos` optional parameter on `close_session` is possible but mixes concerns.

**Change 5: "no, and" price**
- An approximately 16-entry paraphrased table (`PAY_THE_PRICE`) in `dice.ts` or `src/oracle.ts`. Attach `price` to the result when `answer === "no, and"` (optionally a milder one on "yes, but"). Use the same injectable picker seam for tests.
- Guidance string: "use the most obvious consequence first; this is a fallback direction".
- Each entry can name the follow-up tool (for example, harm → `character_take_damage`, loss of faith → `update_npc`), which follows the "fields for the next step" guidance (inference).
- This also supports `skills/dm/adversary.md:13` ("Unpriced outcome ... name the specific price").

**Docs to update alongside:** `src/index.ts:336-340` (description), `src/index.ts:147` (instructions, optional), `dm-persona.md:27`, `README.md:78` (optional), and CLAUDE.md's architecture list (a line for the word-list file or `src/oracle.ts` if one is added).

### Gaps
- I did not run the test suite or prototype the changes; the band arithmetic was checked by hand against the report's table.
- I didn't trace `end_encounter`'s handler line numbers. It is cited only as a candidate place for a nudge.
- Whether the DM will apply chaos +1/-1 honestly, given the positivity bias, is untested (the report flags this too).
