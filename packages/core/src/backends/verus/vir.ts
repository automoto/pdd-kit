/**
 * Reader for the VIR log Verus writes with `--log vir`, `crate.vir` in the log directory: the crate Verus verifies, as
 * Verus itself elaborated it, after macro expansion and name resolution, merged with the crates it imports, pruned,
 * and written once it passes `vir::well_formed`, where `--no-cheating` is checked, and before any SMT query. Every
 * function there has its fully resolved path (`increment::io::read_input`, see {@link readVirPath}), its mode, its typed
 * parameters, its requires and ensures as resolved expressions, its body as macros expanded it, and the attributes
 * Verus read; every `assume`, `admit` and `assume_` is an `AssertAssume` with `:is_assume true`, whatever macro wrote it,
 * and so is each `assume(has_resolved(…))` Verus's own resolution inference adds for a value that goes out of use,
 * which the reader sets apart (see inferredResolution) and the account checks with `--no-cheating`, since a macro can
 * write one that looks the same.
 *
 * The format is the derive-generated debug S-expression of `vir::ast`, an internal interface that changes with the
 * Verus release: this reader is written for the pinned release (`verusRelease`) and fails on anything that
 * doesn't look like it, a log with no closing `arch_word_bits` item (a partial write), an unbalanced or unterminated
 * form, a string escape or a path segment that release never writes, or a function that lacks a field the reader needs.
 */

import { readVirEscapes, readVirForm, readVirPathParts, readVirSegment, type VirFormScan } from "./vir-rules.ts";
import { printedText } from "../../workflows/lib/printed-path.ts";

export type VirNode = { t: "atom"; s: string } | { t: "str"; s: string } | { t: "list"; i: VirNode[] };

export class VirLogError extends Error {}

/** The value of the quoted string of `text` from `start` to `end`, its escapes undone as readVirEscapes reads them, or undefined for an escape the pinned Verus never writes. */
function stringValue(text: string, start: number, end: number): string | undefined {
  const { ok, texts, codes } = readVirEscapes(text.slice(start + 1, end - 1));
  if (!ok) return undefined;
  let value = texts[0]!;
  for (const [index, code] of codes.entries()) value += String.fromCodePoint(code) + texts[index + 1]!;
  return value;
}

/** The refusal of the quoted string of `text` from `start` to `end`, whose escapes Verus never writes. */
const escapeProblem = (text: string, start: number, end: number) => new VirLogError(`the string at offset ${start} has an escape Verus never writes: ${printedText(text.slice(start, Math.min(end, start + 200)))}`);

/** A character of the log as a refusal names it: quoted as JSON writes it, with a C1 control, which JSON leaves as it is, as {@link printedText} writes it. */
const shownCharacter = (c: string) => printedText(JSON.stringify(c));

/** Why the log can't be read where `scan` stopped, in words. */
function formProblem(text: string, scan: VirFormScan): string {
  switch (scan.problem) {
    case "unbalanced": return `an unbalanced ) at offset ${scan.at}`;
    case "string-char": return `the string that starts at offset ${scan.at} holds ${shownCharacter(text[scan.bad]!)} at offset ${scan.bad}, a character Verus writes escaped`;
    case "string-end": return `a string that starts at offset ${scan.at} never ends`;
    case "atom-char": return `${shownCharacter(text[scan.bad]!)} at offset ${scan.at} is a character Verus never writes outside a string`;
    default: return "a form is never closed";
  }
}

/**
 * Each top-level form of the S-expressions in `text`, a `(…)` list of atoms, quoted strings (unescaped) and lists, handed
 * to `onForm` as soon as it closes and kept nowhere else, so the log of a large crate is never held as one tree: the
 * shared crate of a large workspace can write a 152 MB log, whose whole tree a CI runner's Node heap doesn't hold.
 * readVirForm decides where each form ends and what its tokens are, and refuses a log the pinned Verus never writes:
 * an unbalanced or unterminated form, a string holding a character Verus writes escaped or an escape it never writes,
 * or an atom that is empty or holds a control character.
 */
export function eachVirForm(text: string, onForm: (form: VirNode) => void): void {
  let index = 0;
  while (index < text.length) {
    const scan = readVirForm(text, index);
    if (scan.problem !== "") {
      // Each string read lies before where reading stopped, so a bad escape in one is named before the problem there.
      for (const [k, kind] of scan.kinds.entries()) {
        if (kind === "str" && stringValue(text, scan.starts[k]!, scan.ends[k]!) === undefined) throw escapeProblem(text, scan.starts[k]!, scan.ends[k]!);
      }
      throw new VirLogError(formProblem(text, scan));
    }
    if (!scan.kinds.length) return;
    onForm(formNode(text, scan));
    index = scan.next;
  }
}

/**
 * The node of the form `scan` read whole: built from its last token back, each token taken off `scan`'s lists as it is
 * read, so a large form's tokens and its nodes are never both held whole. Fails on the form's first string, from its
 * start, with an escape Verus never writes.
 */
function formNode(text: string, scan: VirFormScan): VirNode {
  const { kinds, starts, ends } = scan;
  scan.depths.length = 0;
  const stack: VirNode[][] = [[]];
  let refused: VirLogError | undefined;
  for (let kind = kinds.pop(); kind !== undefined; kind = kinds.pop()) {
    const start = starts.pop()!;
    const end = ends.pop()!;
    if (kind === ")") stack.push([]);
    else if (kind === "(") {
      const items = stack.pop()!.reverse();
      stack.at(-1)!.push({ t: "list", i: items });
    } else if (kind === "atom") stack.at(-1)!.push({ t: "atom", s: text.slice(start, end) });
    else {
      const value = stringValue(text, start, end);
      if (value === undefined) refused = escapeProblem(text, start, end);
      stack.at(-1)!.push({ t: "str", s: value ?? "" });
    }
  }
  if (refused) throw refused;
  return stack[0]![0]!;
}

/** The S-expressions in `text`: each top-level form, a `(…)` list of atoms, quoted strings (unescaped) and lists. */
export function parseVir(text: string): VirNode[] {
  const forms: VirNode[] = [];
  eachVirForm(text, form => forms.push(form));
  return forms;
}

const isList = (node: VirNode | undefined): node is Extract<VirNode, { t: "list" }> => node?.t === "list";
const isAtom = (node: VirNode | undefined, text?: string): node is Extract<VirNode, { t: "atom" }> => node?.t === "atom" && (text === undefined || node.s === text);

/** A list's `:key value` pairs, from the second element on: `(Function :name (Fun …) :mode Exec …)`. */
export function fieldsOf(list: Extract<VirNode, { t: "list" }>): Map<string, VirNode> {
  const fields = new Map<string, VirNode>();
  for (let index = 1; index < list.i.length; index++) {
    const key = list.i[index]!;
    if (isAtom(key) && key.s.startsWith(":") && index + 1 < list.i.length) fields.set(key.s.slice(1), list.i[++index]!);
  }
  return fields;
}

/** The text of an atom, or undefined when the node is anything else. */
export const atomText = (node: VirNode | undefined): string | undefined => node?.t === "atom" ? node.s : undefined;

/** Where a span string, `src/../spec/increment.rs:6:1: 6:36 (#0)`, points: its file as rustc was given it, and its first line. */
export function parseSpan(span: string): { file: string; line: number; column: number; macro: boolean } {
  const found = /^(.*):(\d+):(\d+): (\d+):(\d+) \(#(\d+)\)$/.exec(span);
  return found ? { file: found[1]!, line: Number(found[2]), column: Number(found[3]), macro: found[6] !== "0" } : { file: span, line: 1, column: 1, macro: false };
}

/**
 * One segment of a path as the log prints it (`Display for Segment`, vir/src/ast_util.rs): a name in Rust's value
 * namespace bare (`read_input`), one in its type namespace as `t%io`, and either with rustc's disambiguator when rustc
 * tells it from another of one name, namespace and parent (two `const _` in one module, two `fn g` in two blocks of one
 * body), `vdis%1%_` or `tdis%1%Inner`; or a segment with no name, `ctor%` (`ctor%<n>`), `impl&%<n>`, `foreign_mod%<n>`,
 * `opaque%<n>`, `closure%<n>` or `anon_const%<n>`, kept as `text`.
 */
export type VirSegment = { namespace: "value" | "type"; name: string; disambiguator: number } | { namespace: undefined; text: string; foreign: boolean };

/** A path of the log: its crate (`crate` for Verus's own items, `vstd`, `core`, or the crate's name) and its segments. */
export type VirPath = { krate: string; segments: VirSegment[] };

/**
 * A path as the log prints it (`vir::printer::path_to_node`): the crate, then `::` and each segment, so that the root
 * module of a crate with no segment is `increment::`. A name is a Rust identifier, or one Verus makes for an item of its
 * own, which may hold `%` but never starts with one of the marks above (`clone_clause_autoderived%`, `default%…`); a
 * segment that starts with a mark and isn't that mark's shape fails, so a path is never misread.
 */
export function readVirPath(text: string): VirPath {
  const parts = readVirPathParts(text);
  if (!parts.crate) throw new VirLogError(`a path that names no crate: ${text}`);
  const segments = parts.segments.map((segment): VirSegment => {
    const read = readVirSegment(segment);
    if (read.kind === "bad") throw new VirLogError(`a path segment the pinned Verus never writes, ${JSON.stringify(segment)}, in ${text}`);
    if (read.kind === "unnamed") return { namespace: undefined, text: read.name, foreign: read.foreign };
    return { namespace: read.type ? "type" : "value", name: read.name, disambiguator: read.digits === "" ? 0 : Number(read.digits) };
  });
  return { krate: parts.krate, segments };
}

/**
 * A path as Verus's log prints it, `increment::t%io::read_input`: the identity of an item of the log, which tells apart
 * every two items Verus keeps apart. It is never a Rust name ({@link RustName}); {@link friendlyName} gives its own.
 */
export type VirPathText = string & { readonly brand: "VirPathText" };

/**
 * A name as Rust code writes it, `increment::io::read_input` or `Clone`: what the build compiles, rustc's source, a
 * person's list, and a path of the log through {@link friendlyName}. Only names of one kind are compared, so a mark
 * Verus prints never meets a Rust name.
 */
export type RustName = string & { readonly brand: "RustName" };

/** `text`, a name read from Rust code (the crate's source, a build's expansion, rustc's own source or output), as a {@link RustName}; never a path of the log. */
export const rustName = (text: string & { readonly brand?: never }): RustName => text as string as RustName;

/** The last segment of a Rust name, `Clone` for `core::clone::Clone`. */
export const lastRustSegment = (name: RustName): RustName => name.split("::").at(-1)! as RustName;

/** The path of the item `path` is in: the impl `app::impl&%0` of its method `app::impl&%0::get`. */
export const parentPath = (path: VirPathText): VirPathText => path.slice(0, path.lastIndexOf("::")) as VirPathText;

/**
 * The Rust name of a path of the log, as Verus's `path_as_friendly_rust_name` writes it and as Rust code names the item:
 * each name without its namespace or disambiguator, and a foreign block's segment left out, since Rust declares a
 * foreign item in the module around the block, so `increment::t%io::read_input` is `increment::io::read_input`. Two
 * paths Verus keeps apart (a `const _` and another, `mod m` and `fn m`) can have one Rust name, so a path of the log
 * keeps Verus's text as its identity, and this is the one way any of them meets a name read from Rust code, written by
 * a person, or printed.
 */
export function friendlyName(path: VirPathText): RustName {
  const { krate, segments } = readVirPath(path);
  return [krate, ...segments.flatMap(segment => segment.namespace === undefined ? segment.foreign ? [] : [segment.text] : [segment.name])].join("::") as RustName;
}

/** A function of the log. */
export type VirFunction = {
  /** The fully resolved path, `increment::t%io::read_input`. */
  path: VirPathText;
  /** The span of the declaration. */
  /** The span of the declaration: its file as rustc names it, and the line and column (in characters, from 1) it starts at. */
  span: { file: string; line: number; column?: number };
  owningModule: VirPathText;
  mode: string;
  itemKind: string;
  /** The path of the specification an `assume_specification` is declared by, or undefined for any other function. */
  proxy: string | undefined;
  /** Each `FunctionAttrs` field and what Verus printed for it: `true`, `false`, `None`, a number or a form's text. */
  attributes: Map<string, string>;
  /** Where each `assume`, `admit` and `assume_` in the function, whatever wrote it, is. */
  assumptions: { file: string; line: number }[];
  /**
   * Where each `assume(has_resolved(…))` that reads as Verus's own resolution inference is, which `assumptions` leaves
   * out: the log can't tell it from one a macro wrote in the crate with the same spans, which only `--no-cheating` finds.
   */
  resolutions: { file: string; line: number }[];
  /** The callees the function calls with `assume_externals_available_without_declaration`, each with the span of its call. */
  undeclaredCalls: { callee: VirPathText | undefined; file: string; line: number }[];
  /** The function's `:kind` field: `(FunctionKind TraitMethodImpl …)` for a trait impl's method. The rest of its form isn't kept. */
  kind: VirNode | undefined;
};

/** A datatype of the log; `destructor` is whether rustc finds a `Drop` impl for it, wherever and however it is written. */
export type VirDatatype = { path: VirPathText; span: { file: string; line: number }; owningModule: VirPathText; transparent: boolean; proxy: boolean; destructor: boolean };

export type VirLog = {
  functions: VirFunction[];
  datatypes: VirDatatype[];
  /** The functions Verus ignores, with their paths, vstd's and the standard library's among them. */
  externalFns: VirPathText[];
  externalTypes: VirPathText[];
  /** Each trait impl Verus knows, by its path (`app::impl&%0`), with the trait it implements. */
  traitImpls: Map<VirPathText, VirPathText>;
  /** The path of each trait Verus knows. */
  traits: Set<VirPathText>;
};

/** The text a node prints as, with each form on one line: how a path or a name reads in a message. */
export function printNode(node: VirNode): string {
  if (node.t === "atom") return node.s;
  if (node.t === "str") return `"${node.s}"`;
  return `(${node.i.map(printNode).join(" ")})`;
}

/** A node as a refusal shows it: printNode's text as {@link printedText} writes it. An atom holds no control, so each is in a string, from an escape (`\n`, `\u{9b}`) the reader read. */
const shownNode = (node: VirNode) => printedText(printNode(node));

const requiredFields = ["name", "owning_module", "mode", "item_kind", "attrs", "proxy", "require", "ensure"];

/** The atom `node` is, as a path of the log, or undefined for any other node. */
export const pathText = (node: VirNode | undefined): VirPathText | undefined => atomText(node) as VirPathText | undefined;

/** The path in `(Fun :path x)` or `(Dt Path x)`, or undefined. */
function pathOf(node: VirNode | undefined): VirPathText | undefined {
  if (!isList(node)) return undefined;
  const [head, second, third] = node.i;
  if (isAtom(head, "Fun") && isAtom(second, ":path")) return pathText(third);
  if (isAtom(head, "Dt") && isAtom(second, "Path")) return pathText(third);
  return undefined;
}

/** Each place in `node`, with the span of the nearest form around it that has one, where `visit` finds something. */
function walk(node: VirNode, span: string | undefined, visit: (list: Extract<VirNode, { t: "list" }>, parent: Extract<VirNode, { t: "list" }> | undefined, span: string | undefined) => void, parent?: Extract<VirNode, { t: "list" }>): void {
  if (!isList(node)) return;
  const own = (isAtom(node.i[0], "@") || isAtom(node.i[0], "@@")) && node.i[1]?.t === "str" ? node.i[1].s : span;
  visit(node, parent, own);
  for (const child of node.i) walk(child, own, visit, node);
}

function spanAt(span: string | undefined, fallback: { file: string; line: number }): { file: string; line: number } {
  if (span === undefined) return fallback;
  const { file, line } = parseSpan(span);
  return { file, line };
}

/** The function in a `(@ "span" (Function …))` form. */
function functionOf(form: Extract<VirNode, { t: "list" }>, spanText: string): VirFunction {
  const body = form.i[2];
  if (!isList(body)) throw new VirLogError("a Function form holds no fields");
  const fields = fieldsOf(body);
  for (const name of requiredFields) if (!fields.has(name)) throw new VirLogError(`a Function form has no :${name}`);
  const path = pathOf(fields.get("name"));
  if (path === undefined) throw new VirLogError(`a Function form's :name isn't a (Fun :path …): ${shownNode(fields.get("name")!)}`);
  const attrs = fields.get("attrs");
  if (!isList(attrs) || !isAtom(attrs.i[0], "FunctionAttrs")) throw new VirLogError(`the function ${path} has no FunctionAttrs`);
  const attributes = new Map([...fieldsOf(attrs)].map(([key, value]) => [key, printNode(value)]));
  const proxy = fields.get("proxy");
  const declared = parseSpan(spanText);
  const assumptions: VirFunction["assumptions"] = [];
  const resolutions: VirFunction["resolutions"] = [];
  const undeclaredCalls: VirFunction["undeclaredCalls"] = [];
  walk(body, spanText, (list, parent, span) => {
    const head = list.i.findIndex(item => isAtom(item, "AssertAssume"));
    if (head !== -1 && list.i.some((item, at) => isAtom(item, ":is_assume") && isAtom(list.i[at + 1], "true"))) (inferredResolution(list, span) ? resolutions : assumptions).push(spanAt(span, declared));
    if (isAtom(list.i[0], "CallTargetAttrs") && fieldsOf(list).get("assume_external_allowed") && isAtom(fieldsOf(list).get("assume_external_allowed"), "true")) {
      const callee = parent?.i.map(pathOf).find(entry => entry !== undefined);
      undeclaredCalls.push({ callee, ...spanAt(span, declared) });
    }
  });
  return {
    path, span: { file: declared.file, line: declared.line, column: declared.column }, owningModule: pathText(fields.get("owning_module")) ?? "" as VirPathText, mode: atomText(fields.get("mode")) ?? "", itemKind: printNode(fields.get("item_kind")!),
    proxy: proxy !== undefined && !isAtom(proxy, "None") ? printNode(proxy) : undefined, attributes, assumptions, resolutions, undeclaredCalls, kind: fields.get("kind"),
  };
}

/** The span and the `(> …)` form of an expression, `(@@ "span" (> …) type)`, or undefined for any other node. */
function spannedExpression(node: VirNode | undefined): { span: string; form: Extract<VirNode, { t: "list" }> } | undefined {
  if (!isList(node) || !isAtom(node.i[0], "@@") || node.i[1]?.t !== "str" || !isList(node.i[2]) || !isAtom(node.i[2].i[0], ">")) return undefined;
  return { span: node.i[1].s, form: node.i[2] };
}

/**
 * Whether the `(> AssertAssume …)` form `assume`, at `span`, is one Verus's resolution inference wrote
 * (`resolution_inference::make_assume`), not the crate: `assume(has_resolved(p))` of a place `p` that goes out of use,
 * under the `IsVariant` conditions its enum fields need, with the assume, `has_resolved` and the read of `p` all at
 * the place's own span and the read a spec read with no id (`place_to_spec_expr`'s `u64::MAX`). A macro can write one
 * that looks the same (a proc macro's tokens all have its call's span), so the account has `--no-cheating` find any
 * written in the crate (see checkResolutions in account.ts).
 */
function inferredResolution(assume: Extract<VirNode, { t: "list" }>, span: string | undefined): boolean {
  let expression = spannedExpression(fieldsOf(assume).get("expr"));
  while (expression !== undefined && isAtom(expression.form.i[1], "Logical") && isList(expression.form.i[2]) && printNode(expression.form.i[2]) === "(LogicalOp Implies)") expression = spannedExpression(expression.form.i[4]);
  if (expression === undefined || expression.span !== span || !isAtom(expression.form.i[1], "UnaryOpr") || !isList(expression.form.i[2]) || !isAtom(expression.form.i[2].i[1], "HasResolved")) return false;
  const read = spannedExpression(expression.form.i[3]);
  const kind = read === undefined ? undefined : read.form.i[3];
  return read !== undefined && read.span === span && isAtom(read.form.i[1], "ReadPlace") && isList(kind) && printNode(kind) === "(UnfinalizedReadKind :preliminary_kind (ReadKind Spec) :id 18446744073709551615)";
}

/**
 * Each atom of `node` that is a path the reader names items by, wherever it is: in `(Fun :path x)` and `(Dt Path x)`,
 * and after `:owning_module`, `:def_path` (an `impl Trait`'s type, `(Typ Opaque :def_path app::f::opaque%0 …)`),
 * `:trait_path` and `:impl_path`.
 */
function pathAtoms(node: VirNode, found: Set<VirPathText>): void {
  if (!isList(node)) return;
  const [head, second, third] = node.i;
  if (((isAtom(head, "Fun") && isAtom(second, ":path")) || (isAtom(head, "Dt") && isAtom(second, "Path"))) && isAtom(third)) found.add(third.s as VirPathText);
  for (let at = 0; at < node.i.length; at++) {
    const item = node.i[at]!;
    if ([":owning_module", ":def_path", ":trait_path", ":impl_path"].some(key => isAtom(node.i[at - 1], key)) && isAtom(item) && item.s !== "None") found.add(item.s as VirPathText);
    pathAtoms(item, found);
  }
}

/** Fails, naming it, on a path of `forms` the reader names items by that isn't written as the pinned Verus writes one ({@link readVirPath}). */
function checkPaths(form: VirNode): void {
  const found = new Set<VirPathText>();
  if (isList(form) && ["trait", "trait_impl", "external_type", "module_id", "group_id"].some(head => isAtom(form.i[0], head))) for (const item of form.i.slice(1)) if (isAtom(item)) found.add(item.s as VirPathText);
  pathAtoms(form, found);
  for (const path of found) readVirPath(path);
}

/**
 * The functions, datatypes and external items of the VIR log `text`, each by its path as Verus printed it, which tells
 * apart every two items Verus keeps apart ({@link friendlyName} gives its Rust name). Fails with a `VirLogError`, naming
 * why, on a log this reader can't be sure it read whole: it is not balanced, a string or a path isn't written as the
 * pinned Verus writes one, a function or datatype lacks a field, or it doesn't end with the `arch_word_bits` item Verus
 * writes last.
 */
export function readVirLog(text: string): VirLog {
  const log: VirLog = { functions: [], datatypes: [], externalFns: [], externalTypes: [], traitImpls: new Map(), traits: new Set() };
  let last = undefined as VirNode | undefined;
  eachVirForm(text, form => {
    last = form;
    if (!isList(form)) throw new VirLogError("a top-level form of the log isn't a list");
    checkPaths(form);
    const [head, second, third] = form.i;
    if (isAtom(head, "@") && second?.t === "str" && isList(third) && ["Function", "Datatype", "AssocTypeImpl"].some(kind => isAtom(third.i[0], kind))) {
      if (isAtom(third.i[0], "Function")) log.functions.push(functionOf(form, second.s));
      else if (isAtom(third.i[0], "Datatype")) {
        const fields = fieldsOf(third);
        const path = pathOf(fields.get("name"));
        const transparency = fields.get("transparency");
        if (path === undefined || transparency === undefined) throw new VirLogError("a Datatype form has no :name or :transparency");
        const proxy = fields.get("proxy");
        const declared = parseSpan(second.s);
        log.datatypes.push({
          path, span: { file: declared.file, line: declared.line }, owningModule: pathText(fields.get("owning_module")) ?? "" as VirPathText,
          transparent: isList(transparency) && transparency.i.some(item => isAtom(item, "WhenVisible")), proxy: proxy !== undefined && !isAtom(proxy, "None"),
          destructor: isAtom(fields.get("destructor"), "true"),
        });
      }
    } else if (isAtom(head, "external_fn")) {
      const path = pathOf(second);
      if (path === undefined) throw new VirLogError("an external_fn form names no function");
      log.externalFns.push(path);
    } else if (isAtom(head, "external_type")) {
      const path = pathText(second);
      if (path === undefined) throw new VirLogError("an external_type form names no type");
      log.externalTypes.push(path);
    } else if (isAtom(head, "trait")) {
      const path = form.i.length === 2 ? pathText(second) : undefined;
      if (path === undefined) throw new VirLogError("a trait form isn't (trait <path>)");
      log.traits.add(path);
    } else if (isAtom(head, "trait_impl")) {
      const [impl, trait] = [pathText(second), pathText(third)];
      if (impl === undefined || trait === undefined) throw new VirLogError("a trait_impl form names no impl or no trait");
      log.traitImpls.set(impl, trait);
    } else if (!["group_id", "module_id", "arch_word_bits"].some(kind => isAtom(head, kind))) {
      // `vir::printer::write_krate` writes these forms and no other; a damaged or unknown one isn't skipped.
      throw new VirLogError(`a top-level form of the log isn't one the pinned Verus writes: ${shownNode(form).slice(0, 200)}`);
    }
  });
  if (!isList(last) || !isAtom(last.i[0], "arch_word_bits")) throw new VirLogError("the log doesn't end with the arch_word_bits item Verus writes last, so it may be partial");
  return log;
}

/** A trait impl as `--log impl-names` lists it: the trait, the type it is for, and where rustc says the impl is (a derive's or a macro's own place for an impl one wrote). */
export type ImplName = { trait: RustName; self: RustName; file: string; line: number; macro: boolean };

/**
 * The trait impls of `crate.impl_names`, the file `--log impl-names` writes, by their path in `log`, the VIR log of the
 * same run: one line per impl, `<impl>   ###   <trait>   ###   <the trait's type arguments, Self first>   ###   <span>`.
 * Verus writes both from one list of the crate's trait impls, so the lines are in the order of the log's `trait_impl`
 * forms; and it names each impl and trait there by its {@link friendlyName}, which leaves out the disambiguator that
 * tells two impls in two `const _` blocks apart. So each line is the log's impl at its own place in that order, and must
 * name it and its trait. A line of another shape, or a file that doesn't list the log's impls so, fails, so a format this
 * reader doesn't know is never read as no impls, and no impl takes another's place.
 */
export function readImplNames(text: string, log: VirLog): Map<VirPathText, ImplName> {
  const impls = new Map<VirPathText, ImplName>();
  const lines = text.split("\n").filter(line => line.trim());
  const paths = [...log.traitImpls];
  if (lines.length !== paths.length) throw new VirLogError(`the impl names list ${lines.length} impl(s), and the VIR log ${paths.length}`);
  for (const [index, line] of lines.entries()) {
    const parts = line.split("   ###   ");
    if (parts.length !== 4) throw new VirLogError(`a line of the impl names isn't <impl> ### <trait> ### <types> ### <span>: ${printedText(line.slice(0, 200))}`);
    const [impl, trait, types, span] = parts as [string, string, string, string];
    const [path, traitPath] = paths[index]!;
    if (impl.trim() !== friendlyName(path) || trait.trim() !== friendlyName(traitPath)) throw new VirLogError(`line ${index + 1} of the impl names is ${printedText(impl.trim())} of ${printedText(trait.trim())}, and the VIR log's impl there is ${path} of ${traitPath}`);
    // Verus writes the types from Rust names, primitives and numbers (typ_to_diagnostic_str), never with a control
    // character, and the account prints the impl's type as it is. The span's file is a path, which is printed through printedPath.
    const control = /[\u0000-\u001f\u0080-\u009f]/.exec(types.trim());
    if (control) throw new VirLogError(`line ${index + 1} of the impl names names a type with ${shownCharacter(control[0])}, a character Verus never writes in one: ${printedText(types.trim().slice(0, 200))}`);
    let depth = 0;
    let end = types.length;
    for (let at = 0; at < types.length; at++) {
      if ("<([".includes(types[at]!)) depth++;
      else if (">)]".includes(types[at]!)) depth--;
      else if (types[at] === "," && depth === 0) { end = at; break; }
    }
    const where = parseSpan(span.trim());
    impls.set(path, { trait: rustName(trait.trim()), self: rustName(types.slice(0, end).trim()), file: where.file, line: where.line, macro: where.macro });
  }
  return impls;
}


/**
 * The traits of `log` whose every method, as the log has them, is a spec or proof function, by their paths as the log
 * prints them.
 */
function ghostTraits(log: VirLog): Set<VirPathText> {
  return new Set([...log.traits].filter(trait => {
    const methods = log.functions.filter(fn => fn.path.startsWith(`${trait}::`) && !fn.path.slice(trait.length + 2).includes("::"));
    return methods.length > 0 && methods.every(fn => fn.mode === "Spec" || fn.mode === "Proof");
  }));
}

/**
 * The Rust names of the traits of `log` whose every method, as the log has them, is a spec or proof function: a plain
 * build keeps each as a trait with no method, in the type namespace of its path.
 */
export function ghostTraitPaths(log: VirLog): Set<RustName> {
  return new Set([...ghostTraits(log)].map(friendlyName));
}

/**
 * The Rust names of the ghost items of `log` that a verifier-only `use` may import, by their full paths: every spec or
 * proof function (spec consts among them), and every trait whose methods, as the log has them, are all spec or proof
 * functions, at a path where the log holds nothing else. A `use` brings in every item at its path, in the type, value and
 * macro namespaces alike, so a path that also holds an exec function, a type, a trait with a method that runs, or a
 * function or type Verus ignores isn't ghost: importing it for the verifier alone would bring that in too. Verus prints a
 * name in the type namespace apart from one in the value namespace (`t%Get` and `Get`), and a `use` names both, so the
 * paths are compared by their Rust names.
 */
export function ghostPaths(log: VirLog): Set<RustName> {
  const traits = ghostTraits(log);
  const ghost = new Set([...log.functions.filter(fn => fn.mode === "Spec" || fn.mode === "Proof").map(fn => fn.path), ...traits].map(friendlyName));
  const runs = [
    ...log.functions.filter(fn => fn.mode !== "Spec" && fn.mode !== "Proof").map(fn => fn.path),
    ...log.datatypes.map(datatype => datatype.path),
    ...[...log.traits].filter(trait => !traits.has(trait)),
    ...log.externalFns,
    ...log.externalTypes,
  ];
  for (const path of runs) ghost.delete(friendlyName(path));
  return ghost;
}
