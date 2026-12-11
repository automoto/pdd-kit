import «palcs-ranges-rules.types»

/-!
Lemmas for the proofs of `palcs-ranges-rules.ts`: `readBefore` over the first `i + 1` entries takes one step from the
first `i`, and never counts more entries than it looks at; and an array a push grew keeps its elements and adds the new
one at its end.
-/

namespace PalcsRangesRules

theorem readBefore_zero (entries : Array RangeEntry) : Pure.readBefore entries 0 = 0 := by
  rw [Pure.readBefore]; simp

theorem readBefore_succ (entries : Array RangeEntry) (i : Nat) (h : i < entries.size) :
    Pure.readBefore entries (i + 1) = Pure.readBefore entries i + (if Pure.entryRead entries[i]! then 1 else 0) := by
  rw [Pure.readBefore]
  have h1 : ¬ (i + 1 < 1 ∨ i + 1 > entries.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]

theorem readBefore_succ_le (entries : Array RangeEntry) (i : Nat) (h : i < entries.size) :
    Pure.readBefore entries (i + 1) ≤ Pure.readBefore entries i + 1 := by
  rw [readBefore_succ entries i h]; split <;> omega

theorem readBefore_le (entries : Array RangeEntry) (n : Nat) (h : n ≤ entries.size) : Pure.readBefore entries n ≤ n := by
  induction n with
  | zero => simp [readBefore_zero]
  | succ m ih =>
    have := ih (by omega)
    have := readBefore_succ_le entries m (by omega)
    omega

theorem push_get_lt {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_get_of_eq {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k = a.size) :
    (a.push x)[k]! = x := by
  subst h
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

end PalcsRangesRules
