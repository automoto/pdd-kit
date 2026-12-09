import { test } from "node:test";

import { Node } from "ts-morph";

import { guardRule, hit, plantedViolation, type GuardRule } from "./support/guard.ts";

const dynamicModules = ["vm", "node:vm"];
const dynamicCallees = new Set(["eval", "globalThis.eval", "Function", "globalThis.Function"]);

/** DC-1: no shipped code runs text as code. It's the class guards' first and smallest rule, and shows how a rule is written. */
const dynamicCode: GuardRule = {
  id: "DC-1",
  why: "shipped code never runs text as code: no eval, no Function constructor, no node:vm",
  fix: "read the text as data (JSON.parse, a parser) instead; nothing in pdd-kit needs to compile code while it runs",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendants().filter(node =>
    ((Node.isCallExpression(node) || Node.isNewExpression(node)) && dynamicCallees.has(node.getExpression().getText()))
    || (Node.isImportDeclaration(node) && dynamicModules.includes(node.getModuleSpecifierValue()))
    || (Node.isCallExpression(node) && node.getExpression().getText() === "require" && dynamicModules.some(name => node.getArguments()[0]?.getText().slice(1, -1) === name)),
  ).map(node => hit(node))),
};

guardRule(dynamicCode, new URL("./no-dynamic-code.allow.json", import.meta.url));

test("DC-1 finds eval, the Function constructor and node:vm, imported or required, and nothing that only shares a name", () => {
  plantedViolation(dynamicCode, {
    "src/runs.ts": "eval('1');\nnew Function('return 1');\nglobalThis.eval('2');\n",
    "src/imports.ts": 'import { runInNewContext } from "node:vm";\nexport const run = () => runInNewContext("1");\n',
    "src/requires.mjs": 'const vm = require("vm");\nexport const run = () => vm.runInThisContext("1");\n',
    "src/clean.ts": "const parser = { eval: (text: string) => JSON.parse(text) };\nexport const read = (text: string) => parser.eval(text);\n",
  }, 5);
});
