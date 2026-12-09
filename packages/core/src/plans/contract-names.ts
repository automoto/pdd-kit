/**
 * Whether a plan tells its reader what each name in a shown contract means. A Verus, LemmaScript, PAL C or pulse-csharp
 * contract shown outside the folds, or the entrypoint's contract each invariant's formal spec opens with, is where the reader
 * meets the spec functions it calls. A plan holds no prose outside its Summary but each entrypoint's one-sentence Description, so each spec function the plan
 * itself defines, shown or folded, that such a contract calls must have a Glossary entry, which the reader opens beside
 * it. A name the plan doesn't define as a spec
 * function is the language's, the verifier's or a library's, such as Verus's `old` or `len`, PAL's `_old` or
 * pulse-csharp's `Old`, and never counts.
 *
 * The plan is read as blocks: headings, fenced code and `<details>` folds, so code and folds are never taken for
 * prose. The code is read by ast_grep with its own grammar: each function a block declares, and each call a contract
 * makes. Which functions a contract may call, and how it is
 * written, is read from each tool's source at its pin (`git show`, so an edit in pdd-kit's checkout of it is never
 * read): PAL's, pal-csharp's and LemmaScript's. Verus's clauses are its grammar's node kinds, a list a test holds to
 * the pinned Verus's own clause keywords.
 *
 * Known limits. A call is matched to a definition by its name and shape, never by scope or type:
 * - a closure's parameter, a let-bound closure or a local function that shares a spec function's name counts as it;
 * - a library's method that shares a name with a spec method the plan defines counts as the plan's, as a sequence's
 *   `s.len()` does when the plan defines `spec fn len(&self)`;
 * - a spec function called through its type (`Loan::valid(…)`) is taken for the type's own and never counts;
 * - PAL's `_let` definitions, written in Pulse, aren't read, so a contract's call of one never counts;
 * - Verus's `default_ensures` has no node in the grammar pdd-kit carries, so a trait method's default contract isn't
 *   read.
 */

import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { lemmaScriptAnnotations, type LemmaScriptAnnotations } from "../backends/lemmascript/annotations.ts";
import { palForms, type PalForms } from "../backends/pulse-c/pal-forms.ts";
import { palcsAnnotations, type PalcsAnnotations } from "../backends/pulse-csharp/annotations.ts";
import { decodeEntities, openingTag } from "./plan-outline.ts";
import { blankBytes, fileStart, nodesOfKinds, structuralMatches, textOfBytes } from "../tools/ast-grep.ts";
import type { ByteOffset, StructuralMatch } from "../tools/ast-grep.ts";
import { glossaryFoldTitle, groupOf, sectionReference } from "./fold-shape.ts";

export interface UnexplainedName {
  /** The heading of the section that first shows a contract calling it, such as "2.1 Entrypoint: `renew_loan`". */
  section: string;
  /** The spec function or predicate the contract calls, which the plan defines and its Glossary doesn't. */
  name: string;
}

export type Block =
  | { kind: "heading"; level: number; title: string }
  | { kind: "code"; language: string; text: string; folded: boolean }
  | { kind: "text"; text: string; folded: boolean }
  /** Where a fold opens: a `<details>` with its `<summary>`. */
  | { kind: "fold"; title: string | undefined; open?: boolean }
  /** Where the fold opened last closes. */
  | { kind: "foldEnd" };

const headingLine = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const fenceOpen = /^\s*(`{3,}|~{3,})\s*([^\s`]*)/;
const foldClose = /^\s*<\/details>/;
const summaryLine = /<summary>([^]*?)<\/summary>/;

/**
 * The plan as blocks, in order: each heading, fenced code block and stretch of prose, with whether it is folded, and
 * where each fold opens and closes.
 */
export function planBlocks(markdown: string): Block[] {
  const lines = markdown.split("\n");
  const blocks: Block[] = [];
  // How many `<details>` are open: a closing tag closes the innermost one.
  let open = 0;
  let prose: string[] = [];
  const flush = () => {
    if (prose.some(line => line.trim())) blocks.push({ kind: "text", text: prose.join("\n"), folded: open > 0 });
    prose = [];
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const fence = line.match(fenceOpen);
    if (fence) {
      flush();
      const marker = fence[1]!;
      const close = new RegExp(`^\\s*\\${marker[0]}{${marker.length},}\\s*$`);
      const body: string[] = [];
      for (index++; index < lines.length && !close.test(lines[index]!); index++) body.push(lines[index]!);
      blocks.push({ kind: "code", language: fence[2]!.toLowerCase(), text: body.join("\n"), folded: open > 0 });
      continue;
    }
    const opening = openingTag(line);
    if (opening?.name === "details") {
      flush();
      const { attributes, selfClosing, rest } = opening;
      if (selfClosing || rest.includes("</details>")) continue;
      open++;
      // A `<details>` is titled by its `<summary>`, on its own line or the next one written, decoded once.
      let title = summaryLine.exec(rest)?.[1];
      if (title === undefined) {
        let next = index + 1;
        while (next < lines.length && !lines[next]!.trim()) next++;
        const summary = summaryLine.exec(lines[next] ?? "");
        if (summary && lines[next]!.trim().startsWith("<summary>")) {
          title = summary[1];
          index = next;
        }
      }
      // A `<details open>` shows its contents until a reader closes it.
      blocks.push({ kind: "fold", title: title === undefined ? undefined : decodeEntities(title).trim(), ...attributes.has("open") ? { open: true } : {} });
      continue;
    }
    if (foldClose.test(line)) {
      flush();
      if (open > 0) {
        open--;
        blocks.push({ kind: "foldEnd" });
      }
      continue;
    }
    const heading = open > 0 ? null : line.match(headingLine);
    if (heading) {
      flush();
      blocks.push({ kind: "heading", level: heading[1]!.length, title: heading[2]! });
      continue;
    }
    prose.push(line);
  }
  flush();
  return blocks;
}

/** A spec function a plan defines: its name, and whether it is a method, which a call reaches through a receiver. */
interface Definition {
  name: string;
  method: boolean;
}

/** A call a contract makes: the function's name, and the receiver before it in a method call (`x` in `x.wf()`). */
interface Call {
  name: string;
  receiver?: string;
}

/**
 * How the backends write a specification, as each pinned tool defines it, read from its source for the grammars a plan
 * uses: PAL's clause macros and pure markers, pal-csharp's annotations, LemmaScript's annotation comments.
 */
export interface Annotations {
  pal?: PalForms;
  csharp?: PalcsAnnotations;
  lemmaScript?: LemmaScriptAnnotations;
}

/** A code block's file, its text, and what the tools it is written for define. */
export interface Code {
  file: string;
  text: string;
  annotations: Annotations;
  signal: AbortSignal;
  /** A fresh file, in the language `extension` picks, such as for one clause. */
  clauseFile(extension: string): string;
}

/** How each backend's grammar writes a contract, reads its spec functions and finds the calls its contracts make. */
export interface Grammar {
  /** The file extension that picks ast_grep's grammar. */
  extension: string;
  /** The node kinds that declare a function, whatever modifiers they carry, and what of each to read. */
  declarations: readonly string[];
  fields: readonly string[];
  /** The name of the function a declaration declares, whatever its mode. */
  declared(declaration: StructuralMatch): string | undefined;
  /** The spec function a declaration defines, which a contract may call, or nothing for any other function. */
  definition(declaration: StructuralMatch, code: Code): Definition | undefined;
  /** Whether a code block states a contract: a clause that requires or ensures something of a function. */
  contract(code: Code): Promise<boolean>;
  /** The calls the contract clauses of a code block make, never the calls of its body. */
  calls(code: Code): Promise<Call[]>;
  /** Whether a call reaches a definition: a method call only a method, a free call only a free function. */
  reaches(call: Call, definition: Definition): boolean;
  /** The text a block is read as, when the grammar reads it otherwise than as written, as PAL's C without comments. */
  prepare?(file: string, text: string, signal: AbortSignal): Promise<string>;
}

/** The tools whose sources a grammar's annotations come from, read only for a plan that shows code in it. */
export const annotationsFor = {
  pal: { read: palForms, contracts: "PAL's C" },
  csharp: { read: palcsAnnotations, contracts: "pulse-csharp's C#" },
  lemmaScript: { read: lemmaScriptAnnotations, contracts: "LemmaScript's TypeScript" },
} as const;

/** The text inside the parentheses that open at `open`, or the rest of the text when they never close. */
function parenthesized(text: string, open: number): string {
  let depth = 0;
  for (let index = open; index < text.length; index++) {
    if (text[index] === "(") depth++;
    else if (text[index] === ")" && --depth === 0) return text.slice(open + 1, index);
  }
  return text.slice(open + 1);
}

/** A call anywhere in an expression, with or without type arguments: the patterns most grammars read as calls. */
const anyCall = ["$CALLEE($$$ARGS)", "$CALLEE<$$$TYPES>($$$ARGS)"];

/**
 * The calls each clause's expression makes, read by the grammar of `extension` from a file of its own written as
 * `expression` gives it, so a clause the grammar can't read never hides the calls of the next.
 */
async function clauseCalls(
  clauses: readonly string[],
  code: Code,
  extension: string,
  expression: (clause: string) => string,
  query: { patterns: readonly string[]; selector?: string },
): Promise<Call[]> {
  const paths: string[] = [];
  for (const clause of clauses.filter(clause => clause.trim())) {
    const path = code.clauseFile(extension);
    await writeFile(path, expression(clause));
    paths.push(path);
  }
  if (!paths.length) return [];
  const { matches } = await structuralMatches(query.patterns, paths, code.signal, query.selector);
  return matches.flatMap(match => callOf(match.metaVariables?.CALLEE ?? "") ?? []);
}

/**
 * Verus's clause node kinds, as its grammar names them: every clause a function or a loop states a condition or a
 * measure in. The search fails if the grammar has no such kind, so a renamed one is never skipped unseen, and a test
 * holds the list to the clause keywords of the pinned Verus's own parser.
 */
export const verusClauseKinds = [
  "requires_clause", "ensures_clause", "recommends_clause", "returns_clause", "decreases_clause", "invariant_clause",
  "invariant_except_break_clause", "invariant_ensures_clause", "opens_invariants_clause", "no_unwind_clause",
];

/** The strings a C# argument list holds, plain or verbatim, as the text they stand for. */
function csharpStrings(list: string): string[] {
  return [...list.matchAll(/@"((?:[^"]|"")*)"|"((?:[^"\\]|\\.)*)"/g)]
    .map(([, verbatim, plain]) => verbatim !== undefined
      ? verbatim.replaceAll('""', '"')
      : JSON.parse(`"${plain}"`) as string);
}

/** The name an attribute is written with, without its namespace or its `Attribute` suffix: `Requires`. */
const attributeName = (written: string, namespace: string) =>
  written.trim().replace(new RegExp(`^${namespace}\\.`), "").replace(/Attribute$/, "");

/** Whether a C# receiver is a type's name, as in `Specs.IsSorted(…)`, which calls a static method. */
const typeReceiver = (receiver: string) => /^[A-Z]\w*$/.test(receiver.trim());

/** The words a C declaration starts with before its declarator at byte `at`, back to the statement before it. */
const leading = (text: string, at: ByteOffset) => textOfBytes(text, fileStart, at).split(/[;{}]/).at(-1) ?? "";

/** Verus's clause node kinds that state what a function requires or ensures, its contract. */
const verusContractKinds = ["requires_clause", "ensures_clause", "returns_clause", "recommends_clause"];

/** The expressions of the comments lsc reads as annotations: its prefix, one of its keywords, then the expression. */
async function lemmaScriptClauses(code: Code): Promise<string[]> {
  const { prefix, keywords } = code.annotations.lemmaScript!;
  const comments = await nodesOfKinds(["comment"], [], [code.file], code.signal);
  return comments.matches.flatMap(({ text }) => {
    const content = text.trim().startsWith(prefix) ? text.trim().slice(prefix.length) : undefined;
    const keyword = content?.split(/\s/, 1)[0];
    const read = content !== undefined && keyword !== undefined && keywords.has(keyword);
    return read ? [content.slice(keyword.length)] : [];
  });
}

/** Each string an attribute pal-csharp defines with a string parameter takes: a C# expression. */
async function csharpClauses(code: Code): Promise<string[]> {
  const { attributes, namespace } = code.annotations.csharp!;
  const applied = await nodesOfKinds(["attribute"], ["name"], [code.file], code.signal);
  return applied.matches
    .filter(attribute => attributes.has(attributeName(attribute.metaVariables?.name ?? "", namespace)))
    .flatMap(attribute => csharpStrings(attribute.text.slice((attribute.metaVariables?.name ?? "").length)));
}

/**
 * Each clause macro's argument, which may span lines: to C's grammar a macro is text, so it is found by name.
 */
function palClauses(code: Code): string[] {
  const { clauses: macros } = code.annotations.pal!;
  return [...code.text.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)]
    .filter(call => macros.has(call[1]!) && code.text[call.index! - 1] !== ".")
    .map(call => parenthesized(code.text, call.index! + call[0].length - 1));
}

/**
 * The grammars of the backends whose contracts a call pattern reads, by a fence's language. A contract calls only
 * spec functions, so only those count as the plan's own: an exec function named `len`, `push` or `new` never makes
 * the library's `len`, `push` or `new` count.
 */
const verus: Grammar = {
  extension: "rs",
  declarations: ["function_item", "function_signature_item"],
  fields: ["name", "function_mode", "parameters"],
  declared: ({ metaVariables: read = {} }) => read.name || undefined,
  // A spec function's mode starts with `spec`, as `spec(checked)` does; a method takes `self` first, by any reference.
  definition: ({ metaVariables: read = {} }) => read.name && /^spec\b/.test(read.function_mode ?? "")
    ? { name: read.name, method: /^\(\s*(?:&\s*(?:'\w+\s+)?(?:mut\s+)?)?(?:mut\s+)?self\b/.test(read.parameters ?? "") }
    : undefined,
  // A clause is a node of the grammar; its calls are the calls inside it. A plan's code is a fragment, and one cut
  // short (a call left open) makes the grammar recover by running a clause on into the items after it: only a clause
  // that holds such an error ends early too, at the first line laid out no deeper than the line it starts on.
  calls: async code => {
    const clauses = await nodesOfKinds(verusClauseKinds, [], [code.file], code.signal);
    const errors = await nodesOfKinds(["ERROR"], [], [code.file], code.signal);
    const lines = code.text.split("\n");
    const indent = (line: string) => line.length - line.trimStart().length;
    // The 1-based line a clause starting on line `first` ends before.
    const laidOut = (first: number) => {
      const own = indent(lines[first - 1]!);
      const next = lines.findIndex((line, at) => at >= first && line.trim() !== "" && indent(line) <= own);
      return next < 0 ? Infinity : next + 1;
    };
    const holds = (outer: StructuralMatch, inner: StructuralMatch) =>
      outer.byteStart <= inner.byteStart && inner.byteEnd <= outer.byteEnd;
    const spans = clauses.matches.map(clause => ({
      clause,
      before: errors.matches.some(error => holds(clause, error)) ? laidOut(clause.startLine) : Infinity,
    }));
    const within = (call: StructuralMatch) =>
      spans.some(({ clause, before }) => holds(clause, call) && call.startLine < before);
    const { matches } = await structuralMatches(anyCall, [code.file], code.signal);
    return matches.filter(within).flatMap(call => callOf(call.metaVariables?.CALLEE ?? "") ?? []);
  },
  // A function's contract is what its requires, ensures, returns and recommends clauses state; a measure or a loop's
  // invariant states none.
  contract: async code => (await nodesOfKinds(verusContractKinds, [], [code.file], code.signal)).matches.length > 0,
  reaches: (call, definition) => (call.receiver !== undefined) === definition.method,
};
const lemmaScript: Grammar = {
  extension: "ts",
  declarations: ["function_declaration", "function_signature"],
  fields: ["name"],
  declared: ({ metaVariables: read = {} }) => read.name || undefined,
  // LemmaScript has no spec-function marker: lsc takes a function a spec calls for pure by its call graph (SPEC.md §5
  // at the pin; `//@ pure` only forces it), refuses an impure one there, and a spec never calls a method of the code's.
  definition: ({ metaVariables: read = {} }) => read.name ? { name: read.name, method: false } : undefined,
  // A clause is a comment lsc reads as an annotation: its prefix, one of its keywords, then the expression.
  calls: async code =>
    await clauseCalls(await lemmaScriptClauses(code), code, "ts", clause => `(${clause});\n`, { patterns: anyCall }),
  // A contract is an annotation that states an expression; a bare marker, such as one that only names the function's
  // kind, states none.
  contract: async code => (await lemmaScriptClauses(code)).some(clause => clause.trim()),
  reaches: (call, definition) => call.receiver === undefined && !definition.method,
};
const csharp: Grammar = {
  extension: "cs",
  declarations: ["method_declaration"],
  fields: ["name", "attribute_list", "modifier"],
  declared: ({ metaVariables: read = {} }) => read.name || undefined,
  // A spec function carries pal-csharp's spec attribute; one that isn't static is a method of its object.
  definition: ({ metaVariables: read = {} }, code) => {
    const { spec, namespace } = code.annotations.csharp!;
    const lists = read.attribute_list ?? "";
    const named = [...lists.matchAll(/(?:\[|,)\s*([\w.]+)/g)].map(found => attributeName(found[1]!, namespace));
    if (!read.name || !named.includes(spec)) return undefined;
    return { name: read.name, method: !/^static$/m.test(read.modifier ?? "") };
  },
  // A clause is each string an attribute pal-csharp defines with a string parameter takes, a C# expression.
  calls: async code =>
    await clauseCalls(await csharpClauses(code), code, "cs", clause => `_ = (${clause});\n`, { patterns: anyCall }),
  contract: async code => (await csharpClauses(code)).some(clause => clause.trim()),
  // C# calls a method of the same object without a receiver, and a static one through its type's name.
  reaches: (call, definition) => call.receiver === undefined || typeReceiver(call.receiver) !== definition.method,
};
const palC: Grammar = {
  extension: "c",
  declarations: ["function_declarator"],
  fields: ["declarator"],
  declared: ({ metaVariables: read = {} }) =>
    read.declarator && /^[A-Za-z_]\w*$/.test(read.declarator) ? read.declarator : undefined,
  // A spec function is one PAL's pure marker declares, among the words before its declarator.
  definition: ({ metaVariables: read = {}, byteStart }, code) => {
    const words = leading(code.text, byteStart).split(/\W+/);
    const pure = [...code.annotations.pal!.pure].some(marker => words.includes(marker));
    const named = read.declarator && /^[A-Za-z_]\w*$/.test(read.declarator);
    return named && pure ? { name: read.declarator!, method: false } : undefined;
  },
  // ast_grep reads a bare call pattern in C as a declaration, so a call is the call node of a statement.
  calls: async code => {
    const query = { patterns: ["void f(void) { $CALLEE($$$ARGS); }"], selector: "call_expression" };
    return await clauseCalls(palClauses(code), code, "c", clause => `void clause(void) {\n(${clause});\n}\n`, query);
  },
  contract: async code => palClauses(code).some(clause => clause.trim()),
  reaches: (call, definition) => call.receiver === undefined && !definition.method,
  // Comments are blanked, byte for byte, so a clause macro or a pure marker a comment names is never read as code.
  prepare: async (file, text, signal) => {
    const comments = await nodesOfKinds(["comment"], [], [file], signal);
    return blankBytes(text, comments.matches.map(comment => [comment.byteStart, comment.byteEnd] as const));
  },
};
export const grammars: Record<string, Grammar> = {
  rust: verus, rs: verus, verus, typescript: lemmaScript, ts: lemmaScript, csharp, cs: csharp, "c#": csharp, c: palC,
};
/** The languages a formal model is written in, which a formal model holds. */
export const modelLanguages: ReadonlySet<string> = new Set(["tla", "tlaplus"]);

/** TLA+'s definitions, `Name == …` or `Name(args) == …`, at the start of a line. */
const tlaDeclaration = /^\s*(?:LOCAL\s+)?([A-Za-z_]\w*)\s*(?:\([^)]*\))?\s*==/;

/**
 * The declarations a model's code makes, with the 1-based line each starts on: TLA+'s definitions. TLA+ has no grammar
 * ast_grep reads, and each definition starts its own line.
 */
export function modelDeclarations(text: string, language: string): { name: string; line: number }[] {
  if (!/^tla/.test(language)) return [];
  return text.split("\n").flatMap((line, at) => {
    const name = tlaDeclaration.exec(line)?.[1];
    return name ? [{ name, line: at + 1 }] : [];
  });
}

/**
 * What a formal group (or an older plan's fold) is, read from its code, never from its label: a formal spec when a block is in a language a backend
 * checks in place, a formal model when a block is in a model's language, and, for a draft with no code yet, what its
 * label or title says.
 */
export function cardKind(languages: readonly string[], title: string | undefined): "spec" | "model" {
  if (languages.some(language => grammars[language])) return "spec";
  if (languages.some(language => modelLanguages.has(language))) return "model";
  return languages.length === 0 && /\bmodels?$/.test(title ?? "") ? "model" : "spec";
}

/** The code names a heading shows in backticks, by their last segment: `client::get_json_reply` is `get_json_reply`. */
export function headingNames(title: string): string[] {
  return [...title.matchAll(/`([^`]+)`/g)].flatMap(([, name]) => {
    const path = /^([A-Za-z_]\w*(?:(?:::|\.)[A-Za-z_]\w*)*)(?:\(\))?$/.exec(name!.trim());
    return path ? [path[1]!.split(/::|\./).at(-1)!] : [];
  });
}

/** The functions each code block declares, in order, read by ast_grep in the block's grammar; none for another language. */
export async function declaredFunctions(
  blocks: readonly { language: string; text: string }[],
  signal: AbortSignal = new AbortController().signal,
): Promise<string[][]> {
  const directory = await mkdtemp(join(await realpath(tmpdir()), "pdd-kit-declared-"));
  try {
    const declared: string[][] = [];
    for (const [index, block] of blocks.entries()) {
      const grammar = grammars[block.language];
      if (!grammar) {
        declared.push([]);
        continue;
      }
      const file = join(directory, `code-${index}.${grammar.extension}`);
      await writeFile(file, block.text);
      const text = grammar.prepare ? await grammar.prepare(file, block.text, signal) : block.text;
      if (text !== block.text) await writeFile(file, text);
      const { matches } = await nodesOfKinds(grammar.declarations, grammar.fields, [file], signal);
      declared.push([...matches].sort((a, b) => a.byteStart < b.byteStart ? -1 : a.byteStart > b.byteStart ? 1 : 0)
        .flatMap(match => grammar.declared(match) ?? []));
    }
    return declared;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Which tool's annotations a grammar reads. */
export const annotated = new Map<Grammar, keyof Annotations>([
  [palC, "pal"], [csharp, "csharp"], [lemmaScript, "lemmaScript"],
]);

/**
 * The call a callee makes: its name, the last one before any type arguments, and the receiver of a method call. A
 * path's qualifier is no receiver (`ledger::posted` is a free call), and a call through a type, such as
 * `Seq::<u8>::empty` or `Seq::new`, is the type's own function, never the plan's.
 */
function callOf(callee: string): Call | undefined {
  const named = /^([^]*?)(\.|::)?\s*([A-Za-z_]\w*)\s*(?:(?:::)?\s*<[^]*>)?\s*$/.exec(callee);
  if (!named) return undefined;
  const [, before, separator, name] = named;
  if (separator === ".") return { name: name!, receiver: before! };
  if (separator === "::" && /(?:^|::)\s*[A-Z]\w*\s*(?:::\s*<[^]*>)?\s*$/.test(before!)) return undefined;
  return { name: name! };
}

/** What one check read of each tool's source, so a plan's checks read each tool's source once. */
export type AnnotationReads = Map<keyof Annotations, Promise<Annotations[keyof Annotations]>>;

/** What `tool`'s source defines for its contracts, read once per `reads`. */
export function readAnnotations(
  tool: keyof Annotations,
  signal: AbortSignal,
  reads: AnnotationReads,
): Promise<Annotations[keyof Annotations]> {
  const known = reads.get(tool);
  if (known) return known;
  const read: Promise<Annotations[keyof Annotations]> = annotationsFor[tool].read(signal);
  // A failed read is reported where it is awaited, never as an unhandled rejection of the cached promise.
  read.catch(() => undefined);
  reads.set(tool, read);
  return read;
}

/** Contracts the check couldn't read: in which language, and why its tool's source couldn't be read. */
export interface Unread {
  contracts: string;
  reason: string;
}

/**
 * Per block of `blocks`, the spec functions the plan defines that the block's contract clauses call. A spec function
 * the plan defines is one a code block of the same language declares, shown or folded, in the spec mode of its backend;
 * a call is each call expression in a clause, so a name in a comment, a string or a macro never is one, and a call
 * reaches a definition only in its shape: a method call a method, a free call a free function. A language whose tool's
 * source can't be read is left unchecked, and `unread` says so; the other languages are still checked.
 */
export async function calledNames(
  blocks: readonly { language: string; text: string; shown: boolean }[],
  signal: AbortSignal = new AbortController().signal,
  reads: AnnotationReads = new Map(),
): Promise<{ called: string[][]; unread: Unread[] }> {
  const names = blocks.map(() => new Set<string>());
  const called = () => names.map(found => [...found]);
  // A tool's source is read only for a language the plan shows code in, outside its folds.
  const shown = new Set(blocks.flatMap(block => block.shown ? grammars[block.language] ?? [] : []));
  const annotations: Annotations = {};
  const unread: Unread[] = [];
  for (const grammar of shown) {
    const tool = annotated.get(grammar);
    if (!tool) continue;
    try {
      Object.assign(annotations, { [tool]: await readAnnotations(tool, signal, reads) });
    } catch (error) {
      if (signal.aborted) throw error;
      shown.delete(grammar);
      const reason = error instanceof Error ? error.message : String(error);
      unread.push({ contracts: annotationsFor[tool].contracts, reason });
    }
  }
  if (!shown.size) return { called: called(), unread };
  // The native search reports each file by its real path, so the files are written where the temporary folder really is:
  // on macOS it is behind a link, and on Windows it can be named in 8.3 form.
  const directory = await mkdtemp(join(await realpath(tmpdir()), "pdd-kit-plan-"));
  let files = 0;
  const fileOf = (extension: string) => join(directory, `code-${files++}.${extension}`);
  try {
    // Each block is read as the items the plan shows of it, each from a file of its own.
    const code: { index: number; grammar: Grammar; of: Code }[] = [];
    for (const [index, block] of blocks.entries()) {
      const grammar = grammars[block.language];
      if (!grammar || !shown.has(grammar)) continue;
      for (const item of elided(block.text)) {
        const file = fileOf(grammar.extension);
        await writeFile(file, item);
        const text = grammar.prepare ? await grammar.prepare(file, item, signal) : item;
        if (text !== item) await writeFile(file, text);
        code.push({ index, grammar, of: { file, text, annotations, signal, clauseFile: fileOf } });
      }
    }
    const defined = new Map<Grammar, Definition[]>();
    for (const grammar of shown) {
      const read = new Map(await Promise.all(code.filter(({ grammar: its }) => its === grammar).map(async ({ of }) => [await realpath(of.file), of] as const)));
      const { matches } = await nodesOfKinds(grammar.declarations, grammar.fields, [...read.keys()], signal);
      defined.set(grammar, matches.flatMap(match => grammar.definition(match, read.get(match.path)!) ?? []));
    }
    for (const { index, grammar, of } of code) {
      if (!blocks[index]!.shown) continue;
      for (const call of await grammar.calls(of)) {
        const reaches = (definition: Definition) => definition.name === call.name && grammar.reaches(call, definition);
        if (defined.get(grammar)?.some(reaches)) names[index]!.add(call.name);
      }
    }
    return { called: called(), unread };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * The items a code block shows, with the plan's elisions, the lines that are only `...`, taken out: never code, and
 * left in, they keep a grammar from reading what follows. One at the block's own indentation stands for whole items
 * left out, such as a function's body, so it ends the item before it; a deeper one stands for part of an item, such as
 * its other clauses, and the item reads on across it.
 */
function elided(text: string): string[] {
  const lines = text.split("\n");
  const indent = (line: string) => line.length - line.trimStart().length;
  const base = Math.min(...lines.filter(line => line.trim()).map(indent));
  const items: string[][] = [[]];
  for (const line of lines) {
    if (line.trim() !== "...") items.at(-1)!.push(line);
    else if (indent(line) === base) items.push([]);
  }
  return items.map(item => item.join("\n")).filter(item => item.trim());
}

/** Whether `text` names `name` in backticks, alone or in code such as `renew_post(old, new)`. */
const mentions = (text: string, name: string) => {
  const named = new RegExp(`(?:^|[^A-Za-z0-9_])${name}(?:[^A-Za-z0-9_]|$)`);
  return [...text.matchAll(/`([^`]+)`/g)].some(match => named.test(match[1]!));
};

/** A heading as the reader sees it, without its links' targets. */
const plainTitle = (title: string) => title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");

/** What the check found: the names a plan doesn't explain, and the contracts it couldn't read. */
export interface PlanCheck {
  misses: UnexplainedName[];
  unread: Unread[];
}

/**
 * Each spec function the plan defines that a contract shown outside the folds or a formal spec's entrypoint contract calls,
 * and that its Glossary doesn't explain; and the contracts it couldn't read, of a language whose tool's source it
 * couldn't read.
 */
export async function unexplainedContractNames(
  markdown: string,
  signal?: AbortSignal,
  reads: AnnotationReads = new Map(),
): Promise<PlanCheck> {
  const blocks = planBlocks(markdown);
  // The plan's sections are `#` headings after its title, `##` in plans written before, whose Glossary's subsections
  // are a level down.
  const sectionLevel = blocks.find((block): block is Extract<Block, { kind: "heading" }> => block.kind === "heading"
    && block.level <= 2 && /^(?:Summary|Entrypoints|Glossary)$/i.test(block.title.trim()))?.level ?? 2;
  const chapter = (block: Block) => block.kind === "heading" && block.level <= sectionLevel && !/^\d+\.\s/.test(block.title);
  const isGlossary = (block: Block) =>
    block.kind === "heading" && block.level <= sectionLevel && /^Glossary$/i.test(block.title.trim());
  const glossaryStart = blocks.findIndex(isGlossary);
  const beforeGlossary = (index: number) => glossaryStart < 0 || index < glossaryStart;
  const glossaryEnd = glossaryStart < 0 ? -1 : blocks.findIndex((block, at) => at > glossaryStart && chapter(block));
  const glossary = glossaryStart < 0 ? "" : blocks.slice(glossaryStart, glossaryEnd < 0 ? undefined : glossaryEnd)
    .flatMap(block => block.kind === "text" ? [block.text] : []).join("\n");
  const glossaryTerms = [...glossary.matchAll(/\*\*([^*]+)\*\*/g)].map(match => match[1]!);
  const inGlossary = (name: string) => glossaryTerms.some(term => mentions(term, name) || term.trim() === name);

  // Every code block is read for the functions it declares. A contract before the Glossary is where the reader meets
  // a name: one outside the folds, or an entrypoint's, which each invariant's formal spec opens with: every block under
  // its "**Formal spec**" label that declares a function its entrypoint's heading names. A fold with no group labels is
  // read whole, as an older plan's "See the formal spec" fold.
  const opening = new Set<number>();
  let entrypointNames: string[] = [];
  for (const [index, block] of blocks.entries()) {
    // An entrypoint's heading: `## 1. …` in the plan's layout, `### …` before it.
    if (block.kind === "heading" && ((block.level === 2 && /^\d+\.\s/.test(block.title)) || block.level === 3 || (block.level === 4 && /\bEntrypoints?\b/i.test(block.title)))) {
      if (!(block.level === 3 && /^(?:Formal Spec|Formal Model|Invariants)$/.test(block.title.trim()))) entrypointNames = headingNames(block.title);
    }
    if (block.kind !== "fold" || block.title === glossaryFoldTitle) continue;
    // The fold's code, in groups: before any label, and under each label in turn.
    const groups: number[][] = [[]];
    let labelled = false;
    for (let at = index + 1, depth = 1; at < blocks.length && depth > 0; at++) {
      const inner = blocks[at]!;
      if (inner.kind === "fold") depth++;
      else if (inner.kind === "foldEnd") depth--;
      else if (inner.kind === "text") {
        for (const paragraph of inner.text.split(/\n\s*\n/)) {
          const opened = groupOf(paragraph.split("\n").map(line => line.trim()).join(" "));
          if (!opened) continue;
          // Tests stand under their own label; a formal group's code is a spec or a model, as its code is.
          if (!labelled) groups.length = 0;
          labelled = true;
          groups.push([]);
          if (opened.kind === "tests") groups.at(-1)!.push(-1);
        }
      } else if (inner.kind === "code") groups.at(-1)!.push(at);
    }
    for (const inside of groups) {
      if (inside[0] === -1) continue;
      const languages = inside.map(at => (blocks[at] as Extract<Block, { kind: "code" }>).language);
      if (!inside.length || cardKind(languages, labelled ? undefined : block.title) !== "spec") continue;
      // Each block is read without its elided lines, which keep a grammar from reading the declaration they cut.
      const declared = await declaredFunctions(inside.map(at => {
        const block = blocks[at] as Extract<Block, { kind: "code" }>;
        return { language: block.language, text: block.text.split("\n").filter(line => !/^\s*(?:\.\.\.|…)\s*,?\s*$/.test(line)).join("\n") };
      }), signal);
      const contracts = inside.filter((_, at) => declared[at]!.some(name => entrypointNames.includes(name)));
      // With no name to match, as under a heading that shows none in backticks, the group's first block is its contract.
      for (const at of entrypointNames.length ? contracts : [inside[0]!]) opening.add(at);
    }
  }
  const code = blocks.flatMap((block, index) => block.kind !== "code" ? [] : [
    { index, language: block.language, text: block.text, shown: (!block.folded || opening.has(index)) && beforeGlossary(index) },
  ]);
  const checked = await calledNames(code, signal, reads);
  const called = new Map(checked.called.map((names, at) => [code[at]!.index, names]));

  const misses: UnexplainedName[] = [];
  const met = new Set<string>();
  let section = "";
  blocks.forEach((block, index) => {
    // An entrypoint's heading is named without its number, and its subsections are the entrypoint's still.
    if (block.kind === "heading") {
      if (!(block.level === 3 && /^(?:Formal Spec|Formal Model|Invariants)$/.test(block.title.trim()))) {
        section = block.level === 2 ? block.title.replace(/^\d+\.\s+/, "") : block.title;
      }
    }
    // An invariant's fold names the invariant, where the reader meets its formal spec.
    // A scenario's disclosure is part of its invariant's fold, never a section of its own.
    // An entrypoint's own fold is named by its entrypoint's heading, which the section already is.
    else if (block.kind === "fold" && block.title && block.title !== glossaryFoldTitle && !/^Scenario:/.test(block.title)
      && !/^Formal (?:spec|model)s?(?:\s+of\s|$)/.test(block.title)) section = block.title;
    for (const name of called.get(index) ?? []) {
      if (met.has(name)) continue;
      met.add(name);
      if (!inGlossary(name)) misses.push({ section: plainTitle(section), name });
    }
  });
  return { misses, unread: checked.unread };
}

/** What a plan's writer is told of the contracts the check couldn't read, one line per language. */
export function unreadMessage(unread: readonly Unread[]): string {
  return [
    "pdd-kit couldn't check these contracts, since it couldn't read their tool's source:",
    ...unread.map(({ contracts, reason }) => `- ${contracts}: ${reason}`),
  ].join("\n");
}

/** What a plan's writer is told to fix, one line per name, then what wasn't read. */
export function unexplainedNamesMessage({ misses, unread }: PlanCheck): string {
  if (!misses.length) return unreadMessage(unread);
  const count = misses.length === 1 ? "a spec function" : `${misses.length} spec functions`;
  return [
    `This plan shows contracts that call ${count} it defines without telling the reader what it means:`,
    ...misses.map(miss => `- \`${miss.name}\`, first called in ${sectionReference(miss.section)}: add a Glossary entry for it.`),
    "create-plan-artifact's rule: every name a shown contract calls has its meaning in the Glossary.",
    ...unread.length ? [unreadMessage(unread)] : [],
  ].join("\n");
}
