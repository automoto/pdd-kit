import «pal-output-rules.types»

namespace PalOutputRules

/-- A digit run from `k` up to `e`, read one character at a time, is every character there being a digit. -/
theorem digitsFrom_iff (s : String) (k e : Nat) :
    Pure.digitsFrom s k e = true ↔ ∀ j, k ≤ j → j < e → Pure.isDigit (JSString.slice s j (j + 1)) = true := by
  rw [Pure.digitsFrom]
  split
  · simp only [true_iff]; intro j h1 h2; omega
  · split
    · rename_i hk hw
      simp only [Bool.false_eq_true, false_iff, not_forall]
      exact ⟨k, le_refl k, by omega, by simpa using hw⟩
    · rename_i hk hw
      rw [digitsFrom_iff s (k + 1) e]
      constructor
      · intro h j h1 h2
        by_cases hj : j = k
        · subst hj; simpa using hw
        · exact h j (by omega) h2
      · intro h j h1 h2
        exact h j (by omega) h2
termination_by e - k

/-- Where white space from `k` ends is never past the text's end. -/
theorem spaceEnd_le (s : String) (k : Nat) : Pure.spaceEnd s k ≤ s.length := by
  rw [Pure.spaceEnd]
  split
  · omega
  · split
    · omega
    · exact spaceEnd_le s (k + 1)
termination_by s.length - k

/-- Where white space from `k` ends is never before `k`, inside the text. -/
theorem spaceEnd_ge (s : String) (k : Nat) (hk : k ≤ s.length) : k ≤ Pure.spaceEnd s k := by
  rw [Pure.spaceEnd]
  split
  · omega
  · split
    · omega
    · have := spaceEnd_ge s (k + 1) (by omega); omega
termination_by s.length - k

/-- Every character from `k` up to where the white space ends is white space. -/
theorem spaceEnd_spaces (s : String) (k : Nat) :
    ∀ i, k ≤ i → i < Pure.spaceEnd s k → Pure.isSpace (JSString.slice s i (i + 1)) = true := by
  intro i h1 h2
  rw [Pure.spaceEnd] at h2
  split at h2
  · rename_i hk; omega
  · split at h2
    · omega
    · rename_i hk hw
      by_cases hik : i = k
      · subst hik; simpa using hw
      · exact spaceEnd_spaces s (k + 1) i (by omega) h2
termination_by s.length - k

/-- Where the white space ends inside the text, the character there isn't white space. -/
theorem spaceEnd_stop (s : String) (k : Nat) (h : Pure.spaceEnd s k < s.length) :
    Pure.isSpace (JSString.slice s (Pure.spaceEnd s k) (Pure.spaceEnd s k + 1)) = false := by
  rw [Pure.spaceEnd] at h ⊢
  split at h
  · omega
  · rename_i hk
    simp only [hk, ↓reduceIte]
    split at h
    · rename_i hw
      simp only [hw]
      simpa using hw
    · rename_i hw
      simp only [hw, ↓reduceIte]
      exact spaceEnd_stop s (k + 1) h
termination_by s.length - k

/-- White space from `k` ends at `j` when every character from `k` up to `j` is white space and the one at `j` isn't. -/
theorem spaceEnd_eq (s : String) (k j : Nat) (hkj : k ≤ j) (hj : j < s.length)
    (hsp : ∀ i, k ≤ i → i < j → Pure.isSpace (JSString.slice s i (i + 1)) = true)
    (hn : Pure.isSpace (JSString.slice s j (j + 1)) = false) : Pure.spaceEnd s k = j := by
  rw [Pure.spaceEnd]
  split
  · omega
  · split
    · rename_i hk hw
      by_cases hkj' : k = j
      · exact hkj'
      · have := hsp k (le_refl k) (by omega); simp_all
    · rename_i hk hw
      by_cases hkj' : k = j
      · subst hkj'; simp_all
      · exact spaceEnd_eq s (k + 1) j (by omega) hj (fun i h1 h2 => hsp i (by omega) h2) hn
termination_by j - k

end PalOutputRules
