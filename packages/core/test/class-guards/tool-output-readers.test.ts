import { test } from "node:test";

import { Node, ts, type Project, type PropertyAccessExpression, type Symbol as MorphSymbol, type Type } from "ts-morph";

import { callsTo, guardRule, hit, plantedViolation, type GuardRule, type Hit } from "./support/guard.ts";

/**
 * The class: a reader of another tool's output that drifts from the tool, dropping a line it doesn't know or reading it
 * by a locale. The readers under src/readers/ are where pdd-kit reads a tool's output: each reads its input whole and
 * returns every record it can't read, for the caller to refuse on. These rules keep tool output there.
 */

/** Whether `node` sits in one of the readers, under src/readers/ (packages/core/src/readers/ in githubnext/pdd-kit). */
const inReaders = (node: Node) => /\/src\/readers\/[^/]+$/.test(node.getSourceFile().getFilePath());

/** Whether a declaration is in the shipped sources the project holds, not in Node's or a package's declarations. */
const isShipped = (node: Node) => !node.getSourceFile().isDeclarationFile() && !node.getSourceFile().isFromExternalLibrary() && !node.getSourceFile().isInNodeModules();

/** Whether every part of `type` is text a process printed: a string, a Buffer, or nothing (`undefined`, `null`). */
function isText(type: Type): boolean {
  const parts = type.isUnion() ? type.getUnionTypes() : [type];
  const text = parts.filter(part => part.isString() || part.isStringLiteral() || /^Buffer\b/.test(part.getText()) || part.getSymbol()?.getName() === "Buffer");
  return text.length > 0 && parts.every(part => text.includes(part) || part.isUndefined() || part.isNull());
}

/** The calls that leave text unchanged in what it says: a trim, `toString()`, or a default for no output (`?? ""`). */
const keeps = new Set(["trim", "trimStart", "trimEnd", "toString"]);

/** Whether a call's callee is a method that keeps its text: `x.trim`, `x.toString`. */
const kept = (callee: Node): callee is PropertyAccessExpression => Node.isPropertyAccessExpression(callee) && keeps.has(callee.getName());

/** `node` with every wrapper that keeps its text taken off: parentheses, await, `!`, `as`, a trim, `?? ""`. */
function unwrapped(node: Node): Node {
  for (;;) {
    if (Node.isParenthesizedExpression(node) || Node.isAwaitExpression(node) || Node.isNonNullExpression(node) || Node.isAsExpression(node)) node = node.getExpression();
    else if (Node.isCallExpression(node) && kept(node.getExpression())) node = (node.getExpression() as PropertyAccessExpression).getExpression();
    else if (Node.isBinaryExpression(node) && ["??", "||"].includes(node.getOperatorToken().getText())) node = node.getLeft();
    else return node;
  }
}

/** The outermost expression whose text is `node`'s: `node` with each wrapper around it that keeps its text. */
function wrapped(node: Node): Node {
  for (;;) {
    const parent = node.getParent();
    if (!parent) return node;
    if (Node.isParenthesizedExpression(parent) || Node.isAwaitExpression(parent) || Node.isNonNullExpression(parent) || Node.isAsExpression(parent)) node = parent;
    else if (Node.isPropertyAccessExpression(parent) && parent.getExpression() === node && keeps.has(parent.getName()) && Node.isCallExpression(parent.getParent())) node = parent.getParent()!;
    else if (Node.isBinaryExpression(parent) && parent.getLeft() === node && ["??", "||"].includes(parent.getOperatorToken().getText())) node = parent;
    else return node;
  }
}

/** The names a process's output goes by. */
const outputNames = new Set(["stdout", "stderr"]);

/** The symbol a name or a call's callee resolves to, through an import to its declaration. */
const resolved = (node: Node): MorphSymbol | undefined => {
  const symbol = node.getSymbol();
  return symbol?.getAliasedSymbol() ?? symbol;
};

/**
 * Every expression in `project` that is text a process printed:
 * - `x.stdout` or `x.stderr` of text type, and a local named `stdout` or `stderr` (`const { stdout } = await run(…)`);
 * - what child_process's `execFileSync` and `execSync` return;
 * - a local whose value is one of these, however wrapped;
 * - a call to a shipped function that returns one of these, however wrapped, so a wrapper such as `git(…)` hands its
 *   callers the output it read;
 * - a parameter of a shipped function that isn't a reader, where a call hands it one of these.
 */
function toolOutputs(project: Project): Set<Node> {
  const outputs = new Set<Node>();
  const add = (node: Node) => outputs.add(node);
  for (const file of project.getSourceFiles()) {
    file.forEachDescendant(node => {
      if (Node.isPropertyAccessExpression(node) && outputNames.has(node.getName()) && isText(node.getType())) add(node);
      else if (Node.isIdentifier(node) && outputNames.has(node.getText()) && isReference(node) && isText(node.getType())) add(node);
    });
  }
  for (const call of callsTo(project, ["node:child_process", "child_process"], ["execFileSync", "execSync"])) add(call);
  // Locals, parameters and functions that hand the output on, until no more are found.
  const locals = new Set<MorphSymbol>();
  const functions = new Map<string, Set<Node>>();
  const returning = new Set<Node>();
  const handed = new Set<Node>();
  /** Takes `name`, a local or a parameter, as holding output: each use of it in `scope` is output too. */
  const track = (name: Node, scope: Node) => {
    const symbol = name.getSymbol();
    if (!Node.isIdentifier(name) || !symbol || locals.has(symbol)) return false;
    locals.add(symbol);
    for (const reference of scope.getDescendantsOfKind(ts.SyntaxKind.Identifier)) {
      if (reference !== name && reference.getText() === name.getText() && isReference(reference) && reference.getSymbol() === symbol) add(reference);
    }
    return true;
  };
  for (let grew = true; grew;) {
    grew = false;
    const isOutput = (node: Node | undefined) => node !== undefined && outputs.has(unwrapped(node));
    for (const file of project.getSourceFiles()) {
      for (const declaration of file.getDescendantsOfKind(ts.SyntaxKind.VariableDeclaration)) {
        if (isOutput(declaration.getInitializer()) && track(declaration.getNameNode(), file)) grew = true;
      }
      for (const body of [...file.getDescendantsOfKind(ts.SyntaxKind.ReturnStatement).map(statement => statement.getExpression()), ...file.getDescendantsOfKind(ts.SyntaxKind.ArrowFunction).map(arrow => arrow.getBody())]) {
        if (!isOutput(body)) continue;
        const declared = body!.getFirstAncestor(ancestor => Node.isFunctionDeclaration(ancestor) || Node.isMethodDeclaration(ancestor) || Node.isArrowFunction(ancestor) || Node.isFunctionExpression(ancestor));
        const holder = declared && (Node.isArrowFunction(declared) || Node.isFunctionExpression(declared)) ? declared.getParent() : declared;
        const name = holder && (Node.isFunctionDeclaration(holder) || Node.isMethodDeclaration(holder) || Node.isVariableDeclaration(holder)) ? holder.getName() : undefined;
        if (!name || !holder) continue;
        if (returning.has(holder)) continue;
        returning.add(holder);
        functions.set(name, (functions.get(name) ?? new Set()).add(holder));
        grew = true;
      }
    }
    // Output handed to a shipped function that isn't a reader: the parameter it arrives as holds output there.
    for (const output of [...outputs]) {
      const use = wrapped(output);
      if (handed.has(use)) continue;
      handed.add(use);
      const call = use.getParent();
      if (!Node.isCallExpression(call) || !call.getArguments().includes(use)) continue;
      const declaration = calledDeclaration(call);
      const target = Node.isVariableDeclaration(declaration) ? declaration.getInitializer() : declaration;
      if (!target || inReaders(target) || !(Node.isFunctionDeclaration(target) || Node.isMethodDeclaration(target) || Node.isArrowFunction(target) || Node.isFunctionExpression(target))) continue;
      const parameter = target.getParameters()[call.getArguments().indexOf(use)];
      if (parameter && !parameter.isRestParameter() && track(parameter.getNameNode(), target)) grew = true;
    }
    for (const file of project.getSourceFiles()) {
      for (const call of file.getDescendantsOfKind(ts.SyntaxKind.CallExpression)) {
        if (outputs.has(call)) continue;
        const callee = call.getExpression();
        const name = Node.isIdentifier(callee) ? callee.getText() : Node.isPropertyAccessExpression(callee) ? callee.getName() : undefined;
        // A function is matched by what its name resolves to, so a renamed import (`import { git as run }`) is followed too.
        const imported = Node.isIdentifier(callee) && (callee.getSymbol()?.getDeclarations() ?? []).some(declaration => Node.isImportSpecifier(declaration) || Node.isImportClause(declaration));
        if ((name === undefined || !functions.has(name)) && !imported) continue;
        if ((resolved(callee)?.getDeclarations() ?? []).some(declaration => returning.has(declaration))) {
          add(call);
          grew = true;
        }
      }
    }
  }
  return outputs;
}

/** Whether an identifier is a use of a local, not a name being declared, a property's name, or an object key. */
function isReference(node: Node): boolean {
  const parent = node.getParent();
  if (!parent) return false;
  if (Node.isPropertyAccessExpression(parent) && parent.getNameNode() === node) return false;
  if ((Node.isPropertyAssignment(parent) || Node.isShorthandPropertyAssignment(parent) || Node.isBindingElement(parent) || Node.isVariableDeclaration(parent)
    || Node.isParameterDeclaration(parent) || Node.isPropertySignature(parent) || Node.isPropertyDeclaration(parent)) && parent.getNameNode() === node) return false;
  return (resolved(node)?.getDeclarations() ?? []).some(declaration => Node.isVariableDeclaration(declaration) || Node.isBindingElement(declaration) || Node.isParameterDeclaration(declaration));
}

/** The string methods that read what text says: each one, called on a tool's output, parses it. A cut by position (`slice`) reads nothing. */
const parses = new Set(["split", "match", "matchAll", "search", "replace", "replaceAll", "includes", "startsWith", "endsWith", "indexOf", "lastIndexOf",
  "toLowerCase", "toUpperCase", "toLocaleLowerCase", "toLocaleUpperCase", "localeCompare", "normalize"]);

/** The function a call runs, when the shipped sources declare it. */
const calledDeclaration = (call: Node) => Node.isCallExpression(call) ? (resolved(call.getExpression())?.getDeclarations() ?? []).find(isShipped) : undefined;

/**
 * How an output, as its wrapped expression `use`, is read outside the readers: a string method that parses it, a regular
 * expression run on it, or `JSON.parse`. Undefined when it's only shown, cut, compared whole, stored, returned or handed
 * on; output handed to a function is followed into it.
 */
function parsedAt(use: Node): { at: Node; how: string } | undefined {
  const parent = use.getParent();
  if (Node.isPropertyAccessExpression(parent) && parent.getExpression() === use && parses.has(parent.getName()) && Node.isCallExpression(parent.getParent())) return { at: parent.getParent()!, how: `.${parent.getName()}() on a tool's output` };
  if (Node.isCallExpression(parent) && parent.getArguments().includes(use)) {
    const callee = parent.getExpression();
    if (callee.getText() === "JSON.parse") return { at: parent, how: "JSON.parse of a tool's output" };
    if (Node.isPropertyAccessExpression(callee) && ["exec", "test"].includes(callee.getName()) && callee.getExpression().getType().getText() === "RegExp") return { at: parent, how: `a regular expression's .${callee.getName()}() on a tool's output` };
  }
  return undefined;
}

/** TR-1: a tool's output is read only by a reader. */
const toolOutputReadOnlyByReaders: GuardRule = {
  id: "TR-1",
  why: "a tool's output is read only by a reader under src/readers/, which reads it whole and returns each line it can't read",
  fix: "move the reading into a reader under src/readers/ that returns { records, unread }, and have the caller refuse on any unread line",
  find: project => {
    const found: Hit[] = [];
    const seen = new Set<Node>();
    for (const output of toolOutputs(project)) {
      const use = wrapped(output);
      if (seen.has(use) || inReaders(use)) continue;
      seen.add(use);
      const parsed = parsedAt(use);
      if (parsed) found.push(hit(parsed.at, parsed.how));
    }
    return found;
  },
};

/** The text that runs a tool with no locale of the user's: its environment sets LC_ALL to C. */
const cLocale = /\bLC_ALL\s*:\s*["'`]C["'`]/;

/**
 * Where an output a reader is handed came from: the code that ran the tool, as far as one step back can tell it. For
 * `listed.stdout`, the value `listed` was set from, and each local function that value calls.
 */
function ranBy(output: Node): Node[] {
  const inner = unwrapped(output);
  const source = Node.isPropertyAccessExpression(inner) ? unwrapped(inner.getExpression()) : inner;
  const declarations = Node.isCallExpression(source) ? [source] : (resolved(source)?.getDeclarations() ?? []);
  const ran: Node[] = [];
  for (const declaration of declarations) {
    const value = Node.isVariableDeclaration(declaration) ? declaration.getInitializer()
      : Node.isBindingElement(declaration) ? declaration.getFirstAncestorByKind(ts.SyntaxKind.VariableDeclaration)?.getInitializer()
      : declaration;
    if (!value) continue;
    ran.push(value);
    for (const call of [value, ...value.getDescendantsOfKind(ts.SyntaxKind.CallExpression)]) {
      const called = calledDeclaration(call);
      if (called && called.getSourceFile() === value.getSourceFile()) ran.push(called);
    }
  }
  return ran;
}

/** The functions the readers export. */
function readerCalls(project: Project): Node[] {
  const calls: Node[] = [];
  for (const file of project.getSourceFiles()) {
    if (inReaders(file)) continue;
    for (const call of file.getDescendantsOfKind(ts.SyntaxKind.CallExpression)) {
      const declaration = calledDeclaration(call);
      if (declaration && inReaders(declaration)) calls.push(call);
    }
  }
  return calls;
}

/** TR-3: a reader reads a tool's output as the tool prints it in the C locale, and nothing shipped compares or folds text by a locale. */
const readByNoLocale: GuardRule = {
  id: "TR-3",
  why: "a reader reads what a tool prints with LC_ALL=C, and no shipped code orders or folds text by the user's locale",
  fix: "run the tool with { ...process.env, LC_ALL: \"C\" } where the reader's caller starts it; compare text by its code units (a < b), never with localeCompare, toLocaleLowerCase, toLocaleUpperCase or Intl.Collator",
  find: project => {
    const found: Hit[] = [];
    const outputs = toolOutputs(project);
    for (const call of readerCalls(project)) {
      if (!Node.isCallExpression(call)) continue;
      for (const argument of call.getArguments()) {
        if (!outputs.has(unwrapped(argument))) continue;
        if (!ranBy(argument).some(ran => cLocale.test(ran.getText()))) found.push(hit(call, `${argument.getText()} isn't shown to come from a tool run with LC_ALL=C`));
      }
    }
    for (const file of project.getSourceFiles()) {
      file.forEachDescendant(node => {
        const callee = Node.isCallExpression(node) ? node.getExpression() : undefined;
        if (Node.isPropertyAccessExpression(callee) && ["localeCompare", "toLocaleLowerCase", "toLocaleUpperCase"].includes(callee.getName())
          && callee.getExpression().getType().isString()) found.push(hit(node, "orders or folds text by the user's locale"));
        else if ((Node.isNewExpression(node) || Node.isCallExpression(node)) && /^(?:globalThis\.)?Intl\.Collator$/.test(node.getExpression().getText())) found.push(hit(node, "orders text by a locale"));
      });
    }
    return found;
  },
};

guardRule(toolOutputReadOnlyByReaders, new URL("./tool-output-readers.allow.json", import.meta.url));
guardRule(readByNoLocale, new URL("./tool-output-readers.allow.json", import.meta.url));

const reader = "export type Read = { records: string[]; unread: string[] };\nexport function readLines(text: string): Read { return { records: text.split(\"\\n\"), unread: [] }; }\n";

test("TR-1 finds a tool's output parsed outside the readers, through a local, a destructured stdout, execFileSync, a wrapper however it's imported, and a function it's handed to, and nothing a reader reads or only shows", () => {
  plantedViolation(toolOutputReadOnlyByReaders, {
    "src/readers/lines.ts": reader,
    "src/backend.ts": [
      "import { execFileSync } from \"node:child_process\";",
      "declare function runSync(argv: string[]): { status: number; stdout: string };",
      "import { readLines } from \"./readers/lines.ts\";",
      "declare function run(argv: string[]): Promise<{ code: number; stdout: string; stderr: string }>;",
      "const fields = (text: string) => text.split(\":\");", // 6, where the output handed to it is read
      "const tail = (text: string) => text.slice(-10);",
      "export function direct() { return runSync([\"nm\", \"-P\"]).stdout.trim().split(\"\\n\"); }", // 1
      "export async function local() { const ran = await run([\"git\"]); const text = ran.stdout.trim(); return /x/.test(text); }", // 2
      "export async function destructured() { const { stdout } = await run([\"lsc\"]); return JSON.parse(stdout); }", // 3
      "export function synchronous() { return execFileSync(\"git\", [\"ls-files\"], { encoding: \"utf8\" }).includes(\"a\"); }", // 4
      "async function git(argv: string[]) { const ran = await run([\"git\", ...argv]); return ran.stdout.trim(); }",
      "export async function wrapper() { return (await git([\"status\"])).split(\"\\0\"); }", // 5
      "export async function handed() { const ran = await run([\"pal\"]); return fields(ran.stderr); }",
      "export async function cut() { const ran = await run([\"pal\"]); return `pal says: ${tail(ran.stderr)}`; }",
      "export async function reads() { const ran = await run([\"nm\"]); return readLines(ran.stdout); }",
      "export async function shown() { const ran = await run([\"cc\"]); return `cc says: ${ran.stderr.trim()}`; }",
      "export async function whole() { const ran = await run([\"git\"]); return ran.stdout.trim() === \"\" ? [] : [ran.code]; }",
      "export function stream() { return process.stdout.write(\"x\".split(\"\").join(\"\")); }",
      "export async function listed() { const ran = await run([\"git\", \"ls-files\"]); return ran.stdout; }",
    ].join("\n"),
    "src/caller.ts": [
      "import { listed as files } from \"./backend.ts\";",
      "export async function renamed() { return (await files()).split(\"\\0\"); }", // 7
    ].join("\n"),
  }, 7);
});

test("TR-3 finds a reader handed output from a tool run without LC_ALL=C, and a locale's ordering or case folding anywhere", () => {
  plantedViolation(readByNoLocale, {
    "src/readers/lines.ts": reader,
    "src/backend.ts": [
      "import { readLines } from \"./readers/lines.ts\";",
      "declare function run(argv: string[], env?: Record<string, string | undefined>): Promise<{ code: number; stdout: string }>;",
      "export async function plain() { const ran = await run([\"nm\"]); return readLines(ran.stdout); }", // 1
      "export async function inC() { const ran = await run([\"nm\"], { ...process.env, LC_ALL: \"C\" }); return readLines(ran.stdout); }",
      "const listing = (path: string) => run([\"nm\", path], { ...process.env, LC_ALL: \"C\" });",
      "export async function helped() { const listed = await listing(\"a.o\"); return readLines(listed.stdout); }",
      "export function sorted(names: string[]) { return names.sort((a, b) => a.localeCompare(b)); }", // 2
      "export const lower = (name: string) => name.toLocaleLowerCase();", // 3
      "export const collator = new Intl.Collator(\"en\");", // 4
      "export function ordered(names: string[]) { return names.sort((a, b) => a < b ? -1 : a > b ? 1 : 0); }",
    ].join("\n"),
  }, 4);
});
