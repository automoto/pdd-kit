/**
 * The decisions of a project's verification progress, on plain values, proved with LemmaScript: which words are steps,
 * which step may follow which, how many tries a step may take, who the run waits on, which milestone a step belongs to,
 * when a claim fits its target, how tries move, and which evidence a step must show. progress-rules.ts names the steps
 * and milestones and asks these rules; progress-record.ts reads and writes the record and evidence.ts reads the
 * project's files.
 */

/** Whether `word` is a planning step, one of those before the person approves the plan. */
//@ pure
export function isPlanningStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isPlanningStep(word)
  return word === "plan.intent" || word === "plan.backend" || word === "plan.spec" || word === "plan.check" || word === "plan.review" || word === "plan.write" || word === "plan.intent-review" || word === "plan.ready";
}

/** Whether `word` is a proving step. */
//@ pure
export function isProvingStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isProvingStep(word)
  return word === "prove.implement" || word === "prove.attack" || word === "prove.repair";
}

/** Whether `word` is a proof's result. */
//@ pure
export function isResultStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isResultStep(word)
  return word === "proved" || word === "blocked" || word === "failed";
}

/** Whether `word` is a shipping step. */
//@ pure
export function isShippingStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isShippingStep(word)
  return word === "ship.build" || word === "ship.ci" || word === "ship.done";
}

/** Whether `word` is a step of a plan: planning, approval, proving, a result or shipping. */
//@ pure
export function isPlanStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isPlanStep(word)
  return isPlanningStep(word) || word === "approved" || isProvingStep(word) || isResultStep(word) || isShippingStep(word);
}

/** Whether `word` is a step of a backend's setup. */
//@ pure
export function isSetupStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isSetupStep(word)
  return word === "setup.install" || word === "setup.connect" || word === "setup.ready";
}

/** Whether `word` is a step of inline work, which has no plan. */
//@ pure
export function isQuickStep(word: string): boolean {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === isQuickStep(word)
  return word === "quick.checking" || word === "quick.done";
}

/** Whether `word` is any step pdd-kit records. */
export function isStep(word: string): boolean {
  // A step is a plan's, a backend setup's or inline work's, and nothing else is
  //@ ensures \result <==> (isPlanStep(word) || isSetupStep(word) || isQuickStep(word))
  return isPlanStep(word) || isSetupStep(word) || isQuickStep(word);
}

/**
 * Why a plan can't move from its step `current` ("" when it has none) to `next`, or "" when it can. Planning steps may
 * follow any step, since a contract can change at any time and changing it sends the plan back to planning, which needs
 * approval again.
 */
export function transitionRefusal(current: string, next: string): string {
  // A plan reaches approved only from plan.ready, proving only once approved, a result only from proving and shipping only after proved, while planning may follow any step
  //@ ensures \result === "" <==> (isPlanningStep(next) || (next === "approved" && current === "plan.ready") || (isProvingStep(next) && (current === "approved" || isProvingStep(current))) || (isResultStep(next) && isProvingStep(current)) || (isShippingStep(next) && (current === "proved" || isShippingStep(current))))
  // Note: the reason each refusal gives.
  //@ ensures \result === (isPlanningStep(next) ? "" : next === "approved" ? (current === "plan.ready" ? "" : "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and decisions.md to say Status: ready to prove") : isProvingStep(next) ? (current === "approved" || isProvingStep(current) ? "" : "proving starts only after the person approves the plan: record approved once they say to prove it") : isResultStep(next) ? (isProvingStep(current) ? "" : "a proof's result follows proving: record prove.implement first") : isShippingStep(next) ? (current === "proved" || isShippingStep(current) ? "" : "shipping follows a passing proof: record proved first") : "pdd-kit has no step " + next)
  if (isPlanningStep(next)) return "";
  if (next === "approved") {
    if (current === "plan.ready") return "";
    return "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and decisions.md to say Status: ready to prove";
  }
  if (isProvingStep(next)) {
    if (current === "approved" || isProvingStep(current)) return "";
    return "proving starts only after the person approves the plan: record approved once they say to prove it";
  }
  if (isResultStep(next)) {
    if (isProvingStep(current)) return "";
    return "a proof's result follows proving: record prove.implement first";
  }
  if (isShippingStep(next)) {
    if (current === "proved" || isShippingStep(current)) return "";
    return "shipping follows a passing proof: record proved first";
  }
  return "pdd-kit has no step " + next;
}

/** The kind of try `step` counts: "review" for plan.review, "attack" for prove.attack, and "" for any other. */
export function tryKindOf(step: string): string {
  // Only the reviewers' step counts review tries and only the attackers' step counts attack tries
  //@ ensures \result === (step === "plan.review" ? "review" : step === "prove.attack" ? "attack" : "")
  if (step === "plan.review") return "review";
  if (step === "prove.attack") return "attack";
  return "";
}

/** How many tries of `kind` a plan may take before the skills stop and ask the person: 5 reviews, 10 attacks. */
//@ pure
export function tryCap(kind: string): number {
  // Note: the call is the function itself, which the contracts that name it rely on.
  //@ ensures \result === tryCap(kind)
  return kind === "review" ? 5 : 10;
}

/**
 * Why try `count` of `kind` can't follow `previous` tries, or "" when it can. A try may start over at 1, repeat the last
 * one, or be the next one, up to the cap.
 */
export function tryRefusal(kind: string, previous: number, count: number): string {
  // A try is refused unless it is from 1 up to its cap, 5 reviews and 10 attacks, and starts over at 1, repeats the last try or is the next one
  //@ ensures \result === "" <==> (1 <= count && count <= tryCap(kind) && (count === 1 || count === previous || count === previous + 1))
  // Note: the reason each refusal gives.
  //@ ensures \result === (count < 1 ? "--try takes a whole number from 1, not " + count : count > tryCap(kind) ? (kind === "review" ? "reviewers" : "attempts to break the proof") + " get at most " + tryCap(kind) + " tries, and this is try " + count + ": stop and ask the person how to go on" : count !== 1 && count !== previous && count !== previous + 1 ? "try " + count + " doesn't follow try " + previous + ": the next try is " + (previous + 1) : "")
  if (count < 1) return "--try takes a whole number from 1, not " + count;
  if (count > tryCap(kind)) return (kind === "review" ? "reviewers" : "attempts to break the proof") + " get at most " + tryCap(kind) + " tries, and this is try " + count + ": stop and ask the person how to go on";
  if (count !== 1 && count !== previous && count !== previous + 1) return "try " + count + " doesn't follow try " + previous + ": the next try is " + (previous + 1);
  return "";
}

/** Who the run waits on at `step`: "reviewers", "attackers", "you", "tools", "nobody" or "agent". */
export function waitingOn(step: string): string {
  // Who the run waits on depends on its step alone: reviewers at plan.review, attackers at prove.attack, you to read, approve or unblock, tools while installing, nobody when done, else the agent
  //@ ensures \result === (step === "plan.review" ? "reviewers" : step === "prove.attack" ? "attackers" : step === "plan.intent-review" || step === "plan.ready" || step === "blocked" || step === "failed" ? "you" : step === "setup.install" ? "tools" : step === "ship.done" || step === "quick.done" ? "nobody" : "agent")
  if (step === "plan.review") return "reviewers";
  if (step === "prove.attack") return "attackers";
  if (step === "plan.intent-review" || step === "plan.ready" || step === "blocked" || step === "failed") return "you";
  if (step === "setup.install") return "tools";
  if (step === "ship.done" || step === "quick.done") return "nobody";
  return "agent";
}

/** The index of the milestone a plan's checklist shows `step` under, 0 to 7, or -1 for a word that isn't a plan's step. */
export function milestoneOf(step: string): number {
  // Each of a plan's steps belongs to one of the eight milestones, in the order a plan goes through them, and nothing else belongs to any
  //@ ensures \result === (step === "plan.intent" || step === "plan.backend" ? 0 : step === "plan.spec" || step === "plan.check" ? 1 : step === "plan.review" ? 2 : step === "plan.write" || step === "plan.intent-review" ? 3 : step === "plan.ready" || step === "approved" ? 4 : step === "prove.implement" ? 5 : step === "prove.attack" || step === "prove.repair" || isResultStep(step) ? 6 : isShippingStep(step) ? 7 : -1)
  //@ ensures isPlanStep(step) <==> (0 <= \result && \result <= 7)
  if (step === "plan.intent" || step === "plan.backend") return 0;
  if (step === "plan.spec" || step === "plan.check") return 1;
  if (step === "plan.review") return 2;
  if (step === "plan.write" || step === "plan.intent-review") return 3;
  if (step === "plan.ready" || step === "approved") return 4;
  if (step === "prove.implement") return 5;
  if (step === "prove.attack" || step === "prove.repair" || isResultStep(step)) return 6;
  if (isShippingStep(step)) return 7;
  return -1;
}

/** Whether the milestone holding `step` is finished once the plan reaches `step`. */
export function finishesMilestone(step: string): boolean {
  // Only approval, a passing proof and a finished ship finish their milestone
  //@ ensures \result <==> (step === "approved" || step === "proved" || step === "ship.done")
  return step === "approved" || step === "proved" || step === "ship.done";
}

/**
 * Why a claim that the plan `slug` reached `step` doesn't fit, or "" when it does: `slugOk` is whether `slug` is a
 * plan's slug, `current` the plan's step ("" for none), `previousTries` its tries of the kind `step` counts,
 * `tryGiven` and `count` the claim's --try, `backendGiven` whether it names a backend, and `noteGiven` whether it gives
 * a note that isn't blank.
 */
export function planClaimRefusal(slugOk: boolean, slug: string, step: string, current: string, previousTries: number, tryGiven: boolean, count: number, backendGiven: boolean, noteGiven: boolean): string {
  // A plan's claim fits only a plan's step that follows its current one, with a try exactly when the step counts tries and within its rule, a backend for plan.backend and a reason for blocked or failed
  //@ ensures \result === "" <==> (slugOk && isPlanStep(step) && transitionRefusal(current, step) === "" && (tryKindOf(step) !== "" ? tryGiven && tryRefusal(tryKindOf(step), previousTries, count) === "" : !tryGiven) && (step !== "plan.backend" || backendGiven) && ((step !== "blocked" && step !== "failed") || noteGiven))
  // Note: the reason each refusal gives, the first that holds.
  //@ ensures \result === (!slugOk ? "\"" + slug + "\" isn't a plan's slug: it names the plan's folder under .pdd-kit/plans, in lowercase letters, digits and dashes" : !isPlanStep(step) ? (isSetupStep(step) ? step + " belongs to a backend's setup: record it with --setup BACKEND" : step + " belongs to inline work: record it with --quick") : transitionRefusal(current, step) !== "" ? transitionRefusal(current, step) : tryKindOf(step) !== "" && !tryGiven ? step + " counts tries: give the try with --try N" : tryKindOf(step) !== "" && tryRefusal(tryKindOf(step), previousTries, count) !== "" ? tryRefusal(tryKindOf(step), previousTries, count) : tryKindOf(step) === "" && tryGiven ? step + " counts no tries, so it takes no --try" : step === "plan.backend" && !backendGiven ? "plan.backend names the backend the plan chose: give it with --backend BACKEND" : (step === "blocked" || step === "failed") && !noteGiven ? step + " says why: give the reason with --note TEXT" : "")
  if (!slugOk) return "\"" + slug + "\" isn't a plan's slug: it names the plan's folder under .pdd-kit/plans, in lowercase letters, digits and dashes";
  if (!isPlanStep(step)) {
    if (isSetupStep(step)) return step + " belongs to a backend's setup: record it with --setup BACKEND";
    return step + " belongs to inline work: record it with --quick";
  }
  const moved = transitionRefusal(current, step);
  if (moved !== "") return moved;
  const kind = tryKindOf(step);
  if (kind !== "") {
    if (!tryGiven) return step + " counts tries: give the try with --try N";
    const tried = tryRefusal(kind, previousTries, count);
    if (tried !== "") return tried;
  } else if (tryGiven) return step + " counts no tries, so it takes no --try";
  if (step === "plan.backend" && !backendGiven) return "plan.backend names the backend the plan chose: give it with --backend BACKEND";
  if ((step === "blocked" || step === "failed") && !noteGiven) return step + " says why: give the reason with --note TEXT";
  return "";
}

/** Why a claim that a backend's setup reached `step` doesn't fit, or "" when it does: `tryGiven` is whether it gives a --try. */
export function setupClaimRefusal(step: string, tryGiven: boolean): string {
  // A backend's setup takes only its own steps, and never a try
  //@ ensures \result === "" <==> (isSetupStep(step) && !tryGiven)
  //@ ensures \result === (!isSetupStep(step) ? "a backend's setup records only setup.install, setup.connect, setup.ready, not " + step : tryGiven ? step + " counts no tries, so it takes no --try" : "")
  if (!isSetupStep(step)) return "a backend's setup records only setup.install, setup.connect, setup.ready, not " + step;
  if (tryGiven) return step + " counts no tries, so it takes no --try";
  return "";
}

/** Why a claim that inline work reached `step` doesn't fit, or "" when it does: `tryGiven` is whether it gives a --try. */
export function quickClaimRefusal(step: string, tryGiven: boolean): string {
  // Inline work takes only its own steps, and never a try
  //@ ensures \result === "" <==> (isQuickStep(step) && !tryGiven)
  //@ ensures \result === (!isQuickStep(step) ? "inline work records only quick.checking and quick.done, not " + step : tryGiven ? step + " counts no tries, so it takes no --try" : "")
  if (!isQuickStep(step)) return "inline work records only quick.checking and quick.done, not " + step;
  if (tryGiven) return step + " counts no tries, so it takes no --try";
  return "";
}

/** A plan's counts of reviewer and attacker tries. */
export type Tries = { review: number; attack: number };

/**
 * A plan's tries once a claim reaches `step`: the claim's try `count`, when it gives one (`tryGiven`), becomes the count
 * of the kind the step counts; approval sets the reviews back to 0, and a proof's result the attacks.
 */
export function triesAfter(step: string, tryGiven: boolean, count: number, review: number, attack: number): Tries {
  // A claim's try sets the count of the kind its step counts, approval sets reviews back to 0 and a proof's result sets attacks back to 0, and nothing else moves them
  //@ ensures \result.review === (step === "approved" ? 0 : step === "plan.review" && tryGiven ? count : review)
  //@ ensures \result.attack === (isResultStep(step) ? 0 : step === "prove.attack" && tryGiven ? count : attack)
  const reviews = step === "approved" ? 0 : step === "plan.review" && tryGiven ? count : review;
  const attacks = isResultStep(step) ? 0 : step === "prove.attack" && tryGiven ? count : attack;
  return { review: reviews, attack: attacks };
}

/**
 * The evidence a claim must show before it is recorded: "plan-ready" for a plan's plan.ready, "proved" for its proved,
 * "shipped" for its ship.done, "setup-ready" for a backend's setup.ready, and "" for any other step, which needs none
 * beyond the rules above. `target` is "plan", "setup" or "quick".
 */
export function evidenceNeeded(target: string, step: string): string {
  // Each of plan.ready, proved, ship.done and setup.ready is checked against its own evidence before it is recorded, and no other step needs evidence
  //@ ensures \result === (target === "plan" && step === "plan.ready" ? "plan-ready" : target === "plan" && step === "proved" ? "proved" : target === "plan" && step === "ship.done" ? "shipped" : target === "setup" && step === "setup.ready" ? "setup-ready" : "")
  if (target === "plan") {
    if (step === "plan.ready") return "plan-ready";
    if (step === "proved") return "proved";
    if (step === "ship.done") return "shipped";
    return "";
  }
  if (target === "setup" && step === "setup.ready") return "setup-ready";
  return "";
}

/**
 * What a backend's last run of a tool shows: "none" when no run is recorded (`found` false), "failed" when it exited
 * other than 0, "stale" when the project's files changed since (`sameFiles` false), "uncovered" when the passing runs'
 * targets leave a file the plan proves unchecked (`covered` false), and "" when it passed on the files as they are.
 */
export function receiptProblem(found: boolean, exitCode: number, sameFiles: boolean, covered: boolean): string {
  // A run shows a step only when it is recorded, exited 0, ran on the files as they are now and checked every file the plan proves
  //@ ensures \result === "" <==> (found && exitCode === 0 && sameFiles && covered)
  //@ ensures \result === (!found ? "none" : exitCode !== 0 ? "failed" : !sameFiles ? "stale" : !covered ? "uncovered" : "")
  if (!found) return "none";
  if (exitCode !== 0) return "failed";
  if (!sameFiles) return "stale";
  if (!covered) return "uncovered";
  return "";
}

/** The fingerprint of the project's files a receipt records: `worktree` for a run that exited 0, and "" for any other. */
export function recordedWorktree(exitCode: number, worktree: string): string {
  // A receipt records the files' fingerprint only for a run that passed, so a failed run's receipt matches no files
  //@ ensures \result === (exitCode === 0 ? worktree : "")
  if (exitCode === 0) return worktree;
  return "";
}

/**
 * Whether a gate's target covers `unit`, a file the plan proves, both as paths from the project's top with `/` between
 * names: the target is that file, a folder holding it (`folder`, "" for the top), or a file whose path without its
 * extension, `stem`, the unit's continues with a `.` in the same folder, as src/x.ts covers src/x.spec.lean.
 */
export function covers(target: string, folder: boolean, stem: string, unit: string): boolean {
  // A target covers a file when it is the file, a folder holding it, or a file it shares its name with up to a dot in the same folder, as x.ts covers x.spec.lean
  //@ ensures \result === (unit === target || (folder ? (target === "" || unit.slice(0, target.length + 1) === target + "/") : (stem !== "" && unit.slice(0, stem.length + 1) === stem + "." && unit.slice(stem.length + 1).indexOf("/") < 0)))
  if (unit === target) return true;
  if (folder) return target === "" || unit.slice(0, target.length + 1) === target + "/";
  return stem !== "" && unit.slice(0, stem.length + 1) === stem + "." && unit.slice(stem.length + 1).indexOf("/") < 0;
}

// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. step-rules.test.ts runs them in Node, and its
// refuted spots claim a wrong answer from a spot's proved contract.

// pdd_spot: proving before approval is refused.
//@ ensures \result === "proving starts only after the person approves the plan: record approved once they say to prove it"
export function spotProvingBeforeApproval(): string {
  return transitionRefusal("plan.write", "prove.implement");
}

// pdd_spot: approval follows plan.ready.
//@ ensures \result === ""
export function spotApprovalFromReady(): string {
  return transitionRefusal("plan.ready", "approved");
}

// pdd_spot: approval anywhere else is refused.
//@ ensures \result === "the plan isn't waiting for approval: record plan.ready first, which needs the plan to pass pdd-kit tool plan check and decisions.md to say Status: ready to prove"
export function spotApprovalElsewhere(): string {
  return transitionRefusal("plan.review", "approved");
}

// pdd_spot: a planning step may follow a proof.
//@ ensures \result === ""
export function spotPlanningAnytime(): string {
  return transitionRefusal("proved", "plan.spec");
}

// pdd_spot: a result follows proving.
//@ ensures \result === ""
export function spotResultAfterProving(): string {
  return transitionRefusal("prove.attack", "proved");
}

// pdd_spot: shipping before a passing proof is refused.
//@ ensures \result === "shipping follows a passing proof: record proved first"
export function spotShipBeforeProved(): string {
  return transitionRefusal("prove.repair", "ship.build");
}

// pdd_spot: shipping follows a passing proof.
//@ ensures \result === ""
export function spotShipAfterProved(): string {
  return transitionRefusal("proved", "ship.build");
}

// pdd_spot: a sixth review try is refused.
//@ ensures \result === "reviewers get at most 5 tries, and this is try 6: stop and ask the person how to go on"
export function spotReviewCap(): string {
  return tryRefusal("review", 5, 6);
}

// pdd_spot: a tenth attack try follows the ninth.
//@ ensures \result === ""
export function spotAttackTenth(): string {
  return tryRefusal("attack", 9, 10);
}

// pdd_spot: an eleventh attack try is refused.
//@ ensures \result === "attempts to break the proof get at most 10 tries, and this is try 11: stop and ask the person how to go on"
export function spotAttackCap(): string {
  return tryRefusal("attack", 10, 11);
}

// pdd_spot: a try that skips one is refused.
//@ ensures \result === "try 3 doesn't follow try 1: the next try is 2"
export function spotTrySkips(): string {
  return tryRefusal("review", 1, 3);
}

// pdd_spot: a try may repeat the last one.
//@ ensures \result === ""
export function spotTryRepeats(): string {
  return tryRefusal("review", 2, 2);
}

// pdd_spot: a try may start over at 1.
//@ ensures \result === ""
export function spotTryStartsOver(): string {
  return tryRefusal("review", 4, 1);
}

// pdd_spot: a try below 1 is refused.
//@ ensures \result === "--try takes a whole number from 1, not 0"
export function spotTryZero(): string {
  return tryRefusal("attack", 0, 0);
}

// pdd_spot: approval waits on you.
//@ ensures \result === "you"
export function spotWaitingOnYou(): string {
  return waitingOn("plan.ready");
}

// pdd_spot: reviews wait on the reviewers.
//@ ensures \result === "reviewers"
export function spotWaitingOnReviewers(): string {
  return waitingOn("plan.review");
}

// pdd_spot: writing the proof waits on the agent.
//@ ensures \result === "agent"
export function spotWaitingOnAgent(): string {
  return waitingOn("prove.implement");
}

// pdd_spot: attempts to break the proof wait on the attackers.
//@ ensures \result === "attackers"
export function spotWaitingOnAttackers(): string {
  return waitingOn("prove.attack");
}

// pdd_spot: installing a backend waits on the tools.
//@ ensures \result === "tools"
export function spotWaitingOnTools(): string {
  return waitingOn("setup.install");
}

// pdd_spot: a shipped plan waits on nobody.
//@ ensures \result === "nobody"
export function spotWaitingOnNobody(): string {
  return waitingOn("ship.done");
}

// pdd_spot: approval finishes its milestone.
//@ ensures \result === true
export function spotApprovalFinishes(): boolean {
  return finishesMilestone("approved");
}

// pdd_spot: a blocked proof finishes no milestone.
//@ ensures \result === false
export function spotBlockedFinishesNothing(): boolean {
  return finishesMilestone("blocked");
}

// pdd_spot: a blocked proof sits under the attempts to break it.
//@ ensures \result === 6
export function spotMilestoneResult(): number {
  return milestoneOf("blocked");
}

// pdd_spot: a setup step has no plan milestone.
//@ ensures \result === -1
export function spotMilestoneNotAStep(): number {
  return milestoneOf("setup.ready");
}

// pdd_spot: a review claim needs its try.
//@ ensures \result === "plan.review counts tries: give the try with --try N"
export function spotClaimNeedsTry(): string {
  return planClaimRefusal(true, "refunds", "plan.review", "plan.check", 0, false, 0, false, false);
}

// pdd_spot: a blocked claim needs its reason.
//@ ensures \result === "blocked says why: give the reason with --note TEXT"
export function spotClaimNoteForBlocked(): string {
  return planClaimRefusal(true, "refunds", "blocked", "prove.attack", 0, false, 0, false, false);
}

// pdd_spot: a slug in capitals is refused.
//@ ensures \result === "\"Refunds\" isn't a plan's slug: it names the plan's folder under .pdd-kit/plans, in lowercase letters, digits and dashes"
export function spotClaimBadSlug(): string {
  return planClaimRefusal(false, "Refunds", "plan.intent", "", 0, false, 0, false, false);
}

// pdd_spot: a first attack after writing the proof fits.
//@ ensures \result === ""
export function spotClaimFits(): string {
  return planClaimRefusal(true, "refunds", "prove.attack", "prove.implement", 0, true, 1, false, false);
}

// pdd_spot: a setup claim takes no try.
//@ ensures \result === "setup.ready counts no tries, so it takes no --try"
export function spotSetupClaimTry(): string {
  return setupClaimRefusal("setup.ready", true);
}

// pdd_spot: inline work may finish.
//@ ensures \result === ""
export function spotQuickClaim(): string {
  return quickClaimRefusal("quick.done", false);
}

// pdd_spot: proved needs a passing proof run.
//@ ensures \result === "proved"
export function spotEvidenceForProved(): string {
  return evidenceNeeded("plan", "proved");
}

// pdd_spot: approval needs no evidence beyond plan.ready.
//@ ensures \result === ""
export function spotEvidenceForApproved(): string {
  return evidenceNeeded("plan", "approved");
}

// pdd_spot: setup.ready needs a passing ready check.
//@ ensures \result === "setup-ready"
export function spotEvidenceForSetupReady(): string {
  return evidenceNeeded("setup", "setup.ready");
}

// pdd_spot: a run on files that changed since is stale.
//@ ensures \result === "stale"
export function spotReceiptStale(): string {
  return receiptProblem(true, 0, false, true);
}

// pdd_spot: a run that exited 1 failed.
//@ ensures \result === "failed"
export function spotReceiptFailed(): string {
  return receiptProblem(true, 1, true, true);
}

// pdd_spot: a passing run on the files as they are passes.
//@ ensures \result === ""
export function spotReceiptPasses(): string {
  return receiptProblem(true, 0, true, true);
}

// pdd_spot: ship.ci is a step.
//@ ensures \result === true
export function spotIsStep(): boolean {
  return isStep("ship.ci");
}

// pdd_spot: plan.done is no step.
//@ ensures \result === false
export function spotNotAStep(): boolean {
  return isStep("plan.done");
}

// pdd_spot: approval sets the reviews back to 0.
//@ ensures \result === 0
export function spotTriesResetOnApproval(): number {
  const tries = triesAfter("approved", false, 0, 3, 0);
  return tries.review;
}

// pdd_spot: an attack's try becomes the count.
//@ ensures \result === 4
export function spotTriesTakeTheTry(): number {
  const tries = triesAfter("prove.attack", true, 4, 0, 3);
  return tries.attack;
}

// pdd_spot: a failed proof sets the attacks back to 0.
//@ ensures \result === 0
export function spotTriesResetOnResult(): number {
  const tries = triesAfter("failed", false, 0, 0, 7);
  return tries.attack;
}

// pdd_spot: a passing run that left a file the plan proves unchecked shows it uncovered.
//@ ensures \result === "uncovered"
export function spotReceiptUncovered(): string {
  return receiptProblem(true, 0, true, false);
}

// pdd_spot: a failed run records no fingerprint.
//@ ensures \result === ""
export function spotFailedRunNoFingerprint(): string {
  return recordedWorktree(1, "f00d");
}

// pdd_spot: a passing run records the files' fingerprint.
//@ ensures \result === "f00d"
export function spotPassingRunFingerprint(): string {
  return recordedWorktree(0, "f00d");
}

// pdd_spot: a file covers itself.
//@ ensures \result === true
export function spotFileCoversItself(): boolean {
  return covers("src/a.ts", false, "src/a", "src/a.ts");
}

// pdd_spot: a file covers its proof's files beside it.
//@ ensures \result === true
export function spotFileCoversItsSpec(): boolean {
  return covers("src/a.ts", false, "src/a", "src/a.spec.lean");
}

// pdd_spot: a file doesn't cover another file.
//@ ensures \result === false
export function spotFileMissesOther(): boolean {
  return covers("src/a.ts", false, "src/a", "src/ab.ts");
}

// pdd_spot: a file doesn't cover a file in a folder named like it.
//@ ensures \result === false
export function spotFileMissesFolderLikeIt(): boolean {
  return covers("src/a.ts", false, "src/a", "src/a.d/b.ts");
}

// pdd_spot: a folder covers a file in it.
//@ ensures \result === true
export function spotFolderCoversFileIn(): boolean {
  return covers("models/tla/Handshake", true, "", "models/tla/Handshake/HandshakeSpec.tla");
}

// pdd_spot: a folder doesn't cover a folder named like it.
//@ ensures \result === false
export function spotFolderMissesSibling(): boolean {
  return covers("models/tla/Hand", true, "", "models/tla/Handshake/HandshakeSpec.tla");
}

// pdd_spot: the project's top covers every file.
//@ ensures \result === true
export function spotTopCoversAll(): boolean {
  return covers("", true, "", "crates/a/src/lib.rs");
}
