/** Recent MacGuffin picks across every campaign (data/mcguffin-history.json), so one-use rows don't repeat soon. */

import fs from "fs"
import path from "path"
import { atomicWriteFileSync, readJson } from "./atomicWrite.js"
import type { RecentPicks } from "./mcguffin.js"
import { dataDir } from "./paths.js"

const historyFile = () => path.join(dataDir, "mcguffin-history.json")

/** The saved recent picks; none yet (or an unreadable file) means nothing to skip. */
export function loadRecentPicks(): RecentPicks {
  if (!fs.existsSync(historyFile())) return {}
  try {
    return readJson<RecentPicks>(historyFile())
  } catch {
    // A damaged history only costs variety, never a roll: start over.
    return {}
  }
}

export function saveRecentPicks(recent: RecentPicks): void {
  fs.mkdirSync(dataDir, { recursive: true })
  atomicWriteFileSync(historyFile(), JSON.stringify(recent, null, 2))
}
