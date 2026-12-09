import «process-group-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotLowestPid by
  velvet_vcgen [spotLowestPid] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLowestPid] at *; grind)

prove_correct spotInitPid by
  velvet_vcgen [spotInitPid] with (expose_names; try finish)
  all_goals (simp only [Pure.spotInitPid] at *; grind)

prove_correct spotHighestPid by
  velvet_vcgen [spotHighestPid] with (expose_names; try finish)
  all_goals (simp only [Pure.spotHighestPid] at *; grind)

prove_correct spotWrappingPid by
  velvet_vcgen [spotWrappingPid] with (expose_names; try finish)
  all_goals (simp only [Pure.spotWrappingPid] at *; grind)

prove_correct spotOwnPid by
  velvet_vcgen [spotOwnPid] with (expose_names; try finish)
  all_goals (simp only [Pure.spotOwnPid] at *; grind)

prove_correct spotKnownOwnGroup by
  velvet_vcgen [spotKnownOwnGroup] with (expose_names; try finish)
  all_goals (simp only [Pure.spotKnownOwnGroup] at *; grind)

prove_correct spotOtherGroup by
  velvet_vcgen [spotOtherGroup] with (expose_names; try finish)
  all_goals (simp only [Pure.spotOtherGroup] at *; grind)

prove_correct spotUnknownGroup by
  velvet_vcgen [spotUnknownGroup] with (expose_names; try finish)
  all_goals (simp only [Pure.spotUnknownGroup] at *; grind)
