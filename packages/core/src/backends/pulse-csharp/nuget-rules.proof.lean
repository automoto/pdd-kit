import «nuget-rules.def»

set_option velvet.semantics.termination "total"

prove_correct hasKey by
  velvet_vcgen [hasKey] with finish

prove_correct packageAccepted by
  velvet_vcgen [packageAccepted] with finish

namespace NugetRules

/-- A property holds below `k + 1` exactly when it holds below `k` and at `k`. -/
theorem forall_lt_succ {P : Nat → Prop} (k : Nat) : (∀ m < k + 1, P m) ↔ (∀ m < k, P m) ∧ P k := by
  constructor
  · intro h
    exact ⟨fun m hm => h m (by omega), h k (by omega)⟩
  · rintro ⟨h, hk⟩ m hm
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with h' | rfl
    · exact h m h'
    · exact hk

end NugetRules

prove_correct copyAllowed by
  velvet_vcgen [copyAllowed] with (expose_names; try finish)
  all_goals (simp only [NugetRules.forall_lt_succ] at *; grind)
