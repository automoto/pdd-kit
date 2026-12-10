import "./support/setup.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { basename, join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { temporary } from "./support/hermetic.ts";
import { toolsHome } from "../src/backends/install.ts";
import { leanToolchainPin } from "../src/backends/lean-kit/pins.ts";
import { leanToolchainSource, parseToolchain } from "../src/backends/lean-kit/toolchain.ts";
import { lscPin } from "../src/backends/lemmascript/lsc.ts";
import { lemmascriptSources } from "../src/backends/lemmascript/sources.ts";
import { palPin } from "../src/backends/pulse-c/pal.ts";
import { pulseCSources } from "../src/backends/pulse-c/sources.ts";
import { fstarPin } from "../src/backends/pulse-c/toolchain.ts";
import { palcsFStar, palcsPin } from "../src/backends/pulse-csharp/setup.ts";
import { pulseCsharpSources } from "../src/backends/pulse-csharp/sources.ts";
import { registry } from "../src/backends/registry.ts";
import { checkoutCommands, describeSource, isFolderName, repositoryHost, sourceCheckout, sourceTool, type ToolSource } from "../src/backends/source.ts";
import { apalachePin, tlaToolsPin } from "../src/backends/tla/pins.ts";
import { tlaSources } from "../src/backends/tla/sources.ts";
import { runTool } from "../src/backends/tool-cli.ts";
import { verusRelease } from "../src/backends/verus/release.ts";
import { verusSources } from "../src/backends/verus/sources.ts";

const signal = () => AbortSignal.timeout(60_000);
const git = (cwd: string, ...args: string[]) => {
  const run = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } });
  assert.equal(run.status, 0, `git ${args.join(" ")}: ${run.stderr}`);
  return run.stdout.trim();
};

/** A fresh tools folder for the test, and the working directory the CLI runs in, both restored after it. */
async function toolsFolder(t: TestContext): Promise<string> {
  const tools = temporary("pdd-kit-source-");
  const saved = { PDD_KIT_TOOLS_HOME: process.env.PDD_KIT_TOOLS_HOME, ATOMIC_OFFLINE: process.env.ATOMIC_OFFLINE };
  process.env.PDD_KIT_TOOLS_HOME = tools;
  delete process.env.ATOMIC_OFFLINE;
  t.after(async () => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(tools, { recursive: true, force: true });
  });
  return tools;
}

const listing = async (dir: string) => (await readdir(dir).catch(() => [])).sort();

/** A local git repository holding a tool's "source": a tests folder and a file that refuses something. */
async function toolRepository(t: TestContext, options: { filters?: boolean } = {}): Promise<{ url: string; commit: string; first: string }> {
  const dir = temporary("pdd-kit-source-repo-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  git(dir, "init", "-q", "-b", "main");
  // As GitHub does, serve partial clones, so a filtered fetch leaves the clone a promisor of this repository.
  if (options.filters) git(dir, "config", "uploadpack.allowFilter", "true");
  await mkdir(join(dir, "tests"), { recursive: true });
  await mkdir(join(dir, "bootstrap"), { recursive: true });
  await writeFile(join(dir, "tests", "async.rs"), "// accepted: async fn\n");
  await writeFile(join(dir, "bootstrap", "big.c"), "/* generated */\n");
  await writeFile(join(dir, "refuse.rs"), "unsupported_err!(\"one thing\");\n");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "first");
  const first = git(dir, "rev-parse", "HEAD");
  await writeFile(join(dir, "tests", "closures.rs"), "// accepted: closures\n");
  git(dir, "add", ".");
  git(dir, "commit", "-q", "-m", "second");
  return { url: pathToFileURL(dir).href, commit: git(dir, "rev-parse", "HEAD"), first };
}

const sourceOf = (url: string, commit: string, overrides: Partial<ToolSource> = {}): ToolSource => ({
  name: "widget",
  title: "Widget",
  repository: url,
  version: "1.2.3",
  commit,
  skip: ["bootstrap"],
  places: [
    { path: "tests", holds: "one test per feature" },
    { path: "missing", holds: "not in this repository" },
  ],
  refusals: "git grep -n unsupported_err",
  ...overrides,
});

/** `pdd-kit tool fake source …` against one backend whose sources are `sources`. */
async function tool(sources: readonly ToolSource[], ...args: string[]) {
  let out = "", err = "";
  const fake = { ...registry[1], id: "fake", tools: { source: sourceTool("fake", async () => sources) } };
  const code = await runTool("fake", "source", args, { out: text => { out += text; }, err: text => { err += text; } }, signal(), [fake]);
  return { code, out, err };
}

test("pdd-kit tool <backend> source checks the tool's source out at exactly its commit into the tools folder, leaves out its bootstrap trees, prints where its tests and refusals live, and reuses the checkout", async t => {
  const tools = await toolsFolder(t);
  const repo = await toolRepository(t);
  const first = await tool([sourceOf(repo.url, repo.commit)]);
  assert.equal(first.code, 0, first.err);
  const dir = join(tools, "widget-source", "1.2.3");
  assert.equal(join(toolsHome(), "widget-source", "1.2.3"), dir, "beside the tools pdd-kit installs, one folder per tool and version");
  assert.equal(git(dir, "rev-parse", "HEAD"), repo.commit);
  assert.equal((await readFile(join(dir, ".git", "HEAD"), "utf8")).trim(), repo.commit, "detached at the commit");
  assert.equal(await readFile(join(dir, "tests", "closures.rs"), "utf8"), "// accepted: closures\n");
  await assert.rejects(readFile(join(dir, "bootstrap", "big.c"), "utf8"), { code: "ENOENT" }, "a skipped tree isn't checked out");
  assert.ok(first.out.startsWith(`Widget 1.2.3 (commit ${repo.commit}), the version pdd-kit installs, is checked out at ${dir}\n`), first.out);
  assert.ok(first.out.includes(`- ${join(dir, "tests")}: one test per feature\n`), first.out);
  assert.ok(first.out.includes(`- ${join(dir, "missing")}: not in this repository (not in this checkout)\n`), "a place the checkout lacks says so");
  assert.ok(first.out.includes("Where it refuses a construct, each with the message it prints, run in that folder: `git grep -n unsupported_err`"), first.out);
  assert.match(first.out, /a guide, a README or memory may describe another version\. Then run a small probe with the installed tool on the construct itself, in a crate or project that has the code's dependencies, so an error names the construct rather than a missing import\./);

  // A second run finds the checkout and fetches nothing: the repository is gone, and it still answers.
  await rm(new URL(repo.url), { recursive: true, force: true });
  const again = await tool([sourceOf(repo.url, repo.commit)]);
  assert.equal(again.code, 0, again.err);
  assert.equal(again.out, first.out);
});

test("a sparse checkout fetched without its skipped files never fetches them later: reading one fails at once, with the repository still there to fetch from", async t => {
  const tools = await toolsFolder(t);
  const repo = await toolRepository(t, { filters: true });
  const run = await tool([sourceOf(repo.url, repo.commit)]);
  assert.equal(run.code, 0, run.err);
  const dir = join(tools, "widget-source", "1.2.3");
  await assert.rejects(readFile(join(dir, "bootstrap", "big.c"), "utf8"), { code: "ENOENT" }, "the skipped folder isn't checked out");
  const config = spawnSync("git", ["config", "--local", "--list"], { cwd: dir, encoding: "utf8" }).stdout;
  assert.doesNotMatch(config, /promisor|partialclone/i, `nothing names a promisor remote:\n${config}`);
  // The repository still serves the file, so a lazy fetch would succeed: failing proves git never asked it.
  const show = spawnSync("git", ["show", "HEAD:bootstrap/big.c"], { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_TRACE_PACKET: "1" } });
  assert.notEqual(show.status, 0, `git show read the skipped file: ${show.stdout}`);
  assert.doesNotMatch(show.stderr, /packet:.*fetch/, "and contacted no remote");
  assert.equal(git(dir, "show", "HEAD:tests/closures.rs"), "// accepted: closures", "a checked-out file still reads");
});

test("a checkout at another commit, or a broken folder, isn't taken for the pinned one: the tool installs the pin in its place, and every later run reuses it", async t => {
  const tools = await toolsFolder(t);
  const repo = await toolRepository(t);
  const dir = join(tools, "widget-source", "1.2.3");
  assert.equal((await tool([sourceOf(repo.url, repo.first)])).code, 0);
  assert.equal(await sourceCheckout(sourceOf(repo.url, repo.commit)).installed(dir, signal()), false, "HEAD at the first commit isn't the second");
  assert.equal(await sourceCheckout(sourceOf(repo.url, repo.first)).installed(dir, signal()), true);
  assert.equal(await sourceCheckout(sourceOf(`${repo.url}-fork`, repo.first)).installed(dir, signal()), false, "another repository's checkout of the same commit isn't this one");
  const again = await tool([sourceOf(repo.url, repo.commit)]);
  assert.equal(again.code, 0, again.err);
  assert.equal(git(dir, "rev-parse", "HEAD"), repo.commit, "the stale checkout was replaced");
  assert.deepEqual(await listing(join(tools, "widget-source")), ["1.2.3"], "nothing half-made or stale is left beside it");
  assert.equal((await tool([sourceOf(repo.url, repo.commit)])).code, 0, "and the next run reuses it");

  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, "junk"), { recursive: true });
  await writeFile(join(dir, "junk", "file"), "left over\n");
  const repaired = await tool([sourceOf(repo.url, repo.commit)]);
  assert.equal(repaired.code, 0, repaired.err);
  assert.equal(git(dir, "rev-parse", "HEAD"), repo.commit, "a folder that isn't a checkout is replaced too");
  assert.deepEqual(await listing(join(tools, "widget-source")), ["1.2.3"]);
});

test("the installed check reads a checkout's .git/config only when its HEAD is detached at the pinned commit", async t => {
  const dir = temporary("pdd-kit-source-head-");
  const repository = "https://example.org/widget.git";
  const commit = "0123456789abcdef0123456789abcdef01234567";
  await mkdir(join(dir, ".git"));
  await writeFile(join(dir, ".git", "config"), `[remote "origin"]\n\turl = ${repository}\n`);
  const promises: typeof import("node:fs/promises") = createRequire(import.meta.url)("node:fs/promises");
  const original = promises.readFile;
  const read: string[] = [];
  promises.readFile = ((path: Parameters<typeof original>[0], ...rest: unknown[]) => {
    read.push(basename(String(path)));
    return (original as (...args: unknown[]) => unknown)(path, ...rest);
  }) as typeof original;
  syncBuiltinESMExports();
  t.after(() => { promises.readFile = original; syncBuiltinESMExports(); });
  for (const [head, pin, holds, reads] of [
    ["ref: refs/heads/main", commit, false, ["HEAD"]],
    ["f".repeat(40), commit, false, ["HEAD"]],
    [commit.toUpperCase(), undefined, false, ["HEAD"]],
    [commit, commit, true, ["HEAD", "config"]],
    [commit, undefined, true, ["HEAD", "config"]],
  ] as const) {
    await writeFile(join(dir, ".git", "HEAD"), `${head}\n`);
    read.length = 0;
    assert.equal(await sourceCheckout(sourceOf(repository, pin ?? "", pin === undefined ? { commit: undefined } : {})).installed(dir, signal()), holds, head);
    assert.deepEqual(read, reads, head);
  }
});

test("an unreachable source stops with the tool, its version, the git command that failed and what to check, and leaves no folder", async t => {
  const tools = await toolsFolder(t);
  const missing = pathToFileURL(join(tools, "no-such-repo")).href;
  const run = await tool([sourceOf(missing, "0".repeat(40))]);
  assert.equal(run.code, 1);
  assert.match(run.err, /^fake source couldn't run: widget-source 1\.2\.3 isn't installed, and installing it into .*widget-source[\\/]1\.2\.3 failed: `git fetch -q --depth 1 --filter=blob:none origin 0{40}` exited 128: .*does not appear to be a git repository/s);
  assert.match(run.err, /otherwise check the network and that git can fetch file:.*no-such-repo\. Then run this again\.\n$/);
  assert.doesNotMatch(run.err, /pdd-setup/, "pdd-setup installs no source");
  assert.deepEqual((await listing(tools)).filter(name => name !== ".pdd-kit"), [], "no half-made checkout: only PDD Kit's own records, its install lock among them, stay");
  process.env.ATOMIC_OFFLINE = "1";
  const offline = await tool([sourceOf(missing, "0".repeat(40))]);
  assert.match(offline.err, /this session is offline \(ATOMIC_OFFLINE or PI_OFFLINE is set\), so pdd-kit downloads nothing: run this again online\./);
});

test("the tool takes one name and --list, and refuses anything else with exit 2", async t => {
  await toolsFolder(t);
  for (const [args, says] of [
    [["--bogus"], /^pdd-kit tool fake source has no option --bogus\. Its options are --list\. Run pdd-kit tool fake source --help for what each does\.\n$/],
    [["widget", "gadget"], /^pdd-kit tool fake source doesn't take "gadget"\. Usage: pdd-kit tool fake source \[<name>\] \[--list\]\nRun pdd-kit tool fake source --help for its options and an example\.\n$/],
    [["-x", "--list"], /^pdd-kit tool fake source has no option -x\. Its options are --list\. Run pdd-kit tool fake source --help for what each does\.\n$/],
  ] as const) {
    const run = await tool([sourceOf("https://example.org/x.git", "a".repeat(40))], ...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.out, "", `${args.join(" ")}: nothing on stdout`);
    assert.match(run.err, says, args.join(" "));
  }
});

test("--list names every source with its version and commit and checks nothing out; a name picks another source, and an unknown one lists what there is", async t => {
  const tools = await toolsFolder(t);
  const repo = await toolRepository(t);
  const sources = [sourceOf(repo.url, repo.commit), sourceOf(repo.url, repo.first, { name: "gadget", title: "Gadget", version: "0.9" })];
  const list = await tool(sources, "--list");
  assert.equal(list.code, 0);
  assert.equal(list.out, `The sources of fake's tools, at the versions pdd-kit installs:\n- widget: Widget 1.2.3 (commit ${repo.commit}), ${repo.url}\n- gadget: Gadget 0.9 (commit ${repo.first}), ${repo.url}\nUsage: pdd-kit tool fake source [<name>] [--list]\n`);
  assert.deepEqual(await listing(tools), [], "--list checks nothing out");
  const gadget = await tool(sources, "gadget");
  assert.equal(gadget.code, 0, gadget.err);
  assert.equal(git(join(tools, "gadget-source", "0.9"), "rev-parse", "HEAD"), repo.first);
  assert.match(gadget.out, /This backend also runs on: Widget 1\.2\.3 \(commit [0-9a-f]{40}\), `pdd-kit tool fake source widget`\./);
  const unknown = await tool(sources, "nope");
  assert.equal(unknown.code, 2);
  assert.equal(unknown.out, "");
  assert.equal(unknown.err, "fake has no source \"nope\"; it has widget, gadget. Usage: pdd-kit tool fake source [<name>] [--list]\nRun pdd-kit tool fake source --help for its options and an example.\n");
});

test("a source whose commit is another merged in fetches the history of both and merges them with a fixed identity and date; a plain one fetches one commit; each command is git itself, with no shell", async t => {
  const repo = await toolRepository(t);
  const merged = sourceOf(repo.url, "f".repeat(40), { merge: { head: repo.first, other: repo.commit, name: "pal-csharp", email: "pal-csharp@invalid", date: "2000-01-01T00:00:00Z" } });
  const argv = checkoutCommands(merged).map(command => command.argv.join(" "));
  assert.ok(argv.includes(`git fetch -q --filter=blob:none origin ${repo.first} ${repo.commit}`), "no --depth: a merge needs both histories");
  assert.ok(argv.includes(`git -c user.name=pal-csharp -c user.email=pal-csharp@invalid -c commit.gpgsign=false merge -q --no-edit --no-ff ${repo.commit}`));
  assert.deepEqual(sourceCheckout(merged).env!("x"), { GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null", GIT_AUTHOR_DATE: "2000-01-01T00:00:00Z", GIT_COMMITTER_DATE: "2000-01-01T00:00:00Z" });
  const plain = checkoutCommands(sourceOf(repo.url, repo.commit, { skip: [] })).map(command => command.argv.join(" "));
  assert.ok(plain.includes(`git fetch -q --depth 1 origin ${repo.commit}`), "a plain checkout fetches one commit, with its files");
  assert.ok(!plain.some(line => /sparse-checkout|promisor/.test(line)));
  const sparse = checkoutCommands(sourceOf(repo.url, repo.commit)).map(command => command.argv.join(" "));
  assert.ok(sparse.includes("git sparse-checkout set --no-cone /* !/bootstrap/"));
  for (const key of ["remote.origin.promisor", "remote.origin.partialclonefilter", "extensions.partialclone"]) {
    assert.ok(sparse.includes(`git config --unset-all ${key}`), `${key} is removed`);
    assert.ok(sparse.indexOf(`git config --unset-all ${key}`) > sparse.findIndex(line => line.startsWith("git config ") && line.includes(key) && !line.includes("--unset")), `${key} is set first, so its removal exits 0 even when the fetch set nothing`);
  }
  const tagged = checkoutCommands(sourceOf(repo.url, "", { commit: undefined, tag: "v4.40.0", skip: [] })).map(command => command.argv.join(" "));
  assert.ok(tagged.includes("git fetch -q --depth 1 origin refs/tags/v4.40.0"));
  for (const command of [...checkoutCommands(merged), ...checkoutCommands(sourceOf(repo.url, repo.commit))]) assert.equal(command.argv[0], "git");
});

test("a source's name and folder must be one safe folder name, and an scp-like repository names its host", () => {
  for (const bad of ["..", "a/b", "a\\b", "", ".hidden", "x..y"]) assert.equal(isFolderName(bad), false, bad);
  for (const good of ["v4.34.0", "0.2026.10.04.426d8b0", "lean", "pal-csharp", "a".repeat(40)]) assert.equal(isFolderName(good), true, good);
  assert.throws(() => sourceCheckout(sourceOf("https://example.org/x.git", "a".repeat(40), { version: ".." })), /can't be a folder name/);
  assert.throws(() => sourceCheckout(sourceOf("https://example.org/x.git", "a".repeat(40), { name: "../x" })), /can't be a folder name/);
  assert.equal(repositoryHost("git@github.com:leanprover-community/batteries.git"), "github.com");
  assert.equal(repositoryHost("https://github.com/x/y"), "github.com");
  assert.deepEqual(sourceCheckout(sourceOf("git@github.com:o/r.git", "a".repeat(40))).hosts, ["github.com"]);
});

test("describeSource marks each place the checkout lacks", async t => {
  const dir = temporary("pdd-kit-source-describe-");
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "tests"));
  const lines = await describeSource(sourceOf("https://example.org/x.git", "a".repeat(40)), dir);
  assert.deepEqual(lines.slice(1, 4), ["Where it shows what it takes:", `- ${join(dir, "tests")}: one test per feature`, `- ${join(dir, "missing")}: not in this repository (not in this checkout)`]);
  assert.equal(lines[4], "Where it refuses a construct, each with the message it prints, run in that folder: `git grep -n unsupported_err`");
});

test("every backend has a source tool, and each source is the repository and exact commit of the version pdd-kit installs", async () => {
  for (const backend of registry) assert.ok("source" in backend.tools, `${backend.id} has pdd-kit tool ${backend.id} source`);
  const hex = /^[0-9a-f]{40}$/;
  const [verus] = await verusSources();
  assert.deepEqual([verus!.repository, verus!.version, verus!.commit], ["https://github.com/verus-lang/verus.git", verusRelease.version, verusRelease.commit]);
  assert.ok(verus!.places.some(place => place.path === "source/rust_verify_test/tests"));
  assert.match(verus!.refusals!, /unsupported_err!\|err_span/);
  const lemmascript = await lemmascriptSources();
  assert.deepEqual(lemmascript.map(source => [source.name, source.commit]), [["lemmascript", lscPin.commit], ["velvet", lscPin.velvetCommit], ["lean", leanToolchainPin.commit], ["mathlib", lscPin.mathlib]]);
  assert.equal(lemmascript[0]!.version, lscPin.version);
  const pulseC = await pulseCSources();
  assert.deepEqual(pulseC.map(source => [source.name, source.version, source.commit]), [["pal", palPin.version, palPin.version], ["fstar", fstarPin.version, fstarPin.commit]]);
  const pulseCsharp = await pulseCsharpSources();
  assert.deepEqual(pulseCsharp.map(source => [source.name, source.commit]), [["pal-csharp", palcsPin.version], ["fstar", palcsFStar.commit]]);
  assert.deepEqual(pulseCsharp[1]!.merge, { head: palcsFStar.head, other: palcsFStar.merged, name: "pal-csharp", email: "pal-csharp@invalid", date: "2000-01-01T00:00:00Z" });
  const tla = await tlaSources();
  assert.deepEqual(tla.map(source => [source.name, source.version, source.commit]), [["tla2tools", tlaToolsPin.version, tlaToolsPin.commit], ["apalache", apalachePin.version, apalachePin.commit]]);
  for (const source of [verus!, ...lemmascript, ...pulseC, ...pulseCsharp, ...tla]) {
    assert.match(source.commit!, hex, `${source.name} names its commit`);
    assert.ok(source.places.length > 0, `${source.name} says where to look`);
    assert.ok(new URL(source.repository).hostname === "github.com", `${source.name} comes from GitHub`);
  }
  const fstar = pulseC[1]!;
  assert.deepEqual(fstar.skip, ["stage0"], "F*'s bootstrap snapshot stays out");
  assert.ok(fstar.places.some(place => place.path === "pulse/test"), "Pulse's tests are in F*'s repository");
});

test("a Lean toolchain is read the ways elan names one, at the pinned commit when it is LemmaScript's, and a fork's tag is kept apart", () => {
  const pinned = leanToolchainSource(leanToolchainPin.toolchain)!;
  assert.deepEqual([pinned.repository, pinned.version, pinned.commit, pinned.key], ["https://github.com/leanprover/lean4", "v4.34.0", leanToolchainPin.commit, undefined]);
  assert.deepEqual(pinned.skip, ["stage0"]);
  const other = leanToolchainSource("leanprover/lean4:v4.40.0")!;
  assert.deepEqual([other.version, other.tag, other.commit], ["v4.40.0", "v4.40.0", undefined], "another toolchain is fetched by its tag");
  assert.deepEqual(parseToolchain("v4.20.0"), { repository: "leanprover/lean4", tag: "v4.20.0" });
  assert.deepEqual(parseToolchain("4.20.0-rc2"), { repository: "leanprover/lean4", tag: "v4.20.0-rc2" });
  assert.deepEqual(parseToolchain("leanprover/lean4:4.20.0"), { repository: "leanprover/lean4", tag: "v4.20.0" }, "elan reads a bare version after the colon as its tag");
  assert.deepEqual(parseToolchain("leanprover/lean4:4.34.0"), parseToolchain("leanprover/lean4:v4.34.0"));
  assert.equal(leanToolchainSource("leanprover/lean4:4.34.0")!.commit, leanToolchainPin.commit, "the pinned toolchain written without its v is still the pin");
  for (const unsafe of ["../lean4:v4.34.0", "leanprover/..:v4.34.0", "a..b/lean4:v4.34.0", ".hidden/lean4:v4.34.0"]) assert.equal(parseToolchain(unsafe), undefined, unsafe);
  for (const unreadable of ["stable", "leanprover/lean4:stable", "leanprover/lean4:..", "leanprover/lean4:a/b", ""]) assert.equal(parseToolchain(unreadable), undefined, unreadable);
  const fork = leanToolchainSource("myfork/lean4:v4.34.0")!;
  const forkFolder = `v4.34.0+${createHash("sha256").update("myfork/lean4:v4.34.0").digest("hex")}`;
  assert.deepEqual([fork.repository, fork.key, fork.commit, fork.tag], ["https://github.com/myfork/lean4", forkFolder, undefined, "v4.34.0"]);
  assert.equal(sourceCheckout(fork).version, forkFolder);
  assert.equal(leanToolchainSource("leanprover/lean4-nightly:nightly-2026-11-01")!.repository, "https://github.com/leanprover/lean4-nightly");
  // Every toolchain checked out by its tag gets a folder no other one gets: forks whose owner, name and tag join to one
  // text with -, a fork and Lean's own tag of that text, tags that differ only in case (a case-insensitive volume would
  // read their folders as one), and a fork with the longest names, whose folder stays a name a file system takes.
  const longest = `${"a-".repeat(49)}aa`;
  const toolchains = ["a-b/c:v1", "a/b-c:v1", "a/b:c-v1", "alpha/lean:v1", "leanprover/lean4:alpha-lean-v1", "myfork/lean4:V1", "myfork/lean4:v1",
    "vendor/lean--fork:v1", "vendor/lean-fork:v1", "vendor/lean:fork-v1", `abcdefghij/${longest}:${"b-".repeat(51)}b`, "leanprover/lean4:v4.20.0"];
  const folders = toolchains.map(toolchain => sourceCheckout(leanToolchainSource(toolchain)!).version);
  assert.equal(new Set(folders.map(folder => folder.toLowerCase())).size, toolchains.length, folders.join("\n"));
  // Nor one a fork's checkout had before as <owner>-<name>-<tag>, which a tag-checked-out source has no commit to tell apart.
  const before = toolchains.map(toolchain => toolchain.replace("/", "-").replace(":", "-").toLowerCase());
  for (const folder of folders) {
    assert.ok(!before.includes(folder.toLowerCase()) && folder !== "v4.34.0", folder);
    assert.ok(Buffer.byteLength(folder) <= 129 && isFolderName(folder), folder);
  }
});

test("the source tool's description and the knowledge printout name it for every backend", async () => {
  for (const backend of registry) {
    let out = "";
    await runTool(backend.id, "knowledge", [], { out: text => { out += text; }, err: () => {} });
    assert.ok(out.includes(`\`pdd-kit tool ${backend.id} source\``), `${backend.id}'s knowledge names its source tool`);
    assert.match(backend.tools.source!.describe, /at exactly the version pdd-kit installs/);
  }
});
