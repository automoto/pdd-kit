import { test } from "node:test";

import { Node, SyntaxKind, type SourceFile } from "ts-morph";

import { callsTo, guardRule, hit, plantedViolation, testProject, type GuardRule, type Hit } from "./support/guard.ts";

/**
 * The hermetic-tests class: a test waits for what it expects by the event or state that shows it happened, never for a
 * set time, so a slow machine makes it slower, never wrong. tests/support/eventually.ts is the one place that pauses.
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

const allowlist = new URL("./hermetic-tests.allow.json", import.meta.url);
for (const rule of [sleepWaits, elapsedAsserted, unguardedStdin]) guardRule(rule, allowlist, testProject);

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
