# Roadmap

Future improvements, not yet built. Each item below was deliberately deferred to keep its originating feature's first pass tightly scoped — see `CLAUDE.md` for the current architecture.

## Character

- Tracked inventory — items actually persisted on `Character`, fed by `lookup_equipment`/`lookup_magic_item` (currently lookup-only, nothing writes back).
- Only one subclass per base class is in the SRD cache (e.g. Fighter only has Champion, not Battle Master/Eldritch Knight) — `lookup_subclass`/`level_up_character` work fine, but a player's real options are limited to whatever WotC included in the free 2024 SRD.
- Spellcasting — spell slots, known/prepared spells; the SRD's `spells` category isn't used at all yet.
- Real party support — multiple characters can technically be saved, but there's no "roster" concept; encounter/campaign tooling still implicitly assumes one PC in places.

## Encounters

- `start_encounter` accepting a monster name directly (auto-resolving via `lookup_monster`) instead of the AI hand-copying hp/ac/xp.
- Damage resistance/vulnerability derived from a monster's actual cached `damage_resistances`/`immunities` fields, instead of manual booleans on `attack()`.
- Allegiance/teams + auto-detecting "combat is over" — no side concept exists yet.
- Auto-skipping downed/dead combatants' turns in `nextTurn()`.
- Encounter-difficulty/XP-budget suggestions for building a balanced fight.
- More than one active encounter at a time.

## SRD / Lore

- Cache more SRD categories — spells, skills (classes/species/feats/backgrounds/armor/weapons/general equipment are now cached for the 2024 ruleset in `srd2024/`; `conditions` is now cached in `srd/` too; `srd/` is otherwise still only 2014 monsters/equipment/magic-items).
- Wire `lookup_weapon`'s 2024 damage dice into `character_attack` more directly, or otherwise nudge callers toward it over the 2014 `lookup_equipment` cache for an SRD-2024-built character's weapon (right now both exist and nothing steers which one gets used).
- Fuzzy/partial-name matching for lookups (currently exact-name-or-throw).
- A resync/versioning strategy for the cache — now two one-time snapshots from two different providers (`dnd5eapi.co` for `srd/`'s 2014 data, Open5e's v2 API for `srd2024/`'s 2024 data), with no shared refresh story between them.
- A way to grow `lore/` through tools during play (e.g. "save this improvised NPC into the reusable library") rather than only hand-editing JSON.

## Campaign

- Log growth management — `log` accumulates forever; a long campaign's `get_campaign` payload could get large. Worth auto-summarizing or trimming old entries.
- More than one campaign at a time (same "one active" pattern as encounters).
- Removing/archiving a quest, NPC, or location (currently add/update only, no delete).
- Tighter encounter-campaign integration — e.g. `end_encounter` auto-logging a campaign entry, or a major NPC's fate in combat auto-updating their campaign record, instead of the AI manually bridging the two systems.
- A stronger mechanism than tool-description wording to make sure `get_campaign` actually gets called at session start, if the MCP SDK offers anything better than descriptions for that (server-level instructions/resources — not yet investigated).

## Cross-cutting

- Concurrent-write safety — file writes across all the `*Store.ts` modules aren't locked/atomic; two tool calls racing on the same file is a smaller-scale version of the test-concurrency bug already found and fixed, but for real runtime use.
- Delete/reset tools for characters, encounters, campaigns — no way to remove a saved character or wipe a campaign short of touching files by hand.
- Input validation — constructors don't check ability scores are sane, hp isn't negative on the way in, etc.
- Backups/versioning for `data/` — a long campaign's state is valuable; a bad tool call currently has no undo.
