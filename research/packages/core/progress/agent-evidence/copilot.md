# GitHub Copilot CLI 1.0.125: links from /pdd-status back to the chat

**Version.** `copilot --version` printed `GitHub Copilot CLI 1.0.125.` The npm package at `~/.local/opt/node/lib/node_modules/@github/copilot` is only a 1.0.98 loader. The code that actually runs is `~/.cache/copilot/pkg/linux-x64/1.0.125/`, below called `$PKG`.

**Source.** Copilot is closed source, so there are no GitHub permalinks. Evidence comes from three places:
- the installed help text;
- `$PKG/schemas/session-events.schema.json` and `$PKG/copilot-sdk/*.d.ts`, which are readable;
- strings inside the native `$PKG/prebuilds/linux-x64/runtime.node`, cited by byte offset.

**Runs.** Every run used a throwaway HOME, `/tmp/tmp.PeA4WZbjdO`. Model calls went to a local mock at `/tmp/pdd-agent-research/links/.cp/mock.mjs` and `mock-ask.mjs`, with `COPILOT_OFFLINE=true` and `--model mock-model`. The raw captures are in `/tmp/pdd-agent-research/links/.cp/`.

## 1. Session id in the shell tool

**`COPILOT_AGENT_SESSION_ID` holds the session id.**
- **Observed (`-p`).** `.cp/shell-env.txt` has `COPILOT_AGENT_SESSION_ID=4fa2000a-def8-4e8c-a763-b41ac7b853cd`. The same run printed `Resume copilot --resume=4fa2000a-def8-4e8c-a763-b41ac7b853cd`.
- **Observed (interactive `-i` in a pty).** The variable was also set: `.cp/ls-at-tool.txt` shows the path that was built from it.
- **Docs.** `copilot help environment`, section "Set by Copilot CLI for processes it starts", says: "`COPILOT_AGENT_SESSION_ID`: the current session's ID, in the agent's shell commands." and "`COPILOT_CLI`: "1" in the agent's shell commands and in hooks". Saved in `/tmp/pdd-agent-research/.cp-help-environment.txt:141-143`.
- **Where the env is built.** It is set in the native runtime, not in JS. The string `COPILOT_AGENT_SESSION_ID` sits among the shell-driver strings at `runtime.node` byte offset 26540652, next to "failed to warm the login shell environment snapshot". In `cli-main.js` it appears only in MCP OAuth code (`cli-main.js:36`).

**No message, turn or tool-call id is exported.**
- The full Copilot-set variables in the shell were `COPILOT_AGENT_SESSION_ID`, `COPILOT_CLI=1`, `COPILOT_CLI_BINARY_VERSION`, `COPILOT_CLI_PATH`, `COPILOT_CLI_RESOLVED_DIST_DIR`, `COPILOT_CACHE_HOME` and `GIT_*`.
- In `-p` mode only, `COPILOT_HOME` was also set. In interactive mode `COPILOT_HOME` was **empty**: `ls-at-tool.txt` shows `COPILOT_HOME=[]`. A command must fall back to `$HOME/.copilot`.

**Caveat: parent variables leak through.** The shell inherits the parent environment. My captured env also contained `PI_SESSION_ID`, `ATOMIC_SESSION_ID` and `WT_SESSION` from the harness that launched copilot. Detect "which agent" from `COPILOT_AGENT_SESSION_ID` or `COPILOT_CLI=1`, never from the mere presence of another agent's variable.

## 2. Hook fallback: yes, the hook gets an exact tool-call id

The earlier `/tmp/pdd-agent-research/copilot.md §2` still holds: a plugin can ship `postToolUse` in `com.github.copilot/hooks/hooks.json`, it runs without a consent prompt, and it starts in the plugin folder.

**New observations** (user hook in `$COPILOT_HOME/hooks/dump.json`, capture in `.cp/hook2-stdin.jsonl`):
- **`postToolUse` stdin:** `{"sessionId":"0ff343de-…","timestamp":1797038743091,"cwd":…,"toolCallId":"call_1","toolName":"bash","toolArgs":{"command":…},"toolResult":{…}}`
- **Claude-style `PostToolUse` stdin:** `{"hook_event_name":"PostToolUse","session_id":…,"timestamp":"2026-12-12T01:25:43.091Z","cwd":…,"tool_use_id":"call_1","tool_name":"Bash","tool_input":{…},"tool_result":{…}}`
- **No `transcript_path` in hook stdin.** Only the status-line stdin has one, and it points at the session *directory* (`.cpx/sl-stdin.json`).
- **Hook env has no session-id variable.** It has `COPILOT_PROJECT_DIR`, `COPILOT_HOOK_DIR`, `COPILOT_HOOK_DEPTH`, `COPILOT_CLI*` and `CLAUDE_PROJECT_DIR` (`.cp/hook2-env.txt`). Use the stdin `sessionId` instead.

**Can a hook stamp the reference without the model? Yes.** A plugin `postToolUse` hook with `"matcher": "bash"` can:
1. See `toolArgs.command` containing `pdd-kit tool progress record`.
2. Write `{agent:"copilot", sessionId, toolCallId, timestamp}` onto the step it just recorded.

`toolCallId` is the exact key that `events.jsonl` uses in `tool.execution_start`, `tool.execution_complete` and `assistant.message.data.toolRequests[].toolCallId`.

**The hook cannot read the transcript at that moment** (see §3 timing). It can only store the ids.

## 3. Transcript

**Path and format.**
- One directory per session: `$COPILOT_HOME/session-state/<session-uuid>/events.jsonl`. JSONL, one event per line.
- It is **not keyed by cwd**. The cwd is kept in `workspace.yaml` (`cwd:`, `git_root:`, `branch:`) and in the `sessions` table of `$COPILOT_HOME/session-store.db`.
- `session-store.db` is SQLite with these tables: `sessions(id,cwd,repository,branch,summary,…)`, `turns(session_id,turn_index,user_message,assistant_response,timestamp)`, `session_files`, `search_index` (FTS5) and others. Observed in my HOME.
- Docs: `copilot help config` says "`session-state/<session-id>/`: one directory per local session, holding its event log (`events.jsonl`), metadata (`workspace.yaml`) … `session-store.db`: an index of local sessions" (`.cp-help-config.txt:694-697`).
- The real `~/.copilot/session-state/` has the same layout: a uuid directory containing `events.jsonl` (mode 0600) and `workspace.yaml`. Only names were listed; no contents were read.

**Ids.**
- Every event has `id` (uuid), `timestamp` (ISO), `parentId` (the previous event, forming a chain) and `type`. The schema is `$PKG/schemas/session-events.schema.json`.
- `user.message.data.messageId`.
- `assistant.message.data.messageId`, plus `turnId`, `interactionId` and `toolRequests[{toolCallId,name,arguments}]` (schema `AssistantMessageData`, line 719).
- `tool.execution_start` and `tool.execution_complete` carry `data.toolCallId` and `turnId`.
- Observed chain in `session-state/9022ded1…/events.jsonl` (old HOME `/tmp/tmp.PuQmWN1CJB`): `user.message` → `assistant.message{toolRequests:[{toolCallId:"call_1"}]}` → `tool.execution_start{toolCallId:"call_1"}` → `hook.start/end` → `tool.execution_complete`.
- With a real model, `toolCallId` is the provider's id (`call_…`/`toolu_…`). The `call_1` above came from the mock.

**Timing: not readable at the moment the tool runs.**
- In a fresh `-p` session, `events.jsonl` **did not exist** while the bash tool ran: `cp: cannot stat …/events.jsonl` in `.cp/hook2-stdin.jsonl`.
- In a fresh interactive session it did not exist either (`.cp/ls-at-tool.txt`).
- In a `--resume`d `-p` session, the file held only the *previous* process's events at tool time; the current turn was missing (`.cp/snap-at-tool.jsonl` ends at the earlier `session.shutdown`).
- A 1-second poll from inside the tool (`.cp/size-watch.txt`) showed the file appearing about 1 s after the tool started, already holding the whole turn (42562 bytes). It grew again at shutdown.

So writes are asynchronous and batched. Another process can read the file shortly afterwards, but `pdd-kit` cannot resolve "my own tool call" from disk while it is running. Store ids now and resolve later.

**Stability.**
- The file is append-only JSONL.
- `/rewind` removes later turns: "once rewound, the later turns are gone from the session" (`copilot help commands`).
- `/session prune` and `/session delete` remove sessions.
- `runtime.node` contains "Journal rotation deferred…" and "Evicted persisted session events", so old events may be rotated out. This is **unverified**; treat references as best-effort.

**Structured questions (`ask_user`).**
- Present only in interactive mode. The `-p` tool list lacks it; the `-i` tool list has it (`.cp/first-request.json`).
- Parameters: `{message, requestedSchema:{properties:{…enum…}}}`.
- Observed run with the mock asking and Enter accepting the default (`session-state/37993a89…`):
  - `tool.execution_start{toolCallId:"call_ask1",toolName:"ask_user",arguments:{message:"PDD question: pick one",requestedSchema:…}}`
  - **`human_response.recorded{requestId, toolCallId:"call_ask1", actor:"human_response", response:{responseKind:"ask_user", content:{choice:"alpha"}, message:"PDD question: pick one", requestedSchema:…}}`**
  - `tool.execution_complete{result:{content:"User responded: alpha"}}`
- The schema calls `human_response.recorded` "Durable request-correlated evidence for a typed response" (`HumanResponseRecordedData`, schema line 11772). It has three variants: `responseKind` `ask_user`, `user_input` (`question`, `choices`, `answer`, `wasFreeform`, `dismissed`), and `exit_plan_mode`.
- `user_input.*` and `elicitation.*` events are `ephemeral: true` and not persisted (schema `UserInputRequestedEvent` line 32606).
- A question asked in plain chat text gets its answer as an ordinary `user.message`.

## 4. Revisit

**Resume by id:**
- `copilot --resume=<session-id>` (also `-r`). It accepts "session ID, task ID, ID prefix, or name".
- `copilot --session-id <id>` does the same.
- Both are in `copilot --help`. The `--resume=<id>` form was used successfully in this session (`.cp/run6.out`).
- `/resume` inside the TUI does the same.

**Open at a message: none.**
- `/rewind` "Pick[s] an earlier turn to rewind to … A rewind cannot be undone". It is destructive, not a viewer.
- `/share` (or `--share [path]` with `-p`) exports the whole session as markdown/html.

## 5. UI for plugins

**Experimental extension API: verified working.**
- An extension is `extension.mjs` under `~/.copilot/extensions/<name>/` or `.github/extensions/<name>/`. "Installed plugins can also bring extensions" (`copilot help extensions`); that plugin path was not tested.
- Requirements: `--experimental` (or `/settings experimental on`), a trusted folder, and a "Launch extension …?" approval. "Yes, and always allow" saves the approval; `--allow-all-tools` skips the prompt.

**API, `$PKG/copilot-sdk`:**
- `joinSession({ interaction: { commands: CommandDefinition[] } })`, defined at `types.d.ts:3437-3450`.
- `CommandDefinition { name: string; description?: string; handler: (ctx: CommandContext) => Promise<void> | void }`, at `types.d.ts:748-774`. `CommandContext` is `{sessionId, command, commandName, args}`.
- `session.ui: SessionUiApi`, at `session.d.ts:142` and `types.d.ts:958-982`:
  - `elicitation(params: ElicitationParams): Promise<ElicitationResult>`
  - `confirm(message: string): Promise<boolean>`
  - `select(message: string, options: string[]): Promise<string | null>`
  - `input(message: string, options?: UiInputOptions): Promise<string | null>`
- `session.log(message, {level?, ephemeral?})` writes to the timeline (`session.d.ts:587`).
- `session.getEvents(): Promise<SessionEvent[]>` returns the in-memory event list, including events not yet flushed to disk (`session.d.ts:297`).

**Observed end to end** (`~/.copilot/extensions/pddx`, pty run, no model request):
- Typing `/pddx` called the handler with `{"sessionId":"795ac271-…","command":"/pddx","commandName":"pddx","args":""}`.
- Capabilities were `{"ui":{"elicitation":true,…,"canvases":true}}`.
- `session.ui.select` drew: `PDDX pick a step / ❯ step-one / step-two / Other (type your answer) / ↑/↓ select · enter accept · ctrl+d decline · esc cancel`.
- Down then Enter returned `"step-two"`.
- `session.log` printed `● PDDX-LOG you picked step-two`.
- Captures: `.cp/ext-log.jsonl` and `.cp/drive2.log`.

**Without extensions:** plugins provide skills, agents, hooks, MCP and LSP only. A skill slash command is a model turn. The only output a plugin can print without the model is a hook `{"type":"progress"}` line (earlier `copilot.md §2`).

## 6. Verdict

**What the experience can be.** Copilot can give a real keyboard-navigable `/pdd-status` with previews, but **only through the experimental extension API**. That means a `/pdd-status` command registered by `joinSession`, which then:
- uses `session.ui.select` over the steps and decisions;
- opens a second `select` or `elicitation` showing the resolved message text, or prints it with `session.log`.

The same extension can read the live session with `session.getEvents()`, which avoids the flush delay. Without `--experimental` and launch approval, the best available is a printed list through hook progress lines or the skill (a model turn).

**How exactly a reference resolves.**
- **Steps:** exact tool call. Stamp `sessionId` from `$COPILOT_AGENT_SESSION_ID` in the shell, plus `toolCallId` from a plugin `postToolUse` hook matched on the `pdd-kit tool progress record` command. The viewer finds `tool.execution_start` by `toolCallId`, and the enclosing `assistant.message` by `toolRequests[].toolCallId`.
- **Without the hook:** `sessionId` plus time, resolved later by matching `tool.execution_start.arguments.command` near that timestamp. This is effectively exact.
- **Decisions asked with `ask_user`:** exact. `human_response.recorded` holds the verbatim question and answer, keyed by `toolCallId`.
- **Plain-chat answers:** the nearest `user.message` by time.
- **Timing:** resolve after the write, about 1 s or more later. Never resolve from disk inside the recording command.
