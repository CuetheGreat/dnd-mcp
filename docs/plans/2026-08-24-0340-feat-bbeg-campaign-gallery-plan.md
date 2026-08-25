---
title: "feat: Add BBEG and campaign-seed galleries"
created_at: "2026-08-24T03:40:36-04:00"
type: feat
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
---

# feat: Add BBEG and campaign-seed galleries

## Goal Capsule

- **Objective:** Let a DM or MCP client browse reusable BBEGs and begin varied campaigns from authored premises, with the option to pair any gallery BBEG with a selected premise.
- **Means:** Add read-only BBEG and seed-gallery data, compose selected lore into existing `CampaignOptions`, and expose the gallery through the MCP server. (KTD1, KTD2, KTD3)
- **Authority:** The supplied BBEG roster, calamity treatment, hooks, references, and override behavior are the source of truth.
- **Execution profile:** Implement and validate locally. Do not alter live `data/campaign.json` except during the requested manual smoke test.
- **Stop conditions:** Stop if a required lore reference is absent, a data schema cannot express an agreed BBEG, or the compiled MCP server cannot load its committed content files.

---

## Product Contract

### Summary

Replace the single campaign premise with a gallery of ten campaign seeds and a reusable BBEG gallery. Each chosen seed composes its summary and starting locations with its default BBEG, or with an unrestricted BBEG override, into the current campaign model.

### Problem Frame

The server has one fixed premise and no first-class BBEG library. It cannot offer replayable campaign setups or expose antagonist preparation material independently of a campaign.

### Key Decisions

- **Ten BBEGs include two calamities.** (session-settled: user-directed — chosen over replacing part of the original eight: preserve character-villain variety while adding impersonal catastrophe threats.) Governs R1, R2.
- **A selected seed may use any gallery BBEG.** The gallery is intentionally mix-and-matchable; no compatibility taxonomy is introduced. Governs R3, R4.

### Requirements

- R1. The lore library provides ten named BBEG records with antagonist identity, motivation or calamity nature, mechanical reference, hook, supporting cast, locations, and ordered escalation stages.
- R2. The gallery includes the eight agreed character villains plus The Withering and The Deep That Waits, with `Silence from the Deep` available as the latter's quest hook.
- R3. The campaign-seed gallery provides ten stable IDs, teasers, summaries, starting locations, and default BBEG references.
- R4. Loading a seed creates valid existing campaign NPC, quest, and location records from the seed and its selected BBEG without modifying the `Campaign` model.
- R5. MCP clients can list and find BBEGs, list campaign seeds, and start a campaign from a selected seed with an optional BBEG override.
- R6. Omitting `seedId` starts a blank campaign. An override without a seed is rejected rather than silently ignored.
- R7. User-facing documentation describes the gallery workflow and the changed `start_campaign` default.

### Acceptance Examples

- AE1. A client lists campaign seeds, selects one ID, and starts a campaign whose active NPC roster includes that seed's default BBEG and minions.
- AE2. A client starts the same seed with another gallery BBEG and receives the override's NPC, hook, escalation notes, and tied locations instead of the default BBEG's material.
- AE3. A client passes neither `seedId` nor an override and receives a blank campaign; a client passes only `bbegOverride` and receives a clear error before campaign state is written.

### Scope Boundaries

- In scope: read-only authored data, deterministic campaign-start composition, MCP discovery and selection tools, test coverage, and README updates.
- Out of scope: changing `Campaign` types, saving gallery items during play, BBEG/seed compatibility tags, a seed-preview tool, and remediation of the pre-existing npm package omission of root JSON/lore assets.

### Deferred to Follow-Up Work

- Package static lore and campaign seed assets with the published `dist` package.
- Add a dedicated SRD `vampire` asset if `find_monster("vampire")` must be supported. The BBEG gallery can retain the agreed `vampire` reference because seed composition does not resolve stat blocks.

---

## Planning Contract

### Key Technical Decisions

- KTD1. **Keep BBEGs in `lore.ts` and `lore/bbegs.json`.** Extend the current pure per-file lookup pattern, so MCP transport code remains isolated in `src/index.ts`.
- KTD2. **Use a metadata-only seed file and compose on load.** Each seed stores `id`, `teaser`, `currentSummary`, `startingLocations`, and `bbeg`; `src/campaignSeed.ts` resolves references with the existing lore lookup functions.
- KTD3. **Make override selection unrestricted and explicit.** `bbegOverride` is valid only with `seedId`; seed IDs use exact stable kebab-case matching, while BBEG names retain the lore library's trimmed, case-insensitive lookup behavior.
- KTD4. **Emit one active quest with labeled narrative context.** Compose the selected hook's description and notes with the BBEG's true goal and escalation stages in that order. Map the BBEG to the first NPC, then its minions; map seed locations before BBEG-tied locations; de-duplicate each list by normalized name.
- KTD5. **Represent Thalos Grimm's initial encounter as `mage`.** His transition to `lich` belongs in ordered escalation prose because the existing NPC contract has one optional `statBlock` field.

### High-Level Technical Design

```mermaid
flowchart TB
  Client[MCP client] --> Browse[list_bbegs / find_bbeg / list_campaign_seeds]
  Client --> Start[start_campaign with seedId and optional bbegOverride]
  Start --> Seed[campaign-seeds.json]
  Start --> Compose[src/campaignSeed.ts]
  Compose --> Lore[lore.ts lookups]
  Lore --> BBEGs[lore/bbegs.json]
  Lore --> Supporting[lore NPCs, locations, and quest hooks]
  Compose --> Options[Existing CampaignOptions shape]
  Options --> Store[data/campaign.json]
```

### Seed Catalogue

| Seed ID | Default BBEG | Premise focus |
| --- | --- | --- |
| `blackthorn-secret` | Lord Varnas Kell | Gothic political mystery |
| `debt-of-iron` | Ashkar Vell | Urban social deduction |
| `cultists-captive` | Thalos Grimm | Horror and dungeon crawl |
| `puppet-council` | The Whisper | Investigation and heist |
| `warbands-united` | Grash Ironjaw | War and tactical conflict |
| `cracked-spire` | Archmage Voltaire Sennes | Arcane mystery |
| `gallowmere-bargain` | Grizelda of the Fen | Folk horror |
| `marrow-court` | Duchess Isolde Marrow | Court intrigue |
| `unraveling` | The Withering | Spreading calamity |
| `silence-from-the-deep` | The Deep That Waits | Ancient waking calamity |

### Risks and Mitigations

- Authored references can drift. Add corpus-level tests that resolve every BBEG relationship and every seed default/location reference.
- Campaign creation is persistent and single-active. Validate seed and override inputs before constructing or saving a campaign, while retaining the current already-exists guard as the first check.
- `"Two-Coin" Nadia` is quoted in the existing NPC roster. Use that exact string in BBEG data.
- `start_campaign` changes from seed-by-default to blank-by-default. Update its description and README, and pin both paths in tests and smoke verification.

---

## Implementation Units

### U1. Add the BBEG lore contract and authored gallery

- **Goal:** Make all ten reusable antagonists queryable as first-class lore.
- **Requirements:** R1, R2.
- **Dependencies:** None.
- **Files:** `src/lore.ts`, `lore/bbegs.json`, `lore/quests.json`, `src/lore.test.ts`.
- **Approach:** Add `LoreBBEG` with the agreed fields and optional `archetype: "villain" | "calamity"`; document how calamity disposition and empty minion lists differ from personal villains. Add `listBBEGs` and `findBBEG` through the existing JSON loader and name matcher. Author all ten detailed records, preserve exact existing lore names, add `Silence from the Deep`, and use the ordered escalation lists as the calamities' proxy-antagonist structure.
- **Patterns to follow:** `LoreNPC`, `listNPCs`, and `findByName` in `src/lore.ts`; the existing lore lookup tests.
- **Test scenarios:**
  - Listing BBEGs returns nonempty records with the required shared fields and both archetype kinds.
  - Finding `Lord Varnas Kell` succeeds with differently cased and padded input.
  - Finding an unknown BBEG throws the established not-found error.
  - Every BBEG resolves its hook, minions, and tied locations through existing lore lookups.
- **Verification:** The BBEG loader and lore tests establish that the new corpus is structurally complete and internally referentially valid.

### U2. Replace the singular premise with the seed gallery and composition boundary

- **Goal:** Convert selected gallery metadata into valid `CampaignOptions` without modifying campaign state.
- **Requirements:** R3, R4.
- **Dependencies:** U1.
- **Files:** `campaign-seed.json` (remove by rename), `campaign-seeds.json`, `src/campaignSeed.ts`, `src/campaignSeed.test.ts`.
- **Approach:** Replace the root object with the ten-row seed array in `campaign-seeds.json`. Provide `listCampaignSeeds` with `{ id, teaser }` results and `loadCampaignSeed(id, bbegOverride?)` that resolves the default or override BBEG, composes one active quest, maps the BBEG to an NPC, and brings in minions and locations in KTD4 order. Reject unknown seed IDs and duplicate seed IDs, and preserve source-order de-duplication by normalized name.
- **Patterns to follow:** The file-relative JSON resolution in the current `src/campaignSeed.ts` and `CampaignOptions` shapes from `src/campaign.ts`.
- **Test scenarios:**
  - Listing seeds returns all ten stable IDs with teasers and no full campaign payload.
  - Loading a known seed yields a summary, one active quest with ordered labeled narrative context, the default BBEG and minions, and resolved locations.
  - Loading a seed with a BBEG override replaces default BBEG-derived NPC, quest, and tied-location content.
  - An unknown seed ID throws; an unknown override throws; duplicate references compose only once per NPC/location name.
  - Every gallery seed resolves its default BBEG and all starting locations.
- **Verification:** Composition tests prove that reusable metadata becomes a valid campaign start payload and never persists it.

### U3. Expose BBEG and seed selection through MCP tooling

- **Goal:** Give MCP clients discovery and campaign-start controls for the new gallery.
- **Requirements:** R5, R6.
- **Dependencies:** U1, U2.
- **Files:** `src/index.ts`.
- **Approach:** Import BBEG and seed-gallery functions, register `list_bbegs`, `find_bbeg`, and `list_campaign_seeds` beside the existing lore tools, and describe BBEG content as GM preparation material. Replace `useSeed` with optional `seedId` and `bbegOverride`. Keep `campaignExists()` as the first guard, reject standalone overrides before building a campaign, pass selected values to the composition boundary, and use `{}` only when neither selection is supplied.
- **Patterns to follow:** Existing `server.registerTool` schemas and JSON text responses in the lore and campaign blocks of `src/index.ts`.
- **Test scenarios:**
  - The schema accepts a selected seed with and without an override and forwards the resulting payload to campaign creation.
  - Omitted `seedId` produces a blank campaign payload.
  - A standalone override, unknown seed, or unknown BBEG fails before a campaign is saved.
  - A campaign that already exists still returns the existing error before seed validation.
- **Verification:** Manual MCP smoke checks cover each browse tool and both default/override campaign starts with a clean campaign store.

### U4. Document the gallery-first campaign workflow

- **Goal:** Align public server guidance with the new lore and startup contract.
- **Requirements:** R7.
- **Dependencies:** U3.
- **Files:** `README.md`.
- **Approach:** Expand the lore section with BBEG browsing and the campaign section with seed listing, `seedId`, optional override, and blank-by-default behavior. Keep the distinction between reusable hand-authored lore and live campaign state.
- **Patterns to follow:** The existing concise tool-family inventory in `README.md`.
- **Test expectation:** None — documentation-only change; verify the names and behavior match the registered MCP tool descriptions.
- **Verification:** README examples and terms agree with `src/index.ts` and the seed gallery.

---

## Verification Contract

| Scope | Evidence |
| --- | --- |
| Lore contract | `node --import tsx --test src/lore.test.ts` passes. |
| Seed composition | `node --import tsx --test src/campaignSeed.test.ts` passes. |
| Type safety | `npm run build` completes without TypeScript errors. |
| Regression suite | `npm test` passes using the repository's serial test configuration. |
| MCP behavior | With a clean campaign store, use `npm run dev` to call BBEG browse/find, seed listing, seeded startup, overridden startup, and invalid selection paths; confirm failed selection leaves no campaign persisted. |

---

## Definition of Done

- All ten BBEGs and all ten campaign seeds are committed as valid authored JSON.
- Each BBEG and seed reference resolves, and campaign composition has stable ordering with no duplicate NPCs or locations.
- MCP clients can discover BBEGs and seed teasers, select a seed, and use any BBEG override with clear error behavior.
- The changed blank-by-default behavior and override precondition are documented and verified.
- Targeted tests, the full test suite, build, and manual MCP smoke checks pass.
- No unrelated lore edits, package-asset changes, or speculative compatibility system is included in the implementation diff.

## Appendix

### Research Notes

- `src/lore.ts` already provides the appropriate pure read-only data boundary and case-insensitive display-name lookup.
- `src/campaignSeed.ts` is the correct composition boundary; `src/index.ts` should stay thin MCP wiring.
- `CampaignOptions` already contains all required target shapes, so no `src/campaign.ts` type change is needed.
- Existing source lore currently has the named NPCs, locations, and hooks required by the plan except for the intentionally new `Silence from the Deep`.
