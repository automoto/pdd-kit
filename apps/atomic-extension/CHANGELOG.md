# Changelog

## [Unreleased]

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
