/**
 * Whether the integer `pid` is safe to pass negated to `process.kill(-pid, signal)`: from 2 to 2147483647 (the largest
 * signed 32-bit `pid_t`), not this process (`ownPid`), and not this process's group (`ownGroup`, `undefined` when this
 * process can't read it). The proof covers integers only; the bounds are written so `NaN` is refused too, and the
 * caller refuses every other non-integer before it asks.
 */
export function isSafeGroupId(pid: number, ownPid: number, ownGroup: number | undefined): boolean {
  // The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known
  //@ ensures \result ==> (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup))
  //@ ensures (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup)) ==> \result
  if (!(2 <= pid && pid <= 2147483647)) return false;
  if (pid === ownPid) return false;
  if (ownGroup !== undefined && pid === ownGroup) return false;
  return true;
}
