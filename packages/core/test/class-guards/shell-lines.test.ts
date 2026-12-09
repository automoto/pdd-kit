import { test } from "node:test";

import { Node, type Project, type VariableDeclaration } from "ts-morph";

import { guardRule, hit, plantedViolation, testProject, type GuardRule, type Hit } from "./support/guard.ts";

/**
 * The shell-lines class: pdd-kit prints and runs shell lines, and a value that reaches one unquoted, or that a shell tool
 * reinterprets, becomes syntax. `sh` in shell-lines.ts builds a line with every value quoted by the proved `shQuote`
 * in shell-words.ts, which is the one quoter. These rules keep every line on that path.
 */

/** Whether `node` names the one quoter, `shQuote`, or `shellQuote` that calls it, through any local alias such as `const q = shellQuote`. */
function isQuoter(node: Node): boolean {
  if (!Node.isIdentifier(node)) return false;
  let symbol = node.getSymbol();
  if (symbol?.isAlias()) symbol = symbol.getAliasedSymbol();
  const declaration = symbol?.getDeclarations()[0];
  if (!declaration) return false;
  if (Node.isVariableDeclaration(declaration)) {
    const initializer = declaration.getInitializer();
    if (initializer && Node.isIdentifier(initializer) && initializer !== node && isQuoter(initializer)) return true;
  }
  const file = declaration.getSourceFile().getFilePath();
  const name = Node.isVariableDeclaration(declaration) || Node.isFunctionDeclaration(declaration) ? declaration.getName() : undefined;
  return (name === "shQuote" && file.endsWith("/shell-words.ts")) || (name === "shellQuote" && file.endsWith("/workflows/lib/processes.ts"));
}

/** Whether `node` is the `sh` template tag of shell-lines.ts. */
function isShTag(node: Node): boolean {
  if (!Node.isIdentifier(node)) return false;
  let symbol = node.getSymbol();
  if (symbol?.isAlias()) symbol = symbol.getAliasedSymbol();
  const declaration = symbol?.getDeclarations()[0];
  return !!declaration && Node.isFunctionDeclaration(declaration) && declaration.getName() === "sh" && declaration.getSourceFile().getFilePath().endsWith("/shell-lines.ts");
}

const linesName = /Lines$/;

/** Whether `declaration` gives an array: a generator's lines, as opposed to a message that happens to be called *Lines. */
function givesArray(declaration: Node): boolean {
  const type = Node.isFunctionDeclaration(declaration) ? declaration.getReturnType()
    : Node.isVariableDeclaration(declaration) ? (() => {
      const initializer = declaration.getInitializer();
      return initializer && (Node.isArrowFunction(initializer) || Node.isFunctionExpression(initializer)) ? initializer.getReturnType() : declaration.getType();
    })()
    : undefined;
  return !!type && (type.isArray() || /^readonly .*\[\]$|\[\]$/.test(type.getText()));
}

/**
 * The shell-line generators of `project`: each exported declaration named `…Lines` that gives an array, and each
 * `…Lines` declaration one of them names, such as a helper whose lines an exported generator spreads into its own.
 */
function generators(project: Project): Set<Node> {
  const found = new Set<Node>();
  const pending: Node[] = [];
  for (const file of project.getSourceFiles()) {
    for (const declaration of [...file.getFunctions(), ...file.getVariableDeclarations()]) {
      if (linesName.test(declaration.getName() ?? "") && declaration.isExported() && givesArray(declaration)) pending.push(declaration);
    }
  }
  while (pending.length) {
    const declaration = pending.pop()!;
    if (found.has(declaration)) continue;
    found.add(declaration);
    for (const name of declaration.getDescendants().filter(Node.isIdentifier)) {
      if (!linesName.test(name.getText())) continue;
      const named = name.getSymbol()?.getDeclarations()[0];
      if (named && named !== declaration && (Node.isFunctionDeclaration(named) || Node.isVariableDeclaration(named)) && givesArray(named)) pending.push(named);
    }
  }
  return found;
}

/** Whether `node` sits in one of the shell-line `generators`. */
function inGenerator(node: Node, inside: Set<Node>): boolean {
  for (let at = node.getParent(); at; at = at.getParent()) if (inside.has(at)) return true;
  return false;
}

/** Whether `node` names a shell: "sh", "/bin/sh", "bash" and the like, or a name such as `posixSh`. */
const isShell = (node: Node | undefined) =>
  !!node && (Node.isStringLiteral(node) && /(^|\/)(sh|bash|dash|zsh)$/.test(node.getLiteralValue()) || Node.isIdentifier(node) && /sh$/i.test(node.getText()));

/** The variable declaration `node` names, when it is an identifier bound by `const` or `let` in the code. */
function localVariable(node: Node): VariableDeclaration | undefined {
  const declaration = Node.isIdentifier(node) ? node.getSymbol()?.getDeclarations()[0] : undefined;
  return declaration && Node.isVariableDeclaration(declaration) && !declaration.getSourceFile().isDeclarationFile() ? declaration : undefined;
}

/**
 * The scripts of `project`'s argvs such as `[sh, "-c", script]`: each script expression, and, followed through the
 * variables it names, each variable's value and each line `push`ed or `unshift`ed into it, as in
 * `const lines = […]; lines.push(…); return [sh, "-c", lines.join("\n")]`.
 */
function shellScripts(project: Project): Set<Node> {
  const scripts = new Set<Node>();
  const variables = new Set<Node>();
  const follow = (expression: Node) => {
    if (scripts.has(expression)) return;
    scripts.add(expression);
    for (const name of [expression, ...expression.getDescendants()]) {
      const variable = localVariable(name);
      if (!variable || variables.has(variable)) continue;
      variables.add(variable);
      const value = variable.getInitializer();
      if (value) follow(value);
    }
  };
  for (const file of project.getSourceFiles()) {
    for (const argv of file.getDescendants().filter(Node.isArrayLiteralExpression)) {
      const elements = argv.getElements();
      const flag = elements.findIndex(element => Node.isStringLiteral(element) && element.getLiteralValue() === "-c");
      if (flag > 0 && elements[flag + 1] && isShell(elements[0])) follow(elements[flag + 1]!);
    }
  }
  for (const file of project.getSourceFiles()) {
    for (const call of file.getDescendants().filter(Node.isCallExpression)) {
      const callee = call.getExpression();
      if (!Node.isPropertyAccessExpression(callee) || !["push", "unshift"].includes(callee.getName())) continue;
      const variable = localVariable(callee.getExpression());
      if (variable && variables.has(variable)) for (const line of call.getArguments()) scripts.add(line);
    }
  }
  return scripts;
}

/** Whether `node` is one of `scripts` or sits in one. */
function inShellScript(node: Node, scripts: Set<Node>): boolean {
  for (let at: Node | undefined = node; at; at = at.getParent()) if (scripts.has(at)) return true;
  return false;
}

const collecting = new Set(["push", "unshift", "concat"]);

/**
 * Whether `node` is a value rather than a line: a variable's value (such as a path) that no sh -c script reads as its
 * lines, an argument of a call (a message
 * for `stop(…)`, a word for a quoter) except a call that collects lines, or a value interpolated into an `sh` template.
 */
function isValue(node: Node, scripts: Set<Node>): boolean {
  let at: Node = node;
  for (let parent = node.getParent(); parent && Node.isParenthesizedExpression(parent); parent = parent.getParent()) at = parent;
  const parent = at.getParent();
  if (!parent) return false;
  if (Node.isVariableDeclaration(parent) && parent.getInitializer() === at) return !scripts.has(at);
  if (Node.isCallExpression(parent) && parent.getArguments().includes(at as never)) {
    const callee = parent.getExpression();
    return !(Node.isPropertyAccessExpression(callee) && collecting.has(callee.getName()));
  }
  if (Node.isTemplateSpan(parent)) {
    const template = parent.getParent()?.getParent();
    return !!template && Node.isTaggedTemplateExpression(template) && isShTag(template.getTag());
  }
  return false;
}

/** Whether any expression interpolated or concatenated in `node` names a quoter: the line quotes its values by hand. */
const quotesByHand = (parts: readonly Node[]) => parts.some(part => isQuoter(part) || part.getDescendants().some(isQuoter));

/** The outermost `+` of a chain: `a + b + c` once, not also `a + b`. */
function plusChain(node: Node): Node[] | undefined {
  if (!Node.isBinaryExpression(node) || node.getOperatorToken().getText() !== "+") return undefined;
  const parent = node.getParent();
  if (parent && Node.isBinaryExpression(parent) && parent.getOperatorToken().getText() === "+") return undefined;
  const operands: Node[] = [];
  const collect = (at: Node) => {
    if (Node.isBinaryExpression(at) && at.getOperatorToken().getText() === "+") { collect(at.getLeft()); collect(at.getRight()); } else operands.push(at);
  };
  collect(node);
  return operands.some(operand => Node.isStringLiteral(operand) || Node.isTemplateExpression(operand) || Node.isNoSubstitutionTemplateLiteral(operand)) ? operands : undefined;
}

/** SL-1: every shell line with a value in it is built by `sh`. */
const builtWithSh: GuardRule = {
  id: "SL-1",
  why: "a shell line that interpolates or concatenates a value is built by the sh template, which quotes every value with the proved shQuote",
  fix: "write the line as sh`…${value}…` (packages/core/src/shell-lines.ts, or src/shell-lines.ts), with sh.raw for literal syntax, sh.path for a path operand and sh.arg for a flag",
  find: project => {
    const inside = generators(project);
    const scripts = shellScripts(project);
    return project.getSourceFiles().flatMap(file => {
    if (file.getFilePath().endsWith("/shell-lines.ts") || file.getFilePath().endsWith("/shell-words.ts")) return [];
    const hits: Hit[] = [];
    file.forEachDescendant(node => {
      let parts: Node[] | undefined;
      if (Node.isTemplateExpression(node)) {
        const parent = node.getParent();
        if (parent && Node.isTaggedTemplateExpression(parent) && isShTag(parent.getTag())) return;
        parts = node.getTemplateSpans().map(span => span.getExpression());
      } else parts = plusChain(node);
      if (!parts) return;
      if (quotesByHand(parts)) hits.push(hit(node, "quotes a value by hand"));
      else if ((inGenerator(node, inside) || inShellScript(node, scripts)) && !isValue(node, scripts)) hits.push(hit(node, "a shell line with a value in it"));
    });
    return hits;
    });
  },
};

/** The sh sequence that ends single quotes, writes a quote and starts them again: a quoter's mark. */
const quoteEscape = "'\\''";

/** SL-2: `shQuote` is the one sh quoter, and `shellQuote` only calls it. */
const oneQuoter: GuardRule = {
  id: "SL-2",
  why: "shQuote, proved to be read back by a shell as exactly its text, is the one sh quoter; no other code quotes a value for sh by hand",
  fix: "quote through sh`…` or shQuote instead of replacing ' with '\\'' yourself",
  find: project => project.getSourceFiles().flatMap(file => {
    if (file.getFilePath().endsWith("/shell-words.ts")) return [];
    return file.getDescendants().filter(node => {
      if (!Node.isCallExpression(node)) return false;
      const callee = node.getExpression();
      if (!Node.isPropertyAccessExpression(callee) || !["replace", "replaceAll"].includes(callee.getName())) return false;
      const replacement = node.getArguments()[1];
      return !!replacement && [replacement, ...replacement.getDescendants()].some(part =>
        (Node.isStringLiteral(part) || Node.isNoSubstitutionTemplateLiteral(part) || Node.isTemplateHead(part) || Node.isTemplateMiddle(part) || Node.isTemplateTail(part)) && part.getLiteralText().includes(quoteEscape));
    }).map(node => hit(node, "quotes for sh by hand"));
  }),
};

/**
 * Shell that reinterprets a value: `awk -v` reads escapes in it, `echo -e` and a `printf` whose format isn't a quoted
 * literal read escapes and `%`, and `eval` runs it as code.
 */
const reinterpreting: readonly [RegExp, string][] = [
  [/\bawk\b[^\n;&|]*\s-v\b/, "awk -v reads backslash escapes in the value"],
  [/\becho\s+-[a-zA-Z]*e/, "echo -e reads backslash escapes"],
  [/(?:^|[\s;&|({])eval\s/, "eval runs text as shell code"],
  [/\bprintf\s+(?!'[^']*'|"[^"$`]*"|[\w%.\\-]+(?:[\s;)|&]|$))/, "printf's format isn't a literal, so a value could be read as a format"],
];

/** SL-3: no shell text passes a value to a tool that reinterprets it. */
const noReinterpreting: GuardRule = {
  id: "SL-3",
  why: "no generated shell line passes a value to awk -v, echo -e, eval, or printf as its format, which read the value as escapes, a format or code",
  fix: "pass the value as data: awk reads ENVIRON[\"NAME\"] or a file, printf '%s' prints it, and nothing needs eval",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendants().flatMap(node => {
    if (!(Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node) || Node.isTemplateHead(node) || Node.isTemplateMiddle(node) || Node.isTemplateTail(node))) return [];
    const text = node.getLiteralText();
    return reinterpreting.filter(([pattern]) => pattern.test(text)).map(([, why]) => hit(node, why));
  })),
};

const bashProgram = /(^|[\\/])bash(\.exe)?$/i;
const literal = (node: Node | undefined): string | undefined =>
  node && (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) ? node.getLiteralValue() : undefined;

/**
 * Whether `args`, a bash's arguments, turn its startup files off: its first two are --norc and --noprofile, in either
 * order, as the program launcher requires. A later one could be an option's value or come after the script.
 */
function startupFilesOff(args: readonly Node[]): boolean {
  const firstTwo = args.slice(0, 2).map(literal);
  return firstTwo.includes("--norc") && firstTwo.includes("--noprofile");
}

/**
 * SL-4: bash never reads ~/.bashrc or a login profile. A bash that runs a command (-c) with a socket on stdin, as a
 * Node child's default stdio is, or under SSH, reads ~/.bashrc as if a remote shell started it, and a person's .bashrc
 * can change PATH or define functions for every line pdd-kit runs. A bash started as sh, and dash, never do. --norc and
 * --noprofile don't stop BASH_ENV, which a non-interactive bash reads too: what starts a program clears it from the
 * environment instead (the test shell helper here, the program launcher in shipped code).
 */
const bashStartupOff: GuardRule = {
  id: "SL-4",
  why: "a bash pdd-kit or its tests start reads no ~/.bashrc or profile: its first two arguments are --norc and --noprofile",
  fix: "run the line with sh (posixSh), or start bash as [\"bash\", \"--norc\", \"--noprofile\", …], those two first",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendants().flatMap(node => {
    // A call with bash as its program and its arguments after it, as spawn, execFile and a test's run helper take; not
    // an agent's tool call such as call("bash", { command }).
    if (Node.isCallExpression(node)) {
      const [program, args] = node.getArguments();
      if (!bashProgram.test(literal(program) ?? "") || !args || Node.isObjectLiteralExpression(args)) return [];
      return Node.isArrayLiteralExpression(args) && startupFilesOff(args.getElements()) ? [] : [hit(node, "starts bash able to read ~/.bashrc")];
    }
    // An argv: bash followed by an option, not a list of names such as ["bash", "shell"].
    if (Node.isArrayLiteralExpression(node)) {
      const [program, ...args] = node.getElements();
      if (!bashProgram.test(literal(program) ?? "") || !literal(args[0])?.startsWith("-")) return [];
      return startupFilesOff(args) ? [] : [hit(node, "a bash argv able to read ~/.bashrc")];
    }
    return [];
  })),
};

const allowlist = new URL("./shell-lines.allow.json", import.meta.url);
for (const rule of [builtWithSh, oneQuoter, noReinterpreting, bashStartupOff]) guardRule(rule, allowlist);
// The tests have their own allowlist: one rule run over two sets of files can't share one, since each run would find the other's entries stale.
guardRule(bashStartupOff, new URL("./shell-lines.tests.allow.json", import.meta.url), testProject);

const quoter = {
  "src/shell-words.ts": "export function shQuote(text: string): string { return \"'\" + text + \"'\"; }\n",
  "src/workflows/lib/processes.ts": 'import { shQuote } from "../../shell-words.ts";\nexport const shellQuote = (word: string) => shQuote(word);\n',
  "src/shell-lines.ts": "export function sh(strings: TemplateStringsArray, ...values: unknown[]): string { return strings.join(\"\"); }\n",
};

test("SL-1 finds a line that quotes by hand or interpolates in a *Lines generator or an sh -c script, its variables followed, and leaves sh templates, messages and paths alone", () => {
  plantedViolation(builtWithSh, {
    ...quoter,
    "src/backends/a.ts": [
      'import { shellQuote } from "../workflows/lib/processes.ts";',
      'import { sh } from "../shell-lines.ts";',
      "const q = shellQuote;",
      "export const listed = (files: string[]) => `ls ${files.map(shellQuote).join(\" \")}`;",
      "export const aliased = (file: string) => `cat ${q(file)}`;",
      "export const joined = (file: string) => \"cat \" + shellQuote(file);",
      "export function installLines(dir: string): string[] {",
      "  const stop = (why: string) => sh`echo ${why}; exit 1`;",
      "  const target = `${dir}/out`;",
      "  const lines = [`mkdir -p ${target}`, String(stop(`no ${dir}`))];",
      "  lines.push(`cd ${dir}`);",
      "  return lines;",
      "}",
      "export const run = (dir: string) => ({ argv: [\"/bin/sh\", \"-c\", [`cd ${dir}`, \"make\"].join(\"\\n\")] });",
      "export const fine = (dir: string) => sh`cd ${dir} && ${sh`make ${`target-${dir}`}`}`;",
      "export const message = (dir: string) => `pdd-kit couldn't read ${dir}`;",
      "export const viaVariable = (dir: string) => { const script = `cd ${dir}`; return [\"/bin/sh\", \"-c\", script]; };",
      "export const viaLines = (dir: string) => { const lines = [`cd ${dir}`]; lines.push(`ls ${dir}`); return [\"sh\", \"-c\", lines.join(\"\\n\")]; };",
      "export const notAScript = (dir: string) => { const path = `${dir}/out`; return [\"ls\", path]; };",
    ].join("\n"),
  }, 9);
});

test("SL-2 finds sh quoting written by hand outside shell-words.ts", () => {
  plantedViolation(oneQuoter, {
    ...quoter,
    "src/a.ts": "export const quote = (word: string) => `'${word.replace(/'/g, \"'\\\\''\")}'`;\nexport const other = (word: string) => \"'\" + word.replaceAll(\"'\", `'\\\\''`) + \"'\";\n",
    "src/b.ts": "export const fine = (word: string) => JSON.stringify(word);\n",
  }, 2);
});

test("SL-3 finds awk -v, echo -e, eval, and printf with a format that isn't a quoted literal", () => {
  plantedViolation(noReinterpreting, {
    "src/a.ts": [
      "export const a = (tag: string) => `awk -v tag=${tag} '{ print tag }' file`;",
      "export const b = \"echo -e \\\"$x\\\"\";",
      "export const c = \"eval \\\"$command\\\"\";",
      "export const d = (format: string) => `printf ${format} x`;",
      "export const e = 'printf \"$x\"';",
      "export const fine = [\"printf '%s\\\\n' \\\"$x\\\"\", 'printf \"%s\" \"$x\"', \"awk 'BEGIN { print ENVIRON[\\\"TAG\\\"] }'\", \"a message that says evaluate\"];",
    ].join("\n"),
  }, 5);
});

test("SL-4 finds a bash started as a call's program or an argv whose first two arguments aren't --norc and --noprofile, and leaves sh, a bash with them, lists that aren't an argv and an agent's bash tool call alone", () => {
  plantedViolation(bashStartupOff, {
    "src/a.ts": [
      'import { spawnSync } from "node:child_process";',
      'import { existsSync } from "node:fs";',
      'spawnSync("bash", ["-c", "echo"]);',
      'spawnSync("/bin/bash", ["-c", "echo", "--norc", "--noprofile"]);',
      'spawnSync("bash", ["-e", "--norc", "--noprofile", "-c", "echo"]);',
      'spawnSync("bash", ["-o", "--norc", "--noprofile", "-c", "echo"]);',
      'export const argv = ["/usr/bin/bash", "-c", "echo"];',
      'export const shells = [["/bin/bash", "--norc"], ["C:/Git/bin/BASH.EXE", "-c", "x"]];',
      'spawnSync("bash", ["--norc", "--noprofile", "-c", "echo"]);',
      'export const fine = [["/bin/bash", "--noprofile", "--norc", "-c", "x"], ["/bin/sh", "-c", "x"], ["sh"]];',
      'spawnSync("/bin/sh", ["-c", "echo"]);',
      'export const notArgv = [existsSync("/bin/bash"), ["bash", "shell"], ["/bin/bash", "a script"], ["bash"], call("bash", { command: "ls" })];',
      'function call(tool: string, input: object) { return [tool, input]; }',
    ].join("\n"),
  }, 7);
});
