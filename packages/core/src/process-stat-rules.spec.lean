import «process-stat-rules.types»

/-!
Lemmas for the proofs of `process-stat-rules.ts`: one step of each recursive specification (`Pure.parenEnd`,
`Pure.spaceEnd`, `Pure.wordEnd`, `Pure.allDigits`, `Pure.digitsValue`), the bounds the runtime loops need, and the
facts about `JSString.indexOf` on the digits.
-/

namespace ProcessStatRules

theorem parenEnd_le (s : String) (n : Nat) : Pure.parenEnd s n ≤ n := by
  induction n with
  | zero => rw [Pure.parenEnd]; simp
  | succ m ih =>
    rw [Pure.parenEnd]
    simp only [Nat.add_sub_cancel]
    split_ifs <;> omega

theorem parenEnd_skip (s : String) (n : Nat) (hn : 0 < n) (h : JSString.slice s (↑n - 1) ↑n ≠ ")") :
    Pure.parenEnd s (n - 1) = Pure.parenEnd s n := by
  conv_rhs => rw [Pure.parenEnd]
  simp [show n ≠ 0 by omega, h]

theorem parenEnd_here (s : String) (n : Nat) (h : ¬(0 < n ∧ JSString.slice s (↑n - 1) ↑n ≠ ")")) :
    Pure.parenEnd s n = n := by
  rw [Pure.parenEnd]
  by_cases hn : n = 0
  · simp [hn]
  · have hs : JSString.slice s (↑n - 1) ↑n = ")" := by
      by_contra hc; exact h ⟨by omega, hc⟩
    simp [hn, hs]

theorem spaceEnd_le (s : String) (i : Nat) (h : i ≤ s.length) : Pure.spaceEnd s i ≤ s.length := by
  rw [Pure.spaceEnd]
  split_ifs with h1 h2
  · omega
  · exact spaceEnd_le s (i + 1) (by omega)
  · omega
termination_by s.length - i

theorem wordEnd_le (s : String) (i : Nat) (h : i ≤ s.length) : Pure.wordEnd s i ≤ s.length := by
  rw [Pure.wordEnd]
  split_ifs with h1 h2
  · omega
  · omega
  · exact wordEnd_le s (i + 1) (by omega)
termination_by s.length - i

theorem spaceEnd_skip (s : String) (i : Nat) (hi : i < s.length)
    (h : Pure.isStatSpace (JSString.slice s ↑i (↑i + 1)) = true) :
    Pure.spaceEnd s (i + 1) = Pure.spaceEnd s i := by
  conv_rhs => rw [Pure.spaceEnd]
  simp [show ¬ (i ≥ s.length) by omega, h]

theorem spaceEnd_here (s : String) (i : Nat)
    (h : ¬(i < s.length ∧ Pure.isStatSpace (JSString.slice s ↑i (↑i + 1)) = true)) :
    Pure.spaceEnd s i = i := by
  rw [Pure.spaceEnd]
  by_cases hl : i ≥ s.length
  · simp [hl]
  · have hs : Pure.isStatSpace (JSString.slice s ↑i (↑i + 1)) = false := by
      by_contra hc; exact h ⟨by omega, by simpa using hc⟩
    simp [hl, hs]

theorem wordEnd_skip (s : String) (i : Nat) (hi : i < s.length)
    (h : Pure.isStatSpace (JSString.slice s ↑i (↑i + 1)) = false) :
    Pure.wordEnd s (i + 1) = Pure.wordEnd s i := by
  conv_rhs => rw [Pure.wordEnd]
  simp [show ¬ (i ≥ s.length) by omega, h]

theorem wordEnd_here (s : String) (i : Nat)
    (h : ¬(i < s.length ∧ Pure.isStatSpace (JSString.slice s ↑i (↑i + 1)) = false)) :
    Pure.wordEnd s i = i := by
  rw [Pure.wordEnd]
  by_cases hl : i ≥ s.length
  · simp [hl]
  · have hs : Pure.isStatSpace (JSString.slice s ↑i (↑i + 1)) = true := by
      by_contra hc; exact h ⟨by omega, by simpa using hc⟩
    simp [hl, hs]

theorem allDigits_self (s : String) (i : Nat) : Pure.allDigits s i i = true := by
  rw [Pure.allDigits]; simp

theorem digitsValue_self (s : String) (i : Nat) : Pure.digitsValue s i i = 0 := by
  rw [Pure.digitsValue]; simp

theorem allDigits_succ (s : String) (i k : Nat) (hk : i ≤ k) :
    Pure.allDigits s i (k + 1) =
      (decide (0 ≤ JSString.indexOf "0123456789" (JSString.slice s ↑k (↑k + 1))) && Pure.allDigits s i k) := by
  rw [Pure.allDigits]
  have h1 : ¬ (k + 1 ≤ i) := by omega
  have h2 : ((↑(k + 1) : Int) - 1) = ↑k := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel, Nat.cast_add, Nat.cast_one]
  rw [show ((↑k : Int) + 1 - 1) = ↑k by omega]
  by_cases hd : JSString.indexOf "0123456789" (JSString.slice s ↑k (↑k + 1)) < 0
  · simp [hd]
  · simp [hd]; omega

theorem digitsValue_succ (s : String) (i k : Nat) (hk : i ≤ k) :
    Pure.digitsValue s i (k + 1) =
      Pure.digitsValue s i k * 10 + JSString.indexOf "0123456789" (JSString.slice s ↑k (↑k + 1)) := by
  rw [Pure.digitsValue]
  have h1 : ¬ (k + 1 ≤ i) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel, Nat.cast_add, Nat.cast_one]
  rw [show ((↑k : Int) + 1 - 1) = ↑k by omega]

/-- Every character of an all-digits range is a digit. -/
theorem allDigits_at (s : String) (i j k : Nat) (h : Pure.allDigits s i j = true) (hik : i ≤ k) (hkj : k < j) :
    0 ≤ JSString.indexOf "0123456789" (JSString.slice s ↑k (↑k + 1)) := by
  induction j with
  | zero => omega
  | succ m ih =>
    have hm : i ≤ m := by omega
    rw [allDigits_succ s i m hm] at h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h
    by_cases hkm : k = m
    · subst hkm; exact h.1
    · exact ih h.2 (by omega)

theorem digitsValue_nonneg (s : String) (i j : Nat) (hij : i ≤ j) (h : Pure.allDigits s i j = true) :
    0 ≤ Pure.digitsValue s i j := by
  induction j with
  | zero =>
    have : i = 0 := by omega
    subst this; rw [digitsValue_self]
  | succ m ih =>
    by_cases him : i = m + 1
    · subst him; rw [digitsValue_self]
    · have hm : i ≤ m := by omega
      rw [allDigits_succ s i m hm] at h
      simp only [Bool.and_eq_true, decide_eq_true_eq] at h
      rw [digitsValue_succ s i m hm]
      have := ih hm h.2
      omega

/-- A digit's index in `"0123456789"` is at most 9. -/
theorem digit_le_nine (c : String) (h : 0 ≤ JSString.indexOf "0123456789" c) :
    JSString.indexOf "0123456789" c ≤ 9 := by
  have hne : JSString.indexOf "0123456789" c ≠ -1 := by omega
  by_cases hc : c.toList = []
  · have h0 : JSString.indexOf "0123456789" c = 0 := by
      unfold JSString.indexOf
      simp [hc]
    omega
  · have := (JSString.indexOf_lt_length "0123456789" c hne hc).2
    have hl : ("0123456789" : String).length = 10 := by decide
    rw [hl] at this
    omega

end ProcessStatRules
