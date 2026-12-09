# Algorithms and testing patterns for the oracle: weighted picks, anti-repetition, chaos, deterministic tests

Context checked in the repo (2026-12-06):
- `src/dice.ts`: `uniformPick(entries)` calls `Math.random` directly (line ~207). `oracleResult(roll, likelihood, pickEvent = () => uniformPick(ORACLE_EVENTS))` is pure in `roll` and takes an injected `pickEvent`. Doubles are `roll < 100 && roll % 11 === 0`, which fires on 9 of 100 rolls (9%). `rollOracle` = `oracleResult(rollDie(100), …)`.
- `src/dice.test.ts` already tests `oracleResult` by passing fixed rolls and a stub `pickEvent`.
- `src/encounterService.test.ts` and `src/loot.test.ts` already stub randomness with node:test's `mock.method(Math, "random", () => 0.99)` plus `mock.restoreAll()`. That pattern is established in this repo.
- `src/toolMeta.ts` marks `oracle` **read-only** (`READ_ONLY` regex list). Any design where the oracle call itself writes state (a shuffle bag or a "recently picked" list saved to the campaign) would make that annotation false. This is the key constraint on anti-repetition below.
- `src/campaign.ts`: `log: LogEntry[]` (`{timestamp, text}`), append-only, trimmed only by the explicit `trim_log`. Optional fields (`stakes`, `secrets`, `motive`) load from older saves unchanged, so a new `chaos?: number` follows the same pattern.

## 1. Weighted pick of a campaign entity (NPC/quest/location/secret)

### Takeaway
Use a linear scan over the running weight total with an injected `rng` (about 8 lines, O(n)). At the list sizes this server holds (tens of entities, one pick per oracle call), the alias method's O(1) per pick buys nothing and costs a numerically delicate setup. Express Mythic's "list an entry up to 3 times" as an integer weight of 1-3, not as duplicated array entries.

### Cited Findings
- Selection methods compared: linear scan O(n) per pick; roulette wheel with binary search on cumulative sums Θ(n) setup, Θ(log n) per pick; Vose's alias method Θ(n) setup, Θ(1) per pick. The naive alias version is "numerically unstable" with floats, so the practical version is needed — [Keith Schwarz, "Darts, Dice, and Coins"](https://www.keithschwarz.com/darts-dice-coins/)
- The page does not say when simple methods suffice. That threshold is my inference (below), not the source's claim — [Keith Schwarz](https://www.keithschwarz.com/darts-dice-coins/)
- Mythic's Threads/Characters lists: an element is added when it becomes active in a scene, and listing it again adds a duplicate entry (max 3), so **recurring elements get weighted** and come up more often. Selection uses d10 for the section and d10 for the slot (25 slots) — [Chicago by Night Scene Mechanics (Mythic-derived)](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics) (via prior notes `research_notes/Oracle storytelling improvements/mythic_and_heavy_oracles.md`)
- An existing Mythic MCP server exposes characters/threads lists where "adding a name up to 3 times weights it more heavily" — [mcp-mythic README](https://www.val.town/embed/x/dcm31/mcp-mythic/README.md) (via prior notes `ai_gm_practices.md`)
- Salience-based selection (Emily Short): the system picks "a bit of content out of a large pool" by applicability. Among equally salient candidates, "we would pick randomly between those." King of Chicago used **numerical** rather than boolean state variables to measure salience — [Emily Short, "Beyond Branching" (2016)](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)
- Short's salience pattern is easy to start: broad defaults first, then add more salient content for specific situations — [Emily Short](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)

### Inferences
- **Recommended code** (validated in a scratch node:test run: stub-rng boundary asserts and a seeded chi-square check both passed):
  ```ts
  export type Rng = () => number // [0, 1), Math.random's contract

  /** Picks one entry with probability proportional to weight(entry). Entries weighing <= 0 never come up. */
  export function weightedPick<T>(entries: T[], weight: (e: T) => number, rng: Rng = Math.random): T {
    const total = entries.reduce((s, e) => s + Math.max(0, weight(e)), 0)
    if (!(total > 0)) throw new Error("weightedPick called with no positively weighted entries.")
    let r = rng() * total
    for (const e of entries) { r -= Math.max(0, weight(e)); if (r < 0) return e }
    return entries.findLast(e => weight(e) > 0)! // float rounding when rng() is ~1
  }
  ```
  It mirrors `uniformPick`'s contract (throw on empty instead of returning undefined) and sits next to it in `dice.ts`. `uniformPick(xs)` could become `weightedPick(xs, () => 1, rng)`, but changing `uniformPick` isn't needed. Give it an `rng` param only if tests need one.
- Weight function, kept small and explainable (all integers, Mythic-style 1-3):
  - base 1;
  - +1 for "important": an NPC with a `motive`, an active quest that has `escalationStages` left, an unrevealed secret;
  - recency: see section 2. Choose one direction deliberately (below).
- **Tension to resolve:** Mythic *raises* the weight of elements that recur (coherence: the story keeps returning to live threads). Anti-repetition *lowers* the weight of whatever was just used. Both are legitimate. A reasonable compromise is to boost importance (persistent facts such as an active quest or NPC motive) and penalize only the very last few oracle referents. That keeps live threads common without the same name surfacing twice in a row.
- Mythic's two-step pick (focus category first, then an entity within that category) is the natural structure: `weightedPick(FOCI, f => f.weight, rng)`, then `weightedPick(candidates[focus.kind], entityWeight, rng)`. If the chosen category is empty, either fall back to "current context" (as the prior report suggests) or give empty categories weight 0 before the focus roll. The second option never wastes an event on an empty list and is one `.filter`.
- The alias method only pays off with many draws from a fixed distribution. Here n < 100 and there is one draw per call, so the O(n) scan costs microseconds.

### Gaps
- No source gives a measured best value for importance or recency multipliers. The 1-3 integers are borrowed from Mythic's cap, not tuned.
- The exact Mythic 2e Event Focus d100 ranges remain unverified (paid book, per the prior report).

## 2. Anti-repetition across calls (events, spark words, entities)

### Takeaway
Because `oracle` is annotated read-only, prefer **stateless recency**: penalize entities whose names appear in the last N `campaign.log` entries (the DM logs oracle outcomes via the suggested `logLine`). For spark words, plain uniform draws from two 100-word lists are enough. A shuffle bag, the strongest guarantee, needs persisted mutable state, so keep it out unless the oracle stops being read-only.

### Cited Findings
- **7-bag (Tetris Guideline "Random Generator"):** shuffle one of each of the 7 pieces into a bag, deal them in order, then reshuffle a new bag when it empties. It bounds droughts: a preprint (not peer-reviewed) measured a max I-piece drought of exactly 12 — [Hard Drop Wiki: Bag](https://harddrop.com/wiki/Bag); [tetris randomizer summary, dinogame.gg](https://dinogame.gg/blog/how-tetris-randomizers-work/); [preprints.org 202601.2206](https://www.preprints.org/manuscript/202601.2206)
- Bag weakness: no memory across bags, so repeats ("floods of 2") and snake sequences can happen at bag **seams** — [Hard Drop Wiki: Bag](https://harddrop.com/wiki/Bag)
- **History randomizer** (TGM series, 1998+): keep a short history of recent pieces and reroll a draw that is in the history, a set number of times. This is the recency-penalty or cooldown-list family — [Hard Drop Wiki: TGM randomizer](https://harddrop.com/wiki/TGM_randomizer); [flowingdata history of Tetris randomizers](https://flowingdata.com/2019/09/23/history-of-tetris-randomizers)
- Early NES Tetris used a weak history check (reroll once on an immediate repeat) that still allowed long droughts — [dotat.at / Tetris randomizer history (search summary)](https://dotat.at/:/9BHW9); [flowingdata](https://flowingdata.com/2019/09/23/history-of-tetris-randomizers)
- Yarn Spinner's storylet saliency strategies: **Best**, **Best Least Recently Viewed**, **Random Best Least Recently Viewed**, **Random**. The recommended default is Random Best Least Recently Viewed, which "balances selection of the highest-saliency content while preventing repetition." All strategies first remove storylets whose conditions fail — [Yarn Spinner: Storylets and Saliency primer](https://docs.yarnspinner.dev/next/yarn-spinner-for-unity/unity-samples/storylets-and-saliency-a-primer)
- Emily Short's waypoint narrative (Glass): once an NPC has used a path, "it's negatively weighted for future pathfinding." That is a down-weight, not a ban. Her salience article does not discuss recency — [Emily Short](https://emshort.blog/2016/04/12/beyond-branching-quality-based-and-salience-based-narrative-structures/)
- **CRGE Surge** ("pity" counter): each flat yes/no answer adds a counter; each counter gives +2 to the next roll (per Gnome Stew); the counter resets after any non-flat result. It is "an increasing counter that pushes answers towards the unexpected." Sources disagree on the exact increment — [Gnome Stew](https://gnomestew.com/running-a-solo-game-gm-less/); [CRGE copy (search snippet, possibly unauthorized upload)](https://pdfcoffee.com/crge-conjectural-roleplaying-gm-emulator-pdf-free.html)
- Mythic-style tooling expects the narrator to keep a record; the prior report recommends the oracle return a ready-to-paste `logLine` instead of auto-logging, to stay read-only — [prior report](../../reports/Oracle%20storytelling%20improvements.md) (repo file)

### Inferences
- **How often repeats happen with plain uniform draws** (birthday arithmetic, computed here): over 10 draws from a 100-word list, P(at least one repeated word) = 1 − ∏(1 − i/100) ≈ **37%**. The chance that an exact verb+noun pair repeats is about 1/10,000 per pair. With today's 6 `ORACLE_EVENTS`, three events already have a **44%** chance of a repeat. The six-string list is the real repetition problem, and larger word lists fix most of it with no state at all.
- **Options ranked by fit:**
  1. **Stateless log-derived recency (recommended for entities).** In the pure function, take `recentText = campaign.log.slice(-N).map(e => e.text.toLowerCase())`. Multiply an entity's weight by, say, 0.25 when `recentText.some(t => t.includes(name.toLowerCase()))`. No new field, the oracle stays read-only, and it naturally covers entities the *story* used recently, not just oracle picks. Limits: substring false positives ("Al" matches "Alley"; mitigate with a minimum name length or a word-boundary regex built from an escaped name); it depends on the DM logging; `trim_log` shortens the window. Use a multiplier, not a ban, so a one-NPC campaign still works. This is the "Least Recently Viewed" idea using data that already exists. N ≈ 5-10 entries is a guess; no source tunes it.
  2. **Exclude-last-K by passing the previous pick back in.** An optional `avoid?: string[]` tool param that the DM fills from the last result. Stateless on the server, but it relies on the model to echo it back. Weaker than option 1.
  3. **Persisted cooldown ring buffer** (`recentOracle?: string[]`, capped at K, on `Campaign`). This is the TGM history approach and the most robust, but every oracle call becomes a write. The `oracle` name would have to leave `READ_ONLY` in `toolMeta.ts`, and handlers would need `campaignStore.save`. Only worth it if option 1 proves too noisy.
  4. **Shuffle bag** (Fisher-Yates a list once, deal until empty, then reshuffle). This gives the strongest no-repeat guarantee, but the bag position is mutable state that must persist across calls, so it has the same cost as option 3. An in-memory module-level bag would reset on every server restart and breaks `dice.ts` purity. Fits events and words only if write-state is accepted.
- **Surge-style pity** is a pacing knob, not dedup (section 3). It needs one persisted integer that changes on *every* oracle call (it rises after each flat answer), so it has the same read-only problem as options 3 and 4. A read-only proxy: count the oracle `logLine`s since the last logged twist. It's fragile, so I'd skip it.

### Gaps
- I found no source that compares shuffle-bag versus recency-penalty in narrative (non-Tetris) generators, or that tunes window sizes. Yarn Spinner's page does not say how view counts are stored.
- The exact CRGE Surge increment is unverified (the PDF is paid/PWYW; the copies found may be unauthorized).

## 3. Chaos/tension value 1-9 gating event frequency

### Takeaway
Store `chaos?: number` (integer, clamped 1-9, default 5) on `Campaign`. Fire an event on doubles only when the doubled digit ≤ chaos. On d100, 11..99 doubles have digit `roll / 11`, so P(event) = chaos/100 exactly. Adjust it only through an explicit `set_chaos` (Mythic's ±1 per scene by control). The oracle just reads it, so it stays read-only.

### Cited Findings
- Mythic Chaos Factor: CF 1-9, starts at 5, adjusted at the end of each scene by whether the PCs were in control (+1 if not, −1 if so). It shifts yes-odds, gates random events (doubles with digit ≤ CF), and drives scene checks — [Chicago by Night Scene Mechanics](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics); [Solo Roleplaying Toolkit](https://tayruh.github.io/solo/solo-roleplaying-toolkit.html) (both via prior notes)
- Players report CF extremes spiraling out of control or stalling, and chaos-shifted odds have a polarity problem (it raises "yes" whether yes is good or bad) — [Lone Wolf RPG blog](https://lonewolfrpgbackup1.blogspot.com/2015/08/i-love-mythic-gme-but-what-irks-me-most.html) (via prior report)
- Scene check (a later option): d10 vs CF; odd ≤ CF alters the scene, even ≤ CF interrupts it (30%/20% at CF5) — [Chicago by Night](https://chicago-by-night.pages.dev/reference/solo-engine/scene-mechanics)
- **L4D AI Director**: tracks a per-survivor intensity/"stress" and cycles through Build Up → (Sustain) Peak → Relax, so large fights get build-up, peak and resolution; it eases off when players struggle and pushes harder when they dominate — [Gamer Rant](https://gamerant.com/left-4-dead-back-4-blood-redfall-anacrusis-design-strengths-replication/); [TechRaptor](https://techraptor.net/content/10-years-of-left-4-dead); [Game Developer, "The Discomfort Zone"](https://www.gamedeveloper.com/design/the-discomfort-zone-the-hidden-potential-of-valve-s-ai-director). Valve's primary deck lists "Adaptive Dramatic Pacing" as a design goal — [Booth, "The AI Systems of Left 4 Dead" (2009)](https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf). Valve's L4D2 scripting docs expose `SustainPeakMinTime`/`SustainPeakMaxTime` (5/10) — [Valve Developer Wiki, Director Scripts (search snippet; page 403'd)](https://developer.valvesoftware.com/wiki/Left_4_Dead_2/Scripting/Director_Scripts)
- **Blades in the Dark clocks**: 4/6/8-segment clocks; danger clocks tick 1-3 segments by consequence severity; when one fills, the danger happens. Variants: racing, linked (unlock the next), tug-of-war (fills or empties; fills → event starts), mission countdowns — [Blades in the Dark: Progress Clocks](https://bladesinthedark.com/progress-clocks)

### Inferences
- **Implementation (smallest):**
  ```ts
  // dice.ts: chaos defaults to 9 so today's every-doubles behavior holds when no campaign/chaos is set
  const digit = roll < 100 && roll % 11 === 0 ? roll / 11 : 0
  const isEvent = digit > 0 && digit <= chaos
  ```
  Clamp at the trust boundary: Zod `z.number().int().min(1).max(9)` on `set_chaos`, plus `Math.min(9, Math.max(1, Math.round(x)))` when reading an old or hand-edited save. Decide the no-campaign default explicitly. Defaulting to 9 keeps today's 9% and avoids surprising existing tests; 5 matches Mythic and is the prior report's choice but halves events. Either is defensible, and the choice should be written down.
- **Adjustment rules, ranked by simplicity:**
  1. Mythic ±1 per scene via `set_chaos` (or a delta param) after the DM judges control. One integer, idempotent setter, read-only oracle. Weakness: a positivity-biased model judges "control."
  2. Automatic, Director-like: raise chaos after quiet stretches and drop it after an event fires (Build Up → Peak → Relax). This makes the oracle stateful (write on every call), with the same read-only cost as section 2 option 3.
  3. Blades-style clocks are better suited to *per-threat* escalation, and this repo already has a clock analogue in `Quest.escalationStages` / `escalationStage`. They don't need a global meter.
- Use chaos only for **event frequency**, never yes-odds (polarity problem, and the DM already passes `likelihood`).
- Clamping matters because both Mythic's extremes and an unbounded counter break pacing. A hard 1-9 range keeps the event chance between 1% and 9%, never 0.

### Gaps
- I could not render Booth's 2009 PDF (no PDF tooling available in this environment), so the Director's exact intensity formula (what raises it, decay rate, peak threshold, relax duration) is unverified. Specific numbers circulating online (e.g. "stress > 0.75", "60% fewer specials") appear only on one low-quality guide and are excluded.
- No source measures what event rate feels best for an LLM narrator.

## 4. Deterministic testing in node:test

### Takeaway
Three layers, cheapest first: (a) **enumerate** pure functions over every input (all 100 d100 rolls), which is exact and needs no RNG at all; (b) inject an `rng: () => number` (or a stub sequence) for branch and boundary tests; (c) use a **seeded PRNG** (mulberry32, inline in the test file, no dependency) for the occasional frequency sanity test, with a fixed seed so it never flakes. The repo's existing `mock.method(Math, "random", …)` remains fine for code that doesn't take an rng.

### Cited Findings
- mulberry32 (Tommy Ettinger, public domain), canonical JS:
  ```js
  function mulberry32(a) { return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296; } }
  ```
  "very fast and passes gjrand"; 32-bit state, period ~4 billion; the author later noted it "appears to skip a third of all 32-bit values," fine for games, while SplitMix32 is suggested for serious use. Seed via a hash (e.g. xmur3) for string seeds — [bryc/code PRNGs.md](https://github.com/bryc/code/blob/master/jshash/PRNGs.md)
- Ready-made packages exist (`@prng/core`, `seedrandom`) — [npm @prng/core](https://www.npmjs.com/package/%40prng%2Fcore); [seedrandom](https://github.com/gre/seedrandom). Not needed: the generator is 6 lines.
- Repo precedent: `mock.method(Math, "random", () => 0.99)` with `mock.restoreAll()` in `afterEach`/setup — `src/encounterService.test.ts` lines 18, 178-257; `src/loot.test.ts` line 112 (repo files). Oracle tests already inject `pickEvent` — `src/dice.test.ts` line 209.

### Inferences
- **Enumeration beats statistics for the chaos gate and answer bands.** `oracleResult` is pure in `roll`, so:
  ```ts
  for (const chaos of [1, 5, 9]) {
    const events = Array.from({ length: 100 }, (_, i) => oracleResult(i + 1, "even", () => "x", chaos)).filter(r => r.randomEvent).length
    assert.equal(events, chaos) // exactly chaos% of rolls fire
  }
  ```
  The same loop can assert the six-band counts per likelihood from the prior report's table (for example, exactly 40 qualified rolls). This is deterministic, exhaustive and fast.
- **Stub sequences for weighted picks:** `const seq = (...xs: number[]) => () => xs.shift()!`. Assert boundaries directly: for weights [1, 0, 3], `rng=0` → first, `0.2499` → first, `0.25` → third, `0.9999999999` → third, and zero total throws. A zero-weight entry must never be picked, even at its exact boundary. (All of these passed in a scratch run.)
- **Seeded frequency test** (one per weighting function, optional): 30,000 draws with `mulberry32(42)`, then compare counts to expected proportions with a chi-square bound at p = 0.001 (df = 2 → 13.8). The scratch run gave counts [4987, 9939, 15074] for weights 1:2:3, χ² = 0.77. A fixed seed makes it reproducible; the generous bound guards against a seed change. Keep N small enough to finish in milliseconds.
- **Where to inject:** add a trailing `rng: Rng = Math.random` param (matching the existing `pickEvent = …` default-param seam) to new functions only (`weightedPick`, the event roller). Don't thread an rng through `rollDie`/`rollD20`; existing tests cover those via `mock.method`.
- Avoid snapshotting seeded outputs for logic tests (for example, "seed 42 picks Sera"). They break whenever iteration order or weights change and don't state the intent. Use stub values for logic and seeded runs only for distribution checks.
- Test-file hygiene per CLAUDE.md: target files explicitly (`node --import tsx --test src/dice.test.ts`). Oracle tests touch no `data/` files, so no concurrency concerns.

### Gaps
- Node's `mock.timers`/`mock.method` docs were not fetched; the claims about them rest on the repo's existing working usage, not on documentation.
