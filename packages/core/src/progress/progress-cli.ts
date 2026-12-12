import { progressHookHelp, progressStatusLineHelp, runAgentProgress } from "./agent-cli.ts";
import { evidenceRefusal } from "./evidence.ts";
import { applyClaim, changeProgress, claimRefusal, declarePlans, isSlug, progressRoot, readProgress, RecordBusy, RecordUnreadable, type ProgressRecord, type StepClaim, type StepTarget } from "./progress-record.ts";
import { isStep } from "./progress-rules.ts";
import { focusPlan, progressChecklist, progressLine, progressPercent, progressWaitingOn, terminalStyle, type BackendTitles } from "./render.ts";
import { formatToolHelp, readOptions, type ToolHelp } from "../backends/tool-help.ts";

type Io = { out(text: string): void; err(text: string): void };

const projectOption = { term: "--project <dir>", description: "The project whose progress it is. Default: the top of the git repository the current folder is in, else the current folder." };

const exitCodes = (recorded: string) => [
  { term: "0", description: recorded },
  { term: "1", description: "The step was refused, its evidence doesn't hold, or the record couldn't be read or written; stderr says why." },
  { term: "2", description: "An argument or option wasn't recognized." },
];

export const progressRecordHelp: ToolHelp = {
  summary: "Records a step of the verification run, refusing one the project's own files contradict.",
  usage: [
    "pdd-kit tool progress record <plan> <step> [--try <n>] [--backend <backend>] [--note <text>]",
    "pdd-kit tool progress record --setup <backend> <step>",
    "pdd-kit tool progress record --quick <step> [--note <text>]",
  ],
  details: [
    "The skills run it at each step; people read progress with pdd-kit tool progress show. It writes .pdd-kit/state/progress.json, which ignores itself in git, under a lock, and prints the new status line.",
    "A plan's steps: plan.intent, plan.backend, plan.spec, plan.check, plan.review, plan.write, plan.intent-review, plan.ready, approved, prove.implement, prove.attack, prove.repair, proved, blocked, failed, ship.build, ship.ci, ship.done. A backend's setup: setup.install, setup.connect, setup.ready. Inline work: quick.checking, quick.done.",
    "Some steps need evidence. plan.ready: the plan passes pdd-kit tool plan check and decisions.md starts with Status: ready to prove. approved: the plan is at plan.ready. proved: each of the plan's backends passed pdd-kit tool BACKEND trust (tlc for tla) on the files as they are now. ship.done: each backend's trust gate is current. setup.ready: pdd-kit tool BACKEND ready passed.",
  ],
  arguments: [
    { term: "<plan>", description: "The plan's slug: its folder under .pdd-kit/plans." },
    { term: "<step>", description: "The step the run reached." },
  ],
  options: [
    { term: "--setup <backend>", description: "Records a step of that backend's setup instead of a plan's." },
    { term: "--quick", description: "Records a step of inline work, which has no plan." },
    { term: "--try <n>", description: "The try a counting step is on: plan.review (at most 5) and prove.attack (at most 10)." },
    { term: "--backend <backend>", description: "The backend the plan chose. Needed by plan.backend." },
    { term: "--note <text>", description: "Why the run is blocked or failed (needed by blocked and failed), or what inline work checks." },
    projectOption,
  ],
  exitCodes: exitCodes("Recorded; stdout is the new status line."),
  example: "pdd-kit tool progress record refunds plan.check",
  expectedOutput: "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Checking the contracts · Next: reviewers check them",
};

export const progressPlansHelp: ToolHelp = {
  summary: "Records the plans a request needs, in the order they will be planned.",
  usage: "pdd-kit tool progress plans <plan>…",
  details: ["Plans it already has keep their place; new ones go after them, in the order given. The status line then says which plan of how many is moving."],
  arguments: [{ term: "<plan>…", description: "Each plan's slug: its folder under .pdd-kit/plans." }],
  options: [projectOption],
  exitCodes: exitCodes("Recorded; stdout is the status line."),
  example: "pdd-kit tool progress plans refunds ledger payouts",
  expectedOutput: "⊢ PDD refunds (1 of 3) ░░░░░░░░░░░░ 0% · Not started",
};

const formats = ["line", "checklist", "json"] as const;
type Format = (typeof formats)[number];

export const progressShowHelp: ToolHelp = {
  summary: "Prints where the project's verification stands, as a status line, a checklist or JSON.",
  usage: "pdd-kit tool progress show [--format line|checklist|json] [--width <n>]",
  details: [
    "It only reads: it never changes the record. A project with no record prints PDD · No verification in progress.",
    "The record is what pdd-kit noted on this machine as the skills ran, not a proof: the checklist ends by saying so. CI's trust gate decides what's proven.",
    "In a terminal, each status is coloured as well as marked and named; set NO_COLOR to turn colour off. A dumb terminal (TERM=dumb) or one whose locale isn't UTF-8 gets ASCII marks: [x] done, [>] now, [ ] to do, [!] stopped. Output that isn't a terminal is plain text.",
  ],
  options: [
    { term: "--format {line|checklist|json}", description: "line: one status line. checklist: what is happening now and next, then the plan's steps grouped under Set up, Plan, Prove and Ship, each step with its status in words and each stage with how many of its steps are done. json: both, the plan's percentage, who the run waits on, and the record. Default: line." },
    { term: "--width <n>", description: "Fits the output to n columns: the line drops what comes next, then its bar, before it cuts words, and the checklist shortens its steps. Default: the terminal's width, or no limit when the output isn't a terminal." },
    projectOption,
  ],
  exitCodes: [
    { term: "0", description: "Printed the progress." },
    { term: "1", description: "The record couldn't be read; stderr says why." },
    { term: "2", description: "An argument or option wasn't recognized." },
  ],
  example: "pdd-kit tool progress show --format checklist",
  expectedOutput: "refunds · 19% done\nNow:  Writing the contracts\nNext: Check them\n\n✓ Set up                                     done\n  ✓ Verus                                    done\n● Plan                                       1 of 5 done\n  ✓ What it should do, and how to check it   done\n  ● Contracts written and checked            now\n  ○ Reviewers agree with the contracts       to do\n…",
};

export const progressSummary = "Records and shows where the project's verification stands.";

const progressHelp: ToolHelp = {
  summary: progressSummary,
  usage: "pdd-kit tool progress {record|plans|show|status-line|hook} [args…]",
  details: [
    "record: the skills record each step, and a step the project's files contradict is refused.",
    "plans: the plans a request needs, in order. show: the status line, checklist or JSON for people and agent integrations.",
    "status-line: what an agent's statusLine setting runs (Claude Code, Copilot CLI, Droid). hook: what a plugin's after-tool hook runs (Gemini CLI, Copilot CLI).",
  ],
  options: [],
  exitCodes: exitCodes("The command ran."),
  example: "pdd-kit tool progress show",
  expectedOutput: "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing the contracts · Next: check them",
};

const asksForHelp = (arg: string | undefined) => arg === "-h" || arg === "--help";

/** The words of `args` with each `--name value` pair taken out into `options`. */
function split(args: readonly string[], flags: ReadonlySet<string>): { words: string[]; options: Map<string, string | true> } {
  const words: string[] = [];
  const options = new Map<string, string | true>();
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!;
    if (!arg.startsWith("--")) words.push(arg);
    else if (flags.has(arg)) options.set(arg, true);
    else options.set(arg, args[++index]!);
  }
  return { words, options };
}

const text = (options: Map<string, string | true>, name: string) => {
  const value = options.get(name);
  return typeof value === "string" ? value : undefined;
};

async function rootOf(options: Map<string, string | true>): Promise<string> {
  return await progressRoot(text(options, "--project") ?? process.cwd());
}

const failure = (io: Io, error: unknown) => {
  if (error instanceof RecordUnreadable || error instanceof RecordBusy) io.err(`${error.message}\n`);
  else io.err(`pdd-kit tool progress couldn't run: ${error instanceof Error ? error.message : String(error)}\n`);
  return 1;
};

async function record(args: readonly string[], io: Io, titles: BackendTitles, backends: ReadonlySet<string>, signal: AbortSignal): Promise<number> {
  const command = "pdd-kit tool progress record";
  const read = readOptions(command, args, progressRecordHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words, options } = split(read.args, new Set(["--quick"]));
  const setup = text(options, "--setup");
  const quick = options.has("--quick");
  const usage = (problem: string) => {
    io.err(`${problem}\nRun ${command} --help for its steps and an example.\n`);
    return 2;
  };
  if (setup !== undefined && quick) return usage("--setup and --quick each name what the step is about: give one of them.");
  const expected = setup !== undefined || quick ? 1 : 2;
  if (words.length !== expected) return usage(expected === 1 ? `Name one step: ${command} ${quick ? "--quick" : `--setup ${setup}`} <step>` : `Name the plan and its step: ${command} <plan> <step>`);
  const step = words.at(-1)!;
  if (!isStep(step)) return usage(`pdd-kit has no step "${step}".`);
  const backend = text(options, "--backend");
  for (const named of [setup, backend]) {
    if (named !== undefined && !backends.has(named)) return usage(`pdd-kit has no backend "${named}": its backends are ${[...backends].join(", ")}.`);
  }
  const tryText = text(options, "--try");
  const count = tryText === undefined ? undefined : Number(tryText);
  if (tryText !== undefined && (!/^\d+$/.test(tryText) || !Number.isSafeInteger(count))) return usage(`--try takes a whole number, not "${tryText}".`);
  const target: StepTarget = setup !== undefined ? { kind: "setup", backend: setup } : quick ? { kind: "quick" } : { kind: "plan", slug: words[0]! };
  const note = text(options, "--note");
  const claim: StepClaim = { target, step, ...count === undefined ? {} : { try: count }, ...backend === undefined ? {} : { backend }, ...note === undefined ? {} : { note } };
  try {
    const root = await rootOf(options);
    const result = await changeProgress(root, async current => {
      const refused = claimRefusal(current, claim) ?? await evidenceRefusal(root, current, claim, signal);
      return refused === undefined ? applyClaim(current, claim, new Date().toISOString()) : { refused };
    });
    if ("refused" in result) {
      io.err(`${step} wasn't recorded: ${result.refused}.\n`);
      return 1;
    }
    io.out(`${progressLine(result, titles)}\n`);
    return 0;
  } catch (error) {
    return failure(io, error);
  }
}

async function plans(args: readonly string[], io: Io, titles: BackendTitles): Promise<number> {
  const command = "pdd-kit tool progress plans";
  const read = readOptions(command, args, progressPlansHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words, options } = split(read.args, new Set());
  const bad = words.find(word => !isSlug(word));
  if (words.length === 0 || bad !== undefined) {
    io.err(`${bad === undefined ? "Name the plans, in order" : `"${bad}" isn't a plan's slug: lowercase letters, digits and dashes`}: ${command} <plan>…\nRun ${command} --help for an example.\n`);
    return 2;
  }
  try {
    const result = await changeProgress(await rootOf(options), async current => declarePlans(current, words));
    io.out(`${progressLine(result as ProgressRecord, titles)}\n`);
    return 0;
  } catch (error) {
    return failure(io, error);
  }
}

async function show(args: readonly string[], io: Io, titles: BackendTitles): Promise<number> {
  const command = "pdd-kit tool progress show";
  const read = readOptions(command, args, progressShowHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words, options } = split(read.args, new Set());
  const format = text(options, "--format") ?? "line";
  const widthText = text(options, "--width");
  const width = widthText === undefined ? undefined : Number(widthText);
  if (words.length > 0 || !(formats as readonly string[]).includes(format) || (widthText !== undefined && !(/^\d+$/.test(widthText) && width! > 0))) {
    io.err(`${command} takes --format line, checklist or json, and --width a whole number above 0.\nRun ${command} --help for an example.\n`);
    return 2;
  }
  try {
    const progress = await readProgress(await rootOf(options));
    const tty = process.stdout.isTTY === true;
    const style = terminalStyle(process.env, tty);
    const columns = width ?? (tty ? process.stdout.columns || undefined : undefined);
    const shown: Record<Format, () => string> = {
      line: () => progressLine(progress, titles, columns, style),
      checklist: () => progressChecklist(progress, titles, { width: columns, style, footnote: true }).join("\n"),
      json: () => JSON.stringify({ line: progressLine(progress, titles, width), checklist: progressChecklist(progress, titles), percent: focusPlan(progress) === undefined ? null : progressPercent(focusPlan(progress)!.step), waitingOn: progressWaitingOn(progress), record: progress }, null, 2),
    };
    const printed = shown[format as Format]();
    if (printed !== "") io.out(`${printed}\n`);
    return 0;
  } catch (error) {
    return failure(io, error);
  }
}

const helps: Record<string, ToolHelp> = { record: progressRecordHelp, plans: progressPlansHelp, show: progressShowHelp, "status-line": progressStatusLineHelp, hook: progressHookHelp };

/**
 * `pdd-kit tool progress <command> [args…]`: records or shows the project's verification progress. `stdin` is what an
 * agent's status line or hook writes to.
 */
export async function runProgress(name: string | undefined, args: readonly string[], io: Io, titles: BackendTitles, signal: AbortSignal, stdin: NodeJS.ReadableStream & { isTTY?: boolean } = process.stdin): Promise<number> {
  if (name === undefined || asksForHelp(name)) {
    io.out(`${formatToolHelp(progressHelp)}\n`);
    return 0;
  }
  // Only the commands' own entries: a name like constructor or toString, which every object has, is no command.
  const help = Object.hasOwn(helps, name) ? helps[name] : undefined;
  if (help === undefined) {
    io.err(`pdd-kit tool progress has no command "${name}": its commands are record, plans, show, status-line and hook.\nRun pdd-kit tool progress --help for what each does.\n`);
    return 2;
  }
  if (args.some(asksForHelp)) {
    io.out(`${formatToolHelp(help)}\n`);
    return 0;
  }
  if (name === "record") return await record(args, io, titles, new Set(Object.keys(titles)), signal);
  if (name === "plans") return await plans(args, io, titles);
  if (name === "status-line" || name === "hook") return await runAgentProgress(name, args, io, stdin, signal);
  return await show(args, io, titles);
}
