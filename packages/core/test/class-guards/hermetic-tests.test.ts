import { test } from "node:test";

import { Node, SyntaxKind, VariableDeclarationKind, type CallExpression, type SourceFile } from "ts-morph";

import { callsTo, guardRule, hit, plantedViolation, testProject, type GuardRule, type Hit } from "./support/guard.ts";

/**
 * The hermetic-tests class: a test waits for what it expects by the event or state that shows it happened, never for a
 * set time, so a slow machine makes it slower, never wrong. tests/support/eventually.ts is the one place that pauses.
 * And a test makes the folders it needs through support/hermetic.ts, never in the runner's temporary folder, home or
 * Cargo build folder, so what one machine keeps there can't change its outcome.
 */
const eventuallyModule = /(^|\/)tests?\/support\/eventually\.ts$/;
const inEventually = (file: SourceFile) => eventuallyModule.test(file.getFilePath().split("\\").join("/"));
const timerCallees = new Set(["setTimeout", "globalThis.setTimeout"]);
const clockCalls = new Set(["Date.now", "performance.now", "process.hrtime", "process.hrtime.bigint"]);

/** Whether `node` calls the function named `name`, or is a function that does. */
const callsName = (node: Node, name: string) =>
  (Node.isIdentifier(node) && node.getText() === name)
  || ((Node.isArrowFunction(node) || Node.isFunctionExpression(node)) && node.getDescendantsOfKind(SyntaxKind.CallExpression).some(call => call.getExpression().getText() === name));

/** HT-1: a promise a timer settles, or timers/promises' setTimeout, used to wait a set time before looking again. */
const sleepWaits: GuardRule = {
  id: "HT-1",
  why: "a test waits for the event or state it expects, never for a set time, so a slow machine can't fail it",
  fix: "wait with tests/support/eventually.ts (eventually, untilEvent, untilExit, untilFile) on the test's t.signal, or hold the step the test is racing until the test has seen what it needs; fake timers (t.mock.timers) are fine",
  find: project => project.getSourceFiles().filter(file => !inEventually(file)).flatMap(file => {
    const found: Hit[] = [];
    for (const created of file.getDescendantsOfKind(SyntaxKind.NewExpression)) {
      if (created.getExpression().getText() !== "Promise") continue;
      const [executor] = created.getArguments();
      if (!executor || !(Node.isArrowFunction(executor) || Node.isFunctionExpression(executor))) continue;
      const settle = executor.getParameters()[0]?.getName();
      if (!settle) continue;
      const timed = executor.getDescendantsOfKind(SyntaxKind.CallExpression).some(call => {
        const [callback] = call.getArguments();
        return timerCallees.has(call.getExpression().getText()) && !!callback && callsName(callback, settle);
      });
      if (timed) found.push(hit(created));
    }
    return found;
  }).concat(callsTo(project, ["node:timers/promises", "timers/promises"], ["setTimeout"])
    .filter(call => !inEventually(call.getSourceFile()))
    .map(call => hit(call))),
};

/** Whether `node` reads the clock: Date.now(), performance.now() or process.hrtime. */
const clockReading = (node: Node) => Node.isCallExpression(node) && clockCalls.has(node.getExpression().getText());

/** The names in `scope` that hold a clock reading, and those that hold a difference involving one. */
function clockNames(scope: Node): { readings: Set<string>; differences: Set<string> } {
  const variables = scope.getDescendantsOfKind(SyntaxKind.VariableDeclaration);
  const readings = new Set(variables.filter(variable => { const value = variable.getInitializer(); return !!value && [value, ...value.getDescendants()].some(clockReading); }).map(variable => variable.getName()));
  const differences = new Set(variables.filter(variable => { const value = variable.getInitializer(); return !!value && [value, ...value.getDescendants()].some(part => clockDifference(part, readings)); }).map(variable => variable.getName()));
  return { readings, differences };
}

/** Whether `node` subtracts with a clock reading on either side, read there or saved earlier in `readings`. */
const clockDifference = (node: Node, readings: ReadonlySet<string>) =>
  Node.isBinaryExpression(node) && node.getOperatorToken().getKind() === SyntaxKind.MinusToken
  && [node.getLeft(), node.getRight()].some(side => [side, ...side.getDescendants()].some(part => clockReading(part) || (Node.isIdentifier(part) && readings.has(part.getText()))));

/** HT-2: an assertion on how much wall-clock time passed. */
const elapsedAsserted: GuardRule = {
  id: "HT-2",
  why: "a test never asserts how long something took by the wall clock, which a loaded machine stretches",
  fix: "assert the order of events or the state reached instead, or measure with fake timers (t.mock.timers); a limit on time belongs to the runner's per-test timeout",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendantsOfKind(SyntaxKind.CallExpression).filter(call => {
    const callee = call.getExpression().getText();
    if (callee !== "assert" && !callee.startsWith("assert.")) return false;
    const scope = call.getFirstAncestor(node => Node.isFunctionLikeDeclaration(node)) ?? file;
    const { readings, differences } = clockNames(scope);
    return call.getArguments().some(argument => [argument, ...argument.getDescendants()].some(part => clockDifference(part, readings) || (Node.isIdentifier(part) && differences.has(part.getText()))));
  }).map(call => hit(call))),
};

/** The child `call` adds an 'error' listener to the stdin of, as `<child>.stdin.on|once|addListener("error", …)`, if it does. */
function stdinErrorListenerOn(call: Node): Node | undefined {
  if (!Node.isCallExpression(call)) return undefined;
  const callee = call.getExpression();
  if (!Node.isPropertyAccessExpression(callee) || !["on", "once", "addListener"].includes(callee.getName())) return undefined;
  const stdin = callee.getExpression();
  const [event] = call.getArguments();
  if (!Node.isPropertyAccessExpression(stdin) || stdin.getName() !== "stdin") return undefined;
  if (!event || !(Node.isStringLiteral(event) || Node.isNoSubstitutionTemplateLiteral(event)) || event.getLiteralValue() !== "error") return undefined;
  return stdin.getExpression();
}

const functionOf = (node: Node) => node.getFirstAncestor(ancestor => Node.isFunctionLikeDeclaration(ancestor));

/**
 * Whether two receivers are the same child: a name bound to the same declaration, wherever in the functions around the
 * write; any other expression only by its text, in the write's own function.
 */
function sameChild(listener: Node, written: Node): boolean {
  if (Node.isIdentifier(listener) && Node.isIdentifier(written)) {
    const bound = listener.getSymbol()?.compilerSymbol;
    return !!bound && bound === written.getSymbol()?.compilerSymbol;
  }
  return listener.getText() === written.getText() && functionOf(listener) === functionOf(written);
}

/** HT-4: a write to a child's stdin with no 'error' listener on it, which throws EPIPE once the child has gone. */
const unguardedStdin: GuardRule = {
  id: "HT-4",
  why: "a test that writes to a child's stdin listens for the pipe's 'error', so a child that has already exited can't crash the test with EPIPE",
  fix: "add child.stdin.on(\"error\", …) before the write, in its function or one around it, or hand the input to spawnSync or execFileSync as their input option",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendantsOfKind(SyntaxKind.CallExpression).filter(call => {
    const callee = call.getExpression();
    if (!Node.isPropertyAccessExpression(callee) || !["write", "end"].includes(callee.getName())) return false;
    if (callee.getName() === "end" && call.getArguments().length === 0) return false;
    const stdin = callee.getExpression();
    if (!Node.isPropertyAccessExpression(stdin) || stdin.getName() !== "stdin") return false;
    const written = stdin.getExpression();
    const enclosing = call.getAncestors();
    // A listener counts when it is added before the write, on the same child, in the write's own function or one around
    // it, so it runs first: one inside another callback, such as a test's after(), runs whenever that callback does.
    return !file.getDescendantsOfKind(SyntaxKind.CallExpression).some(listener => {
      const on = stdinErrorListenerOn(listener);
      const where = functionOf(listener);
      return !!on && listener.getStart() < call.getStart() && (!where || enclosing.includes(where)) && sameChild(on, written);
    });
  }).map(call => hit(call))),
};

const hermeticModule = /(^|\/)tests?\/support\/hermetic\.ts$/;
const inHermetic = (file: SourceFile) => hermeticModule.test(file.getFilePath().split("\\").join("/"));
const runnerFolderVariables = new Set(["TMPDIR", "TMP", "TEMP", "HOME", "USERPROFILE", "CARGO_TARGET_DIR"]);
// Windows finds an environment variable by its name in any case, so process.env.Home reads HOME there.
const namesRunnerFolder = (name: string) => runnerFolderVariables.has(name.toUpperCase());
const processModules = new Set(["process", "node:process"]);

/** `node` without the parentheses, non-null assertions and type assertions around it. */
function unwrapped(node: Node): Node {
  while (Node.isParenthesizedExpression(node) || Node.isNonNullExpression(node) || Node.isAsExpression(node) || Node.isSatisfiesExpression(node) || Node.isTypeAssertion(node)) node = node.getExpression();
  return node;
}

/** The declaration a name resolves to, unless it's one of the global declarations TypeScript ships. */
function declarationOf(name: Node): Node | undefined {
  const declaration = name.getSymbol()?.getDeclarations()[0];
  return declaration && !declaration.getSourceFile().isDeclarationFile() ? declaration : undefined;
}

/** Whether `node` is Node's own require, not a local function that only shares its name. */
const isRequire = (node: Node) => Node.isIdentifier(node) && node.getText() === "require" && (node.getSymbol()?.getDeclarations() ?? []).every(declaration => declaration.getSourceFile().isDeclarationFile());

/** The module a `require("m")` loads, if `node` is one. */
function required(node: Node): string | undefined {
  node = unwrapped(node);
  if (!Node.isCallExpression(node) || !isRequire(node.getExpression())) return undefined;
  const [first] = node.getArguments();
  return first && Node.isStringLiteral(first) ? first.getLiteralValue() : undefined;
}

/** The module an import declaration that `declaration` belongs to imports from, if it's part of one. */
const importedFrom = (declaration: Node) => declaration.getFirstAncestorByKind(SyntaxKind.ImportDeclaration)?.getModuleSpecifierValue();

/** The value a name declared once with const holds, followed through other such names; each declaration is read once. */
function constValue(name: Node, seen: Set<Node>): Node | undefined {
  const declaration = declarationOf(name);
  if (!declaration || seen.has(declaration) || !Node.isVariableDeclaration(declaration) || !Node.isIdentifier(declaration.getNameNode())) return undefined;
  const list = declaration.getParent();
  if (!Node.isVariableDeclarationList(list) || list.getDeclarationKind() !== VariableDeclarationKind.Const) return undefined;
  seen.add(declaration);
  return declaration.getInitializer();
}

/** The text a key names when it's known without running the code: a string, or a const name holding one. */
function staticKey(node: Node | undefined, seen = new Set<Node>()): string | undefined {
  if (!node) return undefined;
  node = unwrapped(node);
  if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralValue();
  return Node.isIdentifier(node) ? staticKey(constValue(node, seen), seen) : undefined;
}

/** The property a destructuring takes in `element`, when its name is known: `{ HOME }`, `{ HOME: h }`, `{ "HOME": h }`, `{ ["HOME"]: h }`. */
function takenProperty(element: Node): string | undefined {
  const name = Node.isBindingElement(element) ? element.getPropertyNameNode() ?? element.getNameNode()
    : Node.isPropertyAssignment(element) || Node.isShorthandPropertyAssignment(element) ? element.getNameNode() : undefined;
  if (!name) return undefined;
  if (Node.isIdentifier(name)) return name.getText();
  if (Node.isStringLiteral(name) || Node.isNoSubstitutionTemplateLiteral(name)) return name.getLiteralValue();
  return Node.isComputedPropertyName(name) ? staticKey(name.getExpression()) : undefined;
}

/**
 * Whether `node` is Node's process object: the global `process` or `globalThis.process`, node:process imported or
 * required, or a name holding one of them. Each declaration on the way is read once, so a name defined by itself ends.
 */
function isProcess(node: Node, seen = new Set<Node>()): boolean {
  node = unwrapped(node);
  if (processModules.has(required(node) ?? "")) return true;
  if (Node.isPropertyAccessExpression(node)) return node.getName() === "process" && node.getExpression().getText() === "globalThis";
  if (!Node.isIdentifier(node)) return false;
  const declaration = declarationOf(node);
  if (!declaration) return node.getText() === "process";
  if (Node.isImportClause(declaration) || Node.isNamespaceImport(declaration)) return processModules.has(importedFrom(declaration) ?? "");
  if (seen.has(declaration) || !Node.isVariableDeclaration(declaration) || !Node.isIdentifier(declaration.getNameNode())) return false;
  seen.add(declaration);
  const value = declaration.getInitializer();
  return !!value && isProcess(value, seen);
}

/**
 * Whether `node` is process.env: read off the process object, imported from node:process, destructured from it, or a
 * name holding any of those. Each declaration on the way is read once, so a name defined by itself ends.
 */
function isProcessEnv(node: Node, seen = new Set<Node>()): boolean {
  node = unwrapped(node);
  if (Node.isPropertyAccessExpression(node)) return node.getName() === "env" && isProcess(node.getExpression(), seen);
  if (Node.isElementAccessExpression(node)) return staticKey(node.getArgumentExpression()) === "env" && isProcess(node.getExpression(), seen);
  if (!Node.isIdentifier(node)) return false;
  const declaration = declarationOf(node);
  if (!declaration || seen.has(declaration)) return false;
  seen.add(declaration);
  if (Node.isImportSpecifier(declaration)) return declaration.getName() === "env" && processModules.has(importedFrom(declaration) ?? "");
  if (Node.isBindingElement(declaration)) {
    const holder = declaration.getFirstAncestorByKind(SyntaxKind.VariableDeclaration)?.getInitializer();
    return takenProperty(declaration) === "env" && !!holder && isProcess(holder, seen);
  }
  if (!Node.isVariableDeclaration(declaration) || !Node.isIdentifier(declaration.getNameNode())) return false;
  const value = declaration.getInitializer();
  return !!value && isProcessEnv(value, seen);
}

/** Whether `node` is the target of a plain assignment or a delete, which sets the test's own environment, not reads it. */
function setsOrDeletes(node: Node): boolean {
  let target: Node = node;
  while (Node.isParenthesizedExpression(target.getParent())) target = target.getParentOrThrow();
  const parent = target.getParent();
  return Node.isDeleteExpression(parent)
    || (Node.isBinaryExpression(parent) && parent.getLeft() === target && parent.getOperatorToken().getKind() === SyntaxKind.EqualsToken);
}

/** The members of a destructuring from process.env that read a runner-folder variable, or might: a rest, or a name it can't read. */
function destructuredReads(members: readonly Node[]): Array<{ node: Node; detail?: string }> {
  return members.flatMap(member => {
    if ((Node.isBindingElement(member) && member.getDotDotDotToken()) || Node.isSpreadAssignment(member)) return [{ node: member, detail: "takes every variable left, these among them" }];
    const name = takenProperty(member);
    if (name === undefined) return [{ node: member, detail: "takes a variable whose name the guard can't read" }];
    return namesRunnerFolder(name) ? [{ node: member }] : [];
  });
}

/**
 * The reads in `file` of a variable naming the runner's temporary folder, home or Cargo build folder from process.env,
 * however process.env is reached (see isProcessEnv): by a name or a key known without running the code, in any case, or
 * destructured in a declaration, a parameter or an assignment. A key the guard can't name counts too, as it may be one of
 * them.
 */
function runnerFolderReads(file: SourceFile): Array<{ node: Node; detail?: string }> {
  const reads: Array<{ node: Node; detail?: string }> = [];
  file.forEachDescendant(node => {
    if (Node.isObjectBindingPattern(node)) {
      const holder = node.getParent();
      const value = Node.isVariableDeclaration(holder) || Node.isParameterDeclaration(holder) ? holder.getInitializer() : undefined;
      if (value && isProcessEnv(value)) reads.push(...destructuredReads(node.getElements()));
      return;
    }
    if (Node.isBinaryExpression(node) && node.getOperatorToken().getKind() === SyntaxKind.EqualsToken) {
      const pattern = unwrapped(node.getLeft());
      if (Node.isObjectLiteralExpression(pattern) && isProcessEnv(node.getRight())) reads.push(...destructuredReads(pattern.getProperties()));
      return;
    }
    if (!(Node.isPropertyAccessExpression(node) || Node.isElementAccessExpression(node)) || !isProcessEnv(node.getExpression()) || setsOrDeletes(node)) return;
    const name = Node.isPropertyAccessExpression(node) ? node.getName() : staticKey(node.getArgumentExpression());
    if (name === undefined) reads.push({ node, detail: "reads a variable whose name the guard can't read" });
    else if (namesRunnerFolder(name)) reads.push({ node });
  });
  return reads;
}

/** HT-3: a test reading the runner's temporary folder, home or Cargo build folder, which differ from one machine to the next. */
const runnerFolders: GuardRule = {
  id: "HT-3",
  why: "a test makes the folders it needs through support/hermetic.ts, never in the runner's temporary folder, home or Cargo build folder, so what a machine keeps there can't change its outcome",
  fix: "make the folder with support/hermetic.ts: temporary(), home() for a HOME, or shortSocketFolder() for a Unix socket; or a Cargo build folder with support/cargo-target.ts's ownTargetDir()",
  find: project => [
    ...callsTo(project, ["node:os", "os"], ["tmpdir", "homedir"]).filter(call => !inHermetic(call.getSourceFile())).map(call => hit(call)),
    ...project.getSourceFiles().filter(file => !inHermetic(file)).flatMap(runnerFolderReads).map(read => hit(read.node, read.detail)),
  ],
};

const downloaders = new Set(["curl", "wget"]);
const processLaunches = /(^|\.)(execFile|execFileSync|spawn|spawnSync)$|^promisify\(\s*execFile\s*\)$/;
const loopbackHost = /^(127\.0\.0\.1|localhost|\[::1\])$/i;

/** Where a part a template fills in stood in a URL, while its host is read. */
const filled = "\uE000";

/**
 * The hosts outside this machine that a URL written in `node` names, as the URL parser reads each: credentials, port and
 * path aside, a bracketed IPv6 address whole. A host a template fills any part of is unknown, so it counts as outside,
 * even when what fills it could make it loopback (`[::${x}]`); a template elsewhere, such as the port, reads as "1". A URL
 * the parser refuses counts as outside too.
 */
const remoteHosts = (node: Node) => [...node.getText().matchAll(/\b(?:https?|ftp):\/\/[^\s"'`]+/gi)].map(([url]) => {
  const marked = url.replace(/\$\{[^}]*\}/g, filled);
  const authority = marked.slice(marked.indexOf("//") + 2).split(/[/?#]/)[0]!;
  const hostAndPort = authority.slice(authority.lastIndexOf("@") + 1);
  const host = hostAndPort.startsWith("[") ? hostAndPort.slice(0, hostAndPort.indexOf("]") + 1) : hostAndPort.split(":")[0]!;
  if (host.includes(filled)) return url;
  try {
    return new URL(marked.replaceAll(filled, "1")).hostname;
  } catch {
    return url;
  }
}).filter(host => !loopbackHost.test(host));

/** HT-5: a test that starts curl or wget on a URL outside this machine, so a slow or failing server can fail it. */
const networkDownloads: GuardRule = {
  id: "HT-5",
  why: "a unit test fetches nothing from the network, so a slow or failing server can't fail it",
  fix: "serve what the test needs from a loopback server or a stand-in, or have CI put a pinned file in place before the tests and fail when it isn't there",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendantsOfKind(SyntaxKind.CallExpression).filter(call => {
    if (!processLaunches.test(call.getExpression().getText().replace(/\s+/g, ""))) return false;
    const [program, ...rest] = call.getArguments();
    return !!program && (Node.isStringLiteral(program) || Node.isNoSubstitutionTemplateLiteral(program)) && downloaders.has(program.getLiteralText())
      && rest.some(argument => remoteHosts(argument).length > 0);
  }).map(call => hit(call))),
};

const testModules = new Set(["node:test", "test"]);
const registrars = new Set(["test", "it", "describe", "suite"]);

/** How `name` comes from node:test, when it does: as one of its names, as its default export (test), or as the module. */
function fromNodeTest(name: Node): { imported: string } | "module" | undefined {
  const declaration = name.getSymbol()?.getDeclarations()[0];
  if (!declaration || !testModules.has(importedFrom(declaration) ?? "")) return undefined;
  if (Node.isImportSpecifier(declaration)) return { imported: declaration.getName() };
  if (Node.isImportClause(declaration)) return { imported: "test" };
  if (Node.isNamespaceImport(declaration)) return "module";
  return undefined;
}

/**
 * Whether `call` registers a test or a suite with node:test: test, it, describe or suite, or their .skip, .only or
 * .todo, imported by name, as the default export, or through the module (`t.test(…)`).
 */
function registers(call: CallExpression): boolean {
  let callee = call.getExpression();
  if (Node.isPropertyAccessExpression(callee) && ["skip", "only", "todo"].includes(callee.getName())) callee = callee.getExpression();
  if (Node.isPropertyAccessExpression(callee)) {
    const base = callee.getExpression();
    return registrars.has(callee.getName()) && Node.isIdentifier(base) && fromNodeTest(base) === "module";
  }
  if (!Node.isIdentifier(callee)) return false;
  const from = fromNodeTest(callee);
  return typeof from === "object" && registrars.has(from.imported);
}

/** Whether `node` runs as the module itself loads, inside no function. */
const atModuleLevel = (node: Node) => !node.getAncestors().some(ancestor => Node.isFunctionLikeDeclaration(ancestor));

/**
 * Whether `node` runs again on each pass of `loop`: in its body or, for a while, do or for loop, its condition or step;
 * not in a for-of or for-in's iterable, or a for loop's initializer, which run once before the first pass.
 */
function repeatsWith(node: Node, loop: Node): boolean {
  const within = (part: Node | undefined) => !!part && (part === node || part.getDescendants().includes(node));
  if (Node.isForOfStatement(loop) || Node.isForInStatement(loop)) return within(loop.getStatement());
  if (Node.isForStatement(loop)) return within(loop.getStatement()) || within(loop.getCondition()) || within(loop.getIncrementor());
  return Node.isWhileStatement(loop) || Node.isDoStatement(loop);
}

const registersIn = (scope: Node) => scope.getDescendantsOfKind(SyntaxKind.CallExpression).some(registers);

/**
 * Where `node` first runs as its module loads: where it stands when no function holds it, or only a function written in
 * place, such as a callback handed to describe or forEach; inside a named function, the first place the module names
 * that function, where it can call it or hand it on. Nothing, for a function the module never names.
 */
function runsFrom(node: Node, seen = new Set<Node>()): number | undefined {
  const holder = node.getFirstAncestor(Node.isFunctionLikeDeclaration);
  if (holder === undefined) return node.getStart();
  const binding = holder.getParent();
  const name = Node.isFunctionDeclaration(holder) ? holder.getNameNode() : Node.isVariableDeclaration(binding) ? binding.getNameNode() : undefined;
  if (name === undefined || !Node.isIdentifier(name)) return runsFrom(holder, seen);
  if (seen.has(holder)) return undefined;
  seen.add(holder);
  const from = name.findReferencesAsNodes().filter(use => use !== name && use.getSourceFile() === node.getSourceFile()).map(use => runsFrom(use, seen)).filter(at => at !== undefined);
  return from.length ? Math.min(...from) : undefined;
}

/**
 * HT-6: a module-level await after a test registers, or one that waits again on each pass of a loop that registers one
 * (a `for await` that registers in its body included). Under --test-force-exit the runner ends the file's process once
 * the tests registered so far are done, which can happen while the module still waits: every test after the await is
 * then never registered and never runs, and the file reports a pass.
 */
const awaitAfterTest: GuardRule = {
  id: "HT-6",
  why: "a test file registers every test before it awaits at module level, so --test-force-exit can't end it with later tests never run",
  fix: "read what the module needs synchronously, or await it before the first test registers, or in a before() hook or the test that needs it",
  find: project => project.getSourceFiles().flatMap(file => {
    const first = file.getDescendantsOfKind(SyntaxKind.CallExpression).filter(registers).map(call => runsFrom(call)).filter(at => at !== undefined).sort((a, b) => a - b)[0];
    if (first === undefined) return [];
    const forAwaits = file.getDescendantsOfKind(SyntaxKind.ForOfStatement).filter(loop => loop.getAwaitKeyword() !== undefined);
    const awaits = [...file.getDescendantsOfKind(SyntaxKind.AwaitExpression), ...forAwaits];
    const inLoopThatRegisters = (found: Node) => found.getAncestors().some(loop => Node.isIterationStatement(loop) && repeatsWith(found, loop) && registersIn(loop));
    const forAwaitThatRegisters = (found: Node) => Node.isForOfStatement(found) && found.getAwaitKeyword() !== undefined && registersIn(found.getStatement());
    return awaits.filter(found => atModuleLevel(found) && (found.getStart() > first || inLoopThatRegisters(found) || forAwaitThatRegisters(found))).map(found => hit(found));
  }),
};

const allowlist = new URL("./hermetic-tests.allow.json", import.meta.url);
for (const rule of [sleepWaits, elapsedAsserted, runnerFolders, unguardedStdin, networkDownloads, awaitAfterTest]) guardRule(rule, allowlist, testProject);

test("HT-1 finds a promise a timer settles and timers/promises' setTimeout, and not eventually.ts or a timer that settles nothing", () => {
  plantedViolation(sleepWaits, {
    "tests/waits.test.ts": [
      "await new Promise(resolve => setTimeout(resolve, 50));",
      "await new Promise(r => globalThis.setTimeout(() => r(undefined), 5));",
      "export const sleep = (ms: number) => new Promise<void>(function (done) { setTimeout(done, ms); });",
    ].join("\n"),
    "tests/promises.test.ts": 'import { setTimeout as delay } from "node:timers/promises";\nawait delay(10);\n',
    "tests/support/eventually.ts": 'import { setTimeout as pause } from "node:timers/promises";\nexport const wait = () => pause(1);\nexport const tick = () => new Promise(resolve => setTimeout(resolve, 1));\n',
    "tests/clean.test.ts": "const timer = setTimeout(() => {}, 10);\nclearTimeout(timer);\nawait new Promise(resolve => setImmediate(resolve));\n",
  }, 4);
});

test("HT-2 finds an assertion on a wall-clock difference, inline, through a variable or between two saved readings, and not one on a count", () => {
  plantedViolation(elapsedAsserted, {
    "tests/elapsed.test.ts": [
      'import assert from "node:assert/strict";',
      "const started = Date.now();",
      "assert.ok(Date.now() - started < 500);",
      "function measure() { const begin = performance.now(); const took = performance.now() - begin; assert(took < 100); }",
      "assert.equal([1, 2].length - 1, 1);",
      "function saved() { const before = Date.now(); const after = Date.now(); assert.ok(after - before < 500); }",
    ].join("\n"),
  }, 3);
});

test("HT-3 finds a read of the runner's temporary folder, home or Cargo build folder, through node:os or process.env however it's reached, by any key it may be, and not a write, a delete, a local tmpdir or require, another object, a name defined by itself or hermetic.ts", () => {
  plantedViolation(runnerFolders, {
    "tests/folders.test.ts": [
      'import os, { tmpdir } from "node:os";',
      'import { join } from "node:path";',
      'const scratch = join(tmpdir(), "scratch");',
      "const home = os.homedir();",
      'const temporary = process.env.TMPDIR ?? "/tmp";',
      'const person = process.env["HOME"];',
      "const { HOME, PATH } = process.env;",
      'const loaded = require("node:os").tmpdir();',
      'process.env.HOME = "/home/test";',
      "delete process.env.TMPDIR;",
      "const path = process.env.PATH;",
      'const env = { ...process.env, HOME: "/home/test" };',
      'function local() { const tmpdir = () => "/x"; return tmpdir(); }',
      "const wrapped = (process.env).TMPDIR;",
      "const environment = process.env;",
      "const throughName = environment.HOME;",
      'const { env: variables } = process;',
      'const destructured = variables["USERPROFILE"];',
      'const own = { HOME: "/home/test" };',
      "const notTheEnvironment = own.HOME;",
      'const { "HOME": quoted } = process.env;',
      'const { ["TMPDIR"]: computed } = process.env;',
      'const key = "TEMP";',
      "const byConst = process.env[key];",
      "let assigned;",
      "({ USERPROFILE: assigned } = process.env);",
      "const lower = process.env.Home;",
      "const { ...everything } = process.env;",
      "const dynamic = (name: string) => process.env[name];",
      "function parameter({ HOME } = process.env) { return HOME; }",
      "const loop: any = loop.env;",
      "const throughLoop = loop.HOME;",
      "const build = process.env.CARGO_TARGET_DIR;",
      'const { CARGO_TARGET_DIR: cached } = process.env;',
      'process.env.CARGO_TARGET_DIR = "/build";',
    ].join("\n"),
    "tests/local-require.test.ts": [
      "export {};",
      'function require(name: string) { return { env: { HOME: name } }; }',
      'const notNodes = require("node:process").env.HOME;',
    ].join("\n"),
    "tests/imported.test.ts": [
      'import { env } from "node:process";',
      'import { env as e } from "process";',
      'import proc from "node:process";',
      "const a = env.HOME;",
      'const b = e["TMPDIR"];',
      "const c = proc.env.TEMP;",
      'const { TMP } = require("node:process").env;',
    ].join("\n"),
    "tests/support/hermetic.ts": 'import { tmpdir } from "node:os";\nexport const inherited = tmpdir() + (process.env.TMPDIR ?? "");\n',
  }, 23);
});

test("HT-4 finds a stdin write with no 'error' listener added before it on that child, a late, commented, cleanup-time, other child's or shadowed child's listener included, and not one with a listener around it or a bare end()", () => {
  plantedViolation(unguardedStdin, {
    "tests/stdin.test.ts": [
      'import { spawn } from "node:child_process";',
      'function bare() { const child = spawn("cat"); child.stdin.write("x"); child.stdin.end("y"); }',
      'function guarded() { const child = spawn("cat"); child.stdin.on("error", () => {}); child.stdin.write("x"); }',
      'function closed() { const child = spawn("cat"); child.stdin?.end(); }',
      'function late() { const child = spawn("cat"); child.stdin.write("x"); child.stdin.on("error", () => {}); }',
      'function commented() { const child = spawn("cat"); // child.stdin.on("error", () => {})\n child.stdin.write("x"); }',
      'function another() { const child = spawn("cat"); const other = spawn("cat"); other.stdin.on("error", () => {}); child.stdin.write("x"); }',
      'function cleanup(after: (fn: () => void) => void) { const child = spawn("cat"); after(() => child.stdin.on("error", () => {})); child.stdin.write("x"); }',
      'function nested() { const child = spawn("cat"); child.stdin.on("error", () => {}); child.on("spawn", () => child.stdin.write("x")); }',
      'function shadowed() { const child = spawn("cat"); child.stdin.on("error", () => {}); setImmediate(() => { const child = spawn("cat"); child.stdin.write("x"); }); }',
    ].join("\n"),
  }, 7);
});

test("HT-5 finds curl or wget a test starts on a URL outside this machine, and not one on loopback or a stand-in given a script", () => {
  plantedViolation(networkDownloads, {
    "tests/download.test.ts": [
      'import { execFile, execFileSync, spawn } from "node:child_process";',
      'import { promisify } from "node:util";',
      'await promisify(execFile)("curl", ["-fsSL", "-o", "out", `https://github.com/o/r/releases/download/v${1}/x`]);',
      'execFileSync("wget", ["-q", "https://example.com/x"]);',
      'spawn("curl", ["-fsS", "http://127.0.0.1:9/x"]);',
      'execFileSync("curl", ["--max-time", "5", "http://localhost:8080/health"]);',
      'execFileSync("curl", ["-g", "http://[::1]:8080/health"]);',
      'execFileSync("curl", ["-g", "http://[2001:db8::1]:8080/x"]);',
      'execFileSync("curl", ["http://localhost@evil.example/x"]);',
      'execFileSync("curl", ["http://localhost:80@evil.example/x"]);',
      'spawn("curl", [`http://127.0.0.1:${9}/x`]);',
      'spawn("curl", [`http://[::${1}]:8080/x`]);',
      'spawn("curl", [`http://127.0.0.${1}/x`]);',
      'execFileSync("git", ["clone", "https://github.com/o/r"]);',
      'const stage = { fake: (name: string, script: string) => [name, script] };',
      'stage.fake("curl", "#!/bin/sh\\necho https://pddkit.com/api");',
    ].join("\n"),
  }, 7);
});

test("HT-6 finds a module-level await after a test or suite registers, or one that waits again in a loop that registers one, through any import of node:test, and not one before the first, one read once before a loop, one inside a function, or another module's test, nor one before the module first names a function that registers one", () => {
  plantedViolation(awaitAfterTest, {
    "tests/after.test.ts": [
      'import { describe, test } from "node:test";',
      'const before = await Promise.resolve(1);',
      'test("first", () => {});',
      'const after = await Promise.resolve(2);',
      'test("second", async () => { await Promise.resolve(3); });',
      'describe.skip("group", () => {});',
      'for await (const item of [Promise.resolve(4)]) { void item; }',
      'async function later() { await Promise.resolve(5); }',
      'void later;',
    ].join("\n"),
    "tests/loop.test.ts": [
      'import { test as check } from "node:test";',
      'for (const name of ["a", "b"]) { await Promise.resolve(name); check(name, () => {}); }',
    ].join("\n"),
    "tests/for-await.test.ts": [
      'import test from "node:test";',
      'for await (const name of [Promise.resolve("a")]) test(name, () => {});',
    ].join("\n"),
    "tests/namespace.test.ts": [
      'import * as node from "node:test";',
      'for (const name of ["a", "b"]) { node.test.skip(name, () => {}); await Promise.resolve(name); }',
    ].join("\n"),
    "tests/once.test.ts": [
      'import { test } from "node:test";',
      'for (const name of await Promise.resolve(["a", "b"])) test(name, () => {});',
    ].join("\n"),
    "tests/own.test.ts": [
      'const test = (name: string) => name;',
      'test("not node:test");',
      'await Promise.resolve(6);',
    ].join("\n"),
    "tests/helper-early.test.ts": [
      'import { test } from "node:test";',
      'const early = () => { test("early", () => {}); };',
      'early();',
      'await Promise.resolve(7);',
    ].join("\n"),
    "tests/callback.test.ts": [
      'import { test } from "node:test";',
      '["a"].forEach(name => test(name, () => {}));',
      'await Promise.resolve(8);',
    ].join("\n"),
    "tests/helper-later.test.ts": [
      'import { test } from "node:test";',
      'function later() { test("later", () => {}); }',
      'await Promise.resolve(9);',
      'later();',
    ].join("\n"),
  }, 7);
});
