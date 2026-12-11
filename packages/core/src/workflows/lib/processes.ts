import { loadNativeBinding } from "@githubnext/pdd-kit-natives/binding";

import { commandProgram, notOnPath, spawnProgram, type ResolvedProgram } from "../../program-launch.ts";
import { killProcessTree, signalProcessGroup, stopChildProcessGroup } from "../../process-group.ts";

export { shellQuote } from "../../shell-lines.ts";

/** What one finished command did: its exit code (null when killed), its output, and whether its timeout killed it. */
export type ProcessResult = {
  exit_code: number | null;
  stdout: string;
  stderr: string;
  timed_out: boolean;
  /** Set when the command printed more than `maxStdoutBytes`: `stdout` holds only the first part. */
  stdout_truncated?: true;
  /**
   * Set when the command exited and its stdout was still open when reading stopped, after the grace period, since a
   * process it started held it: `stdout` may lack what came after.
   */
  stdout_open?: true;
  /** The same of stderr: `stderr` may lack what came after. */
  stderr_open?: true;
  /** Set when stderr ran past what is kept: `stderr` holds only its last part. */
  stderr_truncated?: true;
  error?: string;
  /**
   * Set when the command was stopped but what its job held may still run: on Windows, why its job didn't end them. A
   * process the command started before its job held it is never counted here ({@link runProcess}).
   */
  left_running?: string;
};

export type ProcessOptions = {
  cwd: string;
  /** How long the command may run before it is killed; without one it runs until it ends or `signal` aborts, as a check or a proof does, since neither has a wall-clock limit. */
  timeoutMs?: number;
  signal: AbortSignal;
  input?: string;
  env?: NodeJS.ProcessEnv;
  /** At most this many bytes of stdout are kept; the rest is read and dropped. Default 64 MiB. */
  maxStdoutBytes?: number;
  /** At most this many characters of stderr are kept (the last part); the rest is dropped. Default 8,000. */
  maxStderrChars?: number;
  /** Told the command's process id once it has started, for a caller that measures what it uses. */
  onSpawn?: (pid: number) => void;
  /**
   * Told, as the call settles, whether it resolves or rejects, that what the command started may still run, so what
   * they hold, such as the command's folder, may still be in use: a timeout or abort couldn't be seen to end every
   * process its job held (on Windows, why its job didn't), or the command ended by itself while its process group or
   * job still held processes, or with no job on Windows to tell. A process that left both isn't seen ({@link runProcess}).
   * When it throws, the call rejects with what it threw.
   */
  onLeftRunning?: (why: string) => void;
  /** File descriptors of this process the command gets as well, as its descriptors 3, 4 and on. */
  inherit?: readonly number[];
  /**
   * Run once the command has started and before it is sent anything: it gets one newline first on its stdin, then
   * `input`, only once `gate` has resolved; when `gate` rejects, the command is killed and the call rejects with why.
   * For a command that waits for that line before it does anything else.
   */
  gate?: (pid: number) => Promise<void>;
};

const defaultMaxStdoutBytes = 64 * 1024 * 1024;
const stderrKept = 8_000;
const ownGroup = process.platform !== "win32";
const outputGraceMs = 1_000;

/** How long a Windows command's job may take to empty once it ended what it holds, before the call settles all the same. */
const jobEndMs = 10_000;

/**
 * How long the job of a Windows command that ended by itself may take to hold no process before what it still holds is
 * told as left running: Windows can count the command in its job a moment after Node sees it exit.
 */
const jobQuietMs = 1_000;

/** What of pdd-kit's native module keeps a Windows command's job ({@link loadJobs}). */
type Jobs = Pick<Awaited<ReturnType<typeof loadNativeBinding>>, "processJobStart" | "processJobEnd" | "processJobActive" | "processJobClose">;

let jobsLoaded: Promise<Jobs | Error> | undefined;

/** pdd-kit's native module, which keeps each Windows command's job, loaded once; or why it didn't load. */
const loadJobs = () => jobsLoaded ??= loadNativeBinding().then(binding => binding, (error: unknown) => error instanceof Error ? error : new Error(String(error)));

/**
 * Runs `command` as argv, without a shell, in its own process group so a timeout or abort kills everything it started,
 * as {@link killProcessTree} ends it: what its processes started in process groups of their own too.
 * Windows has no process group: there the command is put in a job object of its own just after it starts, while Node
 * still holds its process, unless its `gate` puts it in its owner's job. The job holds what the command starts from then
 * on. Node can't start a process suspended, so a process the command starts in the moment before, and one its job lets
 * go of, isn't held: a timeout or abort doesn't end it, and `left_running` doesn't count it.
 * A timeout resolves with `timed_out`; an abort rejects with the signal's reason. Once the command itself has exited,
 * its output is read for at most a short grace period, so a descendant that left the group and kept stdout open can't
 * hold the call past the command's end or its timeout. Stdout past `maxStdoutBytes` is drained and dropped, and the
 * result says it was cut.
 */
export function runProcess(command: readonly string[], options: ProcessOptions): Promise<ProcessResult> {
  options.signal.throwIfAborted();
  const [program, ...args] = command;
  if (!program) return Promise.resolve({ exit_code: null, stdout: "", stderr: "", timed_out: false, error: "empty command" });
  const file = commandProgram(program, options.cwd, options.env ?? process.env);
  if (file === undefined) return Promise.resolve({ exit_code: null, stdout: "", stderr: "", timed_out: false, error: notOnPath(program) });
  if (ownGroup || options.gate !== undefined) return started(file, args, options, undefined);
  return loadJobs().then(jobs => {
    options.signal.throwIfAborted();
    return started(file, args, options, jobs);
  });
}

/** {@link runProcess} once its program is found, with pdd-kit's native module for the command's job on Windows. */
function started(file: ResolvedProgram, args: readonly string[], options: ProcessOptions, jobs: Jobs | Error | undefined): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    const child = spawnProgram(file, args, {
      cwd: options.cwd,
      env: options.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe", ...options.inherit ?? []],
      detached: ownGroup,
      windowsHide: true,
    });
    // Its standard streams are pipes, the descriptors it is also given after them.
    const [stdin, stdoutStream, stderrStream] = [child.stdin!, child.stdout!, child.stderr!];
    const maxStdoutBytes = options.maxStdoutBytes ?? defaultMaxStdoutBytes;
    const maxStderrChars = Math.max(0, options.maxStderrChars ?? stderrKept);
    const stdoutChunks: Buffer[] = [];
    let stdoutBytes = 0;
    let stdoutTruncated = false;
    let stderr = "";
    let stderrTruncated = false;
    let timedOut = false;
    let spawnError: string | undefined;
    let exitCode: number | null | undefined;
    let graceTimer: NodeJS.Timeout | undefined;
    let stdoutEnded = false;
    let stderrEnded = false;
    let leftRunning: string | undefined;
    // On Windows, the command's job, made now, while Node still holds the command's process; or why there is none.
    const live = jobs instanceof Error ? undefined : jobs;
    let job: number | undefined;
    let noJob: string | undefined;
    if (jobs instanceof Error) noJob = `pdd-kit's native module, which keeps a Windows command's job, didn't load: ${jobs.message}`;
    else if (jobs !== undefined && child.pid !== undefined) {
      try {
        job = jobs.processJobStart(child.pid);
      } catch (error) {
        noJob = `Windows wouldn't put it in a job of its own: ${(error as Error).message}`;
      }
    }
    // Only once its job holds it: a caller's callback can't run before.
    if (child.pid !== undefined) options.onSpawn?.(child.pid);
    // While a Windows command's job ends what it holds, the call doesn't settle, though the command has exited: what it
    // started may hold its folder until then, and whether its job ended it is part of the result.
    let treePending = false;
    let finishWanted = false;
    // Once, whichever of the timeout, the abort and a failed gate comes first. On Windows the command's job ends every
    // process it holds, and the command itself after it, whatever the job did; when the job didn't end them, or there
    // is no job, the result says what the command started may still run.
    let killing = false;
    const kill = () => {
      if (killing) return;
      killing = true;
      if (job === undefined || live === undefined) {
        if (noJob !== undefined) leftRunning = `what it started may still run: ${noJob}`;
        // On POSIX, the command's group and what its members started in groups of their own.
        return ownGroup ? killProcessTree(child) : stopChildProcessGroup(child, "SIGKILL", ownGroup);
      }
      const held = job;
      treePending = true;
      const ended = (failure: string | undefined) => {
        treePending = false;
        if (failure !== undefined) leftRunning = `what it started may still run: ${failure}`;
        if (exitCode === undefined) stopChildProcessGroup(child, "SIGKILL", ownGroup);
        else if (finishWanted) finish();
      };
      try {
        live.processJobEnd(held);
      } catch (error) {
        return ended((error as Error).message);
      }
      const until = performance.now() + jobEndMs;
      const emptied = () => {
        let active: number;
        try {
          active = live.processJobActive(held);
        } catch (error) {
          return ended((error as Error).message);
        }
        if (active === 0) return ended(undefined);
        if (performance.now() >= until) return ended(`${active} of the processes its job holds still ran ${jobEndMs / 1000} s after the job ended them`);
        setTimeout(emptied, 10);
      };
      emptied();
    };
    const stopReading = () => {
      stdoutStream.destroy();
      stderrStream.destroy();
    };
    const timer = options.timeoutMs === undefined ? undefined : setTimeout(() => {
      if (exitCode !== undefined) return finish();
      timedOut = true;
      kill();
    }, options.timeoutMs);
    // The command's group is signalled only while the command, its leader, runs: once it has exited, its group's id
    // may be another's.
    const onAbort = () => {
      if (exitCode !== undefined) return finish();
      kill();
    };
    options.signal.addEventListener("abort", onAbort, { once: true });
    stdoutStream.on("end", () => { stdoutEnded = true; });
    stdoutStream.on("data", (chunk: Buffer) => {
      const room = maxStdoutBytes - stdoutBytes;
      if (chunk.length > room) stdoutTruncated = true;
      if (room <= 0) return;
      const kept = chunk.length > room ? chunk.subarray(0, room) : chunk;
      stdoutChunks.push(kept);
      stdoutBytes += kept.length;
    });
    stderrStream.on("end", () => { stderrEnded = true; });
    stderrStream.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
      if (stderr.length > maxStderrChars) {
        stderr = maxStderrChars > 0 ? stderr.slice(-maxStderrChars) : "";
        stderrTruncated = true;
      }
    });
    stdin.on("error", () => {});
    const remains = (count?: number) => `${count === undefined ? "processes" : `${count} processes`} it started still ran in its ${ownGroup ? "process group" : "job"} when it ended`;
    /** Why what a command that ended by itself started may still run, or undefined when its process group holds none. */
    const stillRunning = (): string | undefined => {
      if (exitCode === undefined) return undefined;
      if (noJob !== undefined) return `whether what it started still runs can't be told: ${noJob}`;
      if (!ownGroup) return undefined;
      try {
        signalProcessGroup(child.pid, 0);
        return remains();
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === "EPERM" ? remains() : undefined;
      }
    };
    /**
     * Waits, the call unsettled, until the job of a Windows command that ended by itself holds no process, at most
     * jobQuietMs; what it still holds then is what the command left running.
     */
    const awaitQuiet = (jobs: Jobs, held: number) => {
      treePending = true;
      const until = performance.now() + jobQuietMs;
      const done = (why: string | undefined) => {
        outlived = why;
        treePending = false;
        finish();
      };
      const quiet = () => {
        let active: number;
        try {
          active = jobs.processJobActive(held);
        } catch (error) {
          return done(`Windows couldn't tell whether what it started still runs: ${(error as Error).message}`);
        }
        if (active === 0) return done(undefined);
        if (performance.now() >= until) return done(remains(active));
        setTimeout(quiet, 10);
      };
      quiet();
    };
    let settled = false;
    let gateFailure: { error: unknown } | undefined;
    let outlived: string | undefined;
    let outlivedAsked = false;
    function finish() {
      if (settled) return;
      if (treePending) {
        finishWanted = true;
        return;
      }
      // What a command that ended by itself left in its process group or job runs on, and a caller that asks is told,
      // once. A group's id may be another's once its leader has exited, which can only make one seem to remain; the
      // group of a caller that doesn't ask is left alone.
      if (!outlivedAsked && options.onLeftRunning !== undefined && !killing) {
        outlivedAsked = true;
        if (job !== undefined && live !== undefined) return awaitQuiet(live, job);
        outlived = stillRunning();
      }
      settled = true;
      // The job lets go of what a command that ended by itself started, as POSIX leaves it running; one ended for a
      // timeout or an abort ends anything still in it.
      if (job !== undefined && live !== undefined) {
        try {
          live.processJobClose(job, !killing);
        } catch {
          // Windows wouldn't let the job go of them: it stays open, so nothing of the command's is ended.
        }
      }
      clearTimeout(timer);
      clearTimeout(graceTimer);
      options.signal.removeEventListener("abort", onAbort);
      stopReading();
      if (leftRunning !== undefined || outlived !== undefined) {
        // Thrown from here, a caller's error would escape the event that settles the call and leave it unsettled.
        try {
          options.onLeftRunning?.(leftRunning ?? outlived!);
        } catch (error) {
          return reject(error);
        }
      }
      if (gateFailure) return reject(gateFailure.error);
      if (options.signal.aborted) return reject(options.signal.reason);
      const stdout = Buffer.concat(stdoutChunks).toString("utf8");
      resolve({
        exit_code: timedOut || spawnError ? null : exitCode ?? null,
        stdout,
        stderr,
        timed_out: timedOut,
        ...(stdoutTruncated ? { stdout_truncated: true as const } : {}),
        ...(exitCode !== undefined && !timedOut && !stdoutEnded ? { stdout_open: true as const } : {}),
        ...(exitCode !== undefined && !timedOut && !stderrEnded ? { stderr_open: true as const } : {}),
        ...(stderrTruncated ? { stderr_truncated: true as const } : {}),
        ...(spawnError ? { error: spawnError } : {}),
        ...(leftRunning ? { left_running: leftRunning } : {}),
      });
    }
    child.on("error", error => {
      spawnError = error.message;
      if (child.pid === undefined) finish();
    });
    child.on("exit", code => {
      exitCode = code;
      if (timedOut || options.signal.aborted || gateFailure) return finish();
      graceTimer = setTimeout(finish, outputGraceMs);
    });
    child.on("close", code => {
      exitCode = code;
      finish();
    });
    const gate = options.gate;
    if (gate === undefined || child.pid === undefined) stdin.end(options.input ?? "");
    else {
      gate(child.pid).then(() => stdin.end(`\n${options.input ?? ""}`), (error: unknown) => {
        gateFailure = { error };
        if (exitCode === undefined) kill();
        else finish();
      });
    }
  });
}

/** What of a command's output was cut, in plain words, or undefined when all of it was kept. */
export function truncationNote(result: ProcessResult): string | undefined {
  const cut = [
    ...(result.stdout_truncated ? ["its stdout was cut short"] : []),
    ...(result.stderr_truncated ? [`only the last ${stderrKept} characters of its stderr were kept`] : []),
  ];
  return cut.length ? cut.join(" and ") : undefined;
}

/** The plain reason a command failed, or undefined when it exited 0 with all its output kept. */
export function processFailure(result: ProcessResult, timeoutMs?: number): string | undefined {
  if (result.error) return `could not start: ${result.error}`;
  if (result.timed_out) return `timed out after ${timeoutMs} ms${result.left_running ? `, and ${result.left_running}` : ""}`;
  if (result.exit_code !== 0) {
    const stderr = result.stderr.trim();
    const shown = stderr.length > 500 || result.stderr_truncated ? ` (stderr cut to its last ${Math.min(stderr.length, 500)} characters)` : "";
    return `exited ${result.exit_code ?? "by signal"}${stderr ? `${shown}: ${stderr.slice(-500)}` : ""}`;
  }
  if (result.stdout_truncated) return "printed more output than is kept, so its output was cut short";
  return undefined;
}

/** The last `length` characters of `text`, where a failing command says why. */
export const tail = (text: string, length = 4_000) => text.length > length ? text.slice(-length) : text;
