import «ledger-rules.def»

set_option velvet.semantics.termination "total"

prove_correct hasMatch by
  velvet_vcgen [hasMatch] with (expose_names; try finish)

prove_correct unmatchedCount by
  velvet_vcgen [unmatchedCount] with (expose_names; try finish)
  · -- `facts[i]` has no match: the count grows past 0, and `m = i` is a fact with no match.
    constructor
    · intro h
      omega
    · intro h
      have matched : a = true := ensures_1.2 (h i (Nat.lt_succ_self i))
      simp [matched] at if_cond
  · -- `facts[i]` has a match: the count stays, and the facts before `i + 1` match exactly when those before `i` do.
    have matched : a = true := by simpa using if_cond
    have here := ensures_1.1 matched
    rw [invariant_3]
    constructor
    · intro h m hm
      rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
      · exact h m hlt
      · subst heq
        exact here
    · intro h m hm
      exact h m (Nat.lt_succ_of_lt hm)

prove_correct accountedFor by
  velvet_vcgen [accountedFor] with (expose_names; try finish)

prove_correct unaccountedCount by
  velvet_vcgen [unaccountedCount] with (expose_names; try finish)
  · -- `sources[i]` isn't accounted for: the count grows past 0, and `s = i` is a source not accounted for.
    constructor
    · intro h
      omega
    · intro h
      have accounted : a = true := ensures_1.2 (h i (Nat.lt_succ_self i))
      simp [accounted] at if_cond
  · -- `sources[i]` is accounted for: the count stays, and the sources before `i + 1` are accounted for exactly when
    -- those before `i` are.
    have accounted : a = true := by simpa using if_cond
    have here := ensures_1.1 accounted
    rw [invariant_3]
    constructor
    · intro h s hs
      rcases Nat.lt_succ_iff_lt_or_eq.mp hs with hlt | heq
      · exact h s hlt
      · subst heq
        exact here
    · intro h s hs
      exact h s (Nat.lt_succ_of_lt hs)

prove_correct problemCount by
  velvet_vcgen [problemCount] with (expose_names; try finish)

prove_correct justified by
  velvet_vcgen [justified] with (expose_names; try finish)
