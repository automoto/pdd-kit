[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## The compact line

**Compact line**:
The drawing for a small terminal: the eight stations as one line of marks, hooks above the stations moved back to, the run's label under its station, and the stage names under that.
_Avoid_: mini map, sparkline

**Pitch**:
The gap between two marks, in columns, from 2 to 12. Station `i` stands at column 2 + pitch × i.
_Avoid_: spacing, step

**Hook**:
↩× and a count above a station that moves went back to, such as ↩×2. In ASCII it starts with <.
_Avoid_: badge, flag

**Hook row**:
One of the rows above the line that hold hooks, counted from the line up.
_Avoid_: lane

**Run station**:
The station the run is at: the one now or stopped, else the last one done, else the first.
_Avoid_: current station

**Stage name**:
Plan, Prove or Ship, under the first station of its stage: column 2, 2 + 5 × pitch and 2 + 7 × pitch.
_Avoid_: group label

**CompactPiece**:
One piece of the drawing: its row, column, text and tone. An empty text draws nothing.
_Avoid_: span, cell

**CompactDrawing**:
What **compactDrawing** returns: its rows, its hook rows, and its pieces: 31 on the line, 2 in the label, 3 stage names and 24 hook pieces.
_Avoid_: output

**Slot**:
A piece's fixed place in its list. On the line, slot 0 and 30 are the outer brackets, slot 1 + 4 × k is station k's mark, and slots 2 + 4 × k to 4 + 4 × k are the gap after it. Among the hooks, slot 3 × k + 1 is station k's hook, with a bracket slot on each side.
_Avoid_: index

**LabelText**:
A label's two parts: its head, the short name or its cut, and its tail, the words in parentheses.
_Avoid_: label pair

**StagesShown**:
Whether each of Plan, Prove and Ship shows its name.
_Avoid_: stage flags

**pitchFor**:
The **pitch** for a width: the widest from 12 down to 3 at which every name fits from its station's column, else 2.
_Avoid_: gap rule

**runStation**:
The **run station** of a list of statuses.
_Avoid_: current index

**hookRows**:
The **hook row** each station's hook stands on, or -1 for a station with no hook.
_Avoid_: stacking

**hookRowCount**:
How many **hook rows** the hooks need: one more than the highest, or 0.
_Avoid_: height

**stagesShown**:
Which **stage names** show for a pitch, a width and the run's stage.
_Avoid_: stage filter

**lineMarkOf**:
A status's one-column mark on the line: ✓ ● ○ ✗, or x * o ! in ASCII.
_Avoid_: icon

**lineGlyph**:
A gap's end symbol: ━ into a station reached and ┄ into one to do, = and - in ASCII.
_Avoid_: line char

**lineRun**:
Ten of a gap's symbols in a row, cut to a gap's middle.
_Avoid_: line string

**hookGlyph**:
A hook's start: ↩× in Unicode and <-x in ASCII.
_Avoid_: arrow

**stageOf**:
A station's stage: 0 for Plan (stations 0 to 4), 1 for Prove (5 and 6), 2 for Ship (7).
_Avoid_: group of

**digitsOf**:
A count from 0 to 99 as its decimal digits, such as "42".
_Avoid_: toString

**digitChar**:
One digit's character, "0" to "9".
_Avoid_: char code

**tensOf**:
A count's tens digit, such as 5 for 57.
_Avoid_: divide

**statusWord**:
A status in the checklist's words: done, now, to do or stopped. Each station's words start with it, so a station under way can't be labelled stopped.
_Avoid_: status label

**plainChar**:
Whether a character is printable ASCII or ×: one column and one code unit, so JavaScript and Lean count it alike.
_Avoid_: safe character

**cutMark**:
The end of a cut name: … in Unicode, . in ASCII, one column each.
_Avoid_: ellipsis

**joinAll**:
The checklist's words joined with a comma and a space, such as "now, try 2 of 5".
_Avoid_: join

**wordsIn**:
The joined words after a space, in parentheses, such as " (now)", or "" for no words.
_Avoid_: format

**pieceAt**:
Piece `k` of a list, or an empty piece past its end.
_Avoid_: get

**statusAt**:
Status `k` of a list, or to do past its end.
_Avoid_: get

**countAt**:
Count `k` of a list, or 0 past its end.
_Avoid_: get

**stringAt**:
Text `k` of a list, or "" past its end.
_Avoid_: get

**flagAt**:
Flag `k` of a list, or false past its end.
_Avoid_: get

**hookRowAt**:
Hook row `k` of a list, or -1 past its end.
_Avoid_: get

**pickWords**:
Station `k`'s words, for each of the eight.
_Avoid_: get

**labelFor**:
The run's label in a room: its station's short name, or its cut, then as many of the checklist's words as fit, in parentheses.
_Avoid_: label writer

**State A**:
The run the tests draw most: intent and the contracts done, the reviewers now at try 2 of 5, the rest to do, and the contracts redone once.
_Avoid_: fixture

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

- A **compact line** has eight marks, one **label**, at most three **stage names**, and one **hook** per station moved back to, at most seven.
- A **hook** stands on one **hook row**, and two hooks on one row never touch, brackets included.
- The **run station** has the only label.

## Flagged ambiguities

- "Selected" means one station's mark or the hooks of one move back. Settled: the panel finds the selected item once by its key, and the line and the row below show that same item; a station's key that a move back shares selects the station alone, and a key a move back shares with a later station selects the move.
- "Cut": below 22 columns the run's name may be cut; from 22 columns no text is cut.

## Trusted Computing Base

**The adapter compactRows in compact-drawing.ts** *(assumed)*:
It reads the Plan, Prove and Ship groups into the core's eight statuses, counts, words and selection, writes each piece into rows of spans, and fits each row to the width. It leaves out control characters and writes any other character outside **plainChar** as "?". A count above 99 isn't drawn: the panel shows the checklist. It finds the selected item once by its key, and starts each station's words with its status in the checklist's words, as **compactDrawing** requires. Row assembly has no contract of its own: it throws on an overlap, and the panel then shows the checklist. It is tested, not proven: no clause says the line draws the checklist's items. → [`compact-drawing.ts:78-99`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-drawing.ts#L78-L99)

**The switch rule's inputs in view.ts** *(assumed)*:
`graphViewRows` measures the tallest box any selection gives and whether the chosen drawing cuts a text in the style it is drawn in, and hands both to **panelDrawing**. A height or width that isn't a whole number skips the rule and draws what was asked for: the chosen drawing, or the compact line when it is forced, at the width rounded down, or at 80 columns when the width isn't finite or is below 1. Tests check these numbers against the §5.7 fixtures. → [`view.ts:442-459`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/view.ts#L442-L459)

**lsc-translation** *(assumed)*:
LemmaScript's translator writes Lean that means what the TypeScript means. Nothing checks this translation. The Node tests run the same proof tests on the TypeScript. → [`compact.ts:277-357`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact.ts#L277-L357)

**How a terminal draws a row** *(assumed)*:
Every text the core places is one column a character. The terminal's own drawing of those characters isn't checked. → [`compact-drawing.ts:78-99`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/compact-drawing.ts#L78-L99)

</details>
