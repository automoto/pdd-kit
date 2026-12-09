# Read a PDD Kit plan

This page is for people who review, approve, or change a PDD Kit [plan](../../../docs/reference/glossary.md#plan). Your coding agent writes the plan when you ask it to plan a proof. The plan says, in plain words, what PDD Kit will prove about your code, and how each promise is checked.

## Words in a plan

A plan uses these words:

- **Entrypoint:** A function or route that callers use, such as `POST /refunds`.
- **Invariant:** One promise about an entrypoint, stated as one plain sentence, such as "A refund never exceeds the charge."
- **Contract:** The rules on a function that a proof checks: what must hold before a call, and what holds after it.
- **Formal spec:** The contracts, written in the [proof tool's](../../../docs/reference/glossary.md#proof-tool) language. Together they make the [spec](../../../docs/reference/glossary.md#spec).
- **Formal model:** A TLA+ [model](../../../docs/reference/glossary.md#model) of the behavior, when a model checks the entrypoint instead of a proof on the code.
- **Fold:** A collapsed section. GitHub and most Markdown viewers show it as a title that you click to open.
- **Trusted Computing Base:** The list of everything the proofs assume and do not prove, each with its reason. See [trusted](../../../docs/reference/glossary.md#trusted).

## Find the plan

Your agent writes each plan in `.pdd-kit/plans/PLAN_SLUG/` in your repository, unless you name another path. `PLAN_SLUG` is the folder name that your agent chooses and reports when it writes the plan. Your agent keeps these files current:

| File | What it holds |
| --- | --- |
| `plan.md` | The plan. |
| `decisions.md` | First, a `Status:` line, `draft` or `ready to prove`. The status is here, not in `plan.md`. Then each question that your agent asked you, with its options and your answer, or the assumption the plan makes until you answer. |
| `plan.assets/` | Each picture that the plan shows. |

Plan files never hold tokens, headers, or account secrets.

## Read the plan

A plan has three sections:

| Section | What it holds |
| --- | --- |
| **Summary** | What the code does, in one line, and one line for each entrypoint. |
| **Entrypoints** | A numbered heading for each entrypoint, linked to its code. Under it: a one-sentence description, the formal spec or formal model, and the invariants. |
| **Glossary** | The plan's own terms, and the Trusted Computing Base. |

Each invariant is a fold whose title is its sentence. Read the titles to see every promise. Open a fold to see how the promise is checked:

1. **Diagram:** A picture of the behavior, with a caption.
2. **Formal spec or formal model:** The contract or model that states the promise.
3. **Tests:** One scenario for each test, in the Given-When-Then form of Gherkin. Its tags give the evidence:

| Tags | Meaning |
| --- | --- |
| `@test @proved` | The proof tool proves the test from the formal spec. |
| `@test @checked` | The model checker checks the test against the TLA+ model. |
| `@test @refuted` | The test states a wrong result, and the proof shows that the wrong result cannot happen. |
| `@unit @planned` or `@agent-browser @planned` | An ordinary test that runs the code. A computer use test adds a storyboard. |

Tests in a plan include its [SPOTs](../../../docs/reference/glossary.md#spot) (Small Proof-Oriented Tests). A SPOT is a small, concrete example that the proof tool, such as Verus for Rust, proves from the spec alone. Your agent runs these checks while it plans, so the `@proved`, `@checked`, and `@refuted` tags are results. A `@refuted` test is a good outcome: it shows that the wrong result cannot happen.

These tags give the status of the example, not of your code. `@proved` means that the formal spec implies the example, and `@refuted` means that the formal spec rules out the wrong result. Your code is proved only later, when your agent proves the plan.

<details>
<summary>Exact layout rules</summary>

- **Summary:** Two labeled bullets, **What it does** and **Entrypoints**. Each Entrypoints bullet is the text of the entrypoint's numbered heading after the number, a colon, and its description word for word.
- **Entrypoints:** Under each numbered heading come `- **Description:** <what it does for its caller>`, then `### Formal Spec`, `### Formal Model` when a model checks it, and `### Invariants`. The title of each invariant's fold has 200 characters or fewer.
- **Formal spec:** It holds the whole contract, never cut with `...`. The comment above each promising clause is the invariant's sentence, word for word. The entrypoint's fold shows every invariant's comment, and an invariant's fold shows only its own.
- **Invariant folds:** An invariant that only tests check still quotes the contract that the proofs assume. An invariant with no contract or model holds only its diagram and tests. A fold holds no count of its tests.
- **Tests:** Each `@test` scenario also has its test's own name as a tag, such as `@spot_over_refund_refused`. Each test in the unit's test files is one scenario. Each scenario is a closed fold: `<details><summary>Scenario: <name></summary>`.
- **Glossary:** One fold, `<details><summary>Glossary</summary>`, that opens with the line "Shared vocabulary for humans and agents."
- **Glossary parts:** Next come `##` clusters of `**Term**:` entries with `_Avoid_:` aliases, Relationships, Flagged ambiguities, and the Trusted Computing Base. Each trusted piece links its contract.
- **Whole plan:** The only code is the formal spec or model. Content that a person added, or a diagram that a person asked for, stays. A paragraph that a person wrote has a `**Note:**` label. Each image has a `**Caption:**` line that tells what it shows and what each color means. Plans use plain words, with no internal IDs or annotation lines.
- **Drafts:** Until the spec exists, the tests and the formal spec are each one line. An agent that revises a plan in an earlier layout rewrites it into this one and keeps every promise.
- **Code links:** Each link pins the full commit hash: `blob/COMMIT_SHA/...` on GitHub, `?path=/...&version=GC` followed by `COMMIT_SHA` on Azure DevOps, `/-/blob/COMMIT_SHA/...` on GitLab, and `/src/COMMIT_SHA/...` on Bitbucket.

</details>

## Change the plan

To change a promise, tell your agent in the chat, in plain words. For example: "The refund cap should be the charge minus earlier refunds, not the charge." Your agent then revises the plan and records your answer in `decisions.md`.

Your agent asks you only what the code, its tests, and its history do not settle. Until you answer, the plan records the assumption it makes. Each other choice the agent made is in the plan as an assumed decision, which you can override the same way.

## When a plan is ready

A plan becomes ready in this order:

1. `pdd-kit tool plan check` passes.
2. Two independent [reviewers](../../../docs/reference/glossary.md#reviewers-and-adversaries) approve the spec in the same round, with no question to you still open. Your agent starts them as separate agents on other model families. In a round, both reviewers read the same version of the plan. Your agent's report gives their verdicts.
3. Every invariant holds its formal spec or model, and its tests. A draft, where each of these is one line, is not ready.
4. Your agent sets `Status: ready to prove` in `decisions.md`.
5. You read the plan. To approve it, tell your agent: "Prove the plan." Your reply does not change the status. Your agent then proves your code against the plan.

To see what is still missing, read the status in `decisions.md`, run `pdd-kit tool plan check`, and read your agent's report. An open question keeps the status at `draft`. You can still ask your agent to prove the code with the assumption that the plan records. The report then says that you did not approve the plan.

"Ready to prove" means that the plan is complete, the plan check passes, and the reviewers approved the spec. "Proved" means that the proof tool then checked your code against the plan, and the report says so.

## Check a plan's shape

To check a plan's shape, run the following command. It needs the `pdd-kit` command, which the [installer](../../../docs/reference/glossary.md#the-installer) adds. To confirm that you have it, run `pdd-kit --version`:

```bash
pdd-kit tool plan check --repo REPO_DIR PLAN_FILE
```

Replace `REPO_DIR` with your repository, where the command reads the tests of the code that the plan covers. Without `--repo`, it uses the Git repository that holds the plan. Replace `PLAN_FILE` with the plan file, such as `.pdd-kit/plans/refunds/plan.md`. Relative paths start at your current folder.

A plan that passes prints its path and what the command checked, and the command exits `0`. The output names `create-plan-artifact`, the skill that writes plans:

```text
.pdd-kit/plans/refunds/plan.md: it has create-plan-artifact's shape: a Summary in its two bullets …
```

A plan that breaks the shape prints one line for each problem, with the entrypoint or invariant and the fix, and the command exits `1`. For example:

```text
- "The renewal email is sent once": open the invariant's fold, under the entrypoint `POST /loans/{id}/renew` → `renew_loan`, with its diagram: …
```
