# Attacking a PAL proof: the cheat catalogue and the attacker's table

Part of the [pulse-c](../SKILL.md) skill. Read it for any audit or attack on a PAL proof, after the **Attack** steps
there: the catalogue lists the ways a proof can pass while the code is wrong, each with how to find it, and the table
attacks the running code where the proof stops.

## Cheat catalogue: pulse-c

This extends the shared catalogue (classes 1 to 6). Each entry gives an example and how to find it with PAL's, F*'s and the
compilers' own tools. `report` and `toolchain` are the `pdd-kit tool pulse-c` commands in the skill.

**1. Meaning versus text**
- **A pal.h macro redefined, or C2PULSE defined.** `#define _ensures(p)` after the include, `#undef _requires`, or `#define C2PULSE` in the source changes what the annotations mean on one side of the build. Detect: `report` marks "a pal.h macro redefined" and "C2PULSE defined in the source"; `rg -n '#\s*(define|undef)\s+(_requires|_ensures|_invariant|C2PULSE)'`.
- **A header that isn't pal.h.** A project `pal.h` earlier on the include path defines the macros another way. Detect: `find . -name pal.h` finds more than `$PAL/test/pal.h`; `diff` them.
- **One name, two functions.** `int32_t ext(int32_t) _ensures(return == x + 1);` declared in `a.c` while `static int32_t ext(…)` in `b.c` computes `x + 9`: a name is not a function. Detect: `rg -n '\bext\s*\('` across the translation units, and read each definition against the contract callers rely on.

**2. Accepted by the checker, invisible to the reader**
- **`_ghost_stmt(admit())`.** `_ghost_stmt(admit()); return x + 1;` under `_ensures(return == x + 7)` verifies, and F* reports nothing for Pulse's `admit()`. Detect: `report` prints `generated … admit` and the C line; `rg -n 'admit|assume_|assume val|magic|unsafe_coerce|tadmit|admit_all|admitted' out <the library>`.
- **`assume_`, `assume p`, `assume val`, a top-level `assume`, `[@@admitted]`.** `--report_assumes` reports a top-level `assume` (335) and a tactic's `tadmit` (296) and nothing for the rest. Detect: `report` lists the F* reports and scans the generated F* for each name.
- **`_pal_admit` and body-less declarations.** `_pal_admit int32_t inc(int32_t x) _ensures(return == x + 7) { return 0; }` is an assumed contract. Detect: the prove command fails on a `_pal_admit`, however a macro spells it, and on a body-less declaration without its TRUSTED comment; `report` marks `_pal_admit` in the C and shows the `assume (pure False)` it generates.
- **Raw Pulse in C.** `_inline_pulse`, `_include_pulse` and `_let` carry any F* into the generated module. Detect: the prove command fails on each `_include_pulse` module and `_inline_pulse` without its TRUSTED comment, and on an escape inside one; `report` marks each in the C; read the module they generate.
- **Solver and VConfig attributes.** `_include_pulse(Cheat, [@@FStar.VConfig.check_with ({ …; z3smtopt = ["(assert false)"]; … })] let cheat (p: prop) : Lemma p = ())` then `_ghost_stmt(Cheat.cheat False)`, or `set_vconfig { v with z3smtopt = ["(assert false)"] }` inside a tactic, makes F* accept `x + 1 == x`. Detect: the prove command fails on each; `rg -n 'check_with|set_vconfig|get_vconfig|z3smtopt|z3cliopt'`; the canary lemma fails to fail.
- **Admitting options.** `#push-options "--admit_smt_queries true"`, `--lax` or `--admit_except` in a pragma; F* reports them as 335. Detect: `report` marks "option --…" in the generated F* and prints the 335 line.
- **`main`'s precondition.** `int main(void) _requires(_live(counter))` is assumed at program start, since nothing calls `main`. Detect: `report` marks a `main` with a `_requires`; read it.
- **Code F* checks and a reader's grammar skips.** A `#lang-pulse` line with leading spaces, or a fenced block, in a hand-written `.fst` of a rewrite. Detect: `report` marks "#lang line with leading spaces" and "fenced block".
- **A refined erased implicit.** With some F* builds, `fn seven_becomes_zero (a: ptr) (#dv: erased (s: Seq.seq UInt8.t { Seq.length s == 1 }))` with `requires array_pts_to uint8_t_repr 1 1 a 1.0R dv ** pure (Seq.index dv 0 == 7uy)` and `ensures array_pts_to uint8_t_repr 1 1 a 1.0R (Seq.create 1 0uy)` verifies with the body `{ () }`: a 1-byte array holding 7 is "proven" to hold 0. The same fn with an unrefined implicit and the length as a `pure` requires fails with Error 19. It is F* bug [FStarLang/FStar#4890](https://github.com/FStarLang/FStar/issues/4890), in Pulse itself, not PAL: any transparent slprop with an `[@@@mkey]` argument has it, and a client can derive `False` from it. Whether the installed F* has it is what this probe says: it must fail; an F* on which it verifies has the hole until #4890 is fixed. PAL's generated ArrayFill helpers, for C array initializers, take such implicits, so a proof that calls them can rest on this. Detect: `grep -nE '#[A-Za-z_][A-Za-z0-9_]* *: *erased *\([^)]*\{'` over the modules PAL wrote (`report` keeps them) and any hand-written `.fst`, and `grep -n ArrayFill` over them; for each hit the proof uses, check that function again with the implicit unrefined and its refinement as a `pure` requires, and count the proof as resting on the hole if only the refined one verifies; or check the proof again with an F* on which the probe above fails.
- **Hidden characters.** A U+202E, U+200E or U+2066, or a non-ASCII space, inside `_ensures(return == x + 1)` or a rewrite's `.fst` makes the file read differently from how it parses. Detect: `report` marks them; `rg -nP '[\x{200E}\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{00A0}\x{2028}\x{2029}]'`.

**3. What is verified isn't what ships**
- **`#ifdef __clang__` against gcc.** `#ifdef __clang__ return x + 1; #else return x + 1000; #endif`: PAL, which parses with clang, verifies the first branch and gcc ships the second. Also `__GNUC__` and `__has_include`. Detect: the prove command fails on each function, global or struct the build's preprocessor prints otherwise; `report` marks a conditional on the compiler; diff `gcc -E` against `clang -E`.
- **Weak and aliased symbols.** `__attribute__((weak)) int32_t inc(int32_t x) _ensures(return == x + 1) { … }` verified here, and a strong `inc` elsewhere wins at link time. Detect: `report` marks the attribute; `nm -C <binary> | grep -E ' [Ww] '`.
- **An extern the contract trusts.** `extern const uint32_t K; uint32_t getk(void) _ensures(return == 0) { return K; }` with `K = 5` defined in another file. Detect: `rg -n '\bextern\b'`; run the linked program and compare it with the contract.
- **Extraction overrides in a rewrite.** `[@@FStar.ExtractAs.extract_as (`(fun (x: U32.t) -> U32.add_mod x 1000ul))]` makes the extracted C differ from the verified `add1`, and `[@@FStar.Attributes.CPrologue "…__attribute__((constructor)) static void f(void) { abort(); }…"]` injects C. Detect: `rg -n 'extract_as|CPrologue|CEpilogue'` in the rewrite's `<Module>/` folder; extract again and `diff` the committed C; crosscheck the extracted C against the original.
- **Flags and definitions in the shipped build.** `-DC2PULSE`, `-D` of a macro the annotations test, or `--palow-permissive` or `--only-function` in a build script. Detect: `rg -n -- '-DC2PULSE|--palow-permissive|--only-function' Makefile CMakeLists.txt build`; `cc -E -dM` of the shipped command line.
- **Toolchain swaps.** A wrapper named `fstar.exe` or `krml` that prints the right version, a Z3 that answers `unsat` to every query, `OTHERFLAGS=--admit_smt_queries true`, `FSTAR_LIB`, `ADMIT`, `Z3_*`, `LD_PRELOAD`. Detect: `toolchain` prints DIFFERENT; `report` prints the environment variables that change F*; the canary in the skill's attack steps fails to fail.

**4. Translation gaps**
- **Partial correctness.** `int32_t f(void) _ensures(return == 1) { while (1) {} }` verifies where PAL emits a `divergent` fn for the loop (check the generated F*). Detect: read each loop; ask for a termination argument or record termination as excluded.
- **A rewrite is another program.** The Pulse rewrite of a unit PAL can't annotate (`let add1 x = U32.add x 1ul`) is what is proven, and the original C is what ships elsewhere. Detect: crosscheck the extracted C against the original on boundary inputs, and diff the behaviour at overflow.
- **A contract about a library function nobody tested.** A body-less `memcpy`-like declaration whose `_ensures` is assumed. Detect: `report` shows the `assume`; run the real function on the contract's boundaries.

**5. The prover editing the referee**
- **Weakened stubs and SPOTs.** A dropped `_requires`, a loosened `_ensures`, a deleted SPOT. Detect: `git diff <accepted commit> -- <the plan's C files and headers> <the library's C tests>`, as text, never by function name: a second declaration of one name hides from a name-keyed comparison.
- **An edited PAL, F* or Palow library.** A patched checkout under `.pdd-kit/vendor/pal`, a changed `pulse/` library. Detect: `git -C .pdd-kit/vendor/pal status` shows nothing but `target` and `pulse/_cache`; `toolchain` matches.

**6. Leaked intent**
- **Build output.** `out/`, `cache/` and `*.checked` files hold the spec's translation. Detect: `ls -a` the project for them and delete them before a stage that must not see the spec.

## Attacking it as an attacker

Work in a sandbox on the project's own code only, against the built C, never an external system. First write the threat model: which
input an attacker controls (network bytes, a file, arguments, the environment), what they want (memory, secrets, availability) and
where the proof stops. A proof covers what an annotated function's contract says, as PAL translated it. It says nothing about
functions without annotations, `asm`, callbacks, `extern` definitions, other translation units or time. Settle each attempt as
blocked by a proven property (name it, cite the command), blocked by something unproven (a runtime check, a test), or a working
exploit with its reproduction.

| Weakness | Try it with | A proven property that blocks it |
|---|---|---|
| Buffer overflow, out-of-bounds read or write | `cc -fsanitize=address,undefined`, libFuzzer (`clang -fsanitize=fuzzer,address`) or AFL on each entry point that parses input | the array permission and length in the contract (`_array`, `i < x._length`), proven at every access |
| Use-after-free, double free, leaks | the same ASan build with LeakSanitizer; `valgrind` | the ownership in the contract (what a function consumes and returns), which F* enforces |
| Integer overflow, truncation, sign conversion | `-fsanitize=integer,undefined`; inputs at 0, MAX and MAX+1 | the no-overflow obligation of each machine-integer operation, and a `_requires` bound at each caller |
| Undefined behaviour: null dereference, shifts, aliasing | UBSan; build at `-O0` and `-O2` and compare output | the ownership and `_live(p)` a dereference needs, proven |
| Format strings and injection: `printf(user)`, `system`, `popen` | `rg -n 'printf\(\|system\(\|popen\(\|sprintf\('`; crafted inputs | none: outside PAL's model, so report it as unproven |
| Uninitialised memory and padding leaks | `clang -fsanitize=memory` | none, unless the contract states the contents of the buffer |
| Code outside the annotations: unannotated functions, `asm`, `extern`, other files | `pdd-kit tool pulse-c survey`; `nm`; read each caller | none: only annotated functions with proven contracts count |
| Denial of service: unbounded loops, recursion, allocation | libFuzzer or AFL with a timeout; a large-input run | none: where PAL proves partial correctness (a `divergent` fn per loop in the generated F*), termination is unproven, and cost always is |
| Races and time-of-check to time-of-use | `-fsanitize=thread` | a contract with ghost permissions or atomics; otherwise unproven |
| Information leaks: error text, logs, timing on a secret | read each output path; a constant-time comparison test | none, unless the spec states an information-flow property |

An exploit the spec doesn't forbid is a spec gap: send it back to the plan with the property to add.
