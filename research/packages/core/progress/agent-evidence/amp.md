# Amp: links from /pdd-status back to the chat

**Release checked:** `@ampcode/cli` **0.0.1797019240-g619c61** (released 2026-12-11), installed at `~/.pdd-kit-agents/npm/node_modules/@ampcode/cli`. Amp is closed source and its CLI is a compiled Bun binary, so evidence is: the installed CLI's own output (`amp --help`, `amp <cmd> --help`, `amp plugins show-docs`, run by me with a throwaway HOME), `strings` of the binary (saved to `/tmp/pdd-agent-research/links/src/amp-0.0.1797019240.strings`), and the docs at ampcode.com (fetched 2026-12-12 via `https://ampcode.com/llms.txt`, saved under `/tmp/pdd-agent-research/links/src/ampdocs/`). `DOCS` below = the `amp plugins show-docs` output, saved to `/tmp/pdd-agent-research/links/src/amp-show-docs.txt` (line numbers refer to it).

Note: `amp tools list` and `amp plugins show-agent-options` started a device login on their own ("No API key found. Starting login flow…"); I did not log in and they exited with "Invalid or missing API key". Anything needing a thread could not be run.

## 1. Session id in the shell tool

**Unverified for the local CLI.** Amp's id for a conversation is the thread id `T-<uuid>` (binary: `hf=Yo(["T-",CO])`, strings line 312792). The variable `AMP_THREAD_ID` exists, but every place I can see it documented or used is orbs (Amp's cloud machines):
- Docs: "Every service receives `PORT` and `AMP_THREAD_ID`" (`ampdocs/orbs_portals.md:128-129`, orb services).
- Binary strings: "AMP_THREAD_ID must be set inside the orb", `amp orb …` options "Thread URL or ID (defaults to AMP_THREAD_ID)", and `AMP_THREAD_ID=` next to the tmux web-terminal setup (strings lines 317000, 318475, 329561).
- Strings also contain `AGENT_THREAD_ID` and `AMP_CURRENT_THREAD_ID` (line 321640-321641), with no readable surrounding code.

The CLI's tool code is compiled bytecode, so I could not find where `shell_command` builds its env, and running it needs a logged-in thread. **No variable for a message or tool-call id was found.**

Plugin workaround (from the types, untested): `tool.call` handlers may return `{ action: 'modify'; input }` (DOCS:2117-2118) and receive `toolUseID` and `thread.id` (DOCS:2080-2101). A plugin could therefore rewrite the `shell_command` `command` to prefix `PDD_AGENT_THREAD=<thread.id> PDD_AGENT_CALL=<toolUseID>` for `pdd-kit` commands. That changes what the model sees as its own input, so prefer the hook (section 2).

## 2. Hook fallback

Yes, in-process (TypeScript plugin, not a shell hook). `amp.on('tool.result', (event, ctx) => …)`:
- `event` is `ToolResult` + `thread: { id }`: `toolUseID` ("e.g. toolu_xxx"), `tool`, `input`, `status: 'done' | 'error' | 'cancelled'` (DOCS:2129-2140). Fires for tools that run in the CLI, including built-in `shell_command` (DOCS:2093-2098; `ampdocs/customize_plugins.md:221`).
- `amp.helpers.shellCommandFromToolCall(event) → { command, dir? } | null` (DOCS:114-115, 2420-2441) to recognise `pdd-kit tool progress record`.
- No transcript path: the transcript is server-side (section 3). `ctx.thread.messages(…)` reads it (DOCS:1553-1563).

So the pdd-kit Amp plugin can stamp `{agent:"amp", thread: event.thread.id, toolUseID, at}` onto the step right after the record command, without the model. Caveat from the earlier report: it does not fire for server-side tools (`Task`, `code_exec`, `skill`, MCP servers connected in Amp settings), which doesn't matter for a shell command.

## 3. Transcript

- **Where:** on Amp's servers, not a local file. "Every thread has a URL like `https://ampcode.com/threads/T-…`. The same thread opens in the web app, the CLI, and the Amp apps" (`ampdocs/threads.md:11-14`). No local Amp data dirs exist on this machine to compare (`~/.local/share/amp`, `~/.config/amp`, `~/.cache/amp` absent). Not keyed by cwd (threads are per account; `amp threads continue --last` picks "the last thread in this checkout").
- **Readable by another process:** only through Amp, with login and network: `amp threads markdown <thread>` ("entire conversation history in a readable markdown format"), `amp threads export <thread>` ("full thread payload" as JSON) (both `--help`, run by me), or `https://ampcode.com/threads/T-….md` (`ampdocs/threads.md:218-220`). Inside a plugin: `thread.messages({ full?, from?: 'start'|'end', offset?, limit? ≤ 20, roles? })` (DOCS:1431-1463, 1553-1563).
- **Identifiers (plugin schema):** messages have `id: ThreadMessageID = number | string` ("numeric in legacy TUI threads and stable string IDs in Neo thread-actor threads", DOCS:1315-1319) and optional `createdAt` ISO timestamp (DOCS:1376-1424). Tool calls are `tool_use` blocks `{ id, name, input }` in assistant messages, and results are `tool_result` blocks `{ toolUseID, output, status }` in user messages (DOCS:1336-1356). The binary also has a message-id schema `M-` + 22 base62 chars (`ff=Yo(["M-",GO])`, strings line 312792); I could not confirm that is what `ThreadMessage.id` holds.
- **Ask-the-user:** the binary lists a tool `ask_user_choice` among server-side tools (next to `slack_write`, `remember`, … ; strings line 312801 area). Its schema and how the answer is stored are not visible; presumably a `tool_use`/`tool_result` pair in the thread (inference). Plugins can ask directly with `ctx.ui.select({ title, message?, options: string[], allowOther? })` (DOCS:1964-1982, 2014); that answer is not written to the thread unless the plugin appends it.

## 4. Revisit

- `amp threads continue <thread-url-or-id>` ("Continue an existing thread by resuming the conversation"; `--last` for the last thread in this checkout); `amp last` (both `--help`, run by me). CLI: `/continue` to pick a thread (ampcode.com news 2025-08-19, docs only).
- **No way to open at a given message** found in `--help` or the docs.

## 5. UI

From DOCS (matches the worktree's `@ampcode/plugin` types per the earlier report):
- `amp.registerCommand(id, { title, category?, description?, availability? }, handler: (ctx: PluginCommandContext) => void | Promise<void>): CommandSubscription` (DOCS:152-156, 2484-2503). Commands appear in the command palette (CLI: Ctrl+O); in the web app, typing `/` in an empty composer opens the palette "so a command … works like a slash command" (`ampdocs/customize_plugins.md:337`, `:933-934`). No model turn.
- Dialogs: `ctx.ui.select(PluginSelectOptions): Promise<string | undefined>` — a keyboard-selectable list of **strings** with a Markdown `message` body; `ctx.ui.confirm({ title, message?, … })` (Markdown body, Yes/No) and an editable-fields variant; `ctx.ui.input`; `ctx.ui.notify(message)` (DOCS:1957-2014). No custom component/overlay API.
- `ctx.thread?.messages(…)` is available in a command handler (`PluginCommandContext.thread?`, DOCS:2540-2546).

## 6. Verdict

Amp can give a **printed list plus a select dialog**, not a custom panel: a `pdd-kit: status` palette command shows `ctx.ui.select` with one string per step/decision, and choosing one shows `ctx.ui.confirm` (or `notify`) whose Markdown `message` is the preview. Resolution: the plugin's `tool.result` hook can stamp steps with `thread.id` + `toolUseID`, and the viewer can find the exact `tool_use` block via `ctx.thread.messages({ full: true, from: 'start', offset, limit: 20 })` paging, so steps can be **exact**, but only from inside Amp (the transcript lives on ampcode.com; outside, `amp threads export` needs a login and network). For decisions written by the skill, I found no env var giving the thread id in a local shell, so unless the plugin injects ids (section 1 workaround) or stamps them in the hook, decisions resolve to **session (thread) only, or nearest by time** if the hook records the thread for the session.

## Gaps
- `AMP_THREAD_ID` (or any id) in the local CLI's `shell_command` env is **unverified**: closed-source bytecode, and running a thread needs login + network.
- `ask_user_choice` storage, the real format of `ThreadMessage.id` in current threads, and `amp threads export` output are not seen (login needed).
- Dialog rendering in the CLI not seen; claims are from DOCS and the docs site.
