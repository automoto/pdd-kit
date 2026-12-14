# Lessons from code review

This guide is for coding agents and maintainers. It lists mistakes that reviewers have caught more than once, so a change avoids them before it is pushed. Each lesson says what to do, why, and how to check it. When a review finds a new kind of mistake that could happen again, add it here in the same change.

## Before you push

- **Rebase onto `main` first.** `main` moves fast, often several times a day, and it changes wording and docs across the repository. For example, user-facing text says "proven", not "proved", and the glossary is gone. After a rebase, check what you added against what `main` changed, as well as resolving the conflicts.
- **Run the checks that cover your change, not only its own tests.** Some checks read the whole repository, so a change in one package can turn another package's check red. These lessons name them.
- **End each file with one newline.** CI's diff check flags a blank line at the end of a file.

## The LemmaScript check reads every file

**What to do:** don't use a computed key on a value whose type could be any object, in any file of the TypeScript project. That includes tests, helpers and `packages/setup`. For example, `const { [id]: _, ...rest } = record ?? {}` is out. Use `Object.fromEntries(Object.entries(record).filter(([key]) => key !== id))` instead.

**Why:** LemmaScript's accessor check trusts a number key in a proved unit, such as `starts[middle]`, only while nothing in the whole program can replace a `Math` member. One computed key anywhere is enough to make it refuse every proved unit that indexes an array, and CI's `proofs (LemmaScript)` shards turn red together.

**How to check:** run the backend on one unit that indexes an array. It takes about 30 seconds:

```bash
node bin/pdd-kit.mjs tool backend --backend lemmascript packages/core/src/backends/verus/derive-rules.ts packages/core/src/backends/verus/derive-rules.test.ts
```

A refusal names the line that caused it, which may be in another package.

## `packages/setup` loads without `node_modules`

**What to do:** in `packages/setup/src`, import only `node:` modules and files by relative path. Add no package dependency, not even `@githubnext/pdd-kit-core`. To reuse core code, import its file by path, as `status-line.ts` imports `../../core/src/shell-words.ts`, and only a file that imports nothing from a package.

**Why:** CI's Windows installer tests run setup from a checkout with no `node_modules`, and the installers run it before anything else is installed.

**How to check:** copy the checkout without `node_modules` and import `packages/setup/src/index.ts` there.

## Commands that an agent runs

- **Pass paths as data, never as command text.** An agent substitutes variables such as Gemini CLI's `${extensionPath}` into a hook's command without escaping them. Quotes don't make that safe: a path that holds a quote, `$(…)` or a backtick runs as code. Hand the path to the command through the environment or stdin instead.
- **Write for every shell that the agent may use.** Claude Code on Windows runs a status line with Git Bash, or with PowerShell when Git Bash is missing. Gemini CLI runs a hook in bash, or in PowerShell on Windows. A word in single quotes followed by more words parses in bash but fails in PowerShell. cmd.exe still expands `%NAME%` inside double quotes. Check the command in each shell, with a test that runs the exact string the agent runs.
- **Check the agent's own release, not its docs alone.** See "Check each agent's format against the agent" in [AGENTS.md](../../AGENTS.md#hard-rules).

## A person's settings and secrets

- **Stage a file privately and exclusively.** When you replace a person's file, such as an agent's `settings.json`, create the staging file with an exclusive open that never follows a link. Make it private (`0600`) from the first byte, then set the final mode and rename it into place. A predictable staging name at default permissions can expose a private file, or be redirected through a link.
- **Don't copy, print or store what can hold a secret.** A settings file or a command line can hold an API key or a token. Record only what a later step needs, such as one setting's value or a hash, and name a command as "your status line", not by its text. That applies to `--dry-run` output too.
- **Tell a missing file from an unreadable one.** Only `ENOENT` means that setup may create the file. Any other read error fails the step and writes nothing.
- **Write through a link, don't replace it.** A person's config is often a link into their dotfiles. When you read a config through a link, write to the file it resolves to, so the rename doesn't turn the link into a regular file.
- **Key a record by everything that can vary.** An agent can have several settings files, such as Claude Code's profiles through `CLAUDE_CONFIG_DIR`. A record or saved command kept once per agent is overwritten by a second profile, and then restores the wrong one. Either key it by the file it belongs to, or refuse, and say why, while a live record exists for another file. Check this before you ask, so a "no" can't replace a live record either.
- **Act only on what the person approved.** When uninstall lists what it will change and asks, it must change exactly that: the record it listed and the file it resolved. Derive a managed path from PDD Kit's own folder, never from an absolute path stored in a record.

## Data from a project on screen

- **Draw a status line or checklist only through `render.ts`.** A project's record holds free text, such as a blocked run's note, which can contain control characters and line breaks. `render.ts` makes that text safe before it fits, paints or builds anything. Code that assembles its own text bypasses that.
- **Keep reads inside what the client granted.** In `pdd-kit mcp`, a read that a client asks for, such as Codex's status line, goes through `withLatestRoots` like `ast_grep` does. A folder outside the client's latest roots gets the neutral answer, never a fallback to the server's own folder.

## Checks that refuse

- **Test that a check can pass, not only that it refuses.** A check that refuses everything passes every test of its refusals. `ship.done`'s evidence gave `trustGateState` the project's top where it takes the gate's folder, so it refused every project, and its one test, of a missing gate, still passed. Pair each refusal test with one where the evidence holds, made the way a person makes it, such as by running `pdd-kit tool verus trust-gate`.
