import «clang-ast-rules.types»

/-!
Lemmas for the proofs of `clang-ast-rules.ts`: each spec function over the first `i + 1` places takes one step from the
first `i`, and an array a push grew keeps its elements and adds the new one at its end.
-/

namespace ClangAstRules

theorem fileBefore_succ (places : Array PrintedPlace) (i : Nat) (h : i < places.size) :
    Pure.fileBefore places (i + 1) = ((places[i]!).fileGiven || Pure.fileBefore places i) := by
  rw [Pure.fileBefore]
  have h1 : ¬ (i + 1 < 1 ∨ i + 1 > places.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]
  cases (places[i]!).fileGiven <;> simp

theorem lastFile_succ (places : Array PrintedPlace) (i : Nat) (h : i < places.size) :
    Pure.lastFile places (i + 1) = (if (places[i]!).fileGiven then (places[i]!).file else Pure.lastFile places i) := by
  rw [Pure.lastFile]
  have h1 : ¬ (i + 1 < 1 ∨ i + 1 > places.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]

theorem lineBefore_succ (places : Array PrintedPlace) (i : Nat) (h : i < places.size) :
    Pure.lineBefore places (i + 1) = ((places[i]!).lineGiven || Pure.lineBefore places i) := by
  rw [Pure.lineBefore]
  have h1 : ¬ (i + 1 < 1 ∨ i + 1 > places.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]
  cases (places[i]!).lineGiven <;> simp

theorem lastLine_succ (places : Array PrintedPlace) (i : Nat) (h : i < places.size) :
    Pure.lastLine places (i + 1) = (if (places[i]!).lineGiven then (places[i]!).line else Pure.lastLine places i) := by
  rw [Pure.lastLine]
  have h1 : ¬ (i + 1 < 1 ∨ i + 1 > places.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]

theorem fileBefore_zero (places : Array PrintedPlace) : Pure.fileBefore places 0 = false := by
  rw [Pure.fileBefore]; simp

theorem lastFile_zero (places : Array PrintedPlace) : Pure.lastFile places 0 = "" := by
  rw [Pure.lastFile]; simp

theorem lineBefore_zero (places : Array PrintedPlace) : Pure.lineBefore places 0 = false := by
  rw [Pure.lineBefore]; simp

theorem lastLine_zero (places : Array PrintedPlace) : Pure.lastLine places 0 = 0 := by
  rw [Pure.lastLine]; simp

theorem push_get_lt {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_get_last {α : Type} [Inhabited α] (a : Array α) (x : α) :
    (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

theorem push_get_of_eq {α : Type} [Inhabited α] (a : Array α) (x : α) (k : Nat) (h : k = a.size) :
    (a.push x)[k]! = x := by
  subst h; exact push_get_last a x

end ClangAstRules
