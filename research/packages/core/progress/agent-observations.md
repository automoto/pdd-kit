# How each agent's chat can be linked from /pdd-status

[Module](__research__.md)

These notes back [the chat-links spec](status-chat-links.md). Each file answers the same
questions for one agent, at the release installed in December 2026, with evidence from a run of the
installed agent in a throwaway home with no model calls, a file and line in the installed package, or the source at
the release tag.

The reports retain the original investigators’ shorthand. References in code spans to temporary paths and earlier notes such as `../IMPLEMENT.md` are historical citations. Those files were not in the checkout. They are not links to additional repository evidence.

1. **Session ID in the shell:** the environment variable, if any, that holds the current session when the agent's
   model runs a shell command, and any variable for the current message or tool call.
2. **Hook:** whether a post-tool hook gets the session ID, the tool-call ID and the chat's path.
3. **Chat history:** where a session is stored, its format, what identifies one message or tool call, and how the
   agent's ask-the-person tool stores the question and the answer.
4. **Resume:** the command that reopens a session, and any way to open it at a message.
5. **UI:** any plugin API for a keyboard-navigable panel or dialog, or a slash command that prints without a model turn.
6. **Verdict:** what `/pdd-status` with links can be in that agent, and how exactly a link can be resolved.

| File | Agent and release |
| --- | --- |
| [amp.md](agent-evidence/amp.md) | Amp 0.0.1797019240 |
| [claude.md](agent-evidence/claude.md) | Claude Code 2.1.341 |
| [codex.md](agent-evidence/codex.md) | Codex 0.177.1 |
| [copilot.md](agent-evidence/copilot.md) | Copilot CLI 1.0.125 |
| [droid.md](agent-evidence/droid.md) | Droid 1.32.4 |
| [gemini.md](agent-evidence/gemini.md) | Gemini CLI 0.73.0 |
| [kiro.md](agent-evidence/kiro.md) | Kiro CLI 3.10.2 |
| [opencode.md](agent-evidence/opencode.md) | OpenCode 1.19.6 |
| [pi.md](agent-evidence/pi.md) | Pi 1.9.1, compared with Atomic 0.12.2 |

Atomic's own API is covered in the spec: `ATOMIC_SESSION_ID` in every shell command, and `SessionManager` and
`atomic storage export` for its chats.
