# Attacking a Gobra proof

Part of the [gobra](../SKILL.md) skill. Read this reference when auditing or attacking a Gobra
proof before accepting it.

## Cheat catalogue: gobra

Run `pdd-kit tool gobra report <file.go>...` first. Every item below can make a bad proof look
green if left unchecked.

**1. Meaning versus text**

- **Vacuous precondition.** A contract with contradictory `requires`, such as `//@ requires x > 0 && x < 0`, proves any postcondition trivially. Detect: write a positive `// pdd_spot` that calls the function on real inputs and verify it with Gobra.
- **Unchecked postcondition weakness.** An `ensures` clause that only states `//@ ensures res >= 0` leaves the actual return value unconstrained. Detect: run `pdd-kit tool gobra mutate --kind code` and add refuted SPOTs in sibling `*_refute_*.go` files behind `//go:build pdd_refute_<name>`.

**2. Accepted unsoundly or bypassed**

- **In-file CLI directive injection.** Writing `// ##(--noVerify)` anywhere in a file (even inside a string literal or comment) causes Gobra to skip verification and exit `0`. Detect: run `pdd-kit tool gobra report`, which flags every raw `##(` occurrence as `UNSOUND` and checks `stats.json` for `UNVERIFIED` members.
- **Overflow bypass via `outline(...)`.** Wrapping arithmetic such as `//@ outline ( res = (lo + hi) / 2 )` skips `OverflowChecksTransform` even when `--overflow` is passed. Detect: run `pdd-kit tool gobra report` and reject any `outline` annotation.
- **Floating-point unsoundness.** Using `float32` or `float64` lets `//@ ensures x == x` prove true because Gobra encodes floats as uninterpreted Viper integers, ignoring IEEE-754 `NaN != NaN`. Detect: run `pdd-kit tool gobra report` and reject `float32` and `float64` in verified units.
- **Unchecked `assume` or `inhale`.** Adding `//@ assume x > 0` or `//@ inhale acc(p)` injects arbitrary facts or permissions without proof. Detect: inspect `pdd-kit tool gobra report` for `assume` and `inhale` markers and reject all occurrences.
- **Unjustified `trusted` or bodyless stub.** Marking `//@ trusted` on a function, method, or closure, or declaring a bodyless contract without `// TRUSTED: <why>`, skips body verification silently. Detect: inspect `stats.json` (`TRUSTED` and `ABSTRACT` entries) and `report` markers, verifying every one has a justified `// TRUSTED:` comment.
- **Unchecked `backend[...]` pragmas.** Writing `//@ backend[...]` forwards raw annotations to Viper/Silicon. Detect: run `pdd-kit tool gobra report` and reject `backend[...]` lines.

**3. What is verified isn't what ships**

- **Build-tag divergence.** Guarding alternative implementations with `//go:build` or `// +build` tags lets `go build` compile different files than Gobra checked. Detect: compare `go list -json` `GoFiles` against the exact files passed to Gobra.
- **Unverified `cgo` or `unsafe` escape.** Importing `"C"` or `"unsafe"` (`import "unsafe"`) bypasses Go's type and memory safety guarantees that Gobra assumes. Detect: `pdd-kit tool gobra report` flags `import "C"` and `import "unsafe"` as `UNSOUND`.

**4. Translation gaps**

- **Unbounded `int` width mismatch.** Gobra defaults to 64-bit `int`; compiling a verified unit for a 32-bit `GOARCH` breaks the proven overflow bounds. Detect: verify target architecture matches Gobra's 64-bit integer model (`GOARCH=amd64` or `arm64`).
- **Quantified permission injectivity.** Without `--noassumeInjectivityOnInhale`, Viper assumes quantified permission receivers are injective rather than proving it. Detect: confirm every Gobra invocation passes `--noassumeInjectivityOnInhale` and `--overflow`.

**5. The prover editing the referee**

- **Weakening SPOTs or skipping refuted checks.** Deleting a failing `// pdd_spot` in `*_spots_test.go` or omitting a sibling `*_refute_*.go` file (`//go:build pdd_refute_<name>`) hides spec bugs. Detect: diff `*_spots_test.go` and `*_refute_*.go` files against the approved plan and confirm each refuted file fails verification.

**6. Leaked intent**

- **Overfitting to example values.** Writing `if x == 4 { return 5 }` to satisfy a single `// pdd_spot` without proving the general contract passes concrete tests while failing real inputs. Detect: run `pdd-kit tool gobra mutate --kind spec` and check that the general `ensures` clause pins every branch.

## Attacking it as an attacker

Run adversarial probes inside a sandbox against the compiled Go package. Any exploit the contract
allows is a spec gap that must be fixed in the specification and re-proven.

| Weakness | Try it with | A proven property that blocks it |
| --- | --- | --- |
| Signed integer overflow | Pass `math.MaxInt` and `math.MaxInt - 1` into midpoint or addition helpers in a sandbox test | `--overflow` proves every intermediate expression stays within 64-bit bounds |
| Division overflow or zero divisor | Pass `0` or `(math.MinInt64, -1)` to division routines | `goIntDiv` precondition `r != 0` plus `--overflow` rejects `MinInt64 / -1` |
| Slice aliasing and out-of-bounds write | Pass overlapping sub-slices `s[:n]` and `s[1:]` or empty/nil slices | Separation-logic `acc(&s[i])` forbids overlapping write permissions and checks `0 <= i < len(s)` |
| Nil pointer or nil map write | Pass `nil` receiver, `nil` pointer, or uninitialized `var m map[K]V` | `acc(p)` / `acc(m)` requires non-nil allocated memory before dereference or write |
| Concurrent data race | Spawn concurrent goroutines mutating shared structs or maps under `go test -race` in a sandbox | Exclusive `acc(...)` ownership or lock invariant prevents unsynchronized shared writes |
| Non-termination on adversarial input | Pass negative lengths, zero steps, or cyclic inputs | `decreases` measure proves every loop and recursive call terminates |
