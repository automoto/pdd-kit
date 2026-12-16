# Gemini CLI 0.73.0: links from /pdd-status back to the chat

**Version.** The installed package is `~/.pdd-kit-agents/npm/node_modules/@google/gemini-cli` (`package.json` `"version": "0.73.0"`). The bundle files are minified but readable, so they are cited by `bundle/<file>:<line>`.
- Runtime chain: `bundle/gemini.js:127` imports `gemini-RCN4S65C.js`, which imports `chunk-O37JZ627.js`, `chunk-OK5CYNMV.js` and `chunk-ZNXJHYID.js`.
- Earlier findings in `/tmp/pdd-agent-research/gemini.md` were reused.

**Runs.** Throwaway HOME `/tmp/tmp.dukJqNPhLT`. A mock Gemini API ran at `/tmp/pdd-agent-research/links/.gm/mock.mjs` and `mock-ask.mjs`, with `GOOGLE_GEMINI_BASE_URL=http://127.0.0.1:28942`. Captures are in `/tmp/pdd-agent-research/links/.gm/`.

## 1. Session id in the shell tool: none

**Source.** `ShellExecutionService.prepareExecution` builds the env as `sanitizeEnvironment(process.env)` plus a fixed set of additions (`bundle/chunk-ZNXJHYID.js:343543-343580`):
```js
const baseEnv = { ...sanitizedEnv,
  [GEMINI_CLI_IDENTIFICATION_ENV_VAR]: GEMINI_CLI_IDENTIFICATION_ENV_VAR_VALUE,   // GEMINI_CLI=1
  [GEMINI_CLI_IN_SHELL_ENV_VAR]: GEMINI_CLI_IN_SHELL_ENV_VAR_VALUE,               // GEMINI_CLI_IN_SHELL=1
  TERM: "xterm-256color", PAGER: …, GIT_PAGER: … };
```
- The constants are at `:343325` (`"GEMINI_CLI"`) and `:264331` (`"GEMINI_CLI_IN_SHELL"`).
- No session, prompt or tool-call id is added.

**Observed** in `.gm/shell-env.txt`, from a `run_shell_command` running `env | sort`:
- Gemini-set variables were `GEMINI_CLI=1`, `GEMINI_CLI_IN_SHELL=1`, `GEMINI_CLI_NO_RELAUNCH=true`, `GH_PROMPT_DISABLED=1` and `GIT_TERMINAL_PROMPT=0`.
- No session id appeared.
- Inherited parent variables leaked through (`PI_SESSION_ID`, `ATOMIC_SESSION_ID`). Do not treat them as Gemini's.

**`GEMINI_SESSION_ID` exists only in hooks.** It is set in hook env and substituted into hook command strings (`chunk-ZNXJHYID.js:385030-385033`, `:385158`).

**How a shell command can still find its session and tool call.** The transcript is appended synchronously (§3), so at tool time it already holds the calling `toolCalls[]` entry with `"status":"scheduled"` and the exact `args.command`. Observed in `.gm/snap/session-…-e4e77fcd.jsonl`, copied from inside the tool.

`pdd-kit` can therefore resolve "here and now" itself, in three steps:
1. Find the project directory in `${GEMINI_CLI_HOME:-$HOME}/.gemini/projects.json` (cwd to short name).
2. Pick the newest `tmp/<name>/chats/session-*.jsonl` whose last `gemini` record has a not-yet-finished toolCall whose `args.command` equals the running command.
3. Read `sessionId` from the file's first line.

This lookup is my design, not tested end to end. All the inputs to it were observed.

## 2. Hook fallback: session id and transcript path, but no tool-call id

**`AfterTool` stdin**, observed in the earlier `.gmx/hook-stdin.jsonl`: `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp`, `tool_name`, `tool_input`, `tool_response`.
- Source: `createBaseInput` (`chunk-ZNXJHYID.js:385722-385731`) and `fireAfterToolEvent` (`:385556-385566`).
- There is **no tool-call id**.

**Hook env:** `GEMINI_SESSION_ID`, `GEMINI_PROJECT_DIR`, `GEMINI_CWD`, `GEMINI_PLANS_DIR`.

**Can a hook stamp the reference without the model? Yes.**
1. An extension `AfterTool` hook with `matcher: "run_shell_command"` sees `tool_input.command` containing `pdd-kit tool progress record`.
2. It opens `transcript_path`.
3. It takes the last `toolCalls[]` entry with the same `args.command`. That gives an exact `toolCalls[].id` and the enclosing message `id`.
4. It writes `{agent:"gemini", session_id, messageId, toolCallId, timestamp}`.

Extension hooks need no folder trust and only one consent at link time (earlier `gemini.md §2`).

## 3. Transcript

**Path.** `${GEMINI_CLI_HOME:-~}/.gemini/tmp/<project-short-name>/chats/session-<YYYY-MM-DDTHH-MM>-<first 8 of sessionId>.jsonl`.
- It **is keyed by cwd**, through `~/.gemini/projects.json`. Observed: `{"projects":{"/tmp/pdd-agent-research/links/.gm/proj":"proj"}}`.
- Source: the filename at `chunk-ZNXJHYID.js:300298-300323`, `getProjectTempDir` at `:263396-263399`, and `homedir()` honouring `GEMINI_CLI_HOME` at `:261773-261778`.
- Subagent chats go to `chats/<parentSessionId>/<id>.jsonl`.

**Format: JSONL.**
- Line 1: `{"sessionId","projectHash","startTime","lastUpdated","kind":"main"}`.
- Then message records, metadata patches `{"$set":{…}}`, and rewind markers `{"$rewindTo":"<messageId>"}`. The parser is at `chunk-ZNXJHYID.js:299900-299960`.
- A message record is `{id, timestamp, type:"user"|"gemini"|"info"…, content, toolCalls?}`.
- **The same `id` is re-appended as a message changes.** Observed: the `gemini` record `761b6d13…` appears three times, once without `toolCalls`, once with `status:"scheduled"`, once with `status:"success"` and `result`. The last occurrence wins.
- `toolCalls[].id` looks like `run_shell_command__run_shell_command_1797039032294_0`. The `functionResponse.id` in the next `user` record repeats it.

**Readable by another process immediately.**
- `appendRecord` calls `fs.appendFileSync` per record (`chunk-ZNXJHYID.js:300420-300433`).
- Observed: a copy taken inside the shell tool already contained the user prompt and the scheduled tool call.

**Stability.**
- `/rewind` ("Jump back to a specific message and restart the conversation", `chunk-O37JZ627.js:41113-41114`) appends `$rewindTo`. A parser drops the rewound messages, but the raw lines stay.
- On some resume paths the file is rewritten from the loaded conversation (`rewriteConversationFile`, `chunk-ZNXJHYID.js:300294`).
- `general.sessionRetention` is enabled by default with `maxAge: "30d"` (`chunk-OK5CYNMV.js:34188-34211`), so transcripts older than 30 days are deleted.

**Structured questions (`ask_user`).** Present in interactive mode only; the `-p` tool list lacks it (`.gm/requests.jsonl`).
- Parameters: `{questions:[{question, header, type:"choice"|"text"|"yesno", options:[{label,description}], multiSelect?, placeholder?}]}` (`chunk-ZNXJHYID.js:295905-295972`).
- The result returned to the model is `JSON.stringify({answers: this.userAnswers})`, keyed by question index (`:352044`).
- Observed (`chats/session-…-0da2baf8.jsonl`, Down then Enter in a pty):
  - The `gemini` record `e24e755a…` holds `toolCalls:[{id:"ask_user__ask_user_1797039107786_0", name:"ask_user", args:{questions:[{question:"PDD question: pick one?",…}]}, status:"success", result:[{functionResponse:{response:{output:"{\"answers\":{\"0\":\"beta\"}}"}}}], resultDisplay:"**User answered:**\n  PDDQ: PDD question: pick one?\n    → beta"}]`.
  - It is followed by a `user` record with the same `functionResponse`.
- So both the question and the chosen answer are stored verbatim, under one tool-call id.

## 4. Revisit

**Resume by id: `gemini --resume <uuid>` (`-r`).** It also accepts `latest` or an index.
- The error text lists `--resume {number}, --resume {uuid}, or --resume latest` (`chunk-OK5CYNMV.js:31410-31415`).
- Observed: `gemini --resume e4e77fcd-f304-4e6d-a853-566a5141588e -p "again"` appended to that same session file (`.gm/run2.out`).
- `--list-sessions` prints `1. run env (Just now) [e4e77fcd-…]`.
- `/resume` in the TUI opens the session browser dialog (`chunk-O37JZ627.js:59791-59798`).

**Open at a message: none.** `/rewind` truncates the conversation; it is not a viewer.

## 5. UI for extensions

**No panel, dialog or overlay API.**
- Extensions are declarative: MCP servers, context files, TOML commands, hooks, skills, sub-agents, policies, themes (earlier `gemini.md §3`).
- Built-in dialogs (`custom_dialog`, `sessionBrowser`) are not exposed to extensions.

**Extension slash commands always submit a prompt.** `commands/<name>.toml` must contain `prompt` (`TomlCommandDefSchema`, `chunk-O37JZ627.js:33384-33390`), and its action returns `type: "submit_prompt"` (`:33620`, `:33636`).

**Printing text without a model turn: verified workaround.** Pair the TOML command with an extension `BeforeAgent` hook.
- Command: `commands/pddx.toml` with `prompt = "@@PDDX-STATUS@@ {{args}}"`.
- Hook: `hooks/hooks.json` with `BeforeAgent` running a script. On the marker the script prints `{"decision":"deny","reason":"…","systemMessage":"<text>"}`.
- Observed in a pty (`.gm/drive3.log`), on typing `/pddx`:
  ```
  ℹ PDDX-SYSMSG step 1 ok / step 2 open [pddx-status]
  ⚠  Agent execution blocked: PDDX-SYSMSG step 1 ok / step 2 open
  ℹ This request failed. Press F12 for diagnostics, …
  ```
- No model request was made: `.gm/requests.jsonl` was empty for that run.
- Docs, `bundle/docs/hooks/reference.md:145-161`: BeforeAgent `decision:"deny"` blocks the turn and "discard[s] the user's message (it will not appear in history)".
- Downsides: it shows the two warning lines, plain text only (ANSI is not rendered, per the earlier finding), and is not interactive.

## 6. Verdict

**What the experience can be.** Gemini cannot show a modal or a navigable panel. The best is a **printed list**: `/pdd-status` (TOML command) plus a `BeforeAgent` deny hook prints the steps and decisions as plain `systemMessage` lines without a model turn, at the cost of an "Agent execution blocked" warning. `/pdd-status show <n>` can print one resolved message preview the same way.

**How exactly a reference resolves.** Exact message and tool call are possible.
- **Steps:**
  - The shell has no session-id variable.
  - The transcript is written synchronously, so `pdd-kit` (or an `AfterTool` hook given `session_id` and `transcript_path`) can locate its own `toolCalls[].id` and the enclosing message `id`.
  - Store `sessionId` (from the file header or the hook), the message `id`, `toolCallId`, `timestamp` and the transcript path.
- **Decisions asked through `ask_user`:** exact. The question and `{"answers":{…}}` are stored verbatim on the tool call.
- **Answers given in plain chat:** the nearest `user` record by time.
- **Risks:** `/rewind`, resume-time rewrites and 30-day retention can make a reference dangle. The viewer should fall back to session-only (`gemini --resume <uuid>`).
