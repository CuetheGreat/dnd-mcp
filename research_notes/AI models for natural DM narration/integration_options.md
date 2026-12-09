# Integration routes for handing narration/dialogue to a second model from a TypeScript stdio MCP server (as of 2026-12-08)

Context: dnd_mcp is a stdio MCP server on `@modelcontextprotocol/sdk` v1.32. The host model (Claude in Claude Code / Claude Desktop) narrates from a persona prompt; the server owns dice, rules and campaign state. Goal: better NPC dialogue and narration.

## 1. MCP sampling (sampling/createMessage): client support, server control, approval, model choice

### Takeaway
Sampling is a dead end for this project. The MCP spec deprecated it in protocol revision 2026-07-28 (SEP-2577), and the spec now tells existing implementations to call LLM provider APIs directly. Neither Claude Code nor Claude Desktop/claude.ai supports it. Even where it works (VS Code / GitHub Copilot), the server can only *hint* at a model. The client picks the model and may rewrite the system prompt.

### Cited Findings
- **Deprecated:** "The Sampling feature is deprecated as of protocol version `2026-07-28` (SEP-2577)... it remains in the specification for at least twelve months after this revision's release before it becomes eligible for removal. New implementations **SHOULD NOT** adopt it; existing implementations **SHOULD** migrate to integrating directly with LLM provider APIs." — [MCP spec 2026-07-28, Sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- SEP-2577 also deprecated roots and logging. The earliest removal is the first spec revision released on or after 2027-07-28 (secondary source, dated 2026-10-18/24). — [DevelopersDigest, MCP client features 2026](https://www.developersdigest.tech/blog/mcp-client-features-explained-2026)
- **Mechanics changed in 2026-07-28:** the server no longer sends a standalone request. It returns an `InputRequiredResult` that carries the `sampling/createMessage` request. The client then retries the original `tools/call` with `inputResponses`. Client capabilities are now declared per request in `_meta["io.modelcontextprotocol/clientCapabilities"]`. — [MCP spec 2026-07-28, Sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- **What the server controls:**
  - `messages`, `systemPrompt`, `maxTokens` (required), `temperature`, `stopSequences`, `metadata`.
  - `modelPreferences`: `hints` (substring model names) plus `costPriority`, `speedPriority` and `intelligencePriority` (0-1).
  - Optional `tools`/`toolChoice`, only if the client declares `sampling.tools`.
  - — [MCP spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- **What the client can override:**
  - "Hints are advisory—clients make final model selection"; "Clients **MAY** map hints to equivalent models from different providers."
  - For `systemPrompt`: "The client **MAY** modify or ignore this field without communicating this to the server."
  - "The client **MUST** respect the `maxTokens` parameter." It MAY modify or ignore temperature, stopSequences and metadata.
  - The result carries a `model` field naming the model actually used.
  - — [MCP spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- **Approval:** "there **SHOULD** always be a human in the loop with the ability to deny sampling requests." Apps SHOULD let users view and edit prompts before sending and review responses before delivery. This is a SHOULD, not a MUST, so per-request approval varies by client. — [MCP spec 2025-11-25, Sampling](https://modelcontextprotocol.io/specification/2025-11-25/client/sampling)
- **`includeContext`:** the values "thisServer" and "allServers" are deprecated (SEP-2596; soft-deprecated in 2025-11-25). So a sampled model does not get the host conversation; the server must pack all needed context into `messages`. — [MCP spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling); [MCP spec 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/client/sampling)
- **Claude Code:** no sampling support. Issue #1785, "Support for MCP Sampling to leverage Claude Max subscriptions" (opened June 2025):
  - It is still open. The only Anthropic staff reply is from June 9, 2025 ("We're looking into this!").
  - A user reported the error "session does not support sampling".
  - A July 2026 comment notes the deprecation makes adoption unlikely.
  - — [anthropics/claude-code#1785](https://github.com/anthropics/claude-code/issues/1785)
- **Client matrix, read 2026-10-18 from each client's docs:**
  - Sampling: Claude Code not listed; Claude Desktop/claude.ai **No** (cites Anthropic connector docs saying the client "does not yet support sampling"); VS Code / GitHub Copilot **Yes**; GitHub Copilot CLI **Yes**; Cursor not listed; Codex CLI not listed.
  - goose **No**: it "stopped advertising and handling it after deprecation". Zed **No**. LangChain adapters and Mastra **No**.
  - Elicitation: Claude Code, Cursor, VS Code, Codex and goose **Yes**.
  - — [DevelopersDigest](https://www.developersdigest.tech/blog/mcp-client-features-explained-2026)
- A third-party matrix claims Claude Desktop shipped sampling at version 0.7.5 (late 2025). This conflicts with the source above, and I found no Anthropic doc confirming it. — [cappylab client capability matrix](https://cappylab.github.io/discord-mcp/operations/clients/), contradicted by [DevelopersDigest](https://www.developersdigest.tech/blog/mcp-client-features-explained-2026)
- **VS Code:** sampling uses "the models and subscriptions the user has configured". When modelPreferences are given, "VS Code will pick from the allowed models". Users set allowed models per server in a "Configure Model Access" dialog and can inspect requests via "MCP: List Servers → Show Sampling Requests". — [VS Code MCP developer guide](https://code.visualstudio.com/api/extension-guides/ai/mcp) (via search snippet; page not fetched in full)
- **SDK status:**
  - The TypeScript SDK's latest release is **2.5.0 (Dec 8, 2026)**. The v1 line's latest is **1.32.2 (Oct 23, 2026)**, a backport release.
  - 2.4.0 added Skills over MCP (SEP-2640) and works on protocol revisions 2025-11-25 and 2026-07-28.
  - None of the recent release notes mention sampling.
  - — [typescript-sdk releases](https://github.com/modelcontextprotocol/typescript-sdk/releases)

### Inferences
- For a single player in Claude Code or Claude Desktop, sampling would fail at runtime today. Even if Anthropic shipped it, the client would almost certainly route it to the same Claude model the user already has. The server cannot force "a different model"; it can only hint.
- Sampling's one real attraction was billing through the user's subscription with no API key, and that is the very feature request Anthropic has left open. Without that, sampling has nothing over a direct API call.
- If kept at all, sampling should be an optional path: check for the client's sampling capability, and fall back to something else when it is missing.

### Gaps
- I found no official Anthropic page (fetched directly) stating current sampling support for Claude Desktop or claude.ai. The "does not yet support sampling" quote comes through a secondary source. The claude.com connectors FAQ URL returned 404.
- I did not confirm Cursor's sampling support from Cursor's own docs.
- I did not verify the exact v1.32 SDK method name for sampling. From memory it is `server.server.createMessage(...)` on the low-level `Server` behind `McpServer`; this is unverified.

## 2. Calling a provider API directly from the server (Anthropic, OpenAI, Google, OpenRouter) with a user-supplied key

### Takeaway
This is the route the MCP spec itself now recommends. The server calls the provider with a key the user supplies through an env var (Claude Code `.mcp.json` env) or an MCPB `user_config` field marked `sensitive`. Cost is per token and small for dialogue-sized outputs. Failure handling is entirely the server's job. The simplest fallback is to return the raw facts and let the host model narrate as it does today.

### Cited Findings
- The spec's migration guidance is that existing sampling implementations "SHOULD migrate to integrating directly with LLM provider APIs." — [MCP spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- **Key handling in an MCP bundle (Claude Desktop):**
  - `user_config` fields can be `string`, `number`, `boolean`, `directory` or `file`. String fields support `sensitive: true`, meaning "mask input and store securely".
  - `${user_config.KEY}` is substituted into `mcp_config`. The docs recommend env vars: "Environment variables are ideal for sensitive data", e.g. `"env": { "API_KEY": "${user_config.api_key}" }`.
  - `required` defaults to false.
  - — [MCPB MANIFEST.md](https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md)
  - The repo already maps `user_config.data_dir` to `DND_MCP_DATA_DIR` this way. — project CLAUDE.md (local file `/Users/clay/Projects/dnd_mcp/CLAUDE.md`)
- **Anthropic prices, per million tokens (input / output), official pricing page fetched 2026-12-08:**

  | Model | Input | Output | Notes |
  |---|---|---|---|
  | Claude Haiku 5.5 | $0.10 | $0.50 | Prompts up to 100K tokens; $0.50 / $2.50 over that |
  | Claude Haiku 4.5 | $1 | $5 | |
  | Claude Sonnet 5.5 | $2 | $10 | |
  | Claude Sonnet 5 | $2 | $10 | Introductory price made permanent |
  | Claude Opus 5.5 | $4 | $20 | |
  | Claude Fable 5.2 | $8 | $40 | |

  - Prompt-cache reads cost 0.1x input on most models, 0.05x on Opus 5.5 and Sonnet 5.5, and 0.025x on Fable 5.1/5.2. A 5-minute cache write costs 1.25x input.
  - Claude 4.7+ models use a tokenizer that produces "approximately 30% more tokens for the same text."
  - The API has no free tier; the minimum credit purchase is $5. Max, Ultra and Team plans include monthly API credits.
  - — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)
- **OpenRouter:**
  - "a drop-in replacement for OpenAI" (implements /chat/completions, /responses and /completions).
  - No markup on inference; a 5.5% card fee when buying credits ($0.80 minimum).
  - BYOK is free up to $25,000/month on pay-as-you-go, then 5%.
  - Prompts and completions are not logged by default. A Zero Data Retention tier is available. If no provider matches your privacy settings, the request fails.
  - It automatically falls back to another *provider* on error. The FAQ describes provider-level fallback, not switching models.
  - — [OpenRouter FAQ](https://openrouter.ai/docs/faq)
- **Cache economics:** a cached persona and world prompt makes repeat calls cheap. A 5-minute cache write pays off after one read. — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md)

### Inferences
- **Cost example:** one NPC line is about 2-4K input tokens (persona, NPC card, scene facts) and about 150-300 output tokens.
  - On Haiku 5.5 that is roughly $0.0005 per call.
  - On Sonnet 5.5 it is about $0.01 per call (2-4K × $2/M plus about 250 × $10/M ≈ $0.004-0.008 + $0.0025).
  - A 200-line session would cost cents on Haiku and about $1-2 on Sonnet.
  - These figures are derived from the price table, not measured.
- **Recommended shape:** one OpenAI-compatible client (`fetch` against a configurable `baseURL` + `model` + key). That single path covers OpenAI, OpenRouter (and through it Google/Anthropic/others), Ollama and LM Studio. Anthropic's native Messages API would be a second, optional path.
- **Privacy:** campaign text (NPC secrets, player actions) leaves the machine for whichever provider is configured. The README should say so plainly, and the feature should be opt-in (off when no key is set).
- **Failure handling:** use a timeout of about 10-20 s, with no retries or a single retry. On any error (no key, 401, 429, timeout, offline), the tool returns `{ delegated: false, reason }` plus the structured facts, and the host model narrates as it does today. Never block a game action on the narration call. Dice and state are committed before narration is requested.
- **Billing friction:** subscribers to Claude Pro or Max pay twice (subscription plus API) unless they use the API credits included with Max, Ultra or Team plans.

### Gaps
- I did not fetch current OpenAI or Google Gemini price pages, so I have no verified figures for GPT or Gemini models as of Dec 2026.
- I found no measured latency figures for any provider. The time-to-first-token and total latency for a 200-token reply are unsourced; from general experience it is typically 1-5 s, but this is not cited.
- MCPB docs do not say *how* `sensitive` values are stored (for example, the OS keychain).

## 3. Running a local model (Ollama, LM Studio, llama.cpp) from the server

### Takeaway
Ollama exposes an OpenAI-compatible endpoint at `http://localhost:11434/v1/`, so the same client code as route 2 works with no real key. The model stays private and offline. Quality for fiction depends on memory: 70B-class models need about 48 GB, and 24 GB GPUs run roughly 27-32B models. On typical laptops, quality and speed probably fall below the hosted Claude model already doing the narration.

### Cited Findings
- Ollama serves on localhost:11434. The OpenAI-compatible base URL is `http://localhost:11434/v1/`, and `/v1/chat/completions` is supported (a subset of the API).
  - Local requests need a placeholder API key, which is ignored. Cloud use needs `OLLAMA_API_KEY`.
  - Streaming (with `stream_options.include_usage`), JSON mode and `response_format` are supported.
  - — [Ollama OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility)
- **Hardware and model guidance (SEO-style 2026 guides; subjective, not verified against model cards):**
  - Llama 3.3 70B is called the best all-round local prose model, at about 42 GB at Q4_K_M ([PromptQuorum 2026](https://www.promptquorum.com/power-local-llm/best-local-llm-creative-writing-2026)). Another guide says it needs 48 GB ([llmhardware.io](https://llmhardware.io/guides/best-llm-for-writing-locally)).
  - 24 GB: the guides disagree. One picks Gemma 4 31B / Qwen3.8-27B at about 18-20 GB ([PromptQuorum](https://www.promptquorum.com/power-local-llm/best-local-llm-creative-writing)); another picks Qwen3 32B Q4_K_M at about 20 GB ([PromptQuorum 2026](https://www.promptquorum.com/power-local-llm/best-local-llm-creative-writing-2026)).
  - 16 GB: Mistral Small 22B Q4, about 13.5 GB ([llmhardware.io](https://llmhardware.io/guides/best-llm-for-writing-locally)).
  - 8 GB: a 7-8B model at Q5_K_M, e.g. the roleplay-tuned L3-8B-Stheno-v3.2 ([KoboldCpp review, dev.to](https://dev.to/jovan_chan_9500711396d4e6/koboldcpp-review-2026-local-llm-for-creative-writing-5b15)).
  - Budget another 2-6 GB for the KV cache on long scenes ([PromptQuorum](https://www.promptquorum.com/power-local-llm/best-local-llm-creative-writing)).

### Inferences
- Local is the right option only for players who want privacy, offline play or zero marginal cost, and who own a 24 GB+ GPU or a high-memory Apple Silicon Mac.
- The first call can include model load time (seconds to tens of seconds). The fallback logic from route 2 must cover "Ollama not running" (connection refused). Treat that as unavailable, not as an error that stalls the turn.
- LM Studio and llama.cpp's server also expose OpenAI-style endpoints. I did not verify this in this session (see Gaps), but if true, a single `baseURL` setting covers all three.

### Gaps
- I found no sourced tokens/second figures for specific hardware and model pairs. Speed is therefore unquantified here.
- LM Studio and llama.cpp server docs were not fetched, so their OpenAI-compatibility claims and default ports are unverified in this session.
- I found no rigorous benchmark comparing local models to Claude for dialogue or fiction quality. The local guides are subjective.

## 4. Alternatives that keep the host model writing but improve it

### Takeaway
These are the cheapest routes and need no keys:
1. Return NPC voice data with tool results (voice, speech tics, motive, sample lines).
2. Strengthen the existing `dm` prompt and skill.
3. In Claude Code only, ship a plugin subagent pinned to a different *Claude* model (for example `fable`/Fable 5.2 or `opus`) that writes the dialogue.

A Claude Code subagent cannot use a non-Anthropic model.

### Cited Findings
- **Subagent `model` frontmatter accepts:**
  - the aliases `sonnet`, `opus`, `haiku` and `fable`;
  - full IDs the `--model` flag accepts (e.g. `claude-opus-5-5`, `claude-sonnet-5`);
  - `inherit`.
  - A per-invocation `model` parameter overrides the definition.
  - The page lists only Anthropic models.
  - — [Claude Code subagents docs](https://code.claude.com/docs/en/sub-agents)
- **Plugin subagents:**
  - Plugins can ship subagents: "Plugin subagents come from plugins you've installed. They load automatically."
  - They do not support the `hooks`, `mcpServers` or `permissionMode` frontmatter.
  - "Subagents inherit the built-in tools and MCP tools available in the main conversation", and `tools: mcp__server__*` can scope them.
  - — [Claude Code subagents docs](https://code.claude.com/docs/en/sub-agents)
- **Existing hooks in this repo:**
  - The repo is already a Claude Code plugin with a `dm` skill in `skills/dm/`.
  - The `dm` MCP prompt serves `dm-persona.md` plus the adversary checklist for hosts without skills.
  - Campaign NPCs already carry `motive`, and lore NPCs have templates.
  - — project CLAUDE.md (`/Users/clay/Projects/dnd_mcp/CLAUDE.md`)
- **Fable pricing:** Fable 5.2 is Anthropic's highest-priced generally available tier ($8 / $40 per MTok) — [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing.md). I found no source ranking Fable above Opus or Sonnet for prose quality specifically.

### Inferences
- **Lowest effort, works in every client:**
  - Add an optional `voice` field (diction, tics, two or three example lines) to campaign NPCs and lore NPCs.
  - Have tools that touch an NPC (add_npc, update_npc, get_campaign, lore_find) return it, so the host has concrete voice anchors at the moment it writes.
  - Few-shot examples in context tend to shift style more than abstract rules do.
- **Subagent route (Claude Code only):**
  - A `narrator` agent in `agents/` with `model: fable` (or `opus`) and `tools: mcp__dnd_mcp__get_campaign, ...` (read-only).
  - The main DM calls it with a scene brief and gets prose back.
  - Costs: an extra model turn per use, so added latency, and subscription usage. A subagent starts with a cold context, so the brief must carry the facts.
  - It does not work in Claude Desktop or claude.ai.
- **MCP prompts** (`dm`, `recap`) are user-invoked templates, so they cannot inject per-turn guidance. Tool results are the only per-turn channel the server controls.

### Gaps
- I did not check whether Claude Desktop/claude.ai expose any per-connector model choice. I found nothing suggesting they do.
- I found no evidence comparing writing quality across Claude tiers for character dialogue.

## 5. Design patterns: what to delegate, keeping state consistent, carrying text back

### Takeaway
Delegate the narrowest piece: one NPC's spoken lines, or a short scene description. Do this *after* the server has committed the mechanics. Feed the second model a structured, server-built brief, and return its text as a clearly labeled field that the host may quote verbatim or adapt. The host model stays the orchestrator: it handles pacing, player agency and tool calls.

### Cited Findings
- **Sampling's design is the template:** with `includeContext` deprecated, context must be passed explicitly in `messages`; the sampled model does not see the host conversation. The same holds for any direct API call. — [MCP spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- Sampling messages "**SHOULD NOT** be retained between separate requests". The design assumes stateless calls. — [MCP spec 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling)
- **Existing reply pattern:** `reply(line, data)` sends a player-facing line first, then the JSON. This is the obvious slot for a `narration`/`dialogue` field. — project CLAUDE.md
- **Existing persona rules:** the server's instructions already demand turn-by-turn pacing, "never decide what the player's character does", and a distinct voice for each NPC. These are constraints a delegated writer must also obey. — dnd_mcp server instructions (in session)

### Inferences
- **Scope of delegation:** NPC dialogue only (one speaker, one beat) is the best first target.
  - It is bounded (50-150 words), and it is where a "voice" matters most.
  - It is low risk: the second model cannot move the plot, roll dice or speak for the player character.
  - Whole-scene narration is riskier. It is where pacing errors and agency violations happen, and it competes with the host model's own turn.
- **Proposed tool shape:** `npc_speak({ npc, intent, situation, maxWords })`.
  - The server builds the brief from the campaign record: NPC voice and motive, disposition, known facts, and the last N log entries.
  - It includes *only revealed* information. Unrevealed `secrets` are excluded unless the caller passes the specific secret the NPC is choosing to reveal. This prevents leaks, mirroring the oracle's rule that secret text never goes into player-facing lines.
  - It calls the configured model and returns `{ line, model, delegated: true }`, or `{ delegated: false, reason, brief }` so the host writes it instead.
- **State consistency:**
  - The delegated text is read-only output. It never mutates state.
  - Any fact the NPC states (a price, a name, a promise) that should persist is recorded by the host through the existing `add_log_entry`/`update_npc` tools after the player responds, which follows the existing "log after the player's choice" rule.
  - Optionally, store the line in the log so later briefs keep the voice consistent.
- **Guardrails in the system prompt for the second model:**
  - Do not narrate the PC's actions or feelings.
  - Do not invent mechanics or outcomes.
  - Stay under maxWords.
  - Plain text only.
  - Match the repo's style bans (for example, no "not X, but Y").
- **Choosing a route:**

  | Route | Requirements | Clients | Cost | Privacy | Failure mode |
  |---|---|---|---|---|---|
  | Voice data in tool results | Code only | All | Zero | Local | None |
  | Claude Code plugin subagent | Plugin agent file | Claude Code only | Subscription usage | Anthropic | Falls back to the main model |
  | Direct API via OpenAI-compatible client | User key (env / MCPB sensitive field) | All | Per-token, cents per session on small models | Text goes to the provider | Fall back to the host |
  | Local Ollama | GPU/RAM, Ollama running | All | Free | Fully local | Fall back to the host |
  | Sampling | Client support | VS Code / Copilot only | User's subscription | Client-controlled | Deprecated; not recommended |

### Gaps
- I found no published case study of an MCP game server delegating NPC dialogue to a second model, so these patterns are design inference, not documented practice.
- I found no data on whether players perceive a style mismatch when two models alternate voices within one scene.
