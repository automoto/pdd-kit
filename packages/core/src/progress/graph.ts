import type { Drawing } from "./graph-view.ts";
import { fitColumns } from "./columns.ts";
import { compactRows } from "./compact-drawing.ts";
import { flowRows } from "./flow.ts";
import { metroRows } from "./metro.ts";
import { allMoves } from "./graph-rules.ts";
import { mermaidChart, type MoveBack, type Station } from "./mermaid.ts";
import { checklistHeading, checklistRows, clockOf, drawnPlan, layoutRows, progressGroups, progressNowNext, recordFootnote, type BackendTitles, type ProgressGroup, type RenderStyle, type Span } from "./render.ts";
import type { ProgressRecord } from "./progress-record.ts";

/** The width a graph is drawn for when nothing says how wide the screen is, as when an agent relays the output. */
export const printedGraphWidth = 80;

const paintSpans = (spans: readonly Span[], style: RenderStyle) => spans.map(span => span.tone === undefined || style.paint === undefined || span.text === "" ? span.text : style.paint(span.tone, span.text)).join("");

/** A drawing's lines, or the plan's stages as the checklist lists them when the drawing faults, as the panel does. */
function drawnOrChecklist(draw: () => string[], planGroups: readonly ProgressGroup[], style: RenderStyle, width: number): string[] {
  try {
    return draw();
  } catch {
    return layoutRows(checklistRows({ groups: planGroups }, style), style, width);
  }
}

/**
 * The progress as a graph, printed: the checklist's heading, Now and Next and Set up, then the plan drawn as `drawing`,
 * then the note that the record is what pdd-kit noted on this machine, the compact line's too, since a printed graph has
 * no height to fit. Nothing is selected, and no line is wider than `width`.
 */
export function progressGraph(record: ProgressRecord, titles: BackendTitles = {}, options: { width?: number; style?: RenderStyle; drawing?: Drawing } = {}): string[] {
  const style = options.style ?? {};
  const width = options.width ?? printedGraphWidth;
  const groups = progressGroups(record, titles);
  const planGroups = groups.filter(group => group.label === "Plan" || group.label === "Prove" || group.label === "Ship");
  const { now, next, tone } = progressNowNext(record, titles);
  const top = checklistRows({ ...checklistHeading(record) === undefined ? {} : { heading: checklistHeading(record)! }, now, ...tone === undefined ? {} : { nowTone: tone }, ...next === undefined ? {} : { next }, groups: groups.filter(group => !planGroups.includes(group)) }, style);
  const draw = options.drawing === "flow" ? flowRows : options.drawing === "compact" ? compactRows : metroRows;
  const drawn = planGroups.length === 0 ? [] : drawnOrChecklist(() => draw({ groups: planGroups }, width, style).map(row => paintSpans(row, style)), planGroups, style, width);
  const note = groups.length === 0 ? [] : layoutRows([{ kind: "note", left: [{ text: recordFootnote, tone: "muted" }] }], style, width);
  const topLines = layoutRows(top, style, width);
  const lines = [...topLines, ...topLines.length > 0 && drawn.length > 0 ? [""] : [], ...drawn, ...note.length > 0 && (drawn.length > 0 || topLines.length > 0) ? [""] : [], ...note];
  return lines.map(line => fitColumns(line, width, style.ascii ? "." : "…"));
}

/**
 * The focused plan as a Mermaid flow chart, for a pull request or a plan: each milestone a box, the three that decide
 * something a diamond, done steps and the moves back drawn solid, steps still ahead dotted, and each move back an arrow
 * labelled with its answer and its time. Undefined when the checklist draws no plan, the inline check's or a plan it
 * can't read: the stations come from progressGroups, so the two always agree, and mermaid.ts, proven, draws no chart
 * for no stations. The moves back are graph-rules.ts's allMoves, proven to hold every one the history records, none
 * folded; this prints each one's time from its recorded entry.
 */
export function mermaidGraph(record: ProgressRecord, titles: BackendTitles = {}): string | undefined {
  const items = progressGroups(record, titles).flatMap(group => group.items);
  const stations: Station[] = items.flatMap(item => item.milestone === undefined ? [] : [{ milestone: item.milestone, status: item.status, tries: item.tries ?? "", redone: item.redone ?? 0 }]);
  const drawn = drawnPlan(record);
  const moves: MoveBack[] = stations.length === 0 || drawn === undefined ? [] : allMoves(drawn.ms, drawn.legal, drawn.origin)
    .map(move => ({ from: move.from, to: move.to, clock: clockOf(drawn.plan.history[move.entry]!.at) }));
  const lines = mermaidChart(stations, moves);
  return lines.length === 0 ? undefined : lines.join("\n");
}
