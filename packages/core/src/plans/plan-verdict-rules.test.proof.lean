import «plan-verdict-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotUnexplainedNameFails by
  velvet_vcgen [spotUnexplainedNameFails] with (expose_names; try finish)
  all_goals
    have h := (planVerdict_spec 1 0 0 true (by decide)).1.mpr (by decide)
    simpa [Pure.spotUnexplainedNameFails] using h

prove_correct spotProblemFailsEvenUnread by
  velvet_vcgen [spotProblemFailsEvenUnread] with (expose_names; try finish)
  all_goals
    have h := (planVerdict_spec 0 2 1 false (by decide)).1.mpr (by decide)
    simpa [Pure.spotProblemFailsEvenUnread] using h

prove_correct spotUnreadContractUnchecked by
  velvet_vcgen [spotUnreadContractUnchecked] with (expose_names; try finish)
  all_goals
    have h := (planVerdict_spec 0 0 1 true (by decide)).2.2 (by decide) (by decide) (by decide)
    simpa [Pure.spotUnreadContractUnchecked] using h

prove_correct spotUnreadTestsUnchecked by
  velvet_vcgen [spotUnreadTestsUnchecked] with (expose_names; try finish)
  all_goals
    have h := (planVerdict_spec 0 0 0 false (by decide)).2.2 (by decide) (by decide) (by decide)
    simpa [Pure.spotUnreadTestsUnchecked] using h

prove_correct spotAllReadPasses by
  velvet_vcgen [spotAllReadPasses] with (expose_names; try finish)
  all_goals
    have h := (planVerdict_spec 0 0 0 true (by decide)).2.1.mpr (by decide)
    simpa [Pure.spotAllReadPasses] using h

prove_correct spotSharedContractNamedOnce by
  velvet_vcgen [spotSharedContractNamedOnce] with (expose_names; try finish)
  all_goals
    obtain ⟨h1, h2, _, h4, h5, _⟩ := mergeUnread_spec #[{ contracts := "rust", reason := "first" }] #[{ contracts := "rust", reason := "second" }]
    simp only [Pure.spotSharedContractNamedOnce]
    have hle : (mergeUnread #[{ contracts := "rust", reason := "first" }] #[{ contracts := "rust", reason := "second" }]).size ≤ 1 := by
      by_contra hgt
      have hgt' : 1 < (mergeUnread #[{ contracts := "rust", reason := "first" }] #[{ contracts := "rust", reason := "second" }]).size := by omega
      obtain ⟨j, hj, heq, _⟩ := h4 1 (by simp) hgt'
      have hj0 : j = 0 := by simp at hj; omega
      subst hj0
      have h0 := h2 0 (by simp)
      exact h5 1 (by simp) hgt' 0 (by omega) (by rw [h0, heq]; decide)
    have hge : 1 ≤ (mergeUnread #[{ contracts := "rust", reason := "first" }] #[{ contracts := "rust", reason := "second" }]).size := by simpa using h1
    omega

prove_correct spotSecondCheckContractNamed by
  velvet_vcgen [spotSecondCheckContractNamed] with (expose_names; try finish)
  all_goals
    obtain ⟨k, hk, hc⟩ := (mergeUnread_spec #[{ contracts := "rust", reason := "first" }] #[{ contracts := "c", reason := "second" }]).2.2.1 0 (by simp)
    simp only [Pure.spotSecondCheckContractNamed]
    exact (namesContracts_spec _ _ _ ⟨by omega, le_refl _⟩).mpr ⟨k, by exact_mod_cast hk, by rw [hc]; decide⟩

prove_correct spotFirstReasonKept by
  velvet_vcgen [spotFirstReasonKept] with (expose_names; try finish)
  all_goals
    obtain ⟨_, _, h3, h4, _, _⟩ := mergeUnread_spec #[] #[{ contracts := "c", reason := "earlier" }, { contracts := "c", reason := "later" }]
    obtain ⟨k, hk, _⟩ := h3 0 (by simp)
    obtain ⟨j, hj, heq, hfirst⟩ := h4 0 (by simp) (by omega)
    have hj0 : j = 0 := by
      have hj2 : j < 2 := by simpa using hj
      rcases (show j = 0 ∨ j = 1 by omega) with h | h
      · exact h
      · subst h
        exact absurd (by decide) (hfirst 0 (by omega))
    subst hj0
    simp only [Pure.spotFirstReasonKept, heq]
    decide

prove_correct spotNewContractsInOrder by
  velvet_vcgen [spotNewContractsInOrder] with (expose_names; try finish)
  -- b is named somewhere past a, and anything past index 1 would need a contract named before second's first entry.
  all_goals
    obtain ⟨_, h2, h3, _, _, h6⟩ := mergeUnread_spec #[{ contracts := "a", reason := "r" }] #[{ contracts := "b", reason := "r" }, { contracts := "c", reason := "r" }, { contracts := "b", reason := "r" }]
    obtain ⟨k, hk, hb⟩ := h3 0 (by decide)
    simp only [Pure.spotNewContractsInOrder]
    rcases k with _ | _ | k
    · have h0 := h2 0 (by decide)
      rw [h0] at hb
      exact absurd hb (by decide)
    · rw [hb]; decide
    · obtain ⟨i, hi, _⟩ := h6 1 (k + 2) (by decide) (by omega) hk 0 (by decide) hb.symm
      omega

prove_correct spotBoldTests by
  velvet_vcgen [spotBoldTests] with (expose_names; try finish)
  all_goals
    have h := (boldLabelText_spec "**Tests**").2.2.2.1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp only [Pure.spotBoldTests, h]
    decide

prove_correct spotColonInsideDropped by
  velvet_vcgen [spotColonInsideDropped] with (expose_names; try finish)
  all_goals
    have h := (boldLabelText_spec "**Formal spec:**").2.2.1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp only [Pure.spotColonInsideDropped, h]
    decide

prove_correct spotColonAfterAllowed by
  velvet_vcgen [spotColonAfterAllowed] with (expose_names; try finish)
  all_goals
    have h := (boldLabelText_spec "**Formal models**:").2.1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp only [Pure.spotColonAfterAllowed, h]
    decide

prove_correct spotColonAloneKept by
  velvet_vcgen [spotColonAloneKept] with (expose_names; try finish)
  all_goals
    have h := (boldLabelText_spec "**:**").2.2.2.1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp only [Pure.spotColonAloneKept, h]
    decide

prove_correct spotColonAloneThenColon by
  velvet_vcgen [spotColonAloneThenColon] with (expose_names; try finish)
  all_goals
    have h := (boldLabelText_spec "**:**:").2.1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    simp only [Pure.spotColonAloneThenColon, h]
    decide

prove_correct spotPlainTextNoLabel by
  velvet_vcgen [spotPlainTextNoLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotPlainTextNoLabel]
    by_contra hne
    exact absurd ((boldLabelText_spec "Tests").2.2.2.2 hne) (by decide)

prove_correct spotStarInsideNoLabel by
  velvet_vcgen [spotStarInsideNoLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotStarInsideNoLabel]
    by_contra hne
    exact absurd ((boldLabelText_spec "**Te*sts**").2.2.2.2 hne) (by decide)

prove_correct spotTextAfterBoldNoLabel by
  velvet_vcgen [spotTextAfterBoldNoLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotTextAfterBoldNoLabel]
    by_contra hne
    exact absurd ((boldLabelText_spec "**Tests** of the rule").2.2.2.2 hne) (by decide)

prove_correct spotUnclosedBoldNoLabel by
  velvet_vcgen [spotUnclosedBoldNoLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotUnclosedBoldNoLabel]
    by_contra hne
    exact absurd ((boldLabelText_spec "**Tests").2.2.2.2 hne) (by decide)

prove_correct spotFormalModelsKind by
  velvet_vcgen [spotFormalModelsKind] with (expose_names; try finish)
  all_goals
    simpa [Pure.spotFormalModelsKind] using (groupKindOf_spec "Formal models").2.2.1 (Or.inr rfl)

prove_correct spotLowerTestsNoKind by
  velvet_vcgen [spotLowerTestsNoKind] with (expose_names; try finish)
  all_goals
    simpa [Pure.spotLowerTestsNoKind] using (groupKindOf_spec "tests").2.2.2 (by decide)

prove_correct spotTwoSpecsLabel by
  velvet_vcgen [spotTwoSpecsLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotTwoSpecsLabel, (groupLabelOf_spec "spec" 2).2.1 (by decide) (by decide)]
    decide

prove_correct spotOneModelLabel by
  velvet_vcgen [spotOneModelLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotOneModelLabel, (groupLabelOf_spec "model" 1).2.2 (by decide) (by decide)]
    decide

prove_correct spotTestsLabel by
  velvet_vcgen [spotTestsLabel] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotTestsLabel, (groupLabelOf_spec "tests" 5).1 rfl]

prove_correct spotNumberedHeading by
  velvet_vcgen [spotNumberedHeading] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotNumberedHeading, (sectionReferenceOf_spec "2.1 Entrypoint").1 (by decide) (by decide)]
    decide

prove_correct spotOtherHeadingQuoted by
  velvet_vcgen [spotOtherHeadingQuoted] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotOtherHeadingQuoted, (sectionReferenceOf_spec "Summary").2 (by decide)]
    decide

prove_correct spotEmptyHeadingQuoted by
  velvet_vcgen [spotEmptyHeadingQuoted] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotEmptyHeadingQuoted, (sectionReferenceOf_spec "").2 (by decide)]
    decide

prove_correct spotRefutedName by
  velvet_vcgen [spotRefutedName] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotRefutedName]
    exact (isRefutedTestName_spec "refuted_customer_runs_sql").mpr (by decide)

prove_correct spotCapitalRefutedNotRefuted by
  velvet_vcgen [spotCapitalRefutedNotRefuted] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotCapitalRefutedNotRefuted]
    cases h : isRefutedTestName "Refuted_customer_runs_sql"
    · rfl
    · exact absurd ((isRefutedTestName_spec "Refuted_customer_runs_sql").mp h) (by decide)

prove_correct spotCamelSpotName by
  velvet_vcgen [spotCamelSpotName] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotCamelSpotName]
    exact (isTestNameText_spec "spotDistance").mpr (by decide)

prove_correct spotDigitSpotName by
  velvet_vcgen [spotDigitSpotName] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotDigitSpotName]
    exact (isTestNameText_spec "Spot9").mpr (by decide)

prove_correct spotSpotlessNotName by
  velvet_vcgen [spotSpotlessNotName] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotSpotlessNotName]
    cases h : isTestNameText "spotless"
    · rfl
    · exact absurd ((isTestNameText_spec "spotless").mp h) (by decide)

prove_correct spotRefutedTestName by
  velvet_vcgen [spotRefutedTestName] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotRefutedTestName]
    exact (isTestNameText_spec "refuted_customer_runs_sql").mpr (by decide)
