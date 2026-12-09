# Read a PDD Kit plan

This reference is for developers who review, approve, or revise a PDD Kit plan. Your coding agent writes the plan when you ask it to plan a verification. The `pdd-plan` skill decides what goes in it, and the `create-plan-artifact` skill writes it.

## Find the plan

Your agent writes each plan in `.pdd-kit/plans/PLAN_SLUG/` in your repository, unless you name another path. `PLAN_SLUG` is a short name with letters, digits, dots, hyphens, and underscores. The agent keeps these files current while it plans:

| File | What it holds |
| --- | --- |
| `plan.md` | The readable plan. |
| `decisions.md` | A `Status:` line, `draft` or `ready to prove`. Then each question that the agent asked, with its options and the answer, or the assumption that the plan makes until someone answers. |
| `plan.assets/` | Each picture that the plan shows. |

Plan files never hold tokens, headers, or account secrets.

## Plan layout

Every plan has three top-level sections, from its first draft on:

```markdown
# Refund Issuance Specification

| Author(s) | Tags |
| --- | --- |
| Priya Raman | `refund-cap`, `ledger-append` |

# Summary

# Entrypoints

## 1. `POST /refunds` → `issue_refund`

- **Description:** The support page refunds part of a charge.

### Formal Spec

### Invariants

# Glossary
```


| Section | What it holds |
| --- | --- |
| **Summary** | Two labeled bullets: **What it does** (one line), and **Entrypoints** (one bullet for each entrypoint). |
| **Entrypoints** | A numbered heading for each entrypoint (`## 1.`, `## 2.`, …), linked to its code. Under it: a one-sentence **Description**, then `### Formal Spec`, `### Formal Model` when a TLA+ model checks it, and `### Invariants`. |
| **Glossary** | One fold of shared terms, their relationships, flagged ambiguities, and the Trusted Computing Base. |

Under `### Invariants`, each invariant is a closed fold. Its title is the invariant as one plain sentence of 200 characters or fewer. Scan the titles, and open the fold that you want to read.

<details>
<summary>Section details</summary>

- **Summary:** Each Entrypoints bullet is the text of the entrypoint's numbered `##` heading after the number, a colon, and its Description word for word.
- **Only prose:** The Summary and the Descriptions are the only prose in the plan. The Glossary's Trusted Computing Base shows what the proofs assume. Each invariant's fold shows how it is checked.
- **Description:** One bullet with one sentence, directly under the heading: `- **Description:** <what it does for its caller>`. The heading names the entrypoint as its caller sees it.
- **Formal Spec:** The entrypoint's own fold, "Formal spec", holds the whole contract. The comment above each promising clause is the sentence of the invariant that the clause states.
- **Formal Model:** The fold "Formal model".
- **Glossary:** One fold, `<details><summary>Glossary</summary>`, that opens with the line "Shared vocabulary for humans and agents."
- **Glossary parts:** Next come `##` clusters of `**Term**:` entries with `_Avoid_:` aliases, Relationships, Flagged ambiguities, and the Trusted Computing Base. The assumption of each trusted piece links its contract.

</details>

## Invariant folds

An invariant's fold holds these parts, in this order:

1. **Diagram:** The diagram that shows the invariant best, with its caption.
2. **Formal spec:** When one applies, the entrypoint's whole contract with only this invariant's comment. Then the helper contracts, spec functions, and lemmas that it uses.
3. **Formal model:** The model, when one applies.
4. **Tests:** One Gherkin scenario for each test, tagged with its evidence:

| Tags | Meaning |
| --- | --- |
| `@test @proved` | Checked against a formal spec. |
| `@test @checked` | Checked against a TLA+ model. |
| `@test @refuted` | States a wrong result. The proof must show that it cannot happen. |
| `@unit @planned` or `@agent-browser @planned` | An empirical test. A computer use test adds a storyboard. |

<details>
<summary>Fold rules</summary>

- A diagram can be a state machine, a sequence, a decision, a before and after, or a picture.
- The formal spec shows the entrypoint's signature, and is never cut with `...`. A fold holds no count of its tests.
- An invariant that only tests check still quotes the contract that the proofs assume, such as an `external_body` contract.
- An invariant with no contract or model anywhere holds only its diagram and its tests.
- Each `@test` scenario also has its test's own name as a tag, such as `@test @proved @spot_over_refund_refused`.
- Each test in the unit's test files is one scenario, so the Gherkin lists every test.
- The comment above each promising clause is the title of an invariant, word for word. So the formal spec states each promise in the plan's own words.
- The fold of the entrypoint shows the comment of every invariant. The fold of an invariant shows only its own comment.
- Each link to code is a permalink at the commit that its lines come from.
- A plan calls its SPOTs (Small Proof-Oriented Tests) tests. A SPOT is a concrete example that the proof checker proves from the spec alone.

</details>

<details>
<summary>Rules for the whole plan</summary>

- The only code is the formal spec or model, inside the folds.
- Content that a person added, such as a diagram, stays where they put it.
- A diagram that a person asked for stays in the plan.
- A paragraph that a person wrote has a `**Note:**` label.
- Each diagram or image has a `**Caption:**` line directly under it. The caption tells in plain words what the image shows and what each color means.
- Under **Tests**, each scenario is a closed fold of its own: `<details><summary>Scenario: <name></summary>`.
- Plans use plain words, with no internal IDs and no annotation lines.
- When an agent revises a plan in an earlier layout, it rewrites the plan into this layout and keeps every promise.
- While planning continues and the spec does not exist yet, the tests and the formal spec are each one line.
- Each code link pins the full commit hash (`COMMIT_SHA`) on any host:

| Host | Link form |
| --- | --- |
| GitHub | `blob/COMMIT_SHA/...` |
| Azure DevOps | `?path=/...&version=GC` followed by `COMMIT_SHA` |
| GitLab | `/-/blob/COMMIT_SHA/...` |
| Bitbucket | `/src/COMMIT_SHA/...` |

</details>

## When a plan is ready

A plan is proved only after every invariant shows its tests and its formal spec or model. The status in `decisions.md` becomes `ready to prove` only when all of these are true:

- `pdd-kit tool plan check` passes.
- Two independent reviewers approve the plan.
- Every invariant holds its formal spec or model, and its tests.

An open question leaves the plan unapproved, with its recorded assumption. It never blocks proving.

## Check a plan's shape

To check a plan's shape, run the following command:

```bash
pdd-kit tool plan check --repo REPO_DIR PLAN_FILE
```

Replace `REPO_DIR` with the repository where `plan check` reads the unit's tests. Without `--repo`, the command uses the Git repository that holds the plan. Replace `PLAN_FILE` with the plan file, such as `.pdd-kit/plans/refunds/plan.md`.

A plan that passes prints its path and what the command checked, and exits `0`:

```text
.pdd-kit/plans/refunds/plan.md: it has create-plan-artifact's shape: a Summary in its two bullets …
```

A plan that breaks the shape prints one line for each problem, with the entrypoint or invariant and the fix, and exits `1`.
