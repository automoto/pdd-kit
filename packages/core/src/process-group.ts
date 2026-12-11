import { readdirSync, readFileSync } from "node:fs";

import { isSafeGroupId } from "./process-group-rules.ts";
import { statGroupId } from "./process-stat-rules.ts";
import { programAt, spawnProgramSync } from "./program-launch.ts";
import { readProcessList } from "./readers/process-list.ts";

/**
 * Maximum signed 32-bit POSIX `pid_t`. Node.js passes PIDs through V8 `ToInt32` to libuv `uv_kill(int, int)`, so
 * larger JS integers wrap: `-(2 ** 32)` becomes `0` (own process group) and `-(2 ** 32 + 1)` becomes `-1` (every
 * process this user can signal).
 */
export const maxPosixPid = 0x7fff_ffff;

/**
 * Parses the POSIX process group ID (`pgrp`, field 5 — the third token after the closing `)` of `comm`) from the
 * contents of Linux `/proc/self/stat`, or returns `undefined` when that token is missing or isn't ASCII digits that
 * spell a number from 1 to `0x7fffffff`.
 */
export function parseLinuxStatPgrp(stat: string): number | undefined {
  const pgrp = statGroupId(stat);
  return pgrp === 0 ? undefined : pgrp;
}

/**
 * This process's current POSIX process group ID on Linux, read from `/proc/self/stat`, or `undefined` when unavailable.
 * When `/proc/self/stat` is unreadable or on non-Linux hosts, {@link isSafeProcessGroupId} still rejects `process.pid`.
 */
export function currentProcessGroupId(): number | undefined {
  if (process.platform !== "linux") return undefined;
  try {
    return parseLinuxStatPgrp(readFileSync("/proc/self/stat", "utf8"));
  } catch {
    return undefined;
  }
}

/** Whether `pid` is a valid positive signed 32-bit PID (`[1, 0x7fffffff]`), safe for single-process liveness probes. */
export function isValidPositivePid(pid: unknown): pid is number {
  return typeof pid === "number" && Number.isInteger(pid) && pid >= 1 && pid <= maxPosixPid;
}

/**
 * Whether `pid` is safe to pass negated to `process.kill(-pid, signal)`: a signed 32-bit integer in `[2, 0x7fffffff]`
 * that is neither this process nor its own process group. Rejects `0`, `-0`, `1`, negatives, floats, `NaN`,
 * `±Infinity`, `undefined`, non-numbers, values that wrap in 32-bit `pid_t`, `process.pid`, and the caller's own
 * process group ID.
 */
export function isSafeProcessGroupId(pid: unknown): pid is number {
  // A safe integer, the numbers isSafeGroupId's proof holds for; any other integer is past its 32-bit bound anyway.
  if (typeof pid !== "number" || !Number.isSafeInteger(pid)) return false;
  if (!isSafeGroupId(pid, process.pid, undefined)) return false;
  return isSafeGroupId(pid, process.pid, currentProcessGroupId());
}

/**
 * Sends `signal` to POSIX process group `-pid`, refusing any `pid` that fails {@link isSafeProcessGroupId}. Throws
 * `RangeError` on a refused `pid` without calling `process.kill`. Propagates OS errors (such as `ESRCH` or `EPERM`)
 * from `process.kill` unchanged.
 */
export function signalProcessGroup(pid: number | undefined, signal: NodeJS.Signals | 0): void {
  if (!isSafeProcessGroupId(pid)) {
    throw new RangeError(`Refusing to signal process group for unsafe pid: ${String(pid)}`);
  }
  process.kill(-pid, signal);
}

/**
 * Stops `child` via its POSIX process group when `ownGroup` is true, or directly otherwise. Snapshots `child.pid` once
 * and refuses any numeric invalid PID without calling `process.kill` or `child.kill`. On POSIX, falls back to
 * `child.kill(signal)` only when `process.kill` throws a non-`RangeError` OS error for a validated PID.
 */
export function stopChildProcessGroup(
  child: { readonly pid?: number; kill(signal?: NodeJS.Signals | number): boolean },
  signal: NodeJS.Signals,
  ownGroup: boolean,
): void {
  const pid = child.pid;
  if (ownGroup) {
    if (!isSafeProcessGroupId(pid)) return;
    try {
      signalProcessGroup(pid, signal);
    } catch (error) {
      if (!(error instanceof RangeError)) child.kill(signal);
    }
    return;
  }
  if (pid !== undefined && !isSafeProcessGroupId(pid)) return;
  child.kill(signal);
}

/** Whether `pid` is one process it's safe to signal alone: a valid PID other than init's and this process's own. */
const isSafeProcessId = (pid: number) => isValidPositivePid(pid) && pid >= 2 && pid !== process.pid;

/**
 * Each live process's parent, by its id, as the system lists them now: from /proc on Linux and from `ps` elsewhere;
 * undefined when they can't be listed whole.
 */
function processParents(): Map<number, number> | undefined {
  const parents = new Map<number, number>();
  if (process.platform === "linux") {
    let entries: string[];
    try {
      entries = readdirSync("/proc");
    } catch {
      return undefined;
    }
    for (const entry of entries) {
      if (!/^\d+$/.test(entry)) continue;
      let stat: string;
      try {
        stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      } catch {
        // It ended since the folder was read.
        continue;
      }
      // pid (comm) state ppid pgrp …: the parent is the second field after the name's closing parenthesis.
      const parent = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      if (Number.isInteger(parent)) parents.set(Number(entry), parent);
    }
    return parents;
  }
  // spawnSync reports a failure to start in its result, never by throwing.
  const listed = spawnProgramSync(programAt("/bin/ps"), ["-A", "-o", "pid=", "-o", "ppid="], { encoding: "utf8", timeout: 5_000, windowsHide: true, env: { ...process.env, LC_ALL: "C" } });
  if (listed.error !== undefined || listed.status !== 0) return undefined;
  const { records, unread } = readProcessList(listed.stdout);
  if (unread.length > 0) return undefined;
  for (const { pid, parent } of records) parents.set(pid, parent);
  return parents;
}

/** The descendants of process `root`, by the parent links in `parents`, nearest first. */
function descendantsOf(root: number, parents: ReadonlyMap<number, number>): number[] {
  const children = new Map<number, number[]>();
  for (const [pid, parent] of parents) {
    if (pid === parent) continue;
    const siblings = children.get(parent);
    if (siblings === undefined) children.set(parent, [pid]);
    else siblings.push(pid);
  }
  const found: number[] = [];
  const seen = new Set<number>([root]);
  for (let next = [root]; next.length > 0;) {
    const after: number[] = [];
    for (const pid of next) {
      for (const child of children.get(pid) ?? []) {
        if (seen.has(child)) continue;
        seen.add(child);
        found.push(child);
        after.push(child);
      }
    }
    next = after;
  }
  return found;
}

/** How many times {@link killProcessTree} looks again for processes the tree started before it kills them. */
const treeLooks = 16;

/**
 * Kills `child`'s POSIX process group and every process its members started, wherever that runs now: a tool that runs
 * its commands in process groups of their own, as pdd-kit's own commands do, starts them outside the group, and only
 * their parent links find them, and a SIGKILL to the group alone would leave them running, reparented away. Each is
 * stopped first (SIGSTOP), and the processes are listed again until a look finds none it hadn't, so none of them starts
 * another unseen; then the group and each of them are killed (SIGKILL). Where the processes can't be listed, the group
 * alone is. Refuses, as {@link stopChildProcessGroup} does, a group it isn't safe to signal, and never signals init or
 * this process.
 */
export function killProcessTree(child: { readonly pid?: number; kill(signal?: NodeJS.Signals | number): boolean }): void {
  const pid = child.pid;
  if (!isSafeProcessGroupId(pid)) return;
  const send = (target: number, signal: NodeJS.Signals) => {
    if (!isSafeProcessId(target)) return;
    try {
      process.kill(target, signal);
    } catch {
      // It ended since it was listed.
    }
  };
  try {
    signalProcessGroup(pid, "SIGSTOP");
  } catch {
    // Its leader has ended; what it started is still listed by its links.
  }
  const found: number[] = [];
  const seen = new Set<number>();
  for (let look = 0; look < treeLooks; look++) {
    const parents = processParents();
    if (parents === undefined) break;
    const fresh = descendantsOf(pid, parents).filter(descendant => !seen.has(descendant));
    if (fresh.length === 0) break;
    for (const descendant of fresh) {
      seen.add(descendant);
      found.push(descendant);
      send(descendant, "SIGSTOP");
    }
  }
  stopChildProcessGroup(child, "SIGKILL", true);
  for (const descendant of found) send(descendant, "SIGKILL");
}
