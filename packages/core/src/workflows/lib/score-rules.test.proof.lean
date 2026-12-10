import «score-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotTenthTimedOutIsFull by
  velvet_vcgen [spotTenthTimedOutIsFull] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false false Stop.sample 20 20 0 0 2 20).1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp_all [Pure.spotTenthTimedOutIsFull]

prove_correct spotTooManyTimeoutsRefused by
  velvet_vcgen [spotTooManyTimeoutsRefused] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false false Stop.sample 20 20 0 0 3 20).2.2.2.2.2.2.2 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp_all [Pure.spotTooManyTimeoutsRefused, show Int.repr 3 = "3" from rfl, show Int.repr 20 = "20" from rfl]

prove_correct spotStoppedAtSurvivorIsPartial by
  velvet_vcgen [spotStoppedAtSurvivorIsPartial] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false true Stop.survivor 5 20 0 0 0 5).2.1 (by decide) rfl
    simp_all [Pure.spotStoppedAtSurvivorIsPartial, show Int.repr 5 = "5" from rfl, show Int.repr 20 = "20" from rfl]

prove_correct spotPartialWithoutStopIsSample by
  velvet_vcgen [spotPartialWithoutStopIsSample] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec true false Stop.sample 7 20 0 0 0 7).2.2.1 (by decide) rfl
    simp_all [Pure.spotPartialWithoutStopIsSample, show Int.repr 7 = "7" from rfl, show Int.repr 20 = "20" from rfl]

prove_correct spotStoppedAtBudgetIsPartial by
  velvet_vcgen [spotStoppedAtBudgetIsPartial] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false true Stop.budget 9 20 0 0 0 9).2.2.2.1 (by decide) rfl
    simp_all [Pure.spotStoppedAtBudgetIsPartial, show Int.repr 9 = "9" from rfl, show Int.repr 20 = "20" from rfl]

prove_correct spotShortRunRefused by
  velvet_vcgen [spotShortRunRefused] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false false Stop.sample 19 20 0 0 0 19).2.2.2.2.1 (by decide) (by decide) (by decide)
    simp_all [Pure.spotShortRunRefused, show Int.repr 19 = "19" from rfl, show Int.repr 20 = "20" from rfl]

prove_correct spotCachedRunRefused by
  velvet_vcgen [spotCachedRunRefused] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false false Stop.sample 20 20 1 0 0 20).2.2.2.2.2.1 (by decide) (by decide) (by decide) (by decide)
    simp_all [Pure.spotCachedRunRefused, show Int.repr 1 = "1" from rfl]

prove_correct spotAbnormalEndRefused by
  velvet_vcgen [spotAbnormalEndRefused] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false false Stop.sample 20 20 0 1 0 20).2.2.2.2.2.2.1 (by decide) (by decide) (by decide) (by decide) (by decide)
    simp_all [Pure.spotAbnormalEndRefused, show Int.repr 1 = "1" from rfl]

prove_correct spotTenthOfTimeoutsAllowed by
  velvet_vcgen [spotTenthOfTimeoutsAllowed] with (expose_names; try finish)
  all_goals
    have h0 := (tooManyTimeouts_spec 2 20).2 (by decide)
    have h1 := (tooManyTimeouts_spec 3 20).1 (by decide)
    simp_all [Pure.spotTenthOfTimeoutsAllowed]

prove_correct spotPlanInPlaceNeedsSpecOnly by
  velvet_vcgen [spotPlanInPlaceNeedsSpecOnly] with finish [Pure.spotPlanInPlaceNeedsSpecOnly]

prove_correct spotPlanModelNeedsSpecModelAndDifferential by
  velvet_vcgen [spotPlanModelNeedsSpecModelAndDifferential] with finish [Pure.spotPlanModelNeedsSpecModelAndDifferential]

prove_correct spotProveExtractionNeedsCodeAndDifferential by
  velvet_vcgen [spotProveExtractionNeedsCodeAndDifferential] with finish [Pure.spotProveExtractionNeedsCodeAndDifferential]

prove_correct spotProveModelNeedsModelAndDifferential by
  velvet_vcgen [spotProveModelNeedsModelAndDifferential] with finish [Pure.spotProveModelNeedsModelAndDifferential]

prove_correct spotTrustedBoundaryNeedsNothing by
  velvet_vcgen [spotTrustedBoundaryNeedsNothing] with finish [Pure.spotTrustedBoundaryNeedsNothing]

prove_correct spotScoreCountsJudgedNonEquivalents by
  velvet_vcgen [spotScoreCountsJudgedNonEquivalents] with finish [Pure.spotScoreCountsJudgedNonEquivalents]

prove_correct spotFifthOfClaimsAllowed by
  velvet_vcgen [spotFifthOfClaimsAllowed] with (expose_names; try finish)
  all_goals
    have h0 := (claimsTooMany_spec 4 20).2 (by decide)
    have h1 := (claimsTooMany_spec 5 20).1 (by decide)
    simp_all [Pure.spotFifthOfClaimsAllowed]

prove_correct spotWantsEveryJudgeableSite by
  velvet_vcgen [spotWantsEveryJudgeableSite] with (expose_names; try finish)
  all_goals
    have h0 := (mutantsWanted_spec 20 12 2 (by decide)).2.1 (by decide) (by decide)
    simp_all [Pure.spotWantsEveryJudgeableSite]

prove_correct spotJustEnoughSitesWantTheMinimum by
  velvet_vcgen [spotJustEnoughSitesWantTheMinimum] with (expose_names; try finish)
  all_goals
    have h0 := (mutantsWanted_spec 10 12 2 (by decide)).1 (by decide)
    simp_all [Pure.spotJustEnoughSitesWantTheMinimum]

prove_correct spotNoJudgeableSiteWantsNone by
  velvet_vcgen [spotNoJudgeableSiteWantsNone] with (expose_names; try finish)
  all_goals
    have h0 := (mutantsWanted_spec 20 2 2 (by decide)).2.1 (by decide) (by decide)
    simp_all [Pure.spotNoJudgeableSiteWantsNone]

prove_correct spotZeroMinimumWantsNone by
  velvet_vcgen [spotZeroMinimumWantsNone] with (expose_names; try finish)
  all_goals
    have h0 := (mutantsWanted_spec 0 5 1 (by decide)).1 (by decide)
    simp_all [Pure.spotZeroMinimumWantsNone]

prove_correct spotMostlyUnviableRefused by
  velvet_vcgen [spotMostlyUnviableRefused] with finish [Pure.spotMostlyUnviableRefused]

prove_correct spotOneShortIsTooFew by
  velvet_vcgen [spotOneShortIsTooFew] with finish [Pure.spotOneShortIsTooFew]

prove_correct spotUndecidedClaimPends by
  velvet_vcgen [spotUndecidedClaimPends] with finish [Pure.spotUndecidedClaimPends]

prove_correct spotRejectedClaimIsGap by
  velvet_vcgen [spotRejectedClaimIsGap] with finish [Pure.spotRejectedClaimIsGap]

prove_correct spotConfirmedClaimClears by
  velvet_vcgen [spotConfirmedClaimClears] with finish [Pure.spotConfirmedClaimClears]

prove_correct spotUnclaimedSurvivorIsGap by
  velvet_vcgen [spotUnclaimedSurvivorIsGap] with finish [Pure.spotUnclaimedSurvivorIsGap]

prove_correct spotGateStatuses by
  velvet_vcgen [spotGateStatuses] with finish [Pure.spotGateStatuses]

prove_correct spotNoSitesRefused by
  velvet_vcgen [spotNoSitesRefused] with finish [Pure.spotNoSitesRefused]

prove_correct spotOneUnjudgedMutantRefused by
  velvet_vcgen [spotOneUnjudgedMutantRefused] with finish [Pure.spotOneUnjudgedMutantRefused]

prove_correct spotHalfUnviableAllowed by
  velvet_vcgen [spotHalfUnviableAllowed] with finish [Pure.spotHalfUnviableAllowed]

prove_correct spotOverRunRefused by
  velvet_vcgen [spotOverRunRefused] with (expose_names; try finish)
  all_goals
    have h := (fullRunProblem_spec false false Stop.sample 21 20 0 0 0 21).2.2.2.2.1 (by decide) (by decide) (by decide)
    simp_all [Pure.spotOverRunRefused, show Int.repr 21 = "21" from rfl, show Int.repr 20 = "20" from rfl]

prove_correct spotMoreUnviableThanSitesWantsNone by
  velvet_vcgen [spotMoreUnviableThanSitesWantsNone] with (expose_names; try finish)
  all_goals
    have h := (mutantsWanted_spec 20 2 3 (by decide)).2.2 (by decide)
    simp_all [Pure.spotMoreUnviableThanSitesWantsNone]

prove_correct spotNoMutantRunIsTooFew by
  velvet_vcgen [spotNoMutantRunIsTooFew] with finish [Pure.spotNoMutantRunIsTooFew]

prove_correct spotNothingWantedNothingRunPasses by
  velvet_vcgen [spotNothingWantedNothingRunPasses] with finish [Pure.spotNothingWantedNothingRunPasses]

prove_correct spotUnviableWithNoMutantRefused by
  velvet_vcgen [spotUnviableWithNoMutantRefused] with finish [Pure.spotUnviableWithNoMutantRefused]
