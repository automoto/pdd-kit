# Changelog

## [Unreleased]

## [0.0.5] - 2026-12-15

### Fixed

- Copilot CLI hides the completed bar on the first refresh at least five seconds after verification finishes. Your own status line and the progress messages in chat stay in place.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.4] - 2026-12-14

### Added

- With experimental features on, type `/pdd-status` to see your plan's checklist with no model turn, then pick a step to see its chat. If the step changes while you choose, run `/pdd-status` again to pick from the updated list. Without experimental features, `/pdd-kit:pdd-status` asks the model to show the same checklist.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- With experimental features on, type `/pdd-status` to see your plan's checklist with no model turn, then pick a step to see its chat. If the step changes while you choose, run `/pdd-status` again to pick from the updated list. Without experimental features, `/pdd-kit:pdd-status` asks the model to show the same checklist.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- Copilot CLI reports a change of verification step in chat after a tool call. To see progress under the prompt too, run `pdd-kit setup --agents copilot` and accept the status line prompt. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
