import { readFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { Type } from "typebox";
import { Check } from "typebox/value";

import { unitSubjectOf, unitSubjects } from "./registry-rules.ts";
import { asUnit, resolveBackend } from "./resolve.ts";
import type { ToolHelp } from "./tool-help.ts";
import type { BackendSettings, ProofBackend, Resolution } from "./types.ts";
import { printedPath } from "../workflows/lib/printed-path.ts";

/** Where a project's backend setting lives. Absent means no setting. */
export const backendSettingsFile = ".pdd-kit/backends.json";

const backendSettingsSchema = Type.Object({
  languages: Type.Optional(Type.Record(Type.String({ minLength: 1 }), Type.String({ minLength: 1 }))),
  units: Type.Optional(Type.Record(Type.String({ minLength: 1 }), Type.String({ minLength: 1 }))),
}, { additionalProperties: false });

/** The project's backend setting, or none when the file isn't there. A file that isn't valid throws, so no unit is resolved from a setting nobody can read. */
async function readBackendSettings(root: string): Promise<BackendSettings> {
  const path = join(root, backendSettingsFile);
  const text = await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (text === undefined) return {};
  let settings: unknown;
  try {
    settings = JSON.parse(text);
  } catch (error) {
    throw new Error(`${printedPath(path)} is not valid JSON: ${(error as Error).message}`);
  }
  if (!Check(backendSettingsSchema, settings)) throw new Error(`${printedPath(path)} must be an object with optional "languages" and "units" maps from a language or a unit to a backend id.`);
  return settings as BackendSettings;
}

export const whichUsage = `Usage: pdd-kit tool backend [--name <Unit>] [--language <language>] [--subject {${unitSubjects.join("|")}}] [--backend <id>] [--root <project>] <file>[::<symbol>] [<file>…]`;

export const whichSummary = "Selects the proof backend for a unit's files and explains why.";

export const whichHelp: ToolHelp = {
  summary: whichSummary,
  usage: "pdd-kit tool backend [options] <file>[::<symbol>] [<file>…]",
  details: [
    "Routes a unit in precedence order: an explicit --backend choice, then the project's .pdd-kit/backends.json, then the unit's subject and language. Asks each candidate's pinned tool about existing files (installing the tool at its pin first when missing) and prints each refusal and fallback. A unit no backend takes stays a trusted boundary with tests.",
  ],
  arguments: [
    { term: "<file>[::<symbol>]", description: "One or more source files in the unit, which need not exist yet: a plan routes the files a unit will create. Append ::<symbol> on the first file to name the entrypoint." },
  ],
  options: [
    { term: "--name <unit>", description: "The unit name. Default: <symbol>, or the first file's basename without extension." },
    { term: "--language <language>", description: "The source language or file extension. Default: the first file's extension." },
    { term: `--subject {${unitSubjects.join("|")}}`, description: "The unit's subject for model routing (protocol goes directly to TLA+; state-machine goes to TLA+ when no backend verifies its language in place)." },
    { term: "--backend <id>", description: "An explicit backend ID to validate without fallback." },
    { term: "--root <dir>", description: "The project root holding .pdd-kit/backends.json. Default: the current directory." },
  ],
  exitCodes: [
    { term: "0", description: "Resolved the backend (or reported that the unit stays a trusted boundary with tests)." },
    { term: "1", description: "The chosen --backend refused the unit, .pdd-kit/backends.json couldn't be read, or a pinned tool couldn't be installed." },
    { term: "2", description: "An argument or option wasn't recognized." },
  ],
  example: "pdd-kit tool backend src/parser.rs::parse",
  expectedOutput: "parse (src/parser.rs, rust): verus, in place\nverus is the default backend for rust.",
};

const relationWords: Record<string, string> = { "in-place": "in place", model: "on a model of the code", extraction: "by extraction" };

const answer = (resolution: Resolution, source: string, language: string) => {
  if (language === "lean" && resolution.backend === null && resolution.refusedBy === undefined) {
    return `${resolution.unit} (${source}, lean): use Lean directly with Lake.\nFor a new project, run pdd-kit tool lean install. Build the proof targets with lake --wfail build. No PDD Kit backend ran or checked this file.`;
  }
  const what = resolution.backend === null
    ? "no backend verifies it; it stays a trusted boundary with tests"
    : `${resolution.backend}, ${relationWords[resolution.relation] ?? resolution.relation}`;
  return `${resolution.unit} (${source}, ${language}): ${what}\n${resolution.why}`;
};

const options = ["--name", "--language", "--subject", "--backend", "--root"] as const;
type Option = (typeof options)[number];

/** The options and files of a call, or why it can't be read. */
function parse(args: readonly string[]): { values: Partial<Record<Option, string>>; files: string[] } | string {
  const values: Partial<Record<Option, string>> = {};
  const files: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    if (!arg.startsWith("--")) {
      files.push(arg);
      continue;
    }
    if (!(options as readonly string[]).includes(arg)) return `pdd-kit tool backend has no option ${arg}.`;
    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) return `${arg} needs a value.`;
    values[arg as Option] = value;
    index++;
  }
  if (!files.length) return "Name at least one file of the unit.";
  if (values["--subject"] !== undefined && unitSubjectOf(values["--subject"]) === undefined) return `--subject is one of ${unitSubjects.join(", ")}, not ${values["--subject"]}.`;
  return { values, files };
}

/** `pdd-kit tool backend …`: which backend takes the unit these files make, and why, as the routing rules and each backend's own pinned tool decide it. */
export async function whichBackend(args: readonly string[], signal: AbortSignal, backends: readonly ProofBackend[]): Promise<{ out?: string; err?: string; exitCode: number }> {
  const parsed = parse(args);
  if (typeof parsed === "string") return { err: `${parsed}\n${whichUsage}\nRun pdd-kit tool backend --help for its options and an example.`, exitCode: 2 };
  const { values, files } = parsed;
  const [path = "", symbol] = files[0]!.split("::");
  const unit = asUnit({
    name: values["--name"] ?? symbol ?? basename(path, extname(path)),
    language: values["--language"] ?? extname(path),
    source: files[0]!,
    files: files.map(file => file.split("::")[0]!),
    ...values["--subject"] === undefined ? {} : { subject: values["--subject"] },
  });
  const root = resolve(values["--root"] ?? process.cwd());
  try {
    const resolution = await resolveBackend(unit, await readBackendSettings(root), values["--backend"], signal, backends, root);
    return { out: answer(resolution, unit.source.split("::")[0]!, unit.language), exitCode: 0 };
  } catch (error) {
    // A refused choice (BackendResolutionStop), a tool that can't be installed (ToolInstallStop) or unreadable settings.
    if (signal.aborted || !(error instanceof Error)) throw error;
    return { err: `backend couldn't answer: ${error.message}`, exitCode: 1 };
  }
}
