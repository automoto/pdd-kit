# The `grind` tactic

Use this reference when `simp` can't close a goal, or when a goal mixes equalities, inequalities, and algebraic
facts. It says when `grind` fits and when another tactic fits better, how to bound and steer its search, and how
to register lemmas for it.

> Lean's APIs, options, and messages change between releases: check anything here against the installed Lean with a small probe or its source (`pdd-kit tool lemmascript source`).

## Contents

- [When to use grind](#when-to-use-grind)
- [What `grind` does](#what-grind-does)
- [Features that vary by version](#features-that-vary-by-version)
- [Usage patterns](#usage-patterns)
- [Controls and performance](#controls-and-performance)
- [The `@[grind]` attribute and the `grind_pattern` command](#the-grind-attribute-and-the-grind_pattern-command)
- [Common gotchas](#common-gotchas)
- [Interactive mode](#interactive-mode)
- [Known limitations](#known-limitations)
- [Suggestions and locals](#suggestions-and-locals)
- [When to write a simproc](#when-to-write-a-simproc)
- [Patterns to avoid](#patterns-to-avoid)
- [Related references](#related-references)

## When to use grind

Use `grind` in any of these cases:

- `simp` normalizes the goal but doesn't close it.
- The goal mixes equalities, inequalities, and algebraic facts.
- The proof needs finite-domain reasoning (`Fin`, `Bool`, small enums).

When one domain dominates, use its specialized tactic instead:

- Integer linear arithmetic: `omega`, or `lia`, which is `grind` restricted to its linear-integer solver.
- Real or rational linear arithmetic: `linarith` (Mathlib).
- Nonlinear arithmetic: `nlinarith` (Mathlib).
- Pure rewriting: `simp` or `simp only`.
- Combinatorial bit-level search: `bv_decide` (`import Std.Tactic.BVDecide`).

### Choose a tactic

Follow this tree from the goal to the tactic:

```text
Can simp close it?
├─ Yes -> use simp
└─ No
   ├─ Integer-linear only? -> omega / lia
   ├─ Real/rational-linear only? -> linarith
   ├─ Nonlinear arithmetic? -> nlinarith
   ├─ Combinatorial bit-level goal? -> bv_decide
   └─ Mixed constraints/cross-domain? -> grind
```

### Triage a goal

By default, triage a goal in this order:

```lean
-- 1) Inspect simplification candidates.
simp?

-- 2) Ask grind for a suggested call.
grind?

-- 3) Start with bounded splitting to avoid search blowups.
grind (splits := 0)

-- 4) If still stuck, switch to a domain solver (omega/linarith/nlinarith/bv_decide).
```

## What `grind` does

`grind` is SMT-style automation for Lean goals. It coordinates these engines:

- congruence closure;
- E-matching;
- case splitting;
- arithmetic and algebraic sub-solvers.

The tactic works by contradiction over a shared fact store. Where `simp` normalizes by local rewriting, `grind`
closes goals with mixed constraints, as these examples show:

```lean
example (h1 : a = b) (h2 : b = c) : a = c := by
  grind

example : (5 : Fin 3) = 2 := by
  grind

-- Mathlib: in a field, zero-product reasoning is built in.
example {K : Type*} [Field K] (x y : K) (h : x * y = 0) (hx : x ≠ 0) : y = 0 := by
  grind
```

## Features that vary by version

`grind`'s options, attributes, and interactive commands keep changing. Before relying on one, check that the installed
Lean accepts it with a one-line probe (`example : True := by grind -splitMatch`), or read `Init/Grind/` in its
source. Probe in particular the ones this page names that a given Lean may not have: `grind?`, `-splitMatch`/`-splitIte`,
`+splitImp`, `grind_pattern` constraints and guards, `-funCC`/`+revert`/`-reducible`, `@[grind hom]`/`@[grind hom_pred]`
(which other versions spell `homo`/`homo_pred`), and `bv_decide` inside `grind => …`.

## Usage patterns

### Baseline sequence

Simplify the hypotheses first, then call `grind`:

```lean
example (n m : Nat) (h : n < m ∨ n = m) (hne : n ≠ m) : n < m := by
  simp at *
  grind
```

Give binders their types: with auto-bound `n m` the statement's instances are stuck before `grind` runs.

### With hints

A hint is a theorem to instantiate or a definition to unfold, as in this example:

```lean
def dbl (x : Nat) : Nat := x + x

example (a : Nat) : dbl a = 2 * a := by
  grind [dbl]
```

`grind` already uses every local hypothesis. Passing one as a hint is an **error**, not a no-op: `grind [h1]` reports ``redundant parameter `h1`, `grind` uses local hypotheses automatically``.

### After manual case structure

After you split cases by hand, `grind` can close each branch:

```lean
example (p q : Prop) [Decidable p] (h1 : p → q) (h2 : ¬p → q) : q := by
  by_cases hp : p
  · grind
  · grind
```

### Restrict or exclude lemmas

`grind only` restricts the lemma pool, and `-name` excludes one lemma from it:

```lean
-- Restrict to explicit lemmas only.
grind only [lemma1, lemma2]

-- Exclude a noisy lemma from the default pool.
grind [-lemma3]
```

`-lemma3` applies only to a lemma registered with `@[grind]`; for any other name it's an error.

## Controls and performance

These are the key settings, with defaults from `Init/Grind/Config.lean`; check them there for the installed Lean:

```lean
-- Case-splitting budget (default 9).
grind (splits := 0)
grind (splits := 8)

-- E-matching rounds per split phase (default 5).
grind (ematch := 3)

-- Theorem-instantiation generation limit (default 8).
grind (gen := 5)

-- Max E-matching instances per branch (default 1000).
grind (instances := 300)

-- Split sources.
grind -splitIte -splitMatch +splitImp

-- Solver toggles.
grind -lia -linarith -ring -ac

-- Faster but incomplete integer arithmetic (rational relaxation).
grind +qlia

grind -funCC +revert -reducible
```

For a first diagnosis of a slowdown, try this bounded call:

```lean
grind (splits := 4) (ematch := 3) (instances := 300) (gen := 5) -splitIte -splitMatch
```

To speed `grind` up, follow these tips:

- Start with `simp` or `simp only` to reduce the term size.
- Keep splitting bounded before you add large hint sets.
- Turn off subsystems you don't need (`-ring`, `-linarith`, and so on).
- Prefer a specialized tactic when one theory dominates.
- Diagnose search behavior with traces:

```lean
set_option trace.grind.ematch.instance true in
set_option trace.grind.split true in
grind
```

## The `@[grind]` attribute and the `grind_pattern` command

### Register a lemma with `@[grind]`

The following lemmas register an equation and a forward rule for `grind`:

```lean
def dbl (x : Nat) : Nat := x + x

@[grind =] theorem dbl_def (x : Nat) : dbl x = x + x := rfl

def Pos (n : Nat) : Prop := 0 < n

@[grind →] theorem Pos.ne_zero {n : Nat} (h : Pos n) : n ≠ 0 := by
  unfold Pos at h; omega

example (a : Nat) : dbl a = 2 * a := by grind
example (n : Nat) (h : Pos n) : n ≠ 0 := by grind
```

Registration fails loudly when no usable pattern exists: `@[grind]` on `x = x`, `@[grind =]` on `x + 0 = x` (the left side normalizes away), and `@[grind →]` on `p ∧ q → p` are all rejected.

A bare `@[grind]` can also succeed with a pattern that never fires. On `0 < x → 0 < trip x` it selects `1 ≤ trip x`, the normalized conclusion, and `grind` then fails on goals the lemma would close. Lean reports the alternatives as `Try these` info. Use `@[grind?]` to print the selected pattern, and pick a modifier deliberately.

The attribute has these variants (`Init/Grind/Attr.lean`):

- `@[grind]` / `@[grind .]`: default — conclusion, then hypotheses left to right
- `@[grind =]`, `@[grind =_]`, `@[grind _=_]`: left side, right side, or both sides of an equation
- `@[grind ←=]`: instantiate an equation when the matching disequality is assumed
- `@[grind →]`, `@[grind ←]`: patterns from the hypotheses (forward) or from the conclusion (backward)
- `@[grind ⇒]`, `@[grind ⇐]`: hypotheses then conclusion, or conclusion then hypotheses right to left
- `@[grind cases]`, `@[grind cases eager]`: split guidance for inductive predicates
- `@[grind intro]`: use constructors of an inductive predicate as matching rules
- `@[grind ext]`, `@[grind inj]`, `@[grind funCC]`, `@[grind norm]`, `@[grind unfold]`
- `@[grind symbol <prio>]`: priority of a constant during pattern selection
- `@[grind hom]`, `@[grind hom_pred]`: homomorphism rules and predicates (probe first)
- `gen` suffix (accepted after `=`, `=_`, `_=_`, `←`, `.`); `usr`, in tactic hints (`grind [usr thm]`), selects the pattern declared with `grind_pattern`
- `@[grind!]`: minimal indexable subexpression pattern selection; `@[grind?]` / `@[grind!?]` also print the selected patterns

Use `@[grind]` sparingly on lemmas with stable, reusable patterns. Keep exploratory annotations local first (`@[local grind ...]`); promote to global only after repeated wins across files.

### Set the E-matching pattern with `grind_pattern`

When automatic pattern extraction is poor, give explicit patterns, as the command's own docstring example does:

```lean
opaque f : Nat → Nat
axiom fMono : x ≤ y → f x ≤ f y

grind_pattern fMono => f x, f y where
  guard x ≤ y
  x =/= y

example : f b = f c → a ≤ f a → f (f a) ≤ f (f (f a)) := by
  grind
```

Constraints to probe for (search the installed Lean's source for `grind_pattern`, under `Init/Grind/`, `Lean/Elab/Tactic/Grind/`, and `Lean/Meta/Tactic/Grind/`, to see the ones it has): `guard`, `check`, `size`, `depth`, `gen`, `max_insts`, value/ground predicates (`is_ground`, `is_value`, `is_strict_value`, `not_value`, `not_strict_value`), and definitional equality/inequality guards (`x =?= t`, `x =/= t`).

Use this command only when ordinary `@[grind]` registration is insufficient and profiling shows matching misses.

## Common gotchas

### Boolean precedence

`b && false = false` parses as `b && (false = false)`; the `Prop` is coerced back with `decide`, so the statement is `(b && decide (false = false)) = true`. A proof of `(b && false) = false` doesn't fit it. Write explicit parentheses instead:

```lean
-- Prefer explicit parentheses.
example (b : Bool) : (b && false) = false := by
  grind
```

### Redundant local-hypothesis hints

`grind` already sees local hypotheses; `grind [h]` with a local `h` is an error (see [With hints](#with-hints)).

### Typeclass assumptions matter

`grind`'s ring reasoning doesn't derive the zero-product property from `NoZeroDivisors` or `IsDomain`, nor on `ℤ`. In a field it does (see [What `grind` does](#what-grind-does)). Elsewhere, pass the lemma:

```lean
-- Mathlib
example {R : Type*} [CommRing R] [NoZeroDivisors R] (x y : R) (h : x * y = 0) (hx : x ≠ 0) :
    y = 0 := by
  grind [mul_eq_zero]
```

Bind `x y : R` explicitly. With auto-bound implicits they are elaborated as natural numbers, not elements of `R`.

## Interactive mode

Use `grind => ...` as the default development mode: it's the most observable and steerable path. The following
proof shows the state, then instantiates the registered lemma:

```lean
def h1 (n : Nat) : Nat := n + 1

@[grind =] theorem h1_def (n : Nat) : h1 n = n + 1 := rfl

example : h1 0 = 1 := by
  grind =>
    show_state
    instantiate
```

If `grind` closes the goal on entry, the first command fails with "No goals to be solved". For example, `a = c` from `a = b` and `b = c` is closed by congruence closure before `show_state` runs.

Interactive mode has these common commands:

- `show_state`, `show_eqcs`, `show_cases`, `show_asserted`, `show_true`, `show_false`, `show_local_thms`, `show_goals`
- `cases?`, `cases #anchor`, `cases_next`
- `instantiate`, `instantiate [thm]`, `instantiate only [thm]` (`use [thm]` is shorthand for the last)
- `have` (inject missing intermediate facts)
- `done` / `finish` / `finish?`
- `try t` (shorthand for `first (t) (skip)`), `first (t₁) (t₂)`

### Bit-blasting inside `grind`

Where the installed Lean has it (probe it first), `bv_decide` is also a `grind` interactive command. It bit-blasts the goal using the equalities `grind` has already derived. On its own, `bv_decide` treats `f x` and `f y` as unrelated; `grind`'s congruence closure first makes them equal, as in this example:

```lean
import Std.Tactic.BVDecide

opaque f : BitVec 8 → BitVec 8

example (x y : BitVec 8) (h : x = y) : f x ^^^ f y = 0 := by
  grind =>
    bv_decide
```

Standalone `bv_decide` fails on this goal. Without `import Std.Tactic.BVDecide`, the command reports "to use `bv_decide`, please include `import Std.Tactic.BVDecide`". On a Lean without the interactive command it is a parse error.

### Debug in a loop

Inspect the state step by step, guarding each optional step with `try`. This example reuses `h1` and `h1_def` from
the interactive mode example above:

```lean
def h1 (n : Nat) : Nat := n + 1

@[grind =] theorem h1_def (n : Nat) : h1 n = n + 1 := rfl

example : h1 0 = 1 := by
  grind =>
    show_state
    try show_asserted
    try show_cases
    try cases_next
    instantiate
    try finish
```

`instantiate` may close the goal entirely. Guard trailing steps with `try` (or `first ... (skip)`), which stay silent once no goal remains. Once stable, replace ad-hoc `have` steps with annotations or `grind_pattern` so the proof can collapse toward `grind`/`grind only [...]`.

### Local hypotheses in `instantiate`

A local hypothesis such as `hk : ∀ n, k n = n + 1` is a local theorem. Plain `instantiate` uses it:

```lean
example (k : Nat → Nat) (hk : ∀ n, k n = n + 1) : k 0 = 1 := by
  grind =>
    instantiate
```

`instantiate [hk]` / `instantiate only [hk]` may **not** resolve a local by name (check on the installed Lean); then they report ``Unknown constant `hk` ``. To target one local theorem, run `show_local_thms` and pass the anchor it prints (`instantiate [#0c1c]`).

An anchor is a stable hash of an expression; for a local theorem, of its type. It does not change between runs, but editing that expression changes it: renaming `k` to `k2` in `hk` turns `#0c1c` into `#cbee`. Anchors are supported in checked proofs. `grind?` itself can suggest both an anchor-restricted call and an anchor-free one:

```lean
example (k : Nat → Nat) (hk : ∀ n, k n = n + 1) (_hz : ∀ n, k n ≠ 0) : k 0 = 1 := by
  grind?  -- Try these: grind only [#0c1c]; grind only; grind => instantiate only [#0c1c]
```

Prefer the anchor-free suggestion when it is equally clear and reliable.

## Known limitations

`grind` might not be the best tool in these cases:

1. Nonlinear arithmetic is often better handled by `nlinarith`. On this goal `grind` fails and `nlinarith` succeeds (Mathlib):

```lean
example (x : Int) (h1 : 0 ≤ x) (h2 : x < 10) : x * x < 100 := by
  nlinarith [h1, h2]
```

2. Bit-level bitvector goals are often better handled by `bv_decide` or `simp`, as in this example:

```lean
import Std.Tactic.BVDecide

example : ∀ x : BitVec 64, (x &&& 0) = 0 := by
  intro x
  bv_decide
```

`native_decide` needs a closed goal: after `intro x` it fails with "Expected type must not contain free variables".

3. Large case-splitting spaces can blow up; cap `splits` first.

4. Structural proofs, such as injectivity with induction or extensionality, usually need explicit proof structure.

## Suggestions and locals

Where the installed Lean has them (probe first), `+suggestions` selects premises for `grind`, and `+locals` harvests definitions from the current file. Local hypotheses are always available; `+locals` is not needed for them.

`+suggestions` needs a library-suggestions engine. Without one it fails (with a message such as "No library suggestions engine registered"). Add `import Lean.LibrarySuggestions.Default` to use Lean's built-in engine, or configure one with `set_library_suggestions`.

Move from exploration to a stable proof in these stages:

1. Prototype with `grind +suggestions +locals`.
2. Minimize: run `grind? +suggestions +locals`, and adopt the `grind only [...]` it suggests once it's stable. The
   suggestion names the premises it used, so it no longer needs the flags. Keep the flags on `grind?`: bare
   `grind?` drops those premise pools, and it might not find a proof for a goal that needs those premises.
3. Stabilize: turn repeatedly selected lemmas into `@[local grind ...]` or `@[local simp]` annotations.
4. Promote them to global annotations only after repeated success across files.

In large API files, prefer aggressive local annotations first so repetitive theorem arguments disappear. This keeps exploration fast while converging to deterministic proofs.

## When to write a simproc

Create a simproc only when all of these hold:

- The same rewrite pattern recurs across several goals or files.
- `simp` lemmas are noisy, fragile, or expensive.
- The reduction is deterministic and terminating.

For how to write one (`dsimproc` or `simproc`, pre or post placement, result semantics, verified templates, and
performance), see [Write a simproc](simp-reference.md#write-a-simproc).

## Patterns to avoid

Avoid these patterns:

- Running `grind` first on unsimplified goals with large contexts.
- Adding broad global simp lemmas to help one stubborn goal.
- Introducing simprocs for one-off rewrites.
- Keeping fallback tactic chains in final proof scripts.
- Depending on `+suggestions` long term when stable annotations would make proofs deterministic.

## Related references

- [Tactics reference](tactics-reference.md): a compact tactic catalog with a short `grind` entry.
- [Simp, simp lemmas, and simprocs](simp-reference.md): simp hygiene and deterministic rewrite patterns.
- [The grind tactic in the Lean reference manual](https://lean-lang.org/doc/reference/latest/The--grind--tactic/).
- [Lean releases](https://lean-lang.org/doc/reference/latest/releases/): version-specific behavior.
