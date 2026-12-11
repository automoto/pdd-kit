import «account-run-rules.def»
import «account-run-rules.spec»

set_option velvet.semantics.termination "total"

open AccountRunRules

prove_correct firstFrom by
  velvet_vcgen [firstFrom]

prove_correct digitsEndFrom by
  velvet_vcgen [digitsEndFrom]

prove_correct decimalFrom by
  velvet_vcgen [decimalFrom]

prove_correct codesEndFrom by
  velvet_vcgen [codesEndFrom]

prove_correct errorLineReading by
  velvet_vcgen [errorLineReading]

prove_correct warningsTail by
  velvet_vcgen [warningsTail]

prove_correct closingValue by
  velvet_vcgen [closingValue]

prove_correct findFrom by
  velvet_vcgen [findFrom] with (expose_names; try finish)
  · rw [invariant_2, firstFrom_stop s i c (by simpa using h_done_with)]
  · rw [invariant_2, firstFrom_step s i c (by simp_all) (by simp_all)]

prove_correct digitsEnd by
  velvet_vcgen [digitsEnd] with (expose_names; try finish)
  · rw [invariant_2, digitsEndFrom_stop s i (by simpa using h_done_with)]
  · rw [invariant_2, digitsEndFrom_step s i (by simp_all) (by simp_all)]

prove_correct codesEnd by
  velvet_vcgen [codesEnd] with (expose_names; try finish)
  · rw [invariant_2, codesEndFrom_stop s i (by simpa using h_done_with)]
  · rw [invariant_2, codesEndFrom_step s i (by simp_all) (by simp_all)]

prove_correct decimal by
  velvet_vcgen [decimal] with (expose_names; try finish)
  · rw [Pure.decimalFrom]; simp [if_cond]
  · rw [decimalFrom_empty]
  · rw [decimalFrom_step s «from» i invariant_1, invariant_3]

prove_correct endsWithWarnings by
  velvet_vcgen [endsWithWarnings] with finish [Pure.warningsTail]

prove_correct closingCount by
  velvet_vcgen [closingCount] with finish [Pure.closingValue]

prove_correct isErrorLine by
  velvet_vcgen [isErrorLine] with finish [Pure.errorLineReading]

prove_correct runCut by
  velvet_vcgen [runCut] with finish [Pure.runCut]

set_option maxHeartbeats 1000000 in
prove_correct driftOf by
  velvet_vcgen [driftOf] with (expose_names; try finish)
  -- A place that differs joins the list: it is the place just compared, past every one before it.
  all_goals first
    | exact drift_places_push before after drift «at» invariant_5 if_cond_1
    | exact drift_sorted_push drift «at» invariant_6 (fun j hj => by
        by_cases h : drift[j]! = -1
        · rw [h]; omega
        · exact (invariant_5 j hj h).2.1)

prove_correct spotClosingOneError by
  velvet_vcgen [spotClosingOneError] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotClosingWithWarnings by
  velvet_vcgen [spotClosingWithWarnings] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotClosingOneWarning by
  velvet_vcgen [spotClosingOneWarning] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotClosingLeadingZero by
  velvet_vcgen [spotClosingLeadingZero] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotClosingTrailingText by
  velvet_vcgen [spotClosingTrailingText] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotClosingNoName by
  velvet_vcgen [spotClosingNoName] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotClosingNoCount by
  velvet_vcgen [spotClosingNoCount] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotErrorPlain by
  velvet_vcgen [spotErrorPlain] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotErrorCode by
  velvet_vcgen [spotErrorCode] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotNotErrors by
  velvet_vcgen [spotNotErrors] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunExitZero by
  velvet_vcgen [spotRunExitZero] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunCounted by
  velvet_vcgen [spotRunCounted] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunCountShort by
  velvet_vcgen [spotRunCountShort] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunTwoClosings by
  velvet_vcgen [spotRunTwoClosings] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunNoClosing by
  velvet_vcgen [spotRunNoClosing] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunTruncated by
  velvet_vcgen [spotRunTruncated] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunSignalled by
  velvet_vcgen [spotRunSignalled] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunDeadline by
  velvet_vcgen [spotRunDeadline] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotRunCouldNot by
  velvet_vcgen [spotRunCouldNot] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotDriftSame by
  velvet_vcgen [spotDriftSame] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotDriftCount by
  velvet_vcgen [spotDriftCount] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.closingValue, Pure.firstFrom, Pure.digitsEndFrom, Pure.decimalFrom, Pure.warningsTail, Pure.errorLineReading, Pure.codesEndFrom, Pure.runCut, JSString.slice, JSString.indexOf])

prove_correct spotDriftForm by
  velvet_vcgen [spotDriftForm]
  · assumption
  · -- Only place 1 differs and the counts match, so every entry is 1, the entries rise, and place 1 is among them.
    rename_i d
    simp only [List.size_toArray, List.length_cons, List.length_nil] at ensures_1 ensures_3 ensures_4 ensures_6
    have h0 : ¬(0 < d.size ∧ d[0]! = -1) := fun hc => absurd (ensures_3.mpr hc) (by decide)
    have nonneg : ∀ j, j < d.size → ¬d[j]! = -1 := by
      intro j hj h
      rcases Nat.eq_zero_or_pos j with hj0 | hj0
      · subst hj0; exact h0 ⟨hj, h⟩
      · have hlt := ensures_5 (j - 1) (by omega)
        rw [show j - 1 + 1 = j by omega, h] at hlt
        have hne : ¬d[j - 1]! = -1 := by omega
        have := (ensures_4 (j - 1) (by omega) hne).1
        omega
    have one : ∀ j, j < d.size → d[j]! = 1 := by
      intro j hj
      obtain ⟨hlo, hhi, _, hd⟩ := ensures_4 j hj (nonneg j hj)
      have hhi3 : d[j]! < 3 := by simpa using hhi
      have hv : d[j]! = 0 ∨ d[j]! = 1 ∨ d[j]! = 2 := by omega
      rcases hv with hv | hv | hv
      · rw [hv] at hd; exact absurd hd (by decide)
      · exact hv
      · rw [hv] at hd; exact absurd hd (by decide)
    have le1 : d.size ≤ 1 := by
      by_contra h
      have := ensures_5 0 (by omega)
      rw [one 0 (by omega), one 1 (by omega)] at this
      omega
    have hc := ensures_6 (by omega) 1 (by decide) (by decide) (by decide)
    have pos : 0 < d.size := by
      by_contra hz
      have : d = #[] := Array.eq_empty_of_size_eq_zero (by omega)
      subst this
      simp at hc
    have h1 : d[0]! = 1 := one 0 pos
    rw [show d.size = 1 by omega, h1]
    decide
