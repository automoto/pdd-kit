import «ledger-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the callee's contract alone: `hasMatch`, `accountedFor`, `justified` and `problemCount` are
-- opaque here, and their contracts are the facts the proofs use.

prove_correct spotSameKindAndKeyMatch by
  velvet_vcgen [spotSameKindAndKeyMatch] with (expose_names; try finish)
  unfold Pure.spotSameKindAndKeyMatch
  exact (hasMatch_spec _ _).2 (by decide)

prove_correct spotOtherKindNoMatch by
  velvet_vcgen [spotOtherKindNoMatch] with (expose_names; try finish)
  unfold Pure.spotOtherKindNoMatch
  rw [Bool.eq_false_iff]
  intro h
  have hs := (hasMatch_spec _ _).1 h
  revert hs
  decide

prove_correct spotDeclaredSourceAccounted by
  velvet_vcgen [spotDeclaredSourceAccounted] with (expose_names; try finish)
  unfold Pure.spotDeclaredSourceAccounted
  exact (accountedFor_spec _ _ _).2 (by decide)

prove_correct spotOtherSourceNotAccounted by
  velvet_vcgen [spotOtherSourceNotAccounted] with (expose_names; try finish)
  unfold Pure.spotOtherSourceNotAccounted
  rw [Bool.eq_false_iff]
  intro h
  have hs := (accountedFor_spec _ _ _).1 h
  revert hs
  decide

prove_correct spotCoveredJustified by
  velvet_vcgen [spotCoveredJustified] with (expose_names; try finish)
  unfold Pure.spotCoveredJustified
  exact (justified_spec _).2 (by decide)

prove_correct spotNoSourceRefused by
  velvet_vcgen [spotNoSourceRefused] with (expose_names; try finish)
  unfold Pure.spotNoSourceRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotDeclaredEmptyJustified by
  velvet_vcgen [spotDeclaredEmptyJustified] with (expose_names; try finish)
  unfold Pure.spotDeclaredEmptyJustified
  exact (justified_spec _).2 (by decide)

prove_correct spotSkippedSourceRefused by
  velvet_vcgen [spotSkippedSourceRefused] with (expose_names; try finish)
  unfold Pure.spotSkippedSourceRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotUnreadRefused by
  velvet_vcgen [spotUnreadRefused] with (expose_names; try finish)
  unfold Pure.spotUnreadRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotIncompleteRefused by
  velvet_vcgen [spotIncompleteRefused] with (expose_names; try finish)
  unfold Pure.spotIncompleteRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotRefusalRefused by
  velvet_vcgen [spotRefusalRefused] with (expose_names; try finish)
  unfold Pure.spotRefusalRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotOtherKindRefused by
  velvet_vcgen [spotOtherKindRefused] with (expose_names; try finish)
  unfold Pure.spotOtherKindRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotUncoveredRefused by
  velvet_vcgen [spotUncoveredRefused] with (expose_names; try finish)
  unfold Pure.spotUncoveredRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotStrayRefused by
  velvet_vcgen [spotStrayRefused] with (expose_names; try finish)
  unfold Pure.spotStrayRefused
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotRepeatedEvidenceJustified by
  velvet_vcgen [spotRepeatedEvidenceJustified] with (expose_names; try finish)
  unfold Pure.spotRepeatedEvidenceJustified
  exact (justified_spec _).2 (by decide)

prove_correct spotCoveredCountsNone by
  velvet_vcgen [spotCoveredCountsNone] with (expose_names; try finish)
  unfold Pure.spotCoveredCountsNone
  simp only [decide_eq_true_eq]
  exact ((problemCount_spec _).2).2 (by decide)

prove_correct spotNoSourceCounts by
  velvet_vcgen [spotNoSourceCounts] with (expose_names; try finish)
  unfold Pure.spotNoSourceCounts
  simp only [decide_eq_true_eq]
  have nonneg := (problemCount_spec { sources := #[], empty := #[], obligations := #[], evidence := #[], refusals := #[], unread := #[], incomplete := #[] }).1
  have zero := (problemCount_spec { sources := #[], empty := #[], obligations := #[], evidence := #[], refusals := #[], unread := #[], incomplete := #[] }).2
  have ne : problemCount { sources := #[], empty := #[], obligations := #[], evidence := #[], refusals := #[], unread := #[], incomplete := #[] } ≠ 0 := by
    intro e
    have p := zero.1 e
    revert p
    decide
  omega
