# Changelog

## [Unreleased]

## [0.0.11] - 2026-12-18

### Fixed

- Kiro CLI goes directly to the right skill when you name a verifier, model or workflow step. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

## [0.0.4] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist. Kiro runs `pdd-kit tool progress show --format checklist` and replies with its output.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist. Kiro runs `pdd-kit tool progress show --format checklist` and replies with its output.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- You can revisit a question and its answer in a local Kiro CLI chat. Find the answer's number with `pdd-kit tool progress show --format checklist --links`, then pass it to `pdd-kit tool progress open`. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))
