// The share of runMcpServer's lines in packages/core/src/mcp/server.ts that the replay's runs execute. It makes one
// private run folder (mkdtemp, mode 0700), records the same seeded runs again with replay.mjs (PDD_RECORD_ONLY, with
// NODE_V8_COVERAGE set to that folder in the child's environment), reads the servers' V8 coverage from it, removes it,
// and prints the percentage last.
//
// It reads and removes only that folder: before it lists, after it reads, and before it removes, the path must still be
// the directory it made (same device and inode, not a link, same real path, and this user's where the platform has user
// ids). Between those checks it assumes nothing else renames folders in the temporary folder, which mkdtemp's 0700
// folder and a private or sticky temporary folder give; it doesn't claim confinement against a concurrent rename.
import { spawnSync } from "node:child_process";
import { closeSync, constants, fstatSync, lstatSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const uid = process.getuid?.();
const ownedByUs = found => uid === undefined || Number(found.uid) === uid;

/**
 * The text of `path`, a regular file of this user, never through a link; undefined for anything else. It opens the
 * name first, with O_NOFOLLOW where the host has it and O_NONBLOCK so a FIFO can't hold the open, then checks what it
 * opened with fstat. It reads only when lstat of the name, taken after the open, sees no link and the same file (same
 * device and inode): on a host without O_NOFOLLOW the open follows a link, and this check refuses it.
 */
function readOwn(path, noFollow) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | noFollow | (constants.O_NONBLOCK ?? 0));
  } catch {
    return undefined;
  }
  try {
    const found = fstatSync(fd);
    if (!found.isFile() || !ownedByUs(found)) return undefined;
    const named = lstatSync(path, { throwIfNoEntry: false });
    if (!named || named.isSymbolicLink() || named.dev !== found.dev || named.ino !== found.ino) return undefined;
    return readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
}

/** A fresh private run folder in tmpdir, with the real path, device and inode it was made with. */
export function makeRunFolder() {
  const folder = mkdtempSync(join(tmpdir(), "mcp-roots-coverage-"));
  // NTFS file IDs can round to the same JS number. Decimal strings keep all the bits across JSON, too.
  const found = lstatSync(folder, { bigint: true });
  return { folder, real: realpathSync(folder), dev: String(found.dev), ino: String(found.ino) };
}

/** Throws unless `run`'s path is still the directory makeRunFolder made. */
function checkRunFolder(run) {
  const found = lstatSync(run.folder, { bigint: true });
  if (found.isSymbolicLink() || !found.isDirectory() || String(found.dev) !== run.dev || String(found.ino) !== run.ino || !ownedByUs(found)
      || realpathSync(run.folder) !== run.real) {
    throw new Error(`${run.folder} is no longer the run folder this script made; nothing was read or removed`);
  }
}

/**
 * The V8 coverage reports in `run`'s folder: regular files of this user named coverage-*.json, never through a link.
 * `noFollow` is the open flag that refuses a link, 0 on hosts without O_NOFOLLOW, where the lstat and identity checks
 * alone keep links out.
 */
export function readReports(run, noFollow = constants.O_NOFOLLOW ?? 0) {
  checkRunFolder(run);
  const reports = [];
  for (const name of readdirSync(run.folder)) {
    if (!/^coverage-[\w.-]+\.json$/.test(name)) continue;
    const text = readOwn(join(run.folder, name), noFollow);
    if (text !== undefined) reports.push(JSON.parse(text));
  }
  checkRunFolder(run);
  return reports;
}

/** Removes `run`'s folder, only when its path is still the directory makeRunFolder made. */
export function removeRunFolder(run) {
  checkRunFolder(run);
  rmSync(run.folder, { recursive: true });
}

/** The share of a function's lines that ran, by the innermost V8 range at each line's first character, in any run. */
export function lineCoverage(reports, file, first = "export async function runMcpServer(") {
  const url = pathToFileURL(file).href;
  const lines = readFileSync(file, "utf8").split("\n");
  const start = lines.findIndex(line => line.startsWith(first));
  const end = lines.findIndex((line, index) => index > start && line === "}");
  if (start < 0 || end < 0) throw new Error(`${file} has no complete range starting with ${first}`);
  const offsets = [];
  for (let index = 0, at = 0; index < lines.length; at += lines[index].length + 1, index++) offsets.push(at);
  const runs = reports.flatMap(report => report.result.filter(script => script.url === url).map(script => script.functions.flatMap(fn => fn.ranges)));
  const countAt = (ranges, offset) => {
    let best;
    for (const range of ranges) {
      if (range.startOffset <= offset && offset < range.endOffset && (!best || range.endOffset - range.startOffset <= best.endOffset - best.startOffset)) best = range;
    }
    return best?.count ?? 0;
  };
  const executed = new Map();
  for (let index = start; index <= end; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/**")) continue;
    const offset = offsets[index] + line.length - line.trimStart().length;
    executed.set(index + 1, runs.some(ranges => countAt(ranges, offset) > 0));
  }
  const missed = [...executed].filter(([, hit]) => !hit).map(([line]) => line);
  return { start: start + 1, end: end + 1, lines: executed.size, missed, percent: (100 * (executed.size - missed.length)) / executed.size };
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, "../../../../../..");
  const run = makeRunFolder();
  try {
    // Coverage is of a fresh recording: a PDD_RECORDED the environment names would replay saved runs, which run no server.
    const { PDD_RECORDED: _saved, ...inherited } = process.env;
    const recorded = spawnSync(process.execPath, [join(import.meta.dirname, "replay.mjs")], {
      cwd: import.meta.dirname,
      env: { ...inherited, PDD_RECORD_ONLY: "1", NODE_V8_COVERAGE: run.folder },
      stdio: ["ignore", "pipe", "inherit"],
      encoding: "utf8",
    });
    if (recorded.error) throw recorded.error;
    if (recorded.status !== 0) {
      throw new Error(`replay.mjs exited ${recorded.status ?? recorded.signal} while recording for coverage\n${recorded.stdout.trimEnd()}`);
    }
    const result = lineCoverage(readReports(run), join(root, "packages", "core", "src", "mcp", "server.ts"));
    console.log(`runMcpServer lines ${result.start}-${result.end}: ${result.lines - result.missed.length} of ${result.lines} executed; missed: ${result.missed.join(", ") || "none"}`);
    console.log(`${result.percent.toFixed(1)}%`);
  } finally {
    removeRunFolder(run);
  }
}
