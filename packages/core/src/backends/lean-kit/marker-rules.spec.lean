import «marker-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the Lean marker scan's rules need: what `slice` reads from a string and from two joined
strings, that the blanking writes one character for each it reads, and how the lexer's state advances. -/

namespace MarkerRules

theorem toList_slice (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, String.toList_ofList, show ¬a < 0 by omega, show ¬b < 0 by omega, ↓reduceIte]
  have hl : s.toList.length = s.length := String.length_toList
  by_cases h : a ≤ s.length
  · rw [show (min (s.length : Int) a).toNat = a.toNat by omega, List.take_eq_take_iff, List.length_drop]
    omega
  · rw [List.drop_of_length_le (l := s.toList) (by omega), List.drop_of_length_le (l := s.toList) (by omega)]
    simp

theorem slice_eq_iff (s : String) (a b : Int) (t : String) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    JSString.slice s a b = t ↔ (s.toList.drop a.toNat).take (b.toNat - a.toNat) = t.toList := by
  rw [← String.toList_inj, toList_slice s a b ha hb]

/-- The character at index `k` of `s`, as a one-character string. -/
theorem slice_one (s : String) (k : Nat) (hk : k < s.length) :
    JSString.slice s (k : Int) ((k : Int) + 1) = String.singleton (s.toList[k]'(by rw [String.length_toList]; exact hk)) := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega)]
  have hk' : k < s.toList.length := by rw [String.length_toList]; exact hk
  have e : ((k : Int) + 1).toNat - (k : Int).toNat = 1 := by omega
  rw [e, Int.toNat_natCast, List.drop_eq_getElem_cons hk', List.take_succ_cons, List.take_zero]
  simp only [String.toList_singleton]

theorem slice_one_length (s : String) (k : Nat) (hk : k < s.length) :
    (JSString.slice s (k : Int) ((k : Int) + 1)).length = 1 := by
  rw [slice_one s k hk]
  simp

theorem slice_append_left (a b : String) (k : Nat) (hk : k < a.length) :
    JSString.slice (a ++ b) (k : Int) ((k : Int) + 1) = JSString.slice a (k : Int) ((k : Int) + 1) := by
  rw [← String.toList_inj, toList_slice _ _ _ (by omega) (by omega), toList_slice _ _ _ (by omega) (by omega),
    String.toList_append]
  have hk' : k < a.toList.length := by rw [String.length_toList]; exact hk
  rw [Int.toNat_natCast, List.drop_append_of_le_length (by omega)]
  have e : ((k : Int) + 1).toNat - k = 1 := by omega
  rw [e, List.drop_eq_getElem_cons hk']
  simp only [List.cons_append, List.take_succ_cons, List.take_zero]

theorem slice_append_right (a b : String) (hb : b.length = 1) :
    JSString.slice (a ++ b) (a.length : Int) ((a.length : Int) + 1) = b := by
  rw [slice_eq_iff _ _ _ _ (by omega) (by omega), String.toList_append, Int.toNat_natCast]
  have e : ((a.length : Int) + 1).toNat - a.length = 1 := by omega
  rw [e, List.drop_left' (by rw [String.length_toList])]
  have : b.toList.length = 1 := by rw [String.length_toList]; exact hb
  exact List.take_of_length_le (by omega)

/-! The blanking writes one character for each it reads, and a newline exactly for a newline. -/

theorem blankCharacter_length (state : LexState) (c next : String) (hc : c.length = 1) :
    (Pure.blankCharacter state c next).length = 1 := by
  unfold Pure.blankCharacter
  split
  · rfl
  · split
    · exact hc
    · split
      · exact hc
      · rfl

theorem blankCharacter_newline (state : LexState) (c next : String) :
    Pure.blankCharacter state c next = "\n" ↔ c = "\n" := by
  unfold Pure.blankCharacter
  split
  · simp_all
  · rename_i h
    split
    · simp_all
    · split
      · simp_all
      · simp only [h, iff_false]
        decide

/-! The dot scan writes one character for each it reads, and a newline exactly for a newline. -/

theorem dotRawCharacter_length (state : LexState) (c next after : String) :
    (Pure.dotRawCharacter state c next after).length = 1 := by
  simp only [Pure.dotRawCharacter]
  split_ifs <;> rfl

theorem dotRawCharacter_newline (state : LexState) (c next after : String) :
    Pure.dotRawCharacter state c next after = "\n" ↔ c = "\n" := by
  simp only [Pure.dotRawCharacter]
  split_ifs <;> simp_all

/-! The brace scan writes one character for each it reads, and a newline exactly for a newline. -/

theorem braceCharacter_length (state : LexState) (c : String) :
    (Pure.braceCharacter state c).length = 1 := by
  unfold Pure.braceCharacter
  split
  · rfl
  · split <;> rfl

theorem braceCharacter_newline (state : LexState) (c : String) :
    Pure.braceCharacter state c = "\n" ↔ c = "\n" := by
  unfold Pure.braceCharacter
  split
  · simp_all
  · rename_i h
    split
    · simp only [h, iff_false]
      decide
    · simp only [h, iff_false]
      decide

theorem lexStateAt_zero (s : String) : Pure.lexStateAt s 0 = { depth := 0, mode := 0, word := 0, count := 0, seen := 0, stack := "", name := "" } := by
  rw [Pure.lexStateAt]
  simp

theorem lexStateAt_succ (s : String) (i : Nat) :
    Pure.lexStateAt s (i + 1) =
      Pure.lexStep (Pure.lexStateAt s i) (JSString.slice s (i : Int) ((i : Int) + 1)) (JSString.slice s ((i : Int) + 1) ((i : Int) + 2)) := by
  rw [Pure.lexStateAt]
  simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
  congr 2
  omega

/-! Where a run of name characters, or of spaces, ends. -/

theorem nameEnd_stop (line : String) (e : Nat)
    (h : ¬(e < line.length ∧ Pure.isNameCharacter (JSString.slice line (e : Int) ((e : Int) + 1)) = true)) :
    Pure.nameEnd line e = e := by
  rw [Pure.nameEnd]
  split
  · rfl
  · rename_i hc
    exact absurd (by simpa using hc) h

theorem nameEnd_step (line : String) (e : Nat) (h1 : e < line.length)
    (h2 : Pure.isNameCharacter (JSString.slice line (e : Int) ((e : Int) + 1)) = true) :
    Pure.nameEnd line e = Pure.nameEnd line (e + 1) := by
  conv => lhs; rw [Pure.nameEnd]
  split
  · rename_i hc
    rcases hc with hc | hc
    · omega
    · exact absurd h2 hc
  · rfl

theorem spaceEnd_stop (line spaces : String) (e : Nat)
    (h : ¬(e < line.length ∧ 0 ≤ JSString.indexOf spaces (JSString.slice line (e : Int) ((e : Int) + 1)))) :
    Pure.spaceEnd line e spaces = e := by
  rw [Pure.spaceEnd]
  split
  · rfl
  · rename_i hc
    exact absurd ⟨by omega, by omega⟩ h

theorem spaceEnd_step (line spaces : String) (e : Nat) (h1 : e < line.length)
    (h2 : 0 ≤ JSString.indexOf spaces (JSString.slice line (e : Int) ((e : Int) + 1))) :
    Pure.spaceEnd line e spaces = Pure.spaceEnd line (e + 1) spaces := by
  conv => lhs; rw [Pure.spaceEnd]
  split
  · omega
  · rfl

/-! Reading the list of words found after one more is added. -/

theorem append_getElem!_left (a : Array String) (w : String) (j : Nat) (h : j < a.size) :
    (a ++ #[w])[j]! = a[j]! := by
  rw [getElem!_pos (a ++ #[w]) j (by simp; omega), getElem!_pos a j h, Array.getElem_append_left h]

theorem append_getElem!_last (a : Array String) (w : String) : (a ++ #[w])[a.size]! = w := by
  rw [getElem!_pos (a ++ #[w]) a.size (by simp)]
  simp

theorem contains_of_getElem! (a : Array String) (j : Nat) (h : j < a.size) : a.contains a[j]! = true := by
  rw [Array.contains_iff_mem, getElem!_pos a j h]
  exact Array.getElem_mem h

/-- Two strings of one length that hold the same character at every index are the same string. -/
theorem eq_of_slices (a b : String) (hl : a.length = b.length)
    (h : ∀ k : Nat, k < a.length → JSString.slice a (k : Int) ((k : Int) + 1) = JSString.slice b (k : Int) ((k : Int) + 1)) :
    a = b := by
  rw [← String.toList_inj]
  apply List.ext_getElem (by rw [String.length_toList, String.length_toList, hl])
  intro k h1 h2
  have hk : k < a.length := by rw [← String.length_toList]; exact h1
  have := h k hk
  rw [slice_one a k hk, slice_one b k (by omega)] at this
  have := congrArg String.toList this
  simpa using this

end MarkerRules
