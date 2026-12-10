/**
 * The records pdd-kit's Lean audit program (PddKitAudit.lean) prints, read without any package beyond Node's own, so the
 * committed trust gate reads them as `pdd-kit tool lemmascript report --axioms` does.
 */
import { auditLineKind, isAuditRecord, statedTheorem } from "./audit-rules.ts";

/** One constant of the project as the audit program printed it. */
export type AuditedConstant = {
  /** The full name, `_private.<Module>.0.` prefix included for a private one. */
  name: string;
  /** The name without any private prefix. */
  user_name: string;
  module: string;
  kind: "theorem" | "def" | "axiom" | "opaque" | "inductive" | "constructor" | "recursor" | "quot";
  /** Whether Lean recorded a source range for it, which it does for declarations written in the source and not for generated ones such as `match_1`. */
  declared: boolean;
  levels: string[];
  /** The type, printed with pp.all. */
  type: string;
  /** The value printed with pp.all, an inductive's shape, or null for a theorem, axiom, constructor or recursor. */
  value: string | null;
  /** Project constants the type uses. */
  type_uses: string[];
  /** Project constants the value uses, or an inductive's constructors. */
  value_uses: string[];
  /** Whether it carries `@[extern]`, so compiled code runs foreign code in its place. */
  extern: boolean;
  /** The constant `@[implemented_by]` runs in its place, or null. */
  implemented_by: string | null;
  /** What Lean's collectAxioms found, sorryAx included. */
  axioms: string[];
};

/** The JSON shape of a parsed value, as the audit rules name it. */
function shapeOf(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  if (typeof value === "string") return "string";
  if (Array.isArray(value)) return value.every(entry => typeof entry === "string") ? "strings" : "array";
  return "object";
}

/** A parsed value's own keys, the shape of each value and the text of each string value, as the audit rules read an object; nothing for any other value. */
function fieldsOf(value: unknown): { keys: string[]; shapes: string[]; texts: string[] } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { keys: [], shapes: [], texts: [] };
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  return { keys, shapes: keys.map(key => shapeOf(record[key])), texts: keys.map(key => typeof record[key] === "string" ? record[key] : "") };
}

/** Whether `value` is exactly one audit record: every field of {@link AuditedConstant}, each of its type, and no other. */
export function isAuditedConstant(value: unknown): value is AuditedConstant {
  const { keys, shapes, texts } = fieldsOf(value);
  return isAuditRecord(keys, shapes, texts);
}

/**
 * Reads the audit program's output. A line that isn't one of its records, a missing or wrong closing count, a name
 * printed twice, an asked-for module that isn't the project's (its .olean isn't under `.lake/build`), or a `states`
 * line for a theorem the audit didn't print is a problem. `states` maps each theorem `<f>.spec` to the def
 * `<f>.spec_triple` that Lean's kernel finds it states.
 */
export function parseLeanAudit(stdout: string, requested: readonly string[]): { modules: string[]; constants: AuditedConstant[]; problems: string[]; states: Map<string, string> } {
  const modules: string[] = [];
  const constants: AuditedConstant[] = [];
  const problems: string[] = [];
  const states = new Map<string, string>();
  let count: number | undefined;
  stdout.split("\n").forEach((line, index) => {
    if (!line.trim()) return;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      problems.push(`line ${index + 1} isn't JSON: ${line.slice(0, 200)}`);
      return;
    }
    const { keys, shapes, texts } = fieldsOf(value);
    const record = value as Record<string, unknown>;
    const pair = keys.length === 1 && keys[0] === "states" ? fieldsOf(record.states) : { keys: [], shapes: [], texts: [] };
    const stated = states.has(statedTheorem(pair.keys, pair.texts));
    const kind = auditLineKind(keys, shapes, texts, pair.keys, pair.shapes, pair.texts, count !== undefined, stated);
    if (kind === "module") modules.push(texts[0]!);
    else if (kind === "count") count = record.constants as number;
    else if (kind === "states") {
      const { theorem, def } = record.states as { theorem: string; def: string };
      states.set(theorem, def);
    } else if (kind === "constant") constants.push(value as AuditedConstant);
    else problems.push(`line ${index + 1} isn't an audit record: ${line.slice(0, 200)}`);
  });
  if (count === undefined) problems.push("the audit didn't finish: its closing count is missing");
  else if (count !== constants.length) problems.push(`the audit printed ${constants.length} constants but counted ${count}`);
  const seen = new Set<string>();
  for (const { name } of constants) {
    if (seen.has(name)) problems.push(`the audit printed ${name} twice`);
    seen.add(name);
  }
  for (const module of requested) {
    if (!modules.includes(module)) problems.push(`${module} isn't one of this project's built modules, so the audit didn't read it`);
  }
  for (const theorem of states.keys()) {
    if (!seen.has(theorem)) problems.push(`the audit says ${theorem} states ${states.get(theorem)}, but didn't print ${theorem}`);
  }
  return { modules, constants, problems, states };
}
