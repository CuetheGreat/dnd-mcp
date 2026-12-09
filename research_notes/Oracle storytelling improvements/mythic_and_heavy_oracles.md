# Heavyweight GM-Emulator Oracles: Mythic GME 2e, CRGE, Recluse, Juice

Context for the report writer: the current `oracle` tool rolls d100 against a fixed likelihood (15/30/50/70/85), turns the extreme fifth of each band into "yes, and" / "no, but", and on any doubles (11..99) adds one of 6 generic event strings. Campaign state already persists quests, NPCs (motive/disposition), locations, secrets, and a log.

Source quality: the official Mythic 2e rulebook is paid and I could not open it. Several details below come from community references that reproduce or adapt the rules, mainly the "Chicago by Night solo engine" pages, which are an explicit *derivative* of Mythic, not the book. Exact 2e numbers I remember but could not confirm are listed under **Gaps**, labelled as unverified.

## Mythic GME 2e: Fate Chart, Fate Check, Chaos Factor, random events, Event Focus, Meaning tables, lists

### Takeaway
Mythic's distinctive move is that one piece of **state, the Chaos Factor (CF 1-9, start 5)**, shifts three things at once: the yes/no odds, how often random events fire, and (between scenes) how often scenes get altered or interrupted. CF is adjusted at the end of each scene based on whether the PCs were in control. Random events are **built from three parts (Context + Focus + Meaning)**. The Focus picks a *type* of event, and some types pull a specific actor or thread from weighted campaign lists. That is why Mythic's events attach to the actual story instead of being generic.

### Cited Findings
**Fate Chart (d100) structure**
- Odds ladder (2e naming): Certain, Nearly Certain, Very Likely, Likely, 50/50, Unlikely, Very Unlikely, Nearly Impossible, Impossible. Columns are CF 1-9. Roll d100; at or under the cell's threshold is Yes. Sample values: Likely = 35 at CF1, 65 at CF5; 50/50 = 20 at CF1, 50 at CF5; Impossible = "—" (no yes) at CF1 and 25 at CF9. — [Chicago by Night solo engine, Fate Chart (Mythic-derived)](https://chicago-by-night.pages.dev/reference/solo-engine/fate-chart)
- Word Mill says 2e "slightly simplified" the odds, renamed some of them "to give a more intuitive feel", and redesigned the chart. — [Word Mill Games, Mythic GME 2e page](https://wordmillgames.com/page/mythic-gme.html)
- The chart is "designed to skew probabilities towards answering a Yes as the Chaos Factor increases and No as it decreases." — [Solo Roleplaying Toolkit](https://tayruh.github.io/solo/solo-roleplaying-toolkit.html)
- Exceptional results: each cell carries a small number, the Exceptional Yes chance, which is roughly the bottom 20% of the yes range. Exceptional No is the mirror at the top of the no range. Community implementations use Exceptional Yes ≤ floor(threshold × 0.2) and Exceptional No ≥ 100 − floor((100 − threshold)/5). — [oldhobsgameroom Mythic project ch.3](https://oldhobsgameroom.blogspot.com/2025/03/mythic-rpg-project-chapter-3-part-1.html); [Chicago by Night Fate Chart](https://chicago-by-night.pages.dev/reference/solo-engine/fate-chart)
  - So the existing tool's "extreme fifth of each band" rule already matches Mythic's exceptional thresholds. The difference is that Mythic's thresholds move with CF, while ours are fixed.
- Results are Yes / No / Exceptional Yes / Exceptional No. A plain No is read as "the next most expected outcome". — [Chicago by Night Fate Chart](https://chicago-by-night.pages.dev/reference/solo-engine/fate-chart); [Glyph & Grok review](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator)

**Fate Check (chartless 2d10 alternative)**
- 2e has a separate Fate Check that answers without the chart. It was "updated from Mythic Variations II to make it feel more like the Fate Chart." — [Word Mill Games](https://wordmillgames.com/page/mythic-gme.html)
- The Variations II predecessor used 2d10 plus an odds modifier (0 for 50/50, ±2 likely/unlikely, ±4 very, ±6 sure thing/no way, ±8 has to be/impossible) and a chaos adjustment of ±2 at CF 3 or 6 (Variations II used a CF range of 3-6). — [RPGTips gme_fate_check docs](https://rdrr.io/github/rpg-tips/RPGTips/man/gme_fate_check.html)
- A community critique found the Variations II modifiers, all multiples of 2, too coarse and proposed integer steps with CF 1-9. 2e appears to have moved in this direction (unverified, see Gaps). — [Solo Dungeoneer / Roll20 forum discussion via search snippet](https://app.roll20.net/forum/permalink/1926652)

**Random events**
- Trigger: the Fate roll shows doubles (11, 22, … 99) **and the repeated digit is ≤ current CF**. The question is still answered normally. At CF 5, 33 fires an event and 77 does not. — [Chicago by Night Fate Chart](https://chicago-by-night.pages.dev/reference/solo-engine/fate-chart); [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html)
  - Implied frequency: 9 doubles in 100, so at CF N the per-question event chance is N%. That is 1% at CF1, 5% at CF5, and 9% at CF9. The existing tool fires on every double, a fixed 9%, which equals Mythic's *maximum-chaos* rate. (Arithmetic from the rule above.)
- Random events also come from **interrupted scenes** (see scene section). — [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html)
- Event = **Context** (the current situation, no table) + **Focus** (Event Focus table) + **Meaning** (word pair from Meaning tables). Interpret with "the first idea that fits all three." — [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html)

**Event Focus table** (d100). Entry semantics as explained by a walkthrough:
- *Remote Event*: something significant happens elsewhere and the PCs learn of it.
- *NPC Action*: an NPC chosen at random **from the Characters list** takes a significant action.
- *New NPC*: a new character enters (named in table listings; see Gaps).
- *NPC Positive / NPC Negative*: something good or bad happens to a listed NPC.
- *Move Toward a Thread*: a clue, item, advice, or insight advances a thread **rolled from the Threads list**, which is not necessarily the one the PC is pursuing.
- *Move Away from a Thread*: an obstacle or setback on a rolled thread.
- *Close a Thread*: a thread is removed and may spawn a new one. The walkthrough warns that closing a central thread can wreck a campaign and suggests rerolling or treating the result as Move Away.
- *PC Positive / PC Negative*.
- *Ambiguous Event*: atmosphere that doesn't change circumstances. It can optionally be added to a list.
- *Current Context*: the event ties to whatever is happening right now (see Gaps for range).
— [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html). A web-search summary mentioned the ranges 1-5 Remote Event and 21-40 NPC Action from an unnamed community reference among these results ([val.town mcp-mythic README](https://www.val.town/x/dcm31/mcp-mythic/branch/main/version/17/code/README.md), [Chicago by Night](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics)). I could not confirm which page, so treat this as weak corroboration.
- Mythic Magazine offers an "Adaptable Event Focus Table" that lets players write their own campaign-specific focus entries (e.g. "Weird Magic"). — [Mythic Magazine 24 (Scribd)](https://www.scribd.com/document/672858118/Mythic-Magazine-24)

**Meaning tables**
- 2e has **47 Meaning tables**: the general **Actions** and **Descriptions** tables (each read as a two-word roll, e.g. Action1+Action2 or Descriptor+Descriptor) plus **45 themed "Elements" tables** (e.g. characters, locations, objects, by genre or subject). — [Word Mill Games](https://wordmillgames.com/page/mythic-gme.html); [Glyph & Grok review](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator) ("roughly 15 pages of random word pairs")
- Word pairs are "inspiration, not a rule". The worked example pairs a PC Negative focus with the word "Punish". — [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html)

**Threads and Characters lists**
- Threads list holds goals, missions, and pending situations. Characters list holds active NPCs, organizations, and significant objects. Each list has 25 slots in 5 sections of 5. An element is added when it becomes active in a scene, and listing it again adds a duplicate entry (max 3), so **recurring elements get weighted** and come up more often. Selection rolls a d10 for the section and a d10 for the slot; in this derivative, an empty slot falls to the next occupied one. Completed threads and dead or irrelevant NPCs are removed, and a full list consolidates triples down to doubles. — [Chicago by Night Scene Mechanics (Mythic-derived)](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics)
- Reviewer's description: lists are "growing, contextualized roll tables", and frequently appearing elements come up more often. The reviewer calls lists and threads "ingenious" for letting story focus emerge through play. — [Glyph & Grok review](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator)
- 2e makes list management "more dynamic"; lists are "randomly selected when called for." — [Word Mill Games](https://wordmillgames.com/page/mythic-gme.html)
- 2e has an "Add List Elements" end-of-scene bookkeeping step (Scenes chapter, p.111). — [eynowdsolo substack comments](https://eynowdsolo.substack.com/p/the-handbasket-ride-episode-13/comments)

### Inferences
- CF is a **single pacing dial with feedback**. When PCs lose control, CF rises, so more yeses on "does the bad thing happen?" questions, more events, and more scene disruption. The story escalates toward a climax. When PCs dominate, CF falls and things calm down. A flat d100 vs fixed likelihood has no memory and so no arc.
- Focus + list draw is what makes events *specific*. "An NPC makes a move" (our current string) becomes "**[named NPC rolled from the persisted NPC list]** acts". "A quest advances" becomes "**[rolled quest]** moves toward/away/closes". This server already persists NPCs and quests, so it could implement the list draw cheaply by weighting each entity by how often it has appeared, or by recency.
- Our fixed 9% event rate equals Mythic's CF9 rate. That is likely too frequent for calm scenes, and it is a known complaint (see pitfalls).

### Gaps
- **Unverified (from memory, not confirmed by any fetched source):** Mythic 2e Event Focus d100 ranges as 1-5 Remote, 6-10 Ambiguous, 11-20 New NPC, 21-40 NPC Action, 41-45 NPC Negative, 46-50 NPC Positive, 51-55 Move Toward Thread, 56-65 Move Away From Thread, 66-70 Close Thread, 71-80 PC Negative, 81-85 PC Positive, 86-100 Current Context. Only 1-5 Remote and 21-40 NPC Action got weak corroboration. If correct, roughly 35% of events are about NPCs, 20% about threads, 15% about the PC, and 15% about current context.
- **Unverified (memory):** 2e Fate Check sums 2d10 + odds modifier (Certain +5, Nearly Certain +4, Very Likely +2, Likely +1, 50/50 0, Unlikely −1, Very Unlikely −2, Nearly Impossible −4, Impossible −5) + CF modifier (roughly symmetric around CF5 = 0, e.g. CF6 +1 … CF9 +5, mirrored below). 11+ = Yes, with exceptional results and random events keyed to doubles vs CF. I could not confirm the exact exceptional rule.
- **Conflict:** my recollection of the 2e 50/50 row at CF1 (around 10) differs from the Chicago derivative's 20. The derivative may have tweaked values. Full 2e chart values unconfirmed.
- Whether 2e falls back to "Choose" (pick the most logical element) or "next occupied" on an empty list slot is unconfirmed. The derivative uses next occupied.

## Mythic 2e scene mechanics: expected, altered, and interrupted scenes, and chaos adjustment

### Takeaway
Before each scene the player states the **expected scene**, then rolls d10 vs CF. A roll above CF means the scene happens as expected. At or under CF, odd means **Altered** (one element changes) and even means **Interrupt** (a different scene, generated as a random event). After each scene, CF goes ±1 based on whether the PCs were in control. Pacing therefore emerges from player success and failure rather than GM fiat.

### Cited Findings
- Scene check: roll 1d10 before every scene except the first. Odd and ≤ CF is Altered, even and ≤ CF is Interrupted, > CF is normal. At CF5: 1, 3, 5 alter, 2 and 4 interrupt, 6-10 are normal. So at CF5, 30% altered and 20% interrupted. If you have no idea what comes next, declare an Interrupt and generate it from the random event tables. — [Chicago by Night Scene Mechanics](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics); corroborated qualitatively by [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html) ("small alteration … or an interruption in the form of a Random Event … depends heavily on the current Chaos Factor")
- Altered-scene options: play the "next most expected" scene, tweak one element via a Fate Question, or roll the **Scene Adjustment table** (d10). In the derivative: remove or add a character, reduce or increase an activity, remove or add an object, or make two adjustments. — [Chicago by Night Scene Mechanics](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics); table existence confirmed by [Solo Roleplaying Toolkit](https://tayruh.github.io/solo/solo-roleplaying-toolkit.html)
- End-of-scene CF adjustment: start at 5, range 1-9. −1 if the PC drove the scene and no external pressure built. +1 if the PC was reactive, failed, or things worsened. The derivative adds a +0 option for mixed outcomes; core Mythic is ±1 by control. — [Chicago by Night Scene Mechanics](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics); [Glyph & Grok review](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator) ("adjusted … based on how much control the player characters had over the scene")
- Reviewer: building an expectation and then following or subverting it "matches good GM practice". The reviewer first thought "your expectation" was a cop-out and was convinced by the examples. — [Glyph & Grok review](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator)

### Inferences
- The **expected scene** step is a bias-reduction tool. The GM (here the AI) commits to the obvious next beat first, and the dice decide whether to subvert it. This is a strong fit for an AI DM, which tends toward predictable, player-pleasing continuations. A `scene_check(expected)` tool returning normal/altered/interrupt (and, on interrupt, a focused event) would translate directly.
- Altered (30% at CF5) versus Interrupt (20%) produces graded surprise: a tweak most of the time and a full redirect sometimes.

### Gaps
- I couldn't confirm whether 2e's own Scene Adjustment table matches the derivative's d10 entries exactly.

## CRGE, Recluse, and Juice: distinctive mechanics

### Takeaway
- **CRGE** answers with a 50/50-centred d100 chart whose extremes give and/but/"unexpectedly" results, plus a **Surge counter** that makes repeated flat answers progressively push the next roll toward the extremes. This guarantees twists arrive without a chaos dial.
- **Recluse** is 2d6 opposed. Doubles mean **the question's premise is wrong**, a uniquely elegant twist mechanism.
- **Juice** is a minimalist pocketfold built on Fate dice, with explicit "false assumption" results and an intensity system for properties.

### Cited Findings
**CRGE (Conjectural Roleplaying GM Emulator, Zach Best / Conjecture Games, PWYW on DriveThruRPG)**
- You ask a yes/no question, roll percentile, and read a chart. Most results are plain yes or no. Toward the ends of the range come "yes/no but", then "yes/no and", then "yes/no, and unexpectedly". Unexpected results draw from a separate list (examples: a character arrives unexpectedly, the scene ends before you're ready), which can be good or bad. — [Gnome Stew, "Running a solo game GM-less"](https://gnomestew.com/running-a-solo-game-gm-less/)
- The yes/no tool is named the **Loom of Fate**. The Surge Count is "an increasing counter that pushes answers towards the unexpected." — [pdfcoffee CRGE copy (search snippet; page 503'd on fetch)](https://pdfcoffee.com/crge-conjectural-roleplaying-gm-emulator-pdf-free.html)
- **Surge counter**: each flat yes/no result raises Surge. Gnome Stew says each counter gives +2 to the next roll, and Surge resets after any non-flat result. — [Gnome Stew](https://gnomestew.com/running-a-solo-game-gm-less/). The rule text snippet says the current Surge Count is "added to or subtracted from" the d100 roll (pushing away from the centre toward whichever extreme). — [pdfcoffee CRGE (snippet)](https://pdfcoffee.com/crge-conjectural-roleplaying-gm-emulator-pdf-free.html). With Surge 0, flat answers are much more likely, and each flat answer pushes toward qualified ones. — [Solo Roleplaying Toolkit](https://tayruh.github.io/solo/solo-roleplaying-toolkit.html)
  - The sources disagree on the increment size (+2 per flat answer vs. Surge added directly). Both agree on the core idea: escalate on flat results, reset on a twist.
- **Three charts** (knowledge, conflict, ending), each "more final, with fewer 'and' and 'but' results". Optional **story threads** list: unexpected results can shift focus between threads. Index cards track threads, developments, and Surge. Only roll when the answer moves the story; decide obvious things yourself. — [Gnome Stew](https://gnomestew.com/running-a-solo-game-gm-less/)
- Design choice: CRGE defaults to **50/50 with "answer erosion"** instead of likelihood odds, which preserves surprise when the player hesitates over odds. — [Lone Wolf RPG blog comments (Zach Best cited)](https://lonewolfrpgbackup1.blogspot.com/2015/08/i-love-mythic-gme-but-what-irks-me-most.html)
- Critique: CRGE handles deep tactical situations badly, and how to resolve "but"/"unexpected" can be unclear ("make a decision and move on"). — [Gnome Stew](https://gnomestew.com/running-a-solo-game-gm-less/)

**Recluse (Graven Utterance, 2019, one-page)**
- Roll one white and one black d6. White higher means Yes, black higher means No. If both dice are ≤3, add "But"; if both are ≥4, add "And". — [Graven Utterance, "Recluse solo engine"](https://gravenutterance.com/2019/03/24/recluse-solo-engine/)
- Likelihood: add an extra die of the favoured colour and keep the highest of that colour. Because low dice are discarded, uneven pools make "And" about **3× more likely than "But"**, which produces more extreme outcomes. — [Graven Utterance](https://gravenutterance.com/2019/03/24/recluse-solo-engine/)
- **Doubles mean the question's presupposition is wrong**. The question can't be answered yes or no: reword it or revise the assumptions. Example: "Does Sam grab the gun?" rolls 4-4, and the mobster turns out to be an undercover cop. There is no separate random event table; twists come from doubles and qualifiers. The design goal is to make the GM "an unreliable narrator", mimicking a player discovering their assumptions were wrong. No arithmetic, tables, or state. — [Graven Utterance](https://gravenutterance.com/2019/03/24/recluse-solo-engine/)
  - Base probabilities (arithmetic): doubles 6/36 ≈ 16.7%; Yes 15/36 ≈ 41.7%; No 41.7%. Within each answer, "And" (both ≥4, unequal) occurs in 3/15 and "But" (both ≤3, unequal) in 3/15.
- Meant as a drop-in replacement oracle for other emulators (so1um, CRGE). — [Graven Utterance](https://gravenutterance.com/2019/03/24/recluse-solo-engine/); [itch.io page](https://gravenutterance.itch.io/recluse)
- Described elsewhere as "basically a Yes/No oracle, but a very nice one". — [Monstermind, Analyzing solo procedures pt.1](https://monstermind.substack.com/p/analyzing-solo-procedures-part-1)

**Juice Oracle (thunder9861, free pocketfold, v11 2025)**
- Its Fate Check is "easy to read, intuitive to understand, and doesn't require any math, modifiers, or state". — [Juice itch.io page (search snippet)](https://thunder9861.itch.io/juice-oracle)
- It uses **Fate dice** (+/−/blank read as good/bad) so a range of results can be read at a glance. The author rejected single-d6 methods because they lack options like **"false assumption."** Juice derives from Mythic (the author found the Fate Chart "clunky") and was cut from multiple pages to one because hunting for the right table "broke the flow of play and caused decision paralysis." — [Randroll interview with Juice's creator](https://www.randroll.com/interview-juice/)
- **Intensity / Property**: roll 2 of 10 characteristics, then a d6 for low or high (e.g. "low power, high durability" weapon). In v10 the property intensity is a d10+d6, where 8 and 2 gives "Minor Style". — [Randroll interview](https://www.randroll.com/interview-juice/); [Juice v10 preview devlog](https://thunder9861.itch.io/juice-oracle/devlog/811708/juice-oracle-v10-preview)
- The pocketfold includes Mythic-inspired "test expectations", NPC behaviour, scene transitions, meaning tables, random events, a quest table, and "pay the price". Unalphabetized tables are ordered so they can be rolled with advantage or disadvantage, and italic entries chain to other tables. — [Juice v10 preview](https://thunder9861.itch.io/juice-oracle/devlog/811708/juice-oracle-v10-preview)
- The v11 instructions include tips for integrating Juice with D&D 5e and a primer on its relation to Mythic. — [Juice v11 devlog](https://thunder9861.itch.io/juice-oracle/devlog/1009177/juice-v11-with-instructions)

### Inferences
- **Surge** is anti-monotony pacing *without* a GM judgment call. Long runs of flat answers mechanically guarantee a twist soon, and a twist resets the pressure. It is simple to store server-side (one integer on the campaign).
- Recluse's **"wrong question" on doubles** is directly useful to an AI DM. Instead of bolting an event onto the answer (our doubles behaviour), the oracle tells the DM to *revise an assumption baked into the question*. That attacks the AI's own framing bias.
- Recluse's "And 3× more likely than But on uneven pools" means likelihood pushes toward *intensity*, not just toward yes. That is a different, arguably more dramatic, shape than a linear threshold.
- Juice's lesson is the flip side: fewer tables and no state keep the flow. Each extra mechanic must earn its interpretation cost.

### Gaps
- I couldn't fetch the CRGE PDF (503). Exact Loom of Fate thresholds, the Unexpectedly table entries, and the precise Surge increment are unverified, and the two Surge descriptions conflict.
- The Juice Fate Check's exact dice reading (e.g. how 2dF or similar maps to yes/and/but/false-assumption, and whether there's a likelihood modifier) wasn't in any fetched page. The instructions PDF wasn't fetched.

## Which mechanics serve pacing/tension, content/specificity, or GM-bias reduction

### Takeaway
- **Pacing/tension:** Mythic Chaos Factor (odds + event frequency + scene disruption), Mythic scene check, CRGE Surge, and CRGE's knowledge/conflict/ending charts.
- **Content/specificity:** Event Focus, Threads/Characters list draws, Meaning word pairs (Actions/Descriptions/Elements), Juice property/intensity, Scene Adjustment table.
- **Bias reduction:** the expected-scene test, Recluse's wrong-question doubles, CRGE's default 50/50, and the "phrase so yes is interesting" convention.

### Cited Findings
- CF "changes the tempo of the adventure as you play". Lists track "important goals and characters which are randomly selected when called for". Meaning tables "offer inspirational prompts for important details". — [Word Mill Games](https://wordmillgames.com/page/mythic-gme.html)
- Expectation-then-subversion is "good GM practice" for fairness. — [Glyph & Grok](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator)
- CRGE's final-ish charts reduce and/but results as a story nears resolution, which is pacing by question type. — [Gnome Stew](https://gnomestew.com/running-a-solo-game-gm-less/)
- Recluse's goal is to make the GM an "unreliable narrator". — [Graven Utterance](https://gravenutterance.com/2019/03/24/recluse-solo-engine/)

### Inferences
- The current tool has content specificity only weakly (6 generic strings), no pacing state, and no bias check. The biggest wins for an AI DM, in rough order of value per implementation cost:
  1. Event focus that **draws real entities** from persisted NPCs, quests, and locations, weighted by recency or frequency.
  2. A **tension/chaos integer** on the campaign that gates event chance (doubles ≤ CF) and shifts odds. It is adjusted ±1 at scene end, or after `close_session`/encounters, by whether the party was in control.
  3. An **expected-scene check** tool.
  4. Recluse-style **"bad premise"** results.
  5. Word-pair meaning prompts, which an LLM can interpret well; interpretation burden is the main human complaint, and it falls lightly on an LLM.

### Gaps
- No empirical (playtest/survey) data compares these mechanics. Claims about their storytelling value are designer and reviewer opinion.

## Known critiques and pitfalls

### Takeaway
The common complaints are: CF polarity (the same question gets different odds depending on how it's phrased), runaway or stalling at CF extremes, Yes odds climbing too fast with CF, meaning tables too open-ended or disconnected from the genre, Close Thread results killing favourite plots, table-hunting breaking flow, and too much bookkeeping.

### Cited Findings
- **Polarity**: CF raises Yes regardless of whether Yes is good or bad, so phrasing changes outcomes. Fix: phrase so Yes is the interesting or inconvenient outcome, or reframe odds as good/bad for the PC instead of yes/no. — [Lone Wolf RPG blog + comments](https://lonewolfrpgbackup1.blogspot.com/2015/08/i-love-mythic-gme-but-what-irks-me-most.html)
- **Extremes**: CF9 feels like "rock bottom"; low CF yields so many Nos it causes writer's block. One player dropped CF because the story "spirals out of control". Another inverts it into a "Climax Factor" (lower after chaotic scenes) to avoid a boredom spiral. A third shifts chart values only 5 per CF column because Yes rises too fast. — [Lone Wolf RPG blog comments](https://lonewolfrpgbackup1.blogspot.com/2015/08/i-love-mythic-gme-but-what-irks-me-most.html)
- **Event frequency**: suggestions include triggering events on a 1 on a smaller die that scales with CF, or skipping CF and rolling event tables directly. — [Lone Wolf RPG blog comments](https://lonewolfrpgbackup1.blogspot.com/2015/08/i-love-mythic-gme-but-what-irks-me-most.html)
- **Meaning tables too open-ended**, and random event meanings felt disconnected from the sandbox and genre, so players "had to force them to fit". — [search summary of Rolling Alone substack / Reddit](https://rollingalone.substack.com/p/rolling-without-a-gm-when-mythic). 2e's 45 themed Elements tables partly address this. — [Word Mill Games](https://wordmillgames.com/page/mythic-gme.html)
- **Close a Thread** can wreck a campaign; reroll or treat it as Move Away. Focus vs. meaning conflicts are left to the player. — [oldhobsgameroom ch.6](https://oldhobsgameroom.blogspot.com/2025/04/mythic-rpg-project-chapter-6-randomness.html)
- **Flow and bookkeeping**: stopping to word each question breaks flow. — [Lone Wolf comments](https://lonewolfrpgbackup1.blogspot.com/2015/08/i-love-mythic-gme-but-what-irks-me-most.html). Juice's author cut to one page because table-hunting caused "decision paralysis". — [Randroll](https://www.randroll.com/interview-juice/). A reviewer who isn't a fan of bookkeeping would skip the note-taking forms. — [Glyph & Grok](https://glyphngrok.substack.com/p/review-mythic-game-master-emulator)
- CRGE: unclear how to resolve "but"/"unexpected", and it is weak for tactics. — [Gnome Stew](https://gnomestew.com/running-a-solo-game-gm-less/)

### Inferences
- For this server: polarity matters because the AI chooses the phrasing. Either document "phrase so yes = the interesting/complicating outcome", or keep likelihood as an explicit input (as now) and apply CF only to event frequency and scene checks rather than to yes odds. That is a safer subset.
- Never auto-close a main quest from a random event. Map "Close Thread" to a suggestion the DM may convert to Move Away.
- Clamp CF (1-9) and default to 5 so a missing value can't push play into runaway or stall extremes.
- Bookkeeping cost is near zero for a server that already persists quests and NPCs, so the human-player objection to lists mostly disappears. Interpretation burden shifts to the LLM, which handles word pairs well but may need the focus, rolled entity, and words returned together in one response.

### Gaps
- I found no quantitative critique of 2e's random-event frequency specifically. The critiques found are mostly about 1e and community-wide.
