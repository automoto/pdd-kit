import { legacyRoot, modelRoot } from "../layout.ts";
import type { Unit } from "../types.ts";

export const tlaRoot = modelRoot("tla");

/** Where the earlier layout kept the TLA+ units, still checked when a project has it. */
export const tlaLegacyRoot = legacyRoot("tla");

/**
 * A unit's name as a TLA+ module name, the name of its folder and modules: its words run together, each capitalized, so
 * `send a Chat message` is `SendAChatMessage`. A name that starts with a digit gets a `U` before it, since a module name
 * may not be a number.
 */
export function tlaModuleName(name: string): string {
  const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const joined = words.map(word => word[0]!.toUpperCase() + word.slice(1)).join("") || "Unit";
  return /^\d/.test(joined) ? `U${joined}` : joined;
}

/** The folder a unit's TLA+ modules and configurations live in: models/tla/<Module>. */
export const tlaUnitFolder = (unit: Pick<Unit, "name">) => `${tlaRoot}/${tlaModuleName(unit.name)}`;
