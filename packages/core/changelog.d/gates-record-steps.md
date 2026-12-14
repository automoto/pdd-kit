### Added

- The progress record keeps up when your agent forgets a step. A passing `pdd-kit tool plan check`, `trust` (`tlc` for TLA+), `trust-gate --check` or `ready` records the step it proves, such as `proved`. Each step must still follow the one before it and have its evidence, and a project with no progress record sees no change. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

### Changed

- While a plan's contracts are written, the status line reads "Writing and checking the contracts". Writing and checking share one milestone, so the line stays true when the agent checks them without recording `plan.check`. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

### Fixed

- Progress requires matching file fingerprints before and after a proof. Each backend must cover a file of the plan, and the checks together must cover all linked files. A failed check of multiple plans records no steps. Verus respects `--files` and crate boundaries. Every TLC configuration in a model folder must pass with its own module. Run the checks again to replace older proof receipts. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

- `pdd-kit tool progress record SLUG ship.done` is recorded once each backend's trust gate is current. Before, it was always refused, saying the trust gate was missing. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
