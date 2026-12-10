import «subsection-rules.types»

/-! Facts the proofs of `subsection-rules.ts` need: one step of each pure reader, as the loops take it. -/

namespace SubsectionRules

theorem runEndFrom_stop (text : String) (i : Nat) (kind : Int)
    (h : ¬ (i < text.length ∧ Pure.inClass (JSString.slice text i (i + 1)) kind = true)) :
    Pure.runEndFrom text i kind = i := by
  rw [Pure.runEndFrom]
  by_cases hi : i ≥ text.length
  · simp [hi]
  · have hc : Pure.inClass (JSString.slice text i (i + 1)) kind = false := by
      cases e : Pure.inClass (JSString.slice text i (i + 1)) kind
      · rfl
      · exact absurd ⟨by omega, e⟩ h
    simp [hi, hc]

theorem runEndFrom_step (text : String) (i : Nat) (kind : Int)
    (hi : i < text.length) (hc : Pure.inClass (JSString.slice text i (i + 1)) kind = true) :
    Pure.runEndFrom text i kind = Pure.runEndFrom text (i + 1) kind := by
  rw [Pure.runEndFrom]
  have : ¬ i ≥ text.length := by omega
  simp [this, hc]

theorem decimalOf_succ (digits : String) (n : Nat) :
    Pure.decimalOf digits (n + 1) =
      Pure.decimalOf digits n * 10 + JSString.indexOf "0123456789" (JSString.slice digits n (n + 1)) := by
  rw [Pure.decimalOf]
  simp

/-- A digit's place in `0123456789` is never negative. -/
theorem digit_index (c : String) (h : Pure.inClass c 0 = true) :
    0 ≤ JSString.indexOf "0123456789" c := by
  unfold Pure.inClass at h
  by_cases hl : c.length ≠ 1
  · simp [hl] at h
  · simp [hl] at h
    omega

/-- Over digits, the value is never negative. -/
theorem decimalOf_nonneg (digits : String) (m : Nat)
    (hd : ∀ k : Nat, k < m → Pure.inClass (JSString.slice digits k (k + 1)) 0 = true) :
    0 ≤ Pure.decimalOf digits m := by
  induction m with
  | zero => simp [Pure.decimalOf]
  | succ m ih =>
    rw [decimalOf_succ]
    have := ih (fun k hk => hd k (by omega))
    have hi := digit_index _ (hd m (by omega))
    omega

/-- Over digits, reading more never lowers the value. -/
theorem decimalOf_mono (digits : String) (n m : Nat) (hnm : n ≤ m)
    (hd : ∀ k : Nat, k < m → Pure.inClass (JSString.slice digits k (k + 1)) 0 = true) :
    Pure.decimalOf digits n ≤ Pure.decimalOf digits m := by
  induction m with
  | zero =>
    have : n = 0 := by omega
    subst this; exact le_refl _
  | succ m ih =>
    by_cases h : n = m + 1
    · subst h; exact le_refl _
    · have hle := ih (by omega) (fun k hk => hd k (by omega))
      have h0 := decimalOf_nonneg digits m (fun k hk => hd k (by omega))
      rw [decimalOf_succ]
      have hi := digit_index _ (hd m (by omega))
      omega

end SubsectionRules
