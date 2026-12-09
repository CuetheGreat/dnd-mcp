# MCP Server Design Best Practices (late 2026), for a ~150-tool local stdio D&D server

Research date: 2026-12-05. Spec status: the current MCP revision is **2026-07-28** (final, released 2026-07-28). The 2025-06-18 and 2025-11-25 revisions are older. Project context checked locally: `package.json` pins `@modelcontextprotocol/sdk ^1.12.0`; `src/index.ts` has 103 `registerTool(` calls and **zero** uses of `annotations`, `outputSchema`, `registerPrompt`, `registerResource`, or `elicitInput`.

## 1. Tool count and context cost: what goes wrong and how to fix it

### Takeaway
Anthropic says tool-selection accuracy drops once more than about 30-50 tools are loaded, and tool definitions alone can use tens of thousands of tokens. Two fixes are recommended together. On the server side: consolidate into fewer, workflow-level tools. On the client side: tool search / deferred loading, which Claude Code now turns on by default. For a server with about 150 tools, both matter. Under tool search, what decides whether Claude finds the right tool is the server `instructions` field and the first few hundred characters of each tool description.

### Cited Findings
- Anthropic's docs say Claude's ability to pick the right tool degrades once more than 30-50 tools are available. Tool search is presented as the fix. — [Claude docs: Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool) (via search snippet)
- Token-cost example (Nov 24, 2025): five MCP servers with 58 tools used about 55K tokens before the conversation started (GitHub: 35 tools, ~26K; Slack: 11 tools, ~21K). Jira alone used ~17K. Anthropic has seen tool definitions reach 134K tokens before optimization. — [Anthropic Engineering: Advanced tool use (2025-11-24)](https://www.anthropic.com/engineering/advanced-tool-use)
- With tool search, 50+ MCP tools cost about 500 tokens upfront plus ~3K for 3-5 discovered tools (~8.7K total). The traditional approach cost ~77K. That is an 85% token reduction. MCP-eval accuracy rose from 49% to 74% (Opus 4) and from 79.5% to 88.1% (Opus 4.5). — [Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)
- "Keep your three to five most-used tools always loaded, defer the rest." Tool search does not break prompt caching, because deferred tools are left out of the initial prompt. Anthropic says to use it when definitions exceed ~10K tokens, selection is inaccurate, or you have 10+ tools. — [Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)
- Tool search matches names and descriptions, so "clear, descriptive definitions improve discovery accuracy." The article recommends names like `search_customer_orders` over vague ones like `query_db_orders`. It also recommends adding system-prompt guidance that describes the available tool categories. — [Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)
- **Claude Code (current docs):** tool search is on by default. Only tool names and server instructions load at session start, and there is no fixed per-server tool cap. `ENABLE_TOOL_SEARCH=auto` loads tools upfront until their definitions reach 10% of the context window. `auto:5` sets a custom percentage, and `false` disables tool search. — [Claude Code docs: MCP (Scale with MCP tool search)](https://code.claude.com/docs/en/mcp)
- **Guidance for server authors in Claude Code:** with tool search on, "the server instructions field becomes more useful." Instructions should explain what category of tasks your tools handle, when Claude should search for your tools, and your key capabilities. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Description truncation in Claude Code:** server instructions and the descriptions of upfront-loaded tools are cut at 4,096 characters. Descriptions of tools loaded through tool search are cut at 16,384. Tool search matches only within the shorter limit, so "put critical details near the start" and "put the words Claude would search for near the start too." Before v2.1.296 the shorter limit was 2,048. Users can override both limits with `CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH`. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Per-tool loading control:** a server can set `_meta["anthropic/alwaysLoad"]: true` on a tool in `tools/list` so it loads upfront. Users can override this for a whole server with `alwaysLoad` in config. Startup waits for always-loaded servers (5-second connect cap). — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Dynamic lists:** in an interactive session, Claude Code re-fetches the tool, prompt, or resource list when it receives `list_changed`, so the user doesn't need to reconnect. In `-p` mode and the Agent SDK, only tools are refreshed. If a refresh fails, the previous items are kept. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Spec, 2026-07-28:** servers SHOULD return `tools/list` in a deterministic order, which enables client caching and LLM prompt-cache hits. List results now carry `ttlMs`/`cacheScope`. List endpoints "no longer vary per-connection". — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- **Spec, 2026-07-28:** `subscriptions/listen` replaces the GET stream and `resources/subscribe`. Clients opt in to `toolsListChanged`, `promptsListChanged`, `resourcesListChanged`, and `resourceSubscriptions`. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- **Programmatic tool calling (API-level):** on complex research tasks, average tokens fell from 43,588 to 27,297 (−37%). Anthropic recommends it for 3+ dependent calls or large intermediate data, and says independent or idempotent tools benefit most. — [Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)

### Inferences
- With about 150 tools, this server sits far above the 30-50 tool threshold. In Claude Code, tool search hides most of the context cost. Clients without tool search (older models, some gateways, Azure Foundry, `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`) would load every definition upfront. Consolidating tools is still worthwhile for those clients and for selection accuracy.
- The server already sends `instructions` (the DM persona and session-start rule). Under tool search those instructions are the main discovery hint, and Claude Code cuts them at 4,096 characters. Spend that budget on a short "tool map": the categories (character, encounter, campaign, SRD lookup, lore, dice) and what to search for in each. Keep the critical rules in the first lines.
- Candidates for `anthropic/alwaysLoad` (3-5 tools) are the tools a DM calls almost every turn: `get_campaign`, `roll`/`roll_check`, `get_encounter`/`next_turn`, `get_character`.
- Example consolidation: about 14 `lookup_*` and 12 `list_*` SRD tools could become one `srd_search(category, query)` plus one `srd_get(category, id)`. The `character_*` mutations (add/remove condition, item, trait, resource; use/grant inspiration) could become fewer verb-oriented tools with an `action` enum, or outcome tools (for example, `resolve_attack`, which does attack + damage + condition sync).
- Return tools from `tools/list` in a stable order. `registerTool` call order already provides this, so don't reorder dynamically.

### Gaps
- I did not confirm whether Claude Desktop or claude.ai use tool search for local MCP servers. The documentation found covers the API, the Agent SDK, and Claude Code.
- I found no published accuracy data specific to a single ~150-tool server, as opposed to multiple servers.

## 2. Writing tool descriptions, schemas, and responses

### Takeaway
Anthropic's guidance (Sep 2025) is to build fewer, consolidated, workflow-shaped tools rather than wrapping each operation. Namespace them. Write descriptions the way you would brief a new hire. Return high-signal, human-readable output with optional verbosity. Paginate or truncate by default. Make errors actionable. Use annotations to mark read-only and destructive tools. Claude Code enforces concrete output limits.

### Cited Findings
- **Don't wrap endpoints; consolidate workflows.** Instead of `list_users` + `list_events` + `create_event`, build `schedule_event`. Prefer `search_contacts` over `list_contacts`. A `get_customer_context` tool can replace several `get_*`/`list_*` calls. "Too many or overlapping tools can distract agents." — [Anthropic Engineering: Writing effective tools for agents (2025-09-11)](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **Namespacing:** group tools under prefixes by service and resource (`asana_search`, `asana_projects_search`). Whether prefix or suffix naming works better varies by LLM, so test it. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **Meaningful context:** return `name`, `image_url`, and `file_type` rather than `uuid` and `mime_type`. Resolve UUIDs to natural language or 0-indexed IDs, which reduced hallucinations. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **`response_format` enum** (`DETAILED`/`CONCISE`): in Anthropic's example, a detailed response used 206 tokens and a concise one used 72. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **Token efficiency:** use "pagination, range selection, filtering, and/or truncation with sensible default parameter values." Steer agents toward many small, targeted searches. Replace opaque error codes and tracebacks with actionable error messages. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **Descriptions:** describe tools as you would to a new hire and make implicit context explicit. Use unambiguous parameter names (`user_id`, not `user`) and strict data models. Small description edits produced measurable gains on SWE-bench Verified. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **Process:** prototype as a local MCP server or Desktop extension. Evaluate on realistic multi-step tasks with verifiable outcomes. Track tool-call count, tokens, and errors. Feed eval transcripts back into Claude Code to refine tools. Keep held-out test sets. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **`input_examples`** (API tool use examples): accuracy on complex parameters rose from 72% to 90%. Use 1-5 realistic examples, and only where the schema can't convey usage. This is an Anthropic API feature, not an MCP field. — [Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use)
- **Claude Code output limits:** a warning appears above 10,000 tokens. The default maximum is 25,000 tokens (`MAX_MCP_OUTPUT_TOKENS`). A text result over 50,000 characters is saved to a file and replaced with a reference, unless the tool sets `_meta["anthropic/maxResultSizeChars"]` (hard ceiling 500,000). — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Annotations in Claude Code:** `readOnlyHint` tools run in parallel with other read-only calls. `idempotentHint` or `readOnlyHint` tools can be retried once after a dropped connection. `_meta["anthropic/requiresUserInteraction"]: true` forces a full permission prompt. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- Anthropic recommends using MCP tool annotations to flag destructive tools and tools that need open-world access. — [Writing effective tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- **Full tool names** (`mcp__<server>__<tool>`) must be ≤128 characters in Claude Code. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Spec, 2026-07-28:** `inputSchema`/`outputSchema` now allow any JSON Schema 2020-12 keywords, and `structuredContent` may be any JSON value. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- **MCP Apps result-field roles:** `content` goes to the model and to text-only hosts. `structuredContent` is for UI rendering and "is not added to model context". `_meta` is for metadata not meant for the model. — [MCP Apps spec (ext-apps 2026-01-26)](https://raw.githubusercontent.com/modelcontextprotocol/ext-apps/main/specification/2026-01-26/apps.mdx)

### Inferences
- Current names mix two styles: `character_*`/`encounter_*` prefixes alongside `add_npc`, `list_npcs`, `lookup_monster`, `roll_d20`. Moving to consistent domain prefixes (`campaign_*`, `srd_*`, `lore_*`, `dice_*`) would help both tool-search matching and model selection.
- Game-state responses should be short narrative-ready text, for example "Thorn takes 7 slashing → 12/31 HP, Bloodied", not JSON dumps. Add `detail: "concise"|"full"` to heavy read tools (`get_character`, `get_campaign`, `lookup_monster`, `lookup_spell`).
- Annotate every tool. Lookups, lists, and `get_*` get `readOnlyHint: true`, which also unlocks parallel calls in Claude Code. `delete_character`, `delete_campaign`, `trim_log`, `discard_encounter` get `destructiveHint: true`. Absolute setters get `idempotentHint`. Dice rolls are not idempotent (results are random), but they change no state, so `readOnlyHint` fits.
- Errors should tell the model what to do next. Example: "No active encounter. Call start_encounter first." or "Character 'bob' not found; existing: Thorn, Mira".
- `get_campaign` with a long append-only log can grow past the 10K-token warning or the 50K-character file-spill limit. Paginate the log (last N entries by default) instead of raising `maxResultSizeChars`.

### Gaps
- I found no MCP-specific guidance on whether an `action`-enum mega-tool beats several small tools for selection accuracy. Anthropic only says to "test" naming and consolidation through evals.

## 3. Protocol features beyond tools (2025-06-18 → 2025-11-25 → 2026-07-28) and client support

### Takeaway
The 2026-07-28 spec makes MCP stateless. It drops the `initialize` handshake. It replaces server-initiated requests (elicitation, sampling, roots) with a Multi Round-Trip Request (MRTR) pattern, where the server returns `input_required`. It moves tasks into an extension and **deprecates Sampling, Roots, and Logging**. Elicitation (form and URL modes) is alive, and Claude Code supports it. Prompts appear as slash commands in Claude Code. Resources appear as `@`-mentions in Claude Code. Desktop support for elicitation is unclear or buggy.

### Cited Findings
- **2026-07-28 major changes:** the `initialize`/`initialized` handshake is removed. Each request carries its protocol version and client capabilities in `_meta`. Servers MUST implement `server/discover`, which clients can use "as a backward-compatibility probe on STDIO". `ping` and `logging/setLevel` are removed, and the log level is set per request. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- **MRTR:** this replaces server-initiated `roots/list`, `sampling/createMessage`, and `elicitation/create`. The server returns `InputRequiredResult` (`resultType: "input_required"`) with `inputRequests`. The client retries the original request with `inputResponses`. All results now carry a `resultType`. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- **Deprecated in 2026-07-28 (SEP-2577):** Roots, Sampling, and Logging. The suggested migrations are tool parameters/resources instead of Roots, direct LLM-provider APIs instead of Sampling, and stderr/OpenTelemetry instead of Logging. There is a minimum 12-month deprecation window. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- **Tasks:** these were experimental in 2025-11-25. In 2026-07-28 they moved to the `io.modelcontextprotocol/tasks` extension, with polling via `tasks/get` and a new `tasks/update`. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog); [2025-11-25 changelog](https://modelcontextprotocol.io/specification/2025-11-25/changelog)
- **URL-mode elicitation** was added in 2025-11-25 (SEP-1036) for out-of-band flows such as auth and payment. In 2026-07-28 its `elicitationId` and completion notification were removed. — [MCP 2026-07-28 changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog); [2025-11-25 elicitation spec](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)
- **Compatibility caution:** The Register reports that servers on the 2026-07-28 revision may not work with older clients, and vice versa. — [The Register (2026-07-23)](https://theregister.com/devops/2026/07/23/model-context-protocol-prepares-to-break-with-its-stateful-past/5276722) (snippet only)
- **Anthropic rollout:** "being rolled out across Claude products". MCP Apps and Tasks ship under the extensions framework. No per-surface dates or back-compat details were given. — [Claude blog: Bringing MCP 2026-07-28 to Claude (2026-07-28)](https://claude.com/blog/bringing-mcp-2026-07-28-to-claude)
- **Elicitation in Claude Code:** an interactive terminal dialog, with no configuration needed. Claude Code declares `elicitation: {form: {}, url: {}}` on 2026-07-28 connections and on stdio/http servers in the user's config (v2.1.287+). An `Elicitation` hook can auto-respond. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Elicitation GA (2026-11-24):** "generally available in Claude and Claude Code on Pro, Max, and Ultra plans", rolling out to Team and Enterprise. Both form and link modes. The page doesn't break support down by Desktop, web, or mobile. — [Claude changelog: MCP elicitation GA](https://claude.com/changelog/mcp-elicitation)
- **Conflicting reports on Desktop elicitation:** a Mar 2026 feature request said Desktop lacked it. An Aug 2026 bug report says embedded Desktop/Cowork declares the capability but never renders the dialog, so calls hang. An Oct 2026 article says Tasks and Elicitation shipped in the Claude Code CLI while "desktop ... wait on a roadmap line". — [claudeissues #41347](https://claudeissues.com/issue/41347-feature-mcp-elicitation-support-in-claude-desktop-app); [claudeissues #88901](https://claudeissues.com/issue/88901-bug-embedded-claude-code-claude-desktop-cowork-declares-elicitation-capability-b); [Forkast](https://forkast.news/?p=132736) (all from search snippets, unverified; these predate the Nov 24 GA note)
- **Prompts in Claude Code:** typing `/` lists them as `/servername:promptname (MCP)`. `/mcp__servername__promptname args` also works. Arguments are parsed from the prompt's defined parameters, and results are injected into the conversation. Prompts from a server named `anthropic-skills` are hidden. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- **Resources in Claude Code:** `@server:protocol://path` mentions are fuzzy-searchable and auto-attached. Claude Code also gives the model list/read-resource tools automatically. MCP Apps `ui://` resources are hidden from `@` and from resource listings. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- The Claude Code docs mention MCP Apps views in passing: a `tools/list` entry can name a view, and `_meta.ui.visibility` controls whether Claude sees a tool. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)

### Inferences
- **Elicitation fits D&D UX:** character creation (species/class/background pickers, point-buy vs. standard array), confirming destructive actions (delete character or campaign), and player choices such as "use Inspiration on this roll?". Each needs a text fallback when the client lacks the capability (Desktop, `-p` mode), because requests may hang or be declined. Check client capabilities and fall back to returning a "Ask the player: ..." text result.
- **Prompts as user-facing slash commands:** `/dnd:new_session`, `/dnd:recap`, `/dnd:create_character`, `/dnd:level_up`, `/dnd:start_combat`. These give non-developer players discoverable entry points. The existing `dm` skill could partly move into a `start_session` prompt so non-Claude-Code clients get it too.
- **Resources for read-only state:** `dnd://campaign/current`, `dnd://character/{name}`, `dnd://encounter/current`, `srd://monster/{index}` as resource templates. Users can `@`-attach a character sheet, and completions can autocomplete names. This could replace some `get_*`/`lookup_*` tools for user-initiated context. The model still needs tools (or Claude Code's auto read-resource tool) for its own reads.
- **Avoid sampling (deprecated) and logging notifications** in new work. Use stderr for logs.
- **SDK:** the project's `^1.12.0` SDK predates 2026-07-28. Upgrade to a release that supports both the 2025-11-25 and 2026-07-28 handshakes. Check the TypeScript SDK changelog for which line does, because stdio clients may still negotiate older versions.

### Gaps
- I couldn't retrieve an authoritative per-client feature matrix: the modelcontextprotocol.io clients page redirected to the intro. Claude Desktop and claude.ai support for prompts, resources, and completions is unconfirmed here.
- I didn't check whether completions (`completion/complete`) are surfaced in Claude Code's prompt-argument UI.
- I didn't check which `@modelcontextprotocol/sdk` version first supports 2026-07-28 and MRTR.

## 4. MCP Apps / interactive UI

### Takeaway
MCP Apps (SEP-1865) has been an official, stable extension since 2026-01-26 (`io.modelcontextprotocol/ui`). It is supported in Claude web and Desktop, ChatGPT, Goose, and VS Code Insiders. A tool points to a `ui://` HTML resource that renders in a sandboxed iframe, and that UI can call the server's tools. Good fits for this server: character sheets, initiative trackers, dice trays, and maps, as long as text output stays complete for hosts without UI support.

### Cited Findings
- MCP Apps became the first official MCP extension on 2026-01-26. A tool declares `_meta.ui.resourceUri` pointing at a `ui://` resource (HTML+JS). The host renders it in a sandboxed iframe, and the iframe and host talk via JSON-RPC over `postMessage`. The SDK is `@modelcontextprotocol/ext-apps` (an `App` class that receives tool results, calls server tools, and updates model context). Supported clients: Claude (web + desktop), Goose, VS Code Insiders, and ChatGPT. — [MCP blog: MCP Apps (2026-01-26)](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)
- **Spec details:** MIME type `text/html;profile=mcp-app`. Tool visibility defaults to `["model","app"]`. App-only tools (`["app"]`) are hidden from the model and callable only by the UI. CSP is default-deny, with `connectDomains`/`resourceDomains`/`frameDomains` allowlists. Host context includes theme (light/dark), `displayMode` (`inline`/`fullscreen`/`pip`), container dimensions, and CSS variables. — [MCP Apps spec](https://raw.githubusercontent.com/modelcontextprotocol/ext-apps/main/specification/2026-01-26/apps.mdx)
- **Messages the view can send:** `tools/call`, `resources/read`, `ui/message` (adds a chat message, may need consent), `ui/update-model-context` (overwrites stored context for future turns), `ui/open-link`, and `ui/request-display-mode`. **Host-to-view notifications:** `tool-input`, `tool-input-partial` (streamed, best-effort), `tool-result`, and `tool-cancelled`. — [MCP Apps spec](https://raw.githubusercontent.com/modelcontextprotocol/ext-apps/main/specification/2026-01-26/apps.mdx)
- **Graceful degradation:** a server should check the client's `io.modelcontextprotocol/ui` capability before registering UI tools. Tools "must still return a meaningful `content` array". Keep the HTML template as a predeclared resource and send data through tool results. Provide fallback theme values. Request minimal domains. Use `ui/update-model-context` for context only and `ui/message` when a follow-up is wanted. — [MCP Apps spec](https://raw.githubusercontent.com/modelcontextprotocol/ext-apps/main/specification/2026-01-26/apps.mdx)
- **Security model:** sandboxing, hosts may review the HTML, loggable JSON-RPC, and hosts can require user consent for UI-initiated tool calls. — [MCP blog: MCP Apps](https://blog.modelcontextprotocol.io/posts/2026-01-26-mcp-apps/)
- 2026-07-28 ships MCP Apps under the new versioned extensions framework, and Claude already supports it. — [Claude blog (2026-07-28)](https://claude.com/blog/bringing-mcp-2026-07-28-to-claude)
- A May 27, 2026 bug report says an MCP Apps UI resource did not render in Claude Desktop or claude.ai. I saw no resolution. — [ext-apps issue #671](https://github.com/modelcontextprotocol/ext-apps/issues/671) (search snippet)
- Claude Code hides `ui://` resources from `@` and resource lists. Reading them by URI still works. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)

### Inferences
- High-value views for this server:
  - (a) An **initiative tracker**, attached to `start_encounter`/`get_encounter`/`next_turn`. HP bars and conditions update from `tool-result`, and the player can click a target, which calls app-only tools such as `encounter_apply_damage`.
  - (b) A **character sheet**, attached to `get_character`.
  - (c) A **dice tray**, attached to `roll`/`roll_check`, showing the animated result. The server rolls (authoritative), and the UI only renders.
  - (d) **Character creation** as a guided form: an alternative to elicitation with richer UI.
- App-only tools (`visibility: ["app"]`) let the UI do fine-grained edits (toggle a condition, adjust HP) without adding model-visible tools. This directly helps the tool-count problem.
- When a UI action should change the story, use `ui/message` ("Thorn attacks the goblin"), so the DM model narrates instead of the state changing silently.
- Claude Code is a terminal, so text output stays the main channel there. The feature branch `feat/encounter-artifact-generation` suggests artifact-style output is already being explored. MCP Apps is the standards-based route for Desktop and web.

### Gaps
- I didn't check OpenAI Apps SDK specifics (it now builds on MCP Apps) or mcp-ui, beyond ChatGPT appearing in the client list.
- I didn't confirm whether Claude Desktop renders MCP Apps from **local stdio** servers, as opposed to remote connectors. The Jan 2026 announcement says "web and desktop" without separating transports.

## 5. Distribution and onboarding

### Takeaway
For a local Node stdio server, an **MCPB bundle** (`.mcpb`, formerly `.dxt`) gives Claude Desktop users a one-click install. It bundles the Node runtime and generates a settings UI from `user_config`. However, Claude's directory **no longer accepts MCPB submissions**. Directory distribution of local servers goes through **plugins**, and remote servers are recommended for reaching every surface.

### Cited Findings
- **What an MCPB is:** a zip of a local stdio server plus `manifest.json`. Claude Desktop installs it with a double-click, a drag-drop, or Settings → Extensions → Advanced settings → Install Extension…. The install UI shows details and permissions and collects required settings. Installation is per user. — [Claude docs: Build a desktop extension with MCPB](https://claude.com/docs/connectors/building/mcpb)
- **Node.js is "strongly recommended"** because it's included with Claude Desktop on macOS and Windows, so users need no separate runtime. Declare platforms in `compatibility` (darwin, win32) and test on both. — [Claude docs: MCPB](https://claude.com/docs/connectors/building/mcpb)
- **CLI:** `npm install -g @anthropic-ai/mcpb`, then `mcpb init`, then `mcpb pack`. A `user_config` section auto-generates a settings UI. Recommended icon: 512×512 PNG. — [Claude docs: MCPB](https://claude.com/docs/connectors/building/mcpb)
- Fields marked `"sensitive": true` go to the OS keychain or credential manager. The extension changed from `.dxt` to `.mcpb` in Sep 2025. — [modelcontextprotocol/mcpb](https://github.com/modelcontextprotocol/mcpb) (via search summary)
- "Desktop extension listings in the directory are deprecated, and the directory no longer accepts MCPB submissions. To distribute a local MCP server through the directory, include it in a plugin." — [Claude docs: MCPB](https://claude.com/docs/connectors/building/mcpb)
- **Claude Code onboarding:** a project-scoped `.mcp.json` is shared via git. `${VAR}` and `${VAR:-default}` expansion is supported. Scope precedence is local > project > user > plugin > claude.ai connectors. — [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)

### Inferences
- **Non-developer path:** ship a `.mcpb` with compiled `dist/`, production `node_modules`, the `srd/`, `lore/`, and `campaign-seed.json` assets, and a `user_config` for the save-data directory (`data/` should live in a user-writable location, not inside the bundle install directory). Players then never touch Node, npm, or JSON config.
- **Claude Code path:** a plugin that bundles the MCP server, the `dm` skill, and prompts would give one-step install and directory eligibility.
- The current dependence on cwd-relative `data/characters/` should be checked before bundling, since the MCPB working directory is not the repo.

### Gaps
- I didn't fetch the MCPB `MANIFEST.md` for exact field names (`server.mcp_config`, `${__dirname}`, `${user_config.x}` substitution).
- I didn't research registries beyond Claude's directory (the official MCP Registry, Smithery).
