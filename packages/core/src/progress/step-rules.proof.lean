import «step-rules.def»

set_option velvet.semantics.termination "total"
set_option maxRecDepth 100000

prove_correct isPlanningStep by
  velvet_vcgen [isPlanningStep] with finish

prove_correct isProvingStep by
  velvet_vcgen [isProvingStep] with finish

prove_correct isResultStep by
  velvet_vcgen [isResultStep] with finish

prove_correct isShippingStep by
  velvet_vcgen [isShippingStep] with finish

prove_correct isPlanStep by
  velvet_vcgen [isPlanStep] with finish

prove_correct isSetupStep by
  velvet_vcgen [isSetupStep] with finish

prove_correct isQuickStep by
  velvet_vcgen [isQuickStep] with finish

prove_correct isStep by
  velvet_vcgen [isStep] with (expose_names; try finish)
  all_goals (unfold Pure.isStep; simp)

prove_correct transitionRefusal by
  velvet_vcgen [transitionRefusal] with (expose_names; try finish)
  all_goals (unfold Pure.transitionRefusal; split_ifs <;> (try simp_all [Pure.isPlanningStep, Pure.isProvingStep, Pure.isResultStep, Pure.isShippingStep]))
  all_goals aesop

prove_correct tryKindOf by
  velvet_vcgen [tryKindOf] with (expose_names; try finish)
  all_goals (unfold Pure.tryKindOf; rfl)

prove_correct tryCap by
  velvet_vcgen [tryCap] with finish

prove_correct tryRefusal by
  velvet_vcgen [tryRefusal] with (expose_names; try finish)
  all_goals (unfold Pure.tryRefusal; split_ifs <;> simp_all [Pure.tryCap] <;> omega)

prove_correct waitingOn by
  velvet_vcgen [waitingOn] with (expose_names; try finish)
  all_goals (unfold Pure.waitingOn; rfl)

prove_correct milestoneOf by
  velvet_vcgen [milestoneOf] with (expose_names; try finish)
  all_goals (unfold Pure.milestoneOf; split_ifs <;> (try simp_all [Pure.isPlanningStep, Pure.isProvingStep, Pure.isResultStep, Pure.isShippingStep, Pure.isPlanStep]))
  all_goals aesop

prove_correct finishesMilestone by
  velvet_vcgen [finishesMilestone] with (expose_names; try finish)
  all_goals (unfold Pure.finishesMilestone; simp)

prove_correct planClaimRefusal by
  velvet_vcgen [planClaimRefusal] with (expose_names; try finish)
  all_goals
    unfold Pure.planClaimRefusal
    dsimp only
    generalize Pure.transitionRefusal current step = moved
    generalize Pure.tryKindOf step = kind
    generalize Pure.tryRefusal kind previousTries count = tried
    split_ifs <;> (try simp_all) <;> tauto

prove_correct setupClaimRefusal by
  velvet_vcgen [setupClaimRefusal] with (expose_names; try finish)
  all_goals (unfold Pure.setupClaimRefusal; split_ifs <;> simp_all)

prove_correct quickClaimRefusal by
  velvet_vcgen [quickClaimRefusal] with (expose_names; try finish)
  all_goals (unfold Pure.quickClaimRefusal; split_ifs <;> simp_all)

prove_correct triesAfter by
  velvet_vcgen [triesAfter] with (expose_names; try finish)
  all_goals (unfold Pure.triesAfter; simp)

prove_correct evidenceNeeded by
  velvet_vcgen [evidenceNeeded] with (expose_names; try finish)
  all_goals (unfold Pure.evidenceNeeded; split_ifs <;> simp_all)

prove_correct receiptProblem by
  velvet_vcgen [receiptProblem] with (expose_names; try finish)
  all_goals (unfold Pure.receiptProblem; split_ifs <;> simp_all)

prove_correct recordedWorktree by
  velvet_vcgen [recordedWorktree] with (expose_names; try finish)
  all_goals (unfold Pure.recordedWorktree; split_ifs <;> simp_all)

prove_correct covers by
  velvet_vcgen [covers] with (expose_names; try finish)
  all_goals (unfold Pure.covers; split_ifs <;> simp_all)

prove_correct spotProvingBeforeApproval by
  velvet_vcgen [spotProvingBeforeApproval] with (expose_names; try finish)
  all_goals decide

prove_correct spotApprovalFromReady by
  velvet_vcgen [spotApprovalFromReady] with (expose_names; try finish)
  all_goals decide

prove_correct spotApprovalElsewhere by
  velvet_vcgen [spotApprovalElsewhere] with (expose_names; try finish)
  all_goals decide

prove_correct spotPlanningAnytime by
  velvet_vcgen [spotPlanningAnytime] with (expose_names; try finish)
  all_goals decide

prove_correct spotResultAfterProving by
  velvet_vcgen [spotResultAfterProving] with (expose_names; try finish)
  all_goals decide

prove_correct spotShipBeforeProved by
  velvet_vcgen [spotShipBeforeProved] with (expose_names; try finish)
  all_goals decide

prove_correct spotShipAfterProved by
  velvet_vcgen [spotShipAfterProved] with (expose_names; try finish)
  all_goals decide

prove_correct spotReviewCap by
  velvet_vcgen [spotReviewCap] with (expose_names; try finish)
  all_goals decide

prove_correct spotAttackTenth by
  velvet_vcgen [spotAttackTenth] with (expose_names; try finish)
  all_goals decide

prove_correct spotAttackCap by
  velvet_vcgen [spotAttackCap] with (expose_names; try finish)
  all_goals decide

prove_correct spotTrySkips by
  velvet_vcgen [spotTrySkips] with (expose_names; try finish)
  all_goals decide

prove_correct spotTryRepeats by
  velvet_vcgen [spotTryRepeats] with (expose_names; try finish)
  all_goals decide

prove_correct spotTryStartsOver by
  velvet_vcgen [spotTryStartsOver] with (expose_names; try finish)
  all_goals decide

prove_correct spotTryZero by
  velvet_vcgen [spotTryZero] with (expose_names; try finish)
  all_goals decide

prove_correct spotWaitingOnYou by
  velvet_vcgen [spotWaitingOnYou] with (expose_names; try finish)
  all_goals decide

prove_correct spotWaitingOnReviewers by
  velvet_vcgen [spotWaitingOnReviewers] with (expose_names; try finish)
  all_goals decide

prove_correct spotWaitingOnAgent by
  velvet_vcgen [spotWaitingOnAgent] with (expose_names; try finish)
  all_goals decide

prove_correct spotWaitingOnAttackers by
  velvet_vcgen [spotWaitingOnAttackers] with (expose_names; try finish)
  all_goals decide

prove_correct spotWaitingOnTools by
  velvet_vcgen [spotWaitingOnTools] with (expose_names; try finish)
  all_goals decide

prove_correct spotWaitingOnNobody by
  velvet_vcgen [spotWaitingOnNobody] with (expose_names; try finish)
  all_goals decide

prove_correct spotApprovalFinishes by
  velvet_vcgen [spotApprovalFinishes] with (expose_names; try finish)
  all_goals decide

prove_correct spotBlockedFinishesNothing by
  velvet_vcgen [spotBlockedFinishesNothing] with (expose_names; try finish)
  all_goals decide

prove_correct spotMilestoneResult by
  velvet_vcgen [spotMilestoneResult] with (expose_names; try finish)
  all_goals decide

prove_correct spotMilestoneNotAStep by
  velvet_vcgen [spotMilestoneNotAStep] with (expose_names; try finish)
  all_goals decide

prove_correct spotClaimNeedsTry by
  velvet_vcgen [spotClaimNeedsTry] with (expose_names; try finish)
  all_goals decide

prove_correct spotClaimNoteForBlocked by
  velvet_vcgen [spotClaimNoteForBlocked] with (expose_names; try finish)
  all_goals decide

prove_correct spotClaimBadSlug by
  velvet_vcgen [spotClaimBadSlug] with (expose_names; try finish)
  all_goals decide

prove_correct spotClaimFits by
  velvet_vcgen [spotClaimFits] with (expose_names; try finish)
  all_goals decide

prove_correct spotSetupClaimTry by
  velvet_vcgen [spotSetupClaimTry] with (expose_names; try finish)
  all_goals decide

prove_correct spotQuickClaim by
  velvet_vcgen [spotQuickClaim] with (expose_names; try finish)
  all_goals decide

prove_correct spotEvidenceForProved by
  velvet_vcgen [spotEvidenceForProved] with (expose_names; try finish)
  all_goals decide

prove_correct spotEvidenceForApproved by
  velvet_vcgen [spotEvidenceForApproved] with (expose_names; try finish)
  all_goals decide

prove_correct spotEvidenceForSetupReady by
  velvet_vcgen [spotEvidenceForSetupReady] with (expose_names; try finish)
  all_goals decide

prove_correct spotReceiptStale by
  velvet_vcgen [spotReceiptStale] with (expose_names; try finish)
  all_goals decide

prove_correct spotReceiptFailed by
  velvet_vcgen [spotReceiptFailed] with (expose_names; try finish)
  all_goals decide

prove_correct spotReceiptPasses by
  velvet_vcgen [spotReceiptPasses] with (expose_names; try finish)
  all_goals decide

prove_correct spotIsStep by
  velvet_vcgen [spotIsStep] with (expose_names; try finish)
  all_goals decide

prove_correct spotNotAStep by
  velvet_vcgen [spotNotAStep] with (expose_names; try finish)
  all_goals decide

prove_correct spotTriesResetOnApproval by
  velvet_vcgen [spotTriesResetOnApproval] with (expose_names; try finish)
  all_goals decide

prove_correct spotTriesTakeTheTry by
  velvet_vcgen [spotTriesTakeTheTry] with (expose_names; try finish)
  all_goals decide

prove_correct spotTriesResetOnResult by
  velvet_vcgen [spotTriesResetOnResult] with (expose_names; try finish)
  all_goals decide

prove_correct spotReceiptUncovered by
  velvet_vcgen [spotReceiptUncovered] with (expose_names; try finish)
  all_goals decide

prove_correct spotFailedRunNoFingerprint by
  velvet_vcgen [spotFailedRunNoFingerprint] with (expose_names; try finish)
  all_goals decide

prove_correct spotPassingRunFingerprint by
  velvet_vcgen [spotPassingRunFingerprint] with (expose_names; try finish)
  all_goals decide

prove_correct spotFileCoversItself by
  velvet_vcgen [spotFileCoversItself] with (expose_names; try finish)
  all_goals decide

prove_correct spotFileCoversItsSpec by
  velvet_vcgen [spotFileCoversItsSpec] with (expose_names; try finish)
  all_goals decide

prove_correct spotFileMissesOther by
  velvet_vcgen [spotFileMissesOther] with (expose_names; try finish)
  all_goals decide

prove_correct spotFileMissesFolderLikeIt by
  velvet_vcgen [spotFileMissesFolderLikeIt] with (expose_names; try finish)
  all_goals decide

prove_correct spotFolderCoversFileIn by
  velvet_vcgen [spotFolderCoversFileIn] with (expose_names; try finish)
  all_goals decide

prove_correct spotFolderMissesSibling by
  velvet_vcgen [spotFolderMissesSibling] with (expose_names; try finish)
  all_goals decide

prove_correct spotTopCoversAll by
  velvet_vcgen [spotTopCoversAll] with (expose_names; try finish)
  all_goals decide
