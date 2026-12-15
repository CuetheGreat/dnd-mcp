import "./testDataDir.js"
import { describe, test } from "node:test"
import assert from "node:assert/strict"
import fs from "fs"
import path from "path"
import { dataDir } from "./paths.js"
import { Campaign } from "./campaign.js"
import { save as saveCampaign } from "./campaignStore.js"
import { buildCharacterFromSRD } from "./characterBuilder.js"
import { Character } from "./character.js"
import { exists, listCharacters, save } from "./characterStore.js"
import { generateCompanion } from "./party.js"

describe("generateCompanion", () => {
  test("rolls a companion unlike the party, with a persona, and adds it to the party", () => {
    save(new Character({
      ...buildCharacterFromSRD({
        name: "Hero", species: "Human", class: "Fighter", background: "Soldier",
        abilityScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
        abilityScoreIncrease: { str: 2, con: 1 }, skillProficiencies: ["Perception", "Survival"],
        backgroundToolChoice: "Gaming Set, Dice", classEquipmentChoice: "A", backgroundEquipmentChoice: "A",
      }),
      isPlayerCharacter: true,
    }))
    const campaign = new Campaign({ name: "Companion Test" })
    campaign.addPartyMember("Hero")
    saveCampaign(campaign)

    for (let i = 0; i < 5; i++) {
      const { character, formerOccupation } = generateCompanion(campaign)
      assert.notEqual(character.characterClass, "Fighter")
      assert.notEqual(character.race, "Human")
      assert.match(character.persona!.quirks!, /, but .+\. Looks: /)
      assert.match(character.persona!.quirks!, /Under pressure -- attacked: .+; flattered: /)
      assert.match(character.persona!.motivation!, /\((idle wish|steady|driven|obsessed):/)
      assert.ok(formerOccupation)
      assert.ok(exists(character.name))
      assert.ok(campaign.partyMembers.includes(character.name))
    }
  })

  test("builds at the given level, with a subclass, spells for a caster, and masteries for a martial class", () => {
    for (let i = 0; i < 6; i++) {
      const { character } = generateCompanion(null, 3)
      assert.equal(character.level, 3)
      assert.ok(character.xp >= 900)
      assert.ok(character.subclass, `${character.characterClass} has no subclass`)
      if (["Fighter", "Barbarian", "Rogue", "Ranger", "Paladin"].includes(character.characterClass!)) assert.ok(character.weaponMasteries.length >= 2)
      if (["Wizard", "Sorcerer", "Cleric", "Druid", "Bard", "Warlock"].includes(character.characterClass!)) assert.ok(character.spells.length >= 4)
    }
  })

  test("a failed party save removes the new companion again", () => {
    const campaign = new Campaign({ name: "Broken" })
    // Its save target is a non-empty folder, so the rename onto it fails.
    const target = path.join(dataDir, "campaigns", "broken.json")
    fs.mkdirSync(target, { recursive: true })
    fs.writeFileSync(path.join(target, "keep"), "")
    const before = listCharacters().characters.length
    assert.throws(() => generateCompanion(campaign))
    assert.equal(listCharacters().characters.length, before)
  })
})
