# OpenCode: links from /pdd-status back to the chat

**Release checked:** `opencode-ai` **1.19.6**, installed at `~/.pdd-kit-agents/npm/node_modules/opencode-ai` (binary `opencode-linux-x64/bin/opencode`); plugin types `@opencode-ai/plugin` / `@opencode-ai/sdk` 1.19.6 in the worktree's `node_modules`. Source tag `v1.19.6` = `f4e363c8295fa90a03dddc451882fffe8fbce357`; `O` below = `https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages`. Where I quote the installed binary, the text comes from `strings` on it (saved to `/tmp/pdd-agent-research/links/src/opencode-1.19.6.strings`). OpenCode 2.x (v2.5.1) is **not installed**; one 2.x note below is from source at tag `d98c6c18…` only.

## 1. Session id in the shell tool

**1.19.6 sets no session variable of its own.** The shell tool's env is `process.env` plus whatever plugins add through the `shell.env` hook, and that hook **is given the session id and the tool-call id**:

- [O/opencode/src/tool/shell.ts#L416-L426](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/tool/shell.ts#L416-L426):
  ```ts
  const shellEnv = Effect.fn("ShellTool.shellEnv")(function* (ctx: Tool.Context, cwd: string) {
    const extra = yield* plugin.trigger("shell.env", { cwd, sessionID: ctx.sessionID, callID: ctx.callID }, { env: {} })
    return { ...process.env, ...extra.env }
  ```
  Same code in the installed binary: `ShellTool.shellEnv")(function*(T,k){let b=yield*s.trigger("shell.env",{cwd:k,sessionID:T.sessionID,callID:T.callID},{env:{}});return{...process.env,...b.env}}`.
- Hook type, installed `@opencode-ai/plugin/dist/index.d.ts:242-248`: `"shell.env"?: (input: { cwd: string; sessionID?: string; callID?: string }, output: { env: Record<string, string> }) => Promise<void>`.
- `callID` is the provider's tool-call id: `callID: options.toolCallId` ([O/opencode/src/session/tools.ts#L59-L64](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/session/tools.ts#L59-L64)); the same value is stored on the tool part, `callID: input.id` ([O/opencode/src/session/processor.ts#L236-L245](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/session/processor.ts#L236-L245)). `Tool.Context` also has `messageID` (tools.ts#L61) but `shell.env` does not pass it.
- The only process-wide vars OpenCode sets are `OPENCODE=1` and `OPENCODE_PID` ([O/opencode/src/index.ts#L76-L77](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/index.ts#L76-L77)).
- pdd-kit's plugin already implements `shell.env` (`apps/opencode-plugin/index.ts:25-27`, `async ({ cwd }, output)`), so adding `output.env.PDD_AGENT_SESSION = sessionID` and `output.env.PDD_AGENT_CALL = callID` there gives the skill's command both ids. (Plugin-defined names; nothing built in.)
- OpenCode 2.5.1 (source only, not installed) sets `OPENCODE_SESSION_ID = context.sessionID` itself (`packages/core/src/tool/plugin/shell.ts:571` at tag `d98c6c18`), but not the call id.

## 2. Hook fallback

Yes. Server-plugin hook `"tool.execute.after"(input: { tool, sessionID, callID, args }, output: { title, output, metadata })` (installed `index.d.ts:249-258`), fired after each tool ([O/opencode/src/session/tools.ts#L121-L125](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/session/tools.ts#L121-L125); binary: `"tool.execute.after",{tool:I.id,sessionID:Q.sessionID,callID:Q.callID,args:v}`). The shell tool's id is `"bash"` ([O/opencode/src/tool/shell/id.ts#L16](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/tool/shell/id.ts#L16)), so `args.command` shows whether it was `pdd-kit tool progress record`.

There is **no transcript path** in the input, but none is needed: the plugin gets `client` (an SDK client for the running server, installed `index.d.ts:36-46`) with `client.session.messages(...)`/`client.session.message(...)` (installed `@opencode-ai/sdk/dist/gen/sdk.gen.d.ts:170,178`). So a hook can stamp `{agent:"opencode", session: sessionID, call: callID, at}` on the step after the command, without the model. (Earlier finding: hooks cannot put text on screen.)

## 3. Transcript

- **Storage:** one SQLite database for all projects, `~/.local/share/opencode/opencode.db` (XDG data dir). Run by me with a throwaway HOME: `opencode db path` printed `$TMPHOME/.local/share/opencode/opencode.db`. Source: `path()` ([O/core/src/database/database.ts#L43-L55](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/core/src/database/database.ts#L43-L55)); non-release channels use `opencode-<channel>.db`, and `OPENCODE_DB` overrides. **Not keyed by cwd**: a `session` row has `directory` and `project_id` columns ([O/core/src/session/sql.ts#L22-L35](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/core/src/session/sql.ts#L22-L35)).
- **Tables:** `message(id, session_id, time_created, time_updated, data JSON)` and `part(id, message_id, session_id, time_created, time_updated, data JSON)` ([sql.ts#L68-L98](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/core/src/session/sql.ts#L68-L98)). Confirmed on the installed release with `opencode db "select name, sql from sqlite_master where name in ('message','part','session')"`.
- **Ids:** `ses_…`, `msg_…`, `prt_…`, all "ascending" (time-sortable) ids ([O/schema/src/v1/session.ts#L17-L25](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/schema/src/v1/session.ts#L17-L25)). A tool call is a `part` whose `data` is `{type:"tool", callID, tool, state:{status, input, output, metadata, time:{start,end}}}` ([session.ts#L277-L322](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/schema/src/v1/session.ts#L277-L322)); the part is written as `pending` before the tool runs (processor.ts#L236-L245). So `callID` → `part` → `message_id` → the assistant message, and the user message before it.
- **Readable by another process:** yes. WAL mode with `busy_timeout = 5000` ([database.ts#L27-L29](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/core/src/database/database.ts#L27-L29)); `opencode db "pragma journal_mode"` returned `wal`. Ways in: open the file read-only with any SQLite client; `opencode db "<sql>" --format json`; `opencode export [sessionID]` ("export session data as JSON", `opencode --help`); or the server API through the SDK.
- **Ask-the-user tool:** built-in `question` tool ([O/opencode/src/tool/question.ts#L22-L41](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/opencode/src/tool/question.ts#L22-L41)). The questions are the tool part's `state.input.questions`; the chosen answers are `state.metadata.answers` and also in `state.output` as text: `User has answered your questions: "<q>"="<answer>", …`. Both live in the same `part` row, findable by `callID`.

## 4. Revisit

- `opencode -s <id>` / `opencode --session <id>` ("session id to continue"); `--fork` to fork when continuing; `-c/--continue` for the last session (`opencode --help`, run by me).
- **No flag to open at a message.** In the TUI, `/timeline` ("Jump to message", keybind `<leader>g`) lists the session's messages ([O/tui/src/routes/session/index.tsx#L476-L480](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/routes/session/index.tsx#L476-L480), [O/tui/src/config/keybind.ts#L91](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/config/keybind.ts#L91); binary: `title:"Jump to message",value:"session.timeline",category:"Session",slash:{name:"timeline"}`). It's a built-in command, not a plugin API taking a message id.

## 5. UI (TUI plugin, 1.19.6)

From the installed `@opencode-ai/plugin/dist/tui.d.ts`:
- **Slash command, no model turn:** `api.keymap.registerLayer({ commands: [{ name, title, namespace: "palette", slashName: "pdd-status", run() {…} }] })`. `slashName` on a `palette` command becomes `/pdd-status` in the prompt's slash list ([O/tui/src/keymap.tsx#L262-L290](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/keymap.tsx#L262-L290)); built-in example `/diff` ([O/tui/src/feature-plugins/system/diff-viewer.tsx#L1053-L1070](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/feature-plugins/system/diff-viewer.tsx#L1053-L1070); binary contains `slashName:"diff"`). The `Keymap` type comes from `@opentui/keymap` (`tui.d.ts:35`), which is not installed, so its exact signature is unverified. Deprecated but still typed: `api.command.register(() => TuiCommand[])` with `slash?: { name, aliases? }` and `onSelect?(dialog)` (`tui.d.ts:45-73`).
- **Keyboard-navigable dialog:** `api.ui.dialog.replace(render: () => JSX.Element, onClose?)` and `api.ui.DialogSelect<Value>({ title, options: { title, value, description?, footer?, category? }[], onMove?, onSelect?, … })`, plus `Dialog`, `DialogAlert`, `DialogConfirm`, `DialogPrompt`, `toast` (`tui.d.ts:74-130`, `476-487`). `onMove` fires as the highlight moves, so a list with a live preview (in `description`/`footer`, or a second dialog on select) fits.
- Data inside the TUI: `api.client` (`OpencodeClient`, `tui.d.ts:492`) can read session messages; `api.route.navigate(name, params)` (`tui.d.ts:472-475`).
- Setup caveat from the earlier report: in 1.19.6 a TUI plugin must be listed in `tui.json`, not `opencode.json`.

## 6. Verdict

OpenCode 1.19.6 can have a **modal**: a TUI plugin registers `/pdd-status` (`slashName`), opens `api.ui.dialog.replace(() => <DialogSelect …/>)` listing steps and decisions, and a selection opens a read-only preview. Resolution can be **exact**: `shell.env` hands the plugin `sessionID` + `callID` for every shell command, so pdd-kit's existing `shell.env` hook can export them and the skill's "here and now" command prints a reference with the tool-call id; the `tool.execute.after` hook can stamp steps without the model. The viewer finds `part.data.callID = <id>` in `opencode.db` (or via `client.session.messages`), giving the tool call, its assistant message and the user message before it; a `question` part gives the question and chosen answer. Not possible: opening OpenCode at that message (only `--session <id>`, then `/timeline` by hand).

## Gaps
- TUI not exercised (the earlier report could not get 1.19.6's TUI to draw in a pty). `registerLayer`/`DialogSelect` claims rest on the installed `.d.ts` and the v1.19.6 source, not on a run.
- No model calls, so no real session rows were inspected; the schema is from the installed DB's `sqlite_master` and the source.
- OpenCode 2.x is not installed; only its `OPENCODE_SESSION_ID` line was checked.
