import { Type, type Static } from "typebox";
import { access, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { loadNativeBinding as loadNativeModule } from "@githubnext/pdd-kit-natives/binding";
import { leavesFolder } from "../leaves-folder.ts";
import { resolveProjectRoot } from "../project-root.ts";
import { limitLine, maxSkip, validSkip } from "./ast-grep-paging.ts";
import { blankedBytes, byteSpan, byteWindow } from "./byte-rules.ts";
import { printedPath } from "../workflows/lib/printed-path.ts";

export { compareBytes } from "./byte-rules.ts";
export const DEFAULT_AST_LIMIT = 50;
const PARSE_ERROR_DISPLAY_LIMIT = 20;
const URL_RE = /^[a-z][a-z\d+.-]*:\/\//i;

export const astGrepParams = Type.Object({
  pat: Type.String({
    description:
      "One ast-grep structural pattern: the code to find, with $NAME for one node and $$$ for any run of nodes. Examples: proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }, pub fn $NAME($$$) -> ($R: $T) $$$ { $$$ }, theorem $NAME $$$, $NAME($$$) == $DEF.",
  }),
  paths: Type.Array(
    Type.String({ description: "File, directory, or glob to search. Paths are resolved relative to cwd." }),
    { minItems: 1, description: "Files, directories, or globs to search." },
  ),
  skip: Type.Optional(Type.Number({ description: "Number of matches to skip for paging. Defaults to 0." })),
});

export type AstGrepParams = Static<typeof astGrepParams>;

/** The tool's usage page inside the installed core, as an absolute path: the project an agent works in has no PDD Kit docs. */
export const astGrepDoc = fileURLToPath(new URL("../../docs/ast-grep.md", import.meta.url));

/** How `ast_grep` presents itself to a model: the same name, text and parameters in every agent and over MCP. */
export const astGrepTool = {
  name: "ast_grep",
  label: "AST Grep",
  description: [
    "Find code by its syntax tree, not its text. Reach for it before grep or reading files one by one when the question is structural: every definition, call or annotation of a kind, or a shape that spans lines. Use text search for names in comments, strings or prose.",
    "`$NAME` binds one node and `$$$` any run of nodes (`$$$ARGS` captures it). Each file's extension picks its language; the pattern must parse as code of that language. A pattern matches only the modifiers, generics and return type it spells out, so search each form to find them all. The result opens with the total, so it also answers how many; a parse issue names the file's first bad line, and matches elsewhere in that file still count. Patterns for the formal languages:",
    "- Verus (.rs): `proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }` finds those without `pub` or generics; for every one, also run `pub proof fn $NAME($$$) requires $$$ ensures $$$ { $$$ }` and `proof fn $NAME<$$$T>($$$) requires $$$ ensures $$$ { $$$ }`. `assert($E) by ($SOLVER)`",
    "- Lean (.lean): `theorem $NAME $$$`, `@[simp] $DECL`",
    "- F* (.fst, .fsti): `val $NAME : $TYPE`; Pulse, an F* file with a `#lang-pulse` line: `fn $NAME $$$ requires $PRE ensures $POST { $$$ }`",
    "- TLA+ (.tla): `$NAME($$$) == $DEF`, `Spec == $INIT /\\ [][$NEXT]_$VARS`",
    "- Dafny (.dfy): `lemma $NAME($$$) ensures $$$ { $$$ }`",
    "- C (.c): `$RET $NAME($$$) { $$$ }`; C# (.cs): `Pal.Invariant($COND)`; TypeScript (.ts): `export function $NAME($$$): $RET { $$$ }`",
    "Every language: astro, bash, c, cmake, cpp, csharp, dafny, dart, clojure, css, diff, dockerfile, emacs-lisp, elixir, erlang, fstar, fortran, go, graphql, haskell, hcl, html, ini, java, javascript, json, just, julia, kotlin, lean, lua, make, markdown, nix, objc, ocaml, odin, perl, php, powershell, protobuf, pulse, python, r, regex, ruby, scala, solidity, sql, starlark, svelte, swift, toml, tlaplus, tsx, typescript, verilog, vue, xml, yaml, and zig. Rust files use the Verus grammar, a superset of Rust. Results are grouped by file with captures and non-fatal parse diagnostics.",
  ].join("\n"),
  promptSnippet:
    `Search code structurally with ast_grep before grep: every definition, call or annotation of a kind, or a shape that spans lines, in Verus, Lean, F*/Pulse, TLA+, Dafny, C, C#, TypeScript and more. Its usage is in ${astGrepDoc}.`,
  promptGuidelines: [
    "Use ast_grep before grep or read sweeps when the question is structural: every definition, call or annotation of a kind, entrypoints, or a construct that spans lines. Paths may be files, directories, globs, or multiple explicit targets; missing targets are ignored when another target survives.",
    "`pat` is one AST pattern per call. `$NAME` captures one whole AST node; `$_` matches one node without binding; `$$$NAME` captures zero or more AST nodes; `$$$` matches zero or more nodes without binding. Metavariable names are uppercase, and reusing a metavariable requires identical code at each occurrence. In CSS and Nix, `$_` is read as literal text: name it instead.",
    "Patterns must parse as one valid AST node for each inferred language. Patterns compile independently per language, so a compile failure for one language is a non-fatal parse issue and does not discard successful matches from another language.",
    "Supported languages are listed in the tool description. Rust uses the Verus grammar as a strict superset, including ordinary functions and Verus code inside `verus! { ... }`.",
    "Parse errors are non-fatal and reported in details and output; treat parse issues as a query/scope problem before concluding there are no matches. Syntax-error trees remain searchable.",
    "Use `skip` to page globally sorted results after a default cap of 50 matches. A result-limit notice is not a tool failure; narrow paths or page with skip.",
  ],
  parameters: astGrepParams,
} as const;

/**
 * Optional result metadata, mirroring upstream's `details.meta`.
 *
 * Only the facts this tool can stand behind are recorded. Upstream can suggest
 * a larger limit because its caller may raise one; `ast_grep` here exposes no
 * limit input, so a suggested limit would be a number nothing can act on.
 */
export interface AstGrepOutputMeta {
  limits?: {
    resultLimit?: { reached: number };
  };
}

export interface AstGrepToolDetails {
  matchCount: number;
  /** Every match, on every page; `matchCount` is this page's. */
  totalMatches: number;
  fileCount: number;
  filesSearched: number;
  limitReached: boolean;
  parseErrors: Array<{ path: string; message: string }>;
  parseErrorsTotal: number;
  scopePath?: string;
  searchPath?: string;
  cwd?: string;
  files?: string[];
  fileMatches?: Array<{ path: string; count: number }>;
  displayContent?: string;
  meta?: AstGrepOutputMeta;
}

declare const utf8Bytes: unique symbol;

/**
 * A position in a file as the native search reports it: a count of the file's UTF-8 bytes, never an index into a
 * JavaScript string, which counts UTF-16 code units. It is a branded bigint, not a number, so no string method or
 * index takes one and no arithmetic with a number compiles: it meets a string only through `textOfBytes` and
 * `blankBytes`, which read the string's UTF-8 bytes. Two compare as bigints do (`<`, `===`), and `compareBytes` orders
 * them for a sort.
 */
export type ByteOffset = bigint & { readonly [utf8Bytes]: true };

/** The offset of the byte the native search counted as `count`, at the one place its numbers come in. */
const byteOffset = (count: number) => BigInt(count) as ByteOffset;

/** The first byte of a file. */
export const fileStart = byteOffset(0);

/** The part of `text`, or of a file's `bytes`, from byte `start` to byte `end` (or its end), read as UTF-8. */
export function textOfBytes(text: string | Uint8Array, start: ByteOffset, end?: ByteOffset): string {
  const bytes = typeof text === "string"
    ? Buffer.from(text, "utf8")
    : Buffer.from(text.buffer, text.byteOffset, text.byteLength);
  const length = BigInt(bytes.length);
  const window = byteWindow(length, start, end ?? length);
  return bytes.subarray(Number(window.from), Number(window.to)).toString("utf8");
}

/** The offset `count` bytes after `offset`. */
export const bytesLater = (offset: ByteOffset, count: number) => offset + BigInt(count) as ByteOffset;

/** How many bytes `blankBytes` hands `blankedBytes` at once, so a long range never becomes one long array of numbers. */
const blankChunkBytes = 1 << 20;

/**
 * `text` with each byte range of `ranges` made spaces, its line breaks kept, read over its UTF-8 bytes. When every range
 * starts and ends between characters, as a match the native search gave for `text` does, every other byte stays where
 * it was, so the search's offsets for `text` hold for the result too. A range that splits a character leaves bytes that
 * decode as U+FFFD.
 */
export function blankBytes(text: string, ranges: readonly (readonly [ByteOffset, ByteOffset])[]): string {
  const bytes = Buffer.from(text, "utf8");
  const length = BigInt(bytes.length);
  for (const [start, end] of ranges) {
    const span = byteSpan(length, start, end);
    for (let at = Number(span.from); at < Number(span.to); at += blankChunkBytes) {
      const piece = bytes.subarray(at, Math.min(at + blankChunkBytes, Number(span.to)));
      piece.set(blankedBytes([...piece]));
    }
  }
  return bytes.toString("utf8");
}

interface NativeAstGrepMatch {
  path: string;
  text: string;
  byteStart: number;
  byteEnd: number;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  metaVariables?: Record<string, string>;
}

interface NativeAstGrepResult {
  matches: NativeAstGrepMatch[];
  filesSearched: number;
  limitReached: boolean;
  parseErrors: Array<{ path: string; message: string }>;
  /** Every match, on every page. */
  totalMatches: number;
  /** The files with a match, on every page. */
  filesWithMatches: number;
}

/**
 * What the native search looks for: `patterns`, or nodes of `kinds` with their `fields` named. With `selector`, each
 * pattern is code around a node of that kind, which is what matches.
 */
type Query = { patterns: string[]; paths: string[]; kinds?: string[]; fields?: string[]; selector?: string; roots?: string[] };

type NativeBinding = {
  astGrep(
    options: Query & { limit: number; offset: number },
    signal?: object | null,
  ): Promise<NativeAstGrepResult>;
};

export class ToolError extends Error {
  readonly reason: string | undefined;

  constructor(message: string, options: { readonly reason?: string } = {}) {
    super(message);
    this.name = "ToolError";
    this.reason = options.reason;
  }
}

/** A structural match as code reads it: the file, the matched text, the bytes it spans, the line it starts on and the named captures. */
export type StructuralMatch = Pick<NativeAstGrepMatch, "path" | "text" | "startLine" | "metaVariables"> & {
  byteStart: ByteOffset;
  byteEnd: ByteOffset;
};

type StructuralMatches = Promise<{ matches: StructuralMatch[]; parseErrors: NativeAstGrepResult["parseErrors"] }>;

/**
 * Every match of any of `patterns` in the files `paths` name, page after page, with the parse errors the search
 * reported. With `selector`, each pattern is code around a node of that kind, which is what matches: C's every call is
 * `void f(void) { $F($$$); }` with `call_expression`, since a bare `$F($$$)` parses as a declaration.
 */
export async function structuralMatches(
  patterns: readonly string[],
  paths: readonly string[],
  signal?: AbortSignal,
  selector?: string,
): StructuralMatches {
  const query = { patterns: [...patterns], paths: [...paths] };
  return await everyPage(selector === undefined ? query : { ...query, selector }, signal);
}

/**
 * Every node of one of `kinds` in the files `paths` name, such as each `method_declaration`, whatever modifiers it
 * has, which a pattern would have to spell out. Each match's `metaVariables` holds, under each of `fields`, the text of
 * that field, or else of its children of that kind, one a line. A kind a file's language lacks rejects the search.
 */
export async function nodesOfKinds(
  kinds: readonly string[],
  fields: readonly string[],
  paths: readonly string[],
  signal?: AbortSignal,
): StructuralMatches {
  return await everyPage({ patterns: [], kinds: [...kinds], fields: [...fields], paths: [...paths] }, signal);
}

async function everyPage(query: Query, signal?: AbortSignal): StructuralMatches {
  const native = await loadNativeBinding();
  const matches: StructuralMatch[] = [];
  const parseErrors: NativeAstGrepResult["parseErrors"] = [];
  for (let offset = 0; ; ) {
    const page = await native.astGrep({ ...query, limit: 1_000, offset }, signal);
    // The native search's byte counts become offsets here, the one place they come in.
    matches.push(...page.matches.map(({ path, text, startLine, metaVariables, byteStart, byteEnd }) => ({
      path, text, startLine, ...metaVariables ? { metaVariables } : {},
      byteStart: byteOffset(byteStart), byteEnd: byteOffset(byteEnd),
    })));
    if (offset === 0) parseErrors.push(...page.parseErrors);
    if (!page.limitReached || page.matches.length === 0) return { matches, parseErrors };
    offset += page.matches.length;
  }
}

/** What `ast_grep` returns: its text for the model, and the counts behind it for an agent's UI. */
export interface AstGrepToolResult {
  content: [{ type: "text"; text: string }];
  details: AstGrepToolDetails;
}

/**
 * Runs one `ast_grep` call in `cwd`. Bad input, a path outside the local file system and a missing native module throw
 * a `ToolError` whose message is written for the model; an agent's tool framework reports it as the call's error. With
 * `roots`, the search skips any file whose real path is outside them, symbolic links included.
 */
export async function runAstGrep(
  params: AstGrepParams,
  { cwd, signal, roots }: { cwd: string; signal?: AbortSignal; roots?: readonly string[] },
): Promise<AstGrepToolResult> {
  const pat = validatePattern(params.pat);
  const skip = validateSkip(params.skip);
  const scope = await validateAndResolvePaths(params.paths, cwd);
  const native = await loadNativeBinding();
  const nativeResult = await native.astGrep(
    {
      patterns: [pat],
      paths: scope.paths,
      limit: DEFAULT_AST_LIMIT,
      offset: skip,
      ...roots ? { roots: [...roots] } : {},
    },
    signal,
  );
  return formatResult(nativeResult, cwd, await realpath(cwd).catch(() => cwd), scope, skip);
}

/** One line for an agent's UI after a call: this page's matches and the files they are in. */
export function astGrepSummary(details: AstGrepToolDetails): string {
  return `${details.matchCount} matches in ${details.fileCount} files`;
}

/** Depth cap for walking a native load-error `cause` chain. */
const LOAD_ERROR_CAUSE_LIMIT = 12;

/**
 * Flatten a native binding load failure into a single diagnostic string.
 *
 * The napi-rs loader reports only a generic "Cannot find native binding"
 * message at the top level and hangs every per-candidate failure off the
 * `cause` chain, so reading `error.message` alone discards the paths that
 * were actually attempted. Walk the chain and keep each distinct message.
 *
 * Guards against cycles and self-referential causes, which are cheap to
 * produce because `@napi-rs/cli` 3.7.x built its chain by mutating `cause`
 * on the caught errors in place.
 */
export function describeNativeLoadFailure(error: unknown): string {
  const messages: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;

  while (current !== null && current !== undefined && messages.length < LOAD_ERROR_CAUSE_LIMIT) {
    if (typeof current === "object" && seen.has(current)) break;
    if (typeof current === "object") seen.add(current);

    let message: string;
    try {
      message = current instanceof Error ? current.message : String(current);
    } catch {
      message = "Unknown error";
    }
    message = message.trim();

    // napi-rs repeats an identical message across sibling candidates; keeping
    // only distinct ones keeps the surfaced error readable.
    if (message.length > 0 && !messages.includes(message)) messages.push(message);

    current = current instanceof Error ? current.cause : undefined;
  }

  return messages.length > 0 ? messages.join(" <- caused by: ") : "Unknown error";
}

/**
 * The native module, from this checkout's build or the installed platform package. A tool call never builds:
 * `npm run build:native` or an installer does that before any session starts.
 */
async function loadNativeBinding(): Promise<NativeBinding> {
  try {
    return (await loadNativeModule()) as NativeBinding;
  } catch (error) {
    throw new ToolError(`ast_grep has no native module. ${describeNativeLoadFailure(error)}`);
  }
}

function validatePattern(value: string): string {
  const pat = value.trim();
  if (pat.length === 0) throw new ToolError("ast_grep pat must not be empty");
  return pat;
}

function validateSkip(value: number | undefined): number {
  if (value === undefined) return 0;
  // Number.isFinite refuses a skip that isn't a number before Math.floor could read it as one, and a fraction past the
  // maximum fails on its own value. The skip rule is proved over integers, so it's asked of the floored skip, once
  // that is a safe integer.
  if (!Number.isFinite(value) || value > maxSkip) {
    throw new ToolError(`ast_grep skip must be a number from 0 to ${maxSkip}`);
  }
  const skip = Math.floor(value);
  if (!Number.isSafeInteger(skip) || !validSkip(skip)) {
    throw new ToolError(`ast_grep skip must be a number from 0 to ${maxSkip}`);
  }
  return skip;
}

interface ResolvedAstScope {
  paths: string[];
  scopePath: string;
  searchPath: string;
}

async function validateAndResolvePaths(paths: string[], cwd: string): Promise<ResolvedAstScope> {
  if (!Array.isArray(paths) || paths.length === 0) {
    throw new ToolError("ast_grep paths must contain at least one path");
  }
  const resolved: string[] = [];
  const missing: string[] = [];
  const scopePaths: string[] = [];
  const projectRoot = await resolveProjectRoot(cwd);
  for (const original of paths) {
    const path = original.trim();
    if (path.length === 0) throw new ToolError("ast_grep paths must not contain empty entries");
    if (URL_RE.test(path)) throw new ToolError(`ast_grep searches local files, not URLs: ${printedPath(path)}`);
    const absolute = isAbsolute(path) ? path : resolve(cwd, path);
    scopePaths.push(path);

    const projectRelative = relative(projectRoot, absolute).replace(/\\/g, "/");
    if (projectRelative === ".pdd-kit" || projectRelative.startsWith(".pdd-kit/")) {
      throw new ToolError("ast_grep does not search project state directories.");
    }
    if (hasGlob(path)) {
      const base = globBase(absolute);
      if (!(await pathExists(base))) {
        missing.push(path);
        continue;
      }
      resolved.push(normalizeForNative(absolute));
    } else {
      if (!(await pathExists(absolute))) {
        missing.push(path);
        continue;
      }
      resolved.push(absolute);
    }
  }
  if (resolved.length === 0) {
    throw new ToolError(`ast_grep path does not exist: ${printedPath(missing[0] ?? scopePaths[0] ?? "")}`);
  }
  return {
    paths: resolved,
    scopePath: scopePaths.join(", "),
    searchPath: commonSearchPath(resolved),
  };
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function hasGlob(value: string): boolean {
  return /[*?[{]/.test(value);
}

/** The part of a path before its first component with a glob character: the folder a glob search walks. */
export function globBase(value: string): string {
  const parts = value.split(/[\\/]/);
  const baseParts: string[] = [];
  for (const part of parts) {
    if (hasGlob(part)) break;
    baseParts.push(part);
  }
  const base = baseParts.join(sep);
  return base.length === 0 ? sep : base;
}

function normalizeForNative(value: string): string {
  return value.split(sep).join("/");
}

export function commonSearchPath(paths: string[]): string {
  if (paths.length === 1) return hasGlob(paths[0]!) ? globBase(paths[0]!) : paths[0]!;
  const roots = paths.map((path) => (hasGlob(path) ? globBase(path) : path));
  const first = roots[0]!.split(/[\\/]/);
  let length = first.length;
  for (const root of roots.slice(1)) {
    const parts = root.split(/[\\/]/);
    const mismatch = parts.findIndex((part, index) => part !== first[index]);
    const shared = mismatch === -1 ? Math.min(first.length, parts.length) : mismatch;
    length = Math.min(length, shared);
  }
  if (length === 0) return sep;
  const common = first.slice(0, length).join(sep);
  return common || sep;
}

async function formatResult(
  nativeResult: NativeAstGrepResult,
  cwd: string,
  realCwd: string,
  scope: ResolvedAstScope,
  skip: number,
): Promise<AstGrepToolResult> {
  const grouped = new Map<string, NativeAstGrepMatch[]>();
  for (const match of nativeResult.matches) {
    const path = displayPath(match.path, cwd, realCwd);
    const list = grouped.get(path) ?? [];
    list.push(match);
    grouped.set(path, list);
  }

  const normalizedErrors = dedupeParseErrors(nativeResult.parseErrors, cwd, realCwd);
  const parseErrorsTotal = normalizedErrors.length;
  const parseErrors = normalizedErrors.slice(0, PARSE_ERROR_DISPLAY_LIMIT);
  // Native search sorts by path before paging. Sorting each page again by locale can split a file's matches around another file.
  const files = [...grouped.keys()];
  const fileMatches = files.map((path) => ({ path, count: grouped.get(path)?.length ?? 0 }));
  const details: AstGrepToolDetails = {
    matchCount: nativeResult.matches.length,
    totalMatches: nativeResult.totalMatches,
    fileCount: grouped.size,
    filesSearched: nativeResult.filesSearched,
    limitReached: nativeResult.limitReached,
    parseErrors,
    parseErrorsTotal,
    scopePath: scope.scopePath,
    searchPath: scope.searchPath,
    cwd,
    files,
    fileMatches,
  };
  if (nativeResult.limitReached) {
    details.meta = { limits: { resultLimit: { reached: DEFAULT_AST_LIMIT } } };
  }

  const sections: string[] = [];
  const { totalMatches, filesWithMatches } = nativeResult;
  if (totalMatches === 0) {
    sections.push(
      parseErrors.length > 0
        ? "No matches found. Parse issues mean the query may be mis-scoped; narrow paths before concluding absence."
        : "No matches found",
    );
  } else {
    // The total comes first, so a question of how many is answered without paging or counting, even past the last page.
    const total = `${totalMatches} ${totalMatches === 1 ? "match" : "matches"} in ${filesWithMatches} ${filesWithMatches === 1 ? "file" : "files"}`;
    sections.push(nativeResult.matches.length === 0 ? `${total}; nothing at skip ${skip}` : total);
    for (const file of files) {
      sections.push(`[${file}]`);
      for (const match of grouped.get(file) ?? []) {
        const lines = splitMatchLines(match.text);
        lines.forEach((line, index) => {
          sections.push(`${index === 0 ? `*${match.startLine}|` : " "}${line}`);
        });
        const meta = formatMeta(match.metaVariables ?? {});
        if (meta) sections.push(`meta: ${meta}`);
      }
    }
  }

  if (nativeResult.limitReached) sections.push(limitLine(skip, nativeResult.matches.length, nativeResult.totalMatches));
  if (parseErrors.length > 0) {
    sections.push("Parse errors (non-fatal):");
    for (const error of parseErrors) sections.push(`- ${error.path}: ${error.message}`);
    if (parseErrorsTotal > parseErrors.length) {
      sections.push(`- ... ${parseErrorsTotal - parseErrors.length} more parse errors omitted`);
    }
  }
  const displayContent = sections.join("\n");
  details.displayContent = displayContent;
  return { content: [{ type: "text", text: displayContent }], details };
}

function dedupeParseErrors(
  errors: Array<{ path: string; message: string }>,
  cwd: string,
  realCwd: string,
): Array<{ path: string; message: string }> {
  const deduped: Array<{ path: string; message: string }> = [];
  const seen = new Set<string>();
  for (const error of errors) {
    const path = displayPath(error.path, cwd, realCwd);
    const message = normalizeParseErrorMessage(error.message, error.path, path);
    const key = `${path}\u0000${message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push({ path, message });
  }
  return deduped;
}

function normalizeParseErrorMessage(message: string, absolutePath: string, display: string): string {
  let normalized = message.trim().replace(/\r\n/g, "\n");
  for (const prefix of [`${absolutePath}: `, `${display}: `]) {
    if (normalized.startsWith(prefix)) {
      normalized = normalized.slice(prefix.length).trim();
      break;
    }
  }
  return normalized;
}

/**
 * `path` relative to the working folder when it is inside it. The native search names files by their real paths, so
 * the working folder's real path counts too: a symbolic link (macOS's /var), or a Windows short name (RUNNER~1).
 */
function displayPath(path: string, cwd: string, realCwd: string): string {
  for (const base of [cwd, realCwd]) {
    const rel = relative(base, path);
    if (rel && !leavesFolder(rel)) return rel.replace(/\\/g, "/");
  }
  return path;
}

function splitMatchLines(value: string): string[] {
  const lines = value.split(/\r?\n/);
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return lines;
}

function formatMeta(meta: Record<string, string>): string {
  return Object.entries(meta)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join(", ");
}
