import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, join } from "node:path";

/**
 * The other ways this host names the existing folder `folder`, whose own name has lowercase letters and more than eight
 * characters, that the system's own lookup of a real path (realpath(3), or GetFinalPathNameByHandle on Windows) names
 * back as the folder: that name in upper case where names compare without case (macOS's APFS as it comes, Windows), and
 * the folder's 8.3 short path on Windows. None where names keep their case and there are no short names, nor in a Linux
 * folder that ignores case, whose realpath keeps the case it was given.
 */
export function otherSpellings(folder: string): string[] {
  const real = realpathSync.native(folder);
  const spellings: string[] = [];
  const upper = join(dirname(real), basename(real).toUpperCase());
  if (upper !== real && existsSync(upper) && realpathSync.native(upper) === real) spellings.push(upper);
  if (process.platform === "win32") {
    const short = spawnSync("cmd.exe", ["/d", "/s", "/c", `"for %I in ("${real}") do @echo %~sI"`], { encoding: "utf8", windowsVerbatimArguments: true }).stdout.trim();
    if (short !== "" && short !== real) spellings.push(short);
  }
  return spellings;
}
