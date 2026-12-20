---
name: gobra
description: >
  Specify, prove, and audit Go code in place with PDD Kit's Gobra backend:
  //@ and /*@ ... @*/ contracts on real Go functions and methods, gobra_specs.gobra,
  // TRUSTED: comments, // pdd_spot tests in *_spots_test.go, --overflow and
  --noassumeInjectivityOnInhale runs, stats.json checks, and audits for bypassed
  verification or soundness gaps.
license: MIT
---

# Go verified in place with Gobra

Gobra verifies Go programs in place using separation logic over Viper (Silicon and Z3). Contracts,
invariants, ghost code, and termination measures sit inside standard Go comments (`//@` and
`/*@ ... @*/`), so `go build` and `go test` compile the exact same files with zero runtime cost.

Read [annotations.md](references/annotations.md) for the Gobra contract syntax and common proof
patterns. Read [attacking.md](references/attacking.md) before auditing or attacking a Gobra proof.

A proof claim requires a real run of the pinned Gobra with `--overflow`,
`--noassumeInjectivityOnInhale`, and `--checkConsistency` on the files that ship. Exit code `0`
alone is not proof: an in-file `##(--noVerify)` directive skips verification and still exits `0`,
and `//@ trusted` or bodyless functions are assumed rather than verified. Always read `stats.json`
and run `pdd-kit tool gobra report`. Never weaken a contract or SPOT to make a proof pass.

## Where things go

Everything lives inside the Go module (`<module>` holding `go.mod`), with no separate folder:

- **Contracts** live on the real Go functions and methods as `//@` or `/*@ ... @*/` comments.
- **Shared specs and external stubs** live in `<module>/gobra_specs.gobra` (ignored by `go build`).
- **SPOTs** (`// pdd_spot` functions) live in `*_spots_test.go` in the same package, without
  `import "testing"`, so Gobra verifies them alongside production `.go` files and `*_test.go` calls
  them during `go test`.
- **Refuted SPOTs** live in sibling `*_refute_*.go` files guarded by `//go:build pdd_refute_<name>`
  so `go test` skips them while Gobra and `gobra trust` check each file alone and require it to fail verification.
- **Assumptions** carry a `// TRUSTED: <why>` comment directly above every `//@ trusted` item,
  bodyless declaration, or ghost `axiom`.

## Model

Start from the module's Go types, ownership boundaries, and integer ranges:

- Model ownership with separation-logic permissions (`acc(p)`, `acc(&s[i])`, predicates) so data
  races and aliasing bugs are ruled out at verification time.
- Keep `float32`, `float64`, `cgo` (`import "C"`), and `unsafe` outside verified units; Gobra does
  not model IEEE-754 floating point faithfully, so floating-point or FFI code stays a trusted
  boundary with tests (or a TLA+ model for protocols and state machines).
- Bound slice and counter lengths explicitly when looping with `i++` under `--overflow` (for
  example `//@ requires len(s) <= ...`), because Gobra checks every increment against 64-bit `int`
  bounds.

## Specify

Write contracts directly above each function or method before proving the body:

- Use `//@ requires`, `//@ ensures`, `//@ preserves`, and `//@ decreases` for preconditions,
  postconditions, preserved permissions, and termination.
- Put pure helper definitions and external package contracts in `<module>/gobra_specs.gobra`, each
  bodyless contract carrying `// TRUSTED: <why>`.
- Write positive SPOTs (`// pdd_spot`) in `*_spots_test.go` exercising boundary inputs and calling
  them from `*_test.go` under `go test`.
- Write at least one refuted SPOT in a sibling `*_refute_*.go` file guarded by `//go:build pdd_refute_<name>`
  per unit claiming a property that must not follow from the spec, confirming Gobra rejects it.

## Prove

Run the check and prove commands from `pdd-kit tool gobra knowledge <file.go>`:

- **Check:** runs the pinned Gobra with `--backend SILICON --overflow --noassumeInjectivityOnInhale`
  on the unit's files.
- **Prove:** adds `--checkConsistency` and `--gobraDirectory <dir>` to produce `stats.json`.
- **Report:** run `pdd-kit tool gobra report <file.go>...` to inspect Gobra diagnostics,
  `stats.json` member states (`VERIFIED`, `FAILED`, `TRUSTED`, `ABSTRACT`, `UNVERIFIED`),
  soundness checks, and assumption markers.
- Confirm stock erasure with `go build ./...` and `go test ./...`.

### Search structurally with `ast_grep`

Use `ast_grep` on Go files to find unverified constructs, integer hazards, and trust boundaries:

- Find floating-point types that must stay outside verified units: `var $NAME float64` and `func $NAME($$$PARAMS) float64`
- Find `cgo` or `unsafe` imports: `import "C"` and `import "unsafe"`
- Find integer conversions that can narrow or wrap: `int32($EXPR)` and `uint64($EXPR)`
- Find `for` loops needing invariants and termination measures: `for $INIT; $COND; $POST { $$$BODY }`
- Find `go` statements launching goroutines: `go $CALL($$$ARGS)`

## Attack

Before accepting a proof, follow [attacking.md](references/attacking.md):

1. Run `pdd-kit tool gobra report <file.go>...` and inspect every `UNSOUND`, `PROBLEM`, `TRUSTED`,
   `ABSTRACT`, and `UNVERIFIED` line.
2. Check that no file contains `##(`, `outline`, `assume`, `inhale`, `backend[...]`, `float32`,
   `float64`, `import "C"`, or `import "unsafe"`.
3. Verify that `go list -json` and `go build ./...` compile the exact same `.go` files that Gobra
   checked, with no build-tag drift.
4. Run `pdd-kit tool gobra mutate --kind spec` on the unit's contracts with its SPOTs, and
   `--kind code` on the implementation with `prove`, then confirm with `spec-quality`.
