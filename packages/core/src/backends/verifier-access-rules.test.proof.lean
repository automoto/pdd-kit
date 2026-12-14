import «verifier-access-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotOfflineReuse by
  velvet_vcgen [spotOfflineReuse] with finish [Pure.spotOfflineReuse]

prove_correct spotOfflineMiss by
  velvet_vcgen [spotOfflineMiss] with finish [Pure.spotOfflineMiss]

prove_correct spotOnlineMiss by
  velvet_vcgen [spotOnlineMiss] with finish [Pure.spotOnlineMiss]

prove_correct spotSignedSource by
  velvet_vcgen [spotSignedSource] with finish [Pure.spotSignedSource]

prove_correct spotIndependentSource by
  velvet_vcgen [spotIndependentSource] with finish [Pure.spotIndependentSource]

prove_correct spotOtherSource by
  velvet_vcgen [spotOtherSource] with finish [Pure.spotOtherSource]

prove_correct spotMissingSelector by
  velvet_vcgen [spotMissingSelector] with finish [Pure.spotMissingSelector]

prove_correct spotMissingSignIn by
  velvet_vcgen [spotMissingSignIn] with finish [Pure.spotMissingSignIn]

prove_correct spotAdmittedTransfer by
  velvet_vcgen [spotAdmittedTransfer] with finish [Pure.spotAdmittedTransfer]

prove_correct spotIndependentTransfer by
  velvet_vcgen [spotIndependentTransfer] with finish [Pure.spotIndependentTransfer]

prove_correct spotDeniedTransfer by
  velvet_vcgen [spotDeniedTransfer] with finish [Pure.spotDeniedTransfer]

prove_correct spotInterruptedTransfer by
  velvet_vcgen [spotInterruptedTransfer] with finish [Pure.spotInterruptedTransfer]

prove_correct spotApprovedArchive by
  velvet_vcgen [spotApprovedArchive] with finish [Pure.spotApprovedArchive]

prove_correct spotRefusedArchive by
  velvet_vcgen [spotRefusedArchive] with finish [Pure.spotRefusedArchive]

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
