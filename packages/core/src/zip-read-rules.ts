// The decisions behind reading a zip archive, the ones scripts/tools/zip-read.mjs takes: which end record is the
// archive's, where its central directory lies and how many entries it holds (ZIP64 included), each entry's compressed
// size and local header offset, and where each entry's bytes lie in the file. zip-read.mjs reads the bytes, decodes the
// names and inflates; this file only decides, so LemmaScript proves it (zip-read-rules.proof.lean).
//
// Every number here is a whole number: a byte, 0 to 255, as a Buffer holds it; a 16-, 32- or 64-bit field read from
// such bytes, a 64-bit one only below 2^53; or an offset or size in a file, which Node gives below 2^53. A sum of two
// or more of them is only compared with another such number, so Node decides each comparison as the proof does.

/** A byte of the archive, 0 to 255, as a Buffer holds it. */
//@ type nat
export type Byte = number;

/**
 * Where an archive's central directory lies and how many entries it holds, as its end record says, or a refusal. With
 * `zip64`, the count, start and size are still the end record's, and the ZIP64 end record at `recordAt`, which ends
 * where the locator at `locatorAt` starts, gives the ones to read.
 */
export interface Place {
  ok: boolean;
  zip64: boolean;
  recordAt: number;
  locatorAt: number;
  count: number;
  start: number;
  size: number;
}

/**
 * The central directory's entries in its order, field by field: each one's compression method, compressed size, local
 * header offset, and where its name starts in the directory and how many bytes it takes. Or a refusal.
 */
export interface Central {
  ok: boolean;
  methods: number[];
  compressed: number[];
  locals: number[];
  names: number[];
  nameLengths: number[];
}

/** Where each entry's compressed bytes start in the file, in the order the entries were given, or a refusal. */
export interface Spans {
  ok: boolean;
  data: number[];
}

// A field is read from a slice of the bytes, its own bytes at fixed places in it, so no element is read at a place
// computed from what the archive holds.

/** The 16-bit little-endian number at `i` of `b`, or 0 when `b` doesn't hold both its bytes. */
//@ pure
export function u16(b: Byte[], i: number): number {
  //@ type i nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === u16(b, i)
  const field = b.slice(i, i + 2);
  return field.length === 2 ? field[0]! + 256 * field[1]! : 0;
}

/** The 32-bit little-endian number at `i` of `b`, or 0 when `b` doesn't hold all four of its bytes. */
//@ pure
export function u32(b: Byte[], i: number): number {
  //@ type i nat
  //@ type \result nat
  const field = b.slice(i, i + 4);
  return field.length === 4 ? field[0]! + 256 * field[1]! + 65536 * field[2]! + 16777216 * field[3]! : 0;
}

/** The 64-bit little-endian number at `i` of `b`: its low 32 bits, then its high 32 bits. */
//@ pure
export function u64(b: Byte[], i: number): number {
  //@ type i nat
  //@ type \result nat
  return u32(b, i) + 4294967296 * u32(b, i + 4);
}

/** Whether the 64-bit number at `i` of `b` is below 2^53, which Node holds exactly: its high 32 bits are below 2^21. */
//@ pure
export function exact(b: Byte[], i: number): boolean {
  //@ type i nat
  return u32(b, i + 4) < 2097152;
}

// ── The end record ───────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Whether an end record starts at `e` of `tail`, the file's last bytes: its signature, PK\5\6, stands there, and its
 * comment, as long as its last field says, ends exactly where the file does.
 */
//@ pure
export function endsAt(tail: Byte[], e: number): boolean {
  //@ type e nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === endsAt(tail, e)
  return e + 22 <= tail.length && u32(tail, e) === 101010256 && e + 22 + u16(tail, e + 20) === tail.length;
}

/** Where the last end record of `tail` starts, among those with a comment of `c` bytes or more, or tail.length when none does. */
//@ pure
export function lastEndFrom(tail: Byte[], c: number): number {
  //@ type \result nat
  //@ type c nat
  //@ decreases tail.length - c
  if (c + 22 > tail.length) return tail.length;
  if (endsAt(tail, tail.length - 22 - c)) return tail.length - 22 - c;
  return lastEndFrom(tail, c + 1);
}

/** Where the last end record of `tail`, the file's last bytes, starts, or tail.length when none does. */
export function lastEndAt(tail: Byte[]): number {
  //@ type \result nat
  // The end record read is the last one whose comment ends exactly where the file does
  //@ ensures \result === lastEndFrom(tail, 0)
  //@ ensures \result <= tail.length
  //@ ensures \result < tail.length ==> endsAt(tail, \result)
  //@ ensures forall(e: nat, \result < e ==> !endsAt(tail, e))
  //@ ensures \result === tail.length ==> forall(e: nat, !endsAt(tail, e))
  //@ type found nat
  //@ type c nat
  let found = tail.length;
  let c = 0;
  while (found === tail.length && c + 22 <= tail.length) {
    //@ invariant found === tail.length ? lastEndFrom(tail, c) === lastEndFrom(tail, 0) : found === lastEndFrom(tail, 0)
    //@ decreases tail.length - c
    if (endsAt(tail, tail.length - 22 - c)) found = tail.length - 22 - c;
    c = c + 1;
  }
  return found;
}

/** Whether the end record at `e` of `tail` is for one disk: both its disk numbers are 0, and the count on this disk is the whole count. */
//@ pure
export function oneDisk(tail: Byte[], e: number): boolean {
  //@ type e nat
  return u16(tail, e + 4) === 0 && u16(tail, e + 6) === 0 && u16(tail, e + 8) === u16(tail, e + 10);
}

/** Whether a ZIP64 locator's signature, PK\6\7, stands in the 20 bytes right before the end record at `e` of `tail`. */
//@ pure
export function locatorBefore(tail: Byte[], e: number): boolean {
  //@ type e nat
  return e >= 20 && u32(tail, e - 20) === 117853008;
}

/** Whether the end record at `e` of `tail` leaves its count (0xffff), directory size or directory start (0xffffffff) to ZIP64. */
//@ pure
export function endSaturated(tail: Byte[], e: number): boolean {
  //@ type e nat
  return u16(tail, e + 10) === 65535 || u32(tail, e + 12) === 4294967295 || u32(tail, e + 16) === 4294967295;
}

/**
 * Whether the ZIP64 locator before the end record at `e` of `tail` is for one disk: the ZIP64 end record is on disk 0
 * of 1, at an offset below 2^53.
 */
//@ pure
export function locatorOk(tail: Byte[], e: number): boolean {
  //@ type e nat
  return e >= 20 && u32(tail, e - 16) === 0 && exact(tail, e - 12) && u32(tail, e - 4) === 1;
}

/**
 * The archive's central directory as the end record at `e` of `tail` gives it, where `tail` starts at byte `tailStart`
 * of the file. Without a ZIP64 locator before it, the end record's count, start and size are the directory's, and the
 * directory must end where the end record starts. With one, the ZIP64 end record the locator names gives them.
 */
export function endRecordAt(tail: Byte[], e: number, tailStart: number): Place {
  //@ type e nat
  //@ type tailStart nat
  // An end record is read only when it ends the file and is for one disk, and either its directory ends where it starts or a ZIP64 locator for one disk stands right before it
  //@ ensures \result.ok <==> (endsAt(tail, e) && oneDisk(tail, e) && (locatorBefore(tail, e) ? locatorOk(tail, e) : !endSaturated(tail, e) && u32(tail, e + 16) + u32(tail, e + 12) === tailStart + e))
  //@ ensures \result.ok ==> \result.zip64 === locatorBefore(tail, e) && \result.count === u16(tail, e + 10) && \result.size === u32(tail, e + 12) && \result.start === u32(tail, e + 16)
  //@ ensures \result.ok && \result.zip64 ==> e >= 20 && \result.recordAt === u64(tail, e - 12) && \result.locatorAt === tailStart + (e - 20)
  //@ ensures \result.ok && !\result.zip64 ==> \result.start + \result.size === tailStart + e
  //@ ensures !\result.ok ==> !\result.zip64
  //@ ensures !\result.ok ==> \result.recordAt === 0
  //@ ensures !\result.ok ==> \result.locatorAt === 0
  //@ ensures !\result.ok ==> \result.count === 0
  //@ ensures !\result.ok ==> \result.start === 0
  //@ ensures !\result.ok ==> \result.size === 0
  const refused: Place = { ok: false, zip64: false, recordAt: 0, locatorAt: 0, count: 0, start: 0, size: 0 };
  if (!endsAt(tail, e) || !oneDisk(tail, e)) return refused;
  const count = u16(tail, e + 10);
  const size = u32(tail, e + 12);
  const start = u32(tail, e + 16);
  if (e < 20 || u32(tail, e - 20) !== 117853008) {
    if (endSaturated(tail, e) || start + size !== tailStart + e) return refused;
    return { ok: true, zip64: false, recordAt: 0, locatorAt: 0, count, start, size };
  }
  if (u32(tail, e - 16) !== 0 || !exact(tail, e - 12) || u32(tail, e - 4) !== 1) return refused;
  return { ok: true, zip64: true, recordAt: u64(tail, e - 12), locatorAt: tailStart + (e - 20), count, start, size };
}

/**
 * The archive's central directory as the ZIP64 end record `record` gives it, read from `recordAt`, where the locator
 * at `locatorAt` names it and the end record gave `endCount`, `endSize` and `endStart`.
 */
export function zip64End(record: Byte[], recordAt: number, locatorAt: number, endCount: number, endSize: number, endStart: number): Place {
  //@ type recordAt nat
  //@ type locatorAt nat
  //@ type endCount nat
  //@ type endSize nat
  //@ type endStart nat
  // A ZIP64 end record is read only when it ends where its locator starts and is for one disk, its counts agree with each other and the end record's, and its directory ends where it starts
  //@ ensures \result.ok <==> (56 <= record.length && u32(record, 0) === 101075792 && u32(record, 8) === 0 && 44 <= u32(record, 4) && recordAt + 12 + u32(record, 4) === locatorAt && u32(record, 16) === 0 && u32(record, 20) === 0 && exact(record, 24) && exact(record, 32) && exact(record, 40) && exact(record, 48) && u64(record, 24) === u64(record, 32) && (endCount === 65535 || endCount === u64(record, 32)) && (endSize === 4294967295 || endSize === u64(record, 40)) && (endStart === 4294967295 || endStart === u64(record, 48)) && u64(record, 48) + u64(record, 40) === recordAt)
  //@ ensures \result.ok ==> \result.zip64 && \result.recordAt === recordAt && \result.locatorAt === locatorAt && \result.count === u64(record, 32) && \result.size === u64(record, 40) && \result.start === u64(record, 48)
  //@ ensures !\result.ok ==> !\result.zip64
  //@ ensures !\result.ok ==> \result.recordAt === 0
  //@ ensures !\result.ok ==> \result.locatorAt === 0
  //@ ensures !\result.ok ==> \result.count === 0
  //@ ensures !\result.ok ==> \result.start === 0
  //@ ensures !\result.ok ==> \result.size === 0
  const refused: Place = { ok: false, zip64: false, recordAt: 0, locatorAt: 0, count: 0, start: 0, size: 0 };
  if (record.length < 56 || u32(record, 0) !== 101075792) return refused;
  if (u32(record, 8) !== 0 || u32(record, 4) < 44 || recordAt + 12 + u32(record, 4) !== locatorAt) return refused;
  if (u32(record, 16) !== 0 || u32(record, 20) !== 0) return refused;
  if (u32(record, 28) >= 2097152 || u32(record, 36) >= 2097152 || u32(record, 44) >= 2097152 || u32(record, 52) >= 2097152) return refused;
  const count = u64(record, 32);
  const size = u64(record, 40);
  const start = u64(record, 48);
  if (u64(record, 24) !== count) return refused;
  if ((endCount !== 65535 && endCount !== count) || (endSize !== 4294967295 && endSize !== size) || (endStart !== 4294967295 && endStart !== start)) return refused;
  if (start + size !== recordAt) return refused;
  return { ok: true, zip64: true, recordAt, locatorAt, count, start, size };
}

// ── The central directory ────────────────────────────────────────────────────────────────────────────────────────────

/** How many bytes the central directory header at `at` of `d` takes: 46, then its name, extra field and comment. */
//@ pure
export function headerLength(d: Byte[], at: number): number {
  //@ type at nat
  //@ type \result nat
  return 46 + u16(d, at + 28) + u16(d, at + 30) + u16(d, at + 32);
}

/** Where the extra field of the header at `at` of `d` starts: right after its name. */
//@ pure
export function extraStart(d: Byte[], at: number): number {
  //@ type at nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === extraStart(d, at)
  return at + 46 + u16(d, at + 28);
}

/** Where the extra field of the header at `at` of `d` ends. */
//@ pure
export function extraEnd(d: Byte[], at: number): number {
  //@ type at nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === extraEnd(d, at)
  return at + 46 + u16(d, at + 28) + u16(d, at + 30);
}

/** Where the extra-field block after the one at `x` of `d` starts: past its 4 bytes of id and length, and the bytes its length counts. */
export function blockAfter(d: Byte[], x: number): number {
  //@ type x nat
  //@ type \result nat
  // The block after one starts past its 4 bytes of id and length and the bytes its length counts
  //@ ensures \result === x + 4 + u16(d, x + 2)
  //@ ensures \result >= 4
  return x + 4 + u16(d, x + 2);
}

/**
 * Where the first ZIP64 block (id 1) starts among the extra field's blocks from `x` up to `end`, each 4 bytes of id
 * and length then that many bytes; or `end` when a block runs past `end` before one is ZIP64, or none is.
 */
//@ pure
export function zip64BlockFrom(d: Byte[], x: number, end: number): number {
  //@ type \result nat
  //@ type x nat
  //@ type end nat
  //@ decreases end - x
  if (x + 4 > end) return end;
  if (x + 4 + u16(d, x + 2) > end) return end;
  if (u16(d, x) === 1) return x;
  return zip64BlockFrom(d, x + 4 + u16(d, x + 2), end);
}

/** Where the first ZIP64 block among the extra field's blocks from `from` up to `end` starts, or `end` when there is none to read. */
export function zip64Block(d: Byte[], from: number, end: number): number {
  //@ type \result nat
  // The ZIP64 block read is the first block with id 1, walking the extra field's blocks while each lies inside it
  //@ ensures \result === zip64BlockFrom(d, from, end)
  //@ type from nat
  //@ type end nat
  //@ type found nat
  //@ type x nat
  let found = end;
  let x = from;
  let walking = true;
  while (walking && x + 4 <= end) {
    //@ invariant walking ? found === end && zip64BlockFrom(d, x, end) === zip64BlockFrom(d, from, end) : found === zip64BlockFrom(d, from, end)
    //@ decreases end - x + (walking ? 1 : 0)
    const next = blockAfter(d, x);
    if (next > end) {
      walking = false;
    } else if (u16(d, x) === 1) {
      found = x;
      walking = false;
    } else {
      x = next;
    }
  }
  return found;
}

/** Whether the header at `at` of `d` leaves its size (0xffffffff) to ZIP64. */
//@ pure
export function sizeSaturated(d: Byte[], at: number): boolean {
  //@ type at nat
  return u32(d, at + 24) === 4294967295;
}

/** Whether the header at `at` of `d` leaves its compressed size (0xffffffff) to ZIP64. */
//@ pure
export function compressedSaturated(d: Byte[], at: number): boolean {
  //@ type at nat
  return u32(d, at + 20) === 4294967295;
}

/** Whether the header at `at` of `d` leaves its local header offset (0xffffffff) to ZIP64. */
//@ pure
export function localSaturated(d: Byte[], at: number): boolean {
  //@ type at nat
  return u32(d, at + 42) === 4294967295;
}

/** How many of its size, compressed size and local header offset the header at `at` of `d` leaves to ZIP64. */
//@ pure
export function zip64Needs(d: Byte[], at: number): number {
  //@ type at nat
  //@ type \result nat
  return (sizeSaturated(d, at) ? 1 : 0) + (compressedSaturated(d, at) ? 1 : 0) + (localSaturated(d, at) ? 1 : 0);
}

/** Where the compressed size of the header at `at` stands in its ZIP64 block at `block`: after the size, when the size is there too. */
//@ pure
export function compressedSlot(d: Byte[], at: number, block: number): number {
  //@ type at nat
  //@ type block nat
  //@ type \result nat
  return block + 4 + (sizeSaturated(d, at) ? 8 : 0);
}

/** Where the local header offset of the header at `at` stands in its ZIP64 block at `block`: after the sizes there. */
//@ pure
export function localSlot(d: Byte[], at: number, block: number): number {
  //@ type at nat
  //@ type block nat
  //@ type \result nat
  return block + 4 + (sizeSaturated(d, at) ? 8 : 0) + (compressedSaturated(d, at) ? 8 : 0);
}

/**
 * Whether the header at `at` of `d` is one this reader takes, when its ZIP64 block, if any, starts at `block`: its
 * signature, PK\1\2, stands there, it lies in `d` whole, its entry starts on disk 0, and when it leaves a value to ZIP64,
 * the block lies inside its extra field and holds 8 bytes for each such value, the compressed size and offset below 2^53.
 */
//@ pure
export function headerOkWith(d: Byte[], at: number, block: number): boolean {
  //@ type at nat
  //@ type block nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === headerOkWith(d, at, block)
  return at + 46 <= d.length && u32(d, at) === 33639248 && at + headerLength(d, at) <= d.length && u16(d, at + 34) === 0 &&
    (zip64Needs(d, at) === 0 ||
      (block < extraEnd(d, at) && 8 * zip64Needs(d, at) <= u16(d, block + 2) &&
        (!compressedSaturated(d, at) || exact(d, compressedSlot(d, at, block))) && (!localSaturated(d, at) || exact(d, localSlot(d, at, block)))));
}

/** The compressed size the header at `at` of `d` gives, from its ZIP64 block at `block` when it leaves it there. */
//@ pure
export function compressedWith(d: Byte[], at: number, block: number): number {
  //@ type at nat
  //@ type block nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === compressedWith(d, at, block)
  return compressedSaturated(d, at) ? u64(d, compressedSlot(d, at, block)) : u32(d, at + 20);
}

/** The local header offset the header at `at` of `d` gives, from its ZIP64 block at `block` when it leaves it there. */
//@ pure
export function localWith(d: Byte[], at: number, block: number): number {
  //@ type at nat
  //@ type block nat
  //@ type \result nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === localWith(d, at, block)
  return localSaturated(d, at) ? u64(d, localSlot(d, at, block)) : u32(d, at + 42);
}

/** Where the ZIP64 block of the header at `at` of `d` starts, or its extra field's end when it has none. */
//@ pure
export function zip64BlockOf(d: Byte[], at: number): number {
  //@ type at nat
  //@ type \result nat
  return zip64BlockFrom(d, extraStart(d, at), extraEnd(d, at));
}

/** Whether the header at `at` of `d` is one this reader takes, with its own ZIP64 block. */
//@ pure
export function headerOk(d: Byte[], at: number): boolean {
  //@ type at nat
  return headerOkWith(d, at, zip64BlockOf(d, at));
}

/** Where the header after the one at `at` of `d` starts. */
export function headerEnd(d: Byte[], at: number): number {
  //@ type at nat
  //@ type \result nat
  // A header ends past its 46 bytes, its name, its extra field and its comment
  //@ ensures \result === at + headerLength(d, at)
  //@ ensures \result >= 46
  return at + headerLength(d, at);
}

/** Where the `k`th header after the one at `at` of `d` starts, each header right after the one before it. */
//@ pure
export function headerAt(d: Byte[], at: number, k: number): number {
  //@ type at nat
  //@ type \result nat
  //@ type k nat
  //@ decreases k
  if (k === 0) return at;
  return headerAt(d, headerEnd(d, at), k - 1);
}

/** Whether `left` headers this reader takes stand one after another from `at` of `d`, the last ending exactly where `d` does. */
//@ pure
export function headersFrom(d: Byte[], at: number, left: number): boolean {
  //@ type at nat
  //@ type left nat
  //@ decreases left
  if (left === 0) return at === d.length;
  return headerOk(d, at) && headersFrom(d, headerEnd(d, at), left - 1);
}

/** The entries of the central directory `d`, which the archive's end records say holds `count` of them. */
export function centralEntries(d: Byte[], count: number): Central {
  //@ type count nat
  // A central directory is read only when it holds exactly its count of headers, one after another and each one this reader takes, filling it exactly, and each entry's fields are its header's
  //@ ensures \result.ok <==> headersFrom(d, 0, count)
  //@ ensures \result.ok ==> \result.methods.length === count && \result.compressed.length === count && \result.locals.length === count && \result.names.length === count && \result.nameLengths.length === count
  //@ ensures \result.ok ==> forall(k: nat, k < \result.methods.length && k < \result.compressed.length && k < \result.locals.length && k < \result.names.length && k < \result.nameLengths.length ==> \result.methods[k] === u16(d, headerAt(d, 0, k) + 10) && \result.compressed[k] === compressedWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && \result.locals[k] === localWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && \result.names[k] === headerAt(d, 0, k) + 46 && \result.nameLengths[k] === u16(d, headerAt(d, 0, k) + 28))
  //@ type at nat
  //@ type n nat
  const methods: number[] = [];
  const compressed: number[] = [];
  const locals: number[] = [];
  const names: number[] = [];
  const nameLengths: number[] = [];
  let ok = true;
  let at = 0;
  let n = 0;
  while (ok && n < count) {
    //@ invariant n <= count
    //@ invariant at === headerAt(d, 0, n)
    //@ invariant ok ? headersFrom(d, 0, count) === headersFrom(d, at, count - n) : !headersFrom(d, 0, count)
    //@ invariant methods.length === n && compressed.length === n && locals.length === n && names.length === n && nameLengths.length === n
    //@ invariant forall(k: nat, k < methods.length && k < compressed.length && k < locals.length && k < names.length && k < nameLengths.length ==> methods[k] === u16(d, headerAt(d, 0, k) + 10) && compressed[k] === compressedWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && locals[k] === localWith(d, headerAt(d, 0, k), zip64BlockOf(d, headerAt(d, 0, k))) && names[k] === headerAt(d, 0, k) + 46 && nameLengths[k] === u16(d, headerAt(d, 0, k) + 28))
    //@ decreases count - n + (ok ? 1 : 0)
    const block = zip64Block(d, extraStart(d, at), extraEnd(d, at));
    if (headerOkWith(d, at, block)) {
      methods.push(u16(d, at + 10));
      compressed.push(compressedWith(d, at, block));
      locals.push(localWith(d, at, block));
      names.push(at + 46);
      nameLengths.push(u16(d, at + 28));
      const next = headerEnd(d, at);
      at = next;
      n = n + 1;
    } else {
      ok = false;
    }
  }
  if (!ok || at !== d.length) return { ok: false, methods: [], compressed: [], locals: [], names: [], nameLengths: [] };
  return { ok: true, methods, compressed, locals, names, nameLengths };
}

// ── The entries' bytes ───────────────────────────────────────────────────────────────────────────────────────────────

/** Whether the `k`th local header of `headers`, 30 bytes each, starts with its signature, PK\3\4. */
//@ pure
export function localHeaderAt(headers: Byte[], k: number): boolean {
  //@ type k nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === localHeaderAt(headers, k)
  return u32(headers, 30 * k) === 67324752;
}

/**
 * Where the `k`th entry's compressed bytes start: at its offset in `locals`, after its 30-byte local header in
 * `headers` and the name and extra field that header gives the lengths of. 0 when `locals` has no `k`th entry.
 */
//@ pure
export function dataStartOf(locals: number[], headers: Byte[], k: number): number {
  //@ type k nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === dataStartOf(locals, headers, k)
  return k < locals.length ? locals[k]! + 30 + u16(headers, 30 * k + 26) + u16(headers, 30 * k + 28) : 0;
}

/** Where the `k`th entry's bytes end: its compressed size in `compressed` after where they start. 0 when it has no `k`th entry. */
//@ pure
export function spanEndOf(locals: number[], compressed: number[], headers: Byte[], k: number): number {
  //@ type k nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === spanEndOf(locals, compressed, headers, k)
  return k < compressed.length ? dataStartOf(locals, headers, k) + compressed[k]! : 0;
}

/** Where the entry before the `k`th one ends, or 0 for the first: no entry's bytes start before it. */
//@ pure
export function endBefore(locals: number[], compressed: number[], headers: Byte[], k: number): number {
  //@ type k nat
  return k > 0 ? spanEndOf(locals, compressed, headers, k - 1) : 0;
}

/**
 * Whether the `k`th entry lies where it may: its local header starts with its signature, its compressed size is a
 * size, and its bytes start no earlier than the entry before it ends and end no later than the central directory, at
 * `directoryStart`, starts.
 */
//@ pure
export function entryFits(locals: number[], compressed: number[], headers: Byte[], k: number, directoryStart: number): boolean {
  //@ type k nat
  //@ type directoryStart nat
  // Note: a call is the rule itself, which the readers below rely on.
  //@ ensures \result === entryFits(locals, compressed, headers, k, directoryStart)
  return k < locals.length && k < compressed.length && localHeaderAt(headers, k) && 0 <= compressed[k]! &&
    endBefore(locals, compressed, headers, k) <= locals[k]! && spanEndOf(locals, compressed, headers, k) <= directoryStart;
}

/**
 * Where the compressed bytes of each entry start, when the entries, at the offsets `locals` with the compressed sizes
 * `compressed` and the local headers `headers` (30 bytes each), stand one after another before the central directory
 * at `directoryStart`.
 */
export function entrySpans(locals: number[], compressed: number[], headers: Byte[], directoryStart: number): Spans {
  //@ type directoryStart nat
  //@ type k nat
  // Each entry's local header, name, extra field and data lie before the central directory, one after another in the order given, so no two overlap
  //@ ensures \result.ok <==> (compressed.length === locals.length && headers.length === 30 * locals.length && forall(k: nat, k < locals.length ==> entryFits(locals, compressed, headers, k, directoryStart)))
  //@ ensures \result.ok ==> forall(i: nat, forall(j: nat, i < j && j < locals.length ==> spanEndOf(locals, compressed, headers, i) <= locals[j]))
  //@ ensures \result.ok ==> forall(k: nat, k < locals.length ==> 0 <= locals[k] && locals[k] <= dataStartOf(locals, headers, k) && dataStartOf(locals, headers, k) <= spanEndOf(locals, compressed, headers, k) && spanEndOf(locals, compressed, headers, k) <= directoryStart)
  //@ ensures \result.ok ==> \result.data.length === locals.length && forall(k: nat, k < \result.data.length ==> \result.data[k] === dataStartOf(locals, headers, k))
  if (compressed.length !== locals.length || headers.length !== 30 * locals.length) return { ok: false, data: [] };
  const data: number[] = [];
  let ok = true;
  let k = 0;
  while (ok && k < locals.length) {
    //@ invariant k <= locals.length
    //@ invariant data.length === k
    //@ invariant forall(j: nat, j < data.length ==> data[j] === dataStartOf(locals, headers, j))
    //@ invariant forall(j: nat, j < k ==> entryFits(locals, compressed, headers, j, directoryStart))
    //@ invariant !ok ==> k < locals.length && !entryFits(locals, compressed, headers, k, directoryStart)
    //@ decreases locals.length - k + (ok ? 1 : 0)
    if (entryFits(locals, compressed, headers, k, directoryStart)) {
      data.push(dataStartOf(locals, headers, k));
      k = k + 1;
    } else {
      ok = false;
    }
  }
  if (!ok) return { ok: false, data: [] };
  return { ok: true, data };
}

// ── Spots ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

// The spot functions sit here, beside the helpers the contracts name: lsc writes an imported function's contract into
// a test module with those helpers unqualified, so it can't build there. zip-read-rules.test.ts runs each one, and
// claims a wrong answer from each in a refuted spot. Each spot's bytes and numbers, but for the entries' offsets and
// sizes, are written in hex, so a mutation of the code doesn't edit what a spot is given.

/** The value of the lowercase hex digit `c`, 0 to 15; 0 for any other text. */
//@ pure
export function hexDigit(c: string): number {
  //@ type \result nat
  return c === "1" ? 1 : c === "2" ? 2 : c === "3" ? 3 : c === "4" ? 4 : c === "5" ? 5 : c === "6" ? 6 : c === "7" ? 7 : c === "8" ? 8 :
    c === "9" ? 9 : c === "a" ? 10 : c === "b" ? 11 : c === "c" ? 12 : c === "d" ? 13 : c === "e" ? 14 : c === "f" ? 15 : 0;
}

/** The bytes the hex digits of `hex` from its `i`th character on spell, two digits a byte. */
//@ pure
export function hexBytes(hex: string, i: number): Byte[] {
  //@ type i nat
  //@ decreases hex.length - i
  if (i + 2 > hex.length) return [];
  return [16 * hexDigit(hex.slice(i, i + 1)) + hexDigit(hex.slice(i + 1, i + 2))].concat(hexBytes(hex, i + 2));
}

/** The bytes the hex digits of `hex` spell, two digits a byte. */
//@ pure
export function hexOf(hex: string): Byte[] {
  // Note: a call is the rule itself, which the spots below rely on.
  //@ ensures \result === hexOf(hex)
  return hexBytes(hex, 0);
}

/** The number the hex digits of `hex` from its `i`th character on spell, after `value`, the number the digits before it spell. */
//@ pure
export function hexValueFrom(hex: string, i: number, value: number): number {
  //@ type i nat
  //@ type value nat
  //@ type \result nat
  //@ decreases hex.length - i
  if (i + 1 > hex.length) return value;
  return hexValueFrom(hex, i + 1, 16 * value + hexDigit(hex.slice(i, i + 1)));
}

/** The number the hex digits of `hex` spell. */
//@ pure
export function hexNumber(hex: string): number {
  //@ type \result nat
  // Note: a call is the rule itself, which the spots below rely on.
  //@ ensures \result === hexNumber(hex)
  return hexValueFrom(hex, 0, 0);
}

// pdd_spot: an archive with no entries is its end record alone, its empty directory ending where the end record starts.
//@ ensures \result.ok
//@ ensures !\result.zip64
//@ ensures \result.count === 0
//@ ensures \result.start === 0
//@ ensures \result.size === 0
export function spotEmptyArchive(): Place {
  return endRecordAt(hexOf("504b0506000000000000000000000000000000000000"), hexNumber("0"), hexNumber("0"));
}

// pdd_spot: the directory's start and size come from the end record, and the directory ends where the end record starts.
//@ ensures \result.ok
//@ ensures !\result.zip64
//@ ensures \result.count === 1
//@ ensures \result.start === 100
//@ ensures \result.size === 10
export function spotDirectoryRightBefore(): Place {
  return endRecordAt(hexOf("00000000000000000000504b050600000000010001000a000000640000000000"), hexNumber("a"), hexNumber("64"));
}

// pdd_spot: a directory that ends a byte before the end record is refused.
//@ ensures !\result.ok
export function spotDirectoryGapRefused(): Place {
  return endRecordAt(hexOf("00000000000000000000504b0506000000000100010009000000640000000000"), hexNumber("a"), hexNumber("64"));
}

// pdd_spot: an end record whose comment ends the file is read.
//@ ensures \result.ok
//@ ensures \result.count === 0
export function spotCommentEndsFile(): Place {
  return endRecordAt(hexOf("504b0506000000000000000000000000000000000300686921"), hexNumber("0"), hexNumber("0"));
}

// pdd_spot: an end record whose comment would run past the file's end is refused.
//@ ensures !\result.ok
export function spotCommentPastFileRefused(): Place {
  return endRecordAt(hexOf("504b0506000000000000000000000000000000000400686921"), hexNumber("0"), hexNumber("0"));
}

// pdd_spot: an end record for an archive of more than one disk is refused.
//@ ensures !\result.ok
export function spotSecondDiskRefused(): Place {
  return endRecordAt(hexOf("504b0506010000000000000000000000000000000000"), hexNumber("0"), hexNumber("0"));
}

// pdd_spot: an end record that leaves its count to ZIP64 with no locator before it is refused.
//@ ensures !\result.ok
export function spotSaturatedNeedsLocator(): Place {
  return endRecordAt(hexOf("504b050600000000ffffffff00000000000000000000"), hexNumber("0"), hexNumber("0"));
}

// pdd_spot: a directory start left to ZIP64 with no locator is refused, even where start and size would end at the end record.
//@ ensures !\result.ok
export function spotSaturatedStartRefused(): Place {
  return endRecordAt(hexOf("504b0506000000000000000000000000ffffffff0000"), hexNumber("0"), hexNumber("ffffffff"));
}

// pdd_spot: a ZIP64 locator before the end record names the ZIP64 end record, which ends where the locator starts.
//@ ensures \result.ok
//@ ensures \result.zip64
//@ ensures \result.recordAt === 100
//@ ensures \result.locatorAt === 156
export function spotZip64Locator(): Place {
  return endRecordAt(hexOf("504b060700000000640000000000000001000000504b050600000000ffffffffffffffffffffffff0000"), hexNumber("14"), hexNumber("9c"));
}

// pdd_spot: a ZIP64 locator is read even when the end record's own values fit, as pack-zip writes it when an entry needs ZIP64.
//@ ensures \result.ok
//@ ensures \result.zip64
//@ ensures \result.count === 2
//@ ensures \result.recordAt === 100
export function spotUnsaturatedLocator(): Place {
  return endRecordAt(hexOf("504b060700000000640000000000000001000000504b050600000000020002003c000000280000000000"), hexNumber("14"), hexNumber("9c"));
}

// pdd_spot: a ZIP64 locator for an archive of more than one disk is refused.
//@ ensures !\result.ok
export function spotLocatorSecondDiskRefused(): Place {
  return endRecordAt(hexOf("504b060700000000640000000000000002000000504b050600000000ffffffffffffffffffffffff0000"), hexNumber("14"), hexNumber("9c"));
}

// pdd_spot: the ZIP64 end record gives the count, start and size the end record left to it.
//@ ensures \result.ok
//@ ensures \result.count === 2
//@ ensures \result.start === 40
//@ ensures \result.size === 60
export function spotZip64End(): Place {
  return zip64End(hexOf("504b06062c000000000000002d032d000000000000000000020000000000000002000000000000003c000000000000002800000000000000"), hexNumber("64"), hexNumber("9c"), hexNumber("ffff"), hexNumber("ffffffff"), hexNumber("ffffffff"));
}

// pdd_spot: a ZIP64 end record is read beside an end record whose values fit and agree with it.
//@ ensures \result.ok
//@ ensures \result.count === 2
export function spotZip64AgreesWithEnd(): Place {
  return zip64End(hexOf("504b06062c000000000000002d032d000000000000000000020000000000000002000000000000003c000000000000002800000000000000"), hexNumber("64"), hexNumber("9c"), hexNumber("2"), hexNumber("3c"), hexNumber("28"));
}

// pdd_spot: a ZIP64 end record whose count differs from one the end record states is refused.
//@ ensures !\result.ok
export function spotZip64DisagreesRefused(): Place {
  return zip64End(hexOf("504b06062c000000000000002d032d000000000000000000020000000000000002000000000000003c000000000000002800000000000000"), hexNumber("64"), hexNumber("9c"), hexNumber("3"), hexNumber("ffffffff"), hexNumber("ffffffff"));
}

// pdd_spot: a ZIP64 end record that doesn't end where its locator starts is refused.
//@ ensures !\result.ok
export function spotZip64NotAtLocatorRefused(): Place {
  return zip64End(hexOf("504b06062c000000000000002d032d000000000000000000020000000000000002000000000000003c000000000000002800000000000000"), hexNumber("64"), hexNumber("9d"), hexNumber("ffff"), hexNumber("ffffffff"), hexNumber("ffffffff"));
}

// pdd_spot: a ZIP64 directory size of 2^53 or more, which Node can't hold exactly, is refused.
//@ ensures !\result.ok
export function spotZip64TooBigRefused(): Place {
  return zip64End(hexOf("504b06062c000000000000002d032d000000000000000000020000000000000002000000000000003c000000000020002800000000000000"), hexNumber("64"), hexNumber("9c"), hexNumber("ffff"), hexNumber("ffffffff"), hexNumber("ffffffff"));
}

// pdd_spot: of two end records that both end the file, the last is read.
//@ ensures \result === 22
export function spotLastEndRecord(): number {
  return lastEndAt(hexOf("504b0506000000000000000000000000000000001600504b0506000000000000000000000000000000000000"));
}

// pdd_spot: a tail too short for an end record has none.
//@ ensures \result === 21
export function spotNoEndRecord(): number {
  return lastEndAt(hexOf("000000000000000000000000000000000000000000"));
}

// pdd_spot: a directory of one header gives that entry's method, compressed size, offset and name.
//@ ensures \result.ok
//@ ensures \result.methods.length === 1
//@ ensures \result.methods[0] === 8
//@ ensures \result.compressed.length === 1
//@ ensures \result.compressed[0] === 5
//@ ensures \result.locals.length === 1
//@ ensures \result.locals[0] === 0
//@ ensures \result.names.length === 1
//@ ensures \result.names[0] === 46
//@ ensures \result.nameLengths.length === 1
//@ ensures \result.nameLengths[0] === 1
export function spotOneHeader(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000050000000900000001000000000000000000000000000000000061"), hexNumber("1"));
}

// pdd_spot: a directory with bytes left after its count of headers is refused.
//@ ensures !\result.ok
export function spotCountTooSmallRefused(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000050000000900000001000000000000000000000000000000000061"), hexNumber("0"));
}

// pdd_spot: a directory that ends before its count of headers is refused.
//@ ensures !\result.ok
export function spotCountTooLargeRefused(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000050000000900000001000000000000000000000000000000000061"), hexNumber("2"));
}

// pdd_spot: a header without its signature is refused.
//@ ensures !\result.ok
export function spotHeaderSignatureRefused(): Central {
  return centralEntries(hexOf("504b01033f031400000008000000000000000000050000000900000001000000000000000000000000000000000061"), hexNumber("1"));
}

// pdd_spot: a header that leaves its compressed size and offset to ZIP64 takes them in order from its ZIP64 block, past another block.
//@ ensures \result.ok
//@ ensures \result.compressed.length === 1
//@ ensures \result.compressed[0] === 7
//@ ensures \result.locals.length === 1
//@ ensures \result.locals[0] === 9
export function spotZip64Header(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000ffffffff090000000100180000000000000000000000ffffffff61feca00000100100007000000000000000900000000000000"), hexNumber("1"));
}

// pdd_spot: a ZIP64 block without room for every value its header leaves to it is refused.
//@ ensures !\result.ok
export function spotZip64BlockShortRefused(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000ffffffff0900000001000c0000000000000000000000ffffffff61010008000700000000000000"), hexNumber("1"));
}

// pdd_spot: a ZIP64 block a byte short of the 8 bytes its one value takes is refused.
//@ ensures !\result.ok
export function spotZip64BlockByteShortRefused(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000ffffffff0900000001000b000000000000000000000000000000610100070007000000000000"), hexNumber("1"));
}

// pdd_spot: a ZIP64 block in the header's comment, past its extra field, is no ZIP64 block.
//@ ensures !\result.ok
export function spotZip64BlockInCommentRefused(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000ffffffff09000000010000000c0000000000000000000000000061010008000700000000000000"), hexNumber("1"));
}

// pdd_spot: a header that leaves a value to ZIP64 with no ZIP64 block is refused.
//@ ensures !\result.ok
export function spotZip64BlockMissingRefused(): Central {
  return centralEntries(hexOf("504b01023f031400000008000000000000000000ffffffff0900000001000000000000000000000000000000000061"), hexNumber("1"));
}

// pdd_spot: entries back to back before the directory are read, each one's data after its header, name and extra field.
//@ ensures \result.ok
//@ ensures \result.data.length === 2
//@ ensures \result.data[0] === 35
//@ ensures \result.data[1] === 74
export function spotEntriesBackToBack(): Spans {
  return entrySpans([0, 40], [5, 6], hexOf("504b03041400000000000000000000000000000000000000000005000000504b03041400000000000000000000000000000000000000000002000200"), hexNumber("50"));
}

// pdd_spot: an entry that starts before the one before it ends is refused.
//@ ensures !\result.ok
export function spotEntriesOverlapRefused(): Spans {
  return entrySpans([0, 39], [5, 6], hexOf("504b03041400000000000000000000000000000000000000000005000000504b03041400000000000000000000000000000000000000000002000200"), hexNumber("50"));
}

// pdd_spot: an entry that runs into the central directory is refused.
//@ ensures !\result.ok
export function spotEntryIntoDirectoryRefused(): Spans {
  return entrySpans([0, 40], [5, 6], hexOf("504b03041400000000000000000000000000000000000000000005000000504b03041400000000000000000000000000000000000000000002000200"), hexNumber("4f"));
}

// pdd_spot: an entry whose local header lacks its signature is refused.
//@ ensures !\result.ok
export function spotLocalSignatureRefused(): Spans {
  return entrySpans([0, 40], [5, 6], hexOf("504b03041400000000000000000000000000000000000000000005000000504b03051400000000000000000000000000000000000000000002000200"), hexNumber("50"));
}
