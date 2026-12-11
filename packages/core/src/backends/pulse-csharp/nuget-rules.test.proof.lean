import «nuget-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the contracts alone: the rules are opaque here. A refusal names the package or the pin the
-- contract rules out, and `decide` checks that nothing in the arrays given makes it acceptable.

prove_correct spotPinnedRestoreCopies by
  velvet_vcgen [spotPinnedRestoreCopies] with (expose_names; try finish)
  all_goals
    unfold Pure.spotPinnedRestoreCopies
    have h := copyAllowed_spec #["a/1", "b/2"] #["aa", "bb"] #["b/2", "a/1"] #[true, true] #["bb", "aa"] #[true, true] (by decide) (by decide)
    exact h.2.2 (by decide) (by decide)

prove_correct spotUnpinnedRefused by
  velvet_vcgen [spotUnpinnedRefused] with (expose_names; try finish)
  all_goals
    unfold Pure.spotUnpinnedRefused
    have h := copyAllowed_spec #["a/1"] #["aa"] #["a/1", "c/3"] #[true, true] #["aa", "cc"] #[true, true] (by decide) (by decide)
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.1 hc 1 (by decide)
    revert hm
    decide

prove_correct spotHashMismatchRefused by
  velvet_vcgen [spotHashMismatchRefused] with (expose_names; try finish)
  all_goals
    unfold Pure.spotHashMismatchRefused
    have h := copyAllowed_spec #["a/1"] #["aa"] #["a/1"] #[true] #["ab"] #[true] (by decide) (by decide)
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.1 hc 0 (by decide)
    revert hm
    decide

prove_correct spotUnreadNupkgRefused by
  velvet_vcgen [spotUnreadNupkgRefused] with (expose_names; try finish)
  all_goals
    unfold Pure.spotUnreadNupkgRefused
    have h := copyAllowed_spec #["a/1"] #["aa"] #["a/1"] #[false] #["aa"] #[true] (by decide) (by decide)
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.1 hc 0 (by decide)
    revert hm
    decide

prove_correct spotUnlicensedRefused by
  velvet_vcgen [spotUnlicensedRefused] with (expose_names; try finish)
  all_goals
    unfold Pure.spotUnlicensedRefused
    have h := copyAllowed_spec #["a/1"] #["aa"] #["a/1"] #[true] #["aa"] #[false] (by decide) (by decide)
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.1 hc 0 (by decide)
    revert hm
    decide

prove_correct spotPinNotRestoredRefused by
  velvet_vcgen [spotPinNotRestoredRefused] with (expose_names; try finish)
  all_goals
    unfold Pure.spotPinNotRestoredRefused
    have h := copyAllowed_spec #["a/1", "b/2"] #["aa", "bb"] #["a/1"] #[true] #["aa"] #[true] (by decide) (by decide)
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.2.1 hc 1 (by decide)
    revert hm
    decide

prove_correct spotNothingPinnedNothingRestored by
  velvet_vcgen [spotNothingPinnedNothingRestored] with (expose_names; try finish)
  all_goals
    unfold Pure.spotNothingPinnedNothingRestored
    have h := copyAllowed_spec #[] #[] #[] #[] #[] #[] (by decide) (by decide)
    exact h.2.2 (by decide) (by decide)

prove_correct spotOtherPinsHashRefused by
  velvet_vcgen [spotOtherPinsHashRefused] with (expose_names; try finish)
  all_goals
    unfold Pure.spotOtherPinsHashRefused
    have h := packageAccepted_spec #["a/1", "b/2"] #["aa", "bb"] "a/1" true "bb" true (by decide)
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.mp hc
    revert hm
    decide

prove_correct spotKeyPrefixIsNoKey by
  velvet_vcgen [spotKeyPrefixIsNoKey] with (expose_names; try finish)
  all_goals
    unfold Pure.spotKeyPrefixIsNoKey
    have h := hasKey_spec #["a/1", "b/2"] "a/10"
    rw [Bool.eq_false_iff]
    intro hc
    have hm := h.mp hc
    revert hm
    decide

prove_correct spotKeyFound by
  velvet_vcgen [spotKeyFound] with (expose_names; try finish)
  all_goals
    unfold Pure.spotKeyFound
    exact (hasKey_spec #["a/1", "b/2"] "b/2").mpr (by decide)
