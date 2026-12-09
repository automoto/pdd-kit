import { readFile } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";

import { runProcess, tail } from "../../workflows/lib/processes.ts";
import { describeAxioms } from "../lean-kit/axioms.ts";
import { leanMarkers } from "../lean-kit/markers.ts";
import { legacyRoot } from "../layout.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendGate, BackendTool } from "../types.ts";
import { trustGateTool, trustTool } from "../trust-kit/tools.ts";
import { closureProblems } from "./closures.ts";
import { defaultProblems } from "./defaults.ts";
import { driftOf, generateLean, lscExtract, lscPin, runLsc } from "./lsc.ts";
import { tsMarkers } from "./markers.ts";

const read = (path: string) => readFile(path, "utf8").catch(() => undefined);

const hasLakefile = async (dir: string) => await read(join(dir, "lakefile.lean")) !== undefined || await read(join(dir, "lakefile.toml")) !== undefined;

/**
 * The Lake package `file`'s modules build in, as the backend's commands find it: the root of its TypeScript package, the
 * nearest folder at or above it with a package.json (`root` when there is none), when its lakefile sits there; else the
 * earlier layout's verified/lemmascript under `root` when that one has a lakefile.
 */
async function lakePackage(file: string, root: string): Promise<string | undefined> {
  const top = resolve(root);
  let dir = dirname(resolve(file));
  while (await read(join(dir, "package.json")) === undefined && dir !== top && dirname(dir) !== dir) dir = dirname(dir);
  if (await read(join(dir, "package.json")) === undefined) dir = top;
  if (await hasLakefile(dir)) return dir;
  const legacy = join(top, legacyRoot("lemmascript"));
  return await hasLakefile(legacy) ? legacy : undefined;
}

const reportHelp: ToolHelp = {
  summary: "Runs lsc on a TypeScript file and reports specs, warnings, drift, and soundness checks.",
  usage: "pdd-kit tool lemmascript report [--axioms] <file.ts>",
  details: [
    "Prints lsc extract functions and clauses, lsc warnings, non-literal default parameters, claimcheck gaps, generated-file drift against committed Lean, //@ trust markers, mutable closure captures, module-scope state, hand-written Lean markers, and which functions have prove_correct.",
  ],
  arguments: [
    { term: "<file.ts>", description: "The TypeScript source file to inspect." },
  ],
  options: [
    { term: "--axioms", description: "If set, also runs Lean's axiom audit on the built modules beside the file." },
  ],
  exitCodes: [
    { term: "0", description: "Ran lsc checks and printed the report." },
    { term: "1", description: "lsc isn't installed, or running lsc or reading the project failed." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool lemmascript report src/clamp.ts --axioms",
  expectedOutput: "lsc <version>\nLean (version ...)\nlsc extract reads 1 function(s) into its model:\n  src/clamp.ts:4 clamp(x: number, lo: number, hi: number): number ...\nThe generated files are what the project holds.\nclaimcheck --claims-only reports no gap.\nclamp: has a prove_correct",
};

const report: BackendTool = {
  describe: reportHelp.summary,
  help: reportHelp,
  async run(args, signal) {
    const cwd = process.cwd();
    const names = args.filter(argument => !argument.startsWith("--"));
    if (names.length !== 1) throw new UsageError("Name one TypeScript file: pdd-kit tool lemmascript report [--axioms] <file.ts>");
    const file = resolve(cwd, names[0]!);
    const shown = names[0]!;
    const lines: string[] = [];
    const version = await runLsc(["version"], cwd, signal, 60_000);
    if (!version.ok && version.why.includes("could not start")) throw new Error(`lsc isn't installed or isn't on PATH (${version.why}). Run pdd-setup, which installs LemmaScript's lsc at its pin.`);
    lines.push(version.ok ? `lsc ${version.stdout.trim()}${version.stdout.trim() === lscPin.version ? "" : `, not the pinned ${lscPin.version}: a different translator is a different claim`}` : `PROBLEM lsc isn't available: ${version.why}`);
    const lake = await runProcess(["lake", "--version"], { cwd, timeoutMs: 60_000, signal });
    lines.push(lake.exit_code === 0 ? lake.stdout.trim().split("\n")[0]! : "PROBLEM lake isn't available: lsc check would print \"Running lake build...\" and exit 1 with no message");

    const extracted = await lscExtract(file, cwd, signal);
    if ("problem" in extracted) lines.push(`PROBLEM ${extracted.problem}`);
    else {
      lines.push(`lsc extract reads ${extracted.report.functions.length} function(s) into its model:`);
      for (const entry of extracted.report.functions) lines.push(`  ${shown}:${entry.line} ${entry.name}(${entry.params.map(param => `${param.name}: ${param.tsType}`).join(", ")}): ${entry.returnType}  requires ${JSON.stringify(entry.requires)}  ensures ${JSON.stringify(entry.ensures)}`);
      if (extracted.report.externs.length) lines.push(`externs (bodies not verified): ${extracted.report.externs.map(entry => entry.qualified).join(", ")}`);
      for (const problem of defaultProblems(extracted.report)) lines.push(`DEFAULT ${shown}:${problem.line}: ${problem.detail}`);
      for (const warning of extracted.warnings) lines.push(`WARNING from lsc extract: ${warning}`);
    }
    const generated = await generateLean(file, cwd, signal);
    lines.push(generated.refused !== undefined ? `lsc gen --backend=lean REFUSES it: ${generated.refused}` : `lsc gen --backend=lean wrote ${[...generated.files.keys()].map(path => basename(path)).join(", ") || "nothing"}`);
    for (const warning of new Set(generated.warnings)) lines.push(`WARNING from lsc gen: ${warning}`);
    const drift = driftOf(generated);
    lines.push(drift.length ? `DIFFERS from the committed files: ${drift.join(", ")} (a generated file was edited, or the source changed since it was generated)` : "The generated files are what the project holds.");
    const claims = await runLsc(["claimcheck", file, "--claims-only"], cwd, signal);
    if (claims.ok) {
      try {
        const gaps = (JSON.parse(claims.stdout) as { gaps?: { specId: string; reason: string }[] }).gaps ?? [];
        lines.push(gaps.length ? `claimcheck gaps: a //@ contract with no formal clause behind it:\n${gaps.map(gap => `  ${gap.specId}: ${gap.reason}`).join("\n")}` : "claimcheck --claims-only reports no gap.");
      } catch { lines.push(`claimcheck --claims-only printed no JSON: ${tail(claims.stdout, 300)}`); }
      for (const warning of claims.warnings) lines.push(`WARNING from lsc claimcheck: ${warning}`);
    } else lines.push(`PROBLEM ${claims.command} failed: ${claims.why}`);

    const source = await read(file);
    if (source === undefined) lines.push(`PROBLEM ${shown} can't be read`);
    else for (const marker of tsMarkers(source)) lines.push(`TS ${shown}:${marker.line}: ${marker.marker}: ${marker.text}`);
    for (const problem of await closureProblems(file, signal, { root: cwd })) lines.push(problem.kind === "unreadable" ? `CLOSURE ${shown}: ${problem.detail}` : `${problem.kind === "closure" ? "CLOSURE" : "MODULE STATE"} ${shown}:${problem.line}: ${problem.detail}`);

    const base = join(dirname(file), basename(file, extname(file)));
    const proof = await read(`${base}.proof.lean`);
    for (const part of ["spec", "proof"]) {
      const text = part === "proof" ? proof : await read(`${base}.${part}.lean`);
      if (text === undefined) lines.push(`${basename(base)}.${part}.lean: not there`);
      else for (const marker of leanMarkers(text)) lines.push(`Lean ${basename(base)}.${part}.lean:${marker.line}: ${marker.marker}: ${marker.text}`);
    }
    if (!("problem" in extracted)) {
      for (const entry of extracted.report.functions) lines.push(proof !== undefined && hasProveCorrect(proof, entry.name) ? `${entry.name}: has a prove_correct` : `NO PROOF ${entry.name}: ${basename(base)}.proof.lean has no prove_correct ${entry.name}`);
    }
    if (args.includes("--axioms")) {
      const lake_ = await lakePackage(file, cwd);
      const stem = basename(base);
      const present = (await Promise.all(["types", "def", "spec", "proof"].map(async part => await read(`${base}.${part}.lean`) === undefined ? undefined : `«${stem}.${part}»`))).filter((module): module is string => module !== undefined);
      lines.push(...lake_ === undefined ? [`No Lake package for ${shown}: no lakefile beside its package.json, so no axiom audit.`]
        : !present.length ? [`No Lean modules beside ${shown}, so no axiom audit.`]
        : await describeAxioms(lake_, present, signal));
    }
    return lines.join("\n");
  },
};

const trustHelp: ToolHelp = {
  summary: "Runs the LemmaScript trust gate over TypeScript files and their built Lean proofs.",
  usage: "pdd-kit tool lemmascript trust [--audit <PddKitAudit.lean>] [--root <dir>] <file.ts>…",
  details: [
    "Checks that every function lsc extracts has a proved `<f>.spec` theorem in Lean's kernel audit, rejects unapproved `//@ skip`/`//@ verify`, `sorryAx`, `native_decide`, `@[extern]`, `@[implemented_by]`, and non-standard axioms, requires `// TRUSTED: <why>` directly above every extern or opaque import (with no stray TRUSTED comments), and blocks non-test imports of refuted SPOT files. Prints `trust account: justified` only when every check passes.",
  ],
  arguments: [
    { term: "<file.ts>…", description: "One or more verified TypeScript files to audit." },
  ],
  options: [
    { term: "--audit <file>", description: "Path to PddKitAudit.lean run under Lake. Default: the bundled PddKitAudit.lean." },
    { term: "--root <dir>", description: "Repository root used to resolve relative paths. Default: Git top level, else the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Trust gate passed (`trust account: justified`)." },
    { term: "1", description: "One or more trust checks failed." },
    { term: "2", description: "An argument or option was missing or invalid." },
  ],
  example: "pdd-kit tool lemmascript trust src/clamp.ts",
  expectedOutput: "assumptions: 0\ntrust account: justified",
};

const trust = trustTool("lemmascript", trustHelp);

/** Optional commands for the LemmaScript backend: each prints what it finds, never a verdict, except trust and trust-gate, the prove command's gate and the writer of CI's. */

/** Every character a regular expression gives a meaning to, escaped, so `name` matches only itself. */
const literal = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether `proof` holds a `prove_correct` of exactly the function `name`, not of one whose name merely matches it as a pattern or starts with it. */
export const hasProveCorrect = (proof: string, name: string) => new RegExp(`prove_correct\\s+${literal(name)}(?![\\w$])`).test(proof);

export const lemmascriptTools = { report, trust, "trust-gate": trustGateTool("lemmascript") } satisfies Record<string, BackendTool | BackendGate>;
