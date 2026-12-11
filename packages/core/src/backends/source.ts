import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";

import { runProcess } from "../workflows/lib/processes.ts";

import { pinnedToolHome, type PinnedTool } from "./install.ts";
import { UsageError, type ToolHelp } from "./tool-help.ts";
import type { BackendGate, Command } from "./types.ts";
import { nullFile } from "../null-file.ts";
import { isFolderName, isFullCommit, isLinkEntry, isPinnedCheckout } from "./source-rules.ts";
import { printedPath, printedTail } from "../workflows/lib/printed-path.ts";

export { isFolderName };

/** A folder or file in a formal tool's source, and what reading it tells about what the tool takes. */
export interface SourcePlace { path: string; holds: string }

/**
 * A formal tool's own source at the version pdd-kit installs. Its tests and the places it refuses a construct say what
 * exactly that version takes, which a guide, a README or memory can't: they may describe another version.
 */
export interface ToolSource {
  /** What `pdd-kit tool <backend> source <name>` calls it; its checkout is `<tools home>/<name>-source/<key or version>`. */
  name: string;
  title: string;
  /** The git repository the version is built from: an https URL, or an scp-like `git@host:path` one. */
  repository: string;
  /** The version pdd-kit installs, as the tool's release names it. */
  version: string;
  /** The folder name under `<name>-source` when the version alone doesn't tell the checkouts apart, as for a Lean fork's tag. */
  key?: string;
  /** The commit that version is built from: the checkout's HEAD is detached at it. */
  commit?: string;
  /** The tag to fetch when the commit isn't known, as for a Lean toolchain a project's lean-toolchain names. */
  tag?: string;
  /** A second commit merged into `head` with a fixed identity and date, as pal-csharp builds its F*; `commit` is then the merge's result. */
  merge?: { head: string; other: string; name: string; email: string; date: string };
  /** Folders the checkout leaves out: bootstrap, generated or documentation trees nobody reads to learn what the tool takes. */
  skip?: readonly string[];
  /** Where in the source the tool shows what it accepts and refuses. */
  places: readonly SourcePlace[];
  /** A git command, run in the checkout, that lists the places the tool refuses a construct, each with its message. */
  refusals?: string;
  /** Something the reader must know about this source, such as a toolchain channel it couldn't resolve. */
  note?: string;
}

const checkoutTimeoutMs = 30 * 60_000;

/** The host a repository URL names, for the message when its checkout fails: an https URL's, or an scp-like `git@host:path` one's. */
export function repositoryHost(repository: string): string {
  try {
    return new URL(repository).hostname;
  } catch {
    return /^[^@/\s]+@([^:/\s]+):/.exec(repository)?.[1] ?? repository;
  }
}

/** The configuration a filtered fetch leaves, each of which makes git fetch a missing file from the remote on demand. */
const promisorKeys = [["remote.origin.promisor", "true"], ["remote.origin.partialclonefilter", "blob:none"], ["extensions.partialclone", "origin"]] as const;

/** The folder a source is checked out to under `<name>-source`. */
export const sourceFolder = (source: ToolSource) => source.key ?? source.version;

/**
 * The git commands that check `source` out into the working directory, at exactly its commit (or tag), leaving out its
 * `skip` folders. Each is git itself, with no shell, so it runs wherever git does. A sparse or merged checkout fetches
 * history without file contents and fills in only what it checks out; afterwards nothing names the remote a promisor,
 * so reading the checkout never reaches the network, and a skipped file stays unread rather than fetched.
 */
export function checkoutCommands(source: ToolSource): Command[] {
  const fetched = source.merge ? [source.merge.head, source.merge.other] : [source.commit ?? `refs/tags/${source.tag}`];
  const partial = Boolean(source.merge || source.skip?.length);
  // A merge needs the history down to the two commits' merge base, so only a plain checkout fetches one commit deep.
  const fetch = ["git", "fetch", "-q", ...source.merge ? [] : ["--depth", "1"], ...partial ? ["--filter=blob:none"] : [], "origin", ...fetched];
  return [
    { argv: ["git", "init", "-q", "."] },
    { argv: ["git", "remote", "add", "origin", source.repository] },
    { argv: fetch },
    ...source.skip?.length ? [{ argv: ["git", "sparse-checkout", "set", "--no-cone", "/*", ...source.skip.map(folder => `!/${folder}/`)] }] : [],
    { argv: ["git", "-c", "advice.detachedHead=false", "checkout", "-q", "--detach", source.merge ? source.merge.head : "FETCH_HEAD"] },
    ...source.merge ? [{ argv: ["git", "-c", `user.name=${source.merge.name}`, "-c", `user.email=${source.merge.email}`, "-c", "commit.gpgsign=false", "merge", "-q", "--no-edit", "--no-ff", source.merge.other] }] : [],
    // Git takes a remote with either key, or the repository extension, as one it may fetch missing files from; each is
    // set before it is removed, so the removal succeeds whether the fetch wrote it or the server served no filter.
    ...partial ? promisorKeys.flatMap(([key, value]) => [{ argv: ["git", "config", key, value] }, { argv: ["git", "config", "--unset-all", key] }]) : [],
  ];
}

/** What a checkout's `.git/HEAD` says, without its surrounding whitespace: a commit id when HEAD is detached. */
async function headText(dir: string): Promise<string> {
  return (await readFile(join(dir, ".git", "HEAD"), "utf8").catch(() => "")).trim();
}

/** The URL a checkout's `origin` remote names, from its .git/config. */
async function originUrl(dir: string): Promise<string | undefined> {
  const config = await readFile(join(dir, ".git", "config"), "utf8").catch(() => "");
  const section = /\[remote "origin"\]([^[]*)/.exec(config)?.[1] ?? "";
  return /^\s*url\s*=\s*(.+?)\s*$/m.exec(section)?.[1];
}

/** `source` as a tool pdd-kit installs into its tools folder (src/backends/install.ts), one folder per tool and version, reused across runs. */
export function sourceCheckout(source: ToolSource): PinnedTool {
  for (const [what, text] of [["name", source.name], ["folder", sourceFolder(source)]] as const) {
    if (!isFolderName(text)) throw new Error(`${source.title}'s source has the ${what} "${text}", which can't be a folder name under pdd-kit's tools folder`);
  }
  return {
    tool: `${source.name}-source`,
    version: sourceFolder(source),
    installed: async dir => {
      const head = await headText(dir);
      // A HEAD that is no commit, or not the pinned one, already settles it: the checkout's .git/config isn't read.
      if (!isFullCommit(head) || source.commit !== undefined && head !== source.commit) return false;
      return isPinnedCheckout(head, source.commit !== undefined, source.commit ?? "", await originUrl(dir) ?? "", source.repository);
    },
    install: () => checkoutCommands(source),
    // No user or system git configuration (signing, URL rewrites, hooks) shapes the checkout or the merge.
    env: () => ({
      GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: nullFile(process.platform),
      ...source.merge ? { GIT_AUTHOR_DATE: source.merge.date, GIT_COMMITTER_DATE: source.merge.date } : {},
    }),
    hosts: [repositoryHost(source.repository)],
    relocatable: true,
    timeoutMs: checkoutTimeoutMs,
    remedy: `check the network and that git can fetch ${source.repository}`,
  };
}

const exists = (path: string) => access(path).then(() => true, () => false);

const versionLine = (source: ToolSource) => `${source.title} ${source.version}${source.commit && source.commit !== source.version ? ` (commit ${source.commit})` : ""}`;

/** What `pdd-kit tool <backend> source` prints of one source checked out in `dir`: where it is and where to look. */
export async function describeSource(source: ToolSource, dir: string): Promise<string[]> {
  const places = await Promise.all(source.places.map(async place => `- ${join(dir, place.path)}: ${place.holds}${await exists(join(dir, place.path)) ? "" : " (not in this checkout)"}`));
  return [
    `${versionLine(source)}, the version pdd-kit installs, is checked out at ${dir}`,
    ...source.note ? [source.note] : [],
    ...places.length ? ["Where it shows what it takes:", ...places] : [],
    ...source.refusals ? [`Where it refuses a construct, each with the message it prints, run in that folder: \`${source.refusals}\``] : [],
  ];
}

const guide = "Read it to learn what this version takes: its tests and the places it refuses a construct say what the tool you run accepts, while a guide, a README or memory may describe another version. Then run a small probe with the installed tool on the construct itself, in a crate or project that has the code's dependencies, so an error names the construct rather than a missing import.";

const usage = (backend: string) => `Usage: pdd-kit tool ${backend} source [<name>] [--list]`;

/**
 * `pdd-kit tool <backend> source [<name>] [--list]`: checks out the backend's formal tool at the version pdd-kit installs
 * (cached in pdd-kit's tools folder beside the installed tools) and prints the path and where its feature tests and
 * refusals live. `<name>` picks another of the backend's sources, such as a library it pins; `--list` names them all
 * and checks nothing out. It exits 2 for arguments it doesn't take, and 0 once it printed a checkout or the list.
 */
export function sourceTool(backend: string, sources: (cwd: string) => Promise<readonly ToolSource[]>): BackendGate {
  const summary = "Checks out a backend's pinned formal tool source at exactly the version pdd-kit installs.";
  const help: ToolHelp = {
    summary,
    usage: `pdd-kit tool ${backend} source [<name>] [--list]`,
    details: [
      "Caches the checkout in pdd-kit's tools folder and prints its path, where its feature tests live, and how to search its refusal messages so you can verify what the installed version supports.",
    ],
    arguments: [
      { term: "<name>", description: "Optional. The source name to check out, as listed by --list. Default: the backend's primary tool source." },
    ],
    options: [
      { term: "--list", description: "If set, lists the backend's pinned sources and repositories without checking anything out." },
    ],
    exitCodes: [
      { term: "0", description: "Checked out the source or listed the backend's sources." },
      { term: "1", description: "The checkout failed (for example, network or Git error)." },
      { term: "2", description: "An argument, option, or source name wasn't recognized." },
    ],
    example: `pdd-kit tool ${backend} source --list`,
    expectedOutput: `The sources of ${backend}'s tools, at the versions pdd-kit installs:\n- <name>: <title> <version> (commit <sha>), <repository>\nUsage: pdd-kit tool ${backend} source [<name>] [--list]`,
  };
  return {
    describe: summary,
    help,
    async run(args, signal) {
      const flags = args.filter(argument => argument.startsWith("-"));
      const names = args.filter(argument => !argument.startsWith("-"));
      const unknown = flags.filter(flag => flag !== "--list");
      if (unknown.length || names.length > 1) throw new UsageError(`pdd-kit tool ${backend} source doesn't take ${[...unknown, ...names.slice(1)].map(argument => `"${argument}"`).join(", ")}. ${usage(backend)}`);
      const all = await sources(process.cwd());
      if (flags.includes("--list")) {
        return { text: [`The sources of ${backend}'s tools, at the versions pdd-kit installs:`, ...all.map(source => `- ${source.name}: ${versionLine(source)}, ${source.repository}${source.note ? `. ${source.note}` : ""}`), usage(backend)].join("\n"), exitCode: 0 };
      }
      const [named] = names;
      const source = named === undefined ? all[0] : all.find(entry => entry.name === named);
      if (source === undefined) throw new UsageError(`${backend} has no source ${named === undefined ? "to check out" : `"${named}"`}; it has ${all.map(entry => entry.name).join(", ") || "none"}. ${usage(backend)}`);
      const dir = await pinnedToolHome(sourceCheckout(source), signal);
      const others = all.filter(entry => entry !== source);
      return {
        text: [
          ...await describeSource(source, dir),
          guide,
          ...others.length ? [`This backend also runs on: ${others.map(entry => `${versionLine(entry)}, \`pdd-kit tool ${backend} source ${entry.name}\``).join("; ")}.`] : [],
        ].join("\n"),
        exitCode: 0,
      };
    },
  };
}

/** A backend whose sources don't depend on the project. */
export const fixedSources = (sources: readonly ToolSource[]) => async () => sources;

/** How many symbolic links one read follows before it gives up on a cycle. */
const linkLimit = 8;

/**
 * The text of `path` as `source` has it at its pinned commit, read with `git show` from the checkout pdd-kit keeps of
 * it, so a change made in that checkout never changes what is read. A symbolic link is followed within the commit, as
 * PAL's test/pal.h links to examples/pal.h.
 */
async function pinnedText(source: ToolSource, home: string, path: string, signal: AbortSignal): Promise<string> {
  const commit = source.commit ?? "HEAD";
  const git = async (...args: string[]) => {
    const env = { ...process.env, GIT_CONFIG_NOSYSTEM: "1" };
    const run = await runProcess(["git", "-C", home, ...args], { cwd: home, signal, env });
    if (run.exit_code === 0) return run.stdout;
    const said = printedTail(run.stderr.trim()) || run.error;
    throw new Error(`${source.title}'s source at ${commit} has no ${printedPath(path)}: git ${args.join(" ")} said ${said}`);
  };
  let read = path;
  for (let links = 0; links <= linkLimit; links++) {
    const entry = await git("ls-tree", commit, "--", read);
    if (!isLinkEntry(entry)) return await git("show", `${commit}:${read}`);
    read = posix.normalize(posix.join(posix.dirname(read), (await git("show", `${commit}:${read}`)).trim()));
  }
  throw new Error(`${source.title}'s source at ${commit} links ${printedPath(path)} through more than ${linkLimit} links`);
}

/**
 * Copies of `paths` as `source` has them at its pinned commit, in a fresh folder the caller removes, each under its own
 * file's name so a grammar picks it by extension; read from the checkout pdd-kit makes of the source at the pin, which
 * it checks out first when it isn't there.
 */
export async function pinnedSourceFiles(
  source: ToolSource,
  paths: readonly string[],
  signal: AbortSignal,
): Promise<{ folder: string; files: string[] }> {
  const home = await pinnedToolHome(sourceCheckout(source), signal);
  const folder = await mkdtemp(join(tmpdir(), `pdd-kit-${source.name}-`));
  try {
    const files: string[] = [];
    for (const [index, path] of paths.entries()) {
      const file = join(folder, `${index}-${posix.basename(path)}`);
      await writeFile(file, await pinnedText(source, home, path, signal));
      files.push(file);
    }
    return { folder, files };
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw error;
  }
}
