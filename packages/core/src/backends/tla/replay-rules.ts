/**
 * The rules trace replay decides by, apart from recording the code and running TLC: what one replayed trace says about
 * the model, from how TLC ended its run of the trace spec, and whether a replay of many traces passes. A trace spec
 * constrains the model to a recorded trace, step by step, and checks the invariant that the trace is unfinished: TLC
 * reporting that invariant violated means some behavior of the model takes every recorded step, and TLC finishing with
 * no error means none does. The harness that records the traces and runs TLC calls these rules with what TLC reported.
 */

/**
 * What one replayed trace says, from how TLC ended its run of the trace spec: `kind` is TLC's outcome as pdd-kit
 * classifies it (`pass`, `counterexample`, `unchecked` or `error`), `violated` the invariant a counterexample violates
 * ("" for any other outcome), and `traceEnd` the trace spec's invariant that the trace is unfinished. The trace
 * `agrees` when TLC reports that invariant violated, `disagrees` when TLC finished with no error, and is an `error`
 * otherwise: a run TLC didn't finish, couldn't check, or that broke another property says nothing about the trace.
 */
export function traceVerdict(kind: string, violated: string, traceEnd: string): string {
  // A recorded trace agrees with the model exactly when TLC reports the trace's end reached: some behavior of the model takes every recorded step
  //@ ensures (\result === "agrees") <==> (kind === "counterexample" && traceEnd !== "" && violated === traceEnd)
  // A recorded trace disagrees with the model exactly when TLC finished its run with no error; any other result, an unfinished run included, is an error
  //@ ensures (\result === "disagrees") <==> (kind === "pass")
  //@ ensures \result === "agrees" || \result === "disagrees" || \result === "error"
  if (kind === "counterexample" && traceEnd !== "" && violated === traceEnd) return "agrees";
  if (kind === "pass") return "disagrees";
  return "error";
}

/** How many of `verdicts`, from its `k`th on, aren't `agrees`. */
//@ pure
export function disagreementsFrom(verdicts: string[], k: number): number {
  //@ type k nat
  //@ decreases verdicts.length - k
  if (k >= verdicts.length) return 0;
  return (verdicts[k] === "agrees" ? 0 : 1) + disagreementsFrom(verdicts, k + 1);
}

/** How many of `verdicts` aren't `agrees`: the traces that disagree or ended in an error. A loop, so a long replay needs no stack. */
export function disagreementCount(verdicts: string[]): number {
  // Note: the count a replay's summary reports, which replayPasses reads.
  //@ ensures \result === disagreementsFrom(verdicts, 0)
  //@ type i nat
  //@ type count nat
  let count = 0;
  let i = 0;
  while (i < verdicts.length) {
    //@ invariant i <= verdicts.length
    //@ invariant count + disagreementsFrom(verdicts, i) === disagreementsFrom(verdicts, 0)
    //@ decreases verdicts.length - i
    if (verdicts[i] !== "agrees") count = count + 1;
    i = i + 1;
  }
  return count;
}

/** Whether a replay whose traces gave `verdicts`, one each, passes. */
export function replayPasses(verdicts: string[]): boolean {
  // Trace replay passes only when TLC finds a behavior of the model that takes every recorded step of every trace, and never when TLC didn't finish
  //@ ensures \result <==> (verdicts.length > 0 && forall(k: nat, k < verdicts.length ==> verdicts[k] === "agrees"))
  return verdicts.length > 0 && disagreementCount(verdicts) === 0;
}

// The spot functions of replayPasses and disagreementCount: answers at exact inputs, each proved from the contracts above
// alone, and each run by replay-rules.test.ts. They sit here, beside the reader disagreementCount's contract names: lsc
// writes an imported function's contract into a test module without the readers it names, so a spot of it there can't
// build. traceVerdict's spots are in replay-rules.test.ts, where only its contract is known.

// pdd_spot: a replay of two traces that both agree passes.
//@ ensures \result === true
export function spotAllAgreePasses(): boolean {
  return replayPasses(["agrees", "agrees"]);
}

// pdd_spot: one trace that ended in an error fails the replay.
//@ ensures \result === false
export function spotOneErrorFails(): boolean {
  return replayPasses(["agrees", "error"]);
}

// pdd_spot: one trace that disagrees fails the replay.
//@ ensures \result === false
export function spotOneDisagreementFails(): boolean {
  return replayPasses(["disagrees", "agrees"]);
}

// pdd_spot: a replay of no trace fails.
//@ ensures \result === false
export function spotNoTracesFails(): boolean {
  return replayPasses([]);
}

// pdd_spot: the count of a replay's disagreements counts each trace that disagrees or ended in an error, once.
//@ ensures \result === 2
export function spotCount(): number {
  return disagreementCount(["agrees", "disagrees", "error", "agrees"]);
}
