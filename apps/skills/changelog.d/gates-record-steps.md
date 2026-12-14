### Changed

- `pdd-setup`, `pdd-prove` and `pdd-ship` say that the ready check, the trust account and the trust gate check record their own steps when they pass, so a skipped `record` no longer leaves the status line behind. `pdd-prove` explains the scope of Verus `--files` and the required TLC configuration checks. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
