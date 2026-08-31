---
title: Correct turn-lookahead data on the encounter read surface
type: feat
date: 2026-08-31
---

# Correct turn-lookahead data on the encounter read surface

## Summary

An encounter tracker needs to show "who's up next", but nothing in the codebase computes that today — a consumer would have to reimplement `nextTurn()`'s skip-the-downed / bounded-to-one-lap logic by hand, and a naive `turnIndex + 1` walk would visibly list unconscious combatants as upcoming turns. This plan adds `Encounter.upcomingTurns()`, a read-only lookahead built from the *same* scan `nextTurn()` uses, and surfaces it (plus the current turn) on `get_encounter`, `next_turn`, and `start_encounter`. Combat-over and per-condition `roundsRemaining` are already in the payload, so the "combat over" banner and "resolving soon" condition styling stay renderer concerns.

This is idea #4 from the encounter-artifact ideation pass (`docs/ideation/2026-08-30-encounter-artifact-ideation.html#idea-4`). It does not build the artifact itself, the mutation/regeneration hook (idea #2), or positional data (idea #3, `docs/plans/2026-08-30-003-feat-encounter-zone-positioning-plan.md`).

---

## Problem Frame

`Encounter` tracks `turnIndex` and `round`, and `nextTurn()` advances them while skipping any combatant at 0 HP, bounded to one full lap so an all-downed encounter can't loop forever. That skip logic exists in exactly one place and is exercised by `src/encounter.test.ts`.

Two gaps block a correct tracker render:

1. **No lookahead.** `get_encounter` returns `combatants`, `turnIndex`, and `round` (via a `...currentEncounter` spread) plus `combatOver`. It does not return the current combatant, and it has no notion of upcoming turns. Any "up next" queue would be reimplemented by the consumer.
2. **The reimplementation is a known trap.** The ideation card calls correct lookahead a hard requirement, not a nice-to-have: a preview that walks the initiative array naively will show downed combatants as upcoming turns and will miss the round-rollover boundary.

`get_encounter`, `next_turn`, and `start_encounter` all return encounter state in slightly different shapes today (`get_encounter` spreads the object and adds `combatOver`; `next_turn` hand-picks `round`/`turnIndex`/`currentTurn`/`combatOver`; `start_encounter` returns `round`/`combatants`/`currentTurn`). An artifact regenerates from whichever of these the DM's last tool call returned, so divergent shapes force the renderer to branch.

---

## Requirements

- **R1.** `Encounter` exposes `upcomingTurns(count?)` returning the next `count` turns (default 3, excluding the current turn) in order, each annotated with the absolute round number it occurs in and whether it is the first turn of a new round.
- **R2.** `upcomingTurns` and `nextTurn` share a single implementation of the "advance past downed combatants, bounded to one lap" scan — no second copy of that rule.
- **R3.** `upcomingTurns` returns `[]` when zero or one combatants are conscious; with two or more conscious it returns exactly `count` entries. It never includes a combatant at 0 HP.
- **R4.** With two or more combatants conscious, `upcomingTurns` fills the queue to `count` even when that means listing the same combatant more than once (it acts again in a later round within the window) — it mirrors calling `next_turn` repeatedly, not a de-duplicated roster.
- **R5.** `get_encounter` returns `currentTurn` and `upcoming` alongside the existing `combatOver`.
- **R6.** `next_turn` and `start_encounter` responses carry the same `currentTurn` / `upcoming` / `combatOver` fields `get_encounter` does, so a consumer reads those three the same way regardless of which tool last returned. The full combatant roster and `turnIndex` stay on `get_encounter` (and each `upcoming` entry carries its own `combatant`); `next_turn` / `start_encounter` are not widened to a full state dump.
- **R7.** No new derived fields for expiring conditions or a combat-over flag beyond what already exists — `combatOver` and each condition's `roundsRemaining` are already in the payload.

---

## Key Technical Decisions

- **Refactor `nextTurn()`'s loop into a private `scanForward(fromTurnIndex)` helper; both `nextTurn` and `upcomingTurns` call it.** The ideation card's one hard requirement is that lookahead not reimplement the skip rule. Extracting the scan makes that structural rather than a promise to keep two copies in sync. The refactor is low-risk: `scanForward` returns `{ turnIndex, roundsAdvanced }` and `nextTurn` applies them (`this.turnIndex = …; this.round += roundsAdvanced`), which is behaviourally identical to today's inline mutation, and `src/encounter.test.ts` already covers `nextTurn`'s round-increment and skip behaviour. The considered alternative — a separate read-only scan in `upcomingTurns` with a comment pointing at `nextTurn` — was rejected: it is exactly the "two implementations of one rule" shape this idea exists to avoid.
- **`upcomingTurns` returns `[]` immediately when one or zero combatants are conscious.** A lone survivor — or a single-combatant encounter straight from `start_encounter` — has no meaningful "next": `scanForward` would wrap a full lap and land back on that same conscious combatant, so without this guard the queue would list them `count` times (the flowchart's downed-combatant break never fires when the only conscious combatant is the current one). With two or more conscious, `scanForward` always reaches a conscious combatant within one lap, so the loop always fills to `count` (repeats included, per the next bullet) and no in-loop downed check is needed. `isCombatOver()` remains the real signal to end the encounter; the lookahead does not throw or duplicate that judgement.
- **With two or more conscious combatants, repeats within the lookahead window are kept, not de-duplicated.** Two conscious combatants in a five-combatant encounter → `upcomingTurns(3)` returns `[B (round n), A (round n+1), B (round n+1)]`, which is what the next three `next_turn` calls would produce. De-duplicating would make the queue lie about turn order. A "who still needs to act this round" view is a different projection the renderer derives by filtering this queue to round *n* and de-duplicating — keeping repeats here does not foreclose it.
- **All three encounter-returning tools expose the `currentTurn` / `upcoming` / `combatOver` trio.** `get_encounter` keeps its `...currentEncounter` spread (so it alone carries the full `combatants` roster and `turnIndex`) and gains the three computed fields; `next_turn` gains `upcoming` (it already returns `currentTurn`, `round`, `turnIndex`, `combatOver`); `start_encounter` gains `upcoming` and `combatOver` (it already returns `currentTurn`, `round`, `combatants`). This makes the three tracker-relevant fields readable the same way no matter which call the DM's last action produced — it does not make the responses identical. Whether a future renderer regenerates from the last action-response or always re-fetches `get_encounter` (that regeneration model is idea #2, deferred), reading the trio off `next_turn` / `start_encounter` saves a follow-up call in the common mid-combat case; if the renderer always re-fetches, the two extra `upcoming` fields are harmless but unused.
- **"Resolving soon" conditions stay a renderer concern.** Every combatant's `conditions[]` already carries `roundsRemaining` in the payload. A derived "resolves on round X" field would duplicate state the renderer can compute from `upcoming` + `roundsRemaining`, and it is not needed until a renderer demonstrates it cannot. Revisit only if that turns out false. *(This was raised as a scope fork during planning; the decision is to keep the plan tight.)*
- **The combat-over "banner" is a renderer concern.** `combatOver` is already computed and returned. This plan only guarantees it is present on all three tools (R6), not that anything renders it.
- **No unit tests for the `index.ts` wiring.** `index.ts` calls `server.connect(transport)` at module load and hangs on stdin, so it can't be imported in tests (per `CLAUDE.md`). All logic lives in `Encounter.upcomingTurns` / `scanForward` and is covered in `src/encounter.test.ts`. The tool handlers only spread the method's result into a JSON response — pass-through with no branching to characterize.

---

## High-Level Technical Design

`upcomingTurns(count)` walks forward from the live `turnIndex`/`round` using `scanForward`, without mutating encounter state:

```mermaid
flowchart TD
    Start["upcomingTurns(count)"] --> Guard{"conscious\ncount <= 1 ?"}
    Guard -- yes --> Empty["return []"]
    Guard -- no --> Init["turnIndex, round := live values\nresult := []"]
    Init --> Check{"result.length\n< count ?"}
    Check -- no --> Return["return result"]
    Check -- yes --> Scan["scanForward(turnIndex)\n→ { turnIndex', roundsAdvanced }\n(skip hp<=0, bounded to one lap)"]
    Scan --> Advance["turnIndex := turnIndex'\nround += roundsAdvanced"]
    Advance --> Push["result.push({\n  combatant,\n  round,\n  startsNewRound: roundsAdvanced > 0\n})"]
    Push --> Check
```

The `conscious count <= 1` guard is load-bearing: with two or more conscious combatants `scanForward` always finds a conscious combatant within one lap, so the loop needs no in-body downed check; with one, it would otherwise wrap back to the current combatant and push them `count` times.

`scanForward` is the exact loop currently inside `nextTurn()`, lifted to operate on a passed-in index and return the delta instead of mutating `this`:

```
// directional — not a signature to copy verbatim
private scanForward(fromTurnIndex): { turnIndex, roundsAdvanced } {
  turnIndex := fromTurnIndex; roundsAdvanced := 0
  repeat up to combatants.length times:
    turnIndex++
    if turnIndex % combatants.length == 0: roundsAdvanced++
    if combatants[turnIndex % combatants.length].hp > 0: return { turnIndex, roundsAdvanced }
  return { turnIndex, roundsAdvanced }   // one lap, nobody conscious — same fallthrough as nextTurn
}

nextTurn(): Combatant {
  { turnIndex, roundsAdvanced } := scanForward(this.turnIndex)
  this.turnIndex = turnIndex
  this.round += roundsAdvanced
  return this.getCurrentTurn()
}
```

Worked example — initiative order `[A*, B(0hp), C, D(0hp), E]`, current turn `A`, `count = 3`:

| Scan from | Lands on | roundsAdvanced | Queue entry |
|-----------|----------|----------------|-------------|
| A         | C        | 0              | C, round n |
| C         | E        | 0              | E, round n |
| E         | A        | 1              | A, round n+1, `startsNewRound: true` |

---

## Implementation Units

### U1. Extract `scanForward`; add `Encounter.upcomingTurns()`

**Goal:** A read-only lookahead that reuses `nextTurn`'s skip logic.

**Requirements:** R1, R2, R3, R4

**Dependencies:** none

**Files:**
- `src/encounter.ts`
- `src/encounter.test.ts`

**Approach:**
- Add an exported type for a queue entry — `UpcomingTurn = { combatant: Combatant; round: number; startsNewRound: boolean }`.
- Extract the body of `nextTurn()`'s `for` loop into `private scanForward(fromTurnIndex: number): { turnIndex: number; roundsAdvanced: number }`. It must not read or write `this.turnIndex` / `this.round` — only `this.combatants` (for length and per-index `hp`). Preserve the one-lap bound (`i < this.combatants.length`) and the fallthrough return.
- Rewrite `nextTurn()` to call `scanForward(this.turnIndex)`, assign `this.turnIndex`, add `roundsAdvanced` to `this.round`, and return `this.getCurrentTurn()`. Behaviour is unchanged.
- Add `upcomingTurns(count = 3): UpcomingTurn[]` per the HTD flowchart. First guard: if fewer than two combatants have `hp > 0`, return `[]`. Otherwise seed local `turnIndex`/`round` from the live values and loop `count` times, each iteration calling `scanForward`, advancing the local `round` by `roundsAdvanced`, and pushing `{ combatant, round, startsNewRound: roundsAdvanced > 0 }`. With two or more conscious combatants every `scanForward` reaches a conscious combatant within one lap, so no in-loop downed-combatant check is needed.

**Patterns to follow:** `nextTurn()`'s existing loop is the literal source for `scanForward`. `getInitiativeOrder()` / `getCurrentTurn()` for read-only method shape (return derived data, no mutation).

**Test scenarios:**
- `nextTurn` regression: existing `src/encounter.test.ts` `nextTurn` assertions still pass unchanged (round increments on wrap, skips a 0-HP combatant, one-lap bound on an all-downed roster).
- Happy path: 5 conscious combatants, current is index 0 → `upcomingTurns()` returns the next 3 in initiative order, all `round` equal to the current round, all `startsNewRound: false`.
- Round boundary: current is the last combatant in initiative order → the first queue entry has `startsNewRound: true` and `round` one greater than the encounter's current round.
- Skip: a mid-order combatant is at 0 HP → they do not appear in the queue; the entry that would have been theirs is the next conscious combatant.
- Wrap with skips crossing the round boundary: downed combatants sit at the end of initiative order so the scan wraps past them → the round increments exactly once for that entry, not once per skipped combatant.
- Few conscious: only 2 of 5 combatants conscious, `count = 3` → queue is `[other, current-again (startsNewRound true), other-again]`; the same names repeat, turn order is preserved, and the queue still has 3 entries (not 2).
- Guard boundary: exactly 2 conscious combatants → full `count`-length queue; drop one so only the current combatant is conscious → `upcomingTurns()` returns `[]`.
- All combatants downed → `upcomingTurns()` returns `[]`.
- `count` argument: `upcomingTurns(1)` returns exactly one entry; `upcomingTurns(0)` returns `[]`; with 2+ conscious, `count` far larger than the roster still returns exactly `count` entries (repeats), no error.
- Purity: calling `upcomingTurns()` does not change `encounter.turnIndex`, `encounter.round`, or `getCurrentTurn()`.

**Verification:** New `upcomingTurns` describe block in `src/encounter.test.ts` passes; no existing assertion in that file changes.

### U2. Surface `currentTurn` / `upcoming` / `combatOver` on the encounter tools

**Goal:** One response shape across `get_encounter`, `next_turn`, and `start_encounter`.

**Requirements:** R5, R6, R7

**Dependencies:** U1

**Files:**
- `src/index.ts`

**Approach:**
- `get_encounter`: add `currentTurn: currentEncounter.getCurrentTurn()` and `upcoming: currentEncounter.upcomingTurns()` to the returned object, next to the existing `combatOver`.
- `next_turn`: add `upcoming: currentEncounter.upcomingTurns()` to the response (it already returns `round`, `turnIndex`, `currentTurn`, `combatOver`).
- `start_encounter`: add `upcoming: currentEncounter.upcomingTurns()` and `combatOver: currentEncounter.isCombatOver()` to the response (it already returns `round`, `combatants`, `currentTurn`).
- Update each tool's `description` string to mention that it returns the current turn and a short upcoming-turn queue, so an MCP client knows the field is there.
- No change to input schemas — `upcomingTurns`' `count` stays at its default; exposing it as a tool parameter is deferred (see Scope Boundaries).

**Patterns to follow:** The existing `combatOver: currentEncounter.isCombatOver()` addition in `get_encounter` / `next_turn` is the exact shape to mirror for the new fields.

**Test scenarios:** `Test expectation: none` — `index.ts` can't be imported in tests (`server.connect` hangs on stdin, per `CLAUDE.md`), and these handlers only spread `upcomingTurns()` / `getCurrentTurn()` / `isCombatOver()` results into a JSON string with no added logic. The lookahead behaviour is fully covered by U1 in `src/encounter.test.ts`.

**Verification:** `npm test` green; `npm run build` type-checks clean; a manual `get_encounter` / `next_turn` / `start_encounter` call on a live encounter shows `currentTurn`, `upcoming`, and `combatOver` on all three.

---

## Scope Boundaries

### Deferred to Follow-Up Work

- A `count` / `lookahead` parameter on `get_encounter` (or the other tools) to vary the queue length — fixed default of 3 covers the "current + next 2-3" the ideation card describes; add the knob only if a consumer needs it.
- A derived "resolves on round X" field for expiring conditions — renderer computes it from `upcoming` + `roundsRemaining` (see Key Technical Decisions).
- Rendering: the combat-over banner, the round-divider in the queue, the "resolving soon" condition treatment, and any "mob view" grouping — all consumer-side, and the artifact/renderer itself is not built here.
- The `onEncounterChange` mutation hook that would let an artifact auto-regenerate (idea #2 from the same ideation pass) — this plan only makes the read surface correct; it does not add a push mechanism.
- A closing battle-report artifact at `end_encounter` (idea #5).

### Not In Scope

- Positional / zone data on combatants (idea #3 — has its own plan).
- Any change to how initiative is rolled or how `turnIndex` / `round` advance — `nextTurn`'s observable behaviour is held constant.
- Condition-aware turn skipping. `upcomingTurns` inherits `nextTurn`'s hp-only liveness check, so a combatant at full HP who is Unconscious / Paralyzed / Stunned still appears in `upcoming`. Matching `nextTurn` here is deliberate; teaching either method to skip on incapacitating conditions is a separate change.
- Auto-ending an encounter when `isCombatOver()` flips true — it stays informational, as documented on the method.

---

## System-Wide Impact

- **MCP clients / the DM persona:** `get_encounter`, `next_turn`, and `start_encounter` responses gain fields; nothing is removed or renamed, so existing consumers are unaffected. The persona guidance in `src/index.ts` and `dm-persona.md` may later want to mention the queue, but no change is required for correctness.
- **`Encounter` API surface:** one new public method (`upcomingTurns`) and one new private helper (`scanForward`). `nextTurn`, `getCurrentTurn`, `getInitiativeOrder`, `isCombatOver` keep their signatures and behaviour.
- **Response payload size:** each `upcoming` entry embeds a full `Combatant`, so `get_encounter` repeats up to `count` combatant objects it already returns in `combatants`. Encounters run a handful of combatants, so this is a few hundred extra bytes — noted, not a concern to design around.
- **Persistence:** none — `Encounter` is in-memory only; no serialized shape changes.

---

## Risks & Mitigations

- **Refactoring `nextTurn` introduces a regression in round counting or skip bounds.** Mitigation: `scanForward` is a mechanical lift of the existing loop with no logic change; U1's first test scenario pins the existing `nextTurn` assertions, and the extraction is reviewed against the current implementation line-for-line.
- **`upcomingTurns` infinite-loops, over-collects, or repeats the current combatant on a sparse roster.** Mitigation: the `conscious count <= 1` guard returns `[]` before the loop for the lone-survivor and all-downed cases; above that, each iteration is one bounded `scanForward` call (≤ `combatants.length` steps) and the outer loop is bounded by `count`. Explicit test scenarios for 2-conscious, 1-conscious, and 0-conscious rosters, plus the guard boundary.
- **`startsNewRound` misreports when the scan wraps past several downed combatants at the end of initiative order.** Mitigation: `roundsAdvanced` counts `turnIndex % length == 0` crossings inside a single one-lap scan, so it is 0 or 1 per entry regardless of how many downed combatants were skipped. Dedicated test scenario ("wrap with skips crossing the round boundary").

---

## Sources & Research

- `src/encounter.ts` (`nextTurn`, lines ~66-84) — the skip-the-downed / one-lap-bound loop that `scanForward` is extracted from and that `upcomingTurns` must reuse; its doc comment already states the fallthrough contract ("If nobody conscious is found within one lap, just returns wherever the scan lands rather than throwing").
- `src/encounter.ts` (`getCurrentTurn`, `getInitiativeOrder`, `isCombatOver`) — read-only method precedents; `isCombatOver`'s comment ("Purely informational either way: never auto-ends the encounter") is why the combat-over banner stays a renderer concern.
- `src/index.ts` (`get_encounter` handler, ~1698-1721) — currently `JSON.stringify({ ...currentEncounter, combatOver: currentEncounter.isCombatOver() })`, with no `currentTurn`; the `combatOver` line is the pattern the new fields mirror.
- `src/index.ts` (`next_turn` handler, ~1723-1762) — already returns `currentTurn` and `combatOver`; only `upcoming` is added.
- `src/index.ts` (`start_encounter` handler, ~1681-1694) — returns `round` / `combatants` / `currentTurn`; gains `upcoming` and `combatOver`.
- `src/character.ts` (`Condition` interface, ~32-35; `tickConditionsList`, ~105-111) — `roundsRemaining` is the per-condition countdown already present on each combatant's `conditions[]`, decremented on the owner's turn end via `next_turn`; this is the data a renderer uses for "resolving soon" without a new field.
- `src/encounterCharacterSync.test.ts` (header comment) — documents why `index.ts` can't be imported in tests, which is why U2 carries no unit tests and U1 holds all the coverage.
- `CLAUDE.md` — the "implement and test in the logic module, then expose as a thin tool registration" separation this plan follows (`Encounter.upcomingTurns` first, `index.ts` wiring second); also the `--test-concurrency=1` / unique-character-name note, not directly triggered here since U1's tests use `Encounter` in-memory only.
- `docs/ideation/2026-08-30-encounter-artifact-ideation.html#idea-4` — origin idea, including the "the lookahead must replicate `nextTurn()`'s actual skip logic … rather than a naive array-increment" hard requirement and the bundling rationale (queue / round marker / combat-over banner / lookahead share one data surface).
- `docs/plans/2026-08-30-003-feat-encounter-zone-positioning-plan.md` — sibling plan from the same ideation pass; its "artifact rendering is a separate later consumer" scope split is mirrored here.
