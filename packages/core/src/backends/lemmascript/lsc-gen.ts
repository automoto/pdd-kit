/**
 * `lsc gen --backend=lean` run through any runner of the pinned lsc, and what it printed: what the backend's resolution,
 * its report and the trust gate all read from it. It imports only Node's own modules and pdd-kit's plain ones, so the
 * trust gate, one file, carries it.
 */
import { randomBytes } from "node:crypto";
import { constants, type BigIntStats } from "node:fs";
import { lstat, open, readFile, type FileHandle } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

import { readLscGen } from "../../readers/lsc-gen.ts";
import { printedTail } from "../../workflows/lib/printed-path.ts";
import { realPathAsStored } from "../../workflows/lib/repository-paths.ts";
import { markedTexts, reasonOf } from "./drift-rules.ts";
import { lscPin } from "./pins.ts";

/** One run of the pinned lsc: whether it succeeded, what it printed, and why it failed in lsc's own words, empty when it succeeded. */
export type LscOutcome = { ok: boolean; stdout: string; stderr: string; why: string };

/**
 * Runs the pinned lsc with `args`, in the folder the caller chose: with `node`, Node.js flags before lsc's own entry,
 * when given, and then with none of Node.js's settings from the environment (`NODE_` variables); `env` is added to the
 * environment.
 */
export type LscRunner = (args: readonly string[], options?: { node?: readonly string[]; env?: Readonly<Record<string, string>> }) => Promise<LscOutcome>;

/** `lsc`'s own message for a failed run: the `ERROR:` lines it printed, which are what a refused construct says. */
export function lscReason(stderr: string, stdout: string, fallback: string): string {
  return reasonOf(markedTexts(`${stderr}\n${stdout}`.split("\n"), "ERROR:").map(printedTail), fallback);
}

/** The text of each `WARNING:` line in what `lsc` printed. lsc prints its soundness warnings, such as `===` on non-primitive operands, to standard error and still exits 0. */
export function lscWarnings(stderr: string, stdout: string): string[] {
  return markedTexts(`${stderr}\n${stdout}`.split("\n"), "WARNING:").map(printedTail);
}

export type Generated = {
  /** `lsc gen --backend=lean` failed: its message, which is what a refused construct says. */
  refused?: string;
  /** The files `gen` wrote, by absolute path, as it wrote them. */
  files: Map<string, string>;
  /** What each of those files held before, by absolute path; absent for a file `gen` created. */
  before: Map<string, string>;
  /** The `WARNING:` lines `gen` printed. */
  warnings: string[];
};

/**
 * The flag for an open that follows no link at its name, where the system has one; Windows hasn't, and the identity
 * checks hold there.
 */
const noFollow = constants.O_NOFOLLOW ?? 0;

/** Opening without waiting, as opening a FIFO with no writer would, before it is known to be a file. */
const noWait = constants.O_NONBLOCK ?? 0;

/** Whether `error`, from an open that follows no link at its name, says something other than a file is there. */
const notAFile = (error: unknown) =>
  ["ELOOP", "EMLINK", "EISDIR", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "");

/**
 * Whether the file `handle` has open is a regular file, and the one `path` names now, with no link at its name: looked
 * at after the open, so nothing can be put in its place between a look and the open.
 */
async function openedAt(handle: FileHandle, path: string): Promise<boolean> {
  // As big integers: an NTFS file index has 64 bits, more than a number holds exactly.
  const held = await handle.stat({ bigint: true });
  const named = await lstat(path, { bigint: true }).catch(() => undefined);
  return held.isFile() && named?.isFile() === true && sameFile(held, named);
}

/** Whether two looks at a file saw the same file. */
const sameFile = (one: BigIntStats, other: BigIntStats) => one.dev === other.dev && one.ino === other.ino;

/**
 * The bytes the file at `path` holds, read through an open that follows no link at its name, or nothing when it isn't
 * there. Anything there but a regular file, or a look that fails, throws: it is never taken for no file.
 */
async function readRegular(path: string): Promise<Buffer | undefined> {
  let handle: FileHandle;
  try {
    handle = await open(path, constants.O_RDONLY | noFollow | noWait);
  } catch (error) {
    if (notAFile(error)) throw new Error("isn't a regular file");
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    // Where an open follows a link at its name (Windows), a link to nothing fails as a missing file would: only a
    // name that holds nothing at all is no file.
    const named = await lstat(path).catch((looked: NodeJS.ErrnoException) => {
      if (looked.code === "ENOENT") return undefined;
      throw looked;
    });
    if (named !== undefined) throw new Error("isn't a regular file");
    return undefined;
  }
  try {
    if (!await openedAt(handle, path)) throw new Error("isn't a regular file");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

/** Why {@link readRegular} couldn't read a file: what it found there, or the system's error. */
function unreadable(error: unknown): string {
  const { code, message } = error as NodeJS.ErrnoException;
  return code === undefined ? message : `can't be read: ${message}`;
}

/** What {@link generateLean} answers when it doesn't run `lsc gen`, and why. */
const notRun = (why: string): Generated =>
  ({ refused: `${why}, so pdd-kit didn't run lsc gen`, files: new Map(), before: new Map(), warnings: [] });

/**
 * The names of the files `lsc gen --backend=lean` writes beside the source `source`, whose text is `text`, as lsc
 * names them: `<base>.types.lean` and `<base>.def.lean`, `<base>` being the name the first `//@ lean-module <name>` in
 * the text gives, or the source's name less `.ts`.
 */
function leanOutputs(source: string, text: string): string[] {
  const base = /\/\/@ lean-module ([A-Za-z0-9_.\-]+)/.exec(text)?.[1] ?? basename(source, ".ts");
  return [`${base}.types.lean`, `${base}.def.lean`];
}

/**
 * The fixed message every change the capture preload refuses throws with, which {@link generateLean} knows: a pinned lsc
 * that changes the file system or starts a program any way but the one write it captures is refused, never let write.
 */
export const lscGenDenied = "pdd-kit runs lsc gen without letting it change anything";

/**
 * The module the child Node that runs `lsc gen` loads before lsc's own (`--import`): node:fs's `writeFileSync`, the one
 * way the pinned lsc writes its outputs (`leanGen`), captures instead, and prints each file it would write as one line
 * that starts with the run's nonce (`PDD_KIT_LSC_GEN_NONCE`), its path and its bytes in base64. Every other way to change
 * the file system (node:fs's sync, callback and promise forms; an open with a flag that writes; a write to any file but
 * standard output and error), to start a program (node:child_process, a cluster fork) or a thread (node:worker_threads)
 * prints the way's name on a line of the nonce's, then throws {@link lscGenDenied} and that name. It sets
 * PDD_KIT_LSC_GEN_CAPTURED=1, so a stand-in for lsc in a test can tell it may write nothing. Its imports are indented, so
 * the trust gate's bundler, which reads a line that starts with `import` as one of this file's own, reads them as text.
 */
const capturePreload = `
  import fs from "node:fs";
  import childProcess from "node:child_process";
  import cluster from "node:cluster";
  import workerThreads from "node:worker_threads";
  import { syncBuiltinESMExports } from "node:module";
  import { resolve } from "node:path";
  import { fileURLToPath } from "node:url";
const nonce = process.env.PDD_KIT_LSC_GEN_NONCE;
delete process.env.PDD_KIT_LSC_GEN_NONCE;
process.env.PDD_KIT_LSC_GEN_CAPTURED = "1";
const denied = name => {
  process.stdout.write(nonce + " " + JSON.stringify({ denied: name }) + "\\n");
  throw new Error(${JSON.stringify(lscGenDenied)} + ": " + name);
};
const deny = (owner, name) => { if (typeof owner[name] === "function") owner[name] = () => denied(name); };
const writing = fs.constants.O_WRONLY | fs.constants.O_RDWR | fs.constants.O_CREAT | fs.constants.O_TRUNC | fs.constants.O_APPEND;
const writes = flags => flags === undefined || flags === null ? false : typeof flags === "number" ? (flags & writing) !== 0 : !/^(r|rs|sr)$/.test(String(flags));
const changes = ["writeFile", "appendFile", "mkdir", "mkdtemp", "rm", "rmdir", "unlink", "rename", "copyFile", "cp", "symlink", "link", "chmod", "lchmod", "fchmod", "chown", "lchown", "fchown", "utimes", "lutimes", "futimes", "truncate", "ftruncate", "writev", "fsync", "fdatasync"];
for (const name of changes) {
  deny(fs, name);
  deny(fs, name + "Sync");
  deny(fs.promises, name);
}
deny(fs, "createWriteStream");
for (const name of ["open", "openSync"]) {
  const real = fs[name];
  fs[name] = (path, flags, ...rest) => writes(flags) ? denied(name) : real(path, flags, ...rest);
}
const realPromisesOpen = fs.promises.open;
fs.promises.open = (path, flags, ...rest) => writes(flags) ? denied("promises.open") : realPromisesOpen(path, flags, ...rest);
for (const name of ["write", "writeSync"]) {
  const real = fs[name];
  fs[name] = (fd, ...rest) => fd === 1 || fd === 2 ? real(fd, ...rest) : denied(name);
}
fs.writeFileSync = (file, data, options) => {
  if (typeof file === "number") denied("writeFileSync to a descriptor");
  const path = resolve(file instanceof URL ? fileURLToPath(file) : String(file));
  const encoding = typeof options === "string" ? options : options?.encoding ?? "utf8";
  const bytes = typeof data === "string" ? Buffer.from(data, encoding) : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  process.stdout.write(nonce + " " + JSON.stringify({ path, bytes: bytes.toString("base64") }) + "\\n");
};
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) deny(childProcess, name);
deny(cluster, "fork");
workerThreads.Worker = class { constructor() { denied("Worker"); } };
syncBuiltinESMExports();
`;

/**
 * Runs the pinned `lsc gen --backend=lean` on the TypeScript file `file` from `cwd`, in place, where it takes its
 * imports, tsconfig and lemmascript.json, and keeps what it generated without letting it write: a child Node runs
 * lsc's own command with {@link capturePreload}, which captures the outputs lsc writes and refuses every other change,
 * under Node.js's permission model, which lets it read and nothing else, and with no Node.js settings from the
 * environment (the runner leaves them out when it is given Node.js flags, as runLsc and the trust gate's runner do). The project is never written to, and lsc's own refusals and WARNING lines are its own,
 * byte for byte. Only the source's own `.types.lean` and `.def.lean` are taken (see leanOutputs); a captured path
 * other than those, a change the preload or the permission model refused, or outputs lsc says it wrote and that
 * weren't captured, is a refusal. `before` is what the
 * project holds at those two names, each read only while it is a regular file; one that is anything else, or can't be
 * read, stops it before lsc runs.
 */
export async function generateLeanWith(lsc: LscRunner, file: string, cwd: string): Promise<Generated> {
  // The source as lsc names it, run in `cwd`, whose path its process holds really: a relative name from there.
  let ranIn: string;
  let source: string;
  try {
    ranIn = realPathAsStored(cwd);
    source = isAbsolute(file) ? resolve(file) : resolve(ranIn, file);
  } catch (error) {
    return notRun(`${cwd} can't be read: ${(error as Error).message}`);
  }
  let outputs: string[];
  try {
    outputs = leanOutputs(source, await readFile(source, "utf8")).map(name => join(dirname(source), name));
  } catch (error) {
    return notRun(`${file} can't be read: ${(error as Error).message}`);
  }
  const before = new Map<string, string>();
  for (const path of outputs) {
    try {
      const bytes = await readRegular(path);
      if (bytes !== undefined) before.set(path, bytes.toString("utf8"));
    } catch (error) {
      return notRun(`${path} ${unreadable(error)}`);
    }
  }
  const nonce = randomBytes(16).toString("hex");
  // Node.js's permission model holds the child to reading alone, whatever the preload's capture misses: any write, any
  // program or thread it starts, and any native addon is refused by Node.js itself.
  const node = ["--permission", "--allow-fs-read=*", `--import=data:text/javascript,${encodeURIComponent(capturePreload)}`];
  const run = await lsc(["gen", "--backend=lean", file], { node, env: { PDD_KIT_LSC_GEN_NONCE: nonce, LC_ALL: "C" } });
  const { records, unread: garbled } = readLscGen(run.stdout, run.stderr, nonce);
  const files = new Map<string, string>();
  const others: string[] = [];
  // Every path the preload captured, and each file lsc's own Generated: lines name, from the folder it ran in.
  const captured = new Set<string>();
  const said: string[] = [];
  // The first change the preload, or Node.js's permission model, refused.
  let deniedBy: string | undefined;
  for (const record of records) {
    if (record.kind === "denied") deniedBy ??= record.way;
    else if (record.kind === "said") said.push(resolve(ranIn, record.path));
    else {
      captured.add(record.path);
      if (outputs.includes(record.path)) files.set(record.path, record.bytes.toString("utf8"));
      else others.push(record.path);
    }
  }
  const uncaptured = deniedBy === undefined ? said.filter(path => !captured.has(path)) : [];
  const refused = [
    ...deniedBy !== undefined
      ? [`the pinned lsc ${lscPin.version} tried to change the file system or start a program with ${deniedBy}, which pdd-kit never lets lsc gen do; this pdd-kit takes lsc ${lscPin.version}'s outputs only as it writes them with writeFileSync`]
      : run.ok ? [] : [run.why],
    ...others.length ? [`lsc gen wrote ${others.join(", ")}, which aren't the source's .types.lean or .def.lean, so pdd-kit took none of it`] : [],
    ...uncaptured.length ? [`lsc gen said it wrote ${uncaptured.join(", ")}, which pdd-kit didn't capture, so the pinned lsc ${lscPin.version} doesn't write them as this pdd-kit takes them`] : [],
    ...garbled.length ? [`lsc gen's run printed lines pdd-kit's capture can't read: ${garbled.join("; ")}`] : [],
  ];
  return { ...refused.length ? { refused: refused.join("; ") } : {}, files, before, warnings: lscWarnings(run.stderr, run.stdout) };
}
