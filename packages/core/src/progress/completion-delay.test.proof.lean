import «completion-delay.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotWorking by
  velvet_vcgen [spotWorking] with finish [Pure.spotWorking]

prove_correct spotWaiting by
  velvet_vcgen [spotWaiting] with finish [Pure.spotWaiting]

prove_correct spotFailed by
  velvet_vcgen [spotFailed] with finish [Pure.spotFailed]

prove_correct spotStaleCompletion by
  velvet_vcgen [spotStaleCompletion] with finish [Pure.spotStaleCompletion]

prove_correct spotMissing by
  velvet_vcgen [spotMissing] with finish [Pure.spotMissing]

prove_correct spotFuture by
  velvet_vcgen [spotFuture] with finish [Pure.spotFuture]

prove_correct spotJustDone by
  velvet_vcgen [spotJustDone] with finish [Pure.spotJustDone]

prove_correct spotLastMillisecond by
  velvet_vcgen [spotLastMillisecond] with finish [Pure.spotLastMillisecond]

prove_correct spotExpired by
  velvet_vcgen [spotExpired] with finish [Pure.spotExpired]

prove_correct spotReopened by
  velvet_vcgen [spotReopened] with finish [Pure.spotReopened]
