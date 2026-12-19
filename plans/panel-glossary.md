[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Panel

**Recording**:
One entire row that opens, including its text, history and optional chat place. The model names two quick recordings `first` and `second`. It names the contracts step of a list with jump5 `contracts`.
_Avoid_: row number

**Key**:
A name the pointer uses. `Row` gives both quick recordings the key `quick`, and `contracts` the key `plan`. An answer's real key includes its index and title.
_Avoid_: recording

**Selection**:
The **key** under the pointer. `At` gives the positions of a key and `Point` picks its unique position. `Selection` compares positions before and after an event.
_Avoid_: highlighted line

**Preview**:
The card for the **recording** opened with Enter. `Preview` checks card identity and chat state. A ticket identifies one new loading card, not a key.
_Avoid_: current list

**Place**:
A link destination that the model represents by a **recording**. `Places` and `Linked` name first, second, answer, contracts and jump5. The second answer, answer2, has none. The contracts step holds jump5's entry, so it links to jump5's place. The steps old, plan and review and the other **moves back** have none.
_Avoid_: chat contents

**Cache**:
One pending ticket or finished result per serialized **recording**. `Latest` identifies the highest numbered job for that recording, not the last reply to arrive.
_Avoid_: latest reply

**Exit**:
The rule for pasting and closing. The model treats Escape and q alike. External disposal closes without a paste.
_Avoid_: going back

**View**:
How the panel shows the same rows: `checklist` or `graph`. /pdd-status opens on the checklist and /pdd-graph on the graph. `Other` gives the view g switches to.
_Avoid_: mode

**Move back**:
A row for one return to an earlier milestone, right after the milestone it left. The model names review's moves back `jump1` to `jump5`, oldest first. jump5 has a **place**. In Two, the approval's moves back to the plan are `back1` to `back5`. `Moves` holds them and the **folds**.
_Avoid_: jump, loop

**Fold**:
The row that stands for a milestone's older **moves back**, shown when it has more than three. The model names review's fold `fold` and the approval's fold in Two `fold2`, and `Folds` holds both. Enter adds a fold to the open folds, `expanded`, or removes it, and leaves the other fold as it was.
_Avoid_: +N earlier button

**Stale load**:
A load that finishes after a newer load was requested, as by an Enter on a **fold** or a Tab. It shows nothing: each load takes a request number when it starts, and only the newest shows what it read. The model's stale loads read the open folds of their time, `fold` open or folded once `opened` holds it, or a plan a Tab chose, held in `asked`. A load event is the newest load.
_Avoid_: old reply

## Checking

**Invariant**:
A rule that must hold in every case within the stated bounds.
_Avoid_: guarantee without bounds

**Test**:
One concrete example checked against a **formal model** or the running code.
_Avoid_: SPOT

**Formal spec**:
A contract on the code itself. This plan has no in-place proof.
_Avoid_: model

**Formal model**:
A hand translation into TLA+ that TLC checks instead of the TypeScript. A load reads one of the records, `Records`, and shows one of `Lists`, each record with its open folds. `Records` is a constant: MCStatusPanel reads eleven records and thirteen lists, and MCStatusPanelFolds reads the empty list, the answer, four moves back and Two. `MaxReads` bounds fresh linked openings.
_Avoid_: verified TypeScript

**Model checking**:
TLC examines the states reachable from the empty list in either **view**. `Events` gives the enabled events and `Step` gives the next state for each one.
_Avoid_: testing every real session

**PanelSelection, PanelPreview, PanelExit, PanelCache, PanelView, PanelFold, PanelReload and PanelOtherFolds**:
Checks of `Selection`, `Preview`, `Exit`, `Cache`, `View`, `Fold`, `Reload` and `OtherFolds` on every enabled event. `p` is the prior state, `e` the event and `q` the resulting state.
_Avoid_: compiler proofs

**TypeOK**:
A check on list membership, chat states, read stages, ticket bounds, pastes, the target of each nonempty cache entry, the **view**, the open folds and whether `fold` has been open.
_Avoid_: a check of all TypeScript types

**Differential test**:
A replay of observed outputs through the model. The replay infers hidden import and root steps from reader activity, not from instrumentation.
_Avoid_: proof of agreement on unseen executions

**PanelSelection, PanelPreview, PanelExit and PanelCache**:
Checks of `Selection`, `Preview`, `Exit` and `Cache` on every enabled event. `p` is the prior state, `e` the event and `q` the resulting state.
_Avoid_: compiler proofs

## Relationships

- One panel holds one list of zero to fifteen rows, one selection or none, one **view** and at most one open preview.
- One milestone shows its three most recent **moves back**. One **fold** stands for the older ones. Each fold opens and folds on its own.
- One load reads one record, the open folds and the chosen plan. Only the newest load shows them; a **stale load** shows nothing.
- One recording can have several reads. The standard check admits two fresh linked openings in total. The larger check admits three, and it did not finish in its 25-minute run.
- One event advances one callback or handles one input. No event must eventually occur.
- One panel holds one list of zero to three rows, one selection or none, and at most one open preview.
- One recording can have several reads. The standard check admits two fresh linked openings in total. The larger check admits three.

## Flagged ambiguities

- “Same decision” means the same key, not matching words after another decision moves it.
- In the panel cache, a newer search for the same recording supersedes an older search. Opening a different recording does not supersede it. OpenCode 1 has no such cache: each card gets a fresh read if linked.
- “Current” means the last load to finish. The model does not establish that the disk still holds that version.
- “Step” in the default selection after a reload means a row that is neither an answer nor a **move back**. A **fold** is a move back too.

## Trusted Computing Base

**Model fidelity** *(assumed)*:
One mounted panel receives decoded keys and arbitrary completed loads. Lists have unique keys. Names distinguish every recording. No keys arrive after disposal, and a load in flight can finish after it without changing anything. A load shows the folds it read before its last await. A **stale load** can follow any Enter on the fold, because any number of loads can be in flight. Only the lists with one fold have stale loads. MCStatusPanel doesn't read Two, so two folds are checked only with the empty list, the answer and four moves back. Tab has no event of its own: while a plan is shown it only starts a load of another plan, and while a quick check is shown it does nothing. The model states no fairness, so no check shows that a load eventually finishes. → [`StatusPanel.tla:1-159`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/models/tla/StatusPanel/StatusPanel.tla#L1-L159), [`view.ts:500-508`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/view.ts#L500-L508)

**Tab's next plan** *(assumed)*:
Each Tab moves one plan on from the plan the last Tab chose, even before the panel shows that plan. When that plan has left the record, Tab moves on from the plan shown. The model has no event for Tab, so no check covers a run of Tabs. Tests of the running panel check both cases. → [`view.ts:500-508`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/view.ts#L500-L508), [`progress.test.ts:553-570`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/test/progress.test.ts#L553-L570), [`progress.test.ts:572-595`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/test/progress.test.ts#L572-L595)

**List input** *(assumed)*:
File reads, parsing and ordering supply the modeled rows. The model merges the awaits before each completed load. It does not check file freshness. → [`view.ts:409-420`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/view.ts#L409-L420)

**Row construction** *(assumed)*:
The renderer assigns the right key and place to each row. A modeled list holds at most two answers, Mode with a place and Size without one. A **move back**'s key is `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`: the milestone it left, the recorded steps it went from and to, its time and how many identical moves came before it. A **fold**'s key is `fold:plan:<slug>:<milestone>`. The panel tells the two apart by the key's first word, never by text the record holds. So a move back keeps its key when a newer one folds it or the record gains other entries, and the model names each move back once, as jump1 to jump5 and back1 to back5. A step links to the place of its newest entry that has one. → [`render.ts:433-470`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/render.ts#L433-L470), [`render.ts:324-341`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/render.ts#L324-L341)

**Card and place** *(assumed)*:
Each uncached preview is a fresh object. A reader result changes only its chat. The model omits message text and marker discovery. → [`chat-preview.ts:49-80`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/chat-preview.ts#L49-L80)

**Asynchronous calls** *(assumed)*:
Import succeeds. Each job can settle once with a result or rejection. Reads may finish out of order or never finish. → [`view.ts:422-439`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/view.ts#L422-L439)

**Host and link formatting** *(assumed)*:
Atomic and Pi offer paste. p is the panel key paste, and Atomic and Pi read j, k, p, q, g and Tab in any form their terminals send. Callbacks return without reentry. The model omits scroll position, text width, redraw timing and return flags. It treats the link as a recording. → [`view.ts:457-524`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/view.ts#L457-L524)

**OpenCode 1 dialog callbacks** *(assumed)*:
The [synthetic host](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/opencode-plugin/test/status-dialog.test.ts#L31-L58) follows OpenCode 1.19.6. [Dismissal, clear and replacement](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/ui/dialog.tsx#L109-L165) call the outgoing dialog's close handler, and [confirmation](https://github.com/anomalyco/opencode/blob/f4e363c8295fa90a03dddc451882fffe8fbce357/packages/tui/src/ui/dialog-alert.tsx#L18-L50) runs before clear. The plugin host calls the registered cleanup on disposal. → [`tui-plugin.ts:310-321`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/opencode-plugin/tui-plugin.ts#L310-L321)

**Replay observations** *(assumed)*:
Synthetic stores, terminal methods and parsing of rendered rows stand in for real hosts. These tests check the handlers, not installed agents. → [`replay.mjs:77-272`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/models/tla/StatusPanel/crosscheck/replay.mjs#L77-L272)

</details>
