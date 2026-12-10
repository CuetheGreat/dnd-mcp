import { describe, test, before, beforeEach, afterEach, mock } from "node:test"
import assert from "node:assert/strict"
import fs from "fs"
import os from "os"
import path from "path"

// dataDir is read once at import and static imports run first, so point it at a throwaway folder
// before loading anything that reads it. These tests never touch the real data/.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dnd-homebrew-"))
process.env.DND_MCP_DATA_DIR = tmp

const { addHomebrew, removeHomebrew } = await import("./homebrew.js")
const srd = await import("./srd.js")
const srd2024 = await import("./srd2024.js")
const { srdLookup } = await import("./catalog.js")
const { startEncounter, encounterAttack, assertMonsterNotInEncounter } = await import("./encounterService.js")
const { lootCreature } = await import("./loot.js")
const { rollEncounter } = await import("./randomTables.js")
const { Campaign } = await import("./campaign.js")
const campaignStore = await import("./campaignStore.js")

/** The Candle Golem from a Pinterest homebrew page (credit Noblecrumpet), transcribed. */
function candleGolem(overrides: Record<string, unknown> = {}) {
  return {
    name: "Candle Golem",
    size: "Large",
    type: "construct",
    alignment: "unaligned",
    armor_class: [{ type: "natural", value: 16 }],
    hit_points: 104,
    hit_dice: "11d10",
    speed: { walk: "20 ft." },
    strength: 20, dexterity: 9, constitution: 18, intelligence: 3, wisdom: 8, charisma: 1,
    challenge_rating: 8,
    xp: 3900,
    damage_immunities: ["fire", "poison", "psychic", "bludgeoning, piercing, and slashing from nonmagical weapons that aren't adamantine"],
    condition_immunities: [{ name: "Charmed" }, { name: "Exhaustion" }, { name: "Frightened" }, { name: "Paralyzed" }, { name: "Petrified" }, { name: "Poisoned" }],
    senses: { darkvision: "60 ft.", passive_perception: 9 },
    languages: "understands the languages of its creator but can't speak",
    special_abilities: [{ name: "Candleborn", desc: "If the golem would take fire damage, it instead heals..." }],
    actions: [
      { name: "Multiattack", desc: "The golem makes two slam attacks.", multiattack_type: "actions", actions: [{ action_name: "Slam", count: "2", type: "melee" }] },
      {
        name: "Slam",
        desc: "Melee Weapon Attack: +7 to hit, reach 5 ft., one target. Hit: 16 (2d10 + 5) bludgeoning damage and 4 (1d8) fire damage.",
        attack_bonus: 7,
        damage: [
          { damage_dice: "2d10+5", damage_type: { name: "Bludgeoning" } },
          { damage_dice: "1d8", damage_type: { name: "Fire" } },
        ],
      },
      {
        name: "Cone of Fire",
        desc: "Each creature in a 30-foot cone must make a DC 16 Dexterity saving throw, taking 22 (5d8) fire damage on a failed save, or half as much damage on a successful one.",
        dc: { dc_type: { name: "DEX" }, dc_value: 16, success_type: "half" },
        damage: [{ damage_dice: "5d8", damage_type: { name: "Fire" } }],
        usage: { type: "recharge on roll", dice: "1d6", min_value: 5 },
      },
    ],
    ...overrides,
  }
}

const waxblade = {
  name: "Waxblade",
  equipment_category: { name: "Weapon" },
  weapon_category: "Martial",
  weapon_range: "Melee",
  desc: "A sword of hardened wax that never melts.",
  cost: { quantity: 40, unit: "gp" },
  damage: { damage_dice: "1d8", damage_type: { name: "Slashing" } },
  mastery: { name: "Topple", desc: "On a hit, the target makes a Constitution save or falls Prone." },
}

const emberCharm = { name: "Ember Charm", rarity: { name: "Uncommon" }, desc: "Warm to the touch." }

beforeEach(() => fs.rmSync(path.join(tmp, "homebrew"), { recursive: true, force: true }))

describe("adding homebrew", () => {
  test("the Candle Golem saves, and its stat block keeps every action detail", () => {
    addHomebrew("monster", candleGolem())
    const block = srd.monsterStatBlock(srd.findMonsterExact("Candle Golem"))
    assert.equal(block.ac, 16)
    assert.equal(block.hp, 104)
    const slam = block.actions.find(a => a.name === "Slam")!
    assert.equal(slam.toHit, 7)
    assert.deepEqual(slam.damage, ["2d10+5 bludgeoning", "1d8 fire"])
    const cone = block.actions.find(a => a.name === "Cone of Fire")!
    assert.deepEqual(cone.dc, { ability: "dex", value: 16, onSave: "half" })
    assert.equal(cone.usage, "recharge 5-6")
  })

  test("optional fields default to empty, so the stat block never meets a missing array", () => {
    const { proficiencies, senses, languages, special_abilities, ...bare } = candleGolem()
    void proficiencies, senses, languages, special_abilities
    addHomebrew("monster", { ...bare, damage_immunities: undefined, condition_immunities: undefined })
    const block = srd.monsterStatBlock(srd.findMonsterExact("Candle Golem"))
    assert.deepEqual(block.reactions, [])
    assert.deepEqual(block.conditionImmunities, [])
  })

  test("an SRD name is rejected, naming the SRD entry", () => {
    assert.throws(() => addHomebrew("monster", candleGolem({ name: "Stone Golem" })), /already an SRD monster/)
    assert.throws(() => addHomebrew("equipment", { ...waxblade, name: "Longsword" }), /already an SRD equipment/)
  })

  test("an SRD entry whose file isn't named after it is still refused", () => {
    assert.throws(() => addHomebrew("equipment", { ...waxblade, name: "Ball bearings (bag of 1,000)" }), /already an SRD equipment/)
  })

  test("a magic item can't take an SRD weapon or armor name", () => {
    assert.throws(() => addHomebrew("magic_item", { ...waxblade, name: "Longsword", rarity: { name: "Rare" } }), /already an SRD magic item/)
    assert.throws(() => addHomebrew("magic_item", { name: "Chain Mail", rarity: { name: "Rare" } }), /already an SRD magic item/)
  })

  test("a misread dice string is rejected with its field path, and nothing is saved", () => {
    const golem = candleGolem()
    golem.actions[1].damage![0].damage_dice = "2d1O+5"
    assert.throws(() => addHomebrew("monster", golem), /actions\.1\.damage\.0\.damage_dice: invalid dice notation "2d1O\+5"/)
    assert.equal(fs.existsSync(path.join(tmp, "homebrew", "monsters", "candle-golem.json")), false)
  })

  test("flat damage like the SRD's \"1 piercing\" is accepted; hit dice still need dice", () => {
    addHomebrew("equipment", { ...waxblade, name: "Wax Pin", damage: { damage_dice: "1", damage_type: { name: "Piercing" } } })
    assert.throws(() => addHomebrew("monster", candleGolem({ hit_dice: "104" })), /hit_dice: invalid dice notation/)
  })

  test("a saving_throws key is refused, pointing at proficiencies, where saves are read", () => {
    assert.throws(() => addHomebrew("monster", candleGolem({ saving_throws: { con: 6 } })), /saving_throws: put saves in proficiencies/)
  })

  test("one unreadable homebrew file is skipped instead of breaking lookups and lists", () => {
    addHomebrew("monster", candleGolem())
    fs.writeFileSync(path.join(tmp, "homebrew", "monsters", "broken.json"), '{"name": "Broken"')
    assert.ok(srd.listMonsters().some(m => m.name === "Candle Golem"))
    assert.equal((srd.findMonster("candle golm") as { name: string }).name, "Candle Golem")
  })

  test("out-of-range numbers are rejected with their field path", () => {
    assert.throws(() => addHomebrew("monster", candleGolem({ challenge_rating: -1 })), /challenge_rating:/)
    assert.throws(() => addHomebrew("monster", candleGolem({ armor_class: [{ value: 0 }] })), /armor_class\.0\.value:/)
    assert.throws(() => addHomebrew("monster", candleGolem({ strength: 31 })), /strength:/)
  })

  test("re-adding an existing name needs replace", () => {
    addHomebrew("monster", candleGolem())
    assert.throws(() => addHomebrew("monster", candleGolem({ hit_points: 120 })), /already exists/)
    assert.equal(addHomebrew("monster", candleGolem({ hit_points: 120 }), true).replaced, true)
    assert.equal((srd.findMonsterExact("Candle Golem") as { hit_points: number }).hit_points, 120)
  })

  test("a magic item needs a rarity and a weapon needs damage dice", () => {
    assert.throws(() => addHomebrew("magic_item", { name: "Ember Charm" }), /rarity/)
    const { damage, ...noDamage } = waxblade
    void damage
    assert.throws(() => addHomebrew("equipment", noDamage), /damage: a weapon needs damage dice/)
  })

  test("a weapon keeps its 2024 Weapon Mastery, and its lookup shows it", () => {
    addHomebrew("equipment", waxblade)
    const entry = srdLookup("weapon", "Waxblade", "2024") as { mastery: { name: string }; homebrew: boolean }
    assert.equal(entry.mastery.name, "Topple")
    assert.equal(entry.homebrew, true)
  })

  test("a name with no letters or digits is rejected", () => {
    assert.throws(() => addHomebrew("monster", candleGolem({ name: "!!!" })), /usable name/)
  })
})

describe("removing homebrew", () => {
  test("removes a saved entry, and refuses an unknown name", () => {
    addHomebrew("monster", candleGolem())
    removeHomebrew("monster", "Candle Golem")
    assert.throws(() => srd.findMonsterExact("Candle Golem"))
    assert.throws(() => removeHomebrew("monster", "Candle Golem"), /No homebrew monster/)
  })

  test("a monster in the active encounter can't be removed or replaced", () => {
    addHomebrew("monster", candleGolem())
    const encounter = startEncounter(null, [{ name: "Golem", modifier: 0, monster: "Candle Golem" }])
    assert.throws(() => assertMonsterNotInEncounter(encounter, "candle golem"), /in the active encounter/)
    assert.doesNotThrow(() => assertMonsterNotInEncounter(encounter, "Goblin"))
    assert.doesNotThrow(() => assertMonsterNotInEncounter(null, "Candle Golem"))
  })
})

describe("the SRD helpers serve homebrew", () => {
  before(() => fs.rmSync(path.join(tmp, "homebrew"), { recursive: true, force: true }))

  test("with no homebrew, lists match the cached SRD exactly", () => {
    assert.equal(srd.listMagicItems().length, 362)
    assert.equal(srd.listEquipment().length, 237)
    assert.equal(srd2024.listWeapons2024().length, 38)
    assert.equal(srd2024.listMagicItems2024().length, 874)
  })

  test("a homebrew monster is found, listed with its mark, and SRD names still win", () => {
    addHomebrew("monster", candleGolem())
    assert.equal((srd.findMonster("Candel Golem") as { name: string }).name, "Candle Golem")
    assert.deepEqual(srd.listMonsters().find(m => m.name === "Candle Golem"), { name: "Candle Golem", cr: 8, homebrew: true })
    assert.ok(srd.listMonsterXP().some(m => m.name === "Candle Golem"))
    assert.equal((srd.findMonster("goblin") as { name: string }).name, "Goblin")
    assert.equal((srdLookup("monster", "Candle Golem", "2014") as { name: string }).name, "Candle Golem")
  })

  test("homebrew items show up under both rulesets", () => {
    addHomebrew("magic_item", emberCharm)
    addHomebrew("equipment", waxblade)
    assert.deepEqual(srd.listMagicItems().find(i => i.name === "Ember Charm"), { name: "Ember Charm", rarity: "Uncommon", homebrew: true })
    assert.deepEqual(srd2024.listMagicItems2024().find(i => i.name === "Ember Charm"), { name: "Ember Charm", rarity: "Uncommon", homebrew: true })
    assert.ok(srd2024.listWeapons2024().includes("Waxblade"))
    assert.ok(srd2024.listEquipment2024().some(e => e.name === "Waxblade" && e.homebrew))
    assert.equal((srd2024.findMagicItem2024("Ember Charm") as { name: string }).name, "Ember Charm")
  })

  test("a weapon lookup only considers homebrew weapons", () => {
    addHomebrew("equipment", { name: "Waxplate", equipment_category: { name: "Armor" }, desc: "Wax armor." })
    const found = (() => {
      try {
        return (srd2024.findWeapon2024("Waxplate") as { name: string }).name
      } catch {
        return null
      }
    })()
    assert.notEqual(found, "Waxplate")
  })
})

describe("playing with homebrew", () => {
  test("a Candle Golem fight: 104 HP, AC 16, and Cone of Fire is a DC 16 Dex save", () => {
    addHomebrew("monster", candleGolem())
    const encounter = startEncounter(null, [
      { name: "Golem", modifier: 0, monster: "Candle Golem" },
      { name: "Bandit", modifier: 0, monster: "Bandit" },
    ])
    const golem = encounter.combatantNamed("Golem")
    assert.equal(golem.hp, 104)
    assert.equal(golem.ac, 16)
    const outcome = encounterAttack(encounter, { attacker: "Golem", target: "Bandit", action: "Cone of Fire" })
    assert.equal(outcome.save?.ability, "dex")
    assert.equal(outcome.save?.dc, 16)
    assert.equal(outcome.save?.onSave, "half")
    assert.ok(outcome.damageTotal >= 0 && outcome.damageTotal <= 40)
  })

  test("a homebrew monster drops the homebrew weapon its attack is named after", () => {
    addHomebrew("equipment", waxblade)
    addHomebrew("monster", candleGolem({
      name: "Wax Knight",
      type: "humanoid",
      actions: [{ name: "Waxblade", desc: "Melee Weapon Attack: +5 to hit. Hit: 1d8+3 slashing.", attack_bonus: 5, damage: [{ damage_dice: "1d8+3", damage_type: { name: "Slashing" } }] }],
    }))
    assert.ok(lootCreature(srd.findMonsterExact("Wax Knight")).items.some(i => i.name === "Waxblade"))
  })

  test("roll_encounter can pick a homebrew monster", () => {
    addHomebrew("monster", candleGolem({ type: "candlekin" }))
    assert.equal(rollEncounter([5, 5, 5, 5], { type: "candlekin", difficulty: "hard" }).monster, "Candle Golem")
  })

  test("a homebrew weapon with a cost sells for half", () => {
    addHomebrew("equipment", waxblade)
    assert.equal(srd.resaleValueInGold("Waxblade"), 20)
  })

  test("homebrew is shared across campaigns", () => {
    campaignStore.save(new Campaign({ name: "Homebrew Test A" }))
    addHomebrew("monster", candleGolem())
    campaignStore.save(new Campaign({ name: "Homebrew Test B" }))
    assert.equal(campaignStore.getActiveName(), "Homebrew Test B")
    assert.equal((srdLookup("monster", "Candle Golem") as { name: string }).name, "Candle Golem")
  })
})

describe("homebrew armor", () => {
  const aegis = { name: "Auric Aegis", rarity: { name: "Rare" }, equipment_category: { name: "Armor" }, armor_category: "Heavy", armor_class: { base: 19, dex_bonus: false }, desc: "Arcane plate." }

  test("a homebrew magic armor with armor_class is found as armor and sets AC when worn", async () => {
    const { Character } = await import("./character.js")
    const { refreshArmorClass } = await import("./characterBuilder.js")
    addHomebrew("magic_item", aegis)
    assert.equal((srdLookup("armor", "Auric Aegis") as { ac_display: string }).ac_display, "19")
    assert.ok(srd2024.listArmorNames2024().includes("Auric Aegis"))
    const wizard = new Character({ name: "Homebrew Armor Wizard", abilityScores: { str: 15, dex: 14, con: 12, int: 16, wis: 10, cha: 8 }, maxHP: 8, ac: 12, characterClass: "Wizard" })
    wizard.addItem({ name: "Auric Aegis", slot: "armor", equipped: true })
    refreshArmorClass(wizard, "Auric Aegis")
    assert.equal(wizard.ac, 19)
    wizard.unequipItem("Auric Aegis")
    refreshArmorClass(wizard, "Auric Aegis")
    assert.equal(wizard.ac, 12)
  })

  test("armor_class with a dex cap becomes the matching ac_display; a bad armor_class is refused", () => {
    addHomebrew("equipment", { name: "Wax Scale", equipment_category: { name: "Armor" }, armor_class: { base: 14, dex_bonus: true, max_bonus: 2 } })
    assert.equal((srd2024.findArmor2024("Wax Scale") as { ac_display: string }).ac_display, "14 + Dex modifier (max 2)")
    assert.throws(() => addHomebrew("equipment", { name: "Wax Mail", equipment_category: { name: "Armor" }, armor_class: { base: 16 } }), /dex_bonus/)
  })
})

describe("weapon attacks", () => {
  const hummingbird = {
    name: "Hummingbird",
    rarity: { name: "Artifact" },
    equipment_category: { name: "Weapon" },
    damage: { damage_dice: "1d8", damage_type: { name: "Piercing" } },
    extra_damage: [{ damage_dice: "5d10", damage_type: { name: "Thunder" } }],
    properties: [{ name: "Finesse" }],
  }
  afterEach(() => mock.restoreAll())

  test("weaponProfile reads SRD 2024 weapons and refuses a near-miss name", () => {
    assert.deepEqual(srd2024.weaponProfile("Rapier"), { name: "Rapier", damage: [{ dice: "1d8", type: "piercing" }], finesse: true, ranged: false })
    assert.equal(srd2024.weaponProfile("Longbow").ranged, true)
    assert.throws(() => srd2024.weaponProfile("Rapie"), /closest is "Rapier"/)
  })

  test("a homebrew magic weapon rolls its dice with DEX for finesse, plus its extra thunder damage, in a fight", async () => {
    const { Character } = await import("./character.js")
    const characterStore = await import("./characterStore.js")
    addHomebrew("magic_item", hummingbird)
    characterStore.save(new Character({ name: "Homebrew Weapon Duelist", abilityScores: { str: 10, dex: 18, con: 12, int: 10, wis: 10, cha: 10 }, maxHP: 30, ac: 15, characterClass: "Fighter" }))
    try {
      const encounter = startEncounter(null, [
        { name: "Homebrew Weapon Duelist", modifier: 0 },
        { name: "Dummy", modifier: 0, hp: 100, maxHp: 100, ac: 10 },
      ])
      mock.method(Math, "random", () => 0.5) // d20 11, d8 5, d10 6
      const outcome = encounterAttack(encounter, { attacker: "Homebrew Weapon Duelist", target: "Dummy", weapon: "Hummingbird" })
      assert.equal(outcome.damageTotal, 5 + 4 + 30) // 1d8 + DEX 4, then 5d10 thunder
      assert.equal(outcome.target.hp, 100 - 39)
      assert.match(outcome.line, /\(Hummingbird\).*\+ 30 .*thunder/)
    } finally {
      characterStore.deleteCharacter("Homebrew Weapon Duelist")
    }
  })
})
