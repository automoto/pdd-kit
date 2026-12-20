# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

### Fixed

- First-time verifier installs download public archives without a GitHub sign-in. PDD Kit checks every part against its pinned SHA-256 before unpacking it.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))
- The CLI checks for built-in TypeScript support and module hooks instead of requiring Node.js 24.20. Node.js 24.14.1 works without an upgrade. Your coding agent may have its own minimum.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.13] - 2026-12-19

### Added

- When the full drawing does not fit, the graph can show a compact line with a mark per step, return counts and stage names. Use `--drawing compact` with `progress show --format graph` or `progress watch` to request it directly.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- `pdd-kit tool progress show --format graph` draws a metro map. Add `--drawing flow` for a flow chart. Use `--format mermaid` for a diagram you can paste into a pull request. LemmaScript checks the flow chart’s layout rules. Tests cover the drawing itself.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- `pdd-kit tool progress watch --view graph` opens the graph. Press `g` to switch views without losing your selection or Tab to show the next plan.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- Default file links exclude scripts such as `.js`, `.sh` and `.py`. Set `PDD_KIT_FILE_LINKS=off` to disable file links. Windows Terminal uses `wsl.localhost` for WSL files. Links stay off over SSH, in Codespaces and in dev containers.
  ([#720](https://github.com/githubnext/pdd-kit/pull/720), [#723](https://github.com/githubnext/pdd-kit/pull/723))

### Changed

- The checklist shows when the run moved back, how often it repeated a step and how many attempts and repairs a loop took since the last return to planning.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- The current step appears in orange on 256-colour terminals and yellow otherwise.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- `pdd-kit tool lemmascript report` reuses a TypeScript program for compatible compiler options and asks `lsc` for each file’s typed representation once. Changing `strict` preserves explicit settings such as `strictNullChecks`.
  ([#722](https://github.com/githubnext/pdd-kit/pull/722))

### Fixed

- A narrow panel keeps the plan's percentage in the title and the `g` shortcut in the footer.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- Long step names wrap instead of getting cut off. The Now line keeps retry counts such as “try 2 of 5” together.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- ASCII terminals use the compact line when a full drawing would cut a word. The panel shows selected answers, setup rows and chat links in full.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- Counts above 99 appear in the checklist. The compact line highlights Ship when the run finishes.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- The graph wraps words wider than the panel and rounds fractional widths down.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- A step's file list keeps the selected file visible when the panel resizes. Pressing a number moves the pointer even if the file has disappeared.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- When you press Tab quickly, the panel shows the last plan you chose, even if an earlier load finishes later.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- If a record contains duplicate setup entries for a checker, the panel selects the last entry and opens its chat.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- If a record repeats a plan name, Tab visits each plan once using the last entry for that name.
  ([#684](https://github.com/githubnext/pdd-kit/pull/684))

## [0.0.12] - 2026-12-19

### Added

- `/pdd-status` and `pdd-kit tool progress open` list the files behind each step and show whether its evidence is current. You can inspect contracts, proof tests and proofs before the plan quotes them.
- Use the arrow keys and Enter to open a file at the relevant section, or press `1`–`9` to open it directly. Press `o` to open the same line in VS Code when `code` is on your `PATH`.

### Changed

- Opening a step's chat uses less memory when a tool printed a large result.
  ([#711](https://github.com/githubnext/pdd-kit/pull/711) by [@vincentkoc](https://github.com/vincentkoc))
- Failed `trust`, `tlc` and `ready` checks now record the failure without scanning the project again.
  ([#714](https://github.com/githubnext/pdd-kit/pull/714) by [@vincentkoc](https://github.com/vincentkoc))
- Reopening a step ignores late replies from its previous preview. A plan without an applicable trust gate lists its CI workflows without claiming a gate passed.
- Narrow file previews wrap status marks and paths to fit. The arrow keys keep the selected file visible even when only one content row fits.
- A step's chat excerpt now follows its files. When the chat can't be read, its note is shown in a muted colour instead of as a warning.

### Fixed

- `ast_grep` keeps matches in path order across pages, even when filenames mix uppercase and lowercase letters.
  ([#712](https://github.com/githubnext/pdd-kit/pull/712) by [@vincentkoc](https://github.com/vincentkoc))
- When two checks finish together, each result replaces the previous result for its own targets. One failure no longer restores another target’s earlier pass.
- Narrow checklists and chat previews count terminal columns and keep combining marks and emoji together.
- `pdd-kit tool progress show` keeps long labels from pushing status words off the edge of a narrow checklist.
  ([#709](https://github.com/githubnext/pdd-kit/pull/709) by [@vincentkoc](https://github.com/vincentkoc))
- During a quick check, `pdd-kit tool progress show` hides the previous plan’s percentage and decisions. They return when the check ends.
  ([#710](https://github.com/githubnext/pdd-kit/pull/710) by [@vincentkoc](https://github.com/vincentkoc))
- `pdd-kit tool progress open --width` and the status panel now wrap long titles, session IDs and message headings without cutting off the chat.
  ([#713](https://github.com/githubnext/pdd-kit/pull/713) by [@vincentkoc](https://github.com/vincentkoc))

## [0.0.11] - 2026-12-18

### Breaking Changes

- A passing `trust` or `tlc` check saves evidence but no longer marks a plan `proved`. If you script progress, record `prove.attack --try N` for each review round. Run `pdd-kit tool progress record <key> proved` only after both independent reviewers pass the same round. After repairs, start a new round. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

### Fixed

- Plan diagnostics now allow contracts in both the entrypoint and invariant sections. C# setup instructions no longer hide all of `PalSpecs.cs` from Release builds. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

## [0.0.10] - 2026-12-18

### Added

- `pdd-kit update` installs a newer stable release with the existing installer. It preserves your last agent selection and skips setup on a fresh minimal install. A source checkout gets `git pull` instructions instead.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))
- Agents share one background check per day. A notice never installs anything. Set `PDD_KIT_NO_UPDATE_CHECK=1` to turn off notices and checks. `PDD_KIT_OFFLINE=1` also blocks manual updates.
  ([#699](https://github.com/githubnext/pdd-kit/issues/699))

## [0.0.9] - 2026-12-17

### Fixed

- Integrations can now call `refresh(cwd)` to switch the live display to the current project without changing the saved progress record. ([#697](https://github.com/githubnext/pdd-kit/pull/697))

## [0.0.8] - 2026-12-17

### Added

- `pdd-kit tool lean install` installs Lean and Lake for new native Lean projects. It checks release archives against pinned checksums and leaves LemmaScript's Lean toolchain unchanged. ([#690](https://github.com/githubnext/pdd-kit/pull/690))

### Changed

- For native `.lean` files, `pdd-kit tool backend` now points you to Lean and Lake instead of suggesting tests alone. The command doesn't run a proof. ([#690](https://github.com/githubnext/pdd-kit/pull/690))
- TLA+ checks and trace replay now find models beside their source. Use `pdd-kit tool tla knowledge` with the model's `.tla` path to refresh your CI commands. Existing projects can keep their current paths. ([#690](https://github.com/githubnext/pdd-kit/pull/690))

## [0.0.7] - 2026-12-16

### Breaking Changes

- Use the operation path below `plans/` without `.md` for progress commands. For example, check `plans/billing/refund.md` and record steps for `billing/refund`. Move the status to the plan's first line and answers to `## Decisions` under `# Summary`. Plan checks can read linked glossaries and recognize scenarios split across operations. ([#685](https://github.com/githubnext/pdd-kit/pull/685))

## [0.0.5] - 2026-12-15

### Changed

- During plan questions, the status line and `/pdd-status` say “Clarifying your intent”. The separate approval prompt still names the plan.
  ([#672](https://github.com/githubnext/pdd-kit/issues/672))

### Fixed

- Status lines hide the 100% bar five seconds after verification finishes, or on the next refresh. `pdd-kit tool progress show` still shows the result and history.
  ([#678](https://github.com/githubnext/pdd-kit/issues/678))

## [0.0.4] - 2026-12-14

### Breaking Changes

- Fresh verifier installations require read access to `githubnext/pdd-kit`. Sign in with GitHub CLI before you run `pdd-kit tool BACKEND install`. Replace `BACKEND` with the backend name. In CI, put PDD Kit on `PATH` and supply `GITHUB_TOKEN` only to the install step. PDD Kit checks each archive and reuses valid installations offline. ([#658](https://github.com/githubnext/pdd-kit/issues/658))

### Added

- C# project discovery recognizes the `FStarLang.PalCSharp.Annotations` NuGet package.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
- The progress record keeps up when your agent forgets a step. A passing `pdd-kit tool plan check`, `trust` (`tlc` for TLA+), `trust-gate --check` or `ready` records the step it proves, such as `proved`. Each step must still follow the one before it and have its evidence, and a project with no progress record sees no change. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
- `pdd-kit tool progress watch` opens the `/pdd-status` panel full-screen in its own
  terminal, live, to keep beside any agent in a split pane or a second tab. Use the arrows,
  Enter and Page Up/Down to move and open a step's chat; press `q` or Esc to quit.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))
- `pdd-kit tool progress show --format json --links` lists each row that opens, with the
  number `pdd-kit tool progress open` takes for it.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

### Changed

- The C# verifier uses the prebuilt F* nightly and the matching Pulse library. Run `pdd-kit tool pulse-csharp install` to refresh cached archives. Regenerate the CI gate with `pdd-kit tool pulse-csharp trust-gate`. ([#663](https://github.com/githubnext/pdd-kit/pull/663))

- While a plan's contracts are written, the status line reads "Writing and checking the contracts". Writing and checking share one milestone, so the line stays true when the agent checks them without recording `plan.check`. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

### Fixed

- The C# trust gate now rejects proofs that rely on conditional calls or argument side effects that Release omits. It checks nested calls unless both `palcs` and Release omit runtime evaluation, and still checks bindings. Regenerate your CI gate with `pdd-kit tool pulse-csharp trust-gate`.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
- Progress requires matching file fingerprints before and after a proof. Each backend must cover a file of the plan, and the checks together must cover all linked files. A failed check of multiple plans records no steps. Verus respects `--files` and crate boundaries. Every TLC configuration in a model folder must pass with its own module. Run the checks again to replace older proof receipts. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
- `pdd-kit tool progress record SLUG ship.done` is recorded once each backend's trust gate is current. Before, it was always refused, saying the trust gate was missing. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

## [0.0.4-rc.1] - 2026-12-14

### Breaking Changes

- Fresh verifier installations require read access to `githubnext/pdd-kit`. Sign in with GitHub CLI before you run `pdd-kit tool BACKEND install`. Replace `BACKEND` with the backend name. In CI, put PDD Kit on `PATH` and supply `GITHUB_TOKEN` only to the install step. PDD Kit checks each archive and reuses valid installations offline. ([#658](https://github.com/githubnext/pdd-kit/issues/658))

### Added

- C# project discovery recognizes the `FStarLang.PalCSharp.Annotations` NuGet package.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
- The progress record keeps up when your agent forgets a step. A passing `pdd-kit tool plan check`, `trust` (`tlc` for TLA+), `trust-gate --check` or `ready` records the step it proves, such as `proved`. Each step must still follow the one before it and have its evidence, and a project with no progress record sees no change. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
- `pdd-kit tool progress watch` opens the `/pdd-status` panel full-screen in its own
  terminal, live, to keep beside any agent in a split pane or a second tab. Use the arrows,
  Enter and Page Up/Down to move and open a step's chat; press `q` or Esc to quit.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))
- `pdd-kit tool progress show --format json --links` lists each row that opens, with the
  number `pdd-kit tool progress open` takes for it.
  ([#662](https://github.com/githubnext/pdd-kit/pull/662))

### Changed

- While a plan's contracts are written, the status line reads "Writing and checking the contracts". Writing and checking share one milestone, so the line stays true when the agent checks them without recording `plan.check`. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

### Fixed

- The C# trust gate now rejects proofs that rely on conditional calls or argument side effects that Release omits. It checks nested calls unless both `palcs` and Release omit runtime evaluation, and still checks bindings. Regenerate your CI gate with `pdd-kit tool pulse-csharp trust-gate`.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
- Progress requires matching file fingerprints before and after a proof. Each backend must cover a file of the plan, and the checks together must cover all linked files. A failed check of multiple plans records no steps. Verus respects `--files` and crate boundaries. Every TLC configuration in a model folder must pass with its own module. Run the checks again to replace older proof receipts. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
- `pdd-kit tool progress record SLUG ship.done` is recorded once each backend's trust gate is current. Before, it was always refused, saying the trust gate was missing. ([#535](https://github.com/githubnext/pdd-kit/issues/535))

## [0.0.1] - 2026-12-13

### Added

- `pdd-kit tool progress show --format checklist` shows which steps are complete, which need your input, and what comes next. `pdd-kit tool progress record` refuses to mark a proof complete if the project's files have changed since the checks passed. ([#508](https://github.com/githubnext/pdd-kit/pull/508) by [@disamhembere](https://github.com/disamhembere))
- Add `--links` to the checklist command to number the steps and answered questions. For example, `pdd-kit tool progress open 1` shows the messages around the first entry without changing the chat. If the chat is unavailable, the command explains why. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))

### Fixed

- LemmaScript checks `pdd_refute` examples in a neighboring `.test.ts` file even when it has no `pdd_spot` marker. If a proof succeeds for an example you marked as impossible, the check fails. ([#641](https://github.com/githubnext/pdd-kit/pull/641))
- A plan can record a successful check across several Rust crates or TLA+ models. Running the checker on a second set of files no longer replaces the first set's result. ([#597](https://github.com/githubnext/pdd-kit/pull/597))
- `pdd-kit tool tla tlc` returns a nonzero exit code when TLC finds a counterexample, so a script can distinguish it from a passing run. ([#597](https://github.com/githubnext/pdd-kit/pull/597))
