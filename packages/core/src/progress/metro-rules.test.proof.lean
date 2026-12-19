import «metro-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotLeftwardColumn by
  velvet_vcgen [spotLeftwardColumn] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLeftwardColumn]; have h := column_spec 1 4 true; simp at h; omega)

prove_correct spotRightwardColumn by
  velvet_vcgen [spotRightwardColumn] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRightwardColumn]; have h := column_spec 1 4 false; simp at h; omega)

prove_correct spotShortLastRow by
  velvet_vcgen [spotShortLastRow] with (expose_names; try finish)
  all_goals (simp only [Pure.spotShortLastRow]; have h := rowLength_spec 6 8 3; omega)

prove_correct spotTurnPastWidest by
  velvet_vcgen [spotTurnPastWidest] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTurnPastWidest]
             obtain ⟨past, _, tight⟩ := turnColumn_spec #[46, 45, 10]
             have h0 := past 0 (by decide)
             simp at h0
             rcases tight with h | ⟨i, hi, hr⟩
             · omega
             · have : i = 0 ∨ i = 1 ∨ i = 2 := by simp at hi; omega
               rcases this with rfl | rfl | rfl <;> simp at hr <;> omega)

prove_correct spotTurnPastFirstStation by
  velvet_vcgen [spotTurnPastFirstStation] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTurnPastFirstStation]
             obtain ⟨past, least, tight⟩ := turnColumn_spec #[1]
             have h0 := past 0 (by decide)
             simp at h0
             rcases tight with h | ⟨i, hi, hr⟩
             · omega
             · have : i = 0 := by simp at hi; omega
               subst this; simp at hr; omega)

prove_correct spotSharedEndAscii by
  velvet_vcgen [spotSharedEndAscii] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSharedEndAscii]; have h := sharedEnd_spec 14 22 23; simp at h; omega)

prove_correct spotSharedEndUnicode by
  velvet_vcgen [spotSharedEndUnicode] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSharedEndUnicode]; have h := sharedEnd_spec 26 10 8; simp at h; omega)

prove_correct spotStubClearsLeg by
  velvet_vcgen [spotStubClearsLeg] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStubClearsLeg]; have h := clearOfLeg_spec 14 22 26; simp at h; omega)

prove_correct spotStubBeforeLeg by
  velvet_vcgen [spotStubBeforeLeg] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStubBeforeLeg]; have h := clearOfLeg_spec 14 22 38; simp at h; omega)

prove_correct spotStubAfterLeg by
  velvet_vcgen [spotStubAfterLeg] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStubAfterLeg]; have h := clearOfLeg_spec 14 22 2; simp at h; omega)

prove_correct spotFullFirstRow by
  velvet_vcgen [spotFullFirstRow] with (expose_names; try finish)
  all_goals (simp only [Pure.spotFullFirstRow]; have h := rowLength_spec 0 8 3; omega)

prove_correct spotSecondRowRunsLeft by
  velvet_vcgen [spotSecondRowRunsLeft] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSecondRowRunsLeft]
             have h0 := runsLeft_spec 0
             have h1 := runsLeft_spec 1
             simp at h0 h1
             simp [h0, h1])

prove_correct spotTurnAtRight by
  velvet_vcgen [spotTurnAtRight] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTurnAtRight]; have h := (turnAt_spec 0 47).1 (by decide); omega)

prove_correct spotTurnAtLeft by
  velvet_vcgen [spotTurnAtLeft] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTurnAtLeft]; have h := (turnAt_spec 1 47).2 (by decide); omega)

prove_correct spotNarrowMap by
  velvet_vcgen [spotNarrowMap] with (expose_names; try finish)
  all_goals (simp only [Pure.spotNarrowMap]; have h := narrowMap_spec 4; simp at h; simpa using h)

prove_correct spotWideEnoughMap by
  velvet_vcgen [spotWideEnoughMap] with (expose_names; try finish)
  all_goals (simp only [Pure.spotWideEnoughMap]; have h := narrowMap_spec 5; simp at h; simpa using h)

prove_correct spotTurnFits by
  velvet_vcgen [spotTurnFits] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTurnFits]; have h := fitsWidth_spec 47 48; simp at h; simpa using h)

prove_correct spotTurnTooWide by
  velvet_vcgen [spotTurnTooWide] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTurnTooWide]; have h := fitsWidth_spec 47 47; simp at h; simpa using h)

prove_correct spotWideLabelRoom by
  velvet_vcgen [spotWideLabelRoom] with (expose_names; try finish)
  all_goals (simp only [Pure.spotWideLabelRoom]; have h := labelRoom_spec 15; simp at h; omega)

prove_correct spotNarrowMapStubRoom by
  velvet_vcgen [spotNarrowMapStubRoom] with (expose_names; try finish)
  all_goals (simp only [Pure.spotNarrowMapStubRoom]; have h := stubRoom_spec 4; simp at h; omega)

prove_correct spotTagShowsCount by
  velvet_vcgen [spotTagShowsCount] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTagShowsCount]; have h := tagShowsCount_spec 26 7 13 99 47; simp at h; simpa using h)

prove_correct spotTrackLabelCentred by
  velvet_vcgen [spotTrackLabelCentred] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelCentred]; have h := trackLabelStart_spec 14 2 (by decide); omega)

prove_correct spotTrackLabelFillsGap by
  velvet_vcgen [spotTrackLabelFillsGap] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelFillsGap]; have h := trackLabelStart_spec 14 0 (by decide); omega)

prove_correct spotTrackLabelLeansLeft by
  velvet_vcgen [spotTrackLabelLeansLeft] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelLeansLeft]; have h := trackLabelStart_spec 14 1 (by decide); omega)

prove_correct spotTrackLabelShown by
  velvet_vcgen [spotTrackLabelShown] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelShown]; have h := trackLabelWidth_spec 14 26 9; simp at h; omega)

prove_correct spotTrackLabelCut by
  velvet_vcgen [spotTrackLabelCut] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelCut]; have h := trackLabelWidth_spec 14 26 15; simp at h; omega)

prove_correct spotTrackLabelOnlyGap by
  velvet_vcgen [spotTrackLabelOnlyGap] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelOnlyGap]; have h := trackLabelGap_spec 1 (by decide); omega)

prove_correct spotTrackLabelMiddleGap by
  velvet_vcgen [spotTrackLabelMiddleGap] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTrackLabelMiddleGap]; have h := trackLabelGap_spec 5 (by decide); omega)

prove_correct spotNarrowLabelRoom by
  velvet_vcgen [spotNarrowLabelRoom] with (expose_names; try finish)
  all_goals (simp only [Pure.spotNarrowLabelRoom]; have h := labelRoom_spec 10; simp at h; omega)

prove_correct spotNarrowMapLabelRoom by
  velvet_vcgen [spotNarrowMapLabelRoom] with (expose_names; try finish)
  all_goals (simp only [Pure.spotNarrowMapLabelRoom]; have h := labelRoom_spec 2; simp at h; omega)

prove_correct spotStubRoom by
  velvet_vcgen [spotStubRoom] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStubRoom]; have h := stubRoom_spec 60; simp at h; omega)

prove_correct spotCutKeepsAllButOne by
  velvet_vcgen [spotCutKeepsAllButOne] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCutKeepsAllButOne]; have h := (cutKeep_spec 20 10).2 (by decide); simp at h; omega)

prove_correct spotCutKeepsWhole by
  velvet_vcgen [spotCutKeepsWhole] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCutKeepsWhole]; have h := (cutKeep_spec 10 10).1 (by decide); omega)

prove_correct spotRowCut by
  velvet_vcgen [spotRowCut] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRowCut]; have h := (shownWidth_spec 30 12).2 (by decide); simp at h; omega)

prove_correct spotTagDropsCount by
  velvet_vcgen [spotTagDropsCount] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTagDropsCount]; have h := tagShowsCount_spec 26 7 13 99 46; simp at h; simpa using h)
