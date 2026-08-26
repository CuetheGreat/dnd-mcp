# Roadmap

Future improvements, not yet built. Each item below was deliberately deferred to keep its originating feature's first pass tightly scoped — see `CLAUDE.md` for the current architecture.

## Character

- Inventory v1 boundaries — `Character.inventory` (`character_add_item`/`character_equip_item`/`character_unequip_item`/`character_remove_item`) now tracks equipped items with flat AC/attack/damage/saving-throw bonuses that flow into `effectiveAC()`/`attack()`/`rollAbilityCheck()`. Deliberately left for later: starting gear from `create_character_from_srd` is unslotted (never conflicts with a later capped item, and a base-armor swap still doesn't update `ac`'s baked-in base -- only bonus items layered via `inventory` do); the `accessory` slot and unset-slot items are uncapped (no 5e attunement-limit modeling); `equipItem`/`unequipItem`/`removeItem` operate on the first name match if duplicate-named items exist; item bonuses are caller-supplied, not parsed from `lookup_magic_item`/`lookup_equipment` text.
- Only one subclass per base class is in the SRD cache (e.g. Fighter only has Champion, not Battle Master/Eldritch Knight) — `lookup_subclass`/`level_up_character` work fine, but a player's real options are limited to whatever WotC included in the free 2024 SRD.
- Spellcasting — spell slots, spellcasting ability, save DC, known/prepared spells, and concentration tracking on `Character`. The SRD's `spells` category is now cached and lookup-only (`lookup_spell`), same as `lookup_equipment`/`lookup_magic_item` -- nothing writes a spell list back onto a character yet.
- Real party support — multiple characters can technically be saved, but there's no "roster" concept; encounter/campaign tooling still implicitly assumes one PC in places.
- Blinded/Deafened's sight/hearing ability-check auto-fail is now mechanized (`rollAbilityCheck`'s `requiresSight`/`requiresHearing` options). Charmed's charmer-identity restriction and Frightened's line-of-sight-gated disadvantage remain tracked-only — `Character` has no relationship/scene-state model to evaluate either (see `character.ts`'s `CONDITION_EFFECTS` table).
- `tempHP` now carries an optional caller-supplied source label and expiry (`addTempHP`'s `source`/`expiresIn`, enforced by `tickConditions()`/`shortRest()`/`longRest()`) — still not auto-derived from a spell/feature's own text (e.g. auto-detecting "until you finish a long rest" from `lookup_spell` prose); the caller supplies the expiry explicitly, same as item/trait bonuses.
- Resource pools are now auto-seeded from SRD class data at character creation and level-up (`characterBuilder.ts`'s `seedClassResource`) for the six classes with a genuine spendable resource (Barbarian, Cleric, Fighter, Monk, Paladin, Sorcerer) — a caller still has to add any other resource (Ki, Superiority Dice, etc.) itself once a class table exposes one. Two known simplifications: Rage/Second Wind/Channel Divinity's real "regain one use on a Short Rest, all on a Long Rest" text collapses to a full restore on either rest (more generous than the rule); Sorcerer's `"longRest"`-only mapping doesn't model the level-5 Sorcerous Restoration feature (partial Short Rest recovery), making it *less* generous from level 5 on. Spell-slot-shaped resources (Bard/Cleric/Druid/Paladin/Sorcerer/Warlock/Wizard spell slots) aren't covered — reserved for the spellcasting item below.
- Interrupted or partial long/short rests aren't modeled — `shortRest()`/`longRest()` always apply their full effect regardless of whether the rest was actually completed uninterrupted.
- `Character.traits` (species/class/feat/background bonuses) are caller-supplied like item bonuses, not parsed from SRD trait/feat text -- same reasoning as items, since that text is 100% free-form prose. `classFeatureProgressionsAtLevel` (creation/level-up, `characterBuilder.ts`) surfaces class-table numbers (Rage Damage, Sneak Attack dice, Weapon Mastery count, ...) as information only -- it is not auto-applied to any roll, and conditional/resource-gated bonuses (Rage while raging, Sneak Attack once/turn, per-rest Giant Ancestry uses) remain something the caller applies manually per attack/check, or approximates as an always-on `Trait` if they choose to simplify.
- `Character.gold` is a flat gp float, not cp/sp/ep/pp denominations — consistent with this codebase not modeling weight/encumbrance either, but worth noting if that ever becomes a requirement. Vendor stock (`NPC.shop`, `buy_item`) is infinite/always-available and never decrements, and `sell_item` takes a caller-supplied price rather than deriving one from any shop listing — a future pass could add finite stock or price-lookup-based selling.

## Encounters

- `check_damage_type` can rule a target resistant/immune to a damage type it isn't actually immune to in a specific situation — some SRD entries are conditional (e.g. "bludgeoning, piercing, and slashing from nonmagical weapons"), and matching just does a substring check on the damage type name, with no tracked concept of a weapon's magic/silver status to evaluate the condition itself.
- `suggestEncounterDifficulty`'s XP-budget table is hardcoded DMG content, not derivable from any cached SRD source (checked both editions' open rules) — unlike every other reference table in this codebase, it hasn't been independently verified against a source this session. `loot.ts`'s level→eligible-rarity table (`generateMagicItemLoot`) is the same kind of hardcoded DMG-derived heuristic.
- More than one active encounter at a time.
- `Combatant` (in `encounter.ts`) has no `conditions` field, so `character_attack`'s `targetConditions` must be supplied by the caller each time rather than auto-resolved from the active encounter; `Character.tickConditions()` likewise isn't wired into `next_turn`.

## SRD / Lore

- Cache more SRD categories — classes/species/feats/backgrounds/armor/weapons/general equipment/spells/magic-items are now cached for the 2024 ruleset in `srd2024/`; `conditions` is now cached in `srd/` too; `srd/` is otherwise still only 2014 monsters/equipment/magic-items.
- `listMagicItems`/`listEquipment`/`listMagicItems2024` (`srd.ts`/`srd2024.ts`, used by `loot.ts`) enumerate their full caches uncached at call time (362/237/757 files) — fine at current file counts, but revisit if loot generation becomes a hot path.
- `generate_loot`'s `kind: "equipment"` path is still 2014-only, unlike its now-dual-ruleset `kind: "magic-item"` path — 2024's mundane equipment is category-split across `armor`/`weapons`/`equipment` in `srd2024/` rather than one flat pool the way the 2014 cache's 237-item `listEquipment` is, so folding it in is a separate, larger scope decision than the `ruleset` parameter `generateMagicItemLoot` already has.
- A rolled item's `ruleset` (2014 vs 2024) isn't preserved once `generate_loot` adds it to a character's inventory (`character.addItem`) — `Character.InventoryItem` has no `ruleset`/`source` field, so the disambiguation `generateMagicItemLoot`'s return value now provides is lost the moment an item is persisted, and a later `lookup_magic_item` vs `lookup_magic_item_2024` call on that item's name has to guess which one applies.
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

- Concurrent-write safety — `campaignStore.ts`/`characterStore.ts` now write atomically (temp file + rename, `atomicWrite.ts`), so a reader can no longer see a missing/partially-written file. Two tool calls racing to save the *same* file can still silently lose one writer's update (last rename wins, no locking) -- that part of "two tool calls racing on the same file," the smaller-scale version of the test-concurrency bug already found and fixed for tests, is still open for real runtime use.
- Delete/reset tools for characters, encounters, campaigns — no way to remove a saved character or wipe a campaign short of touching files by hand.
- Input validation — constructors don't check ability scores are sane, hp isn't negative on the way in, etc.
- Backups/versioning for `data/` — a long campaign's state is valuable; a bad tool call currently has no undo.
