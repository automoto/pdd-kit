import { test } from "node:test";

import { Node } from "ts-morph";

import { guardRule, hit, plantedViolation, sourceProject, testProject, type GuardRule } from "./support/guard.ts";

/** The compiler's own ways of asking a file whether it is the library: the file's own directive decides both. */
const selfDescribed = new Set(["isSourceFileDefaultLibrary", "hasNoDefaultLib"]);

/**
 * TL-1: whether a declaration is TypeScript's own library is decided only by where its file is, through
 * src/backends/lemmascript/typescript-library.mjs. `program.isSourceFileDefaultLibrary` holds for a project's own
 * declaration file that says `/// <reference no-default-lib="true"/>`, which sets `hasNoDefaultLib`, so a check that asks
 * either one takes the project's word for what the library declares. It reads the shipped code and the class guards,
 * which are checks too.
 */
const typescriptLibrary: GuardRule = {
  id: "TL-1",
  why: "a check of lsc's TypeScript takes a declaration for TypeScript's own library only by where its file is: a project's own declaration file can say it is the library",
  fix: "ask isTypeScriptLibrary or declaredInTypeScriptLibrary from src/backends/lemmascript/typescript-library.mjs, never isSourceFileDefaultLibrary or hasNoDefaultLib",
  find: project => project.getSourceFiles().filter(file => !/\/test\//.test(file.getFilePath()) || /\/test\/class-guards\//.test(file.getFilePath())).flatMap(file => file.getDescendants().filter(node =>
    (Node.isPropertyAccessExpression(node) && selfDescribed.has(node.getName()))
    || (Node.isElementAccessExpression(node) && Node.isStringLiteral(node.getArgumentExpression()) && selfDescribed.has(node.getArgumentExpressionOrThrow().getText().slice(1, -1)))
    || (Node.isBindingElement(node) && selfDescribed.has((node.getPropertyNameNode() ?? node.getNameNode()).getText())),
  ).map(node => hit(node))),
};

guardRule(typescriptLibrary, new URL("./typescript-library.allow.json", import.meta.url), [sourceProject, testProject]);

test("TL-1 finds the compiler's self-described library test read, called, by a string key or destructured, in shipped code and in a class guard, and nothing that only shares a word", () => {
  plantedViolation(typescriptLibrary, {
    "src/called.mjs": "export const library = (program, file) => program.isSourceFileDefaultLibrary(file);\n",
    "src/flag.mjs": "export const library = file => file.hasNoDefaultLib === true;\n",
    "src/keyed.mjs": "export const library = (program, file) => program[\"isSourceFileDefaultLibrary\"](file);\n",
    "src/destructured.mjs": "export const library = ({ isSourceFileDefaultLibrary }, file) => isSourceFileDefaultLibrary(file);\n",
    "src/clean.mjs": "// isSourceFileDefaultLibrary is the compiler's; this file only says so.\nexport const isLibrary = file => file.fileName.startsWith(\"/node_modules/typescript/lib/\");\n",
    "packages/core/test/class-guards/standard.test.ts": "export const standard = (program, file) => program.isSourceFileDefaultLibrary(file);\n",
    "packages/core/test/other.test.ts": "export const standard = (program, file) => program.isSourceFileDefaultLibrary(file);\n",
  }, 5);
});
