import «c-rules.def»
import «site-rules.spec»

set_option velvet.semantics.termination "total"

namespace CRules

/-- Joining strings with nothing between them is concatenating them. -/
theorem intercalate_empty_eq_join (l : List String) : String.intercalate "" l = String.join l := by
  induction l with
  | nil => simp
  | cons h t ih =>
    cases t with
    | nil => simp
    | cons h2 t2 =>
      rw [String.intercalate_cons_cons, String.join_cons, ← ih]
      simp

/-- One more part joined is the joined parts and the part. -/
theorem join_push (a : Array String) (x : String) :
    String.intercalate "" (a.push x).toList = String.intercalate "" a.toList ++ x := by
  rw [Array.toList_push, intercalate_empty_eq_join, intercalate_empty_eq_join, String.join_append]
  simp

theorem join_empty : String.intercalate "" (#[] : Array String).toList = "" := by simp

theorem join_nil : String.intercalate "" ([] : List String) = "" := by simp

theorem slice_char_length (t : String) (k : Nat) (hk : k < t.length) :
    (JSString.slice t k (k + 1)).length = 1 := by
  rw [SiteRules.slice_length t k (k + 1) (by omega) (by omega)]
  simp
  omega

theorem slice_append_char (s x : String) (i : Nat) (hx : x.length = 1) (hi : i < s.length + 1) :
    JSString.slice (s ++ x) i (i + 1) = if i < s.length then JSString.slice s i (i + 1) else x := by
  apply String.toList_inj.mp
  rw [SiteRules.slice_toList (s ++ x) i (i + 1) (by omega) (by omega)]
  have hone : (↑i + 1 : Int).toNat - (↑i : Int).toNat = 1 := by omega
  rw [hone]
  split
  · rename_i h
    rw [SiteRules.slice_toList s i (i + 1) (by omega) (by omega), hone]
    simp only [String.toList_append]
    rw [List.drop_append_of_le_length (by simp [String.length_toList]; omega)]
    rw [List.take_append_of_le_length (by simp [String.length_toList]; omega)]
  · rename_i h
    have hi' : i = s.length := by omega
    subst hi'
    simp only [String.toList_append]
    rw [List.drop_append_of_le_length (by simp [String.length_toList])]
    have hl : x.toList.length = 1 := by simp [String.length_toList, hx]
    have hd : List.drop (↑s.length : Int).toNat s.toList = [] := by simp [String.length_toList]
    rw [hd, List.nil_append]
    exact List.take_of_length_le (by omega)


end CRules

prove_correct trigraphChar by
  velvet_vcgen [trigraphChar] with (expose_names; try finish)

prove_correct newlineLength by
  velvet_vcgen [newlineLength] with (expose_names; try finish)

prove_correct blanksLength by
  velvet_vcgen [blanksLength] with (expose_names; try finish)

prove_correct backslashLength by
  velvet_vcgen [backslashLength] with (expose_names; try finish)

prove_correct spliceWith by
  velvet_vcgen [spliceWith] with (expose_names; try finish)

prove_correct spliceLength by
  velvet_vcgen [spliceLength] with (expose_names; try finish)

prove_correct splicesFrom by
  velvet_vcgen [splicesFrom] with (expose_names; try finish)

prove_correct trigraphAt by
  velvet_vcgen [trigraphAt] with (expose_names; try finish)

prove_correct logicalChar by
  velvet_vcgen [logicalChar] with (expose_names; try finish)

prove_correct charLength by
  velvet_vcgen [charLength] with (expose_names; try finish)

prove_correct logicalNext by
  velvet_vcgen [logicalNext] with (expose_names; try finish)

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with (expose_names; try finish)

prove_correct isDigitChar by
  velvet_vcgen [isDigitChar] with (expose_names; try finish)

prove_correct isHexChar by
  velvet_vcgen [isHexChar] with (expose_names; try finish)

prove_correct prevAfter by
  velvet_vcgen [prevAfter] with (expose_names; try finish)

prove_correct wordBefore by
  velvet_vcgen [wordBefore] with (expose_names; try finish)

prove_correct unsettledBefore by
  velvet_vcgen [unsettledBefore] with (expose_names; try finish)

prove_correct unsettledChars by
  velvet_vcgen [unsettledChars] with (expose_names; try finish)

prove_correct lineEndFrom by
  velvet_vcgen [lineEndFrom] with (expose_names; try finish)

prove_correct blockEndFrom by
  velvet_vcgen [blockEndFrom] with (expose_names; try finish)

prove_correct quoteCloseFrom by
  velvet_vcgen [quoteCloseFrom] with (expose_names; try finish)

prove_correct numberStep by
  velvet_vcgen [numberStep] with (expose_names; try finish)

prove_correct numberEndFrom by
  velvet_vcgen [numberEndFrom] with (expose_names; try finish)

prove_correct isDelimiterChar by
  velvet_vcgen [isDelimiterChar] with (expose_names; try finish)

prove_correct delimiterEndFrom by
  velvet_vcgen [delimiterEndFrom] with (expose_names; try finish)

prove_correct findFrom by
  velvet_vcgen [findFrom] with (expose_names; try finish)

prove_correct rawQuoteAt by
  velvet_vcgen [rawQuoteAt] with (expose_names; try finish)

prove_correct startStops by
  velvet_vcgen [startStops] with (expose_names; try finish)

prove_correct separatedNumber by
  velvet_vcgen [separatedNumber] with (expose_names; try finish)

prove_correct stopsAt by
  velvet_vcgen [stopsAt] with (expose_names; try finish)

prove_correct plainKind by
  velvet_vcgen [plainKind] with (expose_names; try finish)

prove_correct plainSpan by
  velvet_vcgen [plainSpan] with (expose_names; try finish)

prove_correct directiveEndFrom by
  velvet_vcgen [directiveEndFrom] with (expose_names; try finish)

prove_correct cSpan by
  velvet_vcgen [cSpan] with (expose_names; try finish)

prove_correct commentsFrom by
  velvet_vcgen [commentsFrom] with (expose_names; try finish)

prove_correct maskFrom by
  velvet_vcgen [maskFrom] with (expose_names; try finish)

prove_correct readComments by
  velvet_vcgen [readComments] with (expose_names; try finish)

prove_correct readMask by
  velvet_vcgen [readMask] with (expose_names; try finish)

prove_correct isoC17 by
  velvet_vcgen [isoC17] with (expose_names; try finish)

prove_correct gnuC17 by
  velvet_vcgen [gnuC17] with (expose_names; try finish)

prove_correct isoC23 by
  velvet_vcgen [isoC23] with (expose_names; try finish)

prove_correct gnuC23 by
  velvet_vcgen [gnuC23] with (expose_names; try finish)

prove_correct spotRawStringHidesComment by
  velvet_vcgen [spotRawStringHidesComment] with (expose_names; skip)
  decide +kernel

prove_correct spotNoRawStringInIsoC by
  velvet_vcgen [spotNoRawStringInIsoC] with (expose_names; skip)
  decide +kernel

prove_correct spotPrefixedRawString by
  velvet_vcgen [spotPrefixedRawString] with (expose_names; skip)
  decide +kernel

prove_correct spotSplicedRawPrefix by
  velvet_vcgen [spotSplicedRawPrefix] with (expose_names; skip)
  decide +kernel

prove_correct spotRefusedDelimiter by
  velvet_vcgen [spotRefusedDelimiter] with (expose_names; skip)
  decide +kernel

prove_correct spotDollarDelimiterGcc by
  velvet_vcgen [spotDollarDelimiterGcc] with (expose_names; skip)
  decide +kernel

prove_correct spotDollarDelimiterClang by
  velvet_vcgen [spotDollarDelimiterClang] with (expose_names; skip)
  decide +kernel

prove_correct spotMultiCharConstant by
  velvet_vcgen [spotMultiCharConstant] with (expose_names; skip)
  decide +kernel

prove_correct spotDigitSeparator by
  velvet_vcgen [spotDigitSeparator] with (expose_names; skip)
  decide +kernel

prove_correct spotNoDigitSeparator by
  velvet_vcgen [spotNoDigitSeparator] with (expose_names; skip)
  decide +kernel

prove_correct spotGnu17NoDigitSeparator by
  velvet_vcgen [spotGnu17NoDigitSeparator] with (expose_names; skip)
  decide +kernel

prove_correct spotTrigraphEscape by
  velvet_vcgen [spotTrigraphEscape] with (expose_names; skip)
  decide +kernel

prove_correct spotTrigraphSplice by
  velvet_vcgen [spotTrigraphSplice] with (expose_names; skip)
  decide +kernel

prove_correct spotSpacedSplice by
  velvet_vcgen [spotSpacedSplice] with (expose_names; skip)
  decide +kernel

prove_correct spotBareSpliceOnly by
  velvet_vcgen [spotBareSpliceOnly] with (expose_names; skip)
  decide +kernel

prove_correct spotLfCrSpliceClang by
  velvet_vcgen [spotLfCrSpliceClang] with (expose_names; skip)
  decide +kernel

prove_correct spotLfCrSpliceGcc by
  velvet_vcgen [spotLfCrSpliceGcc] with (expose_names; skip)
  decide +kernel

prove_correct spotDigraphDirective by
  velvet_vcgen [spotDigraphDirective] with (expose_names; skip)
  decide +kernel

prove_correct spotBlockBeforeHash by
  velvet_vcgen [spotBlockBeforeHash] with (expose_names; skip)
  decide +kernel

prove_correct spotLoneCarriageReturn by
  velvet_vcgen [spotLoneCarriageReturn] with (expose_names; skip)
  decide +kernel

prove_correct spotMaskedCode by
  velvet_vcgen [spotMaskedCode] with (expose_names; skip)
  decide +kernel

prove_correct spotMaskedComments by
  velvet_vcgen [spotMaskedComments] with (expose_names; skip)
  decide +kernel

prove_correct spotDollarBeforeRaw by
  velvet_vcgen [spotDollarBeforeRaw] with (expose_names; skip)
  decide +kernel

prove_correct spotNonAsciiBeforeRaw by
  velvet_vcgen [spotNonAsciiBeforeRaw] with (expose_names; skip)
  decide +kernel

prove_correct spotBraceBeforeRaw by
  velvet_vcgen [spotBraceBeforeRaw] with (expose_names; skip)
  decide +kernel

prove_correct spotUcnBeforeRaw by
  velvet_vcgen [spotUcnBeforeRaw] with (expose_names; skip)
  decide +kernel

prove_correct spotPartUcnBeforeRaw by
  velvet_vcgen [spotPartUcnBeforeRaw] with (expose_names; skip)
  decide +kernel

prove_correct spotNonAsciiInNumber by
  velvet_vcgen [spotNonAsciiInNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotDollarInNumber by
  velvet_vcgen [spotDollarInNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotUcnInNumber by
  velvet_vcgen [spotUcnInNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotUcnBeforeNumber by
  velvet_vcgen [spotUcnBeforeNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotNoStopInC17 by
  velvet_vcgen [spotNoStopInC17] with (expose_names; skip)
  decide +kernel

prove_correct spotStopInDirective by
  velvet_vcgen [spotStopInDirective] with (expose_names; skip)
  decide +kernel

prove_correct spotDotNumberStops by
  velvet_vcgen [spotDotNumberStops] with (expose_names; skip)
  decide +kernel

prove_correct spotLongUcnBeforeRaw by
  velvet_vcgen [spotLongUcnBeforeRaw] with (expose_names; skip)
  decide +kernel

prove_correct spotLongUcnInNumber by
  velvet_vcgen [spotLongUcnInNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotNamedUcnInNumber by
  velvet_vcgen [spotNamedUcnInNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotBackslashBeforeURaw by
  velvet_vcgen [spotBackslashBeforeURaw] with (expose_names; skip)
  decide +kernel

prove_correct spotBackslashBeforeUpperURaw by
  velvet_vcgen [spotBackslashBeforeUpperURaw] with (expose_names; skip)
  decide +kernel

prove_correct spotStopInDirectiveLiteral by
  velvet_vcgen [spotStopInDirectiveLiteral] with (expose_names; skip)
  decide +kernel

prove_correct spotNoRawStringInIsoC23 by
  velvet_vcgen [spotNoRawStringInIsoC23] with (expose_names; skip)
  decide +kernel

prove_correct spotUnclosedRawEnd by
  velvet_vcgen [spotUnclosedRawEnd] with (expose_names; skip)
  decide +kernel

prove_correct spotCrLfSplice by
  velvet_vcgen [spotCrLfSplice] with (expose_names; skip)
  decide +kernel

prove_correct spotStopToken by
  velvet_vcgen [spotStopToken] with (expose_names; skip)
  decide +kernel

prove_correct spotSpliceAtTextEnd by
  velvet_vcgen [spotSpliceAtTextEnd] with (expose_names; skip)
  decide +kernel

prove_correct spotCrLfOneCharacter by
  velvet_vcgen [spotCrLfOneCharacter] with (expose_names; skip)
  decide +kernel

prove_correct spotNumberStopsAtQuote by
  velvet_vcgen [spotNumberStopsAtQuote] with (expose_names; skip)
  decide +kernel

prove_correct spotTildeDelimiter by
  velvet_vcgen [spotTildeDelimiter] with (expose_names; skip)
  decide +kernel

prove_correct spotBlanksToTextEnd by
  velvet_vcgen [spotBlanksToTextEnd] with (expose_names; skip)
  decide +kernel

prove_correct spotNewlineToken by
  velvet_vcgen [spotNewlineToken] with (expose_names; skip)
  decide +kernel

prove_correct spotURawPrefix by
  velvet_vcgen [spotURawPrefix] with (expose_names; skip)
  decide +kernel

prove_correct spotUpperURawPrefix by
  velvet_vcgen [spotUpperURawPrefix] with (expose_names; skip)
  decide +kernel

prove_correct spotLRawPrefix by
  velvet_vcgen [spotLRawPrefix] with (expose_names; skip)
  decide +kernel

prove_correct spotRawAfterIdentifier by
  velvet_vcgen [spotRawAfterIdentifier] with (expose_names; skip)
  decide +kernel

prove_correct spotSpaceDelimiter by
  velvet_vcgen [spotSpaceDelimiter] with (expose_names; skip)
  decide +kernel

prove_correct spotAtDelimiterGcc by
  velvet_vcgen [spotAtDelimiterGcc] with (expose_names; skip)
  decide +kernel

prove_correct spotAtDelimiterClang by
  velvet_vcgen [spotAtDelimiterClang] with (expose_names; skip)
  decide +kernel

prove_correct spotBacktickDelimiterGcc by
  velvet_vcgen [spotBacktickDelimiterGcc] with (expose_names; skip)
  decide +kernel

prove_correct spotBacktickDelimiterClang by
  velvet_vcgen [spotBacktickDelimiterClang] with (expose_names; skip)
  decide +kernel

prove_correct spotTabVtFfSplice by
  velvet_vcgen [spotTabVtFfSplice] with (expose_names; skip)
  decide +kernel

prove_correct spotTabVtFfBareOnly by
  velvet_vcgen [spotTabVtFfBareOnly] with (expose_names; skip)
  decide +kernel

prove_correct spotMidLineHashNotDirective by
  velvet_vcgen [spotMidLineHashNotDirective] with (expose_names; skip)
  decide +kernel

prove_correct spotTrigraphDirective by
  velvet_vcgen [spotTrigraphDirective] with (expose_names; skip)
  decide +kernel

prove_correct spotNoTrigraphDirective by
  velvet_vcgen [spotNoTrigraphDirective] with (expose_names; skip)
  decide +kernel

prove_correct spotDigitAfterLetter by
  velvet_vcgen [spotDigitAfterLetter] with (expose_names; skip)
  decide +kernel

prove_correct spotDotDigitNumber by
  velvet_vcgen [spotDotDigitNumber] with (expose_names; skip)
  decide +kernel

prove_correct spotExponentSign by
  velvet_vcgen [spotExponentSign] with (expose_names; skip)
  decide +kernel

prove_correct blanksRun by
  velvet_vcgen [blanksRun] with (expose_names; try finish)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  case ensures_1 =>
    have h0 : (Pure.blanksLength text p : Nat) = 0 := by
      by_cases hd : done = true
      · exact invariant_2 hd
      · rw [Pure.blanksLength]; simp [show text.length ≤ p by simp_all]
    rw [← invariant_1, h0]; rfl
  all_goals (first
    | (intro _; rw [Pure.blanksLength]; simp_all)
    | (rw [← invariant_1]; clear invariant_1; conv_rhs => rw [Pure.blanksLength]
       simp_all [Nat.add_assoc, or_assoc, show ¬ text.length ≤ p by omega]))

prove_correct spliceAt by
  velvet_vcgen [spliceAt] with (expose_names; try finish)
  all_goals (rw [Pure.spliceLength]; simp_all)

prove_correct splicesRun by
  velvet_vcgen [splicesRun] with (expose_names; try finish)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  case ensures_1 =>
    have h0 : (Pure.splicesFrom text r p left : Nat) = 0 := by
      by_cases hd : done = true
      · exact invariant_2 hd
      · rw [Pure.splicesFrom]; simp [show text.length ≤ p by simp_all]
    rw [← invariant_1, h0]; rfl
  all_goals (first
    | (intro _; rw [Pure.splicesFrom]; simp_all)
    | (rw [← invariant_1]; clear invariant_1; conv_rhs => rw [Pure.splicesFrom]
       simp_all [Nat.add_assoc, or_assoc, show ¬ text.length ≤ p by omega]))

prove_correct nextLogical by
  velvet_vcgen [nextLogical] with (expose_names; try finish)
  all_goals (rw [Pure.logicalNext]; simp_all)

prove_correct lineEnd by
  velvet_vcgen [lineEnd] with (expose_names; try finish)
  all_goals (rw [← invariant_1]; clear invariant_1)
  all_goals conv_rhs => rw [Pure.lineEndFrom]
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at *)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  all_goals (split_ifs <;> (try simp_all) <;> omega)

prove_correct blockEnd by
  velvet_vcgen [blockEnd] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at *)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  all_goals first
    | (rw [← invariant_1]; clear invariant_1
       by_cases hf : found = true
       · simp only [hf, ↓reduceIte]; exact (invariant_2 hf).symm
       · simp only [hf, Bool.false_eq_true, ↓reduceIte]
         conv_rhs => rw [Pure.blockEndFrom]
         simp [show text.length ≤ p by simp_all <;> omega])
    | (intro _
       conv_lhs => rw [Pure.blockEndFrom]
       split_ifs <;> simp_all <;> omega)
    | (rw [← invariant_1]; clear invariant_1
       conv_rhs => rw [Pure.blockEndFrom]
       split_ifs <;> simp_all <;> omega)

prove_correct quoteClose by
  velvet_vcgen [quoteClose] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at *)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  all_goals first
    | (rw [← invariant_1]; clear invariant_1
       by_cases hf : found = true
       · simp only [hf, ↓reduceIte]; exact (invariant_2 hf).symm
       · simp only [hf, Bool.false_eq_true, ↓reduceIte]
         conv_rhs => rw [Pure.quoteCloseFrom]
         simp [show text.length ≤ p by simp_all <;> omega])
    | (intro _
       conv_lhs => rw [Pure.quoteCloseFrom]
       split_ifs <;> simp_all <;> omega)
    | (rw [← invariant_1]; clear invariant_1
       conv_rhs => rw [Pure.quoteCloseFrom]
       split_ifs <;> simp_all <;> omega)

prove_correct numberEnd by
  velvet_vcgen [numberEnd] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at *)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  all_goals first
    | (rw [← invariant_1]; clear invariant_1
       by_cases hf : found = true
       · simp only [hf, ↓reduceIte]; exact (invariant_2 hf).symm
       · simp only [hf, Bool.false_eq_true, ↓reduceIte]
         conv_rhs => rw [Pure.numberEndFrom]
         simp [show text.length ≤ p by simp_all <;> omega])
    | (intro _
       conv_lhs => rw [Pure.numberEndFrom]
       split_ifs <;> simp_all <;> omega)
    | (rw [← invariant_1]; clear invariant_1
       conv_rhs => rw [Pure.numberEndFrom]
       split_ifs <;> simp_all <;> omega)

prove_correct findText by
  velvet_vcgen [findText] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at *)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  all_goals first
    | (rw [← invariant_1]; clear invariant_1
       by_cases hf : found = true
       · simp only [hf, ↓reduceIte]; exact (invariant_2 hf).symm
       · simp only [hf, Bool.false_eq_true, ↓reduceIte]
         conv_rhs => rw [Pure.findFrom]
         simp [show text.length < p + needle.length by simp_all <;> omega])
    | (intro _
       conv_lhs => rw [Pure.findFrom]
       split_ifs <;> simp_all <;> omega)
    | (rw [← invariant_1]; clear invariant_1
       conv_rhs => rw [Pure.findFrom]
       split_ifs <;> simp_all <;> omega)

prove_correct rawQuote by
  velvet_vcgen [rawQuote] with (expose_names; try finish)
  all_goals (rw [Pure.rawQuoteAt]; subst_vars; split_ifs <;> (try intros) <;> simp_all [or_assoc])

prove_correct stopAt by
  velvet_vcgen [stopAt] with (expose_names; try finish)
  all_goals (rw [Pure.stopsAt]; subst_vars)
  all_goals (split_ifs <;> simp_all)

prove_correct kindAt by
  velvet_vcgen [kindAt] with (expose_names; try finish)
  all_goals (rw [Pure.plainKind]; subst_vars)
  all_goals (try simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.not_eq_eq_eq_not, Bool.not_true] at *)
  all_goals (split_ifs <;> simp_all)

prove_correct spanPlain by
  velvet_vcgen [spanPlain] with (expose_names; try finish)
  all_goals (rw [Pure.plainSpan]; subst_vars)
  all_goals simp_all

prove_correct directiveEnd by
  velvet_vcgen [directiveEnd] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at *)
  all_goals (try simp at h_loop)
  all_goals (try simp at h_done_with)
  all_goals first
    | (rw [← invariant_1]; clear invariant_1
       by_cases hf : found = true
       · simp only [hf, ↓reduceIte]; exact (invariant_2 hf).symm
       · simp only [hf, Bool.false_eq_true, ↓reduceIte]
         conv_rhs => rw [Pure.directiveEndFrom]
         simp [show text.length ≤ p by simp_all <;> omega])
    | (intro _
       conv_lhs => rw [Pure.directiveEndFrom]
       split_ifs <;> simp_all <;> omega)
    | (rw [← invariant_1]; clear invariant_1
       conv_rhs => rw [Pure.directiveEndFrom]
       split_ifs <;> simp_all <;> omega)

prove_correct spanAt by
  velvet_vcgen [spanAt] with (expose_names; try finish)
  all_goals (rw [Pure.cSpan]; subst_vars)
  all_goals (try simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at *)
  all_goals (split_ifs <;> simp_all)

namespace CRules

theorem starts_push (acc : Array Int) (rest rest' whole : Array Nat) (x : Nat) (h : rest = #[x] ++ rest')
    (h3 : acc.size + rest.size = whole.size)
    (h4 : ∀ i < acc.size, acc[i]! = ((whole[i]! : Nat) : Int))
    (h5 : ∀ i < rest.size, rest[i]! = whole[acc.size + i]!) :
    (acc.push (x : Int)).size + rest'.size = whole.size ∧
    (∀ i < (acc.push (x : Int)).size, (acc.push (x : Int))[i]! = ((whole[i]! : Nat) : Int)) ∧
    (∀ i < rest'.size, rest'[i]! = whole[(acc.push (x : Int)).size + i]!) := by
  subst h
  refine ⟨?_, ?_, ?_⟩
  · simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil] at h3
    simp only [Array.size_push]; omega
  · intro i hi
    simp only [Array.size_push] at hi
    rcases Nat.lt_or_ge i acc.size with hlt | hge
    · rw [getElem!_pos (acc.push (x : Int)) i (by simp; omega), Array.getElem_push_lt hlt, ← getElem!_pos acc i hlt]
      exact h4 i hlt
    · have hi' : i = acc.size := by omega
      subst hi'
      have := h5 0 (by simp)
      simp only [Nat.add_zero] at this
      rw [← this]
      simp
  · intro i hi
    have := h5 (i + 1) (by simp; omega)
    rw [Array.size_push, show acc.size + 1 + i = acc.size + (i + 1) by omega, ← this]
    rw [getElem!_pos _ (i + 1) (by simp; omega), getElem!_pos rest' i hi]
    simp [Array.getElem_append_right]

theorem cspan_line_end (text : String) (r : CRead) (p : Nat) (ls : Bool) (pw : Nat)
    (h : (Pure.cSpan text r p ls pw).lineComment = true) :
    (Pure.cSpan text r p ls pw).«end» = ((Pure.lineEndFrom text r p p : Nat) : Int) := by
  revert h
  unfold Pure.cSpan
  dsimp only
  split
  · simp
  · unfold Pure.plainSpan
    dsimp only
    split_ifs <;> simp_all

theorem push_lt (a : Array Int) (x : Int) (k : Nat) (hk : k < a.size) : (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), Array.getElem_push_lt hk, ← getElem!_pos a k hk]

theorem push_last (a : Array Int) (x : Int) : (a.push x)[a.size]! = x := by
  simp

theorem pick_eq (b : Bool) (P : Prop) [Decidable P] (h : b = true ↔ P) (x y : String) :
    (if b = true then x else y) = (if P then x else y) := by
  by_cases hp : P <;> simp_all

theorem comments_skip (text : String) (r : CRead) (p : Nat) (te : Int) (nx : Nat) (ls : Bool) (pw : Nat)
    (h : p < text.length) (hn : p < nx) :
    Pure.commentsFrom text r p te nx ls pw = Pure.commentsFrom text r (p + 1) te nx ls pw := by
  conv_lhs => rw [Pure.commentsFrom]
  simp [show ¬ p ≥ text.length by omega, hn]

theorem comments_inside (text : String) (r : CRead) (p : Nat) (te : Int) (nx : Nat) (ls : Bool) (pw : Nat)
    (h : p < text.length) (hn : ¬ p < nx) (ht : (p : Int) < te) :
    Pure.commentsFrom text r p te nx ls pw =
      Pure.commentsFrom text r (p + 1) te (Pure.logicalNext text r p) ls (Pure.prevAfter pw (Pure.logicalChar text r p)) := by
  conv_lhs => rw [Pure.commentsFrom]
  simp [show ¬ p ≥ text.length by omega, hn, ht]

theorem comments_token (text : String) (r : CRead) (p : Nat) (te : Int) (nx : Nat) (ls : Bool) (pw : Nat)
    (h : p < text.length) (hn : ¬ p < nx) (ht : ¬ (p : Int) < te) :
    Pure.commentsFrom text r p te nx ls pw =
      (if (Pure.cSpan text r p ls pw).lineComment = true then #[p] else #[]) ++
        Pure.commentsFrom text r (p + 1) (Pure.cSpan text r p ls pw).«end» (Pure.logicalNext text r p)
          (Pure.cSpan text r p ls pw).lineStart (Pure.prevAfter pw (Pure.logicalChar text r p)) := by
  conv_lhs => rw [Pure.commentsFrom]
  simp only [show ¬ p ≥ text.length by omega, hn, ht, ↓reduceIte]
  split <;> simp_all

theorem mask_skip (text : String) (r : CRead) (co : Bool) (p : Nat) (te : Int) (nx : Nat) (ls : Bool) (pw : Nat) (f t : Int) (cm : Bool)
    (h : p < text.length) (hn : p < nx) :
    Pure.maskFrom text r co p te nx ls pw f t cm =
      (if ¬(JSString.slice text p (p + 1) = "\n" ∨ JSString.slice text p (p + 1) = "\r") ∧ (p : Int) ≥ f ∧ (p : Int) < t ∧ (cm = true ∨ ¬co = true)
        then " " else JSString.slice text p (p + 1)) ++ Pure.maskFrom text r co (p + 1) te nx ls pw f t cm := by
  conv_lhs => rw [Pure.maskFrom]
  simp [show ¬ p ≥ text.length by omega, hn]

theorem mask_inside (text : String) (r : CRead) (co : Bool) (p : Nat) (te : Int) (nx : Nat) (ls : Bool) (pw : Nat) (f t : Int) (cm : Bool)
    (h : p < text.length) (hn : ¬ p < nx) (ht : (p : Int) < te) :
    Pure.maskFrom text r co p te nx ls pw f t cm =
      (if ¬(JSString.slice text p (p + 1) = "\n" ∨ JSString.slice text p (p + 1) = "\r") ∧ (p : Int) ≥ f ∧ (p : Int) < t ∧ (cm = true ∨ ¬co = true)
        then " " else JSString.slice text p (p + 1)) ++
        Pure.maskFrom text r co (p + 1) te (Pure.logicalNext text r p) ls (Pure.prevAfter pw (Pure.logicalChar text r p)) f t cm := by
  conv_lhs => rw [Pure.maskFrom]
  simp [show ¬ p ≥ text.length by omega, hn, ht]

theorem mask_token (text : String) (r : CRead) (co : Bool) (p : Nat) (te : Int) (nx : Nat) (ls : Bool) (pw : Nat) (f t : Int) (cm : Bool)
    (h : p < text.length) (hn : ¬ p < nx) (ht : ¬ (p : Int) < te) :
    Pure.maskFrom text r co p te nx ls pw f t cm =
      (if ¬(JSString.slice text p (p + 1) = "\n" ∨ JSString.slice text p (p + 1) = "\r") ∧ (p : Int) ≥ (Pure.cSpan text r p ls pw).«from» ∧
          (p : Int) < (Pure.cSpan text r p ls pw).«to» ∧ ((Pure.cSpan text r p ls pw).comment = true ∨ ¬co = true)
        then " " else JSString.slice text p (p + 1)) ++
        Pure.maskFrom text r co (p + 1) (Pure.cSpan text r p ls pw).«end» (Pure.logicalNext text r p) (Pure.cSpan text r p ls pw).lineStart
          (Pure.prevAfter pw (Pure.logicalChar text r p)) (Pure.cSpan text r p ls pw).«from» (Pure.cSpan text r p ls pw).«to»
          (Pure.cSpan text r p ls pw).comment := by
  conv_lhs => rw [Pure.maskFrom]
  simp [show ¬ p ≥ text.length by omega, hn, ht]

end CRules

set_option maxHeartbeats 4000000 in
prove_correct readCText by
  velvet_vcgen [readCText] with (expose_names; try finish)
  all_goals (try simp only [CRules.join_push, CRules.join_empty, CRules.join_nil, String.append_empty] at *)
  all_goals (try simp only [String.append_assoc] at *)
  all_goals (try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *)
  all_goals first
    -- the end: every character read
    | (have hend : text.length ≤ p := by omega
       have hc : Pure.commentsFrom text r p tokenEnd next lineStart prev = #[] := by
         rw [Pure.commentsFrom]; simp [hend]
       have hm : ∀ co, Pure.maskFrom text r co p tokenEnd next lineStart prev «from» «to» comment = "" := by
         intro co; rw [Pure.maskFrom]; simp [hend]
       first
         | (rw [hc] at invariant_2; simpa using invariant_2)
         | (rw [hm false] at invariant_5; simpa using invariant_5)
         | (rw [hm true] at invariant_6; simpa using invariant_6))
    -- inside a line splice or a trigraph: the same token
    | (have hs := CRules.comments_skip text r p tokenEnd next lineStart prev h_loop if_cond
       first
         | (rw [← hs]; assumption)
         | (first
              | (rw [← invariant_5, CRules.mask_skip text r false p tokenEnd next lineStart prev «from» «to» comment h_loop if_cond])
              | (rw [← invariant_6, CRules.mask_skip text r true p tokenEnd next lineStart prev «from» «to» comment h_loop if_cond])
            congr 3
            apply CRules.pick_eq
            simp [ge_iff_le, and_assoc]))
    -- inside a token: its blanks go on
    | (have ht : (p : Int) < tokenEnd := by omega
       have hs := CRules.comments_inside text r p tokenEnd next lineStart prev h_loop if_cond ht
       subst_vars
       first
         | (rw [← hs]; done)
         | (rw [← hs]; assumption)
         | (first
              | (rw [← invariant_5, CRules.mask_inside text r false p tokenEnd next lineStart prev «from» «to» comment h_loop if_cond ht])
              | (rw [← invariant_6, CRules.mask_inside text r true p tokenEnd next lineStart prev «from» «to» comment h_loop if_cond ht])
            congr 3
            apply CRules.pick_eq
            simp [ge_iff_le, and_assoc]))
    -- the start: nothing read yet
    | (subst_vars; simp [Pure.readComments, Pure.readMask]; done)
    -- a token starts here
    | (have ht : ¬ (p : Int) < tokenEnd := by omega
       have hs := CRules.comments_token text r p tokenEnd next lineStart prev h_loop if_cond ht
       subst_vars
       first
         | (first
              | (rw [← invariant_5, CRules.mask_token text r false p tokenEnd next lineStart prev «from» «to» comment h_loop if_cond ht])
              | (rw [← invariant_6, CRules.mask_token text r true p tokenEnd next lineStart prev «from» «to» comment h_loop if_cond ht])
            congr 3
            apply CRules.pick_eq
            simp [ge_iff_le, and_assoc])
         | (simp only [if_cond_2, ↓reduceIte] at hs
            have hp := CRules.starts_push starts _ _ _ p hs invariant_2 invariant_3 invariant_4
            first
              | exact hp.1
              | exact hp.2.1
              | exact hp.2.2)
         | (simp [if_cond_2] at hs
            first
              | (rw [← hs]; done)
              | (rw [← hs]; assumption))
         | (simp only [if_cond_2, ↓reduceIte] at hs
            intro i hi
            simp only [Array.size_push] at hi
            rcases Nat.lt_or_ge i ends.size with hlt | hge
            · rw [getElem!_pos (ends.push _) i (by simp; omega), Array.getElem_push_lt hlt, ← getElem!_pos ends i hlt]
              exact invariant_9 i hlt
            · have hi' : i = ends.size := by omega
              subst hi'
              have hlast : (ends.push (Pure.cSpan text r p lineStart prev).«end»)[ends.size]! = (Pure.cSpan text r p lineStart prev).«end» := by simp
              rw [hlast, CRules.cspan_line_end text r p lineStart prev if_cond_2, invariant_8]
              have h0 := invariant_4 0 (by rw [hs]; simp)
              rw [hs] at h0
              simp at h0
              rw [← h0]))

prove_correct agreeMask by
  velvet_vcgen [agreeMask] with (expose_names; try finish)
  all_goals (try simp only [CRules.join_push, CRules.join_empty, CRules.join_nil, String.append_empty] at *)
  all_goals (try simp only [← String.append_assoc] at *)
  all_goals (try generalize «done» ++ String.intercalate "" parts.toList = acc at *)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at *)
  all_goals first
    | (simp; done)
    | (have hx : (if JSString.slice a (↑k) (↑k + 1) = " " ∧ JSString.slice b (↑k) (↑k + 1) = " " then
           " " else JSString.slice text (↑k) (↑k + 1)).length = 1 := by
         split
         · rfl
         · exact CRules.slice_char_length text k (by omega)
       first
         | (rw [String.length_append, hx]; omega)
         | (intro i hi
            rw [CRules.slice_append_char acc _ i hx (by omega)]
            split
            · rename_i hlt; exact invariant_3 i (by omega)
            · rename_i hge
              have hik : i = k := by omega
              subst hik
              rfl))

prove_correct agreeStarts by
  velvet_vcgen [agreeStarts] with (expose_names; skip)
  all_goals (try (simp; done))
  all_goals (try omega)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at *)
  all_goals (try assumption)
  -- the end: every comment of the first list read
  all_goals (try (intro k hk; obtain ⟨m, hm, h1, h2⟩ := invariant_5 k hk; exact ⟨m, by omega, h1, h2⟩))
  all_goals (try (intro m hm; exact invariant_7 m (by omega)))
  all_goals (try omega)
  all_goals first
    | (simp [invariant_3]; done)
    -- the second list steps past a start below the first's
    | (intro _ m hm
       rcases Nat.lt_or_ge m j with hlt | hge
       · exact invariant_4 h_loop m hlt
       · have : m = j := by omega
         subst this; exact if_cond.2)
    -- past a start of the first list, every start of the second before j still lies below the next one
    | (intro hi1 m hm
       have h1 := invariant_4 h_loop m hm
       have h2 := require_3 i (i + 1) (by omega) hi1
       omega)
    -- a kept comment comes from the first list
    | (intro k hk
       simp only [Array.size_push] at hk
       rcases Nat.lt_or_ge k keptStarts.size with hlt | hge
       · obtain ⟨m, hm, h1, h2⟩ := invariant_5 k hlt
         refine ⟨m, by omega, ?_, ?_⟩
         · rw [CRules.push_lt _ _ _ hlt]; exact h1
         · rw [CRules.push_lt _ _ _ (by omega)]; exact h2
       · have : k = keptStarts.size := by omega
         subst this
         refine ⟨i, by omega, ?_, ?_⟩
         · rw [CRules.push_last]
         · rw [← invariant_3, CRules.push_last])
    -- a kept comment is the second reading's too
    | (intro k hk
       simp only [Array.size_push] at hk
       rcases Nat.lt_or_ge k keptStarts.size with hlt | hge
       · obtain ⟨m, hm, h1, h2⟩ := invariant_6 k hlt
         refine ⟨m, hm, ?_, ?_⟩
         · rw [CRules.push_lt _ _ _ hlt]; exact h1
         · rw [CRules.push_lt _ _ _ (by omega)]; exact h2
       · have : k = keptStarts.size := by omega
         subst this
         refine ⟨j, if_cond_1.1.1, ?_, ?_⟩
         · rw [CRules.push_last]; exact if_cond_1.1.2
         · rw [← invariant_3, CRules.push_last]; exact if_cond_1.2)
    -- every comment both lists hold so far is kept, the one just kept among them
    | (intro m hm hb
       rcases Nat.lt_or_ge m i with hlt | hge
       · obtain ⟨k, hk, h1, h2⟩ := invariant_7 m hlt hb
         refine ⟨k, by simp; omega, ?_, ?_⟩
         · rw [CRules.push_lt _ _ _ hk]; exact h1
         · rw [CRules.push_lt _ _ _ (by omega)]; exact h2
       · have : m = i := by omega
         subst this
         refine ⟨keptStarts.size, by simp, ?_, ?_⟩
         · rw [CRules.push_last]
         · rw [← invariant_3, CRules.push_last])
    -- a comment not kept is not the second reading's
    | (intro m hm hb
       rcases Nat.lt_or_ge m i with hlt | hge
       · exact invariant_7 m hlt hb
       · have : m = i := by omega
         subst this
         exfalso
         obtain ⟨b, hb1, hb2, hb3⟩ := hb
         rcases Nat.lt_trichotomy b j with hlt' | heq | hgt
         · have := invariant_4 h_loop b hlt'; omega
         · subst heq; exact if_cond_1 ⟨⟨hb1, hb2⟩, hb3⟩
         · have hj : j < rStarts.size := by omega
           have h1 := require_4 j b hgt hb1
           have h2 : ¬ rStarts[j]! < starts[m]! := fun h => if_cond ⟨hj, h⟩
           omega)
    -- the kept starts stay in order
    | (intro a b hab hb
       simp only [Array.size_push] at hb
       rcases Nat.lt_or_ge b keptStarts.size with hlt | hge
       · rw [CRules.push_lt _ _ _ hlt, CRules.push_lt _ _ _ (by omega)]; exact invariant_8 a b hab hlt
       · have : b = keptStarts.size := by omega
         subst this
         rw [CRules.push_lt _ _ _ hab, CRules.push_last]
         exact invariant_9 h_loop a hab)
    -- every kept start lies below the first list's next one
    | (intro hi1 k hk
       have h2 := require_3 i (i + 1) (by omega) hi1
       first
         | (simp only [Array.size_push] at hk
            rcases Nat.lt_or_ge k keptStarts.size with hlt | hge
            · rw [CRules.push_lt _ _ _ hlt]; have := invariant_9 h_loop k hlt; omega
            · have : k = keptStarts.size := by omega
              subst this
              rw [CRules.push_last]; exact h2)
         | (have := invariant_9 h_loop k hk; omega))

prove_correct readingOf by
  velvet_vcgen [readingOf] with (expose_names; try finish)

prove_correct allBlank by
  velvet_vcgen [allBlank] with (expose_names; try finish)

namespace CRules

theorem all_blank_one (text : String) (co : Bool) (i : Nat) :
    Pure.allBlank text co i 1 = decide (JSString.slice (Pure.readMask text (Pure.readingOf 0) co) i (i + 1) = " ") := by
  rw [Pure.allBlank, Pure.allBlank]
  simp

theorem all_blank_succ (text : String) (co : Bool) (i n : Nat) :
    Pure.allBlank text co i (n + 1) =
      (Pure.allBlank text co i n && decide (JSString.slice (Pure.readMask text (Pure.readingOf n) co) i (i + 1) = " ")) := by
  rw [Pure.allBlank]
  simp

/-- The first reading agreed with itself blanks what it blanks. -/
theorem agree_first (t m : String) :
    (if m = " " ∧ m = " " then " " else t) = (if decide (m = " ") = true then " " else t) := by
  simp

/-- One more reading agreed: blanked where every reading so far and this one blank. -/
theorem agree_step (t x m : String) (b : Bool) (hx : x = if b = true then " " else t) :
    (if x = " " ∧ m = " " then " " else t) = (if (b && decide (m = " ")) = true then " " else t) := by
  subst hx
  by_cases hb : b = true <;> by_cases hm : m = " " <;> by_cases ht : t = " " <;> simp [hb, hm, ht]

end CRules

prove_correct agreeReadings by
  velvet_vcgen [agreeReadings] with (expose_names; skip)
  all_goals (try omega)
  all_goals (try assumption)
  all_goals first
    -- after the twelfth reading, what holds for the readings so far holds for all twelve
    | (have h12 : n = 12 := by omega
       subst h12
       assumption)
    -- the first reading's masks, agreed with themselves
    | (intro i hi
       first
         | rw [ensures_2_1 i hi, CRules.all_blank_one, ensures_3, ensures_1]
         | rw [ensures_2_2 i hi, CRules.all_blank_one, ensures_4, ensures_1]
       exact CRules.agree_first _ _)
    -- one more reading's masks agreed
    | (intro i hi
       first
         | (rw [ensures_2_4 i hi, CRules.all_blank_succ, ensures_3_1, ensures_1_4]
            exact CRules.agree_step _ _ _ _ (invariant_5 i hi))
         | (rw [ensures_2_5 i hi, CRules.all_blank_succ, ensures_4_1, ensures_1_4]
            exact CRules.agree_step _ _ _ _ (invariant_6 i hi)))
    -- the first reading records each of its comments
    | (intro k hk q hq
       obtain rfl : q = 0 := by omega
       subst ensures_1
       exact ⟨k, by rw [← ensures_1_1]; exact hk, (ensures_2 k hk).symm, (ensures_8 k (by rw [ensures_7]; exact hk)).symm⟩)
    -- and keeps every comment of its own
    | (intro a' ha _
       subst ensures_1
       exact ⟨a', by rw [ensures_1_1]; exact ha, ensures_2 a' (by rw [ensures_1_1]; exact ha),
         ensures_8 a' (by rw [ensures_7, ensures_1_1]; exact ha)⟩)
    -- a comment still kept is recorded by every reading so far, the one just read among them
    | (intro k hk q hq
       subst ensures_1_4
       rcases Nat.lt_or_ge q n with hlt | hge
       · obtain ⟨m, hm, h1, h2⟩ := ensures_2_6 k hk
         obtain ⟨b, hb, h3, h4⟩ := invariant_8 m hm q hlt
         exact ⟨b, hb, by rw [h3, h1], by rw [h4, h2]⟩
       · obtain rfl : q = n := by omega
         obtain ⟨b, hb, h1, h2⟩ := ensures_3_2 k hk
         refine ⟨b, by rw [← ensures_1_5]; exact hb, ?_, ?_⟩
         · rw [← h1, ensures_2_3 b hb]
         · rw [← h2, ensures_8_1 b (by rw [ensures_7_1]; exact hb)])
    -- a comment every reading so far records is still kept
    | (intro a' ha hall
       subst ensures_1_4
       obtain ⟨k', hk', h1, h2⟩ := invariant_9 a' ha (fun q hq => hall q (by omega))
       obtain ⟨b, hb, h3, h4⟩ := hall n (by omega)
       have hb' : b < a_5.starts.size := by rw [ensures_1_5]; exact hb
       obtain ⟨k, hk, h5, h6⟩ := ensures_4_2 k' hk'
         ⟨b, hb', by rw [ensures_2_3 b hb', h1, h3],
          by rw [ensures_8_1 b (by rw [ensures_7_1]; exact hb'), h2, h4]⟩
       exact ⟨k, hk, by rw [h5, h1], by rw [h6, h2]⟩)
    -- a kept comment is one of those agreed before
    | (intro k hk
       obtain ⟨m, hm, h1, _⟩ := ensures_2_6 k hk
       rw [← h1]
       exact invariant_11 m hm)
    -- the first reading's comments start in the text
    | (intro k hk
       refine ⟨?_, ensures_6 k hk⟩
       rw [ensures_2 k hk]
       exact Int.natCast_nonneg _)

prove_correct lineBreaks by
  velvet_vcgen [lineBreaks] with (expose_names; try finish)

namespace CRules

/-- One more character read: a line ends at a carriage return, and at a line feed no carriage return comes before. -/
theorem line_breaks_succ (text : String) (k : Nat) :
    Pure.lineBreaks text (k + 1) = Pure.lineBreaks text k +
      (if JSString.slice text (↑k) (↑k + 1) = "\r" ∨ JSString.slice text (↑k) (↑k + 1) = "\n" ∧
          (k < 1 ∨ JSString.slice text (↑k - 1) ↑k ≠ "\r") then 1 else 0) := by
  rw [Pure.lineBreaks]
  have h2 : (k : ℤ) + 1 - 2 = (k : ℤ) - 1 := by omega
  have h4 : (k + 1 < 2) ↔ (k < 1) := by omega
  simp only [show k + 1 ≠ 0 by omega, ↓reduceIte, Nat.add_sub_cancel, Nat.cast_add, Nat.cast_one, add_sub_cancel_right, h2, h4]

end CRules

prove_correct commentLines by
  velvet_vcgen [commentLines] with (expose_names; try finish)
  all_goals (try (rw [Pure.lineBreaks]; simp; done))
  all_goals (try simp only [Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq, decide_not, Bool.not_eq_true', Bool.not_eq_eq_eq_not, Bool.not_true] at *)
  all_goals first
    -- the line after a character that ends one, or not
    | (rw [invariant_4, CRules.line_breaks_succ]
       split_ifs <;> simp_all <;> omega)
    -- the line of the comment that starts here
    | (intro d hd
       rcases Nat.lt_or_ge d c with hlt | hge
       · obtain ⟨j, h1, h2⟩ := invariant_6 d hlt
         exact ⟨j, h1, by rw [CRules.push_lt _ _ _ (by omega)]; exact h2⟩
       · have hdc : d = c := by omega
         subst hdc
         refine ⟨k, if_cond.2, ?_⟩
         rw [← invariant_3, CRules.push_last, invariant_4]
         first | omega | simp | (push_cast; omega) | (simp [Offset]; omega))
    -- past a comment's start, the next one starts later
    | (intro h
       have h1 := require_1 c (c + 1) (by omega) h
       have h2 := if_cond.2
       omega)
    -- or here is no comment's start
    | (intro h
       have h1 := invariant_5 h
       have h2 : ¬ starts[c]! = ↑k := fun e => if_cond ⟨h, e⟩
       omega)
    -- every start is read by the end of the text
    | (have hc : c = starts.size := by
         rcases Nat.lt_or_ge c starts.size with hlt | hge
         · have h1 := invariant_5 hlt
           have h2 := (require_2 c hlt).2
           omega
         · omega
       first
         | omega
         | (intro d hd
            exact invariant_6 d (by omega)))

prove_correct spotCommentLineAfterCrLf by
  velvet_vcgen [spotCommentLineAfterCrLf] with (expose_names; skip)
  -- one start: no pair of starts to order
  · intro a b hab hb
    simp at hb
    omega
  -- the start is inside the text
  · intro a ha
    have h0 : a = 0 := by simp at ha; omega
    subst h0
    decide +kernel
  -- its line is one more than the lines that end before it: \r\n and \r
  · obtain ⟨j, h1, h2⟩ := ensures_2 0 (by simp)
    have h5 : ((5 : Nat) : Int) = (j : Int) := h1
    have hj : j = 5 := by omega
    subst hj
    rw [h2]
    decide +kernel

prove_correct spotAgreedRawStringHidesComment by
  velvet_vcgen [spotAgreedRawStringHidesComment] with (expose_names; skip)
  -- a comment counted would be one GNU C17 with the standard's lexer records, and that reading records none
  rcases Nat.eq_zero_or_pos a.starts.size with h | h
  · simp [h]
  · exfalso
    obtain ⟨b, hb, -⟩ := ensures_6 0 h 3 (by omega)
    have h0 : (Pure.readComments "R\"(\n// t )\"" (Pure.readingOf 3)).size = 0 := by decide +kernel
    omega

prove_correct spotAgreedComment by
  velvet_vcgen [spotAgreedComment] with (expose_names; skip)
  -- every reading records the comment at 2 to the same end, so it counts; and each comment counted is one ISO C17 records
  obtain ⟨k, hk, -, -⟩ := ensures_7 0 (by decide +kernel) (by decide +kernel)
  obtain ⟨b, hb, h2, -⟩ := ensures_6 0 (by omega) 0 (by omega)
  have hs : (Pure.readComments "x // t" (Pure.readingOf 0)).size = 1 := by decide +kernel
  have hb0 : b = 0 := by omega
  subst hb0
  have hv : (Pure.readComments "x // t" (Pure.readingOf 0))[0]! = 2 := by decide +kernel
  rw [← h2, hv]
  first | rfl | norm_num | simp

prove_correct spotAgreedCodeBlanksLiteral by
  velvet_vcgen [spotAgreedCodeBlanksLiteral] with (expose_names; skip)
  -- every reading blanks the string's contents in its code
  have hb : Pure.allBlank "\"a\"" false 1 12 = true := by decide +kernel
  have h := ensures_3 1 (by decide +kernel)
  rw [hb] at h
  convert h using 2 <;> first | rfl | norm_num | simp | decide +kernel

prove_correct spotAgreedUncommentedKeepsLiteral by
  velvet_vcgen [spotAgreedUncommentedKeepsLiteral] with (expose_names; skip)
  -- no reading blanks the string's contents in its uncommented text
  have hb : Pure.allBlank "\"a\"" true 1 12 = false := by decide +kernel
  have h := ensures_4 1 (by decide +kernel)
  rw [hb] at h
  convert h using 2 <;> first | rfl | norm_num | simp | decide +kernel

prove_correct spotAgreedCommentLine by
  velvet_vcgen [spotAgreedCommentLine] with (expose_names; skip)
  -- commentLines' requirements are agreeReadings' guarantees: the comments start in order, inside the text
  · exact ensures_8
  · exact ensures_9
  -- the comment every reading records at 3 counts, and its line is one more than the one line that ends before it
  · obtain ⟨k, hk, -, -⟩ := ensures_7 0 (by decide +kernel) (by decide +kernel)
    obtain ⟨b, hb, h2, -⟩ := ensures_6 0 (by omega) 0 (by omega)
    have hs : (Pure.readComments "x\r\n// t" (Pure.readingOf 0)).size = 1 := by decide +kernel
    have hb0 : b = 0 := by omega
    subst hb0
    have hv : (Pure.readComments "x\r\n// t" (Pure.readingOf 0))[0]! = 3 := by decide +kernel
    rw [hv] at h2
    obtain ⟨j, h3, h4⟩ := ensures_2_1 0 (by omega)
    have hj : j = 3 := by
      have h33 : ((3 : Nat) : Int) = (j : Int) := h2.trans h3
      omega
    subst hj
    rw [h4]
    decide +kernel
