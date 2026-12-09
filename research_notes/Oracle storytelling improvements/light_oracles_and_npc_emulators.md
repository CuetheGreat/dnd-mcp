# Lightweight / narrative-forward solo oracles and NPC emulators

Scope: Ironsworn/Starforged, FU-style d6 oracle, Loner (Chance/Risk), UNE, PUM, Mythic meaning tables (for comparison), Lonelog, and community interpretation practice. Baseline for comparison is our `oracle` tool: d100 vs likelihood 15/30/50/70/85; the extreme fifth of each side becomes "yes, and" / "no, but"; no "yes, but" or "no, and"; doubles add one of 6 generic random-event strings.

## (a) Which systems include "yes, but" and "no, and", at what probabilities? Is a symmetric six-outcome spread better?

### Takeaway
Every dedicated "light" oracle I checked that grades answers uses all four qualified results (yes-and, yes-but, no-but, no-and), usually symmetrically; our current design is the outlier in having only the "good-for-the-asker" qualifiers on each side (yes-and, no-but). Ironsworn/Starforged take a different route: a binary yes/no plus a 10% "match" that means "extreme result or twist" in whichever direction fits.

### Cited Findings
- **Ironsworn Ask the Oracle (yes/no):** d100; yes on Almost Certain 11+, Likely 26+, 50/50 51+, Unlikely 76+, Small Chance 91+ (i.e. yes = 90/75/50/25/10%). "On a match, an extreme result or twist has occurred." — [Ironsworn SRD (CC-BY), Ask the Oracle](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- **Starforged** keeps the same five odds but phrases them as "roll at or under" (Small Chance 10 or less ... Almost Certain 90 or less); on a match, "envision an extreme result or twist." Starforged's move also offers four ways to resolve a question: *draw a conclusion* (pick the most interesting/obvious answer), *spark an idea* (roll a prompt table), *ask a yes/no question*, and *pick two* (envision two options, rate one likely, roll; if not, it's the other). — [Starforged SRD mirror, Ask the Oracle](https://rsek.github.io/starforged-srd/moves/fate/ask_the_oracle)
- Ironsworn matches on challenge dice are also prompts: a strong hit with a match "should be a narrative twist or new opportunity," a miss with a match "a heightened negative outcome or complication." — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- Match probability: a d100 read as two d10s matches on 11, 22, ... 99, 00 = 10 of 100 results (my arithmetic from the SRD's two-d10 reading; the SRD says oracle rolls use two d10 for 1-100). — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- **FU-style six-outcome d6** (as reproduced in community solo handouts): 1 No-and, 2 No, 3 No-but, 4 Yes-but, 5 Yes, 6 Yes-and; each 1/6. A +1/-1 modifier shifts the die and removes one extreme. Note: I could not access the official FU rulebook text; this is the commonly circulated mapping. — [Scribd solo handout](https://www.scribd.com/document/522243295/Solo-1) (secondary; uncertain fidelity to FU core)
- **FUBAR** (an FU hack) uses a four-result table: No (and something else happens), No-but (silver lining), Yes-but (catch), Yes. Note it keeps "yes, but" and folds "no, and" into plain No. — [FUBAR v1.1 on Scribd](https://www.scribd.com/document/422375342/FUBARv1-1-pdf)
- **Loner (Chance/Risk 2d6):** Yes if Chance > Risk, No if Risk > Chance; "and" when both dice are 3+, "but" when both are under 3; equal dice add 1 to a Twist Counter, and at 3 a major event triggers. Advantage = roll two Chance dice keep higher; disadvantage = two Risk dice, discard the lower. — [Rolling Alone, "First Look: Loner"](https://rollingalone.substack.com/p/the-weekend-first-look-loner); [Loner 2nd ed. on itch](https://zeruhur.itch.io/loner-2nd-edition)
- Loner probabilities (my arithmetic from the rules above, non-advantaged): Yes-and 6/36 (16.7%), Yes 8/36 (22.2%), Yes-but 1/36 (2.8%), same split for No; doubles 6/36 (16.7%). So Loner's "but" is rare and "and" common. **Uncertain:** what the yes/no answer is on doubles in each edition — the article only shows the counter increment.
- Community note: one player found a single d6 six-outcome oracle produced "too many AND's or BUT's" and switched to 2d6 (one die for yes/no, one for the qualifier). — [itch.io post summarized in search](https://itch.io/post/13010496) (secondary)
- **PUM (Plot Unfolding Machine)** revision 8.3 added a "Granular Yes or No oracle variant with 6 levels of bias"; an earlier revision describes a yes/no oracle "with three points of view." Exact probabilities are only in the paid PDF. — [PUM devlog rev. 83](https://jeansenvaars.itch.io/plot-unfolding-machine/devlog/892547/plot-unfolding-machine-revision-83-available); [PUM product page](https://jeansenvaars.itch.io/plot-unfolding-machine)
- Tone of the four qualifiers, per a Loner player: "Yes, but" is uneasy success, "No, and" is collapse with consequences. — [Zotiquest, "Dice as diviners"](https://zotiquest.substack.com/p/dice-as-diviners-trusting-the-oracle)

### Inferences
- Our mapping (extreme yes = "yes, and", extreme no = "no, but") means the asker never gets a complicated success or a compounding failure; the two most story-generating results in other systems ("yes, but" = cost; "no, and" = escalation) are missing. Adding them is the single highest-value change.
- A clean way to get six outcomes from our d100-vs-likelihood roll: keep the yes/no split, then classify by distance from the threshold — near the threshold = "but" (on either side: a narrow yes is "yes, but", a narrow no is "no, but"), far from it = "and" ("yes, and" at the very low end, "no, and" at the very high end), middle = plain. This keeps likelihood meaningful and makes qualifiers symmetric. Alternatively roll an independent d6 qualifier (1 = and, 6 = but, else plain) — the 2d6 approach players preferred over the single d6.
- Symmetric is the norm, not necessarily "better" by proof; the design choice is frequency. FU gives qualifiers 4/6 of the time (noisy); Loner ~39% "and" and ~6% "but"; Ironsworn ~10% twist. For an AI DM that must narrate every qualifier, a total qualified rate around 30-40% with "but" not vanishingly rare seems a reasonable target (my judgement).
- Ironsworn's "pick two" and "draw a conclusion" options are worth copying into tool guidance: an AI DM can propose the two most plausible answers and let the dice choose, which keeps results coherent.
- Loner's Twist Counter (accumulate doubles, fire a major event at 3) is a better pacing device than our "random event on every doubles": it delays and concentrates surprises. It maps easily to persisted campaign state.

### Gaps
- Official FU rulebook oracle wording/probabilities not verified (only community copies).
- Loner's yes/no answer on doubles, and its Twist table structure, not confirmed.
- PUM's exact six-bias probabilities are paywalled.
- "BOLD / Book of Adventure" oracle: I found no source identifying this product; could not research. "Tiny Solo oracle" and "Rory's Story Cubes"-style prompting were not researched in depth (budget).

## (b) Spark / meaning word-pair tables: how they work, sizes, themed sub-tables

### Takeaway
The standard pattern is two d100 tables of 100 single words each, combined into a two-word prompt (verb+noun for events/goals, adjective+noun for places/things/encounters), plus themed tables that replace the generic pair when context is known. They are explicitly interpretive.

### Cited Findings
- **Ironsworn Action + Theme:** each a d100 table of 100 entries (e.g. Scheme, Clash, Summon / Risk, Bond, Vengeance). Roll both for an action and a subject; "Use this table to inspire a discovery, event, character goal, or situation." Matches are ignored on these tables. — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- Ironsworn hard-to-read results: check one row up or down, or reverse the digits (37 -> 73). — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- **Starforged core oracles:** four d100 tables of 100 entries: Action (verb), Theme (noun) for goals/situations/events; Descriptor (adjective), Focus (noun) for the nature of a location, discovery or encounter. — [Dataforged core oracles](https://unpkg.com/dataforged@1.5.3/markdown/oracles/core.md)
- Starforged themed sub-tables fall back to the generic pair: several location sub-tables (Feature, Peril, creature tables) reserve 97-100 for "Descriptor + Focus." Location Themes (8 themes, Chaotic to Sacred) are chosen to fit what is known, or rolled. — [Dataforged location themes](https://unpkg.com/dataforged@1.5.3/markdown/oracles/location-themes.md)
- **Mythic meaning tables** (for comparison): Actions table yields two-word results (e.g. "Fight Adversities"); a Descriptions table gives adjectives for appearance/vibe; Mythic Magazine 18 added a third category, "Elements" (themed tables for specific subjects such as characters or locations). — [RPGTips Mythic Actions](https://rdrr.io/github/rpg-tips/RPGTips/man/gme_actions_table.html); [community MCP-Mythic README](https://www.val.town/x/dcm31/mcp-mythic/branch/main/version/42/code/README.md); [Mythic Magazine 18 (Scribd)](https://www.scribd.com/document/615023317/Mythic-Magazine-018)
- **UNE** uses the same word-pair pattern for NPCs: identity = modifier + noun (e.g. "nefarious officer"); motivation = verb (d100) + noun (d100) "as if to form a simple sentence," up to three motivations, rerolling a repeated noun column. — [UNE rulebook summary (Scribd)](https://www.scribd.com/document/514499157/UNE); [Sigafoos/une software port](https://github.com/Sigafoos/une)
- **PUM** describes its oracles as "concrete, made of evocative phrases" (phrases rather than single words), including "Reason (why)" for character justification, plus "Looks" and "Intent." — [PUM product page](https://jeansenvaars.itch.io/plot-unfolding-machine); [PUM v7 rev 7 devlog](https://jeansenvaars.itch.io/plot-unfolding-machine/devlog/655180/pum-v7-revision-7-released-double-seven)
- Community: "You don't need to actually incorporate the words you rolled... If they sparked your imagination, their job is done." — [Capacle, "How random words make perfect sense"](https://capacle.substack.com/p/holy-cow-that-makes-perfect-sense)

### Inferences
- Our six generic random-event strings are the weakest part of the current design: an LLM given "something unexpected happens" will default to its most probable cliché. A verb+noun or adjective+noun pair is specific enough to break that.
- Two pair types cover most needs: Action+Theme (what happens / what someone wants) and Descriptor+Focus (what a place/thing/encounter is like). A third NPC pair (identity modifier+noun, motivation verb+noun) is UNE's contribution.
- Themed sub-tables matter less for an LLM than for a human (the LLM can theme a generic word itself), but a D&D-flavored word list (not sci-fi Starforged vocabulary) is needed. CC-BY Ironsworn Action/Theme lists are usable with attribution; Starforged content is also CC-BY via Dataforged (license should be confirmed before copying).
- Better than themed tables for us: feed the spark the *campaign context* (an existing NPC, quest, location, or secret, chosen at random) alongside the word pair, so prompts pull toward established threads rather than inventing new ones. This is our persisted-state advantage over paper oracles.

### Gaps
- Exact Mythic table counts and sizes not confirmed from a primary source.
- License of Dataforged/Starforged text not re-verified in this pass.

## (c) NPC-reaction emulation for social scenes (UNE) and combining with persisted disposition/motive

### Takeaway
UNE splits NPC generation (identity, power, motivations — persistent) from conversation (mood, bearing, focus — per-scene). Mood is a d100 lookup whose distribution is skewed by the PC-NPC relationship, which maps almost directly onto our persisted `disposition`; motive maps onto UNE motivations.

### Cited Findings
- UNE purpose: supplement for any RPG to create and play NPCs, usable without a GM; ~18 pages, 8 of tables. — [UNE summary (Scribd)](https://www.scribd.com/document/514499157/UNE); [itch.io community note](https://itch.io/post/5622094)
- Generation: identity (modifier + noun); optional power level vs PCs (d100, Table 3, influenced by scene randomness level); motivations (verb Table 4 + noun Table 5, up to three). — [UNE (Scribd)](https://www.scribd.com/document/514499157/UNE)
- Conversation ("NPC Discussion" module, used instead of binary yes/no responses): roll Bearing (how the NPC regards the topic), roll d100 Focus (topic), combine them for the basis of the NPC's stance; conversation mood is "much more dynamic" than relationship-scale results. — [UNE (Scribd), via search summary](https://www.scribd.com/document/514499157/UNE)
- A community code port (RPGTips, R) gives concrete values (may not match the book exactly):
  - **Mood:** d100 against a column chosen by relationship (loved, friendly, peaceful, neutral, distrustful, hostile, hated), yielding one of seven moods: withdrawn, guarded, cautious, neutral, sociable, helpful, forthcoming. E.g. neutral: withdrawn 1-5, guarded 6-15, cautious 16-30, neutral 31-60, sociable 61-85, helpful 86-95, forthcoming 96-100; hated: withdrawn 1-15 ... forthcoming 100 only; loved: withdrawn 1 ... forthcoming 86-100.
  - **Bearing:** 8 demeanors (scheming, insane, friendly, hostile, inquisitive, knowing, mysterious, prejudiced), each with 10 words (e.g. scheming: intent, bargain, plan, plot...; mysterious: rumor, secrets, misdirection...; hostile: death, capture, judgement...).
  - **Focus:** 33 topics picked uniformly.
  — [RPGTips une_conv.R](https://rdrr.io/github/rpg-tips/RPGTips/src/R/une_conv.R); [docs](https://rdrr.io/github/rpg-tips/RPGTips/man/une_conv.html)
- Note on the port: even under "hated," the mood can come out sociable/helpful (~15%), so relationship biases but does not dictate mood. — [RPGTips une_conv.R](https://rdrr.io/github/rpg-tips/RPGTips/src/R/une_conv.R)
- PUM's sibling "Scene Unfolding Machine" focuses on emulating NPC behavior (no mechanics details available). — [PUM product page](https://jeansenvaars.itch.io/plot-unfolding-machine)
- Starforged's Ask the Oracle explicitly lists "determine how another character responds" as a use. — [Starforged SRD mirror](https://rsek.github.io/starforged-srd/moves/fate/ask_the_oracle)

### Inferences
- Direct fit: persisted NPC `disposition` = UNE relationship column; roll mood per scene from it. This gives NPCs believable day-to-day variance (a friendly innkeeper who is guarded tonight) without overwriting the persistent attitude. Persisted `motive` = UNE motivation; the AI should have the rolled bearing word + focus topic filtered through that motive ("scheming / bargain" from an NPC whose motive is "protect her brother").
- A social-scene tool could return: mood (7-step, biased by disposition), bearing word, and optionally a focus topic — a compact, specific prompt that an LLM narrates far better than "the NPC reacts."
- Yes/no questions to an NPC ("Will he lend us the boat?") can still use the six-outcome oracle, with likelihood shifted by mood. UNE's own split (Response module for binary; Discussion module for open talk) supports offering both.
- Mood could feed back: a strong social result (yes-and) is a good moment to call `update_npc` to shift disposition one step; the oracle should not do this silently.
- Persisting rolled motive/identity on first appearance (UNE generation) fits our existing `add_npc` with motive.

### Gaps
- Official UNE table values (mood thresholds, power level, motivation lists) not verified against the DriveThruRPG PDF; the R port is the only numeric source found. UNE's exact conversation-turn procedure (whether mood is rerolled mid-conversation) not confirmed.
- MUNE (mini UNE) was surfaced but not read.

## (d) Consequence tables: Ironsworn "Pay the Price" and similar

### Takeaway
Pay the Price is a three-option move (obvious consequence / weigh two via oracle / roll the table) backed by a d100 menu of ~16 abstract consequence categories, with "roll again, worse" and "roll twice, both happen" at the extremes.

### Cited Findings
- Move: choose one — make the most obvious negative outcome happen; envision two negative outcomes, rate one likely and Ask the Oracle; or roll the table. "When in doubt, suffer -2 from the appropriate track" [paraphrased fallback in the table summary]. — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- Table structure (d100, paraphrased): 1-2 roll again and make it worse (repeat = something dreadful); 3-5 a trusted person/community loses faith or acts against you; 6-9 someone/something you care about is endangered; 10-16 separated from something/someone; 17-23 unintended effect; 24-32 something of value lost/destroyed; 33-41 situation worsens; 42-50 new danger or foe; 51-59 delay or disadvantage; 60-68 harm; 69-77 stress; 78-85 surprising complication; 86-90 resources wasted; 91-94 forced to act against your intentions; 95-98 an ally (or you, if alone) put in harm's way; 99-00 roll twice more, both occur (match = worse). — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- With a GM, the GM decides or has the player roll the table. — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)

### Inferences
- The categories map well to 5e mechanics: harm -> HP damage; stress -> a condition or exhaustion; resources wasted -> spent spell slots/consumables/gold; delay -> a clock/time cost; ally endangered -> a party member or NPC; trusted person loses faith -> `update_npc` disposition drop; new foe -> encounter.
- For an AI DM, a "pay the price" result attached to "no, and" (and optionally "yes, but") would give it a concrete category instead of improvising a generic failure. The "most obvious outcome first" rule should be guidance: roll the table only when nothing obvious exists, which keeps consequences coherent.
- Biasing the roll toward campaign state (e.g. "ally endangered" picks a real party member/NPC; "trusted person loses faith" picks a real NPC) is where our persisted state adds value.
- A matching "yes, but" cost menu is implied by the same design but Ironsworn doesn't ship one separately; we could reuse Pay the Price categories at lower severity.

### Gaps
- No positive-side counterpart (an "opportunity" table) found in this pass; Ironsworn handles that through match twists and strong-hit options.

## Practical community advice on making oracle results meaningful (and Lonelog/logging)

### Takeaway
Consistent advice: ask only when the answer isn't obvious, go with the first reasonable interpretation, read results in the context of the question and established fiction, clarify with a follow-up question rather than rerolling, and don't force the literal words. Logging (Lonelog) keeps mechanics and fiction separate so past oracle results stay visible.

### Cited Findings
- "If an answer leaps to mind, go with it. If you're not sure, Ask the Oracle." Ironsworn also warns that over-relying on random generators can stall momentum or make the story incoherent; keep the fiction interesting and consistent with what has already happened. — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- "Consider the answer in the context of your question and the current situation." "Your first instinct is often the right one." — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- "Go with your first instinct. If it doesn't make sense, ask a follow-up question to clarify." / "The Oracle doesn't give you a story, it gives you raw material." — [Kate Plays, "Solo play with a generic oracle"](https://kateplays.substack.com/p/solo-play-with-a-generic-oracle); [Kate Plays, "Beyond the oracle"](https://kateplays.substack.com/p/beyond-the-oracle) (attribution of each line per search summary; both from this blog)
- Clarifying rolls can escalate a twist — beware stacking questions. — [search summary of a Storypath-style guide; source not individually verified](https://www.scribd.com/document/576920313/Easier-Solo-Play)
- After "No, and" ask what else breaks; after "Yes, but" decide the cost; accept results you dislike — the oracle is for "listening" rather than directing. — [Zotiquest](https://zotiquest.substack.com/p/dice-as-diviners-trusting-the-oracle)
- **Lonelog:** shorthand notation for solo-RPG session logs by Roberto Bisceglie (evolved from "Solo TTRPG Notation"); aims to separate mechanics from fiction and stay compact; v1.5.0 added oracle dice notation; CC BY-SA 4.0; Obsidian plugin and group-play "Partylog" add-on exist. — [Lonelog on itch](https://zeruhur.itch.io/lonelog); [Solo TTRPG Notation](https://zeruhur.itch.io/solo-ttrpg-notation); [Lonelog devlog](https://lonelog.itch.io/lonelog/devlog); [Partylog](https://lonelog.itch.io/partylog); [Ironsworn + Lonelog guide](https://everhaunted.substack.com/p/logging-your-ironsworn-campaign-a)

### Inferences
- Tool-guidance for the AI DM: (1) only call the oracle when no rule or established fact answers the question (already in our server instructions); (2) state the question and likelihood before rolling; (3) commit to the first interpretation consistent with the log; (4) never reroll — ask a narrower follow-up instead; (5) use spark words as direction, not literal objects.
- Repetition avoidance is the AI-specific problem. Paper players avoid it naturally; an LLM drifts to the same few twists. Mitigations: a large word-pair pool (100x100 = 10,000 combinations), returning a real campaign entity (NPC/quest/secret) with the event, and logging oracle results (question, answer, qualifier, spark) via `add_log_entry` so the model sees what it already used.
- Lonelog's core idea — a compact, structured line per mechanical event, separate from narration — is close to what our `summary.ts` one-liners already do; an oracle result line like `Q: Is the bridge guarded? (likely) -> d100 34: Yes, but | spark: Betray/Supply` would fit that pattern and make the log useful for later continuity.

### Gaps
- Did not retrieve Lonelog's actual symbol definitions (action/oracle/consequence markers).
- r/Solo_Roleplaying wiki/threads were not directly reachable via search; advice comes from blogs and SRD text instead.
