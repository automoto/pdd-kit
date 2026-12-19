Status: draft

# `pdd-kit tool progress watch` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Follows the live checklist in a terminal and lets the reader open a step or answer.
- **Entrypoints:**
  - `pdd-kit tool progress watch` → `watch`, `watchAction`, `missingTerminal`, `screenWindow`: Follows the live checklist in a terminal and lets the reader open a step or answer.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/progress-cli/watch.md) · [Proof strategy](../../../../../research/packages/core/progress/progress-cli/watch.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/progress-cli.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md)

**Conditions and security:** The panel uses raw keyboard input and terminal control sequences. It checks both streams before changing the terminal mode.

**Boundary case:** Given standard input is a terminal and standard output is a pipe, I run pdd-kit tool progress watch. The required outcome: the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

Related /pdd-graph operations: [`progressGraph`](../graph/progress-graph.md), [`Claude Code /pdd-graph`](../../../../apps/claude-code-plugin/hooks/pdd-graph.md). [The seven /pdd-graph entrypoints](../../../../../research/packages/core/progress/graph/pdd-graph-entrypoints.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

### Watch keys, from the former watch-keys plan

Both reviewers approved this plan in round 5, the last allowed review round, so the plan is reviewed. It waits for your intent review.

#### Intent review: the question for you

- **Does this plan match what you meant?** Not answered yet.

It covers the keys `watch` reads, proven with LemmaScript for every key:

- **Behavior:** g alone switches view, Tab alone moves to the next plan, and every key that meant an action before means the same after; watch opens only with two terminals; its window keeps the pointer in view; `open` opens a row only while it still holds its target.
- **Scope:** watch-rules.ts. Atomic and Pi decode their own keys outside this proof, and tests check them.
- **Trust limits:** splitting the input into whole keys is tested, not proven.

Answer with one of:

- **Matches my intent**
- **Change the intent**: name the promise to change.
- **Explain or simplify**: another example or a diagram, with the same promises.
- **Review the formal spec**

You chose to give one intent review, on these restructured plans. Start with the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan: it lists the seven entrypoints, says for each what is proven, modelled, tested only and trusted, and names the unit plans below it. Your answer goes in this Decisions section; the plan stays a draft until then.

#### Assumed decisions

These calls were made while nobody could answer. Each one is an assumption you can override.

- **Two new keys, and nothing else changes:** g means switch view, Tab means the next plan, and every other key keeps the action it had before. Both reviewers confirmed that the contract fixes the action of every key.
- **Only the lower-case g and the Tab character:** a capital G, Alt-g, Shift-Tab and Alt-q are other keys, which the panel reads as text.
- **The plan shows every rule of watch-rules.ts:** `missingTerminal`, `screenWindow` and `currentSelection` came with their proofs in #662, and /pdd-graph leaves them unchanged. The plan shows them because `pdd-kit tool plan check` needs every test in watch-rules.test.ts to be a scenario, and their tests share that file with the key tests.
- **Code and contract together:** the two new clauses were written with the code, before anyone approved a plan, because the run had to go on unattended. Two independent reviewers then read the contract and tried to break it.
- **The per-unit gate proves the unit:** `pdd-kit tool lemmascript ready` fails in this repository, because `scripts/tools/lean/smoke` has a lakefile and no `lean-toolchain`. The trust gate for watch-rules.ts with its test file proves the unit.

#### In the restructure

- watch-keys is one of the unit plans under the [`Atomic /pdd-graph`](../../../../apps/atomic-extension/pdd-graph.md) plan's entrypoint 6, `watch`. Its contracts didn't change.

# Entrypoints

## 1. `pdd-kit tool progress watch` → [`watch`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L391), [`watchAction`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L7-L28), [`missingTerminal`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L31-L39), [`screenWindow`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L45-L62)

- **Description:** Follows the live checklist in a terminal and lets the reader open a step or answer.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`watch-rules.ts:7-17`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L7-L17)

```typescript
export function watchAction(key: string): WatchAction {
  // Watch recognizes only the arrow, Enter and page sequences, g to switch view, Tab for the next plan, q or Esc to close and Ctrl-C to interrupt
  //@ ensures \result === "up" <==> (key === "[A" || key === "OA")
  //@ ensures \result === "down" <==> (key === "[B" || key === "OB")
  //@ ensures \result === "open" <==> (key === "\r" || key === "\n" || key === "OM")
  //@ ensures \result === "page-up" <==> key === "[5~"
  //@ ensures \result === "page-down" <==> key === "[6~"
  //@ ensures \result === "switch-view" <==> key === "g"
  //@ ensures \result === "next-plan" <==> key === "\t"
  //@ ensures \result === "close" <==> (key === "" || key === "q")
  //@ ensures \result === "interrupt" <==> key === ""
```

[`watch-rules.ts:31-36`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L31-L36)

```typescript
export function missingTerminal(inputTTY: boolean, outputTTY: boolean): string {
  // Watch opens only with two terminals and names each missing side otherwise
  //@ ensures \result === "" <==> (inputTTY && outputTTY)
  //@ ensures \result === "input isn't one" <==> (!inputTTY && outputTTY)
  //@ ensures \result === "output isn't one" <==> (inputTTY && !outputTTY)
  //@ ensures \result === "input and output aren't terminals" <==> (!inputTTY && !outputTTY)
```

[`watch-rules.ts:45-56`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L45-L56)

```typescript
export function screenWindow(count: number, rows: number, at: number): ScreenWindow {
  //@ requires count >= 0
  //@ requires at === -1 || (at >= 0 && at < count - 2)
  // Watch shows all lines that fit or just the prefix below three rows; otherwise it keeps both edges and scrolls only enough to show the pointer
  //@ ensures \result.framed <==> (count > rows && rows >= 3)
  //@ ensures 0 <= \result.start && \result.start <= \result.end && \result.end <= count
  //@ ensures \result.end - \result.start + (\result.framed ? 2 : 0) === (rows < 0 ? 0 : rows < count ? rows : count)
  //@ ensures !\result.framed ==> \result.start === 0
  //@ ensures \result.framed ==> \result.start >= 1 && \result.end < count && \result.end - \result.start === rows - 2
  //@ ensures \result.framed && at < rows - 2 ==> \result.start === 1
  //@ ensures \result.framed && at >= rows - 2 ==> \result.end === at + 2
  //@ ensures at >= 0 ==> ((\result.start <= at + 1 && at + 1 < \result.end) <==> (rows >= 3 || at + 1 < rows))
```

</details>

### Invariants

<details>
<summary>If either standard input or standard output is not a terminal, watch exits 2 before drawing the panel.</summary>

```mermaid
flowchart LR
    before["standard input is a terminal and standard output is a pipe"] --> call["I run pdd-kit tool progress watch"] --> result["the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr"]
```

**Caption:** If either standard input or standard output is not a terminal, watch exits 2 before drawing the panel.

**Tests**

<details>
<summary>Scenario: the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr</summary>

```gherkin
@integration @planned
Scenario: the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr
  Given standard input is a terminal and standard output is a pipe
  When I run pdd-kit tool progress watch
  Then the command exits 2, writes nothing to the pipe and recommends pdd-kit tool progress show --format checklist on stderr
```

</details>

</details>

<details>
<summary>Watch recognizes only the arrow, Enter and page sequences, g to switch view, Tab for the next plan, q or Esc to close and Ctrl-C to interrupt</summary>

```mermaid
flowchart LR
    key["one key from the terminal"] --> which{"which key?"}
    which -- "g" --> sv["switch-view"]
    which -- "Tab" --> np["next-plan"]
    which -- "q or Esc" --> cl["close"]
    which -- "Ctrl-C" --> it["interrupt"]
    which -- "arrows, Enter, Page Up, Page Down" --> mv["up, down, open, page-up, page-down"]
    which -- "G, Alt-g, Shift-Tab, Alt-q, any other" --> ot["other: text for the panel"]
```

**Caption:** Each key the rule names has exactly one action. A capital G, Alt-g, Shift-Tab and Alt-q are other keys, so the panel gets them as text.

**Formal spec**

[`watch-rules.ts:7-17`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L7-L17)

```typescript
export function watchAction(key: string): WatchAction {
  // Watch recognizes only the arrow, Enter and page sequences, g to switch view, Tab for the next plan, q or Esc to close and Ctrl-C to interrupt
  //@ ensures \result === "up" <==> (key === "[A" || key === "OA")
  //@ ensures \result === "down" <==> (key === "[B" || key === "OB")
  //@ ensures \result === "open" <==> (key === "\r" || key === "\n" || key === "OM")
  //@ ensures \result === "page-up" <==> key === "[5~"
  //@ ensures \result === "page-down" <==> key === "[6~"
  //@ ensures \result === "switch-view" <==> key === "g"
  //@ ensures \result === "next-plan" <==> key === "\t"
  //@ ensures \result === "close" <==> (key === "" || key === "q")
  //@ ensures \result === "interrupt" <==> key === ""
```

**Tests**

<details>
<summary>Scenario: the Up arrow moves up</summary>

```gherkin
@test @proved @spotUp
Scenario: the Up arrow moves up
  Given the key Esc [ A, the Up arrow
  When  watchAction reads it
  Then  it returns "up"
```

</details>

<details>
<summary>Scenario: the Up arrow in application mode moves up too</summary>

```gherkin
@test @proved @spotUpApplication
Scenario: the Up arrow in application mode moves up too
  Given the key Esc O A, the Up arrow in application mode
  When  watchAction reads it
  Then  it returns "up"
```

</details>

<details>
<summary>Scenario: the Down arrow moves down</summary>

```gherkin
@test @proved @spotDown
Scenario: the Down arrow moves down
  Given the key Esc [ B, the Down arrow
  When  watchAction reads it
  Then  it returns "down"
```

</details>

<details>
<summary>Scenario: the Down arrow in application mode moves down too</summary>

```gherkin
@test @proved @spotDownApplication
Scenario: the Down arrow in application mode moves down too
  Given the key Esc O B, the Down arrow in application mode
  When  watchAction reads it
  Then  it returns "down"
```

</details>

<details>
<summary>Scenario: Enter opens the selected row</summary>

```gherkin
@test @proved @spotEnter
Scenario: Enter opens the selected row
  Given the key Enter, a carriage return
  When  watchAction reads it
  Then  it returns "open"
```

</details>

<details>
<summary>Scenario: a newline opens, as Enter does</summary>

```gherkin
@test @proved @spotNewline
Scenario: a newline opens, as Enter does
  Given the key newline
  When  watchAction reads it
  Then  it returns "open"
```

</details>

<details>
<summary>Scenario: the keypad's Enter opens, as Enter does</summary>

```gherkin
@test @proved @spotKeypadEnter
Scenario: the keypad's Enter opens, as Enter does
  Given the key Esc O M, the keypad's Enter
  When  watchAction reads it
  Then  it returns "open"
```

</details>

<details>
<summary>Scenario: Page Up moves up a page</summary>

```gherkin
@test @proved @spotPageUp
Scenario: Page Up moves up a page
  Given the key Esc [ 5 ~, Page Up
  When  watchAction reads it
  Then  it returns "page-up"
```

</details>

<details>
<summary>Scenario: Page Down moves down a page</summary>

```gherkin
@test @proved @spotPageDown
Scenario: Page Down moves down a page
  Given the key Esc [ 6 ~, Page Down
  When  watchAction reads it
  Then  it returns "page-down"
```

</details>

<details>
<summary>Scenario: g switches between the checklist and the graph</summary>

```gherkin
@test @proved @spotSwitchView
Scenario: g switches between the checklist and the graph
  Given the key g
  When  watchAction reads it
  Then  it returns "switch-view"
```

</details>

<details>
<summary>Scenario: Tab moves to the next plan</summary>

```gherkin
@test @proved @spotNextPlan
Scenario: Tab moves to the next plan
  Given the key Tab
  When  watchAction reads it
  Then  it returns "next-plan"
```

</details>

<details>
<summary>Scenario: a capital G is text, not the switch-view key</summary>

```gherkin
@test @proved @spotCapitalG
Scenario: a capital G is text, not the switch-view key
  Given the key G
  When  watchAction reads it
  Then  it returns "other"
```

</details>

<details>
<summary>Scenario: Alt-g is one key, not the switch-view key</summary>

```gherkin
@test @proved @spotAltG
Scenario: Alt-g is one key, not the switch-view key
  Given the key Esc g, which is Alt-g
  When  watchAction reads it
  Then  it returns "other"
```

</details>

<details>
<summary>Scenario: Shift-Tab is not the next-plan key</summary>

```gherkin
@test @proved @spotShiftTab
Scenario: Shift-Tab is not the next-plan key
  Given the key Esc [ Z, which is Shift-Tab
  When  watchAction reads it
  Then  it returns "other"
```

</details>

<details>
<summary>Scenario: Alt-q is one key, not a request to close</summary>

```gherkin
@test @proved @spotAltQ
Scenario: Alt-q is one key, not a request to close
  Given the key Esc q, which is Alt-q
  When  watchAction reads it
  Then  it returns "other"
```

</details>

<details>
<summary>Scenario: q closes</summary>

```gherkin
@test @proved @spotQ
Scenario: q closes
  Given the key q
  When  watchAction reads it
  Then  it returns "close"
```

</details>

<details>
<summary>Scenario: Esc on its own closes</summary>

```gherkin
@test @proved @spotEsc
Scenario: Esc on its own closes
  Given the key Esc alone
  When  watchAction reads it
  Then  it returns "close"
```

</details>

<details>
<summary>Scenario: Ctrl-C interrupts</summary>

```gherkin
@test @proved @spotInterrupt
Scenario: Ctrl-C interrupts
  Given the key Ctrl-C
  When  watchAction reads it
  Then  it returns "interrupt"
```

</details>

<details>
<summary>Scenario: a capital G can't switch view</summary>

```gherkin
@test @refuted @refuteCapitalG
Scenario: a capital G can't switch view
  Given the key G
  When  a test claims watchAction returns "switch-view"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: Alt-g can't switch view</summary>

```gherkin
@test @refuted @refuteAltG
Scenario: Alt-g can't switch view
  Given the key Esc g
  When  a test claims watchAction returns "switch-view"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: Shift-Tab can't move to the next plan</summary>

```gherkin
@test @refuted @refuteShiftTab
Scenario: Shift-Tab can't move to the next plan
  Given the key Esc [ Z
  When  a test claims watchAction returns "next-plan"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: Alt-q can't close</summary>

```gherkin
@test @refuted @refuteAltQ
Scenario: Alt-q can't close
  Given the key Esc q
  When  a test claims watchAction returns "close"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: the keypad's Enter can't be text</summary>

```gherkin
@test @refuted @refuteKeypadEnter
Scenario: the keypad's Enter can't be text
  Given the key Esc O M
  When  a test claims watchAction returns "other"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: Esc on its own can't be text</summary>

```gherkin
@test @refuted @refuteEsc
Scenario: Esc on its own can't be text
  Given the key Esc alone
  When  a test claims watchAction returns "other"
  Then  LemmaScript refuses that claim
```

</details>

<details>
<summary>Scenario: Ctrl-C can't only close</summary>

```gherkin
@test @refuted @refuteInterrupt
Scenario: Ctrl-C can't only close
  Given the key Ctrl-C
  When  a test claims watchAction returns "close"
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Watch opens only with two terminals and names each missing side otherwise</summary>

```mermaid
flowchart LR
    tty["input and output"] --> both{"both terminals?"}
    both -- yes --> open["empty string: watch opens"]
    both -- "output is a pipe" --> out["output isn't one"]
    both -- "input is a pipe" --> inp["input isn't one"]
    both -- "neither" --> none["input and output aren't terminals"]
```

**Caption:** Watch opens only when both streams are terminals. Otherwise the refusal names the stream or streams that aren't.

**Formal spec**

[`watch-rules.ts:31-36`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L31-L36)

```typescript
export function missingTerminal(inputTTY: boolean, outputTTY: boolean): string {
  // Watch opens only with two terminals and names each missing side otherwise
  //@ ensures \result === "" <==> (inputTTY && outputTTY)
  //@ ensures \result === "input isn't one" <==> (!inputTTY && outputTTY)
  //@ ensures \result === "output isn't one" <==> (inputTTY && !outputTTY)
  //@ ensures \result === "input and output aren't terminals" <==> (!inputTTY && !outputTTY)
```

**Tests**

<details>
<summary>Scenario: two terminals let watch open</summary>

```gherkin
@test @proved @spotBothTerminals
Scenario: two terminals let watch open
  Given the input and the output are terminals
  When  missingTerminal checks them
  Then  it returns an empty string
```

</details>

<details>
<summary>Scenario: a pipe for the output refuses watch even when the keys come from a terminal</summary>

```gherkin
@test @proved @spotPipedOutput
Scenario: a pipe for the output refuses watch even when the keys come from a terminal
  Given the input is a terminal and the output is a pipe
  When  missingTerminal checks them
  Then  it returns "output isn't one"
```

</details>

<details>
<summary>Scenario: keys from a pipe refuse watch even when the output is a terminal</summary>

```gherkin
@test @proved @spotPipedInput
Scenario: keys from a pipe refuse watch even when the output is a terminal
  Given the input is a pipe and the output is a terminal
  When  missingTerminal checks them
  Then  it returns "input isn't one"
```

</details>

<details>
<summary>Scenario: with neither side a terminal, watch names both</summary>

```gherkin
@test @proved @spotNoTerminals
Scenario: with neither side a terminal, watch names both
  Given the input and the output are pipes
  When  missingTerminal checks them
  Then  it returns "input and output aren't terminals"
```

</details>

<details>
<summary>Scenario: a pipe for the output can't let watch open</summary>

```gherkin
@test @refuted @refutePipedOutput
Scenario: a pipe for the output can't let watch open
  Given the input is a terminal and the output is a pipe
  When  a test claims missingTerminal returns an empty string
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>Watch shows all lines that fit or just the prefix below three rows; otherwise it keeps both edges and scrolls only enough to show the pointer</summary>

```mermaid
flowchart TD
    fit{"count at most rows?"}
    fit -- yes --> all["all lines: start 0, end count"]
    fit -- no --> small{"rows below 3?"}
    small -- yes --> prefix["the first rows lines"]
    small -- no --> framed["framed: both edges, then rows - 2 body lines that hold the pointer"]
```

**Caption:** A panel of 7 lines on 3 rows is framed: its first and last lines, and one body line, the pointer's at line 5.

**Formal spec**

[`watch-rules.ts:45-56`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L45-L56)

```typescript
export function screenWindow(count: number, rows: number, at: number): ScreenWindow {
  //@ requires count >= 0
  //@ requires at === -1 || (at >= 0 && at < count - 2)
  // Watch shows all lines that fit or just the prefix below three rows; otherwise it keeps both edges and scrolls only enough to show the pointer
  //@ ensures \result.framed <==> (count > rows && rows >= 3)
  //@ ensures 0 <= \result.start && \result.start <= \result.end && \result.end <= count
  //@ ensures \result.end - \result.start + (\result.framed ? 2 : 0) === (rows < 0 ? 0 : rows < count ? rows : count)
  //@ ensures !\result.framed ==> \result.start === 0
  //@ ensures \result.framed ==> \result.start >= 1 && \result.end < count && \result.end - \result.start === rows - 2
  //@ ensures \result.framed && at < rows - 2 ==> \result.start === 1
  //@ ensures \result.framed && at >= rows - 2 ==> \result.end === at + 2
  //@ ensures at >= 0 ==> ((\result.start <= at + 1 && at + 1 < \result.end) <==> (rows >= 3 || at + 1 < rows))
```

**Tests**

<details>
<summary>Scenario: an empty panel has no rows or edges to draw</summary>

```gherkin
@test @proved @spotEmptyPanel
Scenario: an empty panel has no rows or edges to draw
  Given a panel of 0 lines, 0 rows and no pointer
  When  screenWindow chooses the lines
  Then  it isn't framed, and start and end are 0
```

</details>

<details>
<summary>Scenario: a panel that fits exactly is one unbroken slice</summary>

```gherkin
@test @proved @spotExactFit
Scenario: a panel that fits exactly is one unbroken slice
  Given a panel of 5 lines, 5 rows and the pointer at body line 2
  When  screenWindow chooses the lines
  Then  it isn't framed, start is 0 and end is 5
```

</details>

<details>
<summary>Scenario: a two-row terminal shows only the first lines even when the pointer is below them</summary>

```gherkin
@test @proved @spotTinyScreen
Scenario: a two-row terminal shows only the first lines even when the pointer is below them
  Given a panel of 5 lines, 2 rows and the pointer at body line 2
  When  screenWindow chooses the lines
  Then  it isn't framed, start is 0 and end is 2
```

</details>

<details>
<summary>Scenario: without a pointer a clipped panel starts at its first body line</summary>

```gherkin
@test @proved @spotNoPointer
Scenario: without a pointer a clipped panel starts at its first body line
  Given a panel of 8 lines, 4 rows and no pointer
  When  screenWindow chooses the lines
  Then  it is framed, start is 1 and end is 3
```

</details>

<details>
<summary>Scenario: one body line between the edges shows the last pointer, not the footer twice</summary>

```gherkin
@test @proved @spotLastPointer
Scenario: one body line between the edges shows the last pointer, not the footer twice
  Given a panel of 7 lines, 3 rows and the pointer at body line 4
  When  screenWindow chooses the lines
  Then  it is framed, start is 5 and end is 6
```

</details>

<details>
<summary>Scenario: the last pointer can't be hidden</summary>

```gherkin
@test @refuted @refuteLastPointer
Scenario: the last pointer can't be hidden
  Given a panel of 7 lines, 3 rows and the pointer at body line 4
  When  a test claims the window isn't framed from 5 to 6
  Then  LemmaScript refuses that claim
```

</details>

</details>

<details>
<summary>watch reads each whole key as watchAction names it, opens only with two terminals, and draws the same panel as /pdd-graph</summary>

```mermaid
flowchart TB
  w["watch: tested"] --> keys["splitKeys: tested"] --> wa["watchAction: proven"]
  w --> mt["missingTerminal: proven"]
  w --> panel["the same panel as /pdd-graph: see entrypoint 1"]
```

**Caption:** The key rules are proven in the watch-keys plan: g alone switches view, Tab alone moves to the next plan, and every older key keeps its action. Splitting the input into whole keys is tested.

**Tests**

<details>
<summary>Scenario: keys split whole, and an escape sequence cut between two reads waits for its end</summary>

```gherkin
@unit @passed
Scenario: keys split whole, and an escape sequence cut between two reads waits for its end
  Given input split across reads
  When  watch reads it
  Then  each key arrives whole
```

</details>

<details>
<summary>Scenario: the panel's keys are the arrows, Enter and the page keys, in both cursor modes; j, k and the rest are left to the panel</summary>

```gherkin
@unit @passed
Scenario: the panel's keys are the arrows, Enter and the page keys, in both cursor modes; j, k and the rest are left to the panel
  Given each key in both cursor modes
  When  watch reads it
  Then  it maps as watchAction says
```

</details>

<details>
<summary>Scenario: watch refuses, with exit 2 and one line pointing to show, when its input or output isn't a terminal</summary>

```gherkin
@unit @passed
Scenario: watch refuses, with exit 2 and one line pointing to show, when its input or output isn't a terminal
  Given watch without a terminal
  When  it starts
  Then  it exits 2 with one line pointing to show
```

</details>

<details>
<summary>Scenario: under a real pseudo-terminal, pdd-kit tool progress watch draws the panel and q leaves the terminal as it found it</summary>

```gherkin
@integration @passed
Scenario: under a real pseudo-terminal, pdd-kit tool progress watch draws the panel and q leaves the terminal as it found it
  Given a pseudo-terminal
  When  watch runs and q is pressed
  Then  the panel draws, and the terminal is restored
```

</details>

Still open: no watch test presses g or Tab end to end; watchAction's proof tests and the panel's tests cover them separately. Should one test cover the whole path? Until someone answers, the plan assumes the separate tests suffice

</details>

# Glossary

[Glossary](../../../../glossary.md)
[Glossary](../watch-glossary.md)
[Glossary](../../../../graph-glossary.md)
