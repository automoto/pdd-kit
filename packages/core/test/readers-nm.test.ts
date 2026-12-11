import { temporary } from "./support/hermetic.ts";
import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { readPosixLine } from "../src/readers/nm-line.ts";
import { coffSymbols, machOSymbols, objectFormat, posixSymbols, probePrefix, symbolClass, type SymbolClass, type SymbolListing } from "../src/readers/nm.ts";

const corpus = fileURLToPath(new URL("./fixtures/readers/nm/", import.meta.url));

/**
 * What each fixture's C says the link makes of each of its symbols, which no nm is asked: a name the fixture declares
 * with a class from the C itself. `hidden` marks a symbol whose nm letter can't tell it (an indirect function, a unique
 * global): a reader may read it as that class or as `unknown`, never as another class. `record` marks a static function:
 * in a COFF object gcc writes a function record, an auxiliary symbol, after its symbol, and LLVM reads a static symbol
 * with an auxiliary symbol as a section's (`isSectionDefinition` in llvm/include/llvm/Object/COFF.h, and
 * `getSymbolFlags` in llvm/lib/Object/COFFObjectFile.cpp, at llvmorg-21.1.8), which llvm-nm lists only with `-a`. So
 * llvm-nm's listing of gcc's COFF may leave it out, and nothing else. The trust account binds no local definition, so
 * that changes nothing it decides.
 */
const truth: Record<string, Record<string, { class: SymbolClass; hidden?: true; record?: true }>> = {
  "symbols.c": {
    strong_fn: { class: "strong" },
    local_fn: { class: "local", record: true },
    weak_fn: { class: "weak" },
    undef_fn: { class: "undefined" },
    weak_ref: { class: "undefined" },
    use: { class: "strong" },
    data_strong: { class: "strong" },
    data_local: { class: "local" },
    data_weak: { class: "weak" },
    bss_var: { class: "strong" },
    ro_var: { class: "strong" },
    keep: { class: "strong" },
  },
  "ifunc.c": {
    impl: { class: "local" },
    resolver: { class: "local" },
    ifunc_fn: { class: "strong", hidden: true },
    use_ifunc: { class: "strong" },
  },
  "unique.cpp": {
    _Z8read_boxv: { class: "strong" },
    _ZN3BoxIiE5valueE: { class: "strong", hidden: true },
  },
};

/** The prefix a target's compiler puts on every C name, as the trust account's probe reads it: Mach-O's and 32-bit Windows' underscore. */
const prefixOf = (target: string | undefined) => target !== undefined && (/apple/.test(target) || /^i686-/.test(target)) ? "_" : "";

/** The reader the trust account uses for an object of `format`. */
const readerOf = (format: string) => format === "macho" ? machOSymbols : format === "coff" ? coffSymbols : posixSymbols;

/**
 * Every disagreement between what a reader read of `source`'s object and what the C says: a symbol of another class, a
 * symbol it lost, a line it couldn't read. With `skipsRecords` (llvm-nm's listing of gcc's COFF), a static function with
 * a function record may be missing, since llvm-nm doesn't list it.
 */
function disagreements(read: SymbolListing, source: string, skipsRecords = false): string[] {
  const found: string[] = read.unread.map(line => `unread: ${line}`);
  for (const [name, expected] of Object.entries(truth[source]!)) {
    const records = read.records.filter(record => record.name === name);
    if (!records.length && !(expected.record && skipsRecords)) found.push(`${name}: not read, where the C makes it ${expected.class}`);
    for (const { type } of records) {
      const read = symbolClass(type);
      if (read !== expected.class && !(expected.hidden && read === "unknown")) found.push(`${name}: ${type} read as ${read}, where the C makes it ${expected.class}`);
    }
  }
  return found;
}

test("readers: every letter GNU and LLVM nm document has a class, and anything else is unknown", () => {
  const expected: Record<SymbolClass, string> = { strong: "TDBRGSA", weak: "WVCc", undefined: "Uwv", local: "tdbrgsa", unknown: "iINnpu-?" };
  for (const [kind, letters] of Object.entries(expected)) for (const letter of letters) assert.equal(symbolClass(letter), kind, letter);
  for (const other of ["", "TT", "x", "Z", "e", " "]) assert.equal(symbolClass(other), "unknown", JSON.stringify(other));
});

// Each listing the corpus holds is what that nm printed of that object, unedited: the readers read every line of it, and
// every symbol's class agrees with the C.
const manifest = JSON.parse(readFileSync(join(corpus, "manifest.json"), "utf8")) as { listings: { file: string; source: string; compiler: string; target?: string; format: string; nm: string; flag: string; sha256: string }[] };
for (const listing of manifest.listings) {
  test(`readers: ${listing.nm} ${listing.flag} of ${listing.source} as ${listing.compiler} compiles it for ${listing.target ?? `the host's ${listing.format}`} reads whole and agrees with the C`, async () => {
    const text = await readFile(join(corpus, listing.file), "utf8");
    assert.equal(createHash("sha256").update(text).digest("hex"), listing.sha256, `${listing.file} is what ${listing.nm} printed`);
    const skipsRecords = listing.nm === "llvm-nm" && listing.format === "coff" && listing.compiler === "gcc";
    assert.deepEqual(disagreements(readerOf(listing.format)(text, prefixOf(listing.target)), listing.source, skipsRecords), []);
  });
}

// The same, live: each fixture compiled by each compiler and target this host has, listed by each nm it has that reads
// the format, the macOS and Windows runners' own nm among them. A host without a compiler or nm for a cell says so.
const compilers = [
  { compiler: "gcc", source: "symbols.c" },
  { compiler: "gcc", source: "ifunc.c", only: "linux" },
  { compiler: "clang", source: "symbols.c" },
  { compiler: "clang", source: "symbols.c", target: "x86_64-w64-mingw32" },
  { compiler: "clang", source: "symbols.c", target: "arm64-apple-macos11" },
];
for (const { compiler, source, target, only } of compilers) {
  for (const nm of ["nm", "llvm-nm"]) {
    test(`readers: ${nm} of ${source} as ${compiler} compiles it${target ? ` for ${target}` : ""}, live, reads whole and agrees with the C`, async t => {
      if (only !== undefined && process.platform !== only) return t.skip(`${source} needs ${only}'s object format`);
      const dir = temporary("pdd-kit-nm-reader-");
      t.after(() => rm(dir, { recursive: true, force: true }));
      const env = { ...process.env, LC_ALL: "C" };
      const made = spawnSync(compiler, [...target ? [`--target=${target}`] : [], "-c", "-O0", "-fno-common", join(corpus, source), "-o", join(dir, "o.o")], { cwd: dir, encoding: "utf8", env });
      if (made.error || made.status !== 0) return t.skip(`${compiler}${target ? ` --target=${target}` : ""} can't compile ${source} on this host: ${(made.error?.message ?? made.stderr).trim().split("\n")[0]}`);
      const format = objectFormat(await readFile(join(dir, "o.o")));
      assert.ok(typeof format === "object", String(format));
      const listed = spawnSync(nm, [format.machO ? "-m" : "-P", join(dir, "o.o")], { cwd: dir, encoding: "utf8", env });
      if (listed.error || listed.status !== 0) return t.skip(`${nm} can't list this object on this host: ${(listed.error?.message ?? listed.stderr).trim().split("\n")[0]}`);
      const read = (format.machO ? machOSymbols : format.coff ? coffSymbols : posixSymbols)(listed.stdout, probePrefixOf(listed.stdout));
      const skipsRecords = nm === "llvm-nm" && format.coff && compiler === "gcc";
      assert.deepEqual(disagreements(read, source, skipsRecords), []);
      if (!skipsRecords) return;
      // What llvm-nm leaves out of gcc's COFF is only what LLVM reads as a section's: with -a it lists each, as local.
      const all = spawnSync(nm, ["-P", "-a", join(dir, "o.o")], { cwd: dir, encoding: "utf8", env });
      const shown = posixSymbols(all.stdout, probePrefixOf(all.stdout)).records;
      for (const [name, expected] of Object.entries(truth[source]!)) {
        if (!expected.record || read.records.some(record => record.name === name)) continue;
        assert.ok(shown.some(record => record.name === name && symbolClass(record.type) === "local"), `${nm} -a lists ${name} as local:\n${all.stdout}`);
      }
    });
  }
}

/** The prefix a live listing shows, read as the trust account reads its probe's: the underscores before strong_fn or use_ifunc. */
function probePrefixOf(listing: string): string {
  return probePrefix(listing, "strong_fn") ?? probePrefix(listing, "use_ifunc") ?? "";
}

test("readers: nm -P lines are read whole: a line that isn't a symbol with a letter nm documents is unread, never dropped", () => {
  assert.deepEqual(posixSymbols("f T 0 0\n_g T 8 0\n", ""), { records: [{ name: "f", type: "T" }, { name: "_g", type: "T" }], unread: [] });
  assert.deepEqual(posixSymbols("_f T 0 0\ng T 8 0\n__h W 4 0\n", "_"), { records: [{ name: "f", type: "T" }, { name: "_h", type: "W" }], unread: [] }, "a name without the prefix names no C function");
  // GNU nm pads an undefined symbol's missing value with spaces, LLVM's prints 0 0; a Windows nm ends each line with \r.
  assert.deepEqual(posixSymbols("f U         \ng U 0 0\r\nh T 1 2\r\n", ""), { records: [{ name: "f", type: "U" }, { name: "g", type: "U" }, { name: "h", type: "T" }], unread: [] });
  // A letter nm documents but whose binding it doesn't tell is read, as a symbol of unknown class.
  assert.deepEqual(posixSymbols("f i 81 11\nv u 0 4\n", "").records.map(({ type }) => symbolClass(type)), ["unknown", "unknown"]);
  // Only a symbol the object needs from another one has no value: a definition, strong, weak or local, has its address.
  for (const line of ["f Z 0 0", "f TT 0 0", "f", "name with spaces T 0 0", "f T zz 0", "f T 0 0 0", "nm: a.o: no symbols", "f T", "f W", "f t", "f i"]) {
    assert.deepEqual(posixSymbols(`${line}\ng T 0 0\n`, ""), { records: [{ name: "g", type: "T" }], unread: [line] }, line);
  }
});

test("readers: a Mach-O object's nm -m labels read as the classes ELF's nm -P gives the same C, and every label the table doesn't name, a definition with no address and a needed symbol with one are unread", () => {
  const read = (line: string) => machOSymbols(line, "_");
  const rows: [string, string][] = [
    ["0000000000000000 (__TEXT,__text) external _f", "T"],
    ["0000000000000000 (__TEXT,__text) private external _f", "T"],
    ["0000000000000000 (__TEXT,__text) weak external _f", "W"],
    ["0000000000000000 (__TEXT,__text) weak private external _f", "W"],
    ["0000000000000000 (__TEXT,__text) weak external automatically hidden _f", "W"],
    ["0000000000000000 (__TEXT,__text) non-external _f", "t"],
    ["0000000000000000 (__TEXT,__text) (was a private external) non-external _f", "t"],
    ["0000000000000088 (__DATA,__data) external _f", "D"],
    ["0000000000000090 (__TEXT,__const) external _f", "D"],
    ["0000000000000098 (__DATA,__bss) private external _f", "D"],
    ["000000000000004c (__DATA,__data) weak external _f", "V"],
    ["000000000000008c (__DATA,__data) non-external _f", "d"],
    ["                 (undefined) external _f", "U"],
    ["                 (undefined) weak external _f", "w"],
    ["0000000000000004 (common) (alignment 2^2) external _f", "C"],
    ["0000000000000000 (__TEXT,__text) [no dead strip] external _f", "T"],
    ["0000000000000000 (__TEXT,__text) [referenced dynamically] weak external _f", "W"],
    ["0000000000000000 (__TEXT,__text) [referenced dynamically] external [no dead strip] _f", "T"],
  ];
  for (const [line, type] of rows) assert.deepEqual(read(line), { records: [{ name: "f", type }], unread: [] }, line);
  for (const line of [
    "0000000000000000 (__TEXT,__text) external [alt entry] _f",
    "0000000000000000 (__TEXT,__text) external [symbol resolver] _f",
    "0000000000000000 (__TEXT,__text) external [cold func] _f",
    "0000000000000000 (__TEXT,__text) [Thumb] external _f",
    "0000000000000000 (absolute) external _f",
    "0000000000000000 (indirect) external _f",
    "0000000000000000 (?) external _f",
    "0000000000000000 (__TEXT,__text) constructor _f",
    "0000000000000000 (__TEXT,__text) private non-external _f",
    "(__TEXT,__text) external _f",
    "                 (__DATA,__data) weak external _f",
    "(common) (alignment 2^2) external _f",
    "0000000000000000 (undefined) external _f",
    "not nm's",
  ]) {
    const listed = read(`${line}\n0000000000000000 (__TEXT,__text) external _g`);
    assert.deepEqual(listed.records, [{ name: "g", type: "T" }], line);
    assert.equal(listed.unread.length, 1, line);
  }
  assert.deepEqual(read("0000000000000000 (__TEXT,__text) external __f\n0000000000000044 (__TEXT,__text) external other_pay\n0000000000000000 (__TEXT,__text) non-external ltmp0").records, [{ name: "_f", type: "T" }]);
});

test("readers: a COFF weak external reads by its one default, as ELF letters it, and one without a single readable default is unread", () => {
  const coff = (listing: string, prefix = "") => coffSymbols(listing, prefix);
  assert.deepEqual(coff("pay w\n.weak.pay.default.strong T 0\n"), { records: [{ name: "pay", type: "W" }, { name: ".weak.pay.default.strong", type: "T" }], unread: [] });
  for (const [kind, type] of [["T", "W"], ["t", "W"], ["D", "V"], ["d", "V"], ["R", "V"], ["r", "V"], ["B", "V"], ["b", "V"], ["A", "w"]] as const) {
    assert.deepEqual(coff(`f w\n.weak.f.default.g ${kind} 0\n`).records[0], { name: "f", type }, kind);
  }
  assert.deepEqual(coff("strong T 10\nhidden t 40\nneeded U\n").records, [{ name: "strong", type: "T" }, { name: "hidden", type: "t" }, { name: "needed", type: "U" }], "every other class is ELF's");
  assert.deepEqual(coff("pay W 0 0\n.weak.pay.default.strong T 0 0\nref W 0 0\n.weak.ref.default.strong A 0 0\n").records.filter(({ name }) => !name.startsWith(".")), [{ name: "pay", type: "W" }, { name: "ref", type: "w" }]);
  assert.deepEqual(coff("_pay w\n.weak._pay.default._strong T 0\n", "_").records, [{ name: "pay", type: "W" }]);
  for (const listing of ["f w\n", "f w\n.weak.f.default.g U\n", "f w\n.weak.f.default.g C 0\n", "f w\n.weak.f.a.g T 0\n.weak.f.b.g D 0\n",
    "f w\n.weak.f.default.g A 7\n", "f W 0 0\n.weak.f.default.g A 7 0\n", "f w\n.weak.f.a.g T 0\n.weak.f.b.g T 8\n", "f W 0 0\n", "f V 0 0\n"]) {
    const read = coff(listing);
    assert.deepEqual(read.records.filter(({ name }) => name === "f"), [], listing);
    assert.match(read.unread.join("\n"), /^f [wWV], a weak external whose default /m, listing);
  }
});

test("readers: an object's format is read from its own first bytes", () => {
  const header = (...bytes: number[]) => Uint8Array.from(bytes);
  assert.deepEqual(objectFormat(header(0x7f, 0x45, 0x4c, 0x46, 2, 1)), { machO: false, coff: false }, "ELF");
  assert.deepEqual(objectFormat(header(0xcf, 0xfa, 0xed, 0xfe, 12, 0)), { machO: true, coff: false }, "64-bit Mach-O");
  assert.deepEqual(objectFormat(header(0xce, 0xfa, 0xed, 0xfe, 7, 0)), { machO: true, coff: false }, "32-bit Mach-O");
  for (const [what, bytes] of [["x86-64 COFF", header(0x64, 0x86, 3, 0)], ["ARM64 COFF", header(0x64, 0xaa, 3, 0)], ["i386 COFF", header(0x4c, 0x01, 3, 0)]] as const) {
    assert.deepEqual(objectFormat(bytes), { machO: false, coff: true }, what);
  }
  assert.match(String(objectFormat(header(0x42, 0x43, 0xc0, 0xde))), /LLVM bitcode, as -flto makes/);
  for (const [what, bytes] of [["a universal Mach-O", header(0xca, 0xfe, 0xba, 0xbe)], ["nothing", header()]] as const) {
    assert.match(String(objectFormat(bytes)), /a format pdd-kit doesn't read/, what);
  }
});

test("readers: the build's prefix is read from a probe's listing: underscores only, before the one name nothing else spells", () => {
  const probe = "pdd_kit_probe_0123456789abcdef";
  assert.equal(probePrefix(`${probe} T 0 0\n`, probe), "");
  assert.equal(probePrefix(`_${probe} T 0 0\n`, probe), "_");
  assert.equal(probePrefix(`0000000000000000 (__TEXT,__text) external _${probe}\n0000000000000000 (__TEXT,__text) non-external ltmp0\n`, probe), "_");
  for (const listing of ["", "other T 0 0\n", `x${probe} T 0 0\n`, `_${probe} T 0 0\n__${probe} T 8 0\n`]) assert.equal(probePrefix(listing, probe), undefined, listing);
});

/** A seeded generator of 32-bit numbers, read from its high bits, so each run draws the same texts. */
function seeded(seed: number): (below: number) => number {
  let state = seed >>> 0;
  return below => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * below);
  };
}

/** How the regular expression the line grammar replaced read one line of `nm -P`, for the differential test below. */
function regexLine(line: string): { ok: boolean; name: string; letter: string; value: string; size: string } {
  const parsed = /^(\S+) (\S)(?: ([0-9a-fA-F]+)(?: ([0-9a-fA-F]+))?)? *$/.exec(line.trimStart());
  const documented = parsed !== null && "TDBRGSAWVCcUwvtdbrgsaiINnpu-?".includes(parsed[2]!) && parsed[2]!.length === 1;
  if (!documented || (parsed[3] === undefined && !"Uwv".includes(parsed[2]!))) return { ok: false, name: "", letter: "", value: "", size: "" };
  return { ok: true, name: parsed[1]!, letter: parsed[2]!, value: parsed[3] ?? "", size: parsed[4] ?? "" };
}

test("readers: the nm -P line grammar reads every line as the regular expression it replaced, astral characters and lone surrogates included", () => {
  // No tab or other blank but the space: the regular expression split a name at any, where nm splits at the space alone.
  const pieces = [" ", " ", "T", "U", "w", "W", "i", "Z", "?", "0", "7", "a", "f", "F", "g", "_", ".", "😀", "\ud800", "\udc00", "é", "TT"];
  const draw = seeded(0x6e6d);
  const pick = (from: readonly string[]) => from[draw(from.length)]!;
  const hex = () => Array.from({ length: 1 + draw(4) }, () => pick(["0", "9", "a", "f", "A", "F"])).join("");
  for (let n = 0; n < 5_000; n++) {
    const line = n % 2
      ? Array.from({ length: draw(14) }, () => pick(pieces)).join("")
      // A line shaped as nm prints one, then one piece changed.
      : (() => {
        const shaped = `${" ".repeat(draw(2))}${pick(["f", "_g", "a.b", "😀x"])} ${pick(["T", "U", "w", "W", "i", "t", "Z"])}${draw(3) ? ` ${hex()}${draw(2) ? ` ${hex()}` : ""}` : ""}${" ".repeat(draw(3))}`;
        const at = draw(shaped.length + 1);
        return draw(2) ? shaped : shaped.slice(0, at) + pick(pieces) + shaped.slice(at + draw(2));
      })();
    // The fields of a line that isn't read are the grammar's own, so only a line read is compared field by field.
    const read = readPosixLine(line);
    const expected = regexLine(line);
    assert.deepEqual(read.ok ? { ok: true, name: read.name, letter: read.letter, value: read.value, size: read.size } : { ok: false }, expected.ok ? expected : { ok: false }, JSON.stringify(line));
  }
  // Where the two differ on purpose: a tab is part of a name, as nm prints it, never where the name ends.
  assert.deepEqual(readPosixLine("f\tg T 0 0"), { ok: true, at: 0, name: "f\tg", letter: "T", value: "0", size: "0" });
  assert.equal(regexLine("f\tg T 0 0").ok, false);
});
