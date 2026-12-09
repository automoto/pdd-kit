import «null-file.def»

set_option velvet.semantics.termination "total"

prove_correct nullFile by
  velvet_vcgen [nullFile] with (expose_names)
  all_goals (simp only [Pure.nullFile]; split_ifs <;> simp_all)
