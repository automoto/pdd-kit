# Gobra annotations and proof patterns

Part of the [gobra](../SKILL.md) skill. Read this reference when writing Gobra contracts, loop
invariants, predicates, or ghost lemmas in Go.

## Annotation comments

Gobra reads specifications inside two comment forms that stock Go ignores:

- Single-line annotations start with `//@`:
  ```go
  //@ requires 0 <= lo && lo <= hi
  //@ ensures lo <= res && res <= hi
  func SafeMidpoint(lo, hi int) (res int) {
      return lo + (hi-lo)/2
  }
  ```
- Multi-line annotations use `/*@ ... @*/`:
  ```go
  /*@
  preserves acc(c)
  requires c.Value < 1000
  ensures c.Value == old(c.Value) + 1
  @*/
  func (c *Counter) Inc() {
      c.Value = c.Value + 1
  }
  ```

## Core clauses

| Clause | Purpose |
| --- | --- |
| `requires P` | Precondition that callers must establish (facts and permissions). |
| `ensures Q` | Postcondition that the function guarantees on return. |
| `preserves R` | Shorthand for both `requires R` and `ensures R`. |
| `invariant I` | Loop invariant checked before and after each iteration. |
| `decreases M` | Well-founded termination measure for loops and recursion. |
| `pure` | Marks a side-effect-free function usable inside specifications. |
| `ghost` | Marks specification-only variables, parameters, functions, or lemmas. |
| `trusted` | Assumes the specification without checking the body (requires `// TRUSTED: <why>`). |

## Permissions for pointers, structs, and slices

Gobra uses implicit dynamic frames (separation logic). Every mutable heap read or write requires
permission:

- Pointer or struct value: `acc(p)` for full write permission, `acc(p, 1/2)` or `acc(p, _)` for
  read-only permission.
- Slice elements: `forall i int :: 0 <= i && i < len(s) ==> acc(&s[i])`.
- Before reading pre-state values in postconditions or invariants, wrap them in `old(...)`.

## Working cleanly with `--overflow`

PDD Kit always enables `--overflow` so proofs match 64-bit Go integer bounds:

- Avoid `(lo + hi) / 2`; write `lo + (hi - lo) / 2` so no intermediate sum overflows.
- In `for i := 0; i < len(s); i++`, add an explicit upper bound on `len(s)` (for example
  `//@ requires len(s) < 1<<62` or a domain bound) so Gobra knows `i++` cannot overflow `int`.
- Check signed division for both `r != 0` and `!(l == math.MinInt64 && r == -1)`.

## SPOTs without `import "testing"`

Place `// pdd_spot` functions in `<unit>_spots_test.go` in the same package without importing
`testing`. Because the filename ends in `_test.go`, `go build` excludes it from production
binaries, while `*_test.go` can call the `spot*` functions directly under `go test` and Gobra
verifies them alongside the package's `.go` files without needing variadic `testing.T` stubs.
