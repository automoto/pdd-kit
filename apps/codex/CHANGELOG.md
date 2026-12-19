# Changelog

## [Unreleased]

## [0.0.13] - 2026-12-19

### Added

- In Codex, Copilot, Droid, Gemini and Kiro, `/pdd-graph` shows your plan’s steps and each move back. Use `/pdd-graph flow` for a flow chart or `/pdd-graph mermaid` for Mermaid text.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

## [0.0.10] - 2026-12-18

### Added

- Codex shows a notice when a newer stable PDD Kit is out, at most once a day, at the start of a session, from a new session-start hook. Codex asks you to trust the hook in `/hooks` once, and again after each update.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.5] - 2026-12-15

### Fixed

- The Codex footer returns to `No verification in progress` on its first refresh at least five seconds after verification finishes. Use `$pdd-status` to see the result.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.4] - 2026-12-14

### Added

- Type `$pdd-status` and pick **pdd-status** to see your plan's checklist. Codex runs `pdd-kit tool progress show --format checklist` and replies with its output.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

### Added

- Type `$pdd-status` and pick **pdd-status** to see your plan's checklist. Codex runs `pdd-kit tool progress show --format checklist` and replies with its output.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.1] - 2026-12-13

### Added

- Codex can show the current verification step under the chat box. Enable Codex's experimental custom status line, restart Codex, and choose **PDD Kit progress** in `/statusline`. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
