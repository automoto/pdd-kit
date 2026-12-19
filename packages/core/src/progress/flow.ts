import type { GraphContent, GraphRows } from "./graph-view.ts";
import { flowChart, type FlowBox, type FlowJump, type FlowPick, type Part } from "./flow-chart.ts";
import { clockOf, type ProgressGroup, type ProgressItem, type RenderStyle, type Span, type Tone } from "./render.ts";

/**
 * The flow chart of /pdd-graph: the plan's milestones as boxes on one vertical spine, read top to bottom. A step is a
 * box, `[ ✓ intent ]`, and a step that decides something is a question, `< ● reviewers? >`, whose answers are labelled
 * exits. Every jump back into the same box shares one return line on the left. Security has its repair loop on the
 * right and its two stops as dead ends. Below 57 columns there is no room for the return lines, and each jump is a
 * branch under its box that names where it went.
 *
 * flow-chart.ts draws it, for a plan it can draw: this file checks the groups are one, reads them into that file's
 * plain values, and turns its rows of parts into spans, a run of spaces before each part that stands past the end of
 * the one before, with neighbouring spans of one tone joined.
 */

/** A count the chart can draw: a whole number, 0 or more, or 0 when the item has none. */
const countOf = (value: number | undefined): number | undefined =>
  value === undefined ? 0 : Number.isSafeInteger(value) && value >= 0 ? value : undefined;

/** `text` with each character outside the Basic Multilingual Plane, and each lone surrogate, drawn as U+FFFD. */
const planeText = (text: string): string => text.replace(/[\u{10000}-\u{10FFFF}]/gu, "\uFFFD").replace(/[\uD800-\uDFFF]/g, "\uFFFD");

/**
 * The groups' boxes in milestone order, their jumps back in the order of their boxes, and what is selected among them,
 * or undefined when the groups aren't a plan the chart can draw. The rules:
 * - the milestones are 0, 1, 2… in order, at most 8 of them, each a box, and there is at least one;
 * - each count (redone, repairs) is a whole number, 0 or more;
 * - each move back follows a box, leaves that box's milestone, and goes back to an earlier milestone;
 * - each "+N earlier" fold follows a box, at most one for each box, and folds a whole number of moves, 1 or more.
 * The selected key picks the first item that has it; a key the chart doesn't draw picks nothing.
 */
function valuesOf(groups: readonly ProgressGroup[], selected: string | undefined): { boxes: FlowBox[]; jumps: FlowJump[]; pick: FlowPick } | undefined {
  const boxes: FlowBox[] = [];
  const jumps: FlowJump[] = [];
  const pick: FlowPick = { box: -1, fold: -1, jump: -1 };
  let found = false;
  const chosen = (item: ProgressItem): boolean => {
    if (found || selected === undefined || item.key !== selected) return false;
    found = true;
    return true;
  };
  for (const group of groups) {
    let first = true;
    for (const item of group.items) {
      if (item.milestone !== undefined) {
        const redone = countOf(item.redone);
        const repairs = countOf(item.repairs);
        if (item.milestone !== boxes.length || boxes.length >= 8 || redone === undefined || repairs === undefined) return undefined;
        if (chosen(item)) pick.box = boxes.length;
        boxes.push({
          milestone: item.milestone, status: item.status, tries: planeText(item.tries ?? ""), redone, repairs,
          stop: item.stop ?? "", stage: first ? planeText(group.label) : "", stageStatus: group.status, folded: 0,
        });
        first = false;
      } else if (item.folded !== undefined) {
        const box = boxes.at(-1);
        if (box === undefined || !Number.isSafeInteger(item.folded) || item.folded < 1 || box.folded > 0) return undefined;
        if (chosen(item)) pick.fold = boxes.length - 1;
        box.folded = item.folded;
      } else if (item.jump !== undefined) {
        const box = boxes.length - 1;
        const { from, to } = item.jump;
        if (box < 0 || from !== box || !Number.isSafeInteger(to) || to < 0 || to >= from) return undefined;
        if (chosen(item)) pick.jump = jumps.length;
        jumps.push({ box, from, to, clock: planeText(clockOf(item.jump.at)) });
      } else {
        chosen(item);
      }
    }
  }
  if (boxes.length === 0) return undefined;
  return { boxes, jumps, pick };
}

/** A row of parts as spans: a run of spaces before each part past the end of the one before, neighbours of one tone joined, none empty. */
function spansOf(row: readonly Part[]): Span[] {
  const spans: Span[] = [];
  let at = 0;
  for (const part of row) {
    if (part.col > at) spans.push({ text: " ".repeat(part.col - at) });
    spans.push(part.tone === "" ? { text: part.text } : { text: part.text, tone: part.tone as Tone });
    at = part.col + part.text.length;
  }
  const out: Span[] = [];
  for (const span of spans) {
    if (span.text === "") continue;
    const last = out.at(-1);
    if (last !== undefined && last.tone === span.tone) out[out.length - 1] = { ...last, text: last.text + span.text };
    else out.push({ ...span });
  }
  return out;
}

/**
 * The flow chart's rows for a plan's groups, each within `width` columns: with a return line on the left for each box
 * jumped back to when the width has room, else with each jump as a named branch under its box. Both styles are drawn
 * together, so ASCII changes only the symbols. A width below one, or that isn't a whole number, draws nothing, as do
 * groups that aren't a plan the chart can draw (see valuesOf).
 */
export const flowRows: GraphRows = (content: GraphContent, width: number, style: RenderStyle): Span[][] => {
  if (!Number.isSafeInteger(width) || width < 1) return [];
  const values = valuesOf(content.groups, content.selected);
  if (values === undefined) return [];
  const chart = flowChart(values.boxes, values.jumps, width, values.pick);
  return (style.ascii === true ? chart.ascii : chart.unicode).map(spansOf);
};
