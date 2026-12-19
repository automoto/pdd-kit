### Added

- `pdd-kit tool progress show --format graph` draws a plan as a map of its steps, the path it took and each move back, as a metro map or, with `--drawing flow`, a flow chart. It fits the terminal, or 80 columns when the output isn't one. `--format mermaid` prints the plan as a Mermaid flow chart for a pull request or a plan. The flow chart is tested, and its proof with LemmaScript follows in a later release.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- `pdd-kit tool progress watch --view graph` opens the panel on the graph. In the panel, g switches between the checklist and the graph and keeps the step chosen, and Tab shows the next plan.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

### Changed

- The checklist shows each move back as a row under the step it left, with its time, and says how often a step was redone, and how many tries a finished loop took and how many repairs security testing made, both since the plan last went back into planning. The facts both views draw come from rules proven with LemmaScript.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- The step under way is orange: 256-colour orange where the terminal has it, else yellow.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

### Fixed

- A progress record edited by hand to hold two setup entries for one backend shows the last one, as the record would after pdd-kit wrote it, so the panel selects that row and opens its chat.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- A progress record edited by hand to hold two plans with one slug shows the last of them, so Tab in the panel goes through every plan instead of stopping at the repeated one.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
