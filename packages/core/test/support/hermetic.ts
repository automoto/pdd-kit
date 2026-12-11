/**
 * Folders for tests that don't depend on the machine running them. Loaded first in every test file's process, this
 * module gives the process a temporary folder of its own, behind a link, and points TMPDIR (TEMP and TMP on Windows) at
 * the link; and it gives the process a home of its own, HOME (USERPROFILE on Windows) and the XDG folders, keeping only
 * the person's rustup and Elan homes, and none of the runner's Cargo and Rust build settings. A test makes each folder
 * it needs through the functions below, never under the runner's temporary folder, home or Cargo build folder directly,
 * which the hermetic-tests class guard (HT-3) checks.
 *
 * The folder is behind a link because macOS's /var is a link to /private/var: a path a test makes there and the real
 * path a tool reports for it must compare as the same, on every machine, not only on a Mac. Like macOS's own
 * /var/folders/…/T, the folder is a real one reached through the link, not the link itself: .NET on macOS opens TMPDIR
 * with O_NOFOLLOW for a named mutex, which the dotnet command's first run takes for NuGet's migrations, and fails when
 * TMPDIR is itself a link.
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const windows = process.platform === "win32";

/**
 * pdd-kit's tools folder as this process found it, before support/setup.ts points PDD_KIT_TOOLS_HOME at an empty one
 * of its own: where a test reads what a pinned tool carries, such as the pinned lsc's TypeScript compiler, and never
 * installs or writes. CI's Linux test runners install the pinned lsc there, so those tests run instead of skipping.
 */
export const pinnedTools = resolve(process.env.PDD_KIT_TOOLS_HOME?.trim() || join(homedir(), ".pdd-kit", "tools"));

/**
 * The person's own home, Rust homes and Elan home, as they were when this module loaded, before it gave the process a
 * home of its own: a test that runs a real tool hands on the toolchains the person installed, which a fresh home lacks.
 * And the Cargo build folder the runner named (CARGO_TARGET_DIR), if any, which support/cargo-target.ts keeps a
 * real-Verus test's build in, so a cache the runner keeps there still holds vstd's build across runs.
 */
export const personal = {
  home: homedir(),
  rustup: process.env.RUSTUP_HOME || join(homedir(), ".rustup"),
  cargo: process.env.CARGO_HOME || join(homedir(), ".cargo"),
  elan: process.env.ELAN_HOME || join(homedir(), ".elan"),
  tools: pinnedTools,
  cargoTarget: process.env.CARGO_TARGET_DIR || undefined,
};

// A test file's process inherits the folder its runner made here: its own goes beside that one, not inside, so a path
// doesn't grow at each level.
const inherited = tmpdir();
const runner = basename(inherited) === "tmp" && basename(dirname(inherited)) === "link" && basename(dirname(dirname(inherited))).startsWith("pdd-kit-tmp-")
  ? dirname(dirname(dirname(inherited)))
  : inherited;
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
// Private, whatever the umask, as a folder of the user's own work is: code that refuses a folder others can write in runs here.
mkdirSync(join(own, "real"), { mode: 0o700 });
mkdirSync(join(own, "real", "tmp"), { mode: 0o700 });
// A junction on Windows, which needs no privilege to make; elsewhere the type is ignored.
symlinkSync(join(own, "real"), join(own, "link"), "junction");
const linked = join(own, "link", "tmp");
for (const name of windows ? ["TEMP", "TMP"] : ["TMPDIR"]) process.env[name] = linked;
// Folders made outside this process's temporary folder, removed with it when the process exits.
const shortFolders: string[] = [];
const removeFolders = (): void => {
  for (const folder of [own, ...shortFolders]) {
    try {
      rmSync(folder, { recursive: true, force: true });
    } catch {
      // A folder a test left unreadable stays behind, as it would have in the runner's temporary folder.
    }
  }
};
process.on("exit", removeFolders);
// A process a signal stops never runs its exit handlers: Ctrl+C, a test runner that is itself stopped, or a closed
// terminal would leave the folders. So SIGINT, SIGTERM or SIGHUP removes them first and then stops the process as the
// signal would have. Where something else also listens for the signal, as the test runner's own process does, that
// listener decides, and when it ends the process the exit handler removes them; when it doesn't, the next such signal
// finds this one still listening. On Windows a signal another process sends ends a process at once, with no handler run.
if (!windows) {
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    const stop = (): void => {
      if (process.listenerCount(signal) > 1) return;
      process.off(signal, stop);
      removeFolders();
      process.kill(process.pid, signal);
    };
    process.on(signal, stop);
  }
}

// A home of the process's own, so nothing the person keeps in theirs (a git or shell configuration, a sign-in, a cache)
// reaches a test. rustup's and Elan's homes, and pdd-kit's tools folder, stay the person's, so rustup, Elan and pdd-kit
// still find the toolchains and pinned tools installed there, as they would through the person's HOME.
process.env.RUSTUP_HOME ||= personal.rustup;
process.env.ELAN_HOME ||= personal.elan;
process.env.PDD_KIT_TOOLS_HOME ||= personal.tools;
// None of the runner's Cargo and Rust build settings: where cargo builds (CARGO_TARGET_DIR), and the target, profiles,
// linkers, flags, unstable options and aliases it builds with, and the rustc it runs and around what (RUSTC,
// RUSTC_WRAPPER, RUSTC_WORKSPACE_WRAPPER, RUSTFLAGS, RUSTDOCFLAGS), each of which the Verus trust account or its build
// report reads, so none of them can change what a test sees. A test that builds with cargo sets its own.
const buildSettings = /^(?:CARGO_(?:TARGET_|BUILD_|PROFILE_|HOST_|UNSTABLE_|ALIAS_|ENCODED_RUSTFLAGS$)|RUSTC$|RUSTC_WRAPPER$|RUSTC_WORKSPACE_WRAPPER$|RUSTFLAGS$|RUSTDOCFLAGS$)/;
for (const name of Object.keys(process.env)) if (buildSettings.test(name.toUpperCase())) delete process.env[name];
const ownHome = home();
for (const [name, folder] of Object.entries({
  HOME: ownHome, USERPROFILE: ownHome,
  XDG_CONFIG_HOME: join(ownHome, ".config"), XDG_DATA_HOME: join(ownHome, ".local", "share"),
  XDG_CACHE_HOME: join(ownHome, ".cache"), XDG_STATE_HOME: join(ownHome, ".local", "state"),
})) {
  mkdirSync(folder, { recursive: true });
  process.env[name] = folder;
}

/*
 * A test file's process exits only after the end of its module has run. Under --test-force-exit, which CI passes, the
 * runner ends a file's process once every test registered so far is done: a module-level await after a test, in the
 * file or in a module it imports, lets that happen while a module still waits, and every test after the await is never
 * registered and never runs, with the file reported as passing. Preloaded (--import), this module's load hook notes when
 * the test file loads, before any module it imports runs, and marks the end of the test file's source; a process that
 * loaded the file, never reached that end and was about to exit 0 exits 1, saying so. One already failing keeps its own
 * code. Imported by the test file itself, it comes after the file was loaded, so it notes nothing and checks nothing.
 */
const testFile = process.argv[1];
if (testFile !== undefined) {
  const urls = new Set([testFile, (() => { try { return realpathSync(testFile); } catch { return testFile; } })()].map(path => pathToFileURL(path).href));
  let loaded = false;
  registerHooks({
    load(url, context, next) {
      const result = next(url, context);
      if (!urls.has(url) || result.source == null) return result;
      loaded = true;
      const text = typeof result.source === "string" ? result.source : new TextDecoder().decode(result.source);
      return { ...result, source: `${text}\n;globalThis.pddKitTestFileEnded = true;\n` };
    },
  });
  process.on("exit", code => {
    // A named member, not a computed key: the LemmaScript backend reads the whole project, and a read of globalThis by a
    // key it can't spell may reach any global, so it would refuse every unit's element reads.
    if (code !== 0 || !loaded || (globalThis as { pddKitTestFileEnded?: true }).pddKitTestFileEnded) return;
    process.stderr.write(`${testFile} ended before the end of its module ran, so the tests after that point never ran: a module-level await after a test, in the file or a module it imports, lets --test-force-exit end the file once the tests before it are done. Register every test before awaiting at module level.\n`);
    process.exitCode = 1;
  });
}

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

/** Sets each of `values` in this process's environment, deleting a variable given undefined. */
function assign(values: Readonly<Record<string, string | undefined>>): void {
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
}

/**
 * Whether this process's environment reads a variable's name in any case, as Windows' does, where PATH and Path are one:
 * whether a value set under the probe's name shows under its lower-case name. The value is new each time, so a variable
 * the environment already holds under the lower-case name can't pass for it.
 */
function namesInAnyCase(): boolean {
  const probe = "PDD_KIT_HERMETIC_CASE_PROBE";
  const marker = randomUUID();
  const had = process.env[probe];
  process.env[probe] = marker;
  const anyCase = process.env[probe.toLowerCase()] === marker;
  if (had === undefined) delete process.env[probe];
  else process.env[probe] = had;
  return anyCase;
}

// For each test that set variables through setVariables, the name and the value each had before the test first set
// it, by the variable it is: its name, or its name in upper case where the environment reads names in any case.
const before = new WeakMap<object, Map<string, [string, string | undefined]>>();

/**
 * Sets each of `values` in this process's environment for the rest of test `t`, deleting a variable given undefined.
 * When the test ends, each variable it set this way gets back the value it had before the test first set it, however
 * many times it was set, and on Windows however its name was spelled each time.
 */
export function setVariables(t: { after(fn: () => void): void }, values: Readonly<Record<string, string | undefined>>): void {
  let saved = before.get(t);
  if (saved === undefined) {
    const restore = new Map<string, [string, string | undefined]>();
    before.set(t, restore);
    t.after(() => assign(Object.fromEntries(restore.values())));
    saved = restore;
  }
  const anyCase = namesInAnyCase();
  for (const name of Object.keys(values)) {
    const variable = anyCase ? name.toUpperCase() : name;
    if (!saved.has(variable)) saved.set(variable, [name, process.env[name]]);
  }
  assign(values);
}

/**
 * Runs `run` with each of `values` set in this process's environment, a variable given undefined deleted, and gives each
 * back the value it had once `run` settles.
 */
export async function withVariables<T>(values: Readonly<Record<string, string | undefined>>, run: () => Promise<T>): Promise<T> {
  const saved = Object.fromEntries(Object.keys(values).map(name => [name, process.env[name]]));
  assign(values);
  try {
    return await run();
  } finally {
    assign(saved);
  }
}
