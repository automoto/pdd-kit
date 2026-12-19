### Added

- On a terminal too small for the metro map or the flow chart, the graph view draws the compact line: one mark for each step, the step under way named under it, a count above each step the run went back to, and the stage names, in 3 to 5 rows. The chosen drawing comes back when the terminal grows. `pdd-kit tool progress show --format graph --drawing compact` and `pdd-kit tool progress watch --drawing compact` draw it at every size.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

### Fixed

- On a narrow terminal, the progress panel's title keeps the plan's percentage, and its bottom edge keeps the g key that switches between the checklist and the graph.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- On a narrow terminal, the graph view names the selected step in full: a name too long for its line wraps under itself instead of being cut. A wrapped "Now:" line keeps "(try 2 of 5)" on one line.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- In ASCII, the panel shows the compact line when the metro map or the flow chart would cut a word, as it already did in Unicode. A selected answered question, a selected setup row and a step's link to the chat are named in full on a narrow panel. A step redone more than 99 times gets the checklist, which names the count. A finished run's Ship is bold on the compact line.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- On a narrow terminal, the graph view names a selected item in full even when one of its words, or a fact such as its tries, is wider than the panel: the text breaks across lines. A width with a fraction is rounded down, and the requested drawing draws.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
