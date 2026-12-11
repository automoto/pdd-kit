/**
 * The plan check's verdict and the words it reads and writes in a plan's folds: whether a plan fails, passes or stays
 * unchecked; which contracts it names as unread; which paragraphs open an invariant's groups; and how tests and headings
 * are named. plan-check.ts and fold-shape.ts read and print; this file only decides, so LemmaScript proves it
 * (plan-verdict-rules.proof.lean).
 */

/** A contract the check couldn't read, and why: the tool whose source it couldn't read. */
export interface UnreadContracts {
  contracts: string;
  reason: string;
}

/**
 * What plan check makes of a plan from what it found: "fails" for a name a contract calls that the Glossary doesn't
 * explain, or a shape or test problem; else "unchecked" for a contract or test it couldn't read; else "passes". Each
 * number is how many of that kind the check found, and `testsRead` is whether it read the tests the plan names. A
 * question for the plan's writer isn't among them, so it never keeps a plan from passing.
 */
export function planVerdict(misses: number, problems: number, unread: number, testsRead: boolean): string {
  //@ requires misses >= 0 && problems >= 0 && unread >= 0
  // Plan check fails a plan exactly when a contract calls a name the Glossary doesn't explain, or the plan breaks its shape or its tests
  //@ ensures \result === "fails" <==> (misses > 0 || problems > 0)
  // Plan check passes a plan exactly when it finds no problem and read every contract and test the plan names
  //@ ensures \result === "passes" <==> (misses === 0 && problems === 0 && unread === 0 && testsRead)
  // Plan check leaves a plan unchecked when it finds no problem but couldn't read a contract or test the plan names
  //@ ensures misses === 0 && problems === 0 && (unread > 0 || !testsRead) ==> \result === "unchecked"
  if (misses > 0 || problems > 0) return "fails";
  if (unread > 0 || !testsRead) return "unchecked";
  return "passes";
}

/** Whether one of the first `count` entries of `list` names `contracts`. */
export function namesContracts(list: UnreadContracts[], count: number, contracts: string): boolean {
  //@ requires count >= 0 && count <= list.length
  //@ ensures \result <==> exists(k: nat, k < count && list[k].contracts === contracts)
  //@ type k nat
  let found = false;
  for (let k = 0; k < count; k++) {
    //@ invariant k <= count
    //@ invariant found <==> exists(m: nat, m < k && list[m].contracts === contracts)
    //@ decreases list.length - k
    if (list[k]!.contracts === contracts) found = true;
  }
  return found;
}

/**
 * The contracts two checks couldn't read: all of `first`, then each of `second` whose contracts neither `first` nor an
 * earlier entry of `second` names, in `second`'s order, so each contract the second check adds is named once, with the
 * first reason given.
 */
export function mergeUnread(first: UnreadContracts[], second: UnreadContracts[]): UnreadContracts[] {
  // Plan check names every contract either check couldn't read, adding those only the second check names once each, in the order it names them, with the first reason it gave
  //@ ensures \result.length >= first.length
  //@ ensures forall(i: nat, i < first.length ==> \result[i] === first[i])
  //@ ensures forall(j: nat, j < second.length ==> exists(k: nat, k < \result.length && \result[k].contracts === second[j].contracts))
  //@ ensures forall(k: nat, first.length <= k && k < \result.length ==> exists(j: nat, j < second.length && \result[k] === second[j] && forall(m: nat, m < j ==> second[m].contracts !== second[j].contracts)))
  //@ ensures forall(k: nat, first.length <= k && k < \result.length ==> forall(m: nat, m < k ==> \result[m].contracts !== \result[k].contracts))
  //@ ensures forall(m: nat, forall(k: nat, first.length <= m && m < k && k < \result.length ==> forall(j: nat, j < second.length && second[j].contracts === \result[k].contracts ==> exists(i: nat, i < j && second[i].contracts === \result[m].contracts))))
  //@ type j nat
  const merged: UnreadContracts[] = [...first];
  for (let j = 0; j < second.length; j++) {
    //@ invariant j <= second.length
    //@ invariant merged.length >= first.length
    //@ invariant forall(i: nat, i < first.length ==> merged[i] === first[i])
    //@ invariant forall(i: nat, i < j ==> exists(k: nat, k < merged.length && merged[k].contracts === second[i].contracts))
    //@ invariant forall(k: nat, first.length <= k && k < merged.length ==> exists(i: nat, i < j && merged[k] === second[i] && forall(m: nat, m < i ==> second[m].contracts !== second[i].contracts)))
    //@ invariant forall(k: nat, first.length <= k && k < merged.length ==> forall(m: nat, m < k ==> merged[m].contracts !== merged[k].contracts))
    //@ invariant forall(m: nat, forall(k: nat, first.length <= m && m < k && k < merged.length ==> forall(i: nat, i < second.length && second[i].contracts === merged[k].contracts ==> exists(n: nat, n < i && second[n].contracts === merged[m].contracts))))
    //@ decreases second.length - j
    const entry = second[j]!;
    if (!namesContracts(first, first.length, entry.contracts) && !namesContracts(second, j, entry.contracts)) merged.push(entry);
  }
  return merged;
}

/**
 * The text of a paragraph's bold label, or "" when the paragraph is none: it opens with `**` and closes with `**`, or with
 * `**:`, and the text between holds no `*`; one colon at the end of that text is dropped when more text comes before it.
 */
export function boldLabelText(paragraph: string): string {
  // The bold label rule takes the text between a paragraph's opening and closing pairs of asterisks when it holds no asterisk, drops one colon that ends a longer text, and allows one colon after the bold
  //@ ensures paragraph.length >= 7 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1 && paragraph.slice(paragraph.length - 4, paragraph.length - 3) === ":" ==> \result === paragraph.slice(2, paragraph.length - 4)
  //@ ensures paragraph.length >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1 && !(paragraph.length >= 7 && paragraph.slice(paragraph.length - 4, paragraph.length - 3) === ":") ==> \result === paragraph.slice(2, paragraph.length - 3)
  //@ ensures paragraph.length >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1 && paragraph.slice(paragraph.length - 3, paragraph.length - 2) === ":" ==> \result === paragraph.slice(2, paragraph.length - 3)
  //@ ensures paragraph.length >= 5 && paragraph.slice(0, 2) === "**" && paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1 && !(paragraph.length >= 6 && paragraph.slice(paragraph.length - 3, paragraph.length - 2) === ":") ==> \result === paragraph.slice(2, paragraph.length - 2)
  //@ ensures \result !== "" ==> paragraph.length >= 5 && paragraph.slice(0, 2) === "**" && ((paragraph.length >= 6 && paragraph.slice(paragraph.length - 1, paragraph.length) === ":" && paragraph.slice(paragraph.length - 3, paragraph.length - 1) === "**" && paragraph.slice(2, paragraph.length - 3).indexOf("*") === -1) || (paragraph.slice(paragraph.length - 1, paragraph.length) !== ":" && paragraph.slice(paragraph.length - 2, paragraph.length) === "**" && paragraph.slice(2, paragraph.length - 2).indexOf("*") === -1))
  const n = paragraph.length;
  if (n >= 6 && paragraph.slice(0, 2) === "**" && paragraph.slice(n - 1, n) === ":" && paragraph.slice(n - 3, n - 1) === "**" && paragraph.slice(2, n - 3).indexOf("*") === -1) {
    if (n >= 7 && paragraph.slice(n - 4, n - 3) === ":") return paragraph.slice(2, n - 4);
    return paragraph.slice(2, n - 3);
  }
  if (n >= 5 && paragraph.slice(0, 2) === "**" && paragraph.slice(n - 1, n) !== ":" && paragraph.slice(n - 2, n) === "**" && paragraph.slice(2, n - 2).indexOf("*") === -1) {
    if (n >= 6 && paragraph.slice(n - 3, n - 2) === ":") return paragraph.slice(2, n - 3);
    return paragraph.slice(2, n - 2);
  }
  return "";
}

/** The kind of group a label opens: "tests", "spec" or "model", or "" for a label that opens none. */
export function groupKindOf(label: string): string {
  // The group rule reads a label as a group only when it is Tests, Formal spec or Formal model, with an optional s on the last two
  //@ ensures label === "Tests" ==> \result === "tests"
  //@ ensures label === "Formal spec" || label === "Formal specs" ==> \result === "spec"
  //@ ensures label === "Formal model" || label === "Formal models" ==> \result === "model"
  //@ ensures !(label === "Tests" || label === "Formal spec" || label === "Formal specs" || label === "Formal model" || label === "Formal models") ==> \result === ""
  if (label === "Tests") return "tests";
  if (label === "Formal spec" || label === "Formal specs") return "spec";
  if (label === "Formal model" || label === "Formal models") return "model";
  return "";
}

/** The label of a group of `kind`, "tests", "spec" or "model", holding `count` of its items. */
export function groupLabelOf(kind: string, count: number): string {
  // A group's label is Tests, or Formal spec or Formal model with an s when the group holds more than one
  //@ ensures kind === "tests" ==> \result === "Tests"
  //@ ensures kind !== "tests" && count > 1 ==> \result === "Formal " + kind + "s"
  //@ ensures kind !== "tests" && count <= 1 ==> \result === "Formal " + kind
  if (kind === "tests") return "Tests";
  if (count > 1) return "Formal " + kind + "s";
  return "Formal " + kind;
}

/** How a message names a plan's heading: by its § number when it starts with a digit, else in double quotes. */
export function sectionReferenceOf(title: string): string {
  // A message names a heading that starts with a digit by its § number, and any other heading in double quotes
  //@ ensures title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1 ==> \result === "§" + title
  //@ ensures !(title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1) ==> \result === "\"" + title + "\""
  if (title.length > 0 && "0123456789".indexOf(title.slice(0, 1)) !== -1) return "§" + title;
  return "\"" + title + "\"";
}

/** Whether a test's name is a claim the checker must refuse: it starts with refuted_. */
export function isRefutedTestName(name: string): boolean {
  // A test is a claim the checker must refuse exactly when its name starts with refuted_
  //@ ensures \result <==> name.slice(0, 8) === "refuted_"
  return name.slice(0, 8) === "refuted_";
}

/**
 * Whether a name is a test's as the backends write one: spot or Spot, then _, a capital or a digit; or refuted_ and the
 * rest.
 */
export function isTestNameText(name: string): boolean {
  // A name is a SPOT's when it starts with spot or Spot then _, a capital or a digit, and a refuted SPOT's when it starts with refuted_
  //@ ensures \result <==> ((name.length >= 5 && (name.slice(0, 4) === "spot" || name.slice(0, 4) === "Spot") && (name.slice(4, 5) === "_" || "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(name.slice(4, 5)) !== -1)) || name.slice(0, 8) === "refuted_")
  if (name.length >= 5 && (name.slice(0, 4) === "spot" || name.slice(0, 4) === "Spot")) {
    const next = name.slice(4, 5);
    if (next === "_" || "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(next) !== -1) return true;
  }
  return name.slice(0, 8) === "refuted_";
}
