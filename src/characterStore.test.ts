import { describe, test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Character } from "./character.js";
import { slugify, save, load, exists, loadOrThrow, deleteCharacter } from "./characterStore.js";

const charactersDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../data/characters",
);

// Only the character files this test file itself creates get deleted -- a blanket
// rmSync(charactersDir) would also wipe real, unrelated saved characters that happen to be
// sitting in data/characters/ (e.g. a character from an actual playthrough) when the suite runs.
const createdNames: string[] = [];

afterEach(() => {
  for (const name of createdNames) {
    fs.rmSync(path.join(charactersDir, `${slugify(name)}.json`), { force: true });
  }
  createdNames.length = 0;
});

function makeCharacter(name: string): Character {
  createdNames.push(name);
  return new Character({
    name,
    abilityScores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    maxHP: 10,
    ac: 10,
  });
}

describe("slugify", () => {
  test("lowercases and replaces whitespace with underscores", () => {
    assert.equal(slugify("Sir Reginald"), "sir_reginald");
  });

  test("is case-insensitive", () => {
    assert.equal(slugify("Grog"), slugify("GROG"));
  });

  test("strips path-traversal characters", () => {
    const slug = slugify("../../etc/passwd");
    assert.ok(!slug.includes("/"));
    assert.ok(!slug.includes(".."));
  });

  test("throws when the result would be empty", () => {
    assert.throws(() => slugify(""));
    assert.throws(() => slugify("山田"));
  });
});

describe("save / load", () => {
  test("round-trips a character through disk", () => {
    const character = makeCharacter("Grog");
    character.takeDamage(3);
    save(character);

    const restored = load("Grog");
    assert.ok(restored instanceof Character);
    assert.deepEqual(restored.toJSON(), character.toJSON());
  });

  test("load throws for a character that was never saved", () => {
    assert.throws(() => load("Nobody"));
  });

  test("save overwrites a previously saved character with the same name", () => {
    save(makeCharacter("Scanlan"));
    const updated = makeCharacter("Scanlan");
    updated.takeDamage(7);
    save(updated);

    assert.equal(load("Scanlan").hp, 3);
  });
});

describe("exists", () => {
  test("false before save, true after", () => {
    assert.equal(exists("Vax"), false);
    save(makeCharacter("Vax"));
    assert.equal(exists("Vax"), true);
  });
});

describe("loadOrThrow", () => {
  test("returns the character when it exists", () => {
    save(makeCharacter("Pike"));
    const character = loadOrThrow("Pike");
    assert.equal(character.name, "Pike");
  });

  test("throws a friendly error when it doesn't", () => {
    assert.throws(() => loadOrThrow("Nobody"), /does not exist/);
  });
});

describe("deleteCharacter", () => {
  test("removes an existing character", () => {
    save(makeCharacter("Keyleth"));
    assert.equal(exists("Keyleth"), true);

    deleteCharacter("Keyleth");
    assert.equal(exists("Keyleth"), false);
  });

  test("throws a friendly error for a character that doesn't exist", () => {
    assert.throws(() => deleteCharacter("Nobody"), /does not exist/);
  });
});
