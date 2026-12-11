import assert from "node:assert/strict";
import { test } from "node:test";

import { readLine, splitOutput } from "../src/readers/fstar-rules.ts";

// The domain's edges, which the proof can't state: it counts a text in code points, Node in UTF-16 code units, and a
// lone surrogate has no code point. Each rule here is compared with the regular expression it replaces, F*'s own forms.
const verifiedForm = /^Verified (module|i'face \(or impl\+i'face\)): (\S+)$/;
const errorsForm = /^(?:(1) error was|([2-9]|[1-9][0-9]{1,14}) errors were) reported \(see above\)$/;

/** What the regular expressions read `line` as: the reading readers/fstar.ts gave before these rules. */
function byForms(line: string): { kind: string; name: string; iface: boolean; count: number } {
  if (line === "") return { kind: "blank", name: "", iface: false, count: 0 };
  if (line.startsWith("{")) return { kind: "issue", name: "", iface: false, count: 0 };
  const verified = verifiedForm.exec(line);
  if (verified !== null) return { kind: "verified", name: verified[2]!, iface: verified[1] !== "module", count: 0 };
  const errors = errorsForm.exec(line);
  if (errors !== null) return { kind: "errors", name: "", iface: false, count: Number(errors[1] ?? errors[2]) };
  if (line === "All verification conditions discharged successfully") return { kind: "errors", name: "", iface: false, count: 0 };
  return { kind: "unread", name: "", iface: false, count: 0 };
}

/** Mulberry32, seeded so a failure can be run again: a number below `n` at each call. */
function generator(seed: number): (n: number) => number {
  let state = seed >>> 0;
  return n => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}

/** Lines near F*'s forms: a head, then up to three parts. */
function lines(seed: number, count: number): string[] {
  const next = generator(seed);
  const heads = ["", "Verified module: ", "Verified i'face (or impl+i'face): ", "Verified module:", "Verified i'face: ", "{", " {", "1 error was reported (see above)",
    "All verification conditions discharged successfully", "0", "1", "2", "9", "10", "01", "123456789012345", "1234567890123456", "999999999999999"];
  const parts = ["", " errors were reported (see above)", " error was reported (see above)", "M", "Func_pay", " ", "\t", "\u00a0", "\u2003", "\u3000", "\ufeff", "\u200b",
    "\r", "\n", "\v", "😀", "\ud800", "\udfff", "é", "(12 milliseconds)", "{", "\"", "0", "7"];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    let line = heads[next(heads.length)]!;
    const more = next(4);
    for (let j = 0; j < more; j++) line += parts[next(parts.length)]!;
    out.push(line);
  }
  return out;
}

test("the line rule reads 100,000 lines near F*'s forms as the regular expressions do, lone surrogates and astral characters included", () => {
  for (const line of lines(69, 100_000)) assert.deepEqual(readLine(line), byForms(line), JSON.stringify(line));
});

test("the split gives what JavaScript's split at \\r?\\n gives, on 100,000 texts of line feeds, carriage returns and other characters", () => {
  const characters = ["\r", "\n", "a", " ", "{", "😀", "\ud800", "\r\n"];
  const next = generator(1969);
  for (let i = 0; i < 100_000; i++) {
    let text = "";
    const length = next(9);
    for (let j = 0; j < length; j++) text += characters[next(characters.length)]!;
    assert.deepEqual(splitOutput(text), text.split(/\r?\n/), JSON.stringify(text));
  }
});
