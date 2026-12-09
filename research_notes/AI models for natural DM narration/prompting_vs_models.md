# Prompting vs. switching models for natural (non-contrived) LLM dialogue and narration

Research date: 2026-12-08. Sources older than ~12 months are marked [older]. "Measured" means the source reports an experiment with numbers; "opinion/anecdote" means practitioner claims with no measurement.

## 1. Ban lists and negative instructions: do they work, and do they backfire?

### Takeaway
Measured evidence says that naming a banned word or construction in the prompt only partly suppresses it. It can also prime the very thing it bans, and the more the context pulls toward that phrase, the more often the ban fails. Instructions halve such tics at best. Sampler-level backtracking or fine-tuning removes 90%+ of them. A prompt ban list is the weakest tool available.

### Cited Findings
- **Measured, single model.** "Semantic Gravity Wells" tested Qwen2.5-7B-Instruct on 40,000 samples. A negative instruction ("do not say X") failed about 9% of the time when the context pulled weakly toward X (baseline probability 0.1) and more than 46% of the time when it pulled strongly (0.9). Of the violations, 87.5% were "priming failures": in failing cases the model attended more to the forbidden word in the instruction than to the "do not". In successful cases the instruction cut the target's probability by 22.8 points; in failures, only 5.2. The author recommends not naming the forbidden word and using category-level or positive phrasing instead, but did not test that. The author does not claim the result holds for other models. (Jan 2026) — [arXiv 2601.08070](https://arxiv.org/html/2601.08070v1)
- **Measured.** "Don't Think of the White Bear" (Nov 2025) introduces ReboundBench and measures "ironic rebound", where "do not mention X" makes X more accessible to the model (measured by surprisal). — [arXiv 2511.12381](https://arxiv.org/html/2511.12381v1)
- **Measured [older, Apr 2024].** "Do not think about pink elephant!" finds that large models reproduce the human pink-elephant effect and attributes it to weak learning of negative concepts in attention-based models. — [arXiv 2404.15154](https://arxiv.org/html/2404.15154v2)
- **Measured [older, Feb 2024].** "Suppressing Pink Elephants with Direct Principle Feedback" fine-tuned a 13B LLaMA-2 with DPF to avoid a named entity. It significantly beat Llama-2-13B-Chat and a prompted baseline, and matched GPT-4. In other words, training beat prompting on this task. — [arXiv 2402.07896](https://www.arxiv.org/abs/2402.07896)
- **Measured: the "not X, but Y" construction (epanorthosis).** Boggia (preprint, Jul 2026) found that models used the figure at more than double the human rate in oratory (about 33.5 vs 14.9 per 10k words) and at less than one fifth of the human rate in informal Q&A (1.3 vs 8.2). They matched human rates in argument, journalism and encyclopedic prose. A **one-line instruction reduced it by about half to three quarters**. A **supervised fine-tuning adapter removed it almost entirely**, with a scaling knob to calibrate back to the human rate. Only one instruction-tuned family (three sizes) was tested. The instruction's exact wording and polarity are not stated in the summaries I could access. — [tldr.takara.ai summary of arXiv 2607.21498](https://tldr.takara.ai/p/2607.21498); [PsyPost coverage](https://www.psypost.org/one-of-ais-most-annoying-writing-habits-has-a-2000-year-old-history/)
- **Press coverage.** The Atlantic, as summarized by AI Weekly, calls "It's not X, it's Y" the tic that is "hardest to shake". It cites a Washington Post dataset in which variants appeared in about 6% of July ChatGPT messages. — [AI Weekly](https://aiweekly.co/alerts/atlantic-ais-its-not-x-its-y-tic-proves-hardest-to-shake); [TechCrunch, Apr 2026](https://techcrunch.com/2026/04/20/ai-writing-its-not-just-this-its-that-barrons/)
- **Measured: em dashes.** Freeburg (Mar 2026) tested 12 models from 5 providers. Telling models to avoid markdown eliminated or nearly eliminated headers, bullets and bold. **Em dashes persisted in every model except Llama**, and an explicit em-dash ban failed to remove them in some models (up to 9.1 per 1,000 words for GPT-4.1 under suppression). A base-vs-instruct comparison suggests the habit predates RLHF, so the author treats it as a fingerprint of each model's training rather than of prompt wording. — [arXiv 2603.27006](https://arxiv.org/abs/2603.27006)
- **Measured: antislop sampler / FTPO.** Paech et al. (ICLR 2026) report that some slop patterns occur **over 1,000x more often** in LLM output than in human text. The Antislop Sampler watches generation and backtracks when a banned string appears, and **suppresses 8,000+ patterns while maintaining quality**. Plain token banning (logit bias) **becomes unusable at about 2,000 patterns**. FTPO, a token-level fine-tune, gives **about 90% slop reduction** while maintaining or improving GSM8K, MMLU and creative-writing scores. **DPO gave weaker suppression and significantly degraded writing quality and lexical diversity.** — [arXiv 2510.15061](https://arxiv.org/abs/2510.15061); [antislop-sampler repo](https://github.com/sam-paech/antislop-sampler); [ICLR 2026 poster](https://iclr.cc/virtual/2026/poster/10008156)
- **Measured, but incidental.** In the LAMP study (CHI 2025), the generation prompts *explicitly asked for originality and no clichés*, and the outputs were still "rife with clichés". The authors attribute this to next-token probability favoring common phrasing and to RLHF favoring "safer" generic descriptions. — [arXiv 2409.14509](https://arxiv.org/html/2409.14509v5)
- **Vendor guidance (not a measured result).** Anthropic's current prompting guide, which covers Opus 5.5, Fable 5.x and Sonnet 5.5, says "Tell Claude what to do instead of what not to do". Its example replaces "Do not use markdown" with "Your response should be composed of smoothly flowing prose paragraphs." It also says to explain *why* a rule exists, because "Claude can generalize from the explanation". Its example: a bare "NEVER use ellipses" is less effective than giving the text-to-speech reason. — [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- **Opinion.** A Habr article argues that banning "not X but Y" outright can strip out real contrast the text needs. — [Habr](https://habr.com/en/articles/1032620/)

### Inferences
- A rule like "never write 'That's not X, that's Y'" probably gives you at most the roughly 50–75% reduction Boggia measured. Writing out the template may also prime it, which is the priming-failure mode in 2601.08070. Expect leftovers and near-synonym variants, such as "It isn't X. It's Y." or "Less X, more Y."
- The LAMP observation (clichés swapped for other clichés during LLM rewriting, see section 4) and the regex-based design of the antislop tools both suggest that phrase-level bans invite substitution. Paech's tools use regex and thousands of patterns for this reason. I found no study that directly measures near-synonym substitution under prompt bans (see Gaps).
- The strongest measured options are inference-time backtracking (antislop) and lightweight fine-tuning (FTPO, an SFT adapter). Neither is available when you call a hosted Claude or GPT model through an MCP host, so in that setting prompt wording and model choice are the levers you have.

### Gaps
- No study found that measures EQ-Bench slop score before and after *prompt-only* anti-slop instructions on the same model.
- No direct measurement found of near-synonym substitution after a banned phrase is suppressed by prompting.
- Boggia's exact instruction wording (positive or negative) was not accessible.

## 2. Few-shot examples (and bad/good pairs) vs. abstract rules

### Takeaway
Vendor guidance and practitioner consensus favor examples over abstract rules for tone and style. The research is thinner and mixed. Examples help, returns diminish after 4–5, models may copy them, and outputs still drift toward a generic AI tone. I found no rigorous head-to-head of rules versus examples for fiction dialogue, and no study of contrastive bad/good pairs for prose.

### Cited Findings
- **Vendor guidance.** Anthropic calls examples "one of the most reliable ways to steer Claude's output format, tone, and structure". It recommends 3–5 examples that are relevant, diverse (so Claude "doesn't pick up unintended patterns"), and wrapped in `<example>` tags. — [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- **Measured (2025).** "Catch Me If You Can? Not Yet" found that few-shot beats zero-shot at imitating everyday authors' styles. **Returns diminish beyond 4–5 examples**, and outputs often "default to a generic 'AI-flavored' tone despite being provided with few-shot examples". — [arXiv 2509.14543](https://arxiv.org/pdf/2509.14543)
- **Measured [older, Feb 2024].** "Crafting a Good Prompt or Providing Exemplary Dialogues?" (persona dialogue) found that when demonstrations resemble the query, models tend to **copy a stored demonstration response** (a co-occurrence reinforcement effect). — [arXiv 2402.09954](https://arxiv.org/pdf/2402.09954)
- **Measured, rewriting only.** In LAMP's automatic editing, detection improved from 2 to 5 shots and then plateaued. The rewrite prompts used 25 category-specific examples and still produced cliché-for-cliché swaps. — [arXiv 2409.14509](https://arxiv.org/html/2409.14509v5)
- **Measured: in-context vs. fine-tuning.** Chakrabarty, Ginsburg and Dhillon (v5 revised Nov 2026) had ChatGPT, Claude and Gemini emulate 50 award-winning authors. With *in-context prompting*, MFA-trained readers strongly disfavored the AI text: odds ratio 0.16 for stylistic fidelity and 0.13 for quality. After *fine-tuning on the author's complete works*, they favored it: OR 8.16 for fidelity and 1.87 for quality. AI detectors flagged 97% of the prompted outputs but only 3% of the fine-tuned ones. General readers favored the AI text even in the prompted condition (quality OR 1.82). — [arXiv 2510.13939](https://arxiv.org/abs/2510.13939)
- **Practitioner opinion.** The SillyTavern "Ali:Chat" guide says interesting example dialogue gives interesting output and boring examples give boring output. Its core method is to define a character mainly through example dialogue rather than trait lists. — [Ali:Chat style guide](https://docs.google.com/document/d/1qvcvZWhp24p14dsMlmj7vN4cM5RTDSj0gLaZSl1PPO8/mobilebasic)
- **Practitioner opinion.** A fiction-writing settings guide recommends style rules plus examples, arguing that a concrete target is more reliable than an abstract description. — [Noveble](https://www.noveble.com/blogs/finding-right-llm-settings)

### Inferences
- For a DM persona, a few varied snippets of real-sounding NPC talk will probably steer better than adjectives about style. They should be short so the model does not copy them and varied so it does not clone their rhythm. The cited evidence also suggests they will not by themselves remove the base model's house style.
- Contrastive bad/good pairs put the bad text into context, which risks the same priming as a ban list. This is untested, but it follows from section 1. If you use them, keep the "bad" side short or describe it rather than quoting it.

### Gaps
- No controlled study found comparing rules-only, examples-only and contrastive pairs for fiction dialogue naturalness.

## 3. Does describing a technique ("long sentence then short punch") make the model overuse it?

### Takeaway
I found no direct study. Indirect evidence fits the worry. The model mirrors the style and content of its prompt, demonstrations get copied, and naming a pattern makes it more accessible. So a style rule that names a device ("one fragment beat per scene") plausibly turns that device into a recurring move.

### Cited Findings
- **Vendor guidance.** "The formatting style used in your prompt might influence Claude's response style... try matching your prompt style to the output style you want." — [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- **Vendor guidance.** Examples should be diverse enough that Claude "doesn't pick up unintended patterns". — [same](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- **Measured.** A forbidden word named in the instruction draws attention and raises its own probability in failure cases (priming). — [arXiv 2601.08070](https://arxiv.org/html/2601.08070v1)
- **Opinion.** Daniel Miessler argues that AI clichés are old rhetorical figures run "as defaults", so they stop being load-bearing and become "wallpaper". — [danielmiessler.com](https://danielmiessler.com/drafts/ai-cliches-old-rhetoric-on-autoplay)

### Inferences
- Rules like "mix sentence lengths" and "one fragment beat per scene" are *techniques*. Models tend to apply named techniques as a quota, which produces the mechanical rhythm the user sees. Describing the goal (what the player should be able to picture, what the NPC wants) instead of the device is the lower-risk wording. This is an inference, not a measured finding.
- Because prompt style shapes output style, a persona prompt written in punchy fragments and lists will tend to come back sounding punchy and list-like.

### Gaps
- No experiment found that measures technique overuse after the technique is named in the prompt.

## 4. Two-pass draft → critique/rewrite

### Takeaway
A separate edit pass measurably helps, but much less than a human editor. The bottleneck is the rewrite, not the detection. LLM rewrites tend to swap clichés for other clichés, leave unnecessary exposition in place, and rarely add specific detail. LLM judges of fiction are also biased, so self-scoring loops can optimize the wrong thing.

### Cited Findings
- **Measured (LAMP, CHI 2025).** Twelve professional writers ranked three versions of 200 paragraphs (600 judgments). Average rank (1 = best): **writer-edited about 1.5, LLM-edited 1.99, raw LLM 2.51.** Writer-edited text came first 65% of the time, and raw LLM text came last 60% of the time. Both edited versions were significantly preferred over the raw output (p ≈ 1e-11 to 1e-31). — [arXiv 2409.14509](https://arxiv.org/html/2409.14509v5)
- **Measured.** Oracle (human-marked) spans and automatically detected spans gave nearly identical results, so **rewriting, not detection, is the bottleneck**. LLM detection precision was 0.46 at best (Claude-3.5-Sonnet and GPT-4o, 5-shot), against 0.57 between experts. — [same](https://arxiv.org/html/2409.14509v5)
- **Qualitative.** LLM edits swap clichés for other clichés. Unnecessary exposition is sometimes left in, and subtext is not revealed. Lack of specificity is the hardest category to fix. — [same](https://arxiv.org/html/2409.14509v5)
- **Taxonomy.** The seven idiosyncrasies are cliché, unnecessary/redundant exposition, purple prose, poor sentence structure, lack of specificity, awkward word choice, and tense inconsistency. GPT-4o, Claude-3.5-Sonnet and Llama-3.1-70B all showed them, and none clearly beat the others. [older models] — [same](https://arxiv.org/html/2409.14509v5)
- **Measured.** PREFINE (Oct 2025), a self-refine loop with user-specific rubrics, improved personalization while "preserving" story quality. It did not show large quality gains. — [arXiv 2510.21721](https://arxiv.org/pdf/2510.21721.pdf)
- **Measured.** LLM Review (Jan 2026) has agents give each other blind feedback but revise independently, which the authors argue keeps outputs more diverse than shared refinement. — [arXiv 2601.08003](https://arxiv.org/html/2601.08003)
- **Measured.** An AACL 2026 study finds LLM judges of creative stories often disagree with human ratings and show systematic biases, such as favoring their own outputs. — [AACL 2026](https://aclanthology.org/2026.aacl-long.203.pdf)
- **Practitioner anecdote.** One SillyTavern preset uses a separate "slop remover" pass with context length 1, plus a validator that fixes in-character consistency only and leaves the prose alone. — [rentry whimsicalpreset](https://rentry.co/whimsicalpreset)

### Inferences
- An editor pass scoped to *deletion* (cut exposition the listener already knows, cut stacked gestures) is likely safer than an open-ended "improve the prose" pass. Deletion was 25% of expert edits in LAMP, and generative rewrites are where new clichés get in.
- In a live, turn-based DM chat, a second pass doubles latency and cost. The measured gain is roughly a 0.5 rank improvement out of 3.

### Gaps
- No measured data found on whether a self-edit pass adds its own *new* slop, beyond LAMP's qualitative cliché-swap note.

## 5. Fine-tuning / preference tuning for style vs. prompting

### Takeaway
Measured results consistently show that fine-tuning beats prompting on style. Examples: author-corpus fine-tuning flipped expert preference (OR 0.13 → 1.87 on quality), an SFT adapter removed "not X but Y" where a prompt only halved it, and FTPO cut slop about 90%. Generic DPO toward "good writing" can hurt diversity and quality, and preference tuning is itself a main cause of homogenized LLM fiction.

### Cited Findings
- **Measured.** Author-corpus fine-tuning results: see section 2. Median cost was $81 per author. — [arXiv 2510.13939](https://arxiv.org/abs/2510.13939); companion CHI 2026 paper [arXiv 2601.18353](https://arxiv.org/html/2601.18353v1)
- **Measured.** FTPO cut slop about 90%. DPO gave weaker suppression and degraded quality and lexical diversity. — [arXiv 2510.15061](https://arxiv.org/abs/2510.15061)
- **Measured.** "Narrative Flattening" (May 2026) finds that each post-training stage (SFT, preference optimization, RL) narrows the thematic, affective and stylistic variety of LLM fiction. — [arXiv 2605.27878](https://arxiv.org/pdf/2605.27878)
- **Measured [older, 2025].** DivPO and "Modifying LLM Post-Training for Diverse Creative Writing" find that standard DPO raises quality but reduces diversity, and propose diversity-aware variants. — [arXiv 2501.18101](https://arxiv.org/pdf/2501.18101v1); [arXiv 2503.17126](https://arxiv.org/html/2503.17126v1)
- **Community fine-tunes, unmeasured.** nbeerbower's Gutenberg-DPO family (e.g. Inkling-Gutenberg-DPO, Qwen2.5-Gutenberg-Doppel) prefers public-domain human prose over synthetic slop. The model cards report no EQ-Bench or human-preference numbers. — [Inkling-Gutenberg-DPO](https://huggingface.co/nbeerbower/Inkling-Gutenberg-DPO); [Qwen2.5-Gutenberg-Doppel-32B](https://huggingface.co/nbeerbower/Qwen2.5-Gutenberg-Doppel-32B)

### Inferences
- Fine-tuning is the most effective lever measured, but it is unavailable for hosted frontier models served through an MCP host. It applies only if the project moves to open weights.

### Gaps
- No published before/after EQ-Bench numbers found for community Gutenberg/DPO fine-tunes.

## 6. Base model vs. prompting: how much is the model?

### Takeaway
A large share. Tics like em dashes and "not X but Y" vary sharply by model family and survive prompting at model-specific rates. Leaderboards show clear between-model slop differences. However, the two main creative-writing leaderboards nearly invert each other, so "which model writes most naturally" has no settled answer.

### Cited Findings
- **Measured.** Em-dash persistence under suppression is set by each model's fine-tuning: from 0.0 per 1k words (Llama) to 9.1 (GPT-4.1). — [arXiv 2603.27006](https://arxiv.org/abs/2603.27006)
- **Measured, leaderboard snapshot of 2026-09-01.** EQ-Bench Creative Writing v3 slop scores (lower is better): claude-opus-5 0.9, GLM-5.3 1.2, kimi-k3 1.3, against gpt-5.5 1.8 and gpt-5.6-terra 1.7. The EQ-Bench Elo leaders were claude-opus-5 (2116), kimi-k3 (2071) and GLM-5.3 (2062). On arena.ai's human-vote creative writing board, claude-fable-5 was #1 and claude-opus-5 was #10. kimi-k3 moved 21 places between the two boards. — [Digital Applied, Aug/Sep 2026](https://www.digitalapplied.com/blog/which-ai-model-writes-best-leaderboards-disagree)
- **Unverified snapshot.** A June 2026 digest reported Claude Opus 4.7 (2050.8) ahead of GPT-5.4 (1906.0) on EQ-Bench CW v3 Elo. Other aggregators name other leaders. The EQ-Bench page carries no as-of date. — [Benchmark digest 2026-06-01](https://buttondown.com/theaggregate/archive/ai-benchmark-digest-2026-06-01/); [EQ-Bench](https://eqbench.com/index.html)
- **Opinion, unsourced in snippet.** A critique claims frontier labs have noticed EQ-Bench scores often correlate *negatively* with good creative writing. — reported via search results for [benchmarklist / aiwiki creative_writing_v3](https://www.aiwiki.ai/wiki/creative_writing_v3); unverified
- **Measured [older models].** In LAMP, none of GPT-4o, Claude-3.5-Sonnet or Llama-3.1-70B clearly outperformed the others, which suggests the idiosyncrasies are shared across families. — [arXiv 2409.14509](https://arxiv.org/html/2409.14509v5)
- **Measured.** In the author-emulation study, *every* prompted frontier model was flagged as AI by detectors 97% of the time. Fine-tuning, not the choice of model, moved the result. — [arXiv 2510.13939](https://arxiv.org/abs/2510.13939)

### Inferences
- Moving among frontier models changes *which* tics appear and how often (slop scores roughly 0.9 to 1.8), but no prompted frontier model escapes the shared idiosyncrasies. Expect a model switch to help measurably but not to solve contrived dialogue. Without fine-tuning or sampler control, prompting plus model choice tops out below a human editor.
- Since the leaderboards disagree, the practical test is a small in-house A/B on the DM persona's own scenes, ideally judged by a human.

### Gaps
- No head-to-head found that crosses models with prompts (the same anti-slop prompt run on several frontier models, scored by humans).
- I did not verify the live EQ-Bench leaderboard as of December 2026.

## 7. Concrete prompt patterns practitioners report for natural dialogue

### Takeaway
All of this is practitioner opinion, not measured. The patterns that recur: give the reason behind each rule, describe the target rather than the device, put a few short varied dialogue examples in place of trait lists, keep narration lean (don't recount the player's own action back to them), and show emotion through what people do and say rather than stating it. Writing-craft ideas such as subtext, characters answering the wrong question, and limiting what each character knows map directly onto LAMP's "unnecessary exposition" and "cliché" categories, but I found no measured test of them as prompt rules.

### Cited Findings
- **Opinion.** Presets tell the model to avoid overly poetic writing, use a plain, matter-of-fact style, keep dialogue in the character's own voice, skip recounting actions, and react briefly to other characters. — [rentry.org/iy46hksf](https://rentry.org/iy46hksf)
- **Anecdote.** A rule to show emotion through gestures and dialogue rather than stating it removed most internal-state exposition. — [Runpod blog](https://blog.runpod.io/having-trouble-with-your-llm-prompts-just-ask-it-what-it-wants)
- **Opinion.** Ask for varied sentence structure, no recycled filler phrases, and no formulaic transitions. — [teletype baseprompt](https://teletype.in/@loliluna_ai/baseprompt)
- **Opinion.** Minimal-narration "conversation" presets exist for users tired of verbose roleplay. — [sphiratrioth README](https://huggingface.co/sphiratrioth666/SillyTavern-Presets-Sphiratrioth/blame/main/README.md)
- **Vendor guidance.** Explain why ("Claude can generalize from the explanation"). Phrase rules positively. Match the prompt's own style to the output you want. — [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- **Measured category.** "Unnecessary/redundant exposition — repeated, obvious, or implied information" is one of the seven expert-identified idiosyncrasies, and the hardest for LLM editors to fix. LLM editors also fail to "reveal subtext". — [arXiv 2409.14509](https://arxiv.org/html/2409.14509v5)
- **Practitioner caution.** Presets disagree with each other, for example 150–175 words per reply against 4–8 paragraphs. — [rentry whimsicalpreset](https://rentry.co/whimsicalpreset); [rentry iy46hksf](https://rentry.org/iy46hksf)

### Inferences
- For the DM persona, a likely more effective rewrite would:
  1. Turn ban-list items into positive goals with reasons. For example: "NPCs speak only what they'd say aloud to someone in the room, and they don't tell the party what the party already saw."
  2. Drop the named rhythm devices ("mix sentence lengths", "one fragment beat per scene"), because naming them invites quota-style use.
  3. Add 3–5 short, varied in-voice NPC exchanges as examples.
  4. Write the persona prompt itself in plain prose.
  5. Treat model choice as a separate, testable variable.

  None of this combination has been measured as a whole. It is a synthesis of the evidence above.
- The "would a person say this out loud" test, "answering the wrong question", and "limit what each character knows" are writing-craft heuristics. I found no LLM-specific measurement of them, so present them as untested.

### Gaps
- No measured study found on specific dialogue-naturalness prompt patterns (subtext, out-loud test, knowledge limits) for LLMs.
- The official SillyTavern docs only cover prompt mechanics. The style advice comes from community presets.
