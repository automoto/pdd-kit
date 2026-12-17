/**
 * The decisions mutate's parallel run makes, as functions of plain values: what a mutant's check gave, how many workers
 * run, whether a worker takes the next mutant, which mutants run again alone, how many the report lists, and why a run
 * stopped short. `spec-quality-tools.ts` runs the checks, one per worker's tree, and asks these rules; the order of its
 * steps across workers is packages/core/src/backends/SpecQualityJobs.model.
 *
 * The values mutate passes: exit codes are whole numbers from 0 to 2^32 - 1 (Windows' are unsigned); `jobs` is a whole
 * number of at least 1 (--jobs, or what the unmutated check's load allows); `tried` and `reused` are counts, `reused` at
 * most `tried`; positions are whole numbers from 0. `stopAt` is an iteration run's first survivor's position once it
 * has one, and Infinity until then, when `stopping` is false and takesNext doesn't read it. The proofs read every
 * number as an integer, and the domain test checks each rule at these edges, Infinity included.
 */

/** How a mutant's check ended, as the report names it. */
export type Outcome = "killed" | "survived" | "unviable" | "timeout" | "error";

/**
 * The outcome of a check that `leftRunning` processes its timeout couldn't be seen to end, which may have read the next
 * mutant's files; else that `timedOut`, or ended `abnormally` (it couldn't start, or a signal ended it, so it has no exit
 * code), or else exited with `exit`.
 */
export function checkOutcome(leftRunning: boolean, timedOut: boolean, abnormally: boolean, exit: number): Outcome {
  // A mutant's outcome reads its check's end: processes left running, then its timeout, an abnormal end or an exit of 128 or more, then 0 as survived, 125 as unviable, any other exit as killed
  //@ ensures leftRunning ==> \result === "error"
  //@ ensures (!leftRunning && timedOut) ==> \result === "timeout"
  //@ ensures (!leftRunning && !timedOut && (abnormally || exit >= 128)) ==> \result === "error"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit === 0) ==> \result === "survived"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit === 125) ==> \result === "unviable"
  //@ ensures (!leftRunning && !timedOut && !abnormally && exit < 128 && exit !== 0 && exit !== 125) ==> \result === "killed"
  if (leftRunning) return "error";
  if (timedOut) return "timeout";
  if (abnormally || exit >= 128) return "error";
  if (exit === 0) return "survived";
  if (exit === 125) return "unviable";
  return "killed";
}

/** Whether `outcome` is one a check gives the same way however many run beside it: killed, survived or unviable. */
export function settledOutcome(outcome: Outcome): boolean {
  // Note: a settled outcome is the cache's and the rerun's dividing line.
  //@ ensures \result <==> (outcome === "killed" || outcome === "survived" || outcome === "unviable")
  return outcome === "killed" || outcome === "survived" || outcome === "unviable";
}

/**
 * Whether a mutant whose check gave `outcome` runs again alone, in a run of `workers` workers. The rule reads the run's
 * worker count, not whether another check ran beside this one: with more than one worker, any might have.
 */
export function rerunsAlone(workers: number, outcome: Outcome): boolean {
  // A mutant runs again alone only in a run of more than one worker, where others may have run beside it, and only when it timed out or ended abnormally
  //@ ensures \result <==> (workers > 1 && (outcome === "timeout" || outcome === "error"))
  return workers > 1 && !settledOutcome(outcome);
}

/** How many workers run `tried` mutants when `jobs` may run at once and `reused` outcomes come from the cache. */
export function workerCount(jobs: number, tried: number, reused: number): number {
  // Mutate runs as many workers as the jobs asked for or the mutants left to run, whichever is fewer, and at least one
  //@ ensures (jobs >= 1 && jobs <= tried - reused) ==> \result === jobs
  //@ ensures (tried - reused >= 1 && tried - reused < jobs) ==> \result === tried - reused
  //@ ensures (jobs < 1 || tried - reused < 1) ==> \result === 1
  const left = tried - reused;
  const most = jobs < left ? jobs : left;
  return most > 1 ? most : 1;
}

/**
 * Whether a worker takes the mutant at `position` of the `tried` ones: none past an iteration run's first survivor
 * (`stopAt`, when `stopping`), none once the budget ran out (`timeUp`) or the caller cancelled the run (`cancelled`).
 */
export function takesNext(position: number, tried: number, stopping: boolean, stopAt: number, timeUp: boolean, cancelled: boolean): boolean {
  // A worker takes a mutant only while one is left, before an iteration run's first survivor, within the budget and before the run is cancelled
  //@ ensures \result <==> (position < tried && (!stopping || position < stopAt) && !timeUp && !cancelled)
  return position < tried && (!stopping || position < stopAt) && !timeUp && !cancelled;
}

/**
 * How many mutants the report lists: the first ones tried, while each has an outcome, up to the first that has none, and
 * in an iteration run up to its first survivor, which it lists. This says which mutants the report lists, not in what
 * order: the report then lists them by their place in the files.
 */
export function reportedLength(outcomes: Outcome[], has: boolean[], iterating: boolean): number {
  //@ type k nat
  //@ requires has.length === outcomes.length
  // The report lists the longest run of the first mutants tried that have an outcome, ending at an iteration run's first survivor; this is which it lists, not their order
  //@ ensures \result >= 0 && \result <= has.length
  //@ ensures forall(j: nat, j < \result ==> has[j])
  //@ ensures \result === has.length || !has[\result] || (iterating && \result > 0 && outcomes[\result - 1] === "survived")
  //@ ensures iterating ==> forall(j: nat, j + 1 < \result ==> outcomes[j] !== "survived")
  let k = 0;
  let stop = false;
  while (!stop && k < has.length && has[k]!) {
    //@ invariant k <= has.length
    //@ invariant forall(j: nat, j < k ==> has[j])
    //@ invariant !stop ==> (iterating ==> forall(j: nat, j < k ==> outcomes[j] !== "survived"))
    //@ invariant stop ==> (iterating && k > 0 && outcomes[k - 1] === "survived" && forall(j: nat, j + 1 < k ==> outcomes[j] !== "survived"))
    //@ decreases has.length - k
    if (iterating && outcomes[k]! === "survived") stop = true;
    k = k + 1;
  }
  return k;
}

/** Why a run stopped short of its plan, or "none" when it didn't. */
export type StopReason = "none" | "survivor" | "budget" | "sample";

/**
 * Why a run reported fewer mutants than it planned: its first survivor, its budget, or its sample's size; "none" when it
 * reported them all.
 */
export function stoppedReason(reported: number, planned: number, survivors: number, budgetOut: boolean): StopReason {
  // A run is partial exactly when it reports fewer mutants than it planned, and then it names why: a survivor first, then its budget, else its sample
  //@ ensures reported >= planned ==> \result === "none"
  //@ ensures (reported < planned && survivors > 0) ==> \result === "survivor"
  //@ ensures (reported < planned && survivors <= 0 && budgetOut) ==> \result === "budget"
  //@ ensures (reported < planned && survivors <= 0 && !budgetOut) ==> \result === "sample"
  if (reported >= planned) return "none";
  if (survivors > 0) return "survivor";
  if (budgetOut) return "budget";
  return "sample";
}
