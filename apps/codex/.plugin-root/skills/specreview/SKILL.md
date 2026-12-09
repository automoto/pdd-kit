---
description: >
  Review a formal spec before anyone proves against it: does each postcondition state correctness
  against a pure spec, relate output to input, cover failure paths and frames, stay usable by callers,
  and rest on true assumptions. For F*/Pulse .fsti interfaces and spec modules, and PAL/palcs
  contracts on C and C#. Use when asked whether specs or contracts are strong enough.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/proof-copilot
    upstream-path: plugins/proof-copilot/skills/specreview
    upstream-commit: c833a8cccf76fbffeaea0db18c65b4edd2ade0af
    pdd-kit-changes: Adds failure paths, frame conditions, sequencing, trusted assumptions, concrete tests, PAL and palcs contract review, a verdict per function, and a description that names when to use the skill.
name: specreview
---

# Reviewing specifications

If you're reviewing a contract, check what a caller can prove from it. A weak postcondition might not fix the answer
the caller needs. Contradictory assumptions can make any answer provable. Back each finding with a concrete call.

## For each function, ask

1. **Does it state what the function computes?** For a natural-number result, `ensures result >= 0` says nothing beyond
   the type. A factorial contract should relate the result to the factorial of the input. For imperative code, name
   the pure spec function it implements.
2. **Does it relate the output to the input?** "the result is sorted" is satisfied by an empty array; sorting also needs
   "is a permutation of the input". A query must return what the model says for that input, not just some value of the
   right type.
3. **Does it cover every path?** Error returns, `None`, negative codes, the full and empty cases each need their
   meaning stated: "returns `false` *and leaves the map unchanged* when the key is absent", "`None` *only when* no
   element matches".
4. **Does it say what stays the same?** An update that only states the changed entry lets every other entry change.
   "Everything else is unchanged" is part of the spec.
5. **Is the precondition no stronger than the behaviour?** A `requires (mem k m)` on a delete documented to return
   `false` for a missing key forbids exactly the call that path exists for; callers relying on it can't be verified.
6. **Can calls be chained?** What a constructor ensures must establish what the next operation requires (a `create`
   that ensures `size == 0` but not the capacity invariant `insert` requires can never be followed by an insert); a
   postcondition that drops an invariant another function needs breaks every sequence of calls.
7. **Is it visible and usable?** The postcondition must be in the interface (`.fsti`, the header prototype), in terms
   a caller has: spec functions and exported predicates, not implementation-internal ones. Quantified properties need
   usable patterns, and abstract predicates need the lemmas that let callers use them.
8. **Is every trusted piece true?** An assumed contract (`assume val`, a body-less prototype, `_pal_admit`, `[Admit]`,
   an `external_body`, or code marked `// TRUSTED:`) can stand in for a body the checker doesn't verify. Check the
   real behavior at boundaries, including zero length, empty input, maximum values, and failure. A false contract can make a caller's
   proof wrong about the running code. pdd-kit's PAL and palcs prove checks don't accept `_pal_admit` or `[Admit]`.

## Back findings with a concrete call

A weakness is clearest as a call the spec gets wrong, and that call is also how the fix is held in place:

- **A proof-oriented test (SPOT):** Show the expected answer from the contract alone. For example, `max_index [3; 9;
  4]` is 1. If the answer doesn't follow, the contract is too weak. A failed proof alone doesn't show that. Read the
  diagnostic and check the proof steps first.
- **A refuted test:** Assert a wrong answer for the same call, such as an index of 2. Check that the diagnostic points
  to the false assertion. If it verifies, check for an unreachable assertion, contradictory assumptions, or a
  contract that forces the wrong answer.
- **A wrong implementation:** Provide an implementation that satisfies the contract and returns the wrong result.
  For example, a sort that fills the array with zeros can satisfy an ordering check that doesn't require it to
  preserve the input values.

Name the SPOT for every finding. Run the prover on one only when reading can't settle the question (whether a clause
already follows from the others, whether a trusted contract is consistent); one checked example per finding is enough.
In pdd-kit, SPOTs are proof tests in the project's own test layout (`// pdd_spot:` in the C or C# tests, `/// pdd_spot:`
in a Rust test, a `.test.ts` for TypeScript); the backend skill (`pulse-c`, `pulse-csharp`, `verus`,
`lemmascript-typescript`) has the exact form, and its `mutate --kind spec` tool shows which clause no SPOT checks.

## Contracts on C and C# (PAL, palcs)

- For PAL, read the annotated prototype in the header that callers include. If you find a bare prototype before a
  later annotated prototype or definition, run the installed tool on a small probe with that declaration order.
  Check the generated `Func_X.fsti` for the contract. Read `diagnostics.json`, even if PAL exits `0`.
- For palcs, read the member's `[Requires]` and `[Ensures]`.
- Ownership is part of the contract: by default PAL requires and returns full ownership of each pointer's target;
  `_out`, `_consumes`, `_nullable`, `_allocated`, `const` and `_plain` change that. Check they match what the function
  really does with the memory.
- Outside functions are declared with a contract in `pal_specs.h` (C) or the project's specs file (C#) and are trusted:
  question 8 applies to every one.
- `pal-proving` and `pulse-csharp` have the annotation syntax.

## Interfaces and spec modules

- Every exported function has explicit pre- and postconditions; correctness isn't hidden behind an abstract predicate.
- Correspondence predicates and the lemmas callers need (relating implementation state to the spec) are exported.
- Spec functions match their reference definition (the algorithm's textbook statement, the protocol document) and are
  independent of implementation concerns: no machine integers or effects.

| Algorithm | The spec must say |
|---|---|
| Sorting | sorted and a permutation of the input |
| Search | the index is correct, and absent means absent everywhere |
| Shortest path | the distance is minimal over all paths, and unreachable is stated |
| Spanning tree | spanning, and of minimum weight |
| Max flow | the flow's value equals the maximum, not just a valid flow |
| Union-find | the operations maintain the equivalence relation |
| Containers | each operation's effect on the model, the failure cases, and that everything else is unchanged |

## Report

Give a verdict per function or interface, strong enough or too weak, and for each weakness: what's missing, the clause
that would fix it, and the SPOT (and negation) that checks it. Say which findings you checked by running the prover and
which you only read. A review changes no files unless asked to.
