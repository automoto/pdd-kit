import «trust-mask-rules.def»
import «trust-mask-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct isHexDigit by
  velvet_vcgen [isHexDigit] with (expose_names; try finish [Pure.isHexDigit])

prove_correct isOctalDigit by
  velvet_vcgen [isOctalDigit] with (expose_names; try finish [Pure.isOctalDigit])

prove_correct digitsRule by
  velvet_vcgen [digitsRule] with (expose_names; try finish)

prove_correct findRule by
  velvet_vcgen [findRule] with (expose_names; try finish)

prove_correct isLineBreak by
  velvet_vcgen [isLineBreak] with (expose_names; try finish)

prove_correct lineEndRule by
  velvet_vcgen [lineEndRule] with (expose_names; try finish)

prove_correct directiveEndRule by
  velvet_vcgen [directiveEndRule] with (expose_names; try finish)

prove_correct quoteRunRule by
  velvet_vcgen [quoteRunRule] with (expose_names; try finish)

prove_correct quotesFromRule by
  velvet_vcgen [quotesFromRule] with (expose_names; try finish)

prove_correct verbatimEndRule by
  velvet_vcgen [verbatimEndRule] with (expose_names; try finish)

prove_correct closeQuoteRule by
  velvet_vcgen [closeQuoteRule] with (expose_names; try finish)

prove_correct newlinesBefore by
  velvet_vcgen [newlinesBefore] with (expose_names; try finish)

prove_correct charLiteralRule by
  velvet_vcgen [charLiteralRule] with (expose_names; try finish)
  exact TrustMaskRules.charLiteral_bounds text «at»

prove_correct opensVerbatim by
  velvet_vcgen [opensVerbatim] with (expose_names; try finish [Pure.opensVerbatim])

prove_correct tokenKindRule by
  velvet_vcgen [tokenKindRule] with (expose_names; try finish)

prove_correct spanRule by
  velvet_vcgen [spanRule] with (expose_names; try finish)

prove_correct lineCommentsRule by
  velvet_vcgen [lineCommentsRule] with (expose_names; try finish)

prove_correct uncommentedRule by
  velvet_vcgen [uncommentedRule] with (expose_names; try finish)

prove_correct findFrom by
  velvet_vcgen [findFrom] with (expose_names; try finish)
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  case ensures_1 =>
    split
    · rename_i hf
      obtain ⟨h1, h2⟩ := invariant_2 hf
      rw [← invariant_3, TrustMaskRules.find_here text needle k h1 h2]
    · rename_i hf
      simp only [hf, Bool.not_false, Bool.true_and, decide_eq_true_eq, not_le] at h_done_with
      rw [← invariant_3, TrustMaskRules.find_none text needle k h_done_with]
  case invariant_3 =>
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_3, TrustMaskRules.find_step text needle k h_loop.2 if_cond]


prove_correct lineEnd by
  velvet_vcgen [lineEnd] with (expose_names; try finish)
  all_goals (try subst_vars)
  all_goals (try simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq, not_and, Bool.not_eq_false] at *)
  all_goals first
    -- the end: where the scan stopped is where the rule says the line ends
    | (have hend : Pure.lineEndRule text cLike «from» = (if found = true then (k : Int) else text.length) := by
         split
         · rename_i hf
           obtain ⟨h1, h2⟩ := invariant_4 hf
           rw [← invariant_3, TrustMaskRules.line_end_here text cLike k h1 h2]
         · rename_i hf
           have : text.length ≤ k := by
             by_contra hc
             exact h_done_with (by simpa using hf) (by omega)
           rw [← invariant_3, TrustMaskRules.line_end_none text cLike k this]
       first
         | (simp only [hend]; done)
         | (rw [hend]; split <;> simp_all)
         | (obtain ⟨h1, h2, h3, h4⟩ := TrustMaskRules.line_end_facts text cLike «from» (by omega)
            rw [hend] at h1 h2 h3 h4
            first
              | (split <;> simp_all <;> omega)
              | (intro i hi1 hi2; exact h4 i hi1 (by simpa using hi2))))
    -- one character on: a character that ends no line
    | (have hk : k < text.length := by simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop; exact h_loop.2
       rw [← invariant_3, TrustMaskRules.line_end_step text cLike k hk (by simpa using if_cond)])
    | (intro i hi1 hi2
       rcases Nat.lt_or_ge i k with hlt | hge
       · exact invariant_5 i hi1 hlt
       · have : i = k := by omega
         subst this; simpa using if_cond)

prove_correct directiveEnd by
  velvet_vcgen [directiveEnd] with (expose_names; try finish)
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  case ensures_1 =>
    split
    · rename_i ho
      simp only [ho, Bool.true_and, decide_eq_true_eq, not_lt] at h_done_with
      rw [← invariant_2 ho, TrustMaskRules.directiveEnd_ge text «end» h_done_with]
    · rename_i ho
      exact invariant_3 ho
  case invariant_3 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff, decide_eq_false_iff_not] at if_cond
    rw [← invariant_2 h_loop.1, TrustMaskRules.directiveEnd_stop text «end» h_loop.2]
    refine ⟨if_cond.1.1, if_cond.1.2, ?_⟩
    rintro ⟨h1, h2⟩
    rcases if_cond.2 with h | h
    · exact h h1
    · exact h h2
  case invariant_2 =>
    intro ho
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2 ho, TrustMaskRules.directiveEnd_step text «end» h_loop.2]
    intro ⟨h1, h2, h3⟩
    apply if_cond
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff, decide_eq_false_iff_not]
    refine ⟨⟨h1, h2⟩, ?_⟩
    by_cases hr : JSString.slice text (↑«end» - 1) ↑«end» = "\r"
    · right; intro h; exact h3 ⟨hr, h⟩
    · left; exact hr

prove_correct quoteRun by
  velvet_vcgen [quoteRun] with (expose_names; try finish)
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  case ensures_1 =>
    by_cases hg : going = true
    · simp only [hg, Bool.true_and, decide_eq_true_eq, not_lt] at h_done_with
      rw [← invariant_1 hg, TrustMaskRules.quoteRun_stop text («at» + n) (Or.inl h_done_with)]
      simp
    · exact invariant_2 hg
  case invariant_1 =>
    intro hg
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 hg, TrustMaskRules.quoteRun_step text («at» + n) h_loop.2 (by simpa using if_cond)]
    simp only [Nat.add_assoc]
    try omega
  case invariant_2 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 h_loop.1, TrustMaskRules.quoteRun_stop text («at» + n) (Or.inr (by simpa using if_cond))]
    simp

prove_correct findQuotes by
  velvet_vcgen [findQuotes] with (expose_names; try finish)
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  case ensures_1 =>
    split
    · rename_i hf
      exact invariant_3 hf
    · rename_i hf
      simp only [hf, Bool.not_false, Bool.true_and, decide_eq_true_eq, not_le] at h_done_with
      rw [← invariant_2 hf, TrustMaskRules.quotesFrom_none text n k (by omega)]
  case invariant_3 =>
    intro _
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_2 (by simp [h_loop.1]), TrustMaskRules.quotesFrom_here text n k (by omega) (by rw [← ensures_1]; exact_mod_cast if_cond)]
  case invariant_2 =>
    intro hf
    simp only [Bool.and_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h_loop
    rw [← invariant_2 hf, TrustMaskRules.quotesFrom_step text n k (by omega) (by rw [← ensures_1]; exact_mod_cast if_cond)]

prove_correct verbatimEnd by
  velvet_vcgen [verbatimEnd] with (expose_names; try finish)
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  case ensures_1 =>
    split
    · rename_i hg
      simp only [hg, Bool.true_and, decide_eq_true_eq, not_lt] at h_done_with
      rw [← invariant_1 hg, TrustMaskRules.verbatim_ge text j h_done_with]
    · rename_i hg
      exact (invariant_2 hg).2
  case invariant_2 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond
    refine ⟨h_loop.2, ?_⟩
    rw [← invariant_1 h_loop.1, TrustMaskRules.verbatim_stop text j h_loop.2 if_cond]
  case invariant_1 =>
    intro hg
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1 hg]
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_not] at if_cond
    by_cases hq : JSString.slice text (↑j) (↑j + 1) = "\""
    · rw [ite_eq_left hq, TrustMaskRules.verbatim_double text j h_loop.2 hq (if_cond hq)]
    · rw [ite_eq_right hq, TrustMaskRules.verbatim_other text j h_loop.2 hq]

prove_correct quoteEnd by
  velvet_vcgen [quoteEnd] with (expose_names; try finish)
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  case ensures_1 =>
    split
    · rename_i ho
      simp only [ho, Bool.true_and, decide_eq_true_eq, not_lt] at h_done_with
      rw [← invariant_1 ho, TrustMaskRules.close_ge text quote «end» h_done_with]
    · rename_i ho
      exact (invariant_2 ho).2
  case invariant_2 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    simp only [Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq] at if_cond
    refine ⟨h_loop.2, ?_⟩
    rw [← invariant_1 h_loop.1, TrustMaskRules.close_stop text quote «end» h_loop.2 if_cond]
  case invariant_1 =>
    intro ho
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    simp only [Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq] at if_cond
    rw [← invariant_1 ho]
    by_cases he : JSString.slice text (↑«end») (↑«end» + 1) = "\\"
    · rw [ite_eq_left he, TrustMaskRules.close_escape text quote «end» h_loop.2 if_cond he]
    · rw [ite_eq_right he, TrustMaskRules.close_other text quote «end» h_loop.2 if_cond he]

prove_correct token by
  velvet_vcgen [token] with (expose_names; skip)
  all_goals try omega
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  all_goals try (simp; done)
  all_goals first
    | rw [TrustMaskRules.span_kind01 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind2 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind3 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind4 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind5 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind6 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind7 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind8 text k cLike csharp lineStart (by omega)]
    | rw [TrustMaskRules.span_kind9 text k cLike csharp lineStart (by omega) (by omega) (by omega) (by omega) (by omega)
        (by omega) (by omega) (by omega)]
    | skip
  all_goals try dsimp only
  all_goals try (simp_all; done)
  all_goals try simp only [show ("\n" : String).length = 1 by decide, show ("*/" : String).length = 2 by decide,
    Nat.cast_one, Nat.cast_ofNat] at *
  all_goals first
    -- a line comment ends where its line does, past its two slashes, at a line break or the text's end
    | (rw [ensures_1_1]; done)
    | (exact ensures_1_1.symm)
    | (have hs := TrustMaskRules.kind2_slashes text k cLike csharp lineStart (by omega)
       have hnb : ¬ Pure.isLineBreak (JSString.slice text k (k + 1)) cLike = true := by
         rw [hs.1]; simp [Pure.isLineBreak]
       rcases ensures_4 with h | h
       · omega
       · by_contra hlt
         have hk : a_1 = k := by omega
         rw [hk] at h; exact hnb (by simpa using h))
    | (intro _
       obtain ⟨hs1, hs2⟩ := TrustMaskRules.kind2_slashes text k cLike csharp lineStart (by omega)
       refine ⟨trivial, trivial, trivial, ?_, ?_, ?_, ?_⟩
       · omega
       · rw [TrustMaskRules.slice_two text k "/" "/" hs1 hs2 (by decide) (by decide)]; rfl
       · exact ensures_4
       · intro i hi1 hi2
         exact ensures_5 i hi1 hi2)
    | (have hnl : ¬ JSString.slice text k (k + 1) = "\n" := fun h => by
         have := TrustMaskRules.kind_newline text k cLike csharp lineStart h; omega
       rw [ensures_1_1, TrustMaskRules.directiveEnd_step text k require_1 (fun hc => hnl hc.1)]
       have := TrustMaskRules.directiveEnd_min text _ (k + 1) rfl
       omega)
    | (have hq := TrustMaskRules.kind5_quote text k cLike csharp lineStart (by omega)
       have hr : 1 ≤ a_1 := by rw [ensures_1_1, TrustMaskRules.quoteRun_step text k require_1 hq]; omega
       have := TrustMaskRules.quotesFrom_ge text (↑a_1) _ (k + a_1) rfl
       rw [← ensures_1_2] at this
       split <;> omega)
    | (rw [ensures_1_1]
       split
       · have := TrustMaskRules.verbatim_min text _ (k + 1 + 1) rfl; omega
       · have := TrustMaskRules.verbatim_min text _ (k + 2 + 1) rfl; omega)
    | (rw [ensures_1_1]
       have := TrustMaskRules.close_min text (JSString.slice text k (k + 1)) _ (k + 1) rfl
       omega)
    | (have h8 : 0 < (Pure.charLiteralRule text k : Nat) := TrustMaskRules.kind8_literal text k cLike csharp lineStart (by omega)
       subst ensures_1_1
       have h1 : (1 : Int) ≤ ((Pure.charLiteralRule text k : Nat) : Int) := by exact_mod_cast h8
       omega)

prove_correct whiteChars by
  velvet_vcgen [whiteChars] with (expose_names; try finish)

prove_correct isWhite by
  velvet_vcgen [isWhite] with (expose_names; try finish [Pure.isWhite])

prove_correct attributeLinesRule by
  velvet_vcgen [attributeLinesRule] with (expose_names; try finish)

prove_correct attributeLineFlags by
  velvet_vcgen [attributeLineFlags] with (expose_names; try finish)
  all_goals first
    | exact invariant_3
    | (rw [TrustMaskRules.attr_past code k _ _ _ _ (by omega)] at invariant_2
       simp only [List.size_toArray, List.length_nil] at invariant_2
       omega)
    | refine (TrustMaskRules.flags_push _ _ _ _ _ ?_ invariant_2 invariant_3 invariant_4).1
    | refine (TrustMaskRules.flags_push _ _ _ _ _ ?_ invariant_2 invariant_3 invariant_4).2.2
    | refine TrustMaskRules.flags_push_prefix _ _ _ _ ?_ ?_ invariant_3 invariant_4
    | refine (TrustMaskRules.flags_skip _ _ _ _ ?_ invariant_2 invariant_4).1
    | refine (TrustMaskRules.flags_skip _ _ _ _ ?_ invariant_2 invariant_4).2
  all_goals
    clear invariant_2 invariant_3 invariant_4
    try clear ensures_2
    rw [Pure.attributeLinesRule]
    simp only [show ¬ k > code.length by omega, ↓reduceIte]
    split_ifs <;> simp_all
  all_goals exact TrustMaskRules.attr_past _ _ _ _ _ _ (by omega)

set_option maxHeartbeats 1000000 in
prove_correct maskText by
  velvet_vcgen [maskText] with (expose_names; skip)
  -- The masked texts are what came before and their parts, joined: one more part is one more character on the joined
  -- text, whether the parts are then joined onto what came before or not.
  all_goals try simp only [TrustMaskRules.flush_push] at *
  all_goals try simp only [TrustMaskRules.join_empty, String.append_empty] at *
  all_goals try generalize codeDone ++ String.intercalate "" codeParts.toList = code at *
  all_goals try generalize plainDone ++ String.intercalate "" plainParts.toList = plain at *
  -- whether the character read ends a line
  all_goals try subst ensures_1_1
  all_goals try (subst ensures_1)
  all_goals try omega
  all_goals try dsimp only at *
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  -- the start: nothing masked and no comment recorded yet
  case invariant_2 => rfl
  case invariant_3 => rfl
  case invariant_8 => intro c hc; simp at hc
  case invariant_9 => intro c hc; simp at hc
  case invariant_10 => intro c hc; simp at hc
  case invariant_11 => rw [TrustMaskRules.newlines_zero]
  case invariant_12 => intro h; simp at h
  case invariant_13 => simp
  case invariant_14 => simp
  case invariant_15 => intro c hc; simp at hc
  case invariant_16 => intro c hc; simp
  case invariant_17 => intro c hc; simp at hc
  -- the end: every character read
  case ensures_3 =>
    have hk : k = text.length := by omega
    subst hk
    exact invariant_4
  case ensures_4 =>
    have hk : k = text.length := by omega
    subst hk
    exact invariant_5
  case ensures_5 =>
    rw [TrustMaskRules.uncommented_end text cLike csharp k tokenEnd lineStart comment (by omega), String.append_empty] at invariant_13
    exact invariant_13
  case ensures_6 =>
    rw [TrustMaskRules.comments_end text cLike csharp k tokenEnd lineStart (by omega)] at invariant_14
    simpa using invariant_14
  case ensures_9 =>
    intro c hc
    exact ⟨invariant_15 c hc, (invariant_17 c hc).1, (invariant_17 c hc).2⟩
  case ensures_10 =>
    intro c hc
    obtain ⟨h0, _, h2, h3, h4, h5, h6⟩ := invariant_8 c hc
    exact ⟨h0, h2, h3, h4, h5, fun i hi1 hi2 => ⟨(h6 i hi1 hi2).1, (h6 i hi1 hi2).2 (by omega)⟩⟩
  -- a token starts here and is a line comment: it is recorded
  case invariant_2 =>
    rw [String.length_append, invariant_2, TrustMaskRules.ite_char_length text k h_loop]
  case invariant_3 =>
    rw [String.length_append, invariant_3, TrustMaskRules.ite_char_length text k h_loop]
  case invariant_4 =>
    exact TrustMaskRules.step_code text code cLike k h_loop invariant_2 _
      (fun hb => by simp only [Bool.and_eq_true, decide_eq_true_eq] at hb; simpa using hb.2) invariant_4
  case invariant_5 =>
    exact TrustMaskRules.step_plain text code plain k h_loop invariant_2 invariant_3 _ _ invariant_5
  case invariant_6 => simp [invariant_6]
  case invariant_7 => simp [invariant_7]
  case invariant_8 =>
    obtain ⟨hf, ht, hcm, he, hs, hend, hnl⟩ := ensures_9 if_cond_1
    intro c hc
    simp only [Array.size_push] at hc
    rcases Nat.lt_or_ge c starts.size with hlt | hge
    · rw [TrustMaskRules.push_get_lt _ _ _ hlt, TrustMaskRules.push_get_lt _ _ _ (by omega)]
      exact TrustMaskRules.comment_step text code plain cLike k h_loop invariant_2 invariant_3 _ _ _ _ (invariant_8 c hlt)
        (fun _ h2 => absurd (invariant_10 c hlt) (by omega))
    · have hc' : c = starts.size := by omega
      subst hc'
      rw [TrustMaskRules.push_get_last, ← invariant_6, TrustMaskRules.push_get_last]
      exact TrustMaskRules.comment_new text code plain cLike k h_loop invariant_2 invariant_3 _ _ _ (by omega) he hs hend hnl
        (by simp only [Bool.and_eq_true, decide_eq_true_eq]; exact ⟨⟨⟨by omega, by omega⟩, by simpa using hnl k (le_refl _) (by omega)⟩, hcm⟩)
  case invariant_9 =>
    obtain ⟨hf, ht, hcm, he, hs, hend, hnl⟩ := ensures_9 if_cond_1
    intro c hc
    simp only [Array.size_push] at hc
    rcases Nat.lt_or_ge c starts.size with hlt | hge
    · left
      rw [TrustMaskRules.push_get_lt _ _ _ (by omega)]
      have := invariant_10 c hlt
      omega
    · have hc' : c = starts.size := by omega
      subst hc'
      right
      rw [TrustMaskRules.push_get_last, ← invariant_6, TrustMaskRules.push_get_last]
      exact ⟨hf, ht, hcm, rfl⟩
  case invariant_10 =>
    intro c hc
    simp only [Array.size_push] at hc
    rcases Nat.lt_or_ge c starts.size with hlt | hge
    · rw [TrustMaskRules.push_get_lt _ _ _ (by omega)]
      have := invariant_10 c hlt
      omega
    · have hc' : c = starts.size := by omega
      subst hc'
      rw [← invariant_6, TrustMaskRules.push_get_last]
  case invariant_11 =>
    rw [TrustMaskRules.newlines_step, invariant_11]
    split <;> omega
  case invariant_12 =>
    intro hc _
    obtain ⟨h1, h2⟩ := ensures_8 hc
    exact ⟨by omega, h2⟩
  case invariant_13 =>
    exact TrustMaskRules.plain_token text plain _ cLike csharp k tokenEnd _ _ _ lineStart comment _ _ h_loop if_cond invariant_13
      ensures_1 ensures_4 ensures_6 ensures_8 ensures_7
  case invariant_14 =>
    have hlc : (Pure.spanRule text k cLike csharp lineStart).lineComment = true := by rw [← ensures_5]; exact if_cond_1
    rw [TrustMaskRules.comments_token text cLike csharp k tokenEnd lineStart h_loop if_cond] at invariant_14
    simp only [hlc, ↓reduceIte, ← ensures_1, ← ensures_6, TrustMaskRules.cons_size] at invariant_14
    simp only [Array.size_push]
    omega
  case invariant_15 =>
    have hlc : (Pure.spanRule text k cLike csharp lineStart).lineComment = true := by rw [← ensures_5]; exact if_cond_1
    have hrule : Pure.lineCommentsRule text cLike csharp k tokenEnd lineStart =
        #[k] ++ Pure.lineCommentsRule text cLike csharp (k + 1) a.end a.lineStart := by
      rw [TrustMaskRules.comments_token text cLike csharp k tokenEnd lineStart h_loop if_cond]
      simp only [hlc, ↓reduceIte, ← ensures_1, ← ensures_6]
    intro c hc
    simp only [Array.size_push] at hc
    rcases Nat.lt_or_ge c starts.size with hlt | hge
    · rw [TrustMaskRules.push_get_lt _ _ _ hlt]; exact invariant_15 c hlt
    · have hc' : c = starts.size := by omega
      subst hc'
      rw [TrustMaskRules.push_get_last]
      have h16 := invariant_16 0 (by rw [hrule, TrustMaskRules.cons_size]; omega)
      rw [hrule, TrustMaskRules.cons_get_zero] at h16
      simp only [Nat.add_zero] at h16
      rw [← h16]
  case invariant_16 =>
    have hlc : (Pure.spanRule text k cLike csharp lineStart).lineComment = true := by rw [← ensures_5]; exact if_cond_1
    have hrule : Pure.lineCommentsRule text cLike csharp k tokenEnd lineStart =
        #[k] ++ Pure.lineCommentsRule text cLike csharp (k + 1) a.end a.lineStart := by
      rw [TrustMaskRules.comments_token text cLike csharp k tokenEnd lineStart h_loop if_cond]
      simp only [hlc, ↓reduceIte, ← ensures_1, ← ensures_6]
    intro c hc
    have h16 := invariant_16 (c + 1) (by rw [hrule, TrustMaskRules.cons_size]; omega)
    rw [hrule, TrustMaskRules.cons_get_succ _ _ _ hc] at h16
    rw [h16, Array.size_push, show starts.size + 1 + c = starts.size + (c + 1) by omega]
  case invariant_17 =>
    have hlc : (Pure.spanRule text k cLike csharp lineStart).lineComment = true := by rw [← ensures_5]; exact if_cond_1
    have hrule : Pure.lineCommentsRule text cLike csharp k tokenEnd lineStart =
        #[k] ++ Pure.lineCommentsRule text cLike csharp (k + 1) a.end a.lineStart := by
      rw [TrustMaskRules.comments_token text cLike csharp k tokenEnd lineStart h_loop if_cond]
      simp only [hlc, ↓reduceIte, ← ensures_1, ← ensures_6]
    intro c hc
    simp only [Array.size_push] at hc
    rcases Nat.lt_or_ge c starts.size with hlt | hge
    · rw [TrustMaskRules.push_get_lt _ _ _ (by omega), TrustMaskRules.push_get_lt _ _ _ (by omega)]
      exact invariant_17 c hlt
    · have hc' : c = starts.size := by omega
      subst hc'
      have h16 := invariant_16 0 (by rw [hrule, TrustMaskRules.cons_size]; omega)
      rw [hrule, TrustMaskRules.cons_get_zero] at h16
      simp only [Nat.add_zero] at h16
      have he : (ends.push a.end)[starts.size]! = a.end := by rw [← invariant_6, TrustMaskRules.push_get_last]
      have hl : (lines.push (line : Int))[starts.size]! = line := by rw [← invariant_7, TrustMaskRules.push_get_last]
      rw [← h16, he, hl, ensures_1, TrustMaskRules.span_lineComment_end text k cLike csharp lineStart hlc, invariant_11]
      simp
  -- a token starts here and is no line comment
  case invariant_2 =>
    rw [String.length_append, invariant_2, TrustMaskRules.ite_char_length text k h_loop]
  case invariant_3 =>
    rw [String.length_append, invariant_3, TrustMaskRules.ite_char_length text k h_loop]
  case invariant_4 =>
    exact TrustMaskRules.step_code text code cLike k h_loop invariant_2 _
      (fun hb => by simp only [Bool.and_eq_true, decide_eq_true_eq] at hb; simpa using hb.2) invariant_4
  case invariant_5 =>
    exact TrustMaskRules.step_plain text code plain k h_loop invariant_2 invariant_3 _ _ invariant_5
  case invariant_8 =>
    intro c hc
    exact TrustMaskRules.comment_step text code plain cLike k h_loop invariant_2 invariant_3 _ _ _ _ (invariant_8 c hc)
      (fun _ h2 => absurd (invariant_10 c hc) (by omega))
  case invariant_9 =>
    intro c hc
    left
    have := invariant_10 c hc
    omega
  case invariant_10 =>
    intro c hc
    have := invariant_10 c hc
    omega
  case invariant_11 =>
    rw [TrustMaskRules.newlines_step, invariant_11]
    split <;> omega
  case invariant_12 =>
    intro hc _
    obtain ⟨h1, h2⟩ := ensures_8 hc
    exact ⟨by omega, h2⟩
  case invariant_13 =>
    exact TrustMaskRules.plain_token text plain _ cLike csharp k tokenEnd _ _ _ lineStart comment _ _ h_loop if_cond invariant_13
      ensures_1 ensures_4 ensures_6 ensures_8 ensures_7
  case invariant_14 =>
    have hlc : ¬(Pure.spanRule text k cLike csharp lineStart).lineComment = true := by rw [← ensures_5]; exact if_cond_1
    rw [TrustMaskRules.comments_token text cLike csharp k tokenEnd lineStart h_loop if_cond] at invariant_14
    simp only [hlc, Bool.false_eq_true, ↓reduceIte, ← ensures_1, ← ensures_6] at invariant_14
    exact invariant_14
  case invariant_16 =>
    have hlc : ¬(Pure.spanRule text k cLike csharp lineStart).lineComment = true := by rw [← ensures_5]; exact if_cond_1
    rw [TrustMaskRules.comments_token text cLike csharp k tokenEnd lineStart h_loop if_cond] at invariant_16
    simp only [hlc, Bool.false_eq_true, ↓reduceIte, ← ensures_1, ← ensures_6] at invariant_16
    exact invariant_16
  -- inside a token
  case invariant_2 =>
    rw [String.length_append, invariant_2, TrustMaskRules.ite_char_length text k h_loop]
  case invariant_3 =>
    rw [String.length_append, invariant_3, TrustMaskRules.ite_char_length text k h_loop]
  case invariant_4 =>
    exact TrustMaskRules.step_code text code cLike k h_loop invariant_2 _
      (fun hb => by simp only [Bool.and_eq_true, decide_eq_true_eq] at hb; simpa using hb.2) invariant_4
  case invariant_5 =>
    exact TrustMaskRules.step_plain text code plain k h_loop invariant_2 invariant_3 _ _ invariant_5
  case invariant_8 =>
    intro c hc
    have hcom := invariant_8 c hc
    exact TrustMaskRules.comment_step text code plain cLike k h_loop invariant_2 invariant_3 _ _ _ _ hcom
      (fun h1 h2 => by
        rcases invariant_9 c hc with h | ⟨hf, ht, hcm, _⟩
        · omega
        · simp only [Bool.and_eq_true, decide_eq_true_eq]
          exact ⟨⟨⟨by omega, by omega⟩, by simpa using (hcom.2.2.2.2.2.2 k h1 h2).1⟩, hcm⟩)
  case invariant_9 =>
    intro c hc
    rcases invariant_9 c hc with h | h
    · left; omega
    · right; exact h
  case invariant_11 =>
    rw [TrustMaskRules.newlines_step, invariant_11]
    split <;> omega
  case invariant_12 =>
    intro hc hlt
    obtain ⟨h1, h2⟩ := invariant_12 hc (by omega)
    exact ⟨by omega, h2⟩
  case invariant_13 =>
    exact TrustMaskRules.plain_inside text plain _ cLike csharp k tokenEnd «from» «to» lineStart comment h_loop (by omega)
      invariant_12 invariant_13
  case invariant_14 =>
    rw [TrustMaskRules.comments_inside text cLike csharp k tokenEnd lineStart h_loop (by omega)] at invariant_14
    exact invariant_14
  case invariant_16 =>
    rw [TrustMaskRules.comments_inside text cLike csharp k tokenEnd lineStart h_loop (by omega)] at invariant_16
    exact invariant_16

prove_correct spotMaskKeepsLength by
  velvet_vcgen [spotMaskKeepsLength] with (expose_names; skip)
  rw [ensures_1]; rfl

prove_correct spotUncommentedKeepsLength by
  velvet_vcgen [spotUncommentedKeepsLength] with (expose_names; skip)
  rw [ensures_2]; rfl

prove_correct spotNewlineKept by
  velvet_vcgen [spotNewlineKept] with (expose_names; skip)
  have h := ensures_3 4 (by decide)
  have ht : JSString.slice "/* a\nb */" (↑(4 : Nat)) (↑(4 : Nat) + 1) = "\n" := by decide
  rcases h with h | ⟨_, h⟩
  · rw [ht] at h; simpa using h
  · exact absurd (by rw [ht]; decide) h

prove_correct spotNewlineKeptUncommented by
  velvet_vcgen [spotNewlineKeptUncommented] with (expose_names; skip)
  rw [ensures_5]; decide +kernel

prove_correct spotSingleHexEscape by
  velvet_vcgen [spotSingleHexEscape] with (expose_names; skip)
  decide +kernel

prove_correct spotUnicodeEscape by
  velvet_vcgen [spotUnicodeEscape] with (expose_names; skip)
  decide +kernel

prove_correct spotSimpleEscape by
  velvet_vcgen [spotSimpleEscape] with (expose_names; skip)
  decide +kernel

prove_correct spotLineSeparatorEndsComment by
  velvet_vcgen [spotLineSeparatorEndsComment] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, h2, h3⟩ := ensures_9 0 (by omega)
  simp only [hs, h1, h2, h3]
  decide +kernel

prove_correct spotParagraphSeparatorLine by
  velvet_vcgen [spotParagraphSeparatorLine] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, h2, h3⟩ := ensures_9 0 (by omega)
  simp only [hs, h1, h2, h3]
  decide +kernel

prove_correct spotLineSeparatorInString by
  velvet_vcgen [spotLineSeparatorInString] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotLineSeparatorInC by
  velvet_vcgen [spotLineSeparatorInC] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, h2, h3⟩ := ensures_9 0 (by omega)
  simp only [hs, h1, h2, h3]
  decide +kernel

prove_correct spotLineSeparatorKept by
  velvet_vcgen [spotLineSeparatorKept] with (expose_names; skip)
  have h := ensures_3 4 (by decide)
  rw [ensures_5]
  rcases h with h | ⟨_, h⟩
  · have h' : JSString.slice a.code 4 5 = JSString.slice "/* a\u2028b */" 4 5 := h
    rw [h']
    decide +kernel
  · exact absurd (by decide) h

prove_correct spotSlashesInString by
  velvet_vcgen [spotSlashesInString] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotSlashesInTemplate by
  velvet_vcgen [spotSlashesInTemplate] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotSlashesInBlock by
  velvet_vcgen [spotSlashesInBlock] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotSlashesInDirective by
  velvet_vcgen [spotSlashesInDirective] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotEscapedQuoteInC by
  velvet_vcgen [spotEscapedQuoteInC] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotVerbatimDoubledQuote by
  velvet_vcgen [spotVerbatimDoubledQuote] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotSlashesInRawString by
  velvet_vcgen [spotSlashesInRawString] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotCommentEndsAtLine by
  velvet_vcgen [spotCommentEndsAtLine] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, h2, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1, h2]
  decide +kernel

prove_correct spotCommentOnSecondLine by
  velvet_vcgen [spotCommentOnSecondLine] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, h2, h3⟩ := ensures_9 0 (by omega)
  simp only [hs, h1, h2, h3]
  decide +kernel

prove_correct spotQuoteInCharLiteral by
  velvet_vcgen [spotQuoteInCharLiteral] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotCommentAfterBlock by
  velvet_vcgen [spotCommentAfterBlock] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotHashInTypeScript by
  velvet_vcgen [spotHashInTypeScript] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotVerbatimBackslash by
  velvet_vcgen [spotVerbatimBackslash] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotNoRawStringInC by
  velvet_vcgen [spotNoRawStringInC] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotBlockBlankedInBoth by
  velvet_vcgen [spotBlockBlankedInBoth] with (expose_names; skip)
  have hu : a.uncommented = "a         c" := by rw [ensures_5]; decide +kernel
  have hc : JSString.slice a.code (↑(5 : Nat)) (↑(5 : Nat) + 1) = " " := by
    rcases ensures_4 5 (by decide) with h | ⟨_, h⟩
    · rw [hu] at h; exact absurd h (by decide)
    · exact h
  simp only [hu, decide_true, Bool.true_and, decide_eq_true_eq]
  exact hc

prove_correct spotIndentedDirective by
  velvet_vcgen [spotIndentedDirective] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotHashMidLine by
  velvet_vcgen [spotHashMidLine] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotDirectiveEndsAtNewline by
  velvet_vcgen [spotDirectiveEndsAtNewline] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotDirectiveContinued by
  velvet_vcgen [spotDirectiveContinued] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotSingleQuotedString by
  velvet_vcgen [spotSingleQuotedString] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotEscapedCharLiteral by
  velvet_vcgen [spotEscapedCharLiteral] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotLoneQuoteInC by
  velvet_vcgen [spotLoneQuoteInC] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotInterpolatedVerbatim by
  velvet_vcgen [spotInterpolatedVerbatim] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotFourQuoteRaw by
  velvet_vcgen [spotFourQuoteRaw] with (expose_names; skip)
  rw [ensures_6]; decide +kernel

prove_correct spotStringEndsAtNewline by
  velvet_vcgen [spotStringEndsAtNewline] with (expose_names; skip)
  have hs : a.starts.size = 1 := by rw [ensures_6]; decide +kernel
  obtain ⟨h1, -, -⟩ := ensures_9 0 (by omega)
  simp only [hs, h1]
  decide +kernel

prove_correct spotHexEscapeLiteral by
  velvet_vcgen [spotHexEscapeLiteral] with (expose_names; skip)
  decide +kernel

prove_correct spotOctalEscapeLiteral by
  velvet_vcgen [spotOctalEscapeLiteral] with (expose_names; skip)
  decide +kernel

prove_correct spotFourOctalDigits by
  velvet_vcgen [spotFourOctalDigits] with (expose_names; skip)
  decide +kernel

prove_correct spotBracketAfterCode by
  velvet_vcgen [spotBracketAfterCode] with (expose_names; skip)
  have hs : a.size = 1 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), hs]
  decide +kernel

prove_correct spotSecondAttributeList by
  velvet_vcgen [spotSecondAttributeList] with (expose_names; skip)
  have hs : a.size = 1 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), hs]
  decide +kernel

prove_correct spotAttributeLine by
  velvet_vcgen [spotAttributeLine] with (expose_names; skip)
  have hs : a.size = 2 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), ensures_2 1 (by omega), hs]
  decide +kernel

prove_correct spotSpaceBeforeSecondList by
  velvet_vcgen [spotSpaceBeforeSecondList] with (expose_names; skip)
  have hs : a.size = 1 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), hs]
  decide +kernel

prove_correct spotNestedListSpansNewline by
  velvet_vcgen [spotNestedListSpansNewline] with (expose_names; skip)
  have hs : a.size = 2 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), ensures_2 1 (by omega), hs]
  decide +kernel

prove_correct spotMixedLine by
  velvet_vcgen [spotMixedLine] with (expose_names; skip)
  have hs : a.size = 1 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), hs]
  decide +kernel

prove_correct spotListAfterNoBreakSpace by
  velvet_vcgen [spotListAfterNoBreakSpace] with (expose_names; skip)
  have hs : a.size = 1 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), hs]
  decide +kernel

prove_correct spotWhiteAfterList by
  velvet_vcgen [spotWhiteAfterList] with (expose_names; skip)
  have hs : a.size = 1 := by rw [ensures_1]; decide +kernel
  rw [ensures_2 0 (by omega), hs]
  decide +kernel
