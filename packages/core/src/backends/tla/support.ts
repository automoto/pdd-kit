import { crosscheckCommand } from "../layout.ts";
import type { Command, Support, Unit } from "../types.ts";
import { tlaModuleName, tlaUnitFolders } from "./unit.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

function traceReplay(folders: string[], name: string): Command {
  const [first, ...others] = folders.map(folder => `${folder}/crosscheck`);
  return crosscheckCommand("replay", first!, ...others, `crosscheck/${tlaModuleName(name)}`);
}

/**
 * Whether the TLA+ backend takes `unit`: a protocol between several actors, in any language, or one program's state
 * machine its language's own backend can't verify in place, which its plan marked with the subject protocol or
 * state-machine. TLC checks a model of it, not its code, so there is no construct of the code to ask a tool about; any
 * other unit, a single function or a module's code, is refused with no fallback.
 */
export async function tlaSupports(unit: Unit): Promise<Support> {
  if (unit.subject === "protocol" || unit.subject === "state-machine") {
    const folders = tlaUnitFolders(unit);
    return { ok: true, relation: { kind: "model", differential: traceReplay(folders, unit.name) }, why: `TLC checks its model in ${printedPath(folders[0]!)}, and replaying the real code's traces into TLC checks the model against the code.` };
  }
  return {
    ok: false,
    reasons: [`${unit.name} ${unit.subject === undefined ? "has no subject" : `has the subject ${unit.subject}`}, and TLA+ models a protocol between several actors or one program's state machine, never a single function or a module's code; give it the subject protocol or state-machine when it is one`],
  };
}
