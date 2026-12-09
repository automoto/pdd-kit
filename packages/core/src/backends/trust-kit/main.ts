/**
 * The trust gates of the LemmaScript, pulse-c and pulse-csharp backends behind one command line, which `pdd-kit tool
 * <backend> trust` runs for the prove command and the committed `.github/pdd-kit/trust-gate.mjs` runs in CI, so both
 * decide alike. It imports only Node's own modules and pdd-kit modules that do.
 *
 *   lemmascript [--audit <PddKitAudit.lean>] <file.ts>...
 *   pulse-c [--whole] --run <out> <file.c>... [--spec <pal_specs.h> [--spec-out <out>]]... [--run <out> ...]...
 *   pulse-csharp --out <out> --palcs <pal-csharp checkout> [--project <project.csproj>] <file.cs>...
 *   pulse-csharp-files <project.csproj>   the C# files a project that references Pal.Annotations compiles, one a line
 *
 * Paths are relative to the current folder, and `--root <dir>` names the repository (the git top level, else the
 * current folder). pulse-c's TRUSTED comments are checked for strays in the C files it is given, and with `--whole`, as
 * CI runs it over every file, in the headers too. It prints the account and returns 0 when it ends with `trust account:
 * justified`, 1 when it doesn't, and 2 on a mistake in its arguments. `--help` or `-h`, alone or right after the
 * backend, prints how to call it, for that backend or for every one, and returns 0; anywhere else it is a mistake.
 */
import { spawnSync } from "node:child_process";
import { isAbsolute, resolve, sep } from "node:path";

import { lemmascriptTrust } from "../lemmascript/trust.ts";
import { programOnPath } from "../path-program.ts";
import { palTrust, type PalRun } from "../pulse-c/trust.ts";
import { csharpProjectFiles, palcsTrust } from "../pulse-csharp/trust.ts";

/** How the gate is called for each backend it runs; each also takes --root <dir>, the repository, by default git's top level. */
export const trustGateUsages = {
  "lemmascript": "node .github/pdd-kit/trust-gate.mjs lemmascript [--root <dir>] [--audit <PddKitAudit.lean>] <file.ts>...",
  "pulse-c": "node .github/pdd-kit/trust-gate.mjs pulse-c [--root <dir>] [--whole] --run <out> <file.c>... [--spec <pal_specs.h> [--spec-out <out>]]... [--run <out> ...]...",
  "pulse-csharp": "node .github/pdd-kit/trust-gate.mjs pulse-csharp [--root <dir>] --out <out> --palcs <pal-csharp checkout> [--project <project.csproj>] <file.cs>...",
  "pulse-csharp-files": "node .github/pdd-kit/trust-gate.mjs pulse-csharp-files <project.csproj>",
} as const;

/** The usage of the gate for `backend`, or of every backend when it names none the gate runs. */
const usageOf = (backend: string | undefined) => {
  const lines = backend !== undefined && Object.hasOwn(trustGateUsages, backend) ? [trustGateUsages[backend as keyof typeof trustGateUsages]] : Object.values(trustGateUsages);
  return `usage: ${lines.join("\n       ")}`;
};

/** A call the gate can't read: what is wrong with it, said first, then how to call the gate for `backend`; exit 2. */
const refused = (backend: string | undefined, why: string) => ({ text: `${why}\n${usageOf(backend)}`, exitCode: 2 });

/** The repository the current folder is in: git's top level, asked of the git PATH's absolute folders name, else the current folder. */
function repositoryRoot(): string {
  const git = programOnPath("git");
  const top = git === undefined ? undefined : spawnSync(git, ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  return top?.status === 0 && top.stdout.trim() ? top.stdout.trim() : process.cwd();
}

/** Runs the gate `args` name, `auditProgram` being PddKitAudit.lean unless `--audit` names another, and gives back what to print and the exit code. */
export async function trustGate(args: readonly string[], auditProgram: string): Promise<{ text: string; exitCode: number }> {
  const [backend, ...rest] = args;
  // Help is a call of its own: alone, or right after the backend. A gate's 0 means it checked, so a help word anywhere
  // else, an option's value or a file, makes the call a mistake rather than a pass.
  const isHelp = (word: string | undefined) => word === "--help" || word === "-h";
  const known = backend !== undefined && Object.hasOwn(trustGateUsages, backend);
  if (args.length === 1 && isHelp(backend)) return { text: usageOf(undefined), exitCode: 0 };
  if (args.length === 2 && known && isHelp(args[1])) return { text: usageOf(backend), exitCode: 0 };
  const help = args.find(isHelp);
  if (help !== undefined) return refused(known ? backend : undefined, known || isHelp(backend) ? `${help} asks for the usage alone: give it by itself, or right after the backend, never in a call that checks something.` : `trust-gate has no backend ${backend}.`);
  const words = [...rest];
  let root: string | undefined;
  const at = words.indexOf("--root");
  if (at >= 0) {
    root = words[at + 1];
    words.splice(at, 2);
    if (root === undefined) return refused(backend, "--root needs the repository's folder.");
  }
  const top = resolve(root ?? repositoryRoot());
  if (backend === "lemmascript") {
    const audit = words.indexOf("--audit");
    const program = audit >= 0 ? words[audit + 1] : auditProgram;
    if (audit >= 0) words.splice(audit, 2);
    if (program === undefined) return refused(backend, "--audit needs the audit program, PddKitAudit.lean.");
    const option = words.find(word => word.startsWith("--"));
    if (option !== undefined) return refused(backend, `trust-gate lemmascript has no option ${option}.`);
    if (!words.length) return refused(backend, "trust-gate lemmascript needs the .ts files to check.");
    const result = await lemmascriptTrust({ files: words.map(file => resolve(file)), root: top, auditProgram: resolve(program) });
    return { text: result.text, exitCode: result.ok ? 0 : 1 };
  }
  if (backend === "pulse-c") {
    const runs: { files: string[]; specs: { file: string; out?: string }[]; out: string }[] = [];
    // A file as PAL makes it absolute: on Windows the full path, as GetFullPathName gives it, which folds `..` and reads a
    // drive-relative path; elsewhere the current folder, with one separator after it even at the root, and the word as
    // given, `..` kept, for the gate compares it with the compilation database as PAL does.
    const here = process.cwd().endsWith(sep) ? process.cwd() : `${process.cwd()}${sep}`;
    const given = (word: string) => sep === "\\" ? resolve(word) : isAbsolute(word) ? word : `${here}${word}`;
    let whole = false;
    for (let index = 0; index < words.length; index++) {
      const word = words[index]!;
      if (word === "--whole") whole = true;
      else if (word === "--run" && words[index + 1] !== undefined) runs.push({ files: [], specs: [], out: resolve(words[++index]!) });
      else if (word === "--spec" && words[index + 1] !== undefined && runs.length) runs.at(-1)!.specs.push({ file: resolve(words[++index]!) });
      else if (word === "--spec-out" && words[index + 1] !== undefined && runs.at(-1)?.specs.length) runs.at(-1)!.specs.at(-1)!.out = resolve(words[++index]!);
      else if (!word.startsWith("--") && runs.length) runs.at(-1)!.files.push(given(word));
      else if (!runs.length && !word.startsWith("--")) return refused(backend, `trust-gate pulse-c reads ${word} only after a --run <out>, which names the folder PAL writes that run's modules into.`);
      else return refused(backend, ["--run", "--spec", "--spec-out"].includes(word) ? `${word} needs a value${word === "--run" ? "" : " after a --run with its files"}.` : `trust-gate pulse-c has no option ${word}.`);
    }
    if (!runs.length) return refused(backend, "trust-gate pulse-c needs a --run <out> and the .c files of that run.");
    if (runs.some(run => !run.files.length)) return refused(backend, `--run ${runs.find(run => !run.files.length)!.out} needs the .c files PAL translates in that run.`);
    const owned = new Set(runs.flatMap(run => run.files.map(file => resolve(file))));
    const result = await palTrust({ runs: runs satisfies PalRun[], root: top, ...whole ? {} : { owned: (path: string) => owned.has(path) } });
    return { text: result.text, exitCode: result.ok ? 0 : 1 };
  }
  if (backend === "pulse-csharp") {
    const option = (name: string) => {
      const at = words.indexOf(name);
      if (at < 0) return undefined;
      const value = words[at + 1];
      words.splice(at, 2);
      return value ?? "";
    };
    const dir = option("--out");
    const palcs = option("--palcs");
    const project = option("--project");
    const unknown = words.find(word => word.startsWith("--"));
    if (unknown !== undefined) return refused(backend, `trust-gate pulse-csharp has no option ${unknown}.`);
    if (!dir || !palcs || project === "") return refused(backend, `trust-gate pulse-csharp needs ${[...!dir ? ["--out <out>"] : [], ...!palcs ? ["--palcs <pal-csharp checkout>"] : [], ...project === "" ? ["the value of --project"] : []].join(" and ")}.`);
    if (!words.length) return refused(backend, "trust-gate pulse-csharp needs the .cs files to check.");
    const result = await palcsTrust({ files: words.map(file => resolve(file)), out: resolve(dir), palcs: resolve(palcs), root: top, ...project === undefined ? {} : { project: resolve(project) } });
    return { text: result.text, exitCode: result.ok ? 0 : 1 };
  }
  if (backend === "pulse-csharp-files") {
    if (words.length !== 1) return refused(backend, "trust-gate pulse-csharp-files needs one project file, <project.csproj>.");
    const files = await csharpProjectFiles(words[0]!, process.cwd());
    return typeof files === "string" ? { text: files, exitCode: 1 } : { text: files.join("\n"), exitCode: 0 };
  }
  return refused(undefined, backend === undefined ? "trust-gate needs the backend to check first." : `trust-gate has no backend ${backend}.`);
}
