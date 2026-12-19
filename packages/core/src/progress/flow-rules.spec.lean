import «flow-rules.types»

/-! Lemmas for flow-rules.ts's recursive helpers and loops, which the proofs in flow-rules.proof.lean use. -/

namespace FlowRules

theorem halfOf_bounds (n : Nat) : 2 * Pure.halfOf n ≤ n ∧ (n : Int) ≤ 2 * Pure.halfOf n + 1 := by
  induction n using Nat.strongRecOn with
  | ind n ih =>
    rw [Pure.halfOf]
    by_cases h : n ≤ 1
    · simp [h]
    · simp [h]
      have := ih (n - 2) (by omega)
      omega

theorem rowsBefore_zero (heights : Array Int) : Pure.rowsBefore heights 0 = 0 := by
  rw [Pure.rowsBefore]; simp

theorem rowsBefore_succ (heights : Array Int) (k : Nat) (hk : k < heights.size) :
    Pure.rowsBefore heights (k + 1) = Pure.rowsBefore heights k + heights[k]! := by
  rw [Pure.rowsBefore]; simp [show ¬ (k + 1 > heights.size) by omega]

theorem rowsBefore_ge (heights : Array Int) (h : ∀ k : Nat, k < heights.size → heights[k]! ≥ 1) :
    ∀ n : Nat, n ≤ heights.size → Pure.rowsBefore heights n ≥ n := by
  intro n
  induction n with
  | zero => intro _; rw [rowsBefore_zero]; omega
  | succ k ih =>
    intro hk
    rw [rowsBefore_succ heights k (by omega)]
    have := ih (by omega)
    have := h k (by omega)
    omega

theorem forall_lt_succ (p : Nat → Prop) (k : Nat) : (∀ j : Nat, j < k + 1 → p j) ↔ (∀ j : Nat, j < k → p j) ∧ p k := by
  constructor
  · intro h; exact ⟨fun j hj => h j (by omega), h k (by omega)⟩
  · intro ⟨h, hk⟩ j hj
    by_cases e : j = k
    · subst e; exact hk
    · exact h j (by omega)

end FlowRules
