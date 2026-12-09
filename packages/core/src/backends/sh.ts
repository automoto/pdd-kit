import { existsSync } from "node:fs";
import { win32 } from "node:path";

/** PATH's folders as Windows reads them: `;` ends one, except inside double quotes, which are no part of a folder. */
function pathFolders(path: string): string[] {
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
const qualified = (path: string) => /^[A-Za-z]:[\\/]/.test(path) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+/.test(path);

/**
 * The sh that runs a backend's own command line, which is an sh script on every system: `sh` on Linux and macOS. On
 * Windows, Git for Windows' sh.exe by its absolute path, never cmd: the one in the Git folder of the git.exe on PATH
 * (Git's `cmd`, `bin` or `mingw64\bin` folder), else in Git's usual install folders. Only a path that names its drive or
 * its share counts, so a relative one is never found again in the folder the check runs in. Undefined on Windows with
 * none.
 */
export function shProgram(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, exists: (path: string) => boolean = existsSync): string | undefined {
  if (platform !== "win32") return "sh";
  const roots: string[] = [];
  for (const folder of pathFolders(env.Path ?? env.PATH ?? "").filter(qualified)) {
    if (!exists(win32.join(folder, "git.exe"))) continue;
    const parent = win32.dirname(folder);
    const name = win32.basename(folder).toLowerCase();
    if (name === "bin" && win32.basename(parent).toLowerCase() === "mingw64") roots.push(win32.dirname(parent));
    else if (name === "cmd" || name === "bin") roots.push(parent);
  }
  for (const programs of [env.ProgramW6432, env.ProgramFiles, env["ProgramFiles(x86)"]]) if (programs) roots.push(win32.join(programs, "Git"));
  if (env.LOCALAPPDATA) roots.push(win32.join(env.LOCALAPPDATA, "Programs", "Git"));
  for (const root of roots.filter(qualified)) {
    for (const sh of [win32.join(root, "bin", "sh.exe"), win32.join(root, "usr", "bin", "sh.exe")]) if (exists(sh)) return sh;
  }
  return undefined;
}

/** The argv that runs the command line `line` in sh, as `shProgram` finds it; undefined on a Windows with no sh. */
export function shArgv(line: string, platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env, exists: (path: string) => boolean = existsSync): string[] | undefined {
  const sh = shProgram(platform, env, exists);
  return sh === undefined ? undefined : [sh, "-c", line];
}
