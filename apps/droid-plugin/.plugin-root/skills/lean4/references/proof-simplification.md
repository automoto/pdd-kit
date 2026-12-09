# Proof simplification

Use this guide when a Lean 4 proof is too long or complex and you want a better *strategy*: a fundamentally
better approach, a Mathlib lemma that already does the work, or a reusable helper. For structural extraction,
see [proof refactoring](proof-refactoring.md); for tactic-level optimization, see [proof golfing](proof-golfing.md).

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

## Choose a simplification

Follow this tree from the proof's symptom to the section that fixes it:

```
Proof seems too long or complex
├─ Is it doing something "basic" in 20+ lines?
│   ├─ Search Mathlib: the lemma probably exists (→ Replace with Mathlib lemmas)
│   │   └─ Not found → State it in Mathlib-ready generality (→ Missing lemmas)
│   └─ Still hard → The definition might be fighting you (→ Definition problems)
├─ Same pattern appears 2+ times?
│   └─ Extract a helper in maximum generality (→ Extract a helper)
├─ Proof has a complex case split?
│   └─ Search for a congr, EqOn, or EventuallyEq approach (→ Congr lemmas)
├─ Proof manually threads through a definition?
│   └─ Search for a lemma about the definition (→ Replace with Mathlib lemmas)
└─ Proof is inherently complex, only long?
    └─ Use proof-refactoring.md instead
```

## Replace with Mathlib lemmas

This is the single highest-impact simplification. For how to search, see the [Mathlib guide](mathlib-guide.md)
and the [Lean language server tools](lean-lsp-tools-api.md).

### Patterns worth a search

The following table maps a hand-written proof pattern to the Mathlib lemmas to search for:

| Proof pattern | Mathlib lemmas to search |
|---------------|-----------|
| Continuity of piecewise function | `ContinuousOn.if`, `ContinuousOn.union_of_isClosed`, `LocallyFinite.continuousOn_iUnion` (→ [Congr lemmas](#congr-lemmas)) |
| Property of a function that equals another on a set | `ContinuousOn.congr`, `HasDerivWithinAt.congr_of_eventuallyEq`, `AEMeasurable.congr` for almost-everywhere equality (→ [Congr lemmas](#congr-lemmas)) |
| Floor/ceil equals specific value | `Nat.floor_eq_on_Ico`, `Int.floor_eq_iff` |
| Lipschitz/bound transfer | `LipschitzWith.dist_le_mul`, `LipschitzOnWith` |
| Filter membership | `Ioo_mem_nhdsGT`, `Ico_mem_nhdsGE`, `filter_upwards` |
| Set equality on interval | `Set.EqOn`, `Set.EqOn.eventuallyEq_nhdsWithin` (→ [Congr lemmas](#congr-lemmas)) |
| Finset induction over image/sum/card | `Finset.card_image_of_injective`, `Finset.sum_image`, `Finset.prod_image` (→ [Finset patterns](#finset-patterns)) |
| Two morphisms equal by manual pointwise unfolding | `MonoidHom.ext`, `RingHom.ext`, `LinearMap.ext`, `AlgHom.ext` (→ [Ext lemmas](#ext-lemmas)) |
| Monotonicity / sup-inf inequalities | `Monotone.comp`, `StrictMono.comp`, `sup_le_iff`, `le_inf_iff` (→ [Order and lattice patterns](#order-and-lattice-patterns)) |

## Congr lemmas

Replace a case split with a `congr`-style lemma where that's cleaner.

### Transfer through `Set.EqOn`

The following proof shows continuity by splitting cases on the endpoints and the interior:

```lean
intro t ht
rcases eq_or_lt_of_le ht.2 with rfl | h_lt
· -- Right endpoint: [10 lines]
· rcases eq_or_lt_of_le ht.1 with rfl | h_gt
  · -- Left endpoint: [8 lines]
  · -- Interior: [5 lines]
```

Instead, show that the function equals a known-continuous function on the set, and transfer continuity:

```lean
suffices h_eq : Set.EqOn f g s from (hg_cont.congr h_eq)
intro t ht
-- Unified proof (often much shorter)
```

`ContinuousOn.congr` takes `ContinuousOn f s` and `EqOn g f s` to give `ContinuousOn g s`. Direction matters: `EqOn` goes from the *new* function to the *known-continuous* function.

### Transfer through `EventuallyEq`

When you differentiate a complex function by hand, unfolding and assembling it, show instead that it
eventually agrees with a known-differentiable function:

```lean
have h_eq : f =ᶠ[nhdsWithin t s] g := by
  filter_upwards [some_neighborhood_lemma] with x hx
  exact function_agrees_on_interval x hx
exact h_deriv_g.congr_of_eventuallyEq h_eq h_val
```

### When congr lemmas help

A congr lemma helps in any of these cases:

- The function is defined piecewise but equals something simpler on each piece.
- You need continuity, differentiability, or measurability of a complex function.
- The complex function agrees with a simple one on the relevant set.
- The case splits match definitions rather than mathematical content.

## Finset patterns

Replace Finset induction with a direct combinatorial lemma when the inductive step is mostly `simp` with
`insert`, `erase`, or `mem_image`. The following proof runs a manual induction with mechanical bookkeeping:

```lean
apply Finset.induction_on s
· simp
· intro a s ha ih
  rw [Finset.image_insert, Finset.card_insert_of_notMem]
  simp only [Finset.mem_image, not_exists] at ha ⊢
  constructor
  · intro h; exact absurd (hinj.eq_iff.mp h) (ha _ rfl)
  · rw [ih]
  -- ... more insert/erase/mem_image reasoning
```

One lemma replaces it:

```lean
exact Finset.card_image_of_injective s hinj
-- or: Finset.sum_image fun x _ y _ h ↦ hinj h
-- or: Finset.prod_image ...
```

Mathlib has pre-packaged lemmas for `card`, `sum`, `prod`, `sup`, and `inf` over `Finset.image`. If the induction step is mechanical bookkeeping, the lemma almost certainly exists.

## Ext lemmas

Replace manual pointwise unfolding of morphism equality with `ext` lemmas. This applies when a proof coerces
to bare functions and unfolds with chains of `map_add`, `map_mul`, and `map_one`. The following proof unfolds
two ring homomorphisms pointwise to show they're equal:

```lean
show (f.comp g : R →+* S) = h
apply DFunLike.ext
intro x
simp only [RingHom.comp_apply]
-- unfold (f ∘ g)(x) and h(x), then rewrite with map_* lemmas:
rw [map_add, map_mul, map_one]
-- ... repeat for each generator / case
```

`ext` replaces it:

```lean
ext x <;> simp
-- or when simp needs guidance:
-- exact RingHom.ext fun x ↦ by simp [h_comm]
```

`MonoidHom.ext`, `RingHom.ext`, `LinearMap.ext`, and `AlgHom.ext` reduce morphism equality to pointwise equality with the correct coercion context. Combined with `simp`, this eliminates manual `DFunLike.ext` + `map_*` chains.

## Order and lattice patterns

Replace manual monotonicity threading and `sup` or `inf` splitting with compositional lemmas.

### Monotone composition

The following proof threads monotonicity through a composition by hand:

```lean
intro a b hab
apply hg
apply hf
exact hab
-- or for deeper compositions:
intro a b hab
have h1 := hf hab
have h2 := hg h1
have h3 := hk h2
exact h3
```

Composition lemmas replace it:

```lean
exact hg.comp hf
-- deeper: exact (hk.comp hg).comp hf
```

`Monotone.comp`, `StrictMono.comp`, and `Antitone.comp` handle any composition depth.

### Lattice sup and inf splitting

The following proof splits a `sup_le` goal by hand:

```lean
refine sup_le ?_ ?_
· -- show a ≤ c
  calc a ≤ b := h₁
       _ ≤ c := h₂
· -- show a' ≤ c
  calc a' ≤ b' := h₃
        _ ≤ c  := h₄
```

One term replaces it:

```lean
exact sup_le_iff.mpr ⟨h₁.trans h₂, h₃.trans h₄⟩
-- or: exact le_inf h_left h_right
-- these compose: sup_le_sup h₁ h₂
```

`sup_le_iff`, `le_inf_iff`, `sup_le_sup`, and `le_inf` handle lattice plumbing.

## Extract a helper

Extract a repeated proof pattern as a standalone lemma: the same `rw` or `simp` chain two or more times, the
same `nlinarith` structure, or the same definitional unfolding. Extract it in these steps:

1. **Find the common core:** the mathematical fact each copy proves.
2. **State it as a standalone lemma** with the most general hypotheses.
3. **Name it after what it proves,** not where it's used.
4. **Place it before its first use.**

### Generalize the helper

When you extract a helper, ask these questions:

- **Weaker hypotheses?** Can `=` become `≤`? Can `Fin n` become `ℕ`?
- **Fewer assumptions?** Does the proof actually use all hypotheses?
- **More general types?** Can you replace `ℝ` with a type that has `[Field α]`, `[LinearOrder α]`, and `[IsStrictOrderedRing α]`?
- **Mathlib-ready?** Would this be useful in Mathlib? If so, state it in Mathlib conventions (see [Mathlib style](mathlib-style.md)).

## Missing lemmas

Sometimes the right lemma doesn't exist in Mathlib. The signs: 20 or more lines to prove something "obvious",
the same proof repeated across projects, only basic library infrastructure needed, and a natural place for it
in an existing module. When you see them, take these steps:

1. State the lemma in maximum generality, with the most general typeclasses.
2. Follow Mathlib's naming conventions (see [Mathlib style](mathlib-style.md)).
3. Use a `private` version locally for now.
4. Note it in the refactoring report as a possible contribution.

## Definition problems

Sometimes the proof is hard because the definition is fighting you. The signs: every proof starts with
`unfold myDef; simp`, every lemma repeats the same definitional unfolding, and arithmetic dominates because of
discretization. When you see them, take these steps:

1. **Build the API:** prove the key properties as standalone lemmas.
2. **Consider an alternative definition:** an equivalent one might be easier to work with.
3. **Add `simp` lemmas** for the key equalities, so proofs don't need manual unfolding.

## Audit a whole file

When you analyze a whole file, look for these:

- **Repeated tactic sequences:** the same `rw` or `simp` chain two or more times. Extract a helper.
- **Proof lengths:** more than 30 lines for a "basic" fact. Search Mathlib; more than 60 lines is a strong
  candidate.
- **Hand-rolled basics:** continuity proofs without `fun_prop`, derivatives without `HasDerivAt` chains, and
  arithmetic without `omega`, `positivity`, or `norm_num`.
- **Overly specific hypotheses:** can `=` become `≤`? Can `[NormedSpace ℝ E]` become `[Module ℝ E]`?
- **API coverage:** does every proof unfold a definition directly? Intermediate API lemmas might help.

## See also

- [Proof refactoring](proof-refactoring.md): structural refactoring that breaks proofs into helpers.
- [Proof golfing](proof-golfing.md): tactic-level optimization.
- [Mathlib guide](mathlib-guide.md): how to search Mathlib.
- [Mathlib style](mathlib-style.md): naming conventions for possible Mathlib contributions.
