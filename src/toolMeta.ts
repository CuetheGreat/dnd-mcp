/**
 * MCP tool annotations derived from this server's naming conventions, so every tool gets accurate
 * hints without each registration repeating them. Clients use readOnlyHint to run calls in
 * parallel and retry them, and destructiveHint to warn before a call (the spec defaults a
 * non-read-only tool to destructive, so non-destructive writers say so explicitly).
 */

const READ_ONLY = [
  /^(get|list|srd|lore)_/,
  /^roll/,
  /^(oracle|suggest_encounter_difficulty|check_damage_type|initiative_list|ability_score_generator|character_ability_check)$/,
]
// a removed condition is trivially re-added, so *_remove_condition stays non-destructive
// homebrew_add_* can overwrite a saved entry with replace.
const DESTRUCTIVE = [/(^|_)(delete|remove)_(?!condition$)/, /^homebrew_add_/, /^(trim_log|discard_encounter|sell_item)$/]
const IDEMPOTENT = [/^(update|set)_/, /_set_/, /^switch_campaign$/]

/** Tools the DM uses nearly every turn: clients that defer tool definitions load these up front. */
export const ALWAYS_LOAD = new Set(["get_campaign", "get_encounter", "encounter_attack", "roll_check", "next_turn"])

export interface ToolAnnotations {
  readOnlyHint: boolean
  destructiveHint: boolean
  idempotentHint: boolean
  openWorldHint: boolean
}

export function toolAnnotations(name: string): ToolAnnotations {
  const matches = (patterns: RegExp[]) => patterns.some(p => p.test(name))
  const readOnly = matches(READ_ONLY)
  return {
    readOnlyHint: readOnly,
    destructiveHint: !readOnly && matches(DESTRUCTIVE),
    idempotentHint: readOnly || matches(IDEMPOTENT),
    openWorldHint: false, // everything is local files and dice, no outside services
  }
}
