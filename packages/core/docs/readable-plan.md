# Read a PDD Kit plan

Use this guide to review, approve, or change a PDD Kit plan. Each plan tells you what callers can rely on at one entrypoint. The matching research page explains why those guarantees matter and how to check them.

## Words in a plan

A plan uses these words:

- **Entrypoint:** An operation callers use, such as a function, `POST /refunds`, a command, or an event handler.
- **Invariant:** One promise about an entrypoint, stated as one plain sentence, such as "A refund never exceeds the charge."
- **Contract:** The rules on a function that a proof checks: what must hold before a call, and what holds after it.
- **Formal spec:** The contracts, written in the proof tool's language. Together they make the spec.
- **Formal model:** A TLA+ model of the behavior, when a model checks the entrypoint instead of a proof on the code.
- **Fold:** A collapsed section. GitHub and most Markdown viewers show it as a title that you click to open.
- **Trusted Computing Base:** The list of everything the proofs assume and do not prove, each with its reason.

## Find the plan

Start at `plans/__plan__.md` in your repository. Follow the module links to the operation you want to review. To start from the evidence, open `research/__research__.md` instead. Each index links to its counterpart, the next level of modules, the operations it owns, and relevant shared documents. Below the root, each index also links to its parent.

For example, suppose a Rust crate in `services/payments/` defines `issue_refund` in `src/refunds.rs`. Its pages are:

- `plans/services/payments/refunds/issue_refund.md`
- `research/services/payments/refunds/issue_refund.md`

Both paths keep the actual directories through the crate, then follow Rust's modules. Neither includes `src/`. If the crate lives at the repository root, the plan is `plans/refunds/issue_refund.md`. A re-export links back to the owner rather than creating another pair.

On either page, follow the link to the other page or back to the local index. Look for shared definitions and evidence at the nearest module that owns them. For example, two refund operations might share a glossary or the reasoning behind a model. Keep contracts on the source and executable models beside it, outside both documentation trees.

### Read the evidence

Follow the plan's proof strategy link to see how the research connects observations and tests to each guarantee. Check which source revision the agent read, what the proof assumes, and which cases the checker misses. A counterexample can rule out a proposed guarantee. A passing model check alone cannot show that the model matches the code. For existing code, look for a comparison with real implementation traces.

Keep secrets, including access tokens and authorization headers, out of both trees.

## Read the plan

The first line is `Status: draft` or `Status: ready to prove`. After the title, authors, and tags, read these sections:

| Section | What it holds |
| --- | --- |
| **Summary** | A diagram shows where the operation fits in the system. Check what the caller supplies, what changes, and what happens on refusal. Links lead to the local index, research, and shared definitions. |
| **Decisions** | The questions, options, answers, and any chat links. An unresolved question names the assumption the plan makes until you answer. |
| **Entrypoints** | One heading linked to the implementing source, a one-sentence description, the formal spec or model, and the invariants. |
| **Glossary** | Terms and assumptions, either here or linked to a shared glossary. |

Each invariant is a fold whose title is its sentence. Read the titles to see every promise. Open a fold to see how the promise is checked:

1. **Diagram:** An inline diagram of the behavior with a caption.
2. **Formal spec or formal model:** The contract or model that states the promise.
3. **Tests:** Concrete Given-When-Then scenarios in Gherkin, including adversarial cases for security guarantees. Each scenario's tags give the evidence:

| Tags | Meaning |
| --- | --- |
| `@test @proved` | The proof tool proves the test from the formal spec. |
| `@test @checked` | The model checker checks the test against the TLA+ model. |
| `@test @refuted` | The test states a wrong result, and the proof shows that the wrong result cannot happen. |
| `@unit @planned` or `@agent-browser @planned` | An ordinary test that runs the code. A computer use test adds a storyboard. |

Tests in a plan include its SPOTs (Small Proof-Oriented Tests). A SPOT is a small, concrete example that the proof tool, such as Verus for Rust, proves from the spec alone. Your agent runs these checks while it plans, so the `@proved`, `@checked`, and `@refuted` tags are results. A `@refuted` test is a good outcome: it shows that the wrong result cannot happen.

These tags give the status of the example, not of your code. `@proved` means that the formal spec implies the example, and `@refuted` means that the formal spec rules out the wrong result. Your code is proven only later, when your agent proves the plan.

<details>
<summary>Exact layout rules</summary>

- **Summary:** Start with two labeled bullets, **What it does** and **Entrypoints**. The one nested bullet repeats the entrypoint heading after its number, a colon, and its description word for word. Navigation, a captioned system diagram, and scope follow.
- **Decisions:** This `## Decisions` subsection comes before `# Entrypoints`. Record an answer as a list item, for example `- **Rounding.** **Answer:** Round half up.`
- **Entrypoints:** The heading starts with `## 1.` and links the name to its implementation. Next come `- **Description:** <what it does for its caller>`, `### Formal Spec`, `### Formal Model` when a model checks it, and `### Invariants`. The title of each invariant's fold has 200 characters or fewer.
- **Formal spec:** It holds the whole contract, never cut with `...`. The comment above each promising clause is the invariant's sentence, word for word. The entrypoint's fold shows every invariant's comment, and an invariant's fold shows only its own.
- **Invariant folds:** An invariant that only tests check still quotes the contract that the proofs assume. An invariant with no contract or model holds only its diagram and tests. A fold holds no count of its tests.
- **Tests:** Each `@test` scenario also has its test's own name as a tag, such as `@spot_over_refund_refused`. Each test in the unit's test files is one scenario. Each scenario is a closed fold: `<details><summary>Scenario: <name></summary>`.
- **Glossary:** Use a fold titled `Glossary` that opens with the line "Shared vocabulary for humans and agents." For a shared glossary, link to the document containing the fold instead, for example `[Glossary](../glossary.md)`.
- **Glossary parts:** Next come `##` clusters of `**Term**:` entries with `_Avoid_:` aliases, Relationships, Flagged ambiguities, and the Trusted Computing Base. Each trusted piece links its contract.
- **Whole plan:** The only code is the formal spec or model. Content that a person added, or a diagram that a person asked for, stays. A paragraph that a person wrote has a `**Note:**` label. Each image has a `**Caption:**` line that tells what it shows and what each color means. Plans use plain words, with no internal IDs or annotation lines.
- **Drafts:** Until the spec exists, the tests and the formal spec are each one line. An agent that revises a plan in an earlier layout rewrites it into this one and keeps every promise.
- **Code links:** Each link pins the full commit hash: `blob/COMMIT_SHA/...` on GitHub, `?path=/...&version=GC` followed by `COMMIT_SHA` on Azure DevOps, `/-/blob/COMMIT_SHA/...` on GitLab, and `/src/COMMIT_SHA/...` on Bitbucket.

</details>

## Change the plan

To change a promise, tell your agent in the chat, in plain words. For example: "The refund cap should be the charge minus earlier refunds, not the charge." Your agent revises the plan and records your answer under **Decisions**.

Your agent asks only about behavior the code, tests, and history leave open. It shows how each choice plays out for the same example. Until you answer, the plan records the assumption it makes. You can override any assumed decision.

When you review the plan, the agent walks you through the result and the important exception. The question links to the plan. For the reasoning behind a choice, follow the research link from the plan.

## When a plan is ready

A plan becomes ready in this order:

1. `pdd-kit tool plan check` passes.
2. Two independent reviewers approve the spec in the same round, with no question to you still open. Your agent starts them as separate agents on other model families. In a round, both reviewers read the same version of the plan. Your agent's report gives their verdicts.
3. Every invariant holds its formal spec or model, and its tests. A draft, where each of these is one line, is not ready.
4. Your agent sets `Status: ready to prove` at the top of the entrypoint plan.
5. You review the proposed behavior. Confirming that it matches your intent is not an instruction to start proving. To approve it for proof, tell your agent: "Prove the plan." Your reply does not change the status. Your agent then proves your code against the plan.

To see what is still missing, read the status and **Decisions**, run the [plan check](#check-a-plans-shape), and read your agent's report. An open question keeps the status at `draft`. You can still ask your agent to prove the code with the assumption that the plan records. The report then says that you did not approve the plan.

"Ready to prove" means that the plan is complete, the plan check passes, and the reviewers approved the spec. "Proven" means that the proof tool then checked your code against the plan, and the report says so.

## Check a plan's shape

To check a plan's shape, run the following command. It needs the `pdd-kit` command, which the installer adds. To confirm that you have it, run `pdd-kit --version`:

```bash
pdd-kit tool plan check --repo REPO_DIR PLAN_FILE
```

Replace `REPO_DIR` with your repository, where the command reads the tests of the code that the plan covers. Without `--repo`, it uses the Git repository that holds the plan. Replace `PLAN_FILE` with an entrypoint plan such as `plans/refunds/issue_refund.md`, not an index or research page. Relative paths start at your current folder.

A plan that passes prints its path and what the command checked, and the command exits `0`. The output names `create-plan-artifact`, the skill that writes plans:

```text
plans/refunds/issue_refund.md: it has create-plan-artifact's shape: a Summary in its two bullets …
```

A plan that breaks the shape prints one line for each problem, with the entrypoint or invariant and the fix, and the command exits `1`. For example:

```text
- "The renewal email is sent once": open the invariant's fold, under the entrypoint `POST /loans/{id}/renew` → `renew_loan`, with its diagram: …
```

To see the recorded step and links to answers, run `pdd-kit tool progress show --format checklist --links`. The agent identifies a plan by its path below `plans/` without `.md`, for example `refunds/issue_refund`. Case matters.

## Migrate existing plans

A shape check on one page cannot establish that the project covers every entrypoint. To reorganize existing plans without changing what they promise:

1. Inventory the old documents, entrypoints, and guarantees. Map each old location to its target module and operation. For a port, keep a separate coverage map from upstream APIs to target operations in `research/`.
2. Move each operation to one matching pair of pages. Keep the status, decisions, open questions, guarantees, and human contributions in the plan. Preserve diagrams inline. Move experiments, fault reports, and supporting evidence to the research tree.
3. Add both indexes at every level from the root to the leaf. Preserve directory names, module casing, and the project's documentation naming convention. For a new project with no convention, use descriptive `snake_case` filenames. Update incoming links and heading anchors.
4. Check each plan. Separately, have the agent check both trees programmatically against the inventory. Verify navigation, matching operations and filenames, shared evidence, and preservation of the original guarantees.
5. Review the counts of modules, indexes in each tree, entrypoint pairs, and shared research pages. Resolve broken links, orphaned pages, missing or duplicate operations, and any remaining gaps. Remove obsolete copies only after you confirm nothing was lost.
