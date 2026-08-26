/plan # Dry Run: Equipping Items, Loot Generation, Vendor Buying

Date: 2026-08-25
Method: live MCP tool calls against the running server (not unit tests), using a throwaway
character (`Dryrun Testwell`), deleted from `data/characters/` after the run. No source was
changed to produce these results — this is a behavioral audit of what's already built.

## Scope note, read first

Two of the three things asked for don't exist in the codebase yet:

- **Loot generation** — no generator anywhere. `grep -ril "loot" src/` returns nothing.
- **Vendor / buying** — no vendor concept, no shop tool, and no currency field on `Character` at
  all (`grep` for `gold|currency|gp|copper|silver` across `character.ts`, `characterBuilder.ts`,
  `srd.ts`, `srd2024.ts`, `index.ts` returns nothing except unrelated "silvered weapon" SRD text).
  `lore.ts` has NPCs but nothing marks one as a vendor or gives it an inventory/price list.

Neither is mentioned in `ROADMAP.md` either, so this isn't a case of tested-but-deferred — it's
unbuilt. Rather than fabricate a test of something that isn't there, this doc covers what _is_
there (item equipping) in depth, and treats the other two as a gap analysis with a concrete
recommendation. See "Loot generation" and "Vendor buying" sections below.

## Part 1 — Equipping items and stat changes

Tools used: `create_character`, `character_add_item`, `character_equip_item`,
`character_unequip_item`, `character_remove_item`, `get_character`, `character_attack`,
`character_ability_check`.

Baseline character: str 16 (+3), dex 14 (+2), con 14 (+2), maxHP 30, ac 12, proficiencyBonus 2.

### Confirmed correct

| Behavior                                                                     | Test                                                                                                                    | Result                                                                                                                         |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `effectiveAC` sums base `ac` + equipped `acBonus`                            | Equipped Ring of Protection (+1 AC) + Shield (+2 AC) on base 12                                                         | `effectiveAC: 15` — correct                                                                                                    |
| `attack()` folds in equipped `attackBonus`/`damageBonus`                     | Equipped Longsword +1 (attackBonus 1, damageBonus 1), attacked proficient str                                           | roll modifier `6` = str +3, prof +2, item +1 (correct); damage `flatBonus: 1`, not doubled on a normal hit (correct — 5e rule) |
| `rollAbilityCheck(isSavingThrow: true)` folds in equipped `savingThrowBonus` | Con save with Ring of Protection (savingThrowBonus 1) equipped, not proficient                                          | modifier `3` = con +2, item +1 (correct)                                                                                       |
| Weapon slot caps at 2, "accessory" is uncapped                               | Equipped 2 weapons (fine), added a 3rd — oldest auto-unequipped. Equipped 2 rings simultaneously — both stayed equipped | matches documented behavior                                                                                                    |
| Duplicate-named items coexist and don't dedupe                               | Added "Potion of Healing" twice                                                                                         | both entries persisted independently, as designed for consumables                                                              |
| `removeItem`/`equipItem` operate on first name match only                    | Removed one of two "Potion of Healing" entries                                                                          | exactly one remained — correct "first match" semantics                                                                         |
| Clear error on an unknown item name                                          | `character_equip_item` with a name never added                                                                          | threw `"Wand of Nonexistence" is not in Dryrun Testwell's inventory.` — good caller-facing error                               |

### Issue found: "oldest-equipped" slot eviction is actually "lowest array index," not "least recently equipped"

This is a real bug, not just a documented limitation. `character.ts`'s `makeRoomInSlot` (used by
both `addItem` and `equipItem`) evicts from `this.inventory.filter(i => i.equipped && i.slot === slot)`
— i.e., existing array order — when a capped slot (`weapon`/`armor`/`shield`) is full. Array order
is fixed at `addItem` time and never changes; equipping/unequipping only flips the `equipped` flag
in place, it doesn't move the item.

Repro (weapon slot, cap 2):

1. Inventory in add-order: `Longsword +1`, `Dagger`, `Handaxe`. All three added equipped, so
   `Longsword +1` gets auto-unequipped immediately (3rd item into a 2-cap slot) — expected.
2. Re-equip `Longsword +1` via `character_equip_item`. Server correctly evicts `Dagger` (the
   oldest by array position among the two then-equipped) — still looks right, "oldest-equipped"
   holds so far.
3. Re-equip `Dagger` via `character_equip_item`. **This evicts `Longsword +1` — the item I had
   just re-equipped one call earlier** — instead of `Handaxe`, which has been continuously
   equipped since step 1 and is the actual "oldest-equipped" item by any recency measure.

What's actually happening: eviction order is `Longsword +1, Handaxe` (their fixed array
positions), so _any_ third weapon equip always evicts `Longsword +1` first, regardless of when it
was last (re-)equipped. The tool description says "auto-unequipping the oldest-equipped item(s)"
— that's only true the first time a slot fills up. After that, it's really "auto-unequipping
whichever equipped item in this slot was `addItem`'d earliest," which silently punishes items
added early (frequently: a starting/signature weapon) every time the player tries on something
new and switches back.

Practical impact: a player who unequips their +1 longsword to test a found weapon, decides they
liked the +1 longsword better, and re-equips it, will have it silently knocked back off the next
time _any_ other weapon in their inventory gets equipped — even a plain dagger they're not
actively choosing to prioritize. Nothing in the tool response signals this beyond the
`unequipped: [...]` array, which an AI DM narrating combat could easily miss.

Fix sketch: track equip order separately (e.g. move the item to the end of the array on equip, or
stamp an `equippedAt` counter) so eviction genuinely follows recency rather than original
insertion position.

### Issue confirmed (already known, now measured concretely): armor `acBonus` stacks on top of base `ac`, it doesn't replace it

`ROADMAP.md` already flags that a base-armor swap doesn't update `ac`'s baked-in base. Ran it to
see the actual failure magnitude: adding "Chain Mail" with `acBonus: 18` (the honest mistake a
caller makes if they read a monster/item's _total_ AC rating and plug it straight into `acBonus`
instead of computing `newArmorAC - currentBaseAC`) took `effectiveAC` from 15 to **33** on a
level-1 character. There's no upper-bound sanity check anywhere in the chain (`character_add_item`
tool, `Character.addItem`, `effectiveAC()`) to catch an obviously-wrong AC value.

This is workable as-is (the delta-based convention is documented in `CharacterOptions.inventory`'s
comment and `ROADMAP.md`), but it's a sharp edge specifically for armor — a weapon's `attackBonus`/
`damageBonus` and a ring's `acBonus` are naturally "bonus on top," so the convention feels
consistent there; armor is the one slot where the SRD's own item text (`lookup_equipment` /
`lookup_magic_item`) gives a full AC value, not a bonus, making the delta-computation step easy to
forget. Two independent mitigations, either one would help:

- `character_add_item`'s tool description could call out armor specifically ("pass the AC
  _increase_ over the character's current base AC, not the armor's full AC rating").
  - A loose plausibility check (e.g. warn or clamp if an `acBonus` alone exceeds ~5) would catch
    the "pasted the full AC" mistake without hard-blocking legitimate large bonuses.

## Part 2 — Loot generation (does not exist)

No generator, no loot table, no rarity/CR-scaled roll anywhere in `src/`. `lookup_magic_item` /
`lookup_equipment` are exact-name lookups only (`ROADMAP.md` even notes fuzzy matching isn't
built) — there's no "give me N items appropriate for a level-X party" or "roll on the DMG-style
magic item table" entry point, mechanical or narrative.

What exists that a loot feature could be built on:

- `srd.ts`'s `findMagicItem`/cached `srd/magic-items/` data has `rarity` on each item already
  (seen in the Ring of Protection lookup above: `"rarity": {"name": "Rare"}`), which is exactly
  what a rarity-weighted random table needs.
- `character_add_item` already accepts caller-supplied bonuses, so a loot roll's output slots
  straight into the existing add-item flow — no new mechanical plumbing needed on the `Character`
  side, only a generation step upstream of it.

Gap: nothing ties `rarity` to CR/party level, nothing does the random selection, and there's no
tool surface (`generate_loot`, `roll_treasure`, whatever it'd be named) for `index.ts` to expose.

## Part 3 — Vendor buying (does not exist)

Bigger gap than loot generation, because the prerequisite currency system is also entirely
missing:

- `Character` has no `gold`/`currency` field, no `toJSON()`/`fromJSON()` support for one, and no
  method to spend/gain it.
- `lore.ts`'s `LoreNPC` has no "is a vendor" flag, no stock list, no prices.
- There's no `buy_item`/`sell_item` tool in `index.ts`.

Building this for real needs, at minimum: a currency field on `Character` (probably a single `gp`
number rather than modeling cp/sp/ep/gp/pp denominations, unless 5e's coin-weight/encumbrance
rules matter to this project — nothing else in the codebase currently tracks weight/encumbrance
either), a vendor concept (even a minimal one: a `LoreNPC` or `Campaign` NPC gets an optional
`inventory: {name, price}[]`), and a `buy_item` tool that debits gold, calls the existing
`character_add_item` internally, and throws on insufficient funds — mirroring how `start_encounter`
in `index.ts` already resolves a persisted `Character`'s real stats before handing off to
`Encounter`.

## Recommendation

- Fix the slot-eviction ordering bug (Part 1) — it's a correctness bug in shipped code, not a
  scope question.
- Consider a lightweight tool-description fix for the armor `acBonus` sharp edge (Part 1) — cheap,
  high-value.
- Loot generation and vendor buying are both legitimate, currently-untracked gaps — worth adding
  to `ROADMAP.md` if the project intends to cover them, since neither is mentioned there today.
