import «review-message.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotClarifying by
  velvet_vcgen [spotClarifying] with finish [Pure.spotClarifying]

prove_correct spotApproval by
  velvet_vcgen [spotApproval] with finish [Pure.spotApproval]
