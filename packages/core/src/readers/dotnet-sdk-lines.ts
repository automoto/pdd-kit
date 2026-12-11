/**
 * The reading of what `dotnet --list-sdks` prints, as plain functions of text with no regular expression, no split and no
 * trim, so each is proved as written: the listing's lines, each trimmed as JavaScript's trim does and the empty ones
 * left out, and of each line the SDK's version when it is `<version> [<folder>]`. readers/dotnet-sdks.ts reads every
 * listing through them. Lean counts a text in Unicode scalars and Node in UTF-16 code units; the lines and versions come
 * out the same either way, since every character the rules look at (a line feed, JavaScript's white space and line ends,
 * a space, `[` and `]`) is one code unit, and nothing is compared by case.
 */

/**
 * Whether `c` is one of the characters JavaScript's trim takes off a text's ends, which are also the ones its regular
 * expressions read as white space (`\s`): its white space and line ends.
 */
export function isTrimSpace(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with JavaScript's trim and \s on every code unit.
  //@ ensures \result === isTrimSpace(c)
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` ends a line for JavaScript's regular expressions, so that `.` doesn't match it. */
export function isLineEnd(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with what `.` matches on every code unit.
  //@ ensures \result === isLineEnd(c)
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}

/** Where `text`'s first character from `start` on that isn't a trim space is, or `text`'s length when there is none. */
//@ pure
export function firstKept(text: string, start: number): number {
  //@ type start nat
  //@ type \result nat
  //@ ensures \result >= 0
  //@ decreases text.length - start
  if (start < text.length && isTrimSpace(text.slice(start, start + 1))) return firstKept(text, start + 1);
  return start;
}

/** Where `text`'s last character before `end` that isn't a trim space ends, going no lower than `start`. */
//@ pure
export function lastKept(text: string, start: number, end: number): number {
  //@ type start nat
  //@ type end nat
  //@ type \result nat
  //@ ensures \result >= 0
  //@ decreases end
  if (end > 0 && end > start && isTrimSpace(text.slice(end - 1, end))) return lastKept(text, start, end - 1);
  return end;
}

/** `text` with the trim spaces taken off both ends, as JavaScript's trim does: the reader `trimmed` is held to. */
//@ pure
export function trimSpec(text: string): string {
  const start = firstKept(text, 0);
  const stop = lastKept(text, start, text.length);
  return text.slice(start, stop);
}

/** `text` with the trim spaces taken off both ends, as JavaScript's trim does. */
export function trimmed(text: string): string {
  // Any text loses exactly the white space and line ends JavaScript's trim takes off its two ends, and keeps everything between.
  //@ type start nat
  //@ type end nat
  //@ ensures \result === trimSpec(text)
  let start = 0;
  while (start < text.length) {
    //@ invariant start <= text.length
    //@ invariant firstKept(text, start) === firstKept(text, 0)
    //@ done_with firstKept(text, 0) === start
    //@ decreases text.length - start
    if (isTrimSpace(text.slice(start, start + 1)) === false) break;
    start = start + 1;
  }
  let end = text.length;
  while (end > start) {
    //@ invariant start === firstKept(text, 0) && start <= end && end <= text.length
    //@ invariant lastKept(text, start, end) === lastKept(text, start, text.length)
    //@ done_with lastKept(text, start, text.length) === end
    //@ decreases end
    if (isTrimSpace(text.slice(end - 1, end)) === false) break;
    end = end - 1;
  }
  return text.slice(start, end);
}

/** Where `line`'s first trim space from `start` on is, or `line`'s length when there is none. */
//@ pure
export function firstSpace(line: string, start: number): number {
  //@ type start nat
  //@ type \result nat
  //@ decreases line.length - start
  if (start < line.length && !isTrimSpace(line.slice(start, start + 1))) return firstSpace(line, start + 1);
  return start;
}

/** Whether no character of `line` from `start` up to `end` ends a line. */
//@ pure
export function noLineEnd(line: string, start: number, end: number): boolean {
  //@ type start nat
  //@ type end nat
  //@ decreases end - start
  if (start >= end) return true;
  if (isLineEnd(line.slice(start, start + 1))) return false;
  return noLineEnd(line, start + 1, end);
}

/**
 * The version a line names when it is `<version> [<folder>]`, as `/^(\S+) \[.+\]$/` reads it: the line up to its first
 * white space, which must be a space, then `[`, at least one character that isn't a line end, and `]` at the line's end.
 * Any other line names none, "". The reader `sdkVersion` is held to this.
 */
//@ pure
export function sdkVersionSpec(line: string): string {
  const w = firstSpace(line, 0);
  if (w > 0 && w + 3 < line.length && line.slice(w, w + 2) === " [" && line.slice(line.length - 1, line.length) === "]" && noLineEnd(line, w + 2, line.length - 1)) return line.slice(0, w);
  return "";
}

/** The version a line of `dotnet --list-sdks` names as `<version> [<folder>]`, or "" when the line isn't one. */
export function sdkVersion(line: string): string {
  // Any line names a version exactly when it is a run of non-white-space characters, a space, [, at least one character that ends no line, and ], and the version is that run.
  //@ type w nat
  //@ type p nat
  //@ type last nat
  //@ ensures \result === sdkVersionSpec(line)
  let w = 0;
  while (w < line.length) {
    //@ invariant w <= line.length
    //@ invariant firstSpace(line, w) === firstSpace(line, 0)
    //@ done_with firstSpace(line, 0) === w
    //@ decreases line.length - w
    if (isTrimSpace(line.slice(w, w + 1))) break;
    w = w + 1;
  }
  if (!(w > 0 && w + 3 < line.length && line.slice(w, w + 2) === " [" && line.slice(line.length - 1, line.length) === "]")) return "";
  // Where the folder's last character ends: the line's `]`.
  const last = line.length - 1;
  let ok = true;
  let p = w + 2;
  while (p < last) {
    //@ invariant p <= last
    //@ invariant (ok && noLineEnd(line, p, last)) === noLineEnd(line, w + 2, last)
    //@ decreases last - p
    if (isLineEnd(line.slice(p, p + 1))) ok = false;
    p = p + 1;
  }
  return ok ? line.slice(0, w) : "";
}

/** What `dotnet --list-sdks` printed, read: the version of each SDK a line lists, and each other line that holds anything, trimmed. */
export interface SdkListing {
  records: string[];
  unread: string[];
}

/** `listing` with `line` read after its lines: trimmed, left out when that leaves nothing, else its version or the line itself unread. */
//@ pure
export function withLine(listing: SdkListing, line: string): SdkListing {
  if (trimSpec(line) === "") return listing;
  if (sdkVersionSpec(trimSpec(line)) !== "") return { records: [...listing.records, sdkVersionSpec(trimSpec(line))], unread: listing.unread };
  return { records: listing.records, unread: [...listing.unread, trimSpec(line)] };
}

/**
 * The reading of `text` from its character `i` on, with `line` read since the last line feed and `listing` the lines
 * before it: a line feed ends a line, and the text's end ends the last one. The reader `readSdkLines` is held to this.
 */
//@ pure
export function sdkListingFrom(text: string, i: number, line: string, listing: SdkListing): SdkListing {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return withLine(listing, line);
  const c = text.slice(i, i + 1);
  if (c === "\n") return sdkListingFrom(text, i + 1, "", withLine(listing, line));
  return sdkListingFrom(text, i + 1, line + c, listing);
}

/**
 * The SDKs `dotnet --list-sdks` lists, one a line as `<version> [<folder>]`, by version; and each other line that holds
 * anything, trimmed, so a listing that can't be read is told from one that lists no SDK.
 */
export function readSdkLines(text: string): SdkListing {
  // Any listing reads, line by line in order, as the version of each line that is a version and a bracketed folder, and every other line that isn't blank, unread.
  //@ type i nat
  //@ ensures \result === sdkListingFrom(text, 0, "", { records: [], unread: [] })
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.records[k] !== "")
  const records: string[] = [];
  const unread: string[] = [];
  let line = "";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant sdkListingFrom(text, i, line, { records: records, unread: unread }) === sdkListingFrom(text, 0, "", { records: [], unread: [] })
    //@ invariant forall(k: nat, k < records.length ==> records[k] !== "")
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (c === "\n") {
      const kept = trimmed(line);
      if (kept !== "") {
        const version = sdkVersion(kept);
        if (version !== "") records.push(version);
        else unread.push(kept);
      }
      line = "";
    } else line = line + c;
    i = i + 1;
  }
  const lastLine = trimmed(line);
  if (lastLine !== "") {
    const lastVersion = sdkVersion(lastLine);
    if (lastVersion !== "") records.push(lastVersion);
    else unread.push(lastLine);
  }
  return { records, unread };
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by dotnet-sdk-lines.test.ts.
// They sit here, beside the readers their contracts name.

// pdd_spot: a line `<version> [<folder>]` names its SDK by version.
//@ ensures \result === { records: ["8.0.100"], unread: [] }
export function spotOneSdk(): SdkListing {
  return readSdkLines("8.0.100 [/usr/share/dotnet/sdk]\n");
}

// pdd_spot: Windows line ends and the spaces around a line are no part of it.
//@ ensures \result === { records: ["8.0.100", "10.0.100"], unread: [] }
export function spotWindowsLines(): SdkListing {
  return readSdkLines("  8.0.100 [C:\\Program Files\\dotnet\\sdk]\r\n10.0.100 [C:\\x]  \r\n");
}

// pdd_spot: a line that isn't a version and a folder is unread, as trimmed, never read as an SDK.
//@ ensures \result === { records: [], unread: ["Welcome to .NET!"] }
export function spotNotAnSdk(): SdkListing {
  return readSdkLines(" Welcome to .NET! \n");
}

// pdd_spot: blank lines are neither SDKs nor unread.
//@ ensures \result === { records: [], unread: [] }
export function spotBlankLines(): SdkListing {
  return readSdkLines("\n \t\n\n");
}

// pdd_spot: the white space after the version must be a space.
//@ ensures \result === ""
export function spotTabBeforeFolder(): string {
  return sdkVersion("8.0.100\t[x]");
}

// pdd_spot: the folder holds at least one character.
//@ ensures \result === ""
export function spotEmptyFolder(): string {
  return sdkVersion("8.0.100 []");
}

// pdd_spot: the folder may hold spaces and brackets, as long as the line ends with `]`.
//@ ensures \result === "8.0.100"
export function spotSpacedFolder(): string {
  return sdkVersion("8.0.100 [/a b/[c]]");
}
