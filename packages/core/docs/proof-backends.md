# Proof backends and tool pins

This reference is for contributors and engineers who change backend routing, read a trust gate's result, or add a proof backend. It explains how PDD Kit picks a backend, what each backend checks, where its files live, and how pinned tools install.

Related pages:

- For mutation and differential checks, see [Spec quality and assertions](spec-quality.md).
- For the parts of a plan, see [Read a PDD Kit plan](readable-plan.md).
- For the pin table and the rest of the core package, see [The core package](../../../docs/agent-guides/core.md).

## How PDD Kit picks a backend

PDD Kit proves your code in place when an in-place backend's pinned tool accepts it. A unit goes to a TLA+ model in three cases:

- The plan or a project setting names `tla`.
- The unit is a protocol between several actors.
- The unit is a state machine, and no in-place backend takes its code.

Any other unit that no backend takes stays a trusted boundary with tests. A pinned tool decides what a backend supports. PDD Kit keeps no fixed list.

The following diagram shows how `resolveBackend` picks a backend, asks its tool, and handles a refusal. It tries each backend at most one time, so resolution always ends:

```mermaid
flowchart TB
    unit["Unit<br/>files, language, subject"]:::actor --> pick{"Resolve choice<br/>1. Plan override / path<br/>2. Protocol → tla<br/>3. Lang setting / in-place<br/>4. State machine → tla"}:::pdd
    pick -- "No backend<br/>claims it" --> trust["Trusted boundary<br/>with tests (backend: null)"]:::actor
    pick --> probe["Install pin & run<br/>backend.supports()"]:::pin
    probe -- "Accepts" --> ok["Use backend"]:::proved
    probe -- "Refuses & explicit<br/>(override / path)" --> stop["Stop<br/>BackendResolutionStop"]:::fail
    probe -- "Refuses & default" --> machine{"State machine?"}:::ext
    machine -- "Yes" --> tla["Install pin & run<br/>tla supports()"]:::pin
    machine -- "No" --> trust
    tla -- "Accepts" --> ok
    tla -- "Refuses" --> trust

    classDef pdd fill:#e0f2fe,stroke:#0369a1,color:#0c4a6e
    classDef pin fill:#ede9fe,stroke:#6d28d9,color:#4c1d95
    classDef proved fill:#dcfce7,stroke:#15803d,color:#14532d
    classDef ext fill:#fef3c7,stroke:#b45309,color:#78350f
    classDef actor fill:#f1f5f9,stroke:#475569,color:#0f172a
    classDef fail fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
```

### Choice order

`choose()` in `packages/core/src/backends/resolve.ts` picks the first backend in this order:

1. The backend that the plan names for the unit. This choice is explicit.
2. The project setting for the unit or its path, in `.pdd-kit/backends.json`. This choice is explicit.
3. `tla`, when the unit's subject is `protocol`.
4. The project setting for the unit's language.
5. The in-place backend that claims the language.
6. `tla`, when no backend claims the language and the unit's subject is `state-machine`.

With none of these, the unit stays a trusted boundary with tests. `pdd-kit tool backend` then says to name the subject if the unit is a protocol or a state machine.

### What happens when the tool refuses

`supports()` runs the pinned tool on the files that exist: Verus with `--no-verify`, PAL without `--palow-permissive`, `palcs`, or `lsc`. A tool error becomes a refusal. `supports()` never checks files that a plan did not create yet.

The following table shows what `resolveBackend` does after a refusal:

| Case | Result |
| --- | --- |
| An explicit choice refuses | Throws `BackendResolutionStop`. An explicit choice never falls back. |
| A choice by language refuses, and the unit's subject is `state-machine` | Tries `tla`. |
| The refusing backend names a `fallback` | Tries it, then each next fallback. A fallback that already refused throws `BackendResolutionStop`. No backend names a fallback now. |
| Nothing is left to try | Keeps the unit as a trusted boundary with tests (`backend: null`). |
| A pinned tool is missing | Installs the pin before it asks the tool. A failed install throws `ToolInstallStop`, which names the tool, version, error, and required hosts. |

To see the backend that PDD Kit picks for a unit, and why, run `pdd-kit tool backend FILE`. Replace `FILE` with the unit's source file.

## Backends

PDD Kit registers five backends. The following table shows what each backend proves and its own commands under `pdd-kit tool BACKEND`:

| Backend | Languages | How it proves | Backend commands |
| --- | --- | --- | --- |
| **Verus** | `rust` | In place | `report`, `trust`, `build`, `scaffold`, `trust-gate` |
| **LemmaScript** | `javascript` (TypeScript) | In place, on Lean | `report`, `trust`, `trust-gate` |
| **Pulse for C** | `c` | In place with PAL, or a Pulse rewrite that KaRaMeL extracts | `survey`, `report`, `toolchain`, `trust`, `trust-gate` |
| **Pulse for C#** | `csharp` | In place with `palcs` | `report`, `il`, `trust`, `trust-gate` |
| **TLA+** | Subjects: `protocol`, and `state-machine` when no in-place backend takes it | Model and trace replay | `tlc`, `cfg`, `apalache` |

Every backend also has `mutate`, `differential`, `spec-quality`, `source`, and `knowledge`.

The following table shows where each backend keeps its files and its pins. Pin files are under `packages/core/src/backends/`:

| Backend | In-place spec module | Other files | Pin files |
| --- | --- | --- | --- |
| **Verus** | `<crate>/src/verus_specs.rs` (`#[cfg(verus_only)]`) | Crate files, `// TRUSTED:` comments, `pdd_spot` tests, `.github/pdd-kit/trust-gate.mjs` | `verus/release.ts` |
| **LemmaScript** | None (`//@ extern` on `declare function`) | Lean beside the TypeScript, the Lake configuration beside `package.json`, SPOTs in `*.test.ts`, `.github/pdd-kit/trust-gate.mjs` and `PddKitAudit.lean` | `lemmascript/lsc.ts` |
| **Pulse for C** | `<library>/pal_specs.h` (`--include`) | A copy of `pal.h`, `// TRUSTED:` comments, C test SPOTs, a `<Module>/` Pulse rewrite, `.github/pdd-kit/trust-gate.mjs` | `pulse-c/pal.ts`, `pulse-c/toolchain.ts` |
| **Pulse for C#** | `<project>/PalSpecs.cs` (compiled only with `PAL` defined) | `// TRUSTED:` comments, `[Conditional("PAL")]` lemmas and void intrinsics, test project SPOTs, `.github/pdd-kit/trust-gate.mjs` | `pulse-csharp/setup.ts` |
| **TLA+** | None | `models/tla/<Module>/`: the spec, configurations, SPOTs, and `crosscheck/` | `tla/pins.ts` |

## Trust gates

Each in-place backend has a trust gate. The gate runs while PDD Kit proves the code, and again in your continuous integration (CI). It checks three things:

- Each assumption that the tool reports has its own `// TRUSTED: <why>` comment, and each comment has its assumption.
- The proof has no hidden admits.
- The build that ships compiles the same code that the proof tool checked.

Each in-place backend has two gate commands:

- `pdd-kit tool BACKEND trust` runs the gate. It exits `1` when the account is not justified.
- `pdd-kit tool BACKEND trust-gate` writes `.github/pdd-kit/trust-gate.mjs`. One file serves every in-place backend that a project uses. A write keeps the backends that the file already serves and adds this backend. The file holds the code of only those backends.

`trust-gate --check` writes nothing. It exits `1` unless the file is current and serves the backend.

CI runs `node .github/pdd-kit/trust-gate.mjs BACKEND …`. The following table shows its exit codes:

| Exit code | Meaning |
| --- | --- |
| `0` | The account is justified. For Verus with `--expect`, the account matches the `--expect` list. |
| `1` | The account is not justified, it does not match the `--expect` list, or the gate cannot read it. |
| `2` | The file does not serve the backend, or an argument has a mistake. |

## Backend details

### Verus

Verus proves Rust in place, `async` functions included when Verus accepts them. Its code is in `packages/core/src/backends/verus/`.

**Scaffold a crate.** `pdd-kit tool verus scaffold --crate DIR` adds only the entries that are missing. It does not change the functions that exist. It adds these entries:

- The `vstd` dependency and `[package.metadata.verus] verify = true`.
- The `unexpected_cfgs` lints for `verus_only`, `verus_keep_ghost`, and `pdd_refute`.
- `#[cfg(verus_only)] mod verus_specs;` in the crate root, and `src/verus_specs.rs`.

The following table shows the exit codes of `scaffold`:

| Exit code | Meaning |
| --- | --- |
| `0` | Scaffold wrote its files and ran the check command, whether Verus proved the crate or not. Run `pdd-kit tool verus trust` for the verdict. |
| `1` | Scaffold refuses the state of the repository, or a step fails. Examples: a symbolic link on the path to a file it writes, a stopped install, or a failed `cargo verus new`. |
| `2` | A usage mistake. Examples: no crate and no `--name`, a name that Cargo refuses, or the manifest of a workspace. |

**Run the trust gate.** `pdd-kit tool verus trust` reads two inputs: the Verus Intermediate Representation (VIR) log after macros, and the build's macro expansion (`-Zunpretty=expanded`, with the Rust of Verus). It applies these rules:

- These items each need their own `// TRUSTED: <why>` comment directly before them:
  - `external_body` functions, consts, and statics.
  - `assume_specification`, `external_fn_specification`, `external_type_specification`, and `external_trait_specification`.
  - `exec_allows_no_decreases_clause`, and build scripts (`build.rs`).
  - Unverified impls of a trait that Verus knows or that `rustc` uses (lang items, auto traits).
  - Each `unsafe impl`, and each unverified `Drop` impl on a type that Verus knows.
- Several impls at one place use `// TRUSTED(<trait>): <why>`. A stray comment fails.
- A hand-written `#[automatically_derived]` fails.
- An impl that the built-in derive of `rustc` writes needs no comment. See [Derives the compiler writes](#derives-the-compiler-writes).
- `assume`, `admit`, and `assume_termination` always fail, in code and in tests.
- Verus's own `assume(has_resolved(…))` is checked with `--no-cheating --no-verify`. It is never allowed in a `#[verus::trusted]` function.

**Check tests and targets.** The gate verifies `pdd_spot` tests with `--tests`. It confirms that each `pdd_refute` test fails alone. It refuses build scripts that detect Verus, and specs written outside `verus_specs.rs`. It also notes when the project build uses a different `rustc` than Verus.

**Run the gate in CI.** `pdd-kit tool verus trust-gate` adds Verus to `.github/pdd-kit/trust-gate.mjs`. CI then runs the same account as `trust`, with only Node.js, Cargo, and the pinned Verus release. `node .github/pdd-kit/trust-gate.mjs verus --crate CRATE` exits `1` in two cases:

- The account does not end with `trust account: justified`, and its verdict is not `matches` for its `--expect` list.
- The Verus on `PATH` is a different release.

<details>
<summary>Build-versus-Verus parity (<code>expand.ts</code>)</summary>

The check compares the expanded items of the plain build with those of the Verus build. It fails on each difference, except these:

- The ghost-only `verus_specs` module.
- Validated imports for Verus only: `::vstd::prelude::*`, `crate::verus_specs`, or full-path ghost imports that agree with `cargo metadata`.
- Trusted `#[cfg(not(verus_keep_ghost))] mod` modules, with no trait impls or link attributes.
- Trusted `#[cfg_attr(not(verus_keep_ghost), <attr>)]` items.

</details>

<details>
<summary>Trust boundary and build environment (<code>account.ts</code>)</summary>

The account does not trust committed repository files or the caller's environment. It trusts programs installed under system directories and Rust toolchain directories. A host where an attacker can change installed system programs is out of scope.

**Environment.** Every account command runs through `accountRunner`, with only the environment that it needs:

- `HOME`, the Rust homes, the locale, and the network settings.
- A `PATH` of trusted directories only.
- `VERUS_Z3_PATH`, which points to the Z3 binary beside the real `verus`.

**Trusted directories.** The account follows symlinks to the real toolchain. It then trusts these directories:

- The system directories.
- The `bin` directory of `CARGO_HOME`, and the Rustup home (`RUSTUP_HOME`). For both, it trusts the defaults and the folders that the caller names.
- The `verus` directory in `PDD_KIT_TOOLS_HOME` (default `~/.pdd-kit/tools`). `verus trust` installs the pinned release there when it finds no Verus that it trusts. The CI install step also puts the release there.
- The directory of the resolved binary of the running Node.js.
- The real location of a toolchain or Verus release that the Rustup home or the tools folder links to. This includes the `bin` directories of that copy.

Nothing in the project, its repository, or temporary directories is trusted.

**What runs outside the account.** `ready`, `check`, and the `node`, `git`, and `pdd-kit` of a CI job run in the caller's environment. The account itself runs through its fail-closed runner. It uses the pinned release in the PDD Kit tools folder and only the trusted directories. So the caller cannot change a failing proof into a pass with a program, an environment variable, or a file. This holds on a host whose system programs and Rust toolchain are as installed.

`ready` runs no program of the release or of the project. It checks the files of the release and its `version.json`, and that a crate is configured. The account starts no program that it cannot trust. It removes a trusted folder from its own `PATH` in two cases:

- A program that the account would run from the folder is not trusted.
- The Verus in the folder would start a `rust_verify`, `z3`, or `cvc5` from beside itself that is not trusted.

**Program resolution.** The build starts some programs by name: `cargo`, `rustc`, `rustup` proxies, `cc` or the configured linker, `ld`, `verus`, `rust_verify`, and `z3`. The account finds each one on the caller's `PATH` and follows directory and file symlinks. Each program must be in a trusted directory. If a program is not, the account fails and names the program.

- On POSIX, the account checks the first executable file that matches the name. In directories that are not trusted, it compares names without case, because some file systems ignore case, such as macOS APFS.
- On Windows, the account checks each extension that a program could select in the crate directory or on `PATH`: Rust `Command` (`.exe`), Node.js (`.com`, `.exe`, current directory first), `cmd` (`PATHEXT`), and PowerShell (`.ps1`).

A property test checks this rule on generated POSIX and Windows `PATH` layouts.

**Build-config refusals.** The account fails on configuration that can make `rustc` compile or link code that differs from what `cargo metadata` reports:

- `[env]` keys, compiler wrappers, or a different `rustc`.
- `[source]` replacements, `paths`, `[patch]`, and `[unstable]`.
- Build-script overrides, and an `[alias]` for `verus`.
- `rustflags` other than lints and code generation, and link arguments other than plain standard-linker options.
- Profile keys that change runtime semantics, and `.json` targets.
- Registry indexes that the project sets.
- Caller environment variables that give other code, programs, flags, or search paths to `rustc`, a C compiler, the linker, or the loader.

Each refusal names the key and its file (or the variable), the program that the account found on `PATH`, and the fix.

</details>

#### Derives the compiler writes

The proofs already trust `rustc`. So the Verus account counts each impl that a built-in derive of `rustc` writes as part of the compiler. Such an impl needs no `// TRUSTED:` comment. The account still lists it as `compiler-trusted`, with the derive and the built-in macro.

For example, a crate named `backend` has this `src/lib.rs`:

```rust
use vstd::prelude::*;

verus! {
#[derive(Clone, Copy)]
pub enum Kind { Dog, Cat }
} // verus!
```

To see how the account counts the derives of the type, run the following command:

```bash
pdd-kit tool verus trust --crate backend
```

The account lists the three impls that the two derives write, and needs no comment for them. Each line names a place in your own file, so a crate with more lines above the type shows other line numbers:

```text
--- 3 impl(s) rustc's built-in derives write, trusted as part of the compiler, so they need no TRUSTED comment
compiler-trusted  impl core::clone::TrivialClone for backend::Kind  src/lib.rs:5  (#[derive(Clone)] at src/lib.rs:4 is rustc's built-in core::clone::Clone, by rustc's own record of the build, and the impl is what it writes, token for token)
compiler-trusted  impl core::clone::Clone for backend::Kind  src/lib.rs:5  (#[derive(Clone)] at src/lib.rs:4 is rustc's built-in core::clone::Clone, by rustc's own record of the build, and the impl is what it writes, token for token)
compiler-trusted  impl core::marker::Copy for backend::Kind  src/lib.rs:5  (#[derive(Copy)] at src/lib.rs:4 is rustc's built-in core::marker::Copy, by rustc's own record of the build, and the impl is what it writes, token for token)
```

A crate checked against a trust list with `--expect` needs no line for the methods of such an impl either. The earlier `verified/verus/` layout keeps such a list.

<details>
<summary>When an impl counts as the compiler's</summary>

An impl counts as the compiler's only when all three checks hold:

- **Same tokens:** The impl is token for token what the built-in derive writes for the same type definition, in a file with nothing imported. The crate's edition is 2018 or later.
- **Same macro:** `rustc` records its own macro expansions (`-Zunpretty=expanded,hygiene -Zverbose-internals`, with the Rust release that Verus uses). This record shows two things. In that expansion, the derive on the type wrote the impl. And this derive is the macro that `rustc` means by that name where nothing is imported.
- **Same attribute:** The record shows that the derive ran under the built-in `derive` attribute of `rustc`, written around it. No other attribute macro ran from that place.

The account expands the crate two times: one time without the record, and one time with it. The two expansions must have the same derived impls, one for one and token for token. If they differ, no impl of a derive counts as the compiler's, and the account fails with `UNREAD`.

Each other derive needs its `// TRUSTED:` comment. Such a derive can have the name of a built-in and write the trait of that built-in. The account then names the macro that `rustc` ran for it, or the attribute that ran it. The impl fails as `FORGED`, whatever its comment, in two places:

- On a type declared in `verus!`. There, Verus reads `#[automatically_derived]` as the mark of a built-in derive.
- Where a source writes the text of the impl, as a `macro_rules!` derive does.

This applies to the following derives, also when they write the exact tokens of the built-in:

- A proc-macro derive with the name of a built-in, imported directly (`use other::Clone;`) or through a re-export.
- A crate's own `macro_rules!` derive with the name of a built-in.
- A built-in imported under another name (`use core::clone::Clone as Dup;`).
- An attribute macro imported as `derive`, also one that forwards the built-in derive.
- A derive that a `macro_rules!` body writes, or one on a type inside the body of a function.

A glob import of a derive with the name of a built-in (`use other::*;`) does not compile. `rustc` reports that the name is ambiguous.

**Limit.** These checks read two expansions of the crate, and the build that ships compiles the crate again. A proc macro can know how `rustc` runs it. So a macro can pass for the built-in if it does both of these things:

- It writes the exact tokens of the built-in in the expansion that the account compares.
- It lets the built-in derive run in the expansion that `rustc` records.

The account then credits the code of the built-in, token for token. The other expansion comparisons in the account make the same assumption. They assume that the crate's macros write the same code each time `rustc` expands the crate.

</details>

### LemmaScript

LemmaScript translates TypeScript `//@` contracts to Lean with `lsc` (Velvet), inside the Lake project of the TypeScript package. Its code is in `packages/core/src/backends/lemmascript/`, with the Lean toolchain, build and axiom audit in `lean-kit/`. It has three checks:

- **Soundness checks (`support.ts`):** Catches three things that `lsc` accepts but cannot prove soundly: mutable closure captures, default parameters that are not literals, and module-scope state.
- **Axiom audit (`report --axioms`):** Replays the file's compiled `.olean` modules through the Lean kernel. It runs no project command.
- **Trust gate (`trust`, `trust-gate`):** Each function that `lsc extract` reads needs a `<f>.spec` theorem. That theorem states its generated `<f>.spec_triple`, proved by `prove_correct <f>`. `PddKitAudit.lean` checks it.

<details>
<summary>What the LemmaScript trust gate refuses</summary>

The trust gate fails on these items:

- `//@ skip`, except on whole refuted-SPOT functions in `*.test.ts` files that nothing imports.
- An incomplete `//@ verify`.
- `sorryAx`, `native_decide`, `@[extern]`, `@[implemented_by]`, or axioms that are not externs.

Each `//@ extern`, and each unchecked import, needs a `// TRUSTED:` comment. The gate resolves imports with the TypeScript compiler of `lsc`.

</details>

### Pulse for C

Pulse for C proves C in place with PAL (`pal.h`). When PAL refuses a construct, the backend writes that C again in Pulse, and KaRaMeL extracts it back to C. Its code is in `packages/core/src/backends/pulse-c/` and `fstar-kit/`. It has two kinds of checks.

**Toolchain checks (`survey`, `report`, `toolchain`):**

- Each check includes `pal_specs.h` before the C files.
- They check that the committed `pal.h` matches the pinned PAL.
- They compare the SHA-256 hashes of `fstar.exe`, `krml`, `krmllib`, and Z3 with the pins.

**Trust gate (`trust`, `trust-gate`):** The gate decides only from PAL and F\* output: the modules, the intermediate representation (IR), `source_range_info.json`, and F\* JSON messages.

<details>
<summary>What the Pulse for C trust gate refuses</summary>

The gate fails on these items:

- `_pal_admit`, and assumes or admits that are not from PAL.
- F\* escapes beyond the three target facts of PAL.
- `#line` directives, or a mismatch of the C standard.
- A repository file that preprocesses differently under PAL and under the build's `$CC`, with `pal.h` annotations removed. This catches `#ifdef C2PULSE` or `__clang__` drift.
- A proved function with external linkage that is not the only strong (`T`) object definition in `nm`.

Each unproved outside function, each `_include_pulse` module, and each `_inline_pulse` needs a `// TRUSTED:` comment.

</details>

### Pulse for C#

Pulse for C# proves C# that carries `[Requires]` and `[Ensures]`, with `palcs` and F\*. Its code is in `packages/core/src/backends/pulse-csharp/`. It has two checks.

**Production Intermediate Language (IL) check (`il`):** The check builds the C# files with no `PAL` definition. It lists two kinds of items:

- Each method body outside `[Spec]` and `[Lemma]` that still calls `PalLang`.
- Each `.csproj` file whose `Release` or `Debug` `DefineConstants` include `PAL`.

The check, prove, and CI commands of the backend also fail on each `[Lemma]` that has no `[Conditional("PAL")]`.

**Trust gate (`trust`, `trust-gate`):** The gate confirms that `palcs` and an MSBuild Release build compile the same non-ghost members, tokens, bindings, and overflow semantics.

<details>
<summary>What the Pulse for C# trust gate refuses</summary>

The gate fails on these items:

- `[Admit]` (`PALCS0900`) and `Pal.Assume` (`PALCS0902`).
- F\* escapes, and generated F\* assumes or admits.

These compiler-bound trust items need a `// TRUSTED:` comment each: `[PulseBody]`, `[IncludePulse]`, `[IncludePulseFile]`, `[PulseType]`, `[SpecBinding]`, `[SpecType]`, `[SpecOp]`, `[SpecCtor]`, `[SpecCase]`, `[RegionOp]`, `[NonNull]`, and `Pal.InlinePulse`.

</details>

### TLA+

TLA+ checks protocols between several actors, and state machines that no in-place backend takes, UI screens included. Its code is in `packages/core/src/backends/tla/`. It uses TLC (`tla2tools.jar`), and Apalache for optional symbolic checks. It has three commands:

- **`tlc`:** Classifies a run as `PASS`, `COUNTEREXAMPLE`, `UNCHECKED`, or `ERROR`. A run is `UNCHECKED` after an incomplete exploration, a depth bound, a timeout, a simulation, symmetry with liveness, or a configuration that checks nothing.
- **`cfg`:** Writes a validated TLC configuration from a JSON model.
- **`apalache`:** Runs the pinned Apalache with the arguments that you give.

## Proof layout

In-place backends keep contracts, invariants, and proof hints on your functions, in your own files. Only the model backend, TLA+, uses a separate directory: `models/tla/`. In-place projects follow these rules:

- Each crate or package has one spec module, compiled only for verification.
- Every assumption has `// TRUSTED: <why>` directly before it.
- SPOTs are in your own tests, marked `pdd_spot` (or `pdd_refute` for a refuted SPOT).

The following tree shows the in-place layout of a Verus crate at `backend/`:

```text
backend/Cargo.toml                vstd, [package.metadata.verus] verify = true, unexpected_cfgs lints
backend/src/lib.rs                #[cfg(verus_only)] mod verus_specs;
backend/src/handlers/cart.rs      add_to_cart inside verus!, // TRUSTED: comments, #[cfg(test)] mod spots
backend/src/verus_specs.rs        outside-type specs and shared lemmas, each with // TRUSTED:
.github/pdd-kit/trust-gate.mjs    CI trust gate for every verified crate
```

### Plans that share a crate

Several plans can verify one crate, each built in parallel on its own branch. Before any build starts, the person or agent that coordinates the plans does these steps:

1. Run `scaffold`.
2. Add the spec of each outside type that a plan needs to the spec module, with its `// TRUSTED:` comment.
3. Merge that pull request (PR).

The builds never edit the spec module. A build that needs a spec that the module lacks stops and asks the coordinator for it. So the builds run in parallel with no file conflicts. Each plan checks its own files and the spec module, and CI checks the whole crate.

<a id="moving-an-existing-project-in-place"></a>

### Move an existing project in place

Projects that use `verified/<backend>/` still work, but no scaffold creates those directories. To move such a project in place, follow the steps for its backend.

**Verus:**

1. Run `pdd-kit tool verus scaffold --crate CRATE`.
2. Move shared specs and lemmas into `src/verus_specs.rs`.
3. Move function contracts and `pdd_spot` tests into the crate.
4. Replace `trusted.txt` with `// TRUSTED: <why>` comments.
5. Run `pdd-kit tool verus trust --crate CRATE`. Confirm that it exits `0` with `trust account: justified`.
6. Delete `verified/verus/`.
7. Run `pdd-kit tool verus trust-gate` to write `.github/pdd-kit/trust-gate.mjs`.

Replace `CRATE` with the crate's directory.

**Other backends:**

- **TLA+:** Move `verified/tla/<Module>/` to `models/tla/<Module>/`. Move each top-level `crosscheck/<Unit>/` into its model directory.
- **LemmaScript:** Move the Lake configuration beside `package.json`, and update its relative paths. Move SPOTs into `*.test.ts`.
- **Pulse for C and Pulse for C#:** Move SPOTs into the C or C# test project. Move any Pulse rewrite to `<Module>/` beside the C files.

## Tool pins and installs

PDD Kit installs each pinned tool the first time a request needs it:

- **Tools folder (`packages/core/src/backends/install.ts`):** Pinned tools install to `PDD_KIT_TOOLS_HOME/<tool>/<version>/` (default `~/.pdd-kit/tools`). Each install stages in a temporary directory, then renames atomically.
- **Checkouts:** PAL and `pal-csharp` checkouts go to `.pdd-kit/vendor/`, unless `PDD_KIT_PAL_HOME` or `PDD_KIT_PALCS_HOME` names another folder.
- **Offline mode:** When `ATOMIC_OFFLINE` or `PI_OFFLINE` is set, `pinnedToolHome` downloads nothing. It throws `ToolInstallStop` if a pin is missing.
- **Source checkouts (`packages/core/src/backends/source.ts`):** `pdd-kit tool BACKEND source` checks the tool's upstream repository out at its exact pinned commit. It shows where the tool's tests and refusal checks are.

## Key invariants

Backend registration and pin management keep three rules:

- **Code owns every pin.** Every release tag, commit SHA, and SHA-256 checksum is in code. See the [pin table](../../../docs/agent-guides/core.md#pins-live-in-code-only). Skills never name pins.
- **One directory per backend.** Each directory `packages/core/src/backends/<id>/` without `-kit` in its name exports a valid `ProofBackend` that matches its camelCase name. No two backends claim the same language key, and each claim is a language key (`registry-rules.ts`).
- **One spec module per crate or package.** Outside-type specs are there one time, so the proof tool never sees a spec two times.

## Source files

The following table maps each part of the proof backends to its main source files:

| Path | Role |
| --- | --- |
| `packages/core/src/backends/registry.ts`, `registry-rules.ts` | Registers the five backends. Holds the subject rules, directory conventions, and registry validation. |
| `packages/core/src/backends/resolve.ts`, `types.ts`, `layout.ts` | Backend resolution, `supports()` probes, fallbacks, and the in-place and model layout paths. |
| `packages/core/src/backends/install.ts`, `source.ts` | Checksummed per-version installs, and pinned upstream source checkouts. |
| `packages/core/src/backends/trust-kit/` | The one committed trust gate (`trust-gate.mjs`). It holds the runner that LemmaScript, Pulse for C, and Pulse for C# share, and the Verus account from `verus/trust-gate-body.mjs`. |
| `packages/core/src/backends/lean-kit/`, `fstar-kit/` | Shared code: the Lean toolchain, build and axiom audit that LemmaScript uses, and the F\* and Pulse code. A `-kit` directory exports no backend. |
| `packages/core/src/backends/<id>/index.ts` | The `ProofBackend` export of each backend: `verus`, `lemmascript`, `pulse-c`, `pulse-csharp`, and `tla`. |

## Run the backend tests

To run the backend tests and diagnostics from a repository checkout, do these steps:

1. Build the `ast_grep` native module, which the tests load:

   ```bash
   npm run build:native
   ```

2. Run the backend unit tests:

   ```bash
   node --test packages/core/test/backends-*.test.ts packages/core/test/backend-*.test.ts \
     packages/core/test/verus-*.test.ts packages/core/test/lean-*.test.ts \
     packages/core/test/lemmascript-backend.test.ts packages/core/test/pulse-c-backend.test.ts \
     packages/core/test/pulse-csharp-backend.test.ts packages/core/test/tla-backend.test.ts
   ```

3. Print the backend for a source file, and why PDD Kit picks it:

   ```bash
   node bin/pdd-kit.mjs tool backend SOURCE_FILE
   ```

   Replace `SOURCE_FILE` with a source file in your repository, such as `src/lib.rs`.

4. Optional: Print the skills, pins, install commands, layout, and CI steps of Verus:

   ```bash
   node bin/pdd-kit.mjs tool verus knowledge
   ```
