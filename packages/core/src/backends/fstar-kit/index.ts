/**
 * What the two Pulse backends share: the F* skills they name, the libraries F* loads from their checked files, the Pulse
 * SPOT template, and the readers of F*'s output (`report.ts`). It
 * exports no backend: each Pulse backend pins its own F*.
 */
import type { Unit } from "../types.ts";

export { describeFStarOutput, escapeNames, escapeReport, fstarEnvironmentNotes, readFStarMessages, scanFStarSource, solverOverrides, tacticAdmit, type FStarMessage } from "./report.ts";

/** The vendored F* skills every Pulse backend names: checking, debugging stuck proofs, SMT profiling, reviewing specs, and the F* coder's conventions. */
export const fstarSkills = ["fstarverifier", "proofdebugging", "smtprofiling", "specreview", "fstar-coder"] as const;

/** The library namespaces F* must load from their checked files, never check again, as PAL's own makefiles pass them. */
export const pulseLibraries = ["Prims", "FStar", "Pulse.Nolib", "Pulse.Class", "Pulse.Lib", "PulseCore"] as const;

const snake = (name: string) => name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/[^A-Za-z0-9_]/g, "_").toLowerCase();

/**
 * A SPOT written in Pulse, the shape of AlgoStar's insertion-sort SPOT: a `fn` that needs nothing, runs the contract
 * under test on one concrete input and returns whether the expected output came back, proved to be `true`. It calls the
 * contract-only declaration, never the body.
 */
export const pulseSpotTemplate = (unit: Unit) => [
    `fn spot_${snake(unit.name)}_<case> ()`,
    "  requires emp",
    "  returns r: bool",
    "  ensures pure (r == true)",
    "{",
    "  let out = <the contract-only declaration applied to a concrete input>;",
    "  (out = <the expected output>)",
    "}",
].join("\n");

/** `text` without its C-family comments, `/* … *\/` and `//` to the end of the line; string and character literals keep every character. */
export function withoutCComments(text: string): string {
    let out = "";
    for (let index = 0; index < text.length; index++) {
        const character = text[index]!;
        const next = text[index + 1];
        if (character === "\"" || character === "'") {
            let end = index + 1;
            while (end < text.length && text[end] !== character) end += text[end] === "\\" ? 2 : 1;
            out += text.slice(index, end + 1);
            index = end;
        } else if (character === "/" && next === "*") {
            const end = text.indexOf("*/", index + 2);
            index = end === -1 ? text.length : end + 1;
            out += " ";
        } else if (character === "/" && next === "/") {
            const end = text.indexOf("\n", index);
            index = end === -1 ? text.length : end - 1;
        } else out += character;
    }
    return out;
}

