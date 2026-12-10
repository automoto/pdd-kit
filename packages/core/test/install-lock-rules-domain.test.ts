import assert from "node:assert/strict";
import { test } from "node:test";

import { decimal, isJobName, jobRecordOf, takeover, type JobRecord } from "../src/backends/install-lock-rules.ts";

// The proofs of install-lock-rules.ts read strings as Unicode characters and numbers as integers. Node reads strings as
// UTF-16 code units, and a session is whatever number Windows gives. Every character the rules compare against is
// ASCII, so a character outside the BMP is no digit, no hexadecimal digit, no space and no newline in either reading;
// a lone surrogate has no reading in the proof. These tests read each contract as JavaScript on records built from
// what an install writes, digits, hexadecimal digits, capitals, astral characters and both lone surrogates, and on
// sessions that aren't whole numbers.

const maxSession = 4294967295;
const prefix = "Local\\pdd-kit-install-";

test("jobRecordOf answers as its contract reads in Node, on records with characters outside the BMP and lone surrogates", () => {
  const sessions = ["0", "7", "07", "42", "4294967295", "4294967296", "99999999999", "", "-1", "1.5", "\u{1D7D8}", "\uD800"];
  const names = [
    `${prefix}ab-cd-0123456789abcdef`, `${prefix}0-0-ffffffffffffffff`, `${prefix}ab-cd-0123456789abcde`, `${prefix}ab-cd-0123456789abcdef0`,
    `${prefix}AB-cd-0123456789abcdef`, `${prefix}-cd-0123456789abcdef`, `${prefix}ab--0123456789abcdef`, `${prefix}ab-cd-0123456789abcde\u{1F600}`,
    `${prefix}ab-cd-0123456789abcde\uDC00`, "Local/pdd-kit-install-ab-cd-0123456789abcdef", `${prefix}ab-cd-ef-0123456789abcdef`, "",
  ];
  const tails = ["\n", "", "\n\n", " \n", "\r\n", "\u{1F600}\n"];
  let jobs = 0;
  for (const session of sessions) for (const separator of [" ", "", "  ", "\t"]) for (const name of names) for (const tail of tails) {
    const text = session + separator + name + tail;
    const record = jobRecordOf(text);
    assert.equal(record.kind === 0, text === "", JSON.stringify(text));
    assert.ok(record.kind === 0 || record.kind === 1 || record.kind === 2);
    if (record.kind === 2) {
      jobs++;
      assert.ok(record.session >= 0 && record.session <= maxSession && isJobName(record.name));
      assert.equal(text, decimal(record.session) + " " + record.name + "\n");
    }
    const n = Number(session);
    if (Number.isInteger(n) && n >= 0 && n <= maxSession && isJobName(name) && text === decimal(n) + " " + name + "\n") assert.equal(record.kind, 2, JSON.stringify(text));
  }
  assert.ok(jobs >= 8);
});

test("takeover answers as its contract reads in Node, on sessions that aren't whole numbers and names with lone surrogates", () => {
  const lockPrefix = `${prefix}ab-cd-`;
  const records: JobRecord[] = [{ kind: 0, session: 0, name: "" }, { kind: 1, session: 0, name: "" }, { kind: 3, session: 7, name: `${lockPrefix}0123456789abcdef` }];
  for (const session of [0, 7, 7.5, 8, maxSession, Number.NaN]) {
    for (const name of [`${lockPrefix}0123456789abcdef`, `${prefix}ab-ce-0123456789abcdef`, `${lockPrefix}\uD800`, lockPrefix.slice(0, -1)]) records.push({ kind: 2, session, name });
  }
  for (const record of records) for (const session of [7, 7.5, 8, Number.NaN]) for (const live of [false, true]) {
    const result = takeover(record, lockPrefix, session, live);
    const ours = record.kind === 2 && record.name.slice(0, lockPrefix.length) === lockPrefix;
    assert.ok([0, 1, 2, 3].includes(result));
    assert.equal(result === 2, record.kind !== 0 && (record.kind !== 2 || !ours));
    assert.equal(result === 3, ours && record.session !== session && live);
    assert.equal(result === 1, ours && record.session === session);
    assert.equal(result === 0, record.kind === 0 || (ours && record.session !== session && !live));
  }
});
