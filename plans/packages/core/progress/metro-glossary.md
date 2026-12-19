[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## The map

**Metro map**:
The /pdd-graph drawing that shows a plan's eight **milestones** as **stations** on one line, which **snakes** down the map when the width is short.
_Avoid_: graph, chart

**Milestone**:
One of a plan's eight stages, numbered 0 to 7: intent, contracts, reviewers, plan, approval, code+proof, security and ship.
_Avoid_: phase, step

**Station**:
A **milestone** drawn on the line: its mark, such as `●`, with its **label** under it, such as `reviewers`, and its **notes** below that.
_Avoid_: node, stop

**Row**:
One run of **stations** across the map. Rows count from 0. With 3 stations a row, row 2 holds stations 6 and 7: security and ship.
_Avoid_: line, lane

**Snake order**:
The order a reader follows the line: row 0 left to right, row 1 right to left, row 2 left to right, and so on.
_Avoid_: zigzag, boustrophedon

**perRow**:
How many **stations** each **row** holds, such as 3. The last row may hold fewer.
_Avoid_: columns, width

**perRowChoice**:
Choice `j` of **perRow**, most first. Choices 0 to 6 are 8, 6, 5, 4, 3, 2 and 1, and any later index holds 0, which is no choice. `perRowChoice(1)` is 6.
_Avoid_: option

**fits**:
For each choice `j`, whether the map fits the width with **perRowChoice** `j` stations a row, such as `[false, true]`. metro.ts works it out with **fitsWidth**.
_Avoid_: fit flags

**Slot**:
A **station**'s place in its **row**, counted from 0 in the order the run reaches it. On a right-to-left row, slot 0 is the rightmost station.
_Avoid_: index, position

**leftward**:
Whether a **row** runs right to left, as **runsLeft** says.
_Avoid_: reversed

**gap**:
The 12 columns from one **station** to the next on a row. Contracts that metro-rules.test.ts proves through write it as 12.
_Avoid_: spacing, pitch

**margin**:
The 2 columns left of a row's first **station**, which hold the **turn** at the left edge. Contracts that metro-rules.test.ts proves through write it as 2.
_Avoid_: indent, padding

**Narrow map**:
A map under 5 columns wide. It stands every **station** at column 0 and draws no **turns**.
_Avoid_: tiny mode, fallback

## Texts on the map

**Label**:
A **station**'s short name under its mark, such as `contracts`.
_Avoid_: caption, title

**Note**:
A line under a **station**'s **label**, such as `⟲ 2 of 5`, `redone ×1`, `⇄ 2 repairs` or `may stop`.
_Avoid_: annotation, badge

**Stage tag**:
The line above a stage's first **station**: the stage's mark and name, such as `● Plan`. Its count, such as `2 of 5 done`, follows when there's room.
_Avoid_: header, group label

**bare**:
How many columns a **stage tag** takes without its count, such as 6 for `● Plan`.
_Avoid_: short width

**count**:
How many columns a **stage tag**'s count takes, such as 13 for `  2 of 5 done` with its two leading spaces.
_Avoid_: tally

**nextTag**:
The column of the nearest **stage tag** to its right on the same **row**, or the **turn**'s column when no tag comes before the turn.
_Avoid_: neighbour

**Turn**:
Where the line goes down from one **row** to the next. It is at the right edge after a left-to-right row, and at column 0 after a right-to-left row.
_Avoid_: bend, corner

**ends**:
The columns where each **label**, **note**, **stage tag** and **stub** of the map ends, such as `[46, 45, 10]`.
_Avoid_: widths

**Side track**:
A move back between two **stations** of one **row**, drawn above that row. It runs from the station it left to the station it redid, with its time: `┏━ ↩ 14:02 ━┓`.
_Avoid_: arc, loop

**Corner**:
One end of a **side track**, at a **station**'s column. Corners at columns 14 and 26 leave 11 columns between them.
_Avoid_: end cap

**span**:
How many **gaps** a **side track** covers, such as 1 from the contracts to the reviewers.
_Avoid_: length

**spare**:
The columns between a **side track**'s **corners** that its label leaves empty, such as 2.
_Avoid_: padding

**Stub**:
A move back between **stations** on different **rows**, drawn above the station it left. It names where it went, such as `↩ to contracts · 16:40`.
_Avoid_: pointer, branch

**Leg**:
A line that runs down from a **side track** or a **stub** to its **station**, such as the line down column 26 to code+proof.
_Avoid_: stem, drop

**leg**:
The column of a **leg** that a **stub** or **fold** below it must not cover, such as 26.
_Avoid_: stem column

**unicode**:
How many columns a text takes in Unicode, such as 22 for `↩ to contracts · 15:16`.
_Avoid_: width

**ascii**:
How many columns the same text takes in the **ASCII style**, such as 23 for `<- to contracts - 15:16`.
_Avoid_: plain width

**ASCII style**:
The map drawn with ASCII symbols only, when the terminal has no Unicode: `x` marks a done station and `=` a travelled line.
_Avoid_: plain mode

**Fold**:
The one `+N earlier` line that holds a **station**'s older moves back, past the three most recent, such as `+2 earlier`.
_Avoid_: collapse, overflow

**Room**:
How many columns a text may use, such as 11 for a **label** at 80 columns.
_Avoid_: budget, space

**Ellipsis**:
The character that ends a cut text: `…` in Unicode, `.` in ASCII. It takes one column.
_Avoid_: dots

**natural**:
How many columns a drawn line has before it is cut, its trailing blanks left out, such as 30.
_Avoid_: raw width

**Width**:
The columns the map may use: the panel's inside, which is the terminal's columns less 4, or `--width` when printed. It is at least 1.
_Avoid_: size, columns

## The map's drawing

**fits**:
The seven flags the layout keeps, one for each choice of stations a row, 8, 6, 5, 4, 3, 2 and 1: whether that choice's texts fit the width.
_Avoid_: fit mask

**tagText**:
A stage tag's text for a room and a style: its mark, then its name cut beside the wider of the two styles' marks, so both styles keep the same words.
_Avoid_: tag label

**redoneNote**:
The redone note under a station, such as "redone ×6".
_Avoid_: redo text

**repairsNote**:
The repairs note under security testing: "1 repair" for one, "N repairs" for more.
_Avoid_: repair text

**MapStation**:
A station as metro-map.ts reads it: its milestone, status, whether it is selected, its tries in words, its loop's cap, and how often it was redone and repaired.
_Avoid_: node

**MapMove**:
A move back or a fold as the map reads it: the station it left, the station it went back to, whether it is a fold, its time, how many moves it folds, and whether it is selected.
_Avoid_: edge, jump

**MapTag**:
A stage tag above the first station of a counted stage: its station, its name, status, and how many of its steps are done of how many.
_Avoid_: header

**MetroLayout**:
Where everything goes: whether the map is narrow, stations a row, the turn's column, the height, and each station's row, slot and column, each row's lines, and each move's line and start.
_Avoid_: positions

**MapCommand**:
One thing to draw: a text **put** at a row and column with its tones, or a line down, with whether it is a track and whether it is selected.
_Avoid_: draw call

**MapDrawing**:
The commands that draw a map, where its labels start (`labelStart`), where its marks start (`markStart`), and which command is selected.
_Avoid_: scene

**MetroDrawing**:
What **metroMap** returns: the rows of cells, their tones and owners, whether two parts overlap, the layout, the commands and the selected command.
_Avoid_: output

**MapCells**:
What **metroCompose** returns: rows of cells, tones and owners, and whether two parts overlap.
_Avoid_: grid

**Overlap**:
Two parts on one cell, or a line down that runs into text. The map reports it; metro.ts then throws, and the panel shows the checklist.
_Avoid_: collision

**Owner**:
The command whose character a cell shows.
_Avoid_: source

**noStation**:
-1: no station or move is selected.
_Avoid_: none

**SnakePlaces**:
Each station's row and slot, as **placeSnake** gives them.
_Avoid_: slots array

**stationLine**:
The row of the map that holds station `i`'s line.
_Avoid_: line index

**numberAt**:
Number `i` of a list, or a fallback past its end, so a clause can read any index.
_Avoid_: get

**textAt**:
Text `i` of a list, or "" past its end.
_Avoid_: get

**commandAt**:
Command `c` of a list, or an empty command past its end.
_Avoid_: get

**cellAt**:
Cell `x` of row `y`, or a blank past the grid.
_Avoid_: get

**labelRoom**:
How many columns a station's label, note or stage tag may use at a width, as metro-rules.ts's entrypoint of that name gives it.
_Avoid_: label width

**stubRoom**:
How many columns a stub's or fold's text may use at a width, as metro-rules.ts's entrypoint of that name gives it: the width less the margin, since a stub stands on a line of its own.
_Avoid_: stub width

**stationMark**:
A station's mark on the line, one column wide: ✓ ● ○ ✗, or x * o ! in ASCII.
_Avoid_: icon

**statusTone**:
A status's tone code: d done, n now, t to do, s stopped.
_Avoid_: colour

**labelTone**:
A label's tone code, as the checklist's: plain when done or stopped, g (strong) now, m (muted) to do.
_Avoid_: label colour

**repeated**:
A text repeated a number of times, such as one tone code for each character of a label.
_Avoid_: pad

**plainCell**:
A character as a cell shows it: a control character becomes a space.
_Avoid_: sanitize

**isControl**:
Whether a character is a C0 or C1 control, one a terminal acts on rather than shows.
_Avoid_: escape test

**selectedFrom**:
The first selected station from a place on, or -1.
_Avoid_: selection index

**selectedMoveFrom**:
The first selected move from a place on, or -1.
_Avoid_: selection index

**mayStop**:
Whether "may stop" stands under a station: security testing, before it's done.
_Avoid_: stop flag

**notesUnder**:
How many notes stand under a station.
_Avoid_: note count

**triesWord**:
A loop's note in words, such as "try 2 of 5".
_Avoid_: tries string

**capNote**:
The note of a loop that hasn't started: how many tries it takes at most.
_Avoid_: limit note

**glyph**:
Each symbol of the map, in Unicode and in ASCII.
_Avoid_: character table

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
What every caller must make true, such as `span >= 1`.
_Avoid_: precondition

**//@ pure**:
Marks a function that a contract may call. LemmaScript reads its body as its meaning.
_Avoid_: helper

**//@ type**:
Gives a variable a type in the proof only, such as `nat`. `//@ type at nat` makes the loop's `at` a whole number from 0 up.
_Avoid_: cast

**nat**:
A whole number from 0 up.
_Avoid_: unsigned

**forall**:
"for every": `forall(i: nat, i < fits.length ==> !fits[i])` says no choice fits.
_Avoid_: all

**exists**:
"for some": `exists(i: nat, i < fits.length && fits[i])` says some choice fits.
_Avoid_: any

**<==>**:
"exactly when": `a <==> b` holds when both are true or both are false.
_Avoid_: iff

**==>**:
"if": `a ==> b` means that when `a` holds, `b` holds too.
_Avoid_: implies arrow

**%**:
The remainder after division: `row % 2 === 1` holds for rows 1, 3 and 5.
_Avoid_: mod

## Relationships

- A **metro map** has one **station** per **milestone**, eight in all, on **rows** of **perRow** stations each, the last row possibly shorter.
- Each **row** after the first starts at a **turn**, and **rows** alternate between left to right and right to left.
- A move back is a **side track** when its two **stations** share a **row**, and a **stub** when they don't.
- A **station** has at most one **fold**, above its **side tracks** and **stubs**.
- metroRows asks **stationsPerRow** for **perRow** and then asks the other rules for each column, turn and **room**.
- Each text has a Unicode and an ASCII form, and the layout reserves the wider of the two in both styles.
- A **stub** or **fold** below a **side track** or another **stub** on its **row** starts clear of their **legs**.

## Flagged ambiguities

- Each title states a promise of the whole map from the design. Each contract states the one number its rule decides. For example, "No row is wider than the width" over **fitsWidth** says only that the **turn** plus 1 is at most the **width**. metro.ts puts the rules together, and its tests check the whole map.
- "Narrow" has two meanings. A **narrow map** is under 5 columns. Between 5 and 14 columns the map keeps its **margin**, and a **label** gets the width less 4.
- `perRowChoice`'s contract states its whole table as a `// Note:`, not as an invariant. `stationsPerRow`'s contract names it, and `stationsPerRow` takes a flag only where the table holds a choice.
- `stationsPerRow` trusts **fits** as given. It never checks the width itself.
- "ASCII changes only the symbols" means one layout in both styles: the same rows, turns and places for every item. Where the two forms differ in width, Unicode gives up the room ASCII needs. A tag then drops its count in both styles, and a turn moves right in both.
- The contracts write 12 for the **gap** and 2 for the **margin**, because LemmaScript carries no constant of metro-rules.ts into another file's proofs.

## Trusted Computing Base

**lsc-translation** *(assumed)*:
LemmaScript's translator writes Lean that means what the TypeScript means. Nothing checks this translation. The Node tests run the same tests on the TypeScript. → [`metro-rules.ts:21-252`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L21-L252)

**Numbers are whole numbers** *(assumed)*:
The proofs read each `number` as a whole number of any size. metro.ts passes whole numbers of columns, rows and stations, far below 2^53, and rows from 0 up, where JavaScript's `%` and the proof's agree. → [`metro-rules.ts:71-252`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L71-L252)

**Plain data** *(assumed)*:
The arrays the rules read, **fits** and **ends**, are plain arrays of their declared types, with no getters, setters or proxies. The JavaScript standard library is unchanged. The checker checks this only inside metro-rules.ts. → [`metro-rules.ts:40-172`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L40-L172)

**The caller in metro.ts** *(assumed)*:
`metroRows` reads the Plan, Prove and Ship groups into **MapStation**, **MapMove** and **MapTag** values, calls **metroMap**, and turns its cells and tones into spans. A width that isn't a safe integer draws nothing. It places each move at the station of the milestone its `jump.from` names, sorts the moves by that station in history order, and leaves out a move whose source or target milestone has no station, with its selection, so every move leaves a station of the map and every move that isn't a fold goes back to one, as **metroMap** requires. It leaves out an item whose milestone isn't one of the eight, 0 to 7, with its moves and its selection. It writes each lone UTF-16 half, each character outside the Basic Multilingual Plane and each character wider than one column as U+FFFD. It throws when the map reports an **overlap**, and the panel then shows the checklist in place of the graph. This adapter is tested, not proven: no clause says the map draws the checklist's items. Tests draw the fixture runs at every width from 1 to 120 in both styles, check that each item is drawn once, and pin the move's source, the dropped move and the U+FFFD mapping. A differential run, not kept as a test, matched 705,000 renders with the map before the rewrite, apart from the stage tags the second review changed on purpose. → [`metro.ts:30-64`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro.ts#L30-L64), [`metro.ts:91-98`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro.ts#L91-L98)

**The callers in render.ts** *(assumed)*:
`progressGroups` builds the items both drawings read. It measures and cuts text in terminal columns through columns.ts's `columnsOf` and `fitColumns`, where a wide character or an emoji takes two. A move back's key is `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, where `n` counts identical moves before it. A fold's key is `fold:plan:<slug>:<milestone>`. Tests check that a title in wide characters keeps its chat cue in both views, and that a different move at the same time never takes over a move's key. → [`render.ts:324-341`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/render.ts#L324-L341), [`render.ts:122-126`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/render.ts#L122-L126), [`columns.ts:26-67`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/columns.ts#L26-L67), [`progress-render.test.ts:498-509`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/test/progress-render.test.ts#L498-L509), [`progress-render.test.ts:511-521`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/test/progress-render.test.ts#L511-L521)

</details>
