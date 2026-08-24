export interface Combatant {
  name: string
  ac: number
  hp: number
  maxHp: number
  initiative: number
  isPersistedCharacter: boolean
  xp: number
}

export class Encounter {
  combatants: Combatant[]
  turnIndex: number
  round: number

  constructor(combatants: Combatant[]) {
    this.combatants = [...combatants].sort(
      (a, b) => b.initiative - a.initiative,
    )
    this.turnIndex = 0
    this.round = 1
  }

  /** Returns the combatants sorted by initiative, descending. */
  getInitiativeOrder(): Combatant[] {
    return [...this.combatants].sort((a, b) => b.initiative - a.initiative)
  }

  getCurrentTurn(): Combatant {
    let turn = this.turnIndex % this.combatants.length
    return this.combatants[turn]
  }

  nextTurn(): Combatant {
    this.turnIndex++
    if (this.turnIndex % this.combatants.length === 0) {
      this.round++
    }
    return this.getCurrentTurn()
  }

  applyDamage(targetName: string, damage: number): Combatant {
    const target = this.combatants.find(c => c.name === targetName)
    if (!target) {
      throw new Error(`Combatant "${targetName}" not found.`)
    }
    target.hp = Math.max(0, target.hp - damage)
    return target
  }

  heal(targetName: string, amount: number): Combatant {
    const target = this.combatants.find(c => c.name === targetName)
    if (!target) {
      throw new Error(`Combatant "${targetName}" not found.`)
    }
    target.hp = Math.min(target.maxHp, target.hp + amount)

    return target
  }

  totalXPEarned(): number {
    return this.combatants
      .filter(c => c.hp <= 0)
      .reduce((total, c) => total + c.xp, 0)
  }
}
