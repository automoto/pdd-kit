import «commit-link-rules.types»

/-! Facts the proofs of `commit-link-rules.ts` need: one step of each pure reader, as the loops take it. -/

namespace CommitLinkRules

theorem runEndFrom_stop (s : String) (i : Nat) (kind : Int)
    (h : ¬ (i < s.length ∧ Pure.inClass (JSString.slice s i (i + 1)) kind = true)) :
    Pure.runEndFrom s i kind = i := by
  rw [Pure.runEndFrom]
  by_cases hi : i ≥ s.length
  · simp [hi]
  · have hc : Pure.inClass (JSString.slice s i (i + 1)) kind = false := by
      cases e : Pure.inClass (JSString.slice s i (i + 1)) kind
      · rfl
      · exact absurd ⟨by omega, e⟩ h
    simp [hi, hc]

theorem runEndFrom_step (s : String) (i : Nat) (kind : Int)
    (hi : i < s.length) (hc : Pure.inClass (JSString.slice s i (i + 1)) kind = true) :
    Pure.runEndFrom s i kind = Pure.runEndFrom s (i + 1) kind := by
  rw [Pure.runEndFrom]
  have : ¬ i ≥ s.length := by omega
  simp [this, hc]

theorem refAfterSlash_stop (s : String) (q fr : Nat)
    (h : ¬ (q < s.length ∧ Pure.inClass (JSString.slice s q (q + 1)) 4 = false)) :
    Pure.refAfterSlash s q fr = Pure.refFrom s fr := by
  rw [Pure.refAfterSlash]
  by_cases hq : q ≥ s.length
  · simp [hq]
  · have hc : Pure.inClass (JSString.slice s q (q + 1)) 4 = true := by
      cases e : Pure.inClass (JSString.slice s q (q + 1)) 4
      · exact absurd ⟨by omega, e⟩ h
      · rfl
    simp [hq, hc]

theorem refAfterSlash_found (s : String) (q fr : Nat) (hq : q < s.length)
    (hc : Pure.inClass (JSString.slice s q (q + 1)) 4 = false)
    (hs : JSString.slice s q (q + 1) = "/") (hr : Pure.refFrom s (q + 1) ≠ "") :
    Pure.refAfterSlash s q fr = Pure.refFrom s (q + 1) := by
  rw [Pure.refAfterSlash]
  have h1 : ¬ (q ≥ s.length ∨ Pure.inClass (JSString.slice s q (q + 1)) 4 = true) := by
    rw [hc]; simp; omega
  split
  · rename_i h; exact absurd h h1
  · split
    · rfl
    · rename_i h; exact absurd ⟨hs, hr⟩ h

theorem refAfterSlash_skip (s : String) (q fr : Nat) (hq : q < s.length)
    (hc : Pure.inClass (JSString.slice s q (q + 1)) 4 = false)
    (hn : ¬ (JSString.slice s q (q + 1) = "/" ∧ Pure.refFrom s (q + 1) ≠ "")) :
    Pure.refAfterSlash s q fr = Pure.refAfterSlash s (q + 1) fr := by
  rw [Pure.refAfterSlash]
  have h1 : ¬ (q ≥ s.length ∨ Pure.inClass (JSString.slice s q (q + 1)) 4 = true) := by
    rw [hc]; simp; omega
  split
  · rename_i h; exact absurd h h1
  · rfl

theorem dashFrom_stop (parts : Array String) (i : Nat) (h : ¬ (i < parts.size ∧ parts[i]! ≠ "-")) :
    Pure.dashFrom parts i = i := by
  rw [Pure.dashFrom]
  by_cases hi : i ≥ parts.size
  · simp [hi]
  · have : parts[i]! = "-" := by
      by_contra hne; exact h ⟨by omega, hne⟩
    simp [hi, this]

theorem dashFrom_step (parts : Array String) (i : Nat) (hi : i < parts.size) (hd : parts[i]! ≠ "-") :
    Pure.dashFrom parts i = Pure.dashFrom parts (i + 1) := by
  rw [Pure.dashFrom]
  have : ¬ i ≥ parts.size := by omega
  simp [this, hd]

end CommitLinkRules
