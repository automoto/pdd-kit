import «install-rules.types»

/-!
Lemmas for the proofs of `install-rules.ts`: one step of `Pure.fieldFrom`, `Pure.fieldEnd`, `Pure.fieldStart` and
`Pure.atLeastFrom`, which the loops in `readField`, `nextStart` and `glibcAtLeast` follow, and a bound over two floors,
which a spot's contract names.
-/

namespace InstallRules

theorem fieldFrom_stop (s : String) (i : Nat) (acc : Int)
    (h : ¬ (i < s.length ∧ JSString.slice s i (i + 1) ≠ ".")) : Pure.fieldFrom s i acc = acc := by
  rw [Pure.fieldFrom]
  by_cases hi : i < s.length
  · have hd : JSString.slice s i (i + 1) = "." := by
      by_contra hne; exact h ⟨hi, hne⟩
    simp [show ¬ (i ≥ s.length) by omega, hd]
  · simp [show i ≥ s.length by omega]

theorem fieldFrom_bad (s : String) (i : Nat) (acc : Int) (hi : i < s.length)
    (hd : JSString.slice s i (i + 1) ≠ ".") (hb : Pure.digitValue (JSString.slice s i (i + 1)) < 0) :
    Pure.fieldFrom s i acc = -1 := by
  rw [Pure.fieldFrom]
  simp [show ¬ (i ≥ s.length) by omega, hd, hb]

theorem fieldFrom_digit (s : String) (i : Nat) (acc : Int) (hi : i < s.length)
    (hd : JSString.slice s i (i + 1) ≠ ".") (hb : ¬ Pure.digitValue (JSString.slice s i (i + 1)) < 0) :
    Pure.fieldFrom s i acc = Pure.fieldFrom s (i + 1) (acc * 10 + Pure.digitValue (JSString.slice s i (i + 1))) := by
  conv_lhs => rw [Pure.fieldFrom]
  simp [show ¬ (i ≥ s.length) by omega, hd, hb]

theorem fieldEnd_stop (s : String) (i : Nat) (hi : i ≤ s.length)
    (h : ¬ (i < s.length ∧ JSString.slice s i (i + 1) ≠ ".")) : Pure.fieldEnd s i = i := by
  rw [Pure.fieldEnd]
  by_cases hl : i < s.length
  · have hd : JSString.slice s i (i + 1) = "." := by
      by_contra hne; exact h ⟨hl, hne⟩
    simp [show ¬ (i ≥ s.length) by omega, hd]
  · simp [show i ≥ s.length by omega]; omega

theorem fieldEnd_step (s : String) (i : Nat) (hi : i < s.length) (hd : JSString.slice s i (i + 1) ≠ ".") :
    Pure.fieldEnd s i = Pure.fieldEnd s (i + 1) := by
  conv_lhs => rw [Pure.fieldEnd]
  simp [show ¬ (i ≥ s.length) by omega, hd]

theorem fieldStart_succ (s : String) (k : Nat) :
    Pure.fieldStart s (k + 1) =
      if Pure.fieldStart s k > s.length then Pure.fieldStart s k else Pure.fieldEnd s (Pure.fieldStart s k) + 1 := by
  conv_lhs => rw [Pure.fieldStart]
  simp

theorem fieldAt_eq (s : String) (k : Nat) :
    (if Pure.fieldStart s k > s.length then 0 else Pure.fieldFrom s (Pure.fieldStart s k) 0) = Pure.fieldAt s k := by
  unfold Pure.fieldAt
  rfl

theorem atLeastFrom_end (h n : String) (k : Nat) (hk : h.length + n.length < k) :
    Pure.atLeastFrom h n k = true := by
  rw [Pure.atLeastFrom]
  simp [hk]

theorem atLeastFrom_bad (h n : String) (k : Nat) (hk : k ≤ h.length + n.length)
    (hb : Pure.fieldAt h k < 0 ∨ Pure.fieldAt n k < 0) : Pure.atLeastFrom h n k = false := by
  rw [Pure.atLeastFrom]
  simp only [show ¬ (k > h.length + n.length) by omega, ↓reduceIte]
  simp [hb]

theorem atLeastFrom_diff (h n : String) (k : Nat) (hk : k ≤ h.length + n.length)
    (hg : ¬ (Pure.fieldAt h k < 0 ∨ Pure.fieldAt n k < 0)) (hd : Pure.fieldAt h k ≠ Pure.fieldAt n k) :
    Pure.atLeastFrom h n k = decide (Pure.fieldAt n k < Pure.fieldAt h k) := by
  rw [Pure.atLeastFrom]
  simp only [show ¬ (k > h.length + n.length) by omega, ↓reduceIte]
  simp [hg, hd]

theorem atLeastFrom_same (h n : String) (k : Nat) (hk : k ≤ h.length + n.length)
    (hg : ¬ (Pure.fieldAt h k < 0 ∨ Pure.fieldAt n k < 0)) (he : Pure.fieldAt h k = Pure.fieldAt n k) :
    Pure.atLeastFrom h n k = Pure.atLeastFrom h n (k + 1) := by
  conv_lhs => rw [Pure.atLeastFrom]
  have hn : ¬ Pure.fieldAt n k < 0 := fun hlt => hg (Or.inr hlt)
  simp only [show ¬ (k > h.length + n.length) by omega, ↓reduceIte]
  simp [he, hn]

theorem forall_le_one (P : Nat → Prop) : (∀ j, j ≤ 1 → P j) ↔ P 0 ∧ P 1 := by
  constructor
  · intro h; exact ⟨h 0 (by omega), h 1 (by omega)⟩
  · intro ⟨h0, h1⟩ j hj
    match j, hj with
    | 0, _ => exact h0
    | 1, _ => exact h1

end InstallRules
