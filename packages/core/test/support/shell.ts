import { execFileSync, spawn } from "node:child_process";
import { constants } from "node:os";

import { stopChildProcessGroup } from "../../src/process-group.ts";

/**
 * Runs a shell script in a test. The script is constant text: every path or value it needs reaches it as a named
 * variable, an argument ("$1", "$2", …) or the environment, never spliced into the text, where a space, a quote or a
 * `$` in a folder's name would change what the script does. Code a test takes from a script it tests, such as one
 * function of provision.sh, is a value too, which the script runs with `eval "$NAME"`. shell-scripts.ts finds a test
 * that builds a script from values instead, and tests/shell-scripts.test.ts fails on it.
 */

export type ShellOptions = {
  /** Variables the script starts with, as if it began by assigning them: not exported, so what it runs doesn't see them. */
  vars?: Readonly<Record<string, string>>;
  /**
   * The script's arguments, "$1", "$2" and so on. A path worked out from where the test file is, or node's own path,
   * goes in `vars` instead, or is named relative to `cwd`: code scanning takes each argument of a shell given -c as part
   * of its command.
   */
  args?: readonly string[];
  /** The whole environment the script runs in, this process's when left out. */
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  /** What the script reads on its standard input, which is closed after it. */
  input?: string;
  /**
   * How long the script may run, in milliseconds. Past it, the script's process group (the script and what it started,
   * unless that left the group) is stopped, and it resolves with code 124 and stderr saying so, without waiting on an
   * output that a process outside the group still holds open.
   */
  timeout?: number;
  maxBuffer?: number;
  /** sh or bash, bash when left out. */
  shell?: "sh" | "bash";
  /** The shell's options before its script, as ["-eu"] or ["-o", "pipefail"]. */
  options?: readonly string[];
};

export type Shell = { code: number; stdout: string; stderr: string };

/**
 * Makes each variable PDD_KIT_TEST_VARS names from the one the environment holds for it, and takes both out of the
 * environment. It goes before the script's first line, on that line, so the script's line numbers stay its own.
 */
const startVars = 'for pdd_kit_test_var in $PDD_KIT_TEST_VARS; do eval "$pdd_kit_test_var=\\$PDD_KIT_TEST_VAR_$pdd_kit_test_var; unset PDD_KIT_TEST_VAR_$pdd_kit_test_var"; done; unset pdd_kit_test_var PDD_KIT_TEST_VARS; ';

/** The shell, its arguments and its environment for `script`. */
const command = (script: string, options: ShellOptions) => {
  const shell = options.shell ?? "bash";
  const vars = Object.entries(options.vars ?? {});
  for (const [name] of vars) if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`${name} isn't a shell variable's name`);
  // BASH_ENV names a file every non-interactive bash reads first, --norc or not.
  const env = { ...options.env ?? process.env };
  delete env.BASH_ENV;
  for (const [name, value] of vars) env[`PDD_KIT_TEST_VAR_${name}`] = value;
  if (vars.length) env.PDD_KIT_TEST_VARS = vars.map(([name]) => name).join(" ");
  // bash with a socket on stdin, as a Node child's default is, or under SSH, reads ~/.bashrc unless told not to.
  return { shell, args: [...shell === "bash" ? ["--norc", "--noprofile"] : [], ...options.options ?? [], "-c", vars.length ? startVars + script : script, shell, ...options.args ?? []], env };
};

/** Runs `script` and gives its exit code and output; a script that fails or is stopped resolves with a code that isn't 0. */
export function shell(script: string, options: ShellOptions = {}): Promise<Shell> {
  const run = command(script, options);
  return new Promise((done, fail) => {
    // In a process group of its own, so that past its timeout what the script started stops with it: a program it ran,
    // left going, would go on after the test gave up on it, as a stand-in az's replay did.
    const ownGroup = process.platform !== "win32";
    const child = spawn(run.shell, run.args, { cwd: options.cwd, env: run.env, detached: ownGroup });
    const limit = options.maxBuffer ?? 16 * 1024 * 1024;
    const output = { stdout: [] as Buffer[], stderr: [] as Buffer[] };
    let size = 0;
    let stopped: string | undefined;
    // A process that left the group can still hold the script's output open: once the script is stopped and has
    // exited, in either order, its output isn't waited on.
    const release = () => {
      child.stdout.destroy();
      child.stderr.destroy();
    };
    const stop = (why: string) => {
      stopped ??= why;
      stopChildProcessGroup(child, "SIGKILL", ownGroup);
      if (child.exitCode !== null || child.signalCode !== null) release();
    };
    for (const name of ["stdout", "stderr"] as const) {
      child[name].on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > limit) return stop(`printed more than ${limit} bytes`);
        output[name].push(chunk);
      });
    }
    const timer = options.timeout === undefined ? undefined : setTimeout(() => stop(`ran past its ${options.timeout} ms`), options.timeout);
    child.on("exit", () => {
      if (stopped) release();
    });
    child.on("error", error => {
      clearTimeout(timer);
      fail(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const stdout = Buffer.concat(output.stdout).toString("utf8"), stderr = Buffer.concat(output.stderr).toString("utf8");
      if (stopped) return done({ code: 124, stdout, stderr: `${stderr}The script ${stopped}, so it was stopped, with its process group.\n` });
      // A signal that ended it, which nothing else in its output may say; whatever sent it, shell() didn't.
      if (signal) return done({ code: 128 + constants.signals[signal], stdout, stderr: `${stderr}The script was ended by ${signal}.\n` });
      done({ code: code ?? 1, stdout, stderr });
    });
    // A script that reads none of its input may end before it is written: its pipe then refuses it (EPIPE), which says
    // nothing of how the script ended.
    child.stdin.on("error", (error: NodeJS.ErrnoException) => { if (error.code !== "EPIPE") fail(error); });
    child.stdin.end(options.input);
  });
}

/** Runs `script` and gives its output, throwing as execFileSync does when it fails. */
export function shellSync(script: string, options: ShellOptions = {}): string {
  const run = command(script, options);
  return execFileSync(run.shell, run.args, { cwd: options.cwd, env: run.env, timeout: options.timeout, maxBuffer: options.maxBuffer ?? 16 * 1024 * 1024, input: options.input, encoding: "utf8" });
}
