# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

You can install PDD Kit and its verification tools without signing in to GitHub.

- **Public downloads.** The installer checks each archive before unpacking it. Optional `GH_TOKEN` and `GITHUB_TOKEN` values apply only to release metadata requests. ([#726](https://github.com/githubnext/pdd-kit/pull/726))
- **Node.js compatibility.** The CLI checks for built-in TypeScript support and module hooks instead of requiring Node.js 24.20. Node.js 24.14.1 now works. Your coding agent may have its own requirements. ([#726](https://github.com/githubnext/pdd-kit/pull/726))
- **Safer updates.** The installer stops before downloading if another program owns the `pdd-kit` command. It keeps your previous installation if the new CLI fails to start. ([#726](https://github.com/githubnext/pdd-kit/pull/726))

### Changed

- GitHub release notes now start with what changed and link to the full comparison. Installation instructions stay in the README.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

### Fixed

- You can install PDD Kit from public GitHub releases without a GitHub account. If GitHub limits API requests, the installer can use `GH_TOKEN` or `GITHUB_TOKEN` for release metadata.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))
- If another program already owns the `pdd-kit` command, installation stops before downloading or replacing the app.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.13] - 2026-12-19

PDD Kit 0.0.13 shows where a verification run went back to an earlier step. You can open the files behind a step directly from the progress panel.

- **Follow the run.** Use `/pdd-graph` or `pdd-kit tool progress show --format graph` to see the route through your plan. Use `--format mermaid` to share it in a pull request. ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- **Keep your place.** In the interactive panel, press `g` to switch views without losing your selection. Press Tab to move to the next plan. An earlier load can no longer undo a later choice. ([#684](https://github.com/githubnext/pdd-kit/pull/684))
- **Open a file at its heading.** In Atomic and Pi, click a file in `/pdd-status` to open it in the default app. Set `PDD_KIT_FILE_LINKS=vscode` to jump to the relevant line in VS Code, or `off` to disable file links. ([#720](https://github.com/githubnext/pdd-kit/pull/720), [#723](https://github.com/githubnext/pdd-kit/pull/723))
- **Get LemmaScript reports sooner.** The report reuses TypeScript programs without mixing compiler settings. In a test on PDD Kit’s `step-rules` unit, the same 268 lines took 43 seconds instead of 77. ([#722](https://github.com/githubnext/pdd-kit/pull/722))

Thanks to [@disamhembere](https://github.com/disamhembere) for the graph, file links and faster reports.

## [0.0.12] - 2026-12-19

PDD Kit 0.0.12 lets you inspect the files behind a verification step and see whether the evidence still matches your project.

- **Read a step’s files.** Open `/pdd-status` in Atomic or Pi, or run `pdd-kit tool progress watch` in a terminal. Select a file and press Enter to read it. Press `o` to open it in VS Code when `code` is on your `PATH`. ([#717](https://github.com/githubnext/pdd-kit/pull/717) by [@disamhembere](https://github.com/disamhembere))
- **Keep proof results current.** When checks finish together for different targets, one failure no longer restores an earlier pass for another target. ([#719](https://github.com/githubnext/pdd-kit/pull/719))
- **Read progress on narrow screens.** Previews wrap long headings and keep accents and emoji together. Quick checks hide the previous plan’s percentage and decisions. ([#719](https://github.com/githubnext/pdd-kit/pull/719) by [@vincentkoc](https://github.com/vincentkoc) and [@disamhembere](https://github.com/disamhembere))
- **Follow search results across pages.** `ast_grep` keeps matches in path order even when filenames mix uppercase and lowercase letters. ([#712](https://github.com/githubnext/pdd-kit/pull/712) by [@vincentkoc](https://github.com/vincentkoc))

## [0.0.11] - 2026-12-18

PDD Kit 0.0.11 keeps proof review open when a checker passes. The agent can still record a repair and ask both reviewers to check it again.

**Breaking change:** If you script progress, a passing `trust` or `tlc` command now saves evidence without recording `proved`. Start each review round with `pdd-kit tool progress record <key> prove.attack --try N`. Record `pdd-kit tool progress record <key> proved` only after both reviewers pass the same round. A repair needs a new round. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

- **Keep approval explicit.** The agent documents approved contracts without rewriting them. It asks before proving under an unresolved assumption. ([#706](https://github.com/githubnext/pdd-kit/issues/706))
- **Read one rule at a time.** Plans show the full contract. Each rule’s diagram shows only the outcomes it promises. Reports can include the check command and result. ([#706](https://github.com/githubnext/pdd-kit/issues/706))
- **Match the verifier.** The skills distinguish correct examples from deliberately false ones, keep C# declarations visible to Release builds and explain why LemmaScript rejects `native_decide`. ([#706](https://github.com/githubnext/pdd-kit/issues/706))
- **Go straight to the skill.** Gemini CLI and Kiro CLI use the skill you name instead of always starting with the manual. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

## [0.0.10] - 2026-12-18

PDD Kit 0.0.10 tells you when a stable release is available. You decide when to install it.

- **Update on your schedule.** Rerun the installer once to get 0.0.10. For future releases, run `pdd-kit update`. It keeps your choice of agents and never downgrades your install. ([#701](https://github.com/githubnext/pdd-kit/pull/701) by [@disamhembere](https://github.com/disamhembere))
- **See one notice, not one per agent.** Nine integrations share a daily background check. Set `PDD_KIT_NO_UPDATE_CHECK=1` to turn it off. In Codex, review the hook in `/hooks` after each update. ([#699](https://github.com/githubnext/pdd-kit/issues/699))
- **Review one decision at a time.** One example shows the normal result and the exception. Progress updates need no commit. If a plan needs a permanent source link, the agent can commit just the reviewed changes locally without asking. Draft-only and no-commit requests still apply. ([#704](https://github.com/githubnext/pdd-kit/pull/704))
- **See what gets installed.** The guides explain what PDD Kit adds to your agent and how it checks a specification. ([#700](https://github.com/githubnext/pdd-kit/pull/700), [#702](https://github.com/githubnext/pdd-kit/pull/702))

## [0.0.9] - 2026-12-17

PDD Kit 0.0.9 shows how your system should behave before you approve a plan and keeps progress current when you rename a project.

- **Compare designs.** Follow one action through the system in a diagram. For a new project or migration, compare speed, accessibility, proof effort and the assumptions each design relies on. ([#697](https://github.com/githubnext/pdd-kit/pull/697))
- **Review decisions in chat.** Your agent shows how each choice changes the outcome of the same example. The confirmation prompt links to the plan. Follow the research link in the plan for supporting evidence. ([#697](https://github.com/githubnext/pdd-kit/pull/697))
- **Find specs beside the code.** Standalone specifications use domain names in your source tree. Plans and research follow the same modules, even when a user action spans packages. ([#697](https://github.com/githubnext/pdd-kit/pull/697))
- **Keep progress current.** Atomic and Pi follow the project folder reported after each tool call. If the agent loses track of the project folder, Atomic, Pi, Amp and OpenCode tell you when to reload. ([#697](https://github.com/githubnext/pdd-kit/pull/697))

## [0.0.8] - 2026-12-17

PDD Kit 0.0.8 lets you start a verified project in Lean and keeps executable models beside the code they describe.

- **Start in Lean.** New projects and migrations from scratch default to Lean when neither you nor the destination specifies a language. `pdd-kit tool lean install` installs Lean and Lake without changing the toolchain LemmaScript uses for TypeScript. ([#690](https://github.com/githubnext/pdd-kit/pull/690))
- **Keep models with their code.** TLA+ checks and trace replay now find `.model/` folders beside the source. Existing projects can keep their previous layout. ([#690](https://github.com/githubnext/pdd-kit/pull/690))
- **Review plans directly.** Intent questions include the paths to the plan and its research, even after revisions. ([#691](https://github.com/githubnext/pdd-kit/pull/691))
- **Agent compatibility.** The Atomic extension targets Atomic 0.12.11. The Pi extension tests now use Pi 1.10.0 with the patched `semver` 7.8.6 development dependency. ([#690](https://github.com/githubnext/pdd-kit/pull/690), [#687](https://github.com/githubnext/pdd-kit/pull/687))
- **Dependency updates.** Structural search uses `ast-grep-core` 0.51.4, and the OpenCode plugin uses `js-yaml` 5.6.0. ([#686](https://github.com/githubnext/pdd-kit/pull/686), [#687](https://github.com/githubnext/pdd-kit/pull/687))

## [0.0.7] - 2026-12-16

PDD Kit 0.0.7 puts each operation’s guarantees and supporting research side by side in your project’s module hierarchy.

**Breaking change:** Move existing plans to `plans/` and their evidence to `research/`. Keep the status, answers and diagrams on each operation plan. Use its path below `plans/` without `.md` for progress commands.

- **Find a guarantee by module.** Start at `plans/__plan__.md` or `research/__research__.md`. Follow the links from each operation to its evidence, proof strategy and shared definitions. ([#685](https://github.com/githubnext/pdd-kit/pull/685))
- **Keep reviews with the operation.** Plan checks resolve shared glossaries and account for tests across related pages. The approval prompt points to the operation you’re reviewing. ([#685](https://github.com/githubnext/pdd-kit/pull/685))

## [0.0.6] - 2026-12-16

PDD Kit 0.0.6 updates how agents resume work after a plan review and choose independent reviewers.

- **Progress after your answer.** The agent checks the recorded step before delegating work. If a source link needs a commit, it names the files and asks for permission when needed. ([#677](https://github.com/githubnext/pdd-kit/issues/677), [#682](https://github.com/githubnext/pdd-kit/pull/682))
- **Reviewer selection.** The agent prefers the latest available model in each eligible family unless you request another. It checks which models actually ran so a fallback to the same family doesn’t count as an independent review. ([#682](https://github.com/githubnext/pdd-kit/pull/682))

## [0.0.5] - 2026-12-15

PDD Kit 0.0.5 makes it easier to start a project and see when a plan needs your approval.

- **A shorter install summary.** See which agents are ready and what to ask first. Use `--verbose` (`-Verbose` on Windows) for details. ([#675](https://github.com/githubnext/pdd-kit/pull/675))
- **Review the code layout with the plan.** For new projects and migrations, the agent adds contracts and missing signatures where the code will ship. It keeps existing implementations and fills in missing bodies after approval. ([#674](https://github.com/githubnext/pdd-kit/pull/674))
- **Clearer progress during questions.** The status line and `/pdd-status` say “Clarifying your intent” when you review the written plan. The approval prompt still names the plan. ([#673](https://github.com/githubnext/pdd-kit/pull/673))
- **Progress after an answer.** The agent records whether it’s revising the plan or ready for approval. Answering a question doesn’t start a proof. ([#679](https://github.com/githubnext/pdd-kit/pull/679))
- **A less crowded status line.** The 100% bar clears after five seconds or on the next refresh. Open `/pdd-status` to see the result again. ([#680](https://github.com/githubnext/pdd-kit/pull/680))

### Changed

- The installer shows which agents it set up and how to ask for your first proof. Use `--verbose` (`-Verbose` on Windows) to see installation paths, commands and checks. Warnings and failures still appear by default. ([#669](https://github.com/githubnext/pdd-kit/issues/669))

## [0.0.4] - 2026-12-14

PDD Kit 0.0.4 installs prebuilt proof tools and lets you follow verification from your agent or a second terminal.

**Breaking change:** Sign in with GitHub CLI before the first download. Your account needs read access to `githubnext/pdd-kit`. In CI, put PDD Kit on `PATH` and give only the install step a `GITHUB_TOKEN` with read access.

- **Faster setup.** All five backends reuse pinned archives. C# installations use the upstream F* nightly without compiling F* or OCaml. ([#661](https://github.com/githubnext/pdd-kit/pull/661), [#663](https://github.com/githubnext/pdd-kit/pull/663), [#666](https://github.com/githubnext/pdd-kit/pull/666))
- **C# loop invariants.** The trust gate checks nested calls only when the proof or Release evaluates them. Regenerate the gate with `pdd-kit tool pulse-csharp trust-gate`. ([#660](https://github.com/githubnext/pdd-kit/pull/660))
- **Live progress.** Passing checks record the steps they establish. View the checklist in your agent or run `pdd-kit tool progress watch` in another terminal. ([#659](https://github.com/githubnext/pdd-kit/pull/659), [#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.4-rc.1] - 2026-12-14

PDD Kit 0.0.4-rc.1 installs prebuilt verifiers and shows local proof progress while you work.

**Breaking change:** Fresh verifier downloads require read access to `githubnext/pdd-kit`. Sign in with GitHub CLI. In CI, put PDD Kit on `PATH` and give only the install step a `GITHUB_TOKEN` with read access.

- **Faster setup.** All five backends install pinned archives and reuse valid tools offline. C# projects no longer need to build F* or OCaml. ([#661](https://github.com/githubnext/pdd-kit/pull/661))
- **C# trust checks.** Loop invariants can use nested calls when neither the proof nor Release evaluates their arguments. Regenerate the gate with `pdd-kit tool pulse-csharp trust-gate`. ([#660](https://github.com/githubnext/pdd-kit/pull/660))
- **Live progress.** Passing checks record the steps they establish. View the checklist in your agent or run `pdd-kit tool progress watch` in a second terminal. ([#659](https://github.com/githubnext/pdd-kit/pull/659), [#662](https://github.com/githubnext/pdd-kit/pull/662))

## [0.0.3] - 2026-12-14

PDD Kit 0.0.3 updates the Atomic extension for Atomic 0.12.10.

- **Atomic compatibility.** The extension now uses matching versions of Atomic and its terminal interface for development and testing. Other agent integrations are unchanged. ([#656](https://github.com/githubnext/pdd-kit/pull/656))

## [0.0.2] - 2026-12-13

PDD Kit 0.0.2 protects your other settings when it updates or removes its status line.

- **Status line updates.** If only the command path changes in the same profile, setup updates its own unchanged line without asking again. Uninstall restores your original setting and keeps unrelated edits. ([#654](https://github.com/githubnext/pdd-kit/pull/654) by [@disamhembere](https://github.com/disamhembere))
- **Settings links.** Setup leaves links with missing targets intact. ([#645](https://github.com/githubnext/pdd-kit/issues/645))
- **Copilot CLI on Windows.** Setup skips the status line if the command path contains `%`. ([#645](https://github.com/githubnext/pdd-kit/issues/645))

## [0.0.1] - 2026-12-13

With PDD Kit 0.0.1, the first stable release, you can turn a requirement into a formal spec with your coding agent and follow the proof step by step.

- **Follow the work.** See the current step, what comes next, and when your agent needs your approval. Depending on the agent, progress appears in the status line or in chat. ([#627](https://github.com/githubnext/pdd-kit/pull/627), [#651](https://github.com/githubnext/pdd-kit/pull/651) by [@disamhembere](https://github.com/disamhembere))
- **Revisit a decision.** In Atomic, Pi, or OpenCode 1, choose a step or an answered question in `/pdd-status` to read the conversation behind it. In a shell, run `pdd-kit tool progress show --format checklist --links` to find the same entries. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))
- **Match a proof to the code you have.** PDD Kit only marks a proof complete when passing checks cover the current files in the plan, even if you check several Rust crates or TLA+ models separately. ([#508](https://github.com/githubnext/pdd-kit/pull/508) by [@disamhembere](https://github.com/disamhembere), [#597](https://github.com/githubnext/pdd-kit/pull/597))
- **Check what a TypeScript spec rules out.** LemmaScript checks examples marked `pdd_refute` even when they're the only tests in the adjacent `.test.ts` file. That catches a spec that accepts an answer you meant to exclude. ([#641](https://github.com/githubnext/pdd-kit/pull/641))
- **Install without a compiler.** The installer selects a prebuilt archive for macOS, Linux, or Windows on x64 or arm64. You can choose the latest stable release or request an exact tag. ([#192](https://github.com/githubnext/pdd-kit/pull/192), [#650](https://github.com/githubnext/pdd-kit/pull/650))

### Changed

- The installer prefers the latest stable release. Use `--version 0.0.1` on macOS or Linux, or `-Version 0.0.1` in PowerShell, to select this version. ([#650](https://github.com/githubnext/pdd-kit/pull/650))
