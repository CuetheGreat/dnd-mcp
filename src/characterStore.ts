import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { slugifyName } from "./slug.js"
import { atomicWriteFileSync, readJson } from "./atomicWrite.js"
import { Character, type CharacterOptions } from "./character.js"

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
)

export function slugify(name: string): string {
  return slugifyName(name, "Character")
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

  return Character.fromJSON(readJson<CharacterOptions>(filePath))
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
      return Character.fromJSON(readJson<CharacterOptions>(path.join(charactersDir, file)))
    })
}

export function deleteCharacter(name: string): void {
  if (!exists(name)) {
    throw new Error(`Character "${name}" does not exist.`)
  }

  fs.unlinkSync(path.join(charactersDir, `${slugify(name)}.json`))
}
