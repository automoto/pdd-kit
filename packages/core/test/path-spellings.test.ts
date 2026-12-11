/**
 * The spelling harness. One file can be named many ways: through a link to its project, under a link to a folder above
 * it (as macOS's temporary folder is), through a link inside the project, in another case where names compare without
 * case, or by its Windows 8.3 short name. Each entry point here that compares, collects or shows a project's files runs
 * on one project named each of those ways, and must print what it prints for the project named as created, but for how
 * the project's own folder is written: nothing counted twice, no input dropped, no comment left on nothing.
 *
 * Where an entry point still prints something else for one way of naming, knownDifferences says so and why, and the
 * harness checks that it still does: once the entry point is fixed, its entry has to go, so the list only shrinks.
 */
import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { lscPin } from "../src/backends/lemmascript/lsc.ts";
import { lemmascriptTrust, lscTypeScript } from "../src/backends/lemmascript/trust.ts";
import { palTrust } from "../src/backends/pulse-c/trust.ts";
import { palcsTrust } from "../src/backends/pulse-csharp/trust.ts";
import { specQualityTools } from "../src/backends/spec-quality-tools.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { extern, fakeLscTools, fakeRun, fn, provedAudit, record } from "./support/lemmascript-gate.ts";
import { fakeElanHome } from "./support/lemmascript-project.ts";
import { external, iface, palcsOut, palOut, proved, targetMessages, testPalHeader } from "./support/pal-output.ts";
import { projectSpellings, type Spelling } from "./support/spellings.ts";
import { writeStandIn } from "./support/stand-in.ts";

// pulse-c's gate reads the build as $CC with $CPPFLAGS and $CFLAGS; here that is the system's cc with no flags.
for (const name of ["CC", "CPPFLAGS", "CFLAGS"]) delete process.env[name];

// Windows has no cc. There, a stand-in cc first on PATH runs clang, as the trust-gate tests' does.
if (process.platform === "win32") {
  const bin = temporary("pdd-kit-spellings-cc-");
  process.on("exit", () => rmSync(bin, { recursive: true, force: true }));
  writeStandIn(join(bin, "cc"), "#!/bin/sh\nexec clang --target=x86_64-w64-mingw32 \"$@\"\n");
  process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
}

// LemmaScript's gate runs Lean only through the pinned toolchain, which a set-up machine has under ELAN_HOME.
process.env.ELAN_HOME = await fakeElanHome();

// And lsc only as the pinned package pdd-kit installs in its tools folder, never one on PATH: a stand-in there, whose
// runs fakeRun answers. The test that needs TypeScript's compiler reads the one the real pinned lsc carries, where pdd-kit
// installed it on this machine.
const installedTools = await fakeLscTools();

const signal = new AbortController().signal;

/**
 * The entry points that still print something else for one way of naming the project, each keyed by the entry point and
 * that way's name, with why. Each must still differ; one that no longer does is fixed, and its entry goes.
 */
const knownDifferences: Record<string, string> = {
  "the pulse-c trust account / through a link, with its files named as created": "palTrust keys the files a compiler opened by their paths as given, so lib/quad.c is two files and its function is defined twice, and the spec header's TRUSTED comment is left on nothing.",
  "the pulse-c trust account / as created, with its files named through a link": "palTrust keys the files a compiler opened by their paths as given, so lib/quad.c is two files and its function is defined twice, and the spec header's TRUSTED comment is left on nothing.",
  "the pulse-c trust account / with its files named through alias, a link inside it to lib": "palTrust keys the files a compiler opened by their paths as given, so lib/quad.c is two files and its function is defined twice, and the spec header's TRUSTED comment is left on nothing.",
  "the LemmaScript trust account, with an import / with its files named through alias, a link inside it to lib": "the gate runs lsc on a file by the path it was given, and the pinned lsc reads a file in its tsconfig.json's project only when that project lists it by that very path (SourceProjects.load), so alias/price.ts and alias/bump.ts each get a project of their own, and the import stays MISSING: fail-closed",
  "mutate / with its files named through alias, a link inside it to lib": "mutate records an --input by its path as written, so an input named through a link inside the project is recorded under the link's name, and a gate that names the file as created doesn't find it.",
};

/** A scratch project of `files`, and the ways to name it, with `alias` a link inside it to its folder `lib`. */
async function spelledProject(t: TestContext, files: Record<string, string>): Promise<{ root: string; spellings: Spelling[] }> {
  const scratch = temporary("pdd-kit-spellings-");
  const links = temporary("pdd-kit-spelling-links-");
  t.after(() => Promise.all([rm(scratch, { recursive: true, force: true }), rm(links, { recursive: true, force: true })]));
  const root = join(scratch, "project-folder");
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  const spellings = await projectSpellings(root, links, { alias: "alias", aliased: "lib" });
  return { root: spellings[0]!.root, spellings };
}

/** `text` with each way of writing the project's folder in `spellings` written `<project>`, longest first. */
function shown(text: string, spellings: readonly Spelling[]): string {
  const folders = [...new Set(spellings.flatMap(spelling => [spelling.root, spelling.file("")]).map(folder => folder.replace(/[\\/]+$/, "")))];
  return folders.sort((a, b) => b.length - a.length).reduce((shownText, folder) => shownText.split(folder).join("<project>"), text);
}

/**
 * Runs `entry` on the project named each way in `spellings`, and checks each prints what it prints named as created,
 * once the project's folder is written alike, or still differs where knownDifferences says it does.
 */
async function sameForEverySpelling(t: TestContext, entry: string, spellings: readonly Spelling[], run: (spelling: Spelling) => Promise<string>): Promise<void> {
  const [created, ...others] = spellings;
  const expected = shown(await run(created!), spellings);
  for (const spelling of others) {
    await t.test(spelling.name, async () => {
      const printed = shown(await run(spelling), spellings);
      const known = knownDifferences[`${entry} / ${spelling.name}`];
      if (known === undefined) assert.equal(printed, expected, `${entry}, the project named ${spelling.name}, prints something else than named as created`);
      else assert.notEqual(printed, expected, `${entry} now prints the same, the project named ${spelling.name}: remove its entry from knownDifferences (${known})`);
    });
  }
}

test("the pulse-c trust account reads the same files, links the same definitions and matches the same TRUSTED comments however the project is named", async t => {
  const { root, spellings } = await spelledProject(t, {
    "lib/pal.h": testPalHeader,
    "lib/pal_specs.h": "#include \"pal.h\"\n#include <stdint.h>\n\n// TRUSTED: the platform's doubling is audited\nint32_t ext_double(int32_t x)\n    _requires(x < 100)\n    _ensures(return == x * 2);\n",
    "lib/quad.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t ext_double(int32_t x);\n\nint32_t quad(int32_t x)\n{\n    return ext_double(ext_double(x));\n}\n",
  });
  const doubling = "(Int32.v ret_ext_double) == (Int32.v var_x) * 2";
  await palOut(root, [
    { file: "Func_quad.fst", text: proved("quad"), fsti: iface("quad", "True"), messages: targetMessages("Func_quad"), decl: "quad", from: "lib/quad.c", line: 5, end: [8, 0] },
    { file: "Func_ext_double.fst", text: external("ext_double", doubling), fsti: iface("ext_double", doubling, true), messages: targetMessages("Func_ext_double"), decl: "ext_double", from: "lib/quad.c", line: 3, end: [3, 27] },
  ]);
  await palOut(root, [{ file: "Func_ext_double.fst", text: external("ext_double", doubling), fsti: iface("ext_double", doubling, true), decl: "ext_double", from: "lib/pal_specs.h", line: 5, end: [5, 27] }], { out: "spec" });
  const created = await palTrust({ runs: [{ files: [join(root, "lib/quad.c")], specs: [{ file: join(root, "lib/pal_specs.h"), out: join(root, "spec") }], out: join(root, "out") }], root });
  assert.equal(created.ok, true, created.text);
  await sameForEverySpelling(t, "the pulse-c trust account", spellings, async spelling => (await palTrust({
    runs: [{ files: [spelling.file("lib/quad.c")], specs: [{ file: spelling.file("lib/pal_specs.h"), out: spelling.file("spec") }], out: spelling.file("out") }],
    root: spelling.root,
  })).text);
});

test("the pulse-csharp trust account matches the Release build's files to what palcs read the same way however the project is named", async t => {
  const { root, spellings } = await spelledProject(t, {
    "lib/Inc.cs": "using PalLang;\n\npublic static class Inc\n{\n    // TRUSTED: F*'s own successor\n    [SpecOp(\"M.succ\")]\n    public static int Succ(int x) => x + 1;\n\n    [Bind(\"M.pred\")]\n    public static int Pred(int x) => x - 1;\n}\n",
  });
  await palcsOut(root, [], { "Func_Inc_Succ.fst": "module Func_Inc_Succ\n" });
  const account = (spelling: Spelling) => palcsTrust({
    files: [spelling.file("lib/Inc.cs")],
    out: spelling.file("out"),
    root: spelling.root,
    palcs: "unused",
    markers: [6, 9].map(line => ({ kind: "attribute" as const, file: spelling.file("lib/Inc.cs"), line, name: "SpecOpAttribute" })),
    build: { project: spelling.file("Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [spelling.file("lib/Inc.cs")], usings: "", sdk: "10.0.405" },
    project: spelling.file("Unit.csproj"),
  });
  const created = await account(spellings[0]!);
  assert.match(created.text, /^justified {2}.* {2}lib\/Inc\.cs:6 {2}\/\/ TRUSTED: F\*'s own successor$/m, created.text);
  assert.match(created.text, /^MISSING {4}.* {2}lib\/Inc\.cs:9 /m, created.text);
  await sameForEverySpelling(t, "the pulse-csharp trust account", spellings, async spelling => (await account(spelling)).text);
});

test("the LemmaScript trust account shows each file by one path however the project is named", async t => {
  const { spellings } = await spelledProject(t, {
    "package.json": "{}\n",
    "lakefile.lean": "",
    "lean-toolchain": "leanprover/lean4:v4.34.0\n",
    "lib/bump.ts": "//@ ensures \\result >= x\nexport function bump(x: number): number {\n  return x + 1;\n}\n",
    "lib/bump.def.lean": "",
    "lib/bump.proof.lean": "",
  });
  const answers = { extract: { "bump.ts": { functions: [fn("bump")], externs: [] } }, audit: { bump: provedAudit("bump", "bump") } };
  const [created] = spellings;
  const account = async (spelling: Spelling) => (await lemmascriptTrust({
    files: [spelling.file("lib/bump.ts")],
    root: spelling.root,
    auditProgram: "PddKitAudit.lean",
    run: fakeRun(answers),
  })).text;
  assert.match(await account(created!), /^proved {5}bump {2}lib\/bump\.ts {2}/m);
  await sameForEverySpelling(t, "the LemmaScript trust account", spellings, account);
});

/** The TypeScript compiler the pinned lsc carries, where pdd-kit installed it, which the LemmaScript gate reads imports with. */
const typescript = lscTypeScript({ PDD_KIT_TOOLS_HOME: installedTools });

test("the LemmaScript trust account proves a function imported from a file it checks, however the project is named", { skip: typescript === undefined ? `the pinned lsc ${lscPin.version} isn't installed in ${installedTools}, so TypeScript's compiler it carries isn't there` : false }, async t => {
  const { spellings } = await spelledProject(t, {
    "package.json": "{}\n",
    // One project holds both files, as lsc must read them for the import's contract to be the one bump.ts proves.
    "tsconfig.json": `${JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "ESNext", moduleResolution: "bundler" }, include: ["lib/**/*.ts"] })}\n`,
    "lakefile.lean": "",
    "lean-toolchain": "leanprover/lean4:v4.34.0\n",
    "lib/bump.ts": "//@ ensures \\result >= x\nexport function bump(x: number): number {\n  return x + 1;\n}\n",
    "lib/price.ts": "import { bump } from \"./bump\";\n\n//@ ensures \\result >= x\nexport function total(x: number): number {\n  return bump(x);\n}\n",
    "lib/bump.def.lean": "",
    "lib/bump.proof.lean": "",
    "lib/price.def.lean": "",
    "lib/price.proof.lean": "",
    "lib/price.types.lean": "",
  });
  const answers = {
    extract: { "price.ts": { functions: [fn("total")], externs: [{ ...extern("bump", ["\\result >= x"]), params: [{ name: "x", tsType: "number", type: { kind: "int" } }] }] }, "bump.ts": { functions: [{ ...fn("bump"), ensures: ["\\result >= x"], params: [{ name: "x", tsType: "number", type: { kind: "int" } }], tsParams: [{ kind: "simple", binds: ["x"] }] }], externs: [] } },
    audit: { price: [...provedAudit("price", "total", ["propext", "bump_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] })], bump: provedAudit("bump", "bump") },
  };
  const [created] = spellings;
  // Both files are named the way under test, so the import TypeScript resolves names the imported file as the gate was
  // given it, whichever way that is.
  const account = async (spelling: Spelling) => (await lemmascriptTrust({
    files: [spelling.file("lib/price.ts"), spelling.file("lib/bump.ts")],
    root: spelling.root,
    auditProgram: "PddKitAudit.lean",
    run: fakeRun(answers),
    typescript: typescript!,
  })).text;
  assert.match(await account(created!), /^proved {5}bump {2}imported from lib\/bump\.ts, which this gate checks too$/m);
  await sameForEverySpelling(t, "the LemmaScript trust account, with an import", spellings, account);
  const throughAlias = spellings.find(spelling => spelling.name === "with its files named through alias, a link inside it to lib")!;
  assert.match(await account(throughAlias), /^MISSING {4}imported bump, which this gate checks in lib\/bump\.ts, but lsc reads the two in no one project/m);
});

const posix = { skip: process.platform === "win32" ? "the check is a POSIX shell command" : false };

test("mutate names a run's files and inputs, and the spec-quality gate judges its report, the same way however the project is named", posix, async t => {
  const { root, spellings } = await spelledProject(t, {
    "lib/inc.js": "export function increment(x) {\n  if (x < 0) return 0;\n  return x + 1;\n}\n",
    "lib/cases.json": "[[2, 3]]\n",
    "check.mjs": "import { readFileSync } from 'node:fs';\nimport { increment } from './lib/inc.js';\nfor (const [x, y] of JSON.parse(readFileSync('lib/cases.json', 'utf8'))) if (increment(x) !== y) process.exit(1);\n",
  });
  const scratch = temporary("pdd-kit-spellings-runs-");
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const { mutate } = specQualityTools("model", []);
  const node = JSON.stringify(process.execPath);
  let runs = 0;
  // mutate writes only to a file named through no link, so its target is named as created when the files are named through the alias.
  const target = (spelling: Spelling) => spelling.file("lib/inc.js").includes(`${join("alias", "inc.js")}`) ? join(root, "lib/inc.js") : spelling.file("lib/inc.js");
  const mutated = async (spelling: Spelling) => {
    const out = join(scratch, `report-${runs++}.json`);
    const printed = await mutate.run(["--kind", "code", "--check", `${node} check.mjs`, "--work", join(scratch, `work-${runs}`), "--out", out, "--root", spelling.root, "--seed", "s1", "--input", spelling.file("check.mjs"), "--input", spelling.file("lib/cases.json"), target(spelling)], signal);
    const report = JSON.parse(await readFile(out, "utf8")) as { files: unknown; inputs: unknown; root: string };
    // What the run measured of the machine and the check's time differs from run to run, so it isn't compared: the time
    // limit too, which without --timeout is ten times the unmutated check's time.
    const measured = /^(Check: |Ran \d+ at a time|Time limit: )/;
    const verdict = printed.split(out).join("<report>").split("\n").filter(line => !measured.test(line)).join("\n");
    return { out, text: [verdict, JSON.stringify({ files: report.files, inputs: report.inputs, root: report.root })].join("\n") };
  };
  await sameForEverySpelling(t, "mutate", spellings, async spelling => (await mutated(spelling)).text);
  const { out } = await mutated(spellings[0]!);
  await sameForEverySpelling(t, "the spec-quality gate", spellings, async spelling => {
    let printed = "";
    const code = await runTool("verus", "spec-quality", ["--phase", "prove", "--unit", "Increment", "--spec", spelling.file("lib/inc.js"), "--report", out, "--root", spelling.root], { out: text => { printed += text; }, err: text => { printed += text; } }, signal);
    return `exit ${code}\n${printed}`;
  });
});
