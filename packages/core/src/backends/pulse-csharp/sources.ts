import { fstarSource } from "../fstar-kit/source.ts";
import type { ToolSource } from "../source.ts";
import { palcsNightly } from "./nightly.ts";
import { checkoutHome } from "./palcs.ts";
import { palcsFStar, palcsPin, palcsPulsePin } from "./setup.ts";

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
    { path: "doc", holds: "the documentation at this commit, a reference that the tests and the code outrank" },
  ],
  refusals: "git grep -n -E 'PALCS[0-9]{4}' -- src",
};

const pulse = { path: "pulse", holds: "the Pulse library the generated code runs on" };

export async function pulseCsharpSources(cwd = process.cwd()): Promise<readonly ToolSource[]> {
  if (checkoutHome(cwd)) return [
    { ...palcsSource, places: [...palcsSource.places, pulse] },
    fstarSource(palcsFStar.commit, palcsFStar.commit, { head: palcsFStar.head, other: palcsFStar.merged, name: "pal-csharp", email: "pal-csharp@invalid", date: "2000-01-01T00:00:00Z" }),
  ];
  return [
    palcsSource,
    { name: palcsPulsePin.tool, title: "pal-csharp's Pulse library", repository: palcsPulsePin.source, version: palcsPulsePin.version, commit: palcsPulsePin.version, places: [pulse] },
    fstarSource(palcsNightly.tag, palcsNightly.commit),
  ];
}
