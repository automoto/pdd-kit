# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

### Fixed

- When the MCP server cannot find Node.js, it now recommends a current LTS release instead of requiring Node.js 24.20.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.13] - 2026-12-19

### Added

- In Codex, Copilot, Droid, Gemini and Kiro, `/pdd-graph` shows your plan’s steps and each move back. Use `/pdd-graph flow` for a flow chart or `/pdd-graph mermaid` for Mermaid text.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

## [0.0.11] - 2026-12-18

### Fixed

- Gemini CLI goes directly to the right skill when you name a verifier, model or workflow step. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

## [0.0.10] - 2026-12-18

### Added

- Gemini CLI shows a notice when a newer stable PDD Kit is out, at most once a day, after a tool runs.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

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
