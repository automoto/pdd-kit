import { backendSetupKnowledge, checkCommand, checkStep, proveCommand, shellLine, sourcesOf } from "./knowledge.ts";
import { registry } from "./registry.ts";
import { planCall, toolStep } from "./dispatch-rules.ts";
import { formatEntries, formatToolHelp, readOptions, UsageError, type ToolHelp } from "./tool-help.ts";
import type { BackendGate, BackendTool, ProofBackend } from "./types.ts";
import { whichBackend, whichHelp, whichSummary } from "./which-backend.ts";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { checkPlan, planCheckMessage, questionsMessage } from "../plans/plan-check.ts";
import { planVerdict } from "../plans/plan-verdict-rules.ts";
import { repositoryRoot } from "../plans/plan-tests.ts";
import { environmentShells, formatSessionEnvironment, sessionEnvironment, type EnvironmentShell } from "../session.ts";

type Io = { out(text: string): void; err(text: string): void };

const knowledgeSummary = "Prints skills, pinned tools, setup commands, layout, CI steps, and optional tools for a backend.";

const envHelp: ToolHelp = {
  summary: "Prints the shell lines that put the pinned Verus, the pinned lsc and pdd-kit on an agent's PATH.",
  usage: "pdd-kit tool env [--shell sh|powershell]",
  details: [
    "Agents without a PDD Kit extension run it when a session starts. It puts the pinned Verus first on PATH when it is installed in pdd-kit's tools folder or ~/.local/verus (its bundle holds verus, cargo-verus and Z3), names its Z3 in VERUS_Z3_PATH unless that is set, then PDD Kit's lsc launcher, which runs the pinned lsc in pdd-kit's tools folder, and names that lsc's folder in PDD_KIT_LSC_HOME, and puts the pdd-kit command on PATH. It only looks: it installs and downloads nothing (pdd-setup installs Verus and lsc), and it never puts a folder of the current project on PATH. lsc goes on PATH only when all of these hold: PDD_KIT_TOOLS_HOME, if set, is a full path (on Windows, with its drive or share); the install is the pinned lemmascript; no link is in the tools folder's path from the tools folder down, or inside the current folder or its Git checkout; and the tools folder is outside both, or, where that folder is the home folder or holds it, its checkout tracks no file in the tools folder. Otherwise it prints why on stderr and leaves lsc off PATH. The launcher runs no lsc when the tools folder has changed since.",
    "It always exits 0, so a session hook that runs it never fails: a problem prints a note on stderr and nothing on stdout. On Windows, use --shell powershell.",
  ],
  options: [
    { term: "--shell {sh|powershell}", description: "The shell the lines are for: sh (also bash and zsh: export lines) or powershell ($env: assignments). Default: sh." },
  ],
  exitCodes: [
    { term: "0", description: "Always, also when a problem is noted on stderr." },
  ],
  example: "pdd-kit tool env >> \"$CLAUDE_ENV_FILE\"",
  expectedOutput: `export PATH='/home/ada/.local/verus/verus-x86-linux':'/opt/pdd-kit/packages/core/bin':"$PATH"\nexport VERUS_Z3_PATH='/home/ada/.local/verus/verus-x86-linux/z3'`,
};

const planCheckHelp: ToolHelp = {
  summary: "Checks that each plan matches create-plan-artifact's shape, Glossary entries, and unit tests.",
  usage: "pdd-kit tool plan check [--repo <dir>] <plan.md>…",
  details: [
    "Verifies the top-level structure: # Summary with two bullets, numbered # Entrypoints (each with a one-sentence Description, ### Formal Spec, ### Formal Model, and ### Invariants with a captioned diagram opening every closed fold), and a folded # Glossary naming every called spec function and the Trusted Computing Base.",
    "Checks inline promise comments against invariant titles, commit-pinned code links, and Gherkin scenarios against unit tests in the repository. A draft, invariant, or group reading \"Not written yet\" passes the check. Older plan layouts are flagged for conversion. For full rules, see pdd-kit's docs/readable-plan.md.",
  ],
  arguments: [
    { term: "<plan.md>…", description: "One or more Markdown plan files to check." },
  ],
  options: [
    { term: "--repo <dir>", description: "Repository root where unit test files live. Default: the Git repository containing the plan file." },
  ],
  exitCodes: [
    { term: "0", description: "Every plan passed." },
    { term: "1", description: "A plan failed, a tool source or test file couldn't be read, or the check couldn't run." },
    { term: "2", description: "An argument, subcommand, or option wasn't recognized." },
  ],
  example: "pdd-kit tool plan check --repo . .pdd-kit/plans/refunds/plan.md",
  expectedOutput: ".pdd-kit/plans/refunds/plan.md: it has create-plan-artifact's shape: ...",
};

const knowledgeHelp = (backendId: string): ToolHelp => ({
  summary: knowledgeSummary,
  usage: `pdd-kit tool ${backendId} knowledge [<source file>]`,
  details: [
    "Prints everything pdd-setup and pdd-ship read from the backend's definition: languages, skills, pinned tools, ready check and install commands, runner commands, project layout, CI steps, and optional tools.",
  ],
  arguments: [
    { term: "<source file>", description: "Optional. Source file path substituted into runner commands. Default: <source file>." },
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Printed the backend's setup knowledge." },
    { term: "1", description: "The runner commands for the source file couldn't be named, such as Verus's for a file outside the project." },
    { term: "2", description: "The backend name wasn't recognized." },
  ],
  example: `pdd-kit tool ${backendId} knowledge src/unit`,
  expectedOutput: `<backend id="${backendId}" title="...">\nLanguages: ...\nSkills to load: ...\n</backend>`,
});

const resolveToolHelp = (backendId: string, name: string, tool: BackendTool | BackendGate): ToolHelp => {
  if (tool.help !== undefined) return typeof tool.help === "function" ? tool.help(backendId) : tool.help;
  return {
    summary: tool.describe,
    usage: `pdd-kit tool ${backendId} ${name} [args…]`,
    options: [],
    exitCodes: [
      { term: "0", description: "The tool ran." },
      { term: "1", description: "The tool couldn't run." },
      { term: "2", description: "An argument or option wasn't recognized." },
    ],
    example: `pdd-kit tool ${backendId} ${name}`,
    expectedOutput: "(prints tool output)",
  };
};

/** What `pdd-kit tool` prints with no arguments or with --help: each backend's optional tools and what each one prints. */
export function toolUsage(backends: readonly ProofBackend[] = registry, singleBackend = false): string {
  if (singleBackend && backends.length === 1) {
    const backend = backends[0]!;
    const entries = [
      ...Object.entries(backend.tools).map(([name, tool]) => ({ term: name, description: tool.describe })),
      { term: "knowledge [<source file>]", description: knowledgeSummary },
    ];
    const first = Object.keys(backend.tools)[0] ?? "knowledge";
    const firstSummary = backend.tools[first]?.describe ?? knowledgeSummary;
    const sections = [
      `Lists the diagnostic and gate tools for the ${backend.id} proof backend.`,
      ["Usage:", `  pdd-kit tool ${backend.id} <tool> [args…]`].join("\n"),
      ["Tools:", ...formatEntries(entries)].join("\n"),
      ["Options:", ...formatEntries([{ term: "-h, --help", description: "Prints this help text and exits. Pass --help after any tool for its options and example." }])].join("\n"),
      ["Exit codes:", ...formatEntries([
        { term: "0", description: "The tool ran (or the gate passed)." },
        { term: "1", description: "The tool couldn't run, or a gate failed." },
        { term: "2", description: "An argument or tool name wasn't recognized." },
        { term: "3", description: "The spec-quality gate has only equivalence claims waiting for review." },
      ])].join("\n"),
      ["Example:", `  pdd-kit tool ${backend.id} ${first} --help`].join("\n"),
      ["Expected output:", `  ${firstSummary}`, "", "  Usage:", `    pdd-kit tool ${backend.id} ${first} ...`].join("\n"),
    ];
    return `${sections.join("\n\n")}\n`;
  }

  const commandEntries = [
    { term: "backend <file>…", description: whichSummary },
    { term: "plan check <plan.md>…", description: planCheckHelp.summary },
    { term: "env [--shell sh|powershell]", description: envHelp.summary },
  ];

  const backendLines: string[] = [];
  for (const backend of backends) {
    const tools = Object.entries(backend.tools);
    const entries = [
      ...tools.map(([name, tool]) => ({ term: name, description: tool.describe })),
      { term: "knowledge [<source file>]", description: knowledgeSummary },
    ];
    backendLines.push(`  ${backend.id}${tools.length ? "" : "  (no tools)"}`);
    backendLines.push(...formatEntries(entries, "    "));
  }

  const sections = [
    "Runs proof-backend diagnostics, backend routing, plan checks, and an agent shell's environment.",
    ["Usage:", "  pdd-kit tool <command> [args…]", "  pdd-kit tool <backend> <tool> [args…]"].join("\n"),
    ["Commands:", ...formatEntries(commandEntries)].join("\n"),
    ["Backends:", ...backendLines].join("\n"),
    ["Options:", ...formatEntries([{ term: "-h, --help", description: "Prints this help text and exits. Pass --help after any command, backend, or tool for full options and an example." }])].join("\n"),
    ["Exit codes:", ...formatEntries([
      { term: "0", description: "The command ran (or the gate passed)." },
      { term: "1", description: "The command couldn't run, or a gate (plan check, trust, trust-gate, spec-quality) failed." },
      { term: "2", description: "An argument, backend, or tool name wasn't recognized." },
      { term: "3", description: "The spec-quality gate has only equivalence claims waiting for review." },
    ])].join("\n"),
    ["Example:", "  pdd-kit tool backend src/parser.rs::parse"].join("\n"),
    ["Expected output:", "  parse (src/parser.rs, rust): verus, in place", "  verus is the default backend for rust."].join("\n"),
  ];
  return `${sections.join("\n\n")}\n`;
}

const asksForHelp = (arg: string | undefined) => arg === "-h" || arg === "--help";

/**
 * `pdd-kit tool <backend> <tool> [args…]`: runs one tool and prints what it says. Exits 0 when the tool ran, 1 when it
 * couldn't, and 2 for a call it doesn't understand; a gate exits with its own code. `--help` or `-h` anywhere prints
 * usage instead of running anything. What it printed is for the reader to judge.
 */
export async function runTool(backendId: string | undefined, name: string | undefined, args: readonly string[], io: Io, signal = new AbortController().signal, backends: readonly ProofBackend[] = registry): Promise<number> {
  const backend = backends.find(entry => entry.id === backendId);
  const step = toolStep(
    backendId !== undefined,
    backendId ?? "",
    name !== undefined,
    name ?? "",
    [...args],
    backends.map(entry => entry.id),
    backend === undefined ? [] : Object.keys(backend.tools),
  );
  switch (step) {
    case "env":
      return await printEnvironment(name === undefined ? args : [name, ...args], io);
    case "plan-help":
      io.out(`${planCheckUsage}\n`);
      return 0;
    case "plan-unknown":
      io.err(`pdd-kit tool plan has no command "${name}": its one command is check.\n${planCheckHint}\n`);
      return 2;
    case "plan-check":
      return await checkPlans(args, io, signal);
    case "which-help":
      io.out(`${formatToolHelp(whichHelp)}\n`);
      return 0;
    case "which": {
      const result = await whichBackend(name === undefined ? [...args] : [name, ...args], signal, backends);
      if (result.out !== undefined) io.out(`${result.out}\n`);
      if (result.err !== undefined) io.err(`${result.err}\n`);
      return result.exitCode;
    }
    case "overview":
      io.out(toolUsage(backends));
      return 0;
    case "no-option":
      io.err(`pdd-kit tool has no option ${backendId}. Run pdd-kit tool --help for its commands and backends.\n`);
      return 2;
    case "unknown-backend":
      io.err(`pdd-kit tool has no backend or command "${backendId}". Its backends are ${backends.map(entry => entry.id).join(", ")}, and its commands are backend, plan check and env. Run pdd-kit tool --help for what each does.\n`);
      return 2;
    case "backend-tools":
      io.out(toolUsage([backend!], true));
      return 0;
    case "knowledge-help":
      io.out(`${formatToolHelp(knowledgeHelp(backend!.id))}\n`);
      return 0;
    case "knowledge":
      return knowledgeOf(backend!, args, io);
    case "unknown-tool": {
      const tools = [...Object.keys(backend!.tools), "knowledge"].join(", ");
      io.err(`${backend!.id} has no tool "${name}". Its tools are ${tools}. Run pdd-kit tool ${backend!.id} --help for what each does.\n`);
      return 2;
    }
    case "tool-help":
      io.out(`${formatToolHelp(resolveToolHelp(backend!.id, name!, backend!.tools[name!]!))}\n`);
      return 0;
    case "tool":
      return await runBackendTool(backend!, name!, args, io, signal);
  }
}

/** `pdd-kit tool <backend> knowledge [<source file>]`: the backend's setup knowledge, for the source file if one is named. */
function knowledgeOf(backend: ProofBackend, args: readonly string[], io: Io): number {
  const read = readOptions(`pdd-kit tool ${backend.id} knowledge`, args, knowledgeHelp(backend.id));
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  let knowledge: string;
  try {
    knowledge = backendSetupKnowledge(backend, read.args[0]);
  } catch (error) {
    io.err(`${backend.id} knowledge couldn't run: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  io.out(`${knowledge}\n`);
  return 0;
}

/** `pdd-kit tool <backend> <tool> [args…]`: one tool the backend has, run with its options read, and what it says. */
async function runBackendTool(backend: ProofBackend, name: string, args: readonly string[], io: Io, signal: AbortSignal): Promise<number> {
  const tool = backend.tools[name]!;
  const help = resolveToolHelp(backend.id, name, tool);
  const command = `pdd-kit tool ${backend.id} ${name}`;
  const read = readOptions(command, args, help, "forwardsOptions" in tool && tool.forwardsOptions === true);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  try {
    const result = await tool.run(read.args, signal, {
      command: (name, files, project, spots) => {
        const command = (name === "prove" ? proveCommand : checkCommand)(backend, files, project, spots);
        const step = name === "check" ? checkStep(backend, files, project, spots) : undefined;
        return { line: shellLine(command), ...command.cwd === undefined ? {} : { cwd: command.cwd }, ...step === undefined ? {} : { step } };
      },
      together: backend.commands.checksTogether === true,
      ...backend.commands.sources === undefined ? {} : { sources: async (files, project, signal) => (await sourcesOf(backend, files, project, signal))! },
    });
    io.out(`${typeof result === "string" ? result : result.text}\n`);
    return typeof result === "string" ? 0 : result.exitCode;
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`${error.message}\nRun ${command} --help for its options and an example.\n`);
      return 2;
    }
    io.err(`${backend.id} ${name} couldn't run: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

/**
 * `pdd-kit tool env [--shell sh|powershell]`: the session environment, as lines the shell runs.
 * It always resolves 0: a session hook that runs it must never fail, so a problem is a note on stderr, and stdout gets
 * either every line or none.
 */
async function printEnvironment(args: readonly string[], io: Io): Promise<number> {
  if (args.some(asksForHelp)) {
    io.out(`${formatToolHelp(envHelp)}\n`);
    return 0;
  }
  const read = readOptions("pdd-kit tool env", args, envHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 0;
  }
  const at = read.args.indexOf("--shell");
  const shell = at < 0 ? "sh" : read.args[at + 1]!;
  const extra = read.args.filter((_, index) => at < 0 || (index !== at && index !== at + 1));
  if (!(environmentShells as readonly string[]).includes(shell) || extra.length) {
    io.err(extra.length
      ? `pdd-kit tool env takes no arguments, but was given "${extra.join(" ")}". Run pdd-kit tool env --help for its options.\n`
      : `pdd-kit tool env has no shell "${shell}": its shells are ${environmentShells.join(" and ")}. Run pdd-kit tool env --help for its options.\n`);
    return 0;
  }
  try {
    const environment = await sessionEnvironment({ cwd: process.cwd() });
    io.out(formatSessionEnvironment(environment, shell as EnvironmentShell));
    for (const note of environment.notes ?? []) io.err(`${note}\n`);
  } catch (error) {
    io.err(`pdd-kit tool env couldn't read this session's environment, so it printed none: ${error instanceof Error ? error.message : String(error)}\n`);
  }
  return 0;
}

const planCheckUsage = formatToolHelp(planCheckHelp);
const planCheckHint = "Run pdd-kit tool plan check --help for its options and an example.";

/** What a plan that passes the check was checked for. */
const checked = [
  "it has create-plan-artifact's shape: a Summary in its two bullets naming each entrypoint with its Description,",
  "each entrypoint numbered with its Description, Formal Spec, Formal Model and Invariants, each invariant a closed",
  "fold titled with its sentence and opening with its diagram,",
  "each test its own disclosure, each",
  "formal spec opening with its entrypoint's whole contract and annotated with the plan's own invariants, tests",
  "tagged with their evidence and their own names, every test of its unit among them, links to code at a commit, no",
  "code but the formal spec or model, and a",
  "folded Glossary with an entry for every spec function it defines that a Verus, LemmaScript, PAL C or pulse-csharp",
  "contract it shows calls",
].join(" ");

/**
 * `pdd-kit tool plan check [--repo <dir>] <plan.md>…`: create-plan-artifact's shape, a Glossary entry for every name
 * it shows, and every test of its unit as a scenario, read in the repository `--repo` names or the plan's file is in.
 */
async function checkPlans(args: readonly string[], io: Io, signal: AbortSignal): Promise<number> {
  const read = readOptions("pdd-kit tool plan check", args, planCheckHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const call = planCall(read.args);
  if (!call.ok) {
    io.err(`Name the plans to check: pdd-kit tool plan check [--repo <dir>] <plan.md>…\n${planCheckHint}\n`);
    return 2;
  }
  const repo = call.hasRepo ? call.repo : undefined;
  let failed = false;
  for (const file of call.files) {
    try {
      const tests = { repo: repo === undefined ? await repositoryRoot(dirname(resolve(file)), signal) : resolve(repo), planDir: dirname(resolve(file)) };
      const check = await checkPlan(await readFile(file, "utf8"), signal, { tests });
      // Contracts or tests it couldn't read leave the plan unchecked, never passed.
      const verdict = planVerdict(check.misses.length, check.shape.length, check.unread.length, check.untested === undefined);
      if (verdict !== "passes") {
        failed = true;
        io.out(`${file}\n${planCheckMessage(check)}\n`);
      } else io.out(`${file}: ${checked}\n${check.questions?.length ? `${questionsMessage(check.questions)}\n` : ""}`);
    } catch (error) {
      failed = true;
      const reason = error instanceof Error ? error.message : String(error);
      io.err(`pdd-kit tool plan check couldn't check ${file}: ${reason}\n`);
    }
  }
  return failed ? 1 : 0;
}
