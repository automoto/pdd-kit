import «process-group-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isSafeGroupId by
  velvet_vcgen [isSafeGroupId] with (expose_names; try finish)
  all_goals
    cases ownGroup <;> simp only [Pure.isSafeGroupId] <;> grind
