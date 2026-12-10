/**
 * Whether the verifier compiles what the build compiles. The crate is expanded twice with rustc's own
 * `-Zunpretty=expanded`: once as a plain build (`cargo rustc`), and once by Verus itself (`cargo verus verify -- -Zunpretty=expanded`),
 * whose second pass is the crate with Verus's cfgs, its build scripts and macros, and the ghost code erased. rustc does
 * the cfg evaluation, the macro expansion, `#[path]` and `include!`, so no spelling of a cfg, no macro, no file outside a
 * scan and no build script that looks for the verifier can hide a difference. The two must hold the same items, Verus's
 * own attributes aside: what may differ is only what the crate compiles for the verifier alone, its ghost items (spec and
 * proof functions, specs of outside code), the `use` items of the spec module or of vstd, and the spec module itself,
 * which must hold nothing that runs.
 */
import { readFile } from "node:fs/promises";

import { closingBracket } from "./rust-text-rules.ts";
import { attributes, maskRust, wordEndingAt } from "./rusttext.ts";
import { rustName, type RustName } from "./vir.ts";

/**
 * One item of an expansion: its text with comments and Verus's own attributes dropped and spaces collapsed, whether it
 * is ghost, and, for a module, its name and items. An impl's or a trait's text holds only its items that aren't ghost;
 * its `head` is the text before its body, attributes left out, and `heading` the same with them.
 */
export type ExpandedItem = { key: string; ghost: boolean; module?: string; items?: ExpandedItem[]; name?: string; head?: string; heading?: string };

/** The attributes Verus writes or reads on an item, which a plain build doesn't have or ignores: `#[verus::…]`, `#[verifier::…]`, `#[verifier(…)]`. */
const verusAttribute = /^#\s*\[\s*(?:verus\s*::|verifier\s*(?:::|\())/;
/**
 * What marks an item as ghost in Verus's expansion: a spec or proof function, by the mark `verus!` writes or the mode
 * attribute Verus also reads (`#[verifier::spec]`, which macros such as a state machine's write), or a spec of outside
 * code.
 */
const ghostMarker = /#\s*\[\s*verus\s*::\s*internal\s*\(\s*(?:spec|proof|external_fn_specification|external_trait_specification|broadcast_forall)\b|#\s*\[\s*verifier\s*::\s*external_(?:type|trait|fn)_specification\b|#\s*\[\s*verifier\s*(?:::\s*(?:spec|proof)\b|\(\s*(?:spec|proof)\b)/;
/** The marker Verus's `#[derive(Structural)]` puts on the const block it writes. */
const structuralWrapper = /#\s*\[\s*verus\s*::\s*internal\s*\(\s*structural_const_wrapper\s*\)\s*\]/;
/** The head of an impl of vstd's `Structural` marker, as that derive writes it. */
const structuralImpl = /^unsafe impl(?:<[^{]*?>)? ?(?:::)?(?:vstd::prelude|verus_builtin)::Structural for\b/;
/** The one function such an impl holds: a check, at compile time, that each field's type is Structural. */
const structuralCheck = /^(?:#\[(?:inline|doc\(hidden\))\] )*fn assert_receiver_is_structural\(&self\) -> \(\) \{(?:let _: [^;{}]*; ?)*\}$/;
/** The body Verus's erased pass leaves a proof or spec function it erases whole: a call to panic, its signature gone. */
const erasedStub = /^\{\s*::core::panicking::panic\("not implemented"\)\s*\}$/;

/**
 * Options for reading an expansion: `ghostNames`, the functions an earlier pass of Verus's expansion marks ghost, each
 * as `<module path>::<name>` (`<module path>::impl::<name>` for a method), which the erased pass may leave as a stub
 * with no marker; and `path`, the module path of the stretch read.
 */
export type ExpansionContext = { ghostNames?: ReadonlySet<string>; path?: string; prepared?: Prepared };

/** An expansion read once: see `prepare`. */
type Prepared = { clean: string; keyed: string; literal: Uint8Array };

/**
 * `text` with its comments blanked (`clean`), and also with every attribute of Verus's own blanked, wherever it is
 * (`keyed`): rustc ignores those, and Verus writes some inside bodies (`#[verifier::invariant_block]`), so they are no
 * difference between what the verifier checks and what ships.
 */
function prepare(text: string, mask: ReturnType<typeof maskRust>): Prepared {
  const plain = text.split("");
  for (const comment of mask.comments) for (let at = comment.start; at < comment.end; at++) if (plain[at] !== "\n") plain[at] = " ";
  const clean = plain.join("");
  for (const attribute of attributes(mask.code)) {
    if (!verusAttribute.test(mask.code.slice(attribute.start, attribute.end).replace(/^#\s*!/, "#"))) continue;
    for (let at = attribute.start; at < attribute.end; at++) if (plain[at] !== "\n") plain[at] = " ";
  }
  const literal = new Uint8Array(text.length);
  for (const span of mask.literals) literal.fill(1, span.start, span.end);
  return { clean, keyed: plain.join(""), literal };
}

/**
 * The text of `ranges` of `prepared.keyed` as an item's key, each literal kept as it is written: spaces collapsed where
 * both pretty printers put them alike (none inside brackets' edges, one elsewhere), a trailing comma before `}` or `]`
 * dropped, and each empty block that stands as a statement dropped, which is what Verus's erased pass leaves of a
 * `proof { … }` block a plain build drops whole.
 */
function keyOf(prepared: Prepared, ranges: readonly (readonly [number, number])[]): string {
  const literals: string[] = [];
  const code = ranges.map(([from, to]) => {
    let out = "";
    for (let at = from; at < to;) {
      let end = at;
      const inLiteral = prepared.literal[at] === 1;
      while (end < to && (prepared.literal[end] === 1) === inLiteral) end++;
      if (inLiteral) {
        literals.push(prepared.keyed.slice(at, end));
        out += `\u0001${literals.length - 1}\u0001`;
      } else out += prepared.keyed.slice(at, end);
      at = end;
    }
    return out;
  }).join(" ");
  // A trailing comma before `}` or `]` is optional and printed either way; before `)` it makes a one-element tuple.
  let key = code.replace(/\s+/g, " ").replace(/([({[]) /g, "$1").replace(/ ([)}\]])/g, "$1").replace(/,([}\]])/g, "$1");
  for (let before = ""; before !== key;) {
    before = key;
    key = key.replace(/([{;}]) ?\{\} ?;?/g, "$1");
  }
  return key.trim().replace(/\u0001(\d+)\u0001/g, (_, index: string) => literals[Number(index)]!);
}

/**
 * The items of expanded Rust `text` between `from` and `to`, nested into each `mod name { … }`; inner attributes
 * (`#![…]`) are left out. An impl's items are read as a module's are: its key keeps only the items that aren't ghost,
 * an impl that holds nothing that runs (only type aliases and spec or proof functions) is ghost, and so is an inherent
 * impl left empty, as a plain build leaves one whose functions were all spec or proof.
 */
export function expandedItems(text: string, from = 0, to = text.length, mask = maskRust(text), context: ExpansionContext = {}): ExpandedItem[] {
  const { code } = mask;
  const prepared = context.prepared ?? prepare(text, mask);
  const { clean, keyed } = prepared;
  context = { ...context, prepared };
  const path = context.path ?? "";
  const items: ExpandedItem[] = [];
  let at = from;
  while (at < to) {
    while (at < to && /\s/.test(code[at]!)) at++;
    if (at >= to) break;
    const inner = /^#\s*!\s*\[/.exec(code.slice(at, at + 8));
    if (inner) {
      at = closingBracket(code, at + inner[0].length - 1);
      continue;
    }
    // The item's own outer attributes, whose text in `keyed` has Verus's blanked.
    const start = at;
    let ghost = false;
    let structural = false;
    for (;;) {
      while (at < to && /\s/.test(code[at]!)) at++;
      const outer = /^#\s*\[/.exec(code.slice(at, at + 4));
      if (!outer) break;
      const end = closingBracket(code, at + outer[0].length - 1);
      const attribute = clean.slice(at, end);
      if (ghostMarker.test(attribute)) ghost = true;
      if (structuralWrapper.test(attribute)) structural = true;
      at = end;
    }
    const itemStart = at;
    let depth = 0;
    let end = to;
    let body = -1;
    for (; at < to; at++) {
      const char = code[at];
      if (char === "(" || char === "[" || char === "{") {
        if (char === "{" && depth === 0 && body < 0) body = at;
        depth++;
      } else if (char === ")" || char === "]" || char === "}") {
        depth--;
        if (char === "}" && depth === 0) {
          end = at + 1;
          let next = end;
          while (next < to && /\s/.test(code[next]!)) next++;
          if (code[next] === ";") end = next + 1;
          break;
        }
      } else if (char === ";" && depth === 0) {
        end = at + 1;
        break;
      }
    }
    at = end;
    // Spaces only where both pretty printers put them alike: none inside brackets' edges, one elsewhere.
    const collapse = (piece: string) => piece.replace(/\s+/g, " ").replace(/([({[]) /g, "$1").replace(/ ([)}\]])/g, "$1").trim();
    const head = collapse(keyed.slice(itemStart, body < 0 ? end : body));
    const module = /^(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)$/.exec(head)?.[1];
    if (module !== undefined && body >= 0) {
      items.push({ key: `mod ${module}`, ghost, module, items: expandedItems(text, body + 1, end - 1, mask, { ...context, path: `${path}::${module}` }) });
      continue;
    }
    const container = body >= 0 ? /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:unsafe\s+|auto\s+)*(impl|trait)\b/.exec(head)?.[1] : undefined;
    if (container !== undefined) {
      const members = expandedItems(text, body + 1, end - 1, mask, { ...context, path: `${path}::${container}` });
      const running = members.filter(entry => !entry.ghost && !erasedLeftover(entry.key));
      const nothingRuns = members.length > 0 && members.every(entry => entry.ghost || /^type\b/.test(entry.key) || erasedLeftover(entry.key));
      const inherent = container === "impl" && !/\bfor\b/.test(withoutGenerics(head));
      items.push({ key: `${keyOf(prepared, [[start, body]])} {${running.map(entry => entry.key).join(" ")}}`, ghost: ghost || (container === "impl" && (nothingRuns || (inherent && !running.length))), items: members, head, heading: keyOf(prepared, [[start, body]]) });
      continue;
    }
    // What `#[derive(Structural)]` writes for the verifier alone: a const block of `Structural` impls, a marker vstd
    // reads, each with nothing in it but the check that every field is Structural too.
    if (structural && body >= 0 && /^const _ ?: ?\(\) ?=$/.test(head)) {
      const inner = expandedItems(text, body + 1, closingBracket(code, body) - 1, mask, context);
      if (inner.length > 0 && inner.every(entry => entry.head !== undefined && structuralImpl.test(entry.head) && entry.items!.length > 0 && entry.items!.every(member => structuralCheck.test(member.key)))) {
        items.push({ key: keyOf(prepared, [[start, end]]), ghost: true });
        continue;
      }
    }
    const name = /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|default|extern\s+"[^"]*")\s+)*(?:fn|const)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(head)?.[1];
    // A function an earlier pass marks ghost, left in the erased pass as a stub with no marker and no signature.
    const stub = name !== undefined && body >= 0 && context.ghostNames?.has(`${path}::${name}`) === true && erasedStub.test(collapse(clean.slice(body, end)));
    items.push({ key: keyOf(prepared, [[start, end]]), ghost: ghost || stub, ...name === undefined ? {} : { name } });
  }
  return items;
}

/** The functions `items` (an earlier pass of Verus's expansion) mark ghost, as `<module path>::<name>`, `::impl::` before a method's name. */
export function ghostNames(items: readonly ExpandedItem[], path = ""): Set<string> {
  const names = new Set<string>();
  for (const item of items) {
    if (item.module !== undefined) for (const name of ghostNames(item.items!, `${path}::${item.module}`)) names.add(name);
    else if (item.items !== undefined) for (const name of ghostNames(item.items, `${path}::${/^(?:pub(?:\s*\([^)]*\))?\s+)?(?:unsafe\s+|auto\s+)*trait\b/.test(item.key) ? "trait" : "impl"}`)) names.add(name);
    else if (item.ghost && item.name !== undefined) names.add(`${path}::${item.name}`);
  }
  return names;
}

/**
 * Verus prints each crate it compiles once for each of its two passes; of the last crate's, the first still carries
 * Verus's markers on everything ghost. (A binary's run compiles its package's library first, which prints its own two.)
 */
export function firstPass(output: string): string | undefined {
  const starts = [...output.matchAll(/^#!\[feature\(prelude_import\)\]/gm)].map(match => match.index!);
  return starts.length > 1 ? output.slice(starts.at(-2)!, starts.at(-1)!) : undefined;
}

/** `text` with every `<…>` it holds left out, nested ones included, read bracket by bracket (`->` and `=>` are no brackets). */
export function withoutGenerics(text: string): string {
  let out = "";
  let depth = 0;
  for (let at = 0; at < text.length; at++) {
    const char = text[at]!;
    if (char === "<") depth++;
    else if (char === ">" && text[at - 1] !== "-" && text[at - 1] !== "=") depth = Math.max(0, depth - 1);
    else if (depth === 0) out += char;
  }
  return out;
}

/** Verus prints the crate once for each pass; the last is the one with the ghost code erased, the code the build compiles. */
export function erasedPass(output: string): string | undefined {
  const starts = [...output.matchAll(/^#!\[feature\(prelude_import\)\]/gm)].map(match => match.index!);
  if (!starts.length) return undefined;
  const last = output.slice(starts.at(-1)!);
  return /::vstd::prelude::(?:requires|ensures)\(/.test(last) ? undefined : last;
}

/** What erasing a ghost item leaves behind in Verus's expansion: an empty `const _`, which does nothing. */
function erasedLeftover(key: string): boolean {
  return /^const _ ?: ?\( ?\) ?= ?\( ?\) ?;$/.test(key);
}

/**
 * What Verus knows of the crate a verifier-only `use` is in: the crate's name in paths, and the full path of every ghost
 * item its VIR log holds (see `ghostPaths`), the crates it depends on and vstd included. A `use` brings in every item at
 * its path, and a plain build has items Verus's log never shows (a type alias, a const or a module of the crate, anything
 * of a crate it depends on), so a verifier-only `use` of a ghost path is one the verifier alone may have only once a
 * plain build is shown to find nothing at that path: `imported` collects the full paths such uses import, and
 * `resolving` holds those a plain build finds something at. With no `resolving`, no such `use` is the verifier's alone.
 *
 * Verus's log names another crate's items by that crate's library name, while `::<name>` in the crate is whatever its
 * manifest or an `extern crate … as <name>;` binds that name to: `externs` collects the names whose crate a verifier-only
 * use relies on, and `trusted` holds those that bind exactly the crate the log means (for vstd, the crates.io vstd the
 * installed `cargo verus new` writes; see trustedExterns in account.ts). With no `trusted`, none does.
 */
export type GhostScope = { crate: string; ghost: ReadonlySet<RustName>; imported?: Set<RustName>; resolving?: ReadonlySet<RustName>; edition?: string; externs?: Set<string>; trusted?: ReadonlySet<string> };

/** An item's key without the `#[allow(…)]` lint attributes it starts with, which change nothing it compiles to. */
const withoutLints = (key: string) => key.replace(/^(?:#\[allow\([^()\]]*\)\] ?)+/, "");

/** Whether a use tree renames anything with `as`. */
const renames = (tree: string) => /(?:^|[^A-Za-z0-9_])as(?:$|[^A-Za-z0-9_])/.test(tree.replace(/::|[{},]/g, " "));

/** The paths a use tree, spaces removed, names: `a::{b,c::d}` is `a::b` and `a::c::d`; undefined for a glob or a rename. */
export function useTreePaths(tree: string): string[] | undefined {
  if (tree.includes("*") || renames(tree)) return undefined;
  const paths: string[] = [];
  const read = (prefix: string, at: number): number => {
    let segment = "";
    for (; at < tree.length; at++) {
      const char = tree[at]!;
      if (char === "{") {
        const base = `${prefix}${segment}`.replace(/::$/, "");
        at = read(base ? `${base}::` : "", at + 1);
        segment = "";
        continue;
      }
      if (char === "," || char === "}") {
        if (segment) paths.push(segment === "self" ? prefix.replace(/::$/, "") : `${prefix}${segment}`);
        segment = "";
        if (char === "}") return at;
        continue;
      }
      segment += char;
    }
    if (segment) paths.push(`${prefix}${segment}`);
    return at;
  };
  read("", 0);
  return paths;
}

/**
 * Where an imported path written in the module `module` (`backend::handlers`, as Rust names it) can lead, as a full path:
 * from the crate root (`crate::`), from the module or a module above it (`self::`, `super::`), or from a crate it
 * depends on, or a module the import's first segment names in `module`.
 */
function fullPaths(path: string, module: string, crate: string): RustName[] {
  const segments = path.split("::");
  if (segments[0] === "") return [rustName(segments.slice(1).join("::"))];
  if (segments[0] === "crate") return [rustName([crate, ...segments.slice(1)].join("::"))];
  let base = module.split("::");
  let at = 0;
  if (segments[0] === "self") at = 1;
  else if (segments[0] === "super") {
    while (segments[at] === "super") {
      base = base.slice(0, -1);
      at++;
    }
  } else return [rustName([...base, ...segments].join("::")), rustName(segments.join("::"))];
  return [rustName([...base, ...segments.slice(at)].join("::"))];
}

/**
 * A `use` the verifier alone may see: `use ::vstd::prelude::*;`, written with its leading `::`, which only a crate can
 * answer (a bare `vstd` is any name the module has first, `use crate::evil as vstd;` among them, and on edition 2015
 * `::vstd` is the crate root's), when `::vstd` is vstd itself (`trusted`), one whose path starts at the crate's spec module,
 * `crate::verus_specs::…`, and, with `scope`, one that renames nothing, holds no glob, and whose every name is, by its
 * full path in Verus's log, a spec or proof function, or a trait whose every method is one, and at which a plain build
 * finds nothing (see GhostScope): ghost code, which the build erases and code that runs can't call, so it can't stand in
 * for something the build calls. Anything else (a type, a trait with a method that runs, a function that runs, a glob,
 * an `as`, a ghost item's path that also holds something the build compiles) could bring in, under a name the build
 * gives to something else, an item that runs.
 */
const ghostUse = (key: string, module?: string, scope?: GhostScope) => {
  const use = /^(?:pub(?:\s*\([^)]*\))?\s+)?use\s+([^]*);$/.exec(withoutLints(key))?.[1];
  if (use === undefined) return false;
  const tree = use.trim().replace(/\s*(::|[{},])\s*/g, "$1");
  if (tree === "::vstd::prelude::*" && scope?.edition !== "2015") {
    scope?.externs?.add("vstd");
    return scope?.trusted?.has("vstd") === true;
  }
  if (renames(tree)) return false;
  if (/^crate::verus_specs(?:::|$)/.test(tree)) return true;
  const paths = useTreePaths(tree);
  if (paths === undefined || scope === undefined || module === undefined) return false;
  return paths.length > 0 && paths.every(path => {
    const candidates = fullPaths(path, module, scope.crate);
    if (!candidates.some(full => scope.ghost.has(full))) return false;
    for (const full of candidates) scope.imported?.add(full);
    return scope.resolving !== undefined && !candidates.some(full => scope.resolving!.has(full));
  });
};

/** Why a `use` only the verifier compiles isn't one it may have alone, for the line that reports it. */
function useReason(key: string, module?: string, scope?: GhostScope): string {
  const tree = /^(?:pub(?:\s*\([^)]*\))?\s+)?use\s+([^]*);$/.exec(withoutLints(key))?.[1]?.trim().replace(/\s*(::|[{},])\s*/g, "$1");
  if (tree === undefined) return "";
  if (renames(tree)) return "; a verifier-only use renames nothing";
  if (/^(?:::)?vstd::prelude::\*$/.test(tree)) {
    if (scope?.edition === "2015") return "; on edition 2015 `::vstd` is the crate root's, so import vstd's prelude for the build too";
    if (tree.startsWith("::")) return scope === undefined ? "; Verus's log couldn't be read, so what `::vstd` binds here wasn't checked: import its prelude for the build too" : "; `::vstd` here isn't the crates.io vstd the installed `cargo verus new` writes, as the line on what `::vstd` binds says, so import its prelude for the build too";
    return "; write it `use ::vstd::prelude::*;`, with its leading `::`, which only a crate answers: a bare `vstd` is any name the module has first";
  }
  const paths = useTreePaths(tree);
  if (paths === undefined) return "; a verifier-only use has no glob but `::vstd::prelude::*` and the spec module's";
  if (scope === undefined || module === undefined) return "; Verus's log, which says what is ghost, couldn't be read";
  const others = paths.filter(path => !fullPaths(path, module, scope.crate).some(full => scope.ghost.has(full)));
  if (others.length) return `; ${others.join(", ")} ${others.length === 1 ? "isn't a spec or proof function, or a trait of only those," : "aren't spec or proof functions, or traits of only those,"} at a path where Verus's log holds nothing else, so import ${others.length === 1 ? "it" : "them"} for the build too, or name ${others.length === 1 ? "it" : "them"} by full path in ghost code`;
  const built = paths.filter(path => scope.resolving === undefined || fullPaths(path, module, scope.crate).some(full => scope.resolving!.has(full)));
  if (scope.resolving === undefined) return "; whether a plain build finds something at its path wasn't checked, so it may bring in, for the verifier alone, an item the build has there";
  const unbound = [...new Set(built.flatMap(path => fullPaths(path, module, scope.crate)).map(full => full.split("::")[0]!).filter(first => first !== scope.crate && scope.externs?.has(first) && !scope.trusted?.has(first)))];
  return `; a plain build finds something at ${built.join(", ")} too (a function, type, trait, type alias, const, module or macro), which a use brings in with the ghost item, for the verifier alone${unbound.length ? ` (${unbound.map(name => `\`::${name}\``).join(", ")} isn't exactly the crate Verus's log names ${unbound.join(", ")}, as the line on what it binds says, so a trait there must have nothing at all at its path)` : ""}: name the ghost item by full path in ghost code`;
}

/** A `use` inside the spec module that makes something visible outside it: `pub use`, `pub(crate) use` and the like. */
const reExport = (key: string) => /^pub\b(?:\s*\([^)]*\))?\s*use\b/.test(key);

/**
 * What in the spec module (or a module inside it) isn't ghost, as lines to print: anything that runs, and any `pub use`,
 * which would let code outside reach, under the spec module's name, an item the build compiles elsewhere.
 */
function specModuleProblems(items: readonly ExpandedItem[], path: string, scope?: GhostScope): string[] {
  const out: string[] = [];
  for (const inner of items) {
    if (inner.module !== undefined) out.push(...specModuleProblems(inner.items!, `${path}::${inner.module}`, scope));
    else if (reExport(inner.key) && !ghostUse(inner.key.replace(/^pub\b(?:\s*\([^)]*\))?\s*/, ""), undefined, scope)) out.push(`RE-EXPORT FROM THE SPEC MODULE ${path}: ${short(inner.key)}  (a pub use there lets verifier-only code reach something the build compiles elsewhere under the spec module's name)`);
    else if (!inner.ghost && !erasedLeftover(inner.key) && !/^use\b/.test(inner.key)) out.push(`RUNS IN THE SPEC MODULE ${path}: ${short(inner.key)}  (the spec module is compiled only for the verifier, so nothing in it may run: only specs and lemmas)`);
  }
  return out;
}

const short = (key: string) => key.length > 140 ? `${key.slice(0, 140)}…` : key;

/**
 * What differs between a plain build's expansion and the verifier's, as lines to print: each item the build compiles
 * and the verifier doesn't, each item only the verifier compiles that isn't ghost, a ghost `use` or the spec module, and
 * anything in the spec module that runs.
 */
export function expansionDifferences(plain: readonly ExpandedItem[], verifier: readonly ExpandedItem[], path = "crate", top = true, scope?: GhostScope, module = scope?.crate, buildOnly?: BuildOnlyModules): string[] {
  if (top && buildOnly !== undefined) buildOnly = { ...buildOnly, modules: new Map(buildOnly.modules), uses: allUses(plain) };
  const out: string[] = [];
  const left = new Map<string, number>();
  for (const item of plain) if (item.module === undefined && item.heading === undefined) left.set(item.key, (left.get(item.key) ?? 0) + 1);
  const plainModules = new Map(plain.filter(item => item.module !== undefined).map(item => [item.module!, item]));
  // Impls and traits are paired by their heads, in order, and compared member by member.
  const plainContainers = plain.filter(item => item.heading !== undefined);
  for (const item of verifier) {
    if (item.heading !== undefined) {
      const at = plainContainers.findIndex(other => other.heading === item.heading);
      if (at === -1) {
        if (!item.ghost) out.push(`COMPILED ONLY FOR THE VERIFIER ${path}: ${short(item.key)}  (the build compiles something else here, so what the verifier checks isn't what ships)`);
        continue;
      }
      const [other] = plainContainers.splice(at, 1);
      out.push(...memberDifferences(other!.items!, item.items!, `${path}: ${short(item.heading!)}`));
      continue;
    }
    if (item.module !== undefined) {
      const other = plainModules.get(item.module);
      plainModules.delete(item.module);
      if (other) out.push(...expansionDifferences(other.items!, item.items!, `${path}::${item.module}`, false, scope, module === undefined ? undefined : `${module}::${item.module}`, buildOnly));
      else if (top && item.module === "verus_specs") out.push(...specModuleProblems(item.items!, `${path}::verus_specs`, scope));
      else out.push(`COMPILED ONLY FOR THE VERIFIER ${path}: mod ${item.module}  (the build never compiles it, so what the verifier checks there isn't what ships)`);
      continue;
    }
    const count = left.get(item.key) ?? 0;
    if (count > 0) left.set(item.key, count - 1);
    else if (!item.ghost && !ghostUse(item.key, module, scope) && !erasedLeftover(item.key)) out.push(`COMPILED ONLY FOR THE VERIFIER ${path}: ${short(item.key)}  (the build compiles something else here, so what the verifier checks isn't what ships${/^(?:pub(?:\s*\([^)]*\))?\s+)?use\b/.test(withoutLints(item.key)) ? useReason(item.key, module, scope) : ""})`);
  }
  for (const [key, count] of left) for (let index = 0; index < count; index++) out.push(`COMPILED OUT UNDER THE VERIFIER ${path}: ${short(key)}  (the build ships it and no proof sees it)`);
  for (const other of plainContainers) out.push(`COMPILED OUT UNDER THE VERIFIER ${path}: ${short(other.key)}  (the build ships it and no proof sees it)`);
  for (const [name, other] of plainModules) {
    const listed = buildOnly?.modules.get(name) ?? 0;
    if (listed > 0) {
      buildOnly!.modules.set(name, listed - 1);
      out.push(...buildOnlyProblems(name, other, verifier, path, buildOnly!.uses));
    } else out.push(`COMPILED OUT UNDER THE VERIFIER ${path}: mod ${name}  (the build ships it and no proof sees it)`);
  }
  return out;
}

/**
 * The modules a crate declares `#[cfg(not(verus_keep_ghost))] mod <name>` under a TRUSTED comment (see justify.ts),
 * by name, with how many of each: code only the build compiles, which the account lists as unverified; once read, every
 * `use` of the build's expansion.
 */
export type BuildOnlyModules = { modules: Map<string, number>; uses: readonly string[] };

/** Every `use` item of `items`, however deep their modules go. */
function allUses(items: readonly ExpandedItem[]): string[] {
  return items.flatMap(item => item.module !== undefined ? allUses(item.items!) : /^(?:pub(?:\([^)]*\))? )?use\b/.test(withoutAttributes(item.key)) ? [withoutAttributes(item.key)] : []);
}

/** An item's key without the outer attributes it starts with. */
function withoutAttributes(key: string): string {
  let text = key;
  while (text.startsWith("#[")) {
    let depth = 0;
    let quoted = false;
    let at = 1;
    for (; at < text.length; at++) {
      const char = text[at];
      if (quoted) {
        if (char === "\\") at++;
        else if (char === "\"") quoted = false;
      } else if (char === "\"") quoted = true;
      else if (char === "[") depth++;
      else if (char === "]" && --depth === 0) break;
    }
    text = text.slice(at + 1).trimStart();
  }
  return text;
}

/** The name an item binds in its module: a module's, a function's, a type's, a trait's, a const's, a static's, a macro's, or the last name a `use` brings in. */
function boundNames(item: ExpandedItem): string[] {
  if (item.module !== undefined) return [item.module];
  const text = withoutAttributes(item.key);
  const named = /^(?:pub(?:\([^)]*\))? )?(?:(?:const|async|unsafe|default|auto|extern "[^"]*") )*(?:fn|struct|enum|union|trait|type|const|static|mod|macro_rules!) ?(?:mut )?([A-Za-z_][A-Za-z0-9_]*)/.exec(text)?.[1];
  if (named !== undefined) return [named];
  const use = /^(?:pub(?:\([^)]*\))? )?use ([^]*);$/.exec(text)?.[1];
  if (use === undefined) return [];
  return [...use.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*(?=[,}]|$)/g)].map(match => match[1]!).filter(name => name !== "self");
}

/** The stretches of masked Rust `code` that are `macro_rules!` definitions, whose tokens are a pattern, not items. */
export function macroDefinitions(code: string): { start: number; end: number }[] {
  return [...code.matchAll(/\bmacro_rules\s*!\s*[A-Za-z_][A-Za-z0-9_]*\s*[{([]/g)].map(match => ({ start: match.index!, end: closingBracket(code, match.index! + match[0].length - 1) }));
}

const itemKeywords = new Set(["fn", "struct", "enum", "union", "trait", "impl", "mod", "static", "type", "const"]);
const itemQualifiers = new Set(["const", "async", "unsafe", "default", "extern", "auto"]);

/**
 * Where each item of masked Rust `code` starts that sits at an item's place (the start, or after a `;`, a brace or an
 * attribute's `]`): a `fn`, `struct`, `enum`, `union`, `trait`, `impl`, `mod`, `static`, `type` or `const`, after its
 * visibility and qualifiers, and a macro call (but `verus!`'s), read in one pass token by token, so the time it takes
 * grows with the code's length alone. Literals and comments are spaces in masked code, so `extern "C"` reads as
 * `extern`.
 */
export function itemHeads(code: string): number[] {
  const heads: number[] = [];
  const length = code.length;
  const word = (at: number) => {
    let end = at;
    while (end < length && /[A-Za-z0-9_]/.test(code[end]!)) end++;
    return code.slice(at, end);
  };
  const space = (at: number) => {
    while (at < length && /\s/.test(code[at]!)) at++;
    return at;
  };
  let last = "";
  for (let at = 0; at < length;) {
    const char = code[at]!;
    if (/\s/.test(char)) {
      at++;
      continue;
    }
    if (!/[A-Za-z_]/.test(char)) {
      last = char;
      at++;
      continue;
    }
    const start = at;
    let token = word(at);
    let next = at + token.length;
    if (last === "" || ";{}]".includes(last)) {
      // The head: `pub`, `pub(…)`, the qualifiers, then the item's keyword or a macro's path and `!`.
      let read = start;
      let current = token;
      if (current === "pub") {
        read = space(read + 3);
        if (code[read] === "(") {
          const close = code.indexOf(")", read);
          read = close < 0 ? length : space(close + 1);
        }
        current = word(read);
      }
      while (itemQualifiers.has(current)) {
        const after = space(read + current.length);
        const following = word(after);
        if (current === "const" && !itemQualifiers.has(following) && !itemKeywords.has(following)) break;
        read = after;
        current = following;
      }
      if (itemKeywords.has(current)) heads.push(start);
      else if (current === token && current !== "" && current !== "verus") {
        // A macro call: a path of identifiers joined by `::`, then `!`.
        let after = read + current.length;
        while (code.startsWith("::", after) && /[A-Za-z_]/.test(code[after + 2] ?? "")) after += 2 + word(after + 2).length;
        if (code[space(after)] === "!") heads.push(start);
      }
      next = Math.max(next, read + current.length);
      token = current;
    }
    last = code[next - 1] ?? "";
    at = next;
  }
  return heads;
}

/**
 * How many functions masked Rust `code` holds directly between offsets `open` (a body's `{`) and `close` (its `}`): an
 * impl's or a trait's own `fn` items, never one in a function's body. One pass over the body.
 */
export function functionCount(code: string, open: number, close: number): number {
  const body = code.slice(open + 1, close);
  const heads = itemHeads(body);
  let count = 0;
  let depth = 0;
  let next = 0;
  for (let at = 0; at < body.length && next < heads.length; at++) {
    while (next < heads.length && heads[next] === at) {
      if (depth === 0) {
        // Past the visibility and qualifiers to the item's keyword.
        let read = at;
        for (;;) {
          while (/\s/.test(body[read] ?? "")) read++;
          if (body[read] === "(") {
            read = body.indexOf(")", read) + 1 || body.length;
            continue;
          }
          let end = read;
          while (/[A-Za-z0-9_]/.test(body[end] ?? "")) end++;
          const word = body.slice(read, end);
          if (word === "fn") count++;
          if (!["pub", "const", "async", "unsafe", "default", "extern"].includes(word) || end === read) break;
          read = end;
        }
      }
      next++;
    }
    if (body[at] === "{" || body[at] === "(" || body[at] === "[") depth++;
    else if (body[at] === "}" || body[at] === ")" || body[at] === "]") depth--;
  }
  return count;
}

/**
 * Where each of `positions` of masked Rust `code` sits: the modules around it, outermost first, and whether it sits
 * directly in a module (or at the top) rather than in a block (a function's body, a const block, an impl's or a trait's
 * body, or any module inside one). A module written in a block is part of the block, and `macro_rules!` definitions
 * hold no modules.
 */
export function placesOf(code: string, positions: readonly number[]): Map<number, { modules: string[]; direct: boolean; enclosing: number }> {
  const macros = macroDefinitions(code);
  const mods = [...code.matchAll(/\bmod\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/g)].filter(match => !macros.some(macro => macro.start <= match.index! && match.index! < macro.end)).map(match => ({ name: match[1]!, at: match.index!, open: match.index! + match[0].length - 1 }));
  // The innermost open brace around each module and each position, read in one pass. A `verus! { … }` call's braces
  // hold items as its module does, so they enclose nothing.
  const transparent = new Set([...code.matchAll(/(?<![A-Za-z0-9_:])verus\s*!\s*\{/g)].map(match => match.index! + match[0].length - 1));
  const enclosing = new Map<number, number | undefined>();
  const wanted = [...new Set([...mods.map(mod => mod.at), ...positions])].sort((a, b) => a - b);
  const stack: number[] = [];
  let next = 0;
  for (let at = 0; at <= code.length && next < wanted.length; at++) {
    while (next < wanted.length && wanted[next] === at) {
      let inner: number | undefined;
      for (let index = stack.length - 1; index >= 0 && inner === undefined; index--) if (!transparent.has(stack[index]!)) inner = stack[index];
      enclosing.set(wanted[next++]!, inner);
    }
    if (code[at] === "{") stack.push(at);
    else if (code[at] === "}") stack.pop();
  }
  const moduleBraces = new Map<number, { name: string; at: number; open: number }>();
  for (const mod of mods) {
    const around = enclosing.get(mod.at);
    if (around === undefined || moduleBraces.has(around)) moduleBraces.set(mod.open, mod);
  }
  const modulesAround = (open: number | undefined): string[] => {
    const names: string[] = [];
    for (let brace = open; brace !== undefined && moduleBraces.has(brace);) {
      const mod = moduleBraces.get(brace)!;
      names.unshift(mod.name);
      brace = enclosing.get(mod.at);
    }
    return names;
  };
  return new Map(positions.map(at => {
    const around = enclosing.get(at);
    return [at, { modules: modulesAround(around), direct: around === undefined || moduleBraces.has(around), enclosing: around ?? -1 }];
  }));
}

/**
 * One impl of Rust code: where it starts (at `unsafe` or `default` when one opens it), the modules it sits in, outermost
 * first, whether it sits directly in a module (or at the top) rather than in a block (a function's body, a const block,
 * or any module inside one), its head up to its body, its body, and the text of the attributes written before it.
 */
export type ImplHead = { at: number; end: number; modules: string[]; direct: boolean; enclosing: number; head: string; body: string; bodyAt: number; attributes: string };

/**
 * Every impl of Rust `text` (a build's expansion), wherever it is written: in a module, or in a function's body or a
 * const block, where an impl applies all the same. An `impl` counts where an item may start: at the start, after a `;`,
 * a brace or an attribute's `]`, with `unsafe` or `default` before it. The impls of a `macro_rules!` definition are a
 * pattern, and are left out. Only a module that is itself directly in a module counts as one: a module written in a
 * block is part of the block.
 */
export function implsIn(text: string, mask = maskRust(text)): ImplHead[] {
  const { code } = mask;
  const macros = macroDefinitions(code);
  const outsideMacros = (at: number) => !macros.some(macro => macro.start <= at && at < macro.end);
  const previous = (at: number) => {
    let back = at - 1;
    while (back >= 0 && /\s/.test(code[back]!)) back--;
    return back;
  };
  const candidates: { start: number; keyword: number }[] = [];
  for (const match of code.matchAll(/\bimpl\b/g)) {
    if (!outsideMacros(match.index!)) continue;
    let start = match.index!;
    let back = previous(start);
    for (;;) {
      const word = wordEndingAt(code, back);
      if (word !== "unsafe" && word !== "default") break;
      start = back + 1 - word.length;
      back = previous(start);
    }
    if (back < 0 || ";{}]".includes(code[back]!)) candidates.push({ start, keyword: match.index! });
  }
  const places = placesOf(code, candidates.map(found => found.start));
  return candidates.map(({ start, keyword }) => {
    let at = keyword + 4;
    while (/\s/.test(code[at] ?? "")) at++;
    if (code[at] === "<") {
      let depth = 0;
      for (; at < code.length; at++) {
        if (code[at] === "<") depth++;
        else if (code[at] === ">" && code[at - 1] !== "-" && code[at - 1] !== "=" && --depth === 0) { at++; break; }
      }
    }
    let open = at;
    while (open < code.length && code[open] !== "{" && code[open] !== ";") open++;
    const place = places.get(start)!;
    let boundary = start;
    while (boundary > 0 && !";{}".includes(code[boundary - 1]!)) boundary--;
    const close = code[open] === "{" ? closingBracket(code, open) : Math.min(open + 1, code.length);
    return {
      at: start,
      end: close,
      modules: place.modules,
      direct: place.direct,
      enclosing: place.enclosing,
      head: code.slice(start, open).replace(/\s+/g, " ").trim(),
      body: code[open] === "{" ? code.slice(open, close) : "",
      bodyAt: code[open] === "{" ? open : -1,
      attributes: text.slice(boundary, start),
    };
  });
}

/**
 * The trait an impl's head names as written, with its type arguments, spaces, a leading `::` and a negative impl's `!`
 * left out (`core::clone::Clone`, `From<sqlx::Error>`), or none for an inherent impl.
 */
export function implTraitWritten(head: string): string | undefined {
  return implParts(head)?.trait;
}

/** The type an impl's head names it for as written, its `where` clause and spaces left out (`Box<P>`, `crate::P`). */
export function implSelfWritten(head: string): string | undefined {
  return implParts(head)?.self;
}

function implParts(head: string): { trait: string; self: string } | undefined {
  let at = /^(?:(?:default|unsafe)\s+)*impl\s*/.exec(head)?.[0].length;
  if (at === undefined) return undefined;
  if (head[at] === "<") {
    let depth = 0;
    for (; at < head.length; at++) {
      if (head[at] === "<") depth++;
      else if (head[at] === ">" && head[at - 1] !== "-" && head[at - 1] !== "=" && --depth === 0) { at++; break; }
    }
  }
  const rest = head.slice(at);
  let depth = 0;
  for (let index = 0; index < rest.length; index++) {
    if ("<([".includes(rest[index]!)) depth++;
    else if (">)]".includes(rest[index]!) && rest[index - 1] !== "-" && rest[index - 1] !== "=") depth--;
    else if (depth === 0 && rest.startsWith(" for ", index)) {
      const self = rest.slice(index + 5);
      const where = self.indexOf(" where ");
      return { trait: rest.slice(0, index).replace(/\s+/g, "").replace(/^!/, "").replace(/^::/, ""), self: (where < 0 ? self : self.slice(0, where)).replace(/\s+/g, "") };
    }
  }
  return undefined;
}

/** The trait an impl's head names, as written (its last path segment, a negative impl's `!` left out), and the type it is for, or none for an inherent impl. */
export function implTrait(head: string): { unsafe: boolean; trait: string; self: string } | undefined {
  const plain = withoutGenerics(head);
  const where = plain.indexOf(" where ");
  const parts = /^((?:default )?unsafe )?(?:default )?impl ?(.*?) for (.*)$/.exec(where < 0 ? plain : plain.slice(0, where));
  return parts ? { unsafe: parts[1] !== undefined, trait: parts[2]!.replace(/^!/, "").trim().split("::").at(-1)!.trim(), self: parts[3]!.trim() } : undefined;
}

/** The attributes that make an item reachable from outside Rust's names: linked by symbol, or installed by the runtime. */
const linkingAttribute = /#\[(?:unsafe\()?(?:no_mangle|export_name|link_section|global_allocator|panic_handler|used)\b/;

/** Every key of `items`, however deep their modules go. */
const allKeys = (items: readonly ExpandedItem[]): string[] => items.flatMap(item => item.module !== undefined ? [`mod ${item.module}`, ...allKeys(item.items!)] : [item.key]);

/**
 * Why the build-only module `name` at `path`, as the build compiles it (`module`), isn't code verified code can't reach,
 * as lines to print, or none: it must not take the place of an item the verifier compiles under its name (`siblings`),
 * implement any trait, carry an attribute that links or installs an item by other means than its name, or be
 * glob-imported or renamed by a `use` (`uses`) into a module other code lives in.
 */
function buildOnlyProblems(name: string, module: ExpandedItem, siblings: readonly ExpandedItem[], path: string, uses: readonly string[]): string[] {
  const out: string[] = [];
  const where = `BUILD-ONLY MODULE ${path}::${name}`;
  const why = "(verified code can't reach a module only the build compiles only as long as it stays out of every name and trait verified code uses)";
  if (siblings.some(item => boundNames(item).includes(name))) out.push(`${where}: the verifier compiles another item named ${name} in its place  ${why}`);
  // No trait impl at all, wherever in the module it is written (a function's body or a derive's const block included):
  // an impl reaches past the module through its trait, on any type, and verified code may rely on that trait's
  // contract or run the impl (a Drop) without naming the module.
  const heads = new Set(allKeys(module.items!).flatMap(key => implsIn(key)).filter(impl => implTrait(impl.head) !== undefined).map(impl => impl.head));
  for (const head of heads) out.push(`${where}: ${short(head)} implements a trait, which reaches past the module  ${why}`);
  const linking = allKeys(module.items!).find(key => linkingAttribute.test(key));
  if (linking !== undefined) out.push(`${where}: ${short(linking)} carries an attribute that links or installs it outside Rust's names  ${why}`);
  for (const use of uses) {
    if (new RegExp(`(?<![A-Za-z0-9_])${name}::\\*|(?<![A-Za-z0-9_])${name} as (?![A-Za-z0-9_]*::)`).test(use)) out.push(`${where}: ${short(use)} glob-imports or renames it  ${why}`);
  }
  return out;
}

/**
 * What differs between the members of one impl or trait as a plain build and as the verifier compile it: a member only
 * the verifier has must be ghost, and every member the build has must be the verifier's too, ghost or not (a macro
 * may write a stub the build compiles and Verus reads as a spec, which verified code can't call).
 */
function memberDifferences(plain: readonly ExpandedItem[], verifier: readonly ExpandedItem[], where: string): string[] {
  const out: string[] = [];
  const left = new Map<string, number>();
  for (const member of plain) if (!erasedLeftover(member.key)) left.set(member.key, (left.get(member.key) ?? 0) + 1);
  for (const member of verifier) {
    const count = left.get(member.key) ?? 0;
    if (count > 0) left.set(member.key, count - 1);
    else if (!member.ghost && !erasedLeftover(member.key)) out.push(`COMPILED ONLY FOR THE VERIFIER ${where} { ${short(member.key)} }  (the build compiles something else here, so what the verifier checks isn't what ships)`);
  }
  for (const [key, count] of left) for (let index = 0; index < count; index++) out.push(`COMPILED OUT UNDER THE VERIFIER ${where} { ${short(key)} }  (the build ships it and no proof sees it)`);
  return out;
}

/** What a build script says that would let it tell a verifier run from a build: the variables cargo-verus sets, or Verus's cfgs. */
const lookingForVerus = /\bRUSTC_WRAPPER\b|__VERUS|\bVERUS_|CARGO_CFG_VERUS|verus/i;

/** Why the build script at `path` is refused, or nothing when it doesn't look for the verifier. */
export async function buildScriptProblem(path: string): Promise<string | undefined> {
  const text = await readFile(path, "utf8").catch(() => undefined);
  if (text === undefined) return undefined;
  const match = lookingForVerus.exec(maskRust(text).code.replace(/\s+/g, " ") + text.replace(/\s+/g, " "));
  return match ? `BUILD SCRIPT ${path} mentions \`${match[0]}\`: a build script that can tell a verifier run from a build can hand the verifier other cfgs or code than what ships` : undefined;
}
