# `pdd-kit tool lean install`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/backends/tool-cli/lean-install.md) · [Invariants](../../../../../plans/packages/core/backends/tool-cli/lean-install.md#invariants)

[Command dispatch](../../../../../packages/core/src/backends/tool-cli.ts) · [Native installer](../../../../../packages/core/src/backends/lean-kit/native.ts) · [Toolchain pins](../../../../../packages/core/src/backends/lean-kit/pins.ts)

## Evidence

The native installer uses the [Lean release](https://github.com/leanprover/lean4/releases/tag/v4.37.0) and [Elan release](https://github.com/leanprover/elan/releases/tag/v4.5.0) selected for this change. LemmaScript's [toolchain file](https://github.com/midspiral/lemmascript/blob/b360450d23a5b82be14dd40a7e6d861cc537b5b0/lean-toolchain) selects a different release. A shared pin would change the compiler used to check generated TypeScript proofs.

## Proof strategy

The [installer tests](../../../../../packages/core/test/lean-kit-elan.test.ts) exercise offline reuse, missing binaries, a wrong commit and a failing Lake. Compare each release archive with its pinned digest. In a temporary home, install into an empty Elan directory. Repeat offline, use the printed toolchain in a new Lake package and build a theorem with warnings treated as errors. A second build with an unfinished proof must fail.

**Trust boundary:** These are tests, not a proof of the installer. The local Elan home, the programs installed there and the release checksums are trusted. Checking a cached compiler's reported commit is not an integrity check of every installed file.
