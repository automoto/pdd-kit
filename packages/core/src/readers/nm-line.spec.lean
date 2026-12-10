import «nm-line.types»
import LemmaScript.JSString

/-! Facts about `JSString.slice` that the proof of the nm -P line grammar needs: a slice is the characters from its
start, as many as its end less its start; a slice within the text is that long; and a one-character slice of a slice is
the same character of the whole text. -/

namespace NmLine

theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  have hlt : ¬ a < 0 := by omega
  have hbt : ¬ b < 0 := by omega
  simp only [JSString.slice, hlt, hbt, ite_false, String.toList_ofList]
  -- Past the text's end both drops are empty, so a slice's clamped start and end read as the unclamped ones.
  have hd : List.drop (min (↑s.length : Int) a).toNat s.toList = List.drop a.toNat s.toList := by
    by_cases h : a ≤ (↑s.length : Int)
    · rw [min_eq_right h]
    · rw [min_eq_left (by omega), List.drop_eq_nil_of_le (by rw [String.length_toList]; omega),
        List.drop_eq_nil_of_le (by rw [String.length_toList]; omega)]
  rw [hd, List.take_eq_take_iff]
  simp only [List.length_drop, String.length_toList]
  omega

theorem string_eq_of_toList (a b : String) (h : a.toList = b.toList) : a = b := by
  simpa using congrArg String.ofList h

/-- A slice that fits in the text is as long as its end less its start. -/
theorem length_slice (s : String) (a b : Nat) (hab : a ≤ b) (hb : b ≤ s.length) :
    (JSString.slice s a b).length = b - a := by
  rw [← String.length_toList, slice_toList s a b (by omega) (by omega)]
  simp only [Int.toNat_natCast, List.length_take, List.length_drop, String.length_toList]
  omega

/-- The one-character slice at `i` of a slice from `a` is the one at `a + i` of the whole text, inside the slice. -/
theorem slice_slice (s : String) (a b i : Nat) (h : a + i + 1 ≤ b) :
    JSString.slice (JSString.slice s a b) i (i + 1) = JSString.slice s (a + i) (a + i + 1) := by
  apply string_eq_of_toList
  rw [slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega)]
  simp only [Int.toNat_natCast]
  rw [List.drop_take, List.take_take, List.drop_drop]
  congr 1
  omega

/-- A slice from `a` to `b` within the text, given as integers, is `b - a` long. -/
theorem length_slice_int (s : String) (a b : Int) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ s.length) :
    (JSString.slice s a b).length = (b - a).toNat := by
  rw [← String.length_toList, slice_toList s a b ha (by omega)]
  simp only [List.length_take, List.length_drop, String.length_toList]
  omega

/-- The one-character slice at `i` of a slice from `a` is the one at `a + i` of the whole text, inside the slice. -/
theorem slice_slice_int (s : String) (a b : Int) (i : Nat) (ha : 0 ≤ a) (h : a + i + 1 ≤ b) :
    JSString.slice (JSString.slice s a b) i (i + 1) = JSString.slice s (a + i) (a + i + 1) := by
  apply string_eq_of_toList
  rw [slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega), slice_toList _ _ _ (by omega) (by omega)]
  rw [List.drop_take, List.take_take, List.drop_drop]
  have e1 : (↑i + 1 : Int).toNat - (↑i : Int).toNat = 1 := by omega
  have e2 : (a + ↑i + 1).toNat - (a + ↑i).toNat = 1 := by omega
  have e3 : a.toNat + (↑i : Int).toNat = (a + ↑i).toNat := by omega
  have e4 : min 1 (b.toNat - a.toNat - (↑i : Int).toNat) = 1 := by omega
  rw [e1, e2, e3, e4]

/-- A slice within the text is empty exactly when it starts where it ends. -/
theorem slice_eq_empty_int (s : String) (a b : Int) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ s.length) :
    JSString.slice s a b = "" ↔ a = b := by
  constructor
  · intro h
    have := length_slice_int s a b ha hab hb
    rw [h] at this
    simp at this
    omega
  · intro h
    subst h
    apply string_eq_of_toList
    rw [slice_toList s a a ha ha]
    simp

/-- What holds of every index from `X` up to `i`, where a loop that started at `X` stopped at `i` at or past `n`, holds
of every index from `X` up to `n`, and back. -/
theorem forall_range (P : Nat → Prop) (X i n : Nat) (h : (X ≤ i ∧ i ≤ n) ∨ (n ≤ X ∧ i = X)) (hi : ¬ i < n) :
    (∀ k, X ≤ k → k < i → P k) ↔ (∀ k, X ≤ k → k < n → P k) := by
  have : i = n ∨ (n ≤ X ∧ i = X) := by omega
  rcases this with rfl | ⟨hn, rfl⟩
  · exact Iff.rfl
  · constructor <;> intro _ k h1 h2 <;> omega

/-- A letter for a symbol the object needs is a letter nm documents. -/
theorem undefined_nm (c : String) (h : Pure.isUndefinedLetter c = true) : Pure.isNmLetter c = true := by
  unfold Pure.isNmLetter
  simp [h]

/-- The nm letter rule as the generated contract of the flag that tests it states it. -/
theorem nm_iff (c : String) :
    Pure.isNmLetter c = true ↔
      (Pure.isStrongLetter c = true ∨ Pure.isWeakLetter c = true ∨ Pure.isUndefinedLetter c = true ∨
        Pure.isLocalLetter c = true ∨ c = "i" ∨ c = "I" ∨ c = "N" ∨ c = "n" ∨ c = "p" ∨ c = "u" ∨ c = "-" ∨ c = "?") := by
  unfold Pure.isNmLetter
  simp

/-- The rule for a letter of a symbol the object needs, as the generated contract of the flag that tests it states it. -/
theorem undef_iff (c : String) : Pure.isUndefinedLetter c = true ↔ (c = "U" ∨ c = "w" ∨ c = "v") := by
  unfold Pure.isUndefinedLetter
  simp

end NmLine
