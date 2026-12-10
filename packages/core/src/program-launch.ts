import { execFile, execFileSync, spawn, spawnSync, type ChildProcess, type ChildProcessByStdio, type ChildProcessWithoutNullStreams, type ExecFileException, type ExecFileOptions, type ExecFileSyncOptions, type ExecFileSyncOptionsWithStringEncoding, type SpawnOptions, type SpawnOptionsWithoutStdio, type SpawnOptionsWithStdioTuple, type SpawnSyncOptions, type SpawnSyncOptionsWithStringEncoding, type SpawnSyncReturns, type StdioNull, type StdioPipe } from "node:child_process";
import { posix, win32 } from "node:path";
import type { Readable } from "node:stream";

import { posixPathText, windowsPathText } from "./backends/path-folders.ts";
import { absolutePathFolders, pathName, programOnPath, qualified } from "./backends/path-program.ts";
import { shProgram } from "./backends/sh.ts";

/** The environment variable that carries an `sh -c` script to sh on Windows (`launchArgs`). */
const scriptVariable = "PDD_KIT_SH_SCRIPT";

/**
 * What sh runs in place of a script `launchArgs` passes in `PDD_KIT_SH_SCRIPT`: the script as a new sh's own `-c`
 * script, with this sh's `$0` and arguments, once the variable is unset, so it is never in the new sh's environment.
 * One MSYS2 program passes another its arguments whole, with no Windows command line between them.
 */
const scriptFromVariable = 'set -- "$PDD_KIT_SH_SCRIPT" "$0" "$@"; unset PDD_KIT_SH_SCRIPT; exec /bin/sh -c "$@"';

/**
 * The arguments and environment a start gives `file`, the program the door starts. They are `args` and `env` as
 * given, except for an `sh -c` script on Windows when `file` is the sh pdd-kit runs its scripts in, the Git for Windows
 * sh `shProgram` selects. Every other program keeps its arguments. Git for Windows' sh, an MSYS2 program, rebuilds its
 * arguments from the single command line Windows passes it, and reads a quoted word as a glob pattern (msys2-runtime's
 * `build_argv` and `globify`, winsup/cygwin/dcrt0.cc). That keeps at most 8,191 characters (MAXPATHLEN in
 * winsup/cygwin/glob.cc) and turns each `\\` not before a `"` into one backslash, so pulse-c's check, longer than that,
 * reached sh cut short. The script goes to sh in an environment variable instead, which Windows passes whole, as the
 * only variable of that name in any case, and sh runs `scriptFromVariable`. The script, and every program it runs, sees
 * the same environment, `$0` and arguments as anywhere else.
 */
export function launchArgs(file: string, args: readonly string[], env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform, exists?: (path: string) => boolean): { args: string[]; env: NodeJS.ProcessEnv } {
  const script = args[1];
  const sh = platform === "win32" ? shProgram(platform, env, exists) : undefined;
  if (sh === undefined || args[0] !== "-c" || script === undefined || win32.normalize(file).toLowerCase() !== win32.normalize(sh).toLowerCase()) return { args: [...args], env };
  const others = Object.entries(env).filter(([name]) => name.toUpperCase() !== scriptVariable);
  return { args: ["-c", scriptFromVariable, ...args.slice(2)], env: { ...Object.fromEntries(others), [scriptVariable]: script } };
}

/** Why a launch started nothing, when {@link resolveProgram} or {@link commandProgram} found no program for `program`. */
export const notOnPath = (program: string) => `${program} isn't in any absolute folder of PATH, so it wasn't started`;

/**
 * `env` for a program pdd-kit starts. On Windows it sets NoDefaultCurrentDirectoryInExePath, which Microsoft documents
 * for this: a program that looks up another by its bare name, as cmd.exe does for each command of a .cmd or .bat file
 * (`node` in npm's shims), then searches PATH only, never first the folder it runs in, which can hold a program of the
 * same name. pdd-kit's plugin launchers and installer set it for the same reason. Its PATH keeps only the folders that
 * name their drive or share (`absolutePathFolders`), as `resolveProgram` reads it: the variable keeps the search out
 * of the folder only where PATH doesn't name it, and a relative entry names a folder wherever the program runs.
 * `windowsPathText` writes them, so the child's PATH reads back as exactly those folders. Each of the two is kept once:
 * of PATH's spellings, the one Node hands a child on Windows, the first in sort order. A PATH with no such folder, or
 * none at all, becomes Windows' own folder (`windowsFolder`): an empty or missing PATH names the folder a shell such as
 * Git for Windows' sh runs in, and Node hands a child with none the parent's own.
 */
export function childEnv(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  if (platform !== "win32") return env;
  const path = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0] ?? "Path";
  const others = Object.entries(env).filter(([name]) => !["PATH", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(name.toUpperCase()));
  const folders = absolutePathFolders({ [path]: env[path] }, platform);
  return { ...Object.fromEntries(others), [path]: folders.length ? windowsPathText(folders) : windowsFolder(env), NoDefaultCurrentDirectoryInExePath: "1" };
}

/**
 * Windows' own programs' folder: `System32` in SystemRoot when that names its drive or share and holds no `;` or `"`,
 * which PATH would read as more than one folder, else in `C:\Windows`.
 */
function windowsFolder(env: NodeJS.ProcessEnv): string {
  const name = Object.keys(env).filter(key => key.toUpperCase() === "SYSTEMROOT").sort()[0];
  const root = name === undefined ? undefined : env[name];
  return win32.join(root !== undefined && qualified(root) && !/[;"]/.test(root) ? root : "C:\\Windows", "System32");
}

/**
 * Sets {@link childEnv}'s variable in `env`, pdd-kit's own environment unless another is given. Node's own search for a
 * program pdd-kit starts by a bare name reads it from there, so on Windows that search then skips the folder pdd-kit
 * runs in too, and so does every program that inherits the environment. The `pdd-kit` command sets it first.
 */
export function searchPathOnly(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): void {
  if (platform !== "win32") return;
  for (const name of Object.keys(env)) if (name.toUpperCase() === "NODEFAULTCURRENTDIRECTORYINEXEPATH") delete env[name];
  env.NoDefaultCurrentDirectoryInExePath = "1";
}

declare const resolved: unique symbol;

/**
 * A program pdd-kit starts, named by an absolute path that no folder a command runs in can stand in for. The folder
 * pdd-kit works in, a checkout or a Planner's worktree, can hold a program of any name, and a program started by its
 * bare name can come from it: Windows looks in the current folder first, and an empty, `.` or relative PATH entry names
 * it anywhere. Only {@link resolveProgram}, {@link programAt} and {@link thisNode} make one, and only the start functions
 * below take one, so they are the one way pdd-kit starts a program.
 */
export type ResolvedProgram = string & { readonly [resolved]: true };

const absolute = (path: string, platform: NodeJS.Platform) => platform === "win32" ? qualified(path) : path.startsWith("/");

/**
 * The program `command` names: itself when it is an absolute path on `platform`, else the program of that name where
 * PATH's absolute folders in `env` have it (see programOnPath), with or without `.exe` on Windows. Undefined when they
 * have none, and for a relative path, such as `./git` or `bin/git`, which names a file in the folder a command runs in.
 */
export function resolveProgram(command: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): ResolvedProgram | undefined {
  if (absolute(command, platform)) return command as ResolvedProgram;
  if (command === "" || /[\\/]/.test(command) || (platform === "win32" && command.includes(":"))) return undefined;
  const path = pathName(env, platform);
  const name = platform === "win32" ? command.replace(/\.exe$/i, "") : command;
  return programOnPath(name, path === undefined ? {} : { [path]: env[path] }, platform) as ResolvedProgram | undefined;
}

/**
 * The program a command's first word names, as a command run in `cwd` starts it: an absolute path as it is; a relative
 * path such as `./gradlew` after `cwd`, as written, which the command's caller named, so the file system reads it as
 * it would from `cwd`; and a bare name from PATH's absolute folders in `env` ({@link resolveProgram}), never from
 * `cwd`. Undefined when those folders hold none, for a Windows
 * path that names a drive but no folder on it (`C:tools\x.exe`), which Windows reads from that drive's own current
 * folder rather than `cwd`, and when the path from `cwd` still names no drive.
 */
export function commandProgram(command: string, cwd: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): ResolvedProgram | undefined {
  if (absolute(command, platform) || !(platform === "win32" ? /[\\/:]/.test(command) : command.includes("/"))) return resolveProgram(command, env, platform);
  if (platform === "win32" && /^[A-Za-z]:(?![\\/])/.test(command)) return undefined;
  const path = platform === "win32" ? win32.resolve(cwd, command) : followed(cwd, command);
  return absolute(path, platform) ? path as ResolvedProgram : undefined;
}

/**
 * `command` after `cwd`, joined as written, never normalized: the file system reads the whole path when the program
 * starts, so a `..` after a link goes up from where the link led, as it would from `cwd`, and a trailing `/` still
 * names a folder.
 */
function followed(cwd: string, command: string): string {
  return `${posix.isAbsolute(cwd) ? cwd : `${process.cwd()}/${cwd}`}/${command}`;
}

/** `path` as a program to start: a tool pdd-kit installed, or a file it placed. Refused unless it is absolute on `platform`. */
export function programAt(path: string, platform: NodeJS.Platform = process.platform): ResolvedProgram {
  if (!absolute(path, platform)) throw new TypeError(`pdd-kit starts a program only by an absolute path, not ${JSON.stringify(path)}`);
  return path as ResolvedProgram;
}

/** The Node that runs pdd-kit. */
export const thisNode = programAt(process.execPath);

/**
 * Whether the variable `name` is state bash reads when it starts, whatever it was started to run: BASH_ENV, a file it
 * runs first; SHELLOPTS and BASHOPTS, options it turns on; and an exported function (`BASH_FUNC_git%%`, or
 * `BASH_FUNC_git()` from older bash), which runs in place of the program of that name. bash started as sh reads the
 * functions too.
 */
const shellState = (name: string) => name === "BASH_ENV" || name === "SHELLOPTS" || name === "BASHOPTS" || /^BASH_FUNC_.+(%%|\(\))$/.test(name);

/**
 * The environment a program pdd-kit starts gets: PATH keeps only its absolute folders, in their order, as the shell
 * lines pdd-kit writes do (absolutePathLines), so a program the started one looks up by its bare name can't come from
 * the folder it runs in either. `windowsPathText` or `posixPathText` writes them, so PATH reads back as exactly those
 * folders; with none, PATH is left out and the system's own default applies. Of PATH's spellings on Windows, the one
 * {@link pathName} picks is read and kept, the one a program is looked up in. A shell's startup state
 * ({@link shellState}) is left out, so a shell it starts runs what it is given and nothing else. On Windows it also gets
 * {@link childEnv}'s variable, which keeps cmd.exe's lookups out of the current folder.
 */
export function programEnvironment(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  const spelled = (name: string) => platform === "win32" ? name.toUpperCase() : name;
  const kept = Object.fromEntries(Object.entries(env).filter(([name]) => spelled(name) !== "PATH" && !shellState(spelled(name))));
  const path = pathName(env, platform);
  if (path === undefined) return childEnv(kept, platform);
  const folders = absolutePathFolders({ [path]: env[path] }, platform);
  if (folders.length > 0) {
    kept[path] = platform === "win32" ? windowsPathText(folders) : posixPathText(folders);
  }
  return childEnv(kept, platform);
}

/** Windows' command interpreter by an absolute path: ComSpec when it names one, else cmd.exe in SystemRoot's System32. */
function commandInterpreter(env: NodeJS.ProcessEnv): string {
  const named = (wanted: string) => Object.entries(env).find(([name]) => name.toUpperCase() === wanted)?.[1];
  const comSpec = named("COMSPEC");
  if (comSpec !== undefined && qualified(comSpec)) return comSpec;
  const root = named("SYSTEMROOT");
  return win32.join(root !== undefined && qualified(root) ? root : "C:\\Windows", "System32", "cmd.exe");
}

/** What starting a program runs: the file, its arguments, and whether Windows hands them on as they are, unquoted. */
export type Invocation = { file: string; args: string[]; verbatim: boolean };

/**
 * How `program` starts with `args` on `platform`: as itself, except for a .cmd or .bat file on Windows, which only
 * cmd.exe runs. cmd reads its own command line, so it gets one as is: `/d /v:off /s /c` and the whole command in quotes.
 * A word of letters, digits and `_ . - + @ # $ ~ : / \` alone goes as it is, since the batch file sees a word's quotes
 * too, as in `%1`; any other word, an empty one or one with a space, `,`, `;`, `=`, `(` or `)` among others, is in
 * quotes of its own, where neither cmd nor the batch file's own arguments split it. A word cmd could read as more than
 * a word is refused rather than escaped: one with a
 * quote, `%`, `!`, `^`, `&`, `|`, `<`, `>` or a line break, or a trailing backslash, which a program reading its
 * arguments the C runtime's way takes as escaping the closing quote. bash starts only with --norc and --noprofile as its
 * first two arguments, where no option before them can take one as its value: Debian's and Ubuntu's bash runs ~/.bashrc
 * first when it isn't interactive but its stdin is a socket, as Node's default stdio is, or SSH_CLIENT is set. On
 * Windows a name is read as Windows reads it, without trailing dots and spaces.
 */
export function invocation(program: ResolvedProgram, args: readonly string[], env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): Invocation {
  if (!absolute(program, platform)) throw new TypeError(`pdd-kit starts a program only by an absolute path, not ${JSON.stringify(program)}`);
  const name = platform === "win32" ? win32.basename(program).toLowerCase().replace(/[. ]+$/, "") : posix.basename(program);
  if ((platform === "win32" ? name.replace(/\.(exe|com)$/, "") : name) === "bash" && !(args.slice(0, 2).includes("--norc") && args.slice(0, 2).includes("--noprofile"))) {
    throw new TypeError("bash starts only with --norc and --noprofile as its first two arguments: without them a bash started with a socket for stdin, or in an SSH session, runs the person's ~/.bashrc first");
  }
  if (platform !== "win32" || !/\.(cmd|bat)$/.test(name)) return { file: program, args: [...args], verbatim: false };
  const words = [program, ...args];
  const unsafe = words.find(word => /["%!^&|<>\r\n]|\\$/.test(word));
  if (unsafe !== undefined) {
    throw new TypeError(`cmd.exe could read ${JSON.stringify(unsafe)} as more than one word, so ${win32.basename(program)} wasn't started: a word handed to a .cmd or .bat file has no quote, %, !, ^, &, |, <, >, line break or trailing backslash`);
  }
  const word = (text: string) => /^[\w.\-+@#$~:/\\]+$/.test(text) ? text : `"${text}"`;
  return { file: commandInterpreter(env), args: ["/d", "/v:off", "/s", "/c", `"${words.map(word).join(" ")}"`], verbatim: true };
}

/** Options with no shell, no other argv[0] and no quoting of the caller's own: the door decides each. */
type NoShell = { shell?: false; argv0?: undefined; windowsVerbatimArguments?: undefined };

/**
 * The options a start runs with: the caller's, with the environment {@link programEnvironment} gives, no shell, and
 * Windows' quoting as {@link invocation} decided it. On Windows, the sh pdd-kit selects gets an `sh -c` script as
 * {@link launchArgs} passes it. A shell, a different argv[0] or a caller's own quoting is refused, since each would
 * change what was checked: a program reads its name from argv[0], as bash does to act as sh.
 */
function prepared<Options extends { env?: NodeJS.ProcessEnv; shell?: boolean | string; argv0?: string; windowsVerbatimArguments?: boolean }>(program: ResolvedProgram, args: readonly string[], options: Options): { file: string; args: string[]; options: Omit<Options, "env" | "shell" | "windowsVerbatimArguments"> & { env: NodeJS.ProcessEnv; shell: false; windowsVerbatimArguments: boolean } } {
  if (options.shell) throw new TypeError("pdd-kit never starts a program through a shell: start the shell itself as the program");
  if (options.argv0 !== undefined) throw new TypeError("pdd-kit starts a program under its own name: argv0 isn't taken");
  if (options.windowsVerbatimArguments !== undefined) throw new TypeError("the door decides how Windows hands a program its arguments: windowsVerbatimArguments isn't taken");
  const launch = launchArgs(program, args, programEnvironment(options.env ?? process.env, process.platform));
  const started = invocation(program, launch.args, launch.env);
  return { file: started.file, args: started.args, options: { ...options, env: launch.env, shell: false, windowsVerbatimArguments: started.verbatim } };
}

/** child_process.spawn of `program`, by its absolute path, in the environment {@link programEnvironment} gives it, never through a shell. */
export function spawnProgram(program: ResolvedProgram, args: readonly string[], options?: SpawnOptionsWithoutStdio & NoShell): ChildProcessWithoutNullStreams;
export function spawnProgram(program: ResolvedProgram, args: readonly string[], options: SpawnOptionsWithStdioTuple<StdioNull, StdioPipe, StdioPipe> & NoShell): ChildProcessByStdio<null, Readable, Readable>;
export function spawnProgram(program: ResolvedProgram, args: readonly string[], options: SpawnOptions & NoShell): ChildProcess;
export function spawnProgram(program: ResolvedProgram, args: readonly string[], options: SpawnOptions & NoShell = {}): ChildProcess {
  const started = prepared(program, args, options);
  return spawn(started.file, started.args, started.options);
}

/** child_process.spawnSync of `program`, started as {@link spawnProgram} starts it. */
export function spawnProgramSync(program: ResolvedProgram, args: readonly string[], options: SpawnSyncOptionsWithStringEncoding & NoShell): SpawnSyncReturns<string>;
export function spawnProgramSync(program: ResolvedProgram, args: readonly string[], options?: SpawnSyncOptions & NoShell): SpawnSyncReturns<string | Buffer>;
export function spawnProgramSync(program: ResolvedProgram, args: readonly string[], options: SpawnSyncOptions & NoShell = {}): SpawnSyncReturns<string | Buffer> {
  const started = prepared(program, args, options);
  return spawnSync(started.file, started.args, started.options);
}

/** child_process.execFile of `program`, started as {@link spawnProgram} starts it, with its output as text. */
export function execProgram(program: ResolvedProgram, args: readonly string[], options: ExecFileOptions & NoShell, callback: (error: ExecFileException | null, stdout: string, stderr: string) => void): ChildProcess {
  const started = prepared(program, args, options);
  return execFile(started.file, started.args, { ...started.options, encoding: "utf8" }, callback);
}

/** child_process.execFileSync of `program`, started as {@link spawnProgram} starts it. */
export function execProgramSync(program: ResolvedProgram, args: readonly string[], options: ExecFileSyncOptionsWithStringEncoding & NoShell): string;
export function execProgramSync(program: ResolvedProgram, args: readonly string[], options?: ExecFileSyncOptions & NoShell): string | Buffer;
export function execProgramSync(program: ResolvedProgram, args: readonly string[], options: ExecFileSyncOptions & NoShell = {}): string | Buffer {
  const started = prepared(program, args, options);
  return execFileSync(started.file, started.args, started.options);
}
