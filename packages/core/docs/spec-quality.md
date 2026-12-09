# Spec quality and assertions

This reference is for developers and reviewers who run the spec-quality checks. A weak or vacuous spec can pass a proof and promise nothing. SPOTs, `mutate`, and `differential` catch such specs. A SPOT (Small Proof-Oriented Test) is a concrete example that the proof checker proves from the spec alone. The `spec-quality` gate reads the reports of `mutate` and `differential`. For the backends that run each check, see [Proof backends and tool pins](proof-backends.md).

## How the checks fit together

The following diagram shows how `mutate` and `differential` feed the `spec-quality` gate:

```mermaid
flowchart LR
    src["Real Code, Spec,<br/>SPOTs & Tests (T)"]:::actor --> mut["pdd-kit tool {backend}<br/>mutate<br/>Copy to --work, run --check"]:::pdd
    src --> diff["pdd-kit tool {backend}<br/>differential<br/>Edge cases + seeded inputs"]:::pdd
    mut -- "mutate.json<br/>(scores, survivors, SHA-256s)" --> gate["pdd-kit tool {backend}<br/>spec-quality<br/>Hash check + quality bars"]:::pin
    diff -- "differential.json<br/>(cases, coverage, SHA-256s)" --> gate
    claims["Optional --claims &<br/>independent --review"]:::ext --> gate
    gate -- "exit 0" --> pass["PASS"]:::proved
    gate -- "exit 3" --> pending["PENDING REVIEW<br/>Equivalent claims open"]:::ext
    gate -- "exit 1" --> fail["FAIL<br/>Survivors, drift, or missed bar"]:::fail

    classDef pdd fill:#e0f2fe,stroke:#0369a1,color:#0c4a6e
    classDef pin fill:#ede9fe,stroke:#6d28d9,color:#4c1d95
    classDef proved fill:#dcfce7,stroke:#15803d,color:#14532d
    classDef ext fill:#fef3c7,stroke:#b45309,color:#78350f
    classDef actor fill:#f1f5f9,stroke:#475569,color:#0f172a
    classDef fail fill:#fee2e2,stroke:#b91c1c,color:#7f1d1d
```


<details>
<summary>Review checklist for contracts and tests</summary>

Before you accept a contract or a test, ask what broken behavior fails it, and what valid input must still pass. Look for these problems:

- **Vacuous preconditions:** An impossible precondition, such as `amount < 0 && amount > 0`, lets any body verify.
- **Trivial postconditions:** `ensures true` accepts any output.
- **Callers that are too constrained:** A precondition that needs sorted input hides bugs when real callers pass unsorted data.
- **Gaps in the API:** Keep invariants across operations, specify unchanged state on errors, and put trusted contracts beside the guarantees that use them.
- **Mocked boundaries:** Integration tests must call the real code across bindings, never mocks on both sides.

</details>

## Run the checks

Each backend has the same three commands. For every option, run `pdd-kit tool BACKEND TOOL --help`. The common options are:

```bash
pdd-kit tool BACKEND mutate --kind {spec|model|code} --check 'COMMAND' \
  --work WORK_DIR --out REPORT_FILE [--input FILE]... [--timeout SECONDS] \
  [--jobs COUNT] [--sample COUNT | --budget SECONDS] FILE...

pdd-kit tool BACKEND differential CROSSCHECK_DIR --out REPORT_FILE \
  [--seed SEED] [--cases COUNT] [--timeout SECONDS]

pdd-kit tool BACKEND spec-quality --unit UNIT --report REPORT_FILE... \
  [--phase {plan|prove}] [--relation {in-place|model|extraction}] \
  [--source FILE]... [--spec FILE]... [--spot FILE]... \
  [--proof FILE]... [--claims CLAIMS_FILE] [--review REVIEW_FILE]...
```


<details>
<summary>Placeholders</summary>

- `BACKEND`: The backend ID: `verus`, `lemmascript`, `pulse-c`, `pulse-csharp`, or `tla`.
- `TOOL`: `mutate`, `differential`, or `spec-quality`.
- `COMMAND`: The shell command that checks each mutant.
- `WORK_DIR`: A scratch directory outside your project.
- `REPORT_FILE`: The output path of the JSON report.
- `FILE`: A source, spec, SPOT, proof, or `--input` file.
- `SECONDS`: A time limit in seconds.
- `COUNT`: A positive count of worker jobs, sample mutants, or test cases.
- `CROSSCHECK_DIR`: The unit's crosscheck directory, or its `manifest.json`.
- `SEED`: A random seed, so that generated inputs repeat.
- `UNIT`: The name of the unit that the gate checks.
- `CLAIMS_FILE` and `REVIEW_FILE`: The JSON files of equivalence claims and of independent reviews.

</details>

### `mutate`

`mutate` copies the project into `--work`, outside the project, and confirms that the unchanged project passes `--check`. Each mutant then changes one place: a comparison, arithmetic, a logical operator, a boolean, a negation, an integer constant, or a removed TLA+ conjunct.

Each mutant has one of these outcomes:

| Outcome | When | Effect on the gate |
| --- | --- | --- |
| Killed | `--check` exits `1` to `127`. | Counts toward the score. |
| Survived | `--check` exits `0`. | Fails the gate, unless a reviewer confirms it is equivalent. |
| Timed out | Runs past `--timeout`. A parallel run tries it again alone. | Counts as killed. Over 10% timeouts fail the run. |
| Error | A signal, or exit code `128` or more. | Fails the gate. |

Each `--kind` value changes and needs these files:

| `--kind` | Changed files | Required check and `--input` files | What a survivor means |
| --- | --- | --- | --- |
| `spec` | Spec clauses | SPOTs, the intent suite `T`, and held-out checks. Every SPOT file is in `--input`. | A spec clause that nothing checks. |
| `model` | The formal model, or the extracted code | The differential run, plus the prove command after the proof. The manifest and its files are in `--input`. | Behavior that neither the differential tests nor the proofs catch. |
| `code` | The proved code | The prove command of the backend. The spec, the proofs, and the checker configurations are in `--input`. | The proof still accepts changed code. |

<details>
<summary>File rules, parallel runs, and fast iteration</summary>

- **Files it skips:** Comments and strings, except LemmaScript `//@` annotations and pal-csharp `[Requires]` and `[Ensures]` strings.
- **Files it refuses:** Symlinks, files with more than one hard link, and files in linked dependency directories. Examples: `node_modules`, `.venv`, `venv`, `.lake/packages`, and `.pdd-kit/vendor`.
- **Hashes:** Pass each file that `--check` reads through `--input`, so the report hashes it.
- **Parallel runs:** Mutants run in parallel, each in a clean copy with its own `TMPDIR` and `CARGO_TARGET_DIR`. The worker count follows the baseline's CPU use and peak memory. A mutant that times out or ends abnormally runs again alone.
- **Fixed paths:** Set `--jobs 1` when `--check` writes to a fixed path outside the project.
- **Fast iteration:** `--sample COUNT` and `--budget SECONDS` stop at the first survivor and use the cache in `--work`. The cache key covers the project copy, the changed text, the `--input` files, the command, the environment, the pins, and `--jobs`.
- **Full runs:** A full run never reads the cache. Before you call `spec-quality`, run the full set one time without `--sample` or `--budget`.

</details>

### `differential`

`differential` runs the `manifest.json` of a unit's crosscheck directory. A pairwise harness compares the original code with the extracted code or a port. A TLA+ replay harness replays traces into TLC.

<details>
<summary>Crosscheck directories and harness protocols</summary>

The crosscheck directory is one of these. `UNIT` is the unit name, and `MODULE` is the name of the TLA+ module or the Pulse rewrite:

- `models/tla/MODULE/crosscheck/`
- `LIBRARY/MODULE/crosscheck/`, beside a Pulse rewrite of C
- `crosscheck/UNIT/`, in the earlier layout

The two harnesses work as follows:

- **Pairwise harness:** Passes `PDD_SEED` and `PDD_CASES` to `generate`. Then it sends each edge case and `$PDD_CASES` generated inputs, as line-delimited JSON, to the original code and to the extracted code or port. The edge cases are the intent suite `T`, divergence probes, and boundaries.
- **TLA+ replay harness:** Replays `$PDD_CASES` traces into TLC, and reads `{"cases","edge_cases","disagreements","examples"}` from the last output line.

</details>

### `spec-quality`

`spec-quality` reads the JSON reports and runs no other tool. Its exit codes are:

| Exit code | Result | Meaning |
| --- | --- | --- |
| `0` | `PASS` | Every bar is met. |
| `1` | `FAIL` | A bar, a hash, or a survivor check failed. |
| `2` | Usage error | An argument or option is missing or not valid. |
| `3` | `PENDING REVIEW` | Only equivalence claims wait for an independent reviewer. |

## Required runs

Each phase and artifact relation needs these runs:

| Phase | In place (`verus`, `lemmascript`, `pulse-c`, `pulse-csharp`) | Model (`tla`) | Extraction (`--relation extraction`) |
| --- | --- | --- | --- |
| `--phase plan` | `spec` mutants | `spec` and `model` mutants, and `differential` | `spec` and `model` mutants, and `differential` |
| `--phase prove` | `code` mutants | `model` mutants, and `differential` | `code` mutants, and `differential` |

## Quality bars

The four mutation bars apply to every mutation run:

| Bar | Requirement |
| --- | --- |
| Mutation score | 100% of mutants that are not equivalent are killed. |
| Mutants for each run | `>= 10` for `spec`, `>= 20` for `model` or `code`, or every site when there are fewer. |
| Equivalent mutants | `<= 20%` of a run. An independent reviewer on another model family confirms each one. |
| Timeouts | `<= 10%` of a run's mutants. Otherwise, raise `--timeout`. |

The five differential bars apply to each `differential` run, which only model and extraction units need:

| Bar | Requirement |
| --- | --- |
| Generated inputs | `>= 1,000` inputs, or `>= 100` traces for a TLA+ replay. |
| Edge cases | `>= N` edge cases, where `N` is the `--tests` count, or `1` when that count is `0`. |
| Disagreements | `0` |
| Random seed | Recorded in the report. |
| Line coverage | `>= 80%` of the real code. When the language has no coverage tool, `--coverage-note` must tell why. |

The harness feeds the intent suite `T` and the divergence probes as edge cases. The gate checks only their count.

## Integrity rules and limits

A pass is strong empirical evidence, not a mathematical proof. The gate checks only mutation operators that change one place, and only the inputs that ran.

<details>
<summary>The four integrity rules</summary>

- **Fresh hashes:** Each report records the SHA-256 hashes of the changed files, the `--input` files, the manifest, and the `--source` files. Any edit makes the report stale.
- **Full runs only:** `spec-quality` refuses mutation reports that are partial, stopped, cached, or have errors.
- **File roles:** `spec` runs change only `--spec` files. `model` runs change none of them. `code` runs need `--spec`.
- **Reviewed equivalent mutants:** A claimed survivor (`--claims`) passes only when an independent reviewer confirms it as `equivalent`, with a cited command. The review (`--review`) is keyed by mutant ID and file hash.

</details>

<a id="whats-next"></a>

## Next steps

- To see how a plan shows these results, read [Read a PDD Kit plan](readable-plan.md).
- The code is in `packages/core/src/workflows/lib/` (`mutants.ts`, `spec-quality.ts`, `verdicts.ts`, `divergence-probes.ts`) and `packages/core/src/backends/spec-quality-tools.ts`. The tests are `packages/core/test/spec-quality*.test.ts` and `mutate-runs.test.ts`.
