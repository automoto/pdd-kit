# `pdd-kit tool progress watch`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/progress-cli/watch.md) · [Invariants](../../../../../plans/packages/core/progress/progress-cli/watch.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/progress-cli.ts) · [`watch` at the reference revision](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/progress/progress-cli.ts#L391) (before the operation path migration)

## Evidence

watch calls watchRefusal before watchPanel. The refusal names the missing side and gives a noninteractive command.

## Proof strategy

Check all four terminal and pipe combinations against the missingTerminal contract. A check of input alone would send alternate-screen controls down the output pipe.

This is a proposed test strategy. The boundary example is not a proof for other inputs.

**Trust boundary:** The panel uses raw keyboard input and terminal control sequences. It checks both streams before changing the terminal mode.

[PDD Kit: show where verification stands, in every agent's terminal](../verification-progress.md) · [PDD Kit terms](../../../../../plans/glossary.md)

The trust gate on watch-rules.ts with watch-rules.test.ts ended `justified`, with 38 proven and 10 refuted, on `merge/pdd-graph-main`; it passed after the fifth review round too. Splitting the input into whole keys is tested, not proven.

## Evidence from the former /pdd-graph plans

The former watch-keys plan summarized:

- **What it does:** Tells the progress panel which action one key from the terminal asks for. g switches between the checklist and the graph, Tab moves to the next plan, and every other key keeps its meaning. The plan also shows watch-rules.ts's three older rules, which this feature leaves unchanged. LemmaScript checked each rule for every input.
- **Entrypoints:**
  - `pdd-kit tool progress watch` → `watchAction`: Names the action that one complete key from the terminal asks for, and leaves every other key to the panel as text.
  - `pdd-kit tool progress watch` → `missingTerminal`: Names each stream that isn't a terminal when watch can't open, and returns an empty string when it can.
  - `pdd-kit tool progress watch` → `screenWindow`: Chooses the panel's lines that fit the terminal's rows and keeps the pointer's row in view.
  - `pdd-kit tool progress open` → `currentSelection`: Lets a picker open a numbered row only while the row still holds the target that the picker showed.

Its fourth entrypoint, `currentSelection`, moved to [`pdd-kit tool progress open`](open.md). The former pdd-graph plan's sixth entrypoint gave the invariant on whole keys and the shared panel.

## Helper contracts

The whole contract of each helper that states an invariant is in the plan's formal spec, and its invariants are folds there. A helper that states none has its contract below.

### Helper contracts from the former [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) plan

- [`watchAction`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L7-L28): Names the action that one complete key from the terminal asks for, and leaves every other key to the panel as text. Reached from `pdd-kit tool progress watch`. (Former [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) plan, entrypoint 1.)
- [`missingTerminal`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L31-L39): Names each stream that isn't a terminal when watch can't open, and returns an empty string when it can. Reached from `pdd-kit tool progress watch`. (Former [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) plan, entrypoint 2.)
- [`screenWindow`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L45-L62): Chooses the panel's lines that fit the terminal's rows and keeps the pointer's row in view. Reached from `pdd-kit tool progress watch`. (Former [`pdd-kit tool progress watch`](../../../../../plans/packages/core/progress/progress-cli/watch.md) plan, entrypoint 3.)

## Review history

### Watch keys

#### Review findings and fixes

Two independent reviewers read the contract and tried to break it, in five rounds. Each finding below is followed by its fix.

##### First review

- **The contract was exact, but its tests didn't test it.** The key tests sat in watch-rules.ts and ran `watchAction`'s body. Removing the two new clauses, or every clause, still passed. Fix: at first the gap was recorded as a known limit, for the reason in the next finding. The second review's fix closed it.
- **The contract named the file's `esc` and `interruptKey` constants,** so a test in another file couldn't use it. LemmaScript 0.6.19 refuses `\x` and `\u` escapes in a contract, and its Lean library has no `String.fromCharCode`.
- **The rule names an action but doesn't make the panel act.** A panel with two plans received switch-view and next-plan and handled neither. Fix: the panel now switches view on g and moves to the next plan on Tab. The panel's own plan, status-panel, checks that switching view keeps the selection.

##### Second review

- **One reviewer approved, and its attack held.** All seven clauses from before were unchanged, the two new clauses fixed every other key as other, and 0 of the keys it compared with main changed.
- **The other reviewer's attack broke the tests, not the code.** Of 273 keys compared with main, only g and Tab changed. Deleting the g clause still passed every proof and all 16 Node tests.
- **Fix:** the contract now writes Esc and Ctrl-C as the characters themselves, so it names only its key. The key tests moved to watch-rules.test.ts and hold through the imported contract. Deleting the g clause now fails three of their proofs. That check was run by hand and isn't a committed test.

##### Third review

- **One reviewer approved, and its attack held.** It compared 65,802 inputs with the code before this feature, and only g and Tab changed. Deleting the g clause failed five proofs of the key tests.
- **The other reviewer found that lone Esc could be dropped from the close clause.** The key tests' proofs and the Node tests still passed. Down, Enter, Page Up, Page Down, and `missingTerminal` with the input not a terminal, had no test either.
- **Fix:** new tests `spotEsc`, with its refuted twin `refuteEsc`, `spotDown`, `spotEnter`, `spotPageUp`, `spotPageDown`, `spotPipedInput` and `spotNoTerminals`. Dropping lone Esc from the close clause now fails the proof of `spotEsc`. That check was run by hand and isn't a committed test.

##### Fourth review

- **Both reviewers found that the newline and keypad Enter weren't pinned.** Dropping the newline and keypad Enter from the open clause, or making keypad Enter other in the body and the contract, still passed every proof and Node test. The application-mode arrows, Esc O A and Esc O B, had no proof test either.
- **The code itself held.** One reviewer compared 65,803 inputs with the code before this feature, and only g and Tab changed.
- **Fix:** new tests `spotUpApplication`, `spotDownApplication`, `spotNewline`, `spotKeypadEnter` and the refuted `refuteKeypadEnter`.
- **Round 5 checked this fix.** The trust gate passed on watch-rules.ts with its test file.

##### Fifth review

- **One reviewer approved, and its attack held.** It compared 65,829 complete keys with the code before this feature, and only g and Tab changed. It also checked the application-mode arrows, the newline and keypad Enter through their proof tests.
- **The other reviewer approved, and its attack held.** The trust gate passed with the test file. It confirmed that the round-4 tests hold through `watchAction`'s imported contract. It checked 17,025 key strings in Node against the contract and watch.ts's `splitKeys` and `panelKeyOf`, and found no difference.
- **One small fix:** the plan's link to the panel's switch-view and next-plan handling in view.ts named lines that had moved. It now names their lines at the current commit.

##### After round 5

`watchAction` and its tests are unchanged since round 5. These changes are in the code that reads keys for the panel. The panel's sixth and seventh review rounds checked them as fixes, where those rounds came after them.

- **Atomic and Pi read the panel's letter keys through `matchesKey`.** At first only g and Tab went through it. A seventh-round reviewer found that q, j, k and p still compared the raw character, so the Kitty keyboard protocol's forms of those keys did nothing. Fix: j, k, p and q go through `matchesKey` too, and p is the PanelKey paste. Tests in apps/atomic-extension/test and apps/pi-extension/test cover the Kitty forms. No reviewer has checked this last fix.
- **Each Tab moves one plan on.** The sixth-round reviewer found that two Tabs before a load finished moved only one plan. Fix: Tab moves on from the last plan it chose. A seventh-round reviewer then found that Tab stayed put when that plan had left the record. Fix: Tab moves on from the plan shown in that case. No reviewer has checked this last fix.
