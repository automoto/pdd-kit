Status: draft

# `mermaidGraph` Specification

| Author(s) | Tags |
| --- | --- |
| Disa Mhembere | `progress`, `mermaid`, `graph`, `LemmaScript` |

# Summary

- **What it does:** Prints the focused plan as a Mermaid flow chart. mermaidChart and allMoves are proven with LemmaScript; the adapter that reads the record is tested.
- **Entrypoints:**
  - `pdd-kit tool progress show --format mermaid` → `mermaidGraph`, `mermaidChart`, `stationNode`, `stepLine`, `moveLine`, `mermaidLabel`, `allMoves`: Prints the focused plan as a Mermaid flow chart, for a pull request or a plan, with every move back the history records.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/graph/mermaid-graph.md) · [Proof strategy](../../../../../research/packages/core/progress/graph/mermaid-graph.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/graph.ts)

[The seven /pdd-graph entrypoints](../../../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md) · [`progressGraph`](progress-graph.md) · [`pdd-kit tool progress show`](../progress-cli/show.md)

```mermaid
flowchart LR
  show["show --format mermaid"] --> mg["mermaidGraph: tested"]
  mg --> groups["progressGroups, then progressGroupsOf: proven"]
  mg --> am["allMoves: proven"]
  mg --> mc["mermaidChart: proven"]
```

**Caption:** Where `mermaidGraph` sits: the stations come from progressGroups, every move back from allMoves, and mermaidChart draws the lines.

## Decisions

### Mermaid chart and marks, from the former graph-renderers plan

#### Intent review: the question for you

- **Does this plan match what you meant?** Not answered yet.

It covers the marks every view shares and the Mermaid chart, proven with LemmaScript for every input:

- **Behavior:** each status's mark in Unicode and ASCII, each milestone's short name and label; the Mermaid chart: a node per station (a diamond for the reviewers, the approval and security testing), an arrow per step, dotted ahead and solid once under way, the way out of security testing, and exactly the moves back between two stations, in history order, each labelled no or edit and its time.
- **Conditions:** the stations come in milestone order, each milestone at most once; a move back to or from a milestone that isn't a station draws nothing.
- **Scope:** marks.ts and mermaid.ts, both closed after five review rounds. graph.ts's `mermaidGraph`, the adapter, is tested.
- **Trust limits:** `isLabelSpace` and `isLabelSyntax` state only that each call is itself; a test checks them on every character of the Basic Multilingual Plane. How GitHub draws Mermaid isn't checked.

Answer with one of:

- **Matches my intent**
- **Change the intent**: name the promise to change.
- **Explain or simplify**: another example or a diagram, with the same promises.
- **Review the formal spec**

You chose to give one intent review, on these restructured plans. Start with the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan, entrypoint 5.

#### Assumed decisions

These calls were made while nobody could answer. Each one is an assumption you can override.

- **The chart follows the spec's sample:** `flowchart LR`, the stop node `x(["stops"])`, and moves back labelled "no · ↩ HH:MM" out of the reviewers or the approval and "edit · ↩ HH:MM" otherwise.
- **The way out only with security testing:** the stop edge is drawn only when security testing is among the stations.
- **Exactly the moves back:** a move forward, a move to its own milestone, and a move with an end that isn't a station draw nothing; the others draw in input order.
- **Each milestone once:** `mermaidChart` requires the stations in milestone order, each milestone at most once, so no node is drawn two ways.
- **Labels cleaned in one loop:** `mermaidLabel` is a loop proven equal to its one-character-at-a-time definition, so a 20,000-character label doesn't overflow the stack.
- **The marks' unions are spelled out:** lsc 0.6.19 writes an imported union after the records that use it, so the status is spelled out as a string union.
- **The plan's slug:** [`mermaidGraph`](mermaid-graph.md), the slug the progress record already uses for this work.

# Entrypoints

## 1. `pdd-kit tool progress show --format mermaid` → [`mermaidGraph`](https://github.com/githubnext/pdd-kit/blob/b3cdfe0b29f64c51e2e80f15897191172929c7ca/packages/core/src/progress/graph.ts#L53-L61), [`mermaidChart`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275), [`stationNode`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L118-L121), [`stepLine`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L147-L149), [`moveLine`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L167-L169), [`mermaidLabel`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L55-L60), [`allMoves`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L498-L503)

- **Description:** Prints the focused plan as a Mermaid flow chart, for a pull request or a plan, with every move back the history records.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275)

```typescript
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
```

[`mermaid.ts:118-121`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L118-L121)

```typescript
export function stationNode(station: Station, label: string): string {
  // The three milestones that decide something are diamonds, every other milestone a rounded box, each in its status's class
  //@ ensures (station.milestone === 2 || station.milestone === 4 || station.milestone === 6) ==> \result === "m" + station.milestone + "{\"" + label + "\"}:::" + mermaidClass(station.status)
  //@ ensures !(station.milestone === 2 || station.milestone === 4 || station.milestone === 6) ==> \result === "m" + station.milestone + "([\"" + label + "\"]):::" + mermaidClass(station.status)
```

[`mermaid.ts:147-149`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L147-L149)

```typescript
export function stepLine(station: Station, next: Station): string {
  // Each step leads to the next: dotted while the next is to do, solid once it is under way, answering yes out of the reviewers and the approval and proven out of security testing
  //@ ensures \result === "  " + stationNode(station, stationLabel(station)) + " " + (next.status === "to-do" ? "-.->" : "-->") + (station.milestone === 6 ? "|proven|" : station.milestone === 2 || station.milestone === 4 ? "|yes|" : "") + " " + stationNode(next, stationLabel(next))
```

[`mermaid.ts:167-169`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L167-L169)

```typescript
export function moveLine(move: MoveBack): string {
  // Each move back is an arrow from the milestone it left to the one it went back to, labelled no or edit and its time
  //@ ensures \result === "  m" + move.from + " ==>|\"" + labelFrom((move.from === 2 || move.from === 4 ? "no" : "edit") + " · ↩ " + move.clock, 0, false, false) + "\"| m" + move.to
```

[`mermaid.ts:55-60`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L55-L60)

```typescript
export function mermaidLabel(text: string): string {
  //@ type i nat
  // Labels are quoted, so a slug can't break the flowchart
  //@ ensures forall(k: nat, k < \result.length ==> !isLabelSyntax(\result.slice(k, k + 1)))
  // Note: white space and every character that could end the node close up into single spaces, none starts or ends the label, and every other character is kept in order.
  //@ ensures \result === labelFrom(text, 0, false, false)
```

[`graph-rules.ts:498-503`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L498-L503)

```typescript
export function allMoves(ms: number[], legal: boolean[], origin: number[]): MoveOut[] {
  //@ requires legal.length === ms.length && origin.length === ms.length
  //@ type k nat
  // Every move back the history records is listed once, in history order, from the milestone it left to the one it went back to
  //@ ensures \result.length === jumpsBefore(ms, legal, ms.length)
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k)) ==> jumpsBefore(ms, legal, k) < \result.length && moveAt(\result, jumpsBefore(ms, legal, k)).from === ms[k - 1] && moveAt(\result, jumpsBefore(ms, legal, k)).to === ms[k] && moveAt(\result, jumpsBefore(ms, legal, k)).entry === origin[k])
```

</details>

### Invariants

<details>
<summary>Each milestone is one node, drawn the same wherever the chart names it, and each step leads to the next</summary>

```mermaid
flowchart LR
  m0(["✓ intent"]):::done --> m1(["● contracts · redone ×1"]):::now
  m1 ==>|"edit · ↩ 14:02"| m0
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37
  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px
```

**Caption:** The chart mermaidChart draws for two stations and one move back, as GitHub renders it: green for done, orange for now. The heading line is first, then one line per step, then the moves back, then the four classes.

**Formal spec**

[`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275)

```typescript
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
  //@ ensures stations.length > 0 && wayOut(stations) === 1 ==> \result[1 + stepCount(stations.length)] === "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
  //@ ensures stations.length > 0 ==> forall(k: nat, (k < moves.length && hasMilestone(stations, moves[k].from, stations.length) && hasMilestone(stations, moves[k].to, stations.length) && moves[k].to < moves[k].from) ==> lineAt(\result, 1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, k)) === "  m" + moves[k].from + " ==>|\"" + labelFrom((moves[k].from === 2 || moves[k].from === 4 ? "no" : "edit") + " · ↩ " + moves[k].clock, 0, false, false) + "\"| m" + moves[k].to)
  // Note: the four classes the nodes use.
  //@ ensures stations.length > 0 ==> \result[1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37"
  //@ ensures stations.length > 0 ==> \result[2 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px"
  //@ ensures stations.length > 0 ==> \result[3 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e"
  //@ ensures stations.length > 0 ==> \result[4 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3"
  // Note: each milestone is one station at most, so the chart draws each node one way.
  //@ ensures forall(i: nat, forall(k: nat, (i < k && k < stations.length) ==> stations[i].milestone < stations[k].milestone))
```

**Tests**

<details>
<summary>Scenario: two stations and a move back make a chart of seven lines</summary>

```gherkin
@test @proved @spotTwoStations
Scenario: two stations and a move back make a chart of seven lines
  Given intent done and the contracts now, redone once, with a move back from the contracts to intent at 14:02
  When  mermaidChart draws them
  Then  it returns 7 lines, the first "flowchart LR"
  And   line 2 is the step from intent to the contracts, solid, and line 3 the move back
```

</details>

<details>
<summary>Scenario: a station alone is drawn as its node on a line of its own</summary>

```gherkin
@test @proved @spotOneStation
Scenario: a station alone is drawn as its node on a line of its own
  Given intent alone, now, with no move back
  When  mermaidChart draws it
  Then  it returns 6 lines, the second "  m0([\"● intent\"]):::now"
```

</details>

<details>
<summary>Scenario: no stations draw no chart, even with a move back</summary>

```gherkin
@test @proved @spotNoStations
Scenario: no stations draw no chart, even with a move back
  Given no station, and a move back from 2 to 1 at 14:02
  When  mermaidChart draws them
  Then  it returns no line
```

</details>

<details>
<summary>Scenario: no stations never draw the way out</summary>

```gherkin
@test @refuted @refuteNoStations
Scenario: no stations never draw the way out
  Given no station, and a move back from 2 to 1 at 14:02
  When  a test claims the chart has 7 lines
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: two stations of one milestone aren't in milestone order</summary>

```gherkin
@test @proved @spotDuplicateMilestone
Scenario: two stations of one milestone aren't in milestone order
  Given two stations of security testing, one done and one now
  When  ascending checks their order
  Then  it returns false, so mermaidChart never takes them
```

</details>

<details>
<summary>Scenario: a milestone twice is never in order</summary>

```gherkin
@test @refuted @refuteDuplicateMilestone
Scenario: a milestone twice is never in order
  Given two stations of security testing
  When  a test claims ascending returns true
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: sparse stations in milestone order are in order</summary>

```gherkin
@test @proved @spotSparseInOrder
Scenario: sparse stations in milestone order are in order
  Given the stations intent, reviewers and security testing
  When  ascending checks their order
  Then  it returns true
```

</details>

<details>
<summary>Scenario: sparse stations are never refused</summary>

```gherkin
@test @refuted @refuteSparseInOrder
Scenario: sparse stations are never refused
  Given the stations intent, reviewers and security testing
  When  a test claims ascending returns false
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: show --format mermaid draws each finished loop's tries: two tries at the reviewers and two at security testing</summary>

```gherkin
@unit @passed
Scenario: show --format mermaid draws each finished loop's tries: two tries at the reviewers and two at security testing
  Given a finished run: two reviews, a plan, approval, two attacks with a repair between them, then proved
  When  show --format mermaid prints the chart through mermaidGraph
  Then  it holds exactly three diamonds: m2{"✓ reviewers? · 2 tries"}:::done, m4{"✓ approval?"}:::done and m6{"✓ security? · 2 tries"}:::done
```

</details>

<details>
<summary>Scenario: a label of 30,000 characters draws whole</summary>

```gherkin
@unit @passed
Scenario: a label of 30,000 characters draws whole
  Given the contracts now with tries of 30,000 x's
  When  mermaidChart draws it
  Then  line 2 holds the whole label, with no stack overflow
```

</details>

</details>

<details>
<summary>Security testing can stop the plan when it is blocked or fails, and the chart draws that way out only when security testing is one of its stations</summary>

```mermaid
flowchart LR
  m5(["✓ code+proof"]):::done --> m6{"● security?"}:::now
  m6 -.->|blocked or failed| x(["stops"]):::todo
```

**Caption:** With security testing among the stations, a dotted arrow leads out of it to a stop node. Without it, no such arrow is drawn.

**Formal spec**

[`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275)

```typescript
export function mermaidChart(stations: Station[], moves: MoveBack[]): string[] {
  //@ requires ascending(stations, stations.length)
  //@ type at nat
  //@ type j nat
  // Note: no stations draw no chart.
  //@ ensures stations.length === 0 ==> \result.length === 0
  // Note: a chart is a left-to-right flow chart.
  //@ ensures stations.length > 0 ==> \result.length === 5 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)
  //@ ensures stations.length > 0 ==> \result[0] === "flowchart LR"
  //@ ensures forall(k: nat, k + 1 < stations.length ==> 1 + k < \result.length && \result[1 + k] === "  " + stationNode(stations[k], stationLabel(stations[k])) + " " + (stations[k + 1].status === "to-do" ? "-.->" : "-->") + (stations[k].milestone === 6 ? "|proven|" : stations[k].milestone === 2 || stations[k].milestone === 4 ? "|yes|" : "") + " " + stationNode(stations[k + 1], stationLabel(stations[k + 1])))
  //@ ensures stations.length === 1 ==> 1 < \result.length && \result[1] === "  " + stationNode(stations[0], stationLabel(stations[0]))
  // Security testing can stop the plan when it is blocked or fails, and the chart draws that way out only when security testing is one of its stations
  //@ ensures stations.length > 0 && wayOut(stations) === 1 ==> \result[1 + stepCount(stations.length)] === "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
  //@ ensures stations.length > 0 ==> forall(k: nat, (k < moves.length && hasMilestone(stations, moves[k].from, stations.length) && hasMilestone(stations, moves[k].to, stations.length) && moves[k].to < moves[k].from) ==> lineAt(\result, 1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, k)) === "  m" + moves[k].from + " ==>|\"" + labelFrom((moves[k].from === 2 || moves[k].from === 4 ? "no" : "edit") + " · ↩ " + moves[k].clock, 0, false, false) + "\"| m" + moves[k].to)
  // Note: the four classes the nodes use.
  //@ ensures stations.length > 0 ==> \result[1 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37"
  //@ ensures stations.length > 0 ==> \result[2 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px"
  //@ ensures stations.length > 0 ==> \result[3 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef stopped fill:#ffebe9,stroke:#cf222e,color:#cf222e"
  //@ ensures stations.length > 0 ==> \result[4 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)] === "  classDef todo fill:#ffffff,stroke:#8c959f,color:#57606a,stroke-dasharray:4 3"
  // Note: each milestone is one station at most, so the chart draws each node one way.
  //@ ensures forall(i: nat, forall(k: nat, (i < k && k < stations.length) ==> stations[i].milestone < stations[k].milestone))
```

**Tests**

<details>
<summary>Scenario: with security testing among the stations, the way out follows the steps</summary>

```gherkin
@test @proved @spotSecurityWayOut
Scenario: with security testing among the stations, the way out follows the steps
  Given code+proof done and security testing now, with no move back
  When  mermaidChart draws them
  Then  it returns 7 lines
  And   line 3 is "  m6 -.->|blocked or failed| x([\"stops\"]):::todo"
```

</details>

<details>
<summary>Scenario: security testing is never drawn without its way out</summary>

```gherkin
@test @refuted @refuteSecurityWayOut
Scenario: security testing is never drawn without its way out
  Given code+proof done and security testing now
  When  a test claims the chart has 6 lines
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: no way out is drawn without security testing</summary>

```gherkin
@test @refuted @refuteTwoStations
Scenario: no way out is drawn without security testing
  Given intent done and the contracts now, redone once, with a move back from the contracts to intent at 14:02
  When  a test claims line 3 is the way out of security testing
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a lone station draws no way out</summary>

```gherkin
@test @refuted @refuteOneStation
Scenario: a lone station draws no way out
  Given intent alone, now
  When  a test claims the chart has 7 lines
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Each move back is an arrow from the milestone it left to the one it went back to, labelled no or edit and its time, and each move back between two stations is drawn, in order</summary>

```mermaid
flowchart LR
  mv["moves, in history order"] --> back{"to an earlier milestone, both ends stations?"}
  back -- yes --> drawn["one thick arrow, in order"]
  back -- no --> left["no arrow"]
```

**Caption:** Only a move back between two stations of the chart becomes an arrow, and only when it goes strictly down: its target milestone is below its source. A move forward, a move to the same milestone and a move with an end that isn't a station draw nothing, so the chart names no node it lacks.

**Formal spec**

[`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275)

```typescript
export function mermaidChart(stations: Station[], moves: MoveBack[]): string[] {
  //@ requires ascending(stations, stations.length)
  //@ type at nat
  //@ type j nat
  // Note: no stations draw no chart.
  //@ ensures stations.length === 0 ==> \result.length === 0
  // Note: a chart is a left-to-right flow chart.
  //@ ensures stations.length > 0 ==> \result.length === 5 + stepCount(stations.length) + wayOut(stations) + keptBefore(stations, moves, moves.length)
  //@ ensures stations.length > 0 ==> \result[0] === "flowchart LR"
  //@ ensures forall(k: nat, k + 1 < stations.length ==> 1 + k < \result.length && \result[1 + k] === "  " + stationNode(stations[k], stationLabel(stations[k])) + " " + (stations[k + 1].status === "to-do" ? "-.->" : "-->") + (stations[k].milestone === 6 ? "|proven|" : stations[k].milestone === 2 || stations[k].milestone === 4 ? "|yes|" : "") + " " + stationNode(stations[k + 1], stationLabel(stations[k + 1])))
  //@ ensures stations.length === 1 ==> 1 < \result.length && \result[1] === "  " + stationNode(stations[0], stationLabel(stations[0]))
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
```

**Tests**

<details>
<summary>Scenario: a move back from a milestone that isn't a station draws no arrow</summary>

```gherkin
@test @proved @spotNoPhantomStation
Scenario: a move back from a milestone that isn't a station draws no arrow
  Given intent alone, now, and a move back from 6 to 0
  When  mermaidChart draws them
  Then  it returns 6 lines
```

</details>

<details>
<summary>Scenario: a phantom station is never drawn</summary>

```gherkin
@test @refuted @refuteNoPhantomStation
Scenario: a phantom station is never drawn
  Given intent alone, now, and a move back from 6 to 0
  When  a test claims the chart has 7 lines
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: between moves that join no stations, a move back between two stations is still drawn</summary>

```gherkin
@test @proved @spotKeptBetweenPhantoms
Scenario: between moves that join no stations, a move back between two stations is still drawn
  Given intent and the contracts, and the moves 6 to 0 at 14:02, 1 to 0 at 14:05 and 2 to 1 at 14:07
  When  mermaidChart draws them
  Then  it returns 7 lines
  And   line 3 is "  m1 ==>|\"edit · ↩ 14:05\"| m0"
```

</details>

<details>
<summary>Scenario: a phantom move is never drawn first</summary>

```gherkin
@test @refuted @refuteKeptBetweenPhantoms
Scenario: a phantom move is never drawn first
  Given the same stations and moves
  When  a test claims line 3 is the move from 6 to 0 at 14:02
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move back from a station to a milestone that isn't one draws no arrow</summary>

```gherkin
@test @proved @spotNoPhantomTarget
Scenario: a move back from a station to a milestone that isn't one draws no arrow
  Given the reviewers alone, now, and a move back from 2 to 1
  When  mermaidChart draws them
  Then  it returns 6 lines
```

</details>

<details>
<summary>Scenario: a phantom target is never drawn</summary>

```gherkin
@test @refuted @refuteNoPhantomTarget
Scenario: a phantom target is never drawn
  Given the reviewers alone, and a move back from 2 to 1
  When  a test claims the chart has 7 lines
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: only a move back draws an arrow</summary>

```gherkin
@test @proved @spotOnlyMovesBack
Scenario: only a move back draws an arrow
  Given intent and the contracts, and the moves 0 to 1, 1 to 0 and 1 to 1
  When  mermaidChart draws them
  Then  it returns 7 lines
  And   line 3 is "  m1 ==>|\"edit · ↩ 14:03\"| m0"
```

</details>

<details>
<summary>Scenario: a move forward is never drawn</summary>

```gherkin
@test @refuted @refuteOnlyMovesBack
Scenario: a move forward is never drawn
  Given intent and the contracts, and the moves 0 to 1, 1 to 0 and 1 to 1
  When  a test claims line 3 is the move from 0 to 1 at 14:02
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move to the same milestone is never drawn</summary>

```gherkin
@test @refuted @refuteOnlyMovesBackCount
Scenario: a move to the same milestone is never drawn
  Given intent and the contracts, and the moves 0 to 1, 1 to 0 and 1 to 1
  When  a test claims the chart has 8 lines
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The three milestones that decide something are diamonds, every other milestone a rounded box, each in its status's class</summary>

```mermaid
flowchart LR
  m1(["✓ contracts · redone ×2"]):::done
  m2{"● reviewers? · try 2 of 5"}:::now
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#1a7f37
  classDef now fill:#fff1e5,stroke:#bc4c00,color:#bc4c00,stroke-width:3px
```

**Caption:** A milestone that decides nothing is a rounded box, and a decision a diamond whose label ends in a question mark. The class gives the colour: green done, orange now; red stopped and white to do aren't shown here.

**Formal spec**

[`mermaid.ts:118-121`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L118-L121)

```typescript
export function stationNode(station: Station, label: string): string {
  // The three milestones that decide something are diamonds, every other milestone a rounded box, each in its status's class
  //@ ensures (station.milestone === 2 || station.milestone === 4 || station.milestone === 6) ==> \result === "m" + station.milestone + "{\"" + label + "\"}:::" + mermaidClass(station.status)
  //@ ensures !(station.milestone === 2 || station.milestone === 4 || station.milestone === 6) ==> \result === "m" + station.milestone + "([\"" + label + "\"]):::" + mermaidClass(station.status)
```

[`mermaid.ts:156-158`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L156-L158)

```typescript
export function nodeLine(station: Station): string {
  // Note: a lone station is its node on a line of its own.
  //@ ensures \result === "  " + stationNode(station, stationLabel(station))
```

[`mermaid.ts:103-105`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L103-L105)

```typescript
export function stationText(station: Station): string {
  // Note: the label is the station's mark, its short name, a question mark on a decision, its tries, and how often it was redone.
  //@ ensures \result === statusMarkOf(station.status, false) + " " + milestoneShortName(station.milestone) + (station.milestone === 2 || station.milestone === 4 || station.milestone === 6 ? "?" : "") + (station.tries === "" ? "" : " · " + station.tries) + (station.redone > 0 ? " · redone ×" + station.redone : "")
```

[`mermaid.ts:92-97`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L92-L97)

```typescript
export function mermaidClass(status: "done" | "now" | "to-do" | "stopped"): string {
  // Note: each status draws with its own class, and to do with todo.
  //@ ensures status === "done" ==> \result === "done"
  //@ ensures status === "now" ==> \result === "now"
  //@ ensures status === "stopped" ==> \result === "stopped"
  //@ ensures status === "to-do" ==> \result === "todo"
```

**Tests**

<details>
<summary>Scenario: the reviewers on their second try are a diamond marked now</summary>

```gherkin
@test @proved @spotReviewersDiamond
Scenario: the reviewers on their second try are a diamond marked now
  Given the reviewers, now, at try 2 of 5
  When  nodeLine writes the station
  Then  it returns "  m2{\"● reviewers? · try 2 of 5\"}:::now"
```

</details>

<details>
<summary>Scenario: a decision is never drawn as a box</summary>

```gherkin
@test @refuted @refuteReviewersDiamond
Scenario: a decision is never drawn as a box
  Given the reviewers, now, at try 2 of 5
  When  a test claims the node is the rounded box "  m2([\"● reviewers? · try 2 of 5\"]):::now"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the approval is a diamond too, still to do</summary>

```gherkin
@test @proved @spotApprovalDiamond
Scenario: the approval is a diamond too, still to do
  Given the approval, to do
  When  nodeLine writes the station
  Then  it returns "  m4{\"○ approval?\"}:::todo"
```

</details>

<details>
<summary>Scenario: the approval is never drawn as a box</summary>

```gherkin
@test @refuted @refuteApprovalDiamond
Scenario: the approval is never drawn as a box
  Given the approval, to do
  When  a test claims the node is the rounded box "  m4([\"○ approval?\"]):::todo"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a redone milestone that decides nothing is a rounded box that says how often</summary>

```gherkin
@test @proved @spotRedoneBox
Scenario: a redone milestone that decides nothing is a rounded box that says how often
  Given the contracts, done, redone twice
  When  nodeLine writes the station
  Then  it returns "  m1([\"✓ contracts · redone ×2\"]):::done"
```

</details>

<details>
<summary>Scenario: the redone count is never dropped</summary>

```gherkin
@test @refuted @refuteRedoneBox
Scenario: the redone count is never dropped
  Given the contracts, done, redone twice
  When  a test claims the node reads "✓ contracts" alone
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: stopped security testing is a diamond in the stopped class, with its tries</summary>

```gherkin
@test @proved @spotStoppedSecurity
Scenario: stopped security testing is a diamond in the stopped class, with its tries
  Given security testing, stopped, at try 3 of 10
  When  nodeLine writes the station
  Then  it returns "  m6{\"✗ security? · try 3 of 10\"}:::stopped"
```

</details>

<details>
<summary>Scenario: stopped is never drawn as now</summary>

```gherkin
@test @refuted @refuteStoppedSecurity
Scenario: stopped is never drawn as now
  Given security testing, stopped, at try 3 of 10
  When  a test claims the node is the same diamond in the class now
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Each step leads to the next: dotted while the next is to do, solid once it is under way, answering yes out of the reviewers and the approval and proven out of security testing</summary>

```mermaid
flowchart LR
  m2{"● reviewers?"}:::now -.->|yes| m3(["○ plan"]):::todo
  m6{"✓ security?"}:::done -->|proven| m7(["● ship"]):::now
```

**Caption:** A dotted arrow leads to a milestone still to do, a solid one to a milestone under way or done. The reviewers and the approval answer yes, security testing answers proven.

**Formal spec**

[`mermaid.ts:147-149`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L147-L149)

```typescript
export function stepLine(station: Station, next: Station): string {
  // Each step leads to the next: dotted while the next is to do, solid once it is under way, answering yes out of the reviewers and the approval and proven out of security testing
  //@ ensures \result === "  " + stationNode(station, stationLabel(station)) + " " + (next.status === "to-do" ? "-.->" : "-->") + (station.milestone === 6 ? "|proven|" : station.milestone === 2 || station.milestone === 4 ? "|yes|" : "") + " " + stationNode(next, stationLabel(next))
```

**Tests**

<details>
<summary>Scenario: the step from the reviewers to a plan still to do is dotted and answers yes</summary>

```gherkin
@test @proved @spotDottedAhead
Scenario: the step from the reviewers to a plan still to do is dotted and answers yes
  Given the reviewers now and the plan to do
  When  stepLine writes the arrow
  Then  it returns "  m2{\"● reviewers? · try 2 of 5\"}:::now -.->|yes| m3([\"○ plan\"]):::todo"
```

</details>

<details>
<summary>Scenario: a step ahead is never solid</summary>

```gherkin
@test @refuted @refuteDottedAhead
Scenario: a step ahead is never solid
  Given the reviewers now and the plan to do
  When  a test claims the arrow is solid, -->
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the step out of the approval answers yes</summary>

```gherkin
@test @proved @spotApprovalAnswersYes
Scenario: the step out of the approval answers yes
  Given the approval now and code+proof to do
  When  stepLine writes the arrow
  Then  it returns "  m4{\"● approval?\"}:::now -.->|yes| m5([\"○ code+proof\"]):::todo"
```

</details>

<details>
<summary>Scenario: the approval's step never answers nothing</summary>

```gherkin
@test @refuted @refuteApprovalAnswersYes
Scenario: the approval's step never answers nothing
  Given the approval now and code+proof to do
  When  a test claims the arrow is dotted and carries no |yes|
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: once shipping is under way, the step from security testing is solid and answers proven</summary>

```gherkin
@test @proved @spotSolidProven
Scenario: once shipping is under way, the step from security testing is solid and answers proven
  Given security testing done after 2 tries, and ship now
  When  stepLine writes the arrow
  Then  it returns "  m6{\"✓ security? · 2 tries\"}:::done -->|proven| m7([\"● ship\"]):::now"
```

</details>

<details>
<summary>Scenario: security testing never answers yes</summary>

```gherkin
@test @refuted @refuteSolidProven
Scenario: security testing never answers yes
  Given security testing done and ship now
  When  a test claims the arrow answers yes
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a step between two done milestones is solid and answers nothing out of a box</summary>

```gherkin
@test @proved @spotDoneToDone
Scenario: a step between two done milestones is solid and answers nothing out of a box
  Given intent done and the contracts done
  When  stepLine writes the arrow
  Then  it returns "  m0([\"✓ intent\"]):::done --> m1([\"✓ contracts\"]):::done"
```

</details>

<details>
<summary>Scenario: a done step is never dotted</summary>

```gherkin
@test @refuted @refuteDoneToDone
Scenario: a done step is never dotted
  Given intent done and the contracts done
  When  a test claims the arrow is dotted
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the step into stopped security testing is solid</summary>

```gherkin
@test @proved @spotDoneToStopped
Scenario: the step into stopped security testing is solid
  Given code+proof done and security testing stopped at try 3 of 10
  When  stepLine writes the arrow
  Then  it returns "  m5([\"✓ code+proof\"]):::done --> m6{\"✗ security? · try 3 of 10\"}:::stopped"
```

</details>

<details>
<summary>Scenario: a step into a stopped milestone is never dotted</summary>

```gherkin
@test @refuted @refuteDoneToStopped
Scenario: a step into a stopped milestone is never dotted
  Given code+proof done and security testing stopped
  When  a test claims the arrow is dotted
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Each move back is an arrow from the milestone it left to the one it went back to, labelled no or edit and its time</summary>

```mermaid
flowchart LR
  m1(["contracts"]) ~~~ m2{"reviewers?"}
  m2 ==>|"no · ↩ 14:02"| m1
```

**Caption:** A move back out of the reviewers or the approval answers no; any other answers edit. The time is cleaned like any label.

**Formal spec**

[`mermaid.ts:167-169`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L167-L169)

```typescript
export function moveLine(move: MoveBack): string {
  // Each move back is an arrow from the milestone it left to the one it went back to, labelled no or edit and its time
  //@ ensures \result === "  m" + move.from + " ==>|\"" + labelFrom((move.from === 2 || move.from === 4 ? "no" : "edit") + " · ↩ " + move.clock, 0, false, false) + "\"| m" + move.to
```

**Tests**

<details>
<summary>Scenario: a move back from the reviewers to the contracts answers no, with its time</summary>

```gherkin
@test @proved @spotMoveBack
Scenario: a move back from the reviewers to the contracts answers no, with its time
  Given a move back from 2 to 1 at 14:02
  When  moveLine writes the arrow
  Then  it returns "  m2 ==>|\"no · ↩ 14:02\"| m1"
```

</details>

<details>
<summary>Scenario: a move back never loses its answer</summary>

```gherkin
@test @refuted @refuteMoveBack
Scenario: a move back never loses its answer
  Given a move back from 2 to 1 at 14:02
  When  a test claims the label is "↩ 14:02"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move back from security testing is an edit</summary>

```gherkin
@test @proved @spotEditBack
Scenario: a move back from security testing is an edit
  Given a move back from 6 to 1 at 16:40
  When  moveLine writes the arrow
  Then  it returns "  m6 ==>|\"edit · ↩ 16:40\"| m1"
```

</details>

<details>
<summary>Scenario: a move back from security testing never answers no</summary>

```gherkin
@test @refuted @refuteEditBack
Scenario: a move back from security testing never answers no
  Given a move back from 6 to 1 at 16:40
  When  a test claims the label is "no · ↩ 16:40"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move back's time is cleaned, so it can't end the arrow or start a node</summary>

```gherkin
@test @proved @spotClockCleaned
Scenario: a move back's time is cleaned, so it can't end the arrow or start a node
  Given a move back from 1 to 0 whose time holds a quote, a bar, a line break and a bracket
  When  moveLine writes the arrow
  Then  it returns "  m1 ==>|\"edit · ↩ 14:02 m0 evil pwn\"| m0"
```

</details>

<details>
<summary>Scenario: a time is never left raw</summary>

```gherkin
@test @refuted @refuteClockCleaned
Scenario: a time is never left raw
  Given the same move back
  When  a test claims the label ends at 14:02 and a line break starts the node evil
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Labels are quoted, so a slug can't break the flowchart</summary>

```mermaid
flowchart LR
  raw["  a quote b, line break, bracket c  "] --> clean["a b c"]
```

**Caption:** Quotes, line breaks, backslashes, brackets, <, >, |, # and ; become spaces, every run of spaces becomes one, and none starts or ends the label. Every other character is kept in order.

**Formal spec**

[`mermaid.ts:55-60`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L55-L60)

```typescript
export function mermaidLabel(text: string): string {
  //@ type i nat
  // Labels are quoted, so a slug can't break the flowchart
  //@ ensures forall(k: nat, k < \result.length ==> !isLabelSyntax(\result.slice(k, k + 1)))
  // Note: white space and every character that could end the node close up into single spaces, none starts or ends the label, and every other character is kept in order.
  //@ ensures \result === labelFrom(text, 0, false, false)
```

**Tests**

<details>
<summary>Scenario: a label loses its quotes, brackets and line breaks, and its spaces close up</summary>

```gherkin
@test @proved @spotLabelCleaned
Scenario: a label loses its quotes, brackets and line breaks, and its spaces close up
  Given the text '  a "b"', a line break, '[c] '
  When  mermaidLabel cleans it
  Then  it returns "a b c"
```

</details>

<details>
<summary>Scenario: a label never keeps its quotes</summary>

```gherkin
@test @refuted @refuteLabelCleaned
Scenario: a label never keeps its quotes
  Given the same text
  When  a test claims the result is 'a "b" [c]', its quotes and brackets kept
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: every character that could end a label counts as a space</summary>

```gherkin
@test @proved @spotLabelSyntaxGone
Scenario: every character that could end a label counts as a space
  Given a, then each of " \r \n \ [ ] { } ( ) < > | # ;, between the letters b to p
  When  mermaidLabel cleans it
  Then  it returns "a b c d e f g h i j k l m n o p"
```

</details>

<details>
<summary>Scenario: a # is never kept in a label</summary>

```gherkin
@test @refuted @refuteLabelSyntaxGone
Scenario: a # is never kept in a label
  Given the same text
  When  a test claims the result is "a b c d e f g h i j k l m n#o p", the # kept
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a label keeps every other character as it is, in order</summary>

```gherkin
@test @proved @spotLabelKeeps
Scenario: a label keeps every other character as it is, in order
  Given a tab, then "✓  é·x+y "
  When  mermaidLabel cleans it
  Then  it returns "✓ é·x+y"
```

</details>

<details>
<summary>Scenario: a label never drops what it should keep</summary>

```gherkin
@test @refuted @refuteLabelKeeps
Scenario: a label never drops what it should keep
  Given a tab, then "✓  é·x+y "
  When  a test claims the result is ""
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: mermaidLabel cleans a 20,000-character label</summary>

```gherkin
@unit @passed
Scenario: mermaidLabel cleans a 20,000-character label
  Given a label of 20,000 a's, and one of 20,000 "ab " and line breaks
  When  mermaidLabel cleans them
  Then  the first comes back whole
  And   the second reads "ab" 20,000 times, one space apart
```

</details>

<details>
<summary>Scenario: mermaidLabel cleans as the regular expressions did</summary>

```gherkin
@unit @passed
Scenario: mermaidLabel cleans as the regular expressions did
  Given every character of the Basic Multilingual Plane but the surrogates, alone and between letters
  And   20,000 strings built from 19 parts with seed 7
  When  mermaidLabel and the regular expressions it replaced clean each
  Then  both give the same text every time
```

</details>

</details>

<details>
<summary>Every move back the history records is listed once, in history order, from the milestone it left to the one it went back to</summary>

```mermaid
flowchart LR
  h["history 5, 6, 1, 4, 5, 6, 1"] --> k{"allowed and lower than the entry before?"}
  k -- yes --> m["a move: from, to, entry"]
  k -- no --> s["skipped"]
```

**Caption:** Each allowed move to an earlier milestone becomes one move, in history order, with the entry's place in the whole history. The checklist's folds don't apply here.

**Formal spec**

[`graph-rules.ts:498-503`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L498-L503)

```typescript
export function allMoves(ms: number[], legal: boolean[], origin: number[]): MoveOut[] {
  //@ requires legal.length === ms.length && origin.length === ms.length
  //@ type k nat
  // Every move back the history records is listed once, in history order, from the milestone it left to the one it went back to
  //@ ensures \result.length === jumpsBefore(ms, legal, ms.length)
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k)) ==> jumpsBefore(ms, legal, k) < \result.length && moveAt(\result, jumpsBefore(ms, legal, k)).from === ms[k - 1] && moveAt(\result, jumpsBefore(ms, legal, k)).to === ms[k] && moveAt(\result, jumpsBefore(ms, legal, k)).entry === origin[k])
```

**Tests**

<details>
<summary>Scenario: five moves back from the reviewers are five moves for the chart</summary>

```gherkin
@test @proved @spotAllFiveMoves
Scenario: five moves back from the reviewers are five moves for the chart
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  allMoves lists the moves
  Then  it returns 5 moves
```

</details>

<details>
<summary>Scenario: the chart never folds moves as the checklist does</summary>

```gherkin
@test @refuted @refuteAllFiveMoves
Scenario: the chart never folds moves as the checklist does
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  a test claims it returns 3 moves
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the oldest move, the one the checklist folds first, comes first</summary>

```gherkin
@test @proved @spotOldestMoveFirst
Scenario: the oldest move, the one the checklist folds first, comes first
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  allMoves lists the moves
  Then  the first move's entry is 2
```

</details>

<details>
<summary>Scenario: the chart never starts after the fold</summary>

```gherkin
@test @refuted @refuteOldestMoveFirst
Scenario: the chart never starts after the fold
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  a test claims the first move's entry is 6
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move back from security testing leaves 6 for 1, and a refused one is no move</summary>

```gherkin
@test @proved @spotMoveFromSecurity
Scenario: a move back from security testing leaves 6 for 1, and a refused one is no move
  Given the history 5, 6, 1, 4, 5, 6, 1, with the last move refused
  When  allMoves lists the moves
  Then  it returns one move, from 6
```

</details>

<details>
<summary>Scenario: a refused move is never drawn</summary>

```gherkin
@test @refuted @refuteMoveFromSecurity
Scenario: a refused move is never drawn
  Given the history 5, 6, 1, 4, 5, 6, 1, with the last move refused
  When  a test claims the result is -1, so not exactly one move from 6
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The Mermaid chart draws the checklist's stations and every move back the history records, in history order, each with its own time</summary>

```mermaid
flowchart TB
  cli["show --format mermaid: tested"] --> mg["mermaidGraph in graph.ts: tested adapter"]
  mg --> groups["progressGroups: tested"] --> pgo["progressGroupsOf: proven"]
  mg --> am["allMoves: proven"]
  mg --> mc["mermaidChart: proven"]
```

**Caption:** Every link below the adapter is proven and closed: the stations come from progressGroups, every move back from allMoves, folded ones included, and mermaidChart draws exactly the moves back between two stations, in order.

**Tests**

<details>
<summary>Scenario: show --format mermaid draws every move back, the folded ones too: five moves back from the reviewers make five edges</summary>

```gherkin
@unit @passed
Scenario: show --format mermaid draws every move back, the folded ones too: five moves back from the reviewers make five edges
  Given five moves back from the reviewers
  When  show --format mermaid prints the chart
  Then  five move-back edges show
```

</details>

<details>
<summary>Scenario: show --format mermaid lists moves back from several milestones in the order the history records them, each with its own time, and leaves a refused move out</summary>

```gherkin
@unit @passed
Scenario: show --format mermaid lists moves back from several milestones in the order the history records them, each with its own time, and leaves a refused move out
  Given moves back from several milestones, one refused
  When  the chart is printed
  Then  the edges follow the history, each with its time, and the refused move is absent
```

</details>

<details>
<summary>Scenario: the chart and the checklist draw the same plan: a quick entry with no inline check draws the plan in both, and a plan the record can't count in neither</summary>

```gherkin
@unit @passed
Scenario: the chart and the checklist draw the same plan: a quick entry with no inline check draws the plan in both, and a plan the record can't count in neither
  Given those records
  When  the chart and the checklist are drawn
  Then  both draw the same plan, or neither
```

</details>

<details>
<summary>Scenario: show --format mermaid draws each finished loop's tries: two tries at the reviewers and two at security testing</summary>

```gherkin
@unit @passed
Scenario: show --format mermaid draws each finished loop's tries: two tries at the reviewers and two at security testing
  Given two finished loops of two tries
  When  the chart is printed
  Then  each loop's node says 2 tries
```

</details>

Still open: GitHub's and other viewers' drawing of Mermaid isn't checked. Is a text check enough? Until someone answers, the plan assumes it is

</details>

# Glossary

[Glossary](../graph-renderers-glossary.md)
[Glossary](../graph-rules-glossary.md)
[Glossary](../../../../graph-glossary.md)
