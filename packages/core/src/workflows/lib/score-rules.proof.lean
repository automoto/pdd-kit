import «score-rules.def»

set_option velvet.semantics.termination "total"

prove_correct stopReason by
  velvet_vcgen [stopReason] with finish [Pure.stopReason]

prove_correct tooManyTimeouts by
  velvet_vcgen [tooManyTimeouts] with finish [Pure.tooManyTimeouts]

prove_correct fullRunProblem by
  velvet_vcgen [fullRunProblem] with (expose_names; try finish [Pure.fullRunProblem, Pure.stopReason, Pure.tooManyTimeouts])
  all_goals
    intros
    cases stopped <;> simp only [Pure.fullRunProblem, Pure.stopReason, Pure.tooManyTimeouts] at * <;>
      split_ifs at * <;> simp_all [String.append_assoc]

/-- The full-run rule gives no problem only for a full run: one that isn't partial, names no stop, ran every mutant it
chose, reused none from a cache, ended none abnormally and timed out at most a tenth. The contract's messages imply it;
this states it, for counts of at least 0. -/
theorem fullRunProblem_accepts_only_full_runs («partial» hasStop : Bool) (stopped : Stop)
    (generated planned cached errors timedOut mutants : Int) (h_cached : cached ≥ 0) (h_errors : errors ≥ 0)
    (h : Pure.fullRunProblem «partial» hasStop stopped generated planned cached errors timedOut mutants = "") :
    «partial» = false ∧ hasStop = false ∧ planned = generated ∧ cached = 0 ∧ errors = 0 ∧ timedOut * 10 ≤ mutants := by
  cases stopped <;> simp only [Pure.fullRunProblem, Pure.stopReason, Pure.tooManyTimeouts] at h <;>
    split_ifs at h <;> simp_all [String.append_eq_empty_iff, String.append_assoc] <;> omega

prove_correct scoredMutants by
  velvet_vcgen [scoredMutants] with finish [Pure.scoredMutants]

prove_correct requiredRuns by
  velvet_vcgen [requiredRuns] with finish [Pure.requiredRuns]

prove_correct claimsTooMany by
  velvet_vcgen [claimsTooMany] with finish [Pure.claimsTooMany]

prove_correct mutantsWanted by
  velvet_vcgen [mutantsWanted] with finish [Pure.mutantsWanted]

prove_correct countProblem by
  velvet_vcgen [countProblem] with finish [Pure.countProblem]

/-- The count bar finds no problem only when every bar passes: a site to mutate, a judged mutant when any ran, at most
half unviable, and as many judged as wanted. The contract's other clauses imply it; this states it. -/
theorem countProblem_none_only_when_every_bar_passes (available mutants judged unviable wanted : Int)
    (h : Pure.countProblem available mutants judged unviable wanted = CountProblem.none) :
    available ≠ 0 ∧ ¬(mutants > 0 ∧ judged = 0) ∧ unviable * 2 ≤ mutants ∧ judged ≥ wanted := by
  simp only [Pure.countProblem] at h
  split_ifs at h
  simp_all

prove_correct settledStatus by
  velvet_vcgen [settledStatus] with finish [Pure.settledStatus]

prove_correct standing by
  velvet_vcgen [standing] with (expose_names; try finish [Pure.standing])
  all_goals
    cases status <;> simp_all [Pure.standing]

prove_correct gateStatus by
  velvet_vcgen [gateStatus] with finish [Pure.gateStatus]
