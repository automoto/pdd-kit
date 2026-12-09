# Proof golfing patterns

Use this reference when you shorten or simplify a Lean 4 proof that already compiles. It explains each golfing
pattern with an example, in priority order. For the quick-reference table, the safety rules, and the workflow,
see [proof golfing](proof-golfing.md).

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

## Contents

- [Tactic complexity ladder](#tactic-complexity-ladder)
- [High-priority patterns](#high-priority-patterns)
- [Conditional patterns](#conditional-patterns)
- [Medium-priority patterns](#medium-priority-patterns)
- [Lower-priority patterns](#lower-priority-patterns)
- [Documentation quality patterns](#documentation-quality-patterns)

---

## Tactic complexity ladder

Heuristic for judging inference burden and readability (not a measured performance ordering — we use the tactic identity as a proxy, not benchmarks):

`rfl`/`exact` < `rw`/`apply` < `simp only` < `simpa`/`rwa` < broad `simp`/`decide`/`omega`/`grind`

This ladder feeds the golf scoring order: correctness → directness → inference burden → perf/determinism → length. A transform that moves UP the ladder requires more than a 1-line win. A transform that moves DOWN is preferred even if it doesn't save lines. Length remains a core golf goal — but a tiebreaker among acceptable proofs.

Separately, **performance wins** come from narrowing `simp` to `simp only`, using direct lemmas over automation, and avoiding search-heavy tactics in coercion-heavy goals — these are always worth pursuing regardless of line count. **Exception:** terminal `simp` → `simp only` is a style split (some prefer terminal `simp` for resilience to simp-set changes — the converse of the [FlexibleLinter](https://leanprover-community.github.io/mathlib4_docs/Mathlib/Tactic/Linter/FlexibleLinter.html) concern). Requires user confirmation.

---

## High-priority patterns

### Pattern -1: Linter-guided simp cleanup (performance)

The following example shows the change:

```lean
-- Before (linter warns: unused)
simp only [decide_eq_false_iff_not, decide_eq_true_eq]
-- After
simp only [decide_eq_true_eq]
```

Remove unused `simp` arguments flagged by linter. Zero risk (compiler-verified), faster elaboration. Note: this is about removing unused lemma arguments from `simp only [...]` calls, not about narrowing `simp` → `simp only` (see terminal `simp only` caveat in the ladder above).

### Pattern 0: `by rfl` → `rfl` (directness)

The following example shows the change:

```lean
-- Before
theorem tiling_count : allTilings.length = 11 := by rfl
-- After
theorem tiling_count : allTilings.length = 11 := rfl

-- Before
theorem count : a = 9 ∧ b = 2 := by constructor <;> rfl
-- After
theorem count : a = 9 ∧ b = 2 := ⟨rfl, rfl⟩
```

Term mode for definitional equalities. Use `⟨_, _⟩` instead of `constructor <;> rfl`. Zero risk.

### Pattern 2: `ext + rfl` → `rfl`

The following example shows the change:

```lean
-- Before
have h : f = g := by ext x; rfl
-- After
have h : f = g := rfl
```

When terms are definitionally equal, `rfl` suffices. Low risk - test with build, revert if fails.

### Pattern 2B: Eta-reduction (simplicity)

The following example shows the change:

```lean
-- Before
eq_empty_iff_forall_notMem.mpr (fun x hx ↦ hU_sub_int hx)
-- After
eq_empty_iff_forall_notMem.mpr hU_sub_int
```

Pattern: `fun x ↦ f x` is `f`. Zero risk.

### Pattern 2C: Direct `.mpr`/`.mp` (directness)

The following example shows the change:

```lean
-- Before
have h : U.Nonempty := by rwa [nonempty_iff_ne_empty]
-- After
have h : U.Nonempty := nonempty_iff_ne_empty.mpr h_ne
```

When `rwa` does trivial work, use direct term application. Zero risk.

### Pattern 2D: `intro-dsimp-exact` → lambda (directness)

The following example shows the change:

```lean
-- Before
have h : ∀ i : Fin m, p (ι i) := by intro i; dsimp [p, ι]; exact i.isLt
-- After
have h : ∀ i : Fin m, p (ι i) := fun i ↦ i.isLt
```

Convert `intro x; dsimp; exact term` to direct lambda. 75% reduction.

### Pattern 3: let+have+exact inline (conciseness)

The following example shows the change:

```lean
-- Before
lemma foo := by
  let k' := fun i ↦ (k i).val
  have hk' : StrictMono k' := by ...
  exact hX m k' hk'
-- After
lemma foo := by exact hX m (fun i ↦ (k i).val) (fun i j hij ↦ ...)
```

**⚠️ HIGH RISK:** 60-80% reduction but 93% false positive rate! MUST verify let used ≤2 times.

### Pattern 3A: Single-use `have` inline (clarity)

The following example shows the change:

```lean
-- Before
have h_meas : Measurable f := by fun_prop
rw [← Measure.map_map hproj h_meas]
-- After
rw [← Measure.map_map hproj (by fun_prop)]
```

Inline `have` used once if term < 40 chars and no semantic value. 30-50% reduction.

### Pattern 3B: Remove `by exact` wrapper (directness)

The following example shows the change:

```lean
-- Before
have hζ_compProd : ... := by exact compProd_map_condDistrib hξ.aemeasurable
-- After
have hζ_compProd : ... := compProd_map_condDistrib hξ.aemeasurable
```

`by exact foo` is redundant - use term mode directly. Zero risk.

### Pattern 3C: Dot notation for constructors (conciseness)

The following example shows the change:

```lean
-- Before
apply EventuallyEq.mul hIH
exact EventuallyEq.rfl
-- After
exact hIH.mul .rfl
```

Use `.rfl`, `.symm`, `.trans` instead of full constructor names. Zero risk.

### Pattern 3D: Calc blocks → `.trans` chains (conciseness)

The following example shows the change:

```lean
-- Before
calc ∫ ω, ... = ... := step1 _ = ... := step2
-- After
(step1.trans step2).symm
```

When calc chains are short (2-3 steps), `.trans` chains can be more concise. Low risk.

### Pattern 3E: Inline `show` in rewrites (conciseness)

The following example shows the change:

```lean
-- Before (3 lines)
have h1 : (m + m) / 2 = m := by omega
rw [h1]
-- After (1 line)
rw [show (m + m) / 2 = m by omega, ...]
```

Combine `have` + `rw` into `rw [show ... by ...]`. 50-70% reduction for short proofs.

### Pattern 3F: Transport operator ▸ (conciseness)

The following example shows the change:

```lean
-- Before
theorem count : ValidData.card = 11 := by rw [h_eq, all_card]
-- After
theorem count : ValidData.card = 11 := h_eq ▸ all_card
```

Pattern: `(eq : a = b) ▸ (proof_of_P_b) : P_a`. Zero risk.

### Pattern 3G: Exact-collapse — apply/exact chains

The pattern has three families. In the first, `apply` and `exact` become a direct application:

```lean
-- Before (3 lines)
apply mul_lt_mul_of_pos_right
· exact h_bound
· exact h_pos
-- After (1 line)
exact mul_lt_mul_of_pos_right h_bound h_pos
```

In the second, chained `apply` calls become a nested term with dot notation:

```lean
-- Before (5 lines)
apply HasDerivAt.div
· apply HasDerivAt.mul
  · exact hf.hasDerivAt
  · exact hg.hasDerivAt
· exact hden.hasDerivAt
· exact hx
-- After (1 line)
exact hf.hasDerivAt.mul hg.hasDerivAt |>.div hden.hasDerivAt hx
```

In the third, `apply`, `intro`, and `exact` become a lambda or an eta-reduced term:

```lean
-- Before (3 lines)
apply Continuous.comp
· exact continuous_neg
· intro x; exact hf x
-- After (1 line)
exact continuous_neg.comp hf
```

Typically 30–60% reduction. Low risk (same proof terms, reorganized).

Find and apply the collapses this way:

- **Anchors:** 2–7 tactic lines, starts with `apply`, contains `exact` on branches. Skip `calc`, `cases`/`induction`/`match` (multi-goal), blocks with `simp`/`omega`/`decide`/`norm_num` (non-collapsible), semicolon-heavy (>3), blocks with `have`/`refine` (too complex to collapse mechanically). `constructor`+`exact`+`exact` is already an instant win, handled separately.
- **Mechanical pass** (≤30 anchors/file): Construct collapsed `exact` from tactic structure → verify with `lean_multi_attempt` + `lean_diagnostic_messages` baseline check.
- **Exploratory pass** (when `--search≠off`): Build candidate `exact` terms from three sources: (1) chain lemmas with different argument order or dot notation, (2) local hypotheses that unify with the goal, (3) known dot-notation rewrites (`.comp`, `.trans`, `.symm`, `.mul`, etc.). Test via `lean_multi_attempt`.
- **Regression gate:** Every accepted collapse must pass `lean_diagnostic_messages` baseline check — no new diagnostics, no sorry increase. Compiling in `lean_multi_attempt` isn't enough.
- **Reject heuristics:**
  - Reject if collapse introduces `simpa`/`rwa` from a direct explicit proof (moves up the tactic complexity ladder)
  - Reject if collapsed term length > ~80 chars
  - Reject if dot-chain depth > 2
  - Reject if it removes meaningful intermediate names (named `have` with semantic value)
  - Reject if it only saves 1 line and raises inference burden
- **Processing order:** Bottom-up to avoid line drift.
- **Budget:** Mechanical ≤30 anchors/file. Exploratory per-anchor ≤2 probes, per-file: `quick` ≤5 probes/30s, `full` ≤15 probes/60s (shared with lemma replacement).

### Pattern 7A: `simpa using` → `exact` (directness)

The following example shows the change:

```lean
-- Before
simpa using h
-- After
exact h
```

When `simpa` does no simplification, prefer `exact` — it is lower on the tactic complexity ladder and makes intent explicit. Zero risk.

---

## Conditional patterns

Patterns that improve code only in specific contexts. Apply only when the scoring order clearly favors the replacement.

### Pattern 1: `rw; exact` → `rwa` (conditional)

The following example shows the change:

```lean
-- Before
rw [h1, h2] at h; exact h
-- After
rwa [h1, h2] at h
```

**Conditional:** `rwa` is a standard mathlib idiom, but as a golfing transform it moves UP the tactic complexity ladder (`rw`+`exact` → `rwa`). Only apply when `rwa` genuinely deletes surrounding boilerplate (extra `simp`/`change` blocks), not as a default 1-line compression. See golf.md `simpa`/`rwa` direction rule.

### Pattern 2A: `rw; simp_rw` → `rw; simpa` (conditional)

The following example shows the change:

```lean
-- Before
have h := this.interior_compl
rw [compl_iInter] at h
simp_rw [compl_compl] at h
exact h
-- After
have h := this.interior_compl
rw [compl_iInter] at h
simpa [compl_compl] using h
```

**Conditional:** `simpa using` is only a win when it deletes surrounding boilerplate (an extra `rw`, `change`, or `simp` block). Never replace `exact t` with `simpa using t` unless `exact t` fails. In coercion-heavy or subtype-heavy proofs, test `exact` first; only fall back to `simpa using` if transport is actually needed. `simp` has no `using` clause. Use `simpa using` to simplify both the supplied expression's type and the goal.

---

## Medium-priority patterns

### Pattern 4: Redundant `ext` before `simp` (simplicity)

The following example shows the change:

```lean
-- Before
have h : (⟨i.val, ...⟩ : Fin n) = ι i := by apply Fin.ext; simp [ι]
-- After
have h : (⟨i.val, ...⟩ : Fin n) = ι i := by simp [ι]
```

In this example, one side is a constructor application. `simp` uses the constructor's equality rules.

### Pattern 5: `congr; ext; rw` → `simp only` (simplicity)

The following example shows the change:

```lean
-- Before
lemma foo : Measure.map ... := by congr 1; ext ω i; rw [h]
-- After
lemma foo : Measure.map ... := by simp only [h]
```

`simp only [h]` works here because rewriting with `h` makes the two sides equal. **Caveat:** If `simp only` would be terminal (closing the goal), this is subject to the terminal `simp only` style split — ask for user confirmation in interactive mode, skip in non-interactive unless project already uses terminal `simp only` nearby.

### Pattern 5A: Remove redundant `show` wrappers (simplicity)

The following example shows the change:

```lean
-- Before
rw [show X = Y by simp, other]; simp [...]
-- After
simp [...]
```

Remove `show X by simp` wrappers when simp handles the equality directly. 50-75% reduction.

### Pattern 5B: Convert-based helper inlining (directness)

The following example shows the change:

```lean
-- Before
have hfun : f = g := by ext x; simp [...]
simpa [hfun] using main_proof
-- After
convert main_proof using 2; ext x; simp [...]
```

Inline helper equality used once with `convert ... using N`. 30-40% reduction.

### Pattern 5C: Inline single-use definitions (clarity)

The following example shows the change:

```lean
-- Before
def allData := allTilings.map Tiling.data
def All := allData.toFinset
-- After
def All := (allTilings.map Tiling.data).toFinset
```

Inline definitions used exactly once. 3-4 lines saved.

### Pattern 6: Smart `ext` (simplicity)

The following example shows the change:

```lean
-- Before
apply Subtype.ext; apply Fin.ext; simp [ι]
-- After
ext; simp [ι]
```

`ext` handles multiple nested extensionality layers automatically. 50% reduction.

### Pattern 7: `simp` closes goals directly (simplicity)

The following example shows the change:

```lean
-- Before
have h : a < b := by simp [defs]; exact lemma
-- After
have h : a < b := by simp [defs]
```

Skip explicit `exact` when simp makes goal trivial. 67% reduction.

---

## Lower-priority patterns

### Pattern 7B: Unused lambda variable cleanup (quality)

The following example shows the change:

```lean
-- Before (linter warns)
fun i j hij ↦ proof_not_using_i_or_j
-- After
fun _ _ hij ↦ proof_not_using_i_or_j
```

Replace unused lambda parameters with `_`. Zero risk.

### Pattern 7C: calc with rfl for definitions (performance)

The following example shows the change:

```lean
calc (f b - f a) * g'
    = Δf * g' := rfl
  _ = Δg * f' := by simpa [Δf, Δg, ...] using h
  _ = (g b - g a) * f' := rfl
```

Use `rfl` for definitional unfolding steps - faster than proof search.

### Pattern 7D: refine with ?_ (clarity)

The following example shows the change:

```lean
-- Before
have eq : ... := by ...
exact ⟨c, hc, f', g', hf', hg', eq⟩
-- After
refine ⟨c, hc, f', g', hf', hg', ?_⟩
calc ... -- proof inline
```

Use `refine ... ?_` for term construction with one remaining proof.

### Pattern 7E: Named arguments in obtain (safety)

The following example shows the change:

```lean
-- Before (type error!)
obtain ⟨c, hc, h⟩ := lemma hab hfc (toHasDerivAt hfd) ...
-- After (self-documenting)
obtain ⟨c, hc, h⟩ := lemma (f := f) (hab := hab) (hfc := hfc) ...
```

Use named arguments for complex `obtain` with implicit parameters.

### Pattern 8: have-calc inline (clarity)

The following example shows the change:

```lean
-- Before
have h : sqrt x < sqrt y := Real.sqrt_lt_sqrt hn hlt
calc sqrt x < sqrt y := h
-- After
calc sqrt x < sqrt y := Real.sqrt_lt_sqrt hn hlt
```

Inline `have` used once in calc if term < 40 chars.

### Pattern 9: Inline constructor branches (conciseness)

The following example shows the change:

```lean
-- Before
constructor; · intro k hk; exact hX m k hk; · intro ν hν; have h := ...; exact h.symm
-- After
constructor; · intro k hk; exact hX m k hk; · intro ν hν; exact (...).symm
```

Inline simple constructor branches. 30-57% reduction.

### Pattern 10: Direct lemma over automation (simplicity)

The following example shows the change:

```lean
-- Before (fails!)
by omega  -- Error with Fin coercions
-- After (works!)
Nat.add_lt_add_left hij k
```

Use direct mathlib lemmas over automation when available.

### Pattern 11: Multi-pattern match (simplicity)

The following example shows the change:

```lean
-- Before (nested cases)
cases n with | zero => ... | succ n' => cases n' with ...
-- After (flat match)
match n with | 0 | 1 | 2 => omega | _+3 => rfl
```

Replace nested cases with flat match. ~7 lines saved.

### Pattern 12: Successor pattern (n+k) (clarity)

The following example shows the change:

```lean
-- Before (deeply nested)
cases i with | zero => ... | succ i' => cases i' with ...
-- After (direct offset)
match i with | 0 => omega | 1 | 2 => rfl | n+3 => [proof]
```

Use `| n+k =>` for "n ≥ k" range cases. ~25 lines saved.

### Pattern 13: Symmetric cases with `<;>` (conditional)

The following example shows the change:

```lean
-- Before (duplicate structure, literally identical bodies)
cases h with | inl => simp | inr => simp
-- After (single identical tactic on identical goals)
cases h <;> simp
```

**Conditional:** `<;>` is allowed only when applying a single identical tactic to literally identical goals (its intended purpose). Do not introduce `<;>` to compress non-identical branches. When counting savings, each `;`-separated tactic counts as its own line.

### Pattern 14: Inline omega (conciseness)

The following example shows the change:

```lean
-- Before
have : 2 < n + 3 := by omega
exact hzero _ this
-- After
exact hzero _ (by omega)
```

Inline trivial arithmetic with `by omega` when used once as argument.

### Pattern 15: match after ext (clarity)

The following example shows the change:

```lean
-- Before
ext n; cases n with | zero => ... | succ n' => cases n' with ...
-- After
ext n; match n with | 0 => exact ha0 | 1 => ... | n+2 => ...
```

Use `match` after `ext` instead of nested `cases`. ~3 lines saved.

---

## Documentation quality patterns

### Remove duplicate inline comments

The following example shows the change:

```lean
-- Before (with comprehensive docstring above)
/-- Computes measure by factoring through permutation... -/
calc Measure.map ...
    -- Factor as permutation composed with identity
    = ... := by rw [...]

-- After (the docstring alone explains it)
/-- Computes measure by factoring through permutation... -/
calc Measure.map ...
    = ... := by rw [...]
```

Apply it when a comprehensive docstring already explains the proof strategy. Don't apply it when the inline
comments give details the docstring doesn't.

---

Related: [proof golfing](proof-golfing.md), for the quick reference, the safety rules, and the workflow.
