/**
 * The plan as a Mermaid flow chart, on plain values, proven with LemmaScript: each milestone a node, the three that decide
 * something a diamond, each step to the next an arrow (solid once the next is under way, dotted while it is ahead), each
 * move back a thick arrow labelled with its answer and its time, and every label cleaned so it can't end its node. graph.ts's
 * mermaidGraph reads the record, takes the stations and moves back from progressGroups, and joins these lines.
 *
 * The contracts name the pure helpers below, which lsc carries only within this file, so the proof tests live here too.
 */
import { milestoneShortName, statusMarkOf } from "./marks.ts";

/**
 * A milestone as the chart draws it: which it is, where it stands (render.ts's StepStatus, spelled out as marks.ts's
 * statusMarkOf says why), its tries in words ("" for none), and how often it was redone.
 */
export interface Station { milestone: number; status: "done" | "now" | "to-do" | "stopped"; tries: string; redone: number }

/** A move back the plan recorded: the milestone it left, the one it went back to, and its time as the chart prints it. */
export interface MoveBack { from: number; to: number; clock: string }

/** Whether `c` is white space as JavaScript's `\s` and `trim` read it. */
//@ pure
export function isLabelSpace(c: string): boolean {
  // Note: the call is the function itself, the white space characters written out above, which mermaid.test.ts checks against JavaScript's \s on every character of the Basic Multilingual Plane.
  //@ ensures \result === isLabelSpace(c)
  return c === " " || c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === "\u00a0" || c === "\u1680"
    || (c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Whether `c` could end a quoted Mermaid label or its node: a quote, a line break, a backslash, a bracket, `<`, `>`, `|`, `#` or `;`. */
//@ pure
export function isLabelSyntax(c: string): boolean {
  // Note: the call is the function itself, the characters written out below: lsc's clauses read no \r, and mermaid.test.ts checks the class against the regular expression it replaced on every character of the Basic Multilingual Plane.
  //@ ensures \result === isLabelSyntax(c)
  return c === "\"" || c === "\r" || c === "\n" || c === "\\" || c === "[" || c === "]" || c === "{" || c === "}" || c === "(" || c === ")"
    || c === "<" || c === ">" || c === "|" || c === "#" || c === ";";
}

/**
 * What a label keeps of `text` from its character `i` on, as the contracts below define it: each character that could
 * end the node counts as a space, each run of spaces becomes one, none starts or ends the label, and every other
 * character is kept in order. `started` says a character was kept before `i`, and `pending` that a space came after it.
 * It recurses once per character, so only the proofs read it: mermaidLabel computes the same text with a loop.
 */
//@ pure
export function labelFrom(text: string, i: number, started: boolean, pending: boolean): string {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return "";
  const c = text.slice(i, i + 1);
  if (isLabelSpace(c) || isLabelSyntax(c)) return labelFrom(text, i + 1, started, started);
  return (pending ? " " : "") + c + labelFrom(text, i + 1, true, false);
}

/** `text` as Mermaid shows it inside a quoted label: no quote, no line break, and no character that could close the node. */
export function mermaidLabel(text: string): string {
  //@ type i nat
  // Labels are quoted, so a slug can't break the flowchart
  //@ ensures forall(k: nat, k < \result.length ==> !isLabelSyntax(\result.slice(k, k + 1)))
  // Note: white space and every character that could end the node close up into single spaces, none starts or ends the label, and every other character is kept in order.
  //@ ensures \result === labelFrom(text, 0, false, false)
  let out = "";
  let i = 0;
  let started = false;
  let pending = false;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out + labelFrom(text, i, started, pending) === labelFrom(text, 0, false, false)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (isLabelSpace(c) || isLabelSyntax(c)) {
      pending = started;
    } else {
      out = out + (pending ? " " : "") + c;
      started = true;
      pending = false;
    }
    i = i + 1;
  }
  return out;
}

/** Whether milestone `milestone` decides something: the reviewers', the person's approval and security testing. */
//@ pure
export function isDecision(milestone: number): boolean {
  // Note: the reviewers (2), the person's approval (4) and security testing (6) decide, and no other milestone does.
  //@ ensures \result <==> (milestone === 2 || milestone === 4 || milestone === 6)
  return milestone === 2 || milestone === 4 || milestone === 6;
}

/** The Mermaid class a status draws with: its own name, and todo for to do. */
//@ pure
export function mermaidClass(status: "done" | "now" | "to-do" | "stopped"): string {
  // Note: each status draws with its own class, and to do with todo.
  //@ ensures status === "done" ==> \result === "done"
  //@ ensures status === "now" ==> \result === "now"
  //@ ensures status === "stopped" ==> \result === "stopped"
  //@ ensures status === "to-do" ==> \result === "todo"
  return status === "done" ? "done" : status === "now" ? "now" : status === "stopped" ? "stopped" : "todo";
}

/** What a station's label says before it is cleaned: its mark, its short name, a question mark on a decision, its tries and its redos. */
//@ pure
export function stationText(station: Station): string {
  // Note: the label is the station's mark, its short name, a question mark on a decision, its tries, and how often it was redone.
  //@ ensures \result === statusMarkOf(station.status, false) + " " + milestoneShortName(station.milestone) + (station.milestone === 2 || station.milestone === 4 || station.milestone === 6 ? "?" : "") + (station.tries === "" ? "" : " · " + station.tries) + (station.redone > 0 ? " · redone ×" + station.redone : "")
  return statusMarkOf(station.status, false) + " " + milestoneShortName(station.milestone) + (isDecision(station.milestone) ? "?" : "")
    + (station.tries === "" ? "" : " · " + station.tries) + (station.redone > 0 ? " · redone ×" + station.redone : "");
}

/** A station's label as the chart prints it: its text, cleaned as mermaidLabel cleans it. */
//@ pure
export function stationLabel(station: Station): string {
  return labelFrom(stationText(station), 0, false, false);
}

/** A station as a Mermaid node, with its cleaned `label`: a diamond for a decision and a rounded box for every other milestone, with its class. */
//@ pure
export function stationNode(station: Station, label: string): string {
  // The three milestones that decide something are diamonds, every other milestone a rounded box, each in its status's class
  //@ ensures (station.milestone === 2 || station.milestone === 4 || station.milestone === 6) ==> \result === "m" + station.milestone + "{\"" + label + "\"}:::" + mermaidClass(station.status)
  //@ ensures !(station.milestone === 2 || station.milestone === 4 || station.milestone === 6) ==> \result === "m" + station.milestone + "([\"" + label + "\"]):::" + mermaidClass(station.status)
  return isDecision(station.milestone)
    ? "m" + station.milestone + "{\"" + label + "\"}:::" + mermaidClass(station.status)
    : "m" + station.milestone + "([\"" + label + "\"]):::" + mermaidClass(station.status);
}

/** The answer a decision's arrow to the next station carries: proven after security testing, yes after the other two. */
//@ pure
export function answerOf(milestone: number): string {
  // Note: the arrow out of the reviewers or the approval answers yes, the one out of security testing proven, and no other carries an answer.
  //@ ensures (milestone === 2 || milestone === 4) ==> \result === "|yes|"
  //@ ensures milestone === 6 ==> \result === "|proven|"
  //@ ensures !(milestone === 2 || milestone === 4 || milestone === 6) ==> \result === ""
  return isDecision(milestone) ? (milestone === 6 ? "|proven|" : "|yes|") : "";
}

/** The answer a move back takes out of the milestone it left, as the flow chart labels it: no from a question that can refuse, else an edit. */
//@ pure
export function backAnswer(milestone: number): string {
  // Note: a move back out of the reviewers or the approval answers no, and any other is an edit.
  //@ ensures (milestone === 2 || milestone === 4) ==> \result === "no"
  //@ ensures !(milestone === 2 || milestone === 4) ==> \result === "edit"
  return milestone === 2 || milestone === 4 ? "no" : "edit";
}

/** The arrow from a station to the next: solid once the next is under way, dotted while it is still to do. */
export function stepLine(station: Station, next: Station): string {
  // Each step leads to the next: dotted while the next is to do, solid once it is under way, answering yes out of the reviewers and the approval and proven out of security testing
  //@ ensures \result === "  " + stationNode(station, stationLabel(station)) + " " + (next.status === "to-do" ? "-.->" : "-->") + (station.milestone === 6 ? "|proven|" : station.milestone === 2 || station.milestone === 4 ? "|yes|" : "") + " " + stationNode(next, stationLabel(next))
  const label = mermaidLabel(stationText(station));
  const nextLabel = mermaidLabel(stationText(next));
  return "  " + stationNode(station, label) + " " + (next.status === "to-do" ? "-.->" : "-->") + answerOf(station.milestone) + " " + stationNode(next, nextLabel);
}

/** A station alone, as the chart draws it when it is the only one. */
export function nodeLine(station: Station): string {
  // Note: a lone station is its node on a line of its own.
  //@ ensures \result === "  " + stationNode(station, stationLabel(station))
  const label = mermaidLabel(stationText(station));
  return "  " + stationNode(station, label);
}

/**
 * A move back as a thick arrow from the milestone it left to the one it went back to, labelled with its answer and its
 * time, as `no · ↩ 14:02`, the label cleaned like any other.
 */
export function moveLine(move: MoveBack): string {
  // Each move back is an arrow from the milestone it left to the one it went back to, labelled no or edit and its time
  //@ ensures \result === "  m" + move.from + " ==>|\"" + labelFrom((move.from === 2 || move.from === 4 ? "no" : "edit") + " · ↩ " + move.clock, 0, false, false) + "\"| m" + move.to
  const label = mermaidLabel(backAnswer(move.from) + " · ↩ " + move.clock);
  return "  m" + move.from + " ==>|\"" + label + "\"| m" + move.to;
}

/** How many lines the stations take: one per arrow between them, or one for a station alone. */
//@ pure
export function stepCount(stations: number): number {
  //@ type stations nat
  //@ type \result nat
  return stations >= 2 ? stations - 1 : stations;
}

/**
 * Line `i` of `lines`, and "" past its end. The contract below reads the moves back's lines with it: lsc's faithful
 * subset shows an element read in range only at an index of one term and a number, and theirs has two.
 */
//@ pure
export function lineAt(lines: string[], i: number): string {
  //@ type i nat
  return i < lines.length ? lines[i]! : "";
}

/** Whether one of the first `n` stations is milestone `m`. */
//@ pure
export function hasMilestone(stations: Station[], m: number, n: number): boolean {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > stations.length) return false;
  return stations[n - 1]!.milestone === m || hasMilestone(stations, m, n - 1);
}

/** How many lines the way out of security testing takes: one when security testing is among the stations, else none. */
//@ pure
export function wayOut(stations: Station[]): number {
  //@ type \result nat
  return hasMilestone(stations, 6, stations.length) ? 1 : 0;
}

/** Whether the first `n` stations come in milestone order, each milestone at most once. */
//@ pure
export function ascending(stations: Station[], n: number): boolean {
  //@ type n nat
  //@ decreases n
  if (n <= 1 || n > stations.length) return true;
  return ascending(stations, n - 1) && stations[n - 2]!.milestone < stations[n - 1]!.milestone;
}

/** Whether milestone `m` is one of the stations. */
export function drawsMilestone(stations: Station[], m: number): boolean {
  //@ type i nat
  // Note: milestone m is one of the stations.
  //@ ensures \result === hasMilestone(stations, m, stations.length)
  let found = false;
  let i = 0;
  while (i < stations.length) {
    //@ invariant i <= stations.length
    //@ invariant found === hasMilestone(stations, m, i)
    //@ decreases stations.length - i
    if (stations[i]!.milestone === m) found = true;
    i = i + 1;
  }
  return found;
}

/** How many of the first `n` moves go back from one station to an earlier one: the ones the chart draws. */
//@ pure
export function keptBefore(stations: Station[], moves: MoveBack[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n <= 0 || n > moves.length) return 0;
  return keptBefore(stations, moves, n - 1)
    + (hasMilestone(stations, moves[n - 1]!.from, stations.length) && hasMilestone(stations, moves[n - 1]!.to, stations.length) && moves[n - 1]!.to < moves[n - 1]!.from ? 1 : 0);
}

/**
 * The plan as the lines of a Mermaid flow chart, read left to right: its heading, each station's arrow to the next, the
 * way out of security testing when it stops and it is among the stations, each move back between two of the stations
 * in order, and the four classes the nodes use. No stations draw no chart, and a move back to or from a milestone
 * that isn't a station draws no arrow, so every node the chart names is a station's. A move that doesn't go back, to a
 * later milestone or its own, is no move back and draws no arrow either. The stations come in milestone
 * order, each milestone at most once, so no node is drawn two ways; any of them may be missing.
 */
export function mermaidChart(stations: Station[], moves: MoveBack[]): string[] {
  //@ requires ascending(stations, stations.length)
  //@ type at nat
  //@ type j nat
  // Note: no stations draw no chart.
  //@ ensures stations.length === 0 ==> \result.length === 0
  // Note: a chart is a left-to-right flow chart.
  //@ ensures stations.length > 0 ==> \result.length === 5 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)
  //@ ensures stations.length > 0 ==> \result[0] === "flowchart LR"
  // Each milestone is one node, drawn the same wherever the chart names it, and each step leads to the next
  //@ ensures forall(k: nat, k + 1 < stations.length ==> 1 + k < \result.length && \result[1 + k] === "  " + stationNode(stations[k], stationLabel(stations[k])) + " " + (stations[k + 1].status === "to-do" ? "-.->" : "-->") + (stations[k].milestone === 6 ? "|proven|" : stations[k].milestone === 2 || stations[k].milestone === 4 ? "|yes|" : "") + " " + stationNode(stations[k + 1], stationLabel(stations[k + 1])))
  //@ ensures stations.length === 1 ==> 1 < \result.length && \result[1] === "  " + stationNode(stations[0], stationLabel(stations[0]))
  // Security testing can stop the plan when it is blocked or fails, and the chart draws that way out only when security testing is one of its stations
  //@ ensures stations.length > 0 && wayOut(stations) === 1 ==> \result[1 + stepCount(stations.length)] === "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
  // Each move back is an arrow from the milestone it left to the one it went back to, labelled no or edit and its time, and each move back between two stations is drawn, in order
  //@ ensures stations.length > 0 ==> forall(k: nat, (k < moves.length && hasMilestone(stations, moves[k].from, stations.length) && hasMilestone(stations, moves[k].to, stations.length) && moves[k].to < moves[k].from) ==> lineAt(\result, 1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, k)) === "  m" + moves[k].from + " ==>|\"" + labelFrom((moves[k].from === 2 || moves[k].from === 4 ? "no" : "edit") + " · ↩ " + moves[k].clock, 0, false, false) + "\"| m" + moves[k].to)
  // Note: the four classes the nodes use.
  //@ ensures stations.length > 0 ==> \result[1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37"
  //@ ensures stations.length > 0 ==> \result[2 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px"
  //@ ensures stations.length > 0 ==> \result[3 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e"
  //@ ensures stations.length > 0 ==> \result[4 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3"
  // Note: each milestone is one station at most, so the chart draws each node one way.
  //@ ensures forall(i: nat, forall(k: nat, (i < k && k < stations.length) ==> stations[i].milestone < stations[k].milestone))
  const lines: string[] = [];
  if (stations.length === 0) return lines;
  lines.push("flowchart LR");
  let at = 0;
  while (at + 1 < stations.length) {
    //@ invariant at + 1 <= stations.length || at === 0
    //@ invariant lines.length === 1 + at
    //@ invariant lines[0] === "flowchart LR"
    //@ invariant forall(k: nat, k < at ==> k + 1 < stations.length && 1 + k < lines.length && lines[1 + k] === "  " + stationNode(stations[k], stationLabel(stations[k])) + " " + (stations[k + 1].status === "to-do" ? "-.->" : "-->") + (stations[k].milestone === 6 ? "|proven|" : stations[k].milestone === 2 || stations[k].milestone === 4 ? "|yes|" : "") + " " + stationNode(stations[k + 1], stationLabel(stations[k + 1])))
    //@ decreases stations.length - at
    const step = stepLine(stations[at]!, stations[at + 1]!);
    lines.push(step);
    at = at + 1;
  }
  if (stations.length === 1) {
    const alone = nodeLine(stations[0]!);
    lines.push(alone);
  }
  const security = drawsMilestone(stations, 6);
  if (security) lines.push("  m6 -.->|blocked or failed| x([\"stops\"]):::todo");
  let j = 0;
  while (j < moves.length) {
    //@ invariant j <= moves.length
    //@ invariant lines.length === 1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, j)
    //@ invariant lines[0] === "flowchart LR"
    //@ invariant forall(k: nat, k + 1 < stations.length ==> 1 + k < lines.length && lines[1 + k] === "  " + stationNode(stations[k], stationLabel(stations[k])) + " " + (stations[k + 1].status === "to-do" ? "-.->" : "-->") + (stations[k].milestone === 6 ? "|proven|" : stations[k].milestone === 2 || stations[k].milestone === 4 ? "|yes|" : "") + " " + stationNode(stations[k + 1], stationLabel(stations[k + 1])))
    //@ invariant stations.length === 1 ==> 1 < lines.length && lines[1] === "  " + stationNode(stations[0], stationLabel(stations[0]))
    //@ invariant wayOut(stations) === 1 ==> lines[1 + stepCount(stations.length)] === "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
    //@ invariant forall(k: nat, (k < j && k < moves.length && hasMilestone(stations, moves[k].from, stations.length) && hasMilestone(stations, moves[k].to, stations.length) && moves[k].to < moves[k].from) ==> lineAt(lines, 1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, k)) === "  m" + moves[k].from + " ==>|\"" + labelFrom((moves[k].from === 2 || moves[k].from === 4 ? "no" : "edit") + " · ↩ " + moves[k].clock, 0, false, false) + "\"| m" + moves[k].to)
    //@ decreases moves.length - j
    const fromShown = drawsMilestone(stations, moves[j]!.from);
    const toShown = drawsMilestone(stations, moves[j]!.to);
    if (fromShown && toShown && moves[j]!.to < moves[j]!.from) {
      const back = moveLine(moves[j]!);
      lines.push(back);
    }
    j = j + 1;
  }
  lines.push("  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37");
  lines.push("  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px");
  lines.push("  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e");
  lines.push("  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3");
  return lines;
}

// The proof tests of the chart live here: their contracts name the helpers above, which lsc carries only within this file.
// pdd_spot: The reviewers, on their second try, are a diamond marked now, with the question mark and the try.
//@ ensures \result === "  m2{\"● reviewers? · try 2 of 5\"}:::now"
export function spotReviewersDiamond(): string {
  return nodeLine({ milestone: 2, status: "now", tries: "try 2 of 5", redone: 0 });
}

// pdd_spot: The person's approval is a diamond too, with its question mark, still to do.
//@ ensures \result === "  m4{\"○ approval?\"}:::todo"
export function spotApprovalDiamond(): string {
  return nodeLine({ milestone: 4, status: "to-do", tries: "", redone: 0 });
}

// pdd_spot: A redone milestone that decides nothing is a rounded box that says how often it was redone.
//@ ensures \result === "  m1([\"✓ contracts · redone ×2\"]):::done"
export function spotRedoneBox(): string {
  return nodeLine({ milestone: 1, status: "done", tries: "", redone: 2 });
}

// pdd_spot: Stopped security testing is a diamond in the stopped class, with its tries.
//@ ensures \result === "  m6{\"✗ security? · try 3 of 10\"}:::stopped"
export function spotStoppedSecurity(): string {
  return nodeLine({ milestone: 6, status: "stopped", tries: "try 3 of 10", redone: 0 });
}

// pdd_spot: The step from the reviewers to a plan still to do is dotted and answers yes.
//@ ensures \result === "  m2{\"● reviewers? · try 2 of 5\"}:::now -.->|yes| m3([\"○ plan\"]):::todo"
export function spotDottedAhead(): string {
  return stepLine({ milestone: 2, status: "now", tries: "try 2 of 5", redone: 0 }, { milestone: 3, status: "to-do", tries: "", redone: 0 });
}

// pdd_spot: The step out of the approval answers yes.
//@ ensures \result === "  m4{\"● approval?\"}:::now -.->|yes| m5([\"○ code+proof\"]):::todo"
export function spotApprovalAnswersYes(): string {
  return stepLine({ milestone: 4, status: "now", tries: "", redone: 0 }, { milestone: 5, status: "to-do", tries: "", redone: 0 });
}

// pdd_spot: Once shipping is under way, the step from security testing is solid and answers proven.
//@ ensures \result === "  m6{\"✓ security? · 2 tries\"}:::done -->|proven| m7([\"● ship\"]):::now"
export function spotSolidProven(): string {
  return stepLine({ milestone: 6, status: "done", tries: "2 tries", redone: 0 }, { milestone: 7, status: "now", tries: "", redone: 0 });
}

// pdd_spot: A step between two done milestones is solid and, out of a box, answers nothing.
//@ ensures \result === "  m0([\"✓ intent\"]):::done --> m1([\"✓ contracts\"]):::done"
export function spotDoneToDone(): string {
  return stepLine({ milestone: 0, status: "done", tries: "", redone: 0 }, { milestone: 1, status: "done", tries: "", redone: 0 });
}

// pdd_spot: The step into stopped security testing is solid.
//@ ensures \result === "  m5([\"✓ code+proof\"]):::done --> m6{\"✗ security? · try 3 of 10\"}:::stopped"
export function spotDoneToStopped(): string {
  return stepLine({ milestone: 5, status: "done", tries: "", redone: 0 }, { milestone: 6, status: "stopped", tries: "try 3 of 10", redone: 0 });
}

// pdd_spot: A move back from the reviewers to the contracts is a thick arrow from m2 to m1, answering no, with its time.
//@ ensures \result === "  m2 ==>|\"no · ↩ 14:02\"| m1"
export function spotMoveBack(): string {
  return moveLine({ from: 2, to: 1, clock: "14:02" });
}

// pdd_spot: A move back from security testing is an edit.
//@ ensures \result === "  m6 ==>|\"edit · ↩ 16:40\"| m1"
export function spotEditBack(): string {
  return moveLine({ from: 6, to: 1, clock: "16:40" });
}

// pdd_spot: A move back's time is cleaned like any label, so it can't end the arrow or start a node.
//@ ensures \result === "  m1 ==>|\"edit · ↩ 14:02 m0 evil pwn\"| m0"
export function spotClockCleaned(): string {
  return moveLine({ from: 1, to: 0, clock: "14:02\"| m0\n  evil[\"pwn" });
}

// pdd_spot: A label loses its quotes, brackets and line breaks, and its spaces close up.
//@ ensures \result === "a b c"
export function spotLabelCleaned(): string {
  return mermaidLabel("  a \"b\"\n[c] ");
}

// pdd_spot: Every character that could end a label or its node counts as a space: a quote, a line break, a backslash, each bracket, <, >, |, # and ;.
//@ ensures \result === "a b c d e f g h i j k l m n o p"
export function spotLabelSyntaxGone(): string {
  return mermaidLabel("a\"b\rc\nd\\e[f]g{h}i(j)k<l>m|n#o;p");
}

// pdd_spot: A label keeps every other character as it is, in order.
//@ ensures \result === "✓ é·x+y"
export function spotLabelKeeps(): string {
  return mermaidLabel("\t✓  é·x+y ");
}

// pdd_spot: Two stations before security testing and a move back make a chart of seven lines: the step, the move back, then the classes, and no way out of a security test that isn't drawn.
//@ ensures \result.length === 7 && \result[0] === "flowchart LR" && \result[1] === "  m0([\"✓ intent\"]):::done --> m1([\"● contracts · redone ×1\"]):::now" && \result[2] === "  m1 ==>|\"edit · ↩ 14:02\"| m0"
export function spotTwoStations(): string[] {
  return mermaidChart([{ milestone: 0, status: "done", tries: "", redone: 0 }, { milestone: 1, status: "now", tries: "", redone: 1 }], [{ from: 1, to: 0, clock: "14:02" }]);
}

// pdd_spot: A station alone is drawn as its node on a line of its own.
//@ ensures \result.length === 6 && \result[1] === "  m0([\"● intent\"]):::now"
export function spotOneStation(): string[] {
  return mermaidChart([{ milestone: 0, status: "now", tries: "", redone: 0 }], []);
}

// pdd_spot: No stations draw no chart, even with a move back.
//@ ensures \result.length === 0
export function spotNoStations(): string[] {
  return mermaidChart([], [{ from: 2, to: 1, clock: "14:02" }]);
}

// pdd_spot: With security testing among the stations, the way out of it follows the steps.
//@ ensures \result.length === 7 && \result[1] === "  m5([\"✓ code+proof\"]):::done --> m6{\"● security?\"}:::now" && \result[2] === "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
export function spotSecurityWayOut(): string[] {
  return mermaidChart([{ milestone: 5, status: "done", tries: "", redone: 0 }, { milestone: 6, status: "now", tries: "", redone: 0 }], []);
}

// pdd_spot: A move back to or from a milestone that isn't a station draws no arrow, so the chart names no node it lacks.
//@ ensures \result.length === 6 && \result[1] === "  m0([\"● intent\"]):::now"
export function spotNoPhantomStation(): string[] {
  return mermaidChart([{ milestone: 0, status: "now", tries: "", redone: 0 }], [{ from: 6, to: 0, clock: "14:02" }]);
}

// pdd_spot: Between moves that join no stations, a move back between two stations is still drawn.
//@ ensures \result.length === 7 && \result[2] === "  m1 ==>|\"edit · ↩ 14:05\"| m0"
export function spotKeptBetweenPhantoms(): string[] {
  return mermaidChart([{ milestone: 0, status: "done", tries: "", redone: 0 }, { milestone: 1, status: "now", tries: "", redone: 1 }],
    [{ from: 6, to: 0, clock: "14:02" }, { from: 1, to: 0, clock: "14:05" }, { from: 2, to: 1, clock: "14:07" }]);
}

// pdd_spot: A move back from a station to a milestone that isn't one draws no arrow either.
//@ ensures \result.length === 6
export function spotNoPhantomTarget(): string[] {
  return mermaidChart([{ milestone: 2, status: "now", tries: "", redone: 0 }], [{ from: 2, to: 1, clock: "14:02" }]);
}

// pdd_spot: Two stations of one milestone aren't in milestone order, so the chart never takes them.
//@ ensures \result === false
export function spotDuplicateMilestone(): boolean {
  return ascending([{ milestone: 6, status: "done", tries: "", redone: 0 }, { milestone: 6, status: "now", tries: "", redone: 0 }], 2);
}

// pdd_spot: Sparse stations in milestone order are, so the chart takes any of them missing.
//@ ensures \result === true
export function spotSparseInOrder(): boolean {
  return ascending([{ milestone: 0, status: "done", tries: "", redone: 0 }, { milestone: 2, status: "now", tries: "", redone: 0 }, { milestone: 6, status: "to-do", tries: "", redone: 0 }], 3);
}

// pdd_spot: Only a move back draws an arrow: of a move forward, a move back and a move to the same milestone, the chart draws the move back alone.
//@ ensures \result.length === 7
//@ ensures \result[2] === "  m1 ==>|\"edit · ↩ 14:03\"| m0"
export function spotOnlyMovesBack(): string[] {
  return mermaidChart([{ milestone: 0, status: "done", tries: "", redone: 1 }, { milestone: 1, status: "now", tries: "", redone: 0 }],
    [{ from: 0, to: 1, clock: "14:02" }, { from: 1, to: 0, clock: "14:03" }, { from: 1, to: 1, clock: "14:04" }]);
}
