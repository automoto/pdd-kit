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
| [`src/progress/`](../../packages/core/src/progress/) | `pdd-kit tool progress`: the progress record, the evidence each step needs, receipts of gate runs, and the status line and checklist that integrations draw. See [The progress record](#the-progress-record). |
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

- `sessionEnvironment({ cwd, env?, home? })`: a promise of `{ pathPrepend, env, notes? }`. `pathPrepend` lists the folders that an agent puts first on `PATH`, in order. `env` holds the variables that it sets. `notes` says why a pinned tool in the tools folder stays off `PATH`, one line each.
  - First the pinned Verus bundle, when installed where only the person writes (the tools folder, else `~/.local/verus`). Then PDD Kit's `lsc` launchers (`bin/pinned-lsc`), when `pinnedLsc` takes the pinned lsc for the session's folder, with the real path of its lemmascript folder in `PDD_KIT_LSC_HOME`; when it doesn't, a note says why. Then the `pdd-kit` folder. It sets `VERUS_Z3_PATH` unless set.
  - `pinnedLsc` checks each name on the way to the lemmascript folder for a link before following it. It takes no link in the tools folder's own name or below it, and none inside the session's folder or the Git checkout that folder is in. Only then does it read the real paths and run every other check on them. `PDD_KIT_TOOLS_HOME`, if set, must be a full path: from `/`, or on Windows with its drive (`C:\`) or share (`\\server\share`), never `\tools` or `C:tools`. The lemmascript folder must stay inside the tools folder, and the tools folder must be outside the session's folder and its checkout. `lscPackage` must take the package in the real lemmascript folder, with its entry and ts-morph inside it.
  - A session folder or checkout that is the home folder, or holds it (a dotfiles checkout of `~`), holds every path in the home folder. For such a folder `pinnedLsc` checks what it supplies instead: no link it holds on the way, and no file the checkout tracks in the tools folder. It reads the second with `git ls-files`, using a git from a full folder of PATH outside the checkout, with no `GIT_` variable and no file monitor.
  - The launcher (`lsc`, `lsc.cmd`, `lsc.ps1`, each running `lsc.mjs`) runs the entry `lscPackage` checked, with the node that runs it. `lscLaunch` makes the same checks when it starts, and it refuses when the lemmascript folder isn't the one in `PDD_KIT_LSC_HOME`. A refusal is one line on stderr and exit `1`; the launcher never runs another lsc. The install's own `node_modules/.bin` never goes on `PATH`.
  - It installs nothing, and never puts a project folder on `PATH`: a repository can hold a `.verus` folder with any `version.json`.
- `pldbServer`: the `pldb` MCP server.
- `pddKitBinDirectory`: the `pdd-kit` command's folder.
- `astGrepTool`, `astGrepParams`, `runAstGrep`, `astGrepSummary`, `astGrepDoc` and `ToolError`: `ast_grep` for the native integrations.
- `progressDisplay(terminal?)` and `progressKey`: keep one session's status line in step with the project's progress record. An integration calls `start(cwd, surface)` when a session starts, `refresh()` after a tool runs, and `stop()` at shutdown. `surface` is any object with `setStatus(key, text)`. Given `process.stdout` as `terminal`, the display fits the line to the terminal's width, dropping what's next and then the bar before it cuts any words, and fits it again on resize.
- `progressPanel(cwd, host)`, `panelRows` and `panelCloseCue`: the whole checklist in a box titled PDD Kit with the plan and its percentage, with "Esc to close" in its bottom edge, as a component an overlay can mount. It opens on what's happening now and what's next, then each stage (`progressGroups`: Set up, Plan, Prove, Ship) with how many of its steps are done, and each step with its mark and its status in words (done, now, to do, stopped). It follows the record while open. `host` gives it the agent's redraw, close, Esc test, text width and cut, and `paint(tone, text)`, which colours a span with the agent's theme, so the core imports no agent's terminal library. Colour only repeats what the marks and words say.
- `progressView`, `watchProgress`, `readProgress`, `progressRoot`, `progressLine`, `progressBar`, `progressPercent`, `progressTitle`, `progressStrip`, `progressChecklist` and `backendTitles`: the same, a piece at a time, for an integration that draws progress its own way.

</details>

## The `pdd-kit` command

From a checkout, run the command as `node bin/pdd-kit.mjs`. `pdd-kit help` lists its commands, and `pdd-kit tool --help` lists each backend's tools.

<details>
<summary>Each command, and the file that holds it</summary>

- `pdd-kit tool [BACKEND TOOL [ARG…]]` (`src/backends/tool-cli.ts`): a backend's tools, such as `report`, `trust`, `tlc`, `mutate`, `spec-quality`, `knowledge` and `source`, plus `backend`, `plan check`, `env` and `progress`, and each backend's `ready`, which runs its ready check and leaves a receipt for the progress record. `pdd-kit tool --help` lists them.
- `pdd-kit tool env [--shell sh|powershell]`: prints `sessionEnvironment` as shell lines. A session hook can run it, such as `pdd-kit tool env >> "$CLAUDE_ENV_FILE"`. The Claude Code and Droid integrations' `session-env` hooks do. It always exits `0`. On a problem it writes only a note on stderr. When the tools folder holds a lemmascript that `pinnedLsc` doesn't take, it prints the lines without `lsc` and the note on stderr.
- `pdd-kit mcp` (`src/mcp/server.ts`): serves `ast_grep` over MCP.
- `pdd-kit setup` and `pdd-kit uninstall` (`packages/setup`): add PDD Kit to this machine's agents, and remove it.
- `pdd-kit help [COMMAND]`, `--help` and `--version` (`src/cli.ts`).

</details>

## The progress record

`pdd-kit tool progress` keeps one record per project of where its verification stands, so every agent integration can show the person a status line and a checklist. The skills record each step; people only read it.

- **Where it lives:** `.pdd-kit/state/progress.json`, in the top folder of the project's git repository. `.pdd-kit/state/` holds a `.gitignore` of `*`, so nothing in it is committed. The record describes one person's work on one machine; PDD Kit doesn't share it between people.
- **Who writes it:** only `changeProgress` in `progress-record.ts`, under a lock, through the contained folder handles, replacing the file whole.
- **Refusals:** `progress-rules.ts` decides which step may follow which, and the try caps (5 review rounds, 10 attack rounds). `evidence.ts` checks a step against the project's own files:

  | Step | Evidence |
  | --- | --- |
  | `plan.ready` | The plan passes `plan check`, and `decisions.md` starts with `Status: ready to prove` |
  | `approved` | The plan is at `plan.ready` |
  | `proved` | Each of the plan's backends passed `trust` (`tlc` for `tla`) on the project's files as they are now, and the passing runs were given every file the plan's formal specs link: the file itself, a folder holding it (Verus's crate, the folder of TLC's spec), or a file named like it up to a dot beside it, as `src/a.ts` covers `src/a.spec.lean`. A refusal names the rest: "proved needs a passing run of pdd-kit tool verus trust covering: src/lib.rs". A plan checked with TLA+ can't be recorded `proved` yet: TLC runs aren't recorded with their result |
  | `ship.done` | Each gate backend's trust gate is `current` |
  | `setup.ready` | `pdd-kit tool BACKEND ready` passed |

- **How it's drawn:** `render.ts` draws the line and the checklist for every integration. Each step has a mark and its status in words, so nothing depends on colour. `pdd-kit tool progress show` colours a terminal's output unless `NO_COLOR` is set, uses ASCII marks (`[x]`, `[>]`, `[ ]`, `[!]`) for `TERM=dumb` or a locale that isn't UTF-8, prints plain text when its output isn't a terminal, and fits the line and the checklist to the terminal's width or to `--width`. Its checklist, like the `/pdd-status` panel, ends with one line saying that the record is what pdd-kit noted on this machine, and that CI's trust gate decides what's proved.
- **Receipts:** after `trust`, `tlc` or `ready` runs, `runTool` writes `.pdd-kit/state/receipts/BACKEND-TOOL.json`, with the exit code, what the run was given to check (its files, Verus's crate folder, or the folder of TLC's spec), and a SHA-256 of the project's files that git doesn't ignore, outside `.pdd-kit`. A failed run's receipt has no SHA-256, so it matches no files. It writes one only in a project that already has `.pdd-kit/state/`, so running a tool elsewhere changes nothing.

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
