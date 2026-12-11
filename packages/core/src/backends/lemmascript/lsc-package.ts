/**
 * The lemmascript package pdd-kit installs for itself at the pin, read from the folder it installs it in, never from
 * PATH: the `lsc` every run of it starts, and the compiled pipeline and ts-morph the soundness checks and the trust gate
 * read the unit with, so what they read is what lsc ran. It imports only Node's own modules and pdd-kit modules that do,
 * since the committed trust gate carries it.
 */
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";

import { realPathAsStored } from "../../workflows/lib/repository-paths.ts";
import { toolsHome } from "../tools-home.ts";
import { below, lscCommandFrom, lscRefusal } from "./lsc-package-rules.ts";
import { lscLock, lscPin } from "./pins.ts";
import { printedPath } from "../../workflows/lib/printed-path.ts";

/** The folder pdd-kit installs the pinned lemmascript package in, as it lays out each tool: `lemmascript/<version>` in its tools folder. */
export const lscHome = (env: NodeJS.ProcessEnv = process.env) => join(toolsHome(env), "lemmascript", lscPin.version);

/**
 * The most bytes pdd-kit reads of a lockfile: many times the pinned one's, CRLF line ends included, so a lockfile larger
 * than this isn't the pinned one, and a reader never reads to the end of a file that doesn't end.
 */
export const lscLockLimit = 4 * 1024 * 1024;

/**
 * The bytes of the lockfile at `path`, read as `lscLockReader` does: opened without blocking, and only when it is a
 * regular file of at most `lscLockLimit` bytes; otherwise why not.
 */
export function readLockfile(path: string): Buffer | "missing" | "unread" {
  let descriptor: number;
  try {
    descriptor = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unread";
  }
  try {
    const stat = fstatSync(descriptor);
    if (!stat.isFile() || stat.size > lscLockLimit) return "unread";
    const bytes = Buffer.alloc(stat.size);
    let read = 0;
    for (let count = 1; read < bytes.length && count > 0; read += count) count = readSync(descriptor, bytes, read, bytes.length - read, read);
    return bytes.subarray(0, read);
  } catch {
    return "unread";
  } finally {
    closeSync(descriptor);
  }
}

/** `readLockfile` as JavaScript for `node -e` scripts: `readLock(path)` gives the bytes, "missing" or "unread". */
export const lscLockReader = [
  "const readLock = path => {",
  '  const fs = require("node:fs");',
  "  let fd;",
  '  try { fd = fs.openSync(path, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0)); } catch (error) { return error.code === "ENOENT" ? "missing" : "unread"; }',
  "  try {",
  "    const stat = fs.fstatSync(fd);",
  `    if (!stat.isFile() || stat.size > ${lscLockLimit}) return "unread";`,
  "    const bytes = Buffer.alloc(stat.size);",
  "    let read = 0;",
  "    for (let count = 1; read < bytes.length && count > 0; read += count) count = fs.readSync(fd, bytes, read, bytes.length - read, read);",
  "    return bytes.subarray(0, read);",
  '  } catch { return "unread"; } finally { fs.closeSync(fd); }',
  "};",
].join("\n");

/** Why lemmascript `version` in `folder` can't be run, as `lscPackage` and `lscPackageScript` both say it. */
const lscMissing = (version: string, folder: string, why: string) => `lemmascript ${version} isn't installed as PDD Kit installs it in ${printedPath(folder)}: ${why}. Install it there with the command PDD Kit's LemmaScript knowledge prints`;

/** Whether `path` is below `folder`, both real paths, by the folder rule (lsc-package-rules.ts's `below`): never the folder itself. */
function inside(folder: string, path: string): boolean {
  const rel = relative(folder, path);
  return below(rel, isAbsolute(rel));
}

/**
 * The lemmascript package at `version` that pdd-kit installed in `given`, spelled as Node.js resolves it: its `lsc` entry (`entry`), the folder of its
 * compiled pipeline (`dist`), and the ts-morph file its entry loads (`morph`). Links are followed, and each must stay
 * where it belongs: the package inside `folder`, its entry a file inside the package, ts-morph inside `folder`, where npm
 * installs the package's own dependencies; and the folder's package-lock.json the lockfile pdd-kit pins (`lscLock`).
 * pdd-kit installs from that lockfile with `npm ci`, which checks each package's integrity as it installs it. This check
 * compares only the lockfile: it doesn't rehash the installed files, so the tools folder is trusted to stay as that
 * install left it.
 * Anything else throws, saying what is wrong where; a folder that is there but isn't the pinned package is never passed
 * over for another lsc.
 */
export function lscPackage(version: string, given: string): { entry: string; dist: string; morph: string } {
  // The folder as Node.js spells it, absolute and with no `.` or `..` left, before any link in it is followed: the
  // folder the install lines make, which they spell the same way.
  const folder = resolve(given);
  const realOf = (path: string) => {
    try {
      return realPathAsStored(path);
    } catch {
      return undefined;
    }
  };
  // The facts lsc-package-rules.ts's lscRefusal decides from, each read in order and only once every fact before it
  // holds; one not read yet stands as holding, so it decides nothing.
  const facts = {
    home: true, pkg: true, packageBelow: true, manifestRead: true, nameIsText: true, name: "lemmascript", versionIsText: true, version, command: 1,
    entry: true, entryBelow: true, entryFile: true, morph: true, morphBelow: true, lock: 0, lockSha256: lscLock.sha256 as string,
  };
  const refusal = () => {
    // lscRefusal reads the command and the lockfile's kind as whole numbers: lscCommandFrom's answer, and 0, 1 or 2.
    if (!Number.isSafeInteger(facts.command) || !Number.isSafeInteger(facts.lock)) throw new Error(`lscPackage read the command as ${facts.command} and the lockfile as ${facts.lock}, not whole numbers`);
    return lscRefusal(
      facts.home, facts.pkg, facts.packageBelow, facts.manifestRead, facts.nameIsText, facts.name, facts.versionIsText, facts.version, version, facts.command,
      facts.entry, facts.entryBelow, facts.entryFile, facts.morph, facts.morphBelow, facts.lock, facts.lockSha256, lscLock.sha256,
    );
  };
  /** Whether every fact up to the `step`-th holds. */
  const holds = (step: number) => {
    const found = refusal();
    return found === 0 || found > step;
  };
  const home = realOf(folder);
  facts.home = home !== undefined;
  const pkg = holds(1) ? realOf(join(home!, "node_modules", "lemmascript")) : undefined;
  facts.pkg = pkg !== undefined;
  facts.packageBelow = holds(2) && inside(home!, pkg!);
  let manifest: { name?: unknown; version?: unknown; bin?: unknown } | undefined;
  if (holds(3)) {
    try {
      manifest = JSON.parse(readFileSync(join(pkg!, "package.json"), "utf8")) as typeof manifest;
    } catch {
      facts.manifestRead = false;
    }
  }
  const name = manifest?.name;
  const named = manifest?.version;
  if (holds(4)) {
    facts.nameIsText = typeof name === "string";
    facts.name = typeof name === "string" ? name : "";
    facts.versionIsText = typeof named === "string";
    facts.version = typeof named === "string" ? named : "";
  }
  const bins = manifest?.bin;
  const binKind = typeof bins === "string" ? 0 : typeof bins === "object" && bins !== null ? 1 : 2;
  const lsc = binKind === 1 ? (bins as Record<string, unknown>).lsc : undefined;
  if (holds(6)) facts.command = lscCommandFrom(binKind, typeof lsc === "string");
  const bin = facts.command === 1 ? bins as string : lsc as string;
  const entry = holds(7) ? realOf(resolve(pkg!, bin)) : undefined;
  facts.entry = entry !== undefined;
  facts.entryBelow = holds(8) && inside(pkg!, entry!);
  facts.entryFile = holds(8) && facts.entryBelow && statSync(entry!).isFile();
  let morph: string | undefined;
  if (holds(9) && entry !== undefined) {
    try {
      morph = realPathAsStored(createRequire(entry).resolve("ts-morph"));
    } catch {
      morph = undefined;
    }
    facts.morph = morph !== undefined;
  }
  facts.morphBelow = holds(10) && inside(home!, morph!);
  const bytes = holds(11) ? readLockfile(join(home!, "package-lock.json")) : "missing";
  if (holds(11)) {
    facts.lock = bytes === "missing" ? 1 : bytes === "unread" ? 2 : 0;
    facts.lockSha256 = typeof bytes === "string" ? "" : createHash("sha256").update(bytes).digest("hex");
  }
  const found = refusal();
  const why = [
    "",
    "the folder isn't there",
    "node_modules/lemmascript isn't there",
    `node_modules/lemmascript leads to ${pkg}, outside the folder`,
    "node_modules/lemmascript has no package.json it can read",
    `node_modules/lemmascript's package.json names ${JSON.stringify(name)}, not lemmascript`,
    `node_modules/lemmascript is version ${String(named)}`,
    "its package.json names no lsc command",
    `its lsc command, ${bin}, isn't there`,
    `its lsc command, ${bin}, isn't a file inside the package`,
    "lsc's ts-morph can't be found from it",
    `lsc would load ts-morph from ${morph}, outside the folder`,
    "its package-lock.json isn't there, so what it pulls in wasn't installed from the lockfile PDD Kit pins",
    `its package-lock.json isn't a file of at most ${lscLockLimit} bytes it can read, so what it pulls in wasn't installed from the lockfile PDD Kit pins`,
    `its package-lock.json has SHA-256 ${facts.lockSha256}, not ${lscLock.sha256}, the lockfile PDD Kit pins, so what it pulls in may be other packages`,
  ][found]!;
  if (found !== 0) throw new Error(lscMissing(version, folder, why));
  return { entry: entry!, dist: dirname(entry!), morph: morph! };
}

/**
 * `lscHome` as a JavaScript expression for `node -e`, for the shell lines of the commands pdd-kit prints: the folder from
 * PDD_KIT_TOOLS_HOME, trimmed, else ~/.pdd-kit/tools, as tools-home.ts reads it, resolved as Node.js does. A test holds
 * it to `lscHome`.
 */
export const lscHomeSource = `require("node:path").resolve((process.env.PDD_KIT_TOOLS_HOME ?? "").trim() || require("node:path").join(require("node:os").homedir(), ".pdd-kit", "tools"), "lemmascript", ${JSON.stringify(lscPin.version)})`;

/**
 * `lscPackage` as a script for `node -e <script>`, on the pinned version in the folder the JavaScript expression
 * `folderSource` gives, for scripts that run without pdd-kit: it makes the same checks, prints the entry on success, and
 * on failure prints the same message to standard error and exits 1. A test holds the two to the same verdicts and words.
 */
export const lscPackageCheck = (folderSource: string): string => [
  'const { createHash } = require("node:crypto");',
  'const { readFileSync, realpathSync, statSync } = require("node:fs");',
  'const { createRequire } = require("node:module");',
  'const { isAbsolute, join, relative, resolve } = require("node:path");',
  `const version = ${JSON.stringify(lscPin.version)};`,
  `const folder = ${folderSource};`,
  // No backtick, so the script prints whole inside the backticks of the commands knowledge shows.
  'const stop = why => { process.stderr.write("lemmascript " + version + " isn\'t installed as PDD Kit installs it in " + folder + ": " + why + ". Install it there with the command PDD Kit\'s LemmaScript knowledge prints\\n"); process.exit(1); };',
  'const inside = (outer, path) => { const rel = relative(outer, path); const start = rel.slice(0, 3); return rel !== "" && !isAbsolute(rel) && rel !== ".." && start !== "../" && start !== "..\\\\"; };',
  'const stored = path => { try { return realpathSync.native(path); } catch { return realpathSync(path); } };',
  'const real = (path, what) => { try { return stored(path); } catch { return stop(what + " isn\'t there"); } };',
  'const home = real(folder, "the folder");',
  'const pkg = real(join(home, "node_modules", "lemmascript"), "node_modules/lemmascript");',
  'if (!inside(home, pkg)) stop("node_modules/lemmascript leads to " + pkg + ", outside the folder");',
  'let manifest; try { manifest = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")); } catch { stop("node_modules/lemmascript has no package.json it can read"); }',
  'if (manifest?.name !== "lemmascript") stop("node_modules/lemmascript\'s package.json names " + JSON.stringify(manifest?.name) + ", not lemmascript");',
  'if (manifest?.version !== version) stop("node_modules/lemmascript is version " + String(manifest?.version));',
  'const bins = manifest?.bin;',
  'const bin = typeof bins === "string" ? bins : typeof bins === "object" && bins !== null ? bins.lsc : undefined;',
  'if (typeof bin !== "string") stop("its package.json names no lsc command");',
  'const entry = real(resolve(pkg, bin), "its lsc command, " + bin + ",");',
  'if (!inside(pkg, entry) || !statSync(entry).isFile()) stop("its lsc command, " + bin + ", isn\'t a file inside the package");',
  'let morph = ""; try { morph = stored(createRequire(entry).resolve("ts-morph")); } catch { stop("lsc\'s ts-morph can\'t be found from it"); }',
  'if (!inside(home, morph)) stop("lsc would load ts-morph from " + morph + ", outside the folder");',
  lscLockReader,
  'const bytes = readLock(join(home, "package-lock.json"));',
  'if (bytes === "missing") stop("its package-lock.json isn\'t there, so what it pulls in wasn\'t installed from the lockfile PDD Kit pins");',
  `if (bytes === "unread") stop("its package-lock.json isn't a file of at most ${lscLockLimit} bytes it can read, so what it pulls in wasn't installed from the lockfile PDD Kit pins");`,
  'const lock = createHash("sha256").update(bytes).digest("hex");',
  `if (lock !== ${JSON.stringify(lscLock.sha256)}) stop("its package-lock.json has SHA-256 " + lock + ", not ${lscLock.sha256}, the lockfile PDD Kit pins, so what it pulls in may be other packages");`,
  "process.stdout.write(entry);",
].join("\n");

/** `lscPackageCheck` on `lscHome`'s folder (`lscHomeSource`), for the shell lines of the commands pdd-kit prints. */
export const lscPackageScript = lscPackageCheck(lscHomeSource);
