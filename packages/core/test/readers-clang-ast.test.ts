import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import { readClangAst } from "../src/readers/clang-ast.ts";
import { temporary } from "./support/hermetic.ts";

const hasClang = spawnSync("clang", ["--version"], { stdio: "ignore" }).status === 0;

test("pulse-c: clang's own JSON AST reads as each function declaration where clang places it, a macro's at its expansion and an annotation where it is spelled, and a declaration an expression only names isn't one", { skip: hasClang ? false : "clang isn't on PATH" }, async () => {
  const dir = temporary("pdd-kit-clang-ast-");
  const text = [
    "#define DEF(n) int n(void) { return 0; }",
    "#define IGNORE __attribute__((annotate(\"x\")))",
    "static int step(int x) IGNORE;",
    "int step(int x)",
    "{ return x; }",
    "DEF(made)",
    "int user(void) { return step(1); }",
    "",
  ].join("\n");
  await writeFile(join(dir, "a.c"), text);
  const ran = spawnSync("clang", ["-fsyntax-only", "-Xclang", "-ast-dump=json", "a.c"], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 26, env: { ...process.env, LC_ALL: "C" } });
  assert.equal(ran.status, 0, ran.stderr);
  const read = readClangAst(ran.stdout);
  assert.deepEqual(read.unread, []);
  const mine = read.records.filter(record => record.start.file === "a.c");
  assert.deepEqual(mine.map(record => [record.name, record.start.line, record.static, record.body]), [
    ["step", 3, true, undefined], ["step", 4, false, { empty: false }], ["made", 6, false, { empty: false }], ["user", 7, false, { empty: false }],
  ]);
  assert.equal(mine[1]!.previous, mine[0]!.id, "the definition names the prototype as its earlier declaration");
  assert.deepEqual(mine[0]!.annotations, [{ spelled: { file: "a.c", line: 2, offset: text.indexOf("annotate") }, args: 0, inherited: false }]);
  assert.deepEqual(mine[1]!.annotations.map(annotation => annotation.inherited), [true], "the definition carries the prototype's attribute as inherited");
});

test("pulse-c: an AST that isn't JSON or a translation unit's, a tree cut short, and a function declaration with no name or no start in a file, are unread", () => {
  assert.match(readClangAst("{ not json").unread[0] ?? "", /^it isn't JSON: /);
  assert.deepEqual(readClangAst(JSON.stringify({ kind: "RecordDecl" })), { records: [], unread: ["it isn't a translation unit's AST"] });
  assert.deepEqual(readClangAst(JSON.stringify({ kind: "TranslationUnitDecl" })), { records: [], unread: ["its translation unit holds no list of declarations"] }, "a tree cut short is never an empty translation unit");
  assert.deepEqual(readClangAst(JSON.stringify({ kind: "TranslationUnitDecl", inner: [7] })).unread, ["a node of its tree is 7, not a declaration, statement or attribute"]);
  const declaration = (fields: object) => JSON.stringify({ id: "0x1", kind: "TranslationUnitDecl", loc: {}, range: { begin: {}, end: {} }, inner: [{ kind: "FunctionDecl", ...fields }] });
  assert.deepEqual(readClangAst(declaration({ id: "0x2", name: "f", loc: {}, range: { begin: {}, end: {} } })).unread, ["f (0x2) starts at no place in a file"]);
  assert.deepEqual(readClangAst(declaration({ id: "0x2", loc: { offset: 0, file: "a.c", line: 1, col: 1, tokLen: 3 }, range: { begin: { offset: 0, col: 1, tokLen: 3 }, end: {} } })).unread, ["a function has no id or name"]);
  assert.deepEqual(readClangAst(declaration({ id: "0x2", name: "f", isImplicit: true, loc: {}, range: { begin: {}, end: {} } })), { records: [], unread: [] }, "a builtin clang declares itself is no declaration of the file");
});
