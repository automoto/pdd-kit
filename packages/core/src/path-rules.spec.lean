import «path-rules.types»

/-!
Lemmas for the proofs of `path-rules.ts`: the prefix `Pure.slashedPrefix` builds, as a list of characters, when the
separator is one character.
-/

namespace PathRules

/-- `JSString.slice` from a natural index, as the generated code calls it. -/
theorem slice_nat (w : String) (i : Nat) (j : Int) (hj : 0 ≤ j) :
    JSString.slice w i j = String.ofList ((w.toList.drop i).take (j.toNat - i)) := by
  have hi : ¬ ((i : Int) < 0) := by omega
  have hj' : ¬ (j < 0) := by omega
  simp only [JSString.slice, hi, hj', if_false]
  congr 1
  have hl : w.toList.length = w.length := String.length_toList
  rcases Nat.lt_or_ge i w.length with h | h
  · have e1 : (min (w.length : Int) (i : Int)).toNat = i := by omega
    rw [e1]
    rcases Int.lt_or_le j w.length with h2 | h2
    · have e2 : (min (w.length : Int) j).toNat = j.toNat := by omega
      rw [e2]
    · have e2 : (min (w.length : Int) j).toNat = w.length := by omega
      rw [e2, List.take_of_length_le (by simp [List.length_drop]; omega),
        List.take_of_length_le (by simp [List.length_drop]; omega)]
  · have e1 : (min (w.length : Int) (i : Int)).toNat = w.length := by omega
    rw [e1, List.drop_of_length_le (by omega), List.drop_of_length_le (by omega)]
    simp

theorem ofList_single_eq (c d : Char) : (String.ofList [c] = String.ofList [d]) ↔ c = d := by
  rw [String.ofList_inj]; simp

/-- The character before `n + 1`, as the prefix takes it. -/
theorem slice_prev (t : String) (n : Nat) :
    JSString.slice t (↑(n + 1) - 1) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  have h : ((↑(n + 1) : Int) - 1) = ↑n := by omega
  rw [h, slice_nat _ _ _ (by omega)]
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
