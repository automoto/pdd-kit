import { test } from "node:test";

import { Node, type Project, type SourceFile } from "ts-morph";

import { guardRule, hit, plantedViolation, type GuardRule, type Hit } from "./support/guard.ts";

// The class: a LemmaScript proof that Node contradicts, since lsc translated the TypeScript to Lean that computes
// something else. The faithful subset (backends/lemmascript/faithful.mjs and faithful-subset.json) is the one door: a
// unit is LemmaScript's only when every node of its files is in the subset. These rules keep every way to admit a unit
// going through that door, and the door self-contained.

const lemmascript = "backends/lemmascript/";

/** The source file whose path ends with `suffix`, if the project holds it. */
const fileEnding = (project: Project, suffix: string): SourceFile | undefined => project.getSourceFiles().find(file => file.getFilePath().endsWith(suffix));

/** The functions that admit a LemmaScript unit or vouch for one, each by its file and how to find it there. */
const admitters: { file: string; name: string; find: (file: SourceFile) => Node | undefined }[] = [
  { file: `${lemmascript}support.ts`, name: "lemmascriptSupports", find: file => file.getFunction("lemmascriptSupports") },
  // report reads each file of a unit in reportFile, where the tool has one.
  { file: `${lemmascript}tools.ts`, name: "report", find: file => file.getFunction("reportFile") ?? file.getVariableDeclaration("report") },
  { file: `${lemmascript}trust.ts`, name: "lemmascriptTrust", find: file => file.getFunction("lemmascriptTrust") },
];

/** LF-1: supports(), report and the trust gate each run the faithful-subset check. */
const everyDoorChecks: GuardRule = {
  id: "LF-1",
  why: "every way pdd-kit admits or vouches for a LemmaScript unit (supports(), report, the trust gate) runs the faithful-subset check, so none can take a unit whose TypeScript lsc mistranslates",
  fix: "call faithfulProblemsIn and faithfulClauseProblemsIn (backends/lemmascript/faithful.ts) on each of the unit's files, and refuse on any problem they return",
  find: project => {
    const found: Hit[] = [];
    for (const admitter of admitters) {
      const file = fileEnding(project, admitter.file);
      const at = file && admitter.find(file);
      if (!at) continue;
      // The hit is the name, so it sits in the function it names.
      const name = (Node.isFunctionDeclaration(at) || Node.isVariableDeclaration(at)) ? at.getNameNode() : at;
      for (const check of ["faithfulProblemsIn", "faithfulClauseProblemsIn"]) {
        const calls = at.getDescendants().some(node => Node.isCallExpression(node) && node.getExpression().getText() === check);
        if (!calls && name) found.push(hit(name, `${admitter.name} never calls ${check}`));
      }
    }
    return found;
  },
};

/**
 * LF-2: the subset is decided in one place, by code that imports only typescript-library.mjs, the one test of what
 * TypeScript's own library is, which imports nothing itself.
 */
const oneDoor: GuardRule = {
  id: "LF-2",
  why: "the faithful subset is decided in one place: faithful.mjs, which imports only typescript-library.mjs, which imports nothing, run only through faithful.ts",
  fix: "call faithfulProblemsIn from faithful.ts instead of faithful.mjs's faithfulProblems, and keep faithful.mjs's only import typescript-library.mjs, and typescript-library.mjs free of imports",
  find: project => {
    const found: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      const path = file.getFilePath();
      const closed = path.endsWith(`${lemmascript}faithful.mjs`) || path.endsWith(`${lemmascript}typescript-library.mjs`);
      if (closed) {
        const name = path.slice(path.lastIndexOf("/") + 1);
        for (const declaration of file.getImportDeclarations()) {
          if (name === "faithful.mjs" && declaration.getModuleSpecifierValue() === "./typescript-library.mjs") continue;
          found.push(hit(declaration, `${name} imports a module`));
        }
        for (const call of file.getDescendants().filter(node => Node.isCallExpression(node) && ["require", "import"].includes(node.getExpression().getText()))) found.push(hit(call, `${name} loads a module`));
        continue;
      }
      if (path.endsWith(`${lemmascript}faithful.ts`)) continue;
      for (const declaration of file.getImportDeclarations()) {
        if (/(?:^|\/)faithful\.mjs$/.test(declaration.getModuleSpecifierValue()) && !declaration.isTypeOnly()) found.push(hit(declaration, "imports faithful.mjs, not faithful.ts"));
      }
    }
    return found;
  },
};

guardRule(everyDoorChecks, new URL("./lsc-fidelity.allow.json", import.meta.url));
guardRule(oneDoor, new URL("./lsc-fidelity.allow.json", import.meta.url));

test("LF-1 finds a door to LemmaScript that doesn't run the faithful-subset check", () => {
  plantedViolation(everyDoorChecks, {
    "packages/core/src/backends/lemmascript/support.ts": "export async function lemmascriptSupports(): Promise<boolean> {\n  return true;\n}\n",
    "packages/core/src/backends/lemmascript/tools.ts": "import { faithfulClauseProblemsIn, faithfulProblemsIn } from \"./faithful.ts\";\nexport const report = { run: async (file: string) => faithfulProblemsIn(file).length === 0 && (await faithfulClauseProblemsIn(file)).length === 0 };\n",
    "packages/core/src/backends/lemmascript/trust.ts": "export async function lemmascriptTrust(): Promise<boolean> {\n  return true;\n}\n",
    "packages/core/src/backends/lemmascript/faithful.ts": "export function faithfulProblemsIn(file: string): string[] {\n  return [file];\n}\nexport async function faithfulClauseProblemsIn(file: string): Promise<string[]> {\n  return [file];\n}\n",
  }, 4);
});

test("LF-2 finds faithful.mjs imported around faithful.ts, an import in faithful.mjs but typescript-library.mjs, and an import or require in typescript-library.mjs", () => {
  plantedViolation(oneDoor, {
    "packages/core/src/backends/lemmascript/faithful.mjs": "import { readFileSync } from \"node:fs\";\nimport { declaredInTypeScriptLibrary } from \"./typescript-library.mjs\";\nexport function faithfulProblems() {\n  return readFileSync(\"x\") && declaredInTypeScriptLibrary;\n}\n",
    "packages/core/src/backends/lemmascript/typescript-library.mjs": "import { sep } from \"node:path\";\nconst { posix } = require(\"node:path\");\nexport const declaredInTypeScriptLibrary = () => sep + posix.sep;\n",
    "packages/core/src/backends/lemmascript/faithful.ts": "import { faithfulProblems } from \"./faithful.mjs\";\nexport const faithfulProblemsIn = () => faithfulProblems();\n",
    "packages/core/src/backends/lemmascript/support.ts": "import { faithfulProblems } from \"./faithful.mjs\";\nexport const admits = () => faithfulProblems();\n",
    "packages/core/src/backends/lemmascript/types.ts": "import type { FaithfulProblem } from \"./faithful.mjs\";\nexport type Problem = FaithfulProblem;\n",
  }, 4);
});
