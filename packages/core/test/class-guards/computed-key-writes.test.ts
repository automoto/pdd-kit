import { test } from "node:test";

import { Node, ts, type Project } from "ts-morph";

import { guardRule, hit, plantedViolation, type GuardRule } from "./support/guard.ts";

/**
 * Part of the lsc-fidelity class. LemmaScript's accessor check assumes that a write through a key it can't read, on a
 * value with no type, doesn't replace a built-in such as one of Math's members: `(x as any)[k].floor = f` with `k`
 * holding "Math". This rule makes that assumption hold in pdd-kit's own shipped code.
 */

const assignments = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.AsteriskAsteriskEqualsToken,
  ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.PercentEqualsToken,
  ts.SyntaxKind.LessThanLessThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanEqualsToken,
  ts.SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken,
  ts.SyntaxKind.AmpersandEqualsToken,
  ts.SyntaxKind.BarEqualsToken,
  ts.SyntaxKind.CaretEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);

/** The places a destructuring target writes: each element, property value, rest and default's target, nested ones too. */
function destructured(target: Node): Node[] {
  if (Node.isArrayLiteralExpression(target)) return target.getElements().flatMap(destructured);
  if (Node.isObjectLiteralExpression(target)) return target.getProperties().flatMap(property =>
    Node.isPropertyAssignment(property) ? destructured(property.getInitializerOrThrow())
    : Node.isSpreadAssignment(property) ? destructured(property.getExpression())
    : []);
  if (Node.isSpreadElement(target)) return destructured(target.getExpression());
  if (Node.isBinaryExpression(target) && target.getOperatorToken().getKind() === ts.SyntaxKind.EqualsToken) return destructured(target.getLeft());
  if (Node.isOmittedExpression(target)) return [];
  return [target];
}

/**
 * Each write in `project`, as the node that writes and what it changes: an assignment, plain, compound or destructuring;
 * `++` or `--`; a `for…of` or `for…in` that assigns to an existing target; and `delete`. A target written twice over, such
 * as a destructuring default, which is an assignment of its own, counts once.
 */
function writes(project: Project): { write: Node; target: Node }[] {
  const found = new Map<Node, Node>();
  const add = (write: Node, targets: Node[]) => { for (const target of targets) if (!found.has(target)) found.set(target, write); };
  for (const file of project.getSourceFiles()) {
    file.forEachDescendant(node => {
      if (Node.isBinaryExpression(node) && assignments.has(node.getOperatorToken().getKind())) add(node, destructured(node.getLeft()));
      else if ((Node.isPrefixUnaryExpression(node) || Node.isPostfixUnaryExpression(node))
        && [ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(node.getOperatorToken())) add(node, [node.getOperand()]);
      else if (Node.isDeleteExpression(node)) add(node, [node.getExpression()]);
      else if (Node.isForOfStatement(node) || Node.isForInStatement(node)) {
        const initializer = node.getInitializer();
        if (!Node.isVariableDeclarationList(initializer)) add(initializer, destructured(initializer));
      }
    });
  }
  return [...found].map(([target, write]) => ({ write, target }));
}

/** Whether `key` is a key the reader sees: a string, a number, or a template with nothing substituted. */
const literalKey = (key: Node) => Node.isStringLiteral(key) || Node.isNumericLiteral(key) || Node.isNoSubstitutionTemplateLiteral(key);

/** The element access in `target`'s chain whose key is computed and whose receiver has no type (any or unknown), if one. */
function untypedComputedAccess(target: Node): Node | undefined {
  for (let at: Node = target; ;) {
    if (Node.isParenthesizedExpression(at) || Node.isNonNullExpression(at) || Node.isAsExpression(at) || Node.isTypeAssertion(at) || Node.isSatisfiesExpression(at)) at = at.getExpression();
    else if (Node.isPropertyAccessExpression(at)) at = at.getExpression();
    else if (Node.isElementAccessExpression(at)) {
      const key = at.getArgumentExpression();
      const receiver = at.getExpression().getType();
      if (key && !literalKey(key) && (receiver.isAny() || receiver.isUnknown())) return at;
      at = at.getExpression();
    } else return undefined;
  }
}

/** CK-1: no shipped code writes through a computed key on a value with no type. */
const computedKeyWrites: GuardRule = {
  id: "CK-1",
  why: "shipped code never writes through a computed key on a value with no type (any or unknown), so no such write can replace a built-in LemmaScript takes as given",
  fix: "give the value a type whose keys you name, such as a Record or a Map, or check the key against the names you mean to write before writing",
  find: project => writes(project).flatMap(({ write, target }) => {
    const access = untypedComputedAccess(target);
    return access ? [hit(write, `through ${access.getText()}`)] : [];
  }),
};

guardRule(computedKeyWrites, new URL("./computed-key-writes.allow.json", import.meta.url));

test("CK-1 finds a write through a computed key on a value with no type: an assignment, plain, compound or destructuring, ++ or --, a for…of or for…in target, or delete, in TypeScript or JavaScript; and leaves typed values, named keys and reads alone", () => {
  plantedViolation(computedKeyWrites, {
    "src/writes.ts": [
      "export function writes(x: object, k: string, value: () => number) {",
      "  (x as any)[k].floor = value;",
      "  const anyValue: any = JSON.parse('{}');",
      "  anyValue[k] = 1;",
      "  anyValue[k] += 1;",
      "  anyValue[k] ??= 2;",
      "  anyValue[k]++;",
      "  --anyValue[k].count;",
      "  const parsed = JSON.parse('{}');",
      "  parsed.rules[k] = 3;",
      "  const unknownValue: unknown = {};",
      "  (unknownValue as any)[`${k}!`] = 4;",
      "  [anyValue[k]] = [6];",
      "  ({ count: anyValue[k] } = { count: 7 });",
      "  [, { deep: anyValue[k] = 0 }, ...anyValue[k].rest] = [0, { deep: 8 }];",
      "  for (anyValue[k] of [9]) {}",
      "  for (anyValue[k] in {}) {}",
      "  delete anyValue[k];",
      "  ((x as any)[k] satisfies object).floor = value;",
      "}",
    ].join("\n"),
    "src/untyped.mjs": "export function set(target, key, value) { target[key] = value; }\n",
    "src/clean.ts": [
      "export function clean(k: string, i: number) {",
      "  const anyValue: any = {};",
      "  anyValue[\"floor\"] = 1;",
      "  anyValue[0] = 2;",
      "  anyValue.count = 3;",
      "  const counts: Record<string, number> = {};",
      "  const unknownValue: unknown = {};",
      "  (unknownValue as Record<string, unknown>)[k] = 5;",
      "  counts[k] = 4;",
      "  const list: number[] = [];",
      "  list[i] = 5;",
      "  const read = anyValue[k];",
      "  const seen = new Map<string, number>();",
      "  seen.set(k, read);",
      "  const [first] = [read];",
      "  for (const item of [first]) counts[k] = item;",
      "  [counts[k]] = [1];",
      "  delete counts[k];",
      "}",
    ].join("\n"),
  }, 17);
});
