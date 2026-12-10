import «unzip-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotFinderHasTwoLines by
  velvet_vcgen [spotFinderHasTwoLines] with finish [Pure.spotFinderHasTwoLines]

prove_correct spotFinderLines by
  velvet_vcgen [spotFinderLines] with finish [Pure.spotFinderLines]

prove_correct spotVerusInstallLine by
  velvet_vcgen [spotVerusInstallLine] with finish [Pure.spotVerusInstallLine]

prove_correct spotLeanInstallLine by
  velvet_vcgen [spotLeanInstallLine] with finish [Pure.spotLeanInstallLine]
