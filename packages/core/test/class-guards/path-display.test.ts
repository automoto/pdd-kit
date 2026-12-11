/**
 * Class guard: a message pdd-kit shows a person prints a path a project chose through printedPath, from its package's
 * printed-path.ts (packages/core/src/workflows/lib/printed-path.ts in core). A file's name may hold an ESC sequence or
 * another control a terminal acts on, and printedPath quotes such a name with each control escaped, so a name can't
 * drive the terminal that shows the message.
 */
import { test } from "node:test";

import { Node, ts, type Project, type SourceFile } from "ts-morph";

import { callsTo, guardRule, hit, plantedViolation, type GuardRule, type Hit } from "./support/guard.ts";

/** node:path's functions that give a path. */
const pathFunctions = ["join", "resolve", "relative", "basename", "dirname", "normalize", "toNamespacedPath"];

/** pdd-kit's own functions that give a path, by the file that declares them. */
const pathDoors: Record<string, string[]> = {
  "workflows/lib/repository-paths.ts": ["repositoryPath", "pathFrom", "realPathAsStored"],
};

/** The functions that print a path for a person, by the file that declares them: each package's printed-path.ts. */
const printers: Record<string, string[]> = {
  "printed-path.ts": ["printedPath"],
  "workflows/lib/repository-paths.ts": ["shownPath"],
};

/** A name that holds a path: `path`, `file`, `folder`, `dir`, `root` or `cwd`, alone or ending a longer name, one or many. */
const pathName = /(?:Path|File|Folder|Dir|Directory|Root|Cwd)s?$|^(?:path|file|folder|dir|directory|root|cwd)s?$/;

/** The names of lists that hold what a person reads: an account's lines and problems, a run's notes and messages. */
const messageList = /^(?:lines|problems|notes|messages|warnings|errors|refusals|reasons|failures|said|shown|unread|stale|changed|missing|refused|why)$/i;

/** The properties that hold what a person reads: an error, a problem, a refusal and why. */
const messageProperty = /^(?:error|problem|refused|refusal|reason|why|message|note|detail|summary|text|warning)$/;

/** The calls that show a person their argument: the console, the process's own output streams. */
const shownCall = /^(?:console\.(?:log|info|warn|error|debug)|process\.(?:stdout|stderr)\.write|(?:stdout|stderr)\.write)$/;

/** The functions and methods whose argument is a message: a warning, a notice, a refusal, a failure. */
const messageFunction = /^(?:warn|notify|say|print|refuse|fail)$/;

/** Whether the declarations of the name `node` calls sit in a file whose path ends with one of `files`' keys, under its names. */
function callsDeclared(node: Node, files: Record<string, string[]>): boolean {
  if (!Node.isCallExpression(node)) return false;
  const callee = node.getExpression();
  return declaredIn(Node.isPropertyAccessExpression(callee) ? callee.getNameNode() : callee, files);
}

/** Whether the declarations of the function `name` names sit in a file whose path ends with one of `files`' keys, under its names. */
function declaredIn(name: Node, files: Record<string, string[]>): boolean {
  const symbol = name.getSymbol();
  const target = symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol;
  if (target === undefined) return false;
  return target.getDeclarations().some(declaration => {
    const path = declaration.getSourceFile().getFilePath();
    return Object.entries(files).some(([file, names]) => path.endsWith(`/${file}`) && names.includes(target.getName()));
  });
}

/**
 * Whether the type of `node` is a string a run computes: `string`, or a path branded by its identity (a real, repository
 * or written path), maybe undefined; never only literals pdd-kit wrote, nor a string branded as something else, such as a
 * Rust item's path.
 */
function computedString(node: Node): boolean {
  const type = node.getType();
  const parts = type.isUnion() ? type.getUnionTypes() : [type];
  const string = (part: typeof type) => part.isString() || part.isIntersection() && part.getIntersectionTypes().some(member => member.isString()) && part.getProperty("pathIdentity") !== undefined;
  return parts.some(string) && parts.every(part => string(part) || part.isStringLiteral() || part.isUndefined());
}

/** How many times a name is followed to what it was set to. */
const followed = 3;

/** A function, by its name, that gives a path: `physicalPath`, `realPathOf`, `realpath`. */
const pathMaker = /(?:Path|Folder|Dir|Root)(?:Of)?$|^(?:realpath|realpathSync)$/;

/** A string's own methods that keep a path a path. */
const pathMethods = new Set(["replace", "replaceAll", "trim", "trimEnd", "trimStart", "slice", "substring", "toLowerCase"]);

/** A name that holds paths: `paths`, `files`, `folders` or `dirs`, alone or ending a longer name. */
const pathsName = /(?:Paths|Files|Folders|Dirs)$|^(?:paths|files|folders|dirs)$/;

/** The values assigned to the name a `let` declares, after its declaration: the right side of each `name = value`. */
function assignedLater(declared: Node): Node[] {
  if (!Node.isIdentifier(declared)) return [];
  return declared.findReferencesAsNodes().flatMap(reference => {
    const parent = reference.getParent();
    return parent !== undefined && Node.isBinaryExpression(parent) && parent.getLeft() === reference && parent.getOperatorToken().getText() === "=" ? [parent.getRight()] : [];
  });
}

/**
 * What a name declared once with `const` was set to, or what one declared with `let` holds at any time: its initializer
 * and each value assigned to it later. Nothing for any other name.
 */
function setTo(name: Node): Node[] {
  const symbol = name.getSymbol();
  return (symbol?.getDeclarations() ?? []).flatMap(declaration => {
    if (!Node.isVariableDeclaration(declaration) || !Node.isIdentifier(declaration.getNameNode())) return [];
    const list = declaration.getParent();
    if (!Node.isVariableDeclarationList(list)) return [];
    const initializer = declaration.getInitializer();
    const initial = initializer === undefined ? [] : [initializer];
    if (list.getFlags() & ts.NodeFlags.Const) return initial;
    return list.getFlags() & ts.NodeFlags.Let ? [...initial, ...assignedLater(declaration.getNameNode())] : [];
  });
}

/** Whether `node` is a template that interpolates a path as it is, not through printedPath or shownPath. */
function heldTemplate(node: Node, pathCalls: ReadonlySet<Node>, depth: number): boolean {
  return Node.isTemplateExpression(node) && node.getTemplateSpans().some(span => !callsDeclared(span.getExpression(), printers) && pathValue(span.getExpression(), pathCalls, depth));
}

/**
 * Whether `node` gives a path. It does when it is:
 * - a call that makes one, or a path's names joined with `/`;
 * - what a path's own string method gives, such as `file.replace(/\.ts$/, "")`;
 * - what a function named for a path gives, such as `physicalPath(resolve(work))` or `await realpath(root)`, or one
 *   declared once to give a path;
 * - a string named for a path;
 * - either branch of a condition, or either side of `??` or `||`, that is one of these;
 * - an element of a list of paths, such as `files[0]`, or what `.catch` keeps of a promised path;
 * - a name declared once and set to a template that interpolates one of these as it is, such as the `${file}:${line}`
 *   `where` holds until a message prints `${where}`;
 * - a name declared once and set to any of these, or a parameter some call of its function gives one of these.
 */
function pathValue(node: Node, pathCalls: ReadonlySet<Node>, depth = 0): boolean {
  if (Node.isParenthesizedExpression(node) || Node.isNonNullExpression(node) || Node.isAsExpression(node) || Node.isAwaitExpression(node)) return pathValue(node.getExpression(), pathCalls, depth);
  if (Node.isConditionalExpression(node)) return pathValue(node.getWhenTrue(), pathCalls, depth) || pathValue(node.getWhenFalse(), pathCalls, depth);
  // `resolved ?? checkout`, `found || file`: either side may be what prints.
  if (Node.isBinaryExpression(node) && ["??", "||"].includes(node.getOperatorToken().getText())) return pathValue(node.getLeft(), pathCalls, depth) || pathValue(node.getRight(), pathCalls, depth);
  // `files[0]`: an element of a list of paths.
  if (Node.isElementAccessExpression(node)) return computedString(node) && pathList(node.getExpression(), pathCalls, depth);
  if (Node.isCallExpression(node)) {
    if (pathCalls.has(node) || callsDeclared(node, pathDoors)) return true;
    if (callsDeclared(node, printers)) return false;
    const callee = node.getExpression();
    // `relative(…).split(sep).join("/")`: a path, its names joined with `/`.
    if (Node.isPropertyAccessExpression(callee) && callee.getName() === "join") {
      const split = callee.getExpression();
      if (Node.isCallExpression(split)) {
        const splitCallee = split.getExpression();
        if (Node.isPropertyAccessExpression(splitCallee) && splitCallee.getName() === "split") return pathValue(splitCallee.getExpression(), pathCalls, depth);
      }
      return false;
    }
    // `realpath(path).catch(() => undefined)`: the path, when the promise keeps it.
    if (Node.isPropertyAccessExpression(callee) && callee.getName() === "catch") return pathValue(callee.getExpression(), pathCalls, depth);
    const parent = node.getParent();
    if (!computedString(parent !== undefined && Node.isAwaitExpression(parent) ? parent : node)) return false;
    if (Node.isPropertyAccessExpression(callee)) return pathMethods.has(callee.getName()) && pathValue(callee.getExpression(), pathCalls, depth);
    if (!Node.isIdentifier(callee)) return false;
    if (pathMaker.test(callee.getText())) return true;
    // A function declared once whose body gives a path: `const named = (path: string) => pathFrom(cwd, path)`.
    return depth < followed && setTo(callee).some(value => Node.isArrowFunction(value) && !Node.isBlock(value.getBody()) && pathValue(value.getBody(), pathCalls, depth + 1));
  }
  if (Node.isIdentifier(node)) {
    if (!computedString(node)) return false;
    return pathName.test(node.getText()) || depth < followed && (setTo(node).some(value => pathValue(value, pathCalls, depth + 1) || heldTemplate(value, pathCalls, depth + 1)) || givenPath(node, pathCalls, depth + 1));
  }
  if (Node.isPropertyAccessExpression(node)) return pathName.test(node.getName()) && computedString(node);
  return false;
}

/**
 * Whether the parameter a name stands for is given a path: some call of its function, wherever the function is used,
 * passes a path in its place, as `outsideProject(file, resolve(project))` passes one as `top`.
 */
function givenPath(name: Node, pathCalls: ReadonlySet<Node>, depth: number): boolean {
  const parameter = name.getSymbol()?.getDeclarations()[0];
  if (parameter === undefined || !Node.isParameterDeclaration(parameter) || !Node.isIdentifier(parameter.getNameNode())) return false;
  const fn = parameter.getParent();
  const index = fn !== undefined && (Node.isFunctionDeclaration(fn) || Node.isArrowFunction(fn) || Node.isFunctionExpression(fn) || Node.isMethodDeclaration(fn)) ? fn.getParameters().indexOf(parameter) : -1;
  const named = index < 0 ? undefined : functionName(fn!);
  if (named === undefined || !Node.isIdentifier(named)) return false;
  return named.findReferencesAsNodes().some(reference => {
    const access = reference.getParent();
    const callee = access !== undefined && Node.isPropertyAccessExpression(access) && access.getNameNode() === reference ? access : reference;
    const call = callee.getParent();
    const argument = call !== undefined && Node.isCallExpression(call) && call.getExpression() === callee ? call.getArguments()[index] : undefined;
    return argument !== undefined && pathValue(argument, pathCalls, depth);
  });
}

/**
 * Whether the function `name` names, passed by reference, gives a path: node:path's own, one that gives a repository's
 * path, or a function declared once whose body or each of whose returns gives one. printedPath and shownPath give what a
 * person may read.
 */
function functionGivesPath(name: Node, pathCalls: ReadonlySet<Node>, depth: number): boolean {
  if (declaredIn(name, printers)) return false;
  if (declaredIn(name, pathDoors)) return true;
  const imported = name.getSymbol()?.getDeclarations()[0];
  if (imported !== undefined && Node.isImportSpecifier(imported)) {
    const from = imported.getImportDeclaration().getModuleSpecifierValue();
    if ((from === "path" || from === "node:path") && pathFunctions.includes(imported.getName())) return true;
  }
  if (depth >= followed) return false;
  const bodies = [...setTo(name), ...name.getSymbol()?.getDeclarations().filter(Node.isFunctionDeclaration) ?? []].flatMap(fn => {
    if (Node.isArrowFunction(fn) && !Node.isBlock(fn.getBody())) return [fn.getBody()];
    if (!(Node.isArrowFunction(fn) || Node.isFunctionExpression(fn) || Node.isFunctionDeclaration(fn))) return [];
    const returns = fn.getDescendants().filter(Node.isReturnStatement).filter(at => at.getFirstAncestor(up => Node.isArrowFunction(up) || Node.isFunctionExpression(up) || Node.isFunctionDeclaration(up) || Node.isMethodDeclaration(up)) === fn);
    return returns.flatMap(at => at.getExpression() ?? []);
  });
  return bodies.length > 0 && bodies.every(body => pathValue(body, pathCalls, depth + 1));
}

/**
 * Whether `node` is a list of paths: one a map makes of paths, a filter, sort or slice of one, a list literal of paths, a
 * list of strings named for paths, or a name declared once and set to any of these. A map through printedPath or
 * shownPath makes a list a person may read.
 */
function pathList(node: Node, pathCalls: ReadonlySet<Node>, depth = 0): boolean {
  if (Node.isParenthesizedExpression(node) || Node.isNonNullExpression(node) || Node.isAsExpression(node)) return pathList(node.getExpression(), pathCalls, depth);
  if (Node.isArrayLiteralExpression(node)) {
    const elements = node.getElements();
    // `[...new Set(files)]` or `[...files]`: the same paths, each once.
    if (elements.length === 1 && Node.isSpreadElement(elements[0]!)) {
      const spread = elements[0].getExpression();
      if (Node.isNewExpression(spread) && spread.getExpression().getText() === "Set") return spread.getArguments().length === 1 && pathList(spread.getArguments()[0]!, pathCalls, depth);
      return pathList(spread, pathCalls, depth);
    }
    return elements.length > 0 && elements.every(element => pathValue(element, pathCalls, depth));
  }
  if (Node.isCallExpression(node)) {
    const callee = node.getExpression();
    if (!Node.isPropertyAccessExpression(callee)) return false;
    if (callee.getName() === "map") {
      const [mapper] = node.getArguments();
      // `files.map(toRelative)`: a function passed by reference.
      if (mapper !== undefined && Node.isIdentifier(mapper)) return functionGivesPath(mapper, pathCalls, depth);
      if (mapper === undefined || !(Node.isArrowFunction(mapper) || Node.isFunctionExpression(mapper))) return false;
      const body = mapper.getBody();
      return Node.isBlock(body) ? false : pathValue(body, pathCalls, depth);
    }
    return ["filter", "sort", "toSorted", "slice", "reverse", "concat"].includes(callee.getName()) && pathList(callee.getExpression(), pathCalls, depth);
  }
  if (Node.isIdentifier(node)) {
    const type = node.getType();
    if (!type.isArray()) return false;
    const element = type.getArrayElementTypeOrThrow();
    const strings = element.isString() || element.isUnion() && element.getUnionTypes().every(part => part.isString() || part.isStringLiteral());
    return strings && (pathsName.test(node.getText()) || depth < followed && setTo(node).some(value => pathList(value, pathCalls, depth + 1)));
  }
  return false;
}

/** The last name of a list a value is pushed onto: `lines` in `lines.push(…)` and in `account.lines.push(…)`. */
const listName = (node: Node) => Node.isPropertyAccessExpression(node) ? node.getName() : node.getText();

/** An account's line starts with its tag in capitals, such as `UNREAD`, `REFUTE FORM` or `DRIFT`. */
const accountTag = /^[A-Z][A-Z-]{2,}(?: [A-Z][A-Z-]+)*(?: |$)/;

/**
 * The `.join(…)` call that joins the list a `.map` or `.flatMap` makes when `node` is the body its function gives for each
 * element, such as the `${at.file}:${at.line}` of `fn.resolutions.map(at => `${at.file}:${at.line}`).join(", ")`.
 */
function joinedMap(node: Node): Node | undefined {
  const mapper = node.getParent();
  if (mapper === undefined || !Node.isArrowFunction(mapper) || mapper.getBody() !== node) return undefined;
  const map = mapper.getParent();
  if (map === undefined || !Node.isCallExpression(map) || !map.getArguments().includes(mapper)) return undefined;
  const mapCallee = map.getExpression();
  if (!Node.isPropertyAccessExpression(mapCallee) || !["map", "flatMap"].includes(mapCallee.getName())) return undefined;
  const join = map.getParent();
  if (join === undefined || !Node.isPropertyAccessExpression(join) || join.getName() !== "join") return undefined;
  const call = join.getParent();
  return call !== undefined && Node.isCallExpression(call) && call.getExpression() === join ? call : undefined;
}

/** How many functions a returned message is followed out of, to where it is printed. */
const returnsFollowed = 2;

/** The node that names the function `body` is the body or a return of: a declared function's name, or a const's. */
function functionName(fn: Node): Node | undefined {
  if (Node.isFunctionDeclaration(fn) || Node.isMethodDeclaration(fn)) return fn.getNameNode();
  if (Node.isArrowFunction(fn) || Node.isFunctionExpression(fn)) {
    const declaration = fn.getParent();
    if (declaration !== undefined && Node.isVariableDeclaration(declaration) && declaration.getInitializer() === fn) return declaration.getNameNode();
  }
  return undefined;
}

/**
 * Where what a function passed by reference to a map gives ends up: the `.join(…)` that joins the list, as in
 * `names.map(stale).join(", ")`, or else the list itself, as in `lines.push(...names.map(stale))`. Nothing when
 * `reference` isn't the function a `.map` or `.flatMap` is given.
 */
function mappedUse(reference: Node): Node | undefined {
  const map = reference.getParent();
  if (map === undefined || !Node.isCallExpression(map) || map.getArguments()[0] !== reference) return undefined;
  const mapCallee = map.getExpression();
  if (!Node.isPropertyAccessExpression(mapCallee) || !["map", "flatMap"].includes(mapCallee.getName())) return undefined;
  const join = map.getParent();
  if (join !== undefined && Node.isPropertyAccessExpression(join) && join.getName() === "join") {
    const joined = join.getParent();
    if (joined !== undefined && Node.isCallExpression(joined) && joined.getExpression() === join) return joined;
  }
  return map;
}

/**
 * Whether what a variable holds reaches a message a person reads: some read of the name `declared` declares, wherever it
 * is, is one, as `throw new Error(why)` is for `const why = `can't read ${file}``.
 */
function heldPrinted(declared: Node, depth: number): boolean {
  if (depth >= returnsFollowed || !Node.isIdentifier(declared)) return false;
  return declared.findReferencesAsNodes().some(reference => {
    const parent = reference.getParent();
    const assigned = parent !== undefined && Node.isBinaryExpression(parent) && parent.getLeft() === reference && parent.getOperatorToken().getText() === "=";
    return !assigned && reference !== declared && message(reference, depth + 1);
  });
}

/** What returnPrinted found, by function and by how many functions out it was asked from, for one run of PI-5. */
const callsPrinted = new Map<Node, Map<number, boolean>>();

/**
 * Whether what the function `fn` returns is printed: it is called, wherever the function is used, and every call of it
 * is itself a message, such as `throw new Error(trustGateAdvice(…))` or `lines.push(`note: ${advice(…)}`)`. A function
 * whose result also goes elsewhere, such as into code it writes or a key, is printed at those messages, not inside it.
 */
function returnPrinted(fn: Node, depth: number): boolean {
  if (depth >= returnsFollowed) return false;
  // Keyed by depth too: a function seen two functions out isn't followed further, which says nothing of it seen nearer.
  const byDepth = callsPrinted.get(fn) ?? new Map<number, boolean>();
  callsPrinted.set(fn, byDepth);
  const known = byDepth.get(depth);
  if (known !== undefined) return known;
  byDepth.set(depth, false);
  const name = functionName(fn);
  let printed = false;
  if (name !== undefined && Node.isIdentifier(name)) {
    for (const reference of name.findReferencesAsNodes()) {
      const access = reference.getParent();
      const callee = access !== undefined && Node.isPropertyAccessExpression(access) && access.getNameNode() === reference ? access : reference;
      const call = callee.getParent();
      const use = call !== undefined && Node.isCallExpression(call) && call.getExpression() === callee ? call : mappedUse(callee);
      if (use === undefined) continue;
      if (!message(use, depth + 1)) {
        printed = false;
        break;
      }
      printed = true;
    }
  }
  byDepth.set(depth, printed);
  return printed;
}

/**
 * Whether a template, or what holds it, is a message a person reads. It is when it, or a template it sits in, is an
 * account's line by its tag, or by where it ends up, through any parentheses, condition, concatenation, list a map
 * makes and a join joins, or function that returns it to a place that prints it.
 */
function message(template: Node, depth = 0): boolean {
  let at: Node = template;
  for (;;) {
    if (Node.isTemplateExpression(at) && accountTag.test(at.getHead().getLiteralText())) return true;
    const parent = at.getParent();
    if (parent === undefined) return false;
    if (Node.isParenthesizedExpression(parent) || Node.isConditionalExpression(parent) || Node.isBinaryExpression(parent) && parent.getOperatorToken().getText() === "+" || Node.isTemplateSpan(parent) || Node.isTemplateExpression(parent) || Node.isSpreadElement(parent)) {
      at = parent;
      continue;
    }
    const joined = joinedMap(at);
    if (joined === undefined) break;
    at = joined;
  }
  const parent = at.getParent();
  if (parent === undefined) return false;
  if (Node.isThrowStatement(parent)) return true;
  if (Node.isNewExpression(parent)) return /(?:Error|Stop)$/.test(parent.getExpression().getText());
  if (Node.isCallExpression(parent)) {
    const callee = parent.getExpression();
    if (shownCall.test(callee.getText())) return true;
    if (Node.isPropertyAccessExpression(callee) && callee.getName() === "push") return messageList.test(listName(callee.getExpression()));
    if (Node.isPropertyAccessExpression(callee)) return messageFunction.test(callee.getName());
    return Node.isIdentifier(callee) && messageFunction.test(callee.getText());
  }
  // `return `${path} is stale``, or an arrow's body: a message when what the function returns is printed.
  if (Node.isReturnStatement(parent)) {
    const fn = parent.getFirstAncestor(node => Node.isFunctionDeclaration(node) || Node.isArrowFunction(node) || Node.isFunctionExpression(node) || Node.isMethodDeclaration(node));
    return fn !== undefined && returnPrinted(fn, depth);
  }
  if ((Node.isArrowFunction(parent)) && parent.getBody() === at) return returnPrinted(parent, depth);
  // `const why = `can't read ${file}``, or `note = `wrote ${path}``: a message when what the variable holds is printed.
  if (Node.isVariableDeclaration(parent) && parent.getInitializer() === at) return heldPrinted(parent.getNameNode(), depth);
  if (Node.isBinaryExpression(parent) && parent.getRight() === at && parent.getOperatorToken().getText() === "=") {
    const declared = parent.getLeft().getSymbol()?.getDeclarations()[0];
    return declared !== undefined && Node.isVariableDeclaration(declared) && heldPrinted(declared.getNameNode(), depth);
  }
  return Node.isPropertyAssignment(parent) && messageProperty.test(parent.getName());
}

/** PI-5's hits in `file`: each path a message interpolates, not through printedPath or shownPath. */
function unprinted(file: SourceFile, pathCalls: ReadonlySet<Node>): Hit[] {
  const hits: Hit[] = [];
  for (const template of file.getDescendants().filter(Node.isTemplateExpression)) {
    // The paths a template interpolates raw are found first, so only a template with one is followed to where it ends up.
    const found: Hit[] = [];
    for (const span of template.getTemplateSpans()) {
      const value = span.getExpression();
      if (callsDeclared(value, printers)) continue;
      if (pathValue(value, pathCalls)) found.push(hit(value));
      else if (Node.isCallExpression(value)) {
        // `outside.join(", ")`: a list of paths, which a person reads only through `.map(printedPath)`.
        const callee = value.getExpression();
        if (Node.isPropertyAccessExpression(callee) && callee.getName() === "join" && pathList(callee.getExpression(), pathCalls)) found.push(hit(value, "a list of paths"));
      }
    }
    if (found.length && message(template)) hits.push(...found);
  }
  return hits;
}

const pathDisplay: GuardRule = {
  id: "PI-5",
  why: "a message pdd-kit shows a person prints a path a project chose through printedPath, so a name can't drive the terminal",
  fix: "interpolate printedPath(path) (packages/core/src/workflows/lib/printed-path.ts), or shownPath(root, path) for a path an account names from the repository",
  find: (project: Project) => {
    callsPrinted.clear();
    const pathCalls = new Set<Node>([...callsTo(project, ["path", "node:path"], pathFunctions), ...callsTo(project, ["url", "node:url"], ["fileURLToPath"])]);
    return project.getSourceFiles().flatMap(file => unprinted(file, pathCalls));
  },
};

guardRule(pathDisplay, new URL("./path-display.allow.json", import.meta.url));

/** A comparison of a string, or a check of one against a pattern or a collection. */
const comparing = /^(?:startsWith|endsWith|includes|indexOf|lastIndexOf|has|get|test|match|localeCompare)$/;

/**
 * PI-6's hits in `file`: each call to printedPath whose result a comparison reads, through a template or not. What
 * printedPath gives is for a person to read, and a quoted path never equals, starts or holds the path it quotes.
 */
function comparedPrints(file: SourceFile): Hit[] {
  const hits: Hit[] = [];
  for (const call of file.getDescendants().filter(Node.isCallExpression)) {
    if (!callsDeclared(call, printers)) continue;
    let at: Node = call;
    let parent = at.getParent();
    while (parent !== undefined && (Node.isTemplateSpan(parent) || Node.isTemplateExpression(parent) || Node.isParenthesizedExpression(parent) || Node.isBinaryExpression(parent) && parent.getOperatorToken().getText() === "+")) {
      at = parent;
      parent = at.getParent();
    }
    if (parent === undefined) continue;
    // `printedPath(file).startsWith(root)`: the printed path is the comparison's receiver.
    if (Node.isPropertyAccessExpression(parent) && parent.getExpression() === at && comparing.test(parent.getName())) {
      const call = parent.getParent();
      if (call !== undefined && Node.isCallExpression(call) && call.getExpression() === parent) hits.push(hit(call));
      continue;
    }
    const compared = Node.isBinaryExpression(parent) && ["===", "!==", "==", "!=", "<", ">", "<=", ">="].includes(parent.getOperatorToken().getText())
      || Node.isCallExpression(parent) && Node.isPropertyAccessExpression(parent.getExpression()) && (comparing.test((parent.getExpression() as import("ts-morph").PropertyAccessExpression).getName()) || parent.getArguments().includes(at) && comparing.test((parent.getExpression() as import("ts-morph").PropertyAccessExpression).getName()));
    if (compared) hits.push(hit(call));
  }
  return hits;
}

const printedCompared: GuardRule = {
  id: "PI-6",
  why: "no comparison reads what printedPath or shownPath prints: a quoted path never equals, starts or holds the path it quotes",
  fix: "compare the path itself, and print it through printedPath only in the message",
  find: (project: Project) => project.getSourceFiles().flatMap(comparedPrints),
};

guardRule(printedCompared, new URL("./path-display.allow.json", import.meta.url));

/** The functions that print text a tool wrote for a person, by the file that declares them: each package's printed-path.ts. */
const tailPrinters: Record<string, string[]> = {
  "printed-path.ts": ["printedTail", "printedText"],
};

/** A run's output a tool wrote: its standard error, its standard output, or both together. */
const streamName = /^(?:stdout|stderr|output)$/;

/** A string's or a list's own methods that keep text a tool wrote what it was: trimmed, cut, split into lines and joined. */
const textMethods = new Set(["trim", "trimEnd", "trimStart", "slice", "substring", "split", "join", "at", "replace", "replaceAll", "toString", "filter", "map"]);

/** The functions that cut the end off text a tool wrote, by the file that declares them. */
const tailCuts: Record<string, string[]> = {
  "workflows/lib/processes.ts": ["tail"],
  "backends/verus/account.ts": ["lastChars"],
};

/** Lists a person reads that PI-5's names don't cover: a command's own output lines. */
const outputList = /^(?:out|output|said)$/;

/** The properties that hold what a person reads, of the ones PI-5 names, less `text`, which a record of text also has. */
const tailProperty = /^(?:error|problem|refused|refusal|reason|why|message|note|detail|summary|warning)$/;

/** Whether a template is prose a person reads: some of its own text, not only what it interpolates, holds a letter. */
const prose = (template: Node): boolean => Node.isTemplateExpression(template)
  && [template.getHead().getLiteralText(), ...template.getTemplateSpans().map(span => span.getLiteral().getLiteralText())].some(text => /[A-Za-z]/.test(text));

/** Whether `node` writes words a person reads: a string, or a template's own text, in it holds a letter. */
const worded = (node: Node): boolean => [node, ...node.getDescendants()].some(part => (Node.isStringLiteral(part) || Node.isNoSubstitutionTemplateLiteral(part)) && /[A-Za-z]/.test(part.getLiteralText()) || prose(part));

/** A call that writes its argument to a file, which no person reads as the run's message. */
const fileWrite = /(?:^|\.)(?:write|append)File(?:Sync)?$/;

/**
 * Where a tool's output at `node` ends up, followed through what keeps it the tool's text: parentheses, a condition,
 * `+`, `||` and `??`, a template, a string's or a list's own methods and elements, the cuts tail and lastChars, a list a
 * join joins, a name declared once with `const`, each line a `for … of` takes from it, and the calls of a function
 * that returns it, such as `errorTail(ran)`. `shown` is the tool's output as it stands when it entered prose, a template whose own
 * words a person reads; from there, every place it ends up is a message but a file's contents. Without prose, a message
 * is a throw, an error, a list a person reads, a message's property, a block of lines with words in it, or what
 * message() finds. printedTail and printedText print it; any other call takes it as input.
 */
function rawTails(node: Node, depth: number, seen: Set<Node>, hits: Hit[], shown?: Node): void {
  if (seen.has(node)) return;
  seen.add(node);
  const parent = node.getParent();
  const raw = (why: string): void => {
    hits.push(hit(shown ?? node, why));
  };
  const end = () => {
    if (shown !== undefined) raw("a tool's output a message prints raw");
    else if (message(node)) raw("a tool's output a message prints raw");
  };
  if (parent === undefined) return end();
  const up = (next: Node) => rawTails(next, depth, seen, hits, shown);
  if (Node.isParenthesizedExpression(parent) || Node.isNonNullExpression(parent) || Node.isAsExpression(parent) || Node.isAwaitExpression(parent) || Node.isSpreadElement(parent)) return up(parent);
  if (Node.isConditionalExpression(parent) && parent.getCondition() !== node) return up(parent);
  if (Node.isBinaryExpression(parent) && ["+", "||", "??"].includes(parent.getOperatorToken().getText())) return up(parent);
  if (Node.isTemplateSpan(parent)) {
    const template = parent.getParent();
    if (template === undefined) return;
    return rawTails(template, depth, seen, hits, shown ?? (prose(template) ? node : undefined));
  }
  if (Node.isPropertyAccessExpression(parent) && parent.getExpression() === node) {
    const call = parent.getParent();
    if (!textMethods.has(parent.getName()) || call === undefined || !Node.isCallExpression(call) || call.getExpression() !== parent) return;
    // `.map(show)`: each element through a named function, such as a printer, is no longer the tool's text as it was.
    if (parent.getName() === "map" && !call.getArguments().every(argument => Node.isArrowFunction(argument) || Node.isFunctionExpression(argument))) return;
    // `.map(line => `  ${printedTail(line)}`)`: each element printed.
    if (parent.getName() === "map" && call.getArguments().some(argument => argument.getDescendantsOfKind(ts.SyntaxKind.CallExpression).some(inner => callsDeclared(inner, tailPrinters)))) return;
    return up(call);
  }
  // `version.stdout.split("\n")[0]`: a line of it.
  if (Node.isElementAccessExpression(parent) && parent.getExpression() === node) return up(parent);
  // `for (const line of run.stdout.split("\n"))`: each line of it, under the loop's name.
  if (Node.isForOfStatement(parent) && parent.getExpression() === node) {
    const list = parent.getInitializer();
    const declaration = Node.isVariableDeclarationList(list) ? list.getDeclarations()[0] : undefined;
    const name = declaration?.getNameNode();
    if (depth >= followed || name === undefined || !Node.isIdentifier(name)) return;
    for (const reference of name.findReferencesAsNodes()) if (reference !== name && reference.getSourceFile() === node.getSourceFile()) rawTails(reference, depth + 1, seen, hits, shown);
    return;
  }
  // `const errorTail = (ran: Ran) => (ran.stderr || ran.stdout).trim()…`: what each call of a function returns. Once
  // the tool's output is in prose, each call returns a message with it in, which is raw wherever the call ends up
  // unless it's printed there, as in `printedTail(stderrExcerpt(stderr, cut))`.
  if (Node.isArrowFunction(parent) && parent.getBody() === node || Node.isReturnStatement(parent)) {
    const fn = Node.isArrowFunction(parent) ? parent : parent.getFirstAncestor(at => Node.isFunctionDeclaration(at) || Node.isArrowFunction(at) || Node.isFunctionExpression(at) || Node.isMethodDeclaration(at));
    const name = fn === undefined ? undefined : functionName(fn);
    if (depth < followed && name !== undefined && Node.isIdentifier(name)) {
      let called = false;
      let passed = false;
      for (const reference of name.findReferencesAsNodes()) {
        const call = reference.getParent();
        if (reference === name || call === undefined || Node.isImportSpecifier(call) || Node.isExportSpecifier(call)) continue;
        if (!Node.isCallExpression(call) || call.getExpression() !== reference) {
          // `lines.map(quoted)`: the function passed on by name, whose calls can't be followed.
          passed = true;
          continue;
        }
        called = true;
        rawTails(call, depth + 1, seen, hits, shown === undefined ? undefined : call);
      }
      if (called && !(shown !== undefined && passed)) return;
    }
    return end();
  }
  if (Node.isCallExpression(parent) && parent.getArguments().includes(node)) {
    if (callsDeclared(parent, tailPrinters)) return;
    if (callsDeclared(parent, tailCuts)) return up(parent);
    const callee = parent.getExpression();
    if (fileWrite.test(callee.getText())) return;
    if (Node.isPropertyAccessExpression(callee) && callee.getName() === "push" && outputList.test(listName(callee.getExpression()))) return raw("a tool's output a list of output lines holds raw");
    return end();
  }
  if (Node.isArrayLiteralExpression(parent)) {
    // `[`$ ${command}`, "exit 1", tail(output)].join("\n")`: a block of lines a person reads, by its words.
    const lines = parent.getElements().some(element => element !== node && worded(element));
    const join = parent.getParent();
    const call = join?.getParent();
    if (join !== undefined && Node.isPropertyAccessExpression(join) && join.getName() === "join" && call !== undefined && Node.isCallExpression(call)) {
      if (lines) return raw("a tool's output a block of lines prints raw");
      return up(call);
    }
    const holder = parent.getParent();
    // A list of lines with words that a function returns, as `return [`It doesn't build:`, ...lines]`, is lines a person reads.
    const returned = holder !== undefined && (Node.isReturnStatement(holder) || Node.isArrowFunction(holder));
    const named = holder !== undefined && (Node.isPropertyAssignment(holder) || Node.isVariableDeclaration(holder)) && messageList.test(holder.getName());
    if (shown !== undefined || lines && returned || named || message(parent)) raw("a tool's output a list of lines prints raw");
    return;
  }
  if (Node.isPropertyAssignment(parent) && parent.getInitializer() === node) {
    if (shown !== undefined || tailProperty.test(parent.getName())) raw("a tool's output a message prints raw");
    return;
  }
  if (Node.isVariableDeclaration(parent) && parent.getInitializer() === node) {
    const name = parent.getNameNode();
    const list = parent.getParent();
    if (depth >= followed || !Node.isIdentifier(name) || !Node.isVariableDeclarationList(list) || !(list.getFlags() & ts.NodeFlags.Const)) return end();
    for (const reference of name.findReferencesAsNodes()) if (reference !== name && reference.getSourceFile() === node.getSourceFile()) rawTails(reference, depth + 1, seen, hits, shown);
    return;
  }
  end();
}

/** PI-7's hits in `file`: each place a person reads a tool's output, a run's stdout or stderr, raw. */
function unprintedTails(file: SourceFile): Hit[] {
  const hits: Hit[] = [];
  const seen = new Set<Node>();
  for (const access of file.getDescendants().filter(Node.isPropertyAccessExpression)) {
    if (!streamName.test(access.getName()) || !computedString(access)) continue;
    const parent = access.getParent();
    // `run.stdout = …`: a run's output being written, not read.
    if (parent !== undefined && Node.isBinaryExpression(parent) && parent.getLeft() === access && /^[-+]?=$/.test(parent.getOperatorToken().getText())) continue;
    rawTails(access, 0, seen, hits);
  }
  // `(stdout: string, stderr: string) => …` and `const { stdout } = run`: a run's output a parameter or a binding holds.
  for (const name of file.getDescendants().filter(Node.isIdentifier)) {
    if (!streamName.test(name.getText()) || !computedString(name)) continue;
    const parent = name.getParent();
    if (parent === undefined || Node.isParameterDeclaration(parent) || Node.isBindingElement(parent) || Node.isPropertyAccessExpression(parent) && parent.getNameNode() === name || Node.isPropertyAssignment(parent) && parent.getNameNode() === name || Node.isShorthandPropertyAssignment(parent) || Node.isPropertySignature(parent)) continue;
    const declarations = name.getSymbol()?.getDeclarations() ?? [];
    if (declarations.length && declarations.every(declaration => Node.isParameterDeclaration(declaration) || Node.isBindingElement(declaration))) rawTails(name, 0, seen, hits);
  }
  return hits;
}

const tailDisplay: GuardRule = {
  id: "PI-7",
  everywhere: true,
  why: "a message pdd-kit shows a person prints what a tool wrote through printedTail, so a tool's output can't drive the terminal",
  fix: "interpolate printedTail(text) (packages/core/src/workflows/lib/printed-path.ts): it keeps line breaks and tabs and writes every other control as \\u{…}",
  find: (project: Project) => {
    callsPrinted.clear();
    const found = project.getSourceFiles().flatMap(unprintedTails);
    // A tool's output that two sources reach, as stdout and stderr joined, is one place it is printed.
    return [...new Map(found.map(one => [`${one.file}:${one.line}:${one.text}`, one])).values()];
  },
};

guardRule(tailDisplay, new URL("./tool-tail.allow.json", import.meta.url));

test("PI-5 finds a path a message prints raw, and not one printedPath or shownPath prints, a constant, or a path a run builds", () => {
  plantedViolation(pathDisplay, {
    "src/workflows/lib/printed-path.ts": "export function printedPath(path: string): string { return path; }\n",
    "src/workflows/lib/repository-paths.ts": "export function repositoryPath(root: string, path: string): string | undefined { return path; }\nexport const shownPath = (root: string, path: string) => path;\n",
    "src/messages.ts": [
      'import { join, relative, resolve, sep } from "node:path";',
      'import * as path from "node:path";',
      'import { printedPath } from "./workflows/lib/printed-path.ts";',
      'import { repositoryPath, shownPath } from "./workflows/lib/repository-paths.ts";',
      "const gateFolder = \".github/pdd-kit\";",
      "const realPathOf = (path: string) => path;",
      // A chain of returned messages, declared outermost last: fnC's is thrown, fnB's is two functions from the throw,
      // fnA's three. fnA is declared first, so it is followed first.
      "const fnA = (file: string) => `a: ${file}`;",
      "const fnB = (file: string) => `b: ${file} ${fnA(file)}`;",
      "const fnC = (name: string) => `c: ${fnB(name)}`;",
      "function describeGate(root: string): string {",
      "  const gate: string = join(root, \".github\");",
      "  return `the gate at ${gate} is missing`;",
      "}",
      "const keyOf = (root: string) => `${join(root, \"key\")}\\0`;",
      "const outsideAt = (name: string, top: string) => `${printedPath(name)} is outside the project at ${top}`;",
      // None: an item's path from Verus's log, which its own type tells apart from a path a project chose.
      "type VirPathText = string & { readonly brand: \"VirPathText\" };",
      "const readItem = (text: string) => { if (!text.includes(\"::\")) throw new Error(`a path that names no crate: ${text}`); };",
      "export function checkItems(found: Set<VirPathText>) { for (const path of found) readItem(path); }",
      "export function report(root: string, file: string, lines: string[], problems: string[], source: { path: string }) {",
      // Seven hits: an error, a console line, two lines pushed onto lists a person reads, a refusal's and an error's property, and an account line found by its tag.
      "  if (!file) throw new Error(`can't read ${file}`);",
      "  console.error(`wrote ${join(root, file)}`);",
      "  lines.push(`UNREAD     ${source.path}: no record`);",
      "  problems.push(`DRIFT ${relative(root, file).split(sep).join(\"/\")} changed`);",
      "  const refusal = { why: `outside ${path.resolve(root)}` };",
      "  const repo = { error: `not in ${repositoryPath(root, file)}` };",
      // None: through printedPath or shownPath, a constant, a path built for a tool, a list no person reads.
      "  lines.push(`UNREAD     ${printedPath(source.path)}: no record`);",
      "  lines.push(`PROVED     ${shownPath(root, file)}`);",
      "  lines.push(`see ${gateFolder} for the gate`);",
      "  const target = `${root}/target`;",
      "  const argv: string[] = [];",
      "  argv.push(`--out ${file}`);",
      "  const unsupported = lines.map(line => `REFUTE FORM ${source.path} ${line}`);",
      // Three hits: a name set to a path, a path a function named for paths makes, and a list of paths joined.
      // The planted project has no types for node:path, so these say what its functions return.
      "  const named: string = resolve(root);",
      "  const scratch = realPathOf(join(root, file));",
      "  const outside: string[] = [file].map(name => relative(named, name) as string);",
      "  if (!named) throw new Error(`--root ${named} isn't a folder, --work ${scratch} is inside it`);",
      "  if (outside.length) throw new Error(`${outside.join(\", \")} are outside`);",
      // One hit: a path in each element of a list a map makes and a join joins into an account's line.
      "  lines.push(`TRUSTED RESOLUTION ${[source].map(at => `${at.path}:1`).join(\", \")}`);",
      // Three hits: an element of a list of paths, a path behind `??`, and a list of paths spread from a Set.
      "  const strays: string[] = [...new Set(outside)];",
      "  if (outside.length) problems.push(`DRIFT ${outside[0]} first, then ${strays.join(\", \")}`);",
      "  const resolved: string | undefined = outside[1];",
      "  if (named) problems.push(`BUILD at ${resolved ?? \"no build\"}`);",
      // Two hits: a path in a message a function returns, which a throw prints, and one an arrow returns, which a list a
      // person reads holds.
      "  const advice = (file: string) => `${file} is stale: write it again`;",
      "  if (!file) throw new Error(advice(join(root, file)));",
      "  lines.push(`note: ${describeGate(root)}`);",
      // One hit: fnB's path, two functions from this throw; fnA's, three from it, isn't followed.
      "  if (!root) throw new Error(fnC(file));",
      // One hit: a parameter of a returned message that a call gives a path, the project at `top`.
      "  if (!root) throw new Error(outsideAt(file, path.resolve(root)));",
      // None: a path in what a function returns that nothing prints, or that a message prints and a key also takes.
      "  const key = keyOf(root);",
      "  problems.push(`DRIFT at ${keyOf(file)}`);",
      // None: a list a person reads through printedPath.
      "  if (outside.length) throw new Error(`${outside.map(printedPath).join(\", \")} are outside`);",
      // One hit: a path a name holds in a template until a message prints it. None: one held through printedPath.
      "  const where = `${file}:1`;",
      "  problems.push(`DRIFT at ${where}`);",
      "  const shownWhere = `${printedPath(file)}:1`;",
      "  problems.push(`DRIFT at ${shownWhere}`);",
      "  return [refusal, repo, target, unsupported];",
      "}",
    ].join("\n"),
  }, 20);
});

test("PI-5 follows a path to a message through a variable that holds it, and through a function passed by reference", () => {
  plantedViolation(pathDisplay, {
    "src/workflows/lib/printed-path.ts": "export function printedPath(path: string): string { return path; }\n",
    "src/held.ts": [
      'import { join } from "node:path";',
      'import { printedPath } from "./workflows/lib/printed-path.ts";',
      "const stale = (file: string) => `${file} is stale`;",
      "const inSource = (name: string): string => join(\"src\", name) as string;",
      "export function report(root: string, file: string, names: string[], lines: string[]) {",
      // Two hits: a message held in a const and thrown, and one a let takes later and a list a person reads holds.
      "  const why = `can't read ${file}`;",
      "  if (!file) throw new Error(why);",
      "  let note = \"\";",
      "  note = `wrote ${join(root, file) as string}`;",
      "  lines.push(note);",
      // One hit: a path a let takes later, which a message prints.
      "  let target = \"\";",
      "  target = join(root, file) as string;",
      "  lines.push(`DRIFT ${target}`);",
      // Two hits: stale's path, which a message prints wherever stale is passed by reference, to a map whose list a
      // message joins and to a map spread into a list a person reads; and a list of paths a named function maps.
      "  lines.push(`NOTE ${names.map(stale).join(\", \")}`);",
      "  lines.push(...names.map(stale));",
      "  if (names.length) throw new Error(`${names.map(inSource).join(\", \")} are outside`);",
      // None: the same through printedPath, and a held template no person reads.
      "  const fine = `can't read ${printedPath(file)}`;",
      "  if (!file) throw new Error(fine);",
      "  lines.push(`NOTE ${names.map(printedPath).join(\", \")}`);",
      "  const key = `${file}\\0`;",
      "  return key;",
      "}",
    ].join("\n"),
  }, 5);
});

test("PI-6 finds a comparison that reads what printedPath prints, and not one of the path itself", () => {
  plantedViolation(printedCompared, {
    "src/workflows/lib/printed-path.ts": "export function printedPath(path: string): string { return path; }\n",
    "src/compare.ts": [
      'import { printedPath } from "./workflows/lib/printed-path.ts";',
      "export function inside(z3: string, install: string, seen: Set<string>, lines: string[]) {",
      // Four hits: a prefix, an equality, a set's lookup and a prefix check whose receiver is a printed path.
      "  if (!z3.startsWith(`${printedPath(install)}/`)) lines.push(`outside ${printedPath(install)}`);",
      "  if (printedPath(z3) === install) lines.push(\"same\");",
      "  if (seen.has(printedPath(z3))) lines.push(\"seen\");",
      "  if (printedPath(z3).startsWith(install)) lines.push(\"inside\");",
      // None: the path itself is compared, and printed only in the message.
      "  if (!z3.startsWith(`${install}/`)) lines.push(`NOTE ${printedPath(z3)} is outside ${printedPath(install)}`);",
      "}",
    ].join("\n"),
  }, 4);
});

test("PI-7 finds a tool's output a message prints raw, and not one printedTail or printedText prints, one a parser reads, or a file's contents", () => {
  plantedViolation(tailDisplay, {
    "src/workflows/lib/printed-path.ts": "export const printedTail = (text: string) => text;\nexport const printedText = (text: string) => text;\n",
    "src/workflows/lib/processes.ts": "export const tail = (text: string, length = 4000) => text.slice(-length);\n",
    "src/tails.ts": [
      'import { printedTail, printedText } from "./workflows/lib/printed-path.ts";',
      'import { tail } from "./workflows/lib/processes.ts";',
      "type Run = { stdout: string; stderr: string; output: string; code: number };",
      "declare function writeFile(path: string, text: string): void;",
      "declare function parse(text: string): string[];",
      "export function report(run: Run, lines: string[], out: string[], command: string) {",
      // Seven hits: a throw's prose, a list a person reads, a command's output lines, a name followed to its message, a
      // refusal's property, a parameter's prose, and a block of lines a join joins.
      "  if (run.code) throw new Error(`git failed: ${run.stderr.trim()}`);",
      "  lines.push(`exit ${run.code}: ${tail(run.stdout, 100)}`);",
      "  out.push(\"--- last output\", tail(`${run.stdout}${run.stderr}`, 1500));",
      "  const said = tail(run.stderr, 600);",
      "  if (!run.code) lines.push(`it said ${said}`);",
      "  const refusal = { problem: run.stderr.trim() };",
      "  const reason = (stderr: string) => `the run failed: ${stderr}`;",
      "  lines.push(reason(run.stderr));",
      "  const block = [`$ ${command}`, \"exit 1\", tail(run.output, 20)].join(\"\\n\");",
      // Four hits: a line of it, each line a loop takes, a function's return at its call, and lines a map makes.
      "  lines.push(run.stdout.split(\"\\n\")[0]!);",
      "  for (const line of run.stderr.split(\"\\n\")) lines.push(`  ${line}`);",
      "  const errorTail = (ran: Run) => ran.stderr.trim().split(\"\\n\").slice(-3).join(\" \");",
      "  lines.push(`it failed: ${errorTail(run)}`);",
      "  lines.push(...run.stdout.split(\"\\n\").filter(Boolean).map(line => `  ${line}`));",
      // One hit: what a run wrote, passed on to the terminal as it is.
      "  process.stdout.write(run.stdout);",
      // None: through printedTail or printedText, a parser's input, a file's contents, a run's output written.
      "  lines.push(`exit ${run.code}: ${printedTail(tail(run.stdout, 100))}`);",
      "  lines.push(`it printed ${printedText(run.stdout)}`);",
      "  const parsed = parse(`${run.stdout}${run.stderr}`);",
      "  writeFile(\"HEAD\", `ref: ${run.stdout}\\n`);",
      "  run.stdout = \"\";",
      // None: each line a map prints, and names a set holds.
      "  lines.push(...run.stdout.split(\"\\n\").map(line => `  ${printedTail(line)}`));",
      "  process.stderr.write(printedTail(run.stderr));",
      // One hit: a function's prose with a tool's output in it, printed at its call but passed on by name too.
      "  const quoted = (stderr: string) => `it said ${stderr}`;",
      "  lines.push(printedTail(quoted(run.stderr)));",
      "  lines.push(...lines.map(quoted));",
      // None: a function's prose with a tool's output in it, whose every call is printed.
      "  const excerpt = (stderr: string) => stderr === \"\" ? \"\" : `: the last of it was ${stderr}`;",
      "  lines.push(`it failed${printedTail(excerpt(run.stderr))}`);",
      "  const names = new Set([\"CDPATH\", ...run.stdout.split(\"\\n\")]);",
      "  return [refusal, block, parsed, names];",
      "}",
    ].join("\n"),
  }, 13);
});
