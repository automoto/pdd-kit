# Proof templates

Use these skeletons to start a proof of a common shape. Each marks the parts you fill in with `sorry` and a
`TODO` comment, so you can replace them one at a time.

## General theorem

This skeleton splits a theorem into named steps:

```lean
theorem my_theorem (n : ℕ) : GOAL := by
  -- TODO: Strategy - Describe proof approach here
  -- Step 1: [Describe what needs to be shown]
  have h1 : STEP_1 := by
    sorry
    -- TODO: Prove first key property

  -- Step 2: [Describe next step]
  have h2 : STEP_2 := by
    sorry
    -- TODO: Prove second key property

  -- Step 3: Combine results
  sorry
  -- TODO: Apply h1 and h2 to conclude
```

Replace `GOAL` with the theorem's statement, and `STEP_1` and `STEP_2` with the statements the steps prove.

## Induction

This skeleton proves a statement for every natural number from a base case and a step:

```lean
theorem induction_example (P : ℕ → Prop) (n : ℕ) : P n := by
  induction n with
  | zero =>
    -- Base case: n = 0
    sorry
    -- TODO: Prove base case

  | succ n ih =>
    -- Inductive step: assume P(n), prove P(n+1)
    -- Inductive hypothesis: ih : P(n)
    sorry
    -- TODO: Use ih to prove P(n+1)
    -- Strategy: [Describe how to use ih]
```

## Case analysis

This skeleton handles each side of a disjunction:

```lean
theorem cases_example (a b c : Prop) (h : a ∨ b) : c := by
  cases h with
  | inl h_left =>
    -- Case 1: Left branch
    sorry
    -- TODO: Handle left case
    -- Available: h_left

  | inr h_right =>
    -- Case 2: Right branch
    sorry
    -- TODO: Handle right case
    -- Available: h_right
```

## Calculation chain

This skeleton proves an equality through a chain of steps:

```lean
theorem calc_example (a b c d : ℕ) : a = d := by
  calc a = b := by
        sorry
        -- TODO: Prove a = b
        -- Hint: [Which lemma applies?]
    _ = c := by
        sorry
        -- TODO: Prove b = c
        -- Hint: [Simplify or rewrite?]
    _ = d := by
        sorry
        -- TODO: Prove c = d
        -- Hint: [Final step]
```

## Existential proof

This skeleton names a witness, then proves each property of it:

```lean
theorem exists_example (P Q : ℕ → Prop) : ∃ x, P x ∧ Q x := by
  -- Strategy: Construct witness, then prove property
  use WITNESS
  -- TODO: Provide the witness value

  constructor
  · -- Prove first property
    sorry
    -- TODO: Show witness satisfies first condition

  · -- Prove second property
    sorry
    -- TODO: Show witness satisfies second condition
```

Replace `WITNESS` with the value that satisfies both properties.

## Strong induction

This skeleton gives the step a hypothesis for every smaller value:

```lean
theorem strong_induction (P : ℕ → Prop) (n : ℕ) : P n := by
  induction n using Nat.strongRecOn with
  | ind n ih =>
    -- ih : ∀ m < n, P m
    sorry
    -- TODO: Use ih for all smaller values
```

## Well-founded induction

This theorem proves a property over any well-founded relation from a step that assumes it for smaller elements:

```lean
theorem wf_induction {α : Type} [WellFoundedRelation α] (P : α → Prop)
    (step : ∀ a, (∀ b, WellFoundedRelation.rel b a → P b) → P a) (a : α) :
    P a :=
  WellFounded.induction WellFoundedRelation.wf a step
```

## If-then-else

This skeleton splits on the condition and simplifies the hypothesis in each case:

```lean
theorem ite_example (P A B C : Prop) [Decidable P] (h : if P then A else B) : C := by
  by_cases hP : P
  · -- Case: P is true
    simp only [hP, ite_true] at h
    sorry
  · -- Case: P is false
    simp only [hP, ite_false] at h
    sorry
```

## Uniqueness proof

This skeleton proves that exactly one value has a property:

```lean
theorem unique_example (P : ℕ → Prop) : ∃! x, P x := by
  use WITNESS
  constructor
  · -- Existence: P witness
    sorry
  · -- Uniqueness: ∀ y, P y → y = WITNESS
    intro y hy
    sorry
```

Replace `WITNESS` with the value you claim is unique.

## Equivalence proof

This skeleton proves each direction of an equivalence:

```lean
theorem iff_example (P Q : Prop) : P ↔ Q := by
  constructor
  · -- Forward: P → Q
    intro hp
    sorry
  · -- Backward: Q → P
    intro hq
    sorry
```

## Fill a template

Fill the template one `sorry` at a time:

1. Start with the easiest `sorry`, often the base case or a simple property.
2. Replace its `TODO` comment with real proof steps.
3. Check the file with `lean_diagnostic_messages(file)`, or run `lake env lean FILE_PATH` from the project root.
   Replace `FILE_PATH` with the file's path.
4. Before you prove a lemma, search Mathlib for it: most already exist there.
5. Commit after each `sorry` you fill, then go back to step 1.

## See also

- [Tactic patterns](tactic-patterns.md): tactics by goal type.
- [Calc patterns](calc-patterns.md): calculation mode patterns.
- [Lean phrasebook](lean-phrasebook.md): common proof idioms.
