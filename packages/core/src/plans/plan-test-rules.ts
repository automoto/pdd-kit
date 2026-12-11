/**
 * The rules the plan check matches a plan's test scenarios and invariants against its repository by, as functions of
 * plain values. The caller reads the repository's files, their declarations and their comments, and passes in what it
 * found: each file's declared names, its lines already trimmed, and what each comment is.
 *
 * Value domain: any strings and arrays. The proofs read a string as Unicode characters where Node reads UTF-16 code
 * units; the rules only compare whole strings, prefixes, suffixes and substrings, so both readings answer alike, and
 * plan-test-rules-domain.test.ts checks Node on characters outside the Basic Multilingual Plane and lone surrogates.
 */

/** The comment and attribute syntax read above a declaration: each mark is matched at the start or the end of a line. */
export interface CommentSyntax {
  /** What a block comment opens with. */
  opens: string[];
  /** What a block comment closes with. */
  closes: string[];
  /** What a line comment or an attribute starts with. */
  lineStarts: string[];
}

/**
 * The comment and attribute syntax of every language a test may be in: the line and block comments of Rust, TypeScript,
 * C#, C and TLA+, Rust's `#[…]` and `#![…]` attributes, and C#'s `[…]`.
 */
export function commentSyntax(): CommentSyntax {
  // Note: the syntax itself, so a proof that imports this file can read it.
  //@ ensures \result.opens === ["/*", "(*"] && \result.closes === ["*/", "*)"] && \result.lineStarts === ["//", "#[", "#![", "[", "\\*"]
  return {
    opens: ["/*", "(*"],
    closes: ["*/", "*)"],
    lineStarts: ["//", "#[", "#![", "[", "\\*"],
  };
}

/** Whether `name` is the part of `full` after its last dot, or all of `full` when it has none. */
export function isLastPart(full: string, name: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to given names.
  //@ ensures \result <==> (name.indexOf(".") < 0 && (full === name || full.length > name.length && full.slice(full.length - (name.length + 1), full.length) === "." + name))
  return name.indexOf(".") < 0 && (full === name || full.length > name.length && full.slice(full.length - (name.length + 1), full.length) === "." + name);
}

/** The part of `name` after its last dot: the whole name when it has none. */
export function lastPart(name: string): string {
  //@ type start nat
  // Note: the rule itself, so a proof that imports this file can apply it to a given name.
  //@ ensures isLastPart(name, \result)
  let start = name.length;
  while (start > 0 && name.slice(start - 1, start) !== ".") {
    //@ invariant start <= name.length
    //@ invariant forall(k: nat, start <= k && k < name.length ==> name.slice(k, k + 1) !== ".")
    //@ decreases start
    start = start - 1;
  }
  return name.slice(start, name.length);
}

/** Whether one of `names` is `name`, whole or by its part after the last dot. */
export function declaresName(names: string[], name: string): boolean {
  //@ type i nat
  // A file declares a test a scenario names when one of its declarations has that name, whole or as the part after its last dot
  //@ ensures \result <==> exists(i: nat, i < names.length && (names[i] === name || isLastPart(names[i], name)))
  let found = false;
  let i = 0;
  while (!found && i < names.length) {
    //@ invariant i <= names.length
    //@ invariant found ==> i >= 1 && (names[i - 1] === name || isLastPart(names[i - 1], name))
    //@ invariant !found ==> forall(j: nat, j < i ==> !(names[j] === name || isLastPart(names[j], name)))
    //@ decreases names.length - i
    found = names[i] === name || isLastPart(names[i]!, name);
    i = i + 1;
  }
  return found;
}

/** Whether `text` holds one of `marks` anywhere in it. */
export function holdsOne(text: string, marks: string[]): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given text.
  //@ ensures \result <==> exists(i: nat, i < marks.length && text.indexOf(marks[i]) >= 0)
  return marks.some(mark => text.indexOf(mark) >= 0);
}

/** Whether one of a scenario's `tags` is one of `ran`, the statuses of a test whose check ran. */
export function isRan(tags: string[], ran: string[]): boolean {
  //@ type i nat
  // Note: the rule itself, so a proof that imports this file can apply it to given tags.
  //@ ensures \result <==> exists(i: nat, i < tags.length && ran.includes(tags[i]))
  let i = 0;
  while (i < tags.length && !ran.includes(tags[i]!)) {
    //@ invariant i <= tags.length
    //@ invariant forall(j: nat, j < i ==> !ran.includes(tags[j]))
    //@ decreases tags.length - i
    i = i + 1;
  }
  return i < tags.length;
}

/**
 * Whether a scenario with tags `tags` naming the tests `names` names a test no file declares: one of its tags is one of
 * `ran`, it names one test, and none of the files read, each given by the names it declares in `declared`, declares it.
 */
export function isUnknownTest(tags: string[], ran: string[], names: string[], declared: string[][]): boolean {
  //@ type f nat
  // The plan check reports a scenario whose check ran and that names one test when no file it read declares that test
  //@ ensures \result <==> (names.length === 1 && exists(i: nat, i < tags.length && ran.includes(tags[i])) && forall(g: nat, g < declared.length ==> !exists(i: nat, i < declared[g].length && (declared[g][i] === names[0] || isLastPart(declared[g][i], names[0])))))
  if (names.length !== 1 || !isRan(tags, ran)) return false;
  let anywhere = false;
  let f = 0;
  while (!anywhere && f < declared.length) {
    //@ invariant names.length === 1
    //@ invariant f <= declared.length
    //@ invariant anywhere ==> f >= 1 && exists(i: nat, i < declared[f - 1].length && (declared[f - 1][i] === names[0] || isLastPart(declared[f - 1][i], names[0])))
    //@ invariant !anywhere ==> forall(g: nat, g < f ==> !exists(i: nat, i < declared[g].length && (declared[g][i] === names[0] || isLastPart(declared[g][i], names[0]))))
    //@ decreases declared.length - f
    anywhere = declaresName(declared[f]!, names[0]!);
    f = f + 1;
  }
  return !anywhere;
}

/**
 * Whether a file whose declarations have the names `names` is one of the unit's tests files: a formal group links it
 * (`linked`), or it declares a test one of the scenarios names (`scenarioTests`) that no linked file declares
 * (`linkedNames`, the names of the tests the linked files declare). A test a linked file declares is that file's, so
 * another unit's file that declares a test of the same name isn't one of this unit's tests files on that account.
 */
export function isTestsFile(linked: boolean, names: string[], scenarioTests: string[], linkedNames: string[]): boolean {
  //@ type k nat
  // A file is one of the unit's tests files when a formal group links it or it declares a test some scenario names that no linked file declares
  //@ ensures \result <==> (linked || exists(j: nat, j < scenarioTests.length && exists(i: nat, i < names.length && (names[i] === scenarioTests[j] || isLastPart(names[i], scenarioTests[j]))) && !exists(i: nat, i < linkedNames.length && (linkedNames[i] === scenarioTests[j] || isLastPart(linkedNames[i], scenarioTests[j])))))
  if (linked) return true;
  let declares = false;
  let k = 0;
  while (!declares && k < scenarioTests.length) {
    //@ invariant k <= scenarioTests.length
    //@ invariant declares ==> k >= 1 && exists(i: nat, i < names.length && (names[i] === scenarioTests[k - 1] || isLastPart(names[i], scenarioTests[k - 1]))) && !exists(i: nat, i < linkedNames.length && (linkedNames[i] === scenarioTests[k - 1] || isLastPart(linkedNames[i], scenarioTests[k - 1])))
    //@ invariant !declares ==> forall(j: nat, j < k ==> !(exists(i: nat, i < names.length && (names[i] === scenarioTests[j] || isLastPart(names[i], scenarioTests[j]))) && !exists(i: nat, i < linkedNames.length && (linkedNames[i] === scenarioTests[j] || isLastPart(linkedNames[i], scenarioTests[j])))))
    //@ decreases scenarioTests.length - k
    const inFile = declaresName(names, scenarioTests[k]!);
    const inLinked = declaresName(linkedNames, scenarioTests[k]!);
    declares = inFile && !inLinked;
    k = k + 1;
  }
  return declares;
}

/**
 * Whether a declaration of a tests file named `name`, a test when `test`, is one no scenario names: `scenarioTests`, the
 * tests the scenarios name, holds neither its whole name nor `last`, the part of its name after the last dot.
 */
export function isMissingTest(test: boolean, name: string, last: string, scenarioTests: string[]): boolean {
  //@ requires isLastPart(name, last)
  // The plan check reports each test of the unit's tests files that no scenario names, whole or by the part of its name after the last dot
  //@ ensures \result <==> (test && !scenarioTests.includes(name) && !scenarioTests.includes(last))
  return test && !scenarioTests.includes(name) && !scenarioTests.includes(last);
}

/** Whether `text` starts with one of `marks`. */
export function startsWithOne(text: string, marks: string[]): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given line.
  //@ ensures \result <==> exists(i: nat, i < marks.length && text.slice(0, marks[i].length) === marks[i])
  return marks.some(mark => text.slice(0, mark.length) === mark);
}

/** Whether `text` ends with one of `marks`. */
export function endsWithOne(text: string, marks: string[]): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given line.
  //@ ensures \result <==> exists(i: nat, i < marks.length && marks[i].length <= text.length && text.slice(text.length - marks[i].length, text.length) === marks[i])
  return marks.some(mark => mark.length <= text.length && text.slice(text.length - mark.length, text.length) === mark);
}

/**
 * The comment and attribute lines among the first `count` lines of `trimmed`, read upward from the last of them and
 * joined in that order: inside a block comment (`inBlock`), or on a line that closes one, every line up to the one that
 * opens it; otherwise a line comment or an attribute; the first other line ends the reading.
 */
export function commentsAbove(trimmed: string[], count: number, inBlock: boolean, syntax: CommentSyntax): string {
  //@ type count nat
  // Note: the reading itself, one line at a time, so a proof that imports this file can follow it.
  //@ ensures count === 0 || count > trimmed.length ==> \result === ""
  //@ ensures count > 0 && count <= trimmed.length && (inBlock || endsWithOne(trimmed[count - 1], syntax.closes)) ==> \result === trimmed[count - 1] + commentsAbove(trimmed, count - 1, !startsWithOne(trimmed[count - 1], syntax.opens), syntax)
  //@ ensures count > 0 && count <= trimmed.length && !inBlock && !endsWithOne(trimmed[count - 1], syntax.closes) && startsWithOne(trimmed[count - 1], syntax.lineStarts) ==> \result === trimmed[count - 1] + commentsAbove(trimmed, count - 1, false, syntax)
  //@ ensures count > 0 && count <= trimmed.length && !inBlock && !endsWithOne(trimmed[count - 1], syntax.closes) && !startsWithOne(trimmed[count - 1], syntax.lineStarts) ==> \result === ""
  //@ decreases count
  if (count === 0 || count > trimmed.length) return "";
  const above = trimmed[count - 1]!;
  if (inBlock || endsWithOne(above, syntax.closes)) {
    return above + commentsAbove(trimmed, count - 1, !startsWithOne(above, syntax.opens), syntax);
  }
  if (startsWithOne(above, syntax.lineStarts)) return above + commentsAbove(trimmed, count - 1, false, syntax);
  return "";
}

/**
 * Whether the declaration with `above` lines of `trimmed` (each line already trimmed) above it, on its 1-based line
 * `above + 1`, carries one of `markers` in the comment and attribute lines right above it, read as `commentsAbove` reads
 * them, one line at a time in a loop.
 */
export function isMarkedAbove(trimmed: string[], above: number, markers: string[], syntax: CommentSyntax): boolean {
  //@ type above nat
  //@ type count nat
  // A declaration carries a test's marker when the comment and attribute lines right above it, read up to the first other line, hold that marker
  //@ ensures \result <==> holdsOne(commentsAbove(trimmed, above, false, syntax), markers)
  let text = "";
  let inBlock = false;
  let count = above;
  while (count > 0 && count <= trimmed.length) {
    //@ invariant commentsAbove(trimmed, above, false, syntax) === text + commentsAbove(trimmed, count, inBlock, syntax)
    //@ decreases count
    const next = trimmed[count - 1]!;
    const block: boolean = inBlock || endsWithOne(next, syntax.closes);
    if (block || startsWithOne(next, syntax.lineStarts)) {
      text = text + next;
      inBlock = block && !startsWithOne(next, syntax.opens);
      count = count - 1;
    } else {
      count = 0;
    }
  }
  return holdsOne(text, markers);
}

/**
 * Where the file a hosted link names starts among `parts`, its path's parts after `blob/`, `src/`, `tree/` or `raw/`:
 * the first part after the ref's first one from which the parts, joined by `/`, are one of `known`, so a ref with
 * slashes in it still finds the file; 0 when none is. Each tail is joined and looked up only once the longer ones
 * weren't found.
 */
export function hostedTail(parts: string[], known: Set<string>): number {
  //@ type at nat
  // A hosted link names the longest tail of its path after the ref's first part that is a repository file, and no file when no tail is one
  //@ ensures \result === 0 || exists(a: nat, \result === a && 1 <= a && a < parts.length && known.has(parts.slice(a, parts.length).join("/")) && forall(b: nat, 1 <= b && b < a ==> !known.has(parts.slice(b, parts.length).join("/"))))
  //@ ensures \result === 0 ==> forall(a: nat, 1 <= a && a < parts.length ==> !known.has(parts.slice(a, parts.length).join("/")))
  let at = 1;
  while (at < parts.length && !known.has(parts.slice(at, parts.length).join("/"))) {
    //@ invariant 1 <= at
    //@ invariant forall(b: nat, 1 <= b && b < at && b < parts.length ==> !known.has(parts.slice(b, parts.length).join("/")))
    //@ decreases parts.length - at
    at = at + 1;
  }
  return at < parts.length ? at : 0;
}

/**
 * Whether a comment can state an invariant's sentence: a promise comment (`promise`) in code, or any comment in a
 * model (`model`), and never a note (`note`).
 */
export function canState(model: boolean, promise: boolean, note: boolean): boolean {
  // A comment can state an invariant's sentence when it is a promise comment in code, or any comment in a model, and is not a note
  //@ ensures \result <==> ((model || promise) && !note)
  return (model || promise) && !note;
}

/**
 * Where the question about a name points once another contract of that name is read: nowhere (`""`) once one of its
 * contracts carries a promise comment, else at the first contract read that has none. `has` and `prev` are what the
 * name had before; `annotated` and `place` are the contract just read.
 */
export function nextPlace(has: boolean, prev: string, annotated: boolean, place: string): string {
  // A name is asked about at its first contract with no promise comment, and no longer once any contract of that name carries one
  //@ ensures annotated || (has && prev === "") ==> \result === ""
  //@ ensures !annotated && has && prev !== "" ==> \result === prev
  //@ ensures !annotated && !has ==> \result === place
  if (annotated) return "";
  return has ? prev : place;
}

/** The first of `places` that isn't empty, or `""` when none is. */
export function firstPlace(places: string[]): string {
  //@ type k nat
  // The question about an invariant points at the first of its entrypoint's names that is asked about, and there is none when no name is
  //@ ensures \result === "" <==> forall(j: nat, j < places.length ==> places[j] === "")
  //@ ensures \result !== "" ==> exists(j: nat, j < places.length && \result === places[j] && forall(i: nat, i < j ==> places[i] === ""))
  let k = 0;
  while (k < places.length && places[k] === "") {
    //@ invariant k <= places.length
    //@ invariant forall(j: nat, j < k ==> places[j] === "")
    //@ decreases places.length - k
    k = k + 1;
  }
  return k < places.length ? places[k]! : "";
}

// The examples of the upward reading and the marker rule sit here, beside the rules: both type a line count as a natural
// number, which a tests file importing them would read as an integer.

// pdd_spot: the comment lines above are read upward, nearest first, up to the first other line.
//@ ensures \result === "// b// a"
export function spotCommentsReadUpward(): string {
  return commentsAbove(["fn other() {}", "// a", "// b", "fn renews() {}"], 3, false, commentSyntax());
}

// pdd_spot: a code line right above stops the reading at once, as the upward reading's contract states.
//@ ensures \result === ""
export function spotCodeLineStopsReading(): string {
  const syntax = commentSyntax();
  let text = "unread";
  text = commentsAbove(["fn other() {}"], 1, false, syntax);
  return text;
}

// pdd_spot: a pdd_spot comment right above a declaration marks it as a test.
//@ ensures \result === true
export function spotMarkedByLineComment(): boolean {
  return isMarkedAbove(["/// pdd_spot: a loan due on day 10 renewed on day 3 is due on day 24.", "proof fn renews() {}"], 1, ["pdd_spot", "pdd_refute"], commentSyntax());
}

// pdd_spot: a blank line between them ends the reading.
//@ ensures \result === false
export function spotBlankLineEndsReading(): boolean {
  return isMarkedAbove(["// pdd_spot: renews", "", "fn renews() {}"], 2, ["pdd_spot", "pdd_refute"], commentSyntax());
}

// pdd_spot: every line of a block comment above is read, up to the line that opens it.
//@ ensures \result === true
export function spotMarkedByBlockComment(): boolean {
  return isMarkedAbove(["/*", "pdd_spot: renews", "*/", "void renews(void);"], 3, ["pdd_spot", "pdd_refute"], commentSyntax());
}

// pdd_spot: a Rust attribute above carries the refuted test's marker.
//@ ensures \result === true
export function spotMarkedByAttribute(): boolean {
  return isMarkedAbove(["#[cfg(pdd_refute = \"renews twice\")]", "fn renews_twice() {}"], 1, ["pdd_spot", "pdd_refute"], commentSyntax());
}

// pdd_spot: a marker in code above is no comment, so it is not read.
//@ ensures \result === false
export function spotMarkerInCodeUnread(): boolean {
  return isMarkedAbove(["let pdd_spot = 1;", "fn renews() {}"], 1, ["pdd_spot", "pdd_refute"], commentSyntax());
}

// pdd_spot: a declaration on the first line has nothing above it.
//@ ensures \result === false
export function spotFirstLineUnmarked(): boolean {
  return isMarkedAbove(["fn renews() {}"], 0, ["pdd_spot", "pdd_refute"], commentSyntax());
}
