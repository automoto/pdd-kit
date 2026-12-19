import { splitColumns, columnsOf, fitColumns, wrapText } from "./columns.ts";
import { milestoneShortName, statusMarkOf } from "./marks.ts";
import { printedText } from "../workflows/lib/printed-path.ts";
import { finishesMilestone, milestoneOf, milestones, tryCaps, waitingOn, type PlanStep, type WaitingOn } from "./progress-rules.ts";
import { focusIndex, milestoneStatus, progressGroupsOf, type GroupItem } from "./graph-rules.ts";
import { isPlanStep, milestoneOf as milestoneOfStep, transitionRefusal } from "./step-rules.ts";
import { reviewMessage } from "./review-message.ts";
import { placeTime } from "./chat-place.ts";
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
export type Tone = StepStatus | "attention" | "strong" | "muted" | "selected";

/**
 * How text is drawn. `ascii` swaps every Unicode mark for ASCII, for a terminal that can't show them (TERM=dumb, or a
 * locale that isn't UTF-8). `paint` colours a span: colour is only ever a second channel beside a mark and a word, and
 * without a painter, as for NO_COLOR or output that isn't a terminal, nothing is coloured.
 */
export interface RenderStyle { ascii?: boolean; paint?: (tone: Tone, text: string) => string }

/** A status's mark in the style's glyph set (marks.ts's statusMarkOf). */
export const statusMark = (status: StepStatus, style: RenderStyle = {}): string => statusMarkOf(status, style.ascii === true);

/** A status in words, read beside its mark, so a screen reader and a monochrome terminal say the same as the colour. */
export const statusWords: Record<StepStatus, string> = { done: "done", now: "now", "to-do": "to do", stopped: "stopped" };

/** Each tone's SGR codes on and off. Now is orange: 256-colour 208 where the terminal has it, else yellow. The selection is reverse video. */
const ansiOf = (colours256: boolean): Record<Tone, [string, string]> => ({
  done: ["32", "39"], now: [colours256 ? "38;5;208" : "33", "39"], "to-do": ["2", "22"], stopped: ["31", "39"], attention: ["1;33", "22;39"], strong: ["1", "22"], muted: ["2", "22"], selected: ["7;1", "27;22"],
});

/** Whether a terminal says it shows 256 colours or more: a COLORTERM of truecolor or 24bit, or a TERM that names 256 colours. */
const has256Colours = (env: Readonly<Record<string, string | undefined>>) => /^(truecolor|24bit)$/i.test(env.COLORTERM ?? "") || /256col/i.test(env.TERM ?? "");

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
  const ansi = ansiOf(has256Colours(env));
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

/**
 * Where a recorded time falls among all times, as a whole number graph-rules.ts can order: its milliseconds since 1970.
 * A time that doesn't read as one ranks below every time that does, so a plan whose last step has such a time is the
 * one that moved last only when no plan's last step has a time that reads, and then the first of them.
 */
export function timeRank(at: string): number {
  const time = Date.parse(at);
  return Number.isSafeInteger(time) ? time : Number.MIN_SAFE_INTEGER;
}

/**
 * `text` as graph-rules.ts reads it: each backslash doubled, and each lone half of a surrogate pair written as `\u` and
 * its four hex digits. Lean's strings hold no lone half, and two texts read alike exactly when they are alike, so the
 * rules compare and join them as node does the originals; the shown text is read from the record, never from this.
 */
export function leanText(text: string): string {
  return text.replace(/\\|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    unit => unit === "\\" ? "\\\\" : `\\u${unit.charCodeAt(0).toString(16)}`);
}

/**
 * The plan the person is most likely looking at: none during an inline check; otherwise the active one, else the one
 * whose last plan step is latest, else the first, as graph-rules.ts's focusIndex proves it chooses from the record's
 * plans. Only plan steps count, as everywhere the plan is drawn: an inline check or a setup step recorded in a plan's
 * history moves no plan.
 */
export function focusPlan(record: ProgressRecord): PlanProgress | undefined {
  const active = record.active;
  if (active?.kind === "quick" && record.quick !== undefined) return undefined;
  const last = (plan: PlanProgress) => plan.history.findLast(recorded => isPlanStep(recorded.step));
  const index = focusIndex(active?.kind ?? "", active?.kind === "plan" ? leanText(active.slug) : "", record.plans.map(plan => leanText(plan.slug)),
    record.plans.map(plan => timeRank(last(plan)?.at ?? "")), record.plans.map(plan => last(plan) !== undefined));
  return index < 0 ? undefined : record.plans[index];
}

/**
 * The plan the checklist and the graph draw, as graph-rules.ts reads its history: its plan steps, each one's place in
 * the whole history, its milestone and whether the rules allow the move into it. None while the inline check is the
 * active entry or there is no plan.
 */
export function drawnPlan(record: ProgressRecord): { plan: PlanProgress; origin: number[]; steps: HistoryEntry[]; ms: number[]; legal: boolean[] } | undefined {
  const plan = focusPlan(record);
  if (plan === undefined) return undefined;
  const origin = plan.history.flatMap((recorded, k) => isPlanStep(recorded.step) ? [k] : []);
  const steps = origin.map(k => plan.history[k]!);
  return {
    plan, origin, steps, ms: steps.map(recorded => milestoneOf(recorded.step as PlanStep)),
    legal: steps.map((recorded, k) => k === 0 || transitionRefusal(steps[k - 1]!.step, recorded.step) === ""),
  };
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

const markOf = (status: StepStatus) => statusMarkOf(status, false) as Mark;

/** Each milestone's status, by graph-rules.ts's proven rule, so the checklist and the graph agree. */
function milestoneStatuses(step: PlanStep | undefined): StepStatus[] {
  const at = step === undefined ? -1 : milestoneOf(step);
  const finished = step !== undefined && finishesMilestone(step);
  const stopped = step === "blocked" || step === "failed";
  return milestones.map((_, index) => Number.isSafeInteger(index) && Number.isSafeInteger(at) ? milestoneStatus(index, at, finished, stopped) : "to-do");
}

/** A recorded time as the checklist's rows show it: the UTC hour and minute, as `14:02`. */
export const clockOf = (at: string): string => Number.isNaN(Date.parse(at)) ? "" : placeTime(at).split(" ").at(-2)!;

/** Each milestone's short name, as the graph's stations and the checklist's jump rows say it. */
export const milestoneShortNames: readonly string[] = milestones.map((_, index) => Number.isSafeInteger(index) ? milestoneShortName(index) : "");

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

/** A move back the plan's history recorded: the milestone it left and the one it went back to, and when. */
export interface Jump { from: number; to: number; at: string }

/**
 * One step of a group: where it stands (and its Unicode mark), its label, its tries while it counts them, and the
 * recorded steps behind it. A milestone of a plan also says which it is, how often it was redone, and the repairs of the
 * current round. A move back is an item of its own, right after the milestone it left, as is the "+N earlier" item that
 * folds a milestone's older moves back.
 */
export interface ProgressItem {
  status: StepStatus;
  mark: Mark;
  label: string;
  tries?: string;
  entries?: StepEntry[];
  key?: string;
  milestone?: number;
  redone?: number;
  repairs?: number;
  jump?: Jump;
  folded?: number;
  stop?: "blocked" | "failed";
}

/**
 * One stage of the checklist: Set up, Plan, Prove or Ship (or the inline Quick check), its mark, its items, and how
 * many of them are done of how many. Set up and Quick check count nothing.
 */
export interface ProgressGroup { label: string; status: StepStatus; mark: Mark; items: ProgressItem[]; done?: number; total?: number }

const entriesOf = (entries: readonly StepEntry[], key: string) => entries.length === 0 ? {} : { entries: entries.map(entry => ({ ...entry })), key };
const entry = (step: StepEntry["step"], at: string, chat: ChatPlace | undefined, note?: string): StepEntry => ({ step, at, ...note === undefined ? {} : { note }, ...chat === undefined ? {} : { chat } });

/** How the checklist and the graph show a plan's moves back: `expanded` names the fold items opened to show every move. */
export interface GroupOptions { expanded?: ReadonlySet<string> }

/**
 * The progress as stages: the backends' setup, then the focused plan's Plan, Prove and Ship, each with its steps.
 * graph-rules.ts's progressGroupsOf builds them, proven: this reads the record for it (each backend's title, each
 * plan step's milestone, whether its move is allowed and what it is, the inline check's note as printed) and turns
 * its items back into the record's recorded steps.
 */
export function progressGroups(record: ProgressRecord, titles: BackendTitles = {}, options: GroupOptions = {}): ProgressGroup[] {
  const quick = record.active?.kind === "quick" ? record.quick : undefined;
  const drawn = drawnPlan(record);
  const plan = drawn?.plan;
  const history = plan?.history ?? [];
  const steps = drawn?.steps ?? [];
  const step = plan?.step;
  const at = step === undefined ? -1 : milestoneOfStep(step);
  const review = plan?.tries.review ?? 0;
  const attack = plan?.tries.attack ?? 0;
  // graph-rules.ts reads numbers as safe integers and text as Lean strings, which hold no lone half of a surrogate pair.
  // Text the rules compare or join into keys (a slug, a backend, a recorded time) goes in as leanText, which keeps two
  // texts apart exactly when they differ; the times the items show are read back from the record. Text only shown, a
  // backend's title or the inline check's note, shows a lone half as U+FFFD. A plan whose tries count or a recorded try
  // isn't a safe integer is drawn as no plan: the setup and the inline check stay, and no plan's groups. An opened fold's
  // key that isn't well-formed is no key graph-rules.ts mints, so it opens nothing and stays out.
  const titled = record.setup.map(setup => titleOf(titles, setup.backend).toWellFormed());
  const setupSteps = record.setup.map(setup => setup.step);
  const backends = record.setup.map(setup => leanText(setup.backend));
  const note = quick === undefined ? "" : noteOf(quick.note, "Checking").toWellFormed();
  const counted = steps.every(recorded => Number.isSafeInteger(recorded.try ?? 1));
  const grouped = Number.isSafeInteger(review) && Number.isSafeInteger(attack) && counted && drawn !== undefined
    ? progressGroupsOf(
      titled, setupSteps, backends, quick !== undefined, note, 0,
      leanText(drawn.plan.slug), step ?? "", at, step !== undefined && finishesMilestone(step), review, attack,
      drawn.ms, drawn.legal, steps.map(recorded => recorded.step === "plan.review"), steps.map(recorded => recorded.step === "prove.attack"),
      steps.map(recorded => recorded.step === "prove.repair"), steps.map(recorded => recorded.try ?? 1), steps.map(recorded => recorded.step),
      steps.map(recorded => leanText(recorded.at)), drawn.origin, [...options.expanded ?? []].filter(key => key.isWellFormed()),
    )
    : progressGroupsOf(titled, setupSteps, backends, quick !== undefined, note, -1, "", "", -1, false, 0, 0, [], [], [], [], [], [], [], [], [], []);
  const recorded = (item: GroupItem) => item.kind === "setup"
    ? item.entries.map(place => { const setup = record.setup[place]!; return entry(setup.step, setup.at, setup.chat); })
    : item.kind === "quick" ? [entry(quick!.step, quick!.at, quick!.chat, quick!.note)] : item.entries.map(place => history[place]!);
  const itemOf = (item: GroupItem): ProgressItem => {
    const mark = markOf(item.status);
    const opens = entriesOf(recorded(item), item.key);
    if (item.kind === "fold") return { status: item.status, mark, folded: item.folded, label: item.label, ...opens };
    if (item.kind === "move") return { status: item.status, mark, label: item.label, jump: { from: item.from, to: item.to, at: history[item.entries[0]!]!.at }, ...opens };
    if (item.kind !== "milestone") return { status: item.status, mark, label: item.label, ...opens };
    return {
      status: item.status, mark, label: item.label, ...item.tries === "" ? {} : { tries: item.tries }, ...opens, milestone: item.milestone,
      ...item.redone > 0 ? { redone: item.redone } : {}, ...item.repairs > 0 ? { repairs: item.repairs } : {}, ...item.stop === "" ? {} : { stop: item.stop as "blocked" | "failed" },
    };
  };
  return grouped.groups.map(group => ({
    label: group.label, status: group.status, mark: markOf(group.status), items: grouped.items.slice(group.first, group.first + group.count).map(itemOf),
    ...group.counted ? { done: group.done, total: group.total } : {},
  }));
}

/** One span of a row and how it is painted. */
/** A piece of a line: its text, its tone, and the URL a click on it opens, which a host draws only when its terminal can. */
export interface Span { text: string; tone?: Tone; link?: string }

/**
 * One row of a checklist: its label part, and at the right a status in words (or a stage's count). A row that opens
 * says what it opens, and its `link` says in a word whether that has a place in the chat.
 */
/** A row of the checklist. With `wrap`, a step's name too long for its room wraps under itself instead of being cut. */
export interface ChecklistRow { left: Span[]; right?: Span[]; kind: "heading" | "now" | "next" | "gap" | "stage" | "step" | "note" | "decision"; open?: Openable; link?: Span; wrap?: boolean }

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
export const recordFootnote = "Recorded by pdd-kit on this machine. CI's trust gate decides what's proven.";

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
      const open = content.links && step.entries !== undefined && step.key !== undefined
        ? { open: { kind: "step", key: step.key, label: step.label, entries: step.entries } satisfies Openable }
        : {};
      const opens = "open" in open ? { ...open, ...linked(linkSpan(stepPlace(step.entries ?? []), content.numbered === true)) } : {};
      if (step.jump !== undefined) {
        rows.push({ kind: "step", left: [{ text: "    " }, { text: style.ascii ? "<-" : "↩", tone: "done" }, { text: " " }, { text: step.label }], right: [{ text: clockOf(step.jump.at), tone: "muted" }], ...opens });
        continue;
      }
      if (step.folded !== undefined) {
        rows.push({ kind: "step", left: [{ text: "    " }, { text: "+", tone: "muted" }, { text: " " }, { text: step.label, tone: "muted" }], ...open });
        continue;
      }
      const facts = [step.tries, step.redone === undefined ? undefined : `redone ${style.ascii ? "x" : "×"}${step.redone}`, step.repairs === undefined ? undefined : `${step.repairs} repair${step.repairs === 1 ? "" : "s"}`].filter(fact => fact !== undefined);
      rows.push({
        kind: "step",
        left: [{ text: "  " }, { text: statusMark(step.status, style), tone: step.status }, { text: " " }, { text: step.label, tone: label }],
        right: [{ text: statusWords[step.status], tone: step.status }, ...facts.length === 0 ? [] : [{ text: `, ${facts.join(", ")}`, tone: step.status }]],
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
const width = columnsOf;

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

/** `text` with the spaces inside each short parenthesis kept from breaking, such as "(try 2 of 5)", when it fits `room`. */
const keptTogether = (text: string, room: number): string =>
  text.replace(/\([^()]*\)/g, group => width(group) <= room ? group.replaceAll(" ", "\u00a0") : group);

/**
 * `text` wrapped at spaces to `room` columns a line with nothing cut: a word longer than the room is broken across
 * lines, so a selected item is named in full however long its words.
 */
function wrapWhole(text: string, room: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const joined = line === "" ? word : `${line} ${word}`;
    if (width(joined) <= room) line = joined;
    else if (width(word) <= room) {
      if (line !== "") lines.push(line);
      line = word;
    } else {
      // Too long for any line: its first piece goes after what the line holds when there is room for one character.
      const start = line === "" ? "" : `${line} `;
      const pieces = splitColumns(word, room);
      const first = splitColumns(pieces[0]!, Math.max(1, room - width(start)));
      if (width(start) < room && width(start) + width(first[0]!) <= room) {
        lines.push(start + first[0]!);
        const rest = splitColumns(word.slice(first[0]!.length), room);
        lines.push(...rest.slice(0, -1));
        line = rest.at(-1)!;
      } else {
        if (line !== "") lines.push(line);
        lines.push(...pieces.slice(0, -1));
        line = pieces.at(-1)!;
      }
    }
  }
  return [...lines, line];
}

/** The spans before a row's name: the pointer, then a step's mark and the space after it. */
const nameStart = (row: ChecklistRow): number => row.kind === "decision" ? 1 : 3;

/**
 * A row's words as units that never break, each with the text that leads it: the status, each fact after it (its
 * tries, how often it was redone, its repairs), and the link word after its dot.
 */
function wordUnits(words: readonly Span[]): { lead: string; spans: Span[] }[] {
  const units: { lead: string; spans: Span[] }[] = [];
  for (const span of words) {
    const tone = span.tone === undefined ? {} : { tone: span.tone };
    if (span.text.startsWith(", ")) for (const fact of span.text.slice(2).split(", ")) units.push({ lead: ", ", spans: [{ text: fact, ...tone }] });
    else if (span.text.trim() === "·" || span.text.trim() === "-") units.push({ lead: span.text, spans: [] });
    else if (units.length > 0 && units.at(-1)!.spans.length === 0) units.at(-1)!.spans.push(span);
    else units.push({ lead: "", spans: [span] });
  }
  return units;
}

/**
 * A selected row whose name and words don't fit on one line, in `columns` and with nothing cut: the name wrapped under
 * itself after the pointer (and a step's mark), then its words after the name's last line while they fit there, and on
 * lines of their own below the name, where the checklist puts a step's tries, never breaking a word or a fact. A fact
 * that starts a line goes dim, as the checklist's tries line does.
 */
function wrappedName(row: ChecklistRow, style: RenderStyle, columns: number): string[] {
  const at = nameStart(row);
  const prefix = row.left.slice(0, at);
  const name = row.left.slice(at);
  const indent = width(spanText(prefix));
  const tone = name[0]?.tone;
  const lines = wrapWhole(spanText(name), Math.max(1, columns - indent));
  const out = lines.map((line, index) => `${index === 0 ? paintSpans(prefix, style) : " ".repeat(indent)}${paintSpans([{ text: line, ...tone === undefined ? {} : { tone } }], style)}`);
  let used = indent + width(lines.at(-1)!);
  let first = true;
  for (const unit of wordUnits(row.right ?? [])) {
    const lead = first ? "  " : unit.lead;
    const text = spanText(unit.spans);
    if (used + width(lead) + width(text) <= columns) {
      out[out.length - 1] += `${lead}${paintSpans(unit.spans, style)}`;
      used += width(lead) + width(text);
    } else {
      // A fact that starts a line goes dim, and one longer than a line goes on over the next lines, so nothing is cut.
      const tone = unit.lead === ", " ? "muted" as const : unit.spans[0]?.tone;
      const room = Math.max(1, columns - indent - 2);
      const pieces = unit.spans.length === 1 || unit.lead === ", " ? wrapWhole(text, room) : [text];
      for (const piece of pieces) out.push(`${" ".repeat(indent + 2)}${pieces.length === 1 ? paintSpans(unit.lead === ", " ? unit.spans.map(span => ({ ...span, tone: "muted" as const })) : unit.spans, style, room) : paintSpans([{ text: piece, ...tone === undefined ? {} : { tone } }], style)}`);
      used = indent + 2 + width(pieces.at(-1)!);
    }
    first = false;
  }
  return out;
}

/** A step's tries moved off its row onto a line of their own below its label, for a screen too narrow for both. */
function triesBelow(rows: readonly ChecklistRow[]): ChecklistRow[] {
  return rows.flatMap(row => {
    const tries = row.right?.find(span => span.text.startsWith(", "));
    if (row.kind !== "step" || tries === undefined || row.wrap === true) return [row];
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
      const room = columns - indent;
      return wrap(keptTogether(spanText(rest), room), room, style).map(kept => kept.replaceAll("\u00a0", " ")).map((line, index) => {
        const painted = paintSpans([{ text: line, ...tone === undefined ? {} : { tone } }], style);
        return index === 0 ? `${paintSpans([label!], style)}${painted}` : `${" ".repeat(indent)}${painted}`;
      });
    }
    if (row.right === undefined) return row.wrap === true && columns !== undefined && row.left.length > nameStart(row) && width(spanText(row.left)) > columns ? wrappedName(row, style, columns) : [paintSpans(row.left, style, columns)];
    const plain = spanText(row.left);
    const room = column - 2;
    if (row.wrap === true && columns !== undefined && row.left.length > nameStart(row) && (width(plain) > room || width(plain) + 2 + width(spanText(row.right)) > columns)) return wrappedName(row, style, columns);
    if (columns !== undefined && stacked(row)) {
      const status = wrapText(spanText(row.right), columns, columnsOf, style.ascii ? "." : "…");
      return [paintSpans(row.left, style, columns), ...status.map(line => paintWith(style)(row.right?.[0]?.tone, line))];
    }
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
