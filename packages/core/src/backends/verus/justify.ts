/**
 * Whether every assumption a crate's proofs rest on carries its reason where it is written: a `// TRUSTED: <why>` comment
 * in the comments and attributes directly above it, the way Rust's `// SAFETY:` comment sits above an `unsafe` block.
 * The assumptions are what Verus's own log shows it trusting, each where Verus or rustc places it: a trait impl Verus
 * ignores and verified code reaches is placed by rustc (`--log impl-names`), at the impl, or at the derive or macro that
 * wrote it; a `Drop` impl Verus ignores on a type verified code can hold is found by the type's name; and each
 * `external_trait_specification`, each attribute the build alone applies, and each build script is read from the source.
 * Each trusted item has a TRUSTED line of its own, and a TRUSTED comment that sits on none of them is a mistake too.
 */
import { existsSync, realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import { attributes, closingBracket, lineOf, maskRust, verusBlocks, wordEndingAt, type RustComment } from "./rusttext.ts";
import type { TrustItem } from "./trust.ts";
import { friendlyName, type VirPathText } from "./vir.ts";

/**
 * One source file, read once: its text, its code with comments and literals masked, its comments, where `verus!` is,
 * and the lines that hold nothing but attributes (a line with an attribute and code after it, `#[a] fn f() {}`, isn't one).
 */
export type Source = { path: string; text: string; code: string; comments: RustComment[]; verus: { start: number; end: number }[]; attributeOnly: ReadonlySet<number> };

export async function readSource(path: string): Promise<Source> {
  const text = await readFile(path, "utf8");
  const { code, comments } = maskRust(text);
  const covered = new Uint8Array(code.length);
  for (const attribute of attributes(code)) covered.fill(1, attribute.start, attribute.end);
  const attributeOnly = new Set<number>();
  let start = 0;
  code.split("\n").forEach((line, index) => {
    let any = false;
    let other = false;
    for (let at = 0; at < line.length; at++) {
      if (covered[start + at]) any = true;
      else if (!/\s/.test(line[at]!)) other = true;
    }
    if (any && !other) attributeOnly.add(index + 1);
    start += line.length + 1;
  });
  return { path, text, code, comments, verus: verusBlocks(code), attributeOnly };
}

/**
 * A place a trusted item is written: the line of the item, the first line of the comments and attributes directly above
 * it, a name its TRUSTED comment must mention, when it must, and `item`, what it is, so that two trusted items that share
 * a line are told apart: each needs a TRUSTED line of its own.
 */
export type Site = { label: string; source: Source; line: number; top: number; item: string; names?: readonly string[]; tags?: readonly string[]; always?: boolean };

/** A TRUSTED comment: `// TRUSTED: <why>`, or `// TRUSTED(<trait>): <why>` for one of several impls written at one place. */
const trustedComment = /^\/\/\s*TRUSTED(?:\([^)]*\))?:\s*\S/;

/** The trait a `// TRUSTED(<trait>): …` comment names, spaces and a leading `::` left out, or none for a plain one. */
const trustedTag = (comment: RustComment) => /^\/\/\s*TRUSTED\(([^)]*)\):/.exec(comment.text.trim())?.[1]!.replace(/\s+/g, "").replace(/^::/, "");

/** Whether line `at` of `source` holds comments only, or attributes only. */
const aboveCode = (source: Source, at: number) => source.attributeOnly.has(at) || (source.code.split("\n")[at - 1]?.trim() === "" && source.text.split("\n")[at - 1]?.trim() !== "");

/** The first line of the block of comment and attribute lines directly above `line`; a blank line or code ends it. */
export function blockTop(source: Source, line: number): number {
  let top = line;
  for (let at = line - 1; at >= 1 && aboveCode(source, at); at--) top = at;
  return top;
}

/** The line of the item a place inside its attributes or comments belongs to: a derive's own place is the type it is on. */
export function itemLine(source: Source, line: number): number {
  const last = source.text.split("\n").length;
  let at = line;
  while (at < last && aboveCode(source, at)) at++;
  return at;
}

/** The TRUSTED comments of `source` between lines `top` and `line`, inclusive. */
const trustedBetween = (source: Source, top: number, line: number) => source.comments.filter(comment => comment.lineComment && comment.line >= top && comment.line <= line && trustedComment.test(comment.text.trim()));

const inVerus = (source: Source, at: number) => source.verus.some(block => block.start <= at && at < block.end);

/** The line each offset of `code` is on, found by a binary search over where its lines start. */
function lineStarts(code: string): (offset: number) => number {
  const starts = [0];
  for (let at = code.indexOf("\n"); at >= 0; at = code.indexOf("\n", at + 1)) starts.push(at + 1);
  return offset => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
}

/** The last path segment of a trait or type written in source, generics left out: `core::cmp::PartialEq<Q>` is `PartialEq`. */
const lastSegment = (path: string) => path.replace(/<[^]*$/, "").trim().split("::").at(-1)!.trim();

const externalAttribute = /^\s*verifier\s*(?:::\s*external|\(\s*external\s*\))\s*$/;

/** The stretches of `source` Verus skips inside `verus!`: each item marked `#[verifier::external]`, a module's whole body included. */
function externalRegions(source: Source): { start: number; end: number }[] {
  const regions: { start: number; end: number }[] = [];
  for (const attribute of attributes(source.code)) {
    if (!externalAttribute.test(attribute.inner)) continue;
    const start = pastAttributes(source.code, attribute.end);
    let end = start;
    let depth = 0;
    for (; end < source.code.length; end++) {
      const char = source.code[end];
      if (char === "(" || char === "[" || char === "<") depth++;
      else if (char === ")" || char === "]" || char === ">") depth--;
      else if (char === ";" && depth <= 0) { end++; break; }
      else if (char === "{") { end = closingBracket(source.code, end); break; }
    }
    regions.push({ start: attribute.start, end });
  }
  return regions;
}

/** The names `source` imports a trait or anything else under: `use core::ops::Drop as Gone;` makes `Gone` mean `Drop`. */
function importAliases(source: Source): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const statement of source.code.matchAll(/\buse\b([^;]*);/g)) {
    for (const rename of statement[1]!.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s+as\s+([A-Za-z_][A-Za-z0-9_]*)/g)) aliases.set(rename[2]!, rename[1]!);
  }
  return aliases;
}

/**
 * Each impl header of `source` that implements a trait: where it is, the trait's last segment (an alias `use` makes is
 * read back to the trait's own name), the self type, and whether Verus skips it: outside `verus!`, or inside an item
 * marked `#[verifier::external]`, such as a whole module.
 */
export function traitImpls(source: Source): { at: number; line: number; trait: string; self: string; outside: boolean }[] {
  const found: { at: number; line: number; trait: string; self: string; outside: boolean }[] = [];
  const regions = externalRegions(source);
  const aliases = importAliases(source);
  const code = source.code;
  const lines = lineStarts(code);
  for (const match of code.matchAll(/\bimpl\b/g)) {
    // What comes before it, read backwards: nothing, a `;`, a brace, an attribute's `]`, or `unsafe` or `default`.
    let back = match.index! - 1;
    while (back >= 0 && /\s/.test(code[back]!)) back--;
    const word = wordEndingAt(code, back);
    if (!(back < 0 || ";{}]".includes(code[back]!) || word === "unsafe" || word === "default")) continue;
    let at = match.index! + 4;
    while (/\s/.test(source.code[at] ?? "")) at++;
    if (source.code[at] === "<") {
      let depth = 0;
      for (; at < source.code.length; at++) {
        if (source.code[at] === "<") depth++;
        else if (source.code[at] === ">" && --depth === 0) { at++; break; }
      }
    }
    let end = at;
    while (end < code.length && code[end] !== "{" && code[end] !== ";") end++;
    const header = code.slice(at, end);
    const split = /^(.*?)\bfor\b(.*)$/s.exec(header);
    if (!split) continue;
    const line = lines(match.index!);
    const external = regions.some(region => region.start <= match.index! && match.index! < region.end);
    const written = lastSegment(split[1]!.replace(/^\s*!/, ""));
    const where = /\bwhere\b/.exec(split[2]!);
    found.push({ at: match.index!, line, trait: aliases.get(written) ?? written, self: (where === null ? split[2]! : split[2]!.slice(0, where.index)).trim(), outside: !inVerus(source, match.index!) || external });
  }
  return found;
}

/** Where the item after offset `at` of `code` starts: past the whitespace and the outer attributes before it, each read to its closing bracket. */
export function pastAttributes(code: string, at: number): number {
  for (;;) {
    while (at < code.length && /\s/.test(code[at]!)) at++;
    const outer = /^#\s*\[/.exec(code.slice(at, at + 64));
    if (!outer) return at;
    at = closingBracket(code, at + outer[0].length - 1);
  }
}

/**
 * rustc's own attributes that can drop the item or a statement (`cfg`, `test`), give a module another file (`path`), or
 * change what the item links as or how it is laid out: one the build alone applied would make what ships differ from
 * what Verus checked in a way no framework's macro needs, so none is taken on trust as a build-only attribute.
 */
const builtinAttributes: ReadonlySet<string> = new Set([
  "cfg", "cfg_attr", "path", "test", "bench", "ignore", "should_panic", "automatically_derived", "macro_export", "proc_macro",
  "proc_macro_derive", "proc_macro_attribute", "export_name", "link_section", "no_mangle", "used", "link", "link_name", "link_ordinal",
  "repr", "target_feature", "global_allocator", "panic_handler", "instruction_set", "naked", "unsafe",
]);

/** A `#[cfg_attr(not(verus_keep_ghost), <attribute>)]` inside `verus!`; `refused` says why it can't be taken on trust. */
export type BuildOnlyAttribute = { start: number; end: number; attribute: string; names: string[]; item: string; line: number; refused?: string };

/**
 * Each `#[cfg_attr(not(verus_keep_ghost), <attribute>)]` of `source` inside `verus!`: an attribute the build applies and
 * Verus never sees, such as a UI framework's `component` macro, which rewrites the item in the shipped build only. One
 * on an item (a function, a type, a module, a static or a const), naming one attribute that isn't rustc's own, may be
 * taken on trust; any other is `refused`: one that names several, one of rustc's own attributes, or one on a statement
 * or an expression. One outside `verus!` is never one of these, so it stays a difference between the two expansions.
 * `names` are what the item's TRUSTED comment must mention: the attribute path's last segment, or for a `derive`, each
 * trait it derives (`derive(Deserialize)` is `Deserialize`).
 */
export function buildOnlyAttributes(source: Source): BuildOnlyAttribute[] {
  const found: BuildOnlyAttribute[] = [];
  for (const attribute of attributes(source.code)) {
    if (source.code[attribute.start + 1] === "!" || !inVerus(source, attribute.start)) continue;
    const listed = /^\s*cfg_attr\s*\(\s*not\s*\(\s*verus_keep_ghost\s*\)\s*,([^]*)\)\s*$/.exec(attribute.inner);
    if (!listed) continue;
    const payload = listed[1]!.trim();
    let depth = 0;
    let comma = false;
    for (const char of payload) {
      if ("([{".includes(char)) depth++;
      else if (")]}".includes(char)) depth--;
      else if (char === "," && depth === 0) comma = true;
    }
    // A built-in attribute or derive written by its prelude path, `::core::prelude::v1::test`, is the same one.
    const path = /^((?:::)?[A-Za-z_][A-Za-z0-9_]*(?:\s*::\s*[A-Za-z_][A-Za-z0-9_]*)*)/.exec(payload)?.[1]?.replace(/\s+/g, "").replace(/^(?:::)?(?:core|std)::prelude::(?:v1|rust_\d+)::/, "");
    const start = pastAttributes(source.code, attribute.end);
    const item = /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|extern\s+"[^"]*")\s+)*(?:fn|struct|enum|union|trait|type|mod|static|const)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(source.code.slice(start));
    const refused = comma || !payload || path === undefined ? "it names more than one attribute, or none"
      : !path.includes("::") && builtinAttributes.has(path) ? `#[${path}] is rustc's own attribute, not a framework's macro`
      : item === null ? "it isn't on an item (a function, a type, a module, a static or a const), so it could change a statement or an expression"
      : undefined;
    const derived = path === "derive" ? /\(([^]*)\)$/.exec(payload)?.[1]?.split(",").map(lastSegment).filter(Boolean) : undefined;
    const names = derived?.length ? derived : [path === undefined ? "?" : lastSegment(path)];
    found.push({ start: attribute.start, end: attribute.end, attribute: payload.replace(/\s+/g, " "), names, item: item?.[1] ?? "?", line: lineOf(source.code, item ? start + item[0].length - item[1]!.length : attribute.end), ...refused === undefined ? {} : { refused } });
  }
  return found;
}

const mentions = (text: string, name: string) => new RegExp(`(?<![A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9_])`).test(text);

/** The build-only attributes of `sources` that aren't refused and whose item carries a TRUSTED comment naming the attribute: the ones the account takes on trust, and the expansions may differ by. */
export function listedBuildOnlyAttributes(sources: readonly Source[]): ({ source: Source } & BuildOnlyAttribute)[] {
  return sources.flatMap(source => buildOnlyAttributes(source)
    .filter(found => found.refused === undefined && trustedBetween(source, blockTop(source, found.line), found.line).some(comment => found.names.every(name => mentions(comment.text, name))))
    .map(found => ({ source, ...found })));
}

/**
 * Each `#[cfg(not(verus_keep_ghost))] mod <name>` of `source`: a module only the build compiles, such as glue a pinned
 * Verus can't compile. Verified code can't reach it; the expansions check that it stays out of every name and trait
 * verified code uses, and its TRUSTED comment lists it as unverified code.
 */
export function buildOnlyModules(source: Source): { name: string; line: number }[] {
  const found: { name: string; line: number }[] = [];
  for (const attribute of attributes(source.code)) {
    if (source.code[attribute.start + 1] === "!" || !/^\s*cfg\s*\(\s*not\s*\(\s*verus_keep_ghost\s*\)\s*\)\s*$/.test(attribute.inner)) continue;
    const start = pastAttributes(source.code, attribute.end);
    const item = /^(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)\s*[;{]/.exec(source.code.slice(start));
    if (item) found.push({ name: item[1]!, line: lineOf(source.code, start + item[0].indexOf(item[1]!, 3)) });
  }
  return found;
}

/** The build-only modules of `sources` whose declaration carries a TRUSTED comment, by name, with how many of each. */
export function listedBuildOnlyModules(sources: readonly Source[]): Map<string, number> {
  const names = new Map<string, number>();
  for (const source of sources) {
    for (const found of buildOnlyModules(source)) {
      if (trustedBetween(source, blockTop(source, found.line), found.line).length) names.set(found.name, (names.get(found.name) ?? 0) + 1);
    }
  }
  return names;
}

/** An attribute that links or installs an item by other means than its name, in masked code; global, to count them. */
export const linkingAttributePattern = /#\s*\[\s*(?:unsafe\s*\(\s*)?(?:no_mangle|export_name|link_section|global_allocator|panic_handler|used)\b/g;

/**
 * Each attribute of `source` that links or installs its item by other means than its name (`#[no_mangle]`,
 * `#[export_name]`, `#[link_section]`, `#[global_allocator]`, `#[panic_handler]`, `#[used]`): it can change what verified
 * code does at link or run time, so it is trust. `line` is the line of its item.
 */
export function linkingAttributes(source: Source): { name: string; line: number }[] {
  return attributes(source.code).flatMap(attribute => {
    const name = /^\s*(?:unsafe\s*\(\s*)?(no_mangle|export_name|link_section|global_allocator|panic_handler|used)\b/.exec(attribute.inner)?.[1];
    return name === undefined || source.code[attribute.start + 1] === "!" ? [] : [{ name, line: itemLine(source, lineOf(source.code, attribute.start)) }];
  });
}

/** How many of the linking attributes of `source` carry a TRUSTED comment. */
export const listedLinkingAttributes = (source: Source) => linkingAttributes(source).filter(found => trustedBetween(source, blockTop(source, found.line), found.line).length).length;

/** The folders whose files are never a project's own source: build output, version control, and installed packages. */
const notSource = new Set(["target", ".git", "node_modules", ".lake"]);

/**
 * Where `path` really is, named as its file system names it: every link followed, and each name as its folder holds it,
 * so every spelling of one file (in another case where names compare without case, or by Windows' 8.3 short name) gives
 * the same path; Node's realpathSync keeps the spelling it was given. Where the system's own lookup fails, Node's is
 * used, and a path neither resolves throws. It is contained.ts's realPathAsStored again, since the trust gate's Verus
 * part carries only the Verus modules.
 */
export function realPathAsStored(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return realpathSync(path);
  }
}

/**
 * The file in the project at `root` that a source file Verus or rustc names resolves to, tried beside the crate and
 * each folder above it up to `root`; or undefined, when it isn't there or isn't the project's own source: a path that
 * leads outside `root` (absolute, `..`, or through a symbolic link), or into build output, such as a build script's
 * OUT_DIR, or another folder `notSource` names.
 */
export function resolveFile(file: string, crate: string, root: string): string | undefined {
  if (!file) return undefined;
  // Each named as the file system stores it, so a spelling of the project's own file in another case, or by its 8.3
  // short name, is still inside it.
  const real = (path: string) => {
    try {
      return realPathAsStored(path);
    } catch {
      return undefined;
    }
  };
  const base = real(root) ?? resolve(root);
  const targets = [process.env.CARGO_TARGET_DIR].filter((dir): dir is string => !!dir).map(dir => real(dir) ?? resolve(dir));
  const own = (path: string) => {
    const at = real(path);
    if (at === undefined || !(at === base || at.startsWith(`${base}${sep}`))) return undefined;
    if (targets.some(dir => at === dir || at.startsWith(`${dir}${sep}`))) return undefined;
    return relative(base, at).split(sep).some(segment => notSource.has(segment)) ? undefined : path;
  };
  if (isAbsolute(file)) return existsSync(file) ? own(file) : undefined;
  for (let at = resolve(crate); ; at = resolve(at, "..")) {
    const candidate = join(at, file);
    if (existsSync(candidate)) return own(candidate);
    if (at === resolve(root) || at === resolve(at, "..")) return undefined;
  }
}

export type Justification = { lines: string[]; missing: number; stray: number; elsewhere: number };

/** The first line of `source` that holds code, which a file's leading comments sit above. */
const firstCodeLine = (source: Source) => {
  const at = source.code.search(/\S/);
  return at < 0 ? 1 : lineOf(source.code, at);
};

/**
 * Each trusted item of `items` at its own place in `sources`, with the TRUSTED comment found there, or the word MISSING;
 * then each TRUSTED comment that sits on none of them as STRAY. The places are: where Verus's log places an item; where
 * rustc places a trait impl Verus ignores and verified code reaches (the impl, or the derive or macro that wrote it); each
 * `impl Drop` outside `verus!` for a type verified code can hold whose Drop Verus ignores, found by the type's name; each
 * `external_trait_specification`; each attribute the build alone applies; each module only the build compiles; each
 * attribute that links or installs an item by other means than its name; and each build script of `buildScripts`.
 * Each trusted item has a TRUSTED line of its own: items written on one line (two functions, or a function and an impl)
 * need one each, so a comment never covers two of them; the impls one derive or one macro writes are one item.
 * An assumption (`assume`, `admit`, `assume_termination`) fails whatever comment it has; so do an item whose place
 * isn't in a source read here (outside the project, in build output, or unreadable), a refused build-only attribute,
 * and a `#[automatically_derived]` written by hand, which Verus reads as a derive's own impl. With `files`, only what is
 * in those files fails, those and the build scripts aside; the rest is printed as another plan's. Without every log read
 * (`logsRead` false), what a TRUSTED comment sits on is unknown: one that sits on none of the items read is printed as
 * UNJUDGED, never as STRAY, and the account fails for the missing log instead.
 */
/**
 * The places of the trait impls read from what the build compiles (see account.ts): a site for each impl that needs its
 * TRUSTED comment, with what it is (`item`, one per impl) and the ways a `// TRUSTED(<trait>): …` comment may name its
 * trait (`tags`); a MISSING line for each that can't carry one; and the types whose `drop` items they answer. Verus's
 * own trait-impl items are placed by these, never by a name the sources happen to share.
 */
export type ResolvedPlaces = { sites: { label: string; source: Source; line: number; item: string; tags: readonly string[] }[]; missing: string[]; drops: ReadonlySet<VirPathText> };

export function justify(items: readonly TrustItem[], sources: readonly Source[], crate: string, root: string, files?: ReadonlySet<string>, buildScripts: readonly string[] = [], resolved?: ResolvedPlaces, logsRead = true): Justification {
  const byPath = new Map(sources.map(source => [source.path, source]));
  const sites: Site[] = [];
  const lines: string[] = [];
  let missing = 0;
  const claimedByAssumptions = new Set<RustComment>();
  const add = (site: Omit<Site, "top">) => {
    if (!sites.some(other => other.source === site.source && other.line === site.line && other.label === site.label && other.item === site.item)) sites.push({ ...site, top: blockTop(site.source, site.line) });
  };
  const where = (source: Source, line: number) => `${relative(crate, source.path).split(sep).join("/")}:${line}`;
  for (const item of items) {
    if (item.ignored) continue;
    // A trait impl Verus lists is placed by the impl the build compiles (account.ts), never by a name.
    if (item.trait !== undefined && item.id === "external") continue;
    if (item.id === "drop") {
      if (!resolved?.drops.has(item.path)) {
        missing++;
        lines.push(`MISSING    drop ${friendlyName(item.path)}  (rustc finds a Drop impl for it that Verus ignores, and which impl the build compiles for it is unknown, so it can't be placed)`);
      }
      continue;
    }
    const path = resolveFile(item.file, crate, root);
    const source = path === undefined ? undefined : byPath.get(path);
    if (item.assumption) {
      missing++;
      if (source !== undefined) for (const comment of trustedBetween(source, blockTop(source, item.line), item.line)) claimedByAssumptions.add(comment);
      lines.push(`ASSUMPTION ${item.id} ${friendlyName(item.path)}  ${source === undefined ? `${item.file}:${item.line}` : where(source, item.line)}  (an assume, an admit or an assume_termination is never trusted, whatever comment it has: prove it instead)`);
      continue;
    }
    if (source === undefined) {
      missing++;
      lines.push(`MISSING    ${item.id} ${friendlyName(item.path)}  ${item.file ? `${item.file}:${item.line}` : "(no source location)"}  (${item.trait !== undefined && !item.file ? "Verus's impl names don't place this impl" : "it is placed outside this project's own sources, in build output, or in a file that can't be read"}, so its TRUSTED comment can't be checked)`);
      continue;
    }
    add({ label: `${item.id} ${friendlyName(item.path)}`, source, line: item.line, item: item.path });
  }
  for (const source of sources) {
    for (const attribute of attributes(source.code)) {
      if (/^\s*automatically_derived\s*$/.test(attribute.inner)) {
        missing++;
        lines.push(`HAND-WRITTEN #[automatically_derived]  ${where(source, lineOf(source.code, attribute.start))}  (Verus reads an impl marked so as a derive's own and checks it differently, so only a derive may write it)`);
      }
      if (!/\bexternal_trait_specification\b/.test(attribute.inner)) continue;
      const start = pastAttributes(source.code, attribute.end);
      const after = /^(?:pub(?:\s*\([^)]*\))?\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(source.code.slice(start));
      const line = lineOf(source.code, after ? start + after[0].length - after[1]!.length : attribute.end);
      add({ label: `external_trait_specification ${after?.[1] ?? "?"}`, source, line, item: `external_trait_specification ${after?.[1] ?? "?"} ${line}` });
    }
    for (const found of linkingAttributes(source)) add({ label: `#[${found.name}] on the item here, which links or installs it outside Rust's names and can change what verified code does at link or run time`, source, line: found.line, item: `linking ${found.name} ${found.line}` });
    for (const found of buildOnlyModules(source)) add({ label: `unverified build-only code: mod ${found.name}, which only the build compiles`, source, line: found.line, item: `build-only mod ${found.name} ${found.line}` });
    for (const found of buildOnlyAttributes(source)) {
      if (found.refused !== undefined) {
        missing++;
        lines.push(`REFUSED    #[cfg_attr(not(verus_keep_ghost), ${found.attribute})]  ${where(source, found.line)}  (${found.refused}: only a framework's macro on an item is taken on trust)`);
      } else add({ label: `the build applies #[${found.attribute}] to ${found.item}, which Verus doesn't see`, source, line: found.line, item: `build-only ${found.attribute} on ${found.item} ${found.line}`, names: found.names });
    }
  }
  for (const site of resolved?.sites ?? []) add({ label: site.label, source: site.source, line: site.line, item: site.item, tags: site.tags });
  for (const line of resolved?.missing ?? []) {
    missing++;
    lines.push(line);
  }
  for (const script of buildScripts) {
    const source = byPath.get(script);
    if (source === undefined) {
      missing++;
      lines.push(`MISSING    build script ${relative(crate, script).split(sep).join("/")}  (it can't be read, so its TRUSTED comment can't be checked)`);
    } else add({ label: `build script ${relative(crate, script).split(sep).join("/")}, which runs before every build and can change what it compiles`, source, line: firstCodeLine(source), item: script, always: true });
  }
  let elsewhere = 0;
  const mine = (site: Site) => site.always === true || files === undefined || files.has(site.source.path) || [...files].some(file => file.endsWith(sep) && site.source.path.startsWith(file));
  // Each trusted item takes a TRUSTED line of its own from the comments above it, the nearest first, and each TRUSTED
  // line is one item's: a line no item takes is stray. Where several trait impls are written at one place (a derive's),
  // each takes the `// TRUSTED(<trait>): …` line that names its trait; a plain one serves an impl written alone.
  const used = new Set<RustComment>();
  const chosen = new Map<string, RustComment | undefined>();
  const ordered = sites.sort((a, b) => a.source.path.localeCompare(b.source.path) || a.line - b.line);
  const implsAt = (site: Site) => new Set(ordered.filter(other => other.source === site.source && other.line === site.line && other.tags !== undefined).map(other => other.item)).size;
  for (const site of ordered) {
    const all = trustedBetween(site.source, site.top, site.line);
    const key = `${site.source.path}\0${site.line}\0${site.item}`;
    if (!chosen.has(key)) {
      const fits = (entry: RustComment) => {
        const tag = trustedTag(entry);
        if (tag !== undefined) return site.tags?.includes(tag) === true;
        return !(site.tags !== undefined && implsAt(site) > 1);
      };
      const comment = all.filter(entry => !used.has(entry) && fits(entry) && (site.names === undefined || site.names.every(name => mentions(entry.text, name)))).at(-1);
      if (comment !== undefined) used.add(comment);
      chosen.set(key, comment);
    }
    const comment = chosen.get(key);
    if (comment !== undefined) lines.push(`justified  ${site.label}  ${where(site.source, site.line)}  ${comment.text.trim()}`);
    else if (!mine(site)) {
      elsewhere++;
      lines.push(`note: no TRUSTED comment on ${site.label}  ${where(site.source, site.line)}, in a file this plan doesn't own`);
    } else {
      missing++;
      const sharing = new Set(ordered.filter(other => other.source === site.source && other.line === site.line && other.item !== site.item).map(other => other.item)).size;
      const why = site.tags !== undefined && implsAt(site) > 1 ? `${implsAt(site)} trusted impls are written here, and each needs a line of its own naming its trait: // TRUSTED(${site.tags[0]}): <why>`
        : sharing ? `${sharing} other trusted item(s) share this line, and each needs a TRUSTED line of its own: put each on its own line`
        : site.names !== undefined && all.length ? `the TRUSTED comment above it doesn't name ${site.names.join(" and ")}, what it takes on trust`
        : all.length ? "the TRUSTED comment above it is another trusted item's, and each needs its own"
        : "no \"// TRUSTED: <why>\" in the comments directly above it";
      lines.push(`MISSING    ${site.label}  ${where(site.source, site.line)}  (${why})`);
    }
  }
  let stray = 0;
  for (const source of sources) {
    for (const comment of source.comments) {
      if (!comment.lineComment || !trustedComment.test(comment.text.trim()) || used.has(comment) || claimedByAssumptions.has(comment)) continue;
      if (files !== undefined && !files.has(source.path) && ![...files].some(file => file.endsWith(sep) && source.path.startsWith(file))) continue;
      if (!logsRead) {
        lines.push(`UNJUDGED   ${where(source, comment.line)}  "${comment.text.trim()}": a VIR log wasn't read, so what the verifier takes on trust here is unknown`);
        continue;
      }
      stray++;
      lines.push(`STRAY      ${where(source, comment.line)}  "${comment.text.trim()}" sits on nothing the verifier takes on trust`);
    }
  }
  return { lines, missing, stray, elsewhere };
}
