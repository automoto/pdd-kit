# The core package

This guide is for contributors who change [`packages/core`](../../packages/core/) (`@githubnext/pdd-kit-core`), the part of PDD Kit that no agent owns. Integrations import it or run its command. It imports no agent's SDK. Paths on this page are relative to `packages/core/`, and commands run from the repository root.

## What it holds

`bin/` holds the `pdd-kit` command, and `src/` holds its code: the proof backends, plan checks, `ast_grep` and the MCP server.

<details>
<summary>Each folder and what it owns</summary>

| Path | What it owns |
| --- | --- |
| [`bin/`](../../packages/core/bin/) | `pdd-kit.mjs` and its wrappers `pdd-kit` (sh, Git Bash), `pdd-kit.ps1`, `pdd-kit.cmd`. The root `bin/pdd-kit.mjs` forwards here. |
| [`src/cli.ts`](../../packages/core/src/cli.ts) | The command line, `help` and `--version` |
| [`src/session.ts`](../../packages/core/src/session.ts) | `sessionEnvironment` and `pldbServer` |
| [`src/backends/`](../../packages/core/src/backends/) | The five proof backends (`verus`, `lemmascript`, `pulse-c`, `pulse-csharp`, `tla`), routing, pinned installs, and `pdd-kit tool` (`tool-cli.ts`). See [Proof backends](backends.md). |
| [`src/plans/`](../../packages/core/src/plans/) | `pdd-kit tool plan check`: the plan's shape, Glossary, and scenarios against the unit's tests |
| [`src/workflows/lib/`](../../packages/core/src/workflows/lib/) | Mutation testing, differential probes, verdicts and the spec-quality gate |
| [`src/tools/`](../../packages/core/src/tools/), [`src/mcp/`](../../packages/core/src/mcp/) | `ast_grep` and `pdd-kit mcp` ([ast-grep.md](ast-grep.md)) |
| [`docs/`](../../packages/core/docs/) | The installed user guides that help text points to: `readable-plan.md`, `proof-backends.md`, `spec-quality.md`, `ast-grep.md` |
| [`scripts/`](../../packages/core/scripts/) | Files the backends run: the tool archive installer, archive unpacking, tree hashing, the trust-gate body generators, and the Rust pin check |
| [`node.mjs`](../../packages/core/node.mjs) | The Node.js entry. Node.js does not strip types under `node_modules`, so it loads `register-typescript.mjs` first. Bun and TypeScript-loading agents take `src/index.ts`. |

</details>

## What it exports

`src/index.ts` is the whole API. A test fails when `node.mjs` lists other names.

<details>
<summary>Each export</summary>

- `sessionEnvironment({ cwd, env?, home? })`: a promise of `{ pathPrepend, env }`. `pathPrepend` lists the folders that an agent puts first on `PATH`, in order. `env` holds the variables that it sets.
  - First the pinned Verus bundle, when installed where only the person writes (the tools folder, else `~/.local/verus`), then the `pdd-kit` folder. It sets `VERUS_Z3_PATH` unless set.
  - It installs nothing, and never puts a project folder on `PATH`: a repository can hold a `.verus` folder with any `version.json`.
- `pldbServer`: the `pldb` MCP server.
- `pddKitBinDirectory`: the `pdd-kit` command's folder.
- `astGrepTool`, `astGrepParams`, `runAstGrep`, `astGrepSummary`, `astGrepDoc` and `ToolError`: `ast_grep` for the native integrations.

</details>

## The `pdd-kit` command

From a checkout, run the command as `node bin/pdd-kit.mjs`. `pdd-kit help` lists its commands, and `pdd-kit tool --help` lists each backend's tools.

<details>
<summary>Each command, and the file that holds it</summary>

- `pdd-kit tool [BACKEND TOOL [ARG…]]` (`src/backends/tool-cli.ts`): a backend's tools, such as `report`, `trust`, `tlc`, `mutate`, `spec-quality`, `knowledge` and `source`, plus `backend`, `plan check` and `env`. `pdd-kit tool --help` lists them.
- `pdd-kit tool env [--shell sh|powershell]`: prints `sessionEnvironment` as shell lines. A session hook can run it, such as `pdd-kit tool env >> "$CLAUDE_ENV_FILE"`. The Claude Code and Droid integrations' `session-env` hooks do. It always exits `0`. On a problem it writes only a note on stderr.
- `pdd-kit mcp` (`src/mcp/server.ts`): serves `ast_grep` over MCP.
- `pdd-kit setup` and `pdd-kit uninstall` (`packages/setup`): add PDD Kit to this machine's agents, and remove it.
- `pdd-kit help [COMMAND]`, `--help` and `--version` (`src/cli.ts`).

</details>

## Pins live in code only

A pin is the exact version of a proof tool that PDD Kit installs. Archive and package pins carry SHA-256 checksums. Source checkouts and npm packages carry exact versions or Git commits.

| Area | Pin file | Exports |
| --- | --- | --- |
| Verus, its Rust toolchain, rustup and the Z3 Verus bundles | `src/backends/verus/release.ts` | `verusRelease`, `verusRustPin`, `verusRustSrcPin`, `verusRustToolsPin`, `rustupPin`, `verusZ3` |
| Lean toolchain and elan, for LemmaScript | `src/backends/lean-kit/pins.ts` | `leanToolchainPin`, `elanPin` |
| LemmaScript | `src/backends/lemmascript/pins.ts` | `lscPin` |
| PAL, and the LLVM it builds with | `src/backends/pulse-c/pal.ts`, `src/backends/pulse-c/llvm.ts` | `palPin`, `palLlvmMajor`, `palLlvmAptKey`, `palLlvmDarwinX64`, `palWindowsSources` |
| pal-csharp, the F\* it builds and its Z3s, its .NET SDK and opam, and the .NET it runs on | `src/backends/pulse-csharp/setup.ts` | `palcsPin`, `palcsFStar`, `palcsFStarBuild`, `palcsSdkPin`, `opamPin`, `palcsPackages`, `dotnetRuntimePin` |
| F\*, Z3 and KaRaMeL | `src/backends/pulse-c/toolchain.ts` | `fstarPin`, `fstarChecksums`, `fstarWindows`, `fstarReleases`, `fstarDarwinLibraries`, `fstarLicenseInputs`, `karamelPin` |
| TLA+ tools, Apalache and the Java runtime | `src/backends/tla/pins.ts` | `tlaToolsPin`, `apalachePin`, `javaRuntimePin` |

A relocatable tool can list one archive for each platform in its `artifacts` table (`PinnedTool` in `src/backends/install.ts`). Verus does. Each row is keyed by platform and architecture, such as `linux-x64` or `darwin-arm64`, and gives the file, its SHA-256 and its unpack folder. A row can list several parts, which all unpack into the one folder. The table's `base` URL names the host once.

PDD Kit unpacks the archive in a new folder beside the tool's folder, never through a link, then moves it into place. On a platform with no row, the install stops before it runs anything and names the platforms the tool has. A Linux row can name the oldest glibc its programs need; on an older Linux, the install stops before it downloads anything.

The `tools` workflow (`.github/workflows/tools.yml`, scripts in `scripts/tools/`) builds each pinned tool for each platform from these pins and publishes the set as one release. See [scripts/tools/README.md](../../scripts/tools/README.md).

`pdd-kit tool BACKEND source` gets a tool's source at its pinned commit. Never read the source from `main` or a README.

### Change a pinned tool

To move a proof tool to a new release, follow these steps:

1. Open the tool's pin file from the table, such as `src/backends/tla/pins.ts` for `tlaToolsPin`.
1. Set the new `version` and download `url`. When the pin also has a `commit`, set it to the commit that the release tag points to:

   ```bash
   git ls-remote https://github.com/OWNER/REPO "refs/tags/TAG^{}" "refs/tags/TAG"
   ```

   Replace `OWNER/REPO` with the tool's GitHub repository, such as `tlaplus/tlaplus`, and `TAG` with the release tag, such as `v1.7.4`. Use the `^{}` line when it is there: that is the commit of an annotated tag.
1. Set each `sha256` to the checksum of the file that the URL downloads:

   ```bash
   curl -fsSL URL | sha256sum        # macOS: shasum -a 256
   ```

   Replace `URL` with the pin's new download URL. For the Verus Rust pins, run `node packages/core/scripts/rust-pins.ts`. It checks every Rust pin against the checksums that the Rust release publishes.
1. Read the tool's source at the new pin, and check what the backend relies on: `node bin/pdd-kit.mjs tool BACKEND source`. Replace `BACKEND` with `verus`, `lemmascript`, `pulse-c`, `pulse-csharp` or `tla`.
1. Run `npm test`. The core's tests run offline, so also run one of the backend's checks on a small example. The check installs the new pin when it is missing, then runs it. For TLA+, run `node bin/pdd-kit.mjs tool tla tlc Spec.tla` on a small spec.
1. Open the pull request. A pin change runs the `tools` workflow. It builds, on every platform, each family whose scripts read the pin, and smoke-tests it there.

A skill never names the version, so no skill changes.

## Trust gates

A trust gate is a check that a verified project commits as `.github/pdd-kit/trust-gate.mjs` and runs in CI. It lists every assumption that the proofs rely on, and fails unless each one has its reason. Its code is generated: see [Trust gates](backends.md#trust-gates).

## Tests

To run the core's tests, run:

```bash
node --test --test-force-exit "packages/core/test/**/*.test.ts"   # all of them
node --test --test-force-exit packages/core/test/tla-backend.test.ts   # one file
```

- Every `test/` file except the `ast_grep` and `pdd-kit mcp` tests first imports `test/support/setup.ts`. It sets `ATOMIC_OFFLINE=1` and a fresh temporary home and tools folder (`PDD_KIT_TOOLS_HOME`), and allows `fetch` only to loopback.
- Tests that need the native module skip off CI when it is not built, and fail on CI (`test/support/native-addon.ts`).
- After a change to `src/backends/trust-kit/` or a module that it imports, regenerate the committed trust-gate bodies, or `trust-gate.test.ts` fails:

  ```bash
  node packages/core/scripts/trust-gate.ts
  node packages/core/scripts/verus-trust-gate.ts
  ```
