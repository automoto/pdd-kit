# Codex CLI 0.177.1: links from /pdd-status back to the chat

**Evidence.** I used three sources:
- The installed release, `~/.pdd-kit-agents/npm/node_modules/.bin/codex` (`codex-cli 0.177.1`).
- Source at tag `rust-v0.177.1`, which is commit `68bee04c62461278e97c4b88a9b04770aaa8539b` (the same clone as `../codex.md`). Below, `S` stands for `https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b`.
- Runs of the installed binary under a throwaway `HOME`/`CODEX_HOME` (`/tmp/cxlinks.tHSN`). There was no login and no model call. `codex app-server` over stdio accepts `thread/start` and `thread/shellCommand` (the TUI's `!cmd`) without auth.

## 1. Session id in the shell tool

**`CODEX_SESSION_ID`, `CODEX_THREAD_ID` and `CODEX_TOOL_CALL_ID` are all set for the model's shell tool. There is no turn-id variable.**

- **Names:** [`S/codex-rs/protocol/src/shell_environment.rs#L6-L8`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/protocol/src/shell_environment.rs#L6-L8): `CODEX_SESSION_ID`, `CODEX_THREAD_ID`, `CODEX_TOOL_CALL_ID`.
- **Where the env is built for the model's shell tool.** That tool is `exec_command`, the unified exec path ([`shell_spec.rs#L77`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/handlers/shell_spec.rs#L77)). Its env comes from [`S/codex-rs/core/src/unified_exec/process_manager.rs#L1617-L1627`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/unified_exec/process_manager.rs#L1617-L1627):
  ```rust
  let local_policy_env = create_env(shell_environment_policy, /*thread_id*/ None);
  …
  env.insert(CODEX_THREAD_ID_ENV_VAR.to_string(), context.session.thread_id.to_string());
  set_tool_call_id_env_var(&mut env, Some(&context.call_id));
  inject_session_env(&mut env, context.session.session_id());
  ```
  `inject_session_env` sets `CODEX_SESSION_ID` and `CODEX_VERSION` ([`core/src/exec_env.rs#L40-L50`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/exec_env.rs#L40-L50)).
  - These three are inserted **after** the user's `shell_environment_policy` is applied, so `include_only` and the excludes cannot remove them.
  - A shell snapshot cannot overwrite them either: they are re-exported after the snapshot is sourced ([`core/src/tools/runtimes/mod.rs#L341-L349`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/runtimes/mod.rs#L341-L349)).
- **What each id means.**
  - `CODEX_SESSION_ID` is the root thread's id, shared by every sub-agent thread. Source: [`core/src/session/session.rs#L1101-L1111`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/session/session.rs#L1101-L1111), comment `// session_id is equal to the root thread's ID.`
  - `CODEX_THREAD_ID` is the concrete thread, which differs inside a sub-agent. It is the id in the rollout file name and the id `codex resume` takes.
  - `CODEX_TOOL_CALL_ID` is the model's `call_id` for this `exec_command` call.
- **Installed binary, run by me.** `thread/shellCommand` with `env | grep ^CODEX_` printed:
  ```
  CODEX_SESSION_ID=01a267da-bffb-7e71-b20a-8fe0d2a1cdf6
  CODEX_THREAD_ID=01a267da-bffb-7e71-b20a-8fe0d2a1cdf6
  CODEX_VERSION=0.177.1
  ```
  This is the user `!` shell path ([`core/src/tasks/user_shell.rs#L170-L171`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tasks/user_shell.rs#L170-L171)). It has no tool call, so there is no `CODEX_TOOL_CALL_ID`.
  - **Not run:** the model's `exec_command` path, which needs a model. It is source-verified only. The installed binary does contain the strings `CODEX_SESSION_ID`, `CODEX_THREAD_ID` and `CODEX_TOOL_CALL_ID`.
- **Turn, message and item ids:** no environment variable carries them. The turn can be recovered from the transcript by the call id (§3).

## 2. Hook fallback

**A `PostToolUse` hook gets `session_id`, `turn_id`, `tool_use_id` and `transcript_path`.** Source: [`core/src/hook_runtime.rs#L395-L409`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/hook_runtime.rs#L395-L409):
```rust
session_id: sess.session_id().into(),   // root id, same as CODEX_SESSION_ID
turn_id: turn_context.sub_id.clone(),
transcript_path: sess.hook_transcript_path().await,   // the rollout .jsonl
tool_use_id: payload.tool_use_id,                     // = call_id for exec_command
```
- `hook_transcript_path` forces the rollout file to exist first ([`core/src/session/mod.rs#L6615-L6627`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/session/mod.rs#L6615-L6627)).
- The shell tool shows up in hooks as `tool_name: "Bash"` ([`core/src/tools/hook_names.rs#L53-L56`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/hook_names.rs#L53-L56)), with `tool_input: {"command": …}` ([`exec_command.rs#L413-L415`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs#L413-L415)).
- **So, yes:** a `PostToolUse` hook with matcher `Bash` could check whether `tool_input.command` contains `pdd-kit tool progress record`, and then write `{session_id, turn_id, tool_use_id, transcript_path}` into the step itself. The model is not involved.
- **Two costs (from `../codex.md` §2):**
  - The user must trust plugin hooks, and must trust them again after every plugin update.
  - The hook's `systemMessage` shows up as a warning entry in the transcript.
- **It isn't needed.** The shell env already gives the same ids, except `turn_id`. So `pdd-kit` can stamp the reference by itself: read the three environment variables, then look up the turn in the transcript.

## 3. Transcript

### Where it lives
- **Path:** `$CODEX_HOME/sessions/YYYY/MM/DD/rollout-<YYYY-MM-DDTHH-MM-SS>-<thread_id>.jsonl`. `CODEX_HOME` defaults to `~/.codex`.
  - A reverted thread's file gets `_<rollout_id>` appended before `.jsonl`.
  - Archived threads move to `archived_sessions/`.
  - Source: [`rollout/src/rollout_file_name.rs#L62-L74`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/rollout_file_name.rs#L62-L74) and [`rollout/src/lib.rs#L88-L89`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/lib.rs#L88-L89).
  - The run confirmed it: `thread/start` returned `"path":"…/.codex/sessions/2026/12/12/rollout-2026-12-12T01-25-18-01a267da-….jsonl"`.
- **Not keyed by cwd.** The cwd is stored in the first line (`session_meta.payload.cwd`) and in `state_5.sqlite` `threads(id, rollout_path, cwd, …)`. That table, which I read from the run's `CODEX_HOME`, is the fastest way to map an id to a path.

### Format
- JSONL. Each line is `{timestamp, ordinal, type, payload}` ([`rollout/src/recorder.rs#L2095-L2102`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/recorder.rs#L2095-L2102)).
- Each line is written and flushed on its own ([`#L2124-L2130`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/recorder.rs#L2124-L2130)), so another process can tail it.
- New threads use `"historyMode":"paginated"` (from my run). Those also keep SQLite projections in `thread_history_1.sqlite`:
  - `thread_turns(thread_id, turn_id, rollout_ordinal, first_user_item_id, final_agent_item_id, …)`
  - `thread_items(thread_id, turn_id, item_id, rollout_ordinal, created_at_ms, item_json, …)`

  I read this schema from the run's database.

### What identifies a message or a tool call
- **The model's tool call:** a `response_item` with `payload.type:"function_call"`, `name`, `arguments` and `call_id`. Its result is a `function_call_output` with the same `call_id` ([`protocol/src/models.rs#L1224-L1247`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/protocol/src/models.rs#L1224-L1247), [`#L1275-L1290`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/protocol/src/models.rs#L1275-L1290)).
- **Paginated rollouts** also store `event_msg` `item_completed` with `thread_id`, `turn_id` and `item:{type:"CommandExecution", id:<call_id>, command, aggregated_output…}`. The item id is the call id ([`core/src/tools/events.rs#L172-L173`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/events.rs#L172-L173), [`#L579-L580`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/events.rs#L579-L580)).
- **Messages:** `response_item` `message`, with `id` like `msg_…`, a `role` and `content[]`. In my run, the user `!` command became a `role:"user"` message wrapped in `<user_shell_command>`.
- **Turns:** turns start and end with `event_msg` `task_started` and `task_complete`, which carry `turn_id`.
- **Resolution path:** find the line whose `call_id` (or `item.id`) equals `CODEX_TOOL_CALL_ID`. That line gives the exact tool call, its `turn_id`, and the turn's first user message (`thread_turns.first_user_item_id`) and final agent message (`final_agent_item_id`).

### Is it stable and readable by another process?
- **Append-only**, but two things change paths:
  - Archiving moves the file to `archived_sessions/`.
  - An **off-by-default** feature, `local_thread_store_compression` ("under development", [`features/src/lib.rs#L1652-L1656`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/features/src/lib.rs#L1652-L1656)), zstd-compresses rollouts older than 7 days to `.jsonl.zst` ([`rollout/src/compression.rs#L26`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/compression.rs#L26), [`#L373`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/compression.rs#L373)). A resolver should look up `state_5.threads.rollout_path` and accept `.zst`.
- **An official reader exists.** A second `codex app-server` process, with no login, answered `thread/items/list {threadId, turnId}` and `thread/turns/list {threadId}` for my thread, returning the item JSON shown above. These methods are not marked experimental ([`app-server-protocol/src/protocol/common.rs#L939-L967`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/app-server-protocol/src/protocol/common.rs#L939-L967): "Explicitly concurrent: this primarily reads append-only rollout storage").
- **Not tested:** reading through app-server while a TUI has the same thread open.

### The ask-the-user tool
- `request_user_input` takes 1–3 questions of the form `{id, header, question, options[{label, description}], isOther, isSecret}`.
- **Plan mode only, by default.** It is offered in Default mode only when the user turns on the `default_mode_request_user_input` feature, which is "under development" and off. Sources: [`tools/src/tool_config.rs#L6-L15`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/tools/src/tool_config.rs#L6-L15), [`protocol/src/config_types.rs#L713-L715`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/protocol/src/config_types.rs#L713-L715) (`matches!(self, Self::Plan)`), [`features/src/lib.rs#L2380-L2384`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/features/src/lib.rs#L2380-L2384).
- **How it is stored.** The question is the `function_call.arguments`. The chosen answer is the `function_call_output` text, a JSON `RequestUserInputResponse` = `{"answers": {"<question id>": {"answers": ["<label or text>"]}}}`. Sources: [`core/src/tools/handlers/request_user_input.rs#L83-L99`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core/src/tools/handlers/request_user_input.rs#L83-L99), [`protocol/src/request_user_input.rs#L44-L52`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/protocol/src/request_user_input.rs#L44-L52).
- The live `RequestUserInput` event itself is **not** persisted ([`rollout/src/policy.rs#L214`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/rollout/src/policy.rs#L214)). The call and output pair is.
- **For PDD Kit in Default mode:** the question is the assistant's chat message, and the answer is the next user `message`. The `pdd-kit` call that writes the decision runs in the turn that answer started, so `first_user_item_id` of that turn is the answer.

## 4. Revisit
- **Resume by id:** `codex resume <SESSION_ID>`, where the id is the thread UUID or the session name. `--last` picks the most recent; `--all` disables the picker's cwd filter. Source: installed `codex resume --help`, and [`cli/src/main.rs#L355`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/cli/src/main.rs#L355).
  - Non-interactive: `codex exec resume <SESSION_ID>`.
  - Fork: `codex fork <SESSION_ID>`.
- **Open at a given message: no.** The CLI has no flag for it. App-server `thread/fork` has `lastTurnId` and `beforeTurnId` (the latter experimental) to fork through or before a turn ([`v2/thread.rs#L631-L642`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/app-server-protocol/src/protocol/v2/thread.rs#L631-L642)). That is forking, which is out of scope here.

## 5. UI a plugin can use
- **No plugin-defined panel or overlay API.**
  - Plugin manifest fields are `skills`, `mcpServers`, `apps`, `hooks`, `interface` and `extensions` ([`core-plugins/src/manifest.rs#L48-L73`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core-plugins/src/manifest.rs#L48-L73)).
  - A plugin's `commands/*.md` are converted into **skills** at install ([`core-plugins/src/command_migration/plugin.rs#L25-L40`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/core-plugins/src/command_migration/plugin.rs#L25-L40)), so they run as model turns.
  - The only plugin-fed TUI surface without a model turn is the MCP status line. It is non-interactive (see `../codex.md` §1).
- **Closest to a modal: MCP elicitation.** The TUI renders an MCP `elicitation/create` *form* in the bottom pane with keyboard selection. Supported field types are string, boolean, number and single-select enum. A message-only form shows Allow/Deny/Cancel. Source: [`tui/src/bottom_pane/mcp_server_elicitation.rs#L200-L219`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/tui/src/bottom_pane/mcp_server_elicitation.rs#L200-L219) and the field mapping at `#L513-L600`.
  - It works only while the `pdd-kit` MCP server is handling a tool call, which means a model turn.
  - It is auto-declined under `approval_policy = never` ([`codex-mcp/src/elicitation.rs#L712-L718`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/codex-mcp/src/elicitation.rs#L712-L718)).
  - **Not run.**
  - **Possible design:** a tool `pdd_status_links` elicits a single-select of steps and decisions, then elicits again with `message` = the preview text and an empty schema.
- **Printing text without a model turn: the user's `!` escape.** `!pdd-kit … --links` typed in the composer runs as `RunUserShellCommand` ([`tui/src/chatwidget/input_submission.rs#L74-L83`](https://github.com/openai/codex/blob/68bee04c62461278e97c4b88a9b04770aaa8539b/codex-rs/tui/src/chatwidget/input_submission.rs#L74-L83)).
  - It gets `CODEX_SESSION_ID` and `CODEX_THREAD_ID`, so it knows its session.
  - Its output is printed in the transcript, and it is **also** added to the model context as a `role:"user"` `<user_shell_command>` message (from my run's rollout).
  - It has **no TTY**: my run printed `stdin-notty` and `stdout-notty`. So it can print a list but cannot run an interactive picker.
  - A plugin cannot ship it as a slash command. The user types it.

## 6. Verdict

A **printed list** is fully supported:
- Run with `!pdd-kit status --links`, it costs no model turn and knows the session from `CODEX_THREAD_ID`.
- A skill can also run the same command during a turn.
- An interactive modal is only possible as a model-triggered MCP elicitation form (single-select, then a message preview). It is untested and declined under `approval_policy = never`.
- There is no plugin overlay.

**Reference resolution can be exact:**
- `pdd-kit tool progress record` can stamp `{agent:"codex", session: CODEX_SESSION_ID, thread: CODEX_THREAD_ID, call: CODEX_TOOL_CALL_ID, time}` with no model help and no hook.
- A viewer then finds `call_id` in `sessions/**/rollout-*-<thread>.jsonl` (path via `state_5.sqlite` `threads.rollout_path`), or uses `codex app-server` `thread/items/list`.
- That gives the exact tool call, its `turn_id`, the turn's user message (the decision's answer) and the final assistant message.
- Without a model turn (a `!` command) there is no call id, so resolution degrades to the session plus the nearest item by timestamp.
