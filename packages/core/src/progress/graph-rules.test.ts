import assert from "node:assert/strict";
import { test } from "node:test";
import { focusIndex, milestoneStatus, spotAllFiveMoves, spotAllowedMoveRedone, spotApprovedBackNoReview, spotApprovedBackToContracts, spotApprovedOnIntoProving, spotCodeEntryIsNotPlanning, spotEqualMilestonesNotLeft, spotEqualMilestonesNotRedone, spotFinishedLoopTries, spotFirstEntryNotRedone, spotFirstSameMove, spotFoldNotCounted, spotFoldOpen, spotFoldOpenShowsAll, spotFoldShut, spotFoldShutShowsThree, spotFourJumpsFoldToThirdMostRecent, spotGroupCountsSteps, spotJumpsLandingOnMilestone, spotJumpsLeavingMilestone, spotMoveFromSecurity, spotNoPlanNoPlanGroups, spotNoStaleAttacks, spotNoTries, spotOldestMoveFirst, spotOtherSourceMove, spotPlanAddsItsStages, spotQuickCheckShown, spotRefusedMoveNotRedone, spotRefusedReentryKeepsAttacks, spotRefusedReentryKeepsRepairs, spotRefusedReentryKeepsReviews, spotRepairsAfterLastPlanningEntry, spotRepairsWithoutPlanning, spotReviewersNewRound, spotReviewersOnTheirTry, spotReviewTryOnItsMilestone, spotRoundRepairs, spotSecondSameMove, spotSecurityFoldKey, spotSetupInstalling, spotSingleEntryNotLeft, spotStoppedGroup, spotStoppedOnBlocked, spotThreeJumpsDoNotFold, spotTriesAfterRestart, type MilestoneStatus } from "./graph-rules.ts";


// milestoneStatus's contract names only its parameters, so these spots hold through it alone.

// pdd_spot: Even the first milestone is to do when the plan has no recorded steps.
//@ ensures \result === "to-do"
export function spotUnstartedMilestone(): MilestoneStatus {
  const noStep = -1;
  return milestoneStatus(0, noStep, false, false);
}

// pdd_spot: The current milestone is done when it is both finished and stopped.
//@ ensures \result === "done"
export function spotFinishedBeatsStopped(): MilestoneStatus {
  return milestoneStatus(5, 5, true, true);
}

// pdd_spot: A stopped current milestone is marked stopped if it is unfinished.
//@ ensures \result === "stopped"
export function spotStoppedMilestone(): MilestoneStatus {
  return milestoneStatus(6, 6, false, true);
}

// pdd_spot: An unfinished current milestone that has not stopped is marked now.
//@ ensures \result === "now"
export function spotCurrentMilestone(): MilestoneStatus {
  return milestoneStatus(3, 3, false, false);
}

test("spotUnstartedMilestone", () => assert.equal(spotUnstartedMilestone(), "to-do"));
test("spotFinishedBeatsStopped", () => assert.equal(spotFinishedBeatsStopped(), "done"));
test("spotStoppedMilestone", () => assert.equal(spotStoppedMilestone(), "stopped"));
test("spotCurrentMilestone", () => assert.equal(spotCurrentMilestone(), "now"));
test("spotFirstEntryNotRedone", () => assert.equal(spotFirstEntryNotRedone(), 0));
test("spotEqualMilestonesNotRedone", () => assert.equal(spotEqualMilestonesNotRedone(), 0));
test("spotJumpsLandingOnMilestone", () => assert.equal(spotJumpsLandingOnMilestone(), 2));
test("spotSingleEntryNotLeft", () => assert.equal(spotSingleEntryNotLeft(), 0));
test("spotEqualMilestonesNotLeft", () => assert.equal(spotEqualMilestonesNotLeft(), 0));
test("spotJumpsLeavingMilestone", () => assert.equal(spotJumpsLeavingMilestone(), 1));
test("spotThreeJumpsDoNotFold", () => assert.equal(spotThreeJumpsDoNotFold(), 0));
test("spotFourJumpsFoldToThirdMostRecent", () => assert.equal(spotFourJumpsFoldToThirdMostRecent(), 4));
test("spotRepairsAfterLastPlanningEntry", () => assert.equal(spotRepairsAfterLastPlanningEntry(), 1));
test("spotRepairsWithoutPlanning", () => assert.equal(spotRepairsWithoutPlanning(), 2));
test("spotRefusedMoveNotRedone", () => assert.equal(spotRefusedMoveNotRedone(), 0));
test("spotAllowedMoveRedone", () => assert.equal(spotAllowedMoveRedone(), 1));
test("spotTriesAfterRestart", () => assert.equal(spotTriesAfterRestart(), 2));
test("spotNoTries", () => assert.equal(spotNoTries(), 0));

// pdd_refute: stopped_beats_finished
//@ skip
//@ ensures \result === "stopped"
export function refuteFinishedBeatsStopped(): MilestoneStatus {
  return milestoneStatus(5, 5, true, true);
}

// pdd_refute: redone_counts_jump_origins
//@ skip
//@ ensures \result === 1
export function refuteJumpsLandingOnMilestone(): number {
  return spotJumpsLandingOnMilestone();
}

// pdd_refute: left_counts_jump_landings
//@ skip
//@ ensures \result === 2
export function refuteJumpsLeavingMilestone(): number {
  return spotJumpsLeavingMilestone();
}

// pdd_refute: fold_starts_at_jump_origin
//@ skip
//@ ensures \result === 3
export function refuteFourJumpsFoldToThirdMostRecent(): number {
  return spotFourJumpsFoldToThirdMostRecent();
}

// pdd_refute: counts_repairs_after_first_planning_entry
//@ skip
//@ ensures \result === 2
export function refuteRepairsAfterLastPlanningEntry(): number {
  return spotRepairsAfterLastPlanningEntry();
}

// pdd_refute: refused_move_counts_as_redone
//@ skip
//@ ensures \result === 1
export function refuteRefusedMoveNotRedone(): number {
  return spotRefusedMoveNotRedone();
}

// pdd_refute: tries_count_the_longest_round
//@ skip
//@ ensures \result === 3
export function refuteTriesAfterRestart(): number {
  return spotTriesAfterRestart();
}
test("spotCodeEntryIsNotPlanning", () => assert.equal(spotCodeEntryIsNotPlanning(), 2));

// focusIndex's contract names only its parameters, so these spots hold through it alone.

// pdd_spot: A record with no plan focuses none, so no plan is drawn.
//@ ensures \result === -1
export function spotNoPlanNoFocus(): number {
  return focusIndex("", "", [], [], []);
}

// pdd_spot: A record with no plan focuses none even while a plan is the active entry.
//@ ensures \result === -1
export function spotActivePlanNoPlans(): number {
  return focusIndex("plan", "refunds", [], [], []);
}

// pdd_spot: With no active plan, the plan whose last step is latest is focused.
//@ ensures \result === 1
export function spotLatestPlanFocused(): number {
  return focusIndex("setup", "", ["ledger", "refunds", "payouts"], [1, 3, 2], [true, true, true]);
}

// pdd_spot: With no active plan and no plan moved, the first plan is focused.
//@ ensures \result === 0
export function spotFirstPlanFocused(): number {
  return focusIndex("", "", ["ledger", "refunds"], [0, 0], [false, false]);
}

// pdd_spot: An active plan that the record no longer holds focuses none.
//@ ensures \result === -1
export function spotActivePlanGone(): number {
  return focusIndex("plan", "gone", ["ledger", "refunds"], [1, 3], [true, true]);
}

// pdd_spot: Of two plans whose last steps are equally late, the first is focused.
//@ ensures \result === 1
export function spotTiedPlansFocusTheFirst(): number {
  return focusIndex("", "", ["ledger", "refunds", "payouts"], [5, 9, 9], [true, true, true]);
}

// pdd_spot: A plan with no step is never the one that moved last, whatever its rank.
//@ ensures \result === 1
export function spotUnmovedPlanNeverLatest(): number {
  return focusIndex("", "", ["ledger", "refunds", "payouts"], [99, 3, 3], [false, true, true]);
}

test("spotQuickCheckShown", () => assert.equal(spotQuickCheckShown(), 2));
test("spotNoStaleAttacks", () => assert.equal(spotNoStaleAttacks(), ""));
test("spotReviewersNewRound", () => assert.equal(spotReviewersNewRound(), ""));
test("spotReviewTryOnItsMilestone", () => assert.equal(spotReviewTryOnItsMilestone(), ""));
test("spotRoundRepairs", () => assert.equal(spotRoundRepairs(), 1));
test("spotStoppedOnBlocked", () => assert.equal(spotStoppedOnBlocked(), "blocked"));
test("spotFoldShut", () => assert.equal(spotFoldShut(), "2 earlier moves back"));
test("spotFoldShutShowsThree", () => assert.equal(spotFoldShutShowsThree(), 4));
test("spotFoldOpen", () => assert.equal(spotFoldOpen(), "fold the 2 earlier moves back"));
test("spotFoldOpenShowsAll", () => assert.equal(spotFoldOpenShowsAll(), 6));
test("spotFirstSameMove", () => assert.equal(spotFirstSameMove(), "jump:plan:refunds:2:plan.review>plan.spec@c#0"));
test("spotSecondSameMove", () => assert.equal(spotSecondSameMove(), "jump:plan:refunds:2:plan.review>plan.spec@c#1"));
test("spotOtherSourceMove", () => assert.equal(spotOtherSourceMove(), "jump:plan:refunds:2:plan.check>plan.spec@c#0"));
test("spotStoppedGroup", () => assert.equal(spotStoppedGroup(), "stopped"));
test("spotGroupCountsSteps", () => assert.equal(spotGroupCountsSteps(), 2));
test("spotTiedPlansFocusTheFirst", () => assert.equal(spotTiedPlansFocusTheFirst(), 1));
test("spotUnmovedPlanNeverLatest", () => assert.equal(spotUnmovedPlanNeverLatest(), 1));
test("spotApprovedBackToContracts", () => assert.equal(spotApprovedBackToContracts(), ""));
test("spotApprovedBackNoReview", () => assert.equal(spotApprovedBackNoReview(), ""));
test("spotApprovedOnIntoProving", () => assert.equal(spotApprovedOnIntoProving(), "2 tries"));
test("spotRefusedReentryKeepsReviews", () => assert.equal(spotRefusedReentryKeepsReviews(), "2 tries"));
test("spotRefusedReentryKeepsAttacks", () => assert.equal(spotRefusedReentryKeepsAttacks(), "2 tries"));
test("spotRefusedReentryKeepsRepairs", () => assert.equal(spotRefusedReentryKeepsRepairs(), 1));
test("spotAllFiveMoves", () => assert.equal(spotAllFiveMoves(), 5));
test("spotOldestMoveFirst", () => assert.equal(spotOldestMoveFirst(), 2));
test("spotMoveFromSecurity", () => assert.equal(spotMoveFromSecurity(), 6));
test("spotFoldNotCounted", () => assert.equal(spotFoldNotCounted(), 2));
test("spotSecurityFoldKey", () => assert.equal(spotSecurityFoldKey(), "fold:plan:refunds:6"));
test("spotNoPlanNoFocus", () => assert.equal(spotNoPlanNoFocus(), -1));
test("spotActivePlanNoPlans", () => assert.equal(spotActivePlanNoPlans(), -1));
test("spotLatestPlanFocused", () => assert.equal(spotLatestPlanFocused(), 1));
test("spotFirstPlanFocused", () => assert.equal(spotFirstPlanFocused(), 0));
test("spotActivePlanGone", () => assert.equal(spotActivePlanGone(), -1));
test("spotReviewersOnTheirTry", () => assert.equal(spotReviewersOnTheirTry(), "try 2 of 5"));
test("spotFinishedLoopTries", () => assert.equal(spotFinishedLoopTries(), "2 tries"));
test("spotSetupInstalling", () => assert.equal(spotSetupInstalling(), "Verus: installing it"));
test("spotNoPlanNoPlanGroups", () => assert.equal(spotNoPlanNoPlanGroups(), 1));
test("spotPlanAddsItsStages", () => assert.equal(spotPlanAddsItsStages(), 4));

// pdd_refute: latest_plan_loses_to_the_first
//@ skip
//@ ensures \result === 0
export function refuteLatestPlanFocused(): number {
  return focusIndex("setup", "", ["ledger", "refunds", "payouts"], [1, 3, 2], [true, true, true]);
}

// pdd_refute: missing_active_plan_falls_back_to_the_first
//@ skip
//@ ensures \result === 0
export function refuteActivePlanGone(): number {
  return focusIndex("plan", "gone", ["ledger", "refunds"], [1, 3], [true, true]);
}

// pdd_refute: reviewers_try_counts_attacks
//@ skip
//@ ensures \result === "try 0 of 10"
export function refuteReviewersOnTheirTry(): string {
  return spotReviewersOnTheirTry();
}

// pdd_refute: finished_loop_shows_its_first_try
//@ skip
//@ ensures \result === "1 try"
export function refuteFinishedLoopTries(): string {
  return spotFinishedLoopTries();
}

// pdd_refute: no_plan_still_draws_its_stages
//@ skip
//@ ensures \result === 4
export function refuteNoPlanNoPlanGroups(): number {
  return spotNoPlanNoPlanGroups();
}

// pdd_refute: unmoved_plans_focus_the_last
//@ skip
//@ ensures \result === 1
export function refuteFirstPlanFocused(): number {
  return focusIndex("", "", ["ledger", "refunds"], [0, 0], [false, false]);
}

// pdd_refute: active_plan_focuses_one_with_no_plans
//@ skip
//@ ensures \result === 0
export function refuteActivePlanNoPlans(): number {
  return focusIndex("plan", "refunds", [], [], []);
}

// pdd_refute: installing_setup_reads_as_set_up
//@ skip
//@ ensures \result === "Verus is set up"
export function refuteSetupInstalling(): string {
  return spotSetupInstalling();
}

// pdd_refute: plan_stages_replace_the_setup
//@ skip
//@ ensures \result === 3
export function refutePlanAddsItsStages(): number {
  return spotPlanAddsItsStages();
}

// pdd_refute: quick_check_still_draws_the_plan
//@ skip
//@ ensures \result === 4
export function refuteQuickCheckShown(): number {
  return spotQuickCheckShown();
}

// pdd_refute: stale_attacks_still_counted
//@ skip
//@ ensures \result === "2 tries"
export function refuteNoStaleAttacks(): string {
  return spotNoStaleAttacks();
}

// pdd_refute: reviewers_count_every_round
//@ skip
//@ ensures \result === "1 try"
export function refuteReviewersNewRound(): string {
  return spotReviewersNewRound();
}

// pdd_refute: review_try_on_any_milestone
//@ skip
//@ ensures \result === "try 3 of 5"
export function refuteReviewTryOnItsMilestone(): string {
  return spotReviewTryOnItsMilestone();
}

// pdd_refute: repairs_dropped_while_testing
//@ skip
//@ ensures \result === 0
export function refuteRoundRepairs(): number {
  return spotRoundRepairs();
}

// pdd_refute: blocked_stop_left_out
//@ skip
//@ ensures \result === ""
export function refuteStoppedOnBlocked(): string {
  return spotStoppedOnBlocked();
}

// pdd_refute: fold_counts_every_move
//@ skip
//@ ensures \result === "5 earlier moves back"
export function refuteFoldShut(): string {
  return spotFoldShut();
}

// pdd_refute: shut_fold_shows_every_move
//@ skip
//@ ensures \result === 6
export function refuteFoldShutShowsThree(): number {
  return spotFoldShutShowsThree();
}

// pdd_refute: open_fold_reads_as_shut
//@ skip
//@ ensures \result === "2 earlier moves back"
export function refuteFoldOpen(): string {
  return spotFoldOpen();
}

// pdd_refute: open_fold_shows_three
//@ skip
//@ ensures \result === 4
export function refuteFoldOpenShowsAll(): number {
  return spotFoldOpenShowsAll();
}

// pdd_refute: same_moves_share_a_key
//@ skip
//@ ensures \result === "jump:plan:refunds:2:plan.review>plan.spec@c#0"
export function refuteSecondSameMove(): string {
  return spotSecondSameMove();
}

// pdd_refute: source_step_left_out_of_the_count
//@ skip
//@ ensures \result === "jump:plan:refunds:2:plan.check>plan.spec@c#1"
export function refuteOtherSourceMove(): string {
  return spotOtherSourceMove();
}

// pdd_refute: done_beats_stopped
//@ skip
//@ ensures \result === "now"
export function refuteStoppedGroup(): MilestoneStatus {
  return spotStoppedGroup();
}

// pdd_refute: moves_back_counted_as_steps
//@ skip
//@ ensures \result === 3
export function refuteGroupCountsSteps(): number {
  return spotGroupCountsSteps();
}

// pdd_refute: ties_focus_the_last
//@ skip
//@ ensures \result === 2
export function refuteTiedPlansFocusTheFirst(): number {
  return focusIndex("", "", ["ledger", "refunds", "payouts"], [5, 9, 9], [true, true, true]);
}

// pdd_refute: unmoved_plan_ranks_as_latest
//@ skip
//@ ensures \result === 0
export function refuteUnmovedPlanNeverLatest(): number {
  return focusIndex("", "", ["ledger", "refunds", "payouts"], [99, 3, 3], [false, true, true]);
}

// pdd_refute: reviews_counted_across_approval
//@ skip
//@ ensures \result === "1 try"
export function refuteApprovedBackToContracts(): string {
  return spotApprovedBackToContracts();
}

// pdd_refute: old_review_round_shown_after_approval
//@ skip
//@ ensures \result === "2 tries"
export function refuteApprovedBackNoReview(): string {
  return spotApprovedBackNoReview();
}

// pdd_refute: approval_into_proving_restarts_reviews
//@ skip
//@ ensures \result === ""
export function refuteApprovedOnIntoProving(): string {
  return spotApprovedOnIntoProving();
}

// pdd_refute: refused_move_restarts_reviews
//@ skip
//@ ensures \result === ""
export function refuteRefusedReentryKeepsReviews(): string {
  return spotRefusedReentryKeepsReviews();
}

// pdd_refute: refused_move_restarts_security
//@ skip
//@ ensures \result === ""
export function refuteRefusedReentryKeepsAttacks(): string {
  return spotRefusedReentryKeepsAttacks();
}

// pdd_refute: refused_move_drops_repairs
//@ skip
//@ ensures \result === 0
export function refuteRefusedReentryKeepsRepairs(): number {
  return spotRefusedReentryKeepsRepairs();
}

// pdd_refute: chart_folds_moves_too
//@ skip
//@ ensures \result === 3
export function refuteAllFiveMoves(): number {
  return spotAllFiveMoves();
}

// pdd_refute: chart_starts_after_the_fold
//@ skip
//@ ensures \result === 6
export function refuteOldestMoveFirst(): number {
  return spotOldestMoveFirst();
}

// pdd_refute: refused_move_drawn
//@ skip
//@ ensures \result === -1
export function refuteMoveFromSecurity(): number {
  return spotMoveFromSecurity();
}

// pdd_refute: folds_counted_as_steps
//@ skip
//@ ensures \result === 3
export function refuteFoldNotCounted(): number {
  return spotFoldNotCounted();
}

// pdd_refute: security_fold_shares_the_reviewers_key
//@ skip
//@ ensures \result === "fold:plan:refunds:2"
export function refuteSecurityFoldKey(): string {
  return spotSecurityFoldKey();
}
