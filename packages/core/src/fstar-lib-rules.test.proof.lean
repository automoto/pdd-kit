import «fstar-lib-rules.test.def»
import «fstar-lib-rules.test.spec»

set_option velvet.semantics.termination "total"

open FstarLibSpots

prove_correct spotMarkedOnlyByItsFlag by
  velvet_vcgen [spotMarkedOnlyByItsFlag]
  simp only [Pure.spotMarkedOnlyByItsFlag, marked_eq]
  decide +kernel

prove_correct spotNeedsDoneOnlyWhenEveryNeedIs by
  velvet_vcgen [spotNeedsDoneOnlyWhenEveryNeedIs]
  have a := (needsDone_spec 3 #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true]).mpr (by spot_decide)
  have b : ¬ needsDone 3 #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true] = true := fun h =>
    absurd ((needsDone_spec _ _ _ _).mp h 3 (by spot_decide) (by spot_decide) (by spot_decide)) (by spot_decide)
  simp [Pure.spotNeedsDoneOnlyWhenEveryNeedIs, a, b]

prove_correct spotDiamondBaseFirst by
  velvet_vcgen [spotDiamondBaseFirst]
  have h0 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[] #[] 0 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n1 := not_ready_of_need #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[] #[] 1 0 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n2 := not_ready_of_need #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[] #[] 2 1 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n3 := not_ready_of_need #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[] #[] 3 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  simp_all [Pure.spotDiamondBaseFirst]

prove_correct spotDiamondMiddlesTogether by
  velvet_vcgen [spotDiamondMiddlesTogether]
  have h1 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[] 1 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have h2 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[] 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n0 := not_ready_of_done #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[] 0 (by spot_decide)
  have n3 := not_ready_of_need #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[] 3 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  simp_all [Pure.spotDiamondMiddlesTogether]

prove_correct spotDiamondRunningSkipped by
  velvet_vcgen [spotDiamondRunningSkipped]
  have h2 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[false, true] 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n1 := not_ready_of_running #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[false, true] 1 (by spot_decide)
  have n3 := not_ready_of_need #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true] #[false, true] 3 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  simp_all [Pure.spotDiamondRunningSkipped]

prove_correct spotDiamondTopWaitsOnBoth by
  velvet_vcgen [spotDiamondTopWaitsOnBoth]
  have h2 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true] #[] 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n3 := not_ready_of_need #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true] #[] 3 3 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  simp_all [Pure.spotDiamondTopWaitsOnBoth]

prove_correct spotDiamondTopLast by
  velvet_vcgen [spotDiamondTopLast]
  have h3 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[] 3 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n0 := not_ready_of_done #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[] 0 (by spot_decide)
  have n1 := not_ready_of_done #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[] 1 (by spot_decide)
  have n2 := not_ready_of_done #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[] 2 (by spot_decide)
  simp_all [Pure.spotDiamondTopLast]

prove_correct spotDiamondTopOfferedOnce by
  velvet_vcgen [spotDiamondTopOfferedOnce]
  have h3 := ready_mem #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[] 3 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have hle := ready_size_le #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[] 3 3 (by omega) (fun x hx => by
    obtain ⟨h0, h4, hd, -, -⟩ := ready_props _ _ _ _ _ x hx
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h4
    rw [marked_eq] at hd
    -- Modules 0, 1 and 2 are checked, so the one ready module left is 3.
    have h3' : 3 ≤ x := by
      by_contra hlt
      apply hd
      have hn : x.toNat = 0 ∨ x.toNat = 1 ∨ x.toNat = 2 := by omega
      rcases hn with hn | hn | hn <;> simp [hn] <;> omega
    omega)
  have hpos := size_pos_of_contains _ _ h3
  show ((readyModules #["A", "B", "C", "D"] #[1, 2, 3, 3] #[0, 0, 1, 2] #[true, true, true] #[]).size : Int) = 1
  omega

prove_correct spotSelfLoopNeverReady by
  velvet_vcgen [spotSelfLoopNeverReady]
  have h := ready_empty #["A"] #[0] #[0] #[] #[] (by spot_decide)
  simp [Pure.spotSelfLoopNeverReady, h]

prove_correct spotCycleOfThreeWaits by
  velvet_vcgen [spotCycleOfThreeWaits]
  have h3 := ready_mem #["A", "B", "C", "D"] #[0, 1, 2] #[1, 2, 0] #[] #[] 3 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n0 := not_ready_of_need #["A", "B", "C", "D"] #[0, 1, 2] #[1, 2, 0] #[] #[] 0 0 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n1 := not_ready_of_need #["A", "B", "C", "D"] #[0, 1, 2] #[1, 2, 0] #[] #[] 1 1 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  have n2 := not_ready_of_need #["A", "B", "C", "D"] #[0, 1, 2] #[1, 2, 0] #[] #[] 2 2 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  simp_all [Pure.spotCycleOfThreeWaits]

prove_correct spotCycleOfThreeStops by
  velvet_vcgen [spotCycleOfThreeStops]
  have h := ready_empty #["A", "B", "C", "D"] #[0, 1, 2] #[1, 2, 0] #[false, false, false, true] #[] (by spot_decide)
  simp [Pure.spotCycleOfThreeStops, h]

prove_correct spotNeedOutsideLibraryReady by
  velvet_vcgen [spotNeedOutsideLibraryReady]
  have h0 := ready_mem #["A"] #[] #[] #[] #[] 0 (by spot_decide) (by spot_decide) (by spot_decide) (by spot_decide)
  simp_all [Pure.spotNeedOutsideLibraryReady]

prove_correct spotEmptyLibraryNothingReady by
  velvet_vcgen [spotEmptyLibraryNothingReady]
  have h := ready_empty #[] #[] #[] #[] #[] (by spot_decide)
  simp [Pure.spotEmptyLibraryNothingReady, h]

prove_correct spotMissingSourceRefused by
  velvet_vcgen [spotMissingSourceRefused]
  have h1 : (missingSources #["A.fst", "A.fsti", "B.fst"] #["A.fst", "B.fst"]).contains "A.fsti" = true :=
    missing_mem #["A.fst", "A.fsti", "B.fst"] #["A.fst", "B.fst"] 1 (by spot_decide) (by spot_decide)
  have n0 := missing_not_mem #["A.fst", "A.fsti", "B.fst"] #["A.fst", "B.fst"] "A.fst" (by spot_decide)
  have n2 := missing_not_mem #["A.fst", "A.fsti", "B.fst"] #["A.fst", "B.fst"] "B.fst" (by spot_decide)
  simp_all [Pure.spotMissingSourceRefused]

prove_correct spotEveryFileRuled by
  velvet_vcgen [spotEveryFileRuled]
  have h := missing_empty #["A.fst", "A.fsti"] #["A.fsti", "A.fst"] (by spot_decide)
  simp [Pure.spotEveryFileRuled, h]
