import type { BackendTerms } from "../types.ts";

/** How questions to people speak of LemmaScript: its own trusted base and its names. */
export const lemmascriptTerms: BackendTerms = {
  trustedBase: ["lsc", "LemmaScript", "Velvet", "Lean", "Lake", "propext", "Classical.choice", "Quot.sound"],
  names: ["LemmaScript", "lsc"],
};
