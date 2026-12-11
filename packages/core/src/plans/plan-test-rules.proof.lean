import «plan-test-rules.def»
import «plan-test-rules.spec»

set_option velvet.semantics.termination "total"

open PlanTestRules

prove_correct commentSyntax by
  velvet_vcgen [commentSyntax] with finish [Pure.commentSyntax]

prove_correct isLastPart by
  velvet_vcgen [isLastPart] with finish [Pure.isLastPart]

prove_correct lastPart by
  velvet_vcgen [lastPart] with (expose_names; try finish)
  simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Decidable.not_not] at h_done_with
  exact lastPart_ok name start invariant_1 invariant_2 h_done_with

prove_correct declaresName by
  velvet_vcgen [declaresName] with finish [Pure.isLastPart]

prove_correct holdsOne by
  velvet_vcgen [holdsOne] with (expose_names; skip)
  exact holdsOne_iff text marks

prove_correct isRan by
  velvet_vcgen [isRan] with finish

prove_correct isUnknownTest by
  velvet_vcgen [isUnknownTest] with finish

prove_correct isTestsFile by
  velvet_vcgen [isTestsFile] with finish

prove_correct isMissingTest by
  velvet_vcgen [isMissingTest] with finish [Pure.isMissingTest]

prove_correct startsWithOne by
  velvet_vcgen [startsWithOne] with (expose_names; skip)
  exact startsWithOne_iff text marks

prove_correct endsWithOne by
  velvet_vcgen [endsWithOne] with (expose_names; skip)
  exact endsWithOne_iff text marks

prove_correct commentsAbove by
  velvet_vcgen [commentsAbove] with (expose_names; skip)
  · exact commentsAbove_out trimmed count inBlock «syntax»
  · intro h0 h1 h
    rw [commentsAbove_block trimmed count inBlock «syntax» h0 h1 h]
    simp
  · exact commentsAbove_line trimmed count inBlock «syntax»
  · intro _ _ hb hc hl
    exact commentsAbove_stop trimmed count inBlock «syntax» hb hc hl

prove_correct isMarkedAbove by
  velvet_vcgen [isMarkedAbove] with (expose_names; try finish)
  · simp
  · have hz : Pure.commentsAbove trimmed count inBlock «syntax» = "" := by
      apply commentsAbove_out
      simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with
      omega
    rw [ensures_1, holdsOne_iff, invariant_1, hz, String.append_empty]
  all_goals simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  · -- Outside a block, a line comment or an attribute that closes none is read, and the reading stays outside.
    have ha : a = Pure.endsWithOne trimmed[count - 1]! «syntax».closes := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1, endsWithOne_iff]
    have ha1 : a_1 = Pure.startsWithOne trimmed[count - 1]! «syntax».lineStarts := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1_1, startsWithOne_iff]
    have hb : inBlock = false := by simpa using if_cond
    have haf : a = false := by simpa using if_cond_1
    rw [invariant_1, commentsAbove_line trimmed count inBlock «syntax» h_loop.1 h_loop.2 (by simp [hb])
      (by rw [← ha, haf]; simp) (by rw [← ha1]; exact if_cond_2), haf, String.append_assoc]
  · -- Outside a block, any other line ends the reading.
    have ha : a = Pure.endsWithOne trimmed[count - 1]! «syntax».closes := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1, endsWithOne_iff]
    have ha1 : a_1 = Pure.startsWithOne trimmed[count - 1]! «syntax».lineStarts := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1_1, startsWithOne_iff]
    have hb : inBlock = false := by simpa using if_cond
    have haf : a = false := by simpa using if_cond_1
    rw [invariant_1, commentsAbove_stop trimmed count inBlock «syntax» (by simp [hb]) (by rw [← ha, haf]; simp)
      (by rw [← ha1]; exact if_cond_2), commentsAbove_out trimmed 0 inBlock «syntax» (Or.inl rfl)]
  · -- Outside a block, a line that closes one is read, and the reading goes on in it unless the line opens it.
    have ha : a = Pure.endsWithOne trimmed[count - 1]! «syntax».closes := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1, endsWithOne_iff]
    have ha1 : a_1 = Pure.startsWithOne trimmed[count - 1]! «syntax».opens := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1_1, startsWithOne_iff]
    rw [invariant_1, commentsAbove_block trimmed count inBlock «syntax» h_loop.1 h_loop.2 (Or.inr (by rw [← ha]; exact if_cond_2)),
      ha1, String.append_assoc]
  · -- Inside a block, every line is read, up to the one that opens it.
    have ha : a = Pure.startsWithOne trimmed[count - 1]! «syntax».opens := by
      apply Bool.eq_iff_iff.mpr
      rw [ensures_1, startsWithOne_iff]
    rw [invariant_1, commentsAbove_block trimmed count inBlock «syntax» h_loop.1 h_loop.2 (Or.inl if_cond_2), ha,
      String.append_assoc]

prove_correct hostedTail by
  velvet_vcgen [hostedTail] with finish

prove_correct canState by
  velvet_vcgen [canState] with finish [Pure.canState]

prove_correct nextPlace by
  velvet_vcgen [nextPlace] with finish [Pure.nextPlace]

prove_correct firstPlace by
  velvet_vcgen [firstPlace] with finish

prove_correct spotCommentsReadUpward by
  velvet_vcgen [spotCommentsReadUpward]
  unfold Pure.spotCommentsReadUpward
  rw [commentsAbove_line _ 3 _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  rw [commentsAbove_line _ (3 - 1) _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  rw [commentsAbove_stop _ (3 - 1 - 1) _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  decide +kernel

prove_correct spotCodeLineStopsReading by
  velvet_vcgen [spotCodeLineStopsReading] with (expose_names; try finish)
  -- The reading's own contract, its fourth clause, at a count of 1: the line above is code, so nothing is read.
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_4
  exact ensures_4 (by decide) (by decide) (by decide) (by decide +kernel) (by decide +kernel)

prove_correct spotMarkedByLineComment by
  velvet_vcgen [spotMarkedByLineComment] with (expose_names; try finish)
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_1_1
  rw [ensures_1_1]
  rw [commentsAbove_line _ 1 _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  rw [commentsAbove_out _ (1 - 1) _ _ (by decide +kernel)]
  decide +kernel

prove_correct spotBlankLineEndsReading by
  velvet_vcgen [spotBlankLineEndsReading] with (expose_names; try finish)
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_1_1
  rw [Bool.eq_false_iff, ne_eq, ensures_1_1]
  rw [commentsAbove_stop _ 2 _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  decide +kernel

prove_correct spotMarkedByBlockComment by
  velvet_vcgen [spotMarkedByBlockComment] with (expose_names; try finish)
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_1_1
  rw [ensures_1_1]
  rw [commentsAbove_block _ 3 _ _ (by decide +kernel) (by decide +kernel) (Or.inr (by decide +kernel))]
  rw [commentsAbove_block _ (3 - 1) _ _ (by decide +kernel) (by decide +kernel) (Or.inl (by decide +kernel))]
  rw [commentsAbove_block _ (3 - 1 - 1) _ _ (by decide +kernel) (by decide +kernel) (Or.inl (by decide +kernel))]
  rw [commentsAbove_out _ (3 - 1 - 1 - 1) _ _ (by decide +kernel)]
  decide +kernel

prove_correct spotMarkedByAttribute by
  velvet_vcgen [spotMarkedByAttribute] with (expose_names; try finish)
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_1_1
  rw [ensures_1_1]
  rw [commentsAbove_line _ 1 _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  rw [commentsAbove_out _ (1 - 1) _ _ (by decide +kernel)]
  decide +kernel

prove_correct spotMarkerInCodeUnread by
  velvet_vcgen [spotMarkerInCodeUnread] with (expose_names; try finish)
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_1_1
  rw [Bool.eq_false_iff, ne_eq, ensures_1_1]
  rw [commentsAbove_stop _ 1 _ _ (by decide +kernel) (by decide +kernel) (by decide +kernel)]
  decide +kernel

prove_correct spotFirstLineUnmarked by
  velvet_vcgen [spotFirstLineUnmarked] with (expose_names; try finish)
  rw [syntax_eq a ensures_1 ensures_2 ensures_3] at ensures_1_1
  rw [Bool.eq_false_iff, ne_eq, ensures_1_1]
  rw [commentsAbove_out _ 0 _ _ (by decide +kernel)]
  decide +kernel
