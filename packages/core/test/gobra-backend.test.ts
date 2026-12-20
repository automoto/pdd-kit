import { personalHomes } from "./support/setup.ts";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { gobraPin, gobraZ3Pin, javaRuntimePin } from "../src/backends/gobra-kit/pins.ts";
import { gobraContractClauses, gobraMarkers, scanGoSource } from "../src/backends/gobra/annotations.ts";
import { gobraCommand, gobraErrorLines, parseGobraStats, runGobra } from "../src/backends/gobra/gobra-run.ts";
import { gobra, gobraLayout } from "../src/backends/gobra/index.ts";
import { summarizeStats } from "../src/backends/gobra/report.ts";
import { gobraSoundnessProblems } from "../src/backends/gobra/soundness.ts";
import { gobraSupports } from "../src/backends/gobra/support.ts";
import { goModuleName, goModuleRoot, gobraUnitFiles, isGoFile, isGoSpotFile } from "../src/backends/gobra/unit.ts";
import { registry } from "../src/backends/registry.ts";
import { resolveBackend } from "../src/backends/resolve.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import type { Unit } from "../src/backends/types.ts";
import { setVariables, temporary } from "./support/hermetic.ts";

const signal = () => new AbortController().signal;

test("Gobra is registered, claims go, verifies in place with no wall-clock limit, and configures pins and CI", () => {
  assert.ok(registry.includes(gobra));
  assert.equal(gobra.id, "gobra");
  assert.deepEqual(gobra.languages, ["go"]);
  assert.equal(gobra.setup.layout, gobraLayout);
  assert.equal(gobra.commands.checksTogether, true);
  assert.deepEqual(gobra.skills, ["gobra"]);
  assert.deepEqual(gobra.setup.pins.map(pin => [pin.tool, pin.version]), [
    [gobraPin.tool, gobraPin.version],
    [gobraZ3Pin.tool, gobraZ3Pin.version],
    [javaRuntimePin.tool, javaRuntimePin.version],
  ]);

  const unit: Unit = { name: "SafeMidpoint", language: "go", source: "arith/arith.go::SafeMidpoint", files: ["arith/arith.go"] };
  const check = gobra.commands.check(unit);
  const prove = gobra.commands.prove(unit);
  assert.equal(check.timeoutMs, undefined);
  assert.equal(prove.timeoutMs, undefined);
  const checkScript = check.argv.at(-1)!;
  const proveScript = prove.argv.at(-1)!;
  assert.match(checkScript, /--backend SILICON/);
  assert.match(checkScript, /--overflow/);
  assert.match(checkScript, /--noassumeInjectivityOnInhale/);
  assert.doesNotMatch(checkScript, /--checkConsistency/);
  assert.match(proveScript, /--checkConsistency/);
  assert.match(proveScript, /--gobraDirectory/);
});

test("unit helpers classify Go files, SPOT files, and read go.mod", async () => {
  assert.equal(isGoFile("a.go"), true);
  assert.equal(isGoFile("specs.gobra"), true);
  assert.equal(isGoFile("a.rs"), false);
  assert.equal(isGoSpotFile("a_spots_test.go"), true);
  assert.equal(isGoSpotFile("a_test.go"), false);
  assert.deepEqual(
    gobraUnitFiles({ files: ["pkg/a.go", "README.md", "pkg/a.go"], spots: ["pkg/a_spots_test.go"] }),
    ["pkg/a.go", "pkg/a_spots_test.go"],
  );

  const root = temporary("gobra-mod-");
  const pkgDir = join(root, "pkg", "arith");
  await mkdir(pkgDir, { recursive: true });
  await writeFile(join(root, "go.mod"), 'module "example.com/demo"\n\ngo 1.24\n');
  await writeFile(join(pkgDir, "arith.go"), "package arith\n");
  assert.equal(goModuleRoot(join("pkg", "arith", "arith.go"), root), root);
  assert.equal(goModuleName(root), "example.com/demo");
  // Sibling directory sharing a string prefix with `stop` must not escape `stop`.
  const sibling = `${root}-sibling`;
  await mkdir(join(sibling, "pkg"), { recursive: true });
  await writeFile(join(sibling, "go.mod"), "module example.com/sibling\n");
  assert.equal(goModuleRoot(join(sibling, "pkg", "a.go"), root), root);
});

test("scanGoSource and gobraContractClauses respect Go raw strings, interpreted strings, runes, and block comments", () => {
  const source = [
    "package arith",
    "",
    "// ordinary comment mentioning requires x > 0 and float64 and outline",
    "/* block comment with //@ assume false and import \"unsafe\" */",
    "//@ requires 0 <= lo && lo <= hi",
    "/*@",
    "ensures lo <= res && res <= hi",
    "preserves acc(p)",
    "@*/",
    "func Safe(lo, hi int) (res int) {",
    "\traw := `",
    "//@ assume false",
    "var x float64",
    "`",
    "\tmsg := \"//@ inhale acc(p)\"",
    "\tr := '\"'",
    "\t_, _, _ = raw, msg, r",
    "\treturn lo + (hi-lo)/2",
    "}",
    "",
  ].join("\n");

  const scanned = scanGoSource(source);
  assert.doesNotMatch(scanned.code, /float64/);
  assert.doesNotMatch(scanned.code, /assume/);
  assert.deepEqual(gobraContractClauses(source), [
    "0 <= lo && lo <= hi",
    "lo <= res && res <= hi",
    "acc(p)",
  ]);
  assert.deepEqual(gobraSoundnessProblems("arith.go", source), []);
  assert.deepEqual(gobraMarkers(source), []);
});

test("gobraSoundnessProblems catches every audited Gobra hazard and passes clean Go", () => {
  const clean = "package ok\n\n//@ requires x < 100\n//@ ensures res == x + 1\nfunc Inc(x int) (res int) { return x + 1 }\n";
  assert.deepEqual(gobraSoundnessProblems("ok.go", clean), []);

  const cases: [string, string][] = [
    ["directive", 'package p\nconst s = "##(--noVerify)"\n'],
    ["outline", "package p\nfunc f(a, b int) int {\n//@ outline ( a = a + b )\nreturn a\n}\n"],
    ["float", "package p\nfunc f(x float64) bool { return x == x }\n"],
    ["backend-annotation", "package p\n//@ backend[opaque()]\nfunc f() {}\n"],
    ["cgo", 'package p\nimport "C"\nfunc f() {}\n'],
    ["unsafe", 'package p\nimport "unsafe"\nfunc f() {}\n'],
    ["assume", "package p\nfunc f(x int) {\n//@ assume x > 0\n}\n"],
    ["inhale", "package p\nfunc f(p *int) {\n//@ inhale acc(p)\n}\n"],
  ];

  for (const [kind, text] of cases) {
    const found = gobraSoundnessProblems("bad.go", text);
    assert.ok(found.some(problem => problem.kind === kind), `expected ${kind}, got ${JSON.stringify(found)}`);
  }
});

test("gobraSupports accepts non-existent planned files, refuses unsound existing files, and falls back for state-machine", async t => {
  const root = temporary("gobra-supports-");
  const missing: Unit = { name: "Planned", language: "go", source: "pkg/planned.go::Planned", files: ["pkg/planned.go"] };
  const planned = await gobraSupports(missing, t.signal, root);
  assert.equal(planned.ok, true);
  if (planned.ok) assert.equal(planned.relation.kind, "in-place");

  const badFile = join(root, "float.go");
  await writeFile(badFile, "package p\nfunc F(x float64) bool { return x == x }\n");
  const refused = await gobraSupports({ name: "F", language: "go", source: "float.go::F", files: ["float.go"] }, t.signal, root);
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.ok(refused.reasons.some(reason => reason.includes("float32/float64")));

  const routed = await resolveBackend(
    { name: "F", language: "go", source: "float.go::F", files: [badFile], subject: "state-machine" },
    {},
    undefined,
    t.signal,
    registry,
  );
  assert.equal(routed.backend, "tla", "a Go state-machine refused by Gobra falls back to TLA+");

  const cleanFile = join(root, "clean.go");
  await writeFile(cleanFile, "package p\nfunc Inc(x int) int { return x + 1 }\n");
  setVariables(t, { PDD_KIT_TOOLS_HOME: temporary("gobra-empty-tools-"), ATOMIC_OFFLINE: "1" });
  await assert.rejects(
    gobraSupports({ name: "Inc", language: "go", source: "clean.go::Inc", files: ["clean.go"] }, t.signal, root),
    { name: "ToolInstallStop" },
  );
});

test("parseGobraStats and gobraErrorLines read real Gobra output shapes", async () => {
  const stats = parseGobraStats(JSON.stringify([
    {
      id: ".. - probes.TrustedStub(int)",
      pkgId: ".. - probes",
      pkg: "probes",
      name: "probes.TrustedStub",
      args: "(int)",
      nodeType: "FunctionDeclaration",
      trusted: true,
      abstract: true,
      viperMembers: [{ name: "TrustedStub_F", taskName: ".. - probes", time: 20, nodeType: "Method", success: true, cached: false, fromImport: false, hasBody: false, verified: false }],
      dependencies: [],
    },
  ]));
  assert.equal(stats.length, 1);
  assert.equal(stats[0]!.trusted, true);
  assert.deepEqual(summarizeStats([
    { ...stats[0]!, trusted: false, abstract: false, viperMembers: [] },
  ]), ["  UNVERIFIED probes.TrustedStub(int) (FunctionDeclaration)"]);

  // gobraCommand never pins cwd (so mutate runs in scratch copies) and CI discovers *.go + *.gobra + *_spots_test.go safely.
  const checkCmd = gobraCommand(["pkg/arith.go"], false);
  assert.equal(checkCmd.cwd, undefined);
  const ciCmd = gobraCommand([], true, true);
  const ciScript = ciCmd.argv.at(-1)!;
  assert.match(ciScript, /git ls-files -z -- "\*\.go" "\*\.gobra"/);
  assert.match(ciScript, /\*_spots_test\.go/);
  assert.match(ciScript, /unset JAVA_TOOL_OPTIONS _JAVA_OPTIONS JDK_JAVA_OPTIONS Z3_EXE BOOGIE_EXE/);

  // Soundness checks catch .gobra top-level assume, ghost float64, parenthesized/backtick unsafe imports, and ignore raw strings.
  assert.ok(gobraSoundnessProblems("gobra_specs.gobra", "package p\nfunc f() { assume false }\n").some(p => p.kind === "assume"));
  assert.ok(gobraSoundnessProblems("a.go", "package p\n//@ ghost func f(x float64) bool { return x == x }\n").some(p => p.kind === "float"));
  assert.ok(gobraSoundnessProblems("a.go", 'package p\nimport ("unsafe")\n').some(p => p.kind === "unsafe"));
  assert.ok(gobraSoundnessProblems("a.go", "package p\nimport `unsafe`\n").some(p => p.kind === "unsafe"));
  assert.deepEqual(gobraSoundnessProblems("a.go", 'package p\nconst doc = `\nimport "unsafe"\n`\n'), []);

  // Non-Go units are refused by gobraSupports.
  const nonGo = await gobraSupports({ name: "Py", language: "python", source: "app.py::Py", files: ["app.py"] }, signal());
  assert.equal(nonGo.ok, false);

  const errors = gobraErrorLines([
    "08:42:26.432 [worker] ERROR viper.gobra.reporting.FileWriterReporter - Error at: </work/bad.go:6:9> Expression may cause integer overflow.",
    "Expression (lo + hi) / 2 might cause integer overflow.",
    "08:42:26.523 [thread-1] ERROR viper.gobra.Gobra - Gobra found 1 error.",
  ].join("\n"));
  assert.ok(errors.some(line => line.includes("Expression (lo + hi) / 2 might cause integer overflow.")));
});

test("pdd-kit tool gobra report validates arguments and renders A6 help", async () => {
  let out = "";
  let err = "";
  const helpCode = await runTool("gobra", "report", ["--help"], { out: s => { out += s; }, err: s => { err += s; } }, signal(), registry);
  assert.equal(helpCode, 0, err);
  assert.match(out, /Usage:\n  pdd-kit tool gobra report/);

  err = "";
  const missingCode = await runTool("gobra", "report", [], { out: () => {}, err: s => { err += s; } }, signal(), registry);
  assert.equal(missingCode, 2);
  assert.match(err, /Name the Go files to check/);
});

test("real Gobra: proves safe arithmetic and refutes overflowing midpoint", { skip: process.env.PDD_KIT_REAL_GOBRA ? false : "set PDD_KIT_REAL_GOBRA=1 with pinned Gobra installed" }, async t => {
  setVariables(t, { PDD_KIT_TOOLS_HOME: personalHomes.tools });
  const root = temporary("gobra-real-");
  await writeFile(join(root, "go.mod"), "module example.com/realtest\n\ngo 1.24\n");
  const safe = join(root, "safe.go");
  await writeFile(safe, "package realtest\n\n//@ requires 0 <= lo && lo <= hi\n//@ ensures lo <= res && res <= hi\nfunc Mid(lo, hi int) (res int) { return lo + (hi-lo)/2 }\n");
  const supported = await gobraSupports({ name: "Mid", language: "go", source: "safe.go::Mid", files: ["safe.go"] }, t.signal, root);
  assert.equal(supported.ok, true);
  const proved = await runGobra([safe], { cwd: root, checkConsistency: true, collectStats: true }, t.signal);
  assert.equal(proved.exitCode, 0, proved.output);
  assert.ok(proved.stats && proved.stats.length > 0);
  const bad = join(root, "bad.go");
  await writeFile(bad, "package realtest\n\n//@ requires 0 <= lo && lo <= hi\n//@ ensures lo <= res && res <= hi\nfunc BadMid(lo, hi int) (res int) { return (lo + hi) / 2 }\n");
  const refuted = await runGobra([bad], { cwd: root, checkConsistency: true }, t.signal);
  assert.notEqual(refuted.exitCode, 0);
});
