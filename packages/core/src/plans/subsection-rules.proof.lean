import «subsection-rules.def»
import «subsection-rules.spec»

set_option velvet.semantics.termination "total"

open SubsectionRules

prove_correct inClass by
  velvet_vcgen [inClass] with finish

prove_correct runEndFrom by
  velvet_vcgen [runEndFrom] with finish

prove_correct runEnd by
  velvet_vcgen [runEnd] with (expose_names; try finish)
  all_goals first
    | (have hs : ¬ (i < text.length ∧ Pure.inClass (JSString.slice text i (i + 1)) kind = true) := by
         rw [← invariant_2]; exact h_done_with
       rw [invariant_3, runEndFrom_stop text i kind hs])
    | (have hg : i < text.length ∧ Pure.inClass (JSString.slice text i (i + 1)) kind = true := by
         rw [← invariant_2]; exact h_loop
       rw [invariant_3, runEndFrom_step text i kind hg.1 hg.2])

prove_correct numbered by
  velvet_vcgen [numbered] with finish

prove_correct numberedTitle by
  velvet_vcgen [numberedTitle] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.numbered])

prove_correct decimalOf by
  velvet_vcgen [decimalOf] with finish

prove_correct numberIs by
  velvet_vcgen [numberIs] with (expose_names; try finish)
  · simp [Pure.decimalOf]
  · intro _ ⟨_, hall, heq⟩
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    obtain ⟨_, _, hv⟩ := invariant_2 h_loop.1
    have hmono := decimalOf_mono digits (i + 1) digits.length (by omega) hall
    rw [decimalOf_succ, ← hv, heq] at hmono
    exact absurd (lt_of_lt_of_le if_cond_1 hmono) (lt_irrefl _)
  · intro hok
    obtain ⟨hlen, hd, hv⟩ := invariant_2 hok
    refine ⟨hlen, ?_, ?_⟩
    · intro k hk
      rcases (show k < i ∨ k = i by omega) with h | h
      · exact hd k h
      · subst h; rw [← ensures_1]; exact if_cond
    · rw [decimalOf_succ, hv]

prove_correct subsectionOrder by
  velvet_vcgen [subsectionOrder] with (expose_names; try finish)
  all_goals simp_all [Pure.subsectionOrder]

prove_correct outOfOrder by
  velvet_vcgen [outOfOrder] with finish

prove_correct titleEnds by
  velvet_vcgen [titleEnds] with finish

prove_correct kindEnds by
  velvet_vcgen [kindEnds] with finish

prove_correct foldKind by
  velvet_vcgen [foldKind] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.kindEnds, Pure.titleEnds])

prove_correct homeOf by
  velvet_vcgen [homeOf] with (expose_names; try finish)
  all_goals simp_all [Pure.homeOf]

prove_correct spotNumberedHeading by
  velvet_vcgen [spotNumberedHeading] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.numbered, Pure.runEndFrom, JSString.slice])

prove_correct spotUnnumberedHeading by
  velvet_vcgen [spotUnnumberedHeading] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.numbered, Pure.runEndFrom, JSString.slice])

prove_correct spotNoSpaceAfterPeriod by
  velvet_vcgen [spotNoSpaceAfterPeriod] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.numbered, Pure.runEndFrom, JSString.slice])

prove_correct spotLeadingZero by
  velvet_vcgen [spotLeadingZero] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.decimalOf, JSString.slice, JSString.indexOf])

prove_correct spotWrongNumber by
  velvet_vcgen [spotWrongNumber] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.decimalOf, JSString.slice, JSString.indexOf])

prove_correct spotNoDigits by
  velvet_vcgen [spotNoDigits] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotSubsectionsInOrder by
  velvet_vcgen [spotSubsectionsInOrder] with finish

prove_correct spotSubsectionBackwards by
  velvet_vcgen [spotSubsectionBackwards] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotSubsectionRepeated by
  velvet_vcgen [spotSubsectionRepeated] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotOtherHeading by
  velvet_vcgen [spotOtherHeading] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotSpecFold by
  velvet_vcgen [spotSpecFold] with (expose_names; try finish)
  all_goals (subst_vars; simp_all (config := { decide := true }))

prove_correct spotModelsOfFold by
  velvet_vcgen [spotModelsOfFold] with (expose_names; try finish)
  all_goals (subst_vars; simp_all (config := { decide := true }) [Pure.runEndFrom, Pure.kindEnds, Pure.titleEnds, JSString.slice])

prove_correct spotOfWithoutName by
  velvet_vcgen [spotOfWithoutName] with (expose_names; try finish)
  all_goals (subst_vars; simp_all (config := { decide := true }) [Pure.runEndFrom, Pure.kindEnds, Pure.titleEnds, JSString.slice])

prove_correct spotCapitalSpecFold by
  velvet_vcgen [spotCapitalSpecFold] with (expose_names; try finish)
  all_goals (subst_vars; simp_all (config := { decide := true }))

prove_correct spotNameOnTwoLines by
  velvet_vcgen [spotNameOnTwoLines] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.numbered, Pure.runEndFrom, JSString.slice])

prove_correct spotLetterInDigits by
  velvet_vcgen [spotLetterInDigits] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotSubsectionPlaces by
  velvet_vcgen [spotSubsectionPlaces] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotSpecAfterModel by
  velvet_vcgen [spotSpecAfterModel] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }))

prove_correct spotSpecOfFold by
  velvet_vcgen [spotSpecOfFold] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.runEndFrom, Pure.kindEnds, Pure.titleEnds, JSString.slice])

prove_correct spotSpecOtherWord by
  velvet_vcgen [spotSpecOtherWord] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.runEndFrom, Pure.kindEnds, Pure.titleEnds, JSString.slice])

prove_correct spotNoPeriodAfterNumber by
  velvet_vcgen [spotNoPeriodAfterNumber] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.numbered, Pure.runEndFrom, JSString.slice])

prove_correct spotSpecAtName by
  velvet_vcgen [spotSpecAtName] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.runEndFrom, Pure.kindEnds, Pure.titleEnds, JSString.slice])

prove_correct spotSpecOfTwoLines by
  velvet_vcgen [spotSpecOfTwoLines] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.runEndFrom, Pure.kindEnds, Pure.titleEnds, JSString.slice])
