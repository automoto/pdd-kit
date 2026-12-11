import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join, relative, sep } from "node:path";
import { test } from "node:test";

import { Project, ts, type CompilerOptions } from "ts-morph";

import { repositoryRoot } from "./support/guard.ts";

/**
 * UL-1: no JavaScript module declares an import, a variable or a function it never reads. tsconfig.json's noUnusedLocals
 * holds the TypeScript to that, but the compiler reads no `.mjs` there. So this reads every `.mjs` file git tracks with
 * the same check of TypeScript's: the scripts, the models' replays, the backends' JavaScript, the test fixtures and the
 * trust gates generated from TypeScript. A generated file is fixed where it is generated from.
 */
const options: CompilerOptions = {
  allowJs: true, checkJs: true, noUnusedLocals: true, noEmit: true, skipLibCheck: true, types: [],
  target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext,
};

/** TypeScript's diagnostics for a declaration nothing reads: a name, a whole import, a type, a destructuring, a declaration list. */
const unusedCodes = new Set([6133, 6192, 6196, 6198, 6199]);

/** Each declaration nothing reads in `project`'s `.mjs` files, as `file:line: message`, the file relative to `root`. */
function unusedIn(project: Project, root: string): string[] {
  const program = project.getProgram().compilerObject;
  const found: string[] = [];
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.endsWith(".mjs")) continue;
    for (const diagnostic of program.getSemanticDiagnostics(file)) {
      if (!unusedCodes.has(diagnostic.code) || diagnostic.start === undefined) continue;
      const line = file.getLineAndCharacterOfPosition(diagnostic.start).line + 1;
      found.push(`${relative(root, file.fileName).split(sep).join("/")}:${line}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, " ")}`);
    }
  }
  return found.sort();
}

test("UL-1: no .mjs file git tracks declares an import, a variable or a function it never reads", () => {
  const files = execFileSync("git", ["ls-files", "-z", "--", "*.mjs"], { cwd: repositoryRoot, encoding: "utf8" }).split("\0").filter(Boolean);
  assert.ok(files.length > 0, "git tracks .mjs files");
  const project = new Project({ compilerOptions: options, skipAddingFilesFromTsConfig: true });
  for (const file of files) project.addSourceFileAtPath(join(repositoryRoot, file));
  assert.deepEqual(unusedIn(project, repositoryRoot), [], "remove each declaration nothing reads, in the TypeScript a generated file comes from");
});

test("UL-1 finds an import, a variable, a function and a destructured name nothing reads, and nothing that is read or exported", () => {
  const project = new Project({ compilerOptions: options, useInMemoryFileSystem: true });
  project.createSourceFile("/repo/unused.mjs", [
    'import { join, dirname } from "node:path";',
    "const left = 1;",
    "function helper() { return 2; }",
    "const { a, b } = { a: 3, b: 4 };",
    "export const kept = dirname(String(a));",
    "",
  ].join("\n"));
  project.createSourceFile("/repo/clean.mjs", 'import { join } from "node:path";\nconst used = join("a", "b");\nfunction twice(x) { return x * 2; }\nexport { used, twice };\n');
  assert.deepEqual(unusedIn(project, "/repo"), [
    "unused.mjs:1: 'join' is declared but its value is never read.",
    "unused.mjs:2: 'left' is declared but its value is never read.",
    "unused.mjs:3: 'helper' is declared but its value is never read.",
    "unused.mjs:4: 'b' is declared but its value is never read.",
  ]);
});
