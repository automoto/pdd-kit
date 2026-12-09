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

const isName = (text: string) => /^[A-Za-z_][A-Za-z0-9_!]*$/.test(text);
const isOperatorName = (text: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(text);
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
  if (typeof model.checkDeadlock !== "boolean") problems.push("state checkDeadlock as true or false: whether a state with no successor is an error is a decision, not a default");
  for (const [name, value] of Object.entries(model.constants ?? {})) {
    if (!isName(name)) problems.push(`the constant ${JSON.stringify(name)} isn't a TLA+ name`);
    if (typeof value !== "string" || value.trim() === "") problems.push(`the constant ${name} has no value`);
  }
  const properties = model.properties ?? [];
  if (properties.length) {
    if (!hasSpecification) problems.push("a temporal property needs specification: its formula carries the fairness the property rests on, which init and next can't");
    if (!model.fairness?.trim()) problems.push("state the fairness the temporal properties rest on (\"WF_vars(Next)\", or \"none\"): a liveness property is only as good as its fairness");
    if (model.symmetry?.trim()) problems.push("check the temporal properties in a configuration without symmetry: TLC may miss a liveness violation under SYMMETRY");
  }
  if (!(model.invariants ?? []).length && !properties.length && model.checkDeadlock === false) problems.push("the model names no invariant and no property and doesn't check deadlock, so TLC would check nothing");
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

/** The keywords of the pinned TLC's configuration reader (`tlc2.tool.impl.ModelConfig`): any other token is a value. */
const configKeywords: ReadonlySet<string> = new Set([
  "CONSTANT", "CONSTANTS", "CONSTRAINT", "CONSTRAINTS", "ACTION_CONSTRAINT", "ACTION_CONSTRAINTS", "INVARIANT", "INVARIANTS",
  "INIT", "NEXT", "VIEW", "SYMMETRY", "SPECIFICATION", "PROPERTY", "PROPERTIES", "TYPE", "TYPE_CONSTRAINT", "CHECK_DEADLOCK",
]);

type ListedFacts = "constraints" | "invariants" | "properties";
const listKeywords: Readonly<Record<string, ListedFacts>> = {
  CONSTRAINT: "constraints", CONSTRAINTS: "constraints", ACTION_CONSTRAINT: "constraints", ACTION_CONSTRAINTS: "constraints",
  INVARIANT: "invariants", INVARIANTS: "invariants", PROPERTY: "properties", PROPERTIES: "properties",
};

/** Where the `(* … *)` comment opening at `start` closes, nested comments included; the text's end when it never closes, where TLC's reader stops too. */
function blockCommentEnd(text: string, start: number): number {
  let depth = 0;
  let at = start;
  while (at < text.length) {
    if (text.startsWith("(*", at)) {
      depth++;
      at += 2;
    } else if (text.startsWith("*)", at)) {
      depth--;
      at += 2;
      if (depth === 0) return at;
    } else {
      at++;
    }
  }
  return text.length;
}

/** Where the string literal opening at `start` closes, past its closing quote; undefined when it never closes. */
function stringEnd(text: string, start: number): number | undefined {
  for (let at = start + 1; at < text.length; at++) {
    if (text[at] === "\\") at++;
    else if (text[at] === "\"") return at + 1;
  }
  return undefined;
}

const wordAt = /[A-Za-z0-9_]+/y;

/**
 * The tokens TLC's configuration reader sees, as the TLA+ tokenizer splits them: `\*` line comments and nested
 * `(* … *)` block comments dropped, a string literal one token, and line breaks meaning nothing, so a keyword and its
 * value may sit on different lines.
 */
export function tlcConfigTokens(text: string): string[] {
  const tokens: string[] = [];
  let at = 0;
  while (at < text.length) {
    if (text.startsWith("(*", at)) {
      at = blockCommentEnd(text, at);
    } else if (text.startsWith("\\*", at)) {
      const lineEnd = text.indexOf("\n", at);
      at = lineEnd === -1 ? text.length : lineEnd;
    } else if (/[ \t\r\n\f]/.test(text[at]!)) {
      at++;
    } else if (text[at] === "\"") {
      const end = stringEnd(text, at);
      if (end === undefined) break;
      tokens.push(text.slice(at, end));
      at = end;
    } else {
      wordAt.lastIndex = at;
      const word = wordAt.exec(text);
      const token = word === null ? text[at]! : word[0];
      tokens.push(token);
      at += token.length;
    }
  }
  return tokens;
}

/** Reads the parts of a TLC configuration a run's result depends on, token by token as TLC reads it, so neither a comment nor a line break changes what it says. */
export function readTlcConfig(text: string): TlcConfigFacts {
  const facts: TlcConfigFacts = { constraints: [], symmetry: undefined, invariants: [], properties: [], checkDeadlock: true };
  const tokens = tlcConfigTokens(text);
  let list: string[] | undefined;
  for (let at = 0; at < tokens.length; at++) {
    const token = tokens[at]!;
    if (!configKeywords.has(token)) {
      list?.push(token);
      continue;
    }
    const listed = listKeywords[token];
    list = listed === undefined ? undefined : facts[listed];
    const value = tokens[at + 1];
    if (value === undefined || configKeywords.has(value)) continue;
    if (token === "CHECK_DEADLOCK") {
      facts.checkDeadlock = value !== "FALSE";
      at++;
    } else if (token === "SYMMETRY") {
      facts.symmetry = value;
      at++;
    }
  }
  return facts;
}

/** What makes a configuration's pass no proof whatever TLC printed: it checks nothing, or it checks a temporal property under symmetry. */
export type TlcConfigGap = "checks-nothing" | "liveness-under-symmetry";

/** The gaps in a configuration, as `readTlcConfig` read it. */
export function tlcConfigGaps(facts: TlcConfigFacts): TlcConfigGap[] {
  return [
    ...!facts.invariants.length && !facts.properties.length && !facts.checkDeadlock ? ["checks-nothing" as const] : [],
    ...facts.properties.length && facts.symmetry !== undefined ? ["liveness-under-symmetry" as const] : [],
  ];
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
