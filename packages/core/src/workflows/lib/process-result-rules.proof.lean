import «process-result-rules.def»

set_option velvet.semantics.termination "total"

prove_correct truncationNote by
  velvet_vcgen [truncationNote] with (expose_names; try finish)
  all_goals (unfold Pure.truncationNote; cases stdoutCut <;> cases stderrCut <;> simp [String.append_assoc])

prove_correct stderrExcerpt by
  velvet_vcgen [stderrExcerpt] with (expose_names; try finish)
  all_goals (unfold Pure.stderrExcerpt; split_ifs <;> simp_all [String.append_assoc])

prove_correct processFailure by
  velvet_vcgen [processFailure] with (expose_names; try finish)
  all_goals (unfold Pure.processFailure; split_ifs <;> simp_all [String.append_assoc])
