import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { describeTrustItems, trustItems } from "../src/backends/verus/trust.ts";
import { parseVir, readImplNames, readVirLog, readVirPath, VirLogError, type VirNode } from "../src/backends/verus/vir.ts";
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
      // The one change from the regular expressions' words: the string is written with each C0 or C1 control as \u{…},
      // as vir.ts writes the log's text into every refusal, since the character after a backslash can be ESC.
      const written = text.slice(index, Math.min(end + 1, index + 200)).replace(/[\u0000-\u001f\u0080-\u009f]/g, c => `\\u{${c.charCodeAt(0).toString(16)}}`);
      if (value === undefined) throw new VirLogError(`the string at offset ${index} has an escape Verus never writes: ${written}`);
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

test("a log whose atom holds a C1 control or ESC is refused at that atom, before readVirPath reads it, and no refusal of the log or its impl names, nor a trust item read from them, prints a C0 or C1 control", () => {
  // checkPaths hands readVirPath only the atoms readVirForm read, and an atom holds no control character, so the path
  // readVirPath's refusal prints as it is never holds one. With a printable character in its place, the atom gets there.
  const log = (c: string) => `(trait app::tdis%x${c}y)\n(arch_word_bits (ArchWordBits Either32Or64))\n`;
  assert.throws(() => readVirLog(log("z")), { message: 'a path segment the pinned Verus never writes, "tdis%xzy", in app::tdis%xzy' });
  assert.throws(() => readVirLog(log("\u009b")), { message: '"\\u{9b}" at offset 7 is a character Verus never writes outside a string' });
  assert.throws(() => readVirLog(log("\u001b")), { message: '"\\u001b" at offset 7 is a character Verus never writes outside a string' });
  // A string's escapes give it control characters, which a refusal that prints its form writes escaped, and so is a
  // control after a backslash, which no escape Verus writes has.
  assert.throws(() => readVirLog('(bogus "a\\nb\\u{9b}c")\n'), { message: 'a top-level form of the log isn\'t one the pinned Verus writes: (bogus "a\\u{a}b\\u{9b}c")' });
  assert.throws(() => readVirLog('(bogus "\\\u001b[2J")\n'), { message: 'the string at offset 7 has an escape Verus never writes: "\\\\u{1b}[2J"' });
  const fields = ":owning_module None :mode Exec :item_kind Function :attrs None :proxy None :require None :ensure None";
  assert.throws(() => readVirLog(`(@ "s" (Function :name "\\u{1b}[31m" ${fields}))\n`), { message: 'a Function form\'s :name isn\'t a (Fun :path …): "\\u{1b}[31m"' });
  // Logs of the pieces the differential above reads, with C1 controls and ESC, inside the forms that hand an atom to
  // readVirPath or print a form: no refusal holds a C0 or C1 control as it is. A raw newline reaches a refusal only
  // through readVirPath called directly, as the differential above calls it. DEL is left as it is: it starts no sequence.
  const controls = [...pieces, "\u001b", "\u0080", "\u0085", "\u009b", "\u009f", "u{9b}", "u{1b}", "app::tdis%x"];
  const opens = ["", "(trait app::tdis%x", "(Fun :path app::", "(bogus \"", `(@ "s" (Function :name "`, "(@ \"s\" (Function :name (Fun :path app::"];
  const closes = ["", ")", "\")", `" ${fields}))`, ` ${fields}))`];
  const { next, text } = generator(13);
  for (let n = 0; n < 40000; n++) {
    const t = opens[next(opens.length)]! + text(controls, 8) + closes[next(closes.length)]!;
    for (const read of [() => parseVir(t), () => readVirLog(t)]) {
      const { error } = outcome(read);
      if (error !== undefined) assert.doesNotMatch(error, /[\u0000-\u001f\u0080-\u009f]/, JSON.stringify(t));
    }
  }
  // Impl names, the file Verus writes beside the log, one line `<impl>   ###   <trait>   ###   <types>   ###   <span>` an
  // impl: with controls in each part, no refusal holds one, and nor does a trust item line the account prints from what
  // they place. Its impl's type is read from them, and its file, the span's, is a path, printed through printedPath.
  const implLog = readVirLog("(trait_impl app::impl&%0 core::t%clone::t%Clone)\n(external_fn (Fun :path app::impl&%0::clone))\n(arch_word_bits (ArchWordBits Either32Or64))\n");
  assert.throws(() => readImplNames("app::impl&%0   ###   core::clone::Clone   ###   app::A\u009b31m   ###   src/lib.rs:3:1: 3:9 (#0)\n", implLog), { message: 'line 1 of the impl names names a type with "\\u{9b}", a character Verus never writes in one: app::A\\u{9b}31m' });
  const names = readImplNames("app::impl&%0   ###   core::clone::Clone   ###   app::A   ###   src/\u001b[31m.rs:3:1: 3:9 (#0)\n", implLog);
  assert.match(describeTrustItems(trustItems(implLog, { crate: "app", implNames: names })).join("\n"), /external {2}app::impl&%0::clone {2}"src\/\\u001b\[31m\.rs":3 {2}a method of an impl of core::clone::Clone for app::A /);
  const parts = [["app::impl&%0", "app::impl&%1", ...controls], ["core::clone::Clone", ...controls], ["app::A", "app::B<u8>", ...controls], ["src/lib.rs:3:1: 3:9 (#0)", "src/", "lib.rs", ":3:1: 3:9 (#", "0)", ...controls]];
  for (let n = 0; n < 40000; n++) {
    const line = parts.map(part => text(part, 3) || part[0]!).join(["   ###   ", "   ###   ", "  ###  "][next(3)]!) + ["\n", "\r\n", ""][next(3)]!;
    let shown: string[] = [];
    try {
      shown = describeTrustItems(trustItems(implLog, { crate: "app", implNames: readImplNames(line, implLog) }));
    } catch (error) {
      assert.ok(error instanceof VirLogError, String(error));
      shown = [error.message];
    }
    for (const said of shown) assert.doesNotMatch(said, /[\u0000-\u001f\u0080-\u009f]/, JSON.stringify(line));
  }
});
