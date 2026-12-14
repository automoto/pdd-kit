/**
 * Verus's trust account of a crate compared with the plan's list of trusted pieces, as `pdd-kit tool verus trust` prints
 * it and as `node .github/pdd-kit/trust-gate.mjs verus`, the trust gate a project commits, runs it in CI. Both run this code: the
 * script is this module and the modules it imports, as JavaScript, so it runs with Node.js and Verus alone and decides
 * exactly as the tool does. Everything here uses Node's own modules only.
 *
 * The trust boundary: the repository's committed files and the caller's environment are untrusted; programs installed
 * under the system's and the Rust toolchain's folders are trusted; a machine whose installed programs an attacker can
 * change is out of scope. So every command the account runs gets only what it needs, never the caller's environment (see
 * accountRunner), and what the caller's environment or a committed file would hand the build that ships fails the account
 * (see buildEnvironment, buildConfigProblems). For the programs the build runs, that is one invariant: for each program
 * P it runs by name (toolchainProgram), every file any program that starts P by its name could take, both its folder and
 * itself, each where it really is with links followed, lies in the trusted folders (trustedFolders: where the real
 * toolchain resolves) and in none of the untrusted ones (the project, its repository, the temporary folder), or the
 * account fails naming P; and when none fails, the account's own commands, on a PATH of only the trusted folders, run
 * that same P. On POSIX every starter (execvp, posix_spawnp, Rust's Command, Node's child_process, a shell) takes the
 * first executable file named P on PATH, which a filesystem that ignores case (macOS's APFS as it comes) finds under a
 * name in any case: so in a folder that isn't trusted a name in any case is P's, and in a trusted one such a name is held
 * to where it really is too. On Windows Rust's Command takes `P.exe` on PATH, Node's child_process `P.com` or
 * `P.exe` in the current folder and then on PATH, cmd the same with PATHEXT's extensions, and PowerShell `P.ps1` too:
 * so every `P.<extension>` any of them may add, in the crate's folder or anywhere on PATH, is one such file.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, closeSync, constants, existsSync, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, statSync, writeFileSync, type Stats } from "node:fs";
import { cp, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, dirname, isAbsolute, join, relative, resolve, sep, win32 } from "node:path";

import { shQuote } from "../../shell-words.ts";
import { linkBelow } from "../link-walk.ts";
import { ancestorProblem, folderAclScript, inheritanceProblem, ownerOnlyProblem, readFolderAcls, readWhoamiUser } from "../../readers/windows-acl.ts";
import { macAclProblem, readMacAcl, type MacAclScope } from "../../readers/macos-acl.ts";
import { toolsHome } from "../tools-home.ts";
import { windowsFolder } from "../windows-folder.ts";
import { asciiStandIns, fromStandIns, toStandIns } from "./ascii.ts";
import { pathFrom } from "../../workflows/lib/repository-paths.ts";
import { hostPlatform, patternsOf, platformsText, systemLine, systemProgramLine } from "./system.ts";
import { findUnzipLines, unzipLine } from "../unzip-rules.ts";
import { aroundIndex, deriveEntries, derivingExpansion, readHygiene, recordFreeTokens, unmarkedOffset, type DeriveEntry, type Expansion, type HygieneRecord } from "./derives.ts";
import { buildScriptProblem, erasedPass, expandedItems, expansionDifferences, firstPass, functionCount, ghostNames, implSelfWritten, implsIn, implTrait, implTraitWritten, macroDefinitions, placesOf, withoutGenerics, type ExpandedItem, type GhostScope, type ImplHead } from "./expand.ts";
import { itemHeads } from "./expand-rules.ts";
import { justify, listedBuildOnlyAttributes, listedBuildOnlyModules, pastAttributes, readSource, realPathAsStored, resolveFile, traitImpls, unmatchedLinking, type ResolvedPlaces, type Source } from "./justify.ts";
import { closingBracket, lineOf } from "./rust-text-rules.ts";
import { closingCount, driftOf, isErrorLine, runCut } from "./account-run-rules.ts";
import { chainOf, folderVerdict, isMine } from "./account-folder-rules.ts";
import { attributes, maskRust, wordEndingAt } from "./rusttext.ts";
import { readPrinterStops, readVerusDocuments, readVerusRun, type VerusDocument, type VerusRun } from "../../readers/verus-run.ts";
import { crateOf, isVstdPath } from "./trust-list-rules.ts";
import { compareTrust, describeTrustItems, trustItems, type TrustItem } from "./trust.ts";
import { TrustLedger } from "../../trust/ledger.ts";
import { insideFolder } from "../../mcp/protocol-rules.ts";
import { printedPath, printedTail } from "../../workflows/lib/printed-path.ts";
import { eachVirForm, fieldsOf, friendlyName, ghostPaths, ghostTraitPaths, lastRustSegment, parentPath, pathText, printNode, readImplNames, readVirLog, rustName, VirLogError, type ImplName, type RustName, type VirFunction, type VirLog, type VirNode, type VirPathText } from "./vir.ts";

/** What running a command gives back: its exit code (null when a signal ended it), its output, and whether it ran out of time. */
/**
 * What a command the account runs did. `stdout_truncated` when the runner cut its standard output short: it kept only
 * part, or stopped reading while a process the command started still held it open; `stderr_truncated` when it kept
 * only part of its standard error.
 */
export type CommandResult = { exit_code: number | null; stdout: string; stderr: string; timed_out: boolean; error?: string; stdout_truncated?: true; stderr_truncated?: true };
/**
 * Runs one command in `cwd`, with no shell, with `env` added to this process's environment (or, with `clean`, as its whole
 * environment), and waits for it.
 */
export type RunCommand = (argv: readonly string[], options: { cwd: string; timeoutMs?: number; env?: Readonly<Record<string, string>>; clean?: boolean }) => Promise<CommandResult>;

const quickTimeoutMs = 120_000;
/** How long a command's output is read once it has exited, for a process it started that may still hold its output open. */
const outputGraceMs = 1_000;
const builtKinds = ["lib", "rlib", "dylib", "cdylib", "staticlib", "proc-macro"];
const lastChars = (text: string, length: number) => text.length > length ? text.slice(-length) : text;

export type CargoPackage = { id?: string; name: string; version?: string; source?: string | null; manifest_path?: string; metadata?: { verus?: { verify?: unknown } } | null; targets?: { kind: string[]; name: string; src_path?: string; edition?: string }[] };

/**
 * What `cargo metadata` says of the crate at `crate`: its workspace's packages, or with `graph` every package of its
 * build graph and, for each, the dependencies it names (each by the name its code uses, a rename included, with the
 * kinds it is one of: null for a normal one).
 */
type CargoMetadata = {
  packages: CargoPackage[];
  workspace_members?: string[];
  workspace_root?: string;
  resolve?: { nodes: { id: string; deps?: { name: string; pkg: string; dep_kinds?: { kind?: string | null }[] }[] }[] } | null;
};

async function cargoMetadata(crate: string, run: RunCommand, graph: boolean): Promise<{ error: string } | { error?: undefined; metadata: CargoMetadata }> {
  const result = await run(["cargo", "metadata", ...graph ? [] : ["--no-deps"], "--format-version", "1"], { cwd: crate, timeoutMs: quickTimeoutMs });
  if (result.exit_code !== 0) {
    const said = printedTail(lastChars(`${result.stderr}${result.error === undefined || result.stderr.includes(result.error) ? "" : result.error}`.trim(), 600));
    // A cargo that didn't start says nothing on stderr: the reason is the error starting it, and the fix is Rust's install.
    // One that started and was stopped by a signal has no exit code either, and no error starting it.
    if (result.error !== undefined) return { error: `cargo couldn't start in ${printedPath(crate)} (${said}): install Rust with rustup (the pdd-setup skill installs the toolchain Verus pins), then run this again` };
    return { error: `cargo metadata failed in ${printedPath(crate)}${result.timed_out ? ", timed out" : result.exit_code === null ? ", stopped by a signal" : ""}: ${said || `${result.exit_code === null ? "no exit code" : `exit ${result.exit_code}`}, with nothing on stderr`}` };
  }
  return { metadata: JSON.parse(result.stdout) as CargoMetadata };
}

/** The packages `cargo metadata` lists for the crate at `crate`: its own, or with `graph` every package of its build graph; and its workspace's root, where it says. */
export async function cargoPackages(crate: string, run: RunCommand, graph: boolean): Promise<{ error: string } | { error?: undefined; packages: CargoPackage[]; workspaceRoot?: string }> {
  const found = await cargoMetadata(crate, run, graph);
  return found.error !== undefined ? found : { packages: found.metadata.packages, ...found.metadata.workspace_root === undefined ? {} : { workspaceRoot: found.metadata.workspace_root } };
}

/**
 * One crate target's account from Verus's VIR log: the lines to print, the trusted items and what else fails it
 * (`problems`), or why the log can't be read.
 */
/**
 * A target's account before its run's standard output is read into the ledger (see settled): that output, whether the
 * runner cut it short, and the target it is of, `<package> <flags>`.
 */
type UnsettledAccount = Omit<TargetAccount, "documents" | "errors"> & { stdout: string; truncated: boolean; subject: string; printerStops: string[] };
/**
 * A function whose body Verus checked (see targetAccount): its file as Verus names it, the line and column (in
 * characters, from 1) its declaration starts at, and its name.
 */
type CheckedFunction = { file: string; line: number; column: number; name: RustName };
type TargetAccount = { lines: string[]; documents?: VerusDocument[]; items?: TrustItem[]; implNames?: ReadonlyMap<VirPathText, ImplName>; ghost?: Set<RustName>; ghostTraits?: Set<RustName>; verified?: Set<string>; checked?: CheckedFunction[]; vir?: VirFacts; problems?: string[]; unreadable?: string; exit: number | null; errors?: number; output: string };

/**
 * What Verus's log says of a crate's trait impls, to be matched with the impls the build compiles: the last segment of
 * the Rust name of each trait Verus knows (declared in `verus!`, or given a spec by vstd or the project), the Rust name
 * of each type whose own definition Verus reads (declared in `verus!`, never one an external_type_specification gives a
 * spec), and where each method of a trait impl Verus took into its log is written (its file as rustc names it, and its
 * line). An impl whose every method is there is one Verus read as verified code; one it ignores (outside `verus!`,
 * `#[verifier::external]`, however that attribute got there) has none there.
 */
type VirFacts = { traits: Set<RustName>; types: Set<RustName>; methods: VirMethod[] };

/**
 * A method of a trait impl Verus took into its log as verified code: where its declaration starts (the file as rustc
 * names it, the line, and the column in characters from 1), its mode, and what the compiler resolved it to, each path as
 * the log prints it: the impl's, the trait's, and the Self type's when it is a datatype.
 */
type VirMethod = { file: string; line: number; column: number; exec: boolean; impl: VirPathText; trait: VirPathText; self?: VirPathText };

/** The facts `VirFacts` holds, read from the log of the crate `crate`: trait-impl methods of every mode, spec and proof ones among them. */
function virFacts(log: VirLog, crate: string): VirFacts {
  const methods: VirMethod[] = [];
  for (const fn of log.functions) {
    const kind = fn.kind;
    if (fn.owningModule.split("::")[0] !== crate || kind === undefined || kind.t !== "list" || kind.i[1]?.t !== "atom" || kind.i[1].s !== "TraitMethodImpl") continue;
    const fields = fieldsOf(kind);
    const impl = pathText(fields.get("impl_path"));
    const trait = pathText(fields.get("trait_path"));
    if (impl === undefined || trait === undefined) continue;
    const self = /^\(\(Typ Datatype \(Dt Path ([^\s()]+)\)/.exec(printNode(fields.get("trait_typ_args") ?? { t: "atom", s: "" }))?.[1] as VirPathText | undefined;
    methods.push({ file: fn.span.file, line: fn.span.line, column: fn.span.column ?? 1, exec: fn.mode === "Exec", impl, trait, ...self === undefined ? {} : { self } });
  }
  return { traits: new Set([...log.traits, ...log.traitImpls.values()].map(trait => lastRustSegment(friendlyName(trait)))), types: new Set(log.datatypes.filter(entry => !entry.proxy).map(entry => friendlyName(entry.path))), methods };
}

/**
 * Offsets and lines of a text: the line an offset is on, and the offset of a line and a column counted in characters,
 * as rustc counts them, each found by a binary search over where the lines start.
 */
function lineIndex(text: string) {
  const starts = [0];
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
  const lineOf = (offset: number) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  };
  const offsetOf = (line: number, column: number) => {
    const start = starts[line - 1];
    if (start === undefined) return -1;
    let at = start;
    for (let characters = 1; characters < column && at < text.length && text[at] !== "\n"; characters++) at += text.codePointAt(at)! > 0xffff ? 2 : 1;
    return at;
  };
  return { lineOf, offsetOf };
}

/**
 * The target directory the account's own builds of the crate at `crate` use: one per checkout of its project, inside
 * `CARGO_TARGET_DIR`, which the operator sets, or else in pdd-kit's own per-user state, beside the tools home:
 * `~/.pdd-kit/verus/targets/<the SHA-256 of the checkout's real path>` (see accountTargetsHome). It is never under a name
 * the checkout controls, so removing a fingerprint there (see forgetBinary) removes only pdd-kit's own build output. A
 * `build.target-dir` the checkout configures is not used: the checkout chose it. Cargo knows a path package by its
 * place in its workspace, not by its folder, so two checkouts of one project that share a target directory, as a
 * shared build cache is, share the crate's build: a build of one checkout leaves the other's crate fresh, even between
 * its `cargo clean -p` and its verification, and Verus doesn't run on it. The crates of one checkout share it, so the
 * first run there builds vstd once. It throws when that folder can't be used; trustAccount says why first (see
 * accountTargetProblem).
 */
export const accountTarget = (crate: string, metadata: Pick<CargoMetadata, "workspace_root">) => {
  const placed = placedTarget(crate, metadata);
  if ("problem" in placed) throw new Error(placed.problem);
  return placed.target;
};

/** Why the account has no folder to build the crate at `crate` in, or nothing when it has one (see accountTarget). */
export const accountTargetProblem = (crate: string, metadata: Pick<CargoMetadata, "workspace_root">) => {
  const placed = placedTarget(crate, metadata);
  return "problem" in placed ? placed.problem : undefined;
};

/** The folders, beside one another, in which the account builds and cleans for one checkout: see accountTarget. */
export const accountFolders = (checkout: string) => [checkout, `${checkout}-plain`, `${checkout}-ascii`];

/**
 * The folder of the account's private targets, in pdd-kit's own per-user state beside the tools home:
 * `~/.pdd-kit/verus/targets`, or `<PDD_KIT_TOOLS_HOME>/../verus/targets`.
 */
export const accountTargetsHome = (env: NodeJS.ProcessEnv = process.env) => join(dirname(toolsHome(env)), "verus", "targets");

/**
 * The file pdd-kit writes in the folder of the account's targets it made, and its text, so `pdd-kit uninstall --purge`
 * removes that folder only when pdd-kit made it (setup's uninstall.ts reads the same mark).
 */
export const accountTargetsMark = { name: ".pdd-kit-verus-targets", text: "PDD Kit's Verus trust account builds here.\n" };

/**
 * Why the folder `folder`, which `found` describes, can't be on the way to the account's builds, or nothing when it
 * can: it must be a folder itself, not a link (or a junction), and, where the system has owners and modes, with `own`
 * (a folder the account builds in) this user's and private to them (mode 0700); else this user's or the system's
 * (root's), and writable by no one else, its group included, unless it is sticky, as /tmp is, where no one can move
 * another's folder. account-folder-rules.ts's folderVerdict decides; this reads the folder and words the refusal.
 */
function folderProblem(folder: string, found: Stats | undefined, own: boolean): string | undefined {
  const fix = "remove it, so the account makes it again, or set CARGO_TARGET_DIR to a folder of your own for the account's builds";
  const uid = process.getuid?.();
  const mode = found === undefined ? 0 : found.mode & 0o7777;
  const folderUid = found?.uid ?? 0;
  const userUid = uid ?? 0;
  // stat and getuid give whole numbers; anything else is refused rather than read.
  if (!Number.isSafeInteger(folderUid) || !Number.isSafeInteger(userUid) || !Number.isSafeInteger(mode)) return `ACCOUNT TARGET: ${printedPath(folder)}'s owner or mode isn't a whole number: ${fix}`;
  // A group can hold other users, so group write is others' write too; either needs the sticky bit. On Linux a POSIX
  // access list shows its mask as the mode's group bits, and the mask bounds every named user's and group's entry, so
  // this refuses any of them that may write too (and the 700, any that may reach one of the account's own).
  switch (folderVerdict(found !== undefined, found?.isSymbolicLink() ?? false, found?.isDirectory() ?? false, folderUid, uid !== undefined, userUid, mode, own)) {
    case 1: return `ACCOUNT TARGET: ${printedPath(folder)} isn't a folder of its own (a link, or not a folder): ${fix}`;
    case 2: return `ACCOUNT TARGET: ${printedPath(folder)} belongs to another user (uid ${found!.uid}): ${fix}`;
    case 3: return `ACCOUNT TARGET: ${printedPath(folder)} has mode ${(mode & 0o777).toString(8)}, not 700, so others can reach it: ${fix}`;
    case 4: return `ACCOUNT TARGET: ${printedPath(folder)}, on the way to the account's builds, belongs to another user (uid ${found!.uid}): ${fix}`;
    case 5: return `ACCOUNT TARGET: ${printedPath(folder)}, on the way to the account's builds, has mode ${(mode & 0o777).toString(8)}, which lets others write in it: make it writable by you alone (chmod go-w ${printedPath(folder)}), or ${fix}`;
  }
  if (uid === undefined) return undefined;
  // The account's builds make files and folders in one of its own, so on macOS what they would inherit counts too.
  return process.platform === "darwin" ? macAccessListProblem(folder, fix, own ? "all" : "itself") : undefined;
}

/** How long one of the system's own tools the account asks about a folder may run before it is taken for one that hangs. */
export const systemToolTimeoutMs = 10_000;

/**
 * Runs the system's own program `program` with `args` and the environment `env` alone, stopped once it has run
 * `timeoutMs`: a tool that doesn't answer by then is a failure that says so, never a wait without end.
 */
export function boundedRun(program: string, args: readonly string[], env: Readonly<Record<string, string>>, timeoutMs: number): { status: number | null; stdout: string; stderr: string } {
  const ran = spawnSync(program, [...args], { encoding: "utf8", windowsHide: true, env, timeout: timeoutMs, killSignal: "SIGKILL" });
  if ((ran.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT") return { status: null, stdout: "", stderr: `${printedPath(program)} didn't answer within ${timeoutMs / 1000} seconds, so it was stopped` };
  return { status: ran.status, stdout: ran.stdout ?? "", stderr: ran.stderr || ran.error?.message || "" };
}

/** The refusal when a tool can't say whether the account's build folder `folder` is the user's alone, and why. */
const cannotTell = (why: string, folder: string) => `ACCOUNT TARGET: ${why}, so pdd-kit can't tell that the build folder ${printedPath(folder)} is yours alone, and the account, which cleans and removes there, doesn't run`;

/**
 * On macOS, whose mode bits don't show a folder's access list, why the folder `folder`'s list lets someone other than
 * its owner change it, or what `scope` says is made inside (see macAclProblem), or nothing when it doesn't: read with
 * `/bin/ls -led`, and a list that can't be read whole is a refusal.
 */
function macAccessListProblem(folder: string, fix: string, scope: MacAclScope): string | undefined {
  const ran = boundedRun("/bin/ls", ["-led", folder], { LC_ALL: "C" }, systemToolTimeoutMs);
  if (ran.status !== 0) return cannotTell(`/bin/ls can't list the access list of ${printedPath(folder)} (${printedTail(ran.stderr.trim().slice(0, 300))})`, folder);
  const read = readMacAcl(ran.stdout);
  if (read.unread.length || read.records.length !== 1) return cannotTell(`the access list of ${printedPath(folder)} can't be read (${read.unread.join("; ")})`, folder);
  const problem = macAclProblem(read.records[0]!, scope);
  return problem === undefined ? undefined : `ACCOUNT TARGET: ${printedPath(folder)}, on the way to the account's builds, can be changed by others: ${problem}; remove that entry (chmod -a), or ${fix}`;
}

/** Whether the Windows path `path` is the folder `folder` or inside it, by Windows' own comparison of paths. */
const insideOnWindows = (path: string, folder: string) => {
  const rest = win32.relative(folder, path);
  return insideFolder(rest, win32.isAbsolute(rest));
};

/**
 * The folder Windows loaded this process's ntdll.dll from, which is its own System32, as Node.js's report lists the
 * process's loaded libraries: the system's own answer, which no environment variable sets. Undefined where the report
 * names no ntdll.dll.
 */
let systemLoaded: string | undefined | null = null;
function loadedSystemFolder(): string | undefined {
  if (systemLoaded !== null) return systemLoaded;
  const report = process.report?.getReport() as { sharedObjects?: unknown } | undefined;
  const libraries = Array.isArray(report?.sharedObjects) ? report.sharedObjects.filter((entry): entry is string => typeof entry === "string") : [];
  const ntdll = libraries.find(path => win32.basename(path).toLowerCase() === "ntdll.dll" && win32.isAbsolute(path));
  systemLoaded = ntdll === undefined ? undefined : win32.dirname(ntdll);
  return systemLoaded;
}

/** Whether two Windows paths name one folder, by Windows' own comparison of paths, without case. */
const sameOnWindows = (one: string, other: string) => win32.normalize(one).toLowerCase() === win32.normalize(other).toLowerCase();

/**
 * Windows' own program `name`, in `System32` as `windowsFolder` finds it in `env`, or why it isn't run: SystemRoot isn't
 * an absolute folder on a drive; that folder, or where it really is (`real`), isn't the one Windows loaded this
 * process's own libraries from (`loaded`, see loadedSystemFolder), so a SystemRoot naming another folder, or a link on
 * its way, never picks the program; or the folder or the program is inside one of `outside`, the checkout and the
 * account's own folders, whose contents the checkout or the account's builds choose.
 */
export function windowsToolPath(name: string, env: NodeJS.ProcessEnv, outside: readonly string[], real: (path: string) => string, loaded: string | undefined): { program: string } | { problem: string } {
  const folder = windowsFolder(env);
  if (folder === undefined) return { problem: `SystemRoot isn't an absolute folder on a drive (X:\\…), so Windows' own ${name} wasn't run` };
  if (loaded === undefined) return { problem: `Node.js's report names no ntdll.dll Windows loaded, so pdd-kit can't tell that ${printedPath(folder)} is Windows' own folder, and Windows' own ${name} wasn't run` };
  for (const path of [folder, real(folder)]) {
    if (!sameOnWindows(path, loaded)) return { problem: `SystemRoot's System32 is ${printedPath(path)}, but Windows loaded its own libraries from ${printedPath(loaded)}, so Windows' own ${name} wasn't run` };
  }
  const program = win32.join(folder, name);
  for (const path of [folder, real(folder), program, real(program)]) {
    const within = outside.find(place => insideOnWindows(path, place));
    if (within !== undefined) return { problem: `Windows' own ${name} would be ${printedPath(path)}, inside ${printedPath(within)}, which the checkout or the account's builds fill, so it wasn't run` };
  }
  return { program };
}

/**
 * Runs Windows' own program `name` (see windowsToolPath) with `args`. Its environment holds Windows' own folders and
 * `env` alone, never the rest of the caller's: no PATH and no PSModulePath, so nothing the caller names is found or
 * loaded.
 */
function windowsTool(name: string, args: readonly string[], outside: readonly string[], env: Readonly<Record<string, string>> = {}): { status: number | null; stdout: string; stderr: string } {
  const found = windowsToolPath(name, process.env, outside, realPath, loadedSystemFolder());
  if ("problem" in found) return { status: null, stdout: "", stderr: found.problem };
  const { SystemRoot, SystemDrive, windir, USERPROFILE, APPDATA, LOCALAPPDATA, TEMP, TMP } = process.env;
  const own = Object.entries({ SystemRoot, SystemDrive, windir, USERPROFILE, APPDATA, LOCALAPPDATA, TEMP, TMP }).filter((entry): entry is [string, string] => entry[1] !== undefined);
  return boundedRun(found.program, args, { ...Object.fromEntries(own), LC_ALL: "C", ...env }, systemToolTimeoutMs);
}

/** This user's SID, as `whoami /user` says it, read once it is read; else why it can't be. */
let userSid: string | null = null;
function currentSid(outside: readonly string[]): string | { problem: string } {
  if (userSid !== null) return userSid;
  const ran = windowsTool("whoami.exe", ["/user", "/fo", "csv", "/nh"], outside);
  if (ran.status !== 0) return { problem: printedTail(ran.stderr.trim().slice(0, 300)) || `whoami exited ${ran.status}` };
  const read = readWhoamiUser(ran.stdout);
  if (read.unread.length !== 0 || read.records.length !== 1) return { problem: read.unread.join("; ") || "it printed no SID" };
  userSid = read.records[0]!;
  return userSid;
}

/**
 * On Windows, why the account can't build below the folders `folders`, or nothing when it can: each folder's owner and
 * access list, read afresh through .NET in PowerShell (folderAclScript), one PowerShell for them all, must pass
 * ownerOnlyProblem for the account's own (`own`) and ancestorProblem for each on the way to them, so no other user can
 * move, remove or replace a folder on the way; and each of `parents`, a folder the account is to make one in, must pass
 * inheritanceProblem, so the folder made there is safe from the moment it is made. Each of the account's own folders this run made (`made`) is given an
 * access list that is the user's alone first, `icacls /inheritance:r /grant:r *<SID>:(OI)(CI)F`, so what is made in it
 * inherits it. A tool that doesn't answer, or a line this can't read, is a refusal.
 */
function windowsAclProblem(folders: readonly string[], own: (folder: string) => boolean, made: ReadonlySet<string>, outside: readonly string[], parents: ReadonlySet<string> = new Set()): string | undefined {
  if (folders.length === 0) return undefined;
  const fix = "the account builds only in a folder whose access list is yours alone, below folders no other user can change; remove the folder, so the account makes it again, or set CARGO_TARGET_DIR to a folder of your own";
  const sid = currentSid(outside);
  if (typeof sid !== "string") return cannotTell(`pdd-kit can't read your SID with whoami (${sid.problem})`, folders.at(-1)!);
  for (const folder of folders.filter(folder => made.has(folder) && own(folder))) {
    const set = windowsTool("icacls.exe", [folder, "/inheritance:r", "/grant:r", `*${sid}:(OI)(CI)F`], outside);
    if (set.status !== 0) return cannotTell(`icacls couldn't make ${printedPath(folder)} yours alone (${printedTail((set.stdout + set.stderr).trim().slice(0, 300))})`, folder);
  }
  const read = windowsTool(win32.join("WindowsPowerShell", "v1.0", "powershell.exe"), ["-NoProfile", "-NonInteractive", "-Command", folderAclScript], outside, { PDD_KIT_ACL_FOLDERS: folders.join("\n") });
  const { records, unread } = readFolderAcls(read.status === 0 ? read.stdout : "", folders.length);
  if (read.status !== 0 || unread.length) {
    return cannotTell(`the access lists of the folders on the way to ${printedPath(folders.at(-1)!)} can't be read (${read.status === 0 ? unread.join("; ") : printedTail(read.stderr.trim().slice(0, 300))})`, folders.at(-1)!);
  }
  for (const [index, folder] of folders.entries()) {
    const mine = own(folder);
    const problem = mine ? ownerOnlyProblem(records[index]!, sid) : ancestorProblem(records[index]!, sid) ?? (parents.has(folder) ? inheritanceProblem(records[index]!, sid) : undefined);
    if (problem !== undefined) return `ACCOUNT TARGET: ${printedPath(folder)} ${mine ? "isn't yours alone" : "is on the way to the account's builds, and other users can change it"}: ${problem}; ${fix}`;
  }
  return undefined;
}

/**
 * Why the account can't build in the folders `leaves`, or the folders it made on the way when it can. Every folder from
 * the file system's root down to each leaf is looked at before anything below it is made: one that is missing is made,
 * one level at a time, private to this user (mode 0700), and each must pass folderProblem, `own` from the folder `own`
 * down. On Windows, where Node.js reads no owner or mode, a link or a junction on the way is refused; every folder
 * already there is looked at, its access list included, before anything is made, and one the account is to make a
 * folder in must give a folder made there nothing another user could replace it with, read again before a folder is
 * made in one the first look didn't read so; each folder that isn't as the first look found it (not there then, made by
 * this run, even where one was there before, or put in its place) is made private when it is one of the account's own
 * and read before anything is made in it; and then every folder on the way is read again, at once (see
 * windowsAclProblem).
 */
function privateChain(leaves: readonly string[], own: string, checkout: string): { problem: string } | { made: Set<string> } {
  // Each leaf's folders from the file system's root down to it, one leaf's after another's, and where each leaf's start:
  // account-folder-rules.ts's chainOf takes each once, where it is first seen, so each comes after the folder above it.
  const folders: string[] = [];
  const starts: boolean[] = [];
  for (const leaf of leaves) {
    const path: string[] = [];
    for (let at = resolve(leaf); ; at = dirname(at)) {
      path.unshift(at);
      if (dirname(at) === at) break;
    }
    path.forEach((folder, at) => {
      folders.push(folder);
      starts.push(at === 0);
    });
  }
  const chain = chainOf(folders, starts);
  const mine = (folder: string) => isMine(folder, own, sep);
  const windows = process.platform === "win32";
  // Where Windows' own tools may never be: the checkout and the account's own folders.
  const outside = [...new Set([checkout, realPath(checkout), own])];
  // On Windows, every folder already there is looked at, its access list included, before anything is made; each is
  // kept by what it is (its device and number), so one put in its place since is told from it.
  const there = new Map<string, string>();
  const identity = (folder: string) => {
    const found = lstatSync(folder, { bigint: true, throwIfNoEntry: false });
    return found === undefined ? undefined : `${found.dev}:${found.ino}`;
  };
  // The folders whose access lists show that what a folder made in them inherits is safe.
  const parents = new Set<string>();
  if (windows) {
    for (const folder of chain) {
      const found = lstatSync(folder, { throwIfNoEntry: false });
      if (found === undefined) continue;
      const problem = folderProblem(folder, found, mine(folder));
      if (problem !== undefined) return { problem };
      there.set(folder, identity(folder) ?? "");
    }
    // A folder the account is to make one in passes only when what a folder made there inherits is safe.
    for (const folder of chain) if (!there.has(folder)) parents.add(dirname(folder));
    const problem = windowsAclProblem([...there.keys()], mine, new Set(), outside, parents);
    if (problem !== undefined) return { problem };
  }
  const made = new Set<string>();
  // Whether a folder on the way wasn't as the first look found it: not there then, made by this run, or put in its place.
  let unexpected = false;
  for (const folder of chain) {
    let found = lstatSync(folder, { throwIfNoEntry: false });
    if (found === undefined) {
      // On Windows, a folder to be made in one whose inheritance the first look didn't read (one that was there then,
      // and is gone now) waits until that is read.
      if (windows && !parents.has(dirname(folder))) {
        const problem = windowsAclProblem([dirname(folder)], mine, new Set(), outside, new Set([dirname(folder)]));
        if (problem !== undefined) return { problem };
        parents.add(dirname(folder));
      }
      // On macOS, what a folder made here would inherit from the folder above counts before it is made.
      const inherits = process.platform === "darwin" ? macAccessListProblem(dirname(folder), "set CARGO_TARGET_DIR to a folder of your own for the account's builds", "folders") : undefined;
      if (inherits !== undefined) return { problem: inherits };
      try {
        mkdirSync(folder, { mode: 0o700 });
        made.add(folder);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") return { problem: `ACCOUNT TARGET: ${printedPath(folder)} can't be made: ${(error as Error).message}` };
      }
      found = lstatSync(folder, { throwIfNoEntry: false });
    }
    // On Windows, a folder that wasn't there at the first look, made by this run or by another since, is made private
    // (one of the account's own) and read, what a folder made in it inherits included, before anything is made in it
    // or changed through it.
    const changed = windows && (!there.has(folder) || made.has(folder) || identity(folder) !== there.get(folder));
    unexpected ||= changed;
    const problem = folderProblem(folder, found, mine(folder)) ?? (changed ? windowsAclProblem([folder], mine, made, outside, new Set([folder])) : undefined);
    if (problem !== undefined) return { problem };
  }
  // Then, when a folder wasn't as the first look found it, the whole chain is read again, so a folder that appeared or
  // was put in its place since, made by this run or not, is read too, and the account goes on only with every folder on
  // the way read at once.
  if (unexpected) {
    const problem = windowsAclProblem(chain, mine, new Set(), outside);
    if (problem !== undefined) return { problem };
  }
  return { made };
}

/**
 * Where `path` really is: its nearest folder that exists, where it really is (see realPath), and the rest of `path` as
 * written below it, so the folders the account looks at and makes are the real ones, and a link the person has on the way
 * to their home, as macOS's /var is, isn't taken for one put there.
 */
function physical(path: string): string {
  const rest: string[] = [];
  let at = resolve(path);
  while (lstatSync(at, { throwIfNoEntry: false }) === undefined && dirname(at) !== at) {
    rest.unshift(basename(at));
    at = dirname(at);
  }
  return join(realPath(at), ...rest);
}

/**
 * The tag Cargo writes in a target folder it makes, which `cargo clean` requires before it removes anything there
 * (https://bford.info/cachedir/): the account makes its folders itself, private, so it writes the tag in each.
 */
const cacheDirTag = "Signature: 8a477f597d28d172789f06886806bc55\n# This file is a cache directory tag created by cargo.\n# For information about cache directory tags see https://bford.info/cachedir/\n";

/**
 * Writes Cargo's cache directory tag, as a new file only, in each of the account's folders `folders` that has none;
 * why one can't be written, or one there isn't Cargo's, or nothing. A tag already there is read, never written over: it
 * must be a regular file that starts with the tag's signature, as Cargo checks before it cleans, or the account stops
 * and says to remove it, since cargo clean would refuse the folder and leave stale builds the account would read.
 */
function tagged(folders: readonly string[]): string | undefined {
  const signature = cacheDirTag.slice(0, cacheDirTag.indexOf("\n"));
  for (const folder of folders) {
    const tag = join(folder, "CACHEDIR.TAG");
    try {
      writeFileSync(tag, cacheDirTag, { flag: "wx", mode: 0o600 });
      continue;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") return `ACCOUNT TARGET: Cargo's cache directory tag can't be written in ${printedPath(folder)}, so cargo clean wouldn't clean there: ${(error as Error).message}`;
    }
    // The tag there, read only from the regular file its name holds itself: opened without following a link or waiting
    // on a pipe or device, then that same file by its name, looked at without following one (Windows has no O_NOFOLLOW),
    // and no more of it than the signature.
    let start = "";
    try {
      const descriptor = openSync(tag, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
      try {
        const opened = fstatSync(descriptor, { bigint: true });
        const named = lstatSync(tag, { bigint: true, throwIfNoEntry: false });
        if (opened.isFile() && named?.isFile() === true && named.dev === opened.dev && named.ino === opened.ino) {
          const bytes = Buffer.alloc(signature.length);
          start = bytes.subarray(0, readSync(descriptor, bytes, 0, bytes.length, 0)).toString("latin1");
        }
      } finally {
        closeSync(descriptor);
      }
    } catch {
      start = "";
    }
    if (start !== signature) return `ACCOUNT TARGET: ${printedPath(tag)} isn't Cargo's cache directory tag (a regular file that starts with "${signature}"), so cargo clean wouldn't clean ${printedPath(folder)}: remove it, so the account writes it again`;
  }
  return undefined;
}

/**
 * The targets one trust account has placed, each by its crate and the settings that place it, for that account alone:
 * its first look checks the whole way to the folder (see privateChain), which no other user can change once it passed,
 * so the rest of the same account builds and cleans there without asking the system again, as on Windows each look
 * starts PowerShell. Each trustAccount starts with none; outside one, every call looks again.
 */
const placements = new AsyncLocalStorage<Map<string, string>>();

/** Where each target the account placed was checked from: the account's own folder above it and the checkout. */
const placedFrom = new Map<string, { own: string; checkout: string }>();

/**
 * The account's folder `folder`, one of a placed target's folders (see accountFolders), after the whole way to it is
 * checked again, as its first look did (see privateChain), with Cargo's tag in it: each cleanup and removal there looks
 * again first, since the account's own builds run the checkout's build scripts, which run as the user. Throws with the
 * reason when it no longer passes, or when it isn't a folder the account placed, and nothing is cleaned.
 */
function checkedAgain(folder: string): string {
  const target = [...placedFrom.keys()].find(placed => accountFolders(placed).includes(folder));
  if (target === undefined) throw new Error(`ACCOUNT TARGET: ${printedPath(folder)} isn't a folder the account placed, so nothing is cleaned there`);
  const { own, checkout } = placedFrom.get(target)!;
  const placed = privateChain(accountFolders(target), own, checkout);
  if ("problem" in placed) throw new Error(placed.problem);
  const untagged = tagged(accountFolders(target));
  if (untagged !== undefined) throw new Error(untagged);
  return folder;
}

/** Where the account builds the crate at `crate` (see accountTargetPlace), looked up once a trust account. */
function placedTarget(crate: string, metadata: Pick<CargoMetadata, "workspace_root">): { target: string } | { problem: string } {
  const placed = placements.getStore();
  const key = JSON.stringify([resolve(crate), process.env.CARGO_TARGET_DIR ?? null, toolsHome()]);
  const known = placed?.get(key);
  if (known !== undefined) return { target: known };
  const found = accountTargetPlace(crate, metadata);
  if ("target" in found) placed?.set(key, found.target);
  return found;
}

function accountTargetPlace(crate: string, _metadata: Pick<CargoMetadata, "workspace_root">): { target: string } | { problem: string } {
  const project = projectRootOf(crate);
  const insideCheckout = (folder: string, what: string) => under(folder, [project, realPath(project)]) || under(realPath(folder), [realPath(project)])
    ? { problem: `ACCOUNT TARGET: ${what}, ${printedPath(folder)}, is inside the checkout ${printedPath(project)}, whose names the checkout controls: name a folder of your own outside it` }
    : undefined;
  // A relative CARGO_TARGET_DIR is taken from the crate, as cargo run there takes it, so the account's builds of the
  // crate and of its copies, which run in other folders, share one folder. It is held to the same rule: outside the
  // checkout, every folder on its way this user's or the system's and writable by no one else, and the account's own
  // folder in it private to this user.
  if (process.env.CARGO_TARGET_DIR) {
    const base = physical(resolve(crate, process.env.CARGO_TARGET_DIR));
    const inside = insideCheckout(base, "CARGO_TARGET_DIR");
    if (inside !== undefined) return inside;
    const checkout = createHash("sha256").update(project).digest("hex").slice(0, 16);
    const target = join(base, "pdd-kit-account", checkout);
    const placed = privateChain(accountFolders(target), dirname(target), project);
    if ("problem" in placed) return placed;
    const untagged = tagged(accountFolders(target));
    if (untagged !== undefined) return { problem: untagged };
    const outside = insideCheckout(base, "CARGO_TARGET_DIR");
    if (outside !== undefined) return outside;
    placedFrom.set(target, { own: dirname(target), checkout: project });
    return { target };
  }
  const state = physical(dirname(toolsHome()));
  const inside = insideCheckout(state, "pdd-kit's state folder (the folder above PDD_KIT_TOOLS_HOME)");
  if (inside !== undefined) return inside;
  const home = join(state, "verus", "targets");
  const target = join(home, createHash("sha256").update(realPath(project)).digest("hex"));
  const placed = privateChain(accountFolders(target), home, project);
  if ("problem" in placed) return placed;
  const untagged = tagged(accountFolders(target));
  if (untagged !== undefined) return { problem: untagged };
  placedFrom.set(target, { own: home, checkout: project });
  const marked = placed.made.has(home);
  // Only a folder of the account's targets that this run made is marked as pdd-kit's, so uninstall removes only that;
  // one that was there before stays unmarked, and uninstall keeps it.
  if (marked) {
    try {
      writeFileSync(join(home, accountTargetsMark.name), accountTargetsMark.text, { flag: "wx", mode: 0o600 });
    } catch (error) {
      return { problem: `ACCOUNT TARGET: ${printedPath(home)} can't be marked as pdd-kit's: ${(error as Error).message}` };
    }
  }
  return { target };
}

/** The name a Cargo target's crate has in paths, `web_frontend` for the target `web-frontend`. */
const crateNameOf = (target: string) => target.replace(/-/g, "_");

/**
 * Runs Verus with `--log vir` on one target of the crate at `crate`, whose crate is named `crateName`, and reads its log,
 * counting only that crate's own items, with where rustc places each trait impl (`--log impl-names`). `project` is the
 * project the crate belongs to (see projectRootOf).
 */
async function targetAccount(crate: string, packageName: string, crateName: string, flags: readonly string[], run: RunCommand, verusVersion: string, target: string, verusArgs: readonly string[] = [], project = projectRootOf(crate), metadata?: CargoMetadata): Promise<UnsettledAccount> {
  // Verus empties its log directory at the start of every invocation, so each crate target gets a run and a directory of its own.
  // Every `cargo clean -p` here runs with no time limit: it waits for cargo's lock on a target directory another build
  // holds, and one cut short leaves the crate fresh, so Verus wouldn't run and the account would fail for nothing.
  const logs = await mkdtemp(join(tmpdir(), "pdd-kit-verus-vir-"));
  try {
    await run(["cargo", "clean", "-p", packageName, "--target-dir", checkedAgain(target)], { cwd: crate });
    // Only the crates of the target's package, the root, get `--output-json`: each writes its JSON document on standard
    // output, whatever a crate of another package prints of its own.
    const command = ["cargo", "verus", "verify", "--target-dir", target, "--fwd-verus-args-to", "roots", "-p", packageName, ...flags, "--", ...verusArgs, "--output-json", "--log", "vir", "--log", "impl-names", "--log-dir", logs];
    // In the C locale, as the reader reads what the tools print.
    const result = await run(command, { cwd: crate, env: { LC_ALL: "C" } });
    const output = `${result.stdout}${result.stderr}`;
    const lines = [`$ ${command.map(printedPath).join(" ")}   (in ${printedPath(crate)})`, `exit ${result.exit_code ?? "none"}${result.timed_out ? ", timed out" : ""}`];
    // Its standard output is read into the ledger only for the account the caller keeps (see settled).
    // The atoms Verus's VIR printer stopped on (see renamedAccount): only from a run that exited 101, as cargo does when a
    // panic stops the compiler, with its standard error kept whole.
    const printerStops = result.exit_code === 101 && result.stderr_truncated !== true ? readPrinterStops(result.stderr) : [];
    const outcome = { exit: result.exit_code, output, stdout: result.stdout, truncated: result.stdout_truncated === true, subject: `${packageName} ${flags.join(" ")}`, printerStops };
    const text = await readFile(join(logs, "crate.vir"), "utf8").catch(() => undefined);
    if (text === undefined) return { ...outcome, lines: [...lines, "Verus wrote no VIR log, so nothing was read. Last output:", printedTail(lastChars(output, 1_500))], unreadable: "no log" };
    try {
      const log = readVirLog(text);
      const own = log.functions.filter(entry => !isVstdPath(entry.owningModule) && crateOf(entry.owningModule) === crateName);
      lines.push(`--- ${own.length} function(s) Verus checked or trusts in ${crateName} (a function marked #[verifier::external], or outside verus!, is not in the log; a verified crate it depends on is audited on its own)`);
      for (const fn of own) lines.push(`${printedPath(fn.span.file)}:${fn.span.line} ${fn.mode} ${friendlyName(fn.path)}`);
      const names = await readFile(join(logs, "crate.impl_names"), "utf8").then(names => readImplNames(names, log)).catch((error: unknown) => error instanceof VirLogError ? error : undefined);
      if (!(names instanceof Map)) lines.push(`Verus's impl names (--log impl-names) can't be read${names === undefined ? "" : `: ${names.message}`}, so no trait impl Verus ignores has a place for its TRUSTED comment`);
      const items = trustItems(log, { crate: crateName, ...names instanceof Map ? { implNames: names } : {} });
      lines.push(`--- ${items.length} trusted or assumed item(s)`, ...items.length ? describeTrustItems(items) : ["none"]);
      // The crate's own functions and datatypes, each with the file it is in, which tells a binary's from its library's of one name.
      const verified = new Set([...own.map(fn => `${fn.path} ${fn.span.file}`), ...log.datatypes.filter(entry => !isVstdPath(entry.owningModule) && crateOf(entry.owningModule) === crateName).map(entry => `${entry.path} ${entry.span.file}`)]);
      const resolutions = await checkResolutions(text, log, own, crate, project, crateName, packageName, flags, run, target, verusArgs, metadata);
      lines.push(...resolutions.lines);
      // The crate's own functions whose bodies Verus checked: no spec function, no assume_specification, no external_body,
      // and none holding an assumption, each where its declaration starts. One whose start the log doesn't place to the
      // column can't be told from another on its line, so it is none.
      const checked = own.filter(fn => fn.mode !== "Spec" && fn.proxy === undefined && fn.attributes.get("is_external_body") !== "true" && !fn.assumptions.length)
        .flatMap(fn => fn.span.column === undefined ? [] : [{ file: fn.span.file, line: fn.span.line, column: fn.span.column, name: lastRustSegment(friendlyName(fn.path)) }]);
      return { ...outcome, lines, items, ...names instanceof Map ? { implNames: names } : {}, ghost: ghostPaths(log), ghostTraits: ghostTraitPaths(log), verified, checked, vir: virFacts(log, crateName), problems: resolutions.problems };
    } catch (error) {
      const why = error instanceof VirLogError ? error.message : String(error);
      return { ...outcome, lines: [...lines, `The VIR log can't be read: ${why}. Its format is the pinned Verus release's (${verusVersion}); read crate.vir by hand with \`--log vir\`.`, printedTail(lastChars(result.stderr, 600))], unreadable: why };
    }
  } finally {
    await rm(logs, { recursive: true, force: true });
  }
}

/**
 * Verus's refusal of an opaque spec of a library type, an `external_type_specification` with `external_body`, in code
 * `--no-cheating` doesn't trust (rust_verify/src/rust_to_vir_adts.rs), which it makes before it checks any function.
 */
const opaqueSpecRefusal = "`external_type_specification` cannot be used with `external_body` in untrusted code";

/**
 * Whether an `assume(has_resolved(…))` the log reads as Verus's own resolution inference (`VirFunction.resolutions` of
 * `functions`, the target's own; `log` is the whole log, read from `text`) may be one the crate wrote, as lines to print
 * and problems that fail the account: a macro can write one with the same spans, and the log can't tell them apart.
 * Verus checks `--no-cheating` on each function before its resolution inference adds assumes of its own, so a run with
 * it reports every `assume` written in the crate, whatever wrote it, except in a function `#[verus::trusted]` lets
 * assume. So when there are any, the target runs again with `--no-cheating --no-verify`. It must get as far as writing
 * its log, which Verus writes only once every function passed that check, and report no more `assume`s than the log
 * shows as the crate's; and no `#[verus::trusted]` function may hold one that reads as Verus's. A run that stops only on
 * {@link opaqueSpecRefusal} is run again on a copy with each such spec, and the crate's own type one is of,
 * `#[verus::trusted]` (see markedSpecs), and that run counts only if its log is the crate's, the same in every form
 * spans and strings aside (see logDrift): it checked the crate that was verified, and the marks changed nothing else.
 */
async function checkResolutions(text: string, log: VirLog, functions: readonly VirFunction[], crate: string, project: string, crateName: string, packageName: string, flags: readonly string[], run: RunCommand, target: string, verusArgs: readonly string[], metadata?: CargoMetadata): Promise<{ lines: string[]; problems: string[] }> {
  const inferred = functions.filter(fn => fn.resolutions.length);
  if (!inferred.length) return { lines: [], problems: [] };
  const label = `${packageName} ${flags.join(" ")}`;
  const count = inferred.reduce((sum, fn) => sum + fn.resolutions.length, 0);
  const problems = inferred.filter(fn => fn.attributes.get("no_cheating_trusted") === "true").map(fn => `TRUSTED RESOLUTION ${label}: ${friendlyName(fn.path)} (${printedPath(fn.span.file)}:${fn.span.line}) is #[verus::trusted], which lets --no-cheating accept its assumes, and holds an assume(has_resolved(…)) at ${fn.resolutions.map(at => `${printedPath(at.file)}:${at.line}`).join(", ")} that reads as Verus's own resolution inference, which a macro can write alike: take #[verus::trusted] off it`);
  const shown = functions.filter(fn => fn.attributes.get("no_cheating_trusted") !== "true").reduce((sum, fn) => sum + fn.assumptions.length, 0);
  const lines: string[] = [];
  const noCheating = async (where: string, shownAs: string) => {
    const logs = await mkdtemp(join(tmpdir(), "pdd-kit-verus-no-cheating-"));
    try {
      await run(["cargo", "clean", "-p", packageName, "--target-dir", checkedAgain(target)], { cwd: where });
      const command = ["cargo", "verus", "verify", "--target-dir", target, "--fwd-verus-args-to", "roots", "-p", packageName, ...flags, "--", ...verusArgs, "--no-verify", "--no-cheating", "--log", "vir", "--log-dir", logs];
      const result = await run(command, { cwd: where });
      const output = `${result.stdout}${result.stderr}`;
      const written = await readFile(join(logs, "crate.vir"), "utf8").catch(() => undefined);
      const reported = output.split("`assume`/`admit` not allowed with `--no-cheating`").length - 1;
      const cut = cutShort(result);
      lines.push(`$ ${command.map(printedPath).join(" ")}   (${shownAs}): ${cut !== undefined ? cut : written === undefined ? `stopped before checking every function (exit ${result.exit_code ?? "none"})` : `${reported} assume or admit written in the crate, beside the ${count} assume(has_resolved(…)) the log reads as Verus's own resolution inference`}`);
      return { output, reported, log: written, cut };
    } finally {
      await rm(logs, { recursive: true, force: true });
    }
  };
  let pass = await noCheating(crate, `in ${printedPath(crate)}`);
  let unchecked: string | undefined;
  // A run counts only when it ran to its end: Verus writes its log before the diagnostics it defers, so a run stopped
  // after the log can have left refusals unprinted. And its log counts only when it reads whole and is the crate's.
  if (pass.cut !== undefined) unchecked = pass.cut;
  else if (pass.log !== undefined) {
    const drift = logDrift(text, pass.log);
    if (drift.length) unchecked = `its log isn't the crate's, so it may have been cut short or checked other code than Verus verified: ${drift.join("; ")}`;
  } else {
    const errors = [...pass.output.matchAll(/^error(?:\[[A-Z0-9]+\])?: (.*)$/gm)].map(match => match[1]!).filter(error => !/^could not compile /.test(error));
    const others = errors.filter(error => error !== opaqueSpecRefusal);
    if (!errors.length || others.length) unchecked = `it stopped before checking every function, on ${others.length ? others.map(error => JSON.stringify(error)).join(", ") : "no error it named"}`;
    else {
      const copy = await markedSpecs(crate, project, run, log, crateName, metadata);
      if ("problem" in copy) unchecked = `it stopped on ${JSON.stringify(opaqueSpecRefusal)}, and ${copy.problem}`;
      else {
        try {
          pass = await noCheating(copy.crate, "in a copy with each opaque external_type_specification #[verus::trusted]");
        } finally {
          await copy.copy.remove();
        }
        if (pass.cut !== undefined) unchecked = pass.cut;
        else if (pass.log === undefined) unchecked = "it stopped before checking every function even with each opaque external_type_specification #[verus::trusted]";
        else {
          const drift = logDrift(text, pass.log);
          if (drift.length) unchecked = `with each opaque external_type_specification #[verus::trusted], its log isn't the crate's, so it checked other code than Verus verified: ${drift.join("; ")}`;
        }
      }
    }
  }
  if (unchecked !== undefined) problems.push(`UNCHECKED RESOLUTION ${label}: the log shows ${count} assume(has_resolved(…)) that read as Verus's own resolution inference, and Verus with --no-cheating, which finds any written in the crate, didn't check them: ${unchecked}; so whether the crate wrote one is unknown: ${printedTail(lastChars(pass.output.trim(), 600))}`);
  else if (pass.reported > shown) problems.push(`WRITTEN RESOLUTION ${label}: Verus with --no-cheating, checked before its resolution inference adds assumes of its own, reports ${pass.reported} assume or admit written in the crate, and its log shows ${shown} as the crate's, so the crate wrote ${pass.reported - shown} of the assume(has_resolved(…)) the log reads as Verus's own (in ${inferred.map(fn => friendlyName(fn.path)).join(", ")}), as a macro can: each is an unproven assumption`);
  return { lines, problems };
}

/**
 * Why a cargo run didn't run to its end, or undefined when it did: it exited 0, or it exited with the compiler's closing
 * count of exactly the errors it printed (`could not compile … due to N previous errors`), so every diagnostic, the ones
 * Verus defers past its log among them, was printed, and the runner kept all of it. A run that couldn't start, was
 * stopped by a signal or a deadline, had its output cut by the runner, or exited otherwise, is cut short.
 */
export function cutShort(result: CommandResult): string | undefined {
  // The output's lines, split where `^` and `$` split it with the m flag; account-run-rules.ts reads each line, and decides.
  const lines = `${result.stdout}${result.stderr}`.split(/[\n\r\u2028\u2029]/);
  const closings = lines.map(closingCount).filter(count => count >= 0);
  const errorLines = lines.filter(isErrorLine).length;
  // The runner keeps only so much output: a count of refusals read from part of it says nothing.
  const truncated = result.stdout_truncated === true || result.stderr_truncated === true;
  const exitCode = result.exit_code ?? -1;
  // An exit status is a whole number; one that isn't, which no process gives, is read as no exit 0.
  if (!Number.isSafeInteger(exitCode)) return cutShort({ ...result, exit_code: -1 });
  switch (runCut(result.error === undefined, result.timed_out, result.exit_code === null, truncated, exitCode, closings, errorLines)) {
    case 0: return undefined;
    case 1: return `it couldn't be run: ${result.error}`;
    case 2: return "it was stopped at its deadline before it ran to its end";
    case 3: return "it was stopped by a signal before it ran to its end";
    case 4: return "the runner cut its output short, so the errors it printed can't all be counted";
    default: return `it exited ${result.exit_code} without the compiler's count of the errors it printed, so it may not have run to its end`;
  }
}

/**
 * A digest of a top-level form of a VIR log that two logs of the same code share: every string (a span, a file's name)
 * left out, and each closure type's number, rustc's DefIndex of the closure (`TypX::AnonymousClosure`'s last field),
 * which an attribute elsewhere in the crate shifts, replaced by its order of first appearance in the log so far
 * (`closures`, one map for the whole log), so one closure named in two forms stays one, and two stay two.
 */
function formDigest(form: VirNode, closures: Map<string, string>): string {
  const blank = (node: VirNode): VirNode => {
    if (node.t === "str") return { t: "str", s: "" };
    if (node.t !== "list") return node;
    const last = node.i.at(-1);
    const closure = node.i[0]?.t === "atom" && node.i[0].s === "Typ" && node.i[1]?.t === "atom" && node.i[1].s === "AnonymousClosure" && last?.t === "atom";
    return { t: "list", i: node.i.map((item, at) => {
      if (!closure || at !== node.i.length - 1 || item.t !== "atom") return blank(item);
      if (!closures.has(item.s)) closures.set(item.s, `closure${closures.size}`);
      return { t: "atom", s: closures.get(item.s)! };
    }) };
  };
  return createHash("sha256").update(printNode(blank(form))).digest("hex");
}

/** A function's Rust name, or a form's head, to name a form that differs. */
function formName(form: VirNode): string {
  const fn = form.t === "list" && form.i[2]?.t === "list" ? fieldsOf(form.i[2]).get("name") : undefined;
  const path = fn?.t === "list" && fn.i[1]?.t === "atom" && fn.i[1].s === ":path" ? pathText(fn.i[2]) : undefined;
  return path !== undefined ? `function ${friendlyName(path)}` : form.t === "list" ? printNode(form.i[form.i[0]?.t === "atom" && form.i[0].s === "@" && form.i[2]?.t === "list" ? 2 : 0]!).split(" ")[0]!.replace(/^\(/, "") : printNode(form);
}

/**
 * How the VIR log `retry` of the run with `--no-cheating` on a copy with marked specs differs from `original`, the log of
 * the crate as Verus verified it: each form of either, in order, must be the other's, by its {@link formDigest}. A form
 * that differs, a function, a datatype, a trait or an impl, means the marks changed what Verus compiled (a macro or a
 * build script that saw them, a function they made trusted), so that run's count says nothing of the crate. Each
 * difference is named by the function's Rust name, or the form's head. Each log is read one form at a time and only
 * its digests are kept, so two logs of a large crate fit in the heap.
 */
export function logDrift(original: string, retry: string): string[] {
  const forms = (text: string) => {
    const read: { digest: string; name: string }[] = [];
    const closures = new Map<string, string>();
    eachVirForm(text, form => read.push({ digest: formDigest(form, closures), name: formName(form) }));
    return read;
  };
  let before: ReturnType<typeof forms>;
  let after: ReturnType<typeof forms>;
  try {
    [before, after] = [forms(original), forms(retry)];
  } catch (error) {
    if (!(error instanceof VirLogError)) throw error;
    return [`a log can't be read: ${error.message}`];
  }
  // account-run-rules.ts compares the digests: -1 when the numbers of forms differ, then each place whose digest differs.
  return driftOf(before.map(form => form.digest), after.map(form => form.digest))
    .map(at => at === -1 ? `it holds ${after.length} forms, and the crate's ${before.length}` : `${before[at]!.name} differs`);
}

/**
 * Whether the struct, enum or union whose item starts at `at` in masked Rust `code` holds nothing an item could be nested
 * in, so trust given to it reaches nothing else (`no_cheating::effective_trust` walks an item's parents). An item can be
 * nested only in a block, so its definition holds no brace but its body's and an enum variant's fields' (a variant's
 * name and its brace directly in the enum's body, never in a parenthesis or a bracket), no `=` (a discriminant, a
 * generic default), macro call or `where`, and its generics no bound.
 */
function plainType(code: string, at: number): boolean {
  const head = /^(?:pub(?:\s*\([^)]*\))?\s+)?(struct|enum|union)\s+[A-Za-z_][A-Za-z0-9_]*/.exec(code.slice(at, at + 400));
  if (head === null) return false;
  let end = at + head[0].length;
  while (end < code.length && !"{(;".includes(code[end]!)) end++;
  const generics = code.slice(at + head[0].length, end);
  if (code[end] === "(") end = closingBracket(code, end);
  while (end < code.length && !"{;".includes(code[end]!)) end++;
  const body = code[end] === "{" ? end : -1;
  end = body >= 0 ? closingBracket(code, end) : end + 1;
  if (/[=!:{}]/.test(generics) || /[=!]|\bwhere\b/.test(code.slice(at, end))) return false;
  const open: string[] = [];
  for (let index = at; index < end; index++) {
    const char = code[index]!;
    if (char === "{") {
      const variant = head[1] === "enum" && open.length === 1 && open[0] === "{" && /[A-Za-z0-9_]\s*$/.test(code.slice(body, index));
      if (index !== body && !variant) return false;
      open.push(char);
    } else if (char === "(" || char === "[") open.push(char);
    else if (char === "}" || char === ")" || char === "]") open.pop();
  }
  return true;
}

/** rustc's own derives, by their last segment, which write what they write whatever else the item carries. */
const builtinDerives = new Set(["Clone", "Copy", "Debug", "Default", "Eq", "Hash", "Ord", "PartialEq", "PartialOrd"]);

function itemAttributes(code: string, at: number) {
  const found: ReturnType<typeof attributes>[number][] = [];
  let cursor = at;
  for (const attribute of attributes(code).filter(entry => entry.end <= at).reverse()) {
    if (code.slice(attribute.end, cursor).trim() !== "") break;
    cursor = attribute.start;
    found.push(attribute);
  }
  return found;
}

/**
 * Whether the outer attributes of the item at `at` in masked Rust `code` are all ones no macro reads: Verus's own
 * (`verifier::…`), doc comments, lints, `cfg`, `repr`, `non_exhaustive`, `must_use`, and `derive` of rustc's own derives
 * only. A derive or an attribute macro sees every attribute of its item, a mark among them, and can write other code
 * when it does.
 */
function inertAttributes(code: string, at: number): boolean {
  for (const attribute of itemAttributes(code, at)) {
    const inner = attribute.inner.trim();
    const derive = /^derive\s*\(([^]*)\)$/.exec(inner);
    if (derive) {
      if (!derive[1]!.split(",").map(entry => entry.replace(/\s+/g, "").replace(/^::/, "")).filter(Boolean).every(path => {
        const segments = path.split("::");
        return (segments.length === 1 || segments[0] === "core" || segments[0] === "std") && builtinDerives.has(segments.at(-1)!);
      })) return false;
    } else if (!/^(?:verifier\s*(?:::|\()|doc\b|allow\b|warn\b|deny\b|forbid\b|expect\b|cfg\s*\(|repr\s*\(|non_exhaustive$|must_use\b)/.test(inner)) return false;
  }
  return true;
}

/**
 * A copy of the crate at `crate`'s build (see copyBuild), in which each opaque spec of a library type, an item marked
 * `external_type_specification` in a package of the build, is `#[verus::trusted]`, so the run with `--no-cheating` gets
 * past {@link opaqueSpecRefusal}; with the crate's own folder in the copy. Trust reaches every item nested in the one it
 * marks, so a spec is marked only when it is one plain `struct S(Type);` with no block, array, macro call or `where` in
 * it, outside any `macro_rules!` body. Trusted code may name only trusted items of the crate, so where a spec is of a
 * type of the crate `crateName` (its path in `log`, Verus's own reading of the spec), that one type is marked too, found
 * by its module and name in the crate's own sources (`src/a/b.rs` or `src/a/b/mod.rs` is the module `a::b`) and held to
 * {@link plainType}; a type it names in turn isn't. A macro that read a mark could write other code, so a marked item
 * carries no attribute but inert ones (see inertAttributes). A spec or a type that can't be marked so is the problem.
 */
async function markedSpecs(crate: string, project: string, run: RunCommand, log: VirLog, crateName: string, metadata?: CargoMetadata): Promise<{ copy: BuildCopy; crate: string } | { problem: string }> {
  let graph = metadata;
  if (graph === undefined) {
    const found = await cargoMetadata(crate, run, true);
    if (found.error !== undefined) return { problem: `which folders the build needs is unknown: ${found.error}` };
    graph = found.metadata;
  }
  const build = buildFolders(crate, graph, project);
  const marks = new Map<string, { source: Source; at: Set<number> }>();
  const mark = (source: Source, at: number) => {
    if (!marks.has(source.path)) marks.set(source.path, { source, at: new Set() });
    marks.get(source.path)!.at.add(at);
  };
  const where = (path: string, code: string, at: number) => `${printedPath(relative(build.base, realPath(path)).split(sep).join("/"))}:${lineOf(code, at)}`;
  for (const folder of build.packages) {
    for (const path of await rustSources(folder)) {
      const source = await readSource(path);
      const bodies = macroDefinitions(source.code);
      for (const spec of attributes(source.code).filter(attribute => /\bexternal_type_specification\b/.test(attribute.inner))) {
        const at = pastAttributes(source.code, spec.end);
        const opaque = itemAttributes(source.code, at).some(attribute => /^\s*(?:verifier|verus)\s*(?:::|\()/.test(attribute.inner) && /\bexternal_body\b/.test(attribute.inner));
        if (!opaque) continue;
        const item = /^(?:pub(?:\s*\([^)]*\))?\s+)?struct\s+[A-Za-z_][A-Za-z0-9_]*\s*(?:<[^;{}[\]!]*>)?\s*\([^;{}[\]!]*\)\s*;/.exec(source.code.slice(at, at + 2000));
        if (item === null || /\bwhere\b/.test(item[0]) || bodies.some(body => body.start <= spec.start && spec.start < body.end)) return { problem: `the external_type_specification at ${where(path, source.code, spec.start)} isn't one plain struct S(Type); with no block, array, macro call or where in it, outside any macro_rules! body, so trust given to it could reach an item nested in it` };
        if (!inertAttributes(source.code, at)) return { problem: `the external_type_specification at ${where(path, source.code, spec.start)} carries a derive or an attribute macro, which would see the #[verus::trusted] it is marked with and could write other code for it` };
        mark(source, at);
      }
    }
  }
  const own = log.datatypes.filter(entry => entry.proxy && !entry.transparent && entry.path.split("::")[0] === crateName).map(entry => friendlyName(entry.path).split("::").slice(1));
  if (own.length) {
    const sources = await Promise.all((await rustSources(join(crate, "src"))).map(readSource));
    for (const named of own) {
      const found: { source: Source; at: number }[] = [];
      for (const source of sources) {
        const file = relative(join(crate, "src"), source.path).replace(/\.rs$/, "").split(sep);
        const fileModules = file.length === 1 && ["lib", "main"].includes(file[0]!) ? [] : file.at(-1) === "mod" ? file.slice(0, -1) : file;
        const bodies = macroDefinitions(source.code);
        const heads = itemHeads(source.code).filter(at => !bodies.some(body => body.start <= at && at < body.end) && new RegExp(`^(?:pub(?:\\s*\\([^)]*\\))?\\s+)?(?:struct|enum|union)\\s+${named.at(-1)}\\b`).test(source.code.slice(at, at + 400)));
        const places = placesOf(source.code, heads);
        for (const at of heads) if (places.get(at)!.direct && [...fileModules, ...places.get(at)!.modules].join("::") === named.slice(0, -1).join("::")) found.push({ source, at });
      }
      if (found.length !== 1) return { problem: `the crate's type ${crateName}::${named.join("::")}, which an external_type_specification is of, is defined ${found.length ? `${found.length} times` : "nowhere"} its sources show directly in a module, so it can't be marked #[verus::trusted] for the spec to name it` };
      const [{ source, at }] = found as [{ source: Source; at: number }];
      if (!plainType(source.code, at)) return { problem: `the crate's type ${crateName}::${named.join("::")} at ${where(source.path, source.code, at)}, which an external_type_specification is of, holds a block, a =, a macro call, a where or a generic bound, where an item could be nested, so trust given to it could reach that item` };
      if (!inertAttributes(source.code, at)) return { problem: `the crate's type ${crateName}::${named.join("::")} at ${where(source.path, source.code, at)}, which an external_type_specification is of, carries a derive or an attribute macro other than rustc's own derives, which would see the #[verus::trusted] it is marked with and could write other code for it` };
      mark(source, at);
    }
  }
  const copy = await copyBuild(build);
  for (const { source, at } of marks.values()) {
    let text = source.text;
    for (const position of [...at].sort((a, b) => b - a)) text = `${text.slice(0, position)}#[verus::trusted] ${text.slice(position)}`;
    await writeFile(copy.at(source.path), text);
  }
  return { copy, crate: copy.at(crate) };
}

/**
 * `path` with every link in it followed and each name as the file system stores it (see realPathAsStored), or `path`
 * itself when it can't be: so the folders the trust boundary compares are the same whichever spelling names them.
 */
function realPath(path: string): string {
  try {
    return realPathAsStored(path);
  } catch {
    return resolve(path);
  }
}

/**
 * What a copy of the crate at `crate` must hold to build as the crate does: its project (see projectRootOf), its
 * workspace, and each package of its build that is a folder rather than a registry's or a repository's (its path
 * dependencies), as `metadata`, cargo's metadata of its build graph, lists them (`packages`, the crate's own among them);
 * `folders`, those with none inside another; and `base`, the folder they all sit in, whose layout a copy keeps. Each is
 * named with every link followed, as cargo names them.
 */
type BuildFolders = { base: string; folders: string[]; packages: string[] };

function buildFolders(crate: string, metadata: CargoMetadata, project = projectRootOf(crate)): BuildFolders {
  const packages = [...new Set([realPath(crate), ...metadata.packages.flatMap(entry => entry.source == null && entry.manifest_path !== undefined ? [realPath(dirname(entry.manifest_path))] : [])])];
  const all = [...new Set([realPath(project), ...metadata.workspace_root === undefined ? [] : [realPath(metadata.workspace_root)], ...packages])].sort((a, b) => a.length - b.length);
  const folders = all.filter((folder, index) => !all.slice(0, index).some(outer => folder === outer || folder.startsWith(`${outer}${sep}`)));
  const split = folders.map(folder => folder.split(sep));
  const common = split[0]!.slice(0, split.reduce((length, folder) => {
    let at = 0;
    while (at < length && folder[at] === split[0]![at]) at++;
    return at;
  }, split[0]!.length));
  return { base: common.join(sep) || sep, folders, packages };
}

/**
 * A copy of a build's folders (see copyBuild). `at(path)` is the one way to a place in it: where `path`, a file or a
 * folder under the build's `base`, is in the copy, named with its links followed, as cargo names it, wherever it was
 * opened from (a linked folder, a temporary folder under one); a path outside `base` fails. `original(text)` names the
 * copy's paths in `text` as the build's own, and `remove()` deletes the copy.
 */
type BuildCopy = { at: (path: string) => string; original: (text: string) => string; remove: () => Promise<void> };

/** A copy of `build`'s folders in a new temporary folder, each at its place under `base`, build output and version control left out. */
async function copyBuild(build: BuildFolders): Promise<BuildCopy> {
  const root = realPath(await mkdtemp(join(tmpdir(), "pdd-kit-verus-copy-")));
  const at = (path: string) => {
    const place = relative(build.base, realPath(path));
    if (place === ".." || place.startsWith(`..${sep}`) || isAbsolute(place)) throw new Error(`${printedPath(path)} isn't under ${printedPath(build.base)}, the folder a copy of the build is of`);
    return join(root, place);
  };
  const copy: BuildCopy = { at, original: text => text.split(root).join(build.base), remove: () => rm(root, { recursive: true, force: true }) };
  try {
    for (const folder of build.folders) await cp(folder, at(folder), { recursive: true, filter: source => !/(^|[\\/])(target|\.git|node_modules|\.lake)$/.test(source) });
  } catch (error) {
    await copy.remove();
    throw error;
  }
  return copy;
}

/** Every .rs file under `dir`, skipping build output and version control. */
async function rustSources(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    if ([".git", "target", "node_modules", ".lake"].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await rustSources(path));
    else if (entry.name.endsWith(".rs")) found.push(path);
  }
  return found;
}

/**
 * The account the caller keeps, with its run's standard output read into the ledger: Verus's JSON documents of the
 * package's crates, read whole, each line that can't be read unread; output the runner cut short incomplete, and none of
 * it read as a document. The errors Verus counted are in the plain lines of the crates of other packages and in the
 * documents of the package's.
 */
function settled(ledger: TrustLedger, { stdout, truncated, subject, printerStops: _, ...account }: UnsettledAccount): TargetAccount {
  const lines = [...account.lines];
  const documents = ledger.records(readVerusDocuments(stdout), `${subject}'s output`, lines);
  if (truncated) {
    lines.push(ledger.incomplete(`INCOMPLETE ${subject}: the runner cut its standard output short, so Verus's results for it can't be read whole`));
    documents.length = 0;
  }
  const counted = [verificationErrors(account.output), ...documents.map(document => document.errors)].filter((count): count is number => count !== undefined);
  return { ...account, lines, documents, ...counted.length ? { errors: counted.reduce((sum, count) => sum + count, 0) } : {} };
}

/**
 * The same target's account from a copy of the project in which every non-ASCII identifier has an ASCII stand-in, since
 * Verus's VIR logger panics on such an identifier; every printed line names the source's own identifiers again. The copy
 * is of the crate's build (see buildFolders), so `#[path]` modules and path dependencies come along. Only a first run
 * the printer stopped on an atom that holds one of those identifiers (its `printerStops`, see readPrinterStops) is set
 * aside for it: any other failure stays the account's, and this gives back undefined.
 */
async function renamedAccount(crate: string, packageName: string, crateName: string, flags: readonly string[], run: RunCommand, verusVersion: string, metadata: CargoMetadata, printerStops: readonly string[]): Promise<UnsettledAccount | undefined> {
  const build = buildFolders(crate, metadata);
  const sources = (await Promise.all(build.folders.map(rustSources))).flat();
  const texts = await Promise.all(sources.map(path => readFile(path, "utf8")));
  const standIns = asciiStandIns(texts);
  // The identifier the printer stopped on, whole, compared as rustc spells it, in NFC, whatever spelling the source uses
  // (the copy renames the source's own): never one that is only part of a longer name in the atom.
  const names = (atom: string, name: string) => new RegExp(`(?<!\\p{ID_Continue})${name.normalize("NFC").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{ID_Continue})`, "u").test(atom.normalize("NFC"));
  if (!printerStops.some(atom => [...standIns.keys()].some(name => names(atom, name)))) return undefined;
  const copy = await copyBuild(build);
  try {
    for (const [index, path] of sources.entries()) await writeFile(copy.at(path), toStandIns(texts[index]!, standIns));
    // One target directory for every renamed copy of this crate, so what the tool prints names no temporary folder.
    const account = await targetAccount(copy.at(crate), packageName, crateName, flags, run, verusVersion, `${accountTarget(crate, metadata)}-ascii`, [], copy.at(projectRootOf(crate)));
    const back = <Text extends string>(text: Text): Text => fromStandIns(copy.original(text), standIns) as Text;
    return {
      exit: account.exit, output: account.output, stdout: back(account.stdout), truncated: account.truncated, subject: account.subject, printerStops: account.printerStops.map(back),
      lines: [`Verus's VIR log could not be read for ${packageName}, and its sources have ${standIns.size} non-ASCII identifier(s) (${[...standIns.keys()].join(", ")}), which this Verus's --log vir didn't get past. Read instead from a copy in which each has an ASCII stand-in; every name below is mapped back:`, ...account.lines.map(back)],
      ...account.items === undefined ? {} : { items: account.items.map(item => ({ ...item, path: back(item.path), file: back(item.file), detail: back(item.detail) })) },
      ...account.ghost === undefined ? {} : { ghost: new Set([...account.ghost].map(back)) },
      ...account.ghostTraits === undefined ? {} : { ghostTraits: new Set([...account.ghostTraits].map(back)) },
      ...account.verified === undefined ? {} : { verified: new Set([...account.verified].map(back)) },
      ...account.checked === undefined ? {} : { checked: account.checked.map(fn => ({ ...fn, file: back(fn.file), name: back(fn.name) })) },
      ...account.vir === undefined ? {} : { vir: { traits: new Set([...account.vir.traits].map(back)), types: new Set([...account.vir.types].map(back)), methods: account.vir.methods.map(method => ({ ...method, file: back(method.file), impl: back(method.impl), trait: back(method.trait), ...method.self === undefined ? {} : { self: back(method.self) } })) } },
      ...account.problems === undefined ? {} : { problems: account.problems.map(back) },
      ...account.unreadable === undefined ? {} : { unreadable: account.unreadable },
    };
  } finally {
    await copy.remove();
  }
}

/** The crate's one spec module: `#[cfg(verus_only)] mod verus_specs;` at its root, src/verus_specs.rs or src/verus_specs/mod.rs. */
export const specModuleName = "verus_specs";

/**
 * The spec module's files, from the crate's folder: src/verus_specs.rs, and every file under src/verus_specs/ (its
 * mod.rs and the submodules it declares). A path that ends in `/` is the folder; a plan's gate and the account read it
 * alike.
 */
export const specModulePaths = [`src/${specModuleName}.rs`, `src/${specModuleName}/`];

/** `files` from the crate's folder as absolute paths, a folder kept as one that ends in the separator. */
const absoluteFiles = (crate: string, files: readonly string[]) => new Set(files.map(file => /[\\/]$/.test(file) ? `${resolve(crate, file)}${sep}` : resolve(crate, file)));

/** The ids of the specs of code outside `verus!`, which belong in the crate's spec module. */
const outsideSpecs = new Set(["assume_specification", "external_type_specification", "external_trait_specification"]);


/** Whether a package is one Verus verifies: `verify = true` under `[package.metadata.verus]`, or nothing known of it. */
const verifies = (entry: CargoPackage) => entry.metadata === undefined || entry.metadata?.verus?.verify === true;

/** The project the crate at `dir` belongs to: the nearest folder at or above it with a `.git`, or `dir` itself. */
function projectRootOf(dir: string): string {
  for (let at = resolve(dir); ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return resolve(dir);
  }
}

/** The last line a verification run prints with its counts, read as the number of errors, or undefined when it printed none. */
const verificationErrors = (output: string) => {
  const counts = [...output.matchAll(/verification results:: (\d+) verified, (\d+) errors?/g)];
  return counts.length ? counts.reduce((sum, match) => sum + Number(match[2]), 0) : undefined;
};

/** Whether a command printed an expansion at all: an empty one, as when cargo finds the crate fresh, is nothing to check, never a clean result. */
const expansionPrinted = (output: string) => /^#!\[feature\(prelude_import\)\]/m.test(output);

/**
 * The flags that make rustc print its expansion followed by its record of each macro expansion: the macro that ran, by
 * its definition, where the code invoked it, and the syntax context of each name it wrote (see derives.ts).
 */
const expansionRecord = ["-Zunpretty=expanded,hygiene", "-Zverbose-internals"] as const;

/**
 * The expansion of one target of the crate at `where` as a plain build compiles it, after `cargo clean -p`, in a target
 * directory of its own beside the account's (named for `crate`, the crate `where` is a copy of, if it is one), with the
 * Rust Verus runs on, whatever the crate's own build uses (see toolchainNote). `print` are the flags that say what
 * rustc prints: the expansion, or with {@link expansionRecord} the expansion and rustc's record of it.
 */
async function plainExpansion(where: string, packageName: string, flags: readonly string[], run: RunCommand, metadata: CargoMetadata, crate = where, print: readonly string[] = ["-Zunpretty=expanded"]): Promise<CommandResult> {
  const target = `${accountTarget(crate, metadata)}-plain`;
  const verus = await verusToolchain(run, where);
  const env = { RUSTC_BOOTSTRAP: "1", ..."toolchain" in verus ? { RUSTUP_TOOLCHAIN: verus.toolchain } : {} };
  await run(["cargo", "clean", "-p", packageName, "--target-dir", checkedAgain(target)], { cwd: where, env });
  return run(["cargo", "rustc", "-q", "-p", packageName, ...flags, "--target-dir", target, "--", ...print], { cwd: where, env });
}

/** The Rust toolchain the Verus on PATH runs on, as `verus --version` names it (`1.100.0-x86_64-unknown-linux-gnu`), or why it names none. */
async function verusToolchain(run: RunCommand, cwd: string): Promise<{ toolchain: string } | { error: string }> {
  const version = await run(["verus", "--version"], { cwd, timeoutMs: quickTimeoutMs });
  const toolchain = /^\s*Toolchain:\s*(\S+)/m.exec(`${version.stdout}${version.stderr}`)?.[1];
  return toolchain === undefined ? { error: `\`verus --version\` names no toolchain: ${printedTail(lastChars(`${version.stdout}${version.stderr}`.trim(), 300))}` } : { toolchain };
}

/**
 * A note when the crate's own build compiles with another rustc than the one Verus checked the proofs with (its
 * rust-toolchain.toml, or the machine's default toolchain): the compiler is part of what the proofs trust, and the
 * binary that ships is that other compiler's. The expansions are compared with Verus's own Rust either way (see
 * plainExpansion), since what they check is what Verus's cfgs erase, not what two compilers write.
 */
async function toolchainNote(crate: string, run: RunCommand): Promise<string | undefined> {
  const verus = await verusToolchain(run, crate);
  if ("error" in verus) return undefined;
  const rustc = async (env?: Readonly<Record<string, string>>) => {
    const out = (await run(["rustc", "-vV"], { cwd: crate, timeoutMs: quickTimeoutMs, ...env === undefined ? {} : { env } })).stdout;
    const release = /^release:\s*(\S+)/m.exec(out)?.[1];
    return release === undefined ? undefined : { release, build: `${release} ${/^commit-hash:\s*(\S+)/m.exec(out)?.[1] ?? ""}` };
  };
  const [own, checked] = [await rustc(), await rustc({ RUSTUP_TOOLCHAIN: verus.toolchain })];
  if (own === undefined || checked === undefined || own.build === checked.build) return undefined;
  return `note: the shipped binary is built by rustc ${own.release} while proofs were checked with ${checked.release}; pin ${checked.release} in rust-toolchain.toml to make them the same`;
}

/**
 * The crate's expansions, a plain build's and Verus's own (see expand.ts), compared item by item. Each runs after
 * `cargo clean -p`, since cargo would otherwise find the crate fresh and print nothing; the plain ones in a target
 * directory of their own, so the verifier's build is left as it was. The crate as it ships must expand, so an attribute
 * the build alone applies that doesn't exist fails here. When the crate has build-only attributes its TRUSTED comments
 * name (`buildOnly`, see justify.ts), the plain expansion compared is of a copy of the project with just those attributes
 * removed: it must still hold exactly the verifier's items, so those attributes, which the account lists as trust, are
 * the only difference between what ships and what was verified. Verus's first pass, which still marks every ghost
 * function, names the ones its erased pass leaves as unmarked stubs. For a binary of a package that also has a library
 * (`besideLibrary`), only the binary is compiled again (see forgetBinary).
 */
async function compareExpansions(crate: string, packageName: string, flags: readonly string[], run: RunCommand, metadata: CargoMetadata, buildOnly: ReturnType<typeof listedBuildOnlyAttributes> = [], scope?: GhostScope & { root?: string; traits?: ReadonlySet<RustName> }, besideLibrary = false, buildOnlyModules = new Map<string, number>()): Promise<{ lines: string[]; problems: string[] }> {
  const expand = (where: string) => plainExpansion(where, packageName, flags, run, metadata, crate);
  const failed = (why: string) => ({ lines: [`$ cargo rustc -p ${packageName} ${flags.join(" ")} -- -Zunpretty=expanded   (failed)`], problems: [`UNEXPANDED ${packageName} ${flags.join(" ")}: so whether the verifier compiles what the build does is unknown; ${why}`] });
  const shipped = await expand(crate);
  if (shipped.exit_code === 0 && !expansionPrinted(shipped.stdout)) return failed("the plain build printed no expansion, so there is nothing to compare: cargo may have found the crate fresh");
  if (shipped.exit_code !== 0) return failed(`the crate as it ships doesn't expand, so it doesn't build (an attribute the build alone applies that doesn't exist fails here too): ${printedTail(lastChars(shipped.stderr.trim(), 600))}`);
  const build = buildOnly.length ? buildFolders(crate, metadata) : undefined;
  const copy = build === undefined ? undefined : await copyBuild(build);
  try {
    let plain = shipped;
    if (copy !== undefined && build !== undefined) {
      for (const source of new Set(buildOnly.map(found => found.source))) {
        let text = source.text;
        for (const found of buildOnly.filter(entry => entry.source === source).sort((a, b) => b.start - a.start)) text = `${text.slice(0, found.start)}${text.slice(found.start, found.end).replace(/[^\n]/g, " ")}${text.slice(found.end)}`;
        await writeFile(copy.at(source.path), text);
      }
      plain = await expand(copy.at(crate));
      if (plain.exit_code === 0 && !expansionPrinted(plain.stdout)) return failed("the plain build of a copy without the build-only attributes printed no expansion, so there is nothing to compare");
      if (plain.exit_code !== 0) return failed(`the expansion of a copy without the build-only attributes failed: ${printedTail(lastChars(plain.stderr.trim(), 600))}`);
    }
    if (!besideLibrary) await run(["cargo", "clean", "-p", packageName, "--target-dir", checkedAgain(accountTarget(crate, metadata))], { cwd: crate });
    else {
      // The library is built as it is verified, and only the binary is compiled again.
      await run(["cargo", "verus", "verify", "--target-dir", accountTarget(crate, metadata), "--fwd-verus-args-to", "roots", "-p", packageName, "--lib"], { cwd: crate });
      const forgot = await forgetBinary(checkedAgain(accountTarget(crate, metadata)), packageName, flags[1]!);
      if (forgot !== undefined) return failed(forgot);
    }
    const verifier = await run(["cargo", "verus", "verify", "--target-dir", accountTarget(crate, metadata), "--fwd-verus-args-to", "roots", "-p", packageName, ...flags, "--", "-Zunpretty=expanded"], { cwd: crate });
    const removed = buildOnly.map(found => `#[${found.attribute}] on ${found.item}`).join(", ");
    const command = `cargo rustc -p ${packageName} ${flags.join(" ")} -- -Zunpretty=expanded${copy === undefined ? "" : `, as it ships and on a copy without the build-only attributes the TRUSTED comments name (${removed})`}, and cargo verus verify -p ${packageName} ${flags.join(" ")} -- -Zunpretty=expanded`;
    const erased = erasedPass(verifier.stdout);
    const first = firstPass(verifier.stdout);
    if (erased === undefined || first === undefined) {
      const problem = `UNEXPANDED ${packageName} ${flags.join(" ")}: so whether the verifier compiles what the build does is unknown; Verus printed no ${erased === undefined ? "expansion with the ghost code erased" : "first pass before it"}: ${printedTail(lastChars(`${verifier.stdout.slice(-300)}${verifier.stderr}`.trim(), 600))}`;
      return { lines: [`$ ${command}   (failed)`], problems: [problem] };
    }
    const plainItems = expandedItems(plain.stdout);
    const verifierItems = expandedItems(erased, undefined, undefined, undefined, { ghostNames: ghostNames(expandedItems(first)) });
    // The full paths of the ghost items verifier-only uses import, which a first comparison collects, and which of them
    // a plain build finds something at too, which no such use may import.
    let ghostScope: GhostScope | undefined;
    const imports: string[] = [];
    if (scope !== undefined) {
      const imported = new Set<RustName>();
      const externs = new Set<string>();
      expansionDifferences(plainItems, verifierItems, packageName, true, { ...scope, imported, externs }, scope.crate, { modules: buildOnlyModules, uses: [] });
      const traits = scope.traits ?? new Set<RustName>();
      // A ghost trait of another crate, which the build keeps, is asked about less strictly only when `::<its crate>`
      // binds the crate Verus's log names so.
      for (const path of imported) if (traits.has(path) && path.split("::")[0] !== scope.crate) externs.add(path.split("::")[0]!);
      let trusted = new Set<string>();
      if (imported.size || externs.size) {
        const bound = await trustedExterns(packageName, flags, run, metadata, plainItems, externs, scope.edition);
        trusted = bound.trusted;
        imports.push(...bound.lines);
      }
      const found = imported.size ? await resolvingInBuild(crate, packageName, flags, run, metadata, scope.root, scope.crate, [...imported], traits, trusted) : { resolving: new Set<RustName>(), lines: [] };
      imports.push(...found.lines);
      ghostScope = { ...scope, resolving: found.resolving, externs, trusted };
    }
    const differences = expansionDifferences(plainItems, verifierItems, packageName, true, ghostScope, scope?.crate, { modules: buildOnlyModules, uses: [] });
    return { lines: [`$ ${command}: ${differences.length ? `${differences.length} difference(s)` : `the same items, ghost code, the spec module and its uses aside${copy === undefined ? "" : ", so those attributes are the only difference"}`}`, ...imports], problems: differences };
  } finally {
    if (copy !== undefined) await copy.remove();
  }
}

/** A place rustc's JSON diagnostics name, with the macro call it is in the expansion of. */
type Span = { file_name: string; line_start: number; is_primary: boolean; expansion?: { span: Span } | null };
/** A diagnostic rustc's JSON gives, with its places and its notes'. */
type Diagnostic = { spans?: Span[]; children?: Diagnostic[] };

/**
 * Which of `paths`, the full paths of ghost items verifier-only uses import (`<crate>::…` for the crate's own, another
 * crate's otherwise), a plain build of the crate finds something else at, in any namespace: rustc's own name resolution,
 * under `cargo check` of a copy of the project whose crate root, `root`, ends with a module of probes, each on a line of
 * its own and with no attribute, which a `#![forbid]` would refuse.
 *
 * A spec or proof function is erased from a plain build, so at such a path the build must find nothing at all
 * (`use <path> as _;` fails, E0432). A trait of `traits`, whose every method is a spec or proof function, stays in the
 * build with no method, in the type namespace, which holds one item a path, so at its path the build must find nothing in
 * the value namespace (`let _ = <path>;` fails, E0423 or E0425) and nothing in the macro namespace (`<path>!{}` fails,
 * E0433). A probe finds nothing only when every error about it is one of those, at the probe's own line and in no macro's
 * expansion: an error inside what a macro expanded to means the macro is there. Any other error, a private item's E0603
 * among them, means the build finds something. rustc names a file from the folder of the crate's workspace
 * (`workspaceRoot`), when that is known.
 *
 * A path of the crate's own is asked as `crate::…` and as another crate's of the same name. When `::<crate>` names a
 * crate (a binary's library of the same name), a trait of `traits` at such a path may be either crate's, so the path
 * must hold nothing at all in either. So must another crate's trait unless the crate's name is one of `trusted`, which
 * bind exactly the crate Verus's log names so (see trustedExterns): the item the build has at the path is then the trait
 * itself. When the check fails elsewhere, every path counts as one the build finds something else at.
 */
async function resolvingInBuild(crate: string, packageName: string, flags: readonly string[], run: RunCommand, metadata: CargoMetadata, root: string | undefined, crateName: string, paths: readonly RustName[], traits: ReadonlySet<RustName>, trusted: ReadonlySet<string>): Promise<{ resolving: Set<RustName>; lines: string[] }> {
  const all = { resolving: new Set(paths) };
  if (root === undefined) return { ...all, lines: [`The crate root of ${packageName} ${flags.join(" ")} isn't known, so whether a plain build finds something at ${paths.join(", ")}, which verifier-only uses import, wasn't checked`] };
  const build = buildFolders(crate, metadata);
  const copy = await copyBuild(build);
  try {
    const rootCopy = copy.at(root);
    const where = copy.at(crate);
    const text = await readFile(rootCopy, "utf8");
    const before = text.endsWith("\n") ? text : `${text}\n`;
    type Kind = "any" | "value" | "macro";
    const probes: { path?: string; own?: boolean; relaxed?: boolean; kind: Kind; line: string }[] = [{ kind: "any", line: `use ::${crateName} as _;` }];
    const asked = (form: string, kind: Kind) => kind === "any" ? `use ${form} as _;` : kind === "value" ? `const _: () = { let _ = ${form}; };` : `${form}!{}`;
    for (const path of paths) {
      const [first, ...rest] = path.split("::");
      const own = first === crateName && rest.length > 0;
      const relaxed = traits.has(path) && (own || trusted.has(first!));
      const forms = [...own ? [`crate::${rest.join("::")}`] : [], `::${path}`];
      const kinds: Kind[] = !relaxed ? ["any"] : own ? ["value", "macro", "any"] : ["value", "macro"];
      for (const form of forms) for (const kind of kinds) probes.push({ path, own, relaxed, kind, line: asked(form, kind) });
    }
    const missing: Record<Kind, string[]> = { any: ["E0432", "E0433"], value: ["E0423", "E0425", "E0433"], macro: ["E0433"] };
    const firstLine = before.split("\n").length + 2;
    await writeFile(rootCopy, `${before}\nmod __pdd_kit_ghost_imports {\n${probes.map((probe, index) => `    mod p${index} { ${probe.line} }`).join("\n")}\n}\n`);
    const command = ["cargo", "check", "-p", packageName, ...flags, "--message-format=json", "--target-dir", `${accountTarget(crate, metadata)}-plain`];
    const result = await run(command, { cwd: where, env: { RUSTC_BOOTSTRAP: "1" } });
    // Compared without links, which cargo resolves: a temporary folder on macOS is under one.
    const bases = metadata.workspace_root === undefined ? [where, copy.at(build.base)] : [copy.at(metadata.workspace_root)];
    const inRoot = (span: Span) => (isAbsolute(span.file_name) ? [span.file_name] : bases.map(base => resolve(base, span.file_name))).includes(rootCopy);
    // For each probe, whether an error said its name is missing, and whether any other error was about it.
    const said = probes.map(() => ({ missing: false, found: false }));
    let elsewhere = false;
    for (const line of result.stdout.split("\n")) {
      if (!line.startsWith("{")) continue;
      let message: Diagnostic & { level?: string; code?: { code?: string } | null } | undefined;
      try {
        message = (JSON.parse(line) as { message?: typeof message }).message;
      } catch {
        continue;
      }
      if (message?.level !== "error" || message.spans === undefined) continue;
      // The probes an error is about: each line one of its places, its notes' or the macro calls they are in sits on.
      const about = new Set<number>();
      const read = (diagnostic: Diagnostic) => {
        for (const first of diagnostic.spans ?? []) {
          for (let span: Span | undefined = first; span; span = span.expansion?.span) if (inRoot(span) && probes[span.line_start - firstLine] !== undefined) about.add(span.line_start - firstLine);
        }
        for (const child of diagnostic.children ?? []) read(child);
      };
      read(message);
      if (!about.size) {
        elsewhere = true;
        continue;
      }
      const primary = message.spans.find(span => span.is_primary);
      for (const index of about) {
        const plain = primary !== undefined && !primary.expansion && inRoot(primary) && primary.line_start - firstLine === index;
        if (plain && missing[probes[index]!.kind].includes(message.code?.code ?? "")) said[index]!.missing = true;
        else said[index]!.found = true;
      }
    }
    const shown = `$ ${command.slice(0, 4 + flags.length).join(" ")}, on a copy whose crate root also asks, in a plain build, what is at the path of each ghost item a verifier-only use imports`;
    if (result.exit_code === null || (result.exit_code !== 0 && elsewhere)) return { ...all, lines: [`${shown}: it failed elsewhere, so every such path counts as one the build finds something else at: ${printedTail(lastChars(result.stderr.trim(), 600))}`] };
    const absent = (index: number) => said[index]!.missing && !said[index]!.found;
    // `::<crate>` names a crate: the crate's own paths may lead to another crate of its name.
    const twin = !absent(0);
    const resolving = new Set(paths.filter(path => {
      const asks = probes.map((probe, index) => ({ probe, index })).filter(({ probe }) => probe.path === path);
      const strict = asks[0]?.probe.relaxed !== true || (asks[0].probe.own === true && twin);
      return asks.some(({ probe, index }) => (strict ? probe.kind === "any" : probe.kind !== "any") && !absent(index));
    }));
    return { resolving, lines: [`${shown}: the build finds something else at ${resolving.size ? [...resolving].join(", ") : "none of them"}`] };
  } finally {
    await copy.remove();
  }
}

/** The source `cargo metadata` gives a package from crates.io. */
const cratesIo = "registry+https://github.com/rust-lang/crates.io-index";

/** The version of vstd from crates.io that the installed `cargo verus new` writes for a new crate, or why there is none. */
async function newCrateVstd(run: RunCommand): Promise<{ version: string } | { error: string }> {
  const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-verus-new-"));
  try {
    const made = await run(["cargo", "verus", "new", "--lib", "probe"], { cwd: scratch, timeoutMs: quickTimeoutMs });
    const manifest = made.exit_code === 0 ? await readFile(join(scratch, "probe", "Cargo.toml"), "utf8").catch(() => "") : "";
    const version = /^\s*vstd\s*=\s*"=([^"]+)"\s*$/m.exec(manifest)?.[1];
    return version === undefined ? { error: `\`cargo verus new --lib\` wrote no vstd dependency from crates.io (exit ${made.exit_code ?? "none"}): ${printedTail(lastChars(`${manifest}${made.stderr}`.trim(), 300))}` } : { version };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/**
 * Which of the extern names `names` bind, in a plain build of the target `flags` of the package `packageName`, exactly
 * the crate Verus's log means by that name. The log names another crate's items by its library's name, whatever a
 * manifest calls the dependency, while `::<name>` is the dependency the package's manifest names so (the resolve graph of
 * `metadata`, renames included; a binary also has its package's library) unless an `extern crate … as <name>;` at the
 * crate root of the plain build's expansion (`root`) binds the name to another crate. So a name is trusted only when no
 * such item rebinds it, it binds one package, and that package is the only one of the build graph whose library has the
 * name. vstd must also be the crates.io vstd the installed `cargo verus new` writes, which no path, git source or patch
 * replaces. On edition 2015 none is: `::<name>` is whatever the crate root has by that name, a `use` among them. Each
 * name that isn't trusted has a line saying what it binds.
 */
async function trustedExterns(packageName: string, flags: readonly string[], run: RunCommand, metadata: CargoMetadata, root: readonly ExpandedItem[], names: ReadonlySet<string>, edition?: string): Promise<{ trusted: Set<string>; lines: string[] }> {
  const trusted = new Set<string>();
  const lines: string[] = [];
  const library = (entry: CargoPackage) => {
    const target = entry.targets?.find(candidate => candidate.kind.some(kind => builtKinds.includes(kind)));
    return target === undefined ? undefined : crateNameOf(target.name);
  };
  const described = (entry?: CargoPackage) => entry === undefined ? "a package cargo metadata doesn't list" : `${entry.name} ${entry.version ?? ""} from ${entry.source ?? (entry.manifest_path === undefined ? "a path" : printedPath(dirname(entry.manifest_path)))}`;
  const own = metadata.packages.find(entry => entry.name === packageName && metadata.workspace_members?.includes(entry.id ?? ""));
  const node = metadata.resolve?.nodes.find(candidate => candidate.id === own?.id);
  // Every `extern crate X as N;` among the root's items: any item that ends so is one, whatever attributes it has.
  const rebound = new Map<string, string>();
  for (const item of root) {
    const found = /(?:^|\W)extern crate (?:r#)?(\w+) ?(?:as (?:r#)?(\w+) ?)?;$/.exec(item.key);
    if (found?.[2] !== undefined && found[2] !== found[1]) rebound.set(found[2], found[1]!);
  }
  let vstd: { version: string } | { error: string } | undefined;
  for (const name of [...names].sort()) {
    const not = (why: string) => lines.push(`\`::${name}\` in ${packageName} ${flags.join(" ")} isn't exactly the crate Verus's log names ${name}: ${why}`);
    if (edition === "2015") {
      not("on edition 2015 it is whatever the crate root has by that name");
      continue;
    }
    if (rebound.has(name)) {
      not(`the crate root's \`extern crate ${rebound.get(name)} as ${name};\` binds it`);
      continue;
    }
    const bound = new Set((node?.deps ?? []).filter(dep => dep.name === name && (dep.dep_kinds ?? [{ kind: null }]).some(kind => (kind.kind ?? null) === null)).map(dep => dep.pkg));
    if (flags[0] === "--bin" && own?.id !== undefined && library(own) === name) bound.add(own.id);
    if (bound.size !== 1) {
      not(bound.size ? `${bound.size} packages are dependencies of ${packageName} by that name` : `${packageName} has no dependency by that name`);
      continue;
    }
    const entry = metadata.packages.find(candidate => candidate.id === [...bound][0]);
    const named = metadata.packages.filter(candidate => library(candidate) === name);
    if (named.length !== 1 || named[0] !== entry) {
      not(`it binds ${described(entry)}, while ${named.length === 1 ? `the library named ${name} is ${described(named[0])}` : `the libraries of ${named.length} packages are named ${name}`}`);
      continue;
    }
    if (name === "vstd") {
      vstd ??= await newCrateVstd(run);
      if ("error" in vstd) {
        not(`which vstd the installed Verus pairs with is unknown: ${vstd.error}`);
        continue;
      }
      if (entry!.name !== "vstd" || entry!.source !== cratesIo || entry!.version !== vstd.version) {
        not(`it binds ${described(entry)}, not the crates.io vstd ${vstd.version} the installed \`cargo verus new\` writes`);
        continue;
      }
    }
    trusted.add(name);
  }
  return { trusted, lines };
}

/**
 * Makes Cargo compile the binary `binary` of the package `packageName` again in the target directory `target`, and only
 * it: its fingerprint folder, `<profile>/build/<package>/<hash>/fingerprint` as the pinned toolchain's Cargo lays a build
 * out, is removed. `cargo clean -p` would also clean the package's library, which Verus, taking its arguments per
 * package, would then compile only to print its expansion, leaving the binary nothing to link; and a newer time on the
 * binary's file isn't enough where Cargo checks sources by their content.
 *
 * `target` is the account's own: in pdd-kit's per-user state, private to this user (see accountTarget), or in the
 * operator's CARGO_TARGET_DIR, never under a name the checkout controls; on Windows, a folder whose access list is
 * yours alone. Below it, Cargo lays out plain folders, so a
 * link on the way to a fingerprint folder isn't Cargo's. Every fingerprint folder that names the binary is walked
 * before any is removed: when one is reached through a link, nothing is removed, and the problem says where it is.
 */
export async function forgetBinary(target: string, packageName: string, binary: string): Promise<string | undefined> {
  const fingerprints: string[] = [];
  for (const profile of await readdir(target).catch(() => [] as string[])) {
    for (const units of [join(target, profile, "build", packageName), join(target, profile, "debug", "build", packageName)]) {
      for (const unit of await readdir(units).catch(() => [] as string[])) {
        const dir = join(units, unit, "fingerprint");
        if (!(await readdir(dir).catch(() => [] as string[])).includes(`bin-${binary}`)) continue;
        const link = linkBelow(target, dir);
        if (link !== undefined) return `the binary ${binary} can't be compiled again for its expansion: its Cargo fingerprint, ${printedPath(dir)}, is reached through the symbolic link ${printedPath(link)}, so nothing was removed`;
        fingerprints.push(dir);
      }
    }
  }
  for (const dir of fingerprints) await rm(dir, { recursive: true, force: true });
  return undefined;
}


/**
 * A trait impl the build compiles: the names its trait may have (the last segment written, and each name a `use … as`
 * anywhere in the expansion renamed to it), the trait as written with its type arguments, the full path of the type it
 * is for, whether it is `unsafe`, whether it is marked `#[automatically_derived]`, and how many functions the build
 * compiles in it. `site` is the place it is written by hand, when it has one (its mark came back): the source, the
 * lines from the impl's first to its last, the mark's number and whether it is in a `macro_rules!` body. `type` is the
 * place of the type a derive's impl follows in the expansion, where the derive is written. `reference` says whether
 * rustc's own derive writes it token for token for that type definition, when rustc's derive writes its trait at all.
 * `builtin` says, for an impl of a trait rustc's derive writes, whether rustc's record of the build's expansions shows
 * that the derive written on the type that writes it is rustc's built-in one: the derive's place and the built-in's
 * path, or why it isn't, or can't be told.
 */
type CompiledImpl = {
  traits: RustName[]; trait: string; self: RustName; shown: string; unsafe: boolean; derived: boolean; methods: number;
  site?: { index: number; source: Source; at: number; stop: number; line: number; end: number; inMacro: boolean };
  region?: { source: Source; line: number };
  reference?: boolean;
  builtin?: { derive: string; macro: string; source: Source; line: number } | { refused: string };
};

/**
 * A place in the sources the copy marks: a trait impl written there (`site`, its span from `at` to `stop`, with its
 * first and last lines), or an item written directly in a module (`item`), whose marker item goes at `insert`, after the
 * item before it.
 */
type Site = { kind: "site" | "item"; source: Source; at: number; stop: number; insert: number; line: number; end: number; inMacro: boolean };

/**
 * The source item whose expansion holds an unmarked impl, a derive's or a macro's: the region from that item's mark to
 * the next source item's mark in the same module, the impl's module, holds the impl, and the two items are written one
 * after the other in one file. Only items directly in a module count, never one in a body. An impl in no such region,
 * or between marks that aren't neighbours in the source (a mark a macro dropped, or out of order), has none.
 */
function regions(sites: readonly Site[], marks: readonly { at: number; index: number }[], code: string): (at: number, modules: readonly string[]) => { source: Source; line: number; mark: number; index: number } | undefined {
  // The order of the items written directly in each module of each source file, each with its marker item.
  const order = new Map<number, { file: string; position: number }>();
  const lasts = new Map<string, number>();
  for (const source of new Set(sites.map(site => site.source))) {
    const own = [...sites.entries()].filter(([, site]) => site.source === source && site.kind === "item").sort(([, a], [, b]) => a.at - b.at);
    const places = placesOf(source.code, own.map(([, site]) => site.at));
    for (const [index, site] of own) {
      const file = `${source.path}\0${places.get(site.at)!.modules.join("::")}`;
      const position = lasts.has(file) ? lasts.get(file)! + 1 : 0;
      lasts.set(file, position);
      order.set(index, { file, position });
    }
  }
  const macros = macroDefinitions(code);
  const shown = marks.filter(mark => order.has(mark.index) && !macros.some(macro => macro.start <= mark.at && mark.at < macro.end));
  const places = placesOf(code, shown.map(mark => mark.at));
  // Each module's marker items in the expansion, in order.
  const byModule = new Map<string, { at: number; index: number }[]>();
  for (const mark of shown) {
    const place = places.get(mark.at)!;
    if (!place.direct) continue;
    const module = place.modules.join("::");
    if (!byModule.has(module)) byModule.set(module, []);
    byModule.get(module)!.push(mark);
  }
  return (at, modules) => {
    const inModule = byModule.get(modules.join("::")) ?? [];
    let low = 0;
    let high = inModule.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (inModule[middle]!.at < at) low = middle + 1;
      else high = middle;
    }
    const before = inModule[low - 1];
    if (before === undefined) return undefined;
    let after = low;
    while (after < inModule.length && inModule[after]!.index === before.index) after++;
    const own = order.get(before.index)!;
    const next = inModule[after] === undefined ? undefined : order.get(inModule[after]!.index)!;
    if (next === undefined ? own.position !== lasts.get(own.file) : next.file !== own.file || next.position !== own.position + 1) return undefined;
    return { source: sites[before.index]!.source, line: sites[before.index]!.line, mark: before.at, index: before.index };
  };
}

/** A trait by its last segment with its type arguments, however its path is written: `Clone` for `::core::clone::Clone`. */
const traitKey = (trait: string) => {
  const path = trait.includes("<") ? trait.slice(0, trait.indexOf("<")) : trait;
  return `${path.split("::").at(-1)}${trait.slice(path.length)}`;
};

/** The full path a type written in the module `module` (`app::handlers`) names, as far as its words tell. */
function typePath(written: string, module: string, crateName: string): RustName {
  const path = withoutGenerics(written).replace(/^&\s*(?:mut\s+)?/, "").replace(/\s+/g, "");
  const segments = path.split("::");
  if (segments[0] === "") return rustName(segments.slice(1).join("::"));
  if (segments[0] === "crate") return rustName([crateName, ...segments.slice(1)].join("::"));
  let base = module.split("::");
  let at = 0;
  if (segments[0] === "self") at = 1;
  while (segments[at] === "super") {
    base = base.slice(0, -1);
    at++;
  }
  return rustName([...base, ...segments.slice(at)].join("::"));
}

/**
 * Each name a `use … as <name>` anywhere in masked Rust `code` gives, with every name it was given for, followed through
 * renames of renames: the only way code gives a trait another name.
 */
function traitRenames(code: string): Map<string, Set<string>> {
  const given = new Map<string, Set<string>>();
  for (const use of code.matchAll(/\buse\b([^;]*);/g)) {
    for (const rename of use[1]!.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s+as\s+([A-Za-z_][A-Za-z0-9_]*)/g)) {
      if (!given.has(rename[2]!)) given.set(rename[2]!, new Set());
      given.get(rename[2]!)!.add(rename[1]!);
    }
  }
  const names = (name: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(name)) return seen;
    seen.add(name);
    for (const original of given.get(name) ?? []) names(original, seen);
    return seen;
  };
  return new Map([...given.keys()].map(name => [name, names(name)]));
}

/** The last place before `at` in `code` that isn't whitespace, or -1. */
function lastNonSpace(code: string, at: number): number {
  let back = at - 1;
  while (back >= 0 && /\s/.test(code[back]!)) back--;
  return back;
}

/**
 * Where the marker item of each item written directly in a module of `source` goes (`insert`), for the item whose head
 * is at `at`. It goes after the item before it and after any doc comment for the module itself (`//!`, `/*!`) in
 * between, since rustc reads those only before the module's first item. It goes before the item's own outer attributes
 * and `///` docs. An item in a `macro_rules!` body has none.
 */
export function itemMarkPlaces(source: Source): { at: number; insert: number }[] {
  const code = source.code;
  const bodies = macroDefinitions(code);
  const heads = itemHeads(code).filter(at => !bodies.some(body => body.start <= at && at < body.end));
  const placed = placesOf(code, heads);
  const moduleDocs = source.comments.filter(comment => /^(?:\/\/!|\/\*!)/.test(comment.text));
  const places: { at: number; insert: number }[] = [];
  for (const head of heads) {
    if (!placed.get(head)!.direct) continue;
    // Past the item's outer attributes, and its doc comments, which the masked code holds as spaces.
    let start = head;
    for (;;) {
      const back = lastNonSpace(code, start);
      if (back < 0 || code[back] !== "]") break;
      let depth = 0;
      let open = back;
      for (; open >= 0; open--) {
        if (code[open] === "]") depth++;
        else if (code[open] === "[" && --depth === 0) break;
      }
      const hash = lastNonSpace(code, open);
      if (hash < 0 || code[hash] !== "#") break;
      start = hash;
    }
    let insert = lastNonSpace(code, start) + 1;
    // The last module doc comment that ends before the item's attributes, in source order: when it starts after the
    // item before it, it is the module's, and the marker follows it.
    let low = 0;
    let high = moduleDocs.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (moduleDocs[middle]!.end <= start) low = middle + 1;
      else high = middle;
    }
    const last = moduleDocs[low - 1];
    if (last !== undefined && last.start >= insert) insert = last.end;
    places.push({ at: head, insert });
  }
  return places;
}

/**
 * Every trait impl one target of the crate compiles, wherever it is written (a module, a function's body, a const
 * block), read from the build's expansion of a copy of the project in which each trait impl and each struct, enum and
 * union written in `sources` carries a mark with a nonce of this run. An impl with no mark is one a macro or a derive
 * wrote; a derive's follows the type it is on. The marks must come back as they went in: any other mark, or one written
 * outside a `macro_rules!` body that the expansion holds more than once, fails; a mark the expansion doesn't hold is an
 * impl the build leaves out (a test module's), or one a macro wrote again without its attributes, which then has no
 * mark and can't be placed. Each `#[automatically_derived]` impl is compared with what rustc's own derive writes for the
 * same type definition, as the build expands it, in a file of its own with nothing imported (referenceDerives); one it
 * equals is the compiler's only when rustc's record of the build's expansions shows the derive that writes it is rustc's
 * built-in one (writtenByBuiltin). `problems` say why, when that record can't be read, no impl is the compiler's.
 */
async function compiledImpls(crate: string, packageName: string, crateName: string, flags: readonly string[], edition: string, run: RunCommand, metadata: CargoMetadata, sources: readonly Source[], packageDir: string): Promise<{ impls: CompiledImpl[]; problems: string[] } | { error: string }> {
  const project = projectRootOf(crate);
  const nonce = randomBytes(8).toString("hex");
  // Each trait impl written in the sources carries a mark as an attribute; each item written directly in a module
  // (inside `verus!` too, whose braces hold the module's items) has a marker item of its own before it, after the item
  // before it, which no macro on it, and no cfg, can take away: a macro writes what it writes for an item after the
  // item's marker and before the next item's.
  const sites: Site[] = [];
  for (const source of sources) {
    const code = source.code;
    const lines = lineIndex(source.text);
    const bodies = macroDefinitions(code);
    const inMacro = (at: number) => bodies.some(body => body.start <= at && at < body.end);
    const previous = (at: number) => lastNonSpace(code, at);
    for (const impl of traitImpls(source)) {
      // From `unsafe` or `default` before the `impl`, read backwards a word at a time.
      let at = impl.at;
      for (;;) {
        const back = previous(at);
        const word = wordEndingAt(code, back);
        if (word !== "unsafe" && word !== "default") break;
        at = back + 1 - word.length;
      }
      let open = impl.at;
      while (open < code.length && code[open] !== "{" && code[open] !== ";") open++;
      const stop = code[open] === "{" ? closingBracket(code, open) : open + 1;
      sites.push({ kind: "site", source, at, stop, insert: at, line: lines.lineOf(at), end: lines.lineOf(stop), inMacro: inMacro(at) });
    }
    for (const { at, insert } of itemMarkPlaces(source)) {
      const line = lines.lineOf(at);
      sites.push({ kind: "item", source, at, stop: at, insert, line, end: line, inMacro: false });
    }
  }
  const build = buildFolders(crate, metadata);
  const copy = await copyBuild(build);
  try {
    // Each source as the copy holds it: its text there, and the marks put in it, by where in the source each goes.
    const copied = new Map<string, { source: Source; text: string; marks: { at: number; length: number }[] }>();
    for (const source of new Set(sites.map(site => site.source))) {
      let text = source.text;
      const marks: { at: number; length: number }[] = [];
      // From the end, an impl's own mark before a marker item at one place, so the marker item comes first.
      const own = [...sites.entries()].filter(([, site]) => site.source === source).sort(([, a], [, b]) => b.insert - a.insert || (a.kind === "site" ? -1 : 1));
      for (const [index, site] of own) {
        const mark = site.kind === "site" ? `#[doc = "pdd-kit-site-${nonce}-${index}"] ` : `\n#[doc = "pdd-kit-item-${nonce}-${index}"] const _: () = ();\n`;
        text = `${text.slice(0, site.insert)}${mark}${text.slice(site.insert)}`;
        marks.push({ at: site.insert, length: mark.length });
      }
      await writeFile(copy.at(source.path), text);
      copied.set(copy.at(source.path), { source, text, marks: marks.reverse() });
    }
    const expanded = await plainExpansion(copy.at(crate), packageName, flags, run, metadata, crate);
    if (expanded.exit_code !== 0) return { error: printedTail(lastChars(expanded.stderr.trim(), 600)) };
    if (!expansionPrinted(expanded.stdout)) return { error: "the plain build printed no expansion, so no impl it compiles can be read" };
    const seen = new Map<number, number>();
    const marks: { at: number; index: number }[] = [];
    for (const match of expanded.stdout.matchAll(/pdd-kit-(?:site|item)-[A-Za-z0-9_-]*/g)) {
      const mark = new RegExp(`^pdd-kit-(site|item)-${nonce}-(\\d+)$`).exec(match[0]);
      if (mark === null || sites[Number(mark[2])]?.kind !== mark[1]) return { error: `the expansion holds a mark this run didn't write, ${match[0]}, so where each impl is written can't be told` };
      seen.set(Number(mark[2]), (seen.get(Number(mark[2])) ?? 0) + 1);
      if (mark[1] === "item") marks.push({ at: match.index!, index: Number(mark[2]) });
    }
    // Each mark comes back once at most, but an impl's in a `macro_rules!` body's, once per call.
    for (const [index, count] of seen) if (count > 1 && !sites[index]!.inMacro) return { error: `the ${sites[index]!.kind === "site" ? "impl" : "item"} written at ${printedPath(relative(project, sites[index]!.source.path))}:${sites[index]!.line} comes back ${count} times, so where each impl is written can't be told` };
    const text = expanded.stdout;
    const mask = maskRust(text);
    const region = regions(sites, marks, mask.code);
    const given = traitRenames(mask.code);
    const impls: CompiledImpl[] = [];
    const derivedOf = new Map<number, { definition: string; derives: string[]; name: string; site: Site; impls: { impl: CompiledImpl; text: string; at: number }[] }>();
    const definitionsOf = new Map<string, number[]>();
    for (const match of mask.code.matchAll(/(?<![A-Za-z0-9_])(?:struct|enum|union)\s+((?:r#)?[A-Za-z_][A-Za-z0-9_]*)/g)) {
      const name = unraw(match[1]!);
      if (!definitionsOf.has(name)) definitionsOf.set(name, []);
      definitionsOf.get(name)!.push(match.index!);
    }
    const definitionPlaces = placesOf(mask.code, [...definitionsOf.values()].flat());
    for (const impl of implsIn(text, mask)) {
      const parts = implTrait(impl.head);
      const written = implTraitWritten(impl.head);
      if (parts === undefined || written === undefined) continue;
      const mark = new RegExp(`#\\[doc = "pdd-kit-site-${nonce}-(\\d+)"\\]`).exec(impl.attributes)?.[1];
      const derived = /#\[automatically_derived\]/.test(impl.attributes);
      const site = mark === undefined ? undefined : sites[Number(mark)]!;

      const compiled: CompiledImpl = {
        traits: [...given.get(parts.trait) ?? [parts.trait]].map(rustName), trait: written, self: typePath(parts.self, [crateName, ...impl.modules].join("::"), crateName), unsafe: parts.unsafe, derived,
        // The type as a reader names it: its full path, or as written when it is more than a path (`Box<P>`, `&T`).
        shown: /^[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*$/.test(implSelfWritten(impl.head) ?? "") ? typePath(parts.self, [crateName, ...impl.modules].join("::"), crateName) : implSelfWritten(impl.head)!,
        methods: impl.bodyAt < 0 ? 0 : functionCount(mask.code, impl.bodyAt, impl.end - 1),
        ...site === undefined ? {} : { site: { index: Number(mark), source: site.source, at: site.at, stop: site.stop, line: site.line, end: site.end, inMacro: site.inMacro } },
      };
      const owner = site === undefined ? region(impl.at, impl.modules) : undefined;
      if (owner !== undefined) compiled.region = { source: owner.source, line: owner.line };
      impls.push(compiled);
      // Compared with rustc's own derive only when it can be one: no source wrote its text (it has no mark), the edition
      // isn't 2015 (where `::core` can be the crate's own module), and it sits in the region of the struct, enum or union
      // it is for, defined in the same enclosing brace (no other item of that name can be there), whose source carries a
      // `#[derive(…)]`. Its definition is the last of that name after the region's marker.
      if (!derived || site !== undefined || owner === undefined || edition === "2015") continue;
      const name = unraw(withoutGenerics(parts.self).replace(/^&\s*(?:mut\s+)?/, "").trim().split("::").at(-1)!);
      const found = (definitionsOf.get(name) ?? []).filter(at => at > owner.mark && at < impl.at).at(-1);
      if (found === undefined || definitionPlaces.get(found)!.enclosing !== impl.enclosing) continue;
      const derives = deriveNames(sites[owner.index]!, name);
      if (!derives.length) continue;
      let start = found;
      while (start > 0 && !";{}".includes(mask.code[start - 1]!)) start--;
      let end = found + /^(?:struct|enum|union)\s+(?:r#)?[A-Za-z_][A-Za-z0-9_]*/.exec(mask.code.slice(found))![0].length;
      for (let depth = 0; end < mask.code.length; end++) {
        const char = mask.code[end]!;
        if (char === "(" || char === "[") depth++;
        else if (char === ")" || char === "]") depth--;
        else if (depth === 0 && char === "{") { end = closingBracket(mask.code, end); break; }
        else if (depth === 0 && char === ";") { end++; break; }
      }
      const definition = text.slice(start, end);
      if (!derivedOf.has(start)) derivedOf.set(start, { definition, derives, name, site: sites[owner.index]!, impls: [] });
      derivedOf.get(start)!.impls.push({ impl: compiled, text: text.slice(impl.at, impl.end), at: impl.at });
    }
    const types = [...derivedOf.values()];
    const references = await referenceDerives(types.map(({ definition, derives }) => ({ definition, derives })), crate, edition, run);
    if ("error" in references) return references;
    for (const [index, { impls: derived }] of types.entries()) {
      const written = references.impls[index]!;
      for (const { impl, text: implText } of derived) {
        const reference = written.get(traitKey(impl.trait));
        if (reference !== undefined) impl.reference = reference === recordFreeTokens(implText);
      }
    }
    const problems: string[] = [];
    // For each impl of a trait rustc's derive writes for its type, rustc's record of the same copy's expansions says
    // which macro wrote it: only one rustc's built-in derive wrote can be the compiler's, and for any other the account
    // names the macro that ran. That record comes with a second expansion of the copy, so each impl is matched with its
    // own in that expansion, in order and token for token, and the credit is decided from that one: its tokens and the
    // macro its `automatically_derived` comes from. When the two expansions don't hold the same derived impls, one for
    // one, none is credited and the account fails.
    const candidates = types.flatMap((type, index) => type.impls.filter(({ impl }) => impl.reference !== undefined).map(entry => ({ type, index, ...entry })));
    if (candidates.length) {
      const recorded = await plainExpansion(copy.at(crate), packageName, flags, run, metadata, crate, expansionRecord);
      const record = recorded.exit_code === 0 ? readHygiene(recorded.stdout) : undefined;
      const derivedHeads = (output: string, mask?: ReturnType<typeof maskRust>) => implsIn(output, mask).filter(head => /#\[automatically_derived\b/.test(head.attributes));
      const compared = derivedHeads(text, mask);
      const recordedHeads = record === undefined ? [] : derivedHeads(recorded.stdout);
      const key = (output: string, head: ImplHead, read: (text: string) => string) => `${head.modules.join("::")}\0${implTraitWritten(head.head)}\0${implSelfWritten(head.head)}\0${read(output.slice(head.at, head.end))}`;
      const same = record !== undefined && compared.length === recordedHeads.length && compared.every((head, index) => key(text, head, part => recordFreeTokens(part)) === key(recorded.stdout, recordedHeads[index]!, part => recordFreeTokens(part)));
      const why = recorded.exit_code !== 0 ? `rustc stopped: ${printedTail(lastChars(recorded.stderr.trim(), 600))}`
        : record === undefined ? "rustc printed no record of its expansions that reads as one"
        : !same ? "the expansion rustc recorded doesn't hold the derived impls the account compared, one for one and token for token"
        : references.writers === undefined ? `rustc's record of its own derives in a file with nothing imported can't be read: ${references.unread}`
        : undefined;
      if (why !== undefined) problems.push(`UNREAD ${packageName} ${flags.join(" ")}: which macro wrote each derived impl is unknown, so none is trusted as the compiler's: ${why}`);
      // Each impl compared, by where it is, with its own in the expansion rustc recorded.
      const recordedOf = new Map<number, ImplHead>();
      if (why === undefined) for (const [index, head] of compared.entries()) recordedOf.set(head.at, recordedHeads[index]!);
      const proven = writtenByBuiltin(record, copy.at(crate), copied, packageDir);
      for (const { type, index, impl, at } of candidates) {
        const writer = references.writers?.[index]?.get(traitKey(impl.trait));
        const own = recordedOf.get(at);
        // The evidence comes from the one expansion rustc recorded: the impl there is what the built-in writes, token for
        // token, and the macro that wrote it, from its own `automatically_derived`.
        impl.builtin = why !== undefined ? { refused: why }
          : writer === undefined || own === undefined ? { refused: "rustc's record doesn't say which of its derives writes it" }
          : impl.reference === true && recordFreeTokens(recorded.stdout.slice(own.at, own.end)) !== references.impls[index]!.get(traitKey(impl.trait)) ? { refused: "the impl in the expansion rustc recorded isn't what rustc's built-in derive writes, token for token" }
          : proven(type.site, type.name, writer, derivingExpansion(own.attributes, record!));
      }
    }
    return { impls, problems };
  } finally {
    await copy.remove();
  }
}

/**
 * The derives the source writes on the struct, enum or union `name` that the item `site` is: each entry of each
 * `#[derive(…)]` of its attributes, with where it is written, and none when the item isn't that type.
 */
function deriveEntriesOf(site: Site, name: string): DeriveEntry[] {
  const code = site.source.code;
  let at = site.at;
  const space = () => { while (at < code.length && /\s/.test(code[at]!)) at++; };
  // A word, a raw identifier's `r#` included.
  const word = () => {
    const start = at;
    if (code.startsWith("r#", at)) at += 2;
    while (at < code.length && /[A-Za-z0-9_]/.test(code[at]!)) at++;
    return code.slice(start, at);
  };
  let keyword = word();
  if (keyword === "pub") {
    space();
    if (code[at] === "(") at = closingBracket(code, at);
    space();
    keyword = word();
  }
  space();
  if (!["struct", "enum", "union"].includes(keyword) || unraw(word()) !== unraw(name)) return [];
  return deriveEntries(code, site.insert, site.at);
}

/** An identifier without its raw prefix: rustc prints `r#Name` as `Name` where `Name` isn't a keyword, and `r#type` as written. */
const unraw = (name: string) => name.replace(/^r#/, "");

/**
 * The names of the derives the source writes on the type `name` that the item `site` is (see deriveEntriesOf), a bare
 * one or one under `core::` or `std::` by its last segment. Another path names a proc macro's derive, never rustc's.
 */
function deriveNames(site: Site, name: string): string[] {
  const names = deriveEntriesOf(site, name).map(entry => entry.path.replace(/^::/, "").split("::")).filter(segments => segments.length === 1 || segments[0] === "core" || segments[0] === "std").map(segments => segments.at(-1)!);
  return [...new Set(names.filter(Boolean))];
}

/**
 * The derive of rustc's that writes an impl in the reference file (see referenceDerives), as rustc's record of that
 * file says: the derive's name, which is the name the file writes, and the identities of its macro and of the `derive`
 * attribute it ran under (see derives.ts), the macros rustc means by those names where nothing is imported.
 */
type ReferenceWriter = { name: string; identity: string; path: string; attribute: string };

/**
 * What rustc's own derive writes for each type definition in `types`, by the trait each impl is of (as written, with its
 * type arguments), in tokens: each definition, as the build expanded it, goes in a module of its own in a file with
 * nothing imported, under `#[derive(…)]` with the names of the traits its impls are of, which rustc expands as the
 * build did (the same toolchain, Verus's, as plainExpansion uses, run in the crate's folder, and edition; the definition
 * already has its cfgs applied).
 * A name rustc has no derive of (a byproduct such as `StructuralPartialEq`, or a proc macro's) is left out, and rustc's
 * own derives write what they write beside it. Names that don't resolve in the file (the definition's field types) don't
 * stop the expansion. Each impl is held as its tokens, its literals as written (see recordFreeTokens). `writers` says, by the same trait, which of rustc's derives wrote each impl, read
 * from rustc's record of the same file's expansions; when that record can't be read, `unread` says why.
 */
async function referenceDerives(types: readonly { definition: string; derives: readonly string[] }[], crate: string, edition: string, run: RunCommand): Promise<{ impls: Map<string, string>[]; writers?: Map<string, ReferenceWriter>[]; unread?: string } | { error: string }> {
  if (!types.length) return { impls: [], writers: [] };
  const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-verus-derive-"));
  const verus = await verusToolchain(run, crate);
  const env = { RUSTC_BOOTSTRAP: "1", ..."toolchain" in verus ? { RUSTUP_TOOLCHAIN: verus.toolchain } : {} };
  try {
    let refused = new Set<string>();
    for (let attempt = 0; attempt < 2; attempt++) {
      const file = types.map((type, index) => `mod pdd_kit_reference_${index} {\n#[derive(${type.derives.filter(name => !refused.has(name)).join(", ")})]\n${type.definition}\n}\n`).join("\n");
      await writeFile(join(scratch, "reference.rs"), file);
      const expand = (print: readonly string[]) => run(["rustc", "--edition", edition, "--crate-type", "lib", "--crate-name", "pdd_kit_reference", ...print, join(scratch, "reference.rs")], { cwd: crate, timeoutMs: quickTimeoutMs, env });
      const expanded = await expand(["-Zunpretty=expanded"]);
      if (!expansionPrinted(expanded.stdout)) return { error: `rustc printed no expansion of the reference derives: ${printedTail(lastChars(expanded.stderr.trim(), 600))}` };
      const unknown = new Set([...expanded.stderr.matchAll(/cannot find derive macro `([A-Za-z_][A-Za-z0-9_]*)`/g)].map(match => match[1]!));
      if (unknown.size && attempt === 0) {
        refused = unknown;
        continue;
      }
      const impls = types.map(() => new Map<string, string>());
      const mask = maskRust(expanded.stdout);
      for (const impl of implsIn(expanded.stdout, mask)) {
        const index = /^pdd_kit_reference_(\d+)$/.exec(impl.modules[0] ?? "")?.[1];
        const trait = implTraitWritten(impl.head);
        if (index === undefined || trait === undefined || !/#\[automatically_derived\]/.test(impl.attributes)) continue;
        impls[Number(index)]!.set(traitKey(trait), recordFreeTokens(expanded.stdout.slice(impl.at, impl.end)));
      }
      // The same file again, with rustc's record of its expansions: the derive each impl's `automatically_derived` comes from.
      const recorded = await expand(expansionRecord);
      const record = readHygiene(recorded.stdout);
      if (record === undefined) return { impls, unread: `rustc printed no record of them: ${printedTail(lastChars(recorded.stderr.trim(), 600))}` };
      const writers = types.map(() => new Map<string, ReferenceWriter>());
      for (const impl of implsIn(recorded.stdout)) {
        const index = /^pdd_kit_reference_(\d+)$/.exec(impl.modules[0] ?? "")?.[1];
        const trait = implTraitWritten(impl.head);
        const derive = derivingExpansion(impl.attributes, record);
        const attribute = derive?.parent === undefined ? undefined : record.expansions[derive.parent];
        if (index === undefined || trait === undefined || derive?.kind !== "Derive" || derive.macro === undefined || attribute?.kind !== "Attr" || attribute.macro === undefined) continue;
        writers[Number(index)]!.set(traitKey(trait), { name: derive.name, identity: derive.macro.identity, path: derive.macro.path, attribute: attribute.macro.identity });
      }
      return { impls, writers };
    }
    return { error: "rustc's derives couldn't be expanded" };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/**
 * Whether the macro that wrote a derived impl (`producer`, from rustc's record of an expansion of the copy, see
 * compiledImpls) is rustc's built-in derive, written on the type itself: for the type `name` that the item `site` is,
 * and the derive of rustc's that writes the impl's trait in the reference file (`writer`), the producer must be a
 * derive rustc ran from the very place in the source of an entry of the type's `#[derive(…)]` by that name, written
 * there as rustc ran it, the macro rustc means by that name where nothing is imported, under the `derive` attribute it
 * means there, invoked from around the entry; and no other attribute macro ran from a place around that entry. So a
 * derive of that name imported from elsewhere (`use other::Clone;`), one defined in the crate, another of rustc's
 * renamed to it, a `derive` attribute of another macro's (even one that hands rustc's built-in its tokens placed where
 * the code wrote them), and a derive a `macro_rules!` body writes are never the built-in. The record names places in
 * the copy (`copied`, by each file's path there, from `copyCrate`, the crate's own folder there), which are read back
 * as places in the sources through the marks the copy put in each. It says the derive's place, named from
 * `packageDir`, and the built-in's path, or why the producer isn't the built-in.
 */
function writtenByBuiltin(record: HygieneRecord | undefined, copyCrate: string, copied: ReadonlyMap<string, { source: Source; text: string; marks: readonly { at: number; length: number }[] }>, packageDir: string): (site: Site, name: string, writer: ReferenceWriter, producer: Expansion | undefined) => NonNullable<CompiledImpl["builtin"]> {
  const indexes = new Map<string, { offsetOf: ReturnType<typeof lineIndex>["offsetOf"]; back: (offset: number) => number | undefined }>();
  /** The copied file rustc names `file`: as given when absolute, else below the crate's folder in the copy or a folder above it. */
  const copiedFile = (file: string) => {
    if (isAbsolute(file)) return copied.has(file) ? file : undefined;
    for (let at = copyCrate; ; at = dirname(at)) {
      if (copied.has(join(at, file))) return join(at, file);
      if (at === dirname(at)) return undefined;
    }
  };
  /**
   * Where in the sources an expansion was invoked: the source, and the offsets there of the first and the past-last
   * character, read from the copy's place by taking away the marks put before it; none when it is in no copied file or
   * in a mark.
   */
  const placeOf = (expansion: Expansion | undefined) => {
    const call = expansion?.call;
    const path = call === undefined ? undefined : copiedFile(call.file);
    if (call === undefined || path === undefined) return undefined;
    const file = copied.get(path)!;
    if (!indexes.has(path)) indexes.set(path, { offsetOf: lineIndex(file.text).offsetOf, back: unmarkedOffset(file.marks) });
    const { offsetOf, back } = indexes.get(path)!;
    const [from, to] = [offsetOf(...call.from), offsetOf(...call.to)];
    const start = from < 0 ? undefined : back(from);
    const end = to < 1 ? undefined : back(to - 1);
    return start === undefined || end === undefined ? undefined : { source: file.source, start, end: end + 1, root: call.root };
  };
  // Each attribute macro rustc ran from a place in the sources, to find those of another macro around a derive.
  const attributeMacros = aroundIndex((record?.expansions ?? []).flatMap(expansion => {
    const place = expansion?.kind === "Attr" && expansion.call?.root ? placeOf(expansion) : undefined;
    return place === undefined ? [] : [{ file: place.source.path, start: place.start, end: place.end, value: expansion! }];
  }), expansion => expansion.macro?.identity);
  const sourceLines = new Map<Source, ReturnType<typeof lineIndex>>();
  return (site, name, writer, producer) => {
    if (!sourceLines.has(site.source)) sourceLines.set(site.source, lineIndex(site.source.text));
    const lines = sourceLines.get(site.source)!;
    const where = (entry: DeriveEntry) => `#[derive(${printedPath(entry.path)})] at ${printedPath(relative(packageDir, site.source.path).split(sep).join("/"))}:${lines.lineOf(entry.start)}`;
    const named = deriveEntriesOf(site, name).filter(entry => entry.name === writer.name);
    // Another attribute macro around a derive of that name could hand rustc's built-in derive tokens placed where the
    // code wrote the derive, and so pass for it.
    for (const entry of named) {
      const other = attributeMacros(site.source.path, entry.start, entry.end, writer.attribute);
      if (other !== undefined) return { refused: `the attribute written around ${where(entry)} ran ${printedPath(other.value.macro === undefined ? "no macro rustc found" : other.value.macro.path)}, not rustc's built-in derive` };
    }
    if (producer === undefined || producer.kind !== "Derive") return { refused: producer === undefined ? "rustc's record doesn't say which macro wrote it" : `rustc's record shows ${printedPath(producer.macro === undefined ? "a macro" : producer.macro.path)} wrote it, not a derive` };
    const at = placeOf(producer);
    const entry = at === undefined || at.source !== site.source ? undefined : named.find(found => found.start === at.start && found.end === at.end);
    if (entry === undefined) return { refused: `rustc's record shows the derive ${producer.name} that wrote it isn't a #[derive(${writer.name})] the type's source writes${at?.root === false ? ", as a macro wrote it" : ""}` };
    if (!at!.root) return { refused: `rustc's record shows a macro wrote ${where(entry)}` };
    if (producer.name !== entry.path || producer.macro?.identity !== writer.identity) return { refused: `rustc ran ${printedPath(producer.macro === undefined ? "no macro it found" : producer.macro.path)} for ${where(entry)}, not its built-in ${printedPath(writer.path)}` };
    const attribute = producer.parent === undefined ? undefined : record?.expansions[producer.parent];
    const around = placeOf(attribute);
    if (attribute?.kind !== "Attr" || attribute.macro?.identity !== writer.attribute || around === undefined || !around.root || around.source !== site.source || around.start > entry.start || entry.end > around.end) {
      return { refused: `the derive attribute that ran ${where(entry)} is ${printedPath(attribute?.macro === undefined ? "no macro rustc found" : attribute.macro.path)}${attribute?.macro?.identity === writer.attribute ? " invoked from another place" : ""}, not rustc's built-in derive written there` };
    }
    return { derive: `#[derive(${entry.path})]`, macro: writer.path, source: site.source, line: lines.lineOf(entry.start) };
  };
}

/** Whether masked Rust `code` holds an attribute that applies `lang = …`, each attribute read to its closing bracket. */
function langAttribute(code: string): boolean {
  for (let at = code.indexOf("#"); at >= 0; at = code.indexOf("#", at + 1)) {
    let open = at + 1;
    while (/\s/.test(code[open] ?? "")) open++;
    if (code[open] !== "[") continue;
    const close = closingBracket(code, open);
    if (/\blang\s*=/.test(code.slice(open, close))) return true;
    at = close - 1;
  }
  return false;
}

/**
 * The traits rustc uses on its own, read from the standard library's source of the toolchain Verus runs on (rust-src,
 * which setup installs): each trait that carries a `#[lang = …]` item, on itself or on one of its methods, and each auto
 * trait. Code reaches their impls without naming them (an operator, a `for`, an `.await`, a drop, a thread), so an impl
 * of one that Verus doesn't check is trust. Read once per run; why it can't be read when it can't.
 */
const rustcTraits = new Map<string, Promise<Set<RustName> | { error: string }>>();
export async function langTraits(run: RunCommand, cwd: string): Promise<Set<RustName> | { error: string }> {
  const verus = await verusToolchain(run, cwd);
  if ("error" in verus) return verus;
  const { toolchain } = verus;
  if (!rustcTraits.has(toolchain)) rustcTraits.set(toolchain, (async () => {
    const printed = await run(["rustc", "--print", "sysroot"], { cwd, timeoutMs: quickTimeoutMs, env: { RUSTUP_TOOLCHAIN: toolchain } });
    const sysroot = printed.stdout.trim();
    if (printed.exit_code !== 0 || !isAbsolute(sysroot)) return { error: `\`rustc --print sysroot\` for ${toolchain} exits ${printed.exit_code ?? "with no code"} and prints ${JSON.stringify(sysroot)}, not a folder: ${printedTail(lastChars(printed.stderr.trim(), 300))}` };
    const library = join(sysroot, "lib", "rustlib", "src", "rust", "library");
    const crates = await Promise.all(["core", "alloc", "std"].map(async crate => ({ crate, files: await rustSources(join(library, crate, "src")) })));
    const empty = crates.filter(entry => !entry.files.length).map(entry => entry.crate);
    if (empty.length) return { error: `the standard library's source of ${toolchain} (${empty.join(", ")}) isn't installed in ${printedPath(library)}: run \`rustup component add rust-src --toolchain ${toolchain}\`` };
    const files = crates.flatMap(entry => entry.files);
    const traits = new Set<RustName>();
    const found = new Map<string, { lang: number; auto: number }>();
    for (const file of files) {
      const text = await readFile(file, "utf8");
      if (!/\btrait\b/.test(text)) continue;
      const { code } = maskRust(text);
      for (const match of code.matchAll(/\b(auto\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)\b[^;{]*\{/g)) {
        const open = match.index! + match[0].length - 1;
        const body = code.slice(open, closingBracket(code, open));
        // The trait's own attributes: what lies between the item before it (or the block it opens) and the keyword,
        // comments and literals blanked, so a brace or a semicolon there is code.
        const before = code.slice(0, match.index!);
        const attributes = before.slice(Math.max(before.lastIndexOf(";"), before.lastIndexOf("}"), before.lastIndexOf("{")) + 1);
        // `#[lang = …]`, or a `cfg_attr` that applies it, on the trait or on one of its items.
        if (match[1] !== undefined || langAttribute(attributes) || langAttribute(body)) {
          traits.add(rustName(match[2]!));
          const crate = relative(library, file).split(sep)[0]!;
          const counts = found.get(crate) ?? { lang: 0, auto: 0 };
          if (match[1] !== undefined) counts.auto++;
          else counts.lang++;
          found.set(crate, counts);
        }
      }
    }
    // A whole source has lang-item and auto traits in core, and lang-item or auto traits in std: one that hasn't is cut short.
    const core = found.get("core");
    if (!core?.lang || !core.auto || !(found.get("std")?.lang || found.get("std")?.auto)) return { error: `the standard library's source in ${printedPath(library)} has ${core?.lang ?? 0} lang-item and ${core?.auto ?? 0} auto trait(s) in core and ${(found.get("std")?.lang ?? 0) + (found.get("std")?.auto ?? 0)} in std, so it isn't whole, and the traits rustc uses on its own can't be told: run \`rustup component add rust-src --toolchain ${toolchain}\` again` };
    return traits;
  })());
  return rustcTraits.get(toolchain)!;
}

/** A refuted proof-oriented test: its name, and the lines (1-based) of the item `#[cfg(pdd_refute = "<name>")]` gates. */
/** A place in a source text: its line and its column, both counted from 1, the column in characters, as rustc's spans count. */
export type SourcePlace = { line: number; column: number };

/**
 * A refuted proof-oriented test: its name, its function's name (`fn`, a raw identifier's without `r#`), and the first and
 * last character of its item, from its first attribute to its body's closing brace.
 */
export type RefutedItem = { name: string; fn: string; start: SourcePlace; end: SourcePlace };

/** The place of offset `at` of `text`. */
const placeOf = (text: string, at: number): SourcePlace => {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1;
  return { line: lineOf(text, at), column: Array.from(text.slice(lineStart, at)).length + 1 };
};

/** Whether place `a` comes at or before place `b`. */
const atOrBefore = (a: SourcePlace, b: SourcePlace) => a.line < b.line || (a.line === b.line && a.column <= b.column);

/**
 * The refuted proof-oriented tests in `text`, and each spelling of one the checks don't read. A refuted test is a test
 * function gated by exactly `#[cfg(pdd_refute = <literal>)]` (or `#[r#cfg(…)]`), one equality and nothing else: a `fn`
 * whose outer attributes, in any order, are that one and `#[test]` among others. Under `--cfg pdd_refute="<name>"` only
 * the items so gated change, so a verification error inside one is that test's. Its item runs from its first outer
 * attribute to its body's closing brace. The literal is read as rustc reads it, with comments allowed between `=` and it:
 * a plain string gives what is between its quotes, and a raw string (`r"…"`, `r#"…"#`) what is between its delimiters;
 * anything else (an escape, another kind of literal) is given as written, so refuteNameProblem refuses it. Every other
 * `pdd_refute = <string>` in the code is a spelling the checks don't read, given back so it is refused rather than left
 * out: in a cfg predicate of any other shape (`all(…)`, `not(…)`), on an item that isn't a test function, in a
 * `#[cfg_attr]`, an inner `#![cfg]`, a `cfg!` or another macro. A `pdd_refute` set to anything else (a
 * `let pdd_refute = …`) is code.
 */
export function refutedItems(text: string): { items: RefutedItem[]; unsupported: string[] } {
  const { code, literals } = maskRust(text);
  const outer = attributes(code).filter(attribute => !/^#\s*!/.test(code.slice(attribute.start, attribute.end)));
  /** The outer attributes around `attribute` that stand together before one item, only blanks between them. */
  const group = (attribute: (typeof outer)[number]) => {
    const members = [attribute];
    for (let at = outer.indexOf(attribute); at > 0 && !code.slice(outer[at - 1]!.end, outer[at]!.start).trim(); at--) members.unshift(outer[at - 1]!);
    for (let at = outer.indexOf(attribute); at < outer.length - 1 && !code.slice(outer[at]!.end, outer[at + 1]!.start).trim(); at++) members.push(outer[at + 1]!);
    return members;
  };
  const items: RefutedItem[] = [];
  const unsupported: string[] = [];
  const refuse = (at: number, written: string, why: string) =>
    unsupported.push(`line ${lineOf(text, at)}: pdd_refute = ${written} ${why}, where the checks don't read it: write #[cfg(pdd_refute = "<name>")] and #[test] on the refuted test function itself`);
  for (const match of code.matchAll(/\bpdd_refute\s*=/g)) {
    const after = match.index! + match[0].length;
    const literal = literals.find(entry => entry.start >= after);
    const written = literal === undefined || code.slice(after, literal.start).trim() ? undefined : text.slice(literal.start, literal.end);
    const gate = outer.find(attribute => attribute.start <= match.index! && match.index! < attribute.end && /^\s*(?:r#)?cfg\s*\(/.test(attribute.inner));
    if (gate === undefined) {
      if (written !== undefined && /^[bc]?r?#*"/.test(written)) refuse(match.index!, written, "outside an outer #[cfg(…)] attribute");
      continue;
    }
    const shown = written ?? text.slice(after, text.indexOf("\n", after) < 0 ? text.length : text.indexOf("\n", after)).trim();
    // The predicate is this one equality: with the literal blanked, nothing but `cfg(pdd_refute =` and `)`.
    if (written === undefined || !/^\s*(?:r#)?cfg\s*\(\s*pdd_refute\s*=\s*\)\s*$/.test(gate.inner)) {
      refuse(match.index!, shown, "in a cfg predicate that isn't the single equality");
      continue;
    }
    const members = group(gate);
    const last = members[members.length - 1]!;
    const head = /^\s*(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|extern(?:\s*"[^"]*")?|exec|proof|spec|open|closed|default)\s+)*fn\b/.exec(code.slice(last.end));
    const open = head === null ? -1 : code.indexOf("{", last.end + head[0].length);
    if (head === null || open < 0 || !members.some(attribute => /^\s*test\s*$/.test(attribute.inner))) {
      refuse(match.index!, shown, "on an item that isn't a #[test] function");
      continue;
    }
    const raw = /^r(#*)"([^]*)"\1$/.exec(written);
    const plain = /^"([^"\\]*)"$/.exec(written);
    // The function's name is a Rust identifier, which may be any Unicode one (`fn vérifier`).
    const fn = /^\s*(?:r#)?([\p{XID_Start}_]\p{XID_Continue}*)/u.exec(code.slice(last.end + head[0].length))?.[1] ?? "";
    items.push({ name: raw?.[2] ?? plain?.[1] ?? written, fn, start: placeOf(text, members[0]!.start), end: placeOf(text, closingBracket(code, open) - 1) });
  }
  return { items, unsupported };
}

/** A refuted item with the file it is in, by its absolute path. */
export type RefutedPlace = RefutedItem & { file: string };

/**
 * What one run of a refuted test in one test target came to; `absent` when the target doesn't compile the test, so its
 * clean run says nothing of it.
 */
export type RefuteVerdict = { verdict: "rejected" | "absent" | "verified" | "unattributed" | "interrupted"; why: string };

/** A function of a run's VIR log: its Rust name (friendlyName) and where it is declared, its file as rustc names it. */
export type RefuteFunction = { name: string; file: string; line: number; column: number };

/**
 * One run of a refuted test in one test target: its standard output read whole (readVerusRun) and whether the runner
 * kept all of it, its exit status, and the functions Verus's VIR log of the run declares, or undefined when the run
 * wrote no log that can be read; `logRefused` when the run is the one without a VIR log, after the pinned Verus wrote
 * neither results nor a log with it.
 */
export type RefuteRun = { read: Omit<VerusRun, "unread"> & { complete: boolean }; truncated: boolean; exitCode: number | null; functions: readonly RefuteFunction[] | undefined; logRefused?: boolean };

/**
 * The test target a run is of: the package's id as cargo metadata gives it (undefined when it gives none), the cargo
 * target, the target's crate, and the workspace root cargo metadata names, which cargo's and rustc's file names are from.
 */
export type RefuteTarget = { packageId: string | undefined; target: { name: string; kind: string[] }; crate: string; workspace: string; shared?: boolean };

/** Whether two Rust identifiers are one, as rustc reads them: in Unicode's NFC form. */
const sameIdentifier = (a: string, b: string) => a.normalize("NFC") === b.normalize("NFC");

/**
 * What one run of a refuted test, enabled alone in one test target (`at`), came to. Each outcome is bound to the
 * package, the target and the test's own item (`items`, from its first attribute to its closing brace):
 * - Rejected only when all of these hold: the run failed (1 to 125); the Verus document of the target's crate (its
 *   functions named `<crate>::…`) counts an error and no VIR error; and a diagnostic of that package and cargo target,
 *   at the error level, has a primary span whose file, from the workspace root, is the item's file, and whose every
 *   character lies inside the item.
 * - Verified when the run exits 0, that document counts no error, and the one function the run's VIR log declares inside
 *   the item, in its file and named as the test's function, is among the document's functions: the contract allows the
 *   answer the test rules out.
 * - Absent when the run exits 0 with no error and its VIR log declares no such function: the target doesn't compile the
 *   test, so its run says nothing of it.
 * - Interrupted when the run couldn't run (126, 127) or a signal ended it: it judged nothing.
 * Anything else can't be told to be the test's own outcome: output the runner cut short or that can't be read, no VIR
 * log to tell which function is the test, two such functions, a VIR error, an error elsewhere.
 */
export function judgeRefute(run: RefuteRun, at: RefuteTarget, items: readonly RefutedPlace[]): RefuteVerdict {
  const { read, exitCode } = run;
  if (exitCode === null || exitCode >= 126) return { verdict: "interrupted", why: exitCode === null ? "the run was stopped by a signal" : `the run exited ${exitCode}, a program that couldn't run` };
  if (run.truncated) return { verdict: "unattributed", why: "the runner cut its output short, so it can't be read whole" };
  if (!read.complete) return { verdict: "unattributed", why: "its output holds records that can't be read, each shown as UNREAD" };
  const { crate } = at;
  if (at.shared) return { verdict: "unattributed", why: `the run also builds another target of the package whose crate is ${crate}, and Verus's results name a crate, so this target's can't be told apart` };
  const documents = read.records.documents.filter(document => document.functions.some(name => name.startsWith(`${crate}::`)));
  if (documents.length !== 1) return { verdict: "unattributed", why: documents.length ? `Verus wrote ${documents.length} results for ${crate}` : `Verus wrote no results for ${crate}` };
  const document = documents[0]!;
  if (document.virError) return { verdict: "unattributed", why: "Verus stopped at a VIR error" };
  if (exitCode === 0 && document.errors !== 0) return { verdict: "unattributed", why: `the run exits 0 with ${document.errors} error(s)` };
  if (exitCode === 0) {
    if (run.functions === undefined) {
      return { verdict: "unattributed", why: run.logRefused
        ? "the pinned Verus stops with no results when asked for a VIR log of this run (its log can't print some names, such as a non-ASCII identifier), so which of its functions is the test can't be told"
        : "Verus wrote no VIR log that can be read, so which of its functions is the test can't be told" };
    }
    const declared = run.functions.filter(fn => fn.name.startsWith(`${crate}::`) && items.some(item => sameIdentifier(fn.name.split("::").at(-1)!, item.fn)
      && resolve(at.workspace, fn.file) === item.file && atOrBefore(item.start, fn) && atOrBefore(fn, item.end)));
    if (!declared.length) return { verdict: "absent", why: `Verus's VIR log for ${crate} declares no function of the test, so this target doesn't compile it` };
    if (declared.length > 1) return { verdict: "unattributed", why: `Verus's VIR log for ${crate} declares ${declared.length} functions of the test's name inside it` };
    const own = declared[0]!.name;
    return document.functions.includes(own) ? { verdict: "verified", why: "Verus verifies it" } : { verdict: "unattributed", why: `Verus's results for ${crate} don't list ${own}` };
  }
  if (document.errors === 0) return { verdict: "unattributed", why: `the run exits ${exitCode} with no verification error` };
  if (at.packageId === undefined) return { verdict: "unattributed", why: "cargo metadata gives the package no id, so its diagnostics can't be told from another package's" };
  const inside = read.records.diagnostics.some(diagnostic => diagnostic.level === "error" && diagnostic.packageId === at.packageId && diagnostic.target.name === at.target.name && diagnostic.target.kind.join() === at.target.kind.join()
    && diagnostic.spans.some(span => span.primary && items.some(item => resolve(at.workspace, span.file) === item.file
      && atOrBefore(item.start, { line: span.lineStart, column: span.columnStart }) && atOrBefore({ line: span.lineEnd, column: span.columnEnd }, item.end))));
  return inside ? { verdict: "rejected", why: "Verus rejects it, as it must" } : { verdict: "unattributed", why: `${document.errors} verification error(s), none of them inside the refuted test` };
}

/**
 * The test targets of a package whose refuted tests Verus runs, one at a time: its library's and each binary's unit
 * tests, and each integration test. `shared` is whether the run builds another target of the package whose crate has the
 * same name: a binary's or an integration test's run also builds the library, and an integration test's builds each
 * binary, and Verus's results name a crate, never a target, so those of two crates of one name can't be told apart.
 */
export function refuteTargets(entry: CargoPackage): { target: { name: string; kind: string[]; src_path?: string }; crate: string; flags: string[]; shared: boolean }[] {
  const isLib = (target: { kind: string[] }) => target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind));
  const all = entry.targets ?? [];
  const sharedWith = (target: { kind: string[]; name: string }, kinds: (other: { kind: string[] }) => boolean) =>
    all.some(other => other !== target && kinds(other) && crateNameOf(other.name) === crateNameOf(target.name));
  return [...all]
    .sort((a, b) => Number(isLib(b)) - Number(isLib(a)))
    .flatMap(target =>
      isLib(target) ? [{ target, crate: crateNameOf(target.name), flags: ["--lib", "--profile", "test"], shared: false }]
        : target.kind.includes("bin") ? [{ target, crate: crateNameOf(target.name), flags: ["--bin", target.name, "--profile", "test"], shared: sharedWith(target, isLib) }]
        : target.kind.includes("test") ? [{ target, crate: crateNameOf(target.name), flags: ["--test", target.name], shared: sharedWith(target, other => isLib(other) || other.kind.includes("bin")) }] : []);
}

/**
 * The order of what a refuted test's runs came to, best first: a later one is what the test came to over all its runs.
 * A target that doesn't compile the test says nothing of it, so a test every target leaves out can't be judged.
 */
const verdictOrder: RefuteVerdict["verdict"][] = ["rejected", "absent", "interrupted", "unattributed", "verified"];

/**
 * Each refuted test of `items` enabled alone in each test target of the package `entry` at `crate`, until one target's
 * run rejects it (judgeRefute): its lines and problems as the account prints them, and what the runs came to over all
 * the tests: refuted when Verus rejected each; else verified when it verified one in a target that compiles it; else
 * unattributed when one's failure can't be told to be its own, or no target compiles one; else interrupted. A test runs
 * first in the target whose root file holds it, where it is compiled, then in each other target in refuteTargets'
 * order; the order changes only how many runs it takes, since the first rejection ends the test's runs and the other
 * outcomes count by verdictOrder whatever their order. `targetDir`, when given, is where cargo builds, cleaned of the
 * package before each run; else cargo builds where its environment says.
 */
export async function refuteRuns(ledger: TrustLedger, crate: string, entry: CargoPackage, items: readonly RefutedPlace[], run: RunCommand, workspace: string, show: (path: string) => string, targetDir?: string): Promise<{ lines: string[]; problems: string[]; outcome: "refuted" | Exclude<RefuteVerdict["verdict"], "rejected" | "absent"> }> {
  const lines: string[] = [];
  const problems: string[] = [];
  let outcome: Exclude<RefuteVerdict["verdict"], "absent"> = "rejected";
  const targets = refuteTargets(entry);
  lines.push(...refutedObligations(ledger, items, show));
  for (const name of [...new Set(items.map(item => item.name))].sort()) {
    const unusable = refuteNameProblem(name);
    if (unusable !== undefined) {
      problems.push(unusable);
      if (verdictOrder.indexOf("unattributed") > verdictOrder.indexOf(outcome)) outcome = "unattributed";
      continue;
    }
    // Under --cfg pdd_refute="<name>" every item so gated changes: a name on two tests can't tell whose error it is.
    const named = items.filter(item => item.name === name);
    if (named.length > 1) {
      problems.push(`REFUTE NAME "${name}" names ${named.length} refuted tests (${named.map(item => `${printedPath(relative(crate, item.file))} line ${item.start.line}`).join(", ")}): give each its own name, so Verus's error can be told to be one test's`);
      if (verdictOrder.indexOf("unattributed") > verdictOrder.indexOf(outcome)) outcome = "unattributed";
      continue;
    }
    const key = refuteKey(show(named[0]!.file), name);
    const reported: string[] = [];
    /** The runs whose output wasn't read whole (a record that can't be read, or cut short): with one, no outcome of the test's runs is taken as whole. */
    const partialRuns: string[] = [];
    let found: RefuteVerdict["verdict"] | undefined;
    const holdsTest = (entry: { target: { src_path?: string } }) => entry.target.src_path !== undefined && named.some(item => resolve(entry.target.src_path!) === item.file);
    for (const { target, crate: crateName, flags, shared } of [...targets.filter(holdsTest), ...targets.filter(entry => !holdsTest(entry))]) {
      const dir = targetDir === undefined ? [] : ["--target-dir", targetDir];
      // In the C locale, as the reader reads what the tools print.
      const verify = async (verusArgs: readonly string[], functions?: () => Promise<RefuteFunction[] | undefined>): Promise<RefuteRun> => {
        if (targetDir !== undefined) await run(["cargo", "clean", "-p", entry.name, "--target-dir", checkedAgain(targetDir)], { cwd: crate });
        const result = await run(["cargo", "verus", "verify", ...dir, "--fwd-verus-args-to", "roots", "-p", entry.name, ...flags, "--message-format=json", "--", "--cfg", `pdd_refute="${name}"`, "--output-json", ...verusArgs], { cwd: crate, env: { LC_ALL: "C" } });
        // Each record of its output the reader can't read is the ledger's, a line of its own, never dropped or folded.
        const read = ledger.readWhole(readVerusRun(result.stdout), `${flags.join(" ")} run of ${name}`, lines);
        return { read, truncated: result.stdout_truncated === true, exitCode: result.exit_code, functions: await functions?.() };
      };
      /** The run with a VIR log of its own, which tells which function is the test. */
      const logged = async (): Promise<RefuteRun> => {
        const logs = await mkdtemp(join(tmpdir(), "pdd-kit-verus-refute-"));
        try {
          return await verify(["--log", "vir", "--log-dir", logs], () => readFile(join(logs, "crate.vir"), "utf8")
            .then(text => readVirLog(text).functions.map(fn => ({ name: friendlyName(fn.path), file: fn.span.file, line: fn.span.line, column: fn.span.column ?? 1 })))
            .catch(() => undefined));
        } finally {
          await rm(logs, { recursive: true, force: true });
        }
      };
      // A run whose output held a record the reader can't read (an UNREAD line, from the ledger), or that the runner cut
      // short (an INCOMPLETE line), wasn't read whole.
      const unread = (run: RefuteRun) => {
        if (run.truncated) lines.push(ledger.incomplete(`INCOMPLETE ${flags.join(" ")} run of ${name}: the runner cut its output short, so it wasn't read whole`));
        if (!run.read.complete || run.truncated) partialRuns.push(flags.join(" "));
      };
      let ran = await logged();
      unread(ran);
      // The pinned Verus's VIR printer stops on a name it can't print (a non-ASCII identifier) before it verifies
      // anything: the run fails with no log and no verification error counted. It runs once more without the log: its
      // error spans still tell a rejection, and a clean run is then one no function can be told to be the test of.
      const counted = ran.read.records.documents.some(document => document.errors > 0 && document.functions.some(fn => fn.startsWith(`${crateName}::`)));
      if (ran.functions === undefined && !counted && !ran.truncated && ran.exitCode !== null && ran.exitCode > 0 && ran.exitCode < 126) {
        ran = { ...await verify([]), logRefused: true };
        unread(ran);
      }
      const verdict = judgeRefute(ran, { packageId: entry.id, target, crate: crateName, workspace, shared }, named);
      if (verdict.verdict === "rejected") {
        found = "rejected";
        break;
      }
      reported.push(`${flags.join(" ")}: ${verdict.why}`);
      if (found === undefined || verdictOrder.indexOf(verdict.verdict) > verdictOrder.indexOf(found)) found = verdict.verdict;
    }
    // A rejection in one target doesn't make up for a run whose output couldn't be read whole: the test isn't refuted,
    // as its UNREAD and INCOMPLETE lines already fail the account.
    // Only Verus's rejection of a test whose runs were read whole is its evidence; without it, its obligation counts.
    if (found === "rejected" && partialRuns.length) {
      lines.push(`NOT REFUTED ${name}: Verus rejects it inside the test, but the output of its ${partialRuns.join(", ")} run couldn't be read whole (an UNREAD or INCOMPLETE line above), so its runs weren't read whole`);
      found = "unattributed";
    } else if (found === "rejected") {
      ledger.evidence("refuted", key, `Verus rejects it inside the test`);
      lines.push(`refuted    ${name}  (Verus rejects it, as it must)`);
    } else lines.push(`NOT REFUTED ${name}: with --cfg pdd_refute="${name}" Verus rejects it inside the test in no test target (${reported.join("; ") || "the package has none"}), so the contract allows the answer this test was written to rule out, or its failure can't be told to be the test's`);
    const came = found === undefined || found === "absent" ? "unattributed" : found;
    if (verdictOrder.indexOf(came) > verdictOrder.indexOf(outcome)) outcome = came;
  }
  return { lines, problems, outcome: outcome === "rejected" ? "refuted" : outcome };
}

/** A refuted test's key: its file, as the account shows it, and its name, which only it has in the crate (refuteRuns refuses two). */
const refuteKey = (file: string, name: string) => `${file}::${name}`;

/**
 * The obligations of a crate's refuted tests (`items`): each test the checks can run, its name a Rust identifier that
 * only it has, is an obligation of its file, as the account shows it (`show`), keyed by refuteKey, which only Verus's
 * rejection inside the test, in runs read whole, is evidence of (refuteRuns). Each file that holds a refuted test is a
 * source of the account; one whose tests are all refused by name counts as no obligation came from it. Gives back the
 * lines to print.
 */
function refutedObligations(ledger: TrustLedger, items: readonly RefutedPlace[], show: (path: string) => string): string[] {
  const lines: string[] = [];
  for (const file of [...new Set(items.map(item => item.file))].sort()) ledger.source(show(file));
  for (const name of [...new Set(items.map(item => item.name))].sort()) {
    const named = items.filter(item => item.name === name);
    if (refuteNameProblem(name) !== undefined || named.length > 1) continue;
    const from = show(named[0]!.file);
    const unknown = ledger.obligation(from, "refuted", refuteKey(from, name), `${from}:${named[0]!.start.line}`);
    if (unknown !== undefined) lines.push(unknown);
  }
  return lines;
}

/**
 * Why Verus can't be run with the refuted test `name` (a `pdd_refute = "<name>"`), or undefined when it can: the name is
 * a Rust identifier, ASCII letters, digits and _, not starting with a digit, so `--cfg pdd_refute="<name>"` reads it as
 * written, as one argument or one shell word.
 */
export const refuteNameProblem = (name: string): string | undefined => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? undefined
  : `REFUTE NAME ${JSON.stringify(name)}: a refuted test's name in #[cfg(pdd_refute = "<name>")] must be a Rust identifier (ASCII letters, digits and _, not starting with a digit), so Verus reads --cfg pdd_refute="<name>" as written: rename it`;

/**
 * Each proof-oriented test of the crate (a `#[test]` the verifier proves, marked `pdd_spot`) verified in every test
 * target the package has (its library's and each binary's unit tests, `--profile test`, and each integration test),
 * one at a time with `--log vir`, so the trust items in test code join the account and an `assume` there fails it as
 * anywhere; and each refuted one (`#[cfg(pdd_refute = "<name>")]`, off by default) enabled alone, which Verus must
 * reject in some test target: a refuted test that verifies means the contract allows an answer it was meant to rule out.
 */
async function proofTests(ledger: TrustLedger, crate: string, entry: CargoPackage, sources: readonly Source[], run: RunCommand, verusVersion: string, metadata: CargoMetadata, show: (path: string) => string): Promise<{ lines: string[]; problems: string[]; items: TrustItem[]; complete: boolean; verified: CheckedFunction[] }> {
  const packageName = entry.name;
  const refuted = sources.map(source => ({ source, ...refutedItems(source.text) }));
  const unsupported = refuted.flatMap(({ source, unsupported: lines }) => lines.map(line => `REFUTE FORM ${printedPath(source.path)} ${line}`));
  const gated = refuted.flatMap(({ source, items: found }) => found.map(item => ({ ...item, file: source.path })));
  const refutes = [...new Set(gated.map(item => item.name))].sort();
  if (!refutes.length && !unsupported.length && !sources.some(source => /\bpdd_spot\b/.test(source.text))) return { lines: [], problems: [], items: [], complete: true, verified: [] };
  const isLib = (target: { kind: string[] }) => target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind));
  const testTargets = [...entry.targets ?? []]
    .sort((a, b) => Number(isLib(b)) - Number(isLib(a)))
    .flatMap(target =>
      isLib(target) ? [{ name: crateNameOf(target.name), flags: ["--lib", "--profile", "test"] }]
        : target.kind.includes("bin") ? [{ name: crateNameOf(target.name), flags: ["--bin", target.name, "--profile", "test"] }]
        : target.kind.includes("test") ? [{ name: crateNameOf(target.name), flags: ["--test", target.name] }] : []);
  const lines: string[] = [];
  const problems: string[] = [...unsupported];
  const items: TrustItem[] = [];
  /** Each function whose body a test target's run checked, with no error and its log read: its file, read from the crate, where it starts, and its name. */
  const verified: CheckedFunction[] = [];
  let complete = true;
  for (const { name, flags } of testTargets) {
    // Each test build's run is a target that must verify too: its crate verified whole, whatever SPOT it holds.
    const label = `${packageName} ${flags.join(" ")}`;
    const unknownTarget = targetObligation(ledger, label);
    if (unknownTarget !== undefined) lines.push(unknownTarget);
    const account = settled(ledger, await targetAccount(crate, packageName, name, flags, run, verusVersion, accountTarget(crate, metadata), [], projectRootOf(crate), metadata));
    lines.push(...account.lines);
    problems.push(...account.problems ?? []);
    if (account.items === undefined) complete = false;
    else items.push(...account.items);
    // A run that shows each crate it builds verified whole (see verifiedWhole) shows the bodies its log says Verus checked
    // verified. Each function's name is as Rust code names it: Verus's path may add a disambiguator (`vdis%1%spot_x`).
    if (verifiedWhole(account, flags, entry)) {
      ledger.evidence("verified", label, `Verus's run of ${label}`);
      for (const fn of account.checked ?? []) {
        const file = resolveFile(fn.file, crate, projectRootOf(crate));
        if (file !== undefined) verified.push({ ...fn, file });
      }
    }
    if (account.exit !== 0 || account.errors !== 0) problems.push(`SPOTS FAIL ${packageName} ${flags.join(" ")}: with its tests compiled, the crate doesn't verify, so a proof-oriented test's answer doesn't follow from the contracts: ${printedTail(lastChars(account.output.trim(), 800))}`);
  }
  if (gated.length) {
    const refuted = await refuteRuns(ledger, crate, entry, gated, run, metadata.workspace_root ?? crate, show, accountTarget(crate, metadata));
    lines.push(...refuted.lines);
    problems.push(...refuted.problems);
  }
  return { lines, problems, items, complete, verified };
}

/**
 * The proof-oriented tests the sources mark, each a function whose doc comment opens `/// pdd_spot`: the file, the
 * function's name and the line its doc comment is on; or, for a mark with no function after it, that line, `refused`.
 */
export function spotsIn(source: Source): ({ file: string; name: string; line: number; at: { line: number; column: number } } | { refused: number })[] {
  const spots: ({ file: string; name: string; line: number; at: { line: number; column: number } } | { refused: number })[] = [];
  // The code with each attribute blanked, nested brackets and all: only attributes, other comments and a function's
  // qualifiers stand between the mark and its function.
  // In UTF-16 code units, as the attribute ranges and comment offsets count; only the column is counted in characters.
  const blank = source.code.split("");
  for (const attribute of attributes(source.code)) blank.fill(" ", attribute.start, attribute.end);
  const code = blank.join("");
  for (const comment of source.comments) {
    if (!/^\/\/\/\s*pdd_spot\b/.test(comment.text.trim())) continue;
    // A function's head as refutedItems reads one, its name any Unicode identifier, raw (`r#type`) or not.
    const fn = /^(\s*)(?:(pub(?:\s*\([^)]*\))?)\s+)?((?:(?:const|async|unsafe|extern(?:\s*"[^"]*")?|exec|proof|spec|open|closed|default)\s+)*)fn\s+(?:r#)?([\p{XID_Start}_]\p{XID_Continue}*)/u.exec(code.slice(comment.end));
    if (fn === null) spots.push({ refused: comment.line });
    else {
      // Where its declaration starts, past its attributes, as Verus's log places a function: at its visibility; with none,
      // at its first Rust qualifier (const, async, unsafe, extern, default), or at `fn`, past Verus's own exec, proof,
      // spec, open or closed. Its line, and its column in characters from 1.
      const rust = /\b(?:const|async|unsafe|extern|default)\b/.exec(fn[3]!);
      const start = comment.end + fn[1]!.length + (fn[2] !== undefined ? 0 : rust !== null ? rust.index : fn[3]!.length);
      const before = source.text.slice(0, start).split("\n");
      spots.push({ file: source.path, name: fn[4]!.normalize("NFC"), line: comment.line, at: { line: before.length, column: [...before.at(-1)!].length + 1 } });
    }
  }
  return spots;
}

/** A SPOT's key: its file, the line and column its declaration starts at, and its name, so no other item of its file can stand for it. */
const spotKey = (file: string, line: number, column: number, name: string) => `${file}:${line}:${column}::${name}`;

/**
 * The obligations of the proof-oriented tests in a package's sources: each SPOT, keyed by its file, as the account
 * shows it, the line and column its declaration starts at and its name (see spotKey), which only a test target's run
 * that checked its body, with no error and its log read, is evidence of. A SPOT no test target compiles, or one outside
 * verus!, which Verus never verifies, stays unproved. Each file that marks one is a source of the account. Gives back
 * the lines to print, and the keys of the SPOTs.
 */
function spotObligations(ledger: TrustLedger, sources: readonly Source[], show: (path: string) => string): { lines: string[]; keys: Set<string> } {
  const lines: string[] = [];
  const keys = new Set<string>();
  for (const source of sources) {
    const spots = spotsIn(source);
    // Each file by its path from the crate, with `/` between names on every system, as the account shows it.
    const from = show(source.path);
    if (spots.length) ledger.source(from);
    for (const spot of spots) {
      if ("refused" in spot) {
        lines.push(ledger.refusal(`SPOT FORM  ${from}:${spot.refused}  a /// pdd_spot doc line that no function follows, so no proof-oriented test is there for Verus to verify`));
        continue;
      }
      const key = spotKey(show(spot.file), spot.at.line, spot.at.column, spot.name);
      keys.add(key);
      const unknown = ledger.obligation(from, "spot", key, `${show(spot.file)}:${spot.line}`);
      if (unknown !== undefined) lines.push(unknown);
    }
  }
  return { lines, keys };
}

/** The `-C` keys of rustflags that change only how code is generated or which warnings rustc gives, never what it compiles. */
const codegenKeys = new Set(["target-cpu", "opt-level", "debuginfo", "codegen-units", "split-debuginfo", "strip", "force-frame-pointers", "incremental", "lto"]);

/**
 * The keys of a cargo profile that change only how code is generated, as {@link codegenKeys} does, and `overflow-checks`
 * when it keeps them on: any other (`panic`, `rpath`, `debug-assertions`, overflow checks off) changes how the code runs.
 */
const profileKeys = new Set(["inherits", "opt-level", "debug", "split-debuginfo", "strip", "codegen-units", "incremental", "lto", "trim-paths"]);

/**
 * Whether a link argument only picks a standard linker or one of its plain options: any other can put other code in the
 * shipped binary at link time (`-Wl,--wrap=f`, `--defsym`, a linker script, an object or an archive on the link line).
 */
const plainLinkArg = (arg: string) => /^(?:-fuse-ld=(?:lld|mold|gold|bfd)|-Wl,-O1|-Wl,--as-needed|-Wl,-z,(?:relro|now)|-Wl,--compress-debug-sections=[a-z-]+|-Wl,--build-id(?:=[a-z0-9]+)?)$/.test(arg);

/** Whether a linker is a standard one named bare, as PATH finds it, and no path to a program of the project's or anyone's. */
const plainLinker = (linker: string) => /^(?:cc|gcc|clang(?:-\d+)?|ld\.lld|mold|lld-link|rust-lld|link)(?:\.exe)?$/i.test(linker);

/**
 * The programs the build runs by their names, which PATH finds: cargo, rustup and the toolchain it proxies, a C compiler
 * and the linker (the default `cc` or `link.exe`, a configured one, the `ld.<name>` of `-fuse-ld`), and Verus, its
 * driver and its solver.
 */
const toolchainProgram = /^(?:cc|c\+\+|gcc|g\+\+|clang(?:\+\+)?(?:-\d+)?|ld(?:\..+)?|lld(?:-link)?|ld64\.lld|mold|collect2|as|ar|link|rust-lld|cargo(?:-.+)?|rustc|rustdoc|rustup|verus|rust_verify|z3)$/i;

/**
 * Why the rustflags `flags` can make rustc compile other code than cargo metadata shows, each flag that can, named with
 * where it was set (`where`, given the flag's index), or nothing when every one is a lint flag (`-D`, `-W`, `-A`, `-F`,
 * `--cap-lints`), a `-C` key that changes only code generation (`target_cpu` as `target-cpu`), or a plain link argument
 * or linker (see plainLinkArg, plainLinker).
 */
function rustflagProblems(flags: readonly string[], where: (index: number) => string, label = "CONFIG"): string[] {
  const problems: string[] = [];
  let first = 0;
  const refuse = (flag: string, why: string) => problems.push(`BUILD ${label} ${where(first)}: \`${flag}\` ${why}, so what Verus checked may not be what rustc builds or what ships`);
  for (let at = 0; at < flags.length; at++) {
    first = at;
    const flag = flags[at]!;
    const lint = /^(?:-[DWAF]|--(?:deny|warn|allow|forbid|cap-lints))(=?)(.*)$/.exec(flag);
    if (lint) {
      if (lint[1] === "" && lint[2] === "") at++;
      continue;
    }
    const codegen = /^(?:-C|--codegen)(=?)(.*)$/.exec(flag);
    if (codegen === null) {
      // An option given its value as the next word, `--cfg evil` or `-L dir`, is one flag.
      const shown = /^(?:-[A-Za-z]|--[a-z-]+)$/.test(flag) && flags[at + 1] !== undefined && !flags[at + 1]!.startsWith("-") ? `${flag} ${flags[++at]}` : flag;
      refuse(shown, /^--extern|^-L|^--sysroot|^--cfg|^-Z/.test(flag) ? "hands rustc a crate, a search path, a standard library, a cfg or an unstable option cargo metadata doesn't show" : "is a flag that can change what rustc compiles");
      continue;
    }
    const option = codegen[1] === "" && codegen[2] === "" ? flags[++at] ?? "" : codegen[2]!;
    const [written, value = ""] = option.split(/=(.*)/s) as [string, string?];
    const key = written.replaceAll("_", "-");
    if (codegenKeys.has(key)) continue;
    if (key === "link-arg" && plainLinkArg(value)) continue;
    if (key === "link-args" && value.split(/\s+/).filter(Boolean).every(plainLinkArg)) continue;
    if (key === "linker" && plainLinker(value)) continue;
    refuse(`-C ${option}`, key === "link-arg" || key === "link-args" ? "can put other code in the binary at link time" : key === "linker" ? "links with a program other than a standard linker" : "changes what rustc compiles, or how it behaves at run time");
  }
  return problems;
}

/**
 * The variables the account's own commands take from the caller's environment, and nothing more: where the user's home
 * and Rust's homes are and which of its toolchains runs (RUSTUP_TOOLCHAIN, as the build that ships runs it; buildConfigProblems
 * checks where it really is), the locale, the temporary folder, Windows' own, and the network's (a proxy, certificates, a
 * registry's token), which change no byte of a locked crate. PATH is rebuilt and VERUS_Z3_PATH set (see buildEnvironment).
 */
const passedVariables = /^(?:HOME|USER|LOGNAME|USERNAME|LANG|TMPDIR|TMP|TEMP|SystemRoot|SYSTEMROOT|SystemDrive|windir|ComSpec|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|ProgramData|ProgramFiles|ProgramFiles\(x86\)|ProgramW6432|CommonProgramFiles|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|OS|HTTPS?_PROXY|https?_proxy|NO_PROXY|no_proxy|SSL_CERT_FILE|SSL_CERT_DIR|SSH_AUTH_SOCK|CARGO_HOME|RUSTUP_HOME|RUSTUP_TOOLCHAIN|CARGO_REGISTRY_TOKEN|CARGO_REGISTRIES_[A-Z0-9_]+_TOKEN|CARGO_(?:HTTP|NET)_[A-Z0-9_]+)$/;

export function rustToolchainReady(home: string, toolchain: string): boolean {
  const root = join(home, "toolchains", toolchain);
  return !root.includes(delimiter) && ["cargo", "rustc", "rustdoc"].every(name => onPath(name, { PATH: join(root, "bin") }) !== undefined)
    && ["core", "std"].every(name => existsSync(join(root, "lib", "rustlib", "src", "rust", "library", name, "src", "lib.rs")));
}

export function archivedRust(dir: string, toolchain: string) {
  const bin = join(dir, "bin");
  const home = join(dir, "rustup");
  try {
    const build = JSON.parse(readFileSync(join(dir, "pdd-kit-build.json"), "utf8"));
    if (build.tool !== "rust" || build.platform !== hostPlatform() || build.version !== toolchain.split("-")[0]) return undefined;
    if (!rustToolchainReady(home, toolchain) || !["rustup", "cargo", "rustc", "rustdoc"].every(name => onPath(name, { PATH: bin }) !== undefined)) return undefined;
    return { bin, env: { RUSTUP_HOME: home, RUSTUP_TOOLCHAIN: toolchain, RUSTUP_AUTO_INSTALL: "0" } };
  } catch {
    return undefined;
  }
}

/**
 * A verus on PATH the account refuses to run: where it really is, the file PATH names, and why, as a person reads it. The
 * account keeps it as it is, beside the problem line that prints it, so missingVerus never reads a path back out of text.
 */
type RefusedVerus = { found: string; file: string; reason: string };

/**
 * The environment a crate's account runs in, and what in the caller's environment `env` would make the build that ships
 * there other than what Verus checked (see the trust boundary at the top of this module). `env` in the result is the
 * whole environment of every command the account runs (see accountRunner): only {@link passedVariables}; PATH with only
 * the caller's folders that are trusted (trustedFolders), never one in the project or the
 * temporary folder (`untrusted`, where committed files and a run's own copies are); and VERUS_Z3_PATH naming the Z3
 * beside the Verus that PATH finds, the real program with its links followed. So nothing else the caller has (a Z3 of its
 * own, a loader, compiler or linker search path, flags, a program of its own) reaches cargo, rustc, Verus, Z3 or the
 * linker. The problems are what the build that ships, in the caller's environment, would run otherwise: each program it
 * runs by name (see toolchainProgram) that the caller's PATH finds, with its links followed, outside the trusted folders,
 * or in a folder of the project or the temporary folder, as the folder PATH names or the program it links to, with no
 * exemption; CARGO_HOME or RUSTUP_HOME in the project; a VERUS_Z3_PATH naming another Z3; and each variable that hands
 * rustc, a C compiler, the linker or the loader other code, flags or programs.
 */
export function buildEnvironment(crate: string, verusVersion: string, env: Readonly<Record<string, string | undefined>> = process.env, platform: NodeJS.Platform = process.platform): { env: Record<string, string>; untrusted: string[]; trusted: string[]; problems: string[]; lines: string[]; refused: RefusedVerus[] } {
  const problems: string[] = [];
  const refused: RefusedVerus[] = [];
  const lines: string[] = [];
  const windows = platform === "win32";
  // The caller's temporary folder, as os.tmpdir() reads it from the environment.
  const temporary = (windows ? env.TEMP || env.TMP : env.TMPDIR || env.TMP || env.TEMP) || tmpdir();
  const untrusted = [...new Set([projectRootOf(crate), crate, temporary].map(realPath))];
  const inside = (folder: string) => under(folder, untrusted);
  const trusted = trustedFolders(env, platform).filter(folder => !inside(folder));
  const isTrusted = (file: string) => under(file, trusted) && !inside(file);
  const tools = env.PDD_KIT_TOOLS_HOME?.trim() || join(env.HOME || env.USERPROFILE || homedir(), ".pdd-kit", "tools");
  const release = realPath(join(tools, "verus", verusVersion, ".verus", `verus-${verusBundleName(platform)}`));
  const rust = isTrusted(release) ? accountRust(tools, release) : undefined;
  if (rust && !inside(rust.bin) && !inside(rust.env.RUSTUP_HOME)) trusted.push(rust.bin, rust.env.RUSTUP_HOME);
  const pathName = Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH";
  const entries = (env[pathName] ?? "").split(delimiter);
  // Each program the build runs by name, as each program that starts one finds it. On POSIX every one of them (execvp,
  // posix_spawnp, Rust's Command, Node's child_process, a shell) runs the first executable file of that name on PATH. On
  // Windows they don't agree: Rust's Command takes `<name>.exe` only, cmd and PowerShell take PATHEXT's extensions in its
  // order (PowerShell `.ps1` too), Node's child_process `.com` or `.exe`, and cmd and Node look in the current folder,
  // the crate's, before PATH. So on Windows every file any of them could take there is held to it, wherever on PATH.
  const fix = (folder: string) => `install it under ${trusted.map(printedPath).join(", ")}, or take ${printedPath(folder)} off PATH`;
  // On Windows cmd and Node look in the current folder, the crate's, before PATH: what is there runs whatever PATH says.
  const inCrate = (program: string, found: string, as: string) => `BUILD ENV PATH: ${program} is ${printedPath(found)}${as}, in the crate's own folder, which cmd and Node search before PATH on Windows, so the build that ships here may not be what Verus checked: remove it from the crate's folder`;
  const seen = new Set<string>();
  const kept: string[] = [];
  const reported = new Set<string>();
  for (const entry of windows ? [undefined, ...entries] : entries) {
    // An empty or relative entry is the current folder's, the crate's; on Windows the crate's is searched first.
    const folder = entry === undefined ? crate : entry && isAbsolute(entry) ? entry : resolve(crate, entry || ".");
    const named = entry || "the empty entry";
    const real = realPath(folder);
    // Where the folder really is: the account runs its commands in several folders, where a relative entry, or one a link
    // leads elsewhere later, would name another.
    if (entry !== undefined && isTrusted(real)) kept.push(real);
    for (const { name, program: written } of programsIn(folder, env, platform)) {
      // Windows compares names without case. Elsewhere a filesystem may too (macOS's APFS as it comes), and what a folder
      // holds can't be asked which, since the folder may be the attacker's: so a name in any case is the program's, in a
      // folder that isn't trusted (refusing one that nothing runs costs a rename), and in a trusted one, where a name in
      // another case runs only where the filesystem ignores case, it is held to where it really is, apart from the order.
      const program = written.toLowerCase();
      const variant = !windows && written !== program && isTrusted(real);
      if (!toolchainProgram.test(program) || (!windows && !variant && seen.has(program))) continue;
      const file = join(folder, name);
      const found = realPath(file);
      if (!existsSync(found) || !statSync(found).isFile()) continue;
      if (!windows) {
        // A file it can't execute is skipped, and the next one on PATH runs.
        try {
          accessSync(file, constants.X_OK);
        } catch {
          continue;
        }
        if (!variant) seen.add(program);
      }
      const as = found === file ? "" : ` (${printedPath(file)})`;
      // The folder PATH names and the program it gives, each where it really is: a link elsewhere is as trusted as the
      // folder it sits in, which can point it at anything later, and the account's own PATH keeps only trusted folders.
      const problem = entry === undefined ? inCrate(program, found, as)
        : inside(real) || inside(found) ? `BUILD ENV PATH: ${program} is ${printedPath(found)}${as}, in a folder of the project or the temporary folder, so the build that ships here may not be what Verus checked: ${fix(named)}`
        : !isTrusted(real) || !isTrusted(found) ? `BUILD ENV PATH: ${program} is ${printedPath(found)}${as}, outside the folders the system, the Rust toolchain and PDD Kit install programs in, so the build that ships here may not be what Verus checked: ${fix(named)}`
        : undefined;
      if (problem !== undefined && !reported.has(problem)) {
        reported.add(problem);
        problems.push(problem);
        if (entry !== undefined && /^verus(?:\.exe)?$/i.test(program)) refused.push({ found, file, reason: inside(real) || inside(found) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in" });
      }
    }
  }
  // Whether a program `folder` gives that a lookup would run, the first time its name appears (`taken`), really is
  // somewhere not trusted. Each name as written: a lookup that keeps case runs the first file of exactly that name, and
  // one that doesn't may run any of them, so each is held to it the first time it appears. On Windows, where a starter
  // may take any of a name's files, every one of them is.
  // Verus starts the programs beside its own root itself, never through PATH: rust_verify, and z3 and cvc5 unless
  // VERUS_Z3_PATH and VERUS_CVC5_PATH name others (source/verus/src/main.rs at the pinned release). Its root is the folder
  // of the program as it runs, after one link followed as it follows one (a relative one from the working folder, the
  // crate's), and, to hold every reading to it, the folder it really is in.
  const besideVerus = (file: string) => {
    const roots = new Set([dirname(realPath(file))]);
    try {
      if (lstatSync(file).isSymbolicLink()) {
        const target = readlinkSync(file);
        roots.add(dirname(isAbsolute(target) ? target : resolve(crate, target)));
        roots.add(dirname(resolve(dirname(file), target)));
      }
    } catch {
      // Not a link it can read: its real folder is the root.
    }
    return [...roots].flatMap(root => ["rust_verify", "z3", "cvc5"].map(name => join(root, windows ? `${name}.exe` : name)));
  };
  // Every program of the folder is looked at, so a Verus whose own rust_verify, z3 or cvc5 isn't trusted is refused even
  // when another program before it in the folder already isn't trusted.
  const runsUntrusted = (folder: string, taken: Set<string>) => programsIn(folder, env, platform).map(({ name, program: written }) => {
    if (!toolchainProgram.test(written.toLowerCase()) || (!windows && taken.has(written))) return false;
    const file = join(folder, name);
    const found = realPath(file);
    if (!existsSync(found) || !statSync(found).isFile()) return false;
    if (!windows) {
      try {
        accessSync(file, constants.X_OK);
      } catch {
        return false;
      }
      taken.add(written);
    }
    if (!isTrusted(found)) return true;
    // A Verus whose own rust_verify, z3 or cvc5 isn't trusted is as untrusted as they are: it would start them itself.
    if (written.toLowerCase() !== "verus") return false;
    const beside = besideVerus(file).find(path => existsSync(path) && !isTrusted(realPath(path)));
    if (beside === undefined) return false;
    const real = realPath(beside);
    const problem = `BUILD ENV PATH: verus is ${printedPath(found)}${found === file ? "" : ` (${printedPath(file)})`}, whose ${printedPath(basename(beside))} beside it, ${printedPath(real)}, is ${inside(real) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}, so the build that ships here may not be what Verus checked: install Verus in pdd-kit's tools folder with its own ${printedPath(basename(beside))}`;
    if (!problems.includes(problem)) {
      problems.push(problem);
      refused.push({ found, file, reason: `whose ${printedPath(basename(beside))} beside it, ${printedPath(real)}, is ${inside(real) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}` });
    }
    return true;
  }).some(Boolean);
  // Fail closed: a trusted folder holding a program the account's own PATH would run that really is somewhere not trusted
  // (a link into the project, say) leaves that PATH, and what PATH runs is found again, so no command the account runs
  // ever starts a program that isn't trusted, even before the refusal above fails the account.
  for (let dropped = true; dropped;) {
    dropped = false;
    const taken = new Set<string>();
    for (const folder of kept) {
      if (!runsUntrusted(folder, taken)) continue;
      kept.splice(kept.indexOf(folder), 1);
      dropped = true;
      break;
    }
  }
  const clean: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) if (value !== undefined && passedVariables.test(name)) clean[name] = value;
  const hostPath = kept.join(delimiter);
  const hostRust = env.RUSTUP_HOME || env.RUSTUP_TOOLCHAIN || (hostPath && ["cargo", "rustc", "rustup"].some(name => onPath(name, { PATH: hostPath }, platform)));
  if (rust && !hostRust && isTrusted(rust.env.RUSTUP_HOME) && [rust.bin, rust.toolchainBin].every(folder => isTrusted(folder) && !runsUntrusted(folder, new Set()))) {
    kept.unshift(rust.bin);
    Object.assign(clean, rust.env);
  }
  // With no verus on that PATH, the pinned release in pdd-kit's tools folder, where pdd-kit's own install and the documented
  // one put it, goes first on it when it really is in a trusted folder and every program in it is: so neither a CI job nor
  // a shell has to put it on PATH, and nothing from it runs before that is known.
  if (onPath("verus", { PATH: kept.join(delimiter), PATHEXT: cleanPathExtensions }, platform) === undefined) {
    if (existsSync(release) && statSync(release).isDirectory() && isTrusted(release) && !runsUntrusted(release, new Set())) kept.unshift(release);
  }
  // The Verus the account runs, the first on its own PATH as Rust's Command finds it, and the Z3 beside the real program.
  const verus = onPath("verus", { PATH: kept.join(delimiter), PATHEXT: cleanPathExtensions }, platform);
  const z3 = verus === undefined ? undefined : join(dirname(verus), windows ? "z3.exe" : "z3");
  const beside = z3 !== undefined && existsSync(z3) ? realPath(z3) : undefined;
  // The Z3 is run by name too, through VERUS_Z3_PATH: it is held to the same folders as every other program.
  if (beside !== undefined && !isTrusted(beside)) problems.push(`BUILD ENV z3: the Z3 beside ${printedPath(verus!)}, ${printedPath(beside)}, is ${inside(beside) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}, so the account doesn't run Verus with it: install Verus in pdd-kit's tools folder with its own Z3`);
  const bundled = beside !== undefined && isTrusted(beside) ? beside : undefined;
  const variable = (name: string) => env[name] === undefined || env[name] === "" ? undefined : env[name];
  if (variable("VERUS_Z3_PATH") !== undefined && realPath(variable("VERUS_Z3_PATH")!) !== bundled) problems.push(`BUILD ENV VERUS_Z3_PATH=${printedPath(variable("VERUS_Z3_PATH")!)} isn't the Z3 of the Verus on PATH${bundled === undefined ? "" : `, ${printedPath(bundled)}`}: the account checks with that one, and anything else this environment runs Verus with may answer otherwise`);
  for (const name of ["CARGO_HOME", "RUSTUP_HOME"]) if (variable(name) !== undefined && inside(realPath(variable(name)!))) problems.push(`BUILD ENV ${name}=${printedPath(variable(name)!)} is a folder of the project or the temporary folder, whose configuration, crates or toolchains a committed file can be`);
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || value === "") continue;
    const refuse = (why: string) => problems.push(`BUILD ENV ${name}=${printedPath(value)}: ${why}, so the build that ships here may not be what Verus checked`);
    if (["RUSTC", "RUSTC_WRAPPER", "RUSTC_WORKSPACE_WRAPPER", "CARGO_BUILD_RUSTC", "CARGO_BUILD_RUSTC_WRAPPER", "CARGO_BUILD_RUSTC_WORKSPACE_WRAPPER"].includes(name)) refuse("cargo runs it in place of rustc or around it");
    else if (name === "CARGO_ENCODED_RUSTFLAGS") problems.push(...rustflagProblems(value.split("\x1f"), () => name, "ENV"));
    else if (name === "RUSTFLAGS" || name === "CARGO_BUILD_RUSTFLAGS" || /^CARGO_(?:TARGET|PROFILE|HOST)_.*RUSTFLAGS$/.test(name)) problems.push(...rustflagProblems(value.split(/\s+/).filter(Boolean), () => name, "ENV"));
    else if (/^CARGO_(?:TARGET_.+|HOST)_LINKER$/.test(name)) {
      if (!plainLinker(value)) refuse("links with a program other than a standard linker");
    } else if (/^CARGO_TARGET_.+_RUNNER$/.test(name)) lines.push(`note: ${name}=${printedPath(value)} runs the built binaries; it changes nothing that is built`);
    else if (/^CARGO_PROFILE_[A-Z0-9_]+_(?:PANIC|RPATH|DEBUG_ASSERTIONS)$/.test(name) || (/^CARGO_PROFILE_[A-Z0-9_]+_OVERFLOW_CHECKS$/.test(name) && value !== "true")) refuse("changes how the code runs, beyond how it is generated");
    else if (name === "CARGO_BUILD_TARGET" && /\.json$|^\[/.test(value.trim())) refuse("builds for a target spec file or several targets");
    else if (/^CARGO_UNSTABLE_/.test(name)) refuse("turns on an unstable cargo option");
    else if (name === "CARGO_ALIAS_VERUS") refuse("makes `cargo verus` run something else");
    else if (/^(?:LD_PRELOAD|LD_AUDIT|LD_LIBRARY_PATH|DYLD_.+|COMPILER_PATH|GCC_EXEC_PREFIX|LIBRARY_PATH|CPATH|C_INCLUDE_PATH|CPLUS_INCLUDE_PATH|(?:CC|CXX|LD|AR|CFLAGS|CXXFLAGS|LDFLAGS)(?:_.+)?|(?:MOLD|LLVM|CLANG)_.+)$/.test(name)) refuse("hands a C compiler, the linker or the loader other code, programs, flags or search paths");
  }
  clean[pathName] = kept.join(delimiter);
  if (windows) clean.PATHEXT = cleanPathExtensions;
  if (bundled !== undefined) clean.VERUS_Z3_PATH = bundled;
  return { env: clean, untrusted, trusted, problems, lines, refused };
}

function accountRust(tools: string, release: string) {
  try {
    const version = JSON.parse(readFileSync(join(release, "version.json"), "utf8"));
    const target = /^(\d+\.\d+\.\d+)-[a-zA-Z0-9_-]+/.exec(version.verus.toolchain);
    if (!target) return undefined;
    const dir = join(realPath(tools), "rust", target[1]!);
    const rust = archivedRust(dir, target[0]);
    if (!rust || realPathAsStored(rust.bin) !== rust.bin || realPathAsStored(rust.env.RUSTUP_HOME) !== rust.env.RUSTUP_HOME) return undefined;
    const toolchainBin = realPathAsStored(join(rust.env.RUSTUP_HOME, "toolchains", target[0], "bin"));
    if (under(toolchainBin, [rust.env.RUSTUP_HOME])) return { ...rust, toolchainBin };
  } catch {
    return undefined;
  }
}

/**
 * A Verus release as the account needs it: its version, and the SHA-256 of its bundle for each platform pdd-kit pins
 * it on, by the platform's name in Node (`linux-x64`, `darwin-arm64`, `win32-x64`, ...). pdd-kit passes its pin
 * (release.ts), and the committed trust gate the pin it was written for, so the account itself names no release.
 */
export type VerusRelease = { readonly version: string; readonly sha256: Readonly<Record<string, string>> };

/**
 * The name Verus gives its release bundle for a platform, as Node names the platform: the processor (`x86` for x64),
 * then the system (`macos` for darwin, `win` for win32), as in the release's `verus-<version>-arm64-macos.zip`, which
 * unpacks to `verus-arm64-macos`. A platform Verus ships no bundle for gets a name the same way, which no release has.
 */
export const verusBundleName = (platform: string = process.platform, arch: string = process.arch) =>
  `${arch === "x64" ? "x86" : arch}-${platform === "darwin" ? "macos" : platform === "win32" ? "win" : platform}`;

/**
 * The platforms `release` has a bundle for that pdd-kit knows the name of (see verusBundleName): Node's
 * `<platform>-<arch>`. A digest under another name, such as a musl Linux's, installs nothing until pdd-kit knows what
 * Verus names that bundle: it is never given the name of another platform's.
 */
export const verusPlatforms = (release: VerusRelease) => Object.keys(release.sha256).filter(platform => /^[a-z0-9]+-[a-z0-9]+$/.test(platform));

/**
 * The shell script that installs `release`'s Verus bundle for the machine it runs on, which it reads from `uname` and,
 * on Linux, its C library (see system.ts), so the same script serves a CI runner and a person's machine, whichever
 * wrote it; or, given `platform` (as Node names it, such as `win32-arm64`), that platform's bundle, as the account names
 * the one it looks for: a Node that runs emulated, x64 on an ARM64 machine, looks for another bundle than `uname` names.
 * It is one command a line, so `.join("; ")` is the same script on one line. A machine `release` has no bundle for, such
 * as a Linux whose C library is musl, stops it before anything is downloaded, naming the platforms it has bundles for.
 * Nothing of the bundle lands where a program runs from before it is checked: it downloads the zip into a folder mktemp
 * makes, outside every folder the account trusts; stops unless the zip's SHA-256 is the one `release` pins
 * for that bundle; unpacks it there; and only then moves that `.verus` into pdd-kit's tools folder,
 * `${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/<version>`, where the account finds and trusts it. The folder is PDD
 * Kit's when this script makes it (one `mkdir`, which fails when it is there) or when its mark is, byte for byte, the one
 * line an install writes for this version (the same test `pdd-kit uninstall --purge` and pdd-kit's own installs apply).
 * Then the script last leaves that mark, `.pdd-kit-tool.json` naming the tool, its version and a random id of this
 * install, by which `pdd-kit uninstall --purge` knows the folder is PDD Kit's to remove. A repair takes the old mark away
 * before it touches the bundle, so an uninstall that listed the folder while the repair ran keeps what the repair put
 * there. A folder that was there before without the mark stays unmarked, and so does one whose id couldn't be read from
 * /dev/urandom. Every program it runs is the system's own (system.ts's `system_run`, and Windows' own curl under Git for Windows),
 * never one PATH names. VERUS_RELEASES_URL names a mirror in GitHub's layout, which the checksum holds to as well.
 */
export function verusInstallLines(release: VerusRelease, only?: string): string[] {
  const platforms = verusPlatforms(release);
  const rows = only === undefined ? patternsOf(platforms) : [[only, "*"] as const];
  const bundles = rows.flatMap(([platform, patterns]) => {
    const [system, arch] = platform.split("-");
    return platforms.includes(platform) ? [`${patterns}) bundle=${verusBundleName(system, arch)} pinned=${release.sha256[platform]} ;;`] : [];
  });
  // The id of the mark an install leaves, `{"tool":"verus","version":"<version>","id":"<id>"}`, as sed reads it from that
  // one line; the mark is PDD Kit's only when that record under that id is the whole file, byte for byte.
  const markId = `s/^{"tool":"verus","version":"${release.version.replace(/[.[\]*^$\\/]/g, "\\$&")}","id":"\\([0-9a-f-]\\{1,\\}\\)"}$/\\1/p`;
  return [
    "set -eu",
    systemProgramLine,
    `version=${release.version}`,
    systemLine,
    `case "$system" in ${bundles.join(" ")} *) echo "Verus $version has no build for ${only ?? "this machine ($system)"}, so nothing was installed: pdd-kit installs it on ${platformsText(platforms)}" >&2; exit 1 ;; esac`,
    'work="$(system_run mktemp -d)"',
    "trap 'system_run rm -rf \"$work\"' EXIT",
    'zip="$work/verus.zip"',
    // Git for Windows' own folders hold no curl: Windows' is the system's own there.
    `case "$system" in MINGW* | MSYS*) curl="$(system_run cygpath -u -S)/curl.exe" ;; *) curl="$(system_program curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
    `"$curl" --proto '=https,file' --tlsv1.2 -sSfL -o "$zip" "\${VERUS_RELEASES_URL:-https://github.com/verus-lang/verus/releases/download}/release/$version/verus-$version-$bundle.zip"`,
    'sum="$(system_run sha256sum "$zip" 2>/dev/null || system_run shasum -a 256 "$zip")"',
    `[ "\${sum%% *}" = "$pinned" ] || { echo "verus-$version-$bundle.zip has SHA-256 \${sum%% *}, not the $pinned pdd-kit pins, so nothing was installed" >&2; exit 1; }`,
    ...findUnzipLines(),
    unzipLine('"$zip"', '"$work/.verus"'),
    'dest="${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/$version"',
    'mark="$dest/.pdd-kit-tool.json"',
    'system_run mkdir -p "${dest%/*}"',
    `if system_run mkdir "$dest" 2>/dev/null; then own=yes; elif [ -f "$mark" ] && [ ! -L "$mark" ] && old="$(system_run sed -n '${markId}' "$mark")" && [ -n "$old" ] && printf '{"tool":"verus","version":"%s","id":"%s"}\\n' "$version" "$old" | system_run cmp -s - "$mark"; then own=yes; system_run rm -f "$mark"; else own=no; fi`,
    'system_run rm -rf "$dest/.verus"',
    'system_run mv "$work/.verus" "$dest/.verus"',
    `if [ "$own" = yes ] && id="$(system_run od -An -N16 -tx1 /dev/urandom | system_run tr -d ' \\n')" && [ -n "$id" ]; then printf '{"tool":"verus","version":"%s","id":"%s"}\\n' "$version" "$id" > "$mark"; fi`,
  ];
}

/** The folder of pdd-kit's tools folder that holds `version`'s bundle for a platform, as a shell word. */
export const verusToolsBundle = (version: string, platform: string = process.platform, arch: string = process.arch) => `\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/${version}/.verus/verus-${verusBundleName(platform, arch)}`;

/**
 * Why the account can't run Verus `version`, with the fix, when the PATH it runs every command with (`environment`'s, of
 * trusted folders only) has no verus: the verus the caller's PATH has, where it really is and why the account doesn't
 * trust it, or none at all; then, after taking a refused one off PATH, the command that installs the release in pdd-kit's
 * tools folder, where the account finds it itself. Undefined when that PATH has a verus.
 */
export function missingVerus(environment: Pick<ReturnType<typeof buildEnvironment>, "env" | "refused">, release: VerusRelease, platform: NodeJS.Platform = process.platform): { why: string; fix: string } | undefined {
  if (accountVerus(environment, platform) !== undefined) return undefined;
  const refused = environment.refused[0];
  const why = refused === undefined ? "there is no verus on PATH"
    : refused.reason.startsWith("whose ") ? `the verus on PATH, ${printedPath(refused.found)}, would run ${refused.reason.slice("whose ".length).replace(/ beside it, /, " from beside it, ")}, where the account never runs a program`
    : `the verus on PATH, ${printedPath(refused.found)}, is ${refused.reason}, where the account never runs a program`;
  // The account finds the release in pdd-kit's tools folder itself: PATH needs nothing, but a Verus it refuses has to leave it.
  const leave = refused === undefined ? "" : `Take ${printedPath(dirname(refused.file))} off PATH, and i`;
  // A platform the release has no bundle for, such as a Linux whose C library is musl, has nothing to install.
  const here = hostPlatform(platform);
  if (!verusPlatforms(release).includes(here)) return { why, fix: `Verus ${release.version} has no build for this platform, ${here}, so pdd-kit can't install it here: pdd-kit installs it on ${platformsText(verusPlatforms(release))}. Check this crate on one of those platforms.` };
  return { why, fix: `${leave || "I"}nstall Verus ${release.version} in pdd-kit's tools folder, outside the checkout, with the command below, which checks the release's SHA-256 before it unpacks anything; the account finds it there itself. Then run this again:\n  pdd-kit tool verus install` };
}

/** The verus the account runs: the first on the PATH of `environment`, as Rust's Command finds it. */
function accountVerus(environment: Pick<ReturnType<typeof buildEnvironment>, "env">, platform: NodeJS.Platform = process.platform): string | undefined {
  const path = Object.entries(environment.env).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "";
  return onPath("verus", { PATH: path, PATHEXT: cleanPathExtensions }, platform);
}

/**
 * The one way the account runs a command, for the crate at `crate`: `spawner`, with the environment buildEnvironment
 * makes of the caller's, `env`, as each command's whole environment, beside what a command adds. Every command the
 * account runs, cargo, rustc, Verus and the build alike, goes through the `run` it returns, and nothing in this module
 * spawns a process otherwise: the caller's environment is untrusted.
 */
export function accountRunner(crate: string, spawner: RunCommand, verusVersion: string, env: Readonly<Record<string, string | undefined>> = process.env): { run: RunCommand; environment: ReturnType<typeof buildEnvironment> } {
  const environment = buildEnvironment(crate, verusVersion, env);
  return { run: (argv, options) => spawner(argv, { ...options, clean: true, env: { ...environment.env, ...options.env } }), environment };
}

/** Whether `file` is one of `folders` or inside one. */
const under = (file: string, folders: readonly string[]) => folders.some(folder => file === folder || file.startsWith(`${folder}${sep}`));

/**
 * The folders the trust boundary trusts programs from (see the top of this module), each where it really is, with its
 * links followed: the system's own; cargo's and rustup's homes, at their defaults and where the caller names them
 * (CARGO_HOME's `bin`, RUSTUP_HOME); the Verus releases PDD Kit installs (`verus` in PDD_KIT_TOOLS_HOME, or its
 * default); and the folder of the Node.js running the account, which is as trusted as the account itself. A layered
 * home, such as a machine image's, links each toolchain and release to the image's read-only copy (`<image>/rustup/toolchains/<toolchain>`,
 * `<image>/pdd-kit-tools/verus/<version>`): where that link really leads is trusted, and so are the image's `bin`, where
 * its rustup proxies are, and its rustup's own. Never where a link or a wrapper sits: buildEnvironment trusts none of
 * these inside the project or the temporary folder.
 */
function trustedFolders(env: Readonly<Record<string, string | undefined>>, platform: NodeJS.Platform = process.platform): string[] {
  const home = env.HOME || env.USERPROFILE || homedir();
  const system = platform === "win32"
    ? [env.SystemRoot ?? env.SYSTEMROOT, env.ProgramFiles, env["ProgramFiles(x86)"]]
    : ["/usr", "/bin", "/sbin", "/opt", "/nix/store", "/home/linuxbrew/.linuxbrew", "/Library/Developer", "/Applications"];
  const homes = (named: string | undefined, fallback: string) => [...new Set([named, join(home, fallback)].filter((folder): folder is string => !!folder))];
  // What each entry of `folder` that is a link really is, when it is `<root>/<kind>/<name>` outside the home: the
  // copy a layered home links to, and the `bin` folders of its image, `<root>/bin` and `<root>/../bin`.
  const linked = (folder: string, kind: string) => {
    try {
      return readdirSync(folder).flatMap(name => {
        const entry = join(folder, name);
        if (!lstatSync(entry).isSymbolicLink()) return [];
        const real = realPath(entry);
        if (basename(dirname(real)) !== kind || under(real, [realPath(dirname(folder))])) return [];
        const root = dirname(dirname(real));
        return [real, join(root, "bin"), join(dirname(root), "bin")];
      });
    } catch {
      return [];
    }
  };
  const rustup = homes(env.RUSTUP_HOME, ".rustup").flatMap(folder => [folder, ...linked(join(folder, "toolchains"), "toolchains")]);
  const cargo = homes(env.CARGO_HOME, ".cargo").map(folder => join(folder, "bin"));
  const verus = homes(env.PDD_KIT_TOOLS_HOME, join(".pdd-kit", "tools")).flatMap(folder => [join(folder, "verus"), ...linked(join(folder, "verus"), "verus")]);
  return [...new Set([...system, ...rustup, ...cargo, ...verus, dirname(realPath(process.execPath))].filter((folder): folder is string => !!folder && existsSync(folder)).map(realPath))];
}

/** The linkers `flags` name: `-C linker=<name>`, and the `ld.<name>` a C compiler runs for `-fuse-ld=<name>`. */
function linkersIn(flags: readonly string[]): string[] {
  const named: string[] = [];
  for (let at = 0; at < flags.length; at++) {
    // `-C linker=x`, `-Clinker=x`, `-C=linker=x` and `--codegen linker=x` alike, as rustc reads them (see rustflagProblems).
    const codegen = /^(?:-C|--codegen)(=?)(.*)$/s.exec(flags[at]!);
    const option = codegen === null ? "" : codegen[1] === "" && codegen[2] === "" ? flags[++at] ?? "" : codegen[2]!;
    const linker = /^linker=(.*)$/s.exec(option)?.[1];
    if (linker !== undefined) named.push(linker);
    for (const match of option.matchAll(/-fuse-ld=([a-z]+)/g)) named.push(`ld.${match[1]}`);
  }
  return named;
}

/** The PATHEXT every command the account runs on Windows gets (see buildEnvironment). */
const cleanPathExtensions = ".COM;.EXE;.BAT;.CMD";

/**
 * Each extension a program that starts another by its bare name on Windows may add: `.exe` (Rust's Command), `.com`
 * (Node's child_process), `.ps1` (PowerShell), the PATHEXT the account's commands get, and each of the caller's own,
 * which its shells use: lower case, as Windows compares names.
 */
const windowsExtensions = (env: Readonly<Record<string, string | undefined>>) => [...new Set([".exe", ".com", ".ps1", ...cleanPathExtensions.split(";"), ...(Object.entries(env).find(([key]) => key.toUpperCase() === "PATHEXT")?.[1] ?? "").split(";")]
  .filter(extension => /^\.[^.\\/:]+$/.test(extension)).map(extension => extension.toLowerCase()))];

/**
 * The programs in `folder` a process may start by a bare name, each with that name: elsewhere each file by its own; on
 * Windows each file with an extension any starter may add (windowsExtensions), by its name without it.
 */
function programsIn(folder: string, env: Readonly<Record<string, string | undefined>>, platform: NodeJS.Platform): { name: string; program: string }[] {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return [];
  }
  if (platform !== "win32") return names.map(name => ({ name, program: name }));
  const extensions = windowsExtensions(env);
  return names.flatMap(name => extensions.filter(extension => name.toLowerCase().endsWith(extension) && name.length > extension.length).map(extension => ({ name, program: name.slice(0, -extension.length) })));
}

/**
 * Where `name`, a program run by name, is on the PATH of `env`, as Rust's Command finds it (cargo, rustc and Verus start
 * the programs this looks for), with its links followed, or undefined when it isn't: the first executable file of that
 * name, as the filesystem finds it; on Windows the first `<name>.exe`, or `name` itself when it has an extension, its case
 * ignored.
 */
export function onPath(name: string, env: Readonly<Record<string, string | undefined>>, platform: NodeJS.Platform = process.platform): string | undefined {
  const path = Object.entries(env).find(([key]) => key.toUpperCase() === "PATH")?.[1] ?? "";
  const wanted = platform !== "win32" || windowsExtensions(env).some(extension => name.toLowerCase().endsWith(extension)) ? name : `${name}.exe`;
  for (const dir of path.split(delimiter)) {
    const folder = dir || ".";
    let found: string | undefined;
    if (platform === "win32") {
      try {
        const match = readdirSync(folder).find(entry => entry.toLowerCase() === wanted.toLowerCase());
        if (match !== undefined) found = join(folder, match);
      } catch {
        continue;
      }
    } else found = join(folder, wanted);
    if (found === undefined || !existsSync(found) || !statSync(found).isFile()) continue;
    if (platform !== "win32") {
      try {
        accessSync(found, constants.X_OK);
      } catch {
        continue;
      }
    }
    return realPath(found);
  }
  return undefined;
}

/**
 * The cargo configuration of the crate at `crate` (`cargo config get`, from its folder up and CARGO_HOME, read with the
 * account's `run`), read for what can make Verus check, or the build ship, other code than cargo metadata shows: any
 * `[env]` variable, which cargo hands every program it runs, rustc and the linker among them; a compiler wrapper or
 * another rustc; a source replacement; `paths` overrides; a `[patch]`; an `[unstable]` option; a build script's output
 * overridden; an `alias` for `verus`; rustflags beyond lints and code generation (see rustflagProblems); a profile key
 * that changes how the code runs; a target spec file; an alternative registry's index a file of the project sets; and a
 * linker, set there or in the caller's environment `env` (with `-C linker` or `-fuse-ld`, too), that isn't a standard
 * one named bare, or that the caller's PATH finds in a folder of the project or the temporary folder
 * (`environment.untrusted`), or outside the system's and the Rust toolchain's folders, or doesn't find at all for a
 * target this build links for; and the toolchain rustup's proxies run, the crate's own build's and Verus's, outside the
 * trusted folders. As lines to print (a runner, which changes nothing that is built, is a note) and problems that fail
 * the account, each naming the key and the file it came from, or the variable, and a linker's problem the program PATH
 * finds and what to do. The keys are read as paths, a key with a dot in it (`cfg(target_feature =
 * "sse4.2")`) one segment.
 */
export async function buildConfigProblems(crate: string, run: RunCommand, environment: { untrusted: readonly string[]; trusted: readonly string[] }, env: Readonly<Record<string, string | undefined>> = process.env): Promise<{ lines: string[]; problems: string[] }> {
  const lines: string[] = [];
  const problems: string[] = [];
  const inside = (file: string) => under(file, environment.untrusted);
  const ask = async (format: string[]) => run(["cargo", "config", "get", "-Zunstable-options", ...format], { cwd: crate, timeoutMs: quickTimeoutMs, env: { RUSTC_BOOTSTRAP: "1" } });
  const [json, shown] = [await ask(["--format", "json"]), await ask(["--show-origin"])];
  if (json.exit_code !== 0) return { lines, problems: [`UNREAD build configuration: \`cargo config get\` failed in ${printedPath(crate)}, so whether it hands rustc other code or flags than cargo metadata shows is unknown: ${printedTail(lastChars(json.stderr.trim(), 400))}`] };
  // Where each key was set: the file `--show-origin` names on its line; for an array, which cargo merges from every file
  // that sets it, the file of each element.
  const origins = new Map<string, string>();
  const elements = new Map<string, string[]>();
  for (const entry of configEntries(shown.stdout)) {
    const key = JSON.stringify(configKey(entry));
    const origin = /#\s*([^#\n]+)$/m.exec(entry)?.[1]?.trim();
    if (origin !== undefined) origins.set(key, origin);
    elements.set(key, [...entry.matchAll(/^\s+".*",?\s*#\s*([^#\n]+)$/gm)].map(match => match[1]!.trim()));
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json.stdout);
  } catch {
    return { lines, problems: [`UNREAD build configuration: \`cargo config get\` in ${printedPath(crate)} printed no configuration, so whether it hands rustc other code or flags than cargo metadata shows is unknown: ${printedTail(lastChars(json.stdout.trim(), 200))}`] };
  }
  const keys: [string[], unknown][] = [];
  const flatten = (value: unknown, path: string[]) => {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) for (const [key, inner] of Object.entries(value)) flatten(inner, [...path, key]);
    else keys.push([path, value]);
  };
  flatten(parsed, []);
  const originOf = (path: readonly string[]) => origins.get(JSON.stringify(path)) ?? origins.get(JSON.stringify([...path, "value"]));
  const from = (path: readonly string[]) => `${path.join(".")} (${printedPath(originOf(path) ?? "cargo's configuration")})`;
  const variables = new Set<string>();
  const strings = (value: unknown) => Array.isArray(value) ? value.map(String) : String(value).split(/\s+/).filter(Boolean);
  // The linkers the build that ships here runs by name, each with where it was set and, when it was set for one target,
  // that target's triple.
  const linkers: { name: string; where: string; triple?: string }[] = [];
  const tripleOf = (path: readonly string[]) => path[0] === "target" && !path[1]!.startsWith("cfg(") ? path[1] : undefined;
  for (const [path, value] of keys) {
    const refuse = (why: string) => problems.push(`BUILD CONFIG ${from(path)} = ${JSON.stringify(value)}: ${why}, so what Verus checked may not be what rustc builds or what ships`);
    const [head, second] = path;
    if (head === "env") {
      // A variable set as a table, `{ value, force, relative }`, is one key.
      if (variables.has(second!)) continue;
      variables.add(second!);
      problems.push(`BUILD CONFIG ${from(["env", second!])}: sets ${second} for every program cargo runs, rustc, a C compiler and the linker among them, so what Verus checked may not be what rustc builds or what ships`);
    } else if (head === "build" && ["rustc", "rustc-wrapper", "rustc-workspace-wrapper"].includes(second!)) refuse("cargo runs it in place of rustc or around it");
    else if (head === "build" && second === "target" && (Array.isArray(value) || /\.json$/.test(String(value)))) refuse("builds for a target spec file or several targets");
    else if (head === "source" && path.at(-1) === "replace-with") refuse("replaces a source of crates with another, and cargo metadata still names the first");
    else if (head === "registries" && path.length === 3 && path[2] === "index" && second !== "crates-io" && originOf(path) !== undefined && inside(realPath(originOf(path)!))) refuse("names another index for a registry from a file of the project, which can hand an unlocked build other bytes");
    else if (head === "paths") refuse("overrides dependencies with local folders");
    else if (head === "patch" || head === "replace") refuse("puts other crates in place of the ones the manifests name");
    else if (head === "unstable") refuse("turns on an unstable cargo option");
    else if (head === "alias" && second === "verus") refuse("makes `cargo verus` run something else");
    else if ((head === "build" || head === "host" || head === "target" || head === "profile") && path.at(-1) === "rustflags") {
      const flags = strings(value);
      problems.push(...rustflagProblems(flags, index => `${path.join(".")} (${printedPath(elements.get(JSON.stringify(path))?.[index] ?? originOf(path) ?? "cargo's configuration")})`));
      for (const name of linkersIn(flags)) linkers.push({ name, where: `CONFIG ${from(path)}`, triple: tripleOf(path) });
    } else if (head === "profile" && path.length >= 3) {
      const key = path.at(-1)!;
      if (!(profileKeys.has(key) || (key === "overflow-checks" && value === true))) refuse("changes how the code runs, beyond how it is generated");
    } else if ((head === "target" || head === "host") && path.at(-1) === "linker" && path.length <= 3) {
      if (!plainLinker(String(value))) refuse("links with a program other than a standard linker");
      else linkers.push({ name: String(value), where: `CONFIG ${from(path)}`, triple: tripleOf(path) });
    } else if (head === "target" && path.at(-1) === "runner" && path.length === 3) lines.push(`note: ${from(path)} runs the built binaries; it changes nothing that is built`);
    else if (head === "target" && path.length > 3) refuse("overrides what a package's build script tells rustc");
  }
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || value === "") continue;
    const triple = /^CARGO_TARGET_(.+)_LINKER$/.exec(name)?.[1];
    if (triple !== undefined || name === "CARGO_HOST_LINKER") linkers.push({ name: value, where: `ENV ${name}`, ...triple === undefined ? {} : { triple } });
    else if (name === "CARGO_ENCODED_RUSTFLAGS") for (const linker of linkersIn(value.split("\x1f"))) linkers.push({ name: linker, where: `ENV ${name}` });
    else if (name === "RUSTFLAGS" || name === "CARGO_BUILD_RUSTFLAGS" || /^CARGO_(?:TARGET|PROFILE|HOST)_.*RUSTFLAGS$/.test(name)) for (const linker of linkersIn(value.split(/\s+/).filter(Boolean))) linkers.push({ name: linker, where: `ENV ${name}` });
  }
  // The targets this build links for: the host's, which rustc names, and the one cargo is told to build for. A linker set
  // for another target never runs here; one set for every target, or by a cfg(…) key, may.
  const snake = (triple: string) => triple.toUpperCase().replace(/[-.]/g, "_");
  const triples = new Set<string>();
  if (linkers.length) {
    const host = /^host: (\S+)$/m.exec((await run(["rustc", "-vV"], { cwd: crate, timeoutMs: quickTimeoutMs })).stdout)?.[1];
    const build = (parsed as { build?: { target?: unknown } }).build?.target;
    for (const triple of [host, typeof build === "string" ? build : env.CARGO_BUILD_TARGET]) if (triple) triples.add(snake(triple));
  }
  // A linker named bare is whatever the caller's PATH finds first, which the build that ships here runs: the trust
  // boundary trusts it only from the trusted folders (see trustedFolders), and one PATH doesn't find, for a target this
  // build links for, is a program nobody knows.
  const { trusted } = environment;
  for (const { name, where, triple } of linkers) {
    // Any other is refused as it is (see plainLinker, plainLinkArg).
    if (!plainLinker(name) && !/^ld\.(?:lld|mold|gold|bfd)$/.test(name)) continue;
    const fix = `install ${name} under ${trusted.map(printedPath).join(", ")}, or ${where.startsWith("ENV") ? "unset the variable" : "remove the key"}`;
    const found = onPath(name, env);
    if (found === undefined) {
      if (triple === undefined || triples.size === 0 || triples.has(snake(triple))) problems.push(`BUILD ${where}: the linker ${name} isn't on PATH, so which program links what ships here isn't known: ${fix}`);
    } else if (inside(found)) problems.push(`BUILD ${where}: the linker ${name} is ${printedPath(found)}, a program of the project or the temporary folder, so what ships may not be what Verus checked: ${fix}`);
    else if (!under(found, trusted)) problems.push(`BUILD ${where}: the linker ${name} is ${printedPath(found)}, outside the folders the system, the Rust toolchain and PDD Kit install programs in, so what ships may not be what Verus checked: ${fix}`);
  }
  // The toolchains rustup's proxies run, with their links followed: the crate's own build's (the caller's
  // RUSTUP_TOOLCHAIN when it names one, else the crate's rust-toolchain.toml or the default) and Verus's.
  const verus = await verusToolchain(run, crate);
  for (const [whose, toolchain] of [["the crate's own build", env.RUSTUP_TOOLCHAIN || undefined], ...("toolchain" in verus ? [["Verus", verus.toolchain] as const] : [])] as const) {
    const printed = await run(["rustc", "--print", "sysroot"], { cwd: crate, timeoutMs: quickTimeoutMs, ...toolchain === undefined ? {} : { env: { RUSTUP_TOOLCHAIN: toolchain } } });
    const sysroot = printed.stdout.trim();
    // A toolchain that doesn't run fails what it is asked for elsewhere.
    if (printed.exit_code !== 0 || !isAbsolute(sysroot)) continue;
    const found = realPath(sysroot);
    if (inside(found) || !under(found, trusted)) problems.push(`BUILD ENV rustc: ${whose} compiles with the toolchain at ${printedPath(found)}, ${inside(found) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}, so the build that ships here may not be what Verus checked: install it under ${trusted.map(printedPath).join(", ")}`);
  }
  return { lines, problems };
}

/** The key an entry of `cargo config get --show-origin` sets, as its segments without the quotes TOML writes around them: `target`, `cfg(unix)`, `runner` for `target.'cfg(unix)'.runner = …`. */
function configKey(entry: string): string[] {
  const segments: string[] = [];
  let at = 0;
  while (at < entry.length && entry[at] !== "=" && entry[at] !== " ") {
    const quote = entry[at] === "'" || entry[at] === '"' ? entry[at]! : undefined;
    const end = quote === undefined ? entry.slice(at).search(/[.= ]/) : entry.indexOf(quote, at + 1);
    const stop = end === -1 ? entry.length : quote === undefined ? at + end : end;
    segments.push(entry.slice(quote === undefined ? at : at + 1, stop));
    at = quote === undefined ? stop : stop + 1;
    if (entry[at] === ".") at++;
  }
  return segments;
}

/** The entries of `cargo config get --show-origin`: each starts at a line that begins in column 0 with its key and runs over the indented lines of its array or table. */
export function configEntries(text: string): string[] {
  const entries: string[] = [];
  for (const line of text.split("\n")) {
    if (line === "" || line.startsWith("#")) continue;
    if (/^[A-Za-z_]/.test(line)) entries.push(line);
    else if (entries.length) entries[entries.length - 1] += `\n${line}`;
  }
  return entries;
}

/**
 * The trusted items of one target's log (`items`) that are methods of an impl that target's build compiles and the
 * account trusts as the compiler's (`compilers`, each with its type, its trait and the place rustc's record gives the
 * derive that wrote it), so that, compared with a trust list, they need no line. Each must be a method of an impl Verus
 * ignores whose entry in rustc's impl names for that log (`implNames`, every trait impl the log holds, checked or not)
 * names a credited impl's type and trait, each by the full path rustc and Verus resolved, at that derive's own place;
 * and no other impl among those names may be of that trait for that type. An impl written for the type through an
 * alias, or of another trait with the same last name, is never one of these, nor is an item of a test build's log,
 * which no target's build compiles.
 */
function compilersItemsOf(items: readonly TrustItem[], implNames: ReadonlyMap<VirPathText, ImplName> | undefined, compilers: readonly { self: string; trait: string; path: string; line: number }[], crate: string, root: string): TrustItem[] {
  if (implNames === undefined || !compilers.length) return [];
  const selfOf = (self: string) => withoutGenerics(self).replace(/\s+/g, "");
  // Every impl the log holds, by type and trait.
  const implsOf = new Map<string, number>();
  for (const name of implNames.values()) {
    const key = `${selfOf(name.self)}\0${name.trait}`;
    implsOf.set(key, (implsOf.get(key) ?? 0) + 1);
  }
  const credited = new Set(compilers.map(entry => `${entry.self}\0${entry.trait}\0${entry.path}\0${entry.line}`));
  return items.filter(item => {
    if (item.id !== "external" || item.trait === undefined || item.ignored) return false;
    const name = implNames.get(parentPath(item.path));
    if (name === undefined) return false;
    const key = `${selfOf(name.self)}\0${name.trait}`;
    const path = resolveFile(name.file, crate, root);
    return implsOf.get(key) === 1 && name.trait === friendlyName(item.trait) && path !== undefined && credited.has(`${key}\0${path}\0${name.line}`);
  });
}

/** The crate types Cargo links into a package's other targets (its `is_linkable`), so their runs build the library too. */
const linkedKinds = ["lib", "rlib", "dylib", "proc-macro"];

/**
 * Whether the run of the target `flags` name, in `entry`, shows each crate it builds verified whole. `cargo verus` gives
 * `--output-json` to every crate of the target's package the run builds, and each writes its own document: the
 * target's and, for any target but the library, the library's when the target links it (a cdylib or staticlib alone it
 * doesn't). A document names no crate and the crates may finish in either order, so there must be exactly one for each
 * crate, each of the entire crate, a success with no error, from a run that exits 0 with its log read: then the
 * target's is one of them. A run whose standard output the runner cut short holds none.
 */
function verifiedWhole(account: TargetAccount, flags: readonly string[], entry: CargoPackage): boolean {
  const documents = account.documents ?? [];
  const linked = flags[0] !== "--lib" && (entry.targets ?? []).some(target => target.kind.some(kind => linkedKinds.includes(kind)));
  return account.exit === 0 && account.items !== undefined && documents.length === (linked ? 2 : 1) && documents.every(each => each.entire && each.success && each.errors === 0 && !each.virError);
}

/**
 * The obligation of one target the account runs Verus on, a library or binary, or a test build when its sources hold a
 * SPOT or a refuted test, its source: `verified`, which only a run that shows each crate it builds verified whole (see
 * verifiedWhole) is evidence of, whatever a crate of another package prints.
 */
function targetObligation(ledger: TrustLedger, target: string): string | undefined {
  ledger.source(target);
  return ledger.obligation(target, "verified", target, target);
}

/**
 * A trust account, and whether it fails only because cargo or rustc refused the crate: `refused` when some target's Verus
 * run failed (1 to 125) with no verification result counting an error, and no target's verification failed. A
 * dependency Verus verified first, such as vstd in a fresh target folder, prints its own result with no error.
 * Then no contract was checked, and `pdd-kit tool verus trust` exits 125, as a check does that can't test what it was given.
 */
export type TrustAccount = { lines: string[]; matches: boolean; refused?: true };

/**
 * Verus's own account of what it trusts in each library and binary target of the crate at `opened`, read from its VIR log
 * (from a renamed copy when its logger panics on a non-ASCII identifier), with every check that keeps that account whole:
 * the crate expanded as the build and as the verifier compiles it must hold the same items (expand.ts), a build script
 * must not look for the verifier, a spec of outside code must sit in the spec module, which may define no macro, the
 * proof-oriented tests must verify and each refuted one must be rejected, and some target must hold code Verus
 * verifies. The impls Verus's log can't show (an impl of a trait rustc uses on its own, an unsafe impl, a Drop impl, an
 * impl of a known trait for a type Verus doesn't know that verified code still reaches) are read from what the build
 * compiles. Then, with `expectFile`, the account is compared
 * with a trust list, as the earlier layout keeps one beside its crate; without, each assumption must carry its
 * `// TRUSTED: <why>` comment (justify.ts), and `files` limits that to the files one plan owns. `matches` is true only
 * when every log was read and every check passed. Every command runs through accountRunner, with `spawner`.
 */
export async function trustAccount(opened: string, expectFile: string | undefined, spawner: RunCommand, release: VerusRelease, files?: readonly string[]): Promise<TrustAccount> {
  // The account runs with targets of its own to place once (see placements).
  if (placements.getStore() === undefined) return await placements.run(new Map(), () => trustAccount(opened, expectFile, spawner, release, files));
  const verusVersion = release.version;
  // The crate as cargo and rustc name it, with its links followed, so a place either reports is one of the sources read here.
  const crate = realPath(opened);
  const { run, environment } = accountRunner(crate, spawner, verusVersion);
  // Without a verus it trusts, the account reads no log: say where the verus is, or that there is none, and the install.
  // Without a trust list, the account's last line is its ledger's verdict: justified only on Verus's own evidence for
  // every target it runs, with nothing refused, unread or incomplete.
  const ledger = new TrustLedger();
  /** The account of a crate whose VIR logs weren't read at all, for the reason `line` gives. */
  const unread = (line: string): TrustAccount => ({ lines: [ledger.incomplete(line), ...ledger.verdict(expectFile).lines], matches: false });
  const noVerus = missingVerus(environment, release);
  if (noVerus !== undefined) return unread(`VERUS: ${noVerus.why}, so no VIR log was read. ${noVerus.fix}`);
  // Cargo's metadata of the build graph, read once: the workspace's packages, and the folders every copy of it holds.
  const found = await cargoMetadata(crate, run, true);
  if (found.error !== undefined) return { lines: [found.error], matches: false };
  // The folder the account builds and cleans in must be one it may use, before anything builds there.
  const placement = accountTargetProblem(crate, found.metadata);
  if (placement !== undefined) return unread(placement);
  const members = new Set(found.metadata.workspace_members ?? found.metadata.packages.map(entry => entry.id));
  const workspace = found.metadata.packages.filter(entry => entry.id === undefined || members.has(entry.id));
  const here = workspace.filter(entry => entry.manifest_path === undefined || resolve(dirname(entry.manifest_path)) === resolve(crate));
  // A crate scaffold hasn't set up: Verus would check nothing in it, so say how to set it up instead of checking it.
  if (here.length && !here.some(verifies)) return unread(`NOT SET UP ${printedPath(crate)}: package ${here.map(entry => entry.name).join(", ")} doesn't set verify = true under [package.metadata.verus], so Verus would check nothing in it. Run pdd-kit tool verus scaffold --crate ${printedPath(shQuote(crate))}, which sets it up, then run this again.`);
  const lines: string[] = [];
  const packages = here.length ? here : workspace.filter(entry => {
    if (verifies(entry)) return true;
    lines.push(`note: package ${entry.name} doesn't set verify = true under [package.metadata.verus], so Verus checks nothing in it and its account isn't read`);
    return false;
  });
  const note = await toolchainNote(resolve(crate), run);
  if (note !== undefined) lines.push(note);
  const root = projectRootOf(crate);
  const all: TrustItem[] = [];
  // The items of each target's own log that are methods of an impl that target's build compiles and the account trusts
  // as the compiler's (see compilersImpl): compared with a trust list, they need no line.
  const compilersItems = new Set<TrustItem>();
  const sources: Source[] = [];
  const config = await buildConfigProblems(crate, run, environment);
  lines.push(...environment.lines, ...config.lines);
  const problems: string[] = [...environment.problems, ...config.problems];
  const buildScripts: string[] = [];
  const glue: string[] = [];
  let verifiedTargets = 0;
  /** Targets whose Verus run failed (1 to 125) with no verification result counting an error, as when rustc refuses the code, and targets whose verification failed. */
  let refusedTargets = 0;
  let failedTargets = 0;
  const resolved: ResolvedPlaces & { drops: Set<VirPathText>; sites: ResolvedPlaces["sites"]; missing: string[] } = { sites: [], missing: [], drops: new Set() };
  let complete = true;
  for (const entry of packages) {
    const dir = entry.manifest_path === undefined ? resolve(crate) : dirname(entry.manifest_path);
    const own: TrustItem[] = [];
    const packageSources = await Promise.all((await rustSources(dir)).sort().map(readSource));
    const buildOnly = listedBuildOnlyAttributes(packageSources);
    const buildOnlyCode = listedBuildOnlyModules(packageSources);
    // The library first: a binary's log also holds the items of the library it uses, which aren't the binary's own.
    const libraryItems = new Set<string>();
    const isLibrary = (target: { kind: string[] }) => target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind));
    for (const target of [...entry.targets ?? []].sort((a, b) => Number(isLibrary(b)) - Number(isLibrary(a)))) {
      const flags = target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind)) ? ["--lib"] : target.kind.includes("bin") ? ["--bin", target.name] : undefined;
      if (target.kind.includes("custom-build") && target.src_path !== undefined) {
        buildScripts.push(resolve(target.src_path));
        const problem = await buildScriptProblem(target.src_path);
        if (problem !== undefined) problems.push(problem);
      }
      if (flags === undefined) continue;
      const label = `${entry.name} ${flags.join(" ")}`;
      const unknownTarget = targetObligation(ledger, label);
      if (unknownTarget !== undefined) lines.push(unknownTarget);
      const first = await targetAccount(crate, entry.name, crateNameOf(target.name), flags, run, verusVersion, accountTarget(crate, found.metadata), [], projectRootOf(crate), found.metadata);
      // Only the run kept goes into the ledger: one set aside for a renamed copy's records nothing.
      const account = settled(ledger, first.unreadable === undefined ? first : await renamedAccount(crate, entry.name, crateNameOf(target.name), flags, run, verusVersion, found.metadata, first.printerStops) ?? first);
      lines.push(...account.lines);
      problems.push(...account.problems ?? []);
      // The crate must verify: a log Verus wrote before it failed is no account of verified code, and Verus writes none
      // for a crate it refuses before its solver runs.
      if ((account.errors ?? 0) === 0 && account.exit !== null && account.exit > 0 && account.exit < 126) refusedTargets++;
      if ((account.errors ?? 0) > 0) failedTargets++;
      // Verus's own account of the target is in the documents its run writes (see verifiedWhole); results of part of any
      // crate say nothing of the rest.
      if ((account.documents ?? []).some(each => !each.entire)) problems.push(`PARTIAL    ${label}: Verus verified only part of a crate (a --verify-* flag), so its results say nothing of the rest`);
      if (verifiedWhole(account, flags, entry)) ledger.evidence("verified", label, `Verus's run of ${label}`);
      if (account.exit !== 0 || (account.errors ?? 0) > 0) problems.push(`NOT VERIFIED ${entry.name} ${flags.join(" ")}: cargo verus verify exits ${account.exit ?? "with no code"}${account.errors === undefined ? "" : ` with ${account.errors} verification error(s)`}${account.items === undefined ? "" : ", so its log accounts for code Verus didn't verify"}: ${printedTail(lastChars(account.output.trim(), 600))}`);
      if (account.items === undefined) complete = false;
      else own.push(...account.items);
      if (flags[0] === "--lib") for (const item of account.verified ?? []) libraryItems.add(item);
      // A binary whose own crate Verus's log, read whole, shows nothing of (no function, no type, beside its library's)
      // holds no code any proof is about: it is unverified glue, trusted as a whole, and its expansions aren't compared. A
      // library never is: other crates' proofs may rest on it. Each linking attribute in what it builds still needs a
      // TRUSTED attribute of its own in the sources, since it can change what verified code does at link or run time.
      if (flags[0] === "--bin" && account.items !== undefined && account.verified !== undefined && [...account.verified].every(item => libraryItems.has(item))) {
        glue.push(`unverified glue  ${entry.name} ${flags.join(" ")}  the crate ${crateNameOf(target.name)} holds no code Verus verifies (no function or type of its own in Verus's log), so what it compiles is trusted as a whole, and its build isn't compared with what the verifier compiles`);
        const shipped = await plainExpansion(crate, entry.name, flags, run, found.metadata);
        if (shipped.exit_code === 0 && !expansionPrinted(shipped.stdout)) problems.push(`UNEXPANDED ${entry.name} ${flags.join(" ")}: the plain build printed no expansion, so its linking attributes can't be counted`);
        else if (shipped.exit_code !== 0) problems.push(`UNEXPANDED ${entry.name} ${flags.join(" ")}: the crate as it ships doesn't expand, so it doesn't build: ${printedTail(lastChars(shipped.stderr.trim(), 600))}`);
        else {
          // Each linking attribute it builds is matched with its own TRUSTED site, never a total: a TRUSTED attribute on
          // an item the build leaves out, or in another target's files, must not stand for another one.
          if (target.src_path === undefined) problems.push(`UNREAD ${entry.name} ${flags.join(" ")}: cargo metadata names no root file for the binary, so which of the sources it builds, and so which TRUSTED attribute stands for each linking attribute it holds, can't be told`);
          else for (const reason of unmatchedLinking(shipped.stdout, packageSources, [resolve(target.src_path)])) problems.push(`LINKING ATTRIBUTES IN GLUE ${entry.name} ${flags.join(" ")}: what it builds holds ${reason}`);
        }
        continue;
      }
      // Every trait impl the build compiles is read from its expansion, and each that is trust is placed where it is
      // written, one TRUSTED line per impl. Trust: an impl Verus doesn't verify (by its log, never by where it sits) of a
      // trait Verus knows or rustc uses on its own (a lang item's or an auto trait), and every unsafe impl. An impl
      // rustc's built-in derive writes token for token, from a derive rustc's own record shows is that built-in, is
      // trusted as part of the compiler and needs none; one marked `#[automatically_derived]` that rustc's built-in
      // derive doesn't write is forged.
      const compiled = await compiledImpls(crate, entry.name, crateNameOf(target.name), flags, target.edition ?? "2021", run, found.metadata, packageSources, dir);
      const rustcUses = await langTraits(run, crate);
      if (!("error" in compiled)) problems.push(...compiled.problems);
      if ("error" in compiled) problems.push(`UNEXPANDED ${entry.name} ${flags.join(" ")}: so which impls the build compiles is unknown: ${compiled.error}`);
      else if ("error" in rustcUses) problems.push(`UNREAD ${entry.name} ${flags.join(" ")}: so which traits rustc uses on its own is unknown: ${rustcUses.error}`);
      else if (account.vir === undefined) problems.push(`UNREAD ${entry.name} ${flags.join(" ")}: Verus's log wasn't read, so which impls it verified is unknown`);
      else {
        const vir = account.vir;
        const where = (source: Source, line: number) => `${printedPath(relative(dir, source.path).split(sep).join("/"))}:${line}`;
        // Verified: the compiler's own record says Verus checked it. Each impl path in the log whose every method starts
        // inside this impl's exact span (and in no impl written inside it) belongs to it alone; the impl is verified
        // when as many paths belong to it as the expansion has copies of it (one per call of the macro_rules! it is
        // written in), and each copy takes one of its own: of the copy's trait, for its Self type, with a function of
        // any mode, and with as many that run as the copy has. Where it sits, or a line number, never decides.
        const verifiedImpls = new Set<CompiledImpl>();
        const indexes = new Map<Source, ReturnType<typeof lineIndex>>();
        const spans = compiled.impls.flatMap(impl => impl.site === undefined ? [] : [impl.site]);
        const paths = new Map<string, { methods: VirMethod[]; owner?: number; mixed: boolean }>();
        for (const method of vir.methods) {
          const path = resolveFile(method.file, dir, root);
          const source = path === undefined ? undefined : packageSources.find(candidate => candidate.path === path);
          let owner: number | undefined;
          if (source !== undefined) {
            if (!indexes.has(source)) indexes.set(source, lineIndex(source.text));
            const offset = indexes.get(source)!.offsetOf(method.line, method.column);
            let innermost: { index: number; at: number } | undefined;
            for (const span of spans) if (span.source === source && span.at <= offset && offset < span.stop && (innermost === undefined || span.at > innermost.at)) innermost = { index: span.index, at: span.at };
            owner = innermost?.index;
          }
          const entry = paths.get(method.impl) ?? { methods: [], owner, mixed: false };
          if (entry.methods.length && entry.owner !== owner) entry.mixed = true;
          entry.methods.push(method);
          paths.set(method.impl, entry);
        }
        const bySite = new Map<number, CompiledImpl[]>();
        for (const impl of compiled.impls) if (impl.site !== undefined) bySite.set(impl.site.index, [...bySite.get(impl.site.index) ?? [], impl]);
        for (const [index, copies] of bySite) {
          const owned = [...paths.values()].filter(entry => !entry.mixed && entry.owner === index);
          if (owned.length !== copies.length) continue;
          const taken = new Set<typeof owned[number]>();
          const matched = copies.filter(copy => {
            const fit = owned.find(entry => !taken.has(entry)
              && copy.traits.includes(lastRustSegment(friendlyName(entry.methods[0]!.trait)))
              && (entry.methods[0]!.self === undefined || !/^[A-Za-z_][A-Za-z0-9_:]*$/.test(copy.shown) || friendlyName(entry.methods[0]!.self) === copy.self)
              && entry.methods.filter(method => method.exec).length === copy.methods);
            if (fit !== undefined) taken.add(fit);
            return fit !== undefined;
          });
          if (matched.length === copies.length) for (const copy of copies) verifiedImpls.add(copy);
        }
        const verified = (impl: CompiledImpl) => verifiedImpls.has(impl);
        const tagsOf = (trait: string) => {
          const path = trait.includes("<") ? trait.slice(0, trait.indexOf("<")) : trait;
          const name = path.split("::").at(-1)!;
          return [...new Set([trait, `${name}${trait.slice(path.length)}`, name])];
        };
        const drops = (account.items ?? []).filter(item => item.id === "drop" && !item.ignored);
        for (const drop of drops) {
          resolved.drops.add(drop.path);
          const impl = compiled.impls.find(found => found.traits.includes(rustName("Drop")) && found.self === friendlyName(drop.path));
          if (impl === undefined) resolved.missing.push(`MISSING    drop ${friendlyName(drop.path)}  (rustc finds a Drop impl for it that Verus ignores, and none the build compiles is for it by its full path, so it can't be placed: write it as impl Drop for the type's own name in its own module)`);
        }
        const generated: string[] = [];
        const credited: { self: string; trait: string; path: string; line: number }[] = [];
        for (const impl of compiled.impls) {
          const lang = impl.traits.find(trait => rustcUses.has(trait));
          const known = impl.traits.find(trait => vir.traits.has(trait));
          if (!impl.unsafe && lang === undefined && known === undefined) continue;
          const at = impl.site ?? impl.region;
          const place = at === undefined ? "" : `  ${where(at.source, at.line)}`;
          // Trusted as part of the compiler: what rustc's built-in derive writes, token for token, and by rustc's own record
          // of the build, written by the derive on the type that is that built-in. An impl of a trait rustc's derive
          // writes whose derive isn't that built-in (another macro of that name, or a macro's `derive`) is `notBuiltin`,
          // whatever its tokens, and the account names the macro that ran.
          const builtin = impl.derived && impl.reference !== undefined ? impl.builtin ?? { refused: "rustc's record of the build wasn't read" } : undefined;
          if (impl.reference === true && builtin !== undefined && "derive" in builtin) {
            credited.push({ self: impl.self, trait: withoutGenerics(impl.trait).replace(/\s+/g, "").replace(/^::/, ""), path: builtin.source.path, line: builtin.line });
            generated.push(`compiler-trusted  impl ${impl.trait} for ${impl.shown}${place}  (${builtin.derive} at ${where(builtin.source, builtin.line)} is rustc's built-in ${builtin.macro}, by rustc's own record of the build, and the impl is what it writes, token for token)`);
            continue;
          }
          const notBuiltin = builtin !== undefined && "refused" in builtin ? builtin.refused : undefined;
          // Forged where a derive's mark can't be a derive's: on an impl whose text a source writes (rustc's derive writes
          // none there, as a `#[$a]` in a macro_rules! body would hide from a reading of the source), or, when it isn't
          // the compiler's, on a type whose own definition Verus reads: there Verus reads the mark as a derive's and
          // takes the impl in or leaves it out by its trait. On any other type, one an external_type_specification gives a
          // spec among them, Verus treats the impl as it treats any other, so it is a macro's impl like the rest
          // (typed-builder's, for a UI framework's component; thiserror's Display).
          if (impl.derived && (impl.site !== undefined || vir.types.has(impl.self))) {
            problems.push(`FORGED #[automatically_derived] impl ${impl.trait} for ${impl.shown}${place}: ${impl.site !== undefined ? "a source writes this impl's text (a macro_rules! body's `#[$attribute]` among them), and only rustc's derive may mark an impl so" : notBuiltin !== undefined ? `${impl.reference === true ? "its tokens are what rustc's built-in derive writes, but" : "rustc's built-in derive on the type's definition doesn't write it, token for token, and"} the derive that writes it isn't that built-in (${notBuiltin}), and only rustc's built-in derive may mark an impl so on a type Verus reads` : "rustc's own derive on the type's definition doesn't write it, token for token, so a macro wrote it and marked it as a derive's"}`);
            continue;
          }
          if (!impl.unsafe && verified(impl)) continue;
          const what = impl.unsafe ? `unsafe impl ${impl.trait} for ${impl.shown}, an axiom whatever its trait` : `trait impl ${impl.trait} for ${impl.shown}, ${lang !== undefined ? "a trait rustc uses on its own" : "a trait Verus knows"}, which Verus doesn't verify${notBuiltin === undefined ? "" : `, written by a derive that isn't rustc's built-in (${notBuiltin})`}`;
          if (at === undefined) {
            resolved.missing.push(`MISSING    ${what}  (a ${impl.derived ? "derive" : "macro"} wrote it, and nothing places it where a TRUSTED comment can sit: write the impl by hand, with its comment)`);
            continue;
          }
          resolved.sites.push({ label: what, source: at.source, line: at.line, item: `impl ${impl.trait} for ${impl.shown}${impl.site === undefined ? "" : ` #${impl.site.index}`}`, tags: tagsOf(impl.trait) });
        }
        if (generated.length) lines.push(`--- ${generated.length} impl(s) rustc's built-in derives write, trusted as part of the compiler, so they need no TRUSTED comment`, ...generated);
        for (const item of compilersItemsOf(account.items ?? [], account.implNames, credited, dir, root)) compilersItems.add(item);
        // Every impl Verus's log lists as one it doesn't check of a trait it knows is among those read here: the build
        // compiles at least as many impls of that trait that Verus doesn't verify.
        const listed = new Map<RustName, Set<VirPathText>>();
        for (const item of account.items ?? []) {
          if (item.ignored || item.trait === undefined || item.id !== "external") continue;
          const trait = lastRustSegment(friendlyName(item.trait));
          if (!listed.has(trait)) listed.set(trait, new Set());
          listed.get(trait)!.add(parentPath(item.path));
        }
        for (const [trait, owners] of listed) {
          const read = compiled.impls.filter(impl => impl.traits.includes(trait) && !verified(impl)).length;
          if (read < owners.size) resolved.missing.push(`MISSING    ${owners.size} impl(s) of ${trait} that Verus lists and doesn't check, and the build's expansion shows ${read} it doesn't verify, so some can't be placed`);
        }
      }
      // A target counts as verified only when Verus's log holds a function or a type of its own: a library whose every
      // item sits outside verus! has nothing an account could be about.
      if ([...account.verified ?? []].some(item => flags[0] === "--lib" || !libraryItems.has(item))) verifiedTargets++;
      const besideLibrary = flags[0] === "--bin" && (entry.targets ?? []).some(other => other.kind.some(kind => kind !== "bin" && builtKinds.includes(kind)));
      const expansion = await compareExpansions(crate, entry.name, flags, run, found.metadata, buildOnly, account.ghost === undefined ? undefined : { crate: crateNameOf(target.name), ghost: account.ghost, traits: account.ghostTraits ?? new Set(), ...target.edition === undefined ? {} : { edition: target.edition }, ...target.src_path === undefined ? {} : { root: resolve(target.src_path) } }, besideLibrary, buildOnlyCode);
      lines.push(...expansion.lines);
      problems.push(...expansion.problems);
    }
    all.push(...own);
    sources.push(...packageSources);
    const rootTarget = (entry.targets ?? []).find(target => target.kind.includes("lib")) ?? (entry.targets ?? []).find(target => target.kind.includes("bin"));
    const specDir = rootTarget?.src_path === undefined ? join(dir, "src") : dirname(rootTarget.src_path);
    const specFiles = packageSources.map(source => source.path).filter(path => path === join(specDir, `${specModuleName}.rs`) || path.startsWith(`${join(specDir, specModuleName)}${sep}`));
    if (specFiles.length) {
      for (const item of own) {
        if (!outsideSpecs.has(item.id)) continue;
        const path = resolveFile(item.file, dir, root);
        if (path === undefined || !specFiles.includes(path)) problems.push(`OUTSIDE THE SPEC MODULE ${item.id} ${friendlyName(item.path)}  ${printedPath(item.file)}:${item.line}  (a spec of code outside verus! goes in ${printedPath(relative(dir, join(specDir, `${specModuleName}.rs`)).split(sep).join("/"))}, the one place for it: Verus refuses a second spec of one type, and two plans writing one each pass alone and break the crate together)`);
      }
      for (const source of packageSources.filter(source => specFiles.includes(source.path))) {
        if (/\bmacro_rules\s*!|#\s*\[\s*macro_export\b/.test(source.code)) problems.push(`MACRO IN THE SPEC MODULE ${printedPath(relative(dir, source.path).split(sep).join("/"))}: a macro defined there writes its specs wherever it is called, out of the one place for them`);
      }
      // A trait's spec with no method leaves no item in Verus's log, so its place is read from the source.
      for (const source of packageSources.filter(source => !specFiles.includes(source.path))) {
        for (const match of source.code.matchAll(/#\s*\[\s*verifier\s*(?:::|\()\s*external_trait_specification\b/g)) problems.push(`OUTSIDE THE SPEC MODULE external_trait_specification  ${printedPath(relative(dir, source.path).split(sep).join("/"))}:${source.code.slice(0, match.index).split("\n").length}  (a spec of code outside verus! goes in ${printedPath(relative(dir, join(specDir, `${specModuleName}.rs`)).split(sep).join("/"))}, the one place for it)`);
      }
    }
    // Each file by its path from the crate, with `/` between names on every system, as the account shows it.
    const show = (path: string) => pathFrom(crate, path);
    const tests = await proofTests(ledger, dir, entry, packageSources, run, verusVersion, found.metadata, show);
    lines.push(...tests.lines);
    // Without a trust list, each SPOT the package's sources mark is an obligation, and a test target's verified run that
    // holds it its evidence.
    if (expectFile === undefined) {
      const spots = spotObligations(ledger, packageSources, show);
      lines.push(...spots.lines);
      for (const fn of tests.verified) {
        const key = spotKey(show(fn.file), fn.line, fn.column, fn.name);
        if (spots.keys.has(key)) ledger.evidence("spot", key, `a test target's run of ${entry.name}`);
      }
    }
    problems.push(...tests.problems);
    if (!tests.complete) complete = false;
    // What the tests' logs add: the items of test code, and of anything else only test builds compile.
    // A test build's item of a path a production item has is left out as that item, but not as one of the compiler's:
    // that build's impl at the path is another compilation's, so it keeps its own line.
    const seen = new Set(all.filter(item => !compilersItems.has(item)).map(item => `${item.id} ${item.path}`));
    for (const item of tests.items) if (!seen.has(`${item.id} ${item.path}`)) { seen.add(`${item.id} ${item.path}`); all.push(item); }
  }
  if (!lines.length) return { lines: [`${printedPath(crate)} builds no library or binary crate.`], matches: false };
  // An account with nothing verified holds no assumption only because there is nothing to check: it fails, never passes.
  if (verifiedTargets === 0 && complete) problems.push(`NOTHING VERIFIED ${printedPath(crate)}: no target of it holds a function or a type of its own that Verus verifies, so its account has nothing to hold`);
  const declared = all.filter(item => outsideSpecs.has(item.id));
  if (declared.length) lines.push("--- outside specs the crate declares (a plan reuses these and never declares one again)", ...declared.map(item => `declared   ${item.id} ${friendlyName(item.path)}`));
  if (glue.length) lines.push(`--- ${glue.length} target(s) of unverified glue, trusted as a whole`, ...glue);
  if (problems.length) lines.push(`--- ${problems.length} place(s) that make the account fail whatever its comments or list say`, ...problems.map(problem => ledger.refusal(problem)));
  const ignored = all.filter(item => item.ignored);
  if (ignored.length) lines.push(`--- ${ignored.length} item(s) Verus ignores, which verified code can't call without a contract and so need no TRUSTED comment`);
  const refusal = refusedTargets > 0 && failedTargets === 0 ? { refused: true as const } : {};
  if (expectFile !== undefined) {
    const expected = await readFile(resolve(expectFile), "utf8").catch(() => undefined);
    if (expected === undefined) lines.push(ledger.incomplete(`--- ${printedPath(expectFile)} can't be read, so nothing was compared`));
    else if (!complete) lines.push(ledger.incomplete(`--- a VIR log above couldn't be read, so the trust account is incomplete`));
    else {
      // Each difference from the list is a refusal: the account matches the list only where the ledger holds, every
      // target's run verified whole too.
      const compared = compareTrust(all.filter(item => !compilersItems.has(item)), expected, expectFile);
      lines.push(compared.header, ...compared.differences.map(difference => ledger.refusal(difference)));
    }
    const verdict = ledger.verdict(expectFile);
    lines.push(...verdict.lines);
    return { lines, matches: verdict.justified, ...verdict.justified ? {} : refusal };
  }
  // A file Verus places an item in, under the project but outside the crate's folder (a #[path] module), is read too.
  const known = new Set(sources.map(source => source.path));
  for (const item of all) {
    if (item.ignored || item.trait !== undefined) continue;
    const path = resolveFile(item.file, resolve(crate), root);
    if (path === undefined || known.has(path)) continue;
    known.add(path);
    const source = await readSource(path).catch(() => undefined);
    if (source !== undefined) sources.push(source);
  }
  // A listed file or folder that holds no source read here would leave nothing to hold to its comments: a typo, or a
  // file a plan names that moved, fails, as justify decides what a file owns.
  const read = sources.map(source => source.path);
  const unlisted = (files ?? []).filter(file => {
    const path = [...absoluteFiles(crate, [file])][0]!;
    return !read.some(source => source === path || (path.endsWith(sep) && source.startsWith(path)));
  });
  const listed = read.filter(path => path.startsWith(`${resolve(crate)}${sep}`)).map(path => relative(crate, path).split(sep).join("/")).sort();
  for (const file of unlisted) lines.push(ledger.refusal(`FILES      ${printedPath(file)} names no source the account read, so no TRUSTED comment was checked for it. The crate's sources: ${listed.slice(0, 20).map(printedPath).join(", ")}${listed.length > 20 ? `, and ${listed.length - 20} more` : ""}`));
  const justified = justify(all, sources, resolve(crate), root, files === undefined ? undefined : absoluteFiles(crate, files), buildScripts, resolved, complete);
  // Each assumption with no TRUSTED comment of its own, and each TRUSTED comment that sits on nothing, is refused.
  const refused = new Set(justified.refused);
  lines.push(`--- every assumption and where its reason is written${files === undefined ? "" : `, for the files ${files.map(printedPath).join(", ")}`}`, ...justified.lines.map((line, index) => refused.has(index) ? ledger.refusal(line) : line));
  if (!complete) lines.push(ledger.incomplete("INCOMPLETE a VIR log above couldn't be read, so what Verus verified and takes on trust there is unknown"));
  const verdict = ledger.verdict();
  lines.push(...verdict.lines);
  return { lines, matches: verdict.justified, ...verdict.justified ? {} : refusal };
}

/** Runs a command the way the committed script does, with Node's own `spawn`. */
export const spawnCommand: RunCommand = (argv, options) => new Promise(done => {
  const env: Record<string, string | undefined> = options.clean ? { ...options.env } : { ...process.env, ...options.env };
  // On Windows Node looks for a program named by its bare name in the folder it runs in before PATH, and so does what that
  // program starts by name unless NoDefaultCurrentDirectoryInExePath is set: there the program is found here, in the
  // command's own PATH folders that name their drive or share (never an empty or relative entry, which names the folder
  // the runner is in), and the variable is set.
  const windows = process.platform === "win32";
  const pathName = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0];
  const folders = (pathName === undefined ? "" : env[pathName] ?? "").split(";").filter(folder => /^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/.test(folder));
  // The extensions as onPath reads them from the whole environment: PATHEXT by whichever spelling comes first.
  const extensions = Object.keys(env).find(name => name.toUpperCase() === "PATHEXT");
  const program = !windows || /[\\/:]/.test(argv[0]!) ? argv[0]! : folders.length ? onPath(argv[0]!, { PATH: folders.join(";"), PATHEXT: extensions === undefined ? undefined : env[extensions] }, "win32") : undefined;
  if (program === undefined) {
    const missing = `${argv[0]} isn't on the command's PATH, so it wasn't started`;
    return done({ exit_code: null, stdout: "", stderr: missing, timed_out: false, error: missing });
  }
  if (windows) {
    for (const name of Object.keys(env)) if (name.toUpperCase() === "NODEFAULTCURRENTDIRECTORYINEXEPATH") delete env[name];
    env.NoDefaultCurrentDirectoryInExePath = "1";
  }
  const child = spawn(program, argv.slice(1), { cwd: options.cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  let timedOut = false;
  let exited: { code: number | null } | undefined;
  let grace: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  const ended = { stdout: false, stderr: false };
  const timer = options.timeoutMs === undefined ? undefined : setTimeout(() => {
    timedOut = true;
    // Once the command has exited, what holds its output is a process it started, which killing it wouldn't end.
    if (exited === undefined) child.kill("SIGKILL");
    else finish(exited.code);
  }, options.timeoutMs);
  child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
  child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
  child.stdout.on("end", () => { ended.stdout = true; });
  child.stderr.on("end", () => { ended.stderr = true; });
  // Output a process the command started still held open when reading stopped is cut short.
  const finish = (code: number | null, error?: Error) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    clearTimeout(grace);
    child.stdout.destroy();
    child.stderr.destroy();
    const cut = error === undefined && exited !== undefined;
    done({
      exit_code: code, stdout: Buffer.concat(stdout).toString("utf8"), stderr: `${Buffer.concat(stderr).toString("utf8")}${error ? error.message : ""}`, timed_out: timedOut,
      ...cut && !ended.stdout ? { stdout_truncated: true as const } : {}, ...cut && !ended.stderr ? { stderr_truncated: true as const } : {},
      ...error === undefined ? {} : { error: error.message },
    });
  };
  child.on("error", error => finish(null, error));
  // Once the command has exited, its output is read for a short grace only.
  child.on("exit", code => {
    exited = { code };
    grace = setTimeout(() => finish(code), outputGraceMs);
  });
  child.on("close", code => finish(code));
});

/** How the committed gate is called for Verus. */
export const verusGateCall = "node .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]";
const verusGateUsage = `usage: ${verusGateCall}`;
/** Why a --files with no file in it is refused: it would limit the check to nothing. */
export const noFiles = "--files names no file: list the files the check is limited to, separated by commas";
/** Why --files and --expect together are refused: a trust list is compared with the whole crate's account, so --files would limit nothing. */
export const filesWithExpect = "--files and --expect can't be given together: --expect compares the whole crate's account with the trust list, so --files would limit nothing";

/**
 * The options of `node trust-gate.mjs verus`: `--crate <dir>`, `--files <file,...>` (the files one plan owns, relative to the
 * crate) and `--expect <file>` (a trust list, as the earlier layout keeps one), each as two words or as `--name=value`.
 * `--help` or `-h` by itself asks for the usage, and anywhere else is a mistake. Anything else, a missing or empty value,
 * or an option given twice is a mistake to stop on.
 */
export function verusGateOptions(args: readonly string[]): { expect?: string; crate?: string; files?: string[] } | { error: string } | { help: true } {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) return { help: true };
  // The gate's 0 means it checked: a help word in a call that checks something is a mistake, never a pass.
  const help = args.find(arg => arg === "--help" || arg === "-h");
  if (help !== undefined) return { error: `${help} asks for the usage alone: give it by itself, never in a call that checks something` };
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    const equals = arg.indexOf("=");
    const name = equals === -1 ? arg : arg.slice(0, equals);
    if (name !== "--expect" && name !== "--crate" && name !== "--files") return { error: arg.startsWith("-") ? `${name} isn't an option of trust-gate.mjs verus` : `trust-gate.mjs verus takes no argument ${JSON.stringify(arg)}` };
    const value = equals === -1 ? args[++index] : arg.slice(equals + 1);
    if (value === undefined || value === "" || (equals === -1 && value.startsWith("-"))) return { error: `${name} needs a value` };
    if (values.has(name)) return { error: `${name} is given twice` };
    values.set(name, value);
  }
  const expect = values.get("--expect");
  const crate = values.get("--crate");
  const files = values.get("--files")?.split(",").map(file => file.trim()).filter(Boolean);
  if (files !== undefined && !files.length) return { error: noFiles };
  if (files !== undefined && expect !== undefined) return { error: filesWithExpect };
  return { ...expect === undefined ? {} : { expect }, ...crate === undefined ? {} : { crate }, ...files === undefined ? {} : { files } };
}

/**
 * Names the Z3 of the Verus release bundle in `folder` in VERUS_Z3_PATH, for every `cargo verus` this process starts,
 * unless one is named already or the bundle has none. `verus` names it for its driver itself when it is unset, and the
 * driver records the name among the inputs of every crate it builds, so a Cargo that has it unset finds every crate,
 * vstd among them, changed on every run and verifies it again; with it named, a crate nothing changed in stays fresh.
 */
export function nameVerusZ3(folder: string): void {
  const z3 = join(folder, process.platform === "win32" ? "z3.exe" : "z3");
  if (!process.env.VERUS_Z3_PATH && existsSync(z3)) process.env.VERUS_Z3_PATH = z3;
}

/** The release `verus --version`, run with `run`, names, or why there is none. */
async function installedVerus(cwd: string, run: RunCommand): Promise<{ version: string } | { problem: string }> {
  const result = await run(["verus", "--version"], { cwd, timeoutMs: quickTimeoutMs });
  const version = /^\s*Version:\s*(\S+)/m.exec(result.stdout)?.[1];
  if (result.exit_code === 0 && version !== undefined) return { version };
  return { problem: result.exit_code === null && !result.timed_out ? "there is no verus on PATH" : `\`verus --version\` printed no version (exit ${result.exit_code ?? "none"}): ${printedTail(lastChars(`${result.stdout}${result.stderr}`.trim(), 300))}` };
}

/**
/**
 * What `node trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]` does: checks that the
 * Verus the account runs is `release`, the one the script was written for, prints the trust account of the crate
 * (`--crate`, else the current folder) and returns 0 only when it is justified, or matches the list `--expect` names. A
 * mistake in its arguments, or a crate folder that isn't there, returns 2 and runs nothing; a Verus of another release,
 * or none, returns 1. `--help` by itself prints the usage and returns 0, running nothing.
 */
export async function checkTrust(args: readonly string[], release: VerusRelease): Promise<number> {
  const verusVersion = release.version;
  const options = verusGateOptions(args);
  if ("error" in options) {
    process.stderr.write(`trust-gate.mjs verus: ${options.error}.\n${verusGateUsage}\n`);
    return 2;
  }
  if ("help" in options) {
    process.stdout.write(`${verusGateUsage}\n`);
    return 0;
  }
  const crate = resolve(options.crate ?? process.cwd());
  if (!(await stat(crate).catch(() => undefined))?.isDirectory()) {
    process.stderr.write(`trust-gate.mjs verus: --crate ${printedPath(crate)} isn't a folder.\n${verusGateUsage}\n`);
    return 2;
  }
  const { run, environment } = accountRunner(crate, spawnCommand, verusVersion);
  const noVerus = missingVerus(environment, release);
  if (noVerus !== undefined) {
    process.stderr.write(`trust-gate.mjs verus reads the VIR log of Verus ${verusVersion}, and ${noVerus.why}, so it compared nothing. ${noVerus.fix}\n`);
    return 1;
  }
  const verus = await installedVerus(process.cwd(), run);
  if ("problem" in verus || verus.version !== verusVersion) {
    const program = accountVerus(environment);
    const found = "problem" in verus ? verus.problem : `the Verus on PATH${program === undefined ? "" : `, ${program},`} is ${verus.version}`;
    process.stderr.write(`trust-gate.mjs verus reads the VIR log of Verus ${verusVersion}, and ${found}, so it compared nothing. Install Verus ${verusVersion} in pdd-kit's tools folder, outside the checkout, with the command below, which checks the release's SHA-256 before it unpacks anything, and take the Verus of another release off PATH: the check finds the tools folder's itself when PATH has no verus. Or write trust-gate.mjs again with \`pdd-kit tool verus trust-gate\` from the pdd-kit whose Verus is the one CI installs, and commit it. To install:\n  pdd-kit tool verus install\n`);
    return 1;
  }
  const account = await trustAccount(crate, options.expect, spawnCommand, release, options.files);
  process.stdout.write(`${account.lines.join("\n")}\n`);
  return account.matches ? 0 : 1;
}
