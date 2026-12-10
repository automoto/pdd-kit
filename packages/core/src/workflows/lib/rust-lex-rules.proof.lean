import «rust-lex-rules.def»
import «rust-lex-rules.spec»

set_option velvet.semantics.termination "total"

open RustLexRules

prove_correct unitAt by
  velvet_vcgen [unitAt]

prove_correct flagAt by
  velvet_vcgen [flagAt]

prove_correct isDigit by
  velvet_vcgen [isDigit]

prove_correct isDigitRun by
  velvet_vcgen [isDigitRun]

prove_correct nameEndsBefore by
  velvet_vcgen [nameEndsBefore]

prove_correct lineEndFrom by
  velvet_vcgen [lineEndFrom]

prove_correct blockEndFrom by
  velvet_vcgen [blockEndFrom]

prove_correct quotedEndFrom by
  velvet_vcgen [quotedEndFrom]

prove_correct hashesFrom by
  velvet_vcgen [hashesFrom]

prove_correct allHashes by
  velvet_vcgen [allHashes]

prove_correct rawCloseFrom by
  velvet_vcgen [rawCloseFrom]

prove_correct digitsEndFrom by
  velvet_vcgen [digitsEndFrom]

prove_correct nameEndFrom by
  velvet_vcgen [nameEndFrom]

prove_correct rawHashStart by
  velvet_vcgen [rawHashStart]

prove_correct quoteWidth by
  velvet_vcgen [quoteWidth]

prove_correct commentRule by
  velvet_vcgen [commentRule]

prove_correct literalRule by
  velvet_vcgen [literalRule]

prove_correct charRule by
  velvet_vcgen [charRule]

prove_correct lifetimeRule by
  velvet_vcgen [lifetimeRule]

prove_correct exponentRule by
  velvet_vcgen [exponentRule]

prove_correct integerRule by
  velvet_vcgen [integerRule]

prove_correct fractionRule by
  velvet_vcgen [fractionRule]

prove_correct numberRule by
  velvet_vcgen [numberRule]

prove_correct lineEnd by
  velvet_vcgen [lineEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · rw [← invariant_2]
    by_cases h : «end» < units.length
    · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Decidable.not_not] at h_done_with
      rw [ite_eq_left h, lineEndFrom_nl units «end» h (by exact h_done_with h)]
    · rw [ite_eq_right h, lineEndFrom_ge units «end» (by omega)]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, lineEndFrom_step units «end» h_loop.1 (by exact h_loop.2)]

prove_correct blockEnd by
  velvet_vcgen [blockEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with
    by_cases ho : «open» = true
    · rw [ite_eq_left ho, ← invariant_2 ho, blockEndFrom_ge units _ _ (by have := h_done_with ho; omega)]
    · rw [ite_eq_right ho]; exact invariant_3 ho
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond
    rw [← invariant_2 h_loop.1, blockEndFrom_open units scan depth h_loop.2 if_cond]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond if_cond_1
    rw [← invariant_2 h_loop.1, blockEndFrom_close_last units scan depth h_loop.2 if_cond if_cond_1 (by omega)]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond if_cond_1
    rw [← invariant_2 h_loop.1, blockEndFrom_close units scan depth h_loop.2 if_cond if_cond_1 (by omega)]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond if_cond_1
    rw [← invariant_2 h_loop.1, blockEndFrom_step units scan depth h_loop.2 if_cond if_cond_1]

prove_correct quotedEnd by
  velvet_vcgen [quotedEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · by_cases hc : closed = true
    · rw [ite_eq_left hc]; exact invariant_2 hc
    · have hs : units.length ≤ scan := by cases closed <;> simp at h_done_with hc ⊢; omega
      rw [ite_eq_right hc, ← invariant_1 hc, quotedEndFrom_ge units _ _ _ hs]
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_1 (by simp [h_loop.1]), quotedEndFrom_close units scan _ _ h_loop.2 (by simpa using if_cond)]
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_1 (by simp [h_loop.1])]
    split
    · rename_i hb; rw [quotedEndFrom_escape units scan _ _ h_loop.2 (by simpa using if_cond) hb]
    · rename_i hb; rw [quotedEndFrom_step units scan _ _ h_loop.2 (by simpa using if_cond) hb]

prove_correct hashCount by
  velvet_vcgen [hashCount, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with
    have hz : Pure.hashesFrom units («from» + n) = 0 := by
      apply hashesFrom_stop
      by_cases hp : «from» + n < units.length
      · right; exact h_done_with hp
      · left; omega
    ((try unfold Offset at *); omega)
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [invariant_1, hashesFrom_step units («from» + n) h_loop.1 (by exact h_loop.2),
      show «from» + (n + 1) = «from» + n + 1 by omega]
    ((try unfold Offset at *); omega)

prove_correct rawClose by
  velvet_vcgen [rawClose, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · by_cases hc : closed = true
    · rw [ite_eq_left hc]; exact invariant_3 hc
    · have hs : units.length ≤ scan := by cases closed <;> simp at h_done_with hc ⊢; omega
      rw [ite_eq_right hc, ← invariant_2 hc, rawCloseFrom_ge units _ _ hs]
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop if_cond
    rw [← invariant_2 (by simp [h_loop.1]), rawCloseFrom_close units scan hashes h_loop.2 ⟨if_cond, if_cond_1⟩]
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop if_cond
    rw [← invariant_2 (by simp [h_loop.1]), rawCloseFrom_step units scan hashes h_loop.2 (fun h => if_cond_1 h.2)]
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop if_cond
    rw [← invariant_2 (by simp [h_loop.1]), rawCloseFrom_step units scan hashes h_loop.2 (fun h => if_cond h.1)]

prove_correct digitsEnd by
  velvet_vcgen [digitsEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · by_cases hg : going = true
    · have hs : units.length ≤ «end» := by cases going <;> simp at h_done_with hg ⊢; omega
      rw [← invariant_1 hg, digitsEndFrom_stop units _ _ (Or.inl hs)]
    · exact invariant_2 hg
  · intro hg
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 hg, digitsEndFrom_step units «end» hex h_loop.2 if_cond]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 h_loop.1, digitsEndFrom_stop units _ _ (Or.inr if_cond)]

prove_correct nameEnd by
  velvet_vcgen [nameEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  · by_cases hg : going = true
    · have hs : nameAt.length ≤ «end» := by cases going <;> simp at h_done_with hg ⊢; omega
      rw [← invariant_1 hg, nameEndFrom_stop nameAt wide _ (Or.inl hs)]
    · exact invariant_2 hg
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 h_loop.1, nameEndFrom_stop nameAt wide _ (Or.inr (by simpa using if_cond))]
  · intro hg
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 hg, nameEndFrom_wide nameAt wide «end» h_loop.2 (by simpa using if_cond) if_cond_1]
  · intro hg
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 hg, nameEndFrom_narrow nameAt wide «end» h_loop.2 (by simpa using if_cond) if_cond_1]

prove_correct exponentEnd by
  velvet_vcgen [exponentEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.exponentRule; simp_all)

prove_correct charEnd by
  velvet_vcgen [charEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with expose_names
  all_goals (subst_vars; unfold Pure.charRule; simp_all)

prove_correct integerEnd by
  velvet_vcgen [integerEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with expose_names
  all_goals (subst_vars; unfold Pure.integerRule; simp_all)

prove_correct fractionEnd by
  velvet_vcgen [fractionEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with expose_names
  all_goals (subst_vars; unfold Pure.fractionRule; simp_all)

prove_correct rustCommentEnd by
  velvet_vcgen [rustCommentEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.commentRule; simp_all)

prove_correct rustLiteralEnd by
  velvet_vcgen [rustLiteralEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with expose_names
  all_goals (subst_vars; unfold Pure.literalRule; simp_all)

prove_correct rustLifetimeEnd by
  velvet_vcgen [rustLifetimeEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.lifetimeRule; try simp_all)

prove_correct rustNumberEnd by
  velvet_vcgen [rustNumberEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with expose_names
  all_goals (subst_vars; unfold Pure.numberRule; simp_all)

prove_correct spotLineCommentStopsBeforeItsNewline by
  velvet_vcgen [spotLineCommentStopsBeforeItsNewline, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotBlockCommentsNest by
  velvet_vcgen [spotBlockCommentsNest, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotOpenBlockCommentRunsToTheEnd by
  velvet_vcgen [spotOpenBlockCommentRunsToTheEnd, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotSlashOpensNoComment by
  velvet_vcgen [spotSlashOpensNoComment, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotRawStringClosesAtItsHashes by
  velvet_vcgen [spotRawStringClosesAtItsHashes, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotRawStringNeedsAllItsHashes by
  velvet_vcgen [spotRawStringNeedsAllItsHashes, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotRawQuoteWithin260 by
  velvet_vcgen [spotRawQuoteWithin260, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotByteAndCRawStrings by
  velvet_vcgen [spotByteAndCRawStrings, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotStringRunsOverEscapesAndLines by
  velvet_vcgen [spotStringRunsOverEscapesAndLines, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotByteAndCStrings by
  velvet_vcgen [spotByteAndCStrings, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotCharAndByteLiterals by
  velvet_vcgen [spotCharAndByteLiterals, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotEscapedCharStopsAtItsLine by
  velvet_vcgen [spotEscapedCharStopsAtItsLine, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotWideCharIsOneCharacter by
  velvet_vcgen [spotWideCharIsOneCharacter, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotNewlineIsNoChar by
  velvet_vcgen [spotNewlineIsNoChar, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotNoLiteralAfterAName by
  velvet_vcgen [spotNoLiteralAfterAName, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotLifetime by
  velvet_vcgen [spotLifetime, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotRawLifetime by
  velvet_vcgen [spotRawLifetime, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotDecimalDigits by
  velvet_vcgen [spotDecimalDigits, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotHexDigits by
  velvet_vcgen [spotHexDigits, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotBasePrefixes by
  velvet_vcgen [spotBasePrefixes, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotFractions by
  velvet_vcgen [spotFractions, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotExponents by
  velvet_vcgen [spotExponents, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotSuffixes by
  velvet_vcgen [spotSuffixes, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotNoDigitNoNumber by
  velvet_vcgen [spotNoDigitNoNumber, unitAt, flagAt, isDigit, isDigitRun, nameEndsBefore, allHashes, rawHashStart, quoteWidth] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)
