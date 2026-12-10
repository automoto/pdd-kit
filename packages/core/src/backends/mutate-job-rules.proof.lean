import «mutate-job-rules.def»

set_option velvet.semantics.termination "total"

prove_correct checkOutcome by
  velvet_vcgen [checkOutcome] with (expose_names; try finish)
  all_goals (try unfold Pure.checkOutcome); all_goals (try grind)

prove_correct settledOutcome by
  velvet_vcgen [settledOutcome] with (expose_names; try finish)
  all_goals (try unfold Pure.settledOutcome); all_goals (try grind)

prove_correct rerunsAlone by
  velvet_vcgen [rerunsAlone] with (expose_names; try finish)
  all_goals (simp only [Pure.rerunsAlone, Pure.settledOutcome]; cases outcome <;> simp)

prove_correct workerCount by
  velvet_vcgen [workerCount] with (expose_names; try finish)
  all_goals (try unfold Pure.workerCount); all_goals (try grind)

prove_correct takesNext by
  velvet_vcgen [takesNext] with (expose_names; try finish)
  all_goals (try unfold Pure.takesNext); all_goals (try grind)

prove_correct reportedLength by
  velvet_vcgen [reportedLength] with (expose_names; try finish)
  · by_cases hs : stop = true
    · have h4 := invariant_4 hs
      have hk : 0 < k := h4.2.1
      right; right
      refine ⟨h4.1, by exact_mod_cast hk, ?_⟩
      have e : ((k : Int) - 1).toNat = k - 1 := by omega
      rw [e]; exact h4.2.2.1
    · by_cases hk : k < has.size
      · right; left
        simp only [Int.toNat_natCast]
        simpa [hs, hk] using h_done_with
      · left; exact_mod_cast (show k = has.size by omega)
  · intro hi j hj
    have hj' : j + 1 < k := by exact_mod_cast hj
    by_cases hs : stop = true
    · exact (invariant_4 hs).2.2.2 j hj'
    · exact invariant_3 hs hi j (by omega)

prove_correct stoppedReason by
  velvet_vcgen [stoppedReason] with (expose_names; try finish)
  all_goals (try unfold Pure.stoppedReason); all_goals (try grind)
