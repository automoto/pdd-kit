import { attributeItem, bodylessSpec, crateOf, datatypeAudited, externalAudited, functionAudited, itemKey, lineKey, piecesInOrder, trustFlagAssumes } from "./trust-list-rules.ts";
import { fieldsOf, friendlyName, parentPath, printNode, type ImplName, type RustName, type VirLog, type VirPathText } from "./vir.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

/** A piece of the verified crate that Verus's own log shows is taken on trust, or an assumption. */
export type TrustItem = {
  /** The attribute or form, `external_body`, `assume_specification`, `exec_allows_no_decreases_clause`, `external`, `assume`, … */
  id: string;
  /**
   * The fully resolved path Verus gives it, as its log prints it, which tells apart every two items Verus keeps apart:
   * two functions of one name in two modules, or in `mod m` and in `fn m`, are two pieces. It reads, and is compared
   * with a name written in Rust or by a person, as its `friendlyName`.
   */
  path: VirPathText;
  file: string;
  line: number;
  /** An unproved assumption (`assume`, `admit`, `assume_`, `assume_termination`), which is never a trusted piece; every other item is trust a person can approve. */
  assumption: boolean;
  /**
   * For a method of a trait impl Verus doesn't check, the trait's path as the log prints it (`core::t%cmp::t%PartialEq`); its TRUSTED comment
   * sits where rustc places the impl (`file` and `line`), the impl itself, or the derive or macro that wrote it
   * (`macro`). For a `Drop` impl Verus doesn't check, `core::t%ops::t%drop::t%Drop`, on the type `path`, whose impl is the one
   * the build compiles for the type's Rust name.
   */
  trait?: VirPathText;
  /** Whether rustc places the impl in a macro's expansion: a derive's, an attribute's or a macro_rules' own place. */
  macro?: boolean;
  /** The type a trait impl is for, as rustc names it. */
  implFor?: RustName;
  /**
   * Code Verus ignores (outside `verus!`, or `#[verifier::external]`) that verified code can't reach: Verus refuses a
   * call into it until it has a contract, which is then a trusted item of its own. In place, it is the crate's code no plan
   * covers, so it is reported apart and needs no line in the trust list. A method of a trait impl Verus ignores is not
   * such code: verified callers reach it through the trait, on the trait's contract.
   */
  ignored: boolean;
  detail: string;
};

/** What each trust item a `FunctionAttrs` flag adds means, by the item's id ({@link trustFlagId}). */
const trustDetails: Record<string, string> = {
  external_body: "the body is trusted, not verified",
  assume_termination: "#[verifier::assume_termination] assumes the function terminates, never a trusted piece",
  exec_allows_no_decreases_clause: "#[verifier::exec_allows_no_decreases_clause] lets the function not terminate, and --no-cheating doesn't reject it",
  integer_ring: "#[verifier::integer_ring] hands the goal to Singular, a solver nothing here pins",
  assume_compatibility_with_trait_spec: "#[verifier::assume_compatibility_with_trait_spec] takes the method as keeping its trait's specification, unchecked, and --no-cheating rejects it",
};

/**
 * What the VIR log of a crate shows Verus trusting or assuming, read from Verus's own log and nothing else: every
 * assumption the proofs rest on, wherever it is written, in the crate or in any crate the verified code links. That is
 * what `--no-cheating` rejects (`well_formed`'s checks: an `external_body` or `assume_specification` function, an
 * `assume` or `admit`, `assume_termination`, `assume_compatibility_with_trait_spec`, and a call made through
 * `assume_externals_available_without_declaration`)
 * and what it lets through (`exec_allows_no_decreases_clause`, an opaque or specified datatype, a method of a trait impl
 * Verus ignores), the project's own specs of standard-library types and functions among them. Items owned by vstd, which
 * Verus's `--no-cheating` exempts too, and the standard library's and vstd's external items are left out; code Verus
 * ignores that verified code can't reach is marked `ignored`. Each has the path Verus resolved it to, wherever and however
 * a macro wrote it.
 */
export function trustItems(log: VirLog, scope: TrustScope = {}): TrustItem[] {
  const items: TrustItem[] = [];
  const functions = new Set(log.functions.map(entry => entry.path));
  const datatypes = new Set(log.datatypes.map(entry => entry.path));
  const crate = scope.crate ?? "";
  const scoped = scope.crate !== undefined;
  for (const fn of log.functions) {
    if (!functionAudited(fn.owningModule, crate, scoped)) continue;
    const at = (id: string, assumption: boolean, detail: string, span = fn.span) => items.push({ id, path: fn.path, file: span.file, line: span.line, assumption, ignored: false, detail });
    const bodyless = bodylessSpec(fn.mode, fn.itemKind);
    for (const [flag, value] of fn.attributes) {
      const id = attributeItem(flag, value, bodyless);
      if (id === "unknown-attribute") at(id, false, value === "true" ? `Verus prints ${flag} = true, a flag this audit doesn't know, so it can't tell whether it trusts the function` : `Verus prints ${flag} = ${value}, which this audit doesn't know`);
      else if (id !== "") at(id, trustFlagAssumes(flag), trustDetails[id]!);
    }
    if (fn.proxy !== undefined) at("assume_specification", false, "the contract of a library function, taken on trust");
    for (const assumption of fn.assumptions) at("assume", true, "an assume, an admit or an assume_ in the function, however a macro wrote it, is an unproved assumption, never a trusted piece", assumption);
    for (const call of fn.undeclaredCalls.filter(entry => entry.callee === undefined || !functions.has(entry.callee))) at("assume_externals_available_without_declaration", false, `calls ${call.callee === undefined ? "a function" : friendlyName(call.callee)}, which Verus has no declaration for, through assume_externals_available_without_declaration`, call);
  }
  // The types whose Drop impl Verus checks: each verified `drop`'s impl is for the type its trait arguments name.
  const verifiedDrops = new Set(log.functions.filter(fn => fn.attributes.get("is_drop") === "true").flatMap(fn => {
    const kind = fn.kind;
    return (kind === undefined ? undefined : /:trait_typ_args \(\(Typ Datatype \(Dt Path (\S+?)\)/.exec(printNode(kind))?.[1] as VirPathText | undefined) ?? [];
  }));
  for (const datatype of log.datatypes) {
    // Who wrote the spec decides, not the type it is about: vstd's specs of the standard library's types are the
    // toolchain's, and the project's own spec of one (an `external_type_specification` of `std::net::IpAddr`) is trust.
    if (!datatypeAudited(datatype.owningModule, crate, scoped)) continue;
    if (!datatype.transparent) items.push({ id: "external_body", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, detail: "the type is opaque to Verus, an external_body, so what its functions say of it is trusted" });
    if (datatype.proxy) items.push({ id: "external_type_specification", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, detail: "an external_type_specification declares a library type on trust" });
    // A type of the crate Verus knows, which verified code can hold, with a Drop impl Verus doesn't check: its drop
    // runs wherever verified code lets such a value go. A spec of one of the crate's own types doesn't cover its drop,
    // which the crate writes too; another crate's type's drop is its spec's trust.
    if (datatype.destructor && !verifiedDrops.has(datatype.path) && (!datatype.proxy || scoped && crateOf(datatype.path) === crate)) items.push({ id: "drop", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, trait: "core::t%ops::t%drop::t%Drop" as VirPathText, detail: "the Drop impl of a type verified code can hold, which Verus ignores: it runs wherever verified code lets such a value go, unchecked" });
  }
  for (const path of log.externalFns) {
    if (!externalAudited(path, functions.has(path), crate, scoped)) continue;
    const owner = parentPath(path);
    const trait = log.traitImpls.get(owner);
    const named = scope.implNames?.get(owner);
    // Verus's log lists the impls of each trait it knows (declared in verus!, or given a spec by vstd or the project),
    // and an impl of one that Verus ignores is always trust: verified code can reach it in ways no call graph shows (an
    // `.await`, a generic function's trait bound). An impl of a trait Verus doesn't know isn't listed, and verified code
    // can't call it by name, as the pinned Verus refuses.
    if (trait !== undefined) items.push({ id: "external", path, file: named?.file ?? "", line: named?.line ?? 1, assumption: false, ignored: false, trait, ...named === undefined ? {} : { macro: named.macro, implFor: named.self }, detail: `a method of an impl of ${friendlyName(trait)}${named === undefined ? "" : ` for ${named.self}`} that Verus ignores, derived or written by hand: verified code reaching it relies on the trait's contract, which nothing checks for it` });
    else items.push({ id: "external", path, file: "", line: 1, assumption: false, ignored: true, detail: /::impl&%\d+::drop$/.test(path) ? "the drop of a Drop impl Verus ignores; when the type is one verified code can hold, its own `drop` item needs the TRUSTED comment" : "Verus ignores the function, which is declared outside verus! or marked external, and verified code can't call it without a contract" });
  }
  for (const path of log.externalTypes) {
    if (!externalAudited(path, datatypes.has(path), crate, scoped)) continue;
    items.push({ id: "external", path, file: "", line: 1, assumption: false, ignored: true, detail: "Verus ignores the type, which is declared outside verus! or marked external" });
  }
  return items;
}

/**
 * What a trust account is read for: `crate`, the name of the crate audited, whose own items alone are counted (a
 * verified crate it depends on is audited on its own); and `implNames`, where rustc places each trait impl
 * (`--log impl-names`).
 */
export type TrustScope = { crate?: string; implNames?: ReadonlyMap<string, ImplName> };

/** One line per item, for a reader: its kind, its full path as Rust names it, where it is, and what Verus does with it. */
export const describeTrustItems = (items: readonly TrustItem[]): string[] =>
  items.map(item => `${item.assumption ? "ASSUMPTION" : item.ignored ? "ignored   " : "trusted   "} ${item.id}  ${friendlyName(item.path)}  ${item.file ? `${printedPath(item.file)}:${item.line}` : "(no source location)"}  ${item.detail}`);

/**
 * Verus's account of what it trusts, compared with a trust list, as the earlier layout keeps one beside its crate: one
 * `<id> <path>` per line, such as `external_body app::io::read_input`, blank lines and `#` comments ignored, each path
 * as Rust names it. Each line is one piece: two items Verus keeps apart that Rust names alike (in `mod m` and in `fn m`)
 * need a line each. Every item Verus trusts that the list doesn't name, and every listed piece Verus doesn't trust, is
 * printed; an assumption (`assume`, `admit`, `assume_termination`) is never a trusted piece, so it differs even when
 * listed, and code Verus ignores that verified code can't reach needs no line. Gives back the comparison's heading and
 * each difference, none when both agree; the account refuses on each.
 */
export function compareTrust(items: readonly TrustItem[], expected: string, file: string): { header: string; differences: string[] } {
  const listed = new Map<string, number>();
  for (const line of expected.split("\n")) {
    const key = lineKey(line);
    if (key) listed.set(key, (listed.get(key) ?? 0) + 1);
  }
  const left = new Map(listed);
  const pieces = new Map<string, Set<string>>();
  for (const item of items) {
    if (item.assumption || item.ignored) continue;
    const key = itemKey(item.id, friendlyName(item.path));
    pieces.set(key, (pieces.get(key) ?? new Set<string>()).add(item.path));
  }
  // Each piece takes a line that names it, in the order piecesInOrder gives: the trusted ones, then code Verus ignores.
  const taken = new Map<string, boolean>();
  for (const piece of piecesInOrder(items.map(item => ({ id: item.id, name: friendlyName(item.path), path: item.path, assumption: item.assumption, ignored: item.ignored })))) {
    const count = left.get(piece.key) ?? 0;
    if (count) left.set(piece.key, count - 1);
    taken.set(piece.identity, count > 0);
  }
  const lines: string[] = [];
  for (const item of items) {
    const key = itemKey(item.id, friendlyName(item.path));
    const where = item.file ? `${printedPath(item.file)}:${item.line}` : "(no source location)";
    if (item.assumption) lines.push(`NOT LISTED ${key}  ${printedPath(item.file)}:${item.line}  an assumption is never a trusted piece`);
    else if (!item.ignored && !taken.get(itemKey(item.id, item.path))) lines.push(`NOT LISTED ${key}  ${where}${listed.has(key) ? `  (the list names it ${listed.get(key)} time(s), and Verus keeps ${pieces.get(key)!.size} item(s) of this name apart: name it once for each)` : ""}`);
  }
  for (const [key, count] of left) if (count > 0) lines.push(`LISTED BUT NOT FOUND ${key}  (the list names it${listed.get(key)! > count ? ` ${listed.get(key)} time(s), more than the ${listed.get(key)! - count} item(s) of this name Verus has` : ", and Verus doesn't trust it under that name"})`);
  return { header: `--- the trusted items compared with ${printedPath(file)}, the plan's trusted pieces`, differences: lines };
}
