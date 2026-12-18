---
description: >
  Lean tactic-proving methodology: one-step-at-a-time proving, error priority, hardest case first,
  proof cleanup, and dependent type rewriting. Use with lean4 for native Lean and with
  lemmascript-typescript for generated Lean proofs.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/leanprover/skills
    upstream-path: skills/lean-proof
    upstream-commit: 7d3da0282e7b724b07620e45cf212f2e05e19334
    pdd-kit-changes: covers native Lean and LemmaScript proofs, adds a file check without the language server, and shows a checked dependent rewrite example and what pdd-kit checks before completion
name: lean-proof
---
# Lean Proof Methodology

These habits keep a Lean proof moving. Load `lean4` for tactics, error messages and Mathlib search, and
`lemmascript-typescript` only for proofs generated from TypeScript.

For native Lean, follow the [Lake package layout](../lean4/SKILL.md#package-layout). Prove a definition
in its owning module or a related module that imports it. For example, keep the refund limit and its
theorems in `Refunds/Limit.lean`. Make sure a built target imports the proof. Don't mirror upstream
crates in a separate proof tree.

## One step at a time

Write one tactic, check the diagnostics, repeat. Several tactics written blind produce a pile of errors where only
the first one is real.

- See the goal: the `lean_goal` and `lean_diagnostic_messages` tools when the Lean LSP server is set up, otherwise
  `lake env lean <file>` from the Lake package root (file-level messages only).
- End an unfinished proof with `done`: its error shows the goals that are left.
- `by sorry` is fine for a placeholder you are not working on yet.

## Which error first

Fix errors in this order, because a higher one makes the lower ones unreliable:

1. Syntax errors
2. Type errors
3. Unsolved goals and tactic failures
4. Linter warnings

An unsolved-goal diagnostic can point to the opening `by` or `=>`, or to a tactic such as `done`.
Read the goal in the diagnostic rather than assuming its location is where the next tactic belongs.
Stop adding tactics when Lean reports an error. If an earlier unsolved goal follows from a later
tactic error, fix that tactic first.

## The hardest case first

**Across theorems.** Go straight to the target theorem. Lean treats a `sorry` as an axiom, so theorems that use a
`sorry`ed helper still check, and the helper you thought you needed may turn out to be the wrong one. Split a hard
step into lemmas, `sorry` them, and finish the main proof against them:

```lean
theorem lemma1 : A = B := by sorry
theorem lemma2 : B = C := by sorry
theorem main_theorem : A = C := by
  rw [lemma1, lemma2]
```

**Within a proof.** With several cases, `sorry` the easy ones and do the hard one first. If it fails, the work on
the easy ones was wasted.

```lean
match n with
| 0 => sorry
| 1 => sorry
| n + 2 => -- work on this first
```

## "motive is not type correct"

`rw [h]` can fail even when `h` is an equality. The type of `i : Fin a` depends on `a`, so rewriting
`a` in `i.val < a` can leave `i` with the wrong type. Replace `subst a` with `rw [h]` in the following
example to reproduce the error. The example as written proves the bound:

```lean
example (a b : Nat) (h : a = b) (i : Fin a) : i.val < a := by
  subst a
  exact i.isLt
```

If an equality names a variable, try `subst` to update its dependent terms together. Otherwise,
try proving a general statement first. Instantiate it with the value you need, then use `convert` to
check which equality or type conversions remain.

## Clean up once it works

Once a proof checks:

- Merge steps (`rw [a]; rw [b]` becomes `rw [a, b]`).
- Remove earlier steps one at a time and see whether `simp`, `omega` or `grind` closes what is left.
- Drop `have`s that only restate a hypothesis.

Never change the statement while cleaning up: it is the contract callers and the plan rely on.

## Done means

No `sorry`, no error, and the statement exactly as it was. For native Lean, build the proof targets with
`lake --wfail build` and check `#print axioms` as `lean4` describes.

For TypeScript, inspect `pdd-kit tool lemmascript report <file.ts> --axioms` and run LemmaScript's prove
command. It fails on `declaration uses sorry`. Its [trust gate](../lemmascript-typescript/SKILL.md#trust-gate)
rejects `native_decide` even if the plan trusts the compiler. Try `decide` for small closed goals instead.

If a proof seems to need a different statement or a new axiom, stop and report it: that is a change to the
spec, the person's decision.
