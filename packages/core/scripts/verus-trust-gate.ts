import { execFile } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { ts } from "ts-morph";

import { verusGateBody } from "../src/backends/trust-kit/file.ts";
import { refuseRedeclared } from "./gate-scopes.ts";
import { pathFrom } from "../src/workflows/lib/repository-paths.ts";
import { printedPath } from "../src/workflows/lib/printed-path.ts";

/**
 * Writes src/backends/verus/trust-gate-body.mjs, the Verus part of the trust-gate.mjs a project commits, from the code
 * `pdd-kit tool verus trust` runs: TypeScript's own compiler emits account.ts and the modules it imports as JavaScript,
 * and this joins them, in the order they import each other, into one module that keeps each in a scope of its own.
 *
 *   node scripts/verus-trust-gate.ts   after a change to src/backends/verus/{account,vir,vir-rules,trust-list-rules,trust,ascii,ascii-rules,rusttext,rust-text-rules,derive-rules,derives,justify,expand,system,platform-rules}.ts,
 *   src/backends/unzip-rules.ts or src/readers/verus-run.ts
 */

const repository = fileURLToPath(new URL("..", import.meta.url));
/** The modules in the order each one's imports come before it, each by its path from src/backends/verus. */
export const verusGateModules = ["../../workflows/lib/printed-path", "../../shell-words", "platform-rules", "system", "../unzip-rules", "rust-text-rules", "rusttext", "derive-rules", "derives", "ascii-rules", "ascii", "vir-rules", "vir", "trust-list-rules", "trust", "attribute-rules", "justify", "expand-rules", "expand", "../../readers/verus-run", "../../trust/ledger-record-rules", "../../trust/ledger-rules", "../../trust/ledger", "../../mcp/protocol-rules", "../../path-rules", "../../workflows/lib/repository-paths", "../link-walk", "../tools-home", "../windows-folder", "../../readers/windows-acl", "../../readers/macos-acl", "account-run-rules", "account-folder-rules", "account"];

/** The name the gate gives a module's scope, from its path from src/backends/verus. */
const moduleVariable = (name: string) => `module_${posix.normalize(posix.join("backends/verus", name)).replace(/[^A-Za-z0-9]/g, "_")}`;
/** The name the gate gives a Node module, imported once as a namespace. */
const nodeVariable = (module: string) => `node_${module.slice("node:".length).replace(/[^A-Za-z0-9]/g, "_")}`;

/**
 * One module from the JavaScript the compiler emitted, keyed by its path from src/backends/verus, such as `account.js`
 * or `../../shell-words.js`: it stops unless the files are exactly `<module>.js` for each of `modules`, so a module one of
 * them starts to import can't be left out, and reads `\r\n` as `\n`, as a compiler on Windows writes it.
 *
 * Each module keeps a scope of its own, as it was compiled: its code runs in a function whose result holds its exports,
 * a Node module it imports is imported once as a namespace and read from there, and an import of another module reads
 * that module's result, which must come first. So no module's name can reach another's, and the last module's result,
 * `verusGateModule`, which the file exports, is what the gate calls. Each module is read with TypeScript's parser; an
 * import or export the join can't carry exactly, or a name of the gate's own (`module_…`, `node_…`), stops it, and so
 * does a name one scope of the result declares twice (`refuseRedeclared`).
 */
export function joinEmitted(emitted: ReadonlyMap<string, string>, modules: readonly string[] = verusGateModules): string {
  const expected = modules.map(name => `${name}.js`);
  const extra = [...emitted.keys()].filter(name => !expected.includes(name));
  const missing = expected.filter(name => !emitted.has(name));
  if (extra.length || missing.length) throw new Error(`the compiler emitted ${[...emitted.keys()].sort().join(", ")}, and the Verus gate is made of ${expected.join(", ")}${extra.length ? `: add ${extra.join(", ")} to verusGateModules in the order of its imports` : ""}${missing.length ? `: ${missing.join(", ")} wasn't emitted` : ""}`);
  const nodeModules = new Set<string>();
  const exportsOf = new Map<string, string[]>();
  const bodies: string[] = [];
  // Each module's scope and each Node namespace gets a name of its own: two paths such as a_b.js and a/b.js would map to
  // one name, so the second stops the join.
  const scopeOf = new Map<string, string>();
  for (const name of [...modules.map(moduleVariable), ...[...new Set([...emitted.values()].flatMap(text => [...text.matchAll(/from "(node:[a-z_/]+)"/g)].map(found => found[1]!)))].map(nodeVariable)]) {
    if (scopeOf.has(name)) throw new Error(`two of the gate's modules would share the name ${name}: rename one`);
    scopeOf.set(name, name);
  }
  for (const name of modules) {
    const file = `${name}.js`;
    const source = ts.createSourceFile(file, emitted.get(file)!.replace(/\r\n/g, "\n"), ts.ScriptTarget.ES2022, true, ts.ScriptKind.JS);
    const refuse = (node: ts.Node, why: string): never => {
      throw new Error(`${printedPath(file)} ${why}, which trust-gate.mjs can't carry: ${node.getText().split("\n")[0]}`);
    };
    const own = (node: ts.Node): void => {
      if (ts.isIdentifier(node) && /^(module|node)_|^verusGateModule$/.test(node.text)) refuse(node, `names ${node.text}, which is one of the gate's own names`);
      ts.forEachChild(node, own);
    };
    own(source);
    // The module's code runs in a synchronous function: an await outside any function of its own can't run there.
    const topAwait = (node: ts.Node): void => {
      if (ts.isFunctionLike(node) || ts.isClassStaticBlockDeclaration(node)) return;
      if (ts.isAwaitExpression(node) || (ts.isForOfStatement(node) && node.awaitModifier)) refuse(node, "awaits at its top level");
      ts.forEachChild(node, topAwait);
    };
    topAwait(source);
    const exported: string[] = [];
    const bind = (binding: ts.BindingName): void => {
      if (ts.isIdentifier(binding)) exported.push(binding.text);
      else for (const element of binding.elements) if (!ts.isOmittedExpression(element)) bind(element.name);
    };
    const edits: [number, number, string][] = [];
    const hoisted: string[] = [];
    const lineEnd = (statement: ts.Node) => source.text[statement.getEnd()] === "\n" ? statement.getEnd() + 1 : statement.getEnd();
    for (const statement of source.statements) {
      if (ts.isImportDeclaration(statement)) {
        const from = (statement.moduleSpecifier as ts.StringLiteral).text;
        const named = statement.importClause?.namedBindings;
        if (!statement.importClause || statement.importClause.name || !named || !ts.isNamedImports(named)) {
          throw new Error(`${printedPath(file)} imports something trust-gate.mjs can't carry: ${statement.getText()} (only imports by name)`);
        }
        const bindings = named.elements.map(element => element.propertyName ? `${element.propertyName.text}: ${element.name.text}` : element.name.text).join(", ");
        let target: string;
        if (/^node:[a-z_/]+$/.test(from)) {
          nodeModules.add(from);
          target = nodeVariable(from);
        } else {
          const supplier = /^\.\.?\//.test(from) ? posix.normalize(posix.join(posix.dirname(file), from)) : undefined;
          if (supplier === undefined || !expected.includes(supplier)) throw new Error(`${printedPath(file)} imports something trust-gate.mjs can't carry: ${statement.getText()} (not a Node module or another of the gate's modules)`);
          if (expected.indexOf(supplier) > expected.indexOf(file)) throw new Error(`${printedPath(file)} imports something trust-gate.mjs can't carry: ${statement.getText()} (${supplier} comes after it in verusGateModules, so its exports wouldn't be there yet)`);
          const missing = named.elements.map(element => (element.propertyName ?? element.name).text).filter(binding => !exportsOf.get(supplier)!.includes(binding));
          if (missing.length) throw new Error(`${printedPath(file)} imports something trust-gate.mjs can't carry: ${statement.getText()} (${supplier} exports no ${missing.join(", ")})`);
          target = moduleVariable(supplier.replace(/\.js$/, ""));
        }
        // An ES module's imports are bound before any of its code runs, wherever the import is written, so the gate binds
        // them first.
        hoisted.push(`const { ${bindings} } = ${target};`);
        edits.push([statement.getStart(), lineEnd(statement), ""]);
      } else if (ts.isExportDeclaration(statement) || ts.isExportAssignment(statement)) refuse(statement, "exports by a list, a default or a re-export");
      else if (ts.canHaveModifiers(statement)) {
        const modifiers = ts.getModifiers(statement) ?? [];
        const exportKeyword = modifiers.find(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword);
        if (!exportKeyword) continue;
        if (modifiers.some(modifier => modifier.kind === ts.SyntaxKind.DefaultKeyword)) refuse(statement, "exports a default");
        // An ES module's export is a live binding, while the gate hands over each export's value once. So an export must
        // never change: a const, a function or a class that nothing assigns again.
        if (ts.isVariableStatement(statement) && !(statement.declarationList.flags & ts.NodeFlags.Const)) refuse(statement, "exports a binding it can change");
        if (ts.isVariableStatement(statement)) for (const declaration of statement.declarationList.declarations) bind(declaration.name);
        else if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.name) exported.push(statement.name.text);
        else refuse(statement, "exports a declaration the join can't name");
        edits.push([exportKeyword.getStart(), exportKeyword.getEnd() + /^ */.exec(source.text.slice(exportKeyword.getEnd()))![0].length, ""]);
      }
    }
    /** The names a write sets: the target of an assignment, ++ or --, or a for-of or for-in, destructuring included. */
    const written = (target: ts.Node): ts.Identifier[] => {
      if (ts.isIdentifier(target)) return [target];
      if (ts.isParenthesizedExpression(target) || ts.isSpreadElement(target) || ts.isSpreadAssignment(target)) return written(target.expression);
      if (ts.isBinaryExpression(target) && target.operatorToken.kind === ts.SyntaxKind.EqualsToken) return written(target.left);
      if (ts.isArrayLiteralExpression(target)) return target.elements.flatMap(written);
      if (ts.isObjectLiteralExpression(target)) {
        return target.properties.flatMap(property => ts.isShorthandPropertyAssignment(property) ? [property.name]
          : ts.isPropertyAssignment(property) || ts.isSpreadAssignment(property) ? written(ts.isPropertyAssignment(property) ? property.initializer : property) : []);
      }
      return [];
    };
    const assigned = (node: ts.Node): void => {
      const targets = ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment ? written(node.left)
        : (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) && (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken) ? written(node.operand)
          : (ts.isForOfStatement(node) || ts.isForInStatement(node)) && !ts.isVariableDeclarationList(node.initializer) ? written(node.initializer)
            : [];
      for (const target of targets) if (exported.includes(target.text)) refuse(node, `assigns ${target.text} again, an export the gate hands over once`);
      ts.forEachChild(node, assigned);
    };
    assigned(source);
    let text = source.text;
    for (const [start, end, insert] of edits.sort((a, b) => b[0] - a[0])) text = text.slice(0, start) + insert + text.slice(end);
    text = [...hoisted, text.trim()].join("\n");
    exportsOf.set(file, exported);
    bodies.push(`// ${posix.basename(name)}.ts\nconst ${moduleVariable(name)} = (() => {\n${text.trim()}\nreturn { ${exported.join(", ")} };\n})();\n`);
  }
  const last = modules[modules.length - 1]!;
  const head = [...nodeModules].sort().map(module => `import * as ${nodeVariable(module)} from "${module}";`).join("\n");
  const joined = `${head}\n\n${bodies.join("\n")}\nconst verusGateModule = ${moduleVariable(last)};\nexport { verusGateModule };\n`;
  refuseRedeclared(joined);
  return joined;
}

/** The Verus body of trust-gate.mjs, as the compiler emits it from the sources today. */
export async function emittedVerusGateBody(): Promise<string> {
  const out = await mkdtemp(join(tmpdir(), "pdd-kit-verus-gate-"));
  try {
    await promisify(execFile)(process.execPath, [join(dirname(createRequire(import.meta.url).resolve("typescript/package.json")), "bin", "tsc"),
      "--ignoreConfig", "--noEmit", "false", "--outDir", out, "--module", "nodenext", "--target", "es2022", "--types", "node", "--newLine", "lf",
      "--allowImportingTsExtensions", "--rewriteRelativeImportExtensions", "--verbatimModuleSyntax", "--strict", "--noUncheckedIndexedAccess", "--skipLibCheck",
      "--rootDir", join(repository, "src"), join(repository, "src/backends/verus/account.ts"),
    ], { cwd: repository });
    // With src/ as the root, a module outside src/backends/verus, such as src/shell-words.ts, is emitted in its own
    // folder, so each file is keyed by its path from the Verus modules' folder.
    const files = (await readdir(out, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
    const key = (file: string) => posix.relative("backends/verus", pathFrom(out, file));
    return joinEmitted(new Map(await Promise.all(files.map(async file => [key(file), await readFile(file, "utf8")] as const))));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(verusGateBody, await emittedVerusGateBody());
  console.log(`Wrote ${printedPath(fileURLToPath(verusGateBody))}.`);
}
