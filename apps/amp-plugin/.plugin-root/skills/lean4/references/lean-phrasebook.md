# Lean 4 phrasebook: mathematical English to Lean

Use this phrasebook when you know how a proof step reads in mathematical English and need its Lean 4 form. Each
entry gives a phrase and the Lean it translates to, grouped by proof situation, so you can think in ordinary
mathematical language while you write the proof.

The phrasebook adapts [Terence Tao's Lean phrasebook](https://docs.google.com/spreadsheets/d/1Gsn5al4hlpNc_xKoXdU6XGmMyLiX4q-LFesFVsMlANo/edit?pli=1&gid=0#gid=0),
reorganized by proof pattern with more context and explanations. Check each entry against the installed Lean and
Mathlib before you rely on it: syntax and lemma names change between versions. Use `exact?` or `apply?` to find
the lemmas the installed Mathlib has. In the samples, ALL_CAPS words such as `PROOF` and
`PROOF_OF_H` stand for the proof or tactics you write there.

---

## Quick reference by situation

Find the tactic for what you want to do:

- **Introduce assumptions:** `intro`, `rintro`, `by_cases`.
- **Use a hypothesis:** `exact`, `apply`, `rw`, `simp [h]`.
- **Split the goal:** `constructor`, `refine ⟨?_, ?_⟩`, or `left` and `right`.
- **Split a hypothesis:** `rcases`, `obtain`, `cases`.
- **Add an intermediate fact:** `have`, `obtain`.
- **Change perspective:** `suffices`, `convert`, `change`.
- **Prove by contradiction:** `by_contra`, `contrapose!`.
- **Chain equalities:** `calc`, `rw [h₁, h₂]`.
- **Simplify:** `simp`, `ring`, `field_simp`, `norm_num`.
- **Explore options:** `exact?`, `apply?`, `simp?`.
- **Manage goals:** `swap`, `pick_goal n`, `rotate_left`, `all_goals`.

For every tactic in detail, see the [tactics reference](tactics-reference.md).

---

## Contents

- [Forward reasoning](#forward-reasoning)
- [Backward reasoning](#backward-reasoning)
- [Case analysis](#case-analysis)
- [Rewrite and simplify](#rewrite-and-simplify)
- [Equational reasoning](#equational-reasoning)
- [Quantifiers](#quantifiers)
- [Connectives](#connectives)
- [Contradiction and contrapositive](#contradiction-and-contrapositive)
- [Inequalities and ordering](#inequalities-and-ordering)
- [Set theory](#set-theory)
- [Extensionality](#extensionality)
- [Algebraic reasoning](#algebraic-reasoning)
- [Goal management](#goal-management)
- [Advanced patterns](#advanced-patterns)
- [Proof architecture patterns](#proof-architecture-patterns)

---

## Forward reasoning

Building up facts from what you know.

### State intermediate claims

**"Observe that A holds because of reason r"** translates to:

```lean
have h : A := by r
```
- Can omit `h` - result becomes `this` by default
- If `r` is one-liner: `have h : A := r`

**"We claim that A holds. [proof]"** translates to:

```lean
have h : A := by
  PROOF_OF_A
```

**"Observe that X equals Y by definition"** translates to:

```lean
have : X = Y := rfl
```
- Alternative: `have : X = Y := by rfl`

**"From hypothesis h, applying f gives us B"** translates to:

```lean
have hB : B := f h
```

### Use hypotheses

**"The claim follows from hypothesis h"** translates to:

```lean
assumption
-- or: exact h
```

**"This follows by definition"** translates to:

```lean
rfl
```

**"This follows from reason r"** translates to:

```lean
exact r
-- Explore: exact?
```

### Replace hypotheses

**"By f, we replace hypothesis A with B"** translates to:

```lean
replace h := f h
```

**"We replace hypothesis A with B using this argument"** translates to:

```lean
replace h : B := by PROOF
```

### Discard hypotheses

**"Hypothesis h is no longer needed"** translates to:

```lean
clear h
```

**"We only need hypotheses A and B going forward"** translates to:

```lean
clear * - hA hB
```

---

## Backward reasoning

Working from the goal backwards.

### Reduce the goal

**"By A, it suffices to show..."** translates to:

```lean
apply A
```

**"It suffices to show B [proof of B], then we get our goal [proof using B]"** translates to:

```lean
suffices h : B by
  PROOF_USING_H
PROOF_OF_B
```
- Alternative: `have h : A; swap` to prove A later

**"Suppose P holds [arguments]. In summary, P implies Q."** translates to:

```lean
have hPQ (hP : P) : Q := by
  ARGUMENTS
  exact hQ
```
- Use `?Q` if you want Lean to infer the conclusion type

**"Later we'll prove A. Assuming it for now..."** translates to:

```lean
suffices h : A from
  PROOF_ASSUMING_H
PROOF_OF_A
```

**"We conjecture that A holds"** translates to:

```lean
theorem A_conj : A := by sorry
-- Inside proofs: have h : A := by sorry
```

### Convert goals

**"We reduce to showing B [proof it suffices], now show B [proof of B]"** translates to:

```lean
suffices B by
  PROOF_OF_GOAL_GIVEN_B
PROOF_OF_B
```
- If B is very close to goal, try `convert` tactic
- If B is definitionally equal, use `change`

**"We need to show A'"** translates to:

```lean
show A'
```
- Finds matching goal among multiple goals
- Moves it to front of goal queue

**"By definition, the goal rewrites as A'"** translates to:

```lean
change A'
```
- Also works for hypotheses: `change A' at h`

---

## Case analysis

Breaking proofs into separate cases.

### Disjunction (`Or`)

**"Hypothesis h says A or B. We split into cases."** translates to:

```lean
rcases h with hA | hB
PROOF_USING_HA
PROOF_USING_HB
```

**"It suffices to prove A [to get A ∨ B]"** translates to:

```lean
left    -- or: Or.inl
```

**"It suffices to prove B [to get A ∨ B]"** translates to:

```lean
right   -- or: Or.inr
```

### Boolean dichotomy

**"We split into cases depending on whether A holds."** translates to:

```lean
by_cases h : A
PROOF_ASSUMING_A
PROOF_ASSUMING_NOT_A
```
- Alternative using law of excluded middle:

```lean
rcases em A with hA | hnA
```

### Inductive types

**"We split cases on natural number n: base case n=0, step case n=m+1."** translates to:

```lean
rcases n with _ | m
PROOF_FOR_ZERO
PROOF_FOR_SUCC_M
```
- Works for any inductive type

**"We perform induction on n."** translates to:

```lean
induction n with
| zero => PROOF_OF_BASE_CASE
| succ n ih => PROOF_OF_STEP_USING_IH
```

### Pattern matching

**"We divide into cases n=0, n=1, and n≥2."** translates to:

```lean
match n with
| 0 => PROOF_FOR_0
| 1 => PROOF_FOR_1
| n+2 => PROOF_FOR_N_PLUS_2
```

---

## Rewrite and simplify

Transforming expressions using equalities.

### Basic rewriting

**"We rewrite the goal using hypothesis h"** translates to:

```lean
rw [h]
```
- Reverse direction: `rw [← h]`
- Multiple rewrites: `rw [h₁, h₂, h₃]`
- Close proof if rewrite produces assumption: `rwa [h]`

**"We rewrite using A (which holds by r)"** translates to:

```lean
rw [show A by r]
-- Alternative: rw [(by r : A)]
```

**"We replace X by Y, using proof r that they're equal"** translates to:

```lean
rw [show X = Y by r]
```

**"Applying f to both sides of h : X = Y"** translates to:

```lean
apply_fun f at h    -- produces h : f X = f Y
```
- Alternative: `replace h := congr_arg f h`
- Alternative: `replace h := by congrm (f $h)`
- For adding 1 to both sides: `congrm (1 + $h)`

**"We need associativity before rewriting"** translates to:

```lean
rw [mul_assoc, h]
```

**"Rewrite at position n only"** translates to:

```lean
nth_rewrite n [h]
```

### Simplification

**"We simplify using hypothesis h"** translates to:

```lean
simp [h]
```
- Multiple simplifications: `simp [h₁, h₂, ...]`
- More targeted: `simp only [hypotheses]`
- Explore options: `simp?`
- Simplify to assumption: `simpa`

**"We simplify hypothesis A"** translates to:

```lean
simp at h
```
- Works with `[hypotheses]`, `simp only`, etc.
- Can use wildcard: `simp at *`

**"By definition, this rewrites as"** translates to:

```lean
dsimp
```
- More restrictive than `simp` - only definitional equalities

**"Unfold a named definition"** translates to:

```lean
unfold myDef
```
To unfold a definition in a hypothesis, use `unfold myDef at h`. Use `delta myDef` to expand the definition.

### Field operations

**"In a field, we simplify by clearing denominators"** translates to:

```lean
field_simp [hypotheses]
```
- Often followed by `ring`
- Automatically finds non-zero denominators or creates goals
- Works on hypotheses: `field_simp [hypotheses] at h`

---

## Equational reasoning

Chains of equalities and inequalities.

### Calculation chains

**"We compute: x = y (by r₁), = z (by r₂), = w (by r₃)"** translates to:

```lean
calc x = y := by r₁
   _ = z := by r₂
   _ = w := by r₃
```
- Also handles chained inequalities: `≤`, `<`, etc.
- `gcongr` is useful for inequality steps

**"We rewrite using the algebraic identity (proven inline)"** translates to:

```lean
rw [show ∀ x : ℝ, ∀ y : ℝ, (x+y)*(x-y) = x*x - y*y by intros; ring]
```

---

## Quantifiers

Universal and existential quantification.

### Universal introduction

**"Assume A implies B. Thus suppose A holds."** translates to:

```lean
intro hA
```
- Can omit name - becomes `this`
- For complex patterns: `rintro` with pattern matching

**"Let x be an element of X."** translates to:

```lean
intro x hx    -- for goal: ∀ x ∈ X, P x
```

### Universal elimination

**"Since a ∈ X and ∀ x ∈ X, P(x) holds, we have P(a)"** translates to:

```lean
have hPa := h a ha
```
- Can use `h a ha` directly anywhere instead of naming it
- Can also use `specialize h a ha` (but this replaces h)

### Existential introduction

**"We take x to equal a [to prove ∃ x, P x]"** translates to:

```lean
use a
```

### Existential elimination

**"By hypothesis, there exists x satisfying A(x)"** translates to:

```lean
rcases h with ⟨x, hAx⟩
-- Alternative: obtain ⟨x, hAx⟩ := h
```

**"From nonempty set A, we arbitrarily select element x"** translates to:

```lean
obtain ⟨x⟩ := h    -- where h : Nonempty A
```

**"Using choice, we select a canonical element from A"** translates to:

```lean
let x := h.some          -- where h : Nonempty A
-- Alternative: x := Classical.choice h
```

---

## Connectives

Conjunction, disjunction, and equivalence.

### Conjunction (`And`)

**"To prove A ∧ B, we prove each in turn."** translates to:

```lean
constructor
PROOF_OF_A
PROOF_OF_B
```
- For more than two: `refine ⟨?_, ?_, ?_, ?_⟩`

**"By hypothesis h : A ∧ B, we have both A and B"** translates to:

```lean
rcases h with ⟨hA, hB⟩
-- Alternative: obtain ⟨hA, hB⟩ := h
```
- Can also use projections: `h.1` and `h.2`
- Multiple conjuncts: `obtain ⟨hA, hB, hC, hD⟩ := h`

**"An intro followed by rcases can be merged"** translates to:

```lean
rintro ⟨hA, hB⟩    -- instead of: intro h; rcases h with ⟨hA, hB⟩
```

### Equivalence (`Iff`)

**"To prove A ↔ B, we prove both directions."** translates to:

```lean
constructor
PROOF_OF_A_IMP_B
PROOF_OF_B_IMP_A
```

---

## Contradiction and contrapositive

Proof by contradiction and contrapositive.

### Contradiction

**"We seek a contradiction"** translates to:

```lean
exfalso
```

**"But this is absurd [given h : A and nh : ¬A]"** translates to:

```lean
exact absurd h nh
```
- Can derive A or ¬A directly using `show A by r` to save steps

**"Given A and ¬A, this gives the required contradiction"** translates to:

```lean
contradiction
```

**"Suppose for contradiction that A fails [to prove A]"** translates to:

```lean
by_contra nh
```

**"Suppose for contradiction that A holds [to prove ¬A]"** translates to:

```lean
intro hA
```

**"Suppose Y < X [to prove X ≤ Y by contradiction]"** translates to:

```lean
by_contra h
simp at h
```

### Contrapositive

**"Taking contrapositives, it suffices to show ¬A implies ¬B"** translates to:

```lean
contrapose! h    -- where h : B, goal is A
-- Result: h : ¬A, goal is ¬B
```

---

## Inequalities and ordering

Working with partial orders and inequalities.

### Basic transitions

**"Given h : X ≤ Z, to prove X ≤ Y it suffices to show Z ≤ Y"** translates to:

```lean
apply h.trans
-- Alternative: apply le_trans h
```

**"Given h : X ≤ Z, to prove X < Y it suffices to show Z < Y"** translates to:

```lean
apply h.trans_lt
```

**"Given h : Z ≤ Y, to prove X ≤ Y it suffices to show X ≤ Z"** translates to:

```lean
apply le_trans _ h
```

**"Given h : X ≤ X' and h' : Y' ≤ Y, to prove X ≤ Y suffices to show X' ≤ Y'"** translates to:

```lean
apply le_trans _ (le_trans h _)
```

### Rewrites with inequalities

**"Given h : X = Z, to prove X ≤ Y suffices to show Z ≤ Y"** translates to:

```lean
rw [h]
```

**"Given h : Z = Y, to prove X ≤ Y suffices to show X ≤ Z"** translates to:

```lean
rw [← h]
```

### Antisymmetry

**"To prove x = y, show x ≤ y and y ≤ x"** translates to:

```lean
apply le_antisymm
```

### Order isomorphisms

**"To prove X ≤ Y, suffices to show f(X) ≤ f(Y) where f is order iso"** translates to:

```lean
apply_fun f
```

### Algebraic manipulations

**"To prove X ≤ Y, suffices to show X + Z ≤ Y + Z"** translates to:

```lean
rw [← add_le_add_iff_right Z]
```
Use the `_iff_` lemma to rewrite the goal. The corresponding monotonicity lemma is an implication.

**"To prove X ≤ Y, suffices to show X·Z ≤ Y·Z (with Z > 0)"** translates to:

```lean
rw [← mul_le_mul_iff_left₀ hZ]
```

### Congruence for inequalities

**"To prove x + y ≤ x' + y', show x ≤ x' and y ≤ y'"** translates to:

```lean
gcongr
```
- Works well with `calc` blocks
- For sums/products with indices: `gcongr with i hi`

**"Given h : X' ≤ Y', to prove X ≤ Y show X = X' and Y = Y'"** translates to:

```lean
convert h using 1
```
- Works for many relations beyond `≤`
- Can adjust conversion depth: `using 2`, etc.

### Positivity

**"This expression is clearly positive from hypotheses"** translates to:

```lean
positivity
```
- Works for goals: `x > 0` or `x ≥ 0`

---

## Set theory

Working with sets, subsets, and set operations.

### Subset proofs

**"To prove X ⊆ Y: let x ∈ X, show x ∈ Y"** translates to:

```lean
intro x hx
```

**"To prove X = Y: show X ⊆ Y and Y ⊆ X"** translates to:

```lean
apply Set.Subset.antisymm
```

### Set operations

**"x ∈ X ∪ Y means x ∈ X or x ∈ Y"** translates to:

```lean
-- Intro: left (or right)
-- Elim: rcases h with hX | hY
rintro hX | hY
```

**"x ∈ X ∩ Y means x ∈ X and x ∈ Y"** translates to:

```lean
rintro ⟨hX, hY⟩
```

## Extensionality

Proving equality by extensionality.

### Function extensionality

**"To prove f = g, show f(x) = g(x) for all x"** translates to:

```lean
ext x
```

### Set extensionality

**"To prove S = T, show x ∈ S ↔ x ∈ T for all x"** translates to:

```lean
ext x
```

### Congruence

**"Given f(x) = f(y), to prove goal it suffices to show x = y"** translates to:

```lean
congr
```
- Sometimes `congr!` works better
- Control depth: `congr 1`, `congr 2`, etc.
- More precise: `congrm`

**"To prove Finset.sum X f = Finset.sum X g, show f(x) = g(x) for all x ∈ X"** translates to:

```lean
apply Finset.sum_congr rfl
```
- If summing over different sets Y: replace `rfl` with proof X = Y

---

## Algebraic reasoning

Automatic tactics for algebra.

### Ring theory

**"This follows from ring axioms"** translates to:

```lean
ring
```

**"This follows from the laws of linear inequalities"** translates to:

```lean
linarith
```

### Logical tautologies

**"This follows by logical tautology"** translates to:

```lean
tauto
```

### Numerical verification

**"Which can be verified numerically"** translates to:

```lean
norm_num
```

### Type casting

**"Expression is the same whether x is viewed as ℕ or ℝ"** translates to:

```lean
norm_cast
```

### Rearrange terms

**"Move all a terms left, all b terms right"** translates to:

```lean
move_add [← a, b]
```
- For products: `move_mul [← a, b]`

---

## Goal management

Managing multiple goals and proof structure.

### Goal manipulation

**"We prove the latter goal first"** translates to:

```lean
swap
```
- Also: `pick_goal n` (bring goal n to the front), `rotate_left n` / `rotate_right n`. `swap n` and bare `rotate` are not Lean 4 tactics.

**"We establish all these goals by the same argument"** translates to:

```lean
all_goals { TACTICS }
```
- Use `try { TACTICS }` for goals where some might fail
- Drop braces for single tactic: `all_goals tactic`

### Negation manipulation

**"Pushing negation through quantifiers"** translates to:

```lean
push_neg
```

### Symmetry

**"To prove X = Y, we rewrite as Y = X"** translates to:

```lean
symm
```

---

## Advanced patterns

More sophisticated proof techniques.

### Without loss of generality

**"Without loss of generality, assume P"** translates to:

```lean
wlog h : P
PROOF_ASSUMING_NOT_P
PROOF_ASSUMING_P
```
- Can generalize variables: `wlog h : P generalizing ...`

### Abbreviations and definitions

**"Let X denote the quantity Y"** translates to:

```lean
let X := Y
```

**"We abbreviate expression Y as X"** translates to:

```lean
set X := Y
```
- Actively replaces all Y with X
- Track equality: `set X := Y with h` gives `h : X = Y`
- Make X independent variable: `generalize : Y = X` or `generalize h : Y = X`

### Automation tactics

**"One is tempted to try..."** translates to:

```lean
apply?
```

**"To conclude, one could try"** translates to:

```lean
exact?
```

### Filter reasoning

**"For ∀ᶠ x in f, Q x given ∀ᶠ x in f, P x: show Q x when P x holds"** translates to:

```lean
filter_upwards [h]
```
- Can combine multiple filter hypotheses: `filter_upwards [h, h']`

### Conditional expressions

**"For goal involving (if A then x else y), split cases"** translates to:

```lean
split
PROOF_IF_A_TRUE
PROOF_IF_A_FALSE
```

---

## Proof architecture patterns

Organizing complex proofs.

### Delayed proofs

**"We claim A [use it], later we prove A"** translates to:

```lean
have h : A
swap
PROOF_USING_H
PROOF_OF_H
```

### Proof summaries

**"We perform the following argument [details]. In summary, P holds."** translates to:

```lean
have hP : ?P := by
  -- (arguments reaching conclusion)
  exact PROOF_TERM
```

**"Let n be a natural number [arguments]. In summary, P(n) holds for all n."** translates to:

```lean
have hP (n : ℕ) : ?P := by
  -- (arguments using n)
  exact PROOF_TERM
```

---

## See also

- [Tactics reference](tactics-reference.md): comprehensive tactic documentation.
- [Domain-specific patterns](domain-patterns.md): domain-specific proof patterns.
- [Mathlib guide](mathlib-guide.md): finding and using mathlib lemmas.

---

**Attribution:** This phrasebook is inspired by and based on patterns from [Terence Tao's Lean Phrasebook](https://docs.google.com/spreadsheets/d/1Gsn5al4hlpNc_xKoXdU6XGmMyLiX4q-LFesFVsMlANo/edit?pli=1&gid=0#gid=0), reorganized thematically with additional explanations and context.
