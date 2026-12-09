# `ast_grep` and `pdd-kit mcp`

This guide is for contributors who change the `ast_grep` tool, its native module, or its MCP server. To use the tool, see [Structural source search](../../packages/core/docs/ast-grep.md).

## Where the code lives

| Part | Path | What it owns |
| --- | --- | --- |
| Native module | `packages/natives/` | The Rust napi-rs search, its `roots` fence and the 62 grammars, and the writes `pdd-kit tool verus scaffold` makes through folder handles (`src/contained.rs`). `binding.mjs` loads it, and names the fix when nothing loads. |
| Tool | `packages/core/src/tools/ast-grep.ts` | `astGrepTool` (name, label, description, prompt snippet, guidelines, TypeBox parameters), `runAstGrep`, `astGrepSummary`, and `structuralMatches` and `nodesOfKinds` for the backends |
| MCP server | `packages/core/src/mcp/server.ts` | `runMcpServer`, which `pdd-kit mcp` runs: newline-delimited JSON-RPC on stdin and stdout |
| Usage page | `packages/core/docs/ast-grep.md` | What people and agents read. `astGrepTool.promptSnippet` names its installed path. |

## How each agent gets the tool

Every integration uses `astGrepTool` and `runAstGrep` unchanged, so the model sees one name, description and parameter set.

- **Atomic, Pi, OpenCode and Amp** register `astGrepTool` natively and call `runAstGrep(params, { cwd, signal })`. A thrown `ToolError` is the call's error. Atomic, Pi and OpenCode show `astGrepSummary(details)` as the one-line result.
- **Claude Code, Codex, Copilot CLI, Droid, Gemini CLI and Kiro CLI** start `pdd-kit mcp` over stdio, as their integration configures it (see [Agent integrations](agent-integrations.md)). It lists one tool, `ast_grep`, with `astGrepTool.parameters` as the input schema, and puts the prompt snippet and guidelines in `instructions`.

## Rules for the MCP server

- **stdout carries only the protocol.** Diagnostics go to stderr. A stray line on stdout drops the connection.
- **Without the `roots` capability, the working folder.** With MCP's `roots` capability, a client names the folders that a server may use. A client that does not declare `roots` gets relative paths from the folder that started the server, with no fence. Some agents start a plugin's server in the plugin's folder and set `PLUGIN_ROOT` to it. That folder is not a project. So when the working folder is inside `PLUGIN_ROOT`, a relative path gets a tool error that asks for an absolute path. A plugin's launcher can start the server in the project folder instead.
- **Fixable errors are tool results.** Bad arguments, URL paths, paths outside the roots, missing paths and a missing native module return `isError: true` and a message for the model. Only an unknown tool or method is a JSON-RPC error.
- **Cancellation drops the answer.** `notifications/cancelled` stops the search, and the request gets no response.
- **Closing stdin ends the server**, after pending calls answer.
- **Protocol version:** the client's, if it is `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` or `2024-10-07`. Otherwise, the newest.
- **Hand-written, not the MCP SDK.** It serves one tool over stdio, and the SDK would add its schema, telemetry and HTTP code to each session's startup. The tests use the SDK's client.

### The roots fence

When the client declares `roots`, a call stays inside the local folders that the client lists.

<details>
<summary>The rules of the fence</summary>

When the client declares `roots`, these rules apply:

- The server sends `roots/list` after `notifications/initialized` or at the first call, and again on `notifications/roots/list_changed`.
- Calls stay inside the listed local folders. Relative paths resolve from the first folder.
- A path out of the folders is refused: absolute, `..`, through a symbolic link, or a glob's folder. A directory walk skips each file whose real path is outside them or cannot be resolved (the native `roots` option).
- A root that is not a local file URL is left out. Until the client lists a local folder, every call is refused.
- Each new request withdraws the earlier roots until the client answers.
- A call waits for the latest request's answer, at most 5 seconds each time. Then the server forgets the request. A late or replaced answer changes nothing.

</details>

## Build and test

Prepare a checkout as [CONTRIBUTING.md](../../CONTRIBUTING.md#prepare-a-checkout) says: Node.js 24.20 or later, stable Rust, a C compiler, and `npm ci`. Then run these commands from the repository root:

```bash
npm run build:native                              # the native module, from source
node --test --test-force-exit packages/core/test/ast-grep*.test.ts  # the tool, against the fixtures in packages/core/test/fixtures/ast-grep
node --test --test-force-exit packages/core/test/mcp.test.ts        # pdd-kit mcp, through the MCP SDK client and over raw stdio
npm run test --workspace @githubnext/pdd-kit-natives                # the Rust unit tests
```

A passing run ends with `fail 0`. A test that needs the native module skips without it, and fails instead when the `CI` environment variable is set. `needsNativeAddon`, in `tests/support/native-addon.ts`, holds this rule.

In a checkout, when the native module does not load, the error starts with `PDD Kit can't load its native module for PLATFORM`, where `PLATFORM` is the host, such as `linux-x64-gnu`. The fix is `npm run build:native`. For the other steps, see [If the module does not load](../../packages/natives/README.md#if-the-module-does-not-load). For the errors of an installed PDD Kit, see [Fix a missing native module](../../packages/core/docs/ast-grep.md#fix-a-missing-native-module).

## Change the tool

- **A description pattern** must match code of its language in `packages/core/test/fixtures/ast-grep/`, with no parse issues. `packages/core/test/ast-grep.test.ts` checks the list against the description, so add a fixture with each pattern.
- **A grammar:** pin its crate in `packages/natives/Cargo.toml`, or vendor its parser under `packages/natives/vendor/` and build it in `packages/natives/build.rs`. Add it to `packages/natives/src/language.rs` with a test case, and to the "Every language" list in `astGrepTool`'s description. For the full steps, see [Add a grammar](../../packages/natives/README.md#add-a-grammar).
