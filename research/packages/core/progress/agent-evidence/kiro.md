# Kiro CLI 3.10.2: links from /pdd-status back to the chat

**Evidence.**
- **The installed binary:** `~/.pdd-kit-agents/home/.local/bin/kiro-cli` (`kiro-cli 3.10.2`). I ran it with throwaway HOMEs (`/tmp/kiro-home`, `/tmp/kirolinks.pmeh`).
- **The runtime it extracts.** All file:line references below point into this runtime: `R = $HOME/.local/share/kiro-cli/runtime/3.10.2-915c798b7412724c/`, which contains:
  - `R/kas/node_modules/@kiro/agent/dist/server/acp-server.js` (abbreviated **`acp`**): the v3 "KAS" engine, minified.
  - `R/tui.js` (abbreviated **`tui`**): the TUI.
- There is no public source, so there are no permalinks.
- **Runs were limited.** Every chat path, including `--list-sessions`, stops at `Not logged in. Set the KIRO_API_KEY environment variable or run kiro-cli login first.` So nothing that needs a session was run.

**Two engines.**
- **v3 (KAS)** runs interactive chat by default.
- **v2** is the default for `--no-interactive` or piped stdin. It stores conversations in SQLite instead (§3).

Everything below is v3 unless marked.

## 1. Session id in the shell tool

**`KIRO_SESSION_ID` holds the session id. No variable holds a turn, message or tool-call id.**

- **`acp:3867`:**
  ```js
  qgl="KIRO_SESSION_ID", mue=class{ … static{a(this,"LiveSessionEnv")} …
    snapshot(){return this.rootConversationIdValue===void 0?{}:pve(this.rootConversationIdValue)}
  function pve(t){return{[qgl]:t}}            // "sessionEnvOverlay"
  ```
- **How the shell tool gets it.** The model's shell tool is `ExecuteBash`, id `run_command` (`acp:11254`). It runs through the workspace terminal manager:
  - **Local spawn:** `tun()` passes `sessionEnv: t.sessionEnv.snapshot()` into `RZt`, the "composeHostSpawnEnv" (`acp:5526`, `acp:4180`).
  - **ACP-client terminal:** `createTerminal({…, env: xZt(this.sessionEnv.snapshot())})` (`acp:17090`).
- **The value is `rootConversationId`.** For a top-level session that equals the session id (`rootConversationId: b ?? e`, `acp:18152`; `I.rootConversationId ?? x`, same line). Sub-agents and workflow step sessions inherit the **parent's** root id.
- **No other ids.** A search of `acp` for `TOOL_USE`, `TOOL_CALL`, `TURN_ID` and `MESSAGE_ID` environment names finds none.
- **Not run.** That `run_command` actually sees the variable is source-read only.
- **v2:** the Rust binary also contains the string `KIRO_SESSION_ID` (`strings` of the binary). **Not verified** that v2 sets it for its shell tool.

## 2. Hook fallback

**Partly: a power's `PostToolUse` hook gets the session id and tool-use id, but no turn id and no transcript path.** This reuses `../kiro.md` §2.

- **The stdin** is built in `acp:5024`:
  ```js
  {hook_event_name:"PostToolUse", session_id:i.execution.rootConversationId, cwd:d,
   tool_use_id:o.toolUseId, tool_name:o.toolId, tool_input:o.args, tool_result:o.result, …}
  ```
- **Missing fields:** no `transcript_path`, no turn id. The path can be derived instead (§3).
- **Could it stamp the reference?** Mechanically yes: the hook process can match `tool_input` against `pdd-kit tool progress record` and write `{session_id, tool_use_id}` into the step. That needs:
  - `plugin.json` and `hooks.json` both on Agent Plugins `1.1.0`;
  - a trusted workspace.
- **Its stdout can only reach the model**, as `additional_context`. The stamp would have to be a file write.
- **Not verified:**
  - whether `o.toolUseId` equals the transcript's `toolCallId` or its `modelToolUseId` (both exist, §3);
  - the exact `tool_name` for the shell (probably `run_command`).
- **It isn't needed for the session id**, because the shell env already has it.

## 3. Transcript (v3)

### Where it lives
- **Root:** `$KIRO_HOME/sessions`, where `KIRO_HOME` defaults to `~/.kiro`. Source: `tui:177` `function Xo(){return process.env.KIRO_TEST_SESSIONS_ROOT??uo("sessions")}`, and `tui:176` `uo` = `join(V4(),…)` with `V4` = `$KIRO_HOME` or `~/.kiro`. Inside the engine, `sessionsPath = join(userConfigDir,"sessions")` (`acp:18152`).
- **Path:** `<root>/<workspaceHash>/<sessionId>/messages.jsonl`, with sub-agents in `<sessionId>/sub-executions/<subExecutionId>.jsonl` (`acp:4172` `SessionFile`; `acp:4175` `loadSession`, `join(getBasePath(), bucket, sessionId)`). There is also a `session.json` summary per session (`acp:4177`).
- **Keyed by workspace.** `workspaceHash` = `sha256(sorted normalized workspace paths joined by "\0")` cut to 16 hex characters (`acp:97` `Py`/`clc`). A viewer can also just glob `~/.kiro/sessions/*/<sessionId>/messages.jsonl`.
- **session.json** (`QUn`, `acp:96`) holds `id`, `title`, `createdAt`, `lastModifiedAt`, `workspacePaths`, and optionally `parentSessionId` and `forkedAtMessageId`.

### Format
- JSONL. Each row is `{id, timestamp, payload}` (`acp:96`, `ZUn=T.object({id:T.string(),timestamp:T.string(),payload:Bcc})`).
- **Payload types** (`acp:96`): `session_start`, `turn_start`, `turn_end`, `user`, `assistant`, `tool_call`, `tool_result`, `pending_interaction`, `interaction_resolved`, `session_metadata`, `tombstone`, `agent_note`, …
- **Fields that identify a call or a turn:**
  - Every turn-scoped payload carries `executionId` and `turnId` (the `Iq` spread).
  - `tool_call` has `toolCallId`, `toolName`, `args`, `status`, `modelToolUseId?` and `responseMessageId?`.
  - `tool_result` has `toolCallId`, `content` and `success`.
  - `assistant` has `content`, `operationType` and `responseMessageId?`.
  - `user` has `content` and `source` (`chat|hook|api|steer`).
- **Readable by another process:** appends go through `DXt`, which opens, appends and closes, repairing a missing trailing newline (`acp:4172`, `acp:4175` `writeMessagesToDisk`). Rows are written whole, and other processes can read the file.
- **Not verified:** whether rows are rewritten during compaction or rewind. `tombstone` rows exist, which suggests deletion is done by appending a marker.
- **Not seen on disk:** I could not create a session without a login, so the row shapes come from the zod schemas only.

### The ask-the-user tool
- **The tool** is `user_input` ("User Input", `acp:11285`): `{question, options?, reason}`, with "a free text box … The user will be forced to answer or skip".
- **It is in the spec-mode and task tool sets** (`getSpecTools`, `getTaskTools`, `acp:17626`). I did not establish that default mode offers it.
- **How it is stored** (`acp:96`):
  - The question: `pending_interaction {interactionType:"user_input", toolCallId, question, options[{title, description, recommended, …}], executionId, modelToolUseId?}`.
  - The answer: `interaction_resolved {toolCallId, outcome, selectedOption?, executionId, modelToolUseId?}`.
  - Plus the tool's own `tool_call` and `tool_result` rows. The result output holds `questions` with their responses (`acp:11306`).
- **Plain-chat answers** are `user` rows.

### v2 engine
v2 stores conversations in `~/.local/share/kiro-cli/data.sqlite3`, table `conversations_v2(key, conversation_id, value, created_at, updated_at)`. I read the schema from the throwaway HOME; it was empty. I did not inspect the row format.

## 4. Revisit
- **Resume by id:** `kiro-cli chat --resume-id <SESSION_ID>`, or top-level `kiro-cli --resume-id <SESSION_ID>`. Other options are `--resume` (the most recent in this directory), `--resume-picker`, and `--sessions` (a dashboard; V3/KAS only). Source: installed `kiro-cli --help` and `kiro-cli chat --help`.
- **Open at a message: no.**
  - `/rewind` is "Fork the session at an earlier turn" (`tui:345`), and records `forkedAtMessageId` (`acp:17085`). That is a fork, which is out of scope here.
  - No CLI flag opens at a message.

## 5. UI a plugin (power) can use
- **No panel, dialog or overlay API for powers.** A power supplies skills, MCP servers, hooks and steering (`../kiro.md` §3).
- **Slash commands from powers run as model turns.** Power skills become slash commands, type `"skill"` (`acp:18050` `createPowerSkillCommandSource`). The other command sources are steering, custom-agent, prompt (MCP or file prompts), workflow and goal (`acp:18050`). All of them send to the model, and none prints text locally.
- **The user's `!` shell escape runs with no model turn.** `!cmd` in the TUI runs locally (`tui:1283` `r3n`) with `env: fp(sessionId)`, which sets `KIRO_SESSION_ID` (`tui:307`). How it runs depends on the first word (`tui:676`):
  - **If it is in `{vim, vi, nvim, nano, emacs, less, more, most, top, htop, btop, tmux, screen, ssh}`,** the command gets the real terminal (`spawnSync(…, {stdio:"inherit"})`, with raw mode handed back).
  - **Otherwise** it runs under a PTY (`Bun.spawn(…, {terminal})`, with `write` and `resize` hooks), and its output streams into the transcript as a shell-output message.
  - **Not verified:** whether keystrokes reach a non-listed program, and whether this output enters the model context.
  - **Workaround for a keyboard-navigable view today:** `!less <file pdd-kit wrote>`.
- **MCP elicitation:** KAS advertises `elicitation:{form:{},url:{}}` to MCP servers (`acp:17451`), and the TUI's ACP client handles `elicitation/create`. **Not verified** that the TUI renders forms.

## 6. Verdict

A **printed list** works:
- the user's `!pdd-kit status --links` costs no model turn and knows the session from `KIRO_SESSION_ID`;
- a power skill (`/pdd-…`) can also run it, through a model turn.

A **modal** is not available to powers. The closest options are:
- a pager the user opens with `!less <file>` (real TTY);
- a model-triggered MCP elicitation form (unverified).

**Reference resolution:**
- `pdd-kit` can stamp `{agent:"kiro", session: KIRO_SESSION_ID, time}` by itself. In a sub-agent, that is the root's id.
- With no tool-call id in the environment, a viewer resolves to **the nearest row by timestamp** in `~/.kiro/sessions/*/<session>/messages.jsonl`. Better: the `tool_call` row whose `args` contain the exact `pdd-kit tool progress record …` command, at or after the stamped time. That gives its `toolCallId`, `turnId`, and the turn's `user` row (the decision's answer).
- That match is near-exact in practice, but it is a content match, not an id.
- A `PostToolUse` hook could add `tool_use_id`, but needs a 1.1 power plus a trusted workspace, and its id mapping is unverified.
- Sessions started in v2 (non-interactive) resolve to the **session only**, because the v2 transcript format was not examined.
