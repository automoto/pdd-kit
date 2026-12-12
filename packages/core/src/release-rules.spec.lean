import «release-rules.types»

/-! Lemmas for the proofs of `release-rules.ts`: the base case and step of `Pure.moduleCount`. -/

namespace ReleaseRules

theorem moduleCount_zero (e : Array ArchiveEntry) : Pure.moduleCount e 0 = 0 := by
  rw [Pure.moduleCount]; simp

theorem moduleCount_succ (e : Array ArchiveEntry) (k : Nat) (hk : k < e.size) :
    Pure.moduleCount e (k + 1) = Pure.moduleCount e k + (if Pure.isNativeModule e[k]! = true then 1 else 0) := by
  conv_lhs => rw [Pure.moduleCount]
  have h1 : ¬ (k + 1 = 0 ∨ k + 1 > e.size) := by omega
  simp only [h1, ↓reduceIte, Nat.add_sub_cancel]

end ReleaseRules
