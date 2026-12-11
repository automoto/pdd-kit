/**
 * The reading of a listing whose every entry ends with one separator, as plain functions of text with no regular
 * expression and no split, so each is proved as written: readers/git-list.ts reads every NUL-separated listing git prints
 * with `-z` (`git ls-files -z`, `git diff --name-only -z`) through them, with the NUL as the separator. Each entry ends
 * with the separator, so it is read exactly as git names it; an empty entry is none git prints, and what follows the
 * last separator is an entry cut short. The proofs hold for any separator, so the SPOTs below use `|` for git's NUL,
 * which keeps the Lean lsc writes from them a text file. Lean counts a text in Unicode scalars and Node in UTF-16 code
 * units; the entries come out the same either way, since a NUL is one code unit and nothing else is looked at.
 */

/**
 * A listing read: the entries that aren't empty, in order; the number of each empty entry, counting every entry a
 * separator ends from 1; and what follows the last separator, which is empty exactly when the listing ends with one.
 */
export interface Entries {
  records: string[];
  empties: number[];
  rest: string;
}

/**
 * The reading of `text` from its character `i` on, with `entry` read since the last `separator`, `count` entries ended
 * before it, and `records` and `empties` read so far: the separator ends the entry, which is a record unless it is
 * empty, and the text's end leaves the entry read since the last separator over. The reader `readEntries` is held to this.
 */
//@ pure
export function entriesFrom(text: string, separator: string, i: number, entry: string, count: number, records: string[], empties: number[]): Entries {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return { records, empties, rest: entry };
  const c = text.slice(i, i + 1);
  if (c !== separator) return entriesFrom(text, separator, i + 1, entry + c, count, records, empties);
  if (entry === "") return entriesFrom(text, separator, i + 1, "", count + 1, records, [...empties, count + 1]);
  return entriesFrom(text, separator, i + 1, "", count + 1, [...records, entry], empties);
}

/** A listing read: each entry the separator ended, in order, the empty ones by number, and what follows the last separator. */
export function readEntries(text: string, separator: string): Entries {
  // Any listing reads, in order, as each entry the separator ends, every non-empty one a record and every empty one unread, with an entry no separator ends left over.
  //@ type i nat
  //@ ensures \result === entriesFrom(text, separator, 0, "", 0, [], [])
  //@ ensures \result.rest === "" <==> (text === "" || text.slice(text.length - 1, text.length) === separator)
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
  const records: string[] = [];
  const empties: number[] = [];
  let entry = "";
  let count = 0;
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant entriesFrom(text, separator, i, entry, count, records, empties) === entriesFrom(text, separator, 0, "", 0, [], [])
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (c !== separator) entry = entry + c;
    else {
      if (entry === "") empties.push(count + 1);
      else records.push(entry);
      count = count + 1;
      entry = "";
    }
    i = i + 1;
  }
  return { records, empties, rest: entry };
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by git-list-entries.test.ts.
// They sit here, beside the reader their contracts name.

// pdd_spot: a listing whose entries each end with the separator reads as those entries, in order, with nothing left over.
//@ ensures \result === { records: ["a.c", "b c.c"], empties: [], rest: "" }
export function spotTwoEntries(): Entries {
  return readEntries("a.c|b c.c|", "|");
}

// pdd_spot: an entry no separator ends is left over, never a record.
//@ ensures \result === { records: ["a.c"], empties: [], rest: "b" }
export function spotCutShort(): Entries {
  return readEntries("a.c|b", "|");
}

// pdd_spot: an empty entry is unread by its number, and the records around it keep their order.
//@ ensures \result === { records: ["a", "b"], empties: [2], rest: "" }
export function spotEmptyEntry(): Entries {
  return readEntries("a||b|", "|");
}

// pdd_spot: a name git prints with a line feed in it is one entry, read as git names it.
//@ ensures \result === { records: ["a\nb.c"], empties: [], rest: "" }
export function spotLineFeedName(): Entries {
  return readEntries("a\nb.c|", "|");
}

// pdd_spot: an empty listing has no entry and nothing left over.
//@ ensures \result === { records: [], empties: [], rest: "" }
export function spotEmptyListing(): Entries {
  return readEntries("", "|");
}
