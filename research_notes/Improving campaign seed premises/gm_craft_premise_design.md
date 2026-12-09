# GM Craft: Designing Robust Campaign Premises

Scope: established tabletop GM-craft on what a campaign premise (setting, central conflict, antagonist, opening situation) should contain, for an AI DM running solo D&D 5e. Sources fetched directly unless marked "(search snippet)".

## 1. What makes a campaign premise / pitch work?

### Takeaway
Respected sources agree on a small, structured core: a one-sentence pitch, a handful of distinctive world "truths", 1-3 active threats ("fronts"), and a concrete opening where "something happens". Premises should describe a *situation* (forces with goals, places, secrets), never a scripted plot.

### Cited Findings
- Sly Flourish (Mike Shea) campaign pitch: describe the campaign's central theme in a single sentence; it becomes the campaign's main focus and is shared with players at session zero. Examples: "Prevent the coming of the Black Moon", "Find the seven keys to the gates of Ilumenia." — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Six Truths: identify six truths that set the campaign apart and share them with players. Example truths: "Sages and cultists describe the coming of the Black Moon — an elder evil that will swallow the world"; a floating obsidian citadel has appeared above the mountains to the north. — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Campaign fronts (Shea): external motivators that advance and retreat as the campaign develops; up to three at once; often villains but can be forces like natural disasters or grim fate (examples: thieves' guild, armageddon cult, meteor storm, ancient lich). — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Session zero one-page campaign guide: theme, six truths, suitable character options, potentially troubling themes, possible group patrons; discuss safety tools/hard lines; choose a group patron and build characters around the campaign's goal; end with a short adventure. — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Strong start: puts the game "in the middle of the action"; "When in doubt, start with a fight." The key driver is "something happens" (search snippet). — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html); [Eight Steps 2023](https://slyflourish.com/eight_steps_2023.html)
- Secrets and clues: single short sentences describing something characters can discover; keep them abstract from where they're discovered so they can be placed wherever fits; write ~10 per session; carry unused ones forward (search snippet for carry-forward). — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html); [Reusing Secrets and Clues](https://slyflourish.com/reusing_secrets_and_clues.html)
- Fantastic locations: short evocative title ("The Sunspire") plus three fantastic aspects (e.g. a moat of molten rock, huge elven glyphs carved into ancient stone). — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- NPCs: outline only critical ones — name + connection to the adventure, wrapped in an archetype from popular fiction; improvise the rest. — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Justin Alexander, "Don't Prep Plots": a plot is a fixed sequence of events; a situation is a set of circumstances whose outcomes depend on what the PCs do. Each scripted step is "a chain of potential points of failure"; prepping plots is harder than prepping situations. — [The Alexandrian: Don't Prep Plots](https://thealexandrian.net/wordpress/4147/roleplaying-games/dont-prep-plots)
- Alexander: instead of predicting PC actions, ask "What is the bad guy trying to do?"; prep the opponents' toolkit (personnel, equipment, locations, information) rather than detailed contingencies. — [Don't Prep Plots](https://thealexandrian.net/wordpress/4147/roleplaying-games/dont-prep-plots)
- Three Clue Rule: "For any conclusion you want the PCs to make, include at least three clues." Reward clever approaches with information (permissive clue-finding); when players stall, use a proactive event ("Have a guy with a gun walk through the door") that delivers new clues. — [The Alexandrian: Three Clue Rule](https://thealexandrian.net/wordpress/1118/roleplaying-games/three-clue-rule)
- Inverse Three Clue Rule: "If the PCs have access to ANY three clues, they will reach at least ONE conclusion." This is what lets nodes be visited in any order. — [Node-Based Scenario Design Part 3](https://thealexandrian.net/wordpress/7985/roleplaying-games/node-based-scenario-design-part-3-inverting-the-three-clue-rule)
- The plotted (A then B then C) approach is "inimical to meaningful player choice"; every arrow is a chokepoint. — [Node-Based Scenario Design Part 1](https://thealexandrian.net/wordpress/7949/roleplaying-games/node-based-scenario-design-part-1-the-plotted-approach)
- Node-based campaigns: treat each scenario as a node connected by clues; a node can be as small as a single NPC; "you don't actually need to prep that scenario until the PCs move to engage it" (Ptolus Act I: 13 scenarios planned, 7 prepped). A campaign-spanning goal or countdown (a ritual, an apocalypse) is a "meta-scenario" draped over the node structure. — [Secret Life of Nodes Part 2](https://thealexandrian.net/wordpress/45268/roleplaying-games/the-secret-life-of-nodes-part-2-node-based-campaigns)

### Inferences
- A seed record maps naturally onto: `pitch` (1 sentence), `truths` (~6 short facts), `fronts` (1-3), `strongStart`, `secrets` (~10, location-agnostic), `locations` (name + 3 aspects), `npcs` (name + tie + archetype). Each of these fields has a direct named precedent above.
- For an AI DM, "situation not plot" means the seed should carry *who wants what and what they'll do*, not a scene sequence. Clue-redundancy (3+ leads to each key revelation/location) protects a solo player who misses things.

### Gaps
- Could not retrieve Return of the Lazy Dungeon Master's full text; the Resource Document summary was used instead. No direct Shea page titled "campaign pitch" was fetched.

## 2. How should an antagonist/threat act independently of the player?

### Takeaway
Give each threat a goal/impulse, an unopposed timeline of escalating steps (grim portents / clock), a concrete "doom" if it completes, and a toolkit of resources. Advance it when the player is elsewhere or fails.

### Cited Findings
- Dungeon World Fronts: create 2-3 dangers; each gets an impending doom; grim portents (1-3 for an adventure front, 3-5 for a campaign front); 1-3 stakes questions; a general cast. — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- "Every danger has a crucial motivation that drives it called its impulse." Danger types with impulses, e.g. Cult (infest from within), Corrupt Government (maintain the status quo), Misguided Good (do what is "right" at any cost), Lord of the Undead (seek true immortality), Dragon (hoard, protect the clutch), Ancient Curse (ensnare), Cursed Places like Dark Portal (disgorge demons). — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Impending doom types: Tyranny, Pestilence, Destruction, Usurpation, Impoverishment, Rampant Chaos. When all portents come to pass, the danger resolves and the world changes. — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Grim portents are "possible moves waiting in the wings"; advance them descriptively (something changed in play) or prescriptively (as a hard move); when one fires, check other dangers in the front. Neglected fronts keep advancing offscreen; caution past three or four active fronts. Write a short nutshell description of the danger "without forecasting its course." — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Blades in the Dark clocks: danger clocks tick 1-3 segments on complications and the danger "comes to fruition" when full; racing clocks pit PCs against a threat; linked clocks unlock another; faction clocks track long-term NPC goals and advance during downtime, so the world changes without PC involvement. Size: 4 (complex), 6 (more complicated), 8 (daunting). Make the clock "about the obstacle, not the method." — [Blades in the Dark: Progress Clocks](https://bladesinthedark.com/progress-clocks)
- Angry GM: "a villain is a motivation and a resolution. A villain is an adventure." The villain's goal "defines everything about the adventure: how it starts and all the different ways it can end." First "Figure out what the villain will do if they remain completely unopposed"; "whenever the players fall behind, the villain probably gets ahead." Plan how PCs might disrupt the plan, how the villain responds, and the villain's resources. — [The Angry GM: Villains and Plots](https://theangrygm.com/villains-and-plots-the-villain-as-plot/)
- Matt Colville's "Villain Actions" (round-1, round-2, round-3 distinct actions giving a fight narrative shape) — known only via secondary coverage. — [Nerdarchy](https://nerdarchy.com/a-mouthful-of-5e-dd-villain-actions-inspired-by-matt-colville/) (secondary)

### Inferences
- Recommended antagonist fields: `goal` (concrete, falsifiable), `impulse` (one verb phrase), `resources/toolkit` (lieutenants, assets, places, information), `escalation` (3-5 ordered portents, each an observable world change), `doom` (what the world looks like if unopposed), `stakesQuestions` (1-3 concrete questions to "play to find out"). This project already has quest escalation stages; the same shape fits the BBEG.
- Prefer 2-3 fronts with different impulses, which creates the faction tension that makes choices meaningful.

### Gaps
- Stars Without Number / Worlds Without Number faction-turn rules (goals, assets, FC) could not be verified from an official source; only a fan derivative was found ([Stars Without End](https://forums.civfanatics.com/threads/stars-without-end.619286/latest)), so it is not cited as fact. Kevin Crawford's adventure tags (Enemies/Friends/Complications/Things/Places) are not verified here.
- No Colville primary transcript found.

## 3. Giving the PC an entry point, personal stakes, and meaningful choices

### Takeaway
Pair a long-term goal with an immediate, resolvable inciting situation, and tie the PC to the world through a few named bonds/patrons. Meaningful choice comes from multiple dangers competing for attention and from situation (not plot) structure.

### Cited Findings
- Ironsworn: start with "A long term goal (your background vow) and an immediate situation which must be dealt with (your inciting incident)." Background vow is ranked extreme or epic; the inciting incident triggers a new vow. — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- Ironsworn: the inciting incident should be narrow enough to deal with now and can be raised with complications (search snippet). — [Starting Your Campaign (fan site)](https://celestialisle.pages.dev/systems/Ironsworn/Starting-Your-Campaign)
- Ironsworn bonds: up to three background bonds at start; they "give you places to return to, and people to reconnect with." — [Ironsworn SRD](https://tedtschopp.github.io/Ironsworn-SRD/Ironsworn%20SRD.html)
- Ironsworn world truths: 11 categories (e.g. The Old World, Iron, Communities, Leaders, Mysticism, Religion, Horrors), three options each, pick one per category (search snippet). — [Starting Your Campaign (fan site)](https://celestialisle.pages.dev/systems/Ironsworn/Starting-Your-Campaign)
- Sly Flourish: group patron chosen at session zero; characters built around the campaign goal; character connections (e.g. "Sibling of", "Saved by") or one shared group relationship to skip lengthy backstory. — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Multiple adventure fronts: players prioritise among equally potent dooms, and neglected ones advance offscreen. — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Situation-based play makes player choices meaningful and produces results the GM couldn't plan. — [Don't Prep Plots](https://thealexandrian.net/wordpress/4147/roleplaying-games/dont-prep-plots)

### Inferences
- Recommended fields: `incitingIncident` (immediate, scene-sized, playable in session 1), `longTermGoal`, `hooksForPC` (2-3 ways to tie a generic PC in: a patron, a debt, a kin), `bonds` (named NPCs/places), `openingChoices` (at least 2-3 leads pointing at different nodes/fronts, per the inverse Three Clue Rule).
- Solo play: with one PC, a group patron becomes a single personal patron or bond NPC; Shea's single-shared-relationship shortcut suits it.

### Gaps
- Ben Robbins' West Marches and Ray Winninger's Dungeoncraft were not fetched; no findings from them.

## 4. Cliched vs fresh premises

### Takeaway
Freshness comes from specificity (named people, concrete places with sensory aspects, distinct truths) and from twisting a familiar trope, though sourced guidance here is thin.

### Cited Findings
- Specificity tools: six truths that "set your campaign apart"; locations with an evocative title plus three fantastic aspects; NPCs with name, tie and archetype. — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Stakes must be concrete: "Don't write stakes about vague feelings or incremental changes"; a good stake's resolution means things will never be the same. — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Morally grey danger archetype exists in the Fronts list: Misguided Good — do what is "right" at any cost. — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Taking a villain trope and twisting it is suggested as an easy way to make a unique villain (search snippet). — [D&D Beyond: Anatomy of a Villain](https://www.dndbeyond.com/posts/1895-the-anatomy-of-a-villain-crafting-compelling); Gnome Stew discusses using tropes and avoiding their pitfalls (search snippet) — [Gnomecast 133: Tropes](https://gnomestew.com/gnomecast-133-tropes/); a forum caution that subversions can themselves become clichés (search snippet, opinion) — [EN World](https://www.enworld.org/goto/post?id=9084299)

### Inferences
- Practical freshness checks for a seed: every truth names something specific (a person, place or object); the antagonist's goal is something a reasonable person might sympathise with; at least one front is not simply evil (e.g. Misguided Good, Corrupt Government maintaining status quo), creating a dilemma.

### Gaps
- No primary, in-depth source fetched on avoiding clichés or designing moral dilemmas; findings here are mostly snippets/opinion.

## 5. Templates from published/known formats

### Takeaway
Several compact templates exist and can be combined: Shea's pitch/truths/fronts, DW front sheets, Blades clocks, Ironsworn truths+vow+incident, and the 5 Room Dungeon for the opening adventure.

### Cited Findings
- 5 Room Dungeon (Johnn Four): 1 Entrance and Guardian ("a good justification why the location remains intact"); 2 Puzzle or Roleplaying Challenge ("a trial that cannot be solved with steel"); 3 Trick or Setback ("build tension"); 4 Climax ("The Big Show"); 5 Reward, Revelation, Plot Twist. — [Roleplaying Tips: 5 Room Dungeons](https://www.roleplayingtips.com/5-room-dungeons/)
- DW front sheet structure (dangers+impulse, portents, doom, stakes, cast) — [Dungeon World SRD: Fronts](https://www.dungeonworldsrd.com/gamemastering/fronts/)
- Shea's session-zero one-page guide (theme, truths, options, troubling themes, patrons) — [Lazy GM's Resource Document](https://slyflourish.com/lazy_gm_resource_document.html)
- Alexander's campaign binder: campaign-wide node list and revelation list first, then one section per scenario. — [Secret Life of Nodes Part 2](https://thealexandrian.net/wordpress/45268/roleplaying-games/the-secret-life-of-nodes-part-2-node-based-campaigns)

### Inferences
- Synthesised premise schema (each field traced to a source above):
  1. `pitch` — one sentence (Shea)
  2. `truths` — ~6 distinctive, concrete facts (Shea; Ironsworn)
  3. `fronts` — 1-3, each with `impulse`, `goal`, `resources`, `portents` (3-5 ordered), `doom`, `stakes` (1-3 concrete questions), `cast` (DW Fronts; Blades clocks; Angry GM)
  4. `antagonist` — the main front's face: goal, unopposed plan, how they react when thwarted (Angry GM; Alexander)
  5. `incitingIncident` / `strongStart` — something happens now, resolvable in session 1 (Shea; Ironsworn)
  6. `pcHooks` / `bonds` / `patron` — 2-3 personal ties (Shea; Ironsworn)
  7. `locations` — 3-5, name + 3 aspects (Shea)
  8. `secrets` — ~10 location-agnostic revelations, each with 3+ possible clue sources (Shea; Three Clue Rule)
  9. `openingLeads` — 2-3 leads to different nodes so the player chooses (inverse Three Clue Rule)
  10. optional `firstAdventure` — 5-room outline (Johnn Four)

### Gaps
- Kobold Press and one-page-adventure formats, Lazy DM's Workbook specifics, and SWN/WWN tag tables were not verified.
