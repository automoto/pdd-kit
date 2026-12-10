/**
 * Stand-ins for the tools the LemmaScript trust account runs, for its tests: lsc's extract and gen, the pinned Lake's
 * audit of each Lean module and its check of refuted SPOTs, and git's list of the repository's files, each answered from
 * a table, and the records the audit prints. The pinned Lake is the one under the ELAN_HOME the tests set with
 * fakeElanHome.
 */
import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";

import type { Run } from "../../src/backends/lemmascript/trust.ts";
import { programFile } from "./stand-in.ts";

/** The pinned toolchain's lake in the ELAN_HOME the tests set, the one the gate runs Lean's audit with. */
export const pinnedLake = () => join(process.env.ELAN_HOME!, "toolchains", "leanprover--lean4---v4.34.0", "bin", programFile("lake"));

/**
 * How the fake lsc and Lean answer the gate's check of refuted SPOTs: what Lean says of each block (`refuted`, the
 * marker at its `fail`, by default for a refuted SPOT's; `proves`, no error, by default for the control's; `unreached`,
 * an error on its first line; `misplaced`, the marker a column away), what `#print axioms` says of the control (that it
 * depends on propext, by default; on sorryAx; nothing), and a failing `lsc gen`, a scratch module that doesn't build, an
 * error outside the blocks or in another file, an import that doesn't resolve, or another exit code.
 */
export type FakeRefute = { blocks?: Record<string, "refuted" | "proves" | "unreached" | "misplaced">; gen?: { code: number | null; stderr: string }; build?: "types" | "def"; stray?: boolean; elsewhere?: boolean; exit?: number | null; extraGenerated?: string; control?: "sorry" | "unprinted"; brokenImport?: boolean };

/** What the fake lsc gen and lake lean were given, by path, as it was when they read it. */
export const fakeRead = new Map<string, string>();

/** The fake `lake lean <file> -- … --json`: a lake log line, then Lean's messages about `file`, as Lean prints them. */
export async function fakeLakeLean(file: string, refute: FakeRefute): Promise<{ code: number | null; stdout: string; stderr: string }> {
  const message = (line: number, column: number, data: string, about = file, severity = "error") => JSON.stringify({ caption: "", data, endPos: { column: column + 4, line }, fileName: about, isSilent: false, keepFullRange: false, kind: "[anonymous]", pos: { column, line }, severity });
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

/** A fake lsc, lake and git for the LemmaScript gate: each answers from `answers`, keyed by the command and the file's base name. */
export function fakeRun(answers: { extract: Record<string, object>; audit: Record<string, string[]>; files?: string[]; refute?: FakeRefute }): Run {
  return async (argv, cwd) => {
    const [tool, command] = argv;
    if (tool === "lsc" && command === "gen") {
      const refute = answers.refute ?? {};
      if (refute.gen !== undefined) return { ...refute.gen, stdout: "" };
      const stem = argv[3]!.replace(/\.ts$/, "");
      fakeRead.set(argv[3]!, await readFile(argv[3]!, "utf8"));
      await writeFile(`${stem}.types.lean`, "import LemmaScript\n\nopaque clamp (x : Int) (lo : Int) (hi : Int) : Int\n@[grind] axiom clamp_spec (x : Int) (lo : Int) (hi : Int) : clamp x lo hi ≤ hi\n\nnamespace Pure\n\ndef refuted  : Int :=\n  clamp 5 0 10\n\nend Pure\n");
      await writeFile(`${stem}.def.lean`, `import «${stem.split(/[\\/]/).at(-1)}.types»\n`);
      const generated = [`${stem}.types.lean`, `${stem}.def.lean`, ...refute.extraGenerated === undefined ? [] : [join(cwd, refute.extraGenerated)]];
      return { code: 0, stdout: generated.map(path => `Generated: ${path}`).join("\n"), stderr: "" };
    }
    if (tool === pinnedLake() && command === "lean") return fakeLakeLean(argv[2]!, answers.refute ?? {});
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
