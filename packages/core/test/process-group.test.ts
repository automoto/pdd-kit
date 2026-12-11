import "./support/setup.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  currentProcessGroupId,
  isSafeProcessGroupId,
  isValidPositivePid,
  killProcessTree,
  maxPosixPid,
  parseLinuxStatPgrp,
  signalProcessGroup,
  stopChildProcessGroup,
} from "../src/process-group.ts";
import { rawProcessGroupKills, rawShellGroupKills } from "./support/process-group-kills.ts";

const root = join(import.meta.dirname, "..", "..", "..");

function withMockedKill(
  t: { after(fn: () => void): void },
  impl: (pid: number, signal?: NodeJS.Signals | number) => boolean = () => true,
) {
  const calls: Array<{ pid: number; signal: NodeJS.Signals | number | undefined }> = [];
  const original = process.kill;
  process.kill = ((pid: number, signal?: NodeJS.Signals | number) => {
    calls.push({ pid, signal });
    return impl(pid, signal);
  }) as typeof process.kill;
  t.after(() => { process.kill = original; });
  return calls;
}

const ownPgid = currentProcessGroupId();

function safePid(preferred: number): number {
  let candidate = preferred;
  while (candidate === process.pid || candidate === ownPgid) candidate++;
  return candidate;
}

const invalidGroupPids: readonly unknown[] = [
  undefined,
  null,
  "",
  "123",
  true,
  false,
  {},
  0,
  -0,
  1,
  -1,
  -2,
  -12345,
  NaN,
  Infinity,
  -Infinity,
  0.5,
  -0.5,
  1.5,
  2.5,
  0x8000_0000,
  0xffff_ffff,
  2 ** 32,
  2 ** 32 + 1,
  2 ** 32 + process.pid,
  Number.MAX_SAFE_INTEGER,
  process.pid,
  ...(ownPgid !== undefined ? [ownPgid] : []),
];

test("parseLinuxStatPgrp gives the stat reader's group, and undefined for a line that names none", () => {
  assert.equal(parseLinuxStatPgrp("2187003 (node) R 2186988 2186988 2186988 0"), 2186988);
  assert.equal(parseLinuxStatPgrp("42 (node) S 10 0 10 0"), undefined);
});

test("isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids", () => {
  for (const pid of invalidGroupPids) {
    assert.equal(isSafeProcessGroupId(pid), false, `expected unsafe pid to be refused: ${String(pid)}`);
  }
  const low = safePid(2);
  const mid = safePid(12_345);
  const high = maxPosixPid === process.pid || maxPosixPid === ownPgid ? maxPosixPid - 1 : maxPosixPid;
  for (const pid of [low, mid, high]) {
    assert.equal(isSafeProcessGroupId(pid), true, `expected valid pid to be accepted: ${pid}`);
  }
  if (process.platform === "linux") {
    assert.ok(ownPgid !== undefined && Number.isInteger(ownPgid) && ownPgid >= 1, "reads Linux pgrp from /proc/self/stat");
  }
});

test("isValidPositivePid accepts [1, 0x7fffffff] and refuses 0, negatives, non-integers, and int32 wraps", () => {
  for (const bad of [undefined, null, "1", 0, -0, -1, -123, NaN, Infinity, -Infinity, 0.5, 1.5, 0x8000_0000, 2 ** 32, 2 ** 32 + 1, Number.MAX_SAFE_INTEGER]) {
    assert.equal(isValidPositivePid(bad), false, `expected invalid positive pid: ${String(bad)}`);
  }
  for (const good of [1, 2, 12_345, maxPosixPid]) {
    assert.equal(isValidPositivePid(good), true, `expected valid positive pid: ${good}`);
  }
});

test("signalProcessGroup refuses unsafe pids without calling process.kill, signals -pid for valid pids, and propagates OS errors", t => {
  const calls = withMockedKill(t);
  for (const pid of invalidGroupPids) {
    for (const sig of [0, "SIGTERM", "SIGKILL"] as const) {
      assert.throws(() => signalProcessGroup(pid as number | undefined, sig), RangeError, `refuses ${String(pid)} (${String(sig)})`);
    }
  }
  assert.deepEqual(calls, [], "process.kill is never called for any unsafe pid");

  const low = safePid(2);
  const normal = safePid(42_424);
  const high = maxPosixPid === process.pid || maxPosixPid === ownPgid ? maxPosixPid - 1 : maxPosixPid;
  signalProcessGroup(low, 0);
  signalProcessGroup(normal, "SIGTERM");
  signalProcessGroup(high, "SIGKILL");
  assert.deepEqual(calls, [
    { pid: -low, signal: 0 },
    { pid: -normal, signal: "SIGTERM" },
    { pid: -high, signal: "SIGKILL" },
  ]);
});

test("signalProcessGroup propagates ESRCH and EPERM from process.kill for valid pids", t => {
  const target = safePid(54_321);
  for (const code of ["ESRCH", "EPERM"] as const) {
    const calls = withMockedKill(t, () => {
      throw Object.assign(new Error(code), { code });
    });
    assert.throws(() => signalProcessGroup(target, "SIGTERM"), { code });
    assert.deepEqual(calls, [{ pid: -target, signal: "SIGTERM" }]);
  }
});

test("stopChildProcessGroup refuses numeric invalid pids without calling process.kill or child.kill, and snapshots child.pid once", t => {
  const pkCalls = withMockedKill(t);
  for (const pid of invalidGroupPids) {
    for (const ownGroup of [true, false]) {
      if (!ownGroup && pid === undefined) continue;
      let childKills = 0;
      stopChildProcessGroup({ pid: pid as number | undefined, kill: () => { childKills++; return true; } }, "SIGKILL", ownGroup);
      assert.equal(childKills, 0, `ownGroup=${ownGroup} must not fall back to child.kill for ${String(pid)}`);
    }
  }
  assert.deepEqual(pkCalls, [], "process.kill is never called for any unsafe child.pid");

  // Windows (ownGroup=false) allows undefined pid (Node no-op on unspawned ChildProcess) and valid pids via child.kill.
  const winValid = safePid(23_456);
  const winSignals: Array<NodeJS.Signals | number | undefined> = [];
  stopChildProcessGroup({ pid: undefined, kill: s => { winSignals.push(s); return false; } }, "SIGKILL", false);
  stopChildProcessGroup({ pid: winValid, kill: s => { winSignals.push(s); return true; } }, "SIGKILL", false);
  assert.deepEqual(winSignals, ["SIGKILL", "SIGKILL"]);
  assert.deepEqual(pkCalls, [], "Windows path never calls process.kill");

  // POSIX (ownGroup=true) with valid pid signals -pid and skips child.kill on success.
  const posixValid = safePid(34_567);
  let posixChildKills = 0;
  stopChildProcessGroup({ pid: posixValid, kill: () => { posixChildKills++; return true; } }, "SIGKILL", true);
  assert.deepEqual(pkCalls, [{ pid: -posixValid, signal: "SIGKILL" }]);
  assert.equal(posixChildKills, 0);

  // TOCTOU getter that mutates child.pid from a valid pid to 1 between reads still uses the first snapshot only.
  const toctouValid = safePid(45_678);
  let reads = 0;
  const toctouChild = {
    get pid() { return reads++ === 0 ? toctouValid : 1; },
    kill: () => { throw new Error("unexpected fallback"); },
  };
  stopChildProcessGroup(toctouChild, "SIGKILL", true);
  assert.equal(reads, 1, "child.pid is read once");
  assert.deepEqual(pkCalls.at(-1), { pid: -toctouValid, signal: "SIGKILL" });
});

test("stopChildProcessGroup falls back to child.kill on POSIX only when process.kill fails with an OS error for a valid pid", t => {
  const target = safePid(65_432);
  const pkCalls = withMockedKill(t, () => {
    throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  });
  const ckSignals: Array<NodeJS.Signals | number | undefined> = [];
  stopChildProcessGroup({ pid: target, kill: s => { ckSignals.push(s); return true; } }, "SIGKILL", true);
  assert.deepEqual(pkCalls, [{ pid: -target, signal: "SIGKILL" }]);
  assert.deepEqual(ckSignals, ["SIGKILL"]);
});

// killProcessTree signals a group and single processes; the same refusals hold: no group of an unsafe id, and never init
// (1), group 0 or this process. A real process tree's ending is tested in mutate-runs.test.ts.
test("killProcessTree refuses unsafe child pids without calling process.kill or child.kill, and stops, then kills, a valid group", { skip: process.platform === "win32" ? "POSIX process groups" : false }, t => {
  const pkCalls = withMockedKill(t);
  for (const pid of invalidGroupPids) {
    let childKills = 0;
    killProcessTree({ pid: pid as number | undefined, kill: () => { childKills++; return true; } });
    assert.equal(childKills, 0, `no fallback to child.kill for ${String(pid)}`);
  }
  assert.equal(pkCalls.length, 0, "process.kill is never called for any unsafe child.pid");
  // A group that no process leads any more has no process listed under it: it is stopped and killed, nothing else.
  const valid = safePid(2_000_000_001);
  killProcessTree({ pid: valid, kill: () => { throw new Error("unexpected fallback"); } });
  assert.deepEqual(pkCalls, [{ pid: -valid, signal: "SIGSTOP" }, { pid: -valid, signal: "SIGKILL" }]);
  assert.ok(pkCalls.every(call => call.pid !== 0 && call.pid !== 1 && call.pid !== -1 && call.pid !== process.pid), "never init, group 0 or this process");
});

test("the static scan flags raw process-group and unsafe-pid process.kill call forms, and leaves safe single-pid calls", () => {
  const bad: Record<string, string> = {
    "direct unary minus": 'process.kill(-pid, "SIGTERM");',
    "non-null unary minus": 'process.kill(-child.pid!, "SIGKILL");',
    "computed property": 'process["kill"](-pid, "SIGTERM");',
    "optional call": 'process?.kill?.(-pid, "SIGTERM");',
    "globalThis.process": 'globalThis.process.kill(-pid, "SIGTERM");',
    "destructured kill": 'const { kill } = process;\nkill(-pid, "SIGTERM");',
    "aliased kill": 'const stop = process.kill;\nstop(-pid, "SIGKILL");',
    "imported kill from node:process": 'import { kill } from "node:process";\nkill(-pid, "SIGTERM");',
    "imported namespace from process": 'import * as proc from "process";\nproc.kill(-pid, "SIGTERM");',
    "kill.call": 'process.kill.call(process, -pid, "SIGTERM");',
    "kill.apply": 'process.kill.apply(process, [-pid, "SIGTERM"]);',
    "kill.bind inline": 'process.kill.bind(process)(-pid, "SIGTERM");',
    "kill.bind aliased": 'const k = process.kill.bind(process);\nk(-pid, "SIGTERM");',
    "Reflect.apply": 'Reflect.apply(process.kill, process, [-pid, "SIGTERM"]);',
    "negated variable": 'const group = -pid;\nprocess.kill(group, "SIGKILL");',
    "zero literal": 'process.kill(0, "SIGTERM");',
    "one literal": 'process.kill(1, "SIGKILL");',
    "minus-one literal": 'process.kill(-1, "SIGTERM");',
    "NaN literal": 'process.kill(NaN, "SIGKILL");',
    "undefined literal": 'process.kill(undefined as any, "SIGKILL");',
    "zero minus pid": 'process.kill(0 - pid, "SIGKILL");',
    "times minus one": 'process.kill(pid * -1, "SIGKILL");',
    "times unsafe variable": 'const sign = -1;\nprocess.kill(sign * pid, "SIGKILL");',
    "overflow literal": 'process.kill(4294967297, "SIGKILL");',
    "conditional unsafe branch": 'process.kill(ok ? pid : -pid, "SIGTERM");',
  };
  assert.deepEqual(
    Object.entries(bad).filter(([, code]) => rawProcessGroupKills("a.ts", code).length === 0).map(([name]) => name),
    [],
    "each tested raw negative-pid or unsafe-pid process.kill form is caught",
  );

  const fine: Record<string, string> = {
    "guarded helper call": 'signalProcessGroup(pid, "SIGTERM");',
    "positive liveness probe": 'process.kill(pid, 0);',
    "self signal": 'process.kill(process.pid, "SIGTERM");',
    "unrelated kill method": 'child.kill("SIGKILL");',
    "string mentioning process.kill": 'const note = "process.kill(-1, SIGTERM)";',
    "comment mentioning process.kill": '// process.kill(-pid, "SIGKILL")',
  };
  assert.deepEqual(
    Object.entries(fine).filter(([, code]) => rawProcessGroupKills("a.ts", code).length > 0).map(([name]) => name),
    [],
    "safe single-process calls and non-code text are not flagged",
  );
});

test("the shell scan flags tested negative-pid and literal 0/1 shell kill forms, and leaves positive single-pid probes", () => {
  const bad: Record<string, string> = {
    "kill -- -pgid": 'kill -- -"$pgid"\n',
    "kill -TERM -- -pgid": 'kill -TERM -- -"$pgid"\n',
    "kill -9 -1": 'kill -9 -1\n',
    "kill -TERM -pgid": 'kill -TERM -"$pgid"\n',
    "kill -s KILL -pgid": 'kill -s KILL -"$pgid"\n',
    "kill --signal=TERM -pgid": 'kill --signal=TERM -"$pgid"\n',
    "builtin kill -- -pgid": 'builtin kill -- -"$pgid"\n',
    "sudo kill -9 -1": 'sudo -n kill -9 -1\n',
    "sudo -u root kill -TERM -1": 'sudo -u root kill -TERM -1\n',
    "env var kill -- -pgid": 'env FOO=1 kill -- -"$pgid"\n',
    "kill -1 alone": 'kill -1\n',
    "kill 0": 'kill 0\n',
    "kill -TERM 0": 'kill -TERM 0\n',
    "kill -9 1": 'kill -9 1\n',
  };
  assert.deepEqual(
    Object.entries(bad).filter(([, code]) => rawShellGroupKills("a.sh", code).length === 0).map(([name]) => name),
    [],
    "each tested unsafe shell kill form is caught",
  );

  const fine: Record<string, string> = {
    "kill -0 positive pid": 'kill -0 "$2" 2>/dev/null\n',
    "kill background job": 'kill "$job" 2>/dev/null || true\n',
    "kill self": 'kill -TERM "$$"\n',
    "kill -l": 'kill -l\n',
  };
  assert.deepEqual(
    Object.entries(fine).filter(([, code]) => rawShellGroupKills("a.sh", code).length > 0).map(([name]) => name),
    [],
    "safe shell single-pid kills are not flagged",
  );
});

test("packages/core/src/process-group.ts is the sole tracked JS/TS file calling process.kill with a negated or unsafe pid, and no tracked shell script uses kill -- -PGID", () => {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean).sort();
  const jsFiles = tracked.filter(file => /\.(ts|mts|mjs|js)$/.test(file));
  assert.ok(jsFiles.length > 100 && jsFiles.includes("packages/core/src/process-group.ts"), "scans tracked JS/TS files in the repo");

  const jsViolations = jsFiles
    .filter(file => file !== "packages/core/src/process-group.ts")
    .flatMap(file => rawProcessGroupKills(file, readFileSync(join(root, file), "utf8")));
  assert.deepEqual(jsViolations, []);

  const shFiles = tracked.filter(file => file.endsWith(".sh"));
  const shViolations = shFiles.flatMap(file => rawShellGroupKills(file, readFileSync(join(root, file), "utf8")));
  assert.deepEqual(shViolations, []);
});
