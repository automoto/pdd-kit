# The core package

This guide is for contributors who change `packages/core` (`@githubnext/pdd-kit-core`), the part of PDD Kit that no agent owns. Integrations import it or run its command. It imports no agent's SDK.

## What it holds

| Path | What it owns |
| --- | --- |
| `bin/` | `pdd-kit.mjs` and its wrappers `pdd-kit` (sh, Git Bash), `pdd-kit.ps1`, `pdd-kit.cmd`. The root `bin/pdd-kit.mjs` forwards here. |
| `src/cli.ts` | The command line, `help` and `--version` |
| `src/session.ts` | `sessionEnvironment` and `pldbServer` |
| `src/backends/` | The five backends (`verus`, `lemmascript`, `pulse-c`, `pulse-csharp`, `tla`), routing, pinned installs, and `pdd-kit tool` (`tool-cli.ts`) |
| `src/plans/` | `pdd-kit tool plan check`: the plan's shape, Glossary, and scenarios against the unit's tests |
| `src/workflows/lib/` | Mutation testing, differential probes, verdicts and the spec-quality gate |
| `src/tools/`, `src/mcp/` | `ast_grep` and `pdd-kit mcp` ([ast-grep.md](ast-grep.md)) |
| `docs/` | The installed user guides that help text points to: `readable-plan.md`, `proof-backends.md`, `spec-quality.md`, `ast-grep.md` |
| `scripts/` | Files the backends run: the Verus bundle installer, archive unpacking, tree hashing, trust-gate body generators |
| `node.mjs` | The Node.js entry. Node.js does not strip types under `node_modules`, so it loads `register-typescript.mjs` first. Bun and TypeScript-loading agents take `src/index.ts`. |

## What it exports

`src/index.ts` is the whole API. A test fails when `node.mjs` lists other names.

- `sessionEnvironment({ cwd, env?, home? })`: the folders that an agent puts first on `PATH`, in order, and the variables that it sets.
  - First the pinned Verus bundle, when installed where only the person writes (the tools folder, else `~/.local/verus`), then the `pdd-kit` folder. It sets `VERUS_Z3_PATH` unless set.
  - It installs nothing, and never puts a project folder on `PATH`: a repository can hold a `.verus` folder with any `version.json`.
- `pldbServer`: the `pldb` MCP server.
- `pddKitBinDirectory`: the `pdd-kit` command's folder.
- `astGrepTool`, `astGrepParams`, `runAstGrep`, `astGrepSummary`, `astGrepDoc` and `ToolError`: `ast_grep` for the native integrations.

## The `pdd-kit` command

- `pdd-kit tool [BACKEND TOOL [ARG…]]` (`src/backends/tool-cli.ts`): a backend's tools, such as `report`, `trust`, `tlc`, `mutate`, `spec-quality`, `knowledge` and `source`, plus `backend`, `plan check` and `env`. `pdd-kit tool --help` lists them.
- `pdd-kit tool env [--shell sh|powershell]`: prints `sessionEnvironment` as shell lines. A session hook can run it, such as `pdd-kit tool env >> "$CLAUDE_ENV_FILE"`. The Claude Code and Droid integrations' `session-env` hooks do. It always exits `0`. On a problem it writes only a note on stderr.
- `pdd-kit mcp` (`src/mcp/server.ts`): serves `ast_grep` over MCP.
- `pdd-kit setup` and `pdd-kit uninstall` (`packages/setup`): add PDD Kit to this machine's agents, and remove it.
- `pdd-kit help [COMMAND]`, `--help` and `--version` (`src/cli.ts`).

## Pins live in code only

Archive and package pins carry SHA-256 checksums. Source checkouts and npm packages carry exact versions or Git commits.

| Area | Pin file | Exports |
| --- | --- | --- |
| Verus, its Rust toolchain and rustup | `src/backends/verus/release.ts` | `verusRelease`, `verusRustPin`, `verusRustSrcPin`, `verusRustToolsPin`, `rustupPin` |
| Lean toolchain and elan, for LemmaScript | `src/backends/lean-kit/pins.ts` | `leanToolchainPin`, `elanPin` |
| LemmaScript | `src/backends/lemmascript/lsc.ts` | `lscPin` |
| PAL | `src/backends/pulse-c/pal.ts` | `palPin` |
| pal-csharp | `src/backends/pulse-csharp/setup.ts` | `palcsPin`, `palcsFStar` |
| F\*, Z3 and KaRaMeL | `src/backends/pulse-c/toolchain.ts` | `fstarPin`, `fstarChecksums`, `fstarWindows`, `karamelPin` |
| TLA+ tools, Apalache and the Java runtime | `src/backends/tla/pins.ts` | `tlaToolsPin`, `apalachePin`, `javaRuntimePin` |

`pdd-kit tool BACKEND source` gets a tool's source at its pinned commit. Never read the source from `main` or a README.

## Tests

- Every `test/` file except the `ast_grep` and `pdd-kit mcp` tests first imports `test/support/setup.ts`. It sets `ATOMIC_OFFLINE=1` and a fresh temporary home and tools folder (`PDD_KIT_TOOLS_HOME`), and allows `fetch` only to loopback.
- Tests that need the native module skip off CI when it is not built, and fail on CI (`test/support/native-addon.ts`).
- After a change to `src/backends/trust-kit/` or a module that it imports, regenerate the committed trust-gate bodies, or `trust-gate.test.ts` fails:

  ```bash
  node packages/core/scripts/trust-gate.ts
  node packages/core/scripts/verus-trust-gate.ts
  ```
