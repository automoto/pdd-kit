[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Plans and their history

**Milestone**:
One of a plan's eight stages, numbered 0 to 7: 0 intent, 1 contracts, 2 reviewers, 3 plan written, 4 you approve, 5 code and its proof, 6 security testing, 7 build and CI.
_Avoid_: phase, station, box

**Planning**:
The **milestones** 0 to 4. An **entry** in planning starts a new **round** of proving.
_Avoid_: plan stage

**History**:
The steps a plan recorded, in order. The rules read only its plan steps, as three parallel arrays: **ms**, **legal** and **repairs**.
_Avoid_: log, trail

**Entry**:
One recorded step of a **history**, named by its position from 0. In the history 0, 1, 2, 1, entry 3 is on **milestone** 1.
_Avoid_: row, record

**ms**:
The **milestone** of each **entry**, in order, such as `[0, 1, 2, 1]`. The caller reads each from step-rules.ts's `milestoneOf`.
_Avoid_: milestones array

**legal**:
For each **entry**, whether step-rules.ts's `transitionRefusal` allows the move into it from the entry before it. Entry 0 is always `true`.
_Avoid_: valid, allowed flags

**repairs**:
For each **entry**, whether its step is `prove.repair`, such as `[false, false, true]`.
_Avoid_: fix flags

**Move back**:
An **entry** that moves the plan to an earlier **milestone** than the entry before it, by an allowed move. In 0, 1, 2, 1, entry 3 is a move back from the reviewers to the contracts.
_Avoid_: jump, regression, return

**isJump**:
Whether **entry** `k` is a **move back**: `k` is at least 1 and inside both arrays, **legal** marks it, and its **milestone** is lower than entry `k - 1`'s.
_Avoid_: is move

**jumpsInto**:
How many of the first `n` **entries** are **moves back** into milestone `m`. In 0, 1, 2, 1, 2, 1, 0, `jumpsInto` for milestone 1 over all seven entries is 2.
_Avoid_: redo total

**jumpsOutOf**:
How many of the first `n` **entries** are **moves back** out of milestone `m`, from the entry before. In 0, 1, 2, 1, 2, 1, 0, `jumpsOutOf` for milestone 1 over all seven entries is 1.
_Avoid_: departures

**Redone**:
How often a **milestone** was done again: the **moves back** into it. The checklist shows it as "redone ×2".
_Avoid_: retried, reopened

**shownJumps**:
The number of **moves back** out of one **milestone** that are shown: 3.
_Avoid_: page size

**Fold**:
The one "+N earlier" row that holds a **milestone**'s older **moves back**, past the three most recent. Four moves back out of the reviewers show three moves and "+1 earlier".
_Avoid_: collapse, overflow

**Round**:
The **entries** after the last entry in **planning**. A changed contract sends the plan back to planning, so proving starts over.
_Avoid_: cycle, iteration

**roundStart**:
Where the current **round** starts among the first `n` **entries**: the entry after the last one in **planning**, or 0 when none is. For 5, 6, 1, 5, 6, it is 3. Its own contract fixes that one answer. The start comes right after an entry in planning, and no entry from the start up to `n` is in planning. When `n` is outside 1 to the history's length, the start is 0.
_Avoid_: round index

**repairsBetween**:
How many **entries** from `from` up to entry `n` are repairs. For repairs `[true, false, true]`, from 1 to 3 it is 1.
_Avoid_: repair total

**Loop**:
A **milestone** whose step can repeat with a numbered try: `plan.review` for the reviewers, `prove.attack` for security testing.
_Avoid_: retry block

**Try**:
The number a loop's step records, from 1. A loop that starts over records try 1 again.
_Avoid_: attempt, round

**flags**:
For each **entry**, whether its step is the **loop**'s step, such as `[false, true, true]`.
_Avoid_: loop mask

**tries**:
For each **entry**, the **try** its step recorded, 1 when it records none, such as `[1, 1, 2]`.
_Avoid_: attempt numbers

**lastTryIn**:
The **try** of the last of the first `n` **entries** that **flags** marks, or 0 when none is. For flags `[false, true, true]` and tries `[1, 1, 2]`, it is 2.
_Avoid_: max try

**MilestoneStatus**:
A **milestone**'s status in the checklist's words: `"done"`, `"now"`, `"to-do"` or `"stopped"`.
_Avoid_: state, colour

**at**:
The **milestone** of the plan's current step, or -1 when the plan has no step.
_Avoid_: current index

**finished**:
Whether the plan's current step finishes its **milestone**: `approved`, `proved` or `ship.done`.
_Avoid_: complete

**stopped**:
Whether the plan's current step is `blocked` or `failed`.
_Avoid_: halted, error

## Items and groups

**GroupItem**:
One row the checklist and every drawing show: a milestone, a move back, a fold, a backend's setup or the inline check. It holds its status, label, tries, key, recorded entries and counts. A field that doesn't apply holds "", 0 or -1.
_Avoid_: row, node

**ItemGroup**:
One group of **items**: Set up, Quick check, Plan, Prove or Ship, with its status, whether it counts its steps, how many are done of how many, and where its items start (`first`) and how many there are (`count`).
_Avoid_: stage block, section

**ItemGroups**:
The groups and all their items, in the order the checklist lists them.
_Avoid_: model, view data

**Fold key**:
The key that opens or shuts a milestone's **fold**: `fold:plan:<slug>:<milestone>`, such as `fold:plan:refunds:6`.
_Avoid_: expand key

**Move key**:
A **move back**'s key: `jump:plan:<slug>:<milestone>:<from step>><to step>@<time>#<n>`, where `<n>` counts the same move out of the same milestone before it. Two identical moves at one time get `#0` and `#1`.
_Avoid_: jump id

**expanded**:
The **fold keys** the person opened.
_Avoid_: open folds list

**origin**:
For each plan **entry**, its place in the whole history, quick-check and setup entries included, such as `[0, 2, 3]`.
_Avoid_: index map

**focus**:
The place of the focused plan among the record's plans, or -1 when no plan is focused.
_Avoid_: selection

**itemAt**:
Item `i` of a list of items, or an empty quick item past its end.
_Avoid_: get

**groupAt**:
Group `g` of a list of groups, or an empty group past its end.
_Avoid_: get

**itemsBetween**:
How many items milestones `from` up to `to` add: each its own item, its fold when it has one, and each **move back** it shows.
_Avoid_: item total

**foldedMoves**:
How many **moves back** out of a milestone fold into its "+N earlier" item: all but the three most recent, or 0.
_Avoid_: hidden moves

**shownMoves**:
How many **moves back** out of a milestone show: all of them when its fold is open, else the three most recent at most.
_Avoid_: visible moves

**atMilestone**:
How many of the first `n` **entries** are at a milestone.
_Avoid_: milestone count

**holdsEntry**:
Whether an item holds, at a given place in its `entries`, a given **entry**'s place in the whole history (**origin**).
_Avoid_: contains

**holdsNumber**:
Whether a list of numbers holds, at a given place, a given **entry**'s place in the whole history (**origin**).
_Avoid_: contains

**isMilestoneItem**:
Whether an item is a milestone's own: its status by **milestoneStatus**, its label, its tries in words, how often it was **redone**, the current **round**'s repairs on security testing, its key, and the blocked or failed step it stopped on.
_Avoid_: milestone check

**isFoldItem**:
Whether an item is a milestone's "+N earlier" item: done, how many moves it folds, its words ("2 earlier moves back" shut, "fold the 2 earlier moves back" open) and its **fold key**.
_Avoid_: fold check

**isMoveItem**:
Whether an item is the **move back** at a given **entry**: done, its target milestone, its time, its words ("back to the contracts") and its **move key**.
_Avoid_: move check

**isSetupItem**:
Whether an item is a backend's setup row: done with the backend's name once `setup.ready`, else now, saying what it is doing, with the key `setup:<backend>`.
_Avoid_: setup check

**isQuickItem**:
Whether an item is the inline check's row: now, with its note, and the key `quick`.
_Avoid_: quick check test

**isGroup**:
Whether a group has a given label, counting flag, first item and item count, with its status, done count and total from its steps.
_Avoid_: group check

**isMoveKind**:
Whether an item is a **move back** or a **fold**. A group leaves both out of its steps.
_Avoid_: non-step

**stepsFrom**:
How many of `n` items from `first` on are steps, not moves back or folds.
_Avoid_: step total

**statusFrom**:
How many of `n` items from `first` on are steps with a given status.
_Avoid_: status total

**groupStatus**:
A group's status from its steps': stopped when one stopped, done when all are, to do when none started, else now.
_Avoid_: group colour

**MoveOut**:
A **move back** as the Mermaid chart draws it: the milestone it left (`from`), the one it went back to (`to`), and its **entry**'s place in the whole history.
_Avoid_: edge

**jumpsBefore**:
How many of the first `n` **entries** are **moves back**. **allMoves** puts entry `k`'s move at this place.
_Avoid_: move index

**moveAt**:
Move `i` of a list of moves, or a move from -1 to -1 past its end.
_Avoid_: get

**ranks**:
Each plan's last plan step time as a whole number, larger for later, as render.ts's `timeRank` reads it. A time that doesn't read ranks lowest.
_Avoid_: timestamps

**moved**:
For each plan, whether it has a recorded plan step.
_Avoid_: active flags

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

**//@ ensures**:
What the function promises about `\result`, the value it returns, for every input that meets its `//@ requires`.
_Avoid_: postcondition

**//@ requires**:
What every caller must make true, such as `legal.length === ms.length`.
_Avoid_: precondition

**//@ pure**:
Marks a function that a contract may call. LemmaScript reads its body as its meaning.
_Avoid_: helper

**nat**:
A whole number from 0 up. `//@ type k nat` gives a counter this type in the proof.
_Avoid_: unsigned

**<==>**:
"exactly when": `a <==> b` holds when both are true or both are false.
_Avoid_: iff

**forall**:
A condition for every value: `forall(k: nat, … ==> ms[k] >= 5)` says that every entry `k` the condition picks is outside **planning**.
_Avoid_: for each

**==>**:
"if": `a ==> b` means that when `a` holds, `b` holds too.
_Avoid_: implies arrow

## Relationships

- A **history** has one **entry** per recorded plan step, and **ms**, **legal**, **repairs**, **flags** and **tries** each have one value per entry.
- A **move back** goes out of one **milestone** and into one earlier milestone, so it adds 1 to **jumpsOutOf** for the first and 1 to **jumpsInto** for the second.
- A **milestone** has at most one **fold**, holding every **move back** out of it except the **shownJumps** most recent.
- A plan has one current **round**, and **repairCount** counts the repairs inside it.
- The checklist and the graph read the same items from render.ts's `progressGroups`, so they show the same statuses and counts.
- **ItemGroups** has one **ItemGroup** per group shown and one **GroupItem** per row, and each group's items are `count` items from `first` on.
- A milestone adds one own item, at most one **fold** and one item per **move back** it shows.
- **allMoves** has one **MoveOut** per **move back** of the history, folded ones included.

## Flagged ambiguities

- "Jump" in the code and "move back" in the views name the same thing. Settled: this plan says **move back**, and the code's names keep `jump`.
- "Tries" while a loop runs and "tries" after it finishes differ. While it runs, the checklist shows "try 2 of 10" from the plan's current step. After it finishes, it shows **lastTry**'s count.
- "Redone" counts moves back into a milestone, not out of it. A milestone the plan left by a move back isn't redone by that move.
- The rules read moves between consecutive plan entries. A setup or quick-check step that a hand-edited history holds is left out first, so the entries on either side of it count as consecutive.
- The spec's note "loop counts equal what the history records" covers the finished count only. A history that skips the loop in a later round still shows the earlier round's tries.

## Trusted Computing Base

**lsc-translation** *(assumed)*:
LemmaScript's translator writes Lean that means what the TypeScript means. Nothing checks this translation. The Node tests run the same tests on the TypeScript. → [`graph-rules.ts:20-228`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L20-L228)

**Numbers are whole numbers** *(assumed)*:
The proofs read each `number` as a whole number of any size. The code adds 1 to counts and subtracts from positions, and these stay exact while an array is shorter than 2^53 entries. → [`graph-rules.ts:63-136`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L63-L136)

**Plain data** *(assumed)*:
The arrays the rules read from their callers are plain data of their declared types, with no getters, setters or proxies. The JavaScript standard library is unchanged. The checker checks this only inside graph-rules.ts. → [`graph-rules.ts:20-228`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L20-L228)

**The caller in render.ts** *(assumed)*:
`progressGroups` reads the record and calls **progressGroupsOf**. The record reader, `parseRecord` in progress-record.ts, keeps only the last plan of each slug and the last setup of each backend, as the record's writer does, so no two plans share a slug and no two setup rows share a key. `progressGroups` keeps only plan steps (`isPlanStep`), and hands the rules only safe whole numbers as indices. It passes slugs, backends and times through `leanText`, so two different texts stay different and no lone surrogate reaches the rules. A plan whose tries aren't safe whole numbers is drawn as no plan, and the setup stays. `focusPlan` ranks each plan's last plan step by `timeRank` and calls **focusIndex**. Widths count in terminal columns. This adapter is tested, not proven. → [`render.ts:109-151`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/render.ts#L109-L151), [`render.ts:346-394`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/render.ts#L346-L394)

**The record's rules in step-rules.ts** *(assumed)*:
`milestoneOf` gives each plan step its milestone from 0 to 7, `transitionRefusal` returns "" for an allowed move, and `isPlanStep` names the plan's steps. Their own LemmaScript unit proves them. → [`step-rules.ts:77-79`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/step-rules.ts#L77-L79), [`step-rules.ts:147-150`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/step-rules.ts#L147-L150)

**The recursive helpers** *(assumed)*:
`jumpsInto`, `jumpsOutOf`, `roundStart`, `repairsBetween` and `lastTryIn` say what the contracts mean, and the code never calls them at run time. They recurse once per entry, so a direct caller with 25,000 or more entries can run out of stack. They stay exported because tsconfig's `noUnusedLocals` refuses a function that only `//@` comments use, and LemmaScript 0.6.19 has no proof-only functions. → [`graph-rules.ts:230-231`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L230-L231)

</details>
