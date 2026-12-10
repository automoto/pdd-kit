import «jsonc-rules.types»
import LemmaScript.JSString

/-! Facts the proofs of the tsconfig rules need: a two-character slice that reads two characters lies inside the text. -/

namespace JsoncRules

/-- A slice between two indexes that aren't negative takes the characters from the first up to the second. -/
theorem slice_of_nonneg (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    JSString.slice s a b = String.ofList ((s.toList.drop a.toNat).take (b.toNat - a.toNat)) := by
  unfold JSString.slice
  simp only [show ¬ a < 0 by omega, show ¬ b < 0 by omega, ite_false]
  congr 1
  apply List.ext_getElem
  · simp only [List.length_take, List.length_drop, String.length_toList]
    omega
  · intro n h1 h2
    simp only [List.getElem_take, List.getElem_drop]
    congr 1
    simp only [List.length_take, List.length_drop, String.length_toList] at h1
    omega

/-- A slice from `a` to `a + 2` that reads a two-character text lies inside the text. -/
theorem slice_two (s t : String) (a : Nat) (h : JSString.slice s (↑a) (↑a + 2) = t) (ht : t.length = 2) : a + 2 ≤ s.length := by
  rw [slice_of_nonneg _ _ _ (by omega) (by omega)] at h
  have e := congrArg String.length h
  simp [ht] at e
  rw [show ((a : Int) + 2).toNat = a + 2 by omega] at e
  have l : s.toList.length = s.length := String.length_toList
  omega

/-- What the comment rule reads past the text's end. -/
theorem comment_past (text : String) (i mode : Nat) (h : text.length ≤ i) :
    (Pure.commentRule text i mode).ok = decide (mode ≠ 4) ∧ (Pure.commentRule text i mode).text = (if mode = 3 then "\n" else "") := by
  rw [Pure.commentRule]
  by_cases h3 : mode = 3 <;> simp [h, h3]

/-- In a string, the comment rule keeps the character and reads on in the string's next mode. -/
theorem comment_string (text : String) (i mode : Nat) (h : i < text.length) (hm : mode = 1 ∨ mode = 2) :
    Pure.commentRule text i mode =
      { ok := (Pure.commentRule text (i + 1) (if mode = 2 then 1 else if JSString.slice text i (i + 1) = "\"" then 0 else if JSString.slice text i (i + 1) = "\\" then 2 else 1)).ok,
        text := JSString.slice text i (i + 1) ++ (Pure.commentRule text (i + 1) (if mode = 2 then 1 else if JSString.slice text i (i + 1) = "\"" then 0 else if JSString.slice text i (i + 1) = "\\" then 2 else 1)).text } := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hm]

/-- A line comment's newline is kept, and code follows it. -/
theorem comment_line_newline (text : String) (i : Nat) (h : i < text.length) (hc : JSString.slice text i (i + 1) = "\n") :
    Pure.commentRule text i 3 = { ok := (Pure.commentRule text (i + 1) 0).ok, text := "\n" ++ (Pure.commentRule text (i + 1) 0).text } := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hc]

/-- Any other character of a line comment is dropped. -/
theorem comment_line_other (text : String) (i : Nat) (h : i < text.length) (hc : ¬JSString.slice text i (i + 1) = "\n") :
    Pure.commentRule text i 3 = Pure.commentRule text (i + 1) 3 := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hc]

/-- A block comment's close is dropped, and code follows it. -/
theorem comment_block_close (text : String) (i : Nat) (h : i < text.length) (hc : JSString.slice text i (i + 2) = "*/") :
    Pure.commentRule text i 4 = Pure.commentRule text (i + 2) 0 := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hc]

/-- Any other character of a block comment is dropped. -/
theorem comment_block_other (text : String) (i : Nat) (h : i < text.length) (hc : ¬JSString.slice text i (i + 2) = "*/") :
    Pure.commentRule text i 4 = Pure.commentRule text (i + 1) 4 := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hc]

/-- In code, `//` opens a line comment. -/
theorem comment_code_line (text : String) (i mode : Nat) (h : i < text.length) (hm : mode ≠ 1 ∧ mode ≠ 2 ∧ mode ≠ 3 ∧ mode ≠ 4)
    (hc : JSString.slice text i (i + 2) = "//") : Pure.commentRule text i mode = Pure.commentRule text (i + 2) 3 := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hm.1, hm.2.1, hm.2.2.1, hm.2.2.2, hc]

/-- In code, `/*` opens a block comment. -/
theorem comment_code_block (text : String) (i mode : Nat) (h : i < text.length) (hm : mode ≠ 1 ∧ mode ≠ 2 ∧ mode ≠ 3 ∧ mode ≠ 4)
    (hc : JSString.slice text i (i + 2) = "/*") :
    Pure.commentRule text i mode = Pure.commentRule text (i + 2) 4 := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hm.1, hm.2.1, hm.2.2.1, hm.2.2.2, hc]

/-- In code, any other character is kept, and a quote opens a string. -/
theorem comment_code_other (text : String) (i mode : Nat) (h : i < text.length) (hm : mode ≠ 1 ∧ mode ≠ 2 ∧ mode ≠ 3 ∧ mode ≠ 4)
    (h1 : ¬JSString.slice text i (i + 2) = "//") (h2 : ¬JSString.slice text i (i + 2) = "/*") :
    Pure.commentRule text i mode =
      { ok := (Pure.commentRule text (i + 1) (if JSString.slice text i (i + 1) = "\"" then 1 else 0)).ok,
        text := JSString.slice text i (i + 1) ++ (Pure.commentRule text (i + 1) (if JSString.slice text i (i + 1) = "\"" then 1 else 0)).text } := by
  rw [Pure.commentRule]
  simp [Nat.not_le.mpr h, hm.1, hm.2.1, hm.2.2.1, hm.2.2.2, h1, h2]

/-- Past the text's end, no closing brace or bracket follows. -/
theorem closes_past (text : String) (i : Nat) (h : text.length ≤ i) : Pure.closesAfterSpace text i = false := by
  rw [Pure.closesAfterSpace]
  simp [h]

/-- JSON whitespace is passed over. -/
theorem closes_space (text : String) (i : Nat) (h : i < text.length)
    (hs : JSString.slice text i (i + 1) = " " ∨ JSString.slice text i (i + 1) = "\t" ∨ JSString.slice text i (i + 1) = "\n" ∨ JSString.slice text i (i + 1) = "\r") :
    Pure.closesAfterSpace text i = Pure.closesAfterSpace text (i + 1) := by
  rw [Pure.closesAfterSpace]
  rcases hs with hs | hs | hs | hs <;> simp [Nat.not_le.mpr h, hs]

/-- Any other character closes exactly when it is a closing brace or bracket. -/
theorem closes_other (text : String) (i : Nat) (h : i < text.length)
    (hs : ¬(JSString.slice text i (i + 1) = " " ∨ JSString.slice text i (i + 1) = "\t" ∨ JSString.slice text i (i + 1) = "\n" ∨ JSString.slice text i (i + 1) = "\r")) :
    Pure.closesAfterSpace text i = decide (JSString.slice text i (i + 1) = "}" ∨ JSString.slice text i (i + 1) = "]") := by
  rw [Pure.closesAfterSpace]
  by_cases hb : JSString.slice text i (i + 1) = "}" ∨ JSString.slice text i (i + 1) = "]"
  · simp [Nat.not_le.mpr h, hb]
  · simp only [Nat.not_le.mpr h, ite_false, hb, hs, decide_false]

/-- Past the text's end, the comma rule writes nothing. -/
theorem comma_past (text : String) (i mode : Nat) (h : text.length ≤ i) : Pure.commaRule text i mode = "" := by
  rw [Pure.commaRule]
  simp [h]

/-- In a string, the comma rule keeps the character and reads on in the string's next mode. -/
theorem comma_string (text : String) (i mode : Nat) (h : i < text.length) (hm : mode = 1 ∨ mode = 2) :
    Pure.commaRule text i mode =
      JSString.slice text i (i + 1) ++ Pure.commaRule text (i + 1) (if mode = 2 then 1 else if JSString.slice text i (i + 1) = "\"" then 0 else if JSString.slice text i (i + 1) = "\\" then 2 else 1) := by
  rw [Pure.commaRule]
  simp [Nat.not_le.mpr h, hm]

/-- In code, a comma that closes after whitespace is dropped. -/
theorem comma_drop (text : String) (i mode : Nat) (h : i < text.length) (hm : ¬(mode = 1 ∨ mode = 2))
    (hc : JSString.slice text i (i + 1) = "," ∧ Pure.closesAfterSpace text (i + 1) = true) :
    Pure.commaRule text i mode = Pure.commaRule text (i + 1) 0 := by
  rw [Pure.commaRule]
  simp [Nat.not_le.mpr h, hm, hc.1, hc.2]

/-- In code, any other character is kept, and a quote opens a string. -/
theorem comma_keep (text : String) (i mode : Nat) (h : i < text.length) (hm : ¬(mode = 1 ∨ mode = 2))
    (hc : ¬(JSString.slice text i (i + 1) = "," ∧ Pure.closesAfterSpace text (i + 1) = true)) :
    Pure.commaRule text i mode =
      JSString.slice text i (i + 1) ++ Pure.commaRule text (i + 1) (if JSString.slice text i (i + 1) = "\"" then 1 else 0) := by
  rw [Pure.commaRule]
  simp only [Nat.not_le.mpr h, ite_false, hm, hc]

end JsoncRules
