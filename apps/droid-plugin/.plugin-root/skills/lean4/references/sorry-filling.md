# Fill a sorry

Use this reference to replace the `sorry` placeholders in a Lean 4 file with proofs, one at a time. It gives the
workflow, how to generate and test candidates, and when to stop and report a blocker instead.

## Workflow

Fill each `sorry` in these steps:

1. **Read the context.** Run `lean_goal(file, line)` first, then read the surrounding code.
2. **Search Mathlib first.** Most proofs already exist.
3. **Write two or three candidate proofs.**
4. **Test the candidates before you apply one.** Use `lean_multi_attempt`, then confirm with
   `lean_diagnostic_messages(file)` that no errors remain.
5. **Apply the shortest candidate that works.**

## Use the language server first

When the Lean language server tools are available, use them in this order:

1. Understand the goal with `lean_goal(file, line)`.
2. Search Mathlib with `lean_local_search("keyword")`.
3. Test candidates with `lean_multi_attempt(file, line, snippets=[...])`.
4. Check for remaining errors and "Try this" suggestions with `lean_diagnostic_messages(file)`.
5. If the diagnostics show "Try this", turn it into a concrete edit with `lean_code_actions(file, line)`, then check
   again with `lean_diagnostic_messages(file)` after you apply it.
6. If the searches and attempts are inconclusive, get premise suggestions for `simp`, `aesop`, or `grind` with
   `lean_hammer_premise(file, line, col)`.

Never create scratch files in the repository. Choose where to experiment in this order:

1. The live file, with `lean_goal`, `lean_multi_attempt`, and `lean_diagnostic_messages`, when the question depends
   on the file's context.
2. `lean_run_code`, for an isolated experiment, rather than a temporary `.lean` file.
3. A scratch file in `/tmp`, only when `lean_run_code` is unavailable or not enough and the experiment shouldn't
   touch the live file.

Without the language server, find the sorries with `grep -rn --include='*.lean' -w sorry .` (or `rg`, if it's
installed), and check a file from the
project root with `lake env lean FILE_PATH`, where `FILE_PATH` is the file's path.

Log which approach worked for each `sorry`.

## Work through many sorries

With 10 or more sorries, it's easy to get lost working on all of them at once. Work on one at a time instead:

1. List every `sorry` in the project, and add each as its own item to your to-do list.
2. Fill the first `sorry`. Don't move on to another until this one is filled.
3. Check that the file compiles. From the project root, run:

   ```bash
   lake env lean FILE_PATH
   ```

   Replace `FILE_PATH` with the file's path. This check elaborates the file against the `.olean` files already
   built for its imports and doesn't rebuild them. If you edited an imported module in this session, rebuild it
   first (`lake build My.Changed.Module`); otherwise the check can pass code that fails to build.
4. Go back to step 2 with the next `sorry` on the list.

## Search strategies

**By name pattern:** `lean_local_search("continuous compact")`, or
`grep -rn 'theorem .*continuous.*compact' .lake/packages/mathlib/Mathlib`.

**By description or type:** `lean_leansearch("property description")`, `lean_loogle("?a → ?b → _")`, `lean_leanfinder("goal or query")`.

**From the goal:** `exact?` or `apply?` at the `sorry`.

**For tactic suggestions,** see [tactic patterns](tactic-patterns.md), which recommends tactics by goal shape.

## Common kinds of sorry

The following table lists the usual kinds, most common first, with the fix for each:

| Kind | How common | Fix |
|---|---|---|
| The lemma is in Mathlib but wasn't searched for | Most common | Search thoroughly and apply the existing lemma. |
| It needs the right tactic | Common | Try `rfl`, `simp`, `ring`, or domain automation. |
| An intermediate step is missing | Less common | Add a `have` with the connecting lemma. |
| The proof is structurally complex | Rare | Break it into smaller sorries with a clear strategy. |
| It needs a new lemma | Very rare | Extract a helper lemma and prove it separately. |

## Generate candidates

Write two or three candidates of different kinds. In these samples, ALL_CAPS names stand for what you fill in:
`MATHLIB_LEMMA`, `LEMMA_1`, and `LEMMA_2` for lemma names, `ARG_1` and `ARG_2` for their arguments, and `PREMISE_1` to
`PREMISE_3` for the premises `lean_hammer_premise` suggests. A direct candidate applies a Mathlib lemma:

```lean
exact MATHLIB_LEMMA ARG_1 ARG_2
```

A tactic candidate builds the proof step by step:

```lean
intro x
have h1 := LEMMA_1 x
simp [h1]
apply LEMMA_2
```

An automation candidate hands the lemmas to `simp`:

```lean
simp [LEMMA_1, LEMMA_2, *]
```

A premise-based candidate uses the premises `lean_hammer_premise` suggests:

```lean
simp only [PREMISE_1, PREMISE_2, PREMISE_3]
-- or: grind [PREMISE_1, PREMISE_2]
-- or: aesop
```

## Tactics by goal pattern

The following table gives the first tactic to try for each goal shape:

| Goal pattern | Primary tactic | Reason |
|--------------|----------------|---------|
| `⊢ a = b` | `rfl`, `simp`, `ring` | Equality |
| `⊢ ∀ x, P x` | `intro x` | Universal |
| `⊢ ∃ x, P x` | `refine ⟨witness, ?_⟩` | Existential |
| `⊢ A → B` | `intro h` | Implication |
| `⊢ A ∧ B` | `constructor` | Conjunction |
| `⊢ A ∨ B` | `left`/`right` | Disjunction |
| `⊢ a ≤ b` | `linarith`, `omega` | Inequality |

## Test candidates

With the language server, which is the preferred way, test every candidate in one call. Replace `FILE_PATH` with the
file's path, `LINE` with the line of the `sorry`, and `CANDIDATE_A` to `CANDIDATE_C` with each candidate's code:

```
lean_multi_attempt(
  file = "FILE_PATH",
  line = LINE,
  snippets = [
    "CANDIDATE_A",
    "CANDIDATE_B",
    "CANDIDATE_C"
  ]
)
```

Without the language server, test the candidates one at a time:

1. Apply a candidate.
2. From the Lake project root, run `lake env lean FILE_PATH`, where `FILE_PATH` is the file's path.
3. If it fails, go back to step 1 with the next candidate.

## Common errors

The following table gives the usual fixes for each error:

| Error | Fixes |
|---|---|
| Type mismatch | Add a coercion such as `(x : ℝ)` or `↑x`; try another form of the lemma; check the implicit arguments. |
| Tactic failure | Add specific lemmas, as in `simp [lemma1, lemma2]`; try manual steps instead of automation; check which hypotheses are available. |
| Missing import | Add the import the search results name, and check it with `#check LemmaName`. |

## Best practices

### Check compilation before you move on

The language server tools can show success when problems remain. After a sequence of changes, and before you
move on to something else, check at each of these levels:

- After each edit: `lean_diagnostic_messages(file)`.
- For the file: `lake env lean FILE_PATH`, run from the project root.
- For the project: `lake build`, at a checkpoint or at the end only.

These checks catch problems the per-edit check can miss. Follow Mathlib's 100-character line width: don't wrap
a line at 80 characters when it fits within 100.

### Fetch the cache after a clean or in a new worktree

If you run `lake clean`, or start from a fresh clone or worktree, fetch the cache before the first full build. In a
project that depends on Mathlib, run Mathlib's cache tool:

```bash
lake exe cache get
```

Run `lake --help` to see whether your Lake also has a `lake cache` command of its own; a Mathlib project needs
`lake exe cache get`.
Otherwise you might recompile large dependencies from scratch.

Do this in the current worktree. Don't symlink another worktree's `.lake/build`: separate worktrees can be on
different commits and keep separate local build directories.

### Do and don't

Do these things:

- Search Mathlib exhaustively before you prove a lemma.
- Test every candidate you can.
- Use the shortest proof that works.
- Check with `lean_diagnostic_messages(file)` after each edit, and with `lake env lean FILE_PATH` from the
  project root for the file. After you edit an imported module, rebuild it first.
- Add the imports a proof needs.

Don't do these things:

- Skip the Mathlib search.
- Apply a candidate without testing it.
- Use a complex proof when a simple one works.
- Forget imports.
- Leave a `sorry` you can't fill without a note on what you tried.

## Triage a blocked goal

When one goal or tactic dead end resists the candidate workflow above, run this short loop before you escalate.
It's a decision process, not a tactic catalog: the tactic cascades are in the skill's automation tactics and the
[tactics reference](tactics-reference.md).

1. **Make the blocker concrete.** Inspect the exact goal and diagnostics (`lean_goal`, `lean_term_goal`, `lean_hover_info`, `lean_diagnostic_messages`). If you cannot justify the next tactic from the goal state, inspect more instead of guessing.
2. **Classify the blocker** before you try anything. It's one of these:
   - definitional equality or simplification;
   - a missing `intro`, `constructor`, or `cases` step;
   - a missing rewrite;
   - arithmetic or inequalities;
   - a missing library lemma;
   - a typeclass, coercion, or elaboration problem (see [common compilation errors](compilation-errors.md));
   - a proof too large, which needs a helper lemma (see [proof simplification](proof-simplification.md)).
3. **Test at most 3 low-cost candidates** with `lean_multi_attempt`, chosen for the blocker class — including [suggestion tactics](tactics-reference.md#suggestion-tactics) (`exact?`, `apply?`, `rw?`, `simp?`, `try?`; `hint` when `Mathlib.Tactic.Hint` or the umbrella `Mathlib` module is imported). A suggestion-tactic result is only a probe until its explicit suggested code is installed and reverified.
4. **Search before adding structure.** When direct attempts stall, use the search ladder above rather than piling on tactics or new `have` scaffolding.
5. **If the same blocker repeats, stop guessing.** Report the goal, what you tried and why each failed, rather than continuing.

As a working heuristic, 2–3 failed direct attempts on the same blocker means switch strategy — change class, search, or restructure.

Suggestion tactics are discovery tools: replace their output with explicit proof code and re-run diagnostics before considering the goal solved.

When the problem is the proof's shape rather than the next tactic, change the structure: shrink the goal with `have`, `suffices`, or `refine`; normalize one side before you search for the key rewrite; destructure hypotheses early; or extract a helper lemma (see [proof simplification](proof-simplification.md)).

## When to escalate

Stop and escalate in any of these cases:

- All three candidates fail with the same error.
- The goal needs domain knowledge you don't have.
- The fix needs refactoring across several files.
- Foundational lemmas are missing.
- You've spent more than 15 minutes on one `sorry`.

To escalate, do one of these:

- Break the `sorry` into smaller ones.
- Extract a helper lemma.
- Leave a `TODO` that states the strategy.

If the statement might be false, take these steps:

1. Try small values first, with `#eval` or `decide` on small instances.
2. If you find a counterexample, prove it in Lean beside the original (`theorem T_false : ¬ … := by …`), and
   leave the original statement and its `sorry` alone.
3. Propose the corrected statement to the person: changing a statement is their decision.

## Output size limits

On the fast path, keep to these limits:

- At most three candidates per `sorry`.
- At most 80 lines in each diff.
- If none of the three compiles, skip it and continue, or report the blocker.
