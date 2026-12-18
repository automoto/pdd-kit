---
name: pdd-kit-manual
description: >
  Start here for a new verified project, migration, standalone spec, system overview, architecture options or feature
  proposals, even without a target language. Use for "verify this", "prove it works", which tool fits,
  whether code or a UI can be verified, tests-only, plan-only or explain-only asks, and
  questions about what verification covers or its limits. A request that names its backend, model or step
  goes to that skill instead.
license: MIT
---

# Guide a verification request

Start from the behavior the user wants. You don't need an existing source file.
Always [show the system](../pdd-voice/SKILL.md#show-the-system) in the reply, including inline,
tests-only and explain-only work. Trace what the user sees, not the verification workflow. Use one
short text diagram for a small question. Don't create files just to illustrate an answer.

For a new project or a migration from scratch, **default to Lean** if the user hasn't specified a target
language and the destination doesn't already establish one. Use the language the user requests or the
existing target project's language instead when given. A port's source language isn't its target.
Don't rewrite an existing project just because the user didn't name its language.

For native Lean, use [Lean and Lake directly](../lean4/SKILL.md#native-lean-projects).
LemmaScript is for TypeScript, not for implementing a project in Lean.

## What "verify" means

"Help verify this codebase", "verify this code" and "prove this works" mean: formally verify the
implementation against what it is meant to do. The user doesn't have to say "formal", name a tool, or
supply contracts, so don't ask whether they meant formal verification. Tests, lint, a code review, a
written spec, or a model nothing ties to the code are not a substitute.

Verify everything in scope that a backend can check, frontend as well as backend; `pdd-plan` says how
each unit's backend is chosen. Each entrypoint is specified and proven as itself, async handlers and UI
components included. Leave code out only as a stated exclusion with its reason, never because it is
frontend or hard to fit.

Explicit limits win: "tests only", "plan only" and "explain only" mean that work and nothing more, and
"quickly", "inline" or "no workflow" means working inline.

For a new project or migration, first present an [architecture proposal](../pdd-plan/references/architecture.md)
with an end-to-end diagram, tradeoffs and features drawn from comparable projects. Do this before setup
or scaffolding. For design advice on an existing system, compare patterns that fit its language and
framework. For an architecture-only request, give the proposal in chat and stop. A proposal isn't
permission to add features, write code or start a proof.

## Choose the path

Match the path to the request's size and risk: multi-step work with uncertain intent pays for a plan,
and small, low-risk work is faster inline.

| The request | Path |
| --- | --- |
| A new project, a migration or a missing module or function; several units or files; async, stateful or concurrent behavior; a list of requirements; intent to mine from history; a plan someone will approve before the code is proven | `pdd-plan`, then `pdd-prove` once the plan is ready and the person asks to prove it |
| Approved contracts exist and haven't changed | `pdd-prove`. [Document any missing plan and research](../pdd-prove/SKILL.md#1-start-from-the-approved-spec) from the existing contracts without changing them. |
| Small and low-risk: one pure function's contract or property, a counterexample hunt, a SPOT or two, or what a contract or proof says; or which backend takes some code and whether it can be verified at all | Inline, with the backend's own skill and `create-plan-artifact`. For which backend, `pdd-kit tool backend <file>…` asks each backend's own tool; then say whether the proof is in place or through a model, and what that leaves to tests |
| A whole application, a service, or many entry points | One plan and research pair per entrypoint, even for shared state. Use `pdd-plan` one at a time, the riskiest first. Say the order and what each plan covers before you start |
| Build, ship, CI gating, run or deploy | `pdd-ship` |

- **When unsure, plan.** Keep inline work for clearly small requests.
- **Escalate instead of stretching.** If inline work grows (another unit, state, unsettled intent), stop,
  say so, and plan with what you found.
- **An inline check is not a reviewed proof.** Say exactly which property the checker established,
  citing the command and its output. If no check passed, call the contract a draft.

## Set up first

If the host project doesn't exist, start with `pdd-plan`'s target layout. Before writing formal
source, proving or shipping, make the host project build and its tests run with
its own documented commands, and set up each unit's backend with `pdd-setup`, inline and without asking:
a request that needs formal verification already authorizes the setup it needs. Setup is done only when
the backend's real check exits 0 on real code. For an explicit "plan only" request, write just the
plan and supporting research with `create-plan-artifact`. Don't set up tools, scaffold or edit source, or prove code. Explaining existing guarantees
also needs no setup.

## Show the person where the run is

The person follows a run through one status line, which their agent shows from `pdd-kit tool progress`.
Record each step when you reach it. Each workflow skill names its own steps. The operation key is the
case-sensitive path below `plans/` without `.md`. For `plans/payments/issue_refund.md`, use `payments/issue_refund`.

- `pdd-kit tool progress record <key> <step>` records a plan's step and prints the new status line. Show
  that line to the person when the step changes, since some agents have no status line of their own.
- Recording progress needs no commit. If uncommitted source lines block plan readiness, follow the
  [rules for pinning links](../create-plan-artifact/SKILL.md#how-to-write-one) without a separate prompt.
- Keep the bar current. Record real transitions as they happen, including after answers and handoffs.
  On resume, after a project rename or if the bar looks stale, run `pdd-kit tool progress show --format json`
  in the current project. Compare the active key, step and `waitingOn` with the work and the latest answer.
  Use the current plan path if a module moved. Never invent a step, copy approvals or edit the record by hand.
  If the record is current but the bar isn't, tell the person to reload the session in the current project
  folder. Don't repeat unchanged status messages.
- A refused step names the evidence it needs, such as a plan check that fails. Fix that and record the
  step again; never record a different step to get past a refusal.
- A request that needs several plans: `pdd-kit tool progress plans <key>…`, in the order you'll plan them.
- Inline work: `pdd-kit tool progress record --quick quick.checking --note "<what you're checking>"`, then
  `--quick quick.done` when you report.
- `pdd-kit tool progress show --format checklist` prints the whole checklist when the person asks. With
  `--links`, it also lists the plan's answered questions and numbers each step and answer; when the person
  asks where something was decided, `pdd-kit tool progress open <number>` prints that part of the chat.

## Scope and approvals

- Don't silently reduce a codebase-wide request to one convenient function. Explain staged coverage or
  exclusions, and never promise whole-codebase proof before checking it is feasible.
- Ask only what changes what the code must do and no source settles, as `pdd-plan` describes. Decide
  everything else yourself as an assumed decision the user can override; never ask which backend or tool
  checks the code.
- Neither a general request to verify nor confirmation of intent authorizes proving a new plan.
  For each open question, the person must explicitly ask to prove the plan under its recorded assumption.
  Don't answer approval prompts for the user. Report pending approval or a blocked proof.
- Verification doesn't authorize unrelated behavior changes, weaker guarantees, new trust assumptions,
  launches or deployments.

## Choose review models

For independent plan and proof reviews, check your agent's current model catalog. Choose two different
families other than the author's. Prefer the latest available model in each family unless the person requests
otherwise. Use only models that can run the checks and meet the person's constraints.

Use release dates or compare version numbers numerically within the same model line. Don't rely on catalog
order or a remembered name. If you can't tell which is newest, say so rather than guessing. If a requested
model is unavailable, report that instead of silently replacing it.
Check which models actually ran, including after a fallback. Two versions of the same family don't count
as independent families. If you can't meet the independence rule, report the missing review.

## Where specs, proofs and plans live

Specs and proofs go in place, in the user's own crate or package, so the project keeps its shape and the code
people run is the code that was proven:

- A function's contract, invariants and proof hints live on the function in the user's own file.
- Each crate or package has one spec module, inside it, for the specs of outside types and the lemmas several
  files share.
- Every assumption carries a `// TRUSTED: <why>` comment directly above it.
- For in-place backends, a SPOT (`pdd_spot`) is a test the verifier proves from the contract and the
  project's test runner runs. Keep its deliberately false twin (`pdd_refute`) outside the normal test
  run. The verifier must reject the wrong answer for the same call.

Treat a [standalone spec](../pdd-plan/SKILL.md#standalone-specifications) like regular production code.
Use the owning source module and a domain name, even when there's no implementation yet. A spec-only
request doesn't authorize implementing the application. A plan-only request changes documentation only.

Don't add a parallel crate, package or folder for verification. Keep each TLA+ model in `<Module>.model/`
beside the code that owns the behavior. Nothing new goes under `verified/`. Existing projects keep verifying.
Never copy code into a folder of its own and have the host import a proven core from there.

Use [the modular layout](../create-plan-artifact/references/layout.md) for readable plans and supporting
research. Start at `plans/__plan__.md` and `research/__research__.md`. Mirror the target modules, with an
index at each level. `plans/<key>.md` holds one entrypoint's promises, inline diagrams, status and decisions.
`research/<key>.md` explains the evidence, assumptions and proof strategy. Cross-link each pair and share
reasoning at the nearest common owner. Never put credentials or tokens in these files.

## Explain results and limits

Show the path with the actual outcomes. Report what was proven, what was tested, what the proofs assume
without checking, and what is not proven yet, in the plain, answer-first style of [pdd-voice](../pdd-voice/SKILL.md) and in
[words a newcomer to the project follows](../pdd-voice/SKILL.md#words-from-inside-the-tools).

- **The bar for a proof.** Both independent adversaries must fail to break the claim in the same round,
  each citing its own successful checker command, exit code and output. For registered backends,
  `pdd-prove` then records `proved` with current passing receipts. Tests, skipped verification and
  cached reports never count as proof.
- **Models and ports.** A proof about a model or a port says nothing about the original code by itself;
  differential tests and trace replay tie them together as evidence, not proof.
- **Trust.** Bindings, I/O and outside libraries are trusted unless separately verified. Each trusted
  piece has a contract and is stated as an assumed decision the user can override.
- **Budgets.** Planning stops after five review rounds and proving after ten; report what remains rather
  than silently going on.
- **Launch and deploy** only when explicitly asked, with the project's own infrastructure and approvals.

## Planning and proving stay apart

`pdd-plan` writes the plan, specs, SPOTs and models. It adds missing signatures in the target modules
without implementing them or replacing existing bodies. Once authorized, `pdd-prove` completes and
proves the code in those same modules. A spec that is wrong or can't be met goes back to `pdd-plan`.

[references/examples.md](references/examples.md) maps typical prompts to the next action.
