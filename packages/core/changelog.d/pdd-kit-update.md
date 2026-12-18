### Added

- `pdd-kit update` installs a newer stable release with the existing installer. It preserves your last agent selection and skips setup on a fresh minimal install. A source checkout gets `git pull` instructions instead.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))
- Agents share one background check per day. A notice never installs anything. Set `PDD_KIT_NO_UPDATE_CHECK=1` to turn off notices and checks. `PDD_KIT_OFFLINE=1` also blocks manual updates.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))
