/**
 * File-backed persistence for campaigns, keyed by slugified name (mirrors characterStore.ts's
 * one-file-per-name pattern) under data/campaigns/. Exactly one campaign is "active" at a time,
 * tracked by a small pointer file (data/active-campaign.json) -- exists()/load() resolve against
 * it so every existing zero-arg call site keeps working unchanged. save(campaign) always sets the
 * saved campaign active, since every existing call site round-trips a campaign it just loaded
 * (same name in, same name out); only start_campaign (new campaign) and switch_campaign (explicit
 * switch) have a visible effect on which campaign that is.
 *
 * A legacy single data/campaign.json (this store's only file before multi-campaign support) is
 * migrated automatically, exactly once, into this layout -- see migrateLegacyCampaignIfPresent().
 * The migration check runs from every read entry point (getActiveName/existsNamed/list), not just
 * exists()/load(), so no caller can observe a false "nothing exists" state while an unmigrated
 * legacy file is still sitting on disk (a caller that saw "no campaigns" and started a fresh one
 * under the same name would otherwise strand the real data permanently, since the active pointer
 * would already be set by the time migration was ever checked).
 */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { atomicWriteFileSync } from "./atomicWrite.js"
import { Campaign, type CampaignOptions } from "./campaign.js"

const dataDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data",
)
const campaignsDir = path.join(dataDir, "campaigns")
const activePointerFile = path.join(dataDir, "active-campaign.json")
const legacyCampaignFile = path.join(dataDir, "campaign.json")

interface ActivePointer {
  name: string
}

export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^\w\-]+/g, "")

  if (!slug) {
    throw new Error(`Campaign name "${name}" doesn't produce a usable slug`)
  }

  return slug
}

function campaignFilePath(name: string): string {
  return path.join(campaignsDir, `${slugify(name)}.json`)
}

/** Parses JSON from disk, rethrowing a clear, file-naming error instead of a raw SyntaxError -- a corrupt file should be diagnosable, not brick every campaign tool with an opaque parse error. */
function readJson<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, "utf-8")
  try {
    return JSON.parse(raw) as T
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`Failed to parse ${filePath} as JSON -- the file may be corrupted. (${message})`)
  }
}

function readActivePointer(): ActivePointer | null {
  if (!fs.existsSync(activePointerFile)) {
    return null
  }
  return readJson<ActivePointer>(activePointerFile)
}

function existsNamedRaw(name: string): boolean {
  return fs.existsSync(campaignFilePath(name))
}

function getActiveNameRaw(): string | null {
  return readActivePointer()?.name ?? null
}

export function setActive(name: string): void {
  fs.mkdirSync(dataDir, { recursive: true })
  atomicWriteFileSync(activePointerFile, JSON.stringify({ name }, null, 2))
}

function clearActive(): void {
  fs.rmSync(activePointerFile, { force: true })
}

/**
 * One-time migration of the pre-multi-campaign single data/campaign.json into the new per-name
 * store. Idempotent and cheap to call repeatedly (an fs.existsSync no-op once migrated). Refuses to
 * clobber an existing same-named campaign -- throws instead of silently overwriting, since silent
 * data loss is worse than a loud, rare conflict a human has to resolve manually (rename or delete
 * one of the two files).
 */
function migrateLegacyCampaignIfPresent(): void {
  if (!fs.existsSync(legacyCampaignFile)) {
    return
  }
  const campaign = Campaign.fromJSON(readJson<CampaignOptions>(legacyCampaignFile))
  if (existsNamedRaw(campaign.name)) {
    throw new Error(
      `Legacy data/campaign.json ("${campaign.name}") conflicts with an already-saved campaign of ` +
      "the same name. Rename or delete one of them manually (data/campaign.json, or the file under " +
      "data/campaigns/) to resolve.",
    )
  }
  fs.mkdirSync(campaignsDir, { recursive: true })
  atomicWriteFileSync(campaignFilePath(campaign.name), JSON.stringify(campaign, null, 2))
  if (!getActiveNameRaw()) {
    setActive(campaign.name)
  }
  fs.rmSync(legacyCampaignFile, { force: true })
}

export function getActiveName(): string | null {
  migrateLegacyCampaignIfPresent()
  return getActiveNameRaw()
}

export function existsNamed(name: string): boolean {
  migrateLegacyCampaignIfPresent()
  return existsNamedRaw(name)
}

export function loadNamed(name: string): Campaign {
  if (!existsNamed(name)) {
    throw new Error(`No campaign named "${name}" found.`)
  }
  return Campaign.fromJSON(readJson<CampaignOptions>(campaignFilePath(name)))
}

export function deleteNamed(name: string): void {
  if (!existsNamed(name)) {
    throw new Error(`No campaign named "${name}" found.`)
  }
  fs.unlinkSync(campaignFilePath(name))
  const active = getActiveNameRaw()
  if (active && slugify(active) === slugify(name)) {
    clearActive()
  }
}

/** Every saved campaign's name and current summary, for a roster listing. Doesn't indicate which is active -- see getActiveName(). */
export function list(): { name: string; currentSummary: string }[] {
  migrateLegacyCampaignIfPresent()
  fs.mkdirSync(campaignsDir, { recursive: true })
  return fs
    .readdirSync(campaignsDir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const json = readJson<CampaignOptions>(path.join(campaignsDir, file))
      return { name: json.name, currentSummary: json.currentSummary ?? "" }
    })
}

export function exists(): boolean {
  const name = getActiveName()
  return name !== null && existsNamed(name)
}

export function save(campaign: Campaign): void {
  fs.mkdirSync(campaignsDir, { recursive: true })
  atomicWriteFileSync(campaignFilePath(campaign.name), JSON.stringify(campaign, null, 2))
  setActive(campaign.name)
}

export function load(): Campaign {
  const name = getActiveName()
  if (!name || !existsNamed(name)) {
    throw new Error("No active campaign. Start one with start_campaign or switch_campaign.")
  }
  return loadNamed(name)
}
