Status: draft

# `progressGroups` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Groups setup, plan milestones or a quick check into stages with status marks and recorded entries.
- **Entrypoints:**
  - `progressGroups`, `milestoneStatus`, `redoneCount`, `foldStart`, `repairCount`, `lastTry`, `progressGroupsOf`, `focusIndex`, `statusMarkOf`, `milestoneShortName`, `milestoneLabel`: Groups setup, plan milestones or a quick check into stages with status marks and recorded entries.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/render/progress-groups.md) · [Proof strategy](../../../../../research/packages/core/progress/render/progress-groups.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/render.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The caller supplies records and backend titles. Quick notes are escaped for display, but the entries behind a row can still contain original notes and chat claims.

**Boundary case:** Given a ready Verus setup, a refunds plan at approved and an active quick.checking entry with note 'sum', progressGroups builds the stages with title Verus for verus. The required outcome: only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related /pdd-graph operations: [`progressGraph`](../graph/progress-graph.md), [`mermaidGraph`](../graph/mermaid-graph.md), [`graphPanelRows`](../view/graph-panel-rows.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

### Shared progress facts, from the former graph-rules plan

Round 5, the last allowed review round for this unit, is done. No round had both reviewers approve the plan. In round 5 both reviewers found the rules themselves held, and both found faults in render.ts, the code that calls them. Those fixes are in the caller code, and tests cover them, but no reviewer has checked them again. The panel's next review round checks them as fixes.

#### Intent review: the question for you

- **Does this plan match what you meant?** Not answered yet.

It covers the shared facts every view shows, proven with LemmaScript for every history:

- **Behavior:** each milestone's status; its moves back, how often it was redone, repaired and tried; the groups and items the checklist and every drawing show (`progressGroupsOf`); the plan in focus (`focusIndex`); and every move back for the Mermaid chart (`allMoves`).
- **Conditions:** only plan steps count, a move counts only when `transitionRefusal` allows it, and a loop's tries count only its current round.
- **Scope:** graph-rules.ts. render.ts's `progressGroups`, which reads the record into these rules, is tested, not proven.
- **Trust limits:** no clause says a drawing shows these items; tests check that in each drawing's adapter.

Answer with one of:

- **Matches my intent**
- **Change the intent**: name the promise to change.
- **Explain or simplify**: another example or a diagram, with the same promises.
- **Review the formal spec**

You chose to give one intent review, on these restructured plans. Start with the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan: it lists the seven entrypoints, says for each what is proven, modelled, tested only and trusted, and names the unit plans below it. Your answer goes in this Decisions section; the plan stays a draft until then.

#### Assumed decisions

These calls were made while nobody could answer. Each one is an assumption you can override.

##### How the rules were made

- **Code and contracts together:** the rules' code was written with its contracts, before anyone approved a plan, because the run had to go on unattended. Two independent reviewers then read the contracts and tried to break them, and the contracts changed after their findings, as listed below.
- **Tests from the intent alone:** the first 14 tests of the rules were written from the intent by a writer who never saw the contracts.
- **The per-unit gate proves the unit:** `pdd-kit tool lemmascript ready` fails in this repository, because `scripts/tools/lean/smoke` has a lakefile and no `lean-toolchain`. The trust gate for graph-rules.ts proves the unit. The ready check's failure is a fault in the repository, not in these rules.
- **No merge to main:** the work is on the branch `feat/pdd-graph`, in a draft pull request, because of the code freeze.

##### What the rules count

- **Inputs are plain arrays the panel already has:** each plan entry's milestone (`milestoneOf`), whether the move into it is allowed (`transitionRefusal` returns ""), and whether it is a repair. Only plan steps count. A setup or quick-check step in a hand-edited history is left out.
- **Only an allowed move is a move back:** a move counts only when `transitionRefusal` allows it. Otherwise a record edited by hand could draw an impossible move, such as from `proved` back to `prove.implement`.
- **"Redone ×N" counts moves back into the milestone.** Moves back out of it don't count.
- **Repairs count from the last entry in planning:** the "N repairs" note counts the `prove.repair` entries after the last entry on milestones 0 to 4, as the spec's data model says.
- **A finished loop's tries come from its last recorded step:** "N tries" is the try of the loop's last step, so a round that started over counts its own tries, not its longest.
- **A finished loop shows its last try when it says something:** render.ts shows the last try when it is above 1, or when the loop's step was recorded more than once, so a restart that ends at try 1 shows "1 try". A single clean review at try 1 shows no tries note. Tests in progress-render.test.ts cover each case.
- **A history that skips the loop in a later round keeps the earlier round's tries.** The rule reads the last recorded step of the loop in the whole history.
- **Three moves back show, and older ones fold:** a milestone shows its three most recent moves back. The older ones fold into one "+N earlier" row. The proven `foldStart` decides where the fold ends, and render.ts splits the moves around it.
- **The recursive helpers stay exported but unused at run time:** `jumpsInto`, `jumpsOutOf`, `roundStart`, `repairsBetween` and `lastTryIn` say what the contracts mean. They stay exported, with a comment that the code calls the loops instead. The tsconfig setting `noUnusedLocals` refuses a function that only `//@` comments use. LemmaScript 0.6.19 has no proof-only functions: a contract may call only a `//@ pure` function, and a pure function can't loop. Each stops at `n <= 0`, so a negative count can't recurse forever. A direct caller with 25,000 or more entries can still run out of stack. This is a known limit.
- **Checklist words join with commas:** extras follow the status words with commas, as the checklist already does: "done, redone ×2" and "now, try 1 of 10, 2 repairs". The spec's sketch used "·". A move-back row reads "↩ back to the contracts   14:02", in UTC hours and minutes, as chat previews show times.

#### Promises left to the caller

The spec's first promise, that both views show the same items, isn't a rule of graph-rules.ts. Both views read render.ts's `progressGroups`, and tests check that each drawing shows its items once, in that order. The plan lists render.ts in its Trusted Computing Base.

#### Added in the restructure: the groups, the focus and every move back

`progressGroupsOf`, `focusIndex` and `allMoves` joined graph-rules.ts in the renderer rewrite. The plan now shows them as entrypoints 8 to 10. These calls were made while nobody could answer; each is an assumption you can override.

##### Assumed decisions

- **The groups core lives in graph-rules.ts:** another file can't import graph-rules' counts as proven, because their contracts name helpers with `//@ type nat` parameters that LemmaScript 0.6.19 can't carry into an importing file. render.ts keeps a thin adapter that flattens the record.
- **Where the spec's Mermaid sample and the code disagreed, the code follows the spec:** a loop's tries count only the current round. The reviewers' round starts where the plan last went from proving, or from approval, back into planning by an allowed move. A refused move starts no round. This reversed an earlier choice that a restarted loop shows its tries.
- **One policy for unsafe input:** unsafe tries, an unsafe recorded try, or a slug or time holding a lone surrogate drop the plan and keep the setup. Displayed titles and notes get U+FFFD. Times, slugs and backends reach the rules through `leanText`, so two texts stay apart.
- **The last record wins:** two plans with one slug keep the last, and two setup entries for one backend keep the last, as the record's writer does.
- **The focus by time:** `focusPlan` ranks plans by their last plan step's time as a whole number; a time that doesn't read ranks lowest. Only plan steps move a plan.
- **A move back's key** is `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, and a fold's `fold:plan:<slug>:<milestone>`. Both are proven in `moveItems`'s contract.
- **allMoves's contract names its promise:** its comment was a note; the restructure made it the sentence of its invariant, a comment-only change.

### Marks, from the former graph-renderers plan

The marks' decisions are with the Mermaid chart's on [`mermaidGraph`](../graph/mermaid-graph.md#decisions).

# Entrypoints

## 1. [`progressGroups`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/render.ts#L283), [`milestoneStatus`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L20-L30), [`redoneCount`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L63-L78), [`foldStart`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L102-L136), [`repairCount`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L171-L197), [`lastTry`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L213-L228), [`progressGroupsOf`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L942-L969), [`focusIndex`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L856-L866), [`statusMarkOf`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L13-L18), [`milestoneShortName`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L27-L29), [`milestoneLabel`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L43-L45)

- **Description:** Groups setup, plan milestones or a quick check into stages with status marks and recorded entries.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`graph-rules.ts:20-25`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L20-L25)

```typescript
export function milestoneStatus(index: number, at: number, finished: boolean, stopped: boolean): MilestoneStatus {
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures \result === "done" <==> (index < at || (index === at && finished))
  //@ ensures \result === "to-do" <==> index > at
  //@ ensures \result === "stopped" <==> (index === at && !finished && stopped)
  //@ ensures \result === "now" <==> (index === at && !finished && !stopped)
```

[`graph-rules.ts:63-67`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L63-L67)

```typescript
export function redoneCount(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  // A milestone counts once as redone for each move back into it that the history records
  //@ ensures \result === jumpsInto(ms, legal, m, ms.length)
```

[`graph-rules.ts:102-111`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L102-L111)

```typescript
export function foldStart(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  //@ type start nat
  //@ type \result nat
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures \result <= ms.length
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) - jumpsOutOf(ms, legal, m, \result) === (jumpsOutOf(ms, legal, m, ms.length) < shownJumps ? jumpsOutOf(ms, legal, m, ms.length) : shownJumps)
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) <= shownJumps ==> \result === 0
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) > shownJumps ==> (\result >= 1 && \result < ms.length && isJump(ms, legal, \result) && ms[\result - 1] === m)
```

[`graph-rules.ts:171-177`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L171-L177)

```typescript
export function repairCount(ms: number[], repairs: boolean[]): number {
  //@ requires repairs.length === ms.length
  //@ type i nat
  //@ type start nat
  //@ type k nat
  // The repair count covers only the repairs since the plan last went back into planning
  //@ ensures \result === repairsBetween(repairs, roundStart(ms, ms.length), ms.length)
```

[`graph-rules.ts:213-217`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L213-L217)

```typescript
export function lastTry(flags: boolean[], tries: number[]): number {
  //@ requires tries.length === flags.length
  //@ type k nat
  // A finished loop took as many tries as its last recorded step's try
  //@ ensures \result === lastTryIn(flags, tries, flags.length)
```

[`graph-rules.ts:942-969`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L942-L969)

```typescript
export function progressGroupsOf(titles: string[], setupSteps: string[], backends: string[], quickShown: boolean, quickLabel: string, focus: number,
  slug: string, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], steps: string[], ats: string[], origin: number[],
  expanded: string[]): ItemGroups {
  //@ requires setupSteps.length === titles.length && backends.length === titles.length
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length
  //@ requires steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type s nat
  //@ type p nat
  // The groups are Set up when there is setup, then the inline check, or Plan, Prove and Ship when a plan is focused, and nothing more
  //@ ensures \result.groups.length === (titles.length > 0 ? 1 : 0) + (quickShown ? 1 : (focus >= 0 ? 3 : 0))
  //@ ensures titles.length > 0 ==> isGroup(groupAt(\result.groups, 0), "Set up", false, \result.items.slice(0, titles.length), 0)
  //@ ensures quickShown ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Quick check", false, \result.items.slice(titles.length, titles.length + 1), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Plan", true, \result.items.slice(titles.length, titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5)), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 2 : 1), "Prove", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5))
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 3 : 2), "Ship", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7) + itemsBetween(ms, legal, slug, expanded, 7, 8)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7))
  // Note: the items are the setup's, then the inline check's or the plan's, and nothing more.
  //@ ensures \result.items.length === titles.length + (quickShown ? 1 : (focus >= 0 ? itemsBetween(ms, legal, slug, expanded, 0, 8) : 0))
  //@ ensures forall(s: nat, s < titles.length ==> isSetupItem(itemAt(\result.items, s), titles[s], setupSteps[s], backends[s], s))
  //@ ensures quickShown ==> isQuickItem(itemAt(\result.items, titles.length), quickLabel)
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8) ==> isMilestoneItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
  // Note: each milestone's recorded steps, each entry at it in order.
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k < ms.length && ms[k] === i) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), atMilestone(ms, i, k), origin, k)))
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8 && foldedMoves(ms, legal, i) > 0) ==> isFoldItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), slug, i, expanded.includes(foldKey(slug, i)), foldedMoves(ms, legal, i)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && jumpsOutOf(ms, legal, i, k) < foldedMoves(ms, legal, i)) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), jumpsOutOf(ms, legal, i, k), origin, k)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && (expanded.includes(foldKey(slug, i)) || jumpsOutOf(ms, legal, i, k) >= foldedMoves(ms, legal, i))) ==> isMoveItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1 + (foldedMoves(ms, legal, i) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, i, k) - (expanded.includes(foldKey(slug, i)) ? 0 : foldedMoves(ms, legal, i))), slug, i, k, ms, legal, steps, ats, origin)))
```

[`graph-rules.ts:856-866`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L856-L866)

```typescript
export function focusIndex(activeKind: string, activeSlug: string, slugs: string[], ranks: number[], moved: boolean[]): number {
  //@ requires ranks.length === slugs.length && moved.length === slugs.length
  //@ type k nat
  //@ type p nat
  // The focused plan is the active one, else the one that moved last, else the first
  //@ ensures -1 <= \result && \result < slugs.length
  //@ ensures activeKind === "plan" ==> (\result === -1 ? forall(j: nat, j < slugs.length ==> slugs[j] !== activeSlug) : (slugs[\result] === activeSlug && forall(j: nat, j < \result ==> slugs[j] !== activeSlug)))
  //@ ensures activeKind !== "plan" ==> (\result === -1 <==> slugs.length === 0)
  //@ ensures activeKind !== "plan" && \result >= 0 && !moved[\result] ==> forall(j: nat, j < slugs.length ==> !moved[j])
  //@ ensures activeKind !== "plan" && \result >= 0 && !moved[\result] ==> \result === 0
  //@ ensures activeKind !== "plan" && \result >= 0 && moved[\result] ==> forall(j: nat, j < slugs.length && moved[j] ==> !(ranks[\result] < ranks[j]) && (j < \result ==> ranks[j] < ranks[\result]))
```

[`marks.ts:13-18`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L13-L18)

```typescript
export function statusMarkOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has a mark of its own, in Unicode and in ASCII
  //@ ensures status === "done" ==> \result === (ascii ? "[x]" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "[>]" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "[ ]" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "[!]" : "✗")
```

[`marks.ts:27-29`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L27-L29)

```typescript
export function milestoneShortName(index: number): string {
  // Each of the eight milestones has its short name, in the order a plan goes through them
  //@ ensures \result === (index === 0 ? "intent" : index === 1 ? "contracts" : index === 2 ? "reviewers" : index === 3 ? "plan" : index === 4 ? "approval" : index === 5 ? "code+proof" : index === 6 ? "security" : index === 7 ? "ship" : "")
```

[`marks.ts:43-45`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L43-L45)

```typescript
export function milestoneLabel(index: number): string {
  // Each of the eight milestones has its label, in the order a plan goes through them
  //@ ensures \result === (index === 0 ? "What it should do, and how to check it" : index === 1 ? "Contracts written and checked" : index === 2 ? "Reviewers agree with the contracts" : index === 3 ? "Plan written for you to read" : index === 4 ? "You approve the plan" : index === 5 ? "Code and its proof" : index === 6 ? "Proof passes security testing" : index === 7 ? "Build and CI check the proof" : "")
```

</details>

### Invariants

<details>
<summary>An active quick check with a quick record replaces the plan stages but keeps any setup group first; neither group carries milestone totals.</summary>

```mermaid
flowchart LR
    before["a ready Verus setup, a refunds plan at approved and an active quick.checking entry with note &#x27;sum&#x27;"] --> call["progressGroups builds the stages with title Verus for verus"] --> result["only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts"]
```

**Caption:** An active quick check with a quick record replaces the plan stages but keeps any setup group first; neither group carries milestone totals.

**Tests**

<details>
<summary>Scenario: only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts</summary>

```gherkin
@integration @planned
Scenario: only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts
  Given a ready Verus setup, a refunds plan at approved and an active quick.checking entry with note 'sum'
  When progressGroups builds the stages with title Verus for verus
  Then only Set up and Quick check appear in that order, with Verus done and sum now and no done or total counts
```

</details>

</details>

<details>
<summary>Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now</summary>

```mermaid
flowchart LR
    ask["milestone index, plan on milestone at"] --> before{"index before at?"}
    before -- yes --> done1["done"]
    before -- no --> after{"index after at?"}
    after -- yes --> todo["to-do"]
    after -- no --> fin{"the plan's step finishes it?"}
    fin -- yes --> done2["done"]
    fin -- no --> stop{"the step is blocked or failed?"}
    stop -- yes --> stopped["stopped"]
    stop -- no --> now["now"]
```

**Caption:** The status of one milestone, decided from left to right. A finished milestone is done even when its step also stopped.

**Formal spec**

[`graph-rules.ts:20-25`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L20-L25)

```typescript
export function milestoneStatus(index: number, at: number, finished: boolean, stopped: boolean): MilestoneStatus {
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures \result === "done" <==> (index < at || (index === at && finished))
  //@ ensures \result === "to-do" <==> index > at
  //@ ensures \result === "stopped" <==> (index === at && !finished && stopped)
  //@ ensures \result === "now" <==> (index === at && !finished && !stopped)
```

**Tests**

<details>
<summary>Scenario: the first milestone is to do before the plan records a step</summary>

```gherkin
@test @proved @spotUnstartedMilestone
Scenario: the first milestone is to do before the plan records a step
  Given a plan with no recorded step, so at is -1
  When  milestoneStatus asks for milestone 0, not finished and not stopped
  Then  it returns "to-do"
```

</details>

<details>
<summary>Scenario: a finished milestone is done even when its step stopped</summary>

```gherkin
@test @proved @spotFinishedBeatsStopped
Scenario: a finished milestone is done even when its step stopped
  Given the plan is on milestone 5
  When  milestoneStatus asks for milestone 5, finished and stopped
  Then  it returns "done"
```

</details>

<details>
<summary>Scenario: an unfinished milestone whose step stopped is stopped</summary>

```gherkin
@test @proved @spotStoppedMilestone
Scenario: an unfinished milestone whose step stopped is stopped
  Given the plan is on milestone 6
  When  milestoneStatus asks for milestone 6, not finished and stopped
  Then  it returns "stopped"
```

</details>

<details>
<summary>Scenario: an unfinished milestone that has not stopped is now</summary>

```gherkin
@test @proved @spotCurrentMilestone
Scenario: an unfinished milestone that has not stopped is now
  Given the plan is on milestone 3
  When  milestoneStatus asks for milestone 3, not finished and not stopped
  Then  it returns "now"
```

</details>

<details>
<summary>Scenario: a finished milestone can't show as stopped</summary>

```gherkin
@test @refuted @refuteFinishedBeatsStopped
Scenario: a finished milestone can't show as stopped
  Given the plan is on milestone 5
  When  a test claims milestoneStatus returns "stopped" for milestone 5, finished and stopped
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>A milestone counts once as redone for each move back into it that the history records</summary>

```mermaid
flowchart LR
    e0["0: intent"] --> e1["1: contracts"] --> e2["2: reviewers"]
    e2 -- "move back" --> e3["3: contracts, redone 1"]
    e3 --> e4["4: reviewers"]
    e4 -- "move back" --> e5["5: contracts, redone 2"]
    e5 -- "move back out of contracts" --> e6["6: intent"]
```

**Caption:** The history 0, 1, 2, 1, 2, 1, 0 moves back into the contracts twice, so the contracts were redone twice. The move from the contracts back to the intent doesn't count for the contracts.

**Formal spec**

[`graph-rules.ts:63-67`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L63-L67)

```typescript
export function redoneCount(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  // A milestone counts once as redone for each move back into it that the history records
  //@ ensures \result === jumpsInto(ms, legal, m, ms.length)
```

[`graph-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L36-L40)

```typescript
//@ pure
export function isJump(ms: number[], legal: boolean[], k: number): boolean {
  //@ type k nat
  // Note: the rule itself, so the counts' proofs and their callers can rely on it.
  //@ ensures \result <==> (k >= 1 && k < ms.length && k < legal.length && legal[k] === true && ms[k] < ms[k - 1])
```

[`graph-rules.ts:45-51`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L45-L51)

```typescript
//@ pure
export function jumpsInto(ms: number[], legal: boolean[], m: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return jumpsInto(ms, legal, m, n - 1) + (isJump(ms, legal, n - 1) && ms[n - 1]! === m ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: the first entry is never a move back into its milestone</summary>

```gherkin
@test @proved @spotFirstEntryNotRedone
Scenario: the first entry is never a move back into its milestone
  Given a history of one entry, on milestone 2
  When  redoneCount counts milestone 2
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: staying on a milestone doesn't redo it</summary>

```gherkin
@test @proved @spotEqualMilestonesNotRedone
Scenario: staying on a milestone doesn't redo it
  Given the history 0, 1, 1
  When  redoneCount counts milestone 1
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: two moves back into the contracts redo them twice</summary>

```gherkin
@test @proved @spotJumpsLandingOnMilestone
Scenario: two moves back into the contracts redo them twice
  Given the history 0, 1, 2, 1, 2, 1, 0, every move allowed
  When  redoneCount counts milestone 1
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: a move back that the record's rules refuse redoes nothing</summary>

```gherkin
@test @proved @spotRefusedMoveNotRedone
Scenario: a move back that the record's rules refuse redoes nothing
  Given the history 0, 1, 2, 3, 4, 5, 6, 5
  And   the last move, from a passing proof back to writing the code, is refused
  When  redoneCount counts milestone 5
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: the same move back redoes the milestone once the rules allow it</summary>

```gherkin
@test @proved @spotAllowedMoveRedone
Scenario: the same move back redoes the milestone once the rules allow it
  Given the history 0, 1, 2, 3, 4, 5, 6, 5
  And   the last move, from security testing back to writing the code, is allowed
  When  redoneCount counts milestone 5
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: a move back out of the contracts doesn't count as redoing them</summary>

```gherkin
@test @refuted @refuteJumpsLandingOnMilestone
Scenario: a move back out of the contracts doesn't count as redoing them
  Given the history 0, 1, 2, 1, 2, 1, 0, every move allowed
  When  a test claims redoneCount returns 1 for milestone 1
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a refused move back can't count as a redo</summary>

```gherkin
@test @refuted @refuteRefusedMoveNotRedone
Scenario: a refused move back can't count as a redo
  Given the history 0, 1, 2, 3, 4, 5, 6, 5, its last move refused
  When  a test claims redoneCount returns 1 for milestone 5
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>A milestone shows its three most recent moves back and folds every older one</summary>

```mermaid
flowchart LR
    subgraph Folded["folded: +1 earlier"]
        j2["entry 2: reviewers to contracts"]
    end
    subgraph Shown["shown"]
        j4["entry 4: reviewers to contracts"]
        j6["entry 6: reviewers to contracts"]
        j9["entry 9: reviewers to contracts"]
    end
    j2 --> j4 --> j6 --> j9
```

**Caption:** The history 0, 2, 1, 2, 1, 2, 1, 0, 2, 1 moves back out of the reviewers four times. foldStart returns 4, so the three moves from entry 4 on are shown and the move at entry 2 folds.

**Formal spec**

[`graph-rules.ts:102-111`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L102-L111)

```typescript
export function foldStart(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  //@ type start nat
  //@ type \result nat
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures \result <= ms.length
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) - jumpsOutOf(ms, legal, m, \result) === (jumpsOutOf(ms, legal, m, ms.length) < shownJumps ? jumpsOutOf(ms, legal, m, ms.length) : shownJumps)
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) <= shownJumps ==> \result === 0
  //@ ensures jumpsOutOf(ms, legal, m, ms.length) > shownJumps ==> (\result >= 1 && \result < ms.length && isJump(ms, legal, \result) && ms[\result - 1] === m)
```

[`graph-rules.ts:81-85`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L81-L85)

```typescript
export function leftCount(ms: number[], legal: boolean[], m: number): number {
  //@ requires legal.length === ms.length
  //@ type k nat
  // Note: a call is the count itself, which foldStart's proof uses.
  //@ ensures \result === jumpsOutOf(ms, legal, m, ms.length)
```

[`graph-rules.ts:36-40`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L36-L40)

```typescript
//@ pure
export function isJump(ms: number[], legal: boolean[], k: number): boolean {
  //@ type k nat
  // Note: the rule itself, so the counts' proofs and their callers can rely on it.
  //@ ensures \result <==> (k >= 1 && k < ms.length && k < legal.length && legal[k] === true && ms[k] < ms[k - 1])
```

[`graph-rules.ts:54-60`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L54-L60)

```typescript
//@ pure
export function jumpsOutOf(ms: number[], legal: boolean[], m: number, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > ms.length) return 0;
  return jumpsOutOf(ms, legal, m, n - 1) + (n >= 2 && isJump(ms, legal, n - 1) && ms[n - 2]! === m ? 1 : 0);
}
```

[`graph-rules.ts:14`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L14)

```typescript
export const shownJumps = 3;
```

**Tests**

<details>
<summary>Scenario: a history of one entry has no move back out of its milestone</summary>

```gherkin
@test @proved @spotSingleEntryNotLeft
Scenario: a history of one entry has no move back out of its milestone
  Given a history of one entry, on milestone 2
  When  leftCount counts milestone 2
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: staying on a milestone is no move back out of it</summary>

```gherkin
@test @proved @spotEqualMilestonesNotLeft
Scenario: staying on a milestone is no move back out of it
  Given the history 0, 1, 1
  When  leftCount counts milestone 1
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: the contracts have one move back out, from the contracts to the intent</summary>

```gherkin
@test @proved @spotJumpsLeavingMilestone
Scenario: the contracts have one move back out, from the contracts to the intent
  Given the history 0, 1, 2, 1, 2, 1, 0, every move allowed
  When  leftCount counts milestone 1
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: exactly three moves back out of the reviewers fold nothing</summary>

```gherkin
@test @proved @spotThreeJumpsDoNotFold
Scenario: exactly three moves back out of the reviewers fold nothing
  Given the history 0, 1, 2, 1, 2, 1, 2, 1, every move allowed
  When  foldStart asks where milestone 2's shown moves start
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: with four moves back out of the reviewers, the shown moves start at the third most recent</summary>

```gherkin
@test @proved @spotFourJumpsFoldToThirdMostRecent
Scenario: with four moves back out of the reviewers, the shown moves start at the third most recent
  Given the history 0, 2, 1, 2, 1, 2, 1, 0, 2, 1, every move allowed
  When  foldStart asks where milestone 2's shown moves start
  Then  it returns 4, the entry of the third most recent move back
```

</details>

<details>
<summary>Scenario: moves back into the contracts don't count as moves back out of them</summary>

```gherkin
@test @refuted @refuteJumpsLeavingMilestone
Scenario: moves back into the contracts don't count as moves back out of them
  Given the history 0, 1, 2, 1, 2, 1, 0, every move allowed
  When  a test claims leftCount returns 2 for milestone 1
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the shown moves can't start at the entry before the move back</summary>

```gherkin
@test @refuted @refuteFourJumpsFoldToThirdMostRecent
Scenario: the shown moves can't start at the entry before the move back
  Given the history 0, 2, 1, 2, 1, 2, 1, 0, 2, 1, every move allowed
  When  a test claims foldStart returns 3 for milestone 2
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move back's row keeps a key of its own when a reload replaces its entry</summary>

```gherkin
@unit @passed
Scenario: a move back's row keeps a key of its own when a reload replaces its entry
  Given a history whose move back to the contracts is recorded at 12:04
  And   the same history with that move back recorded at 12:06 in its place
  When  progressGroups builds the move-back rows of each
  Then  the two rows have different keys
  And   the same history built twice gives the same key
  And   a move replaced by another at the same place and time gets another key
  And   an entry added earlier leaves a move's key as it was
```

</details>

<details>
<summary>Scenario: a move back's key names its steps, so no other move or recorded time takes it</summary>

```gherkin
@unit @passed
Scenario: a move back's key names its steps, so no other move or recorded time takes it
  Given a move back from the reviewers to plan.spec at 12:04
  And   the same history with a move back to plan.check at 12:04 in its place
  When  progressGroups builds the move-back rows of each
  Then  the two moves have different keys
  And   adding the other move earlier at the same time leaves the first move's key
  And   a move recorded at the time "older:fold:stamp" still has a key that starts with jump:
```

</details>

</details>

<details>
<summary>The repair count covers only the repairs since the plan last went back into planning</summary>

```mermaid
flowchart LR
    subgraph Earlier["earlier rounds: not counted"]
        r2["entry 2: repair"]
        p3["entry 3: contracts"]
        r6["entry 6: repair"]
        p7["entry 7: you approve"]
    end
    subgraph Current["current round: counted"]
        r10["entry 10: repair"]
    end
    r2 --> p3 --> r6 --> p7 --> r10
```

**Caption:** The last entry in planning is entry 7, so only the repair at entry 10 counts, and repairCount returns 1.

**Formal spec**

[`graph-rules.ts:171-177`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L171-L177)

```typescript
export function repairCount(ms: number[], repairs: boolean[]): number {
  //@ requires repairs.length === ms.length
  //@ type i nat
  //@ type start nat
  //@ type k nat
  // The repair count covers only the repairs since the plan last went back into planning
  //@ ensures \result === repairsBetween(repairs, roundStart(ms, ms.length), ms.length)
```

[`graph-rules.ts:142-155`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L142-L155)

```typescript
//@ pure
export function roundStart(ms: number[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  // Note: the round starts right after the last entry in planning among the first n entries, or at 0 when none is.
  //@ ensures \result <= n && \result <= ms.length
  //@ ensures \result >= 1 ==> ms[\result - 1] < 5
  //@ ensures forall(k: nat, (n <= ms.length && \result <= k && k < n && k < ms.length) ==> ms[k] >= 5)
  //@ ensures (n <= 0 || n > ms.length) ==> \result === 0
  if (n <= 0 || n > ms.length) return 0;
  if (ms[n - 1]! < 5) return n;
  return roundStart(ms, n - 1);
}
```

[`graph-rules.ts:158-165`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L158-L165)

```typescript
//@ pure
export function repairsBetween(repairs: boolean[], from: number, n: number): number {
  //@ type from nat
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > repairs.length || n <= from) return 0;
  return repairsBetween(repairs, from, n - 1) + (repairs[n - 1]! ? 1 : 0);
}
```

**Tests**

<details>
<summary>Scenario: repairs made before the last entry in planning don't count</summary>

```gherkin
@test @proved @spotRepairsAfterLastPlanningEntry
Scenario: repairs made before the last entry in planning don't count
  Given the history 5, 6, 6, 1, 5, 6, 6, 4, 5, 6, 6
  And   repairs at entries 2, 6 and 10
  When  repairCount counts the current round's repairs
  Then  it returns 1
```

</details>

<details>
<summary>Scenario: with no entry in planning, every repair counts, the first entry's too</summary>

```gherkin
@test @proved @spotRepairsWithoutPlanning
Scenario: with no entry in planning, every repair counts, the first entry's too
  Given the history 6, 6, 6, 7
  And   repairs at entries 0 and 2
  When  repairCount counts the current round's repairs
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: writing the code and its proof isn't planning, so a repair before it still counts</summary>

```gherkin
@test @proved @spotCodeEntryIsNotPlanning
Scenario: writing the code and its proof isn't planning, so a repair before it still counts
  Given the history 6, 5, 6
  And   repairs at entries 0 and 2
  When  repairCount counts the current round's repairs
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: the count can't start after the first entry in planning</summary>

```gherkin
@test @refuted @refuteRepairsAfterLastPlanningEntry
Scenario: the count can't start after the first entry in planning
  Given the history 5, 6, 6, 1, 5, 6, 6, 4, 5, 6, 6, with repairs at entries 2, 6 and 10
  When  a test claims repairCount returns 2
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>A finished loop took as many tries as its last recorded step's try</summary>

```mermaid
flowchart LR
    subgraph First["first round"]
        t1["try 1"] --> t2["try 2"] --> t3["try 3"]
    end
    subgraph Last["round that started over"]
        u1["try 1"] --> u2["try 2"]
    end
    First --> Last --> result["2 tries"]
```

**Caption:** A loop recorded tries 1, 2 and 3, then started over at 1 and finished at 2. lastTry returns 2, the last round's count, not the longest round's 3.

**Formal spec**

[`graph-rules.ts:213-217`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L213-L217)

```typescript
export function lastTry(flags: boolean[], tries: number[]): number {
  //@ requires tries.length === flags.length
  //@ type k nat
  // A finished loop took as many tries as its last recorded step's try
  //@ ensures \result === lastTryIn(flags, tries, flags.length)
```

[`graph-rules.ts:200-207`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/graph-rules.ts#L200-L207)

```typescript
//@ pure
export function lastTryIn(flags: boolean[], tries: number[], n: number): number {
  //@ type n nat
  //@ decreases n
  if (n <= 0 || n > flags.length || n > tries.length) return 0;
  if (flags[n - 1]!) return tries[n - 1]!;
  return lastTryIn(flags, tries, n - 1);
}
```

**Tests**

<details>
<summary>Scenario: a loop that started over at try 1 took as many tries as its last round</summary>

```gherkin
@test @proved @spotTriesAfterRestart
Scenario: a loop that started over at try 1 took as many tries as its last round
  Given the loop's steps are entries 1, 2, 3, 5 and 6 of seven
  And   their tries are 1, 2, 3, then 1, 2
  When  lastTry reads the loop
  Then  it returns 2
```

</details>

<details>
<summary>Scenario: a loop with no recorded step took no tries</summary>

```gherkin
@test @proved @spotNoTries
Scenario: a loop with no recorded step took no tries
  Given two entries, neither of them a step of the loop
  When  lastTry reads the loop
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: a loop that started over can't report its longest round</summary>

```gherkin
@test @refuted @refuteTriesAfterRestart
Scenario: a loop that started over can't report its longest round
  Given the loop's tries are 1, 2, 3, then 1, 2
  When  a test claims lastTry returns 3
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the checklist shows a finished review's last round, even one try after a restart</summary>

```gherkin
@unit @passed
Scenario: the checklist shows a finished review's last round, even one try after a restart
  Given a plan on plan.write whose reviews were tries 1, 2 and 3, then try 1 after a move back to the contracts
  When  progressGroups builds the reviewers' item
  Then  its tries note reads "1 try"
  And   a review of tries 1 and 2 reads "2 tries"
  And   a single review at try 1 has no tries note
```

</details>

<details>
<summary>Scenario: the checklist shows a finished review recorded once at a later try</summary>

```gherkin
@unit @passed
Scenario: the checklist shows a finished review recorded once at a later try
  Given a plan on plan.write whose only review is at try 4
  When  progressGroups builds the reviewers' item
  Then  its tries note reads "4 tries"
```

</details>

</details>

<details>
<summary>The groups are Set up when there is setup, then the inline check, or Plan, Prove and Ship when a plan is focused, and nothing more</summary>

```mermaid
flowchart LR
  rec["the record"] --> setup{"any setup?"}
  setup -- yes --> su["Set up"]
  setup -- no --> q
  su --> q{"inline check active?"}
  q -- yes --> qc["Quick check, and no plan"]
  q -- no --> f{"a plan focused?"}
  f -- yes --> pps["Plan, Prove, Ship"]
  f -- no --> none["nothing more"]
```

**Caption:** The groups in the order the checklist lists them. The inline check replaces the plan's three stages while it is active. A group counts its steps and leaves out its moves back and folds.

**Formal spec**

[`graph-rules.ts:942-969`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L942-L969)

```typescript
export function progressGroupsOf(titles: string[], setupSteps: string[], backends: string[], quickShown: boolean, quickLabel: string, focus: number,
  slug: string, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], steps: string[], ats: string[], origin: number[],
  expanded: string[]): ItemGroups {
  //@ requires setupSteps.length === titles.length && backends.length === titles.length
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length
  //@ requires steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type s nat
  //@ type p nat
  // The groups are Set up when there is setup, then the inline check, or Plan, Prove and Ship when a plan is focused, and nothing more
  //@ ensures \result.groups.length === (titles.length > 0 ? 1 : 0) + (quickShown ? 1 : (focus >= 0 ? 3 : 0))
  //@ ensures titles.length > 0 ==> isGroup(groupAt(\result.groups, 0), "Set up", false, \result.items.slice(0, titles.length), 0)
  //@ ensures quickShown ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Quick check", false, \result.items.slice(titles.length, titles.length + 1), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Plan", true, \result.items.slice(titles.length, titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5)), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 2 : 1), "Prove", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5))
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 3 : 2), "Ship", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7) + itemsBetween(ms, legal, slug, expanded, 7, 8)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7))
  // Note: the items are the setup's, then the inline check's or the plan's, and nothing more.
  //@ ensures \result.items.length === titles.length + (quickShown ? 1 : (focus >= 0 ? itemsBetween(ms, legal, slug, expanded, 0, 8) : 0))
  //@ ensures forall(s: nat, s < titles.length ==> isSetupItem(itemAt(\result.items, s), titles[s], setupSteps[s], backends[s], s))
  //@ ensures quickShown ==> isQuickItem(itemAt(\result.items, titles.length), quickLabel)
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8) ==> isMilestoneItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
  // Note: each milestone's recorded steps, each entry at it in order.
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k < ms.length && ms[k] === i) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), atMilestone(ms, i, k), origin, k)))
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8 && foldedMoves(ms, legal, i) > 0) ==> isFoldItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), slug, i, expanded.includes(foldKey(slug, i)), foldedMoves(ms, legal, i)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && jumpsOutOf(ms, legal, i, k) < foldedMoves(ms, legal, i)) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), jumpsOutOf(ms, legal, i, k), origin, k)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && (expanded.includes(foldKey(slug, i)) || jumpsOutOf(ms, legal, i, k) >= foldedMoves(ms, legal, i))) ==> isMoveItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1 + (foldedMoves(ms, legal, i) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, i, k) - (expanded.includes(foldKey(slug, i)) ? 0 : foldedMoves(ms, legal, i))), slug, i, k, ms, legal, steps, ats, origin)))
```

[`graph-rules.ts:821-826`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L821-L826)

```typescript
export function groupOf(label: string, part: GroupItem[], first: number, counted: boolean): ItemGroup {
  //@ type n nat
  // Note: the group's status and counts, over its steps.
  //@ ensures \result.label === label && \result.counted === counted && \result.first === first && \result.count === part.length
  //@ ensures \result.status === groupStatus(part, 0, part.length)
  //@ ensures \result.done === statusFrom(part, "done", 0, part.length) && \result.total === stepsFrom(part, 0, part.length)
```

[`graph-rules.ts:803-805`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L803-L805)

```typescript
export function setupItem(title: string, step: string, backend: string, place: number): GroupItem {
  // Note: the item isSetupItem describes.
  //@ ensures isSetupItem(\result, title, step, backend, place)
```

**Tests**

<details>
<summary>Scenario: with no focused plan, the only group is the setup</summary>

```gherkin
@test @proved @spotNoPlanNoPlanGroups
Scenario: with no focused plan, the only group is the setup
  Given Verus set up and no focused plan
  When  progressGroupsOf builds the groups
  Then  it returns 1 group
```

</details>

<details>
<summary>Scenario: a record with no focused plan never draws the plan's stages</summary>

```gherkin
@test @refuted @refuteNoPlanNoPlanGroups
Scenario: a record with no focused plan never draws the plan's stages
  Given Verus set up and no focused plan
  When  a test claims progressGroupsOf returns 4 groups
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a focused plan adds Plan, Prove and Ship after the setup</summary>

```gherkin
@test @proved @spotPlanAddsItsStages
Scenario: a focused plan adds Plan, Prove and Ship after the setup
  Given Verus set up
  And   the plan refunds focused, with no recorded step
  When  progressGroupsOf builds the groups
  Then  it returns 4 groups
```

</details>

<details>
<summary>Scenario: the plan's stages never replace the setup</summary>

```gherkin
@test @refuted @refutePlanAddsItsStages
Scenario: the plan's stages never replace the setup
  Given Verus set up
  And   the plan refunds focused, with no recorded step
  When  a test claims progressGroupsOf returns 3 groups
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the active inline check replaces the plan, even with a plan focused</summary>

```gherkin
@test @proved @spotQuickCheckShown
Scenario: the active inline check replaces the plan, even with a plan focused
  Given Verus set up
  And   the inline check Checking active
  And   the plan refunds focused
  When  progressGroupsOf builds the groups
  Then  it returns 2 groups: Set up and Quick check
```

</details>

<details>
<summary>Scenario: the active inline check never draws the plan too</summary>

```gherkin
@test @refuted @refuteQuickCheckShown
Scenario: the active inline check never draws the plan too
  Given Verus set up
  And   the inline check Checking active
  And   the plan refunds focused
  When  a test claims progressGroupsOf returns 4 groups
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a backend still installing says so after its name</summary>

```gherkin
@test @proved @spotSetupInstalling
Scenario: a backend still installing says so after its name
  Given the setup entry for verus at setup.install, titled Verus
  When  setupItem builds its item
  Then  the item's label is "Verus: installing it"
```

</details>

<details>
<summary>Scenario: a setup still installing never reads as set up</summary>

```gherkin
@test @refuted @refuteSetupInstalling
Scenario: a setup still installing never reads as set up
  Given the setup entry for verus at setup.install, titled Verus
  When  a test claims the label is "Verus is set up"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a group with a stopped step is stopped, whatever its other steps</summary>

```gherkin
@test @proved @spotStoppedGroup
Scenario: a group with a stopped step is stopped, whatever its other steps
  Given the Prove items: code+proof done, a move back done, security testing stopped on blocked
  When  groupOf builds the group
  Then  its status is "stopped"
```

</details>

<details>
<summary>Scenario: a done step never hides a stopped one</summary>

```gherkin
@test @refuted @refuteStoppedGroup
Scenario: a done step never hides a stopped one
  Given the Prove items: code+proof done, a move back done, security testing stopped on blocked
  When  a test claims the status is "now"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a group counts its steps and not its moves back</summary>

```gherkin
@test @proved @spotGroupCountsSteps
Scenario: a group counts its steps and not its moves back
  Given the Prove items: code+proof done, a move back done, security testing stopped
  When  groupOf builds the group
  Then  its total is 2
```

</details>

<details>
<summary>Scenario: a move back never counts as a step</summary>

```gherkin
@test @refuted @refuteGroupCountsSteps
Scenario: a move back never counts as a step
  Given the Prove items: code+proof done, a move back done, security testing stopped
  When  a test claims the total is 3
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a stage holding a fold counts its steps alone</summary>

```gherkin
@test @proved @spotFoldNotCounted
Scenario: a stage holding a fold counts its steps alone
  Given the Prove items: code+proof to do, a fold of 1, a move back, security testing to do
  When  groupOf builds the group
  Then  its total is 2
```

</details>

<details>
<summary>Scenario: a fold never counts as a step</summary>

```gherkin
@test @refuted @refuteFoldNotCounted
Scenario: a fold never counts as a step
  Given the Prove items: code+proof to do, a fold of 1, a move back, security testing to do
  When  a test claims the total is 3
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now</summary>

```mermaid
flowchart LR
  hist["the plan's history"] --> item["milestone item"]
  item --> st["status: done, now, to do or stopped"]
  item --> tr["tries: try N of M while the loop runs, N tries once it is done"]
  item --> rp["repairs of the current round"]
  item --> sp["stop: blocked or failed"]
```

**Caption:** Each milestone's item carries its status and the counts the checklist shows. A loop's tries count only the current round: the reviewers' round restarts when the plan goes from proving or approval back into planning by an allowed move.

**Formal spec**

[`graph-rules.ts:942-969`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L942-L969)

```typescript
export function progressGroupsOf(titles: string[], setupSteps: string[], backends: string[], quickShown: boolean, quickLabel: string, focus: number,
  slug: string, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], steps: string[], ats: string[], origin: number[],
  expanded: string[]): ItemGroups {
  //@ requires setupSteps.length === titles.length && backends.length === titles.length
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length
  //@ requires steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type s nat
  //@ type p nat
  //@ ensures \result.groups.length === (titles.length > 0 ? 1 : 0) + (quickShown ? 1 : (focus >= 0 ? 3 : 0))
  //@ ensures titles.length > 0 ==> isGroup(groupAt(\result.groups, 0), "Set up", false, \result.items.slice(0, titles.length), 0)
  //@ ensures quickShown ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Quick check", false, \result.items.slice(titles.length, titles.length + 1), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Plan", true, \result.items.slice(titles.length, titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5)), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 2 : 1), "Prove", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5))
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 3 : 2), "Ship", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7) + itemsBetween(ms, legal, slug, expanded, 7, 8)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7))
  // Note: the items are the setup's, then the inline check's or the plan's, and nothing more.
  //@ ensures \result.items.length === titles.length + (quickShown ? 1 : (focus >= 0 ? itemsBetween(ms, legal, slug, expanded, 0, 8) : 0))
  //@ ensures forall(s: nat, s < titles.length ==> isSetupItem(itemAt(\result.items, s), titles[s], setupSteps[s], backends[s], s))
  //@ ensures quickShown ==> isQuickItem(itemAt(\result.items, titles.length), quickLabel)
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8) ==> isMilestoneItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
  // Note: each milestone's recorded steps, each entry at it in order.
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k < ms.length && ms[k] === i) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), atMilestone(ms, i, k), origin, k)))
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8 && foldedMoves(ms, legal, i) > 0) ==> isFoldItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), slug, i, expanded.includes(foldKey(slug, i)), foldedMoves(ms, legal, i)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && jumpsOutOf(ms, legal, i, k) < foldedMoves(ms, legal, i)) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), jumpsOutOf(ms, legal, i, k), origin, k)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && (expanded.includes(foldKey(slug, i)) || jumpsOutOf(ms, legal, i, k) >= foldedMoves(ms, legal, i))) ==> isMoveItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1 + (foldedMoves(ms, legal, i) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, i, k) - (expanded.includes(foldKey(slug, i)) ? 0 : foldedMoves(ms, legal, i))), slug, i, k, ms, legal, steps, ats, origin)))
```

[`graph-rules.ts:618-625`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L618-L625)

```typescript
export function milestoneItem(slug: string, index: number, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], steps: string[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], origin: number[]): GroupItem {
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length && origin.length === ms.length && steps.length === ms.length
  // Every milestone before the plan's is done, every one after it is to do, and the plan's own is done, stopped or now
  //@ ensures isMilestoneItem(\result, slug, index, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries)
  // Note: the milestone's recorded steps, each entry at it in order.
  //@ ensures forall(k: nat, k < ms.length && ms[k] === index ==> holdsEntry(\result, atMilestone(ms, index, k), origin, k))
  //@ type from nat
```

**Tests**

<details>
<summary>Scenario: the reviewers on their second try say which try of five it is</summary>

```gherkin
@test @proved @spotReviewersOnTheirTry
Scenario: the reviewers on their second try say which try of five it is
  Given the history plan.intent, plan.spec, plan.review, with the plan on the reviewers at try 2
  When  milestoneItem builds the reviewers' item
  Then  its tries read "try 2 of 5"
```

</details>

<details>
<summary>Scenario: the reviewers' try never counts security testing's</summary>

```gherkin
@test @refuted @refuteReviewersOnTheirTry
Scenario: the reviewers' try never counts security testing's
  Given the history plan.intent, plan.spec, plan.review, with the plan on the reviewers at try 2
  When  a test claims the tries read "try 0 of 10"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: once the plan is written, the reviewers' loop shows the tries it took</summary>

```gherkin
@test @proved @spotFinishedLoopTries
Scenario: once the plan is written, the reviewers' loop shows the tries it took
  Given the history plan.spec, plan.review, plan.review, plan.write, with the reviewers at tries 1 and 2
  When  milestoneItem builds the reviewers' item
  Then  its tries read "2 tries"
```

</details>

<details>
<summary>Scenario: a finished loop never shows its first try alone</summary>

```gherkin
@test @refuted @refuteFinishedLoopTries
Scenario: a finished loop never shows its first try alone
  Given the history plan.spec, plan.review, plan.review, plan.write, with the reviewers at tries 1 and 2
  When  a test claims the tries read "1 try"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a loop sent back into planning and proved without a new attack shows no old tries</summary>

```gherkin
@test @proved @spotNoStaleAttacks
Scenario: a loop sent back into planning and proved without a new attack shows no old tries
  Given security testing at tries 1 and 2, then planning again from the contracts to approval, then code+proof and proved
  When  milestoneItem builds security testing's item
  Then  its tries read ""
```

</details>

<details>
<summary>Scenario: the old round's attacks are never counted</summary>

```gherkin
@test @refuted @refuteNoStaleAttacks
Scenario: the old round's attacks are never counted
  Given security testing at tries 1 and 2, then planning again, then proved
  When  a test claims the tries read "2 tries"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: after security testing sends the plan back, the reviewers count their new round only</summary>

```gherkin
@test @proved @spotReviewersNewRound
Scenario: after security testing sends the plan back, the reviewers count their new round only
  Given two rounds of planning and proving, the second with one clean review
  When  milestoneItem builds the reviewers' item
  Then  its tries read ""
```

</details>

<details>
<summary>Scenario: the reviewers never count every round</summary>

```gherkin
@test @refuted @refuteReviewersNewRound
Scenario: the reviewers never count every round
  Given two rounds of planning and proving, the second with one clean review
  When  a test claims the tries read "1 try"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: only the reviewers' milestone says which review try the plan is on</summary>

```gherkin
@test @proved @spotReviewTryOnItsMilestone
Scenario: only the reviewers' milestone says which review try the plan is on
  Given the history plan.intent and the step plan.review at review try 3
  When  milestoneItem builds intent's item
  Then  its tries read ""
```

</details>

<details>
<summary>Scenario: another milestone never shows the review try</summary>

```gherkin
@test @refuted @refuteReviewTryOnItsMilestone
Scenario: another milestone never shows the review try
  Given the history plan.intent and the step plan.review at review try 3
  When  a test claims the tries read "try 3 of 5"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: security testing under way shows the repairs of its current round</summary>

```gherkin
@test @proved @spotRoundRepairs
Scenario: security testing under way shows the repairs of its current round
  Given approval, code+proof, an attack, a repair, an attack at try 2
  When  milestoneItem builds security testing's item
  Then  its repairs are 1
```

</details>

<details>
<summary>Scenario: repairs are never dropped while testing runs</summary>

```gherkin
@test @refuted @refuteRoundRepairs
Scenario: repairs are never dropped while testing runs
  Given approval, code+proof, an attack, a repair, an attack at try 2
  When  a test claims the repairs are 0
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: blocked security testing is stopped on the blocked step</summary>

```gherkin
@test @proved @spotStoppedOnBlocked
Scenario: blocked security testing is stopped on the blocked step
  Given code+proof, then blocked on security testing
  When  milestoneItem builds security testing's item
  Then  its stop is "blocked"
```

</details>

<details>
<summary>Scenario: the blocked stop is never left out</summary>

```gherkin
@test @refuted @refuteStoppedOnBlocked
Scenario: the blocked stop is never left out
  Given code+proof, then blocked on security testing
  When  a test claims the stop is ""
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: back into planning right after approval, the reviewers start a new round</summary>

```gherkin
@test @proved @spotApprovedBackToContracts
Scenario: back into planning right after approval, the reviewers start a new round
  Given a review round of two tries, approval, then the contracts, one clean review and plan.write
  When  milestoneItem builds the reviewers' item
  Then  its tries read ""
```

</details>

<details>
<summary>Scenario: reviews are never counted across approval</summary>

```gherkin
@test @refuted @refuteApprovedBackToContracts
Scenario: reviews are never counted across approval
  Given a review round of two tries, approval, then the contracts, one clean review and plan.write
  When  a test claims the tries read "1 try"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: back into planning after approval with no review yet, the old round shows nothing</summary>

```gherkin
@test @proved @spotApprovedBackNoReview
Scenario: back into planning after approval with no review yet, the old round shows nothing
  Given a review round of two tries, approval, then the contracts and plan.write with no review
  When  milestoneItem builds the reviewers' item
  Then  its tries read ""
```

</details>

<details>
<summary>Scenario: the old review round is never shown after approval</summary>

```gherkin
@test @refuted @refuteApprovedBackNoReview
Scenario: the old review round is never shown after approval
  Given a review round of two tries, approval, then the contracts and plan.write with no review
  When  a test claims the tries read "2 tries"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: from approval on into proving, the reviewers' round goes on</summary>

```gherkin
@test @proved @spotApprovedOnIntoProving
Scenario: from approval on into proving, the reviewers' round goes on
  Given the reviewers at tries 1 and 2, plan.write, plan.ready, approval, code+proof and an attack
  When  milestoneItem builds the reviewers' item
  Then  its tries read "2 tries"
```

</details>

<details>
<summary>Scenario: going on from approval into proving never restarts the reviews</summary>

```gherkin
@test @refuted @refuteApprovedOnIntoProving
Scenario: going on from approval into proving never restarts the reviews
  Given the reviewers at tries 1 and 2, approval, code+proof and an attack
  When  a test claims the tries read ""
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a refused move back to approval starts no round for the reviewers</summary>

```gherkin
@test @proved @spotRefusedReentryKeepsReviews
Scenario: a refused move back to approval starts no round for the reviewers
  Given the history of the reviewers at tries 1 and 2, approval, security testing at tries 1 and 2 with one repair between them, a refused move from security testing back to approval, then code+proof and proved
  When  milestoneItem builds the reviewers' item
  Then  its tries read "2 tries"
```

</details>

<details>
<summary>Scenario: a refused move never restarts the reviews</summary>

```gherkin
@test @refuted @refuteRefusedReentryKeepsReviews
Scenario: a refused move never restarts the reviews
  Given the history of the reviewers at tries 1 and 2, approval, security testing at tries 1 and 2 with one repair between them, a refused move from security testing back to approval, then code+proof and proved
  When  a test claims the reviewers' tries read ""
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the same refused move leaves security testing its two tries</summary>

```gherkin
@test @proved @spotRefusedReentryKeepsAttacks
Scenario: the same refused move leaves security testing its two tries
  Given the history of the reviewers at tries 1 and 2, approval, security testing at tries 1 and 2 with one repair between them, a refused move from security testing back to approval, then code+proof and proved
  When  milestoneItem builds security testing's item
  Then  its tries read "2 tries"
```

</details>

<details>
<summary>Scenario: a refused move never restarts security testing</summary>

```gherkin
@test @refuted @refuteRefusedReentryKeepsAttacks
Scenario: a refused move never restarts security testing
  Given the history of the reviewers at tries 1 and 2, approval, security testing at tries 1 and 2 with one repair between them, a refused move from security testing back to approval, then code+proof and proved
  When  a test claims security testing's tries read ""
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the same refused move leaves security testing its repair</summary>

```gherkin
@test @proved @spotRefusedReentryKeepsRepairs
Scenario: the same refused move leaves security testing its repair
  Given the history of the reviewers at tries 1 and 2, approval, security testing at tries 1 and 2 with one repair between them, a refused move from security testing back to approval, then code+proof and proved
  When  milestoneItem builds security testing's item
  Then  its repairs are 1
```

</details>

<details>
<summary>Scenario: a refused move never drops the repairs</summary>

```gherkin
@test @refuted @refuteRefusedReentryKeepsRepairs
Scenario: a refused move never drops the repairs
  Given the history of the reviewers at tries 1 and 2, approval, security testing at tries 1 and 2 with one repair between them, a refused move from security testing back to approval, then code+proof and proved
  When  a test claims the repairs are 0
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>A milestone shows its three most recent moves back and folds every older one</summary>

```mermaid
flowchart TB
  ms["reviewers: 5 moves back"] --> shut{"fold open?"}
  shut -- no --> a["+2 earlier, then the 3 most recent moves"]
  shut -- yes --> b["fold the 2 earlier, then all 5 moves"]
```

**Caption:** A milestone with more than three moves back out of it shows one fold item first. Shut, the fold holds the older moves; open, every move shows. Each move's key names its plan, milestone, steps, time and count, and each fold's key its plan and milestone.

**Formal spec**

[`graph-rules.ts:942-969`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L942-L969)

```typescript
export function progressGroupsOf(titles: string[], setupSteps: string[], backends: string[], quickShown: boolean, quickLabel: string, focus: number,
  slug: string, step: string, at: number, finished: boolean, reviewTries: number, attackTries: number,
  ms: number[], legal: boolean[], reviews: boolean[], attacks: boolean[], repairs: boolean[], tries: number[], steps: string[], ats: string[], origin: number[],
  expanded: string[]): ItemGroups {
  //@ requires setupSteps.length === titles.length && backends.length === titles.length
  //@ requires legal.length === ms.length && reviews.length === ms.length && attacks.length === ms.length && repairs.length === ms.length && tries.length === ms.length
  //@ requires steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type s nat
  //@ type p nat
  //@ ensures \result.groups.length === (titles.length > 0 ? 1 : 0) + (quickShown ? 1 : (focus >= 0 ? 3 : 0))
  //@ ensures titles.length > 0 ==> isGroup(groupAt(\result.groups, 0), "Set up", false, \result.items.slice(0, titles.length), 0)
  //@ ensures quickShown ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Quick check", false, \result.items.slice(titles.length, titles.length + 1), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 1 : 0), "Plan", true, \result.items.slice(titles.length, titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5)), titles.length)
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 2 : 1), "Prove", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5))
  //@ ensures !quickShown && focus >= 0 ==> isGroup(groupAt(\result.groups, titles.length > 0 ? 3 : 2), "Ship", true, \result.items.slice(titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7) + itemsBetween(ms, legal, slug, expanded, 7, 8)), titles.length + itemsBetween(ms, legal, slug, expanded, 0, 5) + itemsBetween(ms, legal, slug, expanded, 5, 7))
  // Note: the items are the setup's, then the inline check's or the plan's, and nothing more.
  //@ ensures \result.items.length === titles.length + (quickShown ? 1 : (focus >= 0 ? itemsBetween(ms, legal, slug, expanded, 0, 8) : 0))
  //@ ensures forall(s: nat, s < titles.length ==> isSetupItem(itemAt(\result.items, s), titles[s], setupSteps[s], backends[s], s))
  //@ ensures quickShown ==> isQuickItem(itemAt(\result.items, titles.length), quickLabel)
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8) ==> isMilestoneItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), slug, i, step, at, finished, reviewTries, attackTries, ms, legal, steps, reviews, attacks, repairs, tries))
  // Note: each milestone's recorded steps, each entry at it in order.
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k < ms.length && ms[k] === i) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i)), atMilestone(ms, i, k), origin, k)))
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures forall(i: nat, (!quickShown && focus >= 0 && i < 8 && foldedMoves(ms, legal, i) > 0) ==> isFoldItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), slug, i, expanded.includes(foldKey(slug, i)), foldedMoves(ms, legal, i)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && jumpsOutOf(ms, legal, i, k) < foldedMoves(ms, legal, i)) ==> holdsEntry(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1), jumpsOutOf(ms, legal, i, k), origin, k)))
  //@ ensures forall(i: nat, forall(k: nat, (!quickShown && focus >= 0 && i < 8 && k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === i && (expanded.includes(foldKey(slug, i)) || jumpsOutOf(ms, legal, i, k) >= foldedMoves(ms, legal, i))) ==> isMoveItem(itemAt(\result.items, titles.length + itemsBetween(ms, legal, slug, expanded, 0, i) + 1 + (foldedMoves(ms, legal, i) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, i, k) - (expanded.includes(foldKey(slug, i)) ? 0 : foldedMoves(ms, legal, i))), slug, i, k, ms, legal, steps, ats, origin)))
```

[`graph-rules.ts:669-677`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L669-L677)

```typescript
export function moveItems(slug: string, m: number, open: boolean, ms: number[], legal: boolean[], steps: string[], ats: string[], origin: number[]): GroupItem[] {
  //@ requires legal.length === ms.length && steps.length === ms.length && ats.length === ms.length && origin.length === ms.length
  //@ type k nat
  //@ type j nat
  // A milestone shows its three most recent moves back and folds every older one
  //@ ensures \result.length === (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + shownMoves(ms, legal, m, open)
  //@ ensures foldedMoves(ms, legal, m) > 0 ==> isFoldItem(itemAt(\result, 0), slug, m, open, foldedMoves(ms, legal, m))
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === m && jumpsOutOf(ms, legal, m, k) < foldedMoves(ms, legal, m)) ==> holdsEntry(itemAt(\result, 0), jumpsOutOf(ms, legal, m, k), origin, k))
  //@ ensures forall(k: nat, (k >= 1 && k < ms.length && isJump(ms, legal, k) && ms[k - 1] === m && (open || jumpsOutOf(ms, legal, m, k) >= foldedMoves(ms, legal, m))) ==> isMoveItem(itemAt(\result, (foldedMoves(ms, legal, m) > 0 ? 1 : 0) + jumpsOutOf(ms, legal, m, k) - (open ? 0 : foldedMoves(ms, legal, m))), slug, m, k, ms, legal, steps, ats, origin))
```

**Tests**

<details>
<summary>Scenario: five moves back with the fold shut fold the two oldest into one item</summary>

```gherkin
@test @proved @spotFoldShut
Scenario: five moves back with the fold shut fold the two oldest into one item
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  moveItems builds the reviewers' moves with the fold shut
  Then  the first item reads "2 earlier moves back"
```

</details>

<details>
<summary>Scenario: a shut fold never counts every move</summary>

```gherkin
@test @refuted @refuteFoldShut
Scenario: a shut fold never counts every move
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  a test claims the first item reads "5 earlier moves back"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: with the fold shut, the fold and the three most recent moves show</summary>

```gherkin
@test @proved @spotFoldShutShowsThree
Scenario: with the fold shut, the fold and the three most recent moves show
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  moveItems builds the reviewers' moves with the fold shut
  Then  it returns 4 items
```

</details>

<details>
<summary>Scenario: a shut fold never shows every move</summary>

```gherkin
@test @refuted @refuteFoldShutShowsThree
Scenario: a shut fold never shows every move
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  a test claims it returns 6 items
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: an open fold says it folds them again</summary>

```gherkin
@test @proved @spotFoldOpen
Scenario: an open fold says it folds them again
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  moveItems builds the reviewers' moves with the fold open
  Then  the first item reads "fold the 2 earlier moves back"
```

</details>

<details>
<summary>Scenario: an open fold never reads as a shut one</summary>

```gherkin
@test @refuted @refuteFoldOpen
Scenario: an open fold never reads as a shut one
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  a test claims the first item reads "2 earlier moves back"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: with the fold open, the fold and all five moves show</summary>

```gherkin
@test @proved @spotFoldOpenShowsAll
Scenario: with the fold open, the fold and all five moves show
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  moveItems builds the reviewers' moves with the fold open
  Then  it returns 6 items
```

</details>

<details>
<summary>Scenario: an open fold never shows only three</summary>

```gherkin
@test @refuted @refuteFoldOpenShowsAll
Scenario: an open fold never shows only three
  Given the reviewers' five moves back to the contracts, at times b, d, f, h and j, eleven entries in all
  When  a test claims it returns 4 items
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the first of two identical moves back is #0</summary>

```gherkin
@test @proved @spotFirstSameMove
Scenario: the first of two identical moves back is #0
  Given two moves back from plan.review to plan.spec, both at time c
  When  moveItems builds the reviewers' moves
  Then  the first move's key is "jump:plan:refunds:2:plan.review>plan.spec@c#0"
```

</details>

<details>
<summary>Scenario: the second of the two is #1, so the keys differ</summary>

```gherkin
@test @proved @spotSecondSameMove
Scenario: the second of the two is #1, so the keys differ
  Given two moves back from plan.review to plan.spec, both at time c
  When  moveItems builds the reviewers' moves
  Then  the second move's key is "jump:plan:refunds:2:plan.review>plan.spec@c#1"
```

</details>

<details>
<summary>Scenario: two identical moves never share a key</summary>

```gherkin
@test @refuted @refuteSecondSameMove
Scenario: two identical moves never share a key
  Given two moves back from plan.review to plan.spec, both at time c
  When  a test claims the second key ends in "@c#0"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a move back from another step at the same time is #0 too</summary>

```gherkin
@test @proved @spotOtherSourceMove
Scenario: a move back from another step at the same time is #0 too
  Given a move back from plan.review and one from plan.check to plan.spec, both at time c
  When  moveItems builds the reviewers' moves
  Then  the second move's key is "jump:plan:refunds:2:plan.check>plan.spec@c#0"
```

</details>

<details>
<summary>Scenario: the step a move left is never left out of the count</summary>

```gherkin
@test @refuted @refuteOtherSourceMove
Scenario: the step a move left is never left out of the count
  Given a move back from plan.review and one from plan.check to plan.spec, both at time c
  When  a test claims the second key is "jump:plan:refunds:2:plan.check>plan.spec@c#1"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: security testing's fold has a key of its own</summary>

```gherkin
@test @proved @spotSecurityFoldKey
Scenario: security testing's fold has a key of its own
  Given five moves back from security testing to the contracts
  When  moveItems builds security testing's moves with the fold shut
  Then  the fold's key is "fold:plan:refunds:6"
```

</details>

<details>
<summary>Scenario: security testing's fold never takes the reviewers' key</summary>

```gherkin
@test @refuted @refuteSecurityFoldKey
Scenario: security testing's fold never takes the reviewers' key
  Given five moves back from security testing to the contracts
  When  a test claims the fold's key is "fold:plan:refunds:2"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>The focused plan is the active one, else the one that moved last, else the first</summary>

```mermaid
flowchart LR
  a{"active entry a plan?"} -- yes --> b["that plan, or none when the record lacks it"]
  a -- no --> c{"any plan moved?"}
  c -- yes --> d["the plan whose last step is latest, the first of a tie"]
  c -- no --> e["the first plan, or none when there is no plan"]
```

**Caption:** The focused plan, decided from left to right. render.ts ranks the plans' last step times as whole numbers; a time that doesn't read ranks lowest.

**Formal spec**

[`graph-rules.ts:856-866`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L856-L866)

```typescript
export function focusIndex(activeKind: string, activeSlug: string, slugs: string[], ranks: number[], moved: boolean[]): number {
  //@ requires ranks.length === slugs.length && moved.length === slugs.length
  //@ type k nat
  //@ type p nat
  // The focused plan is the active one, else the one that moved last, else the first
  //@ ensures -1 <= \result && \result < slugs.length
  //@ ensures activeKind === "plan" ==> (\result === -1 ? forall(j: nat, j < slugs.length ==> slugs[j] !== activeSlug) : (slugs[\result] === activeSlug && forall(j: nat, j < \result ==> slugs[j] !== activeSlug)))
  //@ ensures activeKind !== "plan" ==> (\result === -1 <==> slugs.length === 0)
  //@ ensures activeKind !== "plan" && \result >= 0 && !moved[\result] ==> forall(j: nat, j < slugs.length ==> !moved[j])
  //@ ensures activeKind !== "plan" && \result >= 0 && !moved[\result] ==> \result === 0
  //@ ensures activeKind !== "plan" && \result >= 0 && moved[\result] ==> forall(j: nat, j < slugs.length && moved[j] ==> !(ranks[\result] < ranks[j]) && (j < \result ==> ranks[j] < ranks[\result]))
```

**Tests**

<details>
<summary>Scenario: a record with no plan focuses none</summary>

```gherkin
@test @proved @spotNoPlanNoFocus
Scenario: a record with no plan focuses none
  Given a record with no plan and no active entry
  When  focusIndex chooses
  Then  it returns -1
```

</details>

<details>
<summary>Scenario: no plan is focused even while a plan is the active entry</summary>

```gherkin
@test @proved @spotActivePlanNoPlans
Scenario: no plan is focused even while a plan is the active entry
  Given the active entry is the plan refunds, and the record holds no plan
  When  focusIndex chooses
  Then  it returns -1
```

</details>

<details>
<summary>Scenario: an active plan never focuses one when there are none</summary>

```gherkin
@test @refuted @refuteActivePlanNoPlans
Scenario: an active plan never focuses one when there are none
  Given the active entry is the plan refunds, and the record holds no plan
  When  a test claims it returns 0
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: with no active plan, the plan whose last step is latest is focused</summary>

```gherkin
@test @proved @spotLatestPlanFocused
Scenario: with no active plan, the plan whose last step is latest is focused
  Given the plans ledger, refunds and payouts, ranked 1, 3 and 2, each moved, and setup active
  When  focusIndex chooses
  Then  it returns 1, refunds
```

</details>

<details>
<summary>Scenario: the latest plan never loses to the first</summary>

```gherkin
@test @refuted @refuteLatestPlanFocused
Scenario: the latest plan never loses to the first
  Given the plans ledger, refunds and payouts, ranked 1, 3 and 2, each moved
  When  a test claims it returns 0
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: with no active plan and none moved, the first plan is focused</summary>

```gherkin
@test @proved @spotFirstPlanFocused
Scenario: with no active plan and none moved, the first plan is focused
  Given the plans ledger and refunds, neither moved
  When  focusIndex chooses
  Then  it returns 0
```

</details>

<details>
<summary>Scenario: unmoved plans never focus the last</summary>

```gherkin
@test @refuted @refuteFirstPlanFocused
Scenario: unmoved plans never focus the last
  Given the plans ledger and refunds, neither moved
  When  a test claims it returns 1
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: an active plan the record no longer holds focuses none</summary>

```gherkin
@test @proved @spotActivePlanGone
Scenario: an active plan the record no longer holds focuses none
  Given the active entry is the plan gone, and the record holds ledger and refunds
  When  focusIndex chooses
  Then  it returns -1
```

</details>

<details>
<summary>Scenario: a missing active plan never falls back to the first</summary>

```gherkin
@test @refuted @refuteActivePlanGone
Scenario: a missing active plan never falls back to the first
  Given the active entry is the plan gone, and the record holds ledger and refunds
  When  a test claims it returns 0
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: of two plans equally late, the first is focused</summary>

```gherkin
@test @proved @spotTiedPlansFocusTheFirst
Scenario: of two plans equally late, the first is focused
  Given the plans ledger, refunds and payouts, ranked 5, 9 and 9, each moved
  When  focusIndex chooses
  Then  it returns 1, refunds
```

</details>

<details>
<summary>Scenario: a tie never focuses the last</summary>

```gherkin
@test @refuted @refuteTiedPlansFocusTheFirst
Scenario: a tie never focuses the last
  Given the plans ledger, refunds and payouts, ranked 5, 9 and 9
  When  a test claims it returns 2
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a plan with no step is never the one that moved last</summary>

```gherkin
@test @proved @spotUnmovedPlanNeverLatest
Scenario: a plan with no step is never the one that moved last
  Given the plans ledger, refunds and payouts, ranked 99, 3 and 3, ledger not moved
  When  focusIndex chooses
  Then  it returns 1, refunds
```

</details>

<details>
<summary>Scenario: an unmoved plan never ranks as latest</summary>

```gherkin
@test @refuted @refuteUnmovedPlanNeverLatest
Scenario: an unmoved plan never ranks as latest
  Given the plans ledger, refunds and payouts, ranked 99, 3 and 3, ledger not moved
  When  a test claims it returns 0
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: a record edited to hold two plans with one slug keeps the last, and Tab goes through every plan left</summary>

```gherkin
@integration @passed
Scenario: a record edited to hold two plans with one slug keeps the last, and Tab goes through every plan left
  Given a record holding refunds at plan.spec, refunds at prove.implement and ledger
  When  readProgress reads it and the panel opens
  Then  it keeps refunds at prove.implement and ledger, and the panel shows refunds (1 of 2)
  And   Tab shows ledger (2 of 2), and Tab again comes back to refunds
```

</details>

</details>

<details>
<summary>Each status has a mark of its own, in Unicode and in ASCII</summary>

```mermaid
flowchart LR
  d["done"] --> d1["✓ or [x]"]
  n["now"] --> n1["● or [>]"]
  t["to do"] --> t1["○ or [ ]"]
  s["stopped"] --> s1["✗ or [!]"]
```

**Caption:** Each status, left, gets its Unicode mark or its ASCII mark, right. The metro map and the compact line draw their own one-column ASCII marks; the checklist, the flow chart and Mermaid use these.

**Formal spec**

[`marks.ts:13-18`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L13-L18)

```typescript
export function statusMarkOf(status: "done" | "now" | "to-do" | "stopped", ascii: boolean): string {
  // Each status has a mark of its own, in Unicode and in ASCII
  //@ ensures status === "done" ==> \result === (ascii ? "[x]" : "✓")
  //@ ensures status === "now" ==> \result === (ascii ? "[>]" : "●")
  //@ ensures status === "to-do" ==> \result === (ascii ? "[ ]" : "○")
  //@ ensures status === "stopped" ==> \result === (ascii ? "[!]" : "✗")
```

**Tests**

<details>
<summary>Scenario: in ASCII the current step is marked [>]</summary>

```gherkin
@test @proved @spotAsciiNow
Scenario: in ASCII the current step is marked [>]
  Given the status now, in ASCII
  When  statusMarkOf gives its mark
  Then  it returns "[>]"
```

</details>

<details>
<summary>Scenario: ASCII never keeps the Unicode marks</summary>

```gherkin
@test @refuted @refuteAsciiNow
Scenario: ASCII never keeps the Unicode marks
  Given the status now, in ASCII
  When  a test claims it returns "●"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: in Unicode a stopped step is marked ✗</summary>

```gherkin
@test @proved @spotUnicodeStopped
Scenario: in Unicode a stopped step is marked ✗
  Given the status stopped, in Unicode
  When  statusMarkOf gives its mark
  Then  it returns "✗"
```

</details>

<details>
<summary>Scenario: in Unicode a done step is marked ✓</summary>

```gherkin
@test @proved @spotUnicodeDone
Scenario: in Unicode a done step is marked ✓
  Given the status done, in Unicode
  When  statusMarkOf gives its mark
  Then  it returns "✓"
```

</details>

<details>
<summary>Scenario: done is never marked as now</summary>

```gherkin
@test @refuted @refuteUnicodeDone
Scenario: done is never marked as now
  Given the status done, in Unicode
  When  a test claims it returns "●"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: in ASCII a step to do is marked [ ]</summary>

```gherkin
@test @proved @spotAsciiToDo
Scenario: in ASCII a step to do is marked [ ]
  Given the status to do, in ASCII
  When  statusMarkOf gives its mark
  Then  it returns "[ ]"
```

</details>

<details>
<summary>Scenario: in ASCII a step to do is never crossed</summary>

```gherkin
@test @refuted @refuteAsciiToDo
Scenario: in ASCII a step to do is never crossed
  Given the status to do, in ASCII
  When  a test claims it returns "[x]"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Each of the eight milestones has its short name, in the order a plan goes through them</summary>

```mermaid
flowchart LR
  0["0 intent"] --> 1["1 contracts"] --> 2["2 reviewers"] --> 3["3 plan"] --> 4["4 approval"] --> 5["5 code+proof"] --> 6["6 security"] --> 7["7 ship"]
```

**Caption:** The eight short names in milestone order. Any other number has no name: "".

**Formal spec**

[`marks.ts:27-29`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L27-L29)

```typescript
export function milestoneShortName(index: number): string {
  // Each of the eight milestones has its short name, in the order a plan goes through them
  //@ ensures \result === (index === 0 ? "intent" : index === 1 ? "contracts" : index === 2 ? "reviewers" : index === 3 ? "plan" : index === 4 ? "approval" : index === 5 ? "code+proof" : index === 6 ? "security" : index === 7 ? "ship" : "")
```

**Tests**

<details>
<summary>Scenario: the sixth milestone is the code and its proof</summary>

```gherkin
@test @proved @spotSixthMilestone
Scenario: the sixth milestone is the code and its proof
  Given milestone 5
  When  milestoneShortName names it
  Then  it returns "code+proof"
```

</details>

<details>
<summary>Scenario: milestones are never counted from one</summary>

```gherkin
@test @refuted @refuteSixthMilestone
Scenario: milestones are never counted from one
  Given milestone 5
  When  a test claims it returns "security"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: past the eighth milestone there is no name</summary>

```gherkin
@test @proved @spotPastTheLast
Scenario: past the eighth milestone there is no name
  Given milestone 8
  When  milestoneShortName names it
  Then  it returns ""
```

</details>

</details>

<details>
<summary>Each of the eight milestones has its label, in the order a plan goes through them</summary>

```mermaid
flowchart TB
  0["0 What it should do, and how to check it"] --> 1["1 Contracts written and checked"] --> 2["2 Reviewers agree with the contracts"] --> 3["3 Plan written for you to read"]
  3 --> 4["4 You approve the plan"] --> 5["5 Code and its proof"] --> 6["6 Proof passes security testing"] --> 7["7 Build and CI check the proof"]
```

**Caption:** The eight labels in milestone order. Any other number, below 0 or past 7, has no label: "".

**Formal spec**

[`marks.ts:43-45`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/marks.ts#L43-L45)

```typescript
export function milestoneLabel(index: number): string {
  // Each of the eight milestones has its label, in the order a plan goes through them
  //@ ensures \result === (index === 0 ? "What it should do, and how to check it" : index === 1 ? "Contracts written and checked" : index === 2 ? "Reviewers agree with the contracts" : index === 3 ? "Plan written for you to read" : index === 4 ? "You approve the plan" : index === 5 ? "Code and its proof" : index === 6 ? "Proof passes security testing" : index === 7 ? "Build and CI check the proof" : "")
```

**Tests**

<details>
<summary>Scenario: the first milestone's label asks what it should do</summary>

```gherkin
@test @proved @spotFirstLabel
Scenario: the first milestone's label asks what it should do
  Given milestone 0
  When  milestoneLabel names it
  Then  it returns "What it should do, and how to check it"
```

</details>

<details>
<summary>Scenario: labels are never counted from one</summary>

```gherkin
@test @refuted @refuteFirstLabel
Scenario: labels are never counted from one
  Given milestone 0
  When  a test claims it returns "Contracts written and checked"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the seventh milestone's label is security testing</summary>

```gherkin
@test @proved @spotSeventhLabel
Scenario: the seventh milestone's label is security testing
  Given milestone 6
  When  milestoneLabel names it
  Then  it returns "Proof passes security testing"
```

</details>

<details>
<summary>Scenario: the seventh label is never the code</summary>

```gherkin
@test @refuted @refuteSeventhLabel
Scenario: the seventh label is never the code
  Given milestone 6
  When  a test claims it returns "Code and its proof"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: past the eighth milestone there is no label</summary>

```gherkin
@test @proved @spotLabelPastTheLast
Scenario: past the eighth milestone there is no label
  Given milestone 8
  When  milestoneLabel names it
  Then  it returns ""
```

</details>

<details>
<summary>Scenario: labels never wrap past the last</summary>

```gherkin
@test @refuted @refuteLabelPastTheLast
Scenario: labels never wrap past the last
  Given milestone 8
  When  a test claims it returns "What it should do, and how to check it"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: before the first milestone there is no label</summary>

```gherkin
@test @proved @spotLabelBeforeTheFirst
Scenario: before the first milestone there is no label
  Given milestone -1
  When  milestoneLabel names it
  Then  it returns ""
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
[Glossary](../graph-rules-glossary.md)
[Glossary](../graph-renderers-glossary.md)
