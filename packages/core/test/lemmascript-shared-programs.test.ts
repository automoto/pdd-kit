import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { Project, ts } from "ts-morph";

import { accessorProblems } from "../src/backends/lemmascript/accessors.mjs";
import { faithfulProblems } from "../src/backends/lemmascript/faithful.mjs";
import { faithfulSubset } from "../src/backends/lemmascript/faithful.ts";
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

test("inside withSharedLscPrograms each set of compiler options over a tsconfig.json reads one program of its own, whatever order its options are named in", { skip: process.platform === "win32" ? "the fake lsc is a shell script" : false }, async () => {
  const restore = await fakeTools();
  try {
    const root = temporary("pdd-kit-shared-programs-");
    await mkdir(join(root, "src"));
    await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts"] }));
    await writeFile(join(root, "src/a.ts"), "export const a = 1;\n");
    const morph = lscMorph(lscHome());
    if (typeof morph === "string") throw new Error(morph);
    const a = join(root, "src/a.ts");
    await withSharedLscPrograms(async () => {
      const plain = lscProgram(morph, a);
      const strict = lscProgram(morph, a, [], { strictNullChecks: true, noImplicitAny: true });
      const optionsOf = (program: unknown) => (program as { getCompilerOptions(): { strictNullChecks?: boolean } }).getCompilerOptions();
      assert.notEqual(strict, plain, "options over the project make a program of their own");
      assert.equal(optionsOf(strict).strictNullChecks, true, "which holds them");
      assert.notEqual(optionsOf(plain).strictNullChecks, true, "and leaves the project's own program as it was");
      assert.equal(lscProgram(morph, a, [], { noImplicitAny: true, strictNullChecks: true }), strict, "the same options, named in another order, share it");
      assert.equal(lscProgram(morph, a), plain);
    });
  } finally {
    restore();
  }
});

test("inside withSharedLscPrograms options a tsconfig.json already has in effect read its own program: strictNullChecks under strict", { skip: process.platform === "win32" ? "the fake lsc is a shell script" : false }, async () => {
  const restore = await fakeTools();
  try {
    const root = temporary("pdd-kit-shared-programs-");
    await mkdir(join(root, "src"));
    await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "ESNext", module: "NodeNext", noEmit: true }, include: ["src/**/*.ts"] }));
    await writeFile(join(root, "src/a.ts"), "export const a = 1;\n");
    const morph = lscMorph(lscHome());
    if (typeof morph === "string") throw new Error(morph);
    const a = join(root, "src/a.ts");
    await withSharedLscPrograms(async () => {
      const plain = lscProgram(morph, a);
      assert.equal(lscProgram(morph, a, [], { strictNullChecks: true }), plain, "strict already turns strictNullChecks on");
      assert.notEqual(lscProgram(morph, a, [], { strictNullChecks: false }), plain, "turning it off is a program of its own");
    });
  } finally {
    restore();
  }
});

test("turning strict off still refuses an optional slice bound when strictNullChecks is explicitly kept on, in either read order", async () => {
  const root = temporary("pdd-kit-shared-programs-");
  const file = join(root, "slice.ts");
  await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, lib: ["ES5"], types: [] } }));
  await writeFile(file, "export function cut(s: string, x: number | undefined): string { return s.slice(x, 2); }\n");
  const morph = { ts, Project };
  const read = (options: ts.CompilerOptions) => {
    const program = lscProgram(morph, file, [], options);
    return faithfulProblems(ts, program, program.getSourceFile(file), faithfulSubset, faithfulSubset.lsc).map(problem => problem.construct);
  };
  const loose = { strict: false };
  const checked = { strict: false, strictNullChecks: true };
  const independent = [read(loose), read(checked)];
  assert.deepEqual(independent, [[], ["property"]]);
  await withSharedLscPrograms(async () => assert.deepEqual([read(loose), read(checked)], independent));
  await withSharedLscPrograms(async () => assert.deepEqual([read(checked), read(loose)], independent.toReversed()));
});

test("one program admits a Math index only in the unit that excludes the untyped write", () => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, lib: ["lib.es5.d.ts"] } });
  project.createSourceFile("/pick.ts", "export function pick(xs: number[], i: number) { return xs[Math.floor(i)]; }");
  project.createSourceFile("/reset.ts", "export function reset(g: any, key: string) { g[key].floor = () => 'x'; }");
  const program = project.getProgram().compilerObject;
  const pick = program.getSourceFile("/pick.ts")!;
  const reset = program.getSourceFile("/reset.ts")!;
  const check = (...files: ts.SourceFile[]) => accessorProblems(ts, program, pick, files).map(problem => [problem.kind, problem.held?.reason]);
  assert.deepEqual(check(pick), []);
  assert.deepEqual(check(pick, reset), [["dynamic-key", "math-reach"]]);
  assert.deepEqual(check(reset, pick), [["dynamic-key", "math-reach"]]);
  assert.deepEqual(check(pick), []);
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
