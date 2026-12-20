import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import { delimiter, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { resolveProgram } from "../src/program-launch.ts";

import type { GobraMemberStat } from "../src/backends/gobra/stats.ts";
import { gobraTrust, scanGoTopLevelFuncs, type GobraGateRun } from "../src/backends/gobra/trust.ts";
import { trustGateScript } from "../src/backends/trust-kit/file.ts";
import { servesBackend } from "../src/backends/trust-kit/gate-file-rules.ts";
import { trustGate } from "../src/backends/trust-kit/main.ts";
import { matchTrusted, readSourceText } from "../src/backends/trust-kit/sites.ts";
import { callReaches } from "../src/plans/contract-name-rules.ts";
import { sourceCovers } from "../src/progress/step-rules.ts";
import { temporary } from "./support/hermetic.ts";

const execFileAsync = promisify(execFile);
const hasGo = resolveProgram("go") !== undefined;

async function makeGoProject(t: TestContext, files: Record<string, string>): Promise<string> {
  const root = temporary("pdd-kit-gobra-trust-");
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    const abs = join(root, rel);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, text, "utf8");
  }
  return root;
}

function verifiedMember(name: string, opts: Partial<GobraMemberStat> = {}): GobraMemberStat {
  return {
    id: `.. - arith.${name}(int, int)`,
    pkgId: ".. - arith",
    pkg: "arith",
    name: `arith.${name}`,
    args: "(int, int)",
    nodeType: "FunctionDeclaration",
    trusted: false,
    abstract: false,
    viperMembers: [
      {
        name: `${name}_F`,
        taskName: name,
        time: 50,
        nodeType: "Method",
        success: true,
        cached: false,
        fromImport: false,
        hasBody: true,
        verified: true,
      },
    ],
    dependencies: [],
    ...opts,
  };
}

const cleanArithGo = [
  "package arith",
  "",
  "//@ requires 0 <= lo && lo <= hi",
  "//@ ensures lo <= res && res <= hi",
  "func SafeMidpoint(lo, hi int) (res int) {",
  "\treturn lo + (hi-lo)/2",
  "}",
  "",
].join("\n");

const cleanSpotsGo = [
  "package arith",
  "",
  "// pdd_spot: SafeMidpoint(4, 10) returns 7.",
  "//@ ensures res == 7",
  "func SpotSafeMidpoint() (res int) {",
  "\treturn SafeMidpoint(4, 10)",
  "}",
  "",
].join("\n");

const cleanRefuteGo = [
  "//go:build pdd_refute_wrong_mid",
  "",
  "package arith",
  "",
  "//@ ensures res == 999",
  "func RefuteWrongMid() (res int) {",
  "\treturn SafeMidpoint(4, 10)",
  "}",
  "",
].join("\n");

/** Helper that intercepts `--gobraDirectory <dir>` in a fake Gobra refute run and writes a failing stats.json. */
async function writeRefuteStats(argv: readonly string[], memberName: string, failedVerification: boolean): Promise<void> {
  const dirIdx = argv.indexOf("--gobraDirectory");
  if (dirIdx < 0 || argv[dirIdx + 1] === undefined) return;
  await writeFile(
    join(argv[dirIdx + 1]!, "stats.json"),
    JSON.stringify([
      verifiedMember(memberName, {
        viperMembers: [{
          name: `${memberName}_F`,
          taskName: memberName,
          time: 40,
          nodeType: "Method",
          success: !failedVerification,
          cached: false,
          fromImport: false,
          hasBody: true,
          verified: true,
        }],
      }),
    ]),
    "utf8",
  );
}

test("Go lexical masking handles raw strings with trailing backslashes, rune literals, and TRUSTED comment blocks", () => {
  const source = readSourceText("/r/sample.go", [
    "package sample",                                       // 1
    "",                                                     // 2
    "// TRUSTED: justified through contract block",         // 3
    "//@ requires x >= 0",                                  // 4
    "//@ trusted",                                          // 5
    "func One(x int) int { return x }",                     // 6
    "",                                                     // 7
    "const rawSlash = `\\` // TRUSTED: after raw string",   // 8
    "const rawFake = `line1",                               // 9
    "// TRUSTED: inside multiline raw string`",             // 10
    "const runeQuote = '\"' // TRUSTED: after rune quote",  // 11
    "func Two() int { return 0 }",                          // 12
    "",                                                     // 13
    "// TRUSTED: separated by blank line",                  // 14
    "",                                                     // 15
    "func Three() int { return 0 }",                        // 16
  ].join("\n"), "go");

  assert.ok(source.comments.some(c => c.line === 8 && c.text.includes("after raw string")));
  assert.ok(!source.comments.some(c => c.line === 10));
  assert.ok(source.comments.some(c => c.line === 11 && c.text.includes("after rune quote")));

  const account = matchTrusted(
    [
      { label: "One", source, anchors: [6, 5] },
      { label: "Three", source, anchors: [16] },
    ],
    [source],
    () => true,
    "/r",
  );
  assert.ok(account.lines.some(l => l.startsWith("justified") && l.includes("One")));
  assert.ok(account.lines.some(l => l.startsWith("MISSING") && l.includes("Three")));
  assert.ok(account.lines.some(l => l.startsWith("STRAY") && l.includes("sample.go:14")));
});

test("scanGoTopLevelFuncs distinguishes concrete funcs, methods, bodyless interface{} decls, and ignores type/var func literals", () => {
  const src = readSourceText("/r/decls.go", [
    "package decls",
    "type S struct{}",
    "type Callback func(x int) int",
    "var fn = func(x int) int { return x }",
    "type I interface { Ignored(x int) int }",
    "func Bodyless(x int) int",
    "func BodylessAny() interface{}",
    "func (s *S) Method(x int) int {",
    "\treturn x",
    "}",
    "func MultiLine(",
    "\tx int,",
    ") int {",
    "\treturn x",
    "}",
  ].join("\n"), "go");
  assert.deepEqual(scanGoTopLevelFuncs(src.code), [
    { pkg: "decls", receiver: "", name: "Bodyless", line: 6, bodyless: true },
    { pkg: "decls", receiver: "", name: "BodylessAny", line: 7, bodyless: true },
    { pkg: "decls", receiver: "*S", name: "Method", line: 8, bodyless: false },
    { pkg: "decls", receiver: "", name: "MultiLine", line: 11, bodyless: false },
  ]);
});

test("gobraTrust passes on a verified Go package with real go build, go test -c, positive SPOT, and Viper-rejected refuted SPOT", async t => {
  const root = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": cleanArithGo,
    "arith/arith_spots_test.go": cleanSpotsGo,
    "arith/arith_refute_wrong_mid.go": cleanRefuteGo,
  });

  const statsPath = join(root, "stats.json");
  await writeFile(statsPath, JSON.stringify([
    verifiedMember("SafeMidpoint"),
    verifiedMember("SpotSafeMidpoint", { id: ".. - arith.SpotSafeMidpoint()", args: "()" }),
  ]), "utf8");

  const fakeRun: GobraGateRun = async (argv, cwd) => {
    if (argv[0] === "go") {
      if (hasGo) {
        const { stdout, stderr } = await execFileAsync("go", [...argv.slice(1)], { cwd });
        return { code: 0, stdout, stderr };
      }
      if (argv[1] === "list") {
        return {
          code: 0,
          stdout: JSON.stringify({ GoFiles: ["arith.go"], TestGoFiles: ["arith_spots_test.go"], CgoFiles: [], Imports: [], TestImports: [] }),
          stderr: "",
        };
      }
      return { code: 0, stdout: "", stderr: "" };
    }
    await writeRefuteStats(argv, "RefuteWrongMid", true);
    return { code: 1, stdout: "Error at: <arith_refute_wrong_mid.go:5:1> Postcondition might not hold.\n", stderr: "" };
  };

  const result = await gobraTrust({
    files: [join(root, "arith/arith.go"), join(root, "arith/arith_spots_test.go")],
    root,
    statsPath,
    run: fakeRun,
    tools: { java: "/fake/java", jar: "/fake/gobra.jar", z3: "/fake/z3" },
  });
  assert.equal(result.ok, true, result.text);
  assert.equal(result.text.trimEnd().split("\n").at(-1), "trust account: justified");
  assert.match(result.text, /^spot\s+arith\/arith_spots_test\.go:5\s+SpotSafeMidpoint verified$/m);
  assert.match(result.text, /^built\s+arith\s+go list and go build match/m);
  assert.match(result.text, /^refuted\s+arith\/arith_refute_wrong_mid\.go\s+Gobra rejected it during verification/m);
});

test("gobraTrust passes when //@ trusted, bodyless declarations, domain axioms, and variables named trusted are valid", async t => {
  const root = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/trusted.go": [
      "package arith",
      "",
      "//@ requires trusted == true",
      "//@ ensures res == true",
      "func CheckFlag(trusted bool) (res bool) { return trusted }",
      "",
      "// TRUSTED: wraps platform monotonic clock",
      "//@ ensures res >= 0",
      "//@ trusted",
      "func Now() (res int) { return 0 }",
      "",
      "// TRUSTED: implemented in assembly",
      "//@ ensures res >= 0",
      "func AsmStub() (res int)",
      "",
      "// TRUSTED: algebraic identity for external stub",
      "/*@",
      "domain Axioms {",
      "  func f(x int) int",
      "  axiom { forall x int :: f(x) == x }",
      "}",
      "@*/",
      "",
    ].join("\n"),
  });

  const statsPath = join(root, "stats.json");
  await writeFile(statsPath, JSON.stringify([
    verifiedMember("CheckFlag"),
    verifiedMember("Now", { trusted: true, abstract: true, viperMembers: [] }),
    verifiedMember("AsmStub", { trusted: false, abstract: true, viperMembers: [] }),
  ]), "utf8");

  const result = await gobraTrust({
    files: [join(root, "arith/trusted.go")],
    root,
    statsPath,
    noBuild: true,
    noRefute: true,
  });
  assert.equal(result.ok, true, result.text);
  assert.equal(result.text.trimEnd().split("\n").at(-1), "trust account: justified");
});

test("gobraTrust refuses security bypasses: inline axiom, .gobra assume, abstract bypass, method collision, syntax-error refute, and drift", async t => {
  // 1. Inline one-line domain axiom without // TRUSTED:
  const inlineAxiomRoot = await makeGoProject(t, {
    "arith/a.go": "package arith\n/*@ domain D { axiom { false } } @*/\nfunc A() int { return 0 }\n",
  });
  await writeFile(join(inlineAxiomRoot, "stats.json"), JSON.stringify([verifiedMember("A")]), "utf8");
  const inlineRes = await gobraTrust({ files: [join(inlineAxiomRoot, "arith/a.go")], root: inlineAxiomRoot, statsPath: join(inlineAxiomRoot, "stats.json"), noBuild: true, noRefute: true });
  assert.equal(inlineRes.ok, false);
  assert.match(inlineRes.text, /MISSING.*axiom/);

  // 2. .gobra file with top-level assume and unattributed axiom
  const gobraSpecRoot = await makeGoProject(t, {
    "arith/gobra_specs.gobra": "package arith\ndomain D { axiom { false } }\nfunc Bad() { assume false }\n",
  });
  await writeFile(join(gobraSpecRoot, "stats.json"), JSON.stringify([verifiedMember("Bad")]), "utf8");
  const gobraSpecRes = await gobraTrust({ files: [join(gobraSpecRoot, "arith/gobra_specs.gobra")], root: gobraSpecRoot, statsPath: join(gobraSpecRoot, "stats.json"), noBuild: true, noRefute: true });
  assert.equal(gobraSpecRes.ok, false);
  assert.match(gobraSpecRes.text, /UNSOUND.*assume/);
  assert.match(gobraSpecRes.text, /MISSING.*axiom/);

  // 3. One justified //@ trusted must NOT excuse an unanchored abstract/bodyless member in stats.json
  const abstractBypassRoot = await makeGoProject(t, {
    "arith/a.go": "package arith\n// TRUSTED: ok\n//@ trusted\nfunc Ok() int { return 0 }\n",
  });
  await writeFile(join(abstractBypassRoot, "stats.json"), JSON.stringify([
    verifiedMember("Ok", { trusted: true, abstract: true, viperMembers: [] }),
    verifiedMember("SneakyAbstract", { trusted: false, abstract: true, viperMembers: [] }),
  ]), "utf8");
  const abstractRes = await gobraTrust({ files: [join(abstractBypassRoot, "arith/a.go")], root: abstractBypassRoot, statsPath: join(abstractBypassRoot, "stats.json"), noBuild: true, noRefute: true });
  assert.equal(abstractRes.ok, false);
  assert.match(abstractRes.text, /MISSING.*abstract function/);

  // 4. Same-named methods on different receivers must not mask an omitted method in stats.json
  const methodRoot = await makeGoProject(t, {
    "arith/m.go": "package arith\ntype A struct{}\ntype B struct{}\nfunc (a *A) Check() int { return 1 }\nfunc (b *B) Check() int { return 2 }\n",
  });
  await writeFile(join(methodRoot, "stats.json"), JSON.stringify([
    verifiedMember("(*A).Check", { id: ".. - arith.(*A).Check()", nodeType: "MethodDeclaration" }),
  ]), "utf8");
  const methodRes = await gobraTrust({ files: [join(methodRoot, "arith/m.go")], root: methodRoot, statsPath: join(methodRoot, "stats.json"), noBuild: true, noRefute: true });
  assert.equal(methodRes.ok, false);
  assert.match(methodRes.text, /UNPROVEN.*Check/);

  // 5. Refuted SPOT failing BEFORE writing stats.json (syntax/type/tool error) must NOT count as refuted!
  const syntaxRefuteRoot = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": cleanArithGo,
    "arith/arith_refute_syntax.go": cleanRefuteGo,
  });
  await writeFile(join(syntaxRefuteRoot, "stats.json"), JSON.stringify([verifiedMember("SafeMidpoint")]), "utf8");
  const syntaxRefuteRes = await gobraTrust({
    files: [join(syntaxRefuteRoot, "arith/arith.go")],
    root: syntaxRefuteRoot,
    statsPath: join(syntaxRefuteRoot, "stats.json"),
    noBuild: true,
    tools: { java: "/fake/java", jar: "/fake/gobra.jar", z3: "/fake/z3" },
    run: async () => ({ code: 1, stdout: "Syntax error: unexpected token\n", stderr: "" }),
  });
  assert.equal(syntaxRefuteRes.ok, false);
  assert.match(syntaxRefuteRes.text, /REFUTE.*failed before verification wrote stats\.json/);

  // 6. Soundness cheats including parenthesized and backtick unsafe imports fail even with // TRUSTED:
  for (const [label, snippet] of [
    ["directive", "package arith\n// ##(--noVerify)\n// TRUSTED: nope\nfunc A() int { return 0 }\n"],
    ["assume", "package arith\n// TRUSTED: nope\nfunc A() int {\n//@ assume false\nreturn 0\n}\n"],
    ["inhale", "package arith\n// TRUSTED: nope\nfunc A() int {\n//@ inhale false\nreturn 0\n}\n"],
    ["outline", "package arith\n// TRUSTED: nope\nfunc A() int {\n//@ outline ( return 0 )\nreturn 0\n}\n"],
    ["float64", "package arith\n// TRUSTED: nope\nfunc A(x float64) bool { return x == x }\n"],
    ["backend", "package arith\n// TRUSTED: nope\n//@ backend[foo(1)]\nfunc A() int { return 0 }\n"],
    ["unsafe-parens", 'package arith\nimport ("unsafe")\n// TRUSTED: nope\nfunc A() uintptr { return unsafe.Sizeof(0) }\n'],
    ["unsafe-raw", "package arith\nimport `unsafe`\n// TRUSTED: nope\nfunc A() uintptr { return unsafe.Sizeof(0) }\n"],
  ] as const) {
    const r = await makeGoProject(t, { "arith/a.go": snippet });
    const s = join(r, "stats.json");
    await writeFile(s, JSON.stringify([verifiedMember("A")]), "utf8");
    const res = await gobraTrust({ files: [join(r, "arith/a.go")], root: r, statsPath: s, noBuild: true, noRefute: true });
    assert.equal(res.ok, false, `expected ${label} to fail`);
    assert.match(res.text, /UNSOUND/, `expected UNSOUND for ${label}`);
  }

  // 7. Skipped verification in stats.json (hasBody: true, verified: false, success: true)
  const skippedRoot = await makeGoProject(t, { "arith/a.go": cleanArithGo });
  await writeFile(join(skippedRoot, "stats.json"), JSON.stringify([
    verifiedMember("SafeMidpoint", {
      viperMembers: [{ name: "SafeMidpoint_F", taskName: "SafeMidpoint", time: 0, nodeType: "Method", success: true, cached: false, fromImport: false, hasBody: true, verified: false }],
    }),
  ]), "utf8");
  const skippedRes = await gobraTrust({ files: [join(skippedRoot, "arith/a.go")], root: skippedRoot, statsPath: join(skippedRoot, "stats.json"), noBuild: true, noRefute: true });
  assert.equal(skippedRes.ok, false);
  assert.match(skippedRes.text, /UNVERIFIED/);

  // 8. Build parity drift: file excluded by build tag from go list GoFiles
  const driftRoot = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": "//go:build never_built\n\n" + cleanArithGo,
    "arith/other.go": "package arith\nfunc Other() int { return 1 }\n",
  });
  await writeFile(join(driftRoot, "stats.json"), JSON.stringify([verifiedMember("SafeMidpoint")]), "utf8");
  const driftRes = await gobraTrust({
    files: [join(driftRoot, "arith/arith.go")],
    root: driftRoot,
    statsPath: join(driftRoot, "stats.json"),
    noRefute: true,
    ...(hasGo ? {} : {
      run: async argv => argv[1] === "list"
        ? { code: 0, stdout: JSON.stringify({ GoFiles: ["other.go"], TestGoFiles: [], CgoFiles: [], Imports: [], TestImports: [] }), stderr: "" }
        : { code: 0, stdout: "", stderr: "" },
    }),
  });
  assert.equal(driftRes.ok, false);
  assert.match(driftRes.text, /DRIFT.*not in go list GoFiles/);
});

test("trustGate CLI rejects --no-build/--no-refute and missing option values, and standalone trust-gate.mjs runs cleanly", async t => {
  const help = await trustGate(["gobra", "--help"], "");
  assert.equal(help.exitCode, 0);
  assert.match(help.text, /trust-gate\.mjs gobra/);
  assert.doesNotMatch(help.text, /--no-build|--no-refute/);

  assert.equal((await trustGate(["gobra", "--no-build", "a.go"], "")).exitCode, 2);
  assert.equal((await trustGate(["gobra", "--no-refute", "a.go"], "")).exitCode, 2);
  assert.equal((await trustGate(["gobra", "--stats", "--log", "gobra.log", "a.go"], "")).exitCode, 2);

  // Generated standalone trust-gate.mjs for gobra runs cleanly under Node!
  const root = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": cleanArithGo,
    "stats.json": JSON.stringify([verifiedMember("SafeMidpoint")]),
  });
  const scriptPath = join(root, "trust-gate.mjs");
  const script = await trustGateScript(new Set(["gobra"]));
  await writeFile(scriptPath, script, "utf8");

  assert.equal(servesBackend(script, "gobra"), true);
  assert.equal(servesBackend("trustGateModule", "gobra"), false);
  assert.equal(sourceCovers("gobra", "pkg/arith.go", false, "pkg/arith", "pkg/arith.go", "", ""), true);
  assert.equal(sourceCovers("gobra", "pkg/gobra_specs.gobra", false, "pkg/gobra_specs", "pkg/gobra_specs.gobra", "", ""), true);
  assert.equal(sourceCovers("gobra", "pkg/arith.ts", false, "pkg/arith", "pkg/arith.ts", "", ""), false);
  assert.equal(callReaches("go", true, "c", true), true);
  assert.equal(callReaches("go", false, "", true), false);
  assert.equal(callReaches("go", false, "", false), true);

  const env: NodeJS.ProcessEnv = { ...process.env };
  if (!hasGo) {
    const fakeBin = join(root, "fakebin");
    await mkdir(fakeBin, { recursive: true });
    if (process.platform === "win32") {
      await writeFile(join(fakeBin, "go.cmd"), '@echo off\r\nif "%1"=="list" (echo {"GoFiles":["arith.go"],"TestGoFiles":[],"CgoFiles":[],"Imports":[],"TestImports":[]})\r\nexit /b 0\r\n', "utf8");
    } else {
      const goStub = join(fakeBin, "go");
      await writeFile(goStub, '#!/bin/sh\nif [ "$1" = "list" ]; then printf \'%s\\n\' \'{"GoFiles":["arith.go"],"TestGoFiles":[],"CgoFiles":[],"Imports":[],"TestImports":[]}\'; fi\nexit 0\n', "utf8");
      await chmod(goStub, 0o755);
    }
    env.PATH = `${fakeBin}${delimiter}${env.PATH ?? ""}`;
  }
  const run = await execFileAsync(process.execPath, [scriptPath, "gobra", "--root", root, "--stats", join(root, "stats.json"), join(root, "arith/arith.go")], { cwd: root, env });
  assert.match(run.stdout, /trust account: justified/);
});
