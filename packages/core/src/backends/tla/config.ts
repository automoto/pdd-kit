import { configGaps, isConstantName, isOperatorName, readConfigTokens, tlcConfigTokens } from "./tlc-config-rules.ts";

/** A TLC model, as the JSON `pdd-kit tool tla cfg` reads: what a `.cfg` says, with the fairness its liveness checks rest on stated. */
export interface TlcModel {
  /** The name of the temporal formula to check, `Spec`, whose conjuncts carry the fairness; or `init` and `next` for a safety-only check. Every formula the configuration names is an operator the module defines: TLC's configuration takes names, never expressions. */
  specification?: string;
  init?: string;
  next?: string;
  /** Each constant's value, `{"N": "3", "Procs": "{p1, p2, p3}"}`: small, finite sets and numbers, so TLC can explore every state. */
  constants?: Readonly<Record<string, string>>;
  invariants?: readonly string[];
  properties?: readonly string[];
  /** State constraints: TLC never explores past a state that falsifies one, so a pass holds only within them. */
  constraints?: readonly string[];
  actionConstraints?: readonly string[];
  /** The name of an operator the module defines as a symmetry set's permutations, `Perms` with `Perms == Permutations(Procs)`: never together with a temporal property, where TLC may miss a violation. */
  symmetry?: string;
  view?: string;
  /** Whether a state with no successor is an error, stated every time rather than left to TLC's default. */
  checkDeadlock: boolean;
  /** The fairness the specification's formula assumes, in words or TLA+ (`WF_vars(Next)`), or `none`: required with a temporal property. */
  fairness?: string;
}

const singleFormulas = ["specification", "init", "next", "symmetry", "view"] as const;
const listedFormulas = ["invariants", "properties", "constraints", "actionConstraints"] as const;

/** Each formula a model names, with the field that names it: what TLC's configuration reads as an operator's name. */
const namedFormulas = (model: TlcModel): [string, string][] => [
  ...singleFormulas.flatMap(field => model[field]?.trim() ? [[field, model[field].trim()] as [string, string]] : []),
  ...listedFormulas.flatMap(field => (model[field] ?? []).map(entry => [field, String(entry).trim()] as [string, string])),
];

const listed = (keyword: string, entries: readonly string[] | undefined) => entries?.length ? [keyword, ...entries.map(entry => `    ${entry}`)] : [];

/** What is wrong with a model before TLC sees it: a missing behavior, a formula given as an expression rather than an operator's name, liveness with no stated fairness or under symmetry, a configuration that checks nothing, a constant with no value. */
export function tlcModelProblems(model: TlcModel): string[] {
  const problems: string[] = [];
  const hasSpecification = model.specification !== undefined && model.specification.trim() !== "";
  const hasInitNext = [model.init, model.next].some(part => part !== undefined && part.trim() !== "");
  if (hasSpecification === hasInitNext) problems.push("name the behavior once: either specification, or init and next");
  if (hasInitNext && !(model.init?.trim() && model.next?.trim())) problems.push("init and next go together");
  for (const [field, value] of namedFormulas(model)) {
    if (!isOperatorName(value)) problems.push(`${field} takes the name of an operator the module defines, not ${JSON.stringify(value)}: TLC's configuration reads names only, so define the formula in the module${field === "symmetry" ? " (Perms == Permutations(Procs))" : ""} and name it here`);
  }
  const properties = model.properties ?? [];
  const gaps = configGaps((model.invariants ?? []).length > 0, properties.length > 0, !!model.symmetry?.trim(), model.checkDeadlock !== false);
  if (typeof model.checkDeadlock !== "boolean") problems.push("state checkDeadlock as true or false: whether a state with no successor is an error is a decision, not a default");
  for (const [name, value] of Object.entries(model.constants ?? {})) {
    if (!isConstantName(name)) problems.push(`the constant ${JSON.stringify(name)} isn't a TLA+ name`);
    if (typeof value !== "string" || value.trim() === "") problems.push(`the constant ${name} has no value`);
  }
  if (properties.length) {
    if (!hasSpecification) problems.push("a temporal property needs specification: its formula carries the fairness the property rests on, which init and next can't");
    if (!model.fairness?.trim()) problems.push("state the fairness the temporal properties rest on (\"WF_vars(Next)\", or \"none\"): a liveness property is only as good as its fairness");
    if (gaps.includes("liveness-under-symmetry")) problems.push("check the temporal properties in a configuration without symmetry: TLC may miss a liveness violation under SYMMETRY");
  }
  if (gaps.includes("checks-nothing")) problems.push("the model names no invariant and no property and doesn't check deadlock, so TLC would check nothing");
  return problems;
}

/** The `.cfg` for a model, every decision written out: constants, the behavior, constraints, symmetry, invariants, properties, deadlock checking and, as a comment, the fairness. Throws on a model `tlcModelProblems` faults. */
export function tlcConfig(model: TlcModel): string {
  const problems = tlcModelProblems(model);
  if (problems.length) throw new Error(`The model can't be checked as written: ${problems.join("; ")}.`);
  const constants = Object.entries(model.constants ?? {});
  return [
    ...model.fairness?.trim() ? [`\\* Fairness the temporal properties rest on: ${model.fairness.trim()}`] : [],
    ...constants.length ? ["CONSTANTS", ...constants.map(([name, value]) => `    ${name} = ${value.trim()}`)] : [],
    ...model.specification?.trim() ? [`SPECIFICATION ${model.specification.trim()}`] : [`INIT ${model.init!.trim()}`, `NEXT ${model.next!.trim()}`],
    ...listed("CONSTRAINTS", model.constraints),
    ...listed("ACTION_CONSTRAINTS", model.actionConstraints),
    ...model.symmetry?.trim() ? [`SYMMETRY ${model.symmetry.trim()}`] : [],
    ...model.view?.trim() ? [`VIEW ${model.view.trim()}`] : [],
    ...listed("INVARIANTS", model.invariants),
    ...listed("PROPERTIES", model.properties),
    `CHECK_DEADLOCK ${model.checkDeadlock ? "TRUE" : "FALSE"}`,
    "",
  ].join("\n");
}

/** What a `.cfg` says, as far as reading a run needs: its constraints, symmetry, invariants, properties and whether it checks deadlock (TLC's default is that it does). */
export interface TlcConfigFacts {
  constraints: string[];
  symmetry: string | undefined;
  invariants: string[];
  properties: string[];
  checkDeadlock: boolean;
}

/** Reads the parts of a TLC configuration a run's result depends on, token by token as TLC reads it, so neither a comment nor a line break changes what it says. */
export function readTlcConfig(text: string): TlcConfigFacts {
  const reading = readConfigTokens(tlcConfigTokens(text));
  return {
    constraints: reading.constraints,
    symmetry: reading.hasSymmetry ? reading.symmetry : undefined,
    invariants: reading.invariants,
    properties: reading.properties,
    checkDeadlock: reading.checkDeadlock,
  };
}

/** What makes a configuration's pass no proof whatever TLC printed: it checks nothing, or it checks a temporal property under symmetry. */
export type TlcConfigGap = "checks-nothing" | "liveness-under-symmetry";

/** The gaps in a configuration, as `readTlcConfig` read it. */
export function tlcConfigGaps(facts: TlcConfigFacts): TlcConfigGap[] {
  return configGaps(facts.invariants.length > 0, facts.properties.length > 0, facts.symmetry !== undefined, facts.checkDeadlock) as TlcConfigGap[];
}

/**
 * The same reading as `readTlcConfig` and `tlcConfigGaps` in POSIX awk, for the prove and CI commands that run without
 * pdd-kit: it prints each gap of the configuration file it is given, one per line.
 */
export const tlcConfigGapsAwk = String.raw`{ text = text $0 "\n" }
END {
  n = length(text); at = 1; count = 0
  while (at <= n) {
    c = substr(text, at, 1); pair = substr(text, at, 2)
    if (pair == "(*") {
      depth = 0
      while (at <= n) {
        pair = substr(text, at, 2)
        if (pair == "(*") { depth++; at += 2 } else if (pair == "*)") { depth--; at += 2; if (depth == 0) break } else at++
      }
    } else if (pair == "\\*") {
      while (at <= n && substr(text, at, 1) != "\n") at++
    } else if (c ~ /[ \t\r\n\f]/) {
      at++
    } else if (c == "\"") {
      end = at + 1
      while (end <= n && substr(text, end, 1) != "\"") { if (substr(text, end, 1) == "\\") end++; end++ }
      if (end > n) break
      tokens[++count] = substr(text, at, end - at + 1); at = end + 1
    } else if (c ~ /[A-Za-z0-9_]/) {
      end = at
      while (end <= n && substr(text, end, 1) ~ /[A-Za-z0-9_]/) end++
      tokens[++count] = substr(text, at, end - at); at = end
    } else {
      tokens[++count] = c; at++
    }
  }
  keywords = "|CONSTANT|CONSTANTS|CONSTRAINT|CONSTRAINTS|ACTION_CONSTRAINT|ACTION_CONSTRAINTS|INVARIANT|INVARIANTS|INIT|NEXT|VIEW|SYMMETRY|SPECIFICATION|PROPERTY|PROPERTIES|TYPE|TYPE_CONSTRAINT|CHECK_DEADLOCK|"
  list = ""; invariants = 0; properties = 0; symmetry = 0; deadlock = 1
  for (k = 1; k <= count; k++) {
    token = tokens[k]
    if (!index(keywords, "|" token "|")) {
      if (list == "invariants") invariants++
      if (list == "properties") properties++
      continue
    }
    list = ""
    if (token == "INVARIANT" || token == "INVARIANTS") list = "invariants"
    if (token == "PROPERTY" || token == "PROPERTIES") list = "properties"
    if (k == count || index(keywords, "|" tokens[k + 1] "|")) continue
    if (token == "CHECK_DEADLOCK") { deadlock = tokens[k + 1] != "FALSE"; k++ }
    else if (token == "SYMMETRY") { symmetry = 1; k++ }
  }
  if (!invariants && !properties && !deadlock) print "checks-nothing"
  if (properties && symmetry) print "liveness-under-symmetry"
}`;
