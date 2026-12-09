import { fixedSources, type ToolSource } from "../source.ts";
import { apalachePin, tlaToolsPin } from "./pins.ts";

const tools = "tlatools/org.lamport.tlatools";

/** The TLA+ tools at the release whose tla2tools.jar pdd-kit installs: SANY, TLC and their tests. */
export const tlaToolsSource: ToolSource = {
  name: "tla2tools",
  title: "TLA+ tools (SANY and TLC)",
  repository: "https://github.com/tlaplus/tlaplus",
  version: tlaToolsPin.version,
  commit: tlaToolsPin.commit,
  skip: ["toolbox", "general"],
  places: [
    { path: `${tools}/src/tla2sany`, holds: "SANY, the parser and level checker: what a module may say, and the errors it gives before TLC runs" },
    { path: `${tools}/src/tlc2`, holds: "TLC: what it can evaluate and enumerate, with its messages in tlc2/output/EC.java and MP.java" },
    { path: `${tools}/src/tla2sany/StandardModules`, holds: "the standard modules (Naturals, Sequences, FiniteSets, TLC and the rest) as SANY reads them" },
    { path: `${tools}/test-model`, holds: "the specs TLC's tests run, each with its configuration" },
    { path: `${tools}/test`, holds: "the tests of SANY and TLC, each with the outcome it expects" },
  ],
  refusals: `git grep -n -E 'not supported|cannot handle|unsupported' -- ${tools}/src`,
};

/** Apalache at the release pdd-kit installs for a unit's symbolic checks. */
export const apalacheSource: ToolSource = {
  name: "apalache",
  title: "Apalache",
  repository: "https://github.com/apalache-mc/apalache",
  version: apalachePin.version,
  commit: apalachePin.commit,
  places: [
    { path: "test/tla", holds: "the specs Apalache's tests check, with the outcome each expects" },
    { path: "tla-pp", holds: "the preprocessing passes, where Apalache refuses an operator or a shape it can't translate" },
    { path: "tla-bmcmt", holds: "the model checker: how each operator becomes SMT" },
    { path: "docs/src", holds: "the manual's sources at this version, a reference that the tests and the code outrank" },
  ],
  refusals: "git grep -n -i -E 'not supported|unsupported' -- '*.scala'",
};

/** The TLA+ backend's sources: the TLA+ tools, then Apalache. */
export const tlaSources = fixedSources([tlaToolsSource, apalacheSource]);
