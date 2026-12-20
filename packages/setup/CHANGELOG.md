# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

### Changed

- Setup now accepts the same Node.js versions as the standalone command.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.10] - 2026-12-18

### Changed

- `pdd-kit setup --agents` remembers the agents you named, so `pdd-kit update` sets up only those again.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.5] - 2026-12-15

### Changed

- The installer names the agents it configured and suggests a first prompt. Run `pdd-kit setup` for the full per-agent report.
  ([#669](https://github.com/githubnext/pdd-kit/issues/669))

## [0.0.2] - 2026-12-13

### Fixed

- Uninstall keeps other settings you added before the status line moved to a new command path. Setup also leaves an unexpected saved command untouched. ([#654](https://github.com/githubnext/pdd-kit/pull/654))
- Setup preserves a settings link if its target is missing. OpenCode also checks `cli.json` before removing the plugin. ([#645](https://github.com/githubnext/pdd-kit/issues/645))
- On Windows, `pdd-kit setup` skips the Copilot CLI status line if the command path contains `%`. The message explains how `cmd.exe` interprets the path. ([#645](https://github.com/githubnext/pdd-kit/issues/645))
- If only the `pdd-kit` command path changes, setup updates its own unchanged status line in the same profile without asking again. Uninstall restores your original setting instead of the previous PDD Kit command. ([#645](https://github.com/githubnext/pdd-kit/issues/645))

## [0.0.1] - 2026-12-13

### Added

- `pdd-kit setup` asks before it adds progress to the status line in Claude Code, Copilot CLI, or Droid. In a script, use `--status-line yes` or `--status-line no`. `pdd-kit uninstall` restores the previous setting unless you changed it after setup. ([#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))

### Fixed

- If setup or uninstall stops partway through, run the command again. It finishes the work or tells you how to finish it. ([#297](https://github.com/githubnext/pdd-kit/pull/297))
