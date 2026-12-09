import type { BackendTerms } from "../types.ts";

/** How questions to people speak of TLA+: its own trusted base and its names. */
export const tlaTerms: BackendTerms = {
  trustedBase: ["TLC", "Apalache", "tla2tools.jar"],
  names: ["TLA+", "TLC", "Apalache", "PlusCal"],
};
