/** File-backed persistence for the single active Campaign. No name/lookup key -- there's only ever one. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { atomicWriteFileSync } from "./atomicWrite.js"
import { Campaign, type CampaignOptions } from "./campaign.js"

const campaignFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/campaign.json",
)

export function exists(): boolean {
  return fs.existsSync(campaignFile)
}

export function save(campaign: Campaign): void {
  fs.mkdirSync(path.dirname(campaignFile), { recursive: true })
  atomicWriteFileSync(campaignFile, JSON.stringify(campaign, null, 2))
}

export function load(): Campaign {
  if (!exists()) {
    throw new Error("No campaign found. Start one with start_campaign.")
  }
  const file = fs.readFileSync(campaignFile, "utf-8")
  const json = JSON.parse(file) as CampaignOptions
  return Campaign.fromJSON(json)
}

export function deleteStore(): void {
  if (!exists()) {
    throw new Error("No campaign found. Start one with start_campaign.")
  }
  fs.unlinkSync(campaignFile)
}