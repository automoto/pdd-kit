/**
 * What Verus and rustc report, read from the text they print, kept apart from JSON parsing, the file system and the
 * processes so that it is proved. JavaScript counts a text in UTF-16 code units and the proof counts it in code points;
 * for well-formed text, with no lone surrogate, each function answers the same either way, since none returns a place
 * in a text, its character tests compare with ASCII, and it cuts a text only at an ASCII character.
 */

/** How the output reader reads `text` from its character `i` on, `depth` braces deep, inside a string or not, the current object begun at `start`, after `found`. */
//@ pure
export function objectTextsFrom(text: string, i: number, depth: number, inString: boolean, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type depth nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return found;
  const c = text.slice(i, i + 1);
  if (inString) {
    if (c === "\\") return objectTextsFrom(text, i + 2, depth, true, start, found);
    if (c === "\"") return objectTextsFrom(text, i + 1, depth, false, start, found);
    return objectTextsFrom(text, i + 1, depth, true, start, found);
  }
  if (c === "\"" && depth > 0) return objectTextsFrom(text, i + 1, depth, true, start, found);
  if (c === "{" && depth === 0) return objectTextsFrom(text, i + 1, 1, false, i, found);
  if (c === "{") return objectTextsFrom(text, i + 1, depth + 1, false, start, found);
  if (c === "}" && depth === 1) return objectTextsFrom(text, i + 1, 0, false, start, [...found, text.slice(start, i + 1)]);
  if (c === "}" && depth > 1) return objectTextsFrom(text, i + 1, depth - 1, false, start, found);
  return objectTextsFrom(text, i + 1, depth, false, start, found);
}

/**
 * The text of each top-level JSON object in `text`, in order, the way Verus prints one for each package it verified: from
 * a `{` outside every object to the `}` that closes it, where a brace inside a string doesn't count and a backslash in a
 * string escapes the character after it. A loop, so a long output needs no stack.
 */
export function jsonObjectTexts(text: string): string[] {
  // The Verus output reader takes each top-level brace-delimited text in the output, from an opening brace to the brace that closes it, counting no brace inside a string
  //@ ensures \result === objectTextsFrom(text, 0, 0, false, 0, [])
  //@ type i nat
  //@ type depth nat
  //@ type start nat
  const found: string[] = [];
  let i = 0;
  let depth = 0;
  let inString = false;
  let start = 0;
  while (i < text.length) {
    //@ invariant objectTextsFrom(text, i, depth, inString, start, found) === objectTextsFrom(text, 0, 0, false, 0, [])
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (inString) {
      if (c === "\\") i = i + 1;
      else if (c === "\"") inString = false;
    } else if (c === "\"" && depth > 0) inString = true;
    else if (c === "{") {
      if (depth === 0) start = i;
      depth = depth + 1;
    } else if (c === "}" && depth > 0) {
      if (depth === 1) found.push(text.slice(start, i + 1));
      depth = depth - 1;
    }
    i = i + 1;
  }
  return found;
}

/** One function's result in a report, as Verus lists it: its name, and whether Verus marked that check a success. */
export type FunctionEntry = { name: string; success: boolean };

/** A function's verdict in a report: verified only when every result Verus lists for it is a success. */
export type FunctionResult = { name: string; verified: boolean };

/**
 * Each function `entries` names, once, in the order it first appears, with its verdict. One pass, which keeps each
 * name's verdict so far by name, then one over the names.
 */
export function functionResults(entries: FunctionEntry[]): FunctionResult[] {
  // The Verus report reader lists each function Verus names once, and no function Verus doesn't name
  //@ ensures forall(k: nat, k < entries.length ==> exists(m: nat, m < \result.length && \result[m].name === entries[k].name))
  //@ ensures forall(k: nat, k < \result.length ==> exists(j: nat, j < entries.length && entries[j].name === \result[k].name))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].name !== \result[b].name))
  // The Verus report reader marks a function verified only when every result Verus lists for it is a success
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].verified <==> forall(j: nat, j < entries.length && entries[j].name === \result[k].name ==> entries[j].success)))
  //@ type i nat
  //@ type k nat
  const verdicts = new Map<string, boolean>();
  const names: string[] = [];
  let i = 0;
  while (i < entries.length) {
    //@ invariant i <= entries.length
    //@ invariant forall(m: nat, m < i ==> names.includes(entries[m].name))
    //@ invariant forall(m: nat, m < names.length ==> exists(j: nat, j < i && entries[j].name === names[m]))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < names.length ==> names[a] !== names[b]))
    //@ invariant forall(m: nat, m < names.length ==> verdicts.has(names[m]))
    //@ invariant forall(s: string, verdicts.has(s) ==> names.includes(s))
    //@ invariant forall(m: nat, m < names.length ==> (verdicts.get(names[m]) <==> forall(j: nat, j < i && entries[j].name === names[m] ==> entries[j].success)))
    //@ decreases entries.length - i
    const entry = entries[i]!;
    const known = verdicts.get(entry.name);
    if (known !== undefined) verdicts.set(entry.name, known && entry.success);
    else {
      names.push(entry.name);
      verdicts.set(entry.name, entry.success);
    }
    i = i + 1;
  }
  const results: FunctionResult[] = [];
  let k = 0;
  while (k < names.length) {
    //@ invariant k <= names.length
    //@ invariant results.length === k
    //@ invariant forall(m: nat, m < k ==> results[m].name === names[m])
    //@ invariant forall(m: nat, m < k ==> (results[m].verified <==> forall(j: nat, j < entries.length && entries[j].name === results[m].name ==> entries[j].success)))
    //@ decreases names.length - k
    const verdict = verdicts.get(names[k]!);
    results.push({ name: names[k]!, verified: verdict !== undefined && verdict });
    k = k + 1;
  }
  return results;
}

/** A report Verus printed: its header, the fields the caller formats, and each function's verdict, in the order to print them. */
export type ReportSummary = { header: string; functions: FunctionResult[] };

/** `value` in decimal. */
//@ pure
export function numberText(value: number): string {
  // Note: a call is the function itself, which describeReports' proof relies on.
  //@ ensures \result === numberText(value)
  return `${value}`;
}

/** The line that says how one function fared: verified, or FAILED. */
export function functionLine(result: FunctionResult): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given verdict.
  //@ ensures \result === (result.verified ? "  verified " : "  FAILED   ") + result.name
  return (result.verified ? "  verified " : "  FAILED   ") + result.name;
}

/** The lines for `functions` from its `k`th on, after `lines`: one each. */
//@ pure
export function functionLinesFrom(functions: FunctionResult[], k: number, lines: string[]): string[] {
  //@ type k nat
  //@ decreases functions.length - k
  if (k >= functions.length) return lines;
  return functionLinesFrom(functions, k + 1, [...lines, functionLine(functions[k]!)]);
}

/** The lines for `reports` from its `r`th on, after `lines`: each report's header, numbered from 1, then its functions' lines. */
//@ pure
export function reportLinesFrom(reports: ReportSummary[], r: number, lines: string[]): string[] {
  //@ type r nat
  //@ decreases reports.length - r
  if (r >= reports.length) return lines;
  return reportLinesFrom(reports, r + 1, functionLinesFrom(reports[r]!.functions, 0, [...lines, "result " + numberText(r + 1) + ": " + reports[r]!.header]));
}

/** What the report tool prints of the verification results Verus printed. Loops, so a long report needs no stack. */
export function describeReports(reports: ReportSummary[]): string[] {
  // The Verus report reader prints only the line that says Verus printed no verification results exactly when it is given no report
  //@ ensures reports.length === 0 <==> (\result.length === 1 && \result[0] === "Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below.")
  // The Verus report reader prints each report's header and then one line for each function, verified or FAILED as its verdict says
  //@ ensures reports.length > 0 ==> \result === reportLinesFrom(reports, 0, [])
  //@ type r nat
  //@ type k nat
  if (reports.length === 0) return ["Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below."];
  const lines: string[] = [];
  let r = 0;
  while (r < reports.length) {
    //@ invariant r <= reports.length
    //@ invariant r === 0 ==> lines.length === 0
    //@ invariant r > 0 ==> lines.length > 0 && lines[0] === "result 1: " + reports[0].header
    //@ invariant reportLinesFrom(reports, r, lines) === reportLinesFrom(reports, 0, [])
    //@ decreases reports.length - r
    lines.push("result " + numberText(r + 1) + ": " + reports[r]!.header);
    const functions = reports[r]!.functions;
    let k = 0;
    while (k < functions.length) {
      //@ invariant k <= functions.length
      //@ invariant lines.length > 0 && lines[0] === "result 1: " + reports[0].header
      //@ invariant reportLinesFrom(reports, r + 1, functionLinesFrom(functions, k, lines)) === reportLinesFrom(reports, 0, [])
      //@ invariant reports.length > 0
      //@ decreases functions.length - k
      lines.push(functionLine(functions[k]!));
      k = k + 1;
    }
    r = r + 1;
  }
  return lines;
}

/** The lines of `output` from its character `i` on, the current one begun at `start`, after `found`, that start with `{`. */
//@ pure
export function jsonLinesFrom(output: string, i: number, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type start nat
  //@ decreases output.length - i
  if (i >= output.length) return output.slice(start, start + 1) === "{" ? [...found, output.slice(start, output.length)] : found;
  if (output.slice(i, i + 1) === "\n") {
    const kept = output.slice(start, start + 1) === "{" ? [...found, output.slice(start, i)] : found;
    return jsonLinesFrom(output, i + 1, i + 1, kept);
  }
  return jsonLinesFrom(output, i + 1, start, found);
}

/**
 * The lines of `output`, cut at each newline, that start with `{`: where rustc's `--error-format=json` prints one
 * diagnostic, among whatever else was printed. A loop, so a long output needs no stack.
 */
export function jsonLines(output: string): string[] {
  // The Verus probe takes as diagnostic candidates exactly the lines of the output, cut at each newline, that start with a brace
  //@ ensures \result === jsonLinesFrom(output, 0, 0, [])
  //@ type i nat
  //@ type start nat
  const found: string[] = [];
  let i = 0;
  let start = 0;
  while (i < output.length) {
    //@ invariant jsonLinesFrom(output, i, start, found) === jsonLinesFrom(output, 0, 0, [])
    //@ decreases output.length - i
    if (output.slice(i, i + 1) === "\n") {
      if (output.slice(start, start + 1) === "{") found.push(output.slice(start, i));
      start = i + 1;
    }
    i = i + 1;
  }
  if (output.slice(start, start + 1) === "{") found.push(output.slice(start, output.length));
  return found;
}

/** The bracket depth after the characters of `line` from its `i`th on, starting at `depth`: `[` adds one, `]` takes one away. */
//@ pure
export function bracketsFrom(line: string, i: number, depth: number): number {
  //@ type i nat
  //@ decreases line.length - i
  if (i >= line.length) return depth;
  if (line.slice(i, i + 1) === "[") return bracketsFrom(line, i + 1, depth + 1);
  if (line.slice(i, i + 1) === "]") return bracketsFrom(line, i + 1, depth - 1);
  return bracketsFrom(line, i + 1, depth);
}

/** The bracket depth after `line`, starting at `depth`. A loop, so a long line needs no stack. */
export function bracketDepth(line: string, depth: number): number {
  // Note: the rule itself, which innerAttributeLines applies to each line of an inner attribute.
  //@ ensures \result === bracketsFrom(line, 0, depth)
  //@ type i nat
  let i = 0;
  let at = depth;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant bracketsFrom(line, i, at) === bracketsFrom(line, 0, depth)
    //@ decreases line.length - i
    if (line.slice(i, i + 1) === "[") at = at + 1;
    else if (line.slice(i, i + 1) === "]") at = at - 1;
    i = i + 1;
  }
  return at;
}

/**
 * Whether each line of `lines`, each trimmed, from the `at`th on goes before `verus!`, after `moved`: `mode` is 0
 * between items, 1 inside a `/*!` comment, and 2 inside an inner attribute `depth` brackets deep. The first line that
 * is none of these ends the list.
 */
//@ pure
export function movedLinesFrom(lines: string[], at: number, mode: number, depth: number, moved: boolean[]): boolean[] {
  //@ type at nat
  //@ decreases lines.length - at
  if (at >= lines.length) return moved;
  const line = lines[at]!;
  if (mode === 1) {
    const commentNext = line.indexOf("*/") >= 0 ? 0 : 1;
    return movedLinesFrom(lines, at + 1, commentNext, depth, [...moved, true]);
  }
  if (mode === 2) {
    const stillInside = bracketsFrom(line, 0, depth);
    const attributeNext = stillInside <= 0 ? 0 : 2;
    return movedLinesFrom(lines, at + 1, attributeNext, stillInside, [...moved, true]);
  }
  if (line === "" || (line.slice(0, 2) === "//" && line.slice(0, 3) !== "//!" && line.slice(0, 3) !== "///")) return movedLinesFrom(lines, at + 1, 0, depth, [...moved, false]);
  if (line.slice(0, 3) === "//!") return movedLinesFrom(lines, at + 1, 0, depth, [...moved, true]);
  if (line.slice(0, 3) === "/*!") {
    const openedNext = line.indexOf("*/") >= 0 ? 0 : 1;
    return movedLinesFrom(lines, at + 1, openedNext, depth, [...moved, true]);
  }
  if (line.slice(0, 3) === "#![") {
    const openInside = bracketsFrom(line, 0, 0);
    const openNext = openInside <= 0 ? 0 : 2;
    return movedLinesFrom(lines, at + 1, openNext, openInside, [...moved, true]);
  }
  return moved;
}

/**
 * For each of a file's first lines, each trimmed, whether it goes before `verus!`: true for the inner doc comments
 * (`//!`, and comments that open with `/*!`, through the line that closes them) and inner attributes (`#![...]`, through
 * the line that closes their brackets) the file opens with, false for the blank lines and plain comments among them,
 * and nothing for the line that ends them or any line after it. They belong to the module itself, and can't go inside
 * `verus!`. A loop, so a long file needs no stack.
 */
export function innerAttributeLines(lines: string[]): boolean[] {
  // The Verus probe marks to move before verus! exactly the opening marker lines a file starts with, passing over plain comment lines, and stops at its first other line
  //@ ensures \result === movedLinesFrom(lines, 0, 0, 0, [])
  //@ type at nat
  const moved: boolean[] = [];
  let at = 0;
  let mode = 0;
  let depth = 0;
  while (at < lines.length) {
    //@ invariant movedLinesFrom(lines, at, mode, depth, moved) === movedLinesFrom(lines, 0, 0, 0, [])
    //@ invariant mode === 0 || mode === 1 || mode === 2
    //@ done_with movedLinesFrom(lines, at, mode, depth, moved) === moved
    //@ decreases lines.length - at
    const line = lines[at]!;
    if (mode === 1) {
      moved.push(true);
      if (line.indexOf("*/") >= 0) mode = 0;
      at = at + 1;
    } else if (mode === 2) {
      moved.push(true);
      depth = bracketDepth(line, depth);
      if (depth <= 0) mode = 0;
      at = at + 1;
    } else if (line === "" || (line.slice(0, 2) === "//" && line.slice(0, 3) !== "//!" && line.slice(0, 3) !== "///")) {
      moved.push(false);
      at = at + 1;
    } else if (line.slice(0, 3) === "//!") {
      moved.push(true);
      at = at + 1;
    } else if (line.slice(0, 3) === "/*!") {
      moved.push(true);
      if (line.indexOf("*/") < 0) mode = 1;
      at = at + 1;
    } else if (line.slice(0, 3) === "#![") {
      moved.push(true);
      depth = bracketDepth(line, 0);
      if (depth > 0) mode = 2;
      at = at + 1;
    } else break;
  }
  return moved;
}

// The spot functions: answers at exact inputs, each proved from the contracts above alone, and each run by
// verus-result-rules.test.ts. They sit here, beside the readers their contracts name: lsc 0.6.6 writes an imported
// function's contract into a test module with those readers unqualified and without their module, so a spot in
// verus-result-rules.test.ts can't build.

// pdd_spot: each top-level object is taken from the output, text between them left out, an inner object kept inside its own.
//@ ensures \result === ["{\"x\":1}", "{\"y\":{}}"]
export function spotTwoObjects(): string[] {
  return jsonObjectTexts("a{\"x\":1}b{\"y\":{}}");
}

// pdd_spot: a closing brace inside a string doesn't close the object.
//@ ensures \result === ["{\"x\":\"}\"}"]
export function spotBraceInString(): string[] {
  return jsonObjectTexts("{\"x\":\"}\"}");
}

// pdd_spot: an escaped quote inside a string doesn't end the string.
//@ ensures \result === ["{\"x\":\"\\\"}\"}"]
export function spotEscapedQuote(): string[] {
  return jsonObjectTexts("{\"x\":\"\\\"}\"}");
}

// pdd_spot: an object the output never closes isn't taken.
//@ ensures \result.length === 0
export function spotUnclosed(): string[] {
  return jsonObjectTexts("{\"x\":1");
}

// pdd_spot: a closing brace outside every object is passed over.
//@ ensures \result === ["{}"]
export function spotStrayClose(): string[] {
  return jsonObjectTexts("}{}");
}

// pdd_spot: a function Verus lists once as a success and once as a failure gets one verdict, not verified.
//@ ensures \result.length === 1
//@ ensures \result[0].name === "f"
//@ ensures \result[0].verified === false
export function spotFailedOnceFails(): FunctionResult[] {
  return functionResults([{ name: "f", success: true }, { name: "f", success: false }]);
}

// pdd_spot: a function every result lists as a success gets one verdict, verified.
//@ ensures \result.length === 1
//@ ensures \result[0].name === "g"
//@ ensures \result[0].verified === true
export function spotAllSucceeded(): FunctionResult[] {
  return functionResults([{ name: "g", success: true }, { name: "g", success: true }]);
}

// pdd_spot: a report that lists no function gives no verdict.
//@ ensures \result.length === 0
export function spotNoFunctions(): FunctionResult[] {
  return functionResults([]);
}

// pdd_spot: an output with no verification results is reported as a run that checked nothing.
//@ ensures \result === ["Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below."]
export function spotNothingChecked(): string[] {
  return describeReports([]);
}

// pdd_spot: a report prints its header numbered from 1, then a line for each function, FAILED or verified as its verdict says.
//@ ensures \result === ["result 1: h", "  FAILED   f", "  verified g"]
export function spotReportLines(): string[] {
  return describeReports([{ header: "h", functions: [{ name: "f", verified: false }, { name: "g", verified: true }] }]);
}

// pdd_spot: only the lines that start with a brace are read, the last one included, and an indented one is not.
//@ ensures \result === ["{x}", "{z}"]
export function spotJsonLines(): string[] {
  return jsonLines("a\n{x}\n {y}\n{z}");
}

// pdd_spot: an empty output has no diagnostic line.
//@ ensures \result.length === 0
export function spotNoJsonLines(): string[] {
  return jsonLines("");
}

// pdd_spot: inner doc comments and an inner attribute over two lines are moved, blank lines and plain comments among them are not, and the first code line ends the list.
//@ ensures \result === [true, false, false, true, true]
export function spotOpeningItems(): boolean[] {
  return innerAttributeLines(["//! doc", "", "// plain", "#![allow(", "x)]", "fn f() {}", "//! late"]);
}

// pdd_spot: a /*! comment is moved through the line that closes it.
//@ ensures \result === [true, true]
export function spotBlockComment(): boolean[] {
  return innerAttributeLines(["/*! a", "b */", "use x;"]);
}

// pdd_spot: an outer doc comment ends the list, so nothing after it is moved.
//@ ensures \result.length === 0
export function spotOuterDocStops(): boolean[] {
  return innerAttributeLines(["/// outer", "//! inner"]);
}

// pdd_spot: an inner attribute whose brackets never close is moved through the file's last line.
//@ ensures \result === [true, true]
export function spotUnclosedAttribute(): boolean[] {
  return innerAttributeLines(["#![a(", "b"]);
}
