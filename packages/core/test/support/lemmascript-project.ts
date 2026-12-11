import { chmod, mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { lscPin } from "../../src/backends/lemmascript/lsc.ts";
import { lscLockFile } from "../../src/backends/lemmascript/lsc-lock.ts";
import { writeTrustGate } from "../../src/backends/trust-kit/file.ts";
import { temporary } from "./hermetic.ts";
import { writeStandIn } from "./stand-in.ts";

const fixtures = fileURLToPath(new URL("../fixtures/lemmascript/", import.meta.url));
const pddKit = fileURLToPath(new URL("../../bin/pdd-kit.mjs", import.meta.url));

/**
 * A stand-in for the pinned lemmascript package as npm installs it where pdd-kit does, in the tools folder `tools`: the
 * package at the pin, whose lsc entry runs `script`, linked from node_modules/.bin/lsc, with ts-morph beside it, this
 * checkout's devDependency, the version the pinned lsc carries (see the test that compares them), and the pinned lockfile
 * beside it, as `npm ci` leaves the folder. Returns the entry's real path, which the gate and the checks run with Node.js.
 */
export async function fakeLscPackage(tools: string, script: string): Promise<string> {
  const home = join(tools, "lemmascript", lscPin.version);
  const pkg = join(home, "node_modules", "lemmascript");
  await mkdir(join(pkg, "tools", "dist"), { recursive: true });
  await writeFile(join(pkg, "package.json"), JSON.stringify({ name: "lemmascript", version: lscPin.version, bin: { lsc: "tools/dist/lsc.js" } }));
  await writeFile(join(pkg, "tools", "dist", "lsc.js"), `#!/usr/bin/env node\n${script}\n`, { mode: 0o755 });
  await mkdir(join(home, "node_modules", ".bin"));
  await symlink(join(pkg, "tools", "dist", "lsc.js"), join(home, "node_modules", ".bin", "lsc"));
  await mkdir(join(home, "node_modules", "ts-morph"), { recursive: true });
  await writeFile(join(home, "node_modules", "ts-morph", "index.js"), `module.exports = require(${JSON.stringify(createRequire(import.meta.url).resolve("ts-morph"))});\n`);
  await writeFile(join(home, "package-lock.json"), await readFile(lscLockFile));
  return realpath(join(pkg, "tools", "dist", "lsc.js"));
}

/**
 * Installs a fake `lsc` where pdd-kit installs the pinned one, in a PDD_KIT_TOOLS_HOME of its own, and puts a fake `lake`
 * on PATH, with this checkout's `pdd-kit`; returns what restores PATH and PDD_KIT_TOOLS_HOME.
 */
export async function fakeTools(): Promise<() => void> {
  const bin = temporary("pdd-kit-fake-lemmascript-");
  await writeFile(join(bin, "lake"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(fixtures, "lake.mjs"))} "$@"\n`);
  await chmod(join(bin, "lake"), 0o755);
  const tools = join(bin, "tools");
  await fakeLscPackage(tools, `import(${JSON.stringify(pathToFileURL(join(fixtures, "lsc.mjs")).href)});`);
  await writeFile(join(bin, "pdd-kit"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(pddKit)} "$@"\n`);
  await chmod(join(bin, "pdd-kit"), 0o755);
  const path = process.env.PATH;
  const elanHome = process.env.ELAN_HOME;
  const toolsHome = process.env.PDD_KIT_TOOLS_HOME;
  // Only the fake tools and the directory of node itself: a real lsc or lake on the machine can't answer.
  process.env.PATH = `${bin}${delimiter}${dirname(process.execPath)}${delimiter}/usr/bin${delimiter}/bin`;
  process.env.ELAN_HOME = await fakeElanHome();
  process.env.PDD_KIT_TOOLS_HOME = tools;
  return () => {
    process.env.PATH = path;
    for (const [name, value] of [["ELAN_HOME", elanHome], ["PDD_KIT_TOOLS_HOME", toolsHome]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

/**
 * An ELAN_HOME with the pinned Lean toolchain's folder, as pdd-kit's pinned Lean install leaves it as far as the checks
 * look: a `bin/lean`, and a `bin/lake`, the one every lake pdd-kit runs is, which runs `lake` (by default the fake lake
 * of fixtures/lemmascript). Each is a stand-in program: on Windows, `lean.exe` and `lake.exe`, the names the checks ask
 * for, run the script beside them.
 */
export async function fakeElanHome(lake = `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(fixtures, "lake.mjs"))} "$@"\n`): Promise<string> {
  const home = temporary("pdd-kit-fake-elan-");
  const bin = join(home, "toolchains", "leanprover--lean4---v4.34.0", "bin");
  await mkdir(bin, { recursive: true });
  writeStandIn(join(bin, "lean"), "#!/bin/sh\n");
  writeStandIn(join(bin, "lake"), lake);
  return home;
}

export type FakeUnit = {
  report: unknown;
  refuse?: string;
  gen?: Record<string, string>;
  /** One other way gen tries to change the file system or start a program, by name (see the fake lsc's `attempts`). */
  attempt?: string;
  /** Paths gen says it wrote without writing them, with a line of a made-up nonce. */
  say?: string[];
  /** What `lsc info --typed` prints: the unit's Typed IR summary, with its type declarations. */
  info?: unknown;
  claims?: unknown;
  /** What the fake lsc warns, on standard error, while it runs that command, and still exits 0. */
  warn?: Partial<Record<"extract" | "gen" | "claimcheck", string>>;
};

export const clampSource = [
  "//@ requires lo <= hi",
  "//@ ensures \\result >= lo",
  "export function clamp(x: number, lo: number, hi: number): number {",
  "  return x < lo ? lo : x > hi ? hi : x;",
  "}",
  "",
].join("\n");

export const clampReport = {
  functions: [{ name: "clamp", line: 3, params: [{ name: "x", tsType: "number" }, { name: "lo", tsType: "number" }, { name: "hi", tsType: "number" }], returnType: "number", requires: ["lo <= hi"], ensures: ["\\result >= lo"], contract: [] }],
  externs: [],
};

export const clampDefinition = "import «clamp.types»\n\nmethod clamp (x : Int) (lo : Int) (hi : Int) returns (res : Int)\n  requires require_1: (lo ≤ hi : Prop)\n  do\n    return Pure.clamp x lo hi\n";
export const clampProof = "import «clamp.def»\n\nprove_correct clamp by\n  velvet_vcgen [clamp] with finish\n";

/** One constant as Lean's audit program prints it. */
export const auditRecord = (name: string, module: string, kind: string, fields: { type?: string; value?: string | null; axioms?: string[]; extern?: boolean; implemented_by?: string | null } = {}) => JSON.stringify({
  name, user_name: name, module, kind, declared: true, levels: [], type: fields.type ?? "Prop", value: fields.value ?? null, type_uses: [], value_uses: [],
  extern: fields.extern ?? false, implemented_by: fields.implemented_by ?? null, axioms: fields.axioms ?? [],
});

/** The line Lean's audit program prints after a theorem `<f>.spec` whose type its kernel finds definitionally equal to the def `<f>.spec_triple`. */
export const statesLine = (name: string) => JSON.stringify({ states: { theorem: `${name}.spec`, def: `${name}.spec_triple` } });

/** What the fake lake's audit prints for clamp proved: the theorem `prove_correct clamp` states, of the generated triple's statement. */
export const clampAudit = [
  auditRecord("clamp.spec_triple", "«clamp.def»", "def", { value: "∀ (x lo hi : Int), triple of clamp" }),
  auditRecord("clamp.spec", "«clamp.proof»", "theorem", { type: "∀ (x lo hi : Int), triple of clamp", axioms: ["propext"] }),
  statesLine("clamp"),
].join("\n");

/** A TypeScript package set up for the LemmaScript backend: its Lake package at its root beside package.json, `files`, and the fake lsc's answers. The default project holds clamp.ts with its generated and hand-written Lean files. */
export async function lemmascriptProject(options: { files?: Record<string, string>; units?: Record<string, FakeUnit>; version?: string; extractMillis?: number } = {}): Promise<string> {
  const cwd = temporary("pdd-kit-lemmascript-project-");
  const files: Record<string, string> = {
    "package.json": "{ \"name\": \"fixture\", \"type\": \"module\" }\n",
    "lakefile.lean": "import Lake\nopen Lake DSL\npackage fixture\nlean_lib Src where\n  srcDir := \"src\"\n",
    "lean-toolchain": "leanprover/lean4:v4.34.0\n",
    "src/clamp.ts": clampSource,
    "src/clamp.def.lean": clampDefinition,
    "src/clamp.proof.lean": clampProof,
    "fake-audit.jsonl": `${clampAudit}\n`,
    ...options.files,
  };
  const units: Record<string, FakeUnit> = options.units ?? { "src/clamp.ts": { report: clampReport, gen: { "src/clamp.def.lean": clampDefinition } } };
  files["lsc-fake.json"] = JSON.stringify({ version: options.version ?? "0.6.19", files: units, ...options.extractMillis === undefined ? {} : { extractMillis: options.extractMillis } });
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, path)), { recursive: true });
    await writeFile(join(cwd, path), content);
  }
  // The trust gate a project commits, which prove under CI checks is current.
  await writeTrustGate(join(cwd, ".github", "pdd-kit"), "lemmascript");
  return cwd;
}

/** Runs `run` with `cwd` as the current directory, where the backend finds its project. */
export async function inProject<T>(cwd: string, run: () => Promise<T>): Promise<T> {
  const before = process.cwd();
  process.chdir(cwd);
  try {
    return await run();
  } finally {
    process.chdir(before);
  }
}

export const calls = async (cwd: string) => (await readFile(join(cwd, "lsc-calls.log"), "utf8").catch(() => "")).split("\n").filter(Boolean);
