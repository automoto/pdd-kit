import «metro-rules.def»
import «metro-rules.spec»

set_option velvet.semantics.termination "total"

open MetroRules

prove_correct perRowChoice by
  velvet_vcgen [perRowChoice] with (expose_names; try finish)
  all_goals (unfold Pure.perRowChoice; rfl)

prove_correct stationsPerRow by
  velvet_vcgen [stationsPerRow] with (expose_names; try finish)
  all_goals first
    | exact chosen_most fits chosen found «at» j h_done_with invariant_2 invariant_3
    | exact chosen_fits fits chosen found «at» j invariant_1 invariant_2 invariant_3
    | exact chosen_least chosen found _ _ invariant_2 (fun h => ⟨(invariant_3 h).1, (invariant_3 h).2.2.2.1⟩)
    | exact chosen_first fits found j a chosen ensures_1 if_cond invariant_2
    | exact chosen_skip fits found j a chosen ensures_1 if_cond invariant_2

prove_correct rowLength by
  velvet_vcgen [rowLength] with (expose_names; try finish)
  all_goals (unfold Pure.rowLength; split_ifs <;> omega)

prove_correct runsLeft by
  velvet_vcgen [runsLeft] with (expose_names; try finish)
  all_goals (unfold Pure.runsLeft; simp)

prove_correct column by
  velvet_vcgen [column] with (expose_names; try finish)
  all_goals (unfold Pure.column margin gap at *; split <;> (try intro k hk1 hk2 hk3) <;> omega)

prove_correct narrowMap by
  velvet_vcgen [narrowMap] with (expose_names; try finish)
  all_goals (unfold Pure.narrowMap margin; simp)

prove_correct labelRoom by
  velvet_vcgen [labelRoom] with (expose_names; try finish)
  all_goals (unfold Pure.labelRoom margin gap at *; split_ifs <;> omega)

prove_correct stubRoom by
  velvet_vcgen [stubRoom] with (expose_names; try finish)
  all_goals (unfold Pure.stubRoom margin at *; split_ifs <;> omega)

prove_correct turnColumn by
  velvet_vcgen [turnColumn] with (expose_names; try finish)
  all_goals (simp [margin])

prove_correct fitsWidth by
  velvet_vcgen [fitsWidth] with (expose_names; try finish)
  all_goals (unfold Pure.fitsWidth; simp)

prove_correct turnAt by
  velvet_vcgen [turnAt] with (expose_names; try finish)
  all_goals (unfold Pure.turnAt at *; split_ifs <;> simp_all)

prove_correct tagShowsCount by
  velvet_vcgen [tagShowsCount] with (expose_names; try finish)
  all_goals (unfold Pure.tagShowsCount; simp)

prove_correct trackLabelGap by
  velvet_vcgen [trackLabelGap] with (expose_names; try finish)
  all_goals (simp only [Pure.trackLabelGap] at *; omega)

prove_correct trackLabelWidth by
  velvet_vcgen [trackLabelWidth] with (expose_names; try finish)
  all_goals (unfold Pure.trackLabelWidth; split_ifs <;> omega)

prove_correct trackLabelStart by
  velvet_vcgen [trackLabelStart] with (expose_names; try finish)
  all_goals (simp only [Pure.trackLabelStart] at *; omega)

prove_correct cutKeep by
  velvet_vcgen [cutKeep] with (expose_names; try finish)
  all_goals (unfold Pure.cutKeep; split_ifs <;> omega)

prove_correct shownWidth by
  velvet_vcgen [shownWidth] with (expose_names; try finish)
  all_goals (unfold Pure.shownWidth; split_ifs <;> omega)

prove_correct sharedEnd by
  velvet_vcgen [sharedEnd] with (expose_names; try finish)
  all_goals (unfold Pure.sharedEnd; split_ifs <;> omega)

prove_correct clearOfLeg by
  velvet_vcgen [clearOfLeg] with (expose_names; try finish)
  all_goals (unfold Pure.clearOfLeg; split_ifs <;> simp_all)

prove_correct spotEightFit by
  velvet_vcgen [spotEightFit] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       have ht := ensures_2 0 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 := by simp at hi; omega
         rcases this with rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotSevenSkipped by
  velvet_vcgen [spotSevenSkipped] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       have ht := ensures_2 1 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 := by simp at hi; omega
         rcases this with rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotFiveFit by
  velvet_vcgen [spotFiveFit] with (expose_names)
  all_goals first
    | decide
    | (
       have ht := ensures_2 2 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 := by simp at hi; omega
         rcases this with rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotFourFit by
  velvet_vcgen [spotFourFit] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       have ht := ensures_2 3 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 ∨ i = 3 := by simp at hi; omega
         rcases this with rfl | rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotThreeFit by
  velvet_vcgen [spotThreeFit] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       have ht := ensures_2 4 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 ∨ i = 3 ∨ i = 4 := by simp at hi; omega
         rcases this with rfl | rfl | rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotTwoFit by
  velvet_vcgen [spotTwoFit] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       have ht := ensures_2 5 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 ∨ i = 3 ∨ i = 4 ∨ i = 5 := by simp at hi; omega
         rcases this with rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotOneFits by
  velvet_vcgen [spotOneFits] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       have ht := ensures_2 6 (by decide)
       simp [Pure.perRowChoice] at ht
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 ∨ i = 3 ∨ i = 4 ∨ i = 5 ∨ i = 6 := by simp at hi; omega
         rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotNothingFits by
  velvet_vcgen [spotNothingFits] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 ∨ i = 3 ∨ i = 4 ∨ i = 5 ∨ i = 6 := by simp at hi; omega
         rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotFlagPastTheTable by
  velvet_vcgen [spotFlagPastTheTable] with (expose_names; try finish)
  all_goals first
    | decide
    | (
       rcases ensures_3 with h | ⟨i, hi, hf, hc⟩
       · omega
       · have : i = 0 ∨ i = 1 ∨ i = 2 ∨ i = 3 ∨ i = 4 ∨ i = 5 ∨ i = 6 ∨ i = 7 := by simp at hi; omega
         rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.perRowChoice] at hf hc ⊢ <;> omega)

prove_correct spotPastTheTable by
  velvet_vcgen [spotPastTheTable] with (expose_names; try finish)
  all_goals (simp only [Pure.spotPastTheTable, Pure.perRowChoice]; decide)
