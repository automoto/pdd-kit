import «pinned-download-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotPinRead by
  velvet_vcgen [spotPinRead] with finish [Pure.spotPinRead]

prove_correct spotUnreadNeverPin by
  velvet_vcgen [spotUnreadNeverPin] with finish [Pure.spotUnreadNeverPin]

prove_correct spotOtherSum by
  velvet_vcgen [spotOtherSum] with finish [Pure.spotOtherSum]

prove_correct spotCaseCounts by
  velvet_vcgen [spotCaseCounts] with finish [Pure.spotCaseCounts]

prove_correct spotJarDownload by
  velvet_vcgen [spotJarDownload] with finish [Pure.spotJarDownload]

prove_correct spotQuotedWords by
  velvet_vcgen [spotQuotedWords] with finish [Pure.spotQuotedWords]

prove_correct spotApalacheInstall by
  velvet_vcgen [spotApalacheInstall] with finish [Pure.spotApalacheInstall]

prove_correct spotJarInstall by
  velvet_vcgen [spotJarInstall] with finish [Pure.spotJarInstall]
