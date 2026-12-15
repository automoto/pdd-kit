import «completion-delay.def»

set_option velvet.semantics.termination "total"

prove_correct completionDelay by
  velvet_vcgen [completionDelay] with finish [Pure.completionDelay]
