import «mutate-job-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotExitZeroSurvives by
  velvet_vcgen [spotExitZeroSurvives] with (expose_names; try finish)
  unfold Pure.spotExitZeroSurvives
  grind

prove_correct spotExit125Unviable by
  velvet_vcgen [spotExit125Unviable] with (expose_names; try finish)
  unfold Pure.spotExit125Unviable
  grind

prove_correct spotExitOneKills by
  velvet_vcgen [spotExitOneKills] with (expose_names; try finish)
  unfold Pure.spotExitOneKills
  grind

prove_correct spotSignalIsError by
  velvet_vcgen [spotSignalIsError] with (expose_names; try finish)
  unfold Pure.spotSignalIsError
  grind

prove_correct spotExit137IsError by
  velvet_vcgen [spotExit137IsError] with (expose_names; try finish)
  unfold Pure.spotExit137IsError
  grind

prove_correct spotTimeoutFirst by
  velvet_vcgen [spotTimeoutFirst] with (expose_names; try finish)
  unfold Pure.spotTimeoutFirst
  grind

prove_correct spotRerunTimeout by
  velvet_vcgen [spotRerunTimeout] with (expose_names; try finish)
  unfold Pure.spotRerunTimeout
  grind

prove_correct spotNoRerunWhenAlone by
  velvet_vcgen [spotNoRerunWhenAlone] with (expose_names; try finish)
  unfold Pure.spotNoRerunWhenAlone
  grind

prove_correct spotNoRerunKilled by
  velvet_vcgen [spotNoRerunKilled] with (expose_names; try finish)
  unfold Pure.spotNoRerunKilled
  grind

prove_correct spotWorkersLeft by
  velvet_vcgen [spotWorkersLeft] with (expose_names; try finish)
  unfold Pure.spotWorkersLeft
  have h := workerCount_spec 8 5 2
  simp at h
  omega

prove_correct spotWorkersAtLeastOne by
  velvet_vcgen [spotWorkersAtLeastOne] with (expose_names; try finish)
  unfold Pure.spotWorkersAtLeastOne
  have h := workerCount_spec 4 3 3
  simp at h
  omega

prove_correct spotWorkersJobs by
  velvet_vcgen [spotWorkersJobs] with (expose_names; try finish)
  unfold Pure.spotWorkersJobs
  have h := workerCount_spec 2 10 0
  simp at h
  omega

prove_correct spotNoTakeAfterCancel by
  velvet_vcgen [spotNoTakeAfterCancel] with (expose_names; try finish)
  unfold Pure.spotNoTakeAfterCancel
  grind

prove_correct spotNoTakePastSurvivor by
  velvet_vcgen [spotNoTakePastSurvivor] with (expose_names; try finish)
  unfold Pure.spotNoTakePastSurvivor
  grind

prove_correct spotTakesBeforeSurvivor by
  velvet_vcgen [spotTakesBeforeSurvivor] with (expose_names; try finish)
  unfold Pure.spotTakesBeforeSurvivor
  grind

prove_correct spotNoTakeAfterBudget by
  velvet_vcgen [spotNoTakeAfterBudget] with (expose_names; try finish)
  unfold Pure.spotNoTakeAfterBudget
  grind

prove_correct spotReportStopsAtGap by
  velvet_vcgen [spotReportStopsAtGap] with (expose_names; try finish)
  unfold Pure.spotReportStopsAtGap
  simp only []
  have h := reportedLength_spec (#[Outcome.killed, Outcome.killed, Outcome.killed]) #[true, false, true] false rfl
  generalize reportedLength _ _ _ = a at *
  have hs : (#[true, false, true] : Array Bool).size = 3 := rfl
  have : a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by have b := h.1; simp only [hs] at b; omega
  rcases this with e | e | e | e <;> subst e <;> simp_all (config := { decide := true })

prove_correct spotReportStopsAfterSurvivor by
  velvet_vcgen [spotReportStopsAfterSurvivor] with (expose_names; try finish)
  unfold Pure.spotReportStopsAfterSurvivor
  simp only []
  have h := reportedLength_spec (#[Outcome.killed, Outcome.survived, Outcome.killed]) #[true, true, true] true rfl
  generalize reportedLength _ _ _ = a at *
  have hs : (#[true, true, true] : Array Bool).size = 3 := rfl
  have : a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by have b := h.1; simp only [hs] at b; omega
  rcases this with e | e | e | e <;> subst e <;> simp_all (config := { decide := true })
  exact absurd (by decide) (h 1 (by simp))

prove_correct spotReportFullRun by
  velvet_vcgen [spotReportFullRun] with (expose_names; try finish)
  unfold Pure.spotReportFullRun
  simp only []
  have h := reportedLength_spec (#[Outcome.killed, Outcome.survived, Outcome.killed]) #[true, true, true] false rfl
  generalize reportedLength _ _ _ = a at *
  have hs : (#[true, true, true] : Array Bool).size = 3 := rfl
  have : a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 := by have b := h.1; simp only [hs] at b; omega
  rcases this with e | e | e | e <;> subst e <;> simp_all (config := { decide := true })

prove_correct spotStopSurvivor by
  velvet_vcgen [spotStopSurvivor] with (expose_names; try finish)
  unfold Pure.spotStopSurvivor
  have h := stoppedReason_spec 2 5 1 true
  simp at h
  simp_all

prove_correct spotStopBudget by
  velvet_vcgen [spotStopBudget] with (expose_names; try finish)
  unfold Pure.spotStopBudget
  have h := stoppedReason_spec 2 5 0 true
  simp at h
  simp_all

prove_correct spotStopSample by
  velvet_vcgen [spotStopSample] with (expose_names; try finish)
  unfold Pure.spotStopSample
  have h := stoppedReason_spec 2 5 0 false
  simp at h
  simp_all

prove_correct spotNotStopped by
  velvet_vcgen [spotNotStopped] with (expose_names; try finish)
  unfold Pure.spotNotStopped
  have h := stoppedReason_spec 5 5 1 true
  simp at h
  simp_all

prove_correct spotExit128IsError by
  velvet_vcgen [spotExit128IsError] with (expose_names; try finish)
  unfold Pure.spotExit128IsError
  grind

prove_correct spotExit127Kills by
  velvet_vcgen [spotExit127Kills] with (expose_names; try finish)
  unfold Pure.spotExit127Kills
  grind

prove_correct spotOneJobOneWorker by
  velvet_vcgen [spotOneJobOneWorker] with (expose_names; try finish)
  unfold Pure.spotOneJobOneWorker
  have h := workerCount_spec 1 5 0
  simp at h
  omega

prove_correct spotOneMutantLeftOneWorker by
  velvet_vcgen [spotOneMutantLeftOneWorker] with (expose_names; try finish)
  unfold Pure.spotOneMutantLeftOneWorker
  have h := workerCount_spec 4 3 2
  simp at h
  omega

prove_correct spotLeftRunningIsError by
  velvet_vcgen [spotLeftRunningIsError] with (expose_names; try finish)
  unfold Pure.spotLeftRunningIsError
  grind

prove_correct spotJobsEqualMutants by
  velvet_vcgen [spotJobsEqualMutants] with (expose_names; try finish)
  unfold Pure.spotJobsEqualMutants
  have h := workerCount_spec 3 3 0
  simp at h
  omega
