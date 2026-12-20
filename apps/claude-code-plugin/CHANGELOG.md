# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

### Fixed

- When the MCP server cannot find Node.js, it now recommends a current LTS release instead of requiring Node.js 24.20.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.13] - 2026-12-19

### Added

- In Claude Code, open `/pdd-graph` to see your plan’s steps and each move back in the same pane as `/pdd-status`. Use `/pdd-graph flow` for a flow chart.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

## [0.0.10] - 2026-12-18

### Added

- Claude Code shows a notice when a newer stable PDD Kit is out, at most once a day, at the start of a session.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.5] - 2026-12-15

### Fixed

- Claude Code hides PDD Kit's completed bar on the first refresh at least five seconds after verification finishes. Your own status line stays in place.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.4] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist in a pane that Esc closes, with no model turn. `/pdd-status links` numbers what opens part of the chat, and `/pdd-status <number>` shows it.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- Type `/pdd-status` to see your plan's checklist in a pane that Esc closes, with no model turn. `/pdd-status links` numbers what opens part of the chat, and `/pdd-status <number>` shows it.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- In a trusted folder, Claude Code can show verification progress under the prompt. Run `pdd-kit setup --agents claude` in a terminal and accept the status line prompt. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
