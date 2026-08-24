/** Read-only lookup of the hand-authored campaign premise (see campaign-seed.json). No MCP/transport imports, no network access. */

import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import type { CampaignOptions } from "./campaign.js"

const seedFile = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../campaign-seed.json",
)

export function loadCampaignSeed(): Omit<CampaignOptions, "name"> {
  if (!fs.existsSync(seedFile)) {
    throw new Error("No campaign-seed.json found at the project root.")
  }
  return JSON.parse(fs.readFileSync(seedFile, "utf-8"))
}
