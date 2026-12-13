# Changelog

## [Unreleased]

## [0.0.1] - 2026-12-13

### Added

- `pdd-kit setup` asks before it adds progress to the status line in Claude Code, Copilot CLI, or Droid. In a script, use `--status-line yes` or `--status-line no`. `pdd-kit uninstall` restores the previous setting unless you changed it after setup. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))

### Fixed

- If setup or uninstall stops partway through, run the command again. It finishes the work or tells you how to finish it. ([#297](https://github.com/githubnext/pdd-kit/pull/297))
