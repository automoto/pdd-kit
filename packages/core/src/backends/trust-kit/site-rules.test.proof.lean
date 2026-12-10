import «site-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the callee's contract alone: the rules are opaque here, and their contracts are the facts the
-- proofs use.

prove_correct spotFirstTrustedAnchor by
  velvet_vcgen [spotFirstTrustedAnchor] with (expose_names; try finish)
  simp only [Pure.spotFirstTrustedAnchor] at *
  have h := anchorIndex_spec #[0, 2, 1] (by decide)
  generalize anchorIndex #[0, 2, 1] = r at *
  obtain ⟨⟨h1, h2⟩, h3, h4⟩ := h
  have hr : r = 0 ∨ r = 1 ∨ r = 2 := by simp at h2; omega
  rcases hr with rfl | rfl | rfl
  · rcases h4 with h | ⟨_, h⟩
    · revert h; decide
    · have := h 1 (by decide); revert this; decide
  · rfl
  · have := h3 1 (by omega); revert this; decide

prove_correct spotNoTrustedAnchor by
  velvet_vcgen [spotNoTrustedAnchor] with (expose_names; try finish)
  simp only [Pure.spotNoTrustedAnchor] at *
  have h := anchorIndex_spec #[0, 0] (by decide)
  generalize anchorIndex #[0, 0] = r at *
  obtain ⟨⟨h1, h2⟩, h3, h4⟩ := h
  have hr : r = 0 ∨ r = 1 := by simp at h2; omega
  rcases hr with rfl | rfl
  · rfl
  · rcases h4 with h | ⟨h, _⟩
    · revert h; decide
    · omega

prove_correct spotOneAnchor by
  velvet_vcgen [spotOneAnchor] with (expose_names; try finish)
  simp only [Pure.spotOneAnchor] at *
  have h := anchorIndex_spec #[0] (by decide)
  simp at h
  omega

prove_correct spotFirstOfTwoTrusted by
  velvet_vcgen [spotFirstOfTwoTrusted] with (expose_names; try finish)
  simp only [Pure.spotFirstOfTwoTrusted] at *
  have h := anchorIndex_spec #[1, 1] (by decide)
  generalize anchorIndex #[1, 1] = r at *
  obtain ⟨⟨h1, h2⟩, h3, h4⟩ := h
  have hr : r = 0 ∨ r = 1 := by simp at h2; omega
  rcases hr with rfl | rfl
  · rfl
  · have := h3 0 (by omega); revert this; decide

prove_correct spotSecondAnchorOneComment by
  velvet_vcgen [spotSecondAnchorOneComment] with (expose_names; try finish)
  simp only [Pure.spotSecondAnchorOneComment] at *
  have h := anchorIndex_spec #[0, 1] (by decide)
  generalize anchorIndex #[0, 1] = r at *
  obtain ⟨⟨h1, h2⟩, h3, h4⟩ := h
  have hr : r = 0 ∨ r = 1 := by simp at h2; omega
  rcases hr with rfl | rfl
  · rcases h4 with h | ⟨_, h⟩
    · revert h; decide
    · have := h 1 (by decide); revert this; decide
  · rfl

prove_correct spotRequiredFirst by
  velvet_vcgen [spotRequiredFirst] with (expose_names; try finish)
  simp only [Pure.spotRequiredFirst] at *
  exact (siteOrder_spec false 9 true 2).1 (by decide) rfl
prove_correct spotOptionalAfterRequired by
  velvet_vcgen [spotOptionalAfterRequired] with (expose_names; try finish)
  simp only [Pure.spotOptionalAfterRequired] at *
  exact (siteOrder_spec true 2 false 9).2.1 rfl (by decide)

prove_correct spotSameKindByLine by
  velvet_vcgen [spotSameKindByLine] with (expose_names; try finish)
  simp only [Pure.spotSameKindByLine] at *
  have := (siteOrder_spec true 3 true 5).2.2 rfl
  omega

prove_correct spotOneCommentTwoSites by
  velvet_vcgen [spotOneCommentTwoSites] with (expose_names; try finish)
  all_goals (simp only [Pure.spotOneCommentTwoSites] at *; grind)

prove_correct spotOptionalNeedsNone by
  velvet_vcgen [spotOptionalNeedsNone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotOptionalNeedsNone] at *; grind)

prove_correct spotStrays by
  velvet_vcgen [spotStrays] with (expose_names; try finish)
  simp only [Pure.spotStrays] at *
  have h1 := (strayComments_spec 1 2).2 (by omega)
  have h2 := (strayComments_spec 2 1).1 (by omega)
  have h3 := (strayComments_spec 1 1).1 (by omega)
  simp only [decide_eq_true_eq]
  omega
prove_correct spotStrayOnlyWhereOwned by
  velvet_vcgen [spotStrayOnlyWhereOwned] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStrayOnlyWhereOwned] at *; grind)

prove_correct spotUntrustedNotStray by
  velvet_vcgen [spotUntrustedNotStray] with (expose_names; try finish)
  simp only [Pure.spotUntrustedNotStray] at *
  have h := strayInSource_spec true false false
  cases hs : strayInSource true false false
  · rfl
  · rw [hs] at h; simp at h

prove_correct spotClaimedNotStray by
  velvet_vcgen [spotClaimedNotStray] with (expose_names; try finish)
  simp only [Pure.spotClaimedNotStray] at *
  have h := strayInSource_spec true true true
  cases hs : strayInSource true true true
  · rfl
  · rw [hs] at h; simp at h
