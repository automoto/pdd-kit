import «plan-test-rules.test.def»
import «plan-test-rules.test.spec»

set_option velvet.semantics.termination "total"

open PlanTestRulesSpots

prove_correct spotLastPartAfterDot by
  velvet_vcgen [spotLastPartAfterDot]
  unfold Pure.spotLastPartAfterDot
  simp only [isLastPart_eq]
  decide +kernel

prove_correct spotDottedNameNotLastPart by
  velvet_vcgen [spotDottedNameNotLastPart]
  unfold Pure.spotDottedNameNotLastPart
  simp only [isLastPart_eq]
  decide +kernel

prove_correct spotStartsWithMark by
  velvet_vcgen [spotStartsWithMark]
  unfold Pure.spotStartsWithMark
  simp only [startsWithOne_eq]
  decide

prove_correct spotMarkLongerThanLine by
  velvet_vcgen [spotMarkLongerThanLine]
  unfold Pure.spotMarkLongerThanLine
  simp only [endsWithOne_eq]
  decide

prove_correct spotHoldsMarker by
  velvet_vcgen [spotHoldsMarker]
  unfold Pure.spotHoldsMarker
  simp only [holdsOne_eq]
  decide

prove_correct spotDeclaredByLastPart by
  velvet_vcgen [spotDeclaredByLastPart]
  unfold Pure.spotDeclaredByLastPart
  simp only [declaresName_eq, isLastPart_eq]
  decide +kernel

prove_correct spotNotDeclaredBySuffix by
  velvet_vcgen [spotNotDeclaredBySuffix]
  unfold Pure.spotNotDeclaredBySuffix
  simp only [declaresName_eq, isLastPart_eq]
  decide +kernel

prove_correct spotNotDeclaredByMiddlePart by
  velvet_vcgen [spotNotDeclaredByMiddlePart]
  unfold Pure.spotNotDeclaredByMiddlePart
  simp only [declaresName_eq, isLastPart_eq]
  decide +kernel

prove_correct spotUnknownTestReported by
  velvet_vcgen [spotUnknownTestReported]
  unfold Pure.spotUnknownTestReported
  simp only [isUnknownTest_eq, isLastPart_eq]
  decide +kernel

prove_correct spotPlannedTestNotReported by
  velvet_vcgen [spotPlannedTestNotReported]
  unfold Pure.spotPlannedTestNotReported
  simp only [isUnknownTest_eq, isLastPart_eq]
  decide +kernel

prove_correct spotDeclaredTestNotReported by
  velvet_vcgen [spotDeclaredTestNotReported]
  unfold Pure.spotDeclaredTestNotReported
  simp only [isUnknownTest_eq, isLastPart_eq]
  decide +kernel

prove_correct spotTwoNamesNotReported by
  velvet_vcgen [spotTwoNamesNotReported]
  unfold Pure.spotTwoNamesNotReported
  simp only [isUnknownTest_eq, isLastPart_eq]
  decide +kernel

prove_correct spotLinkedTestsFile by
  velvet_vcgen [spotLinkedTestsFile]
  unfold Pure.spotLinkedTestsFile
  simp only [isTestsFile_eq, isLastPart_eq]
  decide +kernel

prove_correct spotDeclaringTestsFile by
  velvet_vcgen [spotDeclaringTestsFile]
  unfold Pure.spotDeclaringTestsFile
  simp only [isTestsFile_eq, isLastPart_eq]
  decide +kernel

prove_correct spotOtherFileNotTestsFile by
  velvet_vcgen [spotOtherFileNotTestsFile]
  unfold Pure.spotOtherFileNotTestsFile
  simp only [isTestsFile_eq, isLastPart_eq]
  decide +kernel

prove_correct spotLinkedNameNotTestsFile by
  velvet_vcgen [spotLinkedNameNotTestsFile]
  unfold Pure.spotLinkedNameNotTestsFile
  simp only [isTestsFile_eq, isLastPart_eq]
  decide +kernel

prove_correct spotMissingTestReported by
  velvet_vcgen [spotMissingTestReported]
  unfold Pure.spotMissingTestReported
  have h : isLastPart "spot_other" "spot_other" = true := by rw [isLastPart_eq]; decide
  simp only [isMissingTest_eq _ _ _ _ h]
  decide +kernel

prove_correct spotNamedByLastPartNotMissing by
  velvet_vcgen [spotNamedByLastPartNotMissing]
  unfold Pure.spotNamedByLastPartNotMissing
  have h : isLastPart "Loans.spot_renew" "spot_renew" = true := by rw [isLastPart_eq]; decide
  simp only [isMissingTest_eq _ _ _ _ h]
  decide +kernel

prove_correct spotHelperNotMissing by
  velvet_vcgen [spotHelperNotMissing]
  unfold Pure.spotHelperNotMissing
  have h : isLastPart "helper" "helper" = true := by rw [isLastPart_eq]; decide
  simp only [isMissingTest_eq _ _ _ _ h]
  decide +kernel

prove_correct spotPromiseStates by
  velvet_vcgen [spotPromiseStates]
  unfold Pure.spotPromiseStates
  simp only [canState_eq]
  decide

prove_correct spotPlainCommentInCode by
  velvet_vcgen [spotPlainCommentInCode]
  unfold Pure.spotPlainCommentInCode
  simp only [canState_eq]
  decide

prove_correct spotModelCommentStates by
  velvet_vcgen [spotModelCommentStates]
  unfold Pure.spotModelCommentStates
  simp only [canState_eq]
  decide

prove_correct spotNoteNeverStates by
  velvet_vcgen [spotNoteNeverStates]
  unfold Pure.spotNoteNeverStates
  simp only [canState_eq]
  decide

prove_correct spotHostedRefWithSlash by
  velvet_vcgen [spotHostedRefWithSlash]
  obtain ⟨h1, h2⟩ := hostedTail_spec #["feature", "renewals", "src", "loans.rs"] ((∅ : Std.HashSet String).insert "src/loans.rs")
  simp only [Std.HashSet.contains_insert, Std.HashSet.contains_empty] at h1 h2
  rcases h1 with h | ⟨a, ha, hlo, hhi, hk, hb⟩
  · exact absurd (h2 h 2 (by decide) (by decide)) (by decide +kernel)
  · rw [ha]
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
    rcases a with _ | _ | _ | _ | a
    · omega
    · exact absurd hk (by decide +kernel)
    · rfl
    · exact absurd (hb 2 (by decide) (by decide)) (by decide +kernel)
    · omega

prove_correct spotHostedLongestTail by
  velvet_vcgen [spotHostedLongestTail]
  obtain ⟨h1, h2⟩ := hostedTail_spec #["main", "src", "loans.rs"] (((∅ : Std.HashSet String).insert "loans.rs").insert "src/loans.rs")
  simp only [Std.HashSet.contains_insert, Std.HashSet.contains_empty] at h1 h2
  rcases h1 with h | ⟨a, ha, hlo, hhi, hk, hb⟩
  · exact absurd (h2 h 1 (by decide) (by decide)) (by decide +kernel)
  · rw [ha]
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
    rcases a with _ | _ | _ | _ | a
    · omega
    · rfl
    · exact absurd (hb 1 (by decide) (by decide)) (by decide +kernel)
    · omega
    · omega

prove_correct spotHostedRefNotFile by
  velvet_vcgen [spotHostedRefNotFile]
  obtain ⟨h1, _⟩ := hostedTail_spec #["loans.rs"] ((∅ : Std.HashSet String).insert "loans.rs")
  rcases h1 with h | ⟨a, _, hlo, hhi, _, _⟩
  · exact h
  · simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
    omega

prove_correct spotHostedNoFile by
  velvet_vcgen [spotHostedNoFile]
  obtain ⟨h1, h2⟩ := hostedTail_spec #["main", "docs", "loans.md"] ((∅ : Std.HashSet String).insert "src/loans.rs")
  simp only [Std.HashSet.contains_insert, Std.HashSet.contains_empty] at h1 h2
  rcases h1 with h | ⟨a, ha, hlo, hhi, hk, hb⟩
  · exact h
  · rw [ha]
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
    rcases a with _ | _ | _ | _ | a
    · omega
    · exact absurd hk (by decide +kernel)
    · exact absurd hk (by decide +kernel)
    · omega
    · omega

prove_correct spotFirstContractAsked by
  velvet_vcgen [spotFirstContractAsked]
  unfold Pure.spotFirstContractAsked
  exact (nextPlace_spec _ _ _ _).2.2 (by decide) (by decide)

prove_correct spotLaterContractKeepsPlace by
  velvet_vcgen [spotLaterContractKeepsPlace]
  unfold Pure.spotLaterContractKeepsPlace
  exact (nextPlace_spec _ _ _ _).2.1 (by decide) (by decide) (by decide)

prove_correct spotAnnotatedContractDrops by
  velvet_vcgen [spotAnnotatedContractDrops]
  unfold Pure.spotAnnotatedContractDrops
  exact (nextPlace_spec _ _ _ _).1 (by decide)

prove_correct spotDroppedStaysDropped by
  velvet_vcgen [spotDroppedStaysDropped]
  unfold Pure.spotDroppedStaysDropped
  exact (nextPlace_spec _ _ _ _).1 (by decide)

prove_correct spotFirstPlace by
  velvet_vcgen [spotFirstPlace]
  unfold Pure.spotFirstPlace
  obtain ⟨h1, h2⟩ := firstPlace_spec #["", "src/loans.rs:3", "src/renew.rs:9"]
  have hne : firstPlace #["", "src/loans.rs:3", "src/renew.rs:9"] ≠ "" := fun h => absurd (h1.mp h 1 (by decide)) (by decide)
  obtain ⟨j, hj, he, hb⟩ := h2 hne
  simp only [List.size_toArray, List.length_cons, List.length_nil] at hj
  rcases j with _ | _ | _ | j
  · exact absurd (he.trans (by decide)) hne
  · exact he.trans (by decide)
  · exact absurd (hb 1 (by decide)) (by decide)
  · omega

prove_correct spotNoPlace by
  velvet_vcgen [spotNoPlace]
  unfold Pure.spotNoPlace
  exact (firstPlace_spec _).1.mpr (by decide)
