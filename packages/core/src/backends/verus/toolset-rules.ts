/**
 * The decisions the Verus tool set's build (scripts/tools/verus/pins.mjs) makes about what it fetches, kept apart from
 * the files it reads and hashes so that they are proved with LemmaScript: the Rust target triple and Verus bundle of
 * each platform, and, from the Rust channel manifest, each component archive the toolchain needs, with the SHA-256 the
 * manifest gives it, taken only from a manifest whose SHA-256 is the one the code pins. The pure functions below are
 * the specification; the lookups the build runs are loops over them.
 *
 * The manifest is read as the build read it before, a line at a time: a `[header]` line opens a section, a later one
 * with the same header replaces it, and a `key = "value"` or `key = true|false` line in a section sets the key, a later
 * one replacing it. The domain is the one manifest whose SHA-256 the code pins, which the rules read only once that
 * SHA-256 matches: ASCII lines, each ending in at most spaces, tabs and a carriage return. There the rules read each
 * line as the build's regular expressions did. `test/verus-toolset-rules-domain.test.ts` checks the rules against those
 * expressions on generated manifests.
 */

/** A value a manifest's section gives a key, when it gives one. */
export type Found = { found: boolean; value: string };

/** What the toolchain's archive of one component is: a URL and a SHA-256, and whether the manifest lists it. */
export type Archive = { status: string; url: string; sha256: string };

/**
 * The archives of the components the toolchain needs, in order, or why there are none: `hash` when the manifest isn't
 * the one the code pins, else `unavailable` or `unlisted` for the first component, `failed`, the manifest doesn't list.
 */
export type Toolchain = { status: string; failed: number; failedName: string; names: string[]; urls: string[]; hashes: string[] };

/** The Rust target triple of `platform`, one the Verus tool set builds for, or "" for any other. */
export function tripleOf(platform: string): string {
  // The triple rule names each platform's Rust target: x86_64 or aarch64, linux-gnu, apple-darwin or pc-windows-msvc, and no other platform has one
  //@ ensures platform === "linux-x64" ==> \result === "x86_64-unknown-linux-gnu"
  //@ ensures platform === "linux-arm64" ==> \result === "aarch64-unknown-linux-gnu"
  //@ ensures platform === "darwin-arm64" ==> \result === "aarch64-apple-darwin"
  //@ ensures platform === "darwin-x64" ==> \result === "x86_64-apple-darwin"
  //@ ensures platform === "win32-x64" ==> \result === "x86_64-pc-windows-msvc"
  //@ ensures platform === "win32-arm64" ==> \result === "aarch64-pc-windows-msvc"
  //@ ensures !(platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64") ==> \result === ""
  if (platform === "linux-x64") return "x86_64-unknown-linux-gnu";
  if (platform === "linux-arm64") return "aarch64-unknown-linux-gnu";
  if (platform === "darwin-arm64") return "aarch64-apple-darwin";
  if (platform === "darwin-x64") return "x86_64-apple-darwin";
  if (platform === "win32-x64") return "x86_64-pc-windows-msvc";
  if (platform === "win32-arm64") return "aarch64-pc-windows-msvc";
  return "";
}

/** The name Verus's release gives its bundle for `platform`, or "" for a platform it has none for. */
export function bundleOf(platform: string): string {
  // The bundle rule names Verus's release bundle of each platform the tool set builds for, and none for any other
  //@ ensures platform === "linux-x64" ==> \result === "x86-linux"
  //@ ensures platform === "linux-arm64" ==> \result === "arm64-linux"
  //@ ensures platform === "darwin-arm64" ==> \result === "arm64-macos"
  //@ ensures platform === "darwin-x64" ==> \result === "x86-macos"
  //@ ensures platform === "win32-x64" ==> \result === "x86-win"
  //@ ensures platform === "win32-arm64" ==> \result === "arm64-win"
  //@ ensures !(platform === "linux-x64" || platform === "linux-arm64" || platform === "darwin-arm64" || platform === "darwin-x64" || platform === "win32-x64" || platform === "win32-arm64") ==> \result === ""
  if (platform === "linux-x64") return "x86-linux";
  if (platform === "linux-arm64") return "arm64-linux";
  if (platform === "darwin-arm64") return "arm64-macos";
  if (platform === "darwin-x64") return "x86-macos";
  if (platform === "win32-x64") return "x86-win";
  if (platform === "win32-arm64") return "arm64-win";
  return "";
}

/** Whether `c`, one character, is white space a manifest line may end with: a space, a tab or a carriage return. */
//@ pure
export function isLineSpace(c: string): boolean {
  return c === " " || c === "\t" || c === "\r";
}

/** Where `line`'s first `n` characters end once the white space they end with is left out. */
//@ pure
export function trimmedEnd(line: string, n: number): number {
  //@ type n nat
  //@ type \result nat
  // Note: the bound the faithful-subset check reads, that the end of a line's text is a natural number.
  //@ ensures \result >= 0
  //@ decreases n
  if (n < 1) return 0;
  if (!isLineSpace(line.slice(n - 1, n))) return n;
  return trimmedEnd(line, n - 1);
}

/** The header of `line` when it is a `[header]` line, its header at least one character; "" for any other line. */
//@ pure
export function headerOf(line: string): string {
  // Note: a call is the function itself, which lookup's loop relies on.
  //@ ensures \result === headerOf(line)
  const stop = trimmedEnd(line, line.length);
  if (stop < 3 || line.slice(0, 1) !== "[" || line.slice(stop - 1, stop) !== "]") return "";
  return line.slice(1, stop - 1);
}

/** Whether `c`, one character, may be in a manifest key: a lowercase ASCII letter or `_`. */
//@ pure
export function isKeyChar(c: string): boolean {
  return c.length === 1 && (c >= "a" && c <= "z" || c === "_");
}

/** Where the run of key characters of `line` that starts at `i` ends. */
//@ pure
export function keyEnd(line: string, i: number): number {
  //@ type i nat
  //@ type \result nat
  // Note: the bound the faithful-subset check reads, that a key's end is a natural number.
  //@ ensures \result >= 0
  //@ decreases line.length - i
  if (i >= line.length) return i;
  if (!isKeyChar(line.slice(i, i + 1))) return i;
  return keyEnd(line, i + 1);
}

/** The key `line` sets when it is a `key = "value"` or `key = true|false` line; "" for any other line. */
//@ pure
export function keyOf(line: string): string {
  // Note: a call is the function itself, which lookup's loop relies on.
  //@ ensures \result === keyOf(line)
  const e = keyEnd(line, 0);
  const stop = trimmedEnd(line, line.length);
  if (e < 1 || line.slice(e, e + 3) !== " = ") return "";
  if (line.slice(e + 3, e + 4) === "\"" && stop >= e + 5 && line.slice(stop - 1, stop) === "\"") return line.slice(0, e);
  if (line.slice(e + 3, stop) === "true" || line.slice(e + 3, stop) === "false") return line.slice(0, e);
  return "";
}

/** The value `line` sets its key to, when keyOf takes it: the text between the quotes, or true or false. */
//@ pure
export function valueOf(line: string): string {
  // Note: a call is the function itself, which lookup's loop relies on.
  //@ ensures \result === valueOf(line)
  const key = keyOf(line);
  const e = key.length;
  const stop = trimmedEnd(line, line.length);
  if (line.slice(e + 3, e + 4) === "\"" && stop >= e + 5) return line.slice(e + 4, stop - 1);
  return line.slice(e + 3, stop);
}

/**
 * What `key` is set to, read from line `i` on, as the build's sections read it: `open` when the lines before were in a
 * `[header]` section, and `found` and `value` what that section, the last one so far, set `key` to.
 */
//@ pure
export function scanFrom(lines: string[], header: string, key: string, i: number, open: boolean, found: boolean, value: string): Found {
  //@ type i nat
  //@ decreases lines.length - i
  if (i >= lines.length) return { found: found, value: value };
  if (headerOf(lines[i]!) === header) return scanFrom(lines, header, key, i + 1, true, false, "");
  if (headerOf(lines[i]!) !== "") return scanFrom(lines, header, key, i + 1, false, found, value);
  if (open && keyOf(lines[i]!) === key && key !== "") return scanFrom(lines, header, key, i + 1, true, true, valueOf(lines[i]!));
  return scanFrom(lines, header, key, i + 1, open, found, value);
}

/**
 * The value of `key` in the manifest's `[header]` section: a header line opens a section, and a later one with the same
 * header replaces it; a line in it setting `key` sets it, and a later one replaces it; lines before any header set nothing,
 * and an empty key or header is never found.
 */
//@ pure
export function valueIn(lines: string[], header: string, key: string): Found {
  return scanFrom(lines, header, key, 0, false, false, "");
}

/** Whether every character of `s` from `i` on is a lowercase hexadecimal digit. */
//@ pure
export function hexFrom(s: string, i: number): boolean {
  //@ type i nat
  //@ decreases s.length - i
  if (i >= s.length) return true;
  const c = s.slice(i, i + 1);
  if (!(c >= "0" && c <= "9" || c >= "a" && c <= "f")) return false;
  return hexFrom(s, i + 1);
}

/** Whether `s` is a SHA-256 as the manifest writes one: 64 lowercase hexadecimal digits. */
//@ pure
export function isSha256(s: string): boolean {
  // Note: a call is the function itself, which archiveOf relies on.
  //@ ensures \result === isSha256(s)
  return s.length === 64 && hexFrom(s, 0);
}

/** The header of a component's section: `pkg.<name>.target.<target>`. */
//@ pure
export function sectionOf(name: string, target: string): string {
  return "pkg." + name + ".target." + target;
}

/** Whether the manifest's `section` says its component is available. */
//@ pure
export function availableIn(lines: string[], section: string): boolean {
  return valueIn(lines, section, "available").found && valueIn(lines, section, "available").value === "true";
}

/** The URL the manifest's `section` gives its archive: its xz_url when it gives one, else its url, else "". */
//@ pure
export function urlIn(lines: string[], section: string): string {
  if (valueIn(lines, section, "xz_url").found) return valueIn(lines, section, "xz_url").value;
  return valueIn(lines, section, "url").value;
}

/** The SHA-256 the manifest's `section` gives its archive: its xz_hash when it gives one, else its hash, else "". */
//@ pure
export function hashIn(lines: string[], section: string): string {
  if (valueIn(lines, section, "xz_hash").found) return valueIn(lines, section, "xz_hash").value;
  return valueIn(lines, section, "hash").value;
}

/** Whether the manifest lists `section`'s archive: available, with a URL and a SHA-256 of 64 hexadecimal digits. */
//@ pure
export function listedIn(lines: string[], section: string): boolean {
  return availableIn(lines, section) && urlIn(lines, section) !== "" && isSha256(hashIn(lines, section));
}

/** The name the manifest gives the component `name`: what its `[renames.<name>]` section renames it to, else `name`. */
//@ pure
export function renamedIn(lines: string[], name: string): string {
  if (valueIn(lines, "renames." + name, "to").found) return valueIn(lines, "renames." + name, "to").value;
  return name;
}

/** The component the toolchain needs `k`th: rustc, cargo, rust-std, rust-src, then rustfmt and clippy as renamed. */
//@ pure
export function needName(lines: string[], k: number): string {
  // Note: a call is the function itself, which toolchainArchives's loop relies on for its first four components.
  //@ ensures \result === needName(lines, k)
  if (k === 0) return "rustc";
  if (k === 1) return "cargo";
  if (k === 2) return "rust-std";
  if (k === 3) return "rust-src";
  if (k === 4) return renamedIn(lines, "rustfmt");
  return renamedIn(lines, "clippy");
}

/** The target the toolchain needs its `k`th component for: `"*"`, quoted as the manifest writes it, for rust-src, else `triple`. */
//@ pure
export function needTarget(triple: string, k: number): string {
  // Note: a call is the function itself, which toolchainArchives's loop relies on.
  //@ ensures \result === needTarget(triple, k)
  if (k === 3) return "\"*\"";
  return triple;
}

/** The value of `key` in the manifest's `[header]` section, found in one pass over its lines. */
export function lookup(lines: string[], header: string, key: string): Found {
  // The lookup rule gives a key the value the last [header] section's last line setting it gives, and none when no such section or line is there
  //@ ensures \result.found === valueIn(lines, header, key).found
  //@ ensures \result.value === valueIn(lines, header, key).value
  //@ type i nat
  let open = false;
  let found = false;
  let value = "";
  let i = 0;
  while (i < lines.length) {
    //@ invariant i <= lines.length
    //@ invariant scanFrom(lines, header, key, i, open, found, value).found === valueIn(lines, header, key).found
    //@ invariant scanFrom(lines, header, key, i, open, found, value).value === valueIn(lines, header, key).value
    //@ decreases lines.length - i
    const title = headerOf(lines[i]!);
    if (title === header) {
      open = true;
      found = false;
      value = "";
    } else if (title !== "") {
      open = false;
    } else if (open && keyOf(lines[i]!) === key && key !== "") {
      found = true;
      value = valueOf(lines[i]!);
    }
    i = i + 1;
  }
  return { found: found, value: value };
}

/** The name the manifest gives the component `name`, found with lookup. */
export function renamed(lines: string[], name: string): string {
  // The rename rule takes a component by the name its renames section gives it, and by its own name when there is none
  //@ ensures \result === renamedIn(lines, name)
  const newName = lookup(lines, "renames." + name, "to");
  if (newName.found) return newName.value;
  return name;
}

/** The archive the manifest lists for the component `name` on `target`, found with lookup. */
export function archiveOf(lines: string[], name: string, target: string): Archive {
  // The archive rule takes a component's archive only from its pkg section when that says available = true and gives a URL and a SHA-256 of 64 hex digits, the xz ones first
  //@ ensures \result.status === "unavailable" || \result.status === "unlisted" || \result.status === "listed"
  //@ ensures \result.status === "unavailable" <==> !availableIn(lines, sectionOf(name, target))
  //@ ensures \result.status === "listed" <==> listedIn(lines, sectionOf(name, target))
  //@ ensures \result.status === "listed" ==> \result.url === urlIn(lines, sectionOf(name, target)) && \result.sha256 === hashIn(lines, sectionOf(name, target))
  const section = "pkg." + name + ".target." + target;
  const available = lookup(lines, section, "available");
  if (!(available.found && available.value === "true")) return { status: "unavailable", url: "", sha256: "" };
  const xzUrl = lookup(lines, section, "xz_url");
  const plainUrl = lookup(lines, section, "url");
  const xzHash = lookup(lines, section, "xz_hash");
  const plainHash = lookup(lines, section, "hash");
  const url = xzUrl.found ? xzUrl.value : plainUrl.value;
  const sha256 = xzHash.found ? xzHash.value : plainHash.value;
  if (url === "" || !isSha256(sha256)) return { status: "unlisted", url: "", sha256: "" };
  return { status: "listed", url: url, sha256: sha256 };
}

/** The name of the component the toolchain needs `k`th, as needName names it, the renamed ones found with lookup. */
export function componentName(lines: string[], k: number): string {
  // Note: needName run: rustfmt and clippy by the names the manifest renames them to, found in a pass over its lines.
  //@ ensures \result === needName(lines, k)
  if (k === 4) return renamed(lines, "rustfmt");
  if (k === 5) return renamed(lines, "clippy");
  return needName(lines, k);
}

/**
 * Each component archive the toolchain for `triple` needs, from a manifest of `lines` whose SHA-256 is `found`, the
 * code pinning `pinned`: none from a manifest whose SHA-256 isn't the pin, and from the pinned one each in order until
 * the first the manifest doesn't list.
 */
export function toolchainArchives(lines: string[], found: string, pinned: string, triple: string): Toolchain {
  // The toolchain rule reads a manifest only when its SHA-256 is the pinned one, then takes each of the six components the toolchain needs with the SHA-256 it gives, or names the first it doesn't list
  //@ ensures \result.status === "hash" || \result.status === "listed" || \result.status === "unavailable" || \result.status === "unlisted"
  //@ ensures \result.failed >= 0
  //@ ensures (\result.status === "hash") <==> found !== pinned
  //@ ensures found !== pinned ==> \result.names.length === 0 && \result.urls.length === 0 && \result.hashes.length === 0
  //@ ensures found === pinned ==> ((\result.status === "listed") <==> forall(j: nat, j < 6 ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j)))))
  //@ ensures \result.status === "listed" ==> \result.names.length === 6 && \result.urls.length === 6 && \result.hashes.length === 6 && forall(j: nat, j < 6 ==> \result.names[j] === needName(lines, j) && \result.urls[j] === urlIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))) && \result.hashes[j] === hashIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
  //@ ensures (\result.status === "unavailable" || \result.status === "unlisted") ==> \result.failed < 6 && !listedIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed))) && forall(j: nat, j < \result.failed ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
  //@ ensures \result.status === "unavailable" ==> \result.failed < 6 && !availableIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed)))
  //@ ensures \result.status === "unlisted" ==> \result.failed < 6 && availableIn(lines, sectionOf(needName(lines, \result.failed), needTarget(triple, \result.failed)))
  //@ ensures (\result.status === "unavailable" || \result.status === "unlisted") ==> \result.failedName === needName(lines, \result.failed)
  //@ type k nat
  if (found !== pinned) return { status: "hash", failed: 0, failedName: "", names: [], urls: [], hashes: [] };
  const names: string[] = [];
  const urls: string[] = [];
  const hashes: string[] = [];
  let status = "listed";
  let failed = 0;
  let failedName = "";
  let k = 0;
  while (k < 6 && status === "listed") {
    //@ invariant k <= 6
    //@ invariant status === "listed" || status === "unavailable" || status === "unlisted"
    //@ invariant failed >= 0
    //@ invariant status !== "listed" ==> failed < k
    //@ invariant status === "listed" ==> names.length === k && urls.length === k && hashes.length === k && forall(j: nat, j < k ==> names[j] === needName(lines, j) && urls[j] === urlIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))) && hashes[j] === hashIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
    //@ invariant status === "listed" ==> forall(j: nat, j < k ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
    //@ invariant status !== "listed" ==> failed < 6 && !listedIn(lines, sectionOf(needName(lines, failed), needTarget(triple, failed))) && forall(j: nat, j < failed ==> listedIn(lines, sectionOf(needName(lines, j), needTarget(triple, j))))
    //@ invariant status === "unavailable" ==> !availableIn(lines, sectionOf(needName(lines, failed), needTarget(triple, failed)))
    //@ invariant status === "unlisted" ==> availableIn(lines, sectionOf(needName(lines, failed), needTarget(triple, failed)))
    //@ invariant status !== "listed" ==> failedName === needName(lines, failed)
    //@ decreases 6 - k
    const name = componentName(lines, k);
    const archive = archiveOf(lines, name, needTarget(triple, k));
    if (archive.status === "listed") {
      names.push(name);
      urls.push(archive.url);
      hashes.push(archive.sha256);
      k = k + 1;
    } else {
      status = archive.status;
      failed = k;
      failedName = name;
      k = k + 1;
    }
  }
  return { status: status, failed: failed, failedName: failedName, names: names, urls: urls, hashes: hashes };
}

// The spot functions: exact answers, each proved from the rules' contracts alone, and each run by toolset-rules.test.ts,
// which holds their refuted twins. They sit here, beside the pure functions the contracts name, so the contracts never
// have to be carried into another module. Each holds the rules' answers in a `let`, which lsc translates as a step of a
// method, so its proof sees each rule only through the rule's contract, never its body.

// pdd_spot: each platform's Rust triple, and none for a platform the tool set doesn't build for.
//@ ensures \result.length === 7
//@ ensures \result[0] === "x86_64-unknown-linux-gnu"
//@ ensures \result[1] === "aarch64-unknown-linux-gnu"
//@ ensures \result[2] === "aarch64-apple-darwin"
//@ ensures \result[3] === "x86_64-apple-darwin"
//@ ensures \result[4] === "x86_64-pc-windows-msvc"
//@ ensures \result[5] === "aarch64-pc-windows-msvc"
//@ ensures \result[6] === ""
export function spotTriples(): string[] {
  let triples = [tripleOf("linux-x64"), tripleOf("linux-arm64"), tripleOf("darwin-arm64"), tripleOf("darwin-x64"), tripleOf("win32-x64"), tripleOf("win32-arm64"), tripleOf("linux-x64-musl")];
  return triples;
}

// pdd_spot: each platform's Verus bundle, and none for a platform the tool set doesn't build for.
//@ ensures \result.length === 7
//@ ensures \result[0] === "x86-linux"
//@ ensures \result[1] === "arm64-linux"
//@ ensures \result[2] === "arm64-macos"
//@ ensures \result[3] === "x86-macos"
//@ ensures \result[4] === "x86-win"
//@ ensures \result[5] === "arm64-win"
//@ ensures \result[6] === ""
export function spotBundles(): string[] {
  let bundles = [bundleOf("linux-x64"), bundleOf("linux-arm64"), bundleOf("darwin-arm64"), bundleOf("darwin-x64"), bundleOf("win32-x64"), bundleOf("win32-arm64"), bundleOf("linux-arm64-musl")];
  return bundles;
}

// pdd_spot: a key's value comes from the last section with its header, from the last line there setting it.
//@ ensures \result.length === 4
//@ ensures \result[0].found === true
//@ ensures \result[0].value === "third"
//@ ensures \result[1].found === false
//@ ensures \result[2].found === false
//@ ensures \result[3].found === true
//@ ensures \result[3].value === "true"
export function spotLookups(): Found[] {
  const lines = ["[pkg.a]", "url = \"first\"", "[pkg.b]", "url = \"b\"", "[pkg.a] ", "url = \"second\"", "url = \"third\"\r", "x = 1", "available = true"];
  let found = [lookup(lines, "pkg.a", "url"), lookup(lines, "pkg.b", "available"), lookup(lines, "pkg.c", "url"), lookup(lines, "pkg.a", "available")];
  return found;
}

// pdd_spot: a component is taken by the name its renames section gives it, never by a to = line of another section.
//@ ensures \result.length === 2
//@ ensures \result[0] === "rustfmt-preview"
//@ ensures \result[1] === "clippy"
export function spotRenames(): string[] {
  const lines = ["[renames.rustfmt]", "to = \"rustfmt-preview\"", "[pkg.clippy.target.t]", "to = \"x\""];
  let names = [renamed(lines, "rustfmt"), renamed(lines, "clippy")];
  return names;
}

// pdd_spot: an archive is the xz one when the section gives it, the plain one else, and none unless available.
//@ ensures \result.length === 3
//@ ensures \result[0].status === "listed"
//@ ensures \result[0].url === "u.xz"
//@ ensures \result[0].sha256 === "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
//@ ensures \result[1].status === "unavailable"
//@ ensures \result[2].status === "unlisted"
export function spotArchives(): Archive[] {
  const lines = ["[pkg.rustc.target.t]", "available = true", "url = \"u\"", "hash = \"h\"", "xz_url = \"u.xz\"", "xz_hash = \"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef\"", "[pkg.cargo.target.t]", "available = false", "url = \"c\"", "[pkg.rust-std.target.t]", "available = true", "url = \"s\"", "hash = \"not hex\""];
  let archives = [archiveOf(lines, "rustc", "t"), archiveOf(lines, "cargo", "t"), archiveOf(lines, "rust-std", "t")];
  return archives;
}

// pdd_spot: a manifest whose SHA-256 isn't the pinned one gives no archive, whatever it lists.
//@ ensures \result.status === "hash"
//@ ensures \result.names.length === 0
export function spotUnpinnedManifest(): Toolchain {
  const lines = ["[pkg.rustc.target.t]", "available = true"];
  let toolchain = toolchainArchives(lines, "aa", "bb", "t");
  return toolchain;
}

// pdd_spot: the first component the pinned manifest doesn't list is the one named.
//@ ensures \result.status === "unavailable"
//@ ensures \result.failed === 0
//@ ensures \result.failedName === "rustc"
export function spotFirstMissing(): Toolchain {
  const lines = ["[pkg.cargo.target.t]", "available = true"];
  let toolchain = toolchainArchives(lines, "aa", "aa", "t");
  return toolchain;
}
