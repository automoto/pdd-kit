import «ledger-record-rules.def»

set_option velvet.semantics.termination "total"

prove_correct withObligation by
  velvet_vcgen [withObligation] with (expose_names; try finish)
  all_goals (by_cases h : ledger.sources.contains fact.source <;> simp_all [Pure.withObligation])

prove_correct withEvidence by
  velvet_vcgen [withEvidence] with (expose_names; try finish)
  all_goals simp [Pure.withEvidence]

prove_correct withSource by
  velvet_vcgen [withSource] with (expose_names; try finish)
  all_goals (by_cases h : ledger.sources.contains name <;> simp_all [Pure.withSource])
  -- The name is new: it differs from every source before it, and the sources before it differ as they did.
  intro hd i j hij hj
  have hi : i < ledger.sources.size := by omega
  have left : (ledger.sources.push name)[i]! = ledger.sources[i]! := by
    rw [getElem!_pos (ledger.sources.push name) i (by simp; omega), getElem!_pos ledger.sources i hi]
    exact Array.getElem_push_lt hi
  rw [left]
  rcases Nat.lt_or_ge j ledger.sources.size with hlt | hge
  · rw [Array.getElem_push_lt hlt]
    exact hd i j hij hlt
  · have heq : j = ledger.sources.size := by omega
    subst heq
    rw [Array.getElem_push_eq]
    intro same
    apply h
    rw [← same, getElem!_pos ledger.sources i hi]
    exact Array.getElem_mem hi

prove_correct withNothingToCheck by
  velvet_vcgen [withNothingToCheck] with (expose_names; try finish)
  all_goals (by_cases h : ledger.sources.contains name <;> simp_all [Pure.withNothingToCheck])

prove_correct withRefusal by
  velvet_vcgen [withRefusal] with (expose_names; try finish)
  all_goals simp [Pure.withRefusal]

prove_correct withUnread by
  velvet_vcgen [withUnread] with (expose_names; try finish)
  all_goals simp [Pure.withUnread]

prove_correct withIncomplete by
  velvet_vcgen [withIncomplete] with (expose_names; try finish)
  all_goals simp [Pure.withIncomplete]
