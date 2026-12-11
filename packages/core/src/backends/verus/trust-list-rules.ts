/**
 * The rules the Verus trust list check decides by, on plain values: which items of Verus's log the account reports,
 * which attributes are trust, the key each reported piece and each line of a trust list is matched by, and the order the
 * pieces take lines in. trust.ts reads the log and prints the lines; this file only decides, so LemmaScript proves it.
 */

/** The crate a path of Verus's log is in: its text before the first `::`, or the whole path when it has none. */
export function crateOf(path: string): string {
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result === (path.indexOf("::") < 0 ? path : path.slice(0, path.indexOf("::")))
  const cut = path.indexOf("::");
  return cut < 0 ? path : path.slice(0, cut);
}

/** Whether a path is vstd's, which Verus's own `--no-cheating` exempts and the pinned release provides. */
export function isVstdPath(path: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (path === "vstd" || path.slice(0, 6) === "vstd::")
  return path === "vstd" || path.slice(0, 6) === "vstd::";
}

/** Whether `name` is a crate of the standard library's or vstd's, whose own items the log holds and nothing here reports. */
export function isToolchainCrate(name: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (name === "std" || name === "core" || name === "alloc" || name === "vstd" || name === "verus_builtin" || name === "verus_builtin_macros" || name === "verus_state_machines_macros")
  return name === "std" || name === "core" || name === "alloc" || name === "vstd" || name === "verus_builtin" || name === "verus_builtin_macros" || name === "verus_state_machines_macros";
}

/**
 * Whether a function of the log is audited, from the module that owns it (`owner`): not vstd's, and in the audited crate when the
 * account names one (`named`, with its name in `crate`).
 */
export function functionAudited(owner: string, crate: string, named: boolean): boolean {
  // The trust account audits a function only when vstd doesn't own it and, when the account names a crate, the function's own crate is that one
  //@ ensures \result <==> (!(owner === "vstd" || owner.slice(0, 6) === "vstd::") && (!named || crateOf(owner) === crate))
  return !isVstdPath(owner) && (!named || crateOf(owner) === crate);
}

/** Whether a datatype of the log is audited, from the module that owns it (`owner`): not vstd's or the toolchain's, and in the audited crate when the account names one. */
export function datatypeAudited(owner: string, crate: string, named: boolean): boolean {
  // The trust account audits a type only when neither vstd nor the standard library owns it and, when the account names a crate, the type's own crate is that one
  //@ ensures \result <==> (!(owner === "vstd" || owner.slice(0, 6) === "vstd::") && !isToolchainCrate(crateOf(owner)) && (!named || crateOf(owner) === crate))
  return !isVstdPath(owner) && !isToolchainCrate(crateOf(owner)) && (!named || crateOf(owner) === crate);
}

/**
 * Whether a function or type the log lists as ignored by Verus is audited: not the toolchain's, not also declared to
 * Verus (`declared`: the log holds it as a function or a datatype too), and in the audited crate when the account names one.
 */
export function externalAudited(path: string, declared: boolean, crate: string, named: boolean): boolean {
  // The trust account audits code Verus ignores only when the standard library and vstd don't own it, Verus doesn't also declare it, and, when the account names a crate, it is in that crate
  //@ ensures \result <==> (!isToolchainCrate(crateOf(path)) && !declared && (!named || crateOf(path) === crate))
  return !isToolchainCrate(crateOf(path)) && !declared && (!named || crateOf(path) === crate);
}

/** The id of the trust item a `FunctionAttrs` flag adds when Verus prints it true, or "" when the flag isn't trust. */
export function trustFlagId(flag: string): string {
  // Note: the table itself, so a proof that imports this file can apply it.
  //@ ensures \result === (flag === "is_external_body" ? "external_body" : flag === "exec_assume_termination" ? "assume_termination" : flag === "exec_allows_no_decreases_clause" ? "exec_allows_no_decreases_clause" : flag === "integer_ring" ? "integer_ring" : flag === "assume_compatibility_with_trait_spec" ? "assume_compatibility_with_trait_spec" : "")
  if (flag === "is_external_body") return "external_body";
  if (flag === "exec_assume_termination") return "assume_termination";
  if (flag === "exec_allows_no_decreases_clause") return "exec_allows_no_decreases_clause";
  if (flag === "integer_ring") return "integer_ring";
  if (flag === "assume_compatibility_with_trait_spec") return "assume_compatibility_with_trait_spec";
  return "";
}

/** Whether the trust item a `FunctionAttrs` flag adds is an unproved assumption, which is never a trusted piece: only `assume_termination`'s is. */
export function trustFlagAssumes(flag: string): boolean {
  // Note: the table itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> flag === "exec_assume_termination"
  return flag === "exec_assume_termination";
}

/**
 * Whether a `FunctionAttrs` flag is proof strategy or Verus's modelling of the function, never trust; and
 * `no_cheating_trusted`, which `#[verus::trusted]` sets to let `--no-cheating` accept the function's assumptions, each of
 * which the account lists on its own.
 */
export function isBenignAttribute(flag: string): boolean {
  // Note: the table itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (flag === "inline" || flag === "broadcast_forall" || flag === "broadcast_forall_only" || flag === "no_auto_trigger" || flag === "bit_vector" || flag === "atomic" || flag === "is_decrease_by" || flag === "check_recommends" || flag === "nonlinear" || flag === "spinoff_prover" || flag === "memoize" || flag === "print_zero_args" || flag === "print_as_method" || flag === "prophecy_dependent" || flag === "size_of_broadcast_proof" || flag === "is_type_invariant_fn" || flag === "is_unsafe" || flag === "impls_cannot_extend_spec" || flag === "is_async" || flag === "is_drop" || flag === "has_trivial_clone" || flag === "no_cheating_trusted")
  return flag === "inline" || flag === "broadcast_forall" || flag === "broadcast_forall_only" || flag === "no_auto_trigger" || flag === "bit_vector" || flag === "atomic" || flag === "is_decrease_by" || flag === "check_recommends" || flag === "nonlinear" || flag === "spinoff_prover" || flag === "memoize" || flag === "print_zero_args" || flag === "print_as_method" || flag === "prophecy_dependent" || flag === "size_of_broadcast_proof" || flag === "is_type_invariant_fn" || flag === "is_unsafe" || flag === "impls_cannot_extend_spec" || flag === "is_async" || flag === "is_drop" || flag === "has_trivial_clone" || flag === "no_cheating_trusted";
}

/** Whether a `FunctionAttrs` field isn't a flag: a function or a set of places, a number, or none. */
export function isStructuralAttribute(flag: string): boolean {
  // Note: the table itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (flag === "auto_ext_equal" || flag === "autospec" || flag === "rlimit")
  return flag === "auto_ext_equal" || flag === "autospec" || flag === "rlimit";
}

/** Whether `c` is one character a regular expression's `\w` matches: an ASCII letter or digit, or `_`. */
export function isWordChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_"))
  return c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_");
}

/**
 * Whether a function is a spec function with no body Verus may read (`uninterp spec fn`, or `external_body` on a spec
 * fn), from its `mode` and its `:item_kind` form as the log prints them: it states nothing, so it assumes nothing.
 */
export function bodylessSpec(mode: string, itemKind: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result <==> (mode === "Spec" && itemKind.slice(0, 18) === "(ItemKind Function" && (itemKind.length === 18 || !isWordChar(itemKind.slice(18, 19))))
  return mode === "Spec" && itemKind.slice(0, 18) === "(ItemKind Function" && (itemKind.length === 18 || !isWordChar(itemKind.slice(18, 19)));
}

/**
 * What a `FunctionAttrs` field `flag`, which Verus printed as `value`, adds to the account: its trust item's id,
 * `unknown-attribute` for one this audit can't judge, or "" for nothing. `bodyless` is {@link bodylessSpec} of the function.
 */
export function attributeItem(flag: string, value: string, bodyless: boolean): string {
  // The trust account adds an item for every attribute Verus prints true that isn't proof strategy, and for every value it doesn't know, so no attribute is passed over unread
  //@ ensures \result === "" <==> (value === "false" || (value === "true" ? isBenignAttribute(flag) || (flag === "is_external_body" && bodyless) : isStructuralAttribute(flag) || isBenignAttribute(flag) || trustFlagId(flag) !== ""))
  //@ ensures value === "true" && trustFlagId(flag) !== "" && !(flag === "is_external_body" && bodyless) ==> \result === trustFlagId(flag)
  //@ ensures \result !== "" && \result !== trustFlagId(flag) ==> \result === "unknown-attribute"
  if (value !== "true") {
    if (value === "false" || isStructuralAttribute(flag) || isBenignAttribute(flag) || trustFlagId(flag) !== "") return "";
    return "unknown-attribute";
  }
  if (flag === "is_external_body" && bodyless) return "";
  if (trustFlagId(flag) !== "") return trustFlagId(flag);
  if (isBenignAttribute(flag)) return "";
  return "unknown-attribute";
}

/** The key a reported piece is matched by, its id and its Rust name with one space between; and, with its path in place of the name, the piece's identity. */
export function itemKey(id: string, name: string): string {
  // Note: the rule itself, so a proof that imports this file can apply it.
  //@ ensures \result === id + " " + name
  return id + " " + name;
}

/**
 * Whether `c` is one character a regular expression's `\s` matches, the white space and line ends JavaScript's trim
 * takes off too.
 */
export function isListSpace(c: string): boolean {
  // Note: no contract: the rule is this one expression, which a test compares with \s on every code unit.
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` ends a comment: one of the line ends a regular expression's `.` doesn't match. */
export function endsComment(c: string): boolean {
  // Note: no contract: lsc reads no \u escape in a contract, and a test compares the rule with `.` on every code unit.
  return c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
}

/**
 * The key `line` names, read from its character `i` on, when `inComment` says a comment is open, `commentDone` says one
 * has ended (a line has one comment: the first `#` to the next line end), `gap` says white space came since the last word
 * and `key` holds the words so far: the words left once the comment is taken off, joined by single spaces.
 */
//@ pure
export function keyFrom(line: string, i: number, inComment: boolean, commentDone: boolean, gap: boolean, key: string): string {
  //@ type i nat
  //@ decreases line.length - i
  if (i >= line.length) return key;
  const c = line.slice(i, i + 1);
  if (inComment) {
    if (endsComment(c)) return keyFrom(line, i + 1, false, true, true, key);
    return keyFrom(line, i + 1, true, commentDone, gap, key);
  }
  if (c === "#" && !commentDone) return keyFrom(line, i + 1, true, commentDone, gap, key);
  if (isListSpace(c)) return keyFrom(line, i + 1, false, commentDone, true, key);
  if (gap && key.length > 0) return keyFrom(line, i + 1, false, commentDone, false, key + " " + c);
  return keyFrom(line, i + 1, false, commentDone, false, key + c);
}

/** The key a line of a trust list names: its words, without its comment, joined by single spaces, or "" for a line that names nothing. */
export function lineKey(line: string): string {
  //@ type i nat
  // A trust list line names the words left once its comment is taken off, joined by single spaces, so spacing and comments never change which piece it names
  //@ ensures \result === keyFrom(line, 0, false, false, false, "")
  let key = "";
  let gap = false;
  let inComment = false;
  let commentDone = false;
  let i = 0;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant keyFrom(line, i, inComment, commentDone, gap, key) === keyFrom(line, 0, false, false, false, "")
    //@ decreases line.length - i
    const c = line.slice(i, i + 1);
    if (inComment) {
      if (endsComment(c)) {
        inComment = false;
        commentDone = true;
        gap = true;
      }
    } else if (c === "#" && !commentDone) {
      inComment = true;
    } else if (isListSpace(c)) {
      gap = true;
    } else {
      key = gap && key.length > 0 ? key + " " + c : key + c;
      gap = false;
    }
    i = i + 1;
  }
  return key;
}

/** An item of Verus's trust account, as the match reads it: its id, its Rust name and its path in the log, whether it is an assumption, and whether it is code Verus ignores. */
export interface ReportedItem {
  id: string;
  name: string;
  path: string;
  assumption: boolean;
  ignored: boolean;
}

/** A piece the match offers to the list's lines: the key a line names it by, its identity (its id and path in the log), and whether it is code Verus ignores. */
export interface Piece {
  key: string;
  identity: string;
  ignored: boolean;
}

/**
 * The pieces of `items` in the order they take lines of the list: each trusted piece, then each piece of code Verus
 * ignores, in the account's order and each identity once. An assumption is never a piece.
 */
export function piecesInOrder(items: ReportedItem[]): Piece[] {
  //@ type i nat
  //@ type j nat
  // Every reported piece other than an assumption is offered to the list once, and every trusted piece is offered before any code Verus ignores, so trusted pieces take lines first
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored ==> \result[b].ignored))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].identity !== \result[b].identity))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path))
  //@ ensures forall(m: nat, m < items.length && !items[m].assumption && !items[m].ignored ==> exists(p: nat, p < \result.length && \result[p].identity === items[m].id + " " + items[m].path && !\result[p].ignored))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && \result[p].identity === items[m].id + " " + items[m].path && \result[p].key === items[m].id + " " + items[m].name && \result[p].ignored === items[m].ignored))
  // Within the trusted pieces and within the code Verus ignores, each piece is offered in the order the account first reports it, and keyed by that first report
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length && \result[a].ignored === \result[b].ignored ==> forall(n: nat, n < items.length && !items[n].assumption && items[n].id + " " + items[n].path === \result[b].identity && items[n].ignored === \result[b].ignored ==> exists(m: nat, m < n && !items[m].assumption && items[m].id + " " + items[m].path === \result[a].identity && items[m].ignored === \result[a].ignored))))
  //@ ensures forall(p: nat, p < \result.length ==> exists(m: nat, m < items.length && !items[m].assumption && items[m].id + " " + items[m].path === \result[p].identity && items[m].ignored === \result[p].ignored && \result[p].key === items[m].id + " " + items[m].name && forall(n: nat, n < m ==> !(!items[n].assumption && items[n].id + " " + items[n].path === \result[p].identity && items[n].ignored === \result[p].ignored))))
  const pieces: Piece[] = [];
  const seen = new Set<string>();
  let i = 0;
  while (i < items.length) {
    //@ invariant i <= items.length
    //@ invariant forall(p: nat, p < pieces.length ==> !pieces[p].ignored)
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < pieces.length ==> pieces[a].identity !== pieces[b].identity))
    //@ invariant forall(m: nat, m < i && !items[m].assumption && !items[m].ignored ==> exists(p: nat, p < pieces.length && pieces[p].identity === items[m].id + " " + items[m].path))
    //@ invariant forall(p: nat, p < pieces.length ==> exists(m: nat, m < i && !items[m].assumption && items[m].id + " " + items[m].path === pieces[p].identity && items[m].ignored === pieces[p].ignored && pieces[p].key === items[m].id + " " + items[m].name && forall(n: nat, n < m ==> !(!items[n].assumption && items[n].id + " " + items[n].path === pieces[p].identity && items[n].ignored === pieces[p].ignored))))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < pieces.length ==> forall(n: nat, n < items.length && !items[n].assumption && items[n].id + " " + items[n].path === pieces[b].identity && items[n].ignored === pieces[b].ignored ==> exists(m: nat, m < n && !items[m].assumption && items[m].id + " " + items[m].path === pieces[a].identity && items[m].ignored === pieces[a].ignored))))
    //@ invariant forall(x: string, seen.has(x) <==> exists(p: nat, p < pieces.length && pieces[p].identity === x))
    //@ decreases items.length - i
    const item = items[i]!;
    const identity = itemKey(item.id, item.path);
    if (!item.assumption && !item.ignored && !seen.has(identity)) {
      pieces.push({ key: itemKey(item.id, item.name), identity: identity, ignored: false });
      seen.add(identity);
    }
    i = i + 1;
  }
  let j = 0;
  while (j < items.length) {
    //@ invariant j <= items.length
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < pieces.length && pieces[a].ignored ==> pieces[b].ignored))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < pieces.length ==> pieces[a].identity !== pieces[b].identity))
    //@ invariant forall(m: nat, m < items.length && !items[m].assumption && !items[m].ignored ==> exists(p: nat, p < pieces.length && pieces[p].identity === items[m].id + " " + items[m].path && !pieces[p].ignored))
    //@ invariant forall(m: nat, m < j && !items[m].assumption ==> exists(p: nat, p < pieces.length && pieces[p].identity === items[m].id + " " + items[m].path))
    //@ invariant forall(p: nat, p < pieces.length ==> exists(m: nat, m < items.length && (!pieces[p].ignored || m < j) && !items[m].assumption && items[m].id + " " + items[m].path === pieces[p].identity && items[m].ignored === pieces[p].ignored && pieces[p].key === items[m].id + " " + items[m].name && forall(n: nat, n < m ==> !(!items[n].assumption && items[n].id + " " + items[n].path === pieces[p].identity && items[n].ignored === pieces[p].ignored))))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < pieces.length && pieces[a].ignored === pieces[b].ignored ==> forall(n: nat, n < items.length && !items[n].assumption && items[n].id + " " + items[n].path === pieces[b].identity && items[n].ignored === pieces[b].ignored ==> exists(m: nat, m < n && !items[m].assumption && items[m].id + " " + items[m].path === pieces[a].identity && items[m].ignored === pieces[a].ignored))))
    //@ invariant forall(x: string, seen.has(x) <==> exists(p: nat, p < pieces.length && pieces[p].identity === x))
    //@ decreases items.length - j
    const later = items[j]!;
    const laterIdentity = itemKey(later.id, later.path);
    if (!later.assumption && later.ignored && !seen.has(laterIdentity)) {
      pieces.push({ key: itemKey(later.id, later.name), identity: laterIdentity, ignored: true });
      seen.add(laterIdentity);
    }
    j = j + 1;
  }
  return pieces;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by trust-list-rules.test.ts.
// They sit here, beside the reader their contracts name: lsc 0.6.6 writes an imported function's contract into a test
// module with that reader unqualified and without its module, so a spot in trust-list-rules.test.ts can't build.

// pdd_spot: a line with one space between the id and the name names that piece.
//@ ensures \result === "external_body app::io::read_input"
export function spotLinePlain(): string {
  return lineKey("external_body app::io::read_input");
}

// pdd_spot: spaces and tabs around and between the words don't change the piece a line names.
//@ ensures \result === "external_body app::io::read_input"
export function spotLineSpacing(): string {
  return lineKey("  external_body \t  app::io::read_input  ");
}

// pdd_spot: a comment after the words is no part of the piece a line names.
//@ ensures \result === "external_body app::io::read_input"
export function spotLineComment(): string {
  return lineKey("external_body app::io::read_input  # stated in the plan");
}

// pdd_spot: a carriage return at the end of a line, as a file with Windows line ends has, is no part of the piece.
//@ ensures \result === "external_body app::io::read_input"
export function spotLineCarriageReturn(): string {
  return lineKey("external_body app::io::read_input\r");
}

// pdd_spot: a line that is only a comment names nothing.
//@ ensures \result === ""
export function spotLineOnlyComment(): string {
  return lineKey("# the trusted pieces the plan states");
}

// pdd_spot: a line of only white space names nothing.
//@ ensures \result === ""
export function spotLineBlank(): string {
  return lineKey(" \t ");
}

// pdd_spot: a comment ends at a carriage return, and a hash after it is part of the words.
//@ ensures \result === "x #z"
export function spotCommentEndsAtCarriageReturn(): string {
  return lineKey("x # y\r#z");
}

// pdd_spot: an external_body flag Verus prints true adds its trusted piece.
//@ ensures \result === "external_body"
export function spotExternalBody(): string {
  return attributeItem("is_external_body", "true", false);
}

// pdd_spot: assume_termination's flag adds an item that is an assumption.
//@ ensures \result === "assume_termination"
export function spotAssumeTermination(): string {
  return attributeItem("exec_assume_termination", "true", false);
}

// pdd_spot: external_body on a spec function with no body Verus may read adds nothing.
//@ ensures \result === ""
export function spotBodylessSpec(): string {
  return attributeItem("is_external_body", "true", bodylessSpec("Spec", "(ItemKind Function)"));
}

// pdd_spot: a flag this audit doesn't know, printed true, adds an unknown-attribute item.
//@ ensures \result === "unknown-attribute"
export function spotUnknownFlag(): string {
  return attributeItem("is_new_kind_of_trust", "true", false);
}

// pdd_spot: a field this audit doesn't know, printed with a value other than true or false, adds an unknown-attribute item.
//@ ensures \result === "unknown-attribute"
export function spotUnknownValue(): string {
  return attributeItem("new_field", "Some(3)", false);
}

// pdd_spot: a structural field printed true is one this audit can't judge.
//@ ensures \result === "unknown-attribute"
export function spotStructuralTrue(): string {
  return attributeItem("rlimit", "true", false);
}

// pdd_spot: proof strategy printed true adds nothing.
//@ ensures \result === ""
export function spotBenignTrue(): string {
  return attributeItem("bit_vector", "true", false);
}

// pdd_spot: any flag printed false adds nothing.
//@ ensures \result === ""
export function spotFlagFalse(): string {
  return attributeItem("is_new_kind_of_trust", "false", false);
}

// pdd_spot: a structural field printed with a value other than true or false adds nothing.
//@ ensures \result === ""
export function spotStructuralValue(): string {
  return attributeItem("rlimit", "Some(10)", false);
}

// pdd_spot: a spec function's kind is read by its whole word: a longer kind name isn't a function's.
//@ ensures \result === false
export function spotKindWholeWord(): boolean {
  return bodylessSpec("Spec", "(ItemKind FunctionLike)");
}

// pdd_spot: a function vstd owns isn't audited.
//@ ensures \result === false
export function spotVstdFunction(): boolean {
  return functionAudited("vstd::seq", "app", true);
}

// pdd_spot: a function of another crate isn't audited when the account names its crate.
//@ ensures \result === false
export function spotOtherCrateFunction(): boolean {
  return functionAudited("dep::io", "app", true);
}

// pdd_spot: a function of the named crate is audited.
//@ ensures \result === true
export function spotOwnFunction(): boolean {
  return functionAudited("app::io", "app", true);
}

// pdd_spot: every crate's function is audited when the account names no crate.
//@ ensures \result === true
export function spotUnnamedCrate(): boolean {
  return functionAudited("dep::io", "", false);
}

// pdd_spot: a type the standard library owns isn't audited.
//@ ensures \result === false
export function spotStdType(): boolean {
  return datatypeAudited("std::net", "app", true);
}

// pdd_spot: a type the named crate owns is audited.
//@ ensures \result === true
export function spotOwnType(): boolean {
  return datatypeAudited("app::net", "app", true);
}

// pdd_spot: a type of another crate isn't audited when the account names its crate.
//@ ensures \result === false
export function spotOtherCrateType(): boolean {
  return datatypeAudited("dep::net", "app", true);
}

// pdd_spot: every crate's type is audited when the account names no crate.
//@ ensures \result === true
export function spotUnnamedCrateType(): boolean {
  return datatypeAudited("dep::net", "", false);
}

// pdd_spot: code Verus ignores that the log also declares isn't audited as ignored code.
//@ ensures \result === false
export function spotDeclaredExternal(): boolean {
  return externalAudited("app::io::read", true, "app", true);
}

// pdd_spot: code of the named crate that Verus ignores is audited.
//@ ensures \result === true
export function spotOwnExternal(): boolean {
  return externalAudited("app::io::read", false, "app", true);
}

// pdd_spot: code of the standard library that Verus ignores isn't audited, even when the account names no crate.
//@ ensures \result === false
export function spotToolchainExternal(): boolean {
  return externalAudited("core::mem", false, "", false);
}

// pdd_spot: code of another crate that Verus ignores isn't audited when the account names its crate.
//@ ensures \result === false
export function spotOtherCrateExternal(): boolean {
  return externalAudited("dep::io::read", false, "app", true);
}

// pdd_spot: code of every crate that Verus ignores is audited when the account names no crate.
//@ ensures \result === true
export function spotUnnamedCrateExternal(): boolean {
  return externalAudited("dep::io::read", false, "", false);
}

// pdd_spot: a trusted piece comes before code Verus ignores, whatever order the account lists them in.
//@ ensures \result.length === 2 && !\result[0].ignored && \result[0].key === "external_body app::io::read_input" && \result[1].ignored
export function spotTrustedFirst(): Piece[] {
  return piecesInOrder([
    { id: "external", name: "app::io::helper", path: "app::io::helper", assumption: false, ignored: true },
    { id: "external_body", name: "app::io::read_input", path: "app::io::read_input", assumption: false, ignored: false },
  ]);
}

// pdd_spot: an assumption is never a piece.
//@ ensures \result.length === 0
export function spotAssumptionNoPiece(): Piece[] {
  return piecesInOrder([{ id: "assume", name: "app::io::read_input", path: "app::io::read_input", assumption: true, ignored: false }]);
}

// pdd_spot: an item the account lists twice is one piece.
//@ ensures \result.length === 1
export function spotOnePiecePerIdentity(): Piece[] {
  return piecesInOrder([
    { id: "external_body", name: "app::io::read_input", path: "app::io::read_input", assumption: false, ignored: false },
    { id: "external_body", name: "app::io::read_input", path: "app::io::read_input", assumption: false, ignored: false },
  ]);
}

// pdd_spot: two trusted pieces Rust names alike take lines in the order the account reports them.
//@ ensures \result.length === 2 && \result[0].identity === "external_body app::m%0::read" && \result[1].identity === "external_body app::m%1::read"
export function spotAccountOrder(): Piece[] {
  return piecesInOrder([
    { id: "external_body", name: "app::m::read", path: "app::m%0::read", assumption: false, ignored: false },
    { id: "external_body", name: "app::m::read", path: "app::m%1::read", assumption: false, ignored: false },
  ]);
}

// pdd_spot: a piece the account reports twice is keyed by its first report.
//@ ensures \result.length === 1 && \result[0].key === "external_body app::first"
export function spotFirstReportKeys(): Piece[] {
  return piecesInOrder([
    { id: "external_body", name: "app::first", path: "app::f", assumption: false, ignored: false },
    { id: "external_body", name: "app::second", path: "app::f", assumption: false, ignored: false },
  ]);
}
