/**
 * Folders for tests that don't depend on the machine running them. Loaded first in every test file's process, this
 * module gives the process a temporary folder of its own, behind a link, and points TMPDIR (TEMP and TMP on Windows) at
 * the link. A test makes each folder it needs through the functions below, never under the runner's temporary folder
 * or home directly, which the hermetic-tests class guard (HT-3) checks.
 *
 * The folder is behind a link because macOS's /var is a link to /private/var: a path a test makes there and the real
 * path a tool reports for it must compare as the same, on every machine, not only on a Mac.
 */
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";

const windows = process.platform === "win32";

// A test file's process inherits the folder its runner made here: its own goes beside that one, not inside, so a path
// doesn't grow at each level.
const inherited = tmpdir();
const runner = basename(inherited) === "link" && basename(dirname(inherited)).startsWith("pdd-kit-tmp-") ? dirname(dirname(inherited)) : inherited;
/** Whether `folder`, where it really is, or a folder above that, holds a git checkout's `.git`. */
const inCheckout = (folder: string): boolean => {
  const checked = (at: string): boolean => existsSync(join(at, ".git")) || (dirname(at) !== at && checked(dirname(at)));
  try {
    return checked(realpathSync(folder));
  } catch {
    return checked(folder);
  }
};
// A runner can keep its temporary folder inside a git checkout, as an agent's worktree does, or reach one there through a
// link. A folder made there is the checkout's, reached through this process's link, and pdd-kit reads a project in it as
// the checkout's: the folder goes in the system's own temporary folder then, so no test's outcome hangs on where its
// runner keeps its own.
const system = windows ? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Temp") : "/tmp";
// With both in a checkout, no folder here keeps a test's outcome its own: the process stops, naming both.
const outsideCheckouts = (): string => {
  if (!inCheckout(runner)) return runner;
  if (!inCheckout(system)) return system;
  throw new Error(`The tests need a temporary folder outside any git checkout, and the runner's (${runner}) and the system's (${system}) are both inside one: point ${windows ? "TEMP" : "TMPDIR"} at a folder outside it.`);
};
const parent = outsideCheckouts();
const own = mkdtempSync(join(parent, "pdd-kit-tmp-"));
const linked = join(own, "link");
mkdirSync(join(own, "real"));
// A junction on Windows, which needs no privilege to make; elsewhere the type is ignored.
symlinkSync(join(own, "real"), linked, "junction");
for (const name of windows ? ["TEMP", "TMP"] : ["TMPDIR"]) process.env[name] = linked;
// Folders made outside this process's temporary folder, removed with it when the process exits.
const shortFolders: string[] = [];
process.on("exit", () => {
  for (const folder of [own, ...shortFolders]) {
    try {
      rmSync(folder, { recursive: true, force: true });
    } catch {
      // A folder a test left unreadable stays behind, as it would have in the runner's temporary folder.
    }
  }
});

/**
 * A new, empty folder in this process's temporary folder. It stays until the test file's process exits, so a test's
 * after hooks can still use it, even in a test that was cancelled: Node runs a test's after hooks in the order they were
 * added, and when it cancels a test it aborts the test's signal before running them, so the end of a test is no safe
 * place to remove it.
 */
export function temporary(prefix = "pdd-kit-test-"): string {
  // A prefix is the start of one name: one holding a separator would make the folder elsewhere, where exit never looks.
  // It's put after the separator as it is, never joined: a join would read "..", "." or "" as a path out of the folder.
  if (/[\\/]/.test(prefix)) throw new Error(`temporary() takes the start of a folder's name, not a path: ${prefix}`);
  return mkdtempSync(`${linked}${sep}${prefix}`);
}

/**
 * A home for the processes a test starts, to set as their HOME (and USERPROFILE on Windows), so nothing in the person's
 * home reaches them. It holds a git identity, so a test can commit, and empty shell start-up files: on Debian and
 * Ubuntu, `bash -c` reads ~/.bashrc when its stdin is a socket, as it is with Node's default stdio for a child.
 */
export function home(): string {
  const folder = temporary("pdd-kit-home-");
  writeFileSync(join(folder, ".gitconfig"), "[user]\n\tname = pdd-kit tests\n\temail = tests@example.com\n");
  for (const file of [".bashrc", ".profile"]) writeFileSync(join(folder, file), "");
  return folder;
}

/**
 * A new folder with a short path, as a machine's own /tmp is, removed when the test file's process exits: for a Unix
 * socket, whose whole path must fit in 104 bytes on macOS and 108 on Linux, which a folder in a long temporary folder
 * can exceed (/tmp/pk-XXXXXX leaves 90 bytes for the rest), or for a machine's /tmp that a test stands in for and whose
 * length shows in what it measures. On Windows, whose named pipes have no such limit but whose linker refuses a path of
 * more than 260 characters, it's in the runner's own temporary folder, beside this process's.
 */
export function shortSocketFolder(): string {
  const folder = mkdtempSync(windows ? join(parent, "pk-") : "/tmp/pk-");
  shortFolders.push(folder);
  return folder;
}
