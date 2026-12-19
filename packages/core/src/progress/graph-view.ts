import type { ProgressGroup, RenderStyle, Span } from "./render.ts";

/**
 * Which drawing /pdd-graph shows: the metro map or the flow chart, the two candidates, or the compact line, which the
 * panel shows by itself when the chosen one doesn't fit and which `--drawing compact` forces.
 */
export type Drawing = "metro" | "flow" | "compact";

export const drawings: readonly Drawing[] = ["metro", "flow", "compact"];

/**
 * What a drawing draws: a plan's Plan, Prove and Ship groups as progressGroups builds them, and the key of the selected
 * item. The panel draws the Set up and Quick check groups, the Now and Next lines, the row that names the selection and
 * the record note around it, so both drawings and the checklist share them.
 */
export interface GraphContent {
  groups: readonly ProgressGroup[];
  selected?: string;
}

/**
 * A drawing's rows, each a list of spans whose text is at most `width` columns long. Each item that has a key is drawn
 * once, in the order progressGroups lists them; the selected item's label has the tone `selected`.
 */
export type GraphRows = (content: GraphContent, width: number, style: RenderStyle) => Span[][];
