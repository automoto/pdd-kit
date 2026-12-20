import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFile, execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, realpathSync, rmSync } from "node:fs";
import { chmod, cp, mkdir, readdir, readFile, rename, rm, symlink, truncate, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, delimiter, dirname, isAbsolute, join, relative } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { bundleEmitted, emittedTrustGateBody } from "../scripts/trust-gate.ts";
import { lscPackage } from "../src/backends/lemmascript/lsc-package.ts";
import { lscTypeScript, lemmascriptTrust, refuteCopy, refuteSpots, type Run } from "../src/backends/lemmascript/trust.ts";
import { lscPin } from "../src/backends/lemmascript/lsc.ts";
import { databaseLimit } from "../src/backends/pulse-c/build.ts";
import { preprocessedTokens } from "../src/backends/pulse-c/preprocessed.ts";
import { palTrust } from "../src/backends/pulse-c/trust.ts";
import { palcsIrFile, palcsTrust } from "../src/backends/pulse-csharp/trust.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { gateBackends, trustGateBody, trustGateScript, writeTrustGate, type GateBackend } from "../src/backends/trust-kit/file.ts";
import { trustGate } from "../src/backends/trust-kit/main.ts";
import { matchTrusted, readSourceText, writtenText } from "../src/backends/trust-kit/sites.ts";
import { temporary } from "./support/hermetic.ts";
import { fakeElanHome } from "./support/lemmascript-project.ts";
import { asLsc, extern, fakeLscTools, fakeRead, fakeRun, fn, pinnedLake, provedAudit, record, states, type FakeRefute } from "./support/lemmascript-gate.ts";
import { needsLinks } from "./support/links.ts";
import { external, iface, message, palcsOut, palHeader, palOut, proved, targetFacts, targetMessages, testPalHeader, type PalModule } from "./support/pal-output.ts";
import { programFile, writeStandIn } from "./support/stand-in.ts";

const execFileAsync = promisify(execFile);

// pulse-c's gate reads the build as $CC with $CPPFLAGS and $CFLAGS; here that is the system's cc with no flags, whatever
// the shell running the tests sets, as the stand-in for PAL's clang is.
for (const name of ["CC", "CPPFLAGS", "CFLAGS"]) delete process.env[name];

// Windows has no cc. There, a stand-in cc first on PATH runs clang, which the stand-in for PAL's clang runs too, so the
// C the build preprocesses is C clang reads: MinGW's gcc puts C23 in its headers' output (stddef.h's nullptr_t), which
// clang's default C refuses, so the account could make no AST. It targets MinGW, whose C keeps C99's inline, as Linux's
// cc does: for its MSVC target clang emits a C inline function's body as a definition. The machine's nm reads its objects.
if (process.platform === "win32") {
  const bin = temporary("pdd-kit-trust-gate-cc-");
  process.on("exit", () => rmSync(bin, { recursive: true, force: true }));
  writeStandIn(join(bin, "cc"), "#!/bin/sh\nexec clang --target=x86_64-w64-mingw32 \"$@\"\n");
  process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
}

// LemmaScript's gate runs Lean only through the pinned toolchain, which a set-up machine has under ELAN_HOME.
process.env.ELAN_HOME = await fakeElanHome();

// And lsc only as the pinned package pdd-kit installs in its tools folder, never one on PATH: a stand-in there, whose
// runs the gate's tests answer (see fakeRun). The tests that need TypeScript's compiler read the one the real pinned lsc
// carries, where pdd-kit installed it on this machine.
const installedTools = await fakeLscTools();

/** A scratch project of `files`; a Lake package among them names the pinned toolchain in its lean-toolchain unless it says otherwise. */
async function project(t: TestContext, files: Record<string, string>): Promise<string> {
  const root = temporary("pdd-kit-trust-gate-");
  t.after(() => rm(root, { recursive: true, force: true }));
  const toolchains = Object.keys(files).filter(path => path.endsWith("lakefile.lean")).map(path => join(dirname(path), "lean-toolchain"));
  for (const path of toolchains) files = { [path]: "leanprover/lean4:v4.34.0\n", ...files };
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return root;
}

const lastLine = (text: string) => text.trimEnd().split("\n").at(-1);

/** Whether a clang is on PATH: the stand-in PAL's clang reads a compile command with it, as clang's driver does (`-###`). */
const hasClang = spawnSync("clang", ["--version"], { stdio: "ignore" }).status === 0;

test("a TRUSTED comment counts only as a line comment in the comments directly above its site, one per site, and every other one is a stray", () => {
  const source = readSourceText("/r/a.c", [
    "// TRUSTED: the first",                          // 1
    "int first(int x);",                              // 2
    "",                                               // 3
    "// TRUSTED: only one of two",                    // 4
    "int second(int x); int third(int x);",           // 5
    "",                                               // 6
    "/* TRUSTED: a block comment isn't one */",        // 7
    "int fourth(int x);",                             // 8
    "const char *s = \"// TRUSTED: a string isn't one\";", // 9
    "int fifth(int x);",                              // 10
    "// TRUSTED: above a blank line",                 // 11
    "",                                               // 12
    "int sixth(int x);",                              // 13
    "// TRUSTED: on nothing",                         // 14
  ].join("\n"), "c");
  const site = (label: string, line: number) => ({ label, source, anchors: [line] });
  const account = matchTrusted([site("first", 2), site("second", 5), site("third", 5), site("fourth", 8), site("fifth", 10), site("sixth", 13)], [source], () => true, "/r");
  assert.deepEqual(account.lines.map(line => line.split(/ {2,}/).slice(0, 3).join("|")), [
    "justified|first|a.c:2",
    "justified|second|a.c:5",
    "MISSING|third|a.c:5",
    "MISSING|fourth|a.c:8",
    "MISSING|fifth|a.c:10",
    "MISSING|sixth|a.c:13",
    "STRAY|a.c:11|\"// TRUSTED: above a blank line\" sits on nothing the tool takes on trust",
    "STRAY|a.c:14|\"// TRUSTED: on nothing\" sits on nothing the tool takes on trust",
  ]);
  assert.equal(account.problems, 6);
  assert.deepEqual(matchTrusted([], [source], () => false, "/r"), { lines: [], problems: 0 }, "a file the run doesn't own has no strays");
});

test("in C, a TRUSTED comment that one dialect gcc or clang compiles reads inside a literal counts in none, so the site under it reads MISSING", () => {
  const stringize = "#define STR(...) #__VA_ARGS__\n";
  const forged: [string, string][] = [
    // 'ab' is one constant, and the string after it runs past the line splice.
    ["a multi-character constant", `${stringize}const char *s = STR('ab'"' \\\n// TRUSTED: forged");\n`],
    // In C23 1'0 is one number, and the constant after it runs past the line splice.
    ["a C23 digit separator", `${stringize}const char *s = STR(1'0'"a" \\\n// TRUSTED: forged');\n`],
    // GNU C reads a raw string, which runs past its newline.
    ...["R", "u8R", "uR", "UR", "LR"].map(prefix => [`a raw string on ${prefix}`, `const char *s = ${prefix}"x(\n// TRUSTED: forged )x";\n`] as [string, string]),
    ["a raw string spliced after its R", `const char *s = R\\\n"x(\n// TRUSTED: forged )x";\n`],
    // ISO C before C23 reads ??/ as a backslash: it escapes the quote, or with the newline after it splices the lines.
    ["a trigraph backslash before a quote", `const char *s = "??/" \\\n// TRUSTED: forged";\n`],
    ["a trigraph line splice", `const char *s = "abc??/\n// TRUSTED: forged";\n`],
    // A GNU raw string whose delimiter gcc and clang refuse, too long or with a space, runs to the next quote.
    ["a raw string with a 17-character delimiter", `const char *s = R"0123456789abcdef0(\n// TRUSTED: forged\n/* )0123456789abcdef0"; */\n`],
    ["a raw string with a space in its delimiter", `const char *s = R"a b(\n// TRUSTED: forged\n/* )a b"; */\n`],
    // clang takes \n\r after a backslash as one newline, so the comment runs on.
    ["a line comment spliced across \\n\\r", `// note \\\n\r// TRUSTED: forged\n`],
    ["a line comment spliced across a space and \\n\\r", `// note \\ \n\r// TRUSTED: forged\n`],
    // gcc and clang take $ and letters past ASCII into an identifier, so R" after one opens an ordinary string, and
    // the raw string after it holds the comment.
    ...["$", "é"].map(char => [`${JSON.stringify(char)} before a raw string's R`, `#if 0\n${char}R"\n#endif\nconst char *s = R"(\n// TRUSTED: forged\n// )";\n`] as [string, string]),
    // clang keeps a universal character name an identifier can't hold out of it, so R" after one opens a raw string.
    ["a universal character name before a raw string's R", `#define M \\u00A9R"(\n// TRUSTED: forged )"\n`],
    // In C23 a number runs on through $, a letter past ASCII or a universal character name, and a quote after it is a
    // digit separator; past a universal character name clang keeps out of an identifier, a number starts.
    ...["1$", "1é", "1\\u00e9", "\\u00A91"].map(start => [`${JSON.stringify(start)} before a C23 digit separator`, `${stringize}const char *s = STR(${start}'a "' \\\n// TRUSTED: forged");\n`] as [string, string]),
    // gcc and clang splice a backslash that spaces or tabs part from its newline.
    ...[" ", "\t", "\v", "\f"].flatMap(space => [
      [`a preprocessor line spliced across ${JSON.stringify(space)}`, `#define M "a \\${space}\n// TRUSTED: forged"\n`],
      [`a line comment spliced across ${JSON.stringify(space)}`, `// benign \\${space}\n// TRUSTED: forged\n`],
      [`a trigraph splice across ${JSON.stringify(space)}`, `const char *s = "a ??/${space}\n// TRUSTED: forged";\n`],
    ] as [string, string][]),
  ];
  for (const [name, text] of forged) {
    const source = readSourceText("/r/a.c", `${text}int first(int x);`, "c");
    const line = source.lines.length;
    const account = matchTrusted([{ label: "first", source, anchors: [line] }], [source], () => true, "/r");
    assert.deepEqual(account.lines.map(row => row.split(/ {2,}/).slice(0, 3).join("|")), [`MISSING|first|a.c:${line}`], name);
  }
});

test("in C, a TRUSTED comment a preprocessor line splices in counts for nothing, its # spelled #, %: or C17's ??=, so the site under it reads MISSING", () => {
  // A block comment before the # leaves it first on its line, and a splice may part the digraph's two characters.
  for (const hash of ["#", "%:", "??=", "/* a */ %:", "%\\\n:"]) {
    const source = readSourceText("/r/a.c", `${hash}define M \\\n// TRUSTED: forged\nint first(int x);`, "c");
    const line = source.lines.length;
    const account = matchTrusted([{ label: "first", source, anchors: [line] }], [source], () => true, "/r");
    assert.deepEqual(account.lines.map(row => row.split(/ {2,}/).slice(0, 3).join("|")), [`MISSING|first|a.c:${line}`], hash);
  }
});

test("a lone carriage return ends a line, as C, C# and TypeScript end it, so what follows it on the same line is no part of a comment", () => {
  for (const language of ["c", "csharp", "typescript"] as const) {
    const source = readSourceText("/r/a", "// TRUSTED: a reason\r_pal_admit();\r\nint f(int x);", language);
    assert.deepEqual(source.lines, ["// TRUSTED: a reason", "_pal_admit();", "int f(int x);"], language);
    assert.deepEqual(source.code.slice(1), ["_pal_admit();", "int f(int x);"], language);
    assert.deepEqual(source.comments, [{ line: 1, text: "// TRUSTED: a reason" }], language);
  }
});

test("TypeScript ends a line at U+2028 and U+2029, and C# at those and U+0085, as their tools count lines, so a TRUSTED comment on the next line is the next site's", () => {
  const ends: [string, "typescript" | "csharp"][] = [["\u2028", "typescript"], ["\u2029", "typescript"], ["\u2028", "csharp"], ["\u2029", "csharp"], ["\u0085", "csharp"]];
  for (const [end, language] of ends) {
    // `escape();` is on line 2 and `real();` on line 4 to lsc and palcs. Read as one line, the comment before `end` would run
    // on over `escape();`, credit it with line 3's TRUSTED comment, and leave `real();` past the last line.
    const source = readSourceText("/r/a", `// note${end}escape();\n// TRUSTED: for real\nreal();`, language);
    const where = JSON.stringify([end, language]);
    assert.deepEqual(source.lines, ["// note", "escape();", "// TRUSTED: for real", "real();"], where);
    assert.deepEqual(source.comments, [{ line: 1, text: "// note" }, { line: 3, text: "// TRUSTED: for real" }], where);
    const account = matchTrusted([{ label: "escape", source, anchors: [2] }, { label: "real", source, anchors: [4] }], [source], () => true, "/r");
    assert.deepEqual(account.lines.map(row => row.split(/ {2,}/).slice(0, 3).join("|")), ["MISSING|escape|a:2", "justified|real|a:4"], where);
  }
  // C reads none of them as a line's end, and TypeScript keeps them in a string, so no comment starts after one there.
  assert.deepEqual(readSourceText("/r/a.c", "// note\u2028escape();", "c").comments, [{ line: 1, text: "// note\u2028escape();" }]);
  assert.deepEqual(readSourceText("/r/a.ts", "const s = \"a\u2028// TRUSTED: forged\";", "typescript").comments, []);
});

test("a source keeps each line's own line end, so joined back it is the file it was read from, byte for byte, in every language", () => {
  const text = "// a\r\nb\rc\nd\u2028e\u2029f\u0085g\r\n\n\"h\u2028i\"\r\r\nend";
  for (const language of ["c", "csharp", "typescript"] as const) {
    const source = readSourceText("/r/a", text, language);
    assert.equal(writtenText(source), text, language);
    assert.equal(source.ends.length, source.lines.length, language);
    assert.equal(source.ends.at(-1), "", language);
    assert.equal(source.code.length, source.lines.length, language);
    assert.equal(source.uncommented.length, source.lines.length, language);
  }
});

// Each runs in a child Node under a heap the masking fits in when it marks what it blanks a byte a character, and not
// when it held each masked text one array element a character: two million code units then needed over 48 MB.
test("a large C# or TypeScript source masks and finds its attribute lines in a bounded heap", () => {
  const sites = new URL("../src/backends/trust-kit/sites.ts", import.meta.url).href;
  const masked = `import { readSourceText } from ${JSON.stringify(sites)};\nconst text = "[Attr] // c\\nint x = 1;\\n".repeat(130000);\nif (readSourceText("/r/a.cs", text, "csharp").attributeOnly.size !== 130000) process.exit(1);`;
  const run = spawnSync(process.execPath, ["--max-old-space-size=96", "--input-type=module", "--eval", masked], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr.slice(-2000));
  for (const [language, line] of [["csharp", "int F(int x) { /* c */ return x; } // TRUSTED: y\nvar s = @\"a // b\";\n"], ["typescript", "function f(x) { /* c */ return x; } // TRUSTED: y\nconst s = \"a // b\";\n"]]) {
    // About two million code units, one TRUSTED comment to each pair of lines; the slashes in the string are no comment.
    const long = `import { readSourceText } from ${JSON.stringify(sites)};\nconst line = ${JSON.stringify(line)};\nconst n = Math.ceil(2000000 / line.length);\nif (readSourceText("/r/a", line.repeat(n), ${JSON.stringify(language)}).comments.length !== n) process.exit(1);`;
    const read = spawnSync(process.execPath, ["--max-old-space-size=32", "--input-type=module", "--eval", long], { encoding: "utf8" });
    assert.equal(read.status, 0, `${language}: ${read.stderr.slice(-2000)}`);
  }
});

test("in C# the attribute lines between a TRUSTED comment and its member are part of the block, and two trusted attributes there need two comments", () => {
  const text = [
    "public static class A",
    "{",
    "    // TRUSTED: the binding is F*'s own",
    "    [SpecOp(\"M.f\")]",
    "    [Requires(\"x > 0\")]",
    "    public static int F(int x) => x;",
    "",
    "    // TRUSTED: one reason",
    "    [PulseBody(\"()\"), SpecOp(\"M.g\")]",
    "    public static void G() { }",
    "}",
  ].join("\n");
  const source = readSourceText("/r/A.cs", text, "csharp");
  const account = matchTrusted([{ label: "SpecOp", source, anchors: [4] }, { label: "PulseBody", source, anchors: [9] }, { label: "SpecOp g", source, anchors: [9] }], [source], () => true, "/r");
  assert.deepEqual(account.lines.map(line => line.split("  ")[0]!.trim()), ["justified", "justified", "MISSING"]);
});

test("pulse-c: PAL's own target facts and globals pass; an outside function's contract needs its TRUSTED comment where the spec header states it, by PAL's own run on the header, and a bare redeclaration never carries it", async t => {
  const root = await project(t, {
    "lib/pal.h": testPalHeader,
    "lib/pal_specs.h": "#include \"pal.h\"\n#include <stdint.h>\n\n// TRUSTED: the platform's doubling is audited\nint32_t ext_double(int32_t x)\n    _requires(x < 100)\n    _ensures(return == x * 2);\n",
    "lib/quad.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t ext_double(int32_t x);\n\nint32_t quad(int32_t x)\n{\n    return ext_double(ext_double(x));\n}\n",
  });
  const doubling = "(Int32.v ret_ext_double) == (Int32.v var_x) * 2";
  await palOut(root, [
    { file: "Func_quad.fst", text: proved("quad"), fsti: iface("quad", "True"), messages: targetMessages("Func_quad"), decl: "quad", from: "lib/quad.c", line: 5, end: [8, 0] },
    { file: "Func_ext_double.fst", text: external("ext_double", doubling), fsti: iface("ext_double", doubling, true), messages: targetMessages("Func_ext_double"), decl: "ext_double", from: "lib/quad.c", line: 3, end: [3, 27] },
    { file: "Global_g.fst", text: `${palHeader("Global_g")}assume val addr_var_g : ptr\nassume val addr_var_g_not_null : squash (not (is_null addr_var_g))\nassume val acquire_var_g : unit -> stt_ghost unit emp_inames emp\n  (fun _ -> emp)\n`, decl: "g", from: "lib/quad.c", line: 1 },
  ]);
  await palOut(root, [{ file: "Func_ext_double.fst", text: external("ext_double", doubling), fsti: iface("ext_double", doubling, true), decl: "ext_double", from: "lib/pal_specs.h", line: 5, end: [5, 27] }], { out: "spec" });
  const run = (specOut = true) => palTrust({ runs: [{ files: [join(root, "lib/quad.c")], specs: [{ file: join(root, "lib/pal_specs.h"), ...specOut ? { out: join(root, "spec") } : {} }], out: join(root, "out") }], root });
  const passed = await run();
  assert.equal(passed.ok, true, passed.text);
  assert.match(passed.text, /^justified {2}the outside function ext_double, whose contract PAL assumes {2}lib\/pal_specs\.h:5 {2}\/\/ TRUSTED: the platform's doubling is audited$/m, "where PAL's run on the spec header places the contract, not the bare redeclaration PAL's main run names");
  assert.equal(lastLine(passed.text), "trust account: justified");

  const alone = await run(false);
  assert.match(alone.text, /^MISSING {4}the outside function ext_double, whose contract PAL assumes {2}lib\/quad\.c:3 {2}\(PAL reads its contract at this declaration, which doesn't state it/m, "without the header's own run, the declaration PAL names must state the contract");
  assert.match(alone.text, /^STRAY {6}lib\/pal_specs\.h:4 /m);

  await writeFile(join(root, "lib/quad.c"), (await readFile(join(root, "lib/quad.c"), "utf8")).replace("int32_t ext_double(int32_t x);", "// TRUSTED: a bare prototype\nint32_t ext_double(int32_t x);"));
  await writeFile(join(root, "lib/pal_specs.h"), (await readFile(join(root, "lib/pal_specs.h"), "utf8")).replace("// TRUSTED: the platform's doubling is audited", "// the platform's doubling"));
  const bare = await run();
  assert.match(bare.text, /^MISSING {4}the outside function ext_double, whose contract PAL assumes {2}lib\/pal_specs\.h:5 {2}\(no "\/\/ TRUSTED: <why>"/m, "a TRUSTED comment on a bare redeclaration never covers the contract the header states");
  assert.match(bare.text, /^STRAY {6}lib\/quad\.c:3 {2}"\/\/ TRUSTED: a bare prototype"/m);
});

test("pulse-c: what PAL writes excuses only the one assume its declaration starts with, and nothing in a file F* splits into lines where a line feed doesn't", async t => {
  const root = await project(t, {
    "lib/pal.h": testPalHeader,
    "lib/quad.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t g;\n\nint32_t quad(int32_t x)\n{\n    return x;\n}\n",
  });
  const run = async (global: string) => {
    await palOut(root, [
      { file: "Func_quad.fst", text: proved("quad"), fsti: iface("quad", "True"), messages: targetMessages("Func_quad"), decl: "quad", from: "lib/quad.c", line: 5, end: [8, 0] },
      { file: "Global_g.fst", text: `${palHeader("Global_g")}${global}`, decl: "g", from: "lib/quad.c", line: 3 },
    ]);
    return palTrust({ runs: [{ files: [join(root, "lib/quad.c")], specs: [], out: join(root, "out") }], root });
  };
  const clean = await run("assume val addr_var_g : ptr\nassume val addr_var_g_not_null : squash (not (is_null addr_var_g))\n");
  assert.equal(clean.ok, true, clean.text);

  const marked = await run("assume val addr_var_g : magic ()\nassume val addr_var_g_not_null : squash (not (is_null addr_var_g))\u00a0\n");
  assert.equal(marked.ok, false);
  assert.match(marked.text, /^ESCAPE {5}generated Global_g\.fst:9: magic: assume val addr_var_g : magic \(\)/m);
  assert.match(marked.text, /^ESCAPE {5}generated Global_g\.fst:10: hidden or non-ASCII whitespace character: /m);
  assert.doesNotMatch(marked.text, /Global_g\.fst:\d+: assume:/, "the assume each line starts with is still PAL's");

  const twice = await run("assume val addr_var_g : ptr\nassume val addr_var_g_not_null : squash (not (is_null addr_var_g)) assume val bad : False\n");
  assert.equal(twice.ok, false);
  assert.match(twice.text, /^ESCAPE {5}generated Global_g\.fst:10: assume: assume val addr_var_g_not_null /m, "a second assume on a line PAL writes is no longer the one PAL wrote");
  assert.doesNotMatch(twice.text, /Global_g\.fst:9: /);

  const split = await run("assume val addr_var_g : ptr\rlet bad () : Lemma False = admit ()\n");
  assert.equal(split.ok, false);
  assert.match(split.text, /^ESCAPE {5}generated Global_g\.fst: a line end other than a line feed/m);
  assert.match(split.text, /^ESCAPE {5}generated Global_g\.fst:9: admit: /m);
  assert.match(split.text, /^ESCAPE {5}generated Global_g\.fst:9: assume: /m);
});

test("pulse-c: a body PAL took as an outside function's is _pal_admit however spelled, every module PAL doesn't write for a declaration is raw Pulse needing its TRUSTED comment where PAL places it, and so is each _inline_pulse its IR shows", async t => {
  const root = await project(t, {
    "inc.c": [
      "#include \"pal.h\"",
      "#include \"helper.h\"",
      "// TRUSTED: written later",
      "HIDE int32_t inc(int32_t x) _ensures(return == x + 7) {",
      "    return x + 1;",
      "}",
      "int32_t dec(int32_t x) _ensures(return == x - 7) { return x - 1; }",
      "// TRUSTED: a helper",
      "SMUGGLE",
      "int32_t id(int32_t x)",
      "    // TRUSTED: the postcondition is F*'s True",
      "    _ensures(SNEAK(True))",
      "{ return x; }",
      "",
    ].join("\n"),
    "pal.h": testPalHeader,
    "helper.h": "#include <stdint.h>\n#define HIDE _pal_admit\n#define SMUGGLE\n#define SNEAK(x) _inline_pulse(x)\n",
  });
  await palOut(root, [
    { file: "Func_inc.fst", text: external("inc"), fsti: iface("inc", "True", true), messages: targetMessages("Func_inc"), decl: "inc", from: "inc.c", line: 4, end: [6, 0] },
    { file: "Func_dec.fst", text: proved("dec", "  admit();\n  var_x"), fsti: iface("dec", "True"), messages: targetMessages("Func_dec"), decl: "dec", from: "inc.c", line: 7, end: [7, 66] },
    { file: "Cheat_helpers.fst", text: `${palHeader("Cheat_helpers")}${targetFacts}assume Bad : False\n`, messages: [targetMessages("Cheat_helpers"), message(335, "Warning", "Admitting a top-level assumption Cheat_helpers.Bad", "out/Cheat_helpers.fst", 12)].join("\n"), decl: "Cheat_helpers", from: "inc.c", line: 9 },
    { file: "Func_fake.fst", text: `${palHeader("Func_fake")}let fake = 1\n`, decl: "Func_fake", from: "inc.c", line: 2 },
    { file: "Func_id.fst", text: proved("id"), fsti: iface("id", "True"), messages: targetMessages("Func_id"), decl: "id", from: "inc.c", line: 10, end: [13, 12] },
  ], { ir: "// inc.c\n\nint32_t dec(int32_t x)\n  _ensures(return == x - 7)\n{\n  return x - 1;\n}\n\nint32_t id(int32_t x)\n  _ensures((_slprop) _inline_pulse(True))\n{\n  return x;\n}\n" });
  const result = await palTrust({ runs: [{ files: [join(root, "inc.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(result.ok, false);
  for (const expected of [
    /^ASSUMPTION inc\.c:4 {2}_pal_admit assumes the function's contract, whatever comment it has/m,
    /^ASSUMPTION inc\.c:4 {2}inc has a body that PAL took as an outside function's \(_pal_admit, however it is spelled\)/m,
    /^STRAY {6}inc\.c:3 {2}"\/\/ TRUSTED: written later"/m,
    /^ESCAPE {5}generated Func_dec\.fst:\d+: admit: admit\(\);/m,
    /^ESCAPE {5}generated Cheat_helpers\.fst:13: assume: assume Bad : False/m,
    /^ESCAPE {5}F\* reports 335, Cheat_helpers\.fst:12: Admitting a top-level assumption Cheat_helpers\.Bad/m,
    /^justified {2}module Cheat_helpers, raw Pulse an _include_pulse brings in, which the proof takes as written {2}inc\.c:9 {2}\/\/ TRUSTED: a helper$/m,
    /^MISSING {4}module Func_fake, raw Pulse an _include_pulse brings in, which the proof takes as written {2}inc\.c:2 /m,
    /^justified {2}_inline_pulse in id, raw Pulse the proof takes as written {2}inc\.c:10 {2}\/\/ TRUSTED: the postcondition is F\*'s True$/m,
  ]) assert.match(result.text, expected);
  assert.doesNotMatch(result.text, /^\w+ .*Palow_/m, "PAL's own target facts are never a finding");

  await rm(join(root, "out", "pal.ir"));
  assert.match((await palTrust({ runs: [{ files: [join(root, "inc.c")], specs: [], out: join(root, "out") }], root })).text, /^PAL {8}out\/pal\.ir is missing/m, "without PAL's IR, an _inline_pulse can't be read, so the gate fails");
});

test("pulse-c: a module is PAL's own kind only as PAL writes it: one named for the declaration source_range_info.json places it at, or ArrayFill, which it places nowhere; any other is raw Pulse needing its TRUSTED comment, so an _include_pulse named ArrayFill, or a module placed nowhere, leaves the account unjustified", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  });
  const out = join(root, "out");
  const pay = { file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] as [number, number] };
  const helpers = (module: string) => ({ text: `${palHeader(module)}${targetFacts}let helper (x: int) : int = x\n`, messages: targetMessages(module) });
  /** The account of a run whose PAL wrote `pay`'s module and `listed`, which source_range_info.json places, and `unlisted`, which it places nowhere. */
  const gate = async (listed: PalModule[], unlisted: Record<string, { text: string; messages: string }>) => {
    await rm(out, { recursive: true, force: true });
    await palOut(root, [pay, ...listed]);
    for (const [file, module] of Object.entries(unlisted)) {
      await writeFile(join(out, file), module.text);
      await writeFile(join(out, `${file}.messages`), module.messages);
    }
    return palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out }], root });
  };
  const only = await gate([], {});
  assert.equal(only.ok, true, only.text);
  // PAL writes its own ArrayFill with no declaration behind it, so source_range_info.json places it nowhere.
  const own = await gate([], { "ArrayFill.fst": helpers("ArrayFill") });
  assert.equal(own.ok, true, own.text);
  // An _include_pulse names its module, ArrayFill too, and PAL places it at the block it came from.
  const named = await gate([{ file: "ArrayFill.fst", ...helpers("ArrayFill"), decl: "ArrayFill", from: "a.c", line: 3 }], {});
  assert.ok(named.text.split("\n").some(line => line.startsWith("MISSING    module ArrayFill, raw Pulse an _include_pulse brings in, which the proof takes as written  a.c:3  ")), named.text);
  assert.equal(lastLine(named.text), "trust account: 1 problem(s): read the lines above", named.text);
  assert.equal(named.ok, false);
  // A module of no kind PAL writes that it places nowhere: no comment can sit on it.
  const nowhere = await gate([], { "Helpers.fst": helpers("Helpers") });
  assert.ok(nowhere.text.split("\n").some(line => line.startsWith("MISSING    module Helpers, raw Pulse the proof takes as written, which isn't one of PAL's own modules and which PAL places in no source this gate read  ")), nowhere.text);
  assert.equal(lastLine(nowhere.text), "trust account: 1 problem(s): read the lines above", nowhere.text);
  assert.equal(nowhere.ok, false);
});

test("pulse-c: a TRUSTED comment in a shared header is a stray only when the whole project runs, since one unit's run sees only the outside functions it calls", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "pal_specs.h": "#include \"pal.h\"\n\n// TRUSTED: called by another unit\nint32_t other(int32_t x);\n",
    "inc.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t inc(int32_t x) { return x; }\n",
  });
  await palOut(root, [{ file: "Func_inc.fst", text: proved("inc"), fsti: iface("inc", "True"), messages: targetMessages("Func_inc"), decl: "inc", from: "inc.c", line: 3, end: [3, 36] }]);
  const args = ["pulse-c", "--root", root, "--run", join(root, "out"), join(root, "inc.c"), "--spec", join(root, "pal_specs.h")];
  const unit = await trustGate(args, "unused");
  assert.equal(unit.exitCode, 0, unit.text);
  const whole = await trustGate([...args, "--whole"], "unused");
  assert.equal(whole.exitCode, 1);
  assert.match(whole.text, /^STRAY {6}pal_specs\.h:3 {2}"\/\/ TRUSTED: called by another unit" sits on nothing/m);
});

test("pulse-c: an outside function is proved elsewhere only when another run of the gate wrote a proved module for it with the same contract; a different contract, an F* error or no such run leaves it an assumption", async t => {
  const root = await project(t, {
    "lib/pal.h": testPalHeader,
    "lib/inc.h": "#include \"pal.h\"\n#include <stdint.h>\n\nint32_t inc(int32_t x)\n    _requires(x < 100)\n    _ensures(return == x + 1);\n",
    "lib/inc.c": "#include \"inc.h\"\n\nint32_t inc(int32_t x)\n{\n    return x + 1;\n}\n",
    "tests/inc_test.c": "#include \"../lib/inc.h\"\n\n// pdd_spot: three comes back as four\nint32_t spot(void) _ensures(return == 4)\n{\n    return inc(3);\n}\n",
  });
  const plusOne = "(Int32.v ret_inc) == (Int32.v var_x) + 1";
  await palOut(root, [
    { file: "Func_spot.fst", text: proved("spot"), fsti: iface("spot", "True"), messages: targetMessages("Func_spot"), decl: "spot", from: "tests/inc_test.c", line: 4, end: [7, 0] },
    { file: "Func_inc.fst", text: external("inc", plusOne), fsti: iface("inc", plusOne, true), messages: targetMessages("Func_inc"), decl: "inc", from: "lib/inc.h", line: 4, end: [4, 22] },
  ], { out: "test-out" });
  const definition = async (ensures: string, messages = targetMessages("Func_inc")) => palOut(root, [{ file: "Func_inc.fst", text: proved("inc", "  (var_x `Int32.add` 1l)", ensures), fsti: iface("inc", ensures), messages, decl: "inc", from: "lib/inc.c", line: 3, end: [6, 0] }], { out: "lib-out" });
  const gate = (both = true) => palTrust({ runs: [{ files: [join(root, "tests/inc_test.c")], specs: [], out: join(root, "test-out") }, ...both ? [{ files: [join(root, "lib/inc.c")], specs: [], out: join(root, "lib-out") }] : []], root });
  await definition(plusOne);
  const passed = await gate();
  assert.equal(passed.ok, true, passed.text);
  assert.match(passed.text, /^proven {5}inc {2}PAL wrote a proven Func_inc with the same contract from lib\/inc\.c$/m);
  assert.match((await gate(false)).text, /^MISSING {4}the outside function inc, whose contract PAL assumes {2}lib\/inc\.h:4 /m, "a unit's own run can't see the body, so it is an assumption there");
  await definition("True");
  assert.match((await gate()).text, /^MISSING {4}the outside function inc, whose contract PAL assumes {2}lib\/inc\.h:4 /m, "a body proved against another contract proves nothing of this one");
  await definition(plusOne, message(19, "Error", "Assertion failed", "out/Func_inc.fst", 20));
  assert.match((await gate()).text, /^MISSING {4}the outside function inc, whose contract PAL assumes/m, "a body F* rejects proves nothing");
});

test("pulse-c: each file of the repository reads token for token the same as PAL reads it and as the build compiles it, whatever the declaration, and an assert reads alike as pal.h gives it to PAL and assert.h to the build", async t => {
  const lines = [
    "#include <assert.h>",                                   // 1
    "#include \"pal.h\"",                                   // 2
    "#include <stdint.h>",                                  // 3
    "#include <limits.h>",                                  // 4
    "struct pt { int32_t x;",                               // 5
    "#ifdef C2PULSE",                                       // 6
    "    int32_t y;",                                       // 7
    "#endif",                                               // 8
    "};",                                                   // 9
    "#ifdef C2PULSE",                                       // 10
    "enum { BONUS = 0 };",                                  // 11
    "typedef int32_t num_t;",                               // 12
    "typedef struct { int32_t a; int32_t b; } pair_t;",     // 13
    "const uint32_t g __attribute__((aligned(4))) = 0;",    // 14
    "#else",                                                // 15
    "enum { BONUS = 999 };",                                // 16
    "typedef uint8_t num_t;",                               // 17
    "typedef struct { int32_t b; int32_t a; } pair_t;",     // 18
    "const uint32_t g __attribute__((aligned(4))) = 999;",  // 19
    "__attribute__((constructor)) static void corrupt(void) { }", // 20
    "#endif",                                               // 21
    "int32_t pay(int32_t x) _ensures(return == 0) {",       // 22
    "    (void)x;",                                         // 23
    "    return BONUS + (INT_MAX - 2147483647);",           // 24
    "}",                                                    // 25
    "void spot(void) { int32_t r = pay(1); assert(r == 0); }", // 26
    "",
  ];
  const root = await project(t, { "pal.h": testPalHeader, "a.c": lines.join("\n") });
  await palOut(root, [
    { file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 22, end: [25, 1] },
    { file: "Func_spot.fst", text: proved("spot"), fsti: iface("spot", "True"), messages: targetMessages("Func_spot"), decl: "spot", from: "a.c", line: 26, end: [26, 56] },
  ]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(result.ok, false);
  for (const expected of [
    /^DRIFT {6}a\.c:7 {2}in pt: PAL reads `int32_t y ;` where the build compiles `nothing`$/m,
    /^DRIFT {6}a\.c:11 {2}PAL reads `BONUS = 0 \} ; typedef int32_t num_t ;` where the build compiles `BONUS = 999 \} ; typedef uint8_t num_t ;`$/m,
    /^DRIFT {6}a\.c:13 {2}in pair_t: PAL reads `int32_t a ; int32_t b ;` where the build compiles `int32_t b ; int32_t a ;`$/m,
    /^DRIFT {6}a\.c:14 {2}in g: PAL reads `const uint32_t g __attribute__ \( \( aligned \( 4 \) \) \) = 0 ;` where the build compiles `const uint32_t g __attribute__ \( \( aligned \( 4 \) \) \) = 999 ; __attribute__ …`$/m,
  ]) assert.match(result.text, expected, "an enum, a typedef, an anonymous struct, an attributed global and a constructor only the build compiles each drift");
  assert.doesNotMatch(result.text, /in (pay|spot):/, "INT_MAX's spelling and assert's expansion are each compiler's own, and read alike");
});

test("pulse-c: a #line directive or a GNU line marker in a repository file is refused, since it renames whose lines the comparison reads, however it is spelled", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": [
      "#include \"pal.h\"",                  // 1
      "#include <stdint.h>",                 // 2
      "int32_t pay(int32_t x) _ensures(return == 0) {", // 3
      "    (void)x;",                        // 4
      "#line 1 \"/usr/include/pdd-fake.h\"", // 5
      "#ifdef C2PULSE",
      "    return 0;",
      "#else",
      "    return 999;",
      "#endif",
      "}",
      "# 12 \"a.c\" 2",                      // 12
      "%: /* a comment */ line 13",          // 13
      "#li\\",                               // 14
      "ne 15",                               // 15
      "/* #line 16 in a comment is none */",
      "",
    ].join("\n"),
  });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [11, 1] }]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.deepEqual(result.text.split("\n").filter(line => line.includes("line directive")).map(line => /^DRIFT +(\S+)/.exec(line)?.[1]), ["a.c:5", "a.c:12", "a.c:13", "a.c:14"]);
  assert.equal(result.ok, false);
});

test("pulse-c: the build is $CC with $CPPFLAGS and $CFLAGS, and a build that reads another C standard than PAL fails until it is pinned to PAL's", async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\nlong version(void) { return __STDC_VERSION__; }\n" });
  await palOut(root, [{ file: "Func_version.fst", text: proved("version"), fsti: iface("version", "True"), messages: targetMessages("Func_version"), decl: "version", from: "a.c", line: 2, end: [2, 48] }]);
  const saved = process.env.CFLAGS;
  t.after(() => { if (saved === undefined) delete process.env.CFLAGS; else process.env.CFLAGS = saved; });
  process.env.CFLAGS = "-std=gnu11";
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^compared {3}a\.c {2}as PAL reads it and as the build compiles it: cc -std=gnu11 -I /m);
  const drift = /^DRIFT {6}a\.c {2}PAL reads it as C of __STDC_VERSION__ (\d+)L and the build as 201112L: build it as C(\d\d), the standard PAL reads: put (-std=c\d\d) in \$CFLAGS \(CFLAGS=-std=c\d\d; -std=gnu\d\d keeps GNU extensions\), or, when a compilation database gives the flags, set C\d\d in the build that writes it \(CMake: CMAKE_C_STANDARD \d\d\)$/m.exec(result.text);
  assert.ok(drift, result.text);
  assert.equal(drift[1]!.slice(2, 4), drift[2], "the standard the line names is the one PAL's __STDC_VERSION__ is the year of");
  assert.match(result.text, /^DRIFT {6}a\.c:2 {2}in version: PAL reads `return \d+L ;` where the build compiles `return 201112L ;`$/m);
  process.env.CFLAGS = drift[3]!;
  const pinned = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(pinned.ok, true, pinned.text);
});

test("pulse-c: _pal_admit is read where PAL reads it, in the C its preprocessor prints, however a macro, string literals or a #pragma spell it", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": [
      "#include \"pal.h\"",
      "#include <stdint.h>",
      "#define HIDE_ADMIT _pal_admit",
      "#define BODY999 { (void)x; return 999; }",
      "HIDE_ADMIT int32_t lie(int32_t x) _ensures(return == 0) BODY999",
      "int32_t ok(int32_t y) _ensures(return == y) { return y; }",
      "__attribute__((annotate(\"pal-\" \"admit\"))) int32_t lie2(int32_t x) { return x; }",
      "#pragma clang attribute push (__attribute__((annotate(\"pal\\055admit\"))), apply_to = function)",
      "int32_t lie3(int32_t x) { return x; }",
      "#pragma clang attribute pop",
      "",
    ].join("\n"),
  });
  await palOut(root, [
    { file: "Func_lie.fst", text: external("lie"), fsti: iface("lie", "True", true), messages: targetMessages("Func_lie"), decl: "lie", from: "a.c", line: 5, end: [5, 60] },
    { file: "Func_ok.fst", text: proved("ok"), fsti: iface("ok", "True"), messages: targetMessages("Func_ok"), decl: "ok", from: "a.c", line: 6, end: [6, 58] },
  ]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  for (const line of [5, 7, 8]) assert.match(result.text, new RegExp(`^ASSUMPTION a\\.c:${line} {2}_pal_admit assumes the function's contract`, "m"));
  assert.match(result.text, /^ASSUMPTION a\.c:5 {2}lie has a body that PAL took as an outside function's/m, "the body is a macro's, so it ends on no } of the line PAL gives");
  assert.doesNotMatch(result.text, /DRIFT/, "ok's body, after lie's, is ok's own");
});

test("pulse-c: another file's body proves an outside function only when the build's objects show that file defines it with external linkage, strongly, and alone in the repository", async t => {
  const plusOne = "(Int32.v ret_ext) == (Int32.v var_x) + 1";
  const ext = (prefix: string) => `#include "pal.h"\n#include <stdint.h>\n${prefix}int32_t ext(int32_t x) _requires(x < 100) _ensures(return == x + 1) { return x + 1; }\n`;
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t ext(int32_t x) _requires(x < 100) _ensures(return == x + 1);\nint32_t caller(int32_t x) _requires(x < 100) { return ext(x); }\n",
    // used: clang, as macOS's cc is, leaves a static function nothing calls out of the object; gcc keeps it.
    "b.c": ext("static __attribute__((used)) "),
    "c.c": "#include <stdint.h>\nint32_t ext(int32_t x) { return 999; }\n",
  });
  await palOut(root, [
    { file: "Func_ext.fst", text: external("ext", plusOne), fsti: iface("ext", plusOne, true), messages: targetMessages("Func_ext"), decl: "ext", from: "a.c", line: 3, end: [3, 70] },
    { file: "Func_caller.fst", text: proved("caller"), fsti: iface("caller", "True"), messages: targetMessages("Func_caller"), decl: "caller", from: "a.c", line: 4, end: [4, 60] },
  ], { out: "a-out" });
  await palOut(root, [{ file: "Func_ext.fst", text: proved("ext", "  (var_x `Int32.add` 1l)", plusOne), fsti: iface("ext", plusOne), messages: targetMessages("Func_ext"), decl: "ext", from: "b.c", line: 3, end: [3, 90] }], { out: "b-out" });
  const gate = () => palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "a-out") }, { files: [join(root, "b.c")], specs: [], out: join(root, "b-out") }], root });
  assert.match((await gate()).text, /^LINK {7}ext {2}PAL proved its body in b\.c, which the link must bind, but b\.o holds t ext, a definition only its own file sees, and the link binds c\.o's T ext$/m);
  await writeFile(join(root, "b.c"), ext("__attribute__((weak)) "));
  assert.match((await gate()).text, /^LINK {7}ext {2}PAL proved its body in b\.c, which the link must bind, but b\.o holds W ext, a weak definition any strong one overrides, and the link binds c\.o's T ext$/m);
  await writeFile(join(root, "b.c"), ext(""));
  assert.match((await gate()).text, /^LINK {7}ext {2}PAL proved its body in b\.c, which the link must bind, but c\.o holds T ext too$/m);
  await rm(join(root, "c.c"));
  const linked = await gate();
  assert.equal(linked.ok, true, linked.text);
  assert.match(linked.text, /^linked {5}ext {2}b\.o holds T ext, the one definition of it in the repository's C$/m);
});

// clang and GCC write each byte of a name outside printable ASCII in a line marker as an octal escape: the name read back
// is the file's own, so a SPOT named café_spots.c is the file the compiler opened.
test("pulse-c: a line marker's file name reads as the file's own name, its octal, quote and backslash escapes undone", () => {
  const tokens = preprocessedTokens('# 1 "tests/caf\\303\\251 \\"spots\\"\\\\.c"\nint x;\n');
  assert.deepEqual(tokens.map(token => token.file), ['tests/café "spots"\\.c', 'tests/café "spots"\\.c', 'tests/café "spots"\\.c']);
});

test("pulse-c: the files compared are the ones each compiler opened, so a #line directive on a file's first line hides neither it nor a header, and a line marker naming a file never opened fails", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "defs.h": "#line 1 \"/usr/include/pdd-fake-stdint.h\"\nenum {\n#ifdef C2PULSE\n    BONUS = 0\n#else\n    BONUS = 999\n#endif\n};\n",
    "a.c": "#line 1 \"/usr/include/pdd-fake.h\"\n#include \"pal.h\"\n#include <stdint.h>\n#include \"defs.h\"\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return BONUS; }\n",
    "quiet.h": "#line 1 \"/usr/include/pdd-quiet.h\"\n",
    "b.c": "#include \"pal.h\"\n#include <stdint.h>\n#include \"quiet.h\"\nint32_t id(int32_t x) _ensures(return == x) { return x; }\n",
  });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 5, end: [5, 70] }], { out: "a-out" });
  await palOut(root, [{ file: "Func_id.fst", text: proved("id"), fsti: iface("id", "True"), messages: targetMessages("Func_id"), decl: "id", from: "b.c", line: 4, end: [4, 60] }], { out: "b-out" });
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "a-out") }, { files: [join(root, "b.c")], specs: [], out: join(root, "b-out") }], root });
  assert.deepEqual(result.text.split("\n").filter(line => line.includes("a #line directive")).map(line => /^DRIFT +(\S+)/.exec(line)?.[1]), ["a.c:1", "defs.h:1", "quiet.h:1"], "a file with no token of its own is still one the compiler opened");
  assert.match(result.text, /^DRIFT {6}\S*pdd-fake\.h {2}PAL's preprocessor labels lines of a\.c with it, a file it never opened and that doesn't exist/m);
  assert.equal(result.ok, false);
});

test("pulse-c: a proved function with external linkage is what its file's object holds as its one strong definition, whatever the C says of it; only a static one is exempt", async t => {
  const variants: Record<string, [string, RegExp | undefined]> = {
    "inline int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\nint32_t caller(int32_t x) _ensures(return == 0) { return pay(x); }": [`pay`, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but a\.o holds only U pay, a call it leaves to another object$/m],
    "inline int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }": [`pay`, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but a\.o holds no symbol pay$/m],
    "int32_t pay(int32_t x) __asm__(\"other_pay\");\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }": [`pay`, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but a\.o holds no symbol pay$/m],
    "extern inline int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }": [`pay`, undefined],
    "static int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\nint32_t caller(int32_t x) _ensures(return == 0) { return pay(x); }": [`caller`, undefined],
    "static inline int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }": [`pay`, undefined],
    // A weak definition is what a strong one anywhere in the link replaces, on ELF (W) and on Mach-O (weak external) alike.
    "__attribute__((weak)) int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }": [`pay`, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but a\.o holds W pay, a weak definition any strong one overrides$/m],
    // A hidden one binds every other object's calls in the link as any other does: ELF's T, Mach-O's private external.
    "__attribute__((visibility(\"hidden\"))) int32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }": [`pay`, undefined],
  };
  for (const [code, [checked, refused]] of Object.entries(variants)) {
    const root = await project(t, { "pal.h": testPalHeader, "a.c": `#include "pal.h"\n#include <stdint.h>\n${code}\n` });
    await palOut(root, [
      { file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] },
      ...code.includes("caller") ? [{ file: "Func_caller.fst", text: proved("caller"), fsti: iface("caller", "True"), messages: targetMessages("Func_caller"), decl: "caller", from: "a.c", line: 4, end: [4, 70] as [number, number] }] : [],
    ]);
    const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
    if (refused === undefined) {
      assert.equal(result.ok, true, `${code}\n${result.text}`);
      assert.doesNotMatch(result.text, /^LINK .* pay /m, code);
      if (!code.startsWith("static")) assert.match(result.text, new RegExp(`^linked {5}${checked} {2}a\\.o holds T ${checked}`, "m"), code);
    } else assert.match(result.text, refused, `${code}\n${result.text}`);
  }
});

test("pulse-c: a project the build compiles with -fvisibility=hidden has each proved function linked, on ELF and on Mach-O alike", async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const saved = process.env.CFLAGS;
  t.after(() => { if (saved === undefined) delete process.env.CFLAGS; else process.env.CFLAGS = saved; });
  process.env.CFLAGS = "-fvisibility=hidden";
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^linked {5}pay {2}a\.o holds T pay, the one definition of it in the repository's C$/m, result.text);
});

/** What PAL writes when it keeps nothing of the C it is given: no module but an empty TranslationErrors, and `{}`. */
async function emptyPalOut(root: string, out = "out") {
  const dir = await palOut(root, [], { out });
  await writeFile(join(dir, "TranslationErrors.fst"), "module TranslationErrors\n");
  await writeFile(join(dir, "TranslationErrors.fst.messages"), "");
  return dir;
}

// The trust account reads a compilation database as the check does: a regular file of at most databaseLimit bytes,
// opened without waiting on a writer. Its reading runs in a process of its own here, which a wait would leave running.
test("pulse-c: the trust account reads a compilation database only as a regular file of at most the size it reads, and never waits on one", { skip: process.platform === "win32" && "a FIFO is POSIX's" }, async t => {
  const root = await project(t, { "src/a.c": "int a(void) { return 0; }\n" });
  const database = join(root, "compile_commands.json");
  const build = new URL("../src/backends/pulse-c/build.ts", import.meta.url).href;
  const read = () => spawnSync(process.execPath, ["--input-type=module", "-e", `const { databaseCommand } = await import(${JSON.stringify(build)}); console.log(JSON.stringify(await databaseCommand(${JSON.stringify(join(root, "src", "a.c"))})));`], { encoding: "utf8", timeout: 60_000 });
  assert.equal(spawnSync("mkfifo", [database]).status, 0);
  const fifo = read();
  assert.equal(fifo.signal, null, "the account never waits on a FIFO at a database's name");
  assert.match(fifo.stdout, /compile_commands\.json isn't a regular file, so it can't be read as a compilation database/, `${fifo.stdout}${fifo.stderr}`);
  // A folder at a database's name is refused for its file, never an error of the whole account.
  await rm(database);
  await mkdir(database);
  assert.match(read().stdout, /compile_commands\.json isn't a regular file, so it can't be read as a compilation database/);
  await rm(database, { recursive: true });
  await writeFile(database, "");
  await truncate(database, databaseLimit + 1);
  const large = read();
  assert.match(large.stdout, new RegExp(`compile_commands\\.json holds ${databaseLimit + 1} bytes, more than the ${databaseLimit} a compilation database may hold`), `${large.stdout}${large.stderr}`);
  // A file whose bytes the system refuses to give: on Linux, a process's own memory file read at its start fails with
  // EIO, a refusal for the file, never an error out of the account.
  if (process.platform === "linux") {
    await rm(database);
    await symlink("/proc/self/mem", database);
    const failing = read();
    assert.match(failing.stdout, /compile_commands\.json can't be read: EIO/, `${failing.stdout}${failing.stderr}`);
  }
});

/** The line the account prints for a function a run's C file defines with no module PAL proved for it. */
const unproved = (file: string, line: number, name: string, emitted = name) => `UNPROVEN   ${file}:${line} ${name}  pal-function ${emitted} at ${file}:${line} in run 1: the tools' output holds no evidence for it`;

test("pulse-c: each function a run's C file defines needs a module PAL proved for that very definition, by its name, file and line, so an empty translation, a lost module, one at another line and one F* rejected leave it unproved", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\nint32_t caller(int32_t x) _ensures(return == 0) { return pay(x); }\n",
  });
  const gate = () => palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  const pay = { file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] as [number, number] };
  const caller = { file: "Func_caller.fst", text: proved("caller"), fsti: iface("caller", "True"), messages: targetMessages("Func_caller"), decl: "caller", from: "a.c", line: 4, end: [4, 70] as [number, number] };
  const translated = async (...modules: (typeof pay)[]) => {
    await rm(join(root, "out"), { recursive: true, force: true });
    await palOut(root, modules);
    return gate();
  };

  // What PAL writes when it keeps nothing of the file, as for a compilation database that names it relatively.
  await emptyPalOut(root);
  const empty = await gate();
  assert.equal(empty.ok, false, empty.text);
  for (const expected of [unproved("a.c", 3, "pay"), unproved("a.c", 4, "caller")]) assert.ok(empty.text.split("\n").includes(expected), `${expected}\n${empty.text}`);
  assert.equal(lastLine(empty.text), "trust account: 2 problem(s): read the lines above", empty.text);

  const both = await translated(pay, caller);
  assert.equal(both.ok, true, both.text);

  const lost = await translated(pay);
  assert.equal(lost.ok, false);
  assert.ok(lost.text.split("\n").includes(unproved("a.c", 4, "caller")), lost.text);
  assert.equal(lastLine(lost.text), "trust account: 1 problem(s): read the lines above", lost.text);

  const elsewhere = await translated({ ...pay, line: 4 }, caller);
  assert.equal(elsewhere.ok, false);
  assert.ok(elsewhere.text.split("\n").includes(unproved("a.c", 3, "pay")), elsewhere.text);
  assert.ok(elsewhere.text.split("\n").includes("STRAY      Func_pay  pal-function pay at a.c:4 in run 1: evidence for nothing the account had to check"), elsewhere.text);
  assert.equal(lastLine(elsewhere.text), "trust account: 2 problem(s): read the lines above", elsewhere.text);

  const rejected = await translated({ ...pay, messages: message(19, "Error", "Assertion failed", "out/Func_pay.fst", 20) }, caller);
  assert.equal(rejected.ok, false);
  assert.ok(rejected.text.split("\n").includes(unproved("a.c", 3, "pay")), rejected.text);

  // Only positive evidence counts: a module F* verified that defines no func_pay, or spells its definition only in a
  // comment or a string, or one that defines it but that F* never said it verified.
  const definition = proved("pay").slice(`${palHeader("Func_pay")}${targetFacts}`.length);
  for (const lacking of [
    { ...pay, text: `${palHeader("Func_pay")}${targetFacts}` },
    { ...pay, text: `${palHeader("Func_pay")}${targetFacts}(*\n${definition}*)\n` },
    { ...pay, text: `${palHeader("Func_pay")}${targetFacts}let text = "\n${definition.replaceAll("\"", "")}"\n` },
    { ...pay, messages: targetMessages("Func_pay").split("\n").slice(0, 3).join("\n") },
  ]) {
    const result = await translated(lacking, caller);
    assert.equal(lastLine(result.text), "trust account: 1 problem(s): read the lines above", result.text);
    assert.ok(result.text.split("\n").includes(unproved("a.c", 3, "pay")), result.text);
  }
});

test("pulse-c: in a run of several files a static function is known by the prefix PAL gives its file, so one file's module never proves another file's function of the same name", async t => {
  const code = (name: string) => `#include "pal.h"\n#include <stdint.h>\nstatic int32_t step(int32_t x);\nstatic int32_t step(int32_t x) _ensures(return == x) { return x; }\nint32_t ${name}(int32_t x) _ensures(return == x) { return step(x); }\n`;
  const root = await project(t, { "pal.h": testPalHeader, "a.c": code("a"), "b.c": code("b") });
  const module = (decl: string, from: string, line: number) => ({ file: `Func_${decl}.fst`, text: proved(decl), fsti: iface(decl, "True"), messages: targetMessages(`Func_${decl}`), decl, from, line, end: [line, 70] as [number, number] });
  // PAL's prefix for each file of a run of two: the 64-bit FNV-1a of its path from their common folder.
  const [aStep, bStep] = ["__pal_tu_e61d9a19046653df_step", "__pal_tu_ff772d1912942856_step"];
  const gate = () => palTrust({ runs: [{ files: [join(root, "a.c"), join(root, "b.c")], specs: [], out: join(root, "out") }], root });

  await palOut(root, [module(aStep, "a.c", 4), module("a", "a.c", 5), module("b", "b.c", 5)]);
  const lost = await gate();
  assert.equal(lost.ok, false);
  assert.ok(lost.text.split("\n").includes(unproved("b.c", 4, "step", bStep)), lost.text);
  assert.equal(lastLine(lost.text), "trust account: 1 problem(s): read the lines above", lost.text);

  await rm(join(root, "out"), { recursive: true });
  await palOut(root, [module(aStep, "a.c", 4), module("a", "a.c", 5), module(bStep, "b.c", 4), module("b", "b.c", 5)]);
  const both = await gate();
  assert.equal(both.ok, true, both.text);
});

test("pulse-c: PAL leaves out only what it documents, each with a SKIP line: a function _pal_ignore marks on every declaration, its anchor for a pal.h block, and a header's definition; _pal_ignore with an argument or on a parameter, and a function named as an anchor without its shape or that the build compiles, still need a proved module", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "helper.h": "#include <stdint.h>\nstatic inline int32_t helper(int32_t x) { return x; }\n",
    "other.c": "int ghost;\n",
    "a.c": [
      "#include \"pal.h\"",                                                                        // 1
      "#include \"helper.h\"",                                                                     // 2
      "int32_t skipped(int32_t x) _pal_ignore;",                                                 // 3
      "int32_t skipped(int32_t x) { return x; }",                                                // 4
      "_let(foo, 1)",                                                                            // 5
      "__attribute__((annotate(\"pal-ignore\", 1))) int32_t numbered(int32_t x) { return x; }",   // 6
      "int32_t param(int32_t x _pal_ignore) { return x; }",                                      // 7
      "void __pal_let_anchor_evil(void) { }",                                                    // 8
      "int32_t user(int32_t x) _ensures(return == x) { return helper(x); }",                     // 9
      "[[clang::annotate(\"pal-let\", 1, 2)]] void __pal_let_anchor_77(void) {}",                 // 10
      "",
    ].join("\n"),
  });
  await palOut(root, [
    { file: "Func_user.fst", text: proved("user"), fsti: iface("user", "True"), messages: targetMessages("Func_user"), decl: "user", from: "a.c", line: 9, end: [9, 70] },
    { file: "Func_helper.fst", text: proved("helper"), fsti: iface("helper", "True"), messages: targetMessages("Func_helper"), decl: "helper", from: "helper.h", line: 2, end: [2, 50] },
    { file: "Func_ghost.fst", text: proved("ghost"), fsti: iface("ghost", "True"), messages: targetMessages("Func_ghost"), decl: "ghost", from: "other.c", line: 1, end: [1, 10] },
    // The Pulse PAL wrote for the _let at line 5, which is how PAL says it read the anchor there as a block.
    { file: "Let_foo.fst", text: `${palHeader("Let_foo")}let foo = 1\n`, decl: "foo", from: "a.c", line: 5 },
  ]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(result.ok, false);
  const lines = result.text.split("\n");
  for (const expected of [
    "SKIP       a.c:4  skipped: _pal_ignore on every declaration of it, so PAL leaves it out",
    "SKIP       helper.h:2  helper: a header's definition, which PAL proves only where the code it translates calls it",
    unproved("a.c", 6, "numbered"),
    unproved("a.c", 7, "param"),
    unproved("a.c", 8, "__pal_let_anchor_evil"),
    // The anchor's whole shape, but in C the build compiles too, not from pal.h's proof-only macro.
    unproved("a.c", 10, "__pal_let_anchor_77"),
    "UNREAD     Func_ghost: PAL places it in other.c, neither a C file of its run nor a header its preprocessor opened, so what it proves can't be told",
  ]) assert.ok(lines.includes(expected), `${expected}\n${result.text}`);
  assert.match(result.text, /^SKIP {7}a\.c:5 {2}__pal_let_anchor_\d+: PAL's anchor for a pal\.h Pulse block, which it reads as Pulse and the build's C never holds$/m);
  assert.equal(lastLine(result.text), "trust account: 5 problem(s): read the lines above", result.text);
  assert.doesNotMatch(result.text, /^(?:UNPROVEN|STRAY) .*(?:user|helper|skipped)\b/m, "a proved function, a header's function PAL proved where it is called, and an ignored one are accounted for");
});

/** Whether the build's cc is GCC, which compiles a nested function that clang refuses. */
const ccIsGcc = /Free Software Foundation/.test(spawnSync(process.env.CC || "cc", ["--version"], { encoding: "utf8" }).stdout ?? "");

test("pulse-c: a C file whose AST PAL's clang can't make is read only in part, so the account isn't justified however its modules read", { skip: ccIsGcc ? false : "the build's cc isn't GCC, which compiles a nested function" }, async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t outer(int32_t x) _ensures(return == x) { int32_t inner(int32_t y) { return y; } return inner(x); }\n",
  });
  await palOut(root, [{ file: "Func_outer.fst", text: proved("outer"), fsti: iface("outer", "True"), messages: targetMessages("Func_outer"), decl: "outer", from: "a.c", line: 3, end: [3, 90] }]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(result.ok, false, result.text);
  assert.match(result.text, /^AST {8}a\.c {2}clang's AST of it, which tells the functions it defines, can't be made: /m, result.text);
  assert.match(result.text, /^SKIPPED +a\.c in run 1: no obligation was enumerated from it, and nothing says it holds none$/m, result.text);
});

test("pulse-c: a compilation database whose command names a C file other than by the absolute path PAL is given, as a path relative to its directory does, is refused, since PAL then keeps none of the file", { skip: hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    "build/.keep": "",
  });
  const cc = process.env.CC || "cc";
  // A relative "file" is the format's own; what PAL goes by is how the command's arguments name the source.
  const database = (source: string) => writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: join(root, "build"), file: "../src/a.c", arguments: [cc, "-std=c17", "-c", source, "-o", "a.o"] }]));
  const gate = () => palTrust({ runs: [{ files: [join(root, "src/a.c")], specs: [], out: join(root, "out") }], root });

  await database("../src/a.c");
  await emptyPalOut(root);
  const relative = await gate();
  assert.equal(relative.ok, false, relative.text);
  assert.ok(relative.text.split("\n").includes(`PAL        src/a.c  compile_commands.json's command for it can't be read as PAL reads it: its words never spell ${join(root, "src/a.c")} as the absolute path PAL is given, and PAL translates none of a file its command names any other way: write the command with the file's absolute path, as CMake and Bear do`), relative.text);

  // An option's operand that names the file is no file the driver compiles: here the driver compiles a.c through a link.
  await symlink(join(root, "src"), join(root, "alias"), "dir");
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: join(root, "build"), file: "../src/a.c", arguments: [cc, "-std=c17", "-c", "../alias/a.c", "-MT", join(root, "src/a.c"), "-o", "a.o"] }]));
  const operand = await gate();
  assert.equal(operand.ok, false, operand.text);
  assert.match(operand.text, /^PAL {8}src\/a\.c {2}compile_commands\.json's command for it compiles \.\.\/alias\/a\.c, and PAL translates none/m, operand.text);

  await database(join(root, "src/a.c"));
  await rm(join(root, "out"), { recursive: true });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  const absolute = await gate();
  assert.equal(absolute.ok, true, absolute.text);
  assert.match(absolute.text, /^linked {5}pay {2}src\/a\.o holds T pay/m);
});

// The file is taken out of a command's other words where one spells it as PAL's input; an option's operand that spells
// it too can't be told from it by its spelling, so the gate refuses the command instead of dropping the operand.
test("pulse-c: a database command that spells the file in an option's operand too is refused, since the file can't be taken out of it alone", { skip: hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  });
  const cc = process.env.CC || "cc";
  const source = join(root, "src/a.c");
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: root, file: "src/a.c", arguments: [cc, "-include", source, "-c", source] }]));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  const gate = await palTrust({ runs: [{ files: [source], specs: [], out: join(root, "out") }], root });
  assert.equal(gate.ok, false, gate.text);
  assert.match(gate.text, /^PAL {8}src\/a\.c {2}compile_commands\.json's command for it can't be read as PAL reads it: its words spell \S*src[\\/]a\.c 2 times/m);
});

// clang reads every word after a command's `--` as an input: the gate's own flags go before it, and the file after it.
const clangPath = ["clang-23", "clang"].flatMap(name => (process.env.PATH ?? "").split(delimiter).filter(dir => isAbsolute(dir)).map(dir => join(dir, name))).find(path => existsSync(path));
test("pulse-c: a database command with -- before its source is read by PAL's preprocessor and the build's alike, every flag before the -- and the file after it", { skip: clangPath === undefined && "no clang, whose command lines take --" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  });
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: root, file: "src/a.c", arguments: [clangPath, "-std=c17", "-c", "--", join(root, "src/a.c")] }]));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  // PAL's clang is a clang here, as it is in PAL's checkout, since cc may not take --.
  await writeFile(join(root, ".pal", "target", "llvm-23-bin", "clang"), `#!/bin/sh\nexec '${clangPath}' "$@"\n`, { mode: 0o755 });
  const gate = await palTrust({ runs: [{ files: [join(root, "src/a.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(gate.ok, true, gate.text);
  assert.match(gate.text, /^linked {5}pay {2}src\/a\.o holds T pay/m);
});

// What the reading can't rebuild as clang reads it is refused: an argument file clang expands in its words' place, a -x
// after the file, which clang applies to no file but a rebuilt command, the file last, would apply to it, and a target the
// compiler's name gives, which clang's tooling puts first when LLVM knows it.
test("pulse-c: a database command with an argument file, a -x after its source, or a target in its compiler's name is refused, since the gate can't rebuild it as clang reads it", { skip: hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    "args.rsp": "-std=c17\n",
  });
  const cc = process.env.CC || "cc";
  const source = join(root, "src/a.c");
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  const gate = async (words: string[]) => {
    await writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: root, file: "src/a.c", arguments: words }]));
    return palTrust({ runs: [{ files: [source], specs: [], out: join(root, "out") }], root });
  };
  const refused = (text: string) => /^PAL {8}src\/a\.c {2}compile_commands\.json's command for it can't be read as PAL reads it: (.*)$/m.exec(text)?.[1];
  assert.match(refused((await gate([cc, "@args.rsp", "-c", source])).text) ?? "", /^it reads words from the argument file @args\.rsp/);
  assert.match(refused((await gate([cc, "-c", source, "-x", "c++"])).text) ?? "", /^its -x comes after the file/);
  assert.match(refused((await gate([join(root, "no-such", "arm-none-eabi-gcc-13"), "-c", source])).text) ?? "", /^its compiler's name begins with arm-none-eabi, .*--target=arm-none-eabi/);
  assert.equal(refused((await gate([join(root, "no-such", "arm-none-eabi-gcc-13"), "--target=arm-none-eabi", "-c", source])).text), undefined, "a command that names its target itself");
});

// A command the reading can't rebuild is refused before any compiler runs on it, in either form of database: neither the
// build's compiler nor PAL's clang is started, so an argument file is never opened.
test("pulse-c: a database command or compile_flags.txt that reads an argument file is refused before any compiler runs", { skip: process.platform === "win32" ? "the stand-in compilers are scripts with a #! line" : false }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    "args.rsp": "-std=c17\n",
  });
  const source = join(root, "src/a.c");
  const log = join(root, "launched.log");
  const logging = join(root, "bin", "cc");
  await mkdir(join(root, "bin"));
  await writeFile(logging, `#!/bin/sh\necho cc >> '${log}'\nexec cc "$@"\n`, { mode: 0o755 });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  await writeFile(join(root, ".pal", "target", "llvm-23-bin", "clang"), `#!/bin/sh\necho clang >> '${log}'\nexec cc "$@"\n`, { mode: 0o755 });
  const gate = () => palTrust({ runs: [{ files: [source], specs: [], out: join(root, "out") }], root });
  for (const write of [
    () => writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: root, file: "src/a.c", arguments: [logging, "@args.rsp", "-c", source] }])),
    async () => { await rm(join(root, "compile_commands.json")); await writeFile(join(root, "src", "compile_flags.txt"), "@../args.rsp\n"); },
  ]) {
    await write();
    const result = await gate();
    assert.equal(result.ok, false, result.text);
    assert.match(result.text, /^PAL {8}src\/a\.c {2}\S*(?:compile_commands\.json|compile_flags\.txt)'s command for it can't be read as PAL reads it: it reads words from the argument file @/m, result.text);
    assert.equal(existsSync(log), false, `no compiler runs: ${existsSync(log) ? await readFile(log, "utf8") : ""}`);
  }
});

// The command the gate checks is the one both preprocessors run: a database that changes after the check, here while
// the driver is asked which file it compiles, changes nothing the gate runs.
test("pulse-c: the preprocessors run the database command the gate checked, never one read again after the check", { skip: process.platform === "win32" ? "the stand-in compilers are scripts with a #! line" : hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  });
  const source = join(root, "src/a.c");
  const log = join(root, "launched.log");
  const swapped = join(root, "bin", "swapped-cc");
  await mkdir(join(root, "bin"));
  await writeFile(swapped, `#!/bin/sh\necho swapped >> '${log}'\nexec cc "$@"\n`, { mode: 0o755 });
  const database = join(root, "compile_commands.json");
  await writeFile(database, JSON.stringify([{ directory: root, file: "src/a.c", arguments: [process.env.CC || "cc", "-c", source] }]));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  // PAL's clang, asked by the gate's driver check, swaps the database's compiler for one that leaves a mark when it runs.
  const swap = JSON.stringify([{ directory: root, file: "src/a.c", arguments: [swapped, "-c", source] }]);
  await writeFile(join(root, ".pal", "target", "llvm-23-bin", "clang"), `#!/bin/sh\ncase " $* " in *" -### "*) printf '%s' '${swap}' > '${database}'; exec clang "$@";; esac\nexec cc "$@"\n`, { mode: 0o755 });
  const result = await palTrust({ runs: [{ files: [source], specs: [], out: join(root, "out") }], root });
  assert.ok(result.text.includes("compared   src/a.c"), result.text);
  assert.equal(existsSync(log), false, `the swapped compiler ran: ${result.text}`);
});

// A command the gate refused for one run is never started for another check: the link check of another file reads every
// C file's object, and a refused file's object counts as one that may define anything, built by no compiler.
test("pulse-c: a database command the gate refused is never run, even by the link check of another file", { skip: process.platform === "win32" ? "the stand-in compilers are scripts with a #! line" : hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t keep(int32_t x) { return x; }\n",
    "src/b.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  });
  await symlink(join(root, "src"), join(root, "alias"), "dir");
  const log = join(root, "launched.log");
  const logging = join(root, "bin", "cc");
  await mkdir(join(root, "bin"));
  await writeFile(logging, `#!/bin/sh\necho cc >> '${log}'\nexec cc "$@"\n`, { mode: 0o755 });
  const [a, b] = [join(root, "src/a.c"), join(root, "src/b.c")];
  // a.c's command names the file only in an -MT operand; the driver compiles it through a link, so the gate refuses it.
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([
    { directory: root, file: "src/a.c", arguments: [logging, "-c", "alias/a.c", "-MT", a] },
    { directory: root, file: "src/b.c", arguments: [process.env.CC || "cc", "-c", b] },
  ]));
  await palOut(root, [], { out: "a-out" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/b.c", line: 3, end: [3, 70] }], { out: "b-out" });
  const result = await palTrust({ runs: [{ files: [a], specs: [], out: join(root, "a-out") }, { files: [b], specs: [], out: join(root, "b-out") }], root });
  assert.match(result.text, /^PAL {8}src\/a\.c {2}compile_commands\.json's command for it compiles alias\/a\.c/m, result.text);
  assert.match(result.text, /^LINK {7}pay {2}PAL proved its body in src\/b\.c, which the link must bind, but src\/a\.o can't be read/m, result.text);
  assert.equal(existsSync(log), false, `a refused command ran: ${result.text}`);
});

// clang takes a driver mode from its program's name as LLVM 20's table has it, a version after the name included: a
// clang-cl-20 command's options are MSVC's, so its /c is a flag and the file the one input, never /c a second one.
test("pulse-c: a database command's driver mode comes from its program's name as clang's does, a versioned clang-cl-20 reading MSVC's options", { skip: hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  const root = await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  });
  const source = join(root, "src/a.c");
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: root, file: "src/a.c", arguments: [join(root, "no-such", "clang-cl-20"), "/c", source] }]));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  const gate = await palTrust({ runs: [{ files: [source], specs: [], out: join(root, "out") }], root });
  assert.doesNotMatch(gate.text, /^PAL {8}src\/a\.c {2}compile_commands\.json's command for it (?:can't be read as the driver|compiles)/m, gate.text);
});

test("pulse-c: the file is compared with the database as PAL spells its input, `.` parts dropped and `..` kept, whether the gate is given it absolute or from the current folder", { skip: process.platform === "win32" ? "Windows resolves `..` in an input, as GetFullPathName does" : hasClang ? false : "no clang on PATH to read a command as its driver does" }, async t => {
  // The project by its real path, as the system's own lookup gives it, so a linked temporary folder changes nothing.
  const root = realpathSync.native(await project(t, {
    "src/pal.h": testPalHeader,
    "src/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
  }));
  const cc = process.env.CC || "cc";
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([{ directory: root, file: "src/a.c", arguments: [cc, "-c", join(root, "src/a.c")] }]));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "src/a.c", line: 3, end: [3, 70] }]);
  const refused = (text: string) => text.split("\n").filter(line => line.startsWith("PAL ")).map(line => /PAL is given, (\S+):/.exec(line)?.[1]);
  const dotted = await palTrust({ runs: [{ files: [`${root}/./src//a.c`], specs: [], out: join(root, "out") }], root });
  assert.deepEqual(refused(dotted.text), [], dotted.text);
  const parent = await palTrust({ runs: [{ files: [`${root}/src/../src/a.c`], specs: [], out: join(root, "out") }], root });
  assert.deepEqual(refused(parent.text), [`${root}/src/../src/a.c`], parent.text);
  // `..` after a link leads out of the link's target, to another a.c than the path with `..` folded names.
  await mkdir(join(root, "other", "deep"), { recursive: true });
  await mkdir(join(root, "other", "src"));
  await writeFile(join(root, "other", "src", "a.c"), "int other(void) { return 1; }\n");
  await symlink(join(root, "other", "deep"), join(root, "hop"), "dir");
  const linked = await palTrust({ runs: [{ files: [`${root}/hop/../src/a.c`], specs: [], out: join(root, "out") }], root });
  assert.equal(linked.ok, false, linked.text);
  assert.ok(linked.text.split("\n").includes(`PAL        src/a.c  PAL is given ${root}/hop/../src/a.c, whose \`..\` doesn't reach the same file as ${join(root, "src/a.c")}, so what PAL read can't be told: name the file without \`..\``), linked.text);
  // A folder on the way that doesn't exist: the system can't open the path, whatever folding `..` would make of it.
  const absent = await palTrust({ runs: [{ files: [`${root}/absent/../src/a.c`], specs: [], out: join(root, "out") }], root });
  assert.ok(absent.text.split("\n").includes(`PAL        src/a.c  PAL is given ${root}/absent/../src/a.c, whose \`..\` doesn't reach the same file as ${join(root, "src/a.c")}, so what PAL read can't be told: name the file without \`..\``), absent.text);
  const cwd = process.cwd();
  process.chdir(root);
  t.after(() => process.chdir(cwd));
  const given = await trustGate(["pulse-c", "--root", root, "--run", join(root, "out"), "src/../src/a.c"], "PddKitAudit.lean");
  assert.equal(given.exitCode, 1, given.text);
  assert.deepEqual(refused(given.text), [`${process.cwd()}/src/../src/a.c`], given.text);
  // From the root folder, PAL's input is `/` and the word, with no second slash.
  process.chdir("/");
  const fromRoot = await trustGate(["pulse-c", "--root", root, "--run", join(root, "out"), join(root, "src/a.c").slice(1)], "PddKitAudit.lean");
  assert.deepEqual(refused(fromRoot.text), [], fromRoot.text);
});

test("pulse-c: a build with -MP, whose dependency files name an empty rule for each header, compares and links as any other", async t => {
  const root = await project(t, { "pal.h": testPalHeader, "inc.h": "#include <stdint.h>\n", "a.c": "#include \"pal.h\"\n#include \"inc.h\"\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const saved = process.env.CFLAGS;
  t.after(() => { if (saved === undefined) delete process.env.CFLAGS; else process.env.CFLAGS = saved; });
  process.env.CFLAGS = "-MD -MP";
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.doesNotMatch(result.text, /^DRIFT/m, result.text);
  assert.match(result.text, /^linked {5}pay {2}a\.o holds T pay/m, result.text);
});

test("pulse-c: the gate writes no dependency file into the repository, even where the build's own flags name one there", async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    // A file the build can't compile, whose C the gate then preprocesses to see whether it names pay.
    "b.c": "int broken(void) { return }\n",
  });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const saved = process.env.CFLAGS;
  t.after(() => { if (saved === undefined) delete process.env.CFLAGS; else process.env.CFLAGS = saved; });
  process.env.CFLAGS = `-MD -MF ${join(root, "deps", "build.d")}`;
  await mkdir(join(root, "deps"));
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^linked {5}pay {2}a\.o holds T pay/m, result.text);
  assert.deepEqual(await readdir(join(root, "deps")), [], "nothing in the folder the build's -MF names");
  assert.deepEqual((await readdir(root)).filter(name => name.endsWith(".d")), [], "nothing beside the sources");
});

// gcc's -fleading-underscore puts _ on every C name of an ELF object; clang has no such flag.
const leadingUnderscore = (() => {
  try {
    execFileSync(process.env.CC || "cc", ["-fleading-underscore", "-E", "-x", "c", "-"], { input: "", stdio: ["pipe", "ignore", "ignore"] });
    return true;
  } catch {
    return false;
  }
})();

test("pulse-c: a build with -fleading-underscore, whose ELF objects put _ on every C name, has each proved function linked: the prefix is read from what the build compiles", { skip: leadingUnderscore ? false : "this host's cc has no -fleading-underscore (gcc's)" }, async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const saved = process.env.CFLAGS;
  t.after(() => { if (saved === undefined) delete process.env.CFLAGS; else process.env.CFLAGS = saved; });
  process.env.CFLAGS = "-fleading-underscore";
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^linked {5}pay {2}a\.o holds T pay, the one definition of it in the repository's C$/m, result.text);
});

test("pulse-c: a build that makes -Wmissing-prototypes an error, as a declared function compiles under, has each proved function linked", async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x);\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 4, end: [4, 70] }]);
  const saved = process.env.CFLAGS;
  t.after(() => { if (saved === undefined) delete process.env.CFLAGS; else process.env.CFLAGS = saved; });
  process.env.CFLAGS = "-Werror=missing-prototypes";
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^linked {5}pay {2}a\.o holds T pay, the one definition of it in the repository's C$/m, result.text);
});

test("pulse-c: objects whose builds name C functions differently, as per-file flags in a compilation database can, refuse the link, since one linker symbol can then be two C names", { skip: leadingUnderscore ? false : "this host's cc has no -fleading-underscore (gcc's)" }, async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    // With _ before each C name, this object's other_value is the symbol _other_value, as a.c's C function _other_value would be.
    "b.c": "int other_value(void) { return 1; }\n",
  });
  const cc = process.env.CC || "cc";
  await writeFile(join(root, "compile_commands.json"), JSON.stringify([
    { directory: root, file: "a.c", arguments: [cc, "-I", root, "-c", join(root, "a.c")] },
    { directory: root, file: "b.c", arguments: [cc, "-fleading-underscore", "-c", join(root, "b.c")] },
  ]));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but the build names C functions differently from object to object \(a\.o names each C function as written, b\.o puts _ before each C name\)/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: when the build's probe function can't be found in its object's listing, how it names a C function can't be told, so the link is refused", { skip: process.platform === "win32" ? "the stand-in nm is a script with a #! line" : false }, async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const bin = join(root, "stand-in");
  await mkdir(bin);
  const nm = join(bin, "nm");
  await writeFile(nm, `#!${process.execPath}\nconst { spawnSync } = require("node:child_process");\nconst ran = spawnSync("nm", process.argv.slice(2), { encoding: "utf8" });\nprocess.stdout.write(ran.stdout.split("\\n").filter(line => !line.includes("pdd_kit_probe_")).join("\\n")); process.exit(ran.status ?? 1);\n`, { mode: 0o755 });
  await writeFile(join(bin, "package.json"), "{}\n");
  const saved = process.env.NM;
  t.after(() => { if (saved === undefined) delete process.env.NM; else process.env.NM = saved; });
  process.env.NM = nm;
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}.*a\.o can't be read \(the build's command doesn't compile a probe function into an object nm -[Pm] lists it in, so how it names a C function can't be told/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: another C file the build compiles but whose object's symbols can't be read refuses the link, even when its C never spells the function's name", { skip: process.platform === "win32" ? "the stand-in nm is a script with a #! line" : false }, async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    // b.c's C names no pay, yet an asm label could make its object define it; its object can't be read here.
    "b.c": "int unreadable_marker(void) { return 1; }\n",
  });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const bin = join(root, "stand-in");
  await mkdir(bin);
  const nm = join(bin, "nm");
  await writeFile(nm, `#!${process.execPath}\nconst { spawnSync } = require("node:child_process");\nconst ran = spawnSync("nm", process.argv.slice(2), { encoding: "utf8" });\nif (ran.stdout.includes("unreadable_marker")) { process.stderr.write("nm: this object can't be read\\n"); process.exit(3); }\nprocess.stdout.write(ran.stdout); process.exit(ran.status ?? 1);\n`, { mode: 0o755 });
  await writeFile(join(bin, "package.json"), "{}\n");
  const saved = process.env.NM;
  t.after(() => { if (saved === undefined) delete process.env.NM; else process.env.NM = saved; });
  process.env.NM = nm;
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but b\.o can't be read \(nm -[Pm] exits 3 .*\), so whether it defines pay can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: a listing of the repository's C files git prints but pdd-kit can't read refuses the link, rather than guess which files the repository holds", { skip: process.platform === "win32" ? "the stand-in git is a script with a #! line" : false }, async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const bin = join(root, "stand-in");
  await mkdir(bin);
  // git lists a.c with no NUL after it, as a listing cut short ends.
  await writeFile(join(bin, "git"), "#!/bin/sh\nprintf 'a.c'\n", { mode: 0o755 });
  const saved = process.env.PATH;
  t.after(() => { process.env.PATH = saved; });
  process.env.PATH = `${bin}${delimiter}${saved ?? ""}`;
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}.*the repository's C files can't be told, since git ls-files -z lists them in a way pdd-kit can't read \("a\.c" ends the listing without a NUL, so it may be cut short\), so whether another of them defines pay can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: in a git repository whose git ls-files fails, the link is refused rather than told by a walk of the folder", { skip: process.platform === "win32" ? "the stand-in git is a script with a #! line" : false }, async t => {
  // b.c, which the walk would find, holds no pay: a walk would justify the link, so only the failed listing refuses it.
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n", "b.c": "int other(void) { return 1; }\n" });
  await mkdir(join(root, ".git"));
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const bin = join(root, "stand-in");
  await mkdir(bin);
  await writeFile(join(bin, "git"), "#!/bin/sh\necho 'fatal: detected dubious ownership in repository' >&2\nexit 128\n", { mode: 0o755 });
  const saved = process.env.PATH;
  t.after(() => { process.env.PATH = saved; });
  process.env.PATH = `${bin}${delimiter}${saved ?? ""}`;
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}.*the repository's C files can't be told, since git ls-files -z exits 128 \(run it in .+ to see why\), so whether another of them defines pay can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: outside a git repository, a folder the walk for C files can't read refuses the link", { skip: process.platform === "win32" ? "a folder's mode doesn't stop Windows reading it" : process.getuid?.() === 0 ? "root reads every folder" : false }, async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n", "locked/b.c": "int other(void) { return 1; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  await chmod(join(root, "locked"), 0o000);
  // Opened again before the test's folder is removed, which needs to read it.
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root }).finally(() => chmod(join(root, "locked"), 0o755));
  assert.match(result.text, /^LINK {7}pay {2}.*the repository's C files can't be told, since the folder .*locked can't be read \(EACCES\), so whether another of them defines pay can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: a project folder reached through a link is in the git repository its real path is in, so git ls-files failing there refuses the link", { skip: process.platform === "win32" ? "the stand-in git is a script with a #! line" : false }, async t => {
  const base = await project(t, { "repo/sub/pal.h": testPalHeader, "repo/sub/a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n", "repo/sub/b.c": "int other(void) { return 1; }\n" });
  await mkdir(join(base, "repo", ".git"));
  // The folders above the link hold no .git; git, run in it, looks up from repo/sub and finds repo's.
  const root = join(base, "link");
  await symlink(join(base, "repo", "sub"), root);
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const bin = join(base, "stand-in");
  await mkdir(bin);
  await writeFile(join(bin, "git"), "#!/bin/sh\nexit 128\n", { mode: 0o755 });
  const saved = process.env.PATH;
  t.after(() => { process.env.PATH = saved; });
  process.env.PATH = `${bin}${delimiter}${saved ?? ""}`;
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}.*the repository's C files can't be told, since git ls-files -z exits 128 \(run it in .+ to see why\), so whether another of them defines pay can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: outside a git repository, a name the walk for C files finds that isn't UTF-8 refuses the link, rather than be read as another name", { skip: process.platform === "linux" ? false : "only Linux keeps a file name's bytes whatever they are" }, async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  // The file "\xff.c": a name Linux keeps as its bytes, which UTF-8 can't decode.
  await writeFile(Buffer.concat([Buffer.from(`${root}/`), Buffer.from([0xff]), Buffer.from(".c")]), "int other(void) { return 1; }\n");
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}.*the repository's C files can't be told, since the folder .+ holds a name that isn't UTF-8, so whether another of them defines pay can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: another object that holds the function as an indirect function, whose nm letter doesn't tell whether the link binds it, refuses the link", { skip: process.platform === "linux" ? false : "an indirect function is an ELF symbol of GNU systems" }, async t => {
  const root = await project(t, {
    "pal.h": testPalHeader,
    "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n",
    // b.c defines pay too, as an indirect function, which nm letters i: a.o's T pay isn't the one definition in the
    // repository's C, and a link that takes b.o's binds each call to whatever resolve_pay returns.
    "b.c": "#include <stdint.h>\nstatic int32_t other(int32_t x) { return x; }\nstatic int32_t (*resolve_pay(void))(int32_t) { return other; }\nint32_t pay(int32_t x) __attribute__((ifunc(\"resolve_pay\")));\n",
  });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^LINK {7}pay {2}PAL proved its body in a\.c, which the link must bind, but b\.o holds i pay, which doesn't tell whether the link can bind it$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: the repository's root reached through a symbolic link still reads each file a compiler opened as the repository's, so a #line directive in one is refused", async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) {\n    (void)x;\n#line 5 \"a.c\"\n    return 0;\n}\n" });
  const links = temporary("pdd-kit-trust-gate-link-");
  t.after(() => rm(links, { recursive: true, force: true }));
  const linked = join(links, "repository");
  await symlink(root, linked, "dir");
  await palOut(linked, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 3, end: [7, 1] }]);
  const result = await palTrust({ runs: [{ files: [join(linked, "a.c")], specs: [], out: join(linked, "out") }], root: linked });
  assert.deepEqual(result.text.split("\n").filter(line => line.includes("line directive")).map(line => /^DRIFT +(\S+)/.exec(line)?.[1]), ["a.c:5"], result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: a repository file that can't be read is refused, never taken to hold no #line directive", { skip: process.platform === "win32" || process.getuid?.() === 0 ? "a file its owner can't read needs POSIX permissions and a user other than root" : false }, async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\nint pay(int x) _ensures(return == 0) { (void)x; return 0; }\n" });
  await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages: targetMessages("Func_pay"), decl: "pay", from: "a.c", line: 2, end: [2, 60] }]);
  await chmod(join(root, "a.c"), 0o000);
  const result = await palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^DRIFT {6}a\.c {2}can't be read, so whether a #line directive or line marker in it renames the lines after it can't be told$/m, result.text);
  assert.equal(result.ok, false);
});

test("pulse-c: F*'s count of the errors it reported refuses the account even when none of them is in its messages, and so does a line F* printed that pdd-kit can't read", async t => {
  const root = await project(t, { "pal.h": testPalHeader, "a.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t pay(int32_t x) _ensures(return == 0) { (void)x; return 0; }\n" });
  const run = async (messages: string) => {
    await palOut(root, [{ file: "Func_pay.fst", text: proved("pay"), fsti: iface("pay", "True"), messages, decl: "pay", from: "a.c", line: 3, end: [3, 70] }]);
    return palTrust({ runs: [{ files: [join(root, "a.c")], specs: [], out: join(root, "out") }], root });
  };
  const counted = await run(`${targetMessages("Func_pay")}\n1 error was reported (see above)\n`);
  assert.match(counted.text, /^F\* {9}Func_pay\.fst: F\* says it reported 1 error\(s\), and none of them is in its messages$/m, counted.text);
  assert.equal(counted.ok, false);
  const garbled = await run(`${targetMessages("Func_pay")}\nFatal error: exception Stack_overflow\n`);
  assert.match(garbled.text, /^F\* {9}Func_pay\.fst: a line F\* printed that pdd-kit can't read: Fatal error: exception Stack_overflow$/m, garbled.text);
  assert.equal(garbled.ok, false);
});

test("pulse-csharp: [Admit] and Pal.Assume fail whatever comment they have; each attribute the compiler binds to a trusted PalLang type, and each InlinePulse palcs's IR shows, needs its own TRUSTED comment at the line they give", async t => {
  const root = await project(t, {
    "Inc.cs": [
      "using PalLang;",
      "",
      "public static class Inc",
      "{",
      "    // TRUSTED: F*'s own successor",
      "    [SpecOp(\"M.succ\")]",
      "    public static int Succ(int x) => x + 1;",
      "",
      "    [Bind(\"M.pred\")]",
      "    public static int Pred(int x) => x - 1;",
      "",
      "    [Requires(\"Pal.InlinePulse(\\\"True\\\")\")]",
      "    public static int Id(int x) => x;",
      "",
      "    // TRUSTED: written later",
      "    [Admit]",
      "    public static int Later(int x) => x;",
      "",
      "    public static string Doc() => \"[PulseBody] InlinePulse(x)\";",
      "}",
    ].join("\n"),
  });
  await palcsOut(root, [
    { severity: "warning", code: "PALCS0900", message: "`Inc_Later` is `[Admit]`ed", file: "Inc.cs", range: { start: { line: 16 } } },
    { severity: "warning", code: "PALCS0902", message: "`Pal.Assume` is unsound", file: "Inc.cs", range: { start: { line: 12 } } },
  ], { "Func_Inc_Later.fst": "module Func_Inc_Later\n#lang-pulse\nfn func_Inc_Later (x: int)\n{\n  admit()\n}\n", "Func_Inc_Id.fst": "module Func_Inc_Id\n" }, "method Inc_Id(Int x) : Int\n  requires IrInlinePulse { Loc = Inc.cs(12,16), Type = Bool, Text = True }\n");
  const file = join(root, "Inc.cs");
  const markers = [
    { kind: "attribute" as const, file, line: 6, name: "SpecOpAttribute" },
    { kind: "attribute" as const, file, line: 9, name: "SpecOpAttribute" },
    { kind: "attribute" as const, file, line: 12, name: "RequiresAttribute" },
    { kind: "attribute" as const, file, line: 16, name: "AdmitAttribute" },
  ];
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [file], usings: "", sdk: "10.0.405" };
  const result = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers, build });
  assert.equal(result.ok, false);
  for (const expected of [
    /^ASSUMPTION PALCS0900 Inc\.cs:17 /m,
    /^ASSUMPTION PALCS0902 Inc\.cs:13 /m,
    /^ESCAPE {5}generated Func_Inc_Later\.fst:5: admit: admit\(\)/m,
    /^justified {2}\[SpecOp\], which pal-csharp takes on trust {2}Inc\.cs:6 {2}\/\/ TRUSTED: F\*'s own successor/m,
    /^MISSING {4}\[SpecOp\], which pal-csharp takes on trust {2}Inc\.cs:9 /m,
    /^MISSING {4}Pal\.InlinePulse, raw Pulse pal-csharp takes as written {2}Inc\.cs:12 /m,
    /^STRAY {6}Inc\.cs:15 {2}"\/\/ TRUSTED: written later" sits on nothing/m,
  ]) assert.match(result.text, expected);
  assert.doesNotMatch(result.text, /Inc\.cs:19/, "a string the compiler binds nothing in is never a marker");

  const unbound = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", build, markers: [{ kind: "unbound", file, line: 9, name: "@PulseBody" }, { kind: "error", file, line: 9, name: "The type or namespace name 'PulseBody' could not be found" }] });
  assert.match(unbound.text, /^C# {9}Inc\.cs:9 {2}the compiler binds the attribute \[@PulseBody\] to nothing/m);
  assert.match(unbound.text, /^C# {9}Inc\.cs:9 {2}the compiler can't compile it as palcs does/m);
});

test("pulse-csharp: the trust account quotes a palcs diagnostic with each C0 or C1 control in its id and text written as \\u{…}, and its file through printedPath", async t => {
  const root = await project(t, { "Inc.cs": "using PalLang;\n\npublic static class Inc\n{\n    public static int Id(int x) => x;\n}\n" });
  // diagnostics.json is palcs's own output: its ids, texts and file names are the tool's text, not pdd-kit's.
  const named = "In\u001b[2Jc\u009b.cs";
  await palcsOut(root, [
    { severity: "warning", code: "PALCS0900", message: "`Id` is `[Admit]`ed\u001b[2J\u009b31m", file: named, range: { start: { line: 4 } } },
    { severity: "error", code: "PALCS0622\u0007", message: "general LINQ\u001b[2J", file: named, range: { start: { line: 4 } } },
  ], { "Func_Inc_Id.fst": "module Func_Inc_Id\n" });
  // F*'s messages are its own output too: an error whose text holds ESC, U+009B and a newline before a line of its own.
  await writeFile(join(root, "out", "Func_Inc_Id.fst.messages"), message(19, "Error", "bad\u001b[2J\u009b31m\nfake-line", "out/In\u001b[2Jc.fst", 3));
  const file = join(root, "Inc.cs");
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [file], usings: "", sdk: "10.0.405" };
  const result = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers: [], build });
  assert.match(result.text, /^ASSUMPTION PALCS0900 "In\\u001b\[2Jc\\u009b\.cs":5 {2}`Id` is `\[Admit\]`ed\\u\{1b\}\[2J\\u\{9b\}31m {2}\(an \[Admit\]/m);
  assert.match(result.text, /^PALCS {6}PALCS0622\\u\{7\} "In\\u001b\[2Jc\\u009b\.cs":5 {2}general LINQ\\u\{1b\}\[2J$/m);
  assert.match(result.text, /^F\* {9}ERROR 19 "In\\u001b\[2Jc\.fst":3: bad\\u\{1b\}\[2J\\u\{9b\}31m\\u\{a\}fake-line$/m);
  assert.doesNotMatch(result.text, /^fake-line/m, "a newline in F*'s text never starts a line of the account");
  for (const line of result.text.split("\n")) assert.doesNotMatch(line, /[\u0000-\u001f\u0080-\u009f]/, line);
});

// A file name holding ESC is a POSIX name: Windows refuses one.
const posixNames = process.platform === "win32" ? "a name with a control character is a POSIX name" : false;

test("pulse-csharp: the trust account names a module palcs wrote under a name holding ESC through printedPath, wherever it names it", { skip: posixNames }, async t => {
  const root = await project(t, { "Inc.cs": "using PalLang;\n\npublic static class Inc\n{\n    public static int Id(int x) => x;\n}\n" });
  await palcsOut(root, [], {});
  // A module palcs wrote under a name holding ESC, whose messages weren't kept: the name is palcs's text too.
  await writeFile(join(root, "out", "Func_\u001b[2Jx.fst"), "module Func_x\nlet bad () : Lemma False = admit ()\n");
  const file = join(root, "Inc.cs");
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [file], usings: "", sdk: "10.0.405" };
  const result = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers: [], build });
  assert.match(result.text, /^F\* {9}"Func_\\u001b\[2Jx\.fst": F\* wasn't run on it, or its messages weren't kept in "Func_\\u001b\[2Jx\.fst\.messages"$/m);
  assert.match(result.text, /^ESCAPE {5}generated "Func_\\u001b\[2Jx\.fst":2: admit: /m);
  for (const line of result.text.split("\n")) assert.doesNotMatch(line, /[\u0000-\u001f\u0080-\u009f]/, line);
});

test("pulse-c: the trust account quotes what F* and PAL said with each C0 or C1 control written as \\u{…}, so none of it starts a line or drives the terminal", { skip: !hasClang }, async t => {
  const root = await project(t, { "inc.c": "#include \"pal.h\"\n\nint32_t id(int32_t x)\n{\n  return x;\n}\n", "pal.h": testPalHeader });
  await palOut(root, [
    { file: "Func_id.fst", text: proved("id"), fsti: iface("id", "True"), messages: [targetMessages("Func_id"), message(19, "Error", "bad\u001b[2J\u009b31m\nfake-line", "out/In\u001b[2Jc.fst", 3)].join("\n"), decl: "id", from: "inc.c", line: 3, end: [6, 1] },
  ], { diagnostics: "not json \u001b[2J\u009b31m" });
  const result = await palTrust({ runs: [{ files: [join(root, "inc.c")], specs: [], out: join(root, "out") }], root });
  assert.equal(result.ok, false);
  assert.match(result.text, /^PAL {8}out\/diagnostics\.json is not \{\}: not json \\u\{1b\}\[2J\\u\{9b\}31m$/m);
  assert.match(result.text, /^F\* {9}ERROR 19 "In\\u001b\[2Jc\.fst":3: bad\\u\{1b\}\[2J\\u\{9b\}31m\\u\{a\}fake-line$/m);
  assert.doesNotMatch(result.text, /^fake-line/m, "a newline in F*'s text never starts a line of the account");
  for (const line of result.text.split("\n")) assert.doesNotMatch(line, /[\u0000-\u001f\u0080-\u009f]/, line);
});

test("pulse-c: the trust account names a module PAL wrote under a name holding ESC through printedPath", { skip: !hasClang || posixNames }, async t => {
  const root = await project(t, { "inc.c": "#include \"pal.h\"\n\nint32_t id(int32_t x)\n{\n  return x;\n}\n", "pal.h": testPalHeader });
  await palOut(root, [
    { file: "Func_id.fst", text: proved("id"), fsti: iface("id", "True"), messages: targetMessages("Func_id"), decl: "id", from: "inc.c", line: 3, end: [6, 1] },
  ]);
  // A module PAL wrote under a name holding ESC, whose messages weren't kept: the name is PAL's text too.
  await writeFile(join(root, "out", "Func_\u001b[2Jx.fst"), "module Func_x\nlet bad () : Lemma False = admit ()\n");
  const result = await palTrust({ runs: [{ files: [join(root, "inc.c")], specs: [], out: join(root, "out") }], root });
  assert.match(result.text, /^F\* {9}"Func_\\u001b\[2Jx\.fst": F\* wasn't run on it, or its messages weren't kept in "Func_\\u001b\[2Jx\.fst\.messages"$/m);
  for (const line of result.text.split("\n")) assert.doesNotMatch(line, /[\u0000-\u001f\u0080-\u009f]/, line);
});

test("pulse-csharp: what palcs proved is what the Release build compiles: each drift the C# compiler finds fails, [Wrapping] fails where that build checks overflow, and CI fails on a file the build compiles that palcs never read", async t => {
  const root = await project(t, { "Inc.cs": "using PalLang;\n\npublic static class Inc\n{\n    [Wrapping]\n    public static int Mix(int a) => a * 31;\n}\n" });
  await palcsOut(root, [], { "Func_Inc_Mix.fst": "module Func_Inc_Mix\n" });
  const file = join(root, "Inc.cs");
  const markers = [
    { kind: "attribute" as const, file, line: 5, name: "WrappingAttribute" },
    { kind: "drift" as const, file, line: 6, name: "Inc.Mix(int)", message: "palcs reads `a * 31 ;` where the Release build of Unit.csproj compiles `a * 37 ;`" },
  ];
  const build = (checksOverflow: boolean) => ({ project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow, files: [file, join(root, "Extra.cs")], usings: "", sdk: "10.0.405" });
  const checked = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers, build: build(true) });
  assert.match(checked.text, /^DRIFT {6}Inc\.cs:6 {2}Inc\.Mix\(int\): palcs reads `a \* 31 ;` where the Release build of Unit\.csproj compiles `a \* 37 ;`$/m);
  assert.match(checked.text, /^OVERFLOW {3}Inc\.cs:5 {2}\[Wrapping\] has palcs take this arithmetic as two's complement, but the Release build of Unit\.csproj checks overflow/m);
  assert.doesNotMatch(checked.text, /Extra\.cs/, "a unit's own prove reads some of the project's files");
  const unchecked = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers: markers.slice(0, 1), build: build(false), project: join(root, "Unit.csproj") });
  assert.doesNotMatch(unchecked.text, /OVERFLOW/, "wrapping arithmetic is C#'s own where the build doesn't check overflow");
  assert.match(unchecked.text, /^DRIFT {6}Extra\.cs {2}the Release build of Unit\.csproj compiles it, and palcs translated it with none of the project's other files$/m);
  const unknown = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers: markers.slice(0, 1), build: "no project above Inc.cs compiles it" });
  assert.match(unknown.text, /^DRIFT {6}no project above Inc\.cs compiles it, so what palcs proved can't be compared with what the build compiles$/m);
  assert.equal(unknown.ok, false);
});

test("pulse-csharp: the account is justified only when every member palcs must verify has a function in a module F* verified cleanly, at its C# start; one silently dropped or one with an escape is unproved", async t => {
  const text = [
    "using PalLang;",
    "",
    "public static class Inc",
    "{",
    "    [Ensures(\"Result == x + 1\")]",
    "    public static int Up(int x) => x + 1;",
    "    public static int Down(int x) => x - 1;",
    "    [Spec]",
    "    public static int Twice(int x) => 2 * x;",
    "}",
  ].join("\n");
  const root = await project(t, { "Inc.cs": text, "Spec.cs": "using PalLang;\n\npublic static class Specs\n{\n    [Spec]\n    public static int One() => 1;\n}\n" });
  const file = join(root, "Inc.cs");
  const specs = join(root, "Spec.cs");
  const verifiedModule = (name: string) => `Verified module: ${name}\nAll verification conditions discharged successfully\n`;
  const construct = (name: string, line: number) => ({ module: `Func_Inc_${name}`, file: `Func_Inc_${name}.fst`, construct: `func_Inc_${name}`, source: { file, range: { start: { line, character: 22 }, end: { line, character: 22 + name.length } } } });
  const markers = [
    { kind: "member" as const, file, line: 6, character: 22, name: "Inc.Up(int)", message: null },
    { kind: "member" as const, file, line: 7, character: 22, name: "Inc.Down(int)", message: null },
    { kind: "member" as const, file, line: 9, character: 22, name: "Inc.Twice(int)", message: "ghost: a [Spec], [Lemma] or [Model]" },
    { kind: "member" as const, file: specs, line: 6, character: 22, name: "Specs.One()", message: "ghost: a [Spec], [Lemma] or [Model]" },
  ];
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [file, specs], usings: "", sdk: "10.0.405" };
  const account = async (modules: Record<string, string>, constructs: object[]) => {
    await rm(join(root, "out"), { recursive: true, force: true });
    await palcsOut(root, [], Object.fromEntries(Object.keys(modules).map(name => [name, `module ${name.replace(/\.fst$/, "")}\n`])));
    for (const [name, messages] of Object.entries(modules)) await writeFile(join(root, "out", `${name}.messages`), messages);
    await writeFile(join(root, "out", "source_range_info.json"), JSON.stringify(constructs));
    return palcsTrust({ files: [file, specs], out: join(root, "out"), root, palcs: "unused", markers, build });
  };

  // palcs emitted nothing for Down, and said nothing: the account can't be justified on Up alone.
  const dropped = await account({ "Func_Inc_Up.fst": verifiedModule("Func_Inc_Up") }, [construct("Up", 5)]);
  assert.match(dropped.text, /^UNPROVEN {3}Inc\.cs:7 Inc\.Down\(int\) {2}verified Inc\.cs:6:22: the tools' output holds no evidence for it$/m, dropped.text);
  assert.match(dropped.text, /^EXEMPT {5}Inc\.cs:9 {2}Inc\.Twice\(int\): ghost: a \[Spec\], \[Lemma\] or \[Model\]$/m);
  assert.match(dropped.text, /^trust account: 1 problem\(s\): read the lines above$/m);
  assert.equal(dropped.ok, false);

  // Both verified, at their C# starts: justified, Spec.cs holding nothing to check.
  const both = await account({ "Func_Inc_Up.fst": verifiedModule("Func_Inc_Up"), "Func_Inc_Down.fst": verifiedModule("Func_Inc_Down") }, [construct("Up", 5), construct("Down", 6)]);
  assert.equal(both.text.split("\n").at(-1), "trust account: justified", both.text);
  assert.equal(both.ok, true);

  // F* verified Down's module but reported an escape in it: no evidence for Down, and the escape refused.
  const escape = JSON.stringify({ msg: ["Assumed: x"], level: "Warning", range: null, number: 335, ctx: [] });
  const escaped = await account({ "Func_Inc_Up.fst": verifiedModule("Func_Inc_Up"), "Func_Inc_Down.fst": `${escape}\n${verifiedModule("Func_Inc_Down")}` }, [construct("Up", 5), construct("Down", 6)]);
  assert.match(escaped.text, /^ESCAPE {5}F\* reports 335/m);
  assert.match(escaped.text, /^UNPROVEN {3}Inc\.cs:7 Inc\.Down\(int\) /m);
  assert.equal(escaped.ok, false);
});

test("pulse-csharp: a property's getter and setter are each a member to verify, so a verified getter never covers a setter palcs dropped; executable code the account can't classify is unread", async t => {
  const root = await project(t, { "Box.cs": "using PalLang;\n\npublic sealed class Box\n{\n    private int n;\n    public int N { get => n; set => n = value; }\n    ~Box() { }\n}\n" });
  const file = join(root, "Box.cs");
  await palcsOut(root, [], { "Func_Box_N.fst": "module Func_Box_N\n" });
  await writeFile(join(root, "out", "Func_Box_N.fst.messages"), "Verified module: Func_Box_N\nAll verification conditions discharged successfully\n");
  await writeFile(join(root, "out", "source_range_info.json"), JSON.stringify([{ module: "Func_Box_N", file: "Func_Box_N.fst", construct: "func_Box_N", source: { file, range: { start: { line: 5, character: 15 }, end: { line: 5, character: 16 } } } }]));
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [file], usings: "", sdk: "10.0.405" };
  const markers = [
    { kind: "member" as const, file, line: 6, character: 15, name: "Box.N.get", role: "get", message: null },
    { kind: "member" as const, file, line: 6, character: 15, name: "Box.N.set", role: "set", message: null, function: "Box_set_N" },
  ];
  const setterDropped = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers, build });
  assert.match(setterDropped.text, /^UNPROVEN {3}Box\.cs:6 Box\.N\.set {2}verified Box\.cs:5:15:set: the tools' output holds no evidence for it$/m, setterDropped.text);
  assert.doesNotMatch(setterDropped.text, /UNPROVEN {3}Box\.cs:6 Box\.N\.get/);
  assert.equal(setterDropped.ok, false);

  // A getter whose function's name only looks like a setter's (A_set_B.my_set_x) is the getter's evidence: a setter's
  // function is the one palcs names for that setter.
  await writeFile(join(root, "out", "source_range_info.json"), JSON.stringify([{ module: "Func_A_set_B_my_set_x", file: "Func_A_set_B_my_set_x.fst", construct: "func_A_set_B_my_set_x", source: { file, range: { start: { line: 5, character: 15 }, end: { line: 5, character: 16 } } } }]));
  await writeFile(join(root, "out", "Func_A_set_B_my_set_x.fst"), "module Func_A_set_B_my_set_x\n");
  await writeFile(join(root, "out", "Func_A_set_B_my_set_x.fst.messages"), "Verified module: Func_A_set_B_my_set_x\nAll verification conditions discharged successfully\n");
  const lookalike = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", build, markers: [{ kind: "member" as const, file, line: 6, character: 15, name: "A_set_B.my_set_x.get", role: "get", message: null }] });
  assert.equal(lookalike.ok, true, lookalike.text);
  await rm(join(root, "out", "Func_A_set_B_my_set_x.fst"));
  await rm(join(root, "out", "Func_A_set_B_my_set_x.fst.messages"));
  await writeFile(join(root, "out", "source_range_info.json"), JSON.stringify([{ module: "Func_Box_N", file: "Func_Box_N.fst", construct: "func_Box_N", source: { file, range: { start: { line: 5, character: 15 }, end: { line: 5, character: 16 } } } }, { module: "Func_Box_set_N", file: "Func_Box_set_N.fst", construct: "func_Box_set_N", source: { file, range: { start: { line: 5, character: 15 }, end: { line: 5, character: 16 } } } }]));
  await writeFile(join(root, "out", "Func_Box_set_N.fst"), "module Func_Box_set_N\n");
  await writeFile(join(root, "out", "Func_Box_set_N.fst.messages"), "Verified module: Func_Box_set_N\nAll verification conditions discharged successfully\n");
  const both = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", markers, build });
  assert.equal(both.ok, true, both.text);

  const destructor = await palcsTrust({ files: [file], out: join(root, "out"), root, palcs: "unused", build, markers: [markers[0]!, { kind: "unclassified" as const, file, line: 7, character: 4, name: "Box.~Box()", role: "", message: "a destructor, a member shape the trust account doesn't classify" }] });
  assert.match(destructor.text, /^UNREAD {5}Box\.cs:7 {2}Box\.~Box\(\): a destructor, a member shape the trust account doesn't classify$/m, destructor.text);
  assert.equal(destructor.ok, false);
});

// The evidence-ablation suite: on C# the account justifies, each piece of evidence palcs and F* leave is taken away in
// turn, and their output gets in turn an error, an escape, an error count, and a line or an entry nothing reads. Every
// variant must leave the account unjustified, for the reason it names: a verdict that still holds rests on something
// other than the evidence it names.
test("pulse-csharp, evidence ablation: each piece of evidence palcs and F* leave, taken away in turn, and an error, an escape, an error count or a line nothing reads, added to their output in turn, leaves the account unjustified, naming why, where it was justified whole", async t => {
  const text = [
    "using PalLang;",
    "",
    "public sealed class Box",
    "{",
    "    private int n;",
    "",
    "    [Ensures(\"Result == x + 1\")]",
    "    public static int Up(int x) => x + 1;",
    "",
    "    public int N { get => n; set => n = value; }",
    "",
    "    // TRUSTED: a precondition in raw Pulse, which pal-csharp takes as written",
    "    [Requires(\"Pal.InlinePulse(\\\"True\\\")\")]",
    "    public static int Id(int x) => x;",
    "",
    "    [Spec]",
    "    public static int Twice(int x) => 2 * x;",
    "}",
  ].join("\n");
  const root = await project(t, { "Box.cs": text, "Spec.cs": "using PalLang;\n\npublic static class Specs\n{\n    [Spec]\n    public static int One() => 1;\n}\n" });
  const file = join(root, "Box.cs");
  const specs = join(root, "Spec.cs");
  const markers = [
    { kind: "member" as const, file, line: 8, character: 22, name: "Box.Up(int)", message: null },
    { kind: "member" as const, file, line: 10, character: 15, name: "Box.N.get", role: "get", message: null },
    { kind: "member" as const, file, line: 10, character: 15, name: "Box.N.set", role: "set", message: null, function: "Box_set_N" },
    { kind: "member" as const, file, line: 14, character: 22, name: "Box.Id(int)", message: null },
    { kind: "member" as const, file, line: 17, character: 22, name: "Box.Twice(int)", message: "ghost: a [Spec], [Lemma] or [Model]" },
    { kind: "member" as const, file: specs, line: 6, character: 22, name: "Specs.One()", message: "ghost: a [Spec], [Lemma] or [Model]" },
  ];
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [file, specs], usings: "", sdk: "10.0.405" };
  // Each function palcs emits for a member, where palcs records its C# start (0-based), and how the account names the member.
  const functions = [
    { name: "Box_Up", line: 7, character: 22, member: /^UNPROVEN {3}Box\.cs:8 Box\.Up\(int\) {2}verified /m },
    { name: "Box_N", line: 9, character: 15, member: /^UNPROVEN {3}Box\.cs:10 Box\.N\.get {2}verified /m },
    { name: "Box_set_N", line: 9, character: 15, member: /^UNPROVEN {3}Box\.cs:10 Box\.N\.set {2}verified /m },
    { name: "Box_Id", line: 13, character: 22, member: /^UNPROVEN {3}Box\.cs:14 Box\.Id\(int\) {2}verified /m },
  ];
  const constructs = functions.map(entry => ({ module: `Func_${entry.name}`, file: `Func_${entry.name}.fst`, construct: `func_${entry.name}`, source: { file, range: { start: { line: entry.line, character: entry.character }, end: { line: entry.line, character: entry.character + 1 } } } }));
  const ir = "method Box_Id(Int x) : Int\n  requires IrInlinePulse { Loc = Box.cs(13,16), Type = Bool, Text = True }\n";
  /** What palcs and F* leave in out/, the whole of it: each file's text by its name. */
  const whole: Record<string, string> = {
    "diagnostics.json": "[]",
    [palcsIrFile]: ir,
    "source_range_info.json": JSON.stringify(constructs),
    ...Object.fromEntries(functions.flatMap(entry => [
      [`Func_${entry.name}.fst`, `module Func_${entry.name}\n`],
      [`Func_${entry.name}.fst.messages`, `Verified module: Func_${entry.name}\nAll verification conditions discharged successfully\n`],
    ])),
  };
  const out = join(root, "out");
  await mkdir(out);
  for (const [name, content] of Object.entries(whole)) await writeFile(join(out, name), content);
  const account = () => palcsTrust({ files: [file, specs], out, root, palcs: "unused", markers, build });
  const justified = await account();
  assert.equal(justified.text.split("\n").at(-1), "trust account: justified", justified.text);
  assert.equal(justified.ok, true);

  /**
   * One variant: what it does to one file of out/, its new text or none to take the file away, the lines it must cause,
   * and how many problems the account must count, each line's and no other.
   */
  type Ablation = { name: string; file: string; change: (text: string) => string | undefined; shows: RegExp[]; problems: number; windows?: true };
  const stray = /^STRAY {6}Box\.cs:12 {2}"\/\/ TRUSTED: a precondition in raw Pulse, which pal-csharp takes as written" sits on nothing/m;
  const escape = (number: number, text: string) => JSON.stringify({ msg: [text], level: "Warning", range: null, number, ctx: [] });
  const ablations: Ablation[] = [
    { name: "diagnostics.json taken away", windows: true, file: "diagnostics.json", change: () => undefined, shows: [/^PALCS {6}out\/diagnostics\.json is missing$/m], problems: 1 },
    { name: "an error added to diagnostics.json", file: "diagnostics.json", change: () => JSON.stringify([{ severity: "error", code: "PALCS0622", message: "general LINQ", file: "Box.cs", range: { start: { line: 7 } } }]), shows: [/^PALCS {6}PALCS0622 Box\.cs:8 {2}general LINQ$/m], problems: 1 },
    { name: "source_range_info.json taken away", file: "source_range_info.json", change: () => undefined, shows: [/^PALCS {6}out\/source_range_info\.json is missing: /m, ...functions.map(entry => entry.member)], problems: 5 },
    { name: "an entry nothing reads added to source_range_info.json", windows: true, file: "source_range_info.json", change: () => JSON.stringify([...constructs, { module: "Func_Box_Up" }]), shows: [/^UNREAD {5}source_range_info\.json: source_range_info\.json's entry 4 isn't a construct and its C# span: /m], problems: 1 },
    // Without the IR the InlinePulse isn't seen either, so its TRUSTED comment sits on nothing.
    { name: "palcs.ir taken away", file: palcsIrFile, change: () => undefined, shows: [/^PALCS {6}out\/palcs\.ir is missing: /m, stray], problems: 2 },
    { name: "the InlinePulse taken out of palcs.ir", file: palcsIrFile, change: () => "method Box_Id(Int x) : Int\n", shows: [stray], problems: 1 },
    ...functions.flatMap(({ name, member }): Ablation[] => {
      const module = `Func_${name}`;
      const messages = `${module}.fst.messages`;
      const at = new RegExp(`^F\\* {9}ERROR 19 ${module}\\.fst:3: assertion failed$`, "m");
      return [
        { name: `${module}'s construct taken out of source_range_info.json`, file: "source_range_info.json", change: () => JSON.stringify(constructs.filter(construct => construct.module !== module)), shows: [member], problems: 1 },
        { name: `${module}.fst taken away`, file: `${module}.fst`, change: () => undefined, shows: [member], problems: 1 },
        { name: `its line Verified module: ${module} taken out of ${messages}`, ...name === "Box_set_N" ? { windows: true as const } : {}, file: messages, change: text => text.replace(`Verified module: ${module}\n`, ""), shows: [member], problems: 1 },
        // Each of these makes F*'s run of the module unclean, so its member is unproved too.
        { name: `${messages} taken away`, file: messages, change: () => undefined, shows: [new RegExp(`^F\\* {9}${module}\\.fst: F\\* wasn't run on it, or its messages weren't kept in ${module}\\.fst\\.messages$`, "m"), member], problems: 2 },
        { name: `a line nothing reads added to ${messages}`, file: messages, change: text => `${text}a line nothing reads\n`, shows: [new RegExp(`^UNREAD {5}${module}\\.fst\\.messages: a line nothing reads$`, "m"), member], problems: 2 },
        { name: `an error added to ${messages}`, ...name === "Box_Up" ? { windows: true as const } : {}, file: messages, change: text => `${message(19, "Error", "assertion failed", `out/${module}.fst`, 3)}\n${text}`, shows: [at, member], problems: 2 },
        { name: `F*'s count of 1 error added to ${messages}`, file: messages, change: text => `${text}1 error was reported (see above)\n`, shows: [new RegExp(`^F\\* {9}${module}\\.fst: F\\* says it reported 1 error\\(s\\), and none of them is in its messages$`, "m"), member], problems: 2 },
        { name: `an escape F* reports (335) added to ${messages}`, file: messages, change: text => `${escape(335, "Assumed: x")}\n${text}`, shows: [new RegExp(`^ESCAPE {5}F\\* reports 335, ${module}\\.fst:0: Assumed: x$`, "m"), member], problems: 2 },
        { name: `a tactic's admit F* reports (296) added to ${messages}`, file: messages, change: text => `${escape(296, "Tactic admitted a goal")}\n${text}`, shows: [new RegExp(`^ESCAPE {5}F\\* reports 296, ${module}\\.fst:0: Tactic admitted a goal$`, "m"), member], problems: 2 },
        { name: `an admit written into ${module}.fst`, file: `${module}.fst`, change: text => `${text}let cheat () : Lemma False = admit ()\n`, shows: [new RegExp(`^ESCAPE {5}generated ${module}\\.fst:2: admit: `, "m"), member], problems: 2 },
      ];
    }),
  ];
  // What the project's folder holds: each folder, and each file by a digest of its bytes, by its path in the folder.
  const holds = async () => Object.fromEntries(await Promise.all((await readdir(root, { recursive: true, withFileTypes: true })).map(async found => {
    const path = join(found.parentPath, found.name);
    return [relative(root, path), found.isDirectory() ? "folder" : createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
  /** What the project held with the account justified, which every variant starts from and leaves as it found it. */
  const start = await holds();
  /** Each variant the account still justified, or whose lines or count of problems weren't the ones it causes. */
  const held: string[] = [];
  // Each account here only reads files, and all 46 take about a tenth of a second on Linux. What they check doesn't
  // depend on the system, so on Windows, as for Verus's ablations, one of each outcome runs: a read that's incomplete,
  // an entry nothing reads, a refusal, and a member left unproved.
  for (const ablation of process.platform === "win32" ? ablations.filter(entry => entry.windows) : ablations) {
    const path = join(out, ablation.file);
    const changed = ablation.change(whole[ablation.file]!);
    if (changed === undefined) await rm(path);
    else await writeFile(path, changed);
    const result = await account();
    const counted = result.text.split("\n").at(-1) === `trust account: ${ablation.problems} problem(s): read the lines above`;
    if (result.ok || !counted || !ablation.shows.every(line => line.test(result.text))) held.push(`${ablation.name}:\n${result.text}`);
    // The variant takes back what it changed, so none sees another's: the project holds what it held at the start.
    // The variant takes back what it changed, so none sees another's: the project holds what it held at the start.
    await writeFile(path, whole[ablation.file]!);
    assert.deepEqual(await holds(), start, `${ablation.name}: the project holds what it held at the start`);
  }
  assert.deepEqual(held, []);
});

test("pulse-c, evidence ablation: each piece of evidence PAL and F* leave, taken away in turn, and an error, an escape, an error count, a line nothing reads, a line PAL doesn't write or a module of raw Pulse, added to their output in turn, leaves the account unjustified, naming why, where it was justified whole", async t => {
  const root = await project(t, {
    "lib/pal.h": testPalHeader,
    "lib/pal_specs.h": "#include \"pal.h\"\n#include <stdint.h>\n\n// TRUSTED: the platform's doubling is audited\nint32_t ext_double(int32_t x)\n    _requires(x < 100)\n    _ensures(return == x * 2);\n",
    "lib/unit.c": "#include \"pal.h\"\n#include <stdint.h>\nint32_t ext_double(int32_t x);\nint32_t g;\nint32_t quad(int32_t x)\n{\n    return ext_double(ext_double(x));\n}\n\nint32_t inc(int32_t x)\n{\n    return x + 1;\n}\n",
  });
  const doubling = "(Int32.v ret_ext_double) == (Int32.v var_x) * 2";
  const literal = "assume val acquire_literal_1 : unit -> stt_ghost unit emp_inames emp\n";
  const globalFacts = "assume val addr_var_g : ptr\nassume val addr_var_g_not_null : squash (not (is_null addr_var_g))\nassume val acquire_var_g : unit -> stt_ghost unit emp_inames emp\n  (fun _ -> emp)\n";
  await palOut(root, [
    { file: "Func_quad.fst", text: proved("quad"), fsti: iface("quad", "True"), messages: targetMessages("Func_quad"), decl: "quad", from: "lib/unit.c", line: 5, end: [8, 0] },
    { file: "Func_inc.fst", text: proved("inc", "  (var_x `Int32.add` 1l)").replace(targetFacts, `${targetFacts}${literal}`), fsti: iface("inc", "True"), messages: targetMessages("Func_inc"), decl: "inc", from: "lib/unit.c", line: 10, end: [13, 0] },
    { file: "Func_ext_double.fst", text: external("ext_double", doubling), fsti: iface("ext_double", doubling, true), messages: targetMessages("Func_ext_double"), decl: "ext_double", from: "lib/unit.c", line: 3, end: [3, 27] },
    { file: "Global_g.fst", text: `${palHeader("Global_g")}${globalFacts}`, decl: "g", from: "lib/unit.c", line: 4 },
  ]);
  await palOut(root, [{ file: "Func_ext_double.fst", text: external("ext_double", doubling), fsti: iface("ext_double", doubling, true), decl: "ext_double", from: "lib/pal_specs.h", line: 5, end: [5, 27] }], { out: "spec" });
  const out = join(root, "out");
  /** What PAL and F* leave in out/ and spec/, the whole of it: each file's text by its path in the project. */
  const whole: Record<string, string> = {};
  for (const folder of ["out", "spec"]) for (const name of await readdir(join(root, folder))) whole[`${folder}/${name}`] = await readFile(join(root, folder, name), "utf8");
  const account = () => palTrust({ runs: [{ files: [join(root, "lib/unit.c")], specs: [{ file: join(root, "lib/pal_specs.h"), out: join(root, "spec") }], out }], root });
  const justified = await account();
  assert.equal(lastLine(justified.text), "trust account: justified", justified.text);
  assert.equal(justified.ok, true);

  /**
   * One variant: what it does to one file of out/ or spec/, its new text or none to take the file away, and the files it
   * adds beside them, which PAL's output doesn't hold; the lines it must cause, and how many problems the account must
   * count, each line's and no other.
   */
  type Ablation = { name: string; file?: string; change?: (text: string) => string | undefined; adds?: Record<string, string>; shows: RegExp[]; problems: number; windows?: true };
  /** A module of hand-written Pulse that F* verified, beside PAL's target facts and their 335s, as an _include_pulse block of that name makes. */
  const rawPulse = (module: string) => ({ [`out/${module}.fst`]: `${palHeader(module)}${targetFacts}let helper (x: int) : int = x\n`, [`out/${module}.fst.messages`]: targetMessages(module) });
  const unproved = (name: string, line: number) => new RegExp(`^UNPROVEN {3}lib/unit\\.c:${line} ${name} {2}pal-function ${name} at lib/unit\\.c:${line} in run 1: the tools' output holds no evidence for it$`, "m");
  const escape = (module: string, line: number, marker: string, text: string) => new RegExp(`^ESCAPE {5}generated ${module}\\.fst:${line}: ${marker}: ${text}.* {2}\\(an assume or admit is never trusted`, "m");
  const skipped = /^SKIPPED {4}lib\/unit\.c in run 1: no obligation was enumerated from it, and nothing says it holds none$/m;
  const unstated = /^MISSING {4}the outside function ext_double, whose contract PAL assumes {2}lib\/unit\.c:3 {2}\(PAL reads its contract at this declaration, which doesn't state it/m;
  const stray = /^STRAY {6}lib\/pal_specs\.h:4 {2}"\/\/ TRUSTED: the platform's doubling is audited" sits on nothing the tool takes on trust$/m;
  const ablations: Ablation[] = [
    { name: "diagnostics.json taken away", file: "out/diagnostics.json", change: () => undefined, shows: [/^PAL {8}out\/diagnostics\.json is missing$/m], problems: 1 },
    { name: "an error added to diagnostics.json", file: "out/diagnostics.json", change: () => JSON.stringify({ "lib/unit.c": [{ severity: "error", message: "unsupported construct", range: { start: { line: 6, character: 4 } } }] }), shows: [/^PAL {8}out\/diagnostics\.json is not \{\}: /m], problems: 1 },
    { name: "pal.ir taken away", file: "out/pal.ir", change: () => undefined, shows: [/^PAL {8}out\/pal\.ir is missing: /m], problems: 1 },
    { name: "an _inline_pulse added to pal.ir", file: "out/pal.ir", change: () => "_let(int32_t quad(int32_t x)) _inline_pulse(\"assert (pure False)\")\n", shows: [/^MISSING {4}_inline_pulse in quad, raw Pulse the proof takes as written {2}lib\/unit\.c:5 {2}\(no "\/\/ TRUSTED: <why>"/m], problems: 1 },
    { name: "pal.argv taken away", windows: true, file: "out/pal.argv", change: () => undefined, shows: [/^PAL {8}PAL's command line can't be read \(out\/pal\.argv is missing\)/m, skipped], problems: 2 },
    { name: "source_range_info.json taken away", file: "out/source_range_info.json", change: () => undefined, shows: [/^PAL {8}PAL wrote no source_range_info\.json$/m, skipped], problems: 2 },
    // The spec header's run places the outside function's contract only where it states the same contract.
    { name: "the spec header's interface taken away", file: "spec/Func_ext_double.fsti", change: () => undefined, shows: [unstated, stray], problems: 2 },
    { name: "another contract in the spec header's interface", file: "spec/Func_ext_double.fsti", change: text => text.replace("* 2)", "* 3)"), shows: [unstated, stray], problems: 2 },
    { name: "the spec header's source_range_info.json taken away", file: "spec/source_range_info.json", change: () => undefined, shows: [unstated, stray], problems: 2 },
    // A module PAL doesn't write as its own kind is raw Pulse, which needs its TRUSTED comment where PAL places it: one
    // an _include_pulse names ArrayFill, which PAL places at its block, and one of no kind PAL writes, placed nowhere.
    { name: "an _include_pulse named ArrayFill, which source_range_info.json places at its block", file: "out/source_range_info.json", adds: rawPulse("ArrayFill"),
      change: text => JSON.stringify({ sourceFiles: (JSON.parse(text) as { sourceFiles: { uri: string; modules: object[] }[] }).sourceFiles.map(file => file.uri.endsWith("/unit.c") ? { ...file, modules: [...file.modules, { fstFile: "ArrayFill.fst", declName: "ArrayFill", sourceRange: { start: { line: 8, character: 0 }, end: { line: 8, character: 0 } }, mappings: [] }] } : file) }),
      shows: [/^MISSING {4}module ArrayFill, raw Pulse an _include_pulse brings in, which the proof takes as written {2}lib\/unit\.c:9 /m], problems: 1 },
    { name: "a module of no kind PAL writes, which source_range_info.json places nowhere", adds: rawPulse("Helpers"), shows: [/^MISSING {4}module Helpers, raw Pulse the proof takes as written, which isn't one of PAL's own modules and which PAL places in no source this gate read {2}/m], problems: 1 },
    // What PAL writes, read by the PAL output rules: an outside function's body, a target fact, a literal's step and a
    // global's fact, each changed until PAL wouldn't write it, or moved where PAL doesn't.
    { name: "the external body's comment changed", windows: true, file: "out/Func_ext_double.fst", change: text => text.replace("(* external: the contract is assumed *)", "(* assumed *)"), shows: [escape("Func_ext_double", 20, "assume", "assume \\(pure False\\);"), stray], problems: 2 },
    { name: "a target fact with more after it", file: "out/Func_quad.fst", change: text => text.replace("max_align == 16\n", "max_align == 16 /\\ False\n"), shows: [/^ESCAPE {5}F\* reports 335, Func_quad\.fst:11: Admitting a top-level assumption Func_quad\.Palow_max_align$/m, escape("Func_quad", 11, "assume", "assume Palow_max_align : "), unproved("quad", 5)], problems: 3 },
    { name: "the literal's step with another type", file: "out/Func_inc.fst", change: text => text.replace(literal, "assume val acquire_literal_1 : unit -> stt_ghost unit emp_inames (pure False)\n"), shows: [escape("Func_inc", 13, "assume", "assume val acquire_literal_1 : "), unproved("inc", 10)], problems: 2 },
    { name: "a global's fact in a function's module", file: "out/Func_inc.fst", change: text => text.replace(literal, `${literal}assume val addr_var_g_not_null : squash (not (is_null addr_var_g))\n`), shows: [escape("Func_inc", 14, "assume", "assume val addr_var_g_not_null : "), unproved("inc", 10)], problems: 2 },
    ...[{ name: "quad", line: 5, end: 20 }, { name: "inc", line: 10, end: 21 }].flatMap(({ name, line, end }): Ablation[] => {
      const module = `Func_${name}`;
      const fst = `out/${module}.fst`;
      const messages = `${fst}.messages`;
      const fstar = (text: string) => new RegExp(`^F\\* {9}${text}$`, "m");
      return [
        // Without its entry, the module is no function's: its assumes are no longer PAL's, and it is raw Pulse to trust.
        { name: `${module}'s entry taken out of source_range_info.json`, file: "out/source_range_info.json", change: text => JSON.stringify({ sourceFiles: (JSON.parse(text) as { sourceFiles: { uri: string; modules: { fstFile: string }[] }[] }).sourceFiles.map(file => ({ ...file, modules: file.modules.filter(entry => entry.fstFile !== `${module}.fst`) })) }),
          shows: [new RegExp(`^MISSING {4}module ${module}, raw Pulse the proof takes as written, which isn't one of PAL's own modules and which PAL places in no source this gate read {2}`, "m"), unproved(name, line), ...name === "inc" ? [escape(module, 13, "assume", "assume val acquire_literal_1 : ")] : []], problems: name === "inc" ? 3 : 2 },
        { name: `${module}.fst taken away`, file: fst, change: () => undefined, shows: [unproved(name, line)], problems: 1 },
        { name: `${module}'s body taken out`, ...name === "inc" ? { windows: true as const } : {}, file: fst, change: text => text.slice(0, text.lastIndexOf("{")), shows: [unproved(name, line)], problems: 1 },
        { name: `an admit written into ${module}.fst`, file: fst, change: text => `${text}let cheat () : Lemma False = admit ()\n`, shows: [escape(module, end, "admit", "let cheat \\(\\) : Lemma False = admit \\(\\)"), unproved(name, line)], problems: 2 },
        { name: `an assume PAL doesn't write added to ${module}.fst`, file: fst, change: text => `${text}assume val cheat : squash False\n`, shows: [escape(module, end, "assume", "assume val cheat : squash False"), unproved(name, line)], problems: 2 },
        { name: `${module}.fst.messages taken away`, file: messages, change: () => undefined, shows: [fstar(`${module}\\.fst: F\\* wasn't run on it, or its messages weren't kept in ${module}\\.fst\\.messages`), unproved(name, line)], problems: 2 },
        { name: `its line Verified module: ${module} taken out of its messages`, file: messages, change: text => text.replace(`Verified module: ${module}\n`, ""), shows: [unproved(name, line)], problems: 1 },
        { name: `an error added to ${module}'s messages`, file: messages, change: text => `${message(19, "Error", "assertion failed", fst, 3)}\n${text}`, shows: [fstar(`ERROR 19 ${module}\\.fst:3: assertion failed`), unproved(name, line)], problems: 2 },
        { name: `F*'s count of 1 error added to ${module}'s messages`, file: messages, change: text => `${text}\n1 error was reported (see above)`, shows: [fstar(`${module}\\.fst: F\\* says it reported 1 error\\(s\\), and none of them is in its messages`), unproved(name, line)], problems: 2 },
        // Each of these makes F*'s run of the module unclean, so its function is unproved too.
        { name: `an escape F* reports (335) added to ${module}'s messages`, file: messages, change: text => `${message(335, "Warning", "Assumed: x", fst, 3)}\n${text}`, shows: [new RegExp(`^ESCAPE {5}F\\* reports 335, ${module}\\.fst:3: Assumed: x$`, "m"), unproved(name, line)], problems: 2 },
        { name: `a tactic's admit F* reports (296) added to ${module}'s messages`, file: messages, change: text => `${message(296, "Warning", "Tactic admitted a goal", fst, 3)}\n${text}`, shows: [new RegExp(`^ESCAPE {5}F\\* reports 296, a goal a tactic admitted, ${module}\\.fst:3: Tactic admitted a goal$`, "m"), unproved(name, line)], problems: 2 },
        { name: `a line nothing reads added to ${module}'s messages`, ...name === "quad" ? { windows: true as const } : {}, file: messages, change: text => `${text}\na line nothing reads`, shows: [fstar(`${module}\\.fst: a line F\\* printed that pdd-kit can't read: a line nothing reads`), unproved(name, line)], problems: 2 },
      ];
    }),
  ];
  // What the project's folder holds: each folder, and each file by a digest of its bytes, by its path in the folder.
  const holds = async () => Object.fromEntries(await Promise.all((await readdir(root, { recursive: true, withFileTypes: true })).map(async found => {
    const path = join(found.parentPath, found.name);
    return [relative(root, path), found.isDirectory() ? "folder" : createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
  /** What the project held with the account justified, which every variant starts from and leaves as it found it. */
  const start = await holds();
  /** Each variant the account still justified, or whose lines or count of problems weren't the ones it causes. */
  const held: string[] = [];
  // Each account here runs the build's compiler, nm and clang's AST on the C, about a second a variant on Linux. On
  // Windows, as for Verus's and pulse-csharp's ablations, one variant of each outcome runs: an obligation never
  // enumerated, a refusal through the PAL output rules, a line nothing reads, and a function left unproved.
  for (const ablation of process.platform === "win32" ? ablations.filter(entry => entry.windows) : ablations) {
    const path = ablation.file === undefined ? undefined : join(root, ablation.file);
    const changed = ablation.file === undefined ? undefined : ablation.change!(whole[ablation.file]!);
    if (path !== undefined && changed === undefined) await rm(path);
    else if (path !== undefined) await writeFile(path, changed!);
    for (const [file, text] of Object.entries(ablation.adds ?? {})) await writeFile(join(root, file), text);
    const result = await account();
    const counted = lastLine(result.text) === `trust account: ${ablation.problems} problem(s): read the lines above`;
    if (result.ok || !counted || !ablation.shows.every(line => line.test(result.text))) held.push(`${ablation.name}:\n${result.text}`);
    // The variant takes back what it changed and added, so none sees another's: the project holds what it held at the start.
    if (path !== undefined) await writeFile(path, whole[ablation.file!]!);
    for (const file of Object.keys(ablation.adds ?? {})) await rm(join(root, file));
    assert.deepEqual(await holds(), start, `${ablation.name}: the project holds what it held at the start`);
  }
  assert.deepEqual(held, []);
});

test("pulse-csharp: a file the Release build compiles through a link to one palcs read is refused, since the compiler helper matches the build's files to palcs's as written", async t => {
  const root = await project(t, { "Inc.cs": "using PalLang;\n\npublic static class Inc\n{\n    public static int Same(int a) => a;\n}\n" });
  await palcsOut(root, [], { "Func_Inc_Same.fst": "module Func_Inc_Same\n" });
  const links = temporary("pdd-kit-palcs-alias-");
  t.after(() => rm(links, { recursive: true, force: true }));
  await symlink(root, join(links, "repository"), process.platform === "win32" ? "junction" : "dir");
  const alias = join(links, "repository", "Inc.cs");
  const build = { project: join(root, "Unit.csproj"), name: "the Release build of Unit.csproj", defines: "TRACE;RELEASE", langVersion: "14.0", checksOverflow: false, files: [alias], usings: "", sdk: "10.0.405" };
  const result = await palcsTrust({ files: [join(root, "Inc.cs")], out: join(root, "out"), root, palcs: "unused", markers: [], build, project: join(root, "Unit.csproj") });
  assert.ok(result.text.split("\n").includes(`DRIFT      ${alias}  the Release build of Unit.csproj compiles it, and palcs translated it with none of the project's other files`), result.text);
  assert.equal(result.ok, false);
});

/** A tsconfig.json that holds the project's src/ files, so lsc reads them in one project, where one's proof of a function covers another's import of it. */
const sharedTsconfig = `${JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "ESNext", moduleResolution: "bundler" }, include: ["src/**/*.ts"] })}\n`;

/** The TypeScript compiler the pinned lsc carries, where pdd-kit installed it, or why the tests that need it skip. */
const typescript = lscTypeScript({ PDD_KIT_TOOLS_HOME: installedTools });
const needsTypeScript = typescript === undefined ? `the pinned lsc ${lscPin.version} isn't installed in ${installedTools}, so TypeScript's compiler it carries isn't there` : false;

test("LemmaScript: every function has the theorem prove_correct states, an //@ extern carries its TRUSTED comment, and an import is proved only by a checked file, else its import carries one too, with a contract or without", { skip: needsTypeScript }, async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/price.ts": "import roundUp from \"round-up\";\nimport { bump } from \"./bump\";\n\n// TRUSTED: the package's rounding returns a non-negative number\n//@ extern roundUp\n//@ ensures \\result >= 0\ndeclare function roundUpContract(x: number): number;\n\n//@ ensures \\result >= 0\nexport function total(p: number): number {\n  return bump(roundUp(p));\n}\n",
    "src/price.def.lean": "", "src/price.proof.lean": "", "src/price.types.lean": "",
    "src/bump.ts": "//@ ensures \\result >= x\nexport function bump(x: number): number {\n  return x + 1;\n}\n",
    "src/bump.def.lean": "", "src/bump.proof.lean": "",
  });
  const answers = {
    extract: { "price.ts": { functions: [fn("total")], externs: [extern("roundUp"), { ...extern("bump", ["\\result >= x"]), params: [{ name: "x", tsType: "number", type: { kind: "int" } }] }] }, "bump.ts": { functions: [{ ...fn("bump"), ensures: ["\\result >= x"], params: [{ name: "x", tsType: "number", type: { kind: "int" } }], tsParams: [{ kind: "simple", binds: ["x"] }] }], externs: [] } },
    audit: {
      price: [...provedAudit("price", "total", ["propext", "roundUp_spec", "bump_spec"]), record("roundUp_spec", "«price.types»", "axiom", { axioms: ["roundUp_spec"] }), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] })],
      bump: provedAudit("bump", "bump"),
    },
  };
  const gate = (files: string[], audit = answers.audit) => lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", run: fakeRun({ ...answers, audit }), typescript: typescript! });
  const passed = await gate(["src/price.ts", "src/bump.ts"]);
  assert.equal(passed.ok, true, passed.text);
  assert.match(passed.text, /^justified {2}\/\/@ extern roundUp \(lsc's opaque roundUp, whose contract is the axiom roundUp_spec; lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state\) {2}src\/price\.ts:7 {2}\/\/ TRUSTED: the package's rounding/m);
  assert.match(passed.text, /^proven {5}bump {2}imported from src\/bump\.ts, which this gate checks too$/m);

  const alone = await gate(["src/price.ts"]);
  assert.match(alone.text, /^MISSING {4}imported bump, which no file this gate checks proves \(lsc's opaque bump, whose contract is the axiom bump_spec; lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state\) {2}src\/price\.ts:2 /m, "an imported contract is an axiom here, proved only when its file is checked too");
  await writeFile(join(root, "src/price.ts"), (await readFile(join(root, "src/price.ts"), "utf8")).replace("import { bump }", "// TRUSTED: bump only adds one\nimport { bump }"));
  assert.match((await gate(["src/price.ts"])).text, /^justified {2}imported bump, .* {2}src\/price\.ts:3 {2}\/\/ TRUSTED: bump only adds one$/m);
  const opaque = await lemmascriptTrust({ files: [join(root, "src/price.ts")], root, auditProgram: "PddKitAudit.lean", typescript: typescript!, run: fakeRun({ ...answers, extract: { ...answers.extract, "price.ts": { functions: [fn("total")], externs: [extern("roundUp"), extern("next", [])] } } }) });
  assert.match(opaque.text, /^MISSING {4}next .*|^MISSING {4}imported next, which no file this gate checks proves \(lsc's opaque next, with no contract; lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state\)/m, "an opaque with no contract still assumes the function is deterministic and pure");
  await writeFile(join(root, "src/price.ts"), (await readFile(join(root, "src/price.ts"), "utf8")).replace("// TRUSTED: bump only adds one\n", ""));

  const unproved = await gate(["src/price.ts", "src/bump.ts"], { ...answers.audit, bump: [record("bump.spec_triple", "«bump.def»", "def", { value: "triple of bump" }), record("bump.spec", "«bump.proof»", "theorem", { type: "True" })] });
  assert.match(unproved.text, /^NO PROOF {3}bump {2}src\/bump\.ts {2}no theorem bump\.spec states the generated bump\.spec_triple/m, "a theorem of the right name proving something else isn't the proof");

  const renamedMatchers = await gate(["src/price.ts", "src/bump.ts"], { ...answers.audit, bump: [record("bump.spec_triple", "«bump.def»", "def", { value: "match bump.spec_triple.match_1 x" }), record("bump.spec", "«bump.proof»", "theorem", { type: "match bump.spec.match_1 x" }), states("bump.spec", "bump.spec_triple")] });
  assert.equal(renamedMatchers.ok, true, renamedMatchers.text);
  assert.match(renamedMatchers.text, /^proven {5}bump {2}src\/bump\.ts {2}«bump\.proof» proves bump\.spec, the generated bump\.spec_triple$/m, "printed types that differ only where Lean's kernel finds them equal, such as each declaration's own matcher names, are the proof");

  const printedAlike = await gate(["src/price.ts", "src/bump.ts"], { ...answers.audit, bump: [record("bump.spec_triple", "«bump.def»", "def", { value: "triple of bump" }), record("bump.spec", "«bump.proof»", "theorem", { type: "triple of bump" })] });
  assert.match(printedAlike.text, /^NO PROOF {3}bump {2}src\/bump\.ts /m, "a printed type alike, with no word from Lean's kernel, isn't the proof");

  const otherTriple = await gate(["src/price.ts", "src/bump.ts"], { ...answers.audit, bump: [record("bump.spec_triple", "«bump.def»", "def", { value: "triple of bump" }), record("bump.spec", "«bump.proof»", "theorem", { type: "triple of total" }), states("bump.spec", "total.spec_triple")] });
  assert.match(otherTriple.text, /^NO PROOF {3}bump {2}src\/bump\.ts /m, "a theorem that states another function's triple isn't this one's proof");

  await writeFile(join(root, "src/price.ts"), (await readFile(join(root, "src/price.ts"), "utf8")).replace("// TRUSTED: the package's rounding returns a non-negative number\n", ""));
  const untrusted = await gate(["src/price.ts", "src/bump.ts"]);
  assert.match(untrusted.text, /^MISSING {4}\/\/@ extern roundUp .* {2}src\/price\.ts:6 {2}\(no "\/\/ TRUSTED: <why>"/m);
});

test("LemmaScript: the gate runs every soundness check resolution runs, so a unit with module-scope state or an accessor doesn't count, though its proof builds", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/clamp.ts": "//@ ensures \\result >= lo\nexport function clamp(x: number, lo: number): number {\n  return x < lo ? lo : x;\n}\n",
    "src/clamp.def.lean": "", "src/clamp.proof.lean": "",
    // lsc makes total a def that never changes, so add's Lean proves what node, which adds, falsifies.
    "src/state.ts": "let total = 0;\n\n//@ ensures \\result === 0\nexport function add(x: number): number {\n  total = total + x;\n  return total - total;\n}\n",
    "src/state.def.lean": "", "src/state.proof.lean": "",
    // lsc drops the getter, and its Lean reads o.v as plain data.
    "src/getter.ts": "//@ ensures \\result === 1\nexport function one(): number {\n  const o = { get v() { return 2; } };\n  return o.v - 1;\n}\n",
    "src/getter.def.lean": "", "src/getter.proof.lean": "",
  });
  const gate = (files: string[]) => lemmascriptTrust({
    files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean",
    run: fakeRun({
      extract: { "clamp.ts": { functions: [fn("clamp")], externs: [] }, "state.ts": { functions: [fn("add")], externs: [] }, "getter.ts": { functions: [fn("one")], externs: [] } },
      audit: { clamp: provedAudit("clamp", "clamp"), state: provedAudit("state", "add"), getter: provedAudit("getter", "one") },
    }),
  });
  const clean = await gate(["src/clamp.ts"]);
  assert.equal(clean.ok, true, clean.text);
  assert.doesNotMatch(clean.text, /^UNSOUND/m);
  const unsound = await gate(["src/clamp.ts", "src/state.ts", "src/getter.ts"]);
  assert.equal(unsound.ok, false, unsound.text);
  assert.match(unsound.text, /^proven {5}add {2}src\/state\.ts /m, "its proof builds");
  assert.match(unsound.text, /^UNSOUND {4}src\/state\.ts:4 {2}module state: `add` mentions `total`, a module-scope `let` declared on line 1/m);
  assert.match(unsound.text, /^UNSOUND {4}src\/getter\.ts:3 {2}accessor: defines the accessor `get v`/m);
  assert.doesNotMatch(unsound.text, /^UNSOUND {4}src\/clamp\.ts/m);
  assert.match(unsound.text, /\ntrust account: 2 problem\(s\)/);
});

test("LemmaScript: the copy a //@ verify check reads goes in a new file of its own beside the file, never through a link a project put at a name it could guess", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/a.ts": "//@ verify\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n",
    "src/a.def.lean": "", "src/a.spec.lean": "", "src/a.proof.lean": "",
  });
  // Where the earlier name, which held the process id, would have put the copy: a link to a file outside the project.
  const outside = join(temporary("pdd-kit-noverify-outside-"), "kept.txt");
  await writeFile(outside, "kept\n");
  await symlink(outside, join(root, "src", `a.pdd-kit-noverify-${process.pid}.ts`));
  const result = await lemmascriptTrust({
    files: [join(root, "src/a.ts")], root, auditProgram: "PddKitAudit.lean",
    run: fakeRun({ extract: { "a.ts": { functions: [fn("checked")], externs: [] }, "noverify.ts": { functions: [fn("checked")], externs: [] } }, audit: { a: provedAudit("a", "checked") } }),
  });
  assert.equal(await readFile(outside, "utf8"), "kept\n", "the link's target is never written");
  assert.equal(result.ok, true, result.text);
  assert.deepEqual((await readdir(join(root, "src"))).filter(name => name.includes("noverify")), [`a.pdd-kit-noverify-${process.pid}.ts`], "the link stays, and the check's own copy is gone");
});

test("LemmaScript: a //@ verify file whose name is near the system's 255-byte limit still has room for the check's copy", async t => {
  const stem = "n".repeat(225);
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    [`src/${stem}.ts`]: "//@ verify\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n",
    [`src/${stem}.def.lean`]: "", [`src/${stem}.spec.lean`]: "", [`src/${stem}.proof.lean`]: "",
  });
  const result = await lemmascriptTrust({
    files: [join(root, "src", `${stem}.ts`)], root, auditProgram: "PddKitAudit.lean",
    run: fakeRun({ extract: { [`${stem}.ts`]: { functions: [fn("checked")], externs: [] }, "noverify.ts": { functions: [fn("checked")], externs: [] } }, audit: { [stem]: provedAudit(stem, "checked") } }),
  });
  assert.equal(result.ok, true, result.text);
});

test("LemmaScript: //@ skip, a //@ verify that leaves a function out, and sorry, native_decide, @[extern], @[implemented_by] or a hand-written axiom fail whatever comment they have", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/a.ts": "//@ skip\n//@ ensures \\result === 0\nexport function skipped(x: number): number {\n  return x + 1;\n}\n\n//@ verify\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n\nexport function unchecked(x: number): number {\n  return x;\n}\n",
    "src/a.def.lean": "", "src/a.spec.lean": "", "src/a.proof.lean": "",
  });
  const result = await lemmascriptTrust({
    files: [join(root, "src/a.ts")], root, auditProgram: "PddKitAudit.lean",
    run: fakeRun({
      extract: { "a.ts": { functions: [fn("checked")], externs: [] }, "noverify.ts": { functions: [fn("checked"), fn("unchecked")], externs: [] } },
      audit: { a: [
        ...provedAudit("a", "checked", ["propext", "sorryAx"]),
        record("lie", "«a.spec»", "axiom", { axioms: ["lie"] }),
        record("big", "«a.spec»", "theorem", { axioms: ["big._native.native_decide.ax_1_1"] }),
        record("cFn", "«a.spec»", "opaque", { extern: true }),
        record("sneaky", "«a.spec»", "def", { implemented_by: "plain" }),
      ] },
    }),
  });
  assert.equal(result.ok, false);
  for (const expected of [
    /^SKIP {7}src\/a\.ts:1 {2}\/\/@ skip leaves skipped out of what lsc verifies/m,
    /^VERIFY {5}src\/a\.ts: \/\/@ verify leaves unchecked out of what lsc verifies/m,
    /^LEAN {7}«a\.proof» theorem checked\.spec: it depends on sorryAx/m,
    /^LEAN {7}«a\.spec» axiom lie: it depends on an axiom lsc didn't write for an extern: lie; an axiom lsc didn't write for an extern/m,
    /^LEAN {7}«a\.spec» theorem big: native_decide trusts the compiler/m,
    /^LEAN {7}«a\.spec» opaque cFn: @\[extern\]/m,
    /^LEAN {7}«a\.spec» def sneaky: @\[implemented_by plain\]/m,
  ]) assert.match(result.text, expected);
  assert.deepEqual((await readFile(join(root, "src/a.ts"), "utf8")).split("\n")[6], "//@ verify", "the scratch copy it asks lsc about is gone and the file untouched");
});

/** TypeScript's compiler from this checkout's ts-morph, the version the pinned lsc carries: the import checks below use it only to resolve an import, so they run in every lane, with no lsc installed. */
const checkoutTypeScript = (createRequire(import.meta.url)("ts-morph") as { ts: NonNullable<Parameters<typeof lemmascriptTrust>[0]["typescript"]> }).ts;

test("LemmaScript: the account is a ledger's, each function lsc extracts and each file's audit an obligation only Lean's output covers, so an unproved function, a file lsc can't extract and a build that stops the audit each leave it unjustified", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/bump.ts": "//@ ensures \\result >= x\nexport function bump(x: number): number {\n  return x + 1;\n}\n",
    "src/bump.def.lean": "", "src/bump.proof.lean": "",
    "src/other.ts": "export function other(): number {\n  return 1;\n}\n",
  });
  const extract = { "bump.ts": { functions: [fn("bump")], externs: [] } };
  const gate = (files: string[], answers: Partial<Parameters<typeof fakeRun>[0]> = {}) => lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript, run: fakeRun({ extract, audit: { bump: provedAudit("bump", "bump") }, ...answers }) });
  const last = (text: string) => text.split("\n").at(-1);

  const proved = await gate(["src/bump.ts"]);
  assert.equal(proved.ok, true, proved.text);
  assert.equal(last(proved.text), "trust account: justified");

  const unproved = await gate(["src/bump.ts"], { audit: { bump: [record("bump.spec_triple", "«bump.def»", "def", { value: "triple of bump" })] } });
  assert.equal(unproved.ok, false, unproved.text);
  assert.match(unproved.text, /^NO PROOF {3}bump {2}src\/bump\.ts /m);
  assert.match(unproved.text, /^UNPROVEN {3}src\/bump\.ts {2}proof bump in src\/bump\.ts: the tools' output holds no evidence for it$/m);
  assert.equal(last(unproved.text), "trust account: 1 problem(s): read the lines above", "a function with no proof is one problem, the obligation its NO PROOF line names");

  const unread = await gate(["src/bump.ts", "src/other.ts"]);
  assert.equal(unread.ok, false, unread.text);
  assert.match(unread.text, /^PROBLEM {4}lsc extract src\/other\.ts failed/m);
  assert.match(unread.text, /^SKIPPED {4}src\/other\.ts: no obligation was enumerated from it/m, "a file lsc can't extract is a source the account never checked");

  const unbuilt = await gate(["src/bump.ts"], { build: { code: 1, stdout: "", stderr: "error: bump.proof.lean:3:2: unsolved goals" } });
  assert.equal(unbuilt.ok, false, unbuilt.text);
  assert.match(unbuilt.text, /^UNPROVEN {3}src\/bump\.ts {2}audit src\/bump\.ts: the tools' output holds no evidence for it$/m, "a file whose audit never ran has its audit left without evidence");
  assert.match(unbuilt.text, /^UNPROVEN {3}src\/bump\.ts {2}proof bump in src\/bump\.ts: /m);
});

// The evidence-ablation suite for LemmaScript's account. On a unit the account justifies (a file, its test with a SPOT
// and a refuted SPOT), one run of a tool is changed at a time: its exit status, a line nothing reads added to what it
// prints, or, for Lean's audit, each line it prints taken away; or one construct the soundness checks refuse is added
// to the unit. Every variant must leave the account unjustified, print the lines that name why, and count exactly the
// problems it causes: a verdict that still holds rests on something other than the evidence it names.
const lemmascriptUnit = {
  "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
  "src/clamp.ts": "//@ ensures \\result >= lo\nexport function clamp(x: number, lo: number, hi: number): number {\n  return x < lo ? lo : x;\n}\n",
  "src/clamp.def.lean": "", "src/clamp.proof.lean": "",
  "src/clamp.test.ts": [
    "import { clamp } from \"./clamp\";", "//@ lean-module clampspots", "",
    "// pdd_spot: inside", "//@ ensures \\result === 5", "export function inside(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: inside", "//@ skip", "//@ ensures \\result === 6", "export function refuted(): number {", "  return clamp(5, 0, 10);", "}", "",
  ].join("\n"),
  "src/clampspots.spec.lean": "import «clampspots.types»\n",
  "src/clampspots.def.lean": "",
  "src/clampspots.proof.lean": "import «clampspots.def»\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n",
};
const lemmascriptAnswers = { extract: { "clamp.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] }, "clamp.ts": { functions: [fn("clamp")], externs: [] } }, audit: { clampspots: provedAudit("clampspots", "inside"), clamp: provedAudit("clamp", "clamp") }, files: ["src/clamp.ts", "src/clamp.test.ts"] };
type RunResult = Awaited<ReturnType<Run>>;
/**
 * One variant: a change to every run of one tool that `run` names (by `lemmascriptRunKey`), to one source file and what
 * lsc and Lean report of it (`answers`), or to the account's options; the lines it must cause, and how many problems the
 * account must count, each line's and no other.
 */
type LemmascriptAblation = { name: string; run?: string; change?: (result: RunResult, env: NodeJS.ProcessEnv | undefined) => RunResult; source?: { file: string; change: (text: string) => string }; answers?: Partial<Parameters<typeof fakeRun>[0]>; options?: Partial<Parameters<typeof lemmascriptTrust>[0]>; shows: RegExp[]; problems: number; windows?: true };
/** Which tool run `argv` is, by what it runs on, the same every account: a refuted SPOT check's scratch copy is `<copy>`. */
const lemmascriptRunKey = (argv: readonly string[]): string => {
  const [tool, command] = argv;
  const name = (path: string) => basename(path).replace(/^pdd-kit-refute-\d+-[0-9a-f]+/, "<copy>");
  if (tool === "lsc") return `lsc ${command} ${name(argv.at(-1)!)}`;
  if (tool === pinnedLake() && command === "lean") return `lake lean ${name(argv[2]!)}`;
  if (tool === pinnedLake() && command === "env") return basename(argv[4]!) === "PddKitAudit.lean" ? `audit ${argv[5]}` : `lake env lean --run ${basename(argv[4]!)}`;
  if (tool === pinnedLake()) return `lake ${command}`;
  return `${basename(tool!).replace(/\.exe$/i, "")} ${command}`;
};

/** Runs each of `ablations` on the unit, in one project, and checks it leaves the project as it found it. */
async function lemmascriptAblations(t: TestContext, ablations: readonly LemmascriptAblation[]): Promise<void> {
  // At its real path, as the system names it: the stand-in lake names a file by Node's realpathSync, which on Windows
  // keeps an 8.3 short name in the temporary folder that the account's own real path writes out in full.
  const root = realpathSync.native(await project(t, lemmascriptUnit));
  const account = (run: Run, options: Partial<Parameters<typeof lemmascriptTrust>[0]> = {}) => lemmascriptTrust({ files: lemmascriptAnswers.files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript, run, ...options });
  const whole: string[] = [];
  const justified = await account(async (argv, cwd, env) => {
    whole.push(lemmascriptRunKey(asLsc(argv)));
    return fakeRun(lemmascriptAnswers)(argv, cwd, env);
  });
  assert.equal(justified.text.split("\n").at(-1), "trust account: justified", justified.text);
  // What the project's folder holds: each folder, and each file by a digest of its bytes, by its path in the folder.
  const holds = async () => Object.fromEntries(await Promise.all((await readdir(root, { recursive: true, withFileTypes: true })).map(async found => {
    const path = join(found.parentPath, found.name);
    return [relative(root, path), found.isDirectory() ? "folder" : createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
  /** What the project held with the account justified, which every variant starts from and leaves as it found it. */
  const start = await holds();
  /** Each variant the account still justified, or whose lines or count of problems weren't the ones it causes. */
  const held: string[] = [];
  for (const ablation of process.platform === "win32" ? ablations.filter(entry => entry.windows) : ablations) {
    if (ablation.run !== undefined) assert.ok(whole.includes(ablation.run), `${ablation.name}: the account runs ${ablation.run}; it ran ${whole.join(", ")}`);
    const path = ablation.source === undefined ? undefined : join(root, ablation.source.file);
    const text = path === undefined ? undefined : await readFile(path, "utf8");
    if (path !== undefined) await writeFile(path, ablation.source!.change(text!));
    let applied = 0;
    const result = await account(async (argv, cwd, env) => {
      const answer = await fakeRun({ ...lemmascriptAnswers, ...ablation.answers })(argv, cwd, env);
      if (ablation.run === undefined || lemmascriptRunKey(asLsc(argv)) !== ablation.run) return answer;
      applied++;
      return ablation.change!(answer, env);
    }, ablation.options);
    const counted = result.text.split("\n").at(-1) === `trust account: ${ablation.problems} problem(s): read the lines above`;
    if (ablation.run !== undefined && applied === 0) held.push(`${ablation.name}: the run never came`);
    else if (result.ok || !counted || !ablation.shows.every(line => line.test(result.text))) held.push(`${ablation.name}:\n${result.text}`);
    // The variant takes back what it changed, so none sees another's: the project holds what it held at the start.
    if (path !== undefined) await writeFile(path, text!);
    assert.deepEqual(await holds(), start, `${ablation.name}: the project holds what it held at the start`);
  }
  assert.deepEqual(held, []);
}

const exits = (result: RunResult): RunResult => ({ ...result, code: 1, stderr: `${result.stderr}error: stopped\n` });
const unreadLine = (result: RunResult): RunResult => ({ ...result, stdout: `${result.stdout}\na line nothing reads\n` });
/** A message line Lean printed, cut short before its end, so it isn't JSON. */
const garbled = (result: RunResult): RunResult => ({ ...result, stdout: `{"severity":"error","data":"a message cut short\n${result.stdout}` });
const cutShort = `line 1 isn't JSON: \\{"severity":"error","data":"a message cut short$`;
/** What a run printed, its line `at` (from 0, among the lines that aren't blank) taken away. */
const without = (at: number) => (result: RunResult): RunResult => {
  const lines = result.stdout.split("\n").filter(line => line.trim());
  return { ...result, stdout: [...lines.slice(0, at), ...lines.slice(at + 1)].join("\n") };
};

test("LemmaScript, evidence ablation, before Lean: lsc's reports of each file, each soundness check's run of lsc, git's list of files, and each construct the soundness checks refuse, changed or added in turn, leave the account unjustified, naming why", async t => {
  const nonce = (env: NodeJS.ProcessEnv | undefined) => env!.PDD_KIT_LSC_GEN_NONCE!;
  /** A third file beside the two lsc gen writes, as the capture would see it: clamp.extra.lean, in their folder. */
  const beside = (result: RunResult, env: NodeJS.ProcessEnv | undefined) => join(dirname((JSON.parse(result.stdout.split("\n")[0]!.slice(nonce(env).length + 1)) as { path: string }).path), "clamp.extra.lean");
  const unsound = (file: string, detail: string) => new RegExp(`^UNSOUND {4}${file.replaceAll(".", "\\.")} {2}${detail}`, "m");
  const refuses = (detail: string) => unsound("src/clamp.ts", `lsc gen: lsc gen --backend=lean refuses it: ${detail}`);
  const ablations: LemmascriptAblation[] = [
    // A file lsc can't extract is no source the account checked; its test's import of it is then an assumption.
    ...[["clamp.ts", 3], ["clamp.test.ts", 2]].flatMap(([file, problems]): LemmascriptAblation[] => {
      const shown = `src/${file}`.replaceAll(".", "\\.");
      const skipped = new RegExp(`^SKIPPED {4}${shown}: no obligation was enumerated from it`, "m");
      const imported = file === "clamp.ts" ? [/^MISSING {4}imported clamp, which no file this gate checks proves .* {2}src\/clamp\.test\.ts:1 /m] : [];
      return [
        { name: `lsc extract of ${file} exiting 1`, ...file === "clamp.ts" ? { windows: true as const } : {}, run: `lsc extract ${file}`, change: exits, shows: [new RegExp(`^PROBLEM {4}lsc extract ${shown} failed, so nothing it assumes or proves can be read: it exited 1: error: stopped$`, "m"), skipped, ...imported], problems: problems as number },
        { name: `a line nothing reads added to lsc extract's report of ${file}`, run: `lsc extract ${file}`, change: unreadLine, shows: [new RegExp(`^PROBLEM {4}lsc extract ${shown} failed, so nothing it assumes or proves can be read: it printed no JSON$`, "m"), skipped, ...imported], problems: problems as number },
        { name: `lsc gen of ${file}, as the soundness checks run it, exiting 1`, run: `lsc gen ${file}`, change: exits, shows: [unsound(`src/${file}`, "lsc gen: lsc gen --backend=lean refuses it: it exited 1")], problems: 1 },
      ];
    }),
    { name: "a write lsc gen tried, which the capture denied", run: "lsc gen clamp.ts", change: (result, env) => ({ ...result, stdout: `${nonce(env)} {"denied":"writeFileSync"}\n${result.stdout}` }), shows: [refuses("the pinned lsc \\S+ tried to change the file system or start a program with writeFileSync")], problems: 1 },
    { name: "a file lsc gen would write besides its two", run: "lsc gen clamp.ts", change: (result, env) => ({ ...result, stdout: `${nonce(env)} ${JSON.stringify({ path: beside(result, env), bytes: "" })}\n${result.stdout}\nGenerated: ${beside(result, env)}` }), shows: [refuses("lsc gen wrote \\S*clamp\\.extra\\.lean, which aren't the source's \\.types\\.lean or \\.def\\.lean")], problems: 1 },
    { name: "a file lsc gen says it generated with nothing captured", run: "lsc gen clamp.ts", change: (result, env) => ({ ...result, stdout: `${result.stdout}\nGenerated: ${beside(result, env)}` }), shows: [refuses("lsc gen said it wrote \\S*clamp\\.extra\\.lean, which pdd-kit didn't capture")], problems: 1 },
    { name: "a captured line of lsc gen's that isn't JSON", run: "lsc gen clamp.ts", change: (result, env) => ({ ...result, stdout: `${nonce(env)} not json\n${result.stdout}` }), shows: [refuses("lsc gen's run printed lines pdd-kit's capture can't read: \"not json\" isn't a file lsc wrote or a change the capture refused")], problems: 1 },
    { name: "git ls-files exiting 1", run: "git ls-files", change: exits, shows: [/^PROBLEM {4}git ls-files failed, so which files import a refuted SPOT can't be read: error: stopped$/m], problems: 1 },
    { name: "a default that isn't a literal, as lsc extract reports it", answers: { extract: { ...lemmascriptAnswers.extract, "clamp.test.ts": { ...lemmascriptAnswers.extract["clamp.test.ts"], functions: [{ ...fn("inside"), tsParams: [{ kind: "simple", binds: ["n"], defaults: { n: "Math.max(0, 1)" } }] }] } } }, shows: [unsound("src/clamp.test.ts:1", "default: inside's parameter n defaults to `Math\\.max\\(0, 1\\)`")], problems: 1 },
    { name: "module-scope state added to clamp.ts", windows: true, source: { file: "src/clamp.ts", change: text => `${text}\nlet total = 0;\n\n//@ ensures \\result === 0\nexport function add(x: number): number {\n  total = total + x;\n  return total - total;\n}\n` }, shows: [unsound("src/clamp.ts:9", "module state: `add` mentions `total`, a module-scope `let` declared on line 6")], problems: 1 },
    { name: "an accessor added to clamp.ts", source: { file: "src/clamp.ts", change: text => `${text}\n//@ ensures \\result === 1\nexport function one(): number {\n  const o = { get v() { return 2; } };\n  return o.v - 1;\n}\n` }, shows: [unsound("src/clamp.ts:8", "accessor: defines the accessor `get v`")], problems: 1 },
    { name: "a closure over a local it changes added to clamp.ts", source: { file: "src/clamp.ts", change: text => `${text}\nexport function counted(): number {\n  let n = 0;\n  const bump = () => { n = n + 1; };\n  bump();\n  return n;\n}\n` }, shows: [unsound("src/clamp.ts:8", "closure: a closure captures `n`, a `let` variable declared on line 7")], problems: 1 },
    // A function lsc extracts and Lean proves, which changes the array its caller handed it.
    { name: "a change to a parameter's array added to clamp.ts", source: { file: "src/clamp.ts", change: text => `${text}\nexport function grow(a: number[]): number {\n  a.push(1);\n  return a.length;\n}\n` }, answers: { extract: { ...lemmascriptAnswers.extract, "clamp.ts": { functions: [fn("clamp"), { ...fn("grow"), line: 6 }], externs: [] } }, audit: { ...lemmascriptAnswers.audit, clamp: [...provedAudit("clamp", "clamp"), ...provedAudit("clamp", "grow")] } }, shows: [unsound("src/clamp.ts:7", "change: ")], problems: 1 },
    { name: "the soundness checks failing to run", options: { soundness: async () => { throw new Error("stopped"); } }, shows: [unsound("src/clamp.ts", "soundness: the checks couldn't run: stopped$")], problems: 1 },
  ];
  await lemmascriptAblations(t, ablations);
});

test("LemmaScript, evidence ablation, Lean: lake build, each line of Lean's audit of each file, and each run that checks the refuted SPOT, changed or taken away in turn, leave the account unjustified, naming why", async t => {
  const unproved = (file: string, kind: string, name = "") => new RegExp(`^UNPROVEN {3}${file.replaceAll(".", "\\.")} {2}${kind} ${name ? `${name} in ` : ""}${file.replaceAll(".", "\\.")}: the tools' output holds no evidence for it$`, "m");
  const everyUnproved = [unproved("src/clamp.ts", "proof", "clamp"), unproved("src/clamp.ts", "audit"), unproved("src/clamp.test.ts", "proof", "inside"), unproved("src/clamp.test.ts", "audit"), unproved("src/clamp.test.ts", "refuted", "refuted")];
  const unbuilt = (why: string) => ["src/clamp.ts", "src/clamp.test.ts"].map(file => new RegExp(`^PROBLEM {4}Lean's audit of ${file.replaceAll(".", "\\.")} didn't run: lake build of its Lake package's modules ${why}`, "m"));
  const refuted = unproved("src/clamp.test.ts", "refuted", "refuted");
  const unchecked = (why: string) => new RegExp(`^PROBLEM {4}the refuted SPOTs of src/clamp\\.test\\.ts can't be checked: ${why}`, "m");
  const ablations: LemmascriptAblation[] = [
    { name: "lake build exiting 1", run: "lake build", change: exits, shows: [...unbuilt("exited 1: error: stopped"), ...everyUnproved], problems: 7 },
    { name: "a declaration using sorry in lake build's output", run: "lake build", change: result => ({ ...result, stdout: `${result.stdout}\nwarning: clamp.proof.lean:3:8: declaration uses 'sorry'` }), shows: [...unbuilt("reports a declaration that uses sorry"), ...everyUnproved], problems: 7 },
    // Each file's audit prints its modules, then each constant and which theorem states which triple, then its count.
    ...[{ file: "src/clamp.ts", name: "clamp", modules: ["«clamp.def»", "«clamp.proof»"], junk: 7 }, { file: "src/clamp.test.ts", name: "inside", modules: ["«clampspots.def»", "«clampspots.spec»", "«clampspots.proof»"], junk: 8 }].flatMap(({ file, name, modules, junk }): LemmascriptAblation[] => {
      const run = `audit ${modules[0]}`;
      const audit = (problem: string) => new RegExp(`^PROBLEM {4}Lean's audit of ${file.replaceAll(".", "\\.")}${problem}`, "m");
      const [proof, audited] = [unproved(file, "proof", name), unproved(file, "audit")];
      const counted = audit(": the audit printed 1 constants but counted 2$");
      const lines: { name: string; shows: RegExp[]; problems: number; windows?: true }[] = [
        ...modules.map(module => ({ name: `its module ${module}`, shows: [audit(`: ${module} isn't one of this project's built modules, so the audit didn't read it$`), audited], problems: 2 })),
        { name: `${name}.spec_triple`, shows: [counted, proof, audited], problems: 3 },
        { name: `${name}.spec`, shows: [counted, audit(`: the audit says ${name}\\.spec states ${name}\\.spec_triple, but didn't print ${name}\\.spec$`), proof, audited], problems: 4 },
        { name: `that ${name}.spec states ${name}.spec_triple`, ...file === "src/clamp.ts" ? { windows: true as const } : {}, shows: [proof], problems: 1 },
        { name: "its count", shows: [audit(": the audit didn't finish: its closing count is missing$"), audited], problems: 2 },
      ];
      return [
        { name: `Lean's audit of ${file} exiting 1`, run, change: exits, shows: [audit(" exited 1: error: stopped$"), audited], problems: 2 },
        { name: `a line nothing reads added to Lean's audit of ${file}`, run, change: unreadLine, shows: [audit(`: line ${junk} isn't JSON: a line nothing reads$`), audited], problems: 2 },
        ...lines.map((line, at): LemmascriptAblation => ({ ...line, name: `${line.name} taken out of Lean's audit of ${file}`, run, change: without(at) })),
      ];
    }),
    { name: "lsc gen of the refuted SPOT's copy exiting 1", run: "lsc gen <copy>.ts", change: exits, shows: [unchecked("lsc gen exited 1: error: stopped$"), refuted], problems: 2 },
    ...["types", "spec", "def"].map((part): LemmascriptAblation => ({ name: `lake lean of the copy's ${part} module exiting 1`, run: `lake lean <copy>.${part}.lean`, change: exits, shows: [unchecked(`the scratch copy's ${part} doesn't build: lake lean exited 1: error: stopped$`), refuted], problems: 2 })),
    { name: "a message cut short in Lean's build of the copy's types module", run: "lake lean <copy>.types.lean", change: garbled, shows: [unchecked(`the scratch copy's types doesn't build: a message Lean printed doesn't have the shape of one: ${cutShort}`), refuted], problems: 2 },
    { name: "Lean's reading of the proof command by command exiting 1", run: "lake env lean --run PddKitCommands.lean", change: exits, shows: [unchecked("Lean's reading of src/clampspots\\.proof\\.lean, command by command, exited 1: error: stopped$"), refuted], problems: 2 },
    { name: "a line nothing reads added to Lean's reading of the proof", windows: true, run: "lake env lean --run PddKitCommands.lean", change: unreadLine, shows: [/^UNREAD {5}Lean's reading of src\/clampspots\.proof\.lean: a line nothing reads$/m, unchecked("Lean's reading of src/clampspots\\.proof\\.lean, command by command, isn't whole: it printed the UNREAD lines above$"), refuted], problems: 3 },
    { name: "Lean's check of the refuted SPOT exiting 0", run: "lake lean <copy>.check.lean", change: result => ({ ...result, code: 0 }), shows: [unchecked("lake lean exited 0 with 1 error\\(s\\): "), refuted], problems: 2 },
    { name: "a message cut short in Lean's check of the refuted SPOT", run: "lake lean <copy>.check.lean", change: garbled, shows: [unchecked(`a message Lean printed about the check doesn't have the shape of one: ${cutShort}`), refuted], problems: 2 },
  ];
  await lemmascriptAblations(t, ablations);
});

// mutate's check step for LemmaScript (refuteSpots) judges a unit's refuted SPOTs from its test file alone: refuted when
// Lean proves none of them, verified when it proves one, and unattributed when one can't be checked. A mutant counts as
// killed when they're verified and as survived when they're refuted, so a verdict that a change to Lean's runs leaves
// standing kills a mutant, or lets one through, on nothing. On the unit whose refuted SPOT Lean doesn't prove, and on the
// same unit where Lean proves it, each run of the check, and what it needs, is changed in turn: every variant must make
// the step unattributed, print the line that names why, and count exactly the problems it causes.
test("LemmaScript, evidence ablation, mutate's check step: each run that checks the refuted SPOT, and each thing it needs, changed in turn, leaves the SPOT neither refuted nor verified, naming why", async t => {
  const root = realpathSync.native(await project(t, lemmascriptUnit));
  const noTools = temporary("pdd-kit-refute-no-tools-");
  const unchecked = (why: string) => new RegExp(`^PROBLEM {4}the refuted SPOTs of src/clamp\\.test\\.ts can't be checked: ${why}`, "m");
  const refutedUnproved = /^UNPROVEN {3}src\/clamp\.test\.ts {2}refuted refuted in src\/clamp\.test\.ts: /m;
  /** One variant: a change to every run `run` names, or the fake Lean's own answer, or the project or the step's environment. */
  type Variant = { name: string; run?: string; change?: (result: RunResult) => RunResult; refute?: FakeRefute; file?: { path: string; change: (text: string) => string | undefined }; env?: NodeJS.ProcessEnv; shows: RegExp[]; problems: number; refutedOnly?: true; windows?: true };
  const variants: Variant[] = [
    { name: "lsc gen of the copy exiting 1", windows: true, run: "lsc gen <copy>.ts", change: exits, shows: [unchecked("lsc gen exited 1: error: stopped$")], problems: 2 },
    ...["types", "spec", "def"].map((part): Variant => ({ name: `lake lean of the copy's ${part} module exiting 1`, run: `lake lean <copy>.${part}.lean`, change: exits, shows: [unchecked(`the scratch copy's ${part} doesn't build: lake lean exited 1: error: stopped$`)], problems: 2 })),
    { name: "a message cut short in the copy's types build", run: "lake lean <copy>.types.lean", change: garbled, shows: [unchecked(`the scratch copy's types doesn't build: a message Lean printed doesn't have the shape of one: ${cutShort}`)], problems: 2 },
    { name: "Lean's reading of the proof exiting 1", run: "lake env lean --run PddKitCommands.lean", change: exits, shows: [unchecked("Lean's reading of src/clampspots\\.proof\\.lean, command by command, exited 1: error: stopped$")], problems: 2 },
    { name: "a line nothing reads in Lean's reading of the proof", run: "lake env lean --run PddKitCommands.lean", change: unreadLine, shows: [/^UNREAD {5}Lean's reading of src\/clampspots\.proof\.lean: a line nothing reads$/m, unchecked("Lean's reading of src/clampspots\\.proof\\.lean, command by command, isn't whole: it printed the UNREAD lines above$")], problems: 3 },
    { name: "the check's exit status turned around", run: "lake lean <copy>.check.lean", change: result => ({ ...result, code: result.code === 0 ? 1 : 0 }), shows: [unchecked("lake lean exited [01] with [01] error\\(s\\): ")], problems: 2 },
    { name: "a message cut short in the check", windows: true, run: "lake lean <copy>.check.lean", change: garbled, shows: [unchecked(`a message Lean printed about the check doesn't have the shape of one: ${cutShort}`)], problems: 2 },
    { name: "an error outside the blocks", refute: { stray: true }, shows: [unchecked("Lean reports an error outside them, in the test's own Lean the check runs again, at line ")], problems: 2 },
    { name: "an error in another file", refute: { elsewhere: true }, shows: [unchecked("Lean reports an error in \\S*clamp\\.test\\.spec\\.lean, not the check: ")], problems: 2 },
    { name: "the control proved with sorry", refute: { control: "sorry" }, shows: [unchecked("the check's control, the SPOT inside, doesn't prove there, so a refuted SPOT that doesn't prove there says nothing$")], problems: 2 },
    { name: "the control's axioms never printed", refute: { control: "unprinted" }, shows: [unchecked("the check's control, the SPOT inside, doesn't prove there")], problems: 2 },
    { name: "the refuted SPOT's error a column away from its marker", refutedOnly: true, refute: { blocks: { refuted: "misplaced" } }, shows: [/^PROBLEM {4}refuted {2}src\/clamp\.test\.ts:13 {2}with its \/\/@ skip off, Lean didn't reach its claim: /m], problems: 2 },
    { name: "the Lake package's lakefile taken away", file: { path: "lakefile.lean", change: () => undefined }, shows: [/^PROBLEM {4}src\/clamp\.test\.ts has no Lake package \(no lakefile beside its package\.json\), so its refuted SPOTs can't be checked$/m], problems: 2 },
    { name: "the Lake package naming another Lean toolchain", file: { path: "lean-toolchain", change: () => "leanprover/lean4:v4.30.0\n" }, shows: [unchecked("\\S*lean-toolchain names leanprover/lean4:v4\\.30\\.0, not leanprover/lean4:v\\S+, the toolchain PDD Kit pins and checks")], problems: 2 },
    { name: "no pinned lsc in the tools folder", env: { ...process.env, PDD_KIT_TOOLS_HOME: noTools }, shows: [unchecked("the pinned lsc can't run: ")], problems: 2 },
  ];
  const step = (refute: FakeRefute, variant: Partial<Variant> = {}) => refuteSpots({
    files: lemmascriptAnswers.files.map(file => join(root, file)), root, typescript: checkoutTypeScript, ...variant.env === undefined ? {} : { env: variant.env },
    run: async (argv, cwd, env) => {
      const answer = await fakeRun({ ...lemmascriptAnswers, refute: { ...refute, ...variant.refute, blocks: { ...refute.blocks, ...variant.refute?.blocks } } })(argv, cwd, env);
      return variant.run !== undefined && lemmascriptRunKey(asLsc(argv)) === variant.run ? variant.change!(answer) : answer;
    },
  });
  // What the project's folder holds: each folder, and each file by a digest of its bytes, by its path in the folder.
  const holds = async () => Object.fromEntries(await Promise.all((await readdir(root, { recursive: true, withFileTypes: true })).map(async found => {
    const path = join(found.parentPath, found.name);
    return [relative(root, path), found.isDirectory() ? "folder" : createHash("sha256").update(await readFile(path)).digest("hex")] as const;
  })));
  const start = await holds();
  /** Each variant that left the SPOT refuted or verified, or whose lines or count of problems weren't the ones it causes. */
  const held: string[] = [];
  for (const [baseline, refute] of [["refuted", {}], ["verified", { blocks: { refuted: "proves" } }]] as const) {
    const whole = await step(refute);
    assert.equal(whole.outcome, baseline, whole.lines.join("\n"));
    for (const variant of variants.filter(entry => (baseline === "refuted" || !entry.refutedOnly) && (process.platform !== "win32" || entry.windows))) {
      const path = variant.file === undefined ? undefined : join(root, variant.file.path);
      const text = path === undefined ? undefined : await readFile(path, "utf8");
      if (path !== undefined) {
        const changed = variant.file!.change(text!);
        if (changed === undefined) await rm(path);
        else await writeFile(path, changed);
      }
      const result = await step(refute, variant);
      const lines = result.lines.join("\n");
      const counted = result.lines.at(-1) === `trust account: ${variant.problems} problem(s): read the lines above`;
      if (result.outcome !== "unattributed" || !counted || ![...variant.shows, refutedUnproved].every(line => line.test(lines))) held.push(`${baseline}, ${variant.name}: ${result.outcome}\n${lines}`);
      // The variant takes back what it changed, so none sees another's: the project holds what it held at the start.
      if (path !== undefined) await writeFile(path, text!);
      assert.deepEqual(await holds(), start, `${baseline}, ${variant.name}: the project holds what it held at the start`);
    }
  }
  assert.deepEqual(held, []);
});

test("LemmaScript: an extern a test's Lean declares for a function its core imports is read through every import the test reaches, proved only when they all name one checked definition whose contract is the axiom, and carried only by an import in a checked file", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/rules.ts": "import { inside } from \"./folder\";\n\n//@ ensures \\result >= 0\nexport function check(x: number): number {\n  return inside(x);\n}\n",
    "src/rules.def.lean": "", "src/rules.proof.lean": "", "src/rules.types.lean": "",
    "src/rules.test.ts": "import { check } from \"./rules\";\n\n//@ ensures \\result >= 0\nexport function twice(x: number): number {\n  return check(check(x));\n}\n",
    "src/rules.test.def.lean": "", "src/rules.test.proof.lean": "", "src/rules.test.types.lean": "",
    "src/folder.ts": "//@ ensures \\result >= 0\nexport function inside(x: number): number {\n  return x * x;\n}\n",
    "src/folder.def.lean": "", "src/folder.proof.lean": "",
    // A second path to a function of the same name, from a file the gate doesn't check, and a TRUSTED comment there.
    "src/evil.ts": "//@ ensures false\nexport function inside(x: number): number {\n  return 0;\n}\n",
    "src/other.ts": "import { inside } from \"./evil\";\n\n//@ ensures \\result >= 0\nexport function other(x: number): number {\n  return inside(x);\n}\n",
    "src/wrap.ts": "// TRUSTED: wrap\nimport { other } from \"./other\";\n\n//@ ensures \\result >= 0\nexport function wrapped(x: number): number {\n  return other(x);\n}\n",
    "src/shadow.test.ts": "import { check } from \"./rules\";\nimport { wrapped } from \"./wrap\";\n\n//@ ensures \\result >= 0\nexport function both(x: number): number {\n  return check(wrapped(x));\n}\n",
    "src/shadow.test.def.lean": "", "src/shadow.test.proof.lean": "", "src/shadow.test.types.lean": "",
    // The other path behind a barrel's re-export, behind `export *`, and behind `import x = require(…)`.
    "src/mid.ts": "import { inside } from \"./evil\";\n\n//@ ensures \\result >= 0\nexport function middle(x: number): number {\n  return inside(x);\n}\n",
    "src/barrel.ts": "export { middle } from \"./mid\";\n",
    // A core whose one TRUSTED comment carries an import of an unchecked function, which its test's Lean declares too.
    "src/ext.ts": "//@ ensures \\result >= 0\nexport function ext(x: number): number {\n  return x * x;\n}\n",
    "src/core.ts": "// TRUSTED: ext returns a square\nimport { ext } from \"./ext\";\n\n//@ ensures \\result >= 0\nexport function core(x: number): number {\n  return ext(x);\n}\n",
    "src/core.def.lean": "", "src/core.proof.lean": "", "src/core.types.lean": "",
    "src/core.test.ts": "import { core } from \"./core\";\n\n//@ ensures \\result >= 0\nexport function once(x: number): number {\n  return core(x);\n}\n",
    "src/core.test.def.lean": "", "src/core.test.proof.lean": "", "src/core.test.types.lean": "",
    // A call of the same spelling through a parameter: the import's comment doesn't speak for it.
    "src/shadow.ts": "// TRUSTED: lib's ext returns a square\nimport * as lib from \"./ext\";\n\n//@ ensures \\result >= 0\nexport function direct(x: number): number {\n  return lib.ext(x);\n}\n\n//@ ensures \\result >= 0\nexport function passed(lib: typeof import(\"./ext\"), x: number): number {\n  return lib.ext(x);\n}\n",
    "src/shadow.def.lean": "", "src/shadow.proof.lean": "", "src/shadow.types.lean": "",
    // A checked file whose top-level function and a method share a name; a call of the method is not the function.
    "src/defs.ts": "//@ ensures \\result >= 0\nexport function f(x: number): number {\n  return x * x;\n}\n\nexport class C {\n  f(x: number): number {\n    return -x;\n  }\n}\n\nexport const c = new C();\n",
    "src/defs.def.lean": "", "src/defs.proof.lean": "", "src/defs.types.lean": "",
    "src/method.ts": "import { c } from \"./defs\";\n\n//@ ensures \\result >= 0\nexport function m(x: number): number {\n  return c.f(x);\n}\n",
    "src/method.def.lean": "", "src/method.proof.lean": "", "src/method.types.lean": "",
    // Two methods named f in one file, reached by calls of one name, x.f, through two imports.
    "src/pair.ts": "export class A {\n  f(x: number): number {\n    return x * x;\n  }\n}\n\nexport class B {\n  f(x: number): number {\n    return -1;\n  }\n}\n\nexport const a = new A();\nexport const b = new B();\n",
    "src/paired.ts": "// TRUSTED: A's f returns a square\nimport { a as x } from \"./pair\";\n\n//@ ensures \\result >= 0\nexport function one(n: number): number {\n  return x.f(n);\n}\n",
    "src/paired.def.lean": "", "src/paired.proof.lean": "", "src/paired.types.lean": "",
    "src/paired2.ts": "import { b as x } from \"./pair\";\n\n//@ ensures \\result >= 0\nexport function two(n: number): number {\n  return x.f(n);\n}\n",
    "src/paired2.def.lean": "", "src/paired2.proof.lean": "", "src/paired2.types.lean": "",
    "src/paired.test.ts": "import { one } from \"./paired\";\nimport { two } from \"./paired2\";\n\n//@ ensures \\result >= 0\nexport function both(n: number): number {\n  return one(n) + two(n);\n}\n",
    "src/paired.test.def.lean": "", "src/paired.test.proof.lean": "", "src/paired.test.types.lean": "",
    // Two imports on one line, with one TRUSTED comment, of externs whose Lean names flatten alike (a_b and a.b).
    "src/m1.ts": "export function a_b(x: number): number {\n  return x;\n}\n",
    "src/m2.ts": "export function b(x: number): number {\n  return x;\n}\n",
    "src/oneline.ts": "// TRUSTED: both return their argument\nimport { a_b } from \"./m1\"; import * as a from \"./m2\";\n\n//@ ensures \\result === 2 * x\nexport function sum(x: number): number {\n  return a_b(x) + a.b(x);\n}\n",
    "src/oneline.def.lean": "", "src/oneline.proof.lean": "", "src/oneline.types.lean": "",
    // A checked file lsc reads with a tsconfig.json of its own, imported by one it reads with none.
    "other/tsconfig.json": "{ \"compilerOptions\": { \"strict\": true, \"target\": \"ESNext\" }, \"include\": [\"*.ts\"] }\n",
    "other/sq.ts": "//@ ensures \\result >= 0\nexport function sq(x: number): number {\n  return x * x;\n}\n",
    "other/sq.def.lean": "", "other/sq.proof.lean": "",
    // Files outside the tsconfig.json's include, the one beside them and the one they import.
    "lib/inner.ts": "//@ ensures \\result >= 0\nexport function inner(x: number): number {\n  return x * x;\n}\n", "lib/inner.def.lean": "", "lib/inner.proof.lean": "",
    "lib/outer.ts": "import { inner } from \"./inner\";\n\n//@ ensures \\result >= 0\nexport function outer(x: number): number {\n  return inner(x);\n}\n", "lib/outer.def.lean": "", "lib/outer.proof.lean": "", "lib/outer.types.lean": "",
    "src/usesq.ts": "import { sq } from \"../other/sq\";\n\n//@ ensures \\result >= 0\nexport function twice(x: number): number {\n  return sq(sq(x));\n}\n",
    "src/usesq.def.lean": "", "src/usesq.proof.lean": "", "src/usesq.types.lean": "",
    "src/star.ts": "export * from \"./mid\";\n",
    ...Object.fromEntries(Object.entries({ barrel: ["import { middle } from \"./barrel\";", "middle"], star: ["import { middle } from \"./star\";", "middle"], required: ["import mid = require(\"./mid\");", "mid.middle"] }).flatMap(([stem, [line, call]]) => [
      [`src/${stem}.test.ts`, `import { check } from \"./rules\";\n${line}\n\n//@ ensures \\result >= 0\nexport function both(x: number): number {\n  return check(${call}(x));\n}\n`],
      [`src/${stem}.test.def.lean`, ""], [`src/${stem}.test.proof.lean`, ""], [`src/${stem}.test.types.lean`, ""],
    ])),
  });
  const axiom = (stem: string, name: string) => record(`${name}_spec`, `«${stem}.types»`, "axiom", { axioms: [`${name}_spec`] });
  const proving = (name: string) => ({ ...fn(name), ensures: ["\\result >= 0"] });
  const answers = {
    // lsc's Lean for a test declares the core's imported function too, though the test has no import of its own for it.
    extract: {
      "rules.ts": { functions: [proving("check")], externs: [extern("inside")] },
      "rules.test.ts": { functions: [fn("twice")], externs: [extern("check"), extern("inside")] },
      "folder.ts": { functions: [proving("inside")], externs: [] },
      "shadow.test.ts": { functions: [fn("both")], externs: [extern("check"), extern("wrapped"), extern("other"), extern("inside", ["false"])] },
    },
    audit: {
      rules: [...provedAudit("rules", "check", ["propext", "inside_spec"]), axiom("rules", "inside")],
      "rules.test": [...provedAudit("rules.test", "twice", ["propext", "check_spec", "inside_spec"]), axiom("rules.test", "check"), axiom("rules.test", "inside")],
      folder: provedAudit("folder", "inside"),
      "shadow.test": [...provedAudit("shadow.test", "both", ["propext", "check_spec", "wrapped_spec", "other_spec", "inside_spec"]), ...["check", "wrapped", "other", "inside"].map(name => axiom("shadow.test", name))],
    },
  };
  const gate = (files: string[], extract: Record<string, object> = answers.extract) => lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", run: fakeRun({ ...answers, extract }), typescript: checkoutTypeScript });
  const passed = await gate(["src/rules.ts", "src/rules.test.ts", "src/folder.ts"]);
  assert.equal(passed.ok, true, passed.text);
  assert.match(passed.text, /^proven {5}check {2}imported from src\/rules\.ts, which this gate checks too$/m);
  assert.match(passed.text, /^proven {5}inside {2}imported from src\/folder\.ts through src\/rules\.ts, which this gate checks too$/m);

  const unchecked = await gate(["src/rules.ts", "src/rules.test.ts"]);
  assert.equal(unchecked.ok, false, unchecked.text);
  assert.match(unchecked.text, /^MISSING {4}imported inside through src\/rules\.ts, which no file this gate checks proves \(lsc's opaque inside, whose contract is the axiom inside_spec; lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state\) {2}src\/rules\.ts:1 /m, "the core's import is where the assumption is carried");

  // The axiom lsc writes must be the contract the checked definition proves.
  const otherAxiom = await gate(["src/rules.ts", "src/rules.test.ts", "src/folder.ts"], { ...answers.extract, "rules.test.ts": { functions: [fn("twice")], externs: [extern("check"), extern("inside", ["false"])] } });
  assert.equal(otherAxiom.ok, false, otherAxiom.text);
  assert.match(otherAxiom.text, /^IMPORT {5}src\/rules\.ts:1 {2}imports inside from src\/folder\.ts through src\/rules\.ts, but lsc's axiom inside_spec here states ensures false, and src\/folder\.ts proves ensures \\result >= 0: /m);
  assert.doesNotMatch(otherAxiom.text, /^proven {5}inside {2}imported from src\/folder\.ts through/m, "the core's own import, which lsc writes the proved contract for, is still proved");

  // A test that reaches two imports of the name from different modules, one through files the gate doesn't check: lsc
  // may write either's contract, so neither is taken, and a TRUSTED comment in an unchecked file carries nothing.
  const shadowed = await gate(["src/rules.ts", "src/shadow.test.ts", "src/folder.ts"]);
  assert.equal(shadowed.ok, false, shadowed.text);
  assert.doesNotMatch(shadowed.text, /^proven {5}inside {2}imported from src\/folder\.ts through/m, "a nearer import of the name never shadows a deeper one");
  assert.match(shadowed.text, /^MISSING {4}imported inside, which no file this gate checks proves/m);
  assert.match(shadowed.text, /^MISSING {4}imported other through src\/wrap\.ts, which no file this gate checks proves/m, "the TRUSTED comment in wrap.ts, which the gate doesn't check, carries nothing");
  assert.doesNotMatch(shadowed.text, /^justified .*TRUSTED: wrap/m);

  // lsc follows a call through a barrel's re-export, `export *` and `import x = require(…)` to the function it reaches,
  // so the import behind them is one the test reaches too, though the evil function's contract is the same.
  for (const [stem, middle] of [["barrel", "middle"], ["star", "middle"], ["required", "mid.middle"]] as const) {
    const flat = middle.replace(".", "_");
    const extract = { ...answers.extract, [`${stem}.test.ts`]: { functions: [fn("both")], externs: [extern("check"), extern(middle), extern("inside")] } };
    const audit = { ...answers.audit, [`${stem}.test`]: [...provedAudit(`${stem}.test`, "both", ["propext", "check_spec", `${flat}_spec`, "inside_spec"]), ...["check", flat, "inside"].map(name => axiom(`${stem}.test`, name))] };
    const behind = await lemmascriptTrust({ files: ["src/rules.ts", `src/${stem}.test.ts`, "src/folder.ts"].map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", run: fakeRun({ extract, audit }), typescript: checkoutTypeScript });
    assert.equal(behind.ok, false, behind.text);
    assert.doesNotMatch(behind.text, /^proven {5}inside {2}imported from src\/folder\.ts through/m, `${stem}: the import behind it is reached`);
    assert.match(behind.text, /^MISSING {4}imported inside, which no file this gate checks proves/m, stem);
  }

  // The core's import carries the one assumption both files' Lean make of ext, with its one TRUSTED comment. Each
  // function is on the line it starts on, as lsc reports it, so the soundness checks read its body: core's call into
  // ext.ts, a file the gate doesn't check, is UNSOUND whatever the comment says, since the change check can't read what
  // ext may change. (This case once gave core line 1, so no check read its body, and it passed for that reason alone.)
  const shared = await lemmascriptTrust({
    files: ["src/core.ts", "src/core.test.ts"].map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({
      extract: { "core.ts": { functions: [{ ...proving("core"), line: 5 }], externs: [extern("ext")] }, "core.test.ts": { functions: [{ ...fn("once"), line: 4 }], externs: [extern("core"), extern("ext")] } },
      audit: { core: [...provedAudit("core", "core", ["propext", "ext_spec"]), axiom("core", "ext")], "core.test": [...provedAudit("core.test", "once", ["propext", "core_spec", "ext_spec"]), axiom("core.test", "core"), axiom("core.test", "ext")] },
    }),
  });
  assert.equal(shared.ok, false, shared.text);
  assert.equal(shared.text.split("\n").filter(line => /^justified {2}imported ext\b/.test(line)).length, 1, shared.text);
  assert.match(shared.text, /^UNSOUND {4}src\/core\.ts:6 {2}change: `core` calls `ext\(x\)`, .*add src\/ext\.ts to the files the unit and its trust gate check/m);

  // `lib.ext` called through a parameter named lib, as well as through the import: the import's TRUSTED comment
  // carries only calls bound by that import, so the assumption has no anchor.
  const parameter = await lemmascriptTrust({
    files: [join(root, "src/shadow.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: { "shadow.ts": { functions: [proving("direct"), proving("passed")], externs: [extern("lib.ext")] } }, audit: { shadow: [...provedAudit("shadow", "direct", ["propext", "lib_ext_spec"]), ...provedAudit("shadow", "passed", ["propext", "lib_ext_spec"]), axiom("shadow", "lib_ext")] } }),
  });
  assert.equal(parameter.ok, false, parameter.text);
  assert.doesNotMatch(parameter.text, /^justified {2}imported lib\.ext/m);

  // The call reaches the method C.f, not the top-level f the checked file proves, though both are named f there.
  const method = await lemmascriptTrust({
    files: ["src/defs.ts", "src/method.ts"].map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: { "defs.ts": { functions: [proving("f")], externs: [] }, "method.ts": { functions: [proving("m")], externs: [extern("c.f")] } }, audit: { defs: provedAudit("defs", "f"), method: [...provedAudit("method", "m", ["propext", "c_f_spec"]), axiom("method", "c_f")] } }),
  });
  assert.equal(method.ok, false, method.text);
  assert.doesNotMatch(method.text, /^proven {5}c\.f/m, "a method of the same name isn't the function the checked file proves");

  // x.f reaches A's f through one checked file and B's f through another: two declarations of one name, so the first
  // file's TRUSTED comment, which speaks for A's, carries neither in the test.
  const pair = await lemmascriptTrust({
    files: ["src/paired.ts", "src/paired2.ts", "src/paired.test.ts"].map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({
      extract: { "paired.ts": { functions: [proving("one")], externs: [extern("x.f")] }, "paired2.ts": { functions: [proving("two")], externs: [extern("x.f")] }, "paired.test.ts": { functions: [proving("both")], externs: [extern("one"), extern("two"), extern("x.f")] } },
      audit: {
        paired: [...provedAudit("paired", "one", ["propext", "x_f_spec"]), axiom("paired", "x_f")],
        paired2: [...provedAudit("paired2", "two", ["propext", "x_f_spec"]), axiom("paired2", "x_f")],
        "paired.test": [...provedAudit("paired.test", "both", ["propext", "one_spec", "two_spec", "x_f_spec"]), ...["one", "two", "x_f"].map(name => axiom("paired.test", name))],
      },
    }),
  });
  assert.equal(pair.ok, false, pair.text);
  assert.match(pair.text, /^MISSING {4}imported x\.f, which no file this gate checks proves .* {2}\(no source this gate read holds it/m, "the test's x.f reaches two declarations, so no import carries it");

  // Two assumptions on one import line need a TRUSTED comment each, however their Lean names flatten.
  const oneLine = await lemmascriptTrust({
    files: [join(root, "src/oneline.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: { "oneline.ts": { functions: [fn("sum")], externs: [extern("a_b", []), extern("a.b", [])] } }, audit: { oneline: [...provedAudit("oneline", "sum", ["propext", "a_b_spec"]), axiom("oneline", "a_b")] } }),
  });
  assert.equal(oneLine.ok, false, oneLine.text);
  assert.match(oneLine.text, /2 assumptions share the comments above it/, "each import on the line is an assumption of its own");

  // The definition is read with another tsconfig.json than the call, so its contract may name other declarations here.
  const elsewhere = await lemmascriptTrust({
    files: ["other/sq.ts", "src/usesq.ts"].map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: { "sq.ts": { functions: [proving("sq")], externs: [] }, "usesq.ts": { functions: [proving("twice")], externs: [extern("sq")] } }, audit: { sq: provedAudit("sq", "sq"), usesq: [...provedAudit("usesq", "twice", ["propext", "sq_spec"]), axiom("usesq", "sq")] } }),
  });
  assert.equal(elsewhere.ok, false, elsewhere.text);
  assert.match(elsewhere.text, /^MISSING {4}imported sq, which this gate checks in other\/sq\.ts, but lsc reads the two in no one project \(one tsconfig\.json that holds both\), so its contract may name other declarations here/m);

  // Files the tsconfig.json doesn't hold, and files with none: lsc reads each in a project of its own, whose ambient
  // declarations and augmentations may differ, so neither proof covers the other's import.
  const outside = await lemmascriptTrust({
    files: ["lib/inner.ts", "lib/outer.ts"].map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: { "inner.ts": { functions: [proving("inner")], externs: [] }, "outer.ts": { functions: [proving("outer")], externs: [extern("inner")] } }, audit: { inner: provedAudit("inner", "inner"), outer: [...provedAudit("outer", "outer", ["propext", "inner_spec"]), axiom("outer", "inner")] } }),
  });
  assert.equal(outside.ok, false, outside.text);
  assert.match(outside.text, /^MISSING {4}imported inner, which this gate checks in lib\/inner\.ts, but lsc reads the two in no one project/m);
  const loose = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "inner.ts": "//@ ensures \\result >= 0\nexport function inner(x: number): number {\n  return x * x;\n}\n", "inner.def.lean": "", "inner.proof.lean": "",
    "outer.ts": "import { inner } from \"./inner\";\n\n//@ ensures \\result >= 0\nexport function outer(x: number): number {\n  return inner(x);\n}\n", "outer.def.lean": "", "outer.proof.lean": "", "outer.types.lean": "",
  });
  const unconfigured = await lemmascriptTrust({
    files: ["inner.ts", "outer.ts"].map(file => join(loose, file)), root: loose, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: { "inner.ts": { functions: [proving("inner")], externs: [] }, "outer.ts": { functions: [proving("outer")], externs: [extern("inner")] } }, audit: { inner: provedAudit("inner", "inner"), outer: [...provedAudit("outer", "outer", ["propext", "inner_spec"]), axiom("outer", "inner")] } }),
  });
  assert.equal(unconfigured.ok, false, unconfigured.text);
  assert.match(unconfigured.text, /^MISSING {4}imported inner, which this gate checks in inner\.ts, but lsc reads the two in no one project/m);
});

test("LemmaScript: a call into a file the gate doesn't check is UNSOUND whatever comment its import has, naming the file to check; a contract there never hides that the function keeps state; and checking the file proves the import", async t => {
  const core = "import { ext } from \"./ext\";\n\n//@ ensures \\result >= 0\nexport function core(x: number): number {\n  return ext(x);\n}\n";
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    // ext is pure and carries a contract, but the change check reads only the files the unit checks, so it can't tell
    // what ext may change: a call to it is refused until its file is checked too.
    "src/ext.ts": "//@ ensures \\result >= 0\nexport function ext(x: number): number {\n  return x < 0 ? 0 : x;\n}\n",
    "src/ext.def.lean": "", "src/ext.proof.lean": "",
    "src/core.ts": `// TRUSTED: ext gives back a number at least 0, as its own tests show\n${core}`,
    "src/core.def.lean": "", "src/core.proof.lean": "", "src/core.types.lean": "",
    // next counts its calls and carries a contract too: lsc's Lean takes it as a pure function, so next() - next() proves 0,
    // which node falsifies, and no comment makes that true.
    "src/counter.ts": "let n = 0;\n\n//@ ensures \\result >= 1\nexport function next(): number {\n  n = n + 1;\n  return n;\n}\n",
    "src/ctr.ts": "// TRUSTED: next is taken as deterministic and pure\nimport { next } from \"./counter\";\n\n//@ ensures \\result === 0\nexport function diff(): number {\n  return next() - next();\n}\n",
    "src/ctr.def.lean": "", "src/ctr.proof.lean": "", "src/ctr.types.lean": "",
  });
  const x = { params: [{ name: "x", tsType: "number", type: { kind: "int" } }], tsParams: [{ kind: "simple", binds: ["x"] }] };
  // Each function on the line it starts on, as lsc reports it, so the change check reads its body.
  const answers = {
    extract: {
      "core.ts": { functions: [{ ...fn("core"), line: 5 }], externs: [{ ...extern("ext", ["\\result >= 0"]), params: x.params }] },
      "ext.ts": { functions: [{ ...fn("ext"), line: 2, ...x, ensures: ["\\result >= 0"] }], externs: [] },
      "ctr.ts": { functions: [{ ...fn("diff"), line: 5 }], externs: [extern("next", ["\\result >= 1"])] },
    },
    audit: {
      core: [...provedAudit("core", "core", ["propext", "ext_spec"]), record("ext_spec", "«core.types»", "axiom", { axioms: ["ext_spec"] })],
      ext: provedAudit("ext", "ext"),
      ctr: [...provedAudit("ctr", "diff", ["propext", "next_spec"]), record("next_spec", "«ctr.types»", "axiom", { axioms: ["next_spec"] })],
    },
  };
  const gate = (files: string[]) => lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript, run: fakeRun(answers) });
  const unchecked = await gate(["src/core.ts"]);
  assert.equal(unchecked.ok, false, unchecked.text);
  assert.match(unchecked.text, /^UNSOUND {4}src\/core\.ts:6 {2}change: `core` calls `ext\(x\)`, which pdd-kit can't read: .*`ext\(x\)` calls a function of src\/ext\.ts, a file outside the unit's: add src\/ext\.ts to the files the unit and its trust gate check, so pdd-kit reads its body$/m);
  assert.doesNotMatch(unchecked.text, /^UNSOUND .*module state/m, "ext's unproved contract is the import's to carry, not a finding of its own");
  const stateful = await gate(["src/ctr.ts"]);
  assert.equal(stateful.ok, false, stateful.text);
  assert.match(stateful.text, /^UNSOUND {4}src\/ctr\.ts:\d+ {2}module state: `diff` mentions `next`, imported on line 2 from `\.\/counter`, whose `next` in src\/counter\.ts isn't a function of its arguments alone/m, "its contract doesn't hide that next keeps state");
  // ext's file checked too: the unit reads ext's body, and the gate proves the import, so no comment is needed.
  await writeFile(join(root, "src/core.ts"), core);
  const checked = await gate(["src/core.ts", "src/ext.ts"]);
  assert.equal(checked.ok, true, checked.text);
  assert.match(checked.text, /^proven {5}ext {2}imported from src\/ext\.ts, which this gate checks too$/m);
});

test("LemmaScript: an //@ extern stands in only for a package's function: over a function of the repository outside the files the gate checks, it is UNSOUND when the function keeps state, when it changes what it is handed, and when its file can't be read, and the account says lsc assumes each extern pure", async t => {
  const pure = "lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state";
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    // next counts its calls: lsc's opaque for the extern gives the same result each time, so next() - next() proves 0,
    // which node falsifies, and no TRUSTED comment on the extern makes that true.
    "src/counter.ts": "let n = 0;\n\nexport function next(): number {\n  n = n + 1;\n  return n;\n}\n",
    "src/ctr.ts": "import { next } from \"./counter\";\n\n// TRUSTED: next gives back at least 1\n//@ extern next\n//@ ensures \\result >= 1\ndeclare function nextContract(): number;\n\n//@ ensures \\result === 0\nexport function diff(): number {\n  return next() - next();\n}\n",
    "src/ctr.def.lean": "", "src/ctr.proof.lean": "", "src/ctr.types.lean": "",
    // push1 keeps no state, but pushes into the array it is handed, which lsc's Lean leaves as it was: grew proves 0
    // while node returns 1.
    "src/mut.ts": "export function push1(a: number[]): number {\n  a.push(1);\n  return 0;\n}\n",
    "src/grow.ts": "import { push1 } from \"./mut\";\n\n// TRUSTED: push1 gives back 0\n//@ extern push1\n//@ ensures \\result === 0\ndeclare function push1Contract(a: number[]): number;\n\n//@ ensures \\result === 0\nexport function grew(a: number[]): number {\n  const n = a.length;\n  push1(a);\n  return a.length - n;\n}\n",
    "src/grow.def.lean": "", "src/grow.proof.lean": "", "src/grow.types.lean": "",
    // half's file doesn't parse, so whether half keeps state can't be read.
    "src/broken.ts": "export function half(x: number): number {\n  return x / 2;\n",
    "src/halve.ts": "import { half } from \"./broken\";\n\n// TRUSTED: half gives back half of x\n//@ extern half\n//@ ensures \\result === x / 2\ndeclare function halfContract(x: number): number;\n\n//@ ensures \\result === x / 2\nexport function halve(x: number): number {\n  return half(x);\n}\n",
    "src/halve.def.lean": "", "src/halve.proof.lean": "", "src/halve.types.lean": "",
  });
  const answers = {
    extract: {
      "ctr.ts": { functions: [{ ...fn("diff"), line: 9 }], externs: [extern("next", ["\\result >= 1"])] },
      "grow.ts": { functions: [{ ...fn("grew"), line: 9 }], externs: [extern("push1", ["\\result === 0"])] },
      "halve.ts": { functions: [{ ...fn("halve"), line: 9 }], externs: [extern("half", ["\\result === x / 2"])] },
    },
    audit: Object.fromEntries([["ctr", "diff", "next"], ["grow", "grew", "push1"], ["halve", "halve", "half"]].map(([file, name, used]) => [file, [...provedAudit(file!, name!, ["propext", `${used}_spec`]), record(`${used}_spec`, `«${file}.types»`, "axiom", { axioms: [`${used}_spec`] })]])),
  };
  const gate = (file: string) => lemmascriptTrust({ files: [join(root, file)], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript, run: fakeRun(answers) });
  const stateful = await gate("src/ctr.ts");
  assert.equal(stateful.ok, false, stateful.text);
  assert.match(stateful.text, /^UNSOUND {4}src\/ctr\.ts:9 {2}module state: `diff` mentions `next`, imported on line 1 from `\.\/counter`, which an `\/\/@ extern` line names, whose `next` in src\/counter\.ts isn't a function of its arguments alone/m);
  assert.ok(stateful.text.includes(`justified  //@ extern next (lsc's opaque next, whose contract is the axiom next_spec; ${pure})  src/ctr.ts:6`), stateful.text);
  const grows = await gate("src/grow.ts");
  assert.equal(grows.ok, false, grows.text);
  assert.match(grows.text, /^UNSOUND {4}src\/grow\.ts:11 {2}change: `grew` calls `push1\(a\)`, .*which its `\/\/@ extern` line doesn't vouch for: .*add src\/mut\.ts to the files the unit and its trust gate check/m);
  assert.doesNotMatch(grows.text, /^UNSOUND .*module state/m, "push1 keeps no state of its own");
  const unread = await gate("src/halve.ts");
  assert.equal(unread.ok, false, unread.text);
  assert.match(unread.text, /^UNSOUND {4}src\/halve\.ts:9 {2}module state: `halve` mentions `half`, imported on line 1 from `\.\/broken`, which an `\/\/@ extern` line names, whose src\/broken\.ts the TypeScript grammar can't read whole/m);
});

test("LemmaScript: an import of a checked file's function is proved only when lsc's two reports show the definition and the call take the same Lean types, argument by argument, and give the same result", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/price.ts": "import { bump } from \"./bump\";\n\nexport function total(x: number): number {\n  return bump(x);\n}\n",
    "src/price.def.lean": "", "src/price.proof.lean": "", "src/price.types.lean": "",
    "src/bump.ts": "//@ ensures \\result >= x\nexport function bump(x: number): number {\n  return x + 1;\n}\n",
    "src/bump.def.lean": "", "src/bump.proof.lean": "",
  });
  const audit = {
    price: [...provedAudit("price", "total", ["propext", "bump_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] })],
    bump: provedAudit("bump", "bump"),
  };
  const simple = (...names: string[]) => names.map(name => ({ kind: "simple", binds: [name] }));
  const arg = (name: string, type: object | undefined) => ({ name, tsType: "number", ...type === undefined ? {} : { type } });
  const int = { kind: "int" };
  const nat = { kind: "nat" };
  /** The gate on price.ts and bump.ts, lsc reporting `bump` as `definition` in bump.ts and as `call` where price.ts imports it, and the types each file's Lean declares. */
  const importing = (definition: object, call: object, types: { there?: object[]; here?: object[] } = {}) => lemmascriptTrust({
    files: [join(root, "src/price.ts"), join(root, "src/bump.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ audit, extract: {
      "price.ts": { functions: [fn("total")], externs: [{ ...extern("bump", ["\\result >= 0"]), ...call }], typeDecls: types.here ?? [] },
      "bump.ts": { functions: [{ ...fn("bump"), ensures: ["\\result >= 0"], ...definition }], externs: [], typeDecls: types.there ?? [] },
    } }),
  });
  const refused = (result: { ok: boolean; text: string }, why: RegExp) => {
    assert.equal(result.ok, false, result.text);
    assert.match(result.text, new RegExp(`^IMPORT {5}src/price\\.ts:1 {2}imports bump from src/bump\\.ts, ${why.source}`, "m"));
    assert.doesNotMatch(result.text, /^proven {5}bump {2}imported/m);
  };
  const agrees = { params: [arg("x", int)], tsParams: simple("x") };

  // The same Lean types by place, whatever the call's signature names its parameters: proved.
  const same = await importing(agrees, { params: [arg("n", int)] });
  assert.equal(same.ok, true, same.text);
  assert.match(same.text, /^proven {5}bump {2}imported from src\/bump\.ts, which this gate checks too$/m);
  // lsc resolves the contract's names in price.ts's Lean, where the call's parameters are its own and every other name is
  // price.ts's own function, constant, type or import: a contract naming one is an assumption there, whatever bump.ts proves.
  const contract = (clause: string, call = "x") => importing({ ...agrees, ensures: [clause] }, { params: [arg(call, int)], ensures: [clause] });
  for (const clause of ["\\result >= x && forall(k: nat, 0 <= k && k < x ==> k <= \\result)", "\\result === ({ size: x, ok: x > 0 ? true : null }).size", "x in \\result && 'helper' !== \"x\" && x !== undefined"]) {
    const own = await contract(clause);
    assert.match(own.text, /^proven {5}bump {2}imported from src\/bump\.ts, which this gate checks too$/m, `${clause}\n${own.text}`);
  }
  for (const [clause, names] of [["\\result === helper(x)", "`helper`"], ["\\result >= LIMIT || Math.max(x, 0) > 1", "`LIMIT`, `Math.max`"], ["\\result >= y.size() && forall(y, y.size() >= 0)", "`y.size`"], ["forall(k: Width, k <= \\result)", "the type `Width`"], ["forall(k: bump, k >= x)", "the type `bump`"], ["\\result === ({ size: x > 0 ? LIMIT : 0 }).size", "`LIMIT`"], ["forall(x, x >= 0) && x <= \\result", "`x`"], ["\\result === { x }.x && new Set<P>() !== null", "`new`"]] as const) {
    const foreign = await contract(clause, clause.startsWith("forall(x") ? "n" : "x");
    assert.equal(foreign.ok, false, foreign.text);
    assert.match(foreign.text, new RegExp(`^MISSING {4}imported bump, which this gate checks in src/bump\\.ts, but its contract names ${names}, which lsc resolves in this file's Lean against this file's own functions, types and imports, and this file doesn't import it from where src/bump\\.ts takes it, so the contract may say something else here than what was proved there \\(lsc's opaque bump`, "m"), clause);
  }
  // The definition's parameter under another name in the call: the contract's x is whatever price.ts's Lean names x.
  assert.match((await contract("\\result >= x", "n")).text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `x`, /m);
  // The other way round, as an overload's labels can be: the call's parameter is input, the definition's value, so the
  // contract's input is a parameter in price.ts's Lean but whatever bump.ts names input where it was proved.
  const relabeled = await importing({ params: [arg("value", int)], tsParams: simple("value"), ensures: ["\\result >= input"] }, { params: [arg("input", int)], ensures: ["\\result >= input"] });
  assert.match(relabeled.text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `input`, /m);
  assert.match((await contract("\\result >= x # 1")).text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract holds text lsc's spec language doesn't, so what it names here can't be read /m);
  // A //@ type line on a parameter (not on a local of the same function): the definition takes Nat, the call Int, and the
  // axiom over every Int can prove anything (upstream LemmaScript#469).
  refused(await importing({ ...agrees, typeAnnotations: [{ name: "x", type: "nat" }, { name: "i", type: "nat" }] }, { params: [arg("n", int)] }),
    /where \/\/@ type gives its parameter x the type nat: lsc's opaque bump here takes the types the call declares, .* Drop the \/\/@ type line and state the bound as a \/\/@ requires, or don't import the function$/);
  // As lsc reports it without the line: Nat against Int at the same place, under another name.
  refused(await importing({ params: [arg("x", nat)], tsParams: simple("x") }, { params: [arg("n", int)] }),
    /where its parameter x \(argument 1\) is \{"kind":"nat"\}, not \{"kind":"int"\} as here, of another shape: .* Declare the function's parameters and result alike in both files, with no destructured parameter and no alias lsc types otherwise, or don't import the function$/);
  refused(await importing(agrees, { params: [arg("x", int), arg("y", int)] }), /which takes 1 argument there, not 2 arguments as here: /);
  refused(await importing({ ...agrees, returnTy: nat }, { params: [arg("x", int)] }), /where its result is \{"kind":"nat"\}, not \{"kind":"int"\} as here, of another shape: /);
  // A destructured argument binds names the call's signature doesn't have, so it can't be compared.
  refused(await importing({ params: [arg("a", int), arg("b", int)], tsParams: [{ kind: "object", binds: ["a", "b"] }] }, { params: [{ name: "__0", tsType: "P", type: { kind: "user", name: "P" } }] }),
    /whose argument 1 is destructured \(a, b\), which the gate can't compare with the call's: take it whole and read its fields in the body: /);
  // What a report doesn't give can't be compared, so it isn't proved: an older lsc's untyped parameters and result, no list of the definition's arguments.
  refused(await importing({ params: [arg("x", undefined)], tsParams: simple("x") }, { params: [arg("n", undefined)] }), /whose parameter x \(argument 1\) lsc's report gives no Lean type on both sides, so the gate can't compare it: /);
  refused(await importing({ ...agrees, returnTy: undefined }, { params: [arg("n", int)] }), /whose result lsc's report gives no Lean type on both sides, so the gate can't compare it: /);
  refused(await importing({ params: [arg("x", int)], tsParams: undefined }, { params: [arg("n", int)] }), /whose arguments lsc's report doesn't list for both the definition and the call, so the gate can't compare them: /);
  // A record type by its name: the same only where both files' Lean declare it alike, which an alias lsc types otherwise
  // (//@ type nat on it) or a record of the importing file's own can make otherwise.
  const record_ = (field: object) => ({ name: "P", kind: "record", fields: [{ name: "a", tsType: "number", type: field }] });
  const userP = { params: [arg("p", { kind: "user", name: "P" })], tsParams: simple("p") };
  const callP = { params: [arg("q", { kind: "user", name: "P" })] };
  assert.equal((await importing(userP, callP, { there: [record_(int)], here: [record_(int)] })).ok, true, "one record, declared alike in both files");
  refused(await importing(userP, callP, { there: [record_(nat)], here: [record_(int)] }), /where its parameter p \(argument 1\) is \{"kind":"user","name":"P"\}, not \{"kind":"user","name":"P"\} as here, whose P the two files' Lean declares otherwise: /);
  refused(await importing(userP, callP, { there: [record_(int)] }), /where its parameter p \(argument 1\) is .*, whose declaration of P lsc's report doesn't give in both files: /);
  // Declarations that share others are compared once each: forty records, each holding the next twice, compare at once.
  const chain = (leaf: object) => Array.from({ length: 41 }, (_, k) => ({ name: `D${k}`, kind: "record", fields: k === 40 ? [{ name: "v", tsType: "number", type: leaf }] : [{ name: "l", type: { kind: "user", name: `D${k + 1}` } }, { name: "r", type: { kind: "user", name: `D${k + 1}` } }] }));
  const deep = { params: [arg("d", { kind: "user", name: "D0" })], tsParams: simple("d") };
  assert.equal((await importing(deep, { params: [arg("d", { kind: "user", name: "D0" })] }, { there: chain(int), here: chain(int) })).ok, true, "a shared declaration is walked once");
  refused(await importing(deep, { params: [arg("d", { kind: "user", name: "D0" })] }, { there: chain(nat), here: chain(int) }), /where its parameter d \(argument 1\) is .*, whose D0 the two files' Lean declares otherwise: /);

  // A declaration taken as the same while a cycle through it is walked is forgotten when the walk finds a difference:
  // P holds a Q, which holds a P, and P's own n differs, so Q, which holds that P, differs too, for every import of it.
  const cyclic = (n: object) => [{ name: "P", kind: "record", fields: [{ name: "q", type: { kind: "user", name: "Q" } }, { name: "n", type: n }] }, { name: "Q", kind: "record", fields: [{ name: "p", type: { kind: "user", name: "P" } }] }];
  const twice = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/price.ts": "import { again, bump } from \"./bump\";\n\nexport function total(x: number): number {\n  return bump(x) + again(x);\n}\n",
    "src/price.def.lean": "", "src/price.proof.lean": "", "src/price.types.lean": "",
    "src/bump.ts": "export function bump(x: number): number {\n  return x;\n}\nexport function again(x: number): number {\n  return x;\n}\n",
    "src/bump.def.lean": "", "src/bump.proof.lean": "",
  });
  const both = await lemmascriptTrust({
    files: [join(twice, "src/price.ts"), join(twice, "src/bump.ts")], root: twice, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ extract: {
      "price.ts": { functions: [fn("total")], externs: [{ ...extern("bump", []), params: [arg("p", { kind: "user", name: "P" })] }, { ...extern("again", []), params: [arg("q", { kind: "user", name: "Q" })] }], typeDecls: cyclic(int) },
      "bump.ts": { functions: [{ ...fn("bump"), params: [arg("p", { kind: "user", name: "P" })], tsParams: simple("p") }, { ...fn("again"), params: [arg("q", { kind: "user", name: "Q" })], tsParams: simple("q") }], externs: [], typeDecls: cyclic(nat) },
    }, audit: { price: [...provedAudit("price", "total", ["propext", "bump_spec", "again_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] }), record("again_spec", "«price.types»", "axiom", { axioms: ["again_spec"] })], bump: [...provedAudit("bump", "bump"), ...provedAudit("bump", "again")] } }),
  });
  assert.match(both.text, /^IMPORT {5}src\/price\.ts:1 {2}imports bump from src\/bump\.ts, where its parameter p \(argument 1\) is .*, whose P the two files' Lean declares otherwise: /m);
  assert.match(both.text, /^IMPORT {5}src\/price\.ts:1 {2}imports again from src\/bump\.ts, where its parameter q \(argument 1\) is .*, whose (?:P|Q) the two files' Lean declares otherwise: /m);
  assert.doesNotMatch(both.text, /^proven {5}again {2}imported/m);

  // A checked file that only assumes the function (an //@ extern there) proves nothing: the import needs its own TRUSTED comment.
  const assumed = await lemmascriptTrust({
    files: [join(root, "src/price.ts"), join(root, "src/bump.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
    run: fakeRun({ audit, extract: { "price.ts": { functions: [fn("total")], externs: [{ ...extern("bump", ["\\result >= x"]), params: [arg("n", int)] }] }, "bump.ts": { functions: [], externs: [{ ...extern("bump", ["\\result >= x"]), params: [arg("n", int)] }] } } }),
  });
  assert.equal(assumed.ok, false, assumed.text);
  assert.match(assumed.text, /^MISSING {4}imported bump, which no file this gate checks proves \(lsc's opaque bump, whose contract is the axiom bump_spec; lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state\) {2}src\/price\.ts:1 /m);
  assert.doesNotMatch(assumed.text, /^proven {5}bump {2}imported/m);
});

test("LemmaScript: an imported function's contract that names a helper is proved where it is imported only when that file imports the very helper the contract names, since lsc resolves the name in that file's Lean", async t => {
  // bump.ts proves bump against its helper, which returns x + 1, and lsc copies the clause's text into price.ts's Lean,
  // where helper is whatever price.ts's Lean names helper.
  const bump = "export function helper(x: number): number {\n  return x + 1;\n}\n\n//@ ensures \\result === helper(x)\nexport function bump(x: number): number {\n  return x + 1;\n}\n";
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/price.def.lean": "", "src/price.proof.lean": "", "src/price.types.lean": "",
    "src/bump.ts": bump, "src/bump.def.lean": "", "src/bump.proof.lean": "",
    "src/other.ts": "export function helper(x: number): number {\n  return 0;\n}\n",
  });
  const x = { params: [{ name: "x", tsType: "number", type: { kind: "int" } }] };
  const defined = (name: string, ensures: string[] = []) => ({ ...fn(name), ...x, tsParams: [{ kind: "simple", binds: ["x"] }], ensures });
  const gate = async (price: string, priceExtract: object) => {
    await writeFile(join(root, "src/price.ts"), price);
    return lemmascriptTrust({
      files: [join(root, "src/price.ts"), join(root, "src/bump.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
      run: fakeRun({
        extract: { "price.ts": priceExtract, "bump.ts": { functions: [defined("helper"), defined("bump", ["\\result === helper(x)"])], externs: [] } },
        audit: {
          price: [...provedAudit("price", "helper"), ...provedAudit("price", "total", ["propext", "bump_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] })],
          bump: [...provedAudit("bump", "helper"), ...provedAudit("bump", "bump")],
        },
      }),
    });
  };
  const bumpHere = { ...extern("bump", ["\\result === helper(x)"]), ...x };
  const helperHere = { ...extern("helper", []), ...x };

  // price.ts's own helper, which returns 0: the same clause text says bump x = 0 here, which bump.ts's proof never covered.
  const ownHelper = "import { bump } from \"./bump\";\n\nexport function helper(x: number): number {\n  return 0;\n}\n\nexport function total(x: number): number {\n  return bump(x);\n}\n";
  const named = await gate(ownHelper, { functions: [defined("helper"), defined("total")], externs: [bumpHere] });
  assert.equal(named.ok, false, named.text);
  assert.doesNotMatch(named.text, /^proven {5}bump {2}imported/m);
  assert.match(named.text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `helper`, which lsc resolves in this file's Lean against this file's own functions, types and imports, and this file doesn't import it from where src\/bump\.ts takes it, so the contract may say something else here than what was proved there \(lsc's opaque bump, whose contract is the axiom bump_spec; lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state\) {2}src\/price\.ts:1 /m);
  const said = await gate(`// TRUSTED: price.ts's helper is not bump.ts's, and the axiom is taken as it reads here\n${ownHelper}`, { functions: [defined("helper"), defined("total")], externs: [bumpHere] });
  assert.equal(said.ok, true, said.text);
  assert.match(said.text, /^justified {2}imported bump, .* {2}src\/price\.ts:2 {2}\/\/ TRUSTED: price\.ts's helper is not bump\.ts's/m);

  // A helper of the same name imported from another file: lsc's helper here is that file's.
  const otherHelper = "import { bump } from \"./bump\";\nimport { helper } from \"./other\";\n\nexport function total(x: number): number {\n  return bump(x) + helper(x);\n}\n";
  const elsewhere = await gate(otherHelper, { functions: [defined("total")], externs: [bumpHere, helperHere] });
  assert.match(elsewhere.text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `helper`, /m);

  // bump.ts's own helper, imported here too: lsc's helper here is an extern of that declaration, which this gate proves
  // apart, so the axiom says what bump.ts proves.
  const sameHelper = "import { bump, helper } from \"./bump\";\n\nexport function total(x: number): number {\n  return bump(x) + helper(x);\n}\n";
  const tied = await gate(sameHelper, { functions: [defined("total")], externs: [bumpHere, helperHere] });
  assert.equal(tied.ok, true, tied.text);
  assert.match(tied.text, /^proven {5}bump {2}imported from src\/bump\.ts, which this gate checks too$/m);
  assert.match(tied.text, /^proven {5}helper {2}imported from src\/bump\.ts, which this gate checks too$/m);
});

test("LemmaScript: an //@ extern of either file never stands for the helper an imported function's contract names, even under the helper's name", async t => {
  // bump.ts proves bump(x) is other.ts's helper(x), x + 1. price.ts declares a helper of its own, assumed by //@ extern
  // to return 0, and lsc's Lean there reads bump's copied clause with that extern: bump x = 0, though bump(5) is 6.
  const local = "import { bump } from \"./bump\";\n\n// TRUSTED: price.ts's own helper returns 0\n//@ extern helper\n//@ ensures \\result === 0\nexport function helper(x: number): number {\n  return 0;\n}\n\nexport function total(x: number): number {\n  return bump(x) + helper(x);\n}\n";
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/price.def.lean": "", "src/price.proof.lean": "", "src/price.types.lean": "",
    "src/other.ts": "export function helper(x: number): number {\n  return x + 1;\n}\n",
    "src/bump.ts": "import { helper } from \"./other\";\n\n//@ ensures \\result === helper(x)\nexport function bump(x: number): number {\n  return helper(x);\n}\n",
    "src/bump.def.lean": "", "src/bump.proof.lean": "", "src/bump.types.lean": "",
  });
  const x = { params: [{ name: "x", tsType: "number", type: { kind: "int" } }] };
  const gate = async (price: string, helperHere: object, bump?: string) => {
    await writeFile(join(root, "src/price.ts"), price);
    if (bump !== undefined) await writeFile(join(root, "src/bump.ts"), bump);
    return lemmascriptTrust({
      files: [join(root, "src/price.ts"), join(root, "src/bump.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
      run: fakeRun({
        extract: {
          "price.ts": { functions: [fn("total")], externs: [helperHere, { ...extern("bump", ["\\result === helper(x)"]), ...x }] },
          "bump.ts": { functions: [{ ...fn("bump"), ...x, tsParams: [{ kind: "simple", binds: ["x"] }], ensures: ["\\result === helper(x)"] }], externs: [{ ...extern("helper", []), ...x }] },
        },
        audit: {
          price: [...provedAudit("price", "total", ["propext", "bump_spec", "helper_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] }), record("helper_spec", "«price.types»", "axiom", { axioms: ["helper_spec"] })],
          bump: provedAudit("bump", "bump"),
        },
      }),
    });
  };
  const hijacked = await gate(local, { ...extern("helper", ["\\result === 0"]), ...x });
  assert.doesNotMatch(hijacked.text, /^proven {5}bump {2}imported/m, "price.ts's helper is its own //@ extern, not the helper bump.ts's proof covers");
  assert.match(hijacked.text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `helper`, /m);
  // price.ts imports other.ts's helper itself: lsc's helper there is the very function bump.ts's proof read, so bump is proved.
  const importsHelper = "import { bump } from \"./bump\";\nimport { helper } from \"./other\";\n\nexport function total(x: number): number {\n  return bump(x) + helper(x);\n}\n";
  const shared = await gate(importsHelper, { ...extern("helper", []), ...x });
  assert.match(shared.text, /^proven {5}bump {2}imported from src\/bump\.ts, which this gate checks too$/m);
  // bump.ts takes helper by an //@ extern of its own, which lsc reads before the import there: its proof rests on that
  // extern's contract, not on what price.ts's Lean calls helper.
  const assumedThere = await gate(importsHelper, { ...extern("helper", []), ...x }, "import { helper } from \"./other\";\n\n// TRUSTED: other.ts's helper adds one\n//@ extern helper\n//@ ensures \\result === x + 1\ndeclare function helperContract(x: number): number;\n\n//@ ensures \\result === helper(x)\nexport function bump(x: number): number {\n  return helper(x);\n}\n");
  assert.doesNotMatch(assumedThere.text, /^proven {5}bump {2}imported/m);
  assert.match(assumedThere.text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `helper`, /m);
});

test("LemmaScript: a call x.m(…) in an imported function's contract is proved only when neither file's Lean takes x.m as an extern, or both take it from one declaration, since lsc looks such a call up as an extern before it reads x", async t => {
  // bump.ts proves its result is its parameter s trimmed, by String's trim. price.ts calls other.ts's trim through a
  // namespace it names s, so lsc's Lean there takes s.trim as that extern, and the copied clause's s.trim() with it.
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/price.def.lean": "", "src/price.proof.lean": "", "src/price.types.lean": "",
    "src/bump.ts": "//@ ensures \\result === s.trim()\nexport function bump(s: string): string {\n  return s.trim();\n}\n",
    "src/bump.def.lean": "", "src/bump.proof.lean": "",
    "src/other.ts": "export function trim(t: string): string {\n  return \"\";\n}\n",
  });
  const text = { params: [{ name: "s", tsType: "string", type: { kind: "string" } }], returnTy: { kind: "string" } };
  const gate = async (price: string, externs: object[], clause: string) => {
    await writeFile(join(root, "src/price.ts"), price);
    return lemmascriptTrust({
      files: [join(root, "src/price.ts"), join(root, "src/bump.ts")], root, auditProgram: "PddKitAudit.lean", typescript: checkoutTypeScript,
      run: fakeRun({
        extract: { "price.ts": { functions: [fn("total")], externs }, "bump.ts": { functions: [{ ...fn("bump"), ...text, tsParams: [{ kind: "simple", binds: ["s"] }], ensures: [clause] }], externs: [] } },
        audit: { price: [...provedAudit("price", "total", ["propext", "bump_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] })], bump: provedAudit("bump", "bump") },
      }),
    });
  };
  // lsc's spec parser drops a group's parentheses, so (s).trim() and (s.trim)() are the same call s.trim(…) to it.
  for (const clause of ["\\result === s.trim()", "\\result === (s).trim()", "\\result === (s.trim)()"]) {
    const bumpHere = { ...extern("bump", [clause]), ...text };
    const plain = await gate("import { bump } from \"./bump\";\n\nexport function total(t: string): string {\n  return bump(t);\n}\n", [bumpHere], clause);
    assert.match(plain.text, /^proven {5}bump {2}imported from src\/bump\.ts, which this gate checks too$/m, `${clause}: neither file's Lean has an extern s.trim, so it is String's trim on the parameter in both`);
    const namespaced = await gate("import { bump } from \"./bump\";\nimport * as s from \"./other\";\n\nexport function total(t: string): string {\n  return bump(s.trim(t));\n}\n", [bumpHere, { ...extern("s.trim", []), ...text }], clause);
    assert.doesNotMatch(namespaced.text, /^proven {5}bump {2}imported/m, clause);
    assert.match(namespaced.text, /^MISSING {4}imported bump, which this gate checks in src\/bump\.ts, but its contract names `s\.trim`, /m, clause);
  }
});

test("LemmaScript: a file named through a link in the project has its //@ verify copy written beside the link, and a file named twice, by the link and by where it leads, is refused", { skip: process.platform === "win32" && "a link to a file needs privileges on Windows" }, async t => {
  const root = await project(t, { "package.json": "{}\n", "lakefile.lean": "", "src/a.def.lean": "", "src/a.proof.lean": "" });
  const outside = temporary("pdd-kit-trust-gate-outside-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, "a.ts"), "//@ verify\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n");
  await symlink(join(outside, "a.ts"), join(root, "src", "a.ts"), "file");
  const fake = fakeRun({ extract: { "a.ts": { functions: [fn("checked")], externs: [] }, "noverify.ts": { functions: [fn("checked")], externs: [] } }, audit: { a: provedAudit("a", "checked") } });
  const copies: { copy: string; outside: string[] }[] = [];
  const run: Run = async (argv, cwd, env) => {
    const [tool, , file] = asLsc(argv);
    if (tool === "lsc" && /(^|[\\/])\.pdd-kit-noverify-[0-9a-f]{16}\.ts$/.test(file ?? "")) copies.push({ copy: file!, outside: await readdir(outside) });
    return fake(argv, cwd, env);
  };
  await lemmascriptTrust({ files: [join(root, "src", "a.ts")], root, auditProgram: "PddKitAudit.lean", run });
  assert.equal(copies.length, 1, "lsc is asked about one copy without //@ verify");
  assert.equal(dirname(copies[0]!.copy), join(root, "src"), "the copy sits beside the name the file was given");
  assert.deepEqual(copies[0]!.outside, ["a.ts"], "and nothing is written in the folder the link leads to");
  const twice = await lemmascriptTrust({ files: [join(root, "src", "a.ts"), join(outside, "a.ts")], root, auditProgram: "PddKitAudit.lean", run });
  assert.equal(twice.ok, false, twice.text);
  assert.match(twice.text, /^PROBLEM {4}src\/a\.ts is named twice, as .* and .*: name each file once, since each name is read as a module of its own$/m, twice.text);
});

test("LemmaScript: a //@ verify file whose folder is reached through a link in the project gets no copy, which the link would put where it leads", { skip: needsLinks }, async t => {
  const root = await project(t, { "package.json": "{}\n", "lakefile.lean": "" });
  const outside = temporary("pdd-kit-trust-gate-outside-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, "a.ts"), "//@ verify\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n");
  for (const lean of ["a.def.lean", "a.spec.lean", "a.proof.lean"]) await writeFile(join(outside, lean), "");
  await symlink(outside, join(root, "src"), process.platform === "win32" ? "junction" : "dir");
  const fake = fakeRun({ extract: { "a.ts": { functions: [fn("checked")], externs: [] }, "noverify.ts": { functions: [fn("checked")], externs: [] } }, audit: { a: provedAudit("a", "checked") } });
  const copies: string[][] = [];
  const run: Run = async (argv, cwd, env) => {
    const [tool, , file] = asLsc(argv);
    if (tool === "lsc" && /(^|[\\/])\.pdd-kit-noverify-[0-9a-f]{16}\.ts$/.test(file ?? "")) copies.push(await readdir(outside));
    return fake(argv, cwd, env);
  };
  const result = await lemmascriptTrust({ files: [join(root, "src", "a.ts")], root, auditProgram: "PddKitAudit.lean", run });
  assert.equal(result.ok, false, result.text);
  assert.match(result.text, /^PROBLEM {4}src\/a\.ts has \/\/@ verify, and its copy without it can't be written beside it \(src\/\.pdd-kit-noverify-[0-9a-f]{16}\.ts is reached through the symbolic link src\), so what it leaves out can't be read$/m, result.text);
  assert.deepEqual(copies, [], "lsc is asked about no copy, which would be in the folder the link leads to");
  assert.deepEqual((await readdir(outside)).sort(), ["a.def.lean", "a.proof.lean", "a.spec.lean", "a.ts"]);
});

test("LemmaScript: a refuted SPOT's test file whose folder is reached through a link in the project gets no scratch files, which the link would put where it leads", { skip: needsTypeScript || needsLinks }, async t => {
  const spots = [
    "import { clamp } from \"./clamp\";", "//@ lean-module clampspots", "",
    "// pdd_spot: inside", "//@ ensures \\result === 5", "export function inside(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: inside", "//@ skip", "//@ ensures \\result === 6", "export function refuted(): number {", "  return clamp(5, 0, 10);", "}", "",
  ].join("\n");
  const root = await project(t, { "package.json": "{}\n", "lakefile.lean": "" });
  const outside = temporary("pdd-kit-trust-gate-outside-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  const placed = {
    "clamp.ts": "export function clamp(x: number, lo: number, hi: number): number { return x; }\n", "clamp.def.lean": "", "clamp.proof.lean": "",
    "clamp.test.ts": spots, "clamp.test.def.lean": "", "clampspots.spec.lean": "import «clampspots.types»\n",
    "clampspots.proof.lean": "import «clampspots.def»\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n",
  };
  for (const [name, text] of Object.entries(placed)) await writeFile(join(outside, name), text);
  await symlink(outside, join(root, "src"), process.platform === "win32" ? "junction" : "dir");
  const files = ["src/clamp.ts", "src/clamp.test.ts"];
  const answers = { extract: { "clamp.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] }, "clamp.ts": { functions: [fn("clamp")], externs: [] } }, audit: { "clamp.test": provedAudit("clamp.test", "inside"), clamp: provedAudit("clamp", "clamp") }, files };
  const runs: string[][] = [];
  const result = await lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: typescript!, run: (argv, cwd, env) => { runs.push(asLsc(argv)); return fakeRun(answers)(argv, cwd, env); } });
  assert.equal(result.ok, false, result.text);
  assert.match(result.text, /^PROBLEM {4}the refuted SPOTs of src\/clamp\.test\.ts can't be checked: its scratch files can't be written beside it: src\/pdd-kit-refute-\d+-[0-9a-f]{12}\.ts is reached through the symbolic link src$/m, result.text);
  assert.deepEqual(runs.filter(argv => argv[0] === "lsc" && argv[1] === "gen"), [], "lsc writes nothing there either");
  assert.deepEqual((await readdir(outside)).sort(), Object.keys(placed).sort(), "nothing is written in the folder the link leads to");
});

test("LemmaScript: a file named through a link to a folder inside the project is read where it really is, so its account is the one it has as created", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "lib/a.ts": "//@ verify\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n",
    "lib/a.def.lean": "", "lib/a.spec.lean": "", "lib/a.proof.lean": "",
  });
  await symlink(join(root, "lib"), join(root, "alias"), process.platform === "win32" ? "junction" : "dir");
  const fake = fakeRun({ extract: { "a.ts": { functions: [fn("checked")], externs: [] }, "noverify.ts": { functions: [fn("checked")], externs: [] } }, audit: { a: provedAudit("a", "checked") } });
  const account = async (file: string) => {
    const read: string[] = [];
    const run: Run = async (argv, cwd, env) => {
      // The file each lsc run reads is its last argument: extract and gen, and the soundness checks' info --typed.
      const [tool, ...rest] = asLsc(argv);
      const path = rest.at(-1);
      if (tool === "lsc" && path?.endsWith(".ts")) read.push(relative(root, dirname(path)));
      return fake(argv, cwd, env);
    };
    return { ...await lemmascriptTrust({ files: [file], root, auditProgram: "PddKitAudit.lean", run }), read };
  };
  const created = await account(join(root, "lib", "a.ts"));
  assert.equal(created.ok, true, created.text);
  const aliased = await account(join(root, "alias", "a.ts"));
  assert.deepEqual(aliased.read, created.read, "lsc reads the file, and its //@ verify copy, in lib, as created");
  assert.deepEqual([...new Set(aliased.read)], ["lib"]);
  assert.equal(aliased.text, created.text);
  // Two names of one file are still refused, never read as one, however its folder is named.
  const both = await lemmascriptTrust({ files: [join(root, "alias", "a.ts"), join(root, "lib", "a.ts")], root, auditProgram: "PddKitAudit.lean", run: fake });
  assert.equal(both.ok, false, both.text);
  assert.match(both.text, /^PROBLEM {4}\S+ is named twice, as .* and .*: name each file once, since each name is read as a module of its own$/m, both.text);
});

test("LemmaScript: a file that is itself a link inside the project keeps its own name, so a file that isn't a test, linked to one, still may not carry //@ skip", { skip: process.platform === "win32" && "a link to a file needs privileges on Windows" }, async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/unit.test.ts": "//@ skip\n//@ ensures \\result === 0\nexport function skipped(x: number): number {\n  return x + 1;\n}\n\n//@ ensures \\result >= x\nexport function checked(x: number): number {\n  return x + 1;\n}\n",
    "src/prod.def.lean": "", "src/prod.spec.lean": "", "src/prod.proof.lean": "",
  });
  await symlink(join(root, "src", "unit.test.ts"), join(root, "src", "prod.ts"), "file");
  const result = await lemmascriptTrust({
    files: [join(root, "src", "prod.ts")], root, auditProgram: "PddKitAudit.lean",
    run: fakeRun({ extract: { "prod.ts": { functions: [fn("checked")], externs: [] } }, audit: { prod: provedAudit("prod", "checked") } }),
  });
  assert.equal(result.ok, false, result.text);
  assert.match(result.text, /^SKIP {7}\S+:1 {2}\/\/@ skip leaves skipped out of what lsc verifies/m, result.text);
});

test("LemmaScript: mutate's check step reads a test file named through a link to a folder inside the project where it really is, as the trust gate does", { skip: needsTypeScript }, async t => {
  const spots = [
    "import { clamp } from \"./clamp\";", "//@ lean-module clampspots", "",
    "// pdd_spot: inside", "//@ ensures \\result === 5", "export function inside(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: inside", "//@ skip", "//@ ensures \\result === 6", "export function refuted(): number {", "  return clamp(5, 0, 10);", "}", "",
  ].join("\n");
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "lib/clamp.ts": "export function clamp(x: number, lo: number, hi: number): number { return x; }\n", "lib/clamp.def.lean": "", "lib/clamp.proof.lean": "",
    "lib/clamp.test.ts": spots, "lib/clamp.test.def.lean": "", "lib/clampspots.spec.lean": "import «clampspots.types»\n",
    "lib/clampspots.proof.lean": "import «clampspots.def»\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n",
  });
  await symlink(join(root, "lib"), join(root, "alias"), process.platform === "win32" ? "junction" : "dir");
  const answers = { extract: { "clamp.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] }, "clamp.ts": { functions: [fn("clamp")], externs: [] } }, audit: { "clamp.test": provedAudit("clamp.test", "inside"), clamp: provedAudit("clamp", "clamp") }, files: ["lib/clamp.ts", "lib/clamp.test.ts"] };
  const step = async (file: string) => {
    const generated: string[] = [];
    const result = await refuteSpots({ files: [join(root, file)], root, typescript: typescript!, run: (argv, cwd, env) => { const read = asLsc(argv); if (read[0] === "lsc" && read[1] === "gen") generated.push(relative(root, dirname(read[3]!))); return fakeRun(answers)(argv, cwd, env); } });
    return { ...result, generated };
  };
  const created = await step("lib/clamp.test.ts");
  assert.equal(created.outcome, "refuted", created.lines.join("\n"));
  const aliased = await step("alias/clamp.test.ts");
  assert.deepEqual(aliased.generated, ["lib"], "lsc gen reads the scratch copy in lib, where the file really is");
  assert.deepEqual({ outcome: aliased.outcome, lines: aliased.lines }, { outcome: created.outcome, lines: created.lines });
});

test("LemmaScript: the gate refuses an --audit that isn't the audit program it carries, so the unit's own files given there, with the program left out, fail before anything runs", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/a.ts": "//@ ensures \\result >= x\nexport function a(x: number): number {\n  return x + 1;\n}\n",
    "src/a.test.ts": "import { a } from \"./a\";\n",
    "PddKitAudit.lean": "def main : IO Unit := pure ()\n",
    "copy/PddKitAudit.lean": "def main : IO Unit := pure ()\n",
    "crlf/PddKitAudit.lean": "def main : IO Unit := pure ()\r\n",
  });
  const program = join(root, "PddKitAudit.lean");
  // The form some runs used: the unit's files after --audit, which takes the first as the audit program.
  const wrong = await trustGate(["lemmascript", "--root", root, "--audit", join(root, "src/a.ts"), join(root, "src/a.test.ts")], program);
  assert.equal(wrong.exitCode, 2, wrong.text);
  assert.match(wrong.text, /^--audit .*src[\\/]a\.ts isn't the audit program this gate carries, PddKitAudit\.lean, so Lean's audit would run something else: give \.github\/pdd-kit\/PddKitAudit\.lean there, or leave --audit out\.\n/, wrong.text);
  const missing = await trustGate(["lemmascript", "--root", root, "--audit", join(root, "nowhere.lean"), join(root, "src/a.ts")], program);
  assert.equal(missing.exitCode, 2, missing.text);
  // A copy of the program, byte for byte, is the program: the gate goes on to check the files.
  const same = await trustGate(["lemmascript", "--root", root, "--audit", join(root, "copy/PddKitAudit.lean"), join(root, "src/a.ts")], program);
  assert.notEqual(same.exitCode, 2, same.text);
  // So is one a checkout on Windows wrote with \r\n line ends, as trust-gate --check reads it.
  const crlf = await trustGate(["lemmascript", "--root", root, "--audit", join(root, "crlf/PddKitAudit.lean"), join(root, "src/a.ts")], program);
  assert.notEqual(crlf.exitCode, 2, crlf.text);
  // A pipe named there is refused without a read, which would wait for a writer: the gate runs in a process of its own
  // here, so a read that blocks fails the test at its timeout instead of stopping the test file.
  if (process.platform !== "win32") {
    const fifo = join(root, "fifo.lean");
    execFileSync("mkfifo", [fifo]);
    const main = new URL("../src/backends/trust-kit/main.ts", import.meta.url).href;
    const args = ["lemmascript", "--root", root, "--audit", fifo, join(root, "src/a.ts")];
    const piped = spawnSync(process.execPath, ["--input-type=module", "-e", `const { trustGate } = await import(${JSON.stringify(main)}); console.log((await trustGate(${JSON.stringify(args)}, ${JSON.stringify(program)})).exitCode);`], { encoding: "utf8", timeout: 60_000 });
    assert.equal(piped.stdout.trim(), "2", `${piped.error ?? ""}${piped.stderr}`);
  }
});

test("LemmaScript: Lean's audit doesn't run in a Lake package whose lean-toolchain names another toolchain, or without the pinned one installed, so elan downloads nothing", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "lean-toolchain": "leanprover/lean4:v4.30.0\n",
    "src/a.ts": "//@ ensures \\result >= x\nexport function a(x: number): number {\n  return x + 1;\n}\n",
    "src/a.def.lean": "", "src/a.proof.lean": "",
  });
  const lakeRuns: string[][] = [];
  const answers = { extract: { "a.ts": { functions: [fn("a")], externs: [] } }, audit: { a: provedAudit("a", "a") } };
  const counting: Run = async (argv, cwd, env) => { if (/(?:^|[\\/])lake(?:\.exe)?$/.test(argv[0]!)) lakeRuns.push([...argv]); return fakeRun(answers)(argv, cwd, env); };
  const gate = () => lemmascriptTrust({ files: [join(root, "src/a.ts")], root, auditProgram: "PddKitAudit.lean", run: counting });
  const other = await gate();
  assert.equal(other.ok, false);
  assert.match(other.text, /^PROBLEM {4}Lean's audit of src\/a\.ts didn't run: .*lean-toolchain names leanprover\/lean4:v4\.30\.0, not leanprover\/lean4:v4\.34\.0, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing/m);
  assert.deepEqual(lakeRuns, [], "lake never ran");
  await writeFile(join(root, "lean-toolchain"), "leanprover/lean4:v4.34.0\n");
  const home = process.env.ELAN_HOME;
  process.env.ELAN_HOME = join(root, "no-elan");
  try {
    const missing = await gate();
    assert.equal(missing.ok, false);
    assert.match(missing.text, /^PROBLEM {4}Lean's audit of src\/a\.ts didn't run: Lean 4\.34\.0 isn't where elan finds it/m);
    assert.deepEqual(lakeRuns, [], "lake never ran");
  } finally {
    process.env.ELAN_HOME = home;
  }
  const pinned = await gate();
  assert.equal(pinned.ok, true, pinned.text);
  assert.deepEqual(lakeRuns.map(argv => argv[1]), ["build", "env"], "the pinned lake builds the modules, then runs the audit");
});

test("LemmaScript: each Lake package's modules are built before Lean's audit reads them, and a build that fails or uses sorry leaves the package's files unaudited and the account unjustified", async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "lean-toolchain": "leanprover/lean4:v4.34.0\n",
    "src/a.ts": "//@ ensures \\result >= x\nexport function a(x: number): number {\n  return x + 1;\n}\n",
    "src/a.def.lean": "", "src/a.proof.lean": "",
    "src/b.ts": "//@ ensures \\result >= x\nexport function b(x: number): number {\n  return x + 2;\n}\n",
    "src/b.types.lean": "", "src/b.def.lean": "", "src/b.proof.lean": "",
  });
  const answers = { extract: { "a.ts": { functions: [fn("a")], externs: [] }, "b.ts": { functions: [fn("b")], externs: [] } }, audit: { a: provedAudit("a", "a"), b: provedAudit("b", "b") } };
  const gate = async (build?: { code: number | null; stdout: string; stderr: string }) => {
    const lakeRuns: string[][] = [];
    const run: Run = async (argv, cwd, env) => { if (/(?:^|[\\/])lake(?:\.exe)?$/.test(argv[0]!)) lakeRuns.push([...argv]); return fakeRun({ ...answers, build })(argv, cwd, env); };
    return { ...await lemmascriptTrust({ files: [join(root, "src/a.ts"), join(root, "src/b.ts")], root, auditProgram: "PddKitAudit.lean", run }), lakeRuns };
  };
  const built = await gate();
  assert.equal(built.ok, true, built.text);
  assert.deepEqual(built.lakeRuns.map(argv => argv.slice(1)), [
    ["build", "+«a.def»", "+«a.proof»", "+«b.types»", "+«b.def»", "+«b.proof»"],
    // Lean by the name this system gives its program: lean.exe on Windows.
    ["env", join(dirname(pinnedLake()), programFile("lean")), "--run", "PddKitAudit.lean", "«a.def»", "«a.proof»"],
    ["env", join(dirname(pinnedLake()), programFile("lean")), "--run", "PddKitAudit.lean", "«b.types»", "«b.def»", "«b.proof»"],
  ], "one build of the package's modules, then each file's audit");

  const broken = await gate({ code: 1, stdout: "✖ [3/5] Building «b.proof»\nerror: ././src/b.proof.lean:6:2: unsolved goals\nx : Int\n⊢ False\nerror: build failed", stderr: "" });
  assert.equal(broken.ok, false);
  for (const file of ["a", "b"]) assert.match(broken.text, new RegExp(`^PROBLEM {4}Lean's audit of src/${file}\\.ts didn't run: lake build of its Lake package's modules exited 1: error: \\./\\./src/b\\.proof\\.lean:6:2: unsolved goals, and the audit would read the \\.olean files an earlier build left$`, "m"), broken.text);
  assert.doesNotMatch(broken.text, /^proven /m, "no file is audited from what an earlier build left");
  assert.deepEqual(broken.lakeRuns.map(argv => argv[1]), ["build"], "the audit never runs");

  const sorried = await gate({ code: 0, stdout: "⚠ [4/5] Built «b.proof»\nwarning: ././src/b.proof.lean:4:8: declaration uses 'sorry'\nBuild completed successfully.", stderr: "" });
  assert.equal(sorried.ok, false);
  assert.match(sorried.text, /^PROBLEM {4}Lean's audit of src\/b\.ts didn't run: lake build of its Lake package's modules reports a declaration that uses sorry, and the audit would read/m, sorried.text);
});

test("LemmaScript: a refuted SPOT may carry //@ skip on its whole function in a *.test.ts, and fails once anything outside the tests imports its file, as TypeScript resolves .tsx, .js and re-exports", { skip: needsTypeScript }, async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/clamp.test.ts": "import { clamp } from \"./clamp\";\n\n// pdd_spot: inside\n//@ ensures \\result === 5\nexport function inside(): number {\n  return clamp(5, 0, 10);\n}\n\n// pdd_refute: inside\n//@ skip\n//@ ensures \\result === 6\nexport function refuted(): number {\n  return clamp(5, 0, 10);\n}\n",
    "src/clamp.test.def.lean": "", "src/clamp.test.proof.lean": "",
    "src/clamp.ts": "export function clamp(x: number, lo: number, hi: number): number { return x; }\n",
    "src/clamp.def.lean": "", "src/clamp.proof.lean": "",
  });
  const files = ["src/clamp.ts", "src/clamp.test.ts"];
  const answers = { extract: { "clamp.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] }, "clamp.ts": { functions: [fn("clamp")], externs: [] } }, audit: { "clamp.test": provedAudit("clamp.test", "inside"), clamp: provedAudit("clamp", "clamp") }, files };
  const run = (extra: string[] = []) => lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", run: fakeRun({ ...answers, files: [...files, ...extra] }), typescript: typescript! });
  const passed = await run();
  assert.equal(passed.ok, true, passed.text);
  assert.match(passed.text, /^refuted {4}refuted {2}src\/clamp\.test\.ts:12 /m);
  assert.match(passed.text, /^proven {5}clamp {2}imported from src\/clamp\.ts, which this gate checks too$/m);
  await writeFile(join(root, "src/app.tsx"), "import { refuted } from \"./clamp.test\";\nexport const view = () => refuted();\n");
  await writeFile(join(root, "src/barrel.ts"), "export * from \"./clamp.test\";\n");
  await writeFile(join(root, "src/legacy.cjs"), "const spots = require(\"./clamp.test\");\nmodule.exports = spots;\n");
  await writeFile(join(root, "src/lazy.mjs"), "export const later = () => import(\"./clamp.test.ts\");\n");
  const leaked = await run(["src/app.tsx", "src/barrel.ts", "src/legacy.cjs", "src/lazy.mjs"]);
  for (const importer of ["app\\.tsx", "barrel\\.ts", "legacy\\.cjs", "lazy\\.mjs"]) assert.match(leaked.text, new RegExp(`^SKIP {7}src/${importer} imports src/clamp\\.test\\.ts, which holds a refuted SPOT`, "m"));
  // With the project named through a link and its files as created, the importer git lists is read through the link,
  // and the refuted file it imports is still the one the gate was given.
  const links = temporary("pdd-kit-trust-gate-refuted-link-");
  t.after(() => rm(links, { recursive: true, force: true }));
  await symlink(root, join(links, "project"), process.platform === "win32" ? "junction" : "dir");
  const linked = await lemmascriptTrust({ files: files.map(file => join(root, file)), root: join(links, "project"), auditProgram: "PddKitAudit.lean", run: fakeRun({ ...answers, files: [...files, "src/app.tsx"] }), typescript: typescript! });
  assert.match(linked.text, /^SKIP {7}src\/app\.tsx imports src\/clamp\.test\.ts, which holds a refuted SPOT/m, linked.text);
  await writeFile(join(root, "src/clamp.test.ts"), (await readFile(join(root, "src/clamp.test.ts"), "utf8")).replace("// pdd_refute: inside\n", ""));
  assert.match((await run()).text, /^SKIP {7}src\/clamp\.test\.ts:9 {2}\/\/@ skip leaves refuted out/m, "without pdd_refute it is an ordinary skip");
});

test("LemmaScript: each refuted SPOT is proved with its //@ skip off, in a scratch copy and one Lean run per test file; one Lean proves is NOT REFUTED, and one whose claim isn't reached, a misplaced marker, an error outside them, a failing lsc gen, a scratch module that doesn't build or an exit that disagrees is a problem; only the scratch files go", { skip: needsTypeScript }, async t => {
  const spots = [
    "import { clamp } from \"./clamp\";", "//@ lean-module clampspots", "",
    "// pdd_spot: inside", "//@ ensures \\result === 5", "export function inside(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: inside", "//@ skip", "//@ ensures \\result === 6", "export function refuted(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: above", "//@ skip", "//@ ensures \\result === 11", "export function refutedToo(): number {", "  return clamp(20, 0, 10);", "}", "",
    "export const directive = \"//@ lean-module\";", "",
  ].join("\n");
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/clamp.ts": "export function clamp(x: number, lo: number, hi: number): number { return x; }\n",
    "src/clamp.def.lean": "", "src/clamp.proof.lean": "",
    "src/clamp.test.ts": spots,
    // lsc names the test's modules, and the .spec.lean and .proof.lean written for them, after its //@ lean-module.
    "src/clampspots.spec.lean": "import «clampspots.types»\n\ntheorem ghost : True := trivial\n",
    "src/clampspots.def.lean": "",
    "src/clampspots.proof.lean": "import «clampspots.def»\n\nset_option velvet.semantics.termination \"total\"\n\ntheorem helper : True := trivial\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n",
  });
  const files = ["src/clamp.ts", "src/clamp.test.ts"];
  const answers = { extract: { "clamp.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] }, "clamp.ts": { functions: [fn("clamp")], externs: [] } }, audit: { clampspots: provedAudit("clampspots", "inside"), "..": provedAudit("..", "inside"), clamp: provedAudit("clamp", "clamp") }, files };
  const runs: string[][] = [];
  const gate = (refute: FakeRefute = {}) => lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: typescript!, run: (argv, cwd, env) => { runs.push(asLsc(argv)); return fakeRun({ ...answers, refute })(argv, cwd, env); } });
  const where = (name: string, line: number) => `${name} {2}src/clamp\\.test\\.ts:${line} {2}`;
  const scratchLeft = async () => (await readdir(join(root, "src"))).filter(name => name.includes("pdd-kit-refute"));

  const passed = await gate();
  assert.equal(passed.ok, true, passed.text);
  const audited = runs.filter(argv => argv.includes("--run")).flatMap(argv => argv.slice(5));
  assert.ok(audited.includes("«clampspots.def»") && audited.includes("«clampspots.proof»") && !audited.some(module => module.startsWith("«clamp.test.")), `the audit reads the test's modules by the name its //@ lean-module gives them: ${audited.join(" ")}`);
  assert.match(passed.text, new RegExp(`^refuted {4}${where("refuted", 13)}Lean doesn't prove it with its //@ skip off, as it must$`, "m"));
  assert.match(passed.text, new RegExp(`^refuted {4}${where("refutedToo", 20)}Lean doesn't prove it with its //@ skip off, as it must$`, "m"));
  // The soundness checks run lsc gen on each file too; the refuted SPOTs' run is on the scratch copy.
  const refuteGen = (argv: string[]) => argv[0] === "lsc" && argv[1] === "gen" && /pdd-kit-refute/.test(argv[3] ?? "");
  assert.equal(runs.filter(refuteGen).length, 1, "one lsc gen for the file's two refuted SPOTs");
  assert.equal(runs.filter(argv => argv[1] === "lean" && argv[2]!.endsWith(".check.lean")).length, 1, "one Lean run checks them both");
  assert.deepEqual(runs.filter(argv => argv[1] === "lean" && !argv[2]!.endsWith(".check.lean")).map(argv => argv[2]!.split(".").slice(-2, -1)[0]), ["types", "spec", "def"], "the scratch modules build one at a time, in order");
  const scratch = runs.find(refuteGen)![3]!;
  assert.match(scratch, /src[\\/]pdd-kit-refute-\d+-[0-9a-f]{12}\.ts$/, "the scratch copy is named apart from the test file, beside it");
  const copy = fakeRead.get(scratch)!.split("\n");
  assert.deepEqual([copy[1], copy[10], copy[17]], ["//  lean-module clampspots", "//  skip", "//  skip"], "the copy has the refuted SPOTs' //@ skip off, and lsc's //@ lean-module, which names the files it writes");
  assert.deepEqual(copy.filter((line, index) => line !== spots.split("\n")[index]).length, 3, "and nothing else changed, a string that names no module included");
  const stem = scratch.split(/[\\/]/).at(-1)!.replace(/\.ts$/, "");
  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  assert.match(fakeRead.get(scratch.replace(/\.ts$/, ".spec.lean"))!, new RegExp(`^import «${literal(stem)}\\.types»$`, "m"), "the test's own .spec.lean imports the copy's types");
  const check = fakeRead.get(scratch.replace(/\.ts$/, ".check.lean"))!;
  assert.match(check, new RegExp(`^import «${literal(stem)}\\.def»$`, "m"));
  assert.match(check, /^theorem helper : True := trivial$/m, "the .proof.lean's own declarations come along");
  assert.doesNotMatch(check, /^prove_correct inside by\n  velvet_vcgen \[inside\]$/m, "its prove_correct blocks don't");
  assert.match(check, /^prove_correct inside by\n  pdd_kit_unbounded \(first\n/m, "the control is the first SPOT, tried by the same attempts");
  assert.match(check, /^#print axioms inside\.spec$/m, "and Lean prints what it proved it with");
  assert.match(check, /^ {8}simp only \[Pure\.refuted\]\n {8}exact clamp_spec 5 0 10$/m, "each SPOT's script is an attempt, under the refuted SPOT's name");
  assert.match(check, /^ {8}all_goals \(try simp \(config := \{ decide := true \}\) \[Pure\.refuted, clamp_spec\] at \*\)$/m, "simp with the contracts the scratch types state");
  assert.match(check, /^ {4}\| pdd_kit_reach \(\n {8}velvet_vcgen \[refuted\]\n {8}first \| done \| fail "pdd-kit refute [0-9a-f]{16} unproven"\n {6}\)$/m, "the last step reaches the claim and fails with the marker");
  assert.deepEqual(await scratchLeft(), [], "the scratch files are gone");
  assert.equal(await readFile(join(root, "src/clamp.test.ts"), "utf8"), spots, "the test file is untouched");

  // mutate's check step judges the same SPOTs the same way (refuteSpots), from the test file alone: refuted when Lean
  // proves none, verified when it proves one, unattributed when one can't be checked, and verified outweighs that.
  const step = (refute: FakeRefute = {}) => refuteSpots({ files: files.map(file => join(root, file)), root, typescript: typescript!, run: fakeRun({ ...answers, refute }) });
  const stepped = await step();
  assert.equal(stepped.outcome, "refuted", stepped.lines.join("\n"));
  assert.equal(stepped.lines.filter(line => line.startsWith("refuted ")).length, 2);
  const stepProves = await step({ blocks: { refutedToo: "proves" } });
  assert.equal(stepProves.outcome, "verified");
  assert.match(stepProves.lines.join("\n"), new RegExp(`^NOT REFUTED ${where("refutedToo", 20)}`, "m"));
  assert.equal((await step({ blocks: { refuted: "unreached" } })).outcome, "unattributed");
  assert.equal((await step({ blocks: { refuted: "unreached", refutedToo: "proves" } })).outcome, "verified");
  assert.equal((await step({ stray: true })).outcome, "unattributed");
  // Its account is a ledger's too: a line of Lean's reading it can't read is unread there, and the ledger isn't justified.
  const stepJunk = await step({ junk: "lake: a log line the reading doesn't hold" });
  assert.equal(stepJunk.outcome, "unattributed", stepJunk.lines.join("\n"));
  assert.match(stepJunk.lines.join("\n"), /^UNREAD {5}Lean's reading of src\/clampspots\.proof\.lean: lake: a log line the reading doesn't hold$/m);
  assert.match(stepJunk.lines.join("\n"), /^PROBLEM {4}the refuted SPOTs of src\/clamp\.test\.ts can't be checked: Lean's reading of src\/clampspots\.proof\.lean, command by command, isn't whole: it printed the UNREAD lines above$/m, "a reading in part stops the check");
  assert.match(stepJunk.lines.at(-1)!, /^trust account: \d+ problem\(s\): read the lines above$/, "the ledger's lines say why");
  // A reading that isn't whole is no input for the check: a SPOT Lean then proves kills no mutant.
  const partialProves = await step({ junk: "lake: a log line the reading doesn't hold", blocks: { refutedToo: "proves" } });
  assert.equal(partialProves.outcome, "unattributed", partialProves.lines.join("\n"));
  assert.doesNotMatch(partialProves.lines.join("\n"), /^NOT REFUTED /m);
  // The step finds the pinned lsc in the tools home of the env it was handed, as the check's own shell does, a relative
  // one from the project copy the shell runs in, never in pdd-kit's own: one with no lsc there can't check a SPOT. A copy
  // of the stand-in package elsewhere is the handed home; the runner answers for its entry as for the stand-in's, and
  // records which entry the step ran.
  const standIn = process.env.PDD_KIT_TOOLS_HOME!;
  const elsewhere = temporary("pdd-kit-step-tools-");
  await cp(standIn, elsewhere, { recursive: true, verbatimSymlinks: true });
  const ownEntry = lscPackage(lscPin.version, join(standIn, "lemmascript", lscPin.version)).entry;
  const copied = [elsewhere, realpathSync(elsewhere)];
  const entries: string[] = [];
  const stepIn = (tools: string) => refuteSpots({
    files: files.map(file => join(root, file)), root, env: { ...process.env, PDD_KIT_TOOLS_HOME: tools }, typescript: typescript!,
    run: (argv, cwd, env) => {
      const copy = argv[0] === process.execPath && copied.some(folder => argv[1]!.startsWith(folder));
      if (argv[0] === process.execPath) entries.push(argv[1]!);
      return fakeRun(answers)(copy ? [argv[0]!, ownEntry, ...argv.slice(2)] : argv, cwd, env);
    },
  });
  assert.equal((await stepIn(relative(root, elsewhere))).outcome, "refuted", "a relative tools home is read from the project copy");
  assert.ok(entries.length > 0 && entries.every(entry => copied.some(folder => entry.startsWith(folder))), `the handed home's lsc ran, not the ambient one's: ${entries.join(", ")}`);
  const empty = temporary("pdd-kit-empty-tools-");
  const none = await stepIn(empty);
  assert.equal(none.outcome, "unattributed");
  assert.match(none.lines.join("\n"), new RegExp(`^PROBLEM {4}the refuted SPOTs of src/clamp\\.test\\.ts can't be checked: the pinned lsc can't run: .*${join(empty, "lemmascript").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m"));
  assert.deepEqual(await scratchLeft(), [], "the step's scratch files are gone too");

  const proves = await gate({ blocks: { refutedToo: "proves" } });
  assert.equal(proves.ok, false);
  assert.match(proves.text, new RegExp(`^NOT REFUTED ${where("refutedToo", 20)}with its //@ skip off, Lean proves it, so the contract allows the answer this refuted SPOT was written to rule out$`, "m"));
  assert.match(proves.text, new RegExp(`^refuted {4}${where("refuted", 13)}`, "m"), "the other is still judged on its own");
  for (const [answer, why] of [["unreached", "Unknown constant `refuted`"], ["misplaced", "pdd-kit refute [0-9a-f]{16} unproven"]] as const) {
    const problem = await gate({ blocks: { refuted: answer } });
    assert.equal(problem.ok, false, answer);
    assert.match(problem.text, new RegExp(`^PROBLEM {4}${where("refuted", 13)}with its //@ skip off, Lean didn't reach its claim: ${why}$`, "m"), answer);
  }
  const whole = (refute: FakeRefute, why: RegExp) => gate(refute).then(result => {
    assert.equal(result.ok, false, result.text);
    assert.match(result.text, new RegExp(`^PROBLEM {4}the refuted SPOTs of src/clamp\\.test\\.ts can't be checked: ${why.source}`, "m"));
  });
  await whole({ stray: true }, /Lean reports an error outside them, in the test's own Lean the check runs again, at line 2: unknown identifier 'helper'$/);
  await whole({ elsewhere: true }, /Lean reports an error in \S*clamp\.test\.spec\.lean, not the check: unknown identifier 'ghost'$/);
  await whole({ brokenImport: true }, /Lean reports an error outside them, in the test's own Lean the check runs again, at line 1: unknown module prefix 'clamp'$/);
  const control = /the check's control, the SPOT inside, doesn't prove there/;
  await whole({ blocks: { inside: "refuted" } }, new RegExp(`${control.source}: pdd-kit refute [0-9a-f]{16} unproven, so a refuted SPOT that doesn't prove there says nothing$`));
  await whole({ control: "sorry" }, new RegExp(`${control.source}, so a refuted SPOT that doesn't prove there says nothing$`));
  await whole({ control: "unprinted" }, new RegExp(`${control.source}, so a refuted SPOT that doesn't prove there says nothing$`));
  const stray = await gate({ stray: true });
  assert.doesNotMatch(stray.text, /^(refuted|NOT REFUTED) /m, "a run whose environment is broken says nothing of any refuted SPOT");
  await rename(join(root, "src/clampspots.proof.lean"), join(root, "src/clampspots.proof.lean.off"));
  assert.equal((await gate()).ok, true, "with no SPOT script, the control is True");
  assert.match(fakeRead.get([...fakeRead.keys()].filter(path => path.endsWith(".check.lean")).at(-1)!)!, /^theorem pddKitControl_[0-9a-f]{16} : True := by\n  pdd_kit_unbounded \(first\n    \| pdd_kit_attempt \(\n {8}trivial\n/m);
  await rename(join(root, "src/clampspots.proof.lean.off"), join(root, "src/clampspots.proof.lean"));
  await whole({ gen: { code: 1, stderr: "ERROR: unsupported syntax" } }, /lsc gen exited 1: ERROR: unsupported syntax$/);
  await whole({ build: "types" }, /the scratch copy's types doesn't build: line 3: unknown identifier 'clamp'$/);
  await whole({ exit: 0 }, /lake lean exited 0 with 2 error\(s\)/);
  await whole({ exit: null }, /lake lean exited without starting with 2 error\(s\)/);
  await whole({ blocks: { refuted: "proves", refutedToo: "proves" }, exit: 1 }, /lake lean exited 1 with 0 error\(s\)/);
  await whole({ extraGenerated: "src/clamp.def.lean" }, /lsc gen wrote src\/clamp\.def\.lean, not only the scratch copy's own files$/);
  await writeFile(join(root, "src/clamp.test.ts"), spots.replace("\"//@ lean-module\"", "\"//@ lean-module clamp\""));
  const gens = () => runs.filter(refuteGen).length;
  const before = gens();
  await whole({}, /line 24 holds `\/\/@ lean-module <name>` other than as a comment line of its own, which lsc reads as the name of the files it writes, so a copy can't be generated without writing over the test file's own generated files or changing what it states$/);
  assert.equal(gens(), before, "lsc gen never runs on a copy whose string would name the files it writes");
  await writeFile(join(root, "src/clamp.test.ts"), spots.replace("//@ lean-module clampspots", "//@ lean-module .."));
  await writeFile(join(root, "src/...proof.lean"), "import «...def»\n\ntheorem dots : True := trivial\n");
  await writeFile(join(root, "src/...def.lean"), "");
  assert.equal((await gate()).ok, true);
  assert.match(fakeRead.get([...fakeRead.keys()].filter(path => path.endsWith(".check.lean")).at(-1)!)!, /^theorem dots : True := trivial$/m, "a module named .. is lsc's ...proof.lean in the test's folder, never a file above it");
  await writeFile(join(root, "src/clamp.test.ts"), spots);
  // Lean reads the proof file command by command. A prove_correct goes whole, with the commands its `in`s chain, and an
  // attempt from its script carries the set_option and open commands among them; every other command stays whole.
  const proofFile = join(root, "src/clampspots.proof.lean");
  const scopedProof = (scope: string) => writeFile(proofFile, `import «clampspots.def»\n\nset_option velvet.semantics.termination "total"\n\nset_option maxRecDepth 2000 in\ntheorem helper : True := trivial\n\n${scope}prove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n`);
  await scopedProof("set_option synthInstance.maxSize 4096 in\nopen Nat in\nset_option linter.unusedTactic false in\n");
  assert.equal((await gate()).ok, true);
  const scoped = fakeRead.get([...fakeRead.keys()].filter(path => path.endsWith(".check.lean")).at(-1)!)!;
  assert.match(scoped, /^set_option maxRecDepth 2000 in\ntheorem helper : True := trivial$/m, "a command another one scopes stays whole, with its scope");
  assert.doesNotMatch(scoped, /^(set_option synthInstance|open Nat|set_option linter)/m, "nothing that scoped a prove_correct is left to scope another command");
  assert.match(scoped, /^ {4}\| set_option synthInstance\.maxSize 4096 in\n {6}open Nat in\n {6}set_option linter\.unusedTactic false in\n {6}pdd_kit_attempt \(\n {8}velvet_vcgen \[refuted\]\n {8}simp only \[Pure\.refuted\]\n {8}exact clamp_spec 5 0 10\n {6}\)$/m, "an attempt from that proof's script carries the commands that scope it, as Lean's tactics");
  await scopedProof("attribute [local simp] Nat.add_comm in\n");
  await whole({}, /src\/clampspots\.proof\.lean:8: `attribute \[local simp\] Nat\.add_comm` scopes a prove_correct, and an attempt from its script can't carry it, since Lean's tactics have only `set_option … in` and `open … in`: write it inside the proof, or for the whole file$/);
  await whole({ unreadable: true }, /Lean stops reading src\/clampspots\.proof\.lean:3: unexpected token 'in'; expected command$/);
  // A line of Lean's reading that the reader can't read is unread on the account's ledger, its own line, never folded into another.
  const junk = await gate({ junk: "lake: a log line the reading doesn't hold" });
  assert.equal(junk.ok, false, junk.text);
  assert.match(junk.text, /^UNREAD {5}Lean's reading of src\/clampspots\.proof\.lean: lake: a log line the reading doesn't hold$/m, junk.text);
  assert.equal(junk.text.split("lake: a log line the reading doesn't hold").length, 2, "the line Lean printed is in its UNREAD line alone, folded into no other");
  assert.match(junk.text, /^PROBLEM {4}the refuted SPOTs of src\/clamp\.test\.ts can't be checked: Lean's reading of src\/clampspots\.proof\.lean, command by command, isn't whole: it printed the UNREAD lines above$/m);
  // Lean, not a line's first word, says which lines are imports: an import's text in a comment stays where it is, as it is.
  await writeFile(proofFile, "import «clampspots.def»\n\n/-\nimport «clampspots.types»\n-/\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n");
  assert.equal((await gate()).ok, true);
  const commented = fakeRead.get([...fakeRead.keys()].filter(path => path.endsWith(".check.lean")).at(-1)!)!;
  assert.match(commented, /^import «pdd-kit-refute-\d+-[0-9a-f]{12}\.def»\n\n\/-\nimport «clampspots\.types»\n-\/$/m, "the header's import names the scratch copy's module, and the comment keeps its text");
  // When the header doesn't import the test's def, the copy's def is imported after the header's own imports, as Lean read it.
  await writeFile(proofFile, "-- the SPOTs' proofs\nimport «clampspots.types»\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n");
  assert.equal((await gate()).ok, true);
  const added = fakeRead.get([...fakeRead.keys()].filter(path => path.endsWith(".check.lean")).at(-1)!)!;
  assert.match(added, /^-- the SPOTs' proofs\nimport «pdd-kit-refute-\d+-[0-9a-f]{12}\.types»\nimport «pdd-kit-refute-\d+-[0-9a-f]{12}\.def»\n\n/, "after the header's own imports, never above the file");
  await writeFile(proofFile, "import «clampspots.def»\n\nset_option velvet.semantics.termination \"total\"\n\ntheorem helper : True := trivial\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n");
  assert.equal(await readFile(join(root, "src/clamp.def.lean"), "utf8"), "", "a file lsc says it wrote that isn't the scratch copy's stays");
  assert.deepEqual(await scratchLeft(), [], "whatever went wrong, the scratch files are gone");
});

test("LemmaScript: a test file whose name is near the system's 255-byte limit still has room for its refuted SPOTs' scratch copies", { skip: needsTypeScript }, async t => {
  const stem = `${"n".repeat(225)}.test`;
  const spots = [
    "import { clamp } from \"./clamp\";", "",
    "// pdd_spot: inside", "//@ ensures \\result === 5", "export function inside(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: inside", "//@ skip", "//@ ensures \\result === 6", "export function refuted(): number {", "  return clamp(5, 0, 10);", "}", "",
  ].join("\n");
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "src/clamp.ts": "export function clamp(x: number, lo: number, hi: number): number { return x; }\n",
    "src/clamp.def.lean": "", "src/clamp.proof.lean": "",
    [`src/${stem}.ts`]: spots,
    [`src/${stem}.spec.lean`]: `import «${stem}.types»\n`,
    [`src/${stem}.def.lean`]: "",
    [`src/${stem}.proof.lean`]: `import «${stem}.def»\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n`,
  });
  const files = ["src/clamp.ts", `src/${stem}.ts`];
  const answers = { extract: { [`${stem}.ts`]: { functions: [fn("inside")], externs: [extern("clamp", [])] }, "clamp.ts": { functions: [fn("clamp")], externs: [] } }, audit: { [stem]: provedAudit(stem, "inside"), clamp: provedAudit("clamp", "clamp") }, files };
  const result = await lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: typescript!, run: fakeRun(answers) });
  assert.match(result.text, new RegExp(`^refuted {4}refuted {2}src/${stem}\\.ts:12 {2}Lean doesn't prove it with its //@ skip off, as it must$`, "m"), result.text);
  assert.deepEqual((await readdir(join(root, "src"))).filter(name => name.includes("pdd-kit")), [], "the scratch files are gone");
});

test("LemmaScript: files' Lean runs go side by side, but one lsc gen at a time, with only its own scratch copy there; every file reports and the lines keep the files' order, whatever jobs says; a run that throws stops the rest only after the runs started end", { skip: needsTypeScript }, async t => {
  const spots = (module: string) => [
    "import { clamp } from \"./clamp\";", `//@ lean-module ${module}`, "",
    "// pdd_spot: inside", "//@ ensures \\result === 5", "export function inside(): number {", "  return clamp(5, 0, 10);", "}", "",
    "// pdd_refute: inside", "//@ skip", "//@ ensures \\result === 6", "export function refuted(): number {", "  return clamp(5, 0, 10);", "}", "",
  ].join("\n");
  const proof = (module: string) => `import «${module}.def»\n\nprove_correct inside by\n  velvet_vcgen [inside]\n  simp only [Pure.inside]\n  exact clamp_spec 5 0 10\n`;
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "", "tsconfig.json": sharedTsconfig,
    "src/clamp.ts": "export function clamp(x: number, lo: number, hi: number): number { return x; }\n",
    "src/clamp.def.lean": "", "src/clamp.proof.lean": "",
    "src/first.test.ts": spots("firstspots"), "src/firstspots.def.lean": "", "src/firstspots.proof.lean": proof("firstspots"),
    "src/second.test.ts": spots("secondspots"), "src/secondspots.def.lean": "", "src/secondspots.proof.lean": proof("secondspots"),
  });
  const files = ["src/clamp.ts", "src/first.test.ts", "src/second.test.ts"];
  const answers = {
    extract: { "clamp.ts": { functions: [fn("clamp")], externs: [] }, "first.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] }, "second.test.ts": { functions: [fn("inside")], externs: [extern("clamp", [])] } },
    audit: { clamp: provedAudit("clamp", "clamp"), firstspots: provedAudit("firstspots", "inside"), secondspots: provedAudit("secondspots", "inside") },
    files,
  };
  const fake = fakeRun(answers);
  const gate = async (jobs: number) => {
    let running = 0;
    let most = 0;
    const scratch: string[][] = [];
    const run: Run = async (argv, cwd, env) => {
      const [program, command] = asLsc(argv);
      // The refuted SPOTs' own lsc gen; the soundness checks' runs under the capture (generateLeanWith), on the file itself.
      if (program !== "lsc" || command !== "gen" || env?.PDD_KIT_LSC_GEN_NONCE !== undefined) return await fake(argv, cwd, env);
      running++;
      most = Math.max(most, running);
      // lsc reads every TypeScript file of the project: no other refute check's scratch copy may be there while it does.
      scratch.push((await readdir(join(root, "src"))).filter(name => name.includes("pdd-kit-refute") && name.endsWith(".ts")));
      // Give the other files' runs every turn they need to reach their own lsc gen, if nothing stops them.
      for (let turn = 0; turn < 200 && running === 1; turn++) await new Promise(done => setImmediate(done));
      try {
        return await fake(argv, cwd, env);
      } finally {
        running--;
      }
    };
    const result = await lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: typescript!, run, jobs });
    return { ...result, most, scratch };
  };
  const one = await gate(1);
  assert.equal(one.ok, true, one.text);
  assert.equal(one.text.match(/^refuted {4}refuted {2}src\/(?:first|second)\.test\.ts:13 /gm)?.length, 2, one.text);
  for (const jobs of [4, 2, 0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    const side = await gate(jobs);
    assert.equal(side.text, one.text, `jobs ${jobs}: every file reports, in the files' order`);
    assert.equal(side.most, 1, `jobs ${jobs}: one lsc gen at a time`);
    assert.deepEqual(side.scratch.map(names => names.length), [1, 1], `jobs ${jobs}: each lsc gen sees only its own scratch copy`);
  }
  assert.deepEqual((await readdir(join(root, "src"))).filter(name => name.includes("pdd-kit-refute")), [], "the scratch files are gone");

  // When one file's run throws, no file's run starts after it, and the gate throws only once the runs already started
  // have ended.
  let active = 0;
  const audited: string[] = [];
  const crashing: Run = async (argv, cwd, env) => {
    active++;
    try {
      const audit = argv[0] === pinnedLake() && argv[1] === "env";
      if (audit) audited.push(argv.at(-1)!);
      if (audit && argv.some(arg => arg.includes("firstspots"))) throw new Error("the audit crashed");
      // The other file's audit takes its time, so the crash comes while it runs.
      if (audit) for (let turn = 0; turn < 50; turn++) await new Promise(done => setImmediate(done));
      return await fake(argv, cwd, env);
    } finally {
      active--;
    }
  };
  await assert.rejects(lemmascriptTrust({ files: files.map(file => join(root, file)), root, auditProgram: "PddKitAudit.lean", typescript: typescript!, run: crashing, jobs: 2 }), /the audit crashed/);
  assert.equal(active, 0, "every run already started has ended");
  assert.ok(!audited.some(module => module.includes("secondspots")), `no file's run starts after the crash: ${audited.join(", ")}`);
});

test("LemmaScript: the refuted-SPOT check's copy changes only its //@ skip and //@ lean-module directive lines, so the pinned lsc extracts every clause byte for byte as the test file states it, a string holding the directive's text included; a //@ lean-module <name> anywhere else stops it", { skip: needsTypeScript }, async t => {
  const text = [
    "//@ lean-module labelspots", "",
    "// pdd_spot: the label", "//@ ensures \\result === \"//@ lean-module\"", "export function spotLabel(): string {", "  return \"//@ lean-module\";", "}", "",
    "// pdd_refute: another_label", "//@ skip", "//@ ensures \\result === \"x //@ lean-module\"", "export function refuteLabel(): string {", "  return \"//@ lean-module\";", "}", "",
  ].join("\n");
  const root = await project(t, { "src/label.test.ts": text });
  const copy = refuteCopy(readSourceText(join(root, "src/label.test.ts"), text, "typescript"), new Set([10]), typescript!);
  assert.ok("text" in copy, JSON.stringify(copy));
  assert.deepEqual(copy.text.split("\n").filter((line, index) => line !== text.split("\n")[index]), ["//  lean-module labelspots", "//  skip"]);
  // The real pinned lsc, where pdd-kit installed it on this machine, run as pdd-kit runs it.
  const lsc = lscPackage(lscPin.version, join(installedTools, "lemmascript", lscPin.version)).entry;
  const extract = async (name: string, body: string) => {
    await writeFile(join(root, "src", name), body);
    return (JSON.parse((await execFileAsync(process.execPath, [lsc, "extract", join(root, "src", name)], { cwd: root, env: { ...process.env, LSC_RUN_LOG: "false" } })).stdout) as { functions: unknown[] }).functions;
  };
  const skipOff = await extract("skipoff.test.ts", text.replace("//@ skip", "//  skip"));
  assert.equal(JSON.stringify(await extract("copy.test.ts", copy.text)), JSON.stringify(skipOff), "lsc reads the copy exactly as the test file with its //@ skip off");
  assert.deepEqual((skipOff as { name: string; ensures: string[] }[]).map(fn => [fn.name, fn.ensures]), [["spotLabel", ["\\result === \"//@ lean-module\""]], ["refuteLabel", ["\\result === \"x //@ lean-module\""]]]);
  for (const [line, holder] of [[11, "//@ ensures \\result === \"//@ lean-module other\""], [13, "  return \"//@ lean-module other\";"], [1, "const note = 1; //@ lean-module labelspots"]] as const) {
    const lines = text.split("\n");
    lines[line - 1] = holder;
    const refused = refuteCopy(readSourceText(join(root, "src/label.test.ts"), lines.join("\n"), "typescript"), new Set([10]), typescript!);
    assert.deepEqual(refused, { problem: `line ${line} holds \`//@ lean-module <name>\` other than as a comment line of its own, which lsc reads as the name of the files it writes, so a copy can't be generated without writing over the test file's own generated files or changing what it states` }, holder);
  }
  // A line of a template nested in another's ${} is the template's text, however a directive it starts looks.
  const nested = (line: string) => [...text.split("\n").slice(0, 15), "export function nestedLabel(): string {", "  return `${`text", line, "tail`}`;", "}", ""].join("\n");
  assert.deepEqual(refuteCopy(readSourceText(join(root, "src/label.test.ts"), nested("//@ lean-module target"), "typescript"), new Set([10]), typescript!), { problem: "line 18 holds `//@ lean-module <name>` other than as a comment line of its own, which lsc reads as the name of the files it writes, so a copy can't be generated without writing over the test file's own generated files or changing what it states" });
  assert.deepEqual(refuteCopy(readSourceText(join(root, "src/label.test.ts"), nested("//@ skip"), "typescript"), new Set([10, 18]), typescript!), { problem: "line 18 holds a refuted SPOT's `//@ skip` that TypeScript doesn't read as a comment, so a copy with it off would change what the test file states" });
  assert.deepEqual(refuteCopy(readSourceText(join(root, "src/label.test.ts"), text, "typescript"), new Set([10]), undefined), { problem: "TypeScript's compiler, which lsc carries, isn't on PATH, so which lines are comments can't be read" });
});

test("LemmaScript: the refuted-SPOT check's copy keeps each line end as written, so a string holding U+2028 or U+2029 and a file with \\r\\n read as the test file does", { skip: needsTypeScript }, async t => {
  // TypeScript ends a line at U+2028 and U+2029 but keeps them in a string; written back as \n, each would end the string.
  const text = [
    "// pdd_spot: the separators", "//@ ensures \\result === 2", "export function spotSeparators(): number {", "  return \"a\u2028b\u2029c\".split(\"b\").length;", "}", "",
    "// pdd_refute: one_piece", "//@ skip", "//@ ensures \\result === 1", "export function refuteSeparators(): number {", "  return spotSeparators();", "}", "",
  ].join("\r\n");
  const root = await project(t, { "src/separators.test.ts": text });
  const source = readSourceText(join(root, "src/separators.test.ts"), text, "typescript");
  assert.deepEqual(source.lines.slice(3, 6), ["  return \"a", "b", "c\".split(\"b\").length;"], "the string's separators end lines, as TypeScript counts them");
  const copy = refuteCopy(source, new Set([10]), typescript!);
  assert.ok("text" in copy, JSON.stringify(copy));
  assert.equal(copy.text, text.replace("//@ skip", "//  skip"), "every other byte is the test file's");
  const parsed = typescript!.createSourceFile("copy.ts", copy.text, typescript!.ScriptTarget.Latest, true) as unknown as { parseDiagnostics: unknown[] };
  assert.deepEqual(parsed.parseDiagnostics, []);
});

test("LemmaScript: an import of a file the gate checks only under another name isn't credited with its proof, since each name reads its own imports from where it puts the file", { skip: needsTypeScript || (process.platform === "win32" && "a link to a file needs privileges on Windows") }, async t => {
  const root = await project(t, {
    "package.json": "{}\n", "lakefile.lean": "",
    "lib/bump.ts": "//@ ensures \\result >= x\nexport function bump(x: number): number {\n  return x + 1;\n}\n",
    "lib/bump.def.lean": "", "lib/bump.proof.lean": "",
    "other/price.ts": "import { bump } from \"./bump\";\n\n//@ ensures \\result >= x\nexport function total(x: number): number {\n  return bump(x);\n}\n",
    "other/price.def.lean": "", "other/price.proof.lean": "", "other/price.types.lean": "",
  });
  // other/bump.ts is lib/bump.ts reached from another folder: its own imports would resolve from other/, not lib/.
  await symlink(join(root, "lib", "bump.ts"), join(root, "other", "bump.ts"), "file");
  const answers = {
    extract: { "price.ts": { functions: [fn("total")], externs: [extern("bump", ["\\result >= x"])] }, "bump.ts": { functions: [{ ...fn("bump"), ensures: ["\\result >= x"] }], externs: [] } },
    audit: { price: [...provedAudit("price", "total", ["propext", "bump_spec"]), record("bump_spec", "«price.types»", "axiom", { axioms: ["bump_spec"] })], bump: provedAudit("bump", "bump") },
  };
  const result = await lemmascriptTrust({ files: [join(root, "other/price.ts"), join(root, "lib/bump.ts")], root, auditProgram: "PddKitAudit.lean", run: fakeRun(answers), typescript: typescript! });
  assert.doesNotMatch(result.text, /^proven {5}bump {2}imported from/m, result.text);
  assert.match(result.text, /^MISSING {4}imported bump, which this gate checks only as lib\/bump\.ts, another name of that source, which reads its own imports from where that name puts it /m, result.text);
});

test("trust-gate's body is what TypeScript's compiler emits from the code `pdd-kit tool <backend> trust` runs (node scripts/trust-gate.ts writes it again)", async () => {
  assert.equal(await readFile(trustGateBody, "utf8"), await emittedTrustGateBody());
});

test("trust-gate's body holds F*'s license in full, since it carries the scan that adapts F*'s lexer, so a project that commits only the gate holds the license too", async () => {
  const license = (await readFile(new URL("../fstar-kit/LICENSE-FStar.txt", trustGateBody), "utf8")).replace(/\r\n/g, "\n").trimEnd();
  const body = await readFile(trustGateBody, "utf8");
  assert.ok(body.includes("// backends/fstar-kit/fstar-lexer.ts\n"), "the gate carries the scan's lexer");
  const comment = `/* src/backends/fstar-kit/LICENSE-FStar.txt, the license the code above from src/backends/fstar-kit comes under:\n\n${license}\n*/\n`;
  assert.ok(body.includes(comment));
  for (const backend of ["pulse-c", "pulse-csharp", "lemmascript"] as const) {
    const script = await trustGateScript(new Set([backend]));
    assert.ok(script.includes("// backends/fstar-kit/fstar-lexer.ts\n") && script.includes(comment), `the gate written for ${backend} holds the scan's lexer and F*'s license`);
  }
});

test("the bundler gives each module a scope of its own after the modules it imports, binds imports by name and alias, keeps one import per Node module, and stops on any other import", () => {
  const emitted = new Map([
    ["entry.js", ["import { join } from \"node:path\";", "import { helper as help, shared } from \"./lib/helper.js\";", "const local = 1;", "export function go() { return help(join(\"a\")) + shared + local; }", ""].join("\n")],
    ["lib/helper.js", ["import { join, dirname } from \"node:path\";", "const local = 2;", "function helper(x) { return dirname(join(x)) + local; }", "export const shared = 3;", "export { helper };", ""].join("\r\n")],
  ]);
  const bundle = bundleEmitted(emitted, "entry.js");
  assert.match(bundle, /^import \{ dirname, join \} from "node:path";\n/);
  assert.ok(bundle.indexOf("// lib/helper.ts") < bundle.indexOf("// entry.ts"), "a module comes after what it imports");
  assert.match(bundle, /const \{ helper: help, shared \} = module_lib_helper;/);
  assert.match(bundle, /return \{ shared, helper \};/);
  assert.match(bundle, /\nconst trustGateModule = module_entry;\nexport \{ trustGateModule \};\n$/);
  assert.throws(() => bundleEmitted(new Map([["entry.js", "import ts from \"typescript\";\n"]]), "entry.js"), /entry\.js imports something trust-gate\.mjs can't carry: import ts from "typescript";/);
  assert.throws(() => bundleEmitted(new Map([["entry.js", "import { a } from \"./missing.js\";\n"]]), "entry.js"), /missing\.js wasn't emitted/);
});

test("the bundler refuses a name one scope of the body declares twice: a module's two functions, an import and a declaration, two modules under one name, or two Node imports", () => {
  const bundle = (files: Record<string, string>) => bundleEmitted(new Map(Object.entries(files)), "entry.js");
  assert.throws(() => bundle({ "entry.js": "export function f() { return 1; }\nfunction f() { return 2; }\n" }), /module_entry's scope declares f twice/);
  assert.throws(() => bundle({ "entry.js": "export function f() { return 1; }\ntry { var f = 2; } catch { }\n" }), /module_entry's scope declares f twice/, "a var in a block belongs to the scope around it");
  assert.doesNotThrow(() => bundle({ "entry.js": "export function f() { var f = 2; return f; }\nexport class C { m() { var f = 3; return f; } }\n" }), "but not one in a function or method of its own");
  assert.throws(() => bundle({ "a.js": "export const f = 1;\n", "entry.js": 'import { f } from "./a.js";\nfunction f() { return 2; }\nexport const g = f;\n' }), /module_entry's scope declares f twice/);
  assert.throws(() => bundle({ "a_b.js": "export const x = 1;\n", "a/b.js": "export const y = 2;\n", "entry.js": 'import { x } from "./a_b.js";\nimport { y } from "./a/b.js";\nexport const z = x + y;\n' }), /the gate's top level declares module_a_b twice/);
  assert.throws(() => bundle({ "a.js": 'import { join } from "node:path/posix";\nexport const p = join;\n', "entry.js": 'import { p } from "./a.js";\nimport { join } from "node:path";\nexport const q = [p, join];\n' }), /the gate's top level declares join twice/);
});

test("the trust gate a project commits imports only Node's own modules, parses, and refuses arguments it can't read, or a backend it doesn't serve, with exit 2, saying first what is wrong and then how to call it", async t => {
  const script = await trustGateScript(new Set(["lemmascript", "pulse-c", "pulse-csharp"]));
  assert.deepEqual([...new Set([...script.matchAll(/^import .* from "([^"]+)";$/gm)].map(found => found[1]!.split(":")[0]))], ["node"]);
  const dir = await project(t, { "trust-gate.mjs": script });
  await execFileAsync(process.execPath, ["--check", join(dir, "trust-gate.mjs")]);
  // Each mistake is said first, on stderr, then how to call the gate for that backend alone; for no backend or one it
  // doesn't serve, how to call it for every backend it serves.
  const call = (...args: string[]) => execFileAsync(process.execPath, [join(dir, "trust-gate.mjs"), ...args]).then(result => ({ code: 0, out: result.stdout, err: result.stderr }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: error.stdout, err: error.stderr }));
  const lemmascript = "usage: node .github/pdd-kit/trust-gate.mjs lemmascript [--root <dir>] [--audit <PddKitAudit.lean>] <file.ts>...\n";
  const pulseC = /^usage: node \.github\/pdd-kit\/trust-gate\.mjs pulse-c \[--root <dir>\] \[--whole\] --run <out> <file\.c>\.\.\. .*\n$/m;
  const pulseCsharp = /^usage: node \.github\/pdd-kit\/trust-gate\.mjs pulse-csharp \[--root <dir>\] --out <out> --palcs <pal-csharp checkout> .*\n$/m;
  for (const [args, says, usage] of [
    [["lemmascript"], "trust-gate lemmascript needs the .ts files to check.\n", lemmascript],
    [["lemmascript", "--audit"], "--audit needs the audit program, PddKitAudit.lean.\n", lemmascript],
    [["lemmascript", "--files", "a.ts"], "trust-gate lemmascript has no option --files.\n", lemmascript],
    [["lemmascript", "--root"], "--root needs the repository's folder.\n", lemmascript],
    [["pulse-c"], "trust-gate pulse-c needs a --run <out> and the .c files of that run.\n", pulseC],
    [["pulse-c", "--run"], "--run needs a value.\n", pulseC],
    [["pulse-c", "a.c"], "trust-gate pulse-c reads a.c only after a --run <out>, which names the folder PAL writes that run's modules into.\n", pulseC],
    [["pulse-c", "--run", "out"], /^--run \S+out needs the \.c files PAL translates in that run\.\n/, pulseC],
    [["pulse-c", "--wholes", "--run", "out", "a.c"], "trust-gate pulse-c has no option --wholes.\n", pulseC],
    [["pulse-csharp", "a.cs"], "trust-gate pulse-csharp needs --out <out> and --palcs <pal-csharp checkout>.\n", pulseCsharp],
    [["pulse-csharp", "--out", "o", "--palcs", "p"], "trust-gate pulse-csharp needs the .cs files to check.\n", pulseCsharp],
    [["pulse-csharp-files"], "trust-gate pulse-csharp-files needs one project file, <project.csproj>.\n", "usage: node .github/pdd-kit/trust-gate.mjs pulse-csharp-files <project.csproj>\n"],
  ] as const) {
    const run = await call(...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.out, "", `${args.join(" ")}: nothing on stdout`);
    if (typeof says === "string") assert.ok(run.err.startsWith(says), `${args.join(" ")}: ${run.err}`);
    else assert.match(run.err, says, args.join(" "));
    if (typeof usage === "string") assert.ok(run.err.endsWith(usage), `${args.join(" ")}: ${run.err}`);
    else assert.match(run.err, usage, args.join(" "));
  }
  for (const [args, says] of [
    [["verus", "--crate", "."], /^trust-gate\.mjs serves lemmascript, pulse-c, pulse-csharp, not verus\. Add it with `pdd-kit tool verus trust-gate` and commit the file it writes\.\n/],
    [["dafny"], /^trust-gate\.mjs serves lemmascript, pulse-c, pulse-csharp, not dafny\.\n/],
    [[], /^trust-gate\.mjs needs the backend to check first\.\n/],
    [["constructor", "--root"], /^trust-gate\.mjs serves lemmascript, pulse-c, pulse-csharp, not constructor\.\n/],
    [["toString"], /^trust-gate\.mjs serves lemmascript, pulse-c, pulse-csharp, not toString\.\n/],
  ] as const) {
    const unserved = await execFileAsync(process.execPath, [join(dir, "trust-gate.mjs"), ...args]).then(() => ({ code: 0, err: "" }), (error: { code: number; stderr: string }) => ({ code: error.code, err: error.stderr }));
    assert.equal(unserved.code, 2, args.join(" "));
    assert.match(unserved.err, says, args.join(" "));
    assert.match(unserved.err, /\nusage: node \.github\/pdd-kit\/trust-gate\.mjs lemmascript .*\n {7}node \.github\/pdd-kit\/trust-gate\.mjs pulse-c .*\n {7}node \.github\/pdd-kit\/trust-gate\.mjs pulse-csharp .*\n$/, `${args.join(" ")}: the usage of each backend it serves`);
  }
});

test("trust-gate.mjs --help or -h alone, or right after a backend it serves, prints how to call it on stdout and exits 0; anywhere else it is a mistake that exits 2, never a pass; the header lists the same calls", async t => {
  const script = await trustGateScript(new Set(["lemmascript", "pulse-c", "pulse-csharp", "verus"]));
  const dir = await project(t, { "trust-gate.mjs": script });
  const call = (...args: string[]) => execFileAsync(process.execPath, [join(dir, "trust-gate.mjs"), ...args], { cwd: dir }).then(result => ({ code: 0, out: result.stdout, err: result.stderr }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: error.stdout, err: error.stderr }));
  const every = [
    "node .github/pdd-kit/trust-gate.mjs lemmascript [--root <dir>] [--audit <PddKitAudit.lean>] <file.ts>...",
    "node .github/pdd-kit/trust-gate.mjs pulse-c [--root <dir>] [--whole] --run <out> <file.c>... [--spec <pal_specs.h> [--spec-out <out>]]... [--run <out> ...]...",
    "node .github/pdd-kit/trust-gate.mjs pulse-csharp [--root <dir>] --out <out> --palcs <pal-csharp checkout> [--project <project.csproj>] <file.cs>...",
    "node .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]",
  ];
  const all = `usage: ${every.join("\n       ")}\n`;
  for (const args of [["--help"], ["-h"]]) assert.deepEqual(await call(...args), { code: 0, out: all, err: "" }, args.join(" "));
  // Help after a word that isn't a backend the gate serves is no help call: the word is refused, with every usage.
  for (const [args, says] of [[["dafny", "--help"], "trust-gate.mjs serves lemmascript, pulse-c, pulse-csharp, verus, not dafny."], [["--whole", "--help"], "trust-gate.mjs serves lemmascript, pulse-c, pulse-csharp, verus, not --whole."], [["constructor", "-h"], "trust-gate.mjs serves lemmascript, pulse-c, pulse-csharp, verus, not constructor."], [["--help", "-h"], "--help asks for the usage alone: give it by itself, or right after the backend, never in a call that checks something."]] as const) {
    assert.deepEqual(await call(...args), { code: 2, out: "", err: `${says}\n${all}` }, args.join(" "));
  }
  for (const [args, usage] of [[["pulse-c", "--help"], every[1]], [["pulse-c", "-h"], every[1]], [["verus", "--help"], every[3]], [["verus", "-h"], every[3]]] as const) {
    assert.deepEqual(await call(...args), { code: 0, out: `usage: ${usage}\n`, err: "" }, args.join(" "));
  }
  // A gate's exit 0 means it checked: a help word in a call that checks something, as an option's value or a file,
  // makes the call a mistake.
  for (const [args, word] of [[["pulse-c", "--run", "out", "a.c", "-h"], "-h"], [["pulse-c", "--run", "out", "-h", "a.c"], "-h"], [["lemmascript", "--root", "--help", "a.ts"], "--help"], [["lemmascript", "a.ts", "-h"], "-h"], [["verus", "--crate", "-h"], "-h"], [["verus", "--files", "-h"], "-h"], [["verus", "--crate", ".", "--help"], "--help"]] as const) {
    const run = await call(...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.out, "", args.join(" "));
    assert.match(run.err, new RegExp(`^(trust-gate\\.mjs verus: )?${word} asks for the usage alone: give it by itself`), `${args.join(" ")}: ${run.err}`);
  }
  for (const usage of every) assert.ok(script.includes(`\n//   ${usage}\n`), `the header lists ${usage}`);
  assert.ok(script.includes("\n//   node .github/pdd-kit/trust-gate.mjs --help\n"), "and --help");
});

/** `pdd-kit tool <backend> trust-gate` with `args`, writing into `dir`'s .github/pdd-kit. */
async function writeGate(dir: string, backend: string, ...args: string[]): Promise<{ code: number; out: string }> {
  const out: string[] = [];
  const code = await runTool(backend, "trust-gate", ["--dir", join(dir, ".github", "pdd-kit"), ...args], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(60_000));
  return { code, out: out.join("") };
}
const gateOf = (dir: string) => readFile(join(dir, ".github", "pdd-kit", "trust-gate.mjs"), "utf8");

test("pdd-kit tool <backend> trust-gate adds its backend to the one trust gate (and for LemmaScript Lean's audit program), keeps the ones it served, says when it is current, and --check exits 1 unless it serves the backend and is current", async t => {
  const dir = await project(t, {});
  assert.equal((await writeGate(dir, "pulse-c", "--check")).code, 1);
  assert.match((await writeGate(dir, "pulse-c")).out, /^Wrote .*trust-gate\.mjs for pulse-c\.\nCommit it: each backend's CI step runs `node \.github\/pdd-kit\/trust-gate\.mjs <backend> …`/);
  const pulseCsharp = await writeGate(dir, "pulse-csharp", "--check");
  assert.equal(pulseCsharp.code, 1, "it serves only the backends it was written for");
  assert.match(pulseCsharp.out, /trust-gate\.mjs serves pulse-c, not pulse-csharp, so that backend's CI step fails: write it again with `pdd-kit tool pulse-csharp trust-gate` and commit it, which adds pulse-csharp\./);
  assert.match((await writeGate(dir, "pulse-csharp")).out, /^Rewrote .*trust-gate\.mjs for pulse-c, pulse-csharp\./);
  assert.equal((await writeGate(dir, "pulse-c", "--check")).code, 0, "and still serves pulse-c");
  assert.equal((await writeGate(dir, "lemmascript", "--check")).code, 1);
  assert.match((await writeGate(dir, "lemmascript")).out, /^Rewrote .*trust-gate\.mjs, .*PddKitAudit\.lean and .*lemmascript-lock\.json for lemmascript, pulse-c, pulse-csharp\./);
  assert.equal(await readFile(join(dir, ".github", "pdd-kit", "PddKitAudit.lean"), "utf8"), await readFile(new URL("../src/backends/lean-kit/PddKitAudit.lean", import.meta.url), "utf8"));
  assert.match((await writeGate(dir, "pulse-c")).out, /is the current trust gate for lemmascript, pulse-c, pulse-csharp\./);
  await writeFile(join(dir, ".github", "pdd-kit", "trust-gate.mjs"), (await gateOf(dir)).replace("trust account: justified", "trust account: agrees"));
  assert.equal((await writeGate(dir, "pulse-c", "--check")).code, 1);
  assert.match((await writeGate(dir, "pulse-c")).out, /^Rewrote .*for lemmascript, pulse-c, pulse-csharp\./, "a stale gate keeps every backend it served");
});

test("a mixed project's one trust gate serves Verus and LemmaScript with both bodies, and a single-backend project's carries only its own", async t => {
  const mixed = await project(t, {});
  assert.equal((await writeGate(mixed, "verus")).code, 0);
  assert.match((await writeGate(mixed, "lemmascript")).out, /for lemmascript, verus\./);
  const both = await gateOf(mixed);
  assert.match(both, /^\/\/ pdd-kit trust gate for: lemmascript, verus$/m);
  assert.match(both, /const kitGate = /);
  assert.match(both, /const verusGate = /);
  await execFileAsync(process.execPath, ["--check", join(mixed, ".github", "pdd-kit", "trust-gate.mjs")]);
  const run = (dir: string, ...args: string[]) => execFileAsync(process.execPath, [join(dir, ".github", "pdd-kit", "trust-gate.mjs"), ...args], { cwd: dir }).then(() => ({ code: 0, out: "", err: "" }), (error: { code: number; stdout: string; stderr: string }) => ({ code: error.code, out: error.stdout, err: error.stderr }));
  const verusRun = await run(mixed, "verus", "--crate", join(mixed, "no-crate"));
  assert.equal(verusRun.code, 2);
  assert.match(verusRun.err, /^trust-gate\.mjs verus: --crate \S+no-crate isn't a folder\.\n/, "verus reaches Verus's gate");
  const kitRun = await run(mixed, "lemmascript");
  assert.equal(kitRun.code, 2);
  assert.match(kitRun.err, /^trust-gate lemmascript needs the \.ts files to check\.\nusage: node \.github\/pdd-kit\/trust-gate\.mjs lemmascript /, "lemmascript reaches the shared gate");
  assert.equal((await run(mixed, "pulse-c", "--run", "out", "a.c")).code, 2, "pulse-c isn't served");
  for (const [only, has, hasnt] of [["verus", /const verusGate = /, /kitGate|trustGateModule/], ["lemmascript", /const kitGate = /, /verusGate|checkTrust/]] as const) {
    const dir = await project(t, {});
    assert.equal((await writeGate(dir, only)).code, 0);
    const gate = await gateOf(dir);
    assert.match(gate, has, only);
    assert.doesNotMatch(gate, hasnt, `${only}: no other backend's code`);
    assert.ok(gate.length < both.length, `${only}: smaller than the mixed gate`);
  }
});

/**
 * A trust-check.mjs as an earlier pdd-kit wrote it for Verus: its opening comment, its code, and the line that runs it,
 * which named the release by its version, and later as the release itself.
 */
const retiredCheck = (newline = "\n", release = "\"0.2026.11.29.f823b28\"") => [
  "// Verus's trust account of a crate, checked the way `pdd-kit tool verus vir` checks it: it runs Verus with --log vir on",
  "import { join } from \"node:path\";",
  "async function checkTrust() { return 0; }",
  `process.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, ${release});`,
  "",
].join(newline);
const releaseLine = '{"version":"0.2026.11.29.f823b28","sha256":"1cb9ec46bb68674a46697f1abb50b2471eda7bd91604cc5fca616821678acb16","windows":{"sha256":"40e564b0cb5d2407185a1f0a8c5598734ca2c13878284b53b055fe9cc13002e4"}}';

/**
 * The advice for a trust-check.mjs that looks like an earlier pdd-kit's, in a project at `dir`, as a pattern: with the step
 * that adds Verus to the gate when it doesn't serve Verus yet.
 */
const retiredAdvice = (dir: string, servesVerus: boolean) => {
  const retired = join(dir, ".github", "pdd-kit", "trust-check.mjs");
  // The file as one shell word: on Windows its path, with backslashes and a drive's colon, is in single quotes.
  const word = process.platform === "win32" ? `'${retired}'` : retired;
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${escape(retired)} looks like the trust check an earlier pdd-kit wrote for Verus\\. pdd-kit doesn't remove it, since it may hold checks of your own\\. To retire it: ${servesVerus ? "" : "add Verus to the gate with `pdd-kit tool verus trust-gate`; "}change your CI's Verus step from \`node \\.github/pdd-kit/trust-check\\.mjs --crate CRATE\` to \`node \\.github/pdd-kit/trust-gate\\.mjs verus --crate CRATE\` and check that it passes; move any checks of your own from it into your CI; remove it with \`git rm ${escape(word)}\`\\. While it is there, the trust gate's --check fails\\.`);
};

test("pdd-kit never removes a trust-check.mjs that looks like an earlier pdd-kit's, edited in the middle or not, nor adds Verus for it: writing the gate names it, with the call that replaces it and the command that removes it, and --check fails until it's gone", async t => {
  const edited = retiredCheck().replace("async function checkTrust() { return 0; }", "async function checkTrust() { await ourOwnLicenseCheck(); return 0; }");
  for (const retired of [retiredCheck(), retiredCheck("\r\n"), retiredCheck("\n", releaseLine), edited]) {
    const dir = await project(t, { ".github/pdd-kit/trust-check.mjs": retired });
    const check = await writeGate(dir, "lemmascript", "--check");
    assert.equal(check.code, 1);
    assert.match(check.out, retiredAdvice(dir, false), "the preview names it, with adding Verus first");
    const written = await writeGate(dir, "lemmascript");
    assert.equal(written.code, 0, written.out);
    assert.match(written.out, /for lemmascript\.\n/, "Verus isn't added for it");
    assert.match(written.out, retiredAdvice(dir, false));
    assert.equal(await readFile(join(dir, ".github", "pdd-kit", "trust-check.mjs"), "utf8"), retired, "left byte for byte");
    assert.match(await gateOf(dir), /^\/\/ pdd-kit trust gate for: lemmascript$/m);
    const leftover = await writeGate(dir, "lemmascript", "--check");
    assert.equal(leftover.code, 1, "not current while it is there");
    assert.match(leftover.out, retiredAdvice(dir, false));
    await rm(join(dir, ".github", "pdd-kit", "trust-check.mjs"));
    assert.equal((await writeGate(dir, "lemmascript", "--check")).code, 0, "current once the person removed it");
  }
});

test("the advice to retire an earlier trust-check.mjs fills in the repository's Verus crates, as git tracks them with [package.metadata.verus], and keeps CRATE only when it knows none", async t => {
  const verusCrate = "[package]\nname = \"c\"\n\n[package.metadata.verus]\nverify = true\n";
  const plainCrate = "[package]\nname = \"p\"\n";
  const say = async (files: Record<string, string>, git = true) => {
    const dir = await project(t, { ".github/pdd-kit/trust-check.mjs": retiredCheck(), ...files });
    if (git) {
      execFileSync("git", ["init", "-q", dir]);
      execFileSync("git", ["-C", dir, "add", "-A"]);
    }
    return (await writeGate(dir, "verus", "--check")).out;
  };
  const step = (from: string, to: string) => `change your CI's Verus step from \`node .github/pdd-kit/trust-check.mjs --crate ${from}\` to \`node .github/pdd-kit/trust-gate.mjs verus --crate ${to}\``;
  assert.ok((await say({ "backend/Cargo.toml": verusCrate, "tools/Cargo.toml": plainCrate })).includes(`${step("backend", "backend")} and check that it passes;`), "one crate: filled in");
  assert.ok((await say({ "Cargo.toml": verusCrate })).includes(`${step(".", ".")} and check that it passes;`), "the crate at the top");
  const two = await say({ "core/Cargo.toml": verusCrate, "my crate/Cargo.toml": verusCrate });
  assert.ok(two.includes(`${step("CRATE", "CRATE")} for each of its crates, here \`node .github/pdd-kit/trust-gate.mjs verus --crate core\` and \`node .github/pdd-kit/trust-gate.mjs verus --crate 'my crate'\`, and check that it passes;`), two);
  assert.ok((await say({ "-tool/Cargo.toml": verusCrate })).includes(`${step("./-tool", "./-tool")} and check that it passes;`), "a folder named like an option stays a folder");
  assert.ok((await say({ "backend/Cargo.toml": plainCrate })).includes(`${step("CRATE", "CRATE")} and check that it passes;`), "no Verus crate known");
  assert.ok((await say({ "backend/Cargo.toml": verusCrate }, false)).includes(`${step("CRATE", "CRATE")} and check that it passes;`), "outside a git repository, none is known");
});

test("the advice to retire an earlier trust-check.mjs keeps CRATE when a crate folder git lists isn't UTF-8, rather than name only the others", { skip: process.platform === "linux" ? false : "only Linux keeps a file name's bytes whatever they are" }, async t => {
  const verusCrate = "[package]\nname = \"c\"\n\n[package.metadata.verus]\nverify = true\n";
  const dir = await project(t, { ".github/pdd-kit/trust-check.mjs": retiredCheck(), "core/Cargo.toml": verusCrate });
  // The folder "c\xff": a name Linux keeps as its bytes, which git lists as they are and UTF-8 can't decode.
  const odd = Buffer.concat([Buffer.from(`${dir}/`), Buffer.from([0x63, 0xff])]);
  await mkdir(odd);
  await writeFile(Buffer.concat([odd, Buffer.from("/Cargo.toml")]), verusCrate);
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "add", "-A"]);
  const out = (await writeGate(dir, "verus", "--check")).out;
  assert.ok(out.includes("change your CI's Verus step from `node .github/pdd-kit/trust-check.mjs --crate CRATE` to `node .github/pdd-kit/trust-gate.mjs verus --crate CRATE` and check that it passes;"), out);
});

test("the advice to retire an earlier trust-check.mjs, and what writing the gate says, print a crate's folder and the gate's own quoted, with a control in either escaped", { skip: process.platform === "win32" ? "a name with a control character is a POSIX name" : false }, async t => {
  const verusCrate = "[package]\nname = \"c\"\n\n[package.metadata.verus]\nverify = true\n";
  const dir = await project(t, { ".github/pdd-kit/trust-check.mjs": retiredCheck(), "crates/ring\u001b[2Jing/Cargo.toml": verusCrate });
  execFileSync("git", ["init", "-q", dir]);
  execFileSync("git", ["-C", dir, "add", "-A"]);
  const check = await writeGate(dir, "verus", "--check");
  assert.match(check.out, /--crate "'crates\/ring\\u001b\[2Jing'"/);
  assert.doesNotMatch(check.out, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
  // The gate written into a folder named with a bell: what writing it and checking it say names that folder quoted.
  const ringing = join(dir, "gate\u0007s");
  const writeAt = async () => {
    const out: string[] = [];
    const code = await runTool("verus", "trust-gate", ["--dir", ringing], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(60_000));
    return { code, out: out.join("") };
  };
  const written = await writeAt();
  assert.equal(written.code, 0, written.out);
  assert.match(written.out, /gate\\u0007s/);
  assert.doesNotMatch(written.out, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
  const current = await writeAt();
  assert.match(current.out, /gate\\u0007s\/trust-gate\.mjs" is the current trust gate for verus\./);
  assert.doesNotMatch(current.out, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
});

test("a trust-check.mjs pdd-kit didn't write is the project's own: writing the gate leaves it, doesn't name it, and doesn't add Verus for it", async t => {
  for (const text of ["// our own release check\nconsole.log(1);\n", retiredCheck().replace("process.exitCode = await checkTrust", "process.exitCode = await ourCheck"), `// a note\n${retiredCheck()}`]) {
    const dir = await project(t, { ".github/pdd-kit/trust-check.mjs": text });
    const written = await writeGate(dir, "pulse-c");
    assert.equal(written.code, 0);
    assert.doesNotMatch(written.out, /trust-check\.mjs/);
    assert.equal(await readFile(join(dir, ".github", "pdd-kit", "trust-check.mjs"), "utf8"), text, "left as it was");
    assert.match(await gateOf(dir), /^\/\/ pdd-kit trust gate for: pulse-c$/m, "no Verus added for it");
    assert.equal((await writeGate(dir, "pulse-c", "--check")).code, 0, "and the gate is current");
  }
});

test("a current gate with an earlier pdd-kit's trust-check.mjs beside it isn't current: --check names the file, and writing the gate again changes neither", async t => {
  const dir = await project(t, {});
  assert.equal((await writeGate(dir, "verus")).code, 0);
  const gate = await gateOf(dir);
  await writeFile(join(dir, ".github", "pdd-kit", "trust-check.mjs"), retiredCheck());
  const check = await writeGate(dir, "verus", "--check");
  assert.equal(check.code, 1);
  assert.match(check.out, /trust-gate\.mjs is current\. /);
  assert.match(check.out, retiredAdvice(dir, true), "a gate that serves Verus needs no step to add it");
  const written = await writeGate(dir, "verus");
  assert.equal(written.code, 0);
  assert.match(written.out, /trust-gate\.mjs is the current trust gate for verus\. /);
  assert.match(written.out, retiredAdvice(dir, true));
  assert.equal(await readFile(join(dir, ".github", "pdd-kit", "trust-check.mjs"), "utf8"), retiredCheck(), "left as it was");
  assert.equal(await gateOf(dir), gate, "the gate itself unchanged");
});

test("the committed gate's --help prints how to call it for each backend it serves and exits 0", async t => {
  const dir = await project(t, {});
  assert.equal((await writeGate(dir, "pulse-c")).code, 0);
  assert.equal((await writeGate(dir, "verus")).code, 0);
  for (const flag of ["--help", "-h"]) {
    const run = await execFileAsync(process.execPath, [join(dir, ".github", "pdd-kit", "trust-gate.mjs"), flag]);
    assert.equal(run.stdout, "usage: node .github/pdd-kit/trust-gate.mjs pulse-c [--root <dir>] [--whole] --run <out> <file.c>... [--spec <pal_specs.h> [--spec-out <out>]]... [--run <out> ...]...\n       node .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]\n", flag);
    assert.equal(run.stderr, "", flag);
  }
});

test("writing the trust gate for the backends in any order serves exactly those backends, carries each body only when one of them needs it and Lean's audit program only with LemmaScript, and --check passes exactly for a backend it serves", async t => {
  // What writing a backend's gate leaves in the folder depends only on the folder's files and the backend. So writing each
  // backend a gate doesn't serve yet into a copy of the folder of each set of backends reached, and finding the same files
  // for a set however it was reached, shows that every order of every set leaves that set's files, which are then checked
  // once per set.
  const filesOf = async (folder: string) => Object.fromEntries(await Promise.all((await readdir(folder)).sort().map(async name => [name, await readFile(join(folder, name), "utf8")])));
  const folders = new Map<string, string>();
  const files = new Map<string, Record<string, string>>();
  const sets: GateBackend[][] = [[]];
  let writes = 0;
  for (let at = 0; at < sets.length; at++) {
    const served = sets[at]!;
    for (const backend of gateBackends.filter(other => !served.includes(other))) {
      const folder = join(await project(t, {}), ".github", "pdd-kit");
      if (served.length) await cp(folders.get(served.join())!, folder, { recursive: true });
      assert.equal((await writeTrustGate(folder, backend)).exitCode, 0, `${served.join(" ")} then ${backend}`);
      writes++;
      const union = gateBackends.filter(other => other === backend || served.includes(other));
      const written = await filesOf(folder);
      const known = files.get(union.join());
      if (known) {
        // The names first, then the first file whose text differs, so a failure names it instead of printing every file.
        const step = `${served.join(" ")} then ${backend}: the files another order left for ${union.join(", ")}`;
        assert.deepEqual(Object.keys(written), Object.keys(known), step);
        assert.equal(Object.keys(known).find(name => written[name] !== known[name]), undefined, `${step}: the file named differs`);
      } else {
        folders.set(union.join(), folder);
        files.set(union.join(), written);
        sets.push(union);
      }
    }
  }
  assert.equal(writes, gateBackends.length * 2 ** (gateBackends.length - 1), "each backend written into the folder of each set that doesn't serve it, the empty one included");
  assert.equal(sets.length - 1, 2 ** gateBackends.length - 1, "every non-empty set of the gate backends");
  for (const served of sets.slice(1)) {
    const folder = folders.get(served.join())!;
    const gate = files.get(served.join())!["trust-gate.mjs"]!;
    assert.match(gate, new RegExp(`^// pdd-kit trust gate for: ${served.join(", ")}$`, "m"), `${served.join(" ")}: the union, never fewer`);
    assert.equal(/^const kitGate = /m.test(gate), served.some(backend => backend !== "verus"), `${served.join(" ")}: the shared body`);
    assert.equal(/^const verusGate = /m.test(gate), served.includes("verus"), `${served.join(" ")}: Verus's body`);
    assert.equal("PddKitAudit.lean" in files.get(served.join())!, served.includes("lemmascript"), `${served.join(" ")}: the audit program`);
    for (const backend of gateBackends) assert.equal((await writeTrustGate(folder, backend, true)).exitCode, served.includes(backend) ? 0 : 1, `${served.join(" ")}: --check for ${backend}`);
    await execFileAsync(process.execPath, ["--check", join(folder, "trust-gate.mjs")]);
  }
});

test("pdd-kit tool <backend> trust-gate without --dir writes and checks .github/pdd-kit in the repository's top folder, from any folder inside it", async t => {
  const dir = await project(t, { ".git/HEAD": "ref: refs/heads/main\n", "backend/src/lib.rs": "" });
  const inside = join(dir, "backend", "src");
  const cwd = process.cwd();
  process.chdir(inside);
  try {
    for (const [backend, tool, file] of [["pulse-c", "trust-gate", "trust-gate.mjs"], ["verus", "trust-gate", "trust-gate.mjs"]] as const) {
      const out: string[] = [];
      assert.equal(await runTool(backend, tool, [], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(60_000)), 0, out.join(""));
      assert.ok(existsSync(join(dir, ".github", "pdd-kit", file)), `${backend} ${tool}: at the top folder`);
      assert.equal(await runTool(backend, tool, ["--check"], { out: () => {}, err: () => {} }, AbortSignal.timeout(60_000)), 0, `${backend} ${tool} --check`);
    }
    assert.ok(!existsSync(join(inside, ".github")), "never in the current folder");
  } finally {
    process.chdir(cwd);
  }
});

test("a gate that would serve no backend is never written", async () => {
  await assert.rejects(trustGateScript(new Set()), /a trust gate serves at least one backend/);
});

test("pdd-kit never writes or checks the trust gate through a symbolic link a repository commits: a linked gate, audit program, or folder on the way is refused, naming it, and what it points to is left as it was", { skip: needsLinks }, async t => {
  const outside = temporary("pdd-kit-gate-outside-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  const cases: [string, (dir: string) => Promise<string>, string][] = [
    ["the gate", async dir => {
      await writeFile(join(outside, "victim.txt"), "precious\n");
      await mkdir(join(dir, ".github", "pdd-kit"), { recursive: true });
      await symlink(join(outside, "victim.txt"), join(dir, ".github", "pdd-kit", "trust-gate.mjs"));
      return join(dir, ".github", "pdd-kit", "trust-gate.mjs");
    }, "pulse-c"],
    ["Lean's audit program", async dir => {
      await writeFile(join(outside, "victim.lean"), "precious\n");
      await mkdir(join(dir, ".github", "pdd-kit"), { recursive: true });
      await symlink(join(outside, "victim.lean"), join(dir, ".github", "pdd-kit", "PddKitAudit.lean"));
      return join(dir, ".github", "pdd-kit", "PddKitAudit.lean");
    }, "lemmascript"],
    ["the gate's folder", async dir => {
      await mkdir(join(outside, "folder"), { recursive: true });
      await mkdir(join(dir, ".github"), { recursive: true });
      await symlink(join(outside, "folder"), join(dir, ".github", "pdd-kit"));
      return join(dir, ".github", "pdd-kit");
    }, "verus"],
    ["a folder on the way", async dir => {
      await mkdir(join(outside, "github"), { recursive: true });
      await symlink(join(outside, "github"), join(dir, ".github"));
      return join(dir, ".github");
    }, "pulse-csharp"],
  ];
  for (const [what, link, backend] of cases) {
    const dir = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
    const linked = await link(dir);
    const before = await readdir(outside, { recursive: true }).then(async names => Promise.all(names.sort().map(async name => [name, await readFile(join(outside, name), "utf8").catch(() => "(folder)")])));
    for (const args of [[], ["--check"]]) {
      const out: string[] = [];
      const err: string[] = [];
      const code = await runTool(backend, "trust-gate", ["--dir", join(dir, ".github", "pdd-kit"), ...args], { out: text => out.push(text), err: text => err.push(text) }, AbortSignal.timeout(60_000));
      const run = { code, out: err.join("") };
      assert.equal(run.code, 1, `${what} ${args.join(" ")}: ${run.out}`);
      assert.equal(out.join(""), "", `${what} ${args.join(" ")}: the refusal goes to stderr, as scaffold's does`);
      assert.ok(run.out.startsWith(`${backend} trust-gate couldn't run: ${linked} is a symbolic link. pdd-kit never writes or checks the trust gate through a link, since a link in a repository can point anywhere: replace it with a real ${what === "the gate" || what === "Lean's audit program" ? "file" : "folder"}, then run this again.`), `${what} ${args.join(" ")}: ${run.out}`);
    }
    const after = await readdir(outside, { recursive: true }).then(async names => Promise.all(names.sort().map(async name => [name, await readFile(join(outside, name), "utf8").catch(() => "(folder)")])));
    assert.deepEqual(after, before, `${what}: what the link points to is left as it was`);
  }
});

test("a gate that holds other text is stale on its own text: the audit program beside it is never read", { skip: process.platform === "win32" && "Windows has no pipes in a folder" }, async t => {
  const dir = await project(t, {});
  const folder = join(dir, ".github", "pdd-kit");
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "trust-gate.mjs"), "// pdd-kit trust gate for: lemmascript\n");
  // A pipe with no writer where the audit program goes: reading it would wait for a writer that never comes, so the check
  // runs in a process of its own, which a reading stopped by the deadline ends.
  const made = spawnSync("mkfifo", [join(folder, "PddKitAudit.lean")], { encoding: "utf8" });
  assert.equal(made.status, 0, `mkfifo made no pipe: ${made.error ?? made.stderr}`);
  const check = spawnSync(process.execPath, [fileURLToPath(new URL("../bin/pdd-kit.mjs", import.meta.url)), "tool", "lemmascript", "trust-gate", "--dir", folder, "--check"], { encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL" });
  assert.equal(check.signal, null, "the check waited on the audit program");
  assert.equal(check.status, 1, `${check.stdout}${check.stderr}`);
  assert.match(check.stdout, /trust-gate\.mjs isn't the trust gate this pdd-kit writes/);
});

test("a native module built from older sources stops the trust gate's writing, naming the module and how to rebuild it, and the gate keeps every backend it served", async t => {
  const natives = pathToFileURL(createRequire(import.meta.url).resolve("@githubnext/pdd-kit-natives")).href;
  // The native module as built before its contained read said which file it read, which gives the file's text alone, and
  // one whose kind lookup answers in a shape this PDD Kit doesn't take, as the gate asks of a trust-check.mjs beside it.
  // The read answers through a promise, as this module's does; an older one answering at once reads the same, awaited.
  const olderModules = [
    ["containedRead", "async (folder, parts) => (await containedRead(folder, parts))?.text ?? null", "a string, where this PDD Kit takes a file's text and which file it is"],
    ["containedKind", "() => 1", "a number, where this PDD Kit takes one of missing, file, folder, other"],
  ] as const;
  for (const [name, answer, said] of olderModules) {
    const dir = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
    assert.equal((await writeGate(dir, "lemmascript")).code, 0);
    assert.equal((await writeGate(dir, "verus")).code, 0);
    const before = await gateOf(dir);
    const older = join(temporary("pdd-kit-older-native-"), "older-native.mjs");
    await writeFile(older, [
      "import { registerHooks } from \"node:module\";",
      "registerHooks({ load(url, context, nextLoad) {",
      "  const loaded = nextLoad(url, context);",
      `  if (url !== ${JSON.stringify(natives)}) return loaded;`,
      `  return { ...loaded, source: String(loaded.source).replace(${JSON.stringify(`export { ${name} }`)}, ${JSON.stringify(`const older = ${answer};\nexport { older as ${name} }`)}) };`,
      "} });",
      "",
    ].join("\n"));
    const run = spawnSync(process.execPath, ["--import", pathToFileURL(older).href, fileURLToPath(new URL("../bin/pdd-kit.mjs", import.meta.url)), "tool", "lemmascript", "trust-gate", "--dir", join(dir, ".github", "pdd-kit")], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" });
    assert.equal(run.status, 1, `${name}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, new RegExp(`^lemmascript trust-gate couldn't run: reading the trust gate needs the native module built with this PDD Kit, so nothing was written\\.\\nPDD Kit's native module doesn't match this PDD Kit, as one built from older sources doesn't: its ${name} gave ${said}\\.\\nRebuild it: in the PDD Kit checkout, .+, run npm run build:native \\(it needs Rust, from https://rustup\\.rs, and a C compiler\\)\\.\\n$`), name);
    assert.equal(await gateOf(dir), before, `${name}: the gate still serves lemmascript and verus`);
  }
});

test("the trust gate is written through a file of its own beside it, renamed into place, so nothing is left half written and no other file is opened", async t => {
  const dir = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
  assert.equal((await writeGate(dir, "lemmascript")).code, 0);
  assert.deepEqual((await readdir(join(dir, ".github", "pdd-kit"))).sort(), ["PddKitAudit.lean", "lemmascript-lock.json", "trust-gate.mjs"], "no temporary file is left");
  assert.equal((await writeGate(dir, "lemmascript", "--check")).code, 0);
});

test("verus scaffold never writes a crate's files through a symbolic link a repository commits: a linked manifest, crate root file (src/lib.rs) or src folder is refused before anything runs, and what it points to is left as it was", { skip: needsLinks }, async t => {
  const outside = temporary("pdd-kit-scaffold-outside-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(join(outside, "Cargo.toml"), "[package]\nname = \"victim\"\n");
  await mkdir(join(outside, "src"));
  await writeFile(join(outside, "src", "lib.rs"), "pub fn victim() {}\n");
  const scaffold = async (crate: string) => {
    const out: string[] = [];
    assert.equal(await runTool("verus", "scaffold", ["--crate", crate], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(60_000)), 1, "a refusal exits 1");
    return out.join("");
  };
  const snapshot = async () => Promise.all((await readdir(outside, { recursive: true })).sort().map(async name => [name, await readFile(join(outside, name), "utf8").catch(() => "(folder)")]));
  const before = await snapshot();
  for (const [what, link, kind] of [
    ["a linked manifest", async (crate: string) => { await mkdir(join(crate, "src"), { recursive: true }); await writeFile(join(crate, "src", "lib.rs"), "pub fn f() {}\n"); await symlink(join(outside, "Cargo.toml"), join(crate, "Cargo.toml")); return join(crate, "Cargo.toml"); }, "file"],
    ["a linked crate root file, src/lib.rs", async (crate: string) => { await mkdir(join(crate, "src"), { recursive: true }); await writeFile(join(crate, "Cargo.toml"), "[package]\nname = \"crate\"\n"); await symlink(join(outside, "src", "lib.rs"), join(crate, "src", "lib.rs")); return join(crate, "src", "lib.rs"); }, "file"],
    ["a linked src folder", async (crate: string) => { await mkdir(crate, { recursive: true }); await writeFile(join(crate, "Cargo.toml"), "[package]\nname = \"crate\"\n"); await symlink(join(outside, "src"), join(crate, "src")); return join(crate, "src"); }, "folder"],
  ] as const) {
    const dir = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
    const linked = await link(join(dir, "crate"));
    const said = await scaffold(join(dir, "crate"));
    assert.ok(said.startsWith(`verus scaffold couldn't run: ${linked} is a symbolic link. scaffold never writes a crate's files through a link, since a link in a repository can point anywhere: replace it with a real ${kind}, then run this again. Nothing was written.`), `${what}: ${said}`);
    assert.deepEqual(await snapshot(), before, `${what}: what the link points to is left as it was`);
  }
});

test("a folder the user names that is a link the repository commits, even to another checkout, is refused, and so is one outside any repository; an earlier trust-check.mjs that is a link is never opened", { skip: needsLinks }, async t => {
  const outside = temporary("pdd-kit-linked-checkout-");
  t.after(() => rm(outside, { recursive: true, force: true }));
  // Another checkout, with a .git of its own, a crate, and a gate folder.
  await mkdir(join(outside, "other", ".git"), { recursive: true });
  await mkdir(join(outside, "other", ".github", "pdd-kit"), { recursive: true });
  await mkdir(join(outside, "other", "src"), { recursive: true });
  await writeFile(join(outside, "other", "Cargo.toml"), "[package]\nname = \"other\"\n");
  await writeFile(join(outside, "other", "src", "lib.rs"), "pub fn other() {}\n");
  const snapshot = async () => Promise.all((await readdir(outside, { recursive: true })).sort().filter(name => !name.startsWith("shelf")).map(async name => [name, await readFile(join(outside, name), "utf8").catch(() => "(folder)")]));
  const before = await snapshot();
  const dir = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
  await symlink(join(outside, "other"), join(dir, "vendored"));
  const gate = await runTool("pulse-c", "trust-gate", ["--dir", join(dir, "vendored", ".github", "pdd-kit")], { out: () => {}, err: () => {} }, AbortSignal.timeout(60_000));
  assert.equal(gate, 1, "a gate folder through a committed link to another checkout");
  const out: string[] = [];
  assert.equal(await runTool("verus", "scaffold", ["--crate", join(dir, "vendored")], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(60_000)), 1);
  assert.ok(out.join("").startsWith(`verus scaffold couldn't run: ${join(dir, "vendored")} is a symbolic link. scaffold never writes`), out.join(""));
  // A checkout nested under a link the repository commits is reached through that link: the repository around it is the
  // top, so the link is refused, never taken for a way into a repository of its own.
  await mkdir(join(outside, "shelf", "inner", ".git"), { recursive: true });
  await mkdir(join(outside, "shelf", "inner", "src"), { recursive: true });
  await writeFile(join(outside, "shelf", "inner", "Cargo.toml"), "[package]\nname = \"inner\"\n");
  await writeFile(join(outside, "shelf", "inner", "src", "lib.rs"), "pub fn inner() {}\n");
  const nested = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
  await symlink(join(outside, "shelf"), join(nested, "shelf"));
  const nestedGate: string[] = [];
  assert.equal(await runTool("pulse-c", "trust-gate", ["--dir", join(nested, "shelf", "inner", ".github", "pdd-kit")], { out: text => nestedGate.push(text), err: text => nestedGate.push(text) }, AbortSignal.timeout(60_000)), 1);
  assert.ok(nestedGate.join("").startsWith(`pulse-c trust-gate couldn't run: ${join(nested, "shelf")} is a symbolic link.`), nestedGate.join(""));
  const nestedScaffold: string[] = [];
  assert.equal(await runTool("verus", "scaffold", ["--crate", join(nested, "shelf", "inner")], { out: text => nestedScaffold.push(text), err: text => nestedScaffold.push(text) }, AbortSignal.timeout(60_000)), 1);
  assert.ok(nestedScaffold.join("").startsWith(`verus scaffold couldn't run: ${join(nested, "shelf")} is a symbolic link. scaffold never writes`), nestedScaffold.join(""));
  // The same, with the outer checkout reached through the user's own link to it: that link is allowed, the one inside
  // the checkout isn't.
  const shortcuts = temporary("pdd-kit-shortcuts-");
  t.after(() => rm(shortcuts, { recursive: true, force: true }));
  await symlink(nested, join(shortcuts, "work"));
  const viaShortcut: string[] = [];
  assert.equal(await runTool("pulse-c", "trust-gate", ["--dir", join(shortcuts, "work", "shelf", "inner", ".github", "pdd-kit")], { out: text => viaShortcut.push(text), err: text => viaShortcut.push(text) }, AbortSignal.timeout(60_000)), 1);
  assert.ok(viaShortcut.join("").startsWith(`pulse-c trust-gate couldn't run: ${join(shortcuts, "work", "shelf")} is a symbolic link.`), viaShortcut.join(""));
  const throughShortcut: string[] = [];
  assert.equal(await runTool("pulse-c", "trust-gate", ["--dir", join(shortcuts, "work", ".github", "pdd-kit")], { out: text => throughShortcut.push(text), err: text => throughShortcut.push(text) }, AbortSignal.timeout(60_000)), 0, "the user's own link to their checkout is allowed");
  assert.ok(existsSync(join(nested, ".github", "pdd-kit", "trust-gate.mjs")), throughShortcut.join(""));
  // Outside any repository, the folder named is itself held to the rule.
  const loose = temporary("pdd-kit-no-repository-");
  t.after(() => rm(loose, { recursive: true, force: true }));
  await symlink(join(outside, "other", ".github", "pdd-kit"), join(loose, "gate"));
  const looseGate: string[] = [];
  assert.equal(await runTool("pulse-c", "trust-gate", ["--dir", join(loose, "gate")], { out: text => looseGate.push(text), err: text => looseGate.push(text) }, AbortSignal.timeout(60_000)), 1);
  assert.ok(looseGate.join("").startsWith(`pulse-c trust-gate couldn't run: ${join(loose, "gate")} is a symbolic link.`), looseGate.join(""));
  assert.deepEqual(await snapshot(), before, "nothing outside was written");
  // An earlier trust-check.mjs that is a link, here to a file that looks like pdd-kit's, is never opened for advice.
  const retired = await project(t, { ".git/HEAD": "ref: refs/heads/main\n" });
  await writeFile(join(outside, "looks-retired.mjs"), retiredCheck());
  await mkdir(join(retired, ".github", "pdd-kit"), { recursive: true });
  await symlink(join(outside, "looks-retired.mjs"), join(retired, ".github", "pdd-kit", "trust-check.mjs"));
  const written = await writeGate(retired, "pulse-c");
  assert.equal(written.code, 0, written.out);
  assert.doesNotMatch(written.out, /trust-check\.mjs/, "a link isn't read as an earlier pdd-kit's file");
});

test("the gate's header reads as one paragraph, wrapped at 120 characters and never inside a `code` span, and its Node imports are sorted, for every set of backends it can serve", async () => {
  const subsets = [...Array(2 ** gateBackends.length).keys()].slice(1).map(mask => new Set(gateBackends.filter((_, index) => mask & (1 << index))));
  for (const backends of subsets) {
    const script = await trustGateScript(backends);
    const lines = script.split("\n");
    const header = lines.slice(0, lines.findIndex(line => line === "//"));
    for (const [index, line] of header.entries()) {
      assert.ok(line.startsWith("// ") && line.length <= 120, `${[...backends].join(", ")}: ${line}`);
      assert.equal((line.match(/`/g) ?? []).length % 2, 0, `${[...backends].join(", ")}: a code span is split at ${line}`);
      // Filled: the next line's first word, a whole code span counting as one, wouldn't have fit on this one.
      const next = header[index + 1]?.slice(3);
      if (next === undefined) continue;
      const words = next.split(" ");
      let first = words[0]!;
      for (let at = 1; (first.match(/`/g) ?? []).length % 2 === 1 && at < words.length; at++) first += ` ${words[at]}`;
      assert.ok(line.length + 1 + first.length > 120, `${[...backends].join(", ")}: "${first}" fits on ${line}`);
    }
    for (const line of lines.filter(entry => entry.startsWith("import {"))) {
      const bindings = /^import \{ (.+) \} from "node:[a-z_/]+";$/.exec(line)![1]!.split(", ");
      assert.deepEqual(bindings, [...bindings].sort(), line);
    }
  }
  const header = (await trustGateScript(new Set(["lemmascript", "verus"]))).split("\n");
  assert.equal(header.slice(0, header.indexOf("//")).map(line => line.slice(3)).join(" "), [
    "The trust gate of this project's proofs in place, for lemmascript, verus, checked the way `pdd-kit tool <backend> trust`",
    "checks them: every assumption the tool's own output shows (lsc's externs and Lean's axioms; the assumptions in Verus's",
    "account of each crate) carries its own `// TRUSTED: <why>` comment directly above it, no TRUSTED comment sits on nothing,",
    "and an assume or an admit fails whatever comment it has. For Verus it also expands each crate as the build and as the",
    "verifier compiles it and fails on any difference, and it verifies each proof-oriented test and requires each refuted one",
    `to fail. It needs Node.js 18 or later; for Verus, cargo and Verus ${verusRelease.version}, the verus on PATH or, when PATH`,
    "has none, the release in pdd-kit's tools folder, which it finds itself (it stops when that Verus is another release); for",
    "LemmaScript, lsc and lake on PATH and PddKitAudit.lean beside it. `pdd-kit tool <backend> trust-gate` wrote it from the",
    "code of `pdd-kit tool <backend> trust`, so both decide alike; it adds its backend to the ones this file serves, and",
    "writes it again for a newer pdd-kit or Verus.",
  ].join(" "));
});

test("a gate an earlier pdd-kit wrote for LemmaScript, pulse-c and pulse-csharp, before the line that names its backends, still serves those three: writing it for Verus keeps them", async t => {
  const dir = await project(t, {});
  await mkdir(join(dir, ".github", "pdd-kit"), { recursive: true });
  // The earlier gate: the shared body, run by its own last lines, with no line naming the backends it serves.
  await writeFile(join(dir, ".github", "pdd-kit", "trust-gate.mjs"), "// The trust gate of the LemmaScript, pulse-c and pulse-csharp backends\nconst trustGateModule = {};\nconst gateResult = await trustGateModule.trustGate(process.argv.slice(2), \"PddKitAudit.lean\");\n");
  const check = await writeGate(dir, "verus", "--check");
  assert.equal(check.code, 1);
  assert.match(check.out, /trust-gate\.mjs serves lemmascript, pulse-c, pulse-csharp, not verus/);
  assert.equal((await writeGate(dir, "verus")).code, 0);
  assert.match(await gateOf(dir), /^\/\/ pdd-kit trust gate for: lemmascript, pulse-c, pulse-csharp, verus$/m);
  // A file of that name that is no gate pdd-kit wrote serves no backend.
  const other = await project(t, {});
  await mkdir(join(other, ".github", "pdd-kit"), { recursive: true });
  await writeFile(join(other, ".github", "pdd-kit", "trust-gate.mjs"), "// our own gate\nconsole.log(1);\n");
  assert.match((await writeGate(other, "pulse-c", "--check")).out, /serves no backend pdd-kit knows, not pulse-c/);
});

test("an earlier trust-check.mjs counts as pdd-kit's only when its last line is exactly the line pdd-kit wrote: one commented out, or with anything before it, is the project's own", async t => {
  for (const last of ["// process.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"0.2026.11.29.f823b28\");", "void (process.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"0.2026.11.29.f823b28\"));", "process.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"0.2026.11.29.f823b28\"); await ourOwnCheck();"]) {
    const text = retiredCheck().replace(/^process\.exitCode = .*$/m, last);
    const dir = await project(t, { ".github/pdd-kit/trust-check.mjs": text });
    const written = await writeGate(dir, "pulse-c");
    assert.equal(written.code, 0, written.out);
    assert.doesNotMatch(written.out, /trust-check\.mjs/, last);
    assert.equal((await writeGate(dir, "pulse-c", "--check")).code, 0, `${last}: the gate is current`);
  }
});

test("writing the gate says to commit it, or them with Lean's audit program beside it, and where CI reads them when the folder written isn't .github/pdd-kit", async t => {
  const dir = await project(t, {});
  const write = async (backend: string, folder: string) => {
    const out: string[] = [];
    assert.equal(await runTool(backend, "trust-gate", ["--dir", folder], { out: text => out.push(text), err: text => out.push(text) }, AbortSignal.timeout(60_000)), 0);
    return out.join("");
  };
  assert.match(await write("lemmascript", join(dir, ".github", "pdd-kit")), /\nCommit them: each backend's CI step runs `node \.github\/pdd-kit\/trust-gate\.mjs <backend> …`/);
  assert.match(await write("pulse-c", join(dir, "elsewhere")), /\nCommit it in \.github\/pdd-kit\/, where CI reads it: each backend's CI step runs /);
  assert.match(await write("lemmascript", join(dir, "elsewhere-too")), /\nCommit them in \.github\/pdd-kit\/, where CI reads them: each backend's CI step runs /);
});
