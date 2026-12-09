/**
 * The records pdd-kit's Lean audit program (PddKitAudit.lean) prints, read without any package beyond Node's own, so the
 * committed trust gate reads them as `pdd-kit tool lemmascript report --axioms` does.
 */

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

/** The only axioms an accepted declaration may depend on. */
export const standardAxioms: readonly string[] = ["propext", "Classical.choice", "Quot.sound"];

/** Core axioms a proof brings in when it trusts compiled evaluation, as `native_decide` and `Lean.ofReduceBool` do. */
export const nativeAxioms: readonly string[] = ["Lean.ofReduceBool", "Lean.ofReduceNat", "Lean.trustCompiler"];

const kinds = new Set(["theorem", "def", "axiom", "opaque", "inductive", "constructor", "recursor", "quot"]);
const fields = ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"];
const text = (value: unknown, nonEmpty = false) => typeof value === "string" && (!nonEmpty || value.length > 0);
const texts = (value: unknown) => Array.isArray(value) && value.every(entry => typeof entry === "string");

/** Whether `value` is exactly one audit record: every field of {@link AuditedConstant}, each of its type, and no other. */
export function isAuditedConstant(value: unknown): value is AuditedConstant {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return Object.keys(record).length === fields.length && fields.every(field => Object.hasOwn(record, field))
    && text(record.name, true) && text(record.user_name, true) && text(record.module, true) && kinds.has(record.kind as string)
    && typeof record.declared === "boolean" && texts(record.levels) && text(record.type) && (record.value === null || text(record.value))
    && texts(record.type_uses) && texts(record.value_uses) && typeof record.extern === "boolean"
    && (record.implemented_by === null || text(record.implemented_by)) && texts(record.axioms);
}

/** Whether `value` is exactly one `states` line: the theorem `<f>.spec` and the def `<f>.spec_triple` it states, and nothing else. */
function isStatesLine(value: Record<string, unknown>): value is { states: { theorem: string; def: string } } {
  const states = value.states;
  if (!states || typeof states !== "object" || Array.isArray(states)) return false;
  const pair = states as Record<string, unknown>;
  return Object.keys(pair).length === 2 && text(pair.theorem, true) && text(pair.def, true);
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
    const record = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const keys = Object.keys(record);
    if (keys.length === 1 && typeof record.module === "string") modules.push(record.module);
    else if (keys.length === 1 && Number.isInteger(record.constants) && count === undefined) count = record.constants as number;
    else if (keys.length === 1 && isStatesLine(record) && !states.has(record.states.theorem)) states.set(record.states.theorem, record.states.def);
    else if (isAuditedConstant(value)) constants.push(value);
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
