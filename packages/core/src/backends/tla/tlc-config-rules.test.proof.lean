import «tlc-config-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the gap rule's contract alone: the rule is opaque here, and its contract is the fact the
-- proofs use.

prove_correct spotChecksNothing by
  velvet_vcgen [spotChecksNothing] with (expose_names; try finish)
  all_goals (simp only [Pure.spotChecksNothing, configGaps_spec] at *; decide)

prove_correct spotPropertyUnderSymmetry by
  velvet_vcgen [spotPropertyUnderSymmetry] with (expose_names; try finish)
  all_goals (simp only [Pure.spotPropertyUnderSymmetry, configGaps_spec] at *; decide)

prove_correct spotSymmetryWithoutProperty by
  velvet_vcgen [spotSymmetryWithoutProperty] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotSymmetryWithoutProperty] at *
    obtain ⟨hn, hs, hall⟩ := configGaps_spec true false true false
    by_contra hne
    have hpos : 0 < (configGaps true false true false).size := by omega
    have hmem : (configGaps true false true false)[0]! ∈ configGaps true false true false := by
      rw [getElem!_pos _ 0 hpos]; exact Array.getElem_mem hpos
    rcases hall 0 hpos with h | h
    · exact absurd (hn.mp (by rw [Array.contains_iff_mem, ← h]; exact hmem)) (by decide)
    · exact absurd (hs.mp (by rw [Array.contains_iff_mem, ← h]; exact hmem)) (by decide)

prove_correct spotNoStrayGap by
  velvet_vcgen [spotNoStrayGap] with (expose_names; try finish)
  all_goals
    simp only [Pure.spotNoStrayGap] at *
    obtain ⟨hn, hs, hall⟩ := configGaps_spec true true false true
    by_contra hne
    have hpos : 0 < (configGaps true true false true).size := by omega
    have hmem : (configGaps true true false true)[0]! ∈ configGaps true true false true := by
      rw [getElem!_pos _ 0 hpos]; exact Array.getElem_mem hpos
    rcases hall 0 hpos with h | h
    · exact absurd (hn.mp (by rw [Array.contains_iff_mem, ← h]; exact hmem)) (by decide)
    · exact absurd (hs.mp (by rw [Array.contains_iff_mem, ← h]; exact hmem)) (by decide)
