import { unwatchFile, watchFile } from "node:fs";

import type { ProofBackend } from "../backends/types.ts";
import { progressFile, progressRoot, readProgress, RecordUnreadable } from "./progress-record.ts";
import { checklistRows, focusPlan, layoutRows, linePrefix, progressChecklist, progressGroups, progressLine, progressNowNext, progressPercent, progressTitle, type BackendTitles, type ChecklistRow, type ProgressGroup, type RenderStyle, type Tone } from "./render.ts";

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
export interface ProgressView { root: string; line: string; checklist: string[]; groups: ProgressGroup[]; title?: string; percent?: number; now?: string; nowTone?: Tone; next?: string }

/**
 * The progress of the project `cwd` is in, as an integration draws it, or undefined when the project records none: an
 * integration then shows nothing. A record it can't read is shown as such, never hidden.
 */
export async function progressView(cwd: string, width?: number): Promise<ProgressView | undefined> {
  return await progressViewAt(await progressRoot(cwd), width);
}

/** The same, for a project whose root is already known: it reads one file and starts no program. */
export async function progressViewAt(root: string, width?: number, style: RenderStyle = {}): Promise<ProgressView | undefined> {
  try {
    const record = await readProgress(root);
    if (record.plans.length === 0 && record.setup.length === 0 && record.quick === undefined) return undefined;
    // Only a backend's setup names it, so a record with none needs no titles.
    const titles = record.setup.length === 0 ? {} : await registryTitles();
    const plan = focusPlan(record);
    const title = progressTitle(record);
    const { now, next, tone } = progressNowNext(record, titles);
    return {
      root, line: progressLine(record, titles, width, style), ...tone === undefined ? {} : { nowTone: tone }, checklist: progressChecklist(record, titles), groups: progressGroups(record, titles),
      now, ...next === undefined ? {} : { next },
      ...title === undefined ? {} : { title },
      ...plan === undefined || record.active?.kind === "quick" ? {} : { percent: progressPercent(plan.step) },
    };
  } catch (error) {
    if (!(error instanceof RecordUnreadable)) throw error;
    return { root, line: `${linePrefix} · The progress record can't be read: run pdd-kit tool progress show for why`, checklist: [], groups: [] };
  }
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
  start(cwd: string, surface: ProgressSurface): Promise<void>;
  /** Draws it again now, as after a tool ran. */
  refresh(): Promise<void>;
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

/**
 * A display of the status line. Given the `terminal`, it fits the line to the terminal's width, giving up what comes
 * next and then the bar before it cuts any words, and fits it again when the terminal is resized.
 */
export function progressDisplay(terminal?: ProgressTerminal): ProgressDisplay {
  let current: { root: string; surface: ProgressSurface; unwatch: () => void; line?: string } | undefined;
  // Each start and stop takes a new generation, so a start still finding its project gives up if either came after it.
  let generation = 0;
  const draw = async () => {
    const shown = current;
    if (shown === undefined) return;
    const view = await progressViewAt(shown.root, terminal?.columns || undefined, shown.surface.paint === undefined ? {} : { paint: (tone, text) => shown.surface.paint!(tone, text) }).catch(() => undefined);
    if (current !== shown || (view?.line === shown.line && "line" in shown)) return;
    shown.line = view?.line;
    shown.surface.setStatus(progressKey, view?.line);
  };
  const resized = () => void draw();
  const stop = () => {
    generation++;
    if (current === undefined) return;
    current.unwatch();
    terminal?.off("resize", resized);
    current.surface.setStatus(progressKey, undefined);
    current = undefined;
  };
  return {
    async start(cwd, surface) {
      stop();
      const mine = generation;
      const root = await progressRoot(cwd).catch(() => cwd);
      if (generation !== mine) return;
      current = { root, surface, unwatch: watchProgress(root, () => void draw()) };
      terminal?.on("resize", resized);
      await draw();
    },
    refresh: draw,
    stop,
  };
}

/** What a progress panel needs from the agent's terminal: how to redraw, close, read a key, and measure and style text. */
export interface ProgressPanelHost {
  requestRender(): void;
  close(): void;
  /** Whether a key the panel received closes it: Esc, or q as in most terminal tools. */
  isClose(data: string): boolean;
  /** How many columns `text` takes on screen. */
  measure(text: string): number;
  /** `text` cut to `width` columns. */
  fit(text: string, width: number): string;
  /**
   * Colours `text` with the agent's theme: a status's colour, bold for what leads, a quieter colour for what recedes.
   * Colour only repeats what the marks and words already say.
   */
  paint?(tone: Tone, text: string): string;
}

/** A panel over the chat that shows the whole checklist, follows the record while open, and closes on Esc. */
export interface ProgressPanel {
  render(width: number): string[];
  invalidate(): void;
  handleInput(data: string): boolean;
  dispose(): void;
}

export const panelCloseCue = "Esc to close";

/** What a panel shows: its heading (the plan and how far it is), what is happening now and next, and the stages. */
export interface PanelContent { heading?: string; now?: string; nowTone?: Tone; next?: string; groups: readonly ProgressGroup[] }

/**
 * The progress in a box titled PDD Kit and its heading, with the cue to close it in its bottom edge. It opens on what
 * is happening now and what is next, then each stage with its count at the right and its steps below it, each with its
 * mark and its status in words in one column, so the panel reads the same to a screen reader and in monochrome. It
 * ends, as the printed checklist does, by saying the record is what pdd-kit noted on this machine.
 */
export function panelRows(content: PanelContent, width: number, host: Pick<ProgressPanelHost, "measure" | "fit" | "paint">): string[] {
  const style: RenderStyle = host.paint === undefined ? {} : { paint: host.paint };
  const rows: ChecklistRow[] = content.groups.length === 0
    ? [{ kind: "heading", left: [{ text: "No verification in progress in this project." }] }]
    : checklistRows({ now: content.now, ...content.nowTone === undefined ? {} : { nowTone: content.nowTone }, next: content.next, groups: content.groups, footnote: true }, style);
  const heading = `PDD Kit${content.heading === undefined ? "" : ` · ${content.heading}`}`;
  const title = ` ${host.paint?.("strong", heading) ?? heading} `;
  const cue = ` ${panelCloseCue} `;
  const natural = Math.max(...layoutRows(rows.filter(row => row.kind !== "note")).map(line => host.measure(line)), host.measure(title) + 2, host.measure(cue) + 2);
  const inner = Math.max(1, Math.min(natural + 2, width - 2));
  const edge = (left: string, label: string, right: string) => `${left}─${label}${"─".repeat(Math.max(0, inner - host.measure(label) - 1))}${right}`;
  const lines = layoutRows(rows, style, Math.max(1, inner - 2));
  const row = (line: string) => `│ ${line}${" ".repeat(Math.max(0, inner - 2 - host.measure(line)))} │`;
  return [edge("╭", host.fit(title, Math.max(1, inner - 1)), "╮"), ...lines.map(row), edge("╰", host.paint?.("muted", cue) ?? cue, "╯")];
}

/** The panel for the project `cwd` is in: it reads the record now, and again each time the record changes while open. */
export function progressPanel(cwd: string, host: ProgressPanelHost): ProgressPanel {
  let content: PanelContent = { groups: [] };
  let unwatch: (() => void) | undefined;
  let closed = false;
  const root = progressRoot(cwd).catch(() => cwd);
  const load = async () => {
    const view = await progressViewAt(await root).catch(() => undefined);
    if (closed) return;
    content = { groups: view?.groups ?? [], ...view?.title === undefined ? {} : { heading: view.title }, ...view?.now === undefined ? {} : { now: view.now }, ...view?.nowTone === undefined ? {} : { nowTone: view.nowTone }, ...view?.next === undefined ? {} : { next: view.next } };
    host.requestRender();
  };
  void root.then(found => {
    if (!closed) unwatch = watchProgress(found, () => void load());
  });
  void load();
  const dispose = () => {
    closed = true;
    unwatch?.();
  };
  return {
    render: width => panelRows(content, width, host),
    invalidate() {},
    handleInput(data) {
      if (!host.isClose(data)) return false;
      dispose();
      host.close();
      return true;
    },
    dispose,
  };
}
