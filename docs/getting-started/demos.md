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

- **A new project, a migration, several units or unclear intent:** PDD Kit writes a plan. It proves the code after you approve the plan.
- **One small, existing pure function:** PDD Kit does the work inline and replies in the chat. It calls a result proven only if a check it ran passed.

### New projects and migrations

Start in an empty project folder and describe the behavior. For example:

```text
Build a verified refund calculator from scratch. Refuse refunds above the remaining balance.
```

With no target language specified, your agent uses Lean for both the code and the proofs. Your agent runs `pdd-kit tool lean install` and records the toolchain it prints in the new package's `lean-toolchain` file. You review the proposed modules and theorem statements before implementation. Your agent builds the package with Lake and checks the proofs with Lean.

A new Lean library follows the layout of [Mathlib](https://github.com/leanprover-community/mathlib4) and [Batteries](https://github.com/leanprover-community/batteries). For example, `Refunds.lean` sits beside `Refunds/` and the Lake configuration. It imports `Refunds.Limit` from `Refunds/Limit.lean`, where the function and its proof live. A port from Rust doesn't need a `crates/` or `src/` wrapper.

The same default applies when the source exists but the destination is new:

```text
Migrate the Python refund calculator into a new project. Preserve its rounding and error behavior.
```

Python describes the original code, not the target. Your agent maps the original operations to Lean modules and compares both implementations on shared examples. The Lean proofs cover the new implementation. Matching examples alone don't prove that the two implementations are equivalent.

To choose another language, name it in your request:

```text
Plan a new Rust library for refunds. Add the signature and contract for issue_refund.
Refuse amounts above the remaining balance without changing the charge.
```

`pdd-plan` follows common practice for the language, framework and kind of application. Here it creates `Cargo.toml` and declares the refunds module in `src/lib.rs`. In `src/refunds.rs`, it writes the signature and contract for `issue_refund`. A stub marks the missing body. After plan approval, `pdd-prove` implements and proves `issue_refund` in `src/refunds.rs`.

If the destination already exists, start in the target service instead:

```text
Plan the migration of refunds into this service. Add contracts for validate_refund
and issue_refund in the existing refunds module. Only validate_refund exists today.
```

The agent follows the target service's conventions. It keeps `validate_refund`'s body and adds the missing `issue_refund` signature and contract beside it. After plan approval, `pdd-prove` implements only `issue_refund` and runs the verifier on both functions against the approved contracts. Neither function moves.

In the Rust example, open `plans/refunds/__plan__.md` and follow the link to `issue_refund.md`. The plan describes the refund limit and links to the contract in `src/refunds.rs`. Its counterpart, `research/refunds/issue_refund.md`, explains why the limit matters and how to check it. For a migration, both paths follow the target service's modules. The research also maps the original APIs to the target entrypoints.

The plan stays a draft until its source links can point to a commit with those lines. Checking the spec doesn't prove an unfinished function. To get a readable plan without source changes, say `plan only`.

There's no parallel `verified/` tree. Executable models live beside the code they describe. Their plans and research stay with the operations they describe.

## What you see

On the plan path, you see these steps in your agent:

1. **Questions.** The agent reads your code, tests and history. In the chat, it asks you when it needs more context, with choices.
1. **The spec.** It writes the spec and SPOTs in your project, most often on your own code and tests. Two reviewers check them.
1. **The plan.** Start at `plans/__plan__.md`. Follow the modules to each operation, read its guarantees and decisions, and tell the agent what to change. The plan links to the evidence under `research/`. Confirming the intent doesn't start a proof. When the plan is `ready to prove`, reply `Prove the plan.` to approve it.
1. **The proof.** The first time a proof backend is needed, PDD Kit installs its proof tool in `~/.pdd-kit/tools`, which needs network access. Then it proves the code, and two adversaries test for what the proof can't show, such as a spec that doesn't match what you meant.
1. **CI.** `pdd-ship` edits your build and CI files to run the proof, with no separate question. It pushes nothing unless you ask. To skip this step, ask for a proof only.
1. **The report.** The agent's last reply starts with the outcome: pass; blocked, with the blocker; or fail, with what is still open. Then it lists what is proven, tested and trusted, with each command it ran and the exit code. Only a pass is a proof.

The agent sets the status on the first line of each entrypoint plan. Your reply does not change it. `Status: ready to prove` means that the plan check passed and both reviewers approved the spec. With `Status: draft`, PDD Kit proves the plan only when you ask for that plan, and the report says that the plan was not approved.

## Real proofs in this repository

PDD Kit checks its own code in CI on every commit. Browse these folders to see real specs, proofs and CI gates:

- **By entrypoint:** Browse PDD Kit's [plans](../../plans/__plan__.md) and [research](../../research/__research__.md) by module.
- **Rust with Verus:** [`packages/natives/kernel`](../../packages/natives/kernel) holds the verified core behind `ast_grep`.
- **TypeScript with LemmaScript:** [`packages/core/lakefile.lean`](../../packages/core/lakefile.lean) and [`packages/setup/lakefile.lean`](../../packages/setup/lakefile.lean) list the verified TypeScript units and their Lean proofs.
- **Protocols and state machines with TLA+:** The [MCP root permissions model](../../packages/core/src/mcp/McpRoots.model/) sits next to [the server](../../packages/core/src/mcp/server.ts).
- **GitHub Actions proof gates:** [`.github/workflows/test.yml`](../../.github/workflows/test.yml) runs the `proofs (Verus)`, `proofs (LemmaScript)` and `proofs (TLA+)` jobs on every commit.

## Commands

You can also run the `pdd-kit` command yourself:

| Command | What it does |
| --- | --- |
| `pdd-kit setup` | Adds PDD Kit to each agent on this machine, or updates it. It takes `--agents LIST` and `--dry-run`, as the installer does. |
| `pdd-kit uninstall` | Removes PDD Kit from each agent and from this machine. |
| `pdd-kit tool …` | Runs a proof backend's tools and checks plans. `pdd-kit tool backend src/parser.rs::parse` names the backend for that function, and why. |
| `pdd-kit mcp` | Serves `ast_grep` to an agent over the Model Context Protocol (MCP). |
| `pdd-kit help` | Prints the usage, or with `COMMAND`, the help of one command. |

Replace `LIST` with comma-separated agent names, such as `claude,codex`, and `COMMAND` with a `pdd-kit` subcommand name.

## Next steps

- To read a generated plan, see [Read a PDD Kit plan](../../packages/core/docs/readable-plan.md).
- To see how PDD Kit picks a backend and pins each proof tool, see [Proof backends and tool pins](../../packages/core/docs/proof-backends.md).
- If something fails, see [Troubleshooting](troubleshooting.md).
