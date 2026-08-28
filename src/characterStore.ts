import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { atomicWriteFileSync } from "./atomicWrite.js"
import { Character, type CharacterOptions } from "./character.js"

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
)

export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^\w\-]+/g, "")

  if (!slug) {
    throw new Error(`Character name "${name}" doesn't produce a usable slug`)
  }

  return slug
}

export function save(character: Character): void {
  fs.mkdirSync(charactersDir, { recursive: true })
  atomicWriteFileSync(
    path.join(charactersDir, `${slugify(character.name)}.json`),
    JSON.stringify(character, null, 2),
  )
}

export function load(name: string): Character {
  const filePath = path.join(charactersDir, `${slugify(name)}.json`)
  if (!fs.existsSync(filePath)) {
    throw new Error(`Character file not found: ${filePath}`)
  }

  const file = fs.readFileSync(filePath, "utf-8")
  const json = JSON.parse(file) as CharacterOptions
  return Character.fromJSON(json)
}

export function exists(name: string): boolean {
  const filePath = path.join(charactersDir, `${slugify(name)}.json`)
  return fs.existsSync(filePath)
}

export function loadOrThrow(name: string): Character {
  if (!exists(name)) {
    throw new Error(`Character "${name}" does not exist.`)
  }

  return load(name)
}

/** Every saved character, loaded via Character.fromJSON like load() -- for a roster listing. */
export function listCharacters(): Character[] {
  fs.mkdirSync(charactersDir, { recursive: true })
  return fs
    .readdirSync(charactersDir)
    .filter(file => file.endsWith(".json"))
    .map(file => {
      const data = JSON.parse(
        fs.readFileSync(path.join(charactersDir, file), "utf-8"),
      ) as CharacterOptions
      return Character.fromJSON(data)
    })
}

export function deleteCharacter(name: string): void {
  if (!exists(name)) {
    throw new Error(`Character "${name}" does not exist.`)
  }

  fs.unlinkSync(path.join(charactersDir, `${slugify(name)}.json`))
}
