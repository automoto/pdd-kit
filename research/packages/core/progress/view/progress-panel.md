# `progressPanel`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/view/progress-panel.md) · [Invariants](../../../../../plans/packages/core/progress/view/progress-panel.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/view.ts) · [`progressPanel` at the reference revision](https://github.com/githubnext/pdd-kit/blob/1f7cfc384030343a4a4873797e3337fc356efff2/packages/core/src/progress/view.ts#L250-L352)

## Evidence

The original plan singles out this case: A step appears above the selected answer.

Opening the same step twice starts two file-list requests. Only the current opening's latest request may update the files or their evidence. A refresh keeps the selected file by path and anchor if it survives. An editor command uses the file and line visible at the keypress, even if the user presses Esc before the editor starts.

The [file preview model](../../../../../packages/core/src/progress/FilePreview.model/FilePreview.tla) explores two steps, three list requests, two file reads and one editor keypress. It covers refreshes, failed reads, late replies and disposal. The [replay](../../../../../packages/core/src/progress/FilePreview.model/crosscheck/replay.mjs) controls when real reads return and compares the panel and editor arguments after each event. The model assumes a fixed anchor per path. It does not cover chat, layout, switching projects or the editor process.

## Proof strategy

Interleave two opens, a reload and completions in both orders. Compare row keys, current preview and per-record cache rather than row positions.

Compare each [model property](../../../../../plans/packages/core/progress/view/progress-panel.md#formal-model) with the implementation events and bounds below.

**Trust boundary:** Keep a surviving selection. A stale read must not replace a newer preview.

[Status Panel scope and limits](../../../../panel-selection.md) · [PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../status-chat-links.md) · [Chat sources by agent](../agent-observations.md) · [StatusPanel correspondence](../../../../preview-ownership-model.md) · [Status Panel terms](../../../../../plans/panel-glossary.md)

Related operations: [`Atomic /pdd-status`](../../../../apps/atomic-extension/pdd-status.md), [`OpenCode /pdd-status`](../../../../apps/opencode-plugin/tui-plugin/status-dialog.md).

TLC checks the bounded StatusPanel model (MCStatusPanel, MCStatusPanelFolds and MCStatusPanelTabs). A replay of the real Atomic and Pi handlers against the model agreed on 126 traces. The stress configuration MaxReads3 did not run, and the model states no liveness.

## Evidence from the former /pdd-graph plans

The former status-panel plan summarized:

- **What it does:** Shows the selected step, move back or answer in the checklist or the graph while the list changes and chat reads finish. TLC checks a bounded model, not the TypeScript.
- **Entrypoints:**
  - `progressPanel(cwd, host)` → `progressPanel`: The panel lets you choose a row, open its preview or its earlier moves back, switch between the checklist and the graph, go back or paste its link.
  - `Atomic /pdd-status`, `Pi /pdd-status` → `pddKit`, `pddKit`: Both commands open the panel over the chat when the session has a terminal interface.
  - `Atomic /pdd-graph`, `Pi /pdd-graph` → `pddKit`, `pddKit`: Both commands open the same panel on the graph over the chat when the session has a terminal interface.
  - `OpenCode 1 /pdd-status` → `registerStatusDialog`: The command lists recorded steps and answers, shows the selected card and returns to the list on confirmation.

Its model and invariants here supersede this page's earlier text of the same four invariants: the model gained the view switch, the move-back rows and two folds, and the trace replay grew from 111 to 124 traces.

## Review history

### Status panel

#### Round 3 of review

A reviewer showed that the model let a load finish with the folded list after Enter on the fold, with every rule passing. The model now ties each load to the folds it read, and the new rule checks that the load that Enter starts shows the older moves. The reviewer also found that every move back was unlinked, while the real panel opens and pastes a linked one. The model and the replay now include jump5 with a place.

- **Stress check unchecked:** the larger check, `stress/MaxReads3.cfg`, with three fresh linked openings, did not finish this round. A 25-minute timeout stopped it on a loaded machine. Its result is unknown.
- **Liveness not checked:** the model states no fairness. No check shows that the load Enter on the fold starts eventually finishes, or that any read does.

#### Round 4 of review

- **Model header out of date:** the replay failed because the model's header named `view.ts:383-510`, and `progressPanel` had moved to `393-520`. Every `src:` line still matched. The header now names the lines where `progressPanel` is, and the replay checks the header and every `src:` line.
- **Cues that didn't match the action:** a +N earlier fold said "chat" although Enter only opens it, and the graph's selected row hid "chat" on a move back with a place. The fold no longer says "chat". The graph's selected row says "chat" when the selected item has a place, as the checklist does.
- **Idle checklist cue:** an empty checklist hid "g graph", while the empty graph named "g checklist". A fix in round 5 makes both views name the other view's key when nothing can be chosen, and the replay checks it.

#### Round 5 of review

- **A replaced move back passed its selection on:** deleting the selected 12:04 move back from the record moved the pointer to the 12:06 move back, not to the default step. A move back's key used its place in the history, so another move back took it. A move back's key is now `plan:<slug>:jump:<index>@<at>`, which names its entry. The model names each move back on its own, so it needed no change.
- **One fold in the model:** the real panel keeps two milestones' folds open at once, but the model had one fold. A mutant that closed the prior fold when Enter opened the next passed TLC and the stories. The model now has a list, Two, with a second fold, `fold2`. A new rule says Enter on one fold leaves every other fold as it was. MCStatusPanelFolds checks it, the stories open both folds, and a refuted test claims that opening `fold` closes `fold2`. The replay opens both folds in Atomic and Pi and then selects `back1`, which only a still-open `fold2` shows. The mutant now fails the fold check, the stories and the replay.
- **Tab during a quick check:** with two plans and a quick check shown, Tab returned true and changed nothing. Tab is now not taken while a quick check is shown.
- **Two folds are checked in a smaller configuration:** reading Two in MCStatusPanel grew it from 2.0 million to 9.1 million states. So `Records` is a constant. MCStatusPanel reads the ten records it read before, and MCStatusPanelFolds reads the empty list, the answer, four moves back and Two, in 134,584 states. Two folds are not checked together with the quick recordings or the linked move back.
- **Stale loads only for one fold:** the model has stale loads only for the lists with one fold. They show `fold` open or folded once Enter has opened it. A load in flight across an Enter on `fold2` is not modelled.
- **Superseded loads are dropped:** Copilot's review of #684 found that a Tab's load could finish after a newer Tab's and show the plan the panel had moved past. Each load now takes a request number, and one that finishes after a newer load was requested shows nothing. The model's stale loads now show nothing, Tab is an event that chooses the next plan, and `MCStatusPanelTabs` checks three plans with five records in 201,456 states. With the request check turned off, `negative/RefutedPanelSupersededLoad.cfg` finds a counterexample in three steps. The model names each plan's rows alike, so it claims nothing about the selection after a load of another plan. MCStatusPanel checked 2,047,540 states and MCStatusPanelFolds 127,912. The replay now checks rapid Tabs and wraparound on both hosts. Each plan has one step. The replay reads the plan name from the heading after each load. A stale reply must leave the entire model state unchanged, including the next plan choice.
- **Still unchecked:** the larger check, `stress/MaxReads3.cfg`, did not run this round. The model states no fairness, so no check shows that a load or a read eventually finishes.

#### Round 6 of review

- **A move back passed its selection to another one:** two revisions that replaced a move back at the same index and time gave both the same key, so the pointer moved to a different move back. Inserting an earlier entry changed the key of a move back that hadn't changed. A move back's key is now `plan:<slug>:jump:<milestone>><to>@<at>#<n>`: the milestone it left, the one it went back to, its time and how many identical moves came before it. The model names each move back once and keeps its name across reloads. The new key keeps that assumption true for the records the model and the replay use.
- **Two quick Tabs moved one plan on:** two Tabs before either load finished both returned true, but the panel moved on once, because each Tab started from the plan last shown. Each Tab now moves on from the plan the last Tab chose. The model now tracks the chosen plan separately from the one on screen.
- **The first answer was not checked:** the model had one answer, so a mutant that selected the last row when no step remained passed every check. The model now has a second answer, Size, without a place, and the selection rule requires the first row when only answers and moves back remain. A test and a refuted test cover it, and the mutant fails MCStatusPanel and the stories.
- **Loads after closing:** the model never let a load finish after the panel closed, so the code's closed guard went unchecked, and the selection rule required a load to change the rows even then. A load in flight can now finish after disposal, and the selection rule keeps the rows and the selection while the panel is closed. A test and a refuted test cover it, and a mutant without the guard fails MCStatusPanel and the stories.
- **Other fixes in the code:** the panel measures text in terminal columns, so a linked row keeps its "chat" cue with wide characters. One blank line comes before the record note. Atomic and Pi read the Kitty forms of g and Tab.
- **Row count:** the plan said a list holds zero to eight rows. Two holds up to fifteen, and the plan now says so.
- **Still unchecked:** the larger check, `stress/MaxReads3.cfg`, did not run this round. The model states no fairness, so no check shows that a load or a read eventually finishes.

#### Round 7 of review

This was the panel's fifth and last allowed review round. Neither reviewer approved, and no round had both reviewers approve. The fixes below are tested and checked, but no reviewer has reviewed them.

- **A replaced move back passed its selection on (first reviewer):** replacing a selected move from plan.review to plan.spec with one to plan.check at the same time reused its key. Inserting such a move before the original changed the original's count and also took its selection. A move back's key is now `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, which names the recorded steps it went from and to.
- **Enter mistook a move back for a fold (first reviewer):** the panel looked for `:fold:` anywhere in a key, so a record whose time held that text made a move back act as a fold. A fold's key is now `fold:plan:<slug>:<milestone>`, and the panel tells the two apart by the key's first word.
- **An unlinked preview could show another row's chat (second reviewer):** a mutant that gave an unlinked preview the next job's ticket passed every check, so another row's read could mark it found. The spec now requires ticket 0 on an unlinked preview, and Escape clears the card to no chat and ticket 0. RejectWrongSteps rejects the wrong step, and the mutant now fails MCStatusPanel and MCStatusPanelFolds.
- **A read could stop at its root step (second reviewer):** a mutant that ended every read at its root step passed MCStatusPanelFolds. Cache now requires a root step to move its job to the read. RejectWrongSteps rejects the wrong step, and the mutant now fails both configurations.
- **Tab after the chosen plan left the record (second reviewer):** after Tab chose a plan that then left the record, the next Tab stayed on the plan shown. Tab now moves on from the plan shown when its last choice is gone. A test of the running panel checks it.
- **Other keys in Kitty form (second reviewer):** Atomic and Pi now read j, k, p and q through their key matcher, and p is the panel key paste.

What stays unchecked:

- The larger check, `stress/MaxReads3.cfg`, did not finish in round 3 and has not run since.
- Liveness: the model states no fairness, so no check shows that a load or a read eventually finishes.
- Two folds are checked only in MCStatusPanelFolds, not together with the quick recordings or the linked move back.
- The model checks stale loads for plan lists with zero or one fold, not two.
- The model keeps the list of plans fixed. A separate test covers Tab after the chosen plan leaves the record.

Still open: an answered question without a link previews as "This step was recorded before pdd-kit kept links to the chat." It says step although the row is an answered question. The words come from `placeChat` in `chat-preview.ts`, which /pdd-status shares.
