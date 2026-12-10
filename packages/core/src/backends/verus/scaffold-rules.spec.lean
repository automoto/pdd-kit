import «scaffold-rules.types»

/-!
Lemmas for the proofs of `scaffold-rules.ts`: one step of each recursive specification (`Pure.spaceEnd`,
`Pure.spaceStart`, `Pure.headerFrom`, `Pure.tableEndFrom`, `Pure.anyLineFrom`), which the loops' proofs use.
-/

namespace ScaffoldRules

theorem spaceEnd_skip (s : String) (i : Nat) (hi : i < s.length)
    (h : Pure.isSpace (JSString.slice s ↑i (↑i + 1)) = true) :
    Pure.spaceEnd s (i + 1) = Pure.spaceEnd s i := by
  conv_rhs => rw [Pure.spaceEnd]
  simp [show ¬ (i ≥ s.length) by omega, h]

theorem spaceEnd_here (s : String) (i : Nat)
    (h : ¬(i < s.length ∧ Pure.isSpace (JSString.slice s ↑i (↑i + 1)) = true)) :
    Pure.spaceEnd s i = i := by
  rw [Pure.spaceEnd]
  by_cases hl : i ≥ s.length
  · simp [hl]
  · have hs : Pure.isSpace (JSString.slice s ↑i (↑i + 1)) = false := by
      by_contra hc; exact h ⟨by omega, by simpa using hc⟩
    simp [hl, hs]

theorem spaceStart_skip (s : String) (j : Nat) (hj : 0 < j)
    (h : Pure.isSpace (JSString.slice s (↑j - 1) ↑j) = true) :
    Pure.spaceStart s (j - 1) = Pure.spaceStart s j := by
  conv_rhs => rw [Pure.spaceStart]
  simp [show j ≠ 0 by omega, h]

theorem spaceStart_here (s : String) (j : Nat)
    (h : ¬(0 < j ∧ Pure.isSpace (JSString.slice s (↑j - 1) ↑j) = true)) :
    Pure.spaceStart s j = j := by
  rw [Pure.spaceStart]
  by_cases hj : j = 0
  · simp [hj]
  · have hs : Pure.isSpace (JSString.slice s (↑j - 1) ↑j) = false := by
      by_contra hc; exact h ⟨by omega, by simpa using hc⟩
    simp [hj, hs]

theorem headerFrom_skip (lines : Array String) (header : String) (k : Nat) (hk : k < lines.size)
    (h : Pure.trimmedOf lines[k]! ≠ "[" ++ header ++ "]") :
    Pure.headerFrom lines header (k + 1) = Pure.headerFrom lines header k := by
  conv_rhs => rw [Pure.headerFrom]
  simp [show ¬ (k ≥ lines.size) by omega, h]

theorem headerFrom_found (lines : Array String) (header : String) (k : Nat) (hk : k < lines.size)
    (h : Pure.trimmedOf lines[k]! = "[" ++ header ++ "]") :
    Pure.headerFrom lines header k = k := by
  rw [Pure.headerFrom]
  simp [show ¬ (k ≥ lines.size) by omega, h]

theorem headerFrom_end (lines : Array String) (header : String) (k : Nat) (hk : lines.size ≤ k) :
    Pure.headerFrom lines header k = -1 := by
  rw [Pure.headerFrom]
  simp [show k ≥ lines.size by omega]

theorem tableEndFrom_skip (lines : Array String) (k : Nat) (hk : k < lines.size)
    (h : Pure.opensTable lines[k]! = false) :
    Pure.tableEndFrom lines (k + 1) = Pure.tableEndFrom lines k := by
  conv_rhs => rw [Pure.tableEndFrom]
  simp [show ¬ (k ≥ lines.size) by omega, h]

theorem tableEndFrom_here (lines : Array String) (k : Nat) (hk : k ≤ lines.size)
    (h : ¬(k < lines.size ∧ Pure.opensTable lines[k]! = false)) :
    Pure.tableEndFrom lines k = k := by
  rw [Pure.tableEndFrom]
  by_cases hl : k ≥ lines.size
  · simp [hl]; omega
  · have hs : Pure.opensTable lines[k]! = true := by
      by_contra hc; exact h ⟨by omega, by simpa using hc⟩
    simp [hl, hs]

theorem anyLineFrom_skip (lines : Array String) (k j : Nat) (test : LineTest) (key marks : String)
    (hk : k < j) (hs : k < lines.size) (h : Pure.lineHas lines[k]! test key marks = false) :
    Pure.anyLineFrom lines (k + 1) j test key marks = Pure.anyLineFrom lines k j test key marks := by
  conv_rhs => rw [Pure.anyLineFrom]
  simp [show ¬ (k ≥ j ∨ k ≥ lines.size) by omega, h]

theorem anyLineFrom_found (lines : Array String) (k j : Nat) (test : LineTest) (key marks : String)
    (hk : k < j) (hs : k < lines.size) (h : Pure.lineHas lines[k]! test key marks = true) :
    Pure.anyLineFrom lines k j test key marks = true := by
  rw [Pure.anyLineFrom]
  simp [show ¬ (k ≥ j ∨ k ≥ lines.size) by omega, h]

theorem anyLineFrom_end (lines : Array String) (k j : Nat) (test : LineTest) (key marks : String)
    (h : k ≥ j ∨ k ≥ lines.size) :
    Pure.anyLineFrom lines k j test key marks = false := by
  rw [Pure.anyLineFrom]
  simp [h]

end ScaffoldRules
