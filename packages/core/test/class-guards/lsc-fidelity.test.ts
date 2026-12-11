import assert from "node:assert/strict";
import { test } from "node:test";

import { Node, ts, type Project, type SourceFile, type BindingElement, type Identifier, type ParameterDeclaration, type Type, type VariableDeclaration } from "ts-morph";

import { guardRule, hit, plantedViolation, type GuardRule, type Hit } from "./support/guard.ts";

// The class: a LemmaScript proof that Node contradicts, since lsc translated the TypeScript to Lean that computes
// something else. The faithful subset (backends/lemmascript/faithful.mjs and faithful-subset.json) is the one door: a
// unit is LemmaScript's only when every node of its files is in the subset. These rules keep every way to admit a unit
// going through that door, and the door self-contained.

const lemmascript = "backends/lemmascript/";

/** The source file whose path ends with `suffix`, if the project holds it. */
const fileEnding = (project: Project, suffix: string): SourceFile | undefined => project.getSourceFiles().find(file => file.getFilePath().endsWith(suffix));

/** The functions that admit a LemmaScript unit or vouch for one, each by its file and how to find it there. */
const admitters: { file: string; name: string; find: (file: SourceFile) => Node | undefined }[] = [
  { file: `${lemmascript}support.ts`, name: "lemmascriptSupports", find: file => file.getFunction("lemmascriptSupports") },
  // report reads each file of a unit in reportFile, where the tool has one.
  { file: `${lemmascript}tools.ts`, name: "report", find: file => file.getFunction("reportFile") ?? file.getVariableDeclaration("report") },
  { file: `${lemmascript}trust.ts`, name: "lemmascriptTrust", find: file => file.getFunction("lemmascriptTrust") },
];

/** LF-1: supports(), report and the trust gate each run the faithful-subset check. */
const everyDoorChecks: GuardRule = {
  id: "LF-1",
  why: "every way pdd-kit admits or vouches for a LemmaScript unit (supports(), report, the trust gate) runs the faithful-subset check, so none can take a unit whose TypeScript lsc mistranslates",
  fix: "call faithfulProblemsIn and faithfulClauseProblemsIn (backends/lemmascript/faithful.ts) on each of the unit's files, and refuse on any problem they return",
  find: project => {
    const found: Hit[] = [];
    for (const admitter of admitters) {
      const file = fileEnding(project, admitter.file);
      const at = file && admitter.find(file);
      if (!at) continue;
      // The hit is the name, so it sits in the function it names.
      const name = (Node.isFunctionDeclaration(at) || Node.isVariableDeclaration(at)) ? at.getNameNode() : at;
      for (const check of ["faithfulProblemsIn", "faithfulClauseProblemsIn"]) {
        const calls = at.getDescendants().some(node => Node.isCallExpression(node) && node.getExpression().getText() === check);
        if (!calls && name) found.push(hit(name, `${admitter.name} never calls ${check}`));
      }
    }
    return found;
  },
};

/**
 * LF-2: the subset is decided in one place, by code that imports only typescript-library.mjs, the one test of what
 * TypeScript's own library is, which imports nothing itself.
 */
const oneDoor: GuardRule = {
  id: "LF-2",
  why: "the faithful subset is decided in one place: faithful.mjs, which imports only typescript-library.mjs, which imports nothing, run only through faithful.ts",
  fix: "call faithfulProblemsIn from faithful.ts instead of faithful.mjs's faithfulProblems, and keep faithful.mjs's only import typescript-library.mjs, and typescript-library.mjs free of imports",
  find: project => {
    const found: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      const path = file.getFilePath();
      const closed = path.endsWith(`${lemmascript}faithful.mjs`) || path.endsWith(`${lemmascript}typescript-library.mjs`);
      if (closed) {
        const name = path.slice(path.lastIndexOf("/") + 1);
        for (const declaration of file.getImportDeclarations()) {
          if (name === "faithful.mjs" && declaration.getModuleSpecifierValue() === "./typescript-library.mjs") continue;
          found.push(hit(declaration, `${name} imports a module`));
        }
        for (const call of file.getDescendants().filter(node => Node.isCallExpression(node) && ["require", "import"].includes(node.getExpression().getText()))) found.push(hit(call, `${name} loads a module`));
        continue;
      }
      if (path.endsWith(`${lemmascript}faithful.ts`)) continue;
      for (const declaration of file.getImportDeclarations()) {
        if (/(?:^|\/)faithful\.mjs$/.test(declaration.getModuleSpecifierValue()) && !declaration.isTypeOnly()) found.push(hit(declaration, "imports faithful.mjs, not faithful.ts"));
      }
    }
    return found;
  },
};

/** A proved LemmaScript unit: a shipped file with a `//@` contract, not a SPOT file. */
const isUnit = (file: SourceFile) => /^\s*\/\/@ (?:requires|ensures|contract)\b/m.test(file.getFullText()) && !/\.test\.[cm]?ts$/.test(file.getFilePath());

/** The checks that keep a number inside the domain: a safe integer, or an integer between two bounds. */
const isCheck = (node: Node, text: string, name: string) => Node.isCallExpression(node) && node.getExpression().getText() === `Number.${name}` && node.getArguments()[0]?.getText() === text;

/** The conditions `condition` asserts when it is `truth`, as nodes: a conjunct when true, a disjunct's negation when false. */
function asserted(condition: Node, truth: boolean): { node: Node; truth: boolean }[] {
  let at = condition;
  while (Node.isParenthesizedExpression(at)) at = at.getExpression();
  if (Node.isPrefixUnaryExpression(at) && at.getOperatorToken() === ts.SyntaxKind.ExclamationToken) return asserted(at.getOperand(), !truth);
  if (Node.isBinaryExpression(at)) {
    const op = at.getOperatorToken().getKind();
    if (op === ts.SyntaxKind.AmpersandAmpersandToken && truth) return [...asserted(at.getLeft(), true), ...asserted(at.getRight(), true)];
    if (op === ts.SyntaxKind.BarBarToken && !truth) return [...asserted(at.getLeft(), false), ...asserted(at.getRight(), false)];
  }
  return [{ node: at, truth }];
}

/** Whether a number check of `text` holds where `node` runs: a condition around it, or an early exit before it. */
function checked(node: Node, text: string): boolean {
  const facts: { node: Node; truth: boolean }[] = [];
  for (let child: Node = node, parent = node.getParent(); parent; child = parent, parent = parent.getParent()) {
    const add = (condition: Node, truth: boolean) => facts.push(...asserted(condition, truth));
    if (Node.isIfStatement(parent) && child !== parent.getExpression()) add(parent.getExpression(), child === parent.getThenStatement());
    else if (Node.isConditionalExpression(parent) && child !== parent.getCondition()) add(parent.getCondition(), child === parent.getWhenTrue());
    else if (Node.isBinaryExpression(parent) && child === parent.getRight() && parent.getOperatorToken().getKind() === ts.SyntaxKind.AmpersandAmpersandToken) add(parent.getLeft(), true);
    else if (Node.isBinaryExpression(parent) && child === parent.getRight() && parent.getOperatorToken().getKind() === ts.SyntaxKind.BarBarToken) add(parent.getLeft(), false);
    else if (Node.isBlock(parent) || Node.isSourceFile(parent)) {
      for (const statement of parent.getStatements()) {
        if (statement === child) break;
        if (Node.isIfStatement(statement) && !statement.getElseStatement()) {
          const then = statement.getThenStatement();
          const last = Node.isBlock(then) ? then.getStatements().at(-1) : then;
          if (last && (Node.isReturnStatement(last) || Node.isThrowStatement(last))) add(statement.getExpression(), false);
        }
      }
    }
    if (Node.isFunctionDeclaration(parent) || Node.isArrowFunction(parent) || Node.isFunctionExpression(parent) || Node.isMethodDeclaration(parent)) break;
  }
  if (facts.some(fact => fact.truth && isCheck(fact.node, text, "isSafeInteger"))) return true;
  // An integer between two number literals within ±(2^53 - 1): `x <= 100` holding, or `x > 100` failing, bounds it above.
  const upper = [ts.SyntaxKind.LessThanToken, ts.SyntaxKind.LessThanEqualsToken];
  const lower = [ts.SyntaxKind.GreaterThanToken, ts.SyntaxKind.GreaterThanEqualsToken];
  const bounded = (above: boolean) => facts.some(({ node: fact, truth }) => Node.isBinaryExpression(fact) && (truth === above ? upper : lower).includes(fact.getOperatorToken().getKind())
    && fact.getLeft().getText() === text && literalWithin(fact.getRight(), Number.MAX_SAFE_INTEGER));
  return facts.some(fact => fact.truth && isCheck(fact.node, text, "isInteger")) && bounded(true) && bounded(false);
}

/**
 * A Node string or array holds fewer than 2^32 elements, so a length or a position in one is smaller than this, and so is
 * any integer literal a position is moved by: a sum of a few of them is a safe integer.
 */
const smallBound = 2 ** 32;

/** `node` with what changes no value peeled off: parentheses, `!`, `as` and `satisfies`. */
function bare(node: Node): Node {
  let at = node;
  while (Node.isParenthesizedExpression(at) || Node.isNonNullExpression(at) || Node.isAsExpression(at) || Node.isSatisfiesExpression(at)) at = at.getExpression();
  return at;
}

/** Whether `type` is a string or an array, a tuple or a union of them included. */
function sequence(type: Type): boolean {
  if (type.isUnion()) return type.getUnionTypes().every(sequence);
  return type.isString() || type.isStringLiteral() || type.isArray() || type.isReadonlyArray() || type.isTuple();
}

/** Whether `type` is a number, a number literal, or a union with one. */
const numeric = (type: Type) => type.isNumber() || type.isNumberLiteral() || (type.isUnion() && type.getUnionTypes().some(member => member.isNumber() || member.isNumberLiteral()));

/** The name of the type of `node`'s value, as its declaration names it (`RegExpExecArray`, `Set`), null and undefined aside. */
const typeName = (node: Node) => {
  const type = node.getType();
  const named = type.isUnion() ? type.getUnionTypes().filter(member => !member.isNull() && !member.isUndefined()) : [type];
  const names = new Set(named.map(member => member.getSymbol()?.getName()));
  return names.size === 1 ? [...names][0] : undefined;
};

/** The methods of a string or an array that give a position in it, or -1. */
const positionMethods = new Set(["indexOf", "lastIndexOf", "search", "findIndex", "findLastIndex"]);

/** Whether `node` is an integer literal of at most `bound` in size. */
// The literal's value as TypeScript reads it: `Number(text)` is NaN for `8_000`, whose `_` is a numeric separator.
const literalWithin = (node: Node, bound: number) => Node.isNumericLiteral(node) && Number.isSafeInteger(node.getLiteralValue()) && Math.abs(node.getLiteralValue()) <= bound;

/**
 * Whether `node` is a step of a counter: an integer literal from -2 to 2, or a choice of two. A counter that moves by at
 * most 2 a step needs more than 2^51 steps to leave the safe integers, more than any run takes.
 */
function isStep(node: Node): boolean {
  let at = bare(node);
  if (Node.isPrefixUnaryExpression(at) && at.getOperatorToken() === ts.SyntaxKind.MinusToken) at = bare(at.getOperand());
  if (Node.isConditionalExpression(at)) return isStep(at.getWhenTrue()) && isStep(at.getWhenFalse());
  return literalWithin(at, 2);
}

/**
 * How sure a number is to be in the domain, by how it is made. `small`: a length or a position in a string or an array,
 * or an integer literal of at most 2^32, so a sum of a few is a safe integer. `safe`: a safe integer.
 */
type Level = "small" | "safe";

/**
 * The domain check for a project whose proved units are `units` (their files' paths): whether a number is in the domain
 * by how it is made, following the variables and the file's own functions' parameters it comes through.
 */
function domainCheck(units: ReadonlySet<string>): (node: Node) => boolean {
  /** The names being decided further up, at each level: one met again isn't taken as in the domain, except as its own step. */
  const path = new Set<string>();
  const key = (node: Node, level: Level) => `${level}\u0000${node.getSourceFile().getFilePath()}\u0000${node.getPos()}`;

  /** Whether every write to the name `name` declares, past its declaration, keeps it at `level`: a step, at `small`, too. */
  const writesKeep = (name: Identifier, level: Level): boolean => {
    const symbol = name.getSymbol();
    const isSelf = (node: Node) => Node.isIdentifier(bare(node)) && bare(node).getSymbol() === symbol;
    for (const reference of name.findReferences().flatMap(found => found.getReferences())) {
      const at = reference.getNode();
      if (!reference.isWriteAccess() || at === name) continue;
      const parent = at.getParent();
      const step = level === "small";
      if ((Node.isPrefixUnaryExpression(parent) || Node.isPostfixUnaryExpression(parent)) && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(parent.getOperatorToken())) {
        if (step) continue;
        return false;
      }
      if (!Node.isBinaryExpression(parent) || parent.getLeft() !== at) return false;
      const operator = parent.getOperatorToken().getKind();
      const value = parent.getRight();
      if (step && [ts.SyntaxKind.PlusEqualsToken, ts.SyntaxKind.MinusEqualsToken].includes(operator) && isStep(value)) continue;
      if (operator !== ts.SyntaxKind.EqualsToken) return false;
      // `x = x + 1`, `x = 1 + x` and `x = x - 1` step it.
      const sum = bare(value);
      if (step && Node.isBinaryExpression(sum) && [ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken].includes(sum.getOperatorToken().getKind())
        && ((isSelf(sum.getLeft()) && isStep(sum.getRight())) || (sum.getOperatorToken().getKind() === ts.SyntaxKind.PlusToken && isStep(sum.getLeft()) && isSelf(sum.getRight())))) continue;
      if (!holds(value, level)) return false;
    }
    return true;
  };

  /** Whether the variable `declaration` declares only ever holds numbers at `level`: its first value, and every write to it in its file (an import can't write it). */
  const variableHolds = (declaration: VariableDeclaration, level: Level): boolean => {
    const name = declaration.getNameNode();
    const initializer = declaration.getInitializer();
    if (!Node.isIdentifier(name) || !initializer || !holds(initializer, level)) return false;
    const list = declaration.getParent();
    return (Node.isVariableDeclarationList(list) && list.getDeclarationKind() === "const") || writesKeep(name, level);
  };

  /**
   * Whether the parameter `parameter` only ever holds numbers at `level`: its function is its file's own, not exported,
   * only ever called by name, each call handing it one (or leaving it to a default that is one), and every write to it
   * keeps it there.
   */
  const parameterHolds = (parameter: ParameterDeclaration, level: Level): boolean => {
    const name = parameter.getNameNode();
    const fn = parameter.getParent();
    if (!Node.isIdentifier(name) || parameter.isRestParameter()) return false;
    let fnName: Node | undefined;
    let index = -1;
    if (Node.isFunctionDeclaration(fn) && !fn.isExported() && !fn.isDefaultExport()) {
      fnName = fn.getNameNode();
      index = fn.getParameters().indexOf(parameter);
    } else if ((Node.isArrowFunction(fn) || Node.isFunctionExpression(fn)) && Node.isVariableDeclaration(fn.getParent())) {
      const variable = fn.getParentOrThrow() as VariableDeclaration;
      const list = variable.getParent();
      if (Node.isVariableDeclarationList(list) && list.getDeclarationKind() === "const" && !variable.getVariableStatement()?.isExported()) fnName = variable.getNameNode();
      index = fn.getParameters().indexOf(parameter);
    }
    if (!fnName || !Node.isIdentifier(fnName) || index < 0) return false;
    const initializer = parameter.getInitializer();
    for (const reference of fnName.findReferences().flatMap(found => found.getReferences())) {
      const at = reference.getNode();
      if (at === fnName) continue;
      const call = at.getParent();
      if (!Node.isCallExpression(call) || call.getExpression() !== at) return false;
      const argument = call.getArguments()[index];
      if (argument === undefined ? !initializer || !holds(initializer, level) : Node.isSpreadElement(argument) || !holds(argument, level)) return false;
    }
    return writesKeep(name, level);
  };

  /** Whether `element` is the index of `for (const [i, x] of xs.entries())`, xs a string or an array, never written. */
  const entryIndex = (element: BindingElement): boolean => {
    const pattern = element.getParent();
    const declaration = pattern.getParent();
    const loop = declaration?.getParent()?.getParent();
    if (!Node.isArrayBindingPattern(pattern) || pattern.getElements()[0] !== element || !Node.isVariableDeclaration(declaration) || !Node.isForOfStatement(loop)) return false;
    const list = declaration.getParent();
    const iterated = bare(loop.getExpression());
    const method = Node.isCallExpression(iterated) && iterated.getArguments().length === 0 ? iterated.getExpression() : undefined;
    return Node.isVariableDeclarationList(list) && list.getDeclarationKind() === "const" && Node.isPropertyAccessExpression(method) && method.getName() === "entries" && sequence(method.getExpression().getType());
  };

  /** Whether the number `node` is at `level` by how it is made. */
  const holds = (node: Node, level: Level): boolean => {
    let at = bare(node);
    if (Node.isPrefixUnaryExpression(at) && at.getOperatorToken() === ts.SyntaxKind.MinusToken) at = bare(at.getOperand());
    if (literalWithin(at, level === "small" ? smallBound : Number.MAX_SAFE_INTEGER)) return true;
    if (level === "safe" && ["process.pid", "process.ppid"].includes(at.getText())) return true;
    if (Node.isPropertyAccessExpression(at)) {
      const receiver = at.getExpression();
      switch (at.getName()) {
        case "length": return sequence(receiver.getType());
        case "size": return ["Set", "Map", "ReadonlySet", "ReadonlyMap"].includes(typeName(receiver) ?? "");
        case "index": return ["RegExpExecArray", "RegExpMatchArray"].includes(typeName(receiver) ?? "");
        default: return false;
      }
    }
    if (Node.isCallExpression(at)) {
      const callee = at.getExpression();
      if (Node.isPropertyAccessExpression(callee) && positionMethods.has(callee.getName())) return sequence(callee.getExpression().getType());
      if (["Math.min", "Math.max"].includes(callee.getText())) return at.getArguments().length > 0 && at.getArguments().every(argument => holds(argument, level));
      // What a proved unit gives back for numbers in the domain: its own arithmetic is the unit's domain, which its plan
      // states. A safe integer, but not a small one.
      const symbol = callee.getSymbol();
      const declaration = (symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol)?.getDeclarations()[0];
      if (level !== "safe" || !Node.isFunctionDeclaration(declaration) || !units.has(declaration.getSourceFile().getFilePath()) || !numeric(declaration.getReturnType())) return false;
      return declaration.getParameters().every((parameter, index) => {
        const argument = at.getArguments()[index] as Node | undefined;
        return !numeric(parameter.getType()) || (argument !== undefined && !Node.isSpreadElement(argument) && holds(argument, "safe"));
      });
    }
    if (Node.isBinaryExpression(at) && [ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken].includes(at.getOperatorToken().getKind())) return holds(at.getLeft(), "small") && holds(at.getRight(), "small");
    if (Node.isConditionalExpression(at)) return holds(at.getWhenTrue(), level) && holds(at.getWhenFalse(), level);
    if (!Node.isIdentifier(at)) return false;
    const declarations = at.getSymbol()?.getDeclarations() ?? [];
    if (declarations.length !== 1) return false;
    const declaration = declarations[0]!;
    // A name met again on the way is taken as not in the domain, so a cycle never vouches for itself.
    if (path.has(key(declaration, level))) return false;
    path.add(key(declaration, level));
    try {
      if (Node.isVariableDeclaration(declaration)) return variableHolds(declaration, level) || (level === "safe" && variableHolds(declaration, "small"));
      if (Node.isParameterDeclaration(declaration)) return parameterHolds(declaration, level) || (level === "safe" && parameterHolds(declaration, "small"));
      if (Node.isBindingElement(declaration)) return entryIndex(declaration);
      return false;
    } finally {
      path.delete(key(declaration, level));
    }
  };

  return argument => holds(argument, "safe");
}

/** LF-3: a number handed to a proved unit from outside it is inside the domain the proof holds on. */
const numbersInDomain: GuardRule = {
  id: "LF-3",
  why: "a LemmaScript proof about numbers holds only for safe integers whose results stay within ±(2^53 - 1), since lsc's Lean has no NaN, fractions or rounding, so every number shipped code hands a proved unit is checked to be one first",
  fix: "check the number where it enters, before the call: `if (!Number.isSafeInteger(x)) …`, or `Number.isInteger(x)` with a lower and an upper bound, in a condition around the call or an early return before it",
  find: project => {
    const units = new Set(project.getSourceFiles().filter(isUnit).map(file => file.getFilePath()));
    const inDomain = domainCheck(units);
    const found: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      if (units.has(file.getFilePath())) continue;
      file.forEachDescendant(node => {
        if (!Node.isCallExpression(node)) return;
        const symbol = node.getExpression().getSymbol();
        const declaration = (symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol)?.getDeclarations()[0];
        if (!declaration || !Node.isFunctionDeclaration(declaration) || !units.has(declaration.getSourceFile().getFilePath())) return;
        declaration.getParameters().forEach((parameter, index) => {
          if (!numeric(parameter.getType())) return;
          const argument = node.getArguments()[index];
          if (!argument || inDomain(argument) || argument.getText() === "undefined" || checked(node, argument.getText())) return;
          found.push(hit(argument, `${declaration.getName()}'s ${parameter.getName()} gets \`${argument.getText()}\` with no check that it is a safe integer`));
        });
      });
    }
    return found;
  },
};

guardRule(everyDoorChecks, new URL("./lsc-fidelity.allow.json", import.meta.url));
guardRule(oneDoor, new URL("./lsc-fidelity.allow.json", import.meta.url));
guardRule(numbersInDomain, new URL("./lsc-fidelity.allow.json", import.meta.url));

test("LF-3 finds a number handed to a proved unit unchecked, and takes a safe-integer check, an integer between bounds, a literal and a length", () => {
  const unit = "export function rule(n: number, m: number): boolean {\n  //@ ensures \\result === (n < m)\n  return n < m;\n}\n";
  plantedViolation(numbersInDomain, {
    "src/rule.ts": unit,
    "src/shell.ts": [
      "import { rule } from \"./rule.ts\";",
      "export function bare(x: number): boolean { return rule(x, 3); }",
      "export function finite(x: number): boolean { return Number.isFinite(x) && rule(x, 3); }",
      "export function safe(x: number): boolean { return Number.isSafeInteger(x) && rule(x, [1].length); }",
      "export function early(x: number): boolean {\n  if (typeof x !== \"number\" || !Number.isSafeInteger(x)) return false;\n  return rule(x, -4);\n}",
      "export function ranged(x: number): boolean {\n  if (!Number.isInteger(x) || x < 0 || x > 100) throw new Error(\"no\");\n  return rule(x, process.pid);\n}",
      "export function late(x: number): boolean {\n  const answer = rule(x, 1);\n  if (!Number.isSafeInteger(x)) return false;\n  return answer;\n}",
    ].join("\n"),
  }, 3);
});

test("LF-3 takes a length or a position by how it is made, and not a sum that grows, a field, an exported function's parameter or a proved result in a sum", () => {
  const unit = [
    "export function rule(n: number): boolean {\n  //@ ensures \\result === (n < 3)\n  return n < 3;\n}",
    "export function twice(n: number): number {\n  //@ ensures \\result === n + n\n  return n + n;\n}",
  ].join("\n");
  const hits = plantedViolation(numbersInDomain, {
    "src/rule.ts": unit,
    "src/shell.ts": [
      "import { rule, twice } from \"./rule.ts\";",
      // Lengths and positions, by how they are made: none is a hit.
      "export function found(s: string): boolean { const i = s.indexOf(\"x\"); return rule(i); }",
      "export function scan(s: string): boolean { for (let i = 0; i < s.length; i++) if (rule(i)) return true; return false; }",
      "export function matched(s: string): boolean { const m = /a+/.exec(s); return m !== null && rule(m.index + m[0].length - 1); }",
      "export function stepped(s: string): boolean {\n  let end = s.indexOf(\"(\");\n  while (end < s.length && s[end] !== \")\") end += s[end] === \"\\\\\" ? 2 : 1;\n  return rule(Math.min(end + 1, s.length));\n}",
      "function inner(from: number): boolean { return rule(from); }",
      "export function outer(s: string): boolean { return inner(s.lastIndexOf(\"/\")); }",
      "export function each(xs: string[]): boolean { for (const [i, x] of xs.entries()) if (x === \"\" && rule(i)) return true; return false; }",
      "export function distinct(xs: string[]): boolean { return rule(new Set(xs).size); }",
      "export function chained(s: string): boolean { return rule(twice(s.length)); }",
      // Each of these is one hit.
      "export function grows(xs: string[]): boolean { let total = 0; for (const x of xs) total += x.length; return rule(total); }",
      "export function doubles(s: string): boolean { let x = s.length; x = x + x; return rule(x); }",
      "export function multiplied(s: string): boolean { let x = s.length; x *= 2; return rule(x); }",
      "export function swapped(s: string, t: number): boolean { let a = s.length; [a] = [t]; return rule(a); }",
      "export function field(o: { at: number }): boolean { return rule(o.at); }",
      "export function lengthy(o: { length: number }): boolean { return rule(o.length); }",
      "export function exported(at: number): boolean { return rule(at); }",
      "export function summed(s: string): boolean { return rule(twice(s.length) + 1); }",
      "export function parsed(s: string): boolean { return rule(Number(s)); }",
      "function handed(n: number): boolean { return rule(n); }",
      "export function mapped(xs: number[]): boolean { return xs.some(handed) || handed(xs.length); }",
    ].join("\n"),
  }, 10);
  assert.deepEqual(hits.map(found => found.symbol), ["grows", "doubles", "multiplied", "swapped", "field", "lengthy", "exported", "summed", "parsed", "handed"]);
});

test("LF-1 finds a door to LemmaScript that doesn't run the faithful-subset check", () => {
  plantedViolation(everyDoorChecks, {
    "packages/core/src/backends/lemmascript/support.ts": "export async function lemmascriptSupports(): Promise<boolean> {\n  return true;\n}\n",
    "packages/core/src/backends/lemmascript/tools.ts": "import { faithfulClauseProblemsIn, faithfulProblemsIn } from \"./faithful.ts\";\nexport const report = { run: async (file: string) => faithfulProblemsIn(file).length === 0 && (await faithfulClauseProblemsIn(file)).length === 0 };\n",
    "packages/core/src/backends/lemmascript/trust.ts": "export async function lemmascriptTrust(): Promise<boolean> {\n  return true;\n}\n",
    "packages/core/src/backends/lemmascript/faithful.ts": "export function faithfulProblemsIn(file: string): string[] {\n  return [file];\n}\nexport async function faithfulClauseProblemsIn(file: string): Promise<string[]> {\n  return [file];\n}\n",
  }, 4);
});

test("LF-2 finds faithful.mjs imported around faithful.ts, an import in faithful.mjs but typescript-library.mjs, and an import or require in typescript-library.mjs", () => {
  plantedViolation(oneDoor, {
    "packages/core/src/backends/lemmascript/faithful.mjs": "import { readFileSync } from \"node:fs\";\nimport { declaredInTypeScriptLibrary } from \"./typescript-library.mjs\";\nexport function faithfulProblems() {\n  return readFileSync(\"x\") && declaredInTypeScriptLibrary;\n}\n",
    "packages/core/src/backends/lemmascript/typescript-library.mjs": "import { sep } from \"node:path\";\nconst { posix } = require(\"node:path\");\nexport const declaredInTypeScriptLibrary = () => sep + posix.sep;\n",
    "packages/core/src/backends/lemmascript/faithful.ts": "import { faithfulProblems } from \"./faithful.mjs\";\nexport const faithfulProblemsIn = () => faithfulProblems();\n",
    "packages/core/src/backends/lemmascript/support.ts": "import { faithfulProblems } from \"./faithful.mjs\";\nexport const admits = () => faithfulProblems();\n",
    "packages/core/src/backends/lemmascript/types.ts": "import type { FaithfulProblem } from \"./faithful.mjs\";\nexport type Problem = FaithfulProblem;\n",
  }, 4);
});
