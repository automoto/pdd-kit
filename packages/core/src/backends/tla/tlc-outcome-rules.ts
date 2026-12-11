/**
 * The rule pdd-kit reads a TLC run's verdict by, on what the run printed and how it ended: the caller reads TLC's
 * output into the facts of `TlcSeen`, and the rule says PASS, COUNTEREXAMPLE, ERROR or UNCHECKED, with every reason a
 * run that found nothing still leaves its properties unchecked.
 */

/** What a TLC run printed and how it ended, as the TLC rule reads it. */
export interface TlcSeen {
  /** TLC named a violation: an invariant, an action property, the temporal properties, or a deadlock. */
  violation: boolean;
  /** TLC printed an `Error:` line that isn't a trace header, or a parser's `*** Errors:` block. */
  error: boolean;
  /** TLC printed its completion line, `Model checking completed. No error has been found.` */
  completed: boolean;
  /** TLC printed a final count of the states it generated, found and left on its queue. */
  counted: boolean;
  /** The states TLC's last final count left on its queue: the whole number it printed, read from its digits, so never negative; 0 when it printed no count. */
  leftOnQueue: number;
  /** TLC ran in simulation mode. */
  simulation: boolean;
  /** TLC ran an iterative-deepening, depth-first search. */
  depthFirst: boolean;
  /** A timeout stopped TLC. */
  timedOut: boolean;
  /** The run checked temporal properties under symmetry, by its configuration or by TLC's own warning. */
  livenessUnderSymmetry: boolean;
  /** The configuration names no invariant and no property, with deadlock checking off. */
  checksNothing: boolean;
  /** TLC exited other than 0, or was killed. */
  failedExit: boolean;
}

/** The line TLC prints when it explored every reachable state and found no error. */
export function isCompletionLine(line: string): boolean {
  // The completion line is exactly what TLC prints when it found no error
  //@ ensures \result <==> line === "Model checking completed. No error has been found."
  return line === "Model checking completed. No error has been found.";
}

/** Whether `line` starts `head`. */
export function startsWithText(line: string, head: string): boolean {
  //@ ensures \result <==> (head.length <= line.length && line.slice(0, head.length) === head)
  return head.length <= line.length && line.slice(0, head.length) === head;
}

/** The lines TLC heads a trace with. */
export function isTraceHeader(line: string): boolean {
  //@ ensures \result <==> (line === "Error: The behavior up to this point is:" || line === "Error: The following behavior constitutes a counter-example:")
  return line === "Error: The behavior up to this point is:" || line === "Error: The following behavior constitutes a counter-example:";
}

/** An `Error:` line that isn't a trace header: what TLC says when it couldn't check, or names a violation. */
export function isErrorLine(line: string): boolean {
  //@ ensures \result <==> (line.length >= 7 && line.slice(0, 7) === "Error: " && line !== "Error: The behavior up to this point is:" && line !== "Error: The following behavior constitutes a counter-example:")
  return startsWithText(line, "Error: ") && !isTraceHeader(line);
}

/** The line TLC starts a simulation run with. */
export function isSimulationLine(line: string): boolean {
  //@ ensures \result <==> (line.length >= 25 && line.slice(0, 25) === "Running Random Simulation")
  return startsWithText(line, "Running Random Simulation");
}

/** The line TLC starts an iterative-deepening, depth-first run with. */
export function isDepthFirstLine(line: string): boolean {
  //@ ensures \result <==> (line.length >= 26 && line.slice(0, 26) === "Running depth-first search")
  return startsWithText(line, "Running depth-first search");
}

/** TLC's own warning that it checks temporal properties under symmetry. */
export function isSymmetryLivenessWarning(line: string): boolean {
  //@ ensures \result <==> (line.length >= 65 && line.slice(0, 65) === "Warning: Declaring symmetry during liveness checking is dangerous")
  return startsWithText(line, "Warning: Declaring symmetry during liveness checking is dangerous");
}

/**
 * Whether a run that named no violation and printed no error explored every reachable state in a way that can't miss a
 * violation: it completed, counted no state left on its queue, and has no unchecked mark: it ran neither simulation nor a
 * depth-first search, wasn't stopped by a timeout or exited other than 0, and its configuration checks something and
 * checks no liveness under symmetry.
 */
export function completeRun(seen: TlcSeen): boolean {
  // The TLC rule counts a run as complete exactly when TLC printed its completion line and a final count with no state left on its queue, and the run has no unchecked mark
  //@ ensures \result <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  return seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut
    && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing;
}

/** The TLC rule's verdict: "counterexample", "error", "pass" or "unchecked". */
export function tlcVerdict(seen: TlcSeen): string {
  // The TLC rule says PASS exactly for a complete run that named no violation and printed no error
  //@ ensures \result === "pass" <==> (!seen.violation && !seen.error && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  // The TLC rule says COUNTEREXAMPLE exactly when TLC named a violation, and ERROR exactly when it printed an error and named none
  //@ ensures \result === "counterexample" <==> seen.violation
  //@ ensures \result === "error" <==> (!seen.violation && seen.error)
  //@ ensures \result === "pass" || \result === "counterexample" || \result === "error" || \result === "unchecked"
  if (seen.violation) return "counterexample";
  if (seen.error) return "error";
  if (completeRun(seen)) return "pass";
  return "unchecked";
}

/**
 * Each reason a run that named no violation and printed no error still leaves its properties unchecked, as a code, in
 * the order pdd-kit reports them. An exit other than 0 is a reason only when nothing else explains the run.
 */
export function uncheckedReasons(seen: TlcSeen): string[] {
  // The TLC rule names a reason exactly when a run falls short of complete
  //@ ensures (\result.length === 0) <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  //@ ensures \result.includes("timeout") <==> seen.timedOut
  //@ ensures \result.includes("simulation") <==> seen.simulation
  //@ ensures \result.includes("depth-first") <==> seen.depthFirst
  //@ ensures \result.includes("not-completed") <==> !seen.completed
  //@ ensures \result.includes("not-counted") <==> !seen.counted
  //@ ensures \result.includes("left-on-queue") <==> (seen.counted && seen.leftOnQueue > 0)
  //@ ensures \result.includes("liveness-under-symmetry") <==> seen.livenessUnderSymmetry
  //@ ensures \result.includes("checks-nothing") <==> seen.checksNothing
  //@ ensures \result.includes("failed-exit") <==> (seen.failedExit && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.livenessUnderSymmetry && !seen.checksNothing)
  // The TLC rule names no reason but these nine codes
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "timeout" || \result[k] === "simulation" || \result[k] === "depth-first" || \result[k] === "not-completed" || \result[k] === "not-counted" || \result[k] === "left-on-queue" || \result[k] === "liveness-under-symmetry" || \result[k] === "checks-nothing" || \result[k] === "failed-exit"))
  const timeout: string[] = seen.timedOut ? ["timeout"] : [];
  const simulation: string[] = seen.simulation ? ["simulation"] : [];
  const depthFirst: string[] = seen.depthFirst ? ["depth-first"] : [];
  const completed: string[] = seen.completed ? [] : ["not-completed"];
  const counted: string[] = !seen.counted ? ["not-counted"] : seen.leftOnQueue > 0 ? ["left-on-queue"] : [];
  const symmetry: string[] = seen.livenessUnderSymmetry ? ["liveness-under-symmetry"] : [];
  const nothing: string[] = seen.checksNothing ? ["checks-nothing"] : [];
  const others = [...timeout, ...simulation, ...depthFirst, ...completed, ...counted, ...symmetry, ...nothing];
  return seen.failedExit && others.length === 0 ? ["failed-exit"] : others;
}
