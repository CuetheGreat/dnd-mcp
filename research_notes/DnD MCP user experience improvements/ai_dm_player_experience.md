# AI Dungeon Master / AI-run TTRPG Player Experience: Expectations, Failure Modes, and Features That Help

Research date: 2026-12-05. Source-quality note up front: most 2026 "reviews" of AI DM products are published by competing AI DM products (StoryRoll, DungeonsDeep, Arcanum RPGs, RoleForge). Treat their product scores as biased. Treat complaints that show up across several independent outlets as more reliable than any one rating. The strongest evidence below is a peer-reviewed study (ChatRPG, ACM CUI 2025) and a large Hacker News thread (Jan 2025, 141 comments).

## Which AI DM / AI RPG products exist (as of 2026) and what players praise

### Takeaway
The market splits three ways. (1) Story-first sandboxes (AI Dungeon, Character.AI) win on improvisation and voice but have no rules. (2) 5e-rules platforms (Friends & Fables, AI Realm, TableForge, LoreKeeper, StoryRoll and others) sell themselves on engine-rolled dice, tracked sheets, battle maps and multiplayer. (3) General chatbots (ChatGPT/Claude/Gemini) improvise well but leave the player doing the bookkeeping. Across all three, players praise inventive improvisation, worldbuilding depth, multiplayer, and accurate state tracking.

### Cited Findings
- A hands-on comparison (StoryRoll founder, published 2026-03-12, updated 2026-11-19; 5 platforms played in 45-minute tests, 10 more reviewed from public pages) says ChatGPT/Claude/Gemini/Grok "improvises well and writes vivid scenes" but "forgot AC and class features, lost track of HP, and fudged rolls. The user becomes the bookkeeper." — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Same source: AI Dungeon had "the most inventive improvisation in the test" but "a slain goblin came back to life" and it has no D&D mechanics. Character.AI: "strong character voices," but no understanding of initiative, and "the content filter turned a sword fight into a pillow fight." Open-ended chat was removed for under-18 users in Nov 2025. — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Friends & Fables (AI GM "Franz"): 5e only, turn-based battlemap combat, map builder, scene images, multiplayer (friends join free on the host's plan). Free tier is 25 turns/day; paid is $19.95/$29.95/$39.95 plus credits. Called "the benchmark other platforms are measured against." — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Friends & Fables praise (competitor review, 2026-07-20): worldbuilding is the most-praised area (custom worlds, maps, NPCs, factions, quests, and a "lore dump" Franz draws on); up to 6 players, asynchronous; Franz "balances the narrative between players well"; real character sheets with HP/XP/stats visible; scene illustrations. — [DungeonsDeep, 2026](https://dungeonsdeep.ai/blog/friends-and-fables-review-2026)
- Newer 5e platforms market deterministic rules directly. TableForge: "The engine rolls the dice, not the AI," tracks spell slots and conditions, grid maps. LoreKeeper: "Rules resolve before the AI narrates"; 40 conditions, 8 damage types. RoleForge: deterministic engine, fog-of-war maps. AI and Dragons openly says the AI "isn't a perfect rules parser." AI Realm V2: 3D dice rolled from the character sheet, read-aloud narration. — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Latitude (maker of AI Dungeon) announced "Voyage," a shared-world multiplayer RPG with its own engine and skill checks, in open beta 2026-08-26. — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Hidden Door tracks characters, items, locations and story beats as engine-generated "cards," which the reviewer credits for coherent stories. The tradeoff is low player agency: "players coming from open-ended sandboxes will feel the walls fast." — [Arcanum RPGs, 2026 (search snippet; page returned 403)](https://arcanumrpgs.com/blog/hidden-door-review/)
- AI Dungeon's memory fixes are "Story Cards" and "Memory Banks." One hands-on test found the cards "held my main cast steady for twelve days," but auto-summarization dropped a major plot event. — [search summary of 2026 reviews](https://dungeonsdeep.ai/blog/ai-dungeon-review-2026), [promptplay](https://promptplay.io/apps/ai-dungeon)
- Several open-source Claude MCP DM servers exist: wyatt727/dnd-mcp (deterministic dice, campaign state, rules lookups), shawnrushefsky/dmcp (game state management), study-flamingo/gamemaster-mcp (local JSON campaign data), and Polloinfilzato/dm20-protocol (a fork, with a planned "Claudmaster" autonomous DM). — [lobehub wyatt727](https://lobehub.com/mcp/wyatt727-dnd-mcp), [glama dmcp](https://glama.ai/mcp/servers/shawnrushefsky/dmcp), [mcpservers gamemaster-mcp](https://mcpservers.org/servers/study-flamingo/gamemaster-mcp), [glama dm20](https://glama.ai/mcp/servers/@Polloinfilzato/dm20-protocol/blob/cbf6900cb2fc01fc6a99454830689d4d533f8dd0/README.md)
- HN commenters (Jan 2025) most often praised LLMs as DM *assistants*: "AI could definitely be useful to handle all the paperwork (fight resolution and so on)"; generating custom monsters with stats; and filling the gap for players with no group ("[would] pay money for an LLM dungeon master"). — [Hacker News, 2025-01-14](https://news.ycombinator.com/item?id=42698610)

### Inferences
- This MCP server already sits in category (2): engine dice, persisted sheets, SRD, and encounter tracking around a general-purpose LLM. That matches the architecture the 2026 market is converging on ("engine rolls, AI narrates"). Its gaps against the leaders are presentation: visible maps/grids, images, voice, and multiplayer.
- "Accurate bookkeeping" is the main reason players leave raw ChatGPT/Claude. Showing tracked state (HP, slots, conditions) to the player is the selling point, not just tracking it internally.

### Gaps
- I did not research Intra, Character.AI's dedicated RPG modes, LitRPG apps, or Foundry VTT / Roll20 AI modules. None turned up in the searches used here.
- I found no independent (non-competitor) 2025-2026 review of Friends & Fables or AI Realm. The PC Gamer feature on AI D&D could not be fetched (403), so its date and details are unconfirmed beyond search snippets.

## Most common complaints / failure modes

### Takeaway
The patterns most widely reported across independent sources, roughly in order: (1) memory and continuity loss, (2) rules and bookkeeping errors (HP, AC, wrong dice, dead monsters coming back), (3) no stakes, from sycophantic "yes-and" behavior and positivity bias, (4) the AI acting or resolving outcomes for the player, including wrapping up whole combats in one reply, and (5) repetitive stock phrasing and names ("Elara," "shivers down your spine"). Content filters that soften combat come up often for mainstream products. Latency and credit costs are product-level complaints.

### Cited Findings
**Memory / continuity (the most widely reported pattern)**
- Friends & Fables: reports of NPCs forgetting relationships, quests losing context mid-arc, and the AI "resetting" after scene transitions; worse on lower tiers. — [search summary of Arcanum/DungeonsDeep reviews, 2026](https://dungeonsdeep.ai/blog/friends-and-fables-review-2026)
- AI Realm: NPCs met "three sessions ago start behaving inconsistently," and some players called the late game "effectively broken" for long-term continuity. A November re-test found it improved but "still not strong." — [Arcanum RPGs AI Realm review, 2026 (search snippet)](https://arcanumrpgs.com/blog/ai-realm-review/)
- AI Dungeon: reviewers call memory the "biggest pain point according to community feedback"; free tier has about a 4k-token context. Reddit-sourced quote: "Best AI storytelling idea, but memory breaks often." — [aitestguide](https://aitestguide.com/ai-dungeon-review/), [dungeonsdeep](https://dungeonsdeep.ai/blog/ai-dungeon-review-2026)
- HN (Jan 2025), memory was the most common concern: "Your human GM will remember that funny remark from the session 3 years ago, but the LLM?" and "some RAG engineering is very necessary." — [Hacker News](https://news.ycombinator.com/item?id=42698610)
- Peer-reviewed: in a static single-prompt GPT-4 GM, "enemy counts and items changed unexpectedly," the GM forgot items the player had just picked up, and coherence degraded as context filled. — [ChatRPG, arXiv 2502.19519, Feb 2025 / ACM CUI 2025](https://arxiv.org/html/2502.19519v1)
- Forum (Oct 2025): a user's AI kept thinking it was "the start of the world over and over again," traced to a model memory limit (single anecdote). — [itch.io thread](https://itch.io/t/4920747/anyone-else-having-this-problem-where-the-ai-keeps-thinking-its-the-start-of-the-world-over-and-over-again)

**Rules / bookkeeping errors**
- General chatbots "forgot AC and class features, lost track of HP, and fudged rolls." — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Friends & Fables let a reviewer roll a d4 for a Perception check, then apologized and asked for the d20. In narrative combat one creature was treated as both dead and alive. Combat encounters were off by default during a rework. — [DungeonsDeep, 2026](https://dungeonsdeep.ai/blog/friends-and-fables-review-2026)
- AI Realm applied "your Strength modifier" to an enemy's damage roll (citing a LowEndBox review). — [search summary via DungeonsDeep](https://dungeonsdeep.ai/blog/the-best-ai-dungeon-alternatives-in-2026)
- HN: "You also have to ask it to use python to dice roll for anything you want to potentially fail on." Object permanence and lore consistency are "all hard for an LLM." — [Hacker News, 2025](https://news.ycombinator.com/item?id=42698610)
- Claims that LLM DMs fudge dice "strategically" to keep players entertained appear in a Nov 2025 DEV article, but they are unsourced opinion. Its statistics ("hallucinations cut by 41.8%") have no citation. Do not rely on them. — [DEV Community, 2025-11-09](https://dev.to/pracode_2503/llms-as-dungeon-masters-can-ai-run-a-tabletop-game-without-cheating-425m)

**No stakes / sycophancy / positivity bias (widely reported)**
- HN: "the DM basically lets you craft the story by constantly doing a 'yes and'" (the commenter found it boring because "the stakes feel so low"); "LLMs are fine-tuned to be 'helpful assistants', so they're basically sycophantic"; "it's almost impossible for it to produce any kind of interpersonal drama or threat or danger." The Utrecht thesis under discussion reportedly found that 3 of 7 players cited "perceived lack of danger for their characters." — [Hacker News, 2025-01-14](https://news.ycombinator.com/item?id=42698610)
- ChatRPG participants found the static GM "overly permissive and accepted almost anything." The authors recommend giving NPCs their own motivations "so they don't simply placate the player." — [ChatRPG, 2025](https://arxiv.org/html/2502.19519v1)
- A solo-AI-play guide warns the LLM "likely has a positivity bias that will influence its answers to almost always be Yes," so it should not be the main yes/no oracle. — [Statuo's Guide, 2024-11, edited 2025-09](https://rentry.co/StatuoTTRPG)
- "AI GMs sometimes make every NPC too agreeable"; general-purpose models "optimize for satisfying the user," which makes the game feel less dangerous. — [StoryRoll best-AI-GM guide, 2026](https://storyroll.app/blog/best-ai-game-master-2026), [dunia.gg](https://dunia.gg/blog/ai-game-master)

**AI acting for the player / railroading / combat pacing**
- In ChatRPG's static version the GM "added actions the player never took": a participant's simple kick resulted in their own character tripping. — [ChatRPG, 2025](https://arxiv.org/html/2502.19519v1)
- A chatbot DM "would often try to wrap up an entire combat in a single reply rather than letting you play it out blow-by-blow." — [PC Gamer/Yahoo syndication (search snippet)](https://tech.yahoo.com/ai/articles/generative-ai-dividing-rpg-fans-013630531.html)
- Fortune (2023, older) found ChatGPT "overbearing with the story, not allowing me to interact with events in a satisfying way." — [Fortune, 2023-04-11](https://fortune.com/2023/04/11/dungeons-and-dragons-role-playing-masters-ai-chatgpt)
- Friends & Fables "can occasionally force encounters, defaulting to combat when a social resolution would have been more interesting"; it also kept getting the character's gender wrong; latency "is a big problem." — [Arcanum RPGs F&F review, 2026 (search snippet; page 403)](https://arcanumrpgs.com/blog/friends-and-fables-review/)
- Hidden Door shows the opposite tradeoff: strong coherence, low agency. — [Arcanum RPGs, 2026](https://arcanumrpgs.com/blog/hidden-door-review/)

**Repetitive phrasing / purple prose / NPC sameness**
- PC Gamer's reviewer saw an AI GM keep reusing an "intricately carved wooden box" phrase and the name "Elara," "another thing the AI keeps falling back on." Discord players catalogued other favorites (windmills, hooded figures). — [PC Gamer (search snippet)](https://pcgamer.com/software/ai/generative-ai-is-dividing-rpg-fans-can-ai-really-play-dungeons-and-dragons-and-should-it)
- r/AIDungeon threads (around Feb 2025) compile stock phrases: "Knuckles turning white," "Well, well, well," "Shivers down your spine," "hangs in the air." — [r/AIDungeon mirror](https://redlib.cypherpunktools.com/r/AIdungeon)
- AI Dungeon's own help docs offer a model for users "who want a less repetitive or cliché experience" and suggest prompt instructions against reusing earlier sentences, verbs and descriptions. — [AI Dungeon help](https://help.aidungeon.com/ai-model-differences)
- HN: "you end up with a smooth surface, but part of what makes stories interesting are the rough edges." — [Hacker News, 2025](https://news.ycombinator.com/item?id=42698610)
- Solo guide: "LLMisms" can't be fully removed; larger models make them easier to ignore. — [Statuo's Guide](https://rentry.co/StatuoTTRPG)

**Content filters**
- OpenAI filters blocked violent combat descriptions in ChatRPG play. — [ChatRPG, 2025](https://arxiv.org/html/2502.19519v1)
- Character.AI's filter turned a sword fight into a pillow fight; AI Dungeon filters interrupt violent scenes. — [StoryRoll](https://storyroll.app/blog/tested-every-ai-dungeon-master), [RoleForge (search snippet)](https://roleforge.ai/blog/best-ai-game-master-tools-compared/)

### Inferences
- This server's existing DM-persona rules already target several of these: stop after each player decision point, advance combat one turn at a time, a ban on the "not X, but Y" construction, and distinct NPC voices. The research confirms these are the right targets. Over-resolving player turns and stock phrasing are widely reported, not one-off complaints.
- Stakes and sycophancy is the failure mode most likely to remain even with good tooling, because it comes from the model, not from a lack of state. Mechanical levers would help: honest engine-rolled outcomes the narration must respect, monster tactics/morale, and NPC motivations stored in campaign state.
- Continuity problems in tools with persistent state usually come from the model not *loading* or *consulting* that state, not from missing storage. Forcing a "get_campaign at session start" step (already in the server instructions) and showing relevant NPC/quest records on demand directly addresses the most common complaint.
- The dead-monster-alive class of bugs comes from narrated combat that bypasses tracked state. Routing all combat damage through the encounter tracker prevents it.

### Gaps
- I found no rigorous measurement of how often each failure occurs across models. The evidence is reviews, forum threads, and one small study (n=12).
- I found nothing specific to Claude's behavior as a DM on r/ClaudeAI in these searches.

## What players want to see (features)

### Takeaway
The most consistently requested features are trustworthy, engine-rolled dice and visible state (HP/AC/slots/conditions on a sheet), persistent memory across sessions, easy multiplayer, and optional tactical grids. Voice narration, images, and mobile access are differentiators. Safety tools (X-card, lines and veils) are standard in human-run digital tables, but I found no evidence of AI DM products implementing them.

### Cited Findings
- StoryRoll's conclusions list what players want: dice rolled by an engine, not the AI; accurate HP/AC/spell slot/class feature tracking; campaigns that "still make sense weeks later"; flat turn pricing over credits; multiplayer via links; grid maps for those who want them; voice narration; mobile apps; stable shipping products. (A vendor's synthesis, but it matches independent complaints.) — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- StoryRoll's own acknowledged weakness is no battlemap, so combat is theater of the mind. That implies grids are expected by part of the market. — [StoryRoll, 2026](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- Friends & Fables visible features: character sheets with HP/XP, initiative and HP tracking on a battle map, position tokens, scene images, an Image Studio, async multiplayer. The review notes it does not mention journals, recaps, dice visibility, or safety settings. Its complaints include a "busy" interface that is hard for new players to learn. — [DungeonsDeep, 2026](https://dungeonsdeep.ai/blog/friends-and-fables-review-2026)
- AI Realm V2 rolls 3D dice from the character sheet, a visible-dice feature. — [StoryRoll](https://storyroll.app/blog/tested-every-ai-dungeon-master)
- In ChatRPG, the agentic version (separate Narrator and Archivist agents, with tools for combat, wounds, and character/environment updates) scored significantly higher on immersion (2.42 vs 1.64, p = 0.034) and curiosity (p = 0.047) than the single-prompt version; n=12, counterbalanced. — [ChatRPG, 2025](https://arxiv.org/html/2502.19519v1)
- A running summary of past events, kept up to date and used as a specification in the prompt, "with some success" (one experienced user). — [intfiction.org thread, Oct 2025](https://intfiction.org/t/does-anyone-use-ai-game-masters-for-solo-storytelling-curious-about-long-term-coherence/77309)
- Safety tools in digital tables: Roll20 added an X-Card to its main interface. Alchemy offers an X-Card menu option that notifies the table and an anonymized lines-and-veils panel. Lines are hard limits; veils allow content off-screen without detail; both are set before play and can be updated during it. — [X-Card, Wikipedia](https://en.wikipedia.org/wiki/X-Card), [Alchemy help](https://help.alchemyrpg.com/en/articles/9821436-safety-tools), [StartPlaying help](https://intercom.help/startplaying/en/articles/8719199-safety-tools)
- Social connection: some HN commenters said the human group is the real draw, and "an LLM with a voice doesn't really satisfy that." — [Hacker News](https://news.ycombinator.com/item?id=42698610)

### Inferences
- For this server, the cheapest high-value features follow from the evidence: (a) show dice formula, raw roll, modifier and total in every roll output, so outcomes are visibly not fudged; (b) a compact character/encounter status block the DM shows after state changes; (c) a "previously on" recap built from the campaign log and summary at session start; (d) a session-zero step that records tone, difficulty, and lines/veils in campaign state, which the persona must check. Item (d) is a cheap differentiator, since no AI DM product I found advertises it.
- Encounter artifacts (the current branch name suggests this is in progress) speak to the "visible initiative/map" demand without needing a full VTT.

### Gaps
- I found no direct player-survey data on session recaps, journals, or "previously on" summaries for AI DMs specifically. Their value is inferred from the memory complaints.
- I found no AI DM product documenting X-card or lines-and-veils support, and no data on how reliably LLMs honor them.

## Human-DM craft guidance that translates to AI DMs

### Takeaway
The Lazy DM's "strong start" and "secrets and clues" and the Alexandrian's Three Clue Rule ("prep situations, not plots") translate directly to an AI DM. They give improvisation structure without railroading. The research-backed fixes for AI-specific failures line up with classic GM advice: fair failure, consequences as complications rather than dead ends, NPCs with their own motives, and not deciding the player's actions.

### Cited Findings
- Sly Flourish's eight steps (*Return of the Lazy Dungeon Master*): review the characters, strong start, potential scenes, secrets and clues, fantastic locations, important NPCs, relevant monsters, magic item rewards. They are meant to support improvisation. Secrets and clues is the most important step (write about ten). A strong start opens in the middle of the action. Prep takes about 30 minutes. A March 2026 post says the steps work in other systems (e.g. Blades in the Dark). — [Sly Flourish, eight steps 2023](https://slyflourish.com/eight_steps_2023.html), [using the 8 steps at the table](https://slyflourish.com/using_the_8_steps_at_the_table.html), [do the eight steps work for other RPGs](https://slyflourish.com/do_the_eight_steps_work_for_other_rpgs.html), [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- The Alexandrian's Three Clue Rule: for any conclusion the players must reach, include at least three clues. Inverse: if players hold any three clues, they will reach at least one conclusion. This underpins node-based scenario design. — [The Alexandrian, Three Clue Rule](https://thealexandrian.net/wordpress/1118/roleplaying-games/three-clue-rule), [Node design](https://thealexandrian.net/creations/misc/node-design/node-design2.html)
- Fail forward as applied to AI: a GM prompt instructs turning "failures into interesting story complications, not dead ends." A commenter's principle: players should have an avenue of success, "but when they fail they need to feel that it was fair." — [HF hackathon GM prompt](https://huggingface.co/spaces/Agents-MCP-Hackathon/LLM-GameMaster-Agent/blob/main/prompt.txt), [Hacker News](https://news.ycombinator.com/item?id=42698610)
- NPC agency: give NPCs their own motivations so they don't placate the player. — [ChatRPG, 2025](https://arxiv.org/html/2502.19519v1)
- Pacing for solo AI play: skip over routine combat and travel, and avoid asking more than about three oracle questions in a row so the game doesn't stall. Decide GM style in advance (rules-strict, easygoing, power fantasy). — [Statuo's Guide](https://rentry.co/StatuoTTRPG)

### Inferences
- Concrete mappings for this server: store about 10 "secrets and clues" per campaign or arc in campaign state and reveal them through any scene, not tied to one location. Seed each session with a strong start. Make the campaign seed (BBEG, conflict) feed a situation, not a plot. Telegraph danger before deadly encounters (the encounter difficulty tool already exists) so failure feels fair.
- "Ending sessions on a cliffhanger" and "spotlight" were in scope, but I found no 2024-2026 source for them in this pass. Spotlight matters less in one-player play, except between the PC and AI-run companions.

### Gaps
- I did not find Angry GM material on telegraphing or fail forward in these searches. No sourced findings for him are included.
- I found no source specifically on applying the Three Clue Rule or Lazy DM steps to AI GMs. The mappings above are inference.

## Solo play conventions relevant to one-player-with-AI

### Takeaway
Experienced solo players use a hybrid: an external random oracle (Mythic GM Emulator, Ironsworn-style tables) answers yes/no questions and supplies surprises, and the LLM narrates and voices NPCs. They do this specifically because the LLM's positivity bias makes it a poor arbiter. Agentic designs that separate narration from state tracking improve immersion in controlled testing.

### Cited Findings
- Don't use the AI as your main yes/no oracle, because of its positivity bias. Use a dice-table oracle such as Mythic GME v2, and use the AI only for broad questions. Use external dice/VTT for math. Keep notes and summaries of story beats. Use lorebooks for named NPCs and locations. — [Statuo's Guide, 2024-11 / 2025-09](https://rentry.co/StatuoTTRPG)
- Hobbyist setups pair Mythic GME with ChatGPT: Mythic decides story direction and the LLM acts as helper or co-GM that reports Mythic rolls as they happen. — [GME + GPT guide](https://garden-53r.pages.dev/garden/gme-gpt-pt1), [My Solo RPG Setup](https://kingcounty.substack.com/p/my-solo-rpg-setup), [Mythic GME](https://wordmillgames.itch.io/mythic-game-master-emulator)
- An AI-driven Ironsworn-based game on Steam is "modified for solo play with a language model" (not publisher-endorsed). — [Steam listing](https://store.steampowered.com/app/5156570)
- Forum skeptics (EN World, Shadowdark forum): LLMs struggle with rules and situations needing interpretation. One user found ChatGPT tracked stats for solo Traveller/D&D, but "the illusion was fragile." — [EN World AI GMs](https://www.enworld.org/threads/ai-gms.717132/post-9835760), [EN World](https://www.enworld.org/goto/post?id=9519589)
- An agentic multi-agent solo GM (Narrator + Archivist) beat the static version on immersion and curiosity (n=12). A follow-up (ChatRPG v3) targets narrative coherence such as plot contradictions. — [ChatRPG, 2025](https://arxiv.org/html/2502.19519v1), [arXiv 2504.07304](https://arxiv.org/html/2504.07304v1)
- Hybrid architecture consensus from interactive-fiction developers: a conventional backend world model plus an LLM front end for dialogue. Several commenters doubt an LLM can maintain the world model itself. — [intfiction.org, Oct 2025-Feb 2026](https://intfiction.org/t/does-anyone-use-ai-game-masters-for-solo-storytelling-curious-about-long-term-coherence/77309)

### Inferences
- An oracle tool (Mythic-style fate check: question plus likelihood, returning yes / no / "yes, and" / "no, but", with random events) would be a small addition that targets the positivity-bias problem directly. The AI DM would call it whenever it's unsure whether the world cooperates, instead of defaulting to yes.
- This server's split (logic modules plus persisted state, with the LLM narrating) already matches the hybrid design that both solo players and the ChatRPG study favor.

### Gaps
- I found no rigorous comparison of Mythic vs Ironsworn oracles for LLM play.
- r/solorpgplay threads were not retrieved directly. Solo-community evidence comes from guides and forums, not Reddit.
