/**
 * LemmaScript's trust gate, which the prove command runs through `pdd-kit tool lemmascript trust` and CI through the
 * committed trust gate: what the proofs of a set of TypeScript files assume is what `lsc` and Lean say they assume, and
 * each assumption carries its own `// TRUSTED: <why>` comment. For each file it reads `lsc extract` (the functions lsc
 * takes into its model and the externs it assumes) and Lean's audit of its modules (PddKitAudit.lean, which replays
 * every constant through the kernel), after `lake build` of them in their Lake package, and fails on
 *
 * - a build that fails or reports a declaration that uses sorry: the audit reads each module's .olean as the last build
 *   left it, never its source, so a proof edited since would be audited as it was;
 * - a function lsc extracts with no theorem `<f>.spec` whose statement Lean's kernel finds definitionally equal to the
 *   generated def `<f>.spec_triple`, the theorem `prove_correct <f>` proves;
 * - a `//@ skip` (lsc leaves the statement or function out of the model), except on a whole function of a `*.test.ts`
 *   file marked `// pdd_refute: <name>`, a refuted SPOT, which no file outside the tests may import;
 * - a refuted SPOT that Lean proves, or doesn't reach, with its `//@ skip` off (see `refuteCheck`);
 * - a `//@ verify` that leaves a function out (lsc then extracts only the functions that carry it);
 * - `sorryAx`, `native_decide`'s axioms, `@[extern]` or `@[implemented_by]` on any constant of the modules, and any axiom
 *   but Lean's three standard ones and the `<f>_spec` lsc writes for an extern;
 * - an extern lsc assumes (an `opaque <f>` and its `axiom <f>_spec` in `.types.lean`) that isn't an `//@ extern` site
 *   carrying a TRUSTED comment, unless it is a function imported from a file of the repository the gate also checks,
 *   which proves it there (a function it defines: an extern there is an assumption, not a proof); and any TRUSTED
 *   comment that sits on no `//@ extern`;
 * - such an import whose definition gives a parameter or the result another type than the importing file's opaque (a
 *   `//@ type` line, as `nat` for a `number`), whose axiom then holds for values the proof never covered.
 *
 * The account is a ledger's (src/trust/ledger.ts): each file is a source; each function lsc extracts, each refuted SPOT
 * and Lean's audit of each file's modules is an obligation (`lemmascriptObligations`), whose evidence is Lean's own
 * output; each finding above is a refusal, and a file that can't be read, or that lsc can't extract, is incomplete. So
 * only the ledger's verdict says the account holds.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";

import { parseLeanAudit, type AuditedConstant } from "../lean-kit/audit-records.ts";
import { isAllowedAxiom, isNativeAxiom, passesGate } from "../lean-kit/audit-rules.ts";
import { legacyRoot } from "../layout.ts";
import { blockTop, matchTrusted, readSourceText, writtenText, type Site, type SourceText } from "../trust-kit/sites.ts";
import { pinnedLeanEnvironment } from "../lean-kit/elan.ts";
import { readLeanCommands, type ByteRange, type LeanCommand, type LeanHeader } from "../../readers/lean-commands.ts";
import { commandProgram, notOnPath, resolveProgram, spawnProgram } from "../../program-launch.ts";
import { leavesFolder } from "../../leaves-folder.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { realPathAsStored, shownPath } from "../../workflows/lib/repository-paths.ts";
import { linkBelow } from "../link-walk.ts";
import { writeNewFile } from "../new-file.ts";
import { leanBase, leanFile, leanModule } from "./lean-modules.ts";
import type { LscReport } from "./lsc.ts";
import { lscReason } from "./lsc-gen.ts";
import { lscHome, lscPackage } from "./lsc-package.ts";
import { lscPin } from "./pins.ts";
import { soundnessProblems, type SoundnessLsc, type SoundnessProblem } from "./soundness.ts";
import { printedTail } from "../../workflows/lib/printed-path.ts";

export type RunResult = { code: number | null; stdout: string; stderr: string };
/** Runs `argv` in `cwd` and gives back how it ended and what it printed; a program that can't start ends with code null. */
export type Run = (argv: readonly string[], cwd: string, env?: NodeJS.ProcessEnv) => Promise<RunResult>;

/** Node's own process runner, as the committed trust gate has it. */
export const spawnRun: Run = (argv, cwd, env) => new Promise(done => {
  const file = commandProgram(argv[0]!, cwd, env ?? process.env);
  if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
  const child = spawnProgram(file, argv.slice(1), { cwd, env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
  child.on("close", code => done({ code, stdout, stderr }));
});

/**
 * A function's or an extern's signature in lsc's report: its parameters, each with its name and the Lean type lsc gives
 * it, and its result's Lean type, each when the report says (0.6.19 and later). An extern's parameters are those of the
 * call's signature, one per argument, whose names may differ from the definition's. A function's are the names its
 * declaration binds, one per name, so a destructured argument gives several; `positions` says which names each
 * argument binds, and how (`simple`, `rest`, or a destructuring pattern).
 */
type Signature = { params?: { name: string; type?: unknown }[]; positions?: { kind: string; binds: string[] }[]; result?: unknown };
type Extern = { qualified: string; flat: string; requires: string[]; ensures: string[]; signature: Signature };
/**
 * Each function's name, the signature its own Lean definition has, and the `//@ type` annotations on its parameters and
 * result, which the opaque an importing file's Lean writes for it drops; each extern; and each type the file's Lean
 * declares (`typeDecls`), by name, which a `user` type names.
 */
type Extracted = { functions: string[]; signatures: Map<string, Signature>; typed: Map<string, { name: string; type: string }[]>; contracts: Map<string, { requires: string[]; ensures: string[] }>; externs: Extern[]; types: Map<string, unknown> };

/**
 * What lsc assumes of every extern beside its contract: it writes the extern as an opaque Lean function of its
 * arguments, which gives the same result for the same arguments and leaves them, and any other state, as they were.
 */
const assumesPure = "lsc assumes pure: same arguments, same result, changes neither its arguments nor any other state";

/** The signature of a function or an extern in lsc's report. */
function signatureOf(entry: { params?: unknown; tsParams?: unknown; returnTy?: unknown }): Signature {
  const params = Array.isArray(entry.params) ? (entry.params as { name?: unknown; type?: unknown }[]).map((param, index) => ({ name: typeof param?.name === "string" ? param.name : `#${index + 1}`, ...param?.type === undefined ? {} : { type: param.type } })) : undefined;
  const positions = Array.isArray(entry.tsParams) ? (entry.tsParams as { kind?: unknown; binds?: unknown }[]).map(position => ({ kind: typeof position?.kind === "string" ? position.kind : "", binds: strings(position?.binds) ? position.binds : [] })) : undefined;
  return { ...params === undefined ? {} : { params }, ...positions === undefined ? {} : { positions }, ...entry.returnTy === undefined ? {} : { result: entry.returnTy } };
}

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(entry => typeof entry === "string");

/** `lsc extract`'s report, read for what the gate needs: each function's name and each extern's names and contract. */
export function readExtract(stdout: string): Extracted | string {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    return "it printed no JSON";
  }
  const report = value as { functions?: unknown; externs?: unknown; typeDecls?: unknown };
  if (!Array.isArray(report?.functions) || !Array.isArray(report.externs)) return "its report has no functions and externs";
  const types = new Map<string, unknown>();
  for (const entry of Array.isArray(report.typeDecls) ? report.typeDecls as { name?: unknown }[] : []) if (typeof entry?.name === "string") types.set(entry.name, entry);
  const functions: string[] = [];
  const signatures = new Map<string, Signature>();
  const typed = new Map<string, { name: string; type: string }[]>();
  const contracts = new Map<string, { requires: string[]; ensures: string[] }>();
  for (const entry of report.functions as { name?: unknown; params?: unknown; tsParams?: unknown; returnTy?: unknown; typeAnnotations?: unknown; requires?: unknown; ensures?: unknown }[]) {
    if (typeof entry?.name !== "string") return "a function in its report has no name";
    functions.push(entry.name);
    contracts.set(entry.name, { requires: strings(entry.requires) ? entry.requires : [], ensures: strings(entry.ensures) ? entry.ensures : [] });
    const own = signatureOf(entry);
    signatures.set(entry.name, own);
    const annotations = Array.isArray(entry.typeAnnotations) ? entry.typeAnnotations as { name?: unknown; type?: unknown }[] : [];
    const names = new Set([...(own.params ?? []).map(param => param.name), "\\result"]);
    // One per name: lsc reports a line before the function and the same line in its body each.
    const named = new Map<string, string>();
    for (const annotation of annotations) if (typeof annotation?.name === "string" && typeof annotation.type === "string" && names.has(annotation.name) && !named.has(annotation.name)) named.set(annotation.name, annotation.type);
    typed.set(entry.name, [...named].map(([name, type]) => ({ name, type })));
  }
  const externs: Extern[] = [];
  for (const entry of report.externs as { qualified?: unknown; flat?: unknown; requires?: unknown; ensures?: unknown; params?: unknown; returnTy?: unknown }[]) {
    if (typeof entry?.qualified !== "string" || !strings(entry.requires) || !strings(entry.ensures)) return "an extern in its report has no name or contract";
    externs.push({ qualified: entry.qualified, flat: typeof entry.flat === "string" ? entry.flat : entry.qualified.replace(/\./g, "_"), requires: entry.requires, ensures: entry.ensures, signature: signatureOf(entry) });
  }
  return { functions, signatures, typed, contracts, externs, types };
}

/** The declarations compared for each exporter and importer, by name: what `typeDifference` found, kept as long as the reports are. */
const comparedDeclarations = new WeakMap<Extracted, WeakMap<Extracted, Map<string, string | undefined>>>();
const declarationsCompared = (exporter: Extracted, importer: Extracted) => {
  const byImporter = comparedDeclarations.get(exporter) ?? new WeakMap<Extracted, Map<string, string | undefined>>();
  comparedDeclarations.set(exporter, byImporter);
  const declarations = byImporter.get(importer) ?? new Map<string, string | undefined>();
  byImporter.set(importer, declarations);
  return declarations;
};

/**
 * Why two Lean types lsc reports, `there` in the definition's file and `here` in the importing file's, may not be the
 * same type, or nothing when they are: the same structure, where a `user` type names a declaration of each file's Lean
 * (`typeDecls`) that is the same in both, field by field and recursively. A `user` type a file declares nowhere in its
 * report can't be shown the same. The declarations' TypeScript spellings (`tsType`) aren't compared, only lsc's types.
 *
 * Each pair of declarations is walked once for an exporter and importer (`declarationsCompared`). One still being walked,
 * reached again through a cycle, is taken as the same; so a pair found the same during a comparison that ends
 * different may have rested on that, and is forgotten. A difference never rests on one, and is kept.
 */
function typeDifference(there: unknown, here: unknown, exporter: Extracted, importer: Extracted): string | undefined {
  const declarations = declarationsCompared(exporter, importer);
  const tentative: string[] = [];
  const walk = (there: unknown, here: unknown): string | undefined => {
    if (Array.isArray(there) || Array.isArray(here)) {
      if (!Array.isArray(there) || !Array.isArray(here) || there.length !== here.length) return "of another shape";
      for (const [index, item] of there.entries()) {
        const why = walk(item, here[index]);
        if (why !== undefined) return why;
      }
      return undefined;
    }
    if (typeof there !== "object" || there === null || typeof here !== "object" || here === null) return there === here ? undefined : "of another shape";
    const a = there as Record<string, unknown>;
    const b = here as Record<string, unknown>;
    if (a.kind === "user" && b.kind === "user" && typeof a.name === "string" && a.name === b.name) {
      const name = a.name;
      if (declarations.has(name)) return declarations.get(name);
      const mine = exporter.types.get(name);
      const theirs = importer.types.get(name);
      let why: string | undefined = `whose declaration of ${name} lsc's report doesn't give in both files`;
      if (mine !== undefined && theirs !== undefined) {
        declarations.set(name, undefined);
        tentative.push(name);
        why = walk(mine, theirs) === undefined ? undefined : `whose ${name} the two files' Lean declares otherwise`;
      }
      declarations.set(name, why);
      return why;
    }
    const keys = (record: Record<string, unknown>) => Object.keys(record).filter(key => key !== "tsType").sort();
    if (JSON.stringify(keys(a)) !== JSON.stringify(keys(b))) return "of another shape";
    for (const key of keys(a)) {
      const why = walk(a[key], b[key]);
      if (why !== undefined) return why;
    }
    return undefined;
  };
  const why = walk(there, here);
  if (why !== undefined) for (const name of tentative) if (declarations.get(name) === undefined) declarations.delete(name);
  return why;
}

/**
 * Why the importing file's opaque `extern` may not be the definition of `name` in `exporter` that the proof there
 * proves, or nothing when it is: each parameter or result a `//@ type` line types; and unless lsc's two reports show the
 * same Lean type for each argument and the result, the gate grants no proof. Arguments are matched by place, since the
 * call's signature may name them otherwise; a destructured argument binds names the call's signature doesn't have, so
 * it can't be compared, and isn't proved. So the gate proves an import only on the evidence of both reports.
 */
function typedImport(extern: Extern, exporter: Extracted, importer: Extracted, name: string): { typed: boolean; differs: string[] } {
  const own: Signature = exporter.signatures.get(name) ?? {};
  const typed = exporter.typed.get(name) ?? [];
  const differs = typed.map(entry => `where //@ type gives ${entry.name === "\\result" ? "its result" : `its parameter ${entry.name}`} the type ${entry.type}`);
  const theirs = extern.signature;
  const arguments_ = (count: number) => `${count} argument${count === 1 ? "" : "s"}`;
  const show = (type: unknown) => JSON.stringify(type);
  if (own.positions === undefined || own.params === undefined || theirs.params === undefined) differs.push("whose arguments lsc's report doesn't list for both the definition and the call, so the gate can't compare them");
  else if (own.positions.length !== theirs.params.length) differs.push(`which takes ${arguments_(own.positions.length)} there, not ${arguments_(theirs.params.length)} as here`);
  else own.positions.forEach((position, index) => {
    if (position.kind !== "simple" && position.kind !== "rest") { differs.push(`whose argument ${index + 1} is destructured (${position.binds.join(", ")}), which the gate can't compare with the call's: take it whole and read its fields in the body`); return; }
    const param = own.params!.find(candidate => candidate.name === position.binds[0]);
    if (param === undefined) { differs.push(`whose argument ${index + 1} lsc's report doesn't name, so the gate can't compare it`); return; }
    if (typed.some(entry => entry.name === param.name)) return;
    const other = theirs.params![index]!;
    if (param.type === undefined || other.type === undefined) { differs.push(`whose parameter ${param.name} (argument ${index + 1}) lsc's report gives no Lean type on both sides, so the gate can't compare it`); return; }
    const why = typeDifference(param.type, other.type, exporter, importer);
    if (why !== undefined) differs.push(`where its parameter ${param.name} (argument ${index + 1}) is ${show(param.type)}, not ${show(other.type)} as here, ${why}`);
  });
  if (!typed.some(entry => entry.name === "\\result")) {
    if (own.result === undefined || theirs.result === undefined) differs.push("whose result lsc's report gives no Lean type on both sides, so the gate can't compare it");
    else {
      const why = typeDifference(own.result, theirs.result, exporter, importer);
      if (why !== undefined) differs.push(`where its result is ${show(own.result)}, not ${show(theirs.result)} as here, ${why}`);
    }
  }
  return { typed: typed.length > 0, differs };
}

/** lsc's spec numbers, a bigint's first (tools/src/specparser.ts), read whole as lsc reads them, so no name hides in one. */
const specNumbers = [
  /^(?:(?:0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*)|(?:0[bB][01](?:_?[01])*)|(?:0[oO][0-7](?:_?[0-7])*)|(?:[0-9](?:_?[0-9])*))n/,
  /^(?:(?:0[xX][0-9a-fA-F](?:_?[0-9a-fA-F])*)|(?:0[bB][01](?:_?[01])*)|(?:0[oO][0-7](?:_?[0-7])*)|(?:(?:[0-9](?:_?[0-9])*)(?:\.(?:[0-9](?:_?[0-9])*)?)?|\.(?:[0-9](?:_?[0-9])*))(?:[eE][+-]?(?:[0-9](?:_?[0-9])*))?)/,
];
const specOperators = ["<==>", "==>", "===", "!==", "==", "!=", ">=", "<=", "&&", "||"];
/** The types lsc's spec reads as its own, whatever a module declares (tools/src/spec-type-parser.ts), which a quantifier's variable may take. */
const specBuiltinTypes = new Set(["number", "int", "bigint", "nat", "real", "boolean", "string"]);

/**
 * The names an imported function's //@ clause mentions beyond its parameters, as lsc's spec language reads the clause
 * (tools/src/specparser.ts). lsc copies the clause's text into the importing file's Lean and resolves each name there,
 * against that file's own functions, types and imports (tools/src/resolve.ts, resolveModule), so a name the definition's
 * file resolves to one declaration may name another here, or none. A parameter, `\result`, a literal, a field or method
 * after `.`, a record key, and a quantifier's variable and its built-in type are the clause's own; anything else, `new`
 * included, is a name. A call `x.m(…)`, however its parts are grouped, is kept apart in `calls`, with `x` as its
 * receiver when `x` is free: lsc looks a call of that shape up as an extern named `x.m` before it reads `x`
 * (tools/src/resolve.ts, resolveExpr's extern dispatch). A type a quantifier names, other than a built-in one, is kept
 * apart in `types`, since lsc reads it among the file's types, not its values. Undefined for text lsc's spec language
 * doesn't hold, which lsc refuses too.
 */
function clauseNames(clause: string, params: readonly string[]): { names: string[]; types: string[]; calls: { name: string; receiver?: string }[] } | undefined {
  type Token = { type: "ident" | "punc" | "op" | "literal"; value: string };
  const tokens: Token[] = [];
  for (let i = 0; i < clause.length;) {
    const rest = clause.slice(i);
    const space = /^\s+/.exec(rest);
    if (space) { i += space[0].length; continue; }
    if (rest.startsWith("\\result")) { tokens.push({ type: "literal", value: "\\result" }); i += 7; continue; }
    if (rest[0] === "\"" || rest[0] === "'") {
      let end = 1;
      while (end < rest.length && rest[end] !== rest[0]) end += rest[end] === "\\" ? 2 : 1;
      tokens.push({ type: "literal", value: "string" });
      i += end + 1;
      continue;
    }
    if (/^(?:[0-9]|\.[0-9])/.test(rest)) {
      const number = specNumbers[0]!.exec(rest) ?? specNumbers[1]!.exec(rest);
      if (number === null) return undefined;
      tokens.push({ type: "literal", value: number[0] });
      i += number[0].length;
      continue;
    }
    const word = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(rest);
    if (word) { tokens.push({ type: "ident", value: word[0] }); i += word[0].length; continue; }
    const operator = rest.slice(0, 3) === "..." ? "..." : specOperators.find(op => rest.startsWith(op)) ?? ("+-*/%><!?".includes(rest[0]!) ? rest[0] : undefined);
    if (operator !== undefined) { tokens.push({ type: operator === "..." ? "punc" : "op", value: operator }); i += operator.length; continue; }
    if (!"()[],:.{}".includes(rest[0]!)) return undefined;
    tokens.push({ type: "punc", value: rest[0]! });
    i += 1;
  }
  // lsc's own grammar, precedence and all (specparser.ts, Parser), kept only as far as the names need: a group's
  // parentheses are dropped, as lsc drops them, so `(x).m()` and `(x.m)()` are the call `x.m(…)` lsc dispatches.
  type Node = { kind: "var"; name: string; free: boolean } | { kind: "field"; obj: Node; field: string } | { kind: "other" };
  const other: Node = { kind: "other" };
  const own = new Set(params);
  const names = new Set<string>();
  const types = new Set<string>();
  const calls = new Map<string, string | undefined>();
  let bound = new Set<string>();
  let pos = 0;
  const peek = () => tokens[pos];
  const match = (type: Token["type"], value: string) => {
    const token = tokens[pos];
    if (token?.type !== type || token.value !== value) return false;
    pos++;
    return true;
  };
  const expect = (type: Token["type"], value?: string) => {
    const token = tokens[pos++];
    if (token?.type !== type || (value !== undefined && token.value !== value)) throw new Error("unread");
    return token.value;
  };
  /** A name a node reads: a free one is the clause's to tie, unless lsc dispatches it as a qualified call's receiver. */
  const use = (node: Node): Node => {
    if (node.kind === "var" && node.free) names.add(node.name);
    if (node.kind === "field") use(node.obj);
    return other;
  };
  const iff = (): Node => {
    const left = implies();
    if (!match("op", "<==>")) return left;
    use(left);
    return use(iff());
  };
  const implies = (): Node => {
    const left = ternary();
    if (!match("op", "==>")) return left;
    use(left);
    return use(implies());
  };
  const ternary = (): Node => {
    const condition = or();
    if (!match("op", "?")) return condition;
    use(condition);
    use(iff());
    expect("punc", ":");
    return use(iff());
  };
  const chain = (next: () => Node, operators: (token: Token | undefined) => boolean, once = false): Node => {
    let left = next();
    while (operators(peek())) {
      pos++;
      use(left);
      left = use(next());
      if (once) break;
    }
    return left;
  };
  const or = () => chain(and, token => token?.type === "op" && token.value === "||");
  const and = () => chain(cmp, token => token?.type === "op" && token.value === "&&");
  const cmp = () => chain(add, token => (token?.type === "ident" && token.value === "in") || (token?.type === "op" && ["===", "!==", "==", "!=", ">=", "<=", ">", "<"].includes(token.value)), true);
  const add = () => chain(mul, token => token?.type === "op" && (token.value === "+" || token.value === "-"));
  const mul = () => chain(unary, token => token?.type === "op" && ["*", "/", "%"].includes(token.value));
  const unary = (): Node => {
    if (match("op", "!")) return use(unary());
    const before = tokens[pos - 1];
    if (peek()?.type === "op" && peek()!.value === "-" && (before === undefined || before.type === "op" || (before.type === "punc" && before.value !== ")"))) {
      pos++;
      return use(unary());
    }
    return postfix();
  };
  const postfix = (): Node => {
    let node = atom();
    for (;;) {
      if (match("punc", ".")) {
        if (node.kind === "field") use(node.obj);
        node = { kind: "field", obj: node.kind === "field" ? other : node, field: expect("ident") };
      } else if (match("punc", "[")) {
        use(node);
        use(iff());
        expect("punc", "]");
        node = other;
      } else if (match("punc", "(")) {
        // lsc looks `x.m(…)` up as an extern named x.m before it reads x (resolve.ts, resolveExpr's extern dispatch).
        // One spelling may be read with its receiver free in one place and bound in another: a free one is kept.
        if (node.kind === "field" && node.obj.kind === "var") calls.set(`${node.obj.name}.${node.field}`, (node.obj.free ? node.obj.name : undefined) ?? calls.get(`${node.obj.name}.${node.field}`));
        else use(node);
        if (!match("punc", ")")) {
          use(iff());
          while (match("punc", ",")) use(iff());
          expect("punc", ")");
        }
        node = other;
      } else break;
    }
    return node;
  };
  const atom = (): Node => {
    const token = peek();
    if (token === undefined) throw new Error("unread");
    if (token.type === "literal") { pos++; return other; }
    if (token.type === "ident") {
      pos++;
      if (token.value === "true" || token.value === "false") return other;
      if (token.value === "null") return { kind: "var", name: "null", free: false };
      if (token.value === "new") {
        // new Set<T>() or new Map<K, V>(): its types are read in this file, so the clause names `new`.
        names.add("new");
        expect("ident");
        if (match("op", "<")) for (let depth = 1; depth > 0;) {
          const next = tokens[pos++];
          if (next === undefined) throw new Error("unread");
          if (next.value === "<") depth++;
          else if (next.value === ">") depth--;
        }
        expect("punc", "(");
        expect("punc", ")");
        return other;
      }
      if (token.value === "forall" || token.value === "exists") {
        // forall(k, P) or forall(k: T, P): k is P's own, and T a type lsc reads in this file unless it is built in.
        expect("punc", "(");
        const binder = expect("ident");
        if (match("punc", ":")) {
          const type = expect("ident");
          if (!specBuiltinTypes.has(type)) types.add(type);
        }
        expect("punc", ",");
        const outer = bound;
        bound = new Set([...outer, binder]);
        use(iff());
        bound = outer;
        expect("punc", ")");
        return other;
      }
      return { kind: "var", name: token.value, free: !own.has(token.value) && !bound.has(token.value) };
    }
    if (match("punc", "(")) {
      const inner = iff();
      expect("punc", ")");
      return inner;
    }
    if (match("punc", "[")) {
      if (!match("punc", "]")) {
        use(iff());
        while (match("punc", ",")) use(iff());
        expect("punc", "]");
      }
      return other;
    }
    if (match("punc", "{")) {
      if (match("punc", "}")) return other;
      const entry = () => {
        if (match("punc", "...")) { use(iff()); return; }
        const key = expect("ident");
        if (match("punc", ":")) use(iff());
        else use({ kind: "var", name: key, free: !own.has(key) && !bound.has(key) });
      };
      entry();
      while (match("punc", ",")) {
        if (peek()?.type === "punc" && peek()!.value === "}") break;
        entry();
      }
      expect("punc", "}");
      return other;
    }
    throw new Error("unread");
  };
  try {
    use(iff());
  } catch {
    return undefined;
  }
  if (pos < tokens.length) return undefined;
  return { names: [...names], types: [...types], calls: [...calls].map(([name, receiver]) => ({ name, ...receiver === undefined ? {} : { receiver } })) };
}

/** lsc's line directive, as it reads one: `//@ <keyword>` first on its line (tools/src/extract.ts, hasLineDirective). */
const directive = (keyword: string) => new RegExp(`^[ \\t]*//@ ${keyword}\\b`);

/** The name a line declares a function under: `function f`, `export async function f`, `const f =`, else nothing. */
const declaredFunction = (code: string) => /^\s*(?:export\s+)?(?:declare\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)/.exec(code)?.[1] ?? /^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=]*)?=/.exec(code)?.[1];

/** The first line at or after `line` that holds code, which the comments above belong to. */
function codeAfter(source: SourceText, line: number): number | undefined {
  for (let at = line; at <= source.code.length; at++) if (source.code[at - 1]!.trim() !== "") return at;
  return undefined;
}

/** Each `//@ extern` line of `source`: the name it states, or the name of the function it sits above, and the line of that function. */
function externSites(source: SourceText): { name: string | undefined; line: number }[] {
  const found: { name: string | undefined; line: number }[] = [];
  for (const comment of source.comments) {
    if (!directive("extern").test(comment.text)) continue;
    const at = codeAfter(source, comment.line + 1);
    const named = /^[ \t]*\/\/@ extern[ \t]+(\S+)/.exec(comment.text)?.[1];
    if (at === undefined) continue;
    found.push({ name: named ?? declaredFunction(source.code[at - 1]!), line: at });
  }
  return found;
}

/** The slice of the TypeScript compiler API the gate uses: TypeScript's own parser and module resolution. */
type Ts = {
  createSourceFile(name: string, text: string, target: number, setParents: boolean, kind?: number): TsNode & { getLineAndCharacterOfPosition(at: number): { line: number } };
  forEachChild(node: TsNode, visit: (child: TsNode) => void): void;
  getLeadingCommentRanges(text: string, at: number): { pos: number; end: number }[] | undefined;
  getTrailingCommentRanges(text: string, at: number): { pos: number; end: number }[] | undefined;
  resolveModuleName(name: string, containing: string, options: object, host: object): { resolvedModule?: { resolvedFileName: string } };
  findConfigFile(from: string, exists: (path: string) => boolean): string | undefined;
  readConfigFile(path: string, read: (path: string) => string | undefined): { config?: unknown };
  parseJsonConfigFileContent(config: unknown, host: object, base: string): { options: Record<string, unknown>; fileNames?: string[] };
  createProgram(options: { rootNames: string[]; options: Record<string, unknown> }): TsProgram;
  sys: { fileExists(path: string): boolean; readFile(path: string): string | undefined };
  ScriptTarget: { Latest: number; ESNext: number };
  ScriptKind: Record<string, number>;
  SyntaxKind: Record<string, number>;
  SymbolFlags: Record<string, number>;
};
/** The part of a TypeScript program and its checker the gate reads lsc's externs with, as lsc's extract resolves them. */
type TsProgram = {
  getSourceFile(name: string): (TsNode & { fileName: string }) | undefined;
  getTypeChecker(): {
    getSymbolAtLocation(node: TsNode): TsSymbol | undefined;
    getAliasedSymbol(symbol: TsSymbol): TsSymbol;
    getSymbolsInScope(location: TsNode, meaning: number): TsSymbol[];
  };
};
type TsSymbol = { flags: number; name: string; declarations?: (TsNode & { getSourceFile(): TsNode & { fileName: string; getLineAndCharacterOfPosition(at: number): { line: number } } })[] };
type TsNode = { kind: number; getStart(): number; [key: string]: unknown };

/**
 * The TypeScript compiler the pinned lsc translates with, from the lemmascript package pdd-kit installed (`lscPackage`):
 * lsc reads TypeScript through ts-morph, which carries it, so the gate parses and resolves imports exactly as lsc's own
 * compiler does. Undefined when that package isn't installed there.
 */
export function lscTypeScript(env: NodeJS.ProcessEnv = process.env): Ts | undefined {
  try {
    const { entry, morph } = lscPackage(lscPin.version, lscHome(env));
    return (createRequire(entry)(morph) as { ts: Ts }).ts;
  } catch {
    return undefined;
  }
}

type Binding = { local: string; imported: string | "*" | "default"; specifier: string; line: number };

const scriptKind = (ts: Ts, file: string) => {
  const extension = extname(file).toLowerCase();
  return extension === ".tsx" ? ts.ScriptKind.TSX : extension === ".jsx" ? ts.ScriptKind.JSX : [".js", ".mjs", ".cjs"].includes(extension) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
};

/**
 * The value bindings a file's import declarations make, as TypeScript parses them: each local name, what it imports, from
 * where, and the declaration's line. An `import x = require("m")` binds the whole module, as `import * as x` does.
 */
export function importBindings(ts: Ts, file: string, text: string): Binding[] {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const found: Binding[] = [];
  const kind = ts.SyntaxKind;
  ts.forEachChild(tree, statement => {
    if (statement.kind === kind.ImportEqualsDeclaration) {
      const reference = statement.moduleReference as TsNode & { expression?: TsNode & { text?: string } };
      const name = statement.name as { text?: string } | undefined;
      if (statement.isTypeOnly !== true && reference?.kind === kind.ExternalModuleReference && typeof reference.expression?.text === "string" && typeof name?.text === "string") {
        found.push({ local: name.text, imported: "*", specifier: reference.expression.text, line: tree.getLineAndCharacterOfPosition(statement.getStart()).line + 1 });
      }
      return;
    }
    if (statement.kind !== kind.ImportDeclaration) return;
    const specifier = statement.moduleSpecifier as TsNode & { text?: string };
    const clause = statement.importClause as (TsNode & { isTypeOnly?: boolean; name?: { text: string }; namedBindings?: TsNode & { name?: { text: string }; elements?: (TsNode & { isTypeOnly?: boolean; name: { text: string }; propertyName?: { text: string } })[] } }) | undefined;
    if (clause === undefined || clause.isTypeOnly || typeof specifier?.text !== "string") return;
    const line = tree.getLineAndCharacterOfPosition(statement.getStart()).line + 1;
    if (clause.name) found.push({ local: clause.name.text, imported: "default", specifier: specifier.text, line });
    const named = clause.namedBindings;
    if (named !== undefined && named.kind === kind.NamespaceImport && named.name) found.push({ local: named.name.text, imported: "*", specifier: specifier.text, line });
    for (const element of named?.elements ?? []) if (!element.isTypeOnly) found.push({ local: element.name.text, imported: element.propertyName?.text ?? element.name.text, specifier: specifier.text, line });
  });
  return found;
}

/** Every module a file names, as TypeScript parses it: import and export-from declarations, `import x = require(…)`, `import(…)` and `require(…)` with a literal. */
export function moduleSpecifiers(ts: Ts, file: string, text: string): string[] {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const kind = ts.SyntaxKind;
  const found: string[] = [];
  const literal = (node: unknown) => (node as { kind?: number; text?: unknown } | undefined)?.kind === kind.StringLiteral || (node as { kind?: number } | undefined)?.kind === kind.NoSubstitutionTemplateLiteral ? String((node as { text: unknown }).text) : undefined;
  const visit = (node: TsNode) => {
    if (node.kind === kind.ImportDeclaration || node.kind === kind.ExportDeclaration) {
      const name = literal(node.moduleSpecifier);
      if (name !== undefined) found.push(name);
    } else if (node.kind === kind.ExternalModuleReference) {
      const name = literal(node.expression);
      if (name !== undefined) found.push(name);
    } else if (node.kind === kind.CallExpression) {
      const callee = node.expression as TsNode & { text?: string };
      const first = (node.arguments as unknown[] | undefined)?.[0];
      if ((callee.kind === kind.ImportKeyword || (callee.kind === kind.Identifier && callee.text === "require")) && literal(first) !== undefined) found.push(literal(first)!);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** Where TypeScript resolves `specifier` from `file`, with the nearest tsconfig.json's options and JavaScript allowed, or nothing. */
function resolveWith(ts: Ts, cache: Map<string, Record<string, unknown>>, specifier: string, file: string): string | undefined {
  const config = ts.findConfigFile(dirname(file), path => ts.sys.fileExists(path)) ?? "";
  let options = cache.get(config);
  if (options === undefined) {
    const read = config ? ts.readConfigFile(config, path => ts.sys.readFile(path)).config : undefined;
    options = { ...read === undefined ? {} : ts.parseJsonConfigFileContent(read, ts.sys, dirname(config)).options, allowJs: true };
    cache.set(config, options);
  }
  const found = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
  return found === undefined ? undefined : resolve(found);
}

const isTestFile = (file: string) => /\.test\.[cm]?[jt]sx?$/.test(file);

/** The Lake package a TypeScript file builds in, as the backend's commands find it (see `lake_package` in index.ts). */
export async function lakePackage(file: string, root: string): Promise<string | undefined> {
  const exists = (path: string) => readFile(path).then(() => true, () => false);
  const hasLakefile = async (dir: string) => await exists(join(dir, "lakefile.lean")) || await exists(join(dir, "lakefile.toml"));
  let dir = dirname(file);
  while (!await exists(join(dir, "package.json")) && dir !== root && dirname(dir) !== dir) dir = dirname(dir);
  if (!await exists(join(dir, "package.json"))) dir = root;
  if (await hasLakefile(dir)) return dir;
  const legacy = join(root, legacyRoot("lemmascript"));
  return await hasLakefile(legacy) ? legacy : undefined;
}

const leanParts = ["types", "def", "spec", "proof"] as const;

/**
 * The Lean modules beside the TypeScript file `file`, whose text is `text`, by name: each of its `.types`, `.def`, `.spec`
 * and `.proof` files there is, named as lsc names them (see `leanBase`).
 */
async function leanModules(file: string, text: string): Promise<string[]> {
  const base = leanBase(file, text);
  const modules: string[] = [];
  for (const part of leanParts) if (await readFile(leanFile(base, part)).then(() => true, () => false)) modules.push(leanModule(base, part));
  return modules;
}

/** A file's proof as the gate built it: its Lake package, the pinned Lean there, and its modules, which that build made. */
type BuiltProof = { pkg: string; lean: { lake: string; lean: string; env: NodeJS.ProcessEnv }; modules: string[] };

/**
 * Each file's proof, built, or the line refusing it. Lean's audit reads a module's .olean as the last build left it,
 * never its source, so each file's Lake package and modules are found once, each package's modules are built with one
 * `lake build` of them all, and a file's proof is credited only when that build exited 0 and reported no declaration
 * that uses sorry (Lake replays the warnings of modules it doesn't rebuild). The audit then reads exactly those modules,
 * in that package, with that Lean. The files are taken not to change while the gate runs.
 */
async function buildProofs(files: readonly string[], texts: ReadonlyMap<string, string>, root: string, run: Run, env: NodeJS.ProcessEnv, show: (path: string) => string): Promise<Map<string, BuiltProof | { problem: string }>> {
  const proofs = new Map<string, BuiltProof | { problem: string }>();
  const packages = new Map<string, { problem: string } | { lean: BuiltProof["lean"]; files: { file: string; modules: string[] }[] }>();
  for (const file of files) {
    const pkg = await lakePackage(file, root);
    if (pkg === undefined) { proofs.set(file, { problem: `PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so Lean's audit can't read its proof` }); continue; }
    if (!packages.has(pkg)) {
      const lean = await pinnedLeanEnvironment(pkg, env);
      packages.set(pkg, "problem" in lean ? { problem: lean.problem } : { lean, files: [] });
    }
    const plan = packages.get(pkg)!;
    if ("problem" in plan) proofs.set(file, { problem: `PROBLEM    Lean's audit of ${show(file)} didn't run: ${plan.problem}` });
    else plan.files.push({ file, modules: await leanModules(file, texts.get(file) ?? "") });
  }
  for (const [pkg, plan] of packages) {
    if ("problem" in plan) continue;
    const modules = [...new Set(plan.files.flatMap(entry => entry.modules))];
    let why: string | undefined;
    if (modules.length) {
      const build = await run([plan.lean.lake, "build", ...modules.map(name => `+${name}`)], pkg, plan.lean.env);
      const output = `${build.stdout}\n${build.stderr}`;
      const error = output.split("\n").find(line => /^error\b/.test(line.trim()));
      if (build.code !== 0) why = `exited ${build.code ?? "without starting"}: ${error === undefined ? tail(build) : shown(error.trim())}`;
      else if (/declaration uses .?sorry/.test(output)) why = "reports a declaration that uses sorry";
    }
    for (const { file, modules: built } of plan.files) {
      proofs.set(file, why === undefined ? { pkg, lean: plan.lean, modules: built }
        : { problem: `PROBLEM    Lean's audit of ${show(file)} didn't run: lake build of its Lake package's modules ${why}, and the audit would read the .olean files an earlier build left` });
    }
  }
  return proofs;
}

export type LemmascriptTrustOptions = {
  /** The TypeScript files to check, absolute. */
  files: readonly string[];
  /** The repository's root, which imports resolve inside and paths print relative to. */
  root: string;
  /** PddKitAudit.lean. */
  auditProgram: string;
  run?: Run;
  /** The TypeScript compiler API; by default the one the pinned lsc carries (see `lscTypeScript`). */
  typescript?: Ts;
  /** The soundness checks on the files, with how they ask lsc; by default every one (soundness.ts), as resolution runs them. */
  soundness?: (files: readonly string[], root: string, lsc: SoundnessLsc) => Promise<SoundnessProblem[]>;
  /**
   * How many files' Lean runs go at once, 1 by default: one Lean run already keeps more than a core busy and takes
   * 5 GiB or more, so on a 4-core, 16 GB machine more at once gain nothing and can run it out of memory.
   */
  jobs?: number;
};

/**
 * `work` on each of `items`, at most `jobs` at once (a whole number from 1; anything else is 1), with its results in the
 * items' order. When one item's work throws, no more start, and it throws that error once the work already started has
 * ended, cleanup included. It throws unless every item's work finished, so no item is ever left out.
 */
async function eachAtMost<T, R>(items: readonly T[], jobs: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const limit = Number.isFinite(jobs) && jobs >= 1 ? Math.floor(jobs) : 1;
  const results: R[] = [];
  let next = 0;
  let finished = 0;
  let failure: { error: unknown } | undefined;
  const worker = async () => {
    while (failure === undefined && next < items.length) {
      const index = next++;
      try {
        results[index] = await work(items[index]!);
        finished++;
      } catch (error) {
        failure ??= { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failure !== undefined) throw failure.error;
  if (finished !== items.length) throw new Error(`${finished} of ${items.length} files' accounts finished`);
  return results;
}

/**
 * lsc reads every TypeScript file of the project, so while one refute check's lsc gen runs, no other scratch copy may
 * be there to read or vanish: the copies' lsc gen runs take turns, and each copy is there only for its own.
 */
let lscGenTurn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = lscGenTurn.then(work, work);
  lscGenTurn = turn.catch(() => undefined);
  return turn;
}

/** What one function, refuted SPOT or file's audit is called in the ledger: a name holds no space, so the key reads back whole. */
const proofKey = (name: string, file: string) => `${name} in ${file}`;

/**
 * The obligations of each file the account read whole (`extracted`), each named for the file as the account shows it:
 * a `proof` of each function lsc extracts, a `refuted` of each refuted SPOT, by its function's name, and the file's own
 * `audit`, Lean's audit of its modules read whole, which every file has, so no file it read goes unchecked. The lines
 * of a file the account wasn't given come back to print.
 */
function lemmascriptObligations(ledger: TrustLedger, lines: string[], read: { files: readonly string[]; extracted: ReadonlyMap<string, Extracted>; refutes: ReadonlyMap<string, readonly Refute[]>; show: (path: string) => string }): void {
  for (const file of read.files) {
    const report = read.extracted.get(file);
    if (report === undefined) continue;
    const source = read.show(file);
    const asked = [
      ...report.functions.map(name => ({ kind: "proof", key: proofKey(name, source) })),
      ...[...new Set((read.refutes.get(file) ?? []).map(refute => refute.name))].map(name => ({ kind: "refuted", key: proofKey(name, source) })),
      { kind: "audit", key: source },
    ];
    for (const { kind, key } of asked) {
      const unknown = ledger.obligation(source, kind, key, source);
      if (unknown !== undefined) lines.push(unknown);
    }
  }
}

/**
 * `file` named in the folder it really is in, spelled from `root`, when that folder is inside the project; else `file` as
 * it is. lsc reads a file in its tsconfig.json's project only by the path that project lists it at, so a file named
 * through a link to a folder inside the project is read as created, and the trust gate's account and mutate's check
 * step are the same however its folder is named. The file's own name stays the one it was given, a link or not, so a
 * file that isn't a test stays one; a folder whose real path is outside the project keeps its name, so no link leads the
 * check out of the project.
 */
function inRealFolder(root: string, file: string): string {
  const real = (path: string) => {
    try {
      return realPathAsStored(path);
    } catch {
      return resolve(path);
    }
  };
  const inside = relative(real(root), real(dirname(file)));
  return leavesFolder(inside) ? file : join(root, inside, basename(file));
}

/** The trust account of `files`, as lines ending with the verdict, and whether it holds. */
export async function lemmascriptTrust(options: LemmascriptTrustOptions): Promise<{ text: string; ok: boolean }> {
  const run = options.run ?? spawnRun;
  const root = resolve(options.root);
  /** A file as the gate shows it: its path from the project's real top, the same for every way of naming it. */
  const show = (path: string) => shownPath(root, path);
  /** Which file `path` names: its real path as the system names it, or the path itself where that can't be read. */
  const identity = (path: string) => {
    try {
      return realPathAsStored(path);
    } catch {
      return resolve(path);
    }
  };
  // Each file by the one name it was given. Two names of one file (through a link, in another case, by an 8.3 name) are
  // refused, never read as one: each name is a module of its own, which may be a test where the other isn't, or read its
  // imports from elsewhere.
  const named = new Map<string, string>();
  const twice: [first: string, second: string][] = [];
  for (const file of options.files.map(file => resolve(file))) {
    const first = named.get(identity(file));
    if (first === undefined) named.set(identity(file), file);
    else if (first !== file) twice.push([first, file]);
  }
  // Then each is read, and the tools run on it and its scratch copy is written beside it, in the folder it really is in.
  for (const [at, file] of named) named.set(at, inRealFolder(root, file));
  const files = [...named.values()].sort((a, b) => show(a) < show(b) ? -1 : show(a) > show(b) ? 1 : 0);
  /** The name this gate reads the file at `path` by, when it is one of the files it checks, however `path` names it. */
  const checked = (path: string) => named.get(identity(path));
  const lines: string[] = [];
  const ledger = new TrustLedger();
  for (const file of files) ledger.source(show(file));
  const fail = (line: string) => { lines.push(ledger.refusal(line)); };
  for (const [first, second] of twice) fail(`PROBLEM    ${show(first)} is named twice, as ${first} and ${second}: name each file once, since each name is read as a module of its own`);
  const env = { ...process.env, LSC_RUN_LOG: "false" };
  const extracted = new Map<string, Extracted>();
  /** lsc extract's report of each file, as the soundness checks read it. */
  const reports = new Map<string, LscReport>();
  const sources = new Map<string, SourceText>();
  const sites: Site[] = [];
  /** The imports that carry an imported function's assumption already, by file, line, extern and contract. */
  const carried = new Set<string>();
  // The pinned lsc pdd-kit installed, run by this Node.js: never an lsc on PATH.
  let lsc: string | undefined;
  try {
    lsc = lscPackage(lscPin.version, lscHome()).entry;
  } catch (error) {
    fail(`PROBLEM    the pinned lsc can't run, so nothing lsc assumes can be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  const typescript = options.typescript ?? lscTypeScript();
  const resolutions = new Map<string, Record<string, unknown>>();
  let missingTypeScript = false;
  const needTypeScript = (why: string) => {
    if (typescript === undefined && !missingTypeScript) { missingTypeScript = true; fail(`PROBLEM    TypeScript's compiler, which the pinned lsc carries, can't be loaded, so ${why} can't be read`); }
    return typescript;
  };
  /**
   * The TypeScript program lsc reads `file` in, as its SourceProjects loads one: the project of the nearest tsconfig.json,
   * shared by the files it holds; a project of its own for a file that config doesn't hold (its files and that file); and
   * for a file with no tsconfig.json, a project of its own with lsc's default options. Only the shared projects are kept
   * for other files, so no file's globals or augmentations reach another's.
   */
  const configured = new Map<string, TsProgram>();
  /** Each folder's nearest tsconfig.json, and each one's files and options as TypeScript parses it, read once a run. */
  const nearestConfig = new Map<string, string | undefined>();
  const parsedConfigs = new Map<string, { fileNames: string[]; held: Set<string>; options: Record<string, unknown> }>();
  const projectConfig = (ts: Ts, file: string) => {
    const folder = dirname(file);
    if (!nearestConfig.has(folder)) nearestConfig.set(folder, ts.findConfigFile(folder, path => ts.sys.fileExists(path)));
    const config = nearestConfig.get(folder);
    if (config === undefined) return undefined;
    let parsed = parsedConfigs.get(config);
    if (parsed === undefined) {
      const read = ts.parseJsonConfigFileContent(ts.readConfigFile(config, path => ts.sys.readFile(path)).config, ts.sys, dirname(config));
      const fileNames = read.fileNames ?? [];
      parsed = { fileNames, held: new Set(fileNames.map(name => resolve(name))), options: read.options };
      parsedConfigs.set(config, parsed);
    }
    return { config, ...parsed };
  };
  /**
   * The project lsc reads `file` in when it shares one: the nearest tsconfig.json, when that config holds the file. A
   * file it doesn't hold, or with no tsconfig.json, gets a project of its own from lsc, with its own ambient
   * declarations and augmentations, so it shares none (undefined). Two files in one shared project see the same
   * declarations; what an extern's contract names is read apart, since lsc resolves it in the caller's own Lean.
   */
  const sharedProject = (ts: Ts, file: string): string | undefined => {
    const project = projectConfig(ts, file);
    return project?.held.has(resolve(file)) ? resolve(project.config) : undefined;
  };
  const programFor = (ts: Ts, file: string): TsProgram => {
    const project = projectConfig(ts, file);
    if (project === undefined) return ts.createProgram({ rootNames: [file], options: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } });
    if (!project.held.has(resolve(file))) return ts.createProgram({ rootNames: [...project.fileNames, file], options: project.options });
    let program = configured.get(project.config);
    if (program === undefined) {
      program = ts.createProgram({ rootNames: project.fileNames, options: project.options });
      configured.set(project.config, program);
    }
    return program;
  };
  /**
   * The declarations lsc's Lean for `file` may take each extern from, keyed by the extern's name, as lsc's extract finds
   * them: a call whose callee (a name, or `a.b`) TypeScript resolves, through any import, re-export or
   * `import x = require(…)`, to a function declared in another file (not a declaration file) is an extern named by the
   * callee's text, and the calls in that function's body are read the same way from its file, however deep. lsc keeps
   * the first declaration it meets for a name, so a name two declarations reach can't be tied to one. Every call in
   * `file` is read, not only those in its functions' bodies, so a name is refused rather than tied wrong. Each entry
   * holds the declaration's file, its place there and its name, whether it is a function of that file's top level (the only kind lsc proves
   * under its name: a method of the same name is another declaration), the file of the call that reached it, and the
   * line of the import the call's first name is bound by there, when it is bound by one.
   */
  const externDeclarations = new Map<string, Map<string, { file: string; at: number; name: string; topLevel: boolean; site: string; importLine?: number }[]>>();
  const declarationsOf = (ts: Ts, file: string) => {
    let found = externDeclarations.get(file);
    if (found !== undefined) return found;
    found = new Map();
    externDeclarations.set(file, found);
    const program = programFor(ts, file);
    const checker = program.getTypeChecker();
    const kind = ts.SyntaxKind;
    const read = new Set<TsNode>();
    const calls = (node: TsNode, site: string): void => {
      if (node.kind === kind.CallExpression) {
        const callee = node.expression as TsNode & { expression?: TsNode; name?: TsNode & { text?: string } };
        if (callee.kind === kind.Identifier || callee.kind === kind.PropertyAccessExpression) register(callee, site);
      }
      ts.forEachChild(node, child => calls(child, site));
    };
    const register = (callee: TsNode & { expression?: TsNode; name?: TsNode & { text?: string } }, site: string) => {
      const at = callee.kind === kind.PropertyAccessExpression ? callee.name! : callee;
      // The binding the call's first name resolves to at the call: an import there (a named or default import, a
      // namespace import, `import x = require(…)`), whose line carries the assumption's TRUSTED comment.
      let head: TsNode = callee;
      while (head.kind === kind.PropertyAccessExpression) head = head.expression as TsNode;
      const bound = head.kind === kind.Identifier ? checker.getSymbolAtLocation(head) : undefined;
      const binding = bound !== undefined && (bound.flags & ts.SymbolFlags.Alias!) !== 0 ? bound.declarations?.[0] : undefined;
      let statement = binding as (TsNode & { parent?: TsNode }) | undefined;
      while (statement !== undefined && statement.kind !== kind.ImportDeclaration && statement.kind !== kind.ImportEqualsDeclaration) statement = statement.parent as typeof statement;
      const importLine = statement !== undefined && resolve(binding!.getSourceFile().fileName) === site
        ? binding!.getSourceFile().getLineAndCharacterOfPosition(statement.getStart()).line + 1 : undefined;
      let symbol = checker.getSymbolAtLocation(at);
      if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias!) !== 0) symbol = checker.getAliasedSymbol(symbol);
      const declarations = symbol?.declarations ?? [];
      if (declarations.length === 0 || declarations.some(declaration => resolve(declaration.getSourceFile().fileName) === site)) return;
      const external = declarations[0]!;
      const from = resolve(external.getSourceFile().fileName);
      if (from.endsWith(".d.ts")) return;
      const text = (node: TsNode) => String((node as unknown as { getText(): string }).getText());
      const qualified = callee.kind === kind.PropertyAccessExpression ? `${text(callee.expression!)}.${callee.name!.text}` : text(callee);
      const named = external.name as { text?: string } | undefined;
      const holder = (external.kind === kind.VariableDeclaration ? ((external.parent as TsNode).parent as TsNode).parent : external.parent) as TsNode | undefined;
      const topLevel = (external.kind === kind.FunctionDeclaration || external.kind === kind.VariableDeclaration) && holder?.kind === kind.SourceFile;
      const entries = found!.get(qualified) ?? [];
      // The declaration is the one at its place in its file: two of one name in a file (methods of two classes) are two.
      const place = external.getStart();
      if (!entries.some(entry => entry.file === from && entry.at === place && entry.site === site && entry.importLine === importLine)) entries.push({ file: from, at: place, name: named?.text ?? "", topLevel, site, ...importLine === undefined ? {} : { importLine } });
      found!.set(qualified, entries);
      if (read.has(external)) return;
      read.add(external);
      const body = (external.body ?? (external.initializer as TsNode | undefined)?.body) as TsNode | undefined;
      if (body !== undefined) calls(body, from);
    };
    const own = program.getSourceFile(file);
    if (own !== undefined) calls(own, resolve(file));
    return found;
  };
  /**
   * Where the extern named `qualified` in `file`'s Lean comes from (`declarationsOf`): the one declaration every call
   * of that name reaches, or undefined when none does or two do. Its anchor, where a TRUSTED comment may carry the
   * assumption, is the import the call's first name is bound by at a call that reaches it, in `file` itself or in another
   * file this gate checks, never in a file it doesn't, whose comments it doesn't read. It has none when any call of the
   * name is bound by something else there (a parameter, a local), which no import's comment speaks for.
   */
  const provenanceOf = (ts: Ts, file: string, qualified: string): { from: string; at: number; name: string; topLevel: boolean; via: string; anchor?: { line: number; source: SourceText } } | undefined => {
    const entries = declarationsOf(ts, file).get(qualified) ?? [];
    if (entries.length === 0 || !entries.every(entry => entry.file === entries[0]!.file && entry.at === entries[0]!.at)) return undefined;
    const own = resolve(file);
    const ordered = [...entries].sort((a, b) => (a.site === own ? -1 : b.site === own ? 1 : 0));
    const declaration = { from: entries[0]!.file, at: entries[0]!.at, name: entries[0]!.name, topLevel: entries[0]!.topLevel };
    if (entries.some(entry => entry.importLine === undefined)) return { ...declaration, via: ordered[0]!.site };
    for (const entry of ordered) {
      const named = entry.site === own ? file : checked(entry.site) === entry.site ? entry.site : undefined;
      const source = named === undefined ? undefined : sources.get(named);
      if (source !== undefined && entry.importLine !== undefined) return { ...declaration, via: named!, anchor: { line: entry.importLine, source } };
    }
    return { ...declaration, via: ordered[0]!.site };
  };

  /**
   * The declaration `name` names at `file`'s top level, through any import, as TypeScript resolves it there: where a
   * contract on one of the file's top-level functions takes the name from. Undefined when the name names nothing there.
   */
  const topLevelDeclaration = (ts: Ts, file: string, name: string): { from: string; at: number } | undefined => {
    const program = programFor(ts, file);
    const own = program.getSourceFile(file);
    if (own === undefined) return undefined;
    const checker = program.getTypeChecker();
    let symbol = checker.getSymbolsInScope(own, ts.SymbolFlags.Value! | ts.SymbolFlags.Alias!).find(candidate => candidate.name === name);
    if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias!) !== 0) symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol?.declarations?.[0];
    return declaration === undefined ? undefined : { from: resolve(declaration.getSourceFile().fileName), at: declaration.getStart() };
  };

  for (const file of files) {
    const text = await readFile(file, "utf8").catch(() => undefined);
    if (text === undefined) { lines.push(ledger.incomplete(`PROBLEM    ${show(file)} can't be read`)); continue; }
    sources.set(file, readSourceText(file, text, "typescript"));
    if (lsc === undefined) continue;
    const result = await run([process.execPath, lsc, "extract", file], root, env);
    const report = result.code === 0 ? readExtract(result.stdout) : `it exited ${result.code ?? "without starting"}: ${printedTail((result.stderr || result.stdout).trim().split("\n").slice(-3).join(" "))}`;
    if (typeof report === "string") { lines.push(ledger.incomplete(`PROBLEM    lsc extract ${show(file)} failed, so nothing it assumes or proves can be read: ${report}`)); continue; }
    extracted.set(file, report);
    reports.set(file, JSON.parse(result.stdout) as LscReport);
  }

  // Every soundness check resolution runs (soundness.ts), on the files this gate credits, as one unit: a unit routed to
  // LemmaScript before a check existed, or changed since, meets each check again here, and its proof doesn't count while
  // one refuses it. A check that can't run refuses, as it does in resolution.
  if (lsc !== undefined && files.every(file => extracted.has(file))) {
    const entry = lsc;
    const asked: SoundnessLsc = {
      extract: async file => ({ report: reports.get(resolve(root, file))! }),
      // With Node.js flags, as generateLeanWith gives them, the run takes none of Node.js's settings from the environment.
      run: async (args, given = {}) => {
        const base = given.node === undefined ? env : Object.fromEntries(Object.entries(env).filter(([name]) => !/^NODE_/i.test(name)));
        const ran = await run([process.execPath, ...given.node ?? [], entry, ...args], root, { ...base, ...given.env });
        return { ok: ran.code === 0, stdout: ran.stdout, stderr: ran.stderr, why: ran.code === 0 ? "" : lscReason(ran.stderr, ran.stdout, `it exited ${ran.code ?? "without starting"}`) };
      },
    };
    // The checks read a unit's files together, as resolution does, and only them: one unit's code, such as a dynamic
    // import in another unit's test, never counts in another's checks. A unit here is a file that isn't a test, the test
    // beside it, and each file this gate checks that those import, however deep, as TypeScript resolves the imports; a
    // test whose code this gate doesn't check is a unit of its own.
    const ts = needTypeScript("which files each unit's soundness checks read");
    const importsOf = new Map<string, string[]>();
    const imported = (file: string) => {
      let found = importsOf.get(file);
      if (found === undefined) {
        const text = sources.get(file)?.lines.join("\n") ?? "";
        found = ts === undefined ? [] : [...new Set(moduleSpecifiers(ts, file, text).map(specifier => resolveWith(ts, resolutions, specifier, file)).map(target => target === undefined ? undefined : checked(target)).filter((target): target is string => target !== undefined && target !== file))];
        importsOf.set(file, found);
      }
      return found;
    };
    const testOf = (file: string) => checked(file.replace(/(\.[cm]?ts)$/, ".test$1"));
    const units = files.filter(file => !isTestFile(file) || !files.includes(checked(file.replace(/\.test(\.[cm]?ts)$/, "$1")) ?? "")).map(file => {
      const own = isTestFile(file) ? [file] : [file, ...[testOf(file)].filter((test): test is string => test !== undefined && test !== file)];
      const unit = new Set(own);
      const queue = [...own];
      while (queue.length) for (const next of imported(queue.pop()!)) if (!isTestFile(next) && !unit.has(next)) { unit.add(next); queue.push(next); }
      return [...unit];
    });
    const seen = new Set<string>();
    for (const unit of ts === undefined ? [] : units) {
      let found: SoundnessProblem[];
      try {
        found = await (options.soundness ?? ((checked, at, how) => soundnessProblems(checked, at, how, new AbortController().signal, { importsAccounted: true })))(unit, root, asked);
      } catch (error) {
        found = [{ file: unit[0]!, check: "soundness", detail: `the checks couldn't run: ${error instanceof Error ? error.message : String(error)}`, reason: "" }];
      }
      for (const problem of found) {
        const line = `UNSOUND    ${show(resolve(root, problem.file))}${problem.line === undefined ? "" : `:${problem.line}`}  ${problem.check}: ${problem.detail}`;
        if (!seen.has(line)) { seen.add(line); fail(line); }
      }
    }
  }

  /** The refuted SPOTs of each test file that holds one, which nothing outside the tests may import. */
  const refutes = new Map<string, Refute[]>();
  for (const file of files) {
    const source = sources.get(file);
    const report = extracted.get(file);
    if (source === undefined || report === undefined) continue;
    // //@ skip: never, but on a refuted SPOT.
    const skipped = skipsOf(file, source);
    for (const other of skipped.others) fail(`SKIP       ${show(file)}:${other.line}  //@ skip leaves ${other.name ?? "a statement"} out of what lsc verifies, whatever comment it has: verify it instead (only a refuted SPOT, a whole function of a *.test.ts marked // pdd_refute: <name>, may carry it)`);
    if (skipped.refutes.length) refutes.set(file, skipped.refutes);
    // //@ verify: lsc then extracts only the functions that carry it, so the rest would pass unproved.
    if (source.lines.some(line => directive("verify").test(line))) {
      // The copy goes beside the file, where lsc reads the file's imports and settings from, under a name no one can know
      // before. writeNewFile makes it a new file, never written through what has its name, so once it is written it is
      // the check's own, and removed however lsc goes; a refused write leaves whatever was there. The name doesn't hold
      // the file's, so a file whose name is near the system's limit still has room for its copy.
      const copy = join(dirname(file), `.pdd-kit-noverify-${randomBytes(8).toString("hex")}.ts`);
      const unwritten = scratchLink(root, copy, show) ?? await writeNewFile(copy, source.lines.map((line, index) => line.replace(/^([ \t]*)\/\/@ verify\b/, "$1//  verify") + source.ends[index]!).join("")).then(() => undefined, (error: Error) => error.message);
      if (unwritten !== undefined) fail(`PROBLEM    ${show(file)} has //@ verify, and its copy without it can't be written beside it (${unwritten}), so what it leaves out can't be read`);
      else try {
        const all = await run([process.execPath, lsc!, "extract", copy], root, env);
        const every = all.code === 0 ? readExtract(all.stdout) : "it failed";
        if (typeof every === "string") fail(`PROBLEM    ${show(file)} has //@ verify, and lsc extract without it ${every}, so what it leaves out can't be read`);
        else for (const left of every.functions.filter(name => !report.functions.includes(name))) fail(`VERIFY     ${show(file)}: //@ verify leaves ${left} out of what lsc verifies: verify every function, or move it out of the file`);
      } finally {
        await rm(copy, { force: true });
      }
    }
    // Each extern lsc assumes: an //@ extern site with its TRUSTED comment, or a function a checked file proves. lsc's
    // opaque for it is a Lean function of its arguments, so the account says what that assumes beside the contract.
    const placed = externSites(source);
    for (const extern of report.externs) {
      const at = placed.filter(site => site.name === extern.qualified).map(site => site.line);
      const contract = extern.requires.length || extern.ensures.length ? `whose contract is the axiom ${extern.flat}_spec` : "with no contract";
      if (at.length) { sites.push({ label: `//@ extern ${extern.qualified} (lsc's opaque ${extern.flat}, ${contract}; ${assumesPure})`, source, anchors: at }); continue; }
      // Not an //@ extern: a function imported from another file, which the code calls. It is proved only when the file
      // it comes from is one this gate checks and lsc reads the function there; otherwise lsc assumes it, an opaque
      // function (deterministic and pure) and any contract an axiom, and the import carries its TRUSTED comment.
      const ts = needTypeScript(`the import ${extern.qualified} comes from`);
      if (ts === undefined) continue;
      const bound = provenanceOf(ts, file, extern.qualified);
      const binding = bound?.anchor;
      const from = bound?.from;
      const through = bound === undefined || bound.via === file || bound.via === resolve(file) ? "" : ` through ${show(bound.via)}`;
      const name = bound?.name;
      const checkedAs = from === undefined ? undefined : checked(from);
      // The import is proved by the file this gate checked only under the very name it imports: each name of one source
      // reads its own imports from where that name puts it, so another name of it is another module of that source.
      const input = checkedAs !== undefined && checkedAs === from ? checkedAs : undefined;
      // Proved only by the function of that name at the checked file's top level, the one lsc extracts under the name, and
      // only when lsc reads that file in the one project it reads this one in.
      const shared = sharedProject(ts, file);
      const sameContext = input === undefined || (shared !== undefined && shared === sharedProject(ts, input));
      const checkedHere = input !== undefined && sameContext && bound?.topLevel === true && name !== undefined && name !== "default" && extracted.get(input)?.functions.includes(name) === true;
      // lsc resolves the contract's names in this file's Lean, against its own functions, types and imports, so the
      // contract says here what was proved there only when each name beyond the function's parameters is resolved alike
      // in both: `undefined`, which lsc reads before any binding (tools/src/resolve.ts, resolveExpr), or a function this
      // file's Lean takes as an extern from the very declaration the name names in the checked file, which this gate
      // proves or carries as an extern of this file in its own right. A call `x.m(…)` is an extern of either file's Lean
      // when that file has one of the name `x.m`, so it is alike when neither has, or both take it from one declaration.
      // A parameter is the clause's own only under the name both files bind at its place: lsc reports the call's labels
      // here, which an overload can give otherwise than the definition the clause was written over.
      const exporter = checkedHere ? extracted.get(input!)! : undefined;
      const binders = exporter?.signatures.get(name!)?.positions?.map(position => position.kind === "simple" || position.kind === "rest" ? position.binds[0] : undefined) ?? [];
      const params = (extern.signature.params ?? []).map(param => param.name).filter((param, index) => binders[index] === param);
      const read = checkedHere ? [...extern.requires, ...extern.ensures].map(clause => clauseNames(clause, params)) : [];
      const same = (one: { from: string; at: number } | undefined, other: { from: string; at: number } | undefined) => one !== undefined && other !== undefined && one.from === other.from && one.at === other.at;
      // A name an //@ extern of either file declares is that extern there, with the contract that file gives it, which
      // lsc takes before any import of the name.
      const placedThere = checkedHere ? externSites(sources.get(input!)!) : [];
      const declaredHere = (named: string) => placed.some(site => site.name === named) || placedThere.some(site => site.name === named);
      const alike = (named: string) => {
        if (named === "undefined") return true;
        if (declaredHere(named)) return false;
        if (!report.externs.some(other => other.qualified === named) || report.functions.includes(named)) return false;
        // The extern here is the checked file's declaration, and so is what the name means at this file's own top level,
        // so no declaration of this file's own stands in for it.
        const there = topLevelDeclaration(ts, input!, named);
        return same(provenanceOf(ts, file, named), there) && same(topLevelDeclaration(ts, file, named), there);
      };
      // A call x.m(…) is the extern x.m in a file whose Lean has one, else a call of x's member: alike when both files
      // take the extern from one declaration, or neither has it and x is the clause's own or alike.
      const callAlike = (call: { name: string; receiver?: string }) => {
        if (declaredHere(call.name)) return false;
        const here = report.externs.some(other => other.qualified === call.name);
        const there = exporter!.externs.some(other => other.qualified === call.name);
        if (!here && !there) return call.receiver === undefined || alike(call.receiver);
        return here && there && same(provenanceOf(ts, file, call.name), provenanceOf(ts, input!, call.name));
      };
      const foreign = read.some(names => names === undefined) ? "holds text lsc's spec language doesn't" : [
        ...[...new Set(read.flatMap(found => found?.names ?? []))].filter(named => !alike(named)),
        ...[...read.flatMap(found => found?.calls ?? []).reduce((kept, call) => kept.set(call.name, kept.get(call.name)?.receiver === undefined ? call : kept.get(call.name)!), new Map<string, { name: string; receiver?: string }>()).values()].filter(call => !callAlike(call)).map(call => call.name),
      ].map(named => `\`${named}\``).concat([...new Set(read.flatMap(found => found?.types ?? []))].map(type => `the type \`${type}\``)).join(", ");
      const proved = checkedHere && foreign === "";
      const which = checkedAs !== undefined && input === undefined
        ? `which this gate checks only as ${show(checkedAs)}, another name of that source, which reads its own imports from where that name puts it`
        : !sameContext ? `which this gate checks in ${show(input!)}, but lsc reads the two in no one project (one tsconfig.json that holds both), so its contract may name other declarations here`
        : checkedHere && foreign.startsWith("holds") ? `which this gate checks in ${show(input!)}, but its contract ${foreign}, so what it names here can't be read`
        : checkedHere ? `which this gate checks in ${show(input!)}, but its contract names ${foreign}, which lsc resolves in this file's Lean against this file's own functions, types and imports, and this file doesn't import it from where ${show(input!)} takes it, so the contract may say something else here than what was proved there`
        : "which no file this gate checks proves";
      // The importing file's Lean takes the function as an opaque over its TypeScript types, and its contract as an axiom
      // over every value of them: a binder the definition gives another type, as a //@ type line does (nat for a
      // number), makes that axiom say what the proof never covered, which can prove anything (upstream LemmaScript#469).
      const mismatch = checkedHere ? typedImport(extern, extracted.get(input!)!, report, name!) : { typed: false, differs: [] };
      // The axiom is the contract lsc writes here, which must be the one the checked file proves: an import lsc reads
      // elsewhere than the gate does gives another.
      const own = checkedHere ? extracted.get(input!)!.contracts.get(name!) : undefined;
      const sameContract = own === undefined || (JSON.stringify(own.requires) === JSON.stringify(extern.requires) && JSON.stringify(own.ensures) === JSON.stringify(extern.ensures));
      const clauses = (contract: { requires: string[]; ensures: string[] }) => [...contract.requires.map(clause => `requires ${clause}`), ...contract.ensures.map(clause => `ensures ${clause}`)].join("; ") || "no contract";
      if (!sameContract) fail(`IMPORT     ${show(bound?.via ?? file)}${binding === undefined ? "" : `:${binding.line}`}  imports ${extern.qualified} from ${show(input!)}${through}, but lsc's axiom ${extern.flat}_spec here states ${clauses(extern)}, and ${show(input!)} proves ${clauses(own!)}: lsc read the function from another import than the gate did, so the proof there doesn't cover the axiom here. Import the function under one name from one module everywhere the file reaches`);
      else if (mismatch.differs.length) fail(`IMPORT     ${show(bound?.via ?? file)}${binding === undefined ? "" : `:${binding.line}`}  imports ${extern.qualified} from ${show(input!)}${through}, ${mismatch.differs.join(", ")}: lsc's opaque ${extern.flat} here takes the types the call declares, and its axiom ${extern.flat}_spec holds for every value of them, so unless lsc shows they are the definition's, it can prove what the proof there never covered. ${mismatch.typed ? "Drop the //@ type line and state the bound as a //@ requires, or don't import the function" : "Declare the function's parameters and result alike in both files, with no destructured parameter and no alias lsc types otherwise, or don't import the function"}`);
      else if (proved) lines.push(`proven     ${extern.qualified}  imported from ${show(input!)}${through}, which this gate checks too`);
      else {
        // One import carries one assumption: a core's import of an unproved function, which its test's Lean declares too,
        // is counted once for both files, so its one TRUSTED comment carries it.
        // Counted once only for the same import line, extern, declaration and contract: two imports on one line, or two
        // externs whose Lean names flatten alike (a_b and a.b), are two assumptions, each needing its own comment.
        const carriedAt = bound?.anchor === undefined ? undefined : JSON.stringify([bound.via, bound.anchor.line, extern.qualified, bound.from, bound.at, extern.requires, extern.ensures]);
        if (carriedAt !== undefined && carried.has(carriedAt)) continue;
        if (carriedAt !== undefined) carried.add(carriedAt);
        sites.push({ label: `imported ${extern.qualified}${through}, ${which} (lsc's opaque ${extern.flat}, ${contract}; ${assumesPure})`, ...bound?.anchor === undefined ? {} : { source: bound.anchor.source }, anchors: binding === undefined ? [] : [binding.line] });
      }
    }
  }

  // A refuted SPOT is never code anything outside the tests uses: no other file may import its test file at all, as
  // TypeScript resolves the imports, re-exports, dynamic imports and requires of every tracked script.
  if (refutes.size) {
    const ts = needTypeScript("which files import a refuted SPOT");
    if (ts !== undefined) {
      const git = resolveProgram("git");
      const listed = git === undefined ? { code: null, stdout: "", stderr: "no git in an absolute folder of PATH" } : await run([git, "ls-files", "-z", "--", "*.ts", "*.tsx", "*.mts", "*.cts", "*.js", "*.jsx", "*.mjs", "*.cjs"], root);
      if (listed.code !== 0) fail(`PROBLEM    git ls-files failed, so which files import a refuted SPOT can't be read: ${printedTail(listed.stderr.trim().slice(0, 200))}`);
      for (const importer of listed.stdout.split("\0").filter(Boolean).map(path => resolve(root, path)).filter(path => !isTestFile(path) && !path.split(sep).includes("node_modules"))) {
        const text = await readFile(importer, "utf8").catch(() => undefined);
        if (text === undefined) continue;
        for (const specifier of new Set(moduleSpecifiers(ts, importer, text))) {
          const target = resolveWith(ts, resolutions, specifier, importer);
          const refuted = target === undefined ? undefined : checked(target);
          if (target !== undefined && refuted !== undefined && refutes.has(refuted)) fail(`SKIP       ${show(importer)} imports ${show(target)}, which holds a refuted SPOT: a refuted SPOT is never code anything outside the tests uses`);
        }
      }
    }
  }

  lemmascriptObligations(ledger, lines, { files, extracted, refutes, show });

  const trust = matchTrusted(sites, [...sources.values()], () => true, root);
  for (const line of trust.lines) lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);

  // Lean's own account of each file's modules, built first, one file at a time in each Lean run: a SPOT file's types
  // declare the opaque functions its code file defines, so the two can't load into one environment. The builds come
  // first, one package at a time; then the files' runs go side by side, at most `jobs` at once, and their lines come out
  // in the files' order.
  const proofs = await buildProofs(files.filter(file => extracted.has(file)), new Map([...sources].map(([file, source]) => [file, writtenText(source)])), root, run, env, show);
  const accounts = await eachAtMost(files, options.jobs ?? 1, async file => {
    const account = { lines: [] as string[] };
    const failed = (line: string) => { account.lines.push(ledger.refusal(line)); };
    const report = extracted.get(file);
    const proof = proofs.get(file);
    if (report === undefined || proof === undefined) return account;
    if ("problem" in proof) { failed(proof.problem); return account; }
    const { pkg, lean, modules } = proof;
    const audit = await run([lean.lake, "env", lean.lean, "--run", options.auditProgram, ...modules], pkg, lean.env);
    const parsed = parseLeanAudit(audit.stdout, modules);
    if (audit.code !== 0) failed(`PROBLEM    Lean's audit of ${show(file)} exited ${audit.code ?? "without starting"}: ${printedTail((audit.stderr || "").trim().split("\n").slice(-3).join(" "))}`);
    for (const problem of parsed.problems) failed(`PROBLEM    Lean's audit of ${show(file)}: ${problem}`);
    if (audit.code === 0 && !parsed.problems.length) ledger.evidence("audit", show(file), `Lean's audit of ${modules.length} module(s)`);
    const byName = new Map(parsed.constants.map(constant => [constant.name, constant]));
    /** The axioms lsc writes for the externs it assumes, as `<module>\0<name>`. */
    const generated = new Set(report.externs.filter(extern => extern.requires.length || extern.ensures.length).map(extern => `${leanModule(leanBase(file, writtenText(sources.get(file)!)), "types")}\0${extern.flat}_spec`));
    for (const name of report.functions) {
      const theorem = byName.get(`${name}.spec`);
      const triple = byName.get(`${name}.spec_triple`);
      if (theorem?.kind === "theorem" && triple?.kind === "def" && parsed.states.get(theorem.name) === triple.name) {
        ledger.evidence("proof", proofKey(name, show(file)), theorem.module);
        account.lines.push(`proven     ${name}  ${show(file)}  ${theorem.module} proves ${name}.spec, the generated ${name}.spec_triple`);
      } else account.lines.push(`NO PROOF   ${name}  ${show(file)}  no theorem ${name}.spec states the generated ${name}.spec_triple: write prove_correct ${name} in its .proof.lean`);
    }
    const externAxioms = [...new Set([...generated].map(entry => entry.split("\0")[1]!))];
    for (const constant of parsed.constants) {
      const externAxiom = generated.has(`${constant.module}\0${constant.name}`);
      if (!passesGate(constant.axioms, externAxioms, constant.kind, externAxiom, constant.extern, constant.implemented_by !== null)) {
        failed(`LEAN       ${constant.module} ${constant.kind} ${constant.user_name}: ${escapes(constant, externAxioms, externAxiom).join("; ")}`);
      }
    }
    const refuted = refutes.get(file);
    if (refuted !== undefined) {
      for (const result of await refuteCheck({ file, source: sources.get(file)!, refutes: refuted, root, pkg, lean, lsc: lsc!, run, env, show, typescript, ledger, lines: account.lines })) {
        if (result.ok) ledger.evidence("refuted", proofKey(result.name!, show(file)), "Lean doesn't prove it with its //@ skip off");
        // Lean proving a refuted SPOT is its obligation left without evidence, which the verdict counts.
        if (result.ok || result.verified) account.lines.push(result.line);
        else failed(result.line);
      }
    }
    return account;
  });
  for (const account of accounts) lines.push(...account.lines);
  const verdict = ledger.verdict();
  lines.push(...verdict.lines);
  return { text: lines.join("\n"), ok: verdict.justified };
}

/** Why one audited constant fails the gate, whatever comment the source has: `externAxioms` are the axioms lsc wrote for externs, and `externAxiom` whether the constant is one. */
function escapes(constant: AuditedConstant, externAxioms: string[], externAxiom: boolean): string[] {
  const why: string[] = [];
  if (constant.axioms.includes("sorryAx")) why.push("it depends on sorryAx, a proof left open");
  const native = constant.axioms.filter(isNativeAxiom);
  if (native.length) why.push(`native_decide trusts the compiler: ${native.join(", ")}`);
  const other = constant.axioms.filter(axiom => axiom !== "sorryAx" && !isNativeAxiom(axiom) && !isAllowedAxiom(axiom, externAxioms));
  if (other.length) why.push(`it depends on an axiom lsc didn't write for an extern: ${other.join(", ")}`);
  if (constant.kind === "axiom" && !externAxiom) why.push("an axiom lsc didn't write for an extern");
  if (constant.extern) why.push("@[extern]: compiled code runs foreign code in its place");
  if (constant.implemented_by !== null) why.push(`@[implemented_by ${constant.implemented_by}]`);
  return why;
}

/** A refuted SPOT: its function's name, the line its declaration starts on, and the line of its `//@ skip`. */
type Refute = { name: string; at: number; skip: number };

/**
 * Each `//@ skip` of the TypeScript file `file`: the refuted SPOTs, and the line of every other skip with the function
 * it is on, if any. lsc reads a directive on any line of a comment, a block comment's too, so every line is read. A
 * refuted SPOT is a whole top-level function of a test file: its declaration starts the line, below a block of comments
 * that holds the skip and its `// pdd_refute:`.
 */
function skipsOf(file: string, source: SourceText): { refutes: Refute[]; others: { line: number; name: string | undefined }[] } {
  const refutes: Refute[] = [];
  const others: { line: number; name: string | undefined }[] = [];
  for (const [index, raw] of source.lines.entries()) {
    if (!directive("skip").test(raw)) continue;
    const line = index + 1;
    const at = codeAfter(source, line + 1);
    const top = at === undefined ? undefined : blockTop(source, at);
    const name = at === undefined || top === undefined || line < top || /^\s/.test(source.code[at - 1]!) ? undefined : declaredFunction(source.code[at - 1]!);
    const refuted = isTestFile(file) && name !== undefined && source.comments.some(other => other.line >= top! && other.line < at! && /^\/\/\s*pdd_refute:\s*\S/.test(other.text.trim()));
    if (refuted) refutes.push({ name, at: at!, skip: line });
    else others.push({ line, name });
  }
  return { refutes, others };
}

/** Where `path` really is, as the system stores it: the folder a process started there runs in. `path` where that can't be read. */
const realPathOr = (path: string) => {
  try {
    return realPathAsStored(path);
  } catch {
    return path;
  }
};

/**
 * The obligations of the refuted-SPOT check of `files` (refuteSpots): a `refuted` of each refuted SPOT of each test file
 * it read whole (`refutes`), keyed as the trust account keys it. A file that isn't a test, where no refuted SPOT can be,
 * and a test file with none hold nothing to check; a test file it couldn't read is the check's incomplete source. The
 * lines of a file the check wasn't given come back to print.
 */
function refutedObligations(ledger: TrustLedger, lines: string[], read: { files: readonly string[]; refutes: ReadonlyMap<string, readonly Refute[]>; show: (path: string) => string }): void {
  for (const file of read.files) {
    if (isTestFile(file) && !read.refutes.has(file)) continue;
    const source = read.show(file);
    const names = new Set((read.refutes.get(file) ?? []).map(refute => refute.name));
    for (const name of names) {
      const unknown = ledger.obligation(source, "refuted", proofKey(name, source), source);
      if (unknown !== undefined) lines.push(unknown);
    }
    if (!names.size) {
      const unknown = ledger.nothingToCheck(source);
      if (unknown !== undefined) lines.push(unknown);
    }
  }
}

/**
 * The refuted SPOTs of the test files among `files`, each checked as the trust account checks it (refuteCheck), in the
 * Lake package and pinned Lean the account finds for its file: the lines, and what they came to: verified when Lean
 * proves one (the contract allows the answer that SPOT rules out), else refuted when the check's ledger is justified,
 * every refuted SPOT refuted by Lean's own output and every file accounted for (refutedObligations), else unattributed.
 * A `//@ skip` on anything else is the account's to refuse, not this check's. `run` runs Lean and lsc; a file with no
 * refuted SPOT runs nothing.
 */
export async function refuteSpots(options: { files: readonly string[]; root: string; run?: Run; env?: NodeJS.ProcessEnv; typescript?: Ts }): Promise<{ lines: string[]; outcome: "refuted" | "verified" | "unattributed" }> {
  const run = options.run ?? spawnRun;
  const root = resolve(options.root);
  const env = options.env ?? process.env;
  const show = (path: string) => shownPath(root, path);
  const lines: string[] = [];
  const ledger = new TrustLedger();
  let verified = false;
  const problem = (line: string) => { lines.push(ledger.refusal(line)); };
  // Each file named in the folder it really is in, as lsc reads it (inRealFolder).
  const files = [...new Set(options.files.map(file => inRealFolder(root, resolve(root, file))))];
  for (const file of files) ledger.source(show(file));
  // The pinned lsc pdd-kit installed, run by this Node.js, as the trust gate runs it: never an lsc on PATH. It and the
  // TypeScript compiler it carries come from the tools home the check's own shell uses: `env`'s PDD_KIT_TOOLS_HOME, or
  // else its home's as it is (as Node's homedir() reads HOME, or USERPROFILE on Windows), a relative one resolved from
  // the folder the shell's processes really run in, the project copy's real path, as lscHomeSource resolves it there.
  // Looked for only once a refuted SPOT needs it.
  const home = env.PDD_KIT_TOOLS_HOME?.trim() || join((process.platform === "win32" ? env.USERPROFILE : env.HOME) || homedir(), ".pdd-kit", "tools");
  const tools = { ...env, PDD_KIT_TOOLS_HOME: resolve(realPathOr(root), home) };
  let lsc: string | Error | undefined;
  const pinnedLsc = () => {
    try {
      lsc ??= lscPackage(lscPin.version, lscHome(tools)).entry;
    } catch (error) {
      lsc = error instanceof Error ? error : new Error(String(error));
    }
    return lsc;
  };
  // Each test file, read whole: a file that isn't a test holds no refuted SPOT.
  const read = new Map<string, { source: SourceText; refutes: Refute[] }>();
  for (const file of files.filter(isTestFile)) {
    const text = await readFile(file, "utf8").catch(() => undefined);
    if (text === undefined) { lines.push(ledger.incomplete(`PROBLEM    ${show(file)} can't be read, so its refuted SPOTs can't be checked`)); continue; }
    const source = readSourceText(file, text, "typescript");
    read.set(file, { source, refutes: skipsOf(file, source).refutes });
  }
  refutedObligations(ledger, lines, { files, refutes: new Map([...read].map(([file, entry]) => [file, entry.refutes])), show });
  for (const [file, { source, refutes }] of read) {
    if (!refutes.length) continue;
    const pkg = await lakePackage(file, root);
    if (pkg === undefined) { problem(`PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so its refuted SPOTs can't be checked`); continue; }
    const lean = await pinnedLeanEnvironment(pkg, env);
    if ("problem" in lean) { problem(`PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: ${lean.problem}`); continue; }
    const entry = pinnedLsc();
    if (entry instanceof Error) { problem(`PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: the pinned lsc can't run: ${entry.message}`); continue; }
    for (const result of await refuteCheck({ file, source, refutes, root, pkg, lean, lsc: entry, run, env, show, typescript: options.typescript ?? lscTypeScript(tools), ledger, lines })) {
      if (result.ok) ledger.evidence("refuted", proofKey(result.name!, show(file)), "Lean doesn't prove it with its //@ skip off");
      if (result.verified) verified = true;
      // Lean proving a refuted SPOT is its obligation left without evidence, which the verdict counts.
      if (result.ok || result.verified) lines.push(result.line);
      else problem(result.line);
    }
  }
  // The ledger's lines say why it isn't justified; when it is, every refuted SPOT's own line has said so.
  const verdict = ledger.verdict();
  if (!verdict.justified) lines.push(...verdict.lines);
  return { lines, outcome: verified ? "verified" : verdict.justified ? "refuted" : "unattributed" };
}

/** `text` as one line of an account: its first line, without control characters, at most 300 characters. */
const shown = (text: string) => text.split("\n")[0]!.replace(/[\x00-\x1f\x7f-\x9f]/g, "").slice(0, 300);

/** The last lines a run printed, as one line of an account. */
const tail = (result: RunResult) => shown((result.stderr || result.stdout).trim().split("\n").slice(-3).join(" "));

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type LeanMessage = { severity: string; line: number; column: number; text: string };

/**
 * The messages about `path` in the output of `lake lean <path> -- --json`: one JSON object a line, beside lake's own log
 * lines, which are left out. Lake names the file by its real path, which differs from `path` when a link is on the way (as
 * macOS's /var is to /private/var), so a message is about `path` when it names either. `elsewhere` holds the errors Lean
 * reports about any other file, each with its file's name, which no account of `path` may pass over; other files'
 * information and warnings are left out. `malformed` names the first line that is a message Lean can't have printed
 * whole: one that starts as a JSON object and isn't JSON, which may be about any file, or one about `path` that doesn't
 * have the shape Lean gives a message. Either way what Lean said can't be read.
 */
function leanMessages(stdout: string, path: string): { messages: LeanMessage[]; elsewhere: (LeanMessage & { file: string })[]; malformed: string | undefined } {
  const names = new Set([path]);
  try {
    names.add(realPathAsStored(path));
  } catch {
    // A file that is gone has no real path: only its own name names it.
  }
  const messages: LeanMessage[] = [];
  const elsewhere: (LeanMessage & { file: string })[] = [];
  let malformed: string | undefined;
  /** What line `at` (from 0) is, as the account says it: its number, why, and its first 80 characters, each control written out. */
  const quoted = (at: number, why: string, line: string) => `line ${at + 1} ${why}: ${printedTail(line.slice(0, 80))}`;
  for (const [at, line] of stdout.split("\n").entries()) {
    if (!line.startsWith("{")) continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      malformed ??= quoted(at, "isn't JSON", line);
      continue;
    }
    const message = value as { fileName?: unknown; severity?: unknown; pos?: { line?: unknown; column?: unknown }; data?: unknown };
    const shaped = typeof message?.severity === "string" && typeof message.pos?.line === "number" && typeof message.pos.column === "number" && typeof message.data === "string";
    const read = shaped ? { severity: message.severity as string, line: message.pos!.line as number, column: message.pos!.column as number, text: message.data as string } : undefined;
    if (typeof message?.fileName !== "string" || !names.has(message.fileName)) {
      if (typeof message?.fileName === "string" && message.severity === "error") elsewhere.push({ ...read ?? { severity: "error", line: 0, column: 0, text: "" }, file: message.fileName });
      continue;
    }
    if (read === undefined) malformed ??= quoted(at, "isn't one of Lean's messages", line);
    else messages.push(read);
  }
  return { messages, elsewhere, malformed };
}

/** The syntax kind the pinned Lean gives Velvet's `prove_correct` command, as the program below prints it. */
const proveCorrectKind = "commandProve_correct_By_";

/**
 * The commands that can scope a `prove_correct` with `in` and that Lean's tactics take as well, as `set_option … in` and
 * `open … in` a tactic: the check carries them onto each attempt it builds from that proof's script.
 */
const carriedKinds = new Set(["Lean.Parser.Command.set_option", "Lean.Parser.Command.open"]);

/**
 * The Lean program the check reads a proof file's commands with, as `lake env lean --run <program> <kind> <file> <module>
 * [<import>=<module>...]`. It imports what the file's header does, each `<import>` as its `<module>`, and `<module>` too
 * when the header doesn't. It then parses the file one command at a time, as Lean's frontend does: each with the
 * environment and scope the commands before it left. It elaborates every command but those of syntax kind `<kind>`, so the
 * commands after one parse with the syntax, notation and `open`s it declares. Its first JSON line gives the byte after
 * the header's last token (0 when it has none), the range of each import it read as another module, with that module,
 * and whether it added `<module>`, which it imports after the header's own. Each next line is a command: the commands its `in`s chain (`a in b in c` as `a`, `b` and `c`), each with
 * its syntax kind and the UTF-8 byte range of its source, and for a command of `<kind>` the ranges of its arguments too.
 * The last line counts the commands. The first error Lean reports reading the file, or elaborating a command it
 * elaborates, is printed in their place, with its line, and the program exits 1.
 */
const commandsProgram = [
  "import Lean",
  "open Lean Elab",
  "",
  "/-- `stx`'s source, as the UTF-8 byte offsets of its first token's first byte and of the byte after its last token. -/",
  "def range (stx : Syntax) : Json :=",
  "  match stx.getPos?, stx.getTailPos? with",
  "  | some start, some stop => toJson [start.byteIdx, stop.byteIdx]",
  "  | _, _ => Json.null",
  "",
  "/-- The commands `a in b in c` chains, in order: `a`, `b` and `c`. Any other command alone. -/",
  "partial def chained (stx : Syntax) : Array Syntax :=",
  "  if stx.isOfKind ``Parser.Command.in then chained stx[0] ++ chained stx[2] else #[stx]",
  "",
  "/-- An error Lean reports, as the line it prints. -/",
  "def failed (message : Message) : IO Json := do",
  "  return Json.mkObj [(\"error\", Json.mkObj [(\"line\", toJson message.pos.line), (\"column\", toJson message.pos.column), (\"text\", toJson (← message.data.toString))])]",
  "",
  "def main (args : List String) : IO UInt32 := do",
  "  let proof :: path :: required :: renames := args",
  "    | IO.eprintln \"usage: lean --run PddKitCommands.lean <the syntax kind of the commands to leave out> <file> <a module it imports> [<module>=<the module to import for it>...]\"; return 2",
  "  unsafe enableInitializersExecution",
  "  let input ← IO.FS.readFile path",
  "  let inputCtx := Parser.mkInputContext input path",
  "  let (header, start, messages) ← Parser.parseHeader inputCtx",
  "  let mapping := renames.filterMap fun rename => match rename.splitOn \"=\" with",
  "    | [source, target] => some (Name.mkSimple source, target)",
  "    | _ => none",
  "  let renamed := header.raw[2].getArgs.filterMap fun stx => do",
  "    let name ← (stx.getArgs.filter (·.isIdent)).back?",
  "    (mapping.lookup name.getId).map fun target => Json.mkObj [(\"range\", range name), (\"module\", toJson target)]",
  "  let imports := (headerToImports header).map fun i => { i with module := ((mapping.lookup i.module).map Name.mkSimple).getD i.module }",
  "  let added := !imports.any (·.module == Name.mkSimple required)",
  "  let (env, messages) ← processHeaderCore (HeaderSyntax.startPos header) (if added then imports.push { module := Name.mkSimple required } else imports) (HeaderSyntax.isModule header) {} messages inputCtx",
  "  if let some message := messages.toList.find? (·.severity == .error) then",
  "    IO.println (← failed message).compress",
  "    return 1",
  "  IO.println (Json.mkObj [(\"header\", toJson ((header.raw.getTailPos?.map (·.byteIdx)).getD 0)), (\"renamed\", toJson renamed), (\"added\", toJson added)]).compress",
  "  let mut state := Command.mkState env {} {}",
  "  let mut parser := start",
  "  let mut count := 0",
  "  repeat",
  "    let scope := state.scopes.head!",
  "    let context : Parser.ParserModuleContext := { env := state.env, options := scope.opts, currNamespace := scope.currNamespace, openDecls := scope.openDecls }",
  "    let (command, next, parsed) := Parser.parseCommand inputCtx context parser {}",
  "    if let some message := parsed.toList.find? (·.severity == .error) then",
  "      IO.println (← failed message).compress",
  "      return 1",
  "    if Parser.isTerminalCommand command then break",
  "    let parts := chained command",
  "    let last := parts.back!",
  "    let shown := parts.map fun part => Json.mkObj [(\"kind\", toJson part.getKind.toString), (\"range\", range part)]",
  "    count := count + 1",
  "    if last.getKind.toString == proof then",
  "      IO.println (Json.mkObj [(\"parts\", toJson shown), (\"args\", toJson (last.getArgs.map range))]).compress",
  "    else",
  "      IO.println (Json.mkObj [(\"parts\", toJson shown)]).compress",
  "      let context : Command.Context := { fileName := path, fileMap := inputCtx.fileMap, cmdPos := parser.pos, snap? := none, cancelTk? := none }",
  "      match ← EIO.toIO' (((Command.elabCommandTopLevel command : Command.CommandElabM Unit) context).run state) with",
  "      | .ok ((), after) =>",
  "        if let some message := after.messages.reportedPlusUnreported.toList.find? (·.severity == .error) then",
  "          IO.println (← failed message).compress",
  "          return 1",
  "        state := after",
  "      | .error (error : Exception) =>",
  "        IO.println (Json.mkObj [(\"error\", Json.mkObj [(\"text\", toJson (← error.toMessageData.toString))])]).compress",
  "        return 1",
  "    parser := next",
  "  IO.println (Json.mkObj [(\"commands\", toJson count)]).compress",
  "  return 0",
];

/** A SPOT's proof, as the check tries it at a refuted SPOT: its name, its tactic script, and each command that scopes it with `in`, as lines. */
type ProofScript = { name: string; scope: string[][]; script: string[] };

/**
 * The test's `.proof.lean`, `text`, as the check reads it, cut where Lean's reading of its commands, `read`, says, with
 * each import Lean read as another module naming that module, and the import Lean added, `required`, after the header's
 * own, where Lean imports it (`header`). It keeps the header and every command but the
 * `prove_correct` blocks, each whole with the commands its `in`s chain, as lines. Each block
 * gives its name, its tactic script, and the `set_option` and `open` commands that scope it, which an attempt from its
 * script carries. A block scoped by any other command is a problem, at that command's byte: Lean's tactics have no form
 * of it, so the attempt can't carry it.
 */
function proofParts(text: string, header: LeanHeader, required: string, read: readonly LeanCommand[]): { kept: string[]; scripts: ProofScript[] } | { problem: string; at: number } {
  const bytes = Buffer.from(text, "utf8");
  const slice = ([start, stop]: ByteRange) => bytes.subarray(start, stop).toString("utf8");
  /** The source from `range`, after spaces as wide as what comes before it on its line, so its own lines keep their columns. */
  const lines = (range: ByteRange) => {
    const line = range[0] === 0 ? 0 : bytes.lastIndexOf(0x0a, range[0] - 1) + 1;
    return `${" ".repeat([...slice([line, range[0]])].length)}${slice(range)}`.split("\n");
  };
  const kept: Buffer[] = [];
  const scripts: ProofScript[] = [];
  let from = 0;
  const edits = [
    ...header.renamed.map(({ range, module }) => ({ range, text: `«${module}»` })),
    ...header.added ? [{ range: [header.end, header.end] as ByteRange, text: header.end === 0 ? `import «${required}»\n` : `\nimport «${required}»` }] : [],
  ];
  for (const { range, text } of edits) {
    if (range[0] < from || range[1] > bytes.length) return { problem: "Lean's reading of it gives imports that overlap or run past its end", at: range[0] };
    kept.push(bytes.subarray(from, range[0]), Buffer.from(text, "utf8"));
    from = range[1];
  }
  for (const command of read) {
    const block = command.parts.at(-1)!;
    if (block.kind !== proveCorrectKind) continue;
    const [start, stop] = [command.parts[0]!.range[0], block.range[1]];
    if (start < from || stop > bytes.length) return { problem: "Lean's reading of it gives commands that overlap or run past its end", at: start };
    const scope = command.parts.slice(0, -1);
    const other = scope.find(part => !carriedKinds.has(part.kind));
    if (other !== undefined) return { problem: `\`${shown(slice(other.range))}\` scopes a prove_correct, and an attempt from its script can't carry it, since Lean's tactics have only \`set_option … in\` and \`open … in\`: write it inside the proof, or for the whole file`, at: other.range[0] };
    const name = command.args?.[1];
    const script = command.args?.[3];
    if (!name || !script) return { problem: "Lean's reading of it gives a prove_correct without its name and script", at: start };
    kept.push(bytes.subarray(from, start));
    from = stop;
    scripts.push({ name: slice(name), scope: scope.map(part => lines(part.range)), script: lines(script) });
  }
  kept.push(bytes.subarray(from));
  return { kept: Buffer.concat(kept).toString("utf8").split("\n"), scripts };
}

/** `script`'s lines moved so the least indented starts at `column`. */
function indented(script: readonly string[], column: number): string[] {
  const depth = Math.min(...script.filter(line => line.trim() !== "").map(line => line.length - line.trimStart().length));
  return script.map(line => line.trim() === "" ? "" : `${" ".repeat(column)}${line.slice(depth)}`);
}

/** `line` with the Lean name `from`, and `Pure.from`, as `to`. */
const renamed = (line: string, from: string, to: string) =>
  line.replace(new RegExp(`(?<![\\w.'!?])${escaped(from)}(?![\\w'!?])`, "g"), to).replace(new RegExp(`(?<![\\w.'!?])Pure\\.${escaped(from)}(?![\\w'!?])`, "g"), `Pure.${to}`);

/**
 * One block of the refuted SPOTs' check: `head`, then `first` over the attempts, each through pdd_kit_attempt under the
 * commands that scope it, as Lean's tactics `set_option … in` and `open … in`, and last `reach` failing with `marker`,
 * all inside pdd_kit_unbounded (`attemptTactic`). Its lines, and the marker's line and column in them, from 1.
 */
export function attemptsBlock(head: string, attempts: readonly { scope: string[][]; script: string[] }[], reach: readonly string[], marker: string): { lines: string[]; marker: { line: number; column: number } } {
  const lines = [head, "  pdd_kit_unbounded (first"];
  for (const { scope, script } of attempts) {
    const opening = [...scope.flatMap(command => indented(command, 6).map((line, index, all) => index === all.length - 1 ? `${line} in` : line)), "      pdd_kit_attempt ("];
    lines.push(`    | ${opening[0]!.slice(6)}`, ...opening.slice(1), ...indented(script, 8), "      )");
  }
  const last = `        first | done | fail ${JSON.stringify(marker)}`;
  lines.push("    | pdd_kit_reach (", ...reach.map(line => `        ${line}`), last);
  const at = { line: lines.length, column: last.indexOf("fail ") };
  lines.push("      )", "  )");
  return { lines, marker: at };
}

/**
 * The Lean the check defines before the refuted SPOTs. `pdd_kit_attempt t` runs `t` with error recovery and
 * `errToSorry` off, and holds only when `t` closes every goal with no error logged and no `sorry` in the proof. Otherwise
 * it puts the state and the messages back as they were and fails, so `first` tries the next attempt: some tactics
 * (`obtain`'s term, a nested `by` with goals left) log an error and go on with a `sorry`, whatever `first` asks. An
 * attempt that runs out of Lean's limits (recursion depth, heartbeats) fails too, as one that can't close its goals
 * does, and each attempt, and the last step, `pdd_kit_reach`, gets the declaration's whole heartbeat budget, so one
 * attempt's work doesn't use up the next one's. An attempt's budget is the one its options give: Lean's tactic
 * `set_option maxHeartbeats … in`, which an attempt carries from the proof it comes from, changes the option and not the
 * budget, so `pdd_kit_attempt` sets the budget from the option. Lean counts every attempt's heartbeats against the
 * declaration too, so once one has used up its budget, `first` itself would run out on its way to the next attempt, and
 * the block would end in a timeout rather than at its marker: `pdd_kit_unbounded`, around the whole `first`, lifts the
 * declaration's limit there, and only the attempts and the last step are held to a budget.
 */
export const attemptTactic = [
  "open Lean Elab Tactic in",
  "elab \"pdd_kit_attempt \" t:tactic : tactic => do",
  "  let saved ← saveState",
  "  let log ← Core.getMessageLog",
  "  let goals ← getGoals",
  "  Core.setMessageLog {}",
  "  let budget := Core.getMaxHeartbeats (← getOptions)",
  "  let ok ← withTheReader Core.Context (fun context => { context with maxHeartbeats := budget }) <| withCurrHeartbeats <| tryCatchRuntimeEx",
  "      (do",
  "        Term.withoutErrToSorry <| withoutRecover <| evalTactic t",
  "        let whole ← goals.allM fun goal => do return !(← instantiateMVars (.mvar goal)).hasSorry",
  "        pure ((← getUnsolvedGoals).isEmpty && whole && !(← Core.getMessageLog).hasErrors))",
  "      (fun _ => pure false)",
  "  Core.setMessageLog log",
  "  unless ok do",
  "    saved.restore",
  "    Core.setMessageLog log",
  "    throwError \"pdd-kit: the attempt failed\"",
  "open Lean Elab Tactic in",
  "elab \"pdd_kit_reach \" t:tactic : tactic => do",
  "  let budget := Core.getMaxHeartbeats (← getOptions)",
  "  withTheReader Core.Context (fun context => { context with maxHeartbeats := budget }) <| withCurrHeartbeats (evalTactic t)",
  "open Lean Elab Tactic in",
  "elab \"pdd_kit_unbounded \" t:tactic : tactic => withTheReader Core.Context (fun context => { context with maxHeartbeats := 0 }) (evalTactic t)",
];

/** The comments of `text` as TypeScript's parser reads it, by their start and end offsets: the trivia before and after each token. */
function commentRanges(ts: Ts, file: string, text: string): { pos: number; end: number }[] {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const found = new Map<number, number>();
  const visit = (node: TsNode & { pos: number; end: number; getChildren(tree: unknown): TsNode[] }) => {
    for (const range of [...ts.getLeadingCommentRanges(text, node.pos) ?? [], ...ts.getTrailingCommentRanges(text, node.end) ?? []]) found.set(range.pos, range.end);
    for (const child of node.getChildren(tree)) visit(child as typeof node);
  };
  visit(tree as unknown as Parameters<typeof visit>[0]);
  return [...found].map(([pos, end]) => ({ pos, end }));
}

/**
 * The text of the scratch copy the refuted-SPOT check generates, from the test file's `source`: the `//@ skip` lines of
 * its refuted SPOTs (`skips`, by line) turned off, and each `//@ lean-module` directive line turned off, since lsc names
 * the files it writes after it. Every other byte is the test file's, so lsc reads each clause as it is written. Each line
 * it turns off must start with its directive, inside a comment as TypeScript, the compiler lsc reads with, parses the file
 * (pdd-kit's own masking doesn't follow a template nested in another's `${}`). Or why no such copy can be made: lsc takes
 * `//@ lean-module <name>` anywhere in the text, inside a string or a clause too, so one anywhere else would either have
 * the copy's files written over the test file's own or, turned off, change what the test file states.
 */
export function refuteCopy(source: SourceText, skips: ReadonlySet<number>, typescript: Ts | undefined): { text: string } | { problem: string } {
  const text = writtenText(source);
  const starts: number[] = [];
  for (let at = 0, index = 0; index < source.lines.length; at += source.lines[index]!.length + source.ends[index]!.length, index++) starts.push(at);
  let comments: { pos: number; end: number }[] | undefined;
  /** Whether column `at` of line `index` starts the line's code and lies in a comment TypeScript reads. */
  const directive = (index: number, at: number) => {
    const line = source.lines[index]!;
    if (at !== line.length - line.trimStart().length || typescript === undefined) return false;
    comments ??= commentRanges(typescript, source.path, text);
    const offset = starts[index]! + at;
    return comments.some(range => range.pos <= offset && offset < range.end);
  };
  const needs = "TypeScript's compiler, which lsc carries, isn't on PATH, so which lines are comments can't be read";
  const lines: string[] = [];
  for (const [index, line] of source.lines.entries()) {
    let copy = line;
    if (skips.has(index + 1)) {
      const at = line.length - line.trimStart().length;
      if (typescript === undefined) return { problem: needs };
      if (!/^\/\/@ skip\b/.test(line.slice(at)) || !directive(index, at)) return { problem: `line ${index + 1} holds a refuted SPOT's \`//@ skip\` that TypeScript doesn't read as a comment, so a copy with it off would change what the test file states` };
      copy = `${line.slice(0, at)}//  skip${line.slice(at + "//@ skip".length)}`;
    }
    for (const match of line.matchAll(/\/\/@ lean-module [A-Za-z0-9_.-]+/g)) {
      if (typescript === undefined) return { problem: needs };
      if (!directive(index, match.index)) return { problem: `line ${index + 1} holds \`//@ lean-module <name>\` other than as a comment line of its own, which lsc reads as the name of the files it writes, so a copy can't be generated without writing over the test file's own generated files or changing what it states` };
      copy = `${copy.slice(0, match.index)}//  lean-module${copy.slice(match.index + "//@ lean-module".length)}`;
    }
    lines.push(copy + source.ends[index]!);
  }
  return { text: lines.join("") };
}

type RefuteCheckOptions = {
  file: string;
  source: SourceText;
  refutes: readonly Refute[];
  root: string;
  pkg: string;
  lean: { lake: string; lean: string; env: NodeJS.ProcessEnv };
  /** The pinned lsc's entry, which `run` starts with this Node.js. */
  lsc: string;
  run: Run;
  env: NodeJS.ProcessEnv;
  show: (path: string) => string;
  /** TypeScript's compiler, which reads where the test file's comments are; undefined when lsc's isn't on PATH. */
  typescript: Ts | undefined;
  /** The account's ledger, which records each line of Lean's reading of the proof file it can't read, and its lines, where they go. */
  ledger: TrustLedger;
  lines: string[];
};

/**
 * Whether each refuted SPOT of the test file `file` fails as it must, as the account's lines, each failing the account
 * unless `ok`. A scratch copy of the test file, beside it, has every refuted SPOT's `//@ skip` off, and every `//@
 * lean-module` comment too, since lsc names the files it writes after it. lsc generates it, and its types, spec (the test's own
 * `.spec.lean`, importing the copy's modules) and def build one at a time, each seeing only its own imports, as the real
 * ones do. Lean then reads the test's `.proof.lean` command by command (`commandsProgram`), and one Lean run checks every
 * refuted SPOT: after the proof file's imports and commands, without its `prove_correct` blocks (each cut whole, with the
 * commands that scope it with `in`), each refuted SPOT's `prove_correct` tries the attempts in turn (grind; simp with the
 * contracts the scratch types state, and decide; each SPOT's own script, with the SPOT's name changed to the refuted
 * one's, under the `set_option` and `open` commands that scope its proof), each through `pdd_kit_attempt`, and last runs
 * a bare `velvet_vcgen` and fails with a marker holding a fresh random nonce. A block with no error means Lean proved
 * it: NOT REFUTED. A block whose every error is that marker, at that `fail`, means every attempt failed where the claim
 * was reached: refuted. Anything else, and any failure on the way, is a problem. It removes only the files it made.
 */
/**
 * Why the gate can't write a scratch file at `path`, beside a file of the project at `root`: a symbolic link on the way
 * to it below `root`, the name itself included, which would put the write where the link leads, or a part of the way
 * that can't be read. The scratch files are written by path, by the gate and by lsc, so this is a check before that use:
 * a link put there in between needs write access to the project's own folder.
 */
function scratchLink(root: string, path: string, show: (path: string) => string): string | undefined {
  try {
    const link = linkBelow(root, path);
    return link === undefined ? undefined : `${show(path)} is reached through the symbolic link ${show(link)}`;
  } catch (error) {
    return (error as Error).message;
  }
}

async function refuteCheck(options: RefuteCheckOptions): Promise<{ ok: boolean; line: string; verified?: true; name?: string }[]> {
  const { file, source, root, pkg, lean, lsc, run, env, show } = options;
  /** One block per refuted SPOT, however many //@ skip lines it carries. */
  const refutes = options.refutes.filter((refute, index) => options.refutes.findIndex(other => other.name === refute.name) === index);
  const whole = (why: string) => [{ ok: false, line: `PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: ${why}` }];
  const dir = dirname(file);
  // The test file's own Lean modules, and the .spec.lean and .proof.lean written for them, are named as lsc names them.
  const base = leanBase(file, writtenText(source));
  const own = base.name;
  const ownFile = (part: "spec" | "proof") => leanFile(base, part);
  // The scratch files' name doesn't hold the test file's, so a file whose name is near the system's limit still has room
  // for them. Each one the check writes is a new file, never written through what has its name (writeNewFile).
  const stem = `pdd-kit-refute-${process.pid}-${randomBytes(6).toString("hex")}`;
  const scratch = join(dir, stem);
  const paths = { ts: `${scratch}.ts`, types: `${scratch}.types.lean`, spec: `${scratch}.spec.lean`, def: `${scratch}.def.lean`, check: `${scratch}.check.lean` };
  const created: string[] = [];
  /** Writes `text` as the new scratch file `path`, or says why it can't. */
  const placed = (path: string, text: string) => writeNewFile(path, text).then(() => undefined, (error: Error) => `${show(path)} can't be written: ${error.message}`);
  const folder = await mkdtemp(join(tmpdir(), "pdd-kit-refute-"));
  const ownModule = new RegExp(`«${escaped(own)}\\.(types|spec|def)»`, "g");
  /** An import line with the test file's own modules named as the scratch copy's. */
  const mapped = (line: string) => /^import\s/.test(line) ? line.replace(ownModule, `«${stem}.$1»`) : line;
  try {
    // lsc gen writes the .types.lean and .def.lean beside the copy by path itself, as the check writes the rest.
    for (const path of Object.values(paths)) {
      const linked = scratchLink(root, path, show);
      if (linked !== undefined) return whole(`its scratch files can't be written beside it: ${linked}`);
    }
    if (Object.values(paths).some(path => existsSync(path))) return whole(`${show(paths.ts)} or a file named after it is already there`);
    const copy = refuteCopy(source, new Set(options.refutes.map(refute => refute.skip)), options.typescript);
    if ("problem" in copy) return whole(copy.problem);
    const spec = await readFile(ownFile("spec"), "utf8").catch(() => undefined);
    if (spec !== undefined) {
      const unwritten = await placed(paths.spec, spec.split("\n").map(mapped).join("\n"));
      if (unwritten !== undefined) return whole(unwritten);
      created.push(paths.spec);
    }
    // The copy is there only while its own lsc gen runs, alone; lake builds what lsc wrote, never the copy.
    const gen = await inTurn(async () => {
      const unwritten = await placed(paths.ts, copy.text);
      if (unwritten !== undefined) return { unwritten };
      try {
        return await run([process.execPath, lsc, "gen", "--backend=lean", paths.ts], root, env);
      } finally {
        await rm(paths.ts, { force: true });
        // lsc may have written them before an abort stopped it: they go with the rest, however its run ended.
        for (const path of [paths.types, paths.def]) if (existsSync(path)) created.push(path);
      }
    });
    if ("unwritten" in gen) return whole(gen.unwritten);
    if (gen.code !== 0) return whole(`lsc gen exited ${gen.code ?? "without starting"}: ${tail(gen)}`);
    const wrote = gen.stdout.split("\n").map(line => /^Generated: (.+)$/.exec(line.trim())?.[1]).filter(path => path !== undefined).map(path => resolve(root, path));
    const foreign = wrote.filter(path => path !== paths.types && path !== paths.def);
    if (foreign.length) return whole(`lsc gen wrote ${foreign.map(show).join(", ")}, not only the scratch copy's own files`);
    if (!existsSync(paths.def)) return whole(`lsc gen wrote no ${show(paths.def)}`);

    const leanEnv = { ...lean.env, LEAN_PATH: folder };
    for (const part of ["types", "spec", "def"] as const) {
      const path = paths[part];
      if (!existsSync(path)) continue;
      const built = await run([lean.lake, "lean", path, "--", "-R", dir, "-o", join(folder, `${stem}.${part}.olean`), "--json"], pkg, leanEnv);
      const read = leanMessages(built.stdout, path);
      const error = read.messages.find(message => message.severity === "error");
      const other = read.elsewhere[0];
      if (built.code !== 0 || error !== undefined || other !== undefined || read.malformed !== undefined) return whole(`the scratch copy's ${part} doesn't build: ${error !== undefined ? `line ${error.line}: ${shown(error.text)}` : other !== undefined ? `Lean reports an error in ${shown(other.file)}: ${shown(other.text)}` : read.malformed !== undefined ? `a message Lean printed doesn't have the shape of one: ${read.malformed}` : `lake lean exited ${built.code ?? "without starting"}: ${tail(built)}`}`);
    }

    const text = (await readFile(ownFile("proof"), "utf8").catch(() => "")).replace(/\r\n/g, "\n");
    /** Where the proof file holds the 1-based `line`. */
    const at = (line: number | undefined) => line === undefined ? show(ownFile("proof")) : `${show(ownFile("proof"))}:${line}`;
    const program = join(folder, "PddKitCommands.lean");
    const reading = join(folder, `${stem}.proof.lean`);
    await writeFile(program, commandsProgram.join("\n"));
    await writeFile(reading, text);
    // Lean reads the header's imports of the test's own modules as the scratch copy's, and imports the copy's def when the header doesn't.
    const imports = (["types", "spec", "def"] as const).map(part => `${own}.${part}=${stem}.${part}`);
    const commands = await run([lean.lake, "env", lean.lean, "--run", program, proveCorrectKind, reading, `${stem}.def`, ...imports], pkg, { ...leanEnv, LC_ALL: "C" });
    // Each line Lean printed that the reader can't read is unread on the ledger, so the account isn't justified, and a
    // reading in part is no input for the check: a SPOT Lean then proves would say nothing.
    const commandsRead = options.ledger.readWhole(readLeanCommands(commands.stdout), `Lean's reading of ${show(ownFile("proof"))}`, options.lines);
    if (!commandsRead.complete) return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, isn't whole: it printed the UNREAD lines above`);
    if (commandsRead.error !== undefined) return whole(`Lean stops reading ${at(commandsRead.error.line)}: ${shown(commandsRead.error.text)}`);
    if (commandsRead.header === undefined || commandsRead.count !== commandsRead.records.length) return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, isn't whole: it doesn't open with the file's header and close with the count of its commands`);
    if (commands.code !== 0) return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, exited ${commands.code ?? "without starting"}: ${tail(commands)}`);
    const parts = proofParts(text, commandsRead.header, `${stem}.def`, commandsRead.records);
    if ("problem" in parts) return whole(`${at(Buffer.from(text, "utf8").subarray(0, parts.at).toString("utf8").split("\n").length)}: ${parts.problem}`);
    const { kept, scripts } = parts;
    const types = await readFile(paths.types, "utf8").catch(() => "");
    const axioms = [...new Set([...types.matchAll(/^(?:@\[[^\]\n]*\]\s*)?axiom\s+([^\s({:]+)/gm)].map(match => match[1]!))];
    const mirrors = new Set([...types.matchAll(/^def\s+([^\s({:]+)/gm)].map(match => match[1]!));
    const nonce = randomBytes(8).toString("hex");
    const marker = `pdd-kit refute ${nonce} unproven`;
    const check = [...kept, "", ...attemptTactic, ""];
    /** Each attempt at proving `name`: grind; simp with the contracts the scratch types state; each SPOT's own script, as `name`'s, under the commands that scope that SPOT's proof. */
    const attemptsAt = (name: string): { scope: string[][]; script: string[] }[] => {
      const pure = mirrors.has(name) ? [`Pure.${name}`] : [];
      const lemmas = [...pure, ...axioms];
      const vcgen = `velvet_vcgen [${name}] with (expose_names; try finish)`;
      const attempts = [
        [vcgen, `all_goals (first | grind${pure.length ? ` | (simp only [Pure.${name}] at *; grind)` : ""})`],
        [vcgen, `all_goals (try simp (config := { decide := true })${lemmas.length ? ` [${lemmas.join(", ")}]` : ""} at *)`, "all_goals (first | grind | decide)"],
      ].map(script => ({ scope: [] as string[][], script }));
      const seen = new Set(attempts.map(attempt => JSON.stringify(attempt)));
      for (const { name: spot, scope, script } of scripts) {
        const adapted = { scope: scope.map(command => command.map(line => renamed(line, spot, name))), script: indented(script.map(line => renamed(line, spot, name)), 0) };
        if (seen.has(JSON.stringify(adapted))) continue;
        seen.add(JSON.stringify(adapted));
        attempts.push(adapted);
      }
      return attempts;
    };
    /** One block (`attemptsBlock`) added to the check: its first and last lines there, and the marker's line and column. */
    const block = (head: string, attempts: { scope: string[][]; script: string[] }[], reach: string[]) => {
      const start = check.length + 1;
      const made = attemptsBlock(head, attempts, reach, marker);
      check.push(...made.lines, "");
      return { start, line: start + made.marker.line - 1, column: made.marker.column, end: start + made.lines.length - 1 };
    };
    const blocks = refutes.map(({ name }) => block(`prove_correct ${name} by`, attemptsAt(name), [`velvet_vcgen [${name}]`]));
    // The control: a SPOT of the test, by the same attempts (its own script among them), or else True. It must prove,
    // and `#print axioms` must then show it proved with no sorry, so the run did reach the attempts and they can succeed
    // there: a quiet run where nothing proves is the environment's, not a refutation.
    const spot = scripts.find(entry => !refutes.some(refute => refute.name === entry.name))?.name;
    const theorem = spot === undefined ? `pddKitControl_${nonce}` : `${spot}.spec`;
    const control = spot === undefined ? block(`theorem ${theorem} : True := by`, [{ scope: [], script: ["trivial"] }], []) : block(`prove_correct ${spot} by`, attemptsAt(spot), [`velvet_vcgen [${spot}]`]);
    check.push(`#print axioms ${theorem}`, "");
    const printed = check.length - 1;
    const unwritten = await placed(paths.check, check.join("\n"));
    if (unwritten !== undefined) return whole(unwritten);
    created.push(paths.check);

    const ran = await run([lean.lake, "lean", paths.check, "--", "-R", dir, "--json"], pkg, leanEnv);
    const read = leanMessages(ran.stdout, paths.check);
    const errors = read.messages.filter(message => message.severity === "error");
    if (read.malformed !== undefined) return whole(`a message Lean printed about the check doesn't have the shape of one: ${read.malformed}`);
    if (read.elsewhere.length) return whole(`Lean reports an error in ${shown(read.elsewhere[0]!.file)}, not the check: ${shown(read.elsewhere[0]!.text)}`);
    if ((ran.code !== 0 && ran.code !== 1) || (ran.code === 1) !== (errors.length > 0)) return whole(`lake lean exited ${ran.code ?? "without starting"} with ${errors.length} error(s): ${tail(ran)}`);
    const inside = (message: LeanMessage, at: { start: number; end: number }) => message.line >= at.start && message.line <= at.end;
    const stray = errors.find(message => ![...blocks, control].some(at => inside(message, at)));
    if (stray !== undefined) return whole(`Lean reports an error outside them, in the test's own Lean the check runs again, at line ${stray.line}: ${shown(stray.text)}`);
    const controlError = errors.find(message => inside(message, control));
    const proved = read.messages.some(message => message.severity === "information" && message.line === printed && message.text.startsWith(`'${theorem}' `) && !message.text.includes("sorryAx"));
    if (controlError !== undefined || !proved) return whole(`the check's control, ${spot === undefined ? "True" : `the SPOT ${spot}`}, doesn't prove there${controlError === undefined ? "" : `: ${shown(controlError.text)}`}, so a refuted SPOT that doesn't prove there says nothing`);
    const results: { ok: boolean; line: string; verified?: true; name?: string }[] = [];
    refutes.forEach((refute, index) => {
      const at = blocks[index]!;
      const where = `${refute.name}  ${show(file)}:${refute.at}`;
      const mine = errors.filter(message => inside(message, at));
      const other = mine.find(message => message.line !== at.line || message.column !== at.column || !message.text.startsWith(`${marker}\n`) && message.text !== marker);
      if (!mine.length) results.push({ ok: false, verified: true, name: refute.name, line: `NOT REFUTED ${where}  with its //@ skip off, Lean proves it, so the contract allows the answer this refuted SPOT was written to rule out` });
      else if (other === undefined) results.push({ ok: true, name: refute.name, line: `refuted    ${where}  Lean doesn't prove it with its //@ skip off, as it must` });
      else results.push({ ok: false, name: refute.name, line: `PROBLEM    ${where}  with its //@ skip off, Lean didn't reach its claim: ${shown(other.text)}` });
    });
    return results;
  } finally {
    for (const path of created) await rm(path, { force: true });
    await rm(folder, { recursive: true, force: true });
  }
}
