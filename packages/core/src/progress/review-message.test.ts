import assert from "node:assert/strict";
import { test } from "node:test";

import { reviewMessage } from "./review-message.ts";

// pdd_spot: Answering a question doesn't ask for approval.
//@ ensures \result === "Clarifying your intent"
export function spotClarifying(): string {
  return reviewMessage("plan.intent-review", "store");
}

// pdd_spot: Approval links to the plan being reviewed.
//@ ensures \result === "Waiting for you: approve the plan to start proving (.pdd-kit/plans/refunds/plan.md)"
export function spotApproval(): string {
  return reviewMessage("plan.ready", "refunds");
}

// pdd_refute: waiting_between_questions
//@ skip
//@ ensures \result === "Waiting for you: does the plan say what you meant?"
export function refuteWaiting(): string {
  return reviewMessage("plan.intent-review", "store");
}

test("only approval asks for action and names the plan", () => {
  assert.equal(spotClarifying(), "Clarifying your intent");
  assert.equal(spotApproval(), "Waiting for you: approve the plan to start proving (.pdd-kit/plans/refunds/plan.md)");
});
