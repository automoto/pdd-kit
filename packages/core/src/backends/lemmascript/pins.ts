// The pins of LemmaScript's tools. It imports nothing, since the committed trust gate reads the lemmascript pin too.

/** The `lemmascript` npm release the backend is pinned to, and the commits of LemmaScript's tag and of Velvet's `lemma2` branch it needs beside it. */
export const lscPin = {
  version: "0.6.19",
  tag: "v0.6.19",
  commit: "b360450d23a5b82be14dd40a7e6d861cc537b5b0",
  velvetCommit: "22ed7829f4a90e786eed9b193d29fe46e61fe949",
  mathlib: "5ed2965256430c3649e86755f9576b54eca72435",
  lean: "leanprover/lean4:v4.34.0",
} as const;

/** The ts-morph the pinned lsc carries in its package, whose TypeScript compiler the soundness checks read the unit with. */
export const lscTsMorph = "25.0.1";
