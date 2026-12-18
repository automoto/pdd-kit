import assert from "node:assert/strict";
import { test } from "node:test";

import {
  spotApprovalElsewhere,
  spotApprovalFinishes,
  spotApprovalFromReady,
  spotAttackCap,
  spotAttackTenth,
  spotBlockedFinishesNothing,
  spotClaimBadSlug,
  spotClaimFits,
  spotClaimNeedsTry,
  spotClaimNoteForBlocked,
  spotEvidenceForApproved,
  spotEvidenceForProved,
  spotEvidenceForSetupReady,
  spotFailedRunNoFingerprint,
  spotFileCoversItsSpec,
  spotFileCoversItself,
  spotFileMissesFolderLikeIt,
  spotFileMissesOther,
  spotFolderCoversFileIn,
  spotFolderMissesSibling,
  spotCrateRust,
  spotCrateOtherLanguage,
  spotNestedCrate,
  spotScopedRust,
  spotLeanModule,
  spotMatchingConfig,
  spotDifferentConfig,
  spotGateTrustKeepsReview,
  spotProofCurrent,
  spotProofChanged,
  spotProofUnreadable,
  spotCoverageTogether,
  spotCoverageGap,
  spotCoverageEmpty,
  spotTlcLeavesReview,
  spotReadyCounts,
  spotTrustLeavesReview,
  spotGateWrite,
  spotPlanBackend,
  spotWrongPlan,
  spotGatePlanCheck,
  spotGatePlanCheckKeepsProving,
  spotGateReadyOnce,
  spotGateShips,
  spotGateTrustBeforeApproval,
  spotGateTrustKeepsRepair,
  spotIsStep,
  spotMilestoneNotAStep,
  spotMilestoneResult,
  spotNotAStep,
  spotPassingRunFingerprint,
  spotPlanningAnytime,
  spotProvingBeforeApproval,
  spotQuickClaim,
  spotReceiptFailed,
  spotReceiptPasses,
  spotReceiptStale,
  spotReceiptUncovered,
  spotResultAfterProving,
  spotNeedsReview,
  spotRepairNeedsReview,
  spotReviewCap,
  spotSetupClaimTry,
  spotShipAfterProved,
  spotShipBeforeProved,
  spotTopCoversAll,
  spotTriesResetOnApproval,
  spotTriesResetOnResult,
  spotTriesTakeTheTry,
  spotTryRepeats,
  spotTrySkips,
  spotTryStartsOver,
  spotTryZero,
  spotWaitingOnAgent,
  spotWaitingOnAttackers,
  spotWaitingOnNobody,
  spotWaitingOnReviewers,
  spotWaitingOnTools,
  spotWaitingOnYou,
} from "./step-rules.ts";

// The spot functions sit in step-rules.ts, beside the helpers the contracts name: lsc writes an imported function's
// contract into this module without those helpers, so it can't build here. This module imports nothing else from it,
// so the only contracts lsc carries here are the spots', which take no parameters. Each refuted spot below claims a
// wrong answer from a spot function's proved contract, and must not prove. The Node test of the value domain is in
// test/progress-rules-domain.test.ts.

// pdd_refute: proving_before_approval
//@ skip
//@ ensures \result === ""
export function refuteProvingBeforeApproval(): string {
  return spotProvingBeforeApproval();
}

// pdd_refute: approval_without_ready
//@ skip
//@ ensures \result === ""
export function refuteApprovalWithoutReady(): string {
  return spotApprovalElsewhere();
}

// pdd_refute: skip_proof_review
//@ skip
//@ ensures \result === ""
export function refuteSkipReview(): string {
  return spotNeedsReview();
}

// pdd_refute: skip_review_after_repair
//@ skip
//@ ensures \result === ""
export function refuteSkipReviewAfterRepair(): string {
  return spotRepairNeedsReview();
}

// pdd_refute: ship_before_proved
//@ skip
//@ ensures \result === ""
export function refuteShipBeforeProved(): string {
  return spotShipBeforeProved();
}

// pdd_refute: sixth_review
//@ skip
//@ ensures \result === ""
export function refuteSixthReview(): string {
  return spotReviewCap();
}

// pdd_refute: eleventh_attack
//@ skip
//@ ensures \result === ""
export function refuteEleventhAttack(): string {
  return spotAttackCap();
}

// pdd_refute: try_skips
//@ skip
//@ ensures \result === ""
export function refuteTrySkips(): string {
  return spotTrySkips();
}

// pdd_refute: claim_without_try
//@ skip
//@ ensures \result === ""
export function refuteClaimWithoutTry(): string {
  return spotClaimNeedsTry();
}

// pdd_refute: stale_receipt_passes
//@ skip
//@ ensures \result === ""
export function refuteStaleReceiptPasses(): string {
  return spotReceiptStale();
}

// pdd_refute: tries_kept_on_approval
//@ skip
//@ ensures \result === 3
export function refuteTriesKeptOnApproval(): number {
  return spotTriesResetOnApproval();
}

// pdd_refute: not_a_step_counts
//@ skip
//@ ensures \result === true
export function refuteNotAStepCounts(): boolean {
  return spotNotAStep();
}

// pdd_refute: blocked_finishes
//@ skip
//@ ensures \result === true
export function refuteBlockedFinishes(): boolean {
  return spotBlockedFinishesNothing();
}

// pdd_refute: failed_run_fingerprinted
//@ skip
//@ ensures \result === "f00d"
export function refuteFailedRunFingerprinted(): string {
  return spotFailedRunNoFingerprint();
}

// pdd_refute: other_file_covered
//@ skip
//@ ensures \result === true
export function refuteOtherFileCovered(): boolean {
  return spotFileMissesOther();
}

// pdd_refute: uncovered_run_passes
//@ skip
//@ ensures \result === ""
export function refuteUncoveredRunPasses(): string {
  return spotReceiptUncovered();
}

// pdd_refute: plan_check_moves_proving_back
//@ skip
//@ ensures \result === "plan.check"
export function refutePlanCheckMovesProvingBack(): string {
  return spotGatePlanCheckKeepsProving();
}

// pdd_refute: trust_proves_before_approval
//@ skip
//@ ensures \result === "proved"
export function refuteTrustProvesBeforeApproval(): string {
  return spotGateTrustBeforeApproval();
}

// pdd_refute: trust_finishes_review
//@ skip
//@ ensures \result === "proved"
export function refuteTrustFinishesReview(): string {
  return spotGateTrustKeepsReview();
}

// pdd_refute: changed_proof_counts
//@ skip
//@ ensures \result === true
export function refuteProofChanged(): boolean {
  return spotProofChanged();
}

// pdd_refute: duplicate_checks_cover_a_gap
//@ skip
//@ ensures \result === true
export function refuteCoverageGap(): boolean {
  return spotCoverageGap();
}

// pdd_refute: trust_finishes_proof
//@ skip
//@ ensures \result === "trust"
export function refuteTrustFinishesProof(): string {
  return spotTrustLeavesReview();
}

// pdd_refute: writing_a_gate_counts
//@ skip
//@ ensures \result === "trust-gate"
export function refuteGateWrite(): string {
  return spotGateWrite();
}

// pdd_refute: check_matches_backend_not_slug
//@ skip
//@ ensures \result === true
export function refuteWrongPlan(): boolean {
  return spotWrongPlan();
}

// pdd_refute: crate_checks_typescript
//@ skip
//@ ensures \result === true
export function refuteCrateOtherLanguage(): boolean {
  return spotCrateOtherLanguage();
}

// pdd_refute: crate_checks_nested_package
//@ skip
//@ ensures \result === true
export function refuteNestedCrate(): boolean {
  return spotNestedCrate();
}

// pdd_refute: scoped_file_checks_sibling
//@ skip
//@ ensures \result === true
export function refuteScopedRust(): boolean {
  return spotScopedRust();
}

// pdd_refute: other_module_checks_full
//@ skip
//@ ensures \result === "model/Full.cfg"
export function refuteDifferentConfig(): string {
  return spotDifferentConfig();
}

test("spotProvingBeforeApproval", () => assert.equal(spotProvingBeforeApproval(), "proving starts only after the person approves the plan: record approved once they say to prove it"));
test("spotApprovalFromReady", () => assert.equal(spotApprovalFromReady(), ""));
test("spotApprovalElsewhere", () => assert.equal(spotApprovalElsewhere(), "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and start with Status: ready to prove"));
test("spotPlanningAnytime", () => assert.equal(spotPlanningAnytime(), ""));
test("spotNeedsReview", () => assert.equal(spotNeedsReview(), "record prove.attack --try N and finish both independent reviews in that round before recording proved"));
test("spotRepairNeedsReview", () => assert.equal(spotRepairNeedsReview(), "record prove.attack --try N and finish both independent reviews in that round before recording proved"));
test("spotResultAfterProving", () => assert.equal(spotResultAfterProving(), ""));
test("spotShipBeforeProved", () => assert.equal(spotShipBeforeProved(), "shipping follows a passing proof: record proved first"));
test("spotShipAfterProved", () => assert.equal(spotShipAfterProved(), ""));
test("spotReviewCap", () => assert.equal(spotReviewCap(), "reviewers get at most 5 tries, and this is try 6: stop and ask the person how to go on"));
test("spotAttackTenth", () => assert.equal(spotAttackTenth(), ""));
test("spotAttackCap", () => assert.equal(spotAttackCap(), "security testing gets at most 10 tries, and this is try 11: stop and ask the person how to go on"));
test("spotTrySkips", () => assert.equal(spotTrySkips(), "try 3 doesn't follow try 1: the next try is 2"));
test("spotTryRepeats", () => assert.equal(spotTryRepeats(), ""));
test("spotTryStartsOver", () => assert.equal(spotTryStartsOver(), ""));
test("spotTryZero", () => assert.equal(spotTryZero(), "--try takes a whole number from 1, not 0"));
test("spotWaitingOnYou", () => assert.equal(spotWaitingOnYou(), "you"));
test("spotWaitingOnReviewers", () => assert.equal(spotWaitingOnReviewers(), "reviewers"));
test("spotWaitingOnAgent", () => assert.equal(spotWaitingOnAgent(), "agent"));
test("spotMilestoneResult", () => assert.equal(spotMilestoneResult(), 6));
test("spotMilestoneNotAStep", () => assert.equal(spotMilestoneNotAStep(), -1));
test("spotClaimNeedsTry", () => assert.equal(spotClaimNeedsTry(), "plan.review counts tries: give the try with --try N"));
test("spotClaimNoteForBlocked", () => assert.equal(spotClaimNoteForBlocked(), "blocked says why: give the reason with --note TEXT"));
test("spotClaimBadSlug", () => assert.equal(spotClaimBadSlug(), "\"../refunds\" isn't an operation path: use the path under plans/ without .md"));
test("spotClaimFits", () => assert.equal(spotClaimFits(), ""));
test("spotSetupClaimTry", () => assert.equal(spotSetupClaimTry(), "setup.ready counts no tries, so it takes no --try"));
test("spotQuickClaim", () => assert.equal(spotQuickClaim(), ""));
test("spotEvidenceForProved", () => assert.equal(spotEvidenceForProved(), "proved"));
test("spotEvidenceForApproved", () => assert.equal(spotEvidenceForApproved(), ""));
test("spotEvidenceForSetupReady", () => assert.equal(spotEvidenceForSetupReady(), "setup-ready"));
test("spotReceiptStale", () => assert.equal(spotReceiptStale(), "stale"));
test("spotReceiptFailed", () => assert.equal(spotReceiptFailed(), "failed"));
test("spotReceiptPasses", () => assert.equal(spotReceiptPasses(), ""));
test("spotIsStep", () => assert.equal(spotIsStep(), true));
test("spotNotAStep", () => assert.equal(spotNotAStep(), false));
test("spotTriesResetOnApproval", () => assert.equal(spotTriesResetOnApproval(), 0));
test("spotTriesTakeTheTry", () => assert.equal(spotTriesTakeTheTry(), 4));
test("spotTriesResetOnResult", () => assert.equal(spotTriesResetOnResult(), 0));
test("spotWaitingOnAttackers", () => assert.equal(spotWaitingOnAttackers(), "attackers"));
test("spotWaitingOnTools", () => assert.equal(spotWaitingOnTools(), "tools"));
test("spotWaitingOnNobody", () => assert.equal(spotWaitingOnNobody(), "nobody"));
test("spotApprovalFinishes", () => assert.equal(spotApprovalFinishes(), true));
test("spotBlockedFinishesNothing", () => assert.equal(spotBlockedFinishesNothing(), false));
test("spotReceiptUncovered", () => assert.equal(spotReceiptUncovered(), "uncovered"));
test("spotFailedRunNoFingerprint", () => assert.equal(spotFailedRunNoFingerprint(), ""));
test("spotPassingRunFingerprint", () => assert.equal(spotPassingRunFingerprint(), "f00d"));
test("spotFileCoversItself", () => assert.equal(spotFileCoversItself(), true));
test("spotFileCoversItsSpec", () => assert.equal(spotFileCoversItsSpec(), true));
test("spotFileMissesOther", () => assert.equal(spotFileMissesOther(), false));
test("spotFileMissesFolderLikeIt", () => assert.equal(spotFileMissesFolderLikeIt(), false));
test("spotFolderCoversFileIn", () => assert.equal(spotFolderCoversFileIn(), true));
test("spotFolderMissesSibling", () => assert.equal(spotFolderMissesSibling(), false));
test("spotTopCoversAll", () => assert.equal(spotTopCoversAll(), true));
test("spotGatePlanCheck", () => assert.equal(spotGatePlanCheck(), "plan.check"));
test("spotGatePlanCheckKeepsProving", () => assert.equal(spotGatePlanCheckKeepsProving(), ""));
test("spotGateTrustKeepsRepair", () => assert.equal(spotGateTrustKeepsRepair(), ""));
test("spotGateTrustBeforeApproval", () => assert.equal(spotGateTrustBeforeApproval(), ""));
test("spotGateShips", () => assert.equal(spotGateShips(), "ship.done"));
test("spotGateReadyOnce", () => assert.equal(spotGateReadyOnce(), ""));
test("spotGateTrustKeepsReview", () => assert.equal(spotGateTrustKeepsReview(), ""));
test("spotProofCurrent", () => assert.equal(spotProofCurrent(), true));
test("spotProofChanged", () => assert.equal(spotProofChanged(), false));
test("spotProofUnreadable", () => assert.equal(spotProofUnreadable(), false));
test("spotCoverageTogether", () => assert.equal(spotCoverageTogether(), true));
test("spotCoverageGap", () => assert.equal(spotCoverageGap(), false));
test("spotCoverageEmpty", () => assert.equal(spotCoverageEmpty(), false));
test("spotTlcLeavesReview", () => assert.equal(spotTlcLeavesReview(), ""));
test("spotReadyCounts", () => assert.equal(spotReadyCounts(), "ready"));
test("spotTrustLeavesReview", () => assert.equal(spotTrustLeavesReview(), ""));
test("spotGateWrite", () => assert.equal(spotGateWrite(), ""));
test("spotPlanBackend", () => assert.equal(spotPlanBackend(), true));
test("spotWrongPlan", () => assert.equal(spotWrongPlan(), false));
test("spotCrateRust", () => assert.equal(spotCrateRust(), true));
test("spotCrateOtherLanguage", () => assert.equal(spotCrateOtherLanguage(), false));
test("spotNestedCrate", () => assert.equal(spotNestedCrate(), false));
test("spotScopedRust", () => assert.equal(spotScopedRust(), false));
test("spotLeanModule", () => assert.equal(spotLeanModule(), true));
test("spotMatchingConfig", () => assert.equal(spotMatchingConfig(), "model/Full.cfg"));
test("spotDifferentConfig", () => assert.equal(spotDifferentConfig(), ""));
