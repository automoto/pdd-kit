/**
 * The rules LemmaScript's annotations are read by, as functions of plain values: which property types of lsc's IR hold
 * an expression, the camel-case name a keyword's property has there, and which keywords the plan check reads as code.
 * annotations.ts reads lsc's source with ast_grep and passes in what it found.
 */

/** Whether `c` is a character of `\w`: an ASCII letter, a digit or `_`. */
//@ pure
function isWordCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordCharacter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}

/** `c` upper-cased when it is one ASCII lowercase letter, and `c` itself otherwise, as `toUpperCase` treats a `\w` character. */
//@ pure
function upperWordCharacter(c: string): string {
  const k = "abcdefghijklmnopqrstuvwxyz".indexOf(c);
  return c.length === 1 && k >= 0 ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(k, k + 1) : c;
}

/**
 * `keyword` from position `p` on, in camel case as lsc's IR names a keyword's property: each `_` followed by a `\w`
 * character becomes that character upper-cased, as `keyword.replace(/_(\w)/g, letter => letter.toUpperCase())` does.
 */
//@ pure
export function camelFrom(keyword: string, p: number): string {
  //@ type p nat
  //@ decreases keyword.length - p
  // Note: the call is the function itself, which the proof of the loop that calls it relies on.
  //@ ensures \result === camelFrom(keyword, p)
  if (p >= keyword.length) return "";
  if (keyword.slice(p, p + 1) === "_" && isWordCharacter(keyword.slice(p + 1, p + 2))) {
    return upperWordCharacter(keyword.slice(p + 1, p + 2)) + camelFrom(keyword, p + 2);
  }
  return keyword.slice(p, p + 1) + camelFrom(keyword, p + 1);
}

/** Whether the whole word `Expr` starts at `p` in `type`: no `\w` character before or after it. */
//@ pure
function exprAt(type: string, p: number): boolean {
  //@ type p nat
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === exprAt(type, p)
  return type.slice(p, p + 4) === "Expr" && (p === 0 || !isWordCharacter(type.slice(p - 1, p))) && !isWordCharacter(type.slice(p + 4, p + 5));
}

/** Whether a property's type names `Expr` as a whole word, as `/\bExpr\b/` reads it: lsc's IR holds an expression there. */
export function namesExpr(type: string): boolean {
  //@ type i nat
  // The annotation reader counts a property of lsc's IR as an expression exactly when its type names Expr as a whole word
  //@ ensures \result <==> exists(p: nat, p < type.length && exprAt(type, p))
  let found = false;
  let i = 0;
  while (i < type.length) {
    //@ invariant i <= type.length
    //@ invariant found <==> exists(p: nat, p < i && exprAt(type, p))
    //@ decreases type.length - i
    if (exprAt(type, i)) found = true;
    i = i + 1;
  }
  return found;
}

/**
 * The keywords lsc's annotation parser reads that the plan check reads as code: each kept, in order, exactly when
 * `expressions`, the names of the IR's expression properties, holds its camel-case name or that name's plural.
 */
export function keptKeywords(keywords: string[], expressions: string[]): string[] {
  //@ type i nat
  // The annotation reader takes a keyword as code exactly when lsc's IR holds an expression property named for it in camel case, or for its plural
  //@ ensures forall(j: nat, j < keywords.length ==> (\result.includes(keywords[j]) <==> (expressions.includes(camelFrom(keywords[j], 0)) || expressions.includes(camelFrom(keywords[j], 0) + "s"))))
  //@ ensures forall(j: nat, j < \result.length ==> keywords.includes(\result[j]))
  let kept: string[] = [];
  let i = 0;
  while (i < keywords.length) {
    //@ invariant i <= keywords.length
    //@ invariant forall(j: nat, j < i ==> (kept.includes(keywords[j]) <==> (expressions.includes(camelFrom(keywords[j], 0)) || expressions.includes(camelFrom(keywords[j], 0) + "s"))))
    //@ invariant forall(j: nat, j < kept.length ==> keywords.includes(kept[j]))
    //@ invariant forall(j: nat, j < kept.length ==> (expressions.includes(camelFrom(kept[j], 0)) || expressions.includes(camelFrom(kept[j], 0) + "s")))
    //@ decreases keywords.length - i
    const keyword = keywords[i]!;
    const name = camelFrom(keyword, 0);
    if (expressions.includes(name) || expressions.includes(name + "s")) kept = [...kept, keyword];
    i = i + 1;
  }
  return kept;
}

// The spot functions: exact answers, each proved and each run by annotation-rules.test.ts. They sit here, beside the
// helpers the contracts above name: lsc 0.6.6 writes an imported function's contract into another module without those
// helpers, so a spot in the test file couldn't build. The refuted spots, in annotation-rules.test.ts, call these.

// pdd_spot: done_with's property is doneWith.
//@ ensures \result === "doneWith"
export function spotCamelDoneWith(): string {
  return camelFrom("done_with", 0);
}

// pdd_spot: a keyword with no underscore keeps its name.
//@ ensures \result === "requires"
export function spotCamelPlain(): string {
  return camelFrom("requires", 0);
}

// pdd_spot: an underscore at the end stays.
//@ ensures \result === "a_"
export function spotCamelTrailing(): string {
  return camelFrom("a_", 0);
}

// pdd_spot: an underscore before an underscore takes it, upper-cased as itself.
//@ ensures \result === "a_b"
export function spotCamelDoubleUnderscore(): string {
  return camelFrom("a__b", 0);
}

// pdd_spot: an underscore before a character outside \w stays.
//@ ensures \result === "a_-b"
export function spotCamelUnderscoreDash(): string {
  return camelFrom("a_-b", 0);
}

// pdd_spot: a digit after an underscore stays a digit.
//@ ensures \result === "x1"
export function spotCamelDigit(): string {
  return camelFrom("x_1", 0);
}

// pdd_spot: Expr names an expression.
//@ ensures \result === true
export function spotExprAlone(): boolean {
  return namesExpr("Expr");
}

// pdd_spot: so does an array of Expr.
//@ ensures \result === true
export function spotExprArray(): boolean {
  return namesExpr("Expr[]");
}

// pdd_spot: Expr inside a generic names an expression.
//@ ensures \result === true
export function spotExprGeneric(): boolean {
  return namesExpr("Array<Expr>");
}

// pdd_spot: a longer type name that starts with Expr doesn't.
//@ ensures \result === false
export function spotExprLonger(): boolean {
  return namesExpr("Expression");
}

// pdd_spot: a type name that ends with Expr doesn't.
//@ ensures \result === false
export function spotExprSuffix(): boolean {
  return namesExpr("TExpr");
}

// pdd_spot: Expr after an uppercase letter is inside a longer name.
//@ ensures \result === false
export function spotExprAfterCapital(): boolean {
  return namesExpr("AExpr");
}

// pdd_spot: done_with is read as code when the IR holds doneWith.
//@ ensures \result === true
export function spotKeptDoneWith(): boolean {
  return keptKeywords(["requires", "contract", "done_with", "invariant"], ["requires", "doneWith", "invariants"]).includes("done_with");
}

// pdd_spot: invariant is read as code when the IR holds its plural.
//@ ensures \result === true
export function spotKeptPlural(): boolean {
  return keptKeywords(["requires", "contract", "done_with", "invariant"], ["requires", "doneWith", "invariants"]).includes("invariant");
}

// pdd_spot: contract is not, with no expression property for it.
//@ ensures \result === false
export function spotKeptContract(): boolean {
  return keptKeywords(["requires", "contract", "done_with", "invariant"], ["requires", "doneWith", "invariants"]).includes("contract");
}
