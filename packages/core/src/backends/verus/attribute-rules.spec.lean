import «attribute-rules.types»

/-!
Lemmas for the proofs of `attribute-rules.ts`: how the reading of an attribute's first `n` characters, and the bracket
depth after them, grow by one character, and how a statement about every index or some index below `k + 1` splits.
-/

namespace AttributeRules

theorem plainPrefix_zero (t : String) : Pure.plainPrefix t 0 = "" := by
  rw [Pure.plainPrefix]; simp

theorem plainPrefix_succ (t : String) (k : Nat) :
    Pure.plainPrefix t (k + 1) =
      Pure.plainPrefix t k ++ (if Pure.keptAt t k then JSString.slice t k (k + 1) else "") := by
  rw [Pure.plainPrefix]
  have h3 : ((k + 1 : Nat) : Int) = (k : Int) + 1 := by omega
  simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel, h3]
  simp

theorem depthAfter_zero (t : String) : Pure.depthAfter t 0 = 0 := by
  rw [Pure.depthAfter]; simp

theorem depthAfter_succ (t : String) (k : Nat) :
    Pure.depthAfter t (k + 1) =
      if JSString.slice t k (k + 1) = "(" ∨ JSString.slice t k (k + 1) = "[" ∨ JSString.slice t k (k + 1) = "{" then
        Pure.depthAfter t k + 1
      else if JSString.slice t k (k + 1) = ")" ∨ JSString.slice t k (k + 1) = "]" ∨ JSString.slice t k (k + 1) = "}" then
        Pure.depthAfter t k - 1
      else Pure.depthAfter t k := by
  rw [Pure.depthAfter]
  have h3 : ((k + 1 : Nat) : Int) = (k : Int) + 1 := by omega
  simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel, h3]
  simp

/-- A statement about every index below `k + 1` is one about every index below `k` and one about `k`. -/
theorem forall_lt_succ_iff (k : Nat) (P : Nat → Prop) : (∀ j < k + 1, P j) ↔ (∀ j < k, P j) ∧ P k := by
  constructor
  · intro h; exact ⟨fun j hj => h j (by omega), h k (by omega)⟩
  · rintro ⟨h, hk⟩ j hj
    rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hj | rfl
    · exact h j hj
    · exact hk

/-- A statement about some index below `k + 1` is one about some index below `k`, or one about `k`. -/
theorem exists_lt_succ_iff (k : Nat) (P : Nat → Prop) : (∃ j < k + 1, P j) ↔ (∃ j < k, P j) ∨ P k := by
  constructor
  · rintro ⟨j, hj, h⟩
    rcases Nat.lt_succ_iff_lt_or_eq.mp hj with hj | rfl
    · exact Or.inl ⟨j, hj, h⟩
    · exact Or.inr h
  · rintro (⟨j, hj, h⟩ | h)
    · exact ⟨j, by omega, h⟩
    · exact ⟨k, by omega, h⟩

end AttributeRules
