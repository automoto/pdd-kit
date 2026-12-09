# `ast_grep` and `pdd-kit mcp`

This guide is for contributors who change the `ast_grep` tool, its native module, or its MCP server. To use the tool, see [Structural source search](../../packages/core/docs/ast-grep.md).

## Where the code lives

| Part | Path | What it owns |
| --- | --- | --- |
| Native module | `packages/natives/` | The Rust napi-rs search, its `roots` fence and the 62 grammars. `binding.mjs` loads it, and names the fix when nothing loads. |
| Tool | `packages/core/src/tools/ast-grep.ts` | `astGrepTool` (name, label, description, prompt snippet, guidelines, TypeBox parameters), `runAstGrep`, `astGrepSummary`, and `structuralMatches` and `nodesOfKinds` for the backends |
| MCP server | `packages/core/src/mcp/server.ts` | `runMcpServer`, which `pdd-kit mcp` runs: newline-delimited JSON-RPC on stdin and stdout |
| Usage page | `packages/core/docs/ast-grep.md` | What people and agents read. `astGrepTool.promptSnippet` names its installed path. |

## How each agent gets the tool

Every integration uses `astGrepTool` and `runAstGrep` unchanged, so the model sees one name, description and parameter set.

- **Atomic, Pi, OpenCode and Amp** register `astGrepTool` natively and call `runAstGrep(params, { cwd, signal })`. A thrown `ToolError` is the call's error. Atomic, Pi and OpenCode show `astGrepSummary(details)` as the one-line result.
- **Other agents** start `pdd-kit mcp` over stdio. It lists one tool, `ast_grep`, with `astGrepTool.parameters` as the input schema, and puts the prompt snippet and guidelines in `instructions`.

## Rules for the MCP server

- **stdout carries only the protocol.** Diagnostics go to stderr. A stray line on stdout drops the connection.
- **Without the `roots` capability, the working folder.** A client that does not declare `roots` gets relative paths from the folder that started the server, with no fence. If `PLUGIN_ROOT` is set and that folder is inside it, a relative path gets a tool error that asks for an absolute path. Launchers can set the working folder instead.
- **Fixable errors are tool results.** Bad arguments, URL paths, paths outside the roots, missing paths and a missing native module return `isError: true` and a message for the model. Only an unknown tool or method is a JSON-RPC error.
- **Cancellation drops the answer.** `notifications/cancelled` stops the search, and the request gets no response.
- **Closing stdin ends the server**, after pending calls answer.
- **Protocol version:** the client's, if it is `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` or `2024-10-07`. Otherwise, the newest.
- **Hand-written, not the MCP SDK.** It serves one tool over stdio, and the SDK would add its schema, telemetry and HTTP code to each session's startup. The tests use the SDK's client.

### The roots fence

When the client declares `roots`, these rules apply:

- The server sends `roots/list` after `notifications/initialized` or at the first call, and again on `notifications/roots/list_changed`.
- Calls stay inside the listed local folders. Relative paths resolve from the first folder.
- A path out of the folders is refused: absolute, `..`, through a symbolic link, or a glob's folder. A directory walk skips each file whose real path is outside them or cannot be resolved (the native `roots` option).
- A root that is not a local file URL is left out. Until the client lists a local folder, every call is refused.
- Each new request withdraws the earlier roots until the client answers.
- A call waits for the latest request's answer, at most 5 seconds each time. Then the server forgets the request. A late or replaced answer changes nothing.

## Build and test

Run these commands from the repository root:

```bash
npm install
npm run build:native                              # the native module, from source (stable Rust and a C compiler)
node --test packages/core/test/ast-grep*.test.ts  # the tool against the fixtures in packages/core/test/fixtures/ast-grep
node --test packages/core/test/mcp.test.ts        # pdd-kit mcp through the MCP SDK client, and over raw stdio
(cd packages/natives && cargo test)               # the Rust unit tests
```

Tests that need the native module use `{ skip: needsNativeAddon }` from `tests/support/native-addon.ts`. They skip off CI when the module is not built, and fail on CI.

## Change the tool

- **A description pattern** must match code of its language in `packages/core/test/fixtures/ast-grep/`, with no parse issues. `packages/core/test/ast-grep.test.ts` checks the list against the description, so add a fixture with each pattern.
- **A grammar:** pin its crate in `packages/natives/Cargo.toml`, or vendor its parser under `packages/natives/vendor/` and build it in `build.rs`. Map its extensions in `src/language.rs`. Add a fixture case to `language::tests` and to the description's language list.
