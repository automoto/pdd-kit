---
name: pdd-prove
description: >
  Prove an implementation against its approved spec in the code where it lives, have adversaries on other model
  families try to break it, repair, and wire the proof into the host build and CI. Use whenever approved
  contracts or a plan's spec exist and the task is to prove, implement or finish that code.
license: MIT
---

# Prove code against its plan

A proof counts only when the spec it proves is the approved one, the checker really ran on it, and the
code people run is the code that was proven. Each step below protects one of those.

For native Lean, implement the approved declarations in their original modules. Follow
[Native Lean projects](../lean4/SKILL.md#native-lean-projects) instead of backend-specific commands
and receipts. Keep the approval, independent review and repair steps below, but report the verdict in
research instead of recording `proved` for native Lean. In a migration, compare
the new code with the original on shared inputs. A Lean proof alone doesn't prove the port equivalent.

Record each step per operation as you reach it, with `pdd-kit tool progress record <key> <step>`.
Use the exact path under `plans/` without `.md` (`pdd-kit-manual`, Show the person where the run is).
A passing `pdd-kit tool <backend> trust` or `pdd-kit tool tla tlc` records only a receipt, never `proved`.
The checker can't tell whether the spec matches the person's intent. That's part of the review.

| When | Step |
| --- | --- |
| The person asked to prove a ready plan | `plan.ready`, then `approved`, then `prove.implement` when step 2 starts |
| Each round of step 3 | `prove.attack --try <round>` |
| Step 4 fixes what a round found | `prove.repair` |
| Both adversaries pass the same round and the receipts are current | `proved` for registered backends, as in step 4 |
| The proof is blocked, or the rounds ran out | `blocked --note "<why>"` or `failed --note "<what remains>"` |

## 1. Start from the approved spec

Check `pdd-kit tool progress show --format json` against the plan and the person's request before starting workers.
Record only missing steps, in order. On a refusal, stop the sequence. Read the error and resolve the missing
prerequisite before retrying. If an answered review is still active, follow [the planning handoff](../pdd-plan/SKILL.md#after-an-answer).
Don't use `blocked` during planning. It records a result only after proving starts.

If the plan or research is missing, use `create-plan-artifact` to document the unchanged contracts the
person approved. Link the actual source and tests in `plans/<key>.md` and explain the evidence and proof
strategy in `research/<key>.md`. Follow the [source link rules](../create-plan-artifact/SKILL.md#how-to-write-one),
including draft-only and no-commit requests. If the plan must stay in draft, report why and stop.

Record `plan.backend --backend <backend>` for each registered backend in the plan before `plan.ready`.
Check [readiness](../pdd-plan/SKILL.md#6-write-the-plan), including independent review and
`pdd-kit tool plan check plans/<key>.md`. If the person already asked to prove these exact contracts,
don't ask them again.

Read the plan's first-line status, `## Decisions` and linked Glossary.
Don't start proof work until the plan is `ready to prove` and the person has asked to prove it.
For each open question, check that they explicitly asked to prove under its recorded assumption.
If not, stop before proving. Don't guess a missing answer. Report any result that depends on the
assumption as conditional. Once authorized, follow the proof strategy in research and prove the linked formal files.

[Show the system](../pdd-voice/SKILL.md#show-the-system) as approved. Trace the public call through the
real implementation, including refusals and the boundary where each effect happens. Keep proposed
features out of the proof unless the approved contract includes them.

Never regenerate contracts from the plan's prose, weaken a clause, add a precondition, or change
approved behavior to make a proof go through. If the spec is wrong or can't be met, stop and report
what needs to change. Return to `pdd-plan` for authorized revisions.
`pdd-kit tool <backend> knowledge <source file>` names the backend's skills and commands; load the
skills and set the backend up with `pdd-setup` if it isn't ready.

## 2. Implement and prove

Work in the same modules the plan links. Reuse each [standalone specification](../pdd-plan/SKILL.md#standalone-specifications)
by name, not a second definition. If only a property of the spec is in scope, prove that property without
inventing a host application or claiming anything about an implementation.

For implementation work, implement only the missing bodies. Prove existing implementations
in place. Write the proofs and remove all planning stubs and their temporary markers. Keep the contracts
and SPOTs exactly as approved. Never copy the code into a separate folder such as `verified/`.

Run the backend's prove command on new and existing implementations against their approved contracts.
Follow its skill until the command exits 0 and the output shows it covered the actual bodies. Never count
an unfinished stub as proven. Check the model the plan links, normally beside its source. For models of existing code,
replay real implementation traces. A passing model check alone doesn't establish correspondence. Use `ast_grep` for
structural code search before text search (see its tool description).

- Prove each entrypoint the plan names as itself: the function the host's router, command table or
  view tree registers is the one the checker proved, its own body included. A wrapper around a proven
  core leaves the code around the call unchecked.
- Add no `assume`, `admit`, `sorry` or unchecked axiom, and trust nothing the plan's TCB doesn't
  list. Each assumption that stays carries its `// TRUSTED: <why>` comment directly above it; the
  backend's check reads the verifier's own list, so a missing or misplaced comment fails. Its trust
  tools (`report` and `trust`, as its skill says) show what is trusted.
- When the tool refuses a construct, read its source at the installed version
  (`pdd-kit tool <backend> source`) and probe the construct before you change the code. Change only
  that construct, and keep the entrypoint's body proven.
- Keep the project's own tests passing. Tests are evidence, never proof.

## 3. Let others try to break it

A prover grades its own work generously, and one model's blind spots are shared by everything it
writes. So the proof isn't done when the checker passes: hand the spec, the code and the proof to two
adversaries, separate agents on two model families other than yours, and have each try to break the
claim. A passing proof shows the code meets its spec, so they test for what it can't show:

- A spec that doesn't match the person's intent: a vacuous spec that promises nothing (an `ensures`
  every output meets, a precondition no input satisfies, a property no mutant breaks), requirements
  that contradict each other so anything follows, or a case the intent needs that the spec leaves out,
  such as an attack the unit exposes (overflow, exhaustion, injection).
- A trusted or external call whose stated spec doesn't match what the call really does, such as a
  clock that can go back or a library that can fail.
- A property outside the spec that is broken: performance and resource use, what the UI shows, or
  something that must eventually happen but never does.

They also look for an input where the code and the spec disagree, since a checker or a trusted
assumption can be wrong. Each runs the checker itself and reports what it finds as a failing test or
counterexample, with the command, exit code and output, or says it couldn't break the claim and what it
tried. One check is always theirs: is each entrypoint the host registers itself specified and
proven, with each call it makes outside verification a trusted piece
the plan states? Mutation-test the code with the backend's `mutate` tool too: a mutant that survives
is behavior nothing pins. Iterate with `mutate --sample <n>`, which stops at the first survivor, and run the full set
once before `spec-quality`, which reads only a full run. A unit whose only code is the exact text of its strings has no
site to mutate, since `mutate` changes no string's text but a spec's, and `spec-quality` refuses its code run. Then the
adversaries write code mutants by hand, each changing the text to other valid text, and each must be killed. Report the
refusal with those mutants.

[Choose review models](../pdd-kit-manual/SKILL.md#choose-review-models) from the current catalog, preferring
the latest in each family unless the person requests otherwise. Start each adversary as a sub-agent when
your agent has them. Give it the spec, the code and the proof, never your view of them. Without sub-agents,
run each attack in a separate session, of another agent when one is installed, or ask the person to start
one. When you can't start adversaries, the proof isn't done: report it as not attacked, never as a pass.

## 4. Repair and repeat

When either adversary breaks the claim, fix the underlying defect in the code or the proof, never by
weakening the spec. After `prove.repair`, rerun the checks and start a new round with both adversaries,
using the next number for `prove.attack --try <round>`. Don't carry a verdict over from before the repair.
When the defect is the spec itself, such as a vacuous spec or requirements that contradict each other,
stop: that is a plan change. Return to `pdd-plan` for revision and fresh approval before proving again.
Stop after ten rounds and report what remains.

Review passes when both adversaries fail to break it in the same round, each citing its own successful
checker command, exit code and output.

For registered backends, run `pdd-kit tool progress record <key> proved` from `prove.attack` only
after both reviews pass and current passing receipts cover every file the plan's formal specs link.
Each backend must cover at least one file. Combine runs, counting only the latest for each target set.
Use each Rust file's own crate and respect the scope of `--files`. Run TLC on every `<Name>.cfg` directly
in each model folder with its sibling `<Name>.tla`. On refusal, fix the missing evidence and retry before
reporting a pass or shipping.

## 5. Ship it

After a pass, unless the request is library-only or proof-only, wire the proof into the host's build and CI as
`pdd-ship` says: the artifact people run must be built from the verified code, which in place it already
is, and a change that breaks the proof must fail CI. Run the build and an integration test that calls
the verified code.

## Report

Keep proof results and counterexamples in the affected operation's research. Refresh the plan's evidence tags
without changing intent. If documentation changed, [validate both trees](../create-plan-artifact/references/layout.md#validate-and-report).

After the verdict, give the updated system diagram and its most important limit. Compare actual
coverage with the [proposed proof scope](../pdd-plan/references/architecture.md#minimize-what-must-be-trusted).
Name the remaining assumptions. Keep performance and accessibility observations separate from proof results.

Lead with the outcome: **pass** (each entrypoint proven as itself, attacked, and integrated if in scope, with each
command and exit code), **blocked** (a concrete blocker such as missing source or a contract the code
can't meet), or **fail** (rounds ran out, naming what remains). Then give coverage, limitations, the
trusted pieces, the assumptions and judgment calls, and how the build and CI now gate the proof. Only a
pass is a proof. Write it as [pdd-voice](../pdd-voice/SKILL.md) says, in [words a newcomer to the project follows](../pdd-voice/SKILL.md#words-from-inside-the-tools):
"each handler is proven directly in the real code", "the proofs assume SQLite stores what it's given".
