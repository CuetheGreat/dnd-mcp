# dnd-mcp

An MCP (Model Context Protocol) server exposing D&D dice-rolling and mechanics tools for LLM clients.

## Tools

- `roll` — roll dice using standard notation (e.g. `2d6+3`, `1d20`, `4d8-1`)
- `roll_d20` — roll a d20 for an attack or ability check, with optional advantage/disadvantage
- `roll_check` — roll a d20-based check/save/attack and compare the result against a target DC/AC

## Development

```bash
npm install
npm run dev     # run the server directly against source via tsx
npm test        # run the dice mechanics test suite
npm run build   # compile to dist/
npm start        # run the compiled server
```
