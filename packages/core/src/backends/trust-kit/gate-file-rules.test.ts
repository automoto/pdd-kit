import assert from "node:assert/strict";
import { test } from "node:test";

import {
  gateStanding,
  lineEndingsAside,
  looksRetired,
  servesBackend,
  spotAuditMissing,
  spotCrCrLfCurrent,
  spotCrlfCurrent,
  spotCurrent,
  spotGateMissing,
  spotLeftover,
  spotLineEndings,
  spotLoneCrStale,
  spotNoFilesMissing,
  spotRetiredCallNotLast,
  spotRetiredCrInObject,
  spotRetiredEmptyRelease,
  spotRetiredObject,
  spotRetiredOtherComment,
  spotRetiredOtherFirstLine,
  spotRetiredQuoted,
  spotServesEarlier,
  spotServesEarlierNotVerus,
  spotServesMidLine,
  spotServesNamed,
  spotServesOwnLine,
  spotServesSecondLine,
  spotServesTrimmed,
  spotServesWholeName,
  spotStale,
  spotUnserved,
  type CommittedFile,
} from "./gate-file-rules.ts";

// The spot functions sit in gate-file-rules.ts, beside the pure helpers their contracts name: lsc 0.6.6 writes an
// imported function's contract into this module with those helpers unqualified and undeclared, so it can't build here.
// Each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: stale_gate_current
//@ skip
//@ ensures \result === "current"
export function refuteStaleCurrent(): string {
  return spotStale();
}

// pdd_refute: lone_cr_current
//@ skip
//@ ensures \result === "current"
export function refuteLoneCrCurrent(): string {
  return spotLoneCrStale();
}

// pdd_refute: no_files_current
//@ skip
//@ ensures \result === "current"
export function refuteNoFilesCurrent(): string {
  return spotNoFilesMissing();
}

// pdd_refute: retired_current
//@ skip
//@ ensures \result === "current"
export function refuteRetiredCurrent(): string {
  return spotLeftover();
}

// pdd_refute: unserved_current
//@ skip
//@ ensures \result === "current"
export function refuteUnservedCurrent(): string {
  return spotUnserved();
}

// pdd_refute: missing_audit_stale
//@ skip
//@ ensures \result === "stale"
export function refuteMissingAuditStale(): string {
  return spotAuditMissing().state;
}

// pdd_refute: crcrlf_stale
//@ skip
//@ ensures \result === "stale"
export function refuteCrCrLfStale(): string {
  return spotCrCrLfCurrent();
}

// pdd_refute: whole_name_served
//@ skip
//@ ensures \result === true
export function refuteWholeNameServed(): boolean {
  return spotServesWholeName();
}

// pdd_refute: own_line_served
//@ skip
//@ ensures \result === true
export function refuteOwnLineServed(): boolean {
  return spotServesOwnLine();
}

// pdd_refute: earlier_serves_verus
//@ skip
//@ ensures \result === true
export function refuteEarlierServesVerus(): boolean {
  return spotServesEarlierNotVerus();
}

// pdd_refute: trimmed_not_served
//@ skip
//@ ensures \result === false
export function refuteTrimmedNotServed(): boolean {
  return spotServesTrimmed();
}

// pdd_refute: object_not_retired
//@ skip
//@ ensures \result === false
export function refuteObjectNotRetired(): boolean {
  return spotRetiredObject();
}

// pdd_refute: empty_release_retired
//@ skip
//@ ensures \result === true
export function refuteEmptyReleaseRetired(): boolean {
  return spotRetiredEmptyRelease();
}

// pdd_refute: cr_in_object_retired
//@ skip
//@ ensures \result === true
export function refuteCrInObjectRetired(): boolean {
  return spotRetiredCrInObject();
}

test("each spot gives the answer its contract proves", () => {
  assert.equal(spotCurrent(), "current");
  assert.equal(spotCrlfCurrent(), "current");
  assert.equal(spotLeftover(), "leftover");
  assert.deepEqual(spotGateMissing(), { state: "missing", missing: 0 });
  assert.equal(spotUnserved(), "unserved");
  assert.deepEqual(spotAuditMissing(), { state: "missing", missing: 1 });
  assert.equal(spotNoFilesMissing(), "missing");
  assert.equal(spotStale(), "stale");
  assert.equal(spotLoneCrStale(), "stale");
  assert.equal(spotCrCrLfCurrent(), "current");
  assert.equal(spotLineEndings(), "x\ny\n\rz");
  assert.equal(spotServesNamed(), true);
  assert.equal(spotServesTrimmed(), true);
  assert.equal(spotServesWholeName(), false);
  assert.equal(spotServesOwnLine(), false);
  assert.equal(spotServesEarlier(), true);
  assert.equal(spotServesEarlierNotVerus(), false);
  assert.equal(spotRetiredQuoted(), true);
  assert.equal(spotRetiredObject(), true);
  assert.equal(spotRetiredOtherComment(), false);
  assert.equal(spotRetiredEmptyRelease(), false);
  assert.equal(spotRetiredCrInObject(), false);
  assert.equal(spotServesSecondLine(), true);
  assert.equal(spotServesMidLine(), false);
  assert.equal(spotRetiredOtherFirstLine(), false);
  assert.equal(spotRetiredCallNotLast(), false);
});

test("each rule meets its contract, read as JavaScript, on lone surrogates, astral characters, CR and LF", () => {
  // The contracts' spec functions, as JavaScript over UTF-16 units; a natural subtraction stops at 0, as Lean's does.
  const sub = (a: number, b: number) => Math.max(0, a - b);
  const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
  const charOf = (t: string, m: number) => t.slice(m, m + 1);
  const isTrimmed = (c: string) => c.length === 1 && c.trim() === "";
  const isLineBreak = (c: string) => c === "\n" || c === "\r" || c === "\u2028" || c === "\u2029";
  const crlfAsLf = (t: string, i: number): string => i >= t.length ? "" : t.slice(i, i + 2) === "\r\n" ? "\n" + crlfAsLf(t, i + 2) : t.slice(i, i + 1) + crlfAsLf(t, i + 1);
  const holdsWritten = (file: CommittedFile) => file.found && crlfAsLf(file.text, 0) === file.written;
  const servesAt = (t: string, i: number) => (i === 0 || charOf(t, i - 1) === "\n") && t.slice(i, i + 27) === "// pdd-kit trust gate for: ";
  const trimmedEndOf = (t: string, i: number): number => i === 0 ? 0 : isTrimmed(charOf(t, i - 1)) ? trimmedEndOf(t, i - 1) : i;
  const lineStartOf = (t: string, i: number): number => i === 0 ? 0 : charOf(t, i - 1) === "\n" ? i : lineStartOf(t, i - 1);
  const joined = (parts: string[], most: number) => {
    const all = [""];
    let level = [""];
    for (let count = 1; count <= most; count++) {
      level = level.flatMap(text => parts.map(part => text + part));
      all.push(...level);
    }
    return all;
  };
  const high = String.fromCharCode(0xd800);
  const low = String.fromCharCode(0xdc00);

  for (const text of joined(["a", "\r", "\n", "\u{1F600}", high, low], 5)) assert.equal(lineEndingsAside(text), crlfAsLf(text, 0), JSON.stringify(text));

  const kinds: CommittedFile[] = [
    { found: false, text: "", written: "g\n" },
    { found: true, text: "g\r\n", written: "g\n" },
    { found: true, text: `${high}\r`, written: `${high}\n` },
    { found: true, text: "\u{1F600}\r\r\n", written: "\u{1F600}\r\n" },
    { found: true, text: low, written: high },
  ];
  for (const files of joined(kinds.map((_, k) => String(k)), 2).map(code => [...code].map(k => kinds[Number(k)]!))) {
    for (const [gateFound, serves, retired] of [[false, false, false], [true, false, true], [true, true, false], [true, true, true]] as const) {
      const got = gateStanding(gateFound, serves, retired, files);
      const all = (k: number) => range(0, k).every(j => holdsWritten(files[j]!));
      const reading = JSON.stringify({ gateFound, serves, retired, files });
      assert.equal(got.state === "current", gateFound && serves && !retired && files.length >= 1 && all(files.length), reading);
      assert.equal(got.state === "leftover", gateFound && serves && retired && files.length >= 1 && all(files.length), reading);
      assert.equal(got.state === "unserved", gateFound && !serves, reading);
      assert.equal(got.state === "stale", gateFound && serves && range(0, files.length).some(k => files[k]!.found && !holdsWritten(files[k]!) && all(k)), reading);
      assert.equal(got.state === "missing", !gateFound || (serves && (files.length === 0 || range(0, files.length).some(k => !files[k]!.found && all(k)))), reading);
      if (got.state === "missing" && gateFound) assert.ok((files.length === 0 && got.missing === 0) || (got.missing < files.length && !files[got.missing]!.found && all(got.missing)), reading);
      else assert.equal(got.missing, 0, reading);
    }
  }

  // The serves rule's two clauses: with no serves line, the earlier gate's word; otherwise a name between commas on the first one.
  const served = (t: string, backend: string) => {
    const s = range(0, t.length).find(i => servesAt(t, i));
    if (s === undefined) return ["lemmascript", "pulse-c", "pulse-csharp"].includes(backend) && range(0, t.length).some(m => t.slice(m, m + 15) === "trustGateModule");
    const n = s + 27;
    return range(n, t.length).some(p => range(n, p + 1).every(m => charOf(t, m) !== "\n") && t.slice(p, p + backend.length) === backend
      && range(n, p + 1).some(a => (a === n || charOf(t, a - 1) === ",") && range(a, p).every(m => isTrimmed(charOf(t, m))))
      && range(p + backend.length, t.length + 1).some(z => (z === t.length || charOf(t, z) === "," || charOf(t, z) === "\n") && range(p + backend.length, z).every(m => isTrimmed(charOf(t, m)) && charOf(t, m) !== "\n")));
  };
  const backends = ["lemmascript", "pulse-c", "pulse-csharp", "verus"];
  // Every UTF-16 unit trim takes off, as Node reads it, and some it keeps.
  const trimmedUnits = Array.from({ length: 0x10000 }, (_, code) => String.fromCharCode(code)).filter(c => c.trim() === "");
  assert.equal(trimmedUnits.length, 25);
  const around = [...trimmedUnits, "\u0085", "\u180e", "\u200b", ",", "a", high, low, "\u{1F600}"];
  const gates = [
    ...joined(["// pdd-kit trust gate for: ", "\n", "\r", ",", " ", "\u00a0", "verus", "pulse-c", "pulse-csharp", "trustGateModule", high, "\u{1F600}"], 3),
    ...around.flatMap(c => [`// pdd-kit trust gate for: ${c}verus${c}`, `// pdd-kit trust gate for: verus${c}x`, `// pdd-kit trust gate for: pulse-c,${c}pulse-csharp${c},verus`]),
  ];
  for (const t of gates) for (const backend of backends) assert.equal(servesBackend(t, backend), served(t, backend), JSON.stringify({ t, backend }));

  const call = "process.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, ";
  const looks = (t: string) => {
    const w = trimmedEndOf(t, t.length);
    const l = lineStartOf(t, w);
    return t.slice(0, 28) === "// Verus's trust account of " && (
      (l + 81 <= w && t.slice(l, l + 77) === `${call}"` && t.slice(sub(w, 3), w) === "\");" && range(l + 77, sub(w, 3)).every(m => charOf(t, m) !== "\""))
      || (t.slice(l, l + 88) === `${call}{"version":"` && t.slice(sub(w, 3), w) === "});" && range(l + 89, w).some(g => g + 4 <= w && charOf(t, g) === "\""
        && range(l + 88, g).every(m => charOf(t, m) !== "\"") && range(g + 1, sub(w, 3)).every(m => !isLineBreak(charOf(t, m))))));
  };
  let checked = 0;
  let positive = 0;
  for (const head of ["// Verus's trust account of x\n", "// Verus's trust account of \n", "// Verus's trust account of", `// Verus's trust account of ${high}\n${call}"1");\n`]) {
    for (const tail of joined(["\"", "1", "\");", "{\"version\":\"", "});", "\n", "\r", " ", "\u2028", "\u2029", high, "\u{1F600}"], 3)) {
      for (const t of [head + call + tail, head + call + tail + "\t\n", `${head}${call}"1");\n${tail}`, `${head}${call}{"version":"1"${tail}});`]) {
        assert.equal(looksRetired(t), looks(t), JSON.stringify(t));
        if (looks(t)) positive++;
        checked++;
      }
    }
  }
  assert.ok(positive > 100 && checked > positive, `${positive} of ${checked}`);
});

test("a serves line holding a million spaces, or a name 200,000 times over with no comma, is read in one pass", () => {
  const spaces = `// pdd-kit trust gate for: ${" ".repeat(1_000_000)}verus`;
  assert.equal(servesBackend(spaces, "verus"), true);
  assert.equal(servesBackend(spaces, "pulse-c"), false);
  const repeated = `// pdd-kit trust gate for: ${"verus ".repeat(200_000)}x`;
  assert.equal(servesBackend(repeated, "verus"), false);
});
