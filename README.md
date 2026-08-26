# dnd-mcp

An MCP (Model Context Protocol) server exposing D&D dice-rolling and mechanics tools for LLM clients.

## Tools

### Dice

- `roll` — roll dice using standard notation (e.g. `2d6+3`, `1d20`, `4d8-1`)
- `roll_d20` — roll a d20 for an attack or ability check, with optional advantage/disadvantage
- `roll_check` — roll a d20-based check/save/attack and compare the result against a target DC/AC
- `roll_damage` — roll attack damage using standard dice notation, with optional critical hit (doubles the dice, not the modifier), resistance, and vulnerability
- `ability_score_generator` — generate an ability score using the standard method (4d6, drop the lowest)
- `initiative_list` — roll initiative for a group of combatants and return them sorted highest-first; a name matching a saved character uses their real dex modifier automatically

### Characters

- `create_character` — create and save a new character (name, ability scores, HP, AC)
- `get_character` — load and return a saved character's sheet
- `character_ability_check` — roll an ability check or saving throw using a saved character's stored modifier
- `character_attack` — roll an attack (with damage on a hit) using a saved character's stored modifier
- `character_take_damage` / `character_heal` — apply damage or healing to a saved character, clamped at 0/max HP
- `character_death_save` — roll a death saving throw for an unconscious character

### Encounters

- `start_encounter` — roll initiative and start tracking turn order/HP/XP for a group of combatants (a mix of saved characters and ad-hoc monsters/NPCs)
- `get_encounter` — return the current encounter's state
- `next_turn` — advance to the next combatant's turn
- `encounter_apply_damage` / `encounter_heal` — apply damage or healing to a combatant in the current encounter (syncs to the real character sheet if they're a saved character)
- `end_encounter` — end the encounter, awarding XP from defeated combatants to surviving saved characters

### SRD lookups

- `lookup_monster` — look up a D&D 5e SRD monster's stat block by name
- `lookup_equipment` — look up a D&D 5e SRD weapon or piece of equipment by name
- `lookup_magic_item` — look up a D&D 5e SRD magic item by name

### Lore library

A hand-authored roster (`lore/`) of NPCs, locations, quest hooks, and BBEGs to draw from when the story needs one — distinct from the SRD (rules reference) and from a live campaign's record of what's actually happened.

- `list_npcs` / `find_npc` — browse or look up an authored NPC by name
- `list_locations` / `find_location` — browse or look up an authored location by name
- `list_quest_hooks` / `find_quest_hook` — browse or look up an authored quest hook by name
- `list_bbegs` / `find_bbeg` — browse or look up a reusable antagonist (villain or impersonal calamity) by name, with its motivation, hook, minions, tied locations, and escalation stages

### Campaign

The live, evolving record of one specific playthrough — persisted to `data/campaign.json`, surviving across sessions and server restarts. Optionally started from a hand-authored premise gallery (`campaign-seeds.json`), each seed pairing a setting with a default `lore/bbegs.json` antagonist.

- `list_campaign_seeds` — browse the campaign seed gallery (id + one-line teaser) before starting
- `start_campaign` — start a new campaign; pass a `seedId` from `list_campaign_seeds` to seed its setting and BBEG, optionally with `bbegOverride` (a name from `list_bbegs`) to pair the seed with a different antagonist; omit `seedId` to start blank
- `get_campaign` — load the current campaign state; call this first at the start of every session
- `update_campaign_summary` — overwrite the current "where we are" summary
- `add_log_entry` — append a timestamped entry to the campaign's history
- `add_quest` / `update_quest` — track a quest, its status (active/completed/failed), and its notes
- `add_npc` / `update_npc` — track an NPC's live state (can carry an SRD `statBlock` for mechanics)
- `add_location` / `update_location` — track a location's live state

## Development

```bash
npm install
npm run dev        # run the server directly against source via tsx
npm test           # run the test suite
npm run build      # compile to dist/
npm start          # run the compiled server
npm run fetch-srd  # resync the local SRD data cache from dnd5eapi.co
```
