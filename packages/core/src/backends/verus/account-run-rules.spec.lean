import «account-run-rules.types»

/-! How each reader advances: at its end, or at a character that stops it, it gives where it is, and before that it reads
one more character. -/

namespace AccountRunRules

theorem firstFrom_step (s : String) (i : Nat) (c : String) (h1 : i < s.length) (h2 : ¬JSString.slice s i (i + 1) = c) :
    Pure.firstFrom s i c = Pure.firstFrom s (i + 1) c := by
  rw [Pure.firstFrom]
  simp [Nat.not_le.mpr h1, h2]

theorem firstFrom_stop (s : String) (i : Nat) (c : String) (h : ¬(i < s.length ∧ ¬JSString.slice s i (i + 1) = c)) :
    Pure.firstFrom s i c = if i < s.length then i else s.length := by
  rw [Pure.firstFrom]
  by_cases h1 : i < s.length
  · have h2 : JSString.slice s i (i + 1) = c := by
      by_contra h2; exact h ⟨h1, h2⟩
    simp [Nat.not_le.mpr h1, h2]
  · simp [Nat.le_of_not_lt h1, h1]

theorem digitsEndFrom_step (s : String) (i : Nat) (h1 : i < s.length)
    (h2 : 0 ≤ JSString.indexOf "0123456789" (JSString.slice s i (i + 1))) :
    Pure.digitsEndFrom s i = Pure.digitsEndFrom s (i + 1) := by
  rw [Pure.digitsEndFrom]
  simp [Nat.not_le.mpr h1, Int.not_lt.mpr h2]

theorem digitsEndFrom_stop (s : String) (i : Nat)
    (h : ¬(i < s.length ∧ 0 ≤ JSString.indexOf "0123456789" (JSString.slice s i (i + 1)))) :
    Pure.digitsEndFrom s i = i := by
  rw [Pure.digitsEndFrom]
  by_cases h1 : i < s.length
  · have h2 : JSString.indexOf "0123456789" (JSString.slice s i (i + 1)) < 0 := by
      by_contra h2; exact h ⟨h1, Int.not_lt.mp h2⟩
    simp [Nat.not_le.mpr h1, h2]
  · simp [Nat.le_of_not_lt h1]

theorem codesEndFrom_step (s : String) (i : Nat) (h1 : i < s.length)
    (h2 : 0 ≤ JSString.indexOf "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" (JSString.slice s i (i + 1))) :
    Pure.codesEndFrom s i = Pure.codesEndFrom s (i + 1) := by
  rw [Pure.codesEndFrom]
  simp [Nat.not_le.mpr h1, Int.not_lt.mpr h2]

theorem codesEndFrom_stop (s : String) (i : Nat)
    (h : ¬(i < s.length ∧ 0 ≤ JSString.indexOf "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" (JSString.slice s i (i + 1)))) :
    Pure.codesEndFrom s i = i := by
  rw [Pure.codesEndFrom]
  by_cases h1 : i < s.length
  · have h2 : JSString.indexOf "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" (JSString.slice s i (i + 1)) < 0 := by
      by_contra h2; exact h ⟨h1, Int.not_lt.mp h2⟩
    simp [Nat.not_le.mpr h1, h2]
  · simp [Nat.le_of_not_lt h1]

theorem decimalFrom_empty (s : String) (a : Nat) : Pure.decimalFrom s a a = 0 := by
  rw [Pure.decimalFrom]; simp

theorem decimalFrom_step (s : String) (a i : Nat) (h : a ≤ i) :
    Pure.decimalFrom s a (i + 1) = Pure.decimalFrom s a i * 10 + JSString.indexOf "0123456789" (JSString.slice s i (i + 1)) := by
  rw [Pure.decimalFrom]
  simp [show ¬(i + 1 ≤ a) by omega]

end AccountRunRules

namespace AccountRunRules

/-! What a pushed place keeps of the drift list's facts: it is the place just compared, past every place before it. -/

theorem getElem!_push_lt (a : Array Int) (x : Int) (j : Nat) (h : j < a.size) : (a.push x)[j]! = a[j]! := by
  rw [getElem!_pos (a.push x) j (by rw [Array.size_push]; omega), getElem!_pos a j h, Array.getElem_push_lt h]

theorem getElem!_push_eq (a : Array Int) (x : Int) : (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by rw [Array.size_push]; omega), Array.getElem_push_eq]

theorem drift_places_push (before after : Array String) (drift : Array Int) (p : Nat)
    (h5 : ∀ j < drift.size, ¬drift[j]! = -1 → 0 ≤ drift[j]! ∧ drift[j]! < ↑p ∧ ¬before[drift[j]!.toNat]! = after[drift[j]!.toNat]!)
    (hd : ¬before[p]! = after[p]!) :
    ∀ j < (drift.push ↑p).size, ¬(drift.push ↑p)[j]! = -1 →
      0 ≤ (drift.push ↑p)[j]! ∧ (drift.push ↑p)[j]! < ↑(p + 1) ∧ ¬before[(drift.push ↑p)[j]!.toNat]! = after[(drift.push ↑p)[j]!.toNat]! := by
  intro j hj hn
  rw [Array.size_push] at hj
  by_cases hjr : j < drift.size
  · rw [getElem!_push_lt drift _ j hjr] at hn ⊢
    obtain ⟨h0, hlt, hne⟩ := h5 j hjr hn
    exact ⟨h0, lt_of_lt_of_le hlt (by exact_mod_cast Nat.le_succ p), hne⟩
  · have hje : j = drift.size := by omega
    subst hje
    rw [getElem!_push_eq]
    refine ⟨by omega, by exact_mod_cast Nat.lt_succ_self p, ?_⟩
    simpa using hd

theorem drift_sorted_push (drift : Array Int) (p : Nat)
    (h6 : ∀ (j : ℕ), j + 1 < drift.size → drift[j]! < drift[j + 1]!)
    (hlast : ∀ j < drift.size, drift[j]! < ↑p) :
    ∀ (j : ℕ), j + 1 < (drift.push ↑p).size → (drift.push ↑p)[j]! < (drift.push ↑p)[j + 1]! := by
  intro j hj
  rw [Array.size_push] at hj
  rw [getElem!_push_lt drift _ j (by omega)]
  by_cases h : j + 1 < drift.size
  · rw [getElem!_push_lt drift _ (j + 1) h]; exact h6 j h
  · have hje : j + 1 = drift.size := by omega
    rw [hje, getElem!_push_eq]; exact hlast j (by omega)

end AccountRunRules
