---
description: >
  Native Lean project layout, ports, Lake builds and LemmaScript proofs: fix lake build errors (type mismatch, unsolved goals,
  failed to synthesize, unknown identifier, termination, sorry or axiom warnings), pick tactics (simp,
  omega, decide, grind), find Mathlib lemmas, and refute a false theorem with a checked counterexample.
  Use it for any Lean or lakefile task, even a one-line proof; the step-by-step proving method and
  motive errors are lean-proof's.
license: MIT
metadata:
    upstream-repo: https://github.com/cameronfreer/lean4-skills
    upstream-path: plugins/lean4/skills/lean4
    upstream-commit: 3f913c66251b8712bb58e6ce83a453fa96e3f94f
    pdd-kit-changes: covers Lake layouts for native projects, standalone specs and ports as well as LemmaScript proofs; uses plain Lake and the configured Lean language server instead of plugin commands; checks support against the installed Lean and fixes reference examples and prerequisites
name: lean4
---

# Lean 4

Use `lean-proof` for the step-by-step proof loop and `lean-mwe` to isolate an error. For TypeScript
translated to Lean, follow `lemmascript-typescript` for its generated modules and Velvet proofs.

## Native Lean projects

Lean is both the implementation language and the proof tool. Use it for a new project or a migration
from scratch when neither the user nor the target project specifies a language. Don't infer the
destination from the upstream language. For a plan-only request, describe the target without setup
or source edits.

### Package layout

Start with the destination's Lake package. For a new library, follow the structure of
[Mathlib](https://github.com/leanprover-community/mathlib4) and
[Batteries](https://github.com/leanprover-community/batteries), not the source project's build system.
For example, a library named `Refunds` can start at the repository root:

```text
lean-toolchain
lakefile.toml
Refunds.lean
Refunds/
  Limit.lean
  Rounding/
    Basic.lean
```

- Use one Lake configuration, `lakefile.toml` or `lakefile.lean`. Let Lake manage `lake-manifest.json`.
- Keep the root module `Refunds.lean` beside `Refunds/`. Import the public modules there, for example
  `import Refunds.Limit`. Match the project's import style. Inside the library, import dependencies
  directly, not the root module that imports you.
- Organize by subject. The module `Refunds.Rounding.Basic` lives at `Refunds/Rounding/Basic.lean`.
  Keep definitions, theorems and proofs together. Split a topic only when its size or dependencies warrant it.
- Treat a [standalone spec](../pdd-plan/SKILL.md#standalone-specifications) as an ordinary module.
  For example, define `canRefund` in `Refunds/Limit.lean` and check the exact balance and one unit over.
  Import `Refunds.Limit` from a built target. Later contracts should use the same definition.
- Add a sibling `RefundsTest/` only for separate tests, with a Lake test target. For an executable,
  use `Main.lean` as the entrypoint. Don't create unused directories, add Mathlib just for its layout,
  or write source under Lake's generated `.lake/`.
- When migrating from Rust, map behavior, not folders. For example, `crates/refunds/src/limit.rs`
  can become `Refunds/Limit.lean`. Don't invent `crates/`, `src/` or a package wrapper per upstream crate.
  Preserve a real destination workspace and its configured source roots. A Rust example elsewhere
  doesn't set the layout for Lean. Keep LemmaScript-generated files beside their TypeScript sources.

### Build and check

1. **Set up.** Reuse an existing project's `lean-toolchain` and Lake configuration. For a fresh target,
   run `pdd-kit tool lean install`. If it fails, stop and report the error. Put the exact toolchain name
   it prints after `Native Lean toolchain:` in the new package's `lean-toolchain`. Don't change the
   global default. Make sure the Elan home's `bin` is on PATH. In the new directory, run
   `lake init Refunds lib` for a library, replacing `Refunds` with the package name. Use `std` for a
   library with an executable or `exe` for an executable alone. Run `lake build`. A starter build checks setup, not application behavior.
2. **Plan.** Put executable definitions and theorems about them in the actual modules, for example
   `Refunds/Limit.lean`. State the result as a predicate on inputs and output. Check examples and
   counterexamples against that predicate without relying on unfinished declarations. Use `sorry` only
   for explicit planning holes. List every hole. Check the file with `lake env lean Refunds/Limit.lean`.
3. **Prove after approval.** Fill the bodies and prove the original statements. Check `#print axioms`
   on each public theorem. Reject unfinished proofs and report any extra assumptions. For a port,
   compare the old and new entrypoints on the same cases. These comparisons are tests, not equivalence proofs.
4. **Ship.** Import every proof module from a built target or name it explicitly, for example
   `lake --wfail build Refunds.Limit`. Use a clean build in CI. A plain `lake build` can succeed with
   warnings or omit a module nobody imports. Test the executable or library clients actually use.

Use Lean and Lake directly, not a PDD Kit backend ID. The installer doesn't register a mutation
runner or issue a proof receipt. Check deliberate changes to the contract and implementation in a
scratch copy. Record commands, results and missing checks in the operation's research. Don't substitute
LemmaScript receipts or claim a gate passed when it didn't run.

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
2. **The file**: `lake env lean path/to/File.lean` from the Lake package root. It checks against the imports already
   built, so after editing an imported module rebuild that module first (`lake build Module.Name`).
3. **The project**: `lake build`. A fresh checkout or worktree builds everything once; a Mathlib project fetches
   its cache with `lake exe cache get` (it needs the network).

Keep scratch files in `/tmp` (or use `lean_run_code`), never in the repository.

## Done means

- `lake build` passes, with no `sorry` in the agreed scope. `declaration uses sorry` is only a warning to Lake;
  use `lake --wfail build` on the relevant targets to fail on warnings.
- For native Lean, check `#print axioms Name` for dependencies beyond `propext`, `Classical.choice` and
  `Quot.sound`. `sorryAx` means an unfinished proof. Get explicit agreement for any extra trust, including
  `native_decide` or `@[implemented_by]`.
- For TypeScript, inspect `pdd-kit tool lemmascript report <file.ts> --axioms`. Beyond Lean's three standard
  axioms, [LemmaScript's trust gate](../lemmascript-typescript/SKILL.md#trust-gate) allows only the `<f>_spec`
  axioms `lsc` generates for externs. It rejects `native_decide`, `sorryAx`, `@[extern]` and `@[implemented_by]`
  regardless of plan approval.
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
