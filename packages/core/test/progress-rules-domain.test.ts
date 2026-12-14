import assert from "node:assert/strict";
import { test } from "node:test";

import { milestones, planSteps, proveSteps, quickSteps, resultSteps, setupSteps, shipSteps, tryCaps } from "../src/progress/progress-rules.ts";
import * as rules from "../src/progress/step-rules.ts";

/**
 * progress-rules.ts and progress-record.ts decided these inline before step-rules.ts decided them. These tests check that
 * progress-rules.ts's lists of steps, milestones and caps are the ones the rules decide by, and run each earlier inline
 * decision beside its rule on every step and many others, expecting the same answer every time.
 */

const planStepWords: readonly string[] = [...planSteps, "approved", ...proveSteps, ...resultSteps, ...shipSteps];
const stepWords: readonly string[] = [...planStepWords, ...setupSteps, ...quickSteps];
/** Every step, and words near them that are none: another case, a missing part, a space, and the empty word. */
const words: readonly string[] = [...stepWords, "", "plan", "plan.", "Plan.intent", "plan.intent ", "plan.done", "approve", "prove", "ship", "setup.ready.", "quick", "proved\n", "é"];

test("progress-rules.ts's lists of steps, milestones and caps are the ones step-rules.ts decides by", () => {
  for (const word of words) {
    assert.equal(rules.isPlanningStep(word), (planSteps as readonly string[]).includes(word), word);
    assert.equal(rules.isProvingStep(word), (proveSteps as readonly string[]).includes(word), word);
    assert.equal(rules.isResultStep(word), (resultSteps as readonly string[]).includes(word), word);
    assert.equal(rules.isShippingStep(word), (shipSteps as readonly string[]).includes(word), word);
    assert.equal(rules.isPlanStep(word), planStepWords.includes(word), word);
    assert.equal(rules.isSetupStep(word), (setupSteps as readonly string[]).includes(word), word);
    assert.equal(rules.isQuickStep(word), (quickSteps as readonly string[]).includes(word), word);
    assert.equal(rules.isStep(word), stepWords.includes(word), word);
    assert.equal(rules.milestoneOf(word), milestones.findIndex(milestone => (milestone.steps as readonly string[]).includes(word)), word);
  }
  assert.deepEqual([rules.tryCap("review"), rules.tryCap("attack")], [tryCaps.review, tryCaps.attack]);
});

// The earlier inline decisions, as they were.
const inPlanning = (step: string | undefined) => step !== undefined && (planSteps as readonly string[]).includes(step);
const inProving = (step: string | undefined) => step !== undefined && (proveSteps as readonly string[]).includes(step);
const inShipping = (step: string | undefined) => step !== undefined && (shipSteps as readonly string[]).includes(step);
const isResult = (step: string | undefined) => step !== undefined && (resultSteps as readonly string[]).includes(step);

function earlierTransition(current: string | undefined, next: string): string | undefined {
  if (inPlanning(next)) return undefined;
  if (next === "approved") {
    return current === "plan.ready" ? undefined
      : `the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and decisions.md to say Status: ready to prove`;
  }
  if (inProving(next)) {
    return current === "approved" || inProving(current) ? undefined
      : `proving starts only after the person approves the plan: record approved once they say to prove it`;
  }
  if (isResult(next)) {
    return inProving(current) ? undefined : `a proof's result follows proving: record prove.implement first`;
  }
  if (inShipping(next)) {
    return current === "proved" || inShipping(current) ? undefined : `shipping follows a passing proof: record proved first`;
  }
  return `pdd-kit has no step ${next}`;
}

function earlierTry(kind: "review" | "attack", previous: number, count: number): string | undefined {
  const cap = tryCaps[kind];
  if (!Number.isInteger(count) || count < 1) return `--try takes a whole number from 1, not ${count}`;
  if (count > cap) return `${kind === "review" ? "reviewers get" : "security testing gets"} at most ${cap} tries, and this is try ${count}: stop and ask the person how to go on`;
  if (count !== 1 && count !== previous && count !== previous + 1) return `try ${count} doesn't follow try ${previous}: the next try is ${previous + 1}`;
  return undefined;
}

function earlierWaiting(step: string): string {
  switch (step) {
    case "plan.review": return "reviewers";
    case "prove.attack": return "attackers";
    case "plan.intent-review":
    case "plan.ready":
    case "blocked":
    case "failed": return "you";
    case "setup.install": return "tools";
    case "ship.done":
    case "quick.done": return "nobody";
    default: return "agent";
  }
}

const earlierKind = (step: string) => step === "plan.review" ? "review" as const : step === "prove.attack" ? "attack" as const : undefined;

test("which step may follow which, the tries, who the run waits on and what finishes a milestone are as the inline code decided, for every pair of steps", () => {
  for (const current of [undefined, ...words]) for (const next of words) {
    assert.equal(rules.transitionRefusal(current ?? "", next) || undefined, earlierTransition(current, next), JSON.stringify([current, next]));
  }
  for (const kind of ["review", "attack"] as const) for (let previous = 0; previous <= 12; previous++) for (let count = -2; count <= 13; count++) {
    assert.equal(rules.tryRefusal(kind, previous, count) || undefined, earlierTry(kind, previous, count), JSON.stringify([kind, previous, count]));
  }
  for (const word of words) {
    assert.equal(rules.waitingOn(word), earlierWaiting(word), word);
    assert.equal(rules.tryKindOf(word) || undefined, earlierKind(word), word);
    assert.equal(rules.finishesMilestone(word), word === "approved" || word === "proved" || word === "ship.done", word);
  }
});

/** The earlier claimRefusal for a plan, on the facts the rule takes. */
function earlierPlanClaim(slugOk: boolean, slug: string, step: string, current: string | undefined, tries: { review: number; attack: number }, count: number | undefined, backend: boolean, note: string | undefined): string | undefined {
  if (!slugOk) return `"${slug}" isn't a plan's slug: it names the plan's folder under .pdd-kit/plans, in lowercase letters, digits and dashes`;
  if (!planStepWords.includes(step)) return (setupSteps as readonly string[]).includes(step) ? `${step} belongs to a backend's setup: record it with --setup BACKEND` : `${step} belongs to inline work: record it with --quick`;
  const refused = earlierTransition(current, step);
  if (refused !== undefined) return refused;
  const kind = earlierKind(step);
  if (kind !== undefined) {
    if (count === undefined) return `${step} counts tries: give the try with --try N`;
    const tried = earlierTry(kind, tries[kind], count);
    if (tried !== undefined) return tried;
  } else if (count !== undefined) return `${step} counts no tries, so it takes no --try`;
  if (step === "plan.backend" && !backend) return `plan.backend names the backend the plan chose: give it with --backend BACKEND`;
  if ((step === "blocked" || step === "failed") && !note?.trim()) return `${step} says why: give the reason with --note TEXT`;
  return undefined;
}

test("a claim fits, and its tries move, as the inline code decided, for every step a claim can name", () => {
  const currents = [undefined, "plan.check", "plan.review", "plan.ready", "approved", "prove.implement", "prove.attack", "proved", "ship.build", "failed"];
  for (const step of words) for (const current of currents) for (const count of [undefined, 0, 1, 2, 3, 6, 11]) for (const backend of [false, true]) for (const note of [undefined, "", "  ", "why"]) {
    const tries = { review: 2, attack: 3 };
    const kind = earlierKind(step);
    const ruled = rules.planClaimRefusal(true, "refunds", step, current ?? "", kind === undefined ? 0 : tries[kind], count !== undefined, count ?? 0, backend, Boolean(note?.trim()));
    assert.equal(ruled || undefined, earlierPlanClaim(true, "refunds", step, current, tries, count, backend, note), JSON.stringify([step, current, count, backend, note]));
  }
  assert.equal(rules.planClaimRefusal(false, "Refunds", "plan.intent", "", 0, false, 0, false, false), earlierPlanClaim(false, "Refunds", "plan.intent", undefined, { review: 0, attack: 0 }, undefined, false, undefined));
  for (const step of words) for (const tried of [false, true]) {
    const earlierSetup = !(setupSteps as readonly string[]).includes(step) ? `a backend's setup records only ${["setup.install", "setup.connect", "setup.ready"].join(", ")}, not ${step}` : tried ? `${step} counts no tries, so it takes no --try` : undefined;
    assert.equal(rules.setupClaimRefusal(step, tried) || undefined, earlierSetup, step);
    const earlierQuick = !(quickSteps as readonly string[]).includes(step) ? `inline work records only quick.checking and quick.done, not ${step}` : tried ? `${step} counts no tries, so it takes no --try` : undefined;
    assert.equal(rules.quickClaimRefusal(step, tried) || undefined, earlierQuick, step);
  }
  // applyClaim's tries: the claim's try to its kind, approval resets reviews, a result resets attacks.
  for (const step of planStepWords) for (const count of [undefined, 1, 4]) for (const [review, attack] of [[0, 0], [3, 7], [5, 10]] as [number, number][]) {
    const tries = { review, attack };
    const kind = earlierKind(step);
    if (kind !== undefined && count !== undefined) tries[kind] = count;
    if (step === "approved") tries.review = 0;
    if (step === "proved" || step === "blocked" || step === "failed") tries.attack = 0;
    assert.deepEqual(rules.triesAfter(step, count !== undefined, count ?? 0, review, attack), tries, JSON.stringify([step, count, review, attack]));
  }
});

test("each step's evidence, and what a recorded run shows, are as evidence.ts decided", () => {
  for (const target of ["plan", "setup", "quick"]) for (const step of words) {
    const earlier = target === "setup" ? (step === "setup.ready" ? "setup-ready" : "") : target !== "plan" ? "" : step === "plan.ready" ? "plan-ready" : step === "proved" ? "proved" : step === "ship.done" ? "shipped" : "";
    assert.equal(rules.evidenceNeeded(target, step), earlier, JSON.stringify([target, step]));
  }
  // A run that covers what the plan proves reads as evidence.ts read it; one that doesn't is uncovered once it passes.
  for (const found of [false, true]) for (const exitCode of [0, 1, 2, -1, 255]) for (const sameFiles of [false, true]) for (const covered of [true, false]) {
    const earlier = !found ? "none" : exitCode !== 0 ? "failed" : !sameFiles ? "stale" : "";
    assert.equal(rules.receiptProblem(found, exitCode, sameFiles, covered), earlier === "" && !covered ? "uncovered" : earlier);
  }
});

test("a receipt records the files' fingerprint only for a run that passed", () => {
  for (const exitCode of [0, 1, 2, -1, 125, 255]) for (const worktree of ["", "f00d", "0".repeat(64)]) {
    assert.equal(rules.recordedWorktree(exitCode, worktree), exitCode === 0 ? worktree : "", JSON.stringify([exitCode, worktree]));
  }
});

test("a target covers a file the plan proves as the file itself, a folder holding it, or a file it shares a name with up to a dot", () => {
  // The stem as receipts give it: the target's path without its last extension, "" for a name with none.
  const stemOf = (path: string) => /^(.*\/)?([^/]+)\.[^./]+$/.exec(path)?.slice(1).join("") ?? "";
  const paths = ["", "a.ts", "a.spec.lean", "a.test.ts", "ab.ts", "a", "a.d/b.ts", "src/a.ts", "src/a.spec.lean", "src/ab.ts", "src/a/b.ts", "src/a.d/b.ts", "src", "src/", "srcx/a.ts", "x/src/a.ts", ".a", "src/.a.ts", "é.ts", "é.spec.lean"];
  for (const target of paths) for (const folder of [false, true]) for (const unit of paths.filter(path => path !== "")) {
    const inFolder = folder && (target === "" || unit.startsWith(`${target}/`));
    const stem = folder ? "" : stemOf(target);
    const beside = !folder && stem !== "" && unit.startsWith(`${stem}.`) && !unit.slice(stem.length + 1).includes("/");
    assert.equal(rules.covers(target, folder, stem, unit), unit === target || inFolder || beside, JSON.stringify([target, folder, unit]));
  }
});

test("only the project's successful backend checks can trigger progress, with receipts for proof and setup", () => {
  for (const [backend, tool, args, gate] of [
    ["tla", "tlc", ["Safety.tla"], "trust"], ["tla", "trust", [], ""], ["verus", "tlc", [], ""],
    ["lemmascript", "trust", ["src/a.ts"], "trust"], ["pulse-c", "ready", [], "ready"],
    ["verus", "trust-gate", ["--check"], "trust-gate"], ["verus", "trust-gate", ["--check-only"], ""], ["verus", "report", [], ""],
  ] as const) {
    assert.equal(rules.backendGate(backend, tool, args, 0, true, true), gate);
    assert.equal(rules.backendGate(backend, tool, args, 0, false, true), "");
    assert.equal(rules.backendGate(backend, tool, args, 0, true, false), gate === "trust-gate" ? gate : "");
    for (const failed of [-1, 1, 2, 125, 255]) assert.equal(rules.backendGate(backend, tool, args, failed, true, true), "");
  }
});

test("a plan check matches the slug and a backend check matches its membership, even for colliding names", () => {
  const names = ["verus", "tla"];
  assert.equal(rules.planGate("plan check", "verus", "refunds", names), false);
  assert.equal(rules.planGate("plan check", "refunds", "refunds", names), true);
  for (const gate of ["trust", "trust-gate"]) {
    assert.equal(rules.planGate(gate, "verus", "verus", ["tla"]), false);
    assert.equal(rules.planGate(gate, "tla", "refunds", names), true);
  }
  assert.equal(rules.planGate("ready", "verus", "verus", names), false);
});

test("a gate's passing run records only its own step, from the steps before it in its stage, and never moves a plan back, for every step", () => {
  const gates = { "plan check": ["plan.intent", "plan.backend", "plan.spec"], trust: [...proveSteps], "trust-gate": ["ship.build", "ship.ci"] } as const;
  const stepOf = { "plan check": "plan.check", trust: "proved", "trust-gate": "ship.done" } as const;
  for (const current of words) {
    for (const gate of Object.keys(gates) as (keyof typeof gates)[]) {
      const step = rules.gateStep(gate, current);
      assert.equal(step, (gates[gate] as readonly string[]).includes(current) ? stepOf[gate] : "", `${gate} at ${JSON.stringify(current)}`);
      if (step === "") continue;
      assert.equal(rules.transitionRefusal(current, step), "", `${gate} at ${current}`);
      assert.ok(rules.milestoneOf(step) >= rules.milestoneOf(current), `${gate} at ${current} moves the plan back`);
    }
    assert.equal(rules.gateStep("ready", current), current === "setup.ready" ? "" : "setup.ready", `ready at ${JSON.stringify(current)}`);
    for (const other of ["", "plan.check", "proved", "Trust", "trust ", "tlc"]) assert.equal(rules.gateStep(other, current), "", `no gate ${JSON.stringify(other)} records a step`);
  }
});
