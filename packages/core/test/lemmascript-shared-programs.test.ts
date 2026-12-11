import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { lscHome } from "../src/backends/lemmascript/lsc-package.ts";
import { lscMorph, lscProgram, withSharedLscPrograms } from "../src/backends/lemmascript/mutations.ts";
import { temporary } from "./support/hermetic.ts";
import { fakeTools } from "./support/lemmascript-project.ts";

test("inside withSharedLscPrograms every check of a tsconfig.json's project reads one program, across awaits; a file the project leaves out, and a check outside it, read one of their own", { skip: process.platform === "win32" ? "the fake lsc is a shell script" : false }, async () => {
  const restore = await fakeTools();
  try {
    const root = temporary("pdd-kit-shared-programs-");
    await mkdir(join(root, "src"));
    await mkdir(join(root, "outside"));
    await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts"] }));
    await writeFile(join(root, "src/a.ts"), "export const a = 1;\n");
    await writeFile(join(root, "src/b.ts"), "import { a } from \"./a.ts\";\nexport const b = a;\n");
    await writeFile(join(root, "outside/c.ts"), "export const c = 1;\n");
    const morph = lscMorph(lscHome());
    if (typeof morph === "string") throw new Error(morph);
    const [a, b, c] = ["src/a.ts", "src/b.ts", "outside/c.ts"].map(file => join(root, file)) as [string, string, string];
    assert.notEqual(lscProgram(morph, a), lscProgram(morph, a), "outside the scope, each check loads the project");
    await withSharedLscPrograms(async () => {
      const first = lscProgram(morph, a);
      assert.equal(lscProgram(morph, b, [a]), first);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(lscProgram(morph, a), first, "after an await");
      const left = lscProgram(morph, c);
      assert.notEqual(left, first, "a file the project leaves out gets a program of its own");
      assert.ok(left.getSourceFile(c) !== undefined);
      assert.equal(first.getSourceFile(c), undefined, "and the shared program doesn't take it in");
    });
    assert.notEqual(lscProgram(morph, a), lscProgram(morph, a), "after the scope, each check loads the project again");
  } finally {
    restore();
  }
});

test("inside withSharedLscPrograms two lsc installations never share a program, though they read one tsconfig.json", { skip: process.platform === "win32" ? "the fake lsc is a shell script" : false }, async () => {
  const restore = await fakeTools();
  try {
    const root = temporary("pdd-kit-shared-programs-");
    await mkdir(join(root, "src"));
    await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts"] }));
    await writeFile(join(root, "src/a.ts"), "export const a = 1;\n");
    const morph = lscMorph(lscHome());
    if (typeof morph === "string") throw new Error(morph);
    // A second installation: its own ts-morph, here a Project class of its own.
    const other = { ...morph, Project: class extends morph.Project {} };
    const a = join(root, "src/a.ts");
    await withSharedLscPrograms(async () => {
      const first = lscProgram(morph, a);
      const second = lscProgram(other, a);
      assert.notEqual(second, first, "the second installation reads a program of its own");
      assert.equal(lscProgram(other, a), second, "which its next check shares");
      assert.equal(lscProgram(morph, a), first, "as the first's do");
    });
  } finally {
    restore();
  }
});
