# Calc chain patterns

Use this reference when a `calc` chain fails after `simp`, or when you write a `calc` chain over norms, sums, or
inequalities. `calc` chains equalities and inequalities well, but it interacts with simplification in ways that
aren't obvious. This page shows how to start a chain from the goal Lean actually holds, and which patterns fit
common bounds.

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

## Key principles

Follow these principles in every calc proof:

1. **After `simp`, check the goal first.** Whether `simp` simplifies depends on context.
2. **Start `calc` from the goal as it is,** not as you expect it to be.
3. **Check the chosen simp rules.** `simp` includes the default simp set. `simp only` excludes those default lemmas.
4. **Use canonical forms:** `(m:ℝ)⁻¹`, not `1/(m:ℝ)`, but only if `simp` produced it.
5. **Work with simp's rewrites,** not against them.
6. **Simplify once.** Let `simp` make every rewrite, then reason.

When a `calc` chain fails, check each of these:

- [ ] Did you run `simp` before `calc`?
- [ ] Did you check the goal after `simp`, with the language server or `sorry`?
- [ ] Does `calc` start from the goal as it is, not the simplified form you expected?
- [ ] If `simp` didn't simplify, does the first `calc` step convert the goal?
- [ ] Is the notation canonical and consistent?

## Run simp before calc

After `simp [Real.norm_eq_abs]`, or any `simp`, start the `calc` chain with **the form the goal is in** after
`simp` runs. Depending on context, that's the simplified form or the original one.

`simp [Real.norm_eq_abs]` can make these rewrites:

1. Converts `‖x‖` to `|x|` (Real.norm_eq_abs)
2. Converts `|a * b|` to `|a| * |b|` (abs_mul)
3. Simplifies `|positive|` to `positive` (abs_of_pos when provable)
4. Rewrites `1/(m:ℝ)` as `(m:ℝ)⁻¹` when `one_div` is active.

### Rewrite with the default simp set

The following chain starts from the expression before `simp`, and fails:

```lean
-- ❌ WRONG: calc chain starts with original expression
filter_upwards with ω; simp [Real.norm_eq_abs]
calc |(1/(m:ℝ)) * ∑ k : Fin m, f k|
    = |(m:ℝ)⁻¹ * ∑ k : Fin m, f k| := by rw [one_div]
  _ = (m:ℝ)⁻¹ * |∑ k : Fin m, f k| := by rw [abs_mul, abs_of_pos]; positivity
  _ ≤ ...
```

**Error:** `invalid 'calc' step, left-hand side is (m:ℝ)⁻¹ * |∑ ...| but is expected to be |(1/(m:ℝ)) * ∑ ...|`

The full `simp` call can already rewrite division and split the product. Start from the new goal, as this
chain does:

```lean
-- ✅ CORRECT: calc chain starts with already-simplified form
filter_upwards with ω; simp [Real.norm_eq_abs]
-- Note: simp already converted |(1/m) * ∑...| to (m:ℝ)⁻¹ * |∑...|
calc (m:ℝ)⁻¹ * |∑ k : Fin m, f k|
    _ ≤ (m:ℝ)⁻¹ * ∑ k : Fin m, |f k| := by
      gcongr; exact Finset.abs_sum_le_sum_abs _ _
  _ ≤ ...
```

This chain starts from the simplified form directly, with no redundant steps.

### Rewrite with selected simp rules

With `simp only`, the goal can keep its original form, so this chain starts there:

```lean
-- This fragment uses only the lemmas listed in the tactic.
-- Goal: ‖1 / (m:ℝ) * ∑ i : Fin m, ...‖ ≤ bound

-- ✅ CORRECT: calc starts with ORIGINAL form (simp didn't simplify it)
simp only [Real.norm_eq_abs, zero_add]
calc |1 / (m:ℝ) * ∑ i : Fin m, ...|
    = (m:ℝ)⁻¹ * |∑ i : Fin m, ...| := by
      rw [one_div, abs_mul, abs_of_pos]; positivity
  _ ≤ ...
```

`simp only [Real.norm_eq_abs, zero_add]` lacks the rules for those two rewrites. The difference here
comes from the simp rules, not from `filter_upwards`. Start `calc` from the goal Lean reports.

### Debug an invalid calc step

If Lean reports "invalid 'calc' step", work through these steps:

1. **Check which rules fired.** Run `simp? [Real.norm_eq_abs]` in the proof to see the suggested rules.
   To trace the rewrites instead, set `trace.Meta.Tactic.simp.rewrite` to `true`.

2. **Inspect the goal.** Use the language server, or put `sorry` after `simp` to see the goal:

   ```lean
   filter_upwards with ω; simp [Real.norm_eq_abs]
   sorry  -- Check goal state here
   ```

3. **Start `calc` from the goal you see,** not the one you expect:
   - If the goal is `(m:ℝ)⁻¹ * |∑...|`, start `calc` there.
   - If the goal is `|1/(m:ℝ) * ∑...|`, start `calc` there and convert it in the first step.

### When this pattern applies

This pattern applies in any of these cases:

- You run `simp` before `calc`, with any simp lemma, not only `Real.norm_eq_abs`.
- A simp lemma changes the goal's structure, such as a division, an absolute value, or a norm.
- You build a `calc` chain in measure theory, where `simp` often rewrites norms and integrability.

After any `simp`, check the goal before you start `calc`.

## Canonical forms in calc chains

Start from the canonical form `simp` produces:

```lean
-- ❌ WRONG: Non-canonical form
calc |(1/(m:ℝ)) * ∑...|  -- simp will convert to (m:ℝ)⁻¹

-- ✅ CORRECT: Canonical form
calc (m:ℝ)⁻¹ * |∑...|    -- matches what simp produces
```

Canonical forms matter for three reasons:

- **Type matching:** `Integrable.of_bound` and similar lemmas expect canonical forms.
- **Consistency:** every proof uses the same notation.
- **No simp loops:** a non-canonical form might get simplified again and again.

Use these canonical forms:

- Division: `(m:ℝ)⁻¹`, not `1/(m:ℝ)` or `↑m⁻¹`.
- Coercion: `(m:ℝ)`, not `↑m`, when the coercion is explicit.
- Norms: `|x|`, not `‖x‖`, after `Real.norm_eq_abs`.

## Common calc patterns

### Triangle inequality chains

This chain bounds `|f ω - h ω|` through an intermediate `g ω`:

```lean
-- Common pattern for |a - c| ≤ |a - b| + |b - c|
intro ω  -- Use intro, not filter_upwards for simple pointwise
calc |f ω - h ω|
    _ = |f ω - g ω + (g ω - h ω)| := by ring_nf
  _ ≤ |f ω - g ω| + |g ω - h ω| := abs_add_le _ _
  _ ≤ ...
```

### Sum bound chains

This chain bounds a scaled sum term by term:

```lean
-- Pattern for bounding |(m:ℝ)⁻¹ * ∑ k, f k|
filter_upwards with ω; simp [Real.norm_eq_abs]
calc (m:ℝ)⁻¹ * |∑ k : Fin m, f k|
    _ ≤ (m:ℝ)⁻¹ * ∑ k : Fin m, |f k| := by
      gcongr; exact Finset.abs_sum_le_sum_abs _ _
  _ ≤ (m:ℝ)⁻¹ * ∑ k : Fin m, bound k := by
      gcongr with k; exact individual_bound k
  _ = ... := by ring
```

### `gcongr` in calc

`gcongr` closes monotone steps in a `calc` chain:

```lean
calc (m:ℝ)⁻¹ * |∑ k, f k|
    _ ≤ (m:ℝ)⁻¹ * ∑ k, |f k| := by gcongr; exact sum_bound
  _ ≤ (m:ℝ)⁻¹ * (m * C) := by gcongr; exact term_bound
```

## Patterns to avoid

### Redundant simp steps in calc

Don't repeat by hand what `simp` already did:

```lean
-- ❌ BAD
simp [Real.norm_eq_abs]
calc |(1/(m:ℝ)) * ∑...|
    = |(m:ℝ)⁻¹ * ∑...| := by rw [one_div]  -- simp already did this!
  _ = (m:ℝ)⁻¹ * |∑...| := by rw [abs_mul, abs_of_pos]; positivity  -- and this!

-- ✅ GOOD
simp [Real.norm_eq_abs]  -- Do simplifications once
calc (m:ℝ)⁻¹ * |∑...|   -- Start from result
  _ ≤ ...                -- Focus on actual reasoning
```

### Rewrites that undo simp

If `calc` keeps failing, don't force it with rewrites that undo `simp`:

```lean
-- ❌ BAD: Adding rw to "fix" simp's transformations
simp [Real.norm_eq_abs]
calc |(1/(m:ℝ)) * ∑...|
    = ... := by rw [← one_div, ← Real.norm_eq_abs]; simp  -- fighting simp!

-- ✅ GOOD: Work with simp's transformations
simp [Real.norm_eq_abs]
calc (m:ℝ)⁻¹ * |∑...|  -- Accept simp's result
  _ ≤ ...
```

### Mixed simplified and unsimplified forms

Use one notation within a `calc` chain:

```lean
-- ❌ BAD: mixing 1/(m:ℝ) and (m:ℝ)⁻¹
calc (m:ℝ)⁻¹ * |∑...|
    _ ≤ 1/(m:ℝ) * bound := ...  -- inconsistent notation!

-- ✅ GOOD: consistent notation
calc (m:ℝ)⁻¹ * |∑...|
    _ ≤ (m:ℝ)⁻¹ * bound := ...
```
