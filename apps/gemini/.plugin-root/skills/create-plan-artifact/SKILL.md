---
name: create-plan-artifact
description: >
  Write, revise, migrate or validate modular specification plans and supporting research. Use for system
  diagrams, guided intent reviews, reorganizing docs or explaining a contract, a proof's guarantees, a term
  like TCB or why something is trusted, in any backend.
license: MIT
---

# Write a plan an engineer can approve

A formal spec says exactly what code must do, in a language few engineers read. The plan translates it back
for a reader who knows the language and the platform, but not the domain, this codebase or formal methods,
and asks one question: "Is this what my code must do?" Every word of it, and all you write or say about it, follows
[pdd-voice](../pdd-voice/SKILL.md#words-from-inside-the-tools).

## Rules that protect the reader

1. **Read what the plan translates first.** Read the code in scope, the formal files (spec, tests, assumptions,
   model) and the check results before writing, and list every test in the unit's tests files. Take each promise
   from a formal line; comments and summaries only point to it. Copy formal text exactly.
2. **Claim exactly what the evidence shows.** Say each claim's status where it is made: "the spec states" (no
   check ran), "Verus checked" or the backend's own checker (a named check ran and passed), "the proof is not
   written yet" (a stub, `sorry` or `assume`), "tested on N cases with seed S", "shown by an example" (one SPOT
   or test covers that input only), "the proof assumes" (a trusted piece). A test with no recorded run is
   "planned"; "tested" needs a run. A heading or column that says "Proven" holds only what a checker proved for
   every input.
3. **Plain words keep the whole promise.** Titles, Gherkin and Glossary entries keep every bound, input
   domain, ordering, failure case, unchanged-state promise and trusted assumption. If some implementation
   could meet the formal line and still break your sentence, the sentence says too much: cut it to what the
   line says. Likewise a SPOT's Then says only what that SPOT asserts.
4. **Every name has its meaning in the Glossary.** Each spec function, predicate or type a shown contract
   uses has a Glossary entry.
5. **Every outcome has a source.** A status, returned value, error or stored change links the spec clause,
   test or code line that establishes it. Where no source settles it, write "Still open: <question>. Until
   someone answers, the plan assumes <answer>."
6. **Show the formal reading as it is.** Read the formal text against the code and the intent for gaps a
   reviewer would miss: a spec item that binds nothing (a definition no theorem uses, an invariant true by
   construction, a predicate that only restates the model); a model step the code splits (a check, then a write)
   or a state the code can reach that the model can't (a crash between two writes); an idealization a promise
   rests on; a hypothesis no real input meets. Show each gap as an open question, a trusted piece or an
   invariant only tests check. Keep the intent and
   the spec as written, and show where they differ. The promises are the engineer's: a property you find missing
   is a question to them.
7. **The plan is about the code.** Internal ids (question, card, run, task or invariant ids such as `t14`,
   UUIDs, commit hashes as citations, review rounds), ✅ 💡 👀 ⚠️ 🔒 lines, and the agents, stages, reviewers
   or tools that produced it belong in the hand-off. A decision reads as the behavior it chose.
8. **Tests kept back stay out.** A test or a mutant a reviewer keeps back to check the proof later stays unseen
   until approved; the hand-off says how many.
9. **Write from the target modules.** For new functions, use the signatures and contracts `pdd-plan` put there.
   If approved contracts lack a plan or research page, write the missing pages without changing the source.
   For a plan-only request, change only the documentation. Mark proposed signatures `// proposed` and missing
   parts "Not written yet". Leave implementation and proofs to [pdd-prove](../pdd-prove/SKILL.md#1-start-from-the-approved-spec).

## The shape

Read [Plans and research by module](references/layout.md) before choosing paths. Start at `plans/__plan__.md`
and `research/__research__.md`. Mirror the target project's modules, with indexes at every level. Write one pair
per caller-visible entrypoint: `plans/<key>.md` for the promises, `research/<key>.md` for the evidence and
proof strategy. Both pages link to each other, their own index and the shared material they use.

[Show the system](../pdd-voice/SKILL.md#show-the-system) before the details. For a new project or port,
include the [architecture proposal](../pdd-plan/references/architecture.md) even for a plan-only request.
Keep options and their sources in research. Put the intended behavior in the plan.

An operation plan has this shape from its first draft. Call SPOTs tests. These examples follow from the spec alone.

- `Status: draft` first. Only [the readiness checks](../pdd-plan/SKILL.md#6-write-the-plan) allow `Status: ready to prove`.
- `# <Thing> Specification`, then an `Author(s) | Tags` table (the engineer whose intent it is; three to five tags).
- `# Summary`: two bullets: what it does, and the entrypoint, its heading's text, a colon and its Description.
  Follow with navigation, including a direct link to `#proof-strategy` in research. Add a small system diagram
  and caption showing where this operation fits. State scope, preconditions, postconditions, observable effects
  and security boundaries. Put answers and open questions under `## Decisions`.
- `# Entrypoints`: one heading, `## 1. …`, as the caller sees it, linked to the implementing source,
  then `- **Description:** <one sentence on what it does for its caller>`. Under `### Formal Spec`, the fold
  "Formal spec" shows the full signature and whole contract. Each promise comment repeats its invariant's sentence.
  `### Formal Model` holds "Formal model" for a TLA+ model. Under `### Invariants`, give each invariant one
  fold titled with its sentence (200 characters at most):
  its inline diagram and caption, then `**Formal spec**` and `**Formal model**` as they apply,
  then `**Tests**`. Each fold is a closed `<details>`, its title in `<summary>`. An open question about an
  invariant is one `Still open:` line in its fold.
- **Tests**: cover each functional and security invariant with concrete examples. Include adversarial scenarios for
  security guarantees. Across the unit's pages every test, SPOT and refuted claim has a Gherkin scenario under
  the invariant it checks, in its own `<details><summary>Scenario: <name></summary>`, tagged with its evidence and name: `@test @proved @spot_x` against a formal
  spec, `@test @checked @spot_x` against a model, `@test @refuted @refuted_x` for a test that states a wrong
  result, which the proof must show can't happen, `@planned` until its check runs. A formal group
  with no `@test` scenario quotes what the proofs assume.
- **Formal groups**: `**Formal spec**` repeats the entrypoint's full signature and whole contract.
  Follow with the helper contracts, spec functions and lemmas it uses. Keep only this invariant's promise comment.
  For a rule checked only by running the code, [quote the callee's contract alone](references/sections.md#the-formal-spec)
  if only that contract states the rule. `**Formal model**` holds the TLA+ model.
  Link each block to its source lines. Leave implementation and proof bodies in the source.
- **Figures**: each diagram or image has a `**Caption:**` line right under it, in plain words, naming its colors.
- `# Glossary`: relative links to shared glossaries, one per line, or one local fold,
  `<details><summary>Glossary</summary>`: "Shared vocabulary for humans and agents.", `##` clusters of `**Term**:` entries, then
  `## Relationships`, `## Flagged ambiguities` and `## Trusted Computing Base`, each assumption linking its contract.

A part not written yet holds one line, "Not written yet", and a plan ready to prove has every part
written. `pdd-kit tool plan check plans/<key>.md` checks the plan's shape and scenarios against the unit's tests.
A plan that fails this check isn't ready to prove. Check the documentation trees separately.

## How to write one

1. Read rule 1's sources and what the engineer asked and decided. Inventory the operations and map their owners.
2. For concurrent or shared state, read [references/concurrency.md](references/concurrency.md) first.
3. Write the [research and module indexes](references/layout.md#write-the-pair). Separate observations from hypotheses and intent.
4. Fill [the template](references/template.md) for each operation. Follow [sections](references/sections.md),
   [writing](references/writing.md) and [pdd-voice](../pdd-voice/SKILL.md).
5. Write `plans/<key>.md` with each link to code at a commit on
   the repository's host (GitHub, Azure DevOps `version=GC<sha>`, GitLab, Bitbucket). Reuse an existing commit
   only if it contains the exact lines. Otherwise link the local files and name the symbols in the draft.
6. Run `pdd-kit tool plan check plans/<key>.md` before asking for intent review. If uncommitted lines
   block readiness, keep the plan in draft until you can pin its links to a matching commit.
   - If the person asked for a draft, documentation only or no commits, keep local links and name the affected files.
   - Otherwise, commit only this plan's reviewed source changes locally without asking. Leave unrelated changes
     untouched, even if staged. Never invent a commit. Never push without permission.
   - If project rules prevent the commit, you can't isolate the changes or the commit fails, keep local links and say why.
   - Once committed, pin the links to the exact lines and rerun the check.
7. Read the pair as a newcomer, check the list below, then [validate both trees and report the counts](references/layout.md#validate-and-report).
   Hand back the paths with promises, open items, assumptions and exclusions.

## Revising a plan

Update the pair together. For an older layout, [map the existing material before moving it](references/layout.md#migrate-without-losing-intent).
Preserve each member's contributions with the relevant operation. A paragraph a member wrote keeps its words and gets a
`**Note:**` label. When an answer settles an open question, its invariant's title states the chosen
behavior and the "Still open" line leaves the plan. A plan in an older shape (`##` sections, `#### Invariant:`
headings, "See tests" cards, test counts, five Summary bullets, no Descriptions or diagrams, descriptive paragraphs,
numbered sections) is rewritten into the current shape in the same edit: each invariant's heading
becomes its fold's title and its cards the fold's groups, each fact a description held moves into a title, a Gherkin line, a
comment the formal source carries or the Glossary, and every promise, bound, case, assumption and user addition
stays. Report changes in chat. When a check or a reviewer changes a promise, the formal source changes first, then the plan, and the
engineer sees it before it is final.

## Review the plan with the engineer

For unresolved intent, [illustrate each useful variant](../pdd-voice/SKILL.md#questions-to-the-person)
with the same example. After writing or materially revising the plan, confirm the selected behavior.
Don't reopen settled choices. If you're documenting unchanged, approved contracts, cite the approval
instead of asking the person to confirm the same behavior again. On re-review lead with what changed.

Ask one short question about the behavior. Keep commits, progress and proof approval out of it.
Give a short walkthrough **in the question itself** before the choices. Use a title under 60 characters
and one small diagram contrasting the normal result with the important exception. State the consequence
and any assumption that changes the answer. The person shouldn't need to open a file. For example:

> Is this how refunds over the balance should work?
>
> ```text
> $10 left to refund
> ├─ Request $10 → refund $10 →  $0 left
> └─ Request $12 → refuse     → $10 left
> ```
>
> We don't reduce the request to fit. We assume the stored balance is correct.
>
> Plan: `plans/Refunds/Limit/issue_refund.md`

Include only the actual repository-relative plan path. Preserve casing and use the path as link text
where supported. For a group, name the operations and link the nearest shared `__plan__.md` index.
In a single-field prompt put everything in that field. Repeat the plan path on each re-review.
Omit the research path from the question. The plan still links to its evidence and proof strategy.

Offer **Matches my intent**, **Change the intent** (name the promise to change), **Explain or simplify**
(another example or a diagram, with the same promises), and **Review the formal spec**. Use the agent's
question prompt when available, otherwise chat. Record the answer under `## Decisions` in the operation plan.
After the answer, follow `pdd-plan`’s [progress handoff](../pdd-plan/SKILL.md#after-an-answer) before continuing.
Saving a decision doesn't advance the bar. If nobody answers, keep planning and report the intent review as open.
Neither an unanswered question nor confirmation of intent authorizes proof.

"This makes sense" is comprehension, not confirmation. Once the engineer confirms, the plan is the
specification of record: when code or formal text later disagrees with it, report the disagreement and keep
the plan as confirmed.

## Answer questions about a spec

When someone asks what a term means, what a contract guarantees, or why something is trusted, the first sentence
answers the question they asked, in terms of their code: the clause, call or value it is about and what it means
("`now_ms` isn't checked by the proofs: Verus assumes its promise `now >= previous` without checking the body").
Show where that rule acts in the system with a compact diagram. Use one example to distinguish what the
checker proved, what is only tested, what remains open and what depends on an assumption. Contrast the spec with what the shipped
code does (machine types, overflow, errors), say whether you ran a check, and link the lines. When the answer shows
the plan's wording is wrong, offer a one-line fix, and edit the plan when asked.

## Check before handing it back

1. Do status, title and table precede Summary, Entrypoints and Glossary, with exactly one operation?
2. Do the Summary bullets repeat the Description correctly, followed by navigation, the system view, scope and Decisions?
3. Does the plan specify the entrypoint itself and say what remains unproven? Its formal spec shows its
   linked full signature and whole contract. Each outside call is a trusted piece.
4. Is each invariant a closed fold under its entrypoint's `### Invariants`, titled with one plain sentence, opening
   with a diagram that fits its rule?
5. Does every promise the engineer gave have an invariant: formally checked, tested, or trusted?
6. Does each invariant have tests with real values, tagged with their evidence? Does each formal group
   show the contract or model the tests check, with every hypothesis?
7. Across the unit's pages, is every SPOT and refuted claim a scenario tagged with its own name?
8. Does every claim keep its exact status, and every outcome link its source or read as "Still open"?
9. Does a formal model appear exactly when an invariant is checked through a TLA+ model of its code?
10. Does each trusted piece have its Trusted Computing Base entry, linking its contract, and a test per clause?
11. Does each computer use test have its storyboard, each figure its caption, each tag an honest status, and
    each link to code its commit?
12. Does the local or linked Glossary define test and each name a shown contract uses?
13. Does every sentence keep to Simplified Technical English: one fact, active voice, at most 25 words,
    only words that carry meaning ([writing.md](references/writing.md#check-the-words) has the list)?
14. Do the plan check, navigation and coverage checks pass? Does the research explain why each invariant matters and how to check it?
