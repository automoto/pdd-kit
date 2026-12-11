import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";

import { runProcess } from "../workflows/lib/processes.ts";
import { UsageError } from "./tool-help.ts";
import { printedPath } from "../workflows/lib/printed-path.ts";

/**
 * Throws when the program a tool runs isn't there to start, naming it and `fix`, so `pdd-kit tool` exits 1 with the fix
 * instead of printing a report of nothing. `argv` is a cheap call of the program, such as `cargo --version`, run in
 * `folder.path`, the folder the tool works in, which `folder.option` names. A folder that isn't there is the caller's
 * mistake, said first and exiting 2, since a start in a missing folder fails as a missing program does. A program that
 * starts and fails is left to the tool, whose report says what it said.
 */
export async function requireProgram(argv: readonly [string, ...string[]], folder: { path: string; option?: string }, signal: AbortSignal, fix: string): Promise<void> {
  await requireFolder(folder);
  const run = await runProcess([...argv], { cwd: folder.path, timeoutMs: 60_000, signal });
  if (run.error !== undefined) throw new Error(`${argv[0]} isn't installed or isn't on PATH (${run.error}). ${fix}`);
}

/** Throws a usage error, exit 2, unless `folder.path`, which `folder.option` names, is a folder. */
export async function requireFolder(folder: { path: string; option?: string }): Promise<void> {
  if (!(await stat(folder.path).catch(() => undefined))?.isDirectory()) throw new UsageError(`${folder.option === undefined ? "The folder" : folder.option} ${printedPath(folder.path)} isn't a folder. Name the folder that holds the project.`);
}

/**
 * Throws, naming `fix`, unless the program a tool runs from a checkout pdd-kit builds is built at `path`: a file there
 * that this user may run, not a folder or a file without execute permission; or, with `executable` false, a file another
 * program runs, such as a .NET assembly dotnet runs.
 */
export async function requireBuilt(name: string, path: string, fix: string, executable = true): Promise<void> {
  const found = await stat(path).catch(() => undefined);
  if (found === undefined) throw new Error(`${name} isn't built at ${printedPath(path)}. ${fix}`);
  if (!found.isFile()) throw new Error(`${name} isn't built at ${printedPath(path)}: a folder is there, not the program. ${fix}`);
  if (executable && !await access(path, constants.X_OK).then(() => true, () => false)) throw new Error(`${name} at ${printedPath(path)} can't be run: the file has no execute permission for this user. ${fix}`);
}

/** Throws, naming `fix`, when the program at `path` the tool ran couldn't start (`error`), however it passed requireBuilt. */
export function requireStarted(name: string, path: string, error: string | undefined, fix: string): void {
  if (error !== undefined) throw new Error(`${name} at ${printedPath(path)} couldn't start (${error}). ${fix}`);
}
