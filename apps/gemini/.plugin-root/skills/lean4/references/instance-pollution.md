# Instance pollution in Lean 4

Use this guide when Lean picks the wrong instance of a typeclass because a newer local of the same class is in
scope, for example a sub-σ-algebra beside the ambient `MeasurableSpace Ω`. It shows the fix, explains the cause,
compares the solutions, and lists the common mistakes.

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

## Fix it quickly

Take these steps in order:

1. **Name the ambient instance in the declaration:** `[m0 : MeasurableSpace Ω]`. When the signature isn't yours to
   change, recover it with `let m0 : MeasurableSpace Ω := ‹MeasurableSpace Ω›` as the first line: `‹…›` picks the
   currently selected local instance, so do it before any other `MeasurableSpace Ω` local exists.
2. **Use `@` for ambient facts:** `@Measurable Ω β m0 _ Z`.
3. **Then define the sub-σ-algebras:** `let mSub := MeasurableSpace.comap Z mβ`. `comap` pulls the **codomain**
   structure (`mβ : MeasurableSpace β` for `Z : Ω → β`) back along `Z`; the ambient `m0 : MeasurableSpace Ω` is the
   wrong type there.
4. **Introduce class-typed locals only after the ambient facts are pinned.** A `set` or `let` of a
   `MeasurableSpace Ω` is fine once `m0` is named and ambient facts use `@`: the problem is the order, not the
   keyword.

A value elaborated earlier never changes. What changes is which instance *later* elaboration picks, once a newer
class-typed local exists. If you hit mysterious type mismatches, read [The problem](#the-problem).

---

## The problem

When several instances of the same typeclass are in scope (several `MeasurableSpace Ω`, `MetricSpace α`, or
`LinearOrder β` instances), Lean's elaborator prefers **recently defined local constants** to the ambient
typeclass instance. It happens in situations like these:

- Sub-σ-algebras in measure theory (`MeasurableSpace`).
- Different metrics on the same space (`Metric`, `PseudoMetricSpace`).
- Alternative orderings (`Preorder`, `PartialOrder`, `LinearOrder`).
- Custom group structures (`Group`, `AddGroup`).

This guide's examples use `MeasurableSpace Ω`, but the patterns apply to any typeclass.

### Example

In the following proof, `hB.preimage hZ` elaborates against `mSub` instead of `inst`:

```lean
theorem my_theorem (Ω β : Type*) [inst : MeasurableSpace Ω] [MeasurableSpace β]
    (Z : Ω → β) (hZ : Measurable Z) (B : Set β) (hB : MeasurableSet B) : ... := by

  let mSub : MeasurableSpace Ω := MeasurableSpace.comap Z inferInstance

  -- ❌ ERROR: Lean picks mSub instead of inst!
  have hBpre : MeasurableSet (Z ⁻¹' B) := hB.preimage hZ
  --           ^^^^^^^^^^^^^^^^^^^^^^^^^^^
  -- Elaborates to: @MeasurableSet Ω mSub (Z ⁻¹' B)
  -- But hZ has type: @Measurable Ω β inst _ Z
  -- Type mismatch!
```

The cause: `let mSub : MeasurableSpace Ω := ...` creates a new local constant that shadows the ambient instance
for elaboration.

---

## What doesn't work

### `abbrev` in a theorem body

`abbrev` is a command, not a tactic:

```lean
theorem test : ... := by
  abbrev m0 := inferInstance  -- A command, not a tactic: the proof ends with unsolved goals.
```

`abbrev` is a top-level command only, so a proof can't use it.

### `abbrev` at top level, then a `let` binding

Binding the `abbrev` with `let` brings the pollution back:

```lean
abbrev mSub_def (Ω β : Type*) ... := MeasurableSpace.comap ...

theorem test : ... := by
  let mSub := mSub_def Ω β ...
  -- ❌ Still creates pollution! The `let` binding is the problem
```

Even when the right side is an `abbrev`, the `let` binding creates a local constant that pollutes instance
inference.

### `set` instead of `let`

`set` behaves the same way:

```lean
theorem test : ... := by
  set mSub : MeasurableSpace Ω := ...
  -- ❌ Same problem as `let`
```

`set` also creates a local constant.

---

## Solutions that work

### Solution 1: Don't create local bindings

Use this solution when you reference the sub-σ-algebra only a few times. Write the expression out where you need
it:

```lean
theorem test (Ω β : Type*) [MeasurableSpace Ω] [MeasurableSpace β]
    (Z : Ω → β) (hZ : Measurable Z) (B : Set β) (hB : MeasurableSet B) : ... := by

  -- ✅ No local constant = no pollution
  have hBpre : MeasurableSet (Z ⁻¹' B) := hB.preimage hZ

  -- If you need to reference the sub-σ-algebra, write it out:
  have : (MeasurableSpace.comap Z inferInstance) ≤ (inferInstance : MeasurableSpace Ω) := by
    -- proof
```

It's simple, avoids pollution, and works in every context. It gets verbose when you reference the sub-σ-algebra
many times, and long expressions are harder to read.

---

### Solution 2: Pin the ambient instance and use `@` (recommended)

Use this solution by default. Name the ambient instance, prove every ambient fact with `@` first, and only then
define the local instances:

```lean
theorem test (Ω β : Type*) [m0 : MeasurableSpace Ω] [mβ : MeasurableSpace β]
    (Z : Ω → β) (hZ : Measurable Z) (B : Set β) (hB : MeasurableSet B) : ... := by

  -- ✅ STEP 0: the ambient instance has a NAME (`m0`) from the binder list.
  -- Recovery only when the signature is not yours to change:
  --   let m0 : MeasurableSpace Ω := ‹MeasurableSpace Ω›

  -- ✅ STEP 1: Do ALL ambient work using m0 explicitly with @
  -- `m0` is a parameter, not a `let`: `hZ` already has this type (`simpa [m0]`
  -- would be rejected — "Variable `m0` is not a proposition or let-declaration")
  have hZ_m0 : @Measurable Ω β m0 _ Z := hZ
  have hBpre : @MeasurableSet Ω m0 (Z ⁻¹' B) := hB.preimage hZ_m0
  have hCpre : @MeasurableSet Ω m0 (W ⁻¹' C) := hC.preimage hW_m0
  -- ... all other ambient facts

  -- ✅ STEP 2: NOW define local instances (safe!). `comap Z m` takes the
  -- CODOMAIN structure `m : MeasurableSpace β`, not the ambient m0.
  let mSub : MeasurableSpace Ω := MeasurableSpace.comap Z mβ

  -- ✅ STEP 3: Work with mSub
  have : @MeasurableSet Ω mSub s := ...
```

It's robust to pollution from outer scopes, gives explicit control over which instance is used, and works even
when parent scopes hold conflicting instances. It needs `@` notation for ambient facts, so it's more verbose than
the naive approach.

Doing the ambient work first isn't enough on its own: if *any* outer scope has `let mOther : MeasurableSpace Ω`,
your ambient work picks it unless you pin `m0` and use `@`. Without the pin, Lean picks the wrong instance here:

```lean
have hBpre : MeasurableSet (Z ⁻¹' B) := ...  -- ❌ Picks wrong instance!
```
Lean picks a recently defined instance from *any* scope, outer scopes included, rather than the ambient
typeclass instance.

### Keep three versions of key facts for performance

Even with `m0` pinned and `@` notation, a Mathlib lemma that infers instances can **time out** on expensive type
unification (more than 500,000 heartbeats). It happens when you hold `@MeasurableSet Ω m0 (Z ⁻¹' B)` but call a
Mathlib lemma that expects the ambient instance: Lean spends a long time reconciling `m0` with the inferred
instance. Keep three versions of each key fact instead:

```lean
theorem test : ... := by
  -- ✅ Tier 1: Pin the ambient instance
  let m0 : MeasurableSpace Ω := ‹MeasurableSpace Ω›

  -- ✅ Tier 2: m0 versions (for explicit @ notation)
  have hZ_m0 : @Measurable Ω β m0 _ Z := by simpa [m0] using hZ
  have hBpre_m0 : @MeasurableSet Ω m0 (Z ⁻¹' B) := hB.preimage hZ_m0
  have hCpre_m0 : @MeasurableSet Ω m0 (W ⁻¹' C) := hC.preimage hW_m0

  -- ✅ Tier 3: Ambient versions (for mathlib lemmas that infer instances)
  have hBpre : MeasurableSet (Z ⁻¹' B) := by simpa [m0] using hBpre_m0
  have hCpre : MeasurableSet (W ⁻¹' C) := by simpa [m0] using hCpre_m0

  -- Use the right version for each context:
  have integral1 := integral_indicator hBpre ...  -- Uses ambient version
  have explicit : @MeasurableSet Ω m0 s := ...    -- Uses m0 version
```

Use each version where it fits:

- **The `_m0` versions** where you need explicit `@` annotations or work with sub-instances.
- **The ambient versions** where you call Mathlib lemmas that infer instances (`integral_indicator`,
  `setIntegral_condExp`, and so on).
- **`simpa [m0] using ...`** to convert between them.

This works for three reasons:

1. **Definitional equality:** `m0 := ‹MeasurableSpace Ω›` makes `m0` definitionally equal to the ambient instance.
2. **Cheap conversion:** `simpa [m0]` unfolds the definition quickly, without expensive unification.
3. **No unification:** Mathlib lemmas get facts with the instance they expect, so no search is needed.

Before the change, unification took more than 500,000 heartbeats and timed out; with the three versions, the
proof compiled within normal limits. Use the pattern in any of these cases:

- Several instances are in scope (for example `m0`, `mW`, and `mZW`).
- You call Mathlib lemmas that infer instances.
- Type checking times out.

---

### Solution 3: Force the instance with `@` everywhere

Use this fallback when you can't pin `m0` at the start, for example when an outer scope you can't change defines
the instances. Name the ambient instance in the signature and force it with `@`:

```lean
theorem test (Ω β : Type*) [inst : MeasurableSpace Ω] [MeasurableSpace β]
    (Z : Ω → β) (hZ : Measurable Z) (B : Set β) (hB : MeasurableSet B) : ... := by

  let mSub : MeasurableSpace Ω := MeasurableSpace.comap Z inferInstance

  -- ✅ Force ambient instance with @ notation
  have hBpre : @MeasurableSet Ω inst (Z ⁻¹' B) :=
    hB.preimage hZ  -- Type annotation on result is enough!

  -- For more complex cases, may need @ everywhere:
  have complex : @MeasurableSet Ω inst someset :=
    @MeasurableSet.inter Ω inst s1 s2 hs1 hs2
```

It gives precise control and works when the other solutions don't. It's verbose and error-prone, since it's easy
to forget an `@`, and intermediate terms might need type annotations.

A conversion helper moves a fact from one instance to another:

```lean
-- Create conversion helpers
have measurable_congr {m₁ m₂ : MeasurableSpace Ω} (hm : m₁ = m₂) {f : Ω → β} :
    @Measurable Ω β m₁ _ f ↔ @Measurable Ω β m₂ _ f := by simp [hm]

-- Use .mpr/.mp to convert facts
have hZ_sub : @Measurable Ω β mSub _ Z := (measurable_congr some_eq).mpr hZ
```

---

### Solution 4: Use `abbrev` at section level

Use this solution when several related theorems need the same sub-σ-algebras. Define it once in the section:

```lean
section MySection
  variable (Ω β : Type*) [MeasurableSpace Ω] [MeasurableSpace β]
  variable (Z : Ω → β) (hZ : Measurable Z)

  -- ✅ Define once at section level
  abbrev mSub : MeasurableSpace Ω := MeasurableSpace.comap Z inferInstance

  theorem theorem1 (B : Set β) (hB : MeasurableSet B) : ... := by
    -- Can reference mSub, but STILL do ambient work first!
    have hBpre : MeasurableSet (Z ⁻¹' B) := hB.preimage hZ  -- ✅ Works!
    -- ... rest of proof

  theorem theorem2 : ... := by
    -- mSub available here too
end MySection
```

It shares definitions across theorems with less repetition, and `abbrev` is definitionally transparent. It works
only at section or file level, never in the middle of a proof, and every theorem in the section shares its
variables.

Even with a section-level `abbrev`, do these in each theorem, because the `abbrev` only reduces repetition and
doesn't prevent pollution once a proof references it:

1. Pin the ambient instance: `let m0 : MeasurableSpace Ω := ‹MeasurableSpace Ω›`.
2. Use `@` notation for every ambient fact.

---

## Choose a solution

For new code, choose in this order:

1. **By default, use Solution 2** (pin the ambient instance and use `@`). It's the most robust to pollution from
   outer scopes, gives explicit control over instances, and works in nested contexts.
2. **If the alternative instance is rare, use Solution 1** (no local bindings). It's simpler: write the expression
   out where you need it.
3. **For shared definitions, use Solution 4** (section-level `abbrev`) when several theorems need the same
   alternative instance, and still pin and use `@` in each theorem.

To fix existing code, choose by what you can change:

1. **If you can add code at the start of the proof, use Solution 2.** Pin the ambient instance at the start with
   `let m0 : MeasurableSpace Ω := ‹MeasurableSpace Ω›`, and use `@` for every ambient fact.
2. **If you can't change the start, use Solution 3.** Name the ambient instance in the signature
   (`[inst : MeasurableSpace Ω]`), use `@MeasurableSet Ω inst ...` for every ambient fact, and add conversion
   helpers where you need them.

---

## Common mistakes

### Mistake 1: expecting `abbrev` to prevent pollution

Binding an `abbrev` with `let` still pollutes:

```lean
abbrev mSub := ...  -- at top level

theorem test : ... := by
  let m := mSub  -- ❌ The `let` still creates pollution!
```

**Fix:** don't bind `abbrev` results to local `let` variables.

### Mistake 2: mixing ambient and alternative instance work without `@`

Without `@`, every fact after the `let` uses `mSub`:

```lean
theorem test : ... := by
  let mSub : MeasurableSpace Ω := ...

  have h1 : MeasurableSet s1 := ...  -- ❌ Uses mSub (probably wrong!)
  have h2 : something about mSub
  have h3 : MeasurableSet s2 := ...  -- ❌ Still uses mSub!
```

**Fix:** pin the ambient instance and use `@` notation:

```lean
theorem test : ... := by
  let m0 : MeasurableSpace Ω := ‹MeasurableSpace Ω›  -- ✅ Pin it!
  let mSub : MeasurableSpace Ω := ...

  have h1 : @MeasurableSet Ω m0 s1 := ...  -- ✅ Forces m0
  have h2 : @MeasurableSet Ω mSub s2 := ... -- ✅ Explicit about mSub
  have h3 : @MeasurableSet Ω m0 s3 := ...   -- ✅ Forces m0
```

### Mistake 3: expecting a plain `let` to be only data for a class-typed local

A class-typed `let` registers a local instance:

```lean
let mSub : MeasurableSpace Ω := ...  -- ❌ Registers as a local instance (so does `letI`)
have : MeasurableSet s := ...        -- Now EVERYTHING uses mSub
```

**Fix:** in Lean 4 any class-typed local, whether introduced by `let`, `have`, `letI`, or `haveI`, becomes a local
instance; `letI` and `haveI` differ only by inlining the value, not by whether the instance is registered. So the
mistake is introducing a second `MeasurableSpace Ω` local *before* the ambient work is done, not the choice of
keyword. Follow Solution 2: pin the ambient instance first, prove the ambient facts with `@`, then introduce
`mSub`.

### Mistake 4: an explicit parameter when the section provides the instance

When a section has `variable [MeasurableSpace γ]`, an explicit `{mγ : MeasurableSpace γ}` parameter creates a
duplicate instance. The following code shows the wrong and the right form:

```lean
-- ❌ WRONG: Duplicate instances
section
variable [MeasurableSpace γ]

lemma foo {mγ : MeasurableSpace γ}  -- Creates TWO instances!
    (hm : m ≤ mγ) := by
  sorry  -- Error shows "inst✝¹ mγ : MeasurableSpace γ"

-- ✅ CORRECT: Rely on section variable
section
variable [MeasurableSpace γ]

lemma foo (W : Ω → γ) (hW : Measurable W) := by
  set mW := MeasurableSpace.comap W (by infer_instance : MeasurableSpace γ)
  have hmW_le : mW ≤ _ := hW.comap_le  -- ✓ Infers section instance
```

Use `(by infer_instance)` to reference the section's typeclass instance explicitly.

### Mistake 5: `(by infer_instance)` in a lemma signature

Mixing instance synthesis, `(by infer_instance)`, with plain definitions creates elaboration mismatches that
`rw`, `simp`, `convert`, and `@` notation can't resolve. The following code shows the wrong and the right
signature:

```lean
-- ❌ WRONG: Instance synthesis in signature
lemma foo (μ : Measure Ω) [IsProbabilityMeasure μ]
    (W : Ω → γ) (hCI : SomeProperty W) :
    μ[ ... | MeasurableSpace.comap W (by infer_instance) ] = ...

-- Caller context:
set mW := MeasurableSpace.comap W (by infer_instance : MeasurableSpace γ)
apply foo  -- ERROR: synthesized mW, inferred inst✝⁴ (distinct!)

-- ✅ CORRECT: Explicit parameter
lemma foo {Ω : Type*} {m₀ : MeasurableSpace Ω}  -- Explicit ambient
    {γ : Type*} [MeasurableSpace γ]
    {μ : Measure Ω} [IsProbabilityMeasure μ]     -- All instances first
    (W : Ω → γ) (hCI : SomeProperty W)           -- Plain parameters
    {m : MeasurableSpace Ω} (hm : m ≤ m₀) :      -- Explicit sub-σ-algebra
    μ[ ... | m ] = ...                           -- Use plain parameter

-- Caller context:
set mW := MeasurableSpace.comap W (by infer_instance : MeasurableSpace γ)
have hmW : mW ≤ _ := hW.comap_le
apply foo (m := mW) (hm := hmW)  -- ✓ Works
```

In general, avoid `(by infer_instance)` in a signature when callers construct the instance differently. Use an
explicit parameter instead.

---

## Summary table

The following table maps each situation to its solution:

| Situation | Solution | Complexity |
|-----------|----------|------------|
| Alternative instance used one or two times | Solution 1: no local binding | Simple |
| Need both ambient and alternative instances | Solution 2: pin `m0` and use `@` | Medium (recommended) |
| Several theorems need the same alternative | Solution 4: section `abbrev` | Medium |
| Can't change the start of the proof | Solution 3: force with `@` everywhere | Complex |

---

## Summary

- **`let` and `set` always create local constants that pollute instance inference,** for any typeclass.
- **`abbrev` works only at top level,** not in proofs.
- **Best practice:** name the ambient instance in the declaration (`[m0 : MeasurableSpace Ω]`; `let m0 := ‹...›`
  only as recovery) and use `@` notation for every ambient fact. `MeasurableSpace.comap Z mβ` takes the codomain
  structure.
- **`@` notation isn't optional:** even if you do ambient work first, pollution from an outer scope requires `@`.
- **`letI` and `haveI` versus `let` and `have`:** all four register a class-typed local as an instance; the `I`
  variants only inline the value, which doesn't matter in proofs (Mathlib's linter flags them there). Pollution
  comes from the extra class-typed local, not the keyword.
- **Lemma signatures:** avoid `(by infer_instance)` in a signature when callers construct the instance
  differently; use explicit parameters.

The key insights:

1. **Check instance scope:** the order of declarations matters when it changes which local instances are in scope
   for a tactic.
2. **Pin and `@` are the solution:** pin the ambient instance, and force it with `@` notation.
3. **No magic syntax exists:** you can't avoid `@` notation when pollution exists anywhere in scope.
4. **Performance:** keep three versions of key facts (`_m0` and ambient) to avoid expensive unification when you
   call Mathlib lemmas.
5. **Elaboration versus definitional equality:** `(by infer_instance)` and `set m := ...` are definitionally equal,
   but the elaborator treats them as distinct.

The same patterns apply to every typeclass: the examples use `MeasurableSpace Ω`, but they hold for
`MetricSpace α`, `LinearOrder β`, and `Group G` too.
