import { readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import { join, relative, sep } from "node:path";

/** How long removeTestFolder waits for what the test started to stop before it removes the folder anyway. */
const quietWaitMs = 15_000;

/** The real setTimeout, taken before any test mocks the timers (t.mock.timers), whose clock a wait here can't move. */
const realSetTimeout = globalThis.setTimeout;

const listing = (path: string) => {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
};
const text = (path: string) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
};
const link = (path: string) => {
  try {
    return readlinkSync(path);
  } catch {
    return "";
  }
};

/** Every process this one started, and every process those started, still running, from Linux's /proc; none elsewhere. */
function descendants(pid: string | number = "self"): string[] {
  const children = listing(`/proc/${pid}/task`).flatMap(task => text(`/proc/${pid}/task/${task}/children`).split(" ").filter(Boolean));
  // A process that exited and wasn't reaped yet (a zombie) writes nothing more.
  return children.filter(child => !/^\d+ \(.*\) Z /s.test(text(`/proc/${child}/stat`))).flatMap(child => [child, ...descendants(child)]);
}

/**
 * The processes this one started, directly or not, that can still write into `folder`: one working in it, holding a
 * file in it open, or naming it on its command line. Each by its pid and command line.
 */
function writersInto(folder: string): string[] {
  // /proc names the paths a process uses with every link resolved.
  const real = (() => {
    try {
      return realpathSync(folder);
    } catch {
      return folder;
    }
  })();
  const inside = (path: string) => path === real || path.startsWith(real + sep);
  return descendants().flatMap(pid => {
    const command = text(`/proc/${pid}/cmdline`).replaceAll("\0", " ").trim();
    const uses = inside(link(`/proc/${pid}/cwd`)) || command.includes(folder) || command.includes(real) || listing(`/proc/${pid}/fd`).some(fd => inside(link(`/proc/${pid}/fd/${fd}`)));
    return uses ? [`${pid} ${command.slice(0, 120)}`] : [];
  });
}

/** How many file system calls of this process are in flight: an fs callback or promise not yet settled. */
const pendingFileCalls = () => process.getActiveResourcesInfo().filter(resource => resource === "FSReqCallback" || resource === "FSReqPromise").length;

/** What `folder` holds, relative to it, for a message. */
export async function holding(folder: string): Promise<string> {
  const held = await readdir(folder, { recursive: true }).then(entries => entries.map(entry => relative(folder, join(folder, entry))), () => []);
  return `${held.slice(0, 20).join(", ") || "nothing"}${held.length > 20 ? ` and ${held.length - 20} more` : ""}`;
}

/**
 * Removes `folder`, a temporary folder of a test that runs real Atomic, once nothing the test started can still write
 * into it: no process this one started works in it or holds a file there open, and no file system call of this process
 * is in flight. An agent host finishes some writes after the work that started them returned (a transpile it
 * caches, a models.json), and one that lands while the folder is removed fails the removal with ENOTEMPTY, or puts the
 * folder back. The wait is bounded; then the removal tries again for a while, for a file something that just closed
 * left. When the folder still won't go, the error says what it holds and what still writes into it.
 */
export async function removeTestFolder(folder: string): Promise<void> {
  // Two looks in a row with nothing in flight, so a write chained on one that just ended (a rename after its write) counts.
  for (let waited = 0, quiet = 0; waited < quietWaitMs && quiet < 2; waited += 25) {
    quiet = pendingFileCalls() === 0 && writersInto(folder).length === 0 ? quiet + 1 : 0;
    if (quiet < 2) await new Promise(resolve => realSetTimeout(resolve, 25));
  }
  try {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch (error) {
    const writers = writersInto(folder);
    throw new Error(`${(error as Error).message}; it now holds ${await holding(folder)}${writers.length ? `, and these still write into it: ${writers.join("; ")}` : ""}`, { cause: error });
  }
}
