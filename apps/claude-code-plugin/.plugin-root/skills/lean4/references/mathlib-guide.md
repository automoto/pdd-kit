# Mathlib integration guide

Use this reference to find and import lemmas in a Lake project that depends on Mathlib. Check each
import in that project: module paths can differ across Mathlib versions. For Mathlib's style conventions, see
[Mathlib style](mathlib-style.md).

In the code samples, `...` marks code the example leaves out, such as the rest of a proof or a statement; most samples are fragments of a larger proof, not files that compile alone.

## Search before you prove

Search the project's Mathlib checkout for an existing lemma before you write a new proof: proving something
Mathlib already has can take hours, and a thorough search seldom does.

## Workflow

Find a lemma in these steps:

1. Work out what you need mathematically.
2. Identify the keywords and the type signature.
3. Search with several strategies: the file organization (`ls`, `find`), keywords (`grep`), and naming
   conventions (`grep` with patterns).
4. Read the candidate files.
5. Check the lemma with `#check`.
6. Import it and use it.
7. If you didn't find it, search with other phrasings.
8. If you still didn't find it, prove it yourself, and consider contributing it.

## Find existing lemmas

### Search in the editor

In VS Code with the Lean extension, a person can search by symbol name with Ctrl+T (Cmd+T on a Mac). An agent
has no such search; it uses the tactics below or the command line.

In a proof, these tactics suggest lemmas. In the following example, `goal` stands for the proposition you're
proving:

```lean
example : goal := by
  exact?  -- Suggests mathlib lemmas that directly prove the goal
  apply?  -- Suggests lemmas that could apply
  rw?     -- Suggests rewrite lemmas
```

### Search from the command line

These commands search the Mathlib checkout:

```bash
# Find files containing specific patterns
find .lake/packages/mathlib -name "*.lean" -exec grep -l "pattern1\|pattern2" {} \; | head -10

# Search with line numbers (for using Read tool)
grep -n "lemma.*keyword" path/to/file.lean | head -15

# Case-insensitive search
grep -in "keyword" path/to/file.lean

# Search for theorem OR lemma definitions
grep -n "theorem\|lemma" path/to/file.lean | grep "keyword"
```

For example, to find the theorem that a continuous image of a compact set is compact, search your Mathlib checkout:

```bash
rg -n 'theorem IsCompact\.image' .lake/packages/mathlib/Mathlib/Topology
```

Use the returned file to find the module name. Check the theorem in Lean:

```lean
import Mathlib.Topology.Compactness.Compact

#check IsCompact.image
```

## Search strategies

### Strategy 1: search by keyword

Search with the domain's keywords:

```bash
# Measure theory: measure, integrable, measurable, ae (almost everywhere)
find .lake/packages/mathlib -name "*.lean" -exec grep -l "integrable.*measurable" {} \;

# Topology: continuous, compact, open, closed
find .lake/packages/mathlib -name "*.lean" -exec grep -l "continuous.*compact" {} \;

# Algebra: ring, ideal, homomorphism
find .lake/packages/mathlib -name "*.lean" -exec grep -l "ring.*ideal" {} \;
```

Include alternative spellings:

```bash
# Sometimes capitalized, sometimes not
grep -i "KEYWORD" file.lean  # Case-insensitive

# Sometimes abbreviated
# "probability measure" might be "probMeasure" or "IsProbabilityMeasure"
grep "prob.*[Mm]easure\|[Mm]easure.*prob" file.lean
```

### Strategy 2: search by type

Search for the operation the type signature describes:

```bash
# Looking for: (α → β) → (List α → List β)
# Search for "map" in List files
grep -n "map" .lake/packages/mathlib/Mathlib/Data/List/Basic.lean
```

Use pattern matching:

```bash
# Find all lemmas about indicators
rg -n 'lemma.*indicator' .lake/packages/mathlib/Mathlib/MeasureTheory
```

### Strategy 3: search by type signature with Loogle

Use this strategy when you know which types go in and out but not the exact name. Loogle's type pattern search
takes `?a` and `?b` as type variables, so you can search by function signature.

These type patterns find the lemmas named in their comments:

```bash
# Find map function on lists: (?a -> ?b) -> List ?a -> List ?b
# Returns: List.map, List.mapIdx, etc.

# Find function composition: (?a -> ?b) -> (?b -> ?c) -> ?a -> ?c
# Returns: Function.comp and related

# Find property transformers: Continuous ?f -> Measurable ?f
# Finds lemmas about continuity implying measurability
```

A type pattern uses this syntax:

- `?a`, `?b`, `?c`: type variables, which match any type.
- `_`: a wildcard for any term.
- `->`: the function arrow.
- `|-`: the turnstile, for conclusions.

Pass a query to the `lean_loogle` tool when your agent has the `lean-lsp` server. Otherwise, ask Loogle's web
service from the shell:

```bash
curl -s --get --data-urlencode "q=QUERY" https://loogle.lean-lang.org/json
```

Replace `QUERY` with the pattern. The JSON answer lists the matching declarations in `hits`, each with its `name`
and `type`.

These queries work well:

```text
# Unknown: What's the function to transform lists?
# Known: Takes (a -> b) and List a, returns List b
(?a -> ?b) -> List ?a -> List ?b
# Result: List.map ✅

# Unknown: How to compose measurable functions?
# Known: Two measurable functions compose
Measurable ?f -> Measurable ?g -> Measurable (?g ∘ ?f)
# Result: Measurable.comp ✅

# Unknown: What proves probability measures preserve properties?
# Known: Need statement about IsProbabilityMeasure and maps
MeasureTheory.IsProbabilityMeasure (MeasureTheory.Measure.map _ _)
# Result: Specific pushforward preservation lemmas ✅
```

Pass a fully qualified name, such as `MeasureTheory.Measure.map`, to Loogle to search by a
constant. Pass a quoted string to search for part of a name. In type patterns, use fully qualified
names where needed. The search doesn't use the open namespaces from your Lean file.

Choose the search by what you know:

```
Know what you're looking for?
├─ Know exact name? → Use grep or lean_local_search
├─ Know concept/description? → Use leansearch (natural language)
└─ Know input/output types? → Use loogle (type patterns) ✅
```

### Strategy 4: search by naming convention

Mathlib follows consistent naming conventions, which help with `grep` but not with Loogle. An implication is
named `conclusion_of_hypothesis`:

```lean
#check continuous_def
#check Function.LeftInverse.injective
```

An equivalence is named `property_iff_characterization`:

```lean
#check Function.injective_iff_hasLeftInverse
#check isCompact_iff_finite_subcover
```

A property is named `structure_property_property`:

```lean
#check IsCompact.image
#check Measurable.comp
```

A combination is named `operation_structure_structure`:

```lean
add_comm                       -- Addition is commutative
mul_assoc                      -- Multiplication is associative
integral_add                   -- Integral is additive
```

Search with these patterns using `grep`, not Loogle:

```bash
# Looking for: "conditional expectation of sum equals sum of conditional expectations"
# Convention: "condExp_add" or "add_condExp"
grep -n "condExp.*add\|add.*condExp" .lake/packages/mathlib/Mathlib/MeasureTheory/**/*.lean

# Looking for: "measure of union"
# Convention: "measure_union"
grep -n "measure_union" .lake/packages/mathlib/Mathlib/MeasureTheory/**/*.lean
```

### Strategy 5: search by file organization

Mathlib is organized hierarchically:

```
Mathlib/
├── Algebra/
│   ├── Ring/          -- Ring theory
│   ├── Group/         -- Group theory
│   └── Field/         -- Field theory
├── Topology/
│   ├── Compactness/
│   └── MetricSpace/
├── Analysis/
│   ├── Calculus/
│   └── SpecialFunctions/
├── MeasureTheory/
│   ├── Measure/       -- Measures
│   ├── Integral/      -- Integration
│   └── Function/
│       └── ConditionalExpectation/
├── Probability/
│   ├── Independence/
│   ├── ProbabilityMassFunction/
│   └── ConditionalProbability.lean
└── Data/
    ├── List/          -- Lists
    ├── Finset/        -- Finite sets
    └── Real/          -- Real numbers
```

Navigate by topic:

```bash
# For measure theory lemmas:
ls .lake/packages/mathlib/Mathlib/MeasureTheory/

# For conditional expectation specifically:
ls .lake/packages/mathlib/Mathlib/MeasureTheory/Function/

# List the conditional-expectation modules:
ls .lake/packages/mathlib/Mathlib/MeasureTheory/Function/ConditionalExpectation/
```

## Search tips

### Use OR patterns

Search for several alternatives at once:

```bash
# Multiple alternatives
grep "pattern1\|pattern2\|pattern3" file.lean

# Example: Find continuity proofs
grep "continuous.*of\|of.*continuous" file.lean
```

### Limit the results

Cap the output so it stays readable:

```bash
# Show only first 10 results
find ... | head -10
grep ... | head -15

# This prevents overwhelming output
```

### Combine strategies

Find the file by organization, search it by keyword, then filter by naming convention:

```bash
# Step 1: Find relevant file (organization-based)
ls .lake/packages/mathlib/Mathlib/Topology/

# Step 2: Search within file (keyword-based)
rg -n -i 'compact' .lake/packages/mathlib/Mathlib/Topology/Compactness

# Step 3: Filter by naming convention
rg -n -i 'compact.*of|of.*compact' \
  .lake/packages/mathlib/Mathlib/Topology/Compactness
```

### Check related files

When you find a relevant file, look at the files beside it:

```bash
# If you find a relevant file, check nearby files
ls -la $(dirname path/to/relevant/file.lean)

# Example:
ls -la .lake/packages/mathlib/Mathlib/MeasureTheory/Function/
# For conditional expectation, open the directory of that name.
```

### Check what you found with `#check`

Confirm that the lemma says what you think:

```lean
-- Verify the lemma does what you think
#check IsCompact.image
-- Output shows full type signature

-- Check with all implicit arguments visible
#check @IsCompact.image
-- Shows what you need to provide
```

## Import correctly

### New files and generated root imports

New files in mathlib repos start with the copyright header, then `module`, then
grouped `public import` / `import` blocks, then the module docstring, then a
`public section` opening the exported scope (declarations in a `module` are
private by default) — see the canonical header template in
[Mathlib style](mathlib-style.md#1-file-header-copyright-module-and-imports).
After adding or renaming files, regenerate the root-import files (e.g.
`Mathlib.lean`) with `lake exe mk_all`. The import snippets in this guide teach
*which* imports to select, not header visibility; in mathlib files those lines
take the `public import` / `import` form after `module`.

Mathlib CI enforces this with `lake exe mk_all --check`: run it before a build
whenever work aimed at upstream mathlib adds, renames, or deletes a `.lean` file
under `Mathlib/`.

### Prefer specific imports

To limit imports to the parts you use, select specific modules:

```lean
import Mathlib.Basic.Real.Basic
import Mathlib.Topology.MetricSpace.Basic
import Mathlib.MeasureTheory.Integral.Lebesgue.Basic
```

`import Mathlib` imports the root module rather than a specific part.

### Import order

Add each needed import at the top of the file. Follow the project's import grouping. In this example,
`MyProject.Utils` is a placeholder for a module provided by your project:

```lean
import Mathlib.Basic.Real.Basic
import Mathlib.Topology.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring
import MyProject.Utils
```

### Common imports by domain

Analysis usually needs these imports:

```lean
import Mathlib.Analysis.Calculus.Deriv.Basic
import Mathlib.Analysis.SpecialFunctions.Exp
import Mathlib.Topology.MetricSpace.Basic
```

Measure theory usually needs these:

```lean
import Mathlib.MeasureTheory.Measure.MeasureSpace
import Mathlib.MeasureTheory.Integral.Lebesgue.Basic
import Mathlib.MeasureTheory.Function.ConditionalExpectation.Basic
```

Probability usually needs these:

```lean
import Mathlib.Probability.ProbabilityMassFunction.Basic
import Mathlib.Probability.Independence.Basic
import Mathlib.Probability.ConditionalProbability
```

Algebra usually needs these:

```lean
import Mathlib.Algebra.Ring.Basic
import Mathlib.Algebra.Field.Basic
import Mathlib.RingTheory.Ideal.Basic
```

Topology usually needs these:

```lean
import Mathlib.Topology.Basic
import Mathlib.Topology.Compactness.Compact
import Mathlib.Topology.ContinuousMap.Basic
```

### Missing tactic imports

When Lean reports `unknown tactic` for `ring`, check whether you imported the relevant tactic module:

```lean
import Mathlib.Tactic.Ring          -- ring, ring_nf
import Mathlib.Tactic.Linarith      -- linarith, nlinarith
import Mathlib.Tactic.FieldSimp     -- field_simp
import Mathlib.Tactic.Continuity    -- continuity
import Mathlib.Tactic.Measurability -- measurability
import Mathlib.Tactic.Positivity    -- positivity
import Mathlib.Tactic.FunProp       -- fun_prop
```

## Check that a lemma works

### Quick checks

Check its type, try to apply it, and show its implicit arguments:

```lean
-- 1. Check type
#check my_lemma
-- Output: my_lemma : ∀ x, P x → Q x

-- 2. Try to apply
example (h : P x) : Q x := by
  exact my_lemma h

-- 3. Check with all implicit args
#check @my_lemma
-- Shows what needs to be provided
```

### Test it in isolation

Try the lemma in a separate example. In the following example, `goal` stands for the proposition you're testing:

```lean
-- Create a test example
example : goal := by
  have h := my_lemma  -- See if it compiles
  sorry

-- If it works here, use in main proof
```

## When Mathlib doesn't have it

### Before you give up

Try these steps first:

1. **Try other phrasings,** such as "compact preimage continuous" for "continuous preimage compact", or "sum
   integral" for "integral sum".
2. **Check whether it's a special case.** Mathlib might have a more general version; check the class hierarchy,
   such as `Continuous` and `ContinuousOn`.
3. **Look for building blocks.** Mathlib might have pieces you can combine. Search for the operation first:
   `condExp_indicator` states a result for an indicator function.
4. **Ask on the [Lean Zulip](https://leanprover.zulipchat.com/),** for example "Is there a lemma for X?"

### If it's truly missing

Prove it yourself, and mark the helper so it can move to Mathlib later:

```lean
-- Clearly mark as needing mathlib
-- TODO: Should be in mathlib, check if there's a PR
lemma my_helper_should_be_in_mathlib : ... := by
  sorry
```

## Name your own lemmas in Mathlib style

Follow Mathlib's conventions, so a lemma can become a Mathlib contribution later:

```lean
-- ✅ Good names
lemma integrable_of_bounded_measurable : ...  -- Conclusion of hypotheses
lemma measure_union_le : ...                  -- Clear action
lemma condExp_add : ...                       -- Operation on structure

-- ❌ Bad names
lemma my_helper_1 : ...                       -- Meaningless
lemma the_thing_I_need : ...                  -- Not descriptive
lemma authors_lemma : ...                      -- Not about content
```
