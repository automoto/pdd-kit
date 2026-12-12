# Pi: links from /pdd-status back to the chat

**Release checked:** `@earendil-works/pi-coding-agent` **1.9.1**, installed at `~/.pdd-kit-agents/npm/node_modules/@earendil-works/pi-coding-agent` (`pi --version` prints `1.9.1`). Source tag `v1.9.1` is commit `85d8aa1104042064da11f68c1f77cbd931dbb769` (`gh api repos/earendil-works/pi/git/refs/tags/v1.9.1`). Below, `P` = `https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent`. Installed `dist/` files are cited as `dist/…:line`.

## 1. Session id in the shell tool

**`PI_SESSION_ID` and `PI_SESSION_FILE`** are set for every command the model runs through `bash`/`powershell`. There is **no tool-call, turn or message id** in the environment.

- `resolveSpawnContext` ([P/src/core/tools/bash.ts#L226-L251](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/tools/bash.ts#L226-L251); installed `dist/core/tools/bash.js:162-181` and the bundled `dist/bundle/chunks/chunk-6RC3ZVZ7.js:710`):
  ```js
  delete env.PI_SESSION_ID; delete env.PI_SESSION_FILE; …
  if (exposeSessionEnvironment && ctx) {
      env.PI_SESSION_ID = ctx.sessionManager.getSessionId();
      const sessionFile = ctx.sessionManager.getSessionFile();
      if (sessionFile) env.PI_SESSION_FILE = sessionFile;
  ```
  It also sets `PI_PROVIDER`, `PI_MODEL`, `PI_REASONING_LEVEL`. `exposeSessionEnvironment` defaults to `true` (`#L290`).
- The tool call id reaches `execute` but is unused: `async execute(_toolCallId, { command, timeout }, signal, onUpdate, ctx)` ([P/src/core/tools/bash.ts#L302](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/tools/bash.ts#L302)).
- **Run by me** (installed `createBashToolDefinition` + `SessionManager.create`, throwaway HOME, tool call id `"call_ABC"`): the command saw
  `PI_SESSION_FILE=$TMPHOME/sessions/2026-12-12T01-25-56-477Z_01a267db-….jsonl`, `PI_SESSION_ID=01a267db-527b-75fa-9788-433f72af2d01`, and no variable containing `call_ABC`.
- Docs agree: `docs/environment-variables.md:22-28` ("Commands run by the `bash` and `powershell` tools receive … `PI_SESSION_ID` … `PI_SESSION_FILE` … unset for ephemeral sessions"). They are **not** set for user `!`/`!!` commands (same file, line 49).
- Pi does not clear `ATOMIC_*`, so under Atomic a child Pi inherits them (seen in my run: `ATOMIC_*` from the parent leaked through). Irrelevant to normal use.

**Compared with Atomic 0.12.2** (installed `~/.local/share/atomic/versions/0.12.2/app.js`):
- `snapshotBashSessionEnvironment` (`app.js:209733-209750`) sets **both** `ATOMIC_SESSION_ID` and `PI_SESSION_ID` to `context.sessionManager.getSessionId()`, plus `ATOMIC_/PI_ PROVIDER, MODEL, REASONING_LEVEL`.
- It clears but never sets `ATOMIC_SESSION_FILE`/`PI_SESSION_FILE` (`app.js:209756-209768`). Atomic's docs: "`ATOMIC_SESSION_FILE` and `PI_SESSION_FILE` are no longer populated because session IDs identify records inside the active store" (`docs/environment-variables.md:227`). This session confirms it: `PI_SESSION_FILE` is empty here.
- So: a reference built from `PI_SESSION_ID` works in both; `PI_SESSION_FILE` exists only in Pi. Neither gives a tool-call id.

## 2. Hook fallback

Yes, and it's better than the env route because it has the tool-call id. A Pi extension's `tool_result` handler gets:
- `toolCallId`, `input` (for `bash`: `input.command`), `content`, `isError` (`ToolResultEventBase`, [P/src/core/extensions/types.ts#L1301-L1316](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L1301-L1316); installed `dist/core/extensions/types.d.ts:1014`);
- `ctx.sessionManager: ReadonlySessionManager` ([#L366](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L356-L366)), which exposes `getSessionId`, `getSessionFile`, `getLeafId`, `getEntry`, `getBranch`, `getEntries` ([P/src/core/session-manager.ts#L245-L261](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/session-manager.ts#L245-L261)).

Registration: `pi.on("tool_result", handler)` ([types.ts#L1721](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L1721)). pdd-kit's Pi extension already listens to `tool_execution_end` (`apps/pi-extension/index.ts:92`).

So the extension can, without the model's help, see `toolName === "bash"` with `input.command` matching `pdd-kit tool progress record …` and stamp `{agent:"pi", session: getSessionId(), file: getSessionFile(), toolCallId, at}` onto the step it just wrote. Ordering: `tool_result` fires after the command finished, so the step is on disk. The same is true in Atomic (pdd-kit's Atomic extension already uses `atomic.on("tool_execution_end")` and `ctx.sessionManager`, `apps/atomic-extension/index.ts:68-94`).

The extension could also write a marker into the transcript itself: `pi.appendEntry(customType, data)` (a `custom` entry, not sent to the model) and `pi.setLabel(entryId, label)` ([types.ts#L1809](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L1809), [#L1828](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L1828)).

## 3. Transcript

- **Path:** `~/.pi/agent/sessions/--<cwd with / and : replaced by ->--/<ISO time with :. → ->_<sessionId>.jsonl`. Keyed by cwd. `getDefaultSessionDirPath` ([P/src/core/session-manager.ts#L592-L597](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/session-manager.ts#L592-L597)): `` const safePath = `--${resolvedCwd.replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}--` ``; file name `` `${fileTimestamp}_${this.sessionId}.jsonl` `` (`#L1099-L1100`). Overridable by `--session-dir`, `PI_CODING_AGENT_SESSION_DIR`, or the `sessionDir` setting (`pi --help`). `PI_SESSION_FILE` gives the exact path anyway.
- **Format:** JSONL, version 3. Line 1 is a header `{type:"session", version, id, timestamp, cwd, parentSession?}`; every other line is an entry `{type, id, parentId, timestamp, …}` forming a tree (`#L41-L66`). Messages are `{type:"message", message:{role, content, …}}`.
- **Ids:** session id is a UUIDv7 (`#L263-L266`); entry ids are 8 hex chars, collision-checked within the file (`#L276-L283`). A tool call is a `toolCall` block `{type:"toolCall", id, name, arguments}` inside an assistant message (`packages/ai/src/types.ts`, `ToolCall` at [L470-L474](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/ai/src/types.ts#L470-L474)), and its result is a `toolResult` message carrying `toolCallId`. Both entries carry ISO `timestamp`.
- **Seen on disk** (my run): `{"type":"session","version":3,"id":"01a267db-…","timestamp":"2026-12-12T01:25:56.477Z","cwd":…}` then `{"type":"message","id":"b11f67ac","parentId":null,"timestamp":…,"message":{"role":"user",…}}`.
- **Stability / other readers:** append-only (`appendFileSync` per entry, `_persist`, `#L1200-L1219`). The whole file is rewritten only on version migration or when an empty file is adopted (`_rewriteFile`, `#L1063`, `#L1113`, `#L1144-L1155`); migrations keep existing v2+ ids. Messages are persisted at `message_end` ([P/src/core/agent-session.ts#L1239-L1258](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/agent-session.ts#L1239-L1258)), so the assistant message holding the `bash` tool call is on disk **before** the command runs. The file is created only once there is a user/assistant message (`#L1188-L1197`); `--no-session` sessions have no file. Another process can read it with plain JSONL parsing or the exported `SessionManager.open(path)` (`#L1805`).
- **Ask-the-user tool:** Pi 1.9.1 has **none built in**. The built-in tools are bash, powershell, read, edit, write, grep, find, ls (`src/core/tools/`). A question asked in prose is answered by an ordinary user `message` entry. Extensions can add one; the bundled example `examples/extensions/questionnaire.ts` registers a `questionnaire` tool that stores the questions in the tool call's `arguments` and returns `details: { questions, answers, cancelled }` in its tool result (lines 85-413). Extensions can also ask directly with `ctx.ui.select/confirm/input` (not stored in the transcript unless the extension appends an entry).

## 4. Revisit

- `pi --session <path|id>`: "Open a session by file path or full/partial ID" (`pi --help`; parsed in [P/src/cli/args.ts#L178](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/cli/args.ts#L178)). If the id belongs to another directory, Pi offers to fork it (`docs/cli.md:92-93`). Also `-c/--continue`, `-r/--resume`, `--fork <path|id>`.
- **No CLI flag opens at a given entry.** Inside a session, `/tree` moves within the session and `/fork` branches from an earlier user message (`docs/sessions.md:42-46`). From an extension command, `ctx.navigateTree(targetId)` and `ctx.fork(entryId)` ([types.ts#L446-L457](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L446-L457)). Both change the conversation's leaf, which the brief rules out; a preview needs only reading.
- `pi --export <session.jsonl> [out.html]` renders a session to HTML (`pi --help`).

## 5. UI

Everything needed exists and pdd-kit already uses it:
- `pi.registerCommand(name, { description, handler: (args, ctx: ExtensionCommandContext) => Promise<void> })` ([types.ts#L1628-L1634](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L1628-L1634), [#L1739](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L1739)). It runs with no model turn.
- `ctx.ui.custom<T>(factory: (tui, theme, keybindings, done) => Component, { overlay?, overlayOptions?, onHandle?, blocked? }): Promise<T>`: "Show a custom component with keyboard focus" ([types.ts#L238-L257](https://github.com/earendil-works/pi/blob/85d8aa1104042064da11f68c1f77cbd931dbb769/packages/coding-agent/src/core/extensions/types.ts#L238-L257); installed `types.d.ts:138`). That's what `/pdd-status` uses today (`apps/pi-extension/index.ts:77-89`).
- Also `ctx.ui.select(title, options)`, `confirm`, `input`, `editor(title, prefill)` (read-only use possible), `notify`, `setWidget`, `setStatus` (`types.ts#L174-L236`).

## 6. Verdict

Pi can have the full experience: a keyboard-navigable `/pdd-status` overlay (already shipped through `ctx.ui.custom`) where Enter on a step or decision opens a second overlay previewing the message. Resolution can be **exact**: the extension's `tool_result` hook knows `toolCallId`, session id and session file, so it can stamp the step after `pdd-kit tool progress record` without the model's help, and the viewer finds the `toolCall` block with that id (and the preceding assistant/user messages) in the JSONL. For decisions written by the skill, `PI_SESSION_ID` + `PI_SESSION_FILE` + time give the session and file; with no tool-call id in the env, the skill's reference resolves to the **nearest entry by time** (or exact, if the extension also stamps decisions in the hook by matching the command). Under Atomic the same code works with `PI_SESSION_ID`/`ATOMIC_SESSION_ID`, but there is no file path: the viewer must go through `ctx.sessionManager` (in-process) or Atomic's SQLite store rather than reading a JSONL.

## Gaps
- Not run in the interactive TUI (no model calls). The env claim was verified by running the installed bash tool directly, not through a model.
- Atomic's transcript store (SQLite) layout is not covered here; only its env and `ReadonlySessionManager` docs (`docs/session-format.md:968`).
