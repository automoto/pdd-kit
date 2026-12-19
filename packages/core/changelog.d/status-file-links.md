### Added

- In terminals that show links, click a step's file in `/pdd-status` to open it in your default app. In a Markdown preview you can also follow links to existing files and folders inside the project. Types a click could run, such as `.js`, `.sh` and `.py`, aren't linked. Set `PDD_KIT_FILE_LINKS=vscode` to open files in VS Code at the indicated line or heading, or `PDD_KIT_FILE_LINKS=off` to turn file links off. In WSL, links open from Windows Terminal through `wsl.localhost`. Over SSH, in a Codespace or in a dev container, or when nothing would open a click, paths show as plain text.
  ([#720](https://github.com/githubnext/pdd-kit/pull/720))
