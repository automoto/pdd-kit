import «replay-rules.def»

set_option velvet.semantics.termination "total"

namespace ReplayRules

/-- The count from `k` on is never negative, and is zero exactly when every verdict from `k` on agrees. -/
theorem disagreements_zero (verdicts : Array String) :
    ∀ n k, verdicts.size - k = n →
      0 ≤ Pure.disagreementsFrom verdicts k ∧
      (Pure.disagreementsFrom verdicts k = 0 ↔ ∀ j, k ≤ j → j < verdicts.size → verdicts[j]! = "agrees") := by
  intro n
  induction n with
  | zero =>
    intro k hk
    unfold Pure.disagreementsFrom
    simp only [show k ≥ verdicts.size by omega, ite_true]
    refine ⟨le_refl _, ?_⟩
    simp only [true_iff]
    intro j hj hj'
    omega
  | succ n ih =>
    intro k hk
    have ⟨hnn, hiff⟩ := ih (k + 1) (by omega)
    unfold Pure.disagreementsFrom
    simp only [show ¬ k ≥ verdicts.size by omega, ite_false]
    by_cases ha : verdicts[k]! = "agrees"
    · simp only [ha, ite_true, zero_add]
      refine ⟨hnn, ?_⟩
      rw [hiff]
      constructor
      · intro h j hj hj'
        rcases Nat.eq_or_lt_of_le hj with rfl | hlt
        · exact ha
        · exact h j hlt hj'
      · intro h j hj hj'
        exact h j (by omega) hj'
    · simp only [ha, ite_false]
      refine ⟨by omega, ?_⟩
      constructor
      · intro h
        omega
      · intro h
        exact absurd (h k (le_refl _) (by omega)) ha

end ReplayRules

prove_correct traceVerdict by
  velvet_vcgen [traceVerdict] with (expose_names; try finish)
  all_goals
    unfold Pure.traceVerdict
    split_ifs <;> simp_all

prove_correct disagreementsFrom by
  velvet_vcgen [disagreementsFrom] with finish

prove_correct disagreementCount by
  velvet_vcgen [disagreementCount] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_2]
    unfold Pure.disagreementsFrom
    simp [show i ≥ verdicts.size by omega]
  all_goals
    rw [← invariant_2]
    conv => rhs; unfold Pure.disagreementsFrom
    simp only [show ¬ i ≥ verdicts.size by omega, ite_false]
    simp_all
    try rw [Int.add_assoc]

prove_correct replayPasses by
  velvet_vcgen [replayPasses] with (expose_names; try finish)
  subst_vars
  have ⟨_, hiff⟩ := ReplayRules.disagreements_zero verdicts _ 0 rfl
  simp only [decide_eq_true_eq] at *
  rw [hiff]
  constructor
  · intro h
    exact ⟨if_cond, fun k hk => h k (Nat.zero_le _) hk⟩
  · intro ⟨_, h⟩ j _ hj
    exact h j hj

prove_correct spotAllAgreePasses by
  velvet_vcgen [spotAllAgreePasses] with (expose_names; try finish)

prove_correct spotOneErrorFails by
  velvet_vcgen [spotOneErrorFails] with (expose_names; try finish)
  all_goals
    revert ensures_1
    cases a <;> decide

prove_correct spotOneDisagreementFails by
  velvet_vcgen [spotOneDisagreementFails] with (expose_names; try finish)

prove_correct spotNoTracesFails by
  velvet_vcgen [spotNoTracesFails] with (expose_names; try finish)

prove_correct spotCount by
  velvet_vcgen [spotCount] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel
