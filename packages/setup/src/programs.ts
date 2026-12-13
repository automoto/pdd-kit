import { spawnSync } from "node:child_process";
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, readlinkSync, realpathSync, statSync } from "node:fs";
import { delimiter, isAbsolute, join, resolve, win32 } from "node:path";

/** What a program printed, and how it exited. */
export interface Ran {
  status: number;
  stdout: string;
  stderr: string;
}

/** Whether a PATH entry is an absolute folder: a relative one resolves against whatever folder a program runs in. */
const absoluteFolder = (folder: string, platform: NodeJS.Platform) => (platform === "win32" ? /^([A-Za-z]:[\\/]|\\\\)/.test(folder) : isAbsolute(folder));

/** PATH's folders as Windows reads them: `;` ends one, except inside double quotes, which are no part of a folder. */
function windowsPathFolders(path: string): string[] {
  const folders: string[] = [];
  let folder = "";
  let quoted = false;
  for (const character of path) {
    if (character === "\"") quoted = !quoted;
    else if (character === ";" && !quoted) {
      folders.push(folder);
      folder = "";
    } else folder += character;
  }
  folders.push(folder);
  return folders.map(entry => entry.trim()).filter(Boolean);
}

/**
 * `env` with only the absolute folders of its PATH, for the programs setup starts: an agent's command is often a
 * wrapper that looks up node or another program on PATH itself. On Windows it also sets NoDefaultCurrentDirectoryInExePath,
 * since cmd.exe, running an agent's .cmd file such as npm's shims, otherwise looks for each program the file names
 * (`node`) in the folder setup runs in before PATH, and that folder can be a project holding one of that name. Windows
 * reads a variable's name in any case, and Node hands a child only the first spelling in sort order, so of PATH's
 * spellings that one is read and the only one kept, as Windows reads it, a folder that holds `;` still quoted. A PATH
 * with no absolute folder, or none at all, becomes the system's own folders (`/usr/bin:/bin`, or Windows' `System32`):
 * an empty or missing PATH names the folder a program runs in to a shell or to `env`.
 */
export function trustedEnv(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): NodeJS.ProcessEnv {
  if (platform !== "win32") {
    const folders = (env.PATH ?? "").split(":").filter(folder => absoluteFolder(folder, platform));
    return { ...env, PATH: folders.length ? folders.join(":") : "/usr/bin:/bin" };
  }
  const key = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0] ?? "Path";
  const others = Object.entries(env).filter(([name]) => !["PATH", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(name.toUpperCase()));
  const folders = windowsPathFolders(env[key] ?? "").filter(folder => absoluteFolder(folder, platform)).map(folder => folder.includes(";") ? `"${folder}"` : folder);
  const systemRoot = Object.keys(env).filter(name => name.toUpperCase() === "SYSTEMROOT").sort()[0];
  const root = systemRoot === undefined ? undefined : env[systemRoot];
  // A SystemRoot holding `;` or `"` would be read as more than one folder: then Windows' usual one.
  const windows = win32.join(root !== undefined && absoluteFolder(root, platform) && !/[;"]/.test(root) ? root : "C:\\Windows", "System32");
  return { ...Object.fromEntries(others), [key]: folders.length ? folders.join(";") : windows, NoDefaultCurrentDirectoryInExePath: "1" };
}

/**
 * The first program named `name` in an absolute PATH folder. A relative PATH entry resolves against the folder setup
 * runs in, which can be a project that holds a program of the same name, so setup never takes one from there. On
 * Windows the name takes each of PATHEXT's extensions, as cmd's own lookup does.
 */
export function findProgram(name: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string | undefined {
  const windows = platform === "win32";
  const path = (windows ? env.Path ?? env.PATH : env.PATH) ?? "";
  const extensions = windows ? (env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean) : [""];
  for (const folder of path.split(windows ? ";" : delimiter)) {
    if (!absoluteFolder(folder, platform)) continue;
    for (const extension of extensions) {
      const file = join(folder, name + extension.toLowerCase());
      try {
        if (statSync(file).isFile()) return file;
      } catch {
        continue;
      }
    }
  }
  return undefined;
}

/**
 * `arg` in quotes as one argument of a Windows command line, the way the C runtime reads it back. A .cmd file that
 * hands its arguments on with %* has cmd read them a second time, and only the quotes keep &, |, <, >, ( ) and ^ as
 * they are then.
 */
function windowsArgument(arg: string): string {
  let quoted = '"';
  let backslashes = 0;
  for (const character of arg) {
    if (character === "\\") {
      backslashes++;
      continue;
    }
    quoted += "\\".repeat(character === '"' ? backslashes * 2 + 1 : backslashes) + character;
    backslashes = 0;
  }
  return `${quoted}${"\\".repeat(backslashes * 2)}"`;
}

/** `text` with cmd's special characters escaped, so cmd hands it on as it is. */
const cmdEscaped = (text: string) => text.replace(/[()%!^"<>&|]/g, "^$&");

/**
 * `file` escaped as the program of a cmd command line. cmd ends a program's name at a space, comma, semicolon or equals
 * sign, and an escaped quote doesn't hold them together, so those are escaped as well.
 */
const cmdProgram = (file: string) => file.replace(/[\s,;=()%!^"<>&|]/g, "^$&");

/**
 * Runs `file` with `args`, no shell, and only the absolute folders of PATH. Windows starts a .cmd or .bat file only
 * through cmd, so those run through Windows' own cmd.exe with every argument quoted and escaped; stdin is always empty,
 * so no program waits for input.
 */
export function runProgram(file: string, args: readonly string[], options: { cwd?: string; env: NodeJS.ProcessEnv; platform: NodeJS.Platform }): Ran {
  const batch = options.platform === "win32" && /\.(cmd|bat)$/i.test(file);
  const env = trustedEnv(options.env, options.platform);
  const cmd = join(options.env.SystemRoot || "C:\\Windows", "System32", "cmd.exe");
  const spawned = batch
    ? spawnSync(cmd, ["/d", "/s", "/c", `"${[cmdProgram(file), ...args.map(arg => cmdEscaped(windowsArgument(arg)))].join(" ")}"`], {
        cwd: options.cwd,
        env,
        encoding: "utf8",
        input: "",
        windowsHide: true,
        windowsVerbatimArguments: true,
      })
    : spawnSync(file, [...args], { cwd: options.cwd, env, encoding: "utf8", input: "", windowsHide: true });
  const failed = spawned.error === undefined ? "" : `${spawned.error.message}\n`;
  return { status: spawned.status ?? 1, stdout: spawned.stdout ?? "", stderr: `${spawned.stderr ?? ""}${failed}` };
}

/**
 * Where `path` really is, named as its file system names it: every link followed, and each name as its folder holds it,
 * so every spelling of one folder (in another case where names compare without case, or by Windows' 8.3 short name)
 * gives the same path; Node's realpathSync keeps the spelling it was given. Where the system's own lookup fails, Node's
 * is used, and a path neither resolves throws, as realpathSync does.
 */
export function realPathAsStored(path: string): string {
  try {
    return realpathSync.native(path);
  } catch {
    return realpathSync(path);
  }
}

/** {@link realPathAsStored}, or `path` resolved as written when it can't be resolved, for comparing names alone. */
export function realPath(path: string): string {
  try {
    return realPathAsStored(path);
  } catch {
    return resolve(path);
  }
}

/** Whether anything is at `path`: a file, a folder, or a link, even one whose target is gone. */
export const present = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

/**
 * The target `path` names, as the link holds it, when `path` is a link (or a junction, on Windows) whose target is gone;
 * undefined otherwise. Writing a new file in its place would replace the person's link rather than follow it.
 */
export function danglingTarget(path: string): string | undefined {
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() !== true || existsSync(path)) return undefined;
  return readlinkSync(path);
}

/**
 * The bytes of `path` when it is a regular file of its own: not a link, nor a junction on Windows. The bytes come from the
 * one open file, and the path must still name that same file after it is opened, so a link put in its place can't make
 * setup read another file. It vouches for the file, not for the folders above it: those are the person's own folders,
 * such as ~/.pdd-kit, ~/.local/bin and ~/.kiro, and uninstall checks that PDD Kit's folders are real folders before it
 * removes anything in them.
 */
export function readRegularFile(path: string): Buffer | undefined {
  let fd: number;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch {
    return undefined;
  }
  try {
    const opened = fstatSync(fd, { bigint: true });
    const named = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    if (!opened.isFile() || named === undefined || !named.isFile() || named.dev !== opened.dev || named.ino !== opened.ino) return undefined;
    return readFileSync(fd);
  } catch {
    return undefined;
  } finally {
    closeSync(fd);
  }
}
