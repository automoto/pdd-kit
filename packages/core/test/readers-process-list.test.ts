import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { readProcessList } from "../src/readers/process-list.ts";

test("the process list reader reads each line's process and parent, and leaves unread a line that isn't two ids or a list cut short", () => {
  assert.deepEqual(readProcessList(""), { records: [], unread: [] });
  assert.deepEqual(readProcessList("    1     0\n  412     1\n 9831   412\n"), {
    records: [{ pid: 1, parent: 0 }, { pid: 412, parent: 1 }, { pid: 9831, parent: 412 }],
    unread: [],
  });
  assert.deepEqual(readProcessList(" 412 1\nPID PPID\n 77\n 9831 412 x\n 2147483648 1\n 5 4"), {
    records: [{ pid: 412, parent: 1 }],
    unread: [
      `" 5 4" ends the list without a line break, so it may be cut short`,
      `"PID PPID" isn't a process's id and its parent's`,
      `" 77" isn't a process's id and its parent's`,
      `" 9831 412 x" isn't a process's id and its parent's`,
      `" 2147483648 1" isn't a process's id and its parent's`,
    ],
  });
});
