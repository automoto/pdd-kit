[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## The chart

**Flow chart**:
The /pdd-graph drawing that shows a plan's eight **milestones** as **boxes** on one vertical **spine**, read top to bottom.
_Avoid_: graph, diagram

**Milestone**:
One of a plan's eight stages, numbered 0 to 7: intent, contracts, reviewers, plan, approval, code+proof, security and ship.
_Avoid_: phase, step

**Box**:
A **milestone** drawn on the **spine**, such as `[ ✓ intent ]`. A milestone that decides something is a question, such as `< ● reviewers? >`.
_Avoid_: node, station

**Spine**:
The vertical line every **box** is centred on. Its column is the **axis**.
_Avoid_: trunk, main line

**axis**:
The column of the **spine**, such as 29.
_Avoid_: centre

**band**:
The **spine**'s column for a width, before the labels or the boxes push it right. It is 29 below 70 columns and 33 from 70, and 2 more in ASCII.
_Avoid_: default column

**spineBand**:
The rule that gives the **band**. `spineBand(84, false)` is 33.
_Avoid_: band rule

**Stage tag**:
A stage's mark and name at the left of its first **box**, such as `● Plan`, or `[>] Plan` in ASCII.
_Avoid_: header, group label

**tagWidth**:
How wide a **stage tag** is at most: 7 columns in Unicode, 9 in ASCII. `tagWidth(true)` is 9.
_Avoid_: tag size

**Jump**:
A move back from one **box** to an earlier one, such as the reviewers sending the contracts back at 14:02.
_Avoid_: move back, regression

**Return line**:
One vertical line left of the **spine** for each **box** that **jumps** went back to. Every jump into that box joins it.
_Avoid_: rail, loop line

**rank**:
A **return line**'s place from the left, from 0. The line into the lowest box jumped back to has rank 0.
_Avoid_: order

**railColumn**:
The column of the **return line** with a given **rank**: `tagWidth + 1 + 2 × rank`. In ASCII, rank 2 stands at column 14.
_Avoid_: rail position

**rails**:
How many **return lines** the chart has, such as 2.
_Avoid_: line count

**free**:
The first column right of the **stage tags** and of every **return line**, where the **jumps**' labels start, such as 12.
_Avoid_: label column

**freeColumn**:
The rule that gives **free**: `tagWidth + 1 + 2 × rails`. With 2 rails in Unicode, it is 12.
_Avoid_: free rule

**labelLen**:
How long the longest **jump** label is, such as 13 for ` no: ↩ 14:02 `.
_Avoid_: label width

**half**:
Half a **box**'s length, rounded down, such as 7 for a box 15 long.
_Avoid_: radius

**halfOf**:
The rule that gives **half**. `halfOf(16)` is 8.
_Avoid_: halve

**len**:
How long a **box** is in columns, such as 15 for `[ ✓ contracts ]`.
_Avoid_: size

**Arrow**:
The line from a **return line**'s corner into the **box** its jumps went back to, ending in `▶`.
_Avoid_: connector

**rail**:
The column of the **return line** an **arrow** starts from, such as 8.
_Avoid_: rank

**left**:
The column a **box** starts at, such as 22.
_Avoid_: x

**Security loop**:
The repair loop right of the security **box**: an arm that runs down from the box and back. Its label counts the repairs, such as ` 2 repairs `.
_Avoid_: retry loop

**right**:
The column right after the security **box** ends, such as 41.
_Avoid_: box end

**repairLen**:
How long the **security loop**'s label is at most, such as 11 for ` 9 repairs `.
_Avoid_: label width

**Stops**:
Security's two dead ends, `blocked · stop` and `failed · stop`. From 70 columns they can stand side by side across the **spine**.
_Avoid_: exits, errors

**leftLen**:
How long the blocked stop left of the **spine** is, such as 19 for `blocked · stop ◀┄┄┄`.
_Avoid_: stop width

**asciiAxis**:
The ASCII chart's **axis**. **asciiFree** and **asciiLeftLen** are its **free** and **leftLen**.
_Avoid_: second axis

**asciiFree**:
The ASCII chart's **free**, such as 12 with one **return line**.
_Avoid_: second free

**asciiLeftLen**:
The ASCII chart's **leftLen**, such as 19.
_Avoid_: second length

**Branch**:
A **jump** listed under its **box** when the chart has no **return lines**, such as `├─ no ─▶ ↩ 14:02 to contracts`.
_Avoid_: stub, fork

**Narrow chart**:
The chart with each **jump** as a **branch**. It applies below 57 columns, or when some row would be too wide in either style.
_Avoid_: compact mode

**Shape**:
One way to write a row of the **narrow chart**, fullest first. A branch goes from `├─ no ─▶ ↩ 12:07 to contracts` down to `contracts 12:07`, `con 12:07` and `con`.
_Avoid_: variant, form

**Shortest distinct name**:
The shortest start of a box's short name that starts no other box's name, such as `con` for the contracts and `cod` for code+proof.
_Avoid_: abbreviation

**lengths**:
How long each row or each **shape** is in Unicode, such as `[56, 40]`. **asciiLengths** holds the same in ASCII.
_Avoid_: widths

**asciiLengths**:
How long each row or each **shape** is in ASCII, such as `[56, 42]`.
_Avoid_: ASCII widths

**room**:
How many columns a row may use, such as 10.
_Avoid_: budget

**Ellipsis**:
The text that ends a cut row: `…` in Unicode, one column, and `...` in ASCII, three columns.
_Avoid_: dots

**ellipsis**:
How long the **Ellipsis** is: 1 in Unicode, 3 in ASCII.
_Avoid_: dots length

**Part**:
The rows one **box** takes in the chart. It holds the box, its notes, its jumps and the line down to the next box, and its stage tag in the **narrow chart**. Each part takes at least 1 row.
_Avoid_: section, block

**heights**:
How many rows each **part** takes, in **milestone** order, such as `[3, 1, 4]`.
_Avoid_: sizes

**rowsBefore**:
How many rows the **parts** of the first `n` **boxes** take. For heights `[3, 1, 4]`, `rowsBefore(heights, 2)` is 4.
_Avoid_: offset

**lead**:
How many rows into its **part** a **box** goes, such as 1 below its **stage tag** in the **narrow chart**.
_Avoid_: offset

**ASCII style**:
The chart drawn with ASCII symbols only, such as `[x]` for done and `+` for a corner, when the terminal has no Unicode.
_Avoid_: plain mode

**Width**:
The columns the chart may use: the panel's inside, which is the terminal's columns less 4, or `--width` when printed. It is at least 1.
_Avoid_: size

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
What every caller must make true, such as `left >= rail + 2`.
_Avoid_: precondition

**//@ pure**:
Marks a function that a contract may call. LemmaScript reads its body as its meaning.
_Avoid_: helper

**//@ type**:
Gives a variable a type in the proof only, such as `nat`. `//@ type len nat` makes `halfOf`'s length a whole number from 0 up.
_Avoid_: cast

**//@ decreases**:
A number that each recursive call or loop pass makes smaller, so the proof knows it ends.
_Avoid_: variant

**nat**:
A whole number from 0 up.
_Avoid_: unsigned

**forall**:
"for every": `forall(r: nat, r < rails ==> ...)` speaks of every **return line**.
_Avoid_: all

**<==>**:
"exactly when": `a <==> b` holds when both are true or both are false.
_Avoid_: iff

**==>**:
"if": `a ==> b` means that when `a` holds, `b` holds too.
_Avoid_: implies arrow

## Relationships

- A **flow chart** has one **box** per **milestone**, eight in all, each in its own **part**, on one **spine**.
- Each **box** that **jumps** went back to has one **return line**, and every jump into it joins that line.
- The chart keeps its **return lines** when **wideFits** allows them, and is the **narrow chart** otherwise, in both styles alike.
- Each row of the **narrow chart** takes one **shape**, picked by **shapeIndex** from both styles' **lengths**.
- flowRows asks the rules for every column, length and choice, and places each **part** at its **boxRow**.

## Flagged ambiguities

- Each title states a promise of the whole chart from the design. Each contract states the one number its rule decides, and flow.ts puts the rules together. For example, "No row is wider than the width" over **wideFits** says only which layout the rule allows. flow.ts cuts each narrow row with **keptChars**, and a test checks every width from 1 to 120.
- "The ASCII style changes only the symbols" means one layout in both styles. Both make the same choice of **return lines** or **branches**, arrange the **stops** alike and give each row the same **shape**. ASCII columns still sit about two further right, because its marks are three wide.
- "No two labels or lines overlap" stands under seven rules. Each states the one distance its rule keeps, such as **railColumn**'s two columns between **return lines**.
- "Branches to different boxes read differently" over **shapeIndex** says only that a row takes a shape that fits whenever its barest shape fits. The barest shape is the **shortest distinct name**, which flow.ts builds, and tests check that branches differ from 3 columns.
- **rowsBefore**'s contract is not read by any proof. It is `//@ pure`, so the proofs use its body.
- A **jump** in the code is a move back in the checklist. This plan says jump, as the code does.

## Trusted Computing Base

**lsc-translation** *(assumed)*:
LemmaScript's translator writes Lean that means what the TypeScript means. Nothing checks this translation. The Node tests run the same tests on the TypeScript. → [`flow-rules.ts:12-251`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L12-L251)

**Numbers are whole numbers** *(assumed)*:
The proofs read each `number` as a whole number of any size. flow.ts passes whole numbers of columns, lengths and rows, far below 2^53. → [`flow-rules.ts:12-251`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L12-L251)

**Plain data** *(assumed)*:
The arrays the rules read, **lengths**, **asciiLengths** and **heights**, are plain arrays of their declared types, with no getters, setters or proxies. The JavaScript standard library is unchanged. The checker checks this only inside flow-rules.ts. → [`flow-rules.ts:136-251`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L136-L251)

**The callers in flow.ts and flow-chart.ts** *(assumed)*:
`flowRows` in flow.ts reads the Plan, Prove and Ship groups into boxes, jumps and the selection, and draws nothing for a width that isn't a safe integer or is below 1, for a ninth milestone, or for groups that aren't a plan the chart can draw. `flowChart` in flow-chart.ts then calls these rules and puts every part in its row, in Unicode and ASCII at once, so the two styles share their parts and differ only in their symbols. flow-chart.ts is tested, not proven: its contracts are kept as `// @` lines that LemmaScript doesn't read, it is in no Lean target, and the trust gate doesn't check it. It checks that each number it hands a proven flow rule or marks.ts is a safe integer before the call, as the class guard LF-3 asks of every caller outside the proofs; the chart's columns and counts always are, so the drawing didn't change. So no proof shows that the drawn rows keep the promises these rules make: each box's mark on its row in its tone, the selection on exactly one row, and no part over another. Tests draw the chart at every width from 1 to 120 in both styles, for every selection, with a regression test for each break the first review found. → [`flow.ts:33-74`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/flow.ts#L33-L74), [`flow.ts:101-107`](https://github.com/githubnext/pdd-kit/blob/34953601a615c10a1c3400c93c5631fc0905529b/packages/core/src/progress/flow.ts#L101-L107), [`flow-chart.ts:2253-2323`](https://github.com/githubnext/pdd-kit/blob/4aac2b35681ac02bd6606a2fe8e3e06e360db86b/packages/core/src/progress/flow-chart.ts#L2253-L2323)

**The callers in render.ts** *(assumed)*:
`progressGroups` builds the items both drawings read. It measures and cuts text in terminal columns through columns.ts's `columnsOf` and `fitColumns`, where a wide character or an emoji takes two. A move back's key is `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, where `n` counts identical moves before it. A fold's key is `fold:plan:<slug>:<milestone>`. Tests check that a title in wide characters keeps its chat cue in both views, and that a different move at the same time never takes over a move's key. → [`render.ts:324-341`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/render.ts#L324-L341), [`render.ts:122-126`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/render.ts#L122-L126), [`columns.ts:26-67`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/columns.ts#L26-L67), [`progress-render.test.ts:498-509`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/test/progress-render.test.ts#L498-L509), [`progress-render.test.ts:511-521`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/test/progress-render.test.ts#L511-L521)

</details>
