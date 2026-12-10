import «pddKitRefuted.def»

set_option velvet.semantics.termination "total"

prove_correct clampAbove by
  velvet_vcgen [clampAbove] with finish [Pure.clampAbove]
