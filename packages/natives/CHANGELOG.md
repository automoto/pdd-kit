# Changelog

## [Unreleased]

## [0.0.1] - 2026-12-13

### Fixed

- On a slow drive, PDD Kit can keep responding while the native module opens a project folder, looks up a file, or writes it. ([#366](https://github.com/githubnext/pdd-kit/pull/366))
- If the native module can't load, the error identifies the platform and suggests a fix without printing your home folder or credentials from a URL. ([#206](https://github.com/githubnext/pdd-kit/pull/206))
