import assert from "node:assert/strict";
import { test } from "node:test";

import { parseLeanAudit } from "../src/backends/lean-kit/audit-records.ts";
import {
  auditLineKind,
  fieldFits,
  isAllowedAxiom,
  isAuditKind,
  isAuditRecord,
  isNativeAxiom,
  isStandardAxiom,
  isStatesPair,
  isUnmarked,
  passesGate,
  statedTheorem,
} from "../src/backends/lean-kit/audit-rules.ts";

// The proofs of audit-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rules
// compare names, kinds and shape names only for equality, ask only whether a text is empty, and search an axiom's name
// only for the ASCII text native_decide, so the two readings agree on every well-formed string, an astral character or
// a surrogate pair included. Lean has no character for an unpaired surrogate, which JSON.parse makes from an escape
// such as \ud800, so names with lone surrogates or surrogates out of order are checked here directly against each
// contract restated in JavaScript, not compared with the proof. The rules read no number: the reader passes a value's
// JSON shape, and calls a number an integer only when Number.isInteger holds for what JSON.parse gave, which is checked
// here on fractions, ±Infinity (1e400), -0 and 2^53±1.

const names = [
  "", "propext", "Classical.choice", "Quot.sound", "sorryAx", "Lean.ofReduceBool", "Lean.ofReduceNat", "Lean.trustCompiler",
  "big._native.native_decide.ax_1_1", "native_decid", "clamp_spec", "theorem", "def", "P.f.spec", "\u{1D518}", "\uD800\uDC00",
  "\uD800", "\uDC00", "propext\uD800", "\uDC00\uD800", "native\uD800_decide", "native_decide\uDC00",
];
const kinds = ["theorem", "def", "axiom", "opaque", "inductive", "constructor", "recursor", "quot", "", "lemma", "axiom\uD800"];
const fields = ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"];
const shapes = ["null", "boolean", "integer", "number", "string", "strings", "array", "object"];

/** A fixed sequence of whole numbers below `n` (mulberry32), so every run checks the same inputs. */
let seed = 20261209;
const below = (n: number) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
};
const pick = <T>(items: readonly T[]) => items[below(items.length)]!;
const some = <T>(items: readonly T[], most: number) => Array.from({ length: below(most + 1) }, () => pick(items));

const standard = (axiom: string) => axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound";
const native = (axiom: string) => axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0;
const allowed = (axiom: string, externs: string[]) => standard(axiom) || (externs.includes(axiom) && axiom !== "sorryAx" && !native(axiom));
const auditKind = (kind: string) => kinds.slice(0, 8).includes(kind);
const fits = (field: string, shape: string, text: string) =>
  ((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0)
  || (field === "kind" && shape === "string" && auditKind(text))
  || ((field === "declared" || field === "extern") && shape === "boolean")
  || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings")
  || (field === "type" && shape === "string")
  || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string"));
const record = (keys: string[], shapes: string[], texts: string[]) =>
  keys.length === 13 && fields.every(field => keys.includes(field)) && keys.every((key, k) => fits(key, shapes[k]!, texts[k]!));
const pair = (keys: string[], shapes: string[], texts: string[]) =>
  keys.length === 2 && keys.includes("theorem") && keys.includes("def") && shapes[0] === "string" && shapes[1] === "string" && texts[0]!.length > 0 && texts[1]!.length > 0;
const theoremOf = (keys: string[], texts: string[]) => keys.length === 2 && texts.length === 2 ? (keys[0] === "theorem" ? texts[0]! : texts[1]!) : "";

test("the axiom rules keep their contracts in Node on names with astral characters and lone surrogates", () => {
  let checked = 0;
  for (const axiom of names) {
    assert.equal(isStandardAxiom(axiom), standard(axiom), JSON.stringify(axiom));
    assert.equal(isNativeAxiom(axiom), native(axiom), JSON.stringify(axiom));
    for (const externs of [[], ["clamp_spec"], [axiom], ["sorryAx", "Lean.ofReduceBool", "big._native.native_decide.ax_1_1", axiom]]) {
      assert.equal(isAllowedAxiom(axiom, externs), allowed(axiom, externs), JSON.stringify({ axiom, externs }));
      checked++;
    }
  }
  for (let run = 0; run < 3000; run++) {
    const axioms = some(names, 4);
    const externs = some(names, 3);
    const [kind, externAxiom, extern, implementedBy, declared] = [pick(kinds), below(2) === 1, below(4) === 0, below(4) === 0, below(2) === 1];
    const shown = JSON.stringify({ axioms, externs, kind, externAxiom, extern, implementedBy, declared });
    assert.equal(passesGate(axioms, externs, kind, externAxiom, extern, implementedBy),
      axioms.every(axiom => allowed(axiom, externs)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy, shown);
    assert.equal(isUnmarked(axioms, kind, declared, extern, implementedBy),
      axioms.every(standard) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy, shown);
    checked++;
  }
  assert.ok(checked > 3000);
});

test("the record rules keep their contracts in Node on texts with astral characters and lone surrogates", () => {
  for (const kind of kinds) assert.equal(isAuditKind(kind), auditKind(kind), JSON.stringify(kind));
  for (const field of [...fields, "why", "", "name\uD800"]) {
    for (const shape of shapes) for (const text of names) assert.equal(fieldFits(field, shape, text), fits(field, shape, text), JSON.stringify({ field, shape, text }));
  }
  const whole = ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"];
  let accepted = 0;
  for (let run = 0; run < 3000; run++) {
    const order = [...fields.keys()].sort(() => below(3) - 1);
    let keys = order.map(at => fields[at]!);
    let types = order.map(at => below(8) ? whole[at]! : pick(shapes));
    let texts = order.map(at => fields[at] === "kind" ? pick(kinds) : pick(names));
    const change = below(5);
    if (change === 0) [keys, types, texts] = [keys.slice(1), types.slice(1), texts.slice(1)];
    if (change === 1) [keys, types, texts] = [[...keys.slice(1), keys[2]!], [...types.slice(1), types[2]!], [...texts.slice(1), texts[2]!]];
    if (change === 2) [keys, types, texts] = [[...keys, "why"], [...types, "string"], [...texts, ""]];
    const shown = JSON.stringify({ keys, types, texts });
    assert.equal(isAuditRecord(keys, types, texts), record(keys, types, texts), shown);
    if (record(keys, types, texts)) accepted++;
    const pairKeys = pick([["theorem", "def"], ["def", "theorem"], ["theorem"], ["theorem", "def", "why"], ["theorem", "theorem"], []]);
    const pairShapes = pairKeys.map(() => below(6) ? "string" : pick(shapes));
    const pairTexts = pairKeys.map(() => pick(names));
    const stated = below(2) === 1;
    assert.equal(isStatesPair(pairKeys, pairShapes, pairTexts), pair(pairKeys, pairShapes, pairTexts), JSON.stringify({ pairKeys, pairShapes, pairTexts }));
    assert.equal(statedTheorem(pairKeys, pairTexts), theoremOf(pairKeys, pairTexts), JSON.stringify({ pairKeys, pairTexts }));
    const lineKeys = pick([["module"], ["constants"], ["states"], keys]);
    const lineShapes = lineKeys === keys ? types : [pick(shapes)];
    const lineTexts = lineKeys === keys ? texts : [pick(names)];
    const counted = below(2) === 1;
    const kind = auditLineKind(lineKeys, lineShapes, lineTexts, pairKeys, pairShapes, pairTexts, counted, stated);
    const one = lineKeys.length === 1;
    const meant = one && lineKeys[0] === "module" && lineShapes[0] === "string" ? "module"
      : one && lineKeys[0] === "constants" && lineShapes[0] === "integer" && !counted ? "count"
      : one && lineKeys[0] === "states" && pair(pairKeys, pairShapes, pairTexts) && !stated ? "states"
      : record(lineKeys, lineShapes, lineTexts) ? "constant" : "problem";
    assert.equal(kind, meant, JSON.stringify({ lineKeys, lineShapes, lineTexts, pairKeys, pairShapes, pairTexts, counted, stated }));
  }
  assert.ok(accepted > 100, `${accepted} of the generated records are whole`);
});

/** What the reader made of one line, read alone: the kind auditLineKind gave it, through parseLeanAudit. */
function readAlone(line: string): string {
  const parsed = parseLeanAudit(line, []);
  if (parsed.problems.some(problem => problem.startsWith("line 1 "))) return "problem";
  if (parsed.modules.length) return "module";
  if (parsed.states.size) return "states";
  if (parsed.constants.length) return "constant";
  return parsed.problems.includes("the audit didn't finish: its closing count is missing") ? "nothing" : "count";
}

test("the reader takes a line by the JSON shape of its values: integers, fractions, ±Infinity, -0 and 2^53±1", () => {
  const integers = ["0", "-0", "7", "2.0", "1e3", "9007199254740991", "9007199254740992", "9007199254740993", "-9007199254740993"];
  const others = ["1.5", "-0.5", "1e400", "-1e400", "4.9e-324", "9007199254740992.5e-1", "\"3\"", "null", "true", "[3]"];
  for (const number of integers) assert.equal(readAlone(`{"constants":${number}}`), "count", number);
  for (const value of others) assert.equal(readAlone(`{"constants":${value}}`), "problem", value);
  assert.equal(readAlone("{\"constants\":NaN}"), "problem", "JSON has no NaN, so the line isn't JSON");
  const constant = { name: "P.f.spec", user_name: "P.f.spec", module: "P", kind: "theorem", declared: true, levels: [], type: "True", value: null, type_uses: [], value_uses: [], extern: false, implemented_by: null, axioms: ["propext"] };
  assert.equal(readAlone(JSON.stringify(constant)), "constant");
  for (const declared of ["1", "0", "1.5", "1e400", "\"true\""]) assert.equal(readAlone(JSON.stringify(constant).replace("\"declared\":true", `"declared":${declared}`)), "problem", declared);
  for (const axioms of ["[1]", "[\"propext\",null]", "{}", "\"propext\""]) assert.equal(readAlone(JSON.stringify(constant).replace("\"axioms\":[\"propext\"]", `"axioms":${axioms}`)), "problem", axioms);
});

test("the reader takes each generated line as auditLineKind's contract says, names with lone surrogates included", () => {
  const value = (shape: string, text: string): unknown =>
    ({ null: null, boolean: true, integer: 3, number: 0.5, string: text, strings: [text], array: [1], object: {} } as Record<string, unknown>)[shape];
  const whole = ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"];
  for (let run = 0; run < 2000; run++) {
    const choice = below(4);
    let object: Record<string, unknown>;
    let meant: string;
    if (choice === 0) {
      const shape = below(3) ? "string" : pick(shapes);
      object = { module: value(shape, pick(names)) };
      meant = shape === "string" ? "module" : "problem";
    } else if (choice === 1) {
      const keys = pick([["theorem", "def"], ["def", "theorem"], ["theorem"], ["theorem", "def", "why"]]);
      const types = keys.map(() => below(6) ? "string" : pick(shapes));
      const texts = keys.map(() => pick(names));
      object = { states: Object.fromEntries(keys.map((key, k) => [key, value(types[k]!, texts[k]!)])) };
      meant = pair(keys, types, texts) ? "states" : "problem";
    } else {
      const keys = below(4) ? [...fields] : fields.filter((_, at) => at !== below(13));
      const types = keys.map(key => below(10) ? whole[fields.indexOf(key)]! : pick(shapes));
      const texts = keys.map(key => key === "kind" ? pick(kinds) : pick(names));
      object = Object.fromEntries(keys.map((key, k) => [key, value(types[k]!, texts[k]!)]));
      meant = record(keys, types, texts) ? "constant" : "problem";
    }
    assert.equal(readAlone(JSON.stringify(object)), meant, JSON.stringify(object));
  }
});
