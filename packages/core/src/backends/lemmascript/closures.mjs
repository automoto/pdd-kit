// Reads one TypeScript file for closures.ts with the TypeScript compiler API the pinned lsc carries (`ts`), the parser lsc
// itself reads the file with: its functions, the names each declaration binds, and each closure that captures, or
// function that uses, what the rule in closures.ts refuses. closures.ts loads `ts`, reads the files, follows imports and
// words what an import is.

/**
 * The names a file states an extern contract for: each `//@ extern <name>` whose comment lines end at a function
 * declaration, as lsc reads it (a `declare function` or a function with a body, exported or not). An `//@ extern` with
 * no name, or one that no function declaration follows, names nothing.
 */
export function externContracts(source) {
  const lines = source.split("\n");
  const names = new Set();
  for (const [index, line] of lines.entries()) {
    const name = /^\s*\/\/@\s*extern[ \t]+(\S+)/.exec(line)?.[1];
    if (name === undefined) continue;
    let next = index + 1;
    while (next < lines.length && /^\s*(?:\/\/.*)?$/.test(lines[next])) next++;
    if (/^\s*(?:export\s+)?(?:declare\s+)?(?:async\s+)?function\b/.test(lines[next] ?? "")) names.add(name);
  }
  return names;
}

/** One token that is a literal of a primitive type: a number, a bigint, `true` or `false`, a string, or a template with no `${}`. A unary minus or plus is part of the number. */
const primitiveLiteral = [
  /^[-+]?(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)$/,
  /^[-+]?(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*)n$/,
  /^(?:true|false)$/,
  /^"(?:[^"\\\n]|\\.)*"$/,
  /^'(?:[^'\\\n]|\\.)*'$/,
  /^`(?:[^`\\$]|\\[\s\S]|\$(?!\{))*`$/,
];
const isLiteral = text => primitiveLiteral.some(literal => literal.test(text));
const identifierOnly = /^[\p{L}_$][\p{L}\p{N}_$]*$/u;
/** The text of a string literal with no escape, or nothing. */
const unquoted = text => /^(["'])([^"'\\\n]*)\1$/.exec(text)?.[2];
/** Whitespace and comments, from where it starts. */
const trivia = /(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*/y;

/** A SPOT file, `<name>.test.ts` beside the code, as the trust gate names one. */
const isSpotFile = file => /\.test\.[cm]?[jt]sx?$/.test(file);
const runnerNames = new Set(["test", "it", "describe", "suite"]);
const runnerModifiers = new Set(["skip", "only", "todo"]);

/** Why a binding may not be captured, or nothing when it may: a primitive `const` literal or a primitive parameter of an enclosing function. */
function whyNot(binding) {
  if (!binding.owner) return `a binding of the module's own scope, declared on line ${binding.line}`;
  if (binding.kind === "let" || binding.kind === "var") return `a \`${binding.kind}\` variable declared on line ${binding.line}`;
  if (binding.kind === "const") return binding.primitive ? undefined : `a \`const\` on line ${binding.line} whose value isn't a literal of a primitive type`;
  if (binding.kind === "parameter") return binding.primitive ? undefined : `a parameter, on line ${binding.line}, not annotated number, string, boolean or bigint`;
  return `a ${binding.kind} declared on line ${binding.line}`;
}

/** Why a function may not mention a module-scope binding that isn't an import, or nothing when it may: a function, or a `const` bound to a primitive literal or to a function. */
function whyNotState(binding) {
  if (binding.kind === "function" || (binding.kind === "const" && (binding.primitive || binding.callable))) return undefined;
  if (binding.kind === "let" || binding.kind === "var" || binding.kind === "const") {
    return `a module-scope \`${binding.kind}\` declared on line ${binding.line}${binding.kind === "const" ? " whose value isn't a primitive literal or a function" : ""}`;
  }
  return `a module-scope ${binding.kind} declared on line ${binding.line}, used as a value`;
}

/**
 * Reads `text`, the TypeScript of `file`, with `ts`, and finds what closures.ts's rule refuses in it. `importReason` says
 * why a function may not use an import binding of the file, or nothing when it may; for a mention an `//@ extern` line
 * names, it is given that line's member (`""` when the line names the binding itself). Returns `{ unreadable: { line,
 * reason, parse } }` when the parser reports a syntax error (`parse`) or the file holds a construct the rule doesn't
 * classify; otherwise the file's functions, bindings and problems, and what closures.ts asks of a file it imports from.
 */
export async function fileFindings(ts, file, text, importReason) {
  const scriptKind = /\.tsx$/i.test(file) ? ts.ScriptKind.TSX : /\.jsx$/i.test(file) ? ts.ScriptKind.JSX : /\.[cm]?js$/i.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, scriptKind);
  const lineOf = position => source.getLineAndCharacterOfPosition(position).line + 1;
  const parseErrors = source.parseDiagnostics;
  if (!Array.isArray(parseErrors)) return { unreadable: { line: 1, reason: "the TypeScript compiler doesn't list what it couldn't read", parse: true } };
  if (parseErrors.length) {
    const first = [...parseErrors].sort((a, b) => (a.start ?? 0) - (b.start ?? 0))[0];
    return { unreadable: { line: lineOf(first.start ?? 0), reason: ts.flattenDiagnosticMessageText(first.messageText, " ").replace(/\.$/, ""), parse: true } };
  }

  /** Where a declaration's own words start: past `export`, `default` and `declare`, at `async`, `abstract`, `const` or its keyword. */
  const headStart = node => {
    const modifiers = node.modifiers ?? [];
    const kept = modifiers.find(modifier => ![ts.SyntaxKind.ExportKeyword, ts.SyntaxKind.DefaultKeyword, ts.SyntaxKind.DeclareKeyword].includes(modifier.kind));
    if (kept !== undefined) return kept.getStart(source);
    if (!modifiers.length) return node.getStart(source);
    trivia.lastIndex = modifiers[modifiers.length - 1].end;
    trivia.exec(text);
    return trivia.lastIndex;
  };

  // Every function with a body: an arrow, a `function` expression or declaration, async or a generator. A method, an
  // accessor or a constructor isn't one: lsc 0.6.6 never generates Lean for one.
  const all = [];
  const functionAt = new Map();
  const findFunctions = node => {
    if ((ts.isArrowFunction(node) || ts.isFunctionExpression(node) || ts.isFunctionDeclaration(node)) && node.body !== undefined) {
      const start = headStart(node);
      const fn = { node, start, line: lineOf(start), arrow: ts.isArrowFunction(node), ...node.name !== undefined && ts.isIdentifier(node.name) ? { name: node.name.text } : {} };
      all.push(fn);
      functionAt.set(node, fn);
    }
    ts.forEachChild(node, findFunctions);
  };
  findFunctions(source);
  /** The innermost function `node` is inside, not counting itself. */
  const ownerOf = node => {
    for (let at = node.parent; at !== undefined; at = at.parent) if (functionAt.has(at)) return functionAt.get(at);
    return undefined;
  };
  /** Whether `inner` is `outer` or inside it. */
  const within = (outer, inner) => {
    for (let at = inner; at !== undefined; at = at.parent) if (at === outer) return true;
    return false;
  };
  const closures = all.filter(fn => fn.arrow || ownerOf(fn.node) !== undefined);

  // The names each declaration binds. A destructuring pattern binds its names, not its keys or defaults.
  const namesOf = name => ts.isIdentifier(name) ? [name.text] : name.elements.flatMap(element => ts.isOmittedExpression(element) ? [] : namesOf(element.name));
  const bindings = [];
  const unclassified = [];
  const findBindings = node => {
    if (ts.isVariableDeclarationList(node)) {
      const scoped = node.flags & ts.NodeFlags.BlockScoped;
      const kind = scoped === ts.NodeFlags.Let ? "let" : scoped === ts.NodeFlags.Const ? "const" : scoped === 0 ? "var" : undefined;
      if (kind === undefined) unclassified.push({ position: node.getStart(source), what: "a `using` declaration" });
      else if ((ts.isForOfStatement(node.parent) || ts.isForInStatement(node.parent)) && node.parent.initializer === node) {
        const start = node.parent.getStart(source);
        for (const declaration of node.declarations) for (const name of namesOf(declaration.name)) bindings.push({ name, kind, line: lineOf(start), start, owner: ownerOf(node.parent), primitive: false });
      } else {
        const start = node.getStart(source);
        for (const declaration of node.declarations) {
          const simple = ts.isIdentifier(declaration.name);
          const initializer = declaration.initializer;
          const primitive = kind === "const" && simple && initializer !== undefined && isLiteral(initializer.getText(source));
          const value = kind === "const" && simple && initializer !== undefined ? functionAt.get(initializer) : undefined;
          for (const name of namesOf(declaration.name)) {
            bindings.push({ name, kind, line: lineOf(start), start, owner: ownerOf(node), primitive, callable: value !== undefined, ...value !== undefined ? { value } : {}, ...ts.isVariableStatement(node.parent) ? { statement: node.parent } : {} });
          }
        }
      }
    } else if (ts.isCatchClause(node) && node.variableDeclaration !== undefined) {
      const start = node.parent.getStart(source);
      for (const name of namesOf(node.variableDeclaration.name)) bindings.push({ name, kind: "catch variable", line: lineOf(start), start, owner: ownerOf(node.parent), primitive: false });
    } else if (ts.isClassDeclaration(node) && node.name !== undefined) {
      const start = headStart(node);
      bindings.push({ name: node.name.text, kind: "class", line: lineOf(start), start, owner: ownerOf(node), primitive: false, statement: node });
    } else if (ts.isEnumDeclaration(node)) {
      const start = headStart(node);
      bindings.push({ name: node.name.text, kind: "enum", line: lineOf(start), start, owner: ownerOf(node), primitive: false, statement: node });
    } else if (ts.isModuleDeclaration(node) && ts.isIdentifier(node.name) && !ts.isModuleDeclaration(node.parent) && !(node.flags & ts.NodeFlags.GlobalAugmentation)) {
      const start = headStart(node);
      bindings.push({ name: node.name.text, kind: "namespace", line: lineOf(start), start, owner: ownerOf(node), primitive: false, statement: node });
    } else if (ts.isImportDeclaration(node)) {
      const start = node.getStart(source);
      const base = { kind: "import", line: lineOf(start), start, owner: ownerOf(node), primitive: false };
      const specifier = unquoted(node.moduleSpecifier.getText(source));
      const clause = node.importClause;
      const readable = specifier !== undefined && node.attributes === undefined && node.assertClause === undefined;
      if (clause !== undefined) {
        const names = [];
        if (clause.name !== undefined) names.push({ local: clause.name.text, name: "default", typeOnly: clause.isTypeOnly });
        const named = clause.namedBindings;
        if (named !== undefined && ts.isNamespaceImport(named)) names.push({ local: named.name.text, name: "*", typeOnly: clause.isTypeOnly });
        if (named !== undefined && ts.isNamedImports(named)) {
          for (const element of named.elements) {
            const imported = element.propertyName ?? element.name;
            names.push({ local: element.name.text, name: ts.isIdentifier(imported) ? imported.text : undefined, typeOnly: clause.isTypeOnly || element.isTypeOnly });
          }
        }
        for (const { local, name, typeOnly } of names) bindings.push({ ...base, name: local, ...readable && name !== undefined ? { from: { specifier, name, typeOnly } } : {} });
      }
    } else if (ts.isImportEqualsDeclaration(node)) {
      const start = node.getStart(source);
      const reference = node.moduleReference;
      const required = ts.isExternalModuleReference(reference) && ts.isStringLiteral(reference.expression) ? reference.expression.text : undefined;
      bindings.push({ name: node.name.text, kind: "import", line: lineOf(start), start, owner: ownerOf(node), primitive: false, ...required === undefined ? {} : { required } });
    } else if (ts.isWithStatement(node)) {
      unclassified.push({ position: node.getStart(source), what: "a `with` statement" });
    }
    ts.forEachChild(node, findBindings);
  };
  findBindings(source);
  const primitiveTypes = [ts.SyntaxKind.NumberKeyword, ts.SyntaxKind.StringKeyword, ts.SyntaxKind.BooleanKeyword, ts.SyntaxKind.BigIntKeyword];
  for (const fn of all) {
    for (const parameter of fn.node.parameters) {
      const start = parameter.getStart(source);
      const primitive = ts.isIdentifier(parameter.name) && parameter.questionToken === undefined && parameter.dotDotDotToken === undefined && parameter.type !== undefined && primitiveTypes.includes(parameter.type.kind);
      for (const name of namesOf(parameter.name)) bindings.push({ name, kind: "parameter", line: lineOf(start), start, owner: fn, primitive });
    }
    // A function declaration's name is its enclosing function's, or the module's; a function expression's only its own.
    if (fn.name !== undefined) bindings.push({ name: fn.name, kind: "function", line: fn.line, start: fn.start, owner: ts.isFunctionDeclaration(fn.node) ? ownerOf(fn.node) : fn, primitive: false, fn, ...ts.isFunctionDeclaration(fn.node) ? { statement: fn.node } : {} });
  }
  if (unclassified.length) {
    const first = unclassified.sort((a, b) => a.position - b.position)[0];
    return { unreadable: { line: lineOf(first.position), reason: `${first.what}, which the check doesn't classify`, parse: false } };
  }
  const named = new Map();
  for (const binding of bindings.sort((a, b) => a.start - b.start)) named.set(binding.name, [...named.get(binding.name) ?? [], binding]);

  // The functions a SPOT file hands to node:test's `test`, `it`, `describe` or `suite` (or their `skip`, `only` and
  // `todo`) in a module-scope statement that is that call alone, with no `//@` in it: lsc 0.6.6 reads none of them.
  const callbacks = [];
  if (isSpotFile(file)) {
    const runners = bindings.filter(binding => binding.owner === undefined && binding.kind === "import" && binding.from?.specifier === "node:test" && !binding.from.typeOnly && identifierOnly.test(binding.name));
    const isName = (node, name) => ts.isIdentifier(node) && node.text === name;
    const isRunner = callee => runners.some(({ name: local, from: { name } }) => {
      if (name === "*") {
        return ts.isPropertyAccessExpression(callee) && callee.questionDotToken === undefined && (
          (isName(callee.expression, local) && runnerNames.has(callee.name.text))
          || (ts.isPropertyAccessExpression(callee.expression) && callee.expression.questionDotToken === undefined && isName(callee.expression.expression, local) && runnerNames.has(callee.expression.name.text) && runnerModifiers.has(callee.name.text)));
      }
      if (name !== "default" && !runnerNames.has(name)) return false;
      return isName(callee, local) || (ts.isPropertyAccessExpression(callee) && callee.questionDotToken === undefined && isName(callee.expression, local) && runnerModifiers.has(callee.name.text));
    });
    for (const statement of source.statements) {
      if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression)) continue;
      const call = statement.expression;
      if (call.typeArguments !== undefined || call.questionDotToken !== undefined || !isRunner(call.expression)) continue;
      const whole = statement.getText(source);
      const callText = call.getText(source);
      if (!whole.startsWith(callText) || !/^\s*;?$/.test(whole.slice(callText.length)) || /\/\/@/.test(whole)) continue;
      for (const argument of call.arguments) if (functionAt.has(argument)) callbacks.push(functionAt.get(argument));
    }
  }
  /** Whether lsc never reads `fn`: a function a test file hands to node:test, or one inside it. */
  const unread = fn => callbacks.some(callback => within(callback.node, fn.node));
  /** The names `node` mentions in a value, in order: each identifier outside a type, which TypeScript erases, and each `this`, which names a `this` parameter. A property's name counts. */
  const inert = node => (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) || ts.isTypeParameterDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node);
  const mentions = node => {
    const found = [];
    const walk = at => {
      if (inert(at)) return;
      if (ts.isIdentifier(at)) found.push({ node: at, text: at.text });
      else if (at.kind === ts.SyntaxKind.ThisKeyword) found.push({ node: at, text: "this" });
      ts.forEachChild(at, walk);
    };
    walk(node);
    return found;
  };
  const declares = (fn, name) => named.get(name)?.some(binding => binding.owner === fn) ?? false;

  const problems = [];
  const reported = new Set();
  for (const closure of closures.filter(closure => !unread(closure)).sort((a, b) => a.start - b.start)) {
    const inside = all.filter(fn => within(closure.node, fn.node));
    for (const leaf of mentions(closure.node)) {
      if (inside.some(fn => within(fn.node, leaf.node) && declares(fn, leaf.text))) continue;
      const visible = (named.get(leaf.text) ?? []).filter(binding => binding.owner === undefined || (binding.owner !== closure && within(binding.owner.node, closure.node)));
      const bad = visible.find(binding => whyNot(binding) !== undefined);
      if (bad === undefined || reported.has(bad)) continue;
      reported.add(bad);
      problems.push({ kind: "closure", line: closure.line, at: closure, detail: `a closure captures \`${bad.name}\`, ${whyNot(bad)}. LemmaScript's Lean translation copies a captured value when it makes the closure, so a closure is only faithful when it captures nothing but primitive \`const\` literals and parameters annotated number, string, boolean or bigint` });
    }
  }

  /** Whether `fn` declares `name` for the whole of its body: as a parameter, a `var`, or a statement of the body itself, never a loop's or a catch's variable or one in a block inside it. */
  const shadows = (fn, name) => (named.get(name) ?? []).some(binding => binding.owner === fn
    && (binding.kind === "parameter" || binding.kind === "var"
      || (["let", "const", "function", "class", "enum"].includes(binding.kind) && binding.statement !== undefined && fn.node.body !== undefined && ts.isBlock(fn.node.body) && binding.statement.parent === fn.node.body)));
  const externs = externContracts(text);
  /** The `//@ extern` line that states a contract for this mention of an import: `""` for `//@ extern <name>`, the member for `<name>.<member>`, or undefined when none does. */
  const externOf = leaf => {
    if (externs.has(leaf.text)) return "";
    const member = /^\s*\.\s*([A-Za-z_$][\w$]*)/.exec(text.slice(leaf.node.end, leaf.node.end + 200))?.[1];
    return member !== undefined && externs.has(`${leaf.text}.${member}`) ? member : undefined;
  };
  const reportedState = new Set();
  for (const fn of all.filter(fn => !closures.includes(fn) && !unread(fn)).sort((a, b) => a.start - b.start)) {
    const inside = all.filter(inner => within(fn.node, inner.node));
    for (const leaf of mentions(fn.node)) {
      if (inside.some(inner => within(inner.node, leaf.node) && shadows(inner, leaf.text))) continue;
      let bad;
      for (const binding of named.get(leaf.text) ?? []) {
        const why = binding.owner !== undefined ? undefined : binding.kind === "import" ? await importReason(binding, externOf(leaf)) : whyNotState(binding);
        if (why !== undefined) {
          bad = { binding, why };
          break;
        }
      }
      if (bad === undefined || reportedState.has(`${fn.start}:${bad.binding.start}:${bad.binding.name}`)) continue;
      reportedState.add(`${fn.start}:${bad.binding.start}:${bad.binding.name}`);
      const who = fn.name === undefined ? `the function on line ${fn.line}` : `\`${fn.name}\``;
      problems.push({ kind: "module-state", line: fn.line, at: fn, detail: `${who} mentions \`${bad.binding.name}\`, ${bad.why}. lsc models module-scope state as fixed: it translates a module-scope binding as a Lean \`def\` that never changes, or leaves it out, and an imported function as an opaque one whose \`//@\` contract is an axiom, so a proof can say what node falsifies once anything changes it: this function, a call, another function or another module. A function may use only the module's functions, its types, its \`const\`s bound to primitive literals, and such functions and constants imported from the repository: pass any other state in and return the new state instead` });
    }
  }

  /** Every comment of the file, by where it starts: each token's leading comments, and those after it on its line. */
  const comments = new Map();
  const collect = node => {
    const children = node.getChildren(source);
    if (!children.length) {
      for (const range of [...ts.getLeadingCommentRanges(text, node.pos) ?? [], ...ts.getTrailingCommentRanges(text, node.end) ?? []]) comments.set(range.pos, { pos: range.pos, end: range.end, text: text.slice(range.pos, range.end) });
    }
    for (const child of children) collect(child);
  };
  let collected = false;
  /** The `//@` comments in `fn`, or in the comments right before the module statement that holds it, where lsc reads a function's contract. */
  const annotations = fn => {
    if (!collected) {
      collect(source);
      collected = true;
    }
    const statement = source.statements.find(statement => within(statement, fn.node));
    const before = statement === undefined ? 0 : statement.pos;
    const after = statement === undefined ? 0 : statement.getStart(source);
    return [...comments.values()].filter(comment => /^\/\/@/.test(comment.text) && ((comment.pos >= fn.start && comment.end <= fn.node.end) || (comment.pos >= before && comment.end <= after)));
  };
  /** Whether a `//@` annotation sits in `fn`, or in the comments right before the module statement that holds it. */
  const annotated = fn => annotations(fn).length > 0;
  /**
   * The `//@ type <name> <type>` lines among `fn`'s annotations that name one of its parameters or its result
   * (`\\result`), which give that binder another type than TypeScript declares, as lsc reads them.
   */
  const typed = fn => {
    const names = new Set(["\\result", ...fn.node.parameters.flatMap(parameter => namesOf(parameter.name))]);
    const seen = new Set();
    return annotations(fn).sort((a, b) => a.pos - b.pos).flatMap(comment => {
      const found = /^\/\/@\s*type\s+(\S+)\s+(\S+)\s*$/.exec(comment.text.trim());
      if (!found || !names.has(found[1]) || seen.has(found[1])) return [];
      seen.add(found[1]);
      return [{ name: found[1], type: found[2], line: source.getLineAndCharacterOfPosition(comment.pos).line + 1 }];
    });
  };

  /** How the module exports `name`, read from its export statements, and the modules its `export *` statements hand on, which may export it when none of its own does. */
  const exportOf = name => {
    const stars = [];
    const local = declared => {
      const candidates = bindings.filter(binding => binding.owner === undefined && binding.name === declared);
      return candidates.length === 1 ? { binding: candidates[0] } : { why: `as \`${declared}\`, which it doesn't declare once at module scope` };
    };
    const has = (node, kind) => (node.modifiers ?? []).some(modifier => modifier.kind === kind);
    for (const statement of source.statements) {
      if (ts.isExportAssignment(statement)) {
        if (statement.isExportEquals || name !== "default") continue;
        const value = statement.expression;
        if (functionAt.has(value)) return { found: { fn: functionAt.get(value) }, stars };
        return { found: ts.isIdentifier(value) ? local(value.text) : { why: "as a default that is neither a function nor a name" }, stars };
      }
      if (ts.isExportDeclaration(statement)) {
        if (statement.isTypeOnly) continue;
        const specifier = statement.moduleSpecifier === undefined ? undefined : unquoted(statement.moduleSpecifier.getText(source));
        const clause = statement.exportClause;
        if (clause !== undefined && ts.isNamedExports(clause)) {
          for (const element of clause.elements) {
            if (element.isTypeOnly) continue;
            const ids = [element.propertyName, element.name].filter(id => id !== undefined);
            if (!ids.every(id => ts.isIdentifier(id))) return { found: { why: "in an export list it can't read" }, stars };
            if (element.name.text !== name) continue;
            if (statement.moduleSpecifier === undefined) return { found: local(ids[0].text), stars };
            return { found: specifier === undefined ? { why: "from a module it names in a way it can't read" } : { reexport: { specifier, name: ids[0].text } }, stars };
          }
          continue;
        }
        if (statement.moduleSpecifier !== undefined) {
          if (clause !== undefined) {
            if (clause.name.text === name) return { found: { why: "as a whole module, whose members the check doesn't follow" }, stars };
            continue;
          }
          if (specifier === undefined) return { found: { why: "perhaps through an `export *` from a module it names in a way it can't read" }, stars };
          stars.push(specifier);
        }
        continue;
      }
      if (!has(statement, ts.SyntaxKind.ExportKeyword) || has(statement, ts.SyntaxKind.DeclareKeyword) || ts.isImportEqualsDeclaration(statement)) continue;
      if (has(statement, ts.SyntaxKind.DefaultKeyword)) {
        if (name !== "default") continue;
        if (functionAt.has(statement)) return { found: { fn: functionAt.get(statement) }, stars };
        return { found: { why: "as a default that is neither a function nor a name" }, stars };
      }
      const binding = bindings.find(candidate => candidate.owner === undefined && candidate.name === name && (candidate.statement === statement || candidate.fn?.node === statement));
      if (binding !== undefined) return { found: { binding }, stars };
    }
    return { stars };
  };

  /** The function a module-scope binding names: its `function` declaration, or the arrow or `function` expression its `const` is bound to. */
  const functionOf = binding => binding.kind === "function" ? binding.fn : binding.kind === "const" && binding.callable ? binding.value : undefined;
  /** The first problem in `fn` or a function inside it. */
  const problemIn = fn => problems.find(problem => within(fn.node, problem.at.node));
  /** Every problem in `fn` or a function inside it. */
  const problemsIn = fn => problems.filter(problem => within(fn.node, problem.at.node));

  // Names lsc may tie to another binding than TypeScript does: lsc releases before 0.6.15 dropped the braces of a block
  // that stands on its own, so in their Lean that block's declarations stayed in scope after it. The check doesn't rest
  // on lsc's renaming them since: a bare block that declares a name is refused, and so is any declaration that hides a
  // name of a scope around it, short of the module's.
  const scoped = [];
  const declaredBy = statement => {
    if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.flatMap(declaration => namesOf(declaration.name).map(name => ({ name, node: declaration })));
    if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) && statement.name !== undefined) return [{ name: statement.name.text, node: statement }];
    return [];
  };
  const standsAlone = block => ts.isBlock(block.parent) || ts.isSourceFile(block.parent) || ts.isCaseClause(block.parent) || ts.isDefaultClause(block.parent) || ts.isLabeledStatement(block.parent) || ts.isModuleBlock(block.parent);
  /** The `var`s of a function, which belong to its whole body, outside the functions inside it. */
  const varsOf = body => {
    const found = [];
    const walk = node => {
      if (node !== body && (ts.isFunctionLike(node) || ts.isClassStaticBlockDeclaration(node))) return;
      if (ts.isVariableDeclarationList(node) && (node.flags & ts.NodeFlags.BlockScoped) === 0) for (const declaration of node.declarations) for (const name of namesOf(declaration.name)) found.push({ name, node: declaration });
      ts.forEachChild(node, walk);
    };
    walk(body);
    return found;
  };
  const scopes = [];
  const moduleNames = new Map(bindings.filter(binding => binding.owner === undefined).map(binding => [binding.name, binding.line]));
  /**
   * Opens a scope with `names`, each refused when a scope around it inside a function declares it too. A `for` loop's
   * counter is refused when any scope around it, the module's included, declares its name: an earlier lsc declared the
   * counter in the scope around the loop, so after the loop its Lean read the counter where TypeScript reads the other.
   */
  const open = (names, inFunction, counter = false) => {
    for (const { name, node } of names) {
      const line = lineOf(node.getStart(source));
      const outer = scopes.findLast(scope => (counter || scope.inFunction) && scope.names.has(name));
      const outerLine = outer?.names.get(name) ?? (counter ? moduleNames.get(name) : undefined);
      if (counter && outerLine !== undefined) {
        scoped.push({ kind: "scope", line, detail: `\`${name}\`, the counter of the \`for\` on line ${line}, has the name of the \`${name}\` declared on line ${outerLine}. An earlier lsc declared a \`for\` loop's counter in the scope around the loop, so after the loop its Lean read the counter where TypeScript reads the other \`${name}\`, and the check doesn't rest on lsc's renaming it since: rename the counter` });
      } else if (inFunction && outer !== undefined) {
        scoped.push({ kind: "scope", line, detail: `\`${name}\`, declared on line ${line}, hides the \`${name}\` declared on line ${outerLine}. lsc's Lean has tied a reused name to another binding than TypeScript does, for a block on its own, so a name in scope may not be declared again: rename it` });
      }
    }
    scopes.push({ inFunction, names: new Map(names.map(({ name, node }) => [name, lineOf(node.getStart(source))])) });
  };
  const visitScopes = (node, inFunction) => {
    if (ts.isFunctionLike(node) && node.body !== undefined) {
      const names = node.parameters.flatMap(parameter => namesOf(parameter.name).map(name => ({ name, node: parameter })));
      if (ts.isBlock(node.body)) names.push(...node.body.statements.flatMap(declaredBy).filter(declared => !ts.isVariableDeclaration(declared.node) || (declared.node.parent.flags & ts.NodeFlags.BlockScoped) !== 0), ...varsOf(node.body));
      for (const child of [...node.modifiers ?? [], ...node.parameters]) visitScopes(child, inFunction);
      open(names, true);
      if (ts.isBlock(node.body)) for (const statement of node.body.statements) visitScopes(statement, true);
      else visitScopes(node.body, true);
      scopes.pop();
      return;
    }
    if (ts.isBlock(node) || ts.isCaseBlock(node)) {
      const statements = ts.isBlock(node) ? node.statements : node.clauses.flatMap(clause => clause.statements);
      const names = statements.flatMap(declaredBy).filter(declared => !ts.isVariableDeclaration(declared.node) || (declared.node.parent.flags & ts.NodeFlags.BlockScoped) !== 0);
      if (ts.isBlock(node) && standsAlone(node) && statements.flatMap(declaredBy).length) {
        const line = lineOf(node.getStart(source));
        scoped.push({ kind: "scope", line, detail: `a block on its own, \`{ }\`, declares \`${[...new Set(statements.flatMap(declaredBy).map(declared => declared.name))].join("`, `")}\`. lsc releases before 0.6.15 dropped the braces of such a block, so in their Lean what the block declared stayed in scope after it: \`const v = 1; { const v = 2; } return v;\` proved \`\\result === 2\` while node returns 1. The check doesn't rest on lsc's renaming it since: declare the names outside the block, or move the block into a function of its own` });
      }
      open(names, inFunction);
      ts.forEachChild(node, child => visitScopes(child, inFunction));
      scopes.pop();
      return;
    }
    if ((ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)) && node.initializer !== undefined && ts.isVariableDeclarationList(node.initializer) && (node.initializer.flags & ts.NodeFlags.BlockScoped) !== 0) {
      open(node.initializer.declarations.flatMap(declaration => namesOf(declaration.name).map(name => ({ name, node: declaration }))), inFunction, ts.isForStatement(node));
      ts.forEachChild(node, child => visitScopes(child, inFunction));
      scopes.pop();
      return;
    }
    if (ts.isCatchClause(node) && node.variableDeclaration !== undefined) {
      open(namesOf(node.variableDeclaration.name).map(name => ({ name, node: node.variableDeclaration })), inFunction);
      ts.forEachChild(node, child => visitScopes(child, inFunction));
      scopes.pop();
      return;
    }
    ts.forEachChild(node, child => visitScopes(child, inFunction));
  };
  for (const statement of source.statements) visitScopes(statement, false);
  scoped.sort((a, b) => a.line - b.line);

  return { problems, scoped, exportOf, functionOf, annotated, typed, problemIn, problemsIn };
}
