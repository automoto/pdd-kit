# Lean 4 tactics reference

Use this reference to choose a tactic for your proof goal. The tactic fragments assume a proof context.
Some examples also need Mathlib. If Lean reports `unknown tactic`, check your installed imports with
an isolated proof before changing the project's dependencies.

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

To translate mathematical English into Lean, see the [Lean phrasebook](lean-phrasebook.md), which is organized by proof situation.

## Decision tree

Follow this tree from the goal to a tactic:

```
What's my goal?
├─ Close with exact term → exact / assumption
├─ Apply lemma to reduce goal → apply / refine
├─ Prove equality
│   ├─ By definition → rfl
│   ├─ By rewriting → rw [lemma]
│   ├─ By calculation → calc / ring / field_simp
│   └─ By extensionality → ext / funext
├─ Split goal
│   ├─ And/Iff → constructor
│   ├─ Or → left / right
│   └─ Exists → use witness
├─ Split hypothesis → cases / rcases / obtain
├─ Simplify → simp / norm_num / ring
└─ Don't know → exact? / apply? / simp?
```

---

## Quick reference

The following table maps what you want to do to the tactic for it:

| Want to... | Use... |
|------------|--------|
| Close with exact term | `exact` |
| Apply lemma | `apply` |
| Rewrite once | `rw [lemma]` |
| Normalize expression | `simp`, `ring`, `norm_num` |
| Split cases | `by_cases`, `cases`, `rcases` |
| Prove exists | `use witness` |
| Prove and/iff | `constructor` |
| Prove function equality | `ext` / `funext` |
| Explore options | `exact?`, `apply?`, `simp?` |
| Automate domain-specific | `ring`, `linarith`, `continuity`, `measurability` |
| Cross-domain automation | `grind` (SMT-style) |

The most important tactic is the one you understand!

## Essential tactics

### Simplification tactics

#### `simp`: the workhorse simplifier

**What it does:** Recursively applies `@[simp]` lemmas to rewrite expressions to normal form.

In its basic form, use it like this:

```lean
example : x + 0 = x := by simp           -- Uses simp lemmas
example : f (g x) = h x := by simp [f_g] -- Explicitly simp with f_g
example : P → Q := by simpa using h      -- simp then exact h
```

It has these variants:

```lean
simp                    -- Use all simp lemmas
simp only [lem1, lem2]  -- Use only specified lemmas (preferred)
simp [*]                -- Include all hypotheses
simp at h               -- Simplify hypothesis h
simp at *               -- Simplify all hypotheses and goal
simpa using h           -- simp then exact h
simp?                   -- Show which lemmas it uses (exploration)
```

**When to use `simp`:**
- Obvious algebraic simplifications (`x + 0`, `x * 1`, etc.)
- Normalizing expressions to canonical form
- Cleaning up after other tactics

**When to use `simp only`:**
- You know which lemmas you need (preferred for clarity)
- Want explicit, reviewable proof
- Avoiding surprising simp behavior

**When NOT to use `simp`:**
- Simple rewrites (use `rw` instead)
- Unclear what it's doing (use `simp?` first, then convert to `simp only`)

#### Deep dive: the `simp` tactic

`simp` works in these steps:

1. It collects every `@[simp]` lemma in scope.
2. It tries to match each lemma's left-hand side against the expression.
3. It rewrites with the right-hand side.
4. It simplifies subexpressions recursively.
5. It continues until no lemma applies.

A good `@[simp]` lemma makes the expression simpler, as these examples show:

```lean
-- ✅ Good: Makes expression simpler
@[simp] lemma add_zero (x : ℕ) : x + 0 = x

@[simp] lemma map_nil : List.map f [] = []

@[simp] lemma indicator_apply (x : X) :
    Set.indicator s f x = if x ∈ s then f x else 0

-- ❌ Bad: Doesn't simplify (creates loop)
@[simp] lemma bad : f (g x) = g (f x)  -- Rewrites back and forth!

-- ❌ Bad: Makes more complex
@[simp] lemma worse : x = x + 0 - 0  -- Right side more complex
```

Decide whether to add `@[simp]` like this:

```
Is the right side simpler than the left?
├─ Yes → Good @[simp] candidate
│  └─ Does it create loops with other simp lemmas?
│     ├─ No → Add @[simp]
│     └─ Yes → Don't add @[simp], use manually
└─ No → Don't add @[simp]
```

Explore with `simp?`, then pin the result with `simp only`:

```lean
-- 1. Exploration phase: Use simp? to see what happens
example : x + 0 + y * 1 = x + y := by simp?
-- Output: Try this: simp only [add_zero, mul_one]

-- 2. Production: Convert to explicit
example : x + 0 + y * 1 = x + y := by simp only [add_zero, mul_one]
```

These `simp` calls are common:

```lean
-- Simplify specific terms
simp only [my_def]  -- Unfold my_def

-- Simplify with additional lemmas
simp only [add_zero, mul_one, my_lemma]

-- Simplify and close
simpa [my_lemma] using h

-- Simplify at hypothesis
simp only [my_lemma] at h

-- Normalize then continue
simp only [my_def]
apply other_lemma
```

**simp with calc chains:**

When using `simp` before a `calc` chain, the calc must start with the **already simplified form**, not the original expression. This is especially important with `simp [Real.norm_eq_abs]` which automatically converts `‖x‖` to `|x|`, `|a * b|` to `|a| * |b|`, and `1/(m:ℝ)` to `(m:ℝ)⁻¹`:

```lean
-- ❌ WRONG: calc starts with unsimplified form
filter_upwards with ω; simp [Real.norm_eq_abs]
calc |(1/(m:ℝ)) * ∑...|  -- simp already transformed this!
    _ = (m:ℝ)⁻¹ * |∑...| := by rw [one_div, abs_mul]  -- redundant!

-- ✅ CORRECT: calc starts with simplified form
filter_upwards with ω; simp [Real.norm_eq_abs]
calc (m:ℝ)⁻¹ * |∑...|  -- Start with what simp produced
    _ ≤ ...            -- Focus on actual reasoning
```

**For detailed calc chain patterns, performance tips, and debugging workflows, see:** `references/calc-patterns.md`

### Case analysis tactics

#### `by_cases`: split on a decidable proposition

Use `by_cases` like this:

```lean
by_cases h : p  -- Creates two goals: one with h : p, one with h : ¬p

example (n : ℕ) : ... := by
  by_cases h : n = 0
  · -- Case h : n = 0
    sorry
  · -- Case h : n ≠ 0
    sorry
```

#### `rcases`: destructure hypotheses

Use `rcases` like this:

```lean
-- Exists
rcases h with ⟨x, hx⟩        -- h : ∃ x, P x
                              -- Gives: x and hx : P x

-- And
rcases h with ⟨h1, h2⟩       -- h : P ∧ Q
                              -- Gives: h1 : P and h2 : Q

-- Or
rcases h with h1 | h2        -- h : P ∨ Q
                              -- Creates two goals

-- Nested
rcases h with ⟨x, y, ⟨hx, hy⟩⟩  -- h : ∃ x y, P x ∧ Q y
```

#### `obtain`: rcases with proof

Use `obtain` like this:

```lean
-- Like rcases but shows intent
obtain ⟨C, hC⟩ := h_bound    -- h_bound : ∃ C, ∀ x, ‖f x‖ ≤ C
-- Now have: C and hC : ∀ x, ‖f x‖ ≤ C
```

#### `cases`: inductive type split

Use `cases` like this:

```lean
cases l with                 -- l : List α
| nil => sorry              -- l = []
| cons head tail => sorry   -- l = head :: tail

cases n with                 -- n : ℕ
| zero => sorry             -- n = 0
| succ k => sorry           -- n = k + 1
```

### Rewriting tactics

#### `rw`: rewrite with equality

Use `rw` like this:

```lean
rw [lemma]       -- Left-to-right rewrite
rw [← lemma]     -- Right-to-left rewrite (note ←)
rw [lem1, lem2]  -- Multiple rewrites in sequence
rw [lemma] at h  -- Rewrite in hypothesis
```

For example, `rw [h]` rewrites `x` to `y` in this goal:

```lean
example (h : x = y) : x + 1 = y + 1 := by
  rw [h]  -- Rewrites x to y in goal
```

#### `simp_rw`: simplifying rewrites

For a plain sequence, use `rw [h₁]` for one rule or `rw [h₁, h₂, h₃]` for all three. Use Mathlib's
`simp_rw` for repeated rewriting under binders, such as `∀` or `fun`. It applies each rule in order
using a step like `simp only` for that rule. For example, rewrite both occurrences of `f` in a lambda:

```lean
import Mathlib.Tactic

example {α : Type} (f g : α → Nat) (h : ∀ x, f x = g x) :
    (fun x => f x + f x) = (fun x => g x + g x) := by
  simp_rw [h]
```

#### `rfl`: reflexivity of equality

Use `rfl` like this:

```lean
-- Proves goals of form a = a (definitionally)
example : 2 + 2 = 4 := by rfl
```

### Application tactics

#### `exact`: provide exact proof

Use `exact` like this:

```lean
exact proof_term  -- Closes goal if term has exactly the right type
```

#### `apply`: apply lemma, leave subgoals

Use `apply` like this:

```lean
apply my_lemma     -- Applies lemma, creates goals for premises
```

The two tactics differ like this:

```lean
-- exact: Type must match exactly
example : P := by
  exact h  -- h must have type P

-- apply: Unifies, creates subgoals
example : Q := by
  apply my_lemma  -- my_lemma : P → Q
  -- Creates goal: P
```

#### `refine`: apply with placeholders

Use `refine` like this:

```lean
refine { field1 := value1, field2 := ?_, field3 := value3 }
-- Creates goal for field2
```

### Construction tactics

#### `constructor`: build inductive

Use `constructor` like this:

```lean
-- For P ∧ Q
constructor
-- Creates two goals: P and Q

-- For P ↔ Q
constructor
-- Creates: P → Q and Q → P

-- For structures
constructor
-- Creates goals for each field
```

#### `use`: provide witness for exists

Use `use` like this:

```lean
use value   -- For ∃ x, P x, provide the x
            -- Creates goal: P value
```

For example, `use` gives a witness for this existential:

```lean
example : ∃ n : ℕ, n > 5 := by
  use 10
  -- Goal: 10 > 5
  norm_num
```

### Extension & congruence

#### `ext` / `funext`: function extensionality

Use `ext` / `funext` like this:

```lean
ext x       -- To prove f = g, prove f x = g x for all x
funext x    -- Same, alternative syntax
```

#### `congr`: congruence

Use `congr` like this:

```lean
congr  -- Breaks f a = f b into a = b (when f is the same)
```

### Specialized tactics

#### Domain-specific automation

For algebra, use these:

```lean
ring         -- Solve ring equations
field_simp   -- Simplify field expressions
group        -- Solve group equations
```

For arithmetic, use these:

```lean
linarith     -- Linear arithmetic over ordered types such as ℚ and ℝ
nlinarith    -- Add some nonlinear arithmetic reasoning
norm_num     -- Normalize numerical expressions
omega        -- Linear arithmetic over Nat and Int
```

For a linear equality in an unordered additive commutative group such as `Real.Angle`, try `abel`
instead of `linarith`.

Use an arithmetic tactic instead of a manual chain:

```lean
-- ✅ DO: Use omega for integer inequalities
lemma nat_ineq (n m : ℕ) (h1 : n < m) (h2 : m < n + 5) : n + 1 < n + 5 := by
  omega

-- ✅ DO: Use linarith for real/rational linear arithmetic
lemma real_ineq (x y : ℝ) (h1 : x ≤ y) (h2 : y < x + 1) : x < x + 1 := by
  linarith

-- ⚠️ AVOID: Manual inequality chains when tactics work
-- Instead of: apply add_lt_add; exact h1; exact h2
-- Just use: omega (or linarith for reals)
```

For analysis, use this:

```lean
continuity      -- Prove continuity automatically
```

For measure theory, use these:

```lean
measurability   -- Prove measurability goals, including MeasurableSet
positivity      -- Prove 0 ≤ e, 0 < e, or e ≠ 0 when applicable
```

See [Automate measurability proofs](domain-patterns.md#pattern-8-automate-measurability-proofs)
for examples.

`fun_prop` proves function properties compositionally, by decomposing functions into simpler parts. In its basic
form, use it like this:

```lean
-- Let fun_prop handle subgoals automatically
fun_prop
```

The `disch` parameter (short for "discharge") names the tactic that solves the subgoals `fun_prop` generates.
These are the common choices:

```lean
-- Measurability (for compositional measurable functions)
fun_prop (disch := measurability)

-- Continuity (for compositional continuous functions)
fun_prop (disch := continuity)

-- From context (when subgoals are hypotheses)
fun_prop (disch := assumption)

-- Algebraic properties
fun_prop (disch := simp)
```

For example, `measurability` discharges the subgoals of this measurability goal:

```lean
-- Goal: Measurable (fun ω ↦ fun j : Fin n ↦ X (k j) ω)
-- Without disch: fun_prop generates subgoals you must solve manually
-- With disch: automation solves them
have h : Measurable (fun ω ↦ fun j : Fin n ↦ X (k j) ω) := by
  fun_prop (disch := measurability)
```

Choose the `disch` tactic by the goal:

- For `Measurable`, use `disch := measurability`.
- For `Continuous`, use `disch := continuity`.
- When the subgoals are hypotheses in context, use `disch := assumption`.
- When they need simplification, use `disch := simp`.
- When you aren't sure, run `fun_prop` alone first to see the subgoals.

A `disch` can also be a tactic sequence:

```lean
-- Try measurability, then simplify any remaining goals
fun_prop (disch := (measurability <;> simp))
```

To make your own lemmas available to `fun_prop`, mark them with the `@[fun_prop]` attribute:

```lean
@[fun_prop]
lemma measurable_shiftℤ : Measurable (shiftℤ (α := α)) := by
  measurability

-- Now fun_prop can automatically use this when it encounters shiftℤ
example : Measurable (fun ω ↦ shiftℤ ω) := by
  fun_prop  -- Automatically finds and applies measurable_shiftℤ
```

Use `@[fun_prop]` for function-property lemmas such as `Measurable` or `Continuous`. Use
`@[measurability]` for other measurability lemmas such as those about `MeasurableSet`.

With `@[fun_prop]` on the component lemmas, a manual proof becomes automatic:

```lean
-- Without @[fun_prop]: manual proof needed
have h : Measurable (fun ω ↦ f (ω (-1))) := by
  exact hf_meas.comp (measurable_pi_apply (-1))

-- With @[fun_prop] on component lemmas: automated
have h : Measurable (fun ω ↦ f (ω (-1))) := by
  fun_prop (disch := measurability)
```

#### `grind`: SMT-style automation

`grind` combines congruence closure, E-matching, case splitting, and arithmetic and algebraic solvers to close
goals with mixed constraints. Reach for it in any of these cases:

- `simp` normalizes the goal but doesn't close it.
- The goal mixes equalities, inequalities, and algebraic facts.
- The proof needs finite-domain reasoning (`Fin`, `Bool`, small enums).

In its basic form, use it like this:

```lean
example (h1 : a = b) (h2 : b = c) : a = c := by grind
-- Mathlib: in a field, zero-product reasoning is built in ...
example {K : Type*} [Field K] (x y : K) (h : x * y = 0) (hx : x ≠ 0) : y = 0 := by grind
-- ... with only NoZeroDivisors (or IsDomain, or ℤ) pass the lemma; bind x y explicitly
example {R : Type*} [CommRing R] [NoZeroDivisors R] (x y : R) (h : x * y = 0) (hx : x ≠ 0) :
    y = 0 := by grind [mul_eq_zero]
example : (5 : Fin 3) = 2 := by grind

-- Typical sequence:
simp only [normalize_defs]
grind
```

These controls matter most:

```lean
grind?                       -- suggest a grind call (lemmas/options)
grind [key_lemma1, key_lemma2]      -- add lemmas
grind only [key_lemma1, key_lemma2] -- restrict lemma set
grind [-some_lemma]                  -- exclude one lemma
grind (splits := 0)                  -- disable case splitting
grind (splits := 8)                  -- bound case splitting
grind -splitIte -splitMatch +splitImp
grind -ring                           -- disable ring solver
grind -funCC +revert -reducible       -- search/reduction controls (probe first)
```

Don't use `grind` in these cases; use the tactic named instead:

- Pure rewrites: `simp`.
- Integer-only arithmetic: `omega`.
- Nonlinear arithmetic: `nlinarith`.
- Combinatorial or bit-blasting search: `bv_decide`.

Keep these points in mind:

- Local hypotheses are already in scope for `grind`. Passing one as a hint is an error, not a no-op: `grind [h]` reports ``redundant parameter `h` ``.
- If search explodes, reduce splitting (`splits := 0`) before adding more lemmas.
- For custom automation, register lemmas with `@[grind]` / `@[grind =]` / `@[grind ->]` and use the `grind_pattern` command only when matching needs manual shaping.

For full details, see [the grind tactic](grind-tactic.md).

## Tactic combinations

### Common patterns

Simplify, then apply a lemma:

```lean
by
  simp only [my_defs]
  apply main_lemma
```

Split cases, then simplify each:

```lean
by
  by_cases h : p
  · simp [h]  -- Use h in simplification
  · simp [h]
```

Run induction and close each case with automation:

```lean
by
  induction n with
  | zero => simp
  | succ k ih => simp [ih]; ring
```

Destructure hypotheses, then combine them:

```lean
by
  obtain ⟨x, hx⟩ := exists_proof
  obtain ⟨y, hy⟩ := another_exists
  exact combined_lemma hx hy
```

Work with the hypotheses as they are, rather than rearranging them:

When library gives `∠ B H C + ∠ H C B + ∠ C B H = π` but you want different order, don't fight commutativity - extract what you need directly:

```lean
have angle_sum : ∠ B H C + ∠ H C B + ∠ C B H = π := angle_add_angle_add_angle_eq_pi C ...
have : ∠ H C B = π - ∠ B H C - ∠ C B H := by linarith [angle_sum]
-- Then substitute known values in calc chain
```

Squeeze a value with `by_contra` and `le_antisymm`:

Prove `s ∈ Set.Ioo 0 1` from `s ∈ Set.Icc 0 1` and contradictions at endpoints:

```lean
by_contra hs_not_pos
push_neg at hs_not_pos  -- gives s ≤ 0
have : s = 0 := le_antisymm hs_not_pos hs_ge  -- hs_ge : 0 ≤ s
-- Derive contradiction from s = 0 (e.g., H ≠ A)
```

## Suggestion tactics

Discovery tools that propose proof steps rather than closing goals for keeps:

- `exact?` — search for a single lemma or hypothesis that closes the goal exactly.
- `apply?` — search for a theorem whose application reduces the goal to manageable subgoals.
- `rw?` — search for a rewrite when "some rewrite exists, but I do not know its name."
- `simp?` — report which lemmas `simp` used, to commit to `simp only [...]`.
- `try?` — propose a concrete candidate tactic script for the current goal.
- `hint` — run the registered hint tactics and report which ones make progress.

**Availability:** `exact?`, `apply?`, `rw?`, `simp?`, and `try?` are Lean tools — check that the project's Lean has each one (a probe on a trivial goal shows it). `hint` is mathlib-specific: it requires the relevant mathlib import and does not exist in core-Lean projects. Check imports before suggesting mathlib-only tactics.

**`hint` is never proof completion.** When no registered tactic closes the goal, a `hint` run can leave the goal admitted — treat its output strictly as a report, apply the explicit tactic it suggests, and reverify with diagnostics.

**Never leave suggestion tactics in a final proof.** Replace `exact?`/`apply?`/`rw?`/`simp?`/`try?`/`hint` with the explicit proof code they discovered, then re-run diagnostics before considering the goal solved.

## Interactive exploration commands

Not tactics but essential for development:

```lean
#check expr                    -- Show type
#check @theorem                -- Show with all implicit arguments
#print theorem                 -- Show definition/proof
#print axioms theorem          -- List axioms used
#eval expr                     -- Evaluate (computable only)

-- In tactic mode
trace_state

-- Debug instance synthesis
set_option trace.Meta.synthInstance true in
theorem my_theorem : Goal := by infer_instance
```

## Tactic selection decision tree

Follow this tree to choose among similar tactics:

```
What am I trying to do?

├─ Close goal with term I have
│  └─ exact term

├─ Apply lemma but need to prove premises
│  └─ apply lemma

├─ Prove equality
│  ├─ Definitionally equal? → rfl
│  ├─ Need rewrites? → rw [lemmas]
│  ├─ Need normalization? → simp / ring / norm_num
│  └─ Functions equal pointwise? → ext / funext

├─ Split into cases
│  ├─ On decidable prop? → by_cases
│  ├─ On inductive type? → cases / induction
│  └─ Destruct exists/and/or? → rcases / obtain

├─ Prove exists
│  └─ use witness

├─ Prove and
│  └─ constructor (or ⟨proof1, proof2⟩)

└─ Unsure / Complex
   └─ simp? / exact? / apply?  (exploration tactics)
```

## Advanced patterns

### Calc mode (transitive reasoning)

A `calc` block chains transitive steps:

```lean
calc
  a = b := by proof1
  _ = c := by proof2
  _ = d := by proof3
-- Chains equalities/inequalities
```

### Conv mode (rewrite specific subterms)

`conv` rewrites a specific subterm:

```lean
conv => {
  lhs           -- Focus on left-hand side
  arg 2         -- Focus on 2nd argument
  rw [lemma]    -- Rewrite there
}
```

### Tactic sequences

Combine tactics in sequences:

```lean
-- Sequential (each line is one tactic)
by
  line1
  line2
  line3

-- Run simp on every goal produced by constructor.
by constructor <;> simp

-- Focused with bullets
by
  constructor
  · -- First goal
    sorry
  · -- Second goal
    sorry
```
