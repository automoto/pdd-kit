### Changed

- The agent keeps progress current without asking to commit. If a plan needs a link to uncommitted code, it commits only the reviewed changes locally unless you asked for a draft or no commits. Intent checks show the normal result and the exception side by side in one example. ([#703](https://github.com/githubnext/pdd-kit/issues/703))
