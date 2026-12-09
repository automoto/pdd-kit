import { chmod, mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { lscPin } from "../../src/backends/lemmascript/lsc.ts";
import { writeTrustGate } from "../../src/backends/trust-kit/file.ts";

const fixtures = fileURLToPath(new URL("../fixtures/lemmascript/", import.meta.url));
const pddKit = fileURLToPath(new URL("../../bin/pdd-kit.mjs", import.meta.url));

/** Puts a fake `lsc` and a fake `lake` on PATH, with this checkout's `pdd-kit`, and returns what restores PATH. */
export async function fakeTools(): Promise<() => void> {
  const bin = await mkdtemp(join(tmpdir(), "pdd-kit-fake-lemmascript-"));
  await writeFile(join(bin, "lake"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(fixtures, "lake.mjs"))} "$@"\n`);
  await chmod(join(bin, "lake"), 0o755);
  // The fake lsc as npm installs the real one: the bin of a lemmascript package at the pin, linked from bin/lsc, with
  // ts-morph beside the package in its node_modules, where the checks load it from. This checkout's devDependency is
  // the version the pinned lsc carries (see the test that compares them).
  const pkg = join(bin, "node_modules", "lemmascript");
  await mkdir(join(pkg, "tools", "dist"), { recursive: true });
  await writeFile(join(pkg, "package.json"), JSON.stringify({ name: "lemmascript", version: lscPin.version, bin: { lsc: "tools/dist/lsc.js" } }));
  await writeFile(join(pkg, "tools", "dist", "lsc.js"), `#!/usr/bin/env node\nimport(${JSON.stringify(pathToFileURL(join(fixtures, "lsc.mjs")).href)});\n`, { mode: 0o755 });
  await symlink(join(pkg, "tools", "dist", "lsc.js"), join(bin, "lsc"));
  await mkdir(join(bin, "node_modules", "ts-morph"), { recursive: true });
  await writeFile(join(bin, "node_modules", "ts-morph", "index.js"), `module.exports = require(${JSON.stringify(createRequire(import.meta.url).resolve("ts-morph"))});\n`);
  await writeFile(join(bin, "pdd-kit"), `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(pddKit)} "$@"\n`);
  await chmod(join(bin, "pdd-kit"), 0o755);
  const path = process.env.PATH;
  const elanHome = process.env.ELAN_HOME;
  // Only the fake tools and the directory of node itself: a real lsc or lake on the machine can't answer.
  process.env.PATH = `${bin}${delimiter}${dirname(process.execPath)}${delimiter}/usr/bin${delimiter}/bin`;
  process.env.ELAN_HOME = await fakeElanHome();
  return () => {
    process.env.PATH = path;
    if (elanHome === undefined) delete process.env.ELAN_HOME;
    else process.env.ELAN_HOME = elanHome;
  };
}

/**
 * An ELAN_HOME with the pinned Lean toolchain's folder, as pdd-kit's pinned Lean install leaves it as far as the checks
 * look: a `bin/lean`, and a `bin/lake`, the one every lake pdd-kit runs is, which runs `lake` (by default the fake lake
 * of fixtures/lemmascript).
 */
export async function fakeElanHome(lake = `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(join(fixtures, "lake.mjs"))} "$@"\n`): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), "pdd-kit-fake-elan-"));
  const bin = join(home, "toolchains", "leanprover--lean4---v4.34.0", "bin");
  await mkdir(bin, { recursive: true });
  // This system's names for them, which the checks ask for: lean.exe and lake.exe on Windows.
  const exe = process.platform === "win32" ? ".exe" : "";
  await writeFile(join(bin, `lean${exe}`), "#!/bin/sh\n");
  await writeFile(join(bin, `lake${exe}`), lake);
  await chmod(join(bin, `lean${exe}`), 0o755);
  await chmod(join(bin, `lake${exe}`), 0o755);
  return home;
}

export type FakeUnit = {
  report: unknown;
  refuse?: string;
  gen?: Record<string, string>;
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
export async function lemmascriptProject(options: { files?: Record<string, string>; units?: Record<string, FakeUnit>; version?: string } = {}): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), "pdd-kit-lemmascript-project-"));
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
  files["lsc-fake.json"] = JSON.stringify({ version: options.version ?? "0.6.6", files: units });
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
