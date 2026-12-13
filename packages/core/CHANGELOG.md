# Changelog

## [Unreleased]

## [0.0.1] - 2026-12-13

### Added

- `pdd-kit tool progress show --format checklist` shows which steps are complete, which need your input, and what comes next. `pdd-kit tool progress record` refuses to mark a proof complete if the project's files have changed since the checks passed. ([#508](https://github.com/githubnext/pdd-kit/pull/508) by [@disamhembere](https://github.com/disamhembere))
- Add `--links` to the checklist command to number the steps and answered questions. For example, `pdd-kit tool progress open 1` shows the messages around the first entry without changing the chat. If the chat is unavailable, the command explains why. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))

### Fixed

- LemmaScript checks `pdd_refute` examples in a neighboring `.test.ts` file even when it has no `pdd_spot` marker. If a proof succeeds for an example you marked as impossible, the check fails. ([#641](https://github.com/githubnext/pdd-kit/pull/641))
- A plan can record a successful check across several Rust crates or TLA+ models. Running the checker on a second set of files no longer replaces the first set's result. ([#597](https://github.com/githubnext/pdd-kit/pull/597))
- `pdd-kit tool tla tlc` returns a nonzero exit code when TLC finds a counterexample, so a script can distinguish it from a passing run. ([#597](https://github.com/githubnext/pdd-kit/pull/597))
