import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import type { GobraMemberStat } from "../src/backends/gobra/stats.ts";
import { gobraTrust, scanGoTopLevelFuncs, type GobraGateRun } from "../src/backends/gobra/trust.ts";
import { trustGateScript } from "../src/backends/trust-kit/file.ts";
import { servesBackend } from "../src/backends/trust-kit/gate-file-rules.ts";
import { trustGate } from "../src/backends/trust-kit/main.ts";
import { matchTrusted, readSourceText } from "../src/backends/trust-kit/sites.ts";
import { sourceCovers } from "../src/progress/step-rules.ts";
import { temporary } from "./support/hermetic.ts";

const execFileAsync = promisify(execFile);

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

  // Line 8 has code before `//`, so the comment on line 8 is a real line comment (after `\` closed the raw string!).
  assert.ok(source.comments.some(c => c.line === 8 && c.text.includes("after raw string")));
  // Line 10 is inside the multiline raw string, so it MUST NOT be recorded as a line comment!
  assert.ok(!source.comments.some(c => c.line === 10));
  // Line 11 has rune literal `'"'` which does not open a string, so the comment after it IS recorded!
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

test("scanGoTopLevelFuncs distinguishes concrete funcs, methods, and bodyless declarations", () => {
  const src = readSourceText("/r/decls.go", [
    "package decls",
    "type S struct{}",
    "type I interface { Ignored(x int) int }",
    "func Bodyless(x int) int",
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
    { name: "Bodyless", line: 4, bodyless: true },
    { name: "Method", line: 5, bodyless: false },
    { name: "MultiLine", line: 8, bodyless: false },
  ]);
});

test("gobraTrust passes on a verified Go package with real go build, positive SPOT, and rejected refuted SPOT", async t => {
  const root = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": cleanArithGo,
    "arith/arith_spots_test.go": cleanSpotsGo,
    "arith/arith_refute_wrong_mid.go": cleanRefuteGo,
  });

  const statsPath = join(root, "stats.json");
  await writeFile(statsPath, JSON.stringify([
    verifiedMember("SafeMidpoint"),
    verifiedMember("SpotSafeMidpoint", { id: "arith.SpotSafeMidpoint()", args: "()" }),
  ]), "utf8");

  const fakeRun: GobraGateRun = async (argv, cwd) => {
    if (argv[0] === "go") {
      const { stdout, stderr } = await execFileAsync("go", [...argv.slice(1)], { cwd });
      return { code: 0, stdout, stderr };
    }
    // Refuted SPOT invocation: Gobra rejects it with exit 1.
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
  assert.match(result.text, /^refuted\s+arith\/arith_refute_wrong_mid\.go\s+Gobra rejected it/m);
});

test("gobraTrust passes when //@ trusted, bodyless declarations, and domain axioms each have // TRUSTED:", async t => {
  const root = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/trusted.go": [
      "package arith",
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

test("gobraTrust refuses missing // TRUSTED:, stray // TRUSTED:, soundness cheats, skipped stats, and passing refuted SPOTs", async t => {
  // 1. Missing // TRUSTED: on //@ trusted
  const missingRoot = await makeGoProject(t, {
    "arith/a.go": "package arith\n//@ trusted\nfunc A() int { return 0 }\n",
  });
  const missingStats = join(missingRoot, "stats.json");
  await writeFile(missingStats, JSON.stringify([verifiedMember("A", { trusted: true, abstract: true, viperMembers: [] })]), "utf8");
  const missingRes = await gobraTrust({ files: [join(missingRoot, "arith/a.go")], root: missingRoot, statsPath: missingStats, noBuild: true, noRefute: true });
  assert.equal(missingRes.ok, false);
  assert.match(missingRes.text, /MISSING/);

  // 2. Stray // TRUSTED: on a verified function
  const strayRoot = await makeGoProject(t, {
    "arith/a.go": "package arith\n// TRUSTED: unnecessary\nfunc A() int { return 0 }\n",
  });
  const strayStats = join(strayRoot, "stats.json");
  await writeFile(strayStats, JSON.stringify([verifiedMember("A")]), "utf8");
  const strayRes = await gobraTrust({ files: [join(strayRoot, "arith/a.go")], root: strayRoot, statsPath: strayStats, noBuild: true, noRefute: true });
  assert.equal(strayRes.ok, false);
  assert.match(strayRes.text, /STRAY/);

  // 3. Soundness cheats even with // TRUSTED:
  for (const [label, snippet] of [
    ["directive", "package arith\n// ##(--noVerify)\n// TRUSTED: nope\nfunc A() int { return 0 }\n"],
    ["assume", "package arith\n// TRUSTED: nope\nfunc A() int {\n//@ assume false\nreturn 0\n}\n"],
    ["inhale", "package arith\n// TRUSTED: nope\nfunc A() int {\n//@ inhale false\nreturn 0\n}\n"],
    ["outline", "package arith\n// TRUSTED: nope\nfunc A() int {\n//@ outline ( return 0 )\nreturn 0\n}\n"],
    ["float64", "package arith\n// TRUSTED: nope\nfunc A(x float64) bool { return x == x }\n"],
    ["backend", "package arith\n// TRUSTED: nope\n//@ backend[foo(1)]\nfunc A() int { return 0 }\n"],
    ["unsafe", "package arith\nimport \"unsafe\"\n// TRUSTED: nope\nfunc A() uintptr { return unsafe.Sizeof(0) }\n"],
  ] as const) {
    const r = await makeGoProject(t, { "arith/a.go": snippet });
    const s = join(r, "stats.json");
    await writeFile(s, JSON.stringify([verifiedMember("A")]), "utf8");
    const res = await gobraTrust({ files: [join(r, "arith/a.go")], root: r, statsPath: s, noBuild: true, noRefute: true });
    assert.equal(res.ok, false, `expected ${label} to fail`);
    assert.match(res.text, /UNSOUND/, `expected UNSOUND for ${label}`);
  }

  // 4. Skipped verification in stats.json (hasBody: true, verified: false, success: true)
  const skippedRoot = await makeGoProject(t, { "arith/a.go": cleanArithGo });
  const skippedStats = join(skippedRoot, "stats.json");
  await writeFile(skippedStats, JSON.stringify([
    verifiedMember("SafeMidpoint", {
      viperMembers: [{ name: "SafeMidpoint_F", taskName: "SafeMidpoint", time: 0, nodeType: "Method", success: true, cached: false, fromImport: false, hasBody: true, verified: false }],
    }),
  ]), "utf8");
  const skippedRes = await gobraTrust({ files: [join(skippedRoot, "arith/a.go")], root: skippedRoot, statsPath: skippedStats, noBuild: true, noRefute: true });
  assert.equal(skippedRes.ok, false);
  assert.match(skippedRes.text, /UNVERIFIED/);

  // 5. Refuted SPOT that passes verification (code 0) is refused
  const passRefuteRoot = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": cleanArithGo,
    "arith/arith_refute_weak.go": cleanRefuteGo,
  });
  const passRefuteStats = join(passRefuteRoot, "stats.json");
  await writeFile(passRefuteStats, JSON.stringify([verifiedMember("SafeMidpoint")]), "utf8");
  const passRefuteRes = await gobraTrust({
    files: [join(passRefuteRoot, "arith/arith.go")],
    root: passRefuteRoot,
    statsPath: passRefuteStats,
    noBuild: true,
    tools: { java: "/fake/java", jar: "/fake/gobra.jar", z3: "/fake/z3" },
    run: async () => ({ code: 0, stdout: "Gobra found 0 errors.\n", stderr: "" }),
  });
  assert.equal(passRefuteRes.ok, false);
  assert.match(passRefuteRes.text, /REFUTE.*must fail verification/);

  // 6. Build parity drift: file excluded by build tag from go list GoFiles
  const driftRoot = await makeGoProject(t, {
    "go.mod": "module example.com/demo\n\ngo 1.22\n",
    "arith/arith.go": "//go:build never_built\n\n" + cleanArithGo,
    "arith/other.go": "package arith\nfunc Other() int { return 1 }\n",
  });
  const driftStats = join(driftRoot, "stats.json");
  await writeFile(driftStats, JSON.stringify([verifiedMember("SafeMidpoint")]), "utf8");
  const driftRes = await gobraTrust({
    files: [join(driftRoot, "arith/arith.go")],
    root: driftRoot,
    statsPath: driftStats,
    noRefute: true,
  });
  assert.equal(driftRes.ok, false);
  assert.match(driftRes.text, /DRIFT.*not in go list GoFiles/);
});

test("trustGate CLI, trustGateScript, servesBackend, and sourceCovers support gobra", async t => {
  const help = await trustGate(["gobra", "--help"], "");
  assert.equal(help.exitCode, 0);
  assert.match(help.text, /trust-gate\.mjs gobra/);

  const bad = await trustGate(["gobra", "--bogus"], "");
  assert.equal(bad.exitCode, 2);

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
  assert.equal(sourceCovers("gobra", "pkg/arith.ts", false, "pkg/arith", "pkg/arith.ts", "", ""), false);

  const run = await execFileAsync(process.execPath, [scriptPath, "gobra", "--root", root, "--stats", join(root, "stats.json"), "--no-refute", join(root, "arith/arith.go")], { cwd: root });
  assert.match(run.stdout, /trust account: justified/);
});
