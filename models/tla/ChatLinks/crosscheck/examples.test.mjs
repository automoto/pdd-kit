import "../../../../packages/core/test/support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { chatLinkSpans, chatReference, parseChatReference } from "../../../../packages/core/src/progress/chat-place.ts";
import { decisionsIn } from "../../../../packages/core/src/progress/decisions.ts";
import { parseRecord, RecordUnreadable } from "../../../../packages/core/src/progress/progress-record.ts";

const place = {
  marker: "pk1234abcd", at: "2026-12-12T09:00:00.000Z",
  sessions: [{ agent: "codex", session: "t:7", call: "c2" }, { agent: "gemini" }],
};
const header = "pdd-chat:pk1234abcd?at=2026-12-12T09%3A00%3A00.000Z";
const reference = `${header}&codex=t%3A7&codex.call=c2&gemini=`;

test("a colon is escaped, an absent session has an empty value, and a call cannot cross an intervening claim", () => {
  assert.equal(chatReference(place), reference);
  assert.deepEqual(parseChatReference(reference), place);
  assert.equal(parseChatReference(`${header}&codex=t%3A7&gemini=&codex.call=c2`), undefined);
  assert.equal(parseChatReference("pdd-chat:codex/t7/pk1234abcd?at=2026-12-12T09:00:00Z"), undefined);
  assert.deepEqual(parseChatReference("pdd-chat:pk1234abcd?at=2026-12-12T09:00:00Z"), { ...place, sessions: [] });
});

test("synthetic noncanonical inputs show why successful parsing does not establish writer provenance", () => {
  const expected = { ...place, sessions: [{ agent: "pi", session: "s", call: "y" }] };
  for (const tail of ["&pi=s&pi.call=x&pi.call=y", "&pi=s&pi.call.extra=y", "&pi=s&pi.call=y?ignored", "&at=bad&pi=s&pi.call=y"]) {
    assert.deepEqual(parseChatReference(header + tail), expected);
    assert.notEqual(chatReference(expected), header + tail);
  }
});

test("a closed bad marker still has a span, but the last valid place supplies the decision", () => {
  const invalid = "[x](pdd-chat:bad)";
  assert.deepEqual(chatLinkSpans(invalid), [{ start: 0, end: 17, reference: "pdd-chat:bad" }]);
  const second = reference.replace("pk1234abcd", "pk1234abce");
  const markdown = `- **Mode.** **Answer:** blue. [a](${reference}) [b](${second}) ${invalid}`;
  assert.deepEqual(decisionsIn(markdown), [{ title: "Mode", text: "**Answer:** blue.", place: { ...place, marker: "pk1234abce" } }]);
});

test("a quick row without chat or with a place reads, but an invalid session rejects the whole record", () => {
  const quick = { step: "quick.checking", at: place.at };
  const base = { version: 1, setup: [], plans: [], quick };
  const read = value => parseRecord(JSON.stringify(value), "synthetic");
  assert.deepEqual(read(base), base);
  const current = { ...base, quick: { ...quick, chat: place } };
  assert.deepEqual(read(current), current);
  const chat = { ...place, sessions: [{ agent: "pi", session: ".hidden" }] };
  assert.throws(() => read({ ...base, quick: { ...quick, chat } }), RecordUnreadable);
});
