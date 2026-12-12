import { test } from "node:test"
import assert from "node:assert/strict"
import { Character } from "./character.js"
import { CompanionDispatchSession, type DispatchPacket } from "./companionDispatch.js"

function companion() {
  return new Character({ name: "Dispatch Test Kael", abilityScores: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, maxHP: 12, ac: 14,
    persona: { voice: "Short sentences", quirks: "Counts exits" } })
}
function reply(packet: DispatchPacket) {
  return { version: 1, requestId: packet.requestId, characterName: packet.character.name,
    dialogue: "I'll watch the door.", intent: "Watch the doorway", target: null, rationale: "Protect my friend" }
}
function ready(session: CompanionDispatchSession) {
  const packet = session.probe()
  assert.equal(session.complete(packet.requestId, reply(packet)).status, "ready")
  session.beginConversation([companion()], { relevantCompanions: [companion().name] })
}

test("turns require a completed probe; a fresh session does not inherit readiness", () => {
  const session = new CompanionDispatchSession()
  assert.throws(() => session.prepare(companion(), "A door", "React", []), /probe/i)
  ready(session)
  assert.throws(() => new CompanionDispatchSession().prepare(companion(), "A door", "React", []), /probe/i)
})

test("valid dispatch returns intent without changing the character; replies cannot be replayed", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const c = companion()
  const before = JSON.stringify(c)
  const packet = session.prepare(c, "A visible goblin", "Choose an action", ["goblin"])
  const result = session.complete(packet.requestId, { ...reply(packet), target: "goblin" })
  assert.equal(result.status, "ready")
  assert.equal(result.response?.target, "goblin")
  assert.equal(JSON.stringify(c), before)
  assert.throws(() => session.complete(packet.requestId, reply(packet)), /pending/i)
})

test("player characters are never dispatched, even with a persona", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const c = companion()
  c.isPlayerCharacter = true
  assert.throws(() => session.prepare(c, "A door", "Speak", []), /player/i)
})

test("blank personas are rejected and packets are detached snapshots", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const c = companion()
  c.persona!.voice = " "
  assert.throws(() => session.prepare(c, "A door", "Speak", []), /voice/i)
  c.persona!.voice = "Clipped"
  const packet = session.prepare(c, "Only visible facts", "Speak", [])
  c.persona!.voice = "Changed"
  assert.equal(packet.character.persona.voice, "Clipped")
  assert.equal("campaign" in packet, false)
})

test("invalid identity, target or mechanical output requires explicit fallback", () => {
  for (const change of [
    { requestId: "wrong" }, { characterName: "Player" }, { target: "hidden assassin" }, { damage: 10 }, { dialogue: 12 },
  ]) {
    const session = new CompanionDispatchSession()
    const packet = session.probe()
    const result = session.complete(packet.requestId, { ...reply(packet), ...change })
    assert.equal(result.status, "unavailable")
    assert.equal(result.fallbackRequired, true)
  }
})

test("timeouts, host failures, and restarting the probe invalidate outstanding replies", () => {
  let now = 0
  const session = new CompanionDispatchSession(() => now)
  const old = session.probe()
  now = 60_001
  assert.equal(session.complete(old.requestId, reply(old)).status, "unavailable")
  const failed = session.probe()
  assert.equal(session.fail(failed.requestId, "Host unavailable").fallbackRequired, true)
  assert.throws(() => session.complete(failed.requestId, reply(failed)), /pending/i)
  const replaced = session.probe()
  session.probe()
  assert.throws(() => session.complete(replaced.requestId, reply(replaced)), /pending/i)
})

test("real MCP transport exposes startup instructions and validates probe/failure without loading saves", async () => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const { fileURLToPath } = await import("node:url")
  const { mkdtempSync, rmSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  // A throwaway data folder: the server's per-call encounter reload must never touch real saves.
  const dataDir = mkdtempSync(join(tmpdir(), "dnd-dispatch-"))
  const client = new Client({ name: "dispatch-protocol-test", version: "1" })
  const transport = new StdioClientTransport({ command: process.execPath,
    args: ["--import", "tsx", fileURLToPath(new URL("./index.ts", import.meta.url))], stderr: "pipe",
    env: { ...process.env, DND_MCP_DATA_DIR: dataDir } as Record<string, string> })
  try {
    await client.connect(transport)
    assert.match(client.getInstructions() ?? "", /companion_dispatch_probe/)
    const tools = await client.listTools()
    for (const name of ["companion_dispatch_probe", "companion_dispatch_prepare", "companion_dispatch_complete", "conversation_begin", "conversation_record_line", "conversation_render"]) {
      assert.ok(tools.tools.some(tool => tool.name === name))
    }
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const result = await client.callTool({ name, arguments: args })
      assert.notEqual(result.isError, true, JSON.stringify(result))
      const content = result.content as { type: string; text: string }[]
      return JSON.parse(content[0].text)
    }
    const plan = await call("conversation_begin", { mode: "rules" })
    assert.deepEqual(plan.speakers, [])
    const scene = await call("conversation_render", { turnId: plan.turnId, blocks: [{ kind: "rules", text: "Describe what your character tries to do." }] })
    assert.equal(scene.markdown, "**Rules:** Describe what your character tries to do.")
    assert.equal(scene.awaitingPlayer, true)
    const replay = await client.callTool({ name: "conversation_render", arguments: { turnId: plan.turnId, blocks: [{ kind: "narration", text: "Continue." }] } })
    assert.equal(replay.isError, true)
    const packet = await call("companion_dispatch_probe")
    assert.equal((await call("companion_dispatch_complete", { requestId: packet.requestId, response: reply(packet) })).status, "ready")
    const next = await call("companion_dispatch_probe")
    assert.equal((await call("companion_dispatch_complete", { requestId: next.requestId, failure: "No agent available" })).fallbackRequired, true)
  } finally {
    await client.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
})

test("a second turn cannot overlap a pending one", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  session.prepare(companion(), "Door", "React", [])
  assert.throws(() => session.prepare(companion(), "Door", "React", []), /pending/)
})


test("two agent replies become one ordered scene with shared public context and no private rationale", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const kael = companion()
  const wick = companion()
  wick.name = "Dispatch Test Wick"
  const plan = session.beginConversation([kael, wick], { relevantCompanions: [kael.name, wick.name],
    recentExchange: [{ speaker: "Hero", text: "Who should cross first?" }] })
  const first = session.prepare(kael, "A bridge", "Reply", [])
  assert.throws(() => session.prepare(wick, "A bridge", "Reply", []), /pending/)
  assert.equal(session.complete(first.requestId, { ...reply(first), dialogue: "I'll cross first.", rationale: "Private motivation" }).status, "ready")
  const second = session.prepare(wick, "A bridge", "Reply to Kael", [])
  assert.deepEqual(second.recentExchange.at(-1), { speaker: kael.name, text: "I'll cross first." })
  assert.doesNotMatch(JSON.stringify(second), /Private motivation/)
  assert.equal(session.complete(second.requestId, { ...reply(second), dialogue: "Check the rope." }).status, "ready")
  const rendered = session.renderConversation(plan.turnId, [{ kind: "narration", text: "You reach the bridge." },
    { kind: "companion", speaker: kael.name }, { kind: "companion", speaker: wick.name }])
  assert.equal(rendered.awaitingPlayer, true)
  assert.doesNotMatch(rendered.markdown, /Private motivation|Watch the doorway/)
  assert.throws(() => session.prepare(kael, "Bridge", "Continue", []), /closed/)
})

test("a new conversation invalidates the previous agent's outstanding reply", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const old = session.prepare(companion(), "Door", "Reply", [])
  session.beginConversation([companion()], {})
  assert.throws(() => session.complete(old.requestId, reply(old)), /pending/)
})

test("direct-DM fallback requires consent, cannot impersonate an agent, and requires a new probe to resume agents", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const options = { relevantCompanions: [companion().name] }
  const agentPlan = session.beginConversation([companion()], options)
  assert.throws(() => session.recordDirectDialogue(agentPlan.turnId, companion().name, "Hi"), /substitute/)
  assert.throws(() => session.beginConversation([companion()], { ...options, delivery: "dm" }), /confirmed/)
  const fallback = session.beginConversation([companion()], { ...options, delivery: "dm", fallbackConfirmed: true })
  session.recordDirectDialogue(fallback.turnId, companion().name, "I'll stay here.")
  assert.match(session.renderConversation(fallback.turnId, [{ kind: "companion", speaker: companion().name }]).markdown, /I'll stay here/)
  session.beginConversation([companion()], options)
  assert.throws(() => session.prepare(companion(), "Door", "Reply", []), /probe/)
})

test("the packet carries effective ability scores, not the base", () => {
  const session = new CompanionDispatchSession()
  ready(session)
  const c = companion()
  c.addItem({ name: "Gauntlets of Ogre Power", abilityScores: { str: 19 }, equipped: true })
  assert.equal(session.prepare(c, "A door", "React", []).character.abilityScores.str, 19)
})
