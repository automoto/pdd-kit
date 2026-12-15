# Changelog

## [Unreleased]

## [0.0.5] - 2026-12-15

### Fixed

- Droid hides the completed bar on the first model response at least five seconds after verification finishes. Your own status line stays in place.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.4] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist. Droid runs `pdd-kit tool progress show --format checklist` and replies with its output. Add `links` or a number to see what opens part of the chat.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist. Droid runs `pdd-kit tool progress show --format checklist` and replies with its output. Add `links` or a number to see what opens part of the chat.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- Droid can show verification progress in a trusted folder after each model response. Run `pdd-kit setup --agents droid` in a terminal and accept the status line prompt. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
