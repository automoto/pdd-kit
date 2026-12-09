import { fstarSource } from "../fstar-kit/source.ts";
import { fixedSources, type ToolSource } from "../source.ts";
import { palcsFStar, palcsPin } from "./setup.ts";

/** pal-csharp at the commit pdd-kit builds: palcs, its tests and its Pulse library. */
export const palcsSource: ToolSource = {
  name: "pal-csharp",
  title: "pal-csharp",
  repository: palcsPin.source,
  version: palcsPin.version,
  commit: palcsPin.version,
  places: [
    { path: "src", holds: "palcs: how it reads C#, what it emits, and the PALCS diagnostics it reports for what it refuses" },
    { path: "test", holds: "palcs's tests: C# it translates and verifies, and C# it refuses with its diagnostic" },
    { path: "examples", holds: "annotated C# programs" },
    { path: "samples", holds: "more annotated C#" },
    { path: "pulse", holds: "the Pulse library the generated code runs on" },
    { path: "doc", holds: "the documentation at this commit, a reference that the tests and the code outrank" },
  ],
  refusals: "git grep -n -E 'PALCS[0-9]{4}' -- src",
};

/** pulse-csharp's sources: pal-csharp, then the F* it builds from source, PR #4798 with master merged in the way its tools/install-fstar.sh merges it. */
export const pulseCsharpSources = fixedSources([
  palcsSource,
  fstarSource(palcsFStar.commit, palcsFStar.commit, { head: palcsFStar.head, other: palcsFStar.merged, name: "pal-csharp", email: "pal-csharp@invalid", date: "2000-01-01T00:00:00Z" }),
]);
