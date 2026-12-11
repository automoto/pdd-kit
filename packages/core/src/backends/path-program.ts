import { accessSync, constants, statSync } from "node:fs";
import { posix, win32 } from "node:path";
import { posixAbsoluteFolders, qualified, windowsAbsoluteFolders, windowsPathFolders } from "./path-folders.ts";
import { pathIndex } from "../program-environment-rules.ts";

export { qualified, windowsPathFolders };

/**
 * The one of `env`'s spellings of PATH a program started with it gets, and the one a program is looked up in: on
 * Windows, where PATH's name has any case, the first in sort order, as Node hands it on (program-environment-rules.ts's
 * `pathIndex`, with each name in upper case).
 */
export function pathName(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string | undefined {
  const names = Object.keys(env);
  const at = pathIndex(names, names.map(name => platform === "win32" ? name.toUpperCase() : name));
  return at < 0 ? undefined : names[at];
}

/**
 * The folders of `env`'s PATH that a program may come from, in their order: on Windows those that name their drive or
 * share (see `qualified`; `\folder` names neither), of the PATH spelling a program started with `env` gets
 * (`pathName`), elsewhere those that start with `/`. Never a relative or empty entry, which names a folder the command
 * runs in.
 */
export function absolutePathFolders(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string[] {
  if (platform !== "win32") return posixAbsoluteFolders(env.PATH ?? "");
  const key = pathName(env, platform);
  return windowsAbsoluteFolders(key === undefined ? "" : env[key] ?? "");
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
