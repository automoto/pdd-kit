import type { GraphContent, GraphRows } from "./graph-view.ts";
import { tryCaps } from "./progress-rules.ts";
import { columnsOf } from "./columns.ts";
import { clockOf, type Span, type Tone } from "./render.ts";
import { metroMap, type MapMove, type MapStation, type MapTag } from "./metro-map.ts";

/**
 * The metro map (§5.5 of the /pdd-graph design) as a panel's rows. This adapter only converts data: it reads a plan's
 * Plan, Prove and Ship groups into the plain stations, moves back and stage tags metro-map.ts draws, which proves the
 * drawing in LemmaScript's faithful subset, and turns the drawn lines and their tone codes back into spans.
 */

const tones: Readonly<Record<string, Tone>> = { d: "done", n: "now", t: "to-do", s: "stopped", m: "muted", g: "strong", S: "selected" };

/**
 * `text` with each character a terminal can't show in one column, outside the Basic Multilingual Plane or wide, as
 * U+FFFD. metro-map.ts counts a text's columns as its characters, which LemmaScript's strings hold only for these;
 * it shows control characters as spaces itself.
 */
function oneColumn(text: string): string {
  return [...text].map(char => {
    const code = char.codePointAt(0) ?? 0;
    const control = code < 0x20 || (code >= 0x7f && code <= 0x9f);
    const lone = code >= 0xd800 && code <= 0xdfff;
    return code > 0xffff || lone || (!control && columnsOf(char) !== 1) ? "\ufffd" : char;
  }).join("");
}

/** The groups' milestones as stations, their moves back, and each counted stage's tag above its first station. */
function mapInput(content: GraphContent) {
  const stations: MapStation[] = [];
  const moves: { from: number; source: number; target: number; fold: boolean; clock: string; folded: number; selected: boolean }[] = [];
  const tags: MapTag[] = [];
  const selected = (key: string | undefined) => key !== undefined && key === content.selected;
  for (const group of content.groups) {
    let tagged = false;
    for (const item of group.items) {
      // A station is one of the eight milestones, 0 to 7; an item with any other milestone is left out, with its moves.
      if (item.milestone !== undefined && Number.isInteger(item.milestone) && item.milestone >= 0 && item.milestone < 8) {
        if (!tagged && group.total !== undefined) {
          tags.push({ station: stations.length, name: oneColumn(group.label), status: group.status, done: group.done ?? 0, total: group.total });
          tagged = true;
        }
        const cap = item.milestone === 2 ? tryCaps.review : item.milestone === 6 ? tryCaps.attack : 0;
        stations.push({ milestone: item.milestone, status: item.status, selected: selected(item.key), tries: oneColumn(item.tries ?? ""), cap, redone: item.redone ?? 0, repairs: item.repairs ?? 0 });
      } else if (stations.length > 0 && (item.jump !== undefined || item.folded !== undefined)) {
        const from = stations.length - 1;
        if (item.jump === undefined) moves.push({ from, source: -1, target: -1, fold: true, clock: "", folded: item.folded ?? 0, selected: selected(item.key) });
        else moves.push({ from, source: item.jump.from, target: item.jump.to, fold: false, clock: oneColumn(clockOf(item.jump.at)), folded: 0, selected: selected(item.key) });
      }
    }
  }
  // A move back leaves the station of the milestone it names as its source and goes to the station of its target; one
  // whose source or target has no station is left out, and so is its selection. A fold has no target and belongs to
  // the station before it. The moves are sorted by the station they leave, keeping the history's order among a
  // station's moves, which metroMap requires.
  const mapped: MapMove[] = moves.flatMap((move): MapMove[] => {
    if (move.fold) return [{ from: move.from, to: move.from, fold: true, clock: move.clock, folded: move.folded, selected: move.selected }];
    const from = stations.findIndex(station => station.milestone === move.source);
    const to = stations.findIndex(station => station.milestone === move.target);
    return from < 0 || to < 0 ? [] : [{ from, to, fold: false, clock: move.clock, folded: move.folded, selected: move.selected }];
  });
  return { stations, moves: mapped.sort((a, b) => a.from - b.from), tags };
}

/** A drawn row as spans, one for each run of cells that share a tone. */
function spansOf(cells: readonly string[], codes: readonly string[]): Span[] {
  const spans: Span[] = [];
  let run = "";
  let code = "";
  for (let at = 0; at < cells.length; at++) {
    const next = codes[at] ?? " ";
    if (run !== "" && next !== code) {
      spans.push(tones[code] === undefined ? { text: run } : { text: run, tone: tones[code]! });
      run = "";
    }
    code = next;
    run += cells[at];
  }
  if (run !== "") spans.push(tones[code] === undefined ? { text: run } : { text: run, tone: tones[code]! });
  return spans;
}

/**
 * The metro map: each milestone a station on one line that snakes down the map, each move back a side track above its
 * row or a stub above the station it left, and each loop a note under its station. metro-map.ts lays it out and draws
 * it, and metro-rules.ts decides every position and room.
 */
export { mapInput as metroInput };

export const metroRows: GraphRows = (content: GraphContent, width: number, style) => {
  // A width that isn't a safe integer, such as NaN, Infinity or 2.5, draws nothing: the layout rules hold only for those.
  if (!Number.isSafeInteger(width)) return [];
  const { stations, moves, tags } = mapInput(content);
  const drawing = metroMap(stations, moves, tags, width, style.ascii === true);
  if (drawing.overlap) throw new Error("metro map: two parts overlap, or a line down runs into text");
  return drawing.cells.map((cells, y) => spansOf(cells, drawing.tones[y] ?? []));
};
