# Contributing to PDD Kit

This guide is for developers who change PDD Kit's code, skills or docs.

- Contributions are [released](https://docs.github.com/site-policy/github-terms/github-terms-of-service#6-contributions-under-repository-license) to the public under the [project's open source license](LICENSE.md).
- This project follows a [Code of Conduct](CODE_OF_CONDUCT.md). When you take part, you agree to its terms.
- Report a security vulnerability as [SECURITY.md](SECURITY.md) says, not in a public issue.

## Before you start

- **A bug fix or a small docs change:** open a pull request.
- **A new feature or agent integration, or a change in how a skill or proof backend behaves:** open an [issue](https://github.com/githubnext/pdd-kit/issues) first. Agree on the approach before you write code.

## Prepare a checkout

You need [Node.js](https://nodejs.org) 24.20 or later, Git, and a stable [Rust](https://rustup.rs) toolchain with `cargo` and a C compiler (MSVC on Windows). Run these commands:

```bash
git clone https://github.com/githubnext/pdd-kit.git
cd pdd-kit
npm ci                 # the dependencies of every workspace
npm run build:native   # the native module behind ast_grep
```

Node.js runs the TypeScript files directly, so there is no TypeScript build. The [repository map](docs/agent-guides/project-and-development.md#repository-map) shows where each part lives.

## Run the checks

Continuous integration (CI) runs these checks. Run them before you push:

```bash
npm run typecheck
npm test
shellcheck scripts/*.sh   # when you change a shell script in scripts/
```

The tests use a temporary home and agent configuration, and never install into your agents.

## Follow the repository rules

Follow the hard rules in [AGENTS.md](AGENTS.md). After you change a skill in `apps/skills/core/`, refresh the plugins' copies and commit them:

```bash
npm run sync:skill-copies
```

## Open a pull request

1. Keep it to one change, with tests for each behavior that it adds or fixes.
1. Write the title in [Conventional Commits](https://www.conventionalcommits.org) form, for example `fix(install): keep an existing PATH entry`.
1. Complete the pull request template: what changed, why, and how you tested it.
1. Make sure that every required check passes, and resolve each review thread.

A maintainer reviews the pull request and squash-merges it.
