import { fstarSource } from "../fstar-kit/source.ts";
import { fixedSources, type ToolSource } from "../source.ts";
import { palPin } from "./pal.ts";
import { fstarPin } from "./toolchain.ts";

/** PAL at the commit pdd-kit builds: the C front end, the passes that annotate and translate it, and the Palow library. */
export const palSource: ToolSource = {
  name: "pal",
  title: "PAL",
  repository: palPin.source,
  version: palPin.version,
  commit: palPin.version,
  places: [
    { path: "cpp", holds: "the clang front end: how PAL reads C, and the C constructs it reports as not supported" },
    { path: "src/pass", holds: "the passes that annotate and translate C; emit_palow.rs reports each body, contract or declaration Palow can't translate" },
    { path: "test", holds: "PAL's tests: C it annotates and verifies, and C it refuses" },
    { path: "examples", holds: "annotated C programs" },
    { path: "pulse", holds: "the Palow library the generated Pulse runs on" },
    { path: "doc", holds: "the documentation at this commit, a reference that the tests and the code outrank" },
  ],
  refusals: "git grep -n -E 'not supported|not translated|is skipped|weakened' -- cpp src",
};

/** pulse-c's sources: PAL, then F* with Pulse at the release pdd-kit installs. */
export const pulseCSources = fixedSources([palSource, fstarSource(fstarPin.version, fstarPin.commit)]);
