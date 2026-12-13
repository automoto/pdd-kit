### Fixed

- Setup preserves a settings link if its target is missing. OpenCode also checks `cli.json` before removing the plugin. ([#645](https://github.com/githubnext/pdd-kit/issues/645))
- On Windows, `pdd-kit setup` adds no Copilot CLI status line when the path of
  `pdd-kit` holds a `%`, which cmd.exe would read as a variable, and says why. ([#645](https://github.com/githubnext/pdd-kit/issues/645))
- If only the `pdd-kit` command path changes, setup updates its own unchanged status line in the same profile without asking again. Uninstall restores your original setting instead of the previous PDD Kit command. ([#645](https://github.com/githubnext/pdd-kit/issues/645))
