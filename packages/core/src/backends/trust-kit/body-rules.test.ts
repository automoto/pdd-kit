import { test } from "node:test";
import assert from "node:assert/strict";

import { spotAfterEnd, spotCode, spotDigitName, spotExport, spotModulePath, spotNamed, spotNamespace, spotOtherExport, spotOtherModule, spotUpperModule, type BodyLine } from "./body-rules.ts";

test("spotNamed", () => assert.deepEqual(spotNamed(), { kind: 1, names: "a, b", module: "node:fs" }));
test("spotNamespace", () => assert.deepEqual(spotNamespace(), { kind: 2, names: "path", module: "node:path" }));
test("spotModulePath", () => assert.deepEqual(spotModulePath(), { kind: 1, names: "readFile", module: "node:fs/promises" }));
test("spotExport", () => assert.equal(spotExport().kind, 3));
test("spotCode", () => assert.equal(spotCode().kind, 0));
test("spotOtherModule", () => assert.equal(spotOtherModule().kind, 0));
test("spotUpperModule", () => assert.equal(spotUpperModule().kind, 0));
test("spotAfterEnd", () => assert.equal(spotAfterEnd().kind, 0));
test("spotDigitName", () => assert.equal(spotDigitName().kind, 0));
test("spotOtherExport", () => assert.equal(spotOtherExport().kind, 0));

// pdd_refute: named_import_read_as_code
//@ skip
//@ ensures \result.kind === 0
export function refuteNamed(): BodyLine {
  return spotNamed();
}

// pdd_refute: namespace_import_read_as_code
//@ skip
//@ ensures \result.kind === 0
export function refuteNamespace(): BodyLine {
  return spotNamespace();
}

// pdd_refute: module_path_cut_at_slash
//@ skip
//@ ensures \result.module === "node:fs"
export function refuteModulePath(): BodyLine {
  return spotModulePath();
}

// pdd_refute: export_kept_as_code
//@ skip
//@ ensures \result.kind === 0
export function refuteExport(): BodyLine {
  return spotExport();
}

// pdd_refute: other_module_read_as_import
//@ skip
//@ ensures \result.kind === 1
export function refuteOtherModule(): BodyLine {
  return spotOtherModule();
}

// pdd_refute: digit_starts_a_name
//@ skip
//@ ensures \result.kind === 2
export function refuteDigitName(): BodyLine {
  return spotDigitName();
}
