# Changelog

## [Unreleased]

## [0.0.12] - 2026-12-19

### Fixed

- In narrow `/pdd-status` dialogs, long chat session IDs and message headings wrap to fit the available space.
  ([#713](https://github.com/githubnext/pdd-kit/pull/713) by [@vincentkoc](https://github.com/vincentkoc))

## [0.0.10] - 2026-12-18

### Added

- OpenCode shows a notice when a newer stable PDD Kit is out, at most once a day, when it starts.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.9] - 2026-12-17

### Fixed

- In Amp and OpenCode, if the project folder disappears or another folder takes its place, the progress line asks you to reopen the session in the current folder. ([#697](https://github.com/githubnext/pdd-kit/pull/697))

## [0.0.8] - 2026-12-17

### Changed

- The OpenCode plugin now reads YAML with `js-yaml` 5.6.0. ([#687](https://github.com/githubnext/pdd-kit/pull/687))

## [0.0.5] - 2026-12-15

### Fixed

- OpenCode clears the progress line in sessions and on the home screen five seconds after verification finishes. `/pdd-status` still shows the result.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.4] - 2026-12-14

### Added

- In OpenCode 2, type `/pdd-status`, or choose it in the command palette, to list each recorded step and each answered question of your plan, and open one to read the messages around it, as in OpenCode 1. It runs no model turn.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- In OpenCode 2, type `/pdd-status`, or choose it in the command palette, to list each recorded step and each answered question of your plan, and open one to read the messages around it, as in OpenCode 1. It runs no model turn.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- OpenCode 1 and 2 show verification progress under the session prompt when there's room for the current step. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
- In OpenCode 1, use `/pdd-status` to select a step or an answer and read the messages around it. In OpenCode 2, use `pdd-kit tool progress show --format checklist --links` in a shell. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))
