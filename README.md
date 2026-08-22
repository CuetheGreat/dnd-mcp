# dnd-mcp

An MCP (Model Context Protocol) server exposing D&D dice-rolling and mechanics tools for LLM clients.

## Tools

- `roll` — roll dice using standard notation (e.g. `2d6+3`, `1d20`, `4d8-1`)
- `roll_d20` — roll a d20 for an attack or ability check, with optional advantage/disadvantage
- `roll_check` — roll a d20-based check/save/attack and compare the result against a target DC/AC
- `roll_damage` — roll attack damage using standard dice notation, with optional critical hit (doubles the dice, not the modifier), resistance, and vulnerability
- `ability_score_generator` — generate an ability score using the standard method (4d6, drop the lowest)
- `initiative_list` — roll initiative for a group of combatants and return them sorted highest-first

## Development

```bash
npm install
npm run dev     # run the server directly against source via tsx
npm test        # run the dice mechanics test suite
npm run build   # compile to dist/
npm start        # run the compiled server
```
