import «file-link-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotPlanOpens by
  velvet_vcgen [spotPlanOpens] with finish [Pure.spotPlanOpens]

prove_correct spotScriptStaysPlain by
  velvet_vcgen [spotScriptStaysPlain] with finish [Pure.spotScriptStaysPlain]

prove_correct spotScriptInVsCode by
  velvet_vcgen [spotScriptInVsCode] with finish [Pure.spotScriptInVsCode]

prove_correct spotFolderOpens by
  velvet_vcgen [spotFolderOpens] with finish [Pure.spotFolderOpens]

prove_correct spotNoFolderInVsCode by
  velvet_vcgen [spotNoFolderInVsCode] with finish [Pure.spotNoFolderInVsCode]

prove_correct spotOutsideStaysPlain by
  velvet_vcgen [spotOutsideStaysPlain] with finish [Pure.spotOutsideStaysPlain]

prove_correct spotControlStaysPlain by
  velvet_vcgen [spotControlStaysPlain] with finish [Pure.spotControlStaysPlain]

prove_correct spotRemoteStaysPlain by
  velvet_vcgen [spotRemoteStaysPlain] with finish [Pure.spotRemoteStaysPlain]

prove_correct spotOffStaysPlain by
  velvet_vcgen [spotOffStaysPlain] with finish [Pure.spotOffStaysPlain]

prove_correct spotNoOpenerStaysPlain by
  velvet_vcgen [spotNoOpenerStaysPlain] with finish [Pure.spotNoOpenerStaysPlain]

prove_correct spotNoOpenerInVsCode by
  velvet_vcgen [spotNoOpenerInVsCode] with finish [Pure.spotNoOpenerInVsCode]
