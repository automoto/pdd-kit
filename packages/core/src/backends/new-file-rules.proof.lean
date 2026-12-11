import «new-file-rules.def»

set_option velvet.semantics.termination "total"

prove_correct linkFailure by
  velvet_vcgen [linkFailure] with (expose_names)
  all_goals (simp only [Pure.linkFailure]; split_ifs <;> simp_all)
