# Claude Code 2.1.341: links from /pdd-status back to the chat

## Evidence

- **Binary.** `~/.pdd-kit-agents/npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe`, version 2.1.341, sha256 prefix `7ed575937424744e244f` (the same build as `../claude.md`). It's a Bun bytecode build, so the code can't be read; "@N" is a byte offset to a readable string.
- **Plugin API types.** `d.ts:N` is a line in `/tmp/pdd-agent-research/cc/claude-code-2.1.341-mods-index.d.ts`, which Claude Code itself wrote ("// Written by Claude Code 2.1.341.").
- **Runs.** I ran the installed `claude` in tmux with a throwaway HOME (`/tmp/cclinks.x0pJ`). It talked to a local fake Messages API (`links/cc/fake_api.py`), so there were no logins and no model calls. On a keyword, the fake answers with a `Bash` tool_use or an `AskUserQuestion` tool_use.
  - The runner and plugins are in `links/cc/{run.sh,plug,modref}`.
  - Output is in `links/cc/out/` (`bash-env.txt`, `at-run.txt`, `ref-run.txt`, `pre.log`, `post.log`, `api.log`, `debug.log`).
  - Transcripts are in `/tmp/cclinks.x0pJ/.claude/projects/-tmp-pdd-agent-research-links-cc-proj/`.

## 1. Session id in the shell tool

- **Session id: yes, `CLAUDE_CODE_SESSION_ID`.** I had the model's `Bash` call run `env | sort` (`out/bash-env.txt`). It contained `CLAUDE_CODE_SESSION_ID=ee072434-…`, which equals the transcript file name `ee072434-….jsonl`.
  - The same dump also had `CLAUDECODE=1`, `CLAUDE_PID`, `CLAUDE_CODE_CHILD_SESSION=1`, `CLAUDE_CODE_SESSION_ATTENDED=1`, `CLAUDE_CODE_ENTRYPOINT=cli` and `CLAUDE_EFFORT`.
  - `d.ts:5140-5142` (`$.process.hookEnv`) lists the same set as "the variables that name the session".
  - I couldn't find where the env is built, because the JS is bytecode.
- **No message, turn or tool-call id.** No variable in that dump carries the tool_use id (`toolu_…`), prompt id or message uuid.
  - The string `CLAUDE_CODE_TOOL_USE_ID` does exist (@101006421), but only next to policy-helper strings, and it wasn't set for `Bash`.
- **It can be added: verified.** A plugin `PreToolUse` hook gets `tool_use_id` and `prompt_id` on stdin. Its `hookSpecificOutput.updatedInput` replaces the tool's arguments (`d.ts:12690-12695`).
  - My hook (`plug/hooks/pre.py`) prefixed the command with `export PDD_KIT_TOOL_USE_ID=<id> PDD_KIT_PROMPT_ID=<id>;`.
  - The command then printed `PDDREF sid=e0e832d0-… tuid=toolu_7 pid=7bcd42bc-…` (`out/ref-run.txt`).
  - The transcript keeps the model's **original** command (line 33 of `e0e832d0-….jsonl`), so the rewrite doesn't show there. The user does see the rewritten command in `PostToolUse.tool_input`.
- **Caveat: inherited env.** The shell inherits the launcher's environment. My dump also held the *parent* agent's `PI_SESSION_ID` and `ATOMIC_SESSION_ID`. A reference command must prefer `CLAUDE_CODE_SESSION_ID` (or `CLAUDECODE=1`) over any other agent's variable.

## 2. Hook fallback

- **PostToolUse stdin (observed, `out/post.log`).** It holds `session_id`, `transcript_path`, `cwd`, `prompt_id`, `permission_mode`, `tool_name`, `tool_input`, `tool_response` (with `stdout`), `tool_use_id` and `duration_ms`. The type is `d.ts:12543-12554`.
- **Environment.** As in `../claude.md`: `CLAUDE_CODE_SESSION_ID`, `CLAUDE_PROJECT_DIR`, `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA`.
- **Stamping without the model: yes.** A plugin `PostToolUse` hook with matcher `Bash` can stamp the reference by itself:
  1. Check that `tool_input.command` contains `pdd-kit tool progress record`.
  2. Run `pdd-kit` to attach `{agent:"claude", session_id, tool_use_id, prompt_id, transcript_path, time}` to the step just written.
- **Lighter alternative.** The `PreToolUse` rewrite in §1 gives the `record` command itself the ids. That needs no later matching.
- **Mod alternative.** A mod's `tool.call` hook also sees `tool_use_id` (`d.ts:1536-1539`).

## 3. Transcript

- **Path.**
  - The file is `$CLAUDE_CONFIG_DIR or ~/.claude` + `/projects/<project-key>/<session-id>.jsonl`. The `$CLAUDE_CONFIG_DIR or ~/.claude` wording is the binary's own (@101397375).
  - The project key is the cwd with `/` turned into `-`: `/tmp/pdd-agent-research/links/cc/proj` became `-tmp-pdd-agent-research-links-cc-proj`. I didn't find the exact rule for other characters or long paths.
  - So a resolver should use the hook's `transcript_path`, or glob `projects/*/<session-id>.jsonl`, as I did in `at-run.txt`.
  - `~/.claude/sessions/<pid>.json` maps a live pid to `{sessionId,cwd,…}` (observed).
- **Format.** JSONL, one object per row.
  - **Message rows** (`type:"user"|"assistant"`) carry `uuid`, `parentUuid`, `timestamp` (ISO, ms) and `sessionId`.
  - **User rows** add `promptId`.
  - **Assistant rows** add `message.id` (the API's `msg_…`) and `message.content[]`, where a tool_use block holds `id:"toolu_…"`.
  - **Tool results** are user rows with `content[].tool_use_id`, the tool's `stdout` as text, `toolUseResult` and `sourceToolAssistantUUID`.
  - **Other row types** are interleaved: `attachment`, `system`, `api-request`, `last-prompt` and others.
  - The hook's `prompt_id` equals the `promptId` of the user row that started the turn (`7bcd42bc-…` on lines 30 and 35).
- **Readable from another process: yes, but late.** I read it while the session ran, but writes lag.
  - At the moment the `Bash` command ran, its own assistant `tool_use` row (`toolu_1`) was **not yet in the file**. The file ended at an older `api-request` row (`out/at-run.txt`). The row appeared right after, timestamped 01:26:48.987, before dispatch at 48.996 (`debug.log` line 476).
  - So the shell command can't look itself up during its own run. A later viewer can.
  - A good key for the later lookup is the `tool_result` text: the reference the command printed is stored verbatim as `tool_result.content`.
- **AskUserQuestion (observed, lines 42-43 of `ee072434-….jsonl`).**
  - The question is the assistant tool_use `input.questions[] {question, header, options[{label,description}], multiSelect}` with `id:"toolu_ask7"`.
  - The answer is the next user row, whose `toolUseResult` is `{"questions":[…],"answers":{"Which refund rule applies?":"Store credit"},"annotations":{}}`.
  - That row's `message.content[0]` is a `tool_result` with the same `tool_use_id` and the text `"Which refund rule applies?"="Store credit"`.
  - Both rows have `uuid` and `timestamp`.
- **From a mod, at runtime (verified).**
  - `$.session.messages({ last: 6 })` returned rows whose `uuid` equals the transcript `uuid`s (`/pddrefs` run).
  - `$.session.messages({ id: "<other session id>" })` returned 14 rows of an **earlier** session, each with `handle` = that row's transcript uuid (`/pddold` run).
  - It is denied unless the module's source also calls `$.fs.read` ("it passes as $.fs.read, and its hooks module does not call it (host rule)"). Documented at `d.ts:17767-17785`: "Another session is one saved for this project".

## 4. Revisit

- **Help output.**
  - `-r, --resume [value]` resumes by session ID or name; `-c, --continue` continues the most recent in the cwd.
  - `--fork-session` gives a new id when resuming.
  - `--session-id <uuid>` and `--from-pr` also exist.
- **No flag opens at a given message.**
  - Hidden flags exist: `--resume-session-at <message id>` and `--rewind-files <user-message-id>` (@101991500).
  - The binary says it is for print mode and truncates: "With --resume-session-at in print mode: … the truncating resume intends to discard" (@100559609).
  - That is a fork/rewind, not a preview, so it isn't suitable.

## 5. UI for a plugin ("mods": `hooks/hooks.json` `"modules": [...]`)

- **Slash command that prints with no model turn (verified).**
  - Register it with `$.command.register(command: CommandSpec): Promise<{command, dispose}>` (`d.ts:4400-4418`; spec at `d.ts:2603-2650`).
  - Serve it with `on('command.run', { command: 'pddrefs' }, …)` returning `CommandRunResult {text?, context?, isTextDisplayOnly?: true, exitCode?}` (`d.ts:2543-2590`).
  - `/pddrefs` printed 7 lines under `pddref:` and the fake API got **no** request (api.log 22 to 22 lines).
- **Keyboard-navigable pane (verified).**
  - Open it with `$.ui.open(pane: PaneOpenArgs): Promise<UiOpenResult>`, where `PaneOpenArgs` is `{id, title?, focus?, closeOnEscape?, holdToasts?, backgroundColor?, rows?, columns?, placement?, wait?}` (`d.ts:3384-3414`, `d.ts:11017-…`).
  - Draw it from `on('ui.render', {component:'Pane'}, ($,e)=> …)` with `$.ui.resolve(e)` elements `Box, Text, Button, Input, Select, Link, Code, Markdown, Progress, Client, Raster, Image` (terminal table, `d.ts:5655-5676`).
  - `Select` takes `{key, label?, options:{value,label?}[], value?, autoFocus?, onSelect(value,e)}`.
  - `/pddpane` opened a framed pane beside the transcript at 130 columns. The debug log shows "ui.open pddref pddrefs (asked, 130 columns): placed" and "ui.focus Pane pddrefs … moved". Down, Down, Enter fired `onSelect` (picked row 2). There was still no model request.
- **Close and other helpers.** Use `$.ui.close({id})`. Others are `$.ui.toast`, `$.ui.log` (a dim transcript row, not sent to the model) and `$.ui.place`.
- **`$.ui.ask(question, options)`.** It reuses the AskUserQuestion dialog (`d.ts:3295-3311`).
- **Markdown plugin commands** (`commands/*.md`) are prompts, so they start a model turn.
- **Limits.**
  - Mods need the full TUI. `$.ui.status` is "not available in a headless (-p / SDK) session yet" (@109221911, from `../claude.md`).
  - Loading with `--plugin-dir` writes `.claude-plugin/types/` into the plugin (`../claude.md`).
  - `claude plugin validate <dir>` passed for `links/cc/modref`.
  - Note: `../IMPLEMENT.md` records the person's earlier "No Claude mod" decision for the status line; using a mod here would reopen that decision.

## 6. Verdict

Claude Code 2.1.341 can do the full experience in its own UI:

- **The view.** A plugin mod can register `/pdd-status` and answer it with no model turn: either printed text (`isTextDisplayOnly`), or a focusable pane with a `Select` of steps and decisions.
- **The preview.** On select, the pane renders the referenced message, read in-process with `$.session.messages()` for this session or `$.session.messages({id})` for an earlier session of the same project.
- **Resolution: the exact message.** Capture `CLAUDE_CODE_SESSION_ID` from the shell plus the `tool_use_id` and `prompt_id`. Get those from a `PreToolUse` `updatedInput` rewrite or a `PostToolUse` stamp (both seen working). Resolve later through the transcript row whose `tool_use_id`/`uuid` matches, or by finding the printed reference inside `tool_result.content`.
- **Decisions.** The AskUserQuestion question and answer are exact rows with `uuid` and `timestamp`.
- **Without a hook.** The model-run command gets only the session id and time. That gives nearest-by-time, made exact once the reference text is matched in the stored `tool_result`.
- **Fallback.** Without the mod (or in `-p`/SDK), `/pdd-status` can only be a printed list from a markdown command (a model turn), plus `claude --resume <id>` to revisit the session.

## Gaps

- **No real model or account.** Tool calls came from the fake API.
- **Tool-call id format.** Real tool_use ids would be `toolu_…` from the API; the fake's ids were not globally unique.
- **Project-key rule.** I didn't establish it beyond `/` to `-`.
- **Lag after a tool row.** I didn't measure how long the transcript lags after the tool row.
- **Mods in other places.** I didn't test a mod pane in VS Code, Desktop or an untrusted folder.
