import «shell-line-rules.def»
import «shell-line-rules.spec»

set_option velvet.semantics.termination "total"

open ShellLineRules

prove_correct isPlainChar by
  velvet_vcgen [isPlainChar] with finish

prove_correct readArgumentFrom by
  velvet_vcgen [readArgumentFrom] with finish

prove_correct readArgument by
  velvet_vcgen [readArgument] with finish

prove_correct quotedBody by
  velvet_vcgen [quotedBody] with finish

prove_correct isPlainWord by
  velvet_vcgen [isPlainWord] with (expose_names; try finish)

prove_correct shellQuoteWord by
  velvet_vcgen [shellQuoteWord] with (expose_names; try finish)
  all_goals
    by_cases hp : a = true
    · have hw := ensures_1.mp hp
      first
        | exact absurd hp if_cond
        | (rw [readArgument_plain word hw.2])
        | exact (ite_cond_eq_true _ _ (eq_true hw)).symm
    · have hw : ¬ (0 < word.length ∧ ∀ k < word.length, Pure.isPlainChar (JSString.slice word (↑k) (↑k + 1)) = true) :=
        fun h => hp (ensures_1.mpr h)
      first
        | exact absurd if_cond hp
        | (rw [require_1, readArgument_quote])

prove_correct commandAction by
  velvet_vcgen [commandAction]
  all_goals (unfold Pure.commandAction; rfl)

prove_correct continuationRefused by
  velvet_vcgen [continuationRefused] with (expose_names; try finish)
  all_goals (unfold Pure.continuationRefused; simp)

prove_correct insertionVerdict by
  velvet_vcgen [insertionVerdict] with (expose_names; try finish)
  all_goals (unfold Pure.insertionVerdict; by_cases hl : literal = 0 <;> cases wordFrame <;> cases afterLoneDollar <;> cases dash <;> cases optionsEnded <;> cases redirect <;> simp_all)

prove_correct optionsEndAfter by
  velvet_vcgen [optionsEndAfter] with (expose_names; try finish)
  all_goals (unfold Pure.optionsEndAfter; cases quoted <;> cases redirect <;> cases optionsEnded <;> simp_all [and_comm])

prove_correct isNameStart by
  velvet_vcgen [isNameStart] with finish

prove_correct isNameChar by
  velvet_vcgen [isNameChar] with finish

prove_correct isSpecialParameter by
  velvet_vcgen [isSpecialParameter] with finish

prove_correct nameEnd by
  velvet_vcgen [nameEnd] with finish

prove_correct parameterLength by
  velvet_vcgen [parameterLength] with (expose_names; try finish)
  · have hs : Pure.isNameStart (JSString.slice text (↑i + 1) (↑i + 2)) = true := by rw [← ensures_1]; exact if_cond
    simp only [hs, ↓reduceIte]
    rw [← invariant_2, nameEnd_stop]
    intro ⟨hj, hc⟩
    apply h_done_with
    simp [hj, indexOf_of_isNameChar _ hc]
  · have hl := h_loop
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hl
    rw [← invariant_2, nameEnd_step text j hl.1 (isNameChar_of text j hl.1 hl.2)]

prove_correct pathOperand by
  velvet_vcgen [pathOperand] with (expose_names; try finish)
  · unfold Pure.pathOperand
    split_ifs with h
    · rw [slice_dot_slash]; decide
    · exact h
  · unfold Pure.pathOperand; rfl

prove_correct spotPlainWordStays by
  velvet_vcgen [spotPlainWordStays] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotSpaceQuoted by
  velvet_vcgen [spotSpaceQuoted] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotEmptyQuoted by
  velvet_vcgen [spotEmptyQuoted] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotQuoteReadsBack by
  velvet_vcgen [spotQuoteReadsBack] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDollarNotPlain by
  velvet_vcgen [spotDollarNotPlain] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDollarExpands by
  velvet_vcgen [spotDollarExpands] with (expose_names; try finish)
  unfold Pure.spotDollarExpands Pure.readArgument
  simp (config := { decide := true }) [Pure.readArgumentFrom, Pure.isPlainChar]

prove_correct spotTildeNotPlain by
  velvet_vcgen [spotTildeNotPlain] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotSingleQuote by
  velvet_vcgen [spotSingleQuote] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotHashStartsComment by
  velvet_vcgen [spotHashStartsComment] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotHashInWord by
  velvet_vcgen [spotHashInWord] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotSemicolonEndsCommand by
  velvet_vcgen [spotSemicolonEndsCommand] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotHereDocument by
  velvet_vcgen [spotHereDocument] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotRedirectionPair by
  velvet_vcgen [spotRedirectionPair] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotRedirection by
  velvet_vcgen [spotRedirection] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotTildeGlob by
  velvet_vcgen [spotTildeGlob] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotContinuationInDouble by
  velvet_vcgen [spotContinuationInDouble] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotContinuationInSingle by
  velvet_vcgen [spotContinuationInSingle] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotValueInWord by
  velvet_vcgen [spotValueInWord] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotValueInQuotes by
  velvet_vcgen [spotValueInQuotes] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotValueAfterLoneDollar by
  velvet_vcgen [spotValueAfterLoneDollar] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDashStartsWord by
  velvet_vcgen [spotDashStartsWord] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDashAfterOptionsEnd by
  velvet_vcgen [spotDashAfterOptionsEnd] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDashAsRedirectionOperand by
  velvet_vcgen [spotDashAsRedirectionOperand] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDashAfterLiteral by
  velvet_vcgen [spotDashAfterLiteral] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDoubleDashEnds by
  velvet_vcgen [spotDoubleDashEnds] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotQuotedDoubleDash by
  velvet_vcgen [spotQuotedDoubleDash] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotRedirectionDoubleDash by
  velvet_vcgen [spotRedirectionDoubleDash] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotOptionsStayEnded by
  velvet_vcgen [spotOptionsStayEnded] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotNameParameter by
  velvet_vcgen [spotNameParameter] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotPositionalParameter by
  velvet_vcgen [spotPositionalParameter] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotLoneDollar by
  velvet_vcgen [spotLoneDollar] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotBraceParameter by
  velvet_vcgen [spotBraceParameter] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotDashPath by
  velvet_vcgen [spotDashPath] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])

prove_correct spotPlainPath by
  velvet_vcgen [spotPlainPath] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.readArgument, Pure.readArgumentFrom, Pure.isPlainChar, Pure.nameEnd, Pure.isNameChar, Pure.isNameStart, Pure.isSpecialParameter, Pure.quotedBody])
