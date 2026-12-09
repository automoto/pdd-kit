/** Why a partial mutation run stopped, as its report names it. */
export type Stop = "survivor" | "sample" | "budget";

/** When a unit is judged: plan, a verifier judges the spec; prove, an adversary judges the finished proof. */
export type Phase = "plan" | "prove";

/** How a unit's formal artifact stands to its code; none for a trusted boundary, which has no spec to judge. */
export type Relation = "in-place" | "extraction" | "model" | "none";

/** What becomes of a surviving mutant: nobody claimed it equivalent, claimed with no decision yet, or the reviews' decision. */
export type SurvivorStatus = "open" | "claimed" | "confirmed" | "rejected";

/** What a survivor does to the gate: nothing once confirmed equivalent, a gap the spec must close, or a wait for a review. */
export type Standing = "cleared" | "gap" | "pending";

/** What stops the count bar of one kind's runs, or none. */
export type CountProblem = "none" | "no-sites" | "none-judged" | "too-many-unviable" | "too-few";

export type GateStatus = "pass" | "pending-review" | "fail";

/** The runs a unit needs: mutants of its spec, of its model or extracted code, or of its real code, and a differential run. */
export interface RequiredRuns {
  spec: boolean;
  model: boolean;
  code: boolean;
  differential: boolean;
}

export function stopReason(stopped: Stop): string {
  // The stop rule names why a partial mutation run stopped: at its first survivor, at the end of its --sample, or when its --budget ran out
  //@ ensures stopped === "survivor" ==> \result === "stopped at its first survivor"
  //@ ensures stopped === "sample" ==> \result === "stopped at the end of its --sample"
  //@ ensures stopped === "budget" ==> \result === "stopped when its --budget ran out"
  if (stopped === "survivor") return "stopped at its first survivor";
  if (stopped === "sample") return "stopped at the end of its --sample";
  return "stopped when its --budget ran out";
}

export function tooManyTimeouts(timedOut: number, mutants: number): boolean {
  // The timeout bar refuses a mutation run where more than a tenth of its mutants timed out
  //@ ensures timedOut * 10 > mutants ==> \result
  //@ ensures timedOut * 10 <= mutants ==> !\result
  return timedOut * 10 > mutants;
}

export function fullRunProblem(partial: boolean, hasStop: boolean, stopped: Stop, generated: number, planned: number, cached: number, errors: number, timedOut: number, mutants: number): string {
  // The full-run rule accepts a mutation report only when it isn't partial, names no stop, ran every mutant it chose, reused none from a cache, ended none abnormally and timed out at most a tenth
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors === 0 && timedOut * 10 <= mutants ==> \result === ""
  //@ ensures (partial || hasStop) && stopped === "survivor" ==> \result === "it is partial: it stopped at its first survivor, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures (partial || hasStop) && stopped === "sample" ==> \result === "it is partial: it stopped at the end of its --sample, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures (partial || hasStop) && stopped === "budget" ==> \result === "it is partial: it stopped when its --budget ran out, after " + generated + " of " + planned + " mutants; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned !== generated ==> \result === "it ran " + generated + " of the " + planned + " mutants it chose; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned === generated && cached > 0 ==> \result === "it reused " + cached + " outcomes from a cache, which only an iteration run reads; run mutate again without --sample or --budget"
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors > 0 ==> \result === "" + errors + " of its mutants ended abnormally even run alone (a signal, or an exit status of 128 or more); make the check exit 1 to 127 when it fails, then run mutate again"
  //@ ensures !partial && !hasStop && planned === generated && cached === 0 && errors === 0 && timedOut * 10 > mutants ==> \result === "too many timeouts: " + timedOut + " of its " + mutants + " mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again"
  const again = "run mutate again without --sample or --budget";
  if (partial || hasStop) return `it is partial: it ${stopReason(stopped)}, after ${generated} of ${planned} mutants; ${again}`;
  if (planned !== generated) return `it ran ${generated} of the ${planned} mutants it chose; ${again}`;
  if (cached > 0) return `it reused ${cached} outcomes from a cache, which only an iteration run reads; ${again}`;
  if (errors > 0) return `${errors} of its mutants ended abnormally even run alone (a signal, or an exit status of 128 or more); make the check exit 1 to 127 when it fails, then run mutate again`;
  if (tooManyTimeouts(timedOut, mutants)) return `too many timeouts: ${timedOut} of its ${mutants} mutants timed out, more than a tenth; raise the per-mutant timeout (--timeout) and run mutate again`;
  return "";
}

export function scoredMutants(generated: number, unviable: number, equivalents: number): number {
  // The score counts every judged mutant that isn't a confirmed equivalent, so a survivor lowers the score unless a review confirms it equivalent
  //@ ensures \result === generated - unviable - equivalents
  return generated - unviable - equivalents;
}

export function requiredRuns(phase: Phase, relation: Relation): RequiredRuns {
  // The required-runs rule asks for spec mutants when planning, model mutants and a differential run where a model or extraction stands between spec and code, and code or model mutants after a proof
  //@ ensures relation === "none" ==> !\result.spec && !\result.model && !\result.code && !\result.differential
  //@ ensures relation === "model" || relation === "extraction" ==> \result.differential
  //@ ensures relation === "in-place" ==> !\result.differential
  //@ ensures phase === "plan" && relation === "in-place" ==> \result.spec && !\result.model && !\result.code
  //@ ensures phase === "plan" && (relation === "model" || relation === "extraction") ==> \result.spec && \result.model && !\result.code
  //@ ensures phase === "prove" && relation === "model" ==> !\result.spec && \result.model && !\result.code
  //@ ensures phase === "prove" && (relation === "in-place" || relation === "extraction") ==> !\result.spec && !\result.model && \result.code
  if (relation === "none") return { spec: false, model: false, code: false, differential: false };
  const separate = relation === "model" || relation === "extraction";
  if (phase === "plan") return { spec: true, model: separate, code: false, differential: separate };
  return { spec: false, model: relation === "model", code: relation !== "model", differential: separate };
}

export function claimsTooMany(claimed: number, judged: number): boolean {
  // The equivalence bar refuses a run where more than a fifth of the judged mutants are claimed equivalent
  //@ ensures claimed * 5 > judged ==> \result
  //@ ensures claimed * 5 <= judged ==> !\result
  return claimed * 5 > judged;
}

export function mutantsWanted(minimum: number, available: number, unviable: number): number {
  // The count bar asks for the kind's minimum number of judged mutants, or every site that can be judged when there are fewer
  //@ requires minimum >= 0
  //@ ensures available - unviable >= minimum ==> \result === minimum
  //@ ensures available - unviable < minimum && available - unviable >= 0 ==> \result === available - unviable
  //@ ensures available - unviable < 0 ==> \result === 0
  const judgeable = available - unviable;
  const atLeastNone = judgeable < 0 ? 0 : judgeable;
  return atLeastNone < minimum ? atLeastNone : minimum;
}

export function countProblem(available: number, mutants: number, judged: number, unviable: number, wanted: number): CountProblem {
  // The count bar refuses a kind with no site to mutate, none of its mutants judged, more than half unviable, or fewer judged than wanted
  //@ ensures available === 0 ==> \result === "no-sites"
  //@ ensures available !== 0 && mutants > 0 && judged === 0 ==> \result === "none-judged"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 > mutants ==> \result === "too-many-unviable"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 <= mutants && judged < wanted ==> \result === "too-few"
  //@ ensures available !== 0 && !(mutants > 0 && judged === 0) && unviable * 2 <= mutants && judged >= wanted ==> \result === "none"
  if (available === 0) return "no-sites";
  if (mutants > 0 && judged === 0) return "none-judged";
  if (unviable * 2 > mutants) return "too-many-unviable";
  if (judged < wanted) return "too-few";
  return "none";
}

export function settledStatus(claimed: boolean, decisions: number, everyConfirms: boolean): SurvivorStatus {
  // A surviving mutant counts as equivalent only when it is claimed and every review decision on it, of at least one, confirms it with a cited command
  //@ ensures !claimed ==> \result === "open"
  //@ ensures claimed && decisions === 0 ==> \result === "claimed"
  //@ ensures \result === "confirmed" <==> claimed && decisions !== 0 && everyConfirms
  //@ ensures claimed && decisions !== 0 && !everyConfirms ==> \result === "rejected"
  if (!claimed) return "open";
  if (decisions === 0) return "claimed";
  return everyConfirms ? "confirmed" : "rejected";
}

export function standing(status: SurvivorStatus): Standing {
  // A surviving mutant is a gap unless a review confirmed it equivalent, and waits as pending while its claim has no decision
  //@ ensures \result === "cleared" <==> status === "confirmed"
  //@ ensures \result === "pending" <==> status === "claimed"
  //@ ensures \result === "gap" <==> (status === "open" || status === "rejected")
  if (status === "confirmed") return "cleared";
  if (status === "claimed") return "pending";
  return "gap";
}

export function gateStatus(gaps: number, problems: number, pending: number): GateStatus {
  // The gate passes only with no gap, no problem and no pending claim, and fails whenever there is a gap or a problem
  //@ ensures \result === "pass" <==> gaps === 0 && problems === 0 && pending === 0
  //@ ensures gaps !== 0 || problems !== 0 ==> \result === "fail"
  //@ ensures gaps === 0 && problems === 0 && pending !== 0 ==> \result === "pending-review"
  if (gaps !== 0 || problems !== 0) return "fail";
  return pending !== 0 ? "pending-review" : "pass";
}
