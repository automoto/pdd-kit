# Changelog

## [Unreleased]

## [0.0.12] - 2026-12-19

### Added

- `/pdd-status` renders Markdown files in your theme when you open them from a step’s preview.

## [0.0.10] - 2026-12-18

### Added

- Pi shows a notice when a newer stable PDD Kit is out, at most once a day, at the start of a session.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.9] - 2026-12-17

### Fixed

- In Atomic and Pi, the footer follows the folder the agent reports after each tool call. If the agent still reports a missing or replaced folder, the footer asks you to reload. ([#697](https://github.com/githubnext/pdd-kit/pull/697))

## [0.0.8] - 2026-12-17

### Security

- Development installs now resolve Pi’s `semver` dependency to the patched 7.8.6 release. The extension tests use Pi 1.10.0. This doesn’t update your installed copy of Pi. ([#687](https://github.com/githubnext/pdd-kit/pull/687))

## [0.0.5] - 2026-12-15

### Fixed

- Pi clears the completed progress bar from the footer after five seconds, even while idle. Use `/pdd-status` to see the result.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.1] - 2026-12-13

### Added

- Atomic and Pi show verification progress in the footer and highlight when a plan needs your approval. Type `/pdd-status` to see the checklist. ([#508](https://github.com/githubnext/pdd-kit/pull/508), [#627](https://github.com/githubnext/pdd-kit/pull/627) by [@disamhembere](https://github.com/disamhembere))
- In Atomic or Pi, select a step or an answer in `/pdd-status` and press Enter to read the linked messages. Press `p` to put the link in your prompt. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))
