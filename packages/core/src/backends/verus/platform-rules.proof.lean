import «platform-rules.def»

set_option velvet.semantics.termination "total"

prove_correct platformName by
  velvet_vcgen [platformName] with (expose_names)
  all_goals (cases musl <;> simp [Pure.platformName])

prove_correct buildFor by
  velvet_vcgen [buildFor] with (expose_names)
  all_goals (simp only [Pure.buildFor]; split_ifs <;> simp_all)

prove_correct rowFor by
  velvet_vcgen [rowFor] with (expose_names)
  all_goals (simp only [Pure.rowFor]; split_ifs <;> simp_all)

prove_correct platformLabel by
  velvet_vcgen [platformLabel] with (expose_names)
  all_goals (simp only [Pure.platformLabel]; split_ifs <;> simp_all)
