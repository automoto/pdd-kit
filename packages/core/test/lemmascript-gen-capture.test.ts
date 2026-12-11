import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";

import { generateLean } from "../src/backends/lemmascript/lsc.ts";
import { lscHome, lscPackage } from "../src/backends/lemmascript/lsc-package.ts";
import { lscPin } from "../src/backends/lemmascript/pins.ts";
import { realPathAsStored } from "../src/workflows/lib/repository-paths.ts";
import { temporary } from "./support/hermetic.ts";

/**
 * pdd-kit takes the Lean `lsc gen` generates without letting it write (generateLean): this runs the pinned lsc both
 * ways on one project, which reads a tsconfig path, a lemmascript.json and an import, and holds the two byte for byte
 * alike, so a pin that changes either side fails here. It needs the pinned lsc where pdd-kit installs it, so it runs
 * where that is, as the LemmaScript proofs job: PDD_KIT_REAL_LEMMASCRIPT=1.
 */
const skip = process.env.PDD_KIT_REAL_LEMMASCRIPT === "1" ? false : "set PDD_KIT_REAL_LEMMASCRIPT=1 to run the pinned lsc both ways";

const files: Record<string, string> = {
  "package.json": '{ "name": "equal", "type": "module" }\n',
  "tsconfig.json": '{ "compilerOptions": { "strict": true, "target": "ES2022", "module": "NodeNext", "moduleResolution": "NodeNext", "baseUrl": ".", "paths": { "@lib/*": ["src/lib/*"] } } }\n',
  "lemmascript.json": "{}\n",
  "src/lib/bounds.ts": ["//@ verify", "export function lower(lo: number, hi: number): number {", "  //@ requires lo <= hi", "  //@ ensures \\result === lo", "  return lo;", "}", ""].join("\n"),
  "src/clamp.ts": [
    'import { lower } from "@lib/bounds.js";', "",
    "//@ verify", "export function clamp(x: number, lo: number, hi: number): number {", "  //@ requires lo <= hi", "  //@ ensures \\result >= lo && \\result <= hi", "  if (x < lo) return lo;", "  if (x > hi) return hi;", "  return x;", "}", "",
    "//@ verify", "export function floorOf(lo: number, hi: number): number {", "  //@ requires lo <= hi", "  //@ ensures \\result === lo", "  return lower(lo, hi);", "}", "",
  ].join("\n"),
};

test("the Lean taken from lsc gen without letting it write is byte for byte what lsc gen writes in a copy of the project, with a tsconfig path, lemmascript.json and an import", { skip }, async t => {
  const root = realPathAsStored(temporary("pdd-kit-lsc-equal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "project");
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(project, path)), { recursive: true });
    await writeFile(join(project, path), text);
  }
  const copy = join(root, "copy");
  await cp(project, copy, { recursive: true });
  const generated = await generateLean(join(project, "src", "clamp.ts"), project, AbortSignal.timeout(120_000));
  assert.equal(generated.refused, undefined, generated.refused);
  assert.deepEqual((await readdir(join(project, "src"))).sort(), ["clamp.ts", "lib"], "nothing is written into the project");
  execFileSync(process.execPath, [lscPackage(lscPin.version, lscHome()).entry, "gen", "--backend=lean", "src/clamp.ts"], { cwd: copy, stdio: "pipe", timeout: 120_000 });
  const written = Object.fromEntries(await Promise.all(["clamp.types.lean", "clamp.def.lean"].map(async name => [name, await readFile(join(copy, "src", name), "utf8")] as const)));
  assert.deepEqual(Object.fromEntries([...generated.files].map(([path, text]) => [basename(path), text])), written);
});
