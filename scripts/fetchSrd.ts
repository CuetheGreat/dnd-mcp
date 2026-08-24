/**
 * One-time developer script: fetches monster/equipment/magic-item data from the
 * public D&D 5e SRD API (dnd5eapi.co) and writes it to srd/<category>/<index>.json.
 * Not run at server runtime -- re-run manually (`npm run fetch-srd`) to resync.
 */
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const BASE_URL = "https://www.dnd5eapi.co/api/2014"
const CATEGORIES = ["monsters", "equipment", "magic-items"] as const

const srdDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../srd",
)

interface ListEntry {
  index: string
  name: string
  url: string
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Request to ${url} failed: ${response.status} ${response.statusText}`)
  }
  return response.json()
}

async function fetchCategory(category: string): Promise<void> {
  const { results } = (await fetchJson(`${BASE_URL}/${category}`)) as {
    results: ListEntry[]
  }

  const categoryDir = path.join(srdDir, category)
  fs.mkdirSync(categoryDir, { recursive: true })

  console.log(`Fetching ${results.length} ${category}...`)
  for (const entry of results) {
    const detail = await fetchJson(`${BASE_URL}/${category}/${entry.index}`)
    fs.writeFileSync(
      path.join(categoryDir, `${entry.index}.json`),
      JSON.stringify(detail, null, 2),
    )
  }
  console.log(`Wrote ${results.length} ${category} to ${categoryDir}`)
}

for (const category of CATEGORIES) {
  await fetchCategory(category)
}
