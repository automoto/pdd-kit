// Finds what in a LemmaScript file could define or redefine a property on an object, which lsc's Lean, reading every
// object as plain data, never follows: everything is refused but the forms this file lists. Takes the TypeScript
// compiler API lsc carries (`ts`), a source file of a program it made and that program's checker; accessors.ts runs it
// and words each problem.

import { declaredInTypeScriptLibrary, isTypeScriptLibrary } from "./typescript-library.mjs";

/** The only use of a global in `reachingGlobals` the check admits: a direct call of one of these `Object` members, which read an object and define nothing on it. */
export const pureObjectCalls = ["keys", "values", "entries", "fromEntries", "is", "hasOwn", "getOwnPropertyNames", "freeze", "isFrozen"];
/** The globals that reach property definition, proxies or new code; any other mention of them refuses, an alias included. */
export const reachingGlobals = ["Object", "Reflect", "Proxy", "globalThis", "global", "window", "self", "eval", "Function"];
/**
 * The member names that define or redefine a property, its accessors or an object's prototype, or reach `Object` and
 * `Function` from any object: refused on any receiver and in any spelling (a name, a string, a template, in brackets, in
 * parentheses or behind a cast).
 */
export const definingNames = ["assign", "defineProperty", "defineProperties", "setPrototypeOf", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__", "__proto__", "constructor", "prototype"];

/** The members of TypeScript's own `Math` whose result is a number whatever their arguments; `toString`, `valueOf` and the rest are left out. */
export const numericMath = ["abs", "acos", "acosh", "asin", "asinh", "atan", "atan2", "atanh", "cbrt", "ceil", "clz32", "cos", "cosh", "exp", "expm1", "floor", "fround", "hypot", "imul", "log", "log10", "log1p", "log2", "max", "min", "pow", "random", "round", "sign", "sin", "sinh", "sqrt", "tan", "tanh", "trunc"];

/** Whether `node` is a parenthesis, cast or non-null assertion around another expression, which leaves its value as it is. */
const wrapper = (ts, node) => ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node) || (ts.isSatisfiesExpression?.(node) ?? false);
/** `node` with the parentheses, casts and non-null assertions around it taken off. */
const unwrapped = (ts, node) => {
  let at = node;
  while (at && wrapper(ts, at)) at = at.expression;
  return at;
};
/** The outermost of the parentheses, casts and non-null assertions around `node`, or `node`. */
const wrapped = (ts, node) => {
  let at = node;
  while (at.parent && wrapper(ts, at.parent)) at = at.parent;
  return at;
};
/** Whether `node` is written to: an assignment's target (a compound one too), `++`/`--`, `delete`, or a destructuring or for-of/for-in target at any depth. */
const written = (ts, node) => {
  let place = wrapped(ts, node);
  const at = place.parent;
  if (at && (((ts.isPrefixUnaryExpression(at) || ts.isPostfixUnaryExpression(at)) && (at.operator === ts.SyntaxKind.PlusPlusToken || at.operator === ts.SyntaxKind.MinusMinusToken)) || ts.isDeleteExpression(at))) return true;
  for (let parent = place.parent; parent; place = parent, parent = parent.parent) {
    if (ts.isBinaryExpression(parent) && parent.left === place && parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment) return true;
    if ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === place) return true;
    const pattern = ts.isArrayLiteralExpression(parent) || ts.isObjectLiteralExpression(parent) || ts.isSpreadElement(parent) || ts.isSpreadAssignment(parent)
      || ts.isShorthandPropertyAssignment(parent) || (ts.isPropertyAssignment(parent) && parent.initializer === place) || ts.isParenthesizedExpression(parent);
    if (!pattern) return false;
  }
  return false;
};
/** Whether `node` sits in a type, which runs nothing; a class's `extends` clause is a value. */
const inType = (ts, node) => {
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isExpressionWithTypeArguments(at) && at.parent && ts.isHeritageClause(at.parent) && ts.isClassLike(at.parent.parent) && at.parent.token === ts.SyntaxKind.ExtendsKeyword) return false;
    if (ts.isTypeNode(at)) return true;
    if (ts.isStatement(at) || ts.isSourceFile(at)) return false;
  }
  return false;
};

/**
 * Which expressions of `program` are a number (or a bigint) at run time by how they are built, whatever TypeScript's
 * types say, which casts, `any`, covariant arrays and narrowing can make lie: so the member such a key names is spelled
 * as a number (`NaN` and `Infinity` too), which no built-in object holds as a function or an accessor. Read over the
 * unit's files and those they import (`unitFiles`):
 *
 * - a number literal; `-`, `+`, `~`, `++` and `--` of anything; `-`, `*`, `/`, `%`, `**`, `&`, `|`, `^`, `<<`, `>>` and
 *   `>>>` of anything; `a + b` of two such numbers; such a number in parentheses, behind a cast or `!`, or in both arms
 *   of `c ? a : b`;
 * - a direct call of a member in `numericMath` on TypeScript's own `Math`, when every mention of it in the whole program
 *   reads one of its members and writes none, and no file of the program takes hold of the global object
 *   (`globalHold`), so nothing can replace one;
 * - a `let` or `const` (never `var`) whose initializer and every assignment are such numbers (`-=`, `*=` and the other
 *   arithmetic ones always are); a for-of or for-in head, a destructuring or no initializer makes it no number;
 * - a parameter, neither rest nor destructured and declared as a number or a bigint and nothing else, of a function
 *   declaration or a function or arrow bound to a `const`, with no `arguments` in that function, whose default and every
 *   argument the unit's own calls pass are such numbers. Every mention of the function must be a direct call, by any
 *   name an import or export gives it, or as `ns.name`: any other (a value, `.call`, `new`, its module's namespace, or one
 *   that exports or re-exports it, as a value or in `ns[…]`, a named function expression's own name for itself, a spread
 *   before the parameter, a call that leaves it out without a default, a dynamic `import()` or `require` in those files) makes
 *   its parameters no number. A caller outside the unit is assumed to pass the types its parameters declare.
 *
 * It is the greatest fixpoint: every candidate is a number until one of its bindings isn't, so a loop counter's
 * `i = i + 1` keeps it one. `number(expression)` answers for one expression; `causes(source)` lists the calls and
 * mentions in `source` that keep a parameter some element read is keyed by from being one, each as `{ node, kind }`;
 * `mathLost` is the first node of the program that stops `Math`'s results counting as numbers, with why, or undefined.
 * With `trustMath`, they count whatever the program holds: what the keys would be but for `mathLost`.
 */
/**
 * The program's own files `runtimeNumbers` reads: the unit's files and every file they import, re-export or `require` by
 * an `import x = require(…)`, however deep, as TypeScript resolves them; every own file of the program when no unit is
 * given. lsc's program holds the whole tsconfig project, so a file that neither is in the unit nor is imported by it
 * (another module's `import()`, a test) calls the unit's functions from outside it, and passes what their parameters
 * declare. A dynamic `import()` or `require` call inside these files still makes every parameter no number.
 */
const unitFiles = (ts, program, unit) => {
  const own = file => file !== undefined && !file.isDeclarationFile && !program.isSourceFileFromExternalLibrary(file) && !isTypeScriptLibrary(file);
  if (unit === undefined) return program.getSourceFiles().filter(own);
  const checker = program.getTypeChecker();
  const reached = new Set();
  const queue = [...unit];
  while (queue.length) {
    const file = queue.pop();
    if (!own(file) || reached.has(file)) continue;
    reached.add(file);
    for (const statement of file.statements) {
      const specifier = ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement) ? statement.moduleSpecifier
        : ts.isImportEqualsDeclaration(statement) && ts.isExternalModuleReference(statement.moduleReference) ? statement.moduleReference.expression : undefined;
      if (specifier === undefined) continue;
      for (const declaration of checker.getSymbolAtLocation(specifier)?.declarations ?? []) if (ts.isSourceFile(declaration)) queue.push(declaration);
    }
  }
  return program.getSourceFiles().filter(file => reached.has(file));
};

const runtimeNumbers = (ts, program, unit, trustMath = false) => {
  const checker = program.getTypeChecker();
  const library = declaredInTypeScriptLibrary;
  const files = unitFiles(ts, program, unit);
  const symbolOf = node => {
    const parent = node.parent;
    const symbol = parent && ts.isShorthandPropertyAssignment(parent) && parent.name === node ? checker.getShorthandAssignmentValueSymbol(parent) : checker.getSymbolAtLocation(node);
    return symbol && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol;
  };
  /** Each `let`, `const` and tracked parameter: the expressions it is ever bound to, and `broken` when one binding can't be read. */
  const bindings = new Map();
  /** Each function whose parameters `bindings` tracks: its node, its parameters by run-time position, its calls and the mentions that let it escape. */
  const functions = new Map();
  const track = (symbol, node) => {
    if (symbol === undefined || functions.has(symbol)) return;
    let usesArguments = false;
    const look = at => {
      if (ts.isIdentifier(at) && at.text === "arguments") usesArguments = true;
      ts.forEachChild(at, look);
    };
    look(node);
    const parameters = node.parameters.filter(parameter => !(ts.isIdentifier(parameter.name) && parameter.name.text === "this"));
    const entry = { node, parameters: [], calls: [], escapes: [] };
    parameters.forEach((parameter, index) => {
      const symbol = ts.isIdentifier(parameter.name) ? symbolOf(parameter.name) : undefined;
      if (symbol === undefined) return;
      // A caller outside the unit passes what the parameter declares, so it must declare a number or a bigint and nothing else.
      const declared = checker.getTypeAtLocation(parameter);
      const numeric = (declared.isUnion() ? declared.types : [declared]).every(member => (member.flags & (ts.TypeFlags.NumberLike | ts.TypeFlags.BigIntLike)) !== 0);
      const binding = { sources: parameter.initializer ? [parameter.initializer] : [], broken: Boolean(parameter.dotDotDotToken) || usesArguments || !numeric, defaulted: Boolean(parameter.initializer) };
      bindings.set(symbol, binding);
      entry.parameters.push({ symbol, index, binding });
    });
    functions.set(symbol, entry);
  };
  let dynamicImport = false;
  /**
   * The types a value of `type` may be: each arm of a union, through a type parameter's constraint and an alias, which
   * may be a union in turn. TypeScript's own lookup on a union answers only for a member every arm has.
   */
  const arms = (type, seen = new Set()) => {
    if (seen.has(type)) return [];
    seen.add(type);
    const apparent = checker.getApparentType(type);
    if (apparent.isUnion()) return apparent.types.flatMap(arm => arms(arm, seen));
    return type.isUnion() ? type.types.flatMap(arm => arms(arm, seen)) : [apparent];
  };
  /** Whether a value of `type` may hold a member called `name`: whether any type it may be has one. */
  const mayHold = (type, name) => arms(type).some(arm => checker.getPropertyOfType(arm, name) !== undefined);
  /**
   * The member `node` reads, for a member access (`x.name`, `x["name"]`, `x[("name")]`) or a destructuring's key
   * (`{ name: v }`, `{ ["name"]: v }`, as a binding or as an assignment's target): the key's spelling, or `null` for a key
   * the check can't read. Undefined for any other node: an object literal that builds an object reads nothing.
   */
  const memberRead = node => {
    /** A key's spelling: an identifier's, or a literal's (behind parentheses and casts); null for any other key. */
    const keyOf = (key, identifierIsName) => {
      const at = key && ts.isComputedPropertyName(key) ? unwrapped(ts, key.expression) : unwrapped(ts, key);
      if (!at) return null;
      if (ts.isStringLiteralLike(at) || ts.isNumericLiteral(at)) return at.text;
      return identifierIsName && !ts.isComputedPropertyName(key) && ts.isIdentifier(at) ? at.text : null;
    };
    if (ts.isPropertyAccessExpression(node)) return node.name.text;
    if (ts.isElementAccessExpression(node)) return keyOf(node.argumentExpression, false);
    const destructured = ts.isBindingElement(node) && node.parent && ts.isObjectBindingPattern(node.parent) ? node.propertyName ?? node.name
      : (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) && node.parent && assignedTo(node.parent) ? node.name : undefined;
    return destructured === undefined ? undefined : keyOf(destructured, true);
  };
  /** The key expression of an element access or of a destructuring's computed key, `node`. */
  const keyExpression = node => {
    const key = ts.isElementAccessExpression(node) ? node.argumentExpression : ts.isBindingElement(node) ? node.propertyName ?? node.name : node.name;
    return key && ts.isComputedPropertyName(key) ? key.expression : key;
  };
  /**
   * The names key expression `key` may hold by its type: each string or number literal the type may be, through a union,
   * a type parameter's constraint and `keyof` (`const k = "constructor"`, `` `${"con"}structor` ``, `K extends "Math"`).
   * Undefined when it may be any other string, a number, a symbol or anything else.
   */
  const keyNames = key => {
    const names = [];
    const visit = type => {
      const at = (type.flags & ts.TypeFlags.Instantiable) !== 0 ? checker.getBaseConstraintOfType(type) : type;
      if (at === undefined) return false;
      if (at.isUnion()) return at.types.every(visit);
      if (!at.isStringLiteral() && !at.isNumberLiteral()) return false;
      names.push(String(at.value));
      return true;
    };
    return key && visit(checker.getTypeAtLocation(key)) ? names : undefined;
  };
  /** Whether a value of `type` may be a function: a type with a call or construct signature, or TypeScript's own `Function`. */
  const callable = type => arms(type).some(arm => arm.getCallSignatures().length > 0 || arm.getConstructSignatures().length > 0
    || (["Function", "CallableFunction", "NewableFunction"].includes(String(arm.symbol?.escapedName)) && (arm.symbol.declarations ?? []).every(library)));
  /**
   * Whether `node` may read the member called `name` of an object: a member read (`memberRead`) by that name; one by a
   * key whose type may be that name (`keyNames`); a member access by a key the check can't read, on an object whose type
   * has a member of that name (the global object's type has every global); and a destructuring by such a key, which may
   * read any member of anything. In the unit's files (`inUnit`), a key the check
   * can't read on an object typed `any` or `unknown` may reach anything too, since nothing there says what it is. A key
   * the check can't read on any other object, and on an untyped one outside the unit, is taken to reach no built-in:
   * code outside the unit is taken to use what TypeScript says of its values, and lsc's own Lean takes `Math`'s members
   * to be the built-ins, so a write through a computed key on an untyped value outside the unit is assumed not to
   * replace a Math built-in.
   */
  const reaches = (node, name, inUnit) => {
    const key = memberRead(node);
    if (key !== null) return key === name;
    if (keyNames(keyExpression(node))?.includes(name)) return true;
    if (!ts.isElementAccessExpression(node)) return true;
    const type = checker.getTypeAtLocation(node.expression);
    return (inUnit && arms(type).some(arm => (arm.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0)) || mayHold(type, name);
  };
  /**
   * Whether `node` hands an object holding the member called `name` to a function (a call's or `new`'s argument whose
   * type has it: `Object.assign(globalThis, …)`, `Reflect.set(globalThis, …)`, `Object.defineProperty(globalThis, …)`),
   * or builds an object with a key spelled `name` (`{ name: … }`, `{ ["name"]: … }`), which `Object.assign` can copy on.
   */
  const handsOn = (node, name) => {
    if (ts.isCallExpression(node) && reflectiveTarget(node)) return true;
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) return (node.arguments ?? []).some(argument => mayHold(checker.getTypeAtLocation(argument), name));
    if (!(ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node))) return false;
    const key = ts.isComputedPropertyName(node.name) ? unwrapped(ts, node.name.expression) : node.name;
    return Boolean(key && (ts.isIdentifier(key) || ts.isStringLiteralLike(key)) && key.text === name);
  };
  /** The globals whose members read or write any property by a key given at run time. */
  const reflectors = ["Reflect", "Object"];
  /** The reflective call `call` makes, as `{ owner, member, target, key }` for `Reflect.get(target, key)`; undefined for any other call. */
  const reflectiveCall = call => {
    const callee = unwrapped(ts, call.expression);
    if (!ts.isPropertyAccessExpression(callee) || !ts.isIdentifier(callee.expression) || !reflectors.includes(callee.expression.text)) return undefined;
    return { owner: callee.expression.text, member: callee.name.text, target: call.arguments[0], key: call.arguments[1] };
  };
  /**
   * Whether `node` mentions TypeScript's own `Reflect` or `Object` other than to call one of its members directly
   * (`Reflect.get(…)`), the one form `reflectiveCall` reads: an alias, a destructuring, a member taken without a call or
   * by a computed key can reach any property, `require` and `constructor` included, by a key given at run time.
   */
  const reflectorAlias = node => {
    if (!ts.isIdentifier(node) || !reflectors.includes(node.text) || inType(ts, node) || (node.parent && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) return false;
    const symbol = symbolOf(node);
    if (symbol === undefined || (symbol.declarations ?? []).length === 0 || !symbol.declarations.every(declaration => library(declaration) || declaration.getSourceFile().isDeclarationFile)) return false;
    const outer = wrapped(ts, node);
    const member = outer.parent;
    if (!member || !ts.isPropertyAccessExpression(member) || member.expression !== outer) return true;
    const callee = wrapped(ts, member);
    return !(callee.parent && ts.isCallExpression(callee.parent) && callee.parent.expression === callee);
  };
  /**
   * Whether `call` writes or reads a member reflectively (`Reflect.set`, `get`, `defineProperty`,
   * `getOwnPropertyDescriptor` or `setPrototypeOf`, `Object.defineProperty`, `defineProperties`, `assign`,
   * `setPrototypeOf`, `getOwnPropertyDescriptor` or `getOwnPropertyDescriptors`) on a target the global object may have
   * been widened into: one typed `any`, `unknown`, `object`, `Object` or `{}` (other than an object literal it builds
   * there, as `Object.assign({}, …)` does), one whose string-keyed members may be objects (`Record<string, any>`), or one
   * that may hold any global.
   */
  const reflectiveTarget = call => {
    const reflective = reflectiveCall(call);
    const members = { Reflect: ["set", "get", "defineProperty", "getOwnPropertyDescriptor", "setPrototypeOf"], Object: ["defineProperty", "defineProperties", "assign", "setPrototypeOf", "getOwnPropertyDescriptor", "getOwnPropertyDescriptors"] }[reflective?.owner];
    if (!members?.includes(reflective.member) || reflective.target === undefined) return false;
    const type = checker.getTypeAtLocation(reflective.target);
    const plain = t => (t.isUnion() ? t.types.flatMap(plain) : [t]);
    const fresh = ts.isObjectLiteralExpression(unwrapped(ts, reflective.target));
    /** TypeScript's own `Object` interface, or `{}`: a type with no member, signature or index, which every object is. */
    const anyObject = arm => ((arm.symbol?.escapedName === "Object" && (arm.symbol.declarations ?? []).every(library))
      || ((arm.flags & ts.TypeFlags.Object) !== 0 && checker.getPropertiesOfType(arm).length === 0 && arm.getCallSignatures().length === 0 && arm.getConstructSignatures().length === 0 && checker.getIndexInfosOfType(arm).length === 0));
    const loose = t => plain(t).some(arm => (arm.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.NonPrimitive)) !== 0 || (!fresh && anyObject(arm)));
    const objects = t => plain(t).some(arm => (arm.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.NonPrimitive | ts.TypeFlags.Object | ts.TypeFlags.TypeParameter)) !== 0);
    return loose(type) || mayHold(type, "Math") || arms(type).some(arm => checker.getIndexInfosOfType(arm).some(info => (info.keyType.flags & ts.TypeFlags.String) !== 0 && objects(info.type)));
  };
  /** Whether object or array literal `literal` is a destructuring assignment's target, or part of one: `({ a } = x)`, `for ({ a } of xs)`. */
  const assignedTo = literal => {
    let at = literal;
    while (at.parent && (ts.isParenthesizedExpression(at.parent) || ts.isArrayLiteralExpression(at.parent) || ts.isSpreadElement(at.parent)
      || ((ts.isPropertyAssignment(at.parent) || ts.isShorthandPropertyAssignment(at.parent)) && at.parent.parent && ts.isObjectLiteralExpression(at.parent.parent)) || ts.isObjectLiteralExpression(at.parent))) {
      at = at.parent;
    }
    const parent = at.parent;
    return Boolean(parent && ((ts.isBinaryExpression(parent) && parent.left === at && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken)
      || ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === at)));
  };
  const declare = node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && ts.isVariableDeclarationList(node.parent) && (node.parent.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) !== 0) {
      // A for-of or for-in head has no initializer.
      const symbol = symbolOf(node.name);
      if (symbol !== undefined) bindings.set(symbol, { sources: node.initializer ? [node.initializer] : [], broken: !node.initializer });
      const value = node.initializer && unwrapped(ts, node.initializer);
      // A named function expression calls itself by a name of its own, which no call here is counted under.
      if ((node.parent.flags & ts.NodeFlags.Const) !== 0 && value && (ts.isArrowFunction(value) || (ts.isFunctionExpression(value) && !value.name))) track(symbol, value);
    }
    if (ts.isFunctionDeclaration(node) && node.name && node.body) track(symbolOf(node.name), node);
    // A dynamic import, or `require` in any form a value can take (called, cast, renamed, `module.require`), can load a
    // module's namespace and call its functions by no name the check counts.
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) dynamicImport = true;
    if ((ts.isIdentifier(node) && node.text === "require" && !inType(ts, node)) || reaches(node, "require", true) || (ts.isCallExpression(node) || ts.isNewExpression(node)) && handsOn(node, "require") || reflectorAlias(node)) dynamicImport = true;
    ts.forEachChild(node, declare);
  };
  for (const file of files) declare(file);
  const assignments = [ts.SyntaxKind.EqualsToken, ts.SyntaxKind.PlusEqualsToken, ts.SyntaxKind.BarBarEqualsToken, ts.SyntaxKind.AmpersandAmpersandEqualsToken, ts.SyntaxKind.QuestionQuestionEqualsToken];
  let mathKept = true;
  /** The first node that stops Math's results counting as numbers, and why (a `MathLoss`). */
  let mathLost;
  const loseMath = (node, reason) => {
    if (mathKept) mathLost = { node, reason };
    mathKept = false;
  };
  const escapeModule = (module, reference, seen) => {
    if (seen.has(module)) return;
    seen.add(module);
    for (const exported of checker.getExportsOfModule(module)) {
      const target = (exported.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(exported) : exported;
      functions.get(target)?.escapes.push(reference);
      if ((target.flags & (ts.SymbolFlags.ValueModule | ts.SymbolFlags.NamespaceModule)) !== 0) escapeModule(target, reference, seen);
    }
  };
  /** Whether `name`, an identifier, names its own declaration, an import or export of it, or a member, rather than mentioning a value. */
  const declarationName = name => {
    const parent = name.parent;
    return Boolean(parent && ((ts.isFunctionDeclaration(parent) || ts.isVariableDeclaration(parent) || ts.isParameter(parent) || ts.isBindingElement(parent)) && parent.name === name
      || ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent) || ts.isImportEqualsDeclaration(parent) || ts.isExportSpecifier(parent) || ts.isExportAssignment(parent)
      || (ts.isPropertyAccessExpression(parent) && parent.name === name && !functions.has(symbolOf(name)))));
  };
  const mention = node => {
    if (ts.isIdentifier(node) && !declarationName(node) && !inType(ts, node)) {
      const symbol = symbolOf(node);
      if (node.text === "Math" && (symbol?.declarations ?? []).length > 0 && symbol.declarations.every(library)) {
        const member = node.parent;
        if (!member || !ts.isPropertyAccessExpression(member) || member.expression !== node) loseMath(node, "math-value");
        else if (written(ts, member)) loseMath(member, "math-write");
      }
      const binding = bindings.get(symbol);
      if (binding !== undefined) {
        const place = wrapped(ts, node);
        const parent = place.parent;
        if (parent && ts.isBinaryExpression(parent) && parent.left === place && parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
          // `[i = 0] = xs` writes xs[0] unless it is undefined: a default in a destructuring is a destructuring write.
          if (written(ts, parent)) binding.broken = true;
          else if (assignments.includes(parent.operatorToken.kind)) binding.sources.push(parent.right);
        } else if (!(parent && (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent)) && (parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken)) && written(ts, node)) binding.broken = true;
      }
    }
    // A module's namespace, by its name or as `a.ns`, used other than as `ns.name` (`ns[…]` included): every function it
    // exports can be called without a name, and so can those of each namespace it exports, re-exported ones included.
    const own = node.parent && (ts.isImportSpecifier(node.parent) || ts.isImportClause(node.parent) || ts.isNamespaceImport(node.parent) || ts.isImportEqualsDeclaration(node.parent)
      || ts.isExportSpecifier(node.parent) || ts.isExportAssignment(node.parent) || ts.isNamespaceExport(node.parent) || (ts.isModuleDeclaration(node.parent) && node.parent.name === node));
    const module = ts.isIdentifier(node) && !own && !inType(ts, node) ? symbolOf(node) : undefined;
    if (module !== undefined && (module.flags & (ts.SymbolFlags.ValueModule | ts.SymbolFlags.NamespaceModule)) !== 0) {
      const reference = node.parent && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node ? node.parent : node;
      if (!(reference.parent && ts.isPropertyAccessExpression(reference.parent) && reference.parent.expression === reference)) escapeModule(module, reference, new Set());
    }
    const entry = ts.isIdentifier(node) && !declarationName(node) && !inType(ts, node) ? functions.get(symbolOf(node)) : undefined;
    if (entry !== undefined) {
      const reference = node.parent && ts.isPropertyAccessExpression(node.parent) && node.parent.name === node ? node.parent : node;
      const callee = wrapped(ts, reference);
      if (callee.parent && ts.isCallExpression(callee.parent) && callee.parent.expression === callee) entry.calls.push(callee.parent);
      else entry.escapes.push(reference);
    }
    ts.forEachChild(node, mention);
  };
  for (const file of files) mention(file);
  // Math is one object for the whole program: a file that writes one of its members, hands Math on as a value, or may
  // reach it as a member of another object (`globalThis.Math`, `g[("Math")]`, `g[key]` on the global object or `any`),
  // can replace what the unit calls without calling the unit at all, so Math is read over every file of the program.
  let inUnit = false;
  /** The global object's own names, and the globals that run a string as code, which can name it. */
  const globalNames = ["globalThis", "global", "window", "self", "top", "parent", "frames", "eval", "Function"];
  /** The members every object inherits from `Object.prototype`: on the global object, `valueOf()` hands it back and `__defineGetter__` redefines a global. */
  const inheritedNames = ["constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "toString", "valueOf", "__proto__", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"];
  /** Whether module specifier `specifier` names a built-in module that runs code in the program's own realm (`node:vm`, `node:inspector`, `node:repl`). */
  const realmModule = specifier => specifier !== undefined && ts.isStringLiteralLike(specifier) && ["vm", "inspector", "inspector/promises", "repl"].includes(specifier.text.replace(/^node:/, ""));
  /** Whether `file`'s directive prologue, the string statements it starts with, holds `"use strict"` as written, with no escape. */
  const strictPrologue = file => {
    for (const statement of file.statements) {
      if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) return false;
      if (["\"use strict\"", "'use strict'"].includes(file.text.slice(statement.expression.getStart(file), statement.expression.end))) return true;
    }
    return false;
  };
  /** Whether `file` runs as sloppy-mode code, where a function called with no receiver gets the global object as `this`: neither an ES module nor `"use strict"` in its prologue. */
  const sloppy = file => file.impliedNodeFormat !== ts.ModuleKind.ESNext && !strictPrologue(file) && !file.statements.some(esmStatement);
  /**
   * Whether `statement` is ES module syntax that survives type stripping, so the file runs as strict-mode code: an
   * `import` or `export … from` or `export { … }` other than a whole `import type` or `export type` (type stripping
   * keeps the clause, `import {} from "./x"` and `export {}` too), an exported `const`, `let`, `var`, function with a
   * body or class, or `export default`. An `import type`, `export type`, an exported `interface`, `namespace` or `enum`
   * (stripped, or not erasable), a `declare`, and CommonJS's `import x = require(…)` and `export =` aren't.
   */
  const esmStatement = statement => {
    if (ts.isImportDeclaration(statement)) return !statement.importClause?.isTypeOnly;
    if (ts.isExportDeclaration(statement)) return !statement.isTypeOnly;
    if (ts.isExportAssignment(statement)) return !statement.isExportEquals;
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) ?? [] : [];
    return modifiers.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword) && !modifiers.some(modifier => modifier.kind === ts.SyntaxKind.DeclareKeyword)
      && (ts.isVariableStatement(statement) || (ts.isFunctionDeclaration(statement) && statement.body !== undefined) || ts.isClassDeclaration(statement));
  };
  let sloppyFile = false;
  /**
   * Whether `node` may read `constructor`, which is `Function` on every function: a member read by that name or by a key
   * whose type may be it, or a key the check can't read on a function; a reflective read (`Reflect.get`,
   * `getOwnPropertyDescriptor`, `Object.getOwnPropertyDescriptor`) by such a key or by any key the check can't read, on
   * any target, since a function typed as some other object still has one; or a read of all of an object's members
   * (`Object.getOwnPropertyDescriptors`), whose prototype may be `Function.prototype` whatever its type says. A member read whose value only has its `name` read (`error.constructor.name`)
   * keeps no function, so it takes hold of nothing.
   */
  const readsConstructor = node => {
    const reflective = ts.isCallExpression(node) ? reflectiveCall(node) : undefined;
    if (reflective !== undefined) {
      const readers = { Reflect: ["get", "getOwnPropertyDescriptor"], Object: ["getOwnPropertyDescriptor", "getOwnPropertyDescriptors"] }[reflective.owner];
      if (!readers.includes(reflective.member) || reflective.target === undefined) return false;
      return reflective.member === "getOwnPropertyDescriptors" || (keyNames(reflective.key)?.includes("constructor") ?? true);
    }
    const key = memberRead(node);
    const names = key === null ? keyNames(keyExpression(node)) : undefined;
    const reads = key !== null ? key === "constructor" && !inType(ts, node)
      : names ? names.includes("constructor") : ts.isElementAccessExpression(node) && callable(checker.getTypeAtLocation(node.expression));
    const outer = wrapped(ts, node);
    const use = outer.parent;
    return reads && !(use && ts.isPropertyAccessExpression(use) && use.expression === outer && use.name.text === "name");
  };
  /**
   * Whether `node` takes hold of the global object, or of code that can: a name in `globalNames` other than to read or
   * write one member of the global object by its name, one neither Math nor in `globalNames`, `reflectors` or
   * `inheritedNames` (as `globalThis.fetch = …` does); `Reflect` or `Object` other than to call a member directly (`reflectorAlias`); a read of
   * `constructor` (`readsConstructor`); a module that runs code in the program's realm, imported, required or loaded by
   * `import()`; or `this` in sloppy-mode code outside a class. Every way to Math but its
   * own name starts at one of these, a key or a module name the check can't read aside, so once none is in the program no
   * typed alias of the global object (a widened `object`, a mapped or indexed type, a setter's argument) can hold Math.
   */
  const globalHold = node => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return realmModule(node.moduleSpecifier);
    if (ts.isExternalModuleReference(node)) return realmModule(node.expression);
    if (ts.isCallExpression(node) && realmModule(node.arguments[0])) return true;
    if (readsConstructor(node) || reflectorAlias(node)) return true;
    if (node.kind === ts.SyntaxKind.ThisKeyword) return sloppyFile && !ts.findAncestor(node, ts.isClassLike);
    if (!ts.isIdentifier(node) || !globalNames.includes(node.text) || declarationName(node) || inType(ts, node)) return false;
    const symbol = symbolOf(node);
    if (symbol === undefined || !(symbol.declarations ?? []).every(declaration => library(declaration) || declaration.getSourceFile().isDeclarationFile)) return false;
    const outer = wrapped(ts, node);
    const member = outer.parent;
    return node.text === "eval" || node.text === "Function" || !member || !ts.isPropertyAccessExpression(member) || member.expression !== outer
      || [...globalNames, ...reflectors, ...inheritedNames, "Math"].includes(member.name.text);
  };
  const mathMention = node => {
    if (reaches(node, "Math", inUnit)) loseMath(node, "math-reach");
    else if (handsOn(node, "Math")) loseMath(node, "math-handed");
    else if (globalHold(node)) loseMath(node, "global-hold");
    if (ts.isIdentifier(node) && node.text === "Math" && !declarationName(node) && !inType(ts, node)) {
      const symbol = symbolOf(node);
      if ((symbol?.declarations ?? []).length > 0 && symbol.declarations.every(library)) {
        const member = node.parent;
        if (!member || !ts.isPropertyAccessExpression(member) || member.expression !== node) loseMath(node, "math-value");
        else if (written(ts, member)) loseMath(member, "math-write");
      }
    }
    ts.forEachChild(node, mathMention);
  };
  for (const file of unitFiles(ts, program, undefined)) {
    inUnit = files.includes(file);
    sloppyFile = sloppy(file);
    mathMention(file);
  }
  for (const [, entry] of functions) {
    for (const { index, binding } of entry.parameters) {
      if (dynamicImport || entry.escapes.length) binding.broken = true;
      for (const call of entry.calls) {
        const spread = call.arguments.findIndex(argument => ts.isSpreadElement(argument));
        if (spread !== -1 && spread <= index) binding.broken = true;
        else if (index < call.arguments.length) binding.sources.push(call.arguments[index]);
        else if (!binding.defaulted) binding.broken = true;
      }
    }
  }
  const numbers = new Set([...bindings].filter(([, binding]) => !binding.broken).map(([symbol]) => symbol));
  const always = [ts.SyntaxKind.MinusToken, ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken, ts.SyntaxKind.PercentToken, ts.SyntaxKind.AsteriskAsteriskToken, ts.SyntaxKind.AmpersandToken, ts.SyntaxKind.BarToken, ts.SyntaxKind.CaretToken, ts.SyntaxKind.LessThanLessThanToken, ts.SyntaxKind.GreaterThanGreaterThanToken, ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken];
  const number = expression => {
    const at = unwrapped(ts, expression);
    if (!at) return false;
    if (ts.isNumericLiteral(at) || ts.isBigIntLiteral(at) || ts.isPostfixUnaryExpression(at)) return true;
    if (ts.isPrefixUnaryExpression(at)) return [ts.SyntaxKind.MinusToken, ts.SyntaxKind.PlusToken, ts.SyntaxKind.TildeToken, ts.SyntaxKind.PlusPlusToken, ts.SyntaxKind.MinusMinusToken].includes(at.operator);
    if (ts.isBinaryExpression(at)) {
      const operator = at.operatorToken.kind;
      if (always.includes(operator)) return true;
      if (operator === ts.SyntaxKind.PlusToken) return number(at.left) && number(at.right);
      if (operator === ts.SyntaxKind.CommaToken) return number(at.right);
      return false;
    }
    if (ts.isConditionalExpression(at)) return number(at.whenTrue) && number(at.whenFalse);
    if (ts.isIdentifier(at)) return numbers.has(symbolOf(at));
    if (ts.isCallExpression(at)) {
      const callee = unwrapped(ts, at.expression);
      if (!(mathKept || trustMath) || !callee || !ts.isPropertyAccessExpression(callee) || !ts.isIdentifier(callee.expression) || callee.expression.text !== "Math" || !numericMath.includes(callee.name.text)) return false;
      const declarations = symbolOf(callee.expression)?.declarations ?? [];
      return declarations.length > 0 && declarations.every(library);
    }
    return false;
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const symbol of [...numbers]) {
      if (bindings.get(symbol).sources.every(number)) continue;
      numbers.delete(symbol);
      changed = true;
    }
  }
  // The parameters some element read is keyed by, through the bindings and `+`s that feed its key.
  const keyed = new Set();
  const demand = expression => {
    const at = unwrapped(ts, expression);
    if (!at) return;
    if (ts.isIdentifier(at)) {
      const symbol = symbolOf(at);
      const binding = bindings.get(symbol);
      if (binding === undefined || keyed.has(symbol)) return;
      keyed.add(symbol);
      for (const source of binding.sources) demand(source);
    } else if (ts.isBinaryExpression(at) && (at.operatorToken.kind === ts.SyntaxKind.PlusToken || at.operatorToken.kind === ts.SyntaxKind.CommaToken)) {
      if (at.operatorToken.kind === ts.SyntaxKind.PlusToken) demand(at.left);
      demand(at.right);
    } else if (ts.isConditionalExpression(at)) {
      demand(at.whenTrue);
      demand(at.whenFalse);
    }
  };
  const reads = node => {
    if (ts.isElementAccessExpression(node)) demand(node.argumentExpression);
    ts.forEachChild(node, reads);
  };
  for (const file of files) reads(file);
  const causes = source => {
    const found = [];
    for (const [, entry] of functions) {
      const parameters = entry.parameters.filter(({ symbol }) => keyed.has(symbol));
      if (!parameters.length) continue;
      for (const escape of entry.escapes) if (escape.getSourceFile() === source) found.push({ node: escape, kind: "key-function" });
      for (const call of entry.calls) {
        if (call.getSourceFile() !== source) continue;
        const spread = call.arguments.findIndex(argument => ts.isSpreadElement(argument));
        const bad = parameters.some(({ index, binding }) => (spread !== -1 && spread <= index) || (index < call.arguments.length ? !number(call.arguments[index]) : !binding.defaulted));
        if (bad) found.push({ node: call, kind: "key-argument" });
      }
    }
    return found;
  };
  return { number, causes, mathLost: mathKept ? undefined : mathLost };
};
/** What `runtimeNumbers` reads of each program, by `trustMath` and the unit's files: one read for every file of a unit, since it walks the whole program. */
const numbersRead = new WeakMap();
const runtimeNumbersOnce = (ts, program, unit, trustMath = false) => {
  const read = numbersRead.get(program) ?? new Map();
  numbersRead.set(program, read);
  const key = JSON.stringify([trustMath, unit?.map(file => file.fileName).sort() ?? null]);
  if (!read.has(key)) read.set(key, runtimeNumbers(ts, program, unit, trustMath));
  return read.get(key);
};
/** The text a member name or key spells, when it spells one: an identifier, a string or template with no substitution, or a number, in brackets, parentheses or behind a cast or not. */
const spelled = (ts, name) => {
  const at = name && ts.isComputedPropertyName(name) ? unwrapped(ts, name.expression) : unwrapped(ts, name);
  return at && (ts.isIdentifier(at) || ts.isPrivateIdentifier?.(at) || ts.isStringLiteralLike(at) || ts.isNumericLiteral(at)) ? at.text : undefined;
};
/** Whether `key`, an element access's key, is a literal: a string or template with no substitution, or a number. */
const literalKey = (ts, key) => {
  const at = unwrapped(ts, key);
  return Boolean(at && (ts.isStringLiteralLike(at) || ts.isNumericLiteral(at) || (ts.isPrefixUnaryExpression(at) && at.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(at.operand))));
};

/**
 * Everything in `source`, a file of `program`, that could define or redefine a property on an object, each as `{ line, kind, text }`: the
 * whole file, module scope, test callbacks and function bodies alike. The admitted forms are listed; every other one of
 * these constructs refuses.
 *
 * - `getter`, `setter`, `auto-accessor`: a `get` or `set` accessor with a body, in an object literal or a class, and a
 *   class field declared `accessor`. None is admitted.
 * - `global`: a value mention of a name in `reachingGlobals`. Admitted only as `Object.<member>(…)`, a direct call of a
 *   member in `pureObjectCalls`; `const O = Object`, `Object.keys` as a value and `globalThis.Proxy` refuse.
 * - `module-this`: `this` outside every function and class, which is the module's own scope.
 * - `name`: a member read, an element read, an object-literal key or a destructuring key spelled as one of
 *   `definingNames`, on any receiver.
 * - `computed-call`: a call, `new` or tagged template whose callee is an element read with a key that isn't a literal
 *   (`x[key](…)`), which may call any member, `__defineGetter__` included.
 * - `dynamic-key`: any other element access with a key that isn't a literal, admitted only as a read (never a write,
 *   `++`, `delete` or destructuring target) when the program's checker places every member of its receiver as a string,
 *   a tuple, or TypeScript's own `Array` or `ReadonlyArray` (declared only in its library), and every member of its key
 *   as a number (never `any`, `unknown` or `never`), neither behind a cast, and its key is a number by how it is built
 *   (`runtimeNumbers`), since a type can lie; and a key that isn't a literal in a destructuring, an object literal or a
 *   class.
 * - `key-argument`: a call in `source` that passes a parameter some element read is keyed by something that isn't a
 *   number by how it is built, or leaves it out without a default, or spreads over it.
 * - `key-function`: a mention in `source` of a function with such a parameter, or of its module's namespace, other than
 *   a direct call, so its arguments can't be read.
 *
 * A `dynamic-key` or `key-argument` problem whose key would be a number but that something in the program stops
 * `Math`'s results counting as numbers carries `held`: the file, line and text of the first such node, and why
 * (`MathLoss`), since that node may sit in any file of the whole tsconfig project, a test helper's included.
 */
export function accessorProblems(ts, program, source, unit) {
  const checker = program.getTypeChecker();
  const library = declaredInTypeScriptLibrary;
  const found = [];
  const lineOf = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const text = node => node.getText(source).replace(/\s+/g, " ");
  const report = (node, kind, shown = text(node), held = undefined) => found.push({ line: lineOf(node), kind, text: shown, ...held === undefined ? {} : { held } });
  /** Whether identifier `node` is a member's own name (`x.name`, `{ name: … }`, a member's or an enum member's name, `{ name: local } = …`), not a value. */
  const ownName = node => {
    const parent = node.parent;
    if (!parent) return false;
    if (ts.isPropertyAccessExpression(parent)) return parent.name === node;
    if (ts.isQualifiedName(parent)) return parent.right === node;
    if (ts.isBindingElement(parent)) return parent.propertyName === node;
    return (ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent) || ts.isPropertySignature(parent) || ts.isMethodDeclaration(parent) || ts.isMethodSignature(parent)
      || ts.isGetAccessorDeclaration(parent) || ts.isSetAccessorDeclaration(parent) || ts.isEnumMember(parent)) && parent.name === node;
  };
  /** Whether `node`, a mention of `Object`, is the receiver of a direct call of a member in `pureObjectCalls`. */
  const pureObjectCall = node => {
    const member = node.parent;
    if (!member || !ts.isPropertyAccessExpression(member) || member.expression !== node || !pureObjectCalls.includes(member.name.text)) return false;
    return Boolean(member.parent && ts.isCallExpression(member.parent) && member.parent.expression === member);
  };
  /** Whether `node` is outside every function and class body, at the module's own scope. */
  const moduleScope = node => {
    for (let at = node.parent; at; at = at.parent) if ((ts.isFunctionLike(at) && !ts.isArrowFunction(at)) || ts.isClassLike(at)) return false;
    return true;
  };
  /** Whether every member of a type, undefined and null left out, passes `test`. */
  const every = (type, test) => {
    const members = checker.getNonNullableType(type);
    return members.isUnion() ? members.types.every(test) : test(members);
  };
  /** Whether `type` is a string, a tuple, or TypeScript's own `Array` or `ReadonlyArray`, declared only in its library: no class, interface or augmentation of the unit's. */
  const indexable = type => {
    if ((type.flags & ts.TypeFlags.StringLike) !== 0 || checker.isTupleType?.(type)) return true;
    const symbol = type.getSymbol();
    const declarations = symbol?.declarations ?? [];
    return ["Array", "ReadonlyArray"].includes(symbol?.getName()) && declarations.length > 0 && declarations.every(library);
  };
  /** Whether `node` is behind an `as`, `<T>` or `satisfies` cast, which can make any value pass for another. */
  const cast = node => {
    for (let at = node; at && (ts.isParenthesizedExpression(at) || ts.isAsExpression(at) || ts.isTypeAssertionExpression(at) || ts.isNonNullExpression(at) || (ts.isSatisfiesExpression?.(at) ?? false)); at = at.expression) {
      if (!ts.isParenthesizedExpression(at) && !ts.isNonNullExpression(at)) return true;
    }
    return false;
  };
  const numbers = runtimeNumbersOnce(ts, program, unit);
  // The same keys as they would be if Math's results counted as numbers, read only when something stops them counting.
  const trusted = numbers.mathLost === undefined ? undefined : runtimeNumbersOnce(ts, program, unit, true);
  const held = (() => {
    if (numbers.mathLost === undefined) return undefined;
    const { node, reason } = numbers.mathLost;
    // A name is shown with the member read or call it is the object of: `(globalThis as T)[key]`, not `globalThis`.
    const outer = wrapped(ts, node);
    const use = outer.parent;
    const shown = use && (ts.isPropertyAccessExpression(use) || ts.isElementAccessExpression(use) || ts.isCallExpression(use)) && use.expression === outer ? use : outer;
    const file = shown.getSourceFile();
    return { file: file.fileName, line: file.getLineAndCharacterOfPosition(shown.getStart(file)).line + 1, text: shown.getText(file).replace(/\s+/g, " "), reason };
  })();
  /** Whether `access` reads, and doesn't write, an element of a string, a tuple or TypeScript's own array by a key that is a number by how it is built, neither behind a cast, so it reads an element and no other member. */
  const numericIndexBy = (keys, access) => !written(ts, access) && !cast(access.expression) && !cast(access.argumentExpression)
    && every(checker.getTypeAtLocation(access.expression), indexable)
    && every(checker.getTypeAtLocation(access.argumentExpression), type => (type.flags & ts.TypeFlags.NumberLike) !== 0)
    && keys.number(access.argumentExpression);
  const numericIndex = access => numericIndexBy(numbers, access);
  const visit = node => {
    if ((ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) && node.body) {
      report(node.name ?? node, ts.isGetAccessorDeclaration(node) ? "getter" : "setter", `${ts.isGetAccessorDeclaration(node) ? "get" : "set"} ${text(node.name)}`);
    }
    if (ts.isPropertyDeclaration(node) && (node.modifiers ?? []).some(modifier => modifier.kind === ts.SyntaxKind.AccessorKeyword)) report(node.name, "auto-accessor", `accessor ${text(node.name)}`);
    if (ts.isIdentifier(node) && reachingGlobals.includes(node.text) && !ownName(node) && !inType(ts, node) && !(node.text === "Object" && pureObjectCall(node))) {
      const parent = node.parent;
      report(node, "global", text(parent && ((ts.isPropertyAccessExpression(parent) && parent.expression === node) || (ts.isElementAccessExpression(parent) && parent.expression === node) || (ts.isNewExpression(parent) && parent.expression === node)) ? parent : node));
    }
    if (node.kind === ts.SyntaxKind.ThisKeyword && moduleScope(node)) report(node, "module-this");
    if (ts.isPropertyAccessExpression(node) && definingNames.includes(node.name.text)) report(node.name, "name", text(node));
    if (ts.isElementAccessExpression(node) && definingNames.includes(spelled(ts, node.argumentExpression))) report(node, "name", text(node));
    if ((ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node) || ts.isMethodDeclaration(node)) && definingNames.includes(spelled(ts, node.name))) report(node.name, "name", text(node.name));
    if (ts.isBindingElement(node) && definingNames.includes(spelled(ts, node.propertyName ?? node.name))) report(node, "name", text(node));
    if (ts.isCallExpression(node) || ts.isNewExpression(node) || ts.isTaggedTemplateExpression(node)) {
      const callee = unwrapped(ts, ts.isTaggedTemplateExpression(node) ? node.tag : node.expression);
      if (callee && ts.isElementAccessExpression(callee) && !literalKey(ts, callee.argumentExpression)) report(node, "computed-call", text(node));
    }
    if (ts.isElementAccessExpression(node) && !literalKey(ts, node.argumentExpression) && !numericIndex(node)) report(node, "dynamic-key", text(node), trusted && numericIndexBy(trusted, node) ? held : undefined);
    if (ts.isBindingElement(node) && node.propertyName && ts.isComputedPropertyName(node.propertyName) && !literalKey(ts, node.propertyName.expression)) report(node, "dynamic-key", text(node));
    if (ts.isComputedPropertyName(node) && node.parent && (ts.isObjectLiteralElementLike(node.parent) || ts.isClassElement(node.parent)) && !literalKey(ts, node.expression)) report(node, "dynamic-key", text(node));
    ts.forEachChild(node, visit);
  };
  visit(source);
  const stillCaused = new Set(trusted === undefined ? [] : trusted.causes(source).map(cause => cause.node));
  const fineIfMath = new Set(trusted === undefined ? [] : numbers.causes(source).map(cause => cause.node).filter(node => !stillCaused.has(node)));
  for (const cause of numbers.causes(source)) report(cause.node, cause.kind, text(cause.node), fineIfMath.has(cause.node) ? held : undefined);
  const seen = new Set();
  return found.filter(problem => {
    const key = `${problem.line}\0${problem.kind}\0${problem.text}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
