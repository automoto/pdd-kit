import type { BackendTerms } from "../types.ts";

/** How questions to people speak of pulse-csharp: its own trusted base and its names. */
export const pulseCsharpTerms: BackendTerms = {
    trustedBase: ["palcs", "pal-csharp", "Pulse.Lib.CSharp", ".NET", "F*", "FStar", "Pulse", "Z3"],
    names: ["Pulse", "pal-csharp", "palcs", "F*", "FStar"],
};
