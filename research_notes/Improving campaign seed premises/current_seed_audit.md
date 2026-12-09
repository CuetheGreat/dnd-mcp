# Current state of the campaign seed gallery (repo audit)

All sources are files in the repo at /Users/clay/Projects/dnd_mcp (links are repo-relative). Counts and quotes come from running node over `campaign-seeds.json` and `lore/*.json` at HEAD `aa2a912` plus the working tree (seed and lore files have no uncommitted changes).

## Q1. Seed schema, and how start_campaign turns a seed into a live Campaign; which fields reach the DM

### Takeaway
A seed is just 6 fields (`id`, `teaser`, `currentSummary`, `startingLocations`, `bbeg`, optional `tone`). Almost everything that plays comes from the linked BBEG, not the seed. `teaser` and `tone` are never stored on the campaign. The seed's only prose, `currentSummary`, gets overwritten by the first `update_campaign_summary` call. `get_campaign`'s brief shows locations by name only and the BBEG only as name plus disposition.

### Cited Findings
- `CampaignSeed` interface: `id: string`, `teaser: string`, `currentSummary: string`, `startingLocations: string[]` ("Names of LoreLocation entries the campaign starts in"), `bbeg: string` (name of a LoreBBEG), `tone?: CampaignTone` (optional; "an untagged seed just never triggers start_campaign's bbegOverride mismatch warning"). There is no runtime validation: `readSeeds()` is a plain `readJson<CampaignSeed[]>` cast. — [src/campaignSeed.ts](src/campaignSeed.ts)
- All 40 seeds use exactly these 6 keys. No seed has extra fields such as a level, secrets, NPCs, opening scene, or player hook. — [campaign-seeds.json](campaign-seeds.json)
- `CAMPAIGN_TONES` is a closed 8-value vocabulary: gothic-horror, war-epic, whimsical, mystery, high-fantasy-adventure, grimdark, political-intrigue, cosmic-horror. — [src/campaignTone.ts](src/campaignTone.ts)
- `loadCampaignSeed(id, bbegOverride?)` returns `Omit<CampaignOptions,"name">` holding:
  - `currentSummary`: the seed's text.
  - `npcs`: the BBEG as an NPC (`name`, `description`, `disposition`, `statBlock`), followed by each minion looked up via `findNPC`, de-duplicated by name.
  - `locations`: the seed's `startingLocations`, then the BBEG's `tiedLocations`, via `findLocation`, de-duplicated.
  - `quests`: exactly one active quest. It is named after the BBEG's `hook`. Its notes are `${hook.description}\n\nTrue goal: ${bbeg.trueGoal}\n\nIf unchecked:\n1. ...`, with `escalationStages: bbeg.escalation` and `escalationStage: 1`.

  — [src/campaignSeed.ts](src/campaignSeed.ts)
- The quest-hook's own `notes` field (e.g. "Good hook for a young dragon or wyvern...") is not copied. Only `hook.description` is. — [src/campaignSeed.ts](src/campaignSeed.ts)
- The BBEG NPC gets no `motive`, even though the BBEG has a `trueGoal`. Minions get no motive either. — [src/campaignSeed.ts](src/campaignSeed.ts)
- `startCampaign(name, seedId?, bbegOverride?)`:
  - Refuses a name that already exists.
  - Throws if `bbegOverride` is given without `seedId`.
  - Otherwise does `new Campaign({ name, ...loadCampaignSeed(...) })`, saves, and returns `toneMismatch` (only when an override is given and its tone differs from the seed's).

  — [src/campaignStore.ts:177-201](src/campaignStore.ts)
- `CampaignOptions` has no field for tone, teaser, setting, seed id, BBEG reference, starting level, or opening scene. Its fields are only name, currentSummary, quests, npcs, locations, log, partyMembers, stakes, linesAndVeils, lastSessionRecap, secrets, chaos. — [src/campaign.ts:64-83](src/campaign.ts)
- The `start_campaign` tool returns the full `campaign.toJSON()` (plus `toneMismatch`). The DM sees the full composed NPC and location descriptions once, at creation. — [src/index.ts:2134-2157](src/index.ts)
- `campaignBrief` (the default `get_campaign` view at every session start) returns:
  - `currentSummary`
  - `activeQuests` as `{name, notes, escalation: "n/N: stage text"}`, so the true goal and escalation list do reach the DM each session through quest notes
  - `npcs` as `{name, disposition, motive?, lastSeen?}`, with no description and no statBlock
  - `locations` as names only
  - `unrevealedSecrets`

  — [src/campaign.ts:325-347](src/campaign.ts)
- `update_campaign_summary` "Overwrite[s] the campaign's current 'where we are' summary". After the first call, the seed's premise text exists nowhere in campaign state. — [src/index.ts:2330-2338](src/index.ts)
- `lore_list` (kind `campaign_seed`) shows `name: id` and `summary: firstSentence(teaser)`. `lore_find` returns the raw seed (id, teaser, currentSummary, startingLocations, bbeg name, tone), not the composed content. `lore_random_seed` returns a raw random seed via `uniformPick`. — [src/catalog.ts:99-127](src/catalog.ts); [src/index.ts:2089-2128](src/index.ts)

### Inferences
- What the DM sees at play time, by field:
  - Surfaced every session: `currentSummary` until it is overwritten, plus the BBEG's hook description, trueGoal and escalation (through quest notes).
  - Surfaced once (in the start_campaign response), then reduced to names: BBEG and minion descriptions and statBlocks, and location descriptions.
  - Never persisted: `teaser`, `tone`, the seed id, the BBEG link, and the hook's `notes`.
- Tone is never available to the DM at play time. It exists only to drive the override warning. A persona instruction like "match the campaign's tone" has nothing to read.
- The BBEG's secret true goal is stored as ordinary quest notes, not as a `secret`. So it is not covered by the secret-handling discipline (the oracle never puts secret text into a logLine). It also does not count toward `unrevealedSecrets`.

### Gaps
- I did not run a live `start_campaign` to capture an exact response payload. The composition is read from code and covered by tests.

## Q2. Links to lore/bbegs.json and other lore; what a seed pre-populates; structural gaps

### Takeaway
Each seed is a 1:1 wrapper around one of 40 BBEGs. All 40 BBEGs are used exactly once, and all have exactly 4 escalation stages. A seeded campaign starts with 1 quest, 1 to 5 NPCs, 1 to 3 locations, **0 secrets, 0 log entries, and no opening scene, starting level, or player-character hook**. 13/40 seeds start at the same generic tavern. 28/40 BBEGs use a recycled generic quest hook, and some of those contradict their seed's premise.

### Cited Findings
- **BBEG schema.** `LoreBBEG` has these keys: `name`, `description`, `disposition`, `statBlock`, `trueGoal`, `hook` (name of a quest hook), `minions` (NPC names), `tiedLocations`, `escalation`, `archetype` ("villain" or "calamity"), and `tone`. — [src/lore.ts:34-60](src/lore.ts); [lore/bbegs.json](lore/bbegs.json)
- **Lore library schemas are thin.** Quest hooks, NPCs and locations carry only a few fields each:
  - Quest hooks (117): `{name, description, notes}`.
  - NPCs (122): `{name, description, disposition, statBlock}`, with no motive.
  - Locations (124): `{name, description, notes}`.

  — [lore/quests.json](lore/quests.json), [lore/npcs.json](lore/npcs.json), [lore/locations.json](lore/locations.json)
- **BBEGs.**
  - 40 BBEGs; every one is the default for exactly one seed, and none are unused.
  - 34 have archetype villain, 6 calamity (The Withering, The Deep That Waits, The Rot That Walks, The Rootbound One, The Sleepless Warden, The Undercity's Warden).
  - Every BBEG has exactly 4 escalation stages.
  - All 40 seed tones match their default BBEG's tone.

  — [lore/bbegs.json](lore/bbegs.json); [campaign-seeds.json](campaign-seeds.json)
- **Minions and tied locations.**
  - 19/40 BBEGs have zero minions, so those seeded campaigns start with the BBEG as the only NPC.
  - 17/40 BBEGs have zero tiedLocations, including all four political-intrigue nobles (Duchess Marrow, Chancellor Voss, Baroness Thorne, Regent Ashe), Magistrate Vance, Xaphrenne, General Duvalier, Blackmoor Reyes, The Undercity's Warden, Cragspittle, Nadia, Wisp, Kuroga and Skarde Frostreaver.
  - Minions shared across BBEGs: Silas Crook ×3; "Two-Coin" Nadia ×2 (she is also a BBEG herself); Rurik the Knife, Dagger Yune, Grix Sootfingers and Steward Corwin Hale ×2 each.

  — [lore/bbegs.json](lore/bbegs.json)
- **Starting locations.**
  - Every seed has exactly one starting location.
  - "The Rusty Anchor" is the start for 13/40 seeds: blackthorns-secret, the-generous-lord, the-unseen-hand, the-duchess-ledger, the-waking-god, houses-at-war, revolution-in-the-streets, the-haunted-manor, murder-in-the-marketplace, the-enchanted-forest, parallel-worlds, the-great-heist and festival-of-fools.
  - The Rusty Anchor's record: "A warm, lively tavern at the center of town, run by Mira Ashworth. The unofficial hub for local gossip." Its notes say "Good place to pick up rumors or a first quest hook."
  - The town itself is unnamed, and Mira Ashworth is not added as an NPC.

  — [campaign-seeds.json](campaign-seeds.json); [lore/locations.json](lore/locations.json)
- **Generic hooks.**
  - 40 distinct quest hooks are used (one per BBEG, no duplicates).
  - Only 12/40 hooks name their BBEG in their description or notes. The other 28 are generic library hooks with notes like "Good classic treasure-hunt starter hook" (The Map in the Wall → Sleepless Warden) or "Good hook for a young dragon or wyvern establishing territory nearby" (Wyrmsign → Ashcaller, an adult green dragon).

  — [lore/quests.json](lore/quests.json); [lore/bbegs.json](lore/bbegs.json)
- **Hook/premise contradictions.** In these seeds, the single seeded quest is about something other than the premise:
  - `the-goblin-carnival`: premise is a rigged goblin carnival stealing purses. Its quest "Wishing Well Gone Wrong" is "A well long used by locals for wishes has started granting them -- disastrously literally."
  - `the-frostreavers-saga`: premise is a frost giant uniting raiding clans. Quest "Bounty on the Wind" is "A monster hunters' guild has posted a large reward for a creature that no one who's actually seen it has lived to describe."
  - `the-ronins-quest`: premise is a monastery gone silent on its signal-fire schedule. Quest "Word of Honor" is "Mediating a bitter dispute where both sides insist... that the other broke a sacred oath first."
  - `the-fractured-hourglass`: the teaser says "The same week keeps happening". The summary is about wine causing dreams of "a night that hasn't happened yet". The quest is "A dinner party from a week ago apparently never actually stopped". That is three different hooks.
  - `the-widening-tear`: the summary is about increasing magical mishaps. The quest is a frozen wedding party.
  - `the-scholars-secret`: the summary is about disturbed graves and an evasive historian. The quest is "A prisoner is being held for a ritual planned to take place at the next full moon."

  — [campaign-seeds.json](campaign-seeds.json); [lore/quests.json](lore/quests.json); [lore/bbegs.json](lore/bbegs.json)
- **Teaser/summary contradiction.** `escape-from-the-abyss` teaser: "The party fell through a tear between planes". Its summary: "The party arrives at a town built around a permanent, unstable tear". — [campaign-seeds.json](campaign-seeds.json)
- **Nothing seeds secrets.** `secrets` is an existing `CampaignOptions` field, but `loadCampaignSeed` never sets it. A freshly seeded campaign has `unrevealedSecrets: []`. — [src/campaignSeed.ts](src/campaignSeed.ts); [src/campaign.ts:64-83](src/campaign.ts)
- **The oracle depends on motives and secrets.** It treats an NPC referent as "important" only if it has a `motive`, and it has a `secret_foreshadowed` focus fed from secrets. — [src/oracle.ts:79-106](src/oracle.ts)
- **Prior research recommended seeding secrets.** It suggested storing "about 10 'secrets and clues' per campaign or arc in campaign state", seeding each session with a strong start, and making "the campaign seed (BBEG, conflict) feed a situation, not a plot." — [research_notes/DnD MCP user experience improvements/ai_dm_player_experience.md:121](research_notes/DnD%20MCP%20user%20experience%20improvements/ai_dm_player_experience.md)

### Inferences
- A seeded campaign gives the oracle little to work with:
  - The secret focus is empty.
  - Seeded NPCs have no motive, so the oracle's "important NPC" weighting never applies.
  - With 19 zero-minion BBEGs, the NPC focus often has only the villain to pick.
- Six of the 40 seeded quests describe a different situation from the seed premise. Those need fixing for the composition to read as one coherent premise. The other 22 generic hooks are only loosely tied to their BBEG.
- 17 BBEGs have no lair or tied location. Combined with the shared tavern, many campaigns start with exactly one location and no place for the antagonist.

### Gaps
- I did not check whether the 84 unused quest hooks or the unused locations and NPCs would fit seeds better. Only the linked ones were examined.

## Q3. Survey of all 40 seeds: distribution, duplicates, thin or weak seeds, player entry point

### Takeaway
The 40 seeds are formulaic. 39/40 summaries begin "The party arrives", they are short (140–258 chars, mean 207), and none says why the player character in particular is involved. The gallery has no level guidance. Its default BBEG stat blocks range from CR 1/8 (noble) to CR 23 (kraken). There are clear thematic clusters, and several teasers reveal the twist they are meant to hide.

### Cited Findings
- **Count and tone distribution (40 seeds).**

  | Tone | Seeds |
  |---|---|
  | mystery | 9 |
  | high-fantasy-adventure | 8 |
  | gothic-horror | 6 |
  | cosmic-horror | 4 |
  | political-intrigue | 4 |
  | whimsical | 4 |
  | war-epic | 3 |
  | grimdark | 2 |

  — [campaign-seeds.json](campaign-seeds.json)
- **Origin.** The first 10 seeds came from the original plan. The other 30 "adapt all 30 premises from a campaign-ideas roundup into the gallery format, reskinned to fit the SRD's fantasy toolkit (sci-fi becomes astral/elemental-plane ..., time travel becomes chronomancy/wraith flavor)". They reuse "previously-unused locations already sitting in lore/locations.json rather than adding new ones". This explains generic premise names like `zombie-apocalypse`, `parallel-worlds`, `void-pirates`, `the-temporal-war` and `escape-from-the-abyss`. — git commit `76dc67f` message
- **Length.** Summaries run 140–258 chars (mean 207). Teasers run 54–120 chars (mean 92). The shortest summary is `the-widening-tear` (140): "The party arrives in a town near a toppled wizard's tower, where small, unexplained magical mishaps have been quietly increasing for months." — [campaign-seeds.json](campaign-seeds.json)
- **Template.**
  - 39/40 summaries start "The party arrives". The exception, `blackthorns-secret`, starts "The party has just arrived in a quiet town built around trade and travel."
  - 13 use the "just as / right as / just after / just in time" construction.
  - The framing is plural ("the party") although the product targets a solo player.
  - No seed names a reason for the PC to be there: no patron, debt, kin, oath, bounty or prior connection.

  — [campaign-seeds.json](campaign-seeds.json)
- **No level or scale data.** No seed or BBEG records a starting level or tier. The default BBEG stat blocks span:

  | Challenge rating | BBEGs (stat block) |
  |---|---|
  | 1/8 | Duchess Marrow, Chancellor Voss, Baroness Thorne, Regent Ashe, Magistrate Vance (all `noble`) |
  | 1/4 | Cragspittle (`goblin`), Wisp (`sprite`) |
  | 1/2 | Grash Ironjaw (`hobgoblin`), Fenwick (`satyr`) |
  | 1 | "Two-Coin" Nadia (`spy`) |
  | 2 | The Rot That Walks (`ogre-zombie`), The Withering (`ochre-jelly`), two `bandit-captain` BBEGs |
  | 13 | Lord Varnas Kell (`vampire-vampire`), Ashkar Vell (`rakshasa`) |
  | 15 | Ashcaller (`adult-green-dragon`), Prelate Vane and Pharaoh Sethrenkhar (both `mummy-lord`) |
  | 16 | Xaphrenne (`marilith`), The Undercity's Warden (`iron-golem`) |
  | 23 | The Deep That Waits (`kraken`) |

  Some stat blocks undersell the threat. Grash Ironjaw is described as a warlord uniting warbands but uses a plain CR 1/2 hobgoblin.

  — [lore/bbegs.json](lore/bbegs.json); `challenge_rating` in [srd/monsters/](srd/monsters/)
- **Statted scale clashes.** The 2026-08-24 plan's KTD5 handles growth through prose ("Thalos Grimm's ... transition to `lich` belongs in ordered escalation prose because the existing NPC contract has one optional `statBlock` field"). No equivalent note exists for the level-1-hostile cases, such as a kraken or adult dragon BBEG on a fresh character. — `git show HEAD:docs/plans/2026-08-24-0340-feat-bbeg-campaign-gallery-plan.md`
- **Near-duplicate clusters.**
  - **Hidden crime boss in town:** the-unseen-hand (The Whisper) and the-generous-lord (Ashkar Vell). Both use the Rusty Anchor, and both have Silas Crook as a minion.
  - **Corrupt noble at court, all at the Rusty Anchor with a CR 1/8 noble BBEG:** the-duchess-ledger, the-missing-monarch (Concord Spire), houses-at-war, revolution-in-the-streets and murder-in-the-marketplace. The Duchess has Magistrate Vance as a minion, and Vance is himself the BBEG of murder-in-the-marketplace.
  - **Warlord unites the clans:** the-gathering-warbands (hobgoblin) and the-frostreavers-saga (frost giant).
  - **Buried undead god-king or priest, both mummy-lords:** the-waking-god and the-pharaohs-tomb. Separately, the-lost-city-of-gold and the-pharaohs-tomb are both desert ruin expeditions.
  - **Shared-dream and time-skew mysteries:** the-vanishing-village ("the survivors nearby all report the exact same nightmare"), the-fractured-hourglass (shared dreams of a future night) and the-temporal-war. Both the-fractured-hourglass and the-star-touched-swarm tie to the same location, Starfall Hollow.
  - **Fey child/traveler abduction or prank:** the-enchanted-forest and festival-of-fools.

  — [campaign-seeds.json](campaign-seeds.json); [lore/bbegs.json](lore/bbegs.json)
- **Teasers that reveal the villain or the twist.** `lore_list` shows the teaser as the seed's summary, so a DM picking with the player would read these aloud:
  - murder-in-the-marketplace: "...and the magistrate investigating is the one who ordered it."
  - the-generous-lord: "The town's most beloved benefactor is quietly feeding on its trust."
  - the-missing-monarch: "...the woman running the kingdom in his absence is in no hurry to find him."
  - parallel-worlds: "...neither of them may be the original."
  - the-waking-god: "A defrocked priest is trying to finish a resurrection ritual..."

  — [campaign-seeds.json](campaign-seeds.json); [src/catalog.ts:113-123](src/catalog.ts)
- **Representative strong seeds.** These give a concrete inciting situation, a dilemma, and an NPC with a stance:
  - `the-dragons-bargain`: "...just as a message arrives, written in surprisingly good handwriting, proposing a trade the town council is afraid to refuse and afraid to accept." Its BBEG trueGoal is to split the council against itself.
  - `the-skyship-voyage`: "...the only sky-captain who claims she can fix it wants the city's trust, not its coin, as payment."
  - `the-missing-monarch`: an emergency council session in which the chancellor "has just proposed making the arrangement 'temporarily' permanent."
  - `the-temporal-war`: soldiers crossing the missing span of a broken bridge "toward a siege the town's own histories say never happened."

  — [campaign-seeds.json](campaign-seeds.json); [lore/bbegs.json](lore/bbegs.json)
- **Representative weak seeds.** These give only a vague rumor, a generic town and no hook:
  - `blackthorns-secret`: "a quiet town built around trade and travel. Rumors are stirring about strange happenings at the edge of town and a noble who keeps too many secrets."
  - `the-widening-tear`: "small, unexplained magical mishaps have been quietly increasing for months."
  - `houses-at-war`: "a town caught between two rival noble houses, where minor sabotage and public insults have started giving way to something with real blood in it." The houses are unnamed and the BBEG has no tied location.
  - `the-ronins-quest`: the summary is about a silent monastery, but the hook is an unrelated oath dispute (see Q2).

  — [campaign-seeds.json](campaign-seeds.json)
- **Whimsical seeds.** These lean on a CR 1/4–1 BBEG, three of the four have no tied location, and two start at the Rusty Anchor:
  - the-great-heist: Nadia (CR 1, `spy`), Rusty Anchor
  - festival-of-fools: Wisp (CR 1/4, `sprite`), Rusty Anchor
  - the-goblin-carnival: Cragspittle (CR 1/4, `goblin`), Thornwick
  - the-enchanted-forest: Fenwick (CR 1/2, `satyr`), Rusty Anchor, the only one with a tied location (Thistledown Grove)

  — [lore/bbegs.json](lore/bbegs.json); [campaign-seeds.json](campaign-seeds.json)

### Inferences
- The gallery's variety sits mostly in genre labels and BBEG trueGoal/escalation prose. Seed-level text is a two-sentence arrival scene with no player-facing reason to care, no opening scene or choice, and no locale beyond a shared tavern for a third of the seeds.
- Genre coverage is skewed. There is little pure dungeon or exploration (lost-city-of-gold, pharaohs-tomb, silence-from-karth-molun, clockwork-heist), only 2 grimdark seeds, and no wilderness-survival or travel-journey premise. Mystery plus intrigue make up 13/40, or 18/40 counting murder and heist variants.
- Without level guidance, a DM picking `silence-from-karth-molun` (kraken) or `the-dragons-bargain` (adult dragon) for a level-1 solo PC must improvise the pacing. The calamity framing and the 4 escalation stages partly cover this, but the data never says "keep off-screen until tier 3".

### Gaps
- No play data exists for seeds. `data/campaigns/` was empty at the time of the audit. The only played-campaign evidence is a reference to "The Frostreaver's Saga" in a findings doc about test data loss, which says nothing about seed quality. — `git show HEAD:docs/campaign-session-findings.md`
- Genre labels beyond `tone` (dungeon, travel, heist) are my own reading of the text. The data has no genre field.

## Q4. Prior design intent and known issues in docs/, reports/, research_notes/ and git history

### Takeaway
The gallery was designed as metadata-only seeds composed from lore at load time, so the `Campaign` model would not change. Tone tags were added later only to warn on mismatched overrides. No doc has evaluated seed premise quality. The known issues are stale documentation (CLAUDE.md is corrected; AGENTS.md and ROADMAP still have stale seed text) and a roadmap wish to grow seeds during play.

### Cited Findings
- **Seed and lore git history:**
  - `13c750f` added the lore library.
  - `0bb8a27` "replace singular seed with a 10-seed/10-BBEG gallery".
  - `76dc67f` expanded the gallery to 40.
  - `c9ddf20` added tone tags and the bbegOverride mismatch warning.
  - `2e21df7` (oracle) touched lore by adding `oracle-words.json`.

  — `git log --oneline -- campaign-seeds.json lore/`
- **The 2026-08-24 gallery plan:**
  - Objective: "begin varied campaigns from authored premises, with the option to pair any gallery BBEG with a selected premise."
  - KTD2: "Use a metadata-only seed file and compose on load. Each seed stores `id`, `teaser`, `currentSummary`, `startingLocations`, and `bbeg`."
  - KTD4: "Emit one active quest with labeled narrative context... hook's description and notes with the BBEG's true goal and escalation stages." The shipped code copies only the hook's `description`, not its `notes`.
  - Out of scope: "changing `Campaign` types, saving gallery items during play, BBEG/seed compatibility tags, a seed-preview tool".
  - Its original 10 seed IDs differ from today's (e.g. `blackthorn-secret` became `blackthorns-secret`, `debt-of-iron` became `the-generous-lord`).

  — `git show HEAD:docs/plans/2026-08-24-0340-feat-bbeg-campaign-gallery-plan.md`
- **The 2026-08-28 plan:**
  - R10–R12 add an optional tone from a "small, shared, closed vocabulary". The warning appears only with bbegOverride and "never blocks".
  - "No tone-mismatch check for a seed's own default BBEG pairing ... presumed already tonally coherent by whoever authored the seed."

  — `git show HEAD:docs/plans/2026-08-28-001-feat-multi-campaign-encounter-log-bbeg-tone-plan.md`
- **ROADMAP (two items):**
  - Wish: "A way to grow `lore/` (including `lore/bbegs.json`) and `campaign-seeds.json` through tools during play ... rather than only hand-editing JSON."
  - A stale item: "`start_campaign`'s `bbegOverride` has no compatibility check against a seed's setting/genre". It is out of date because c9ddf20 added the tone warning.

  — [ROADMAP.md:30,37](ROADMAP.md)
- **Stale AGENTS.md.** It still describes "`campaign-seed.json` ... the campaign's premise ... `start_campaign` seeds a fresh `Campaign` from it by default (`useSeed: false` to start blank)". CLAUDE.md has been updated to the gallery description. — [AGENTS.md:37](AGENTS.md); [CLAUDE.md](CLAUDE.md)
- **Earlier UX audit.** It flagged the stale CLAUDE.md seed description and suggested `start_campaign` seed choice as an elicitation-form candidate. — [research_notes/DnD MCP user experience improvements/repo_ux_audit.md:20,179](research_notes/DnD%20MCP%20user%20experience%20improvements/repo_ux_audit.md)
- **Persona and skill.** Neither mentions seeds beyond "If no campaign exists yet, offer to `start_campaign`" (skills/dm/SKILL.md:10). README line 62 mentions "optionally from the premise gallery in `campaign-seeds.json`". dm-persona.md has no guidance on picking or pitching a seed, or on turning a seed into an opening scene. — [skills/dm/SKILL.md](skills/dm/SKILL.md); [README.md:62](README.md); [dm-persona.md](dm-persona.md)
- **Session findings.** docs/campaign-session-findings.md (deleted in the working tree, present at HEAD) has no seed-specific findings. The quest-notes entry led to `update_quest` accepting `notes`. — `git show HEAD:docs/campaign-session-findings.md`

### Inferences
- The "don't change the Campaign model" decision is why tone, teaser and seed identity are dropped at start. Any improvement that wants tone, secrets, an opening scene or a PC hook to persist must either reuse existing fields (`secrets`, NPC `motive`, `log`, quest notes) or add new ones.

### Gaps
- reports/*.md contain no seed-quality analysis. They mention `campaign-seeds.json` only as a packaging and data-file precedent.

## Q5. Test coverage of seeds

### Takeaway
Tests pin structure (reference integrity, tone tags, composition, override) but not content quality. Nothing checks hook/premise coherence, summary length, duplicates, teaser spoilers, or stat-block scale.

### Cited Findings
- `src/campaignSeed.test.ts` covers:
  - `dedupeByName` (3 cases).
  - `listCampaignSeeds` returns the gallery as id and teaser.
  - `loadCampaignSeed` composes from the default BBEG, applies bbegOverride, pulls in minions and tied locations, and throws on an unknown id.
  - Tone: a matching override gives no note, a differing one gives a note, the default pairing never warns, and every BBEG and every seed has a tone from `CAMPAIGN_TONES`.
  - "every seed's and BBEG's lore references resolve by exact name". Its comment explains why: "find* falls back to fuzzy matching, so a typo'd reference would silently load the wrong entry".

  — [src/campaignSeed.test.ts:16-160](src/campaignSeed.test.ts)
- Other test files that touch seeds or lore: `campaignToolHandlers.test.ts`, `catalog.test.ts` and `lore.test.ts`, found by grep for "seed" or "bbeg". I did not inspect them line by line. — [src/](src/)

### Inferences
- Content checks could be added cheaply in the existing "lore references" style, for example:
  - hook notes mention the BBEG
  - each seed has a non-tavern location or a tied lair
  - summary length and opening-variety limits
  - a CR ceiling relative to a declared starting tier
  - at least N secrets per seed

### Gaps
- I did not run the test suite.
