/**
 * The decisions readers/palcs-ranges.ts makes while it reads palcs's `source_range_info.json`, on plain values, proved
 * with LemmaScript: whether an entry places a construct, and which entries become records and which are unread, every
 * entry one or the other, in their order. JSON.parse, the shape checks of an entry and of each position, and the words
 * of each unread line stay in palcs-ranges.ts.
 */

/**
 * One entry of the array as palcs-ranges.ts's shape checks saw it: `shaped` when it is in palcs's shape (exactly a
 * module, a file, a construct and a source; text where text belongs; a source of exactly a file and a range; a range of
 * exactly a start and an end; each position exactly a line and a character, both safe integers), with the module, the
 * construct, the source's C# file, and the line and character of the range's start and end.
 */
export type RangeEntry = { shaped: boolean; module: string; construct: string; file: string; startLine: number; startCharacter: number; endLine: number; endCharacter: number };

/** One construct palcs emitted: its module, its name, the C# file it came from, and where it starts there, 0-based. */
export type PalcsConstruct = { module: string; construct: string; file: string; line: number; character: number };

/** Whether `line` and `character` are a position palcs writes: both 0-based, so neither is below 0. */
//@ pure
export function positionRead(line: number, character: number): boolean {
  return line >= 0 && character >= 0;
}

/** Whether an entry places a construct: it is in palcs's shape, and its range starts and ends at positions palcs writes. */
//@ pure
export function entryRead(entry: RangeEntry): boolean {
  // Note: the call is the function itself, which readRecords and unreadEntries rely on.
  //@ ensures \result === entryRead(entry)
  return entry.shaped && positionRead(entry.startLine, entry.startCharacter) && positionRead(entry.endLine, entry.endCharacter);
}

/** How many of the first `n` entries place a construct. */
//@ pure
export function readBefore(entries: RangeEntry[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n < 1 || n > entries.length) return 0;
  return readBefore(entries, n - 1) + (entryRead(entries[n - 1]!) ? 1 : 0);
}

/**
 * The constructs the entries place, in the entries' order: each entry that places one, as its module, its construct,
 * its C# file and where its range starts.
 */
export function readRecords(entries: RangeEntry[]): PalcsConstruct[] {
  //@ type i nat
  // Every entry that places a construct is a record, in order, as its module, construct, file and the start of its range, and nothing else is
  //@ ensures \result.length === readBefore(entries, entries.length)
  //@ ensures forall(k: nat, k < entries.length && entryRead(entries[k]) ==> readBefore(entries, k) < \result.length)
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].module === entries[k].module && \result[j].construct === entries[k].construct && \result[j].file === entries[k].file))
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].line === entries[k].startLine && \result[j].character === entries[k].startCharacter))
  const records: PalcsConstruct[] = [];
  let i = 0;
  while (i < entries.length) {
    //@ invariant i <= entries.length
    //@ invariant records.length === readBefore(entries, i)
    //@ invariant forall(k: nat, k < i && entryRead(entries[k]) ==> readBefore(entries, k) < records.length)
    //@ invariant forall(k: nat, forall(j: nat, k < i && entryRead(entries[k]) && j === readBefore(entries, k) && j < records.length ==> records[j].module === entries[k].module && records[j].construct === entries[k].construct && records[j].file === entries[k].file))
    //@ invariant forall(k: nat, forall(j: nat, k < i && entryRead(entries[k]) && j === readBefore(entries, k) && j < records.length ==> records[j].line === entries[k].startLine && records[j].character === entries[k].startCharacter))
    //@ decreases entries.length - i
    const entry = entries[i]!;
    if (entryRead(entry)) records.push({ module: entry.module, construct: entry.construct, file: entry.file, line: entry.startLine, character: entry.startCharacter });
    i = i + 1;
  }
  return records;
}

/** The entries that place no construct, by their index in the array, in order. */
export function unreadEntries(entries: RangeEntry[]): number[] {
  //@ type i nat
  // Every entry that places no construct is unread, by its index, in order, and nothing else is, so with the records every entry is told
  //@ ensures \result.length + readBefore(entries, entries.length) === entries.length
  //@ ensures forall(k: nat, k < entries.length && !entryRead(entries[k]) ==> readBefore(entries, k) <= k && k < \result.length + readBefore(entries, k))
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && !entryRead(entries[k]) && j + readBefore(entries, k) === k && j < \result.length ==> \result[j] === k))
  const unread: number[] = [];
  let i = 0;
  while (i < entries.length) {
    //@ invariant i <= entries.length
    //@ invariant unread.length + readBefore(entries, i) === i
    //@ invariant forall(k: nat, k < i && !entryRead(entries[k]) ==> readBefore(entries, k) <= k && k < unread.length + readBefore(entries, k))
    //@ invariant forall(k: nat, forall(j: nat, k < i && !entryRead(entries[k]) && j + readBefore(entries, k) === k && j < unread.length ==> unread[j] === k))
    //@ decreases entries.length - i
    if (!entryRead(entries[i]!)) unread.push(i);
    i = i + 1;
  }
  return unread;
}

// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into the
// tests module without those helpers, so a spot there couldn't build. palcs-ranges-rules.test.ts runs them in Node, and
// its refuted spots claim a wrong answer from a spot's proved contract.

/** Three entries as palcs's shape checks see them, each starting at line 5, character 4: one in palcs's shape, one not, and one whose range ends before line 0. */
//@ pure
export function sampleEntries(): RangeEntry[] {
  // Note: the call is the function itself, which the spot functions rely on.
  //@ ensures \result === sampleEntries()
  const line = 5;
  const character = 4;
  return [
    { shaped: true, module: "M", construct: "Pay", file: "Pay.cs", startLine: line, startCharacter: character, endLine: 9, endCharacter: 1 },
    { shaped: false, module: "", construct: "", file: "", startLine: line, startCharacter: character, endLine: line, endCharacter: character },
    { shaped: true, module: "M", construct: "Fee", file: "Fee.cs", startLine: line, startCharacter: character, endLine: -1, endCharacter: character },
  ];
}

// pdd_spot: an entry in palcs's shape at positions palcs writes is a record, at its range's start.
//@ ensures \result === 5
export function spotRecordStart(): number {
  const entries = sampleEntries();
  const records = readRecords(entries);
  if (records.length !== 1) return entries.length;
  return records[0]!.line;
}

// pdd_spot: a record starts at its range's start character.
//@ ensures \result === 4
export function spotRecordCharacter(): number {
  const entries = sampleEntries();
  const records = readRecords(entries);
  if (records.length !== 1) return entries.length;
  return records[0]!.character;
}

// pdd_spot: a record names the construct its entry names.
//@ ensures \result === "Pay"
export function spotRecordConstruct(): string {
  const records = readRecords(sampleEntries());
  if (records.length !== 1) return "";
  return records[0]!.construct;
}

// pdd_spot: an entry not in palcs's shape is unread, by its index.
//@ ensures \result === 1
export function spotUnshapedUnread(): number {
  const entries = sampleEntries();
  const unread = unreadEntries(entries);
  if (unread.length !== 2) return entries.length;
  return unread[0]!;
}

// pdd_spot: an entry whose range ends before line 0 is unread, though it is in palcs's shape.
//@ ensures \result === 2
export function spotNegativeEndUnread(): number {
  const entries = sampleEntries();
  const unread = unreadEntries(entries);
  if (unread.length !== 2) return entries.length;
  return unread[1]!;
}

// pdd_spot: a position at line 0 and character 0 is one palcs writes.
//@ ensures \result === true
export function spotOriginRead(): boolean {
  const origin = 0;
  return positionRead(origin, origin);
}

// pdd_spot: a position at character -1 is not.
//@ ensures \result === false
export function spotNegativeCharacter(): boolean {
  const negative = -1;
  return positionRead(0, negative);
}

// pdd_spot: no entries are neither records nor unread.
//@ ensures \result === 0
export function spotEmpty(): number {
  const records = readRecords([]);
  const unread = unreadEntries([]);
  return records.length + unread.length;
}
