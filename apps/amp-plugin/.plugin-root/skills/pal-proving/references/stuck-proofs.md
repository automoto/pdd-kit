# Stuck PAL proofs: the recurring shapes

Read the section the error points at. All examples use a dynamic-array struct `container` with `Elems` (an `_array`
pointer), `Count` and `Capacity`; helper names (`Helpers_X.obj_inv`, `loop_inv`) stand for your own `_include_pulse`
helpers.

## Contents

1. Two names for one address (bridges)
2. What PAL does around field accesses
3. `if` statements and the join
4. Existentials: early returns and disjunctive posts

## 1. Two names for one address (bridges)

Ownership predicates are keyed on the pointer *term*, so two names for the same address don't match syntactically: an
invariant carries `array_pts_to ... e 1.0R s` while the body needs `array_pts_to ... v.fld_Elems 1.0R s`. Write a ghost
step that does one `rewrite` using the pure equality, in your helpers:

```fstar
ghost fn bridge_e_to_v (#v: struct_container) (#e: ptr) (#s: Seq.seq struct_elem) (a: ptr)
  requires struct_container_pts_to a 1.0R v **
           array_pts_to struct_elem_repr 16 (SizeT.v struct_elem_alignof) e 1.0R s **
           pure (v.fld_Elems == e)
  ensures  struct_container_pts_to a 1.0R v **
           array_pts_to struct_elem_repr 16 (SizeT.v struct_elem_alignof) v.fld_Elems 1.0R s
{ rewrite (array_pts_to struct_elem_repr 16 (SizeT.v struct_elem_alignof) e 1.0R s)
       as (array_pts_to struct_elem_repr 16 (SizeT.v struct_elem_alignof) v.fld_Elems 1.0R s) }
```

A cast (`(T *)p`) is the same address under a new name: `with v. rewrite (T_pts_to $(p) 1.0R v) as (T_pts_to $(q) 1.0R
v)` moves the ownership over (`test/void_pointer`).

Don't bridge in the direction that makes Pulse *invent* a hoisted existential: that gives Error 339 ("can't infer
implicit argument"). Fold the full loop invariant directly instead; its precondition gives Pulse the names it needs.

`[@@pulse_intro]` on one of your helper lemmas makes Pulse apply it automatically, handy for a recurring bridge. Use it
sparingly: many auto-intro lemmas slow the matcher and fire where you didn't mean them to.

## 2. What PAL does around field accesses

`s->f` compiles to `focus_f` (trade the struct's points-to for the field's plus a "hole"), the read or write, and
`unfocus_f`. Writing every field of fresh storage one by one (after `malloc`, or into an `_out` parameter) is tracked
too: PAL scatters the uninitialized object, fills each field, and gathers it after the last write. You write none of
these steps.

When your own ghost code takes an object apart, tell PAL with `$scattered(struct T) $(p)` and `$gathered(struct T)
$(p)`; otherwise the next access is generated against a shape no longer in the context and fails with Error 228 naming
`struct_X_pts_to`. An `_assert(_inline_pulse(...))` naming a generated `struct_T_hole_field` selects direct field
access for that object; assert its `struct_T_pts_to` again to resume automatic focusing.

**An array field indexed by another field of the same struct** (`p->buf[p->i]`, read or write) is a known PAL bug,
reported as FStarLang/pal#547. PAL reports no diagnostic, and F\* fails the function with Error 228, `Cannot prove:
struct_s_pts_to var_p ...` with `struct_s_hole_buf` in the context. The generated code focuses `buf`, then reads `i`,
and putting `i` back needs the whole struct while `buf` is still taken out. Reading the index into a local first
verifies. The following file shows both:

```c
#include <stdint.h>
#include "pal.h"

struct s { uint8_t buf[4]; uint32_t i; };

/* F* rejects this one with Error 228. */
uint8_t get(const struct s *p) _requires(p->i < 4) { return p->buf[p->i]; }

/* This one verifies. */
uint8_t get_local(const struct s *p) _requires(p->i < 4) {
    uint32_t i = p->i;
    return p->buf[i];
}
```

The local is a change to the C, so ask the person before you make it, and say in the report that it works around this
bug. Whether the installed PAL still has the bug is what checking this file says.

## 3. `if` statements and the join

Pulse computes the state after an `if`: points-to predicates are keyed on the address, so the two arms' slprops are
matched by location and a value that differs becomes a `match` on the condition. You normally annotate nothing.

- A **pure `_ensures` on an `if`** is not emitted (it would only be a check). Put the fact in an `_assert` after the
  `if`, or in a helper's precondition.
- An **ownership `_ensures` on an `if`** is emitted, and it *is* the join. Use one when the arms establish ownership in
  different words only you can reconcile, typically a function-pointer local assigned a different callee in each arm.
  PAL adds the generated points-to for every live slot your clause doesn't mention; a slot counts as mentioned when the
  clause names its address with `$&(x)` (`$(x)` is only a read).

```c
if (use_fast)
    _ensures(_inline_pulse(
        exists* f. ptr_pts_to $&(op) 1.0R f **
                   Pulse.Lib.C.Palow.FnPtr.is_valid f true My_spec.pre My_spec.post))
{ op = fast_op; } else { op = slow_op; }
```

- A condition that is a call is fine: PAL binds the call to a name first, so Pulse can reduce the `match` in each arm.
- Error 228 with a `match cond with | true -> ... | false -> ...` visible in the context usually means *your* helper
  predicate took different arguments in the two arms. Give the arms the same shape (fold the same helper with the same
  arguments at the end of both), or state the joined state with an ownership `_ensures`.
- Tail-position `if`s (the last statement, or both arms `return`) are checked arm by arm against the function's own
  `ensures`; no join is computed.

## 4. Existentials: early returns and disjunctive posts

Pulse introduces `exists*` in a postcondition by creating unification variables and solving them. That breaks down in a
few common situations. Worked examples: `test/return_ghost`, `test/ghost_arg`.

**Disjunctive post with an early `return NULL`.** With a post like `exists* val_post. (if is_null ret then sl_failure
else sl_success) ** ...`, a `return NULL` inside a nested branch leaves Pulse unable to reduce `if is_null null then A
else B` to `A` while `val_post` is still a unification variable. Introduce the existential with the failure witness
before returning:

```c
_ghost_stmt(introduce exists* (val_post: Helpers_X.obj_spec).
              (if is_null null
               then Helpers_X.obj_inv $(obj) 1.0R val_post
                 ** pure (val_post == reveal val_obj)
               else <success>)
            with (reveal val_obj));
return NULL;
```

On the caller's side, eliminate such a post with per-arm ghost helpers. Where the contract is only "ownership unless
null", `_nullable` on the result is simpler: it emits `unless_null ret (...)` and comes with its elimination steps.

**Naming a witness:** `with w. assert (p w);` binds `w` and brings `p (reveal w)` into context, so you can pass it to a
helper or fix it in an equation (after unfolding an slprop with an existential, or after a call whose post is
`exists* val_post. ...`). `with x. _` with an anonymous body requires exactly one `exists*` in the goal; name each when
there are several.

**Giving the witness yourself:** `introduce exists* x1 ... xn. p with w1 ... wn;` replaces Pulse's guess; it then only
has to prove `p[w1/x1 ...]`.

**Repackaging:** `with v. assert q v; introduce exists* x. p x with v;` turns a context-form existential into the
goal-form one when the shapes differ but the witness carries over.

Reach for explicit witnesses when you see:

- Error 228 `Cannot prove: match cond with | true -> X | _ -> Y` where `cond` is plainly true or false but sits under a
  unification variable;
- Error 339 `Cannot find witness` (or "can't infer implicit argument") for a postcondition's existential;
- Error 228 with a `(*?u...*)_` unification variable in the goal it can't prove.
