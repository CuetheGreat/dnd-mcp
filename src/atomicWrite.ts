import fs from "fs"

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
