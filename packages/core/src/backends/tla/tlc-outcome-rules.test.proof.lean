import «tlc-outcome-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the TLC rule's contracts alone: the rules are opaque here, and their contracts are the facts
-- the proofs use. An unchecked verdict follows from the verdict being one of the four, and none of the other three.

prove_correct runWith by
  velvet_vcgen [runWith] with (expose_names; try finish)
  all_goals (simp only [Pure.runWith] at *)

prove_correct spotCompleteRunPasses by
  velvet_vcgen [spotCompleteRunPasses] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCompleteRunPasses, Pure.runWith, tlcVerdict_spec] at *; try decide)

prove_correct spotViolationWins by
  velvet_vcgen [spotViolationWins] with (expose_names; try finish)
  all_goals (simp only [Pure.spotViolationWins, Pure.runWith, tlcVerdict_spec] at *; try decide)

prove_correct spotErrorWithoutViolation by
  velvet_vcgen [spotErrorWithoutViolation] with (expose_names; try finish)
  all_goals (simp only [Pure.spotErrorWithoutViolation, Pure.runWith, tlcVerdict_spec] at *; try decide)

prove_correct spotLeftOnQueue by
  velvet_vcgen [spotLeftOnQueue] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLeftOnQueue, Pure.runWith, uncheckedReasons_spec] at *; try decide)

prove_correct spotSimulation by
  velvet_vcgen [spotSimulation] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSimulation, Pure.runWith, uncheckedReasons_spec] at *; try decide)

prove_correct spotFailedExitAlone by
  velvet_vcgen [spotFailedExitAlone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotFailedExitAlone, Pure.runWith, uncheckedReasons_spec] at *; try decide)

prove_correct spotTimeoutExplainsExit by
  velvet_vcgen [spotTimeoutExplainsExit] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTimeoutExplainsExit, Pure.runWith, uncheckedReasons_spec] at *; try decide)

prove_correct spotSymmetryLiveness by
  velvet_vcgen [spotSymmetryLiveness] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotSymmetryLiveness, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, true, true, 0, false, false, false, true, false, false⟩
    simp at h
    grind

prove_correct spotChecksNothing by
  velvet_vcgen [spotChecksNothing] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotChecksNothing, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, true, true, 0, false, false, false, false, true, false⟩
    simp at h
    grind

prove_correct spotDepthFirst by
  velvet_vcgen [spotDepthFirst] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotDepthFirst, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, true, true, 0, false, true, false, false, false, false⟩
    simp at h
    grind

prove_correct spotLines by
  velvet_vcgen [spotLines] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLines] at *; simp [isCompletionLine_spec, isErrorLine_spec, isTraceHeader_spec, isSimulationLine_spec, isDepthFirstLine_spec, isSymmetryLivenessWarning_spec]; decide)

prove_correct spotCompleteRunHasNoReason by
  velvet_vcgen [spotCompleteRunHasNoReason] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCompleteRunHasNoReason, Pure.runWith, uncheckedReasons_spec] at *; try decide)

prove_correct spotMarksGiveReasons by
  velvet_vcgen [spotMarksGiveReasons] with (expose_names; try finish)
  all_goals (simp only [Pure.spotMarksGiveReasons, Pure.runWith, uncheckedReasons_spec] at *; try decide)

prove_correct spotNoStrayReason by
  velvet_vcgen [spotNoStrayReason] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotNoStrayReason, Pure.runWith] at *
    intro h
    obtain ⟨-, -, -, -, -, -, -, -, -, -, hall⟩ := uncheckedReasons_spec ⟨false, false, false, false, 0, true, true, true, true, true, true⟩
    obtain ⟨k, hk, he⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp h)
    have := hall k hk
    rw [getElem!_pos _ k hk, he] at this
    simp at this

prove_correct spotNotCompletedUnchecked by
  velvet_vcgen [spotNotCompletedUnchecked] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotNotCompletedUnchecked, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, false, true, 0, false, false, false, false, false, false⟩
    simp at h
    grind

prove_correct spotSimulationUnchecked by
  velvet_vcgen [spotSimulationUnchecked] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotSimulationUnchecked, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, true, true, 0, true, false, false, false, false, false⟩
    simp at h
    grind

prove_correct spotTimeoutUnchecked by
  velvet_vcgen [spotTimeoutUnchecked] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotTimeoutUnchecked, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, true, true, 0, false, false, true, false, false, false⟩
    simp at h
    grind

prove_correct spotFailedExitUnchecked by
  velvet_vcgen [spotFailedExitUnchecked] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotFailedExitUnchecked, Pure.runWith] at *
    have h := tlcVerdict_spec ⟨false, false, true, true, 0, false, false, false, false, false, true⟩
    simp at h
    grind
