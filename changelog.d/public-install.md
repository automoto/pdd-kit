### Changed

- GitHub release notes now start with what changed and link to the full comparison. Installation instructions stay in the README.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

### Fixed

- You can install PDD Kit from public GitHub releases without a GitHub account. If GitHub limits API requests, the installer can use `GH_TOKEN` or `GITHUB_TOKEN` for release metadata.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))
- If another program already owns the `pdd-kit` command, installation stops before downloading or replacing the app.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))
