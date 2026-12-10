---
description: >
  The PAL annotation language for proving C with F* and Pulse: which annotation (_array, _out,
  _nullable, _plain...), struct _refine invariants, loop _invariant and break, _ghost_stmt and
  _include_pulse helpers, existentials, and tracing an F* error in PAL's generated Func_*.fst back to
  the C. Use for how to write or fix a PAL annotation or why a PAL proof is stuck; pulse-c holds
  pdd-kit's C workflow.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/pal
    upstream-path: doc/skill.md
    upstream-commit: 124d56f895fe5c09529c577e8b3ae87fe8aa7603
    pdd-kit-changes: Upstream's downstream build layout (build/pal-core, scripts/, Helpers_*.fst) replaced by pdd-kit's in-place layout; idioms condensed, stuck-proof detail moved to references/stuck-proofs.md; description names the annotations; notes the known PAL bug on an array field indexed by another field.
name: pal-proving
---

# Proving C with PAL, F* and Pulse

PAL reads C annotated with the macros of `pal.h`, writes one Pulse module per C declaration, and F\* checks them. With
`C2PULSE` undefined every macro expands to nothing, so the same C compiles and ships unchanged. This skill is the
annotation language and the proving idioms. `pulse-c` has pdd-kit's commands (check, prove, report, survey) and its
audit; the F\* skills (`fstarverifier`, `proofdebugging`, `smtprofiling`) help at the generated-module level.

What PAL supports is checked against the installed tool: run it on a small probe, or read its source; never docs,
memory or a list. Its own `doc/pal_surface_syntax.md` (every annotation), `palow.md` (the memory model) and `test/`
(one small worked example per feature; this skill names the one for each idiom) are in the PAL checkout `pdd-kit tool pulse-c source` prints.

## Where everything goes

Everything lives in the user's C, in the project's own structure. There is no `verified/` folder, no copied "proved
core", no helper `.fst` files and no wrapper scripts.

| What | Where |
|---|---|
| A function's contract (`_requires`, `_ensures`, ownership markers) | On its prototype in the library's header, the declaration every caller includes. The definition repeats it identically or stays bare. Before you put a contract only on the definition when a prototype comes first, probe it: the installed PAL's diagnostics say whether it wants the specifications on the declaration. A function with no earlier prototype carries it on its definition. |
| Loop invariants, `_ghost_stmt`, `_assert` | In the function body, in the C file |
| `_pal_admit`, `_pal_ignore` | On the declaration in the shared header, so every file that declares the function agrees |
| Contracts of outside functions (a vendor library, libc wrappers, a driver) | Annotated prototypes in the library's `pal_specs.h`, beside its sources. PAL preincludes it (`--include`); the stock build never reads it. |
| Pulse helpers (slprops, fold/unfold ghost fns, lemmas) several files share | Text of `_include_pulse(<Lib>_Helpers, ...)` in `pal_specs.h` |
| A helper only one function uses | `_include_pulse(...)` in that C file |
| `pal.h` | `#include "pal.h"` in each annotated header; a C file gets it through that header. A copy of PAL's own `pal.h`, from the checkout pdd-kit builds, is committed beside the header that includes it (setup copies it; never write your own). A C file in another folder that also includes `"pal.h"` itself reads the checkout's copy as well, and PAL stops at a redefinition (`redefinition of '__pal_c_assert'`) |
| SPOTs (proof tests) | Functions in the project's existing C test file, marked `// pdd_spot:` (see **SPOTs**) |

`_include_pulse(Mod, text)` doesn't read a file: PAL writes `text` out verbatim as module `Mod` next to the modules it
generates, so the helper is part of the C sources and travels with them. The text can `open` generated modules it needs
(`open Struct_container`) as long as that makes no cycle.

**Trust.** Every assumption carries a `// TRUSTED: <why>` comment directly above it: each body-less prototype in
`pal_specs.h` (PAL assumes its contract), each `_pal_admit`, any `_ghost_stmt(admit())`, `assume_` or `assume val`
meant to stay, `_inline_pulse`/`_include_pulse` text that assumes something, `main`'s `_requires` (nothing calls `main`,
so it is assumed), and an `extern` global a contract relies on. The gate counts a comment only where every C dialect gcc and
clang lex (ISO and GNU, C17 and C23) reads it as one, so a TRUSTED comment one of them reads inside a literal, such as a
raw string or the string after a multi-character constant, doesn't count. Nor does any comment after a `$`, a character
past ASCII or a universal character name directly before a raw string's `R"` or in a C23 number, since gcc and clang
versions disagree on whether an identifier or number takes it.

For example, in the spec header:

```c
/* src/pal_specs.h: verification only */
#pragma once
#include "pal.h"
#include <stdint.h>

// TRUSTED: vendor ROM routine; its datasheet says the 12-bit ADC returns a value below 4096.
uint16_t adc_sample(uint8_t channel)
    _requires(channel < 8)
    _ensures(return < 4096);
```

**SPOTs.** A SPOT calls the code at one concrete input and `assert`s the answer. Under `C2PULSE` PAL turns C's `assert`
into a checked assertion, proved from the contracts the included header declares (never the bodies); in the stock build
it is the ordinary assert the test binary runs, so call it from the test runner like any test. Include `<assert.h>`
before the annotated header: every later `#include <assert.h>` redefines `assert` as the plain one. Each SPOT has a
refuted twin, marked `// pdd_refute: <NAME>` inside `#ifdef PDD_REFUTE_<NAME>` so no build sees it; turned on for one PAL
run, it must fail to verify. The test file is translated with the library's header and not its sources, so a SPOT sees
contracts and never bodies.

For example, in the project's test file:

```c
/* tests/test_clamp.c, the project's own test file, which includes the annotated clamp.h */
// pdd_spot: a value above the range comes back as hi.
static void spot_clamp_above(void)
{
    assert(clamp(50, 0, 10) == 10);
}

#ifdef PDD_REFUTE_CLAMP_ABOVE_UNCHANGED
// pdd_refute: CLAMP_ABOVE_UNCHANGED (the contract must not let 50 come back unchanged)
static void refute_clamp_above_unchanged(void)
{
    assert(clamp(50, 0, 10) == 50);
}
#endif
```

## How to work

1. **Know the target**: memory safety only, or functional correctness too. Ask when it isn't clear.
2. **Translate first.** PAL's own `diagnostics.json` says whether it translates the code faithfully: each construct it
   can't is an error there, naming the construct and the contract or body it affects, so no contract is silently
   weakened. PAL can exit 0 with errors in that file, so read it after every run. List those errors to the user before
   proving anything. `--palow-permissive` turns them into comments in the generated F\*, which hides them, so
   pdd-kit's check, prove and survey never pass it; don't pass it either.
3. **One function at a time**, easiest first. Data structures that many functions share get their invariants (`_refine`)
   before the functions that use them.
4. **Start with the simplest spec** that is still true, then strengthen it as the proof goes through.
5. **Don't change the C.** Annotations, includes and ghost code only, unless the user asks for a code change.
6. **Stop on a tool bug.** If PAL or Pulse misbehaves, report it with a minimal C file instead of working around it.
   `references/stuck-proofs.md` lists the known ones; a change to the C that avoids one is still a code change
   (rule 5), so make it only when the person agrees.
7. **Never weaken a contract, a SPOT or a published spec to get a proof through**; report the needed change.
8. **Match the depth to the task.** Writing contracts for a plan means stating what each function promises on its
   prototype; loop invariants, helper lemmas and struct refinements belong to proving, unless a contract can't be
   stated without one.
9. **When PAL can't run here** (it isn't built yet), write the annotations, keep the stock build passing, and report
   them as unchecked, with the command that will check them. Read PAL's source or tests to settle one specific doubt;
   don't reconstruct its semantics or model the proof another way in its place: the first real run answers faster.

## Write contracts

**Pointers and arrays.** PAL treats every `T *` as one object. Mark a whole array `_array` (its length is `x._length` in
specs) and a pointer into an array owned elsewhere `_arrayptr`. A single object is owned by `T_pts_to p perm v`, an array
by `array_pts_to T_repr <elem size> (SizeT.v T_alignof) p perm s` with `s : Seq.seq T`; copy the exact spellings from a
generated `.fsti` rather than writing them from memory (`test/arrayptrs`, `test/array_test`).

**Ownership.** By default a contract requires full ownership of what each pointer parameter points at and returns it.
Override per parameter:

| Marker | Contract |
|---|---|
| `const T *x` | any permission, value unchanged |
| `_consumes T *x` | required, not returned |
| `_out T *x` | uninitialized storage required (`T_pts_to_uninit`), initialized storage returned (`test/out_param`) |
| `_nullable T *x` | `unless_null x (...)`; the body may dereference it only where a null test settled it |
| `_allocated T *x` | adds `freeable x n`, what `free` needs; with `_nullable` on a result, the shape of an allocator |
| `_plain T *x` | no ownership at all; state it yourself, for example, `_preserves(_inline_pulse(int32_t_pts_to $(q) 1.0R 0l))` |

`_preserves(p)` is `_requires(p) _ensures(p)`; `_old(e)` is `e` at entry; `return` is the result. Several `_ensures`
clauses are allowed, and C's `?:`, `&&` and field access work inside them (`test/do_while`, `test/contract_ops`):

```c
/* counter.h: the contract on the prototype, where every file that calls it sees it */
bool counter_step(struct counter *s)
    _requires(s->x >= 0 && s->x < 10)
    _ensures(s->x == _old(s->x) + 1)
    _ensures(return == (s->x < 10));
```

**Struct invariants.** Find the strongest property every function maintains; define its pure part and its ownership part
separately and combine them. Attach it with the `_refine` family (`_refine`, `_refine_always`, `_refine_uninit`,
`_refine_value`; `test/refine_typedef_pred`, `test/refine_always`). Where it goes decides where it holds:

- a pure refinement on a field (`_refine(this > 0) int32_t n;`) becomes part of the field's type: true of every value,
  and every write must prove it;
- an ownership refinement on a field (`_refine((_slprop) _inline_pulse(...)) T *f;`) can't live in a type, so PAL adds
  it to the contract of every function whose parameter or result is, or points at, the struct (a function-pointer field
  with `FnPtr.is_valid` is how a dispatch table becomes callable: `test/fnptr_spec`);
- a refinement on the struct or typedef itself is re-attached at every use of the type.

**Helper predicates.** A custom slprop either gets `[@@pulse_unfold]`/`[@@pulse_eager_unfold]` (Pulse unfolds it at use
sites) or explicit fold and unfold ghost fns. Without one, a read like `obj->Count` fails with Error 228, because the
opaque slprop hides the `struct_X_pts_to` the read needs. Auto-unfolding everything can slow the proof; unfold explicitly
where that matters:

```c
/* in pal_specs.h when several files use it; in the C file when one function does */
_include_pulse(Container_Helpers,
  open Struct_container
  let container_inv (a: ptr) (v: struct_container) (s: Seq.seq struct_elem) : slprop =
    struct_container_pts_to a 1.0R v **
    array_pts_to struct_elem_repr 16 (SizeT.v struct_elem_alignof) v.fld_Elems 1.0R s **
    pure (UInt32.v v.fld_Count <= Seq.length s /\ Seq.length s == UInt32.v v.fld_Capacity)

  ghost fn container_inv_unfold (a: ptr) (#v: struct_container) (#s: Seq.seq struct_elem)
    requires container_inv a v s
    ensures  struct_container_pts_to a 1.0R v **
             array_pts_to struct_elem_repr 16 (SizeT.v struct_elem_alignof) v.fld_Elems 1.0R s **
             pure (UInt32.v v.fld_Count <= Seq.length s /\ Seq.length s == UInt32.v v.fld_Capacity)
  { unfold (container_inv a v s) }
)
```

The matching `container_inv_fold` is the same with `requires` and `ensures` swapped and `fold`. Generated names: a
struct `X` is the record `struct_X` with one `fld_<name>` per field, `struct_X_pts_to a p v` owns its bytes, and
`struct_X_own v p o` what its pointer fields reach. Helper names show up in goals and errors, so keep them short and
descriptive.

**Readable specs.** Name constants (`MAX_FRAME`, `UINT32_MAX`) instead of writing numbers; both the C header and F\* have
them.

## Loops

A loop carries its annotations between the condition and the body:

```c
while (cond)
  _invariant(pure_or_slprop)   /* one or more */
  _ensures(pure_prop)          /* optional: what holds after the loop */
{ body }
```

- **PAL writes the ownership frame.** The generated invariant binds one existential per live local and parameter
  pointee, then adds your clauses with each C name read as its bound value. So `_live(x)` is unnecessary, and an
  `_invariant` usually needs only the pure facts: `_invariant(i <= n && acc == i * y)`.
- **Ownership PAL doesn't generate** (a range of an `_arrayptr`, your own struct invariant) goes in an slprop clause:
  `_invariant(_inline_pulse(Container_Helpers.loop_inv $(obj) $(i)))`. `` $`name `` is an existential the invariant
  should quantify (`test/arrayptrs`).
- **Relate the loop to the state at entry**: a loop that consumes something (pops, copies, counts down) needs a clause
  tying its counter to how much is left, or the postcondition can't be derived at the exit.
- **`_ensures` on a loop** is a pure fact about the exit; without a `break`, Pulse knows `!cond` there.
- **`break`** leaves while `cond` still holds. With no nested loop, PAL mirrors the locals the `_ensures` names in ghost
  references and proves it at each `break` and at the normal exit; otherwise it must follow from the invariant. The
  invariant must hold at the `break` itself: fold any helper predicate right before it. If PAL refuses a
  `break`/`continue` that would skip releasing a local declared in the body, declare that local outside the loop.
- **Fold a non-strict counter bound after the increment.** If the invariant keeps only `i <= len`, re-establish it after
  `i++`, while the strict `i < len` from the loop condition is still in scope:

```c
_ghost_stmt(fold (Helpers_X.inner_inv $(obj)));
i++;
_ghost_stmt(Helpers_X.loop_inv_fold $(obj) $(i));   /* after i++ */
```

Worked loops: `test/do_while`, `test/for_loop`, `test/break_continue`.

## Ghost code

To push a proof along you can call lemmas and ghost fns with `_ghost_stmt(...)`, add `_assert(...)`, and rewrite with
`_ghost_stmt(rewrite x as y)`.

> `_ghost_stmt` must never run effectful code. It may contain ghost fns, pure functions, ghost updates and lemmas;
> never something that writes memory, allocates or does I/O. Ghost code is erased, so using it to change program state
> is unsound, even when PAL and F\* accept it.

Inside `_inline_pulse(...)` and `_ghost_stmt(...)`, text is Pulse except for antiquotations
(`test/antiquot` exercises every form):

| Form | Means |
|---|---|
| `$(e)` | the value of C expression `e` (a pointer's value is its `ptr`); for a local, PAL reads it first |
| `$&(x)` | the address of C lvalue `x`: a local's storage, or a field's (`$&(s->len)`) |
| `$(this)` | the value being refined, inside `_refine` |
| `$type(T)`, `$field(T::f)` | the F\* type of a C type; a field accessor |
| `$unfold(T)`, `$fold(T)` | the ghost steps that split a struct into fields and join it again; rarely needed |
| `$scattered(struct T) $(p)`, `$gathered(struct T) $(p)` | tell PAL your ghost code took `*p` apart or put it back (`test/nested_scatter`) |

Pulse statement syntax inside `_ghost_stmt`: `let x = e;` (not `let x = e in`), `fold (P args)` and `unfold (P args)`
with their arguments, `rewrite p as q` (or `with v. rewrite (P v) as (Q v)`), `with x. assert P`,
`introduce exists* ... with ...`.

## When a proof is stuck

Work at the generated F\*: it is what Pulse actually checks. Translate the one C file, check the one generated module
(pulse-c prints the command), read it, find the step that fails, then write the fix back as an annotation. Never edit
generated files.

| Generated file | Holds |
|---|---|
| `Func_X.fst` / `.fsti` | the body / the contract; callers see only the `.fsti` |
| `Struct_X.fst` | the record `struct_X`, its layout, `struct_X_pts_to`, focus/unfocus and scatter/gather steps, `struct_X_own` |
| `Union_X.fst`, `Global_X.fst`, `Funcptr_X.fst` | a union's views; a global's address and value; a function-pointer wrapper |
| `Let_X.fst`, `Type_X.fst` | `_let` and `_type` declarations |
| `TranslationErrors.fst` | fails to verify if PAL reported any translation error |
| your `_include_pulse` modules | your helper text, verbatim |

Names: `var_X` is parameter `X`'s value, `loc_X` local `X`'s address (read into `tmpN_X`), `val_X`/`val_X'` the value
behind pointer parameter `X` at entry and exit, `perm_X` a `const` parameter's permission, `own_X` what its pointers
reach, `ret_X` function `X`'s result, `func_X` its Pulse `fn`.

- **Localize before you theorize.** Put `_ghost_stmt(assert pure (P));` at successive points; the first that fails is
  where your knowledge and Pulse's diverge. Split a conjunctive goal into one assert per conjunct. `_ghost_stmt(admit())`
  after a point confirms everything before it; remove every one before you claim anything.
- **Identical-looking goal and context** means implicit drift, not a missing fact: rerun F\* with `--print_full_names
  --print_implicits`.
- **A caller can't prove something about a callee's result:** fix the callee's contract, not the caller's body. Add the
  missing `_ensures` to the callee and reprove it; relax a `_requires` the callee doesn't need; back off an `_ensures`
  the callee can't establish. The callee's `.fsti` is the interface between the two proofs.
- **Slow, not failing:** suspect structure first (an opaque slprop hiding a `pts_to`, an existential keyed on the wrong
  name, a quantified invariant with a bad trigger); see `smtprofiling`.
- **Passes sometimes:** the proof is unstable; name intermediate facts, annotate equality types, make a hot slprop opaque.

`references/stuck-proofs.md` covers the recurring shapes in detail: bridging two names for one address, what PAL does
around field accesses (with the known PAL bug on `p->buf[p->i]`), `if` joins, and existentials around early returns
(Errors 228 and 339). Read it when an error names a `pts_to` that is "obviously there", a `match` on a condition, or a
witness Pulse can't find.
