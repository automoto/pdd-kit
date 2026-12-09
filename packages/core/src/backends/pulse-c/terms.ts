import type { BackendTerms } from "../types.ts";

/** How questions to people speak of pulse-c: its own trusted base and its names. */
export const pulseCTerms: BackendTerms = {
    trustedBase: ["PAL", "Palow", "Clang", "F*", "FStar", "Pulse", "KaRaMeL", "krml", "Z3"],
    names: ["Pulse", "PAL", "F*", "FStar", "KaRaMeL"],
};
