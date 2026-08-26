import fs from "fs"

/**
 * Writes data to a temp file in the same directory, then renames it over the real path --
 * rename() is atomic on POSIX, so a reader never sees a missing or partially-written file.
 */
export function atomicWriteFileSync(filePath: string, data: string): void {
  const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`
  fs.writeFileSync(tmpPath, data)
  fs.renameSync(tmpPath, filePath)
}
