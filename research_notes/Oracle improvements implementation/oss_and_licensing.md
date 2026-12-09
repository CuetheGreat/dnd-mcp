# Open-source oracle implementations and licensable spark/word-list data

Verification method: npm packages were downloaded (`npm pack`) and their JSON/LICENSE files inspected directly; GitHub LICENSE files read via `gh api`; publisher license pages fetched. Items marked UNVERIFIED were not confirmed from a primary source.

## 1. Ironsworn / Starforged license, attribution, and coverage

### Takeaway
Ironsworn (classic) oracle table text and Starforged Reference Guide oracle text (including Action, Theme, Descriptor, Focus, and both Pay the Price tables) are CC BY 4.0 for commercial and non-commercial use. They can be committed to the repo with an attribution line. Images, icons, trade dress, and claims of being official are excluded. Sundered Isles oracles and Delve non-move text are NOT CC BY (NC-SA only), so avoid them.

### Cited Findings
- Publisher licensing page (ironswornrpg.com/licensing now 301-redirects to tomkinpress.com/pages/licensing). **Ironsworn**: "The SRD is available under CC BY 4.0, and the asset card and oracle table text is under the same license." **Starforged** (commercial): the Reference Guide text (rules summaries, moves, oracles) plus handout and asset card text are CC BY 4.0; full text is CC BY-NC-SA 4.0 for non-commercial works only. **Delve**: commercial use may take moves, oracles and theme/domain card text under CC BY 4.0. **Sundered Isles**: only the moves text is CC BY 4.0; "Other Sundered Isles content is not included in this license." — [Tomkin Press licensing](https://tomkinpress.com/pages/licensing)
- Restrictions on the same page: licenses cover textual content only; no Tomkin Press images, icons, trade dress or design elements; do not state or imply an official product; NC works must be distributed CC BY-NC-SA. A non-binding request to avoid discriminatory content. The page says nothing about AI use. — [Tomkin Press licensing](https://tomkinpress.com/pages/licensing)
- Required commercial credit template, verbatim: "This work is based on <game titles>, created by Shawn Tomkin, and licensed for our use under the Creative Commons Attribution 4.0 International License (https://creativecommons.org/licenses/by/4.0/)." The NC template is the same up to "Creative Commons", then names CC BY-NC-SA 4.0. — [Tomkin Press licensing](https://tomkinpress.com/pages/licensing)
- A concrete in-the-wild attribution block (Iron Vault's LICENSE.md): "This work is based on and includes content from Ironsworn, Ironsworn: Delve, Ironsworn: Starforged, and Sundered Isles, found at <www.ironswornrpg.com>, and created by Shawn Tomkin," followed by per-ruleset CC BY 4.0 statements, with Sundered Isles non-move content called out as CC BY-NC-SA. — [iron-vault LICENSE.md](https://github.com/iron-vault-plugin/iron-vault/blob/main/LICENSE.md)
- The Datasworn JSON embeds the license per object. Top-level `classic.json`: `license: "https://creativecommons.org/licenses/by/4.0"`, `authors: [{"name":"Shawn Tomkin"}]`, `date: 2019-06-05`. Each table carries `_source` with title, page, authors, date, url and license (for example Action = Ironsworn Rulebook p.174, Theme p.175, Pay the Price p.105; Starforged Action p.296, Theme p.297, Descriptor p.298, Focus p.299, Pay the Price p.232). — inspected `@datasworn/ironsworn-classic@0.0.10` and `@datasworn/starforged@0.0.10` from [npm](https://www.npmjs.com/package/@datasworn/starforged)

### Inferences
- Suggested attribution for this repo (e.g. in a NOTICE/README section and as a field in the vendored JSON): "Spark word lists and the consequence table are adapted from Ironsworn and Ironsworn: Starforged, created by Shawn Tomkin, and licensed for our use under the Creative Commons Attribution 4.0 International License (https://creativecommons.org/licenses/by/4.0/)." CC BY 4.0 also requires indicating that changes were made, so if the Pay the Price rows are rewritten for D&D, say "adapted".
- CC BY 4.0 data alongside the repo's code license is fine. Keep the data in its own JSON file with its own license note, as Datasworn does.
- Do not use the words "Ironsworn" or "Starforged" in tool names or descriptions in a way that implies endorsement. A credit line is fine.

### Gaps
- The publisher page text was read through a fetch summarizer. The Ironsworn (classic) non-commercial section was truncated in the fetch, which does not matter for CC BY use.
- I did not check whether the Ironsworn SRD document itself (separate from Datasworn) titles the tables identically.

## 2. Machine-readable data: Datasworn / Dataforged packages

### Takeaway
`@datasworn/ironsworn-classic` (CC-BY-4.0, one 672 KB JSON) and `@datasworn/starforged` (one 1.43 MB JSON; text CC BY 4.0, only the planet `.webp` art is NC) contain the tables we need. They are better used as a one-time extraction source, like `scripts/fetchSrd.ts`, than as a runtime dependency. The extracted lists are 100 words each and about 1.0-1.1 KB each as JSON string arrays (measured: classic Action 1040 B, Theme 1038 B; Starforged Action 1044 B, Theme 1068 B, Descriptor 1144 B, Focus 1114 B).

### Cited Findings
- `rsek/datasworn` README, Licensing section: "Core package content (the typings and JSON schema) and internal tooling use the MIT license. Textual and image content (in other words, the actual content from the rulebooks as described in JSON, Markdown, and other files) is CC-BY-4.0 or CC-BY-NC-4.0." The JSON embeds licensing in the `source` property. The project is now maintained by rsek "in an official capacity". It began from data in XenotropicDev's TheOracle Discord bot. — [rsek/datasworn README](https://github.com/rsek/datasworn)
- npm metadata (checked via `npm view`, latest tag 0.0.10; a `next` tag 0.1.0-0 exists; last modified 2024-07-18):
  - `@datasworn/core` MIT, unpacked 906 KB (types, schema, no game text needed by us).
  - `@datasworn/ironsworn-classic` CC-BY-4.0, unpacked 673 KB, one file `json/classic.json`, depends on `@datasworn/core`.
  - `@datasworn/starforged` "(CC-BY-4.0 OR CC-BY-NC-4.0)", unpacked 2.6 MB, `json/starforged.json` (1.43 MB) plus icons/images. Its LICENSE.md: Data (`*.md`, `*.json`, `*.yaml`) CC BY 4.0 from the Starforged Reference Guide; SVG icons CC BY 4.0 (Nathen Graey / Shawn Tomkin); raster planet images (`*.webp`, by Joshua Meehan) CC BY-NC 4.0. The OR in the SPDX field comes from the images. — [npm @datasworn/starforged](https://www.npmjs.com/package/@datasworn/starforged), LICENSE.md inside the tarball
  - `dataforged` 1.5.3 (legacy predecessor, repo last pushed 2023-12): "SEE LICENSE IN LICENSE.md", unpacked 22 MB. Its LICENSE.md: Starforged data CC BY 4.0, but the `ironsworn` subdirectory "test data preview" is CC BY-NC 4.0. — [rsek/dataforged LICENSE.md](https://github.com/rsek/dataforged/blob/main/LICENSE.md)
- Relevant tables and shapes found by inspecting the JSON (paths are JSON paths in the files):
  - classic `oracles/action_and_theme/contents/action`: 100 rows, 1d100, `oracle_type: table_text`, rows `{min,max,text,_i18n:{text:{part_of_speech:"verb"}}}`. `.../theme`: 100 rows, `part_of_speech: common_noun`.
  - classic `oracles/character/contents/descriptor`: 100 rows (adjective). `oracles/place/contents/descriptor`: 50 rows.
  - classic `oracles/moves/contents/pay_the_price`: 16 rows, weighted ranges 1-2, 3-5, 6-9, 10-16, 17-23, 24-32, 33-41, 42-50, 51-59, 60-68, 69-76, 77-85, 86-90, 91-94, 95-98, 99-100 (bell-shaped weighting; both 2%-wide extremes are meta-results: 1-2 = roll again and make it worse, 99-100 = roll twice more, both occur).
  - starforged `oracles/core/contents/{action,theme,descriptor,focus}`: 100 rows each, 1-per-row, tagged verb / common_noun / adjective / common_noun. Starforged Descriptor and Focus are therefore covered by CC BY 4.0.
  - starforged `oracles/moves/contents/pay_the_price`: 20 rows, ranges 1-2, 3-4, 5-7, 8-10, 11-14, 15-18, 19-22, 23-26, 27-32, 33-38, 39-44, 45-50, 51-56, 57-62, 63-68, 69-74, 75-81, 82-88, 89-95, 96-100 (1-2 is a betrayal by a trusted individual or community; 96-100 is a "roll twice" meta-result).
  - Ask the Oracle in both: `oracles/moves/collections/ask_the_oracle/contents/{almost_certain,likely,fifty_fifty,unlikely,small_chance}`, each 2 rows (`oracle_type: column_text`). Thresholds 90/75/50/25/10. Note the orientation differs: classic puts "No" in the low band (Almost Certain = 1-10 No, 11-100 Yes), Starforged puts "Yes" low (Almost Certain = 1-90 Yes).
  — inspected tarballs from [npm](https://www.npmjs.com/package/@datasworn/ironsworn-classic)

### Inferences
- Lowest-risk route: a small dev script (outside `tsconfig` like `scripts/fetchSrd.ts`) that reads the npm tarball once and writes a trimmed `oracle-sparks.json` with the two word arrays, the `_source` metadata and the license URL. Committing about 200 words plus attribution is clearly within CC BY 4.0. Avoid a runtime dependency on a 0.0.x package.
- The `_i18n.part_of_speech` tags make Action (verb) + Theme (noun) pairing type-safe without hand-tagging.
- Pay the Price row text is Ironsworn-flavoured ("your quest", "your vow"), so a D&D adaptation will mostly use the weighted category structure, with row text rewritten and credited as "adapted from".

### Gaps
- Tarball sizes (measured via `npm pack`): `@datasworn/ironsworn-classic` 77.6 KB, `@datasworn/starforged` 1.2 MB.
- I did not check the `0.1.0-0` `next` tag for path renames. The paths above are for 0.0.10.

## 3. Open-source oracle implementations worth learning from

### Takeaway
The best code to study is Iron Vault (MIT code, TypeScript, Datasworn-driven). foundry-ironsworn's code is CC BY-NC-SA, so do not copy it. Mythic implementations are design references only: Mythic text is CC BY-NC 4.0, so its Meaning/Event Focus tables cannot go into a repo that might be sold. mcp-mythic is the closest analogue (an MCP server) and shows the event-focus-to-list pattern.

### Cited Findings
- **Iron Vault** (`iron-vault-plugin/iron-vault`, Obsidian plugin, TypeScript, pnpm monorepo). LICENSE.md: MIT, "Copyright 2024 Chris Wegrzyn and Kat Marchán", for "all files in this project, except where noted otherwise". Game content is under the Ironsworn licenses listed in the same file. — [iron-vault LICENSE.md](https://github.com/iron-vault-plugin/iron-vault/blob/main/LICENSE.md)
- Iron Vault's `packages/obsidian/src/datastore/parsers/datasworn/oracles.ts` honours Datasworn's per-subroll `duplicates` field. For `"reroll"`, a result equal to one already in this roll's results is skipped (`logger.warn("duplicate roll skipped")`), with an iteration cap that throws "too many iterations". `"make_it_worse"` is recognised but only logged. — [oracles.ts](https://github.com/iron-vault-plugin/iron-vault/blob/main/packages/obsidian/src/datastore/parsers/datasworn/oracles.ts)
- Datasworn encodes anti-duplication in data: in `starforged.json`, `oracle_rolls` entries carry `duplicates` ("reroll" or "keep"), `auto` and `number_of_rolls`. Counts: 163 `reroll`/auto/1 roll, 45 `reroll`/auto/2 rolls, 15 `reroll` manual/1, and a few `keep` cases with 2-3 rolls. Action and Theme sub-rolls are `{oracle:"starforged/oracles/core/action", auto:true, duplicates:"reroll", number_of_rolls:1}`. Datasworn's enum also includes `make_it_worse` (seen in the Iron Vault code). — inspected `@datasworn/starforged@0.0.10`
- **foundry-ironsworn** (`ben/foundry-ironsworn`, updated 2026-11): "The source code for Ironsworn for Foundry is licenseed [sic] under the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International license." GitHub reports NOASSERTION. — [foundry-ironsworn LICENSE.md](https://github.com/ben/foundry-ironsworn/blob/main/LICENSE.md)
- **mcp-mythic** (val.town `dcm31/mcp-mythic`, "Mythic GME MCP - Fate Chart roller and Chaos Factor tracker"). Per-`game_id` state: Chaos Factor (1-9), Characters list, Threads list, scene history. Tools: `check_scene` (d10 vs chaos → Normal/Altered/Interrupted, auto event focus on interrupt), `roll_fate` (auto event focus on doubles), `event_focus`, `get/set/adjust_chaos`, `characters`/`threads` (add/remove/list/roll; "Add same name up to 3x for weighting"), `meaning` (48 tables). Event focus auto-rolls the Characters or Threads list when the focus names one, then a Meaning table (Descriptions for New NPC, else Actions verb+noun). Its focus table: 1-5 Remote, 6-10 Ambiguous, 11-20 New NPC, 21-40 NPC Action, 41-45 NPC Negative, 46-50 NPC Positive, 51-55 Move Toward Thread, 56-65 Move Away From Thread, 66-70 Close Thread, 71-80 PC Negative, 81-85 PC Positive, 86-100 Current Context. No license is stated in the README, and the README shows no anti-repetition. — [mcp-mythic README](https://www.val.town/x/dcm31/mcp-mythic/code/README.md)
- **Mythic licensing**: Word Mill Games' license page: "This work is licensed under a Creative Commons Attribution-NonCommercial 4.0 International License." It covers "the text only, not art or trade dress" of Mythic GME 2e, One-Page Mythic, Mythic Variations I/II, the Crafter books and Mythic Magazine. Non-commercial means "materials that you aren't selling or charging a fee directly for". Credit must name the product, Tana Pigeon and www.wordmillgames.com. Do not claim official status. Do not charge for VTT modules. There are content restrictions (e.g. "extreme graphic violence"). The about page says no commercial license exists yet. — [Word Mill license](https://wordmillgames.com/license.html); [Word Mill about](https://wordmillgames.com/about-us.html)
- `saif-ellafi/foundryvtt-mythic-gme` (46★, JS, custom license): distributed "with permission of author Tana Pigeon… UNDER STRICT CONSENT of non-commercial distribution within Foundry VTT only." — [README](https://github.com/saif-ellafi/foundryvtt-mythic-gme)
- `J3tr0/obsidian-mythic-gme` (Obsidian, Mythic 2e): CC BY-NC 4.0, citing the Word Mill non-commercial license. — [README](https://github.com/J3tr0/obsidian-mythic-gme)
- Other Mythic/solo-oracle repos surfaced by GitHub search, mostly tiny and without licenses: `GirambQuamb/Mythic-GME-Dice-Roller` (MIT, JS, 2★), `NickMcG/myth_ex` (MIT, Elixir, 0★), `idispatch75/mythic-gme-adventures` (Dart, 31★, no license), `DJLegends1011/sigma-mythic-oracle` (AGPL-3.0; Mythic 2e + UNE wired into an LLM prompt), `DC23/rpg-oracle` (TeX, 12★, no license), `DC23/jd-gtsv` (MIT, Foundry). — `gh search repos` "mythic gme" / "mythic oracle" / "solo rpg oracle", run 2026-12-06
- MythmakeRPG, a Mythic-style solo product, avoids Mythic's tables and terms and builds on Ironsworn CC BY 4.0 instead. This is a precedent for this repo's plan. — [MythmakeRPG attribution](https://mythmakerpg-marketing.pages.dev/attribution) (seen as a search snippet only, UNVERIFIED in full)

### Inferences
- Patterns worth copying (ideas are not copyrightable; the code in Iron Vault is also MIT):
  1. Data-declared table rows `{min, max, text}` on d100 with uneven ranges for weighting. This matches Datasworn and lets a Pay-the-Price-style consequence table stay data, not code.
  2. A per-roll `duplicates: "reroll"` rule with an iteration cap, so a spark never pairs a word with itself and a multi-roll never repeats.
  3. mcp-mythic's "focus names a list → pick from the list → attach verb+noun" chain, and list weighting by multiplicity (an entry repeated up to 3x). Here the lists already exist (npcs, quests, secrets, locations), so weighting could come from quest status or NPC disposition instead of duplicates.
- Mythic's focus-table proportions are game mechanics (not copyrightable as such), but the table text and Meaning words are NC-licensed text. Write our own focus categories and use Ironsworn's CC BY words for sparks.

### Gaps
- Anti-repetition is covered in section 5.
- I did not find TheOracle (XenotropicDev) license details.

## 4. Public-domain / CC0 alternatives for spark words

### Takeaway
The Moby Part-of-Speech list is public domain and POS-tagged (233k words). It is too large and unfiltered to use raw, but it could seed a hand-curated in-house list. The simplest clean option is still to write a ~100+100 word list in-house, or use Ironsworn's CC BY lists with attribution.

### Cited Findings
- Moby Part of Speech List by Grady Ward, Project Gutenberg eBook #3203. Public domain in the USA. The author's notice says he placed it in the public domain and "would appreciate credit". Format `word\TAGS` (e.g. `engineer\Nt` = noun first, then transitive verb). 233,356 words. — [Gutenberg #3203](https://www.gutenberg.org/ebooks/3203); [Moby Project, Wikipedia](https://en.wikipedia.org/wiki/Moby_Project)
- Kevin Atkinson's Part Of Speech Database merges Moby with WordNet. The WordNet-derived portion (after `|`) carries WordNet's own copyright. — [POS database README](https://wordlist.aspell.net/pos-readme/)

### Inferences
- Generic dictionary words in a word list are hardly copyrightable on their own; the risk is in copying a curated selection and order wholesale. An in-house list, written with Moby as a tag reference, sidesteps the question with no attribution needed. Ironsworn's lists are evocative and already curated, so they are the higher-quality option, at the cost of one credit line.
- WordNet's license (Princeton, permissive BSD-style) would also allow use. UNVERIFIED here, since I did not fetch it.

### Gaps
- I did not find a curated CC0 "story prompt verbs/nouns" list of the Mythic/Ironsworn kind. None turned up in searches.
- I did not verify the WordNet license text or the EFF wordlist (believed CC BY 3.0, UNVERIFIED).

## 5. Do any implementations record or avoid recently used results?

### Takeaway
Among the sources inspected, de-duplication happens only inside a single compound roll: Datasworn declares a `duplicates` rule per sub-roll and Iron Vault enforces it. No inspected implementation keeps a cross-call history of recent results to avoid repeats, so a "recent sparks/events" memory in this server would be new design, not a copied pattern.

### Cited Findings
- Datasworn declares duplicate handling in data. In `starforged.json`, `oracle_rolls` entries carry `duplicates` ("reroll" or "keep"), `auto` and `number_of_rolls`. Counts: 163 reroll/auto/1 roll, 45 reroll/auto/2 rolls, 15 reroll/manual/1, plus a few `keep` cases with 2-3 rolls. The Action+Theme pair is two sub-rolls, each `{oracle: "starforged/oracles/core/action" or ".../theme", auto: true, duplicates: "reroll", number_of_rolls: 1}`. — inspected `@datasworn/starforged@0.0.10` from [npm](https://www.npmjs.com/package/@datasworn/starforged)
- Iron Vault's `oracles.ts` enforces it. On `"reroll"`, a sub-roll result equal to one already in the current result set is skipped ("duplicate roll skipped"), and the loop throws "too many iterations" past a cap. `"make_it_worse"` is recognised but only logged as a warning, not implemented. — [iron-vault oracles.ts](https://github.com/iron-vault-plugin/iron-vault/blob/main/packages/obsidian/src/datastore/parsers/datasworn/oracles.ts)
- The Ironsworn Pay the Price tables build escalation into their rows: classic 1-2 says to roll again and make it worse (with a further escalation if it comes up again), and 99-100 says to roll twice more with both results applying. Starforged 96-100 is also "roll twice". These are in-table answers to repeats, not history tracking. — inspected `classic.json` / `starforged.json`
- mcp-mythic stores scene history per `game_id`, but its README describes no filter against recently rolled results. — [mcp-mythic README](https://www.val.town/x/dcm31/mcp-mythic/code/README.md)

### Inferences
- A practical design: store the last N spark words/event referents in the campaign record and reroll on collision with an iteration cap, as Iron Vault does within one roll. The classic "roll again and make it worse" row also suggests a mechanical rule: when the same consequence category repeats, escalate instead of rerolling.

### Gaps
- Not read: mcp-mythic's source code (only its README), Forged in Obsidian, and XenotropicDev's TheOracle. Any of them might keep recent-result history.
