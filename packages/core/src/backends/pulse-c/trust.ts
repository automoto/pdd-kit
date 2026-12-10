/**
 * pulse-c's trust gate, which the prove command runs through `pdd-kit tool pulse-c trust` and CI through the committed
 * trust gate, after PAL has translated the C (and printed its IR with `--print-ir`, kept as `pal.ir` in its output
 * folder) and F* has checked every module it wrote with `--report_assumes warn --message_format json`, each module's
 * messages kept beside it as `<module file>.messages`. Every fact it decides on comes from PAL's and F*'s own output: the
 * modules PAL wrote, what is in them, its source_range_info.json (the C each came from), its IR and F*'s messages. The C
 * is read only to find a `// TRUSTED: <why>` comment at a place that output points to, and to check what is written
 * there. It fails on
 *
 * - PAL's diagnostics other than `{}`, and a module F* wasn't run on or reported an error for;
 * - an escape F* reports, 335 (`--report_assumes`) or 296 (a goal a tactic admitted), but PAL's own three target facts
 *   (`Palow_little_endian`, `Palow_ptr_64`, `Palow_max_align`, which src/pass/emit_palow.rs writes into every
 *   implementation, `target_assumption`);
 * - any line of the generated F* that `scanFStarSource` marks (`admit`, `assume_`, `magic`, `assume val`, an option other
 *   than a solver limit, a solver override, and the rest), but what PAL itself writes (emit_palow.rs at the pinned
 *   commit): those target facts, a global's `addr_var_`, `var_`, `acquire_var_`, `elem_off_var_` and `acquire_elem_var_`
 *   in its `Global_` module, a literal's `acquire_literal_<n>` share, and an outside function's assumed contract, the body
 *   `(* external: the contract is assumed *) assume (pure False); unreachable ()` or a `_pure` one's `assume val
 *   func_<name>`. What PAL writes excuses only the one `assume` its declaration starts with: never a second `assume` or
 *   another mark on its line, and nothing in a file with a line end other than a line feed, which F* reads as a new
 *   line where this gate sees none;
 * - `_pal_admit`, however a macro spelled it: an `annotate("pal-admit")` attribute anywhere in the C as PAL's
 *   preprocessor prints it (see preprocessed.ts), and an assumed contract of a function whose declaration, where PAL's
 *   output places it, has a body there;
 * - C the build compiles otherwise than PAL read it: every file of the repository either compiler opened, by its own
 *   dependency output, compared token for token between the C as PAL's preprocessor prints it and as the build's
 *   prints it (build.ts says which commands those are), pal.h's annotations taken out and assert and numbers read
 *   alike; a file only one of them opens (but a spec header and what only it includes); a #line directive or line marker
 *   in those files, which would rename the lines whose file the comparison goes by, and a line marker naming a file its
 *   compiler never opened; and a C standard PAL reads that the build doesn't;
 * - an outside function PAL assumes without its own TRUSTED comment above the declaration PAL's output places it at,
 *   which must state the functional contract assumed, unless another of the gate's runs wrote a proved
 *   (non-external) module for it with the same contract, which proves it there only when the build's objects (`nm`)
 *   show that run's file defines it with external linkage, strongly, and no other C file of the repository defines it
 *   too, so it is the one definition the link binds; the same holds for every function PAL proved a body for with
 *   external linkage, whose file's object must hold it as T, never only U, nothing or W; only one declared static is
 *   exempt;
 * - a C file whose compilation database command names it any other way than as the absolute path PAL is given, of which
 *   PAL keeps nothing;
 * - a module that isn't one of PAL's own kinds (`Func_`, `Global_`, `Struct_`, `Union_`, `Type_`, `Let_`, `Funcptr_`,
 *   `ArrayFill`, `TranslationErrors`), so `_include_pulse` text, however it got into the translation, without its TRUSTED
 *   comment at the place PAL's output gives it; and each `_inline_pulse` PAL's IR shows in a declaration without its
 *   own TRUSTED comment at, or above, that declaration;
 * - and a TRUSTED comment that sits on none of them.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { lstat, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { realPathAsStored, shownPath } from "../../workflows/lib/repository-paths.ts";
import { programOnPath } from "../path-program.ts";
import { escapeReport, readFStarMessages, scanFStarSource, tacticAdmit } from "../fstar-kit/report.ts";
import { matchTrusted, readSourceText, verdict, type Site, type SourceText } from "../trust-kit/sites.ts";
import { readDepfile } from "../../readers/depfile.ts";
import { readNulList } from "../../readers/git-list.ts";
import { symbolClass } from "../../readers/nm.ts";
import {
  buildCommand, databaseCommand, driverInput, errorTail, objectSymbols, palArgvFile, palPreprocessor, preprocessProbe, readPalCommand, runCommand, showCommand,
  type DatabaseCommand, type FileCommand, type ObjectProblem, type ObjectSymbols, type PalCommand,
} from "./build.ts";
import {
  assertExpansion, assertProbeSource, differences, lineDirectives, palAnnotations, preprocessedTokens, shown, topLevelDeclarations, withBuildAssert,
  withLiteralKeys, withPalAssert, withoutPalAnnotations, type CDeclaration, type CToken,
} from "./preprocessed.ts";

/**
 * One PAL run: the C files it translated, the folder it wrote, and the spec headers it preincluded, each with the folder
 * PAL wrote translating that header on its own, when there is one: its output places each contract the header states.
 */
export type PalRun = { files: readonly string[]; specs: readonly { file: string; out?: string }[]; out: string };

/** The file `pal --print-ir` is kept in, beside the modules PAL wrote. */
export const palIrFile = "pal.ir";

const targetFact = /^assume Palow_(?:little_endian : Pulse\.Lib\.C\.Palow\.Target\.little_endian == (?:true|false)|ptr_64 : Pulse\.Lib\.C\.Palow\.Target\.ptr_64 == (?:true|false)|max_align : FStar\.SizeT\.v Pulse\.Lib\.C\.Palow\.Target\.max_align == \d+)$/;
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The module kinds PAL itself writes, each named for the C declaration it came from (emit_palow.rs at the pinned commit). */
const palModule = /^(?:Func|Global|Struct|Union|Type|Let|Funcptr)_(.+)\.fst$/;
const palFiles = new Set(["ArrayFill.fst", "TranslationErrors.fst"]);

type Range = { line: number; character: number };
type ModuleOrigin = { declName: string; file: string | undefined; start: Range; end: Range };

/** PAL's own map from each module it wrote to the C declaration it came from (source_range_info.json), 1-based lines. */
async function origins(out: string, root: string): Promise<Map<string, ModuleOrigin> | string> {
  const text = await readFile(join(out, "source_range_info.json"), "utf8").catch(() => undefined);
  if (text === undefined) return "PAL wrote no source_range_info.json";
  try {
    const info = JSON.parse(text) as { sourceFiles?: { uri?: string; modules?: { fstFile?: string; declName?: string; sourceRange?: { start?: { line?: number; character?: number }; end?: { line?: number; character?: number } } }[] }[] };
    const map = new Map<string, ModuleOrigin>();
    for (const file of info.sourceFiles ?? []) {
      const uri = file.uri ?? "";
      const path = uri.startsWith("file:///./") ? resolve(root, uri.slice("file:///./".length)) : uri.startsWith("file://") ? fileURLToPath(uri) : undefined;
      for (const module of file.modules ?? []) {
        if (typeof module.fstFile !== "string" || typeof module.declName !== "string") continue;
        const range = module.sourceRange;
        map.set(module.fstFile, {
          declName: module.declName, file: path,
          start: { line: (range?.start?.line ?? -1) + 1, character: range?.start?.character ?? 0 },
          end: { line: (range?.end?.line ?? -1) + 1, character: range?.end?.character ?? 0 },
        });
      }
    }
    return map;
  } catch (error) {
    return `PAL's source_range_info.json can't be read: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/**
 * Whether a line of generated F* is one of PAL's own facts (`pal`), an outside function's assumed contract (`external`
 * for a body PAL had none of, `pure` for a `_pure` declaration), or neither, by what PAL writes there and in which module.
 */
function palWrote(lines: readonly string[], index: number, module: string, origin: ModuleOrigin | undefined): "external" | "pure" | "pal" | undefined {
  const line = lines[index]!;
  if (targetFact.test(line)) return "pal";
  if (origin === undefined) return undefined;
  const name = escapeRegex(origin.declName);
  if (module === `Global_${origin.declName}` && new RegExp(`^assume val (?:addr_var_${name}|addr_var_${name}_not_null|var_${name}|acquire_var_${name}|elem_off_var_${name}|acquire_elem_var_${name}) :`).test(line)) return "pal";
  if (module !== `Func_${origin.declName}`) return undefined;
  if (/^assume val acquire_literal_\d+ : unit -> stt_ghost unit emp_inames emp$/.test(line)) return "pal";
  if (new RegExp(`^assume val func_${name} `).test(line)) return "pure";
  if (line === "  assume (pure False);" && lines[index - 1] === "  (* external: the contract is assumed *)" && lines[index - 2] === "{" && lines[index + 1] === "  unreachable ()" && lines[index + 2] === "}") return "external";
  return undefined;
}

/** A function module's contract as PAL writes it: its signature with any `divergent` set apart, or a `_pure` one's type. */
type Contract = { text: string; divergent: boolean };

/** The contract of `Func_<name>` in its interface (or, for a `_pure` function, its implementation), or none. */
function contractOf(name: string, fst: string, fsti: string | undefined): Contract | undefined {
  const lines = (fsti ?? "").split("\n");
  const at = lines.findIndex(line => line.startsWith(`fn func_${name} `) || line === `fn func_${name}`);
  if (at >= 0) return { text: lines.slice(at).join("\n").trim(), divergent: lines[at - 1] === "divergent" };
  const pure = new RegExp(`^(?:assume val|let(?: rec)?) func_${escapeRegex(name)} ([^]*?)(?: =\\n|\\n\\n|$)`, "m").exec(fst);
  return pure ? { text: pure[1]!.trim(), divergent: false } : undefined;
}

/** One declaration of PAL's IR: the name it declares (none for an `_include_pulse` or what has no call shape) and how many `_inline_pulse` it holds. */
export function irDeclarations(ir: string): { name: string | undefined; inline: number; text: string }[] {
  const found: { name: string | undefined; inline: number; text: string }[] = [];
  for (const chunk of ir.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const text = chunk.split("\n").filter(line => !line.startsWith("// ")).join("\n").trim();
    if (!text) continue;
    const first = text.split("\n")[0]!;
    const let_ = /^_let(?:_rec)?\(|^_letimpure\(/.test(first);
    const name = /^_include_pulse\(/.test(first) ? undefined : (let_ ? /^\w+\(.*?([A-Za-z_]\w*)\s*\(/ : /([A-Za-z_]\w*)\s*\(/).exec(first)?.[1];
    found.push({ name, inline: (text.match(/(?<![\w$])_inline_pulse\s*\(/g) ?? []).length, text });
  }
  return found;
}

export type PalTrustOptions = { runs: readonly PalRun[]; root: string; owned?: (path: string) => boolean };

/**
 * One C file of a run as both preprocessors print it: the tokens PAL reads and their top-level declarations; the same
 * with pal.h's annotations taken out, and the build's, assert and numbers read alike in both; the build's command; and
 * the C standard each reads.
 */
type Reading = {
  file: string; tokens: CToken[]; raw: CDeclaration[]; read: CToken[]; build: CToken[]; command: FileCommand; standards: { pal: string; build: string };
  /** The files each compiler opened, from its own dependency output, which no directive in a file can change. */
  opened: { pal: string[]; build: string[] };
};

/** The C standard a preprocessor command reads, as its `__STDC_VERSION__`. */
async function standard(command: (file: string, dependencies: string) => FileCommand): Promise<string> {
  const probe = await preprocessProbe("pdd_kit_standard __STDC_VERSION__\n", command);
  const tokens = preprocessedTokens(probe.stdout);
  const at = tokens.findIndex(token => token.text === "pdd_kit_standard");
  return probe.code === 0 && at >= 0 ? tokens[at + 1]?.text ?? "?" : "?";
}

/** The year in the names of the C standards a `__STDC_VERSION__` stands for, as `-std` and CMake's `CMAKE_C_STANDARD` spell them. */
const standardYears = new Map([["199901L", "99"], ["201112L", "11"], ["201710L", "17"], ["202311L", "23"]]);

/** How to make the build read the C standard PAL reads, `__STDC_VERSION__ pal`: the flag to set, where to set it, and its name in CMake. */
function standardFix(pal: string): string {
  const year = standardYears.get(pal);
  if (year === undefined) return "pin the build to the standard PAL reads with -std in $CFLAGS, or give both a compilation database that names one";
  return `build it as C${year}, the standard PAL reads: put -std=c${year} in $CFLAGS (CFLAGS=-std=c${year}; -std=gnu${year} keeps GNU extensions), or, when a compilation database gives the flags, set C${year} in the build that writes it (CMake: CMAKE_C_STANDARD ${year})`;
}

/** A function the proof takes from another file's body, which the link must bind to that body: its name and the file PAL proved it in. */
type Link = { name: string; binder: string };

/** The tokens' files as paths, read from the folder the preprocessor ran in; `<built-in>` and the like stay as they are. */
const located = (tokens: CToken[], cwd: string) => tokens.map(token => token.file.startsWith("<") ? token : { ...token, file: resolve(cwd, token.file) });

/** The `-I` folders PAL had that the build has too: all but the PAL checkout's own `test`, which holds its pal.h. */
const buildIncludes = (command: PalCommand) => command.options.flatMap((option, index) => option === "-I" && command.options[index + 1] !== join(command.home, "test") ? [command.options[index + 1]!] : []);

/**
 * Every C file the git PATH's absolute folders name tracks in the repository at `root`; when no git repository holds `root`,
 * every C file under it outside hidden folders and node_modules; or why which C files the repository holds can't be told:
 * git's listing fails or can't be read, or a folder the walk must read can't be, or holds a name that isn't UTF-8.
 */
async function repositoryCFiles(root: string): Promise<string[] | string> {
  const git = programOnPath("git");
  // Read as the bytes git printed, so a name that isn't UTF-8 is refused rather than changed in the decoding.
  const listed = git === undefined ? undefined : spawnSync(git, ["ls-files", "-z", "--", "*.c"], { cwd: root, env: { ...process.env, LC_ALL: "C" }, maxBuffer: 1 << 28 });
  if (listed?.status === 0) {
    const read = readNulList(listed.stdout);
    return read.unread.length ? `git ls-files -z lists them in a way pdd-kit can't read (${read.unread.slice(0, 3).join("; ")})` : read.records.map(file => resolve(root, file));
  }
  // In a repository the walk is no listing: git can track C files in the hidden folders and node_modules it skips.
  const repository = await gitRepositoryOf(root);
  if (repository !== undefined) {
    if (listed === undefined) return `git isn't in the PATH's absolute folders, and ${repository}`;
    const failed = listed.error ? `can't be run (${listed.error.message})` : listed.signal ? `is stopped by ${listed.signal}` : `exits ${listed.status}`;
    return `git ls-files -z ${failed} (run it in ${root} to see why)`;
  }
  const found: string[] = [];
  const unreadable: string[] = [];
  const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const walk = async (dir: string) => {
    // Names read as the bytes the folder holds, so one that isn't UTF-8 is refused rather than changed in the decoding.
    const entries = await readdir(dir, { withFileTypes: true, encoding: "buffer" }).catch((error: NodeJS.ErrnoException) => { unreadable.push(`the folder ${dir} can't be read (${error.code ?? error.message})`); return []; });
    for (const entry of entries) {
      let name: string;
      try {
        name = utf8.decode(entry.name);
      } catch {
        unreadable.push(`the folder ${dir} holds a name that isn't UTF-8`);
        continue;
      }
      if (name.startsWith(".") || name === "node_modules") continue;
      if (entry.isDirectory()) await walk(join(dir, name));
      else if (name.endsWith(".c")) found.push(join(dir, name));
    }
  };
  await walk(root);
  return unreadable.length ? unreadable.slice(0, 3).join("; ") : found;
}

/**
 * What makes `root` part of a git repository, as git finds one from the folder it runs in: GIT_DIR, or a .git in that folder's
 * real path or a folder above it; or that whether one does can't be told. None when no folder from the real path up to the
 * filesystem's root holds a .git. A real path that can't be found, or a .git that can't be looked at, counts as one.
 */
async function gitRepositoryOf(root: string): Promise<string | undefined> {
  if (process.env.GIT_DIR) return `GIT_DIR=${process.env.GIT_DIR} names a git repository`;
  // git looks up from the folder the system gives it, a path with no links in it: the folders above a link are not its.
  let real: string;
  try {
    real = realPathAsStored(root);
  } catch (error) {
    return `whether a git repository holds ${root} can't be told, since its real path can't be found (${(error as NodeJS.ErrnoException).code ?? String(error)})`;
  }
  for (let dir = real; ; dir = dirname(dir)) {
    const marker = join(dir, ".git");
    const absent = await lstat(marker).then(() => false, (error: NodeJS.ErrnoException) => error.code === "ENOENT" || error.code === "ENOTDIR");
    if (!absent) return `${marker} makes this a git repository`;
    if (dirname(dir) === dir) return undefined;
  }
}

/**
 * What PAL read of `file` and what the build compiles of it, from both preprocessors' `-E` output, or why they can't
 * be read. The build's assert is read from its expansion of a probe, built the same way. `database` is the command the
 * gate checked for the file, never one read again: what both preprocessors run is what was checked.
 */
async function readBoth(file: string, command: PalCommand, cwd: string, expansions: Map<string, ReturnType<typeof assertExpansion>>, database: DatabaseCommand | undefined | string): Promise<Reading | string> {
  if (typeof database === "string") return database;
  const includes = buildIncludes(command);
  const dependencies = await mkdtemp(join(tmpdir(), "pdd-kit-dependencies-"));
  const [palDependencies, buildDependencies] = [join(dependencies, "pal.d"), join(dependencies, "build.d")];
  const pal = palPreprocessor(command, database, file, cwd, ["-MD", "-MF", palDependencies]);
  const build = buildCommand(database, includes, file, ["-E", "-MD", "-MF", buildDependencies], cwd);
  const [palOutput, buildOutput, opened] = await (async () => {
    try {
      const ranPal = await runCommand(pal.argv, pal.cwd);
      const ranBuild = await runCommand(build.argv, build.cwd);
      const read = (path: string, from: string) => readFile(path, "utf8").then(text => readDepfile(text, from), () => undefined);
      return [ranPal, ranBuild, { pal: await read(palDependencies, pal.cwd), build: await read(buildDependencies, build.cwd) }] as const;
    } finally {
      await rm(dependencies, { recursive: true, force: true });
    }
  })();
  if (palOutput.code !== 0) return `PAL's preprocessor fails on it: ${showCommand(pal.argv)}: ${errorTail(palOutput)}`;
  if (buildOutput.code !== 0) return `the build's preprocessor fails on it: ${showCommand(build.argv)}: ${errorTail(buildOutput)}`;
  if (opened.pal === undefined || opened.build === undefined) return "a preprocessor wrote no dependency file, so the files it opened can't be read";
  for (const [who, depfile] of [["PAL's", opened.pal], ["the build's", opened.build]] as const) {
    if (depfile.unread.length) return `${who} preprocessor wrote a dependency file pdd-kit can't read whole (${depfile.unread.slice(0, 3).join("; ")}), so the files it opened can't be told`;
  }
  const key = JSON.stringify(buildCommand(database, includes, "", ["-E"], cwd));
  if (!expansions.has(key)) {
    const probe = await preprocessProbe(assertProbeSource, (probeFile, dependencies) => buildCommand(database, includes, probeFile, ["-E", "-MD", "-MF", dependencies], cwd));
    expansions.set(key, probe.code === 0 ? assertExpansion(probe.stdout) : undefined);
  }
  const tokens = located(preprocessedTokens(palOutput.stdout), pal.cwd);
  const standards = {
    pal: await standard((probeFile, dependencies) => palPreprocessor(command, database, probeFile, cwd, ["-MD", "-MF", dependencies])),
    build: await standard((probeFile, dependencies) => buildCommand(database, includes, probeFile, ["-E", "-MD", "-MF", dependencies], cwd)),
  };
  return {
    standards,
    file,
    tokens,
    raw: topLevelDeclarations(tokens),
    read: withLiteralKeys(withPalAssert(withoutPalAnnotations(tokens))),
    build: withLiteralKeys(withBuildAssert(withoutPalAnnotations(located(preprocessedTokens(buildOutput.stdout), build.cwd)), expansions.get(key))),
    command: build,
    opened: { pal: opened.pal.records, build: opened.build.records },
  };
}

/** The tokens of a declaration outside every bracket: its specifiers, qualifiers and names. */
function outermost(tokens: readonly CToken[]): CToken[] {
  let depth = 0;
  const kept: CToken[] = [];
  for (const token of tokens) {
    if (["(", "[", "{"].includes(token.text)) depth++;
    else if ([")", "]", "}"].includes(token.text)) depth--;
    else if (depth === 0) kept.push(token);
  }
  return kept;
}

/**
 * A path spelled as PAL spells a file on Windows (src/vfs.rs at the pinned commit), `/` for each `\`, to be compared
 * with the absolute path PAL makes of its input; as it is elsewhere. It names no repository path and keys nothing.
 */
const palSpelling = (path: string) => sep === "\\" ? path.replace(/\\/g, "/") : path;

/**
 * The path PAL makes of an input it is given (Rust's std::path::absolute, src/vfs.rs and src/main.rs at the pinned
 * commit): on POSIX the current folder, as getcwd gives it, then the path's parts with `.` parts and repeated slashes
 * dropped and `..` kept; on Windows the full path, with / for \.
 */
function palInput(path: string): string {
  if (sep === "\\") return palSpelling(resolve(path));
  const lead = path.startsWith("//") && !path.startsWith("///") ? "//" : "/";
  const parts = (path.startsWith("/") ? path : `${process.cwd()}/${path}`).split("/").filter(part => part !== "" && part !== ".");
  return `${lead}${parts.join("/")}`;
}

/** The tokens of each file, in the order the preprocessor printed them. */
function byFile(tokens: readonly CToken[]): Map<string, CToken[]> {
  const files = new Map<string, CToken[]>();
  for (const token of tokens) files.set(token.file, [...files.get(token.file) ?? [], token]);
  return files;
}

/** The name of the top-level declaration each token is part of: the function it defines or declares, else an object, else a tag. */
function declarationNames(tokens: readonly CToken[]): Map<CToken, string> {
  const names = new Map<CToken, string>();
  for (const declaration of topLevelDeclarations(tokens)) {
    const name = declaration.functions[0] ?? declaration.objects[0] ?? declaration.tag;
    if (name !== undefined) for (const token of declaration.tokens) names.set(token, name);
  }
  return names;
}

/** The top-level declarations of function `name` in what PAL read, with a token on the lines PAL's output gives for it, in the file it gives. */
const declarationsAt = (readings: readonly Reading[], origin: ModuleOrigin, name: string) => readings.flatMap(reading => reading.raw).filter(declaration =>
  declaration.functions.includes(name) && declaration.tokens.some(token => token.file === origin.file && token.line >= origin.start.line && token.line <= origin.end.line));

type FuncModule = { run: number; module: string; origin: ModuleOrigin; kind: "external" | "pure" | "defined"; contract: Contract | undefined; clean: boolean };

/** The trust account of PAL's runs, as lines ending with the verdict, and whether it holds. */
export async function palTrust(options: PalTrustOptions): Promise<{ text: string; ok: boolean }> {
  const root = resolve(options.root);
  const show = (path: string) => shownPath(root, path);
  const lines: string[] = [];
  let problems = 0;
  const fail = (line: string) => { problems++; lines.push(line); };
  const sources = new Map<string, SourceText>();
  const read = async (path: string) => {
    if (!sources.has(path)) {
      const text = await readFile(path, "utf8").catch(() => undefined);
      if (text === undefined) return undefined;
      sources.set(path, readSourceText(path, text, "c"));
    }
    return sources.get(path);
  };
  const functions: FuncModule[] = [];
  /** Each contract a run's spec headers state, where PAL's run on the header alone places it. */
  const stated: { run: number; origin: ModuleOrigin; contract: Contract | undefined }[] = [];
  const sites: Site[] = [];
  const place = async (origin: ModuleOrigin | undefined) => origin?.file === undefined ? undefined : await read(origin.file);
  const at = (token: CToken | undefined) => token === undefined ? "?" : `${show(token.file)}:${token.line}`;
  /** What PAL read of each run's C files, and the build's command for each, by run. */
  const readings: Reading[][] = [];
  const expansions = new Map<string, ReturnType<typeof assertExpansion>>();
  const includes = new Set<string>();
  const links: Link[] = [];
  const cwd = process.cwd();
  const realRoot = realPathAsStored(root);
  /**
   * Whether `file` is one of the repository's, its real path inside the repository's, however a compiler spells it;
   * undefined when its real path can't be read, which tells nothing either way.
   */
  const ours = (file: string): boolean | undefined => {
    let real: string;
    try {
      real = realPathAsStored(file);
    } catch {
      return undefined;
    }
    return real === realRoot || real.startsWith(`${realRoot}${sep}`);
  };
  const directives = new Map<string, Promise<number[] | undefined>>();
  /** The lines of `file` that hold a #line directive or a line marker, read once each; undefined when it can't be read. */
  const directivesIn = (file: string) => {
    if (!directives.has(file)) directives.set(file, readFile(file, "utf8").then(lineDirectives, () => undefined));
    return directives.get(file)!;
  };
  /** Fails each #line directive or line marker in the repository's `file`, and the file when it can't be read to tell. */
  const refuseDirectives = async (file: string) => {
    const found = await directivesIn(file);
    if (found === undefined) fail(`DRIFT      ${show(file)}  can't be read, so whether a #line directive or line marker in it renames the lines after it can't be told`);
    else for (const line of found) fail(`DRIFT      ${show(file)}:${line}  a #line directive or line marker renames the lines after it, so what PAL proved in them can't be told from what the build compiles: remove it`);
  };
  const palHeaders = new Map<string, Promise<boolean>>();
  /** Whether `file` is a pal.h that is the PAL checkout's own, byte for byte. */
  const isPalHeader = (file: string, home: string) => {
    if (!palHeaders.has(file)) palHeaders.set(file, basename(file) !== "pal.h" ? Promise.resolve(false) : Promise.all([readFile(file, "utf8"), readFile(join(home, "test", "pal.h"), "utf8")]).then(([mine, pal]) => mine === pal, () => false));
    return palHeaders.get(file)!;
  };
  const databases = new Map<string, Promise<DatabaseCommand | undefined | string>>();
  /** The build's preprocessor on `file`, its dependency file, if its flags ask for one, kept out of the repository. */
  const preprocessed = async (database: DatabaseCommand | undefined, file: string) => {
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-preprocessed-"));
    try {
      return await runCommand(buildCommand(database, [...includes], file, ["-E", "-MD", "-MF", join(dir, "deps.d")], cwd).argv, cwd);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
  /** Each file whose database command the gate refused, by why: no compiler runs on it for any later check. */
  const refused = new Map<string, string>();
  const symbols = new Map<string, Promise<ObjectSymbols | ObjectProblem>>();
  /** The symbols of the object the build compiles of `file`, once each; a file with no build command is one it can't compile. */
  const symbolsOf = (file: string): Promise<ObjectSymbols | ObjectProblem> => {
    if (!symbols.has(file)) {
      symbols.set(file, (async () => {
        if (!databases.has(file)) databases.set(file, databaseCommand(file));
        const database = await databases.get(file)!;
        if (typeof database === "string") return { reason: database, compiled: false };
        // A command the gate refused is never run, for this check either: its object may define anything, so it counts as one compiled.
        if (refused.has(file)) return { reason: refused.get(file)!, compiled: true };
        // A command the reading can't rebuild is never run: its object may define anything, so it counts as one compiled.
        if (database?.problem !== undefined) return { reason: `${database.database}'s command for it can't be read as PAL reads it: ${database.problem}`, compiled: true };
        return objectSymbols(file, (source, mode) => buildCommand(database, [...includes], source, mode, cwd));
      })());
    }
    return symbols.get(file)!;
  };

  for (const [index, run] of options.runs.entries()) {

    const out = resolve(root, run.out);
    const diagnostics = (await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined))?.trim();
    if (diagnostics !== "{}") fail(`PAL        ${show(out)}/diagnostics.json is ${diagnostics === undefined ? "missing" : `not {}: ${diagnostics.slice(0, 300)}`}`);
    const names = (await readdir(out).catch(() => [] as string[])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
    const map = await origins(out, root);
    if (typeof map === "string") { fail(`PAL        ${map}`); continue; }
    for (const file of [...run.files, ...run.specs.map(spec => spec.file)]) if (await read(resolve(root, file)) === undefined) fail(`PROBLEM    ${show(resolve(root, file))} can't be read`);
    // Where each spec header states a contract, by PAL's own run on the header alone.
    for (const spec of run.specs) {
      if (spec.out === undefined) continue;
      const specMap = await origins(resolve(root, spec.out), root);
      if (typeof specMap === "string") continue;
      for (const [file, origin] of specMap) {
        if (!file.startsWith("Func_") || origin.file === undefined) continue;
        const module = file.slice(0, -".fst".length);
        const fst = await readFile(join(resolve(root, spec.out), file), "utf8").then(found => found.replace(/\r\n/g, "\n"), () => "");
        const fsti = await readFile(join(resolve(root, spec.out), `${module}.fsti`), "utf8").then(found => found.replace(/\r\n/g, "\n"), () => undefined);
        stated.push({ run: index, origin, contract: contractOf(origin.declName, fst, fsti) });
      }
    }

    const errored = new Set<string>();
    for (const name of names) {
      const module = name.replace(/\.fsti?$/, "");
      const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
      if (messages === undefined) { fail(`F*         ${name}: F* wasn't run on it, or its messages weren't kept in ${name}.messages`); errored.add(module); continue; }
      const { messages: read_, errorsReported, unreadable } = readFStarMessages(messages);
      for (const line of unreadable) fail(`F*         ${name}: a line F* printed that pdd-kit can't read: ${line.slice(0, 200)}`);
      // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
      if (errorsReported > 0 && !read_.some(message => message.level === "Error")) { fail(`F*         ${name}: F* says it reported ${errorsReported} error(s), and none of them is in its messages`); errored.add(module); }
      for (const message of read_) {
        const at = `${basename(message.file ?? name)}:${message.line}`;
        if (message.level === "Error") { fail(`F*         ERROR ${message.number} ${at}: ${message.text.slice(0, 300)}`); errored.add(basename(message.file ?? name).replace(/\.fsti?$/, "")); }
        else if (message.number === tacticAdmit) fail(`ESCAPE     F* reports 296, a goal a tactic admitted, ${at}: ${message.text.slice(0, 300)}`);
        else if (message.number === escapeReport) {
          // F* checks a module's dependencies with it when their checked files aren't there yet, so a target fact can be another generated module's.
          const about = basename(message.file ?? "").replace(/\.fsti?$/, "");
          const reported = /^Admitting a top-level assumption (\S+)\.Palow_(?:little_endian|ptr_64|max_align)$/.exec(message.text.trim());
          const line = names.includes(`${about}.fst`) ? (await readFile(join(out, `${about}.fst`), "utf8")).replace(/\r\n/g, "\n").split("\n")[message.line - 1] : undefined;
          if (reported?.[1] === about && line !== undefined && targetFact.test(line)) continue;
          fail(`ESCAPE     F* reports 335, ${at}: ${message.text.slice(0, 300)}`);
        }
      }
    }

    for (const name of names.filter(entry => entry.endsWith(".fst"))) {
      const module = name.slice(0, -".fst".length);
      const origin = map.get(name);
      const text = (await readFile(join(out, name), "utf8")).replace(/\r\n/g, "\n");
      const fsti = await readFile(join(out, `${module}.fsti`), "utf8").then(found => found.replace(/\r\n/g, "\n"), () => undefined);
      let assumed: "external" | "pure" | undefined;
      let escapes = 0;
      for (const [file, body] of [[name, text], ...fsti === undefined ? [] : [[`${module}.fsti`, fsti]]] as const) {
        const generated = body.split("\n");
        const lineFeedsOnly = !/[\r\u2028\u2029]/.test(body);
        if (!lineFeedsOnly) fail(`ESCAPE     generated ${file}: a line end other than a line feed (a carriage return alone, or U+2028 or U+2029), which F* reads as a new line, so no line counts as one PAL wrote`);
        for (const marker of scanFStarSource(body)) {
          const declaration = /^ */.exec(generated[marker.line - 1]!)![0].length;
          const wrote = lineFeedsOnly && marker.marker === "assume" && marker.columns.length === 1 && marker.columns[0] === declaration ? palWrote(generated, marker.line - 1, module, origin) : undefined;
          if (wrote === "pal") continue;
          if ((wrote === "external" || wrote === "pure") && file === name) { assumed = wrote; continue; }
          escapes++;
          fail(`ESCAPE     generated ${file}:${marker.line}: ${marker.marker}: ${marker.text}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
        }
      }
      const standard = palFiles.has(name) || palModule.exec(name)?.[1] === origin?.declName;
      if (!standard) {
        const source = await place(origin);
        sites.push(source === undefined
          ? { label: `module ${module}, Pulse an _include_pulse brings in that PAL places in no source this gate read`, anchors: [] }
          : { label: `module ${module}, raw Pulse an _include_pulse brings in`, source, anchors: [origin!.start.line] });
        continue;
      }
      if (origin === undefined || module !== `Func_${origin.declName}`) continue;
      functions.push({ run: index, module, origin, kind: assumed ?? "defined", contract: contractOf(origin.declName, text, fsti), clean: !escapes && !errored.has(module) });
    }

    // Each _inline_pulse PAL's IR shows, at the declaration PAL's output places.
    const ir = await readFile(join(out, palIrFile), "utf8").catch(() => undefined);
    if (ir === undefined) fail(`PAL        ${show(out)}/${palIrFile} is missing: the IR \`pal --print-ir\` prints, which shows each _inline_pulse, wasn't kept`);
    for (const declaration of ir === undefined ? [] : irDeclarations(ir)) {
      if (!declaration.inline) continue;
      const origin = [...map.values()].find(found => found.declName === declaration.name);
      const source = await place(origin);
      for (let count = 0; count < declaration.inline; count++) {
        sites.push(source === undefined || origin === undefined
          ? { label: `_inline_pulse in ${declaration.name ?? declaration.text.split("\n")[0]!.slice(0, 60)}, which PAL places in no source this gate read`, anchors: [] }
          : { label: `_inline_pulse in ${declaration.name}, raw Pulse the proof takes as written`, source, anchors: [origin.start.line], through: origin.end.line });
      }
    }

    // The C as PAL read it and as the build compiles it, from both preprocessors.
    const argv = await readFile(join(out, palArgvFile), "utf8").catch(() => undefined);
    const command = argv === undefined ? `${show(out)}/${palArgvFile} is missing` : readPalCommand(argv, cwd);
    const here: Reading[] = [];
    readings.push(here);
    if (typeof command === "string") {
      fail(`PAL        PAL's command line can't be read (${command}), so the C can't be read as PAL read it`);
      continue;
    }
    for (const dir of buildIncludes(command)) includes.add(dir);
    for (const entry of run.files) {
      const file = resolve(root, entry);
      const input = palInput(entry);
      // PAL opens its input as the system reads it, where `..` after a link leads out of the link's target; the gate reads
      // the file by its path with `..` folded. Unless both name one file, what PAL read can't be told. Only the system's own
      // lookup tells: Node's JavaScript realpath folds `..` itself before it looks, so it is never the fallback here.
      if (palInput(file) !== input) {
        let same = false;
        try {
          same = realpathSync.native(input) === realpathSync.native(file);
        } catch {
          same = false;
        }
        if (!same) {
          fail(`PAL        ${show(file)}  PAL is given ${input}, whose \`..\` doesn't reach the same file as ${file}, so what PAL read can't be told: name the file without \`..\``);
          continue;
        }
      }
      // PAL keeps a declaration only when clang names its file exactly as the absolute path PAL makes of its input
      // (std::path::absolute, with / for \ on Windows: src/vfs.rs and src/main.rs; src/pass/prune.rs), and clang names the
      // file as the compilation database's command spells it, from the command's folder: spelled any other way, as a path
      // relative to that folder is, PAL keeps none of the file.
      if (!databases.has(file)) databases.set(file, databaseCommand(file));
      const database = await databases.get(file)!;
      // A command the reading can't rebuild as clang reads it is refused before any compiler runs on it: its driver, its
      // preprocessors and its object are never asked, and nothing more of the file is read. The file is taken out of the
      // command's other words where one spells it as PAL's input; a word an option takes that spells it too would leave
      // the build's command and PAL's preprocessor without that option's operand.
      const refuse = (why: string) => {
        refused.set(file, why);
        fail(`PAL        ${show(file)}  ${why}`);
      };
      if (typeof database === "object" && database.problem !== undefined) {
        refuse(`${show(database.database)}'s command for it can't be read as PAL reads it: ${database.problem}`);
        continue;
      }
      if (typeof database === "object" && database.words !== undefined) {
        const driven = await driverInput(command, database.directory, database.compiler, database.words);
        if ("problem" in driven) {
          refuse(`${show(database.database)}'s command for it can't be read as the driver of PAL's clang reads it (${driven.problem}), so which file PAL translates can't be told`);
          continue;
        }
        if (palSpelling(driven.input) !== input) {
          refuse(`${show(database.database)}'s command for it compiles ${driven.input}, and PAL translates none of a file its command names any other way than as the absolute path PAL is given, ${input}: write the command with the file's absolute path, as CMake and Bear do`);
          continue;
        }
      }
      const reading = await readBoth(file, command, cwd, expansions, database);
      if (typeof reading === "string") {
        fail(`DRIFT      ${show(file)}  ${reading}, so what PAL proved can't be compared with what the build compiles`);
        // Directives are lexical: the file holds them whether or not a preprocessor read it, and one may be why it didn't.
        await refuseDirectives(file);
        continue;
      }
      here.push(reading);
      lines.push(`compared   ${show(file)}  as PAL reads it and as the build compiles it: ${showCommand(reading.command.argv.filter((word, at, argv) => word !== "-MD" && word !== "-MF" && argv[at - 1] !== "-MF"))}`);
    }

    // _pal_admit, however a macro spelled it: the annotation PAL reads it by.
    const admits = new Map<string, CToken>();
    for (const reading of here) for (const annotation of palAnnotations(reading.tokens)) if (annotation.value === "pal-admit") admits.set(at(annotation.token), annotation.token);
    for (const [where] of admits) fail(`ASSUMPTION ${where}  _pal_admit assumes the function's contract, whatever comment it has: prove it instead`);

    // Every file of the repository each C file reads, as PAL reads it and as the build compiles it, token for token:
    // pal.h's annotations taken out, assert and numbers read alike, and nothing else. Which files those are comes from
    // each compiler's own record of the files it opened (-MD), which no directive can change. The file a token belongs
    // to comes from the line markers, which a #line directive or a GNU line marker would rename, so the repository's
    // files may hold neither, and a marker may name no file but one its compiler opened. pal.h is PAL's own, and a
    // spec header and what only it brings in are the proof's alone.
    const specs = new Set(command.includes);
    for (const reading of here) {
      const opened = { pal: new Set(reading.opened.pal), build: new Set(reading.opened.build) };
      const files: string[] = [];
      for (const file of new Set([...opened.pal, ...opened.build])) {
        const mine = ours(file);
        if (mine === undefined) fail(`DRIFT      ${show(file)}  a compiler opened it, but its real path can't be read, so whether it is one of the repository's files can't be told`);
        else if (mine) files.push(file);
      }
      for (const file of files) await refuseDirectives(file);
      for (const [view, tokens, files_] of [["PAL's preprocessor", reading.tokens, opened.pal], ["the build's preprocessor", reading.build, opened.build]] as const) {
        const named = new Set(tokens.map(token => token.file).filter(file => !file.startsWith("<")));
        for (const file of named) {
          if (!files_.has(file) || !existsSync(file)) fail(`DRIFT      ${show(file)}  ${view} labels lines of ${show(reading.file)} with it, a file it never opened${existsSync(file) ? "" : " and that doesn't exist"}, so what those lines are can't be told`);
        }
      }
      if (reading.standards.pal !== reading.standards.build) {
        fail(`DRIFT      ${show(reading.file)}  PAL reads it as C of __STDC_VERSION__ ${reading.standards.pal} and the build as ${reading.standards.build}: ${standardFix(reading.standards.pal)}`);
      }
      const palFiles = byFile(reading.read);
      const buildFiles = byFile(reading.build);
      const palNames = declarationNames(reading.read);
      const buildNames = declarationNames(reading.build);
      for (const file of files) {
        if (await isPalHeader(file, command.home)) continue;
        const pal = palFiles.get(file) ?? [];
        const build = buildFiles.get(file) ?? [];
        if (!opened.build.has(file)) {
          // A file only PAL opens: a spec header, or one only a spec header brings in, is the proof's alone.
          if (specs.has(file) || (pal.length && pal.every(token => token.stack?.some(entry => specs.has(resolve(reading.command.cwd, entry))) ?? false))) continue;
          fail(`DRIFT      ${show(file)}  PAL reads it in ${show(reading.file)}, and the build doesn't`);
          continue;
        }
        if (!opened.pal.has(file)) {
          fail(`DRIFT      ${show(file)}  the build reads it in ${show(reading.file)}, and PAL doesn't`);
          continue;
        }
        for (const differs of differences(pal, build)) {
          const where = differs.a[0] ?? differs.b[0] ?? differs.at;
          const name = where && (palNames.get(where) ?? buildNames.get(where));
          fail(`DRIFT      ${at(where)}  ${name === undefined ? "" : `in ${name}: `}PAL reads \`${shown(differs.a) || "nothing"}\` where the build compiles \`${shown(differs.b) || "nothing"}\``);
        }
      }
    }

    // Each function PAL proved a body for with external linkage: the link must bind that body, so the object of the
    // file whose C defines it must hold its one strong definition, whatever the C says of it (`inline`, `extern
    // inline`, a weak attribute, an asm label); only one declared static binds no other file's calls. PAL renames a
    // static function apart from another file's of the same name.
    for (const reading of here) {
      for (const proved of functions.filter(entry => entry.run === index && entry.kind === "defined" && !/^__pal_tu_[0-9a-f]+_/.test(entry.origin.declName))) {
        const name = proved.origin.declName;
        const declarations = reading.raw.filter(declaration => declaration.functions.includes(name));
        if (!declarations.some(declaration => declaration.body && declaration.functions[0] === name)) continue;
        if (declarations.some(declaration => outermost(declaration.tokens).some(token => token.text === "static"))) continue;
        links.push({ name, binder: reading.file });
      }
    }
  }

  for (const assumed of functions.filter(entry => entry.kind !== "defined")) {
    const { origin, contract } = assumed;
    const name = origin.declName;
    if (origin.file !== undefined && basename(origin.file) === "pal.h") { lines.push(`pal.h      ${name}  an outside function pal.h itself declares`); continue; }
    const source = await place(origin);
    // A declaration with a body PAL wrote no body for is one it was told not to read: _pal_admit, however spelled.
    const declarations = declarationsAt(readings[assumed.run] ?? [], origin, name);
    if (declarations.some(declaration => declaration.body)) {
      fail(`ASSUMPTION ${at(declarations.find(declaration => declaration.body)!.tokens[0])}  ${name} has a body that PAL took as an outside function's (_pal_admit, however it is spelled), whatever comment it has: prove it instead`);
      continue;
    }
    const proved = functions.find(other => other.kind === "defined" && other.clean && other.origin.declName === name && other.contract !== undefined && contract !== undefined
      && other.contract.text === contract.text && (!other.contract.divergent || contract.divergent));
    const label = `${assumed.kind === "pure" ? "the _pure" : "the"} outside function ${name}, whose contract PAL assumes`;
    if (proved !== undefined && proved.origin.file !== undefined) {
      lines.push(`proved     ${name}  PAL wrote a proved ${proved.module} with the same contract from ${show(proved.origin.file)}`);
      const definer = (readings[proved.run] ?? []).find(reading => reading.raw.some(declaration => declaration.body && declaration.functions[0] === name));
      links.push({ name, binder: definer?.file ?? proved.origin.file });
      sites.push({ label, ...source === undefined ? {} : { source }, anchors: source === undefined ? [] : [origin.start.line], optional: true });
      continue;
    }
    // The comment sits on the contract: where a spec header states it, by PAL's run on the header alone; else on the
    // declaration PAL reads it at, which must then show the contract it takes on trust.
    const spec = stated.find(entry => entry.run === assumed.run && entry.origin.declName === name && entry.contract !== undefined && entry.contract.text === contract?.text);
    const specSource = await place(spec?.origin);
    if (spec !== undefined && specSource !== undefined) { sites.push({ label, source: specSource, anchors: [spec.origin.start.line] }); continue; }
    if (source === undefined) { sites.push({ label, anchors: [] }); continue; }
    const functional = contract !== undefined && /\b(?:requires|ensures) +pure\b|\bPure\b/.test(contract.text);
    if (!declarations.length) {
      fail(`MISSING    ${label}  ${show(source.path)}:${origin.start.line}  (PAL places its declaration here, but the C as PAL's preprocessor prints it has no declaration of ${name} on these lines, so whether it states the contract can't be read)`);
      continue;
    }
    const states = declarations.some(declaration => palAnnotations(declaration.tokens).some(annotation => annotation.value === "pal-requires" || annotation.value === "pal-ensures"));
    if (functional && !states) {
      fail(`MISSING    ${label}  ${show(source.path)}:${origin.start.line}  (PAL reads its contract at this declaration, which doesn't state it: write the contract and its TRUSTED comment on the declaration PAL reads, the last one it sees, or remove the redeclaration)`);
      continue;
    }
    sites.push({ label, source, anchors: [origin.start.line] });
  }

  // Each function whose proved body the link must bind: the object of the file whose C defines it holds its one strong
  // definition (nm's T), and no other object of the repository's C defines it. What the object holds is what the link
  // can bind, whatever the C says.
  const checked = new Set<string>();
  const listing = links.length ? await repositoryCFiles(root) : [];
  const repository = typeof listing === "string" ? [] : listing;
  const object = (file: string) => show(file).replace(/\.c$/, ".o");
  const holds = (name: string, types: readonly string[]) => !types.length ? `no symbol ${name}`
    : types.map(type => type === "U" ? `only U ${name}, a call it leaves to another object`
      : type === "W" || type === "V" ? `${type} ${name}, a weak definition any strong one overrides`
      : type === "T" ? `T ${name}` : /^[a-z]$/.test(type) ? `${type} ${name}, a definition only its own file sees` : `${type} ${name}`).join(" and ");
  for (const link of links) {
    if (checked.has(`${link.name}\0${link.binder}`)) continue;
    checked.add(`${link.name}\0${link.binder}`);
    const definitions: { file: string; type: string }[] = [];
    const unread: string[] = typeof listing === "string" ? [`the repository's C files can't be told, since ${listing}, so whether another of them defines ${link.name} can't be told`] : [];
    let mine: string[] = [];
    /** The prefix each object's build puts on a C name: objects whose builds disagree can name one linker symbol with two C names. */
    const prefixes = new Map<string, string>();
    for (const file of [...new Set([...repository, link.binder].filter(entry => entry.endsWith(".c")))]) {
      const found = await symbolsOf(file);
      if ("reason" in found) {
        // An object the build made but whose symbols can't be read may define anything, an asm label naming any symbol.
        if (file === link.binder || found.compiled) {
          unread.push(`${object(file)} can't be read (${found.reason})${file === link.binder ? "" : `, so whether it defines ${link.name} can't be told`}`);
          continue;
        }
        // A file that doesn't compile can't define the function if its preprocessed C never names it.
        const database = await (databases.get(file) ?? databaseCommand(file));
        const named = typeof database === "string" ? undefined : await preprocessed(database, file);
        if (named?.code !== 0 || preprocessedTokens(named.stdout).some(token => token.text === link.name)) unread.push(`${show(file)} doesn't compile with the build's command, so whether it defines ${link.name} can't be read (${found.reason})`);
        continue;
      }
      prefixes.set(file, found.prefix);
      const types = found.symbols.filter(entry => entry.name === link.name).map(entry => entry.type);
      // A letter that doesn't tell whether the symbol is a definition the link can bind (an indirect function, a
      // unique global) can't be read as one or as none.
      for (const type of types.filter(entry => symbolClass(entry) === "unknown")) unread.push(`${object(file)} holds ${type} ${link.name}, which doesn't tell whether the link can bind it`);
      if (file === link.binder) mine = types;
      else for (const type of types.filter(entry => symbolClass(entry) === "strong" || symbolClass(entry) === "weak")) definitions.push({ file, type });
    }
    if (new Set(prefixes.values()).size > 1) {
      const named = [...prefixes].map(([file, prefix]) => `${object(file)} ${prefix ? `puts ${prefix} before each C name` : "names each C function as written"}`);
      unread.push(`the build names C functions differently from object to object (${named.join(", ")}), so which definitions the link takes as one symbol can't be told`);
    }
    if (!unread.length && !definitions.length && mine.length === 1 && mine[0] === "T") {
      lines.push(`linked     ${link.name}  ${object(link.binder)} holds T ${link.name}, the one definition of it in the repository's C`);
      continue;
    }
    const why: string[] = [];
    if (mine.length !== 1 || mine[0] !== "T") why.push(`${object(link.binder)} holds ${holds(link.name, mine)}`);
    const strong = definitions.filter(definition => definition.type === "T");
    if (definitions.length) why.push(mine[0] !== "T" && strong.length === 1 && definitions.length === 1 ? `the link binds ${object(strong[0]!.file)}'s T ${link.name}` : `${definitions.map(definition => `${object(definition.file)} holds ${definition.type} ${link.name}`).join(" and ")} too`);
    why.push(...unread);
    fail(`LINK       ${link.name}  PAL proved its body in ${show(link.binder)}, which the link must bind, but ${why.join(", and ")}`);
  }

  const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
  lines.push(...trust.lines);
  problems += trust.problems;
  lines.push(verdict(problems));
  return { text: lines.join("\n"), ok: problems === 0 };
}
