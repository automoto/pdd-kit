Status: draft

# `graphPanelRows` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `compact`, `graph`, `panel`, `LemmaScript` |

# Summary

- **What it does:** Draws the graph view of the panel. The compact line and the rule that picks between the person's drawing, the compact line and the checklist are proven with LemmaScript; the adapter and the row assembly are tested.
- **Entrypoints:**
  - `/pdd-graph`, `watch --view graph` → `graphPanelRows`, `panelDrawing`, `pitchFor`, `lineFits`, `lineMarkOf`, `runStation`, `stagesShown`, `hookRows`, `hookRowCount`, `digitsOf`, `labelFor`, `compactDrawing`: Draws the panel's graph view in the checklist's box: the top rows, the drawing the panel picked, the selected item and the record note.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/view/graph-panel-rows.md) · [Proof strategy](../../../../../research/packages/core/progress/view/graph-panel-rows.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/view.ts)

[The seven /pdd-graph entrypoints](../../../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md) · [`progressPanel`](progress-panel.md) · [`progressGraph`](../graph/progress-graph.md)

```mermaid
flowchart LR
  panel["progressPanel"] --> rule["panelDrawing: proven"]
  rule --> gpr["graphPanelRows: tested"]
  gpr --> comp["compactDrawing and compact rules: proven"]
```

**Caption:** Where `graphPanelRows` sits: the panel picks a drawing by panelDrawing's rule, and graphPanelRows draws it in the checklist's box.

## Decisions

### Compact line, from the former compact-layout plan

#### Intent review: the question for you

- **Does this plan match what you meant?** Not answered yet.

It covers the compact line and the switch rule, proven with LemmaScript for every input. Both review rounds are closed.

- **Behavior:** the eight stations once each, in milestone order, at column 2 + pitch × i, the pitch the widest from 12 down to 3 at which every name fits, else 2; a hook ↩×N above station m exactly when it was redone, N up to 99; exactly one label, on the run's station; stage names that fit and touch nothing, the run's own kept; the selection moves nothing; brackets only without colour.
- **The switch rule:** the person's drawing when its whole box fits and cuts nothing, else the compact line from 24 columns, else the checklist; `--drawing compact` forces the line.
- **Conditions:** a count over 99 sends the panel to the checklist, which shows the count; from 22 columns no text is cut; each station's words start with its own status, so a station under way can't be labelled stopped.
- **Scope:** compact-rules.ts and compact.ts. compact-drawing.ts, the adapter, and view.ts's sizes for the switch rule are tested.
- **What is tested, not proven:** the adapter, compact-drawing.ts, which reads the items, finds the selected item once and writes the pieces into rows (row assembly has no contract of its own; it throws on an overlap and the panel shows the checklist); and view.ts's sizes for the switch rule.
- **Trust limits:** no clause says the line draws the checklist's items.

Answer with one of:

- **Matches my intent**
- **Change the intent**: name the promise to change.
- **Explain or simplify**: another example or a diagram, with the same promises.
- **Review the formal spec**

You chose to give one intent review, on these restructured plans. Start with the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan, entrypoint 1.

#### Your decisions

- **The shape:** a bare metro line: marks only, the current station labelled with its state, moves back as hooks ↩×N above their station, stage names below.
- **Chosen by room:** the panel picks it by its rows and columns; `--drawing compact` forces it; `show` never switches on its own.
- **The compact box drops the record note;** nothing more is drawn for a move's origin; the label stays on the run's station.

#### Assumed decisions

These calls were made while nobody could answer. Each one is an assumption you can override.

- **Counts up to 99:** the core requires each count to be at most 99, so a hook fits at every width from 20 and shows exactly when its count is positive. A record with a count over 99 shows the checklist. Shifting a hook left to fit any count was rejected as about a day of Lean for counts far outside real use.
- **The switch rule measures in the drawn style:** whether a drawing cuts a text is checked in the style it is drawn in, so an ASCII metro map that cuts a time gives way to the line.
- **A narrow box keeps what matters:** at 24 columns the title keeps the percentage and the bottom edge keeps g, then Esc.
- **A selected label wraps:** the selected item's name wraps under itself instead of being cut, in every drawing.
- **Plain text only:** the adapter leaves out control characters and writes any other character outside printable ASCII and × as "?", so a column, a character and a code unit are one thing.

#### Open

- **Row assembly:** the adapter writes the pieces into rows with no contract of its own. It throws on an overlap, the panel then shows the checklist, and tests check the drawn rows.
- **The fold's targets and `wordsOf`** stay adapter code, covered by tests rather than the proof.
- **The switch rule's inputs:** view.ts measures the tallest box and whether a drawing cuts a text; tests check them.

# Entrypoints

## 1. `/pdd-graph`, `watch --view graph` → [`graphPanelRows`](https://github.com/githubnext/pdd-kit/blob/b3cdfe0b29f64c51e2e80f15897191172929c7ca/packages/core/src/progress/view.ts#L433-L458), [`panelDrawing`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L305-L307), [`pitchFor`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L55-L60), [`lineFits`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L72-L74), [`lineMarkOf`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L80-L87), [`runStation`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L121-L128), [`stagesShown`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184), [`hookRows`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L233-L244), [`hookRowCount`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L280-L285), [`digitsOf`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L45-L48), [`labelFor`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L114-L125), [`compactDrawing`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

- **Description:** Draws the panel's graph view in the checklist's box: the top rows, the drawing the panel picked, the selected item and the record note.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`compact-rules.ts:305-307`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L305-L307)

```typescript
export function panelDrawing(chosen: "metro" | "flow", tallest: number, rows: number, cuts: boolean, columns: number, forced: boolean): string {
  // The panel shows the person's drawing when it fits, else the compact line from 24 columns, else the checklist
  //@ ensures \result === (forced ? "compact" : tallest <= rows && !cuts ? chosen : columns >= 24 ? "compact" : "checklist")
```

[`compact-rules.ts:55-60`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L55-L60)

```typescript
export function pitchFor(width: number): number {
  //@ ensures \result >= 2 && \result <= 12
  // The line holds the eight stations, and from 22 columns every name fits from its station's column
  //@ ensures \result === 2 || (5 * \result + 12 <= width && 6 * \result + 10 <= width && 7 * \result + 6 <= width)
  //@ ensures \result === 12 || 5 * (\result + 1) + 12 > width || 6 * (\result + 1) + 10 > width || 7 * (\result + 1) + 6 > width
  //@ type pitch nat
```

[`compact-rules.ts:72-74`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L72-L74)

```typescript
export function lineFits(width: number): boolean {
  // Below 20 columns the line itself doesn't fit
  //@ ensures \result <==> width >= 20
```

[`compact-rules.ts:80-87`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L80-L87)

```typescript
export function lineMarkOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has a mark of its own, one column wide, in Unicode and in ASCII
  //@ ensures status === "done" ==> \result === (ascii ? "x" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "*" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "o" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "!" : "✗")
  // Note: every mark is one column, whatever the status.
  //@ ensures \result.length === 1
```

[`compact-rules.ts:121-128`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L121-L128)

```typescript
export function runStation(statuses: ("done" | "now" | "to-do" | "stopped")[]): number {
  //@ type i nat
  //@ type j nat
  // The station the run is at is the one now or stopped, else the last one done, else the first
  //@ ensures \result >= 0 && (statuses.length === 0 || \result < statuses.length)
  //@ ensures exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) ==> (\result < statuses.length && (statuses[\result] === "now" || statuses[\result] === "stopped") && forall(k: nat, k < \result ==> statuses[k] !== "now" && statuses[k] !== "stopped"))
  //@ ensures !exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) && exists(k: nat, k < statuses.length && statuses[k] === "done") ==> (\result < statuses.length && statuses[\result] === "done" && forall(k: nat, \result < k && k < statuses.length ==> statuses[k] !== "done"))
  //@ ensures !exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) && !exists(k: nat, k < statuses.length && statuses[k] === "done") ==> \result === 0
```

[`compact-rules.ts:167-184`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184)

```typescript
export function stagesShown(pitch: number, width: number, runStage: number): StagesShown {
  //@ requires pitch >= 2
  //@ requires runStage >= 0 && runStage <= 2
  // Each stage name shown fits the width
  //@ ensures \result.plan ==> 6 <= width
  //@ ensures \result.prove ==> 5 * pitch + 7 <= width
  //@ ensures \result.ship ==> 7 * pitch + 6 <= width
  // No two stage names touch
  //@ ensures \result.prove && \result.ship ==> 5 * pitch + 8 <= 7 * pitch + 2
  // The stage the run is in keeps its name whenever it fits
  //@ ensures runStage === 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 1 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.ship <==> 7 * pitch + 6 <= width)
  // Every other stage's name shows when it fits and touches no name placed before it
  //@ ensures runStage !== 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 0 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.prove <==> (5 * pitch + 7 <= width && (!\result.ship || 5 * pitch + 8 <= 7 * pitch + 2)))
  //@ ensures runStage !== 2 ==> (\result.ship <==> (7 * pitch + 6 <= width && (!\result.prove || 5 * pitch + 8 <= 7 * pitch + 2)))
```

[`compact-rules.ts:233-244`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L233-L244)

```typescript
export function hookRows(counts: number[], texts: string[], pitch: number, width: number): number[] {
  //@ type k nat
  //@ type r nat
  //@ requires counts.length === texts.length
  //@ ensures \result.length === counts.length
  // A hook stands above each station a move went back to, when it fits before the edge
  //@ ensures forall(i: nat, i < counts.length ==> (\result[i] >= 0 <==> (counts[i] > 0 && 2 + pitch * i + 3 + texts[i].length < width)))
  //@ ensures forall(i: nat, i < counts.length ==> \result[i] >= -1 && \result[i] <= i)
  // No two hooks on one row overlap, their brackets included
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < counts.length && \result[a] >= 0 && \result[a] === \result[b] ==> 2 + pitch * a + 3 + texts[a].length < 2 + pitch * b - 1))
  // Each hook stands on the lowest row it overlaps no hook on
  //@ ensures forall(b: nat, forall(r: nat, b < counts.length && r < \result[b] ==> exists(a: nat, a < b && \result[a] === r && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * b - 1)))
```

[`compact-rules.ts:280-285`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L280-L285)

```typescript
export function hookRowCount(rows: number[]): number {
  //@ type k nat
  //@ ensures \result >= 0
  // Every hook stands on one of the hook rows
  //@ ensures forall(i: nat, i < rows.length ==> rows[i] < \result)
  //@ ensures \result === 0 || exists(i: nat, i < rows.length && rows[i] === \result - 1)
```

[`compact.ts:45-48`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L45-L48)

```typescript
export function digitsOf(n: number): string {
  // A count from 0 to 99 reads as its decimal digits
  //@ ensures n >= 0 && n <= 9 ==> \result === digitChar(n)
  //@ ensures n >= 10 && n <= 99 ==> \result === digitChar(tensOf(n)) + digitChar(n - 10 * tensOf(n))
```

[`compact.ts:114-125`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L114-L125)

```typescript
export function labelFor(name: string, words: string[], room: number, ascii: boolean): LabelText {
  //@ requires room >= 1
  // Note: plain text, so a column, a character and a code unit are one thing, and at most four words.
  //@ requires forall(i: nat, i < name.length ==> plainChar(name.slice(i, i + 1)))
  //@ requires words.length <= 4 && forall(j: nat, j < words.length ==> forall(i: nat, i < words[j].length ==> plainChar(words[j].slice(i, i + 1))))
  // The label fits from its station's column to the edge
  //@ ensures \result.head.length + \result.tail.length <= room
  // The label starts with the station's whole short name when it fits, and words follow only then
  //@ ensures name.length <= room ==> \result.head === name
  //@ ensures name.length > room ==> \result.tail === "" && \result.head === name.slice(0, room - 1) + cutMark(ascii)
  // The words after the name are the checklist's first words for the station, as many as fit, in parentheses
  //@ ensures name.length <= room ==> exists(m: nat, m <= words.length && \result.tail === wordsIn(words.slice(0, m)) && (m === words.length || name.length + wordsIn(words.slice(0, m + 1)).length > room))
```

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  // The line holds the eight stations once each, in milestone order, at column 2 + pitch × i
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  // No row is wider than the width
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  // Nothing is drawn over another part
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  // A hook stands above station k exactly when a move went back to it and it fits, and it reads ↩× and the count
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  // Exactly one station is labelled: the run's station, from its column, with its whole short name when that fits
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  // The selection moves nothing: every slot's column and row are the same whatever is selected, and only its tone and brackets change
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  // Brackets show only without colour
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  // A hook stands above station m exactly when redone[m] is more than 0
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  // The selection shows once: a selected station's mark, and then no hook
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  // From 22 columns no text is cut: the label starts with the station's whole short name
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

</details>

### Invariants

<details>
<summary>The panel shows the person's drawing when it fits, else the compact line from 24 columns, else the checklist</summary>

```mermaid
flowchart LR
  f{"--drawing compact?"} -- yes --> c["compact"]
  f -- no --> t{"tallest box fits the rows, and nothing cut?"}
  t -- yes --> d["metro or flow"]
  t -- no --> w{"24 columns or more?"}
  w -- yes --> c2["compact"]
  w -- no --> l["checklist"]
```

**Caption:** The rule reads only sizes: the tallest box any selection gives, the rows, whether the drawing cut a text, and the columns. So moving the selection never switches the drawing.

**Formal spec**

[`compact-rules.ts:305-307`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L305-L307)

```typescript
export function panelDrawing(chosen: "metro" | "flow", tallest: number, rows: number, cuts: boolean, columns: number, forced: boolean): string {
  // The panel shows the person's drawing when it fits, else the compact line from 24 columns, else the checklist
  //@ ensures \result === (forced ? "compact" : tallest <= rows && !cuts ? chosen : columns >= 24 ? "compact" : "checklist")
```

**Tests**

<details>
<summary>Scenario: the chosen drawing shows when its box fits the rows and cuts nothing</summary>

```gherkin
@test @proved @spotChosenFits
Scenario: the chosen drawing shows when its box fits the rows and cuts nothing
  Given the flow chart, its tallest box 40 rows, 60 rows and 30 columns, nothing cut
  When  panelDrawing chooses
  Then  it returns "flow"
```

</details>

<details>
<summary>Scenario: a metro map taller than the rows gives way to the compact line</summary>

```gherkin
@test @proved @spotTooTall
Scenario: a metro map taller than the rows gives way to the compact line
  Given the metro map, its tallest box 48 rows, 24 rows and 40 columns
  When  panelDrawing chooses
  Then  it returns "compact"
```

</details>

<details>
<summary>Scenario: a tall metro map is never shown anyway</summary>

```gherkin
@test @refuted @refuteTooTall
Scenario: a tall metro map is never shown anyway
  Given the metro map, 48 rows tall, in 24 rows
  When  a test claims it returns "metro"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a metro map that cuts its text gives way to the compact line, whatever the rows</summary>

```gherkin
@test @proved @spotCutsText
Scenario: a metro map that cuts its text gives way to the compact line, whatever the rows
  Given the metro map, 52 rows tall, 60 rows and 24 columns, a text cut
  When  panelDrawing chooses
  Then  it returns "compact"
```

</details>

<details>
<summary>Scenario: below 24 columns, a drawing that doesn't fit gives way to the checklist</summary>

```gherkin
@test @proved @spotTooNarrow
Scenario: below 24 columns, a drawing that doesn't fit gives way to the checklist
  Given the metro map, 54 rows tall, 60 rows and 23 columns, a text cut
  When  panelDrawing chooses
  Then  it returns "checklist"
```

</details>

<details>
<summary>Scenario: a terminal below 24 columns never gets the compact line</summary>

```gherkin
@test @refuted @refuteTooNarrow
Scenario: a terminal below 24 columns never gets the compact line
  Given the same map at 23 columns
  When  a test claims it returns "compact"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: --drawing compact forces the compact line, even when the metro map fits</summary>

```gherkin
@test @proved @spotForced
Scenario: --drawing compact forces the compact line, even when the metro map fits
  Given the metro map, 19 rows tall, 60 rows and 120 columns, forced
  When  panelDrawing chooses
  Then  it returns "compact"
```

</details>

<details>
<summary>Scenario: the panel shows the chosen drawing when its whole box fits, else compact, else the checklist below 24 columns</summary>

```gherkin
@unit @passed
Scenario: the panel shows the chosen drawing when its whole box fits, else compact, else the checklist below 24 columns
  Given the fixture runs at many panel sizes
  When  the panel draws the graph view
  Then  it shows the drawing panelDrawing names
```

</details>

<details>
<summary>Scenario: the selection never switches the drawing</summary>

```gherkin
@unit @passed
Scenario: the selection never switches the drawing
  Given a run whose boxes differ in height with the selection
  When  the selection moves through every item
  Then  the drawing stays the same, since the fit test reads the tallest box any selection gives
```

</details>

<details>
<summary>Scenario: the switch rule measures the drawing in the style it is drawn in</summary>

```gherkin
@unit @passed
Scenario: the switch rule measures the drawing in the style it is drawn in
  Given a full drawing at 30 by 60 in ASCII
  When  the panel draws the graph view
  Then  a full drawing shows every move's time whole, or the compact line replaces it
```

</details>

<details>
<summary>Scenario: a width or height that isn't a whole number draws the requested drawing in the real panel: metro, flow, or the forced compact line</summary>

```gherkin
@unit @passed
Scenario: a width or height that isn't a whole number draws the requested drawing in the real panel: metro, flow, or the forced compact line
  Given widths 40.5, NaN and Infinity at 60 rows, and heights NaN, 2.5 and Infinity at 60 columns
  When  the panel draws metro, flow and forced compact
  Then  each draws the requested drawing
```

</details>

Still open: view.ts measures the tallest box and whether the drawing cut a text, and only tests check those numbers. Should a proof cover them? Until someone answers, the plan assumes the tests stand in for one

</details>

<details>
<summary>The line holds the eight stations, and from 22 columns every name fits from its station's column</summary>

```mermaid
flowchart LR
  w["width"] --> p{"widest gap from 12 to 3 where code+proof, security and ship fit?"}
  p -- found --> g["that gap"]
  p -- none --> two["2"]
```

**Caption:** The gap is 2 at 20 columns, 3 at 28, 7 at 56 and at most 12, the metro map's.

**Formal spec**

[`compact-rules.ts:55-60`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L55-L60)

```typescript
export function pitchFor(width: number): number {
  //@ ensures \result >= 2 && \result <= 12
  // The line holds the eight stations, and from 22 columns every name fits from its station's column
  //@ ensures \result === 2 || (5 * \result + 12 <= width && 6 * \result + 10 <= width && 7 * \result + 6 <= width)
  //@ ensures \result === 12 || 5 * (\result + 1) + 12 > width || 6 * (\result + 1) + 10 > width || 7 * (\result + 1) + 6 > width
  //@ type pitch nat
```

**Tests**

<details>
<summary>Scenario: at 20 columns the gap is 2, the narrowest</summary>

```gherkin
@test @proved @spotNarrowestPitch
Scenario: at 20 columns the gap is 2, the narrowest
  Given 20 columns
  When  pitchFor gives the gap
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: at 28 columns the gap is 3</summary>

```gherkin
@test @proved @spotPitchThree
Scenario: at 28 columns the gap is 3
  Given 28 columns
  When  pitchFor gives the gap
  Then  it returns 3
```

</details>

<details>
<summary>Scenario: the gap never stays narrow when 3 fits</summary>

```gherkin
@test @refuted @refutePitchThree
Scenario: the gap never stays narrow when 3 fits
  Given 28 columns
  When  a test claims it returns 2
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: at 56 columns, a 60-column panel, the gap is 7</summary>

```gherkin
@test @proved @spotPitchSeven
Scenario: at 56 columns, a 60-column panel, the gap is 7
  Given 56 columns
  When  pitchFor gives the gap
  Then  it returns 7
```

</details>

<details>
<summary>Scenario: however wide the room, the gap is at most 12</summary>

```gherkin
@test @proved @spotWidestPitch
Scenario: however wide the room, the gap is at most 12
  Given 500 columns
  When  pitchFor gives the gap
  Then  it returns 12
```

</details>

<details>
<summary>Scenario: the gap never passes the metro map's</summary>

```gherkin
@test @refuted @refuteWidestPitch
Scenario: the gap never passes the metro map's
  Given 500 columns
  When  a test claims it returns 13
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Below 20 columns the line itself doesn't fit</summary>

```mermaid
flowchart LR
  w{"20 columns or more?"} -- yes --> y["fits"]
  w -- no --> n["doesn't fit"]
```

**Caption:** Below 20 columns the line is drawn at its narrowest and each row is cut at the width.

**Formal spec**

[`compact-rules.ts:72-74`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L72-L74)

```typescript
export function lineFits(width: number): boolean {
  // Below 20 columns the line itself doesn't fit
  //@ ensures \result <==> width >= 20
```

**Tests**

<details>
<summary>Scenario: below 20 columns the line doesn't fit</summary>

```gherkin
@test @proved @spotLineTooNarrow
Scenario: below 20 columns the line doesn't fit
  Given 19 columns
  When  lineFits asks
  Then  it returns false
```

</details>

</details>

<details>
<summary>Each status has a mark of its own, one column wide, in Unicode and in ASCII</summary>

```mermaid
flowchart LR
  d["done"] --> d1["✓ or x"]
  n["now"] --> n1["● or *"]
  t["to do"] --> t1["○ or o"]
  s["stopped"] --> s1["✗ or !"]
```

**Caption:** Each status, left, and its Unicode or ASCII mark, right: one column each.

**Formal spec**

[`compact-rules.ts:80-87`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L80-L87)

```typescript
export function lineMarkOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has a mark of its own, one column wide, in Unicode and in ASCII
  //@ ensures status === "done" ==> \result === (ascii ? "x" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "*" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "o" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "!" : "✗")
  // Note: every mark is one column, whatever the status.
  //@ ensures \result.length === 1
```

**Tests**

<details>
<summary>Scenario: the line's glyphs in both styles</summary>

```gherkin
@test @proved @spotGlyphs
Scenario: the line's glyphs in both styles
  Given a stopped mark in ASCII, a reached and an unreached gap column, the ASCII hook and two columns of a dotted run
  When  the line's glyph rules give them
  Then  together they read "!━-<-x┄┄"
```

</details>

<details>
<summary>Scenario: the glyphs are never swapped</summary>

```gherkin
@test @refuted @refuteGlyphs
Scenario: the glyphs are never swapped
  Given the same glyphs
  When  a test claims they read "!┄=<-x┄┄"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The station the run is at is the one now or stopped, else the last one done, else the first</summary>

```mermaid
flowchart LR
  a{"a station now or stopped?"} -- yes --> b["the first such"]
  a -- no --> c{"any done?"} -- yes --> d["the last done"]
  c -- no --> e["the first"]
```

**Caption:** The label and the strong stage name follow this station.

**Formal spec**

[`compact-rules.ts:121-128`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L121-L128)

```typescript
export function runStation(statuses: ("done" | "now" | "to-do" | "stopped")[]): number {
  //@ type i nat
  //@ type j nat
  // The station the run is at is the one now or stopped, else the last one done, else the first
  //@ ensures \result >= 0 && (statuses.length === 0 || \result < statuses.length)
  //@ ensures exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) ==> (\result < statuses.length && (statuses[\result] === "now" || statuses[\result] === "stopped") && forall(k: nat, k < \result ==> statuses[k] !== "now" && statuses[k] !== "stopped"))
  //@ ensures !exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) && exists(k: nat, k < statuses.length && statuses[k] === "done") ==> (\result < statuses.length && statuses[\result] === "done" && forall(k: nat, \result < k && k < statuses.length ==> statuses[k] !== "done"))
  //@ ensures !exists(k: nat, k < statuses.length && (statuses[k] === "now" || statuses[k] === "stopped")) && !exists(k: nat, k < statuses.length && statuses[k] === "done") ==> \result === 0
```

**Tests**

<details>
<summary>Scenario: the run is at the station now, after the ones done</summary>

```gherkin
@test @proved @spotRunAtNow
Scenario: the run is at the station now, after the ones done
  Given done, now, to do
  When  runStation chooses
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: the run is never at the first done</summary>

```gherkin
@test @refuted @refuteRunAtNow
Scenario: the run is never at the first done
  Given done, now, to do
  When  a test claims it returns 0
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a finished run is at its last station done</summary>

```gherkin
@test @proved @spotRunFinished
Scenario: a finished run is at its last station done
  Given done, done, done
  When  runStation chooses
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: a run not started is at its first station</summary>

```gherkin
@test @proved @spotRunNotStarted
Scenario: a run not started is at its first station
  Given to do, to do
  When  runStation chooses
  Then  it returns 0
```

</details>

</details>

<details>
<summary>Each stage name shown fits the width</summary>

```mermaid
flowchart LR
  p["Plan at column 2"] --- v["Prove at 2 + 5 × gap"] --- s["Ship at 2 + 7 × gap"]
```

**Caption:** Each name stands under its stage's first station and ends inside the width.

**Formal spec**

[`compact-rules.ts:167-184`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184)

```typescript
export function stagesShown(pitch: number, width: number, runStage: number): StagesShown {
  //@ requires pitch >= 2
  //@ requires runStage >= 0 && runStage <= 2
  // Each stage name shown fits the width
  //@ ensures \result.plan ==> 6 <= width
  //@ ensures \result.prove ==> 5 * pitch + 7 <= width
  //@ ensures \result.ship ==> 7 * pitch + 6 <= width
  //@ ensures \result.prove && \result.ship ==> 5 * pitch + 8 <= 7 * pitch + 2
  //@ ensures runStage === 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 1 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.ship <==> 7 * pitch + 6 <= width)
  //@ ensures runStage !== 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 0 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.prove <==> (5 * pitch + 7 <= width && (!\result.ship || 5 * pitch + 8 <= 7 * pitch + 2)))
  //@ ensures runStage !== 2 ==> (\result.ship <==> (7 * pitch + 6 <= width && (!\result.prove || 5 * pitch + 8 <= 7 * pitch + 2)))
```

**Tests**

<details>
<summary>Scenario: at the narrowest gap, a run in Ship keeps Ship's name, and Prove's is left out</summary>

```gherkin
@test @proved @spotStagesShip
Scenario: at the narrowest gap, a run in Ship keeps Ship's name, and Prove's is left out
  Given gap 2, 20 columns, the run in Ship
  When  stagesShown chooses
  Then  Plan and Ship show, Prove doesn't
```

</details>

</details>

<details>
<summary>No two stage names touch</summary>

```mermaid
flowchart LR
  v["Prove"] -. "would touch" .- s["Ship"]
```

**Caption:** At gap 2, Prove and Ship would touch, so one is left out.

**Formal spec**

[`compact-rules.ts:167-184`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184)

```typescript
export function stagesShown(pitch: number, width: number, runStage: number): StagesShown {
  //@ requires pitch >= 2
  //@ requires runStage >= 0 && runStage <= 2
  //@ ensures \result.plan ==> 6 <= width
  //@ ensures \result.prove ==> 5 * pitch + 7 <= width
  //@ ensures \result.ship ==> 7 * pitch + 6 <= width
  // No two stage names touch
  //@ ensures \result.prove && \result.ship ==> 5 * pitch + 8 <= 7 * pitch + 2
  //@ ensures runStage === 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 1 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.ship <==> 7 * pitch + 6 <= width)
  //@ ensures runStage !== 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 0 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.prove <==> (5 * pitch + 7 <= width && (!\result.ship || 5 * pitch + 8 <= 7 * pitch + 2)))
  //@ ensures runStage !== 2 ==> (\result.ship <==> (7 * pitch + 6 <= width && (!\result.prove || 5 * pitch + 8 <= 7 * pitch + 2)))
```

**Tests**

<details>
<summary>Scenario: at the narrowest gap, a run in Prove keeps Prove's name, and Ship's is left out</summary>

```gherkin
@test @proved @spotStagesProve
Scenario: at the narrowest gap, a run in Prove keeps Prove's name, and Ship's is left out
  Given gap 2, 20 columns, the run in Prove
  When  stagesShown chooses
  Then  Plan and Prove show, Ship doesn't
```

</details>

<details>
<summary>Scenario: Ship's name never touches Prove's</summary>

```gherkin
@test @refuted @refuteStagesProve
Scenario: Ship's name never touches Prove's
  Given gap 2, 20 columns, the run in Prove
  When  a test claims Ship shows
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The stage the run is in keeps its name whenever it fits</summary>

```mermaid
flowchart LR
  r["the run's stage"] --> k["its name shows when it fits"]
```

**Caption:** The run's own stage wins when two names would touch.

**Formal spec**

[`compact-rules.ts:167-184`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184)

```typescript
export function stagesShown(pitch: number, width: number, runStage: number): StagesShown {
  //@ requires pitch >= 2
  //@ requires runStage >= 0 && runStage <= 2
  //@ ensures \result.plan ==> 6 <= width
  //@ ensures \result.prove ==> 5 * pitch + 7 <= width
  //@ ensures \result.ship ==> 7 * pitch + 6 <= width
  //@ ensures \result.prove && \result.ship ==> 5 * pitch + 8 <= 7 * pitch + 2
  // The stage the run is in keeps its name whenever it fits
  //@ ensures runStage === 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 1 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.ship <==> 7 * pitch + 6 <= width)
  //@ ensures runStage !== 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 0 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.prove <==> (5 * pitch + 7 <= width && (!\result.ship || 5 * pitch + 8 <= 7 * pitch + 2)))
  //@ ensures runStage !== 2 ==> (\result.ship <==> (7 * pitch + 6 <= width && (!\result.prove || 5 * pitch + 8 <= 7 * pitch + 2)))
```

**Tests**

<details>
<summary>Scenario: a run in Prove keeps Prove's name at the narrowest gap</summary>

```gherkin
@test @proved @spotStagesProve
Scenario: a run in Prove keeps Prove's name at the narrowest gap
  Given gap 2, 20 columns, the run in Prove
  When  stagesShown chooses
  Then  Prove shows
```

</details>

<details>
<summary>Scenario: a run in Ship keeps Ship's name at the narrowest gap</summary>

```gherkin
@test @proved @spotStagesShip
Scenario: a run in Ship keeps Ship's name at the narrowest gap
  Given gap 2, 20 columns, the run in Ship
  When  stagesShown chooses
  Then  Ship shows
```

</details>

</details>

<details>
<summary>Every other stage's name shows when it fits and touches no name placed before it</summary>

```mermaid
flowchart LR
  o["another stage"] --> f{"fits and touches nothing placed?"} -- yes --> y["shows"]
  f -- no --> n["left out whole"]
```

**Caption:** A name that doesn't fit is left out whole, never cut.

**Formal spec**

[`compact-rules.ts:167-184`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184)

```typescript
export function stagesShown(pitch: number, width: number, runStage: number): StagesShown {
  //@ requires pitch >= 2
  //@ requires runStage >= 0 && runStage <= 2
  //@ ensures \result.plan ==> 6 <= width
  //@ ensures \result.prove ==> 5 * pitch + 7 <= width
  //@ ensures \result.ship ==> 7 * pitch + 6 <= width
  //@ ensures \result.prove && \result.ship ==> 5 * pitch + 8 <= 7 * pitch + 2
  //@ ensures runStage === 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 1 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.ship <==> 7 * pitch + 6 <= width)
  // Every other stage's name shows when it fits and touches no name placed before it
  //@ ensures runStage !== 0 ==> (\result.plan <==> 6 <= width)
  //@ ensures runStage === 0 ==> (\result.prove <==> 5 * pitch + 7 <= width)
  //@ ensures runStage === 2 ==> (\result.prove <==> (5 * pitch + 7 <= width && (!\result.ship || 5 * pitch + 8 <= 7 * pitch + 2)))
  //@ ensures runStage !== 2 ==> (\result.ship <==> (7 * pitch + 6 <= width && (!\result.prove || 5 * pitch + 8 <= 7 * pitch + 2)))
```

**Tests**

<details>
<summary>Scenario: Plan shows beside a run in Prove, and Ship is left out</summary>

```gherkin
@test @proved @spotStagesProve
Scenario: Plan shows beside a run in Prove, and Ship is left out
  Given gap 2, 20 columns, the run in Prove
  When  stagesShown chooses
  Then  Plan shows, Ship doesn't
```

</details>

<details>
<summary>Scenario: a stage name that doesn't fit is left out whole</summary>

```gherkin
@unit @passed
Scenario: a stage name that doesn't fit is left out whole
  Given the fixture runs at every width from 20 to 120
  When  the compact line is drawn
  Then  no stage name is cut
```

</details>

</details>

<details>
<summary>A hook stands above each station a move went back to, when it fits before the edge</summary>

```mermaid
flowchart LR
  c{"redone more than 0, and the hook fits?"} -- yes --> h["a hook row"]
  c -- no --> n["-1, no hook"]
```

**Caption:** A station that no move went back to has no hook.

**Formal spec**

[`compact-rules.ts:233-244`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L233-L244)

```typescript
export function hookRows(counts: number[], texts: string[], pitch: number, width: number): number[] {
  //@ type k nat
  //@ type r nat
  //@ requires counts.length === texts.length
  //@ ensures \result.length === counts.length
  // A hook stands above each station a move went back to, when it fits before the edge
  //@ ensures forall(i: nat, i < counts.length ==> (\result[i] >= 0 <==> (counts[i] > 0 && 2 + pitch * i + 3 + texts[i].length < width)))
  //@ ensures forall(i: nat, i < counts.length ==> \result[i] >= -1 && \result[i] <= i)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < counts.length && \result[a] >= 0 && \result[a] === \result[b] ==> 2 + pitch * a + 3 + texts[a].length < 2 + pitch * b - 1))
  //@ ensures forall(b: nat, forall(r: nat, b < counts.length && r < \result[b] ==> exists(a: nat, a < b && \result[a] === r && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * b - 1)))
```

**Tests**

<details>
<summary>Scenario: a station no move went back to has no hook</summary>

```gherkin
@test @proved @spotNoHook
Scenario: a station no move went back to has no hook
  Given counts 0 and 2, gap 4, 40 columns
  When  hookRows places the hooks
  Then  it returns -1 and 0
```

</details>

<details>
<summary>Scenario: there is never a hook without a move back</summary>

```gherkin
@test @refuted @refuteNoHook
Scenario: there is never a hook without a move back
  Given counts 0 and 2
  When  a test claims the first row is 0
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>No two hooks on one row overlap, their brackets included</summary>

```mermaid
flowchart LR
  a["↩×1 at station 0"] --> b["↩×1 at station 1 would touch"] --> up["one row up"]
```

**Caption:** Two hooks that would touch, counting their brackets, go on different rows.

**Formal spec**

[`compact-rules.ts:233-244`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L233-L244)

```typescript
export function hookRows(counts: number[], texts: string[], pitch: number, width: number): number[] {
  //@ type k nat
  //@ type r nat
  //@ requires counts.length === texts.length
  //@ ensures \result.length === counts.length
  //@ ensures forall(i: nat, i < counts.length ==> (\result[i] >= 0 <==> (counts[i] > 0 && 2 + pitch * i + 3 + texts[i].length < width)))
  //@ ensures forall(i: nat, i < counts.length ==> \result[i] >= -1 && \result[i] <= i)
  // No two hooks on one row overlap, their brackets included
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < counts.length && \result[a] >= 0 && \result[a] === \result[b] ==> 2 + pitch * a + 3 + texts[a].length < 2 + pitch * b - 1))
  //@ ensures forall(b: nat, forall(r: nat, b < counts.length && r < \result[b] ==> exists(a: nat, a < b && \result[a] === r && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * b - 1)))
```

**Tests**

<details>
<summary>Scenario: two hooks a gap of 2 apart would touch, so the second goes one row up</summary>

```gherkin
@test @proved @spotHooksStack
Scenario: two hooks a gap of 2 apart would touch, so the second goes one row up
  Given counts 1 and 1, gap 2, 20 columns
  When  hookRows places the hooks
  Then  it returns rows 0 and 1
```

</details>

<details>
<summary>Scenario: touching hooks never share a row</summary>

```gherkin
@test @refuted @refuteHooksStack
Scenario: touching hooks never share a row
  Given counts 1 and 1, gap 2
  When  a test claims it returns rows 0 and 0
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Each hook stands on the lowest row it overlaps no hook on</summary>

```mermaid
flowchart LR
  r0["row 0 taken"] --> r1["row 1: the lowest free"]
```

**Caption:** Hooks stack only as high as they must.

**Formal spec**

[`compact-rules.ts:233-244`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L233-L244)

```typescript
export function hookRows(counts: number[], texts: string[], pitch: number, width: number): number[] {
  //@ type k nat
  //@ type r nat
  //@ requires counts.length === texts.length
  //@ ensures \result.length === counts.length
  //@ ensures forall(i: nat, i < counts.length ==> (\result[i] >= 0 <==> (counts[i] > 0 && 2 + pitch * i + 3 + texts[i].length < width)))
  //@ ensures forall(i: nat, i < counts.length ==> \result[i] >= -1 && \result[i] <= i)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < counts.length && \result[a] >= 0 && \result[a] === \result[b] ==> 2 + pitch * a + 3 + texts[a].length < 2 + pitch * b - 1))
  // Each hook stands on the lowest row it overlaps no hook on
  //@ ensures forall(b: nat, forall(r: nat, b < counts.length && r < \result[b] ==> exists(a: nat, a < b && \result[a] === r && 2 + pitch * a + 3 + texts[a].length >= 2 + pitch * b - 1)))
```

**Tests**

<details>
<summary>Scenario: the second of two touching hooks takes row 1, the lowest free</summary>

```gherkin
@test @proved @spotHooksStack
Scenario: the second of two touching hooks takes row 1, the lowest free
  Given counts 1 and 1, gap 2, 20 columns
  When  hookRows places the hooks
  Then  the second is on row 1
```

</details>

</details>

<details>
<summary>Every hook stands on one of the hook rows</summary>

```mermaid
flowchart LR
  h["hook rows 0..N-1"] --> l["the line under them"]
```

**Caption:** The count is one more than the highest hook row, or 0 with no hook.

**Formal spec**

[`compact-rules.ts:280-285`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L280-L285)

```typescript
export function hookRowCount(rows: number[]): number {
  //@ type k nat
  //@ ensures \result >= 0
  // Every hook stands on one of the hook rows
  //@ ensures forall(i: nat, i < rows.length ==> rows[i] < \result)
  //@ ensures \result === 0 || exists(i: nat, i < rows.length && rows[i] === \result - 1)
```

**Tests**

<details>
<summary>Scenario: state A at 40 columns: gap 4, the run at the reviewers in Plan, one hook row, Ship's name shows</summary>

```gherkin
@test @proved @spotStateALayout
Scenario: state A at 40 columns: gap 4, the run at the reviewers in Plan, one hook row, Ship's name shows
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  the compact rules lay it out
  Then  the gap is 4, the run station is 2 in stage 0, there is 1 hook row, and Ship shows
```

</details>

<details>
<summary>Scenario: state A is never laid out otherwise</summary>

```gherkin
@test @refuted @refuteStateALayout
Scenario: state A is never laid out otherwise
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims the check returns false
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>A count from 0 to 99 reads as its decimal digits</summary>

```mermaid
flowchart LR
  n["42"] --> t["tens 4"] --> s["42"]
```

**Caption:** The hook ↩×N shows this text. A count above 99 sends the panel to the checklist.

**Formal spec**

[`compact.ts:45-48`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L45-L48)

```typescript
export function digitsOf(n: number): string {
  // A count from 0 to 99 reads as its decimal digits
  //@ ensures n >= 0 && n <= 9 ==> \result === digitChar(n)
  //@ ensures n >= 10 && n <= 99 ==> \result === digitChar(tensOf(n)) + digitChar(n - 10 * tensOf(n))
```

[`compact.ts:37-39`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L37-L39)

```typescript
export function tensOf(n: number): number {
  // Note: the tens digit.
  //@ ensures n >= 0 && n <= 99 ==> 10 * \result <= n && n < 10 * \result + 10
```

**Tests**

<details>
<summary>Scenario: a count reads as its decimal digits</summary>

```gherkin
@test @proved @spotDigits
Scenario: a count reads as its decimal digits
  Given 42
  When  digitsOf writes it
  Then  it returns "42"
```

</details>

<details>
<summary>Scenario: digits are never reversed</summary>

```gherkin
@test @refuted @refuteDigits
Scenario: digits are never reversed
  Given 42
  When  a test claims it returns "24"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the tens digit of 57 is 5</summary>

```gherkin
@test @proved @spotTens
Scenario: the tens digit of 57 is 5
  Given 57
  When  tensOf gives its tens digit
  Then  it is "5"
```

</details>

<details>
<summary>Scenario: the tens digit is never counted up</summary>

```gherkin
@test @refuted @refuteTens
Scenario: the tens digit is never counted up
  Given 57
  When  a test claims it is "6"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The label fits from its station's column to the edge</summary>

```mermaid
flowchart LR
  c["station column"] --> e["edge"]
```

**Caption:** The name and the words together never pass the room to the edge.

**Formal spec**

[`compact.ts:114-125`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L114-L125)

```typescript
export function labelFor(name: string, words: string[], room: number, ascii: boolean): LabelText {
  //@ requires room >= 1
  // Note: plain text, so a column, a character and a code unit are one thing, and at most four words.
  //@ requires forall(i: nat, i < name.length ==> plainChar(name.slice(i, i + 1)))
  //@ requires words.length <= 4 && forall(j: nat, j < words.length ==> forall(i: nat, i < words[j].length ==> plainChar(words[j].slice(i, i + 1))))
  // The label fits from its station's column to the edge
  //@ ensures \result.head.length + \result.tail.length <= room
  //@ ensures name.length <= room ==> \result.head === name
  //@ ensures name.length > room ==> \result.tail === "" && \result.head === name.slice(0, room - 1) + cutMark(ascii)
  //@ ensures name.length <= room ==> exists(m: nat, m <= words.length && \result.tail === wordsIn(words.slice(0, m)) && (m === words.length || name.length + wordsIn(words.slice(0, m + 1)).length > room))
```

**Tests**

<details>
<summary>Scenario: a name longer than its room is cut to it, ending in an ellipsis</summary>

```gherkin
@test @proved @spotLabelCut
Scenario: a name longer than its room is cut to it, ending in an ellipsis
  Given security, with the word stopped, in 6 columns
  When  labelFor writes the label
  Then  its head is "secur…"
```

</details>

<details>
<summary>Scenario: a cut label never passes its room</summary>

```gherkin
@test @refuted @refuteLabelCut
Scenario: a cut label never passes its room
  Given security in 6 columns
  When  a test claims the head is "securi…"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The label starts with the station's whole short name when it fits, and words follow only then</summary>

```mermaid
flowchart LR
  f{"the name fits?"} -- yes --> w["name, then words"]
  f -- no --> c["name cut, ending in … or ., no words"]
```

**Caption:** A cut name ends in an ellipsis, or a dot in ASCII, and no words follow it.

**Formal spec**

[`compact.ts:114-125`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L114-L125)

```typescript
export function labelFor(name: string, words: string[], room: number, ascii: boolean): LabelText {
  //@ requires room >= 1
  // Note: plain text, so a column, a character and a code unit are one thing, and at most four words.
  //@ requires forall(i: nat, i < name.length ==> plainChar(name.slice(i, i + 1)))
  //@ requires words.length <= 4 && forall(j: nat, j < words.length ==> forall(i: nat, i < words[j].length ==> plainChar(words[j].slice(i, i + 1))))
  //@ ensures \result.head.length + \result.tail.length <= room
  // The label starts with the station's whole short name when it fits, and words follow only then
  //@ ensures name.length <= room ==> \result.head === name
  //@ ensures name.length > room ==> \result.tail === "" && \result.head === name.slice(0, room - 1) + cutMark(ascii)
  //@ ensures name.length <= room ==> exists(m: nat, m <= words.length && \result.tail === wordsIn(words.slice(0, m)) && (m === words.length || name.length + wordsIn(words.slice(0, m + 1)).length > room))
```

[`compact.ts:70-73`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L70-L73)

```typescript
export function cutMark(ascii: boolean): string {
  // Note: one column in both styles.
  //@ ensures \result === (ascii ? "." : "…")
  //@ ensures \result.length === 1
```

**Tests**

<details>
<summary>Scenario: in ASCII a cut name ends in a dot</summary>

```gherkin
@test @proved @spotCutMarkAscii
Scenario: in ASCII a cut name ends in a dot
  Given ASCII
  When  cutMark gives the cut's end
  Then  it returns "."
```

</details>

<details>
<summary>Scenario: ASCII never keeps the ellipsis</summary>

```gherkin
@test @refuted @refuteCutMarkAscii
Scenario: ASCII never keeps the ellipsis
  Given ASCII
  When  a test claims it returns "…"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The words after the name are the checklist's first words for the station, as many as fit, in parentheses</summary>

```mermaid
flowchart LR
  n["reviewers"] --> w[" (now, try 2 of 5)"]
```

**Caption:** Words drop from the end until the label fits.

**Formal spec**

[`compact.ts:114-125`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L114-L125)

```typescript
export function labelFor(name: string, words: string[], room: number, ascii: boolean): LabelText {
  //@ requires room >= 1
  // Note: plain text, so a column, a character and a code unit are one thing, and at most four words.
  //@ requires forall(i: nat, i < name.length ==> plainChar(name.slice(i, i + 1)))
  //@ requires words.length <= 4 && forall(j: nat, j < words.length ==> forall(i: nat, i < words[j].length ==> plainChar(words[j].slice(i, i + 1))))
  //@ ensures \result.head.length + \result.tail.length <= room
  //@ ensures name.length <= room ==> \result.head === name
  //@ ensures name.length > room ==> \result.tail === "" && \result.head === name.slice(0, room - 1) + cutMark(ascii)
  // The words after the name are the checklist's first words for the station, as many as fit, in parentheses
  //@ ensures name.length <= room ==> exists(m: nat, m <= words.length && \result.tail === wordsIn(words.slice(0, m)) && (m === words.length || name.length + wordsIn(words.slice(0, m + 1)).length > room))
```

[`compact.ts:91-93`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L91-L93)

```typescript
export function wordsIn(words: string[]): string {
  // Note: a space, then the words joined in parentheses.
  //@ ensures \result === (words.length === 0 ? "" : " (" + joinAll(words) + ")")
```

[`compact.ts:79-84`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L79-L84)

```typescript
export function joinAll(words: string[]): string {
  // Note: no words join to nothing, one word is itself, and more are the words before the last, a comma and the last.
  //@ ensures words.length === 0 ==> \result === ""
  //@ ensures words.length === 1 ==> \result === words[0]
  //@ ensures words.length >= 2 ==> \result === joinAll(words.slice(0, words.length - 1)) + ", " + words[words.length - 1]
  //@ decreases words.length
```

[`compact.ts:54-56`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L54-L56)

```typescript
export function plainChar(c: string): boolean {
  // Note: the characters of the line's words, each one column and one code unit, so JavaScript and Lean count them alike.
  //@ ensures \result <==> ((c >= " " && c <= "~") || c === "×")
```

**Tests**

<details>
<summary>Scenario: with room for all of them, the label keeps every word</summary>

```gherkin
@test @proved @spotLabelKeepsWords
Scenario: with room for all of them, the label keeps every word
  Given reviewers with now and try 2 of 5, in 30 columns
  When  labelFor writes the label
  Then  its tail is " (now, try 2 of 5)"
```

</details>

<details>
<summary>Scenario: words are never dropped with room for them</summary>

```gherkin
@test @refuted @refuteLabelKeepsWords
Scenario: words are never dropped with room for them
  Given the same, in 30 columns
  When  a test claims the tail is " (now)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: without room for all of them, the label drops words from the end</summary>

```gherkin
@test @proved @spotLabelDropsWords
Scenario: without room for all of them, the label drops words from the end
  Given reviewers with now and try 2 of 5, in 18 columns
  When  labelFor writes the label
  Then  its tail is " (now)"
```

</details>

<details>
<summary>Scenario: words never pass the room</summary>

```gherkin
@test @refuted @refuteLabelDropsWords
Scenario: words never pass the room
  Given the same, in 18 columns
  When  a test claims the tail is " (now, try 2 of 5)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the checklist's words join with a comma and a space</summary>

```gherkin
@test @proved @spotJoinWords
Scenario: the checklist's words join with a comma and a space
  Given now and try 2 of 5
  When  joinAll joins them
  Then  it returns "now, try 2 of 5"
```

</details>

<details>
<summary>Scenario: words never join without a comma</summary>

```gherkin
@test @refuted @refuteJoinWords
Scenario: words never join without a comma
  Given now and try 2 of 5
  When  a test claims it returns "now try 2 of 5"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the words follow a name after a space, in parentheses</summary>

```gherkin
@test @proved @spotWordsInParentheses
Scenario: the words follow a name after a space, in parentheses
  Given the word now
  When  wordsIn writes it
  Then  it returns " (now)"
```

</details>

<details>
<summary>Scenario: the words never lack their space</summary>

```gherkin
@test @refuted @refuteWordsInParentheses
Scenario: the words never lack their space
  Given the word now
  When  a test claims it returns "(now)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: printable ASCII and × are plain; a wide character is not</summary>

```gherkin
@test @proved @spotPlainText
Scenario: printable ASCII and × are plain; a wide character is not
  Given ×, ~, a space and 界
  When  plainChar reads each
  Then  the first three are plain and 界 isn't
```

</details>

<details>
<summary>Scenario: a wide character is never plain</summary>

```gherkin
@test @refuted @refutePlainText
Scenario: a wide character is never plain
  Given the same characters
  When  a test claims the check returns false
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: words that fit the room exactly stay</summary>

```gherkin
@test @proved @spotLabelExactFit
Scenario: words that fit the room exactly stay
  Given intent with the word now, in 12 columns
  When  labelFor writes the label
  Then  its tail is " (now)"
```

</details>

<details>
<summary>Scenario: an exact fit is never dropped</summary>

```gherkin
@test @refuted @refuteLabelExactFit
Scenario: an exact fit is never dropped
  Given the same label in 12 columns
  When  a test claims the tail is ""
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The line holds the eight stations once each, in milestone order, at column 2 + pitch × i</summary>

```mermaid
flowchart LR
  a["✓"] === b["✓"] === c["●"] -.- d["○"] -.- e["○"] -.- f["○"] -.- g["○"] -.- h["○"]
```

**Caption:** State A's line: done in green, now in orange, to do dimmed. Solid gaps lead into stations reached, dotted ones into stations to do.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  // The line holds the eight stations once each, in milestone order, at column 2 + pitch × i
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: a milestone done is a check mark</summary>

```gherkin
@test @proved @spotDoneMark
Scenario: a milestone done is a check mark
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it in Unicode with colour
  Then  intent's mark is "✓"
```

</details>

<details>
<summary>Scenario: done is never drawn as now</summary>

```gherkin
@test @refuted @refuteDoneMark
Scenario: done is never drawn as now
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims intent's mark is "●"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: in ASCII the milestone under way is a star</summary>

```gherkin
@test @proved @spotNowMarkAscii
Scenario: in ASCII the milestone under way is a star
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it in ASCII
  Then  the reviewers' mark is "*"
```

</details>

<details>
<summary>Scenario: ASCII never keeps the Unicode marks</summary>

```gherkin
@test @refuted @refuteNowMarkAscii
Scenario: ASCII never keeps the Unicode marks
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims the reviewers' mark is "●"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a milestone to do is an open circle</summary>

```gherkin
@test @proved @spotToDoMark
Scenario: a milestone to do is an open circle
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the plan's mark is "○"
```

</details>

<details>
<summary>Scenario: to do is never drawn as done</summary>

```gherkin
@test @refuted @refuteToDoMark
Scenario: to do is never drawn as done
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims the plan's mark is "✓"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a stopped milestone is a cross</summary>

```gherkin
@test @proved @spotStoppedMark
Scenario: a stopped milestone is a cross
  Given a run stopped at security testing, every milestone before it done, at 40 columns
  When  compactDrawing draws it
  Then  security testing's mark is "✗"
```

</details>

<details>
<summary>Scenario: stopped is never drawn as now</summary>

```gherkin
@test @refuted @refuteStoppedMark
Scenario: stopped is never drawn as now
  Given a run stopped at security testing, every milestone before it done, at 40 columns
  When  a test claims the mark is "●"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the line into a milestone reached is solid</summary>

```gherkin
@test @proved @spotSolidGap
Scenario: the line into a milestone reached is solid
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the gap into the contracts is "━"
```

</details>

<details>
<summary>Scenario: a gap into a station reached is never dotted</summary>

```gherkin
@test @refuted @refuteSolidGap
Scenario: a gap into a station reached is never dotted
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims it is "┄"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the line into a milestone to do is dotted</summary>

```gherkin
@test @proved @spotDottedGap
Scenario: the line into a milestone to do is dotted
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the gap into the plan is "┄"
```

</details>

<details>
<summary>Scenario: a gap ahead is never solid</summary>

```gherkin
@test @refuted @refuteDottedGap
Scenario: a gap ahead is never solid
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims it is "━"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: at a gap of 4 the gap's middle is one column of the line</summary>

```gherkin
@test @proved @spotGapMiddle
Scenario: at a gap of 4 the gap's middle is one column of the line
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the middle of the first gap is "━"
```

</details>

<details>
<summary>Scenario: a gap's middle is never too long</summary>

```gherkin
@test @refuted @refuteGapMiddle
Scenario: a gap's middle is never too long
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims it is "━━"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: reading past an array's end gives to do, 0, nothing, false, -1 and an empty piece</summary>

```gherkin
@test @proved @spotReadPastEnd
Scenario: reading past an array's end gives to do, 0, nothing, false, -1 and an empty piece
  Given one-element lists and an empty list of pieces
  When  the drawing's readers read past their ends
  Then  they return to do, 0, "", false, -1, an empty piece, and the third station's single word
```

</details>

<details>
<summary>Scenario: reading past the end never repeats the last</summary>

```gherkin
@test @refuted @refuteReadPastEnd
Scenario: reading past the end never repeats the last
  Given the same lists
  When  a test claims the check returns false
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: each state's compact line fits every width from 1 to 120, in both styles, with and without colour, for every selection</summary>

```gherkin
@unit @passed
Scenario: each state's compact line fits every width from 1 to 120, in both styles, with and without colour, for every selection
  Given the fixture states
  When  compactRows draws each
  Then  no row is wider than its width
```

</details>

Still open: the adapter writes the pieces into rows with no contract of its own: it throws on an overlap, the panel then shows the checklist, and tests check the drawn rows. Should row assembly get a contract that every visible piece stands once in its exact cells and tone, and every other cell is blank? Until someone answers, the plan assumes the tests stand in for one

</details>

<details>
<summary>No row is wider than the width</summary>

```mermaid
flowchart LR
  p["each piece"] --> e["column + length within the width"]
```

**Caption:** Every piece ends inside the width; from 22 columns no text is cut.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  // No row is wider than the width
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: at 20 columns a run stopped at security cuts its name at the edge</summary>

```gherkin
@test @proved @spotLabelCutAtEdge
Scenario: at 20 columns a run stopped at security cuts its name at the edge
  Given a run stopped at security testing, every milestone before it done, at 20 columns
  When  compactDrawing draws it
  Then  the label's head is "secur…"
```

</details>

<details>
<summary>Scenario: the label never passes the edge</summary>

```gherkin
@test @refuted @refuteLabelCutAtEdge
Scenario: the label never passes the edge
  Given a run stopped at security testing, every milestone before it done, at 20 columns
  When  a test claims the head is "security"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Nothing is drawn over another part</summary>

```mermaid
flowchart TB
  h["hook rows"] --> l["line"] --> b["label"] --> s["stage names"]
```

**Caption:** Hooks take the top rows, then the line, the label and the stage names, one row each; no two pieces of a row overlap.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  // Nothing is drawn over another part
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: at 20 columns two touching hooks stack, the contracts' on the top row</summary>

```gherkin
@test @proved @spotHooksStack
Scenario: at 20 columns two touching hooks stack, the contracts' on the top row
  Given state A with intent and the contracts each redone once, at 20 columns
  When  compactDrawing draws it
  Then  the contracts' hook is on row 0
```

</details>

<details>
<summary>Scenario: touching hooks never share a row</summary>

```gherkin
@test @refuted @refuteHooksStack
Scenario: touching hooks never share a row
  Given the same state at 20 columns
  When  a test claims the contracts' hook is on row 1
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: at 20 columns Ship's name would touch Prove's, so a run in Plan leaves it out</summary>

```gherkin
@test @proved @spotShipLeftOut
Scenario: at 20 columns Ship's name would touch Prove's, so a run in Plan leaves it out
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 20 columns
  When  compactDrawing draws it
  Then  Ship's piece is ""
```

</details>

<details>
<summary>Scenario: Ship's name never touches Prove's</summary>

```gherkin
@test @refuted @refuteShipLeftOut
Scenario: Ship's name never touches Prove's
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 20 columns
  When  a test claims Ship's piece is "Ship"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: no two of the core's pieces on one row overlap, whatever the width, style, colour or selection</summary>

```gherkin
@unit @passed
Scenario: no two of the core's pieces on one row overlap, whatever the width, style, colour or selection
  Given the fixture states
  When  compactDrawing draws each
  Then  no two pieces of a row share a column
```

</details>

</details>

<details>
<summary>A hook stands above station k exactly when a move went back to it and it fits, and it reads ↩× and the count</summary>

```mermaid
flowchart TB
  h["↩×1"] --> c["● contracts at column 6"]
```

**Caption:** The hook stands at its station's column and reads ↩× and the count.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  // A hook stands above station k exactly when a move went back to it and it fits, and it reads ↩× and the count
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: the contracts, moved back to once, have the hook ↩×1</summary>

```gherkin
@test @proved @spotHookText
Scenario: the contracts, moved back to once, have the hook ↩×1
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the contracts' hook is "↩×1"
```

</details>

<details>
<summary>Scenario: a hook never counts twice</summary>

```gherkin
@test @refuted @refuteHookText
Scenario: a hook never counts twice
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims it is "↩×2"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the contracts' hook stands at their column, 6</summary>

```gherkin
@test @proved @spotHookColumn
Scenario: the contracts' hook stands at their column, 6
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the hook's column is 6
```

</details>

<details>
<summary>Scenario: a hook never stands a column right</summary>

```gherkin
@test @refuted @refuteHookColumn
Scenario: a hook never stands a column right
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims its column is 7
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: no move went back to intent, so it has no hook</summary>

```gherkin
@test @proved @spotNoHookIntent
Scenario: no move went back to intent, so it has no hook
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  intent's hook is ""
```

</details>

<details>
<summary>Scenario: intent never gets a hook</summary>

```gherkin
@test @refuted @refuteNoHookIntent
Scenario: intent never gets a hook
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims its hook is "↩×0"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: at 20 columns a count of 99 at security keeps its hook, whole</summary>

```gherkin
@test @proved @spotHook99
Scenario: at 20 columns a count of 99 at security keeps its hook, whole
  Given state A with security testing redone 99 times, at 20 columns
  When  compactDrawing draws it
  Then  security testing's hook is "↩×99"
```

</details>

<details>
<summary>Scenario: a big count is never dropped</summary>

```gherkin
@test @refuted @refuteHook99
Scenario: a big count is never dropped
  Given the same state
  When  a test claims the hook is ""
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Exactly one station is labelled: the run's station, from its column, with its whole short name when that fits</summary>

```mermaid
flowchart TB
  m["● reviewers' mark"] --> l["reviewers (now, try 2 of 5)"]
```

**Caption:** The label stands under the run's station, in the strong tone while it is now. The stage the run is in is strong too.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  // Exactly one station is labelled: the run's station, from its column, with its whole short name when that fits
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: a finished run is labelled at ship</summary>

```gherkin
@test @proved @spotFinishedLabel
Scenario: a finished run is labelled at ship
  Given a finished run, every milestone done, at 40 columns
  When  compactDrawing draws it
  Then  the label's head is "ship"
```

</details>

<details>
<summary>Scenario: a finished run is never labelled at security</summary>

```gherkin
@test @refuted @refuteFinishedLabel
Scenario: a finished run is never labelled at security
  Given a finished run, every milestone done, at 40 columns
  When  a test claims the head is "security"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: at 40 columns the label keeps the reviewers' words</summary>

```gherkin
@test @proved @spotLabelWords
Scenario: at 40 columns the label keeps the reviewers' words
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the label's tail is " (now, try 2 of 5)"
```

</details>

<details>
<summary>Scenario: the label's words are never dropped with room</summary>

```gherkin
@test @refuted @refuteLabelWords
Scenario: the label's words are never dropped with room
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims the tail is " (now)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: at 24 columns the label keeps only the words that fit</summary>

```gherkin
@test @proved @spotLabelWordsDropped
Scenario: at 24 columns the label keeps only the words that fit
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 24 columns
  When  compactDrawing draws it
  Then  the tail is " (now)"
```

</details>

<details>
<summary>Scenario: the label's words never pass the edge</summary>

```gherkin
@test @refuted @refuteLabelWordsDropped
Scenario: the label's words never pass the edge
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 24 columns
  When  a test claims the tail is " (now, try 2 of 5)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the label of a milestone under way is in the strong tone</summary>

```gherkin
@test @proved @spotLabelTone
Scenario: the label of a milestone under way is in the strong tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  the label's head is in the tone "strong"
```

</details>

<details>
<summary>Scenario: a label under way is never plain</summary>

```gherkin
@test @refuted @refuteLabelTone
Scenario: a label under way is never plain
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims its tone is "plain"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the stage the run is under way in is in the strong tone</summary>

```gherkin
@test @proved @spotStrongStage
Scenario: the stage the run is under way in is in the strong tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it
  Then  Plan's piece is in the tone "strong"
```

</details>

<details>
<summary>Scenario: the run's stage is never muted</summary>

```gherkin
@test @refuted @refuteStrongStage
Scenario: the run's stage is never muted
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims its tone is "muted"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a finished run's stage, Ship, is the bold one</summary>

```gherkin
@test @proved @spotFinishedStage
Scenario: a finished run's stage, Ship, is the bold one
  Given a finished run, every milestone done, at 40 columns
  When  compactDrawing draws it
  Then  Ship's piece is in the tone "strong"
```

</details>

<details>
<summary>Scenario: a finished run's stage is never muted</summary>

```gherkin
@test @refuted @refuteFinishedStage
Scenario: a finished run's stage is never muted
  Given a finished run, every milestone done, at 40 columns
  When  a test claims its tone is "muted"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the label names the run's station with its redos and repairs, in the checklist's words</summary>

```gherkin
@unit @passed
Scenario: the label names the run's station with its redos and repairs, in the checklist's words
  Given a run with redos and repairs
  When  compactRows draws it
  Then  the label's words are the checklist's
```

</details>

<details>
<summary>Scenario: a station's words start with its status in the checklist's words</summary>

```gherkin
@test @proved @spotStatusWord
Scenario: a station's words start with its status in the checklist's words
  Given the status to do
  When  statusWord names it
  Then  it returns "to do"
```

</details>

<details>
<summary>Scenario: a status word is never hyphenated</summary>

```gherkin
@test @refuted @refuteStatusWord
Scenario: a status word is never hyphenated
  Given the status to do
  When  a test claims it returns "to-do"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a run under way at intent names it with its own status's words</summary>

```gherkin
@test @proved @spotRunAtIntent
Scenario: a run under way at intent names it with its own status's words
  Given intent now with the word now, the rest to do, at 40 columns
  When  compactDrawing draws it
  Then  the label's tail is " (now)"
```

</details>

<details>
<summary>Scenario: a run under way is never labelled stopped</summary>

```gherkin
@test @refuted @refuteRunAtIntent
Scenario: a run under way is never labelled stopped
  Given the same run
  When  a test claims the tail is " (stopped)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a station's words never come from another status</summary>

```gherkin
@test @refuted @refuteWordsOfAnotherStatus
Scenario: a station's words never come from another status
  Given intent now but given the word stopped, which compactDrawing's requirement rules out
  When  a test claims the tail is " (stopped)"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: review round 2's three checks: an ASCII hook selection keeps its brackets, intent keeps its own, and words that fit exactly stay</summary>

```gherkin
@unit @passed
Scenario: review round 2's three checks: an ASCII hook selection keeps its brackets, intent keeps its own, and words that fit exactly stay
  Given the real panel without colour at 40×24 and 24×24
  When  the move back to the contracts, then intent, is selected
  Then  the line shows [<-x1] in ASCII, and [x]x=* or [✓]✓━● for intent
  And   the label for intent in 12 columns ends in " (now)"
```

</details>

</details>

<details>
<summary>The selection moves nothing: every slot's column and row are the same whatever is selected, and only its tone and brackets change</summary>

```mermaid
flowchart LR
  n["nothing selected: ● in now"] --> s["reviewers selected: ● in selected"]
```

**Caption:** Selecting an item changes only its tone, and without colour its brackets; nothing moves.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  // The selection moves nothing: every slot's column and row are the same whatever is selected, and only its tone and brackets change
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: with nothing selected the reviewers' mark keeps its own tone</summary>

```gherkin
@test @proved @spotNothingSelected
Scenario: with nothing selected the reviewers' mark keeps its own tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  compactDrawing draws it with nothing selected
  Then  the reviewers' mark is in the tone "now"
```

</details>

<details>
<summary>Scenario: an unselected mark is never in the selected tone</summary>

```gherkin
@test @refuted @refuteNothingSelected
Scenario: an unselected mark is never in the selected tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns
  When  a test claims its tone is "selected"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the selected mark is in the selected tone</summary>

```gherkin
@test @proved @spotSelectedMarkTone
Scenario: the selected mark is in the selected tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the reviewers selected
  When  compactDrawing draws it
  Then  the reviewers' mark is in the tone "selected"
```

</details>

<details>
<summary>Scenario: the selection is never hidden</summary>

```gherkin
@test @refuted @refuteSelectedMarkTone
Scenario: the selection is never hidden
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the reviewers selected
  When  a test claims its tone is "now"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a hook holding the selected move back is in the selected tone</summary>

```gherkin
@test @proved @spotChosenHookTone
Scenario: a hook holding the selected move back is in the selected tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the move back to the contracts selected
  When  compactDrawing draws it
  Then  the contracts' hook is in the tone "selected"
```

</details>

<details>
<summary>Scenario: a chosen hook is never left unmarked</summary>

```gherkin
@test @refuted @refuteChosenHookTone
Scenario: a chosen hook is never left unmarked
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the move back to the contracts selected
  When  a test claims its tone is "done"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: without colour, square brackets go round the selected mark or hook, and nothing else moves</summary>

```gherkin
@unit @passed
Scenario: without colour, square brackets go round the selected mark or hook, and nothing else moves
  Given the fixture states without colour
  When  each item is selected in turn
  Then  every character but the brackets keeps its row and column
```

</details>

</details>

<details>
<summary>Brackets show only without colour</summary>

```mermaid
flowchart LR
  c{"colour?"} -- yes --> t["the selected tone"]
  c -- no --> b["[●] brackets"]
```

**Caption:** Without colour the brackets name the selection, so meaning never rests on colour.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  // Brackets show only without colour
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: without colour the selected mark stands between brackets</summary>

```gherkin
@test @proved @spotSelectedBrackets
Scenario: without colour the selected mark stands between brackets
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the reviewers selected, no colour
  When  compactDrawing draws it
  Then  the slots on either side of the reviewers' mark read "[" and "]"
```

</details>

<details>
<summary>Scenario: a selected mark never lacks its brackets</summary>

```gherkin
@test @refuted @refuteSelectedBrackets
Scenario: a selected mark never lacks its brackets
  Given the same
  When  a test claims they read "━┄"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: without colour the selected hook stands between brackets</summary>

```gherkin
@test @proved @spotChosenHookBrackets
Scenario: without colour the selected hook stands between brackets
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the move back to the contracts selected, no colour
  When  compactDrawing draws it
  Then  the contracts' hook's brackets read "[]"
```

</details>

<details>
<summary>Scenario: a chosen hook never lacks its brackets</summary>

```gherkin
@test @refuted @refuteChosenHookBrackets
Scenario: a chosen hook never lacks its brackets
  Given the same
  When  a test claims they read ""
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a selected '+N earlier' fold whose moves went back to two steps brackets both hooks</summary>

```gherkin
@unit @passed
Scenario: a selected '+N earlier' fold whose moves went back to two steps brackets both hooks
  Given a fold over moves back to two stations, selected, no colour
  When  compactRows draws it
  Then  both hooks stand between brackets
```

</details>

</details>

<details>
<summary>A hook stands above station m exactly when redone[m] is more than 0</summary>

```mermaid
flowchart LR
  r{"redone more than 0?"} -- yes --> h["hook"]
  r -- no --> n["no hook"]
```

**Caption:** With no move back there is no hook row: the drawing is the line, the label and the stage names.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  // A hook stands above station m exactly when redone[m] is more than 0
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: with no move back the drawing is the line, the label and the stage names</summary>

```gherkin
@test @proved @spotNoHooksNoRows
Scenario: with no move back the drawing is the line, the label and the stage names
  Given state A with no move back, at 40 columns
  When  compactDrawing draws it
  Then  it has 3 rows
```

</details>

<details>
<summary>Scenario: there is never an empty hook row</summary>

```gherkin
@test @refuted @refuteNoHooksNoRows
Scenario: there is never an empty hook row
  Given the same state
  When  a test claims it has 4 rows
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: hooks count every move back into a station, and two that would touch stack one row up</summary>

```gherkin
@unit @passed
Scenario: hooks count every move back into a station, and two that would touch stack one row up
  Given a run with moves back
  When  compactRows draws it
  Then  each hook reads its station's count
```

</details>

</details>

<details>
<summary>The selection shows once: a selected station's mark, and then no hook</summary>

```mermaid
flowchart LR
  s["the contracts selected"] --> m["their mark selected"]
  s --> h["their hook done, not selected"]
```

**Caption:** A station's key that a move back shares selects the station alone.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  // The selection shows once: a selected station's mark, and then no hook
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: with a station selected, no hook is in the selected tone</summary>

```gherkin
@test @proved @spotStationSelectedNoHook
Scenario: with a station selected, no hook is in the selected tone
  Given state A: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, the contracts redone once, at 40 columns, the contracts selected
  When  compactDrawing draws it
  Then  the contracts' hook is in the tone "done"
```

</details>

<details>
<summary>Scenario: a hook is never selected with its station</summary>

```gherkin
@test @refuted @refuteStationSelectedNoHook
Scenario: a hook is never selected with its station
  Given the same
  When  a test claims the hook's tone is "selected"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: one item shows the selection: a station's key that a move back shares selects the station alone</summary>

```gherkin
@unit @passed
Scenario: one item shows the selection: a station's key that a move back shares selects the station alone
  Given a station and a move back sharing a key
  When  compactRows draws it with that key selected
  Then  only the station shows selected
```

</details>

<details>
<summary>Scenario: a key a move back shares with a later station selects the move, on the line and in the row below alike</summary>

```gherkin
@unit @passed
Scenario: a key a move back shares with a later station selects the move, on the line and in the row below alike
  Given a move back to the contracts sharing its key with a later station
  When  the panel draws it with that key selected
  Then  the line shows [↩×1] and no [○], and the row below names the move back
```

</details>

</details>

<details>
<summary>From 22 columns no text is cut: the label starts with the station's whole short name</summary>

```mermaid
flowchart LR
  a["20 columns: secur…"] --> b["22 columns: security"]
```

**Caption:** At 22 columns the run's short name always fits whole.

**Formal spec**

[`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

```typescript
export function compactDrawing(statuses: ("done" | "now" | "to-do" | "stopped")[], redone: number[], redoneTexts: string[], words: string[][], selected: number, chosen: boolean[], width: number, ascii: boolean, colour: boolean): CompactDrawing {
  //@ requires statuses.length === 8 && redone.length === 8 && redoneTexts.length === 8 && words.length === 8 && chosen.length === 8
  //@ requires width >= 20
  //@ requires forall(k: nat, k < 8 ==> statuses[k] === "done" || statuses[k] === "now" || statuses[k] === "to-do" || statuses[k] === "stopped")
  // Note: each count is at most 99 and its text is its decimal digits; nothing moves back to ship.
  //@ requires forall(k: nat, k < 8 ==> redone[k] >= 0 && redone[k] <= 99 && redoneTexts[k] === digitsOf(redone[k])) && redone[7] === 0
  // Note: the words are plain text, at most four for each station.
  //@ requires forall(k: nat, k < 8 ==> words[k].length <= 4 && forall(j: nat, j < words[k].length ==> forall(i: nat, i < words[k][j].length ==> plainChar(words[k][j].slice(i, i + 1)))))
  // Note: each station's words start with its status, in the checklist's words.
  //@ requires forall(k: nat, k < 8 ==> words[k].length >= 1 && words[k][0] === statusWord(statuses[k]))
  // Note: one item is selected, a station or the hooks of a move back.
  //@ requires selected >= 0 ==> forall(k: nat, k < 8 ==> !chosen[k])
  // Note: the hooks take the top rows, then the line, the label and the stage names, one row each; every slot keeps its index.
  //@ ensures \result.hookRows >= 0 && \result.rows === \result.hookRows + 3
  //@ ensures \result.line.length === 31 && \result.label.length === 2 && \result.stages.length === 3 && \result.hooks.length === 24
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).col === 2 + pitchFor(width) * k && pieceAt(\result.line, 1 + 4 * k).text === lineMarkOf(statusAt(statuses, k), ascii))
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).col >= 0 && pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= width)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).col >= 0 && pieceAt(\result.label, i).col + pieceAt(\result.label, i).text.length <= width)
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).col >= 0 && pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length <= width)
  //@ ensures forall(i: nat, i < 24 ==> pieceAt(\result.hooks, i).col >= 0 && pieceAt(\result.hooks, i).col + pieceAt(\result.hooks, i).text.length <= width)
  //@ ensures forall(i: nat, i < 31 ==> pieceAt(\result.line, i).row === \result.hookRows)
  //@ ensures forall(i: nat, i < 30 ==> pieceAt(\result.line, i).col + pieceAt(\result.line, i).text.length <= pieceAt(\result.line, i + 1).col)
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).row === \result.hookRows + 1)
  //@ ensures pieceAt(\result.label, 1).col === pieceAt(\result.label, 0).col + pieceAt(\result.label, 0).text.length
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).row === \result.hookRows + 2)
  //@ ensures forall(i: nat, forall(j: nat, i < j && j < 3 && pieceAt(\result.stages, i).text !== "" && pieceAt(\result.stages, j).text !== "" ==> pieceAt(\result.stages, i).col + pieceAt(\result.stages, i).text.length < pieceAt(\result.stages, j).col))
  //@ ensures forall(i: nat, i < 24 && pieceAt(\result.hooks, i).text !== "" ==> pieceAt(\result.hooks, i).row >= 0 && pieceAt(\result.hooks, i).row < \result.hookRows)
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < 8 && pieceAt(\result.hooks, 3 * a + 1).text !== "" && pieceAt(\result.hooks, 3 * b + 1).text !== "" && pieceAt(\result.hooks, 3 * a + 1).row === pieceAt(\result.hooks, 3 * b + 1).row ==> pieceAt(\result.hooks, 3 * a + 2).col + 1 <= pieceAt(\result.hooks, 3 * b).col))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k + 2).row === pieceAt(\result.hooks, 3 * k + 1).row && pieceAt(\result.hooks, 3 * k).col + pieceAt(\result.hooks, 3 * k).text.length <= pieceAt(\result.hooks, 3 * k + 1).col && pieceAt(\result.hooks, 3 * k + 1).col + pieceAt(\result.hooks, 3 * k + 1).text.length <= pieceAt(\result.hooks, 3 * k + 2).col)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> (countAt(redone, k) > 0 && 2 + pitchFor(width) * k + 3 + stringAt(redoneTexts, k).length < width)))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).text === hookGlyph(ascii) + stringAt(redoneTexts, k) && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures pieceAt(\result.label, 0).col === 2 + pitchFor(width) * runStation(statuses)
  //@ ensures milestoneShortName(runStation(statuses)).length <= width - (2 + pitchFor(width) * runStation(statuses)) ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
  //@ ensures pieceAt(\result.line, 0).col === 1 && pieceAt(\result.line, 30).col === 2 + pitchFor(width) * 7 + 1
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).col === 2 + pitchFor(width) * k + 1 && pieceAt(\result.line, 3 + 4 * k).col === 2 + pitchFor(width) * k + 2 && pieceAt(\result.line, 4 + 4 * k).col === (pitchFor(width) >= 3 ? 2 + pitchFor(width) * k + pitchFor(width) - 1 : 2 + pitchFor(width) * k + 2))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).col === 2 + pitchFor(width) * k - 1 && pieceAt(\result.hooks, 3 * k + 1).col === 2 + pitchFor(width) * k)
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.line, 1 + 4 * k).tone === "selected" <==> selected === k))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone !== "selected" && pieceAt(\result.line, 3 + 4 * k).tone !== "selected" && pieceAt(\result.line, 4 + 4 * k).tone !== "selected")
  //@ ensures pieceAt(\result.line, 0).tone !== "selected" && pieceAt(\result.line, 30).tone !== "selected"
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).tone === "selected" <==> flagAt(chosen, k)) && pieceAt(\result.hooks, 3 * k).tone !== "selected" && pieceAt(\result.hooks, 3 * k + 2).tone !== "selected")
  //@ ensures forall(i: nat, i < 2 ==> pieceAt(\result.label, i).tone !== "selected")
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone !== "selected")
  //@ ensures colour ==> pieceAt(\result.line, 0).text === "" && pieceAt(\result.line, 30).text === ""
  //@ ensures colour ==> forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) && pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) >= 3 ? lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii) : ""))
  //@ ensures colour ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === "" && pieceAt(\result.hooks, 3 * k + 2).text === "")
  // Note: what follows pins every slot's text, tone, row and column, from the rules' contracts alone.
  //@ ensures \result.hookRows === hookRowCount(hookRows(redone, redoneTexts, pitchFor(width), width))
  //@ ensures pieceAt(\result.line, 0).text === (!colour && selected === 0 ? "[" : "") && pieceAt(\result.line, 0).tone === "plain"
  //@ ensures pieceAt(\result.line, 30).text === (!colour && selected === 7 ? "]" : "") && pieceAt(\result.line, 30).tone === "plain"
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.line, 1 + 4 * k).tone === (selected === k ? "selected" : statusAt(statuses, k)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).text === (!colour && selected === k ? "]" : !colour && pitchFor(width) < 3 && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).text === (pitchFor(width) >= 3 ? lineRun(statusAt(statuses, k + 1) !== "to-do", ascii).slice(0, pitchFor(width) - 3) : ""))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).text === (pitchFor(width) < 3 ? "" : !colour && selected === k + 1 ? "[" : lineGlyph(statusAt(statuses, k + 1) !== "to-do", ascii)))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 2 + 4 * k).tone === (pieceAt(\result.line, 2 + 4 * k).text === "[" || pieceAt(\result.line, 2 + 4 * k).text === "]" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 3 + 4 * k).tone === (statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 7 ==> pieceAt(\result.line, 4 + 4 * k).tone === (pieceAt(\result.line, 4 + 4 * k).text === "[" ? "plain" : statusAt(statuses, k + 1) !== "to-do" ? "done" : "muted"))
  //@ ensures forall(k: nat, k < 8 && pieceAt(\result.hooks, 3 * k + 1).text !== "" ==> pieceAt(\result.hooks, 3 * k + 1).row === \result.hookRows - 1 - hookRowAt(hookRows(redone, redoneTexts, pitchFor(width), width), k))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 2).col === 2 + pitchFor(width) * k + pieceAt(\result.hooks, 3 * k + 1).text.length)
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "[" : "") && pieceAt(\result.hooks, 3 * k + 2).text === (!colour && flagAt(chosen, k) && pieceAt(\result.hooks, 3 * k + 1).text !== "" ? "]" : ""))
  //@ ensures forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k).tone === "plain" && pieceAt(\result.hooks, 3 * k + 2).tone === "plain" && pieceAt(\result.hooks, 3 * k + 1).tone === (flagAt(chosen, k) ? "selected" : "done"))
  //@ ensures pieceAt(\result.label, 0).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).head
  //@ ensures pieceAt(\result.label, 1).text === labelFor(milestoneShortName(runStation(statuses)), pickWords(words, runStation(statuses)), width - (2 + pitchFor(width) * runStation(statuses)), ascii).tail
  //@ ensures pieceAt(\result.label, 0).tone === (statusAt(statuses, runStation(statuses)) === "now" ? "strong" : statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : "plain")
  //@ ensures pieceAt(\result.label, 1).tone === (statusAt(statuses, runStation(statuses)) === "to-do" ? "muted" : statusAt(statuses, runStation(statuses)))
  //@ ensures pieceAt(\result.stages, 0).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).plan ? "Plan" : "") && pieceAt(\result.stages, 0).col === 2
  //@ ensures pieceAt(\result.stages, 1).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).prove ? "Prove" : "") && pieceAt(\result.stages, 1).col === 2 + pitchFor(width) * 5
  //@ ensures pieceAt(\result.stages, 2).text === (stagesShown(pitchFor(width), width, stageOf(runStation(statuses))).ship ? "Ship" : "") && pieceAt(\result.stages, 2).col === 2 + pitchFor(width) * 7
  //@ ensures forall(i: nat, i < 3 ==> pieceAt(\result.stages, i).tone === (stageOf(runStation(statuses)) === i ? "strong" : "muted"))
  //@ ensures forall(k: nat, k < 8 ==> (pieceAt(\result.hooks, 3 * k + 1).text !== "" <==> countAt(redone, k) > 0))
  //@ ensures selected >= 0 ==> forall(k: nat, k < 8 ==> pieceAt(\result.hooks, 3 * k + 1).tone !== "selected")
  // From 22 columns no text is cut: the label starts with the station's whole short name
  //@ ensures width >= 22 ==> pieceAt(\result.label, 0).text === milestoneShortName(runStation(statuses))
```

**Tests**

<details>
<summary>Scenario: from 22 columns a run stopped at security names it whole</summary>

```gherkin
@test @proved @spotWholeNameAt22
Scenario: from 22 columns a run stopped at security names it whole
  Given a run stopped at security testing, every milestone before it done, at 22 columns
  When  compactDrawing draws it
  Then  the label's head is "security"
```

</details>

<details>
<summary>Scenario: the name is never cut at 22</summary>

```gherkin
@test @refuted @refuteWholeNameAt22
Scenario: the name is never cut at 22
  Given a run stopped at security testing, every milestone before it done, at 22 columns
  When  a test claims the head is "secur…"
  Then  LemmaScript refuses that claim
```

</details>

</details>

# Glossary

[Glossary](../compact-glossary.md)
