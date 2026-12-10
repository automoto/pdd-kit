/**
 * Folders for tests that don't depend on the machine running them. Loaded first in every test file's process, this
 * module gives the process a temporary folder of its own, behind a link, and points TMPDIR (TEMP and TMP on Windows) at
 * the link. A test makes each folder it needs through the functions below, never under the runner's temporary folder
 * or home directly, which the hermetic-tests class guard (HT-3) checks.
 *
 * The folder is behind a link because macOS's /var is a link to /private/var: a path a test makes there and the real
 * path a tool reports for it must compare as the same, on every machine, not only on a Mac.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";

const windows = process.platform === "win32";

// A test file's process inherits the folder its runner made here: its own goes beside that one, not inside, so a path
// doesn't grow at each level.
const inherited = tmpdir();
const parent = basename(inherited) === "link" && basename(dirname(inherited)).startsWith("pdd-kit-tmp-") ? dirname(dirname(inherited)) : inherited;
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
 * length shows in what it measures. On Windows, whose named pipes have no such limit, it's in this process's temporary
 * folder.
 */
export function shortSocketFolder(): string {
  const folder = mkdtempSync(windows ? join(linked, "pk-") : "/tmp/pk-");
  if (!windows) shortFolders.push(folder);
  return folder;
}
