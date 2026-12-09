/**
 * The commands pulse-c's trust gate runs to read C the way PAL read it and the way the build compiles it: the
 * preprocessor as PAL runs it (the clang PAL was built with, `-DC2PULSE -fno-builtin -D_FORTIFY_SOURCE=0` first, as
 * cpp/impl.cpp's `parse_file` puts them at the pinned commit, then PAL's own `-I`, `-D` and `--include`), the build's
 * preprocessor and compiler, and `nm` on what it compiles. Both read a compilation database the way PAL does, the
 * nearest `compile_commands.json` or `compile_flags.txt` above the file (clang's `autoDetectFromSource`); without one,
 * the build is `$CC` (else `cc`) with `$CPPFLAGS`, `$CFLAGS` and PAL's own `-I` folders. It imports only Node's own
 * modules, the nm reader and program-launch.ts (whose own import is path-program.ts), since the committed trust gate
 * carries it.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { childEnv, launchFile, notOnPath } from "../../program-launch.ts";
import { coffSymbols, machOSymbols, objectFormat, posixSymbols, probePrefix, type ObjectSymbol } from "../../readers/nm.ts";

/** The file PAL's command line is kept in, beside the modules PAL wrote: one argument a line, PAL's own path first, then every argument before `--outdir`. */
export const palArgvFile = "pal.argv";

export type Ran = { code: number | null; stdout: string; stderr: string };

/** Runs `argv` in `cwd` with `env`, giving back its exit code and output. */
export function runCommand(argv: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env): Promise<Ran> {
  return new Promise(done => {
    const childEnvironment = childEnv(env);
    const file = launchFile(argv[0]!, childEnvironment);
    if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
    const child = spawn(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on("data", chunk => stdout.push(chunk));
    child.stderr.on("data", chunk => stderr.push(chunk));
    child.on("error", error => done({ code: null, stdout: "", stderr: error.message }));
    child.on("close", code => done({ code, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") }));
  });
}

/** PAL's command line as `pal.argv` keeps it: PAL's path, the checkout it is built in, its `-I` folders and `-D` definitions in order, and the headers it preincluded. */
export type PalCommand = { pal: string; home: string; options: string[]; includes: string[] };

/** PAL's command line from `pal.argv`, relative paths read from `cwd`, or why it can't be read. */
export function readPalCommand(text: string, cwd: string): PalCommand | string {
  const words = text.replace(/\r\n/g, "\n").split("\n");
  if (words.at(-1) === "") words.pop();
  const pal = words.shift();
  if (pal === undefined || !pal) return "it is empty";
  const options: string[] = [];
  const includes: string[] = [];
  for (let index = 0; index < words.length; index++) {
    const word = words[index]!;
    const value = (name: string) => word === name ? words[++index] : word.startsWith(name) && word.length > name.length ? word.slice(name.length) : undefined;
    const include = value("-I");
    const define = include === undefined ? value("-D") : undefined;
    const pre = include === undefined && define === undefined ? value("--include") : undefined;
    if (include !== undefined) options.push("-I", resolve(cwd, include));
    else if (define !== undefined) options.push("-D", define);
    else if (pre !== undefined) includes.push(resolve(cwd, pre));
    else return `it holds ${word}, which isn't an -I, -D or --include`;
  }
  const absolute = resolve(cwd, pal);
  return { pal: absolute, home: dirname(dirname(dirname(absolute))), options, includes };
}

/** The clang PAL was built with: the link PAL's build makes beside it, else `clang-20`. */
function palClang(command: PalCommand): string {
  const linked = join(dirname(dirname(command.pal)), "llvm-20-bin", "clang");
  return existsSync(linked) ? linked : "clang-20";
}

/** Splits a compile command the way a POSIX shell splits words, quotes and backslashes read. */
function shellWords(command: string): string[] {
  const words: string[] = [];
  let word = "";
  let started = false;
  for (let index = 0; index < command.length; index++) {
    const char = command[index]!;
    if (/\s/.test(char)) {
      if (started) words.push(word);
      word = "";
      started = false;
    } else if (char === "'") {
      const end = command.indexOf("'", index + 1);
      word += command.slice(index + 1, end < 0 ? command.length : end);
      index = end < 0 ? command.length : end;
      started = true;
    } else if (char === "\"") {
      index++;
      for (; index < command.length && command[index] !== "\""; index++) word += command[index] === "\\" && /["\\$`]/.test(command[index + 1] ?? "") ? command[++index] : command[index];
      started = true;
    } else {
      word += char === "\\" ? command[++index] ?? "" : char;
      started = true;
    }
  }
  if (started) words.push(word);
  return words;
}

/**
 * A compile command for one file from a compilation database: the folder it runs in, the compiler, and its flags with the
 * file, `-c` and `-o` taken out. `named` is how a compile_commands.json command's arguments spell the file, as written:
 * clang names the file it compiles as those arguments do, never as the entry's "file".
 */
export type DatabaseCommand = { database: string; directory: string; compiler: string | undefined; flags: string[]; named?: string[] };

/**
 * The command the nearest compilation database above `file` gives it, as clang's `autoDetectFromSource`, which PAL
 * uses, finds it: none when there is no database, and why when the database has no single entry for the file.
 */
export async function databaseCommand(file: string): Promise<DatabaseCommand | undefined | string> {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    const json = join(dir, "compile_commands.json");
    if (existsSync(json)) {
      let entries: { directory?: string; file?: string; arguments?: string[]; command?: string }[];
      try {
        entries = JSON.parse(await readFile(json, "utf8"));
      } catch (error) {
        return `${json} can't be read: ${error instanceof Error ? error.message : String(error)}`;
      }
      const mine = (Array.isArray(entries) ? entries : []).filter(entry => typeof entry.file === "string" && resolve(entry.directory ?? dir, entry.file) === file);
      if (mine.length !== 1) return `${json} has ${mine.length ? "more than one entry" : "no entry"} for ${file}, so PAL has no single command for it`;
      const entry = mine[0]!;
      const argv = Array.isArray(entry.arguments) ? entry.arguments : shellWords(entry.command ?? "");
      const directory = resolve(dir, entry.directory ?? ".");
      const named = argv.slice(1).filter((word, at, words) => words[at - 1] !== "-o" && !word.startsWith("-") && resolve(directory, word) === file);
      return { database: json, directory, compiler: argv[0], flags: withoutOutput(argv.slice(1), file, directory), named };
    }
    const flags = join(dir, "compile_flags.txt");
    if (existsSync(flags)) return { database: flags, directory: dir, compiler: undefined, flags: (await readFile(flags, "utf8")).split(/\r?\n/).filter(Boolean) };
    if (dirname(dir) === dir) return undefined;
  }
}

/** A compile command's flags with the file it compiles, `-c` and `-o <file>` taken out. */
function withoutOutput(flags: readonly string[], file: string, directory: string): string[] {
  const kept: string[] = [];
  for (let index = 0; index < flags.length; index++) {
    const flag = flags[index]!;
    if (flag === "-o") index++;
    else if (flag === "-c" || flag.startsWith("-o") && flag.length > 2) continue;
    else if (!flag.startsWith("-") && resolve(directory, flag) === file) continue;
    else kept.push(flag);
  }
  return kept;
}

/** A command that reads `file`: its program and arguments up to the file, and the folder it runs in. */
export type FileCommand = { argv: string[]; cwd: string };

/** The preprocessor as PAL runs it on `file`, printing what PAL reads with `-E`, and with `mode`'s further flags. */
export function palPreprocessor(command: PalCommand, database: DatabaseCommand | undefined, file: string, cwd: string, mode: readonly string[] = []): FileCommand {
  return {
    argv: [palClang(command), ...command.options, "-DC2PULSE", "-fno-builtin", "-D_FORTIFY_SOURCE=0", ...database?.flags ?? [], "-E", ...mode, file, ...command.includes.flatMap(header => ["-include", header])],
    cwd: database?.directory ?? cwd,
  };
}

/** Splits a flags variable such as `$CFLAGS` into words, the way a shell does unquoted. */
const envWords = (name: string) => (process.env[name] ?? "").split(/\s+/).filter(Boolean);

/** The build's compiler on `file`, with `mode` (`-E` to preprocess, or `-c -o <object>`) before the file; `includes` are the `-I` folders PAL had, which a build with no database gets too. */
export function buildCommand(database: DatabaseCommand | undefined, includes: readonly string[], file: string, mode: readonly string[], cwd: string): FileCommand {
  if (database !== undefined) return { argv: [database.compiler ?? (process.env.CC || "cc"), ...database.flags, ...mode, file], cwd: database.directory };
  return { argv: [process.env.CC || "cc", ...envWords("CPPFLAGS"), ...envWords("CFLAGS"), ...includes.flatMap(dir => ["-I", dir]), ...mode, file], cwd };
}

/** `argv` as one line to print, each word quoted when it needs it. */
export const showCommand = (argv: readonly string[]) => argv.map(word => /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, "'\\''")}'`).join(" ");

/** The last lines of a command's error output, on one line. */
export const errorTail = (ran: Ran) => (ran.stderr || ran.stdout).trim().split("\n").slice(-3).join(" ");

/**
 * Why an object's symbols can't be read: the build's compiler couldn't make it (`compiled` false), or it made one whose
 * format or `nm` output pdd-kit can't read (`compiled` true), which tells nothing of what the object defines.
 */
export type ObjectProblem = { reason: string; compiled: boolean };

/** An object's symbols, by C name and `nm -P` class, and the prefix its build puts on a C name, which another object's build may not. */
export type ObjectSymbols = { prefix: string; symbols: ObjectSymbol[] };

/**
 * The symbols of the object the build's compiler makes of `file`, by C name and `nm -P` class, compiled with the build's
 * own command into a temporary folder; or why they can't be read. The object's own format says how to list it (a
 * Mach-O object with `nm -m`, any other with `nm -P`), and a probe the same command compiles says the prefix the build
 * puts on a C name.
 */
export async function objectSymbols(file: string, command: (source: string, mode: readonly string[]) => FileCommand): Promise<ObjectSymbols | ObjectProblem> {
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-object-"));
  try {
    // The dependency file a -MD or -MF of the build's own would write goes here too, never into the repository.
    const compile = (source: string, object: string) => command(source, ["-MD", "-MF", `${object}.d`, "-c", "-o", object]);
    const nm = process.env.NM || "nm";
    const object = join(dir, "object.o");
    const built = compile(file, object);
    const compiled = await runCommand(built.argv, built.cwd);
    if (compiled.code !== 0) return { reason: `${showCommand(built.argv)} exits ${compiled.code ?? "without starting"}: ${errorTail(compiled)}`, compiled: false };
    const format = await readFile(object).then(objectFormat, (error: Error) => `${showCommand(built.argv)} wrote no object pdd-kit can read: ${error.message}`);
    if (typeof format === "string") return { reason: format, compiled: true };
    const flag = format.machO ? "-m" : "-P";
    // nm's listing is read as nm prints it with no locale of the user's, as every tool output pdd-kit reads is.
    const listing = (path: string) => runCommand([nm, flag, path], dir, { ...process.env, LC_ALL: "C" });
    const name = `pdd_kit_probe_${randomBytes(8).toString("hex")}`;
    const source = join(dir, "probe.c");
    // Declared first, as a build that turns -Wmissing-prototypes into an error needs.
    await writeFile(source, `int ${name}(void);\nint ${name}(void) { return 0; }\n`);
    const probed = compile(source, join(dir, "probe.o"));
    const probe = await runCommand(probed.argv, probed.cwd);
    const probeFormat = probe.code === 0 ? await readFile(join(dir, "probe.o")).then(objectFormat, () => undefined) : undefined;
    const probeListing = typeof probeFormat === "object" && probeFormat.machO === format.machO && probeFormat.coff === format.coff ? await listing(join(dir, "probe.o")) : undefined;
    const prefix = probeListing?.code === 0 ? probePrefix(probeListing.stdout, name) : undefined;
    if (prefix === undefined) return { reason: `the build's command doesn't compile a probe function into an object nm ${flag} lists it in, so how it names a C function can't be told: ${showCommand(probed.argv)}${probe.code !== 0 ? ` exits ${probe.code ?? "without starting"}: ${errorTail(probe)}` : ""}`, compiled: true };
    const listed = await listing(object);
    if (listed.code !== 0) return { reason: `nm ${flag} exits ${listed.code ?? "without starting"} on what ${showCommand(built.argv)} compiles: ${errorTail(listed)}`, compiled: true };
    const read = format.machO ? machOSymbols(listed.stdout, prefix) : format.coff ? coffSymbols(listed.stdout, prefix) : posixSymbols(listed.stdout, prefix);
    if (read.unread.length) return { reason: `nm ${flag} lists ${read.unread.length === 1 ? "a line" : `${read.unread.length} lines`} pdd-kit can't read as a symbol the link binds (${read.unread.slice(0, 3).join("; ")}${read.unread.length > 3 ? "; …" : ""}), so what ${showCommand(built.argv)} compiles defines can't be told`, compiled: true };
    return { prefix, symbols: read.records };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A preprocessor's `-E` output of a probe, `source` in a temporary folder, run by the command `command` makes for it and the dependency file it may write. */
export async function preprocessProbe(source: string, command: (file: string, dependencies: string) => FileCommand): Promise<Ran> {
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-probe-"));
  try {
    const probe = join(dir, "pdd_kit_probe.c");
    await writeFile(probe, source);
    // A dependency file the command's flags ask for (-MD, -MF) goes here, never where the build's own -MF names.
    const run = command(probe, join(dir, "pdd_kit_probe.d"));
    return await runCommand(run.argv, run.cwd);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
