### Added

- When the terminal is too small for the map, `/pdd-graph` draws the compact line: one mark for each step, the step under way named under it, a count above each step the run went back to, and the stage names. The map comes back when the terminal grows.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

### Fixed

- On a narrow terminal, the `/pdd-status` and `/pdd-graph` panel keeps the plan's percentage in its title and the g key in its bottom edge.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- On a narrow terminal, `/pdd-graph` names the selected step in full: a name too long for its line wraps under itself instead of being cut. A wrapped "Now:" line keeps "(try 2 of 5)" on one line.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- In ASCII, `/pdd-graph` shows the compact line when the map would cut a word, as it already did in Unicode. A selected answered question, a selected setup row and a step's link to the chat are named in full on a narrow panel.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- On a narrow terminal, `/pdd-graph` names a selected item in full even when one of its words is wider than the panel: the word breaks across lines. When the terminal reports a width with a fraction, `/pdd-graph` still draws the map or the compact line that was asked for.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
