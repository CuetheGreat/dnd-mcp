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
 * migrated automatically, exactly once, into this layout the first time exists()/load() resolves
 * with no active pointer set -- see migrateLegacyCampaignIfPresent().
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

function readActivePointer(): ActivePointer | null {
  if (!fs.existsSync(activePointerFile)) {
    return null
  }
  return JSON.parse(fs.readFileSync(activePointerFile, "utf-8")) as ActivePointer
}

export function getActiveName(): string | null {
  return readActivePointer()?.name ?? null
}

export function setActive(name: string): void {
  fs.mkdirSync(dataDir, { recursive: true })
  atomicWriteFileSync(activePointerFile, JSON.stringify({ name }, null, 2))
}

function clearActive(): void {
  fs.rmSync(activePointerFile, { force: true })
}

export function existsNamed(name: string): boolean {
  return fs.existsSync(campaignFilePath(name))
}

export function loadNamed(name: string): Campaign {
  if (!existsNamed(name)) {
    throw new Error(`No campaign named "${name}" found.`)
  }
  const file = fs.readFileSync(campaignFilePath(name), "utf-8")
  const json = JSON.parse(file) as CampaignOptions
  return Campaign.fromJSON(json)
}

export function deleteNamed(name: string): void {
  if (!existsNamed(name)) {
    throw new Error(`No campaign named "${name}" found.`)
  }
  fs.unlinkSync(campaignFilePath(name))
  if (getActiveName() === name) {
    clearActive()
  }
}

/** Every saved campaign's name and current summary, for a roster listing. Doesn't indicate which is active -- see getActiveName(). */
export function list(): { name: string; currentSummary: string }[] {
  fs.mkdirSync(campaignsDir, { recursive: true })
  return fs
    .readdirSync(campaignsDir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const json = JSON.parse(
        fs.readFileSync(path.join(campaignsDir, file), "utf-8"),
      ) as CampaignOptions
      return { name: json.name, currentSummary: json.currentSummary ?? "" }
    })
}

/**
 * One-time migration of the pre-multi-campaign single data/campaign.json into the new per-name
 * store, run lazily from exists()/load() when no active pointer is set yet. No-ops (returns false)
 * when there's no legacy file to migrate -- the common case for a fresh install or a repo that's
 * already migrated. Renames rather than copies the legacy file so a second call is naturally a
 * no-op (nothing left to migrate), rather than depending on a separate "have I migrated?" flag.
 */
function migrateLegacyCampaignIfPresent(): boolean {
  if (!fs.existsSync(legacyCampaignFile)) {
    return false
  }
  const file = fs.readFileSync(legacyCampaignFile, "utf-8")
  const json = JSON.parse(file) as CampaignOptions
  const campaign = Campaign.fromJSON(json)
  fs.mkdirSync(campaignsDir, { recursive: true })
  atomicWriteFileSync(campaignFilePath(campaign.name), JSON.stringify(campaign, null, 2))
  setActive(campaign.name)
  fs.rmSync(legacyCampaignFile, { force: true })
  return true
}

/** Resolves the active campaign's name, migrating a legacy data/campaign.json in first if that's the only campaign on disk. Null if there's genuinely no active campaign. */
function resolveActiveName(): string | null {
  const active = getActiveName()
  if (active) {
    return active
  }
  migrateLegacyCampaignIfPresent()
  return getActiveName()
}

export function exists(): boolean {
  const name = resolveActiveName()
  return name !== null && existsNamed(name)
}

export function save(campaign: Campaign): void {
  fs.mkdirSync(campaignsDir, { recursive: true })
  atomicWriteFileSync(campaignFilePath(campaign.name), JSON.stringify(campaign, null, 2))
  setActive(campaign.name)
}

export function load(): Campaign {
  const name = resolveActiveName()
  if (!name || !existsNamed(name)) {
    throw new Error("No active campaign. Start one with start_campaign or switch_campaign.")
  }
  return loadNamed(name)
}
