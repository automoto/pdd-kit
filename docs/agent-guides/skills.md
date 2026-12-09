# Skills

This guide is for contributors who change skills. Every integration installs the same skills.

## Where skills live

Each skill is a folder, `apps/skills/core/<name>/`, with `SKILL.md` and, when needed, `references/`, `scripts/` or `assets/`, as the [Agent Skills specification](https://agentskills.io/specification) describes.

- **Workflow skills:** `pdd-kit-manual`, `pdd-setup`, `pdd-plan`, `pdd-prove`, `pdd-ship`, `create-plan-artifact`, `pdd-voice` and `pl-research`.
- **Backend skills:** `verus`, `lemmascript-typescript`, `pulse-c`, `pulse-csharp`, `tla`, and their helpers.

## Rules for a skill

- **`name`:** the folder name, 1 to 64 lowercase letters, digits and single hyphens.
- **`description`:** a string of at most 1,024 characters: what the skill does and when to use it.
- **Other fields:** only `license`, which every skill sets, `compatibility` (a string of at most 500 characters), `metadata` (a map of strings) and `allowed-tools`.
- **A copied skill** records `upstream-repo`, `upstream-path` and `upstream-commit` in `metadata`. It never uses `github-*` keys, which `gh skill install` writes.
- **Length:** `SKILL.md` stays under 500 lines. Move detail into `references/`, one level below the skill.
- **Words every agent follows:** no tool, command syntax or markup that only one agent has. Write "ask the person", "start an independent reviewer as a sub-agent when your agent has them", or "record it in `decisions.md`". Every integration provides `ast_grep`, `pdd-kit tool …` and the `pldb` tools, so they are allowed.
- **Plans** live in `.pdd-kit/plans/<slug>/`. Questions go to the person in the agent's chat.
- **No version claims:** never say what a formal language or tool supports at a version, and never name a pinned version. Say how to check the installed tool: run it on a small probe, or read its source.
- **Links:** a relative link reaches a file, and a named heading, inside `apps/skills/`. An agent gets only that folder.

## Tests

`npm test` runs these tests:

- `tests/skills.test.ts`: the rules on this page. `tests/support/skills.ts` holds the frontmatter parser, the single-agent terms, the version-claim guard and the link checker.
- `tests/workflow-guidance.test.ts`: the workflow skills keep what an agent may install without asking, and what it never does unasked. They also keep when a plan counts as reviewed and a proof as attacked, and where the plan lives. Rewording a rule passes; dropping it fails.
- `tests/backend-skills.test.ts`:
  - Each backend's own skill teaches modelling, specifying, proving and attacking. Its cheat catalogue covers the six classes, each entry with an example and a way to detect it. Its attacker's table runs each attack in a sandbox.
  - A copied skill (`tests/support/vendored-skills.ts`) records its upstream repository, path and commit in `metadata`, and what PDD Kit changed in `metadata.pdd-kit-changes`. `license` and `LICENSE.md` carry the upstream license.
  - No skill has `metadata.github-*` keys: `gh skill install` writes them, and `gh skill publish` refuses a skill that has them.
- Also `tests/backend-guidance.test.ts`, `tests/backend-skills-ast-grep.test.ts`, `tests/verus-references.test.ts` and `tests/vendor-skills.test.ts`.
