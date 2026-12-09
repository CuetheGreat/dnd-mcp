# Creative-writing benchmarks and model comparison for natural dialogue and narration (as of 2026-12-08)

Data note: EQ-Bench rows were pulled on 2026-12-08 from the data embedded in the site's JS files (`creative_writing.js`, `creative_writing_longform.js`). The page HTML renders the table client-side and shows no date on each row. OpenRouter prices were pulled from `openrouter.ai/api/v1/models` on 2026-12-08. They are routed list prices and can differ from first-party prices.

## 1. What do current creative-writing benchmarks show?

### Takeaway
At the top, no model wins every benchmark. GPT-6.x Astra leads EQ-Bench Creative Writing v3 and Lechmazur's writing benchmark. Claude Opus 5, Fable 5.1 and Opus 5.5 lead EQ-Bench Longform. Claude Fable 5.2 narrowly leads LMArena's human-vote Creative Writing board. Gemini 4 models rank high with human voters but have by far the highest "slop" (cliché-phrase) scores of the frontier group.

### Cited Findings

**EQ-Bench Creative Writing v3** (about 150 models; pairwise Elo, normalized so DeepSeek-R1 = 1500). Top 10 by Elo: — [EQ-Bench CW v3 data](https://eqbench.com/creative_writing.js)
1. gpt-6-astra: Elo 2174.8, rubric 15.94, slop 8.41
2. kimi-k3.1-pro: 2169.8, rubric 16.63, slop 9.64
3. claude-fable-5-1: 2151.4, slop 8.16
4. claude-opus-5: 2133.5, slop 6.59 (lowest slop among the top 10)
5. gpt-6-sol: 2120.4, slop 8.97
6. kimi-k3: 2083.8, slop 9.70
7. GLM-5.3: 2077.8, slop 8.42
8. Amazon-FMR/Ergo: 2066.5
9. claude-opus-5-5: 2054.9, rubric 15.98, slop 10.43
10. grok-4.7: 2017.0, slop 8.47

Other rows from the same source:
- Fine-tunes and other notable entries: muse-wonder (Meta) 2005.8 (#11); ox-alpha 1975.1 (#14); claude-fable-5 1945.2; Altworld/Hemmingway-1 1908.6 (#20, slop 7.74).
- Older Claude: claude-opus-4-7 1916.2; claude-sonnet-5 1798.8; claude-sonnet-4-6 1812.3.
- Gemini: gemini-4-carbon 1799.2 (slop 22.19); gemini-4-argon 1755.1 (slop 22.70); gemini-3.8-flash 1744.3 (slop 22.60).
- Qwen: Qwen3.8-2.4T-A95B 1845.5; Qwen3.8-27B 1670.1.
- DeepSeek: DeepSeek-V4-Pro 1552.5 (slop 19.66); DeepSeek-V4-Flash 1559.4.
- Mistral: mistral-medium-3.1 1475.5; Mistral-Large-3 1412.6 (slop 28.17); mistral-small-creative 1369.8. — [EQ-Bench CW v3 data](https://eqbench.com/creative_writing.js)
- Not on CW v3 as of 2026-12-08: Claude Fable 5.2, Sonnet 5.5, Haiku 5.5, GPT-6.2 Astra and Qwen 4 Max. — [EQ-Bench CW v3 data](https://eqbench.com/creative_writing.js)

How CW v3 works: 32 prompts × 3 iterations at temp 0.7. Since 2026-10-25, rubric scoring uses GLM 5.3 and pairwise Elo judging uses **Claude Opus 5**. Outputs are truncated at 4,000 characters to counter length bias. Prompts deliberately target humour, romance, spatial awareness and unusual first-person perspectives, which models typically struggle with. — [EQ-Bench About](https://eqbench.com/about.html)

The slop score measures overused LLM phrasing ("GPT-isms") by matching against a master slop list. The repetition score sums the frequencies of the most common words, bigrams and trigrams. — [EQ-Bench CW page](https://eqbench.com/creative_writing.html)

**EQ-Bench Longform Creative Writing** (multi-chapter story, score out of 100). Top: — [EQ-Bench Longform data](https://eqbench.com/creative_writing_longform.js)
- claude-opus-5: 86.3 (slop 5.64)
- claude-fable-5-1: 85.3
- claude-opus-5-5: 84.6 (slop 8.97)
- grok-4.7: 83.0 (slop 4.88, the lowest in the top group)
- claude-fable-5: 83.0
- muse-spark-1.3: 82.8
- gpt-6-sol: 82.8
- gpt-6-astra: 82.8
- aion-3.5: 82.1
- GLM-5.3: 81.8
- gemini-4-carbon: 81.2 (slop 16.74)
- gemini-4-argon: 80.9
- kimi-k3.1-pro: 79.9 (slop 19.51)
- kimi-k3: 79.6
- claude-sonnet-5: 78.3
- DeepSeek-V4-Pro: 75.6
- claude-haiku-4.5: 65.0
- Mistral-Large-3: 48.3 (slop 55.90)

The Longform judge is Claude Sonnet 4.6, upgraded from Sonnet 4 in the v1.11 update dated 2026-02-19. — [EQ-Bench Longform page](https://eqbench.com/creative_writing_longform.html)

Kimi K3.1 Pro ranks #2 on short-form CW v3 but only about #18 on Longform, with roughly twice the slop of the Claude leaders on Longform (19.51 vs 5.64–8.97). — [EQ-Bench Longform data](https://eqbench.com/creative_writing_longform.js)

**Lechmazur writing benchmark** (short stories of 600–800 words that must integrate 10 required elements; Thurstone pairwise scores centered at 0; 67 models). Last updated 2026-11-17. Top: — [lechmazur/writing](https://github.com/lechmazur/writing)
1. GPT-6.2 Astra (high): 4.302
2. Claude Fable 5.2 (high): 3.564
3. Qwen 4 Max (high): 3.548
4. Claude Fable 5.1: 3.510
5. Claude Opus 5 (xhigh): 3.443
6. Claude Opus 5.5 (high): 3.355
7. GPT-6 Astra: 3.166
8. Claude Opus 5 (high): 3.049
9. GLM-5.3 (max): 2.613
10. Claude Fable 5: 2.585

Further down: Kimi K3.1 Pro #11 (2.366); Kimi K3 #14 (2.104); Gemini 4 Carbon #19 (1.618); Claude Sonnet 4.6 Thinking #22 (1.385); Gemini 4 Argon #27 (0.454); DeepSeek V4 Pro #30 (0.140); Grok 4.7 #32 (0.029); Mistral Large 4 #53 (−1.894). The lowest-ranked model is Grok 4.5 at −5.350. Sonnet 5.5 and Haiku 5.5 are not listed. — [lechmazur/writing](https://github.com/lechmazur/writing)

Fable 5.2 beat Fable 5.1 in 39 head-to-heads, tied 6 and lost 5. Fable 5.2 initially refused 58 of 400 prompts, which needed retries. — [lechmazur/writing](https://github.com/lechmazur/writing)

**LMArena / arena.ai Creative Writing** (human votes; board dated Nov 22, 2026; 1,508,322 votes in total). — [arena.ai creative writing](https://arena.ai/leaderboard/text/creative-writing)
1. Claude Fable 5.2 (Max): 1525
2. Gemini 4 Argon (High): 1521
3. Claude Opus 5.5 (High): 1518
4. Gemini 4 Carbon: 1518
5. Gemini 4 Neon (xHigh): 1504
6. Claude Fable 5: 1501
7. Claude Opus 4.6: 1498
8. Gemini 4 Hydrogen: 1492
9. Claude Fable 5.1: 1492
10. Gemini 3.8 Flash: 1490
11. Claude Opus 4.7: 1489
12. Muse Wonder (Meta): 1488

The fetched view showed no OpenAI model in the top 15. Confidence intervals and per-model vote counts were not shown.

**Roleplay benchmarks**: The only "Roleplay Index" (September 2026) I found came through a vendor blog (GPTProto). It puts Kimi K3 (86.3), GLM-5.3 (85.1) and DeepSeek V4.1 Flash (84.4) at the top, but the snippet also seems internally garbled. — [GPTProto](https://gptproto.com/blog/best-ai-model-for-sillytavern)

One academic roleplay-compliance paper evaluated 22 LLMs. Even the strongest, Claude Opus 4.7 and GPT-5.5, violated 30.7% and 27.2% of checks (older models). — [search summary of alphaxiv 2605.30654](https://www.alphaxiv.org/abs/2605.30654.md)

### Inferences
- For DM narration, Longform plus a low slop score is probably the most relevant EQ-Bench signal, because it rewards sustained coherence over many chapters. On that measure, Claude Opus 5, Opus 5.5 and Fable 5.1, plus Grok 4.7, look strongest.
- Gemini 4's high human-vote Arena rank combined with very high slop (about 22, versus 6–10 for Claude and GPT-6) suggests that human voters reward its style even though it uses more stock phrasing.
- Two of the three LLM-judged boards use Claude-family judges: Claude Opus 5 does the pairwise judging on CW v3, and Sonnet 4.6 judges Longform. Claude's strong showing there may be inflated by self-preference. Lechmazur, which uses non-Claude evaluators, still has Claude models at ranks 2 and 4–6.

### Gaps
- No public benchmark that I found specifically scores natural, spoken-style dialogue as its own dimension.
- I couldn't retrieve Arena CIs, vote counts or ranks below 15. I found no independent, non-vendor roleplay leaderboard dated late 2026.

## 2. Where do the Claude 5 family models rank?

### Takeaway
Fable 5.2 is #1 on Arena Creative Writing and #2 on Lechmazur but is not yet on EQ-Bench. Opus 5.5 is in the top tier everywhere: #3 Arena, #6 Lechmazur, #9 EQ-Bench CW v3 and #3 EQ-Bench Longform. However, it trails its predecessor Opus 5 on both EQ-Bench boards and has a higher slop score. Sonnet 5.5 and Haiku 5.5 appear on none of the creative-writing boards I checked.

### Cited Findings
- Fable 5.2: Arena #1 (1525); Lechmazur #2 (3.564); absent from EQ-Bench CW v3 and Longform. — [arena.ai](https://arena.ai/leaderboard/text/creative-writing); [lechmazur/writing](https://github.com/lechmazur/writing); [EQ-Bench data](https://eqbench.com/creative_writing.js)
- Opus 5.5 on EQ-Bench: CW v3 #9 (Elo 2054.9, slop 10.43) versus Opus 5 at #4 (2133.5, slop 6.59). Longform 84.6 (slop 8.97) versus Opus 5 at 86.3 (slop 5.64). — [EQ-Bench CW v3](https://eqbench.com/creative_writing.js); [Longform](https://eqbench.com/creative_writing_longform.js)
- Opus 5.5 elsewhere: Arena #3 (1518); Lechmazur #6 (3.355), above Opus 5 (high) at 3.049 but below Opus 5 (xhigh) at 3.443. — [arena.ai](https://arena.ai/leaderboard/text/creative-writing); [lechmazur/writing](https://github.com/lechmazur/writing)
- Sonnet 5.5 and Haiku 5.5 are not listed on EQ-Bench, Lechmazur or the visible Arena top 15. The nearest proxies are claude-sonnet-5 (CW v3 1798.8; Longform 78.3) and claude-haiku-4.5 (Longform 65.0). — [EQ-Bench data](https://eqbench.com/creative_writing.js); [Longform](https://eqbench.com/creative_writing_longform.js)
- In a seven-model fiction test (crime-scene scenario), a Towards AI writer reportedly found Fable 5.2 best at restraint, both when rewriting a scene and when playing a character with something to hide. The writer said its edge over 5.1 was restraint, not prose, and reported that GPT-6.2 Sol "went flat in dialogue." This comes from the search snippet only; the article returned 403 when fetched. — [Towards AI](https://pub.towardsai.net/did-claude-get-worse-at-writing-opus-4-6-vs-5-5-vs-fable-5-2-c87c69d46c95)
- An Oakgen guide says Fable 5.2 follows style rules closely, which can make prose choppy, and advises treating drafts as first drafts. This is vendor-ish content. — [Oakgen](https://oakgen.ai/blog/how-to-use-claude-fable-5-2-for-creative-work)
- A LessWrong post (10 Nov 2026) claims that the "Claudist dialect" was reduced in Opus 5.5 compared with Opus 5. The post is pure speculation with no measurements. One of its hypotheses is that Claude-family judges reinforce Claudisms during RL. — [LessWrong, Burny](https://www.lesswrong.com/posts/EgwnH2vBXtz3EmpKp/hypotheses-for-causes-of-claudisms-in-claudist-dialect-of)

### Inferences
- The EQ-Bench slop counts do not support that LessWrong claim: Opus 5.5's slop score is higher than Opus 5's on both boards.
- For a DM narrator that values natural dialogue, Opus 5.5 is a safe top-tier choice at half Fable's price. Fable 5.2's "restraint" reports fit the not-overwrought goal, but rest on a single informal test.

### Gaps
- I found no creative-writing benchmark data for Sonnet 5.5 or Haiku 5.5.
- I could not read the Towards AI article's details.

## 3. How do the other providers compare?

### Takeaway
- **OpenAI:** GPT-6.x Astra is the strongest non-Claude writer on LLM-judged boards (#1 EQ-Bench CW v3 and #1 Lechmazur), but it is absent from Arena's creative top 15.
- **Moonshot (Kimi K3/K3.1) and Z.ai (GLM-5.3):** the best open-weight-family options. Kimi is strong on short-form but sloppier on Longform.
- **Google:** Gemini 4 does well with human voters but has the highest slop among the frontier models.
- **xAI:** Grok 4.7 is a surprisingly clean long-form writer.
- **DeepSeek and Mistral:** trail clearly.

### Cited Findings
- **OpenAI:** gpt-6-astra is #1 on CW v3 (2174.8) and gpt-6-sol #5. On Longform both score 82.8, with gpt-6-sol at the highest repetition in that group (8.0). — [EQ-Bench CW v3](https://eqbench.com/creative_writing.js); [Longform](https://eqbench.com/creative_writing_longform.js)
- **OpenAI:** GPT-6.2 Astra is #1 on Lechmazur (4.302) and won all 50 matched prompts against GPT-6 Astra. — [lechmazur/writing](https://github.com/lechmazur/writing)
- **Google:** On Arena, Gemini 4 Argon is #2, Carbon #4, Neon #5 and 3.8 Flash #10. — [arena.ai](https://arena.ai/leaderboard/text/creative-writing)
- **Google:** On EQ-Bench CW v3, Gemini 4 Carbon has Elo 1799.2 with slop 22.19 and Argon has 1755.1 with slop 22.70. — [EQ-Bench](https://eqbench.com/creative_writing.js)
- **Google:** On Lechmazur, Carbon is #19 and Argon #27. — [lechmazur/writing](https://github.com/lechmazur/writing)
- **Google:** A Google AI forum post gives feedback on context over-indexing and character caricaturization in roleplay. I read only the title. — [Google AI forum](https://discuss.ai.google.dev/t/feedback-on-context-over-indexing-and-character-caricaturization-in-roleplay-scenarios/176981)
- **xAI:** Grok 4.7 is #10 on CW v3 (2017.0), scores 83.0 on Longform with the lowest top-tier slop (4.88), and is #32 on Lechmazur (0.029). Older Grok 4.5 is last on Lechmazur. — [EQ-Bench Longform](https://eqbench.com/creative_writing_longform.js); [lechmazur](https://github.com/lechmazur/writing)
- **Moonshot (Kimi):** On CW v3, Kimi K3.1 Pro is #2 and K3 #6. On Longform they score 79.9 and 79.6. On Lechmazur they are #11 and #14. — [EQ-Bench](https://eqbench.com/creative_writing.js); [lechmazur](https://github.com/lechmazur/writing)
- **Z.ai (GLM):** On CW v3, GLM-5.3 is #7 and glm-5.4 is #12 (1989.6). On Longform, GLM-5.3 scores 81.8. On Lechmazur, GLM-5.3 (max) is #9. — [EQ-Bench](https://eqbench.com/creative_writing.js); [lechmazur](https://github.com/lechmazur/writing)
- **Alibaba (Qwen):** Qwen 4 Max is #3 on Lechmazur (3.548) but not on EQ-Bench. Qwen3.8-2.4T-A95B is at 1845.5 on CW v3. The Qwen3.8-27B "antislop" fine-tune has lower vocab complexity but a higher slop score (21.19 vs 12.12) and a lower Elo than its base model. — [lechmazur](https://github.com/lechmazur/writing); [EQ-Bench](https://eqbench.com/creative_writing.js)
- **DeepSeek:** DeepSeek-V4-Pro has CW v3 Elo 1552.5 and slop 19.66, Longform 75.6, and Lechmazur #30. — [EQ-Bench](https://eqbench.com/creative_writing.js); [lechmazur](https://github.com/lechmazur/writing)
- **Mistral:** Mistral Large 4 is #53 on Lechmazur. Mistral-Large-3 has Longform 48.3 with slop 55.9. mistral-small-creative has Longform 32.6. — [lechmazur](https://github.com/lechmazur/writing); [EQ-Bench Longform](https://eqbench.com/creative_writing_longform.js)
- **Meta:** muse-wonder is #11 on CW v3 and #12 on Arena. muse-spark-1.3 scores 82.8 on Longform. — [EQ-Bench](https://eqbench.com/creative_writing.js); [arena.ai](https://arena.ai/leaderboard/text/creative-writing)
- **Fine-tunes:** Altworld/Hemmingway-1 is a creative fine-tune at CW v3 #20 with low slop (7.74). Longform: 74.2. — [EQ-Bench](https://eqbench.com/creative_writing.js)
- **Practitioner picks (SillyTavern-adjacent, vendor and blog content):** RoboRhythms recommends GLM 5.2 or Gemini 3.8 Flash for most people, DeepSeek V3.2 when other models refuse a scene, and Claude Opus when prose matters more than price. It also notes reports of Gemini 3.8 Flash refusing too often. — [RoboRhythms](https://www.roborhythms.com/sillytavern-best-models/)
- **Practitioner picks (local models):** Recommendations include MS3.2-24B-Magnum-Diamond (under 24 GB VRAM) and MN 12B Mag Mell R1 (for 12B). — [bestllmfor](https://bestllmfor.com/guides/sillytavern-local-llm-setup/); [Sukino](https://rentry.co/Sukino-Findings)

### Inferences
- For cheap, high-volume narration, GLM-5.3 offers the best quality per dollar among the benchmarked models. Kimi K3.x is strong but sloppier over long outputs, and is a reasonable alternative.

### Gaps
- None of the major boards has fresh numbers for the community roleplay fine-tunes.

## 4. Failure modes: purple prose, "not X but Y", stating the obvious, gesture over-description, sycophancy

### Takeaway
The judges' known biases run toward the very failure modes asked about. EQ-Bench documents that its judge is impressed by vocabulary flexes and by "poetic incoherence", and it admits the judge still struggles to identify purple prose. The "Not X — Y" contrast is the most widely recognized LLM tell, and practitioners report that banning the phrase alone doesn't remove the underlying habit. I found little systematic measurement of gesture over-description or sycophancy in interactive fiction.

### Cited Findings
- EQ-Bench documents judge biases:
  - Complex verbosity bias: the judge is impressed by vocabulary flexes and superficial sophistication.
  - Poetic incoherence bias: the mitigation "hasn't solved the judge's difficulty in identifying purple prose."
  - Self-bias is not controlled.
  - Slop bias: judges may favour slop that RL with LLM judges selects for.
  - Length bias: mitigated by truncating outputs at 4,000 characters.
  - Position bias: mitigated by judging in both orders.

  — [EQ-Bench About](https://eqbench.com/about.html)
- EQ-Bench's slop score covers only one dimension, overused phrases. A manual slider lets users penalize high slop. — [EQ-Bench About](https://eqbench.com/about.html)
- Lechmazur: position bias is handled by judging in both orders. Evaluator agreement "does not establish evaluator accuracy." The writing page does not discuss clichés or purple prose. — [lechmazur/writing](https://github.com/lechmazur/writing)
- A catalogue of LLM style tells, posted 28 Apr 2026 (anecdotal; no data and no model ranking):
  - "Not X — Y" contrasts, the most recognized tell
  - Announcement hooks ("here's the most unsettling part")
  - Runs of short punchline sentences
  - Forced witty similes
  - Em dashes
  - "Real" used as an adjective

  A commenter reports that asking Claude to remove "LLM mannerisms" in a final pass works well. — [LessWrong, silentbob](https://lesswrong.com/posts/yBM2rQ6AJY6MoRGFQ/llm-style-slop-is-absolutely-everywhere)
- A failure mode reported on 18 Aug 2026, "wording-reactive turn-taking": each line of dialogue acts on the exact wording of the previous line by correcting, reclassifying, taking it literally or making a comeback, e.g. "Still smoking?" / "Only cigars." / "So yes."
  - GPT-5.6 kept producing semantic variants of it even when explicitly told what the mechanism was and banned from using it.
  - GPT-4.1 and GPT-5 High mostly dropped it.
  - Claude Opus 5 and Gemini 3.7 Flash served as baselines.
  - The study is qualitative, with one generation per condition.

  — [OpenAI community](https://community.openai.com/t/gpt-5-6-dialogue-behavior-wording-reactive-turn-taking-persists-under-explicit-negative-steering/1391115)
- A LessWrong post discusses Claude's habit of making abstract things into actors (abstractions "doing" things). I read only the title and snippet. — [LessWrong](https://www.lesswrong.com/posts/odDt3qkqnbc4r2fu6/why-does-claude-seem-to-be-make-abstract-things-into-actors)
- Speculation: Claudisms may be reinforced by Claude-family judges or by using the constitution as a rubric. — [LessWrong, Burny](https://www.lesswrong.com/posts/EgwnH2vBXtz3EmpKp/hypotheses-for-causes-of-claudisms-in-claudist-dialect-of)
- Lechmazur maintains a separate LLM Sycophancy Benchmark; I did not fetch its results. — [lechmazur/writing (related repos list)](https://github.com/lechmazur/writing)

### Inferences
- Because LLM judges reward sophistication and poetic prose, high scores on CW v3 and Longform do not guarantee plain, natural dialogue. Slop and repetition columns, and human-vote boards, are useful counter-checks, but no current benchmark directly scores "sounds like real people."
- For this project's "no not-X-but-Y" style rule, prompt bans need to describe the mechanism, and even that may not fully suppress the habit, at least in GPT-5.6. Cheap mitigations are a post-pass rewrite or a regex check on output.

### Gaps
- I found no benchmark that measures characters stating the obvious, over-described gestures, or sycophancy toward the player in interactive fiction.
- I found no late-2026 SillyTavern, AI Dungeon or NovelAI community consensus that I could verify.

## 5. Pricing and speed

### Takeaway
Among the top writers, Opus 5.5 ($4/$20) costs half as much as Fable 5.2 or GPT-6.2 Astra ($8/$40). GLM-5.3, Kimi K3.x, Grok 4.7, Qwen 4 Max and DeepSeek V4 cost a fraction of that. The reasoning-heavy frontier models have long time-to-first-answer-token on agentic tasks.

### Cited Findings
**Claude first-party prices, $/1M tokens, input/output (cached 2026-11-03):** — Anthropic's model/pricing table as cached in the Claude API skill reference (2026-11-03; live page: [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing), not fetched). OpenRouter's list prices match: Fable 5.2 $8/$40, Opus 5.5 $4/$20, Sonnet 5.5 $2/$10, Haiku 5.5 $0.10/$0.50 — [OpenRouter models API](https://openrouter.ai/api/v1/models)
- Fable 5.2: $8/$40; fast mode $16/$80
- Opus 5.5: $4/$20; fast mode $8/$40, up to 2.5× output speed
- Sonnet 5.5: $2/$10
- Haiku 5.5: $0.10/$0.50 for prompts up to 100K tokens; $0.50/$2.50 beyond
- Opus 5: $5/$25
- Fable 5.1: $10/$50
- Opus 5.5 defaults to effort `medium`, and thinking cannot be disabled.

**Other providers, OpenRouter list prices pulled 2026-12-08, $/1M tokens, input/output:** — [OpenRouter models API](https://openrouter.ai/api/v1/models)
- GPT-6.2 Astra: $8/$40
- GPT-6 Astra: $10/$50
- GPT-6.2 Sol: $2/$10
- Gemini 4 Argon: $4/$20
- Gemini 4 Carbon: $4/$20
- Gemini 4 Neon: $3/$15
- Gemini 3.8 Flash: $0.825/$4.125
- Grok 4.7: $2/$6
- Kimi K3.1 Pro: $0.253/$8.10
- Kimi K3: $0.192/$15.90 (an unusual ratio; verify)
- GLM-5.3: $0.07/$1.40
- GLM-5.4: $1.40/$4.40
- Qwen 4 Max: $1.425/$4.275
- DeepSeek V4 Pro 0813: $0.30/$4.40
- DeepSeek V4.1 Flash: $0.02/$0.20
- Mistral Large 4: $0.70/$2.10
- Meta Muse Wonder: $4/$20

**Artificial Analysis, time to "First Answer Token" in seconds and time per Intelligence Index task in minutes** (not tokens/s). These figures reflect agentic eval tasks, not chat replies. — [Artificial Analysis](https://artificialanalysis.ai/leaderboards/models); [providers](https://artificialanalysis.ai/leaderboards/providers)
- Fable 5.2 (max): 232 s; 41.5 min
- Opus 5.5 (xhigh): 75.5 s; 15.5 min. At max: 331 s.
- Sonnet 5.5 (max): 259 s
- Haiku 5.5 (xhigh): 44.7 s. At high: 20.1 s.
- GPT-6.2 Astra (max): 224 s
- GPT-6.2 Sol (xhigh): 48.9 s; 6.5 min
- Gemini 4 Argon (high): 46.9 s
- Gemini 4 Carbon: 73.5 s
- Kimi K3.1 Pro: 159.7 s
- GLM-5.4 (max): 39.0 s
- Qwen4 Max: 68.8 s
- Grok 4.7: 52.8 s
- Mistral Large 4: 37.2 s

The fetch tool flagged the unit as uncertain, but the page header says seconds.

**Vendor claim (reviewer):** Fable 5.2 output is "up to 30% faster" than 5.1. — [Kompozy](https://kompozy.io/reviews/fable-5-2)

### Inferences
- For live, turn-by-turn DM narration, low effort settings matter more than which model tier you pick. The AA latencies are measured at max/xhigh reasoning on agentic tasks and will overstate chat-turn latency.

### Gaps
- I could not retrieve plain output tokens/s or TTFT figures for chat-length replies. Artificial Analysis's fetched views showed only per-task metrics.
- OpenRouter prices may reflect the cheapest routed provider rather than first-party pricing, especially for open-weight models.
