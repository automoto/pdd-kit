import «ast-grep-paging.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotTakesLargestSkip by
  velvet_vcgen [spotTakesLargestSkip] with (expose_names; try finish)
  all_goals
    have h := (validSkip_spec 4294967295).2.2 (by decide) (by decide)
    simp_all [Pure.spotTakesLargestSkip]

prove_correct spotTakesZeroSkip by
  velvet_vcgen [spotTakesZeroSkip] with (expose_names; try finish)
  all_goals
    have h := (validSkip_spec 0).2.2 (by decide) (by decide)
    simp_all [Pure.spotTakesZeroSkip]

prove_correct spotRefusesWrappingSkip by
  velvet_vcgen [spotRefusesWrappingSkip] with (expose_names; try finish)
  all_goals
    have h := (validSkip_spec 4294967296).1 (by decide)
    simp_all [Pure.spotRefusesWrappingSkip]

prove_correct spotRefusesNegativeSkip by
  velvet_vcgen [spotRefusesNegativeSkip] with (expose_names; try finish)
  all_goals
    have h := (validSkip_spec (0 - 1)).2.1 (by decide)
    simp_all [Pure.spotRefusesNegativeSkip]

prove_correct spotFirstPageNamesSecond by
  velvet_vcgen [spotFirstPageNamesSecond] with finish [Pure.spotFirstPageNamesSecond]

prove_correct spotSecondPageNamesThird by
  velvet_vcgen [spotSecondPageNamesThird] with finish [Pure.spotSecondPageNamesThird]
