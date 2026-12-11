/**
 * The progress rules: the steps a verification run goes through, which step may follow which, how many tries a step
 * may take, and what each step is waiting on. Only rules: progress-record.ts reads and writes the record, evidence.ts
 * checks a step's evidence and render.ts words it. Each decision is step-rules.ts's, proved with LemmaScript; this file
 * gives the steps their types and names the milestones the checklist shows.
 */
import * as rules from "./step-rules.ts";

export const planSteps = ["plan.intent", "plan.backend", "plan.spec", "plan.check", "plan.review", "plan.write", "plan.intent-review", "plan.ready"] as const;
export const proveSteps = ["prove.implement", "prove.attack", "prove.repair"] as const;
export const resultSteps = ["proved", "blocked", "failed"] as const;
export const shipSteps = ["ship.build", "ship.ci", "ship.done"] as const;
export const setupSteps = ["setup.install", "setup.connect", "setup.ready"] as const;
export const quickSteps = ["quick.checking", "quick.done"] as const;

export type PlanStep = (typeof planSteps)[number] | "approved" | (typeof proveSteps)[number] | (typeof resultSteps)[number] | (typeof shipSteps)[number];
export type SetupStep = (typeof setupSteps)[number];
export type QuickStep = (typeof quickSteps)[number];
export type Step = PlanStep | SetupStep | QuickStep;

/** Who the run is waiting on at a step. Derived from the step, never claimed. */
export type WaitingOn = "agent" | "reviewers" | "attackers" | "you" | "tools" | "nobody";

/** The tries a step may take before the skills stop and ask the person: pdd-plan's reviewers and pdd-prove's attackers. */
export const tryCaps = { review: 5, attack: 10 } as const;
export type TryKind = keyof typeof tryCaps;

export const isPlanStep = (word: string): word is PlanStep => rules.isPlanStep(word);
export const isSetupStep = (word: string): word is SetupStep => rules.isSetupStep(word);
export const isQuickStep = (word: string): word is QuickStep => rules.isQuickStep(word);
export const isStep = (word: string): word is Step => rules.isStep(word);

/** The kind of try a step counts, if it counts one. */
export function tryKindOf(step: Step): TryKind | undefined {
  const kind = rules.tryKindOf(step);
  return kind === "review" || kind === "attack" ? kind : undefined;
}

/**
 * Why a plan can't move from `current` to `next`, or undefined when it can. Planning steps may follow any step, since
 * a contract can change at any time and changing it sends the plan back to planning, which needs approval again.
 */
export function transitionRefusal(current: PlanStep | undefined, next: PlanStep): string | undefined {
  return rules.transitionRefusal(current ?? "", next) || undefined;
}

/**
 * Why try `count` of `kind` can't follow `previous` tries, or undefined when it can. A try may start over at 1, repeat
 * the last one, or be the next one, up to the cap.
 */
export function tryRefusal(kind: TryKind, previous: number, count: number): string | undefined {
  // The rule reads safe whole numbers; a count that isn't one is refused as one below 1 is.
  if (!Number.isSafeInteger(count)) return `--try takes a whole number from 1, not ${count}`;
  return rules.tryRefusal(kind, previous, count) || undefined;
}

/** Who the run waits on at `step`. */
export function waitingOn(step: Step): WaitingOn {
  return rules.waitingOn(step) as WaitingOn;
}

/**
 * The milestones a plan's checklist shows, in order, and the steps each one covers. Eight, so the checklist with its
 * title and setup line stays within ten lines.
 */
export type Stage = "Plan" | "Prove" | "Ship";

export const milestones: readonly { label: string; stage: Stage; steps: readonly PlanStep[] }[] = [
  { label: "What it should do, and how to check it", stage: "Plan", steps: ["plan.intent", "plan.backend"] },
  { label: "Contracts written and checked", stage: "Plan", steps: ["plan.spec", "plan.check"] },
  { label: "Reviewers agree with the contracts", stage: "Plan", steps: ["plan.review"] },
  { label: "Plan written for you to read", stage: "Plan", steps: ["plan.write", "plan.intent-review"] },
  { label: "You approve the plan", stage: "Plan", steps: ["plan.ready", "approved"] },
  { label: "Code and its proof", stage: "Prove", steps: ["prove.implement"] },
  { label: "Proof survives attempts to break it", stage: "Prove", steps: ["prove.attack", "prove.repair", "proved", "blocked", "failed"] },
  { label: "Build and CI check the proof", stage: "Ship", steps: ["ship.build", "ship.ci", "ship.done"] },
];

export const stages: readonly Stage[] = ["Plan", "Prove", "Ship"];

/** The index of the milestone `step` belongs to: step-rules.ts's milestoneOf, which `milestones` above lists alike. */
export const milestoneOf = (step: PlanStep): number => rules.milestoneOf(step);

/** Whether the milestone holding `step` is finished once the plan reaches `step`. */
export function finishesMilestone(step: PlanStep): boolean {
  return rules.finishesMilestone(step);
}
