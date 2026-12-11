import «fstar-lib-rules.types»

/-! What the proofs of the F* library rules need: `marked`, the flag rule, read as the proposition it decides. -/

namespace FstarLibRules

theorem marked_iff (f : Array Bool) (x : Int) : Pure.marked f x = true ↔ 0 ≤ x ∧ x < f.size ∧ f[x.toNat]! = true := by
  simp [Pure.marked]

end FstarLibRules
