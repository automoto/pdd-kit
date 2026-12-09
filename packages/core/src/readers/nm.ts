/**
 * Readers of what an object holds, as its own bytes and `nm` say: the object's format from its first bytes, and the
 * symbols of an `nm -P` listing (ELF and COFF) or an `nm -m` listing (Mach-O). Each reads its input whole: every line is
 * a symbol it recognizes, a symbol that names no C function, or a line it returns as unread, on which the caller refuses
 * rather than guess what the object defines.
 */

/** One symbol of an object, by its C name, and its class as GNU `nm -P` letters an ELF object's (`T` a global function, `t` a local one, `W` or `V` a weak one, `U` one the object needs). */
export type ObjectSymbol = { name: string; type: string };

/** A listing read whole: the symbols it names by C name, and each line it holds that can't be read as one. */
export type SymbolListing = { records: ObjectSymbol[]; unread: string[] };

/**
 * What the link makes of a symbol with an ELF `nm -P` letter: a definition another object can't override (`strong`), one
 * any strong one overrides (`weak`, a common symbol too), one the object needs from another (`undefined`), one only the
 * object's own file sees (`local`), or one whose binding the letter doesn't tell (`unknown`): an indirect function (`i`)
 * of either binding, a unique global (`u`), an indirect reference (`I`), a debugging or stabs symbol, and any letter
 * GNU or LLVM nm doesn't document.
 */
export type SymbolClass = "strong" | "weak" | "undefined" | "local" | "unknown";

const classes = new Map<string, SymbolClass>([
  ..."TDBRGSA".split("").map(letter => [letter, "strong"] as const),
  ..."WVCc".split("").map(letter => [letter, "weak"] as const),
  ..."Uwv".split("").map(letter => [letter, "undefined"] as const),
  ..."tdbrgsa".split("").map(letter => [letter, "local"] as const),
]);

/** The letters GNU and LLVM `nm -P` print, each with what binding it tells or doesn't. */
const letters = new Set([...classes.keys(), ..."iINnpu-?".split("")]);

/** What the link makes of a symbol with the ELF `nm -P` letter `type`: `unknown` for every letter that doesn't tell its binding, and for any other text. */
export function symbolClass(type: string): SymbolClass {
  return classes.get(type) ?? "unknown";
}

/**
 * An object's format, from its own first bytes: whether it is Mach-O, whose `nm -P` can't tell a weak definition from a
 * strong one, and whether it is COFF, whose `nm -P` letters a weak definition `w`, as ELF's does a weak reference.
 */
export type ObjectFormat = { machO: boolean; coff: boolean };

/**
 * The `ObjectFormat` of an object, from its first bytes: ELF, Mach-O (32 or 64-bit, one architecture) or COFF; or why
 * it can't be told. LLVM bitcode, as `-flto` writes, is refused: what such an object's link binds is decided at link
 * time, after every object's code is merged, which no listing of one object tells.
 */
export function objectFormat(header: Uint8Array): ObjectFormat | string {
  const bytes = (...expected: number[]) => expected.every((byte, at) => header[at] === byte);
  if (bytes(0x7f, 0x45, 0x4c, 0x46)) return { machO: false, coff: false };
  if (bytes(0x64, 0x86) || bytes(0x64, 0xaa) || bytes(0x4c, 0x01)) return { machO: false, coff: true };
  if (bytes(0xcf, 0xfa, 0xed, 0xfe) || bytes(0xce, 0xfa, 0xed, 0xfe)) return { machO: true, coff: false };
  if (bytes(0x42, 0x43, 0xc0, 0xde) || bytes(0xde, 0xc0, 0x17, 0x0b)) return "the object is LLVM bitcode, as -flto makes, whose link is decided only when every object's code is merged: build without -flto for the trust account";
  return `the object is in a format pdd-kit doesn't read (it starts ${[...header.slice(0, 4)].map(byte => byte.toString(16).padStart(2, "0")).join(" ")}), so what it defines can't be told`;
}

/**
 * The prefix the build puts on every C name, from a probe the build's own command compiles: one function of a name no
 * header of the repository can know, read from the listing of its object. `-fleading-underscore` and the target both
 * decide it, so it is read, never assumed from the format; a listing that shows no such function, or one with anything
 * but underscores before its name, tells nothing.
 */
export function probePrefix(listing: string, name: string): string | undefined {
  const found = listing.split("\n").flatMap(line => line.trim().split(/\s+/)).filter(word => word.endsWith(name));
  if (found.length !== 1) return undefined;
  const prefix = found[0]!.slice(0, -name.length);
  return /^_{0,2}$/.test(prefix) ? prefix : undefined;
}

/** A symbol's C name: the compiler's prefix taken off once; one without the prefix names no C function. */
const cName = (symbol: string, prefix: string) => !prefix ? symbol : symbol.startsWith(prefix) ? symbol.slice(prefix.length) : undefined;

/**
 * Each line of an `nm -P` listing, as nm prints one symbol: its name, a letter nm documents, and for a defined symbol its
 * value and size in hex; and each line that isn't one, a name with a space in it included, or a definition with no value.
 */
function posixLines(listing: string): { entries: [symbol: string, type: string, value: string | undefined][]; unread: string[] } {
  const entries: [string, string, string | undefined][] = [];
  const unread: string[] = [];
  for (const line of listing.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parsed = /^(\S+) (\S)(?: ([0-9a-fA-F]+)(?: ([0-9a-fA-F]+))?)? *$/.exec(line.trimStart());
    // Only a symbol the object needs from another one is printed without a value; a definition always has its address.
    if (parsed === null || !letters.has(parsed[2]!) || (parsed[3] === undefined && symbolClass(parsed[2]!) !== "undefined")) unread.push(line.trim());
    else entries.push([parsed[1]!, parsed[2]!, parsed[3]]);
  }
  return { entries, unread };
}

/** The symbols `nm -P` lists of an ELF object, by C name, and each line that isn't a symbol with a letter nm documents. */
export function posixSymbols(listing: string, prefix: string): SymbolListing {
  const { entries, unread } = posixLines(listing);
  const records: ObjectSymbol[] = [];
  for (const [symbol, type] of entries) {
    const name = cName(symbol, prefix);
    if (name !== undefined) records.push({ name, type });
  }
  return { records, unread };
}

/**
 * The symbols `nm -P` lists of a COFF object, by C name and the `nm -P` class an ELF object's symbol of the same C has,
 * and each line it can't read. COFF has no weak definition of its own: a weak function or variable is a weak external
 * that defaults to its body, the definition `.weak.<symbol>.<suffix>` beside it, and a weak reference is one that defaults
 * to the absolute 0. GNU nm letters every weak external `w`, and LLVM's `W`, whatever its default. So a weak external is
 * read by its one default, as ELF letters each: code makes it `W`, data `V`, and the absolute 0 `w`. A weak external with
 * no default listed, two defaults, a default of another class, or an absolute one other than 0 is unread, so the account
 * refuses rather than guess what binds. A default's name holds the symbol as the object spells it, before the prefix
 * comes off.
 */
export function coffSymbols(listing: string, prefix: string): SymbolListing {
  const { entries, unread } = posixLines(listing);
  const records: ObjectSymbol[] = [];
  for (const [symbol, type] of entries) {
    let read = type;
    if (/^[wWvV]$/.test(type)) {
      const defaults = entries.filter(([name]) => name.startsWith(`.weak.${symbol}.`));
      const [, kind = "", value = ""] = defaults.length === 1 ? defaults[0]! : [];
      read = /^[Tt]$/.test(kind) ? "W" : /^[BbDdRr]$/.test(kind) ? "V" : kind === "A" && /^0+$/.test(value) ? "w" : "";
      if (!read) {
        unread.push(`${symbol} ${type}, a weak external whose default ${defaults.length ? `is ${defaults.map(([name, of, at]) => `${name} ${of}${at === undefined ? "" : ` ${at}`}`).join(" and ")}` : "nm doesn't list"}`);
        continue;
      }
    }
    const name = cName(symbol, prefix);
    if (name !== undefined) records.push({ name, type: read });
  }
  return { records, unread };
}

/**
 * Each `nm -m` label of a Mach-O definition, as the `nm -P` class an ELF object's symbol of the same C has, in the code
 * section (`__TEXT,__text`) and in any other: a private external is a hidden one, which ELF lists as `T` too; every
 * weak one is weak whatever else it is; and data, constant data too, is never a function. `nm -P` can't be read on
 * Mach-O, since it prints a weak definition, an alternate entry and a resolver all as `T`.
 */
const machOLabels = new Map<string, readonly [code: string, data: string]>([
  ["external", ["T", "D"]],
  ["private external", ["T", "D"]],
  ["weak external", ["W", "V"]],
  ["weak private external", ["W", "V"]],
  ["weak external automatically hidden", ["W", "V"]],
  ["non-external", ["t", "d"]],
  ["(was a private external) non-external", ["t", "d"]],
]);
/** The labels of a symbol the object needs from another one. */
const machOUndefined = new Map([["external", "U"], ["weak external", "w"]]);
/** The `nm -m` notes that don't change what the link binds; any other note (`[alt entry]`, `[symbol resolver]`) does. */
const machONotes = new Set(["[no dead strip]", "[referenced dynamically]"]);

/**
 * The symbols `nm -m` lists of a Mach-O object, by C name and `nm -P` class, and each line with a section, label or note
 * the table above doesn't name, or an address where nm prints none, which the account refuses on rather than guess what
 * binds.
 */
export function machOSymbols(listing: string, prefix: string): SymbolListing {
  const records: ObjectSymbol[] = [];
  const unread: string[] = [];
  for (const line of listing.split(/\r?\n/).filter(entry => entry.trim())) {
    const parsed = /^([0-9a-fA-F]+)?\s*\(([^)]*)\)\s+(?:\(alignment [^)]*\)\s+)?(.*?)\s*(\S+)$/.exec(line);
    if (parsed === null) {
      unread.push(line.trim());
      continue;
    }
    const [, address, where, described, symbol] = parsed as unknown as [string, string | undefined, string, string, string];
    // A symbol the object needs from another one has no address, and every other one has its own.
    if ((address === undefined) !== (where === "undefined")) {
      unread.push(`${symbol} in (${where}) ${address === undefined ? "with no address" : `at ${address}, where a symbol the object needs has none`}`);
      continue;
    }
    const notes = described.match(/\[[^\]]*\]/g) ?? [];
    const label = described.replace(/\[[^\]]*\]/g, " ").trim().replace(/\s+/g, " ");
    const unknown = notes.find(note => !machONotes.has(note));
    const section = /^([^,\s]+),([^,\s]+)$/.exec(where);
    const type = unknown !== undefined ? undefined
      : where === "undefined" ? machOUndefined.get(label)
      : where === "common" ? (label === "external" ? "C" : undefined)
      : section !== null ? machOLabels.get(label)?.[where === "__TEXT,__text" ? 0 : 1]
      : undefined;
    if (type === undefined) {
      unread.push(`${symbol} in (${where}) as "${described.trim()}"`);
      continue;
    }
    const name = cName(symbol, prefix);
    if (name !== undefined) records.push({ name, type });
  }
  return { records, unread };
}
