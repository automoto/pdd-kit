import { columnsOf, fitColumns, wrapText } from "./columns.ts";
import { printedText } from "../workflows/lib/printed-path.ts";
import { finishesMilestone, milestoneOf, milestones, stages, tryCaps, waitingOn, type PlanStep, type WaitingOn } from "./progress-rules.ts";
import { reviewMessage } from "./review-message.ts";
import type { ChatPlace } from "./chat-place.ts";
import type { Decision } from "./decisions.ts";
import type { HistoryEntry, PlanProgress, ProgressRecord, SetupProgress } from "./progress-record.ts";

/** A backend's name as people know it, such as Verus for verus; the id when no title is given. */
export type BackendTitles = Readonly<Record<string, string>>;

const titleOf = (titles: BackendTitles, backend: string) => (Object.hasOwn(titles, backend) ? titles[backend] : undefined) ?? backend;

const tries = (plan: PlanProgress, kind: "review" | "attack") => `try ${plan.tries[kind]} of ${tryCaps[kind]}`;

/** Where a step or a stage stands. Each is drawn as a mark and named in words, so nothing depends on colour alone. */
export type StepStatus = "done" | "now" | "to-do" | "stopped";

/** What a painter may colour: the four statuses, what waits on the person, the text that leads, and the text that recedes. */
export type Tone = StepStatus | "attention" | "strong" | "muted";

/**
 * How text is drawn. `ascii` swaps every Unicode mark for ASCII, for a terminal that can't show them (TERM=dumb, or a
 * locale that isn't UTF-8). `paint` colours a span: colour is only ever a second channel beside a mark and a word, and
 * without a painter, as for NO_COLOR or output that isn't a terminal, nothing is coloured.
 */
export interface RenderStyle { ascii?: boolean; paint?: (tone: Tone, text: string) => string }

const glyphs: Record<"unicode" | "ascii", Record<StepStatus, string>> = {
  unicode: { done: "✓", now: "●", "to-do": "○", stopped: "✗" },
  ascii: { done: "[x]", now: "[>]", "to-do": "[ ]", stopped: "[!]" },
};

/** A status's mark in the style's glyph set. */
export const statusMark = (status: StepStatus, style: RenderStyle = {}): string => glyphs[style.ascii ? "ascii" : "unicode"][status];

/** A status in words, read beside its mark, so a screen reader and a monochrome terminal say the same as the colour. */
export const statusWords: Record<StepStatus, string> = { done: "done", now: "now", "to-do": "to do", stopped: "stopped" };

const ansi: Record<Tone, [string, string]> = {
  done: ["32", "39"], now: ["36", "39"], "to-do": ["2", "22"], stopped: ["31", "39"], attention: ["1;33", "22;39"], strong: ["1", "22"], muted: ["2", "22"],
};

/**
 * How text is drawn for the terminal it prints to, after clig.dev: output that isn't a terminal gets plain Unicode text
 * with no colour, for programs to read; a terminal gets colour unless NO_COLOR is set or TERM is dumb; and a dumb
 * terminal, or one whose locale isn't UTF-8, gets ASCII marks.
 */
export function terminalStyle(env: Readonly<Record<string, string | undefined>>, tty: boolean): RenderStyle {
  if (!tty) return {};
  const term = env.TERM ?? "";
  const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || "";
  const ascii = term === "dumb" || (locale !== "" && !/utf-?8/i.test(locale));
  const colour = term !== "dumb" && !env.NO_COLOR;
  return {
    ...ascii ? { ascii } : {},
    ...colour ? { paint: (tone: Tone, text: string) => `\x1b[${ansi[tone][0]}m${text}\x1b[${ansi[tone][1]}m` } : {},
  };
}

const paintWith = (style: RenderStyle) => (tone: Tone | undefined, text: string) => tone === undefined || style.paint === undefined || text === "" ? text : style.paint(tone, text);

/**
 * A note the record holds, which the skills or a person wrote, as every surface shows it: each control character and
 * line break as `\u{…}` (printedText), so a note can't drive the terminal or add a line; `missing` when there is none.
 */
const noteOf = (note: string | undefined, missing: string) => note === undefined ? missing : printedText(note);

/** What `plan`'s current step says, and what comes after it. Plain words: no stage, round or adversary. */
function planWords(plan: PlanProgress, step: PlanStep): { now: string; next?: string } {
  switch (step) {
    case "plan.intent": return { now: "Working out what it should do", next: "choose how to check it" };
    case "plan.backend": return { now: "Choosing how to check it", next: "write the contracts" };
    case "plan.spec": return { now: "Writing and checking the contracts", next: "reviewers check them" };
    case "plan.check": return { now: "Checking the contracts", next: "reviewers check them" };
    case "plan.review": return { now: `Reviewers are checking the contracts (${tries(plan, "review")})`, next: "write the plan" };
    case "plan.write": return { now: "Writing the plan for you to read", next: "you check it says what you meant" };
    case "plan.intent-review":
    case "plan.ready": return { now: reviewMessage(step, plan.slug) };
    case "approved": return { now: "You approved the plan", next: "write the code and its proof" };
    case "prove.implement": return { now: "Writing the code and its proof", next: "security testing" };
    case "prove.attack": return { now: `Security testing (${tries(plan, "attack")})`, next: "fix what it finds, or finish" };
    case "prove.repair": return { now: "Fixing what the last try found", next: "security testing again" };
    case "proved": return { now: "Proven", next: "make the build and CI check the proof" };
    case "blocked": return { now: `Blocked: ${noteOf(plan.note, "see the chat")}` };
    case "failed": return { now: `Couldn't prove it: ${noteOf(plan.note, "see the chat")}` };
    case "ship.build": return { now: "Wiring the proof into the build", next: "add it to CI" };
    case "ship.ci": return { now: "Adding the proof to CI", next: "check that CI runs it" };
    case "ship.done": return { now: "Done: CI checks the proof" };
  }
}

function setupWords(setup: SetupProgress, titles: BackendTitles): string {
  const title = titleOf(titles, setup.backend);
  if (setup.step === "setup.install") return `Setting up ${title}: installing it`;
  if (setup.step === "setup.connect") return `Setting up ${title}: connecting it to the project`;
  return `${title} is set up`;
}

/** A quick check has no plan. Otherwise show the active plan, the one that moved last, or the first. */
export function focusPlan(record: ProgressRecord): PlanProgress | undefined {
  const active = record.active;
  if (active?.kind === "quick" && record.quick !== undefined) return undefined;
  if (active?.kind === "plan") return record.plans.find(plan => plan.slug === active.slug);
  const moved = record.plans.filter(plan => plan.history.length > 0);
  const lastAt = (plan: PlanProgress) => plan.history.at(-1)!.at;
  const last = moved.reduce<PlanProgress | undefined>((latest, plan) => latest === undefined || lastAt(plan) > lastAt(latest) ? plan : latest, undefined);
  return last ?? record.plans[0];
}

const ofPlans = (record: ProgressRecord, plan: PlanProgress) =>
  record.plans.length > 1 ? ` (${record.plans.indexOf(plan) + 1} of ${record.plans.length})` : "";

function fitText(text: string, width: number | undefined, style: RenderStyle = {}): string {
  return width === undefined ? text : fitColumns(text, width, style.ascii ? "..." : "…");
}

/** `text` with its separating middle dots as hyphens for an ASCII terminal, and as it is otherwise. */
const plainDots = (text: string, style: RenderStyle) => style.ascii ? text.replaceAll("·", "-") : text;

/** What starts every status line: the turnstile, logic's "proves", and PDD, so the line reads as PDD Kit's among an agent's statuses. */
export const linePrefix = "⊢ PDD";

/** Who the progress waits on now: the active entry's step decides. */
export function progressWaitingOn(record: ProgressRecord): WaitingOn {
  const active = record.active;
  if (active?.kind === "quick") return record.quick === undefined ? "nobody" : waitingOn(record.quick.step);
  if (active?.kind === "setup") {
    const setup = record.setup.find(entry => entry.backend === active.backend);
    return setup === undefined ? "nobody" : waitingOn(setup.step);
  }
  const plan = focusPlan(record);
  return plan?.step === undefined ? "nobody" : waitingOn(plan.step);
}

/** The status line's prefix in the style's glyph set: ASCII terminals get the name alone. */
const prefixOf = (style: RenderStyle) => style.ascii ? "PDD" : linePrefix;

export function projectReloadLine(width?: number, style: RenderStyle = {}): string {
  return fitText(plainDots(`${prefixOf(style)} · Reload from the current project folder`, style), width, style);
}

/**
 * The progress as one status line. Given a `width`, it gives up detail in order until it fits: first what comes next,
 * then the bar (the percentage stays), and only then cuts the words, ending in an ellipsis.
 */
export function progressLine(record: ProgressRecord, titles: BackendTitles = {}, width?: number, style: RenderStyle = {}): string {
  const fit = (text: string, room: number | undefined) => fitText(plainDots(text, style), room, style);
  const prefix = prefixOf(style);
  const active = record.active;
  if (active?.kind === "quick" && record.quick !== undefined) return fit(`${prefix} · quick check · ${noteOf(record.quick.note, "checking")}`, width);
  if (active?.kind === "setup") {
    const setup = record.setup.find(entry => entry.backend === active.backend);
    if (setup !== undefined) return fit(`${prefix} · ${setupWords(setup, titles)}`, width);
  }
  const plan = focusPlan(record);
  if (plan === undefined) return fit(`${prefix} · No verification in progress`, width);
  const subject = `${prefix} ${plan.slug}${ofPlans(record, plan)}`;
  const full = `${subject} ${progressBar(plan.step, style)}`;
  if (plan.step === undefined) return fit(`${full} · Not started`, width);
  const words = planWords(plan, plan.step);
  const stopped = plan.step === "blocked" || plan.step === "failed" ? ` ${statusMark("stopped", style)}` : "";
  const shapes: [string, string][] = [
    [`${full} · `, words.next === undefined ? "" : ` · Next: ${words.next}`],
    [`${full} · `, ""],
    [`${subject}${stopped} ${progressPercent(plan.step)}% · `, ""],
  ];
  const shape = shapes.find(([before, after]) => width === undefined || columnsOf(`${before}${words.now}${after}`) <= width);
  if (shape === undefined) return fit(`${shapes.at(-1)![0]}${words.now}`, width);
  // A line that fits whole paints what needs the person, and only that, so the eye finds it in the footer; a line cut
  // to fit stays plain, so no colour ends inside a cut word.
  const [before, after] = shape;
  return `${plainDots(before, style)}${paintWith(style)(nowTone(plan.step), plainDots(words.now, style))}${plainDots(after, style)}`;
}

/** How what is happening now is painted: as attention when it waits on the person, as stopped when the run stopped. */
function nowTone(step: PlanStep | undefined): Tone | undefined {
  if (step === "blocked" || step === "failed") return "stopped";
  return step !== undefined && waitingOn(step) === "you" ? "attention" : undefined;
}

/** What is happening now and what comes next, in plain words, for the top of a checklist. */
export function progressNowNext(record: ProgressRecord, titles: BackendTitles = {}): { now: string; next?: string; tone?: Tone } {
  const active = record.active;
  if (active?.kind === "quick" && record.quick !== undefined) return { now: `Quick check: ${noteOf(record.quick.note, "checking")}` };
  if (active?.kind === "setup") {
    const setup = record.setup.find(entry => entry.backend === active.backend);
    if (setup !== undefined) return { now: setupWords(setup, titles) };
  }
  const plan = focusPlan(record);
  if (plan === undefined) return { now: record.setup.length > 0 ? "No plan started yet" : "No verification in progress" };
  if (plan.step === undefined) return { now: "Not started" };
  const words = planWords(plan, plan.step);
  const tone = nowTone(plan.step);
  return { now: words.now, ...words.next === undefined ? {} : { next: words.next.charAt(0).toUpperCase() + words.next.slice(1) }, ...tone === undefined ? {} : { tone } };
}

export type Mark = "✓" | "●" | "○" | "✗";

const markOf = (status: StepStatus) => glyphs.unicode[status] as Mark;

function milestoneStatuses(step: PlanStep | undefined): StepStatus[] {
  if (step === undefined) return milestones.map(() => "to-do");
  const at = milestoneOf(step);
  return milestones.map((_, index) => {
    if (index < at) return "done";
    if (index > at) return "to-do";
    if (finishesMilestone(step)) return "done";
    return step === "blocked" || step === "failed" ? "stopped" : "now";
  });
}

/**
 * How far a plan is, from 0 to 100: each of its eight milestones counts the same, and the one it is on counts half
 * done until its last step. Tries don't move it.
 */
export function progressPercent(step: PlanStep | undefined): number {
  if (step === undefined) return 0;
  const done = milestoneOf(step) + (finishesMilestone(step) ? 1 : 0.5);
  return Math.round((done / milestones.length) * 100);
}

const barCells = 12;

/**
 * A plan's progress as a bar of twelve cells and its percentage, as `▓▓▓▓░░░░░░░░ 31%`, with ✗ when it is blocked or
 * failed. In ASCII the cells are # and - and the stop mark is [!]. The percentage always follows, so the bar is never the
 * only way to read how far it is.
 */
export function progressBar(step: PlanStep | undefined, style: RenderStyle = {}): string {
  const percent = progressPercent(step);
  const filled = Math.round((percent / 100) * barCells);
  const [full, empty] = style.ascii ? ["#", "-"] : ["▓", "░"];
  const stopped = step === "blocked" || step === "failed" ? ` ${statusMark("stopped", style)}` : "";
  return `${full.repeat(filled)}${empty.repeat(barCells - filled)}${stopped} ${percent}%`;
}

/** What a panel's title says after PDD Kit: the plan, of how many, and how far it is; or the inline or setup work. */
export function progressTitle(record: ProgressRecord): string | undefined {
  if (record.active?.kind === "quick" && record.quick !== undefined) return "Quick check";
  const plan = focusPlan(record);
  if (plan !== undefined) return `${plan.slug}${ofPlans(record, plan)} · ${progressPercent(plan.step)}%`;
  return record.setup.length > 0 ? "Setup" : undefined;
}

/** A plan's milestones as one mark each, and the milestone it is on of how many, as `✓✓●○○○○○ 3/8`. */
export function progressStrip(step: PlanStep | undefined): string {
  const at = step === undefined ? 0 : milestoneOf(step) + 1;
  return `${milestoneStatuses(step).map(markOf).join("")} ${at}/${milestones.length}`;
}

/** One recorded step behind a checklist item: the step, when, its try and note, and where it happened in the chat. */
export type StepEntry = Pick<HistoryEntry, "step" | "at" | "try" | "note" | "chat">;

/** What a checklist row opens: the steps recorded behind a checklist item, or an answered question of the plan. */
export type Openable =
  | { kind: "step"; key: string; label: string; entries: StepEntry[] }
  | { kind: "decision"; key: string; decision: Decision };

/** One step of a group: where it stands (and its Unicode mark), its label, its tries while it counts them, and the recorded steps behind it. */
export interface ProgressItem { status: StepStatus; mark: Mark; label: string; tries?: string; entries?: StepEntry[]; key?: string }

/**
 * One stage of the checklist: Set up, Plan, Prove or Ship (or the inline Quick check), its mark, its items, and how
 * many of them are done of how many. Set up and Quick check count nothing.
 */
export interface ProgressGroup { label: string; status: StepStatus; mark: Mark; items: ProgressItem[]; done?: number; total?: number }

/** A stage's status from its items': stopped when one stopped, done when all are, to do when none started, else now. */
function stageStatus(items: readonly ProgressItem[]): StepStatus {
  if (items.some(item => item.status === "stopped")) return "stopped";
  if (items.every(item => item.status === "done")) return "done";
  if (items.every(item => item.status === "to-do")) return "to-do";
  return "now";
}

const item = (status: StepStatus, label: string, extra: { tries?: string; entries?: StepEntry[]; key?: string } = {}): ProgressItem => ({ status, mark: markOf(status), label, ...extra });
const entriesOf = (entries: readonly StepEntry[], key: string) => entries.length === 0 ? {} : { entries: entries.map(entry => ({ ...entry })), key };
const entry = (step: StepEntry["step"], at: string, chat: ChatPlace | undefined, note?: string): StepEntry => ({ step, at, ...note === undefined ? {} : { note }, ...chat === undefined ? {} : { chat } });
const group = (label: string, items: ProgressItem[], counted: boolean): ProgressGroup => {
  const status = stageStatus(items);
  return { label, status, mark: markOf(status), items, ...counted ? { done: items.filter(entry => entry.status === "done").length, total: items.length } : {} };
};

/** The progress as stages: the backends' setup, then the focused plan's Plan, Prove and Ship, each with its steps. */
export function progressGroups(record: ProgressRecord, titles: BackendTitles = {}): ProgressGroup[] {
  const setupItems: ProgressItem[] = record.setup.map(setup => {
    const opens = entriesOf([entry(setup.step, setup.at, setup.chat)], `setup:${setup.backend}`);
    return setup.step === "setup.ready"
      ? item("done", titleOf(titles, setup.backend), opens)
      : item("now", setupWords(setup, titles).replace(/^Setting up /, ""), opens);
  });
  const setup: ProgressGroup[] = setupItems.length === 0 ? [] : [group("Set up", setupItems, false)];
  if (record.active?.kind === "quick" && record.quick !== undefined) {
    const quick = record.quick;
    return [...setup, group("Quick check", [item("now", noteOf(quick.note, "Checking"), entriesOf([entry(quick.step, quick.at, quick.chat, quick.note)], "quick"))], false)];
  }
  const plan = focusPlan(record);
  if (plan === undefined) return setup;
  const statuses = milestoneStatuses(plan.step);
  const counting = plan.step === "plan.review" ? "review" : plan.step === "prove.attack" ? "attack" : undefined;
  return [...setup, ...stages.map(stage => group(stage, milestones.flatMap((milestone, index) => milestone.stage !== stage ? [] : [
    item(statuses[index]!, milestone.label, {
      ...statuses[index] === "now" && counting !== undefined ? { tries: tries(plan, counting) } : {},
      ...entriesOf(plan.history.filter(recorded => (milestone.steps as readonly string[]).includes(recorded.step)), `plan:${plan.slug}:${index}`),
    }),
  ]), true))];
}

/** One span of a row and how it is painted. */
export interface Span { text: string; tone?: Tone }

/**
 * One row of a checklist: its label part, and at the right a status in words (or a stage's count). A row that opens
 * says what it opens, and its `link` says in a word whether that has a place in the chat.
 */
export interface ChecklistRow { left: Span[]; right?: Span[]; kind: "heading" | "now" | "next" | "gap" | "stage" | "step" | "note" | "decision"; open?: Openable; link?: Span }

/**
 * What a checklist shows: its heading, what is happening now and next, and the stages. With `links`, each step that
 * was recorded, and each of the plan's answered `decisions`, opens, and says whether it links to the chat.
 */
export interface ChecklistContent { heading?: string; now?: string; nowTone?: Tone; next?: string; groups: readonly ProgressGroup[]; footnote?: boolean; links?: boolean; numbered?: boolean; decisions?: readonly Decision[] }

/** The word a row that opens ends with when it links to its place in the chat. A row without a link says nothing more. */
export const linkWord = "chat";

const linkSpan = (place: ChatPlace | undefined, numbered: boolean): Span | undefined => place !== undefined ? { text: linkWord } : numbered ? { text: "", tone: "muted" } : undefined;

/** The place a step's preview opens on: the last of its recorded steps that has one. */
const linked = (link: Span | undefined) => link === undefined ? {} : { link };

export const stepPlace = (entries: readonly StepEntry[]): ChatPlace | undefined => entries.findLast(recorded => recorded.chat !== undefined)?.chat;

/** What a checklist ends with, in every surface: the record is pdd-kit's note of the run on this machine, not a proof of it. */
const recordFootnote = "Recorded by pdd-kit on this machine. CI's trust gate decides what's proven.";

/** The checklist's title: the plan (of how many), or the inline or setup work. */
export function checklistHeading(record: ProgressRecord): string | undefined {
  const plan = focusPlan(record);
  if (record.active?.kind === "quick" && record.quick !== undefined) return "Quick check";
  if (plan === undefined) return record.setup.length > 0 ? "Setup" : undefined;
  const name = record.plans.length > 1 ? `${plan.slug}, plan ${record.plans.indexOf(plan) + 1} of ${record.plans.length}` : plan.slug;
  return `${name} · ${progressPercent(plan.step)}% done`;
}

/**
 * A checklist as rows, in the order a person reads it: what is happening now and what is next, then each stage with
 * its steps. Every step carries its mark and its status in words; the current step leads in weight and colour, steps
 * still to do recede, and colour only repeats what the mark and the word already say.
 */
export function checklistRows(content: ChecklistContent, style: RenderStyle = {}): ChecklistRow[] {
  const rows = checklistRowsUnnumbered(content, style);
  if (!content.numbered) return rows;
  let number = 0;
  return rows.map(row => row.link === undefined ? row : { ...row, link: { ...row.link, text: `${row.link.text}${row.link.text === "" ? "" : " "}#${++number}` } });
}

function checklistRowsUnnumbered(content: ChecklistContent, style: RenderStyle): ChecklistRow[] {
  const rows: ChecklistRow[] = [];
  if (content.heading !== undefined) rows.push({ kind: "heading", left: [{ text: plainDots(content.heading, style), tone: "strong" }] });
  if (content.now !== undefined) rows.push({ kind: "now", left: [{ text: "Now:  ", tone: "strong" }, { text: content.now, ...content.nowTone === undefined ? {} : { tone: content.nowTone } }] });
  if (content.next !== undefined) rows.push({ kind: "next", left: [{ text: "Next: ", tone: "muted" }, { text: content.next }] });
  if (rows.length > 0 && content.groups.length > 0) rows.push({ kind: "gap", left: [] });
  for (const stage of content.groups) {
    const count = stage.total === undefined ? statusWords[stage.status] : `${stage.done} of ${stage.total} done`;
    rows.push({ kind: "stage", left: [{ text: statusMark(stage.status, style), tone: stage.status }, { text: " " }, { text: stage.label, tone: "strong" }], right: [{ text: count, tone: stage.status === "to-do" ? "muted" : stage.total === undefined ? stage.status : undefined }] });
    for (const step of stage.items) {
      const label: Tone | undefined = step.status === "now" ? "strong" : step.status === "to-do" ? "muted" : undefined;
      const opens = content.links && step.entries !== undefined && step.key !== undefined
        ? { open: { kind: "step", key: step.key, label: step.label, entries: step.entries } satisfies Openable, ...linked(linkSpan(stepPlace(step.entries), content.numbered === true)) }
        : {};
      rows.push({
        kind: "step",
        left: [{ text: "  " }, { text: statusMark(step.status, style), tone: step.status }, { text: " " }, { text: step.label, tone: label }],
        right: [{ text: statusWords[step.status], tone: step.status }, ...step.tries === undefined ? [] : [{ text: `, ${step.tries}`, tone: step.status }]],
        ...opens,
      });
    }
  }
  if (content.links && content.decisions !== undefined && content.decisions.length > 0) {
    rows.push({ kind: "stage", left: [{ text: "Decisions", tone: "strong" }], right: [{ text: `${content.decisions.length} answered`, tone: "muted" }] });
    content.decisions.forEach((decision, index) => rows.push({
      kind: "decision",
      left: [{ text: "  " }, { text: printedText(plainDots(decision.title, style)) }],
      open: { kind: "decision", key: `decision:${index}:${decision.title}`, decision },
      ...linked(linkSpan(decision.place, content.numbered === true)),
    }));
  }
  if (content.footnote && content.groups.length > 0) rows.push({ kind: "gap", left: [] }, { kind: "note", left: [{ text: recordFootnote, tone: "muted" }] });
  return rows;
}

const spanText = (spans: readonly Span[] = []) => spans.map(span => span.text).join("");

function paintSpans(spans: readonly Span[], style: RenderStyle, room = Number.POSITIVE_INFINITY): string {
  const paint = paintWith(style);
  let left = room;
  let out = "";
  for (const span of spans) {
    if (left <= 0) break;
    const size = columnsOf(span.text);
    if (size > left) return out + paint(span.tone, fitText(span.text, left, style));
    out += paint(span.tone, span.text);
    left -= size;
  }
  return out;
}

/** `text` wrapped at spaces to `room` characters a line; a word longer than the room is cut with an ellipsis. */
function wrap(text: string, room: number, style: RenderStyle): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const joined = line === "" ? word : `${line} ${word}`;
    if (columnsOf(joined) <= room) line = joined;
    else { if (line !== "") lines.push(line); line = fitText(word, room, style); }
  }
  return [...lines, line];
}

/** A step's tries moved off its row onto a line of their own below its label, for a screen too narrow for both. */
function triesBelow(rows: readonly ChecklistRow[]): ChecklistRow[] {
  return rows.flatMap(row => {
    const tries = row.right?.find(span => span.text.startsWith(", "));
    if (row.kind !== "step" || tries === undefined) return [row];
    return [{ ...row, right: row.right!.filter(span => span !== tries) }, { kind: "step", left: [{ text: "      " }, { text: tries.text.replace(/^, /, ""), tone: "muted" }] }];
  });
}

/** Each row's link word moved to the end of its right-hand part, after a middle dot when the row has a status. */
function linksAtRight(rows: readonly ChecklistRow[], style: RenderStyle): ChecklistRow[] {
  return rows.map(row => row.link === undefined ? row : { ...row, right: [...row.right ?? [], ...row.right === undefined ? [] : [{ text: plainDots(" · ", style) }], row.link] });
}

/**
 * Rows laid out as text, the statuses in one column at the right of the labels, as gh pr checks aligns its checks.
 * Given a `width`, what is happening now and next wraps under its label, a step's tries move to a line of their own,
 * and labels give up room and end in an ellipsis; the status words are never cut.
 */
export function layoutRows(given: readonly ChecklistRow[], style: RenderStyle = {}, columns?: number): string[] {
  const rows = linksAtRight(given, style);
  const rightOf = (row: ChecklistRow) => columnsOf(spanText(row.right));
  const natural = Math.max(0, ...rows.filter(row => row.right !== undefined).map(row => columnsOf(spanText(row.left)))) + 3;
  const shown = columns !== undefined && rows.some(row => natural + rightOf(row) > columns) ? triesBelow(rows) : rows;
  const stacked = (row: ChecklistRow) => columns !== undefined && rightOf(row) + 3 > columns;
  const widest = Math.max(0, ...shown.filter(row => !stacked(row)).map(rightOf));
  const column = columns === undefined ? natural : Math.min(natural, columns - widest);
  return shown.flatMap(row => {
    if (row.kind === "note" && columns !== undefined) {
      return wrap(spanText(row.left), columns, style).map(line => paintSpans([{ text: line, tone: row.left[0]?.tone }], style));
    }
    if ((row.kind === "now" || row.kind === "next") && columns !== undefined) {
      const [label, ...rest] = row.left;
      const indent = columnsOf(label!.text);
      const tone = rest[0]?.tone;
      if (columns <= indent) return wrapText(spanText(row.left), columns, columnsOf, style.ascii ? "." : "…");
      return wrap(spanText(rest), columns - indent, style).map((line, index) => {
        const painted = paintSpans([{ text: line, ...tone === undefined ? {} : { tone } }], style);
        return index === 0 ? `${paintSpans([label!], style)}${painted}` : `${" ".repeat(indent)}${painted}`;
      });
    }
    if (row.right === undefined) return [paintSpans(row.left, style, columns)];
    if (columns !== undefined && stacked(row)) {
      const status = wrapText(spanText(row.right), columns, columnsOf, style.ascii ? "." : "…");
      return [paintSpans(row.left, style, columns), ...status.map(line => paintWith(style)(row.right?.[0]?.tone, line))];
    }
    const room = column - 2;
    const left = paintSpans(row.left, style, room);
    const gap = " ".repeat(column - columnsOf(fitText(spanText(row.left), room, style)));
    return [`${left}${gap}${paintSpans(row.right, style)}`];
  });
}

/** The progress as text: the plan's title, what is happening now and next, then each stage with its steps below it. */
export function progressChecklist(record: ProgressRecord, titles: BackendTitles = {}, options: { width?: number; style?: RenderStyle; footnote?: boolean; decisions?: readonly Decision[] } = {}): string[] {
  return layoutRows(progressChecklistRows(record, titles, options), options.style, options.width);
}

/**
 * The checklist's rows. Given `decisions`, the plan's answered questions follow the stages, and each row that opens
 * ends with whether it links to the chat and its number for pdd-kit tool progress open.
 */
export function progressChecklistRows(record: ProgressRecord, titles: BackendTitles = {}, options: { style?: RenderStyle; footnote?: boolean; decisions?: readonly Decision[] } = {}): ChecklistRow[] {
  const groups = progressGroups(record, titles);
  if (groups.length === 0) return [];
  const { now, next, tone } = progressNowNext(record, titles);
  const links = options.decisions === undefined ? {} : { links: true, numbered: true, decisions: options.decisions };
  return checklistRows({ heading: checklistHeading(record), now, ...tone === undefined ? {} : { nowTone: tone }, next, groups, footnote: options.footnote, ...links }, options.style);
}
