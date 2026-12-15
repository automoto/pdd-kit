export function reviewMessage(step: "plan.intent-review" | "plan.ready", slug: string): string {
  // Intent review says “Clarifying your intent” and only the approval step asks you to approve the named plan
  //@ ensures step === "plan.intent-review" ==> \result === "Clarifying your intent"
  //@ ensures step === "plan.ready" ==> \result === "Waiting for you: approve the plan to start proving (.pdd-kit/plans/" + slug + "/plan.md)"
  if (step === "plan.intent-review") return "Clarifying your intent";
  return `Waiting for you: approve the plan to start proving (.pdd-kit/plans/${slug}/plan.md)`;
}
