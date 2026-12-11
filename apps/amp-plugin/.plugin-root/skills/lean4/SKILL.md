---
description: >
  Lean 4 proofs and builds for LemmaScript: fix lake build errors (type mismatch, unsolved goals,
  failed to synthesize, unknown identifier, termination, sorry or axiom warnings), pick tactics (simp,
  omega, decide, grind), find Mathlib lemmas, and refute a false theorem with a checked counterexample.
  Use it for any Lean or lakefile task, even a one-line proof; the step-by-step proving method and
  motive errors are lean-proof's.
license: MIT
metadata:
    upstream-repo: https://github.com/cameronfreer/lean4-skills
    upstream-path: plugins/lean4/skills/lean4
    upstream-commit: 3f913c66251b8712bb58e6ce83a453fa96e3f94f
    pdd-kit-changes: scoped to LemmaScript proofs; uses plain Lake and the configured Lean language server instead of plugin commands; checks support against the installed Lean and fixes reference examples and prerequisites
name: lean4
---

# Lean 4

How to write, debug and check the Lean 4 of a LemmaScript proof: errors, tactics, Mathlib search, instances and
syntax. Load `lemmascript-typescript` for what its Velvet proof needs, `lean-proof` for the habit of proving one
step at a time, and `lean-mwe` to turn an error into an upstream report.

## Ground rules

- **Statements are the contract.** Never change a theorem's statement, a signature, or a definition a statement
  uses, and never add an `axiom`, to make a proof go through. If the proof seems to need it, stop and report what
  and why: changing the statement is the person's decision (in pdd-kit, a change to the plan).
- **Search before you prove.** The fact you need often exists already: try `exact?` and `apply?`, the LSP search
  tools below, or grep the library source. See [mathlib-guide](references/mathlib-guide.md).
- **One change, then check.** Lean's checker is the test suite; see `lean-proof` for the loop.
- **Respect scope.** Fill the `sorry` you were asked to, not every one in the file.
- **Check what Lean, Lake, or Mathlib supports against your project's installed tools.** Run a probe, use `#check`
  on a name, or read the source. `pdd-kit tool lemmascript source` checks out the Lean toolchain LemmaScript pins,
  with Velvet and Mathlib. pdd-kit uses the Lake package's own `lean-toolchain` and `lake-manifest.json`.

## Checking a change

Cheapest first:

1. **The Lean language server**, when your agent has the `lean-lsp` Model Context Protocol (MCP)
   server's tools. Read goals with `lean_goal`, inspect errors with `lean_diagnostic_messages`, and try
   candidate tactics with `lean_multi_attempt`. See [Check a Lean proof with the language
   server](references/lean-lsp-server.md) for setup, calls, and search.
2. **The file**: `lake env lean path/to/File.lean` from the project root. It checks against the imports already
   built, so after editing an imported module rebuild that module first (`lake build Module.Name`).
3. **The project**: `lake build`. A fresh checkout or worktree builds everything once; a Mathlib project fetches
   its cache with `lake exe cache get` (it needs the network).

Keep scratch files in `/tmp` (or use `lean_run_code`), never in the repository.

## Done means

- `lake build` passes, with no `sorry` in the agreed scope. `declaration uses sorry` is only a warning to Lake;
  pdd-kit's prove command turns it into a failure.
- `#print axioms Name`, or `pdd-kit tool lemmascript report <file.ts> --axioms` for a file's modules, shows only `propext`,
  `Classical.choice` and `Quot.sound`. `sorryAx` means a `sorry` is still reached; any other axiom, `native_decide`
  or `implemented_by` is something trusted that someone must have agreed to.
- Every statement is exactly as it was.

## When the statement is false

Don't change it and don't leave it looking proven. Find a counterexample (`#eval` on small values is quick), then
make Lean check it beside the original, which keeps its `sorry`:

```lean
/-- `clamp_le_hi` fails when `lo > hi`: `clamp 0 5 3 = 5`. -/
theorem clamp_le_hi_false : ¬ ∀ x lo hi : Int, clamp x lo hi ≤ hi := by
  intro h
  have := h 0 5 3
  revert this
  decide
```

Report the counterexample and the statement you would propose instead (here, with `lo ≤ hi` as a hypothesis), and
leave the choice to the person. Call it refuted only when Lean has checked the negation.

## Tactics

Try `rfl`, `simp`, `omega` for linear `Nat` and `Int` arithmetic, or `decide` for small decidable goals first.
For other goals, try `exact?`, `apply?`, or `grind`. With Mathlib imports, try `aesop`, `ring`, `linarith`,
`nlinarith`, or `positivity` when they match the goal. `exact?` and `apply?` search the library and are slow; `grind` and `aesop`
can time out. `simp only [f]` unfolds `f` and reduces its `match` on a constructor, where `unfold f` may leave the
`match` in place. Details: [tactics-reference](references/tactics-reference.md),
[tactic-patterns](references/tactic-patterns.md), [simp-reference](references/simp-reference.md),
[grind-tactic](references/grind-tactic.md), [calc-patterns](references/calc-patterns.md).

## Common errors

[compilation-errors](references/compilation-errors.md) covers each error with its fix. The usual ones:

| Error | Usually | Fix |
|---|---|---|
| `unsolved goals` after `simp` | arithmetic `simp` can't finish | add `omega`, or the missing lemma to `simp [...]` |
| `type mismatch` | a coercion or an implicit argument | read the elaborated types (hover, `set_option pp.all true in`), coerce with `(x : Int)` or `↑x` |
| `failed to synthesize` an instance | the instance doesn't exist | `deriving DecidableEq, Repr`, or a local `have : C := …`; see below |
| `unknown identifier` or constant | a renamed lemma, a missing import or `open` | the deprecation warning names the replacement; `#check`, `exact?` |
| `failed to prove termination` | recursion Lean can't see decreasing | `termination_by` with a measure, and `decreasing_by` for the proof |
| `motive is not type correct` | rewriting a term another type depends on | generalize first: `lean-proof` |
| `maximum recursion depth`, `deterministic timeout` | `decide` or `whnf` on a large term, or an instance search that loops | a smaller statement, `simp`/`rfl` instead of `decide`; [performance-optimization](references/performance-optimization.md), [profiling-workflows](references/profiling-workflows.md) |
| an error on line N | the real mistake is often a few lines earlier | read upward from the reported line |

## Instances

- `have` and `let` already register a class-valued local for instance search. `haveI` and `letI` only inline the
  value, which never matters in a proof of a `Prop`; keep `letI` for definitions whose instance must stay visible.
  Check whether synthesis already succeeds before adding one.
- Provide outer structures before inner ones.
- `omit [Inst] in` drops an unused section instance from the next declaration. It goes before the docstring:

```lean
variable {α : Type*} [MeasurableSpace α]

omit [MeasurableSpace α] in
/-- doc -/
theorem foo : True := trivial
```

Conflicting or ambiguous instances: [instance-pollution](references/instance-pollution.md).

## Style

Follow the project's style. For Mathlib-style code: lines up to 100 characters, `fun x ↦` for ordinary lambdas,
`=>` in `match` and `do`; see [mathlib-style](references/mathlib-style.md). Existing docstrings are API: change
one only when asked, and write them for declarations you add.

## References

Read the reference that matches the problem. Many code blocks are fragments: they rely on the surrounding proof,
imports, or example declarations. A negative example shows an expected failure, not code to copy into a proof.
Run a small probe with your project's Lean and imports before relying on a tactic, lemma, or option.

- **Errors:** [compilation-errors](references/compilation-errors.md), [instance-pollution](references/instance-pollution.md), [axiom-elimination](references/axiom-elimination.md)
- **Search:** [mathlib-guide](references/mathlib-guide.md), [lean-phrasebook](references/lean-phrasebook.md) (mathematical English to Lean), [lean-lsp-server](references/lean-lsp-server.md), [lean-lsp-tools-api](references/lean-lsp-tools-api.md)
- **Tactics:** [tactics-reference](references/tactics-reference.md), [tactic-patterns](references/tactic-patterns.md), [simp-reference](references/simp-reference.md), [grind-tactic](references/grind-tactic.md), [calc-patterns](references/calc-patterns.md)
- **Writing proofs:** [proof-templates](references/proof-templates.md), [sorry-filling](references/sorry-filling.md), [domain-patterns](references/domain-patterns.md)
- **Improving proofs:** [proof-golfing](references/proof-golfing.md), [proof-golfing-patterns](references/proof-golfing-patterns.md), [proof-simplification](references/proof-simplification.md), [proof-refactoring](references/proof-refactoring.md)
- **Speed:** [performance-optimization](references/performance-optimization.md), [profiling-workflows](references/profiling-workflows.md)
- **Syntax and metaprogramming:** [lean4-custom-syntax](references/lean4-custom-syntax.md), [metaprogramming-patterns](references/metaprogramming-patterns.md), [scaffold-dsl](references/scaffold-dsl.md), [json-patterns](references/json-patterns.md), [linter-authoring](references/linter-authoring.md)
- **Compiler and FFI:** [compiler-internals](references/compiler-internals.md), [ffi-interop](references/ffi-interop.md)
- **Style and docs:** [mathlib-style](references/mathlib-style.md), [verso-docs](references/verso-docs.md)
