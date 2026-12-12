import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { isLineEnd, isModuleChar, isNameChar, isNameStart, readBodyLine } from "../src/backends/trust-kit/body-rules.ts";
import { trustGateBody, verusGateBody } from "../src/backends/trust-kit/file.ts";
import { seeded } from "./support/seeded.ts";

// trust-kit/body-rules.ts reads each line of a bundled gate body where trust-kit/file.ts's splitBody matched it with
// regular expressions. This test holds the reading, and splitBody built on it, to that code, kept whole below: on the
// two bodies the gate is written from, on every code unit in each place one character decides, and on lines from a
// fixed seed.

const named = /^import \{ (.+) \} from "(node:[a-z_/]+)";$/;
const namespace = /^import \* as ([A-Za-z_$][\w$]*) from "(node:[a-z_/]+)";$/;
const gateExport = /^export \{ (?:trustGateModule|verusGateModule) \};$/;

/** What file.ts read a line as before body-rules.ts: the kind readBodyLine gives, and for an import its names and module. */
function oldRead(line: string): { kind: number; names: string; module: string } {
  const found = named.exec(line);
  if (found) return { kind: 1, names: found[1]!, module: found[2]! };
  const space = namespace.exec(line);
  if (space) return { kind: 2, names: space[1]!, module: space[2]! };
  return { kind: gateExport.test(line) ? 3 : 0, names: "", module: "" };
}

/** splitBody before body-rules.ts. */
function oldSplit(body: string) {
  const imports = new Map<string, Set<string>>();
  const namespaces = new Map<string, Set<string>>();
  const code: string[] = [];
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const found = named.exec(line);
    const space = namespace.exec(line);
    if (found) for (const binding of found[1]!.split(", ")) imports.set(found[2]!, (imports.get(found[2]!) ?? new Set()).add(binding));
    else if (space) namespaces.set(space[2]!, (namespaces.get(space[2]!) ?? new Set()).add(space[1]!));
    else if (!gateExport.test(line)) code.push(line);
  }
  return { imports, namespaces, code: code.join("\n").trim() };
}

/** splitBody now, on readBodyLine. */
function newSplit(body: string) {
  const imports = new Map<string, Set<string>>();
  const namespaces = new Map<string, Set<string>>();
  const code: string[] = [];
  for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
    const read = readBodyLine(line);
    if (read.kind === 1) for (const binding of read.names.split(", ")) imports.set(read.module, (imports.get(read.module) ?? new Set()).add(binding));
    else if (read.kind === 2) namespaces.set(read.module, (namespaces.get(read.module) ?? new Set()).add(read.names));
    else if (read.kind === 0) code.push(line);
  }
  return { imports, namespaces, code: code.join("\n").trim() };
}

test("the character tests are [a-z_/], what . stops at, [A-Za-z_$] and [\\w$], on every code unit", () => {
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isModuleChar(c), /^[a-z_/]$/.test(c), JSON.stringify(c));
    assert.equal(isLineEnd(c), !/^.$/.test(c), JSON.stringify(c));
    assert.equal(isNameStart(c), /^[A-Za-z_$]$/.test(c), JSON.stringify(c));
    assert.equal(isNameChar(c), /^[\w$]$/.test(c), JSON.stringify(c));
  }
  for (const check of [isModuleChar, isLineEnd, isNameStart, isNameChar]) assert.equal(check(""), false);
});

test("the bodies the gate is written from are read line for line as before, and split alike", () => {
  for (const body of [readFileSync(trustGateBody, "utf8"), readFileSync(verusGateBody, "utf8")]) {
    let imports = 0;
    for (const line of body.replace(/\r\n/g, "\n").split("\n")) {
      const old = oldRead(line);
      assert.deepEqual(readBodyLine(line), old, line);
      if (old.kind === 1 || old.kind === 2) imports++;
    }
    assert.ok(imports > 0, "the body imports Node's modules");
    assert.deepEqual(newSplit(body), oldSplit(body));
    assert.deepEqual(newSplit(body.replace(/\n/g, "\r\n")), oldSplit(body.replace(/\n/g, "\r\n")));
  }
});

test("readBodyLine reads a line as the regular expressions did, with every code unit in each place one character decides", () => {
  for (let unit = 0; unit < 0x10000; unit++) {
    const c = String.fromCharCode(unit);
    for (const line of [
      `import { a${c}b } from "node:fs";`, `import { ${c} } from "node:fs";`, `import { a } from "node:f${c}s";`, `import { a } from "node:${c}";`,
      `import { a }${c}from "node:fs";`, `import { a } from "node:fs"${c}`, `${c}import { a } from "node:fs";`,
      `import * as ${c}x from "node:fs";`, `import * as x${c} from "node:fs";`, `import * as x from "node:p${c}";`, `export { trustGateModule }${c}`,
    ]) {
      assert.deepEqual(readBodyLine(line), oldRead(line), JSON.stringify(line));
    }
  }
});

test("readBodyLine reads a line as the regular expressions did on lines from a fixed seed", () => {
  const draw = seeded(108);
  const pieces = ["import { ", "import * as ", " } from \"node:", " from \"node:", "\";", "fs", "child_process", "fs/promises", "a", "b, c", "$x", "_", "9",
    " ", "}", "{", "\"", ";", "\n", "\r", "\u2028", "😀", "\ud800", "é", "node:", "export { trustGateModule };", "export { verusGateModule };", "X"];
  let imports = 0;
  for (let k = 0; k < 100_000; k++) {
    const line = Array.from({ length: 1 + draw(6) }, () => pieces[draw(pieces.length)]!).join("");
    const old = oldRead(line);
    assert.deepEqual(readBodyLine(line), old, JSON.stringify(line));
    if (old.kind !== 0) imports++;
  }
  assert.ok(imports > 1_000, `only ${imports} lines were imports or the export`);
});
