### Added

- Each step in `/pdd-status` and `pdd-kit tool progress open` now lists the files it produced, such as the plan's decisions, the source with its contracts and SPOTs, the proof and the CI trust gate, and says whether its evidence holds now. The contracts show as soon as they are written, before the plan quotes them.
- In the `/pdd-status` panel, ↑↓ choose one of a step's files and Enter opens it inside the panel, starting at the section the step points to; `1`–`9` open one directly. `o` opens it in VS Code at that line when `code` is on `PATH`.

### Changed

- Reopening a step ignores late replies from its previous preview. A plan without an applicable trust gate lists its CI workflows without claiming a gate passed.
- Narrow file previews wrap status marks and paths to fit. The arrow keys keep the selected file visible even when only one content row fits.
- A step's chat excerpt now follows its files. When the chat can't be read, its note is shown in a muted colour instead of as a warning.
