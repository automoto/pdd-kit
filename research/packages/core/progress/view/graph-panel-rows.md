# `graphPanelRows`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) · [Invariants](../../../../../plans/packages/core/progress/view/graph-panel-rows.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts)

## Evidence

The former compact-layout plan summarized:

- **What it does:** Draws the plan as one line of marks for a small terminal, with hooks for the moves back, the run's label and the stage names, and chooses between the person's drawing, the compact line and the checklist by the room the panel has. LemmaScript checked each rule and the drawing's pieces for every input; the adapter that reads the items and writes the rows is tested. Both reviewers' rounds are closed.
- **Entrypoints:**
  - `/pdd-graph`, `watch --view graph` → `panelDrawing`: Chooses what the graph view shows for the room the panel has: the person's drawing, the compact line or the checklist.
  - `/pdd-graph`, `show --format graph`, `watch` → `pitchFor`: Gives the gap between the compact line's marks for a width: the widest from 12 down to 3 at which every name fits from its station, else 2.
  - `/pdd-graph`, `show --format graph`, `watch` → `lineFits`: Says whether the compact line fits a width: from 20 columns.
  - `/pdd-graph`, `show --format graph`, `watch` → `lineMarkOf`: Gives a status's one-column mark on the compact line, in Unicode or in ASCII.
  - `/pdd-graph`, `show --format graph`, `watch` → `runStation`: Gives the station the run is at: the one now or stopped, else the last one done, else the first.
  - `/pdd-graph`, `show --format graph`, `watch` → `stagesShown`: Says which stage names show under the compact line: Plan, Prove and Ship, each only where it fits and touches no other.
  - `/pdd-graph`, `show --format graph`, `watch` → `hookRows`: Gives the row each hook stands on above the compact line, or -1 for a station with no hook.
  - `/pdd-graph`, `show --format graph`, `watch` → `hookRowCount`: Gives how many hook rows the compact line needs.
  - `/pdd-graph`, `show --format graph`, `watch` → `digitsOf`: Writes a move-back count from 0 to 99 as its decimal digits.
  - `/pdd-graph`, `show --format graph`, `watch` → `labelFor`: Writes the run's label under the compact line: its station's short name, then the checklist's words that fit, in parentheses.
  - `/pdd-graph`, `show --format graph`, `watch` → `compactDrawing`: Draws the compact line's pieces, each with its text, tone, row and column: the hooks, the line of eight marks, the label and the stage names.

## Proof strategy

The trust gate on compact-rules.ts, compact.ts, their tests and marks.ts ended `justified`, with 155 proven and 52 refuted, after the second review round. `lemmascript report` printed no UNFAITHFUL line.

The adapter compact-drawing.ts and its row assembly are tested, not proven; view.ts measures the switch rule's inputs, and tests check them.

## Helper contracts

The whole contract of each helper that states an invariant is in the plan's formal spec, and its invariants are folds there. A helper that states none has its contract below.

### Helper contracts from the former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan

- [`panelDrawing`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L305-L307): Chooses what the graph view shows for the room the panel has: the person's drawing, the compact line or the checklist. Reached from `/pdd-graph`, `watch --view graph`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 1.)
- [`pitchFor`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L55-L60): Gives the gap between the compact line's marks for a width: the widest from 12 down to 3 at which every name fits from its station, else 2. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 2.)
- [`lineFits`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L72-L74): Says whether the compact line fits a width: from 20 columns. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 3.)
- [`lineMarkOf`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L80-L87): Gives a status's one-column mark on the compact line, in Unicode or in ASCII. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 4.)
- [`runStation`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L121-L128): Gives the station the run is at: the one now or stopped, else the last one done, else the first. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 5.)
- [`stagesShown`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L167-L184): Says which stage names show under the compact line: Plan, Prove and Ship, each only where it fits and touches no other. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 6.)
- [`hookRows`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L233-L244): Gives the row each hook stands on above the compact line, or -1 for a station with no hook. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 7.)
- [`hookRowCount`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-rules.ts#L280-L285): Gives how many hook rows the compact line needs. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 8.)
- [`digitsOf`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L45-L48): Writes a move-back count from 0 to 99 as its decimal digits. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 9.)
- [`labelFor`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L114-L125): Writes the run's label under the compact line: its station's short name, then the checklist's words that fit, in parentheses. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 10.)
- [`compactDrawing`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357): Draws the compact line's pieces, each with its text, tone, row and column: the hooks, the line of eight marks, the label and the stage names. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`graphPanelRows`](../../../../../plans/packages/core/progress/view/graph-panel-rows.md) plan, entrypoint 11.)

## Review history

### Compact line

#### Review so far (closed)

- **Gate:** `trust account: justified` on compact-rules.ts, compact.ts, their tests and marks.ts, with 155 proven and 52 refuted after the second round's fixes (136 and 41 before the first round's). `lemmascript report` prints no UNFAITHFUL line.
- **First review:** the switch rule checked cuts in Unicode only; a selected decision and a long word were clipped at 24 columns; a fractional height lost the drawing; several adapter mutants passed the tests. Fixes: the rule measures in the drawn style, the core's count bound, the label and tone clauses pinned on every slot, and new tests.
- **Second review:** one reviewer approved. The other's five findings are fixed at their cause, with no clause weakened:
  - a selected item is named in full however long its words: a word wider than the line breaks across lines;
  - a width or height that isn't a whole number draws the requested drawing;
  - each station's words start with `statusWord` of its status, a new requirement of `compactDrawing`, with proof tests and a refuted test for words of another status;
  - `labelFor`'s whole precondition is proven at its call; a mutant allowing five words fails the proof;
  - three checks through the real panel (an ASCII hook selection keeps its brackets, intent keeps its own, an exact fit stays) kill the two adapter mutants and the `tailFor` mutant.
- **Replay:** the status-panel model's header now names `view.ts:478-609`; TLC explored 1,871 states with no violation, and the replay agrees on 124 traces.
