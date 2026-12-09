import { readFileSync } from "node:fs";

/**
 * Maximum signed 32-bit POSIX `pid_t`. Node.js passes PIDs through V8 `ToInt32` to libuv `uv_kill(int, int)`, so
 * larger JS integers wrap: `-(2 ** 32)` becomes `0` (own process group) and `-(2 ** 32 + 1)` becomes `-1` (every
 * process this user can signal).
 */
export const maxPosixPid = 0x7fff_ffff;

/**
 * Parses the POSIX process group ID (`pgrp`, field 5 — the third token after the closing `)` of `comm`) from the
 * contents of Linux `/proc/self/stat`, or returns `undefined` if malformed or out of range.
 */
export function parseLinuxStatPgrp(stat: string): number | undefined {
  const close = stat.lastIndexOf(")");
  if (close < 0) return undefined;
  const token = stat.slice(close + 1).trimStart().split(/\s+/, 3)[2];
  if (!token || !/^\d+$/.test(token)) return undefined;
  const pgrp = Number(token);
  return Number.isInteger(pgrp) && pgrp >= 1 && pgrp <= maxPosixPid ? pgrp : undefined;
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
  if (typeof pid !== "number" || !Number.isInteger(pid)) return false;
  if (pid < 2 || pid > maxPosixPid) return false;
  if (pid === process.pid) return false;
  const own = currentProcessGroupId();
  if (own !== undefined && pid === own) return false;
  return true;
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
