import { crosscheckCommand } from "../layout.ts";
import type { Command, Support, Unit } from "../types.ts";
import { tlaModuleName, tlaUnitFolder } from "./unit.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

/**
 * The conformance crosscheck that ties a unit's TLA+ model to its code: the harness in models/tla/<Module>/crosscheck (or the
 * earlier layout's crosscheck/<Module>) records traces
 * of the real code (its tests, or a recorded run) and replays each into TLC against the model, as the `replay` command of
 * its manifest.json says. It fails when a trace is one the model can't take.
 */
export const traceReplay = (unit: Pick<Unit, "name">): Command => crosscheckCommand("replay", `${tlaUnitFolder(unit)}/crosscheck`, `crosscheck/${tlaModuleName(unit.name)}`);

/**
 * Whether the TLA+ backend takes `unit`: a protocol between several actors, in any language, or one program's state
 * machine its language's own backend can't verify in place, which its plan marked with the subject protocol or
 * state-machine. TLC checks a model of it, not its code, so there is no construct of the code to ask a tool about; any
 * other unit, a single function or a module's code, is refused with no fallback.
 */
export async function tlaSupports(unit: Unit): Promise<Support> {
  if (unit.subject === "protocol" || unit.subject === "state-machine") {
    return { ok: true, relation: { kind: "model", differential: traceReplay(unit) }, why: `TLC checks its model in ${printedPath(tlaUnitFolder(unit))}, and replaying the real code's traces into TLC checks the model against the code.` };
  }
  return {
    ok: false,
    reasons: [`${unit.name} ${unit.subject === undefined ? "has no subject" : `has the subject ${unit.subject}`}, and TLA+ models a protocol between several actors or one program's state machine, never a single function or a module's code; give it the subject protocol or state-machine when it is one`],
  };
}
