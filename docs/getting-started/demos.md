# Demos and examples

This guide is for developers who have installed PDD Kit. It gives example prompts, a proof-run walkthrough, and the `pdd-kit` CLI commands. If you have not installed PDD Kit yet, see [Install PDD Kit](installation.md).

## Example prompts

Start your coding agent in your project folder, for example `cd my-project` followed by `claude`. You do not need to name a function, a property, or a formal tool. Start with one plain prompt:

```text
Verify my codebase.
```

PDD Kit reads your code, tests and history, proposes what to prove, and asks you when it needs more context.

### Targeted and advanced prompts

When you want to scope a specific function, lock down behavior, or check which backend applies, ask directly:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
Plan lib/parser.c::parse, and keep its error behavior.
Which proof backend would take src/queue.ts, and why?
```

The agent loads the `pdd-kit-manual` skill, which picks one of two paths and tells you which:

- **Several [units](../reference/glossary.md#unit), or intent that is not clear:** PDD Kit writes a plan. It proves the plan after you approve it.
- **One small, pure function:** PDD Kit does the work inline and replies in the chat. It calls a result proven only if a check it ran passed.

## What you see

On the plan path, you see these steps in your agent:

1. **Questions.** The agent reads your code, tests and history. In the chat, it asks you when it needs more context, with choices.
1. **The spec.** It writes the [spec](../reference/glossary.md#spec) and [SPOTs](../reference/glossary.md#spot) in your project, most often on your own code and tests. Two [reviewers](../reference/glossary.md#reviewers-and-adversaries) check them.
1. **The plan.** It writes the [plan](../reference/glossary.md#plan) in `.pdd-kit/plans/SLUG/` in your project. `SLUG` is the folder name that the agent chooses and reports. Read `plan.md`, and tell the agent what to change. When the plan is `ready to prove`, reply `Prove the plan.` to approve it.
1. **The proof.** The first time a [proof backend](../reference/glossary.md#proof-backend) is needed, PDD Kit installs its [proof tool](../reference/glossary.md#proof-tool) in `~/.pdd-kit/tools`, which needs network access. Then it proves the code, and two adversaries test for what the proof can't show, such as a spec that doesn't match what you meant.
1. **CI.** `pdd-ship` edits your build and CI files to run the proof, with no separate question. It pushes nothing unless you ask. To skip this step, ask for a proof only.
1. **The report.** The agent's last reply starts with the outcome: pass; blocked, with the blocker; or fail, with what is still open. Then it lists what is proven, tested and trusted, with each command it ran and the exit code. Only a pass is a proof.

The agent sets the first line of `decisions.md` in the plan folder, and your reply does not change it. `Status: ready to prove` means that the plan check passed and both reviewers approved the spec. With `Status: draft`, PDD Kit proves the plan only when you ask for that plan, and the report says that the plan was not approved.

## Real proofs in this repository

PDD Kit checks its own code in CI on every commit. Browse these folders to see real specs, proofs and CI gates:

- **Rust with Verus:** [`packages/natives/kernel`](../../packages/natives/kernel) holds the verified core behind `ast_grep`.
- **TypeScript with LemmaScript:** [`packages/core/lakefile.lean`](../../packages/core/lakefile.lean) and [`packages/setup/lakefile.lean`](../../packages/setup/lakefile.lean) list the verified TypeScript units and their Lean proofs.
- **Protocols and state machines with TLA+:** [`models/tla`](../../models/tla) holds the TLA+ models and TLC configurations.
- **GitHub Actions proof gates:** [`.github/workflows/test.yml`](../../.github/workflows/test.yml) runs the `proofs (Verus)`, `proofs (LemmaScript)` and `proofs (TLA+)` jobs on every commit.

## Commands

You can also run the [`pdd-kit` command](../reference/glossary.md#pdd-kit-command) yourself:

| Command | What it does |
| --- | --- |
| `pdd-kit setup` | Adds PDD Kit to each agent on this machine, or updates it. It takes `--agents LIST` and `--dry-run`, as the installer does. |
| `pdd-kit uninstall` | Removes PDD Kit from each agent and from this machine. |
| `pdd-kit tool …` | Runs a proof backend's tools and checks plans. `pdd-kit tool backend src/parser.rs::parse` names the backend for that function, and why. |
| `pdd-kit mcp` | Serves [`ast_grep`](../reference/glossary.md#ast_grep) to an agent over the Model Context Protocol (MCP). |
| `pdd-kit help` | Prints the usage, or with `COMMAND`, the help of one command. |

Replace `LIST` with comma-separated agent names, such as `claude,codex`, and `COMMAND` with a `pdd-kit` subcommand name.

## Next steps

- To read a generated plan, see [Read a PDD Kit plan](../../packages/core/docs/readable-plan.md).
- To see how PDD Kit picks a backend and pins each proof tool, see [Proof backends and tool pins](../../packages/core/docs/proof-backends.md).
- To find terms from a plan or report, see the [Glossary](../reference/glossary.md).
- If something fails, see [Troubleshooting](troubleshooting.md).
