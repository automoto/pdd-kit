import «verifier-access-rules.def»

set_option velvet.semantics.termination "total"

prove_correct installAction by
  velvet_vcgen [installAction] with finish [Pure.installAction]

prove_correct archiveRoute by
  velvet_vcgen [archiveRoute] with finish [Pure.archiveRoute]

prove_correct verifierRequest by
  velvet_vcgen [verifierRequest] with finish [Pure.verifierRequest]

prove_correct verifierTransfer by
  velvet_vcgen [verifierTransfer] with finish [Pure.verifierTransfer]

prove_correct archiveAction by
  velvet_vcgen [archiveAction] with finish [Pure.archiveAction]

prove_correct publishInstall by
  velvet_vcgen [publishInstall] with finish [Pure.publishInstall]

theorem verifierUnpack_iff (requestedTools pinnedSource curlAvailable archiveWritten exitZero digestMatches : Bool) :
    Pure.archiveAction (Pure.verifierTransfer (Pure.verifierRequest (Pure.archiveRoute requestedTools pinnedSource)
      curlAvailable) archiveWritten exitZero) digestMatches = "unpack" ↔
    requestedTools ∧ pinnedSource ∧ curlAvailable ∧ archiveWritten ∧ exitZero ∧ digestMatches := by
  grind [Pure.archiveRoute, Pure.verifierRequest, Pure.verifierTransfer, Pure.archiveAction]
