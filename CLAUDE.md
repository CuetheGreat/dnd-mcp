# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm install       # install dependencies
npm run dev       # run the server directly from source via tsx (no build step)
npm test          # run the dice mechanics test suite (node:test via tsx)
npm run build     # type-check + compile src/ -> dist/
npm start         # run the compiled server (dist/index.js)
```

Run a single test file directly (faster than the full `npm test` glob):

```bash
node --import tsx --test src/dice.test.ts
```

**Never run `node --test src` (directory form) or `node --test` with no args.** Node's test runner directory discovery in this environment also picks up `index.ts`, which calls `server.connect(transport)` on a `StdioServerTransport` — that opens stdin and hangs forever with no output, since it's waiting for MCP protocol messages, not test input. Always target test files explicitly (a specific file path or the `src/**/*.test.ts` glob used by `npm test`).

`npm test` runs with `--test-concurrency=1`. Several test files (`characterStore.test.ts`, `encounterCharacterSync.test.ts`) exercise real file I/O against the same `data/characters/` directory `characterStore.ts` writes to; Node's test runner otherwise runs test *files* in parallel by default, which caused real, intermittent cross-file races (one file's cleanup deleting another's in-progress data). If you add another test file that touches `data/characters/`, keep character names unique across files rather than relying on concurrency alone.

## Architecture

This is an MCP (Model Context Protocol) server built on `@modelcontextprotocol/sdk`, communicating over stdio. Pure game logic and MCP wiring are split along a hard boundary — logic files never import MCP/transport code, and `index.ts` holds no rolling or rules logic of its own:

- **`src/dice.ts`** — pure dice mechanics (notation parsing, rolling, advantage/disadvantage, DC checks). No MCP/transport imports. This is what `dice.test.ts` exercises directly, without spinning up a server.
- **`src/character.ts`** — a stateful `Character` class (ability scores, HP/AC/proficiency bonus) whose methods (`rollAbilityCheck`, `attack`, `takeDamage`, `heal`, ...) wrap `dice.ts`'s functions using the character's own stored modifiers, so callers don't pass a flat modifier by hand every time. No MCP/transport imports; exercised directly by `character.test.ts`. Not yet wired up as MCP tools in `index.ts` — that's a deliberate later step alongside a persistence/campaign layer.
- **`src/index.ts`** — the MCP wiring layer only. Registers each dice function as an `McpServer` tool via `registerTool` (name, Zod `inputSchema`, handler returning `{ content: [{ type: "text", ... }] }`), then connects a `StdioServerTransport`. Holds no rolling logic itself.

When adding a new mechanic (e.g. saving throws with conditions, damage rolls with resistance), implement and test it in `dice.ts` (or `character.ts`, for anything that depends on a character's persistent state) first, then expose it as a thin tool registration in `index.ts`. Keep that separation — it's what makes the logic testable without an MCP client.

### Module resolution

The project uses `"module": "NodeNext"` with `"type": "module"` in package.json. Relative imports between source files must use `.js` extensions (e.g. `import { rollDie } from "./dice.js"`) even though the source files are `.ts` — this is standard NodeNext/ESM convention and is what lets both `tsc` (compiling to `dist/`) and `tsx` (running `src/` directly) resolve the same import specifiers correctly.

### Dice notation

`parseNotation`/`rollNotation` in `dice.ts` support standard `NdM[+/-K]` notation (count 1-100, sides 2-1000) via a single regex (`NOTATION_RE`). `rollD20` is a separate path specifically for d20 mechanics (advantage/disadvantage, critical hit/miss detection) rather than being generalized into the NdM parser, since 5e's advantage/disadvantage rule (roll twice, keep one) doesn't generalize to arbitrary dice pools.
