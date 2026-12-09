import fs from "fs"
import path from "path"

/**
 * Writes data to a temp file in the same directory, then renames it over the real path --
 * rename() is atomic on POSIX, so a reader never sees a missing or partially-written file.
 */
/** Parses JSON from disk, rethrowing a clear, file-naming error instead of a raw SyntaxError -- a corrupt file should be diagnosable, not brick every tool that reads it with an opaque parse error. */
export function readJson<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, "utf-8")
  try {
    return JSON.parse(raw) as T
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`Failed to parse ${filePath} as JSON -- the file may be corrupted. (${message})`)
  }
}

export function atomicWriteFileSync(filePath: string, data: string): void {
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`
  try {
    fs.writeFileSync(tmpPath, data)
    fs.renameSync(tmpPath, filePath)
  } catch (err) {
    fs.rmSync(tmpPath, { force: true })
    throw err
  }
}

/**
 * Parses every .json file in `dir` (created if missing). A file that fails to parse is listed in
 * `skipped` with readJson's file-naming error instead of failing the whole listing, so one bad
 * save doesn't hide every other one.
 */
export function readAllJson<T>(dir: string): { items: T[]; skipped: string[] } {
  fs.mkdirSync(dir, { recursive: true })
  const items: T[] = []
  const skipped: string[] = []
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith(".json"))) {
    try {
      items.push(readJson<T>(path.join(dir, file)))
    } catch (err) {
      skipped.push(err instanceof Error ? err.message : String(err))
    }
  }
  return { items, skipped }
}
