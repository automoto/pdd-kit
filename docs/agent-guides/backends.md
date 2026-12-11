# Backend internals

This guide is for contributors who change a proof backend, its routing, its pinned tools, or its trust gate. It describes the code under [`packages/core/src/backends/`](../../packages/core/src/backends/). For what users see, see [Proof backends](../../packages/core/docs/proof-backends.md). For the rest of `packages/core` and the pin table, see [The core package](core.md). For how the backends fit with the rest of PDD Kit, see [Architecture](architecture.md).

## Terms

These words have the same meaning as in the [glossary](../reference/glossary.md):

- **Unit:** The code that one plan proves, such as a function and its helpers.
- **Subject:** The kind of behavior that a unit has: `protocol`, `state-machine`, `pure-function`, or `stateful-or-async`. The plan names it, and `pdd-kit tool backend --subject` sets it.
- **In-place and model backends:** An in-place backend proves the code itself. A model backend (TLA+) checks a model of it, tied to the code by tests.
- **Trusted boundary with tests:** A unit that no backend proves. Its tests check it, and the report marks it trusted.
- **Trust account:** The gate's list of each assumption in the proof, with its `// TRUSTED:` comment.
- **PAL, `palcs`, and `lsc`:** The proof front ends of Pulse for C, Pulse for C#, and LemmaScript.

## Source map

The following table maps each part of the backends to its code:

| Path | What it holds |
| --- | --- |
| [`registry.ts`](../../packages/core/src/backends/registry.ts), [`registry-rules.ts`](../../packages/core/src/backends/registry-rules.ts) | The registered backends, the subject rules, the folder conventions, and the registry checks. |
| [`resolve.ts`](../../packages/core/src/backends/resolve.ts), [`which-backend.ts`](../../packages/core/src/backends/which-backend.ts) | Backend routing, `supports()` calls, refusals, and `pdd-kit tool backend`, which reads `.pdd-kit/backends.json`. |
| [`types.ts`](../../packages/core/src/backends/types.ts), [`layout.ts`](../../packages/core/src/backends/layout.ts) | The `ProofBackend` interface, and the in-place and model file layouts. |
| [`install.ts`](../../packages/core/src/backends/install.ts), [`source.ts`](../../packages/core/src/backends/source.ts) | Checksummed installs, one folder for each tool and version, and checkouts of a tool's source at its pin. |
| [`trust-kit/`](../../packages/core/src/backends/trust-kit/) | The one committed trust gate, `trust-gate.mjs`: the runner that LemmaScript, Pulse for C, and Pulse for C# share, and the Verus account from `verus/trust-gate-body.mjs`. |
| [`lean-kit/`](../../packages/core/src/backends/lean-kit/), [`fstar-kit/`](../../packages/core/src/backends/fstar-kit/) | Shared code: the Lean toolchain, build, and axiom audit that LemmaScript uses, and the F\* and Pulse code. A `-kit` folder exports no backend. |
| `<id>/index.ts` | Each backend's `ProofBackend`: `verus`, `lemmascript`, `pulse-c`, `pulse-csharp`, and `tla`. |
| [`spec-quality-tools.ts`](../../packages/core/src/backends/spec-quality-tools.ts), [`../workflows/lib/`](../../packages/core/src/workflows/lib/) | `mutate`, `differential`, and `spec-quality`. |

## Routing

`resolveBackend` in `resolve.ts` picks one backend for a unit. `choose()` takes the first match in this order:

1. The backend that the plan names. This choice is explicit.
2. The `units` setting in `.pdd-kit/backends.json` for the unit's name, source, path, or folder. An example is `{ "units": { "src/parser/": "verus" } }`. The longest folder wins. This choice is explicit.
3. `tla`, when the unit's subject is `protocol`.
4. The setting for the unit's language, under `languages`.
5. The backend that claims the language.
6. `tla`, when no backend claims the language and the subject is `state-machine`.

With none of these, the unit stays a trusted boundary with tests (`backend: null`). `tla` runs no tool in `supports()`: it takes each `protocol` or `state-machine` unit, because TLC checks a model, not the code.

For an in-place backend, `supports()` then runs the backend's pinned tool on the files that exist. Verus runs with `--no-verify`, PAL without `--palow-permissive`, and `palcs` and `lsc` as they are. A tool error becomes a refusal with reasons. `supports()` never checks a file that a plan has not created yet. It never consults a list of constructs.

After a refusal, `resolveBackend` does this:

| Case | Result |
| --- | --- |
| An explicit choice refuses | Throws `BackendResolutionStop`. An explicit choice never falls back. |
| A choice by language refuses, and the subject is `state-machine` | Tries `tla`. |
| The refusing backend names a `fallback` | Tries it, then each next fallback. A fallback that already refused throws `BackendResolutionStop`. No backend names a fallback now. |
| Nothing is left to try | Returns a trusted boundary with tests (`backend: null`). |
| A pinned tool is missing | Installs it first. A failed install throws `ToolInstallStop` with the tool, version, error, and download hosts. |

Each backend is tried at most one time, so resolution always ends. The tests are in [`backends-registry.test.ts`](../../packages/core/test/backends-registry.test.ts) and [`backends-mixed.test.ts`](../../packages/core/test/backends-mixed.test.ts).

## Registry rules

`registry-rules.ts` and `backends-registry.test.ts` keep these rules:

- Each folder under `src/backends/` without `-kit` in its name exports one `ProofBackend`, named in camelCase after the folder, such as `pulseC` for `pulse-c`. The registry lists each of them.
- Backend IDs are unique, and no two backends claim the same language key.
- A model backend keeps everything in `models/<id>/`. An in-place backend has no folder of its own. Its spec is on the unit's source, and the rest is in the unit's own crate or package.
- A backend holds knowledge, not a verdict: commands, CI steps, and skills. Each skill that it names exists as `apps/skills/core/<name>/SKILL.md`.
- No check or prove command has a wall-clock limit.

## Pinned tools and installs

- Each pin is in code, with a SHA-256 checksum, an exact version, or a Git commit. See the [pin table](core.md#pins-live-in-code-only).
- Each backend's pin files, under `packages/core/src/backends/`, are these:
  - **Verus:** `verus/release.ts`.
  - **LemmaScript:** `lemmascript/pins.ts`, and `lean-kit/pins.ts` for the Lean toolchain and elan.
  - **Pulse for C:** `pulse-c/pal.ts` and `pulse-c/toolchain.ts`.
  - **Pulse for C#:** `pulse-csharp/setup.ts`.
  - **TLA+:** `tla/pins.ts`.
- `pinnedToolHome()` in `install.ts` installs each tool into `PDD_KIT_TOOLS_HOME/<tool>/<version>/` (default `~/.pdd-kit/tools`), and reuses a copy that an earlier run installed. A relocatable tool installs into a temporary folder beside that place, and moves in whole when it is complete. A tool that is not relocatable, such as the PAL and `pal-csharp` checkouts, which build in place, installs in its folder directly.
- Installs of one tool at one version take turns:
  - The install that runs holds an exclusive lock on the file `<tools>/.pdd-kit/<tool>/<version>.lock`. The system keeps that lock, through PDD Kit's native module. The file is never removed or moved.
  - Another install waits for the lock. As soon as the first install has made the tool, the waiting install uses that copy.
  - A command can start a process that runs after the command ends. The install waits for such processes to end, as the next items tell for each system. Only then does it run the next command, mark the tool ready, or remove its temporary folder.
  - A process that still runs at the end of the command's time limit makes the install fail. On Windows, the install ends it first.
  - On Linux and macOS, each command gets a descriptor of the file `<version>.running` in the same folder. The install holds an exclusive lock on that file, and each process that keeps the descriptor holds it too. After a command ends, the install waits until it can lock that file again. When an install was killed, the next install waits for that lock in the same way. On a tools folder on NFS, Linux holds such a lock for the installing process alone.
  - On Linux and macOS, the install does not find a process that closes the descriptor, such as a background server. This is also true after an install was killed. For this reason, pal-csharp's build disables the .NET build servers. On Windows, the job finds every process.
  - On Windows, the system releases the lock when the install's process ends. Each command starts only after it joins a job object that the install makes for itself. No process can leave that job. After a command ends, the install waits until no process is in the job.
  - On Windows, each command waits for that job in a small Node gate. The gate then starts the same program file, arguments, and environment as the install would. `sh` and `/bin/sh` start Git for Windows' `sh.exe` by its full path, while other programs, such as `bash`, start as themselves. The gate is not `sh`, so it does not glob `/*` or rewrite POSIX-like paths. A program without `.exe`, such as `npm.cmd`, still waits in `sh` with `MSYS2_ARG_CONV_EXCL=*` so its arguments stay as written. If Git for Windows' `sh` is missing and neither gate can start a command, the install refuses it before it starts.
  - The install writes the name of its job, and the number of its Windows session, in the file `<version>.job` in the same folder. It clears the file when no process of its commands runs. An install that waits for the lock opens the job that this file names, and keeps it open.
  - When the install that held the lock was killed, the next install ends all processes in that job. It waits up to 30 seconds until they are gone, and stops if they are not.
  - When no install has the job open, the system ends all processes in it. Then the next install cannot see them, and it does not wait for them. It writes which of the two it found. Tests on the Windows runners showed that such processes write nothing after the killed install has ended (`githubnext/pdd-kit` Actions run 48354935933).
  - The name of a job belongs to one Windows session. An install in another session stops if the file names a session that still exists. Run it again in that session, or after that session has ended.
  - A tool that builds in place, such as PAL, keeps a record in the same folder, `<version>.install.json`. Its folder is used only when the record says that its install finished, or when there is no record because an earlier pdd-kit built it. If an install that pdd-kit started died, the next install empties the folder and starts again.
  - `pdd-setup`'s install commands take the same lock. An install command in a backend's `setup.install` names its tool and version (`Command.lock`), using the same key as `pinnedToolHome()`. `pdd-kit tool <backend> knowledge` prints that command run through `node <pdd-kit>/scripts/install-lock.mjs <tool> <version> -- <command>`, which runs it holding the lock (`runUnderInstallLock()` in `install.ts`). So two `pdd-setup` runs, in one project or in two, never install one tool at once, and neither runs beside `pinnedToolHome()`'s install of it. `pinnedToolHome()` runs the same commands as they are, under the lock it already holds.
  - Without the native module, an install stops and says how to build it.
- For PAL and `pal-csharp`, `pinnedCheckout()` first looks for a checkout. It takes the one that `PDD_KIT_PAL_HOME` or `PDD_KIT_PALCS_HOME` names, or else the one that the `pdd-setup` skill makes in `.pdd-kit/vendor/` in the project. It uses that checkout only when it is built at the pinned commit. Otherwise, it installs one into the tools folder, and sets the variable to it for the rest of the process.
- When `ATOMIC_OFFLINE` or `PI_OFFLINE` is set to a value other than empty, `0`, `false`, `no`, or `off`, `pinnedToolHome()` downloads nothing. It throws `ToolInstallStop` when a pin is missing.
- `pdd-kit tool BACKEND source` (`source.ts`) clones the tool's upstream repository at its exact pinned commit.
- LemmaScript runs `lsc` only from the pinned package in its tools folder. `lscPackage()` in `lemmascript/lsc-package.ts` reads that package and the ts-morph beside it. It fails closed when either is missing, or when a link takes either out of that folder. `runLsc()`, the closure, accessor, union and change checks, and the trust gate all use it. The ready check, check, prove and CI steps add `pinnedLscLines` after `absolutePathLines`. These lines make `lsc` a shell function that runs the package's entry with Node.js. An `lsc` on `PATH` is never run.
- A relative or empty `PATH` entry names the folder that a command runs in, where a project could put a program of its own. These parts take a program that is not pinned, such as `git`, only from an absolute folder on `PATH`:
  - LemmaScript's ready check, check, prove, checkouts and CI steps name their shell as `posixSh` (`/bin/sh`, in `sh.ts`). They start with `absolutePathLines` (in `path-program.ts`), which keeps only the absolute folders of `PATH` and stops when none is left. The elan and Lean installs also name `posixSh`. Like the rustup and Verus installs, they run the system's own tools with `system_run` and `system_program` (`systemProgramLine`, in `system.ts`), which look in the folders `getconf PATH` names and never in `PATH`. They never use `command -p`: macOS's Bash 3.2 answers `command -p -v` from `PATH`.
  - `mutate` runs the backend's own check in `posixSh`, or on Windows in Git for Windows' `sh.exe` by its full path (`shProgram` in `sh.ts`). It runs a `--check` that you give in `posixSh`, or on Windows in the `cmd.exe` that `programOnPath` finds.
  - The trust gate, the LemmaScript report and Pulse for C call `programOnPath(name)` for unpinned programs, such as `git`, and run the returned path.
  - The other backends' commands still name `sh`. The printed `npm install` and `pdd-kit` lines name their program, and the agent's shell finds it.

## Trust gates

`trust-kit/` builds the one file that a project commits, `.github/pdd-kit/trust-gate.mjs`. `pdd-kit tool BACKEND trust-gate` writes it with the code of only the backends that the project uses. `trust-gate --check` compares the committed file with the file that this PDD Kit writes. The gate's code is generated into two committed files: `packages/core/src/backends/trust-kit/body.mjs`, and `packages/core/src/backends/verus/trust-gate-body.mjs` for the Verus account. The Verus account files are `account.ts`, `vir.ts`, `vir-rules.ts`, `trust.ts`, `ascii.ts`, `rusttext.ts`, `derives.ts`, `justify.ts`, and `expand.ts`, in `packages/core/src/backends/verus/`. After a change to `trust-kit/`, to an account file, or to a module that they import, run these commands from the repository root:

```bash
node packages/core/scripts/trust-gate.ts
node packages/core/scripts/verus-trust-gate.ts
node --test --test-force-exit packages/core/test/trust-gate.test.ts packages/core/test/verus-trust-gate.test.ts
```

Commit both files. The tests fail when a committed body differs from what the compiler writes from the code.

The LemmaScript, Pulse for C and Pulse for C# gates read a source in `trust-kit/sites.ts`, and count its lines as each language's own tools do. A line ends at `\n`, `\r\n` or a lone `\r`. TypeScript also ends a line, and a `//` comment, at U+2028 and U+2029, but a TypeScript string can hold either and continues past it. C# also ends a line, and a `//` comment, at U+0085, U+2028 and U+2029. A source keeps each line's own line end (`ends`), so `writtenText` gives back the file byte for byte, as the LemmaScript gate's copies of a test file need.

This repository's CI also runs PDD Kit's proofs of itself, with its own copy of the gate in `.github/pdd-kit/`: `trust-gate.mjs` and `PddKitAudit.lean`. After the commands above, write that copy again from the repository root, and commit it:

```bash
node bin/pdd-kit.mjs tool lemmascript trust-gate
node bin/pdd-kit.mjs tool verus trust-gate
```

The test job's "Check the committed trust gate" step fails when the copy differs from what the checkout writes.

The proof jobs in `.github/workflows/test.yml` run the CI steps that `node bin/pdd-kit.mjs tool BACKEND knowledge` prints for LemmaScript, Verus and TLA+. A change to those steps updates the jobs in the same pull request: copy each changed step's command into that step's `run`. `tests/ci-proof-jobs.test.ts` fails when a job differs from its backend's steps, apart from the differences that it lists with their reasons.

### The install matrix

The `install matrix` workflow ([`.github/workflows/install-matrix.yml`](../../.github/workflows/install-matrix.yml)) runs each backend on eight platforms: Linux with glibc and with musl, macOS and Windows, each on x64 and arm64. It runs every night and on request. A pull request that changes it runs it on its branch with `gh workflow run install-matrix.yml --ref BRANCH`. Each job starts from a fresh home and runs [`scripts/install-matrix.ts`](../../scripts/install-matrix.ts) four times:

1. `install` runs the backend's ready check, and when it fails, the backend's install commands in order, as pdd-setup does. Then it lays out a small project and runs the ready check again.
2. `prove` runs the backend's check command on a unit that it must prove.
3. `refute` runs the check on a unit that it must refute. The check must fail and print the checker's reason.
4. `real-tests` runs the backend's tests against the real tools, such as `PDD_KIT_REAL_PAL`. Each test must pass, and none may be skipped.

The install ends in one of three states:

- **Ready:** the second ready check passed.
- **Refused:** an install stopped with pdd-kit's unsupported-machine message (`… for this machine (…), so nothing was installed`, or `… only, so it installs nothing here`). Refusals happen before any install and leave no tool folder. The job passes, and its summary names the refusal.
- **Failed:** anything else, including installs that exit 0 while the ready check still fails. The job fails.

pal-csharp's F\*, which pal-csharp's `make tools` builds from source in about 35 minutes, is kept in the Actions cache by the commit `palcsFStar` pins and the platform, as pal-csharp's own CI keeps it. The first run at a new pin builds it; later runs restore it, and their install needs no OCaml. On macOS, F\*'s build needs GNU make 4.2 or later, because macOS's own make 3.81 stops it, and GNU's bash, getopt, coreutils and sed, as F\*'s own macOS build does. So setup installs the Homebrew formulae of those that are missing (`bash gnu-getopt coreutils gnu-sed make`), after it prints which ones and why, and puts them first on `PATH` for the build. Where Homebrew has no ready-built package of one, as on Intel macOS 26 (Tier 3 for Homebrew), it builds that formula from source, and says so first. When none is missing, it installs nothing. With no `brew` on `PATH`, it stops and prints the commands that install Homebrew and the formulae. `pdd-kit tool pulse-csharp knowledge` names the same cache for a project's CI.

A new backend needs a `cells` entry in `scripts/install-matrix.ts` for its layout, proved unit, refuted unit with expected message, and real-tool tests. `tests/install-matrix.test.ts` fails until the backend has one.

### Verus trust account

[`verus/account.ts`](../../packages/core/src/backends/verus/account.ts) reads Verus's VIR log after macros, and the build's macro expansion (`-Zunpretty=expanded`, with the Rust of Verus). [`verus/justify.ts`](../../packages/core/src/backends/verus/justify.ts) matches each assumption with its `// TRUSTED:` comment. It prints `justified`, `MISSING`, or `STRAY` lines. Without a trust list, the account ends with the trust ledger's verdict: `trust account: justified` only when the run of every library and binary target shows each crate it builds verified whole, and nothing is refused, unread or incomplete. Verus's own results (`--output-json`) are that evidence: one document for each crate of the target's package the run builds, each of the entire crate and a success with no error. Each proof-oriented test, a function whose doc comment opens `/// pdd_spot`, is an obligation too, and so is each test build's run when the sources hold one, which must show each crate it builds verified whole like a library's. Its evidence is a test target's run that shows each crate it builds verified whole and whose log holds that function. Otherwise the account prints `UNPROVED` for each target with no such run and each SPOT that no test target verifies (such as one no test target compiles, or one outside `verus!`), and ends `trust account: <n> problem(s): read the lines above`. A `/// pdd_spot` line that no function follows is refused as `SPOT FORM`. Each refuted test (`#[cfg(pdd_refute = "<name>")]`) is an obligation of its file in either mode. Its evidence is Verus rejecting it inside the test, with every run read whole; a refuted test with no such run prints `NOT REFUTED` and an `UNPROVED` line. Compared with a trust list (`--expect`), each difference from the list (`NOT LISTED`, `LISTED BUT NOT FOUND`) is a refusal. The account ends `trust account: matches <file>` only when the ledger holds, including the run of every library and binary target, and ends `trust account: DIFFERS from <file>` otherwise.

<details>
<summary>Build-versus-Verus parity (<code>expand.ts</code>)</summary>

[`verus/expand.ts`](../../packages/core/src/backends/verus/expand.ts) compares the expanded items of the plain build with those of the Verus build. It fails on each difference, except these:

- The ghost-only `verus_specs` module.
- Validated imports for Verus only: `::vstd::prelude::*`, `crate::verus_specs`, or full-path ghost imports that agree with `cargo metadata`.
- Trusted `#[cfg(not(verus_keep_ghost))] mod` modules, with no trait impls or link attributes.
- Trusted `#[cfg_attr(not(verus_keep_ghost), <attr>)]` items.

</details>

<details>
<summary>Trust boundary and build environment</summary>

The account does not trust committed repository files or the caller's environment. It trusts programs installed under system folders and Rust toolchain folders. A host where an attacker can change installed system programs is out of scope.

**Threat model.** The account defends against other local users and against what the checkout holds. It still trusts two settings of the caller's environment: `PATH`, from which it keeps only trusted folders, and on Windows `SystemRoot`, through which it finds Windows' own folder. Whoever can set them already runs programs as the caller. `SystemRoot` counts only as an absolute drive-letter path (`X:\…`), never a UNC, device, relative or `..` path, and never one inside the checkout or the account's build folders.

**Build folder.** The account builds in `~/.pdd-kit/verus/targets/<SHA-256 of the checkout's real path>`, or in `pdd-kit-account` inside `CARGO_TARGET_DIR` outside the checkout. It refuses the folder unless it and every folder above it are safe from other users. On POSIX, its own folders must be yours with mode `700`, and each folder above must be yours or root's and writable by no one else unless sticky. On Linux, a POSIX access list's mask shows in the mode's group bits, so the same check covers its entries. On macOS, the account also reads each folder's access list with `/bin/ls -led` and refuses an allow entry that lets anyone but the owner change the folder or what it holds. On Windows, its own folders must have an access list that grants you alone access, which the account sets with `icacls` when it makes them. Each folder above must be owned by you or by Windows and must not let another account delete, rename or replace what it holds. Each system tool that the account asks about a folder must answer within 10 seconds, or the account refuses the folder.

**Environment.** Every account command runs through `accountRunner`, with only the variables in `passedVariables`: `HOME` and the user's folders, the locale and temporary folders, the proxy and certificate settings, `CARGO_HOME`, `RUSTUP_HOME`, `RUSTUP_TOOLCHAIN`, and Cargo's registry tokens and network settings. It adds a `PATH` of trusted folders, and `VERUS_Z3_PATH`, which points to the Z3 beside the real `verus`.

**Trusted folders,** after the account follows symlinks to the real toolchain:

- The system folders: `/usr`, `/bin`, `/sbin`, `/opt`, `/nix/store`, `/home/linuxbrew/.linuxbrew`, `/Library/Developer`, and `/Applications`. On Windows: `SystemRoot`, `ProgramFiles`, and `ProgramFiles(x86)`.
- The `bin` folder of `CARGO_HOME`, and `RUSTUP_HOME`: the defaults and the folders that the caller names.
- The `verus` folder in `PDD_KIT_TOOLS_HOME`. `verus trust` installs the pinned release there when it finds no Verus that it trusts, and so does the CI install step.
- The folder of the resolved binary of the running Node.js.
- The real location of a toolchain or Verus release that the Rustup home or the tools folder links to, with that copy's `bin` folders.

Nothing in the project, its repository, or a temporary folder is trusted. These rules also apply:

- `ready`, `check`, and the `node`, `git`, and `pdd-kit` of a CI job run in the caller's environment. The account runs only through its fail-closed runner.
- `ready` runs no program of the release or the project.
- The account removes a trusted folder from its own `PATH` when a program that it would run from there is not trusted.
- It also removes the folder when the Verus there would start an untrusted `rust_verify`, `z3`, or `cvc5`.

**Program resolution.** The build starts `cargo`, `rustc`, `rustup` proxies, `cc` or the configured linker, `ld`, `verus`, `rust_verify`, and `z3` by name. The account finds each on the caller's `PATH`, follows symlinks, and fails with the program's name unless it is in a trusted folder. On POSIX, it checks the first executable that matches the name, and compares names without case in untrusted folders. On Windows, it checks each extension that Rust `Command`, Node.js, `cmd` (`PATHEXT`), or PowerShell could select. A property test checks this on generated POSIX and Windows `PATH` layouts.

**Build-config refusals.** The account fails on configuration that can make `rustc` compile or link code other than what `cargo metadata` reports:

- `[env]` keys, compiler wrappers, or another `rustc`.
- `[source]` replacements, `paths`, `[patch]`, and `[unstable]`.
- Build-script overrides, and an `[alias]` for `verus`.
- `rustflags` other than lints and code generation, and link arguments other than plain standard-linker options.
- Profile keys that change runtime semantics, and `.json` targets.
- Registry indexes that the project sets.
- Caller variables that give other code, programs, flags, or search paths to `rustc`, a C compiler, the linker, or the loader.

Each refusal names the key and its file, or the variable. It also names the program found on `PATH`, and the fix.

</details>

<a id="compiler-derives"></a>

<details>
<summary>Compiler derives</summary>

An impl counts as the compiler's, and needs no `// TRUSTED:` comment, only when three checks hold:

- **Same tokens:** The impl is token for token what the built-in derive writes for the same type, in a file with nothing imported. The crate's edition is 2018 or later.
- **Same macro:** `rustc` records its own expansions (`-Zunpretty=expanded,hygiene -Zverbose-internals`, with Verus's Rust). The record shows that the derive on the type wrote the impl. It also shows that the derive is the macro that `rustc` means by that name where nothing is imported.
- **Same attribute:** The record shows that the derive ran under `rustc`'s built-in `derive` attribute, with no other attribute macro run from that place.

The account expands the crate two times, without and with the record. The derived impls must match one for one and token for token. Otherwise, no derive counts, and the account fails with `UNREAD`.

A derive that has a built-in's name but is not the built-in needs its comment. It fails as `FORGED` in two places: on a type in `verus!`, and where a source writes the impl's text, as a `macro_rules!` derive does. This rule covers these derives:

- A proc-macro derive, imported directly or through a re-export.
- A crate's own `macro_rules!` derive.
- A built-in imported under another name.
- An attribute macro imported as `derive`.
- A derive that a `macro_rules!` body writes, or that is inside a function.

A glob import of such a derive does not compile.

**Limit:** A proc macro can tell how `rustc` runs it. So a macro can pass for the built-in. It writes the built-in's exact tokens in one expansion, and lets the built-in run in the recorded one. The account then credits the built-in's code. Like the other expansion comparisons, these checks assume that the crate's macros write the same code each time.

</details>

## Backend checks

Each backend's own checks, beside routing and the trust gate:

<details>
<summary>Verus (<code>verus/</code>)</summary>

- **`scaffold`:** Adds only the missing entries, and never changes the functions that exist. The entries are these:
  - The `vstd` dependency, and `[package.metadata.verus] verify = true`.
  - The `unexpected_cfgs` lints for `verus_only`, `verus_keep_ghost`, and `pdd_refute`.
  - `#[cfg(verus_only)] mod verus_specs;` in the crate root, and `src/verus_specs.rs`.

  It exits `1` when it refuses the repository's state, or when a step fails. An example is a symbolic link on the path to a file that it writes. It exits `2` for a usage mistake, such as the manifest of a workspace.
- **`trust`:** Besides the account, it checks Verus's own `assume(has_resolved(…))` with `--no-cheating --no-verify`, and never allows it in a `#[verus::trusted]` function. It verifies `pdd_spot` tests with `--tests`, and confirms that each `pdd_refute` test fails alone. It notes when the project build uses a different `rustc` than Verus.
- **In CI:** `node .github/pdd-kit/trust-gate.mjs verus --crate CRATE` runs the same account with only Node.js, Cargo, and the pinned Verus release. It exits `1` when the account does not end with `trust account: justified` (or `matches` its `--expect` list), or when the Verus on `PATH` is another release.

</details>

<details>
<summary>LemmaScript (<code>lemmascript/</code>, with <code>lean-kit/</code>)</summary>

LemmaScript translates TypeScript `//@` contracts to Lean with `lsc` (Velvet), inside the Lake project of the TypeScript package. It has four checks:

- **Faithful subset (`faithful.ts`, `faithful.mjs`, `faithful-subset.json`):** Admits a unit only when every node in its files stays in the TypeScript subset where the pinned `lsc` matches Node. Each entry in `faithful-subset.json` names an admitted form, its `faithful.mjs` rule, and its differential test family. Those rules require in-range element reads, non-negative slice bounds, and non-negative length subtractions. `packages/core/test/lemmascript-faithful-differential.test.ts` runs each family through Node and the generated Lean in `proofs-lemmascript`.

  It reads the `//@` clauses as `lsc` parses them (`lsc info --typed --bodies`). In a clause, it refuses an element read with no bound before it, and a natural-number subtraction not shown non-negative. The units whose clauses it still refuses each give the count in `clauses` in their file under `packages/core/test/faithful-pending/`. CI's `lemmascript clause check` job reads those files and runs the clause test on every unit with the pinned `lsc`. To run it locally, install that `lsc` in pdd-kit's tools folder and set `PDD_KIT_REAL_LEMMASCRIPT=1`.

  The manifest records the checked `lsc` version and commit, admitting nothing under another pin until the differential test runs again. Its guarantee holds for safe integers, for bigints of any size, and for strings with no character outside the BMP. One entry reaches past the BMP: a range `lo <= c && c <= hi` whose bounds are each one character outside it agrees with Node on any string with no lone surrogate. A single comparison with such a character stays refused, since a string that starts in U+E000 to U+FFFF sorts after it in UTF-16 and before it by code point. A function's own or a callee's `//@ ensures` is used as a fact only because the trust gate refuses a unit with an extracted function it holds no proof of, so the promise is about units whose proofs hold. `report` runs it and prints `UNFAITHFUL` lines, and an `ASSUMES` line for each node it admits only because `//@ requires`, `//@ invariant` or callee's `//@ ensures` lines hold, naming them. `supports()` refuses with it once every committed unit is inside the subset. Until then, `packages/core/test/faithful-pending/` holds one file for each unit still outside, a list that only shrinks: the nodes and `//@` clause reads it refuses, and the open rows they wait on (its `README.md` says how), which `lemmascript-faithful.test.ts` checks. A unit already on that list only goes down. Its count may rise only when a change removes a whole-function refusal and the check reads a body it skipped before; open rows must then cover every newly visible refusal. A new unit joins the list with the checker's exact count only when open subset rows (LF-C1 to LF-C9) cover every refusal, and the pull request names those rows. Each unit has a file of its own, so two pull requests that change different units never touch the same file, and two that change the same unit's counts conflict in git rather than merge into counts that disagree. `class-guards/lsc-fidelity.test.ts` keeps every door using it.

- **Soundness checks (`soundness.ts`):** Routing (`support.ts`) and the trust gate run the same `soundnessProblems`, so a unit routed before a check existed, or changed since, meets every check again before its proof counts. They catch four things that `lsc` accepts unsoundly: mutable closure captures, non-literal default parameters, module-scope state, and union reads outside an allowlist (`union-fields.ts`). The closure and module-state check (`closures.ts`) reads the TypeScript with the compiler of the pinned `lsc`, which parses it as `lsc` does, so it needs no native module. It also refuses a bare block that declares a name, a `for` counter named like any outer binding, and shadowing inside functions. Also refuses array or object mutations that `lsc` does not follow and calls it cannot read (`mutations.ts`). Also refuses anything that could define or redefine a property, which `lsc` reads as plain data (`accessors.ts`). Also refuses importing a function with a `//@ type` line on a parameter or result, because callers assume the TypeScript types.
- **Axiom audit (`report --axioms`):** Replays the file's compiled `.olean` modules through the Lean kernel. It runs no project command.
- **Trust gate:** It fails with an `UNSOUND` line for each construct a soundness check refuses. A call into a file of the repository that the gate doesn't check is `UNSOUND`, naming that file, whatever comment or `//@ extern` it has: the change check can't read the callee. An `//@ extern` covers only a package's function, and the account's line for each extern says that `lsc` assumes it pure: same arguments, same result, changes neither its arguments nor any other state. Each function that `lsc extract` reads needs a `<f>.spec` theorem. That theorem states its generated `<f>.spec_triple`, proved by `prove_correct <f>`. `PddKitAudit.lean` checks it. The gate resolves imports with the TypeScript compiler of `lsc`. It proves an import from a checked file only when both `lsc` reports match each argument type and the result type. A `//@ type` line on the function or a type alias, a destructured parameter, or a missing type fails the import.

</details>

<details>
<summary>Pulse for C (<code>pulse-c/</code>, with <code>fstar-kit/</code>)</summary>

Pulse for C proves C in place with PAL (`pal.h`). When PAL refuses a construct, the backend writes that C again in Pulse, and KaRaMeL extracts it back to C.

- **`survey` and `report`:** They run PAL on the C files, with each library's `pal_specs.h` included first (`--include`).
- **Check, prove, and CI steps:** They fail first when a library's copy of `pal.h` is not the pinned PAL's own `test/pal.h`.
- **`toolchain`:** It takes no C files. It finds the `fstar.exe` on `PATH`. Then it compares the SHA-256 hashes of `fstar.exe`, and of the `krml`, `krmllib`, and bundled Z3 in that F\* install, with the pins.
- **Trust gate:** It decides only from PAL and F\* output: the modules, the intermediate representation, `source_range_info.json`, and F\* JSON messages. It allows F\* escapes only for the three target facts of PAL. A repository file must preprocess the same under PAL and under the build's `$CC`, with the `pal.h` annotations removed. A proved function with external linkage must be the only strong (`T`) object definition in `nm`. An `nm` or dependency-file line the gate cannot read fails, and so does an `nm` letter that does not say what the link binds.

</details>

<details>
<summary>Pulse for C# (<code>pulse-csharp/</code>)</summary>

Pulse for C# proves C# that carries `[Requires]` and `[Ensures]`, with `palcs` and F\*.

- **`palcs`'s .NET:** `palcs` runs only as `palcs.dll` under the `dotnet` of the pinned SDK's folder in pdd-kit's tools folder, with `DOTNET_ROOT` on that folder, in `supports()`, the check, prove and CI scripts, setup's smoke, and `report`. pdd-setup installs that SDK there even when a `dotnet` on `PATH` has it. When the folder does not have it, `supports()`, `ensureTool` and `report` install it with setup's own command first, and stop with the SDK, its version and the error when that fails. The shell scripts exit 127 and name the folder. `palcs`'s own launcher, which runs on whatever .NET the machine has, is never used.
- **The pinned SDK's environment:** every run of the pinned SDK's `dotnet` (`palcs`, palcs's build, the trust check's program and the `il` tool's build) gets `DOTNET_CLI_HOME` on the `cli-home` folder inside the SDK's folder, plus `DOTNET_NOLOGO`, `DOTNET_CLI_TELEMETRY_OPTOUT` and `DOTNET_SKIP_FIRST_TIME_EXPERIENCE`. .NET's first-run setup and NuGet's packages then stay in the tools folder, so a fresh or sandboxed `HOME` doesn't set them up again for each run.
- **Production IL check (`il`):** Builds the C# files with no `PAL` definition. It lists each method body outside `[Spec]` and `[Lemma]` that still calls `PalLang`, and each `.csproj` file whose `Release` or `Debug` `DefineConstants` include `PAL`. The check, prove, and CI commands also fail on each `[Lemma]` that has no `[Conditional("PAL")]`. Only an attribute named `Conditional` counts, unqualified or qualified by `System.Diagnostics.`. A `Conditional` qualified by anything else, such as `[MyNs.Conditional("PAL")]` or a `using` alias, doesn't count, and neither does `[NotConditional("PAL")]`. They also fail on an attribute that holds a character outside ASCII, and on a form feed or a vertical tab in an attribute or before its member, outside a string or comment. C# may read such a character as white space, and the check does not. They fail on a line that holds U+0085, U+2028, U+2029, or a carriage return inside the line, which C# reads as a line break. The check reads attributes only at the start of a line, so it also fails on an attribute that follows code on its line (after `{`, `}`, or `;`) and on an attribute name spelled with a Unicode escape. It reads `Lemma` after a target such as `method:` and after any qualifier, such as `global::PalLang.` It fails on a `using` alias whose target names `Lemma` or `LemmaAttribute`, because the check reads names as written, and on an alias it can't read. Aliases of PalLang's other attributes pass.
- **Trust gate:** Confirms that `palcs` and an MSBuild Release build compile the same non-ghost members, tokens, bindings, and overflow semantics. It fails on a `[Lemma]` the Release build keeps: one with no `[Conditional]`, or with one on a symbol that build defines, as the compiler binds the attribute, so no alias, target, or layout hides it. Also fails on any `[Lemma]` on a local function or a lambda, since it reads that rule only on members. It fails on `[Admit]` (`PALCS0900`), `Pal.Assume` (`PALCS0902`), F\* escapes, and generated F\* assumes or admits.

</details>

<details>
<summary>TLA+ (<code>tla/</code>)</summary>

TLA+ checks protocols between several actors, and state machines that no in-place backend takes, UI screens included. It uses TLC (`tla2tools.jar`), and Apalache for optional symbolic checks.

- **`tlc`:** Classifies a run as `PASS`, `COUNTEREXAMPLE`, `UNCHECKED`, or `ERROR`. A run is `UNCHECKED` after an incomplete exploration, a depth bound, a timeout, a simulation, symmetry with liveness, or a configuration that checks nothing.
- **`cfg`:** Writes a validated TLC configuration from a JSON model.
- **`apalache`:** Runs the pinned Apalache with the arguments that you give.

</details>

## Spec-quality internals

- `mutate` (`workflows/lib/mutants.ts`) copies the project into `--work`, and runs the check on the unchanged copy. By default it runs the backend's own command line in sh (`ToolContext.command`, from `knowledge.ts`'s `checkCommand` and `proveCommand`): prove for `--kind code`, check otherwise. Else it runs the command that `--check` names. Then it runs each one-place mutant in a clean copy with its own `TMPDIR` and `CARGO_TARGET_DIR`. The worker count follows the baseline's CPU and memory. A mutant that times out or ends abnormally runs again alone.
- The run's decisions are the rules in `mutate-job-rules.ts`: each check's outcome, how many workers run, whether a worker takes the next mutant, which mutants run again alone, how many the report lists, and why a run stopped short. Their order across workers is the TLA+ model in `models/tla/SpecQualityJobs`, which `crosscheck/replay.mjs` checks against real runs. A SIGINT, SIGTERM or SIGHUP stops every running check. A run cancelled before its last look for a cancel, once its checks and reruns have ended, fails with no report.
- Each mutated file gets the command for that file alone. A backend whose `commands.checksTogether` is set (pulse-c, pulse-csharp) gets one command over the unit's sources. Those are the mutated files, then the files `commands.sources` gives (pulse-csharp's project), or else the `--input` files without `pdd_spot`. The `--input` files with `pdd_spot` go to the check as the unit's SPOTs (`Unit.spots`). A code run's prove leaves them out, and still verifies the SPOTs it finds itself. The baseline runs each distinct command in a fresh copy, and each keeps a `CARGO_TARGET_DIR` named by its own digest.
- Before the backend's own command runs in a copy, the copy gets a `.git` file that points at a private git folder in `--work` (`projectGit`). That folder holds an index of the project's entries under `--root`, reads the project's objects through an alternate, and has a config of `mutate`'s own. `mutate` refuses a link in the copy that leads out of it, except its own links to dependency folders. It follows the links to `--root` and `--work` before it writes anything.
- It skips comments and strings, except LemmaScript `//@` annotations in TypeScript files and pal-csharp `[Requires]` and `[Ensures]` strings in C# files. It refuses symlinks, files with more than one hard link, and files in linked dependency folders such as `node_modules`, `.venv`, `.lake/packages`, and `.pdd-kit/vendor`.
- `--sample` and `--budget` reuse the cache in `--work`. Its key covers the project copy, the changed text, the `--input` files, the command, the environment, the pins, and `--jobs`. A full run never reads the cache.
- `spec-quality` (`workflows/lib/spec-quality.ts`) holds the bars in `specQualityThresholds`. It refuses partial, stopped, cached, or errored runs, and stale reports: each report records the SHA-256 of every changed, `--input`, manifest, and `--source` file.
- A claimed equivalent mutant passes only when a `--review` entry, keyed by mutant ID and file hash, confirms it as `equivalent` with a cited command.
- The tests are `packages/core/test/spec-quality*.test.ts` and `mutate-runs.test.ts`.

## Test a backend

Run these commands from the repository root. For the full setup of a fresh checkout, see [CONTRIBUTING.md](../../CONTRIBUTING.md).

1. Install the dependencies, and build the native module, which the tests load:

   ```bash
   npm ci
   npm run build:native
   ```

2. Run the backend tests:

   ```bash
   node --test --test-force-exit packages/core/test/backends-*.test.ts packages/core/test/backend-*.test.ts \
     packages/core/test/verus-*.test.ts packages/core/test/lemmascript-backend.test.ts \
     packages/core/test/pulse-c-backend.test.ts packages/core/test/pulse-csharp-backend.test.ts \
     packages/core/test/tla-backend.test.ts
   ```

   The tests run offline, in a temporary home and tools folder, so they install no proof tool. A pass ends with `fail 0`.

3. To run only the tests in one file whose names match, add `--test-name-pattern`:

   ```bash
   node --test --test-force-exit --test-name-pattern="explicit override" packages/core/test/backends-registry.test.ts
   ```

4. To see the routing for a file, and a backend's knowledge, run the `pdd-kit` command from the checkout:

   ```bash
   node bin/pdd-kit.mjs tool backend src/lib.rs
   node bin/pdd-kit.mjs tool verus knowledge
   ```

## Add a backend

Before you start, open an [issue](https://github.com/githubnext/pdd-kit/issues), as [CONTRIBUTING.md](../../CONTRIBUTING.md) asks for a new backend. The TLA+ backend in [`tla/`](../../packages/core/src/backends/tla/) is a small model to copy. Paths are under `packages/core/src/backends/` unless they start with `packages/` or `apps/`. To add a backend, do these steps:

1. Create `<id>/index.ts`. Export a `ProofBackend` (see [`types.ts`](../../packages/core/src/backends/types.ts)), named in camelCase after the folder.
2. Pin the tool in `<id>/pins.ts`, with its version and a SHA-256 checksum or commit. In the same file, write the function that installs it with `pinnedToolHome()` from `install.ts`. Call that function from `ensureTool` in `index.ts`. You do not edit `install.ts`.
3. Implement `supports()` in `<id>/support.ts`: run the pinned tool on the unit's existing files, and turn its errors into refusal reasons.
4. Add the backend's `pdd-kit tool` commands in `<id>/tools.ts`, its user words in `<id>/terms.ts`, and its source checkout in `<id>/sources.ts`. `tool-cli.ts` reads the registry, so it does not change.
5. If its language is new, add the language's row, with its aliases and file extensions, to `divergenceProbes` in [`packages/core/src/workflows/lib/divergence-probes.ts`](../../packages/core/src/workflows/lib/divergence-probes.ts). That row defines the language key.
6. Add the backend to `registry` in `registry.ts`. Claim only language keys that no other backend claims.
7. For an in-place backend, add its trust gate:
   1. Write the gate in `<id>/trust.ts`, with the helpers in `trust-kit/sites.ts`.
   2. Add the ID to `gateBackends` in `trust-kit/file.ts`. Then add its usage to `trustGateUsages`, and its branch to `trustGate()`, in `trust-kit/main.ts`.
   3. Add `trust: trustTool(...)` and `"trust-gate": trustGateTool(...)` to `<id>/tools.ts`.
   4. Regenerate the gate's body, as [Trust gates](#trust-gates) shows.
8. Write the backend's skill in `apps/skills/core/<name>/SKILL.md`, and name it in the backend's `skills` list. Use the backend ID as `<name>`, as `verus` and `tla` do. Then run `npm run sync:skill-copies`, and commit the copies that it writes under `apps/*/.plugin-root/skills/`.
9. Add `packages/core/test/<id>-backend.test.ts`, and add the backend to the expected list in `backends-registry.test.ts`.
10. Update every docs list of the backends:
    - The pin table in [core.md](core.md#pins-live-in-code-only), and its count of backends.
    - The tables and the list of backend IDs in [Proof backends](../../packages/core/docs/proof-backends.md#which-backend-proves-your-code).
    - The `#proof-backend` entry in the [glossary](../reference/glossary.md#proof-backend).
11. Run `npm run typecheck` and `npm test`.
