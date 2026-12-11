# Verus: the crate in place, its toolchain, and the host

Read this when a unit's backend is `verus`. `pdd-kit tool verus knowledge <source file>` gives the install
commands and the ready check; `pdd-kit tool verus scaffold --crate <dir>` sets the crate up. The `verus` skill
covers specs and proofs, and its [in-place reference](../../verus/references/in-place.md) the whole layout.

## The crate

The user's crate is the verified crate, and everything Verus needs lives in it. `scaffold` adds only what is missing
and writes nothing outside the crate:

- `Cargo.toml`: the `vstd` dependency line the installed `cargo verus new` writes, `[package.metadata.verus] verify = true`
  (without it cargo-verus builds plain Rust and exits 0), and the `cfg(verus_only)`, `cfg(verus_keep_ghost)` and
  `cfg(pdd_refute, values(any()))` entries in `[lints.rust] unexpected_cfgs`, so a plain build doesn't warn about the
  cfgs Verus and the proof-oriented tests use. A crate whose lints come from its workspace gets those entries in the
  workspace's `[workspace.lints.rust]` instead; `scaffold` says so.
- The spec module: `src/verus_specs.rs` beside the crate root, declared from it as `#[cfg(verus_only)] mod verus_specs;`
  after the doc comments and inner attributes the root opens with. For a package with a library and binaries, the
  library's root holds it; the binaries see its specs through their import, as every crate sees vstd's.

No trust file, no toolchain file and no SPOT folder: each assumption's reason is a `// TRUSTED:` comment above it, the
SPOTs are the crate's own tests, and CI's trust check is `node .github/pdd-kit/trust-gate.mjs verus`, the gate
`pdd-kit tool verus trust-gate` writes or adds Verus to. A file is checked only when the module chain from the crate root reaches it, and a
function only when it sits inside `verus!`. With no crate yet, `scaffold --crate <new dir> --name <package>` makes one
there from `cargo verus new`, in the place the code belongs.

## The toolchain

- Use the `cargo-verus` the installed Verus release bundle ships, and check that `cargo verus --version` names that
  release: one installed from elsewhere, such as a crate of that name on crates.io, may not be it.
- Take the `vstd` dependency line from the installed Verus (`cargo verus new` writes it, and `scaffold` copies it); never
  write it by hand or derive it from a version string. A real verification run, not `--check-toolchain`, shows the pairing
  works.
- `cargo verus verify` runs with the Rust channel the installed Verus needs, which setup installs beside the host's own
  and never pins in the crate, whatever the crate's own toolchain file says; the host's plain `cargo build` compiles
  `vstd` with the host's toolchain, the ghost code erased. Run both: a real verification run and a real host build show
  the pairing works.
- `verus --version` names the installed Verus and the Rust toolchain it needs; read anything version-sensitive in
  `https://github.com/verus-lang/verus` at that version, not on `main`.
- Keep environment overrides process-local; never edit shell profiles.

## Connecting the host

Nothing to connect in Rust: the host's router, command table or view tree registers the functions that were proven,
because they are its own. Another language calling the crate keeps its existing bindings or interop, which stay trusted.

An async host needs nothing special: follow the `verus` skill's [async reference](../../verus/references/async.md). The
same holds for the framework an entrypoint uses (a web framework, a database driver, a UI library): it stays an ordinary
dependency, and the [entrypoints reference](../../verus/references/entrypoints.md) shows a route handler and a UI
component verified as themselves.
