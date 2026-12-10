import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { parseVir, readVirPath, VirLogError, type VirNode } from "../src/backends/verus/vir.ts";
import { endsAtom, isControl, isVirBlank, readVirForm, stringStop } from "../src/backends/verus/vir-rules.ts";

// The proofs of vir-rules.ts read a text as Unicode characters, and Node reads it as UTF-16 code units. Each rule tests a
// character only against ASCII characters and a fixed list of others in the BMP, so the two halves of an astral
// character read in Node as the whole character reads in Lean, and a lone surrogate reads as such a character does. The
// positions the rules give count code units in Node and characters in Lean, so they differ once an astral character
// comes before them. Lean holds astral characters but has no lone surrogate, so the first test runs readVirForm's
// contract as Node reads it, restated in JavaScript, on texts with astral characters and lone surrogates. The second runs
// vir.ts's reader against the regular expressions it replaced.

/** A fixed-seed generator, so a failure names an input that comes back on every run. */
function generator(seed: number) {
  let state = seed;
  const next = (n: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  const text = (pieces: readonly string[], most: number) => {
    let out = "";
    for (let k = next(most + 1); k > 0; k--) out += pieces[next(pieces.length)]!;
    return out;
  };
  return { next, text };
}

const unicode = ["\u{1F600}", "\uD83D", "\uDE00", "\uDE00\uD83D", "é", "\u00a0", "\u2028", "\uFEFF", "\u{10FFFF}"];
const pieces = ["(", ")", " ", "\n", "\t", "\r", "\"", "\\", "a", "Fun", ":path", "u{22}", "u{d800}", "n", "%", "::", "\u0000", "\u0001", "\u007f", "\u000b", ...unicode];

test("readVirForm keeps its contract in Node on astral characters and lone surrogates: balanced forms, whole atoms, strings to their quote", () => {
  const { next, text } = generator(11);
  const at = (t: string, p: number) => t.slice(p, p + 1);
  for (let n = 0; n < 20000; n++) {
    const t = text(pieces, 12);
    const start = next(t.length + 1);
    const scan = readVirForm(t, start);
    const tokens = scan.kinds.map((kind, k) => ({ kind, start: scan.starts[k]!, end: scan.ends[k]!, depth: scan.depths[k]! }));
    assert.ok(scan.starts.length === tokens.length && scan.ends.length === tokens.length && scan.depths.length === tokens.length);
    const shown = JSON.stringify([t, start]);
    assert.ok(start <= scan.next && scan.next <= t.length, shown);
    let from = start;
    for (const [k, token] of tokens.entries()) {
      for (let p = from; p < token.start; p++) assert.ok(isVirBlank(at(t, p)), shown);
      assert.ok(token.start < token.end && token.end <= scan.next, shown);
      const before = k === 0 ? 0 : tokens[k - 1]!.depth;
      const depth = token.kind === "(" ? before + 1 : token.kind === ")" ? before - 1 : before;
      assert.equal(token.depth, depth, shown);
      assert.ok(k + 1 === tokens.length || token.depth > 0, shown);
      if (token.kind === "(" || token.kind === ")") assert.equal(t.slice(token.start, token.end), token.kind, shown);
      else if (token.kind === "str") {
        assert.equal(token.end, stringStop(t, token.start + 1, false) + 1, shown);
        assert.ok(at(t, token.start) === "\"" && at(t, token.end - 1) === "\"", shown);
      } else {
        assert.equal(token.kind, "atom", shown);
        for (let p = token.start; p < token.end; p++) assert.ok(!endsAtom(at(t, p)) && !isControl(at(t, p)), shown);
        assert.ok(token.end === t.length || endsAtom(at(t, token.end)), shown);
      }
      from = token.end;
    }
    for (let p = from; p < scan.next; p++) assert.ok(isVirBlank(at(t, p)), shown);
    if (scan.problem === "") assert.ok(tokens.length === 0 ? scan.next === t.length : tokens.at(-1)!.depth === 0 && scan.next === tokens.at(-1)!.end, shown);
    else if (scan.problem === "unclosed") assert.ok(scan.next === t.length && tokens.length > 0 && tokens.at(-1)!.depth > 0, shown);
    else assert.equal(scan.next, scan.at, shown);
  }
});

/** The reader vir.ts had before readVirForm, readVirPathParts and readVirSegment: regular expressions over the text. */
function previousParse(text: string): VirNode[] {
  const unescape = (raw: string): string | undefined => {
    let out = "";
    for (let at = 0; at < raw.length; at++) {
      if (raw[at] !== "\\") {
        out += raw[at];
        continue;
      }
      const next = raw[++at];
      if (next === "\\") out += "\\";
      else if (next === "n") out += "\n";
      else if (next === "u" && raw[at + 1] === "{") {
        const end = raw.indexOf("}", at + 2);
        const hex = end === -1 ? "" : raw.slice(at + 2, end);
        const code = Number.parseInt(hex, 16);
        if (!/^[0-9a-f]+$/i.test(hex) || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return undefined;
        out += String.fromCodePoint(code);
        at = end;
      } else return undefined;
    }
    return out;
  };
  const forms: VirNode[] = [];
  const stack: VirNode[][] = [[]];
  const add = (node: VirNode) => stack.length === 1 ? forms.push(node) : stack.at(-1)!.push(node);
  let index = 0;
  while (index < text.length) {
    const char = text[index]!;
    if (char === " " || char === "\n" || char === "\t" || char === "\r") index++;
    else if (char === "(") {
      stack.push([]);
      index++;
    } else if (char === ")") {
      const items = stack.pop()!;
      if (!stack.length) throw new VirLogError(`an unbalanced ) at offset ${index}`);
      add({ t: "list", i: items });
      index++;
    } else if (char === "\"") {
      let end = index + 1;
      while (end < text.length && text[end] !== "\"") {
        const code = text.charCodeAt(end);
        if (code < 0x20 || code > 0x7e) throw new VirLogError(`the string that starts at offset ${index} holds ${JSON.stringify(text[end])} at offset ${end}, a character Verus writes escaped`);
        end += text[end] === "\\" ? 2 : 1;
      }
      if (end >= text.length) throw new VirLogError(`a string that starts at offset ${index} never ends`);
      const value = unescape(text.slice(index + 1, end));
      if (value === undefined) throw new VirLogError(`the string at offset ${index} has an escape Verus never writes: ${text.slice(index, Math.min(end + 1, index + 200))}`);
      add({ t: "str", s: value });
      index = end + 1;
    } else {
      let end = index;
      while (end < text.length && !/[\s()"]/.test(text[end]!)) end++;
      const atom = text.slice(index, end);
      if (!atom || /[\u0000-\u001f\u007f]/.test(atom)) throw new VirLogError(`${JSON.stringify(atom ? atom.match(/[\u0000-\u001f\u007f]/)![0] : char)} at offset ${index} is a character Verus never writes outside a string`);
      add({ t: "atom", s: atom });
      index = end;
    }
  }
  if (stack.length !== 1) throw new VirLogError("a form is never closed");
  return forms;
}

/** readVirPath before readVirPathParts and readVirSegment. */
function previousPath(text: string) {
  const at = text.indexOf("::");
  if (at <= 0) throw new VirLogError(`a path that names no crate: ${text}`);
  const rest = text.slice(at + 2);
  const segments = rest === "" ? [] : rest.split("::").map(segment => {
    const marked = /^(?:t%|([tv])dis%([1-9][0-9]*)%)(.+)$/s.exec(segment);
    if (marked) return { namespace: marked[1] === "v" ? "value" : "type", name: marked[3]!, disambiguator: Number(marked[2] ?? 0) };
    const unnamed = /^(?:ctor%(?:[1-9][0-9]*)?|impl&%[0-9]+|(foreign_mod)%[0-9]+|opaque%[0-9]+|closure%[0-9]+|anon_const%[0-9]+)$/.exec(segment);
    if (unnamed) return { namespace: undefined, text: segment, foreign: unnamed[1] !== undefined };
    if (segment === "" || /^(?:t%|tdis%|vdis%|ctor%|impl&%|foreign_mod%|opaque%|closure%|anon_const%)/.test(segment)) throw new VirLogError(`a path segment the pinned Verus never writes, ${JSON.stringify(segment)}, in ${text}`);
    return { namespace: "value", name: segment, disambiguator: 0 };
  });
  return { krate: text.slice(0, at), segments };
}

const outcome = (read: () => unknown) => {
  try {
    return { value: read() };
  } catch (error) {
    assert.ok(error instanceof VirLogError, String(error));
    return { error: error.message };
  }
};

test("vir.ts reads every form and path as the regular expressions it replaced did, and refuses each log they refused with the same words", () => {
  const { next, text } = generator(5);
  for (let n = 0; n < 40000; n++) {
    const t = text(pieces, 14);
    assert.deepEqual(outcome(() => parseVir(t)), outcome(() => previousParse(t)), JSON.stringify(t));
  }
  const segments = ["t%x", "t%", "tdis%1%A", "tdis%0%A", "tdis%01%A", "vdis%12%3%x", "vdis%1%", "vdis%%x", "ctor%", "ctor%0", "ctor%5", "ctor%05", "ctor%x", "impl&%0", "impl&%", "impl&%x", "foreign_mod%3", "opaque%9", "closure%2", "anon_const%7", "anon_const%", "x", "t", "tdis", "clone_clause_autoderived%", "", "a:b", ":", "é", "\u{1F600}", "\uD800", "t%\nx", "vdis%1%\n", "impl&%1x"];
  for (let n = 0; n < 40000; n++) {
    let t = ["app", "", "vstd", "a:b", ":"][next(5)]! + ["::", ":", ":::", "", "::::"][next(5)]!;
    for (let k = next(4); k > 0; k--) t += ["::", ":::", ":"][next(3)]! + segments[next(segments.length)]!;
    assert.deepEqual(outcome(() => readVirPath(t)), outcome(() => previousPath(t)), JSON.stringify(t));
  }
});
