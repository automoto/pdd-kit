# Demos and examples

After you [install PDD Kit](installation.md), ask your coding agent to verify a rule you care about. You don't need to write a proof or choose a verifier. Your agent uses PDD Kit's skills and tools to do that work.

## Example prompts

Open your project in your coding agent. To let your agent propose what to verify, ask:

```text
Verify my codebase.
```

Your agent reads the code, tests, and history. It asks you about choices those sources don't settle.

### Example: a refund limit

In a project that handles refunds, try a specific request:

```text
Verify that we never refund more than the remaining balance.
```

A function that **refuses every refund** satisfies that rule. A verifier could prove the rule and still miss that no customer gets a refund.

Your agent can use [`ast_grep`](../../packages/core/docs/ast-grep.md) to find where the service calls `issue_refund`, then compare those calls with the tests. If the behavior at the limit is unclear, the conversation might look like this:

> **Agent:** A customer has $20 left to refund and requests exactly $20. Should the refund go through?
>
> **You:** Yes, if the request is otherwise valid. If they ask for $21, refuse it and leave the balance unchanged.

Your agent writes tests for both examples and a specification (spec) for the general rule. Check that the plan covers both outcomes:

- Accept otherwise valid refunds up to the remaining balance. The $20 case rules out a function that always refuses.
- Refuse larger requests without changing the balance. The $21 case checks what happens after a refusal.

### Targeted and advanced prompts

You can also name a function, specify behavior to keep, or ask which tool can check a file:

```text
Prove that src/cache.rs::insert keeps the capacity bound.
Plan lib/parser.c::parse, and keep its error behavior.
Which proof backend would take src/queue.ts, and why?
```

For one small, existing function with no side effects, your agent can work directly in the conversation. For a new project, a migration, or a change across several functions, expect a [plan to review](#what-you-see).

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

For a full verification request, your agent uses the `pdd-kit` command to [set up the verification tools](installation.md#what-happens-on-first-use). Here's where your input matters:

1. **Answer questions about behavior.** If progress pauses, check for an unanswered question. Your agent turns your answers into rules a verifier can check. Two reviewers check the spec and its examples.
1. **Review the plan.** Start at `plans/__plan__.md`. Follow the links to each operation and read the guarantees, decisions, and assumptions. The matching page under `research/` explains the evidence. Tell your agent what to change.
1. **Ask for the proof.** Confirming the behavior doesn't start a proof. When the plan says `Status: ready to prove` and you agree, reply `Prove the plan.` Your agent runs the verifier. Two other agents look for counterexamples, including behavior the spec allows but you didn't intend.
1. **Check how future changes will be tested.** By default, your agent adds the proof check to your build and continuous integration (CI). It pushes nothing unless you ask. To skip build and CI changes, ask for a proof only.
1. **Read the report.** A **pass** means the proof and independent checks succeeded. A **blocked** result names what stopped the run. A **fail** lists problems the agents couldn't resolve. The report separates [proven, tested, and trusted claims](../../README.md#read-the-report) and includes the commands and exit codes.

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
| `pdd-kit setup` | Adds or updates the integration for each supported agent it finds on your `PATH`. It takes `--agents LIST` and `--dry-run`, as the installer does. |
| `pdd-kit update` | Installs the latest stable release, then sets up your agents again. |
| `pdd-kit uninstall` | Removes the kit and its agent integrations. By default, it [keeps downloaded proof tools and your plans](installation.md#uninstall). |
| `pdd-kit tool …` | Runs a proof backend's tools and checks plans. `pdd-kit tool backend src/parser.rs::parse` names the backend for that function, and why. |
| `pdd-kit mcp` | Serves `ast_grep` to an agent over the Model Context Protocol (MCP). |
| `pdd-kit help` | Prints the usage, or with `COMMAND`, the help of one command. |

Replace `LIST` with comma-separated agent names, such as `claude,codex`, and `COMMAND` with a `pdd-kit` subcommand name.

## Next steps

- To read a generated plan, see [Read a PDD Kit plan](../../packages/core/docs/readable-plan.md).
- To see how PDD Kit picks a backend and pins each proof tool, see [Proof backends and tool pins](../../packages/core/docs/proof-backends.md).
- If something fails, see [Troubleshooting](troubleshooting.md).
