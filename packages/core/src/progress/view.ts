import { unwatchFile, watchFile } from "node:fs";
import { lstat } from "node:fs/promises";
import { join } from "node:path";

import type { ProofBackend } from "../backends/types.ts";
import { printedText } from "../workflows/lib/printed-path.ts";
import { progressFile, progressRoot, readProgress, RecordUnreadable, type PlanProgress } from "./progress-record.ts";
import { completionDelay } from "./completion-delay.ts";
import { chatLink, type Agent } from "./chat-place.ts";
import { openableFiles, previewFound, previewSpans, previewOf, selectedFileLine, type Preview } from "./chat-preview.ts";
import { fileViewLines, readFileView, vsCodeOpener, type FileView } from "./file-view.ts";
import type { StepFile, StepFiles } from "./step-files.ts";
import type { ChatReader } from "./chat-readers/reader.ts";
import { planDecisions, type Decision } from "./decisions.ts";
import { checklistRows, focusPlan, layoutRows, linePrefix, terminalStyle, progressChecklist, progressGroups, progressLine, progressNowNext, progressPercent, progressTitle, projectReloadLine, type BackendTitles, type ChecklistRow, type Openable, type ProgressGroup, type RenderStyle, type Tone } from "./render.ts";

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
export interface ProgressView { root: string; line: string; checklist: string[]; groups: ProgressGroup[]; title?: string; percent?: number; now?: string; nowTone?: Tone; next?: string; plan?: string }

/**
 * The progress of the project `cwd` is in, as an integration draws it, or undefined when the project records none: an
 * integration then shows nothing. A record it can't read is shown as such, never hidden.
 */
export async function progressView(cwd: string, width?: number): Promise<ProgressView | undefined> {
  return await progressViewAt(await progressRoot(cwd), width);
}

/** The same, for a project whose root is already known: it reads one file and starts no program. */
export async function progressViewAt(root: string, width?: number, style: RenderStyle = {}): Promise<ProgressView | undefined> {
  return (await snapshot(root))?.render(width, style);
}

type RenderView = (width?: number, style?: RenderStyle) => ProgressView;
type ShowStatus = (render: RenderView | undefined) => void;

async function snapshot(root: string): Promise<{ render: RenderView; plan?: PlanProgress } | undefined> {
  try {
    const record = await readProgress(root);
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
        checklist: progressChecklist(record, titles, { footnote: true }), groups: progressGroups(record, titles),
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
export type PanelKey = "up" | "down" | "open" | "page-up" | "page-down";

/** What a progress panel needs from the agent's terminal: how to redraw, close, read a key, and measure and style text. */
export interface ProgressPanelHost {
  requestRender(): void;
  close(): void;
  /** Whether a key the panel received closes it: Esc, or q as in most terminal tools. In a preview, it goes back to the list. */
  isClose(data: string): boolean;
  /** Which of the panel's keys `data` is: the arrows, Enter, Page Up and Page Down. Without it, only `j`, `k` and Esc work. */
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
  /** Renders Markdown `text` as lines `width` wide in the agent's theme. Without it, a Markdown file shows as its text. */
  renderMarkdown?(text: string, width: number): readonly string[];
  /** Opens the project file `path` at `line` in the person's editor. Default: VS Code when `code` is on PATH; the file view offers `o` only when there is one. */
  openInEditor?(path: string, line: number): void;
}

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
  preview: ["↑↓ scroll", "p put in prompt", "Esc back"],
  files: ["↑↓ choose file", "Enter open", "PgUp/PgDn scroll", "p put in prompt", "Esc back"],
  file: ["↑↓ scroll", "o open in editor", "Esc back"],
} as const;

/** What a panel shows: its heading (the plan and how far it is), what is happening now and next, the stages, and the plan's answered questions. */
export interface PanelContent { heading?: string; now?: string; nowTone?: Tone; next?: string; groups: readonly ProgressGroup[]; decisions?: readonly Decision[] }

type BoxHost = Pick<ProgressPanelHost, "measure" | "fit" | "paint" | "ascii">;

/** `lines` in a box titled `heading`, the cues in its bottom edge, as many of them as fit, the box at most `width` wide. */
function boxed(heading: string, lines: readonly string[], cues: readonly string[], width: number, natural: number, host: BoxHost): string[] {
  const dot = host.ascii ? " - " : " · ";
  const title = ` ${host.paint?.("strong", heading) ?? heading} `;
  const inner = Math.max(1, Math.min(Math.max(natural, host.measure(title) + 2, host.measure(` ${cues.join(dot)} `) + 2) + 2, width - 2));
  let shown = [...cues];
  while (shown.length > 1 && host.measure(` ${shown.join(dot)} `) > inner - 1) shown = [...shown.slice(0, -2), shown.at(-1)!];
  const cue = ` ${shown.join(dot)} `;
  const box = host.ascii ? { across: "-", down: "|", top: ["+", "+"], bottom: ["+", "+"] } : { across: "─", down: "│", top: ["╭", "╮"], bottom: ["╰", "╯"] };
  const edge = (left: string, label: string, right: string) => `${left}${box.across}${label}${box.across.repeat(Math.max(0, inner - host.measure(label) - 1))}${right}`;
  const row = (line: string) => `${box.down} ${line}${" ".repeat(Math.max(0, inner - 2 - host.measure(line)))} ${box.down}`;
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

/** `rows` with the row that opens `selected` marked by a pointer and in bold, so the choice never rests on colour alone. */
function pointed(rows: readonly ChecklistRow[], selected: string | undefined, style: RenderStyle): ChecklistRow[] {
  return rows.map(row => {
    if (row.open === undefined || row.open.key !== selected) return row;
    const [, ...rest] = row.left;
    return { ...row, left: [{ text: style.ascii ? "> " : "▸ ", tone: "strong" }, ...rest.map(span => span.text.trim() === "" || (span.tone !== "muted" && span.tone !== undefined) ? span : { ...span, tone: "strong" as const })] };
  });
}

/**
 * The progress in a box titled PDD Kit and its heading, with the keys in its bottom edge. It opens on what is happening
 * now and what is next, then each stage with its count at the right and its steps below it, each with its mark and its
 * status in words in one column, so the panel reads the same to a screen reader and in monochrome. A step that was
 * recorded, and each answered question, ends with a word that says whether it links to the chat; `selected` names the
 * one the pointer is on. It ends, as the printed checklist does, by saying the record is what pdd-kit noted on this machine.
 */
export function panelRows(content: PanelContent, width: number, host: BoxHost, selected?: string): string[] {
  const style = styleOf(host);
  const rows = pointed(panelChecklist(content, style), selected, style);
  const heading = `PDD Kit${content.heading === undefined ? "" : ` · ${content.heading}`}`;
  const opens = rows.some(row => row.open !== undefined);
  const cues = opens ? panelCues.list : [panelCloseCue];
  const natural = Math.max(...layoutRows(rows.filter(row => row.kind !== "note"), style).map(line => host.measure(line)));
  const inner = Math.max(1, Math.min(Math.max(natural, host.measure(heading) + 4) + 2, width - 2));
  return boxed(host.ascii ? heading.replaceAll("·", "-") : heading, layoutRows(rows, style, Math.max(1, inner - 2)), cues.map(cue => host.ascii ? cue.replace("↑↓", "Up/Down") : cue), width, natural, host);
}

/** A preview in a box: `scroll` lines down, as many lines as `height` holds, and the keys it takes in its bottom edge. */
export function previewRows(preview: Preview, width: number, height: number, scroll: number, host: BoxHost & { putInPrompt?: unknown }, selectedFile?: number): string[] {
  const style = styleOf(host);
  const inner = Math.max(1, width - 4);
  const files = openableFiles(preview.files).length;
  const lines = previewSpans(preview, inner, style, { numberFiles: true, measure: host.measure, ...files > 0 ? { selectedFile: selectedFile ?? 0 } : {} }).map(spans => spans.map(span => span.tone === undefined || host.paint === undefined ? span.text : host.paint(span.tone, span.text)).join(""));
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
  let open: { target: Openable; preview: Preview; scroll: number; file: number; files: StepFiles | undefined; request?: AbortController } | undefined;
  let lastWidth = 80;
  let readRequest = 0;
  let reading: { view: FileView; scroll: number; layout: (width: number) => readonly string[]; lines?: { width: number; lines: readonly string[] } } | undefined;
  const aborter = new AbortController();
  const previews = new Map<string, Preview>();
  const shown = ({ preview, files }: NonNullable<typeof open>): Preview => files === undefined ? preview : { ...preview, files };
  const root = progressRoot(cwd).catch(() => cwd);
  const openables = () => panelChecklist(content).flatMap(row => row.open === undefined ? [] : [row.open]);
  const load = async () => {
    const at = await root;
    const view = await progressViewAt(at).catch(() => undefined);
    const decisions = view?.plan === undefined ? [] : await planDecisions(at, view.plan).catch(() => []);
    if (closed) return;
    content = { groups: view?.groups ?? [], ...view?.title === undefined ? {} : { heading: view.title }, ...view?.now === undefined ? {} : { now: view.now }, ...view?.nowTone === undefined ? {} : { nowTone: view.nowTone }, ...view?.next === undefined ? {} : { next: view.next }, ...decisions.length === 0 ? {} : { decisions } };
    const keys = openables().map(entry => entry.key);
    if (selected === undefined || !keys.includes(selected)) selected = keys.findLast((key, index) => openables()[index]!.kind === "step") ?? keys[0];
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
  const height = () => Math.max(3, host.rows?.() ?? 24);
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
    const room = Math.max(1, height() - 2);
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
    reading = { view, scroll: 0, layout: width => fileViewLines(view, width, { ...host.renderMarkdown === undefined ? {} : { renderMarkdown: host.renderMarkdown }, measure: host.measure }) };
    host.requestRender();
  };
  return {
    render: width => {
      lastWidth = width;
      if (reading !== undefined) return fileRows(reading.view, readLines(width), width, height(), reading.scroll, host);
      return open === undefined ? panelRows(content, width, host, selected) : previewRows(shown(open), width, height(), open.scroll, host, open.file);
    },
    invalidate() {
      if (reading !== undefined) reading.lines = undefined;
    },
    handleInput(data) {
      if (closed) return false;
      const key = host.keyOf?.(data) ?? (data === "j" ? "down" : data === "k" ? "up" : undefined);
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
        if (data === "o" && host.openInEditor !== undefined) {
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
          open.scroll = Math.max(0, open.scroll + by);
          host.requestRender();
          return true;
        }
        const file = /^[1-9]$/.test(data) ? files[Number(data) - 1] : undefined;
        if (file !== undefined) {
          open.file = Number(data) - 1;
          void read(file);
          return true;
        }
        if (data === "p" && host.putInPrompt !== undefined && open.preview.place !== undefined) {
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
      if (key === "open") {
        const target = openables().find(entry => entry.key === selected);
        if (target === undefined) return false;
        void show(target);
        return true;
      }
      return false;
    },
    dispose,
  };
}
