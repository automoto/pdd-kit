# `progressGroups`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/render/progress-groups.md) · [Invariants](../../../../../plans/packages/core/progress/render/progress-groups.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/render.ts) · [`progressGroups` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L283)

## Evidence

The quick branch returns immediately after setup. Only the plan path builds counted groups from Plan, Prove and Ship milestones.

## Proof strategy

Add arbitrary saved plans while keeping setup and active quick work fixed. The two groups should not change. Always appending plan stages would mix unrelated work into the quick check.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The caller supplies records and backend titles. Quick notes are escaped for display, but the entries behind a row can still contain original notes and chat claims.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)

The trust gate on graph-rules.ts, marks.ts and mermaid.ts with their test files (`pdd-kit tool lemmascript trust`) ended `justified`, with 184 proven and 76 refuted, after the fifth review round's fixes. Seven of seven hand mutants failed, 648 scoped tests passed and the class guards held. render.ts's `progressGroups`, the adapter that reads the record into `progressGroupsOf`, is tested, not proven.

## Evidence from the former /pdd-graph plans

The former graph-rules plan summarized:

- **What it does:** Works out the facts the checklist and every drawing show for a plan: each milestone's status, its moves back, and how often it was redone, repaired and tried. It also builds the groups and items both views draw, chooses the plan to show, and lists every move back for the Mermaid chart. LemmaScript checked each rule for every history.
- **Entrypoints:**
  - `milestoneStatus`: Gives the status that the checklist and the graph show for one milestone of a plan.
  - `isJump`: Says whether one entry of a plan's history moved the plan back to an earlier milestone.
  - `redoneCount`: Counts how many times a milestone was redone, for its "redone ×N" note.
  - `leftCount`: Counts the moves back out of a milestone, which decides whether the milestone shows any move-back rows.
  - `foldStart`: Gives the first entry whose move back out of a milestone is shown, so that older moves fold into one "+N earlier" row.
  - `repairCount`: Counts the repairs that the current round of proving made, for the "N repairs" note.
  - `lastTry`: Gives how many tries a finished review or security loop took, for its "N tries" note.
  - `/pdd-status`, `/pdd-graph`, `show`, `watch` → `progressGroupsOf`: Builds the groups and items that the checklist and every drawing show: the setup, then the inline check or the focused plan's Plan, Prove and Ship, each milestone with its fold and moves back.
  - `/pdd-status`, `/pdd-graph`, `show`, `watch` → `focusIndex`: Chooses the plan the person is most likely looking at, among the record's plans.
  - `show --format mermaid` → `allMoves`: Lists every move back the plan's history records, none folded, for the Mermaid chart.

`allMoves` moved to [`mermaidGraph`](../graph/mermaid-graph.md); the marks (`statusMarkOf`, `milestoneShortName`, `milestoneLabel`) moved here from the former graph-renderers plan.

## Helper contracts

The whole contract of each helper that states an invariant is in the plan's formal spec, and its invariants are folds there. A helper that states none has its contract below.

### Helper contracts from the former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan

- [`milestoneStatus`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L20-L30): Gives the status that the checklist and the graph show for one milestone of a plan. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 1.)
- [`isJump`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L36-L42): Says whether one entry of a plan's history moved the plan back to an earlier milestone. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 2.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`graph-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L36-L40)

  ```typescript
  //@ pure
  export function isJump(ms: number[], legal: boolean[], k: number): boolean {
    //@ type k nat
    // Note: the rule itself, so the counts' proofs and their callers can rely on it.
    //@ ensures \result <==> (k >= 1 && k < ms.length && k < legal.length && legal[k] === true && ms[k] < ms[k - 1])
  ```

- [`redoneCount`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L63-L78): Counts how many times a milestone was redone, for its "redone ×N" note. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 3.)
- [`leftCount`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L81-L96): Counts the moves back out of a milestone, which decides whether the milestone shows any move-back rows. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 4.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`graph-rules.ts:81-85`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L81-L85)

  ```typescript
  export function leftCount(ms: number[], legal: boolean[], m: number): number {
    //@ requires legal.length === ms.length
    //@ type k nat
    // Note: a call is the count itself, which foldStart's proof uses.
    //@ ensures \result === jumpsOutOf(ms, legal, m, ms.length)
  ```

- [`foldStart`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L102-L136): Gives the first entry whose move back out of a milestone is shown, so that older moves fold into one "+N earlier" row. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 5.)
- [`repairCount`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L171-L197): Counts the repairs that the current round of proving made, for the "N repairs" note. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 6.)
- [`lastTry`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L213-L228): Gives how many tries a finished review or security loop took, for its "N tries" note. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 7.)
- [`progressGroupsOf`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L942-L969): Builds the groups and items that the checklist and every drawing show: the setup, then the inline check or the focused plan's Plan, Prove and Ship, each milestone with its fold and moves back. Reached from `/pdd-status`, `/pdd-graph`, `show`, `watch`. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 8.)
- [`focusIndex`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L856-L866): Chooses the plan the person is most likely looking at, among the record's plans. Reached from `/pdd-status`, `/pdd-graph`, `show`, `watch`. (Former [`progressGroups`](../../../../../plans/packages/core/progress/render/progress-groups.md) plan, entrypoint 9.)

### Helper contracts from the former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan

- [`statusMarkOf`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L13-L18): Gives the mark the checklist and every drawing show for a status, in Unicode or in ASCII. Reached from `/pdd-status`, `/pdd-graph`, `show`, `watch`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 6.)
- [`milestoneShortName`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L27-L29): Gives the short name a drawing's station and a checklist move-back row use for a milestone. Reached from `/pdd-graph`, `show`, `watch`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 7.)
- [`milestoneLabel`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L43-L45): Gives the label the checklist's row shows for a milestone. Reached from `/pdd-status`, `/pdd-graph`, `show`, `watch`. (Former [`mermaidGraph`](../../../../../plans/packages/core/progress/graph/mermaid-graph.md) plan, entrypoint 8.)

## Review history

### Shared progress facts

#### Review findings and fixes

Two independent reviewers read the contracts and tried to break them, in five rounds. Each finding below is followed by its fix.

##### First review

- **`isJump` had no contract.** A changed body that made `isJump([], 0)` return true still passed. Fix: `isJump` now promises its rule exactly, with `<==>`.
- **The exported recursive helpers had no contracts, and three crashed on a negative count.** Fix: each helper stops at `n <= 0`, its count is a whole number from 0 up in the proof, and a comment says the code calls the loops instead.
- **The view could draw a move that the record's rules refuse,** such as `proved` back to `prove.implement`, which has the same milestones as an allowed move. Fix: the rules take `legal`, built from `transitionRefusal`, and a refused move is no move back. Two new tests show both cases.
- **A loop's tries ignored a restart:** tries 1, 2, 3, then 1, 2 showed "3 tries". Fix: `lastTry` returns the last recorded step's try, and its tests cover the restart.
- **A hand-edited history with a setup step drew a move back to milestone -1.** Fix: render.ts keeps only plan steps before it builds the arrays.
- **The milestone status tests ran the body, not the contract.** Deleting every `ensures` of `milestoneStatus` still passed. Fix: its four tests moved to graph-rules.test.ts, where they hold through the imported contract.
- **Six lines were outside the subset that LemmaScript translates faithfully,** so the repository's faithful-subset test failed. Fix: the reads and subtractions got explicit bounds, and the unstarted test names its -1 in a constant.
- **render.ts wrote 3 in place of `shownJumps` and computed the fold itself.** Fix: render.ts splits the moves around `foldStart`.

##### Second review

- **One reviewer approved, and its attack held.** It found every entrypoint's result fixed by its contract.
- **The other reviewer's attack held on the rules.** It compared them with an independent count over 335,923 histories and all 288 status inputs, and found no difference.
- **A restart that ends at try 1 showed no tries.** render.ts showed tries only above 1. Fix: render.ts shows "1 try" whenever the loop's step was recorded more than once.
- **The exported `roundStart` crashed on 25,000 entries.** Fix: none in the code. The helpers are documented as unused at run time, and the limit for a direct caller stays a known limit.
- **An open fold of one move read "fold the 1 earlier moves back".** Fix: it now reads "fold the earlier move back", and a test checks both forms.

##### Third review

- **`roundStart` had no contract of its own.** A changed body that returned 1 for an empty history, in place of 0, still passed. Fix: `roundStart` now promises that the round starts within the first `n` entries and the history, right after an entry in planning. Lean proves its two promises with `roundStart_le_size` and `roundStart_planning` in graph-rules.spec.lean. The changed body now fails its proof.
- **`roundStart`'s tests can't go through an import.** The gate refuses to import a function with a `//@ type nat` line, so its contract pins the out-of-range answer by itself.
- **The exported `roundStart` still crashes on 25,000 entries.** Fix: none in the code. Keeping the recursive helpers exported is an assumed decision, listed above, which you can override.
- **The renderer held.** The restarted "1 try", the refused move and a clock that went back all showed as they should.
- **The other reviewer approved, and its attack held.** Changing `< 5` to `< 6` in `roundStart` and `repairCount` passed the Node tests, but the trust gate refused it. Fix: the new test `spotCodeEntryIsNotPlanning` pins that an entry on writing the code and its proof isn't planning, so a repair before it still counts.
- **The plan said no test covers "1 try" after a restart.** Fix: the plan now shows the renderer's test of the tries note as a scenario.

##### Fourth review

- **One reviewer approved, and its attack held.** Its reference matched every one of 400 status inputs and 2,000 random histories.
- **The other reviewer found that an always-zero `roundStart` met its contract.** The real `roundStart([4], 1)` returns 1, so the contract allowed a wrong answer. Fix: the contract now fixes the one answer. No entry from the start up to `n` is in planning, and `n` outside 1 to the history's length gives 0. Lean proves the two new promises with `roundStart_after` and `roundStart_outside` in graph-rules.spec.lean.
- **Round 5 checked this fix.** The trust gate passed on graph-rules.ts with its test file, and both reviewers found the rules held.

##### Fifth review

- **Both reviewers found that the rules themselves held.** One matched an independent count over 10,000 histories. The other found no difference over all 400 status inputs and 5,000 random histories, and the trust gate passed with the test file.
- **Both found that a finished loop recorded once at a later try showed no tries.** A record with `plan.review` at try 4, then `plan.write`, showed only "done". render.ts counted the loop's entries, not the recorded try. Fix: render.ts shows the last try when it is above 1 or the step was recorded more than once. The test "a finished loop recorded once at a later try shows that try" covers it.
- **One reviewer found that a move back's key reused a history position across reloads.** Deleting the selected 12:04 move back moved the pointer to a different 12:06 move back. Fix: the key is `plan:<slug>:jump:<index>@<at>`, so a replaced entry can't pass its selection to another move. The test "a move back's key names its entry, so a record that replaces that entry never hands its selection to another move" covers it.
- **No reviewer has checked these two fixes.** They are in render.ts, not in graph-rules.ts. The panel's next review round checks them as fixes.

##### After round 5

These changes are in render.ts, the code that calls the rules. graph-rules.ts and its tests are unchanged. The panel's sixth and seventh review rounds checked them as fixes, where those rounds came after them.

- **The four-tries fix from round 5 held.** The sixth-round reviewer checked that a finished loop recorded once at try 4 shows "4 tries".
- **render.ts hands the rules only safe whole numbers as indices.** It checks each index before the call, and the class guard LF-3 passes. Both seventh-round reviewers checked it: LF-3's three tests passed.
- **A move back's key names its recorded steps.** The sixth-round reviewer found that the key `plan:<slug>:jump:<index>@<at>` still moved the selection on reload. A move replaced at the same place and time kept the key, and an entry added earlier changed it. The key then became `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, and a fold's key `fold:plan:<slug>:<milestone>`.
- **The seventh round checked that key in its earlier form.** One reviewer found it held. The other found that a move replaced at the same time still kept its key, and that a recorded time holding ":fold:" made Enter treat a move back as a fold. Fix: the key names the move's steps, and the panel tells folds from moves by the key's start. The test "a move back's key names its steps, so a different move at the same time never takes over its key, and no recorded time can make it a fold's" covers it. No reviewer has checked this last fix.
- **render.ts measures widths in terminal columns.** The sixth-round reviewer found that a selected title of wide characters lost its chat cue in the checklist, because widths counted characters. A seventh-round reviewer checked every width in render.ts and found that wide titles keep their cue in both views.

#### Added in the restructure: the groups, the focus and every move back: Review so far (five rounds, closed)

- **Gate:** the trust gate on graph-rules.ts, marks.ts and mermaid.ts was justified with 184 proven and 76 refuted after the fifth round's fixes; 7 of 7 hand mutants failed, 648 scoped tests passed and the class guards held.
- **Rounds 1 to 4** found self-equal helper contracts (now exact: `foldKey` and `isMoveKind` state their results), the reviewers' round not restarting after approval, refused moves starting a round, chat targets unpinned through the filtered history, lone surrogates reaching Lean, a duplicate plan slug trapping Tab, and a move's clock taken from the filtered index. Each fix has a proof test or a Node test.
- **Round 5 was the last;** its fixes weren't reviewed again.
