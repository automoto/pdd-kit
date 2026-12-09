import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { symlink } from "node:fs/promises";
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

/** One way to name a project: its folder, and how a file in it is named that way. */
export type Spelling = { name: string; root: string; file(path: string): string };

/**
 * Each way a test can name the project at `root`, an existing folder: as created (by its real path, however the host's
 * temporary folder is reached), through a link to the project, under a link to the folder that holds it (as macOS's
 * temporary folder is), with the project named one way and its files another, with its files named through `alias`, a
 * link inside the project to its folder `aliased`, and in each of otherSpellings. The links outside the project are made
 * in `links`. A file is named from the project's root with `/` between names.
 */
export async function projectSpellings(root: string, links: string, alias: { alias: string; aliased: string }): Promise<Spelling[]> {
  const real = realpathSync.native(root);
  const linked = join(links, "project");
  const parent = join(links, "parent");
  const kind = process.platform === "win32" ? "junction" : "dir";
  await symlink(real, linked, kind);
  await symlink(dirname(real), parent, kind);
  await symlink(join(real, alias.aliased), join(real, alias.alias), kind);
  const under = join(parent, basename(real));
  const at = (folder: string) => (path: string) => join(folder, path);
  return [
    { name: "as created", root: real, file: at(real) },
    { name: "through a link to the project", root: linked, file: at(linked) },
    { name: "under a link to the folder that holds it", root: under, file: at(under) },
    { name: "through a link, with its files named as created", root: linked, file: at(real) },
    { name: "as created, with its files named through a link", root: real, file: at(linked) },
    { name: `with its files named through ${alias.alias}, a link inside it to ${alias.aliased}`, root: real, file: path => join(real, path.startsWith(`${alias.aliased}/`) ? `${alias.alias}${path.slice(alias.aliased.length)}` : path) },
    ...otherSpellings(real).map(other => ({ name: `as ${other === join(dirname(real), basename(real).toUpperCase()) ? "its name in upper case" : "its 8.3 short name"}`, root: other, file: at(other) })),
  ];
}
