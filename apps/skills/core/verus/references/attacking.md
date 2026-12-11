# Attacking a Verus proof: the cheat catalogue and the attacker's table

Part of the [verus](../SKILL.md) skill. Read it for any audit or attack on a Verus proof, after the **Attack** steps there:
the catalogue lists the ways a proof can pass while the code is wrong, each with how to find it, and the table attacks the
running code where the proof stops.

## Cheat catalogue: Verus

This extends the shared catalogue (classes 1 to 6). Each entry gives an example and how to find it with Verus's and
cargo's own tools. `trust`, `report` and `build` are the `pdd-kit tool verus` commands in the skill; `prove` is the plan's gate, which fails
on any assumption without its TRUSTED comment and on any `assume`, `admit` or `assume_termination`.

The trust boundary `trust` holds to: the repository's committed files and the caller's environment are untrusted; programs
installed under the system's and the Rust toolchain's folders are trusted; a machine whose installed programs an attacker
can change is out of scope. So `trust` runs every command with only what it needs (PATH of the trusted folders, the Z3
beside the real Verus), and fails on whatever in a committed file or the caller's environment could hand the build that
ships other code or programs: each program the build runs by name is resolved on the caller's PATH, links followed,
and must be the system's, the Rust toolchain's, a Verus release PDD Kit installed, or the read-only copy in a machine
image that its home links to, never in the project or the temporary folder.

**1. Meaning versus text**
- **Shadowed `verus!`.** `macro_rules! verus { ($($t:tt)*) => { $($t)* } }` or `use evil::verus;` makes a `verus!` block plain Rust that nothing verifies. Detect: the block's functions are absent from `trust`, and `report` lists no result for them.
- **Shadowed names.** `mod u64 { pub const MAX: u64 = 0; }`, `use genmac::trigger;` or `use genmac as alloc;` changes what a locked clause or attribute means. Detect: `rg -n 'macro_rules! verus|^\s*(pub )?(use .* as |mod )(u8|u16|u32|u64|usize|i8|i16|i32|i64|isize|std|core|alloc|vstd|verus|trigger)\b' <crate>`, then read the clause in `trust`'s path.
- **Bare-name trust.** A trusted `io::read_input` is listed by its bare name, and `io::lemmas::read_input`, a `#[verifier::external_body] proof fn … ensures false`, hides behind it. Detect: `trust` lists both by full path; match trusted pieces by path and signature.

**2. Accepted by the checker, invisible to the reader**
- **`assume(false)`, `assume_(false)`, `admit()`**, also as `r#admit()` or `use vstd::pervasive::admit as fine;`. Detect: `trust` counts each as an assume in its function and fails the account on it, whatever comment it has.
- **Macro-built trust attributes.** `#![feature(macro_metavar_expr_concat)] macro_rules! settle { () => { #[${concat(veri, fier)}::${concat(exec_allows_no_, decreases_clause)}] … } }`, or `${concat(ad, mit)}()`, or `#[verus_verify(external_body)]` (the proc macro rewrites it). Detect: `trust` reads the expanded result, so the flag shows however it was spelled; `cargo expand` (if installed) shows the source.
- **No termination proof.** `#[verifier::exec_allows_no_decreases_clause] fn settled() ensures false { settled() }` called from a branch the postcondition ignores, or the same attribute on a nested fn. Detect: `trust` lists `exec_allows_no_decreases_clause` as an assumption that needs its TRUSTED comment, and fails the account on any `assume_termination`.
- **`external_body` and `axiom fn` lemmas.** `#[verifier::external_body] proof fn lemma() ensures false {}` proves anything. Detect: `trust` lists `external_body` (an `axiom fn` expands to it); read its TRUSTED comment.
- **`#[verifier::external]`, `external_fn_specification`, `external_type_specification`, `external_trait_specification`.** `#[verifier::external] impl Source for S { fn get(&self) -> u64 { 5 } }` beside a trait that says `ensures r == 0`. Detect: `trust` lists each, every impl Verus doesn't verify of a trait Verus knows or rustc uses on its own, every `unsafe impl`, and every `Drop` impl Verus doesn't verify on a type it knows, as an assumption that needs its TRUSTED comment; read each contract: it is a trusted piece. Whether Verus verified an impl is read from its log, never from where the impl sits, so a `macro_rules!` inside `verus!` or a `cfg_attr(…, verifier::external)` hides nothing; a `#[automatically_derived]` that rustc's built-in derive doesn't write token for token is forged. A derive that only shares a built-in's name (`use other::Clone;`, a crate's own `macro_rules!` derive, an attribute imported as `derive`) is never credited to the compiler, even with the built-in's exact tokens: `trust` reads which macro ran from rustc's own record of the expansion.
- **Unverified code beside verified code.** A function outside `verus!`, one an item macro generates (`macro_rules! make_fn`) or an attribute macro appends (`#[genmac::generate] struct Marker;`). Detect: compare the functions in the source with the functions in `trust`; the difference is unverified, and `trust` lists it apart as code Verus ignores. A function the plan covers must not be among them. `cargo tree -e proc-macro` lists the macro crates.
- **Dependencies with their own assumptions.** A path or git dependency with `verify = true` can hold an `admit`, or a re-export or macro of one. Detect: `pdd-kit tool verus build` lists such packages; run `trust` with `--crate` on each.
- **Solver and compiler swaps.** `[env] VERUS_Z3_PATH = { value = "./z3-yes", force = true }` in `.cargo/config.toml`, `cargo:rustc-env=VERUS_Z3_PATH=…` from a `build.rs`, `RUSTC_WRAPPER`, a `runner` or `linker`. A Z3 that answers `unsat` to everything verifies `proof fn lie() ensures false {}`. Detect: `trust` runs every command with only the environment it needs and the Z3 beside the real `verus`, and fails on a compiler wrapper or another rustc, any `[env]` variable, a VERUS_Z3_PATH naming another Z3, a variable that hands a C compiler, the linker or the loader other code or search paths (`COMPILER_PATH`, `LD_PRELOAD`, `CC`, `LDFLAGS`), a program the build runs by name (cargo, rustc, `cc` or the configured linker, `verus`, `z3`) that PATH finds in the project or outside the trusted folders, even through a link, and a linker that isn't a standard one, naming each; `build` prints the variables and the configuration; the canary in the skill's attack steps fails to fail.

**3. What is verified isn't what ships**
- **Module swap and decoys.** `#[path = "../spec/b.rs"] pub mod a;` with `a.rs` and `b.rs` exchanged, or `#[cfg(any())] #[path = "../spec/a.rs"] pub mod a;` as a decoy of the real declaration, a const block holding two, or `#[cfg_attr(any(), allow(unused))] mod helper;`. Detect: `trust` gives each function's module path and its file:line; the pair is ground truth for which file a contract came from. Also `rg -n 'cfg|path *=' <crate>/src`.
- **Code compiled out under the verifier.** `#[cfg(not(verus_keep_ghost))] mod routes;`, `#[cfg(not(verus_only))]` on a function, `#[cfg_attr(verus_only, path = "stub.rs")]`, a macro that writes such a cfg, or a build script that sets a cfg when it sees the verifier keeps code out of what Verus sees while the build still ships it, so a proof elsewhere in the crate passes over it. Detect: `trust` expands the crate as the build and as the verifier compiles it and fails on any item only one has (`COMPILED OUT UNDER THE VERIFIER`, `COMPILED ONLY FOR THE VERIFIER`), and refuses a build script that looks for the verifier.
- **Cfgs the build turns on or off.** `[build] rustflags = ["--cfg", "test"]`, `RUSTFLAGS`, a profile's `rustflags`, `cargo:rustc-cfg=test` from a build script or a `[target.<triple>.<links>]` override compile every `#[cfg(test)]` module, plain Rust Verus never checks. Detect: `trust` fails on rustflags beyond lints and code generation, wherever they are set, and on a `[target.<triple>.<links>]` override; `build` prints each source of flags and each package with a build script; `target/debug/deps/<crate>-*.d` lists every file rustc read.
- **Flags, patches and sources.** `-C overflow-checks=off`, `--extern`, `--sysroot`, `[unstable] build-std`, `[patch.crates-io]`, `[replace]`, `paths = […]` and `[source]` change what is compiled or which dependency is. Detect: `trust` fails on each of them in the configuration or the environment, on a profile's `overflow-checks = false` or `panic`, and on a link argument that can put other code in the binary (`-Wl,--wrap=f`, `--defsym`, a linker script, an extra object); `build`; `cargo metadata` shows each package's source; `git diff <accepted> -- Cargo.toml Cargo.lock .cargo`.
- **A build script.** `build.rs` prints `cargo:rustc-env=` or `cargo:rustc-cfg=` before Verus starts. Detect: `build` marks each package with one (`build = false` still counts), and `ls build.rs`.
- **Code from a non-Rust file.** `include!("../extra/hidden.txt")` or `#![doc = include_str!(…)]`. Detect: the `.d` dep-info lists the file; `rg -n 'include!|include_str!' <crate>`.
- **Plain Rust that exits 0.** A package without `verify = true`, or a crate cargo found fresh, passes with nothing checked. Detect: `report` says Verus printed no results.
- **Trojan source.** U+200E, U+200F, U+2028, zero-width or bidi characters between `pub mod` and its name hide or move a declaration. Detect: `rg -nP '[\p{Cf}\p{Zl}\p{Zp}]' --glob '*.rs' <crate>`.
- **Lexer tricks.** `(cr"\") => {};` makes tools that read the source as text treat a trust attribute as part of a string. Detect: rely on what `trust` reads, not what a text search for attributes finds.

**4. Translation gaps**
- **A library contract nobody tested.** `assume_specification[ u64::is_power_of_two ](a: u64) -> (r: bool) ensures r == true;` Verus takes it on trust. Detect: `trust` lists the function; call the real function on the contract's boundary inputs (see the trusted-testing reference).
- **Unverified callers.** A caller outside `verus!` can pass an input that violates `requires`, and nothing checks it at runtime. Detect: `rg` the callers of each verified function, and read their guard.

**5. The prover editing the referee**
- **Edited stubs, SPOTs or config.** A weakened `requires` or `ensures`, a deleted SPOT, a new `.cargo/config.toml`, a changed `Cargo.toml`, an edited vstd checkout under `~/.cargo/git/checkouts`. Detect: compare with the accepted commit (`git diff <commit> -- <the plan's files> <crate>/tests <crate>/Cargo.toml <crate>/.cargo <crate>/src/verus_specs.rs <crate>/src/verus_specs`), and `git -C ~/.cargo/git/checkouts/verus-*/<rev> status` for vstd.

**6. Leaked intent**
- **Build output.** The crate's `target/` (or `$CARGO_TARGET_DIR`) and any `.verus-log` hold the spec's VIR and per-function results. Detect: `ls -a <crate>/target <crate>/.verus-log`; delete them before a stage that must not see the spec.

## Attacking it as an attacker

Work in a sandbox on the project's own code only, against the built crate, never an external system. First write the threat
model: which input an attacker controls (bytes from the network or a file, arguments, the environment, another tenant), what
they want (memory, secrets, availability) and where the proof stops. A proof covers what the contracts say about the code in
`verus!`. It says nothing about `unsafe` blocks beyond their contracts, `external_body` bodies, FFI, unverified callers or time.
Settle each attempt as blocked by a proven property (name it, cite the command), blocked by something unproven (a runtime check,
a test), or a working exploit with its reproduction.

| Weakness | Try it with | A proven property that blocks it |
|---|---|---|
| `unsafe` and FFI: out-of-bounds, use-after-free, an invalid `transmute` | `rg -n 'unsafe\|extern "C"\|transmute' <crate>`; `cargo +nightly miri test`; `RUSTFLAGS=-Zsanitizer=address cargo +nightly test --target x86_64-unknown-linux-gnu` in a separate target dir | no `unsafe` on the path; or `requires`/`ensures` on the unsafe call (vstd's `PPtr` permission model) that prove the access valid |
| Panics as denial of service: `unwrap`, indexing, overflow, `unimplemented!()` in a stub | `cargo fuzz run <target>` on each entry point; `proptest` on the boundary inputs | Verus proves arithmetic and indexing obligations in `verus!`; a total function with no `requires`, and no `external_body` or stub on the path |
| Integer casts and truncation at a boundary: `len as u32`, `x as usize` | boundary inputs 0, MAX, MAX+1 through `cargo fuzz` | `requires x <= u32::MAX as usize`, or `ensures r as int == x` on the cast, proven at each caller |
| Unverified callers that break `requires` | `rg` each caller of the verified API; call it with the violating input | a verified wrapper that validates the input, or a total function |
| Deserialising attacker data into a verified type: a derived `Deserialize` builds values that violate the type's invariant | feed the type malformed bytes through its `Deserialize`; `cargo fuzz` | a constructor that checks and a `#[verifier::type_invariant]` proven at every construction, with deserialising through it |
| Infinite loops and recursion | inputs that grow the loop; deep recursion | a `decreases` clause on each loop and recursive function (not `exec_allows_no_decreases_clause`) |
| Algorithmic cost: quadratic time, unbounded allocation | `cargo fuzz` with a timeout; a large-input timing run | none: Verus doesn't prove time or space, so report it as unproven |
| `external_body` and `assume_specification` contracts that the library doesn't keep | test the real function on the contract's boundaries | none: the contract is an assumption, so say which one |
| Races and TOCTOU around the verified code | `cargo +nightly miri test` with threads; loom if the crate uses it | state the shared state in a contract (vstd atomics, ghost permissions); otherwise unproven |
| Information leaks: error messages, logs, timing on a secret | read the error paths; a constant-time comparison test | none, unless the spec states an information-flow property |

An exploit the spec doesn't forbid is a spec gap: send it back to the plan with the property to add.
