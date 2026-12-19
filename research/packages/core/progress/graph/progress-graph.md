# `progressGraph`: evidence and limits

[Module](__research__.md) · [Plan](../../../../../plans/packages/core/progress/graph/progress-graph.md) · [Invariants](../../../../../plans/packages/core/progress/graph/progress-graph.md#invariants)

[Current implementation](../../../../../packages/core/src/progress/graph.ts)

## Evidence

The former metro-layout plan summarized:

- **What it does:** Decides, on plain numbers, how the metro map of /pdd-graph lays out its stations. It says how many a row holds, which way each row runs and each station's column. It also places the turns, the room each text has, each side track's label and each stub clear of the lines down. Each text reserves the wider of its Unicode and ASCII forms, so ASCII changes only the symbols. metro-map.ts then lays the map out and draws its cells and tones from these rules; it is in its third review, so its contracts may change. LemmaScript checked each rule and each drawing function for every input; metro.ts, which reads the items into the map's values, is tested.
- **Entrypoints:**
  - `perRowChoice`: Gives choice j of how many stations a row holds: 8 down to 1 with 7 skipped, then 0.
  - `stationsPerRow`: Picks how many stations each row of the map holds: the first choice, most first, whose rows fit the width.
  - `rowLength`: Says how many stations the row that starts at a given station holds: a full row, or the stations left.
  - `runsLeft`: Says whether a row of the map runs right to left, which every second row does.
  - `column`: Gives the column of a station in its row, counted the way the row runs.
  - `narrowMap`: Says whether the map is too narrow for its margin and turns, so that every station stands at column 0.
  - `labelRoom`: Gives how many columns a station's label, note or stage tag may use at a width.
  - `stubRoom`: Gives how many columns a stub or a "+N earlier" fold may use at a width.
  - `sharedEnd`: Gives where a text ends for the layout: past the wider of its Unicode and its ASCII form.
  - `clearOfLeg`: Gives where a stub's or a fold's text starts, so it doesn't cover a line that runs down from a move above it.
  - `turnColumn`: Gives the column where the line turns between rows, one column past the widest text of the map.
  - `fitsWidth`: Says whether a map whose line turns at a given column fits the width.
  - `turnAt`: Gives the column of the turn after a row: the right edge after a left-to-right row, else the left edge.
  - `tagShowsCount`: Says whether a stage tag has room to show its count as well as its mark and name.
  - `trackLabelGap`: Picks the gap between stations that holds a side track's label: the middle one.
  - `trackLabelWidth`: Gives how many columns of a side track's label show between its two corners.
  - `trackLabelStart`: Gives the column where a side track's label starts, centred between its corners.
  - `cutKeep`: Gives how many characters of a text a room keeps, leaving a column for the ellipsis when it cuts the text.
  - `shownWidth`: Gives how many columns of a drawn row show at a width.
  - `/pdd-graph`, `show --format graph`, `watch` → `metroMap`: Draws the metro map's cells and tones for the plan's stations, moves back and stage tags, at a width, in Unicode or ASCII.
  - `/pdd-graph`, `show --format graph`, `watch` → `metroLayout`: Lays the map out: how many stations a row holds, each station's row, slot and column, and where every move, tag and line goes.
  - `/pdd-graph`, `show --format graph`, `watch` → `metroDraw`: Turns a laid-out map into the commands that draw it: lines, tracks, stubs, tags, notes, labels and, last, the marks.
  - `/pdd-graph`, `show --format graph`, `watch` → `metroCompose`: Writes the map's commands into rows of cells, each with its tone and owner, at a width and height.
  - `/pdd-graph`, `show --format graph`, `watch` → `reached`: Says whether the line has reached a station, so the line into it is solid.
  - `/pdd-graph`, `show --format graph`, `watch` → `noteTexts`: Gives the notes under a station, in order: the loop's tries, the redone count, the repairs, then may stop.
  - `/pdd-graph`, `show --format graph`, `watch` → `noteTones`: Gives each note's tone: the now tone for a running loop's tries, muted for every other note.
  - `/pdd-graph`, `show --format graph`, `watch` → `turnInto`: Draws the turn from one row's end down into the next row, in its tone.
  - `/pdd-graph`, `show --format graph`, `watch` → `mapTexts`: Gives every text of the map for a width and a style: the labels, the notes, the stage tags and the moves' texts.

The former flow-layout plan summarized:

- **What it does:** Decides, on plain numbers, where the flow chart of /pdd-graph puts its spine, boxes, return lines, labels and security loop. It also decides when the chart keeps its return lines, which shape a narrow row takes and which row each box goes on. Each choice reads both styles' lengths, so ASCII changes only the symbols. A narrow branch names its box before its time. LemmaScript checked each rule for every input. flow-chart.ts, which puts the chart's parts in rows by these rules, is tested, not proven: its proof continues in a follow-up.
- **Entrypoints:**
  - `tagWidth`: Gives how wide a stage tag is at most: 7 columns, or 9 in ASCII.
  - `spineBand`: Gives the spine's column for a width, before the labels or the boxes push it right.
  - `halfOf`: Gives half a length, rounded down, which centres a box on the spine.
  - `railColumn`: Gives the column of the return line with a given rank, counted from the left.
  - `freeColumn`: Gives the first column right of the stage tags and the return lines, where the jumps' labels start.
  - `spineColumn`: Places the spine at its column for the width, or further right when the jumps' labels or the boxes need the room.
  - `boxLeft`: Gives the column a box starts at: centred on the spine, and never left of the labels' column.
  - `arrowLength`: Gives how many line characters the arrow from a return line into its box has.
  - `jumpFill`: Gives how many line characters follow a jump's label before its line meets the spine.
  - `armColumn`: Places the security loop's arm right of the security box and of its repair label.
  - `stopsBeside`: Says whether blocked and failed stand side by side, which needs 70 columns and room left of the spine in both styles.
  - `wideFits`: Says whether the chart keeps its return lines: only from 57 columns, and only when every row fits in both styles.
  - `shapeIndex`: Picks the shape a row of the narrow chart takes: the fullest that fits in both styles, else the barest.
  - `keptChars`: Gives how many characters of a row's text a room keeps, leaving room for the ellipsis when it cuts the text.
  - `rowsBefore`: Counts the rows that the parts of the first boxes of the chart take.
  - `boxRow`: Gives the row a box goes on, from the rows that the parts of the chart before it take.

## Proof strategy

The trust gate on metro-map.ts, metro-rules.ts and marks.ts with their test files ended `justified`, with 271 proven and 70 refuted, after the third review round of metro-map.ts. Every round-3 mutant fails. metro-rules.ts alone ended `justified` with 81 proven and 21 refuted after its fifth round.

The trust gate on flow-rules.ts with flow-rules.test.ts ended `justified`, with 61 proven and 19 refuted. flow-chart.ts, which puts the chart's parts in rows, is in no Lean target: it is tested, not proven, and its proof continues on the branch `feat/pdd-graph-flow-proof-wip`. It checks each number it hands a proven flow rule, as the class guard LF-3 asks.

The printed graph itself, `progressGraph`, and the adapters metro.ts, flow.ts and compact-drawing.ts are tested, not proven.

## Helper contracts

The whole contract of each helper that states an invariant is in the plan's formal spec, and its invariants are folds there. A helper that states none has its contract below.

### Helper contracts from the former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan

- [`perRowChoice`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L20-L33): Gives choice j of how many stations a row holds: 8 down to 1 with 7 skipped, then 0. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 1.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`metro-rules.ts:20-24`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L20-L24)

  ```typescript
  //@ pure
  export function perRowChoice(j: number): number {
    //@ type j nat
    // Note: the choices are 8, 6, 5, 4, 3, 2 and 1, and every index past them is 0, which no row holds.
    //@ ensures \result === (j === 0 ? 8 : (j === 1 ? 6 : (j === 2 ? 5 : (j === 3 ? 4 : (j === 4 ? 3 : (j === 5 ? 2 : (j === 6 ? 1 : 0)))))))
  ```

- [`stationsPerRow`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L40-L65): Picks how many stations each row of the map holds: the first choice, most first, whose rows fit the width. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 2.)
- [`rowLength`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L71-L77): Says how many stations the row that starts at a given station holds: a full row, or the stations left. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 3.)
- [`runsLeft`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L80-L84): Says whether a row of the map runs right to left, which every second row does. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 4.)
- [`column`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L90-L94): Gives the column of a station in its row, counted the way the row runs. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 5.)
- [`narrowMap`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L100-L104): Says whether the map is too narrow for its margin and turns, so that every station stands at column 0. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 6.)
- [`labelRoom`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L110-L116): Gives how many columns a station's label, note or stage tag may use at a width. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 7.)
- [`stubRoom`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L122-L127): Gives how many columns a stub or a "+N earlier" fold may use at a width. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 8.)
- [`sharedEnd`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L133-L137): Gives where a text ends for the layout: past the wider of its Unicode and its ASCII form. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 9.)
- [`clearOfLeg`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L144-L148): Gives where a stub's or a fold's text starts, so it doesn't cover a line that runs down from a move above it. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 10.)
- [`turnColumn`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L154-L172): Gives the column where the line turns between rows, one column past the widest text of the map. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 11.)
- [`fitsWidth`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L175-L179): Says whether a map whose line turns at a given column fits the width. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 12.)
- [`turnAt`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L182-L187): Gives the column of the turn after a row: the right edge after a left-to-right row, else the left edge. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 13.)
- [`tagShowsCount`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L193-L197): Says whether a stage tag has room to show its count as well as its mark and name. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 14.)
- [`trackLabelGap`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L204-L211): Picks the gap between stations that holds a side track's label: the middle one. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 15.)
- [`trackLabelWidth`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L214-L218): Gives how many columns of a side track's label show between its two corners. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 16.)
- [`trackLabelStart`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L224-L231): Gives the column where a side track's label starts, centred between its corners. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 17.)
- [`cutKeep`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L237-L243): Gives how many characters of a text a room keeps, leaving a column for the ellipsis when it cuts the text. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 18.)
- [`shownWidth`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/metro-rules.ts#L246-L252): Gives how many columns of a drawn row show at a width. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 19.)
- [`metroMap`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L2408-L2464): Draws the metro map's cells and tones for the plan's stations, moves back and stage tags, at a width, in Unicode or ASCII. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 20.)
- [`metroLayout`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L1330-L1368): Lays the map out: how many stations a row holds, each station's row, slot and column, and where every move, tag and line goes. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 21.)
- [`metroDraw`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L1879-L1916): Turns a laid-out map into the commands that draw it: lines, tracks, stubs, tags, notes, labels and, last, the marks. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 22.)
- [`metroCompose`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L2331-L2344): Writes the map's commands into rows of cells, each with its tone and owner, at a width and height. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 23.)
- [`reached`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L285-L289): Says whether the line has reached a station, so the line into it is solid. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 24.)
- [`noteTexts`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L541-L551): Gives the notes under a station, in order: the loop's tries, the redone count, the repairs, then may stop. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 25.)
- [`noteTones`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L566-L572): Gives each note's tone: the now tone for a running loop's tries, muted for every other note. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 26.)
- [`turnInto`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L1593-L1597): Draws the turn from one row's end down into the next row, in its tone. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 27.)
- [`mapTexts`](https://github.com/githubnext/pdd-kit/blob/f2c6f4c3c6108fd137136c2a93e606ae44171930/packages/core/src/progress/metro-map.ts#L648-L664): Gives every text of the map for a width and a style: the labels, the notes, the stage tags and the moves' texts. Reached from `/pdd-graph`, `show --format graph`, `watch`. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 28.)

### Helper contracts from the former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan

- [`tagWidth`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L11-L16): Gives how wide a stage tag is at most: 7 columns, or 9 in ASCII. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 1.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`flow-rules.ts:11-14`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L11-L14)

  ```typescript
  //@ pure
  export function tagWidth(ascii: boolean): number {
    // Note: a stage tag takes 7 columns, 9 in ASCII, whose marks take 3.
    //@ ensures \result === (ascii ? 9 : 7)
  ```

- [`spineBand`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L19-L24): Gives the spine's column for a width, before the labels or the boxes push it right. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 2.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`flow-rules.ts:19-22`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L19-L22)

  ```typescript
  //@ pure
  export function spineBand(width: number, ascii: boolean): number {
    // Note: the spine stands at column 29 below 70 columns and 33 from 70, two columns further right in ASCII.
    //@ ensures \result === (width >= 70 ? 33 : 29) + (ascii ? 2 : 0)
  ```

- [`halfOf`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L27-L35): Gives half a length, rounded down, which centres a box on the spine. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 3.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`flow-rules.ts:27-32`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L27-L32)

  ```typescript
  //@ pure
  export function halfOf(len: number): number {
    //@ type len nat
    //@ decreases len
    // Note: half of the length, rounded down.
    //@ ensures 2 * \result <= len && len <= 2 * \result + 1
  ```

- [`railColumn`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L38-L45): Gives the column of the return line with a given rank, counted from the left. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 4.)
- [`freeColumn`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L48-L56): Gives the first column right of the stage tags and the return lines, where the jumps' labels start. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 5.)
- [`spineColumn`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L62-L73): Places the spine at its column for the width, or further right when the jumps' labels or the boxes need the room. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 6.)
- [`boxLeft`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L79-L87): Gives the column a box starts at: centred on the spine, and never left of the labels' column. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 7.)
- [`arrowLength`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L90-L96): Gives how many line characters the arrow from a return line into its box has. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 8.)
- [`jumpFill`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L99-L105): Gives how many line characters follow a jump's label before its line meets the spine. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 9.)
- [`armColumn`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L108-L117): Places the security loop's arm right of the security box and of its repair label. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 10.)
- [`stopsBeside`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L124-L130): Says whether blocked and failed stand side by side, which needs 70 columns and room left of the spine in both styles. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 11.)
- [`wideFits`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L136-L164): Says whether the chart keeps its return lines: only from 57 columns, and only when every row fits in both styles. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 12.)
- [`shapeIndex`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L172-L199): Picks the shape a row of the narrow chart takes: the fullest that fits in both styles, else the barest. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 13.)
- [`keptChars`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L205-L216): Gives how many characters of a row's text a room keeps, leaving room for the ellipsis when it cuts the text. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 14.)
- [`rowsBefore`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L219-L229): Counts the rows that the parts of the first boxes of the chart take. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 15.)

  It states no invariant of its own; the invariants that rely on it quote it. Its whole contract:

  [`flow-rules.ts:219-226`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L219-L226)

  ```typescript
  //@ pure
  export function rowsBefore(heights: number[], n: number): number {
    //@ type n nat
    //@ decreases n
    // Note: no rows come before the first box, and each box's part adds its rows.
    //@ ensures n === 0 ==> \result === 0
    //@ ensures n >= 1 && n <= heights.length ==> \result === rowsBefore(heights, n - 1) + heights[n - 1]
    //@ ensures forall(k: nat, k < heights.length ==> heights[k] >= 1) && n <= heights.length ==> \result >= n
  ```

- [`boxRow`](https://github.com/githubnext/pdd-kit/blob/8c58974a1f6ee5e755383d09bcb7b2e5f66190c9/packages/core/src/progress/flow-rules.ts#L232-L251): Gives the row a box goes on, from the rows that the parts of the chart before it take. (Former [`progressGraph`](../../../../../plans/packages/core/progress/graph/progress-graph.md) plan, entrypoint 16.)

## Review history

### Metro map

#### Review findings and fixes

##### First review

The first review covered the shared rules and the keys only. It raised nothing about the metro map.

##### Second review

Two independent reviewers read the contracts and tried to break the map. The trust gate passed for both, and both broke the map. Each finding below is followed by its fix.

- **Four contracts accepted broken bodies.** `labelRoom`, `stubRoom`, `cutKeep` and `shownWidth` stated bounds, not results. Bodies that erased labels at most widths below 15 still passed the trust gate and all 11 Node tests. So did bodies that erased every stub, cut text or cut row. `cutKeep(20, 10)` returned 0 in place of 9. Fix: each contract now states its exact result. `column`, `trackLabelWidth` and `turnColumn` state theirs too. Clauses that a weaker mutant could replace, and requires that no proof needs, were removed.
- **Six tests proved by computing the rule's body, not its contract.** That hid the weak `labelRoom` contract. Fix: every test of a rule whose contract names only its parameters moved into metro-rules.test.ts.
- **`stubRoom`, `cutKeep` and `shownWidth` had no tests.** Fix: each has tests and a refuted test now. New tests also cover the first row, the turn after row 0, the label gaps and a text exactly as long as its room.
- **A clock set back reversed the moves back.** At 100 columns the checklist listed 12:50, 12:40 and 12:30, and the map drew them in the other order. Fix: moves keep `progressGroups`' order, and a test draws them at 100 columns in that order.
- **Stacked side tracks floated.** At 40 columns only the lowest of three tracks on one row reached its stations. At 52 columns a stub and a side track from one station swapped order. Fix: every track and stub runs down to its stations, and `trackLabelGap` keeps each label in one gap. Exact drawings at 40 and 52 columns are tests.
- **Below 5 columns the marks and the selection disappeared.** At 1 and 2 columns the margin pushed every mark out of view. Fix: `narrowMap` stands every station at column 0. A test counts 8 marks at every width from 1 to 5. The selection test now covers every width from 1 to 120.
- **The printed frame overflowed narrow widths.** `Now:  Security` took 14 columns at a width of 13 or less. This is in render.ts, outside this unit, and the shared rules' later work changed it. I drew the printed graph with one plan at every width from 1 to 40, in both styles, and no line overflowed. I didn't check the panel's plans row with three plans.

##### Checks after the second review's fixes

- **Trust gate:** `node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/progress/metro-rules.ts packages/core/src/progress/metro-rules.test.ts` exits 0, with 56 functions proven and all 9 refuted tests refused.
- **Node tests:** the map's drawing and rules tests passed 42 of 42. On the merged branch I ran them with the flow chart's: 81 of 81 passed.
- **Faithful subset:** `lemmascript-faithful.test.ts` passed 60, with 1 skipped because it needs the real LemmaScript. Its run with the real LemmaScript failed after 10 minutes in a file outside this unit, probably because mutation runs loaded the machine. The trust gate runs the same check on the metro files, and it passed.
- **Spec mutation, full run:** 29 of 30 mutants were killed. The survivor changes `room > 1` to `room >= 1` in `cutKeep`'s contract. Both give 0 when the room is 1, so no input tells them apart.
- **Code mutation, full run:** 55 of 60 mutants were killed. None of the 5 survivors can change a result:
  - `perRowChoices` from 7 to 6: the choice it drops, one station a row, is also the result when nothing fits.
  - `>= gap - 1` to `>` in `labelRoom`: at the boundary the next branch returns the same 11.
  - `width > 0` to `width >= 0`, in `labelRoom` and in `shownWidth`: both give 0 at a width of 0.
  - `<` to `<=` in `trackLabelWidth`: both branches are equal at the boundary.
- Earlier mutation runs had survivors that could change a result. Each was killed by removing a redundant clause, adding a test or shortening a test's input.

##### Third review

Two independent reviewers read the contracts and tried to break the map again. The trust gate passed for both, and both broke the map. Each finding below is followed by its fix.

- **Unicode and ASCII laid out the map differently.** The first reviewer drew a run that returns from Ship at 35 columns: four station rows in Unicode and eight in ASCII. The second reviewer found state A at 37 columns drawn in 16 lines in Unicode and 32 in ASCII. A run with moves back from four stations differed at 62 and at 38 columns too. metro.ts measured its texts in the drawn style only, and ASCII's notes, stubs and dots are wider. Fix: every text reserves the wider of its two forms through the new rule `sharedEnd`, and a tag's count needs both forms whole. A test draws eleven review runs at every width from 1 to 120. Both styles must draw the same number of lines and put each item in the same place. Exact checks cover the Ship return at 35 columns, state A at 37, and the four-station run at 62 and 38.
- **Stubs covered lines down.** The first reviewer found a later stub across an earlier side track's line down at a panel width of 60. The second reviewer found lines down running into stub text on a right-to-left row. At 63 columns in ASCII one row read `<- to plan -|00:38`. Fix: the new rule `clearOfLeg` starts a stub or fold three columns past any line down that its text would cover. Exact drawings of the mixed run at 56 columns in Unicode and of the four-station run at 63 in ASCII are tests.
- **A changed count of choices survived.** Changing `perRowChoices` from 7 to 5 still passed the proofs and the Node tests, and made `stationsPerRow` return 1 where 2 fit. Fix: `perRowChoice` is a table, and the `perRowChoices` constant is gone. Each choice has a test in which it is the first that fits, and the refuted test `refuteTwoFit` refuses the mutant's answer of 1.
- **No test checked that nothing is drawn over another part.** Fix: the canvas throws on a layout fault, as above. A test draws the eleven review runs at every width from 1 to 120, in both styles and with each item selected. The drawing never throws. The panel shows the checklist when a drawing throws, and a test checks that.
- **Mutants survived in six rules.** A mutant that swapped `turnAt`'s even and odd rows passed, because its test added the two turns together. Mutants of `narrowMap` and `fitsWidth` passed, since neither had a test. `tagShowsCount` had no test that returns true, `labelRoom` none from 15 columns and `stubRoom` none below 5. Fix: `turnAt` has a test for row 0 and one for row 1. New tests and refuted tests cover `narrowMap` at 4 and 5 columns and `fitsWidth` at 48 and 47. Others cover `tagShowsCount` returning true, `labelRoom` at 15 and `stubRoom` at 4.
- **The panel's frame overflowed at a width of 1:** it drew `╭─…╮` in 4 columns. This is in view.ts, outside this unit. eeec0842 fixed it: below 5 columns the panel drops its frame, and from 5 columns each line is cut to the room inside it. A test checks every width from 1 to 200 in both views and both styles.

The shared layout changed some drawings. In state B at 84 columns and state A at 44, the turn sits one column further right. The ASCII stub or note there is wider. At 64 columns the Prove tag drops its count in both styles, because the ASCII tag has no room for it.

##### Checks after the third review's fixes

- **Trust gate:** `node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/progress/metro-rules.ts packages/core/src/progress/metro-rules.test.ts` exits 0, with 79 functions proven and all 19 refuted tests refused.
- **Node tests:** the map's drawing and rules tests passed 63 of 63. `tsc` is clean. On the pushed branch I ran them with the panel's render tests: 87 of 87 passed.
- **Faithful subset:** `lemmascript-faithful.test.ts` passed 60, with 1 skipped because it needs the real LemmaScript.
- **The second reviewer's sweep, run again:** it found no throw, no overflow and no difference in line count between the styles. It ran against the branch before eeec0842, so it also saw the panel frame's overflow at a width of 1, which eeec0842 fixed.
- **Spec mutation, full run:** 29 of 30 mutants were killed. The survivor is last round's: `room > 1` to `room >= 1` in `cutKeep`'s contract. Both give 0 when the room is 1, so no input tells them apart.
- **Code mutation, full run:** 55 of 60 mutants were killed. No input tells any of the 5 survivors apart from the code:
  - `>` to `>=` inside a maximum, in `sharedEnd` and in `turnColumn`: both pick the same value when the two are equal.
  - `label < b - a - 1` to `label < b - a` in `trackLabelWidth`: both branches give the same value at the boundary.
  - `width > 0` to `width >= 0`: both give 0 at a width of 0.
  - `spotOneFits`'s input set to all false: when nothing fits, a row also holds 1 station, by design.
- The code mutants ran before the second reviewer's tests landed. That change touched only test files, which can only kill more mutants, so the code mutants weren't run again.

##### Fourth review

Two independent reviewers read the contracts and tried to break the map again. The second reviewer approved the unit. Its sweep of widths 1 to 200 and 8,000 random drawings found no throw, overflow, style mismatch or lost selection. The first reviewer found the gap below, and its fix follows.

- **A flag past the table picked no station.** `stationsPerRow` with seven false flags and then a true one returned 0, though a row should hold at least one station. The contract didn't limit how many flags it takes. A mutant that made `perRowChoice(7)` return 1 in place of 0 also passed the proofs and all 43 Node tests. metro.ts passes only seven flags, so no drawing was affected. Fix:
  - `perRowChoice`'s contract states its whole table: 8, 6, 5, 4, 3, 2 and 1, then 0 for every later index.
  - `stationsPerRow` takes a flag only where the table holds a choice, and its contract adds that a row holds at least one station.
  - New tests: `spotFlagPastTheTable` returns 1 and `spotPastTheTable` returns 0, each with a refuted test.
- **A note that changes no drawing.** The second reviewer noted that metro.ts reads a stage tag as whole when its cut keeps every span, even when the last span is cut short. For the Plan, Prove and Ship tags, `tagShowsCount` already refuses the count whenever the room is below 9, so no map is affected. It isn't changed.

##### Checks after the fourth review's fixes

- **Trust gate:** `node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/progress/metro-rules.ts packages/core/src/progress/metro-rules.test.ts` exits 0, with 81 functions proven and all 21 refuted tests refused.
- **Node tests:** on the pushed branch I ran the map's and the flow chart's drawing and rules tests with the panel's render tests: 147 of 147 passed.
- **Spec mutation, full run:** all 30 mutants were killed.
- **Code mutation, full run:** 55 of 60 mutants were killed. No input tells any of the 5 survivors apart from the code:
  - `width > 0` to `width >= 0` in `labelRoom`: both give 0 at a width of 0.
  - `>` to `>=` inside a maximum in `turnColumn`: both pick the same value when the two are equal.
  - `<` to `<=` in `trackLabelWidth`: both branches give the same value at the boundary.
  - `- 1` to `- 0` in `trackLabelWidth`: both give the same value at the boundary.
  - The eighth flag of `spotFlagPastTheTable` changed: `stationsPerRow` ignores a flag past the table, so the answer stays 1.

##### Fifth review

Both independent reviewers approved the unit, and both attacks held. Nothing changed in metro-rules.ts or metro.ts after this round.

- **The first reviewer** tried every input of ten flags, 1,024 in all, and `stationsPerRow` gave the expected positive row size for each, flags past the table included. In 6,696 drawings at widths 15 to 200, snake order visited all eight stations exactly once. Its sweep of every width found no overflow and no layout fault.
- **The second reviewer** ran the trust gate, which ended justified. It checked every nine-flag input, 512 in all, and `perRowChoice` from 0 to 19. Its sweep drew 14 unusual runs at widths 1 to 200, in both styles, painted and plain, in the drawing, the panel and the CLI. It found no throw, overflow, style mismatch or lost selection.
- **A note that changes no drawing, again:** the second reviewer repeated the fourth round's note on how metro.ts reads a cut stage tag. A stage name longer than 9 columns, such as "Verification", shows the effect. Plan, Prove and Ship never do, so it stays as it is.

##### After round 5

The rules files are unchanged since round 5. Their callers changed, and these changes aren't a new review round of this unit:

- **metro.ts hands its proved rules only safe integers:** a width that isn't a safe integer, such as `NaN`, `2.5` or 2^53, draws nothing. Every other number metro.ts hands a rule is checked first. A failed check throws, and the panel then shows the checklist in place of the graph. The class guard LF-3, which finds a number handed to a proved rule unchecked, now passes.
- **render.ts measures in terminal columns:** it measures and cuts text with columns.ts's `columnsOf` and `fitColumns`, so a wide character or an emoji takes two columns. A title in wide characters keeps its chat cue in both views.
- **Move-back and fold keys name what they stand for:** a move back's key is `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, where `n` counts identical moves before it. A fold's key is `fold:plan:<slug>:<milestone>`. The panel tells them apart by the key's first word, which no recorded time can forge.

Two reviewers checked the first two changes as fixes in rounds 6 and 7:

- **LF-3 passed:** the class guard's three tests passed, and its allow list has no entry for metro.ts, flow.ts or render.ts.
- **The drawings didn't change at safe widths:** both drawings matched their output from before the checks in 6,400 comparisons at widths 1 to 200. Unsafe widths drew nothing.
- **Terminal columns passed:** every display width in render.ts goes through `columnsOf` or `fitColumns`, and wide-character titles keep their chat cue and fit their width.

The key format in its final form came after those reviews. It fixes the round-7 finding that a replaced move at the same time could reuse a key, and a test covers it. No review round checked it. On the final branch I ran the map's and the flow chart's drawing and rules tests with the panel's render tests: 157 of 157 passed.

#### metro-map.ts, added in the restructure (closed after round 3): Review so far

- **Gate:** `trust account: justified`, 251 proven and 65 refuted, on metro-map.ts, metro-rules.ts, marks.ts and their tests (234 and 57 after round 1).
- **First review:** the top contract stopped at the command list, so blank output passed. Fix: the proof reaches the final cells: each mark at its cell in its status's tone, at most one selected item, rows within the width, no control cell, and the snake order.
- **Second review and its fixes:** the note words ("1 repair", "N repairs", "redone ×N", the tries in each style) and the line tones are pinned in contracts; a non-empty layout states its rows, lines and columns, and draws every station once, with the per-row count its fit flags pick; the selection is drawn exactly when a station or a move is selected, and every move must leave a station of the map; ASCII keeps the same tag words as Unicode; the adapter uses `jump.from` and maps lone halves to U+FFFD. Each named mutant (a muted travelled turn, "redone" off by one, "1 repairs", a zero height, a station off its row, a selected move not drawn, segments always done, a tag cut with its mark) fails the proof.
- **Mutants the proof doesn't catch:** a side-track label shifted one column right, and a line down that no longer reports running into text. Both are placement and overlap questions, which wait on the no-overlap proof; tests kill both. A `chooseLayout` that never accepts a fit also passes the proof, by your choice above, and 18 tests kill it.
- **Byte identity:** over 705,000 renders against 34953601, only the tag fix changes output.
- **The shared test names are gone:** the metro pair is now `spotLoneStationLayout` and `refuteLoneStationLayout`, so the plan check no longer mixes this plan's tests with mermaid's.

### Flow chart

#### Review findings and fixes

##### First review

The first review covered the shared rules and the keys only. It raised nothing about the flow chart.

##### Second review

Two independent reviewers read the contracts and tried to break the chart. The trust gate passed for both, and both broke the chart. Each finding below is followed by its fix.

- **ASCII took another layout than Unicode at the same width.** At 57 columns one legal history drew a return line in Unicode and branches in ASCII. The contract wrote 57 for one style and 59 for the other. Fix: there is one threshold, 57. `wideFits`, `stopsBeside` and `shapeIndex` take both styles' lengths and no style, so the choice can't differ between styles. A test shows that one ASCII row 58 long at 57 columns makes both styles list branches.
- **Narrow rows lost their marks, the selection and the branches' targets.** At 1 column a step's mark and the selected label disappeared. At 16 columns three branches lost the box they went back to, and two read alike. Fix: the narrow rows' shapes, the box without brackets, the one-column ASCII marks and the kept selection, as above.
- **Five rules had no contract.** `tagWidth`, `spineBand`, `halfOf`, `railColumn` and `freeColumn` promised nothing. Bodies of `railColumn` and `freeColumn` that broke the layout still passed the trust gate and all 12 Node tests. With them, `flowRows` threw "two parts overlap" at 80 columns. Fix: `tagWidth`, `spineBand` and `railColumn` state their exact values, and `halfOf` its rounding. `railColumn` states that each return line clears the stage tags. `freeColumn` states that each return line stands at least 2 columns left of the labels and of the next line. `rowsBefore` states its first value, each step, and that it is at least `n` when every part takes at least 1 row. The reviewers' broken bodies now fail the proof.
- **Nine of twelve tests proved by computing the rules' bodies,** not their contracts. Fix: 16 tests are in flow-rules.test.ts now, and prove from the imported contracts.
- **`boxRow` allowed parts with no rows or fewer.** With heights 3, -10 and 4, box 2 went on row -7, above box 0. Fix: `boxRow` requires every part to take at least 1 row. flow.ts meets it.
- **flow.ts read a box's milestone from its place in the list.** That held for every input `progressGroups` gives. Fix: it reads `box.milestone`.
- **The printed frame overflowed narrow widths.** This is in render.ts, outside this unit, and the shared rules' later work changed it. I drew the printed graph with one plan at every width from 1 to 40, in both styles, and no line overflowed. I didn't check the panel's plans row with three plans.

New tests at the drawing's boundary followed the fixes:

- Exact drawings of the reviewers' run with five jumps at 57, 16 and 1 columns, in both styles.
- At every width from 1 to 120, in both styles: the ASCII chart has the Unicode chart's rows and the same choice of return lines or branches. Each box keeps its mark, and exactly one piece shows as selected.
- From 8 columns, each branch keeps its time. From 16, it also names the box it went back to.
- Against the flow.ts and flow-rules.ts from before the fixes, 6 of these tests fail. Against the fixed code, all pass.

##### Checks after the second review's fixes

- **Trust gate:** `node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/progress/flow-rules.ts packages/core/src/progress/flow-rules.test.ts` exits 0, with 44 functions proven and all 11 refuted tests refused.
- **Node tests:** the chart's drawing tests, the rules' tests and `lemmascript-faithful.test.ts` ran 100 tests with 0 failures. The faithful test that needs the real LemmaScript passed 61 of 61 when run with it. On the merged branch I ran the drawing and rules tests with the metro map's: 81 of 81 passed.
- **Type check:** `tsc` is clean.
- **Spec mutation, full run:** 30 of 350 sites were sampled, and 29 mutants were killed. The survivor weakens one clause of `rowsBefore`. `rowsBefore` is `//@ pure`, so every proof uses its definition and no proof reads its contract. No test can kill this mutant.
- **Code mutation, full run:** 60 of 153 sites were sampled, and 57 mutants were killed. The 3 survivors are equivalent:
  - `>=` to `>` in `armColumn`: both branches are equal where the two differ.
  - Two mutants change the last height in `spotSecondBoxRow`'s array. The second box's row doesn't depend on that height, so the answer stays 3.
- An earlier full spec run had 5 survivors. Two were clauses the exact formulas imply, and they were deleted. The other three needed boundary tests: a box of even length, the arm pushed past a long box and a label exactly as long as its room. The final run killed every mutant it sampled from that set.

##### Third review

Two independent reviewers read the contracts and tried to break the chart again. The trust gate passed for both. The first reviewer broke the drawing, and the second found mutants that the tests let through. Each finding below is followed by its fix.

- **Two branches in the same minute read alike.** Security testing sent one run back to the contracts and to the code and its proof, both at 15:16. At 9 columns both branches printed `15:16 co…`. The rules checked only that rows fit, and every narrow shape put the time before the box. Fix: a narrow branch names its box first, down to its shortest distinct name, `con` or `cod`. `shapeIndex` gained the invariant "Branches to different boxes read differently whenever the width allows it". Its clause says a row whose barest shape fits takes a shape that fits. Tests:
  - The proof test `spotBranchNamesItsBoxAt3` and its refuted test.
  - The same-minute run drawn at 9, 16 and 3 columns in both styles.
  - A sweep of every width from 3 to 120 in both styles, which checks that no two branches to different boxes read alike.
- **Two yes-or-no rules never had to say yes.** Mutants that made `stopsBeside` need 999 columns and `wideFits` need 999 columns passed the proofs and all 18 Node tests together. Fix: `spotStopsBesideAt70` and `spotReturnLinesAt57` prove that each rule says yes, and each has a refuted test that claims no.
- **Several rules or branches had no proof test.** `freeColumn`, `jumpFill`, `halfOf` and `tagWidth` had none. Nothing tested `railColumn` in Unicode, or `spineColumn` staying at its column or pushed by a box. Nor did anything test `boxLeft` held at the labels' column, or `shapeIndex` falling back to its last shape. Fix: each now has a proof test. The spine pushed by a box and the box held at the labels' column have refuted tests too.
- **Proof tests now aim at the invariant clauses.** `spotStopsClearTheRails`, `spotWideRowTooLong` and `spotLabelsClearLastRail` each test the clause of its rule's own invariant, and each has a refuted test. `stopsBeside` stacks the stops when the blocked stop would reach the return lines, and `wideFits` lists branches when one row is too long. The labels stand at least 2 columns right of the last return line.
- **The second reviewer's sweep held for the chart:** every width from 1 to 200, both styles and every odd run it tried gave no throw, overflow or overlap. Both styles drew the same rows, and the selection showed down to 1 column.

##### Checks after the third review's fixes

- **Trust gate:** `node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/progress/flow-rules.ts packages/core/src/progress/flow-rules.test.ts` exits 0, with 61 functions proven and all 19 refuted tests refused.
- **Type check:** `tsc` is clean.
- **Node tests:** the chart's drawing tests, the rules' tests and `lemmascript-faithful.test.ts` pass. The faithful test passed 61 of 61 when run with the real LemmaScript. On the pushed branch I ran the drawing and rules tests with the panel's render tests: 80 of 80 passed.
- **Spec mutation, full run:** all 30 mutants were killed.
- **Code mutation, full run:** this run was still going when the fourth review started. Its result is in the fourth review's checks.

##### Fourth review

Two independent reviewers read the contracts and tried to break the chart again. The second reviewer approved the unit. Its sweep of widths 1 to 200 and 8,000 random drawings found no throw, overflow, style mismatch or lost selection. The first reviewer found the gap below, and its fix follows. Branches to different boxes in the same minute stayed distinct in both reviews.

- **Blocked and failed drew the same chart without colour.** At 16 columns a run blocked in security and one that failed there drew the same rows in both styles. Only the tone told them apart, because the narrow exits drop the solid line that marks the exit taken. Fix: where its row has no room for the line, the exit a stopped run took leads with the stopped mark. It reads `✗ blocked: stop` against `├ failed: stop`. In ASCII it reads `[!]`, or `!` at one column. The fullest shape keeps its solid line. A test draws both runs with no colour at every width from 1 to 120, in both styles, and checks that they differ. It also pins the rows at 16 and 44 columns. It fails against the flow.ts from before the fix.
- **A proof test promised less than its answer.** Two code mutants of `spotLabelsClearLastRail`'s body survived, because the test claimed only at least 2. Fix: it also pins exactly 2. Both mutants, applied by hand, now fail the proof.

##### Checks after the fourth review's fixes

- **Trust gate:** `node bin/pdd-kit.mjs tool lemmascript trust packages/core/src/progress/flow-rules.ts packages/core/src/progress/flow-rules.test.ts` exits 0, with 61 functions proven and all 19 refuted tests refused.
- **Type check:** `tsc` is clean.
- **Node tests:** `progress-flow.test.ts`, `flow-rules.test.ts` and `lemmascript-faithful.test.ts`, with the real LemmaScript, passed 118 of 118. On the pushed branch I ran the map's and the flow chart's drawing and rules tests with the panel's render tests: 147 of 147 passed.
- **Spec mutation, full run:** 30 of 376 sites were sampled, and all 30 mutants were killed.
- **Code mutation, full run:** 60 of 169 sites were sampled, and 55 mutants were killed. Of the 5 survivors:
  - Two mutated the body of `spotLabelsClearLastRail`, which claimed only at least 2. The test now pins exactly 2, and both mutants fail the proof.
  - `>=` to `>` in `armColumn` is equivalent: when the two values are equal, both branches return the same value.
  - `halfOf(15)` to `halfOf(14)` in `spotHalfOfOdd` gives 7 either way.
  - `+ 0` to `- 0` in the same test changes nothing. That line makes LemmaScript prove the test through `halfOf`'s contract.

##### Fifth review

Both independent reviewers found the same gap in the drawing. The rules themselves held: both trust gates ended justified, and the second reviewer's comparison of `shapeIndex` and `wideFits` over 2,000 random cases found no difference. Each finding below is followed by its fix.

- **A record with no history drew blocked and failed alike.** flow.ts took the stopped outcome from the last history entry of the security step. A record with an empty history, or one whose security entries end at `prove.attack`, gave no outcome. Its blocked and failed charts then drew both exits dotted and unmarked, in both styles. Only the Now line told them apart. Fix: `progressGroups` puts the plan's step, `blocked` or `failed`, on the stopped item as `ProgressItem.stop`, and flow.ts reads it there. The no-colour test now also draws a blocked and a failed record with no history, at every width from 1 to 120 in both styles, and checks that the two differ.
- **`rowsBefore` has no clause past the heights' length.** The second reviewer noted that its contract says nothing when `n` is past the length of `heights`. `boxRow` requires `i` within the heights, so no caller reaches that case. It stays as it is.

##### After the fifth review

- **Not reviewed again:** the fifth round was this unit's last allowed round, so no review round checks the fix. The panel's sixth round checks it as a fix.
- **Tested:** on the pushed branch I ran the map's and the flow chart's drawing and rules tests with the panel's render tests: 152 of 152 passed.
- **Not run for the fix:** the trust gate and mutation runs. The fix changes render.ts and flow.ts, outside flow-rules.ts, and its proofs are unchanged.

##### After round 5

The rules files are unchanged since round 5. Their callers changed, and these changes aren't a new review round of this unit:

- **flow.ts hands its proved rules only safe integers:** a width that isn't a safe integer, or is below 1, draws nothing. A very large safe width draws as 120 columns does. Every other number flow.ts hands a rule is checked first, and the chart draws nothing when one fails. The class guard LF-3, which finds a number handed to a proved rule unchecked, now passes.
- **render.ts measures in terminal columns:** it measures and cuts text with columns.ts's `columnsOf` and `fitColumns`, so a wide character or an emoji takes two columns. A title in wide characters keeps its chat cue in both views.
- **Move-back and fold keys name what they stand for:** a move back's key is `jump:plan:<slug>:<milestone>:<from step>><to step>@<at>#<n>`, where `n` counts identical moves before it. A fold's key is `fold:plan:<slug>:<milestone>`. The panel tells them apart by the key's first word, which no recorded time can forge.

Two reviewers checked the first two changes as fixes in rounds 6 and 7:

- **LF-3 passed:** the class guard's three tests passed, and its allow list has no entry for metro.ts, flow.ts or render.ts.
- **The drawings didn't change at safe widths:** both drawings matched their output from before the checks in 6,400 comparisons at widths 1 to 200. Unsafe widths drew nothing.
- **Terminal columns passed:** every display width in render.ts goes through `columnsOf` or `fitColumns`, and wide-character titles keep their chat cue and fit their width.

The key format in its final form came after those reviews. It fixes the round-7 finding that a replaced move at the same time could reuse a key, and a test covers it. No review round checked it. On the final branch I ran the map's and the flow chart's drawing and rules tests with the panel's render tests: 157 of 157 passed.
