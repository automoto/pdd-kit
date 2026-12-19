# `mermaidGraph`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) · [Invariants](../../../../../plans/packages/core/progress/graph/mermaid-graph.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/graph.ts)

## Evidence

The former graph-renderers plan summarized:

- **What it does:** Draws the focused plan as a Mermaid flow chart for show --format mermaid, and gives every view its status marks, short names and labels. LemmaScript checked each function for every input; the adapter that reads the record is tested.
- **Entrypoints:**
  - `show --format mermaid` → `mermaidChart`: Draws the focused plan as the lines of a left-to-right Mermaid flow chart: a node per station, an arrow per step, the way out of security testing, and an arrow per move back.
  - `show --format mermaid` → `stationNode`: Writes a station as a Mermaid node: a diamond for a decision, a rounded box for every other milestone, with its status's class.
  - `show --format mermaid` → `stepLine`: Writes the arrow from a station to the next, with the answer a decision gives.
  - `show --format mermaid` → `moveLine`: Writes a move back as a thick arrow, labelled with its answer and its time.
  - `show --format mermaid` → `mermaidLabel`: Cleans a text for a quoted Mermaid label: no character that could close the node, and its spaces closed up.
  - `/pdd-status`, `/pdd-graph`, `show`, `watch` → `statusMarkOf`: Gives the mark the checklist and every drawing show for a status, in Unicode or in ASCII.
  - `/pdd-graph`, `show`, `watch` → `milestoneShortName`: Gives the short name a drawing's station and a checklist move-back row use for a milestone.
  - `/pdd-status`, `/pdd-graph`, `show`, `watch` → `milestoneLabel`: Gives the label the checklist's row shows for a milestone.

Its marks section (`statusMarkOf`, `milestoneShortName`, `milestoneLabel`) moved to [`progressGroups`](../render/progress-groups.md). `allMoves` moved here from the former graph-rules plan.

## Proof strategy

The trust gate on graph-rules.ts, marks.ts and mermaid.ts with their test files (`pdd-kit tool lemmascript trust`) ended `justified`, with 184 proven and 76 refuted, after the fifth review round's fixes. Seven of seven hand mutants failed, 648 scoped tests passed and the class guards held.

The adapter `mermaidGraph` in graph.ts is tested, not proven; how a viewer draws Mermaid isn't checked.

## Helper contracts

The whole contract of each helper that states an invariant is in the plan's formal spec, and its invariants are folds there. A helper that states none has its contract below.

### Helper contracts from the former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan

- [`mermaidChart`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275): Draws the focused plan as the lines of a left-to-right Mermaid flow chart: a node per station, an arrow per step, the way out of security testing, and an arrow per move back. Reached from `show --format mermaid`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 1.)
- [`stationNode`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L118-L121): Writes a station as a Mermaid node: a diamond for a decision, a rounded box for every other milestone, with its status's class. Reached from `show --format mermaid`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 2.)
- [`stepLine`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L147-L149): Writes the arrow from a station to the next, with the answer a decision gives. Reached from `show --format mermaid`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 3.)
- [`moveLine`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L167-L169): Writes a move back as a thick arrow, labelled with its answer and its time. Reached from `show --format mermaid`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 4.)
- [`mermaidLabel`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L55-L60): Cleans a text for a quoted Mermaid label: no character that could close the node, and its spaces closed up. Reached from `show --format mermaid`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 5.)

### Helper contracts from the former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan

- [`allMoves`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L498-L503): Lists every move back the plan's history records, none folded, for the Mermaid chart. Reached from `show --format mermaid`. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 10.)

## Review history

### Mermaid chart and marks

#### Review so far (five rounds, closed)

- **Gate:** justified with 184 proven and 76 refuted on graph-rules.ts, marks.ts and mermaid.ts together; 7 of 7 hand mutants failed; output byte-identical on 8,000 records before the fixes changed it on purpose.
- **Findings and fixes:** self-equal helper contracts became exact; the stop edge needed security testing; the adapter's fold expansion was untested (now `foldKey` and five-edge tests); a sort mutant and an ignore-the-legal-flags mutant passed the tests (now pinned through `mermaidGraph`); duplicate milestones were allowed (now required away); forward and self edges were allowed (now refused, with refuted twins); finished tries were unpinned (now a test). Round 5 was the last; its fixes weren't reviewed again.
- **A shared test name:** mermaid.ts's `spotOneStation` and mermaid.test.ts's `refuteOneStation` share their names with metro-map's. The plan check matches tests by name, so this plan fails on metro-map.test.ts's tests until the metro rename lands; with it, it passes.
