// The ast_grep implementation of closures.ts, as it was before closures.ts moved onto the TypeScript compiler the pinned
// lsc carries, kept only as the oracle of lemmascript-closures-differential.test.ts.
/**
 * What a closure may capture and still be translated to Lean as TypeScript means it. `lsc` 0.6.6 doesn't refuse a
 * closure over anything: in LemmaScript, tools/src/extract.ts lowers an arrow function with no look
 * at what it captures (tools/src has no capture analysis), and tools/src/lean-emit.ts emits it as a Lean
 * `fun`, which copies each captured value when the closure is made (`let f := fun x => x + n`). So for `let n = 1; const f = (x) => x + n; n = 5; return f(1);`
 * JavaScript returns 6 and Lean's `f 1` is 2, the Lean builds, and `//@ ensures \result === 2` proves. An array
 * pushed to after a closure reads its length does the same, and so does one pushed to through a call
 * (`const arr: number[] = []; const f = (k) => arr.length + k; push1(arr); return f(0);`: node returns 1, the Lean
 * builds and proves `\result === 0`), or through an alias, since Lean's `push1 arr` and `b.push(1)` change a copy.
 * Deciding which captured values change is undecidable from the syntax: a call, an alias or a module-level binding
 * hides the change. So the rule is structural and fails closed: a closure may capture only what can't change.
 *
 * A closure is an arrow function, or a `function` expression or declaration inside another function. In a SPOT file
 * (`<name>.test.ts`), a function handed to node:test's `test`, `it`, `describe` or `suite` by a module-scope statement
 * that is that call alone, and every function inside it, is no closure and no function here, unless the statement has
 * a `//@` annotation: lsc reads such a statement's arrow only when it carries `//@ verify`. The unit is refused when a closure
 * captures (and so mentions, and doesn't declare itself)
 *
 * - (a) a `let` or `var` binding, or a `for` loop variable declared with one,
 * - (b) a `const` binding whose initializer isn't a literal of a primitive type (a number, a string, `true` or
 *   `false`, a bigint, or a template with no `${}`) or that has none, as a `for ... of` variable and a destructured
 *   name don't,
 * - (c) any binding of module scope: a `const`, a function, a class, an import, whatever is declared outside every
 *   function, or
 * - (d) a parameter of an enclosing function that isn't annotated `number`, `string`, `boolean` or `bigint`: an
 *   array, an object, a union, an optional or rest parameter, a destructured one, or one with no annotation.
 *
 * Anything else a closure captures (a nested function, a class, a catch variable) is refused too. A closure that
 * captures only primitive `const` literals and its own parameters is the one that stays on LemmaScript: its Lean
 * meaning is its TypeScript meaning, as `lsc` 0.6.6 builds it.
 *
 * The rule reads the TypeScript through ast_grep's grammar, never the text: the arrow and function patterns find the
 * closures, the declaration and loop patterns find the bindings, and the `$N` pattern lists every named syntax node,
 * whose ranges give the tree. It works by name, so it refuses more than it must and never less: a closure captures a
 * name when it mentions it and neither it nor a closure inside it declares it, a property of the same name counts as
 * a mention, and a name is bad when any binding of that name in an enclosing function or at module scope is. A file
 * the grammar can't read whole is refused too. A method of a class or an object literal isn't a function here, since
 * `lsc` 0.6.6 never generates Lean for one: tools/src/extract.ts lowers only spread, shorthand and `key: value`
 * properties of an object literal and drops a method; tools/src/extract.ts keeps a class only for its
 * `//@ verify` methods, and tools/src/lean-emit.ts refuses such a class ("Lean class support not yet
 * implemented"), which `lsc gen` reports and the unit falls back on.
 *
 * What the rule doesn't try is to read the value a binding holds. A destructuring declaration that has a default
 * naming an outer variable declares that name too, so the rule can miss a capture of it in the same closure.
 *
 * Module-scope state is the same mistake one level up. `lsc` 0.6.6 translates a module-scope binding it can read as a
 * Lean `def` that never changes (an array, a `Map`, a `Set`, a function held in a `let`) and leaves the rest out (a
 * number held in a `let` or `var`, an object, an imported value, whose Lean then doesn't build), and `lsc gen` accepts
 * each with no warning. So `const log: number[] = []` with `record(n)` doing `push1(log, n); return
 * log.length;` proves `\result === 0` while node returns 1, a `Map` set through a call proves it never holds the key,
 * and `let pick = (x) => x; pick = (x) => x + 1;` proves `choose(x) === x` while node returns `x + 1`. A function
 * that isn't a closure (a `function` declaration or expression outside every function) may therefore mention, in a
 * value, only the module's functions (a `function` declaration, or a `const` bound to an arrow or a `function`
 * expression), its `const`s bound to a primitive literal, and imports of either from the repository that
 * `functionVerdict` and `importVerdict` vouch for: `lsc` 0.6.6 translates the module's own as the `def`s they are
 * (`const LIMIT = 10` becomes `def LIMIT : Int := 10`, and a proof of `\result <= 10` for a clamp to it goes through
 * while one of `\result <= 9` fails; where lsc mirrors the function as a pure `def` ahead of the constant, the Lean
 * doesn't build, which claims nothing, and so does an imported constant, which lsc leaves out). A mention of any
 * other module-scope binding (a `let` or `var`, any other `const`, an import the check can't vouch for, or a class,
 * enum or namespace used as a value) refuses the unit. A mention in a type (a `: T` annotation, a `<T>` list, the
 * type after `as` or `satisfies`) or in a string's text is no mention, for closures too, since TypeScript erases a
 * type, so a type-only import is never refused. A
 * name the function declares itself shadows the module's for its whole body only when it is a parameter, a `var`, or
 * a declaration that is a statement of the body itself; one declared in a block inside it doesn't hide the module's
 * binding beside that block, so the rule refuses the mention.
 *
 * An import the file states a contract for is the one import the check takes without reading its code: a
 * `//@ extern <name>` (or `//@ extern <name>.<member>`) on a function declaration of the same file, which lsc turns
 * into an opaque function whose contract is an axiom and to which it sends the call by that name
 * (tools/src/extract.ts, `externName`). The declaration is best a type-only `declare function`, which TypeScript
 * erases, so nothing ships for it. The contract is then a trusted piece the plan states, as an `external_body` is in
 * Verus; a mention of the import that no such contract names (another member of a namespace import, say) is still
 * refused.
 */
import { readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";

import { bytesLater, compareBytes, structuralMatches, textOfBytes } from "../../src/tools/ast-grep.ts";
import type { ByteOffset, StructuralMatch } from "../../src/tools/ast-grep.ts";
import { resolveImport, tsconfigAliases } from "../../src/backends/lemmascript/imports.ts";

type Located = { start: ByteOffset; end: ByteOffset; line: number };
type Node = Located & { text: string };
type FunctionLike = Located & { arrow: boolean; name?: string };
type Kind = "let" | "var" | "const" | "parameter" | "function" | "class" | "enum" | "namespace" | "import" | "catch variable";
/** What an import binds a name to: the module it names, the name that module exports (`default`, or `*` for the whole module), and whether it is a type only. */
type ImportOf = { specifier: string; name: string; typeOnly: boolean };
/** A name a declaration introduces: where, in which function (none for module scope), for a `const` or a parameter whether it is primitive, for a `const` whether it is bound to a function and which, and for an import what it imports. */
type Binding = { name: string; kind: Kind; line: number; start: ByteOffset; owner?: Located; primitive: boolean; callable?: boolean; value?: Located; from?: ImportOf };

/** Every arrow function: optional `async`, then a bare parameter or a parenthesised list with optional type parameters and an optional return type. */
const arrowPatterns = ["", "async "].flatMap(modifier => {
  const returns = [": $R", ": $A is $S", ": asserts $A is $S", ": asserts $A"];
  const heads = ["$P", "<$G>($$$P)", ...returns.flatMap(annotation => [`($$$P)${annotation}`, `<$G>($$$P)${annotation}`])];
  return heads.map(head => `${modifier}${head} => $B`);
});

/** Every `function` and `function*` expression or declaration, async or not, with optional name, type parameters and return type. */
const functionPatterns = ["function", "function*", "async function", "async function*"].flatMap(keyword =>
  ["", " $N"].flatMap(name => ["($$$P)", "<$G>($$$P)", "($$$P): $R", "<$G>($$$P): $R"].map(head => `${keyword}${name}${head} { $$$B }`)));

const variablePatterns: [Kind, string][] = [["let", "let $N"], ["var", "var $N"], ["const", "const $N"]];
/** `for (const x of xs)` and its `in`, `await` and `let` and `var` forms: the first child of the loop is the variable. */
const loopPatterns: [Kind, string][] = (["let", "var", "const"] as const).flatMap(keyword =>
  ["for (", "for await ("].flatMap(head => ["of", "in"].map(kind => [keyword, `${head}${keyword} $N ${kind} $E) $B`] as [Kind, string])));
const catchPatterns = ["try { $$$A } catch ($N) { $$$B }", "try { $$$A } catch ($N: $T) { $$$B }"];
const classPatterns = ["", "abstract "].flatMap(modifier => ["", "<$G>"].flatMap(generics => ["", " extends $E"].map(base => `${modifier}class $N${generics}${base} { $$$B }`)));
const otherPatterns: [Kind, string[]][] = [
  ["class", classPatterns],
  ["enum", ["enum $N { $$$B }", "const enum $N { $$$B }"]],
  ["namespace", ["namespace $N { $$$B }"]],
];

/** One token that is a literal of a primitive type: a number, a bigint, `true` or `false`, a string, or a template with no `${}`. A unary minus or plus is part of the number. */
const primitiveLiteral = [
  /^[-+]?(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)$/,
  /^[-+]?(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*)n$/,
  /^(?:true|false)$/,
  /^"(?:[^"\\\n]|\\.)*"$/,
  /^'(?:[^'\\\n]|\\.)*'$/,
  /^`(?:[^`\\$]|\\[\s\S]|\$(?!\{))*`$/,
];
const primitiveAnnotation = /^:\s*(?:number|string|boolean|bigint)$/;
const identifier = /[\p{L}_$][\p{L}\p{N}_$]*/gu;

const located = (match: StructuralMatch): Located => ({ start: match.byteStart, end: match.byteEnd, line: match.startLine });

/**
 * The names a file states an extern contract for: each `//@ extern <name>` whose comment lines end at a function
 * declaration, as lsc reads it (a `declare function` or a function with a body, exported or not). An `//@ extern` with
 * no name, or one that no function declaration follows, names nothing.
 */
export function externContracts(source: string): Set<string> {
  const lines = source.split("\n");
  const names = new Set<string>();
  for (const [index, line] of lines.entries()) {
    const name = /^\s*\/\/@\s*extern[ \t]+(\S+)/.exec(line)?.[1];
    if (name === undefined) continue;
    let next = index + 1;
    while (next < lines.length && /^\s*(?:\/\/.*)?$/.test(lines[next]!)) next++;
    if (/^\s*(?:export\s+)?(?:declare\s+)?(?:async\s+)?function\b/.test(lines[next] ?? "")) names.add(name);
  }
  return names;
}
const contains = (outer: Located, inner: Located) => outer.start <= inner.start && inner.end <= outer.end && (outer.start < inner.start || inner.end < outer.end);
const within = (outer: Located, inner: Located) => outer.start <= inner.start && inner.end <= outer.end;
const same = (a: Located, b: Located) => a.start === b.start && a.end === b.end;

type Tree = ReturnType<typeof syntaxTree>;

/** The named syntax nodes of the file, as a tree: `kids` are the nodes directly inside each node, and a leaf has none. */
function syntaxTree(matches: readonly StructuralMatch[]) {
  const nodes: Node[] = [...matches]
    .sort((a, b) => compareBytes(a.byteStart, b.byteStart) || compareBytes(b.byteEnd, a.byteEnd))
    .map(match => ({ ...located(match), text: match.text }));
  const kids: number[][] = nodes.map(() => []);
  const stack: number[] = [];
  nodes.forEach((node, index) => {
    while (stack.length && (nodes[stack.at(-1)!]!.end <= node.start || nodes[stack.at(-1)!]!.end < node.end)) stack.pop();
    if (stack.length) kids[stack.at(-1)!]!.push(index);
    stack.push(index);
  });
  const leavesUnder = (index: number): number[] => kids[index]!.length ? kids[index]!.flatMap(leavesUnder) : [index];
  const byRange = new Map<string, number>();
  nodes.forEach((node, index) => { if (!byRange.has(`${node.start}:${node.end}`)) byRange.set(`${node.start}:${node.end}`, index); });
  /** The node a pattern match covers, past any wrapper that has the same range. */
  const nodeAt = (span: Located) => {
    let index = byRange.get(`${span.start}:${span.end}`);
    while (index !== undefined && kids[index]!.length === 1 && nodes[kids[index]![0]!]!.start === span.start && nodes[kids[index]![0]!]!.end === span.end) index = kids[index]![0];
    return index;
  };
  const leavesWithin = (span: Located) => nodes.flatMap((node, index) => !kids[index]!.length && within(span, node) ? [node] : []);
  return { nodes, kids, leavesUnder, nodeAt, leavesWithin };
}

const isLiteral = (text: string) => primitiveLiteral.some(literal => literal.test(text));

/** The bindings of a `let`, `var` or `const` declaration: each declarator's first child is its binding, whose leaves are the names it declares, and its last child is the initializer unless that is a type annotation. */
function declared(tree: Tree, declaration: Located, kind: Kind, isFunction: (span: Located) => boolean): Omit<Binding, "owner">[] {
  const index = tree.nodeAt(declaration);
  if (index === undefined) return [];
  return tree.kids[index]!.flatMap(declarator => {
    const [binding, ...rest] = tree.kids[declarator]!;
    const names = tree.leavesUnder(binding ?? declarator);
    const initializer = rest.at(-1);
    const simple = binding !== undefined && names.length === 1 && tree.nodes[binding]!.text === tree.nodes[names[0]!]!.text;
    const primitive = kind === "const" && simple && initializer !== undefined && !tree.nodes[initializer]!.text.startsWith(":") && isLiteral(tree.nodes[initializer]!.text);
    const callable = kind === "const" && simple && initializer !== undefined && isFunction(tree.nodes[initializer]!);
    return names.map(leaf => ({ name: tree.nodes[leaf]!.text, kind, line: declaration.line, start: declaration.start, primitive, callable, ...callable ? { value: tree.nodes[initializer!]! } : {} }));
  });
}

/** The variable of a `for` loop head, the loop's first child. A loop over an existing variable declares nothing. */
function loopVariables(tree: Tree, loop: Located, kind: Kind): Omit<Binding, "owner">[] {
  const index = tree.nodeAt(loop);
  const [variable] = index === undefined ? [] : tree.kids[index]!;
  return variable === undefined ? [] : tree.leavesUnder(variable).map(leaf => ({ name: tree.nodes[leaf]!.text, kind, line: loop.line, start: loop.start, primitive: false }));
}

/**
 * The parameters of a function: those in the parenthesised list that comes before the body (the body is the last
 * child), or the bare identifier of `x => ...`. One is primitive when it is a plain name annotated `number`, `string`,
 * `boolean` or `bigint`, and neither optional nor rest nor given a pattern.
 */
function parametersOf(tree: Tree, fn: Located): Omit<Binding, "owner">[] {
  const index = tree.nodeAt(fn);
  if (index === undefined) return [];
  const head = tree.kids[index]!.slice(0, -1);
  const list = head.find(kid => tree.nodes[kid]!.text.startsWith("("));
  const parameters = list !== undefined ? tree.kids[list]! : head.slice(0, 1);
  return parameters.flatMap(parameter => {
    const node = tree.nodes[parameter]!;
    const [binding, ...rest] = tree.kids[parameter]!;
    const target = binding ?? parameter;
    const names = tree.leavesUnder(target);
    const annotation = rest.find(kid => tree.nodes[kid]!.text.startsWith(":"));
    const plain = names.length === 1 && tree.kids[target]!.length === 0 && !/^\s*\?/.test(node.text.slice(tree.nodes[target]!.text.length));
    const primitive = plain && annotation !== undefined && primitiveAnnotation.test(tree.nodes[annotation]!.text);
    return names.map(leaf => ({ name: tree.nodes[leaf]!.text, kind: "parameter" as const, line: node.line, start: node.start, primitive }));
  });
}

/**
 * The spans of a file that are types, which TypeScript erases: every `: T` annotation (the only named nodes that start
 * with a colon), every `<T>` argument or parameter list (a node in angle brackets whose first child starts after the
 * `<`, which a `<T>value` assertion's doesn't), and the type after `as` or `satisfies`.
 */
async function typeSpans(tree: Tree, search: (patterns: readonly string[]) => Promise<StructuralMatch[]>): Promise<Located[]> {
  const spans: Located[] = tree.nodes.filter((node, index) => node.text.startsWith(":")
    || (/^<[\s\S]*>$/.test(node.text) && !tree.kids[index]!.some(kid => tree.nodes[kid]!.start === node.start)));
  for (const match of await search(["$E as $T", "$E satisfies $T"])) {
    const index = tree.nodeAt(located(match));
    const kids = index === undefined ? [] : tree.kids[index]!;
    if (kids.length === 2) spans.push(tree.nodes[kids[1]!]!);
  }
  return spans;
}

/** What is wrong with a file's closures and functions: a closure over state it can't be trusted with, or a function that uses module-scope state, on its line, or a file the grammar can't read whole, which can't be vouched for. `detail` has no file name and no final full stop. */
export type ClosureProblem = { kind: "closure" | "module-state" | "unreadable"; line: number; detail: string };
/** A problem and the closure or function it is about. */
type Finding = ClosureProblem & { at: Located };

/** The grammar can't read the file whole, or a pattern didn't compile: either way a search that found nothing proves nothing. */
class Unreadable extends Error {
  readonly reason: string;
  /** The first line the grammar couldn't read, when the search said; else 1. */
  readonly line: number;
  constructor(reason: string, line = 1) {
    super(reason);
    this.reason = reason;
    this.line = line;
  }
}

/** A search's parse issue as an Unreadable: "parse error (first at line N): why" gives line N and the why. */
function unreadable(message: string): Unreadable {
  const parsed = /^parse error \(first at line (\d+)\): (.*)$/s.exec(message);
  return parsed ? new Unreadable(parsed[2]!, Number(parsed[1])) : new Unreadable(message);
}

/** What reading a file leaves for a file that imports from it: its tree, functions, bindings and problems, and why each of its own imports may not be used. */
type Analysis = { tree: Tree; all: FunctionLike[]; bindings: Binding[]; problems: Finding[]; importReason: (binding: Binding) => Promise<string | undefined> };

/** Where imports are read: the repository root they must resolve inside and its tsconfig aliases, the unit's own files, whose `//@` contracts the unit proves, and the files read so far or being read. */
type Scope = { root: string; aliases: Awaited<ReturnType<typeof tsconfigAliases>>; unit: ReadonlySet<string>; signal: AbortSignal; read: Map<string, Analysis | Unreadable>; reading: Set<string> };

/**
 * Why the TypeScript in `file` has a closure that captures what it may not, or a function that uses module-scope
 * state, one plain sentence for each closure or function and name, or nothing when it has none. Its imports are read
 * inside `root` (the file's folder when none is given), and `unit` names the files the unit itself verifies.
 */
export async function closureProblems(file: string, signal: AbortSignal, where: { root?: string; unit?: readonly string[] } = {}): Promise<ClosureProblem[]> {
  const root = resolve(where.root ?? dirname(file));
  const scope: Scope = { root, aliases: await tsconfigAliases(root), unit: new Set((where.unit ?? []).map(path => resolve(root, path))), signal, read: new Map(), reading: new Set() };
  const analysis = await analyze(resolve(file), scope);
  if (analysis instanceof Unreadable) return [{ kind: "unreadable", line: analysis.line, detail: `can't be read whole by the TypeScript grammar (${analysis.reason}, from line ${analysis.line}), so what its closures capture and its functions use can't be checked` }];
  return analysis.problems.map(({ kind, line, detail }) => ({ kind, line, detail }));
}

/** `file` read once per check, or why the grammar can't read it. */
async function analyze(file: string, scope: Scope): Promise<Analysis | Unreadable> {
  const known = scope.read.get(file);
  if (known !== undefined) return known;
  const search = async (patterns: readonly string[]) => {
    const result = await structuralMatches(patterns, [file], scope.signal);
    if (result.parseErrors.length) throw unreadable(result.parseErrors[0]!.message);
    return result.matches;
  };
  scope.reading.add(file);
  let analysis: Analysis | Unreadable;
  try {
    analysis = await findings(file, search, scope);
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
    analysis = error;
  } finally {
    scope.reading.delete(file);
  }
  scope.read.set(file, analysis);
  return analysis;
}

/** Why a binding may not be captured, or nothing when it may: a primitive `const` literal or a primitive parameter of an enclosing function. */
function whyNot(binding: Binding): string | undefined {
  if (!binding.owner) return `a binding of the module's own scope, declared on line ${binding.line}`;
  if (binding.kind === "let" || binding.kind === "var") return `a \`${binding.kind}\` variable declared on line ${binding.line}`;
  if (binding.kind === "const") return binding.primitive ? undefined : `a \`const\` on line ${binding.line} whose value isn't a literal of a primitive type`;
  if (binding.kind === "parameter") return binding.primitive ? undefined : `a parameter, on line ${binding.line}, not annotated number, string, boolean or bigint`;
  return `a ${binding.kind} declared on line ${binding.line}`;
}

/** Why a function may not mention a module-scope binding that isn't an import, or nothing when it may: a function, or a `const` bound to a primitive literal or to a function. */
function whyNotState(binding: Binding): string | undefined {
  if (binding.kind === "function" || (binding.kind === "const" && (binding.primitive || binding.callable))) return undefined;
  if (binding.kind === "let" || binding.kind === "var" || binding.kind === "const") {
    return `a module-scope \`${binding.kind}\` declared on line ${binding.line}${binding.kind === "const" ? " whose value isn't a primitive literal or a function" : ""}`;
  }
  return `a module-scope ${binding.kind} declared on line ${binding.line}, used as a value`;
}

const identifierOnly = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;
/** The text of a string literal with no escape, or nothing. */
const unquoted = (text: string) => /^(["'])([^"'\\\n]*)\1$/.exec(text)?.[2];
/** The node a wrapper of the same range holds, all the way down. */
function unwrapped(tree: Tree, index: number): number {
  while (tree.kids[index]!.length === 1 && same(tree.nodes[tree.kids[index]![0]!]!, tree.nodes[index]!)) index = tree.kids[index]![0]!;
  return index;
}
/** The names of an import or export specifier, `a` or `a as b`, or nothing when it is any other shape. */
function specifierNames(tree: Tree, specifier: number): string[] | undefined {
  const ids = tree.kids[specifier]!.length ? tree.kids[specifier]!.map(kid => tree.nodes[kid]!.text) : [tree.nodes[specifier]!.text];
  return ids.length <= 2 && ids.every(id => identifierOnly.test(id)) ? ids : undefined;
}

/**
 * The names an import statement binds, each with the module and the name it imports (`default`, `*` for a namespace,
 * or the exported name) and whether it is a type only, from the statement's tree: its last child is the module's
 * string and its first, when there are two, the clause of a default name, a `* as` namespace and a `{ }` list. Nothing
 * when the statement has any other shape.
 */
function importedNames(tree: Tree, statement: Located): { local: string; from: ImportOf }[] | undefined {
  const index = tree.nodeAt(statement);
  if (index === undefined) return undefined;
  const kids = tree.kids[index]!;
  const specifier = kids.length ? unquoted(tree.nodes[kids.at(-1)!]!.text) : undefined;
  if (specifier === undefined || kids.length > 2) return undefined;
  if (kids.length === 1) return [];
  const typeOnly = /^import\s+type\s+(?!from\b)[{*\p{L}_$]/u.test(tree.nodes[index]!.text);
  const clause = kids[0]!;
  const parts = /^[{*]/.test(tree.nodes[clause]!.text) ? [clause] : tree.kids[clause]!;
  const names: { local: string; from: ImportOf }[] = [];
  for (const part of parts) {
    const text = tree.nodes[part]!.text;
    if (text.startsWith("*")) {
      const leaves = tree.leavesUnder(part);
      if (leaves.length !== 1) return undefined;
      names.push({ local: tree.nodes[leaves[0]!]!.text, from: { specifier, name: "*", typeOnly } });
    } else if (text.startsWith("{")) {
      for (const each of tree.kids[unwrapped(tree, part)]!) {
        const ids = specifierNames(tree, each);
        if (ids === undefined) return undefined;
        names.push({ local: ids.at(-1)!, from: { specifier, name: ids[0]!, typeOnly: typeOnly || /^type\s/.test(tree.nodes[each]!.text) } });
      }
    } else if (identifierOnly.test(text) && !tree.kids[part]!.length) names.push({ local: text, from: { specifier, name: "default", typeOnly } });
    else return undefined;
  }
  return names;
}

type Exported = { binding: Binding } | { fn: FunctionLike } | { reexport: { specifier: string; name: string } } | { why: string };

/** How the module of `analysis` exports `name`, read from its export statements, and the modules its `export *` statements hand on, which may export it when none of its own does. */
function exportOf(analysis: Analysis, name: string): { found?: Exported; stars: string[] } {
  const { tree } = analysis;
  const stars: string[] = [];
  const local = (declared: string): Exported => {
    const candidates = analysis.bindings.filter(binding => binding.owner === undefined && binding.name === declared);
    return candidates.length === 1 ? { binding: candidates[0]! } : { why: `as \`${declared}\`, which it doesn't declare once at module scope` };
  };
  for (const statement of tree.kids[0] ?? []) {
    const text = tree.nodes[statement]!.text;
    if (!/^export\b/.test(text) || /^export\s+(?:type|declare|import|as)\b|^export\s*=/.test(text)) continue;
    const kids = tree.kids[statement]!;
    const source = kids.find(kid => /^["']/.test(tree.nodes[kid]!.text));
    const specifier = source === undefined ? undefined : unquoted(tree.nodes[source]!.text);
    if (/^export\s+default\b/.test(text)) {
      if (name !== "default") continue;
      const value = kids[0];
      const fn = value === undefined ? undefined : analysis.all.find(candidate => same(candidate, tree.nodes[value]!));
      if (fn !== undefined) return { found: { fn }, stars };
      const plain = value !== undefined && !tree.kids[value]!.length && identifierOnly.test(tree.nodes[value]!.text);
      return { found: plain ? local(tree.nodes[value]!.text) : { why: "as a default that is neither a function nor a name" }, stars };
    }
    const clause = kids.find(kid => tree.nodes[kid]!.text.startsWith("{"));
    if (clause !== undefined) {
      for (const each of tree.kids[unwrapped(tree, clause)]!) {
        if (/^type\s/.test(tree.nodes[each]!.text)) continue;
        const ids = specifierNames(tree, each);
        if (ids === undefined) return { found: { why: "in an export list it can't read" }, stars };
        if (ids.at(-1) !== name) continue;
        if (source === undefined) return { found: local(ids[0]!), stars };
        return { found: specifier === undefined ? { why: "from a module it names in a way it can't read" } : { reexport: { specifier, name: ids[0]! } }, stars };
      }
      continue;
    }
    if (source !== undefined) {
      const namespace = /^export\s*\*\s*as\s+([\p{L}_$][\p{L}\p{N}_$]*)/u.exec(text)?.[1];
      if (namespace === name) return { found: { why: "as a whole module, whose members the check doesn't follow" }, stars };
      if (namespace === undefined) {
        if (specifier === undefined) return { found: { why: "perhaps through an `export *` from a module it names in a way it can't read" }, stars };
        stars.push(specifier);
      }
      continue;
    }
    const declaration = kids[0];
    const binding = declaration === undefined ? undefined : analysis.bindings.find(candidate => candidate.owner === undefined && candidate.start === tree.nodes[declaration]!.start && candidate.name === name);
    if (binding !== undefined) return { found: { binding }, stars };
  }
  return { stars };
}

/** The function a module-scope binding names: its `function` declaration, or the arrow or `function` expression its `const` is bound to. */
function functionOf(analysis: Analysis, binding: Binding): FunctionLike | undefined {
  if (binding.kind === "function") return analysis.all.find(fn => fn.start === binding.start && fn.name === binding.name);
  if (binding.kind === "const" && binding.callable && binding.value) return analysis.all.find(fn => same(fn, binding.value!));
  return undefined;
}

/** Whether a `//@` annotation sits in `fn`, or in the comments right before the module statement that holds it, where lsc reads a function's contract. */
function annotated(tree: Tree, fn: Located): boolean {
  const statements = tree.kids[0] ?? [];
  const at = statements.findIndex(statement => within(tree.nodes[statement]!, fn));
  const before: Node[] = [];
  for (let index = at - 1; index >= 0 && /^\/[/*]/.test(tree.nodes[statements[index]!]!.text); index--) before.push(tree.nodes[statements[index]!]!);
  return [...before, ...tree.leavesWithin(fn)].some(node => /^\/\/@/.test(node.text));
}

const shown = (scope: Scope, file: string) => relative(scope.root, file).split(sep).join("/");

/**
 * Whether `fn`, imported from `file`, is what lsc's translation of an import says. `lsc` 0.6.6 translates an imported
 * function as an `opaque` Lean function of its arguments and its `//@` contract as an `axiom` (`import { next } from
 * "./helpers"` becomes `opaque next : Int`, and `//@ ensures \result >= 0` on an imported `clampCount` becomes `axiom
 * clampCount_spec (n : Int) : (clampCount n ≥ 0)`). So `next` that counts calls proves `next() - next() === 0` while
 * node returns -1, and a false contract proves whatever the importer claims from it. An imported function is
 * therefore faithful only when it uses no state of its own (the same check as the unit's own functions, in its file)
 * and carries no contract the unit doesn't prove (none, or one in a file of the unit).
 */
function functionVerdict(analysis: Analysis, fn: FunctionLike, file: string, scope: Scope, label: string): { why?: string } {
  const path = shown(scope, file);
  const own = analysis.problems.find(problem => within(fn, problem.at));
  if (own !== undefined) return { why: `whose \`${label}\` in ${path} isn't a function of its arguments alone (line ${own.line}: ${own.detail.split(". ")[0]}), while lsc translates an imported function as an opaque Lean function of its arguments` };
  if (annotated(analysis.tree, fn) && !scope.unit.has(file)) return { why: `whose \`${label}\` in ${path} carries a \`//@\` contract, which lsc turns into an axiom of the importing file's Lean that nothing in this unit proves: add ${path} to the unit` };
  return {};
}

/** Whether `file` exports `name` as something another module may use: nothing when it doesn't export it, `{}` when it may, and why not otherwise. */
async function exportVerdict(file: string, name: string, scope: Scope): Promise<{ why?: string } | undefined> {
  const path = shown(scope, file);
  if (scope.reading.has(file)) return { why: `which leads back to ${path} through an import cycle the check doesn't follow` };
  const analysis = await analyze(file, scope);
  if (analysis instanceof Unreadable) return { why: `whose ${path} the TypeScript grammar can't read whole` };
  const { found, stars } = exportOf(analysis, name);
  if (found === undefined) {
    for (const star of stars) {
      const target = await resolveImport(star, file, scope.root, scope.aliases);
      if (target === undefined) return { why: `which ${path} may re-export from \`${star}\`, which doesn't lead to a TypeScript file of the repository` };
      const verdict = await exportVerdict(target, name, scope);
      if (verdict !== undefined) return verdict;
    }
    return undefined;
  }
  if ("why" in found) return { why: `which ${path} exports ${found.why}` };
  if ("reexport" in found) {
    const target = await resolveImport(found.reexport.specifier, file, scope.root, scope.aliases);
    if (target === undefined) return { why: `which ${path} re-exports from \`${found.reexport.specifier}\`, which doesn't lead to a TypeScript file of the repository` };
    return await exportVerdict(target, found.reexport.name, scope) ?? { why: `which ${path} re-exports from ${shown(scope, target)}, which doesn't export it in a form the check can follow` };
  }
  if ("fn" in found) return functionVerdict(analysis, found.fn, file, scope, name);
  const binding = found.binding;
  const fn = functionOf(analysis, binding);
  if (fn !== undefined) return functionVerdict(analysis, fn, file, scope, binding.name);
  if (binding.kind === "const" && binding.primitive) return {};
  if (binding.kind === "import") {
    const why = await analysis.importReason(binding);
    return why === undefined ? {} : { why: `which ${path} imports in turn, ${why}` };
  }
  if (binding.kind === "let" || binding.kind === "var") return { why: `which ${path} declares as a \`${binding.kind}\` on line ${binding.line}, so that module may reassign it` };
  if (binding.kind === "const") return { why: `which ${path} declares on line ${binding.line} as a \`const\` whose value isn't a primitive literal or a function` };
  return { why: `which ${path} declares as a ${binding.kind} on line ${binding.line}, used here as a value` };
}

/**
 * Why a function may not use the import `binding` of `file` in a value, or nothing when it may: a type-only import, or
 * a function or a primitive `const` literal that a TypeScript file of the repository exports as one, found through a
 * relative path or a tsconfig `paths` alias and through any re-exports, whose function passes `functionVerdict`. A
 * package, a namespace import, an `export let` or `var`, and an export the check can't follow are refused.
 */
async function importVerdict(binding: Binding, file: string, scope: Scope): Promise<string | undefined> {
  const from = binding.from;
  if (from === undefined) return `an import on line ${binding.line} in a form the check can't read`;
  if (from.typeOnly) return undefined;
  const where = `imported on line ${binding.line} from \`${from.specifier}\``;
  if (from.name === "*") return `${where} as a whole module, whose members the check doesn't follow`;
  const target = await resolveImport(from.specifier, file, scope.root, scope.aliases);
  if (target === undefined) return `${where}, which no relative path or tsconfig \`paths\` alias leads to a TypeScript file of the repository, so its code can't be read`;
  const verdict = await exportVerdict(target, from.name, scope);
  if (verdict === undefined) return `${where}, which ${shown(scope, target)} doesn't export in a form the check can follow`;
  return verdict.why === undefined ? undefined : `${where}, ${verdict.why}`;
}

/** A SPOT file, `<name>.test.ts` beside the code, as the trust gate names one. */
const isSpotFile = (file: string) => /\.test\.[cm]?[jt]sx?$/.test(file);
const runnerNames = new Set(["test", "it", "describe", "suite"]);
const runnerModifiers = new Set(["skip", "only", "todo"]);
/** Any `//@` annotation. lsc 0.6.6 reads a call's arrow when its full text, leading comments included, starts a line with `//@ verify` (tools/src/extract.ts, `hasLineDirective`), so a statement with any `//@` keeps its callbacks checked. */
const annotation = /\/\/@/;

/**
 * The functions a SPOT file hands to node:test's `test`, `it`, `describe` or `suite` (or their `skip`, `only` and `todo`)
 * in a statement at module scope that is that call alone. `lsc` 0.6.6 reads a function, a module-scope `const`'s
 * initializer and, of a module-scope call statement, only an arrow argument whose full text, leading comments
 * included, has a `//@ verify` line (tools/src/extract.ts, "Top-level inline closures"). So a statement with any `//@`
 * in it hands over nothing here, and its functions stay checked: the SPOT layout's
 * `test("spot", () => assert.equal(spot(), 1))` runs the real code and claims nothing in Lean.
 */
async function runnerCallbacks(tree: Tree, bindings: readonly Binding[], found: ReadonlyMap<string, FunctionLike>, search: (patterns: readonly string[]) => Promise<StructuralMatch[]>): Promise<FunctionLike[]> {
  const imported = bindings.filter(binding => binding.owner === undefined && binding.kind === "import" && binding.from?.specifier === "node:test" && !binding.from.typeOnly && identifierOnly.test(binding.name));
  const calls: StructuralMatch[] = [];
  for (const binding of imported) {
    const { name } = binding.from!;
    if (name === "*") {
      for (const match of await search([`${binding.name}.$R($$$A)`])) if (runnerNames.has(match.metaVariables?.R ?? "")) calls.push(match);
      for (const match of await search([`${binding.name}.$R.$M($$$A)`])) if (runnerNames.has(match.metaVariables?.R ?? "") && runnerModifiers.has(match.metaVariables?.M ?? "")) calls.push(match);
      continue;
    }
    if (name !== "default" && !runnerNames.has(name)) continue;
    calls.push(...await search([`${binding.name}($$$A)`]));
    for (const match of await search([`${binding.name}.$M($$$A)`])) if (runnerModifiers.has(match.metaVariables?.M ?? "")) calls.push(match);
  }
  const statements = (tree.kids[0] ?? []).map(index => tree.nodes[index]!);
  const callbacks: FunctionLike[] = [];
  for (const call of calls) {
    const statement = statements.find(node => node.start === call.byteStart);
    if (statement === undefined || !statement.text.startsWith(call.text) || !/^\s*;?$/.test(statement.text.slice(call.text.length)) || annotation.test(statement.text)) continue;
    const index = tree.nodeAt(located(call));
    const args = index === undefined ? undefined : tree.kids[index]!.at(-1);
    if (args === undefined || !tree.nodes[args]!.text.startsWith("(")) continue;
    for (const arg of tree.kids[args]!) {
      const node = tree.nodes[unwrapped(tree, arg)]!;
      const fn = found.get(`${node.start}:${node.end}`);
      if (fn !== undefined) callbacks.push(fn);
    }
  }
  return callbacks;
}

async function findings(file: string, search: (patterns: readonly string[]) => Promise<StructuralMatch[]>, scope: Scope): Promise<Analysis> {
  const found = new Map<string, FunctionLike>();
  for (const match of await search(arrowPatterns)) found.set(`${match.byteStart}:${match.byteEnd}`, { ...located(match), arrow: true });
  for (const match of await search(functionPatterns)) if (!found.has(`${match.byteStart}:${match.byteEnd}`)) found.set(`${match.byteStart}:${match.byteEnd}`, { ...located(match), arrow: false, name: match.metaVariables?.N });
  const all = [...found.values()];
  const closures = all.filter(inner => inner.arrow || all.some(outer => contains(outer, inner)));

  const tree = syntaxTree(await search(["$N"]));
  const innermost = (span: Located) => all.filter(fn => contains(fn, span)).sort((a, b) => compareBytes(a.end - a.start, b.end - b.start))[0];
  const bindings: Binding[] = [];
  const add = (found: Omit<Binding, "owner">[], owner: Located | undefined) => bindings.push(...found.map(binding => ({ ...binding, owner })));
  const isFunction = (span: Located) => found.has(`${span.start}:${span.end}`);
  for (const [kind, pattern] of variablePatterns) for (const match of await search([pattern])) add(declared(tree, located(match), kind, isFunction), innermost(located(match)));
  for (const [kind, pattern] of loopPatterns) for (const match of await search([pattern])) add(loopVariables(tree, located(match), kind), innermost(located(match)));
  for (const match of await search(catchPatterns)) add([...(match.metaVariables?.N ?? "").matchAll(identifier)].map(name => ({ name: name[0], kind: "catch variable" as const, line: match.startLine, start: match.byteStart, primitive: false })), innermost(located(match)));
  for (const [kind, patterns] of otherPatterns) for (const match of await search(patterns)) add([{ name: match.metaVariables?.N ?? "", kind, line: match.startLine, start: match.byteStart, primitive: false }], innermost(located(match)));
  for (const match of await search(["import $$$A"])) {
    const names = importedNames(tree, located(match));
    const base = { kind: "import" as const, line: match.startLine, start: match.byteStart, primitive: false };
    add(names === undefined ? tree.leavesWithin(located(match)).map(leaf => ({ ...base, name: leaf.text })) : names.map(({ local, from }) => ({ ...base, name: local, from })), innermost(located(match)));
  }
  for (const fn of all) {
    add(parametersOf(tree, fn), fn);
    if (fn.name !== undefined) add([{ name: fn.name, kind: "function", line: fn.line, start: fn.start, primitive: false }], innermost(fn));
  }
  const named = new Map<string, Binding[]>();
  for (const binding of bindings.sort((a, b) => compareBytes(a.start, b.start))) named.set(binding.name, [...named.get(binding.name) ?? [], binding]);
  const callbacks = isSpotFile(file) ? await runnerCallbacks(tree, bindings, found, search) : [];
  /** Whether lsc never reads `fn`: a function a test file hands to node:test, or one inside it. */
  const unread = (fn: Located) => callbacks.some(callback => within(callback, fn));
  const declares = (fn: Located, name: string) => named.get(name)?.some(binding => binding.owner !== undefined && same(binding.owner, fn)) ?? false;
  /** A type, which TypeScript erases, and a string's text are no mention: a leaf inside either. */
  const inert = [...await typeSpans(tree, search), ...tree.nodes.filter(node => /^["']/.test(node.text))];
  const mentions = (span: Located) => tree.leavesWithin(span).filter(leaf => !inert.some(other => within(other, leaf)));

  const problems: Finding[] = [];
  const reported = new Set<string>();
  for (const closure of closures.filter(closure => !unread(closure)).sort((a, b) => compareBytes(a.start, b.start))) {
    const inside = all.filter(fn => within(closure, fn));
    for (const leaf of mentions(closure)) {
      if (inside.some(fn => within(fn, leaf) && declares(fn, leaf.text))) continue;
      const visible = (named.get(leaf.text) ?? []).filter(binding => binding.owner === undefined || contains(binding.owner, closure));
      const bad = visible.find(binding => whyNot(binding) !== undefined);
      if (!bad || reported.has(`${bad.name}:${bad.start}`)) continue;
      reported.add(`${bad.name}:${bad.start}`);
      problems.push({ kind: "closure", line: closure.line, at: closure, detail: `a closure captures \`${bad.name}\`, ${whyNot(bad)}. LemmaScript's Lean translation copies a captured value when it makes the closure, so a closure is only faithful when it captures nothing but primitive \`const\` literals and parameters annotated number, string, boolean or bigint` });
    }
  }

  /** The statements of a function's body block, or none for an arrow whose body is an expression. */
  const statements = (fn: Located) => {
    const index = tree.nodeAt(fn);
    const body = index === undefined ? undefined : tree.kids[index]!.at(-1);
    return body === undefined || !tree.nodes[body]!.text.startsWith("{") ? [] : tree.kids[body]!.map(kid => tree.nodes[kid]!);
  };
  /** Whether `fn` declares `name` for the whole of its body: as a parameter, a `var`, or a statement of the body itself, never a loop's or a catch's variable or one in a block inside it. */
  const shadows = (fn: Located, name: string) => (named.get(name) ?? []).some(binding => binding.owner !== undefined && same(binding.owner, fn)
    && (binding.kind === "parameter" || binding.kind === "var"
      || (["let", "const", "function", "class", "enum"].includes(binding.kind) && statements(fn).some(statement => statement.start === binding.start && !/^for\b/.test(statement.text)))));
  const reasons = new Map<Binding, Promise<string | undefined>>();
  const importReason = (binding: Binding) => {
    if (!reasons.has(binding)) reasons.set(binding, importVerdict(binding, file, scope));
    return reasons.get(binding)!;
  };
  const reportedState = new Set<string>();
  const source = await readFile(file);
  const externs = externContracts(source.toString("utf8"));
  /** Whether the file states a contract for this mention of an import: `//@ extern <name>`, or `<name>.<member>` for the member it names. */
  const contracted = (leaf: Node) => {
    if (externs.has(leaf.text)) return true;
    const member = /^\s*\.\s*([A-Za-z_$][\w$]*)/.exec(textOfBytes(source, leaf.end, bytesLater(leaf.end, 200)))?.[1];
    return member !== undefined && externs.has(`${leaf.text}.${member}`);
  };
  for (const fn of all.filter(fn => !closures.includes(fn) && !unread(fn)).sort((a, b) => compareBytes(a.start, b.start))) {
    const inside = all.filter(inner => within(fn, inner));
    for (const leaf of mentions(fn)) {
      if (inside.some(inner => within(inner, leaf) && shadows(inner, leaf.text))) continue;
      let bad: { binding: Binding; why: string } | undefined;
      for (const binding of named.get(leaf.text) ?? []) {
        if (binding.owner === undefined && binding.kind === "import" && contracted(leaf)) continue;
        const why = binding.owner !== undefined ? undefined : binding.kind === "import" ? await importReason(binding) : whyNotState(binding);
        if (why !== undefined) {
          bad = { binding, why };
          break;
        }
      }
      if (!bad || reportedState.has(`${fn.start}:${bad.binding.start}:${bad.binding.name}`)) continue;
      reportedState.add(`${fn.start}:${bad.binding.start}:${bad.binding.name}`);
      const who = fn.name === undefined ? `the function on line ${fn.line}` : `\`${fn.name}\``;
      problems.push({ kind: "module-state", line: fn.line, at: fn, detail: `${who} mentions \`${bad.binding.name}\`, ${bad.why}. lsc models module-scope state as fixed: it translates a module-scope binding as a Lean \`def\` that never changes, or leaves it out, and an imported function as an opaque one whose \`//@\` contract is an axiom, so a proof can say what node falsifies once anything changes it: this function, a call, another function or another module. A function may use only the module's functions, its types, its \`const\`s bound to primitive literals, and such functions and constants imported from the repository: pass any other state in and return the new state instead` });
    }
  }
  return { tree, all, bindings, problems, importReason };
}
