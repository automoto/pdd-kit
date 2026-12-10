import { legacyRoot, modelRoot } from "../layout.ts";
import type { Unit } from "../types.ts";
import { tlaModuleName } from "../unit-rules.ts";

export { tlaModuleName };

export const tlaRoot = modelRoot("tla");

/** Where the earlier layout kept the TLA+ units, still checked when a project has it. */
export const tlaLegacyRoot = legacyRoot("tla");

/** The folder a unit's TLA+ modules and configurations live in: models/tla/<Module>. */
export const tlaUnitFolder = (unit: Pick<Unit, "name">) => `${tlaRoot}/${tlaModuleName(unit.name)}`;
