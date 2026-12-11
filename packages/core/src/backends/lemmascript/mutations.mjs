// Finds where a LemmaScript file changes an array or object that lsc's Lean doesn't follow the change to, and where it
// calls a function the check can't read. Takes the TypeScript compiler API lsc carries (`ts`), a program and one of its
// source files; mutations.ts runs it and words each problem.

import { declaredInTypeScriptLibrary } from "./typescript-library.mjs";

/** The methods that change their receiver: Array's, Map's and Set's mutators, whatever the receiver's type says. */
export const mutators = ["push", "pop", "shift", "unshift", "splice", "sort", "reverse", "fill", "copyWithin", "set", "add", "delete", "clear"];
/** The methods that read their receiver and return nothing that holds it: a fresh name stays unshared through them. */
export const nonAliasing = ["includes", "indexOf", "lastIndexOf", "join", "at", "slice", "concat", "flat", "with", "toSorted", "toReversed", "get", "has"];
/** The array, map and set methods that hand their receiver to a callback or return a live view of it: admitted as calls, they share a fresh name. */
export const sharing = ["map", "filter", "forEach", "reduce", "reduceRight", "every", "some", "find", "findIndex", "findLast", "findLastIndex", "flatMap", "keys", "values", "entries"];
/** The constructors a `new` may call: the standard library's collections and errors, which change nothing that exists. */
const constructors = ["Map", "Set", "Array", "Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError", "EvalError", "URIError", "AggregateError"];
/** The standard library's collection types, by the name of their declaration. */
const collections = ["Array", "ReadonlyArray", "Map", "ReadonlyMap", "Set", "ReadonlySet"];

const wrapper = (ts, node) => ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || (ts.isSatisfiesExpression?.(node) ?? false);
const skipWrappers = (ts, node) => {
  let at = node;
  while (wrapper(ts, at)) at = at.expression;
  return at;
};
const outerWrapper = (ts, node) => {
  let at = node;
  while (at.parent && wrapper(ts, at.parent)) at = at.parent;
  return at;
};
const functionOf = (ts, node) => {
  for (let at = node.parent; at; at = at.parent) if (ts.isFunctionLike(at) && at.body) return at;
  return undefined;
};
const within = (inner, outer) => {
  for (let at = inner; at; at = at.parent) if (at === outer) return true;
  return false;
};
const nameOf = (ts, fn) => {
  if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
  if (fn.parent && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) return fn.parent.name.text;
  return "a function";
};
const isLoop = (ts, node) => ts.isForStatement(node) || ts.isForInStatement(node) || ts.isForOfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node);

/**
 * The problems in `source`, a file of `program`, read with `ts`: each change to an array or object lsc's Lean doesn't
 * follow, and each call to a function the check can't read, as `{ line, function, rule, name?, kind?, detail, by? }`.
 * `files` holds the unit's files by the program's names for them; `extracted`, for each, the functions lsc extracts from
 * it by the name and line `lsc extract` reports (every outermost function when it has none), the ones the check reads,
 * which leaves out a function lsc doesn't translate, such as a node:test callback in a SPOT file, even one on the line of
 * a function lsc extracts, or a function in a namespace; `externs`, the names this file's `//@ extern` lines name.
 *
 * - A change (a property or element write, a compound assignment, `++`/`--`, `delete`, a destructuring or for-in/of
 *   target, each target on its own, a call of a method in `mutators`) is admitted only straight into a fresh name: one
 *   bound by `const` or `let` in its function's body, not a loop's own binding, to an object or array literal or the
 *   standard library's `new Map`/`Set`/`Array`. The change must be a statement of its own, since lsc's Lean carries a
 *   change only through one (`const n = out.push(1)` becomes `let n := Array.push out 1`, and `out` stays), the change
 *   mustn't sit in a for-of or for-in over that name, and no use that shares the name can run before it: one that ends
 *   first, sits inside it, shares a loop with it whose body the name's binding is outside, or sits in a nested function.
 *   A use shares the name unless it reads a property or element, is a change admitted here, calls a method in
 *   `nonAliasing`, is a for-of's iterable, a spread, a bare `return name;`, or binds the name again to a new object or
 *   array or to itself (`out = []`, `out = full ? [] : out`).
 * - A call (a tagged template too) is admitted only to a function lsc translates in a file of the unit, or one inside
 *   it, whose body the check reads; a name or dotted name in `externs`, which are trusted when the function they call
 *   is a package's (declared in a declaration file or under node_modules), never one of a file of the program's own
 *   outside the unit's, whose body the check doesn't read; `Math.*`, `Array.isArray`,
 *   `String.fromCharCode`; a method of a string, number, boolean or bigint; or a method in `mutators`, `nonAliasing` or
 *   `sharing` of a standard-library array, map or set. A `new` only of a standard-library collection or error. A
 *   standard-library call is handed only values no one can call, arrow or function expressions written in place, and
 *   the names of functions admitted above. Anything else is refused.
 */
export function mutationProblems(ts, program, source, files, extracted = new Map(), externs = new Set()) {
  const checker = program.getTypeChecker();
  const found = [];
  const lineOf = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const fromLibrary = symbol => (symbol?.declarations ?? []).length > 0 && symbol.declarations.every(declaredInTypeScriptLibrary);
  const resolved = symbol => symbol && (symbol.flags & ts.SymbolFlags.Alias) ? checker.getAliasedSymbol(symbol) : symbol;
  /**
   * The file a call's callee is declared in, when it is a function of a TypeScript file of the program's own (not a
   * declaration file, nor a package's under node_modules) outside the unit's files: the file to add to the unit.
   */
  const outsideOf = call => {
    if (!ts.isCallExpression(call)) return undefined;
    const callee = skipWrappers(ts, call.expression);
    const at = ts.isPropertyAccessExpression(callee) ? callee.name : callee;
    const declaration = (resolved(checker.getSymbolAtLocation(at))?.declarations ?? []).find(candidate => ts.isFunctionDeclaration(candidate) || ts.isVariableDeclaration(candidate));
    const file = declaration?.getSourceFile().fileName;
    return file !== undefined && !/\.d\.[cm]?ts$/.test(file) && !/(?:^|[\\/])node_modules[\\/]/.test(file) && !files.has(file) ? file : undefined;
  };
  const outsideFile = call => {
    const file = outsideOf(call);
    return file === undefined ? {} : { from: file };
  };
  const report = (node, fn, rule, fields) => found.push({ line: lineOf(node), function: nameOf(ts, fn), rule, ...fields });
  const text = node => node.getText(source).replace(/\s+/g, " ");

  // The functions lsc translates in a file of the unit, which the check reads there (every outermost function when
  // `extracted` has nothing for it). `lsc extract` reports each by its name and the line it starts on. It names a function
  // declaration at the file's top by its name (`<anonymous>` when it has none) and an arrow a variable statement there
  // binds by its variable's, as ts-morph spells them; such a function is read when lsc reports its name at its line.
  // lsc makes up the name of an arrow with a `//@ verify` line that a call at the top hands on, unlike any of theirs: a
  // reported function none of them has the name and line of is one of these, and every outermost function on its line,
  // or whose statement starts there, is read.
  const translated = new Map();
  const outermostOf = file => {
    if (translated.has(file)) return translated.get(file);
    const reported = extracted.get(file.fileName);
    const lineIn = node => file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
    const named = new Map();
    for (const statement of file.statements) {
      if (ts.isFunctionDeclaration(statement)) named.set(statement, statement.name?.getText(file) ?? "<anonymous>");
      if (ts.isVariableStatement(statement)) {
        for (const declaration of statement.declarationList.declarations) if (declaration.initializer && ts.isArrowFunction(declaration.initializer)) named.set(declaration.initializer, declaration.name.getText(file));
      }
    }
    const key = (name, line) => `${line} ${name}`;
    const claimed = new Set([...named].map(([fn, name]) => key(name, lineIn(fn))));
    const byName = new Set((reported ?? []).map(entry => key(entry.name, entry.line)));
    const madeUp = new Set((reported ?? []).filter(entry => !claimed.has(key(entry.name, entry.line))).map(entry => entry.line));
    const found = [];
    const visitTop = node => {
      if (ts.isFunctionLike(node) && node.body && !functionOf(ts, node)) {
        const statement = node.parent && ts.isVariableDeclaration(node.parent) ? node.parent.parent?.parent : undefined;
        if (reported === undefined || (named.has(node) && byName.has(key(named.get(node), lineIn(node)))) || madeUp.has(lineIn(node)) || (statement && madeUp.has(lineIn(statement)))) found.push(node);
        return;
      }
      ts.forEachChild(node, visitTop);
    };
    visitTop(file);
    translated.set(file, found);
    return found;
  };
  const outermost = outermostOf(source);
  /**
   * Whether `fn`, a function with a body, is one the check reads: in a file of the unit, one of the functions lsc
   * translates there or inside one, whose body the check of that file reads. A function lsc leaves out (in a namespace,
   * say, or a file outside the unit) is one whose contract lsc takes as an axiom, and isn't read.
   */
  const read = fn => {
    if (!files.has(fn.getSourceFile().fileName)) return false;
    const checked = new Set(outermostOf(fn.getSourceFile()));
    for (let at = fn; at; at = at.parent) if (checked.has(at)) return true;
    return false;
  };
  /** Whether every declaration of `symbol` is a function this check reads; an overload's signature counts for nothing. */
  const readable = symbol => {
    const verdicts = (resolved(symbol)?.declarations ?? []).map(declaration => {
      if (ts.isFunctionDeclaration(declaration)) {
        if (declaration.body) return read(declaration);
        const ambient = (declaration.modifiers ?? []).some(modifier => modifier.kind === ts.SyntaxKind.DeclareKeyword);
        return ambient ? false : undefined;
      }
      if (ts.isVariableDeclaration(declaration) && declaration.initializer && ts.isVariableDeclarationList(declaration.parent) && (declaration.parent.flags & ts.NodeFlags.Const)) {
        const value = skipWrappers(ts, declaration.initializer);
        return (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) && read(value);
      }
      return false;
    }).filter(verdict => verdict !== undefined);
    return verdicts.length > 0 && verdicts.every(Boolean);
  };

  /** The assignment, update, delete or loop that writes the field `access` names, at any depth of destructuring; else undefined. */
  const writes = access => {
    const assignment = node => ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment;
    let place = outerWrapper(ts, access);
    const at = place.parent;
    if (at && (((ts.isPrefixUnaryExpression(at) || ts.isPostfixUnaryExpression(at)) && (at.operator === ts.SyntaxKind.PlusPlusToken || at.operator === ts.SyntaxKind.MinusMinusToken)) || ts.isDeleteExpression(at))) return at;
    for (let parent = place.parent; parent; place = parent, parent = parent.parent) {
      if (assignment(parent) && parent.left === place) return parent;
      if ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === place) return parent;
      const pattern = ts.isArrayLiteralExpression(parent) || ts.isObjectLiteralExpression(parent) || ts.isSpreadElement(parent) || ts.isSpreadAssignment(parent)
        || ts.isShorthandPropertyAssignment(parent) || (ts.isPropertyAssignment(parent) && parent.initializer === place) || ts.isParenthesizedExpression(parent);
      if (!pattern) return undefined;
    }
    return undefined;
  };
  /** Whether a loop of `fn` holds both `a` and `b`, and `binding` outside its body, so its back edge runs one before the other on the same object. */
  const sharedLoop = (a, b, fn, binding) => {
    for (let at = a.parent; at && at !== fn; at = at.parent) if (isLoop(ts, at) && within(b, at) && !within(binding, at.statement)) return true;
    return false;
  };
  const methodName = callee => ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;

  /** Whether `node` makes an object or array no name holds yet: a literal, or the standard library's new Map, Set or Array. */
  const madeFresh = node => {
    const value = skipWrappers(ts, node);
    return ts.isObjectLiteralExpression(value) || ts.isArrayLiteralExpression(value)
      || (ts.isNewExpression(value) && ts.isIdentifier(value.expression) && ["Map", "Set", "Array"].includes(value.expression.text) && fromLibrary(checker.getSymbolAtLocation(value.expression)));
  };
  /** Whether each value `node` may take is one `madeFresh` makes or the name `symbol` itself: `[]`, or `full ? [] : out`. */
  const renews = (node, symbol) => {
    const value = skipWrappers(ts, node);
    if (ts.isConditionalExpression(value)) return renews(value.whenTrue, symbol) && renews(value.whenFalse, symbol);
    if (ts.isIdentifier(value)) return checker.getSymbolAtLocation(value) === symbol;
    return madeFresh(value);
  };
  /**
   * Whether `use`, a use of the fresh name `symbol`, is the target of an assignment `name = value`, or a branch of its
   * value, where each value it may take is a new object or array or the name itself, and the assignment is a statement of
   * its own. Such an assignment binds the name to what nothing else reaches, or leaves it as it was, so it shares nothing:
   * lsc's Lean binds the name to the same value. Used as a value (`const alias = (out = [])`), it hands the array on.
   */
  const renewal = (use, symbol) => {
    let at = use;
    while (at.parent && (wrapper(ts, at.parent) || (ts.isConditionalExpression(at.parent) && at.parent.condition !== at))) at = at.parent;
    const assignment = at.parent;
    if (!assignment || !ts.isBinaryExpression(assignment) || assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return false;
    if (at !== assignment.left && at !== assignment.right) return false;
    if (!statement(assignment)) return false;
    const target = skipWrappers(ts, assignment.left);
    return ts.isIdentifier(target) && checker.getSymbolAtLocation(target) === symbol && renews(assignment.right, symbol);
  };

  // Fresh names: a const or let bound to an object or array literal, or to the standard library's new Map, Set or Array.
  const fresh = new Map();
  for (const top of outermost) {
    const visit = node => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isVariableDeclarationList(node.parent) && (node.parent.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const))) {
        const made = madeFresh(node.initializer);
        // A loop's own binding is made once for the whole loop (a for's initializer) or bound to what it walks, never fresh.
        const loop = node.parent.parent && (ts.isForOfStatement(node.parent.parent) || ts.isForInStatement(node.parent.parent) || ts.isForStatement(node.parent.parent));
        if (made && !loop) fresh.set(checker.getSymbolAtLocation(node.name), { declaration: node, fn: functionOf(ts, node), shares: [], changes: [], walks: [] });
      }
      ts.forEachChild(node, visit);
    };
    visit(top);
  }

  /** Whether `change`, an expression, is a statement of its own, the only form lsc's Lean carries a change through. */
  const statement = change => {
    const outer = outerWrapper(ts, change);
    return Boolean(outer.parent && ts.isExpressionStatement(outer.parent));
  };
  // Every use of each fresh name, sorted into the changes it takes, the uses that share it and the loops that walk it.
  const changeOf = use => {
    const outer = outerWrapper(ts, use);
    const parent = outer.parent;
    if (!parent || !(ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) || parent.expression !== outer) return undefined;
    const written = writes(parent);
    // A for-of or for-in target is a change made on every turn of the loop, never a statement of its own: no fresh name's.
    if (written && (ts.isForOfStatement(written) || ts.isForInStatement(written))) return undefined;
    if (written) return { node: written, target: parent, resultUsed: !statement(written) };
    const place = outerWrapper(ts, parent);
    if (place.parent && ts.isCallExpression(place.parent) && place.parent.expression === place && mutators.includes(methodName(parent))) {
      const call = place.parent;
      return { node: call, target: call, resultUsed: !statement(call) };
    }
    return undefined;
  };
  for (const top of outermost) {
    const visit = node => {
      if (ts.isIdentifier(node)) {
        const symbol = node.parent && ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node ? checker.getShorthandAssignmentValueSymbol(node.parent) : checker.getSymbolAtLocation(node);
        const name = symbol && fresh.get(symbol);
        if (name && node !== name.declaration.name) {
          const outer = outerWrapper(ts, node);
          const parent = outer.parent;
          const change = changeOf(node);
          if (functionOf(ts, node) !== name.fn) name.shares.push({ node: outer, anywhere: true });
          else if (change) name.changes.push(change);
          else if (parent && (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) && parent.expression === outer) {
            const place = outerWrapper(ts, parent);
            const call = place.parent && ts.isCallExpression(place.parent) && place.parent.expression === place ? place.parent : undefined;
            if (call && !nonAliasing.includes(methodName(parent))) name.shares.push({ node: call });
          } else if (parent && (ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.expression === outer) name.walks.push(parent);
          else if (parent && (ts.isSpreadElement(parent) || ts.isSpreadAssignment(parent))) {
            // A spread copies the elements; the name itself stays unshared.
          } else if (parent && ts.isReturnStatement(parent)) {
            // A bare return ends the function.
          } else if (renewal(node, symbol)) {
            // Bound again to a new object or array, or kept as it is: `out = []`, `out = full ? [] : out`.
          } else name.shares.push({ node: outer });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(top);
  }

  const admitted = new Set();
  for (const [, name] of fresh) {
    for (const change of name.changes) {
      const fn = name.fn ?? source;
      const where = functionOf(ts, change.node) ?? fn;
      // A share runs before the change when it ends first, sits inside the change (`out.push(out)`, `out[0] = out`), holds
      // it, shares a loop with it that the binding is outside, or sits in a nested function, which may run at any time.
      const before = name.shares.find(share => share.anywhere || share.node.getEnd() <= change.node.getStart(source) || within(share.node, change.node) || within(change.node, share.node) || sharedLoop(share.node, change.node, fn, name.declaration));
      // A change in the loop's head, its target say, counts too: it runs on every turn.
      const walk = name.walks.find(loop => within(change.node, loop));
      if (change.resultUsed) report(change.node, where, "result-used", { name: name.declaration.name.text, detail: text(change.node) });
      else if (walk) report(change.node, where, "while-walked", { name: name.declaration.name.text, detail: text(change.node), by: { text: text(walk.expression), line: lineOf(walk) } });
      else if (before) report(change.node, where, "after-share", { name: name.declaration.name.text, detail: text(change.node), by: { text: text(before.node), line: lineOf(before.node) } });
      // Each target is admitted alone: one assignment can write a fresh name and a parameter (`[out[0], input[0]] = …`).
      admitted.add(change.target);
    }
  }

  // Every change not admitted through a fresh name, and every call the check can't read.
  const kindOf = target => {
    const at = skipWrappers(ts, target);
    if (at.kind === ts.SyntaxKind.ThisKeyword) return { kind: "this", name: "this" };
    if (!ts.isIdentifier(at)) return { kind: "held", name: text(at) };
    const declaration = checker.getSymbolAtLocation(at)?.valueDeclaration;
    return { kind: declaration && ts.isParameter(declaration) ? "parameter" : "other", name: at.text };
  };
  /** Whether every member of `type`, undefined and null left out, passes `test`. */
  const every = (type, test) => {
    const members = checker.getNonNullableType(type);
    return members.isUnion() ? members.types.every(test) : test(members);
  };
  const primitive = type => (type.flags & (ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.BigIntLike)) !== 0;
  const collection = type => Boolean(checker.isArrayType?.(type) || checker.isTupleType?.(type) || collections.includes(type.getSymbol()?.getName()));
  /** Whether the standard library's own `callee`, a property access, is a function or method on the lists; "pure" for one of lsc's pure calls. */
  const libraryCall = callee => {
    const object = skipWrappers(ts, callee.expression);
    const member = callee.name.text;
    // lsc's own pure calls (its classifyCall), which call nothing they're handed.
    if (ts.isIdentifier(object) && fromLibrary(checker.getSymbolAtLocation(object))) {
      if (object.text === "Math") return "pure";
      if ((object.text === "Array" && member === "isArray") || (object.text === "String" && member === "fromCharCode")) return "pure";
    }
    if (!fromLibrary(resolved(checker.getSymbolAtLocation(callee.name)))) return false;
    const type = checker.getTypeAtLocation(object);
    if (every(type, primitive)) return true;
    return every(type, collection) && (mutators.includes(member) || nonAliasing.includes(member) || sharing.includes(member));
  };
  /** `node` as a name or dotted name (`fs.readFileSync`), or undefined when it is anything else. */
  const dotted = node => {
    const at = skipWrappers(ts, node);
    if (ts.isIdentifier(at)) return at.text;
    if (!ts.isPropertyAccessExpression(at)) return undefined;
    const object = dotted(at.expression);
    return object === undefined ? undefined : `${object}.${at.name.text}`;
  };
  /** Whether the call or `new` `call` (or the tagged template) is one this check admits; "library" when the standard library's. */
  const knownCall = call => {
    const callee = skipWrappers(ts, ts.isTaggedTemplateExpression(call) ? call.tag : call.expression);
    if (!ts.isNewExpression(call) && externs.has(dotted(callee))) return outsideOf(call) === undefined ? "extern" : false;
    if (ts.isNewExpression(call)) return ts.isIdentifier(callee) && constructors.includes(callee.text) && fromLibrary(checker.getSymbolAtLocation(callee)) ? "library" : false;
    if (ts.isIdentifier(callee)) return readable(checker.getSymbolAtLocation(callee));
    if (!ts.isPropertyAccessExpression(callee)) return false;
    const symbol = resolved(checker.getSymbolAtLocation(callee.name));
    if ((symbol?.declarations ?? []).some(declaration => ts.isFunctionDeclaration(declaration) || ts.isVariableDeclaration(declaration))) return readable(symbol);
    const library = libraryCall(callee);
    return library === "pure" ? "pure" : library ? "library" : false;
  };
  /** Whether `type` is one whose base types, as an interface or class declares them, are all such that `test` holds. */
  const bases = (type, test) => {
    const declared = type.target ?? type;
    return (declared.objectFlags & ts.ObjectFlags.ClassOrInterface) === 0 || (checker.getBaseTypes(declared) ?? []).every(test);
  };
  /**
   * Whether no value of `type` can be called: each member is undefined, null, void or a primitive, or an object type
   * with properties and no call or construct signature that isn't `Function` or `Object` and extends neither. `any`,
   * `unknown`, a type parameter, `object`, `{}`, `never` and any type the check can't place may hold a function, so they
   * can be called; `seen` holds the types on the way here, so a type that leads back to itself can be called too.
   */
  const plainData = (type, seen = new Set()) => {
    if (seen.has(type) || (type.flags & (ts.TypeFlags.TypeParameter | ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0) return false;
    // Read before nullability is stripped, which leaves `never` of `undefined`, `null` or a union of them.
    if ((type.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void)) !== 0) return true;
    const inner = new Set([...seen, type]);
    if (type.isUnion()) return type.types.every(member => plainData(member, inner));
    const members = checker.getNonNullableType(type);
    if (members !== type && inner.has(members)) return false;
    if (members.isUnion() || members.isIntersection()) return members.types.every(member => plainData(member, inner));
    if (primitive(members) || (members.flags & (ts.TypeFlags.EnumLike | ts.TypeFlags.ESSymbolLike)) !== 0) return true;
    if ((members.flags & ts.TypeFlags.Object) === 0) return false;
    if (members.getCallSignatures().length > 0 || members.getConstructSignatures().length > 0) return false;
    if (["Function", "CallableFunction", "NewableFunction", "Object"].includes(members.getSymbol()?.getName())) return false;
    if (!bases(members, base => plainData(base, inner))) return false;
    return checker.getPropertiesOfType(members).length > 0;
  };
  /** Whether a value of `type`, a parameter's, may be called: any member has a call signature, or is `Function`, a type parameter, `any` or `unknown`. */
  const callable = (type, seen = new Set()) => {
    if (seen.has(type) || (type.flags & (ts.TypeFlags.TypeParameter | ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0) return true;
    const inner = new Set([...seen, type]);
    const members = checker.getNonNullableType(type);
    if (members.isUnion() || members.isIntersection()) return members.types.some(member => callable(member, inner));
    if (members.getCallSignatures().length > 0 || ["Function", "CallableFunction", "NewableFunction"].includes(members.getSymbol()?.getName())) return true;
    return !bases(members, base => !callable(base, inner));
  };
  /**
   * The first argument of `call`, a standard library's, that it may call and the check can't read. An argument is read
   * when it is an arrow or function expression written in place, or the name of a function the check reads; otherwise
   * it must be a value no one can call, at a parameter of the call's signature no one would call, with no `as` or
   * `<T>` cast, which can make any value pass for another. A spread passes its elements, which must be such values.
   */
  const unreadCallback = call => {
    const signature = checker.getResolvedSignature(call);
    const parameters = signature?.getParameters() ?? [];
    return (call.arguments ?? []).find((argument, index) => {
      if (ts.isSpreadElement(argument)) {
        const element = checker.getIndexInfoOfType?.(checker.getNonNullableType(checker.getTypeAtLocation(argument.expression)), ts.IndexKind.Number)?.type;
        return element === undefined || !plainData(element);
      }
      let value = argument;
      while (ts.isParenthesizedExpression(value) || ts.isNonNullExpression(value)) value = value.expression;
      if (ts.isAsExpression(value) || ts.isTypeAssertionExpression(value) || (ts.isSatisfiesExpression?.(value) ?? false)) return true;
      if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) return false;
      if (ts.isIdentifier(value) && readable(checker.getSymbolAtLocation(value))) return false;
      const parameter = parameters[Math.min(index, parameters.length - 1)];
      if (parameter === undefined || callable(checker.getTypeOfSymbolAtLocation(parameter, call))) return true;
      return !plainData(checker.getTypeAtLocation(value));
    });
  };
  for (const top of outermost) {
    const visit = node => {
      const fn = functionOf(ts, node) ?? top;
      if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node))) {
        const written = writes(node);
        if (written && !admitted.has(node)) {
          const loop = ts.isForOfStatement(written) || ts.isForInStatement(written);
          report(loop ? node : written, fn, "changes", { ...kindOf(node.expression), detail: text(loop ? node : written) });
        }
      }
      if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node)) {
        const known = knownCall(node);
        const callee = ts.isCallExpression(node) ? skipWrappers(ts, node.expression) : undefined;
        if (!known) report(node, fn, "unread-callee", { detail: text(node), ...outsideFile(node), ...callee !== undefined && externs.has(dotted(callee)) ? { extern: true } : {} });
        else if (callee && ts.isPropertyAccessExpression(callee) && mutators.includes(callee.name.text) && !admitted.has(node)) report(node, fn, "changes", { ...kindOf(callee.expression), detail: text(node) });
        if (known === "library") {
          const callback = unreadCallback(node);
          if (callback) report(node, fn, "unread-callback", { detail: text(node), by: { text: text(callback), line: lineOf(callback) } });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(top);
  }
  const seen = new Set();
  return found.filter(problem => {
    const key = JSON.stringify(problem);
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
