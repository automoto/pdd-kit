---
name: pdd-plan
description: >
  Plan verified software before implementation. Show the system, compare architectures and propose features
  for new projects and migrations, even without a target language. Derive functional and security invariants,
  write contracts and SPOTs on the code or a model beside it, check them, get independent reviews and write
  the operation plans and research. Use also for standalone specifications and contracts on existing code.
license: MIT
---

# Plan formally verified code

A proof is only as good as the spec it proves. Planning makes sure the spec says what the code's owners
mean, and says it tightly enough that a wrong implementation can't pass, before anyone spends effort on
a proof. Planning writes the plan, the target project's skeleton where needed, the specs, SPOTs and
models. Leave implementation and proofs to `pdd-prove`. Never claim the code is correct during planning.

**Choose the target before mapping modules.** For a new project or migration from scratch, default to
Lean when no target language is specified. Honor an explicit target language or framework and follow
an existing target project's language. A migration's source language describes the old implementation,
not the destination. Don't ask the user to choose a language. Record a default as an assumption.

Before setup or scaffolding, [show the system](../pdd-voice/SKILL.md#show-the-system) in the conversation.
For a new project or migration, use the [architecture proposal](references/architecture.md) first. For
existing code, trace the actual path before suggesting a change. If the person only wants options,
stop at the proposal. For an explicit "plan only" request, use `create-plan-artifact` to write just the
documentation. Don't set up tools or edit source.

Start with the [module map](../create-plan-artifact/references/layout.md). Identify each operation's key:
its path under `plans/` without `.md`, preserving casing. For example, `plans/payments/issue_refund.md`
uses `payments/issue_refund`. Record each step per operation as you reach it, with
`pdd-kit tool progress record <key> <step>` (`pdd-kit-manual`, Show the person where the run is):

| When | Step |
| --- | --- |
| Step 1 starts | `plan.intent` |
| Step 2 chooses a unit's backend | `plan.backend --backend <backend>`, once for each backend |
| Step 3 starts writing | `plan.spec` |
| Step 4 runs the checks | `plan.check` |
| Each round of step 5 | `plan.review --try <round>` |
| Step 6 writes the plan | `plan.write` |
| The engineer is answering the review of the written plan | `plan.intent-review` |
| You set the status to `ready to prove` | `plan.ready` |
| The person explicitly asks to prove this plan and it is ready | `approved` |

Keep `plan.intent` while clarifying initial requirements. Record `plan.intent-review` only while waiting for
the engineer to review a written plan, not for every question. [After an answer](#after-an-answer), record
what you're doing next. Progress shows the last recorded step, not what the chat says. On a rename,
[check the live status](../pdd-kit-manual/SKILL.md#show-the-person-where-the-run-is) from the current
project folder. If the plan moved, update both trees and their links before using the new key.

## 1. Settle what the code must do

Most intent is already written down. Read the code, its tests, docs, issues, commit history and earlier
sessions before asking anyone. Use `ast_grep` for structural code search before text search (see its
tool description).

Walk through a real user task and a failure with concrete values. For each proposed feature, show the
user benefit, the design cost and the behavior it would require. Use [comparable projects](../pl-research/SKILL.md#compare-user-experiences)
for ideas, not requirements. Keep optional features in research until the person accepts them.

- Ask only what none of those settles and what changes what the code must do. In the question itself,
  [walk through each useful variant](../pdd-voice/SKILL.md#questions-to-the-person) with one shared
  example and a diagram. Describe the consequences in plain words. State the recommended behavior
  and why the plan assumes it until answered. Don't send the person away to read a document.
  Use the agent's question prompt when available, otherwise chat. The answer determines the general
  rule, not just the example. Record each
  question, its options and the answer, or the assumption while nobody answers, under `## Decisions`
  in `plans/<key>.md`. Start new plans with `Status: draft`. Mark only actual answers with `**Answer:**`.
  Right after each answer, run `pdd-kit tool progress ref` and put
  the link it prints at the end of that answer, so the person can reopen the chat where they answered.
- Decide everything else yourself, including which backend checks each unit and what is trusted. When
  a comparable project helps, cite the practice you checked. If evidence is missing, say so. In either
  case, record the call in the plan as an assumed decision the reader can override.
  A precedent explains a call; it never takes an entrypoint out of the proof (step 3).
  Never ask which formal language, backend or tool to use.
- With nobody to ask (a batch run, or a session nobody watches), record the assumption and continue planning.

## 2. Choose the target layout and each unit's backend

[Compare patterns in the target stack](references/architecture.md#choose-a-pattern-that-fits-the-stack)
where a choice affects the user. Show who owns state, where a change takes effect and how failures reach
callers. Compare viable designs on performance, accessibility, ease of development, proof effort and
[what remains trusted](references/architecture.md#minimize-what-must-be-trusted). Show options for
proving most of the shipped code and reducing assumptions. Treat unmeasured speed and coverage as goals.

Decide which module owns each responsibility and where callers will find it. For a new project, follow
common practice for the language, framework and kind of application. Use the framework's starter or
widely used projects as guides. For a migration, follow the target project's conventions wherever they
exist. Create only the missing manifest, source modules and declarations the project needs to build.
Mirror the target's logical modules in `plans/` and `research/`, not the upstream layout. Give each
operation the same path under both roots. Use links to show how the modules work together, not a
second set of folders organized by user journey. For migrations, maintain
[a separate coverage map](../create-plan-artifact/references/layout.md#map-the-operations-before-writing).

For native Lean, follow [Native Lean projects](../lean4/SKILL.md#native-lean-projects) for setup,
contracts, checks and evidence instead of backend commands and backend-specific progress steps.
Use the [Lake package layout](../lean4/SKILL.md#package-layout), not an upstream workspace layout.
Use Lean for both the implementation and its proofs. Keep the same intent, review and approval steps.
A protocol between actors can still need a separate TLA+ model.

For other languages, prove a unit in place when its backend accepts the code, because that proof is
about the code that ships. Otherwise model it in TLA+ if it is a state machine or a protocol between several
actors (services, processes, clients, tabs), whose guarantees are about how separate programs interleave;
other code is a trusted boundary with tests. A frontend
screen is a state machine whose entrypoint is the component its router or parent renders; plan that
component in place, its state handling included, when its backend takes that code.

For registered backends, run `pdd-kit tool backend <file>…` on the target paths (add `--subject protocol` or `--subject state-machine`
when the unit is one). It can suggest a backend for a planned path. Each in-place backend's pinned tool
checks only existing files.
`pdd-kit tool <backend> knowledge <source file>` prints the backend's skills, install, ready check, check and
prove commands and layout. Load the skills it names and set the backend up with `pdd-setup` if it isn't ready.

Tools gain features faster than their guides and your memory. Before you decide a tool can't take a
construct the code uses (async code, a framework's types, a macro), read its source at the installed
version (`pdd-kit tool <backend> source` checks it out and prints where its tests and refusals live), then
probe the construct with the installed tool in a copy of the project that has the code's dependencies. An
error about an import or a crate it can't find is about the probe's setup, not the construct. Cite the
test, the source line or the probe's error in the operation's research. Link to it from the plan.
Build the pair as you work. Keep observations and proposed properties distinct from agreed behavior.

### Standalone specifications

Treat a standalone spec as production source, even before it has a caller. Find the module that owns
the rule or create the domain module where a maintainer would look for it. Follow local naming,
visibility, imports and test conventions. Name the behavior, not the verification task. For example,
put `canRefund` in `Refunds/Limit.lean`, not `Spec1.lean` in a separate verification tree.

Write a checkable definition of the inputs, decisions and effects. Check that the project's normal
verification target includes it. Keep required backend file names and give the declarations inside
them domain names. Reuse the definition when the implementation arrives. Don't invent a runtime
wrapper, expose a private rule or ship proof-only code just to make it reachable. For documentation
only, describe its intended source path and symbol without creating them.

## 3. Write the spec, its SPOTs, and any model

Follow the [path from feature to invariant](references/architecture.md#from-feature-to-invariant).
For each in-scope operation, derive functional correctness from the outcome and security from who can
see or change what. State the exact result, effects and unchanged state, including on refusal. Map each
rule to its owning entrypoint, contract or model, concrete scenarios and proof strategy. Flag gaps rather
than treating an unchecked component as proven.

The proof must be about the code people run, and the project should keep its own shape. So formal text
goes into the user's code and its existing test layout, never into a parallel copy:

- **Native Lean.** In the target Lake package, state each operation's type and its correctness theorem
  in the owning `.lean` module. Check concrete cases against the spec. Leave missing bodies and proofs
  explicitly unfinished until approval.
- **In place (Rust, TypeScript, C, C#).** Write each new function's signature and contract in its target
  module. Leave new implementation and proof bodies empty. If the syntax requires a body, use an explicit
  planning stub as the backend's skill describes. Annotate existing functions without replacing their bodies.
  Contracts, invariants and proof hints sit on the function in its own file. Specs of outside types and lemmas
  several files share go in the crate's or package's one spec module, which only the verifier compiles.
  Every trusted piece carries a `// TRUSTED: <why>` comment directly above it, where it is written.
  SPOTs are the project's own tests, marked `pdd_spot`, which the verifier proves and the test runner runs.
  Check each refuted twin (`pdd_refute`) outside the normal test run. The verifier must reject its wrong answer
  for the same call. Don't create a separate crate, package or folder for verification.
- **Models.** Put each TLA+ model beside the code that owns the behavior. For example, keep
  `Lease.model/` next to `src/queue/lease.ts` in `src/queue/`. Keep the spec, SPOTs, configurations
  and replay harness together [in that folder](../tla/SKILL.md#the-units-folder). For shared behavior,
  use the nearest common source owner. Give a standalone protocol its own logical module.
  If no model is needed, don't create a model folder.
- **Never `verified/`.** Nothing new goes there. A project that already has one keeps verifying; put new
  work in place, and move the old work only when asked, as the backend's skill shows.

For a new Lean library, put `Refunds.lean` beside `Refunds/` at the package root. Import `Refunds.Limit`
from `Refunds.lean` and put the declaration and theorem in `Refunds/Limit.lean`.

For a Rust target, create `Cargo.toml` and declare the `refunds` module in `src/lib.rs` if missing.
Put `issue_refund` and its contract in `src/refunds.rs`. In a migration where the target already has a
refunds module, add `issue_refund` there and keep `validate_refund`'s body when adding its contract.

The backend's skill and `knowledge` give the exact markers and file names. Writing a contract onto a
function changes what is proven, never what the code does. Published work on similar code (`pl-research`)
often has the invariant or spec shape you need.

- **Spec.** State the behavior from step 1. A precondition only rules out inputs callers really can't
  send; the postcondition pins the result so a wrong answer fails it. The comment above each promising
  clause is the sentence of the invariant it states, word for word, the title the plan gives that invariant's
  fold, as `create-plan-artifact` and the backend's skill say.
- **SPOTs.** Small concrete behaviors the spec must imply. They catch a spec that says the wrong thing,
  so have them written from the intent by someone who hasn't read the spec draft, such as another model.
- **Model.** For existing code, have someone who hasn't seen the property translate the implementation.
  Validate correspondence with real implementation traces. For a standalone protocol, model the proposed
  transitions separately from the properties. Report a design check, not evidence about an implementation.
  Record the abstraction, assumptions and limits in research under the behavior's owner, not the tool.
- **Each entrypoint as itself.** Each entrypoint in scope (a route handler, a command, a screen's
  component) is specified and proven as itself. Its contract states everything it does for its caller,
  and the proof covers its own body, async code included. A proven core it calls doesn't cover the code
  around the call, where a missed check, the wrong row or a wrong error mapping hides. A recorded choice
  of backend, by the engineer or an earlier plan, settles the tool and leaves this rule as it is. A
  method written there that would leave the entrypoint a wrapper (a thin shell over a proven core) is not
  behavior the engineer chose: plan the entrypoint itself, and say in the plan where it departs. When the
  tool refuses one construct in the entrypoint, link the research on its error and plan a change to that construct alone.
- **Trusted pieces.** What the entrypoint calls outside verification (the database, the network, the
  framework, the browser, bindings, outside libraries) gets a contract the entrypoint's proof relies on,
  even one that says only "it returns" when the proof needs nothing more, so a reader sees it was
  considered. The plan's Trusted Computing Base (TCB) lists each one as an assumed decision. Its
  `// TRUSTED:` comment in the code says why. A trusted piece is something the entrypoint calls, never the
  entrypoint itself.

## 4. Check the spec

For a registered backend, rerun `pdd-kit tool backend <file>…` on each new or changed skeleton. Report tool errors and reject
incorrect translations. A choice based on a planned path alone doesn't establish support. Checking the
spec and SPOTs does not prove a function body. Report each planning stub as unfinished.

Run the backend's check: the spec must type-check, each correct example must follow from it and each
false twin must be rejected for the intended reason. Then mutation-test the spec with the backend's
`mutate` and `spec-quality` tools as its skill says: a mutant that survives is a clause nothing pins.
Iterate with `mutate --sample <n>`, which stops at the first survivor, and run the full set once before
`spec-quality`, which reads only a full run.

## 5. Get independent review

An author misses their own misreadings, and one model's blind spots are shared by everything it writes.
So hand the intent, the code and the spec to two reviewers, separate agents on two model families other
than yours, and have each judge whether the spec says what the code must do, strongly enough, and
whether the plan specifies each entrypoint itself and covers its own body, with every call outside
verification a trusted piece with a contract. Each runs the checker itself and either approves or reports
findings with evidence (command, exit code, output).

Give each reviewer the diagram. Have them trace a success and a refusal across it, checking every
state change and trust boundary against the contracts. Report any missing property, unsupported claim
or optional feature that slipped into scope.

[Choose review models](../pdd-kit-manual/SKILL.md#choose-review-models) from the current catalog, preferring
the latest in each family unless the person requests otherwise. Start each reviewer as a sub-agent when
your agent has them. Give it the relevant plan and research pages, the formal files and the code, never your conclusions.
Without sub-agents, run each review in a separate session, of another agent when one is installed, or ask
the person to start one. When you can't get two independent reviewers, say so: the plan is then not reviewed.
Fix the findings and review again. Independent review passes when both approve in the same round.
That doesn't answer an intent question or authorize proof. Stop after five rounds and report what is
still open. Your own re-reading is not a review.

## 6. Write the plan

Use `create-plan-artifact` to finish one pair per caller-visible entrypoint. Keep the contracts and
module boundaries available in the plan for anyone who wants the details:

- `plans/<key>.md`: link each contract to the actual source files and symbols in the target project.
  State functional and security guarantees, with captioned inline diagrams and Gherkin. Keep the status,
  choices, assumptions, review answers and chat links on this page.
- `research/<key>.md`: connect evidence to each guarantee. Link directly to its `## Proof strategy` from
  the plan. Put shared reasoning at the nearest common owner, not in another copy on each page.
- `__plan__.md` and `__research__.md`: maintain paired indexes from both roots to every leaf.
  [Validate navigation and coverage programmatically](../create-plan-artifact/references/layout.md#validate-and-report).

In every [intent review question](../create-plan-artifact/SKILL.md#review-the-plan-with-the-engineer),
walk through the chosen outcome and the important exception. Include a small diagram and only the
actual plan path `plans/<key>.md`, even when asking again after a revision. For a group, point to the
shared plan index. Keep research links in the plan, not the question.

Never store credentials or tokens in plan files or research. Set the status to `ready to prove` only after
`pdd-kit tool plan check` passes, both reviewers approved in the same round, and every invariant holds its
formal spec or model and tests. Readiness is not permission to prove.

For an open question, proceed to proof only if the person explicitly asks to prove this plan under the
recorded assumption. Keep the question open and record that permission separately in `## Decisions`.
Silence isn't approval. Report any result that depends on the assumption as conditional.

### After an answer

Save the answer and its link as in step 1. `pdd-kit tool progress ref` makes the link but doesn't change
the recorded step. Before starting or delegating more work, run `pdd-kit tool progress show --format json`.
Compare the operation's step and `waitingOn` with its `## Decisions` and the last answer, including when resuming.
Don't repeat an answered question or rewind a plan that's already proving.

- **Change the intent:** keep the plan in draft. Record `plan.spec` when changing contracts, then check
  them and repeat review. Ask for intent review again after rewriting the plan.
- **Explain or review the spec:** record `plan.write` when revising the explanation or preparing a walkthrough.
  Show it to the engineer, then record `plan.intent-review` only when asking for confirmation again.
- **Matches my intent:** record the work that remains immediately. Use `plan.write` while pinning source links
  or updating the draft, `plan.check` for checks and `plan.review --try <round>` for another review.
  If a link needs a local commit, [pin the reviewed source](../create-plan-artifact/SKILL.md#how-to-write-one)
  now without a separate prompt. Honor requests for a draft, documentation only or no commits.
  Run `pdd-kit tool plan check plans/<key>.md` on the final plan.
  Once the readiness conditions above hold, start the operation plan with `Status: ready to prove` and run
  `pdd-kit tool progress record <key> plan.ready`. Record `approved` only when the person explicitly asks
  to prove this plan. Confirming intent alone isn't that request.

Check each command's exit status. A refusal leaves the previous step on screen. Report the missing evidence,
fix it and retry that step before attempting the next one. Before handing off or reporting completion, check
`waitingOn` and the recorded step again. If they still point to an answered review, reconcile them now.
Writing and intent review share a percentage. Check the label, not just the number.

## Report

Lead with the proposed behavior and a compact end-to-end diagram. Distinguish agreed guarantees,
assumptions and optional features. Link to the tradeoffs and evidence rather than repeating them.
Include the [navigation and coverage counts](../create-plan-artifact/references/layout.md#validate-and-report).
Say what was planned, the spec files, the check command and its result, both reviewers' verdicts, each
open question with its assumption, and the assumed decisions, and end with that factual summary. Never
say the code is verified during planning. Distinguish review, confirmed intent and permission to prove.
Write the report, each reply and each question as [pdd-voice](../pdd-voice/SKILL.md) says, in
[words a newcomer to the project follows](../pdd-voice/SKILL.md#words-from-inside-the-tools).
