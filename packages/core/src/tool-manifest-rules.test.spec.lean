import «tool-manifest-rules.test.types»
import LemmaScript

/-! What the SPOTs need from the rules' contracts, as the test module imports them: what a list's membership says of its
places, so a SPOT's concrete case is decided from the clauses alone. -/

namespace ToolManifestSpots

/-- A list holds a value exactly when one of its places does. -/
theorem contains_iff_place {α : Type} [BEq α] [LawfulBEq α] [Inhabited α] (xs : Array α) (x : α) :
    xs.contains x = true ↔ ∃ j, j < xs.size ∧ xs[j]! = x := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨j, hj, hx⟩
    exact ⟨j, hj, by rw [getElem!_pos xs j hj]; exact hx⟩
  · rintro ⟨j, hj, hx⟩
    exact ⟨j, hj, by rw [getElem!_pos xs j hj] at hx; exact hx⟩

/-- A list holds the value at each of its places. -/
theorem contains_place {α : Type} [BEq α] [LawfulBEq α] [Inhabited α] (xs : Array α) (j : Nat) (hj : j < xs.size) :
    xs.contains xs[j]! = true :=
  (contains_iff_place xs xs[j]!).mpr ⟨j, hj, rfl⟩

/-- A list whose places hold one value each, two at most, of which each place's is `x`, has one place at most. -/
theorem size_le_one {α : Type} [Inhabited α] (xs : Array α) (x : α)
    (hall : ∀ j, j < xs.size → xs[j]! = x) (hne : xs.size ≥ 2 → xs[0]! ≠ xs[1]!) : xs.size ≤ 1 := by
  by_contra h
  exact hne (by omega) ((hall 0 (by omega)).trans (hall 1 (by omega)).symm)

/-- A list that holds a value has a place. -/
theorem size_pos_of_contains {α : Type} [BEq α] [LawfulBEq α] [Inhabited α] (xs : Array α) (x : α)
    (h : xs.contains x = true) : 0 < xs.size := by
  obtain ⟨j, hj, _⟩ := (contains_iff_place xs x).mp h
  omega

/-- Each number below `n` has a property when a check of each one finds it. -/
theorem forall_lt_of_all (n : Nat) (P : Nat → Prop) [DecidablePred P]
    (h : (List.range n).all (fun k => decide (P k)) = true) : ∀ k, k < n → P k := by
  intro k hk
  exact of_decide_eq_true (List.all_eq_true.mp h k (List.mem_range.mpr hk))

end ToolManifestSpots

/-- A SPOT's concrete string, list or number fact, decided by the kernel. -/
macro "spot_decide" : tactic => `(tactic| decide +kernel)
