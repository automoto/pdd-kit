import { spawn } from "node:child_process";

import { childEnv, launchFile, notOnPath } from "../../program-launch.ts";
import { stopChildProcessGroup } from "../../process-group.ts";
import { shQuote } from "../../shell-words.ts";

/** What one finished command did: its exit code (null when killed), its output, and whether its timeout killed it. */
export type ProcessResult = {
  exit_code: number | null;
  stdout: string;
  stderr: string;
  timed_out: boolean;
  /** Set when the command printed more than `maxStdoutBytes`: `stdout` holds only the first part. */
  stdout_truncated?: true;
  /** Set when stderr ran past what is kept: `stderr` holds only its last part. */
  stderr_truncated?: true;
  error?: string;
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
  /** On Windows, `command`'s arguments go to the program as they are, unquoted, for one such as cmd.exe that reads its own command line. */
  verbatim?: boolean;
  /** Told the command's process id once it has started, for a caller that measures what it uses. */
  onSpawn?: (pid: number) => void;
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

/**
 * Runs `command` as argv, without a shell, in its own process group so a timeout or abort kills everything it started.
 * A timeout resolves with `timed_out`; an abort rejects with the signal's reason. Once the command itself has exited,
 * its output is read for at most a short grace period, so a descendant that left the group and kept stdout open can't
 * hold the call past the command's end or its timeout. Stdout past `maxStdoutBytes` is drained and dropped, and the
 * result says it was cut.
 */
export function runProcess(command: readonly string[], options: ProcessOptions): Promise<ProcessResult> {
  options.signal.throwIfAborted();
  const [program, ...args] = command;
  if (!program) return Promise.resolve({ exit_code: null, stdout: "", stderr: "", timed_out: false, error: "empty command" });
  const env = childEnv(options.env ?? process.env);
  const file = launchFile(program, env);
  if (file === undefined) return Promise.resolve({ exit_code: null, stdout: "", stderr: "", timed_out: false, error: notOnPath(program) });
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, {
      cwd: options.cwd,
      env,
      stdio: ["pipe", "pipe", "pipe", ...options.inherit ?? []],
      detached: ownGroup,
      windowsHide: true,
      shell: false,
      windowsVerbatimArguments: options.verbatim ?? false,
    });
    // Its standard streams are pipes, the descriptors it is also given after them.
    const [stdin, stdoutStream, stderrStream] = [child.stdin!, child.stdout!, child.stderr!];
    if (child.pid !== undefined) options.onSpawn?.(child.pid);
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
    const kill = () => {
      stopChildProcessGroup(child, "SIGKILL", ownGroup);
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
    stdoutStream.on("data", (chunk: Buffer) => {
      const room = maxStdoutBytes - stdoutBytes;
      if (chunk.length > room) stdoutTruncated = true;
      if (room <= 0) return;
      const kept = chunk.length > room ? chunk.subarray(0, room) : chunk;
      stdoutChunks.push(kept);
      stdoutBytes += kept.length;
    });
    stderrStream.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
      if (stderr.length > maxStderrChars) {
        stderr = maxStderrChars > 0 ? stderr.slice(-maxStderrChars) : "";
        stderrTruncated = true;
      }
    });
    stdin.on("error", () => {});
    let settled = false;
    let gateFailure: { error: unknown } | undefined;
    function finish() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(graceTimer);
      options.signal.removeEventListener("abort", onAbort);
      stopReading();
      if (gateFailure) return reject(gateFailure.error);
      if (options.signal.aborted) return reject(options.signal.reason);
      const stdout = Buffer.concat(stdoutChunks).toString("utf8");
      resolve({
        exit_code: timedOut || spawnError ? null : exitCode ?? null,
        stdout,
        stderr,
        timed_out: timedOut,
        ...(stdoutTruncated ? { stdout_truncated: true as const } : {}),
        ...(stderrTruncated ? { stderr_truncated: true as const } : {}),
        ...(spawnError ? { error: spawnError } : {}),
      });
    }
    child.on("error", error => {
      spawnError = error.message;
      if (child.pid === undefined) finish();
    });
    child.on("exit", code => {
      exitCode = code;
      if (timedOut || options.signal.aborted) return finish();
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
  if (result.timed_out) return `timed out after ${timeoutMs} ms`;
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

const plainWord = /^[\w@%+=:,./-]+$/;

/** `word` for a POSIX shell: as it is when every character is plain, otherwise quoted by the proved `shQuote`. */
export const shellQuote = (word: string) => plainWord.test(word) ? word : shQuote(word);
