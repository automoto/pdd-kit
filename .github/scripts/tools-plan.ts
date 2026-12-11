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
};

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
const sharedNotFollowed = new Set(["scripts/tools/inventory.mjs", "scripts/tools/manifest.mjs", ".github/scripts/tools-plan.ts", ".github/scripts/test-plan.ts"]);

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
 * (see `familyInputs`) or one of scripts/tools' own, deletes a script or a module (the tree after it can't show who
 * read it), or when the families' scripts hold a reference the plan can't follow. Otherwise the jobs of each family
 * whose inputs or folder it changes,
 * then each job that uses a zip of one of those (it builds and checks with it), then each job those use, whose zips they
 * need from this run.
 */
export function familyPlan(repository: Repository, changed: readonly Change[]): FamilyPlan {
  if (changed.length === 0) return { every: true, why: "git lists no file the pull request changes, so the plan can't tell which families it reaches" };
  const { inputs, shared, unresolved } = familyInputs(repository);
  if (unresolved.length > 0) return { every: true, why: `the plan can't follow every file the families read: ${unresolved.join("; ")}` };
  const jobs = new Map<string, string>();
  for (const { path, deleted } of changed) {
    if (deleted && scriptName.test(path)) return { every: true, why: `it deletes ${path}, which the tree after the change can't show a family reading` };
    if (shared.has(path) || /^scripts\/tools\/[^/]+$/.test(path)) return { every: true, why: `${path} is read by every family, or by more than one` };
    for (const [name, job] of Object.entries(familyJobs)) {
      if (!jobs.has(name) && (inputs.get(job.folder)!.has(path) || path.startsWith(`scripts/tools/${job.folder}/`))) jobs.set(name, `it changes ${path}, which ${job.folder}'s scripts read`);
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

function main(): void {
  const event = process.env.GITHUB_EVENT_NAME ?? "";
  const files = git("ls-files", "-z").split("\0").filter(path => path !== "");
  const repository: Repository = { files, read: path => readFileSync(path, "utf8") };
  const plan: FamilyPlan = event === "pull_request"
    ? familyPlan(repository, changesOf(git("diff", "--name-status", "--no-renames", "-z", "HEAD^1", "HEAD")))
    : { every: true, why: `a ${event || "local"} run builds every family` };
  const chosen = plan.every ? Object.keys(familyJobs) : Object.keys(familyJobs).filter(name => plan.jobs.has(name));
  if (plan.every) console.log(`Every family job builds: ${plan.why}.`);
  else if (chosen.length === 0) console.log("No family job builds: the change touches no file a family's scripts read.");
  else for (const name of chosen) console.log(`${name} builds: ${plan.jobs.get(name)}.`);
  const output = process.env.GITHUB_OUTPUT;
  if (output) appendFileSync(output, `jobs=${JSON.stringify(chosen)}\nevery=${plan.every}\n`);
}

if (import.meta.main) main();
