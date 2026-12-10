import «clamp.def»

set_option velvet.semantics.termination "total"

prove_correct clampToRange by
  velvet_vcgen [clampToRange] with finish [Pure.clampToRange]
