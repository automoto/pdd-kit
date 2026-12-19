[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## The views

**Entrypoint**:
A command the host registers, one of seven: /pdd-graph and /pdd-status in Atomic and Pi, /pdd-status in OpenCode, show --format graph, show --format mermaid, watch, and the agents' skills.
_Avoid_: door, rule function

**Host**:
The agent or terminal that runs an entrypoint: Atomic, Pi, OpenCode, Claude Code, a shell.
_Avoid_: client

**Panel**:
The box /pdd-status, /pdd-graph and watch open, with a title, the checklist or the graph, and the keys in its bottom edge.
_Avoid_: overlay, window

**Checklist**:
The panel's list view: now and next, then each group's items with a mark and the status in words.
_Avoid_: list view

**Graph view**:
The panel's drawing view: the checklist's top, then the plan drawn as the **metro map**, the **flow chart** or the **compact line**.
_Avoid_: map view

**Metro map**:
The drawing with each milestone a station on one line that snakes down the panel, and each move back a side track or a stub.
_Avoid_: subway

**Flow chart**:
The drawing with each milestone a box or a question on one vertical line, and each move back a return line into the box it redid.
_Avoid_: flowgraph

**Compact line**:
The drawing for a small terminal: one line of marks, hooks for the moves back, the run's label and the stage names.
_Avoid_: mini map

**Item**:
One selectable row: a milestone, a move back, a "+N earlier" fold, a backend's setup or the inline check.
_Avoid_: node

**Adapter**:
Code that reads the record's items into a proven core's plain values, or writes the core's result into rows. Each is tested, not proven.
_Avoid_: glue, shell

**Proven core**:
A function LemmaScript checked against its contract for every input.
_Avoid_: verified renderer

**Trust gate**:
`pdd-kit tool lemmascript trust` over a unit's files: it builds the proofs and checks that each refuted test is refused. "Justified" means it passed.
_Avoid_: CI check

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

**LemmaScript**:
The tool that checks TypeScript against its `//@` contracts for every input. It translates the code into Lean, and Lean checks the proofs.
_Avoid_: lsc alone

**Refuted test**:
A test that states a wrong result, which the proof must show can't happen. LemmaScript checks that no proof of it is found.
_Avoid_: negative test

**Unit test**:
A Node test that runs the code on fixed inputs. It checks only the inputs it runs.
_Avoid_: example test

**//@ ensures**:
What the function promises about `\result`, the value it returns, for every input that meets its `//@ requires`.
_Avoid_: postcondition

**//@ requires**:
What every caller must make true.
_Avoid_: precondition

**nat**:
A whole number from 0 up.
_Avoid_: unsigned

**<==>**:
"exactly when": `a <==> b` holds when both are true or both are false.
_Avoid_: iff

**==>**:
"if": `a ==> b` means that when `a` holds, `b` holds too.
_Avoid_: implies arrow

**forall**:
A condition for every value of a counter, such as `forall(k: nat, k < n ==> …)`.
_Avoid_: for each

**Integration test**:
A test that runs a command through a synthetic host, such as the Atomic or Pi extension with a fake terminal interface.
_Avoid_: end-to-end test

**TLA+ model**:
A hand-written model of the panel's state, checked by TLC over bounded runs, and compared with the real handlers by a replay of their traces.
_Avoid_: spec

## Relationships

- Each **entrypoint** reaches one or more **proven cores** through **adapters**.
- Entrypoints 1, 2 and 6 share one **panel**, and entrypoints 4 and 7 share `show`.
- Every **drawing** reads the items `progressGroups` builds.

## Flagged ambiguities

- "Entrypoint" once meant each of the 46 rule functions. Settled: it means the seven host entrypoints; the rule functions are helpers in the unit plans.
- "Proven" and "tested" were used loosely for the drawings. Settled: proven means a LemmaScript check for every input; tested means fixed inputs only.

## Trusted Computing Base

**graph-rules: the items, the focus and every move back** *(assumed)*:
progressGroupsOf, focusIndex and allMoves are proven in the `progressGroups` plan. The trust gate on graph-rules.ts, marks.ts and mermaid.ts was justified with 184 proven and 76 refuted. → [`graph-rules.ts:498-503`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L498-L503)

**graph-renderers: the marks and the Mermaid chart** *(assumed)*:
statusMarkOf, milestoneShortName, milestoneLabel and mermaidChart are proven in the `mermaidGraph` plan, under the same gate. → [`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/mermaid.ts#L253-L275)

**metro-layout: the metro map** *(assumed)*:
metroMap and metro-map.ts are proven in the `progressGraph` plan, whose reviews are closed: the gate on metro-map.ts, metro-rules.ts, marks.ts and their tests was justified with 271 proven and 70 refuted. It doesn't prove that parts never overlap, nor that the layout takes the largest fitting choice, and metro.ts, its adapter, is not proven; tests check all three. → [`metro-map.ts:2408-2464`](https://github.com/githubnext/pdd-kit/blob/aeea373eaf790eaa1ae53537c0378b857e57162b/packages/core/src/progress/metro-map.ts#L2408-L2464)

**flow-layout: the flow chart's rules** *(assumed)*:
flow-rules.ts is proven in the `progressGraph` plan, gate justified with 61 proven and 19 refuted. flow-chart.ts, which puts the parts in rows, is tested, not proven. → [`flow-rules.ts:11-16`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/flow-rules.ts#L11-L16)

**compact-layout: the compact line and the switch rule** *(assumed)*:
compactDrawing, the compact rules and panelDrawing are proven in the `graphPanelRows` plan, whose reviews are closed: the gate was justified with 155 proven and 52 refuted. Row assembly in compact-drawing.ts is tested, not proven. → [`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

**watch-keys: the keys watch reads** *(assumed)*:
watchAction and missingTerminal are proven in the `pdd-kit tool progress watch` plan, whose trust gate passed. → [`watch-rules.ts:7-17`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/watch-rules.ts#L7-L17)

**status-panel: the model's fidelity to the panel** *(assumed)*:
The `progressPanel` plan's TLA+ model stands for progressPanel's selection, view switch, folds and reloads. A replay of the real Atomic and Pi handlers agreed with it on 126 traces. → [`view.ts:478-609`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/view.ts#L478-L609)

**The adapters** *(assumed)*:
render.ts's progressGroups, metro.ts, flow.ts, compact-drawing.ts and graph.ts read the record into the cores' values and write rows. They are tested, not proven: 477 Node tests of the progress drawings, panel and rules passed after the merge of 4aac2b35. → [`graph.ts:30-61`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/graph.ts#L30-L61)

**The flow chart** *(assumed)*:
flow-chart.ts puts the flow chart's parts in rows by the proven rules. Its contracts are kept as `// @` comments that LemmaScript doesn't read, and its proof continues on another branch. It checks that each number it hands a proven flow rule or marks.ts is a safe integer, as the class guard LF-3 asks. Tests check it at every width from 1 to 120 in both styles. → [`flow.ts:101`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/flow.ts#L101)

**The hosts** *(assumed)*:
Atomic's and Pi's TUI draws the panel's lines, measures their width and reports the terminal's rows; OpenCode and Claude Code show their dialogs and panes; a terminal draws each character in the columns the panel counts. → [`index.ts:79-94`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/apps/atomic-extension/index.ts#L79-L94)

**The agent's model** *(assumed)*:
An agent that relays show's output copies it unchanged, as its skill or command asks. → [`SKILL.md:9-17`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/apps/skills/.agent-only/pdd-graph/SKILL.md#L9-L17)

**How a viewer draws Mermaid** *(assumed)*:
GitHub or another viewer lays the chart out from its text. → [`graph.ts:53-61`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/graph.ts#L53-L61)

</details>
