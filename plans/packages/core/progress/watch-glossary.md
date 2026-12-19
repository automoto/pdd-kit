[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Keys and actions

**Key**:
One complete key as the terminal sends it, after watch.ts's `splitKeys` cuts the input into keys. The Up arrow is the three characters Esc, `[` and `A`.
_Avoid_: keystroke, input

**Esc**:
The character with code 27. Alone, it is the Esc key. Before another key, it makes that key one Alt key: Esc then `q` is Alt-q.
_Avoid_: escape prefix

**Application mode**:
A cursor mode a terminal can switch to, in which the Up arrow sends Esc `O` `A` in place of Esc `[` `A`.
_Avoid_: keypad mode

**Ctrl-C**:
The character with code 3.
_Avoid_: break

**WatchAction**:
The action a **key** asks for: `"up"`, `"down"`, `"open"`, `"page-up"`, `"page-down"`, `"switch-view"`, `"next-plan"`, `"close"`, `"interrupt"` or `"other"`.
_Avoid_: command, key code

**switch-view**:
The action that switches the panel between the checklist and the graph. Only `g` asks for it.
_Avoid_: toggle

**next-plan**:
The action that moves the panel to the next plan of the request. Only Tab asks for it.
_Avoid_: next tab

**other**:
Every **key** that names no other action. The panel reads it as text.
_Avoid_: unknown, ignored

## Screen and selection

**inputTTY**:
Whether watch reads its keys from a terminal. A pipe makes it `false`.
_Avoid_: interactive

**outputTTY**:
Whether watch draws to a terminal. A pipe or a file makes it `false`.
_Avoid_: screen flag

**ScreenWindow**:
The part of the panel's lines to show: `{ framed: true, start: 5, end: 6 }` shows lines 5 up to 6, between the first and last lines.
_Avoid_: viewport, slice

**framed**:
Whether a **ScreenWindow** adds the panel's first and last lines around its body lines.
_Avoid_: boxed

**count**:
How many lines the panel has, its first and last lines included, such as 7.
_Avoid_: height

**rows**:
How many rows the terminal has, such as 3.
_Avoid_: lines, height

**at**:
The pointer's line among the body lines between the first and last lines, or -1 when no pointer was found.
_Avoid_: cursor

**Expected target**:
The target a picker showed for a numbered row, such as `a12e`. `hasExpected` says whether a picker gave one.
_Avoid_: selection id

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
What the function promises about `\result`, the value it returns, for every key.
_Avoid_: postcondition

**<==>**:
"exactly when": `\result === "switch-view" <==> key === "g"` says the result is `"switch-view"` for `g` and for no other key.
_Avoid_: iff

## Relationships

- Each **key** has exactly one **WatchAction**, and nine of the ten actions each have a fixed set of keys.
- A **key** that is in none of the nine sets is **other**.
- The tests in watch-rules.test.ts call `watchAction` itself, so each one holds through its contract alone.

## Flagged ambiguities

- "g" means the lower-case letter only. A capital G and Alt-g are **other**.
- "Tab" means the character with code 9 only. Shift-Tab, which the terminal sends as Esc `[` `Z`, is **other**.
- The contract writes Esc and Ctrl-C as the characters themselves, which most editors show as nothing. They sit inside the quotes of the up, down, open, page-up, page-down, close and interrupt clauses.
- This feature changes `watchAction` alone. The other rules in watch-rules.ts, `missingTerminal`, `screenWindow` and `currentSelection`, came with their proofs in #662, and this feature leaves them unchanged. The plan shows them because their tests share watch-rules.test.ts with the key tests.

## Trusted Computing Base

**lsc-translation** *(assumed)*:
LemmaScript's translator writes Lean that means what the TypeScript means, control characters in strings included. Nothing checks this translation. The Node tests run the same tests on the TypeScript. → [`watch-rules.ts:7-28`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L7-L28)

**Numbers are whole numbers** *(assumed)*:
The proofs read each `number` as a whole number of any size. `watchAction` does no arithmetic. `screenWindow` adds and subtracts line counts, which stay exact for any terminal's size. → [`watch-rules.ts:45-62`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L45-L62)

**Plain data** *(assumed)*:
The values the rules read from their callers are plain strings, booleans and numbers, and the JavaScript standard library is unchanged. The checker checks this only inside watch-rules.ts. → [`watch-rules.ts:7-28`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch-rules.ts#L7-L28)

**The callers in watch.ts** *(assumed)*:
`splitKeys` cuts the terminal's input into whole keys. `panelKeyOf` hands every action but close, interrupt and other to the panel, and the panel switches view on switch-view and moves on from the plan shown, or from the last plan Tab chose while that plan is still in the record, on next-plan while a plan is shown. A p that watchAction calls other reaches the panel, which reads it as the PanelKey paste. Ctrl-C ends the watch, and close goes back or closes. `screenLines` finds the pointer's line and passes a whole number of rows to `screenWindow`. `watchRefusal` refuses watch with `missingTerminal`'s words. The tests in progress-watch.test.ts and the panel's own tests cover these calls. → [`watch.ts:77-84`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch.ts#L77-L84), [`watch.ts:101-105`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch.ts#L101-L105), [`watch.ts:60-66`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch.ts#L60-L66), [`watch.ts:183-187`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/watch.ts#L183-L187), [`view.ts:495-507`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/view.ts#L495-L507)

**The key readers in Atomic and Pi** *(assumed)*:
Atomic and Pi don't call `watchAction`. Their `panelKeyOf` reads the arrows, Enter, Page Up, Page Down, g, Tab, j, k and p through `matchesKey`, and `isClose` reads Esc and q the same way. So the Kitty keyboard protocol's forms of these keys work too, such as Esc `[` `1` `0` `3` `u` for g. Atomic's tests cover g, j, k and q in that form, and Pi's cover g, j and k. → [`atomic-extension/index.ts:20-21`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/atomic-extension/index.ts#L20-L21), [`atomic-extension/index.ts:85`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/atomic-extension/index.ts#L85), [`pi-extension/index.ts:20-21`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/pi-extension/index.ts#L20-L21), [`pi-extension/index.ts:87`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/pi-extension/index.ts#L87), [`atomic-extension/test/extension.test.ts:166-229`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/atomic-extension/test/extension.test.ts#L166-L229), [`pi-extension/test/extension.test.ts:166-203`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/apps/pi-extension/test/extension.test.ts#L166-L203)

**The caller in progress-cli.ts** *(assumed)*:
`open` passes whether the picker gave a target, that target, and the digest of the row's current target to `currentSelection`. It refuses the open when the result is false. → [`progress-cli.ts:386-389`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/progress-cli.ts#L386-L389)

</details>
