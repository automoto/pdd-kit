import «agent-variable-rules.types»

/-! Facts the proofs of `agent-variable-rules.ts` need: one step of `firstPlaces`, and that its list holds each name
once and every name of the prefix it reads. -/

namespace AgentVariableRules

theorem firstPlaces_zero (names : Array String) : Pure.firstPlaces names 0 = #[] := by
  rw [Pure.firstPlaces]; simp

theorem firstPlaces_succ (names : Array String) (k : Nat) :
    Pure.firstPlaces names (k + 1) =
      if (Pure.firstPlaces names k).contains names[k]! then Pure.firstPlaces names k
      else Pure.firstPlaces names k ++ #[names[k]!] := by
  rw [Pure.firstPlaces]; simp

theorem getElem!_append_left (a : Array String) (x : String) (i : Nat) (h : i < a.size) :
    (a ++ #[x])[i]! = a[i]! := by
  rw [getElem!_pos (a ++ #[x]) i (by simp; omega), getElem!_pos a i h]
  exact Array.getElem_append_left h

theorem getElem!_append_last (a : Array String) (x : String) : (a ++ #[x])[a.size]! = x := by
  rw [getElem!_pos (a ++ #[x]) a.size (by simp)]
  simp

theorem firstPlaces_nodup (names : Array String) : ∀ (n i j : Nat), i < j → j < (Pure.firstPlaces names n).size →
    (Pure.firstPlaces names n)[i]! ≠ (Pure.firstPlaces names n)[j]! := by
  intro n
  induction n with
  | zero => intro i j _ hj; simp [firstPlaces_zero] at hj
  | succ k ih =>
    intro i j hij hj
    rw [firstPlaces_succ] at hj ⊢
    by_cases h : (Pure.firstPlaces names k).contains names[k]! = true
    · simp only [h, ↓reduceIte] at hj ⊢
      exact ih i j hij hj
    · simp only [h, Bool.false_eq_true, ↓reduceIte] at hj ⊢
      simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at hj
      by_cases hjs : j < (Pure.firstPlaces names k).size
      · rw [getElem!_append_left _ _ i (by omega), getElem!_append_left _ _ j hjs]
        exact ih i j hij hjs
      · have hj' : j = (Pure.firstPlaces names k).size := by omega
        subst hj'
        rw [getElem!_append_left _ _ i (by omega), getElem!_append_last]
        intro heq
        apply h
        rw [Array.contains_iff_mem, ← heq]
        exact Array.mem_iff_getElem.mpr ⟨i, by omega, (getElem!_pos _ i (by omega)).symm⟩

theorem firstPlaces_contains (names : Array String) : ∀ (n k : Nat), k < n →
    (Pure.firstPlaces names n).contains names[k]! = true := by
  intro n
  induction n with
  | zero => intro k hk; omega
  | succ m ih =>
    intro k hk
    rw [firstPlaces_succ]
    by_cases h : (Pure.firstPlaces names m).contains names[m]! = true
    · simp only [h, ↓reduceIte]
      by_cases hkm : k < m
      · exact ih k hkm
      · have : k = m := by omega
        subst this; exact h
    · simp only [h, Bool.false_eq_true, ↓reduceIte]
      rw [Array.contains_iff_mem, Array.mem_append]
      by_cases hkm : k < m
      · left; exact Array.contains_iff_mem.mp (ih k hkm)
      · have : k = m := by omega
        subst this; right; simp

end AgentVariableRules
