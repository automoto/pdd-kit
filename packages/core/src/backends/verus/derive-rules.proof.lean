import «derive-rules.def»
import «derive-rules.spec»

set_option velvet.semantics.termination "total"

open DeriveRules

prove_correct isSpace by
  velvet_vcgen [isSpace] with (expose_names; try finish)

prove_correct isAsciiWordChar by
  velvet_vcgen [isAsciiWordChar] with (expose_names; try finish)

prove_correct digitOf by
  velvet_vcgen [digitOf] with (expose_names; try finish)

prove_correct spacesEnd by
  velvet_vcgen [spacesEnd] with (expose_names; try finish)

prove_correct digitsEnd by
  velvet_vcgen [digitsEnd] with (expose_names; try finish)

prove_correct skipSpaces by
  velvet_vcgen [skipSpaces] with (expose_names; try finish)
  all_goals (rw [invariant_1, spacesEnd_eq text pos]; simp only [← invariant_2]; simp_all)

prove_correct skipDigits by
  velvet_vcgen [skipDigits] with (expose_names; try finish)
  all_goals (rw [invariant_1, digitsEnd_eq text pos]; simp only [← invariant_2]; simp_all)

prove_correct deriveWordAt by
  velvet_vcgen [deriveWordAt] with (expose_names; try finish)

prove_correct deriveListOpen by
  velvet_vcgen [deriveListOpen] with (expose_names; try finish)

prove_correct withoutSpaces by
  velvet_vcgen [withoutSpaces] with (expose_names; try finish)

prove_correct firstNonSpace by
  velvet_vcgen [firstNonSpace] with (expose_names; try finish)

prove_correct spacesStart by
  velvet_vcgen [spacesStart] with (expose_names; try finish)

prove_correct lastPieceFrom by
  velvet_vcgen [lastPieceFrom] with (expose_names; try finish)

prove_correct entryAt by
  velvet_vcgen [entryAt] with (expose_names; try finish)
  all_goals first
    | (rw [withoutSpaces_same])
    | (rw [invariant_8, lastPieceFrom_eq]; simp [h_done_with_3])
    | (rw [invariant_4, firstNonSpace_eq text start]; simp only [← invariant_5]; simp [h_done_with_1])
    | (have hl : less = false := by
         cases hc : less
         · rfl
         · rw [hc] at invariant_7 h_done_with_2
           have h7 : «from» < back := (cast invariant_7 rfl).1
           simp [h7] at h_done_with_2
       rw [invariant_6, spacesStart_eq text «from» back]; simp only [← invariant_7]; simp [hl])
    | (rw [invariant_8, lastPieceFrom_eq path i]; simp only [h_loop, ↓reduceIte]; simp [if_cond_2])
    | (have hl : less = true := ((Bool.and_eq_true _ _).mp h_loop).1
       rw [invariant_6, spacesStart_eq text «from» back]; simp only [← invariant_7]; simp [hl])
    | (rw [invariant_4, firstNonSpace_eq text start]; simp only [← invariant_5]; simp [h_loop])
    | (rw [invariant_3, withoutSpaces_succ _ _ _ invariant_1]; simp_all)

prove_correct derivedWordAt by
  velvet_vcgen [derivedWordAt] with (expose_names; try finish)

prove_correct contextFrom by
  velvet_vcgen [contextFrom] with (expose_names; try finish)

prove_correct derivedContextAt by
  velvet_vcgen [derivedContextAt] with (expose_names; try finish)

prove_correct readDerivedContextAt by
  velvet_vcgen [readDerivedContextAt] with (expose_names; try finish)
  all_goals first
    | (rw [Pure.derivedContextAt]; simp_all; done)
    | (have hw : Pure.derivedWordAt text i = true := by simp_all
       have hd : done = false := by simp_all
       have hl : ¬ pos < text.length := by simp_all
       rw [Pure.derivedContextAt]
       simp only [hw]
       rw [invariant_1, hd, contextFrom_ge text pos state digits hl]
       simp)
    | (obtain ⟨hl, hr⟩ : pos < text.length ∧ done = false := by simpa using h_loop
       subst hr
       simp only [Bool.false_eq_true, ↓reduceIte] at invariant_1
       rw [invariant_1, contextFrom_lt text pos state digits hl]
       subst a_1 a_2
       generalize JSString.slice text (↑pos) (↑pos + 1) = c at *
       simp only [Bool.and_eq_true, decide_eq_true_eq] at *
       try simp only [Bool.false_eq_true, ↓reduceIte]
       try rw [ite_eq_right if_cond_1]
       try rw [ite_eq_left if_cond_1]
       try rw [ite_eq_right if_cond_2]
       try rw [ite_eq_left if_cond_2]
       try rw [ite_eq_right if_cond_3]
       try rw [ite_eq_left if_cond_3]
       try rw [ite_eq_right if_cond_4]
       try rw [ite_eq_left if_cond_4]
       try rw [ite_eq_right if_cond_5]
       try rw [ite_eq_left if_cond_5]
       try rw [ite_eq_right if_cond_6]
       try rw [ite_eq_left if_cond_6]
       try rw [ite_eq_right if_cond_7]
       try rw [ite_eq_left if_cond_7]
       try rw [ite_eq_right if_cond_8]
       try rw [ite_eq_left if_cond_8]
       try rw [ite_eq_right if_cond_9]
       try rw [ite_eq_left if_cond_9]
       try rw [ite_eq_right if_cond_10]
       try rw [ite_eq_left if_cond_10]
       try rw [ite_eq_right if_cond_11]
       try rw [ite_eq_left if_cond_11]
       try rw [ite_eq_right if_cond_12]
       try rw [ite_eq_left if_cond_12]
       try rw [ite_eq_right if_cond_13]
       try rw [ite_eq_left if_cond_13]
       try rw [ite_eq_right if_cond_14]
       try rw [ite_eq_left if_cond_14]
       try rw [ite_eq_right if_cond_15]
       try rw [ite_eq_left if_cond_15]
       try rw [ite_eq_right if_cond_16]
       try rw [ite_eq_left if_cond_16]
       try rw [ite_eq_right if_cond_17]
       try rw [ite_eq_left if_cond_17]
       all_goals first | rfl | rw [if_cond_9.1])

prove_correct derivedContext by
  velvet_vcgen [derivedContext] with (expose_names; try finish)

prove_correct allDigits by
  velvet_vcgen [allDigits] with (expose_names; try finish)

prove_correct isLineEnd by
  velvet_vcgen [isLineEnd] with (expose_names; try finish)

prove_correct digitRunStart by
  velvet_vcgen [digitRunStart] with (expose_names; try finish)

prove_correct oneLineUpTo by
  velvet_vcgen [oneLineUpTo] with (expose_names; try finish)

prove_correct readSpanText by
  velvet_vcgen [readSpanText] with (expose_names)
  all_goals try (intro h; exact absurd h Bool.false_ne_true)
  all_goals try simp only [natCast_int] at *
  all_goals try (simp only [Bool.or_eq_true, decide_eq_true_eq, not_or] at *; omega)
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond
    rcases if_cond with h | h <;> first | omega | exact absurd hparen h
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_1
    rcases if_cond_1 with (h | h) | h <;> first | omega | exact absurd S1 h
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    have p_1 := R2 a_1 (by unfold RunAt; exact ⟨ensures_1_1, ensures_2_1, ensures_3_1, ensures_4_1⟩)
    subst p_1
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_2
    rcases if_cond_2 with (h | h) | h <;> first | omega | exact absurd S2 h
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    have p_1 := R2 a_1 (by unfold RunAt; exact ⟨ensures_1_1, ensures_2_1, ensures_3_1, ensures_4_1⟩)
    subst p_1
    have p_2 := R3 a_2 (by unfold RunAt; exact ⟨ensures_1_2, ensures_2_2, ensures_3_2, ensures_4_2⟩)
    subst p_2
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_3
    rcases if_cond_3 with (h | h) | h <;> first | omega | exact absurd S3 h
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    have p_1 := R2 a_1 (by unfold RunAt; exact ⟨ensures_1_1, ensures_2_1, ensures_3_1, ensures_4_1⟩)
    subst p_1
    have p_2 := R3 a_2 (by unfold RunAt; exact ⟨ensures_1_2, ensures_2_2, ensures_3_2, ensures_4_2⟩)
    subst p_2
    have p_3 := R4 a_3 (by unfold RunAt; exact ⟨ensures_1_3, ensures_2_3, ensures_3_3, ensures_4_3⟩)
    subst p_3
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_4
    rcases if_cond_4 with (h | h) | h <;> first | omega | exact absurd S4 h
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    have p_1 := R2 a_1 (by unfold RunAt; exact ⟨ensures_1_1, ensures_2_1, ensures_3_1, ensures_4_1⟩)
    subst p_1
    have p_2 := R3 a_2 (by unfold RunAt; exact ⟨ensures_1_2, ensures_2_2, ensures_3_2, ensures_4_2⟩)
    subst p_2
    have p_3 := R4 a_3 (by unfold RunAt; exact ⟨ensures_1_3, ensures_2_3, ensures_3_3, ensures_4_3⟩)
    subst p_3
    have p_4 := R5 a_4 (by unfold RunAt; exact ⟨ensures_1_4, ensures_2_4, ensures_3_4, ensures_4_4⟩)
    subst p_4
    simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond_5
    rcases if_cond_5 with (h | h) | h <;> first | omega | exact absurd S5 h
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    have p_1 := R2 a_1 (by unfold RunAt; exact ⟨ensures_1_1, ensures_2_1, ensures_3_1, ensures_4_1⟩)
    subst p_1
    have p_2 := R3 a_2 (by unfold RunAt; exact ⟨ensures_1_2, ensures_2_2, ensures_3_2, ensures_4_2⟩)
    subst p_2
    have p_3 := R4 a_3 (by unfold RunAt; exact ⟨ensures_1_3, ensures_2_3, ensures_3_3, ensures_4_3⟩)
    subst p_3
    have p_4 := R5 a_4 (by unfold RunAt; exact ⟨ensures_1_4, ensures_2_4, ensures_3_4, ensures_4_4⟩)
    subst p_4
    have ho : a_5 = true := ensures_1_5 ▸ LN
    simp [ho] at if_cond_6
  all_goals simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, not_not] at if_cond if_cond_1 if_cond_2 if_cond_3 if_cond_4 if_cond_5
  all_goals obtain ⟨hn, hparen⟩ := if_cond
  all_goals obtain ⟨⟨hc0a, hc0b⟩, hhash⟩ := if_cond_1
  all_goals obtain ⟨⟨ht0a, ht0b⟩, hcolon4⟩ := if_cond_2
  all_goals obtain ⟨⟨hl0a, hl0b⟩, hcolon6⟩ := if_cond_3
  all_goals obtain ⟨⟨hf0a, hf0b⟩, hcolon8⟩ := if_cond_4
  all_goals obtain ⟨⟨he0a, he0b⟩, hcolon10⟩ := if_cond_5
  · intro _
    have e1 := slice_append text 0 (a_4 - 1) a_4 (by omega) (by omega) (by omega) (by omega)
    rw [hcolon10] at e1
    rw [e1, slice_append text 0 a_4 (a_3 - 1) (by omega) (by omega) (by omega) (by omega)]
    have e3 := slice_append text 0 (a_3 - 1) a_3 (by omega) (by omega) (by omega) (by omega)
    rw [hcolon8] at e3
    rw [e3, slice_append text 0 a_3 (a_2 - 2) (by omega) (by omega) (by omega) (by omega)]
    have e5 := slice_append text 0 (a_2 - 2) a_2 (by omega) (by omega) (by omega) (by omega)
    rw [hcolon6] at e5
    rw [e5, slice_append text 0 a_2 (a_1 - 1) (by omega) (by omega) (by omega) (by omega)]
    have e7 := slice_append text 0 (a_1 - 1) a_1 (by omega) (by omega) (by omega) (by omega)
    rw [hcolon4] at e7
    rw [e7, slice_append text 0 a_1 (a - 3) (by omega) (by omega) (by omega) (by omega)]
    have e9 := slice_append text 0 (a - 3) a (by omega) (by omega) (by omega) (by omega)
    rw [hhash] at e9
    rw [e9, slice_append text 0 a (↑text.length - 1) (by omega) (by omega) (by omega) (by omega)]
    have e11 := slice_append text 0 (↑text.length - 1) ↑text.length (by omega) (by omega) (by omega) (by omega)
    rw [hparen] at e11
    rw [e11, slice_whole]
  · intro _
    refine ⟨?_, ?_, ?_, ?_, ?_⟩
    · apply allDigits_slice text a_4 _ (by omega) (by omega) (by omega) ensures_3_4
    · apply allDigits_slice text a_3 _ (by omega) (by omega) (by omega) ensures_3_3
    · apply allDigits_slice text a_2 _ (by omega) (by omega) (by omega) ensures_3_2
    · apply allDigits_slice text a_1 _ (by omega) (by omega) (by omega) ensures_3_1
    · apply allDigits_slice text a _ (by omega) (by omega) (by omega) ensures_3
  · intro _
    have ho : a_5 = true := by revert if_cond_6; cases a_5 <;> decide
    have hall : ∀ k : Nat, ↑k < a_4 - 1 → ¬Pure.isLineEnd (JSString.slice text ↑k (↑k + 1)) = true := ensures_1_5 ▸ ho
    have hlen := slice_length_in text 0 (a_4 - 1) (by omega) (by omega) (by omega)
    exact ⟨by omega, slice_all text 0 (a_4 - 1) (fun c => ¬Pure.isLineEnd c = true) (by omega) (by omega) (by omega)
      (fun k _ h2 => hall k h2)⟩
  · intro file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    obtain ⟨E, F, L, T, C, hn, hC, hT, hL, hF, hE, hf0, ha0, hb0, hc0, hd0, hx0, hparen, R1, S1, R2, S2, R3, S3, R4, S4,
      R5, S5, LN, V0, V1, V2, V3, V4, V5⟩ := span_parts text file sa sb sc sd sx htext hf hfl ha hb hc hd hx
    have p_0 := R1 a (by unfold RunAt; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4⟩)
    subst p_0
    have p_1 := R2 a_1 (by unfold RunAt; exact ⟨ensures_1_1, ensures_2_1, ensures_3_1, ensures_4_1⟩)
    subst p_1
    have p_2 := R3 a_2 (by unfold RunAt; exact ⟨ensures_1_2, ensures_2_2, ensures_3_2, ensures_4_2⟩)
    subst p_2
    have p_3 := R4 a_3 (by unfold RunAt; exact ⟨ensures_1_3, ensures_2_3, ensures_3_3, ensures_4_3⟩)
    subst p_3
    have p_4 := R5 a_4 (by unfold RunAt; exact ⟨ensures_1_4, ensures_2_4, ensures_3_4, ensures_4_4⟩)
    subst p_4
    exact ⟨trivial, V0, V1, V2, V3, V4, V5⟩

prove_correct localExpansionOf by
  velvet_vcgen [localExpansionOf] with (expose_names; try finish)
  all_goals simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, not_not, not_le] at if_cond if_cond_1
  all_goals obtain ⟨⟨hn, h14⟩, h2⟩ := if_cond
  all_goals have hl := slice_length_in text 14 (↑text.length - 2) (by omega) (by omega) (by omega)
  · rw [ite_eq_right]; intro h; have h4 := h.2.2.2; simp only [Pure.allDigits, decide_eq_true_eq] at h4
    simp only [natCast_int] at *; omega
  · rw [ite_eq_left]; refine ⟨hn, h14, h2, ?_⟩; simp only [Pure.allDigits, decide_eq_true_eq]
    simp only [natCast_int] at *; omega

prove_correct keptToken by
  velvet_vcgen [keptToken] with (expose_names; try finish)
  simp only [Pure.keptToken, decide_eq_true_eq]

prove_correct countAtOrBefore by
  velvet_vcgen [countAtOrBefore] with (expose_names; try finish)

prove_correct countStartsUpTo by
  velvet_vcgen [countStartsUpTo] with (expose_names; try finish)
  · intro j hj
    by_cases hl : j < low
    · exact invariant_3 j hl
    · have h := sorted_le starts require_1 ((low + high) / 2 - j) j (by omega)
      rw [show j + ((low + high) / 2 - j) = (low + high) / 2 by omega] at h
      simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
      exact le_trans h if_cond.2
  · intro j h1 h2
    have h := sorted_le starts require_1 (j - (low + high) / 2) ((low + high) / 2) (by omega)
    rw [show (low + high) / 2 + (j - (low + high) / 2) = j by omega] at h
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at if_cond
    exact lt_of_lt_of_le (not_le.mp (if_cond (by omega))) h

prove_correct furthestDiffering by
  velvet_vcgen [furthestDiffering] with (expose_names)
  all_goals try simp only [natCast_int, toNat_natCast, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at *
  all_goals try omega
  all_goals try (simp; done)
  · obtain rfl : k = ends.size := by omega
    exact invariant_8
  · obtain rfl : k = ends.size := by omega
    exact invariant_9
  · obtain rfl : k = ends.size := by omega
    exact invariant_10
  · obtain rfl : k = ends.size := by omega
    exact invariant_11
  · simp [invariant_2]
  · intro _; exact if_cond.1
  · intro j hj hd
    refine ⟨by omega, ?_⟩
    by_cases hjk : j < k
    · obtain ⟨hb, he⟩ := invariant_6 j hjk hd
      rcases if_cond.2 with h | h <;> omega
    · obtain rfl : j = k := by omega
      exact Int.le_refl _
  · intro j hj hd
    obtain ⟨hb, he⟩ := invariant_6 j (by omega) hd
    rcases if_cond.2 with h | h <;> omega
  · intro i hi
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)]; exact invariant_8 i hik
    · rw [push_at _ _ _ (by omega)]; constructor <;> omega
  · intro i hi h0
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)] at h0 ⊢; exact invariant_9 i hik h0
    · rw [push_at _ _ _ (by omega), toNat_natCast]; exact if_cond.1
  · intro i j hji hi hd
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)]; exact invariant_10 i j hji hik hd
    · rw [push_at _ _ _ (by omega), toNat_natCast]
      refine ⟨by omega, ?_⟩
      by_cases hjk : j < k
      · obtain ⟨hb, he⟩ := invariant_6 j hjk hd
        rcases if_cond.2 with h | h <;> omega
      · obtain rfl : j = k := by omega
        exact Int.le_refl _
  · intro i j hi hj hd
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)] at hj ⊢; exact invariant_11 i j hik hj hd
    · rw [push_at _ _ _ (by omega)] at hj ⊢
      rw [toNat_natCast]
      obtain ⟨hb, he⟩ := invariant_6 j (by omega) hd
      rcases if_cond.2 with h | h <;> omega
  · simp [invariant_2]
  · intro j hj hd
    by_cases hjk : j < k
    · exact invariant_6 j hjk hd
    · obtain rfl : j = k := by omega
      have h2 := (not_and.mp if_cond) hd
      rw [not_or] at h2
      constructor <;> omega
  · intro i hi
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)]; exact invariant_8 i hik
    · rw [push_at _ _ _ (by omega)]; constructor <;> omega
  · intro i hi h0
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)] at h0 ⊢; exact invariant_9 i hik h0
    · rw [push_at _ _ _ (by omega)] at h0 ⊢; exact invariant_5 h0
  · intro i j hji hi hd
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)]; exact invariant_10 i j hji hik hd
    · rw [push_at _ _ _ (by omega)]
      by_cases hjk : j < k
      · exact invariant_6 j hjk hd
      · obtain rfl : j = k := by omega
        have h2 := (not_and.mp if_cond) hd
        rw [not_or] at h2
        constructor <;> omega
  · intro i j hi hj hd
    by_cases hik : i < k
    · rw [push_lt _ _ _ (by omega)] at hj ⊢; exact invariant_11 i j hik hj hd
    · rw [push_at _ _ _ (by omega)] at hj ⊢; exact invariant_7 j hj hd

prove_correct aroundOf by
  velvet_vcgen [aroundOf] with (expose_names; try finish)
  all_goals simp only [natCast_int, Int.sub_zero, Bool.or_eq_true, decide_eq_true_eq] at *
  · intro _ j hj hd hs
    have hja : (j : Int) < a := by
      by_contra hc
      have := ensures_4 j (by omega) hj
      omega
    have k := require_7 (a - 1).toNat j (by omega) (by omega) hd
    have h5 := require_5 (a - 1).toNat (by omega)
    rcases if_cond_1 with (h | h) | h <;> omega
  · intro hf
    simp only [not_or, not_lt] at if_cond_1
    have h5 := require_5 (a - 1).toNat (by omega)
    refine ⟨by omega, require_6 _ (by omega) hf, ensures_3 _ (by omega), if_cond_1.2⟩

prove_correct lengthsBefore by
  velvet_vcgen [lengthsBefore] with (expose_names; try finish)

prove_correct markedStarts by
  velvet_vcgen [markedStarts] with (expose_names; try finish)
  · rw [Pure.lengthsBefore]; simp
  · rw [invariant_3, Pure.lengthsBefore.eq_def lengths (k + 1)]; simp
    intro h; omega

prove_correct unmarkedAt by
  velvet_vcgen [unmarkedAt] with (expose_names; try finish)
  all_goals simp only [natCast_int, Bool.or_eq_true, decide_eq_true_eq] at *
  all_goals
    have hc : Pure.countAtOrBefore starts offset starts.size = a := by
      rw [countAtOrBefore_eq starts offset a.toNat (fun j hj => ensures_3 j (by omega))
        (fun j h1 h2 => ensures_4 j (by omega) h2) starts.size (le_refl _)]
      omega
    simp only [hc]
  -- The count is countStartsUpTo's, which is at most the number of starts.
  all_goals try exact ensures_2
  · have ha : a = 0 := by omega
    simp [ha]
  · intro _ c hcc
    rw [show c = 0 by omega, Pure.lengthsBefore]; simp
  · simp only [eq_iff_iff, true_iff]; exact ⟨by omega, if_cond_1⟩
  · apply propext; constructor
    · intro h; exact absurd h (by decide)
    · intro h; exact absurd h.2 if_cond_1
  · intro _ c hcc
    have h3 := require_3 (a - 1).toNat (by omega)
    rw [show c = (a - 1).toNat + 1 by omega, Pure.lengthsBefore.eq_def lengths ((a - 1).toNat + 1)]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    omega

prove_correct spotEmptyIsNoDigit by
  velvet_vcgen [spotEmptyIsNoDigit] with (expose_names)
  all_goals decide

prove_correct spotListOpensAfterSpaces by
  velvet_vcgen [spotListOpensAfterSpaces] with (expose_names)
  have hs : Pure.spacesEnd "#[derive (Clone)]" (2 + 6) = 9 := by simp (config := { decide := true }) [Pure.spacesEnd]
  rw [ensures_1 (by decide) (by rw [hs]; decide), hs]

prove_correct spotLongerWordOpensNone by
  velvet_vcgen [spotLongerWordOpensNone] with (expose_names)
  exact ensures_2 (fun h => absurd h.1 (by decide))

prove_correct spotWordCharBeforeOpensNone by
  velvet_vcgen [spotWordCharBeforeOpensNone] with (expose_names)
  exact ensures_2 (fun h => absurd h.1 (by decide))

prove_correct spotDeriveWithoutListOpensNone by
  velvet_vcgen [spotDeriveWithoutListOpensNone] with (expose_names)
  have hs : Pure.spacesEnd "derive = 1" (0 + 6) = 7 := by simp (config := { decide := true }) [Pure.spacesEnd]
  exact ensures_2 (fun h => absurd h.2 (by rw [hs]; decide))

prove_correct spotEntryPathAndName by
  velvet_vcgen [spotEntryPathAndName] with (expose_names)
  all_goals try omega
  all_goals have hp : a.path = "core::cmp::Eq" := by rw [ensures_1]; simp (config := { decide := true }) [Pure.withoutSpaces]
  · exact hp
  · rw [ensures_2, hp]; simp (config := { decide := true }) [Pure.lastPieceFrom]
  · rw [ensures_3]; simp (config := { decide := true }) [Pure.firstNonSpace]
  · rw [ensures_4]; simp (config := { decide := true }) [Pure.spacesStart]

prove_correct spotTripleColonName by
  velvet_vcgen [spotTripleColonName] with (expose_names)
  all_goals try omega
  have hp : a.path = "a:::b" := by rw [ensures_1]; simp (config := { decide := true }) [Pure.withoutSpaces]
  rw [ensures_2, hp]; simp (config := { decide := true }) [Pure.lastPieceFrom]

prove_correct spotDerivedContext by
  velvet_vcgen [spotDerivedContext] with (expose_names)
  have h2 : Pure.derivedContextAt "#[automatically_derived /* 442#4 */]" 2 = "4" := by
    simp (config := { decide := true }) [Pure.derivedContextAt, Pure.contextFrom]
  have hlt : ∀ i < 2, Pure.derivedWordAt "#[automatically_derived /* 442#4 */]" i = false := by decide
  by_cases ha : a = ""
  · have := ensures_2 ha 2 (by decide); rw [h2] at this; exact absurd this (by decide)
  · obtain ⟨i, hi, hci, hj⟩ := ensures_1 ha
    rcases Nat.lt_trichotomy i 2 with h | h | h
    · rw [Pure.derivedContextAt, hlt i h] at hci
      have : a = "" := by simp at hci; first | exact hci.symm | exact hci
      exact absurd this ha
    · rw [h, h2] at hci; exact hci.symm
    · have := hj 2 h; rw [h2] at this; exact absurd this (by decide)

prove_correct spotPrefixedWordNamesNone by
  velvet_vcgen [spotPrefixedWordNamesNone] with (expose_names)
  have hall : ∀ i < 38, Pure.derivedWordAt "#[not_automatically_derived /* 1#2 */]" i = false := by decide
  by_contra ha
  obtain ⟨i, hi, hci, _⟩ := ensures_1 ha
  have hl : ("#[not_automatically_derived /* 1#2 */]" : String).length = 38 := by decide
  rw [Pure.derivedContextAt, hall i (by omega)] at hci
  have : a = "" := by simp at hci; first | exact hci.symm | exact hci
  exact ha this

prove_correct spotNoCommentNamesNone by
  velvet_vcgen [spotNoCommentNamesNone] with (expose_names)
  have hall : ∀ i < 24, i ≠ 2 → Pure.derivedWordAt "#[automatically_derived]" i = false := by decide
  have h2 : Pure.derivedContextAt "#[automatically_derived]" 2 = "" := by
    simp (config := { decide := true }) [Pure.derivedContextAt, Pure.contextFrom]
  by_contra ha
  obtain ⟨i, hi, hci, _⟩ := ensures_1 ha
  have hl : ("#[automatically_derived]" : String).length = 24 := by decide
  by_cases h : i = 2
  · rw [h, h2] at hci; exact ha hci.symm
  · rw [Pure.derivedContextAt, hall i (by omega) h] at hci
    have : a = "" := by simp at hci; first | exact hci.symm | exact hci
    exact ha this

prove_correct spotSpanRead by
  velvet_vcgen [spotSpanRead] with (expose_names)
  all_goals
    obtain ⟨h1, h2, h3, h4, h5, h6, h7⟩ := ensures_4 "src/lib.rs" "22" "42" "22" "47" "9" (by decide) (by decide)
      (by decide) (allDigits_of _ (by decide) (by decide)) (allDigits_of _ (by decide) (by decide))
      (allDigits_of _ (by decide) (by decide)) (allDigits_of _ (by decide) (by decide)) (allDigits_of _ (by decide) (by decide))
  all_goals first | exact h1 | exact h2 | exact h3 | exact h4 | exact h5 | exact h6 | exact h7

prove_correct spotSpanFileWithColons by
  velvet_vcgen [spotSpanFileWithColons] with (expose_names)
  all_goals
    obtain ⟨h1, h2, h3, h4, h5, h6, h7⟩ := ensures_4 "C:/w/a:b.rs" "3" "14" "3" "19" "0" (by decide) (by decide)
      (by decide) (allDigits_of _ (by decide) (by decide)) (allDigits_of _ (by decide) (by decide))
      (allDigits_of _ (by decide) (by decide)) (allDigits_of _ (by decide) (by decide)) (allDigits_of _ (by decide) (by decide))
  all_goals first | exact h1 | exact h2

prove_correct spotNoSpan by
  velvet_vcgen [spotNoSpan] with (expose_names)
  intro hok
  have h := ensures_1 hok
  have hmem : ':' ∈ ("no-location (#0)" : String).toList := by
    rw [h]; simp only [String.append_assoc]; simp [String.toList_append]
  exact absurd hmem (by decide)

prove_correct spotLocalExpansion by
  velvet_vcgen [spotLocalExpansion] with (expose_names)
  have hs : JSString.slice "crate0::{{expn12}}" 14 (↑("crate0::{{expn12}}" : String).length - 2) = "12" := by decide
  rw [ensures_1, hs, ite_eq_left ⟨by decide, by decide, by decide, allDigits_of _ (by decide) (by decide)⟩]

prove_correct spotOtherCrateExpansion by
  velvet_vcgen [spotOtherCrateExpansion] with (expose_names)
  rw [ensures_1, ite_eq_right]; intro h; exact absurd h.2.1 (by decide)

prove_correct spotCommaBeforeBraceDropped by
  velvet_vcgen [spotCommaBeforeBraceDropped] with (expose_names)
  all_goals decide

prove_correct spotCommaBeforeParenKept by
  velvet_vcgen [spotCommaBeforeParenKept] with (expose_names)
  all_goals decide

prove_correct spotPlaceAround by
  velvet_vcgen [spotPlaceAround] with (expose_names)
  all_goals try omega
  all_goals try decide
  all_goals try (intro k hk; simp at hk; rcases (by omega : k = 0 ∨ k = 1) with rfl | rfl <;> decide)
  have hsz : ({ toList := [0, 2, 5] } : Array Int).size = 3 := rfl
  by_cases hneg : a_1 < 0
  · have := ensures_3_1 hneg 1 (by decide) (by decide) (by decide); exact absurd this (by decide)
  · obtain ⟨hlt, hd, hst, he⟩ := ensures_2_1 (by omega)
    simp only [hsz, natCast_int] at hlt
    rcases (by omega : a_1 = 0 ∨ a_1 = 1 ∨ a_1 = 2) with h | h | h
    · rw [h] at hd; exact absurd hd (by decide)
    · exact h
    · rw [h] at hst; exact absurd hst (by decide)

prove_correct spotEarliestOfEqualEnds by
  velvet_vcgen [spotEarliestOfEqualEnds] with (expose_names)
  all_goals try decide
  have hsz : a.size = 2 := by rw [ensures_1]; rfl
  rw [if_pos (by omega)]
  have h2 := ensures_2 1 (by decide)
  simp only [natCast_int] at h2
  have h4 := ensures_4 1 0 (by omega) (by decide) (by decide)
  by_contra hne
  have h1 : a[1]! = 1 := by omega
  have h5 := ensures_5 1 0 (by decide) (by rw [h1]; decide) (by decide)
  rw [h1] at h5; exact absurd h5 (by decide)

prove_correct spotSamePlaceNotFound by
  velvet_vcgen [spotSamePlaceNotFound] with (expose_names)
  all_goals try omega
  all_goals try decide
  all_goals try (intro k hk; simp at hk; rcases (by omega : k = 0 ∨ k = 1) with rfl | rfl <;> decide)
  have hsz : ({ toList := [0, 2, 5] } : Array Int).size = 3 := rfl
  by_contra hne
  obtain ⟨hlt, hd, hst, he⟩ := ensures_2_1 (by omega)
  simp only [hsz, natCast_int] at hlt
  rcases (by omega : a_1 = 0 ∨ a_1 = 1 ∨ a_1 = 2) with h | h | h
  · rw [h] at hd; exact absurd hd (by decide)
  · rw [h] at he; exact absurd he (by decide)
  · rw [h] at hst; exact absurd hst (by decide)

prove_correct spotOffsetAfterMarks by
  velvet_vcgen [spotOffsetAfterMarks] with (expose_names)
  all_goals try omega
  all_goals try decide
  all_goals
    have hs : a.size = 4 := by rw [ensures_1]; rfl
    have h0 : a[0]! = 0 := by rw [ensures_2 0 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
    have h1 : a[1]! = 5 := by rw [ensures_2 1 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
    have h2 : a[2]! = 8 := by rw [ensures_2 2 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
    have h3 : a[3]! = 16 := by rw [ensures_2 3 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
  · intro k hk
    rw [hs] at hk
    rcases (by omega : k = 0 ∨ k = 1 ∨ k = 2) with rfl | rfl | rfl <;> simp [h0, h1, h2, h3]
  all_goals
    have hc : Pure.countAtOrBefore a 9 a.size = 3 := by
      rw [hs]; simp (config := { decide := true }) [Pure.countAtOrBefore, h0, h1, h2, h3] <;> simp [hs]
    have hin : ¬a_1.inside = true := by
      rw [ensures_1_1, hc]; simp (config := { decide := true }) [h2]
  · exact hin
  · rw [ensures_2_1 hin 3 (by rw [hc]; rfl)]; simp (config := { decide := true }) [Pure.lengthsBefore]

prove_correct spotOffsetInsideMark by
  velvet_vcgen [spotOffsetInsideMark] with (expose_names)
  all_goals try omega
  all_goals try decide
  all_goals
    have hs : a.size = 4 := by rw [ensures_1]; rfl
    have h0 : a[0]! = 0 := by rw [ensures_2 0 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
    have h1 : a[1]! = 5 := by rw [ensures_2 1 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
    have h2 : a[2]! = 8 := by rw [ensures_2 2 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
    have h3 : a[3]! = 16 := by rw [ensures_2 3 (by decide)]; simp (config := { decide := true }) [Pure.lengthsBefore]
  · intro k hk
    rw [hs] at hk
    rcases (by omega : k = 0 ∨ k = 1 ∨ k = 2) with rfl | rfl | rfl <;> simp [h0, h1, h2, h3]
  · have hc : Pure.countAtOrBefore a 6 a.size = 2 := by
      rw [hs]; simp (config := { decide := true }) [Pure.countAtOrBefore, h0, h1, h2, h3] <;> simp [hs]
    rw [ensures_1_1, hc]; simp (config := { decide := true }) [h1]
