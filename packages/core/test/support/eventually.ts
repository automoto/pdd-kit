import type { ChildProcess } from "node:child_process";
import { once, type EventEmitter } from "node:events";
import { access } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";

/**
 * Waits for what a test expects by the event or state that shows it happened, never for a set time. Every wait takes
 * a signal, the test's own `t.signal`, and ends when it aborts, so the only bound on how long a test waits is the
 * runner's per-test timeout: a slow machine makes a test slower, never wrong.
 */
type Waiting = { signal: AbortSignal };

/**
 * `check()`'s first result that holds, checked again after pauses that grow from 1 ms to 50 ms. The signal ends the wait
 * in a check as well as between checks: a check that never settles can't outlast it.
 */
export async function eventually<T>(check: () => T | Promise<T>, { signal }: Waiting): Promise<NonNullable<T>> {
  for (let wait = 1; ; wait = Math.min(wait * 2, 50)) {
    signal.throwIfAborted();
    const result = await untilSettledOrAborted(check, signal);
    if (result) return result;
    await pause(wait, undefined, { signal });
  }
}

/** What `work()` settles to, or the signal's reason once it aborts first, even while `work()` itself is running. */
function untilSettledOrAborted<T>(work: () => T | Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    new Promise<T>(settle => settle(work())).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

/** The arguments of the next `name` event `emitter` emits. */
export const untilEvent = (emitter: EventEmitter, name: string, { signal }: Waiting): Promise<unknown[]> => once(emitter, name, { signal });

/** How `child` ended: its exit code, or the signal that ended it, at once when it already has. */
export async function untilExit(child: ChildProcess, { signal }: Waiting): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
  if (child.exitCode === null && child.signalCode === null) await once(child, "exit", { signal });
  return { code: child.exitCode, signal: child.signalCode };
}

/** Once a file is at `path`. */
export async function untilFile(path: string, waiting: Waiting): Promise<void> {
  await eventually(() => access(path).then(() => true, () => false), waiting);
}
