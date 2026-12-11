# Domain-specific patterns for Lean 4

Use this reference when you prove something in a specific mathematical domain (measure theory, analysis and
topology, geometry, algebra, or number theory) and need a proven pattern for a common task. It covers 12 measure
theory patterns, 3 for analysis and topology, 8 for geometry, 3 for algebra, 3 for number theory and
combinatorics, and tactics that work across domains. For sub-σ-algebras and other instance conflicts, see
[instance pollution](instance-pollution.md).

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

## Quick reference by domain

### Measure theory & probability (12 patterns)

The following table lists the patterns in this domain:

| Pattern | Task | Key tactic or approach |
|---------|------|---------------------|
| 1. Proving Integrability | Show function integrable | `bounded + measurable + finite measure` |
| 2. Conditional Expectation | Prove μ[f\|m] = g | Uniqueness theorem (3 conditions) |
| 3. Sub-σ-Algebras | Type class management | See instance-pollution.md |
| 4. Almost Everywhere | Convert universal to ae | `ae_of_all`, `filter_upwards` |
| 5. Filtrations | Martingales, adapted processes | Monotone σ-algebras |
| 6. Product Measures | Independence via products | Ionescu-Tulcea |
| 7. Section Variables | Exclude from lemmas | `omit [...] in` |
| 8. Measurability | Automate boilerplate | `measurability`, `@[measurability]` |
| 9. Implicit Parameters | Follow mathlib conventions | Inferrable → implicit |
| 10. Structure Matching | const_mul with sums | Match goal parenthesization |
| 11. Type Matching | Integrable.of_bound | Use canonical forms `(m:ℝ)⁻¹` |
| 12. Pointwise Inequalities | intro vs filter_upwards | `intro ω` for simple cases |

The common tactics are `measurability`, `positivity`, `ae_of_all`, and `filter_upwards`.

### Analysis & topology (3 patterns)

The following table lists the patterns in this domain:

| Pattern | Task | Key tactic or approach |
|---------|------|---------------------|
| 1. Continuity | Prove continuous | `continuity`, `continuous_def` |
| 2. Compactness | Finite subcover, min/max | `IsCompact.exists_isMinOn` |
| 3. Limits | ε-δ via filters | `Metric.tendsto_atTop` |

The common tactics are `continuity` and `fun_prop`.

### Geometry (8 patterns)

The following table lists the patterns in this domain:

| Pattern | Task | Key tactic or approach |
|---------|------|---------------------|
| 1. Betweenness | Strict betweenness proofs | `sbtw_lineMap_iff` |
| 2. Triangle angles | Angle sum at vertex | `angle_add_angle_add_angle_eq_pi` |
| 3. Segment to betweenness | Convert membership to Wbtw | `mem_segment_iff_wbtw` |
| 4. Collinearity | Prove point in affine span | `Wbtw.mem_affineSpan` |
| 5. Angles from betweenness | Straight angle at midpoint | `Sbtw.angle₁₂₃_eq_pi` |
| 6. Missing lemmas | Document sorries with strategy | Thin wrappers with alternatives |
| 7. Deep context timeouts | Accept technical limits | Document strategy, move on |
| Angle arithmetic | Work at quotient level | `abel` for angle equalities |

Use real arithmetic tactics on the real-valued part of a proof, not on `Real.Angle` itself.

### Algebra (3 patterns)

The following table lists the patterns in this domain:

| Pattern | Task | Key tactic or approach |
|---------|------|---------------------|
| 1. Algebraic Instances | Build Ring/CommRing | `inferInstance` or manual |
| 2. Quotients | Define quotient homs | Universal property |
| 3. Universal Properties | Unique morphisms | Existence + uniqueness |

**Common tactics:** `ring`, `field_simp`, `group`

### Number theory & combinatorics (3 patterns)

The following table lists the patterns in this domain:

| Pattern | Task | Key tactic or approach |
|---------|------|---------------------|
| 1. Induction | Lists/Nats | `induction` with cases |
| 2. Divisibility | Prove n ∣ m | `rcases even_or_odd`, `use` |
| 3. List Counting | Complex counting proofs | Positional splitting, complementary counting |

**Common tactics:** `linarith`, `norm_num`, `omega`

### Cross-domain

The essential tactics in every domain are `simp only`, `by_cases`, `rcases`, `rw`, `ext`, `apply`, `exact`,
`refine`, and `grind` (for mixed-constraint cleanup). Equality through uniqueness works in every domain: measures,
functions, and homomorphisms.

---

## Measure theory & probability

### Pattern 1: Prove integrability

A bounded, measurable function on a finite measure is integrable, as this lemma proves:

```lean
lemma integrable_of_bounded_measurable
    [IsFiniteMeasure μ] {f : X → ℝ}
    (h_meas : Measurable f)
    (h_bound : ∃ C, ∀ x, ‖f x‖ ≤ C) :
    Integrable f μ := by
  obtain ⟨C, hC⟩ := h_bound
  exact Integrable.of_bound h_meas.aestronglyMeasurable C (ae_of_all _ hC)
```

Two variations are common:

- For a bound that holds almost everywhere, use `AEMeasurable` and `∀ᵐ x ∂μ, ‖f x‖ ≤ C`.
- For an indicator, use `hf.indicator hA` when `hf : Integrable f μ`.

### Pattern 2: Conditional expectation equality

For a uniqueness proof, check the arguments of the lemma in your installed Mathlib:

```lean
import Mathlib.MeasureTheory.Function.ConditionalExpectation.Basic

#check MeasureTheory.ae_eq_condExp_of_forall_setIntegral_eq
```

Supply the inclusion `hm` of the smaller σ-algebra and σ-finiteness of `μ.trim hm`. The lemma
uses integrability of `f`, integrability and equality of the set integrals on measurable sets of
finite measure, and almost-everywhere strong measurability of `g`. Its conclusion is an
almost-everywhere equality.

### Pattern 3: Sub-σ-algebras and typeclass management

Watch for these issues:

- Binder order: instance parameters come before plain parameters.
- Never use `‹_›` for the ambient space: it resolves incorrectly.
- Check whether trimmed-measure instances already synthesize before you add any; freeze one with a plain `have`
  if needed (`haveI` only inlines, which doesn't matter in a proof).

The following lemma gets all three right:

```lean
-- ✅ Correct pattern
lemma my_condExp_lemma {Ω : Type*} {m₀ : MeasurableSpace Ω}
    {μ : Measure Ω} [IsFiniteMeasure μ]
    {m : MeasurableSpace Ω} (hm : m ≤ m₀) : Result := by
  -- `IsFiniteMeasure (μ.trim hm)` is a Mathlib instance; σ-finiteness follows.
  -- Optional freeze (plain `have` registers the instance):
  have : SigmaFinite (μ.trim hm) := inferInstance
  -- Now call mathlib lemmas
```

For instance conflicts between σ-algebras, see [instance pollution](instance-pollution.md).

### Pattern 4: Almost everywhere properties

Turn a universal statement into an almost-everywhere one:

```lean
have h : ∀ x, P x := ...
have h_ae : ∀ᵐ x ∂μ, P x := ae_of_all _ h
```

Combine almost-everywhere properties:

```lean
filter_upwards [h1, h2] with x hP hQ
-- Now have: ∀ᵐ x ∂μ, P x ∧ Q x
```

Reason with almost-everywhere equality:

```lean
-- Transitivity
h1.trans h2  -- f =ᵐ[μ] g → g =ᵐ[μ] h → f =ᵐ[μ] h

-- Substitution
hf.congr h  -- Integrable f μ → f =ᵐ[μ] g → Integrable g μ
```

### Pattern 5: Filtrations and martingales

A filtration is a monotone family of σ-algebras, as in this example:

```lean
def Filtration (f : ℕ → MeasurableSpace Ω) : Prop :=
  Monotone f ∧ ∀ n, f n ≤ m₀

def Adapted (X : ℕ → Ω → ℝ) (f : ℕ → MeasurableSpace Ω) : Prop :=
  ∀ n, Measurable[f n] (X n)

def IsMartingale (X : ℕ → Ω → ℝ) (f : ℕ → MeasurableSpace Ω) : Prop :=
  Adapted X f ∧ (∀ n, Integrable (X n) μ) ∧
  ∀ m n, m ≤ n → μ[X n | f m] =ᵐ[μ] X m
```

### Pattern 6: Product measures and independence

The following example works with product measures and independence:

```lean
-- A countable product of copies of a probability measure.
noncomputable def productMeasure (ν : Measure α) [IsProbabilityMeasure ν] :
    Measure (ℕ → α) :=
  Measure.infinitePi (fun _ ↦ ν)

lemma independent_of_product :
    ∀ n m, n ≠ m →
    IndepFun (fun ω ↦ ω n) (fun ω ↦ ω m) (productMeasure ν) := by
  sorry
```

### Pattern 7: Manage section variables with `omit`

Exclude section variables from specific lemmas:

```lean
section IntegrationHelpers
variable [MeasurableSpace Ω] {μ : Measure Ω}

-- This lemma doesn't need MeasurableSpace Ω
omit [MeasurableSpace Ω] in
lemma abs_integral_mul_le_L2 [IsFiniteMeasure μ] {f g : Ω → ℝ}
    (hf : MemLp f 2 μ) (hg : MemLp g 2 μ) :
    |∫ x, f x * g x ∂μ| ≤ ... := by sorry

end IntegrationHelpers
```

**Critical:** `omit [...] in` must appear **before** the docstring. The rule for everything that can precede a declaration, and the `unexpected token 'omit'` error you get when the order is wrong, live in [compilation-errors.md § 21](compilation-errors.md#21-declaration-prefix-ordering-omit--in-attributes-docstring).

**When to use:** Lemma doesn't use section variable, or variable causes unwanted instance requirements.

### Pattern 8: Automate measurability proofs

For example, use `measurability` to prove that the projection onto the first `n` coordinates is measurable:

```lean
lemma measurable_projection {n : ℕ} :
    Measurable (fun (x : ℕ → α) ↦ fun (i : Fin n) ↦ x i.val) := by
  measurability
```

Make your own lemmas available to `measurability`:

```lean
@[measurability]
lemma measurable_shiftSeq {d : ℕ} : Measurable (shiftSeq (β:=β) d) := by
  measurability
```

For a function composition, use `fun_prop` with `measurability` as the discharger:

```lean
-- Use fun_prop with measurability discharger
have h : Measurable (fun ω ↦ fun i ↦ X (k i) ω) := by
  fun_prop (disch := measurability)
```

Give a lemma both attributes so both tactics find it:

```lean
@[measurability, fun_prop]
lemma measurable_myFunc : Measurable myFunc := by measurability
```

Automation works well on product types and compositions, Pi-type projections, coordinate permutations, and
anything after you add `@[measurability]` attributes. It doesn't work on complex set operations, which can time
out, or on custom definitions `fun_prop` doesn't know: break those into smaller steps or prove them directly. In
one project, this pattern simplified 33 proofs and removed about 90 lines of boilerplate.

### Pattern 9: Implicit vs explicit parameters

Make a parameter implicit, `{param}`, when Lean can infer it, and explicit, `(param)`, when it's primary data or
can't be inferred. Use an implicit parameter when another argument determines it:

```lean
-- ✅ n inferrable from S
def prefixCylinder {n : ℕ} (S : Set (Fin n → α)) : Set (ℕ → α)

-- ✅ n inferrable from c
lemma l2_bound {n : ℕ} {c : Fin n → ℝ} (σSq ρ : ℝ) : ...
```

Keep a parameter explicit when it's primary data, used in the body, or in the return type:

```lean
-- ✅ Primary data
theorem deFinetti (μ : Measure Ω) (X : ℕ → Ω → α) : ...

-- ✅ Used in body, not types
def shiftedCylinder (n : ℕ) (F : Ω[α] → ℝ) : Ω[α] → ℝ :=
  fun ω ↦ F ((shift^[n]) ω)

-- ✅ In return type
lemma foo (n : ℕ) : Fin n → α := ...
```

When in doubt, keep it explicit. For the conventions, see [Mathlib style](mathlib-style.md).

### Pattern 10: Measurable structure must match goal

When you use `Measurable.const_mul` with sums, the structure must match the goal's parenthesization, as this
example shows:

```lean
-- ❌ WRONG: constant inside each term
have h : Measurable (fun ω ↦ (1/(m:ℝ)) * ∑ k, f k ω) :=
  Finset.measurable_sum _ (fun k _ ↦ Measurable.const_mul ...)
-- Applies const_mul to EACH TERM - wrong variable binding!

-- ✅ CORRECT: constant wraps entire sum
have h : Measurable (fun ω ↦ (1/(m:ℝ)) * ∑ k, f k ω) :=
  Measurable.const_mul (Finset.measurable_sum _ (fun k _ ↦ ...)) _
-- const_mul wraps whole sum, matching goal structure
```

Match the goal's parenthesization: `c * (∑ ...)`, not `∑ (c * ...)`.

### Pattern 11: Integrable.of_bound type matching

The bound expression in the measurability hypothesis must match the canonical form after `simp`, as this example
shows:

```lean
-- ❌ WRONG: Definition uses 1/(m:ℝ) but goal has (m:ℝ)⁻¹ after simp
have h_meas : Measurable (fun ω ↦ 1/(m:ℝ) * ∑ i, f i ω) := ...
apply Integrable.of_bound h_meas.aestronglyMeasurable 1
filter_upwards with ω; simp [Real.norm_eq_abs]
-- Type mismatch: goal has (m:ℝ)⁻¹ but h_meas has 1/(m:ℝ)

-- ✅ CORRECT: Use canonical form (m:ℝ)⁻¹ from start
have h_meas : Measurable (fun ω ↦ (m:ℝ)⁻¹ * ∑ i, f i ω) := ...
apply Integrable.of_bound h_meas.aestronglyMeasurable 1
filter_upwards with ω; simp [Real.norm_eq_abs]
-- Matches exactly after simp!
```

Use canonical forms: `(m:ℝ)⁻¹`, not `1/(m:ℝ)`. See [calc chain patterns](calc-patterns.md).

### Pattern 12: Pointwise inequalities

Use `intro ω` for a simple pointwise proof:

```lean
-- ❌ WRONG: filter_upwards doesn't unfold for simple inequalities
filter_upwards with ω
exact abs_sub_le _ _ _
-- Error: type mismatch in implicit EventuallyEq form

-- ✅ CORRECT: intro for simple pointwise
intro ω
exact abs_sub_le _ _ _
-- Works: explicit inequality with ω
```

Use `intro ω` for simple pointwise inequalities that only apply lemmas, and `filter_upwards` to combine several
almost-everywhere conditions.

### Common measure theory tactics

These tactics are the common ones in measure theory:

```lean
measurability    -- Prove measurability automatically
positivity       -- Prove positivity of measures/integrals
ae_of_all        -- Universal → ae
filter_upwards   -- Combine ae properties
```

Use automation for boilerplate, such as measurability, and for trivial arithmetic, such as `omega` and
`linarith`. Don't let it hide key mathematical insights, the proof's architecture, or a lemma application that
isn't obvious.

---

## Analysis & topology

### Pattern 1: Continuity proofs

Prove continuity with `continuity` or from the definition:

```lean
-- From preimage of open sets
lemma continuous_of_isOpen_preimage
    {f : X → Y} (h : ∀ U, IsOpen U → IsOpen (f ⁻¹' U)) :
    Continuous f := by
  rw [continuous_def]; exact h

-- Using automation
lemma continuous_comp_add :
    Continuous (fun (p : ℝ × ℝ) ↦ p.1 + p.2) := by
  continuity
```

### Pattern 2: Compactness arguments

A compact set attains its minimum, as this example shows:

```lean
-- Min/max on compact sets
example {K : Set ℝ} (hK : IsCompact K) (hne : K.Nonempty) :
    ∃ x ∈ K, ∀ y ∈ K, f x ≤ f y :=
  IsCompact.exists_isMinOn hK hne continuous_f.continuousOn
```

### Pattern 3: Limits via filters

State an ε-δ limit through filters:

```lean
-- ε-δ criterion
lemma tendsto_of_forall_eventually
    (h : ∀ ε > 0, ∀ᶠ n in atTop, ‖x n - L‖ < ε) :
    Tendsto x atTop (𝓝 L) := by
  rw [Metric.tendsto_nhds]
  simpa only [dist_eq_norm] using h
```

The common tactics are `continuity` and `fun_prop`.

---

## Geometry

### Pattern 1: Betweenness via line parameters

Use `sbtw_lineMap_iff` to turn the open-interval condition into strict betweenness. In this fragment,
`H` is the line-map point and the endpoints differ:

```lean
have h_sbtw : Sbtw ℝ A H B := sbtw_lineMap_iff.mpr ⟨h_ne_AB, hs_in_Ioo⟩
have : ∠ A H B = π := h_sbtw.angle₁₂₃_eq_pi
```

### Pattern 2: Triangle angle sum

Supply the third vertex and the distinctness of the first two vertices. Match the angle order in
`EuclideanGeometry.angle_add_angle_add_angle_eq_pi`:

```lean
have angle_sum : ∠ B H C + ∠ H C B + ∠ C B H = π :=
  EuclideanGeometry.angle_add_angle_add_angle_eq_pi C h_ne_HB
```

### Pattern 3: Segment membership to betweenness

Replace parametric `obtain` steps with a direct Mathlib conversion: `mem_segment_iff_wbtw` turns
`x ∈ segment ℝ A B` into `Wbtw ℝ A x B` in one step, as this example shows:

```lean
-- ❌ BAD: 70 lines extracting parameters, proving strict bounds
obtain ⟨s, hs_ge, hs_le, hH_eq⟩ := h_H_on_AB
-- ... 50+ lines proving 0 < s < 1 from H ≠ A, H ≠ B ...
have : Sbtw ℝ A H B := ...

-- ✅ GOOD: 1 line
have : Sbtw ℝ A H B := ⟨mem_segment_iff_wbtw.mp h_H_on_AB, h_H_ne_A, h_H_ne_B⟩
```

### Pattern 4: Collinearity from betweenness

`Wbtw.mem_affineSpan` proves `G ∈ affineSpan ℝ {A, C}` from `Wbtw ℝ A G C` directly, without parametric
machinery, as this example shows:

```lean
-- ❌ BAD: Manual lineMap construction (10+ lines)
obtain ⟨t, ht_ge, ht_le, hG_eq⟩ := h_G_on_AC
have : G ∈ affineSpan ℝ {A, C} := by
  rw [hG_eq]
  -- Convert to lineMap, prove membership...

-- ✅ GOOD: Direct
have : G ∈ affineSpan ℝ {A, C} := (mem_segment_iff_wbtw.mp h_G_on_AC).mem_affineSpan
```

### Pattern 5: Angle proofs from betweenness

Combine it with pattern 3 for a one-line angle proof: chain `mem_segment_iff_wbtw`, `Sbtw`, and
`Sbtw.angle₁₂₃_eq_pi`, as this example does:

```lean
have angle_AHB_eq_pi : ∠ A H B = π :=
  Sbtw.angle₁₂₃_eq_pi ⟨mem_segment_iff_wbtw.mp h_H_on_AB, h_H_ne_A, h_H_ne_B⟩
```

### Pattern 6: Infrastructure wrappers for missing lemmas

When Mathlib lacks a domain-specific lemma, create a thin wrapper with a documented `sorry`, and record the
alternatives, as in this example:

```lean
namespace AngleTools
/-- Right subtraction: from `∠XTY = π`, get `∠TZY = ∠XZY − ∠XZT`.
    Missing mathlib lemma for angle splitting at external vertex.
    Alternative: Use Module.Oriented with oangle_add (complex). -/
lemma sub_right (X T Y Z : P) (hπ : ∠ X T Y = Real.pi) :
    ∠ T Z Y = ∠ X Z Y - ∠ X Z T := by
  sorry
end AngleTools

-- Usage: Clean structure throughout proof
have angle_ABD : ∠ A B D = π / 3 := by
  calc ∠ A B D = ∠ A B C - ∠ D B C := AngleTools.sub_right A D C B angle_ADC_eq_pi
    _ = 4 * π / 9 - π / 9 := by rw [angle_ABC, h_DBC]
    _ = π / 3 := by ring
```

The `sorry` stays isolated, the strategy is documented, and the proof keeps a maintainable structure.

### Pattern 7: Deep context timeouts

**After ~1000 lines, standard lemmas can timeout.** Use cheaper alternatives or document strategy.

#### Technique A: non-degeneracy through `angle_self_right`

In deep contexts, `angle_self_of_ne` times out in contradiction proofs. Use instead the fact that the unoriented
angle ∠ P X X is π/2, not 0. It comes from `angle_self_right`, a cheap `[simp]` lemma that avoids the expensive
`angle_self_of_ne`. The following proof uses it:

```lean
-- General pattern: Given h_angle : ∠ P X Y = α where α ≠ π/2
-- Goal: Prove Y ≠ X

-- Example: h_angle_CBD : ∠ C B D = π/9, prove D ≠ B
have h_DB_ne : D ≠ B := by
  intro h_eq
  rw [h_eq] at h_angle_CBD
  -- Now have: ∠ C B B = π/9

  -- Key step: Get the actual value of degenerate angle
  have angle_CBB : ∠ C B B = ((π / 2 : ℝ) : Real.Angle) := by
    simp [EuclideanGeometry.angle_self_right]  -- Fast! [simp] lemma

  -- Derive the impossible equation: π/9 = π/2
  have : ((π / 9 : ℝ) : Real.Angle) = ((π / 2 : ℝ) : Real.Angle) := by
    rw [← h_angle_CBD, angle_CBB]

  exact pi_div_nine_ne_pi_div_two this  -- Use helper lemma
```

**Helper lemma pattern** (prove once using `toReal_injective`):

```lean
lemma pi_div_nine_ne_pi_div_two :
    ((π / 9 : ℝ) : Real.Angle) ≠ ((π / 2 : ℝ) : Real.Angle) := by
  rw [← Real.Angle.toReal_injective.ne_iff]
  -- Convert to -π < x ≤ π range
  have h_range1 : -π < π/9 ∧ π/9 ≤ π := by constructor <;> linarith [Real.pi_pos]
  have h_range2 : -π < π/2 ∧ π/2 ≤ π := by constructor <;> linarith [Real.pi_pos]
  rw [Real.Angle.toReal_coe_eq_self_iff.mpr h_range1]
  rw [Real.Angle.toReal_coe_eq_self_iff.mpr h_range2]
  linarith [Real.pi_pos]
```

It works for these reasons:

- `angle_self_right` is marked `[simp]`, so `simp` resolves it at once, with no timeout.
- It avoids the expensive `angle_self_of_ne`, which needs a non-degeneracy proof.
- It works entirely in `Real.Angle` (a quotient group), with no `toReal` unwrapping.
- Helper lemmas, such as `pi_div_nine_ne_pi_div_two`, are proven once and reused everywhere.

It works when α ≠ π/2, which holds for most angle values (π/9, π/3, π/4, 2π/3, and so on). To prove Y ≠ X when
you know ∠ P X Y = α, take these steps:

1. Assume Y = X for contradiction
2. Substitute: get ∠ P X X = α
3. Apply `angle_self_right`: get ∠ P X X = π/2
4. Derive impossible equation: α = π/2 in Real.Angle
5. Apply contradiction helper lemma that proves α ≠ π/2

#### Technique B: document and continue

When no cheap alternative exists, document the strategy:

```lean
have h_DB_ne : D ≠ B := by
  -- If D = B, then ∠CBD = ∠CBB = π/2 by angle_self_right,
  -- contradicting h_angle_CBD : ∠CBD = π/9.
  -- Elaboration times out in deep context (>1000 lines)
  sorry
```

**When to use:** Proof >1000 lines, simple logic times out. Try cheap lemmas first (Technique A), then document strategy.

### Angle arithmetic at the quotient level

`Real.Angle` is an additive commutative group. Use `abel` for group equalities. For example, reorder
three angles without choosing a real representative:

```lean
import Mathlib

example (a b c : Real.Angle) : a + (b + c) = c + b + a := by
  abel
```

If your expression already comes from real numbers, use a lemma such as `Real.Angle.coe_sub` to move
subtraction inside the coercion. Prove the real equality before comparing the angles. Use `toReal`
for claims about the real representative, including the bounds those claims require.

---

## Algebra

### Pattern 1: Build algebraic instances

Build an instance compositionally, or from the operations and their laws:

```lean
-- Compositional
instance : CommRing (Polynomial R) := inferInstance

-- Manual for custom types
instance : Ring MyType := {
  add := my_add,
  add_assoc := my_add_assoc,
  -- ... all required fields
}
```

### Pattern 2: Quotient constructions

The following example builds a quotient:

```lean
-- The canonical ring homomorphism to the quotient.
example (I : Ideal R) : R →+* R ⧸ I := Ideal.Quotient.mk I
```

### Pattern 3: Universal properties

The following example uses a universal property:

```lean
-- Unique morphism via universal property
lemma exists_unique_hom (h : ...) : ∃! φ : A →+* B, ... := by
  use my_homomorphism
  constructor
  · -- Prove it satisfies property
  · -- Prove uniqueness
    intro ψ hψ; ext x; sorry
```

**Common tactics:** `ring`, `field_simp`, `group`

---

## Number theory & combinatorics

### Pattern 1: Induction

The following skeleton runs induction on a list:

```lean
lemma property_of_list (l : List α) : P l := by
  induction l with
  | nil => sorry  -- Base case
  | cons head tail ih => sorry  -- Inductive case with ih : P tail
```

### Pattern 2: Divisibility

The following proof shows a divisibility fact by cases on parity:

```lean
lemma dvd_example (n : ℕ) : 2 ∣ n * (n + 1) := by
  rcases Nat.even_or_odd n with h | h
  · -- n even
    obtain ⟨k, rfl⟩ := h
    use k * (2 * k + 1); ring
  · -- n odd
    obtain ⟨k, rfl⟩ := h
    use (2 * k + 1) * (k + 1); ring
```

### Pattern 3: Complex list counting

Two techniques help. Positional splitting uses the first and second positions to decompose a counting problem:

```lean
-- Example: Count pairs in list where first witness is at position i
-- Split into: (1) second witness before i, (2) second witness after i
have h := countElem_union l.take i l.drop (i+1)
-- Then count each part separately
```

Complementary counting counts what's *not* in a set when direct counting is hard:

```lean
-- Total pairs - pairs_with_property = pairs_without_property
calc l.countPairs P
    = l.length.choose 2 - l.countPairs (¬P ∘₂ ·) := by ...
```

Use them to count list elements with complex predicates, especially when witnesses appear at several positions.
The common tactics are `linarith`, `norm_num`, and `omega`.

---

## Cross-domain tactics

These tactics are essential in every domain:

```lean
-- Simplification
simp only [lem1, lem2]  -- Explicit lemmas (preferred)
simpa using h           -- simp then exact h

-- Case analysis
by_cases h : p          -- Split on decidable
rcases h with ⟨x, hx⟩   -- Destructure exists/and/or

-- Rewriting
rw [lemma]              -- Left-to-right
rw [← lemma]            -- Right-to-left

-- Extensionality
ext x                   -- Function equality pointwise
funext x                -- Alternative

-- Application
apply lemma             -- Apply, leaving subgoals
exact expr              -- Close goal exactly
refine template ?_ ?_   -- Apply with placeholders
```

## Pattern: equality through uniqueness

This pattern works in every domain. To show `f = g`, prove that both satisfy a criterion only one object meets:

```lean
lemma my_eq : f = g := by
  have hf : satisfies_property f := ...
  have hg : satisfies_property g := ...
  exact unique_satisfier hf hg
```

For example, these objects are equal under these conditions:

- **Measures:** when they agree on a π-system.
- **Conditional expectations:** when they have the same integrals on every measurable set.
- **Functions:** when they're continuous and agree on a dense subset.
- **Group homomorphisms:** when they agree on the generators.

---

## Related references

- [Tactics reference](tactics-reference.md): a comprehensive tactic catalog.
- [Mathlib style](mathlib-style.md): Mathlib conventions.
- [Calc chain patterns](calc-patterns.md): calculation chains and canonical forms.
