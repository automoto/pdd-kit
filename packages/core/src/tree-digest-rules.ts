// The decisions behind one SHA-256 over a folder's files, the one scripts/sha256-tree.mjs takes: the line each entry adds
// to the text it hashes, and which entries that text can't tell apart. sha256-tree.mjs walks the folder, sorts the
// entries by path in bytewise order and hashes the text; this file only decides, so LemmaScript proves it
// (tree-digest-rules.proof.lean).

/**
 * One entry of a folder: its path from the folder, "./" first, with / between folders; whether it is a regular file;
 * and the file's SHA-256 in lowercase hex, or empty for an entry that isn't a regular file.
 */
export interface TreeEntry {
  path: string;
  isFile: boolean;
  digest: string;
}

/** A list of entries, as a record a contract can quantify over. */
export interface EntryList {
  entries: TreeEntry[];
}

/** The text the digest is taken of, and whether every entry could be written into it so that it reads back as itself. */
export interface TreeText {
  ok: boolean;
  text: string;
}

/** Whether `c` is one lowercase hex digit. */
//@ pure
export function isHexDigit(c: string): boolean {
  // Note: a call is the rule itself, which checkWritable relies on.
  //@ ensures \result === isHexDigit(c)
  return c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f");
}

/** Whether `s`, from its character at `k` on, holds no LF (`\n`). */
//@ pure
export function hasNoLineBreakFrom(s: string, k: number): boolean {
  //@ type k nat
  //@ decreases s.length - k
  if (k >= s.length) return true;
  if (s.slice(k, k + 1) === "\n") return false;
  return hasNoLineBreakFrom(s, k + 1);
}

/** Whether `s`, from its character at `k` on, is all lowercase hex digits. */
//@ pure
export function isHexFrom(s: string, k: number): boolean {
  //@ type k nat
  //@ decreases s.length - k
  if (k >= s.length) return true;
  if (!isHexDigit(s.slice(k, k + 1))) return false;
  return isHexFrom(s, k + 1);
}

/**
 * Whether `entry` can be written into the text so that it reads back as itself: its path holds no LF (`\n`), and a
 * file's SHA-256 is 64 lowercase hex digits, while any other entry has none.
 */
//@ pure
export function isWritable(entry: TreeEntry): boolean {
  return hasNoLineBreakFrom(entry.path, 0) && (entry.isFile ? entry.digest.length === 64 && isHexFrom(entry.digest, 0) : entry.digest === "");
}

/**
 * Whether `entry` can be written into the text so that it reads back as itself, as isWritable says, checked with loops
 * rather than isWritable's recursion, so a long path never deepens the stack.
 */
export function checkWritable(entry: TreeEntry): boolean {
  //@ type i nat
  //@ type j nat
  // Note: a call is the rule itself, which treeText relies on.
  //@ ensures \result === isWritable(entry)
  let lineFree = true;
  let i = 0;
  while (i < entry.path.length) {
    //@ invariant i <= entry.path.length
    //@ invariant hasNoLineBreakFrom(entry.path, 0) === (lineFree && hasNoLineBreakFrom(entry.path, i))
    //@ decreases entry.path.length - i
    if (entry.path.slice(i, i + 1) === "\n") lineFree = false;
    i = i + 1;
  }
  let hex = true;
  let j = 0;
  while (j < entry.digest.length) {
    //@ invariant j <= entry.digest.length
    //@ invariant isHexFrom(entry.digest, 0) === (hex && isHexFrom(entry.digest, j))
    //@ decreases entry.digest.length - j
    if (!isHexDigit(entry.digest.slice(j, j + 1))) hex = false;
    j = j + 1;
  }
  return lineFree && (entry.isFile ? entry.digest.length === 64 && hex : entry.digest === "");
}

/** The line `entry` adds to the text: its SHA-256, or `not a file`, then two spaces, its path and an LF (`\n`). */
//@ pure
export function entryLine(entry: TreeEntry): string {
  // Note: a call is the line itself, which treeText and the spot functions below rely on.
  //@ ensures \result === entryLine(entry)
  return (entry.isFile ? entry.digest : "not a file") + "  " + entry.path + "\n";
}

/** The lines of `entries` from the one at `k` on, in order. */
//@ pure
export function linesFrom(entries: TreeEntry[], k: number): string {
  //@ type k nat
  //@ decreases entries.length - k
  if (k >= entries.length) return "";
  return entryLine(entries[k]!) + linesFrom(entries, k + 1);
}

/**
 * The text the digest of a folder whose entries are `entries`, in the order the walk sorted them, is taken of: each
 * entry's line, in order. It refuses, with `ok` false and no text, when an entry can't be written so that it reads back
 * as itself.
 */
export function treeText(entries: TreeEntry[]): TreeText {
  //@ type i nat
  // The tree text is the line of each entry in the order given, and it is refused when a path holds a line feed or a file's SHA-256 isn't 64 lowercase hex digits
  //@ ensures \result.ok <==> forall(i: nat, i < entries.length ==> isWritable(entries[i]))
  //@ ensures \result.ok ==> \result.text === linesFrom(entries, 0)
  //@ ensures !\result.ok ==> \result.text === ""
  // Two lists of entries that the tree text accepts give the same text only when they are the same list
  //@ ensures \result.ok ==> forall(other: EntryList, (forall(i: nat, i < other.entries.length ==> isWritable(other.entries[i])) && linesFrom(other.entries, 0) === \result.text) ==> (other.entries.length === entries.length && forall(i: nat, i < entries.length ==> other.entries[i].path === entries[i].path && other.entries[i].isFile === entries[i].isFile && other.entries[i].digest === entries[i].digest)))
  let ok = true;
  let text = "";
  let i = 0;
  while (i < entries.length) {
    //@ invariant i <= entries.length
    //@ invariant ok <==> forall(k: nat, k < i ==> isWritable(entries[k]))
    //@ invariant text + linesFrom(entries, i) === linesFrom(entries, 0)
    //@ decreases entries.length - i
    if (!checkWritable(entries[i]!)) ok = false;
    text = text + entryLine(entries[i]!);
    i = i + 1;
  }
  if (!ok) return { ok: false, text: "" };
  return { ok: true, text };
}

// The spot functions sit here, beside the helpers treeText's contract names: lsc 0.6.6 writes an imported function's
// contract into a test module with those helpers unqualified and without their module, so it can't build there.
// tree-digest-rules.test.ts runs each one, and claims a wrong answer from each in a refuted spot.

// pdd_spot: a file's line is its SHA-256, two spaces, its path and an LF (`\n`).
//@ ensures \result === "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\n"
export function spotFileLine(): string {
  return entryLine({ path: "./a", isFile: true, digest: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" });
}

// pdd_spot: an entry that isn't a regular file says so in place of a SHA-256.
//@ ensures \result === "not a file  ./l\n"
export function spotOtherLine(): string {
  return entryLine({ path: "./l", isFile: false, digest: "" });
}

// pdd_spot: the text is each entry's line in the order given, not sorted again.
//@ ensures \result.ok && \result.text === "not a file  ./b\nnot a file  ./a\n"
export function spotInOrder(): TreeText {
  return treeText([{ path: "./b", isFile: false, digest: "" }, { path: "./a", isFile: false, digest: "" }]);
}

// pdd_spot: a list the tree text accepts, whose text is a file ./a's line and then ./b's, not a file, is that list.
//@ requires forall(i: nat, i < other.entries.length ==> isWritable(other.entries[i]))
//@ requires linesFrom(other.entries, 0) === "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\nnot a file  ./b\n"
//@ ensures other.entries.length === 2 && other.entries[0].path === "./a" && other.entries[0].isFile && other.entries[0].digest === "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" && other.entries[1].path === "./b" && !other.entries[1].isFile && other.entries[1].digest === ""
export function spotSameTextSameList(other: EntryList): TreeText {
  return treeText([{ path: "./a", isFile: true, digest: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" }, { path: "./b", isFile: false, digest: "" }]);
}

// pdd_spot: a file whose SHA-256 is 64 lowercase hex digits is written as its line.
//@ ensures \result.ok && \result.text === "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  ./a\n"
export function spotFileAccepted(): TreeText {
  return treeText([{ path: "./a", isFile: true, digest: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" }]);
}

// pdd_spot: a path that holds an LF (`\n`) is refused, since its line would read as two.
//@ ensures !\result.ok && \result.text === ""
export function spotLineBreak(): TreeText {
  return treeText([{ path: "./a\nnot a file  ./b", isFile: false, digest: "" }]);
}

// pdd_spot: a file's SHA-256 must be lowercase hex.
//@ ensures !\result.ok
export function spotUpperHex(): TreeText {
  return treeText([{ path: "./a", isFile: true, digest: "A123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" }]);
}

// pdd_spot: a file's SHA-256 must be 64 hex digits, not fewer.
//@ ensures !\result.ok
export function spotShortDigest(): TreeText {
  return treeText([{ path: "./a", isFile: true, digest: "0123" }]);
}

// pdd_spot: an entry that isn't a regular file has no SHA-256, not even a well-formed one.
//@ ensures !\result.ok
export function spotOtherWithDigest(): TreeText {
  return treeText([{ path: "./l", isFile: false, digest: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" }]);
}
