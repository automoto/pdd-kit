---
name: create-plan-artifact
description: >
  Write, revise or explain the readable plan that turns a formal spec into promises an engineer can approve, in
  any backend. Use it whenever a plan is written, revised or corrected, or someone asks what a term like TCB
  means, what a contract says, what a proof guarantees, or why something is
  trusted.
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
9. **Write from the target modules.** Use the signatures and contracts `pdd-plan` put there, even for new
   functions. Leave implementation and proofs to `pdd-prove`. For a request for the readable plan alone,
   change only the plan. Before the formal source exists, mark code `// proposed` and formal parts "Not written yet".

## The shape

Every plan has this shape from its first draft on. Its only prose is the Summary and each entrypoint's
Description, and its only code is the formal spec or model, inside the folds. Elsewhere an explanation goes into a title, a Gherkin line or
the Glossary, and an assumption into the Trusted Computing Base. A plan calls SPOTs, the examples the checker
proves from the spec alone, tests.

- `# <Thing> Specification`, then an `Author(s) | Tags` table (the engineer whose intent it is; three to five tags).
- `# Summary`: two bullets: what it does, and the entrypoints, each its heading's text, a colon and its Description.
- `# Entrypoints`: a numbered heading per entrypoint of the real code, `## 1. …`, as its caller sees it, linked,
  then `- **Description:** <one sentence on what it does for its caller>`. Then `### Formal Spec` holds its own fold,
  "Formal spec": its whole contract, each promise's comment its invariant's sentence; `### Formal Model` holds "Formal
  model" for a TLA+ model. Then `### Invariants`, one fold each, titled with that sentence (200 characters at most):
  its diagram, any kind that fits the rule, then `**Formal spec**` and `**Formal model**` as they apply,
  then `**Tests**`. Each fold is a closed `<details>`, its title in `<summary>`. An open question about an
  invariant is one `Still open:` line in its fold.
- **Tests**: every test of the unit, each SPOT and refuted claim in its tests files, is a Gherkin scenario under
  the invariant it checks, in its own `<details><summary>Scenario: <name></summary>`, tagged with its evidence and name: `@test @proved @spot_x` against a formal
  spec, `@test @checked @spot_x` against a model, `@test @refuted @refuted_x` for a test that states a wrong
  result, which the proof must show can't happen, `@planned` until its check runs. A formal group
  with no `@test` scenario quotes what the proofs assume.
- **Formal groups**: `**Formal spec**` ("specs" for several entrypoints) opens with the entrypoint's full
  signature and whole contract, then the helper contracts, spec functions and lemmas it relies on, each a link and
  its code, with this invariant's comment alone. `**Formal model**` holds the TLA+ model.
- **Figures**: each diagram or image has a `**Caption:**` line right under it, in plain words, naming its colors.
- `# Glossary`: one fold, `<details><summary>Glossary</summary>`: "Shared vocabulary for humans and agents.", `##` clusters of `**Term**:` entries, then
  `## Relationships`, `## Flagged ambiguities` and `## Trusted Computing Base`, each assumption linking its contract.

A part not written yet holds one line, "Not written yet", and a plan ready to prove has every part
written. `pdd-kit tool plan check <plan.md>` checks the shape and, in the plan's repository, that every test has
its scenario. A plan that fails it isn't ready to prove.

## How to write one

1. Read rule 1's sources and what the engineer asked and decided.
2. Fill [references/template.md](references/template.md) from them; [references/sections.md](references/sections.md) explains each part.
3. Follow [references/writing.md](references/writing.md) and [pdd-voice](../pdd-voice/SKILL.md).
4. For concurrent or shared state, read [references/concurrency.md](references/concurrency.md) first.
5. Write `.pdd-kit/plans/<slug>/plan.md`, or the path the person asked for, with each link to code at a commit on
   the repository's host (GitHub, Azure DevOps `version=GC<sha>`, GitLab, Bitbucket). Reuse an existing commit
   only if it contains the exact lines. Otherwise link the local files and name the symbols in the draft.
6. Run `pdd-kit tool plan check <plan.md>` before asking for intent review. If uncommitted lines prevent
   readiness, name the files and explain why. If the person wants only a draft or asked for no commits,
   keep local links. Otherwise, if you need permission for a local commit, ask once and offer to keep a draft
   instead. Respect a refusal. When authorized, commit only the reviewed changes. Leave unrelated changes
   alone, even if staged. Never invent a commit. Never push without permission. Keep it a draft until you can
   pin the links to the matching commit. After pinning, rerun the check.
7. Read it as a newcomer, check the list below, and hand back its path with promises, open items, assumptions, and exclusions.

## Revising a plan

Update the plan in place and keep its decisions and promises. Content a member added, such as a
diagram, stays where they put it, anywhere in the plan; a paragraph a member wrote keeps its words and gets a
`**Note:**` label. When an answer settles an open question, its invariant's title states the chosen
behavior and the "Still open" line leaves the plan. A plan in an older shape (`##` sections, `#### Invariant:`
headings, "See tests" cards, test counts, five Summary bullets, no Descriptions or diagrams, descriptive paragraphs,
numbered sections) is rewritten into the current shape in the same edit: each invariant's heading
becomes its fold's title and its cards the fold's groups, each fact a description held moves into a title, a Gherkin line, a
comment the formal source carries or the Glossary, and every promise, bound, case, assumption and user addition
stays. Report changes in chat. When a check or a reviewer changes a promise, the formal source changes first, then the plan, and the
engineer sees it before it is final.

## Review the plan with the engineer

After writing or materially revising the plan, ask the intent review: "Does this plan match what you
meant?" (60 characters or less; cover behavior, conditions, scope and trust limits in the body) with
these choices: **Matches my intent**, **Change the intent** (name the promise to change), **Explain or
simplify** (another example or a diagram, with the same promises), **Review the formal spec**. Ask it in the
chat, or with your agent's question prompt when it has one, and record the answer in the plan folder's
`decisions.md`. After the answer, follow `pdd-plan`’s [progress handoff](../pdd-plan/SKILL.md#after-an-answer)
before continuing. Saving a decision doesn't advance the bar. When nobody can answer,
leave the review open and say so in the hand-off; the plan stays labelled not reviewed, and work goes on.
"This makes sense" is comprehension, not confirmation. Once the engineer confirms, the plan is the
specification of record: when code or formal text later disagrees with it, report the disagreement and keep
the plan as confirmed.

## Answer questions about a spec

When someone asks what a term means, what a contract guarantees, or why something is trusted, the first sentence
answers the question they asked, in terms of their code: the clause, call or value it is about and what it means
("`now_ms` isn't checked by the proofs: Verus assumes its promise `now >= previous` without checking the body").
Then say what the checker proved, what is not proven yet, what is only tested, what the proofs assume without
checking, and what breaks if that assumption is wrong, each with an example. Contrast the spec with what the shipped
code does (machine types, overflow, errors), say whether you ran a check, and link the lines. When the answer shows
the plan's wording is wrong, offer a one-line fix, and edit the plan when asked.

## Check before handing it back

1. Are the `#` sections present, in order: Summary, Entrypoints, Glossary, each entrypoint numbered?
2. Is the Summary its two bullets, each entrypoint's entry its Description word for word?
3. Does the plan specify each entrypoint itself and say what remains unproven? Its own fold shows its
   linked full signature and whole contract, and each outside call is a trusted piece.
4. Is each invariant a closed fold under its entrypoint's `### Invariants`, titled with one plain sentence, opening
   with a diagram that fits its rule?
5. Does every promise the engineer gave have an invariant: formally checked, tested, or trusted?
6. Does each invariant have tests with real values, tagged with their evidence, and a formal group per check
   holding the entrypoint's whole contract and the spec it uses, every hypothesis kept?
7. Is every test of the unit, each SPOT and refuted claim, a scenario tagged with its own name?
8. Does every claim keep its exact status, and every outcome link its source or read as "Still open"?
9. Does a formal model appear exactly when an invariant is checked through a TLA+ model of its code?
10. Does each trusted piece have its Trusted Computing Base entry, linking its contract, and a test per clause?
11. Does each computer use test have its storyboard, each figure its caption, each tag an honest status, and
    each link to code its commit?
12. Is the Glossary folded, in its format, defining test and each name a shown contract uses?
13. Does every sentence keep to Simplified Technical English: one fact, active voice, at most 25 words,
    only words that carry meaning ([writing.md](references/writing.md#check-the-words) has the list)?
14. Does `pdd-kit tool plan check` pass?
