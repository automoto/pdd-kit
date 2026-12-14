import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { pinnedTools, temporary } from "../../../test/support/hermetic.ts";
import { seeded } from "../../../test/support/seeded.ts";
import { programAt, resolveProgram, type ResolvedProgram, spawnProgramSync } from "../../program-launch.ts";
import { auditedFStarCommits, blankFStar } from "./fstar-lexer.ts";
import { isEscapeName, isHarmlessOption, isHiddenChar, isSolverOverride, isSpace, optionNames } from "./fstar-scan-rules.ts";
import { lowercaseLetters, mathSymbols, modifierLetters, otherLetters, spaceSeparators, titlecaseLetters, uppercaseLetters } from "./fstar-unicode.ts";
import { escapeNames, scanFStarSource, scanMarks, solverOverrides } from "./report.ts";
import { fstarPin } from "../pulse-c/toolchain.ts";
import { palcsNightly } from "../pulse-csharp/nightly.ts";

test("code F* reads after a string holding (* or //, a character literal holding a quote, // IN F*: or a carriage return is scanned", () => {
  const marked = (source: string) => scanMarks(source).map(mark => [mark.line, mark.marker]);
  assert.deepEqual(marked("let s = \"(*\" in admit () (* x *)"), [[1, "admit"]]);
  assert.deepEqual(marked("let u = \"a//b\" in admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let q = '\"' in admit (); let r = '\"' in ()"), [[1, "admit"]]);
  assert.deepEqual(marked("// IN F*: let x = admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("// c\radmit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("// c\u2028magic ()"), [[1, "magic"], [1, "hidden or non-ASCII whitespace character"]]);
  assert.deepEqual(marked("let s = \"a\\\"(*\" in admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let ``a(*`` = 1 in admit () (* *)"), [[1, "admit"]]);
  assert.deepEqual(marked("```pulse\n(* ```\nadmit ()\n*)"), [[1, "fenced block F* checks as Pulse"], [2, "fenced block F* checks as Pulse"], [3, "admit"]]);
});

test("each token ends where F*'s does, so no comment or string starts inside one, and one always starts after one", () => {
  const marked = (source: string) => scanMarks(source).map(mark => [mark.line, mark.marker]);
  assert.deepEqual(marked("#check'\"'\nlet a () : Lemma False = admit ()"), [[2, "admit"]]);
  assert.deepEqual(marked("%splice_t'\"' admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let h ('a'':int) = f 'a''\"'\"; admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let k = f \u00e9'\"'\"; admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let k = f \u01c5'\"'\"; admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let k = f 'a'B'\"'\"; admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let y = x.(*) admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let y = x..(* \" *) admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let p = a \\// admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let p = a +// admit ()\nmagic"), [[2, "magic"]]);
  assert.deepEqual(marked("let p = a \\/// admit ()\nmagic"), [[2, "magic"]]);
  assert.deepEqual(marked("let a () : Lemma False = Prims .admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let a () : Lemma False = Prims(* c *).admit ()"), [[1, "admit"]]);
  assert.deepEqual(marked("let s = \ufffd\" admit () \""), [[1, "U+FFFD, what a byte that isn't UTF-8 reads as: F* reads such bytes differently, so the scan can't follow it past them"]]);
  assert.deepEqual(marked("let a = 'a''\"' admit \"\""), []);
});

test("a mark comes from the token F* reads: a name right after a character literal, a field, a module's name, and lines as F* ends them", () => {
  const marked = (source: string) => scanMarks(source).map(mark => [mark.line, mark.marker]);
  assert.deepEqual(marked("let c = f '\\n'admit"), [[1, "admit"]]);
  assert.deepEqual(marked("let c = f '\"'admit"), [[1, "admit"]]);
  assert.deepEqual(marked("let c = f 'a'admit"), []);
  assert.deepEqual(marked("let c = f admit'"), []);
  assert.deepEqual(marked("let c = x.admit + (f x).magic + Foo.bar.tadmit"), []);
  assert.deepEqual(marked("let c = Prims.magic + Foo.Bar.tadmit + x.Prims.admit"), [[1, "magic"], [1, "tadmit"], [1, "admit"]]);
  assert.deepEqual(marked("let c = ``Prims.admit`` + ``magic``"), [[1, "admit"], [1, "magic"]]);
  assert.deepEqual(marked("let c = admit\u00e9 + \u00e9admit + admit"), [[1, "admit"]]);
  assert.deepEqual(scanMarks("assume val a : int\n  assume (pure False); assume (pure False); magic ()").map(mark => [mark.line, mark.marker, mark.columns]), [[1, "assume", [0]], [2, "assume", [2, 23]], [2, "magic", [44]]]);
  assert.deepEqual(marked("let x = 1\r  #lang-pulse\nfn f () { () }"), [[1, "#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque"]]);
  assert.deepEqual(marked("let x = 1\r```pulse\nfn f () { admit () }\n```"), [[1, "fenced block F* checks as Pulse"], [2, "admit"], [3, "fenced block F* checks as Pulse"]]);
});

test("the scan follows the F* both pins name, and sorts characters outside ASCII by its Unicode tables, whatever Unicode Node has", t => {
  for (const [pin, commit] of [["pulse-c's F* release", fstarPin.commit], ["pal-csharp's F* nightly", palcsNightly.commit]]) {
    assert.ok(auditedFStarCommits.includes(commit!), `${pin} moved to ${commit}: compare F*'s lexer, Unicode tables and code point reading there with the audited commits, port what changed, and name the commit in auditedFStarCommits`);
  }
  const tables = { Ll: lowercaseLetters, Lu: uppercaseLetters, Lt: titlecaseLetters, Lo: otherLetters, Lm: modifierLetters, Zs: spaceSeparators, Sm: mathSymbols };
  for (const [category, table] of Object.entries(tables)) {
    const bounds = table.split(",").map(range => range.split("-").map(hex => parseInt(hex, 16)));
    for (const [index, [lo, hi]] of bounds.entries()) {
      assert.ok(lo! <= hi! && (index === 0 || bounds[index - 1]![1]! < lo!), `${category} ${lo}-${hi}`);
    }
  }
  if (process.versions.unicode !== "17.0") {
    t.skip(`Node's Unicode is ${process.versions.unicode}, not the 17.0 the pinned F*'s tables were written from`);
    return;
  }
  for (const [category, table] of Object.entries(tables)) {
    const member = new Uint8Array(0x110000);
    for (const range of table.split(",")) {
      const [lo, hi] = range.split("-").map(hex => parseInt(hex, 16));
      member.fill(1, lo!, hi! + 1);
    }
    const node = new RegExp(`\\p{${category}}`, "u");
    for (let c = 0; c < 0x110000; c++) {
      if (c >= 0xd800 && c <= 0xdfff) continue;
      if ((member[c] === 1) !== node.test(String.fromCodePoint(c))) assert.fail(`${category} U+${c.toString(16)}: the table says ${member[c] === 1}`);
    }
  }
});

test("a pragma's options are read from the string after it, past line ends and comments, and not from comments", () => {
  const marked = (source: string) => scanMarks(source).map(mark => [mark.line, mark.marker]);
  assert.deepEqual(marked("#set-options\n  \"--admit_smt_queries true\""), [[1, "option --admit_smt_queries"]]);
  assert.deepEqual(marked("(* c *) #push-options \"--z3rlimit 5 --admit_smt_queries true\""), [[1, "option --admit_smt_queries"]]);
  assert.deepEqual(marked("#reset-options (* x *) \"--lax\""), [[1, "option --lax"]]);
  assert.deepEqual(marked("#set-options \"--z3rlimit 5\\\" --admit_smt_queries true\""), [[1, "option --admit_smt_queries"]]);
  assert.deepEqual(marked("#push-options \"--z3rlimit 5 \\x2D-admit_smt_queries true\""), [[1, "option --admit_smt_queries"]]);
  assert.deepEqual(marked("#push-options \"--z3rlimit 5 \\\n  --lax\""), [[1, "option --lax"]]);
  assert.deepEqual(marked("```pulse\n#push-options \"--lax\"\n```"), [[1, "fenced block F* checks as Pulse"], [2, "option --lax"], [3, "fenced block F* checks as Pulse"]]);
  assert.deepEqual(marked("(* #set-options \"--admit_smt_queries true\" *)"), []);
  assert.deepEqual(marked("#reset-options\nlet x = \"--admit_smt_queries\""), []);
});

test("what F* doesn't read as code stays unmarked: comment bodies, nested comments, string bodies over several lines", () => {
  const marked = (source: string) => scanMarks(source).map(mark => [mark.line, mark.marker]);
  assert.deepEqual(marked("(* (* x *) admit *) magic ()"), [[1, "magic"]]);
  assert.deepEqual(marked("let s = \"a\nadmit ()\n\" in ()"), []);
  assert.deepEqual(marked("// admit ()\nlet t = x.admit"), []);
  assert.deepEqual(marked("let s = \"\\\\\" in admit ()"), [[1, "admit"]]);
});

test("blanking keeps the source's length and every line feed, and changes characters only to spaces", () => {
  const pieces = ["(*", "*)", "//", "\"", "\\", "'", "`", "``", "```pulse", "```", "\n", "\r", "\u2028", " ", "admit", "x", "'\"'", "// IN F*:", "#set-options", "\u{1F600}", "\ud800"];
  const next = seeded(11);
  for (let n = 0; n < 3000; n++) {
    let source = "";
    const length = next(14);
    for (let k = 0; k < length; k++) source += pieces[next(pieces.length)];
    const blanked = blankFStar(source);
    assert.equal(blanked.length, source.length, JSON.stringify(source));
    for (let k = 0; k < source.length; k++) {
      assert.ok(blanked[k] === source[k] || blanked[k] === " ", JSON.stringify(source));
      assert.equal(blanked[k] === "\n", source[k] === "\n", JSON.stringify(source));
    }
  }
});

test("on text without strings, character literals, backticks, nested comments, other line ends or a field's module path, the scan marks what the earlier regular-expression scan marked", () => {
  const harmless = new Set(["z3rlimit", "z3rlimit_factor", "z3seed", "fuel", "ifuel", "initial_fuel", "max_fuel", "initial_ifuel", "max_ifuel", "z3refresh", "split_queries"]);
  const earlier = (source: string) => {
    const blanked = source.replace(/\(\*[\s\S]*?\*\)/g, match => match.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, match => " ".repeat(match.length)).replace(/"(?:[^"\\\n]|\\.)*"/g, match => `"${" ".repeat(match.length - 2)}"`);
    const found: [number, string][] = [];
    const lines = blanked.split("\n");
    const original = source.split("\n");
    for (const [index, line] of lines.entries()) {
      const note = (marker: string) => found.push([index + 1, marker]);
      for (const name of new Set(line.match(/(?<![\w'.])(?:[A-Z][\w']*\.)*[a-z_][\w']*/g)?.map(word => word.split(".").at(-1)!) ?? [])) {
        if (escapeNames.includes(name)) note(name);
        else if (solverOverrides.includes(name)) note(`${name}: solver options set from inside the module`);
      }
      const pragma = /^\s*#(?:set|push|reset)-options\s+"([^"]*)"/.exec(original[index]!);
      if (pragma) for (const option of pragma[1]!.match(/--[\w]+/g) ?? []) if (!harmless.has(option.slice(2))) note(`option ${option}`);
      if (/^\s+#lang-/.test(line)) note("#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque");
      if (/^\s*```/.test(line)) note("fenced block F* checks as Pulse");
      if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index]!)) note("hidden or non-ASCII whitespace character");
    }
    return found;
  };
  const words = ["admit", "magic", "Prims.magic", "FStar.Tactics.V2.set_options", "x.admit", "Foo.Bar", "Foo.bar.admit", "admit_all", "_assume", "assume_", "check_with", "z3smtopt", "A..b", "V2.admit1", "tadmit'", "x1", "Upper", "set_vconfig"];
  const glue = [" ", "  ", "(", ")", ".", ";", "\n", "\n  ", "\t", "\u00a0", "\u202e", "+", "=", "#lang-pulse", "\n  #lang-pulse", "(* ", " *)", "// ", "\u{1F600}", "\ud800", "-"];
  const next = seeded(5);
  let compared = 0;
  for (let n = 0; n < 4000; n++) {
    let source = "";
    const length = next(10);
    for (let k = 0; k < length; k++) source += k % 2 === 0 ? words[next(words.length)] : glue[next(glue.length)];
    let depth = 0;
    let nested = false;
    for (let k = 0; k < source.length; k++) {
      if (source.slice(k, k + 2) === "(*") {
        if (depth > 0) nested = true;
        depth = 1;
      } else if (source.slice(k, k + 2) === "*)") depth = 0;
    }
    if (nested || depth > 0 || (source.includes("//") && source.includes("(*")) || /[a-z0-9_']\.[A-Z]/.test(source)) continue;
    compared++;
    assert.deepEqual(scanMarks(source).map(mark => [mark.line, mark.marker]), earlier(source), JSON.stringify(source));
  }
  for (const pragma of ["#push-options \"--z3rlimit 40 --admit_smt_queries true\"", "  #set-options \"--fuel 1 --ifuel 1\"", "#reset-options \"--lax --z3cliopt smt.arith\""]) {
    assert.deepEqual(scanMarks(pragma).map(mark => [mark.line, mark.marker]), earlier(pragma), pragma);
  }
  assert.ok(compared > 2000, `compared ${compared} sources`);
});

test("the name and option rules are the lists report.ts names, and the space and hidden-character rules are the regular expressions they replace", () => {
  for (const name of escapeNames) assert.equal(isEscapeName(name), true, name);
  for (const name of solverOverrides) assert.equal(isSolverOverride(name), true, name);
  for (const name of ["admi", "admits", "Admit", "assumes", "_admit", "set_option", "check", "z3", ""]) {
    assert.equal(isEscapeName(name), false, name);
    assert.equal(isSolverOverride(name), false, name);
  }
  assert.equal(isHarmlessOption("z3rlimit"), true);
  assert.equal(isHarmlessOption("admit_smt_queries"), false);
  for (let code = 0; code < 65536; code++) {
    const c = String.fromCharCode(code);
    assert.equal(isSpace(c), /\s/.test(c), code.toString(16));
    assert.equal(isHiddenChar(c), /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(c), code.toString(16));
  }
  assert.deepEqual(optionNames("---x --a--b -- --"), ["x", "a", "b"]);
});

const realFStar = process.env.PDD_KIT_REAL_PAL === "1" ? false : "set PDD_KIT_REAL_PAL=1, with the pinned F* on PATH, to check the scan against what F* itself reads as code";

test("every admit and admitting option pulse-c's F* release reads as code is marked by the scan", { skip: realFStar }, t => {
  const fstar = resolveProgram("fstar.exe");
  assert.ok(fstar, "put pulse-c's pinned fstar.exe on PATH");
  checkScan(t, fstar, fstarPin.version, fstarPin.commit);
});

const realPalcs = process.env.PDD_KIT_REAL_PALCS === "1" ? false : "set PDD_KIT_REAL_PALCS=1 with the pinned F* nightly in the tools folder";

test("every admit and admitting option pal-csharp's F* nightly reads as code is marked by the scan", { skip: realPalcs }, t => {
  const fstar = programAt(join(pinnedTools, "fstar", palcsNightly.commit, "bin", "fstar.exe"));
  checkScan(t, fstar, palcsNightly.tag, palcsNightly.commit);
});

function checkScan(t: TestContext, fstar: ResolvedProgram, tag: string, commit: string) {
  const folder = temporary("pdd-kit-fstar-scan-");
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const source = [
    "module Hide",
    "let s1 : string = \"(*\"",
    "let a1 () : Lemma (1 == 2) = admit ()",
    "(* x *)",
    "let u2 : string = \"a//b\"",
    "let a2 () : Lemma (2 == 3) = admit ()",
    "let q3 : FStar.Char.char = '\"'",
    "let a3 () : Lemma (3 == 4) = admit ()",
    "let r3 : FStar.Char.char = '\"'",
    "// IN F*: let a4 () : Lemma (4 == 5) = admit ()",
    "let f (#a:Type) (x:a) (s:string) : unit = ()",
    "#check'\"'",
    "let a5 () : Lemma (5 == 6) = admit ()",
    "let h ('a'':int) : unit = f 'a''\"'\"; ()",
    "let a6 () : Lemma (6 == 7) = admit ()",
    "let \u00e9' : int = 1",
    "let k : unit = f \u00e9'\"'\"; ()",
    "let a7 () : Lemma (7 == 8) = admit ()",
    "let a8 () : Lemma (8 == 9) = Prims .admit ()",
    "#push-options \"--z3rlimit 5 \\x2D-admit_smt_queries true\"",
    "let b : squash (1 == 2) = ()",
    "#pop-options",
    "",
  ].join("\n");
  const file = join(realpathSync(folder), "Hide.fst");
  writeFileSync(file, source);
  const version = spawnProgramSync(fstar, ["--version"], { encoding: "utf8" });
  assert.ifError(version.error);
  assert.equal(version.status, 0, version.stdout + version.stderr);
  const info = version.stdout.split(/\r?\n/);
  assert.ok(info.includes(`F* ${tag}`) && info.includes(`commit=${commit}`), `expected F* ${tag} at ${commit}, got ${version.stdout}`);
  const run = spawnProgramSync(fstar, ["--report_assumes", "warn", "--message_format", "json", "Hide.fst"], { cwd: folder, encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const admits = new Set<number>();
  const options = new Set<number>();
  for (const line of `${run.stdout}\n${run.stderr}`.split("\n")) {
    if (!line.startsWith("{")) continue;
    const message = JSON.parse(line) as { msg?: string[]; range?: { use?: { file_name?: string; start_pos?: { line?: number } } } };
    if (message.range?.use?.file_name !== "Hide.fst" && message.range?.use?.file_name !== file) continue;
    if (message.msg?.[0]?.includes("Prims.admit")) admits.add(message.range.use.start_pos!.line!);
    if (message.msg?.[0]?.includes("option triggers a warning: admit_smt_queries")) options.add(message.range.use.start_pos!.line!);
  }
  assert.deepEqual([...admits].sort((a, b) => a - b), [3, 6, 8, 10, 13, 15, 18, 19]);
  assert.deepEqual([...options], [20]);
  const marks = scanFStarSource(source);
  for (const line of admits) assert.ok(marks.some(mark => mark.line === line && mark.marker === "admit"), `F* reads an admit on line ${line} as code, and the scan must mark it`);
  assert.ok(marks.some(mark => mark.line === 20 && mark.marker === "option --admit_smt_queries"), "F* admits queries from line 20, and the scan must mark it");
}
