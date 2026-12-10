import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { processFailure, runProcess, shellQuote, tail } from "../../workflows/lib/processes.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendTool } from "../types.ts";
import { tlcConfig, tlcModelProblems, type TlcModel } from "./config.ts";
import { describeTlcOutcome, parseTlcOutput } from "./output.ts";
import { invocation, programAt } from "../../program-launch.ts";
import { apalachePin, ensureApalache, ensureTlaTools } from "./pins.ts";
import { runTlc } from "./tlc.ts";

const optionValue = (args: readonly string[], name: string) => {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
};

const tlcHelp: ToolHelp = {
  summary: "Runs the pinned TLC model checker on a TLA+ specification and summarizes the outcome.",
  usage: "pdd-kit tool tla tlc [--config <file.cfg>] <Spec.tla> [TLC options…]",
  details: [
    "Installs the pinned tla2tools.jar if missing, runs TLC, and classifies the run as PASS (every reachable state checked with no violation), COUNTEREXAMPLE (with numbered trace steps), UNCHECKED (incomplete exploration, simulation, depth bound, timeout, liveness under SYMMETRY, or empty config), or ERROR, followed by TLC's output.",
  ],
  arguments: [
    { term: "<Spec.tla>", description: "The TLA+ specification file to check." },
    { term: "[TLC options…]", description: "Optional additional flags passed directly to tlc2.TLC." },
  ],
  options: [
    { term: "--config <file.cfg>", description: "The TLC configuration file. Default: <Spec>.cfg beside <Spec.tla>." },
  ],
  exitCodes: [
    { term: "0", description: "Ran TLC and printed the outcome." },
    { term: "1", description: "Installing tla2tools.jar or starting Java failed unexpectedly." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool tla tlc models/tla/Handshake/MCHandshake.tla",
  expectedOutput: [
    "PASS: TLC explored all 42 distinct reachable states (85 generated, depth 6) and found",
    "no violation. This holds for the configuration's constants and constraints only.",
    "",
    "$ java -cp .../tla2tools.jar tlc2.TLC -config MCHandshake.cfg MCHandshake.tla",
    "exit 0",
  ].join("\n"),
};

const tlc: BackendTool = {
  describe: tlcHelp.summary,
  help: tlcHelp,
  forwardsOptions: true,
  async run(args, signal) {
    const config = optionValue(args, "--config");
    const rest = args.filter((argument, index) => argument !== "--config" && args[index - 1] !== "--config");
    const spec = rest.find(argument => argument.endsWith(".tla"));
    if (spec === undefined) throw new UsageError("Name the spec: pdd-kit tool tla tlc <Spec.tla> [--config <file.cfg>] [TLC options…]");
    const options = rest.filter(argument => argument !== spec);
    const jar = await ensureTlaTools(signal);
    const path = resolve(spec);
    const configPath = resolve(config ?? path.replace(/\.tla$/, ".cfg"));
    const configText = await readFile(configPath, "utf8").catch(() => undefined);
    const run = await runTlc(path, { cwd: dirname(path), signal, jar, ...config === undefined ? {} : { config: configPath }, args: options });
    const outcome = parseTlcOutput(run.output, { exitCode: run.exitCode, timedOut: run.timedOut, options, ...configText === undefined ? {} : { config: configText } });
    return [describeTlcOutcome(outcome), "", `$ ${run.command}`, `exit ${run.exitCode ?? "by signal"}`, tail(run.output, 20_000)].join("\n");
  },
};

const cfgHelp: ToolHelp = {
  summary: "Generates a validated TLC .cfg configuration file from a JSON model description.",
  usage: "pdd-kit tool tla cfg [--out <file.cfg>] <model.json>",
  details: [
    "Reads a JSON object naming specification (or init and next), constants, invariants, properties, constraints, actionConstraints, symmetry, view, checkDeadlock, and fairness. Refuses inline formula expressions, temporal properties without stated fairness, liveness under symmetry, or configurations that check nothing.",
  ],
  arguments: [
    { term: "<model.json>", description: "Path to the JSON model file describing the TLC configuration." },
  ],
  options: [
    { term: "--out <file.cfg>", description: "Output path for the generated .cfg file. Default: prints the configuration to stdout." },
  ],
  exitCodes: [
    { term: "0", description: "Generated the configuration." },
    { term: "1", description: "<model.json> couldn't be read, isn't JSON, or describes a check TLC can't run as written, or writing --out failed." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: [
    "pdd-kit tool tla cfg models/tla/Handshake/model.json \\",
    "  --out models/tla/Handshake/MCHandshake.cfg",
  ].join("\n"),
  expectedOutput: "Wrote models/tla/Handshake/MCHandshake.cfg:\nSPECIFICATION Spec\nINVARIANT TypeOK\nCHECK_DEADLOCK TRUE",
};

const cfg: BackendTool = {
  describe: cfgHelp.summary,
  help: cfgHelp,
  writesProject: true,
  async run(args) {
    const out = optionValue(args, "--out");
    const file = args.find((argument, index) => !argument.startsWith("--") && args[index - 1] !== "--out");
    if (file === undefined) throw new UsageError("Name the model: pdd-kit tool tla cfg <model.json> [--out <file.cfg>]");
    const json = await readFile(resolve(file), "utf8").catch((error: Error) => {
      throw new Error(`${file} can't be read: ${error.message}`);
    });
    let model: TlcModel;
    try {
      model = JSON.parse(json) as TlcModel;
    } catch (error) {
      throw new Error(`${file} isn't a JSON model: ${(error as Error).message}`);
    }
    const problems = tlcModelProblems(model);
    if (problems.length) throw new Error(["the model can't be checked as written:", ...problems.map(problem => `  - ${problem}`)].join("\n"));
    const text = tlcConfig(model);
    if (out === undefined) return text;
    await writeFile(resolve(out), text);
    return `Wrote ${out}:\n${text}`;
  },
};

const apalacheHelp: ToolHelp = {
  summary: "Runs the pinned Apalache symbolic model checker with the supplied arguments.",
  usage: "pdd-kit tool tla apalache <apalache-mc arguments…>",
  details: [
    `Installs the pinned checksum-verified Apalache release on first use (requires Java ${apalachePin.javaRelease} or later) and passes all arguments to apalache-mc. A bounded check covers only runs up to --length unless you verify an inductive invariant (--init=IndInv --inv=IndInv --length=1 and --inv=IndInv --length=0).`,
  ],
  arguments: [
    { term: "<apalache-mc arguments…>", description: "Subcommand and flags passed directly to apalache-mc (for example, check --inv=Safe --length=10 Spec.tla)." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Ran apalache-mc and printed its output." },
    { term: "1", description: "Installing or starting apalache-mc failed." },
    { term: "2", description: "An argument or option was missing, or wasn't recognized." },
  ],
  example: "pdd-kit tool tla apalache check --inv=Safe --length=10 models/tla/Handshake/MCHandshake.tla",
  expectedOutput: "$ apalache-mc check --inv=Safe --length=10 models/tla/Handshake/MCHandshake.tla\nexit 0\nThe outcome is: NoError",
};

const apalache: BackendTool = {
  describe: apalacheHelp.summary,
  help: apalacheHelp,
  forwardsOptions: true,
  async run(args, signal) {
    if (!args.length) throw new UsageError("Give apalache-mc its arguments: pdd-kit tool tla apalache check --inv=<Invariant> --length=<n> <Spec.tla>");
    const binary = await ensureApalache(signal);
    // On Windows apalache-mc.bat runs through cmd.exe, which refuses a word it could read as more than one.
    try {
      invocation(programAt(binary), args);
    } catch (error) {
      throw new UsageError(error instanceof Error ? error.message : String(error));
    }
    const run = await runProcess([binary, ...args], { cwd: process.cwd(), signal });
    if (run.error) throw new Error(`apalache-mc could not start: ${run.error}`);
    const failure = processFailure(run);
    return [`$ ${[join(dirname(binary), "apalache-mc"), ...args].map(shellQuote).join(" ")}`, failure === undefined ? "exit 0" : failure, tail(`${run.stdout}\n${run.stderr}`, 20_000)].join("\n");
  },
};

/** Optional commands for the TLA+ backend: each prints what it finds, never a verdict. */
export const tlaTools = { tlc, cfg, apalache } satisfies Record<string, BackendTool>;
