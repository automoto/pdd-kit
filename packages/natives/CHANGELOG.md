# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

### Changed

- The native packages now accept the same Node.js versions as the standalone command.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.8] - 2026-12-17

### Changed

- Structural code search now uses `ast-grep-core` 0.51.4. ([#686](https://github.com/githubnext/pdd-kit/pull/686))

## [0.0.1] - 2026-12-13

### Fixed

- On a slow drive, PDD Kit can keep responding while the native module opens a project folder, looks up a file, or writes it. ([#366](https://github.com/githubnext/pdd-kit/pull/366))
- If the native module can't load, the error identifies the platform and suggests a fix without printing your home folder or credentials from a URL. ([#206](https://github.com/githubnext/pdd-kit/pull/206))
