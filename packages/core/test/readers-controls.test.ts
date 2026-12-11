import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { describeFStarOutput } from "../src/backends/fstar-kit/report.ts";
import { describeTlcOutcome, parseTlcOutput } from "../src/backends/tla/output.ts";
import { readClangAst } from "../src/readers/clang-ast.ts";
import { readDepfile } from "../src/readers/depfile.ts";
import { readDotnetSdks } from "../src/readers/dotnet-sdks.ts";
import { readFStarOutput } from "../src/readers/fstar.ts";
import { readNulList } from "../src/readers/git-list.ts";
import { readLeanCommands } from "../src/readers/lean-commands.ts";
import { coffSymbols, machOSymbols, posixSymbols } from "../src/readers/nm.ts";
import { readSourceRanges } from "../src/readers/palcs-ranges.ts";
import { readProcessList } from "../src/readers/process-list.ts";
import { readLscGen } from "../src/readers/lsc-gen.ts";
import { readMacAcl } from "../src/readers/macos-acl.ts";
import { readFolderAcls, readWhoamiUser } from "../src/readers/windows-acl.ts";

// A reader names what it can't read, and pdd-kit prints those names, and a report of what a tool said, to a person. A
// tool's output can hold any character, and a terminal acts on a C0 or C1 control (ESC and U+009B start a sequence, a
// newline starts a line the tool never wrote), so each is written as \u{…} wherever a reader or a report quotes a tool.

/** A fixed-seed generator, so a failure names an input that comes back on every run. */
function generator(seed: number) {
  let state = seed;
  const next = (n: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  const pick = <T>(choices: readonly T[]): T => choices[next(choices.length)]!;
  const text = (pieces: readonly string[], most: number) => {
    let out = "";
    for (let k = next(most + 1); k > 0; k--) out += pick(pieces);
    return out;
  };
  return { next, pick, text };
}

/** Controls a terminal acts on, and text around them. */
const controls = ["\u001b[2J", "\u009b31m", "\u001b]0;x\u0007", "\u0000", "\t", "\r", "\u0085", "\u009f", "\u007f"];
const words = ["a", "main", "x.c", "0", " ", "/", "{", "}", "\"", ":", ...controls];

const raw = /[\u0000-\u001f\u0080-\u009f]/;

/** Fails when any line `said` holds a C0 or C1 control as it is. */
function noRawControl(said: readonly string[], input: unknown) {
  for (const line of said) assert.doesNotMatch(line, raw, JSON.stringify(input));
}

test("a C0 or C1 control in a tool's output is written as \\u{…} in each line a reader names it can't read", () => {
  const { next, pick, text } = generator(29);
  const word = () => text(words, 4);
  for (let n = 0; n < 3000; n++) {
    // clang's AST, as JSON, and text that isn't JSON, whose parse error quotes it.
    const node = () => pick<unknown>([{ kind: word(), inner: word() }, word(), { kind: "FunctionDecl", name: word(), id: word(), range: {} }, { kind: "FunctionDecl", name: word() }, { kind: "FunctionDecl", name: word(), id: "0x1", previousDecl: 5 }]);
    const ast = next(4) === 0 ? `${word()}{` : JSON.stringify({ kind: "TranslationUnitDecl", inner: [node(), node(), node()] });
    noRawControl(readClangAst(ast).unread, ast);
    // A dependency file, its rules and the names in them.
    const depfile = Array.from({ length: 1 + next(3) }, () => pick(["a.o: a.c", "b.h:", ": c.c", `d.o: ${word()} $${word()}`, word(), `x: ${word()}`])).join("\n");
    noRawControl(readDepfile(depfile, "/project").unread, depfile);
    const sdks = `8.0.100 [/usr/share/dotnet/sdk]\n${word()}\n`;
    noRawControl(readDotnetSdks(sdks).unread, sdks);
    const listing = `${word()}\0\0${word()}${pick(["", "\0"])}`;
    noRawControl(readNulList(listing).unread, listing);
    const processes = `1 0\n${word()}\n${pick(["", "2 1\n", word()])}`;
    noRawControl(readProcessList(processes).unread, processes);
    // Windows' whoami and the access lists PowerShell prints.
    const whoami = `"host\\me","S-1-5-21-1"\n${word()}`;
    noRawControl(readWhoamiUser(whoami).unread, whoami);
    const acls = `folder 0\nowner S-1-5-21-1\n${pick(["protected True\n", ""])}${word()}\nfolder ${pick(["1", word()])}`;
    noRawControl(readFolderAcls(acls, 2).unread, acls);
    // macOS's access lists as ls prints them, and the lines a captured lsc gen printed.
    const macListing = `${pick(["drwx------  2 me  staff  64 Dec 11 09:00 /t\n", ""])}${word()}\n${word()}`;
    noRawControl(readMacAcl(macListing).unread, macListing);
    const generated = `n0 ${word()}\nGenerated: ${word()}`;
    noRawControl(readLscGen(generated, "", "n0").unread, generated);
    // nm's listings in each format, and the weak externals of a COFF object.
    const symbol = word() || "s";
    noRawControl(posixSymbols(`0000 T main\n${word()}\n0000 ${pick(["T", "U", "?"])} ${symbol}`, "").unread, symbol);
    noRawControl(coffSymbols(`0000 W ${symbol}\n0000 ${pick(["T", "A", "?"])} .weak.${symbol}.${word()}\n${word()}`, "").unread, symbol);
    noRawControl(machOSymbols(`0000000000000000 (__TEXT,__text) external _main\n${pick(["", "0000000000000000 "])}(${word() || "w"}) ${word()} ${symbol}\n${word()}`, "_").unread, symbol);
    const ranges = next(4) === 0 ? `${word()}[` : JSON.stringify([{ kind: word() }, word(), null]);
    noRawControl(readSourceRanges(ranges).unread, ranges);
    // F*'s lines, an issue among them, and what the report says of them.
    const issue = JSON.stringify({ msg: [word(), word()], level: pick(["Error", "Warning"]), range: null, number: pick([19, 335, 296]), ctx: [] });
    const fstar = [issue, word(), `Verified module: ${word() || "M"}`].join("\n");
    noRawControl(readFStarOutput(fstar).unread, fstar);
    noRawControl(describeFStarOutput(fstar), fstar);
    const lean = [`{"commands":1}`, word(), `{${word()}`].join("\n");
    noRawControl(readLeanCommands(lean).unread, lean);
    // TLC's counterexample, its trace and its error, as describeTlcOutcome writes them, one line each.
    const tlc = pick([
      [`Error: Invariant ${word() || "Inv"} is violated.`, "Error: The behavior up to this point is:", `State 1: <Initial predicate>`, `/\\ x = ${word()}`, "", `State 2: <${word() || "Next"} line 6, col 9 to line 6, col 29 of module M>`, `/\\ x = ${word()}`, "", `Back to state 1: <${word() || "Next"}>`],
      [`Error: ${word()}`, "Error: The behavior up to this point is:", "State 1: <Initial predicate>", `x = ${word()}`],
    ]).join("\n");
    noRawControl(describeTlcOutcome(parseTlcOutput(tlc, { exitCode: 12 })).split("\n"), tlc);
  }
});

test("a reader quotes the tool's text it can't read with each control written as \\u{…} and every other character as the tool wrote it", () => {
  assert.deepEqual(readDotnetSdks("8.0.100 [/usr/share/dotnet/sdk]\n\u001b[2Jcafé\u009b31m\n").unread, ["\"\\u{1b}[2Jcafé\\u{9b}31m\" isn't an SDK's version and folder"]);
  assert.deepEqual(readWhoamiUser("\"host\\\\me\",\"S-1-5-21-1\"\r\n\u001b[2Jcafé\u009b31m\r\n").unread, ["\"\\u{1b}[2Jcafé\\u{9b}31m\" isn't a user's name and SID"]);
  assert.deepEqual(readMacAcl("\u001b[2Jdrwx\n").unread, ["\"\\u{1b}[2Jdrwx\" isn't a folder's long listing"]);
  assert.deepEqual(readMacAcl("drwx------  2 me  staff  64 Dec 11 09:00 /t\n 0: user:me allow\u009b31m\n").unread, ["\" 0: user:me allow\\u{9b}31m\" isn't the access list's next entry, 0"]);
  assert.deepEqual(readLscGen("n0 {\"path\": 1}\u001b[2J\n", "", "n0").unread, ["\"{\"path\": 1}\\u{1b}[2J\" isn't a file lsc wrote or a change the capture refused"]);
  assert.deepEqual(readFolderAcls("folder \u009b0\nfolder 0\nowner S-1-5-21-1\nprotected True\nrule Allow\u001b[2J\n", 1).unread, [
    "\"folder \\u{9b}0\" isn't a folder's owner, its protection or an entry of its access list",
    "\"rule Allow\\u{1b}[2J\" isn't a folder's owner, its protection or an entry of its access list",
  ]);
  assert.deepEqual(readProcessList("1 0\n\u001b[2J 2\u009b\n3 1").unread, ["\"3 1\" ends the list without a line break, so it may be cut short", "\"\\u{1b}[2J 2\\u{9b}\" isn't a process's id and its parent's"]);
  assert.deepEqual(readFStarOutput("{\"not\": \"an issue\u001b[2J\"}").unread, ["{\"not\": \"an issue\\u{1b}[2J\"}"], "an unread line keeps its leading {");
  assert.deepEqual(describeFStarOutput(JSON.stringify({ msg: ["Assertion failed\u001b[2J"], level: "Error", range: null, number: 19, ctx: [] })), ["ERROR 19 ?:0: Assertion failed\\u{1b}[2J"]);
  assert.equal(describeTlcOutcome(parseTlcOutput("Error: Invariant Inv\u009b31m is violated by the initial state:\nx = \u001b[2J\n", { exitCode: 12 })), "COUNTEREXAMPLE: invariant Inv\\u{9b}31m is violated by an initial state, by this trace:\n  1. Initial predicate: x = \\u{1b}[2J");
});
