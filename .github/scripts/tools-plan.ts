import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

import { imports, specifiers, type Repository } from "./test-plan.ts";

/**
 * tools.yml's family jobs: the folder under scripts/tools/ whose build.sh and smoke.sh each runs, and the family jobs
 * whose zips its build and smoke read, which tools.yml runs first and hands it (`needs` and `uses`).
 */
export const familyJobs: Readonly<Record<string, { folder: string; uses: readonly string[] }>> = {
  fstar: { folder: "fstar", uses: [] },
  "fstar-source": { folder: "fstar", uses: [] },
  verus: { folder: "verus", uses: [] },
  tla: { folder: "tla", uses: [] },
  lean: { folder: "lean", uses: [] },
  palcs: { folder: "palcs", uses: ["fstar-source"] },
  pal: { folder: "pal", uses: ["fstar", "verus"] },
  gobra: { folder: "gobra", uses: ["tla"] },
};

/** A runner a family builds on: its platform key, its hosted runner, and whether it also stages the platform-independent tools. */
type Platform = { platform: string; host: string; any?: true };

/** A platform a family only smoke-tests, on its own runner, with another platform's archive. */
type SmokePlatform = { platform: string; host: string; archive: string };

/** Each family job's runners: where it builds and smoke-tests, and where it only smoke-tests. */
export const familyPlatforms: Readonly<Record<string, { platforms: readonly Platform[]; smoke: readonly SmokePlatform[] }>> = {
  fstar: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-22.04", any: true }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }],
    smoke: [{ platform: "win32-arm64", host: "windows-11-arm", archive: "win32-x64" }],
  },
  "fstar-source": {
    platforms: [{ platform: "linux-x64", host: "ubuntu-22.04" }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }],
    smoke: [],
  },
  verus: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-24.04" }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }, { platform: "win32-arm64", host: "windows-11-arm" }],
    smoke: [],
  },
  tla: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-22.04", any: true }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }],
    smoke: [{ platform: "win32-arm64", host: "windows-11-arm", archive: "win32-x64" }],
  },
  lean: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-22.04" }, { platform: "linux-arm64", host: "ubuntu-22.04-arm" }, { platform: "darwin-arm64", host: "macos-26", any: true }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }],
    smoke: [{ platform: "win32-arm64", host: "windows-11-arm", archive: "win32-x64" }],
  },
  palcs: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-22.04" }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }, { platform: "win32-arm64", host: "windows-11-arm" }],
    smoke: [],
  },
  pal: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-22.04", any: true }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }],
    smoke: [],
  },
  gobra: {
    platforms: [{ platform: "linux-x64", host: "ubuntu-24.04", any: true }, { platform: "linux-arm64", host: "ubuntu-24.04-arm" }, { platform: "darwin-arm64", host: "macos-26" }, { platform: "darwin-x64", host: "macos-26-intel" }, { platform: "win32-x64", host: "windows-latest" }],
    smoke: [{ platform: "win32-arm64", host: "windows-11-arm", archive: "win32-x64" }],
  },
};

/** The platforms a pull request whose change reaches the families only through core library code builds on. */
export const libraryPlatforms = ["linux-x64", "win32-x64"] as const;

/**
 * Each family job's runners for a run: all of them, or with `narrow`, only those on `libraryPlatforms`, and the one that
 * stages the family's platform-independent tools, which its own smoke tests read.
 */
export function runnersOf(narrow: boolean): Record<string, { platforms: Platform[]; smoke: SmokePlatform[] }> {
  const keep = (platform: string) => !narrow || (libraryPlatforms as readonly string[]).includes(platform);
  return Object.fromEntries(Object.entries(familyPlatforms).map(([name, { platforms, smoke }]) => [name, {
    platforms: platforms.filter(entry => keep(entry.platform) || entry.any === true),
    smoke: smoke.filter(entry => keep(entry.platform)),
  }]));
}

/**
 * The files every family reads: the workflows that run them, this plan and the module reader it shares with the test
 * plan, the dependencies each job's `npm ci` installs, with every workspace's manifest, and the installer each smoke
 * installs through, with what each imports.
 */
const sharedEntries = [
  ".github/workflows/tools.yml",
  ".github/workflows/tools-family.yml",
  ".github/scripts/tools-plan.ts",
  ".github/scripts/test-plan.ts",
  ".npmrc",
  "package.json",
  "package-lock.json",
  "packages/core/scripts/artifact-install.mjs",
  "packages/core/src/backends/install.ts",
];

/** A workspace's manifest, which `npm ci` reads and links: `package.json`'s workspaces are apps/* and packages/*. */
const workspaceManifest = /^(?:apps|packages)\/[^/]+\/package\.json$/;

/**
 * The native module's loaders: napi-rs's generated index.js, and binding.mjs, which probes it in a child process. They
 * load the module's build and its optional platform packages, never a tracked file the plan could follow.
 */
const nativeLoaders = new Set(["packages/natives/index.js", "packages/natives/binding.mjs"]);

/** This plan and the module reader it imports: they run only in the plan job, and read the families' files as text. */
const planFiles = new Set([".github/scripts/tools-plan.ts", ".github/scripts/test-plan.ts"]);

/**
 * Files whose own change builds every family but whose imports are no family's input: scripts/tools' own scripts that
 * only the checksums job runs, which runs only when every family builds, and the CI plans, which run only in the plan
 * jobs (test-plan.ts's own plans import much of the core, none of which a family build runs).
 */
const sharedNotFollowed = new Set(["scripts/tools/inventory.mjs", "scripts/tools/manifest.mjs", "scripts/tools/pin-archives.mjs", ".github/scripts/tools-plan.ts", ".github/scripts/test-plan.ts"]);

const code = /\.(?:ts|mts|cts|js|mjs|cjs)$/;
const scriptName = /\.(?:sh|ts|mts|cts|js|mjs|cjs|json)$/;
const repositoryTop = /^(?:\.github|apps|packages|scripts)\//;
const moduleName = /^(?:\.{1,2}\/|[^/@][^/]*\/).*\.(?:ts|mts|cts|js|mjs|cjs)$/;
const relativeSpecifier = /^\.{1,2}\//;

/** A path a file names that is no tracked file, which the plan can't follow. */
type Unresolved = { file: string; name: string };

/** What a family's scripts read, and the paths in them the plan can't follow. */
type Reads = { files: Set<string>; unresolved: Unresolved[] };

/**
 * The tracked files a file reads by name, besides the modules it imports with a string literal (test-plan.ts's
 * `imports`). A shell script, a module of scripts/tools/ or one that imports by a computed name names them as words: a
 * path from its own folder (`$here/../unzip.sh`, `"$HERE/pins.mjs"`), or from the repository's root
 * (`"$repo/packages/core/…/lsc.ts"`, `join(root, "packages/core/…")`), whatever variable stands before it; and, in a
 * module, a path inside a folder another of its strings names (`load("pulse-c/pal.ts")` beside
 * `"packages/core/src/backends"`). Unresolved, so the plan can't follow it: a word that starts at the repository's top
 * folders or climbs out of the file's folder, or a module's string that names a module by a path, when it names no
 * tracked file or is built at run time (`$fam`, `${x}`, `*`); a relative import that names no tracked file; and a
 * module that loads by a computed name but names no module the plan can find.
 */
export function namedFiles(repository: Repository, path: string, tracked: ReadonlySet<string>, folders: ReadonlySet<string>): { files: string[]; unresolved: Unresolved[] } {
  if (planFiles.has(path)) return { files: [], unresolved: [] };
  const text = repository.read(path);
  const isCode = code.test(path);
  const unresolved: Unresolved[] = [];
  if (isCode) {
    for (const specifier of specifiers(text)) {
      if (relativeSpecifier.test(specifier) && resolvedImport(tracked, folders, path, specifier) === undefined) unresolved.push({ file: path, name: specifier });
    }
  }
  const computed = isCode && /\b(?:import|require)\s*\(\s*(?!["'`][^"'`$]*["'`]\s*\))/.test(text);
  if (isCode ? !computed && !path.startsWith("scripts/tools/") : !path.endsWith(".sh")) return { files: [], unresolved };
  const here = dirname(path);
  const words = isCode
    ? [...text.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map(match => match[2]!)
    : text.split(/[\s"'`=(){};|&<>]+/);
  const bases = isCode ? words.filter(word => folders.has(word.replace(/\/$/, ""))).map(word => word.replace(/\/$/, "")) : [];
  const files: string[] = [];
  for (const raw of words) {
    const word = raw.replace(/^(?:\$\{?[A-Za-z_][A-Za-z0-9_]*\}?\/)+/, "");
    const named = repositoryTop.test(word) || word.startsWith("../") || (isCode && moduleName.test(word.replace(/\$\{[^}]*\}/g, "x")));
    if (/[$*]/.test(word)) {
      if (named) unresolved.push({ file: path, name: raw });
      continue;
    }
    if (!scriptName.test(word) || /^[a-z]+:/.test(word)) continue;
    const candidates = [normalize(join(here, word)), normalize(word), ...bases.map(base => normalize(join(base, word)))].map(candidate => candidate.split("\\").join("/"));
    const found = candidates.find(candidate => tracked.has(candidate));
    if (found !== undefined) files.push(found);
    else if (named) unresolved.push({ file: path, name: raw });
  }
  if (isCode) for (const argument of computedLoads(text)) if (!/["'`]/.test(argument)) unresolved.push({ file: path, name: `a module by a name with no path in it, import(${argument})` });
  if (computed && !files.some(file => code.test(file))) unresolved.push({ file: path, name: "a module by a computed name, and no module the plan can find" });
  return { files, unresolved: nativeLoaders.has(path) ? [] : unresolved };
}

/** The argument of each `import(…)` or `require(…)` in `text` that isn't one string literal. */
function computedLoads(text: string): string[] {
  const loads: string[] = [];
  for (const match of text.matchAll(/\b(?:import|require)\s*\(/g)) {
    let depth = 1;
    let end = match.index + match[0].length;
    while (end < text.length && depth > 0) {
      if (text[end] === "(") depth++;
      else if (text[end] === ")") depth--;
      end++;
    }
    const argument = text.slice(match.index + match[0].length, end - 1).trim();
    if (!/^(["'`])[^"'`$]*\1$/.test(argument)) loads.push(argument);
  }
  return loads;
}

/** The tracked file or folder a relative import or URL names, as test-plan.ts's `imports` resolves one, or undefined. */
function resolvedImport(tracked: ReadonlySet<string>, folders: ReadonlySet<string>, from: string, specifier: string): string | undefined {
  const base = normalize(join(dirname(from), specifier)).split("\\").join("/").replace(/\/$/, "");
  if (specifier.endsWith("/") && (folders.has(base) || base === ".")) return base;
  return [base, `${base}.ts`, `${base}.mts`, `${base}.js`, `${base}.mjs`, `${base}/index.ts`, `${base}/index.js`].find(candidate => tracked.has(candidate));
}

/** Every tracked file `start` reads, through imports and names, however deep, and the references it can't follow. */
export function reads(repository: Repository, start: readonly string[], edges = imports(repository), stop: ReadonlySet<string> = new Set()): Reads {
  const tracked = new Set(repository.files);
  const folders = new Set(repository.files.flatMap(file => file.split("/").slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join("/"))));
  const seen = new Set(start);
  const unresolved: Unresolved[] = [];
  const next = [...start];
  while (next.length > 0) {
    const file = next.pop()!;
    if (stop.has(file)) continue;
    const named = namedFiles(repository, file, tracked, folders);
    unresolved.push(...named.unresolved);
    for (const target of [...(edges.get(file) ?? []), ...named.files]) {
      if (seen.has(target)) continue;
      seen.add(target);
      next.push(target);
    }
  }
  return { files: seen, unresolved };
}

/**
 * Each family folder's inputs, the files every family reads (or more than one does), and each path the families'
 * scripts, or the files every family reads, name that the plan can't follow, as `file names path`.
 */
export function familyInputs(repository: Repository): { inputs: Map<string, Set<string>>; shared: Set<string>; unresolved: string[] } {
  const edges = imports(repository);
  const folders = [...new Set(Object.values(familyJobs).map(job => job.folder))];
  const inputs = new Map<string, Set<string>>();
  const unresolved: Unresolved[] = [];
  for (const folder of folders) {
    const own = repository.files.filter(file => file.startsWith(`scripts/tools/${folder}/`));
    if (own.length === 0) unresolved.push({ file: `scripts/tools/${folder}/`, name: "no tracked file" });
    const found = reads(repository, own, edges, sharedNotFollowed);
    inputs.set(folder, found.files);
    unresolved.push(...found.unresolved);
  }
  const topLevel = repository.files.filter(file => /^scripts\/tools\/[^/]+$/.test(file));
  const manifests = repository.files.filter(file => workspaceManifest.test(file));
  const common = reads(repository, [...sharedEntries.filter(file => repository.files.includes(file)), ...manifests, ...topLevel], edges, sharedNotFollowed);
  unresolved.push(...common.unresolved);
  const shared = new Set(common.files);
  const counts = new Map<string, number>();
  for (const files of inputs.values()) for (const file of files) counts.set(file, (counts.get(file) ?? 0) + 1);
  for (const [file, count] of counts) if (count > 1) shared.add(file);
  return { inputs, shared, unresolved: [...new Set(unresolved.map(({ file, name }) => `${file} names ${name}`))] };
}

/** A file a pull request changed, and whether it deleted it. */
export type Change = { path: string; deleted: boolean };

/** Which family jobs a run builds: every one, with why, or the ones a pull request's change reaches, each with why. */
export type FamilyPlan = { every: true; why: string } | { every: false; jobs: Map<string, string> };

/**
 * The family jobs a pull request's change needs built. Every one when the change touches a file every family reads
 * (see `familyInputs`) or one of scripts/tools' own, or when the families' scripts hold a reference the plan can't
 * follow. A deleted file is read against `base`, the tree before the change, and with none it builds every family.
 * Otherwise the jobs of each family whose inputs or folder it changes,
 * then each job that uses a zip of one of those (it builds and checks with it), then each job those use, whose zips they
 * need from this run.
 */
export function familyPlan(repository: Repository, changed: readonly Change[], base?: Repository): FamilyPlan {
  if (changed.length === 0) return { every: true, why: "git lists no file the pull request changes, so the plan can't tell which families it reaches" };
  const { inputs, shared, unresolved } = familyInputs(repository);
  if (unresolved.length > 0) return { every: true, why: `the plan can't follow every file the families read: ${unresolved.join("; ")}` };
  let before: ReturnType<typeof familyInputs> | undefined;
  const jobs = new Map<string, string>();
  for (const { path, deleted } of changed) {
    // A deleted file is read as the base had it: the families whose scripts read it then.
    if (deleted && base === undefined) return { every: true, why: `it deletes ${path}, and the plan can't read the tree before the change` };
    const tree = deleted ? (before ??= familyInputs(base!)) : { inputs, shared, unresolved };
    if (tree.unresolved.length > 0) return { every: true, why: `the plan can't follow every file the families read before the change: ${tree.unresolved.join("; ")}` };
    if (tree.shared.has(path) || /^scripts\/tools\/[^/]+$/.test(path)) return { every: true, why: `${path} is read by every family, or by more than one` };
    for (const [name, job] of Object.entries(familyJobs)) {
      if (!jobs.has(name) && (tree.inputs.get(job.folder)!.has(path) || path.startsWith(`scripts/tools/${job.folder}/`))) jobs.set(name, `it ${deleted ? "deletes" : "changes"} ${path}, which ${job.folder}'s scripts read`);
    }
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const [name, job] of Object.entries(familyJobs)) {
      const used = job.uses.find(use => jobs.has(use));
      if (used !== undefined && !jobs.has(name)) { jobs.set(name, `it uses ${used}'s zips, which this run builds`); grew = true; }
    }
    for (const [name, job] of Object.entries(familyJobs)) {
      if (!jobs.has(name)) continue;
      for (const use of job.uses) if (!jobs.has(use)) { jobs.set(use, `${name} uses its zips`); grew = true; }
    }
  }
  return { every: false, jobs };
}

/** A changed line that may set a pin: a long hex digest, a URL, or a version, digest or commit named as such. */
const pinLike = /\b[0-9a-f]{40,}\b|https?:\/\/|\b(?:version|sha256|sha512|commit|checksum|digest)\b/i;

/**
 * Whether a pull request's families need build only on `libraryPlatforms`, and why. Every change must be a file of
 * packages/core/src/ that the family scripts reach only by loading their pin modules: not one a file of scripts/tools/
 * loads or names itself, not one the installer the smokes install with (artifact-install.mjs) reaches, not deleted, and
 * with no changed line that may set a pin. `linesOf` gives a file's changed lines (see `changedLinesOf`), or undefined
 * when git can't show them; a file whose lines it can't show, or that shows none, builds every platform, and so does
 * anything else that leaves a doubt.
 */
export function platformTier(repository: Repository, changed: readonly Change[], linesOf: (path: string) => string[] | undefined): { narrow: boolean; why: string } {
  if (changed.length === 0) return { narrow: false, why: "git lists no change" };
  const edges = imports(repository);
  const tracked = new Set(repository.files);
  const folders = new Set(repository.files.flatMap(file => file.split("/").slice(0, -1).map((_, index, parts) => parts.slice(0, index + 1).join("/"))));
  const direct = new Set(repository.files.filter(file => file.startsWith("scripts/tools/")).flatMap(file => [...edges.get(file) ?? [], ...namedFiles(repository, file, tracked, folders).files]));
  const installer = reads(repository, ["packages/core/scripts/artifact-install.mjs"], edges).files;
  for (const { path, deleted } of changed) {
    if (deleted) return { narrow: false, why: `it deletes ${path}` };
    if (!path.startsWith("packages/core/src/")) return { narrow: false, why: `${path} isn't core library code` };
    if (direct.has(path)) return { narrow: false, why: `${path} is a module the family scripts load themselves, which may hold a pin` };
    if (installer.has(path)) return { narrow: false, why: `${path} is part of the installer the smokes install with` };
    const lines = linesOf(path);
    if (lines === undefined || lines.length === 0) return { narrow: false, why: `git can't show the lines the change makes in ${path}` };
    const pin = lines.find(line => pinLike.test(line));
    if (pin !== undefined) return { narrow: false, why: `a line it changes in ${path} may set a pin: ${pin.slice(0, 100)}` };
  }
  return { narrow: true, why: "every change is core library code the family scripts reach only through their pin modules" };
}

/**
 * The lines a pull request's change adds to or removes from `path`, from git's diff of that one path, named literally,
 * between the merge commit's first parent and the merge commit in `cwd`; undefined when git can't give it. One path at a
 * time, so no quoting of a path in a patch header can hide its lines.
 */
export function changedLinesOf(path: string, cwd = process.cwd()): string[] | undefined {
  try {
    const diff = execFileSync("git", ["--literal-pathspecs", "diff", "--no-renames", "--no-color", "--no-ext-diff", "-U0", "HEAD^1", "HEAD", "--", path], { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const lines: string[] = [];
    let inHunk = false;
    for (const line of diff.split("\n")) {
      if (line.startsWith("diff --git ")) inHunk = false;
      else if (line.startsWith("@@")) inHunk = true;
      else if (inHunk && (line.startsWith("+") || line.startsWith("-"))) lines.push(line);
    }
    return lines;
  } catch {
    return undefined;
  }
}

function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

/** A change as `git diff --name-status -z` lists it: a status, then its path. */
function changesOf(listing: string): Change[] {
  const fields = listing.split("\0").filter(field => field !== "");
  const changes: Change[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2) changes.push({ path: fields[index + 1]!, deleted: fields[index]!.startsWith("D") });
  return changes;
}

/** The tree before a pull request's change, its merge commit's first parent, read whole with one git; undefined when git can't. */
function baseTree(): Repository | undefined {
  try {
    const entries = git("ls-tree", "-r", "-z", "HEAD^1").split("\0").filter(Boolean).map(entry => {
      const [meta, path] = entry.split("\t") as [string, string];
      const [, type, object] = meta.split(" ") as [string, string, string];
      return { path, type, object };
    }).filter(entry => entry.type === "blob");
    const blobs = execFileSync("git", ["cat-file", "--batch"], { input: entries.map(entry => entry.object).join("\n") + "\n", maxBuffer: 1 << 30 });
    const texts = new Map<string, string>();
    let at = 0;
    for (const { path } of entries) {
      const end = blobs.indexOf(10, at);
      const size = Number(blobs.subarray(at, end).toString("latin1").split(" ")[2]);
      texts.set(path, blobs.subarray(end + 1, end + 1 + size).toString("utf8"));
      at = end + 1 + size + 1;
    }
    return { files: entries.map(entry => entry.path), read: path => texts.get(path) ?? "" };
  } catch {
    return undefined;
  }
}

function main(): void {
  const event = process.env.GITHUB_EVENT_NAME ?? "";
  const files = git("ls-files", "-z").split("\0").filter(path => path !== "");
  const repository: Repository = { files, read: path => readFileSync(path, "utf8") };
  const pullRequest = event === "pull_request";
  const changed = pullRequest ? changesOf(git("diff", "--name-status", "--no-renames", "-z", "HEAD^1", "HEAD")) : [];
  const plan: FamilyPlan = pullRequest
    ? familyPlan(repository, changed, changed.some(change => change.deleted) ? baseTree() : undefined)
    : { every: true, why: `a ${event || "local"} run builds every family` };
  const tier = pullRequest ? platformTier(repository, changed, path => changedLinesOf(path)) : { narrow: false, why: `a ${event || "local"} run builds every platform` };
  if (plan.every) console.log(`Every family job builds: ${plan.why}.`);
  else if (plan.jobs.size === 0) console.log("No family job builds: the change touches no file a family's scripts read.");
  else for (const [name, why] of plan.jobs) console.log(`${name} builds: ${why}.`);
  console.log(tier.narrow ? `They build on ${libraryPlatforms.join(" and ")} only: ${tier.why}.` : `They build on every platform: ${tier.why}.`);
  const output = process.env.GITHUB_OUTPUT;
  if (output) appendFileSync(output, planOutputs(plan, tier.narrow));
}

/**
 * The plan job's outputs: the family jobs to build, whether checksums runs, which it does only when every family builds
 * on every platform, and each family job's runners.
 */
export function planOutputs(plan: FamilyPlan, narrow: boolean): string {
  const chosen = plan.every ? Object.keys(familyJobs) : Object.keys(familyJobs).filter(name => plan.jobs.has(name));
  return `jobs=${JSON.stringify(chosen)}\nevery=${plan.every && !narrow}\nplatforms=${JSON.stringify(runnersOf(narrow))}\n`;
}

if (import.meta.main) main();
