import assert from "node:assert/strict";
import { test } from "node:test";

import { Node, ts } from "ts-morph";

import { declaredInTypeScriptLibrary } from "../../src/backends/lemmascript/typescript-library.mjs";
import { guardRule, hit, plantedViolation, type GuardRule } from "./support/guard.ts";

type Project = ReturnType<Node["getProject"]>;

/** The globals with no declaration of their own: TypeScript knows them by name. */
const undeclared = ["globalThis", "undefined", "NaN", "Infinity"];

/** Whether TypeScript node `declaration` is declared by the standard library (`lib.*.d.ts`), by where its file is (TL-1). */
const standard = (_project: Project, declaration: ts.Node) => declaredInTypeScriptLibrary(declaration);

/**
 * Whether identifier `name` is a global the runtime defines: one that only the standard library's declarations declare,
 * or, with `declarationFiles`, any declaration file (Node's `process`, `require` and `global` too). A local that only
 * shares the name is never one, and a destructuring's shorthand (`({ Math } = …)`) names the value it writes.
 */
function global(name: Node, declarationFiles: boolean): boolean {
  if (!Node.isIdentifier(name)) return false;
  const checker = name.getProject().getTypeChecker().compilerObject;
  const parent = name.getParent();
  const symbol = parent && Node.isShorthandPropertyAssignment(parent) && parent.getNameNode() === name
    ? checker.getShorthandAssignmentValueSymbol(parent.compilerNode) : checker.getSymbolAtLocation(name.compilerNode);
  if (symbol === undefined) return false;
  const declarations = symbol.declarations ?? [];
  if (declarations.length === 0) return undeclared.includes(name.getText());
  return declarations.every(declaration => standard(name.getProject(), declaration) || (declarationFiles && declaration.getSourceFile().isDeclarationFile));
}

/** `node` without the parentheses, casts and non-null assertions around its value. */
function unwrapped(node: Node): Node {
  let at = node;
  while (Node.isParenthesizedExpression(at) || Node.isAsExpression(at) || Node.isTypeAssertion(at) || Node.isNonNullExpression(at) || Node.isSatisfiesExpression(at)) at = at.getExpression();
  return at;
}

/** The name a member chain starts from: `Array` for `Array.prototype.at`, `Math` for `(Math as any)["floor"]`. */
function root(node: Node): Node {
  let at = unwrapped(node);
  while (Node.isPropertyAccessExpression(at) || Node.isElementAccessExpression(at)) at = unwrapped(at.getExpression());
  return at;
}

/** Whether member chain `node` starts from a built-in: a standard-library global, or Node's `global`, which is the global object. */
const builtinMember = (node: Node) => {
  const start = root(node);
  return start !== unwrapped(node) && (global(start, false) || (Node.isIdentifier(start) && start.getText() === "global" && global(start, true)));
};

const assignments = new Set([ts.SyntaxKind.EqualsToken, ...Array.from({ length: ts.SyntaxKind.LastCompoundAssignment - ts.SyntaxKind.FirstCompoundAssignment + 1 }, (_, index) => ts.SyntaxKind.FirstCompoundAssignment + index)]);

/** What a write to `target` writes: `target` itself, or each place a destructuring assignment's pattern writes. */
function places(target: Node): Node[] {
  const at = unwrapped(target);
  if (Node.isArrayLiteralExpression(at)) return at.getElements().flatMap(element => places(Node.isSpreadElement(element) ? element.getExpression() : element));
  if (Node.isObjectLiteralExpression(at)) {
    return at.getProperties().flatMap(property => {
      if (Node.isPropertyAssignment(property)) return places(property.getInitializerOrThrow());
      if (Node.isShorthandPropertyAssignment(property)) return [property.getNameNode()];
      if (Node.isSpreadAssignment(property)) return places(property.getExpression());
      return [];
    });
  }
  if (Node.isBinaryExpression(at) && at.getOperatorToken().getKind() === ts.SyntaxKind.EqualsToken) return places(at.getLeft());
  return [at];
}

/** The places `node` writes: an assignment's target (compound ones and destructurings too), `++`, `--`, `delete`, or a for-of or for-in head. */
function written(node: Node): Node[] {
  if (Node.isBinaryExpression(node) && assignments.has(node.getOperatorToken().getKind())) return places(node.getLeft());
  if ((Node.isPrefixUnaryExpression(node) || Node.isPostfixUnaryExpression(node)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.getOperatorToken())) return places(node.getOperand());
  if (Node.isDeleteExpression(node)) return places(node.getExpression());
  if ((Node.isForOfStatement(node) || Node.isForInStatement(node)) && !Node.isVariableDeclarationList(node.getInitializer())) return places(node.getInitializer());
  return [];
}

/** The standard library's functions that define, write or delete a member of their first argument, or set its prototype. */
const writers = new Map([["ObjectConstructor", ["defineProperty", "defineProperties", "assign", "setPrototypeOf"]], ["Reflect", ["set", "defineProperty", "deleteProperty", "setPrototypeOf"]]]);

/** Whether TypeScript declaration `declaration` is one of `writers`: `defineProperty` of `ObjectConstructor`, `set` of the namespace `Reflect`, and so on. */
function writer(project: Project, declaration: ts.Node | undefined): boolean {
  if (declaration === undefined || !standard(project, declaration) || !(ts.isMethodSignature(declaration) || ts.isFunctionDeclaration(declaration)) || !declaration.name) return false;
  const owner = ts.isModuleBlock(declaration.parent) ? declaration.parent.parent : declaration.parent;
  const name = (ts.isInterfaceDeclaration(owner) || ts.isModuleDeclaration(owner)) ? owner.name.getText() : undefined;
  return name !== undefined && (writers.get(name) ?? []).includes(declaration.name.getText());
}

/**
 * Whether call `node` calls one of `writers`, by whatever name or notation reaches it: `Object.defineProperty(…)`,
 * `Object["defineProperty"](…)`, `globalThis.Reflect.set(…)`, or a name it was destructured or copied to. The type
 * checker resolves the function the call runs, whatever its spelling.
 */
const writerCall = (node: Node) => Node.isCallExpression(node) && writer(node.getProject(), node.getProject().getTypeChecker().compilerObject.getResolvedSignature(node.compilerNode)?.declaration);

/**
 * Whether expression `node` takes one of `writers` as a value without calling it there (`Object.defineProperty.call`,
 * `Reflect.apply(Reflect.set, …)`, `const set = Reflect.set`): a call made through it later can't be read.
 */
function writerTaken(node: Node): boolean {
  if (!(Node.isPropertyAccessExpression(node) || Node.isElementAccessExpression(node) || Node.isIdentifier(node))) return false;
  const parent = node.getParent();
  if (Node.isIdentifier(node) && (parent === undefined || (Node.isPropertyAccessExpression(parent) && parent.getNameNode() === node) || ((Node.isBindingElement(parent) || Node.isVariableDeclaration(parent)) && parent.getNameNode() === node))) return false;
  let outer: Node = node;
  for (let at = outer.getParent(); at && (Node.isParenthesizedExpression(at) || Node.isAsExpression(at) || Node.isNonNullExpression(at) || Node.isSatisfiesExpression(at)); at = at.getParent()) outer = at;
  const call = outer.getParent();
  if (call && Node.isCallExpression(call) && call.getExpression() === outer) return false;
  const project = node.getProject();
  const checker = project.getTypeChecker().compilerObject;
  return checker.getTypeAtLocation(node.compilerNode).getCallSignatures().some(signature => writer(project, signature.declaration));
}

/**
 * Whether `text`, run as code, takes hold of the global object: it uses `this` anywhere but inside a class, which in a
 * sloppy-mode function called with no receiver is the global object (`return this`, `return (0, this)`,
 * `(() => this)()`, `const self = this`). TypeScript's parser reads the text as a function's body, so strings,
 * templates, regular expressions, comments and every line terminator read as JavaScript reads them; text that doesn't
 * parse can't run, so prose ("the tool may return this value") is never a hit, and neither is text that is one inert
 * expression, which hands nothing on (a name such as `"this"` or `"module-this"`). `this` can't be spelled with an
 * escape, so text without the word is skipped unparsed.
 */
function usesThis(text: string): boolean {
  if (!/\bthis\b/.test(text)) return false;
  const body = ts.createSourceFile("text.js", `function text() {\n${text}\n}`, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JS);
  if (((body as unknown as { parseDiagnostics?: readonly ts.Diagnostic[] }).parseDiagnostics ?? []).length > 0) return false;
  const statements = (body.statements[0] as ts.FunctionDeclaration).body?.statements ?? [];
  if (statements.length === 1 && ts.isExpressionStatement(statements[0]!) && inert(statements[0].expression)) return false;
  let found = false;
  const visit = (node: ts.Node): void => {
    if (node.kind === ts.SyntaxKind.ThisKeyword) found = true;
    else if (!ts.isClassLike(node)) ts.forEachChild(node, visit);
  };
  visit(body);
  return found;
}

/**
 * Whether `expression` only computes a value from names, literals and `this` with operators, and hands nothing on: no
 * call, member access, assignment or function.
 */
function inert(expression: ts.Expression): boolean {
  if (ts.isIdentifier(expression) || ts.isLiteralExpression(expression) || [ts.SyntaxKind.ThisKeyword, ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(expression.kind)) return true;
  if (ts.isParenthesizedExpression(expression)) return inert(expression.expression);
  if (ts.isPrefixUnaryExpression(expression)) return ![ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(expression.operator) && inert(expression.operand);
  if (ts.isBinaryExpression(expression)) {
    const operator = expression.operatorToken.kind;
    return !(operator >= ts.SyntaxKind.FirstAssignment && operator <= ts.SyntaxKind.LastAssignment) && inert(expression.left) && inert(expression.right);
  }
  return false;
}

/**
 * The text string expression `node` builds from its literal parts: a string or template literal, a template, or a `+`
 * of such parts, a literal substitution or part read as its text (`` `return ${""}this` ``) and any other as ` 0 `, a
 * value that keeps the text around it parsing (`"if (" + c + ") return this;"`). Text whose code depends on a part's
 * run-time value can't be read; DC-1 keeps the sinks that would run it (eval, Function, node:vm) out of shipped code.
 * Undefined for any other node, and for a part of a larger `+` or template, which is read with the whole.
 */
function builtText(node: Node): string | undefined {
  const parent = node.getParent();
  if (parent && ((Node.isBinaryExpression(parent) && parent.getOperatorToken().getKind() === ts.SyntaxKind.PlusToken) || Node.isTemplateSpan(parent) || Node.isParenthesizedExpression(parent))) {
    if (literalText(parent) !== undefined || Node.isTemplateSpan(parent)) return undefined;
  }
  return literalText(node);
}

function literalText(node: Node): string | undefined {
  if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralText();
  if (Node.isTemplateExpression(node)) return node.getHead().getLiteralText() + node.getTemplateSpans().map(span => (literalText(span.getExpression()) ?? " 0 ") + span.getLiteral().getLiteralText()).join("");
  if (Node.isParenthesizedExpression(node)) return literalText(node.getExpression());
  if (Node.isBinaryExpression(node) && node.getOperatorToken().getKind() === ts.SyntaxKind.PlusToken) {
    const left = literalText(node.getLeft());
    const right = literalText(node.getRight());
    return left === undefined && right === undefined ? undefined : (left ?? " 0 ") + (right ?? " 0 ");
  }
  return undefined;
}

/**
 * BI-1: shipped code leaves the runtime's built-ins as they are, as ESLint's no-extend-native and no-global-assign
 * require. DC-1 already keeps out eval, the Function constructor and node:vm, as no-new-func does. LemmaScript's proofs
 * take the built-ins to be the standard ones, and the LemmaScript backend assumes that code outside a unit, which it
 * can't fully read, never replaces one (its ASSUMES line); this rule checks that assumption over pdd-kit's own code.
 */
const builtinsUnchanged: GuardRule = {
  id: "BI-1",
  why: "shipped code never changes a built-in: no write to a standard global's members or prototype, no assignment to a global, and no code text that uses this outside a class, which in sloppy mode is the global object",
  fix: "keep the change in a module of its own: wrap the built-in in a function, or pass a replacement in as a parameter",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendants().flatMap(node => {
    const found = written(node).flatMap(place => {
      if (Node.isIdentifier(place)) return global(place, true) ? [hit(node, `assigns the global ${place.getText()}`)] : [];
      return builtinMember(place) ? [hit(node, `writes a member of the built-in ${root(place).getText()}`)] : [];
    });
    if (Node.isCallExpression(node) && writerCall(node)) {
      const [target] = node.getArguments();
      if (target && (builtinMember(target) || global(unwrapped(target), true))) found.push(hit(node, `writes a member of the built-in ${root(target).getText()}`));
    }
    if (writerTaken(node)) found.push(hit(node, "takes a reflective writer without calling it, so its target can't be read"));
    const text = builtText(node);
    if (text !== undefined && usesThis(text)) found.push(hit(node, "code text that uses this, which in sloppy mode is the global object"));
    return found;
  })),
};

guardRule(builtinsUnchanged, new URL("./builtins-unchanged.allow.json", import.meta.url));

test("BI-1 finds writes to a built-in, assignments to a global, and code text returning this, and nothing that only shares a name", () => {
  const hits = plantedViolation(builtinsUnchanged, {
    "src/members.ts": [
      "Math.floor = Math.ceil;",
      "(Math as { max: unknown }).max += \"\";",
      "Object.prototype.toString = () => \"\";",
      "delete (JSON as { parse?: unknown }).parse;",
      "[Math.round] = [Math.trunc];",
      "globalThis.fetch = async () => new Response();",
      "global.setTimeout = global.setInterval;",
      "(Math as any)++;",
      "++(globalThis as any);",
      "({ Math } = { Math: {} as Math });",
      "",
    ].join("\n"),
    "src/reflective.ts": [
      "Object.defineProperty(Array.prototype, \"last\", { value: 1 });",
      "Reflect.set(globalThis, \"Math\", {});",
      "Object.assign(Math, { floor: Math.ceil });",
      "Object[\"defineProperty\"](Array.prototype, \"last\", { value: 1 });",
      "globalThis.Object.defineProperty(Math, \"floor\", { value: () => 0 });",
      "globalThis.Reflect.set(Math, \"floor\", () => 0);",
      "const { defineProperty } = Object;",
      "defineProperty(Math, \"floor\", { value: () => 0 });",
      "const set = Reflect.set;",
      "set(Math, \"floor\", () => 0);",
      "Object.defineProperty.call(null, Math, \"floor\", {});",
      "Object[\"setPrototypeOf\"](Math, {});",
      "",
    ].join("\n"),
    "src/globals.ts": "Math = {} as Math;\nundefined = 1 as never;\n",
    "src/text.ts": [
      "export const code = \"return this\";",
      "export const strict = `'use strict'; return this;`;",
      "export const commented = \"return this /* bypass */\";",
      "export const called = \"(function () { return this; })()\";",
      "export const parenthesized = \"return(this);\";",
      "export const interpolated = `return ${\"\"}this`;",
      "export const joined = \"return \" + \"this\";",
      "export const lineComments = \"return (\\n // /*\\n this // */\\n)\";",
      "export const urlInString = \"const u = \\\"http://a\\\"; return this;\";",
      "export const slashesInString = \"'//'; return this;\";",
      "export const commentInStrings = \"'/*'; return this; '*/';\";",
      "export const carriageReturn = \"return (// comment\\rthis)\";",
      "export const lineSeparator = \"return (// comment\\u2028this)\";",
      "export const templates = \"const a = `${1}`; return this; const b = `${2}`;\";",
      "export const regexQuote = \"const r = /\\\"/; return this; const s = \\\"x\\\";\";",
      "export const regexApostrophe = \"const r = /'/; return this; const s = 'x';\";",
      "export const regexSlashes = \"const r = /\\\\/\\\\//; return this;\";",
      "export function assembled(v: string, c: string): string[] {",
      "  return [\"const x = \" + v + \"; return this;\", \"if (\" + c + \") return this;\"];",
      "}",
      "export const comma = \"return (0, this);\";",
      "export const arrow = \"return (() => this)();\";",
      "export const conditional = \"return true ? this : 0;\";",
      "export const alias = \"const self = this; return self;\";",
      "",
    ].join("\n"),
    "types/node.d.ts": "declare var process: { env: Record<string, string | undefined>; exitCode?: number };\ndeclare var global: typeof globalThis;\n",
    "src/near-misses.ts": [
      "process.env.PDD_KIT_HOME = \"/tmp\";",
      "process.exitCode = 1;",
      "Object.assign(process.env, { HOME: \"/tmp\" });",
      "export function local(Math: { floor: number }, JSON: Record<string, number>): void {",
      "  Math.floor = 1;",
      "  JSON[\"parse\"] = 2;",
      "}",
      "const table: Record<string, number> = {};",
      "table.Math = 1;",
      "Object.defineProperty(table, \"x\", { value: 1 });",
      "Object.create(null).prototype = 1;",
      "export const read = Math.floor(1.5) + Array.prototype.length;",
      "export const sentence = \"the tool may return this value\";",
      "export const kinds = [\"this\", \"module-this\"];",
      "for (const name of Object.keys(table)) table[name] = 0;",
      "const constructor = { x(): number { return 1; } };",
      "export const called = constructor.x() + Object.assign({}, { a: 1 }).a;",
      "",
    ].join("\n"),
  }, 46);
  const at = (file: string, lines: number[]) => lines.map(line => `src/${file}:${line}`);
  assert.deepEqual(hits.map(found => `${found.file}:${found.line}`).sort(), [
    ...at("globals.ts", [1, 2]),
    ...at("members.ts", [1, 10, 2, 3, 4, 5, 6, 7, 8, 9]),
    ...at("reflective.ts", [1, 10, 11, 12, 2, 3, 4, 5, 6, 8, 9]),
    ...at("text.ts", [1, 10, 11, 12, 13, 14, 15, 16, 17, 19, 19, 2, 21, 22, 23, 24, 3, 4, 5, 6, 7, 8, 9]),
  ]);
});
