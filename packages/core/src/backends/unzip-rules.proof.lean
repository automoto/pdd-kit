import «unzip-rules.def»

set_option velvet.semantics.termination "total"

prove_correct findUnzipLines by
  velvet_vcgen [findUnzipLines] with (expose_names; try finish)
  all_goals simp [Pure.findUnzipLines]

prove_correct unzipLine by
  velvet_vcgen [unzipLine] with finish [Pure.unzipLine]
