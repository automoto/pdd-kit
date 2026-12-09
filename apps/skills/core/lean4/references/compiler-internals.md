# Lean compiler attributes and passes

Use this reference when you debug the Lean compiler's behavior, tune its performance attributes, or work with
its passes. It says which attribute fits, how to target specialization, and how to trace a pass.

> Lean's APIs, options, and messages change between releases: check anything here against the installed Lean with a small probe or its source (`pdd-kit tool lemmascript source`).

## Compiler attributes

### Choose an attribute

The following table says when each attribute fits and how safe it is:

| Attribute | Use when | Safety |
|-----------|----------|--------|
| `@[csimp]` | You can prove `@f = @g` and want a compiler-only replacement | Safe (proof-backed) |
| `@[implemented_by impl]` | You need an unsafe or non-definitional implementation | **Unsafe** — no equivalence check |
| `@[inline]` | Profiling shows a hot call site benefits from inlining | Safe |
| `@[macro_inline]` | Non-recursive def needs inlining at compilation start | Safe (non-recursive only) |
| `@[noinline]` | Code-size or compile-time blowup from inlining | Safe |
| `@[never_extract]` | Closed-term extraction or CSE would suppress intended effects | Safe |

**Escalation order:** Prefer algorithmic optimization first, then inlining knobs, then `@[csimp]` with proof, and `@[implemented_by]` only as a last resort.

### `@[csimp]`

Register a theorem that replaces one constant with another during compilation. The following example
proves that both constants compute the same value:

```lean
def squareSlow (n : Nat) : Nat := n * n
def squareFast (n : Nat) : Nat := n * n

@[csimp] theorem squareReplacement : @squareSlow = @squareFast := rfl
```

The theorem must meet these constraints:

- It has no parameters.
- Its statement replaces one constant with another (`@f = @g`).

A scoped or local registration lets you experiment before you make it global.

### `@[implemented_by]`

The `@[implemented_by]` attribute replaces a declaration's compiled implementation, as in this example:

```lean
unsafe def fastImpl (n : Nat) : Nat := n * n

@[implemented_by fastImpl]
def slowButCorrect (n : Nat) : Nat := n * n
```

**The compiler does not check that the implementation is equivalent to the original.** This is a trusted code boundary. Use only when `@[csimp]` cannot work (e.g., the replacement is `unsafe` or non-definitional). Keep usage rare and tested.

Keep to these constraints:

- The implementation can't be the declaration itself.
- Add runtime checks for wrapper behavior in the intended call paths.

### Inlining variants

Lean has these inlining attributes:

- `@[inline]` — inline when the compiler judges it worthwhile
- `@[inline_if_reduce]` — inline only if the result can be reduced further
- `@[always_inline]` — unconditional inlining
- `@[noinline]` — prevent inlining (useful for code-size or compile-time control)
- `@[macro_inline]` — inline at compilation start; **non-recursive functions only**

Start with default behavior. Add attributes only after finding measurable hot call sites. Re-check with focused tests rather than broad assumptions.

### `@[never_extract]`

Prevents closed-term extraction and common subexpression elimination. Use for declarations where extraction would suppress intended repeated effects. Keep usage narrow and document why.

## Specialization

### When to specialize

Two attributes control specialization:

- `@[specialize]` — mark declarations for specialization at call sites, useful for higher-order or instance-heavy parameters
- `@[nospecialize]` — block specialization where it causes code-size or compile-time blowup

Start without attributes unless profiling or traces justify changes.

### Target parameters

Target specific parameters by name or 1-indexed position:

```lean
@[specialize f g]    -- specialize on parameters f and g
@[specialize 1 3]    -- specialize on 1st and 3rd parameters
```

Without arguments, `@[specialize]` requests default behavior (specializing `fixedHO` and `fixedInst` parameters).

### Parameter classes

The LCNF specializer puts each parameter in one of these classes:

- `fixedInst` — instance-like
- `fixedHO` — higher-order function-like
- `fixedNeutral` — computationally neutral with forward dependencies
- `user` — explicitly requested via `@[specialize ...]`
- `other` — not specialized

### Diagnostics

Enable traces to see specializer decisions:

```lean
set_option trace.Compiler.specialize.info true
set_option trace.Compiler.specialize.step true
set_option trace.Compiler.specialize.candidate true
```

To change the recursion limit, set this option:

```lean
set_option compiler.maxRecSpecialize 64  -- default varies by version
```

### Common errors

The specializer reports these errors:

- An index of 0: indices start at 1.
- An index out of range, or a duplicated index or name.
- A recursive blowup when the specializer exceeds `compiler.maxRecSpecialize`.

## Compiler pipeline

You need this section only to debug the compiler itself.

### LCNF phases

LCNF runs in three phases: `base`, `mono`, and `impure`. Use phase boundaries to localize regressions.

### Compiler options

The compiler takes these options:

- `compiler.checkTypes` — type compatibility checking after each pass
- `compiler.extract_closed` — cache closed terms, evaluate at init time
- `compiler.maxRecInline` — recursion limit for `@[inline]` definitions
- `compiler.maxRecInlineIfReduce` — recursion limit for `@[inline_if_reduce]`
- `compiler.maxRecSpecialize` — recursion limit for `@[specialize]`

Adjust one option at a time and compare traces.

### Trace classes

These trace classes print the compiler's output:

```lean
set_option trace.Compiler true           -- all compiler output
set_option trace.Compiler.result true    -- final LCNF results
set_option trace.compiler.ir.result true -- final IR results
```

### PassInstaller (`cpass`)

Custom compiler passes are installed via `@[cpass]` on a `PassInstaller` declaration:

```lean
import Lean
open Lean Compiler LCNF

@[cpass] meta def myInstaller : PassInstaller :=
  PassInstaller.installAfter .mono `simp (fun p =>
    {p with name := `myWrappedPass}) (occurrence := 3)
```

Available methods: `installBefore`, `installAfter`, `replacePass`, `replaceEachOccurrence`, `installAtEnd`, `installBeforeEachOccurrence`, `installAfterEach`.

If a pass name appears more than once, count occurrences across phases. Check the installed Lean's pass
list before using the example's index.

To change a pass safely, change one at a time:

1. Capture a baseline trace with no pass changes.
2. Add one installer around one occurrence of the target pass.
3. Run again with `compiler.checkTypes` and the relevant traces.
4. Confirm the phase invariants and the pass order.
5. Widen the scope only after that.

## Common failure signatures

The following table maps each symptom to its likely cause or fix:

| Symptom | Likely cause or fix |
|---------|-------------|
| `Invalid implemented_by argument` (shows two types) | Make the replacement's type match the original. |
| "invalid 'csimp' theorem" | Theorem has parameters or is not constant replacement |
| Invalid `@[specialize ...]` | Index out of range, duplicated, or 0-based (must be 1-based) |
| Pipeline panic after pass change | Incorrect phase assumption in installer |
| `Cannot add attribute [cpass]`, `Invalid attribute scope`, or `Tried to insert pass after …` | Check whether the installer is `meta`, the attribute is global, and the phase and occurrence match the installed pass list. |

## See also

- [Lean 4 reference manual](https://lean-lang.org/doc/reference/latest/): it tracks the latest release, so check anything version-sensitive against the installed Lean
- [Performance optimization](performance-optimization.md): general performance tuning.
