# dm-persona.md: deferred / open questions

Moved out of `dm-persona.md` so the DM doesn't read review notes about its own prompt every session.

### From 2026-08-29 review

- **Subagent dispatch is a host-app capability, not an MCP tool or protocol feature** — Running a Party of One, The Adversary (P2, feasibility, confidence 75)

  Both the companion-voicing mechanism and the adversarial-review mechanism instruct the DM to dispatch a fresh subagent, but this is a capability of the calling host application (e.g. an agent-dispatch tool), not something the MCP protocol or this server provides. In a host without that capability, neither mechanism is followable as written, with no fallback described.
