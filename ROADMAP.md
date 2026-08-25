# Roadmap

Future improvements, not yet built. Each item below was deliberately deferred to keep its originating feature's first pass tightly scoped — see `CLAUDE.md` for the current architecture.

## Character

- Tracked inventory — items actually persisted on `Character`, fed by `lookup_equipment`/`lookup_magic_item` (currently lookup-only, nothing writes back).
- Only one subclass per base class is in the SRD cache (e.g. Fighter only has Champion, not Battle Master/Eldritch Knight) — `lookup_subclass`/`level_up_character` work fine, but a player's real options are limited to whatever WotC included in the free 2024 SRD.
- Spellcasting — spell slots, spellcasting ability, save DC, known/prepared spells, and concentration tracking on `Character`. The SRD's `spells` category is now cached and lookup-only (`lookup_spell`), same as `lookup_equipment`/`lookup_magic_item` -- nothing writes a spell list back onto a character yet.
- Real party support — multiple characters can technically be saved, but there's no "roster" concept; encounter/campaign tooling still implicitly assumes one PC in places.
- Blinded/Deafened/Charmed/Frightened's context-dependent condition effects (sight/hearing check classification, charmer identity, line-of-sight) aren't modeled — `addCondition`/`removeCondition` still track them, but `rollAbilityCheck`/`attack` have no way to evaluate the missing context, so those nuances stay manual (see `character.ts`'s `CONDITION_EFFECTS` table).
- `tempHP` is a flat, source-agnostic number — a spell's own duration on its granted temp HP (e.g. "until you finish a long rest") isn't modeled.
- Resource pools (`addResource`/`useResource`) aren't auto-seeded from SRD class data at character creation or level-up — a caller has to add each one (Rage, Ki, etc.) itself.
- Interrupted or partial long/short rests aren't modeled — `shortRest()`/`longRest()` always apply their full effect regardless of whether the rest was actually completed uninterrupted.

## Encounters

- `check_damage_type` can rule a target resistant/immune to a damage type it isn't actually immune to in a specific situation — some SRD entries are conditional (e.g. "bludgeoning, piercing, and slashing from nonmagical weapons"), and matching just does a substring check on the damage type name, with no tracked concept of a weapon's magic/silver status to evaluate the condition itself.
- `suggestEncounterDifficulty`'s XP-budget table is hardcoded DMG content, not derivable from any cached SRD source (checked both editions' open rules) — unlike every other reference table in this codebase, it hasn't been independently verified against a source this session.
- More than one active encounter at a time.
- `Combatant` (in `encounter.ts`) has no `conditions` field, so `character_attack`'s `targetConditions` must be supplied by the caller each time rather than auto-resolved from the active encounter; `Character.tickConditions()` likewise isn't wired into `next_turn`.

## SRD / Lore

- Cache more SRD categories — skills (classes/species/feats/backgrounds/armor/weapons/general equipment/spells are now cached for the 2024 ruleset in `srd2024/`; `conditions` is now cached in `srd/` too; `srd/` is otherwise still only 2014 monsters/equipment/magic-items).
- Wire `lookup_weapon`'s 2024 damage dice into `character_attack` more directly, or otherwise nudge callers toward it over the 2014 `lookup_equipment` cache for an SRD-2024-built character's weapon (right now both exist and nothing steers which one gets used).
- Fuzzy/partial-name matching for lookups (currently exact-name-or-throw).
- A resync/versioning strategy for the cache — now two one-time snapshots from two different providers (`dnd5eapi.co` for `srd/`'s 2014 data, Open5e's v2 API for `srd2024/`'s 2024 data), with no shared refresh story between them.
- A way to grow `lore/` (including `lore/bbegs.json`) and `campaign-seeds.json` through tools during play (e.g. "save this improvised NPC into the reusable library") rather than only hand-editing JSON.
- Exhaustion's redesigned 2024 rule (`character.ts`) is applied from memory, not a fetched/cached source — no `srd2024/` category covers conditions yet. Worth fetching and cross-checking once one does.

## Campaign

- Log growth management — `log` accumulates forever; a long campaign's `get_campaign` payload could get large. Worth auto-summarizing or trimming old entries.
- More than one campaign at a time (same "one active" pattern as encounters).
- Removing/archiving a quest, NPC, or location (currently add/update only, no delete).
- Tighter encounter-campaign integration — e.g. `end_encounter` auto-logging a campaign entry, or a major NPC's fate in combat auto-updating their campaign record, instead of the AI manually bridging the two systems.
- A stronger mechanism than tool-description wording to make sure `get_campaign` actually gets called at session start, if the MCP SDK offers anything better than descriptions for that (server-level instructions/resources — not yet investigated).
- A BBEG's `escalation` stages get baked into the starting quest's `notes` as static text by `loadCampaignSeed`; nothing tracks which stage a live campaign has actually reached or updates it as play advances.
- `start_campaign`'s `bbegOverride` has no compatibility check against a seed's setting/genre — any BBEG from `list_bbegs` can be slotted into any seed, even a tonal mismatch (e.g. a war-calamity BBEG into a folk-horror seed). Deliberate, for flexibility, but nothing flags a stretch pairing.

## Cross-cutting

- Concurrent-write safety — file writes across all the `*Store.ts` modules aren't locked/atomic; two tool calls racing on the same file is a smaller-scale version of the test-concurrency bug already found and fixed, but for real runtime use.
- Delete/reset tools for characters, encounters, campaigns — no way to remove a saved character or wipe a campaign short of touching files by hand.
- Input validation — constructors don't check ability scores are sane, hp isn't negative on the way in, etc.
- Backups/versioning for `data/` — a long campaign's state is valuable; a bad tool call currently has no undo.
