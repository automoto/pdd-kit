/**
 * How trust-kit/file.ts reads each line of a bundled gate body (body.mjs, or the Verus gate's trust-gate-body.mjs), kept
 * apart from the maps it fills so that it is proved: a line is exactly one of a named import from one of Node's own
 * modules, a namespace import from one, the export of the body's entry that the gate leaves out, or code, which the
 * gate keeps. file.ts matched the first three with regular expressions; these read a line a character at a time, from
 * its `";` back over the module's name.
 *
 * Value domain: any strings. The rules compare slices whole with fixed ASCII text and test single characters against
 * ASCII classes and the four line ends a regular expression's `.` stops at, every one a single UTF-16 code unit, so
 * Lean's characters and Node's code units give the same answers; test/body-rules-domain.test.ts holds them to the
 * regular expressions on every code unit in each place one character decides, and file.ts's reading to the code it
 * replaced on the bundled bodies and on lines from a fixed seed.
 */

/** What a line of a bundled body is: `kind` 1 a named import, 2 a namespace import, 3 the gate's export, 0 code; and for an import, its names and its module. */
export type BodyLine = { kind: number; names: string; module: string };

/** Whether `c` is one character a module's name after `node:` may hold, as [a-z_/] reads it. */
export function isModuleChar(c: string): boolean {
  // Note: the rule itself, so a proof can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "a" && c <= "z") || c === "_" || c === "/"))
  return c.length === 1 && ((c >= "a" && c <= "z") || c === "_" || c === "/");
}

/** Whether `c` ends a line where a regular expression's `.` stops: a line feed, a carriage return, U+2028 or U+2029. */
export function isLineEnd(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with what . stops at on every code unit.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}

/** Whether `c` can start a name, as [A-Za-z_$] reads it. */
export function isNameStart(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with [A-Za-z_$] on every code unit.
  //@ ensures \result === isNameStart(c)
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_" || c === "$");
}

/** Whether `c` can go on in a name, as [\w$] reads it. */
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_" || c === "$"))
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_" || c === "$");
}

/** Where the run of module-name characters that ends at `end` in `line` starts. */
//@ pure
export function runStart(line: string, end: number): number {
  //@ type end nat
  //@ decreases end
  if (end > 0 && isModuleChar(line.slice(end - 1, end))) return runStart(line, end - 1);
  return end;
}

/** Whether no character of `text` from `i` on ends a line: what `.+` matches there. */
//@ pure
export function noLineEndFrom(text: string, i: number): boolean {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return true;
  if (isLineEnd(text.slice(i, i + 1))) return false;
  return noLineEndFrom(text, i + 1);
}

/** Whether every character of `text` from `i` on can go on in a name: what `[\w$]*` matches there. */
//@ pure
export function nameCharsFrom(text: string, i: number): boolean {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return true;
  if (!isNameChar(text.slice(i, i + 1))) return false;
  return nameCharsFrom(text, i + 1);
}

/** Where a line that ends `"node:<module>";` has its module's name start: the run of module-name characters before its last two. */
//@ pure
export function moduleAt(line: string): number {
  return line.length >= 2 ? runStart(line, line.length - 2) : 0;
}

/**
 * Whether `line` is `import { <names> } from "node:<module>";`, as /^import \{ (.+) \} from "(node:[a-z_/]+)";$/ reads
 * it: the names something with no line end, the module one or more of [a-z_/].
 */
//@ pure
export function namedImport(line: string): boolean {
  return line.length >= 2 && line.slice(line.length - 2, line.length) === "\";" && moduleAt(line) < line.length - 2 && moduleAt(line) >= 24 && line.slice(0, 9) === "import { " && line.slice(moduleAt(line) - 14, moduleAt(line)) === " } from \"node:" && noLineEndFrom(line.slice(9, moduleAt(line) - 14), 0);
}

/**
 * Whether `line` is `import * as <name> from "node:<module>";`, as /^import \* as ([A-Za-z_$][\w$]*) from
 * "(node:[a-z_/]+)";$/ reads it: the name a letter, _ or $ and then letters, digits, _ or $.
 */
//@ pure
export function namespaceImport(line: string): boolean {
  return line.length >= 2 && line.slice(line.length - 2, line.length) === "\";" && moduleAt(line) < line.length - 2 && moduleAt(line) >= 25 && line.slice(0, 12) === "import * as " && line.slice(moduleAt(line) - 12, moduleAt(line)) === " from \"node:" && isNameStart(line.slice(12, 13)) && nameCharsFrom(line.slice(13, moduleAt(line) - 12), 0);
}

/** Whether `line` is the export of a body's entry that the gate leaves out. */
//@ pure
export function gateExport(line: string): boolean {
  return line === "export { trustGateModule };" || line === "export { verusGateModule };";
}

/** What the line `line` of a bundled body is, and for an import its names and module (see BodyLine). */
export function readBodyLine(line: string): BodyLine {
  //@ type at nat
  //@ type i nat
  //@ type j nat
  // A bundled line is a named import of one of Node's modules, a namespace import of one, the gate's export, or code, and only a line of one of those shapes is read as one
  //@ ensures \result.kind === (namedImport(line) ? 1 : namespaceImport(line) ? 2 : gateExport(line) ? 3 : 0)
  // An import's names and module are the text between its braces, or its name, and node: with the module's name
  //@ ensures \result.kind === 1 ==> (line.length >= 2 && moduleAt(line) >= 24 && \result.names === line.slice(9, moduleAt(line) - 14) && \result.module === line.slice(moduleAt(line) - 5, line.length - 2))
  //@ ensures \result.kind === 2 ==> (line.length >= 2 && moduleAt(line) >= 25 && \result.names === line.slice(12, moduleAt(line) - 12) && \result.module === line.slice(moduleAt(line) - 5, line.length - 2))
  const code: BodyLine = { kind: 0, names: "", module: "" };
  if (line === "export { trustGateModule };" || line === "export { verusGateModule };") return { kind: 3, names: "", module: "" };
  if (line.length < 2 || line.slice(line.length - 2, line.length) !== "\";") return code;
  const end = line.length - 2;
  let at = end;
  let more = at > 0 && isModuleChar(line.slice(at - 1, at));
  while (more) {
    //@ invariant at <= end
    //@ invariant more <==> (at > 0 && isModuleChar(line.slice(at - 1, at)))
    //@ invariant runStart(line, at) === runStart(line, end)
    //@ decreases at
    at = at - 1;
    more = at > 0 && isModuleChar(line.slice(at - 1, at));
  }
  if (at === end) return code;
  const module = line.slice(at - 5, line.length - 2);
  if (at >= 24 && line.slice(0, 9) === "import { " && line.slice(at - 14, at) === " } from \"node:") {
    const names = line.slice(9, at - 14);
    let i = 0;
    let plain = true;
    while (i < names.length && plain) {
      //@ invariant i <= names.length
      //@ invariant plain ==> noLineEndFrom(names, i) === noLineEndFrom(names, 0)
      //@ invariant !plain ==> !noLineEndFrom(names, 0)
      //@ decreases names.length - i
      plain = !isLineEnd(names.slice(i, i + 1));
      i = i + 1;
    }
    if (plain) return { kind: 1, names: names, module: module };
  }
  if (at >= 25 && line.slice(0, 12) === "import * as " && line.slice(at - 12, at) === " from \"node:" && isNameStart(line.slice(12, 13))) {
    const rest = line.slice(13, at - 12);
    let j = 0;
    let named = true;
    while (j < rest.length && named) {
      //@ invariant j <= rest.length
      //@ invariant named ==> nameCharsFrom(rest, j) === nameCharsFrom(rest, 0)
      //@ invariant !named ==> !nameCharsFrom(rest, 0)
      //@ decreases rest.length - j
      named = isNameChar(rest.slice(j, j + 1));
      j = j + 1;
    }
    if (named) return { kind: 2, names: line.slice(12, at - 12), module: module };
  }
  return code;
}

// The spot functions, each proved from readBodyLine's contract and run by body-rules.test.ts. They sit here: lsc
// writes an imported function's contract into another module with its helpers unqualified and without their module,
// so such a spot in body-rules.test.ts can't build. The refuted spots there call these.

// pdd_spot: a named import of one of Node's modules is read as one, with its names and its module.
//@ ensures \result.kind === 1 && \result.names === "a, b" && \result.module === "node:fs"
export function spotNamed(): BodyLine {
  return readBodyLine("import { a, b } from \"node:fs\";");
}

// pdd_spot: a namespace import of one of Node's modules is read as one, with its name and its module.
//@ ensures \result.kind === 2 && \result.names === "path" && \result.module === "node:path"
export function spotNamespace(): BodyLine {
  return readBodyLine("import * as path from \"node:path\";");
}

// pdd_spot: a module's name may hold a /, as fs/promises does.
//@ ensures \result.kind === 1 && \result.names === "readFile" && \result.module === "node:fs/promises"
export function spotModulePath(): BodyLine {
  return readBodyLine("import { readFile } from \"node:fs/promises\";");
}

// pdd_spot: the gate's export of a body's entry is read as the line the gate leaves out.
//@ ensures \result.kind === 3
export function spotExport(): BodyLine {
  return readBodyLine("export { verusGateModule };");
}

// pdd_spot: a line of code is code.
//@ ensures \result.kind === 0
export function spotCode(): BodyLine {
  return readBodyLine("const found = 1;");
}

// pdd_spot: an import of anything but one of Node's modules is code, which the gate keeps.
//@ ensures \result.kind === 0
export function spotOtherModule(): BodyLine {
  return readBodyLine("import { a } from \"./a.ts\";");
}

// pdd_spot: a module's name holds only lowercase letters, _ and /.
//@ ensures \result.kind === 0
export function spotUpperModule(): BodyLine {
  return readBodyLine("import { a } from \"node:Fs\";");
}

// pdd_spot: a line with anything after its ; is code.
//@ ensures \result.kind === 0
export function spotAfterEnd(): BodyLine {
  return readBodyLine("import { a } from \"node:fs\"; ");
}

// pdd_spot: a namespace's name can't start with a digit.
//@ ensures \result.kind === 0
export function spotDigitName(): BodyLine {
  return readBodyLine("import * as 9x from \"node:fs\";");
}

// pdd_spot: an export of any other name is code.
//@ ensures \result.kind === 0
export function spotOtherExport(): BodyLine {
  return readBodyLine("export { main };");
}
