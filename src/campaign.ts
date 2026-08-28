/** A stateful record of a single, ongoing campaign's narrative state. No MCP/transport imports. */

export interface Quest {
  name: string
  status: "active" | "completed" | "failed"
  notes: string
  /**
   * Ordered stages describing how this quest's threat escalates if left unchecked -- for a
   * BBEG-driven quest, the same list `loadCampaignSeed` already bakes into `notes` as static text
   * (see campaignSeed.ts), carried here too so live progress through it can actually be tracked.
   * Optional -- most quests have no escalation arc.
   */
  escalationStages?: string[]
  /** 1-indexed position in `escalationStages` the campaign has actually reached. Meaningless without `escalationStages`; `updateQuest` rejects a value outside that array's range. */
  escalationStage?: number
}

export interface NPC {
  name: string
  description: string
  disposition: string
  lastSeen?: string
  /** An SRD monster index (see srd.ts), carried over if this NPC came from lore.ts. */
  statBlock?: string
  /**
   * Present if this NPC is a vendor. Stock is infinite/always-available -- buying via buy_item
   * never decrements this list, matching how NPCs elsewhere in this codebase are reusable
   * templates rather than tracking a depleting resource.
   */
  shop?: { itemName: string; price: number }[]
}

export interface Location {
  name: string
  description: string
  notes?: string
}

export interface LogEntry {
  /** Set by addLogEntry itself -- never caller-supplied, so log ordering stays trustworthy. */
  timestamp: string
  text: string
}

export interface CampaignOptions {
  name: string
  /** Defaults to "". The one thing worth reading first when picking a session back up. */
  currentSummary?: string
  quests?: Quest[]
  npcs?: NPC[]
  locations?: Location[]
  log?: LogEntry[]
  /** Names of Characters (see character.ts) traveling as the party -- companions get a `persona` set. Defaults to []. */
  partyMembers?: string[]
}

export class Campaign {
  name: string
  currentSummary: string
  quests: Quest[]
  npcs: NPC[]
  locations: Location[]
  log: LogEntry[]
  partyMembers: string[]

  constructor(options: CampaignOptions) {
    if (options.name.trim() === "") {
      throw new Error("Campaign name can't be empty.")
    }

    this.name = options.name
    this.currentSummary = options.currentSummary ?? ""
    this.quests = options.quests ?? []
    this.npcs = options.npcs ?? []
    this.locations = options.locations ?? []
    this.log = options.log ?? []
    this.partyMembers = options.partyMembers ?? []
  }

  /** Overwrites the current "where we are" summary -- not accumulated, replaced each time. */
  setSummary(text: string): void {
    this.currentSummary = text
  }

  /** Appends a timestamped entry to the campaign's history. */
  addLogEntry(text: string): LogEntry {
    const entry: LogEntry = { timestamp: new Date().toISOString(), text }
    this.log.push(entry)
    return entry
  }

  addQuest(quest: Quest): void {
    if (this.quests.some(q => q.name === quest.name)) {
      throw new Error(`Quest "${quest.name}" already exists. Use updateQuest instead.`)
    }
    this.quests.push(quest)
  }

  updateQuest(name: string, updates: Partial<Omit<Quest, "name">>): Quest {
    const quest = this.quests.find(q => q.name === name)
    if (!quest) {
      throw new Error(`Quest "${name}" not found.`)
    }
    const defined = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined),
    )
    const merged = { ...quest, ...defined } as Quest
    if (merged.escalationStage !== undefined) {
      const stageCount = merged.escalationStages?.length ?? 0
      if (stageCount === 0 || merged.escalationStage < 1 || merged.escalationStage > stageCount) {
        throw new Error(
          `escalationStage ${merged.escalationStage} is out of range for "${name}"'s ${stageCount} escalation stages.`,
        )
      }
    }
    Object.assign(quest, defined)
    return quest
  }

  removeQuest(name: string): void {
    const index = this.quests.findIndex(q => q.name === name)
    if (index === -1) {
      throw new Error(`Quest "${name}" not found.`)
    }
    this.quests.splice(index, 1)
  }

  addNPC(npc: NPC): void {
    if (this.npcs.some(n => n.name === npc.name)) {
      throw new Error(`NPC "${npc.name}" already exists. Use updateNPC instead.`)
    }
    this.npcs.push(npc)
  }

  updateNPC(name: string, updates: Partial<Omit<NPC, "name">>): NPC {
    const npc = this.npcs.find(n => n.name === name)
    if (!npc) {
      throw new Error(`NPC "${name}" not found.`)
    }
    // Only apply keys with defined values -- an explicit `undefined` (e.g. an
    // untouched optional field from a tool call) must not blank out an existing value.
    const defined = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined),
    )
    Object.assign(npc, defined)
    return npc
  }

  removeNPC(name: string): void {
    const index = this.npcs.findIndex(n => n.name === name)
    if (index === -1) {
      throw new Error(`NPC "${name}" not found.`)
    }
    this.npcs.splice(index, 1)
  }

  addLocation(location: Location): void {
    if (this.locations.some(l => l.name === location.name)) {
      throw new Error(`Location "${location.name}" already exists. Use updateLocation instead.`)
    }
    this.locations.push(location)
  }

  updateLocation(name: string, updates: Partial<Omit<Location, "name">>): Location {
    const location = this.locations.find(l => l.name === name)
    if (!location) {
      throw new Error(`Location "${name}" not found.`)
    }
    const defined = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined),
    )
    Object.assign(location, defined)
    return location
  }

  removeLocation(name: string): void {
    const index = this.locations.findIndex(l => l.name === name)
    if (index === -1) {
      throw new Error(`Location "${name}" not found.`)
    }
    this.locations.splice(index, 1)
  }

  /**
   * Discards all but the most recent keepLastN log entries. Never automatic -- the AI/DM decides
   * when to call this, ideally after capturing what matters in currentSummary via setSummary, so
   * nothing important is lost silently.
   */
  trimLog(keepLastN: number): { removed: number; remaining: number } {
    if (keepLastN < 0) {
      throw new Error(`keepLastN can't be negative, got ${keepLastN}.`)
    }
    const removed = Math.max(0, this.log.length - keepLastN)
    // slice(-0) is slice(0) (the whole array) in JS, not [] -- keepLastN: 0 needs its own case.
    this.log = keepLastN === 0 ? [] : this.log.slice(-keepLastN)
    return { removed, remaining: this.log.length }
  }

  /** Adds a character (by name) to the traveling party. Throws if already listed -- catches an accidental double-add. */
  addPartyMember(name: string): void {
    if (this.partyMembers.includes(name)) {
      throw new Error(`"${name}" is already in the party.`)
    }
    this.partyMembers.push(name)
  }

  /** Removes a character (by name) from the traveling party. Throws if not listed. */
  removePartyMember(name: string): void {
    const index = this.partyMembers.indexOf(name)
    if (index === -1) {
      throw new Error(`"${name}" is not in the party.`)
    }
    this.partyMembers.splice(index, 1)
  }

  static fromJSON(json: CampaignOptions): Campaign {
    return new Campaign(json)
  }

  toJSON(): CampaignOptions {
    return {
      name: this.name,
      currentSummary: this.currentSummary,
      quests: this.quests,
      npcs: this.npcs,
      locations: this.locations,
      log: this.log,
      partyMembers: this.partyMembers,
    }
  }
}
