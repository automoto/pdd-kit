/**
 * Stand-ins for the tools the LemmaScript trust account runs, for its tests: lsc's extract and gen, the pinned Lake's
 * audit of each Lean module and its check of refuted SPOTs, and git's list of the repository's files, each answered from
 * a table, and the records the audit prints. The pinned Lake is the one under the ELAN_HOME the tests set with
 * fakeElanHome.
 */
import { realpathSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";

import type { Run } from "../../src/backends/lemmascript/trust.ts";
import { pinnedTools, temporary } from "./hermetic.ts";
import { fakeLscPackage } from "./lemmascript-project.ts";
import { programFile } from "./stand-in.ts";

/** The entry of the stand-in lsc package that fakeLscTools installed, which fakeRun answers for. */
let fakeLsc: string | undefined;

/**
 * Puts a stand-in for the pinned lsc package in a tools folder of its own, and points PDD_KIT_TOOLS_HOME at that folder
 * for the rest of the process: the gate runs lsc only as that package's entry, with this Node.js, never an lsc on PATH.
 * Returns the tools folder it replaced, where the real pinned lsc may be installed, for the tests that read the
 * TypeScript compiler it carries.
 */
export async function fakeLscTools(): Promise<string> {
  const installed = pinnedTools;
  const tools = temporary("pdd-kit-gate-tools-");
  process.env.PDD_KIT_TOOLS_HOME = tools;
  fakeLsc = await fakeLscPackage(tools, "process.exit(1);");
  return installed;
}

/** `argv` as the stand-ins read it: the pinned lsc, which the gate runs as this Node.js and the stand-in package's entry, as `lsc`. */
export const asLsc = (argv: readonly string[]): string[] => {
  if (argv[0] !== process.execPath) return [...argv];
  // Node.js's own flags before lsc's entry, as the capture of lsc gen runs it (lsc-gen.ts, generateLeanWith).
  let at = 1;
  while (at < argv.length && argv[at] !== fakeLsc && argv[at]!.startsWith("--")) at++;
  return argv[at] === fakeLsc ? ["lsc", ...argv.slice(at + 1)] : [...argv];
};

/** The pinned toolchain's lake in the ELAN_HOME the tests set, the one the gate runs Lean's audit with. */
export const pinnedLake = () => join(process.env.ELAN_HOME!, "toolchains", "leanprover--lean4---v4.34.0", "bin", programFile("lake"));

/**
 * How the fake lsc and Lean answer the gate's check of refuted SPOTs: what Lean says of each block (`refuted`, the
 * marker at its `fail`, by default for a refuted SPOT's; `proves`, no error, by default for the control's; `unreached`,
 * an error on its first line; `misplaced`, the marker a column away), what `#print axioms` says of the control (that it
 * depends on propext, by default; on sorryAx; nothing), and a failing `lsc gen`, a scratch module that doesn't build, an
 * error outside the blocks or in another file, an import that doesn't resolve, another exit code, or a proof file Lean
 * can't read command by command.
 */
export type FakeRefute = { blocks?: Record<string, "refuted" | "proves" | "unreached" | "misplaced">; gen?: { code: number | null; stderr: string }; build?: "types" | "def"; stray?: boolean; elsewhere?: boolean; exit?: number | null; extraGenerated?: string; control?: "sorry" | "unprinted"; brokenImport?: boolean; unreadable?: boolean; junk?: string };

/** What the fake lsc gen and lake lean were given, by path, as it was when they read it. */
export const fakeRead = new Map<string, string>();

/** The fake `lake lean <file> -- … --json`: a lake log line, then Lean's messages about `file`, as Lean prints them, naming it by its real path as lake does. */
export async function fakeLakeLean(file: string, refute: FakeRefute): Promise<{ code: number | null; stdout: string; stderr: string }> {
  const message = (line: number, column: number, data: string, about = realpathSync(file), severity = "error") => JSON.stringify({ caption: "", data, endPos: { column: column + 4, line }, fileName: about, isSilent: false, keepFullRange: false, kind: "[anonymous]", pos: { column, line }, severity });
  const other = join(dirname(file), "clamp.test.spec.lean");
  const log = "⚠ [1038/1041] Replayed LemmaScript.HashSet";
  fakeRead.set(file, await readFile(file, "utf8"));
  if (!file.endsWith(".check.lean")) {
    const fails = refute.build !== undefined && file.endsWith(`.${refute.build}.lean`);
    return { code: fails ? 1 : 0, stdout: [log, ...fails ? [message(3, 0, "unknown identifier 'clamp'")] : []].join("\n"), stderr: "" };
  }
  const lines = fakeRead.get(file)!.split("\n");
  const out = [log, JSON.stringify({ caption: "", data: "Try this: [apply] [grind .]", endPos: null, fileName: file, isSilent: false, keepFullRange: false, kind: "[anonymous]", pos: { column: 2, line: 1 }, severity: "information" })];
  out.push(message(4, 0, "declaration uses 'sorry'", other, "warning"));
  if (refute.brokenImport) return { code: 1, stdout: [...out, message(1, 0, "unknown module prefix 'clamp'")].join("\n"), stderr: "" };
  if (refute.stray) out.push(message(2, 0, "unknown identifier 'helper'"));
  if (refute.elsewhere) out.push(message(3, 8, "unknown identifier 'ghost'", other));
  lines.forEach((line, index) => {
    const head = /^prove_correct (\S+) by$/.exec(line) ?? /^theorem (pddKitControl_\w+) : True := by$/.exec(line);
    if (head === null) return;
    const at = lines.findIndex((other, after) => after > index && other.includes("fail \""));
    const marker = JSON.parse(lines[at]!.slice(lines[at]!.indexOf("fail ") + 5)) as string;
    const answer = refute.blocks?.[head[1]!] ?? (head[1]!.startsWith("refute") ? "refuted" : "proves");
    if (answer === "refuted") out.push(message(at + 1, lines[at]!.indexOf("fail "), `${marker}\ncase ensures_1\n⊢ Pure.${head[1]} = 6`));
    if (answer === "misplaced") out.push(message(at + 1, lines[at]!.indexOf("fail ") + 1, `${marker}\ncase ensures_1`));
    if (answer === "unreached") out.push(message(index + 1, 14, `Unknown constant \`${head[1]}\``));
  });
  lines.forEach((line, index) => {
    const printed = /^#print axioms (\S+)$/.exec(line)?.[1];
    if (printed !== undefined && refute.control !== "unprinted") out.push(message(index + 1, 0, `'${printed}' depends on axioms: [propext${refute.control === "sorry" ? ", sorryAx" : ""}]`, file, "information"));
  });
  const errors = out.filter(line => line.includes("\"severity\":\"error\"")).length;
  return { code: refute.exit === undefined ? (errors ? 1 : 0) : refute.exit, stdout: out.join("\n"), stderr: "" };
}

/**
 * The fake `lake env lean --run PddKitCommands.lean <kind> <file> <module> [<import>=<module>...]`: the file's commands as
 * Lean reads the plain ones the tests write. Its header is the `import` lines before the first command, ending with the
 * last one's text, each `<import>` read as its `<module>`, and `<module>` added after them when none is it. A `--` line and a `/- … -/` block whose lines each start
 * at the first column are comments. After the header, a command starts at a line's first column and runs to the last line
 * before the next start that isn't blank or a comment. A line ending in ` in` chains the command that starts next.
 * `set_option`, `open` and `attribute` have their own kinds, a `prove_correct <name> by` has `<kind>` and its keyword,
 * name, `by` and script as its arguments, and any other command is a declaration.
 */
export async function fakeCommands(kind: string, file: string, required: string, renames: readonly string[], refute: FakeRefute): Promise<{ code: number | null; stdout: string; stderr: string }> {
  const text = await readFile(file, "utf8");
  fakeRead.set(file, text);
  if (refute.unreadable) return { code: 1, stdout: JSON.stringify({ error: { line: 3, column: 0, text: "unexpected token 'in'; expected command" } }), stderr: "" };
  const lines = text.split("\n");
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += Buffer.byteLength(line) + 1;
  }
  const byte = (line: number, column: number) => starts[line]! + Buffer.byteLength(lines[line]!.slice(0, column));
  const comment: boolean[] = [];
  for (let line = 0, open = false; line < lines.length; line++) {
    if (!open && /^\/-/.test(lines[line]!)) open = true;
    comment.push(open || /^--/.test(lines[line]!));
    if (open && lines[line]!.includes("-/")) open = false;
  }
  const opens = (line: number) => !comment[line] && /^\S/.test(lines[line]!);
  const content = (line: number) => !comment[line] && lines[line]!.trim() !== "";
  const mapping = new Map(renames.map(rename => rename.split("=") as [string, string]));
  let body = 0;
  let end = 0;
  const renamed: { range: number[]; module: string }[] = [];
  const imported: string[] = [];
  for (; body < lines.length && (!opens(body) || /^import\s/.test(lines[body]!)); body++) {
    const name = opens(body) ? /^import\s+(«([^»]+)»|\S+)/.exec(lines[body]!) : null;
    if (name === null) continue;
    const module = name[2] ?? name[1]!;
    const column = lines[body]!.indexOf(name[1]!);
    if (mapping.has(module)) renamed.push({ range: [byte(body, column), byte(body, column + name[1]!.length)], module: mapping.get(module)! });
    imported.push(mapping.get(module) ?? module);
    end = byte(body, lines[body]!.trimEnd().length);
  }
  const out = [JSON.stringify({ added: !imported.includes(required), header: end, renamed })];
  let parts: { kind: string; range: number[] }[] = [];
  for (let line = body; line < lines.length; line++) {
    if (!opens(line)) continue;
    let last = line;
    for (let next = line + 1; next < lines.length && !opens(next); next++) if (content(next)) last = next;
    const text = lines[line]!;
    const chains = last === line && / in$/.test(text);
    const head = /^(prove_correct) (\S+) (by)\b *(.*)$/.exec(text);
    const partKind = head ? kind : /^set_option\b/.test(text) ? "Lean.Parser.Command.set_option" : /^open\b/.test(text) ? "Lean.Parser.Command.open" : /^attribute\b/.test(text) ? "Lean.Parser.Command.attribute" : "Lean.Parser.Command.declaration";
    parts.push({ kind: partKind, range: [byte(line, 0), byte(last, chains ? text.length - 3 : lines[last]!.trimEnd().length)] });
    if (chains) continue;
    let args: number[][] | undefined;
    if (head) {
      const script = head[4] ? line : lines.findIndex((other, at) => at > line && other.trim() !== "");
      const column = head[4] ? text.length - head[4].length : lines[script]!.length - lines[script]!.trimStart().length;
      const name = head[1]!.length + 1;
      args = [[byte(line, 0), byte(line, head[1]!.length)], [byte(line, name), byte(line, name + head[2]!.length)], [byte(line, name + head[2]!.length + 1), byte(line, name + head[2]!.length + 3)], [byte(script, column), byte(last, lines[last]!.trimEnd().length)]];
    }
    out.push(JSON.stringify(args === undefined ? { parts } : { parts, args }));
    parts = [];
  }
  out.push(JSON.stringify({ commands: out.length - 1 }));
  // A line the reading doesn't hold, after the header: the reader can't read it.
  if (refute.junk !== undefined) out.splice(1, 0, refute.junk);
  return { code: 0, stdout: out.join("\n"), stderr: "" };
}

/**
 * A fake lsc, lake and git for the LemmaScript gate: each answers from `answers`, keyed by the command and the file's base
 * name. `lake build` answers `build`, a clean build by default.
 */
export function fakeRun(answers: { extract: Record<string, object>; audit: Record<string, string[]>; files?: string[]; refute?: FakeRefute; build?: { code: number | null; stdout: string; stderr: string } }): Run {
  return async (run, cwd, env) => {
    const argv = asLsc(run);
    const [tool, command] = argv;
    if (tool === pinnedLake() && command === "build") return answers.build ?? { code: 0, stdout: "Build completed successfully.", stderr: "" };
    if (tool === "lsc" && command === "gen") {
      const refute = answers.refute ?? {};
      if (refute.gen !== undefined) return { ...refute.gen, stdout: "" };
      const stem = argv[3]!.replace(/\.ts$/, "");
      fakeRead.set(argv[3]!, await readFile(argv[3]!, "utf8"));
      const texts = new Map<string, string>([[`${stem}.types.lean`, "import LemmaScript\n\nopaque clamp (x : Int) (lo : Int) (hi : Int) : Int\n@[grind] axiom clamp_spec (x : Int) (lo : Int) (hi : Int) : clamp x lo hi ≤ hi\n\nnamespace Pure\n\ndef refuted  : Int :=\n  clamp 5 0 10\n\nend Pure\n"], [`${stem}.def.lean`, `import «${stem.split(/[\\/]/).at(-1)}.types»\n`]]);
      const generated = [`${stem}.types.lean`, `${stem}.def.lean`, ...refute.extraGenerated === undefined ? [] : [join(cwd, refute.extraGenerated)]];
      // Run under the capture (lsc-gen.ts, generateLeanWith), lsc writes nothing: what it would write is printed on the
      // run's nonce lines, as the preload prints it.
      const nonce = env?.PDD_KIT_LSC_GEN_NONCE;
      if (nonce !== undefined) {
        // Named as lsc names them: by the file's first //@ lean-module, else its own name.
        const base = /\/\/@ lean-module ([A-Za-z0-9_.\-]+)/.exec(fakeRead.get(argv[3]!) ?? "")?.[1];
        const named = (path: string) => base === undefined ? path : join(dirname(path), path.endsWith(".types.lean") ? `${base}.types.lean` : path.endsWith(".def.lean") ? `${base}.def.lean` : basename(path));
        const outputs = generated.map(path => ({ path: named(path), text: texts.get(path) ?? "" }));
        const captured = outputs.map(({ path, text }) => `${nonce} ${JSON.stringify({ path: resolve(path), bytes: Buffer.from(text).toString("base64") })}`);
        return { code: 0, stdout: [...captured, ...outputs.map(({ path }) => `Generated: ${path}`)].join("\n"), stderr: "" };
      }
      for (const [path, text] of texts) await writeFile(path, text);
      return { code: 0, stdout: generated.map(path => `Generated: ${path}`).join("\n"), stderr: "" };
    }
    // lsc's own types of a stand-in file: no union for the union check to read.
    if (tool === "lsc" && command === "info") return { code: 0, stdout: JSON.stringify({ typeDecls: [] }), stderr: "" };
    if (tool === pinnedLake() && command === "lean") return fakeLakeLean(argv[2]!, answers.refute ?? {});
    if (tool === pinnedLake() && command === "env" && argv[3] === "--run" && basename(argv[4] ?? "") === "PddKitCommands.lean") return fakeCommands(argv[5]!, argv[6]!, argv[7]!, argv.slice(8), answers.refute ?? {});
    if (tool === "lsc" && command === "extract") {
      const name = argv[2]!.split(/[\\/]/).at(-1)!.replace(/^\.pdd-kit-noverify-[0-9a-f]{16}\.ts$/, "noverify.ts");
      const report = answers.extract[name];
      return report === undefined ? { code: 1, stdout: "", stderr: `ERROR: no report for ${name}` } : { code: 0, stdout: JSON.stringify(report), stderr: "" };
    }
    // The pinned toolchain's own lake, by its absolute path: never a lake PATH names.
    if (tool === pinnedLake()) {
      const modules = argv.slice(5);
      const stem = modules[0]!.replace(/^«|\.\w+»$/g, "");
      const constants = answers.audit[stem] ?? [];
      const counted = constants.filter(line => !Object.hasOwn(JSON.parse(line) as object, "states")).length;
      return { code: 0, stdout: [...modules.map(module => JSON.stringify({ module })), ...constants, JSON.stringify({ constants: counted })].join("\n"), stderr: "" };
    }
    // git by the absolute path the gate finds on PATH, as it runs it: never by its name alone.
    if (isAbsolute(tool ?? "") && /^git(\.exe)?$/i.test(basename(tool ?? ""))) return { code: 0, stdout: (answers.files ?? []).join("\0"), stderr: "" };
    return { code: null, stdout: "", stderr: `no fake for ${argv.join(" ")}` };
  };
}

export const record = (name: string, module: string, kind: string, fields: { type?: string; value?: string | null; axioms?: string[]; extern?: boolean; implemented_by?: string | null } = {}) => JSON.stringify({
  name, user_name: name, module, kind, declared: true, levels: [], type: fields.type ?? "Prop", value: fields.value ?? null, type_uses: [], value_uses: [], extern: fields.extern ?? false, implemented_by: fields.implemented_by ?? null, axioms: fields.axioms ?? [],
});
export const states = (theorem: string, def: string) => JSON.stringify({ states: { theorem, def } });
export const provedAudit = (stem: string, name: string, axioms: string[] = ["propext"]) => [
  record(`${name}.spec_triple`, `«${stem}.def»`, "def", { value: `triple of ${name}` }),
  record(`${name}.spec`, `«${stem}.proof»`, "theorem", { type: `triple of ${name}`, axioms }),
  states(`${name}.spec`, `${name}.spec_triple`),
];
/** A function and an extern as lsc 0.6.19's report gives them: with no parameters, its arguments listed, and an Int result. */
export const fn = (name: string) => ({ name, line: 1, params: [], tsParams: [], returnType: "number", returnTy: { kind: "int" }, requires: [], ensures: [], contract: [] });
export const extern = (qualified: string, ensures: string[] = ["\\result >= 0"]) => ({ qualified, flat: qualified.replace(/\./g, "_"), typeParams: [], params: [], returnType: "number", returnTy: { kind: "int" }, requires: [], ensures, impure: false });
