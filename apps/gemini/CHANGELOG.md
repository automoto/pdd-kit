# Changelog

## [Unreleased]

## [0.0.4] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist. Gemini runs `pdd-kit tool progress show --format checklist` and replies with its output. Add `links` or a number to see what opens part of the chat.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist. Gemini runs `pdd-kit tool progress show --format checklist` and replies with its output. Add `links` or a number to see what opens part of the chat.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- Gemini CLI adds a progress line to chat after a tool call when the verification step changes. Calls that stay on the same step don't repeat the update. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
