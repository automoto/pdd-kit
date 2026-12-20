import «verifier-access-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotOfflineReuse by
  velvet_vcgen [spotOfflineReuse] with finish [Pure.spotOfflineReuse]

prove_correct spotOfflineMiss by
  velvet_vcgen [spotOfflineMiss] with finish [Pure.spotOfflineMiss]

prove_correct spotOnlineMiss by
  velvet_vcgen [spotOnlineMiss] with finish [Pure.spotOnlineMiss]

prove_correct spotPinnedSource by
  velvet_vcgen [spotPinnedSource] with finish [Pure.spotPinnedSource]

prove_correct spotIndependentSource by
  velvet_vcgen [spotIndependentSource] with finish [Pure.spotIndependentSource]

prove_correct spotOtherSource by
  velvet_vcgen [spotOtherSource] with finish [Pure.spotOtherSource]

prove_correct spotMissingSelector by
  velvet_vcgen [spotMissingSelector] with finish [Pure.spotMissingSelector]

prove_correct spotMissingCurl by
  velvet_vcgen [spotMissingCurl] with finish [Pure.spotMissingCurl]

prove_correct spotInvalidRequest by
  velvet_vcgen [spotInvalidRequest] with finish [Pure.spotInvalidRequest]

prove_correct spotPinnedTransfer by
  velvet_vcgen [spotPinnedTransfer] with finish [Pure.spotPinnedTransfer]

prove_correct spotIndependentTransfer by
  velvet_vcgen [spotIndependentTransfer] with finish [Pure.spotIndependentTransfer]

prove_correct spotCurlFailure by
  velvet_vcgen [spotCurlFailure] with finish [Pure.spotCurlFailure]

prove_correct spotMissingOutput by
  velvet_vcgen [spotMissingOutput] with finish [Pure.spotMissingOutput]

prove_correct spotMatchingArchive by
  velvet_vcgen [spotMatchingArchive] with finish [Pure.spotMatchingArchive]

prove_correct spotFailedArchive by
  velvet_vcgen [spotFailedArchive] with finish [Pure.spotFailedArchive]

prove_correct spotWrongDigest by
  velvet_vcgen [spotWrongDigest] with finish [Pure.spotWrongDigest]

prove_correct spotCompleteInstall by
  velvet_vcgen [spotCompleteInstall] with finish [Pure.spotCompleteInstall]

prove_correct spotMissingPart by
  velvet_vcgen [spotMissingPart] with finish [Pure.spotMissingPart]

prove_correct spotNoArchives by
  velvet_vcgen [spotNoArchives] with finish [Pure.spotNoArchives]

prove_correct spotIndependentInstall by
  velvet_vcgen [spotIndependentInstall] with finish [Pure.spotIndependentInstall]

prove_correct spotNotReady by
  velvet_vcgen [spotNotReady] with finish [Pure.spotNotReady]
