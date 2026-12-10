import «site-rules.def»
import «site-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct spaceChars by
  velvet_vcgen [spaceChars] with finish

prove_correct isSpace by
  velvet_vcgen [isSpace] with finish [Pure.isSpace]

prove_correct siteOrder by
  velvet_vcgen [siteOrder] with finish [Pure.siteOrder]

prove_correct siteStanding by
  velvet_vcgen [siteStanding] with finish [Pure.siteStanding]

prove_correct strayComments by
  velvet_vcgen [strayComments] with finish [Pure.strayComments]

prove_correct strayInSource by
  velvet_vcgen [strayInSource] with finish [Pure.strayInSource]

prove_correct anchorIndex by
  velvet_vcgen [anchorIndex] with finish

prove_correct blockStart by
  velvet_vcgen [blockStart] with (expose_names; try finish)
  case ensures_4 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with
    by_cases ht : 1 < top
    · right
      have hc : ((top : Int) - 2).toNat = top - 2 := by omega
      rw [hc]; exact h_done_with ht
    · left
      have h1 : top = 1 := by omega
      subst h1; rfl
  case invariant_3 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    obtain ⟨ht, hb⟩ := h_loop
    intro k hk1 hk2
    have hk1' : (top : Int) - 1 ≤ k := by
      have h1 : 1 ≤ top := by omega
      simpa [Nat.cast_sub h1] using hk1
    by_cases hk : k = (top : Int) - 1
    · have hc : (k - 1).toNat = top - 2 := by omega
      rw [hc]; exact hb
    · have hle : (top : Int) ≤ k := by omega
      exact invariant_3 k (by simpa using hle) hk2

prove_correct skipSpaces by
  velvet_vcgen [skipSpaces] with (expose_names; try finish)
  case invariant_2 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at if_cond if_cond_1
    right
    refine ⟨if_cond.2, by simp, ?_⟩
    intro hs
    have : a = true := ensures_1.mpr (by simpa [Pure.isSpace] using hs)
    simp_all
  case invariant_3 =>
    intro k hk1 hk2 hk3
    rcases Nat.lt_or_ge k i with hlt | hge
    · exact invariant_3 k hk1 hlt hk3
    · have hki : k = i := by omega
      subst hki
      have ha : a = true := by simpa using if_cond_1
      have := ensures_1.mp ha
      simpa [Pure.isSpace] using this

prove_correct commentOnlyLine by
  velvet_vcgen [commentOnlyLine] with (expose_names; try finish)
  -- the code is all white space: the line is comment-only when its own scan stops inside it
  case ensures_1 =>
    simp only [NatCast.natCast, Int.ofNat_eq_natCast, decide_eq_true_eq] at *
    constructor
    · intro h2
      refine ⟨fun k hk => ensures_3 k (by simp) (by rw [if_cond]; exact_mod_cast hk), ⟨a_1.toNat, by omega, ?_⟩⟩
      rcases ensures_4_1 with h | h
      · omega
      · have hc : ((a_1.toNat : Nat) : Int) = a_1 := by omega
        rw [hc]; exact h
    · rintro ⟨_, ⟨k, hk, hnot⟩⟩
      by_contra hne
      exact hnot (ensures_3_1 k (by simp) (by have h' : (k : Int) < line.length := (by exact_mod_cast hk); omega))
  -- the code holds a character that isn't white space: the line isn't comment-only
  case ensures_1 =>
    simp only [NatCast.natCast, Int.ofNat_eq_natCast, decide_eq_true_eq] at *
    constructor
    · intro h; exact absurd h if_cond
    · rintro ⟨h1, _⟩
      rcases ensures_4 with h | h
      · exact h
      · have hlt : a.toNat < code.length := by omega
        have hs := h1 a.toNat hlt
        have hc : ((a.toNat : Nat) : Int) = a := by omega
        rw [hc] at hs
        exact absurd hs h

prove_correct isTrustedText by
  velvet_vcgen [isTrustedText] with (expose_names; try finish)
  · simp only [Bool.false_eq_true, false_iff]
    rintro ⟨s, w, -, hs, hsl, -⟩
    obtain ⟨hs2, hsp⟩ := SiteRules.slash_at text s (by omega) hsl
    have has := SiteRules.first_unique text 0 a s (le_refl 0) ensures_1 ensures_3 ensures_4 (by omega) (by omega)
      (fun k _ hk => hs k hk) (by simp [hsp])
    subst has
    exact if_cond hsl
  · exact (SiteRules.slash_at text a ensures_1 (not_not.mp if_cond)).1
  · simp only [Bool.false_eq_true, false_iff]
    rintro ⟨s, w, hsw, hs, hsl, hw, hwl, -⟩
    obtain ⟨hs2, hsp⟩ := SiteRules.slash_at text s (by omega) hsl
    have has := SiteRules.first_unique text 0 a s (le_refl 0) ensures_1 ensures_3 ensures_4 (by omega) (by omega)
      (fun k _ hk => hs k hk) (by simp [hsp])
    subst has
    obtain ⟨hw8, hwp⟩ := SiteRules.trusted_at text w (by omega) hwl
    have haw := SiteRules.first_unique text (↑s + 2) a_1 w (by omega) ensures_1_1 ensures_3_1 ensures_4_1 (by omega)
      (by omega) (fun k hk1 hk2 => hw k (by omega) hk2) (by simp [hwp])
    subst haw
    exact if_cond_1 hwl
  · exact (SiteRules.trusted_at text a_1 (by omega) (not_not.mp if_cond_1)).1
  · have hsl := not_not.mp if_cond
    have hwl := not_not.mp if_cond_1
    simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
    simp only [decide_eq_true_eq]
    constructor
    · intro hlt
      refine ⟨a.toNat, a_1.toNat, by omega, fun k hk => ensures_3 k (by omega) (by omega), ?_,
        fun k hk1 hk2 => ensures_3_1 k (by omega) (by omega), ?_, a_2.toNat, by omega, by omega, ?_⟩
      · simpa [Int.toNat_of_nonneg ensures_1] using hsl
      · simpa [Int.toNat_of_nonneg (show 0 ≤ a_1 by omega)] using hwl
      · rcases ensures_4_2 with h | h
        · omega
        · simpa [Int.toNat_of_nonneg (show 0 ≤ a_2 by omega)] using h
    · rintro ⟨s, w, hsw, hs, hsl', hw, hwl', r, hr1, hr2, hr3⟩
      obtain ⟨hs2, hsp⟩ := SiteRules.slash_at text s (by omega) hsl'
      have has := SiteRules.first_unique text 0 a s (le_refl 0) ensures_1 ensures_3 ensures_4 (by omega) (by omega)
        (fun k _ hk => hs k hk) (by simp [hsp])
      subst has
      obtain ⟨hw8, hwp⟩ := SiteRules.trusted_at text w (by omega) hwl'
      have haw := SiteRules.first_unique text (↑s + 2) a_1 w (by omega) ensures_1_1 ensures_3_1 ensures_4_1 (by omega)
        (by omega) (fun k hk1 hk2 => hw k (by omega) hk2) (by simp [hwp])
      subst haw
      by_contra hge
      exact hr3 (ensures_3_2 r (by omega) (by omega))

prove_correct quotedEnd by
  velvet_vcgen [quotedEnd] with (expose_names; skip)
  all_goals try omega
  case invariant_1 =>
    exact ⟨«at» + 1, by omega, le_refl _, fun m h1 h2 => absurd h2 (by omega), Or.inl rfl, by simp⟩
  case ensures_1 =>
    simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
    split <;> omega
  case ensures_2 =>
    simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff, decide_eq_false_iff_not,
      not_and, not_not] at h_done_with
    by_cases hlt : «end» + 1 < text.length
    · rw [ite_eq_left hlt]
      right
      have hc : JSString.slice text ↑«end» (↑«end» + 1) = quote ∨
          ¬quote = "`" ∧ JSString.slice text ↑«end» (↑«end» + 1) = "\n" := by
        by_cases hq : JSString.slice text ↑«end» (↑«end» + 1) = quote
        · exact Or.inl hq
        · have := h_done_with ⟨by omega, hq⟩
          simp only [not_or, not_not] at this
          exact Or.inr this
      obtain ⟨j, ha, hb, hc', hd, he⟩ := invariant_1
      refine ⟨by simpa using hc, j, ha, by omega, fun m h1 h2 => hc' m h1 (by omega), hd, ?_⟩
      rw [Int.tmod_eq_emod_of_nonneg (by omega)] at he ⊢
      omega
    · rw [ite_eq_right hlt]
      left; rfl
  case ensures_3 =>
    simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
    intro k hk1 hk2 hk3 j hj1 hj2 hj3 hj4
    apply invariant_2 k hk1 ?_ hk3 j hj1 hj2 hj3 hj4
    split at hk2 <;> omega
  case termination =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    have hl := h_loop.1.1
    split <;> omega
  case invariant_1 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff, decide_eq_false_iff_not] at h_loop
    obtain ⟨j0, h0a, h0b, h0c, h0d, h0e⟩ := invariant_1
    by_cases hb : JSString.slice text (↑«end») (↑«end» + 1) = "\\"
    · rw [ite_eq_left hb]
      by_cases hb2 : JSString.slice text (↑(«end» + 1)) (↑(«end» + 1) + 1) = "\\"
      · obtain ⟨a, b, c, d⟩ := SiteRules.runStart_extend text «at» j0 «end» ⟨h0a, h0b, h0c, h0d⟩ hb hb2
        have h1 : (0 : Int) ≤ ↑«end» - ↑j0 := by omega
        have h2 : (0 : Int) ≤ ↑(«end» + 2) - ↑j0 := by omega
        rw [Int.tmod_eq_emod_of_nonneg h1] at h0e
        exact ⟨j0, a, b, c, d, by rw [Int.tmod_eq_emod_of_nonneg h2]; omega⟩
      · refine ⟨«end» + 2, by omega, le_refl _, fun m h1 h2 => absurd h2 (by omega), Or.inr ?_, by simp⟩
        rw [← SiteRules.slice_prev text («end» + 2) (by omega)]
        simpa using hb2
    · rw [ite_eq_right hb]
      refine ⟨«end» + 1, by omega, le_refl _, fun m h1 h2 => absurd h2 (by omega), Or.inr ?_, by simp⟩
      rw [← SiteRules.slice_prev text («end» + 1) (by omega)]
      simpa using hb
  case invariant_2 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff, decide_eq_false_iff_not] at h_loop
    obtain ⟨⟨hl, hq⟩, hn⟩ := h_loop
    have hnc : ¬(JSString.slice text (↑«end») (↑«end» + 1) = quote ∨
        ¬quote = "`" ∧ JSString.slice text (↑«end») (↑«end» + 1) = "\n") := by
      rintro (h | ⟨h1, h2⟩)
      · exact hq h
      · rcases hn with h | h
        · exact h h1
        · exact h h2
    obtain ⟨j0, h0a, h0b, h0c, h0d, h0e⟩ := invariant_1
    intro k hk1 hk2 hk3 j hj1 hj2 hj3 hj4
    rcases Nat.lt_or_ge k «end» with hlt | hge
    · exact invariant_2 k hk1 hlt hk3 j hj1 hj2 hj3 hj4
    · by_cases hke : k = «end»
      · subst hke; exact absurd hk3 hnc
      · by_cases hb : JSString.slice text (↑«end») (↑«end» + 1) = "\\"
        · rw [ite_eq_left hb] at hk2
          have hk : k = «end» + 1 := by omega
          subst hk
          have hj := SiteRules.runStart_after text «at» j0 «end» j ⟨h0a, h0b, h0c, h0d⟩ (by omega) hb ⟨hj1, hj2, hj3, hj4⟩
          subst hj
          have h1 : (0 : Int) ≤ ↑«end» - ↑j := by omega
          have h2 : (0 : Int) ≤ ↑(«end» + 1) - ↑j := by omega
          rw [Int.tmod_eq_emod_of_nonneg h1] at h0e
          rw [Int.tmod_eq_emod_of_nonneg h2]
          omega
        · rw [ite_eq_right hb] at hk2; omega

prove_correct spotTrustedReason by
  velvet_vcgen [spotTrustedReason] with (expose_names; skip)
  apply ensures_1.mpr
  refine ⟨0, 3, by omega, fun k hk => absurd hk (by omega), by decide, fun k h1 h2 => ?_, by decide, 12, by omega, by decide, by decide⟩
  obtain rfl : k = 2 := by omega
  decide

prove_correct spotTrustedSpacing by
  velvet_vcgen [spotTrustedSpacing] with (expose_names; skip)
  apply ensures_1.mpr
  refine ⟨2, 4, by omega, fun k hk => ?_, by decide, fun k h1 h2 => absurd h2 (by omega), by decide, 12, by omega, by decide, by decide⟩
  obtain rfl | rfl : k = 0 ∨ k = 1 := by omega
  all_goals decide

prove_correct spotTrustedTabs by
  velvet_vcgen [spotTrustedTabs] with (expose_names; skip)
  apply ensures_1.mpr
  refine ⟨0, 4, by omega, fun k hk => absurd hk (by omega), by decide, fun k h1 h2 => ?_, by decide, 14, by omega, by decide, by decide⟩
  obtain rfl | rfl : k = 2 ∨ k = 3 := by omega
  all_goals decide

prove_correct spotTrustedNoReason by
  velvet_vcgen [spotTrustedNoReason] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨s, w, hsw, hs, hsl, hw, hwl, r, hr1, hr2, hr3⟩ := ensures_1.mp h
  have hs0 := SiteRules.run_ends_by _ 0 s 0 (fun k _ hk => hs k hk) (le_refl 0) (by decide)
  obtain rfl : s = 0 := by omega
  have hw3 := SiteRules.run_ends_by _ 2 w 3 hw (by omega) (by decide)
  obtain rfl | rfl : w = 2 ∨ w = 3 := by omega
  · revert hwl; decide
  · have hl : "// TRUSTED:   ".length = 14 := by decide
    rw [hl] at hr2
    obtain rfl | rfl | rfl : r = 11 ∨ r = 12 ∨ r = 13 := by omega
    all_goals (revert hr3; decide)

prove_correct spotTrustedLowercase by
  velvet_vcgen [spotTrustedLowercase] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨s, w, hsw, hs, hsl, hw, hwl, -⟩ := ensures_1.mp h
  have hs0 := SiteRules.run_ends_by _ 0 s 0 (fun k _ hk => hs k hk) (le_refl 0) (by decide)
  obtain rfl : s = 0 := by omega
  have hw3 := SiteRules.run_ends_by _ 2 w 3 hw (by omega) (by decide)
  obtain rfl | rfl : w = 2 ∨ w = 3 := by omega
  all_goals (revert hwl; decide)

prove_correct spotTrustedBlockComment by
  velvet_vcgen [spotTrustedBlockComment] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨s, w, hsw, hs, hsl, -⟩ := ensures_1.mp h
  have hs0 := SiteRules.run_ends_by _ 0 s 0 (fun k _ hk => hs k hk) (le_refl 0) (by decide)
  obtain rfl : s = 0 := by omega
  revert hsl; decide

prove_correct spotTrustedNoColon by
  velvet_vcgen [spotTrustedNoColon] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨s, w, hsw, hs, hsl, hw, hwl, -⟩ := ensures_1.mp h
  have hs0 := SiteRules.run_ends_by _ 0 s 0 (fun k _ hk => hs k hk) (le_refl 0) (by decide)
  obtain rfl : s = 0 := by omega
  have hw3 := SiteRules.run_ends_by _ 2 w 3 hw (by omega) (by decide)
  obtain rfl | rfl : w = 2 ∨ w = 3 := by omega
  all_goals (revert hwl; decide)

prove_correct spotTrustedNotFirst by
  velvet_vcgen [spotTrustedNotFirst] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨s, w, hsw, hs, hsl, hw, hwl, -⟩ := ensures_1.mp h
  have hs0 := SiteRules.run_ends_by _ 0 s 0 (fun k _ hk => hs k hk) (le_refl 0) (by decide)
  obtain rfl : s = 0 := by omega
  have hw3 := SiteRules.run_ends_by _ 2 w 3 hw (by omega) (by decide)
  obtain rfl | rfl : w = 2 ∨ w = 3 := by omega
  all_goals (revert hwl; decide)

prove_correct spotCommentOnlyLine by
  velvet_vcgen [spotCommentOnlyLine] with (expose_names; skip)
  apply ensures_1.mpr
  refine ⟨fun k hk => ?_, 3, by decide, by decide⟩
  have hl : "   ".length = 3 := by decide
  rw [hl] at hk
  obtain rfl | rfl | rfl : k = 0 ∨ k = 1 ∨ k = 2 := by omega
  all_goals decide

prove_correct spotBlankLine by
  velvet_vcgen [spotBlankLine] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨-, k, hk, hn⟩ := ensures_1.mp h
  have hl : "  ".length = 2 := by decide
  rw [hl] at hk
  obtain rfl | rfl : k = 0 ∨ k = 1 := by omega
  all_goals (revert hn; decide)

prove_correct spotCodeLine by
  velvet_vcgen [spotCodeLine] with (expose_names; skip)
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨hc, -⟩ := ensures_1.mp h
  have := hc 0 (by decide)
  revert this; decide

-- The SPOTs of the block and the literal end, from the core's own contracts.

prove_correct spotBlockOverComments by
  velvet_vcgen [spotBlockOverComments] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3; have h4 := ensures_4
  have hr : r = 1 ∨ r = 2 ∨ r = 3 ∨ r = 4 := by omega
  rcases hr with rfl | rfl | rfl | rfl
  · have := h3 1 (by omega) (by omega); revert this; decide
  · rfl
  · revert h4; decide
  · revert h4; decide

prove_correct spotBlockFromFileStart by
  velvet_vcgen [spotBlockFromFileStart] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3; have h4 := ensures_4
  have hr : r = 1 ∨ r = 2 ∨ r = 3 := by omega
  rcases hr with rfl | rfl | rfl
  · rfl
  · revert h4; decide
  · revert h4; decide

prove_correct spotNoBlock by
  velvet_vcgen [spotNoBlock] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3; have h4 := ensures_4
  have hr : r = 1 ∨ r = 2 ∨ r = 3 := by omega
  rcases hr with rfl | rfl | rfl
  · have := h3 2 (by omega) (by omega); revert this; decide
  · have := h3 2 (by omega) (by omega); revert this; decide
  · rfl

prove_correct spotFirstLine by
  velvet_vcgen [spotFirstLine] with (expose_names; try finish)
  all_goals try decide
  all_goals omega

prove_correct spotLiteralEnds by
  velvet_vcgen [spotLiteralEnds] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "\"ab\" + x".length = 8 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 4 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 ∨ r = 3 := by omega
      rcases hrv with rfl | rfl
      · revert hc; decide
      · revert hc; decide
  · exact hr
  · have := h3 3 (by omega) (by omega) (by decide) 3 (by omega) (by omega)
      (fun m h1 h2 => absurd h2 (by omega)) (by decide)
    exact absurd this (by decide)

prove_correct spotUnclosedLiteral by
  velvet_vcgen [spotUnclosedLiteral] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "\"abc".length = 4 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 4 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 ∨ r = 3 := by omega
      rcases hrv with rfl | rfl
      · revert hc; decide
      · revert hc; decide
  · exact hr
  · omega

prove_correct spotEscapedQuote by
  velvet_vcgen [spotEscapedQuote] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "\"\\\"\"".length = 4 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 4 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 ∨ r = 3 := by omega
      rcases hrv with rfl | rfl
      · revert hc; decide
      · obtain rfl | rfl : j = 1 ∨ j = 2 := by omega
        · revert hpar; decide
        · revert hmax; decide
  · exact hr
  · omega

prove_correct spotEvenBackslashes by
  velvet_vcgen [spotEvenBackslashes] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "\"\\\\\"x".length = 5 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 4 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 ∨ r = 3 := by omega
      rcases hrv with rfl | rfl
      · revert hc; decide
      · revert hc; decide
  · exact hr
  · have := h3 3 (by omega) (by omega) (by decide) 1 (by omega) (by omega)
      (fun m h1 h2 => by (obtain rfl | rfl : m = 1 ∨ m = 2 := (by omega)) <;> decide) (by decide)
    exact absurd this (by decide)

prove_correct spotAdjacentQuotes by
  velvet_vcgen [spotAdjacentQuotes] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "\"\"\"".length = 3 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 2 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · omega
  · exact hr
  · have := h3 1 (by omega) (by omega) (by decide) 1 (by omega) (by omega)
      (fun m h1 h2 => absurd h2 (by omega)) (by decide)
    exact absurd this (by decide)

prove_correct spotLineEnds by
  velvet_vcgen [spotLineEnds] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "\"a\nb\"".length = 5 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 3 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 := by omega
      rcases hrv with rfl
      · revert hc; decide
  · exact hr
  · have := h3 2 (by omega) (by omega) (by decide) 2 (by omega) (by omega)
      (fun m h1 h2 => absurd h2 (by omega)) (by decide)
    exact absurd this (by decide)

prove_correct spotBacktickSpansLines by
  velvet_vcgen [spotBacktickSpansLines] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "`\n`x".length = 4 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 3 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 := by omega
      rcases hrv with rfl
      · revert hc; decide
  · exact hr
  · have := h3 2 (by omega) (by omega) (by decide) 2 (by omega) (by omega)
      (fun m h1 h2 => absurd h2 (by omega)) (by decide)
    exact absurd this (by decide)

prove_correct spotLiteralAtEnd by
  velvet_vcgen [spotLiteralAtEnd] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2
  have hl : "\"".length = 1 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases h2 with h | ⟨_, j, hj0, hjr, _⟩ <;> omega

prove_correct spotLiteralPastEnd by
  velvet_vcgen [spotLiteralPastEnd] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2
  have hl : "".length = 0 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases h2 with h | ⟨_, j, hj0, hjr, _⟩ <;> omega

prove_correct spotSingleQuoteLiteral by
  velvet_vcgen [spotSingleQuoteLiteral] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "'a' x".length = 5 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 3 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 2 := by omega
      subst hrv
      revert hc; decide
  · exact hr
  · have := h3 2 (by omega) (by omega) (by decide) 2 (by omega) (by omega)
      (fun m h1 h2 => absurd h2 (by omega)) (by decide)
    exact absurd this (by decide)

prove_correct spotLiteralAfterStart by
  velvet_vcgen [spotLiteralAfterStart] with (expose_names; try finish)
  all_goals try decide
  generalize a = r at *
  try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  have h1 := ensures_1; have h2 := ensures_2; have h3 := ensures_3
  have hl : "x\\\"a\"y".length = 6 := by decide
  simp only [hl, Nat.cast_ofNat] at h1 h2
  rcases lt_trichotomy r 5 with hr | hr | hr
  · rcases h2 with h | ⟨hc, j, hj0, hjr, hrun, hmax, hpar⟩
    · omega
    · have hrv : r = 4 := by omega
      subst hrv
      revert hc; decide
  · exact hr
  · have := h3 4 (by omega) (by omega) (by decide) 4 (by omega) (by omega)
      (fun m h1 h2 => absurd h2 (by omega)) (by decide)
    exact absurd this (by decide)
