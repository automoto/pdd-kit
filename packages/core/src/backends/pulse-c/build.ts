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
import { randomBytes } from "node:crypto";
import { closeSync, constants, existsSync, fstatSync, openSync, readSync, type BigIntStats } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

import { commandProgram, notOnPath, spawnProgram } from "../../program-launch.ts";
import { coffSymbols, machOSymbols, objectFormat, posixSymbols, probePrefix, type ObjectSymbol } from "../../readers/nm.ts";
import { palLlvmLinks, palLlvmMajor } from "./llvm.ts";
import { shellQuote } from "../../shell-lines.ts";
import { printedTail } from "../../workflows/lib/printed-path.ts";

/** The file PAL's command line is kept in, beside the modules PAL wrote: one argument a line, PAL's own path first, then every argument before `--outdir`. */
export const palArgvFile = "pal.argv";

export type Ran = { code: number | null; stdout: string; stderr: string };

/** Runs `argv` in `cwd` with `env`, giving back its exit code and output. */
export function runCommand(argv: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env, input?: Buffer): Promise<Ran> {
  return new Promise(done => {
    const file = commandProgram(argv[0]!, cwd, env);
    if (file === undefined) return done({ code: null, stdout: "", stderr: notOnPath(argv[0]!) });
    const child = spawnProgram(file, argv.slice(1), { cwd, env, stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"] });
    // A program that exits before it reads all of `input` closes the pipe: its exit code says how it ended.
    child.stdin?.on("error", () => undefined);
    child.stdin?.end(input);
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout!.on("data", chunk => stdout.push(chunk));
    child.stderr!.on("data", chunk => stderr.push(chunk));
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

/** The clang PAL was built with: the link PAL's build makes beside it, else `clang-23`. */
function palClang(command: PalCommand): string {
  const linked = join(dirname(dirname(command.pal)), palLlvmLinks, "clang");
  return existsSync(linked) ? linked : `clang-${palLlvmMajor}`;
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
      for (; index < command.length && command[index] !== "\""; index++) word += command[index] === "\\" && /["\\$\x60]/.test(command[index + 1] ?? "") ? command[++index] : command[index];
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
 * A compile command for one file from a compilation database: the folder it runs in, the compiler, and its flags with
 * the file, `-c` and `-o` taken out. `words` are a compile_commands.json command's words after its compiler, as written:
 * clang names the file it compiles as its driver reads them (see `driverInput`), never as the entry's "file". `after`
 * is what follows the command's `--`, which clang reads as inputs only, the file taken out: a flag of anyone's then goes
 * before the `--`, and the file after it. `mode` is the `--driver-mode=` clang runs the command in: its last such flag,
 * else the one clang takes from its program's name (`clang++` compiles a `.c` file as C++). `problem` says why the file
 * can't be told from the command's other words, when it can't.
 */
export type DatabaseCommand = {
  database: string; directory: string; compiler: string | undefined; flags: string[]; words?: string[]; after?: string[]; mode?: string; problem?: string;
};

/**
 * The `--driver-mode=` clang takes from a program's name, as its driver does when no flag gives one (clang's
 * `ToolChain::getTargetAndModeFromProgramName` and `Driver::getDriverMode` in LLVM 20, which PAL's ClangTool runs): the
 * first of clang's suffixes the name ends with, tried again without `.exe`, then without a trailing version, then
 * without its last `-part`. None for a C compiler's name, or one clang doesn't know.
 */
function driverMode(program: string): string | undefined {
  const windows = process.platform === "win32";
  let name = program.split(windows ? /[\\/]/ : /\//).pop() ?? "";
  if (windows) name = name.toLowerCase();
  const suffixes = [["clang"], ["clang++", "g++"], ["clang-c++", "g++"], ["clang-cc"], ["clang-cpp", "cpp"], ["clang-g++", "g++"], ["clang-gcc"], ["clang-cl", "cl"], ["cc"], ["cpp", "cpp"], ["cl", "cl"], ["++", "g++"], ["flang", "flang"], ["flang-new", "flang"], ["clang-dxc", "dxc"]];
  const find = (candidate: string) => suffixes.find(([suffix]) => candidate.endsWith(suffix!));
  let found = find(name);
  if (found === undefined && name.endsWith(".exe")) found = find(name = name.slice(0, -4));
  if (found === undefined) found = find(name = name.replace(/[0-9.]+$/, ""));
  if (found === undefined && name.includes("-")) found = find(name.slice(0, name.lastIndexOf("-")));
  return found?.[1] === undefined ? undefined : "--driver-mode=" + found[1];
}

/**
 * The target clang's tooling reads from a program's name (clang's addTargetAndModeForProgramName and
 * ToolChain::getTargetAndModeFromProgramName in LLVM 20, which PAL's database runs through): what comes before the last
 * `-` ahead of the driver suffix the name ends with, found as `driverMode` finds it (arm-none-eabi-gcc-13 gives
 * arm-none-eabi). None when the name has no such part. Clang puts `--target=` it first only when it is a target LLVM
 * knows, which the reading can't ask, so a command whose program's name has one must give its target itself.
 */
function programTarget(program: string): string | undefined {
  const windows = process.platform === "win32";
  let original = program.split(windows ? /[\\/]/ : /\//).pop() ?? "";
  if (windows) original = original.toLowerCase();
  const suffixes = ["clang", "clang++", "clang-c++", "clang-cc", "clang-cpp", "clang-g++", "clang-gcc", "clang-cl", "cc", "cpp", "cl", "++", "flang", "flang-new", "clang-dxc"];
  const at = (candidate: string) => {
    const suffix = suffixes.find(one => candidate.endsWith(one));
    return suffix === undefined ? -1 : candidate.length - suffix.length;
  };
  let name = original;
  let pos = at(name);
  if (pos < 0 && name.endsWith(".exe")) pos = at(name = name.slice(0, -4));
  if (pos < 0) pos = at(name = name.replace(/[0-9.]+$/, ""));
  if (pos < 0 && name.includes("-")) pos = at(name.slice(0, name.lastIndexOf("-")));
  const last = pos < 0 ? -1 : original.lastIndexOf("-", pos);
  return last < 0 ? undefined : original.slice(0, last);
}

/** A path as PAL spells it in what it compares: with `/` for `\` on Windows. */
function palSpelled(path: string): string {
  return process.platform === "win32" ? path.split("\\").join("/") : path;
}

/**
 * A database's command for `file`, from its compiler (none for compile_flags.txt) and its other words. The words are
 * split at the first `--` before any is read, as clang's driver reads every word after it as an input. Output flags are
 * taken out before it, as PAL's ClangTool takes them out. The file is taken out where a word spells it exactly as PAL's
 * input, which must be one word, never an option's operand as well: the driver's input (see `driverInput`) is the one
 * the check and the gate compare with PAL's.
 */
function databaseEntry(database: string, directory: string, compiler: string | undefined, words: readonly string[], file: string): DatabaseCommand {
  const marker = words.indexOf("--");
  const before = marker < 0 ? words : words.slice(0, marker);
  const tail = marker < 0 ? undefined : words.slice(marker + 1);
  const isFile = (word: string) => palSpelled(word) === palSpelled(file);
  const spelled = words.filter(isFile).length;
  const mode = [...words].reverse().find(word => word.startsWith("--driver-mode=")) ?? (compiler === undefined ? undefined : driverMode(compiler));
  // What the reading can't rebuild as clang reads it: words an argument file holds, which clang reads in its place; a -x
  // after the file, which the rebuilt command would put before it, where it changes the file's language; and a target
  // the program's name gives, which clang's tooling puts first when LLVM knows it.
  const indirect = words.find(word => word.startsWith("@"));
  const at = before.findIndex(isFile);
  const language = at < 0 ? undefined : before.slice(at + 1).find(word => word.startsWith("-x") || word.startsWith("--language"));
  const target = compiler === undefined || words.some(word => word.startsWith("--target=") || word === "-target") ? undefined : programTarget(compiler);
  const problem = indirect !== undefined ? "it reads words from the argument file " + indirect + ", which the reading doesn't expand as clang does"
    : compiler === undefined ? undefined
    : spelled === 0 ? "its words never spell " + file + " as the absolute path PAL is given, and PAL translates none of a file its command names any other way: write the command with the file's absolute path, as CMake and Bear do"
    : spelled !== 1 ? "its words spell " + file + " " + spelled + " times, so the file it compiles can't be told from an option's operand"
    : language !== undefined ? "its " + language + " comes after the file, where clang applies it to no file, and the rebuilt command, the file last, would apply it to the file: put it before the file"
    : target !== undefined ? "its compiler's name begins with " + target + ", which clang reads as the target to compile for when LLVM knows it: give the command --target=" + target + ", or name the compiler without it"
    : undefined;
  return {
    database, directory, compiler, flags: withoutOutput(before.filter(word => !isFile(word))),
    ...compiler === undefined ? {} : { words: [...words] },
    ...tail === undefined ? {} : { after: tail.filter(word => !isFile(word)) },
    ...mode === undefined ? {} : { mode },
    ...problem === undefined ? {} : { problem },
  };
}

/**
 * The command the nearest compilation database above `file` gives it, as clang's `autoDetectFromSource`, which PAL
 * uses, finds it: none when there is no database, and why when the database has no single entry for the file.
 */
export async function databaseCommand(file: string): Promise<DatabaseCommand | undefined | string> {
  return databaseLookup(file);
}

/**
 * `databaseCommand`'s reading, synchronous and in plain JavaScript once its types are taken out, so `databaseScript`
 * carries its very text.
 */
export function databaseLookup(given: string): DatabaseCommand | undefined | string {
  // The file as a database names it: absolute, with no . or .. part, as ./-name.c has one.
  const file = resolve(given);
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    for (const name of ["compile_commands.json", "compile_flags.txt"]) {
      const path = join(dir, name);
      if (!existsSync(path)) continue;
      const read = databaseText(path);
      return typeof read === "string" ? databaseIn(path, read, file) : path + " " + read.problem;
    }
    if (dirname(dir) === dir) return undefined;
  }
}

/** The most bytes a compilation database pdd-kit reads may hold: one past it is refused, never read into memory. */
export const databaseLimit = 256 * 1024 * 1024;

/**
 * The bytes of the compilation database at `path`, with its status after they were read, or why they can't be read:
 * through one open file that waits on no writer (a FIFO opens at once), only when that file is a regular one, only when
 * it holds at most `databaseLimit` bytes, and only when nothing wrote it while it was read. So a database that isn't a
 * file never blocks the reading, and one too large is never read whole.
 */
export function databaseBytes(path: string): { bytes: Buffer; stat: BigIntStats } | { problem: string } {
  let fd: number;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    return { problem: "can't be opened: " + (error instanceof Error ? error.message : String(error)) };
  }
  try {
    const before = fstatSync(fd, { bigint: true });
    if (!before.isFile()) return { problem: "isn't a regular file, so it can't be read as a compilation database" };
    if (before.size > BigInt(databaseLimit)) return { problem: "holds " + before.size + " bytes, more than the " + databaseLimit + " a compilation database may hold" };
    // One byte more than the file held, so a file that grows as it is read is seen to.
    const bytes = Buffer.alloc(Number(before.size) + 1);
    let read = 0;
    while (read < bytes.length) {
      const count = readSync(fd, bytes, read, bytes.length - read, null);
      if (count === 0) break;
      read += count;
    }
    const after = fstatSync(fd, { bigint: true });
    if (BigInt(read) !== before.size || after.size !== before.size || after.mtimeNs !== before.mtimeNs) return { problem: "was written while it was read" };
    return { bytes: bytes.subarray(0, read), stat: after };
  } catch (error) {
    // A file whose status or bytes the system can't give (EIO, a file gone from under its descriptor) is one refused.
    return { problem: "can't be read: " + (error instanceof Error ? error.message : String(error)) };
  } finally {
    try {
      closeSync(fd);
    } catch {
      // What was read, or why not, is already decided; a descriptor that won't close changes neither.
    }
  }
}

/** The text of the compilation database at `path`, read as `databaseBytes` reads it, or why it can't be read. */
export function databaseText(path: string): string | { problem: string } {
  const read = databaseBytes(path);
  return "problem" in read ? read : read.bytes.toString("utf8");
}

/**
 * The command the compilation database at `path`, which holds `text`, gives the absolute `file`, or why it gives none:
 * a compile_commands.json's one entry for it, or compile_flags.txt's flags.
 */
export function databaseIn(path: string, text: string, file: string): DatabaseCommand | string {
  const dir = dirname(path);
  // One flag a line, as clang's FixedCompilationDatabase reads it: split at each line feed, the whitespace around each
  // trimmed, a blank line left out. Its program is "clang-tool", with no driver mode of its own, and the file follows.
  if (basename(path) === "compile_flags.txt") return databaseEntry(path, dir, undefined, text.split("\n").map(line => line.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, "")).filter(Boolean), file);
  let entries: { directory?: string; file?: string; arguments?: string[]; command?: string }[];
  try {
    entries = JSON.parse(text);
  } catch (error) {
    return path + " can't be read: " + (error instanceof Error ? error.message : String(error));
  }
  const mine = (Array.isArray(entries) ? entries : []).filter(entry => typeof entry.file === "string" && resolve(entry.directory ?? dir, entry.file) === file);
  if (mine.length !== 1) return path + " has " + (mine.length ? "more than one entry" : "no entry") + " for " + file + ", so PAL has no single command for it";
  const entry = mine[0]!;
  const argv = Array.isArray(entry.arguments) ? entry.arguments : shellWords(entry.command ?? "");
  return databaseEntry(path, resolve(dir, entry.directory ?? "."), argv[0] ?? "", argv.slice(1), file);
}

/**
 * The one input of the one compiler job in what clang's driver prints for `-###`, spelled as the command's words name
 * it, or why there is no such input: `-###` prints each job as one line of quoted words, the `-cc1` job ending in `-x`,
 * the input's language, and the input.
 */
function compiledInput(printed: string): { input: string } | { problem: string } {
  const jobs = printed.split(/\r?\n/).filter(line => /^\s*"[^"]*"\s+"-cc1"(?:\s|$)/.test(line));
  if (jobs.length !== 1) return { problem: "the driver makes " + jobs.length + " compiler jobs of it, where PAL needs one" };
  const job = [...jobs[0]!.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(match => match[1]!.replace(/\\(.)/g, "$1"));
  const [x, , input] = job.slice(-3);
  if (x !== "-x" || input === undefined) return { problem: "the driver's compiler job ends in no input" };
  return { input };
}

/**
 * A Node.js script, which the check writes to a file and runs with node, that prints the compilation database PAL
 * reads for the absolute file its first argument names, by `databaseLookup`'s own text: nothing when there is none,
 * else the folder its command runs in, its driver mode (or an empty line), each flag, one a line, and then `--` and
 * what follows it when the command has one.
 * It exits 2, saying why, when the database has no single command for the file, can't be read, or has a flag with a
 * line break, which a line can't hold; and when the reader finds a problem with the command, before any clang runs on
 * it and any flag of it is printed. Given PAL's absolute input for the file and the clang PAL is built with as its
 * second and third arguments, it also asks that clang's driver, in the command's folder and mode, which file the
 * command compiles (`compiledInput`), and exits 2 unless it is PAL's input, spelled as PAL spells it, named by one word.
 */
export const databaseScript = () => [
  'const { closeSync, constants, existsSync, fstatSync, openSync, readFileSync, readSync } = require("node:fs");',
  "const databaseLimit = " + databaseLimit + ";",
  'const { spawnSync } = require("node:child_process");',
  'const { basename, dirname, join, resolve } = require("node:path");',
  shellWords.toString(),
  withoutOutput.toString(),
  driverMode.toString(),
  programTarget.toString(),
  palSpelled.toString(),
  databaseEntry.toString(),
  databaseIn.toString(),
  databaseBytes.toString(),
  databaseText.toString(),
  databaseLookup.toString(),
  compiledInput.toString(),
  // Given a database and the check's own copy of it, the copy is read in its place, and no other database is looked for.
  "const [file, input, clang, database, copy] = process.argv.slice(2);",
  "const found = database === undefined ? databaseLookup(file) : databaseIn(database, readFileSync(copy, \"utf8\"), resolve(file));",
  'if (typeof found === "string") { console.error(found); process.exit(2); }',
  // A command the reader can't rebuild as clang reads it stops here, before any clang runs on it or any flag of it is printed.
  'if (found !== undefined && found.problem !== undefined) { console.error(found.database + "\'s command for " + file + " can\'t be read as PAL reads it: " + found.problem); process.exit(2); }',
  "if (input !== undefined && found !== undefined && found.words !== undefined) {",
  '  const ran = spawnSync(clang, [...found.mode === undefined ? [] : [found.mode], "-###", "-fsyntax-only", ...found.words], { cwd: found.directory, encoding: "utf8" });',
  '  const driven = ran.status === 0 ? compiledInput((ran.stdout ?? "") + (ran.stderr ?? "")) : { problem: clang + " -### exits " + (ran.status ?? ran.error) + ": " + ((ran.stderr ?? "").trim().split("\\n").pop() ?? "") };',
  '  const why = "problem" in driven ? "can\'t be read as the driver of PAL\'s clang reads it (" + driven.problem + "), so which file PAL translates can\'t be told" : palSpelled(driven.input) !== palSpelled(input) ? "compiles " + driven.input + ", and PAL translates none of a file its command names any other way than as the absolute path PAL is given, " + palSpelled(input) + ": write the command with the absolute path of the file, as CMake and Bear do" : undefined;',
  '  if (why !== undefined) { console.error(found.database + "\'s command for " + input + " " + why); process.exit(2); }',
  "}",
  'const lines = found === undefined ? [] : [found.directory, found.mode ?? "", ...found.flags, ...found.after === undefined ? [] : ["--", ...found.after]];',
  'if (lines.some(line => line.includes("\\n"))) { console.error(found.database + " has a flag with a line break, which a line can\'t hold"); process.exit(2); }',
  'process.stdout.write(lines.map(line => line + "\\n").join(""));',
].join("\n");

/** The lines every database script starts with: Node.js's own modules, and `databaseBytes` with its limit. */
const databaseReading = () => [
  'const { closeSync, constants, fstatSync, openSync, readFileSync, readSync, writeFileSync } = require("node:fs");',
  "const databaseLimit = " + databaseLimit + ";",
  databaseBytes.toString(),
];

/**
 * The script that copies a compilation database, its first argument, into the check's own file, its second, read once
 * as `databaseBytes` reads it, with the file's identity beside the copy in `.id` (its device, inode, size and
 * modification time, as the open file had them) and in `.path` the path as Node.js was given it, which on Windows is
 * the native one the shell translated, so the database is opened by the same path each time.
 */
export const databaseCopyScript = () => [
  ...databaseReading(),
  "const [path, copy] = process.argv.slice(2);",
  "const found = databaseBytes(path);",
  'if ("problem" in found) { console.error(path + " " + found.problem); process.exit(2); }',
  'writeFileSync(copy, found.bytes, { flag: "wx", mode: 0o600 });',
  'writeFileSync(copy + ".id", [found.stat.dev, found.stat.ino, found.stat.size, found.stat.mtimeNs].join(" ") + "\\n", { flag: "wx", mode: 0o600 });',
  'writeFileSync(copy + ".path", path, { flag: "wx", mode: 0o600 });',
].join("\n");

/**
 * The script that says whether each compilation database the check read, one a line of its first argument, the k-th
 * copied to `<second argument>/k`, is still the very file the check read: read as the copy was, by the path its copy was
 * taken from (`k.path`), with the same bytes and the same device, inode, size and modification time. Each that isn't
 * prints why.
 */
export const databaseSameScript = () => [
  ...databaseReading(),
  "const [list, folder] = process.argv.slice(2);",
  "let changed = false;",
  'readFileSync(list, "utf8").split("\\n").filter(Boolean).forEach((_, index) => {',
  '  const copy = folder + "/" + (index + 1);',
  '  const path = readFileSync(copy + ".path", "utf8");',
  "  const found = databaseBytes(path);",
  '  const why = "problem" in found ? "it " + found.problem'
    + ' : !found.bytes.equals(readFileSync(copy)) ? "its bytes differ from the ones the check read"'
    + ' : [found.stat.dev, found.stat.ino, found.stat.size, found.stat.mtimeNs].join(" ") !== readFileSync(copy + ".id", "utf8").trim() ? "it is another file, or the same one written again (its device, inode, size or modification time differ)"'
    + " : undefined;",
  '  if (why !== undefined) { console.error(path + " isn\'t the file pulse-c\'s check read: " + why); changed = true; }',
  "});",
  "process.exit(changed ? 2 : 0);",
].join("\n");

/**
 * The file the driver of the clang PAL is built with compiles for a compilation database's command, as PAL's ClangTool
 * runs that driver from the command's folder (cpp/impl.cpp's parse_file at the pinned commit): the one input of its one
 * compiler job, spelled as the command's words name it, read from what `-###` prints (`compiledInput`); or why it can't
 * be told. Only the driver tells a file it compiles from an option's operand that names the same file. The driver runs
 * in the command's mode, its last `--driver-mode=` or the one clang takes from the compiler's name (`driverMode`).
 */
export async function driverInput(command: PalCommand, directory: string, compiler: string | undefined, words: readonly string[]): Promise<{ input: string } | { problem: string }> {
  const mode = [...words].reverse().find(word => word.startsWith("--driver-mode=")) ?? (compiler === undefined ? undefined : driverMode(compiler));
  const argv = [palClang(command), ...mode === undefined ? [] : [mode], "-###", "-fsyntax-only", ...words];
  const ran = await runCommand(argv, directory);
  if (ran.code !== 0) return { problem: `${showCommand(argv)} exits ${ran.code ?? "without starting"}: ${errorTail(ran)}` };
  return compiledInput(`${ran.stdout}${ran.stderr}`);
}

/**
 * A compile command's flags as PAL's ClangTool runs them, by the argument adjusters every ClangTool applies (clang's
 * Tooling.cpp and ArgumentsAdjusters.cpp in LLVM 20, which the pinned PAL links): no output (`-o` with its value, and
 * any flag that starts with `-o`), no `-c`, `-S`, `-save-temps` or diagnostic colors (with a `-Xclang` before one), and
 * no dependency file (`-MF`, `-MT` and `-MQ` with their values, any other flag that starts with `-M`, and
 * `/showIncludes`). So a command that writes a dependency file beside its object writes none here.
 */
function withoutOutput(flags: readonly string[]): string[] {
  const kept: string[] = [];
  for (let index = 0; index < flags.length; index++) {
    const flag = flags[index]!;
    if (flag === "-o" || flag === "-MF" || flag === "-MT" || flag === "-MQ") index++;
    else if (flag.startsWith("-o") || flag.startsWith("-M") || flag.startsWith("/showIncludes") || flag.startsWith("-showIncludes")) continue;
    else if (flag === "-c" || flag === "-S" || flag.startsWith("-save-temps") || flag.startsWith("--save-temps") || flag.startsWith("-fcolor-diagnostics") || flag.startsWith("-fdiagnostics-color")) {
      if (kept.at(-1) === "-Xclang") kept.pop();
    } else kept.push(flag);
  }
  return kept;
}

/** A command that reads `file`: its program and arguments up to the file, and the folder it runs in. */
export type FileCommand = { argv: string[]; cwd: string };

/**
 * The preprocessor as PAL runs it on `file`, printing what PAL reads with `-E`, and with `mode`'s further flags: in the
 * database's driver mode, and every flag before a database command's `--`, with the file after it.
 */
export function palPreprocessor(command: PalCommand, database: DatabaseCommand | undefined, file: string, cwd: string, mode: readonly string[] = []): FileCommand {
  return {
    argv: [
      palClang(command), ...database?.mode === undefined ? [] : [database.mode], ...command.options, "-DC2PULSE", "-fno-builtin", "-D_FORTIFY_SOURCE=0", ...database?.flags ?? [],
      "-E", ...mode, ...command.includes.flatMap(header => ["-include", header]), ...database?.after === undefined ? [] : ["--", ...database.after], file,
    ],
    cwd: database?.directory ?? cwd,
  };
}

/**
 * clang's AST, as JSON, of C that `palPreprocessor` printed, read from the standard input: the clang PAL is built with, in
 * the database's driver mode, with the command's flags and `-fno-builtin` as PAL has them, reading the input as C already
 * preprocessed, so the AST is of exactly the text given. The preprocessor's own flags (`-I`, `-D`, `-include`) have
 * nothing left to do.
 */
export function palAst(command: PalCommand, database: DatabaseCommand | undefined, cwd: string): FileCommand {
  return {
    argv: [
      palClang(command), ...database?.mode === undefined ? [] : [database.mode], "-fno-builtin", ...database?.flags ?? [],
      "-x", "cpp-output", "-fsyntax-only", "-Wno-unused-command-line-argument", "-Xclang", "-ast-dump=json", "-",
    ],
    cwd: database?.directory ?? cwd,
  };
}

/** Splits a flags variable such as `$CFLAGS` into words, the way a shell does unquoted. */
const envWords = (name: string) => (process.env[name] ?? "").split(/\s+/).filter(Boolean);

/** The build's compiler on `file`, with `mode` (`-E` to preprocess, or `-c -o <object>`) before the file and before a database command's `--`; `includes` are the `-I` folders PAL had, which a build with no database gets too. */
export function buildCommand(database: DatabaseCommand | undefined, includes: readonly string[], file: string, mode: readonly string[], cwd: string): FileCommand {
  if (database !== undefined) return { argv: [database.compiler ?? (process.env.CC || "cc"), ...database.flags, ...mode, ...database.after === undefined ? [] : ["--", ...database.after], file], cwd: database.directory };
  return { argv: [process.env.CC || "cc", ...envWords("CPPFLAGS"), ...envWords("CFLAGS"), ...includes.flatMap(dir => ["-I", dir]), ...mode, file], cwd };
}

/** `argv` as one line to print, each word quoted when it needs it. */
export const showCommand = (argv: readonly string[]) => argv.map(shellQuote).join(" ");

/** The last lines of a command's error output, on one line, as printedTail prints them: a message quotes it. */
export const errorTail = (ran: Ran) => printedTail((ran.stderr || ran.stdout).trim().split("\n").slice(-3).join(" "));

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
