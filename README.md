# dnd-mcp

A local MCP (Model Context Protocol) server that lets Claude run a D&D 5e campaign as your Dungeon Master. The server owns the mechanics — dice, character sheets, initiative, HP, conditions, XP, SRD rules lookups — and remembers the campaign between sessions. Claude narrates. Rolls come from the engine, never from the model's imagination.

## Setup

Requires Node.js 20+.

```bash
git clone <this repo> && cd dnd_mcp
npm install
```

### Claude Code

The repo ships a `.mcp.json`, so opening Claude Code in this folder offers to enable the `dnd_mcp` server. It runs straight from source (`npx tsx src/index.ts`), so there's no build step.

The Dungeon Master persona ("Ael") comes with it as a project skill: type `/dm` to start a session.

### Claude Desktop

Add this to `claude_desktop_config.json` (Settings → Developer → Edit Config), with your real path:

```json
{
  "mcpServers": {
    "dnd_mcp": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/dnd_mcp/src/index.ts"],
      "cwd": "/absolute/path/to/dnd_mcp"
    }
  }
}
```

Restart Claude Desktop afterwards.

### After changing the code

A running server keeps the code it started with. After pulling changes or editing `src/`, reconnect the server (`/mcp` in Claude Code, or restart Claude Desktop) before playing.

## Your first session

1. Start the DM: `/dm` in Claude Code, or in Claude Desktop just ask Claude to start a D&D campaign.
2. The DM loads the campaign. If none exists yet, it helps you start one, optionally from the premise gallery in `campaign-seeds.json`.
3. Session zero: the DM asks how dark and lethal you want the game, plus any hard limits. Answer honestly; it's recorded and respected from then on.
4. Make a character. Point-buy or rolled scores, any 2024 SRD species/class/background (`create_character_from_srd`).
5. Play. The DM narrates, then stops and waits for you at every decision. Combat runs one turn at a time with real initiative.

## Where your data lives

Characters and campaigns are JSON files under `data/` (gitignored). Set `DND_MCP_DATA_DIR` in the server's environment to keep them somewhere else. Back up that folder to back up your games.

## What's in the box

- **Dice:** any `NdM+K` notation, d20 rolls with advantage/disadvantage, checks against a DC, damage with crits/resistance/vulnerability.
- **Characters:** creation from the 2024 SRD, checks and saves, attacks, damage/healing with temp HP and death saves, conditions with durations, rests and hit dice, inventory and equipment bonuses, class resources, level-up, gold and shopping.
- **Encounters:** initiative and turn order, HP/conditions synced with character sheets, melee/near/far zones, XP awards, encounter difficulty.
- **Campaign memory:** summary, timestamped log, quests, NPCs, locations, party roster. Several campaigns can exist, with one active.
- **Reference:** SRD monsters, conditions, equipment, magic items (2014), plus 2024 classes, subclasses, species, backgrounds, feats, weapons, gear, spells.
- **Lore library:** hand-authored NPCs, locations, quest hooks and villains (`lore/`) for the DM to draw on.

## Development

```bash
npm run dev        # run the server from source (blocks on stdin, waiting for an MCP client)
npm test           # run the test suite
npm run build      # type-check and compile to dist/
npm start          # run the compiled server
npm run fetch-srd  # resync the SRD cache from the public APIs
```

See `CLAUDE.md` for the architecture.
