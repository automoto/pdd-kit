import { join } from "node:path";

import { evidenceRefusal, planFolder } from "./evidence.ts";
import { applyClaim, changeProgress, claimRefusal, keepsProgress, readProgress, readProjectFile, type ProgressRecord, type StepClaim, type StepTarget } from "./progress-record.ts";
import { isStep } from "./progress-rules.ts";
import { gateStep, planGate } from "./step-rules.ts";

/**
 * `record` with `claim` applied at time `at`, or why it is refused: the claim's rules first, then its evidence in the
 * project at `root`. Every step enters the record this way, whether a skill claims it or a gate's run does.
 */
export async function withClaim(root: string, record: ProgressRecord, claim: StepClaim, at: string, signal?: AbortSignal): Promise<ProgressRecord | { refused: string }> {
  const refused = claimRefusal(record, claim) ?? await evidenceRefusal(root, record, claim, signal);
  return refused === undefined ? applyClaim(record, claim, at) : { refused };
}

/** A gate's passing run: a plan's check, or a backend's trust account (TLC for TLA+), trust gate check or ready check. */
export type GateRun = { gate: "plan check"; slug: string; text: string } | { gate: "trust" | "trust-gate" | "ready"; backend: string };

/** A claim that `target` reached `step`, when gateStep gave one: none for "". */
const claimOf = (target: StepTarget, step: string): StepClaim[] => isStep(step) ? [{ target, step }] : [];

/**
 * The steps `run` claims in `record`: plan check's for its plan, `ready`'s for its backend's setup, and the others' for
 * each plan the backend proves. A claim is made only where step-rules.ts's gateStep gives a step.
 */
function gateClaims(record: ProgressRecord, run: GateRun): StepClaim[] {
  if (run.gate === "ready") return claimOf({ kind: "setup", backend: run.backend }, gateStep(run.gate, record.setup.find(entry => entry.backend === run.backend)?.step ?? ""));
  const subject = run.gate === "plan check" ? run.slug : run.backend;
  const plans = record.plans.filter(plan => planGate(run.gate, subject, plan.slug, plan.backends));
  return plans.flatMap(plan => claimOf({ kind: "plan", slug: plan.slug }, gateStep(run.gate, plan.step ?? "")));
}

/**
 * Records the steps a gate's passing run shows, in the project at `root`, as a skill would with `pdd-kit tool progress
 * record`: each claim must pass its rules and its evidence, and is left out when it doesn't. It does nothing when the
 * project keeps no record, or no plan or setup is at a step the gate moves on. It writes the record only when a step is
 * recorded, and throws only when the record can't be read or written.
 */
export async function recordGateSteps(root: string, run: GateRun, signal?: AbortSignal): Promise<void> {
  if (!await keepsProgress(root) || gateClaims(await readProgress(root), run).length === 0) return;
  const at = new Date().toISOString();
  await changeProgress(root, async current => {
    if (run.gate === "plan check") {
      const text = await readProjectFile(root, join(planFolder(root, run.slug), "plan.md")).catch(() => undefined);
      if (text !== run.text) return { refused: "the project's plan is not the plan that passed" };
    }
    let record = current;
    for (const claim of gateClaims(current, run)) {
      const next = await withClaim(root, record, claim, at, signal);
      if (!("refused" in next)) record = next;
    }
    if (record === current) return { refused: "no step the gate shows" };
    if (run.gate === "ready" && current.active?.kind === "plan") record.active = current.active;
    return record;
  });
}
