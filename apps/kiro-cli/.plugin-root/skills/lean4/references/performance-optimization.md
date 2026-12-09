# Performance optimization in Lean 4

Use this reference when a Lean 4 proof hits an elaboration timeout or a type-checking performance problem. It
shows how to find the slow line, and patterns that prevent the common timeouts. Use it in any of these cases:

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

- You hit WHNF (weak head normal form) timeouts.
- `isDefEq` times out during type checking.
- Elaboration takes 500,000 or more heartbeats even on simple goals.
- Build times explode on proofs that use polymorphic combinators.

---

## Quick reference

The following table maps each problem to the pattern that fixes it:

| Problem | Pattern | Expected improvement |
|---------|---------|---------------------|
| WHNF timeout on `eLpNorm`/`MemLp` goals | Pattern 1: Irreducible wrapper | 500k+ → <10k heartbeats |
| `isDefEq` timeout on complex functions | Pattern 1: Pin type parameters | 5-10min → <30sec |
| Repeated measurability proofs | Pattern 1: Pre-prove with wrapper | 28 lines → 8 lines |
| Elaboration timeouts in polymorphic code | Pattern 1: `@[irreducible]` + explicit params | Build success vs timeout |
| Nested lemma applications timeout | Pattern 2: Break into focused helpers | Timeout → compiles |
| Theorem declaration itself times out | Pattern 3: Monomorphization | Timeout → 15s build |

---

## Profile with the language server first

Use `lean_profile_proof` to find the slow lines inside a theorem before you optimize. If the theorem already
times out, profile a smaller proof or use the trace-based workflow instead. Call it like this:

```
lean_profile_proof(file_path="/path/to/file.lean", line=10)
```

The output looks like this:

```json
{
  "ms": 2450,
  "lines": [
    {"line": 12, "text": "simp [add_comm, add_assoc]", "ms": 1200},
    {"line": 13, "text": "ring", "ms": 850}
  ],
  "categories": {"elaboration": 2050}
}
```

### Fix workflow

Fix a slow theorem in these steps:

1. **Profile** the slow theorem with `lean_profile_proof`.
2. **Sort** the reported `lines` by `ms` to find the slowest ones.
3. **Read** each line's `text` to identify the tactic or declaration.
4. **Apply** the fix for that tactic (see the table below).
5. **Profile again** to confirm the improvement.

### Common fixes by tactic type

The following table gives the usual fix for each slow tactic:

| Slow tactic | Problem | Fix |
|-------------|---------|-----|
| `simp [*]` or `simp` | Broad simp set | `simp only [lemma1, lemma2]` |
| `exact?` / `apply?` | Searching all lemmas | Replace with explicit lemma |
| `ring` / `linarith` | Large expression | Break into smaller `have` blocks |
| `aesop` | Deep search | Provide explicit proof or narrow config |
| `decide` / `native_decide` | Large computation | Manual proof or cache result |

### When the language server isn't available

Fall back to trace-based debugging (see [Debug elaboration performance](#debug-elaboration-performance)).

---

## Pattern 1: Irreducible wrappers for complex functions

### Problem

When polymorphic goals like `eLpNorm` or `MemLp` contain complex function expressions, Lean's type checker tries to unfold them to solve polymorphic parameters (`p : ℝ≥0∞`, measure `μ`, typeclass instances). This causes WHNF and `isDefEq` timeouts.

The following example times out:

```lean
-- This hits 500k heartbeat limit during elaboration:
have : eLpNorm (fun ω ↦ blockAvg f X 0 n ω - blockAvg f X 0 n' ω) 2 μ < ⊤ := by
  -- Lean unfolds blockAvg → (n:ℝ)⁻¹ * Finset.sum ...
  -- Then chases typeclass instances through every layer
  -- WHNF TIMEOUT!
```

The cause is the expansion of `blockAvg`, defined like this:

```lean
def blockAvg (f : α → ℝ) (X : ℕ → Ω → α) (m n : ℕ) (ω : Ω) : ℝ :=
  (n : ℝ)⁻¹ * (Finset.range n).sum (fun k ↦ f (X (m + k) ω))
```

becomes deeply nested when substituted into `eLpNorm`, triggering expensive typeclass synthesis.

### Solution: irreducible wrapper pattern

Apply the pattern in three steps. First, create a frozen wrapper:

```lean
/-- Frozen alias for `blockAvg f X 0 n`. Marked `@[irreducible]` so it
    will *not* unfold during type-checking. -/
@[irreducible]
def blockAvgFrozen {Ω : Type*} (f : ℝ → ℝ) (X : ℕ → Ω → ℝ) (n : ℕ) : Ω → ℝ :=
  fun ω ↦ blockAvg f X 0 n ω
```

`@[irreducible]` prevents definitional unfolding but allows `rw` for manual expansion.

Second, prove the helper lemmas once. They're cheap to elaborate because the wrapper is frozen:

```lean
lemma blockAvgFrozen_measurable {Ω : Type*} [MeasurableSpace Ω]
    (f : ℝ → ℝ) (X : ℕ → Ω → ℝ)
    (hf : Measurable f) (hX : ∀ i, Measurable (X i)) (n : ℕ) :
    Measurable (blockAvgFrozen f X n) := by
  rw [blockAvgFrozen]  -- Manual unfold when needed
  exact blockAvg_measurable f X hf hX 0 n

lemma blockAvgFrozen_abs_le_one {Ω : Type*} [MeasurableSpace Ω]
    (f : ℝ → ℝ) (X : ℕ → Ω → ℝ)
    (hf_bdd : ∀ x, |f x| ≤ 1) (n : ℕ) :
    ∀ ω, |blockAvgFrozen f X n ω| ≤ 1 := by
  intro ω
  rw [blockAvgFrozen]
  exact blockAvg_abs_le_one f X hf_bdd 0 n ω

lemma blockAvgFrozen_diff_memLp_two {Ω : Type*} [MeasurableSpace Ω] {μ : Measure Ω}
    [IsProbabilityMeasure μ]
    (f : ℝ → ℝ) (X : ℕ → Ω → ℝ)
    (hf : Measurable f) (hX : ∀ i, Measurable (X i))
    (hf_bdd : ∀ x, |f x| ≤ 1) (n n' : ℕ) :
    MemLp (fun ω ↦ blockAvgFrozen f X n ω - blockAvgFrozen f X n' ω) (2 : ℝ≥0∞) μ := by
  apply memLp_two_of_bounded (M := 2)
  · exact (blockAvgFrozen_measurable f X hf hX n).sub
      (blockAvgFrozen_measurable f X hf hX n')
  intro ω
  have hn  : |blockAvgFrozen f X n  ω| ≤ 1 := blockAvgFrozen_abs_le_one f X hf_bdd n  ω
  have hn' : |blockAvgFrozen f X n' ω| ≤ 1 := blockAvgFrozen_abs_le_one f X hf_bdd n' ω
  calc |blockAvgFrozen f X n ω - blockAvgFrozen f X n' ω|
      ≤ |blockAvgFrozen f X n ω| + |blockAvgFrozen f X n' ω| := by
        simpa [sub_eq_add_neg] using abs_add (blockAvgFrozen f X n ω) (- blockAvgFrozen f X n' ω)
    _ ≤ 1 + 1 := add_le_add hn hn'
    _ = 2 := by norm_num
```

Third, use the wrapper in code that times out. Before the change, this proof times out:

```lean
have hblockAvg_memLp : ∀ n, n > 0 → MemLp (blockAvg f X 0 n) 2 μ := by
  intro n hn_pos
  apply memLp_two_of_bounded
  · -- Measurable: blockAvg is a finite sum of measurable functions
    show Measurable (fun ω ↦ (n : ℝ)⁻¹ * (Finset.range n).sum (fun k ↦ f (X (0 + k) ω)))
    exact Measurable.const_mul (Finset.measurable_sum _ fun k _ ↦
      hf_meas.comp (hX_meas (0 + k))) _
  intro ω
  -- 20+ line calc proof
  -- WHNF TIMEOUT HERE AT 500k+ HEARTBEATS
```

After the change, it's fast:

```lean
have hblockAvg_memLp : ∀ n, n > 0 → MemLp (blockAvg f X 0 n) 2 μ := by
  intro n hn_pos
  have h_eq : blockAvg f X 0 n = blockAvgFrozen f X n := by rw [blockAvgFrozen]
  rw [h_eq]
  apply memLp_two_of_bounded (M := 1)
  · exact blockAvgFrozen_measurable f X hf_meas hX_meas n
  exact fun ω ↦ blockAvgFrozen_abs_le_one f X hf_bdd n ω
```

---

## Supporting techniques

### Technique 1: always pin polymorphic parameters

Type inference on polymorphic parameters triggers expensive searches. Pass them explicitly:

```lean
-- ❌ BAD: Lean infers p and μ (expensive)
have : eLpNorm (blockAvg f X 0 n - blockAvg f X 0 n') 2 μ < ⊤

-- ✅ GOOD: Explicit parameters (cheap)
have : eLpNorm (fun ω ↦ BA n ω - BA n' ω) (2 : ℝ≥0∞) (μ := μ) < ⊤
```

Explicit `(p := (2 : ℝ≥0∞))` and `(μ := μ)` prevent typeclass search through the function body.

### Technique 2: unfold an irreducible definition explicitly

`@[irreducible]` blocks ordinary definitional unfolding. If you need the equation in a proof, use
`rw [blockAvgFrozen]` or `simp [blockAvgFrozen]` to request it explicitly.

### Technique 3: prove facts once, don't recompute them

Reproving the same fact triggers expensive elaboration each time. Prove it once as a lemma and reuse it:

```lean
-- ❌ BAD: Recompute MemLp every time (expensive)
intro n n'
have : MemLp (fun ω ↦ blockAvg f X 0 n ω - blockAvg f X 0 n' ω) 2 μ := by
  apply memLp_two_of_bounded
  · -- 10 lines proving measurability
  intro ω
  -- 10 lines proving boundedness

-- ✅ GOOD: One precomputed lemma (cheap)
lemma blockAvgFrozen_diff_memLp_two ... : MemLp ... := by
  -- Proof once (elaborates fast due to irreducible wrapper)

-- Usage:
intro n n'
exact blockAvgFrozen_diff_memLp_two f X hf hX hf_bdd n n'
```

One slow elaboration then serves many fast reuses.

### Technique 4: use `let` bindings for complex terms

Lean re-elaborates a complex function expression each time it appears. Bind it once with `let`:

```lean
-- ❌ BAD: Lean re-elaborates the function multiple times
have hn  : eLpNorm (blockAvgFrozen f X n - blockAvgFrozen f X n') 2 μ < ⊤
have hn' : MemLp (blockAvgFrozen f X n - blockAvgFrozen f X n') 2 μ

-- ✅ GOOD: Bind once, reuse
let diff := fun ω ↦ blockAvgFrozen f X n ω - blockAvgFrozen f X n' ω
have hn  : eLpNorm diff (2 : ℝ≥0∞) μ < ⊤
have hn' : MemLp diff (2 : ℝ≥0∞) μ
```

`let` creates a single binding that's reused definitionally.

---

## Pattern 2: Break nested lemma applications into focused helpers

### Problem

Nested applications of the same lemma in a single proof cause deterministic elaboration timeouts, even when each individual application is fast.

The following example times out:

```lean
-- ❌ TIMEOUT: Nested applications of geometric_lemma
have result : complex_property := by
  have h1 := geometric_lemma ...
  have h2 := geometric_lemma ...  -- Uses h1
  have h3 := geometric_lemma ...  -- Uses h2
  calc ...  -- Combines h1, h2, h3
    -- Deterministic timeout at 200k heartbeats!
```

The cause: the complexity of unification and type checking compounds with nesting, even though each application
is simple on its own.

### Solution: one lemma application per helper

Give each application its own helper, then combine them:

```lean
-- ✅ NO TIMEOUT: Break into focused helpers
have helper1 : intermediate_fact1 := by
  exact geometric_lemma ...  -- One application

have helper2 : intermediate_fact2 := by
  exact geometric_lemma ...  -- One application

have helper3 : intermediate_fact3 := by
  exact geometric_lemma ...  -- One application

have result : complex_property := by
  calc ...
    _ = ... := by rw [helper1]
    _ = ... := by rw [helper2, helper3]
```

Follow these principles:

- **One complex lemma call per helper:** don't nest several applications.
- **Meaningful names:** `angle_DBH_eq_DBA`, not `h1`, `h2`, `h3`.
- **A simple final proof:** a rewrite chain that combines the helpers.
- **Helpers you can check one by one,** which reduces unification complexity.

### Why this works

Smaller proofs help in four ways:

- Each unification problem is less complex.
- Lean can cache intermediate results.
- Each step type-checks on its own.
- Elaboration cost doesn't compound.

### When to apply

Apply this pattern in any of these cases:

- The proof uses the same complex lemma three or more times.
- Compilation reports a "deterministic timeout".
- The timeout disappears when you replace intermediate steps with `sorry`.
- The proof chains several geometric or algebraic transformations.

---

## Pattern 3: Monomorphization to eliminate instance synthesis

### Problem

When theorem declarations with heavy type parameters timeout, the issue is often **instance synthesis at declaration time**, not the proof body. Generic types with many typeclass constraints cause Lean to synthesize instances for every combination of parameters.

The following declaration times out before its proof runs:

```lean
-- ❌ TIMEOUT: Theorem declaration never completes
theorem angle_AGH_eq_110_of_D
    {V : Type*} {P : Type*}
    [NormedAddCommGroup V] [InnerProductSpace ℝ V]
    [MetricSpace P] [NormedAddTorsor V P]
    [FiniteDimensional ℝ V] [Module.Oriented ℝ V (Fin 2)]
    (h_dim : Module.finrank ℝ V = 2)
    (A B C G H D : P)
    (h_AB_ne : A ≠ B) (h_AC_ne : A ≠ C) (h_BC_ne : B ≠ C)
    -- ... 20+ more parameters
```

The cause: 25 parameters (20 typeclasses and 5 concrete ones) trigger combinatorial instance synthesis, and the build
never completes, even for a valid theorem.

### Solution: specialize to concrete types

First, define a concrete type alias:

```lean
-- At file start
abbrev P := EuclideanSpace ℝ (Fin 2)
```

Then use the concrete type in the theorem:

```lean
-- ✅ BUILDS IN 15s: Only 12 concrete parameters
theorem angle_AGH_eq_110_of_D
    (A B C G H D : P)  -- Concrete type!
    (h_AB_ne : A ≠ B) (h_AC_ne : A ≠ C) (h_BC_ne : B ≠ C)
    (h_isosceles : dist A B = dist A C)
    (h_angle_BAC : ∠ B A C = Real.pi / 9)
    -- ... 6 more concrete hypotheses
```

### Key benefits

In this example, monomorphization had these effects:

- **Instance synthesis** disappeared: the concrete type has every instance precomputed.
- **Compilation:** the declaration elaborated at once, and the build finished in 15 seconds.
- **Code size:** 25 parameters became 12, and the proof body lost 296 lines.

### When to monomorphize

Monomorphize in any of these cases:

- The theorem declaration itself times out (an instance synthesis problem).
- It has more than 15 type parameters with heavy typeclass constraints.
- The proof is longer than 800 lines in a deep context.
- You work with concrete mathematical objects (ℝ², ℝ³, specific spaces).

Keep the theorem generic in any of these cases:

- The proof is shorter than 500 lines and compiles quickly.
- The result is genuinely polymorphic (any field, any dimension).
- Instance synthesis causes no problems.
- The result is meant for Mathlib, which prefers generality.

### Progressive simplification metrics

Track these to validate monomorphization success:

```lean
-- Before monomorphization:
-- Parameters: 25 (20 type classes + 5 concrete)
-- Compilation: Timeout (>1000s) or >400k heartbeats
-- Lines: 1146 with ~300 lines of parametric machinery
-- Sorries: 13 (scattered, poorly documented)

-- After monomorphization:
-- Parameters: 12 (all concrete points + hypotheses)
-- Compilation: 15 seconds
-- Lines: 850 (296 lines removed = -20%)
-- Sorries: 11 (categorized, documented with strategies)
```

### The golden rule

**Specialize first, prove it works, then consider generalizing.** Don't pay the cost of abstraction up front when
you work with concrete objects.

---

## When to use pattern 1

Apply irreducible wrappers when you see any of these:

- **WHNF timeouts** in goals that contain `eLpNorm`, `MemLp`, or other polymorphic combinators.
- **`isDefEq` timeouts** while type-checking complex function expressions.
- **Repeated expensive computations** of measurability, boundedness, or integrability.
- **Elaboration heartbeat warnings** (more than 100,000 heartbeats) on goals that look simple.
- **Build timeouts** that disappear when you replace specific proofs with `sorry`.

These polymorphic combinators cause it most often:

- `eLpNorm` and `MemLp` (Lp spaces).
- `Integrable` and `AEStronglyMeasurable` (integration).
- `ContinuousOn` and `UniformContinuousOn` (topology).
- Complex dependent type combinators.

---

## What to avoid

Don't mark helper lemmas irreducible. Mark only the main wrapper, as in this example:

```lean
-- ❌ WRONG
@[irreducible]
lemma blockAvgFrozen_measurable ... := ...

-- ✅ CORRECT
lemma blockAvgFrozen_measurable ... := ...  -- Normal lemma
```

**Request the defining equation when you need it.** Try `rw [blockAvgFrozen]` for a specific rewrite
or `simp only [blockAvgFrozen]` for simplification limited to that equation.

Don't skip pinning type parameters. Always pass them explicitly:

```lean
-- ❌ WRONG
eLpNorm diff 2 μ  -- Type inference cost

-- ✅ CORRECT
eLpNorm diff (2 : ℝ≥0∞) (μ := μ)
```

Don't put an irreducible wrapper in a section with `variable`. Give it explicit parameters instead:

```lean
-- ❌ WRONG
section
variable {μ : Measure Ω}
@[irreducible]
def wrapper := ...  -- May cause issues
end

-- ✅ CORRECT
@[irreducible]
def wrapper {Ω : Type*} {μ : Measure Ω} := ...  -- Explicit params
```

---

## Expected results

When the pattern is applied correctly, expect results like these:

| Metric | Before | After |
|--------|--------|-------|
| **Elaboration heartbeats** | 500k+ (timeout) | <10k (fast) |
| **Build time** | 5-10min (timeout) | <30sec (success) |
| **Proof lines** | 28 lines inline | 8 lines (reusing lemmas) |
| **Maintainability** | Low (repeated logic) | High (reusable lemmas) |

---

## Analogy to other languages

This pattern is the Lean 4 equivalent of these:

- **C++:** `extern template`, which prevents unwanted template instantiation.
- **Haskell:** the `NOINLINE` pragma, which prevents unwanted inlining.
- **Rust:** `#[inline(never)]`, which controls inlining for compile times.

The goal is the same: **control compilation cost by preventing unwanted expansion**.

---

## Related patterns

- [Common compilation errors](compilation-errors.md): fixing timeout errors (section 2).

---

## Advanced: when irreducible isn't enough

If `@[irreducible]` still times out, consider these options:

- **Split into smaller wrappers:** several frozen pieces instead of one large one.
- **Use `abbrev` for simple aliases:** an abbreviation unfolds eagerly, so use it when you want transparency.
- **Add explicit type annotations,** which help Lean avoid searches.
- **Reduce polymorphism:** a monomorphic wrapper is sometimes faster.

For example, split one complex frozen function into parts:

```lean
-- Instead of one complex frozen function:
@[irreducible]
def complexFrozen := fun ω ↦ f (g (h (X ω)))

-- Split into parts:
@[irreducible] def frozenH (X : Ω → α) : Ω → β := fun ω ↦ h (X ω)
@[irreducible] def frozenG (Y : Ω → β) : Ω → γ := fun ω ↦ g (Y ω)
@[irreducible] def frozenF (Z : Ω → γ) : Ω → ℝ := fun ω ↦ f (Z ω)

-- Compose:
def complexFrozen := frozenF (frozenG (frozenH X))
```

---

## Debug elaboration performance

### Profile with the language server

Use `lean_profile_proof(file_path, line)`, where `line` is the theorem's first line counting from 1, for fast
timing data per line. See [Profile with the language server first](#profile-with-the-language-server-first).

### Debug with traces

When the language server isn't available, use Lean's built-in tracing.

**Trace elaboration time:** Enable `trace.profiler` to report elapsed time on trace nodes above the
threshold. To count heartbeats instead, also enable `trace.profiler.useHeartbeats`.

To find expensive `isDefEq` checks, trace them:

```lean
set_option trace.Meta.isDefEq true in
theorem my_theorem := by
  -- Shows all definitional equality checks
```

To debug, raise the limit temporarily, and never leave it raised:

```lean
set_option maxHeartbeats 1000000 in
theorem my_theorem := by
  -- This is a WORKAROUND not a fix!
  -- Use irreducible wrappers instead
```

Raising `maxHeartbeats` only hides the problem. The real fix prevents unwanted unfolding with `@[irreducible]`.
