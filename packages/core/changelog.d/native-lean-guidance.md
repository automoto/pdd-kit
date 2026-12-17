### Added

- `pdd-kit tool lean install` installs Lean and Lake for new native Lean projects. It checks release archives against pinned checksums and leaves LemmaScript's Lean toolchain unchanged. ([#690](https://github.com/githubnext/pdd-kit/pull/690))

### Changed

- For native `.lean` files, `pdd-kit tool backend` now points you to Lean and Lake instead of suggesting tests alone. The command doesn't run a proof. ([#690](https://github.com/githubnext/pdd-kit/pull/690))
