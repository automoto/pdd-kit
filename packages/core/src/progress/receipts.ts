import { createHash } from "node:crypto";
import { join, posix } from "node:path";

import { containedFolder } from "../backends/contained-writes.ts";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { notOnPath, resolveProgram, spawnProgram } from "../program-launch.ts";
import { readIndexEntries } from "../readers/git-index.ts";
import { readNulList } from "../readers/git-list.ts";
import { keepsProgress, readProjectFile, stateFolder, writeState } from "./progress-record.ts";
import { openBelow } from "./project-files.ts";
import { currentProof, recordedWorktree } from "./step-rules.ts";

/**
 * What a gate tool's run was given to check: a file, or a folder and everything in it (`folder`), by its path from the
 * project's top with `/` between names, "" for the top itself.
 */
export interface ReceiptTarget { path: string; folder: boolean }

/** What one run of a gate tool found about the project's files as they were then, and what it was given to check. */
export interface ReceiptRun { exitCode: number; worktree: string | undefined; targets: ReceiptTarget[]; at: string }

/** A backend's tool's runs in the project: the last run of each set of targets it was given, newest first. */
export interface Receipt { backend: string; tool: string; runs: ReceiptRun[] }

/** How many sets of targets a receipt keeps the last run of. */
const keptRuns = 64;

/** One key for a set of targets, whatever order a run named them in and however often it named one. */
const targetsKey = (targets: readonly ReceiptTarget[]) => JSON.stringify([...new Set(targets.map(({ path, folder }) => JSON.stringify([path, folder])))].sort());

/** A target file's path without its last extension, as step-rules.ts's covers takes it: "" for a name with no extension. */
export const stemOf = (path: string) => /^(.*\/)?([^/]+)\.[^./]+$/.exec(path)?.slice(1).join("") ?? "";

/** The closest Cargo boundary at or above the given project-relative folder, or the project top. */
export async function crateBoundary(root: string, folder: string): Promise<string> {
  const files = await containedFolder(root);
  try {
    for (let dir = folder; dir !== "." && dir !== ""; dir = posix.dirname(dir)) {
      if (await files.kind(join(root, dir, "Cargo.toml")) !== "missing") return dir;
    }
    return "";
  } finally {
    files.close();
  }
}

/** The tools whose runs leave a receipt. */
export const receiptTools: ReadonlySet<string> = new Set(["trust", "tlc", "ready"]);

/** A backend's or tool's name, as a receipt's file is named by: never a path. */
const namePattern = /^[a-z0-9][a-z0-9-]*$/;

/** The path of `backend`'s `tool` receipt in the state folder; throws for a name that isn't a backend's or tool's. */
const receiptName = (backend: string, tool: string) => {
  if (!namePattern.test(backend) || !namePattern.test(tool)) throw new Error(`${JSON.stringify(backend)} and ${JSON.stringify(tool)} aren't a backend's and a tool's names`);
  return join("receipts", `${backend}-${tool}.json`);
};

/**
 * What git prints for `args`, run in `root` with no locale of the user's; rejects when git fails or there is none. Git
 * reads the repository at `root` alone: no GIT_ variable of the caller's, which could name another repository, index,
 * object store or config, reaches it, and the repository's file monitor, a command its config may name, never runs.
 */
function gitOutput(root: string, args: readonly string[], signal?: AbortSignal): Promise<Buffer> {
  return new Promise((done, fail) => {
    const git = resolveProgram("git");
    if (git === undefined) return fail(new Error(notOnPath("git")));
    const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name))), LC_ALL: "C" };
    const child = spawnProgram(git, ["-c", "core.fsmonitor=false", "-C", root, ...args], { signal, stdio: ["ignore", "pipe", "pipe"], env });
    const kept: Buffer[] = [];
    let errors = "";
    child.stdout.on("data", (chunk: Buffer) => void kept.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => void (errors += chunk.toString()));
    child.on("error", fail);
    child.on("close", code => code === 0 ? done(Buffer.concat(kept)) : fail(new Error(`git ${args[0]} exited ${code}: ${errors.trim()}`)));
  });
}

const smallFile = 1 << 20;
const hashingAtOnce = 8;

/** A blob id of `bytes` as git computes it: `blob <size>\0`, then the bytes, by the repository's hash. */
const blobOf = (bytes: Buffer, algorithm: "sha1" | "sha256") => createHash(algorithm).update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

/**
 * What is at `path`, below `root`, now: its mode, as git names one, and its git blob id, computed as git computes it,
 * streaming a file so a large one never sits in memory. A link is named `120000` and its target's text, as git stores a
 * link, never followed; a file `100755` when it may run, else `100644`. Something that isn't there is `missing`, a
 * folder `folder`, anything else `other`. Nothing is read through a link (see openBelow): the path is opened first, then
 * looked at, so nothing put at the path after a look is read in its place. Any other error throws, so the files'
 * fingerprint is never one that hides what couldn't be read.
 */
async function blobIdOf(root: string, path: string, algorithm: "sha1" | "sha256"): Promise<string> {
  const opened = await openBelow(root, join(root, path));
  if (opened.kind === "link") return `120000 ${blobOf(Buffer.from(opened.target), algorithm)}`;
  if (opened.kind !== "file") return opened.kind;
  const { handle, found } = opened;
  try {
    const mode = (found.mode & 0o111n) === 0n ? "100644" : "100755";
    const hash = createHash(algorithm).update(`blob ${found.size}\0`);
    if (found.size <= BigInt(smallFile)) return `${mode} ${hash.update(await handle.readFile()).digest("hex")}`;
    await pipeline(handle.createReadStream({ highWaterMark: 1 << 20, autoClose: false }), new Writable({ write(chunk: Buffer, _encoding, next) { hash.update(chunk); next(); } }));
    return `${mode} ${hash.digest("hex")}`;
  } finally {
    await handle.close();
  }
}

/** `work` on each of `items`, at most `limit` at a time, with each result at its item's place. */
async function eachAtMost<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const at = next++;
      results[at] = await work(items[at]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

const outsideState = [".", ":(exclude).pdd-kit"];
const isPlanDocument = (path: string) => path.startsWith("plans/") && path.endsWith(".md");

/**
 * One SHA-256 over every file of the project git doesn't ignore, by mode and content, leaving out .pdd-kit and Markdown
 * plans. Each file is named by its mode and git blob id: git's index gives them for a file git sees unchanged, and only
 * the files git lists as modified or untracked are read (see blobIdOf), streamed, so the cost follows what changed and a
 * file whose content is the same gets the same id however its timestamps moved. Undefined when the project isn't a git
 * repository, or git's listing of it, or a file it lists, can't all be read, so no receipt can match files it didn't read.
 */
export async function worktreeState(root: string, signal?: AbortSignal): Promise<string | undefined> {
  const ids = new Map<string, string>();
  try {
    const index = readIndexEntries(await gitOutput(root, ["ls-files", "-s", "-z", "--", ...outsideState], signal));
    const changed = readNulList(await gitOutput(root, ["ls-files", "-z", "--modified", "--others", "--exclude-standard", "--", ...outsideState], signal));
    if (index.unread.length > 0 || changed.unread.length > 0) return undefined;
    const algorithm = index.records[0]?.object.length === 64 ? "sha256" : "sha1";
    for (const entry of index.records) {
      if (!isPlanDocument(entry.path)) ids.set(`${entry.path}\0${entry.stage}`, `${entry.mode} ${entry.object}`);
    }
    const paths = [...new Set(changed.records)].filter(path => !isPlanDocument(path));
    const blobs = await eachAtMost(paths, hashingAtOnce, path => blobIdOf(root, path, algorithm));
    paths.forEach((path, at) => ids.set(`${path}\u00000`, blobs[at]!));
  } catch (error) {
    if (signal?.aborted) throw error;
    return undefined;
  }
  const hash = createHash("sha256");
  for (const key of [...ids.keys()].sort()) hash.update(`${key}\0${ids.get(key)}\n`);
  return hash.digest("hex");
}

/**
 * Whether the files' fingerprint reads each of `paths`, given from the project's top with `/` between names: git lists
 * it as a file of the project it doesn't ignore (as worktreeState reads them), outside .pdd-kit, and it is a file reached
 * through no link, at it or on the way to it, whose target's content the fingerprint wouldn't read. A run is shown
 * current on such a file alone.
 */
export async function inFingerprint(root: string, paths: readonly string[], signal?: AbortSignal): Promise<boolean> {
  if (paths.length === 0) return true;
  if (paths.some(path => path === "" || path === ".pdd-kit" || path.startsWith(".pdd-kit/") || isPlanDocument(path))) return false;
  try {
    // Only whether each path is listed matters, so the listing is matched name for name, and a name it can't decode simply
    // matches none of them.
    const listed = new Set((await gitOutput(root, ["--literal-pathspecs", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...paths], signal)).toString("utf8").split("\0"));
    if (!paths.every(path => listed.has(path))) return false;
    // Opened below the root without following a link, on the way or at the file: a folder that is a link keeps its files
    // in git's index, but the fingerprint reads only the link's text.
    for (const path of paths) {
      const opened = await openBelow(root, join(root, path));
      if (opened.kind !== "file") return false;
      await opened.handle.close();
    }
    return true;
  } catch (error) {
    if (signal?.aborted) throw error;
    return false;
  }
}

/**
 * Records that `backend`'s `tool` exited with `exitCode` on the project's files as they are now, given `targets` to
 * check, when the project keeps a progress record: the run replaces the last one given the same targets, and the runs
 * of other targets stay. For a proof, `before` is the fingerprint when the tool started ("" if unreadable). Only a
 * stable run can show a current proof. Returns whether the receipt was written and, when given, the fingerprint held.
 */
export async function issueReceipt(root: string, backend: string, tool: string, exitCode: number, targets: readonly ReceiptTarget[] = [], signal?: AbortSignal, before?: string): Promise<boolean> {
  // An exit status is a whole number, as the proved rules below read it: anything else is no run to record.
  const at = new Date().toISOString();
  if (!Number.isSafeInteger(exitCode) || !await keepsProgress(root)) return false;
  // A failed run replaces any earlier pass on these targets without a fingerprint.
  // Leave cancellation to worktreeState so it still rejects before writing a receipt.
  const completedFailure = exitCode !== 0 && !signal?.aborted;
  const now = completedFailure ? "" : await worktreeState(root, signal) ?? "";
  const stable = before === undefined || currentProof(exitCode, before, now);
  const worktree = recordedWorktree(exitCode, stable ? now : "") || undefined;
  const run: ReceiptRun = { exitCode, worktree, targets: [...targets], at };
  const key = targetsKey(run.targets);
  const written = await writeState(root, receiptName(backend, tool), text => {
    const earlier = parseReceipt(text, backend, tool)?.runs ?? [];
    if (exitCode === 0 && earlier.some(other => other.exitCode !== 0 && other.at > at && targetsKey(other.targets) === key)) return undefined;
    const runs = [run, ...earlier.filter(other => targetsKey(other.targets) !== key)].slice(0, keptRuns);
    const receipt: Receipt = { backend, tool, runs };
    return `${JSON.stringify({ version: 3, ...receipt }, null, 2)}\n`;
  });
  return written && stable;
}

const isTarget = (value: unknown): value is ReceiptTarget =>
  typeof value === "object" && value !== null && typeof (value as ReceiptTarget).path === "string" && typeof (value as ReceiptTarget).folder === "boolean";

/** `value` as a run of a receipt, or undefined when it isn't one. A run from before runs named their targets checked none. */
function runOf(value: unknown): ReceiptRun | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const run = value as Record<string, unknown>;
  // An exit status is a whole number, as the proved rules read it.
  if (typeof run.exitCode !== "number" || !Number.isSafeInteger(run.exitCode) || typeof run.at !== "string") return undefined;
  if (run.worktree !== undefined && run.worktree !== null && typeof run.worktree !== "string") return undefined;
  const targets = run.targets ?? [];
  if (!Array.isArray(targets) || !targets.every(isTarget)) return undefined;
  return { exitCode: run.exitCode, worktree: typeof run.worktree === "string" ? run.worktree : undefined, targets: targets.map(({ path, folder }) => ({ path, folder })), at: run.at };
}

/**
 * The receipt of `backend`'s `tool` runs in the project, or undefined when there is none it can read: it is read
 * through the project's folder handle, never through a link. Proof receipts before version 3 can conflate scoped
 * Verus runs and TLC configurations, so they cannot establish coverage. Ready checks have no targets.
 */
export async function readReceipt(root: string, backend: string, tool: string): Promise<Receipt | undefined> {
  try {
    const text = await readProjectFile(root, join(stateFolder(root), receiptName(backend, tool)));
    return parseReceipt(text, backend, tool);
  } catch {
    return undefined;
  }
}

function parseReceipt(text: string | undefined, backend: string, tool: string): Receipt | undefined {
  try {
    if (text === undefined) return undefined;
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null) return undefined;
    const receipt = value as Record<string, unknown>;
    if (receipt.backend !== backend || receipt.tool !== tool) return undefined;
    if (receipt.version === 3 || (tool === "ready" && receipt.version === 2)) {
      if (!Array.isArray(receipt.runs)) return undefined;
      const runs = receipt.runs.map(runOf);
      return runs.every(run => run !== undefined) ? { backend, tool, runs: runs as ReceiptRun[] } : undefined;
    }
    if (tool !== "ready" || receipt.version !== undefined) return undefined;
    const run = runOf(receipt);
    return run === undefined ? undefined : { backend, tool, runs: [run] };
  } catch {
    return undefined;
  }
}
