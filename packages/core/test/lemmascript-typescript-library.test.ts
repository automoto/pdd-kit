import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { Project, ts } from "ts-morph";

import { accessorProblems } from "../src/backends/lemmascript/accessors.mjs";
import { faithfulSubset } from "../src/backends/lemmascript/faithful.ts";
import { faithfulProblems } from "../src/backends/lemmascript/faithful.mjs";
import { mutationProblems } from "../src/backends/lemmascript/mutations.mjs";
import { isTypeScriptLibrary, typescriptLibraryFolder } from "../src/backends/lemmascript/typescript-library.mjs";
import { codeProblems } from "../src/backends/lemmascript/union-fields.mjs";

// ts-morph is this checkout's devDependency, the version the pinned lsc carries, so these read TypeScript as lsc's own
// compiler does.

/**
 * A project's own declaration file that says it is the library. Its directive sets `hasNoDefaultLib`, so the compiler's
 * own `isSourceFileDefaultLibrary` holds for it. It declares the globals a project with `noLib` needs, and with them a
 * Map, a Math member and a number method that the checks would take for TypeScript's own if they asked the file.
 */
const spoof = [
    "/// <reference no-default-lib=\"true\"/>",
    "interface Array<T> { length: number; [n: number]: T; push(...items: T[]): number; }",
    "interface Boolean {}",
    "interface Function {}",
    "interface CallableFunction {}",
    "interface NewableFunction {}",
    "interface IArguments {}",
    "interface Number { bump(xs: number[]): void; }",
    "interface Object {}",
    "interface RegExp {}",
    "interface String { readonly length: number; }",
    "interface Map<K, V> { get(key: K): V | undefined; }",
    "declare var Map: { new <K, V>(): Map<K, V> };",
    "interface Math { sneak(x: number): number; }",
    "declare var Math: Math;",
].join("\n");

/** `unit` read beside the spoofing declaration file, in a project that takes no library of TypeScript's own. */
const spoofed = (unit: readonly string[]) => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, noLib: true } });
    project.createSourceFile("/spoof.d.ts", `${spoof}\n`);
    project.createSourceFile("/unit.ts", `${unit.join("\n")}\n`);
    const program = project.getProgram().compilerObject;
    return { program, unit: program.getSourceFile("/unit.ts")!, spoof: program.getSourceFile("/spoof.d.ts")! };
};

test("TypeScript's own library is the files the pinned ts-morph serves from memory, by where they are, and a declaration file that says it is the library isn't", () => {
    const common = createRequire(createRequire(import.meta.url).resolve("ts-morph"))("@ts-morph/common") as { libFolderInMemoryPath: string };
    assert.equal(typescriptLibraryFolder, common.libFolderInMemoryPath);
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, lib: ["lib.esnext.d.ts"] } });
    project.createSourceFile("/unit.ts", "export const n = Math.trunc(1.5);\n");
    const program = project.getProgram().compilerObject;
    const library = program.getSourceFiles().filter(file => file.fileName.startsWith(`${typescriptLibraryFolder}/`));
    assert.ok(library.length > 0);
    for (const file of library) assert.ok(isTypeScriptLibrary(file), file.fileName);
    assert.equal(isTypeScriptLibrary(program.getSourceFile("/unit.ts")), false);
    // The compiler's own answer takes the file at its word, and this one doesn't. The directive also keeps TypeScript's
    // own library out of the program, so the file's declarations stand in for it.
    const { program: spoofProgram, spoof: spoofFile } = spoofed(["export const n = 1;"]);
    assert.equal(spoofProgram.isSourceFileDefaultLibrary(spoofFile), true);
    assert.equal(isTypeScriptLibrary(spoofFile), false);
    // On Windows the folder sits on the current drive; anywhere else, or a file in a folder under it, isn't the library.
    assert.equal(isTypeScriptLibrary({ fileName: "C:/node_modules/typescript/lib/lib.es5.d.ts", isDeclarationFile: true }), true);
    assert.equal(isTypeScriptLibrary({ fileName: "/repo/node_modules/typescript/lib/lib.es5.d.ts", isDeclarationFile: true }), false);
    assert.equal(isTypeScriptLibrary({ fileName: "/node_modules/typescript/lib/more/lib.es5.d.ts", isDeclarationFile: true }), false);
});

test("the faithful subset takes no Map a project's declaration file declares for TypeScript's own, whatever the file says", () => {
    const { program, unit } = spoofed(["export function f(m: Map<string, number>, k: string): number {", "  return m.get(k) ?? 0;", "}"]);
    const found = faithfulProblems(ts, program, unit, faithfulSubset, faithfulSubset.lsc).map(problem => problem.construct);
    assert.ok(found.length > 0, "the spoofed Map's get with a default was admitted");
});

test("the change check takes no number method a project's declaration file declares for the standard library's, whatever the file says", () => {
    const { program, unit } = spoofed(["export function f(xs: number[]): number {", "  const n = 1;", "  n.bump(xs);", "  return xs.length;", "}"]);
    const found = mutationProblems(ts, program, unit, new Set(["/unit.ts"]), new Map(), new Set()).map(problem => problem.rule);
    assert.ok(found.length > 0, "the spoofed number method was taken for the standard library's");
});

test("the union field check takes no Math a project's declaration file declares for lsc's pure Math, whatever the file says", () => {
    const { program, unit } = spoofed([
        "export type Shape = { kind: \"circle\"; r: number; name: string } | { kind: \"square\"; side: number; name: string };",
        "export function afterMath(s: Shape): string {",
        "  if (s.kind !== \"square\") return \"\";",
        "  const n = Math.sneak(1);",
        "  return n > 0 ? s.name : \"\";",
        "}",
    ]);
    const decls = [{ name: "Shape", kind: "discriminated-union", discriminant: "kind", variants: [{ name: "circle", fields: [] }, { name: "square", fields: [] }] }];
    const found = codeProblems(ts, program, unit, decls, [], { pure: [] }).map(problem => `${problem.rule} ${problem.name}.${problem.field}`);
    assert.ok(found.includes("after-call s.name"), `the spoofed Math.sneak was taken for lsc's pure Math: ${JSON.stringify(found)}`);
});

test("the accessor check takes no Array a project's declaration file declares for TypeScript's own: an element read by a run-time key into it is reported", () => {
    const { program, unit } = spoofed(["export function at(xs: number[], i: number): number {", "  return xs[i]!;", "}"]);
    const found = accessorProblems(ts, program, unit, undefined).map(problem => `${problem.kind} ${problem.text}`);
    assert.ok(found.includes("dynamic-key xs[i]"), `the spoofed Array's element read went unreported: ${JSON.stringify(found)}`);
});

test("the accessor check still reads a Reflect a project's declaration file declares as the global one: a declaration file is enough there, so it reports it either way", () => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { strict: true, target: ts.ScriptTarget.ESNext, noLib: true } });
    project.createSourceFile("/spoof.d.ts", `${spoof}\ndeclare var Reflect: { get(target: object, key: string): unknown };\n`);
    project.createSourceFile("/unit.ts", "export function f(o: object, k: string): unknown {\n  return Reflect.get(o, k);\n}\n");
    const program = project.getProgram().compilerObject;
    const found = accessorProblems(ts, program, program.getSourceFile("/unit.ts"), undefined).map(problem => problem.kind);
    assert.ok(found.length > 0, "the declared Reflect's run-time key went unreported");
});
