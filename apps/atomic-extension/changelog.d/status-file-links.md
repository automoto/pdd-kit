### Added

- In `/pdd-status`, click a step's file, or a link in a plan the panel shows, to open it in your default app, in terminals that show links. `PDD_KIT_FILE_LINKS=vscode` opens files in VS Code at their line instead. Atomic opens a clicked link with your system's opener; where there is none, such as a WSL without `xdg-open`, paths show as plain text instead of links that do nothing.
  ([#720](https://github.com/githubnext/pdd-kit/pull/720))
