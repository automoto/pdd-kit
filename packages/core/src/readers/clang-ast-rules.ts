/**
 * The decisions readers/clang-ast.ts makes while it reads clang's JSON AST, on plain values, proved with LemmaScript:
 * which file and line each place clang printed is in, whether the tree's root and each node of it can be read, and
 * whether a function declaration becomes a record, is left out, or is unread. JSON.parse, the walk of the tree, the
 * shape checks of a place and a node, and the words of each unread line stay in clang-ast.ts.
 */

/**
 * A place as clang printed it, in the order it printed them: whether it printed a file (`fileGiven`) and which, whether
 * it printed a line (`lineGiven`) and which, and the place's byte offset.
 */
export type PrintedPlace = { fileGiven: boolean; file: string; lineGiven: boolean; line: number; offset: number };

/** A place read from the places before it: `known` when a file and a line came at or before it, with those and its offset. */
export type ReadPlace = { known: boolean; file: string; line: number; offset: number };

/** Whether any of the first `n` places printed a file. */
//@ pure
export function fileBefore(places: PrintedPlace[], n: number): boolean {
  //@ type n nat
  //@ decreases n
  if (n < 1 || n > places.length) return false;
  if (places[n - 1]!.fileGiven) return true;
  return fileBefore(places, n - 1);
}

/** The file the last of the first `n` places that printed one printed, or "" when none did. */
//@ pure
export function lastFile(places: PrintedPlace[], n: number): string {
  //@ type n nat
  //@ decreases n
  if (n < 1 || n > places.length) return "";
  if (places[n - 1]!.fileGiven) return places[n - 1]!.file;
  return lastFile(places, n - 1);
}

/** Whether any of the first `n` places printed a line. */
//@ pure
export function lineBefore(places: PrintedPlace[], n: number): boolean {
  //@ type n nat
  //@ decreases n
  if (n < 1 || n > places.length) return false;
  if (places[n - 1]!.lineGiven) return true;
  return lineBefore(places, n - 1);
}

/** The line the last of the first `n` places that printed one printed, or 0 when none did. */
//@ pure
export function lastLine(places: PrintedPlace[], n: number): number {
  //@ type n nat
  //@ decreases n
  if (n < 1 || n > places.length) return 0;
  if (places[n - 1]!.lineGiven) return places[n - 1]!.line;
  return lastLine(places, n - 1);
}

/**
 * The places clang printed, `places`, in the order it printed them, each read from those before it: clang prints a
 * place's file only when it differs from the place before it, and its line only when the file or the line does.
 */
export function readPlaces(places: PrintedPlace[]): ReadPlace[] {
  //@ type i nat
  // Each place clang printed is in the file and on the line printed last at or before it, and one before any file or line is in no file
  //@ ensures \result.length === places.length
  //@ ensures forall(k: nat, k < places.length ==> \result[k].known === (fileBefore(places, k + 1) && lineBefore(places, k + 1)) && \result[k].offset === places[k].offset)
  //@ ensures forall(k: nat, k < places.length ==> \result[k].file === lastFile(places, k + 1) && \result[k].line === lastLine(places, k + 1))
  const read: ReadPlace[] = [];
  let file = "";
  let fileKnown = false;
  let line = 0;
  let lineKnown = false;
  let i = 0;
  while (i < places.length) {
    //@ invariant i <= places.length
    //@ invariant read.length === i
    //@ invariant fileKnown === fileBefore(places, i) && file === lastFile(places, i)
    //@ invariant lineKnown === lineBefore(places, i) && line === lastLine(places, i)
    //@ invariant forall(k: nat, k < i ==> read[k].known === (fileBefore(places, k + 1) && lineBefore(places, k + 1)) && read[k].offset === places[k].offset)
    //@ invariant forall(k: nat, k < i ==> read[k].file === lastFile(places, k + 1) && read[k].line === lastLine(places, k + 1))
    //@ decreases places.length - i
    const place = places[i]!;
    if (place.fileGiven) {
      file = place.file;
      fileKnown = true;
    }
    if (place.lineGiven) {
      line = place.line;
      lineKnown = true;
    }
    read.push({ known: fileKnown && lineKnown, file: file, line: line, offset: place.offset });
    i = i + 1;
  }
  return read;
}

/**
 * Whether the tree can be read at all: "not-a-translation-unit" when its root isn't a translation unit's
 * (`translationUnit`), "no-declarations" when the translation unit doesn't list its declarations (`listed`), which clang
 * prints even when there are none, so a tree without the list is cut short, and "read" otherwise.
 */
export function rootVerdict(translationUnit: boolean, listed: boolean): string {
  // A tree is read only when its root is a translation unit that lists its declarations
  //@ ensures \result === "read" <==> (translationUnit && listed)
  //@ ensures \result === (!translationUnit ? "not-a-translation-unit" : !listed ? "no-declarations" : "read")
  if (!translationUnit) return "not-a-translation-unit";
  if (!listed) return "no-declarations";
  return "read";
}

/**
 * What becomes of a node of the tree: "not-a-node" when it isn't an object (`object`), "children-not-listed" when it
 * has children (`childrenGiven`) that aren't a list (`childrenListed`), both unread, and "read" otherwise.
 */
export function nodeVerdict(object: boolean, childrenGiven: boolean, childrenListed: boolean): string {
  // A node of the tree is read only when it is an object whose children, when it has any, are a list, and is unread otherwise
  //@ ensures \result === "read" <==> (object && (!childrenGiven || childrenListed))
  //@ ensures \result === (!object ? "not-a-node" : childrenGiven && !childrenListed ? "children-not-listed" : "read")
  if (!object) return "not-a-node";
  if (childrenGiven && !childrenListed) return "children-not-listed";
  return "read";
}

/**
 * What becomes of a function declaration: "left-out" for one clang made up itself (`implicit`), a builtin it declares;
 * "record" for one with an id (`idText`), a name (`nameText`), an earlier declaration (`earlierGiven`) named as clang
 * names one (`earlierText`) when it has one, and a start in a file (`started`); and otherwise the first reason it is
 * unread: "no-id-or-name", "bad-earlier" or "no-start".
 */
export function functionVerdict(implicit: boolean, idText: boolean, nameText: boolean, earlierGiven: boolean, earlierText: boolean, started: boolean): string {
  // A function clang made up is left out, and any other is a record exactly when it has an id, a name, an earlier declaration as clang names one, and a start, and is unread otherwise
  //@ ensures \result === "left-out" <==> implicit
  //@ ensures \result === "record" <==> (!implicit && idText && nameText && (!earlierGiven || earlierText) && started)
  // Note: the exact verdict, with the first unread reason that holds.
  //@ ensures \result === (implicit ? "left-out" : !(idText && nameText) ? "no-id-or-name" : earlierGiven && !earlierText ? "bad-earlier" : !started ? "no-start" : "record")
  if (implicit) return "left-out";
  if (!idText || !nameText) return "no-id-or-name";
  if (earlierGiven && !earlierText) return "bad-earlier";
  if (!started) return "no-start";
  return "record";
}

// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. clang-ast-rules.test.ts runs them in Node, and its
// refuted spots claim a wrong answer from a spot's proved contract.

/** Four places as clang prints them: a file and a line, then neither, then a line alone, then a file alone. */
//@ pure
export function samplePlaces(): PrintedPlace[] {
  // Note: the call is the function itself, which the spot functions rely on.
  //@ ensures \result === samplePlaces()
  return [
    { fileGiven: true, file: "a.c", lineGiven: true, line: 3, offset: 10 },
    { fileGiven: false, file: "", lineGiven: false, line: 0, offset: 20 },
    { fileGiven: false, file: "", lineGiven: true, line: 5, offset: 30 },
    { fileGiven: true, file: "b.h", lineGiven: false, line: 0, offset: 40 },
  ];
}

// pdd_spot: the first place is on the line it printed.
//@ ensures \result === 3
export function spotFirstLine(): number {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return 0;
  return read[0]!.line;
}

// pdd_spot: a place that prints nothing keeps its own offset.
//@ ensures \result === 20
export function spotSecondOffset(): number {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return 0;
  return read[1]!.offset;
}

// pdd_spot: a place that prints a line alone keeps its own offset.
//@ ensures \result === 30
export function spotThirdOffset(): number {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return 0;
  return read[2]!.offset;
}

// pdd_spot: a place that prints no file is in the file printed before it.
//@ ensures \result === "a.c"
export function spotCarriedFile(): string {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return "";
  return read[1]!.file;
}

// pdd_spot: a place that prints a line alone keeps the file and takes the line.
//@ ensures \result === 5
export function spotCarriedLine(): number {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return 0;
  return read[2]!.line;
}

// pdd_spot: a place that prints a new file alone keeps the line printed before it.
//@ ensures \result === 5
export function spotNewFileKeepsLine(): number {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return 0;
  return read[3]!.line;
}

// pdd_spot: a place keeps its own offset.
//@ ensures \result === 40
export function spotOwnOffset(): number {
  const read = readPlaces(samplePlaces());
  if (read.length !== 4) return 0;
  return read[3]!.offset;
}

// pdd_spot: a place before any file is in no file.
//@ ensures \result === false
export function spotNoFileYet(): boolean {
  const read = readPlaces([{ fileGiven: false, file: "", lineGiven: true, line: 1, offset: 0 }]);
  if (read.length !== 1) return true;
  return read[0]!.known;
}

// pdd_spot: a translation unit that lists its declarations is read.
//@ ensures \result === "read"
export function spotRootRead(): string {
  return rootVerdict(true, true);
}

// pdd_spot: a root that isn't a translation unit is unread.
//@ ensures \result === "not-a-translation-unit"
export function spotRootNotTranslationUnit(): string {
  return rootVerdict(false, true);
}

// pdd_spot: a translation unit with no list of declarations is cut short.
//@ ensures \result === "no-declarations"
export function spotRootCutShort(): string {
  return rootVerdict(true, false);
}

// pdd_spot: an object node with no children is read.
//@ ensures \result === "read"
export function spotNodeRead(): string {
  return nodeVerdict(true, false, false);
}

// pdd_spot: a node that isn't an object is unread.
//@ ensures \result === "not-a-node"
export function spotNodeNotObject(): string {
  return nodeVerdict(false, false, false);
}

// pdd_spot: a node whose children aren't a list is unread.
//@ ensures \result === "children-not-listed"
export function spotNodeChildrenNotListed(): string {
  return nodeVerdict(true, true, false);
}

// pdd_spot: a function with an id, a name, an earlier declaration and a start is a record.
//@ ensures \result === "record"
export function spotFunctionRecord(): string {
  return functionVerdict(false, true, true, true, true, true);
}

// pdd_spot: a first declaration with no earlier one is a record.
//@ ensures \result === "record"
export function spotFirstDeclaration(): string {
  return functionVerdict(false, true, true, false, false, true);
}

// pdd_spot: a builtin clang declares itself is left out, whatever else it lacks.
//@ ensures \result === "left-out"
export function spotImplicitLeftOut(): string {
  return functionVerdict(true, false, false, true, false, false);
}

// pdd_spot: a function with no name is unread.
//@ ensures \result === "no-id-or-name"
export function spotNoName(): string {
  return functionVerdict(false, true, false, false, false, true);
}

// pdd_spot: an earlier declaration named in no way clang does is unread.
//@ ensures \result === "bad-earlier"
export function spotBadEarlier(): string {
  return functionVerdict(false, true, true, true, false, true);
}

// pdd_spot: a function with an earlier declaration but no start in a file is unread for its start.
//@ ensures \result === "no-start"
export function spotEarlierNoStart(): string {
  return functionVerdict(false, true, true, true, true, false);
}

// pdd_spot: a function that starts at no place in a file is unread.
//@ ensures \result === "no-start"
export function spotNoStart(): string {
  return functionVerdict(false, true, true, false, false, false);
}
