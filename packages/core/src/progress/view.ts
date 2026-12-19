import { unwatchFile, watchFile } from "node:fs";
import { lstat } from "node:fs/promises";
import { join } from "node:path";

import type { ProofBackend } from "../backends/types.ts";
import { printedText } from "../workflows/lib/printed-path.ts";
import { progressFile, progressRoot, readProgress, RecordUnreadable, type PlanProgress } from "./progress-record.ts";
import { completionDelay } from "./completion-delay.ts";
import { chatLink, type Agent } from "./chat-place.ts";
import { openableFiles, previewFound, previewSpans, previewOf, selectedFileLine, type Preview } from "./chat-preview.ts";
import { fileLinker, linkedMarkdown, projectTargets, tuiOpensLinks, type FileLink } from "./file-links.ts";
import { fileViewLines, isMarkdown, readFileView, vsCodeOpener, type FileView } from "./file-view.ts";
import type { StepFile, StepFiles } from "./step-files.ts";
import type { ChatReader } from "./chat-readers/reader.ts";
import { planDecisions, type Decision } from "./decisions.ts";
import { checklistRows, focusPlan, layoutRows, linePrefix, statusMark, terminalStyle, progressChecklist, progressGroups, progressLine, progressNowNext, progressPercent, progressTitle, projectReloadLine, recordFootnote, type BackendTitles, type ChecklistRow, type Openable, type ProgressGroup, type RenderStyle, type Span, type StepStatus, type Tone } from "./render.ts";
import type { Drawing, GraphRows } from "./graph-view.ts";
import { metroRows } from "./metro.ts";
import { flowRows } from "./flow.ts";
import { compactRows } from "./compact-drawing.ts";
import { panelDrawing } from "./compact-rules.ts";
import { printedGraphWidth } from "./graph.ts";

/** The short name people know each backend by: its title up to the first comma, such as Verus. */
export const backendTitles = (backends: readonly ProofBackend[]): BackendTitles =>
  Object.fromEntries(backends.map(backend => [backend.id, backend.title.split(",")[0]!.trim()]));

/**
 * The titles of pdd-kit's own backends. The registry is loaded only when this is called, since it loads every backend,
 * which an agent's status line command, run every few seconds, would wait for on each run.
 */
async function registryTitles(): Promise<BackendTitles> {
  const { registry } = await import("../backends/registry.ts");
  return backendTitles(registry);
}

/** What an agent integration draws: the status line, the checklist, and what is happening now and next. */
export interface ProgressView { root: string; line: string; checklist: string[]; groups: ProgressGroup[]; title?: string; percent?: number; now?: string; nowTone?: Tone; next?: string; plan?: string; plans?: PlanSummary[] }

/** One plan in the summary a panel shows when a request has several: its slug and where it stands. */
export interface PlanSummary { slug: string; status: StepStatus }

/** Which plan a view shows instead of the one in focus, and which "+N earlier" items are open. */
export interface ViewOptions { plan?: string; expanded?: ReadonlySet<string> }

/**
 * The progress of the project `cwd` is in, as an integration draws it, or undefined when the project records none: an
 * integration then shows nothing. A record it can't read is shown as such, never hidden.
 */
export async function progressView(cwd: string, width?: number): Promise<ProgressView | undefined> {
  return await progressViewAt(await progressRoot(cwd), width);
}

/** The same, for a project whose root is already known: it reads one file and starts no program. */
export async function progressViewAt(root: string, width?: number, style: RenderStyle = {}, options: ViewOptions = {}): Promise<ProgressView | undefined> {
  return (await snapshot(root, options))?.render(width, style);
}

/** Where a plan stands as a whole: done once shipped, stopped when blocked or failed, to do before its first step. */
function planStatus(plan: PlanProgress): StepStatus {
  if (plan.step === undefined) return "to-do";
  if (plan.step === "ship.done") return "done";
  return plan.step === "blocked" || plan.step === "failed" ? "stopped" : "now";
}

type RenderView = (width?: number, style?: RenderStyle) => ProgressView;
type ShowStatus = (render: RenderView | undefined) => void;

async function snapshot(root: string, options: ViewOptions = {}): Promise<{ render: RenderView; plan?: PlanProgress } | undefined> {
  try {
    const read = await readProgress(root);
    const chosen = options.plan;
    const record = chosen !== undefined && read.active?.kind !== "quick" && read.plans.some(plan => plan.slug === chosen) ? { ...read, active: { kind: "plan" as const, slug: chosen } } : read;
    if (record.plans.length === 0 && record.setup.length === 0 && record.quick === undefined) return undefined;
    // Only a backend's setup names it, so a record with none needs no titles.
    const titles = record.setup.length === 0 ? {} : await registryTitles();
    const plan = focusPlan(record);
    const title = progressTitle(record);
    const { now, next, tone } = progressNowNext(record, titles);
    return {
      plan: record.active?.kind === "quick" || record.active?.kind === "setup" ? undefined : plan,
      render: (width, style) => ({
        root, line: progressLine(record, titles, width, style), ...tone === undefined ? {} : { nowTone: tone },
        checklist: progressChecklist(record, titles, { footnote: true }), groups: progressGroups(record, titles, options.expanded === undefined ? {} : { expanded: options.expanded }),
        ...record.plans.length > 1 && record.active?.kind !== "quick" ? { plans: record.plans.map(entry => ({ slug: entry.slug, status: planStatus(entry) })) } : {},
        now, ...next === undefined ? {} : { next },
        ...title === undefined ? {} : { title },
        ...plan === undefined || record.active?.kind === "quick" ? {} : { percent: progressPercent(plan.step), plan: plan.slug },
      }),
    };
  } catch (error) {
    if (!(error instanceof RecordUnreadable)) throw error;
    return { render: () => ({ root, line: `${linePrefix} · The progress record can't be read: run pdd-kit tool progress show for why`, checklist: [], groups: [] }) };
  }
}

function redrawDelay(plan: PlanProgress | undefined): number {
  const last = plan?.history.at(-1);
  if (last === undefined || plan?.step === undefined) return -1;
  const completedAt = Date.parse(last.at);
  const now = Date.now();
  if (!Number.isSafeInteger(completedAt) || !Number.isSafeInteger(now)) return -1;
  return completionDelay(plan.step, last.step, completedAt, now);
}

async function passiveSnapshot(root: string) {
  const view = await snapshot(root);
  const delay = redrawDelay(view?.plan);
  return { delay, render: delay === 0 ? undefined : view?.render };
}

export async function statusViewAt(root: string, width?: number, style?: RenderStyle): Promise<ProgressView | undefined> {
  return (await passiveSnapshot(root)).render?.(width, style);
}

/** Calls `onChange` each time the project's progress record changes, until the returned function is called. */
export function watchProgress(root: string, onChange: () => void, intervalMs = 1000): () => void {
  const file = progressFile(root);
  const listener = () => onChange();
  watchFile(file, { interval: intervalMs, persistent: false }, listener);
  return () => unwatchFile(file, listener);
}

/** Where an agent's terminal shows PDD Kit's status line: a keyed status, cleared with undefined. */
export interface ProgressSurface {
  setStatus(key: string, text: string | undefined): void;
  /** Colours the one phrase of the line that needs the person, with the agent's theme; the line stays plain without it. */
  paint?(tone: Tone, text: string): string;
}

/** Keeps one agent session's status line in step with the project's progress record. */
export interface ProgressDisplay {
  /** Draws the progress of the project `cwd` is in on `surface`, and redraws it whenever the record changes. */
  start(cwd: string, surface: ProgressSurface | ShowStatus): Promise<void>;
  /** Draws it again now, as after a tool ran. */
  refresh(cwd?: string): Promise<void>;
  /** Stops redrawing and clears what it drew. */
  stop(): void;
}

export const progressKey = "pdd-kit";

/** The terminal a status line is drawn in, such as process.stdout: how many columns it has, and when that changes. */
export interface ProgressTerminal {
  readonly columns?: number;
  on(event: "resize", listener: () => void): unknown;
  off(event: "resize", listener: () => void): unknown;
}

function keyedStatus(surface: ProgressSurface, terminal?: ProgressTerminal): ShowStatus {
  let previous: string | undefined | null = null;
  const style = { paint: surface.paint?.bind(surface) };
  return render => {
    const line = render?.(terminal?.columns || undefined, style).line;
    if (previous === line) return;
    previous = line;
    surface.setStatus(progressKey, line);
  };
}

async function folderIdentity(root: string): Promise<string | undefined> {
  const folder = await lstat(root, { bigint: true }).catch(() => undefined);
  return folder && `${folder.dev}:${folder.ino}`;
}

async function displayProject(cwd: string) {
  const root = await progressRoot(cwd).catch(() => cwd);
  const identity = await folderIdentity(root);
  const reload: RenderView = (width, style) => ({ root, line: projectReloadLine(width, style), checklist: [], groups: [], nowTone: "attention" });
  const read = async () => {
    if (identity !== undefined && identity === await folderIdentity(root)) {
      const view = await passiveSnapshot(root);
      if (identity === await folderIdentity(root)) return view;
    }
    return { delay: -1, render: reload };
  };
  return { root, read };
}

function followProject(cwd: string, show: ShowStatus, terminal?: ProgressTerminal) {
  const project = displayProject(cwd);
  let unwatch: (() => void) | undefined;
  let timer: NodeJS.Timeout | undefined;
  let generation = 0;
  const draw = async () => {
    const mine = ++generation;
    const { root, read } = await project;
    if (mine !== generation) return;
    if (!unwatch) {
      unwatch = watchProgress(root, redraw);
      terminal?.on("resize", redraw);
    }
    const view = await read().catch(() => undefined);
    if (mine !== generation) return;
    clearTimeout(timer);
    if (view !== undefined && view.delay > 0) timer = setTimeout(redraw, view.delay).unref();
    show(view?.render);
  };
  const redraw = () => {
    if (unwatch) void draw();
  };
  const stop = () => {
    generation++;
    clearTimeout(timer);
    if (!unwatch) return;
    unwatch();
    unwatch = undefined;
    terminal?.off("resize", redraw);
    show(undefined);
  };
  return { cwd, show, draw, stop };
}

/**
 * A display of the status line. Given the `terminal`, it fits the line to the terminal's width, giving up what comes
 * next and then the bar before it cuts any words, and fits it again when the terminal is resized.
 */
export function progressDisplay(terminal?: ProgressTerminal): ProgressDisplay {
  let current: ReturnType<typeof followProject> | undefined;
  const follow = (cwd: string, show: ShowStatus) => {
    current?.stop();
    current = followProject(cwd, show, terminal);
    return current.draw();
  };
  return {
    start: (cwd, surface) => follow(cwd, typeof surface === "function" ? surface : keyedStatus(surface, terminal)),
    async refresh(cwd) {
      if (!current) return;
      if (cwd && cwd !== current.cwd) return follow(cwd, current.show);
      await current.draw();
    },
    stop() {
      current?.stop();
      current = undefined;
    },
  };
}

/** A key the panel acts on, as the agent's terminal reads it. */
export type PanelKey = "up" | "down" | "open" | "page-up" | "page-down" | "switch-view" | "next-plan" | "paste" | "open-in-editor" | FileKey;

/** The key that opens a preview's numbered file: 1 to 9. */
export type FileKey = `file-${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

/** What a progress panel needs from the agent's terminal: how to redraw, close, read a key, and measure and style text. */
export interface ProgressPanelHost {
  requestRender(): void;
  close(): void;
  /** Whether a key the panel received closes it: Esc, or q as in most terminal tools. In a preview, it goes back to the list. */
  isClose(data: string): boolean;
  /** Which of the panel's keys `data` is: the arrows, Enter, Page Up and Page Down. Without it, only the plain characters (`j`, `k`, `g`, Tab, `p`, `o`, 1 to 9) and Esc work. */
  keyOf?(data: string): PanelKey | undefined;
  /** How many columns `text` takes on screen. */
  measure(text: string): number;
  /** `text` cut to `width` columns. */
  fit(text: string, width: number): string;
  /**
   * Colours `text` with the agent's theme: a status's colour, bold for what leads, a quieter colour for what recedes.
   * Colour only repeats what the marks and words already say.
   */
  paint?(tone: Tone, text: string): string;
  /** How many rows the panel may take, so a long preview scrolls. Default: 24. */
  rows?(): number;
  /** Readers of the agent's own chats, through its plugin API, tried before pdd-kit's own. */
  readers?: Partial<Record<Agent, ChatReader>>;
  /** Puts `text` in the agent's prompt, for the person to send. The preview offers `p` only when the host has this. */
  putInPrompt?(text: string): void;
  /** Whether the terminal shows only ASCII marks, as for TERM=dumb. */
  ascii?: boolean;
  /** Which view the panel opens on: the checklist (/pdd-status) or the graph (/pdd-graph). `g` switches between them. */
  view?: PanelView;
  /** Which drawing the graph view uses while both candidates exist. Default: the metro map. */
  drawing?: Drawing;
  /** Renders Markdown `text` as lines `width` wide in the agent's theme. Without it, a Markdown file shows as its text. */
  renderMarkdown?(text: string, width: number): readonly string[];
  /** Opens the project file `path` at `line` in the person's editor. Default: VS Code when `code` is on PATH; the file view offers `o` only when there is one. */
  openInEditor?(path: string, line: number): void;
  /**
   * Makes `text` open `url` on a click, as an OSC 8 hyperlink. Pass it only when the terminal shows them: then a step's
   * files and the links in a Markdown file open in the person's default app, or in VS Code with `PDD_KIT_FILE_LINKS=vscode`.
   */
  hyperlink?(text: string, url: string): string;
  /**
   * Whether the TUI opens a clicked link itself, as a fullscreen TUI that handles the mouse does, rather than the
   * terminal. Then links show only where the system's opener is there (`tuiOpensLinks`): without it, a step's files and a
   * Markdown file's links to the project show as plain text. Default: false, the terminal opens them.
   */
  opensLinksItself?: boolean;
}

/** The panel's two views of the same items. */
export type PanelView = "checklist" | "graph";

/** A panel over the chat that shows the whole checklist, follows the record while open, and closes on Esc. */
export interface ProgressPanel {
  render(width: number): string[];
  invalidate(): void;
  handleInput(data: string): boolean;
  dispose(): void;
}

export const panelCloseCue = "Esc to close";

/** The cues a panel's bottom edge names, each key with its action, in the order they are dropped on a narrow screen: last first. */
export const panelCues = {
  list: ["↑↓ choose", "Enter open", "Esc close"],
  checklist: ["↑↓ choose", "Enter open", "g graph", "Esc close"],
  graph: ["↑↓ choose", "Enter open", "g checklist", "Esc close"],
  preview: ["↑↓ scroll", "p put in prompt", "Esc back"],
  files: ["↑↓ choose file", "Enter open", "PgUp/PgDn scroll", "p put in prompt", "Esc back"],
  file: ["↑↓ scroll", "o open in editor", "Esc back"],
} as const;

/** What a panel shows: its heading (the plan and how far it is), what is happening now and next, the stages, and the plan's answered questions. */
export interface PanelContent { heading?: string; now?: string; nowTone?: Tone; next?: string; groups: readonly ProgressGroup[]; decisions?: readonly Decision[]; plans?: readonly PlanSummary[]; plan?: string }

type BoxHost = Pick<ProgressPanelHost, "measure" | "fit" | "paint" | "ascii">;

/**
 * The box's title in `room` columns: whole when it fits; else without "PDD Kit", then with the plan's name cut, so the
 * percentage stays in view.
 */
function fittedHeading(heading: string, room: number, host: Pick<BoxHost, "measure" | "fit">): string {
  if (host.measure(heading) <= room) return heading;
  const short = heading.replace(/^PDD Kit [·-] /, "");
  if (host.measure(short) <= room) return short;
  const parts = /^(.*)( [·-] \d+%)$/.exec(short);
  if (parts === null || host.measure(parts[2]!) + 1 > room) return short;
  return `${host.fit(parts[1]!, room - host.measure(parts[2]!))}${parts[2]}`;
}

/**
 * The cues the bottom edge has room for in `room` columns: from the right, every cue but the view switch (g) and the
 * last drops first; then the last keeps only its key, as "Esc"; then the view switch drops.
 */
function fittedCues(cues: readonly string[], room: number, dot: string, host: Pick<BoxHost, "measure">): string[] {
  let shown = [...cues];
  const fits = () => host.measure(shown.join(dot)) <= room;
  for (let at = shown.length - 2; at >= 0 && !fits(); at--) if (!shown[at]!.startsWith("g ")) shown.splice(at, 1);
  if (!fits() && shown.length > 1 && shown.at(-1)!.includes(" ")) shown = [...shown.slice(0, -1), shown.at(-1)!.split(" ")[0]!];
  if (!fits() && shown.length > 1) shown = [shown.at(-1)!];
  return shown;
}

/** `lines` in a box titled `heading`, the cues in its bottom edge, as many of them as fit, the box at most `width` wide. */
function boxed(heading: string, lines: readonly string[], cues: readonly string[], width: number, natural: number, host: BoxHost): string[] {
  const dot = host.ascii ? " - " : " · ";
  if (width < 5) return [host.paint?.("strong", heading) ?? heading, ...lines, host.paint?.("muted", cues.join(dot)) ?? cues.join(dot)].map(line => host.fit(line, Math.max(1, width)));
  const whole = ` ${host.paint?.("strong", heading) ?? heading} `;
  const inner = Math.max(1, Math.min(Math.max(natural, host.measure(whole) + 2, host.measure(` ${cues.join(dot)} `) + 2) + 2, width - 2));
  const shortHeading = fittedHeading(heading, inner - 3, host);
  const title = ` ${host.paint?.("strong", shortHeading) ?? shortHeading} `;
  const cue = ` ${fittedCues(cues, inner - 3, dot, host).join(dot)} `;
  const box = host.ascii ? { across: "-", down: "|", top: ["+", "+"], bottom: ["+", "+"] } : { across: "─", down: "│", top: ["╭", "╮"], bottom: ["╰", "╯"] };
  const edge = (left: string, label: string, right: string) => `${left}${box.across}${label}${box.across.repeat(Math.max(0, inner - host.measure(label) - 1))}${right}`;
  const room = Math.max(1, inner - 2);
  const row = (whole: string) => {
    const line = host.measure(whole) > room ? host.fit(whole, room) : whole;
    return `${box.down} ${line}${" ".repeat(Math.max(0, room - host.measure(line)))} ${box.down}`;
  };
  const fittedCue = host.fit(cue, Math.max(1, inner - 1));
  return [edge(box.top[0]!, host.fit(title, Math.max(1, inner - 1)), box.top[1]!), ...lines.map(row), edge(box.bottom[0]!, host.paint?.("muted", fittedCue) ?? fittedCue, box.bottom[1]!)];
}

const styleOf = (host: BoxHost): RenderStyle => ({ ...host.ascii ? { ascii: true } : {}, ...host.paint === undefined ? {} : { paint: host.paint } });

/** The rows a panel's list shows: the checklist with what each step opens, or a line saying there's no progress. */
export function panelChecklist(content: PanelContent, style: RenderStyle = {}): ChecklistRow[] {
  return content.groups.length === 0
    ? [{ kind: "heading", left: [{ text: "No verification in progress in this project." }] }]
    : checklistRows({ now: content.now, ...content.nowTone === undefined ? {} : { nowTone: content.nowTone }, next: content.next, groups: content.groups, footnote: true, links: true, ...content.decisions === undefined ? {} : { decisions: content.decisions } }, style);
}

/**
 * `rows` with the row that opens `selected` marked by a pointer and in bold, so the choice never rests on colour alone.
 * That row wraps instead of cutting its name or words, so the selection is always named in full.
 */
function pointed(rows: readonly ChecklistRow[], selected: string | undefined, style: RenderStyle): ChecklistRow[] {
  return rows.map(row => {
    if (row.open === undefined || row.open.key !== selected) return row;
    const [, ...rest] = row.left;
    return { ...row, wrap: true, left: [{ text: style.ascii ? "> " : "▸ ", tone: "strong" }, ...rest.map(span => span.text.trim() === "" || (span.tone !== "muted" && span.tone !== undefined) ? span : { ...span, tone: "strong" as const })] };
  });
}

/**
 * The progress in a box titled PDD Kit and its heading, with the keys in its bottom edge. It opens on what is happening
 * now and what is next, then each stage with its count at the right and its steps below it, each with its mark and its
 * status in words in one column, so the panel reads the same to a screen reader and in monochrome. A step that was
 * recorded, and each answered question, ends with a word that says whether it links to the chat; `selected` names the
 * one the pointer is on. It ends, as the printed checklist does, by saying the record is what pdd-kit noted on this machine.
 */
export function panelRows(content: PanelContent, width: number, host: BoxHost, selected?: string, listCues: readonly string[] = panelCues.list, idleCues: readonly string[] = [panelCloseCue]): string[] {
  const style = styleOf(host);
  const rows = [...plansRow(content, style), ...pointed(panelChecklist(content, style), selected, style)];
  const heading = `PDD Kit${content.heading === undefined ? "" : ` · ${content.heading}`}`;
  const opens = rows.some(row => row.open !== undefined);
  const cues = opens ? listCues : idleCues;
  const natural = Math.max(...layoutRows(rows.filter(row => row.kind !== "note"), style).map(line => host.measure(line)));
  const inner = Math.max(1, Math.min(Math.max(natural, host.measure(heading) + 4) + 2, width - 2));
  return boxed(host.ascii ? heading.replaceAll("·", "-") : heading, layoutRows(rows, style, Math.max(1, inner - 2)), cues.map(cue => host.ascii ? cue.replace("↑↓", "Up/Down") : cue), width, natural, host);
}

/** The graph view's cues when it has nothing to choose: it still names the view `g` goes back to. */
const idleGraphCues = panelCues.graph.filter(cue => cue !== "↑↓ choose" && cue !== "Enter open");

/** The checklist's cues in the panel when it has nothing to choose: it still names the view `g` switches to. */
const idleChecklistCues = panelCues.checklist.filter(cue => cue !== "↑↓ choose" && cue !== "Enter open");

/** The drawing, or nothing when its layout faults, so the panel shows the checklist rather than break the agent's screen. */
function drawnOrNothing(draw: () => Span[][]): Span[][] | undefined {
  try {
    return draw();
  } catch {
    return undefined;
  }
}

/** The drawing each candidate's name stands for. */
export const graphDrawings: Readonly<Record<Drawing, GraphRows>> = { metro: metroRows, flow: flowRows, compact: compactRows };

/** The plans a request needs, each with its mark, the shown one in bold: `plans  ✓ ledger  ● refunds  ○ payouts`. */
function plansRow(content: PanelContent, style: RenderStyle): ChecklistRow[] {
  if (content.plans === undefined || content.plans.length < 2) return [];
  return [{ kind: "heading", left: [{ text: "plans", tone: "muted" }, ...content.plans.flatMap(plan => [{ text: "  " }, { text: statusMark(plan.status, style), tone: plan.status }, { text: " " }, { text: plan.slug, ...plan.slug === content.plan ? { tone: "strong" as const } : {} }])] }];
}

/** The selected item, named as the checklist names it, after the checklist's pointer: `▸ ● Reviewers agree with the contracts   now, try 2 of 5`. */
function selectedRow(groups: readonly ProgressGroup[], selected: string | undefined, style: RenderStyle): ChecklistRow[] {
  const item = selected === undefined ? undefined : groups.flatMap(group => group.items).find(entry => entry.key === selected);
  if (item === undefined) return [];
  const rows = checklistRows({ groups: [{ label: "", status: item.status, mark: item.mark, items: [item] }], links: true }, style).filter(row => row.kind === "step");
  return pointed(rows.map(row => ({ ...row, wrap: true, open: { kind: "step", key: item.key!, label: item.label, entries: item.entries ?? [] } })), selected, style).map(row => ({ ...row, left: row.left.map((span, index) => index === 0 ? span : span.text === "    " ? { text: "" } : span) }));
}

/** The selected answered question, named as the checklist names it, after the checklist's pointer: `▸ Mode`. */
function selectedDecision(decisions: readonly Decision[] | undefined, selected: string | undefined, style: RenderStyle): ChecklistRow[] {
  if (decisions === undefined) return [];
  const rows = checklistRows({ groups: [], links: true, decisions }, style).filter(row => row.kind === "decision" && row.open?.key === selected);
  return pointed(rows, selected, style);
}

/**
 * The progress as a graph, in the same box as the checklist: the same title, Now and Next, Set up and the record note,
 * with `drawing` in place of the plan's stages, and below it the selected item in the checklist's own words. A selected
 * setup or quick check row keeps the checklist's pointer at the top instead, and a selected answered question is named below.
 */
export function graphPanelRows(content: PanelContent, width: number, host: BoxHost, selected: string | undefined, drawing: Drawing): string[] {
  if (content.groups.length === 0) return panelRows(content, width, host, selected, panelCues.graph, idleGraphCues);
  const style = styleOf(host);
  const plain = { ...style, paint: undefined } satisfies RenderStyle;
  const planGroups = content.groups.filter(group => group.label === "Plan" || group.label === "Prove" || group.label === "Ship");
  const otherGroups = content.groups.filter(group => !planGroups.includes(group));
  const heading = `PDD Kit${content.heading === undefined ? "" : ` · ${content.heading}`}`;
  const inner = Math.max(1, width - 4);
  const topRows = checklistRows({ now: content.now, ...content.nowTone === undefined ? {} : { nowTone: content.nowTone }, next: content.next, groups: otherGroups, links: true }, style);
  const top = [...plansRow(content, style), ...pointed(topRows, selected, style)];
  const topLines = layoutRows(top, style, inner);
  const drawn = planGroups.length === 0 ? [] : drawnOrNothing(() => graphDrawings[drawing]({ groups: planGroups, ...selected === undefined ? {} : { selected } }, inner, style));
  if (drawn === undefined) return panelRows(content, width, host, selected, panelCues.graph, idleGraphCues);
  const paintSpan = (span: Span) => span.tone === undefined || host.paint === undefined ? span.text : host.paint(span.tone, span.text);
  const drawnLines = drawn.map(row => row.map(paintSpan).join(""));
  const named = [...selectedRow(planGroups, selected, style), ...selectedDecision(content.decisions, selected, style)];
  // The compact box leaves out the record note, so it fits a short terminal; the checklist and the full drawings keep it.
  const note = drawing === "compact" && drawn.length > 0 ? [] : [...named.length > 0 || drawn.length === 0 ? [{ kind: "gap" as const, left: [] }] : [], { kind: "note" as const, left: [{ text: recordFootnote, tone: "muted" as const }] }];
  const bottom: ChecklistRow[] = [...named, ...note];
  const natural = Math.max(host.measure(heading) + 4, ...layoutRows(top.filter(row => row.kind !== "note"), plain).map(line => host.measure(line)), ...drawn.map(row => row.reduce((sum, span) => sum + host.measure(span.text), 0)), ...layoutRows(bottom.filter(row => row.kind !== "note"), plain).map(line => host.measure(line)));
  const room = Math.max(1, Math.min(natural, inner));
  const lines = [...topLines, ...topLines.length > 0 && drawnLines.length > 0 ? [""] : [], ...drawnLines, ...drawnLines.length > 0 && bottom.length > 0 ? [""] : [], ...layoutRows(bottom, style, room)].map(line => host.measure(line) > inner ? host.fit(line, inner) : line);
  const opens = content.groups.some(group => group.items.some(item => item.key !== undefined)) || (content.decisions ?? []).length > 0;
  const cues = (opens ? panelCues.graph : idleGraphCues).map(cue => host.ascii ? cue.replace("↑↓", "Up/Down") : cue);
  return boxed(host.ascii ? heading.replaceAll("·", "-") : heading, lines, cues, width, room, host);
}

/**
 * Whether a drawing cuts any of its own text at `width`, in the style it will be drawn in and with any of `selections`
 * selected, or faults: then it doesn't fit, whatever the rows. A cut ends in its style's ellipsis: "…" in Unicode, and
 * in ASCII "." on the metro map and "..." at a row's end on the flow chart. Below 4 columns a cut may have no room for
 * its ellipsis, so a drawing that narrow counts as cutting.
 */
function drawingCuts(content: PanelContent, width: number, drawing: "metro" | "flow", host: BoxHost, selections: readonly (string | undefined)[]): boolean {
  const planGroups = content.groups.filter(group => group.label === "Plan" || group.label === "Prove" || group.label === "Ship");
  if (planGroups.length === 0) return false;
  const inner = Math.max(1, width - 4);
  if (inner < 4) return true;
  const style: RenderStyle = host.ascii ? { ascii: true } : {};
  const cut = (row: readonly Span[]) => {
    const text = row.map(span => span.text).join("");
    return !host.ascii ? text.includes("…") : drawing === "metro" ? text.includes(".") : text.trimEnd().endsWith("...");
  };
  return selections.some(selected => {
    const drawn = drawnOrNothing(() => graphDrawings[drawing]({ groups: planGroups, ...selected === undefined ? {} : { selected } }, inner, style));
    return drawn === undefined || drawn.some(cut);
  });
}

/**
 * The graph view for the room the panel has (§5.7 of the /pdd-graph design): the person's drawing, metro or flow, when
 * its whole box, with the tallest selected row any item gives, fits `rows` lines and the drawing cuts none of its text;
 * else the compact line from 24 columns; else the checklist. `compact` forces the compact line. Nothing is stored, so
 * the panel decides again at every render, and a resize brings the chosen drawing back.
 */
export function graphViewRows(content: PanelContent, width: number, host: BoxHost, selected: string | undefined, drawing: Drawing, rows: number): string[] {
  const chosen = drawing === "flow" ? "flow" : "metro";
  // A width that isn't a whole number is made one once, here: a fraction is rounded down, and a width that isn't
  // finite, or is below 1, is the printed graph's. Like a height that isn't one, it gives no room to measure, so the panel draws what
  // was asked for at that width: the person's drawing, or the compact line when it is forced.
  if (!Number.isSafeInteger(width)) return graphPanelRows(content, Number.isFinite(width) && width >= 1 ? Math.min(Math.floor(width), Number.MAX_SAFE_INTEGER) : printedGraphWidth, host, selected, drawing === "compact" ? "compact" : chosen);
  const full = drawing === "compact" ? [] : graphPanelRows(content, width, host, selected, chosen);
  const keys = drawing === "compact" ? [] : panelChecklist(content).flatMap(row => row.open === undefined ? [] : [row.open.key]);
  const tallest = Math.max(full.length, ...keys.map(key => graphPanelRows(content, width, host, key, chosen).length));
  const cuts = drawing !== "compact" && drawingCuts(content, width, chosen, host, [selected, ...keys]);
  // A height that isn't a whole number gives no room to measure, so the panel draws what was asked for, as `show` does:
  // the person's drawing, or the compact line when it is forced.
  if (!Number.isSafeInteger(tallest) || !Number.isSafeInteger(rows)) return drawing === "compact" ? graphPanelRows(content, width, host, selected, "compact") : full;
  const shown = panelDrawing(chosen, tallest, rows, cuts, width, drawing === "compact");
  if (shown === "compact") return graphPanelRows(content, width, host, selected, "compact");
  if (shown === "checklist") return panelRows(content, width, host, selected, panelCues.graph, idleGraphCues);
  return full;
}

/** A preview in a box: `scroll` lines down, as many lines as `height` holds, and the keys it takes in its bottom edge. */
export function previewRows(preview: Preview, width: number, height: number, scroll: number, host: BoxHost & { putInPrompt?: unknown; hyperlink?: ProgressPanelHost["hyperlink"] }, selectedFile?: number, link?: FileLink): string[] {
  const style = styleOf(host);
  const inner = Math.max(1, width - 4);
  const files = openableFiles(preview.files).length;
  const linking = host.hyperlink === undefined || link === undefined ? {} : { link };
  const lines = previewSpans(preview, inner, style, { numberFiles: true, measure: host.measure, ...linking, ...files > 0 ? { selectedFile: selectedFile ?? 0 } : {} }).map(spans => spans.map(span => {
    const painted = span.tone === undefined || host.paint === undefined ? span.text : host.paint(span.tone, span.text);
    return span.link === undefined || host.hyperlink === undefined ? painted : host.hyperlink(painted, span.link);
  }).join(""));
  const room = Math.max(1, height - 2);
  const top = Math.max(0, Math.min(scroll, lines.length - room));
  const cues = (files > 0 ? panelCues.files : panelCues.preview).filter(cue => cue !== "p put in prompt" || (host.putInPrompt !== undefined && preview.place !== undefined)).map(cue => host.ascii ? cue.replace("↑↓", "Up/Down") : cue);
  return boxed("PDD Kit", lines.slice(top, top + room), cues, width, inner, host);
}

/** A file in a box titled with its path and section: `scroll` lines down, as many as `height` holds, and its keys. */
export function fileRows(view: FileView, lines: readonly string[], width: number, height: number, scroll: number, host: BoxHost & { openInEditor?: unknown }): string[] {
  const room = Math.max(1, height - 2);
  const top = Math.max(0, Math.min(scroll, lines.length - room));
  const cues = panelCues.file.filter(cue => cue !== "o open in editor" || host.openInEditor !== undefined).map(cue => host.ascii ? cue.replace("↑↓", "Up/Down") : cue);
  const title = `${view.path}${view.anchor === undefined ? "" : `#${view.anchor}`}`;
  const inner = Math.max(1, width - 4);
  const visible = lines.slice(top, top + room).map(line => host.measure(line) > inner ? host.fit(line, inner) : line);
  return boxed(`PDD Kit${host.ascii ? " - " : " · "}${printedText(title)}`, visible, cues, width, inner, host);
}

/**
 * The panel for the project `cwd` is in: it reads the record now, and again each time the record changes while open.
 * The arrows move a pointer over the steps and answered questions, Enter opens one, and its preview reads the chat
 * around it; Esc goes back to the list, and from the list closes the panel.
 */
export function progressPanel(cwd: string, given: ProgressPanelHost): ProgressPanel {
  const editor = given.openInEditor ?? vsCodeOpener();
  const withEditor: ProgressPanelHost = editor === undefined ? given : { ...given, openInEditor: editor };
  const host: ProgressPanelHost = given.ascii === undefined && terminalStyle(process.env, true).ascii ? { ...withEditor, ascii: true } : withEditor;
  let content: PanelContent = { groups: [] };
  let unwatch: (() => void) | undefined;
  let closed = false;
  let selected: string | undefined;
  let open: { target: Openable; preview: Preview; scroll: number; file: number; files: StepFiles | undefined; followFile?: { width: number; height: number }; request?: AbortController } | undefined;
  let view: PanelView = host.view ?? "checklist";
  let chosenPlan: string | undefined;
  const expanded = new Set<string>();
  let lastWidth = 80;
  let readRequest = 0;
  let loadRequest = 0;
  let reading: { view: FileView; scroll: number; layout: (width: number) => readonly string[]; lines?: { width: number; lines: readonly string[] } } | undefined;
  const aborter = new AbortController();
  const previews = new Map<string, Preview>();
  const shown = ({ preview, files }: NonNullable<typeof open>): Preview => files === undefined ? preview : { ...preview, files };
  const root = progressRoot(cwd).catch(() => cwd);
  let link: FileLink | undefined;
  void root.then(at => {
    link = host.hyperlink === undefined ? undefined : fileLinker(at, host.opensLinksItself !== true || tuiOpensLinks());
  });
  const openables = () => panelChecklist(content).flatMap(row => row.open === undefined ? [] : [row.open]);
  const load = async () => {
    const request = ++loadRequest;
    const at = await root;
    const shown = await progressViewAt(at, undefined, {}, { ...chosenPlan === undefined ? {} : { plan: chosenPlan }, expanded }).catch(() => undefined);
    const decisions = shown?.plan === undefined ? [] : await planDecisions(at, shown.plan).catch(() => []);
    if (closed || request !== loadRequest) return;
    content = { groups: shown?.groups ?? [], ...shown?.title === undefined ? {} : { heading: shown.title }, ...shown?.now === undefined ? {} : { now: shown.now }, ...shown?.nowTone === undefined ? {} : { nowTone: shown.nowTone }, ...shown?.next === undefined ? {} : { next: shown.next }, ...decisions.length === 0 ? {} : { decisions }, ...shown?.plans === undefined ? {} : { plans: shown.plans }, ...shown?.plan === undefined ? {} : { plan: shown.plan } };
    const keys = openables().map(entry => entry.key);
    const isMove = (key: string) => key.startsWith("jump:") || key.startsWith("fold:");
    if (selected === undefined || !keys.includes(selected)) selected = keys.findLast((key, index) => openables()[index]!.kind === "step" && !isMove(key)) ?? keys[0];
    if (open !== undefined) void loadFiles(open);
    host.requestRender();
  };
  const loadFiles = async (current: NonNullable<typeof open>) => {
    const { target } = current;
    if (target.kind !== "step" || target.key === "quick") return;
    current.request?.abort();
    current.request = new AbortController();
    const { signal } = current.request;
    const [at, { stepFiles }] = await Promise.all([root, import("./step-files.ts")]);
    if (closed || current !== open || signal.aborted) return;
    const files = await stepFiles(at, target, signal).catch(() => undefined);
    if (closed || current !== open || signal.aborted) return;
    const chosen = openableFiles(current.files)[current.file];
    const next = openableFiles(files);
    const index = chosen === undefined ? -1 : next.findIndex(file => file.path === chosen.path && file.anchor === chosen.anchor);
    current.files = files;
    current.file = index >= 0 ? index : Math.max(0, Math.min(current.file, next.length - 1));
    if (next.length > 0) keepFileInView(current);
    else current.followFile = undefined;
    host.requestRender();
  };
  const show = async (target: Openable) => {
    const key = JSON.stringify(target);
    const cached = previews.get(key);
    const initial = cached === undefined || cached.chat.state === "loading" ? previewOf(target) : cached;
    if (initial.chat.state === "loading") previews.set(key, initial);
    readRequest++;
    open = { target, preview: initial, scroll: 0, file: 0, files: undefined };
    host.requestRender();
    void loadFiles(open);
    if (initial.chat.state !== "loading") return;
    const { findChatPlace, readerContext, withHostReaders } = await import("./chat-find.ts");
    if (closed || open?.preview !== initial) return;
    const readers = withHostReaders(host.readers ?? {});
    const result = await findChatPlace(initial.place, readerContext(await root, aborter.signal), readers).catch(() => undefined);
    if (closed || result === undefined || previews.get(key) !== initial) return;
    const preview = previewFound(initial, result, readers);
    previews.set(key, preview);
    if (open?.preview !== initial) return;
    open.preview = preview;
    host.requestRender();
  };
  void root.then(at => {
    if (!closed) unwatch = watchProgress(at, () => void load());
  });
  void load();
  const dispose = () => {
    closed = true;
    open?.request?.abort();
    aborter.abort();
    unwatch?.();
  };
  const move = (by: number) => {
    const keys = openables().map(entry => entry.key);
    if (keys.length === 0) return;
    const at = selected === undefined ? -1 : keys.indexOf(selected);
    selected = keys[Math.max(0, Math.min(keys.length - 1, at + by))];
    host.requestRender();
  };
  // The terminal's rows as the host reports them: the graph view checks them as given, so a height that isn't a whole
  // number draws what was asked for, and a preview takes at least 3 rows, or 24 when the height isn't a number.
  const rows = () => host.rows?.() ?? 24;
  const height = () => Number.isFinite(rows()) ? Math.max(3, Math.floor(rows())) : 24;
  const page = () => Math.max(1, height() - 3);
  const readLines = (width: number) => {
    if (reading === undefined) return [];
    const inner = Math.max(1, width - 4);
    if (reading.lines?.width !== inner) reading.lines = { width: inner, lines: reading.layout(inner) };
    return reading.lines.lines;
  };
  const keepFileInView = (current: NonNullable<typeof open>) => {
    const line = selectedFileLine(shown(current), Math.max(1, lastWidth - 4), current.file, styleOf(host), host.measure);
    if (line === undefined) return;
    current.followFile = { width: lastWidth, height: height() };
    const room = Math.max(1, current.followFile.height - 2);
    const margin = room >= 3 ? 1 : 0;
    if (current.file === 0 && line < room) current.scroll = 0;
    else if (line - margin < current.scroll) current.scroll = Math.max(0, line - margin);
    else if (line + margin >= current.scroll + room) current.scroll = line + margin + 1 - room;
  };
  const read = async (file: StepFile) => {
    const request = ++readRequest;
    const at = await root;
    if (closed || open === undefined || request !== readRequest) return;
    const view = await readFileView(at, file);
    if (closed || view === undefined || open === undefined || request !== readRequest) return;
    const { renderMarkdown } = host;
    if (renderMarkdown !== undefined && isMarkdown(view.path)) view.text = linkedMarkdown(view.text, view.path, projectTargets(at, link), view.firstLine);
    reading = { view, scroll: 0, layout: width => fileViewLines(view, width, { ...renderMarkdown === undefined ? {} : { renderMarkdown }, measure: host.measure }) };
    host.requestRender();
  };
  return {
    render: width => {
      lastWidth = width;
      if (reading !== undefined) return fileRows(reading.view, readLines(width), width, height(), reading.scroll, host);
      if (open?.followFile !== undefined && (open.followFile.width !== width || open.followFile.height !== height())) keepFileInView(open);
      return open !== undefined ? previewRows(shown(open), width, height(), open.scroll, host, open.file, link)
        : view === "graph" ? graphViewRows(content, width, host, selected, host.drawing ?? "metro", rows() < 3 && Number.isSafeInteger(rows()) ? 3 : rows())
        : panelRows(content, width, host, selected, panelCues.checklist, idleChecklistCues);
    },
    invalidate() {
      if (reading !== undefined) reading.lines = undefined;
    },
    handleInput(data) {
      if (closed) return false;
      const key = host.keyOf?.(data) ?? (data === "j" ? "down" : data === "k" ? "up" : data === "g" ? "switch-view" : data === "\t" ? "next-plan" : data === "p" ? "paste" : data === "o" ? "open-in-editor" : /^[1-9]$/.test(data) ? `file-${data}` as FileKey : undefined);
      if (reading !== undefined) {
        if (host.isClose(data)) {
          reading = undefined;
          if (open !== undefined) keepFileInView(open);
          host.requestRender();
          return true;
        }
        const by = key === "down" ? 1 : key === "up" ? -1 : key === "page-down" ? page() : key === "page-up" ? -page() : 0;
        if (by !== 0) {
          reading.scroll = Math.max(0, Math.min(reading.scroll + by, Math.max(0, readLines(lastWidth).length - (height() - 2))));
          host.requestRender();
          return true;
        }
        if (key === "open-in-editor" && host.openInEditor !== undefined) {
          const { path, firstLine } = reading.view;
          const openInEditor = host.openInEditor;
          void root.then(at => {
            try {
              openInEditor(join(at, path), firstLine);
            } catch {
              return;
            }
          });
          return true;
        }
        return false;
      }
      if (open !== undefined) {
        if (host.isClose(data)) {
          readRequest++;
          open.request?.abort();
          open = undefined;
          host.requestRender();
          return true;
        }
        const files = openableFiles(open.files);
        if (files.length > 0 && (key === "up" || key === "down")) {
          open.file = Math.max(0, Math.min(files.length - 1, open.file + (key === "down" ? 1 : -1)));
          keepFileInView(open);
          host.requestRender();
          return true;
        }
        const chosen = files[Math.min(open.file, files.length - 1)];
        if (chosen !== undefined && key === "open") {
          void read(chosen);
          return true;
        }
        const by = key === "down" ? 1 : key === "up" ? -1 : key === "page-down" ? page() : key === "page-up" ? -page() : 0;
        if (by !== 0) {
          open.followFile = undefined;
          open.scroll = Math.max(0, open.scroll + by);
          host.requestRender();
          return true;
        }
        const file = key?.startsWith("file-") ? files[Number(key.slice("file-".length)) - 1] : undefined;
        if (file !== undefined) {
          open.file = files.indexOf(file);
          keepFileInView(open);
          void read(file);
          host.requestRender();
          return true;
        }
        if (key === "paste" && host.putInPrompt !== undefined && open.preview.place !== undefined) {
          host.putInPrompt(chatLink(open.preview.place));
          dispose();
          host.close();
          return true;
        }
        return false;
      }
      if (host.isClose(data)) {
        dispose();
        host.close();
        return true;
      }
      if (key === "up" || key === "down") {
        move(key === "down" ? 1 : -1);
        return true;
      }
      if (key === "switch-view") {
        view = view === "checklist" ? "graph" : "checklist";
        host.requestRender();
        return true;
      }
      if (key === "next-plan") {
        const plans = content.plans ?? [];
        if (plans.length < 2 || content.plan === undefined) return false;
        const from = chosenPlan !== undefined && plans.some(plan => plan.slug === chosenPlan) ? chosenPlan : content.plan;
        const at = plans.findIndex(plan => plan.slug === from);
        chosenPlan = plans[(at + 1) % plans.length]!.slug;
        void load();
        return true;
      }
      if (key === "open") {
        const target = openables().find(entry => entry.key === selected);
        if (target === undefined) return false;
        if (target.kind === "step" && target.key.startsWith("fold:")) {
          if (expanded.has(target.key)) expanded.delete(target.key);
          else expanded.add(target.key);
          void load();
          return true;
        }
        void show(target);
        return true;
      }
      return false;
    },
    dispose,
  };
}
