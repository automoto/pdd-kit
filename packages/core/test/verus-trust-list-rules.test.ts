import { test } from "node:test";
import assert from "node:assert/strict";

import { compareTrust, type TrustItem } from "../src/backends/verus/trust.ts";
import { attributeItem, bodylessSpec, crateOf, datatypeAudited, endsComment, externalAudited, functionAudited, isBenignAttribute, isListSpace, isStructuralAttribute, isToolchainCrate, isVstdPath, lineKey, trustFlagId } from "../src/backends/verus/trust-list-rules.ts";
import { friendlyName, type VirPathText } from "../src/backends/verus/vir.ts";
import { printedPath } from "../src/workflows/lib/printed-path.ts";

// The trust list rules restate regular expressions and table lookups as character loops and literal comparisons, which
// LemmaScript proves. The proofs read a string as Unicode characters, and Node runs it as UTF-16, lone surrogates
// included: these tests hold the white space and comment rules, which have no contract, and the line key, whose contract
// is its own definition, to the regular expressions they replaced; each rule with a contract to that contract read in
// JavaScript; and the comparison that prints the lines to what it printed before.

/** A small seeded generator, so a failure names an input that reproduces. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

const pick = <T>(next: () => number, from: readonly T[]): T => from[Math.floor(next() * from.length)]!;
const text = (next: () => number, pieces: readonly string[], most: number): string => Array.from({ length: Math.floor(next() * (most + 1)) }, () => pick(next, pieces)).join("");

const oldLineKey = (line: string): string => line.replace(/#.*/, "").trim().split(/\s+/).join(" ");

test("the list's white space is \\s, and a comment ends where . stops, on every code unit", () => {
  for (let unit = 0; unit <= 0xffff; unit++) {
    const c = String.fromCharCode(unit);
    assert.equal(isListSpace(c), /\s/.test(c), `U+${unit.toString(16)}`);
    assert.equal(endsComment(c), !/./.test(c), `U+${unit.toString(16)}`);
    assert.equal(lineKey(c), oldLineKey(c), `U+${unit.toString(16)}`);
  }
});

test("a line's key is its words without its comment, joined by single spaces, as the regular expressions read it", () => {
  const pieces = ["a", "b", "app::io", "#", "##", " ", "  ", "\t", "\r", "\n", "\u000b", "\u000c", "\u00a0", "\u2028", "\u2029", "\u3000", "\ufeff", "\u200a", "\u2000", "😀", "\ud800", "\udc00", "\udc00\ud800", "é", "e\u0301", "external_body"];
  const next = generator(31);
  for (let round = 0; round < 2000; round++) {
    const line = text(next, pieces, 14);
    assert.equal(lineKey(line), oldLineKey(line), JSON.stringify(line));
  }
});

test("on UTF-16 text, lone surrogates and astral characters among it, each rule answers as its contract reads in JavaScript", () => {
  const pieces = ["vstd", "std", "core", "app", "::", ":", "x", "_", "😀", "\ud800", "\udc00", "é", "(ItemKind Function", ")", " ", "Spec", "true", "false", ""];
  const toolchain = (name: string) => ["std", "core", "alloc", "vstd", "verus_builtin", "verus_builtin_macros", "verus_state_machines_macros"].includes(name);
  const word = (c: string) => c.length === 1 && (c >= "A" && c <= "Z" || c >= "a" && c <= "z" || c >= "0" && c <= "9" || c === "_");
  const next = generator(5);
  for (let round = 0; round < 3000; round++) {
    const path = text(next, pieces, 6);
    const other = text(next, pieces, 3);
    const named = next() < 0.5;
    const declared = next() < 0.5;
    const crate = path.indexOf("::") < 0 ? path : path.slice(0, path.indexOf("::"));
    const vstd = path === "vstd" || path.slice(0, 6) === "vstd::";
    const input = JSON.stringify({ path, other, named, declared });
    assert.equal(crateOf(path), crate, input);
    assert.equal(isVstdPath(path), vstd, input);
    assert.equal(isToolchainCrate(path), toolchain(path), input);
    assert.equal(functionAudited(path, other, named), !vstd && (!named || crate === other), input);
    assert.equal(datatypeAudited(path, other, named), !vstd && !toolchain(crate) && (!named || crate === other), input);
    assert.equal(externalAudited(path, declared, other, named), !toolchain(crate) && !declared && (!named || crate === other), input);
    assert.equal(bodylessSpec(other, path), other === "Spec" && path.slice(0, 18) === "(ItemKind Function" && (path.length === 18 || !word(path.slice(18, 19))), input);
    const item = attributeItem(path, other, named);
    const id = trustFlagId(path);
    assert.equal(item === "", other === "false" || (other === "true" ? isBenignAttribute(path) || (path === "is_external_body" && named) : isStructuralAttribute(path) || isBenignAttribute(path) || id !== ""), input);
    assert.ok(item === "" || item === id || item === "unknown-attribute", input);
  }
  // The names of Object.prototype's members, which the table these rules replaced found on the prototype, add an
  // unknown-attribute item for any value but false, as every other name this audit doesn't know does.
  for (const flag of ["toString", "constructor", "__proto__", "hasOwnProperty", "valueOf"]) {
    for (const value of ["true", "None", "3"]) assert.equal(attributeItem(flag, value, false), "unknown-attribute", flag);
    assert.equal(attributeItem(flag, "false", false), "", flag);
  }
});

/** compareTrust as it was before the trust list rules had a file of their own, word for word. */
function compareTrustBefore(items: readonly TrustItem[], expected: string, file: string): { header: string; differences: string[] } {
  const listed = new Map<string, number>();
  for (const line of expected.split("\n")) {
    const key = line.replace(/#.*/, "").trim().split(/\s+/).join(" ");
    if (key) listed.set(key, (listed.get(key) ?? 0) + 1);
  }
  const left = new Map(listed);
  const pieces = new Map<string, Set<string>>();
  for (const item of items) {
    if (item.assumption || item.ignored) continue;
    const key = `${item.id} ${friendlyName(item.path)}`;
    pieces.set(key, (pieces.get(key) ?? new Set<string>()).add(item.path));
  }
  // Each piece takes a line that names it: the trusted ones first, then code Verus ignores, which may be listed too.
  const taken = new Map<string, boolean>();
  for (const item of [...items.filter(entry => !entry.ignored), ...items.filter(entry => entry.ignored)]) {
    if (item.assumption || taken.has(`${item.id} ${item.path}`)) continue;
    const key = `${item.id} ${friendlyName(item.path)}`;
    const count = left.get(key) ?? 0;
    if (count) left.set(key, count - 1);
    taken.set(`${item.id} ${item.path}`, count > 0);
  }
  const lines: string[] = [];
  for (const item of items) {
    const key = `${item.id} ${friendlyName(item.path)}`;
    const where = item.file ? `${printedPath(item.file)}:${item.line}` : "(no source location)";
    if (item.assumption) lines.push(`NOT LISTED ${key}  ${printedPath(item.file)}:${item.line}  an assumption is never a trusted piece`);
    else if (!item.ignored && !taken.get(`${item.id} ${item.path}`)) lines.push(`NOT LISTED ${key}  ${where}${listed.has(key) ? `  (the list names it ${listed.get(key)} time(s), and Verus keeps ${pieces.get(key)!.size} item(s) of this name apart: name it once for each)` : ""}`);
  }
  for (const [key, count] of left) if (count > 0) lines.push(`LISTED BUT NOT FOUND ${key}  (the list names it${listed.get(key)! > count ? ` ${listed.get(key)} time(s), more than the ${listed.get(key)! - count} item(s) of this name Verus has` : ", and Verus doesn't trust it under that name"})`);
  return { header: `--- the trusted items compared with ${printedPath(file)}, the plan's trusted pieces`, differences: lines };
}

test("the trust list comparison prints what it printed before, line for line, on generated accounts and lists", () => {
  const ids = ["external_body", "external", "assume", "drop", "assume_specification"];
  const paths = ["app::io::read_input", "app::io::write", "app::m::f", "app::t%io::read_input", "app::f%m::g"] as VirPathText[];
  const next = generator(77);
  for (let round = 0; round < 1000; round++) {
    const items: TrustItem[] = Array.from({ length: Math.floor(next() * 6) }, () => {
      const assumption = next() < 0.15;
      return { id: pick(next, ids), path: pick(next, paths), file: next() < 0.5 ? "src/lib.rs" : "", line: 1 + Math.floor(next() * 40), assumption, ignored: !assumption && next() < 0.3, detail: "" };
    });
    const lines = Array.from({ length: Math.floor(next() * 6) }, () => {
      const id = pick(next, ids);
      const name = friendlyName(pick(next, paths));
      return pick(next, ["", " ", "\t", "  "]) + id + pick(next, [" ", "  ", "\t"]) + name + pick(next, ["", " # why", "  #", "\r", " # a\r# b"]);
    });
    const expected = [...lines, pick(next, ["", "# the plan's trusted pieces", "\n"])].join("\n");
    assert.deepEqual(compareTrust(items, expected, "trusted.txt"), compareTrustBefore(items, expected, "trusted.txt"), JSON.stringify({ items, expected }));
  }
});
