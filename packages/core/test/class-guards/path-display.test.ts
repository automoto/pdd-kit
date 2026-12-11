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
  const name = Node.isPropertyAccessExpression(callee) ? callee.getNameNode() : callee;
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

/** What a name declared once with `const` was set to; nothing for any other name. */
function setTo(name: Node): Node[] {
  const symbol = name.getSymbol();
  return (symbol?.getDeclarations() ?? []).flatMap(declaration => {
    if (!Node.isVariableDeclaration(declaration) || !Node.isIdentifier(declaration.getNameNode())) return [];
    const list = declaration.getParent();
    const initializer = declaration.getInitializer();
    return Node.isVariableDeclarationList(list) && list.getFlags() & ts.NodeFlags.Const && initializer !== undefined ? [initializer] : [];
  });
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
 * - a name declared once and set to any of these.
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
    return pathName.test(node.getText()) || depth < followed && setTo(node).some(value => pathValue(value, pathCalls, depth + 1));
  }
  if (Node.isPropertyAccessExpression(node)) return pathName.test(node.getName()) && computedString(node);
  return false;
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

/**
 * Whether a template is a message a person reads. It is when it, or a template it sits in, is an account's line by its
 * tag, or by where it ends up, through any parentheses, condition, concatenation, or list a map makes and a join joins.
 */
function message(template: Node): boolean {
  let at: Node = template;
  for (;;) {
    if (Node.isTemplateExpression(at) && accountTag.test(at.getHead().getLiteralText())) return true;
    const parent = at.getParent();
    if (parent === undefined) return false;
    if (Node.isParenthesizedExpression(parent) || Node.isConditionalExpression(parent) || Node.isBinaryExpression(parent) && parent.getOperatorToken().getText() === "+" || Node.isTemplateSpan(parent) || Node.isTemplateExpression(parent)) {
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
  return Node.isPropertyAssignment(parent) && messageProperty.test(parent.getName());
}

/** PI-5's hits in `file`: each path a message interpolates, not through printedPath or shownPath. */
function unprinted(file: SourceFile, pathCalls: ReadonlySet<Node>): Hit[] {
  const hits: Hit[] = [];
  for (const template of file.getDescendants().filter(Node.isTemplateExpression)) {
    if (!message(template)) continue;
    for (const span of template.getTemplateSpans()) {
      const value = span.getExpression();
      if (callsDeclared(value, printers)) continue;
      if (pathValue(value, pathCalls)) hits.push(hit(value));
      else if (Node.isCallExpression(value)) {
        // `outside.join(", ")`: a list of paths, which a person reads only through `.map(printedPath)`.
        const callee = value.getExpression();
        if (Node.isPropertyAccessExpression(callee) && callee.getName() === "join" && pathList(callee.getExpression(), pathCalls)) hits.push(hit(value, "a list of paths"));
      }
    }
  }
  return hits;
}

const pathDisplay: GuardRule = {
  id: "PI-5",
  why: "a message pdd-kit shows a person prints a path a project chose through printedPath, so a name can't drive the terminal",
  fix: "interpolate printedPath(path) (packages/core/src/workflows/lib/printed-path.ts), or shownPath(root, path) for a path an account names from the repository",
  find: (project: Project) => {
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
      // None: a list a person reads through printedPath.
      "  if (outside.length) throw new Error(`${outside.map(printedPath).join(\", \")} are outside`);",
      "  return [refusal, repo, target, unsupported];",
      "}",
    ].join("\n"),
  }, 14);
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
