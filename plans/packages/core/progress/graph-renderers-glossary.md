[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## The chart and its parts

**Station**:
A milestone as the chart draws it: which milestone (0 to 7), its status, its tries in words ("" for none) and how often it was redone, such as reviewers, now, "try 2 of 5", 0.
_Avoid_: node data, box

**MoveBack**:
A move back as the chart draws it: the milestone it left, the one it went back to, and its time as the chart prints it, such as 2, 1, "14:02".
_Avoid_: edge, jump

**Decision**:
One of the three milestones that decide something: the reviewers (2), the person's approval (4) and security testing (6). Each is drawn as a diamond, its label ending in a question mark.
_Avoid_: question node

**Class**:
The Mermaid style a node draws with: done, now, stopped, or todo for to do. Each sets the node's fill, outline and text colour.
_Avoid_: colour, theme

**stationNode**:
A station as a Mermaid node with a given label: `m<milestone>{"<label>"}:::<class>` for a **decision**, `m<milestone>(["<label>"]):::<class>` for any other.
_Avoid_: node writer

**stationText**:
A station's label before cleaning: its Unicode mark, its short name, "?" on a **decision**, then " · " and its tries when it has some, then " · redone ×N" when it was redone.
_Avoid_: raw label

**stationLabel**:
**stationText** cleaned as **mermaidLabel** cleans it.
_Avoid_: clean label

**mermaidClass**:
The **class** a status draws with: its own name, and todo for to do.
_Avoid_: status style

**mermaidLabel**:
A text cleaned for a quoted Mermaid label: each character **isLabelSyntax** names counts as a space, each run of spaces becomes one, none starts or ends it, and every other character stays in order. It computes **labelFrom** with a loop.
_Avoid_: escape

**labelFrom**:
What a label keeps of a text from a given character on, defined one character at a time. The proofs read it; the code calls **mermaidLabel**, its loop.
_Avoid_: label helper

**isLabelSyntax**:
Whether a character could end a quoted label or its node: a quote, a carriage return, a line feed, a backslash, a bracket of any kind, <, >, |, # or ;.
_Avoid_: unsafe character

**isLabelSpace**:
Whether a character is white space as JavaScript's `\s` reads it.
_Avoid_: whitespace test

**stepCount**:
How many lines the stations take: one per arrow between two stations, or one for a station alone.
_Avoid_: line count

**wayOut**:
1 when security testing is among the stations, so the chart draws its way out, else 0.
_Avoid_: stop flag

**hasMilestone**:
Whether one of the first `n` stations is a given milestone.
_Avoid_: contains

**keptBefore**:
How many of the first `n` moves go back from one station to an earlier station: the ones the chart draws.
_Avoid_: edge count

**lineAt**:
Line `i` of a list of lines, or "" past its end.
_Avoid_: get

**ascending**:
Whether the stations come in milestone order, each milestone at most once. A gap, such as intent, reviewers, security testing, is in order.
_Avoid_: sorted

## Marks and names

**Mark**:
The symbol a status shows: ✓ ● ○ ✗ in Unicode, [x] [>] [ ] [!] in ASCII.
_Avoid_: icon, glyph

**Short name**:
A milestone's name on a drawing's station: intent, contracts, reviewers, plan, approval, code+proof, security, ship.
_Avoid_: abbreviation

**Label**:
A milestone's name on a checklist row, such as "Reviewers agree with the contracts".
_Avoid_: title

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

## Relationships

- A chart has one node per **station** and one thick arrow per **MoveBack** between two stations, in the order the moves were made.
- A **station** has one **mark**, one **short name** and one **class**, all from its status and milestone.
- The checklist uses the **label**, and the drawings use the **short name**, of the same milestone.

## Flagged ambiguities

- "Label" means a checklist row's text in marks.ts and a node's or arrow's quoted text in mermaid.ts. Settled: **Label** is the checklist's text, and a node's text is its **stationLabel**.
- "Move back" and "jump" name the same thing. Settled: this plan says move back.

## Trusted Computing Base

**The adapter mermaidGraph in graph.ts** *(assumed)*:
It reads the record, takes the **stations** from render.ts's `progressGroups` (one per milestone item, in order), the moves from `allMoves` over the drawn plan, and each move's time from its recorded entry through `clockOf`. It returns nothing when the chart has no line. Unit tests cover it: every move back drawn, folded ones included, each with its own time, in history order, a refused move left out, and finished tries. It is tested, not proven. → [`graph.ts:53-61`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/graph.ts#L53-L61)

**progressGroupsOf and allMoves** *(assumed)*:
The items and the moves back the chart reads are proven in the graph-rules plan: the groups and items of the focused plan, and every move back the history records, once each, in history order. → [`graph-rules.ts:498-503`](https://github.com/githubnext/pdd-kit/blob/11be7da57c1316e890deb8184ed942e78885917a/packages/core/src/progress/graph-rules.ts#L498-L503)

**isLabelSpace and isLabelSyntax** *(assumed)*:
Their contracts say only that each call is the function itself, because LemmaScript's clauses read no `\r` and no `\u` escape. A unit test checks both against the regular expressions they replaced on every character of the Basic Multilingual Plane. → [`mermaid.ts:22-36`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L22-L36)

**Characters as Lean reads them** *(assumed)*:
Lean reads a string as its characters, and JavaScript as UTF-16 code units. They agree on text without lone surrogates; render.ts writes a lone surrogate as U+FFFD before the chart sees it. → [`render.ts:119-128`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/render.ts#L119-L128)

**lsc-translation** *(assumed)*:
LemmaScript's translator writes Lean that means what the TypeScript means. Nothing checks this translation. The Node tests run the same proof tests on the TypeScript. → [`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275)

**How GitHub draws Mermaid** *(assumed)*:
The chart is text. Nothing checks how GitHub or another viewer lays it out or colours it. → [`mermaid.ts:253-275`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/mermaid.ts#L253-L275)

</details>
