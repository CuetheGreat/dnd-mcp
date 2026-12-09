# AI Game Master Practices: Randomness, Oracles, and LLM-GM Failure Modes

Scope: how LLM GMs and AI-assisted solo RPG tools use randomness and oracles, which failure modes they guard against, and what this means for a D&D 5e MCP server whose Claude DM calls an `oracle` tool (d100 vs likelihood 15/30/50/70/85; extremes give "yes, and"/"no, but"; doubles add one of 6 generic random-event strings).

Source quality: most academic work here is arXiv preprints or small user studies (n ~ 12). Commercial-tool claims are self-reported marketing. Below, "evidence" means a cited study or primary doc. "Opinion" means a blog, forum post or design argument.

---

## 1. Known LLM-GM failure modes, and the evidence for them

### Takeaway
There is real but scattered evidence for four failure modes. LLM GMs over-accommodate the player. LLM stories default to positive, low-suspense arcs. LLM plots repeat the same elements across runs and across models. LLMs lose state over long sessions. No single paper measures all of them in one GM benchmark. Sycophancy is well documented for LLMs in general and only lightly documented for GMs in particular.

### Cited Findings
- **Over-permissive or passive GM (direct GM evidence, small n).** Jørgensen et al., ACM CUI 2025, compared a single-prompt "static" GPT-4 GM (v1) with an agentic version (v2: a Narrator ReAct agent with tools plus a background Archivist agent that updates world state). The study had 12 participants in counterbalanced order. Participants called v1 "overly permissive", said it "stalemated" the pace and followed a predictable path. P5: "[v2] feels like being guided by a game master, but in [v1] I am guiding the game master." v2 won on 9 of 14 Player Experience Inventory constructs, including curiosity, immersion, story interest and coherent story. The authors warn the sample is small. — [Jørgensen et al. 2025, arXiv 2502.19519](https://arxiv.org/html/2502.19519v1)
- **Forgetting and drift (same study).** In v1, long sessions overflowed the context window and early content was "forgotten". Players saw the GM forget items they had just picked up. Story details drifted (enemy and item counts changed), and outcomes departed from what the player intended. — [Jørgensen et al. 2025](https://arxiv.org/html/2502.19519v1)
- **No dice in that system.** The v2 Battle tool takes *qualitative* hit-chance and severity labels that the Narrator picks (Low/Medium/High). The paper does not say how the outcome is generated. So even the "better" design let the LLM choose its own odds. — [Jørgensen et al. 2025](https://arxiv.org/html/2502.19519v1)
- **Positivity and low suspense in LLM stories (evidence, EMNLP 2024).** Compared with human writers, LLM stories have "more uniformly positive, less complex story arcs". They put turning points earlier and have less suspense and fewer setbacks. They often fail to build the major setback and the climax. Explicitly adding discourse features (arcs, turning points) improved diversity, suspense and arousal by over 40%. — [Tian et al. 2024, "Are LLMs Capable of Generating Human-Level Narratives?", EMNLP](https://aclanthology.org/2024.emnlp-main.978) / [arXiv 2407.13248](https://arxiv.org/abs/2407.13248v2)
- **Positive-ending bias (evidence, 2023).** Under a standard prompt, every ChatGPT-generated game story was classified as "positive". The authors attribute this to training data and alignment. — [ICCE Berlin 2023, "Journey of ChatGPT from Prompts to Stories in Games"](https://flore.unifi.it/retrieve/e2e57b65-4c38-49ba-8f0d-3afa5ca4bea1/ICCE_Berlin_2023___Journey_of_ChatGPT_from_Prompts_to_Stories_in_Games__the_Positive__the_Negative__and_the_Neutral.pdf)
- **LLMs judge suspense poorly (evidence, 2025).** LMs can tell whether a text is meant to be suspenseful. They cannot estimate *how much* suspense it has the way humans do. — [arXiv 2508.15794](https://arxiv.org/html/2508.15794v1)
- **Repetition and genericity across generations (evidence, PNAS 2025).** "Echoes in AI" (Xu et al., Microsoft) found that GPT-4 and LLaMA-3 story continuations reuse the same idiosyncratic plot elements across generations *and across different models*. Human plots were rarely echoed. Example: from one Kafka prompt, a bakery showed up as a landmark in 16 of 100 generations. The authors define a "Sui Generis" uniqueness score. — [arXiv 2501.00273](https://arxiv.org/abs/2501.00273v1); [PNAS/PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC12415252)
- **State and rule consistency (evidence, benchmark).** RPGBench found that frontier LLMs write engaging stories but "struggle to implement consistent, verifiable game mechanics, especially in long or complex scenarios." — [Yu et al. 2025, RPGBench, arXiv 2502.00595](https://arxiv.org/abs/2502.00595)
- **Hallucination and agency (evidence, AIIDE 2023).** CALYPSO (Zhu, Martin, Head, Callison-Burch) used GPT-3/ChatGPT as a DM's assistant. It "suffers from frequent hallucinations", and the authors argue LLMs fit assistant roles better than sole-GM roles, so the human keeps creative control. — [CALYPSO, arXiv 2308.07540](https://arxiv.org/abs/2308.07540v1); [AIIDE proceedings](https://ojs.aaai.org/index.php/AIIDE/article/view/27534)
- **Full-GM systems are now being evaluated for player agency.** CriticaLLM (Oct 2026) runs whole TTRPG games and measures the diversity of plots and antagonists across four LLMs. A search snippet says it defines sycophancy as favoring the user over the truth or the rules, and asks players whether their choices mattered and whether refused actions felt legitimate. I could not confirm these details from the abstract page. — [arXiv 2610.21525](https://arxiv.org/abs/2610.21525)
- **General sycophancy (well-established background, from prior knowledge; I did not re-fetch it this session).** RLHF-trained assistants tend to agree with the user's stated views and preferences. — [Sharma et al. 2023, "Towards Understanding Sycophancy in Language Models", arXiv 2310.13548](https://arxiv.org/abs/2310.13548)

### Inferences
- A model that is biased toward positive arcs and agreeing with the user will, when it answers "does the guard believe me?" itself, skew toward yes. This is the strongest justification for a tool-side oracle. It is inferred from the general findings above. No GM study measures yes rates directly.
- The "Echoes" result means asking the LLM to "invent a random complication" will converge on the same few tropes over a long campaign. A random event string from a *fixed list of 6* has the same problem in a different form: after a few sessions, players will see repeats.
- The agentic v2 design (narrator plus separate state keeper, tools with few-shot descriptions) beat a single prompt. That supports tool-mediated canon. This server's campaign log and oracle already follow that pattern.

### Gaps
- I found no study that measures how often an LLM GM says yes to player requests, or a sycophancy rate specific to GMs.
- I found no study of the 2025 AI Dungeon play-session work beyond a snippet: genre prompts "sometimes amplify underlying algorithmic bias" ([raco.cat](https://raco.cat/index.php/Hipertext/article/view/433301/527575)). I could not fetch the Labyrinth AI-GM paper from UPenn: the PDF was too large ([link](https://www.cis.upenn.edu/~ccb/publications/labyrinth-ai-gm.pdf)).
- I could not confirm r/AIDungeon and r/Solo_Roleplaying community complaints at the post level in this session.

---

## 2. Patterns that help

### Takeaway
The established solo-RPG pattern, Mythic GME, already contains most of the improvements this oracle needs. When a random event fires, it picks a *real* NPC or thread from maintained lists. It adds a two-word Meaning Table prompt (verb + noun). It tracks a Chaos Factor that shifts the odds as play goes in or out of control. An existing Mythic MCP server exposes exactly these. Tension discourse features are supported by Tian et al.'s 40% improvement.

### Cited Findings
- **Mythic GME as an MCP server (primary doc).** Tools:
  - `roll_fate`: yes/no, possibly Exceptional, based on odds and Chaos Factor. On doubles, a Random Event automatically rolls Event Focus.
  - `event_focus`: rolls the Event Focus table plus a Meaning Table, and rolls the Characters or Threads list "when relevant".
  - `check_scene`: d10 vs Chaos, giving Normal, Altered or Interrupted.
  - Chaos controls: `get_chaos`, `set_chaos` (1-9), `adjust_chaos`.
  - `characters`/`threads` lists: add, remove, list, roll. Adding a name up to 3 times weights it more heavily.
  - `meaning`: 48 thematic tables.
  - Scene `end` with `in_control` lowers Chaos and `out_of_control` raises it.
  - Guidance: treat Interrupts and Random Events "as prompts to build on, using the two-word meaning as inspiration."
  — [mcp-mythic README (Val.town)](https://www.val.town/embed/x/dcm31/mcp-mythic/README.md)
- **The Event Focus table (d100) grounds events in campaign state.**

  | Roll | Focus | Auto-rolls |
  |---|---|---|
  | 1-10 | Remote/Ambiguous Event | Actions |
  | 11-20 | New NPC | Descriptions |
  | 21-50 | NPC Action / Negative / Positive | rolls the Characters list |
  | 51-70 | Move Toward / Away From / Close Thread | rolls the Threads list |
  | 71-85 | PC Negative / Positive | Actions |
  | 86-100 | Current Context | Actions |

  — [mcp-mythic README](https://www.val.town/embed/x/dcm31/mcp-mythic/README.md). So about 50% of random events target an existing NPC or thread.
- **Standard practitioner workflow (opinion).** Mythic (or another oracle) handles the mechanics: fate rolls, random events. The LLM only narrates and voices NPCs, and the player feeds it the roll results. — [kingcounty substack "My Solo RPG Setup"](https://kingcounty.substack.com/p/my-solo-rpg-setup); [GME + ChatGPT guide](https://garden-53r.pages.dev/garden/gme-gpt-pt1); [Statuo's Guide (Rentry)](https://rentry.co/StatuoTTRPG). Statuo frames the LLM as a "co-GM" for narrative while the player does the number crunching, and stresses that solo play depends on surprise.
- **Oracle: Universal Solo Roleplaying** ships an "AI oracle prompt" so an LLM can interpret its random tables (developer's own claim). — [Patreon dev update](https://www.patreon.com/OracleRPG/posts/developer-update-154077908)
- **Tension features help (evidence).** Making arcs and turning points explicit raised suspense, arousal and diversity by over 40% in neural storytelling. — [Tian et al. 2024](https://aclanthology.org/2024.emnlp-main.978)
- **Context filtering (commercial, self-reported).** Friends & Fables' Franz searches "long term memories, lore, and entities" before narrating and puts what it finds into a player-editable "Working Context". Separate post-processing LLMs update location, inventory and quest state. A single message can trigger "a dozen different requests to various LLMs." — [fables.gg "How Franz Works"](https://fables.gg/blog/how-franz-works)
- **Canonical state keeper.** The Archivist agent in Jørgensen et al. writes world-state updates after each narration, and this improved coherence. — [arXiv 2502.19519](https://arxiv.org/html/2502.19519v1)

### Inferences
These are design recommendations for this server's `oracle`, derived from the patterns above:
- **Replace the 6 generic random-event strings with an Event Focus roll over real campaign state.** On doubles, roll a focus such as NPC action, thread move toward/away/close, PC positive/negative, remote event, or new NPC. Then pick a concrete referent *tool-side*: a real NPC (with its motive and disposition), an active quest, an unrevealed secret (as foreshadowing: "hint at" without revealing), or the current location. Fall back to a generic focus only when the lists are empty. This is a close port of Mythic, and campaign.ts already holds the lists.
- **Add a verb + noun meaning pair** from a table rather than prose. Mythic's guidance treats it as "inspiration". Two words leave the LLM room to fit the scene while still breaking its default tropes (the Echoes finding).
- **A chaos or tension meter.** Persist a 1-9 value on the campaign. Shift odds by it (Mythic-style), and widen the doubles window when it is high. Let the DM adjust it at scene end (in control lowers it, out of control raises it). This counters the "stalemated", low-setback tendency.
- **Avoid repeats.** Keep the last N event focuses or referents and reroll or down-weight duplicates. Mythic's "add up to 3x" weighting suggests the reverse knob too: weight important threads up.
- **Respect lines and veils.** Filter out referents or meaning words that touch a line. Mark veiled topics as "off screen only". The oracle should never surface a line as an event. This is an inference: no source above covers it, though it is standard safety-tool practice.
- **Write the result to the log** (question, likelihood, roll, answer, event) so it becomes canon and the DM cannot quietly reverse it later. This mirrors the Archivist pattern.

### Gaps
- I found no published A/B evidence that grounded events beat generic ones for LLM narrators specifically. The case rests on Mythic's long use by humans, plus the inference from the Echoes and positivity findings.
- I did not confirm Ironsworn/Starforged oracle conventions this session (for example the "Ask the Oracle" move with "almost certain…small chance" odds and match results). They are known to be similar in spirit, but I have no citation.

---

## 3. How existing AI-GM tools implement oracles and tension

### Takeaway
Commercial AI GMs (Friends & Fables, AI Dungeon) describe outcomes as decided by the LLM "on the fly". The ones that document anything describe memory and state pipelines, not random oracles. The real oracle and tension mechanics live in the solo-RPG ecosystem: Mythic MCP, Foundry Mythic modules, and Mythic-in-ChatGPT workflows.

### Cited Findings
- **Friends & Fables.** Franz runs 5e checks, saves and damage, and tracks HP, inventory and conditions. In its own words, other decisions are "probabilistic as the decisions need to be made by the AI on the fly." There is no mention of a random oracle for world questions. — [fables.gg "How Franz Works"](https://fables.gg/blog/how-franz-works); [patch notes: combat](https://fables.gg/patch-notes/prepare-for-combat)
- **mcp-mythic** (Val.town MCP server) gives full Fate Chart, Chaos, Event Focus, Meaning Tables, and Characters and Threads lists (see section 2). — [README](https://www.val.town/embed/x/dcm31/mcp-mythic/README.md)
- **Other MCP or RPG packages surfaced but not inspected:**
  - jnaskali rpg-mcp: per its listing, dice, success checks and random events, no Chaos. — [lobehub](https://lobehub.com/mcp/jnaskali-rpg-mcp)
  - `@mythxengine/mcp-server` — [socket.dev](https://socket.dev/npm/package/@mythxengine/mcp-server)
  - fritzprix role-playing-mcp-server — [ecosyste.ms](https://awesome.ecosyste.ms/api/v1/projects/github.com%2Ffritzprix%2Frole-playing-mcp-server)
  - solo-rpg-lib — [unpkg](https://app.unpkg.com/solo-rpg-lib@0.9.15/files/README.md)
  - Foundry Mythic GME Tools (not MCP) — [GitHub](https://github.com/saif-ellafi/foundryvtt-mythic-gme)
- **Academic agentic GM (Jørgensen et al.)** used tools for wounds, healing and battle, but the LLM chose the qualitative odds. — [arXiv 2502.19519](https://arxiv.org/html/2502.19519v1)

### Inferences
- With Chaos plus grounded Event Focus, this server would be closer to Mythic's proven model than any commercial AI GM documents itself to be.

### Gaps
- I did not research AI Realm or Intra. I found no technical documentation of their oracle mechanics, if they have any.
- I did not inspect the source of the other MCP RPG servers listed above.

---

## 4. Are LLMs biased at "random" choice? (Justifying tool-side randomness and selection)

### Takeaway
Yes. Several studies (preprints, plus one widely reported informal experiment) show that LLMs asked for random numbers or coin flips are near-deterministic and copy human biases, sometimes amplifying them. RLHF reduces output diversity. Both the roll *and* the choice of which NPC, thread or secret an event touches should happen in code.

### Cited Findings
- **Coin flips.** GPT-4 and Llama 3 "exhibit and exacerbate nearly every human bias we test", including a heads preference (especially on the first flip) and avoidance of long runs. GPT-3.5 was more random. — [Van Koevering & Kleinberg 2024, arXiv 2406.00092](https://arxiv.org/abs/2406.00092v1)
- **Random numbers.** LLMs asked for random numbers often answer deterministically. Results vary by model and by *prompt language*, and the author attributes this to training-data biases. — [Coronado-Blázquez 2025, arXiv 2502.19965](https://arxiv.org/abs/2502.19965v1)
- **Informal experiment.** Gramener asked for a number from 0 to 100. Claude 3 Haiku picked 42, Gemini 72, and GPT-3.5 47. The models showed human-like avoidance of round and extreme numbers "even at high temperature". — [TechCrunch 2024](https://techcrunch.com/2024/05/28/ai-models-have-favorite-numbers-because-they-think-theyre-people)
- **RLHF reduces output diversity compared with SFT** (cited in a secondary article; I did not trace the primary source). — [Towards Data Science](https://towardsdatascience.com/how-many-guesses-does-it-take-to-crack-an-ais-random-number/)
- **Selection convergence.** The cross-model plot echoes (PNAS 2025) show the same convergence at the level of story choices. — [arXiv 2501.00273](https://arxiv.org/abs/2501.00273v1)

### Inferences
- If the DM picks "a random NPC", it will repeatedly pick the most salient or most recent one. Tool-side uniform or weighted selection over `npcs`, `quests` and `secrets` fixes this and is cheap.
- The tool should do the roll *before* the LLM sees it, and return the result as a commitment. The DM prompt already says "every random outcome comes from a tool".

### Gaps
- I found no study of LLM bias when choosing among named entities (as opposed to numbers or coins). The extension is an inference.

---

## 5. What should the tool response contain to steer an LLM narrator?

### Takeaway
Return a compact, structured result: the verdict and the roll as a one-line summary, then concrete referents from campaign state, a two-word prompt, short interpretation guidance and constraints. Avoid prose the model would just copy. Mythic's "treat results as prompts to build on" and the agentic study's few-shot tool descriptions are the closest evidence. Much of this section is design inference.

### Cited Findings
- Mythic-style output pairs a verdict with Event Focus plus a two-word meaning and a rolled Character or Thread, and tells the narrator to interpret rather than recite. — [mcp-mythic README](https://www.val.town/embed/x/dcm31/mcp-mythic/README.md)
- Tool descriptions that say when to use the tool, give examples, define the JSON input format and set per-turn usage limits helped the agentic GM. — [Jørgensen et al. 2025](https://arxiv.org/html/2502.19519v1)
- Explicit structure (turning points, setbacks) given to the generator improves suspense. — [Tian et al. 2024](https://aclanthology.org/2024.emnlp-main.978)
- Giving the model only the relevant context ("the right context at the right time and nothing more") is Franz's stated design principle (self-reported). — [fables.gg](https://fables.gg/blog/how-franz-works)

### Inferences
A suggested response shape for this server (design proposal, not tested):
- `line`: "Likely (70): d100 23 → Yes" (the existing summary.ts convention). On extremes: "Yes, and…" / "No, but…".
- `answer`, `roll`, `threshold`, `exceptional`, `chaos` (if added).
- `event` (doubles only):
  - `focus`, e.g. "NPC action (negative)" or "Move away from thread".
  - `referent`: `{ kind: "npc"|"quest"|"secret"|"location", name, motive/disposition or status }`.
  - `meaning: ["betray", "supplies"]`.
  - `guidance`: one sentence, e.g. "Show this through the NPC's motive. Hint at the secret, do not reveal it."
- `constraints`: lines to avoid. Veils are handled off screen. "This answer is canon; logged as entry #N."
- Do not return finished narration. Return referents and keywords so the LLM fits them to the scene and the result does not converge on the stock tropes from the Echoes finding.
- Keep it short. The value is concrete names and verbs the model would not have picked on its own.

### Gaps
- I found no controlled comparison of tool-response formats for LLM narrators (keywords vs prose vs structured JSON). This section rests on Mythic practice, the general tool-design findings and inference.
