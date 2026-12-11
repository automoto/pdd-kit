import assert from "node:assert/strict";
import { test } from "node:test";

import { blankFStar } from "../src/backends/fstar-kit/fstar-lexer.ts";
import { definesBody, isSpace, isTargetFact, palWrote } from "../src/backends/pulse-c/pal-output-rules.ts";

/**
 * pulse-c's trust gate decided which lines of PAL's generated F* are PAL's, and whether a module defines its function's
 * body, with regular expressions before the PAL output rules decided it. These tests run those regular expressions as
 * they were beside the rules, on Node's strings, and expect the same answer every time: lines and names of any UTF-16
 * units, lone surrogates and astral characters among them, digits outside ASCII, and every white space `\s` reads.
 */

const targetFact = /^assume Palow_(?:little_endian : Pulse\.Lib\.C\.Palow\.Target\.little_endian == (?:true|false)|ptr_64 : Pulse\.Lib\.C\.Palow\.Target\.ptr_64 == (?:true|false)|max_align : FStar\.SizeT\.v Pulse\.Lib\.C\.Palow\.Target\.max_align == \d+)$/;
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function earlierPalWrote(lines: readonly string[], index: number, module: string, origin: { declName: string } | undefined): "external" | "pure" | "pal" | undefined {
  const line = lines[index]!;
  if (targetFact.test(line)) return "pal";
  if (origin === undefined) return undefined;
  const name = escapeRegex(origin.declName);
  if (module === `Global_${origin.declName}` && new RegExp(`^assume val (?:addr_var_${name}|addr_var_${name}_not_null|var_${name}|acquire_var_${name}|elem_off_var_${name}|acquire_elem_var_${name}) :`).test(line)) return "pal";
  if (module !== `Func_${origin.declName}`) return undefined;
  if (/^assume val acquire_literal_\d+ : unit -> stt_ghost unit emp_inames emp$/.test(line)) return "pal";
  if (new RegExp(`^assume val func_${name} `).test(line)) return "pure";
  if (line === "  assume (pure False);" && lines[index - 1] === "  (* external: the contract is assumed *)" && lines[index - 2] === "{" && lines[index + 1] === "  unreachable ()" && lines[index + 2] === "}") return "external";
  return undefined;
}

function earlierDefinesBody(text: string, name: string): boolean {
  const lines = blankFStar(text).split("\n");
  const head = new RegExp(`^(fn|let)(?: rec)? func_${escapeRegex(name)}(?: |$)`);
  for (const [at, line] of lines.entries()) {
    const found = head.exec(line);
    if (found === null) continue;
    if (found[1] === "let") {
      const end = lines.indexOf("", at);
      if (lines.slice(at, end < 0 ? undefined : end).some(later => later.endsWith(" ="))) return true;
      continue;
    }
    let next = at + 1;
    while (next < lines.length && /^\s+\S/.test(lines[next]!)) next++;
    if (lines[next] === "{") return true;
  }
  return false;
}

/**
 * A fixed-seed generator (mulberry32), so a failure names an input that comes back on every run. Its every bit is
 * usable, unlike a power-of-two linear congruential generator's low bits, whose short cycles never pair some pieces.
 */
function generator(seed: number) {
  let state = seed >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const next = (n: number) => Math.floor(random() * n);
  return { next, pick: <T>(items: readonly T[]): T => items[next(items.length)]! };
}

/** Names: plain, empty, the regular expressions' own characters, white space, and UTF-16 units of every kind. */
const names = ["f", "g", "fg", "", "a.b", "a*b", "a+b", "(", ")", "[", "]", "{", "}", "|", "^", "$", "\\", "?", "x y", "é", "😀", "\ud800", "\udc00", "_not_null", "f_not_null", "1"];
const digits = ["0", "7", "16", "0123456789", "٣", "１", "", "1a", "a", " 1", "1 "];
const spaces = [" ", "\t", "\v", "\f", "\r", "\u00a0", "\u1680", "\u2000", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff", "\u200b", "\u0085", "\u180e", "x", ""];

test("palWrote reads each line as the regular expressions did: target facts, a global's and a literal's facts, a pure declaration, and the external body", () => {
  const { next, pick } = generator(1104);
  const facts = [
    "assume Palow_little_endian : Pulse.Lib.C.Palow.Target.little_endian == ", "assume Palow_ptr_64 : Pulse.Lib.C.Palow.Target.ptr_64 == ",
    "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == ", "assume Palow_max_align : FStar_SizeT.v Pulse.Lib.C.Palow.Target.max_align == ",
  ];
  const vals = ["addr_var_", "var_", "acquire_var_", "elem_off_var_", "acquire_elem_var_", "acquire_literal_", "func_", "addr_var", "funcs_"];
  const tails = ["true", "false", "True", "", " :", " : x", ":", " ", "_not_null :", " : unit -> stt_ghost unit emp_inames emp", " : unit -> stt_ghost unit emp_inames emp ", " : unit -> stt_ghost unit emp_inames emp\r"];
  const window = ["{", "  (* external: the contract is assumed *)", "  assume (pure False);", "  unreachable ()", "}"];
  let compared = 0;
  for (let round = 0; round < 400_000; round++) {
    const name = pick(names);
    const line = next(3) === 0
      ? pick(facts) + pick([...digits, "true", "false", "true ", " true"]) + pick(["", "", " ", "\r", "x"])
      : pick(["assume val ", "assume val  ", "assume  val ", "assume val\t"]) + pick(vals) + pick([name, pick(names), pick(digits)]) + pick(tails);
    const lines = next(4) === 0 ? window.map((text, at) => next(6) === 0 && at !== 2 ? pick([text + " ", "", text.trim(), window[(at + 1) % 5]!]) : text) : [pick([line, ""]), line, pick([line, "}"])];
    const index = next(lines.length);
    const module = pick([`Func_${name}`, `Global_${name}`, `Func_${pick(names)}`, `Global_${pick(names)}`, "Func_", "TranslationErrors"]);
    const origin = next(5) === 0 ? undefined : { declName: name };
    const earlier = earlierPalWrote(lines, index, module, origin) ?? "";
    assert.equal(palWrote(lines, index, module, origin?.declName ?? "", origin !== undefined), earlier, JSON.stringify({ lines, index, module, origin }));
    if (earlier !== "") compared++;
  }
  assert.ok(compared > 4_000, `${compared} inputs were PAL's, pure or external`);
});

test("isTargetFact reads a line as the target fact pattern did, at the number's edges", () => {
  const max = "assume Palow_max_align : FStar.SizeT.v Pulse.Lib.C.Palow.Target.max_align == ";
  for (const number of [...digits, "9".repeat(5000), `${"1".repeat(100)}\ud800`]) {
    const line = max + number;
    assert.equal(isTargetFact(line), targetFact.test(line), JSON.stringify(line.slice(0, 120)));
  }
});

test("definesBody reads a generated module as the regular expressions did, with F*'s comments and strings blanked first", () => {
  const { next, pick } = generator(2041);
  let defined = 0;
  for (let round = 0; round < 150_000; round++) {
    const name = pick(names);
    const pieces = [
      `fn func_${name}`, `fn rec func_${name}`, `let func_${name}`, `let rec func_${name}`, `fn func_${name} (x: int)`, `let func_${name} =`, `let rec func_${name} (x: int) : int =`,
      `fn func_${pick(names)}`, `fn  func_${name}`, `fnfunc_${name}`, ` fn func_${name}`, `fn func_${name}\t`,
      "{", " {", "{ ", "", "", " =", "  x =", "x", "  returns int", "(* fn func_f *)", `(* let func_${name} = *)`, `"fn func_${name}"`, "(*", "*)", "  \"{\"",
      ...spaces.map(space => `${space}x`), ...spaces.map(space => `${space}${space}`), ...spaces,
    ];
    const text = Array.from({ length: 1 + next(8) }, () => pick(pieces)).join("\n");
    const earlier = earlierDefinesBody(text, name);
    assert.equal(definesBody(blankFStar(text).split("\n"), name), earlier, JSON.stringify({ text, name }));
    if (earlier) defined++;
  }
  assert.ok(defined > 2_000, `${defined} modules defined their body`);
});

test("isSpace is \\s on every UTF-16 code unit", () => {
  for (let code = 0; code <= 0xffff; code++) {
    const c = String.fromCharCode(code);
    assert.equal(isSpace(c), /\s/.test(c), `U+${code.toString(16).padStart(4, "0")}`);
  }
  assert.equal(isSpace(""), false);
  assert.equal(isSpace("  "), false);
});

test("definesBody reads a fn's signature lines in every white space, and a brace right after the head, as the regular expressions did", () => {
  const near = ["\u200b", "\u0085", "\u180e", "x", "{", ""];
  for (const space of [...spaces.filter(c => c.length === 1 && /\s/.test(c)), "\n", ...near]) {
    for (const lines of [
      ["fn func_f", `${space}x`, "{"], ["fn func_f", `${space}${space}`, "{"], ["fn func_f", `${space}`, "{"], ["fn func_f", `${space}x`, `${space}y`, "{"],
      ["fn func_f", "{"], ["fn func_f", "x", "{"], ["fn rec func_f", "{"], ["fn func_f", "", "{"], [`fn func_f`, `  x`, "{", "fn func_f", "{"],
    ]) {
      const text = lines.join("\n");
      assert.equal(definesBody(blankFStar(text).split("\n"), "f"), earlierDefinesBody(text, "f"), JSON.stringify(text));
    }
  }
});
