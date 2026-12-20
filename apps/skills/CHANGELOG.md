# Changelog

## [Unreleased]

## [0.0.14] - 2026-12-20

### Changed

- Setup and CI instructions no longer ask for GitHub credentials to install the pinned proof tools.
  ([#726](https://github.com/githubnext/pdd-kit/pull/726))

## [0.0.11] - 2026-12-18

### Fixed

- The agent documents existing approved contracts without rewriting them. An open question needs your explicit permission to prove under the stated assumption. A passing check no longer replaces independent review. ([#706](https://github.com/githubnext/pdd-kit/issues/706))
- Proof instructions distinguish deliberately false examples from ordinary tests, keep C# declarations visible in Release builds and follow LemmaScript’s rule against `native_decide`. ([#706](https://github.com/githubnext/pdd-kit/issues/706))
- Plans show the full contract and keep each diagram focused on one rule. Reports can cite the commands that checked the work. ([#706](https://github.com/githubnext/pdd-kit/issues/706))

## [0.0.10] - 2026-12-18

### Changed

- The agent records progress without a commit. When a plan needs a permanent link to code, the agent commits only the reviewed changes locally without asking. It respects requests for drafts, documentation only or no commits. Intent checks compare the expected result and the exception in one example. ([#703](https://github.com/githubnext/pdd-kit/issues/703))

## [0.0.9] - 2026-12-17

### Changed

- Agents check the active plan and step after a project rename or handoff. If the record is current but the bar is stale, they explain when to reload. ([#697](https://github.com/githubnext/pdd-kit/pull/697))
- Standalone specs use domain names in the production source tree. Plans and research follow the same logical modules, even when a user action spans several packages. ([#697](https://github.com/githubnext/pdd-kit/pull/697))
- Agents show how the system works with a short diagram. They walk through each intent choice using the same example and link only to the plan when asking for confirmation. ([#697](https://github.com/githubnext/pdd-kit/pull/697))
- Architecture proposals compare designs that fit the language and framework, including performance, accessibility, proof effort and what still needs to be trusted. They connect features from similar products to proposed correctness and security guarantees. ([#697](https://github.com/githubnext/pdd-kit/pull/697))

## [0.0.8] - 2026-12-17

### Changed

- New projects and migrations from scratch default to Lean when neither you nor the destination specifies a language. New Lean libraries use a root module beside its module directory, not a copy of the upstream workspace. Existing targets keep their language and layout. ([#690](https://github.com/githubnext/pdd-kit/pull/690))
- Intent review questions now show where to read the plan and its supporting research, including after revisions. ([#691](https://github.com/githubnext/pdd-kit/pull/691))
- Agents now put TLA+ files and replay tests beside the code they describe, for example `src/queue/Lease.model/` next to `src/queue/lease.ts`. Shared protocols get one model at their nearest common source owner. ([#690](https://github.com/githubnext/pdd-kit/pull/690))

## [0.0.7] - 2026-12-16

### Breaking Changes

- Plans and research now follow the target project's modules. Start at `plans/__plan__.md` or `research/__research__.md`. To migrate, ask the agent to split grouped plans into one pair per operation, keep prior decisions and diagrams on the plan, and check coverage and links before removing old files. ([#685](https://github.com/githubnext/pdd-kit/pull/685))

## [0.0.6] - 2026-12-16

### Changed

- For plan and proof reviews, your agent prefers the latest available model in each eligible family unless you request another. It checks which models ran before counting independent reviews. ([#682](https://github.com/githubnext/pdd-kit/pull/682))

### Fixed

- After you answer a plan review, the agent checks the recorded step before delegating work. It flags links to uncommitted code and keeps the plan in draft until the links point to a matching commit. Confirming the plan doesn’t authorize a commit. ([#677](https://github.com/githubnext/pdd-kit/issues/677), [#682](https://github.com/githubnext/pdd-kit/pull/682))

## [0.0.5] - 2026-12-15

### Changed

- For new projects and migrations, `pdd-plan` puts signatures and contracts in the modules you'll ship. You can review the layout and contracts together. `pdd-prove` fills in missing bodies and proves new and existing implementations in those same files. ([#670](https://github.com/githubnext/pdd-kit/issues/670))

### Fixed

- After you answer a plan question, the agent records the work it resumes instead of leaving the status bar waiting on you. Confirming intent and approving a proof remain separate. ([#677](https://github.com/githubnext/pdd-kit/issues/677))

## [0.0.4] - 2026-12-14

### Changed

- The C# skill explains how to match your project's annotations to the verifier, distinguish proof-only calls from ordinary conditional methods, and review a `[PulseBody]` induction proof.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
- `pdd-setup`, `pdd-prove` and `pdd-ship` say that the ready check, the trust account and the trust gate check record their own steps when they pass, so a skipped `record` no longer leaves the status line behind. `pdd-prove` explains the scope of Verus `--files` and the required TLC configuration checks. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
- Setup and shipping instructions now use `pdd-kit tool BACKEND install` for local proofs and CI, and explain how to use the installed tools without building them from source. ([#658](https://github.com/githubnext/pdd-kit/issues/658))

## [0.0.4-rc.1] - 2026-12-14

### Changed

- The C# skill explains how to match your project's annotations to the verifier, distinguish proof-only calls from ordinary conditional methods, and review a `[PulseBody]` induction proof.
  ([#658](https://github.com/githubnext/pdd-kit/issues/658))
- `pdd-setup`, `pdd-prove` and `pdd-ship` say that the ready check, the trust account and the trust gate check record their own steps when they pass, so a skipped `record` no longer leaves the status line behind. `pdd-prove` explains the scope of Verus `--files` and the required TLC configuration checks. ([#535](https://github.com/githubnext/pdd-kit/issues/535))
- Setup and shipping instructions now use `pdd-kit tool BACKEND install` for local proofs and CI, and explain how to use the installed tools without building them from source. ([#658](https://github.com/githubnext/pdd-kit/issues/658))

## [0.0.1] - 2026-12-13

### Added

- The verification skills report each change of step in chat, so you can follow a plan even if your agent has no status line. ([#508](https://github.com/githubnext/pdd-kit/pull/508) by [@disamhembere](https://github.com/disamhembere))
- `pdd-plan` records a chat link beside each answer in the plan's `decisions.md`. You can trace a requirement back to the conversation that settled it. ([#652](https://github.com/githubnext/pdd-kit/pull/652) by [@disamhembere](https://github.com/disamhembere))
