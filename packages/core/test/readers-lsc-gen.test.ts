import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { readLscGen } from "../src/readers/lsc-gen.ts";

const nonce = "0123456789abcdef0123456789abcdef";
const wrote = (path: string, text: string) => `${nonce} ${JSON.stringify({ path, bytes: Buffer.from(text).toString("base64") })}`;

test("a captured lsc gen's files, its Generated: lines and a refused change read in the order printed; lsc's other lines are its own", () => {
  const stdout = [wrote("/p/src/a.def.lean", "-- a\n"), "Generated: /p/src/a.def.lean", "lsc's own message", `${nonce} {"denied":"rmSync"}`, ""].join("\n");
  const { records, unread } = readLscGen(stdout, "", nonce);
  assert.deepEqual(unread, []);
  assert.deepEqual(records.map(record => record.kind === "wrote" ? { ...record, bytes: record.bytes.toString("utf8") } : record), [
    { kind: "wrote", path: "/p/src/a.def.lean", bytes: "-- a\n" },
    { kind: "said", path: "/p/src/a.def.lean" },
    { kind: "denied", way: "rmSync" },
  ]);
});

test("a change Node.js's permission model refused reads as denied, by the permission it names", () => {
  const stderr = "Error: Access to this API has been restricted\n  code: 'ERR_ACCESS_DENIED',\n  permission: 'FileSystemWrite',\n";
  assert.deepEqual(readLscGen("", stderr, nonce).records, [{ kind: "denied", way: "a call Node.js's permission model refused (FileSystemWrite)" }]);
});

test("a line of the run's nonce that isn't a file or a refusal is unread, and a line of another nonce is lsc's own", () => {
  const stdout = [`${nonce} not json`, `${nonce} {"path":"/p/x"}`, `${nonce} {"path":"/p/x","bytes":"not base64!"}`, `fedcba9876543210fedcba9876543210 ${JSON.stringify({ path: "/p/y", bytes: "eA==" })}`].join("\n");
  const { records, unread } = readLscGen(stdout, "", nonce);
  assert.deepEqual(records, []);
  assert.equal(unread.length, 3);
});
