# Factory Droid 1.32.4: links from /pdd-status back to the chat

## Evidence

- **Binary.** `~/.pdd-kit-agents/home/.local/bin/droid`, `--version` prints `1.32.4`, sha256 prefix `5bf1d95ea88200c05420` (the same build as `../droid.md`). It's a Bun build with readable minified JS.
- **Offsets.** "@N" is a byte offset into the binary. `python3 /tmp/pdd-agent-research/droid/find.py '<text>' 500 500` prints the code around it.
- **What I could run.** The TUI and `droid exec` need a Factory login and network (`../droid.md`), so the model's shell tool was **not run**; §1 and §2 come from the code.
- **What did run.** Offline (`unshare -rn`) with a throwaway HOME: `droid --help`, `droid exec --help` (saved in `links/droid/`) and `droid search` against a hand-written transcript.

## 1. Session id in the shell tool

- **Session id: yes, `FACTORY_SESSION_ID`.**
  - The Execute tool calls `let w=I6H({...t,sessionTags:hr(t)})` (@265989345).
  - `I6H` is `function I6H(t){if(!t.sessionId)return[];let i={name:"FACTORY_SESSION_ID",value:t.sessionId};if(!Y(V.AutomationMemoryTools))return[i];…return[i,...u]}` (@261922489). `u` holds the automation run vars (`Bie`), only behind a feature flag.
  - **Foreground:** that list goes into the env: `P=[...proxyEnv,...w,...R?.env??[]]` then `executeCommandWithStreaming({…,toolId:t.toolCallId,…,env:P,…})` (@265994008).
  - **Background:** `O=[...w,...P?.env??[]]` → `executeBackgroundCommand(…)` (@265990798).
  - **Base env:** `Kt.execute` starts from `{...LO(),PYTHONUNBUFFERED:"1",...hP}` (the process env, filtered, plus git no-prompt vars) and merges the list with `T_(C,h,m)`. It then spawns `bash -c` with `{...C,TERM:"dumb",PS1:"",DEBIAN_FRONTEND:"noninteractive"}` (@265956579, `naH` @256174899).
- **Corroboration.** Bundled subcommands read it as "the current session": `droid space … --session <sessionId>` "(defaults to FACTORY_SESSION_ID)" (@254395504), and "Run this from a Droid session, or pass --session <sessionId>" (@263220731).
- **No message or tool-call id.** `t.toolCallId` is passed only as `toolId` (process tracking and terminal bookkeeping) and isn't exported. I found no `FACTORY_*`/`DROID_*` variable for a turn, message or tool call.
- **Inherited env.** As in Claude Code, a parent agent's variables (`PI_SESSION_ID` and similar) would pass through, so prefer `FACTORY_SESSION_ID`.
- **Unverified.** I didn't see it at run time. The terminal path (`A0().create`) wasn't fully traced, though the env list it receives is the one above.

## 2. Hook fallback

- **PostToolUse stdin** (`ipH` @265377181 region): `{session_id, transcript_path, cwd, permission_mode, hook_event_name:"PostToolUse", tool_name, tool_input, tool_response}`.
  - **There is no `tool_use_id`, and no prompt or message id.**
  - PreToolUse is the same minus `tool_response` (`Df`, same region).
- **Environment** (`../droid.md`, @260082199): `FACTORY_PROJECT_DIR`, `DROID_PROJECT_DIR` and `CLAUDE_PROJECT_DIR`, the plugin root and data variables, and the stdin fields exported by name.
- **Stamping without the model: partly.** A plugin `PostToolUse` hook (matcher `Execute`) can spot `pdd-kit tool progress record` in `tool_input.command` and stamp `{agent:"droid", session_id, transcript_path, time}`.
  - It can't stamp the call id directly.
  - It could look the id up by reading `transcript_path` for the newest `Execute` tool_use with that command. I didn't verify whether that row is already on disk when PostToolUse runs.
  - PreToolUse can rewrite the input (`if(S.updatedInput){c={...c,...S.updatedInput.input}…}`, `Df`), but it has no id to inject.

## 3. Transcript

- **Path.** `<FACTORY_SESSIONS_HOME or FACTORY_HOME_OVERRIDE or ~>/.factory/sessions/<project-key>/<session-id>.jsonl`, with `<session-id>.settings.json` beside it.
  - The path code is `Lt()`=`join(VP(e),"sessions")`, `VP`=`join(S3(e),cH())`, and `cH()` is `.factory` (`.factory-dev` in development) (@252772136, @252197981).
  - The project key is `G1`: `"-"+realpath(cwd)` with leading and trailing `/` removed and `/`→`-`. A file is located by `Es({sessionsDir,projectKey,sessionId})` → `{transcriptPath, settingsPath}` (@252768671 region).
  - Seen: `droid search` reported `jsonlPath …/.factory/sessions/-tmp-droidlinks.4t6D-proj/<id>.jsonl`, where `.` is kept.
- **Format.** JSONL.
  - **First line:** `{type:"session_start", id, title, owner, version:2, cwd, parent?, callingSessionId?, callingToolUseId?, …}` (@262018839).
  - **Message rows:** `{type:"message", id, timestamp (ISO), message:{role, content[]}, parentId, seq?, tokens?}` (`prepareMessageAppend` @262073325).
  - **Content blocks:** `tool_use {id, name, input}` and `tool_result {tool_use_id, content, is_error}` (persisted schema @252184643; reader schema @257356218).
  - So one message is identified by `id`, and one tool call by `tool_use.id`, alongside `timestamp`.
- **Readable by another process: yes, offline.** I wrote a 4-line transcript by hand (session_start, user, assistant `tool_use` `call_abc` running `pdd-kit tool progress record PDDREFTOKEN`, then the `tool_result`). `droid search PDDREFTOKEN --json` (no login, no network) returned:
  ```
  {"sessionId":"1111…","jsonlPath":"…/-tmp-droidlinks.4t6D-proj/1111….jsonl","hits":[
   {"docId":"…:tool_use:m-asst-1:call_abc","kind":"tool_use","toolName":"Execute","messageId":"m-asst-1",…},
   {"docId":"…:tool_result:m-tr-1:call_abc","kind":"tool_result","messageId":"m-tr-1",…}]}
  ```
  So Droid's own CLI turns a unique string printed by the command into the exact message id and tool-call id. The real file has more fields than my fixture.
- **Write timing: unknown.** Appends can be fsynced, or queued "when disk allows" (`writeMessageInOrder`). I didn't establish whether the assistant tool_use row is on disk while the tool runs.
- **AskUser (the structured question tool).**
  - **Input:** either `{questionnaire: string}` in a line format (`[question] …`, `[topic] …`, `[option] …`, `(multi)`, 1-4 questions) or `{questions:[…]}` (schema @255046723; parser @258549656).
  - **Answer:** the tool result text from `ife()`: `"1. [question] <q>\n[answer] <a>"` per question (@258557197).
  - **Where it's stored:** the question is in the assistant `tool_use.input` and the answer in the following `tool_result` with the same `tool_use_id`. Both have message `id` and `timestamp`.

## 4. Revisit

- **Resume (help output).**
  - `droid -r, --resume [sessionId]` ("Resume a session by id or session link"), plus `--last`.
  - `droid resume [sessionId] [prompt...]`.
  - `droid exec -s, --session-id <id>` (needs a prompt).
- **At a message: only by forking.** `--fork <sessionId> --fork-at <message-id>` ("copy through the turn that holds this message"). That forks the conversation, so it's out of scope for a preview.
- **Locating a message.** `droid search|find <query> [--kind message_text|document|tool_use|tool_result] --json` searches local sessions and returns `sessionId`, `jsonlPath` and `messageId` (verified above).

## 5. UI for a plugin

- **No panel API.** A plugin is only `droids/`, `skills/`, `commands/`, `output-styles/`, hooks and `mcp.json` (`loadPluginComponentsWithWarnings` @253685818, `../droid.md`). There is no code module, no pane or dialog API, and no status slot.
- **Plugin slash commands always start a model turn.**
  - A command file is markdown, or an executable when `(mode & 73) !== 0` (`LM` @253683790).
  - Both kinds return `shouldRunAgent:!0`. The executable kind runs the script and wraps "Command file … Script contents … Execution output …" into the prompt (@263888177).
  - Only a "custom command running" notice is user-only (`addEphemeralSystemMessage(…,{visibility:"user_only"})`).
- **What a user sees without a model turn.**
  - A hook `systemMessage` shows as "Hook warning: …" (`../droid.md`).
  - The user's `statusLine` (up to 3 rows) is not interactive.

## 6. Verdict

- **The view: a printed list, after a model turn.** In Droid 1.32.4, `/pdd-status` with links can only be a printed list produced through a model turn (a markdown or executable plugin command), or text the user runs in their own shell. There is no modal and no keyboard-navigable overlay.
- **Capture.** The command can capture `FACTORY_SESSION_ID` + time from the shell (code-verified, not observed) and print a unique reference token. A PostToolUse hook can add `transcript_path` but not the call id.
- **Resolution: the exact message, after the fact.** A viewer reads `~/.factory/sessions/*/<session-id>.jsonl`, or calls `droid search <token> --json`, which works offline. It finds the `Execute` tool_use or tool_result that holds the printed token, which gives the exact `messageId` and `tool_use.id`, and shows that message's text as a preview.
- **Decisions.** An AskUser decision resolves to the exact question and answer pair by matching the question text in `tool_use.input` and `[answer]` in the `tool_result`.
- **Without the token.** Session id + nearest timestamp.
- **Revisiting.** `droid --resume <id>` opens the session, at its end.

## Gaps

- **Shell env not observed.** I never ran Droid's shell tool (it needs a login), so `FACTORY_SESSION_ID` in the shell is from the code. The same goes for the hook stdin and transcript write timing.
- **Hand-built fixture.** The transcript fixture was written by hand from the schemas. Droid's own search parsed it, but a real file may carry extra fields (`seq`, `tokens`, compaction rows).
- **MCP elicitation.** The binary has `elicitation/create` support, but I didn't check whether a plugin MCP server can raise a form without a model-initiated tool call.
