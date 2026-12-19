import «flow-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotSpineBandAt84 by
  velvet_vcgen [spotSpineBandAt84] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSpineBandAt84]; rw [spineBand_spec]; decide)

prove_correct spotSpineBandAt64Ascii by
  velvet_vcgen [spotSpineBandAt64Ascii] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSpineBandAt64Ascii]; rw [spineBand_spec]; decide)

prove_correct spotSpinePushedByLabels by
  velvet_vcgen [spotSpinePushedByLabels] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSpinePushedByLabels]; have h := spineColumn_spec 29 16 15 8; omega)

prove_correct spotThirdRailAscii by
  velvet_vcgen [spotThirdRailAscii] with (expose_names; try finish)
  all_goals (simp only [Pure.spotThirdRailAscii]; rw [(railColumn_spec 2 true).2]; decide)

prove_correct spotContractsBox by
  velvet_vcgen [spotContractsBox] with (expose_names; try finish)
  all_goals (simp only [Pure.spotContractsBox]; have h := boxLeft_spec 29 15 7 10 (by decide); omega)

prove_correct spotEvenBox by
  velvet_vcgen [spotEvenBox] with (expose_names; try finish)
  all_goals (simp only [Pure.spotEvenBox]; have h := boxLeft_spec 29 16 8 10 (by decide); omega)

prove_correct spotArrowIntoContracts by
  velvet_vcgen [spotArrowIntoContracts] with (expose_names; try finish)
  all_goals (simp only [Pure.spotArrowIntoContracts]; have h := arrowLength_spec 8 22 (by decide); omega)

prove_correct spotRepairArm by
  velvet_vcgen [spotRepairArm] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRepairArm]; have h := armColumn_spec 33 41 11; omega)

prove_correct spotArmClearsBox by
  velvet_vcgen [spotArmClearsBox] with (expose_names; try finish)
  all_goals (simp only [Pure.spotArmClearsBox]; have h := armColumn_spec 33 41 7; omega)

prove_correct spotStopsStackedAt69 by
  velvet_vcgen [spotStopsStackedAt69] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotStopsStackedAt69]
    have h := (stopsBeside_spec 69 33 10 18 35 12 19).2
    cases hb : stopsBeside 69 33 10 18 35 12 19 <;> simp_all)

prove_correct spotStopsClearTheRails by
  velvet_vcgen [spotStopsClearTheRails] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotStopsClearTheRails]
    cases hb : stopsBeside 84 30 13 18 32 15 19
    · rfl
    · exact absurd ((stopsBeside_spec 84 30 13 18 32 15 19).1 hb) (by decide))

prove_correct spotWideRowTooLong by
  velvet_vcgen [spotWideRowTooLong] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotWideRowTooLong]
    cases hb : wideFits 80 #[56, 81] #[56, 80]
    · rfl
    · have := (wideFits_spec 80 #[56, 81] #[56, 80]).1 hb 1 (by decide); simp at this)

prove_correct spotBranchesAt56 by
  velvet_vcgen [spotBranchesAt56] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotBranchesAt56]
    have h := (wideFits_spec 56 #[56, 40] #[56, 42]).2.2.1
    cases hb : wideFits 56 #[56, 40] #[56, 42] <;> simp_all)

prove_correct spotAsciiRowDecidesAt57 by
  velvet_vcgen [spotAsciiRowDecidesAt57] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotAsciiRowDecidesAt57]
    have h := (wideFits_spec 57 #[56, 57] #[58, 57]).2.1
    cases hb : wideFits 57 #[56, 57] #[58, 57]
    · rfl
    · have := h hb 0 (by decide); simp at this)

prove_correct spotCutLabel by
  velvet_vcgen [spotCutLabel] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotCutLabel]
    have h := (keptChars_spec 20 10 1 (by decide)).2.2.1
    exact h (by decide) (by decide))

prove_correct spotWholeLabel by
  velvet_vcgen [spotWholeLabel] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotWholeLabel]
    exact (keptChars_spec 10 10 1 (by decide)).2.1 (by decide))

prove_correct spotMarkAtOneColumn by
  velvet_vcgen [spotMarkAtOneColumn] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotMarkAtOneColumn]
    exact (keptChars_spec 9 1 1 (by decide)).2.2.2 (by decide) (by decide))

prove_correct spotBranchNamesItsBoxAt3 by
  velvet_vcgen [spotBranchNamesItsBoxAt3] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotBranchNamesItsBoxAt3]
    have h := shapeIndex_spec 3 #[29, 23, 19, 17, 15, 9, 3] #[31, 25, 21, 18, 15, 9, 3] (by decide)
    generalize shapeIndex 3 #[29, 23, 19, 17, 15, 9, 3] #[31, 25, 21, 18, 15, 9, 3] = s at h ⊢
    obtain ⟨⟨h0, _⟩, _, _, h5⟩ := h
    obtain ⟨hlt, hl, _⟩ := h5 6 (by decide) (by decide) (by decide) (by decide) (by decide)
    have hn : s.toNat < 7 := by simp at hlt; omega
    have he : s = (s.toNat : Int) := by omega
    rw [he]
    generalize s.toNat = n at hn hl ⊢
    have : n = 0 ∨ n = 1 ∨ n = 2 ∨ n = 3 ∨ n = 4 ∨ n = 5 ∨ n = 6 := by omega
    rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp at hl ⊢)

prove_correct spotBranchShapeAt16 by
  velvet_vcgen [spotBranchShapeAt16] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotBranchShapeAt16]
    have h := shapeIndex_spec 16 #[29, 23, 19, 17, 15] #[31, 25, 21, 18, 15] (by decide)
    obtain ⟨_, h2, _⟩ := h
    rcases h2 with h2 | ⟨hlt, hl, _⟩
    · simp at h2; omega
    · by_contra hne
      have hn : (shapeIndex 16 #[29, 23, 19, 17, 15] #[31, 25, 21, 18, 15]).toNat < 4 := by simp at hlt; omega
      generalize (shapeIndex 16 #[29, 23, 19, 17, 15] #[31, 25, 21, 18, 15]).toNat = n at hn hl
      have : n = 0 ∨ n = 1 ∨ n = 2 ∨ n = 3 := by omega
      rcases this with rfl | rfl | rfl | rfl <;> simp at hl)

prove_correct spotTagWidthAscii by
  velvet_vcgen [spotTagWidthAscii] with (expose_names; try finish)
  all_goals (simp only [Pure.spotTagWidthAscii]; rw [tagWidth_spec]; decide)

prove_correct spotFirstRail by
  velvet_vcgen [spotFirstRail] with (expose_names; try finish)
  all_goals (simp only [Pure.spotFirstRail]; rw [(railColumn_spec 0 false).2]; decide)

prove_correct spotSpineStaysAtBand by
  velvet_vcgen [spotSpineStaysAtBand] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSpineStaysAtBand]; have h := spineColumn_spec 33 10 13 8; omega)

prove_correct spotSpinePushedByBox by
  velvet_vcgen [spotSpinePushedByBox] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSpinePushedByBox]; have h := spineColumn_spec 15 10 3 9; omega)

prove_correct spotBoxClampedAtFree by
  velvet_vcgen [spotBoxClampedAtFree] with (expose_names; try finish)
  all_goals (simp only [Pure.spotBoxClampedAtFree]; have h := boxLeft_spec 20 16 8 14 (by decide); omega)

prove_correct spotJumpFillAt64 by
  velvet_vcgen [spotJumpFillAt64] with (expose_names; try finish)
  all_goals (simp only [Pure.spotJumpFillAt64]; have h := jumpFill_spec 29 10 13 (by decide); omega)

prove_correct spotStopsBesideAt70 by
  velvet_vcgen [spotStopsBesideAt70] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStopsBesideAt70]; exact (stopsBeside_spec 70 33 10 18 35 12 19).2.mpr (by decide))

prove_correct spotReturnLinesAt57 by
  velvet_vcgen [spotReturnLinesAt57] with (expose_names; try finish)
  all_goals (simp only [Pure.spotReturnLinesAt57]; exact (wideFits_spec 57 #[56, 57] #[57, 40]).2.2.2 (by decide) (by decide) (by decide))

prove_correct spotBranchFallsBackAt2 by
  velvet_vcgen [spotBranchFallsBackAt2] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotBranchFallsBackAt2]
    have h := shapeIndex_spec 2 #[29, 23, 19, 17, 15, 9, 3] #[31, 25, 21, 18, 15, 9, 3] (by decide)
    generalize shapeIndex 2 #[29, 23, 19, 17, 15, 9, 3] #[31, 25, 21, 18, 15, 9, 3] = s at h ⊢
    obtain ⟨⟨h0, _⟩, h2, _⟩ := h
    rcases h2 with h2 | ⟨hlt, hl, _⟩
    · simp at h2; omega
    · have hn : s.toNat < 7 := by simp at hlt; omega
      generalize s.toNat = n at hn hl
      have : n = 0 ∨ n = 1 ∨ n = 2 ∨ n = 3 ∨ n = 4 ∨ n = 5 ∨ n = 6 := by omega
      rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp at hl)
