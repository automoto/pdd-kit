import «review-message.def»

set_option velvet.semantics.termination "total"

prove_correct reviewMessage by
  velvet_vcgen [reviewMessage] with finish [Pure.reviewMessage]
