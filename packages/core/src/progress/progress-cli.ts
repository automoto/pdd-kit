import { createHash } from "node:crypto";
import { progressHookHelp, progressStatusLineHelp, runAgentProgress } from "./agent-cli.ts";
import { chatLink, chatPlaceHere, parseChatReference, placeTime } from "./chat-place.ts";
import { coreReaders, findChatPlace, readerContext } from "./chat-find.ts";
import { previewFound, previewSpans, previewOf, type Preview } from "./chat-preview.ts";
import { stepFiles } from "./step-files.ts";
import { planDecisions } from "./decisions.ts";
import { changeProgress, declarePlans, isPlanKey, progressRoot, readProgress, RecordBusy, RecordUnreadable, type ProgressRecord, type StepClaim, type StepTarget } from "./progress-record.ts";
import { withClaim } from "./record-steps.ts";
import { isStep } from "./progress-rules.ts";
import { focusPlan, layoutRows, progressChecklist, progressChecklistRows, progressLine, progressPercent, progressWaitingOn, terminalStyle, type BackendTitles, type ChecklistRow, type Openable } from "./render.ts";
import { watchPanel, watchRefusal, type WatchInput, type WatchOutput } from "./watch.ts";
import { mermaidGraph, printedGraphWidth, progressGraph } from "./graph.ts";
import { drawings, type Drawing } from "./graph-view.ts";
import { currentSelection } from "./watch-rules.ts";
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
    "Passing checks can record plan.check (plan check), ship.done (BACKEND trust-gate --check) and setup.ready (BACKEND ready). Use progress show before recording a step yourself.",
    "BACKEND trust (tlc for tla) saves evidence without marking the proof complete. Record prove.attack --try N for each review round. Record proved yourself only when both independent reviewers pass the same round. After a repair, start another round.",
    "Some steps need evidence. plan.ready: the plan passes pdd-kit tool plan check and starts with Status: ready to prove. approved: the plan is at plan.ready. proved: the current step is prove.attack and each backend has passing results covering the plan's current files. ship.done: each backend's trust gate is current. setup.ready: pdd-kit tool BACKEND ready passed.",
  ],
  arguments: [
    { term: "<plan>", description: "The operation's case-sensitive path under plans/ without .md, such as billing/refund." },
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
  exitCodes: exitCodes("Recorded; stdout is the new status line, then the step's chat mark."),
  example: "pdd-kit tool progress record billing/refund plan.check",
  expectedOutput: "⊢ PDD billing/refund ▓▓░░░░░░░░░░ 19% · Checking the contracts · Next: reviewers check them\nChat mark: pk3c91e07a",
};

export const progressRefHelp: ToolHelp = {
  summary: "Prints a link to this moment in the chat, for a skill to put beside the person's answer under ## Decisions in the plan.",
  usage: "pdd-kit tool progress ref",
  details: [
    "Run it right after the person answers a question. The link names the agent's session from the shell's environment, the time, and a new marker. Every agent keeps a command's output as printed, so pdd-kit tool progress open finds the exact message later by that marker.",
    "It reads and writes no file.",
  ],
  options: [],
  exitCodes: [{ term: "0", description: "Printed the link." }, { term: "2", description: "An argument or option wasn't recognized." }],
  example: "pdd-kit tool progress ref",
  expectedOutput: "[chat, 12 Dec 01:34 UTC](pdd-chat:pk3c91e07a?at=2026-12-12T01%3A34%3A07.000Z&copilot=e682d050-9f1e-4a0c-8f43-1b7a8f3c2d11)",
};

export const progressPlansHelp: ToolHelp = {
  summary: "Records the plans a request needs, in the order they will be planned.",
  usage: "pdd-kit tool progress plans <plan>…",
  details: ["Plans it already has keep their place; new ones go after them, in the order given. The status line then says which plan of how many is moving."],
  arguments: [{ term: "<plan>…", description: "Each operation's case-sensitive path under plans/ without .md." }],
  options: [projectOption],
  exitCodes: exitCodes("Recorded; stdout is the status line."),
  example: "pdd-kit tool progress plans billing/refund billing/charge",
  expectedOutput: "⊢ PDD billing/refund (1 of 2) ░░░░░░░░░░░░ 0% · Not started",
};

const formats = ["line", "checklist", "graph", "mermaid", "json"] as const;
type Format = (typeof formats)[number];

export const progressShowHelp: ToolHelp = {
  summary: "Prints where the project's verification stands: a status line, checklist, graph, Mermaid or JSON.",
  usage: [
    "pdd-kit tool progress show [--format line|checklist|mermaid|json] [--links] [--width <n>]",
    "pdd-kit tool progress show --format graph [--drawing metro|flow|compact] [--width <n>]",
  ],
  details: [
    "It only reads: it never changes the record. A project with no record prints PDD · No verification in progress.",
    "The record is what pdd-kit noted on this machine as the skills ran, not a proof: the checklist ends by saying so. CI's trust gate decides what's proven.",
    "In a terminal, each status is coloured as well as marked and named; set NO_COLOR to turn colour off. A dumb terminal (TERM=dumb) or one whose locale isn't UTF-8 gets ASCII marks: [x] done, [>] now, [ ] to do, [!] stopped. Output that isn't a terminal is plain text.",
  ],
  options: [
    { term: "--format {line|checklist|graph|mermaid|json}", description: "line: one status line. checklist: what is happening now and next, then the plan's steps grouped under Set up, Plan, Prove and Ship, each step with its status in words and each stage with how many of its steps are done. graph: the same, with the plan drawn as a map of its steps, the path it took and each move back (/pdd-graph). mermaid: the plan as a Mermaid flow chart, for a pull request or a plan; PDD Kit never writes it into a file. json: both, the plan's percentage, who the run waits on, and the record; with --links, also opens: each row that opens, with its number for pdd-kit tool progress open, its kind (step or decision), its label, its digest for --expect and whether it links to the chat. Default: line." },
    { term: "--drawing {metro|flow|compact}", description: "With --format graph: the metro map, a line of stations; the flow chart, a column of steps and questions; or the compact line, one mark for each step in a few rows, for a small terminal. Default: metro." },
    { term: "--links", description: "With --format checklist (or json, as opens): also lists the plan's answered questions, and ends each recorded step and each answer with chat, when it links to its place in the chat, or time only, and a number for pdd-kit tool progress open." },
    { term: "--width <n>", description: "Fits the output to n columns: the line drops what comes next, then its bar, before it cuts words, the checklist shortens its steps, and the graph wraps. Default: the terminal's width; when the output isn't a terminal, no limit, except 80 columns for the graph." },
    projectOption,
  ],
  exitCodes: [
    { term: "0", description: "Printed the progress." },
    { term: "1", description: "The record couldn't be read; stderr says why." },
    { term: "2", description: "An argument or option wasn't recognized." },
  ],
  example: "pdd-kit tool progress show --format checklist",
  expectedOutput: "refunds · 19% done\nNow:  Writing and checking the contracts\nNext: Reviewers check them\n\n✓ Set up                                     done\n  ✓ Verus                                    done\n● Plan                                       1 of 5 done\n  ✓ What it should do, and how to check it   done\n  ● Contracts written and checked            now\n  ○ Reviewers agree with the contracts       to do\n…",
};

export const progressOpenHelp: ToolHelp = {
  summary: "Prints what a step or an answered question shows of its chat: the question and answer, or the steps, then the messages around it.",
  usage: "pdd-kit tool progress open <number|pdd-chat:…> [--expect <digest>] [--width <n>]",
  details: [
    "The number is the one pdd-kit tool progress show --format checklist --links prints after chat or time only. A pdd-chat: link is one a skill wrote under ## Decisions in a plan.",
    "It reads the agent's chat on this machine through the agent's public way to read it, and never changes it. When the chat can't be read, it says why, and how to reopen the session in its agent.",
    "In Codex, the output of a command you run with ! also goes to the model.",
  ],
  arguments: [{ term: "<number|pdd-chat:…>", description: "What to open: a number from show --links, or a link." }],
  options: [
    { term: "--expect <digest>", description: "Use the digest from show --format json --links to reject a numbered row that has changed." },
    { term: "--width <n>", description: "Wraps the output at n columns. Default: the terminal's width, or 80." },
    projectOption,
  ],
  exitCodes: [
    { term: "0", description: "Printed the preview, with the chat or why it can't be shown." },
    { term: "1", description: "There is no such number, or the record couldn't be read; stderr says why." },
    { term: "2", description: "An argument or option wasn't recognized." },
  ],
  example: "pdd-kit tool progress open 3",
  expectedOutput: "Reviewers agree with the contracts\nReviewers checked the contracts, try 1 · 11 Dec 21:01 UTC\n\nIn Claude Code, session 3d72b1c0\nAgent · 21:01\n  Both reviewers agree.\n…",
};

export const progressWatchHelp: ToolHelp = {
  summary: "Shows the panel /pdd-status opens, full-screen in this terminal, and keeps it up to date while the run goes on.",
  usage: "pdd-kit tool progress watch [--view checklist|graph] [--drawing metro|flow|compact]",
  details: [
    "Run it in a split pane or a second tab beside any agent, in the project's folder. It shows what is happening now and next, each stage with its steps, and the plan's answered questions, and draws again within a second of each recorded step. A project with no record shows that no verification is in progress, and fills in when a run starts.",
    "g switches between the checklist and the graph, keeping the same step chosen, and Tab shows the next plan when the request has several. Up and Down (or j and k) choose a step or an answer, and Enter opens what it shows of its chat; on a +N earlier row, Enter shows or folds the older moves back. In the preview, Up, Down, Page Up and Page Down scroll, and Esc or q goes back. At the list, Esc or q closes it, and Ctrl-C closes it from anywhere.",
    "It only reads: it never changes the record. It draws on the terminal's alternate screen and puts the terminal back as it was when it ends. Each status is coloured as well as marked and named; set NO_COLOR to turn colour off. A dumb terminal (TERM=dumb) or one whose locale isn't UTF-8 gets ASCII marks and box lines.",
    "It needs a terminal for its input and output. Elsewhere, run pdd-kit tool progress show --format checklist.",
  ],
  options: [
    { term: "--view {checklist|graph}", description: "The view it opens on: the checklist (/pdd-status) or the graph (/pdd-graph). Default: checklist." },
    { term: "--drawing {metro|flow|compact}", description: "The graph's drawing: the metro map or the flow chart, which the panel swaps for the compact line while the terminal is too small for it, or the compact line at every size. Default: metro." },
    projectOption,
  ],
  exitCodes: [
    { term: "0", description: "The panel was closed." },
    { term: "1", description: "The panel couldn't be drawn, or the terminal went away; stderr says why when it can." },
    { term: "2", description: "Its input or output isn't a terminal, or an argument or option wasn't recognized." },
  ],
  example: "pdd-kit tool progress watch",
  expectedOutput: "╭─ PDD Kit · refunds · 31% ───────────────────────────────────────────╮\n│ Now:  Reviewers are checking the contracts (try 1 of 5)             │\n│ Next: Write the plan                                                │\n…\n│ ▸ ● Reviewers agree with the contracts       now, try 1 of 5 · chat │\n…\n╰─ ↑↓ choose · Enter open · Esc close ────────────────────────────────╯",
};

export const progressSummary = "Records and shows where the project's verification stands.";

const progressHelp: ToolHelp = {
  summary: progressSummary,
  usage: "pdd-kit tool progress {record|ref|plans|show|watch|open|status-line|hook} [args…]",
  details: [
    "record: the skills record each step, and a step the project's files contradict is refused. Each step keeps a link to where it happened in the chat.",
    "ref: a link to this moment in the chat, which a skill writes beside the person's answer. open: what a step or a link shows of its chat.",
    "plans: the plans a request needs, in order. show: the status line, checklist or JSON for people and agent integrations. watch: the /pdd-status panel, full-screen in a terminal beside any agent.",
    "status-line: what an agent's statusLine setting runs (Claude Code, Copilot CLI, Droid). hook: what a plugin's after-tool hook runs (Gemini CLI, Copilot CLI).",
  ],
  options: [],
  exitCodes: exitCodes("The command ran."),
  example: "pdd-kit tool progress show",
  expectedOutput: "⊢ PDD refunds ▓▓░░░░░░░░░░ 19% · Writing and checking the contracts · Next: reviewers check them",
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
  const now = new Date();
  const chat = chatPlaceHere(process.env, now);
  const claim: StepClaim = { target, step, ...count === undefined ? {} : { try: count }, ...backend === undefined ? {} : { backend }, ...note === undefined ? {} : { note }, chat };
  try {
    const root = await rootOf(options);
    const result = await changeProgress(root, current => withClaim(root, current, claim, now.toISOString(), signal));
    if ("refused" in result) {
      io.err(`${step} wasn't recorded: ${result.refused}.\n`);
      return 1;
    }
    io.out(`${progressLine(result, titles)}\n${chatMark(chat.marker)}\n`);
    return 0;
  } catch (error) {
    return failure(io, error);
  }
}

/** The line `record` ends with: the marker a viewer later searches the chat for, to find where this step happened. */
export const chatMark = (marker: string) => `Chat mark: ${marker}`;

async function ref(args: readonly string[], io: Io): Promise<number> {
  const command = "pdd-kit tool progress ref";
  const read = readOptions(command, args, progressRefHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words } = split(read.args, new Set());
  if (words.length > 0) {
    io.err(`${command} takes no arguments.\nRun ${command} --help for an example.\n`);
    return 2;
  }
  io.out(`${chatLink(chatPlaceHere(process.env))}\n`);
  return 0;
}

async function plans(args: readonly string[], io: Io, titles: BackendTitles): Promise<number> {
  const command = "pdd-kit tool progress plans";
  const read = readOptions(command, args, progressPlansHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words, options } = split(read.args, new Set());
  const bad = words.find(word => !isPlanKey(word));
  if (words.length === 0 || bad !== undefined) {
    io.err(`${bad === undefined ? "Name the plans, in order" : `"${bad}" isn't an operation path: use the path under plans/ without .md`}: ${command} <plan>…\nRun ${command} --help for an example.\n`);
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
  const { words, options } = split(read.args, new Set(["--links"]));
  const format = text(options, "--format") ?? "line";
  const links = options.has("--links");
  const widthText = text(options, "--width");
  const width = widthText === undefined ? undefined : Number(widthText);
  const drawing = text(options, "--drawing") ?? "metro";
  if (words.length > 0 || !(formats as readonly string[]).includes(format) || !(drawings as readonly string[]).includes(drawing) || (widthText !== undefined && !(/^\d+$/.test(widthText) && width! > 0))) {
    io.err(`${command} takes --format line, checklist, graph, mermaid or json, --drawing metro, flow or compact, and --width a whole number above 0.\nRun ${command} --help for an example.\n`);
    return 2;
  }
  try {
    const root = await rootOf(options);
    const progress = await readProgress(root);
    const plan = focusPlan(progress);
    const decisions = !links ? undefined : plan === undefined ? [] : await planDecisions(root, plan.slug);
    const tty = process.stdout.isTTY === true;
    const style = terminalStyle(process.env, tty);
    const columns = width ?? (tty ? process.stdout.columns || undefined : undefined);
    const shown: Record<Format, () => string> = {
      line: () => progressLine(progress, titles, columns, style),
      checklist: () => progressChecklist(progress, titles, { width: columns, style, footnote: true, ...decisions === undefined ? {} : { decisions } }).join("\n"),
      graph: () => progressGraph(progress, titles, { width: columns ?? printedGraphWidth, style, drawing: drawing as Drawing }).join("\n"),
      mermaid: () => mermaidGraph(progress, titles) ?? "",
      json: () => JSON.stringify({
        line: progressLine(progress, titles, width), checklist: progressChecklist(progress, titles), percent: plan === undefined ? null : progressPercent(plan.step), waitingOn: progressWaitingOn(progress), record: progress,
        ...decisions === undefined ? {} : { opens: openRows(progressChecklistRows(progress, titles, { decisions })) },
      }, null, 2),
    };
    const printed = shown[format as Format]();
    if (printed !== "") io.out(`${printed}\n`);
    return 0;
  } catch (error) {
    return failure(io, error);
  }
}

/**
 * Each row of the checklist that opens, with the number pdd-kit tool progress open takes for it: a recorded step by its
 * label, or an answered question by its title, and whether it links to its place in the chat.
 */
const openTargets = (rows: readonly ChecklistRow[]) => rows.flatMap(row => row.open === undefined ? [] : [row.open]);

const targetDigest = (target: Openable) => createHash("sha256").update(JSON.stringify(target)).digest("hex");

const openRows = (rows: readonly ChecklistRow[]) => openTargets(rows).map((target, at) => {
  const { title, place } = previewOf(target);
  return { number: at + 1, kind: target.kind, label: title, chat: place !== undefined, digest: targetDigest(target) };
});

async function open(args: readonly string[], io: Io, titles: BackendTitles, signal: AbortSignal): Promise<number> {
  const command = "pdd-kit tool progress open";
  const read = readOptions(command, args, progressOpenHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words, options } = split(read.args, new Set());
  const widthText = text(options, "--width");
  const width = widthText === undefined ? undefined : Number(widthText);
  const [what] = words;
  const expected = text(options, "--expect");
  if (expected !== undefined && (!/^[0-9a-f]{64}$/.test(expected) || !/^\d+$/.test(what ?? ""))) {
    io.err(`${command} --expect needs a row number and a digest from show --format json --links.\n`);
    return 2;
  }
  if (words.length !== 1 || (widthText !== undefined && !(/^\d+$/.test(widthText) && width! > 0)) || !(/^\d+$/.test(what!) || what!.startsWith("pdd-chat:"))) {
    io.err(`${command} takes one number from show --links, or one pdd-chat: link, and --width a whole number above 0.\nRun ${command} --help for an example.\n`);
    return 2;
  }
  try {
    const root = await rootOf(options);
    let preview: Preview;
    if (what!.startsWith("pdd-chat:")) {
      const place = parseChatReference(what!);
      if (place === undefined) {
        io.err(`${what} isn't a link pdd-kit wrote.\n`);
        return 1;
      }
      preview = { title: `Chat, ${placeTime(place.at)}`, card: [], place, chat: { state: "loading" } };
    } else {
      const progress = await readProgress(root);
      const plan = focusPlan(progress);
      const decisions = plan === undefined ? [] : await planDecisions(root, plan.slug);
      const openables = openTargets(progressChecklistRows(progress, titles, { decisions }));
      const target = openables[Number(what) - 1];
      if (target === undefined) {
        io.err(`There is no number ${what}: pdd-kit tool progress show --format checklist --links numbers ${openables.length === 0 ? "nothing yet" : `1 to ${openables.length}`}.\n`);
        return 1;
      }
      if (!currentSelection(expected !== undefined, expected ?? "", targetDigest(target))) {
        io.err("The selected row changed. Run pdd-kit tool progress show --format checklist --links again.\n");
        return 1;
      }
      preview = previewOf(target, await stepFiles(root, target, signal).catch(() => undefined));
    }
    if (preview.chat.state === "loading") preview = previewFound(preview, await findChatPlace(preview.place, readerContext(root, signal)), coreReaders);
    const tty = process.stdout.isTTY === true;
    const style = terminalStyle(process.env, tty);
    const columns = width ?? (tty ? process.stdout.columns || 80 : 80);
    const lines = previewSpans(preview, columns, style).map(spans => layoutRows([{ kind: "heading", left: spans }], style)[0] ?? "");
    io.out(`${lines.join("\n")}\n`);
    return 0;
  } catch (error) {
    return failure(io, error);
  }
}

async function watch(args: readonly string[], io: Io, signal: AbortSignal, input: WatchInput, output: WatchOutput): Promise<number> {
  const command = "pdd-kit tool progress watch";
  const read = readOptions(command, args, progressWatchHelp);
  if ("problem" in read) {
    io.err(`${read.problem}\n`);
    return 2;
  }
  const { words, options } = split(read.args, new Set());
  if (words.length > 0) {
    io.err(`${command} takes no arguments.\nRun ${command} --help for what it shows.\n`);
    return 2;
  }
  const refused = watchRefusal(input, output);
  if (refused !== undefined) {
    io.err(`${refused}\n`);
    return 2;
  }
  try {
    const view = text(options, "--view") ?? "checklist";
    const drawing = text(options, "--drawing") ?? "metro";
    if (view !== "checklist" && view !== "graph" || !(drawings as readonly string[]).includes(drawing)) {
      io.err(`${command} takes --view checklist or graph, and --drawing metro, flow or compact.\nRun ${command} --help for what each shows.\n`);
      return 2;
    }
    return await watchPanel(text(options, "--project") ?? process.cwd(), input, output, signal, process.env, { view, drawing: drawing as Drawing });
  } catch (error) {
    return failure(io, error);
  }
}

const helps: Record<string, ToolHelp> = { record: progressRecordHelp, ref: progressRefHelp, open: progressOpenHelp, plans: progressPlansHelp, show: progressShowHelp, watch: progressWatchHelp, "status-line": progressStatusLineHelp, hook: progressHookHelp };

/**
 * `pdd-kit tool progress <command> [args…]`: records or shows the project's verification progress. `stdin` is what an
 * agent's status line or hook writes to.
 */
export async function runProgress(name: string | undefined, args: readonly string[], io: Io, titles: BackendTitles, signal: AbortSignal, stdin: WatchInput = process.stdin, stdout: WatchOutput = process.stdout): Promise<number> {
  if (name === undefined || asksForHelp(name)) {
    io.out(`${formatToolHelp(progressHelp)}\n`);
    return 0;
  }
  // Only the commands' own entries: a name like constructor or toString, which every object has, is no command.
  const help = Object.hasOwn(helps, name) ? helps[name] : undefined;
  if (help === undefined) {
    io.err(`pdd-kit tool progress has no command "${name}": its commands are record, ref, plans, show, watch, open, status-line and hook.\nRun pdd-kit tool progress --help for what each does.\n`);
    return 2;
  }
  if (args.some(asksForHelp)) {
    io.out(`${formatToolHelp(help)}\n`);
    return 0;
  }
  if (name === "record") return await record(args, io, titles, new Set(Object.keys(titles)), signal);
  if (name === "plans") return await plans(args, io, titles);
  if (name === "ref") return await ref(args, io);
  if (name === "open") return await open(args, io, titles, signal);
  if (name === "watch") return await watch(args, io, signal, stdin, stdout);
  if (name === "status-line" || name === "hook") return await runAgentProgress(name, args, io, stdin, signal);
  return await show(args, io, titles);
}
