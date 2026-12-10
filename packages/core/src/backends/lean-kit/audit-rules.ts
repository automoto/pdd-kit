/**
 * The rules pdd-kit reads the Lean audit program's records by, and judges each audited constant by, as functions of
 * plain values. The caller parses each line as JSON and passes in what it found: an object's own keys, the JSON shape of
 * each value (`null`, `boolean`, `integer`, `number`, `string`, `strings` for an array of strings only, `array` or
 * `object`), and the text of each string value.
 */

/** Whether `axiom` is one of Lean's three standard axioms. */
export function isStandardAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound")
  return axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound";
}

/** Whether `axiom` is one a proof brings in when it trusts compiled evaluation, as `native_decide` and `Lean.ofReduceBool` do. */
export function isNativeAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0)
  return axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0;
}

/** Whether the trust gate lets a proof rest on `axiom`, given the axioms lsc wrote for the externs it assumes. */
export function isAllowedAxiom(axiom: string, externAxioms: string[]): boolean {
  // The trust gate lets a proof rest on an axiom only when it is one of Lean's three standard axioms or one lsc wrote for an extern, and never on sorryAx or a native-code axiom
  //@ ensures \result <==> (isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom)))
  return isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom));
}

/**
 * Whether the trust gate accepts an audited constant: its axioms, its kind, whether it is an axiom lsc wrote for an
 * extern, and whether it carries `@[extern]` or `@[implemented_by]`.
 */
export function passesGate(axioms: string[], externAxioms: string[], kind: string, externAxiom: boolean, extern: boolean, implementedBy: boolean): boolean {
  //@ type i nat
  // The trust gate accepts a constant only when every axiom it rests on is allowed, it is no axiom lsc didn't write, and it carries no @[extern] or @[implemented_by]
  //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isAllowedAxiom(axioms[k], externAxioms)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy)
  let passes = !(kind === "axiom" && !externAxiom) && !extern && !implementedBy;
  let i = 0;
  while (i < axioms.length) {
    //@ invariant i <= axioms.length
    //@ invariant passes <==> (forall(k: nat, k < i ==> isAllowedAxiom(axioms[k], externAxioms)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy)
    //@ decreases axioms.length - i
    if (!isAllowedAxiom(axioms[i]!, externAxioms)) passes = false;
    i = i + 1;
  }
  return passes;
}

/**
 * Whether the axiom report leaves an audited constant unmarked: its axioms, its kind, whether its declaration is in the
 * source, and whether it carries `@[extern]` or `@[implemented_by]`.
 */
export function isUnmarked(axioms: string[], kind: string, declared: boolean, extern: boolean, implementedBy: boolean): boolean {
  //@ type i nat
  // The axiom report leaves a constant unmarked only when it rests on standard axioms alone, declares no axiom or opaque, and carries no @[extern] or @[implemented_by]
  //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isStandardAxiom(axioms[k])) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy)
  let unmarked = !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy;
  let i = 0;
  while (i < axioms.length) {
    //@ invariant i <= axioms.length
    //@ invariant unmarked <==> (forall(k: nat, k < i ==> isStandardAxiom(axioms[k])) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy)
    //@ decreases axioms.length - i
    if (!isStandardAxiom(axioms[i]!)) unmarked = false;
    i = i + 1;
  }
  return unmarked;
}

/** Whether `kind` is one of the kinds of constant the audit prints. */
export function isAuditKind(kind: string): boolean {
  //@ ensures \result <==> (kind === "theorem" || kind === "def" || kind === "axiom" || kind === "opaque" || kind === "inductive" || kind === "constructor" || kind === "recursor" || kind === "quot")
  return kind === "theorem" || kind === "def" || kind === "axiom" || kind === "opaque" || kind === "inductive" || kind === "constructor" || kind === "recursor" || kind === "quot";
}

/** Whether a value of JSON shape `shape`, and text `text` when it is a string, is one the audit prints for `field`. */
export function fieldFits(field: string, shape: string, text: string): boolean {
  //@ ensures \result <==> (((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0) || (field === "kind" && shape === "string" && isAuditKind(text)) || ((field === "declared" || field === "extern") && shape === "boolean") || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings") || (field === "type" && shape === "string") || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string")))
  return ((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0)
    || (field === "kind" && shape === "string" && isAuditKind(text))
    || ((field === "declared" || field === "extern") && shape === "boolean")
    || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings")
    || (field === "type" && shape === "string")
    || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string"));
}

/** Whether an object with own keys `keys`, value shapes `shapes` and texts `texts` is exactly one audit record. */
export function isAuditRecord(keys: string[], shapes: string[], texts: string[]): boolean {
  //@ type i nat
  //@ requires keys.length === shapes.length && keys.length === texts.length
  // The audit reader takes a line as a constant only when it has exactly the audit's thirteen fields, each with the shape the audit prints it in
  //@ ensures \result <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
  let fits = keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind")
    && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses")
    && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms");
  let i = 0;
  while (i < keys.length) {
    //@ invariant i <= keys.length
    //@ invariant fits <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < i ==> fieldFits(keys[k], shapes[k], texts[k])))
    //@ decreases keys.length - i
    if (!fieldFits(keys[i]!, shapes[i]!, texts[i]!)) fits = false;
    i = i + 1;
  }
  return fits;
}

/** Whether a `states` object with own keys `keys`, value shapes `shapes` and texts `texts` names exactly a theorem and the def it states. */
export function isStatesPair(keys: string[], shapes: string[], texts: string[]): boolean {
  //@ requires keys.length === shapes.length && keys.length === texts.length
  //@ ensures \result <==> (keys.length === 2 && keys.includes("theorem") && keys.includes("def") && shapes[0] === "string" && shapes[1] === "string" && texts[0].length > 0 && texts[1].length > 0)
  return keys.length === 2 && keys.includes("theorem") && keys.includes("def") && shapes[0] === "string" && shapes[1] === "string"
    && texts[0]!.length > 0 && texts[1]!.length > 0;
}

/**
 * The name of the theorem in a `states` pair the caller has already checked with isStatesPair: the text of its
 * `theorem` key, its first key or its second. It validates nothing; anything but two keys and two texts gives "".
 */
export function statedTheorem(keys: string[], texts: string[]): string {
  //@ ensures \result === (keys.length === 2 && texts.length === 2 ? (keys[0] === "theorem" ? texts[0] : texts[1]) : "")
  if (keys.length !== 2 || texts.length !== 2) return "";
  return keys[0] === "theorem" ? texts[0]! : texts[1]!;
}

/**
 * What one line of the audit's output is, from its object's own keys, value shapes and texts, and for a `states` line
 * those of its `states` object: `module`, `count` (the closing count, unless one was read before), `states` (unless
 * `stated`: the reader already holds a pair for the theorem it names), `constant`, or `problem`.
 */
export function auditLineKind(keys: string[], shapes: string[], texts: string[], pairKeys: string[], pairShapes: string[], pairTexts: string[], counted: boolean, stated: boolean): string {
  //@ requires keys.length === shapes.length && keys.length === texts.length && pairKeys.length === pairShapes.length && pairKeys.length === pairTexts.length
  //@ ensures \result === "module" <==> (keys.length === 1 && keys[0] === "module" && shapes[0] === "string")
  //@ ensures \result === "count" <==> (keys.length === 1 && keys[0] === "constants" && shapes[0] === "integer" && !counted)
  //@ ensures \result === "states" <==> (keys.length === 1 && keys[0] === "states" && isStatesPair(pairKeys, pairShapes, pairTexts) && !stated)
  //@ ensures \result === "constant" <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
  // The audit reader takes a line as a module, the first count, a theorem's first states pair or a constant only in exactly that record's shape, and as a problem otherwise
  //@ ensures \result === "module" || \result === "count" || \result === "states" || \result === "constant" || \result === "problem"
  if (keys.length === 1 && keys[0] === "module" && shapes[0] === "string") return "module";
  if (keys.length === 1 && keys[0] === "constants" && shapes[0] === "integer" && !counted) return "count";
  if (keys.length === 1 && keys[0] === "states" && isStatesPair(pairKeys, pairShapes, pairTexts) && !stated) return "states";
  if (isAuditRecord(keys, shapes, texts)) return "constant";
  return "problem";
}
