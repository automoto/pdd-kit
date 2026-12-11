import { leanToolchainSource } from "../lean-kit/toolchain.ts";
import { fixedSources, type ToolSource } from "../source.ts";
import { lscPin } from "./lsc.ts";

/** LemmaScript's own repository at the tag its npm release is built from: `lsc`, its tests, and the Lean library generated code runs on. */
export const lemmascriptToolSource: ToolSource = {
  name: "lemmascript",
  title: "LemmaScript",
  repository: "https://github.com/midspiral/LemmaScript",
  version: lscPin.version,
  commit: lscPin.commit,
  places: [
    { path: "tools/src", holds: "lsc: how it reads TypeScript (extract.ts, transform.ts), what it emits for Lean (lean-emit.ts), and the errors it gives for what it refuses" },
    { path: "tools/tests", holds: "lsc's own tests, each construct translated or refused with its message" },
    { path: "tools/fixtures", holds: "the TypeScript those tests feed lsc, refused programs among them" },
    { path: "examples", holds: "TypeScript lsc translates, each with its generated Lean and, for many, a finished proof" },
    { path: "LemmaScript", holds: "the Lean library generated code uses" },
    { path: "SUBSET.md", holds: "the subset as its authors describe it, a reference that the code and the tests outrank" },
  ],
  refusals: "git grep -n -E 'ERROR|throw new Error|unsupported|not supported' -- tools/src",
};

/** Velvet at the commit LemmaScript's Lean path needs: the library a generated method's proof runs on. */
export const velvetSource: ToolSource = {
  name: "velvet",
  title: "Velvet",
  repository: "https://github.com/namin/velvet",
  version: lscPin.velvetCommit,
  commit: lscPin.velvetCommit,
  places: [
    { path: "Velvet", holds: "the library: its method syntax, its weakest-precondition rules and its tactics" },
    { path: "CaseStudies", holds: "programs proven with it" },
  ],
};

/** Mathlib at the commit LemmaScript's lake-manifest.json pins. */
export const mathlibSource: ToolSource = {
  name: "mathlib",
  title: "Mathlib",
  repository: "https://github.com/leanprover-community/mathlib4",
  version: lscPin.mathlib,
  commit: lscPin.mathlib,
  places: [
    { path: "Mathlib", holds: "the library's definitions and lemmas" },
    { path: "MathlibTest", holds: "tests of its tactics and notations" },
  ],
};

/** LemmaScript's sources: lsc itself, then Velvet, the Lean toolchain it pins, and Mathlib. */
export const lemmascriptSources = fixedSources([lemmascriptToolSource, velvetSource, leanToolchainSource(lscPin.lean)!, mathlibSource]);
