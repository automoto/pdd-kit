# Spec quality

This page is for people who want to know how PDD Kit checks that a [spec](../../../docs/reference/glossary.md#spec) promises something real, and what the results mean. A weak spec can pass a proof and still promise nothing. For example, a postcondition of `ensures true` is always proved, and says nothing.

## Who runs the checks

You do not have to run them. Your agent runs these checks while it plans and proves:

- **While it plans,** it checks the spec: each clause must matter.
- **While it proves,** it checks the code: the proof must reject changed code.

The plan and the final report show the result. To run a check by hand, see [Run the checks by hand](#run-the-checks-by-hand).

## How the checks work

The checks use these words:

- **[SPOT](../../../docs/reference/glossary.md#spot):** A small, concrete example that the proof tool proves from the spec alone.
- **[Unit](../../../docs/reference/glossary.md#unit):** The code that one plan proves, such as a function and its helpers.
- **Mutant:** A copy of your spec, model, or code with one small change at one place, or site, such as `<` changed to `<=`. A good spec or proof rejects it.
- **Killed or survived:** A mutant is killed when a check fails on it. It survives when every check still passes. A survivor is a gap: something nothing checks.
- **Unviable:** A mutant that the backend's tool refuses to read, so no contract judges it. Its check exits `125`, the status `git bisect run` uses for a version it cannot test. An unviable mutant is neither killed nor survived, and it counts toward no score or bar.
- **Equivalent mutant:** A survivor whose change makes no observable difference. A reviewer on another model family must confirm each one. A model family is the AI models of one maker. So the reviewer is a different AI from the one that wrote the spec.
- **Intent suite (`T`):** The inputs that the plan's tests give for the unit.
- **Differential test:** PDD Kit runs your real code and a second version on the same inputs, and compares the results. The second version is a TLA+ [model](../../../docs/reference/glossary.md#model), or C that PDD Kit extracts from a Pulse rewrite. For TLA+, a replay feeds traces, which are recorded runs of your real code, into the model checker.

The following diagram shows how the checks feed one gate:

```mermaid
flowchart LR
    src["Real Code, Spec,<br/>SPOTs & Tests (T)"]:::actor --> mut["pdd-kit tool {backend}<br/>mutate<br/>Copy to --work, run the backend's check"]:::pdd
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

## Read the result

The gate gives one of three results:

| Result | Meaning | What happens next |
| --- | --- | --- |
| `PASS` | Every bar is met. | Nothing. |
| `FAIL` | A bar, a file hash, or a survivor check failed. | Your agent strengthens the spec, the proof, or the tests, and runs the checks again. |
| `PENDING REVIEW` | The only open items are survivors that your agent claims are equivalent. | Your agent asks a reviewer on another model family to check each claim, and runs the gate again with the review. The gate passes when each claim is confirmed. A claim that the reviewer rejects, or cannot settle, counts as a survivor, so the gate fails. |

A survivor tells you what is unchecked:

| Run | What changed | What a survivor means |
| --- | --- | --- |
| Spec | A spec clause | A clause that no SPOT or test checks. |
| Model | The TLA+ model, or the extracted C | Behavior that neither the differential test nor the model check or proof catches. |
| Code | The proved code | A change to the code that the proof still accepts. |

## Quality bars

A spec passes when it clears these bars. The mutation bars apply to every unit:

| Bar | Requirement |
| --- | --- |
| Mutation score | 100% of the judged mutants that are not equivalent are killed. |
| Mutants for each run | 10 or more judged mutants for a spec, 20 or more for a model or code, or every site that can be judged when there are fewer. At most half may be unviable. |
| Equivalent mutants | 20% or less of a run, each confirmed by a reviewer. |
| Timeouts | 10% or less of a run's mutants. |

The differential bars apply only to a unit with a TLA+ model or extracted C:

| Bar | Requirement |
| --- | --- |
| Generated inputs | 1,000 or more, or 100 or more traces for a TLA+ replay. |
| Edge cases | At least as many as the inputs of the intent suite `T`, and one or more. |
| Disagreements | 0. |
| Random seed | Recorded, so the run can repeat. |
| Line coverage | 80% or more of the real code. When the language has no coverage tool, the run must say why. |

A pass is strong evidence, not a mathematical proof: it checks only small one-place changes, and only the inputs that ran.

`mutate` never changes a string's text outside a spec, so a file whose only code is fixed strings has no site to mutate. A rule that returns a fixed shell line is one example. `spec-quality` refuses such a file's `code` run with "no site to mutate", and nothing waives that refusal.

The unit's evidence is then its `spec` run and hand-written code mutants that adversarial reviewers record. Each hand-written mutant changes the text to other valid text: for example, it changes one character, swaps two lines, or drops one. Each mutant must be killed. List the refusal and the hand-written mutants in the pull request.

## Run the checks by hand

Each backend has the same three commands: `mutate`, `differential`, and `spec-quality`. Run them from your project's root folder. They need the `pdd-kit` command, which the [installer](../../../docs/reference/glossary.md#the-installer) adds.

<details>
<summary>Commands, placeholders, and exit codes</summary>

Each backend has the same three commands. For every option, run `pdd-kit tool BACKEND TOOL --help`:

```bash
pdd-kit tool BACKEND mutate --kind {spec|model|code} \
  --work WORK_DIR --out REPORT_FILE [--check 'COMMAND'] [--input FILE]... \
  [--timeout SECONDS] [--jobs COUNT] [--sample COUNT | --budget SECONDS] FILE...

pdd-kit tool BACKEND differential CROSSCHECK_DIR --out REPORT_FILE \
  [--seed SEED] [--cases COUNT] [--timeout SECONDS]

pdd-kit tool BACKEND spec-quality --unit UNIT --report REPORT_FILE... \
  [--phase {plan|prove}] [--relation {in-place|model|extraction}] \
  [--source FILE]... [--spec FILE]... [--spot FILE]... \
  [--proof FILE]... [--tests COUNT] [--coverage-note TEXT] \
  [--claims CLAIMS_FILE] [--review REVIEW_FILE]...
```

Replace the following:

- `BACKEND`: `verus`, `lemmascript`, `pulse-c`, `pulse-csharp`, or `tla`.
- `TOOL`: `mutate`, `differential`, or `spec-quality`.
- `COMMAND`: A command of your own that checks each mutant, in place of the backend's own check. It must exit `0` on a pass, `125` when it cannot check the mutant, and another status from `1` to `127` on a failure.
- `WORK_DIR`: A scratch folder outside your project. `mutate` copies the project there, so your checkout stays as it is.
- `REPORT_FILE`: The JSON report to write or read.
- `FILE`: A file to change, or with `--input`, a file that the check reads, so the report records its hash.
- `CROSSCHECK_DIR`: The unit's crosscheck folder, such as `models/tla/MODULE/crosscheck/`, or its `manifest.json`.
- `UNIT`: The unit's name. `SEED`, `SECONDS`, and `COUNT` are a random seed, a time limit, and a count.
- The spec file is the one that `--kind spec` changes. For Verus, it is the unit's own source file, plus `src/verus_specs.rs`. For TLA+, it is in `models/tla/<Module>/`.
- `mutate` never changes a comment or a string. In TypeScript and JavaScript, the code inside a template literal's `${…}` is code, and only the template's text is a string.
- A file can hold its own spec. Then `--kind spec` changes only that spec, and `--kind code` changes only the rest. A file holds its own spec in these places:
  - TypeScript: LemmaScript's `//@` lines.
  - C#: pal-csharp's spec attributes.
  - C: PAL's annotation macros, such as `_requires`, `_ensures`, `_invariant` and `_ghost_stmt`. `mutate` reads C as GNU C and C23 do, without trigraphs. In strict pre-C23 ISO C (such as `-std=c11`), a trailing `??/` continues a comment for the compiler, but not for `mutate`.
  - Rust: for Verus, `--kind spec` changes only the contract, and neither kind changes the proof.
    - Contract (`--kind spec`): promise clauses (such as `requires`, `ensures`, `recommends`, and loop invariants), whole spec functions, proof function signatures, `#[verus_spec]` contract clauses, and state machine macros.
    - Proof (unchanged by either kind): proof blocks, `proof!` macros, proof function bodies, ghost `assert`, `assert forall`, `assume`, and `let`, `Ghost(…)`, and `Tracked(…)`. Outside a spec function, this also covers `decreases` (with `when` and `via`), provers such as `by (nonlinear_arith)`, and `with` ghost parameters. A survivor in the proof shows only that a hint was not needed, not that a contract is weak.

  In any other file, a `//@` line is a comment and a spec-like attribute string is a string, so neither kind changes it.
- Each backend's own check exits `125` when its tool refuses the mutated files:
  - `pulse-c`: PAL writes a `diagnostics.json` other than `{}`.
  - `pulse-csharp`: `palcs` fails with an exit status from `1` to `125`.
  - `lemmascript`: `lsc gen` fails with an exit status from `1` to `125`.
  - `tla`: TLC cannot read a spec or configuration (exit `150` or `151`), and no configuration fails a property.
  - `verus`: cargo or rustc refuses the crate: the run fails, and no verification result counts an error.
- `--tests COUNT`: The number of inputs in the intent suite `T`, which the differential edge cases must reach. `--coverage-note TEXT`: Why the language has no line-coverage tool.
- `CLAIMS_FILE` and `REVIEW_FILE`: The JSON files of equivalence claims and of the reviewer's answers.

Without `--check`, `mutate` checks each file's mutants with the backend's own command for that file, the one that `pdd-kit tool BACKEND knowledge FILE` names. For `--kind code`, that is the prove command, as after the proof. A SPOT pins a contract and never the code, so a code run leaves out the SPOTs that `--input` names. The prove command still verifies the SPOTs that it finds itself, as the CI step does. For `--kind spec` or `--kind model`, it is the check, as while planning, which verifies the SPOTs too. Each reads the contracts.

For Verus, after the check passes, `mutate` enables each refuted SPOT alone and requires Verus to reject it inside that SPOT. For LemmaScript, `mutate` turns each refuted SPOT's `//@ skip` off, and Lean must not prove it, as the trust gate checks. So a spec mutant that lets a refuted SPOT verify is killed.

For LemmaScript, before the refuted SPOTs, `mutate` also runs the clause check on each unit file. It reads the file's `//@` clauses with the pinned `lsc`, as CI's clause check does, and the faithful subset must admit every read. Lean reads an element past an array's end as the type's default, so a spec mutant that loosens the bound before a read can still prove. The clause check refuses that read, and the mutant is killed there. The report's `check` names the step, and its output names each refused read (`UNFAITHFUL file:line`).

A plain build or test run, such as `cargo test`, builds the code without them, so a contract's mutant passes it and survives. For example, this command changes the spec clauses in `src/lib.rs`, one mutant at a time. It checks each mutant with Verus's own check, which verifies the crate with its test targets, where the SPOTs in `tests/spots.rs` are. `--input` records the hash of that file:

```bash
pdd-kit tool verus mutate --kind spec \
  --work /tmp/mut-work --out /tmp/mut-spec.json \
  --input tests/spots.rs src/lib.rs
```

To check each mutant with a command of your own, pass it with `--check`, such as `--check 'cargo verus verify --test spots'`, which verifies only the SPOT target. With `--check`, `--cwd DIR` runs it in a folder of the project.

PAL and palcs compile only the files they are given. So for pulse-c and pulse-csharp, one command covers the unit's sources, while the files that you do not change stay as they are.

For pulse-c, those are the files you change and the `--input` files that are neither a test nor a SPOT. They also include the tracked C files that include a header you change. A header you change that none of these files or the SPOTs reads stops the check. That check compiles each file as PAL does, with the flags of its nearest `compile_commands.json` or `compile_flags.txt`, which it reads with Node.js. PAL translates none of a file that a `compile_commands.json` command names other than by its absolute path, so such a command stops the check.

For pulse-csharp, they are the files that the unit's `.csproj` compiles, which `dotnet msbuild` lists in the project's folder. There, the project's `global.json` picks the SDK, as for its own build, and `mutate` prints that SDK's version. That `dotnet` comes from `PATH` and must have the pinned .NET SDK.

Only the SPOTs catch a spec mutant that weakens a contract. So the check of pulse-c and pulse-csharp also verifies the unit's SPOTs, as their CI step translates them. The SPOTs are the files with `pdd_spot` among the `--input` files, pulse-c's tracked C files, and the files of pulse-csharp's project. PAL translates each SPOT alone, with the library's headers and without its spec header. The palcs run takes the SPOTs with the project's files.

The output starts with the summary:

```text
MUTATION spec: 24 mutants of 24 sites, 24 killed, 0 survived; score 100% ...
```

Each report is a JSON file. In `mutate`'s report, each mutant has its `file`, `line`, `before` and `after` text, and an `outcome`: `killed`, `survived`, `unviable`, `timeout`, or `error`. To kill a survivor, add a SPOT or a contract that the changed code breaks.

`--sample` and `--budget` stop at the first survivor, for fast iteration. The gate reads only a full run, so run the full set once before `spec-quality`. Any edit to a file in a report makes the report stale. The gate also refuses a report from an earlier PDD Kit, which counted an unviable mutant as killed, so run `mutate` again.

The exit codes of `spec-quality` are `0` for `PASS`, `1` for `FAIL`, `2` for a usage error, and `3` for `PENDING REVIEW`. `mutate` and `differential` exit `0` when they ran and printed their summary, `1` when they could not complete, and `2` for a usage error. `mutate` also exits `1` when the check fails on the unchanged files.

The claims file lists each claimed survivor, as `[{"id": "...", "reason": "..."}]`. The review file holds one decision for each claim: `equivalent`, `distinguishable` with the input that tells them apart, or `unsure`. It cites each command that the reviewer ran.

</details>

To see how the checks work inside PDD Kit, see [Backend internals](../../../docs/agent-guides/backends.md#spec-quality-internals).
