/**
 * The commands pulse-c's trust gate runs to read C the way PAL read it and the way the build compiles it: the
 * preprocessor as PAL runs it (the clang PAL was built with, `-DC2PULSE -fno-builtin -D_FORTIFY_SOURCE=0` first, as
 * cpp/impl.cpp's `parse_file` puts them at the pinned commit, then PAL's own `-I`, `-D` and `--include`), the build's
 * preprocessor and compiler, and `nm` on what it compiles. Both read a compilation database the way PAL does, the
 * nearest `compile_commands.json` or `compile_flags.txt` above the file (clang's `autoDetectFromSource`); without one,
 * the build is `$CC` (else `cc`) with `$CPPFLAGS`, `$CFLAGS` and PAL's own `-I` folders. It imports only Node's own
 * modules, since the committed trust gate carries it.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

/** The file PAL's command line is kept in, beside the modules PAL wrote: one argument a line, PAL's own path first, then every argument before `--outdir`. */
export const palArgvFile = "pal.argv";

export type Ran = { code: number | null; stdout: string; stderr: string };

/** Runs `argv` in `cwd`, giving back its exit code and output. */
export function runCommand(argv: readonly string[], cwd: string): Promise<Ran> {
  return new Promise(done => {
    const child = spawn(argv[0]!, argv.slice(1), { cwd, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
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

/** A compile command for one file from a compilation database: the folder it runs in, the compiler, and its flags with the file, `-c` and `-o` taken out. */
export type DatabaseCommand = { database: string; directory: string; compiler: string | undefined; flags: string[] };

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
      return { database: json, directory, compiler: argv[0], flags: withoutOutput(argv.slice(1), file, directory) };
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

/**
 * The files a compiler opened, from the dependency file `-MD -MF` had it write: every prerequisite of its rule, read
 * from `cwd`, Make's escapes undone. A `#line` directive or line marker renames lines, never what the compiler opened.
 */
export function openedFiles(dependencies: string, cwd: string): string[] {
  const joined = dependencies.replace(/\\\r?\n/g, " ");
  const rule = joined.slice(joined.search(/(?<!\\):(?:\s|$)/) + 1);
  const files: string[] = [];
  for (const word of rule.match(/(?:\\.|[^\s\\])+/g) ?? []) files.push(resolve(cwd, word.replace(/\$\$/g, "$").replace(/\\(.)/g, "$1")));
  return files;
}

/** `argv` as one line to print, each word quoted when it needs it. */
export const showCommand = (argv: readonly string[]) => argv.map(word => /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, "'\\''")}'`).join(" ");

/** The last lines of a command's error output, on one line. */
export const errorTail = (ran: Ran) => (ran.stderr || ran.stdout).trim().split("\n").slice(-3).join(" ");

/** One symbol `nm -P` lists: its name and type letter (`T` a global function, `t` a local one, `W` a weak one, `U` one the object needs). */
export type ObjectSymbol = { name: string; type: string };

/**
 * The symbols of the object the build's compiler makes of `file`, as `nm -P` lists them, compiled with the build's own
 * command into a temporary folder; or why they can't be read.
 */
export async function objectSymbols(command: (mode: readonly string[]) => FileCommand): Promise<ObjectSymbol[] | string> {
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-object-"));
  try {
    const object = join(dir, "object.o");
    const compile = command(["-c", "-o", object]);
    const compiled = await runCommand(compile.argv, compile.cwd);
    if (compiled.code !== 0) return `${showCommand(compile.argv)} exits ${compiled.code ?? "without starting"}: ${errorTail(compiled)}`;
    const listed = await runCommand([process.env.NM || "nm", "-P", object], dir);
    if (listed.code !== 0) return `nm -P exits ${listed.code ?? "without starting"} on what ${showCommand(compile.argv)} compiles: ${errorTail(listed)}`;
    return listed.stdout.split("\n").map(line => line.trim().split(/\s+/)).filter(parts => parts.length >= 2 && parts[0]).map(([name, type]) => ({ name: name!, type: type! }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A preprocessor's `-E` output of a probe, `source` in a temporary folder, run by the command `command` makes for it. */
export async function preprocessProbe(source: string, command: (file: string) => FileCommand): Promise<Ran> {
  const dir = await mkdtemp(join(tmpdir(), "pdd-kit-probe-"));
  try {
    const probe = join(dir, "pdd_kit_probe.c");
    await writeFile(probe, source);
    const run = command(probe);
    return await runCommand(run.argv, run.cwd);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
