import { accessSync, constants, statSync } from "node:fs";
import { posix, win32 } from "node:path";

/** PATH's folders as Windows reads them: `;` ends one, except inside double quotes, which are no part of a folder. */
export function windowsPathFolders(path: string): string[] {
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

/** Whether a Windows path names its drive (`C:\`) or its server and share (`\\server\share`), so no folder resolves it again. */
export const qualified = (path: string) => /^[A-Za-z]:[\\/]/.test(path) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+/.test(path);

/**
 * The folders of `env`'s PATH that a program may come from, in their order: on Windows those that name their drive or
 * share (see `qualified`; `\folder` names neither), with PATH's name in any case, elsewhere those that start with `/`.
 * Never a relative or empty entry, which names a folder the command runs in.
 */
export function absolutePathFolders(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string[] {
  if (platform !== "win32") return (env.PATH ?? "").split(":").filter(folder => folder.startsWith("/"));
  const key = Object.keys(env).find(name => name.toUpperCase() === "PATH");
  return windowsPathFolders(key === undefined ? "" : env[key] ?? "").filter(qualified);
}

/**
 * Where the program `name` is in `env`'s PATH, as a command run anywhere finds it, reading only `absolutePathFolders`,
 * so a folder the command runs in can't put a program of its own in its place: the first executable file `name`, or
 * `name.exe` on Windows. Undefined when there is none. Run it by the path this gives, never by its name: Windows looks
 * in the current folder first for a name.
 */
export function programOnPath(name: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string | undefined {
  const paths = platform === "win32" ? win32 : posix;
  const file = platform === "win32" ? `${name}.exe` : name;
  for (const folder of absolutePathFolders(env, platform)) {
    const path = paths.join(folder, file);
    try {
      if (!statSync(path).isFile()) continue;
      if (platform !== "win32") accessSync(path, constants.X_OK);
      return path;
    } catch {
      continue;
    }
  }
  return undefined;
}

/**
 * Shell lines that keep only PATH's absolute folders, in their order, and export it, so every program the lines after
 * them name, such as `git` or `lsc`, comes from one of those folders, never from a relative or empty entry that names a
 * folder the command runs in. They use only the shell's own commands while PATH changes. With no absolute folder they
 * stop: an empty PATH would search the current folder. Git for Windows' shell writes PATH with `/` folders too.
 */
export const absolutePathLines: readonly string[] = [
  'path_left="${PATH:-}:"',
  "path_kept=",
  'while [ -n "$path_left" ]; do',
  '  path_folder="${path_left%%:*}"',
  '  path_left="${path_left#*:}"',
  '  case "$path_folder" in /*) path_kept="${path_kept:+$path_kept:}$path_folder" ;; esac',
  "done",
  `[ -n "$path_kept" ] || { printf '%s\\n' "PATH names no absolute folder, so no program can be found outside the folder this runs in: nothing ran" >&2; exit 1; }`,
  'PATH="$path_kept"',
  "export PATH",
  "unset path_left path_kept path_folder",
];
