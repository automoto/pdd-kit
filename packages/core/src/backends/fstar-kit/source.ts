import type { SourcePlace, ToolSource } from "../source.ts";

/** Where F*'s repository, which holds Pulse, shows what F* and Pulse take. */
const fstarPlaces: readonly SourcePlace[] = [
  { path: "pulse/src/checker", holds: "the Pulse checker: how it reads each construct, and the errors it gives for what it refuses" },
  { path: "pulse/lib", holds: "Pulse's library: references, arrays, the separation-logic primitives and their specifications" },
  { path: "pulse/test", holds: "Pulse's tests, each feature checked or rejected, with error_messages/ holding the exact errors" },
  { path: "ulib", holds: "F*'s standard library, with the specification of each definition" },
  { path: "tests", holds: "F*'s own tests" },
  { path: "examples", holds: "verified programs" },
  { path: "doc", holds: "the documentation's sources at this version, a reference that the tests and the code outrank" },
];

/** F* with Pulse at `commit`, the stage0 bootstrap snapshot left out of the checkout. */
export const fstarSource = (version: string, commit: string, merge?: ToolSource["merge"]): ToolSource => ({
  name: "fstar",
  title: "F* and Pulse",
  repository: "https://github.com/FStarLang/FStar",
  version,
  commit,
  ...merge ? { merge } : {},
  skip: ["stage0"],
  places: fstarPlaces,
  refusals: "git grep -n -E 'fail_doc|fail |unsupported|not supported' -- pulse/src/checker",
});
