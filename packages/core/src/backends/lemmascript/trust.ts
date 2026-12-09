/**
 * LemmaScript's trust gate, which the prove command runs through `pdd-kit tool lemmascript trust` and CI through the
 * committed trust gate: what the proofs of a set of TypeScript files assume is what `lsc` and Lean say they assume, and
 * each assumption carries its own `// TRUSTED: <why>` comment. For each file it reads `lsc extract` (the functions lsc
 * takes into its model and the externs it assumes) and Lean's audit of the built modules (PddKitAudit.lean, which
 * replays every constant through the kernel), and fails on
 *
 * - a function lsc extracts with no theorem `<f>.spec` whose statement Lean's kernel finds definitionally equal to the
 *   generated def `<f>.spec_triple`, the theorem `prove_correct <f>` proves;
 * - a `//@ skip` (lsc leaves the statement or function out of the model), except on a whole function of a `*.test.ts`
 *   file marked `// pdd_refute: <name>`, a refuted SPOT, which no file outside the tests may import;
 * - a `//@ verify` that leaves a function out (lsc then extracts only the functions that carry it);
 * - `sorryAx`, `native_decide`'s axioms, `@[extern]` or `@[implemented_by]` on any constant of the modules, and any axiom
 *   but Lean's three standard ones and the `<f>_spec` lsc writes for an extern;
 * - an extern lsc assumes (an `opaque <f>` and its `axiom <f>_spec` in `.types.lean`) that isn't an `//@ extern` site
 *   carrying a TRUSTED comment, unless it is a function imported from a file of the repository the gate also checks,
 *   which proves it there; and any TRUSTED comment that sits on no `//@ extern`.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, delimiter, dirname, extname, join, relative, resolve, sep } from "node:path";

import { nativeAxioms, parseLeanAudit, standardAxioms, type AuditedConstant } from "../lean-kit/audit-records.ts";
import { legacyRoot } from "../layout.ts";
import { blockTop, matchTrusted, readSourceText, verdict, type Site, type SourceText } from "../trust-kit/sites.ts";
import { pinnedLeanEnvironment } from "../lean-kit/elan.ts";
import { programOnPath } from "../path-program.ts";

export type RunResult = { code: number | null; stdout: string; stderr: string };
/** Runs `argv` in `cwd` and gives back how it ended and what it printed; a program that can't start ends with code null. */
export type Run = (argv: readonly string[], cwd: string, env?: NodeJS.ProcessEnv) => Promise<RunResult>;

/** Node's own process runner, as the committed trust gate has it. */
export const spawnRun: Run = (argv, cwd, env) => new Promise(done => {
  const child = spawn(argv[0]!, argv.slice(1), { cwd, env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", chunk => { stdout += String(chunk); });
  child.stderr.on("data", chunk => { stderr += String(chunk); });
  child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
  child.on("close", code => done({ code, stdout, stderr }));
});

type Extern = { qualified: string; flat: string; requires: string[]; ensures: string[] };
type Extracted = { functions: string[]; externs: Extern[] };

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(entry => typeof entry === "string");

/** `lsc extract`'s report, read for what the gate needs: each function's name and each extern's names and contract. */
export function readExtract(stdout: string): Extracted | string {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    return "it printed no JSON";
  }
  const report = value as { functions?: unknown; externs?: unknown };
  if (!Array.isArray(report?.functions) || !Array.isArray(report.externs)) return "its report has no functions and externs";
  const functions: string[] = [];
  for (const entry of report.functions as { name?: unknown }[]) {
    if (typeof entry?.name !== "string") return "a function in its report has no name";
    functions.push(entry.name);
  }
  const externs: Extern[] = [];
  for (const entry of report.externs as { qualified?: unknown; flat?: unknown; requires?: unknown; ensures?: unknown }[]) {
    if (typeof entry?.qualified !== "string" || !strings(entry.requires) || !strings(entry.ensures)) return "an extern in its report has no name or contract";
    externs.push({ qualified: entry.qualified, flat: typeof entry.flat === "string" ? entry.flat : entry.qualified.replace(/\./g, "_"), requires: entry.requires, ensures: entry.ensures });
  }
  return { functions, externs };
}

/** lsc's line directive, as it reads one: `//@ <keyword>` first on its line (tools/src/extract.ts, hasLineDirective). */
const directive = (keyword: string) => new RegExp(`^[ \\t]*//@ ${keyword}\\b`);

/** The name a line declares a function under: `function f`, `export async function f`, `const f =`, else nothing. */
const declaredFunction = (code: string) => /^\s*(?:export\s+)?(?:declare\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)/.exec(code)?.[1] ?? /^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=]*)?=/.exec(code)?.[1];

/** The first line at or after `line` that holds code, which the comments above belong to. */
function codeAfter(source: SourceText, line: number): number | undefined {
  for (let at = line; at <= source.code.length; at++) if (source.code[at - 1]!.trim() !== "") return at;
  return undefined;
}

/** Each `//@ extern` line of `source`: the name it states, or the name of the function it sits above, and the line of that function. */
function externSites(source: SourceText): { name: string | undefined; line: number }[] {
  const found: { name: string | undefined; line: number }[] = [];
  for (const comment of source.comments) {
    if (!directive("extern").test(comment.text)) continue;
    const at = codeAfter(source, comment.line + 1);
    const named = /^[ \t]*\/\/@ extern[ \t]+(\S+)/.exec(comment.text)?.[1];
    if (at === undefined) continue;
    found.push({ name: named ?? declaredFunction(source.code[at - 1]!), line: at });
  }
  return found;
}

/** The slice of the TypeScript compiler API the gate uses: TypeScript's own parser and module resolution. */
type Ts = {
  createSourceFile(name: string, text: string, target: number, setParents: boolean, kind?: number): TsNode & { getLineAndCharacterOfPosition(at: number): { line: number } };
  forEachChild(node: TsNode, visit: (child: TsNode) => void): void;
  resolveModuleName(name: string, containing: string, options: object, host: object): { resolvedModule?: { resolvedFileName: string } };
  findConfigFile(from: string, exists: (path: string) => boolean): string | undefined;
  readConfigFile(path: string, read: (path: string) => string | undefined): { config?: unknown };
  parseJsonConfigFileContent(config: unknown, host: object, base: string): { options: Record<string, unknown> };
  sys: { fileExists(path: string): boolean; readFile(path: string): string | undefined };
  ScriptTarget: { Latest: number };
  ScriptKind: Record<string, number>;
  SyntaxKind: Record<string, number>;
};
type TsNode = { kind: number; getStart(): number; [key: string]: unknown };

/**
 * The TypeScript compiler the installed lsc translates with: lsc reads TypeScript through ts-morph, which carries it, so
 * the gate parses and resolves imports exactly as lsc's own compiler does. Undefined when lsc isn't on PATH as a
 * Node package (a fake one, say).
 */
export function lscTypeScript(env: NodeJS.ProcessEnv = process.env): Ts | undefined {
  for (const folder of (env.PATH ?? "").split(delimiter).filter(Boolean)) {
    const lsc = join(folder, "lsc");
    if (!existsSync(lsc)) continue;
    try {
      return (createRequire(realpathSync(lsc))("ts-morph") as { ts: Ts }).ts;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

type Binding = { local: string; imported: string | "*" | "default"; specifier: string; line: number };

const scriptKind = (ts: Ts, file: string) => {
  const extension = extname(file).toLowerCase();
  return extension === ".tsx" ? ts.ScriptKind.TSX : extension === ".jsx" ? ts.ScriptKind.JSX : [".js", ".mjs", ".cjs"].includes(extension) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
};

/** The value bindings a file's import declarations make, as TypeScript parses them: each local name, what it imports, from where, and the declaration's line. */
export function importBindings(ts: Ts, file: string, text: string): Binding[] {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const found: Binding[] = [];
  const kind = ts.SyntaxKind;
  ts.forEachChild(tree, statement => {
    if (statement.kind !== kind.ImportDeclaration) return;
    const specifier = statement.moduleSpecifier as TsNode & { text?: string };
    const clause = statement.importClause as (TsNode & { isTypeOnly?: boolean; name?: { text: string }; namedBindings?: TsNode & { name?: { text: string }; elements?: (TsNode & { isTypeOnly?: boolean; name: { text: string }; propertyName?: { text: string } })[] } }) | undefined;
    if (clause === undefined || clause.isTypeOnly || typeof specifier?.text !== "string") return;
    const line = tree.getLineAndCharacterOfPosition(statement.getStart()).line + 1;
    if (clause.name) found.push({ local: clause.name.text, imported: "default", specifier: specifier.text, line });
    const named = clause.namedBindings;
    if (named !== undefined && named.kind === kind.NamespaceImport && named.name) found.push({ local: named.name.text, imported: "*", specifier: specifier.text, line });
    for (const element of named?.elements ?? []) if (!element.isTypeOnly) found.push({ local: element.name.text, imported: element.propertyName?.text ?? element.name.text, specifier: specifier.text, line });
  });
  return found;
}

/** Every module a file names, as TypeScript parses it: import and export-from declarations, `import x = require(…)`, `import(…)` and `require(…)` with a literal. */
export function moduleSpecifiers(ts: Ts, file: string, text: string): string[] {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
  const kind = ts.SyntaxKind;
  const found: string[] = [];
  const literal = (node: unknown) => (node as { kind?: number; text?: unknown } | undefined)?.kind === kind.StringLiteral || (node as { kind?: number } | undefined)?.kind === kind.NoSubstitutionTemplateLiteral ? String((node as { text: unknown }).text) : undefined;
  const visit = (node: TsNode) => {
    if (node.kind === kind.ImportDeclaration || node.kind === kind.ExportDeclaration) {
      const name = literal(node.moduleSpecifier);
      if (name !== undefined) found.push(name);
    } else if (node.kind === kind.ExternalModuleReference) {
      const name = literal(node.expression);
      if (name !== undefined) found.push(name);
    } else if (node.kind === kind.CallExpression) {
      const callee = node.expression as TsNode & { text?: string };
      const first = (node.arguments as unknown[] | undefined)?.[0];
      if ((callee.kind === kind.ImportKeyword || (callee.kind === kind.Identifier && callee.text === "require")) && literal(first) !== undefined) found.push(literal(first)!);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

/** Where TypeScript resolves `specifier` from `file`, with the nearest tsconfig.json's options and JavaScript allowed, or nothing. */
function resolveWith(ts: Ts, cache: Map<string, Record<string, unknown>>, specifier: string, file: string): string | undefined {
  const config = ts.findConfigFile(dirname(file), path => ts.sys.fileExists(path)) ?? "";
  let options = cache.get(config);
  if (options === undefined) {
    const read = config ? ts.readConfigFile(config, path => ts.sys.readFile(path)).config : undefined;
    options = { ...read === undefined ? {} : ts.parseJsonConfigFileContent(read, ts.sys, dirname(config)).options, allowJs: true };
    cache.set(config, options);
  }
  const found = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
  return found === undefined ? undefined : resolve(found);
}

const isTestFile = (file: string) => /\.test\.[cm]?[jt]sx?$/.test(file);

/** The Lake package a TypeScript file builds in, as the backend's commands find it (see `lake_package` in index.ts). */
export async function lakePackage(file: string, root: string): Promise<string | undefined> {
  const exists = (path: string) => readFile(path).then(() => true, () => false);
  const hasLakefile = async (dir: string) => await exists(join(dir, "lakefile.lean")) || await exists(join(dir, "lakefile.toml"));
  let dir = dirname(file);
  while (!await exists(join(dir, "package.json")) && dir !== root && dirname(dir) !== dir) dir = dirname(dir);
  if (!await exists(join(dir, "package.json"))) dir = root;
  if (await hasLakefile(dir)) return dir;
  const legacy = join(root, legacyRoot("lemmascript"));
  return await hasLakefile(legacy) ? legacy : undefined;
}

const leanParts = ["types", "def", "spec", "proof"] as const;

export type LemmascriptTrustOptions = {
  /** The TypeScript files to check, absolute. */
  files: readonly string[];
  /** The repository's root, which imports resolve inside and paths print relative to. */
  root: string;
  /** PddKitAudit.lean. */
  auditProgram: string;
  run?: Run;
  /** The TypeScript compiler API; by default the one the lsc on PATH carries (see `lscTypeScript`). */
  typescript?: Ts;
};

/** The trust account of `files`, as lines ending with the verdict, and whether it holds. */
export async function lemmascriptTrust(options: LemmascriptTrustOptions): Promise<{ text: string; ok: boolean }> {
  const run = options.run ?? spawnRun;
  const root = resolve(options.root);
  const files = [...new Set(options.files.map(file => resolve(file)))].sort();
  const show = (path: string) => relative(root, path).split(sep).join("/") || path;
  const lines: string[] = [];
  let problems = 0;
  const fail = (line: string) => { problems++; lines.push(line); };
  const env = { ...process.env, LSC_RUN_LOG: "false" };
  const extracted = new Map<string, Extracted>();
  const sources = new Map<string, SourceText>();
  const sites: Site[] = [];
  const typescript = options.typescript ?? lscTypeScript();
  const resolutions = new Map<string, Record<string, unknown>>();
  let missingTypeScript = false;
  const needTypeScript = (why: string) => {
    if (typescript === undefined && !missingTypeScript) { missingTypeScript = true; fail(`PROBLEM    TypeScript's compiler, which lsc carries, isn't on PATH, so ${why} can't be read`); }
    return typescript;
  };

  for (const file of files) {
    const text = await readFile(file, "utf8").catch(() => undefined);
    if (text === undefined) { fail(`PROBLEM    ${show(file)} can't be read`); continue; }
    sources.set(file, readSourceText(file, text, "typescript"));
    const result = await run(["lsc", "extract", file], root, env);
    const report = result.code === 0 ? readExtract(result.stdout) : `it exited ${result.code ?? "without starting"}: ${(result.stderr || result.stdout).trim().split("\n").slice(-3).join(" ")}`;
    if (typeof report === "string") { fail(`PROBLEM    lsc extract ${show(file)} failed, so nothing it assumes can be read: ${report}`); continue; }
    extracted.set(file, report);
  }

  /** The test files that hold a refuted SPOT, which nothing outside the tests may import. */
  const refutedFiles = new Set<string>();
  for (const file of files) {
    const source = sources.get(file);
    const report = extracted.get(file);
    if (source === undefined || report === undefined) continue;
    // //@ skip: never, but on a refuted SPOT. lsc reads a directive on any line of a comment, a block comment's too, so every line is read.
    for (const [index, raw] of source.lines.entries()) {
      if (!directive("skip").test(raw)) continue;
      const comment = { line: index + 1 };
      const at = codeAfter(source, comment.line + 1);
      const top = at === undefined ? undefined : blockTop(source, at);
      // A refuted SPOT is a whole top-level function: its declaration starts the line, below a block of comments that holds the skip and its pdd_refute.
      const name = at === undefined || top === undefined || comment.line < top || /^\s/.test(source.code[at - 1]!) ? undefined : declaredFunction(source.code[at - 1]!);
      const refuted = isTestFile(file) && name !== undefined && source.comments.some(other => other.line >= top! && other.line < at! && /^\/\/\s*pdd_refute:\s*\S/.test(other.text.trim()));
      if (!refuted) {
        fail(`SKIP       ${show(file)}:${comment.line}  //@ skip leaves ${name === undefined ? "a statement" : `${name}`} out of what lsc verifies, whatever comment it has: verify it instead (only a refuted SPOT, a whole function of a *.test.ts marked // pdd_refute: <name>, may carry it)`);
        continue;
      }
      lines.push(`refuted    ${name}  ${show(file)}:${at}  a refuted SPOT, left out of every proof; check by hand that it fails without its //@ skip`);
      refutedFiles.add(file);
    }
    // //@ verify: lsc then extracts only the functions that carry it, so the rest would pass unproved.
    if (source.lines.some(line => directive("verify").test(line))) {
      const copy = join(dirname(file), `${basename(file).replace(/\.[cm]?ts$/, "")}.pdd-kit-noverify-${process.pid}.ts`);
      try {
        await writeFile(copy, source.lines.map(line => line.replace(/^([ \t]*)\/\/@ verify\b/, "$1//  verify")).join("\n"));
        const all = await run(["lsc", "extract", copy], root, env);
        const every = all.code === 0 ? readExtract(all.stdout) : "it failed";
        if (typeof every === "string") fail(`PROBLEM    ${show(file)} has //@ verify, and lsc extract without it ${every}, so what it leaves out can't be read`);
        else for (const left of every.functions.filter(name => !report.functions.includes(name))) fail(`VERIFY     ${show(file)}: //@ verify leaves ${left} out of what lsc verifies: verify every function, or move it out of the file`);
      } finally {
        await rm(copy, { force: true });
      }
    }
    // Each extern lsc assumes: an //@ extern site with its TRUSTED comment, or a function a checked file proves.
    const placed = externSites(source);
    for (const extern of report.externs) {
      const at = placed.filter(site => site.name === extern.qualified).map(site => site.line);
      const contract = extern.requires.length || extern.ensures.length ? `whose contract is the axiom ${extern.flat}_spec` : "with no contract";
      if (at.length) { sites.push({ label: `//@ extern ${extern.qualified} (lsc's opaque ${extern.flat}, ${contract})`, source, anchors: at }); continue; }
      // Not an //@ extern: a function imported from another file, which the code calls. It is proved only when the file
      // it comes from is one this gate checks and lsc reads the function there; otherwise lsc assumes it, an opaque
      // function (deterministic and pure) and any contract an axiom, and the import carries its TRUSTED comment.
      const ts = needTypeScript(`the import ${extern.qualified} comes from`);
      if (ts === undefined) continue;
      const head = extern.qualified.split(".")[0]!;
      const binding = importBindings(ts, file, source.lines.join("\n")).find(entry => entry.local === head);
      const from = binding === undefined ? undefined : resolveWith(ts, resolutions, binding.specifier, file);
      const name = binding?.imported === "*" ? extern.qualified.split(".").slice(1).join(".") : binding?.imported;
      const proved = from !== undefined && files.includes(from) && name !== undefined && name !== "default" && (extracted.get(from)?.functions.includes(name) || extracted.get(from)?.externs.some(other => other.qualified === name));
      if (proved) lines.push(`proved     ${extern.qualified}  imported from ${show(from)}, which this gate checks too`);
      else sites.push({ label: `imported ${extern.qualified}, which no file this gate checks proves (lsc's opaque ${extern.flat}, assumed deterministic and pure, ${contract})`, ...binding === undefined ? {} : { source }, anchors: binding === undefined ? [] : [binding.line] });
    }
  }

  // A refuted SPOT is never code anything outside the tests uses: no other file may import its test file at all, as
  // TypeScript resolves the imports, re-exports, dynamic imports and requires of every tracked script.
  if (refutedFiles.size) {
    const ts = needTypeScript("which files import a refuted SPOT");
    if (ts !== undefined) {
      const git = programOnPath("git");
      const listed = git === undefined ? { code: null, stdout: "", stderr: "no git in an absolute folder of PATH" } : await run([git, "ls-files", "-z", "--", "*.ts", "*.tsx", "*.mts", "*.cts", "*.js", "*.jsx", "*.mjs", "*.cjs"], root);
      if (listed.code !== 0) fail(`PROBLEM    git ls-files failed, so which files import a refuted SPOT can't be read: ${listed.stderr.trim().slice(0, 200)}`);
      for (const importer of listed.stdout.split("\0").filter(Boolean).map(path => resolve(root, path)).filter(path => !isTestFile(path) && !path.split(sep).includes("node_modules"))) {
        const text = await readFile(importer, "utf8").catch(() => undefined);
        if (text === undefined) continue;
        for (const specifier of new Set(moduleSpecifiers(ts, importer, text))) {
          const target = resolveWith(ts, resolutions, specifier, importer);
          if (target !== undefined && refutedFiles.has(target)) fail(`SKIP       ${show(importer)} imports ${show(target)}, which holds a refuted SPOT: a refuted SPOT is never code anything outside the tests uses`);
        }
      }
    }
  }

  const trust = matchTrusted(sites, [...sources.values()], () => true, root);
  lines.push(...trust.lines);
  problems += trust.problems;

  // Lean's own account of each file's built modules, one file at a time: a SPOT file's types declare the opaque
  // functions its code file defines, so the two can't load into one environment.
  for (const file of files) {
    const report = extracted.get(file);
    if (report === undefined) continue;
    const pkg = await lakePackage(file, root);
    if (pkg === undefined) { fail(`PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so Lean's audit can't read its proof`); continue; }
    const base = file.replace(/\.[cm]?ts$/, "");
    const modules: string[] = [];
    for (const part of leanParts) if (await readFile(`${base}.${part}.lean`).then(() => true, () => false)) modules.push(`«${basename(base)}.${part}»`);
    const lean = await pinnedLeanEnvironment(pkg, env);
    if ("problem" in lean) { fail(`PROBLEM    Lean's audit of ${show(file)} didn't run: ${lean.problem}`); continue; }
    const audit = await run([lean.lake, "env", lean.lean, "--run", options.auditProgram, ...modules], pkg, lean.env);
    const parsed = parseLeanAudit(audit.stdout, modules);
    if (audit.code !== 0) fail(`PROBLEM    Lean's audit of ${show(file)} exited ${audit.code ?? "without starting"}: ${(audit.stderr || "").trim().split("\n").slice(-3).join(" ")}`);
    for (const problem of parsed.problems) fail(`PROBLEM    Lean's audit of ${show(file)}: ${problem}`);
    const byName = new Map(parsed.constants.map(constant => [constant.name, constant]));
    /** The axioms lsc writes for the externs it assumes, as `<module>\0<name>`. */
    const generated = new Set(report.externs.filter(extern => extern.requires.length || extern.ensures.length).map(extern => `«${basename(base)}.types»\0${extern.flat}_spec`));
    for (const name of report.functions) {
      const theorem = byName.get(`${name}.spec`);
      const triple = byName.get(`${name}.spec_triple`);
      if (theorem?.kind === "theorem" && triple?.kind === "def" && parsed.states.get(theorem.name) === triple.name) lines.push(`proved     ${name}  ${show(file)}  ${theorem.module} proves ${name}.spec, the generated ${name}.spec_triple`);
      else fail(`NO PROOF   ${name}  ${show(file)}  no theorem ${name}.spec states the generated ${name}.spec_triple: write prove_correct ${name} in its .proof.lean`);
    }
    const names = new Set([...generated].map(entry => entry.split("\0")[1]!));
    const allowed = (axiom: string) => standardAxioms.includes(axiom) || names.has(axiom);
    for (const constant of parsed.constants) {
      const why = escapes(constant, allowed, generated);
      if (why.length) fail(`LEAN       ${constant.module} ${constant.kind} ${constant.user_name}: ${why.join("; ")}`);
    }
  }
  lines.push(verdict(problems));
  return { text: lines.join("\n"), ok: problems === 0 };
}

/** What makes one audited constant fail the gate, whatever comment the source has. */
function escapes(constant: AuditedConstant, allowed: (axiom: string) => boolean, generated: ReadonlySet<string>): string[] {
  const why: string[] = [];
  if (constant.axioms.includes("sorryAx")) why.push("it depends on sorryAx, a proof left open");
  const native = constant.axioms.filter(axiom => nativeAxioms.includes(axiom) || axiom.includes("native_decide"));
  if (native.length) why.push(`native_decide trusts the compiler: ${native.join(", ")}`);
  const other = constant.axioms.filter(axiom => axiom !== "sorryAx" && !native.includes(axiom) && !allowed(axiom));
  if (other.length) why.push(`it depends on an axiom lsc didn't write for an extern: ${other.join(", ")}`);
  if (constant.kind === "axiom" && !generated.has(`${constant.module}\0${constant.name}`)) why.push("an axiom lsc didn't write for an extern");
  if (constant.extern) why.push("@[extern]: compiled code runs foreign code in its place");
  if (constant.implemented_by !== null) why.push(`@[implemented_by ${constant.implemented_by}]`);
  return why;
}
