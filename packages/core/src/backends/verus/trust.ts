import { fieldsOf, friendlyName, isVstdPath, parentPath, printNode, type ImplName, type RustName, type VirLog, type VirPathText } from "./vir.ts";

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

/**
 * The `FunctionAttrs` flags that are proof strategy or Verus's modelling of the function, and never trust; and
 * `no_cheating_trusted`, which `#[verus::trusted]` sets to let `--no-cheating` accept the function's assumptions, each of
 * which this account lists on its own, and which changes nothing Verus checks without that flag.
 */
const benignAttributes: ReadonlySet<string> = new Set([
  "inline", "broadcast_forall", "broadcast_forall_only", "no_auto_trigger", "bit_vector", "atomic", "is_decrease_by", "check_recommends", "nonlinear", "spinoff_prover", "memoize",
  "print_zero_args", "print_as_method", "prophecy_dependent", "size_of_broadcast_proof", "is_type_invariant_fn", "is_unsafe", "impls_cannot_extend_spec", "is_async", "is_drop", "has_trivial_clone",
  "no_cheating_trusted",
]);
/** The `FunctionAttrs` fields that aren't flags: a function or a set of places, a number, or none. */
const structuralAttributes: ReadonlySet<string> = new Set(["auto_ext_equal", "autospec", "rlimit"]);

/** The crates whose own items the log holds and nothing here reports: the standard library's and vstd's. */
const toolchainRoots: ReadonlySet<string> = new Set(["std", "core", "alloc", "vstd", "verus_builtin", "verus_builtin_macros", "verus_state_machines_macros"]);
const isToolchainPath = (path: string) => toolchainRoots.has(path.split("::")[0]!);

/** The `FunctionAttrs` flags that are trust, by their name, and whether each is an unproved assumption. */
const trustFlags: Record<string, { id: string; assumption: boolean; detail: string }> = {
  is_external_body: { id: "external_body", assumption: false, detail: "the body is trusted, not verified" },
  exec_assume_termination: { id: "assume_termination", assumption: true, detail: "#[verifier::assume_termination] assumes the function terminates, never a trusted piece" },
  exec_allows_no_decreases_clause: { id: "exec_allows_no_decreases_clause", assumption: false, detail: "#[verifier::exec_allows_no_decreases_clause] lets the function not terminate, and --no-cheating doesn't reject it" },
  integer_ring: { id: "integer_ring", assumption: false, detail: "#[verifier::integer_ring] hands the goal to Singular, a solver nothing here pins" },
  assume_compatibility_with_trait_spec: { id: "assume_compatibility_with_trait_spec", assumption: false, detail: "#[verifier::assume_compatibility_with_trait_spec] takes the method as keeping its trait's specification, unchecked, and --no-cheating rejects it" },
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
  const ours = (path: string) => scope.crate === undefined || path.split("::")[0] === scope.crate;
  for (const fn of log.functions) {
    if (isVstdPath(fn.owningModule) || !ours(fn.owningModule)) continue;
    const at = (id: string, assumption: boolean, detail: string, span = fn.span) => items.push({ id, path: fn.path, file: span.file, line: span.line, assumption, ignored: false, detail });
    for (const [flag, value] of fn.attributes) {
      if (value !== "true") {
        if (value !== "false" && !structuralAttributes.has(flag) && !benignAttributes.has(flag) && !(flag in trustFlags)) at("unknown-attribute", false, `Verus prints ${flag} = ${value}, which this audit doesn't know`);
        continue;
      }
      const trust = trustFlags[flag];
      // A spec function with no body Verus may read (`uninterp spec fn`, or `external_body` on a spec fn) is uninterpreted:
      // it states nothing, so it assumes nothing; what the proofs assume of it is in the contracts that mention it. A
      // const or a static is another matter, whatever mode Verus gives it: code that runs reads its value.
      if (flag === "is_external_body" && fn.mode === "Spec" && /^\(ItemKind Function\b/.test(fn.itemKind)) continue;
      if (trust) at(trust.id, trust.assumption, trust.detail);
      else if (!benignAttributes.has(flag)) at("unknown-attribute", false, `Verus prints ${flag} = true, a flag this audit doesn't know, so it can't tell whether it trusts the function`);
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
    if (isVstdPath(datatype.owningModule) || isToolchainPath(datatype.owningModule) || !ours(datatype.owningModule)) continue;
    if (!datatype.transparent) items.push({ id: "external_body", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, detail: "the type is opaque to Verus, an external_body, so what its functions say of it is trusted" });
    if (datatype.proxy) items.push({ id: "external_type_specification", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, detail: "an external_type_specification declares a library type on trust" });
    // A type of the crate Verus knows, which verified code can hold, with a Drop impl Verus doesn't check: its drop
    // runs wherever verified code lets such a value go. A spec of one of the crate's own types doesn't cover its drop,
    // which the crate writes too; another crate's type's drop is its spec's trust.
    if (datatype.destructor && !verifiedDrops.has(datatype.path) && (!datatype.proxy || datatype.path.split("::")[0] === scope.crate)) items.push({ id: "drop", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, trait: "core::t%ops::t%drop::t%Drop" as VirPathText, detail: "the Drop impl of a type verified code can hold, which Verus ignores: it runs wherever verified code lets such a value go, unchecked" });
  }
  for (const path of log.externalFns) {
    if (isToolchainPath(path) || functions.has(path) || !ours(path)) continue;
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
    if (isToolchainPath(path) || datatypes.has(path) || !ours(path)) continue;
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
  items.map(item => `${item.assumption ? "ASSUMPTION" : item.ignored ? "ignored   " : "trusted   "} ${item.id}  ${friendlyName(item.path)}  ${item.file ? `${item.file}:${item.line}` : "(no source location)"}  ${item.detail}`);

/** The line `trust --expect` ends with when Verus's trust account is exactly the list of trusted pieces. */
export const trustMatches = (file: string) => `trust account: matches ${file}`;

/**
 * Verus's account of what it trusts, compared with a trust list, as the earlier layout keeps one beside its crate: one
 * `<id> <path>` per line, such as `external_body app::io::read_input`, blank lines and `#` comments ignored, each path
 * as Rust names it. Each line is one piece: two items Verus keeps apart that Rust names alike (in `mod m` and in `fn m`)
 * need a line each. Every item Verus trusts that the list doesn't name, and every listed piece Verus doesn't trust, is
 * printed; an assumption (`assume`, `admit`, `assume_termination`) is never a trusted piece, so it differs even when
 * listed, and code Verus ignores that verified code can't reach needs no line. The last line is {@link trustMatches}
 * only when both agree.
 */
export function compareTrust(items: readonly TrustItem[], expected: string, file: string): string[] {
  const listed = new Map<string, number>();
  for (const line of expected.split("\n")) {
    const key = line.replace(/#.*/, "").trim().split(/\s+/).join(" ");
    if (key) listed.set(key, (listed.get(key) ?? 0) + 1);
  }
  const left = new Map(listed);
  const pieces = new Map<string, Set<string>>();
  for (const item of items) {
    if (item.assumption || item.ignored) continue;
    const key = `${item.id} ${friendlyName(item.path)}`;
    pieces.set(key, (pieces.get(key) ?? new Set<string>()).add(item.path));
  }
  // Each piece takes a line that names it: the trusted ones first, then code Verus ignores, which may be listed too.
  const taken = new Map<string, boolean>();
  for (const item of [...items.filter(entry => !entry.ignored), ...items.filter(entry => entry.ignored)]) {
    if (item.assumption || taken.has(`${item.id} ${item.path}`)) continue;
    const key = `${item.id} ${friendlyName(item.path)}`;
    const count = left.get(key) ?? 0;
    if (count) left.set(key, count - 1);
    taken.set(`${item.id} ${item.path}`, count > 0);
  }
  const lines = [`--- the trusted items compared with ${file}, the plan's trusted pieces`];
  for (const item of items) {
    const key = `${item.id} ${friendlyName(item.path)}`;
    const where = item.file ? `${item.file}:${item.line}` : "(no source location)";
    if (item.assumption) lines.push(`NOT LISTED ${key}  ${item.file}:${item.line}  an assumption is never a trusted piece`);
    else if (!item.ignored && !taken.get(`${item.id} ${item.path}`)) lines.push(`NOT LISTED ${key}  ${where}${listed.has(key) ? `  (the list names it ${listed.get(key)} time(s), and Verus keeps ${pieces.get(key)!.size} item(s) of this name apart: name it once for each)` : ""}`);
  }
  for (const [key, count] of left) if (count > 0) lines.push(`LISTED BUT NOT FOUND ${key}  (the list names it${listed.get(key)! > count ? ` ${listed.get(key)} time(s), more than the ${listed.get(key)! - count} item(s) of this name Verus has` : ", and Verus doesn't trust it under that name"})`);
  lines.push(lines.length === 1 ? trustMatches(file) : `trust account: DIFFERS from ${file}`);
  return lines;
}
