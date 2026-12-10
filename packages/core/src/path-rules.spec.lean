import «path-rules.types»

/-!
Lemmas for the proofs of `path-rules.ts`: the prefix `Pure.slashedPrefix` builds, as a list of characters, when the
separator is one character.
-/

namespace PathRules

/-- `JSString.slice` from a natural index, as the generated code calls it. -/
theorem slice_nat (w : String) (i : Nat) (j : Int) :
    JSString.slice w i j = String.ofList ((w.toList.drop i).take (j.toNat - i)) := by
  simp [JSString.slice]

theorem ofList_single_eq (c d : Char) : (String.ofList [c] = String.ofList [d]) ↔ c = d := by
  rw [String.ofList_inj]; simp

/-- The character before `n + 1`, as the prefix takes it. -/
theorem slice_prev (t : String) (n : Nat) :
    JSString.slice t (↑(n + 1) - 1) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  have h : ((↑(n + 1) : Int) - 1) = ↑n := by omega
  rw [h, slice_nat]
  have h2 : ((↑(n + 1) : Int).toNat - n) = 1 := by omega
  rw [h2, List.take_one, List.head?_drop]

/-- One character as `fromRelative` writes it: `/` for the separator `s`, else the character itself. -/
def piece (s c : Char) : List Char := if c = s then ['/'] else [c]

theorem slashedPrefix_eq (t : String) (s : Char) (n : Nat) (hn : n ≤ t.length) :
    (Pure.slashedPrefix t (String.ofList [s]) n).toList = (t.toList.take n).flatMap (piece s) := by
  induction n with
  | zero => simp [Pure.slashedPrefix]
  | succ n ih =>
    rw [Pure.slashedPrefix]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    rw [String.toList_append, ih (by omega), List.take_add_one, List.flatMap_append, slice_prev]
    congr 1
    have hlt : n < t.toList.length := by rw [String.length_toList]; omega
    rw [List.getElem?_eq_getElem hlt]
    simp only [Option.toList_some, List.flatMap_cons, List.flatMap_nil, List.append_nil, piece]
    by_cases hc : t.toList[n] = s
    · simp [hc]
    · have : ¬ (String.ofList [t.toList[n]] = String.ofList [s]) := by rw [ofList_single_eq]; exact hc
      simp [hc]

end PathRules
