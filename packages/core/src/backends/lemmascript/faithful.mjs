// The faithful subset: the TypeScript the pinned lsc translates to Lean that computes what Node computes, read with the
// TypeScript compiler the pinned lsc carries. faithful.ts says why the subset exists and runs this file; the entries it
// admits are the data in faithful-subset.json, and each entry's constraint is a rule here, keyed by the entry's id. A node
// no entry admits is refused, so anything this file doesn't know is refused too. It imports only typescript-library.mjs,
// the one test of what TypeScript's own library is, which imports nothing.

import { declaredInTypeScriptLibrary } from "./typescript-library.mjs";

/**
 * The problems in `source`, a file of a LemmaScript unit read by `program` with `ts`: each node of the file that no
 * entry of `subset` admits, with its line, the entry or kind it was refused as, and why. `subset` is faithful-subset.json
 * parsed; an entry whose id has no rule here is an error, since the data would then admit something nothing checks.
 * `pin` is the version and commit of the lsc pdd-kit pins, which translates the unit: a subset checked at another
 * version or commit admits nothing.
 */
export function faithfulProblems(ts, program, source, subset, pin) {
  return check(ts, program, source, subset, pin).problems;
}

/**
 * The nodes of `source` the subset admits only because a `//@` annotation holds: a `//@ requires`, or a callee's
 * `//@ ensures`, gives a fact without which the node is refused. Lean proves each annotation before the trust gate
 * accepts the unit, so the verdict rests on the unit's proofs; each assumption names the annotation it rests on.
 */
export function faithfulAssumptions(ts, program, source, subset, pin) {
  return check(ts, program, source, subset, pin).assumptions;
}

/** The problems and the assumptions of `source`, in one pass. */
function check(ts, program, source, subset, pin) {
  const pinned = pinProblem(subset, pin);
  if (pinned) return { problems: [pinned], assumptions: [] };
  const names = kindNames(ts);
  const entries = new Map();
  for (const entry of subset.entries) {
    if (entry.clause) continue;
    if (!(entry.id in rules)) throw new Error(`faithful-subset.json names ${entry.id}, which faithful.mjs has no rule for`);
    for (const kind of entry.kinds) {
      if (!(kind in ts.SyntaxKind)) throw new Error(`faithful-subset.json's ${entry.id} names ${kind}, which isn't a TypeScript syntax kind`);
      entries.set(kind, [...entries.get(kind) ?? [], entry]);
    }
  }
  const context = makeContext(ts, program, source);
  const problems = [];
  const assumptions = [];
  const admits = verdict => verdict === undefined || typeof verdict === "object";
  // The annotations `entry` admits `node` only with, together: none when it admits it without any. Otherwise each is
  // left out in turn when the node is still admitted without it and the ones left out before, so what remains is enough
  // together (of two interchangeable bounds, one stays).
  const restsOn = (entry, node, seen) => {
    const without = keys => {
      context.excluded = new Set(keys);
      try { return admits(rules[entry.id](node, context)); } finally { context.excluded = undefined; }
    };
    if (without(seen.keys())) return [];
    const excluded = [];
    for (const key of seen.keys()) if (without([...excluded, key])) excluded.push(key);
    return [...seen].filter(([key]) => !excluded.includes(key)).map(([, from]) => from);
  };
  const visit = node => {
    const kind = names.get(node.kind);
    const candidates = entries.get(kind) ?? [];
    let walk;
    const reasons = [];
    for (const entry of candidates) {
      context.seen = new Map();
      const verdict = rules[entry.id](node, context);
      const seen = context.seen;
      context.seen = undefined;
      if (verdict === false) continue;
      if (admits(verdict)) {
        walk = verdict?.walk ?? children(ts, node);
        reasons.length = 0;
        const rests = seen.size ? restsOn(entry, node, seen) : [];
        if (rests.length) {
          const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
          const named = rests.map(from => `the //@ ${from.kind} \`${from.text}\`${from.callee === undefined ? "" : ` of ${from.callee}`}`);
          assumptions.push({ line, construct: entry.id, annotations: rests.map(from => ({ kind: from.kind, text: from.text, ...from.callee === undefined ? {} : { callee: from.callee } })), detail: `\`${shown(node.getText(source))}\` is faithful if ${named.join(" and ")} ${rests.length === 1 ? "holds" : "hold"}` });
        }
        break;
      }
      reasons.push({ entry, reason: verdict });
    }
    if (walk === undefined) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      const text = shown(node.getText(source));
      problems.push(reasons.length
        ? { line, construct: reasons[0].entry.id, detail: `\`${text}\` ${reasons[0].reason}` }
        : { line, construct: kind, detail: `\`${text}\` is a ${kind}, which no entry of the faithful subset admits` });
      return;
    }
    for (const child of walk) if (child !== undefined) visit(child);
  };
  for (const statement of source.statements) visit(statement);
  return { problems: problems.sort((a, b) => a.line - b.line), assumptions: assumptions.sort((a, b) => a.line - b.line) };
}

/** Why `subset` can't vouch for the lsc pinned at `pin`, when it was checked at another version or commit. */
function pinProblem(subset, pin) {
  if (pin?.version === subset.lsc.version && pin?.commit === subset.lsc.commit) return undefined;
  return { construct: "lsc pin", detail: `can't be checked against the faithful subset: faithful-subset.json was checked against lsc ${subset.lsc.version} at ${subset.lsc.commit}, and the pinned lsc is ${pin?.version} at ${pin?.commit}. Run the Node-versus-Lean differential suite at the new pin, and record its version and commit in faithful-subset.json` };
}

const shown = text => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 80 ? `${flat.slice(0, 79)}…` : flat;
};

/** Each syntax kind's name, skipping the `First…`/`Last…` aliases TypeScript gives some kinds. */
function kindNames(ts) {
  const map = new Map();
  for (const [name, value] of Object.entries(ts.SyntaxKind)) {
    if (typeof value !== "number" || /^(?:First|Last)[A-Z]/.test(name)) continue;
    if (!map.has(value)) map.set(value, name);
  }
  return map;
}

/** The children a node holds, punctuation left out: a rule that admits a node checks its own punctuation. */
function children(ts, node) {
  const found = [];
  ts.forEachChild(node, child => { found.push(child); });
  return found.filter(child => !ts.isPunctuation(child.kind));
}

// ── What the rules read ────────────────────────────────────────────────────────────────────────────────────────────

function makeContext(ts, program, source) {
  const checker = program.getTypeChecker();
  // An element read's type is its element's: the read rule decides what an out-of-range read gives.
  const typeOf = node => {
    const inner = unwrap(ts, node);
    const read = ts.isNonNullExpression(inner) ? unwrap(ts, inner.expression) : inner;
    const type = checker.getTypeAtLocation(read);
    return ts.isElementAccessExpression(read) ? checker.getNonNullableType(type) : type;
  };
  const only = (type, mask) => type.flags & ts.TypeFlags.Union ? type.types.every(member => only(member, mask)) : (type.flags & mask) !== 0 && (type.flags & ~mask) === 0;
  const is = {
    number: node => only(typeOf(node), ts.TypeFlags.NumberLike),
    bigint: node => only(typeOf(node), ts.TypeFlags.BigIntLike),
    string: node => only(typeOf(node), ts.TypeFlags.StringLike),
    boolean: node => only(typeOf(node), ts.TypeFlags.BooleanLike),
    array: node => checker.isArrayType(typeOf(node)),
    optional: node => {
      const type = typeOf(node);
      if (!(type.flags & ts.TypeFlags.Union)) return false;
      const members = type.types;
      return members.some(member => member.flags & ts.TypeFlags.Undefined) && members.every(member => member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike));
    },
    // A built-in collection: the global `name` of TypeScript's own library, never a type the code declares by that name,
    // whose methods lsc doesn't write.
    named: (node, name) => {
      const symbol = typeOf(node).getSymbol?.() ?? typeOf(node).symbol;
      const declarations = symbol?.declarations ?? [];
      return symbol?.getName?.() === name && declarations.length > 0 && declarations.every(declaredInTypeScriptLibrary);
    },
  };
  is.primitive = node => is.number(node) || is.string(node) || is.boolean(node);
  // lsc translates a number and a bigint alike, as a Lean integer.
  is.integer = node => is.number(node) || is.bigint(node);
  const declarationOf = node => {
    const symbol = ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
    return symbol?.declarations?.length === 1 ? symbol.declarations[0] : undefined;
  };
  const functionOf = node => {
    for (let at = node.parent; at; at = at.parent) if (ts.isFunctionDeclaration(at) || ts.isArrowFunction(at) || ts.isFunctionExpression(at)) return at;
    return undefined;
  };
  const outermostFunction = node => {
    let found;
    for (let at = node.parent; at; at = at.parent) if (ts.isFunctionDeclaration(at) || ts.isArrowFunction(at) || ts.isFunctionExpression(at)) found = at;
    return found;
  };
  const spot = /\.test\.[cm]?tsx?$/.test(source.fileName);
  return { ts, checker, source, typeOf, only, is, declarationOf, functionOf, outermostFunction, spot, facts: new Map(), natConsts: new Map() };
}

/** Whether `node` sits at the top of the file. */
const atModuleScope = (ts, node) => ts.isSourceFile(node.parent);

/** Every name declared in `fn`, its parameters and its nested functions' parameters included, in order. */
function declaredNames(ts, fn) {
  const found = [];
  const walk = node => {
    // A type's parameter names (`(x: number) => number`) bind nothing at run time.
    if (ts.isTypeNode(node)) return;
    if ((ts.isParameter(node) || ts.isVariableDeclaration(node)) && ts.isIdentifier(node.name)) found.push(node.name.text);
    else if (ts.isFunctionDeclaration(node) && node !== fn && node.name) found.push(node.name.text);
    ts.forEachChild(node, walk);
  };
  walk(fn);
  return found;
}

/** The names bound at the top of the file: its functions, its variables and what it imports. */
function moduleNames(ts, source) {
  const found = new Set();
  for (const statement of source.statements) {
    if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) && statement.name) found.add(statement.name.text);
    if (ts.isVariableStatement(statement)) for (const declaration of statement.declarationList.declarations) if (ts.isIdentifier(declaration.name)) found.add(declaration.name.text);
    if (ts.isImportDeclaration(statement) && statement.importClause) {
      const clause = statement.importClause;
      if (clause.name) found.add(clause.name.text);
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) found.add(bindings.name.text);
      if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) found.add(element.name.text);
    }
  }
  return found;
}

const hasModifier = (ts, node, kind) => (node.modifiers ?? []).some(modifier => modifier.kind === kind);
const onlyModifiers = (ts, node, kinds) => (node.modifiers ?? []).every(modifier => kinds.includes(modifier.kind));

/** Whether `statement` always leaves its function: a return or throw, or a block whose last statement does. */
function exits(ts, statement) {
  if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement)) return true;
  if (ts.isBlock(statement)) return statement.statements.length > 0 && exits(ts, statement.statements[statement.statements.length - 1]);
  if (ts.isIfStatement(statement)) return statement.elseStatement !== undefined && exits(ts, statement.thenStatement) && exits(ts, statement.elseStatement);
  return false;
}

/**
 * The while or for loop a `break` or `continue` leaves or goes on with: the nearest loop around it in its own function,
 * or undefined when a function, a switch or another kind of loop comes first, none of which lsc lowers as a JavaScript
 * loop.
 */
function loopOf(ts, jump) {
  for (let node = jump.parent; node; node = node.parent) {
    if (ts.isWhileStatement(node) || ts.isForStatement(node)) return node;
    if (ts.isIterationStatement(node, false) || ts.isSwitchStatement(node) || ts.isFunctionLike(node) || ts.isSourceFile(node)) return undefined;
  }
  return undefined;
}

const unwrap = (ts, node) => {
  while (ts.isParenthesizedExpression(node)) node = node.expression;
  return node;
};

// ── Ranges: what is known about an index or a slice bound where it is read ─────────────────────────────────────────
//
// A fact is `a - b <= c` over terms: `0`, a name (`v:k`), an array or string's length (`len:xs`), and the sum of two
// of those (`sum:v:j+v:p` for `p + j`). Names are the function's own, which are unique in it (the declaration rule
// refuses a second binding of a name), so a term needs no symbol. Facts come from the function's `//@ requires` and
// `//@ type x nat` lines, its `const`s, `let`s that only grow or only shrink from where they start, and the conditions
// that dominate the read; a fact about a name changed between its condition and the read, or in a loop around the read
// that its condition is outside of, is dropped. A change in the other branch of an if or `?:` than the read's is never
// between them.

/** `node`'s text when it is a name or a chain of field reads from one (`url.pathname`), or nothing. */
function pathOf(ts, node) {
  node = unwrap(ts, node);
  if (ts.isIdentifier(node)) return node.text;
  if (ts.isPropertyAccessExpression(node) && !node.questionDotToken) {
    const base = pathOf(ts, node.expression);
    return base === undefined ? undefined : `${base}.${node.name.text}`;
  }
  return undefined;
}

/** The name a term's path starts from: `url` for `len:url.pathname`. */
const rootOf = term => term.slice(term.indexOf(":") + 1).split(".")[0];

/**
 * A number literal's value, when lsc reads it as Node does, or nothing. TypeScript's `text` is the value Node gives the
 * literal. The pinned lsc reads the literal's spelling without its `_`s, `Number(node.getText().replace(/_/g, ""))`
 * (tools/src/extract.ts:473-475 at b360450d), and writes that value in decimal (ir.ts:229, decimalNumberLiteral). The
 * two differ for a legacy octal literal: Node reads `010` as 8, and lsc as 10.
 */
function literalValue(node) {
  const value = Number(node.text);
  return Number(node.getText().replace(/_/g, "")) === value ? value : undefined;
}

/** The term for `a + b`, two terms that aren't 0 or sums: `sum:a+b`, the same whichever comes first. */
const sumOf = (a, b) => `sum:${[a, b].sort().join("+")}`;

/** The terms a term adds: the two of a sum, or the term itself. */
const partsOf = term => term.startsWith("sum:") ? term.slice(4).split("+") : [term];

/** The term for `c * x`, a literal `c` of at least 2 times a name or a length: `mul:c*x`. */
const productOf = (factor, term) => `mul:${factor}*${term}`;

/** A product term's literal and the term it multiplies, or nothing for any other term. */
const productParts = term => term.startsWith("mul:") ? { factor: Number(term.slice(4, term.indexOf("*"))), base: term.slice(term.indexOf("*") + 1) } : undefined;

/** The names and lengths a term reads: a sum's parts, each product's term in place of the product. */
const atomsOf = term => partsOf(term).map(part => productParts(part)?.base ?? part);

/** `node` as `term + constant`, or nothing when it isn't one. */
function linear(ts, node) {
  node = unwrap(ts, node);
  if (ts.isNonNullExpression(node)) return undefined;
  if (ts.isNumericLiteral(node)) return literalValue(node) === undefined ? undefined : { term: "0", constant: literalValue(node) };
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(unwrap(ts, node.operand))) return literalValue(unwrap(ts, node.operand)) === undefined ? undefined : { term: "0", constant: -literalValue(unwrap(ts, node.operand)) };
  if (ts.isIdentifier(node)) return { term: `v:${node.text}`, constant: 0 };
  if (ts.isPropertyAccessExpression(node) && node.name.text === "length" && pathOf(ts, node.expression) !== undefined) return { term: `len:${pathOf(ts, node.expression)}`, constant: 0 };
  // `c * x` and `x * c`, a non-negative integer literal times a name or a length plus a constant: a product term, which
  // factsAt bounds from what it knows of x. A product of two names, or by a negative or named factor, is none.
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AsteriskToken) {
    const [literal, other] = ts.isNumericLiteral(unwrap(ts, node.left)) ? [unwrap(ts, node.left), node.right] : [unwrap(ts, node.right), node.left];
    if (!ts.isNumericLiteral(literal)) return undefined;
    // The factor as lsc reads its spelling (literalValue): 010 is 10 there and 8 in Node, so it scales nothing.
    const factor = literalValue(literal);
    const inner = linear(ts, other);
    if (factor === undefined || !Number.isSafeInteger(factor) || factor < 0 || !inner || inner.term.startsWith("sum:") || inner.term.startsWith("mul:")) return undefined;
    if (!Number.isSafeInteger(factor * inner.constant)) return undefined;
    if (factor === 0) return { term: "0", constant: 0 };
    return { term: factor === 1 || inner.term === "0" ? inner.term : productOf(factor, inner.term), constant: factor * inner.constant };
  }
  if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.PlusToken || node.operatorToken.kind === ts.SyntaxKind.MinusToken)) {
    const left = linear(ts, node.left);
    const right = linear(ts, node.right);
    if (!left || !right) return undefined;
    const sign = node.operatorToken.kind === ts.SyntaxKind.PlusToken ? 1 : -1;
    if (right.term === "0") return { term: left.term, constant: left.constant + sign * right.constant };
    if (left.term === "0" && sign === 1) return { term: right.term, constant: left.constant + right.constant };
    // `p + j` is a term of its own, which factsAt bounds from what it knows of `p` and of `j`.
    if (sign === 1 && !left.term.startsWith("sum:") && !right.term.startsWith("sum:")) return { term: sumOf(left.term, right.term), constant: left.constant + right.constant };
  }
  return undefined;
}

/** The facts `left op right` gives when it is `truth`, for two linear forms and op one of <, <=, >, >=, ===, !==. */
function comparisonFacts(left, right, op, truth) {
  // left op right, as left.term - right.term <op> right.constant - left.constant.
  const k = right.constant - left.constant;
  const negated = { "<": ">=", "<=": ">", ">": "<=", ">=": "<", "===": "!==", "!==": "===" };
  switch (truth ? op : negated[op]) {
    case "<": return [{ a: left.term, b: right.term, c: k - 1 }];
    case "<=": return [{ a: left.term, b: right.term, c: k }];
    case ">": return [{ a: right.term, b: left.term, c: -k - 1 }];
    case ">=": return [{ a: right.term, b: left.term, c: -k }];
    case "===": return [{ a: left.term, b: right.term, c: k }, { a: right.term, b: left.term, c: -k }];
    case "!==": return [{ ne: true, a: left.term, b: right.term, c: k }];
    default: return [];
  }
}

const operators = ts => ({
  [ts.SyntaxKind.LessThanToken]: "<", [ts.SyntaxKind.LessThanEqualsToken]: "<=", [ts.SyntaxKind.GreaterThanToken]: ">",
  [ts.SyntaxKind.GreaterThanEqualsToken]: ">=", [ts.SyntaxKind.EqualsEqualsEqualsToken]: "===", [ts.SyntaxKind.ExclamationEqualsEqualsToken]: "!==",
});

/** The facts that hold when `condition` is `truth`: `{ a, b, c }` for `a - b <= c`, and `{ ne }` for `a - b !== c`. */
function conditionFacts(ts, condition, truth) {
  condition = unwrap(ts, condition);
  if (ts.isPrefixUnaryExpression(condition) && condition.operator === ts.SyntaxKind.ExclamationToken) return conditionFacts(ts, condition.operand, !truth);
  if (!ts.isBinaryExpression(condition)) return [];
  const op = condition.operatorToken.kind;
  if (op === ts.SyntaxKind.AmpersandAmpersandToken) return truth ? [...conditionFacts(ts, condition.left, true), ...conditionFacts(ts, condition.right, true)] : [];
  if (op === ts.SyntaxKind.BarBarToken) return truth ? [] : [...conditionFacts(ts, condition.left, false), ...conditionFacts(ts, condition.right, false)];
  const name = operators(ts)[op];
  if (name === undefined) return [];
  // A string compared with "": its length is 0, or at least 1.
  for (const [side, other] of [[condition.left, condition.right], [condition.right, condition.left]]) {
    const empty = unwrap(ts, other);
    const path = pathOf(ts, side);
    if ((ts.isStringLiteral(empty) || ts.isNoSubstitutionTemplateLiteral(empty)) && empty.text === "" && path !== undefined && (name === "===" || name === "!==")) {
      return comparisonFacts({ term: `len:${path}`, constant: 0 }, { term: "0", constant: 0 }, name, truth);
    }
  }
  const left = linear(ts, condition.left);
  const right = linear(ts, condition.right);
  return left && right ? comparisonFacts(left, right, name, truth) : [];
}

/**
 * The `//@ <keyword> …` annotations of `fn`, each as its expression's text, where the pinned lsc reads a function's
 * annotations (extract.ts's collectAnnotations): the line comments leading the function, and those leading the first
 * statement of its body. A comment anywhere else, or text in a string or a template, is none of the function's.
 */
function annotationLines(ts, fn, source, keyword) {
  const first = fn.body && ts.isBlock(fn.body) ? fn.body.statements[0] : undefined;
  return (first ? [fn, first] : [fn]).flatMap(node => annotationsOn(ts, source, node, keyword));
}

/**
 * The `//@ <keyword>` lines leading `node`, as extract.ts's parseAnnotation reads one: the trimmed comment starts with
 * `//@ `, the keyword runs to the first space after it, and the rest, trimmed, is the line. So `//@invariant`,
 * `//@  invariant` and a tab after the keyword are no annotation to lsc, and none to the check.
 */
function annotationsOn(ts, source, node, keyword) {
  const found = [];
  const pattern = new RegExp(`^\\/\\/@ ${keyword} (.*)$`);
  for (const range of ts.getLeadingCommentRanges(source.text, node.getFullStart()) ?? []) {
    if (range.kind !== ts.SyntaxKind.SingleLineCommentTrivia) continue;
    const match = pattern.exec(source.text.slice(range.pos, range.end).trim());
    if (match) found.push(match[1].trim());
  }
  return found;
}

/** Whether a `//@ pure` line marks `fn`, as lsc reads one: a line comment leading the function or its first statement. */
function pureMarked(ts, fn, source) {
  const first = fn.body && ts.isBlock(fn.body) ? fn.body.statements[0] : undefined;
  return (first ? [fn, first] : [fn]).some(node => (ts.getLeadingCommentRanges(source.text, node.getFullStart()) ?? [])
    .some(range => range.kind === ts.SyntaxKind.SingleLineCommentTrivia && /^\/\/@\s*pure\s*$/.test(source.text.slice(range.pos, range.end).trim())));
}

/**
 * Whether `loop` can be left other than by its condition turning false: by a `break` that leaves it, or by a labeled
 * `break` or `continue`, which may name a loop around it. A `return` or `throw` leaves the function, so nothing after the
 * loop runs then; a `break` of a loop or switch inside it leaves only that.
 */
function leavesEarly(ts, loop) {
  let found = false;
  const walk = (at, nested) => {
    if (found || ts.isFunctionLike(at)) return;
    if ((ts.isBreakStatement(at) && (at.label !== undefined || !nested)) || (ts.isContinueStatement(at) && at.label !== undefined)) found = true;
    const inner = nested || ts.isIterationStatement(at, false) || ts.isSwitchStatement(at);
    ts.forEachChild(at, child => walk(child, inner));
  };
  walk(loop.statement, false);
  return found;
}

/** The `//@ invariant` lines of `loop`, as lsc reads them: the line comments leading the first statement of its body. */
function loopInvariants(ts, loop, source) {
  const body = loop.statement;
  const first = ts.isBlock(body) ? body.statements[0] : body;
  return first ? annotationsOn(ts, source, first, "invariant") : [];
}

/**
 * The facts a `//@ requires`, `//@ ensures` or `//@ invariant` line states as the check reads them: its conjuncts that
 * compare names, lengths and constants with no subtraction, parsed as TypeScript (a line that doesn't parse as an
 * expression states none). Lean elaborates the line at its own types, where a subtraction of natural numbers stops at 0
 * and the check's arithmetic doesn't, so a conjunct with a subtraction states nothing here.
 */
function annotationFacts(ts, text) {
  if (/\\|==>|<==>|\bforall\b|\bexists\b/.test(text)) return [];
  const parsed = ts.createSourceFile("annotation.ts", `(${text});`, ts.ScriptTarget.ESNext, true);
  const statement = parsed.statements[0];
  if (parsed.statements.length !== 1 || !ts.isExpressionStatement(statement)) return [];
  const conjuncts = [];
  const split = node => {
    node = unwrap(ts, node);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) { split(node.left); split(node.right); }
    else conjuncts.push(node);
  };
  split(statement.expression);
  const subtracts = node => (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.MinusToken)
    || (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) || ts.forEachChild(node, subtracts) === true;
  return conjuncts.filter(conjunct => !subtracts(conjunct)).flatMap(conjunct => conditionFacts(ts, conjunct, true));
}

/** Where each name of `fn` is changed: assignments, `++` and `--`, and calls that change an array in place. */
function changes(ts, fn) {
  const found = [];
  const walk = node => {
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment && ts.isIdentifier(unwrap(ts, node.left))) found.push({ name: unwrap(ts, node.left).text, at: node, value: node.operatorToken.kind === ts.SyntaxKind.EqualsToken ? node.right : undefined });
    if ((ts.isPostfixUnaryExpression(node) || ts.isPrefixUnaryExpression(node)) && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken) && ts.isIdentifier(unwrap(ts, node.operand))) found.push({ name: unwrap(ts, node.operand).text, at: node, step: node.operator === ts.SyntaxKind.PlusPlusToken ? 1 : -1 });
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && ts.isIdentifier(unwrap(ts, node.expression.expression)) && arrayChangers.has(node.expression.name.text)) found.push({ name: `len:${unwrap(ts, node.expression.expression).text}`, at: node });
    ts.forEachChild(node, walk);
  };
  walk(fn);
  return found;
}

const arrayChangers = new Set(["push", "pop", "shift", "unshift", "splice", "fill", "copyWithin", "sort", "reverse", "set", "delete", "clear", "add"]);

/** The loops between `inner` and `outer`, `inner` excluded. */
function loopsAround(ts, inner, outer) {
  const found = [];
  for (let at = inner.parent; at && at !== outer; at = at.parent) if (ts.isWhileStatement(at) || ts.isForStatement(at) || ts.isDoStatement(at) || ts.isForOfStatement(at) || ts.isForInStatement(at)) found.push(at);
  return found;
}

const contains = (outer, inner) => inner.pos >= outer.pos && inner.end <= outer.end;

/**
 * What the condition of `statement`, an `if (b)`, is when the statement just before it in its block gives the name b a
 * value: `E` of `b = E;` or `let b = E;`. Nothing runs between the two, so b is E's value there.
 */
function aliasedCondition(ts, statement) {
  const condition = unwrap(ts, statement.expression);
  const block = statement.parent;
  if (!ts.isIdentifier(condition) || !ts.isBlock(block)) return undefined;
  const before = block.statements[block.statements.indexOf(statement) - 1];
  if (before && ts.isExpressionStatement(before)) {
    const assignment = unwrap(ts, before.expression);
    if (ts.isBinaryExpression(assignment) && assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(unwrap(ts, assignment.left)) && unwrap(ts, assignment.left).text === condition.text) return assignment.right;
  }
  if (before && ts.isVariableStatement(before) && before.declarationList.declarations.length === 1) {
    const declaration = before.declarationList.declarations[0];
    if (ts.isIdentifier(declaration.name) && declaration.name.text === condition.text && declaration.initializer) return declaration.initializer;
  }
  return undefined;
}

/**
 * What the flag of `loop`, a `while (b)`, is at the top of its body when the statement just before the loop gives b a
 * value E (`b = E;` or `let b = E;`, as aliasedCondition reads it) and the body's last statement gives it the same E
 * again, with no continue that skips that statement: b is E's value at each turn's start, as nothing runs between
 * either assignment and the test of b.
 */
function loopFlag(ts, loop) {
  const before = aliasedCondition(ts, loop);
  const body = loop.statement;
  if (!before || !ts.isBlock(body) || body.statements.length === 0) return undefined;
  const last = body.statements[body.statements.length - 1];
  const assignment = ts.isExpressionStatement(last) ? unwrap(ts, last.expression) : undefined;
  const name = unwrap(ts, loop.expression).text;
  if (!assignment || !ts.isBinaryExpression(assignment) || assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken || !ts.isIdentifier(unwrap(ts, assignment.left)) || unwrap(ts, assignment.left).text !== name) return undefined;
  if (assignment.right.getText() !== before.getText() || continuesTo(ts, loop)) return undefined;
  return before;
}

/**
 * Whether a continue in `loop`'s body goes on with `loop`: an unlabeled one outside any loop inside it, or one labeled
 * with `loop`'s label. A function inside the body is a scope of its own.
 */
function continuesTo(ts, loop) {
  const label = ts.isLabeledStatement(loop.parent) ? loop.parent.label.text : undefined;
  let found = false;
  const walk = (at, inner) => {
    if (found || ts.isFunctionLike(at)) return;
    if (ts.isContinueStatement(at) && (at.label ? at.label.text === label : !inner)) found = true;
    const loops = ts.isWhileStatement(at) || ts.isDoStatement(at) || ts.isForStatement(at) || ts.isForInStatement(at) || ts.isForOfStatement(at);
    ts.forEachChild(at, child => walk(child, inner || loops));
  };
  walk(loop.statement, false);
  return found;
}

/** Whether `a` and `b` are in the two branches of one if or `?:`, so that no one run of it reaches both. */
function apart(ts, a, b) {
  let at = a.parent;
  while (at && !contains(at, b)) at = at.parent;
  if (at && ts.isIfStatement(at) && at.elseStatement) return (contains(at.thenStatement, a) && contains(at.elseStatement, b)) || (contains(at.elseStatement, a) && contains(at.thenStatement, b));
  if (at && ts.isConditionalExpression(at)) return (contains(at.whenTrue, a) && contains(at.whenFalse, b)) || (contains(at.whenFalse, a) && contains(at.whenTrue, b));
  return false;
}

/**
 * What is known at `node` in `fn`: closed facts, as a lookup of the tightest `a - b <= c`. A fact from a condition
 * holds at `node` only when nothing it names changes between the condition and `node`, and no loop around `node` that
 * the condition is outside of changes it.
 */
function factsAt(context, fn, node, query) {
  const { ts, source } = context;
  const all = changes(ts, fn);
  const facts = [];
  const changedBetween = (names, from) => all.some(change => {
    // A for loop's own step runs after its body, and its condition is read again after it.
    if (ts.isForStatement(from.parent) && from.parent.condition === from && from.parent.incrementor && contains(from.parent.incrementor, change.at)) return false;
    const name = change.name;
    // A change to a name changes every term read through it, a sum through either of its terms; a change in place
    // changes the length it names.
    const atoms = [...names].flatMap(atomsOf);
    const touched = name.startsWith("len:") ? atoms.some(term => term === name) : atoms.some(term => rootOf(term) === name);
    if (!touched) return false;
    if (change.at.pos >= from.end && change.at.end <= node.pos && !apart(ts, change.at, node)) return true;
    return loopsAround(ts, node, fn).some(loop => !contains(loop, from) && contains(loop, change.at));
  });
  const termsOf = fact => new Set([fact.a, fact.b].filter(term => term !== "0"));
  // A term nothing in the function changes: 0, a name no assignment changes, the length of an array no name or call
  // in place changes, or a sum of those.
  const unchanging = term => atomsOf(term).every(part => part === "0" || ((part.startsWith("v:") || (part.startsWith("len:") && !part.includes("."))) && !all.some(change => change.name === rootOf(part) || change.name === part)));
  // How much a change to the let `name` adds to it, as the least and most: `name++`, `name = name + 2`, or
  // `name = name + (c ? 2 : 1)` with what is known inside the added value; nothing for any other value.
  const stepOf = (change, name) => {
    if (change.step !== undefined) return { low: change.step, high: change.step };
    if (change.value === undefined) return undefined;
    const next = linear(ts, change.value);
    if (next) return next.term === `v:${name}` ? { low: next.constant, high: next.constant } : undefined;
    const value = unwrap(ts, change.value);
    if (!ts.isBinaryExpression(value) || !ts.isIdentifier(unwrap(ts, value.left)) || unwrap(ts, value.left).text !== name) return undefined;
    const added = interval(context, fn, value.right, []);
    if (added.low === undefined || added.high === undefined) return undefined;
    if (value.operatorToken.kind === ts.SyntaxKind.PlusToken) return { low: added.low, high: added.high };
    if (value.operatorToken.kind === ts.SyntaxKind.MinusToken) return { low: -added.high, high: -added.low };
    return undefined;
  };
  const guarded = (list, from) => {
    for (const fact of list) if (!changedBetween(termsOf(fact), from)) facts.push(fact);
  };
  // What the function's contract and types say: its parameters never change (the assignment rule), so these hold everywhere.
  for (const text of annotationLines(ts, fn, source, "requires")) facts.push(...annotationFacts(ts, text).filter(fact => ![...termsOf(fact)].flatMap(atomsOf).some(term => all.some(change => change.name === rootOf(term) || change.name === term))).map(fact => ({ ...fact, from: { kind: "requires", text } })));
  for (const name of typedNat(context, fn)) facts.push({ a: "0", b: `v:${name}`, c: 0 });
  // A name a `//@ type nat` alias types is a Lean Nat too: a parameter of the function as callers give it, and a
  // binding whose every value the natural-number checks show is at least 0. A callback's parameter takes whatever
  // elements it is handed, whatever its annotation says, so it is none of these.
  const ownAliases = [];
  const walkOwn = at => {
    // A type's parameter names (`(input: Index) => number`) bind nothing at run time, as declaredNames reads them.
    if (ts.isTypeNode(at) || (at !== fn && (ts.isArrowFunction(at) || ts.isFunctionExpression(at) || ts.isFunctionDeclaration(at)))) return;
    if ((ts.isParameter(at) || ts.isVariableDeclaration(at)) && ts.isIdentifier(at.name) && leanType(context, fn, at.name.text, at.type) === "nat") ownAliases.push(at.name.text);
    ts.forEachChild(at, walkOwn);
  };
  walkOwn(fn);
  for (const name of ownAliases) facts.push({ a: "0", b: `v:${name}`, c: 0 });
  // Declarations: a const's value, a const array literal's length, and a let that only grows or only shrinks.
  const declarations = [];
  const walk = at => {
    if (ts.isVariableDeclaration(at) && ts.isIdentifier(at.name) && at.initializer) declarations.push(at);
    ts.forEachChild(at, walk);
  };
  walk(fn);
  for (const declaration of declarations) {
    const name = declaration.name.text;
    const list = declaration.parent;
    const isConst = ts.isVariableDeclarationList(list) && (list.flags & ts.NodeFlags.Const) !== 0;
    const mine = all.filter(change => change.name === name || change.name === `len:${name}`);
    const value = unwrap(ts, declaration.initializer);
    if (isConst && ts.isArrayLiteralExpression(value) && !value.elements.some(ts.isSpreadElement) && !mine.length) {
      facts.push({ a: `len:${name}`, b: "0", c: value.elements.length }, { a: "0", b: `len:${name}`, c: -value.elements.length });
    }
    const initial = linear(ts, value);
    // What the callee promises names its arguments as they were at the call: it holds at the read only while nothing
    // it names changes in between.
    if (isConst && ts.isCallExpression(value)) guarded(calleeFacts(context, value, `v:${name}`), declaration);
    // A const holds what it was given: at least 0 when lsc's Lean holds that as a natural number.
    if (isConst && natValued(context, value)) facts.push({ a: "0", b: `v:${name}`, c: 0 });
    if (isConst && initial) {
      if (!changedBetween(new Set([initial.term].filter(term => term !== "0")), declaration)) facts.push({ a: `v:${name}`, b: initial.term, c: initial.constant }, { a: initial.term, b: `v:${name}`, c: -initial.constant });
    } else if (isConst) {
      const range = interval(context, fn, value, []);
      if (range.low !== undefined) facts.push({ a: "0", b: `v:${name}`, c: -range.low });
      if (range.high !== undefined) facts.push({ a: `v:${name}`, b: "0", c: range.high });
    } else if (initial && unchanging(initial.term)) {
      // A let that starts at `t + c`, with t a term nothing in the function changes, stays at least that when each
      // change adds to it, and at most that when each takes from it.
      const steps = mine.map(change => stepOf(change, name));
      if (steps.every(step => step !== undefined && step.low >= 0)) facts.push({ a: initial.term, b: `v:${name}`, c: -initial.constant });
      if (steps.every(step => step !== undefined && step.high <= 0)) facts.push({ a: `v:${name}`, b: initial.term, c: initial.constant });
    }
  }
  // The conditions that dominate `node`, walking out to the function.
  for (let child = node, parent = node.parent; parent && child !== fn; child = parent, parent = parent.parent) {
    if (ts.isIfStatement(parent) && child !== parent.expression) {
      guarded(conditionFacts(ts, parent.expression, child === parent.thenStatement), parent.expression);
      const alias = aliasedCondition(ts, parent);
      if (alias) guarded(conditionFacts(ts, alias, child === parent.thenStatement), alias);
    }
    else if (ts.isConditionalExpression(parent) && child !== parent.condition) guarded(conditionFacts(ts, parent.condition, child === parent.whenTrue), parent.condition);
    else if (ts.isBinaryExpression(parent) && child === parent.right && parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) guarded(conditionFacts(ts, parent.left, true), parent.left);
    else if (ts.isBinaryExpression(parent) && child === parent.right && parent.operatorToken.kind === ts.SyntaxKind.BarBarToken) guarded(conditionFacts(ts, parent.left, false), parent.left);
    else if ((ts.isWhileStatement(parent) || ts.isForStatement(parent)) && child === parent.statement && (parent.expression ?? parent.condition) !== undefined) {
      // The loop's condition and its `//@ invariant` lines hold at the top of its body, each until something it names is written.
      guarded(conditionFacts(ts, parent.expression ?? parent.condition, true), parent.expression ?? parent.condition);
      const flag = ts.isWhileStatement(parent) ? loopFlag(ts, parent) : undefined;
      if (flag) guarded(conditionFacts(ts, flag, true), parent.expression);
      for (const text of loopInvariants(ts, parent, source)) guarded(annotationFacts(ts, text).map(fact => ({ ...fact, from: { kind: "invariant", text } })), parent.expression ?? parent.condition);
    }
    else if (ts.isBlock(parent)) {
      for (const statement of parent.statements) {
        if (statement === child) break;
        if (ts.isIfStatement(statement) && exits(ts, statement.thenStatement) && statement.elseStatement === undefined) guarded(conditionFacts(ts, statement.expression, false), statement);
        // A loop left only by its condition: right after it the condition is false and its `//@ invariant` lines hold,
        // each until something it names is written.
        else if ((ts.isWhileStatement(statement) || ts.isForStatement(statement)) && !leavesEarly(ts, statement)) {
          const condition = statement.expression ?? statement.condition;
          if (condition !== undefined) guarded(conditionFacts(ts, condition, false), statement);
          for (const text of loopInvariants(ts, statement, source)) guarded(annotationFacts(ts, text).map(fact => ({ ...fact, from: { kind: "invariant", text } })), statement);
        }
      }
    }
  }
  // `len:p` is a length only where p is a string or an array: a field of a record named `length` is a number like any
  // other, which may be negative. A fact about one that isn't, or about a sum that adds one, is dropped, and a length is
  // never negative.
  const isLength = term => atomsOf(term).every(part => !part.startsWith("len:") || sequencePath(context, fn, part.slice(4)));
  // A fact an annotation gives is left out while the check asks what a node rests on, and otherwise noted as used.
  const kept = facts.filter(fact => isLength(fact.a) && isLength(fact.b) && !(fact.from && context.excluded?.has(sourceKey(fact.from))));
  for (const fact of kept) if (fact.from) context.seen?.set(sourceKey(fact.from), fact.from);
  const terms = () => [...new Set([...kept.flatMap(fact => [fact.a, fact.b]), ...query].flatMap(term => [term, ...partsOf(term), ...atomsOf(term)]))];
  for (const term of terms()) if (term.startsWith("len:") && isLength(term)) kept.push({ a: "0", b: term, c: 0 });
  // A product `c * x`, x shown to be at least some L >= 0: at least c * L, at least x itself, at most c * U where x is
  // at most a constant U, and against another product by the same literal, `c * y`, as c times x against y. Integers
  // keep these in Lean and in JavaScript alike.
  const products = terms().filter(term => term.startsWith("mul:") && isLength(term));
  if (products.length) {
    const known = close(kept, terms());
    for (const product of products) {
      const { factor, base } = productParts(product);
      const low = -known("0", base);
      if (!(low >= 0)) continue;
      kept.push({ a: "0", b: product, c: -factor * low }, { a: base, b: product, c: 0 });
      const high = known(base, "0");
      if (Number.isFinite(high)) kept.push({ a: product, b: "0", c: factor * high });
      for (const other of products) {
        const parts = productParts(other);
        if (other === product || parts.factor !== factor || !(-known("0", parts.base) >= 0)) continue;
        const apart = known(base, parts.base);
        if (Number.isFinite(apart)) kept.push({ a: product, b: other, c: factor * apart });
      }
    }
  }
  // A sum `x + y` is at most and at least what x and y are added, and against another term that adds x (or is x), it
  // differs as y does from what that term adds.
  const sums = terms().filter(term => term.startsWith("sum:") && isLength(term));
  if (sums.length) {
    const everyTerm = terms();
    const known = close(kept, everyTerm);
    const without = (term, part) => {
      const parts = partsOf(term);
      parts.splice(parts.indexOf(part), 1);
      return parts[0] ?? "0";
    };
    for (const sum of sums) {
      const [x, y] = partsOf(sum);
      kept.push({ a: sum, b: "0", c: known(x, "0") + known(y, "0") }, { a: "0", b: sum, c: known("0", x) + known("0", y) });
      for (const other of everyTerm) {
        const shared = other === sum || other === "0" || !isLength(other) ? undefined : partsOf(sum).find(part => partsOf(other).includes(part));
        if (shared === undefined) continue;
        const [mine, theirs] = [without(sum, shared), without(other, shared)];
        kept.push({ a: sum, b: other, c: known(mine, theirs) }, { a: other, b: sum, c: known(theirs, mine) });
      }
    }
  }
  return close(kept, query);
}

/** The one key of an annotation a fact comes from: its kind, the callee whose it is, and its text. */
const sourceKey = from => `${from.kind}\u0000${from.callee ?? ""}\u0000${from.text}`;

/**
 * Whether `path` (`xs`, `p.items`) names a string or an array in `fn`: its first name is one of `fn`'s own parameters
 * or bindings (names are unique in a function) or a binding at the top of the file, and each field after it is read
 * through the checker's types.
 */
function sequencePath(context, fn, path) {
  const { ts, checker } = context;
  const [root, ...fields] = path.split(".");
  let declaration;
  const named = at => (ts.isParameter(at) || ts.isVariableDeclaration(at)) && ts.isIdentifier(at.name) && at.name.text === root;
  const walk = at => {
    // A type's parameter names (`(input: number) => number`) bind nothing at run time, as declaredNames reads them.
    if (declaration || ts.isTypeNode(at)) return;
    if (named(at)) declaration = at;
    else ts.forEachChild(at, walk);
  };
  walk(fn);
  for (const statement of declaration ? [] : context.source.statements) {
    if (ts.isVariableStatement(statement)) declaration ??= statement.declarationList.declarations.find(named);
  }
  if (!declaration) return false;
  let type = checker.getTypeAtLocation(declaration.name);
  for (const field of fields) {
    const property = type.getProperty(field);
    if (!property) return false;
    type = checker.getTypeOfSymbolAtLocation(property, declaration);
  }
  return sequenceType(context, type);
}

/** Whether `type` is a string or an array (a tuple, or a union of them, included). */
const sequenceType = (context, type) => type.isUnion()
  ? type.types.every(member => sequenceType(context, member))
  : (type.flags & context.ts.TypeFlags.StringLike) !== 0 || context.checker.isArrayType(type) || context.checker.isTupleType(type);

/**
 * What a call to a function of the file promises about its result, bound to `result`: each `//@ ensures` line of the
 * callee that is a comparison of `\\result` with constants and its parameters' lengths, read with the call's arguments
 * for the parameters. A clause about anything else promises nothing here.
 */
function calleeFacts(context, call, result) {
  const { ts, source } = context;
  if (!ts.isIdentifier(call.expression)) return [];
  const callee = context.declarationOf(call.expression);
  if (!callee || !ts.isFunctionDeclaration(callee) || !callee.body || callee.getSourceFile() !== source) return [];
  // A callee's ensures holds only where its requires did, which nothing here shows: a callee with one promises nothing.
  if (annotationLines(ts, callee, source, "requires").length) return [];
  const argument = new Map(callee.parameters.map((parameter, i) => [ts.isIdentifier(parameter.name) ? parameter.name.text : "", call.arguments[i] && pathOf(ts, call.arguments[i])]));
  const facts = [];
  for (const text of annotationLines(ts, callee, source, "ensures")) {
    if (!text.includes("\\result")) continue;
    const named = text.replace(/\\result\b/g, "__result");
    for (const fact of annotationFacts(ts, named)) {
      const rename = term => {
        if (term === "0") return term;
        if (term === "v:__result") return result;
        const path = term.startsWith("len:") ? argument.get(term.slice(4)) : undefined;
        return path === undefined ? undefined : `len:${path}`;
      };
      const [a, b] = [rename(fact.a), rename(fact.b)];
      if (a !== undefined && b !== undefined) facts.push({ ...fact, a, b, from: { kind: "ensures", text, callee: call.expression.text } });
    }
  }
  return facts;
}

/** The tightest `a - b <= c` the facts give, closed under adding two facts and under `a - b !== c` at a bound. */
function close(facts, query = []) {
  const terms = [...new Set(facts.flatMap(fact => [fact.a, fact.b]).concat("0", ...query))];
  const index = new Map(terms.map((term, i) => [term, i]));
  const n = terms.length;
  // The bound on terms[i] - terms[j], at i * n + j: 0 for a term and itself, Infinity (none) for the rest at first.
  const d = new Float64Array(n * n).fill(Infinity);
  for (let i = 0; i < n; i++) d[i * n + i] = 0;
  const apply = () => {
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (d[i * n + k] + d[k * n + j] < d[i * n + j]) d[i * n + j] = d[i * n + k] + d[k * n + j];
  };
  for (const fact of facts) if (!fact.ne) {
    const [i, j] = [index.get(fact.a), index.get(fact.b)];
    d[i * n + j] = Math.min(d[i * n + j], fact.c);
  }
  apply();
  let refined = false;
  for (const fact of facts) if (fact.ne) {
    const [i, j] = [index.get(fact.a), index.get(fact.b)];
    if (-d[j * n + i] === fact.c) { d[j * n + i] = -(fact.c + 1); refined = true; }
    if (d[i * n + j] === fact.c) { d[i * n + j] = fact.c - 1; refined = true; }
  }
  if (refined) apply();
  return (a, b) => {
    if (a === b) return 0;
    const [i, j] = [index.get(a), index.get(b)];
    return i === undefined || j === undefined ? Infinity : d[i * n + j];
  };
}

/** The values `node` can have at it, as far as constants and the conditions inside it tell. */
function interval(context, fn, node, outer) {
  const { ts } = context;
  node = unwrap(ts, node);
  const known = linear(ts, node);
  if (known && known.term === "0") return { low: known.constant, high: known.constant };
  if (ts.isConditionalExpression(node)) {
    const truth = interval(context, fn, node.whenTrue, [...outer, ...conditionFacts(ts, node.condition, true)]);
    const falsity = interval(context, fn, node.whenFalse, [...outer, ...conditionFacts(ts, node.condition, false)]);
    return {
      low: truth.low === undefined || falsity.low === undefined ? undefined : Math.min(truth.low, falsity.low),
      high: truth.high === undefined || falsity.high === undefined ? undefined : Math.max(truth.high, falsity.high),
    };
  }
  if (known) {
    const bound = close(outer);
    const low = -bound("0", known.term);
    const high = bound(known.term, "0");
    return { low: Number.isFinite(low) ? low + known.constant : undefined, high: Number.isFinite(high) ? high + known.constant : undefined };
  }
  return {};
}

/** `node` as terms, each added or taken away, and a constant, or nothing when a part of it isn't a term or a constant. */
function sum(ts, node, sign = 1, parts = { terms: [], constant: 0 }) {
  node = unwrap(ts, node);
  if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.PlusToken || node.operatorToken.kind === ts.SyntaxKind.MinusToken)) {
    return sum(ts, node.left, sign, parts) && sum(ts, node.right, node.operatorToken.kind === ts.SyntaxKind.MinusToken ? -sign : sign, parts);
  }
  const form = linear(ts, node);
  if (!form) return undefined;
  parts.constant += sign * form.constant;
  if (form.term !== "0") parts.terms.push({ term: form.term, sign });
  return parts;
}

/** `node` as `plus - minus + constant` over two terms, or nothing when it isn't one. */
function difference(ts, node) {
  node = unwrap(ts, node);
  if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.MinusToken) return undefined;
  const left = linear(ts, node.left);
  const right = linear(ts, node.right);
  return left && right ? { plus: left.term, minus: right.term, constant: left.constant - right.constant } : undefined;
}

/** Whether `index` is at least `least` (0 unless given), and below `array`'s length when one is given, where it is read. */
function inRange(context, index, array, least = 0) {
  const { ts } = context;
  const fn = context.outermostFunction(index) ?? context.functionOf(index);
  if (!fn) return false;
  const form = linear(ts, index);
  if (!form) {
    if (array !== undefined) return false;
    // A bound such as `text.length - suffix.length`: at least 0 when minus - plus <= constant.
    const split = difference(ts, index);
    if (split && factsAt(context, fn, index, [split.plus, split.minus])(split.minus, split.plus) <= split.constant - least) return true;
    // A sum such as `at + quote - 1`: at least its constant, each term added at its lowest and each taken away at its
    // highest, and one term taken from another at the least their difference can be. (Each subtraction inside it is
    // checked on its own, so Lean computes the same parts.)
    const parts = sum(ts, index);
    if (!parts) return false;
    const bound = factsAt(context, fn, index, parts.terms.map(part => part.term));
    const plus = parts.terms.filter(part => part.sign > 0);
    const minus = parts.terms.filter(part => part.sign < 0);
    let low = parts.constant;
    if (plus.length === 1 && minus.length === 1) low -= bound(minus[0].term, plus[0].term);
    else for (const part of parts.terms) low -= part.sign > 0 ? bound("0", part.term) : bound(part.term, "0");
    return low >= least;
  }
  const arrayPath = array === undefined ? undefined : pathOf(ts, array);
  if (array !== undefined && arrayPath === undefined) return false;
  const lengthTerm = arrayPath && `len:${arrayPath}`;
  const bound = factsAt(context, fn, index, [form.term, ...lengthTerm ? [lengthTerm] : []]);
  // index >= least: 0 - term <= constant - least.
  if (!(bound("0", form.term) <= form.constant - least)) return false;
  if (array === undefined) return true;
  // index < length: term - len <= -1 - constant.
  return bound(form.term, lengthTerm) <= -1 - form.constant;
}

// ── The rules, one per entry of faithful-subset.json ───────────────────────────────────────────────────────────────
//
// A rule gets a node of a kind its entry names and returns nothing to admit it with all its children checked, `{ walk }`
// to admit it with only those children checked (the rest are names or types, which compute nothing), why it refuses,
// or `false` when the node is another entry's (a module-scope statement for a function's entry, another operator).

const lscReadsNoCall = (ts, statement) => {
  // A node:test call on its own, in a SPOT file, with no `//@` in it: lsc 0.6.6 reads none of it.
  if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) return false;
  const callee = statement.expression.expression;
  return ts.isIdentifier(callee) && ["test", "it", "describe", "suite"].includes(callee.text);
};

const literalText = text => {
  for (const char of text) {
    const point = char.codePointAt(0);
    if (point > 0xffff || (point >= 0xd800 && point <= 0xdfff)) return `holds ${point > 0xffff ? "a character outside the BMP" : "a lone surrogate"}, which Lean's String counts as one character and JavaScript as two UTF-16 units`;
  }
  return undefined;
};

/** The node `node` is an operand of, past any parentheses around it, and the operand as that node holds it. */
const enclosing = (ts, node) => {
  let at = node;
  while (ts.isParenthesizedExpression(at.parent)) at = at.parent;
  return { parent: at.parent, operand: at };
};

const orderings = ts => [ts.SyntaxKind.LessThanToken, ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanToken, ts.SyntaxKind.GreaterThanEqualsToken];

/** Whether `node` is a string literal of one character outside the BMP: the bound an astral range may have. */
const astralBound = (ts, node) => ts.isStringLiteral(node) && [...node.text].length === 1 && node.text.codePointAt(0) > 0xffff;

/**
 * The ordering `comparison` puts a bound on: the other side of its astral bound (`c`), and whether the bound is below it
 * (`L <= c`, `L < c`, `c >= L`, `c > L`) or above it. Nothing when it isn't an ordering with one astral bound.
 */
function bounding(ts, comparison) {
  if (!ts.isBinaryExpression(comparison) || !orderings(ts).includes(comparison.operatorToken.kind)) return undefined;
  const [left, right] = [unwrap(ts, comparison.left), unwrap(ts, comparison.right)];
  if (astralBound(ts, left) === astralBound(ts, right)) return undefined;
  const less = comparison.operatorToken.kind === ts.SyntaxKind.LessThanToken || comparison.operatorToken.kind === ts.SyntaxKind.LessThanEqualsToken;
  return astralBound(ts, left) ? { c: right, below: less } : { c: left, below: !less };
}

/**
 * Why the string literal `node`, one character outside the BMP, isn't a bound of an astral range, or nothing when it is:
 * a pair `lo <= c && c <= hi` (each side `<` or `<=`, written either way round) of one string `c`, whose bounds are both
 * one character outside the BMP, joined by one `&&`. JavaScript orders strings by UTF-16 unit and lsc's Lean by code
 * point; the two orders agree on surrogate pairs, but a string that starts in U+E000 to U+FFFF is after every character
 * outside the BMP in JavaScript and before it in Lean. The pair is false for such a string in both, so it agrees on any
 * string with no lone surrogate; one comparison alone doesn't. False, the string-literal entry's, when `node` is no such
 * literal or sits in no comparison.
 */
function astralRange(ts, source, node) {
  if (!astralBound(ts, node)) return false;
  const { parent: comparison } = enclosing(ts, node);
  if (!ts.isBinaryExpression(comparison) || !(orderings(ts).includes(comparison.operatorToken.kind)
    || comparison.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken || comparison.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken)) return false;
  const why = "compares a string with a character outside the BMP, which the subset admits only as a bound of a range `lo <= c && c <= hi` (each side `<` or `<=`, either way round) whose two bounds are each one character outside the BMP: JavaScript orders strings by UTF-16 unit and lsc's Lean by code point, so one comparison alone differs for a string that starts in U+E000 to U+FFFF";
  const own = bounding(ts, comparison);
  const { parent: pair, operand } = enclosing(ts, comparison);
  if (!own || !ts.isBinaryExpression(pair) || pair.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) return why;
  const other = bounding(ts, unwrap(ts, pair.left === operand ? pair.right : pair.left));
  if (!other || other.below === own.below || unwrap(ts, other.c).getText(source) !== unwrap(ts, own.c).getText(source)) return why;
  return undefined;
}

const maxSafe = 2 ** 53 - 1;

/** Whether `node` is an argument of a call. */
const isArgument = (ts, node) => ts.isCallExpression(node.parent) && node.parent.arguments.includes(node);

/** Whether `node` is a bigint literal other than 0n, or one negated. */
const nonZeroBigint = (ts, node) => {
  node = unwrap(ts, node);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) node = unwrap(ts, node.operand);
  return ts.isBigIntLiteral(node) && !/^0+n$/.test(node.text);
};

/** Whether `node`'s value is only tested for truth: it is the operand of `!`, or an `if` or loop's whole condition. */
const testedOnly = (ts, node) => {
  const parent = node.parent;
  if (ts.isPrefixUnaryExpression(parent) && parent.operator === ts.SyntaxKind.ExclamationToken) return true;
  if ((ts.isIfStatement(parent) || ts.isWhileStatement(parent)) && parent.expression === node) return true;
  return false;
};

/** The literal `node` is compared with by `===` or `!==`, when it is. */
const comparedWith = (ts, node) => {
  const parent = node.parent;
  if (!ts.isBinaryExpression(parent)) return undefined;
  const op = parent.operatorToken.kind;
  if (op !== ts.SyntaxKind.EqualsEqualsEqualsToken && op !== ts.SyntaxKind.ExclamationEqualsEqualsToken) return undefined;
  const other = unwrap(ts, parent.left === node ? parent.right : parent.left);
  return ts.isStringLiteral(other) || ts.isNoSubstitutionTemplateLiteral(other) || ts.isNumericLiteral(other) || other.kind === ts.SyntaxKind.TrueKeyword || other.kind === ts.SyntaxKind.FalseKeyword ? other : undefined;
};

/** Whether `node`'s type is number, string or boolean itself, whose default in Lean is 0, "" or false. */
const plainType = (context, node) => ["number", "string", "boolean"].includes(context.checker.typeToString(context.typeOf(node)));

/**
 * The literal a function's `//@ ensures \\result === <literal>` line says `read` is, when the function returns `read`,
 * or a chain of field reads from it (`xs[0]!.reason`), as it is and that is a number, string or boolean: a proof of a
 * literal that isn't Lean's default shows Lean's read was in range (a record's default holds its fields' defaults), and
 * so is Node's. The clause holds only where it is proved, as a callee's ensures does for calleeFacts: lsc extracts
 * every function but a `//@ skip` one, and the trust gate fails a unit with an extracted function it has no proof of.
 * A `//@ skip` function's clause is never proved, as a refuted SPOT's must not be, so it bounds nothing. A literal of a
 * string-literal type is left out, as Lean's default of such a type is one of its members.
 */
function ensuredLiteral(context, read) {
  const { ts, source } = context;
  let returned = read;
  while (ts.isPropertyAccessExpression(returned.parent) && returned.parent.expression === returned && !returned.parent.questionDotToken && !ts.isCallExpression(returned.parent.parent)) returned = returned.parent;
  if (!ts.isReturnStatement(returned.parent) || !plainType(context, returned)) return undefined;
  const fn = context.functionOf(read);
  if (!fn || !ts.isFunctionDeclaration(fn)) return undefined;
  // As lsc's extract.ts reads `//@ skip` (hasLeadingDirective): on a line of a comment leading the declaration.
  if ((ts.getLeadingCommentRanges(source.text, fn.getFullStart()) ?? []).some(range => /^[ \t]*\/\/@ skip\b/m.test(source.text.slice(range.pos, range.end)))) return undefined;
  for (const text of annotationLines(ts, fn, source, "ensures")) {
    const match = /^\\result\s*===\s*(.+)$/.exec(text);
    const parsed = match && ts.createSourceFile("ensures.ts", `(${match[1]});`, ts.ScriptTarget.ESNext, true);
    const statement = parsed?.statements.length === 1 ? parsed.statements[0] : undefined;
    if (!statement || !ts.isExpressionStatement(statement)) continue;
    let literal = unwrap(ts, statement.expression);
    if (ts.isPrefixUnaryExpression(literal) && literal.operator === ts.SyntaxKind.MinusToken) literal = unwrap(ts, literal.operand);
    if (ts.isNumericLiteral(literal) || ts.isStringLiteral(literal) || ts.isNoSubstitutionTemplateLiteral(literal) || literal.kind === ts.SyntaxKind.TrueKeyword || literal.kind === ts.SyntaxKind.FalseKeyword) return literal;
    // String literals joined with +, `"gh-release-" + "shim"`: as a string literal of their text, for isLeanDefault.
    const joined = joinedText(ts, literal);
    if (joined !== undefined) return ts.factory.createStringLiteral(joined);
  }
  return undefined;
}

/** The text of string literals joined with `+`, or nothing for any other expression. */
function joinedText(ts, node) {
  node = unwrap(ts, node);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.PlusToken) return undefined;
  const [left, right] = [joinedText(ts, node.left), joinedText(ts, node.right)];
  return left === undefined || right === undefined ? undefined : left + right;
}

/**
 * Whether `read`, an element of `xs.slice(a, b)` (or `xs.slice(a)`) at a literal index k, is one of the slice's where
 * it is: `a` at least 0, and `a + k` below `b` and below xs's length.
 */
function sliceElementInRange(context, read) {
  const { ts, is } = context;
  const call = unwrap(ts, read.expression);
  if (!ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression) || call.expression.name.text !== "slice" || !is.array(call.expression.expression)) return false;
  const path = pathOf(ts, call.expression.expression);
  const index = linear(ts, read.argumentExpression);
  const [start, end] = call.arguments.map(bound => linear(ts, bound));
  if (path === undefined || !index || index.term !== "0" || index.constant < 0 || call.arguments.length < 1 || call.arguments.length > 2 || !start || (call.arguments.length === 2 && !end)) return false;
  const fn = context.outermostFunction(read) ?? context.functionOf(read);
  if (!fn) return false;
  const length = `len:${path}`;
  const bound = factsAt(context, fn, read, [start.term, length, ...end ? [end.term] : []]);
  const at = start.constant + index.constant;
  return bound("0", start.term) <= start.constant && bound(start.term, length) <= -1 - at && (!end || bound(start.term, end.term) <= end.constant - at - 1);
}

/** Lean's default for a literal's type, which an out-of-range read gives: 0, "" or false. */
const isLeanDefault = (ts, literal) => (ts.isNumericLiteral(literal) && Number(literal.text) === 0) || ((ts.isStringLiteral(literal) || ts.isNoSubstitutionTemplateLiteral(literal)) && literal.text === "") || literal.kind === ts.SyntaxKind.FalseKeyword;

const stringMethods = { slice: [1, 2], indexOf: [1, 1] };
const arrayMethods = { includes: [1, 1], join: [1, 1], concat: [1, 1], slice: [1, 2], some: [1, 1], every: [1, 1], push: [1, 1], pop: [0, 0] };
const mapMethods = { get: [1, 1], has: [1, 1], set: [2, 2] };
const setMethods = { has: [1, 1], add: [1, 1] };
/** Methods that change what they're called on: a statement of their own only, since lsc drops a change used as a value. */
const statementOnly = new Set(["push", "pop", "set", "add"]);

const rules = {
  // Module scope.
  "import": (node, { ts }) => node.importClause === undefined ? "imports a module only for what running it does, which lsc doesn't translate" : { walk: [] },
  "type-declaration": (node, { ts }) => atModuleScope(ts, node) ? { walk: [] } : "declares a type inside a function",
  "function-declaration": (node, context) => {
    const { ts, source } = context;
    if (!atModuleScope(ts, node)) return "is a function declared inside another function";
    if (!onlyModifiers(ts, node, [ts.SyntaxKind.ExportKeyword, ts.SyntaxKind.DeclareKeyword])) return "has a modifier other than export";
    if (node.asteriskToken) return "is a generator";
    if (node.typeParameters) return "has type parameters";
    if (!node.name) return "has no name";
    if (!node.body) {
      if (!hasModifier(ts, node, ts.SyntaxKind.DeclareKeyword)) return "has no body";
      // lsc writes a declare function as an opaque with its contract when a line of its text is an `//@ extern` directive in
      // lsc's own grammar and no `//@ skip` leads it. Only a comment leading it counts here, and every name its lines give
      // is the function's own.
      const comments = (ts.getLeadingCommentRanges(source.text, node.pos) ?? []).map(range => source.text.slice(range.pos, range.end));
      const named = comments.flatMap(comment => [...comment.matchAll(/^[ \t]*\/\/@ extern[ \t]+(\S+)/gm)].map(match => match[1]));
      return named.length && named.every(name => name === node.name.text) && !leadingDirective(ts, source, node, "skip") ? { walk: [] } : "is a declare function with no //@ extern contract";
    }
    // lsc writes a function as an opaque, translating none of its body, when a line of its own text, above it or in its
    // body, is an `//@ extern` directive in lsc's own grammar and no `//@ skip` leads it; the opaque takes the name the
    // first such line gives, or the function's own. The trust gate asks a TRUSTED comment of it.
    const text = node.getFullText(source);
    if (/^[ \t]*\/\/@ extern\b/m.test(text) && !leadingDirective(ts, source, node, "skip")) {
      const named = [...text.matchAll(/^[ \t]*\/\/@ extern[ \t]+(\S+)/gm)].map(match => match[1]);
      const other = named.find(name => name !== node.name.text);
      if (other !== undefined) return `has an \`//@ extern ${other}\` line, which names another function: lsc writes an opaque \`${other}\` of this function's signature and leaves \`${node.name.text}\` undefined`;
      return { walk: [] };
    }
    for (const parameter of node.parameters) {
      if (!ts.isIdentifier(parameter.name)) return `destructures parameter \`${parameter.name.getText(source)}\``;
      if (parameter.questionToken || parameter.dotDotDotToken || parameter.initializer) return `has an optional, rest or default parameter, \`${parameter.getText(source)}\``;
      if (parameter.name.text === "this") return "has a this parameter";
    }
    const local = declaredNames(ts, node);
    const outer = moduleNames(ts, source);
    const seen = new Set();
    for (const name of local) {
      if (seen.has(name)) return `binds \`${name}\` twice. lsc gives every binding in a function one scope (a bare block's \`const\` shadows the outer one for the rest of the function, a \`for\` counter the function's own name), so a name is bound once in a function`;
      if (outer.has(name)) return `binds \`${name}\`, a name the file binds at its top too. lsc can read the wrong one (a \`for\` counter named like a module \`const\` replaces it after the loop), so a function binds only names the file doesn't`;
      seen.add(name);
    }
    return { walk: [node.body] };
  },
  "module-const": (node, context) => {
    const { ts } = context;
    if (!atModuleScope(ts, node)) return false;
    if (!onlyModifiers(ts, node, [ts.SyntaxKind.ExportKeyword])) return "has a modifier other than export";
    const list = node.declarationList;
    if (!(list.flags & ts.NodeFlags.Const) || list.declarations.length !== 1) return "is a module-scope binding other than one const";
    const declaration = list.declarations[0];
    const value = declaration.initializer && unwrap(ts, declaration.initializer);
    const literal = value && (ts.isNumericLiteral(value) || ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value) || value.kind === ts.SyntaxKind.TrueKeyword || value.kind === ts.SyntaxKind.FalseKeyword || (ts.isPrefixUnaryExpression(value) && value.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(value.operand)));
    if (!ts.isIdentifier(declaration.name) || !literal) return "is a module-scope const that isn't a number, string or boolean literal, which lsc translates as a value that never changes";
    return { walk: [value] };
  },
  "test-call": (node, context) => {
    const { ts, source } = context;
    if (!atModuleScope(ts, node)) return false;
    if (!context.spot || !lscReadsNoCall(ts, node)) return "is a module-scope statement lsc may translate, other than a node:test call in a SPOT file";
    if (/\/\/@/.test(node.getFullText(source).slice(node.getFullText(source).indexOf(node.getText(source))))) return "is a node:test call with a //@ line in it, which lsc translates";
    const callee = node.expression.expression;
    const declaration = context.declarationOf(callee);
    if (!declaration || !ts.isImportSpecifier(declaration) || declaration.parent.parent.parent.moduleSpecifier.text !== "node:test") return "calls a test function that isn't node:test's";
    return { walk: [] };
  },

  // Statements in a function.
  "block": (node, { ts }) => {
    const parent = node.parent;
    const body = (ts.isFunctionDeclaration(parent) || ts.isArrowFunction(parent)) && parent.body === node;
    const branch = (ts.isIfStatement(parent) && (parent.thenStatement === node || parent.elseStatement === node)) || ((ts.isWhileStatement(parent) || ts.isForStatement(parent)) && parent.statement === node);
    return body || branch ? undefined : "is a block of its own. lsc flattens it into the function, so a binding in it shadows the outer one for the rest of the function. Move its statements out, renaming what it declares";
  },
  "return": (node, { ts }) => node.expression ? { walk: [node.expression] } : "returns no value",
  "if": (node, context) => context.is.boolean(node.expression) ? undefined : "tests a condition that isn't a boolean. Compare it explicitly",
  "while": (node, context) => context.is.boolean(node.expression) ? undefined : "tests a condition that isn't a boolean",
  "for": (node, context) => {
    const { ts } = context;
    const init = node.initializer;
    if (!init || !ts.isVariableDeclarationList(init) || !(init.flags & ts.NodeFlags.Let) || init.declarations.length !== 1 || !ts.isIdentifier(init.declarations[0].name) || !init.declarations[0].initializer) return "isn't `for (let i = …; …; …)` with one counter";
    if (!node.condition || !context.is.boolean(node.condition)) return "has no boolean condition";
    const counter = init.declarations[0].name.text;
    const step = node.incrementor && unwrap(context.ts, node.incrementor);
    const steps = step && (((ts.isPostfixUnaryExpression(step) || ts.isPrefixUnaryExpression(step)) && step.operator === ts.SyntaxKind.PlusPlusToken && ts.isIdentifier(step.operand) && step.operand.text === counter)
      || (ts.isBinaryExpression(step) && step.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(step.left) && step.left.text === counter));
    if (!steps) return "changes something other than its counter after each pass";
    return { walk: [init.declarations[0].initializer, node.condition, ts.isBinaryExpression(step) ? step.right : undefined, node.statement] };
  },
  "break": (node, { ts }) => {
    if (node.label) return "breaks to a label, which lsc doesn't translate";
    return loopOf(ts, node) ? { walk: [] } : "leaves something other than a while or for loop of its own function";
  },
  "continue": (node, { ts }) => {
    if (node.label) return "continues at a label, which lsc doesn't translate";
    return loopOf(ts, node) ? { walk: [] } : "goes on with something other than a while or for loop of its own function";
  },
  "local-declaration": (node, context) => {
    const { ts } = context;
    if (atModuleScope(ts, node)) return false;
    if (node.modifiers?.length) return "has a modifier";
    const list = node.declarationList;
    const scoped = list.flags & ts.NodeFlags.BlockScoped;
    if (scoped !== ts.NodeFlags.Const && scoped !== ts.NodeFlags.Let) return "is a var or a using, which lsc doesn't scope as TypeScript does";
    const walk = [];
    for (const declaration of list.declarations) {
      if (!ts.isIdentifier(declaration.name)) return `destructures \`${declaration.name.getText(context.source)}\``;
      if (!declaration.initializer) return `declares \`${declaration.name.text}\` with no value`;
      if (declaration.exclamationToken) return `declares \`${declaration.name.text}\` with \`!\``;
      if (natNames(context, node).has(declaration.name.text) && !natValued(context, declaration.initializer) && !inRange(context, declaration.initializer, undefined)) return `gives \`${declaration.name.text}\`, a \`//@ type … nat\` name, a value nothing shows is at least 0: lsc's Lean holds it as a natural number, which stops at 0`;
      walk.push(declaration.initializer);
    }
    return { walk };
  },
  "assignment": (node, context) => {
    const { ts } = context;
    if (atModuleScope(ts, node)) return false;
    const expression = unwrap(ts, node.expression);
    if (ts.isCallExpression(expression)) return { walk: [expression] };
    const stops = "lsc's Lean holds a `//@ type … nat` name as a natural number, so a value below 0 is 0 there and below 0 in JavaScript";
    if ((ts.isPostfixUnaryExpression(expression) || ts.isPrefixUnaryExpression(expression)) && (expression.operator === ts.SyntaxKind.PlusPlusToken || expression.operator === ts.SyntaxKind.MinusMinusToken)) {
      const why = localLet(context, expression.operand);
      if (why) return why;
      if (expression.operator === ts.SyntaxKind.MinusMinusToken && natNames(context, node).has(unwrap(ts, expression.operand).text) && !inRange(context, expression.operand, undefined, 1)) return `takes 1 from a natural-number name where nothing shows it is at least 1: ${stops}`;
      return { walk: [] };
    }
    if (!ts.isBinaryExpression(expression) || expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return "is an expression statement other than `name = value`, `name++` or a call";
    const why = localLet(context, expression.left);
    if (why) return why;
    if (natNames(context, node).has(unwrap(ts, expression.left).text) && !natValued(context, expression.right) && !inRange(context, expression.right, undefined)) return `gives a natural-number name a value nothing shows is at least 0: ${stops}`;
    return { walk: [expression.right] };
  },

  // Expressions.
  "identifier": (node, context) => {
    const { ts } = context;
    const declaration = context.declarationOf(node);
    if (node.text === "undefined" && declaration === undefined) return isOptionalSlot(context, node) ? undefined : "is undefined where the value isn't an optional number, string or boolean";
    if (!declaration) return "names nothing the file declares";
    if (declaration.getSourceFile() !== context.source) return "names something declared in another file";
    if (ts.isParameter(declaration) || ts.isFunctionDeclaration(declaration) || ts.isImportSpecifier(declaration) || ts.isImportClause(declaration) || ts.isNamespaceImport(declaration)) return undefined;
    if (ts.isVariableDeclaration(declaration)) return undefined;
    return "names a class, an enum, a namespace or another binding lsc doesn't translate as a value";
  },
  "number-literal": (node, { ts }) => {
    const value = literalValue(node);
    if (value === undefined) return "is spelled so that lsc reads it as another number than Node does: a legacy octal literal, which Node reads as octal (010 is 8) and lsc as decimal (10)";
    return Number.isInteger(value) && Math.abs(value) <= maxSafe ? undefined : "isn't an integer within ±(2^53 - 1): lsc translates a number as a Lean integer";
  },
  "astral-range": (node, { ts, source }) => astralRange(ts, source, node),
  "string-literal": node => literalText(node.text),
  "boolean-literal": () => undefined,
  "template": (node, context) => {
    const texts = [node.head.text, ...node.templateSpans.map(span => span.literal.text)];
    for (const text of texts) { const why = literalText(text); if (why) return why; }
    for (const span of node.templateSpans) if (!context.is.string(span.expression) && !context.is.number(span.expression)) return `puts \`${span.expression.getText(context.source)}\` in the text, which isn't a string or a number`;
    return { walk: node.templateSpans.map(span => span.expression) };
  },
  "arithmetic": (node, context) => {
    const { ts, is } = context;
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.PlusToken && (is.string(node.left) || is.string(node.right))) {
      return (is.string(node.left) || is.number(node.left)) && (is.string(node.right) || is.number(node.right)) ? { walk: [node.left, node.right] } : "adds a string to something that isn't a string or a number";
    }
    if (is.bigint(node.left) || is.bigint(node.right)) return false;
    if (op === ts.SyntaxKind.PercentToken) {
      const divisor = unwrap(ts, node.right);
      if (!is.number(node.left) || !ts.isNumericLiteral(divisor) || Number(divisor.text) === 0) return "takes a remainder by something other than a number literal that isn't 0: by 0, JavaScript gives NaN and lsc's Lean the dividend";
      return { walk: [node.left, node.right] };
    }
    if (op === ts.SyntaxKind.PlusToken || op === ts.SyntaxKind.MinusToken || op === ts.SyntaxKind.AsteriskToken) {
      if (!is.number(node.left) || !is.number(node.right)) return "does arithmetic on something that isn't a number";
      // `e - 0` is `e` in Lean, whether lsc types `e` as a Nat or an Int, as it is in Node: no subtraction stops at 0. The
      // rule admits only `0` as written, not another spelling of 0 such as 0.0 or 1e-400.
      const subtrahend = unwrap(ts, node.right);
      const minusZero = op === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(subtrahend) && subtrahend.getText(context.source) === "0";
      if (op === ts.SyntaxKind.MinusToken && !minusZero && !computedAsInt(context, node) && !inRange(context, node, undefined)) return "subtracts from a length or a `//@ type … nat` name where nothing shows the result is at least 0: lsc's Lean can compute it as a natural number, which stops at 0 (`s.length - 3 < 0` is false for \"ab\"), where JavaScript goes below it. Guard it with a comparison first (`if (s.length < 3) …`), or compare without subtracting (`s.length < 3`)";
      return { walk: [node.left, node.right] };
    }
    return false;
  },
  "comparison": (node, context) => {
    const { ts, is } = context;
    if (is.bigint(node.left) || is.bigint(node.right)) return false;
    const op = node.operatorToken.kind;
    const equality = op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsEqualsToken;
    const order = op === ts.SyntaxKind.LessThanToken || op === ts.SyntaxKind.LessThanEqualsToken || op === ts.SyntaxKind.GreaterThanToken || op === ts.SyntaxKind.GreaterThanEqualsToken;
    if (equality) {
      const undefinedSide = [node.left, node.right].find(side => ts.isIdentifier(unwrap(ts, side)) && unwrap(ts, side).text === "undefined");
      if (undefinedSide) return is.optional(otherSide(ts, undefinedSide)) ? { walk: [otherSide(ts, undefinedSide)] } : "compares with undefined something that isn't an optional number, string or boolean";
      const same = (is.number(node.left) && is.number(node.right)) || (is.string(node.left) && is.string(node.right)) || (is.boolean(node.left) && is.boolean(node.right));
      return same ? { walk: [node.left, node.right] } : "compares values that aren't both numbers, both strings or both booleans: lsc's `=` on anything else isn't JavaScript's `===`";
    }
    if (order) return (is.number(node.left) && is.number(node.right)) || (is.string(node.left) && is.string(node.right)) ? { walk: [node.left, node.right] } : "orders values that aren't both numbers or both strings";
    return false;
  },
  "logical": (node, context) => {
    const { ts, is } = context;
    const op = node.operatorToken.kind;
    if (op !== ts.SyntaxKind.AmpersandAmpersandToken && op !== ts.SyntaxKind.BarBarToken) return false;
    return is.boolean(node.left) && is.boolean(node.right) ? { walk: [node.left, node.right] } : "joins values that aren't both booleans: JavaScript's `&&` and `||` give back an operand, not a boolean";
  },
  "map-get-default": (node, context) => {
    const { ts, checker, typeOf, only } = context;
    if (node.operatorToken.kind !== ts.SyntaxKind.QuestionQuestionToken) return false;
    // lsc writes `m.get(k) ?? d` as `if m.contains k then m[k]! else d`, which is what Node computes when the Map holds
    // no undefined or null: a Map whose values are only numbers, only strings or only booleans.
    const read = unwrap(ts, node.left);
    const getter = ts.isCallExpression(read) ? read.expression : undefined;
    if (!getter || !ts.isPropertyAccessExpression(getter) || getter.questionDotToken || getter.name.text !== "get" || read.arguments.length !== 1 || !context.is.named(getter.expression, "Map")) {
      return "defaults something other than a Map's get with one key: lsc writes `??` only for that";
    }
    const map = typeOf(getter.expression);
    const value = map.objectFlags & ts.ObjectFlags.Reference ? checker.getTypeArguments(map)[1] : undefined;
    const mask = value && [ts.TypeFlags.NumberLike, ts.TypeFlags.StringLike, ts.TypeFlags.BooleanLike].find(flags => only(value, flags));
    if (!mask) return "defaults a Map whose values aren't only numbers, only strings or only booleans: a Map that can hold undefined or null gives the default in JavaScript where lsc's Lean gives what it holds";
    const fallback = unwrap(ts, node.right);
    const literal = ts.isNumericLiteral(fallback) || ts.isStringLiteral(fallback) || fallback.kind === ts.SyntaxKind.TrueKeyword || fallback.kind === ts.SyntaxKind.FalseKeyword
      || (ts.isPrefixUnaryExpression(fallback) && fallback.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(unwrap(ts, fallback.operand)));
    if (!literal && !ts.isIdentifier(fallback)) return "defaults to something other than a literal or a name";
    if (!only(typeOf(fallback), mask)) return "defaults to a value of another type than the Map's values";
    return { walk: [node.left, node.right] };
  },
  "unary": (node, context) => {
    const { ts } = context;
    if (node.operator === ts.SyntaxKind.ExclamationToken) return context.is.boolean(node.operand) ? undefined : "negates something that isn't a boolean";
    if (node.operator === ts.SyntaxKind.MinusToken) {
      if (context.is.bigint(node.operand)) return false;
      if (!context.is.number(node.operand)) return "negates something that isn't a number";
      if (isArgument(ts, node)) return "is a negative number as an argument, which lsc writes without its parentheses, so the Lean doesn't build. Bind it to a const first";
      // lsc writes `-` before its operand as it writes it, with no parentheses: `-(a - b)` becomes Lean's `-a - b`.
      const operand = unwrap(ts, node.operand);
      if (!ts.isIdentifier(operand) && !ts.isNumericLiteral(operand) && !ts.isPropertyAccessExpression(operand) && !ts.isElementAccessExpression(operand) && !ts.isCallExpression(operand)) {
        return "negates an expression, which lsc writes after the `-` with no parentheses, so Lean negates only its first part. Bind the expression to a const first, and negate the const";
      }
      return undefined;
    }
    return "uses an operator the subset doesn't admit";
  },
  "bigint-literal": (node, context) => /^(?:0|[1-9][0-9]*)n$/.test(node.getText(context.source)) ? undefined : "isn't a bigint literal written in decimal digits alone",
  "bigint-arithmetic": (node, context) => {
    const { ts, is } = context;
    const op = node.operatorToken.kind;
    const division = op === ts.SyntaxKind.SlashToken || op === ts.SyntaxKind.PercentToken;
    if (!division && op !== ts.SyntaxKind.PlusToken && op !== ts.SyntaxKind.MinusToken && op !== ts.SyntaxKind.AsteriskToken) return false;
    if (!is.bigint(node.left) && !is.bigint(node.right)) return false;
    if (!is.bigint(node.left) || !is.bigint(node.right)) return "does bigint arithmetic with something that isn't a bigint";
    // lsc writes / and % as Lean's Int.tdiv and Int.tmod, which truncate toward zero as JavaScript does; but by 0n
    // JavaScript throws a RangeError, where Lean gives 0 or the dividend.
    if (division && !nonZeroBigint(ts, node.right)) return "divides a bigint by something other than a bigint literal that isn't 0n: by 0n, JavaScript throws a RangeError, and lsc's Lean gives 0 for / and the dividend for %";
    if (op === ts.SyntaxKind.MinusToken && !computedAsInt(context, node) && !inRange(context, node, undefined)) return "subtracts bigints where nothing makes lsc's Lean compute an integer: it writes a bigint literal as a bare numeral, so `const d = 0n - 3n` is a natural number there, 0, where JavaScript gives -3n. Pass the result to a bigint parameter or return it, or subtract from a bigint parameter";
    return { walk: [node.left, node.right] };
  },
  "bigint-comparison": (node, context) => {
    const { ts, is } = context;
    if (!comparisons(ts).has(node.operatorToken.kind)) return false;
    if (!is.bigint(node.left) && !is.bigint(node.right)) return false;
    return is.bigint(node.left) && is.bigint(node.right) ? { walk: [node.left, node.right] } : "compares a bigint with something that isn't a bigint";
  },
  "bigint-negation": (node, context) => {
    const { ts } = context;
    if (node.operator !== ts.SyntaxKind.MinusToken || !context.is.bigint(node.operand)) return false;
    if (isArgument(ts, node)) return "is a negative bigint as an argument, which lsc writes without its parentheses where a number is one, so the Lean may not build. Bind it to a const first";
    // lsc writes `-` before its operand's Lean with no parentheses of the operand's own: `-(a - b)` becomes `(-a - b)`,
    // which Lean reads as `(-a) - b`, and `-(-2n)` becomes `--2`, which opens a comment. A name, a literal, a field, an
    // element or a call is safe there.
    const operand = unwrap(ts, node.operand);
    const atomic = ts.isIdentifier(operand) || ts.isBigIntLiteral(operand) || ts.isPropertyAccessExpression(operand) || ts.isElementAccessExpression(operand) || ts.isNonNullExpression(operand) || ts.isCallExpression(operand);
    return atomic ? undefined : "negates an expression that isn't a name, a literal, a field, an element or a call: lsc writes the `-` before it without parentheses around it, so `-(a - b)` becomes Lean's `(-a) - b`. Bind the expression to a const first, and negate that";
  },
  "conditional": (node, context) => context.is.boolean(node.condition) ? undefined : "tests a condition that isn't a boolean",
  "parenthesized": () => undefined,
  "property": (node, context) => {
    const { ts, is } = context;
    if (node.questionDotToken) return "reads with `?.`";
    const name = node.name.text;
    const receiver = node.expression;
    if (ts.isCallExpression(node.parent) && node.parent.expression === node) return filterOrMap(context, node.parent) === undefined ? methodCall(context, node.parent) : false;
    if (name === "length") return is.string(receiver) || is.array(receiver) ? { walk: [receiver] } : "reads length of something that isn't a string or an array";
    if (is.string(receiver) || is.array(receiver) || is.number(receiver) || is.boolean(receiver)) return `reads \`${name}\` of a string, array, number or boolean`;
    const symbol = context.checker.getSymbolAtLocation(node.name);
    const declarations = symbol?.declarations ?? [];
    if (!declarations.length || !declarations.every(declaration => ts.isPropertySignature(declaration) || ts.isPropertyAssignment(declaration) || ts.isShorthandPropertyAssignment(declaration))) return `reads \`${name}\`, which isn't a plain data field (an accessor, a method or a library property)`;
    return { walk: [receiver] };
  },
  "element-read": (node, context) => {
    const { ts, is } = context;
    if (node.questionDotToken) return "reads with `?.`";
    if (is.string(node.expression)) return "reads a character of a string with `[]`, which lsc writes as Lean's `s[i]!`, which doesn't build. Use `s.slice(i, i + 1)`";
    if (!is.array(node.expression)) return "reads an element of something that isn't an array";
    if (!is.number(node.argumentExpression)) return "reads an element at an index that isn't a number";
    // An out-of-range read is undefined in JavaScript and the element type's default (0, "" or false) in lsc's Lean.
    const read = ts.isNonNullExpression(node.parent) ? node.parent : node;
    if (inRange(context, node.argumentExpression, node.expression) || sliceElementInRange(context, node)) return { walk: [node.expression, node.argumentExpression] };
    // Past the end, Lean's read gives the default, which a test for truth or a literal tells apart as JavaScript's
    // undefined would be; a negative index is no such read, since Lean reads it as element 0.
    // Only for an element that is a number, a string or a boolean itself: Lean's default of a string-literal union is
    // its first member, which a test for truth or a literal doesn't tell apart.
    const nonNegative = inRange(context, node.argumentExpression, undefined);
    const plain = nonNegative && plainType(context, read);
    if (plain && is.boolean(read) && testedOnly(ts, read)) return { walk: [node.expression, node.argumentExpression] };
    const literal = plain && comparedWith(ts, read);
    if (literal && !isLeanDefault(ts, literal)) return { walk: [node.expression, node.argumentExpression] };
    // Returned as it is by a function whose ensures says the result is such a literal: a proof of that reads in range.
    const ensured = nonNegative && ensuredLiteral(context, read);
    if (ensured && !isLeanDefault(ts, ensured)) return { walk: [node.expression, node.argumentExpression] };
    return "reads an element where nothing shows the index is in range: out of range, JavaScript gives undefined and lsc's Lean the element type's default (0, \"\" or false). Guard the read with `i < xs.length` (an if, `&&`, a loop condition, an early return or a `//@ requires`), or compare the element with `===` to a literal that isn't 0, \"\" or false";
  },
  "non-null": (node, { ts }) => ts.isElementAccessExpression(unwrap(ts, node.expression)) ? undefined : "asserts a value isn't undefined, which lsc's Lean takes on trust",
  "call": (node, context) => {
    const { ts } = context;
    if (node.questionDotToken || node.typeArguments) return "calls with `?.` or type arguments";
    if (node.arguments.some(ts.isSpreadElement)) return "spreads arguments";
    const callee = node.expression;
    // Math.trunc is the math-trunc entry's to admit or refuse.
    if (mathCall(context, node) === "trunc") return false;

    // Math.floor is the math-floor entry's to admit or refuse.
    if (mathCall(context, node) === "floor") return false;
    if (ts.isPropertyAccessExpression(callee)) return { walk: [callee] };
    if (!ts.isIdentifier(callee)) return "calls something other than a named function";
    const declaration = context.declarationOf(callee);
    if (!declaration || declaration.getSourceFile() !== context.source) return "calls something the file doesn't declare";
    if (!ts.isFunctionDeclaration(declaration) && !ts.isImportSpecifier(declaration) && !ts.isImportClause(declaration)) return "calls a function value, not a function the file declares or imports";
    return { walk: node.arguments };
  },
  "array-literal": (node, context) => {
    const { ts } = context;
    for (const element of node.elements) if (ts.isSpreadElement(element) && !context.is.array(element.expression)) return "spreads something that isn't an array";
    return { walk: node.elements.map(element => ts.isSpreadElement(element) ? element.expression : element) };
  },
  "object-literal": (node, context) => {
    const { ts } = context;
    const walk = [];
    for (const property of node.properties) {
      if (ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) walk.push(property.initializer);
      else if (ts.isShorthandPropertyAssignment(property) && !property.objectAssignmentInitializer) walk.push(property.name);
      else return `has \`${property.getText(context.source)}\`, which isn't a plain \`name: value\` field`;
    }
    return { walk };
  },
  "new-collection": (node, context) => {
    const { ts } = context;
    if (!ts.isIdentifier(node.expression) || !["Map", "Set"].includes(node.expression.text) || context.declarationOf(node.expression)?.getSourceFile() === context.source) return "constructs something other than an empty Map or Set";
    return node.arguments === undefined || node.arguments.length === 0 ? { walk: [] } : "constructs a Map or Set from values";
  },
  "callback": (node, context) => {
    const { ts } = context;
    const call = node.parent;
    if (ts.isCallExpression(call) && call.arguments[0] === node && filterOrMap(context, call) !== undefined) return false;
    if (!ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression) || !["some", "every"].includes(call.expression.name.text) || !context.is.array(call.expression.expression)) return "is an arrow function other than a callback of an array's some or every";
    if (isAsync(ts, node)) return "is async, so it gives a promise, which JavaScript reads as true";
    if (node.parameters.length !== 1 || !ts.isIdentifier(node.parameters[0].name) || node.parameters[0].initializer || node.parameters[0].dotDotDotToken) return "takes other than one plain parameter";
    if (ts.isBlock(node.body)) return "has a block body";
    if (!context.is.boolean(node.body)) return "doesn't give a boolean";
    return { walk: [node.body] };
  },
  "filter-map": (node, context) => {
    const { ts, is } = context;
    if (ts.isArrowFunction(node)) {
      const call = node.parent;
      const method = ts.isCallExpression(call) && call.arguments[0] === node ? filterOrMap(context, call) : undefined;
      if (method === undefined) return false;
      if (isAsync(ts, node)) return `is async, so \`${method}\` gets a promise for each element, not the value lsc's Lean computes`;
      if (!onePlainParameter(ts, node)) return "takes other than one plain parameter: JavaScript hands a callback the element, its index and the array, and lsc's Lean the element alone";
      if (ts.isBlock(node.body)) return "has a block body";
      if (method === "filter" && !is.boolean(node.body)) return "doesn't give a boolean";
      return { walk: [node.body] };
    }
    const call = node.parent;
    const method = ts.isCallExpression(call) && call.expression === node ? filterOrMap(context, call) : undefined;
    if (method === undefined) return false;
    if (node.questionDotToken || call.arguments.length !== 1) return `calls \`${method}\` other than with one callback`;
    const callback = unwrap(ts, call.arguments[0]);
    if (ts.isArrowFunction(callback)) return { walk: [node.expression, callback] };
    const declaration = ts.isIdentifier(callback) ? context.declarationOf(callback) : undefined;
    if (!declaration || !ts.isFunctionDeclaration(declaration) || declaration.getSourceFile() !== context.source || !declaration.body) return `passes \`${method}\` something other than an arrow or a function the file declares`;
    if (isAsync(ts, declaration)) return `passes \`${method}\` an async function, which gives a promise for each element`;
    if (!onePlainParameter(ts, declaration)) return `passes \`${method}\` a function that takes other than one plain parameter: JavaScript hands it the element, its index and the array, and lsc's Lean the element alone`;
    if (method === "filter" && declaration.type?.kind !== ts.SyntaxKind.BooleanKeyword) return "passes `filter` a function that isn't declared to give a boolean";
    return { walk: [node.expression] };
  },
  "math-trunc": (node, context) => {
    if (mathCall(context, node) !== "trunc") return false;
    if (node.arguments.length !== 1 || !context.is.number(node.arguments[0])) return "calls `Math.trunc` other than on one number";
    if (!context.is.number(node)) return "calls `Math.trunc` where a declaration types its result as other than a number";
    // The subset's numbers are safe integers and it has no `/`, so the argument is whole, and lsc's Lean writes the call as the argument itself.
    return { walk: [node.arguments[0]] };
  },
  "math-floor": (node, context) => {
    const { ts } = context;
    if (mathCall(context, node) !== "floor") return false;
    const quotient = node.arguments.length === 1 ? unwrap(ts, node.arguments[0]) : undefined;
    if (!quotient || !ts.isBinaryExpression(quotient) || quotient.operatorToken.kind !== ts.SyntaxKind.SlashToken) return "calls `Math.floor` other than on one division, `n / k`";
    if (!context.is.number(node)) return "calls `Math.floor` where a declaration types its result as other than a number";
    if (!positiveLiteral(ts, quotient.right)) return "divides by something other than an integer literal above 0: lsc's Lean divides by 0 as 0, where JavaScript gives Infinity or NaN, and Lean's integer division rounds otherwise than Math.floor by a negative number";
    if (!natValued(context, quotient.left)) return "divides a number that nothing shows lsc's Lean holds as a natural number, so nothing shows it is at least 0";
    // lsc 0.6.19 writes Math.floor(n / k) by a positive literal as Lean's n / k, which floors as Math.floor does for n >= 0.
    return { walk: [quotient.left] };
  },
};

/** The method, `filter` or `map`, that `call` calls on an array; undefined for any other call. */
function filterOrMap(context, call) {
  const { ts, is } = context;
  const callee = call.expression;
  if (!ts.isPropertyAccessExpression(callee) || !["filter", "map"].includes(callee.name.text) || !is.array(callee.expression)) return undefined;
  return callee.name.text;
}

/** Whether the function `node` takes exactly one parameter, a plain name with no default or rest. */
const onePlainParameter = (ts, node) => node.parameters.length === 1 && ts.isIdentifier(node.parameters[0].name) && !node.parameters[0].initializer && !node.parameters[0].dotDotDotToken && !node.parameters[0].questionToken;

/** The member of the global Math that the call `node` calls, as `Math.<name>(…)`; undefined for any other call. */
function mathCall(context, node) {
  const { ts } = context;
  // A plain call only: lsc refuses an optional chain (`Math?.trunc(x)`, `Math.trunc?.(x)`), which the call and property
  // rules then name.
  if (!ts.isCallExpression(node) || node.questionDotToken || node.typeArguments || !ts.isPropertyAccessExpression(node.expression) || node.expression.questionDotToken) return undefined;
  const owner = node.expression.expression;
  if (!ts.isIdentifier(owner) || owner.text !== "Math") return undefined;
  // Only the global object's own Math: every declaration of the name is ambient, at the top of a declaration file that is
  // no module, so no import, parameter or local is it. Its value at run time is then the engine's own unless code
  // replaces it, which the backend's accessor check refuses anywhere in the program; the math-trunc rule checks the types.
  const declarations = context.checker.getSymbolAtLocation(owner)?.declarations ?? [];
  if (!declarations.length || !declarations.every(declaration => globalAmbient(ts, declaration))) return undefined;
  return node.expression.name.text;
}

/** Whether `declaration` is ambient at the top of a declaration file that is no module: a declaration of the global scope. */
const globalAmbient = (ts, declaration) => {
  const file = declaration.getSourceFile();
  return file.isDeclarationFile && !ts.isExternalModule(file) && ts.findAncestor(declaration.parent, ts.isModuleDeclaration) === undefined;
};

/** Whether `node` is an integer literal above 0 and at most 2^53 - 1. */
const positiveLiteral = (ts, node) => {
  const literal = unwrap(ts, node);
  // Read as lsc reads the literal's spelling (literalValue), so a legacy octal one is no such literal.
  const value = ts.isNumericLiteral(literal) ? literalValue(literal) : undefined;
  return value !== undefined && Number.isSafeInteger(value) && value > 0;
};

/** Whether a comment leading `node` is the directive `//@ <keyword>`, as lsc reads a declaration's leading directives. */
const leadingDirective = (ts, source, node, keyword) => (ts.getLeadingCommentRanges(source.text, node.pos) ?? [])
  .some(range => new RegExp(`^[ \\t]*//@ ${keyword}\\b`, "m").test(source.text.slice(range.pos, range.end)));

/** Whether the function `node` is declared async. */
const isAsync = (ts, node) => (node.modifiers ?? []).some(modifier => modifier.kind === ts.SyntaxKind.AsyncKeyword);

/** The other operand of the binary expression `node` is in. */
const otherSide = (ts, node) => {
  let at = node;
  while (ts.isParenthesizedExpression(at.parent)) at = at.parent;
  const parent = at.parent;
  return parent.left === at ? parent.right : parent.left;
};

/** Whether `node`, `undefined`, is a field's or a return's value where an optional number, string or boolean is expected. */
function isOptionalSlot(context, node) {
  const { ts, checker } = context;
  const expected = checker.getContextualType(node);
  if (!expected || !(expected.flags & ts.TypeFlags.Union)) return false;
  return expected.types.some(member => member.flags & ts.TypeFlags.Undefined) && expected.types.every(member => member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike));
}

/** Why `target` can't be assigned: it must name a `let` of its own function. */
function localLet(context, target) {
  const { ts } = context;
  target = unwrap(ts, target);
  if (!ts.isIdentifier(target)) return "assigns to something other than a name";
  const declaration = context.declarationOf(target);
  if (!declaration || !ts.isVariableDeclaration(declaration) || !(declaration.parent.flags & ts.NodeFlags.Let)) return `assigns to \`${target.text}\`, which isn't a let`;
  if (context.functionOf(declaration) !== context.functionOf(target)) return `assigns to \`${target.text}\`, a let of another function`;
  return undefined;
}

/** The names `node`'s function types as natural numbers: by a `//@ type … nat` line, or as a parameter or a binding of a `//@ type nat` alias. */
function natNames(context, node) {
  const fn = context.outermostFunction(node);
  return new Set(fn ? [...typedNat(context, fn), ...aliasNames(context, fn)] : []);
}

/**
 * The type a `//@ type` line of `fn` gives `name`, as the pinned lsc's extract.ts reads them: of the function's
 * annotations, then its first statement's, each `//@ type <name> <type>` of exactly two words whose type isn't
 * parenthesized sets it, so the last one counts; nothing when there is none.
 */
function typeLineOf(ts, fn, name) {
  let found;
  for (const text of annotationLines(ts, fn, fn.getSourceFile(), "type")) {
    const parts = text.split(/\s+/);
    if (parts.length === 2 && parts[0] === name && !parts[1].startsWith("(")) found = parts[1];
  }
  return found;
}

/**
 * How lsc's Lean types `name` of `fn` (a parameter, a binding, or `\\result`), whose TypeScript type is `type`:
 * `"nat"` or `"int"` when that is known, by its last `//@ type` line (`nat`, the name of a `//@ type nat` alias, or `int`)
 * or, with no such line, by whether `type` is a `//@ type nat` alias; `"other"` for any other line, which proves neither.
 */
function leanType(context, fn, name, type) {
  const line = typeLineOf(context.ts, fn, name);
  if (line === undefined) return natAliasOf(context, type) !== undefined ? "nat" : "int";
  if (line === "nat" || natAliasNamed(context, fn, line)) return "nat";
  return line === "int" ? "int" : "other";
}

/** The names a `//@ type` line of `fn` types as a natural number, `nat` or a `//@ type nat` alias, by its last line. */
function typedNat(context, fn) {
  const names = new Set(annotationLines(context.ts, fn, fn.getSourceFile(), "type").map(text => text.split(/\s+/)[0]));
  return [...names].filter(name => {
    const line = typeLineOf(context.ts, fn, name);
    return line !== undefined && (line === "nat" || natAliasNamed(context, fn, line));
  });
}


/**
 * The parameters and bindings of `fn`, its own and its inner functions', that a `//@ type nat` alias types, the file's or
 * an import's, unless a `//@ type` line of `fn` types them otherwise.
 */
function aliasNames(context, fn) {
  const { ts } = context;
  const found = [];
  const walk = at => {
    if (ts.isTypeNode(at)) return;
    // A name whose line proves neither stays a natural number where its alias says so, for the checks that refuse.
    const lean = (ts.isParameter(at) || ts.isVariableDeclaration(at)) && ts.isIdentifier(at.name) ? leanType(context, fn, at.name.text, at.type) : "int";
    if (lean === "nat" || (lean === "other" && natAliasOf(context, at.type))) found.push(at.name.text);
    ts.forEachChild(at, walk);
  };
  walk(fn);
  return found;
}

/**
 * Whether lsc's Lean holds `node` as a natural number, which is at least 0 there and, since each value given to a
 * natural-number name, field or result is checked where it is given (the declaration, assignment and arithmetic rules
 * here; lsc's Lean doesn't build one given an integer), the value JavaScript computes: a `//@ type … nat` name of the
 * function, a string's or an array's length, a field its record types `//@ type nat`, a call to a function of the file
 * whose `//@ type \result nat` types its result, a number literal at least 0, `+` and `*` of these and `?:` between two
 * of them, and Math.floor of one of them over an integer literal above 0. Subtraction is never one: it is the arithmetic
 * rule's.
 */
function natValued(context, node) {
  const { ts } = context;
  node = unwrap(ts, node);
  if (!context.is.number(node)) return false;
  if (ts.isNumericLiteral(node)) return Number(node.text) >= 0;
  if (ts.isIdentifier(node)) {
    if (natNames(context, node).has(node.text)) return true;
    const declaration = context.declarationOf(node);
    if (!declaration || !(ts.isParameter(declaration) || ts.isVariableDeclaration(declaration))) return false;
    // A const of the function holds the value it was given, which lsc's Lean types as that value's type.
    if (!(ts.isVariableDeclaration(declaration) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0 && declaration.initializer && context.functionOf(declaration) === context.functionOf(node))) return false;
    // Each const is followed once, however long the chain: one its own value reaches again gives no natural number.
    if (!context.natConsts.has(declaration)) {
      context.natConsts.set(declaration, false);
      context.natConsts.set(declaration, natValued(context, declaration.initializer));
    }
    return context.natConsts.get(declaration);
  }
  if (ts.isPropertyAccessExpression(node) && !node.questionDotToken) {
    if (node.name.text === "length") return context.is.string(node.expression) || context.is.array(node.expression);
    return natField(context, node);
  }
  if (mathCall(context, node) === "floor") {
    const quotient = node.arguments.length === 1 ? unwrap(ts, node.arguments[0]) : undefined;
    return !!quotient && ts.isBinaryExpression(quotient) && quotient.operatorToken.kind === ts.SyntaxKind.SlashToken && positiveLiteral(ts, quotient.right) && natValued(context, quotient.left);
  }
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
    const callee = context.declarationOf(node.expression);
    // A callee's result type holds only where its requires did, which nothing here shows: one with requires gives none.
    if (!callee || !ts.isFunctionDeclaration(callee) || callee.getSourceFile() !== context.source || annotationLines(ts, callee, context.source, "requires").length) return false;
    return leanType(context, callee, "\\result", callee.type) === "nat";
  }
  if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.PlusToken || node.operatorToken.kind === ts.SyntaxKind.AsteriskToken)) return natValued(context, node.left) && natValued(context, node.right);
  if (ts.isConditionalExpression(node)) return natValued(context, node.whenTrue) && natValued(context, node.whenFalse);
  return false;
}

/**
 * The type alias `type` names, through an import of it, when lsc's Lean declares it a Nat (natAliasDeclaration):
 * `//@ type nat` above `type Offset = number` makes `abbrev Offset := Nat`.
 */
function natAliasOf(context, type) {
  const { ts } = context;
  if (!type || !ts.isTypeReferenceNode(type) || !ts.isIdentifier(type.typeName) || type.typeArguments) return undefined;
  let symbol = context.checker.getSymbolAtLocation(type.typeName);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = context.checker.getAliasedSymbol(symbol);
  const declaration = symbol?.declarations?.length === 1 ? symbol.declarations[0] : undefined;
  return declaration && natAliasDeclaration(context, declaration) ? declaration : undefined;
}

/**
 * Whether lsc's Lean declares the alias `declaration` a Nat. Its first `//@ type` annotation, read as extract.ts's
 * parseAnnotation and firstAnnotExpr read it, replaces whatever TypeScript type it has (`type A = 1 | 2` included): the
 * alias is a Nat when that annotation is `nat`, or names an alias that is one (`//@ type Index`). With no annotation
 * lsc's Lean makes no alias a Nat.
 */
function natAliasDeclaration(context, declaration, seen = new Set()) {
  const { ts } = context;
  if (!ts.isTypeAliasDeclaration(declaration) || seen.has(declaration)) return false;
  const text = declaration.getSourceFile().text;
  const first = (ts.getLeadingCommentRanges(text, declaration.getFullStart()) ?? []).map(range => /^\/\/@ type (.*)$/.exec(text.slice(range.pos, range.end).trim())).find(match => match);
  const type = first?.[1].trim();
  return type === "nat" || (type !== undefined && natAliasNamed(context, declaration, type, new Set([...seen, declaration])));
}

/** Whether `name` names, in the file of `node`, a `//@ type nat` alias: the file's own, or one it imports. */
function natAliasNamed(context, node, name, seen = new Set()) {
  const { ts } = context;
  for (const statement of node.getSourceFile().statements) {
    if (ts.isTypeAliasDeclaration(statement) && statement.name.text === name) return natAliasDeclaration(context, statement, seen);
    const bindings = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : undefined;
    const specifier = bindings && ts.isNamedImports(bindings) ? bindings.elements.find(element => element.name.text === name) : undefined;
    if (specifier) {
      let symbol = context.checker.getSymbolAtLocation(specifier.name);
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = context.checker.getAliasedSymbol(symbol);
      const declaration = symbol?.declarations?.length === 1 ? symbol.declarations[0] : undefined;
      return !!declaration && natAliasDeclaration(context, declaration, seen);
    }
  }
  return false;
}

/**
 * Whether the field `read` reads is one its record types `//@ type nat`, as lsc reads a field's type: the comment after
 * it, `end: number; //@ type nat`. (A field of a `//@ type nat` alias lsc's Lean declares an integer.)
 */
function natField(context, read) {
  const { ts } = context;
  const symbol = context.checker.getSymbolAtLocation(read.name);
  const declarations = symbol?.declarations ?? [];
  if (declarations.length !== 1 || !ts.isPropertySignature(declarations[0])) return false;
  const text = declarations[0].getSourceFile().text;
  // As extract.ts's fieldTypeOverride reads it: the first `//@ type <word>` in the trailing comments, joined.
  const trailing = (ts.getTrailingCommentRanges(text, declarations[0].end) ?? []).map(range => text.slice(range.pos, range.end)).join(" ");
  const type = /\/\/@ type (\w+)/.exec(trailing)?.[1];
  return type === "nat" || (type !== undefined && natAliasNamed(context, declarations[0], type));
}

const arithmetic = ts => new Set([ts.SyntaxKind.PlusToken, ts.SyntaxKind.MinusToken, ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken, ts.SyntaxKind.PercentToken]);
const comparisons = ts => new Set([ts.SyntaxKind.LessThanToken, ts.SyntaxKind.LessThanEqualsToken, ts.SyntaxKind.GreaterThanToken, ts.SyntaxKind.GreaterThanEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken]);

/**
 * Whether lsc's Lean computes the subtraction `node` on integers: the arithmetic and comparisons around it, which Lean
 * elaborates as one, have a leaf Lean holds as an integer (a number parameter, an element of a number array, a number
 * field, a call that gives an integer, or a name bound to one of these). Otherwise every leaf may be a natural number (a
 * length, a literal, a name bound to one), and Lean's subtraction stops at 0.
 */
function computedAsInt(context, node) {
  const { ts } = context;
  let root = node;
  let choice = false;
  for (;;) {
    const parent = root.parent;
    if (ts.isParenthesizedExpression(parent)) { root = parent; continue; }
    // A branch of `?:` is elaborated at the type the whole `?:` is expected to have. But a `?:` that is an operand of
    // arithmetic, a comparison or a negation is one of their leaves to Lean, elaborated from its own branches first (a
    // natural number when one is), so past a `?:` only parentheses and another `?:` carry the expected type to it.
    if (ts.isConditionalExpression(parent) && root !== parent.condition) { root = parent; choice = true; continue; }
    if (choice) break;
    if (ts.isPrefixUnaryExpression(parent) && parent.operator === ts.SyntaxKind.MinusToken) { root = parent; continue; }
    if (ts.isBinaryExpression(parent) && (arithmetic(ts).has(parent.operatorToken.kind) || comparisons(ts).has(parent.operatorToken.kind)) && context.is.integer(parent.left) && context.is.integer(parent.right)) { root = parent; continue; }
    break;
  }
  const nat = natNames(context, node);
  if (hasIntLeaf(context, root, nat, 0)) return true;
  // Lean elaborates the arithmetic at the integer it is expected to give: a number function's return, a bound of a
  // string's slice (JSString.slice takes integers), or an argument for a number parameter of a function of the file
  // that no `//@ type … nat` line types.
  const parent = root.parent;
  if (ts.isCallExpression(parent) && parent.arguments.includes(root) && ts.isPropertyAccessExpression(parent.expression) && parent.expression.name.text === "slice" && context.is.string(parent.expression.expression)) return true;
  if (ts.isReturnStatement(parent)) {
    const fn = context.functionOf(parent);
    return !!fn && ts.isFunctionDeclaration(fn) && context.is.integer(parent.expression) && leanType(context, fn, "\\result", fn.type) === "int";
  }
  // A let's value, and a value given to a let: in a method lsc writes each let with its type, `let mut x : Int`, unless
  // a `//@ type … nat` line types it. A const it writes with none, `let x := …`, and so it writes every binding of a
  // `//@ pure` function, which it lowers to a definition: neither is one.
  const letTarget = target => {
    const declaration = ts.isIdentifier(target) ? context.declarationOf(target) : undefined;
    if (!declaration || !ts.isVariableDeclaration(declaration) || (declaration.parent.flags & ts.NodeFlags.Let) === 0) return false;
    const fn = context.functionOf(declaration);
    if (!fn || !ts.isFunctionDeclaration(fn) || pureMarked(ts, fn, context.source)) return false;
    return ts.isIdentifier(declaration.name) && context.is.number(declaration.name) && !nat.has(declaration.name.text) && !natAliasOf(context, declaration.type);
  };
  if (ts.isVariableDeclaration(parent) && parent.initializer === root) return letTarget(parent.name);
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && parent.right === root) return letTarget(unwrap(ts, parent.left));
  if (ts.isCallExpression(parent) && parent.arguments.includes(root) && ts.isIdentifier(parent.expression)) {
    // The function called, through an import of it when it is one.
    let symbol = context.checker.getSymbolAtLocation(parent.expression);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = context.checker.getAliasedSymbol(symbol);
    const callee = symbol?.declarations?.length === 1 ? symbol.declarations[0] : undefined;
    const parameter = callee && ts.isFunctionDeclaration(callee) ? callee.parameters[parent.arguments.indexOf(root)] : undefined;
    return !!parameter && ts.isIdentifier(parameter.name) && context.is.integer(parameter.name) && leanType(context, callee, parameter.name.text, parameter.type) === "int";
  }
  return false;
}

function hasIntLeaf(context, node, nat, depth) {
  const { ts } = context;
  node = unwrap(ts, node);
  if (depth > 8) return false;
  if (ts.isBinaryExpression(node) && (arithmetic(ts).has(node.operatorToken.kind) || comparisons(ts).has(node.operatorToken.kind))) return hasIntLeaf(context, node.left, nat, depth) || hasIntLeaf(context, node.right, nat, depth);
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) return hasIntLeaf(context, node.operand, nat, depth);
  if (ts.isConditionalExpression(node)) return hasIntLeaf(context, node.whenTrue, nat, depth) && hasIntLeaf(context, node.whenFalse, nat, depth);
  return isIntLeaf(context, node, nat, depth);
}

/** Whether lsc's Lean holds the leaf `node` as an integer, never a natural number. */
function isIntLeaf(context, node, nat, depth) {
  const { ts } = context;
  node = unwrap(ts, node);
  if (ts.isNonNullExpression(node)) node = unwrap(ts, node.expression);
  if (!context.is.integer(node)) return false;
  if (ts.isNumericLiteral(node) || ts.isBigIntLiteral(node)) return false;
  // A field is an integer when lsc's Lean declares it one: a field of a named record type (an interface or a type alias,
  // which lsc writes as a structure with each field's type), or of a parameter. An array's element is one only read from
  // a parameter, which lsc's Lean gives its declared type: a local array has no type written on it, so `[1]` is an array
  // of natural numbers there.
  if (ts.isPropertyAccessExpression(node)) return node.name.text !== "length" && !context.is.string(node.expression) && !context.is.array(node.expression) && !natField(context, node) && (fromParameter(context, node.expression) || namedRecord(context, node.expression));
  if (ts.isElementAccessExpression(node)) return context.is.array(node.expression) && fromParameter(context, node.expression) && integerElements(context, node.expression);
  if (ts.isCallExpression(node)) {
    if (ts.isPropertyAccessExpression(node.expression)) return node.expression.name.text === "indexOf";
    const callee = context.declarationOf(node.expression);
    return !!callee && ts.isFunctionDeclaration(callee) && callee.getSourceFile() === context.source && leanType(context, callee, "\\result", callee.type) === "int";
  }
  if (!ts.isIdentifier(node) || nat.has(node.text)) return false;
  const declaration = context.declarationOf(node);
  if (!declaration || ((ts.isParameter(declaration) || ts.isVariableDeclaration(declaration)) && natAliasOf(context, declaration.type))) return false;
  // A parameter of the function itself; a callback's takes its type from the array, which may hold natural numbers.
  if (ts.isParameter(declaration)) return ts.isFunctionDeclaration(declaration.parent);
  if (ts.isVariableDeclaration(declaration) && declaration.initializer) {
    if (!hasIntLeaf(context, declaration.initializer, nat, depth + 1)) return false;
    // A let is an integer only when every value it is given is.
    const fn = context.outermostFunction(declaration);
    return !fn || changes(ts, fn).filter(change => change.name === node.text).every(change => change.value !== undefined && hasIntLeaf(context, change.value, nat, depth + 1));
  }
  return false;
}

/** Whether `node`'s type is a record the file names: an interface, or a type alias of an object type. */
function namedRecord(context, node) {
  const { ts } = context;
  const type = context.typeOf(node);
  const symbol = type.aliasSymbol ?? type.getSymbol?.() ?? type.symbol;
  return (symbol?.declarations ?? []).some(declaration => ts.isInterfaceDeclaration(declaration) || (ts.isTypeAliasDeclaration(declaration) && ts.isTypeLiteralNode(declaration.type)));
}

/**
 * Whether lsc's Lean holds the elements of the array `node` names as integers: the parameter or field it is declares it
 * `number[]`, `readonly number[]`, `Array<number>` or `ReadonlyArray<number>`, with no `//@ type` line about it. An alias
 * of number is no integer there: `//@ type nat` above `type Offset = number` makes `Offset[]` lsc's `Array Offset`, an
 * array of natural numbers.
 */
function integerElements(context, node) {
  const { ts } = context;
  node = unwrap(ts, node);
  const symbol = context.checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node);
  const declaration = symbol?.declarations?.length === 1 ? symbol.declarations[0] : undefined;
  if (!declaration || !(ts.isParameter(declaration) || ts.isPropertySignature(declaration)) || !declaration.type || !ts.isIdentifier(declaration.name)) return false;
  let type = declaration.type;
  if (ts.isTypeOperatorNode(type) && type.operator === ts.SyntaxKind.ReadonlyKeyword) type = type.type;
  const element = ts.isArrayTypeNode(type) ? type.elementType
    : ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && ["Array", "ReadonlyArray"].includes(type.typeName.text) && type.typeArguments?.length === 1 ? type.typeArguments[0] : undefined;
  if (element?.kind !== ts.SyntaxKind.NumberKeyword) return false;
  const file = declaration.getSourceFile();
  if (ts.isPropertySignature(declaration)) return !(ts.getTrailingCommentRanges(file.text, declaration.end) ?? []).some(range => /^\/\/@/.test(file.text.slice(range.pos, range.end).trim()));
  return !annotationLines(ts, declaration.parent, file, "type").some(text => text.split(/\s+/)[0] === declaration.name.text);
}

/** Whether `node` is a parameter of a function declaration, or a field read from one (`p.items`). */
function fromParameter(context, node) {
  const { ts } = context;
  node = unwrap(ts, node);
  if (ts.isPropertyAccessExpression(node) && !node.questionDotToken) return fromParameter(context, node.expression);
  if (!ts.isIdentifier(node)) return false;
  const declaration = context.declarationOf(node);
  return !!declaration && ts.isParameter(declaration) && ts.isFunctionDeclaration(declaration.parent);
}

/**
 * Whether `node` reads, anywhere in it, an element of an array whose elements may be undefined or null. lsc writes such
 * an element as an Option by the array's declared element type, which neither a range check nor `!` changes, though
 * the element read's own type, as `typeOf` gives it, has undefined taken out.
 */
function optionalElement(context, node) {
  const { ts, checker } = context;
  const visit = at => {
    if (ts.isElementAccessExpression(at)) {
      const array = checker.getTypeAtLocation(at.expression);
      const element = checker.isArrayType(array) ? checker.getTypeArguments(array)[0] : checker.getTypeAtLocation(at);
      const members = element && element.flags & ts.TypeFlags.Union ? element.types : [element];
      if (members.some(member => member && member.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null))) return true;
    }
    return ts.forEachChild(at, visit);
  };
  return visit(node) === true;
}

/** Whether a method call is one the subset admits, by what it is called on. */
function methodCall(context, call) {
  const { ts, is } = context;
  const access = call.expression;
  const name = access.name.text;
  const receiver = access.expression;
  const table = is.string(receiver) ? stringMethods : is.array(receiver) ? arrayMethods : is.named(receiver, "Map") ? mapMethods : is.named(receiver, "Set") ? setMethods : undefined;
  if (!table) return `calls \`${name}\` on something that isn't a string, an array, a Map or a Set`;
  if (!Object.hasOwn(table, name)) return `calls \`${name}\`, a method the subset doesn't admit on ${is.string(receiver) ? "a string" : is.array(receiver) ? "an array" : "a Map or Set"}`;
  const [least, most] = table[name];
  if (call.arguments.length < least || call.arguments.length > most) return `calls \`${name}\` with ${call.arguments.length} argument(s)`;
  if (statementOnly.has(name) && !ts.isExpressionStatement(call.parent)) return `uses \`${name}\`'s change as a value, which lsc drops: make the call a statement of its own`;
  if (statementOnly.has(name)) {
    const target = unwrap(ts, receiver);
    const declaration = ts.isIdentifier(target) ? context.declarationOf(target) : undefined;
    const value = declaration && ts.isVariableDeclaration(declaration) && declaration.initializer && unwrap(ts, declaration.initializer);
    const fresh = value && (ts.isArrayLiteralExpression(value) || ts.isNewExpression(value)) && context.outermostFunction(declaration) === context.outermostFunction(call);
    // lsc writes pop as `if xs.size > 0 then xs.extract 0 (xs.size - 1) else xs`, JavaScript's pop on an array no other
    // name reaches: a const, which nothing binds to another array after it is made.
    if (fresh && name === "pop" && !(declaration.parent.flags & ts.NodeFlags.Const)) return `pops \`${receiver.getText(context.source)}\`, a let, which may hold another array by then: pop only a \`const\` the function binds to \`[]\``;
    if (!fresh) return `changes \`${receiver.getText(context.source)}\` with \`${name}\`, which isn't an array, Map or Set the function makes itself: lsc's Lean changes a copy, so every other name for it keeps the old value. Change only a \`const\` or \`let\` the function binds to \`[]\`, \`new Map()\` or \`new Set()\``;
  }
  // A string's slice is JSString.slice, which counts a negative bound back from the end and keeps every bound inside
  // the string, as JavaScript does; an array's is Array.extract, whose bounds are natural numbers.
  if (name === "slice" && table === stringMethods) for (const bound of call.arguments) if (!is.number(bound) || optionalElement(context, bound)) return `slices a string at \`${bound.getText(context.source)}\`, which isn't a number or reads an element of an array of optional numbers: JSString.slice takes an integer there, and lsc's Lean for undefined, an optional number or such an element doesn't build`;
  if (name === "slice" && table === arrayMethods) for (const bound of call.arguments) if (!inRange(context, bound, undefined)) return `slices an array at \`${bound.getText(context.source)}\`, which nothing shows is at least 0: lsc's Lean counts a negative bound as 0, and JavaScript counts it back from the end. Guard it, or compute a bound that can't be negative`;
  if (name === "includes" || name === "indexOf") for (const argument of call.arguments) if (!is.primitive(argument)) return `looks for \`${argument.getText(context.source)}\`, which isn't a number, string or boolean`;
  // lsc's Lean compares a Map's keys and a Set's elements by value, and JavaScript by reference past the primitives.
  if (table === mapMethods || table === setMethods) if (call.arguments[0] && !is.primitive(call.arguments[0])) return `keys a Map or Set by \`${call.arguments[0].getText(context.source)}\`, which isn't a number, string or boolean: lsc's Lean compares it by value, and JavaScript by reference`;
  return { walk: [receiver, ...call.arguments] };
}

// ── Clauses: the `//@` lines lsc reads, from its own typed IR ──────────────────────────────────────────────────────
//
// lsc parses a clause itself, so the clauses are read from what it parsed: `lsc info --typed --bodies`, its typed IR,
// with lsc's own types. A clause is a Lean Prop, so a read lsc translates unfaithfully changes what the clause says, not
// what the code computes: `xs[0] === ""` holds in Lean for an empty array, and a length minus a number stops at 0. The
// clause entries of faithful-subset.json constrain those reads; a clause is guarded by what comes before a read in it
// (the left of `==>` or `&&`, a quantifier's bound), by the function's requires, and by the other clauses of its group
// (the ensures together, a loop's invariants together), which the proof holds all at once. A path of fields, of
// elements at linear indices and of calls of spec functions (`backends[j].claims`, `dashFrom(parts, 0)`) is a term, and
// its length one too, and one lsc types as a natural number is never negative, as a length and a name of that type
// aren't. A sum on the smaller side of a comparison bounds each summand whose partner is never negative. A clause of
// the group or a requires of the form `forall(x, guard ==> body)`, or `outer ==> forall(x, guard ==> body)`, gives its
// body at each number name of the clause a read is in, where the guard and the outer guard hold of that name. A
// biconditional `b <==> E` before a read, or in the group, gives E's facts where b's hold and the facts of E's negation
// where b's negation's hold, when a list of facts says exactly what b's truth is (as `\result.hasRepo`, or a comparison
// of two `term + constant`s); reading b at the read is then reading E. A type that names a number type is read as that
// type, as lsc's `abbrev` does. `decreases` is a measure, read only while the loop runs, and isn't checked.

/** An IR expression as `term + constant`, or nothing. */
function irLinear(e) {
  if (!e) return undefined;
  if (e.kind === "num") return { term: "0", constant: e.value };
  if (e.kind === "var") return { term: `v:${e.name}`, constant: 0 };
  // An element, a field or a call whose path is a term, and whose value lsc types as a number, is a term of its own:
  // `n:` for a natural number, which is never negative, as a length isn't, and `v:` for an integer.
  if ((e.kind === "index" || e.kind === "call" || (e.kind === "field" && !(e.field === "length" && ["array", "string"].includes(e.obj.ty?.kind)))) && ["int", "nat"].includes(e.ty?.kind) && irPath(e) !== undefined) return { term: `${e.ty.kind === "nat" ? "n" : "v"}:${irPath(e)}`, constant: 0 };
  if (e.kind === "unop" && e.op === "-" && e.expr.kind === "num") return { term: "0", constant: -e.expr.value };
  // Only a string's or an array's length is one, never negative: a record's field named length is a number like any other.
  if (e.kind === "field" && e.field === "length" && ["array", "string"].includes(e.obj.ty?.kind) && irPath(e.obj) !== undefined) return { term: `len:${irPath(e.obj)}`, constant: 0 };
  if (e.kind === "binop" && (e.op === "+" || e.op === "-")) {
    const left = irLinear(e.left);
    const right = irLinear(e.right);
    if (!left || !right) return undefined;
    const sign = e.op === "+" ? 1 : -1;
    if (right.term === "0") return { term: left.term, constant: left.constant + sign * right.constant };
    if (left.term === "0" && sign === 1) return { term: right.term, constant: left.constant + right.constant };
  }
  return undefined;
}

/** A name or a chain of field reads and element reads at linear indices from one, as text. */
function irPath(e) {
  if (e.kind === "var") return e.name;
  if (e.kind === "field") {
    const base = irPath(e.obj);
    return base === undefined ? undefined : `${base}.${e.field}`;
  }
  if (e.kind === "index") {
    const base = irPath(e.obj);
    const index = irLinear(e.idx);
    return base === undefined || index === undefined ? undefined : `${base}[${index.term}${index.constant < 0 ? "" : "+"}${index.constant}]`;
  }
  // A call of a spec function lsc reads as pure: the same call in one clause has one value, in Lean and in Node.
  if (e.kind === "call" && e.callKind === "spec-pure" && e.fn?.kind === "var" && Array.isArray(e.args)) {
    const args = e.args.map(arg => {
      if (arg?.kind === "bool" || arg?.kind === "str") return JSON.stringify(arg.value);
      const path = irPath(arg);
      if (path !== undefined) return path;
      const form = irLinear(arg);
      return form === undefined ? undefined : `${form.term}${form.constant < 0 ? "" : "+"}${form.constant}`;
    });
    return args.includes(undefined) ? undefined : `${e.fn.name}(${args.join(",")})`;
  }
  return undefined;
}

/** The names a term reads: its root, and every name in an index on its path. */
const namesOf = term => [...term.slice(term.indexOf(":") + 1).matchAll(/[A-Za-z_$\\][\w$']*/g)].map(match => match[0]);

/**
 * A boolean read through a path, as the term `b:<path>` that is at least 1 when the read is true and at most 0 when it
 * is false; nothing for any other expression. Such a term is never an index or a length, so it only carries a truth.
 */
function irTruth(e, truth) {
  if ((e?.kind !== "var" && e?.kind !== "field") || e.ty?.kind !== "bool") return undefined;
  const path = irPath(e);
  if (path === undefined) return undefined;
  return truth ? [{ a: "0", b: `b:${path}`, c: -1 }] : [{ a: `b:${path}`, b: "0", c: 0 }];
}

/** The facts an IR condition gives when it is `truth`. */
function irFacts(e, truth) {
  if (!e) return [];
  if (e.kind === "unop" && e.op === "!") return irFacts(e.expr, !truth);
  const atom = irTruth(e, truth);
  if (atom) return atom;
  if (e.kind !== "binop") return [];
  if (e.op === "&&") return truth ? [...irFacts(e.left, true), ...irFacts(e.right, true)] : [];
  if (e.op === "||") return truth ? [] : [...irFacts(e.left, false), ...irFacts(e.right, false)];
  if (e.op === "<==>") return truth ? [...iffFacts(e.left, e.right), ...iffFacts(e.right, e.left)] : [];
  if (!["<", "<=", ">", ">=", "===", "!=="].includes(e.op)) return [];
  for (const [side, other] of [[e.left, e.right], [e.right, e.left]]) {
    if (other.kind === "str" && other.value === "" && side.ty?.kind === "string" && irPath(side) !== undefined && (e.op === "===" || e.op === "!==")) {
      return comparisonFacts({ term: `len:${irPath(side)}`, constant: 0 }, { term: "0", constant: 0 }, e.op, truth);
    }
  }
  const left = irLinear(e.left);
  const right = irLinear(e.right);
  if (left && right) return comparisonFacts(left, right, e.op, truth);
  // The smaller side a sum of two `term + constant`s, one of them a length, which is never negative: what is at most
  // the other side is each summand, the length dropped (`s.length >= head.length + tail.length` gives `tail.length <= s.length`).
  const op = truth ? e.op : { "<": ">=", "<=": ">", ">": "<=", ">=": "<" }[e.op];
  const [small, large, smallOp] = op === "<" || op === "<=" ? [e.left, right, op] : op === ">" || op === ">=" ? [e.right, left, op === ">" ? "<" : "<="] : [];
  if (!large || small?.kind !== "binop" || small.op !== "+") return [];
  const summands = [irLinear(small.left), irLinear(small.right)];
  if (summands.includes(undefined)) return [];
  return summands.flatMap((kept, at) => /^(len|n):/.test(summands[1 - at].term) && summands[1 - at].constant >= 0 ? comparisonFacts(kept, large, smallOp, true) : []);
}

/** The names an IR expression reads or binds that lsc types as numbers: the names a schema can be read at. */
function irNumberNames(e, names = new Set()) {
  if (!e || typeof e !== "object") return names;
  if (e.kind === "var" && ["nat", "int"].includes(e.ty?.kind)) names.add(e.name);
  if ((e.kind === "forall" || e.kind === "exists") && ["nat", "int"].includes(e.varTy?.kind)) names.add(e.var);
  for (const [key, value] of Object.entries(e)) {
    if (key === "ty" || key === "varTy") continue;
    for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child === "object") irNumberNames(child, names);
  }
  return names;
}

/**
 * The names an IR expression reads free, outside any quantifier that binds them, that lsc types as natural numbers: a
 * local or a parameter. A quantifier's own name is typed by its binding, which walkClause reads where it holds.
 */
function irFreeNaturals(e, bound = new Set(), names = new Set()) {
  if (!e || typeof e !== "object") return names;
  if (e.kind === "var" && e.ty?.kind === "nat" && !bound.has(e.name)) names.add(e.name);
  const inner = e.kind === "forall" || e.kind === "exists" ? new Set([...bound, e.var]) : bound;
  for (const [key, value] of Object.entries(e)) {
    if (key === "ty" || key === "varTy") continue;
    for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child === "object") irFreeNaturals(child, inner, names);
  }
  return names;
}

/** The names an IR expression reads, bound or not. */
function irNames(e, names = new Set()) {
  if (!e || typeof e !== "object") return names;
  if (e.kind === "var") names.add(e.name);
  if (e.kind === "forall" || e.kind === "exists") names.add(e.var);
  for (const [key, value] of Object.entries(e)) {
    if (key === "ty" || key === "varTy") continue;
    for (const child of Array.isArray(value) ? value : [value]) if (child && typeof child === "object") irNames(child, names);
  }
  return names;
}

/** Whether a quantifier in `e` binds `name`. */
function irBinds(e, name) {
  if (!e || typeof e !== "object") return false;
  if ((e.kind === "forall" || e.kind === "exists") && e.var === name) return true;
  return Object.entries(e).some(([key, value]) => key !== "ty" && key !== "varTy" && (Array.isArray(value) ? value : [value]).some(child => irBinds(child, name)));
}

/** `e` with each free `name` read as `to`, a name: under a quantifier that binds `name` again, nothing changes. */
function irRename(e, name, to) {
  if (!e || typeof e !== "object") return e;
  if (Array.isArray(e)) return e.map(child => irRename(child, name, to));
  if (e.kind === "var" && e.name === name) return { ...e, name: to };
  if ((e.kind === "forall" || e.kind === "exists") && e.var === name) return e;
  const copy = {};
  for (const [key, value] of Object.entries(e)) copy[key] = key === "ty" || key === "varTy" ? value : irRename(value, name, to);
  return copy;
}

/**
 * The facts of a guard every part of which is a comparison of two `term + constant`s, joined by `&&`; nothing when any
 * part is something else, since then the facts don't say all the guard does.
 */
function irGuard(e) {
  if (e?.kind === "binop" && e.op === "&&") {
    const left = irGuard(e.left);
    const right = irGuard(e.right);
    return left && right ? [...left, ...right] : undefined;
  }
  if (e?.kind === "unop" && e.op === "!") return irTruth(e.expr, false);
  const atom = irTruth(e, true);
  if (atom) return atom;
  if (e?.kind !== "binop" || !["<", "<=", ">", ">=", "==="].includes(e.op)) return undefined;
  const left = irLinear(e.left);
  const right = irLinear(e.right);
  return left && right ? comparisonFacts(left, right, e.op, true) : undefined;
}

/**
 * The facts saying exactly that an IR condition is `truth`, joined by `&&` when it is true; nothing when no such list
 * says all of it, as for `!==`, `||`, or a sum on one side.
 */
function irExact(e, truth) {
  if (e?.kind === "unop" && e.op === "!") return irExact(e.expr, !truth);
  if (truth) return irGuard(e);
  const atom = irTruth(e, false);
  if (atom) return atom;
  if (e?.kind !== "binop" || !["<", "<=", ">", ">="].includes(e.op)) return undefined;
  const left = irLinear(e.left);
  const right = irLinear(e.right);
  return left && right ? comparisonFacts(left, right, e.op, false) : undefined;
}

/**
 * What `from <==> to` gives about `to` from `from`: for each truth of `from` that a list of facts says exactly, a
 * conditional fact that gives `to`'s facts at that truth where those facts hold. `\result.hasRepo <==> p + 1 < words.length`
 * gives `p + 1 < words.length` where `\result.hasRepo` holds, and `p + 1 >= words.length` where it doesn't.
 */
function iffFacts(from, to) {
  const found = [];
  for (const truth of [true, false]) {
    const when = irExact(from, truth);
    const then = irFacts(to, truth).filter(fact => !fact.when);
    if (!when?.length || !then.length) continue;
    found.push({ when, then, free: [...new Set([...when, ...then].flatMap(fact => [...namesOf(fact.a), ...namesOf(fact.b)]))] });
  }
  return found;
}

/**
 * The facts the conditional facts among `facts` give where `plain` shows their condition holds, read again with what
 * they give until no more hold.
 */
function implied(plain, facts) {
  const conditionals = facts.filter(fact => fact.when);
  const found = [];
  for (let more = conditionals.length > 0; more;) {
    more = false;
    const known = [...plain, ...found];
    const terms = [...new Set(conditionals.flatMap(fact => fact.when.flatMap(when => [when.a, when.b])))].filter(term => term !== "0");
    const bound = close([...known, ...[...new Set([...known.flatMap(fact => [fact.a, fact.b]), ...terms])].filter(term => /^(len|n):/.test(term)).map(term => ({ a: "0", b: term, c: 0 }))], terms);
    for (const fact of conditionals) {
      if (found.includes(fact.then[0]) || !fact.when.every(when => bound(when.a, when.b) <= when.c)) continue;
      found.push(...fact.then);
      more = true;
    }
  }
  return found;
}

/**
 * What a clause gives the clauses it vouches for: the facts it states outright, and, for `forall(x, guard ==> body)`,
 * a schema that gives the body's facts at any name the guard holds of.
 */
function clauseFacts(clause) {
  const facts = irFacts(clause, true);
  // `outer ==> forall(x, guard ==> body)`: the schema holds where the outer guard does, which doesn't read x.
  const outer = clause?.kind === "binop" && clause.op === "==>" && irGuard(clause.left) ? clause.left : undefined;
  const all = outer ? clause.right : clause;
  if (all?.kind === "forall" && all.body?.kind === "binop" && all.body.op === "==>" && irGuard(all.body.left) && !(outer && irNames(outer).has(all.var))) {
    const names = irNames(all.body);
    names.delete(all.var);
    for (const name of outer ? irNames(outer) : []) names.add(name);
    facts.push({ schema: { name: all.var, nat: all.varTy?.kind === "nat", outer, guard: all.body.left, body: all.body.right }, free: [...names] });
  }
  return facts;
}

/**
 * The facts the schemas among `facts` give at the number names of the clause `e` is read in: a schema's body, read at a
 * name, where its guard holds of that name, by the plain facts, and the name is a natural number when the schema's is.
 */
function instances(names, facts) {
  const plain = facts.filter(fact => !fact.schema && !fact.when);
  const schemas = facts.filter(fact => fact.schema);
  if (!schemas.length) return [];
  const found = [];
  for (const name of names) {
    for (const { schema } of schemas) {
      // Read at a name the schema binds itself, the renamed name would be that binder's. irFacts reads nothing inside a
      // quantifier, so no fact holds such a name today: this keeps instances sound if it ever does.
      if ([schema.guard, schema.body, schema.outer].some(part => irBinds(part, name))) continue;
      const inner = irGuard(irRename(schema.guard, schema.name, name));
      const guard = inner && (schema.outer ? [...irGuard(schema.outer), ...inner] : inner);
      const terms = [...new Set([...(guard ?? []).flatMap(fact => [fact.a, fact.b]), `v:${name}`])].filter(term => term !== "0");
      const bound = close([...plain, ...[...new Set([...plain.flatMap(fact => [fact.a, fact.b]), ...terms])].filter(term => /^(len|n):/.test(term)).map(term => ({ a: "0", b: term, c: 0 }))], terms);
      if (schema.nat && bound("0", `v:${name}`) > 0) continue;
      if (!guard || !guard.every(fact => bound(fact.a, fact.b) <= fact.c)) continue;
      found.push(...irFacts(irRename(schema.body, schema.name, name), true));
    }
  }
  return found;
}

/**
 * `info` with each type that names an alias of a number type (`type Index = number` with `//@ type nat`) read as that
 * type, as the Lean lsc writes does: `abbrev Index := Nat`.
 */
function withAliases(info) {
  const aliases = new Map((Array.isArray(info.typeDecls) ? info.typeDecls : []).filter(decl => decl?.kind === "alias" && ["nat", "int"].includes(decl.aliasOfTy?.kind)).map(decl => [decl.name, decl.aliasOfTy]));
  if (!aliases.size) return info;
  const read = value => {
    if (Array.isArray(value)) return value.map(read);
    if (!value || typeof value !== "object") return value;
    if (value.kind === "user" && aliases.has(value.name) && Object.keys(value).length === 2) return aliases.get(value.name);
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, read(child)]));
  };
  return read(info);
}

/** A short TypeScript-like text for an IR expression, for a message. */
function irText(e) {
  switch (e?.kind) {
    case "var": return e.name;
    case "num": return String(e.value);
    case "str": return JSON.stringify(e.value);
    case "bool": return String(e.value);
    case "field": return `${irText(e.obj)}.${e.field}`;
    case "index": return `${irText(e.obj)}[${irText(e.idx)}]`;
    case "binop": return `${irText(e.left)} ${e.op} ${irText(e.right)}`;
    case "unop": return `${e.op}${irText(e.expr)}`;
    default: return "…";
  }
}

const irDefault = e => (e.kind === "num" && e.value === 0) || (e.kind === "str" && e.value === "") || (e.kind === "bool" && e.value === false);

/** The rules for clause entries: each gets an IR node, its parent and the facts at it, and returns why it refuses, or nothing. */
const clauseRules = {
  "clause-element-read": (e, parent, bound) => {
    if (e.kind !== "index") return false;
    if (e.obj.ty?.kind === "string") return "reads a character of a string with [], which a clause reads as Lean's: use .slice(i, i + 1)";
    if (e.obj.ty?.kind !== "array") return false;
    const index = irLinear(e.idx);
    const path = irPath(e.obj);
    // An index lsc types as a natural number is never negative; any other must be shown not to be, since Lean reads a
    // negative index as element 0.
    const nonNegative = e.idx.ty?.kind === "nat" || (index !== undefined && bound("0", index.term) <= index.constant);
    if (nonNegative && index && path !== undefined && bound(index.term, `len:${path}`) <= -1 - index.constant) return undefined;
    if (nonNegative && parent?.kind === "unop" && parent.op === "!" && e.ty?.kind === "bool") return undefined;
    // Only for an element that is a number, a string or a boolean itself: Lean's default of a string-literal union is its
    // first member, which a literal doesn't tell apart.
    if (nonNegative && parent?.kind === "binop" && (parent.op === "===" || parent.op === "!==") && ["int", "nat", "string", "bool"].includes(e.ty?.kind)) {
      const other = parent.left === e ? parent.right : parent.left;
      if (["num", "str", "bool"].includes(other.kind) && !irDefault(other)) return undefined;
    }
    return "reads an element where nothing before it in the clause, the requires or the clause's group shows the index is in range: Lean reads an out-of-range element as the type's default (0, \"\" or false), which JavaScript never does. Put `i < xs.length ==>` (or `&&`) before the read";
  },
  "clause-subtraction": (e, parent, bound, intTrees) => {
    if (e.kind !== "binop" || e.op !== "-" || !["nat", "int"].includes(e.ty?.kind ?? e.left.ty?.kind)) return false;
    // Lean elaborates the arithmetic around a subtraction as one: it is an integer one when a leaf is surely an integer.
    if (intTrees.get(e) === true) return undefined;
    const form = irLinear(e);
    if (form && bound("0", form.term) <= form.constant) return undefined;
    const left = irLinear(e.left);
    const right = irLinear(e.right);
    if (left && right && right.term !== "0" && left.term !== "0" && bound(right.term, left.term) <= left.constant - right.constant) return undefined;
    return "subtracts natural numbers where nothing before it in the clause shows the result is at least 0: Lean's stops at 0, JavaScript's goes below it. Compare instead (`a < b + 1` for `a - b < 1`), or put the bound before it";
  },
};

/** The kinds of lsc's IR statements that are loops, each carrying its `//@ invariant` clauses. */
const loopKinds = new Set(["while", "forof"]);

/**
 * lsc's typed IR as the lsc the subset is checked at defines it (tools/src/typedir.ts), as `lsc info --typed --bodies`
 * prints it in JSON. Each of `kinded`'s unions (Ty, TExpr, TChainStep and TStmt) maps each of its kinds to its fields,
 * and each of `records` is an object of fields with no kind. A field is what one of `leaves` takes, a union or a record,
 * a list of one (`[]`), or one of two (`a|b`); a field whose name ends in `?` may be left out, as JSON leaves out
 * `undefined`, which in a list it prints as null. A node has no other field, so the checks that read a field of any
 * statement or expression, such as a statement's `cases`, read only one the shape has checked; but a function, which
 * `lsc info` prints with more fields than TFunction's, may have others, which no check reads.
 */
const leaves = {
  string: value => typeof value === "string",
  number: value => typeof value === "number",
  boolean: value => typeof value === "boolean",
  true: value => value === true,
  null: value => value === null,
  callKind: value => value === "pure" || value === "method" || value === "spec-pure" || value === "unknown",
  absent: value => value === "undefined" || value === "null",
};
const kinded = {
  ty: {
    bool: {}, nat: { "big?": "boolean" }, int: { "big?": "boolean" }, real: {}, string: { "values?": "string[]" }, void: {}, null: {},
    array: { elem: "ty" }, tuple: { elems: "ty[]" }, map: { key: "ty", value: "ty" }, set: { elem: "ty" },
    optional: { inner: "ty", "absent?": "absent", "fromNullish?": "true" }, nullish: { inner: "ty" }, user: { name: "string" },
    fn: { params: "ty[]", result: "ty" }, unknown: {},
  },
  expr: {
    var: { name: "string", ty: "ty", "freshClone?": "true" },
    num: { value: "number", ty: "ty" },
    bigint: { value: "string", ty: "ty" },
    str: { value: "string", ty: "ty" },
    bool: { value: "boolean", ty: "ty" },
    binop: { op: "string", left: "expr", right: "expr", ty: "ty" },
    unop: { op: "string", expr: "expr", ty: "ty" },
    call: { fn: "expr", args: "expr[]", ty: "ty", callKind: "callKind", "builtinId?": "string", "paramTys?": "ty[]", "freshClone?": "true" },
    index: { obj: "expr", idx: "expr", ty: "ty", "freshClone?": "true", "narrowedMapKey?": "true" },
    field: { obj: "expr", field: "string", ty: "ty", "isDiscriminant?": "boolean", "ofVariant?": "string", "freshClone?": "true" },
    record: { spread: "expr|null", fields: "recordField[]", ty: "ty", "ofVariant?": "string", "spreadOfVariant?": "string" },
    arrayLiteral: { elems: "expr[]", ty: "ty" },
    seqDistinct: { expr: "expr", ty: "ty", "freshClone?": "true" },
    lambda: { params: "lambdaParam[]", body: "stmt[]", ty: "ty" },
    conditional: { cond: "expr", then: "expr", else: "expr", ty: "ty" },
    optChain: { obj: "expr", chain: "step[]", ty: "ty" },
    nullish: { left: "expr", right: "expr", ty: "ty" },
    someMatch: { scrutinee: "expr", binder: "string", binderTy: "ty", someBody: "expr", noneBody: "expr", ty: "ty" },
    tagMatch: { scrutinee: "expr", typeName: "string", cases: "exprCase[]", fallthrough: "expr|null", ty: "ty" },
    checkedUnwrap: { expr: "expr", ty: "ty" },
    forall: { var: "string", varTy: "ty", body: "expr", ty: "ty" },
    exists: { var: "string", varTy: "ty", body: "expr", ty: "ty" },
    havoc: { ty: "ty" },
  },
  step: {
    field: { name: "string", ty: "ty" },
    call: { args: "expr[]", ty: "ty", callKind: "callKind", "builtinId?": "string" },
    index: { idx: "expr", ty: "ty" },
  },
  stmt: {
    let: { name: "string", ty: "ty", mutable: "boolean", init: "expr" },
    assign: { target: "string", value: "expr", "ownerVariants?": "string|null[]" },
    return: { value: "expr" },
    break: {},
    continue: {},
    expr: { expr: "expr" },
    if: { cond: "expr", then: "stmt[]", else: "stmt[]" },
    while: { cond: "expr", invariants: "expr[]", decreases: "expr|null", doneWith: "expr|null", body: "stmt[]" },
    switch: { expr: "expr", discriminant: "string", cases: "switchCase[]", defaultBody: "stmt[]" },
    forof: { names: "string[]", nameTypes: "ty[]", iterable: "expr", idx: "string", invariants: "expr[]", doneWith: "expr|null", body: "stmt[]" },
    throw: {},
    ghostLet: { name: "string", ty: "ty", init: "expr" },
    ghostAssign: { target: "string", value: "expr" },
    assert: { expr: "expr", "assumed?": "boolean" },
    someMatch: { scrutinee: "expr", binder: "string", binderTy: "ty", someBody: "stmt[]", noneBody: "stmt[]" },
    tagMatch: { scrutinee: "expr", typeName: "string", cases: "stmtCase[]", fallthrough: "stmt[]" },
  },
};
const records = {
  recordField: { name: "string", value: "expr" },
  lambdaParam: { name: "string", ty: "ty", "rest?": "true", "defaultValue?": "expr" },
  exprCase: { variant: "string", body: "expr" },
  stmtCase: { variant: "string", body: "stmt[]" },
  switchCase: { label: "string", body: "stmt[]" },
  param: { name: "string", ty: "ty", "tsType?": "string" },
  // A function as the clause check reads it: its parameters and return type, which give facts, may be left out.
  function: { name: "string", "params?": "param[]", "returnTy?": "ty", requires: "expr[]", ensures: "expr[]", body: "stmt[]" },
};

/** Where `value`, at `path`, isn't what `type` is in lsc's typed IR, if anywhere: the first such place, depth first. */
function irShapeProblem(value, type, path) {
  if (type.endsWith("[]")) {
    if (!Array.isArray(value)) return `${path} isn't a list`;
    for (let at = 0; at < value.length; at++) {
      const problem = irShapeProblem(value[at], type.slice(0, -2), `${path}[${at}]`);
      if (problem) return problem;
    }
    return undefined;
  }
  if (type.includes("|")) {
    const [one, other] = type.split("|");
    return irShapeProblem(value, one, path) === undefined ? undefined : irShapeProblem(value, other, path);
  }
  if (Object.hasOwn(leaves, type)) return leaves[type](value) ? undefined : `${path} isn't a ${type}`;
  if (!value || typeof value !== "object" || Array.isArray(value)) return `${path} isn't an object`;
  const union = Object.hasOwn(kinded, type) ? kinded[type] : undefined;
  if (union && !(typeof value.kind === "string" && Object.hasOwn(union, value.kind))) return `${path} has a kind no ${type} of lsc's typed IR has`;
  // Each field by its name, the `?` that marks an optional one taken off: a key spelled with it is no field's.
  const fields = new Map(Object.entries(union ? union[value.kind] : records[type]).map(([key, field]) => key.endsWith("?") ? [key.slice(0, -1), { field, optional: true }] : [key, { field, optional: false }]));
  for (const [name, { field, optional }] of fields) {
    if (!Object.hasOwn(value, name)) {
      if (optional) continue;
      return `${path}${union ? ` (${value.kind})` : ""} has no ${name}`;
    }
    const problem = irShapeProblem(value[name], field, `${path}.${name}`);
    if (problem) return problem;
  }
  if (type === "function") return undefined;
  const other = Object.keys(value).find(key => !(union !== undefined && key === "kind") && !fields.has(key));
  return other === undefined ? undefined : `${path}${union ? ` (${value.kind})` : ""} has ${other}, which lsc's typed IR doesn't give it`;
}

/**
 * Every statement of an IR body, nested ones included, in order: a loop's body, an if's branches, a switch's cases and
 * default, and the arms of a match lsc makes when it narrows an optional (someBody, noneBody) or a union (its cases and
 * fallthrough).
 */
function statementsOf(stmts) {
  const found = [];
  for (const stmt of Array.isArray(stmts) ? stmts : []) {
    if (!stmt || typeof stmt !== "object") continue;
    found.push(stmt);
    for (const inner of [stmt.body, stmt.then, stmt.else, stmt.defaultBody, stmt.someBody, stmt.noneBody, stmt.fallthrough, ...(Array.isArray(stmt.cases) ? stmt.cases : []).map(c => c?.body)]) found.push(...statementsOf(inner));
  }
  return found;
}

/**
 * How many clauses lsc's typed IR makes of a `//@` clause's text: one per conjunct of a `&&` chain at its top, each
 * conjunct counted the same way inside its parentheses, as lsc flattens `a && (b && c)` to three; and one when anything
 * else (`||`, `==>`, `<==>`, `?:`) is at its top. Text in quotes is no part of the structure.
 */
export function conjunctCount(text) {
  // Each position's depth in parentheses and brackets, outside quotes; undefined inside a quote.
  const scan = clause => {
    const depths = [];
    let depth = 0;
    let quote;
    for (let at = 0; at < clause.length; at++) {
      const char = clause[at];
      if (quote) {
        depths.push(undefined);
        if (char === "\\") { depths.push(undefined); at++; }
        else if (char === quote) quote = undefined;
        continue;
      }
      if (char === "\"" || char === "'" || char === "`") { quote = char; depths.push(undefined); continue; }
      if ("([{".includes(char)) depth++;
      depths.push(depth);
      if (")]}".includes(char)) depth--;
    }
    return depths;
  };
  let clause = text.trim();
  // Parentheses around the whole: the `(` at 0 closes at the end.
  for (;;) {
    if (!clause.startsWith("(")) break;
    const depths = scan(clause);
    const closes = depths.findIndex((depth, at) => at > 0 && depth === 1 && clause[at] === ")");
    if (closes !== clause.length - 1) break;
    clause = clause.slice(1, -1).trim();
  }
  const depths = scan(clause);
  const top = at => depths[at] === 0;
  const parts = [];
  let from = 0;
  for (let at = 0; at < clause.length; at++) {
    if (!top(at)) continue;
    if (clause.startsWith("&&", at)) { parts.push(clause.slice(from, at)); from = at + 2; at++; }
    else if (clause.startsWith("||", at) || clause.startsWith("==>", at) || clause[at] === "?") return 1;
  }
  parts.push(clause.slice(from));
  return parts.length === 1 ? 1 : parts.reduce((sum, part) => sum + conjunctCount(part), 0);
}

/**
 * Why `info` isn't lsc's typed IR as pdd-kit reads it, which it refuses rather than read as no clauses: no function
 * list, or a function, or any type, expression or statement in it, of a kind lsc's typed IR doesn't have or without the
 * fields of its kind, which would stand in for a clause lsc extract reads and yet be checked as nothing, or break the
 * check. Undefined when it reads.
 */
function unreadableIr(info) {
  if (!info || typeof info !== "object" || !Array.isArray(info.functions)) return { construct: "lsc info", detail: "can't have its //@ clauses checked: lsc's typed IR lists no functions" };
  for (const [at, fn] of info.functions.entries()) {
    const problem = irShapeProblem(fn, "function", typeof fn?.name === "string" ? `\`${fn.name}\`` : `function ${at + 1}`);
    if (problem) return { construct: "lsc info", detail: `can't have its //@ clauses checked: in lsc's typed IR, ${problem}` };
  }
  return undefined;
}

/**
 * Why lsc's typed IR doesn't hold every clause `extracted` (lsc extract's functions, its own account of what it read)
 * says each function has, so that a clause it leaves out would go unchecked: a function missing, or a different number
 * of requires, ensures, invariants of each loop, or asserts. Nothing when they agree. An IR pdd-kit can't read is
 * refused first, as clauseProblems refuses it.
 */
export function clauseEvidenceProblems(info, extracted) {
  const unreadable = unreadableIr(info);
  if (unreadable) return [unreadable];
  const typed = new Map(info.functions.map(fn => [fn.name, fn]));
  const problems = [];
  const differ = (fn, what, read, has) => problems.push({ construct: "lsc info", detail: `can't have its //@ clauses checked: lsc extract reads ${read} ${what} in \`${fn}\`, and lsc's typed IR holds ${has}` });
  const count = texts => (Array.isArray(texts) ? texts : []).reduce((sum, text) => sum + (typeof text === "string" ? conjunctCount(text) : 1), 0);
  for (const fn of Array.isArray(extracted) ? extracted : []) {
    const ir = typed.get(fn?.name);
    if (!ir) { problems.push({ construct: "lsc info", detail: `can't have its //@ clauses checked: lsc's typed IR leaves out \`${fn?.name}\`, which lsc extract reads` }); continue; }
    for (const kind of ["requires", "ensures"]) {
      const read = count(fn[kind]);
      const has = ir[kind].length;
      if (read !== has) differ(fn.name, `${kind} clause(s)`, read, has);
    }
    const loops = statements => statementsOf(statements).filter(stmt => loopKinds.has(stmt.kind));
    const [readLoops, typedLoops] = [loops(fn.body), loops(ir.body)];
    const read = readLoops.map(loop => count(loop.invariants));
    const has = typedLoops.map(loop => loop.invariants.length);
    if (read.join(",") !== has.join(",")) differ(fn.name, "invariant(s), loop by loop", `[${read.join(", ")}]`, `[${has.join(", ")}]`);
    const asserts = statements => statementsOf(statements).filter(stmt => stmt.kind === "assert").length;
    if (asserts(fn.body) !== asserts(ir.body)) differ(fn.name, "assert(s)", asserts(fn.body), asserts(ir.body));
  }
  return problems;
}

/**
 * The problems in the clauses of `info`, lsc's typed IR of a file (`lsc info --typed --bodies`, parsed), under the
 * clause entries of `subset`: each with its function, the clause's kind and number among that function's clauses of
 * its kind, the entry, and why. `pin` must be the lsc the subset was checked at, as for faithfulProblems.
 */
export function clauseProblems(info, subset, pin) {
  const pinned = pinProblem(subset, pin);
  if (pinned) return [pinned];
  const entries = subset.entries.filter(entry => entry.clause);
  for (const entry of entries) if (!(entry.id in clauseRules)) throw new Error(`faithful-subset.json names ${entry.id}, which faithful.mjs has no clause rule for`);
  const unreadable = unreadableIr(info);
  if (unreadable) return [unreadable];
  info = withAliases(info);
  const problems = [];
  /** The problems in one clause, given the facts that hold around it. */
  let intTrees = new WeakMap();
  const inClause = (clause, facts) => {
    const found = [];
    const names = irNumberNames(clause);
    // A free name lsc types as a natural number is never negative: a fact of the clause's root, which a quantifier that
    // binds the name again hides, as it does every outer fact of that name.
    const naturals = [...irFreeNaturals(clause)].map(name => ({ a: "0", b: `v:${name}`, c: 0 }));
    walkClause(clause, undefined, [...facts, ...naturals], (e, parent, facts) => {
      // A read's index may be bounded by a schema of the group or the requires, read at a number name of the clause.
      const schemaFacts = e.kind === "index" ? instances(names, facts) : [];
      const plain = [...facts, ...schemaFacts].filter(fact => !fact.schema && !fact.when);
      const at = [...plain, ...implied(plain, [...facts, ...schemaFacts])];
      for (const entry of entries) {
        const verdict = clauseRules[entry.id](e, parent, (a, b) => {
          const terms = [...new Set([a, b])].filter(term => term !== "0");
          const lengths = [...new Set([...at.flatMap(fact => [fact.a, fact.b]), ...terms])].filter(term => term.startsWith("len:") || term.startsWith("n:")).map(term => ({ a: "0", b: term, c: 0 }));
          return close([...at, ...lengths], terms)(a, b);
        }, intTrees);
        if (verdict !== false && verdict !== undefined) found.push({ construct: entry.id, read: irText(e), detail: `\`${irText(e)}\` ${verdict}` });
      }
    });
    return found;
  };
  /**
   * The clauses of a group the subset admits, and the problems of the rest. A clause may lean on another of its group
   * only once that one is admitted without leaning on it: in rounds, each admitting what the facts of the earlier ones
   * show, so no two clauses vouch for each other.
   */
  const settle = (group, facts) => {
    const admitted = new Set();
    for (let more = true; more;) {
      more = false;
      const known = [...facts, ...[...admitted].flatMap(clauseFacts)];
      for (const clause of group) if (!admitted.has(clause) && inClause(clause, known).length === 0) { admitted.add(clause); more = true; }
    }
    const known = [...facts, ...[...admitted].flatMap(clauseFacts)];
    return { admitted, refused: group.map((clause, index) => admitted.has(clause) ? [] : inClause(clause, known).map(problem => ({ ...problem, index: index + 1 }))) };
  };
  for (const fn of info.functions ?? []) {
    intTrees = integerTrees(fn);
    const base = [];
    for (const param of fn.params ?? []) if (param.ty?.kind === "nat") base.push({ a: "0", b: `v:${param.name}`, c: 0 });
    if (fn.returnTy?.kind === "nat") base.push({ a: "0", b: "v:\\result", c: 0 });
    const record = (kind, refused) => { for (const list of refused) for (const problem of list) problems.push({ function: fn.name, clause: kind, ...problem }); };
    const requires = settle(fn.requires ?? [], base);
    record("requires", requires.refused);
    // The other clauses lean only on the requires the subset admits.
    const assumed = [...base, ...[...requires.admitted].flatMap(clauseFacts)];
    record("ensures", settle(fn.ensures ?? [], assumed).refused);
    for (const stmt of statementsOf(fn.body)) {
      if (loopKinds.has(stmt.kind)) record("invariant", settle(stmt.invariants, assumed).refused);
      if (stmt.kind === "assert") record("assert", settle([stmt.expr], assumed).refused);
    }
  }
  return problems;
}

const arithmeticOps = new Set(["+", "-", "*", "/", "%"]);
const comparisonOps = new Set(["<", "<=", ">", ">=", "===", "!=="]);

/**
 * For each subtraction in `fn`'s clauses, whether Lean computes it on integers: whether the arithmetic and comparisons
 * around it, which Lean elaborates as one, have a leaf that is surely an integer in lsc's Lean. Such a leaf is one of
 * `fn`'s parameters typed int, `\result` typed int, a quantifier's name bound as an int, a `let mut` typed int (lsc writes
 * its type), a field of int type, an element of an int parameter array, a call that gives an int, or a `const` whose value
 * has such a leaf. A `const` lsc writes with no type, as `let n := s.length`, takes its value's: a natural number from a
 * length or a literal, whatever lsc's IR types it as. A bound of a string's slice is computed on integers whatever its
 * leaves are: lsc's JSString.slice takes Int bounds, so Lean casts each leaf to Int, as it does in code.
 */
function integerTrees(fn) {
  const lets = new Map();
  for (const stmt of statementsOf(fn.body)) if (stmt.kind === "let") lets.set(stmt.name, [...lets.get(stmt.name) ?? [], stmt]);
  const params = new Map((fn.params ?? []).map(param => [param.name, param.ty?.kind]));
  const intVar = (name, bound, depth) => {
    if (bound.has(name)) return bound.get(name) === "int";
    if (name === "\\result") return fn.returnTy?.kind === "int";
    if (params.has(name)) return params.get(name) === "int";
    const declared = lets.get(name) ?? [];
    return declared.length > 0 && declared.every(stmt => stmt.mutable ? stmt.ty?.kind === "int" : depth < 8 && intLeaf(stmt.init, bound, depth + 1));
  };
  const intLeaf = (e, bound, depth) => {
    if (!e || typeof e !== "object") return false;
    switch (e.kind) {
      case "binop": return (arithmeticOps.has(e.op) || comparisonOps.has(e.op)) && (intLeaf(e.left, bound, depth) || intLeaf(e.right, bound, depth));
      case "unop": return e.op === "-" && intLeaf(e.expr, bound, depth);
      case "conditional": return intLeaf(e.then, bound, depth) && intLeaf(e.else, bound, depth);
      case "var": return intVar(e.name, bound, depth);
      case "field": return !(e.field === "length" && ["array", "string"].includes(e.obj.ty?.kind)) && e.ty?.kind === "int";
      // An element of an array whose type lsc writes: a parameter's, the result's, a field's (a structure's fields carry
      // their types), or a `let mut`'s. A `const`'s array literal carries none, and Lean may hold its elements as natural
      // numbers.
      case "index": return e.ty?.kind === "int" && (e.obj.kind === "field" || (e.obj.kind === "var" && (params.get(e.obj.name) === "array" || (e.obj.name === "\\result" && !bound.has(e.obj.name) && fn.returnTy?.kind === "array") || (lets.get(e.obj.name) ?? []).some(stmt => stmt.mutable && stmt.ty?.kind === "array") && (lets.get(e.obj.name) ?? []).every(stmt => stmt.mutable))));
      case "call": return e.ty?.kind === "int";
      default: return false;
    }
  };
  const trees = new WeakMap();
  /** Marks each subtraction of the arithmetic tree rooted at `root` with whether Lean computes it on integers. */
  const mark = (root, bound, sliceBound) => {
    const isInt = sliceBound || intLeaf(root, bound, 0);
    const down = e => {
      if (e?.kind === "binop" && (arithmeticOps.has(e.op) || comparisonOps.has(e.op))) {
        if (e.op === "-") trees.set(e, isInt);
        down(e.left);
        down(e.right);
      } else if (e?.kind === "unop" && e.op === "-") down(e.expr);
      else if (e?.kind === "conditional") { down(e.then); down(e.else); }
    };
    down(root);
  };
  /** Finds each arithmetic tree's root in a clause, with the quantifier names bound around it. */
  const visit = (e, bound, inTree, parent) => {
    if (!e || typeof e !== "object") return;
    const arithmetic = e.kind === "binop" && (arithmeticOps.has(e.op) || comparisonOps.has(e.op));
    if (arithmetic && !inTree) mark(e, bound, parent?.kind === "call" && parent.builtinId === "string.slice" && parent.args?.includes(e));
    if (e.kind === "forall" || e.kind === "exists") { visit(e.body, new Map([...bound, [e.var, e.varTy?.kind]]), false); return; }
    for (const [key, value] of Object.entries(e)) {
      if (key === "ty" || key === "varTy") continue;
      const children = Array.isArray(value) ? value : [value];
      for (const child of children) if (child && typeof child === "object" && typeof child.kind === "string") visit(child, bound, arithmetic || (inTree && (child.kind === "unop" || child.kind === "conditional")), e);
    }
  };
  const clauses = [...fn.requires ?? [], ...fn.ensures ?? []];
  for (const stmt of statementsOf(fn.body)) {
    if (loopKinds.has(stmt.kind)) clauses.push(...stmt.invariants ?? []);
    if (stmt.kind === "assert") clauses.push(stmt.expr);
  }
  for (const clause of clauses) visit(clause, new Map(), false);
  return trees;
}

/** Walks a clause, giving each node its parent and the facts that hold at it. */
function walkClause(e, parent, facts, visit) {
  if (!e || typeof e !== "object") return;
  visit(e, parent, facts);
  const down = (child, more = []) => walkClause(child, e, more.length ? [...facts, ...more] : facts, visit);
  switch (e.kind) {
    case "binop":
      if (e.op === "==>" || e.op === "&&") { down(e.left); down(e.right, irFacts(e.left, true)); return; }
      if (e.op === "||") { down(e.left); down(e.right, irFacts(e.left, false)); return; }
      down(e.left); down(e.right); return;
    case "conditional": down(e.cond); down(e.then, irFacts(e.cond, true)); down(e.else, irFacts(e.cond, false)); return;
    case "forall": case "exists": {
      // The bound name is a new one: no fact about an outer binding of that name holds of it.
      const outer = facts.filter(fact => fact.schema || fact.when ? !fact.free.includes(e.var) : !namesOf(fact.a).includes(e.var) && !namesOf(fact.b).includes(e.var));
      walkClause(e.body, e, [...outer, ...e.varTy?.kind === "nat" ? [{ a: "0", b: `v:${e.var}`, c: 0 }] : []], visit);
      return;
    }
    case "optChain": {
      // A step is no expression of its own: lsc reads it on the value before it (the object's, when it is there, nullish
      // or optional) as the field read, element read or call it would be on that value, so each is read as that, of a
      // value written `?.`, which no fact names. An element read of it is then never shown in range. Its index or
      // arguments are read as any other expressions.
      down(e.obj);
      let value = { kind: "var", name: "?.", ty: e.obj.ty.kind === "nullish" || e.obj.ty.kind === "optional" ? e.obj.ty.inner : e.obj.ty };
      for (const step of e.chain) {
        if (step.kind === "field") value = { kind: "field", obj: value, field: step.name, ty: step.ty };
        else if (step.kind === "index") value = { kind: "index", obj: value, idx: step.idx, ty: step.ty };
        else value = { kind: "call", fn: value, args: step.args, ty: step.ty, callKind: step.callKind };
        visit(value, e, facts);
        for (const inner of step.kind === "index" ? [step.idx] : step.kind === "call" ? step.args : []) down(inner);
      }
      return;
    }
    default:
      for (const [key, value] of Object.entries(e)) {
        if (key === "ty" || key === "varTy") continue;
        if (Array.isArray(value)) for (const item of value) down(item);
        else if (value && typeof value === "object" && typeof value.kind === "string") down(value);
      }
  }
}
