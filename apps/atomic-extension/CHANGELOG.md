# Changelog

## [Unreleased]

## [0.0.13] - 2026-12-19

### Added

- On smaller screens, the graph switches to a compact line. It shows the current step and how often the run returned to each step. The map returns when the terminal grows.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- In Atomic and Pi, open `/pdd-graph` to see each step and each move back. Press `g` to switch between the map and the checklist without losing your selection. Tab shows the next plan.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- In `/pdd-status`, click a step’s file or a local Markdown link to open it in your default app. Set `PDD_KIT_FILE_LINKS=vscode` to jump to the relevant line. Without a supported link opener, the panel shows plain text.
  ([#720](https://github.com/githubnext/pdd-kit/pull/720), [#723](https://github.com/githubnext/pdd-kit/pull/723))

### Changed

- The current step uses the theme's warning colour in both views.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

### Fixed

- A narrow panel keeps the plan's percentage in the title and the `g` shortcut in the footer.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- Long step names wrap instead of getting cut off. The Now line keeps retry counts such as “try 2 of 5” together.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- ASCII terminals use the compact line when a full drawing would cut a word. The panel shows selected answers, setup rows and chat links in full.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- The graph wraps words wider than the panel and rounds fractional widths down.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- A step's file list keeps the selected file visible when the panel resizes. Pressing a number moves the pointer even if the file has disappeared.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- When you press Tab quickly, the panel shows the last plan you chose, even if an earlier load finishes later.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- In terminals using the Kitty keyboard protocol, `1`–`9` open numbered files and `o` opens the displayed file in VS Code.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

## [0.0.12] - 2026-12-19

### Added

- `/pdd-status` renders Markdown files in your theme when you open them from a step’s preview.

## [0.0.10] - 2026-12-18

### Added

- Atomic shows a notice when a newer stable PDD Kit is out, at most once a day, at the start of a session.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.9] - 2026-12-17

### Fixed

- In Atomic and Pi, the footer follows the folder the agent reports after each tool call. If the agent still reports a missing or replaced folder, the footer asks you to reload. ([#697](https://github.com/githubnext/pdd-kit/pull/697))

## [0.0.8] - 2026-12-17

### Changed

- The Atomic extension now targets Atomic 0.12.11. Run `atomic --version` to check your installation. ([#690](https://github.com/githubnext/pdd-kit/pull/690))

## [0.0.5] - 2026-12-15

### Fixed

- Atomic clears the completed progress bar from the footer after five seconds, even while idle. Use `/pdd-status` to see the result.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.3] - 2026-12-14

### Changed

- The Atomic extension now targets Atomic 0.12.10. Use `atomic --version` to check your installation. ([#656](https://github.com/githubnext/pdd-kit/pull/656))

## [0.0.1] - 2026-12-13

### Added

- Atomic and Pi show verification progress in the footer and highlight when a plan needs your approval. Type `/pdd-status` to see the checklist. ([#508](https://github.com/githubnext/pdd-kit/pull/508), [#627](https://github.com/githubnext/pdd-kit/pull/627) by [@disamhembere](https://github.com/disamhembere))
- In Atomic or Pi, select a step or an answer in `/pdd-status` and press Enter to read the linked messages. Press `p` to put the link in your prompt. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))
