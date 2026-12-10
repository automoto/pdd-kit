/**
 * The rules `ast-grep.ts` applies to a file's UTF-8 bytes, which the native search counts its offsets in: which bytes an
 * offset pair names when text is read and when it is blanked, how a byte is blanked, and how two offsets order. Byte
 * values are the integers 0 to 255 a `Uint8Array` holds, and offsets are bigints, as a `ByteOffset` is; turning text into
 * bytes and back is `Buffer`'s, in the caller.
 */

/** The bytes of a buffer from byte `from` up to but not including byte `to`. */
export interface ByteWindow {
  from: bigint;
  to: bigint;
}

//@ pure
function windowIndex(offset: bigint, length: bigint): bigint {
  if (offset < 0n) return length + offset < 0n ? 0n : length + offset;
  return offset > length ? length : offset;
}

/**
 * The bytes a buffer `length` bytes long gives for `subarray(start, end)`: an offset counts from the start, or from the
 * end when it is negative, and is cut to the buffer, and a window that would end before it starts is empty.
 */
export function byteWindow(length: bigint, start: bigint, end: bigint): ByteWindow {
  //@ requires length >= 0
  // The byte window takes the bytes from the start offset up to the end offset, cut to the file, and no bytes when the end comes before the start
  //@ ensures 0 <= start && start <= length ==> \result.from === start
  //@ ensures start > length ==> \result.from === length
  //@ ensures start < 0 && length + start >= 0 ==> \result.from === length + start
  //@ ensures start < 0 && length + start < 0 ==> \result.from === 0
  //@ ensures 0 <= end && end <= length && end >= \result.from ==> \result.to === end
  //@ ensures end > length ==> \result.to === length
  //@ ensures end < 0 && length + end >= \result.from ==> \result.to === length + end
  //@ ensures 0 <= end && end < \result.from ==> \result.to === \result.from
  //@ ensures end < 0 && length + end < \result.from ==> \result.to === \result.from
  const first = windowIndex(start, length);
  const last = windowIndex(end, length);
  return { from: first, to: last < first ? first : last };
}

//@ pure
function spanIndex(offset: bigint, length: bigint): bigint {
  if (offset < 0n) return 0n;
  return offset > length ? length : offset;
}

/**
 * The part of the bytes from `start` up to `end` that lies in a buffer `length` bytes long: an offset before the buffer
 * counts as its first byte, one past it as its end, and a range that would end before it starts is empty.
 */
export function byteSpan(length: bigint, start: bigint, end: bigint): ByteWindow {
  //@ requires length >= 0
  // The byte span keeps the bytes of a range that lie in the file: from the start offset, or the file's first byte, up to the end offset, or the file's end
  //@ ensures 0 <= start && start <= length ==> \result.from === start
  //@ ensures start < 0 ==> \result.from === 0
  //@ ensures start > length ==> \result.from === length
  //@ ensures 0 <= end && end <= length && end >= \result.from ==> \result.to === end
  //@ ensures end > length ==> \result.to === length
  //@ ensures end < \result.from ==> \result.to === \result.from
  const first = spanIndex(start, length);
  const last = spanIndex(end, length);
  return { from: first, to: last < first ? first : last };
}

/** `bytes` with each byte made a space, 32, unless it is a line feed, 10, or a carriage return, 13. */
export function blankedBytes(bytes: number[]): number[] {
  // Blanking makes each byte a space unless it is a line feed or carriage return, and keeps the byte count
  //@ ensures \result.length === bytes.length
  //@ ensures forall(i: nat, i < bytes.length && bytes[i] !== 10 && bytes[i] !== 13 ==> \result[i] === 32)
  //@ ensures forall(i: nat, i < bytes.length && (bytes[i] === 10 || bytes[i] === 13) ==> \result[i] === bytes[i])
  //@ type at nat
  const out: number[] = [];
  let at = 0;
  while (at < bytes.length) {
    //@ invariant at <= bytes.length
    //@ invariant out.length === at
    //@ invariant forall(i: nat, i < at && bytes[i] !== 10 && bytes[i] !== 13 ==> out[i] === 32)
    //@ invariant forall(i: nat, i < at && (bytes[i] === 10 || bytes[i] === 13) ==> out[i] === bytes[i])
    //@ decreases bytes.length - at
    const byte = bytes[at]!;
    const blanked = byte !== 10 && byte !== 13 ? 32 : byte;
    out.push(blanked);
    at = at + 1;
  }
  return out;
}

/** How two byte offsets order, as a sort's comparator wants: -1, 0 or 1. */
export function compareBytes(a: bigint, b: bigint): number {
  // The byte comparator returns -1 when the first offset is smaller, 0 when the two are equal, and 1 when the first is larger
  //@ ensures a < b ==> \result === -1
  //@ ensures a === b ==> \result === 0
  //@ ensures a > b ==> \result === 1
  return a < b ? -1 : a > b ? 1 : 0;
}
