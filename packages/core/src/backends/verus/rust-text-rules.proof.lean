import «rust-text-rules.def»
import «rust-text-rules.spec»

set_option velvet.semantics.termination "total"

open RustTextRules

prove_correct charAt by
  velvet_vcgen [charAt] with (expose_names; try finish)

prove_correct isAsciiWordChar by
  velvet_vcgen [isAsciiWordChar] with (expose_names; try finish)

prove_correct isHexDigit by
  velvet_vcgen [isHexDigit] with (expose_names; try finish)

prove_correct newlinesBefore by
  velvet_vcgen [newlinesBefore] with (expose_names; try finish)

prove_correct hexDigitsFrom by
  velvet_vcgen [hexDigitsFrom] with (expose_names; try finish)

prove_correct charLiteralLength by
  velvet_vcgen [charLiteralLength] with (expose_names; try finish)

prove_correct opensComment by
  velvet_vcgen [opensComment] with (expose_names; try finish)

prove_correct startsNothing by
  velvet_vcgen [startsNothing] with (expose_names; try finish)

prove_correct lineEndFrom by
  velvet_vcgen [lineEndFrom] with (expose_names; try finish)

prove_correct blockEndFrom by
  velvet_vcgen [blockEndFrom] with (expose_names; try finish)

prove_correct closeQuoteFrom by
  velvet_vcgen [closeQuoteFrom] with (expose_names; try finish)

prove_correct hashesFrom by
  velvet_vcgen [hashesFrom] with (expose_names; try finish)

prove_correct allHashes by
  velvet_vcgen [allHashes] with (expose_names; try finish)

prove_correct rawCloseFrom by
  velvet_vcgen [rawCloseFrom] with (expose_names; try finish)

prove_correct rawPrefixEnd by
  velvet_vcgen [rawPrefixEnd] with (expose_names; try finish)

prove_correct rawEndRule by
  velvet_vcgen [rawEndRule] with (expose_names; try finish)

prove_correct opensByteLiteral by
  velvet_vcgen [opensByteLiteral] with (expose_names; try finish)

prove_correct spanRule by
  velvet_vcgen [spanRule] with (expose_names; try finish)

prove_correct newlinesBetween by
  velvet_vcgen [newlinesBetween, charAt] with (expose_names; try finish)
  all_goals (rw [newlinesBefore_succ]; simp [if_cond_1]; ((try unfold Offset at *); omega))

prove_correct lineCommentEnd by
  velvet_vcgen [lineCommentEnd, charAt] with (expose_names; try finish)
  all_goals (try simp only [extract_get0] at *)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Decidable.not_not] at h_done_with
    by_cases h : «end» < chars.size
    · rw [ite_eq_left h, ← invariant_2, lineEndFrom_nl chars «end» h (by rw [charAt_of_lt chars _ h]; exact h_done_with h)]
    · rw [ite_eq_right h, ← invariant_2, lineEndFrom_ge chars «end» (by omega)]
  · simp only [extract_get0, Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, lineEndFrom_step chars «end» h_loop.1 (by rw [charAt_of_lt chars _ h_loop.1]; exact h_loop.2)]

prove_correct blockCommentEnd by
  velvet_vcgen [blockCommentEnd, charAt] with (expose_names; try finish)
  all_goals (try simp only [extract_get0] at *)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with
    by_cases ho : «open» = true
    · rw [ite_eq_left ho, ← invariant_2 ho, blockEndFrom_ge chars _ _ (by have := h_done_with ho; omega)]
    · rw [ite_eq_right ho]; exact invariant_3 ho
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond
    rw [← invariant_2 h_loop.1, blockEndFrom_open chars «end» depth h_loop.2 (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond)]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond if_cond_1
    rw [← invariant_2 h_loop.1, blockEndFrom_close_last chars «end» depth h_loop.2 (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond) (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond_1) (by omega)]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond if_cond_1
    rw [← invariant_2 h_loop.1, blockEndFrom_close chars «end» depth h_loop.2 (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond) (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond_1) (by omega)]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond if_cond_1
    rw [← invariant_2 h_loop.1, blockEndFrom_step chars «end» depth h_loop.2 (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond) (by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond_1)]

prove_correct quotedEnd by
  velvet_vcgen [quotedEnd, charAt] with (expose_names; try finish)
  all_goals (try simp only [extract_get0] at *)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Decidable.not_not] at h_done_with
    by_cases h : «end» < chars.size
    · rw [ite_eq_left h, ← invariant_1, closeQuoteFrom_quote chars _ «end» h (by rw [charAt_of_lt chars _ h]; exact h_done_with h)]
    · rw [ite_eq_right h, ← invariant_1, closeQuoteFrom_ge chars _ «end» (by omega)]
  · simp only [extract_get0, Bool.and_eq_true, decide_eq_true_eq] at h_loop
    have hq : Pure.charAt chars «end» ≠ Pure.charAt chars «at» := by rw [charAt_of_lt chars _ h_loop.1]; exact h_loop.2
    rw [← invariant_1]
    split
    · rename_i hb; rw [closeQuoteFrom_escape chars _ «end» h_loop.1 hq (by rw [charAt_of_lt chars _ h_loop.1]; exact hb)]
    · rename_i hb; rw [closeQuoteFrom_step chars _ «end» h_loop.1 hq (by rw [charAt_of_lt chars _ h_loop.1]; exact hb)]

prove_correct hashRun by
  velvet_vcgen [hashRun, charAt] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
    cases all
    · cases h : Pure.allHashes chars «from» n <;> simp_all
    · have : k = n := by have := h_done_with rfl; omega
      subst this
      simp only [Nat.sub_self, allHashes_zero, and_true] at invariant_2
      cases h : Pure.allHashes chars «from» k <;> simp_all
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    have e := allHashes_succ chars («from» + k) (n - (k + 1))
    rw [show n - (k + 1) + 1 = n - k by omega] at e
    rw [invariant_2, e]; simp [if_cond, show «from» + k + 1 = «from» + (k + 1) by omega]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    have e := allHashes_succ chars («from» + k) (n - (k + 1))
    rw [show n - (k + 1) + 1 = n - k by omega] at e
    simp only [Decidable.not_not] at if_cond
    rw [invariant_2, e]; simp [if_cond, show «from» + k + 1 = «from» + (k + 1) by omega]

prove_correct rawStringEnd by
  velvet_vcgen [rawStringEnd, charAt, rawPrefixEnd] with (expose_names; try finish)
  all_goals (try simp only [extract_get0] at *)
  · unfold Pure.rawEndRule; simp [if_cond]
  · have hh := rawStringEnd_hashes chars p hashes _ invariant_2 invariant_3 h_done_with
    unfold Pure.rawEndRule
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_1
    simp only [if_cond, ↓reduceIte, hh]
    rw [← invariant_2, ite_eq_left (by rcases if_cond_1 with h | h; left; ((try unfold Offset at *); omega); right; exact h)]
  · have hh := rawStringEnd_hashes chars p hashes _ invariant_2 invariant_3 h_done_with
    unfold Pure.rawEndRule
    simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, Decidable.not_not] at if_cond_1
    simp only [if_cond, ↓reduceIte, hh]
    rw [← invariant_2, ite_eq_right (show ¬(p ≥ «at» + 260 ∨ Pure.charAt chars p ≠ "\"") by
      rw [not_or]; exact ⟨by ((try unfold Offset at *); omega), by simp [if_cond_1.2]⟩)]
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq, not_and] at h_done_with_1
    by_cases hc : closed = true
    · rw [ite_eq_left hc]; exact invariant_4 hc
    · rw [ite_eq_right hc, ← invariant_5 hc, rawCloseFrom_ge chars j hashes (by have := h_done_with_1 (by simpa using hc); ((try unfold Offset at *); omega))]
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_5 (by simp [h_loop.1]), rawCloseFrom_close chars j hashes h_loop.2 ⟨by rw [charAt_of_lt chars _ h_loop.2]; exact if_cond_2, by rw [← ensures_1]; exact if_cond_3⟩]
  · intro hc
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_5 hc, rawCloseFrom_step chars j hashes h_loop.2 (fun h => if_cond_3 (by rw [ensures_1]; exact h.2))]
  · intro hc
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_5 hc, rawCloseFrom_step chars j hashes h_loop.2 (fun h => if_cond_2 (by rw [← charAt_of_lt chars _ h_loop.2]; exact h.1))]
  · simp only [extract_get0, Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [invariant_3, hashesFrom_step chars p h_loop.1 (by rw [charAt_of_lt chars _ h_loop.1]; exact h_loop.2)]; ((try unfold Offset at *); omega)

prove_correct spanEndAt by
  velvet_vcgen [spanEndAt, charAt, isAsciiWordChar, opensByteLiteral, charLiteralLength] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.spanRule; simp only [])
  · rw [ite_eq_left ((and_cond _ _).mp if_cond)]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_left ((and_cond _ _).mp if_cond_1)]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_right (fun h => if_cond_1 ((and_cond _ _).mpr h)),
      ite_eq_left ((rbc_cond _ _ _).mp if_cond_2), ite_eq_left if_cond_3]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_right (fun h => if_cond_1 ((and_cond _ _).mpr h)),
      ite_eq_left ((rbc_cond _ _ _).mp if_cond_2), ite_eq_right if_cond_3, ite_eq_left if_cond_4]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_right (fun h => if_cond_1 ((and_cond _ _).mpr h)),
      ite_eq_left ((rbc_cond _ _ _).mp if_cond_2), ite_eq_right if_cond_3, ite_eq_right if_cond_4]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_right (fun h => if_cond_1 ((and_cond _ _).mpr h)),
      ite_eq_right (fun h => if_cond_2 ((rbc_cond _ _ _).mpr h)), ite_eq_left if_cond_3, if_cond_3]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_right (fun h => if_cond_1 ((and_cond _ _).mpr h)),
      ite_eq_right (fun h => if_cond_2 ((rbc_cond _ _ _).mpr h)), ite_eq_right if_cond_3, ite_eq_left if_cond_4]
  · rw [ite_eq_right (fun h => if_cond ((and_cond _ _).mpr h)), ite_eq_right (fun h => if_cond_1 ((and_cond _ _).mpr h)),
      ite_eq_right (fun h => if_cond_2 ((rbc_cond _ _ _).mpr h)), ite_eq_right if_cond_3, ite_eq_right if_cond_4]

set_option maxHeartbeats 4000000 in
prove_correct rustSpans by
  velvet_vcgen [rustSpans, charAt] with (expose_names)
  all_goals (try subst_vars)
  -- the invariants hold at the start
  · omega
  · simp [Pure.newlinesBefore]
  · simp
  · simp
  · intro i hi; omega
  · intro i hi; omega
  · simp
  · simp
  -- when the loop ends, at is the source's end
  · have hat : «at» = chars.size := by omega
    subst hat; intro k hk; exact invariant_3 k hk
  · exact invariant_4
  · have hat : «at» = chars.size := by omega
    subst hat; exact invariant_5
  · have hat : «at» = chars.size := by omega
    subst hat; exact invariant_6
  · exact invariant_7
  · exact invariant_8
  -- a comment or literal starts at at
  · omega
  · have := spanRule_bounds chars «at» h_loop; omega
  · have := ensures_1_1 (by omega); omega
  · intro k hk
    simp only [Array.size_push] at hk
    rw [push_getElem! _ _ k hk]
    split
    · rename_i h; have := invariant_3 k h; omega
    · simp only []; constructor <;> omega
  · intro k hk
    simp only [Array.size_push] at hk
    rw [push_getElem! _ _ k (by omega), push_getElem! _ _ (k + 1) hk, ite_eq_left (by omega)]
    split
    · exact invariant_4 k (by assumption)
    · simp only []; have := invariant_3 k (by omega); omega
  · intro i hi hu
    obtain ⟨hold, hnew⟩ := uncovered_push _ _ i hu
    exact invariant_5 i (by simp only [] at hnew; omega) hold
  · intro i hi hu
    obtain ⟨hold, hnew⟩ := uncovered_push _ _ i hu
    exact invariant_6 i (by simp only [] at hnew; omega) hold
  · intro k hk
    simp only [Array.size_push] at hk
    rw [push_getElem! _ _ k hk]
    split
    · exact invariant_7 k (by assumption)
    · simp
  · intro k hk
    simp only [Array.size_push] at hk
    rw [push_getElem! _ _ k hk]
    split
    · exact invariant_8 k (by assumption)
    · simp
  -- code at at
  · omega
  · omega
  · rw [newlinesBefore_succ, ite_eq_left if_cond_1]; ((try unfold Offset at *); omega)
  · intro k hk; have := invariant_3 k hk; omega
  · exact invariant_4
  · intro i hi hu
    by_cases h : i < «at»
    · exact invariant_5 i h hu
    · have : i = «at» := by omega
      subst this
      have := spanRule_bounds chars i h_loop
      exact startsNothing_of_spanRule chars i h_loop (by omega)
  · intro i hi hu
    by_cases h : i < «at»
    · exact invariant_6 i h hu
    · have : i = «at» := by omega
      subst this
      have := spanRule_bounds chars i h_loop
      omega
  · exact invariant_7
  · exact invariant_8
  · omega
  · omega
  · rw [newlinesBefore_succ, ite_eq_right if_cond_1]; ((try unfold Offset at *); omega)
  · intro k hk; have := invariant_3 k hk; omega
  · exact invariant_4
  · intro i hi hu
    by_cases h : i < «at»
    · exact invariant_5 i h hu
    · have : i = «at» := by omega
      subst this
      have := spanRule_bounds chars i h_loop
      exact startsNothing_of_spanRule chars i h_loop (by omega)
  · intro i hi hu
    by_cases h : i < «at»
    · exact invariant_6 i h hu
    · have : i = «at» := by omega
      subst this
      have := spanRule_bounds chars i h_loop
      omega
  · exact invariant_7
  · exact invariant_8
  -- the invariants still hold where the loop stops
  all_goals first | assumption | rfl

prove_correct opensBracket by
  velvet_vcgen [opensBracket] with (expose_names; try finish)

prove_correct closesBracket by
  velvet_vcgen [closesBracket] with (expose_names; try finish)

prove_correct bracketDepth by
  velvet_vcgen [bracketDepth] with (expose_names; try finish)

prove_correct closeRule by
  velvet_vcgen [closeRule] with (expose_names; try finish)

prove_correct closingBracket by
  velvet_vcgen [closingBracket, opensBracket, closesBracket] with (expose_names; try finish)
  · rw [bracketDepth_self]
  · simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq, not_and, not_lt] at h_done_with
    by_cases hf : found = true
    · rw [ite_eq_left hf]; exact invariant_6 hf
    · rw [ite_eq_right hf, ← invariant_5 hf, closeRule_ge code «open» «at» (h_done_with (by simpa using hf))]
  · rw [bracketDepth_succ code «open» «at» (by omega), ite_eq_left if_cond, invariant_2]
  · intro _ _ hc
    simp only [Nat.cast_add, Nat.cast_one, Int.add_sub_cancel] at hc
    exact absurd hc (opens_not_closes _ if_cond)
  · intro hf
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_5 (by simp [h_loop.1]), closeRule_step code «open» «at» h_loop.2 (fun h => opens_not_closes _ if_cond h.1)]
  · rw [bracketDepth_succ code «open» «at» (by omega), ite_eq_right if_cond, ite_eq_left if_cond_1, invariant_2]; omega
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    have hd := bracketDepth_succ code «open» «at» (by omega)
    rw [ite_eq_right if_cond, ite_eq_left if_cond_1, ← invariant_2] at hd
    rw [← invariant_5 (by simp [h_loop.1]), closeRule_hit code «open» «at» h_loop.2 ⟨if_cond_1, by omega⟩]
  · rw [bracketDepth_succ code «open» «at» (by omega), ite_eq_right if_cond, ite_eq_left if_cond_1, invariant_2]; omega
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    have hd := bracketDepth_succ code «open» «at» (by omega)
    rw [ite_eq_right if_cond, ite_eq_left if_cond_1, ← invariant_2] at hd
    rw [← invariant_5 (by simp [h_loop.1]), closeRule_step code «open» «at» h_loop.2 (fun h => if_cond_2 (by omega))]
  · rw [bracketDepth_succ code «open» «at» (by omega), ite_eq_right if_cond, ite_eq_right if_cond_1, invariant_2]; omega
  · intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_5 (by simp [h_loop.1]), closeRule_step code «open» «at» h_loop.2 (fun h => if_cond_1 h.1)]

prove_correct newlinesBeforeText by
  velvet_vcgen [newlinesBeforeText] with (expose_names; try finish)

prove_correct lineOf by
  velvet_vcgen [lineOf] with (expose_names; try finish)
  · simp [Pure.newlinesBeforeText]
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
    by_cases h : index < «at»
    · rw [invariant_2, newlinesBeforeText_beyond text index «at» (h_done_with h) (by omega)]
    · rw [invariant_2, show index = «at» by omega]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [newlinesBeforeText_succ, ite_eq_left ⟨by omega, if_cond⟩, invariant_2]; ((try unfold Offset at *); omega)
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [newlinesBeforeText_succ, ite_eq_right (fun h => if_cond h.2), invariant_2]; ((try unfold Offset at *); omega)

prove_correct wordBefore by
  velvet_vcgen [wordBefore, isAsciiWordChar] with (expose_names; try finish)

prove_correct isJsSpace by
  velvet_vcgen [isJsSpace] with (expose_names; try finish)

prove_correct spacesFrom by
  velvet_vcgen [spacesFrom] with (expose_names; try finish)

prove_correct skipSpaces by
  velvet_vcgen [skipSpaces, isJsSpace] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
    by_cases hm : more = true
    · rw [← invariant_2, spacesFrom_ge code «at» (h_done_with hm)]
    · exact invariant_3 hm
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, spacesFrom_space code «at» h_loop.2 if_cond]
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, spacesFrom_stop code «at» h_loop.2 if_cond]

prove_correct verusOpenRule by
  velvet_vcgen [verusOpenRule] with (expose_names; try finish)

prove_correct verusOpenAt by
  velvet_vcgen [verusOpenAt, isAsciiWordChar] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.verusOpenRule; simp_all)

prove_correct attributeOpenRule by
  velvet_vcgen [attributeOpenRule] with (expose_names; try finish)

prove_correct attributeOpenAt by
  velvet_vcgen [attributeOpenAt] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.attributeOpenRule; simp_all)

set_option maxHeartbeats 4000000 in
prove_correct verusBlocks by
  velvet_vcgen [verusBlocks] with (expose_names)
  all_goals (try subst_vars)
  -- the invariants hold at the start
  · omega
  · simp
  · simp
  · simp
  · intro n hn; omega
  · simp
  -- when the loop ends, i is the code's end
  · have hi : i = code.length := by omega
    subst hi; intro k hk; exact invariant_2 k hk
  · exact invariant_3
  · exact invariant_4
  · have hi : i = code.length := by omega
    subst hi; exact invariant_5
  -- a verus! brace past the last body found: it is pushed
  · omega
  · omega
  · simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond
    intro k' hk'
    simp only [Array.size_push] at hk'
    rw [push_getElem! _ _ k' hk']
    split
    · obtain ⟨⟨n, hn, h1, h2⟩, h3⟩ := invariant_2 k' (by assumption)
      exact ⟨⟨n, by omega, h1, h2⟩, h3⟩
    · exact ⟨⟨i, by omega, if_cond.1, rfl⟩, rfl⟩
  · simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond
    intro k' hk'
    simp only [Array.size_push] at hk'
    rw [push_getElem! _ _ k' (by omega), push_getElem! _ _ (k' + 1) hk', ite_eq_left (by omega)]
    split
    · exact invariant_3 k' (by assumption)
    · simp only []
      obtain ⟨⟨n, hn, h1, h2⟩, _⟩ := invariant_2 k' (by omega)
      rw [← h2]
      exact verusOpenRule_mono code n i hn h1 if_cond.1
  · simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond
    obtain ⟨hpos, hlast⟩ := if_cond
    intro k' j hj hk'
    simp only [Array.size_push] at hk'
    rw [push_getElem! _ _ k' hk', push_getElem! _ _ j (by omega), ite_eq_left (by omega)]
    split
    · exact invariant_4 k' j hj (by assumption)
    · simp only []
      have hend : blocks[j]!.end ≤ Pure.verusOpenRule code i := by
        rcases hlast with h0 | hl
        · omega
        · by_cases hjl : j = blocks.size - 1
          · rw [hjl]; exact hl
          · have := invariant_6 (blocks.size - 1) j (by omega) (by omega); omega
      omega
  · simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond
    intro n hn hr
    by_cases h : n < i
    · exact exists_push_old _ _ (fun x : CodeRange => x.start ≤ Pure.verusOpenRule code n ∧ Pure.verusOpenRule code n < x.end) (invariant_5 n h hr)
    · have : n = i := by omega
      subst this
      apply exists_push_new _ _ (fun x : CodeRange => x.start ≤ Pure.verusOpenRule code n ∧ Pure.verusOpenRule code n < x.end)
      have hl := verusOpenRule_lt code n hr
      have hb := closeRule_bounds code (Pure.verusOpenRule code n) (Pure.verusOpenRule code n)
      unfold Offset at hl hb ⊢
      rw [Nat.min_eq_left (Nat.succ_le_of_lt hl)] at hb
      simp only []
      constructor <;> omega
  · simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond
    obtain ⟨hpos, hlast⟩ := if_cond
    intro k' j hj hk'
    simp only [Array.size_push] at hk'
    rw [push_getElem! _ _ k' hk', push_getElem! _ _ j (by omega), ite_eq_left (by omega)]
    split
    · exact invariant_6 k' j hj (by assumption)
    · simp only []
      have hl := verusOpenRule_lt code i hpos
      have hb := closeRule_bounds code (Pure.verusOpenRule code i) (Pure.verusOpenRule code i)
      unfold Offset at hl hb
      rw [Nat.min_eq_left (Nat.succ_le_of_lt hl)] at hb
      have hend : blocks[j]!.end ≤ Pure.verusOpenRule code i := by
        rcases hlast with h0 | hl
        · omega
        · by_cases hjl : j = blocks.size - 1
          · rw [hjl]; exact hl
          · have := invariant_6 (blocks.size - 1) j (by omega) (by omega); omega
      omega
  -- no verus! brace at i, or one inside the last body found: none is pushed
  · omega
  · omega
  · intro k' hk'
    obtain ⟨⟨n, hn, h1, h2⟩, h3⟩ := invariant_2 k' hk'
    exact ⟨⟨n, by omega, h1, h2⟩, h3⟩
  · exact invariant_3
  · exact invariant_4
  · simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, not_and, not_or, not_le] at if_cond
    intro n hn hr
    by_cases h : n < i
    · exact invariant_5 n h hr
    · have : n = i := by omega
      subst this
      obtain ⟨hne, hlt⟩ := if_cond hr
      obtain ⟨⟨m, hm, h1, h2⟩, _⟩ := invariant_2 (blocks.size - 1) (by omega)
      have hmn := verusOpenRule_mono code m n hm h1 hr
      exact ⟨blocks.size - 1, by omega, by rw [← h2]; exact Nat.le_of_lt hmn, hlt⟩
  · exact invariant_6
  all_goals assumption

set_option maxHeartbeats 4000000 in
prove_correct attributeRanges by
  velvet_vcgen [attributeRanges] with (expose_names)
  all_goals (try subst_vars)
  · omega
  · simp
  · simp
  · intro n hn; omega
  · have hi : i = code.length := by omega
    subst hi; intro k hk; exact invariant_2 k hk
  · exact invariant_3
  · have hi : i = code.length := by omega
    subst hi; exact invariant_4
  -- an attribute starts at i
  · omega
  · omega
  · intro k hk
    simp only [Array.size_push] at hk
    rw [push_getElem! _ _ k hk]
    split
    · have := invariant_2 k (by assumption); exact ⟨by omega, this.2⟩
    · exact ⟨by simp, rfl, if_cond, rfl⟩
  · intro k hk
    simp only [Array.size_push] at hk
    rw [push_getElem! _ _ k (by omega), push_getElem! _ _ (k + 1) hk, ite_eq_left (by omega)]
    split
    · exact invariant_3 k (by assumption)
    · simp only []; have := invariant_2 k (by omega); omega
  · intro n hn hr
    by_cases h : n < i
    · exact exists_push_old _ _ (fun x : AttributeRange => x.start = n) (invariant_4 n h hr)
    · exact exists_push_new _ _ (fun x : AttributeRange => x.start = n) (by simp only []; omega)
  -- no attribute starts at i
  · omega
  · omega
  · intro k hk; have := invariant_2 k hk; exact ⟨by omega, this.2⟩
  · exact invariant_3
  · intro n hn hr
    by_cases h : n < i
    · exact invariant_4 n h hr
    · have : n = i := by omega
      subst this; omega
  all_goals assumption

prove_correct spotNewlinesBetweenReversed by
  velvet_vcgen [spotNewlinesBetweenReversed] with (expose_names; try finish)

prove_correct spotNestedComment by
  velvet_vcgen [spotNestedComment] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotLineCommentEnd by
  velvet_vcgen [spotLineCommentEnd] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotRawStringHashes by
  velvet_vcgen [spotRawStringHashes] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotEscapedQuote by
  velvet_vcgen [spotEscapedQuote] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotCharLiteral by
  velvet_vcgen [spotCharLiteral] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotLifetimeIsCode by
  velvet_vcgen [spotLifetimeIsCode] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotUnicodeEscapeChar by
  velvet_vcgen [spotUnicodeEscapeChar] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotHexEscapeChar by
  velvet_vcgen [spotHexEscapeChar] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotByteRawString by
  velvet_vcgen [spotByteRawString] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotCRawString by
  velvet_vcgen [spotCRawString] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotCString by
  velvet_vcgen [spotCString] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotByteChar by
  velvet_vcgen [spotByteChar] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotIdentifierEndingInR by
  velvet_vcgen [spotIdentifierEndingInR] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotByteString by
  velvet_vcgen [spotByteString] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotUnclosedString by
  velvet_vcgen [spotUnclosedString] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotPlainCodeNoSpans by
  velvet_vcgen [spotPlainCodeNoSpans] with (expose_names; try finish)
  by_contra hne
  have h0 : 0 < a.size := by omega
  obtain ⟨h1, h2⟩ := ensures_1 0 h0
  have h5 := (ensures_5 0 h0).1
  have hs : a[0]!.start < 2 := by simp at h2; omega
  obtain h | h : a[0]!.start = 0 ∨ a[0]!.start = 1 := by omega
  all_goals (rw [h] at h5 h1; rw [← h5] at h1; revert h1; decide +kernel)

set_option maxHeartbeats 4000000 in
prove_correct spotStringSpanEnd by
  velvet_vcgen [spotStringSpanEnd] with (expose_names)
  have h0 : ¬¬∃ k < a.size, a[k]!.start ≤ 0 ∧ 0 < a[k]!.end := by
    intro hu
    have := ensures_4 0 (by decide) hu
    revert this; decide +kernel
  obtain ⟨k, hk, hs, he⟩ := Classical.not_not.mp h0
  have hk0 : a[k]!.start = 0 := by omega
  have hend : a[k]!.end = 3 := by
    have := (ensures_5 k hk).1
    rw [hk0] at this; rw [← this]; decide +kernel
  have hk00 : k = 0 := by
    by_contra hne
    have h1 := ensures_2 (k - 1) (by omega)
    rw [show k - 1 + 1 = k by omega, hk0] at h1
    have h2 := (ensures_1 (k - 1) (by omega)).1
    omega
  subst hk00
  have hsz : a.size = 1 := by
    by_contra hne
    have h1 := ensures_2 0 (by omega)
    have h2 := ensures_1 1 (by omega)
    simp only [Nat.zero_add] at h1
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h2
    omega
  rw [ite_eq_left hsz, hend]

set_option maxHeartbeats 4000000 in
prove_correct spotStringOnSecondLine by
  velvet_vcgen [spotStringOnSecondLine] with (expose_names)
  have h0 : ¬¬∃ k < a.size, a[k]!.start ≤ 1 ∧ 1 < a[k]!.end := by
    intro hu
    have := ensures_4 1 (by decide) hu
    revert this; decide +kernel
  obtain ⟨k, hk, hs, he⟩ := Classical.not_not.mp h0
  have hk1 : a[k]!.start = 1 := by
    by_contra hne
    have hz : a[k]!.start = 0 := by omega
    have := (ensures_5 k hk).1
    rw [hz] at this
    have hend : (Pure.spanRule { toList := ["\n", "\"", "a", "\""] } 0).end = 0 := by decide +kernel
    omega
  have hk0 : k = 0 := by
    by_contra hne
    have h1 := ensures_2 (k - 1) (by omega)
    rw [show k - 1 + 1 = k by omega, hk1] at h1
    have h2 := (ensures_1 (k - 1) (by omega)).1
    have h5 := (ensures_5 (k - 1) (by omega)).1
    have hz : a[k - 1]!.start = 0 := by omega
    rw [hz] at h5
    have hend : (Pure.spanRule { toList := ["\n", "\"", "a", "\""] } 0).end = 0 := by decide +kernel
    omega
  subst hk0
  have hend : a[0]!.end = 4 := by
    have := (ensures_5 0 hk).1
    rw [hk1] at this; rw [← this]; decide +kernel
  have hsz : a.size = 1 := by
    by_contra hne
    have h1 := ensures_2 0 (by omega)
    have h2 := ensures_1 1 (by omega)
    simp only [Nat.zero_add] at h1
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h2
    omega
  have hline := ensures_6 0 hk
  rw [hk1] at hline
  rw [ite_eq_left hsz, hline]; decide +kernel

prove_correct spotClosingBracket by
  velvet_vcgen [spotClosingBracket] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotUnclosedBracket by
  velvet_vcgen [spotUnclosedBracket] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotThirdLine by
  velvet_vcgen [spotThirdLine] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotWordBefore by
  velvet_vcgen [spotWordBefore] with (expose_names; try finish)
  · decide
  · obtain ⟨s, hs, ha, hw, hb⟩ := ensures_1
    subst ha
    have h4 : s = 4 := by
      by_contra hne
      by_cases hlt : s < 4
      · have := hw 3 (by omega) (by omega); revert this; decide +kernel
      · rcases hb with h0 | hb
        · omega
        · obtain rfl | rfl | rfl : s = 5 ∨ s = 6 ∨ s = 7 := by omega
          all_goals (revert hb; decide +kernel)
    subst h4; decide +kernel

prove_correct spotWordWithDigit by
  velvet_vcgen [spotWordWithDigit] with (expose_names; try finish)
  · decide
  · obtain ⟨s, hs, ha, hw, hb⟩ := ensures_1
    subst ha
    have h4 : s = 4 := by
      by_contra hne
      by_cases hlt : s < 4
      · have := hw 3 (by omega) (by omega); revert this; decide +kernel
      · rcases hb with h0 | hb
        · omega
        · obtain rfl | rfl : s = 5 ∨ s = 6 := by omega
          all_goals (revert hb; decide +kernel)
    subst h4; decide +kernel

prove_correct spotVerusOpen by
  velvet_vcgen [spotVerusOpen] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotVerusOpenAcrossSpaces by
  velvet_vcgen [spotVerusOpenAcrossSpaces] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotVerusInsideWord by
  velvet_vcgen [spotVerusInsideWord] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotAttributeOpen by
  velvet_vcgen [spotAttributeOpen] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

set_option maxHeartbeats 4000000 in
prove_correct spotOuterBlockOnly by
  velvet_vcgen [spotOuterBlockOnly] with (expose_names)
  have hopens : ∀ n < "verus!{ verus!{} }".length, 0 < Pure.verusOpenRule "verus!{ verus!{} }" n →
      Pure.verusOpenRule "verus!{ verus!{} }" n = 6 ∨ Pure.verusOpenRule "verus!{ verus!{} }" n = 14 := by
    decide +kernel
  have hstart : ∀ k < a.size, a[k]!.start = 6 ∨ a[k]!.start = 14 := by
    intro k hk
    obtain ⟨⟨n, hn, h1, h2⟩, _⟩ := ensures_1 k hk
    rw [← h2]; exact hopens n hn h1
  have hpos : 0 < a.size := by
    obtain ⟨k, hk, _⟩ := ensures_4 0 (by decide) (by decide +kernel)
    omega
  by_contra hne
  have h01 := ensures_2 0 (by omega)
  simp only [Nat.zero_add] at h01
  have h0 := hstart 0 (by omega)
  have h1 := hstart 1 (by omega)
  have hs0 : a[0]!.start = 6 := by omega
  have hs1 : a[1]!.start = 14 := by omega
  have he0 : a[0]!.end = 18 := by
    rw [(ensures_1 0 (by omega)).2, hs0]; decide +kernel
  exact ensures_3 1 0 (by omega) (by omega) ⟨by omega, by omega⟩

set_option maxHeartbeats 4000000 in
prove_correct spotTwoAttributes by
  velvet_vcgen [spotTwoAttributes] with (expose_names)
  have hopens : ∀ n < "#[a] #![b]".length, 0 < Pure.attributeOpenRule "#[a] #![b]" n → n = 0 ∨ n = 5 := by
    decide +kernel
  have hstart : ∀ k < a.size, a[k]!.start = 0 ∨ a[k]!.start = 5 := by
    intro k hk
    obtain ⟨h1, h2, h3, _⟩ := ensures_1 k hk
    exact hopens _ h1 (by rw [← h2]; exact h3)
  obtain ⟨k0, hk0, hs0⟩ := ensures_3 0 (by decide) (by decide +kernel)
  obtain ⟨k5, hk5, hs5⟩ := ensures_3 5 (by decide) (by decide +kernel)
  have hne : k0 ≠ k5 := by rintro rfl; omega
  by_contra hsz
  have hge : 3 ≤ a.size := by omega
  have h01 := ensures_2 0 (by omega)
  have h12 := ensures_2 1 (by omega)
  simp only [Nat.zero_add] at h01
  simp only [Nat.reduceAdd] at h12
  have := hstart 0 (by omega)
  have := hstart 1 (by omega)
  have := hstart 2 (by omega)
  omega

set_option maxHeartbeats 4000000 in
prove_correct spotOuterBlockRange by
  velvet_vcgen [spotOuterBlockRange] with (expose_names)
  have hopens : ∀ n < "verus!{ verus!{} }".length, 0 < Pure.verusOpenRule "verus!{ verus!{} }" n →
      Pure.verusOpenRule "verus!{ verus!{} }" n = 6 ∨ Pure.verusOpenRule "verus!{ verus!{} }" n = 14 := by
    decide +kernel
  have hstart : ∀ k < a.size, a[k]!.start = 6 ∨ a[k]!.start = 14 := by
    intro k hk
    obtain ⟨⟨n, hn, h1, h2⟩, _⟩ := ensures_1 k hk
    rw [← h2]; exact hopens n hn h1
  obtain ⟨k6, hk6, hc6⟩ := ensures_4 0 (by decide) (by decide +kernel)
  have hv0 : Pure.verusOpenRule "verus!{ verus!{} }" 0 = 6 := by decide +kernel
  rw [hv0] at hc6
  have hsz : a.size = 1 := by
    by_contra hne
    have h01 := ensures_2 0 (by omega)
    simp only [Nat.zero_add] at h01
    have h0 := hstart 0 (by omega)
    have h1 := hstart 1 (by omega)
    have hs0 : a[0]!.start = 6 := by omega
    have hs1 : a[1]!.start = 14 := by omega
    have he0 : a[0]!.end = 18 := by
      rw [(ensures_1 0 (by omega)).2, hs0]; decide +kernel
    exact ensures_3 1 0 (by omega) (by omega) ⟨by omega, by omega⟩
  have hk0 : k6 = 0 := by omega
  subst hk0
  have hs0 : a[0]!.start = 6 := by have := hstart 0 (by omega); omega
  have he0 : a[0]!.end = 18 := by rw [(ensures_1 0 (by omega)).2, hs0]; decide +kernel
  rw [ite_eq_left hsz, hs0, he0]

set_option maxHeartbeats 4000000 in
prove_correct spotAttributeRanges by
  velvet_vcgen [spotAttributeRanges] with (expose_names)
  have hopens : ∀ n < "#[a] #![b]".length, 0 < Pure.attributeOpenRule "#[a] #![b]" n → n = 0 ∨ n = 5 := by
    decide +kernel
  have hstart : ∀ k < a.size, a[k]!.start = 0 ∨ a[k]!.start = 5 := by
    intro k hk
    obtain ⟨h1, h2, h3, _⟩ := ensures_1 k hk
    exact hopens _ h1 (by rw [← h2]; exact h3)
  obtain ⟨k0, hk0, hs0⟩ := ensures_3 0 (by decide) (by decide +kernel)
  obtain ⟨k5, hk5, hs5⟩ := ensures_3 5 (by decide) (by decide +kernel)
  have hsz : a.size = 2 := by
    have hne : k0 ≠ k5 := by rintro rfl; omega
    by_contra hsz
    have hge : 3 ≤ a.size := by omega
    have h01 := ensures_2 0 (by omega)
    have h12 := ensures_2 1 (by omega)
    simp only [Nat.zero_add] at h01
    simp only [Nat.reduceAdd] at h12
    have := hstart 0 (by omega)
    have := hstart 1 (by omega)
    have := hstart 2 (by omega)
    omega
  have h01 := ensures_2 0 (by omega)
  simp only [Nat.zero_add] at h01
  have hst0 : a[0]!.start = 0 := by have := hstart 0 (by omega); have := hstart 1 (by omega); omega
  have hst1 : a[1]!.start = 5 := by have := hstart 0 (by omega); have := hstart 1 (by omega); omega
  obtain ⟨_, ho0, _, he0⟩ := ensures_1 0 (by omega)
  obtain ⟨_, ho1, _, he1⟩ := ensures_1 1 (by omega)
  rw [hst0] at ho0; rw [hst1] at ho1
  have ho0' : a[0]!.open = 1 := by rw [ho0]; decide +kernel
  have ho1' : a[1]!.open = 7 := by rw [ho1]; decide +kernel
  rw [ho0'] at he0; rw [ho1'] at he1
  have he0' : a[0]!.end = 4 := by rw [he0]; decide +kernel
  have he1' : a[1]!.end = 10 := by rw [he1]; decide +kernel
  rw [ite_eq_left hsz, hst0, ho0', he0', hst1, ho1', he1']

prove_correct spotAsciiWordChars by
  velvet_vcgen [spotAsciiWordChars] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotHexDigits by
  velvet_vcgen [spotHexDigits] with (expose_names; try finish)
  all_goals decide +kernel

prove_correct spotEscapedLineBreaks by
  velvet_vcgen [spotEscapedLineBreaks] with (expose_names; try finish)
  all_goals decide +kernel
