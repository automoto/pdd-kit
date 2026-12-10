/**
 * Which macro rustc ran for each derive, read from rustc's own record of its macro expansions: the hygiene data that
 * `-Zunpretty=expanded,hygiene -Zverbose-internals` prints after the expanded crate. For each expansion it records the
 * kind of macro and the name the code wrote, where the code invoked it, the expansion it ran in, and the macro's
 * definition (`macro_def_id`, `def_site`); for each syntax context, the expansion that made it. The trust account
 * credits a derive's impl to the compiler only when this record shows rustc's built-in derive wrote it (see account.ts).
 * The record is rustc's debug output, read line by line by its indentation: anything else in it reads as no record, and
 * no derive is credited.
 */
import { closingBracket } from "./rust-text-rules.ts";
import { maskRust } from "./rusttext.ts";

/** A place in a source file as rustc prints a span: the file as rustc names it, the first line and column and the line and column past the end (columns count characters from 1), and whether the code itself wrote it, rather than a macro (the root syntax context, `#0`). */
export type RustSpan = { file: string; from: readonly [number, number]; to: readonly [number, number]; root: boolean };

/**
 * One macro expansion in rustc's record: its kind (`Derive`, `Attr`, `Bang`; empty for an expansion that is no macro's),
 * the macro's path as the code wrote it, spaces left out (`Clone`, `core::cmp::Eq`), the local expansion it ran in,
 * where the code invoked it, and the macro that ran: its path in its crate (`core::clone::Clone`) and its identity, its
 * definition's index and path in its crate and the place it is defined, which tells two macros of one name apart.
 */
export type Expansion = { kind: string; name: string; parent?: number; call?: RustSpan; macro?: { path: string; identity: string } };

/** rustc's record of a crate's expansions: the local expansions by their number, and for each syntax context the number of the local expansion that made it, if one did. */
export type HygieneRecord = { expansions: readonly (Expansion | undefined)[]; contexts: readonly (number | undefined)[] };

/** `probe/src/lib.rs:6:14: 6:19 (#0)`, as rustc prints a span. */
export function readSpan(text: string): RustSpan | undefined {
  const found = /^(.+):(\d+):(\d+): (\d+):(\d+) \(#(\d+)\)$/.exec(text.trim());
  if (!found) return undefined;
  return { file: found[1]!, from: [Number(found[2]), Number(found[3])], to: [Number(found[4]), Number(found[5])], root: found[6] === "0" };
}

/** The number of a local expansion as rustc prints its id (`crate0::{{expn12}}`), or none for another crate's. */
const localExpansion = (text: string) => {
  const found = /^crate0::\{\{expn(\d+)\}\}$/.exec(text.trim());
  return found ? Number(found[1]) : undefined;
};

/** The leading spaces of a line. */
const indentOf = (line: string) => line.length - line.trimStart().length;

/**
 * The fields of the debug-printed struct whose fields start at line `at`, each indented by `indent`: each field's name
 * and its value, a value spread over several lines joined with its spaces left out. It stops at the first line indented
 * less, the struct's closing brace.
 */
function fieldsAt(lines: readonly string[], at: number, indent: number): { fields: Map<string, string>; next: number } {
  const fields = new Map<string, string>();
  let index = at;
  while (index < lines.length && indentOf(lines[index]!) >= indent) {
    const line = lines[index]!;
    const found = indentOf(line) === indent ? /^\s*([a-z_]+): (.*)$/.exec(line) : null;
    if (!found) {
      index++;
      continue;
    }
    let value = found[2]!;
    index++;
    if (/[([{]$/.test(value)) {
      const parts = [value];
      while (index < lines.length && indentOf(lines[index]!) > indent) parts.push(lines[index++]!.trim());
      if (index < lines.length) parts.push(lines[index++]!.trim());
      value = parts.join("");
    }
    fields.set(found[1]!, value.replace(/,$/, ""));
  }
  return { fields, next: index };
}

/** The lines of the list named `name` directly in the record, between its `[` and its `]`, each list entry indented by 8. */
function listLines(lines: readonly string[], name: string): readonly string[] | undefined {
  const start = lines.indexOf(`    ${name}: [`);
  if (start < 0) return undefined;
  const end = lines.indexOf("    ],", start + 1);
  return end < 0 ? undefined : lines.slice(start + 1, end);
}

/** An expansion from the fields rustc prints for it. */
function expansionOf(fields: ReadonlyMap<string, string>): Expansion {
  const kind = /^Macro\((\w+),"((?:[^"\\]|\\.)*)",?\)$/.exec((fields.get("kind") ?? "").replace(/\s+/g, ""));
  const parent = localExpansion(fields.get("parent") ?? "");
  const call = readSpan(fields.get("call_site") ?? "");
  const definition = /^Some\(DefId\(\d+:(\d+) ~ (.+)\),?\)$/.exec(fields.get("macro_def_id") ?? "");
  const site = fields.get("def_site") ?? "";
  return {
    kind: kind?.[1] ?? "",
    name: kind?.[2]?.replace(/\\(.)/g, "$1") ?? "",
    ...parent === undefined ? {} : { parent },
    ...call === undefined ? {} : { call },
    ...definition === null || !readSpan(site) ? {} : { macro: { path: definition[2]!.replace(/\[[0-9a-f]+\]/g, ""), identity: `${definition[1]} ~ ${definition[2]} @ ${site.replace(/ \(#\d+\)$/, "")}` } },
  };
}

/**
 * rustc's record of its macro expansions, read from what `-Zunpretty=expanded,hygiene -Zverbose-internals` prints: the
 * last `HygieneData` comment in `output`, its local expansions in order (an entry rustc left empty reads as none), and
 * its syntax contexts in order. Undefined when there is no such record, or it doesn't read as one.
 */
export function readHygiene(output: string): HygieneRecord | undefined {
  const start = output.lastIndexOf("\n/*\nHygieneData {\n");
  if (start < 0) return undefined;
  const lines = output.slice(start + 4).split("\n");
  const local = listLines(lines, "local_expn_data");
  const contexts = listLines(lines, "syntax_context_data");
  if (local === undefined || contexts === undefined) return undefined;
  const expansions: (Expansion | undefined)[] = [];
  for (let at = 0; at < local.length;) {
    const line = local[at]!;
    if (line === "        None,") {
      expansions.push(undefined);
      at++;
    } else if (line === "        Some(" && local[at + 1] === "            ExpnData {") {
      const { fields, next } = fieldsAt(local, at + 2, 16);
      if (local[next] !== "            }," || local[next + 1] !== "        ),") return undefined;
      expansions.push(expansionOf(fields));
      at = next + 2;
    } else return undefined;
  }
  const made: (number | undefined)[] = [];
  for (let at = 0; at < contexts.length;) {
    if (contexts[at] !== "        SyntaxContextData {") return undefined;
    const { fields, next } = fieldsAt(contexts, at + 1, 12);
    if (contexts[next] !== "        },") return undefined;
    made.push(localExpansion(fields.get("outer_expn") ?? ""));
    at = next + 1;
  }
  return { expansions, contexts: made };
}

/**
 * The expansion that made the syntax context written in the hygiene comment right after `automatically_derived` in an
 * impl's attributes (`#[automatically_derived /* 442#4 *\/]`): the derive that wrote the impl.
 */
export function derivingExpansion(attributes: string, record: HygieneRecord): Expansion | undefined {
  const context = /\bautomatically_derived\s*\/\*\s*\d+#(\d+)\s*\*\/\s*\]/.exec(attributes)?.[1];
  const made = context === undefined ? undefined : record.contexts[Number(context)];
  return made === undefined ? undefined : record.expansions[made];
}

/**
 * One derive written in a `#[derive(…)]`: the path as written, spaces left out (`core::clone::Clone`), its last segment,
 * and where the path is in the code, from its first character to the one past its last.
 */
export type DeriveEntry = { path: string; name: string; start: number; end: number };

/**
 * The derives written in each `derive(…)` among the attributes of masked Rust `code` from `from` to `to` (a `cfg_attr`'s
 * among them), in order. A word that only ends in `derive` (`my_derive`) isn't one.
 */
export function deriveEntries(code: string, from: number, to: number): DeriveEntry[] {
  const entries: DeriveEntry[] = [];
  const attributes = code.slice(from, to);
  for (let found = attributes.indexOf("derive"); found >= 0; found = attributes.indexOf("derive", found + 6)) {
    if (/[A-Za-z0-9_]/.test(attributes[found - 1] ?? "") || /[A-Za-z0-9_]/.test(attributes[found + 6] ?? "")) continue;
    let open = found + 6;
    while (/\s/.test(attributes[open] ?? "")) open++;
    if (attributes[open] !== "(") continue;
    const close = closingBracket(attributes, open);
    let at = open + 1;
    for (const entry of attributes.slice(open + 1, close - 1).split(",")) {
      const lead = entry.length - entry.trimStart().length;
      const path = entry.replace(/\s+/g, "");
      if (path) entries.push({ path, name: path.split("::").at(-1)!, start: from + at + lead, end: from + at + entry.trimEnd().length });
      at += entry.length + 1;
    }
  }
  return entries;
}

/** A place in one file, from its first character's offset to the one past its last, that something there carries (`value`). */
export type Placed<T> = { start: number; end: number; value: T };

/**
 * A lookup over `places`, all in one file: for a stretch from `start` to `end`, one of the places around it (starting at
 * or before `start` and ending at or after `end`) whose value `differs` says differs, if any. It sorts the places once
 * and answers each lookup with a binary search, so `n` lookups over `m` places take time that grows as (n + m) log m.
 */
export function aroundLookup<T>(places: readonly Placed<T>[], differs: (value: T) => boolean): (start: number, end: number) => Placed<T> | undefined {
  const sorted = [...places].sort((a, b) => a.start - b.start);
  // For each prefix of the places by start, the one that differs and ends last.
  const furthest: (Placed<T> | undefined)[] = [];
  let best: Placed<T> | undefined;
  for (const place of sorted) {
    if (differs(place.value) && (best === undefined || place.end > best.end)) best = place;
    furthest.push(best);
  }
  return (start, end) => {
    let low = 0;
    let high = sorted.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sorted[middle]!.start <= start) low = middle + 1;
      else high = middle;
    }
    const found = low === 0 ? undefined : furthest[low - 1];
    return found !== undefined && found.end >= end ? found : undefined;
  };
}

/**
 * Lookups over places in many files (`places`, each with its file), grouped by file in one pass: for a stretch of a file
 * from `start` to `end` and a key `except`, one of that file's places around the stretch whose value's `key` isn't
 * `except`, if any (see aroundLookup). Each file's lookup for each `except` is built once, when first asked.
 */
export function aroundIndex<T>(places: Iterable<{ file: string } & Placed<T>>, key: (value: T) => string | undefined): (file: string, start: number, end: number, except: string) => Placed<T> | undefined {
  const byFile = new Map<string, Placed<T>[]>();
  for (const place of places) {
    let list = byFile.get(place.file);
    if (list === undefined) byFile.set(place.file, list = []);
    list.push({ start: place.start, end: place.end, value: place.value });
  }
  const lookups = new Map<string, (start: number, end: number) => Placed<T> | undefined>();
  return (file, start, end, except) => {
    const id = `${file}\0${except}`;
    let lookup = lookups.get(id);
    if (lookup === undefined) lookups.set(id, lookup = aroundLookup(byFile.get(file) ?? [], value => key(value) !== except));
    return lookup(start, end);
  };
}

/** Rust's punctuation of more than one character, the longest first, which a token is read as when its characters are written together. */
const joined = ["<<=", ">>=", "...", "..=", "::", "->", "=>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "^=", "&=", "|=", "<<", ">>", ".."];

/**
 * The tokens of Rust `text`, as far as comparing two expansions needs: each literal (a string, raw string, byte string
 * or char) as written, every character of it kept; each identifier, keyword, lifetime and number; and each piece of
 * punctuation, characters written together read as Rust's longest punctuation they make (`&&` is one token, `& &` two).
 * Comments, rustc's record's among them, and whitespace separate tokens and are left out.
 */
export function rustTokens(text: string): string[] {
  const { code, literals } = maskRust(text);
  const found: string[] = [];
  let literal = 0;
  for (let at = 0; at < code.length;) {
    while (literal < literals.length && literals[literal]!.end <= at) literal++;
    const next = literals[literal];
    if (next !== undefined && next.start === at) {
      found.push(text.slice(next.start, next.end));
      at = next.end;
      continue;
    }
    const rest = code.slice(at, at + 64);
    const word = /^(?:r#)?[\p{ID_Start}_][\p{ID_Continue}]*|^'[\p{ID_Start}_][\p{ID_Continue}]*|^[0-9][0-9A-Za-z_]*(?:\.[0-9][0-9A-Za-z_]*)?/u.exec(rest);
    if (/^\s/.test(rest)) at++;
    else if (word !== null) {
      // A word longer than the look-ahead is read to its end.
      let end = at + word[0].length;
      while (end < code.length && /[\p{ID_Continue}]/u.test(code[end]!)) end++;
      found.push(code.slice(at, end));
      at = end;
    } else {
      const punctuation = joined.find(piece => code.startsWith(piece, at)) ?? code[at]!;
      found.push(punctuation);
      at += punctuation.length;
    }
  }
  return found;
}

/**
 * Rust `text`, perhaps printed by rustc with its record (`-Zunpretty=expanded,hygiene`), as one string of its tokens
 * (see rustTokens), so that the same expansion printed with and without the record reads alike. A comma right before a
 * closing brace, which rustc's printer writes or leaves out by how it breaks lines, is left out, as it changes nothing
 * the brace closes; one inside a literal is part of the literal.
 */
export function recordFreeTokens(text: string): string {
  const found = rustTokens(text);
  return found.filter((token, index) => !(token === "," && found[index + 1] === "}")).join("\u0000");
}

/**
 * For a text with `marks` put in it (each at the offset `at` of the text before any mark was put in, `length`
 * characters long, in the order of `at`; marks at one offset in the order they sit), the offset in the text without the
 * marks of an offset in the text with them, or none for an offset inside a mark. Each answer is one binary search.
 */
export function unmarkedOffset(marks: readonly { at: number; length: number }[]): (offset: number) => number | undefined {
  const starts: number[] = [];
  const before: number[] = [];
  let shift = 0;
  for (const mark of marks) {
    starts.push(mark.at + shift);
    before.push(shift);
    shift += mark.length;
  }
  return offset => {
    let low = 0;
    let high = starts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (starts[middle]! <= offset) low = middle + 1;
      else high = middle;
    }
    if (low === 0) return offset;
    const last = low - 1;
    const end = starts[last]! + marks[last]!.length;
    return offset < end ? undefined : offset - before[last]! - marks[last]!.length;
  };
}
