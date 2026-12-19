/**
 * The marks and names every drawing of a plan shares, on plain values, proven with LemmaScript: each status's mark in
 * Unicode and in ASCII, and each milestone's short name. render.ts, metro.ts, flow.ts and mermaid.ts read them here, so
 * the checklist and every drawing mark and name a milestone alike.
 */

/**
 * A status's mark (render.ts's StepStatus): ✓ ● ○ ✗ in Unicode, and [x] [>] [ ] [!] in ASCII, for a terminal that
 * can't show those. The status is spelled out, not named StepStatus: lsc 0.6.19 writes an imported union after the
 * records that use it, so a unit whose records named it wouldn't build, and lsc reads a union spelled out as a string.
 */
//@ pure
export function statusMarkOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has a mark of its own, in Unicode and in ASCII
  //@ ensures status === "done" ==> \result === (ascii ? "[x]" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "[>]" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "[ ]" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "[!]" : "✗")
  if (status === "done") return ascii ? "[x]" : "✓";
  if (status === "now") return ascii ? "[>]" : "●";
  if (status === "to-do") return ascii ? "[ ]" : "○";
  return ascii ? "[!]" : "✗";
}

/** Milestone `index`'s short name, as the drawings' stations and the checklist's move-back rows say it; "" past the eighth. */
//@ pure
export function milestoneShortName(index: number): string {
  // Each of the eight milestones has its short name, in the order a plan goes through them
  //@ ensures \result === (index === 0 ? "intent" : index === 1 ? "contracts" : index === 2 ? "reviewers" : index === 3 ? "plan" : index === 4 ? "approval" : index === 5 ? "code+proof" : index === 6 ? "security" : index === 7 ? "ship" : "")
  if (index === 0) return "intent";
  if (index === 1) return "contracts";
  if (index === 2) return "reviewers";
  if (index === 3) return "plan";
  if (index === 4) return "approval";
  if (index === 5) return "code+proof";
  if (index === 6) return "security";
  if (index === 7) return "ship";
  return "";
}

/** Milestone `index`'s label, as the checklist's rows name it; "" past the eighth. */
//@ pure
export function milestoneLabel(index: number): string {
  // Each of the eight milestones has its label, in the order a plan goes through them
  //@ ensures \result === (index === 0 ? "What it should do, and how to check it" : index === 1 ? "Contracts written and checked" : index === 2 ? "Reviewers agree with the contracts" : index === 3 ? "Plan written for you to read" : index === 4 ? "You approve the plan" : index === 5 ? "Code and its proof" : index === 6 ? "Proof passes security testing" : index === 7 ? "Build and CI check the proof" : "")
  if (index === 0) return "What it should do, and how to check it";
  if (index === 1) return "Contracts written and checked";
  if (index === 2) return "Reviewers agree with the contracts";
  if (index === 3) return "Plan written for you to read";
  if (index === 4) return "You approve the plan";
  if (index === 5) return "Code and its proof";
  if (index === 6) return "Proof passes security testing";
  if (index === 7) return "Build and CI check the proof";
  return "";
}
