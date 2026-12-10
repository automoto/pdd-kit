---
name: pulse-c
description: >
  Specify, prove and audit a project's own C in place with pdd-kit's PAL backend: contracts on the
  header prototypes, pal_specs.h and pal.h, // TRUSTED: comments, pdd_spot proof tests in the C tests,
  PAL and F* runs, survey/report and rewrite decisions. Annotation idioms are pal-proving's, Pulse
  code fstar-coder's, whether C can be verified pdd-kit-manual's.
license: MIT
---

# C verified with PAL, F* and Pulse

pulse-c verifies C in place. The C carries `pal.h` annotations (`_requires`, `_ensures`, `_invariant`, `_ghost_stmt` and
the rest), PAL turns each C declaration into one Pulse module, and F* checks every module. Without `C2PULSE` defined the
annotations expand to nothing, so the same C compiles and ships unchanged. This skill is pdd-kit's workflow: where things
go, the commands, the proof, how to attack it and the ways a proof goes wrong. Load `pal-proving` for the annotation
language and stuck-proof idioms, the F* skills (`fstarverifier`, `proofdebugging`, `smtprofiling`, `specreview`) for a
stuck F* goal, and [attacking.md](references/attacking.md) for an audit or an attack.

A proof claim needs a real run of PAL and F* on the code that ships. A clean exit proves nothing: read `diagnostics.json`
whatever PAL exits with, F*'s `Verified module:` lines, and what the generated F* assumes, since F* need not say anything
about Pulse's own `admit()`, `assume_` and `assume val`. Never weaken a contract, a SPOT or a published spec to make a
proof pass; report a needed change instead. Check how the generated F* translates each loop: where PAL emits a
`divergent` fn for one, proved means partial correctness and termination is not proved.

## Where things go

Everything lives in the user's library, with no folder of its own.

- **A function's contract** goes on its prototype in the library's own header, the declaration every caller includes, or
  on the definition when no prototype comes before it. PAL reads the specifications from the declaration that states
  them and copies them to the definition, which may
  repeat them identically or stay bare (probe a contract only on a definition with an earlier prototype before you write
  one: the installed PAL's diagnostics say whether it takes it); so a caller in another file, a test included, sees the
  contract and not the body. A stub keeps the real body; a `_pal_admit` body is only for code not written yet, which the
  check takes and prove never does, and a `_pal_admit` or `_pal_ignore` goes on the shared header's declaration, so
  every translation unit agrees.
- **The library's spec header, `pal_specs.h`**, beside its sources, holds annotated prototypes of the outside functions
  several files call (libc's `memcpy`, a driver's), the definitions they share, and the Pulse helpers several functions
  use, as the text of an `_include_pulse(<Lib>_Helpers, …)`; a helper one function uses is an `_include_pulse` in its own C
  file. The check passes `pal_specs.h` to PAL with `--include`, so only verification reads it. An outside function PAL has
  no body for is an external declaration whose contract PAL assumes: a trusted piece.
- **`pal.h`**: a header with annotated prototypes includes `pal.h`, so the library commits a copy of the installed PAL's
  own `pal.h` (from the PAL checkout's `test/pal.h`) beside the header that includes it, normally its public header
  folder, and every stock build that includes the header finds it. Without `C2PULSE` every annotation is nothing; the
  check fails when a committed copy isn't PAL's own, and PAL and F* runs put the checkout's copy first. So a C file
  gets `pal.h` only through that header: one in another folder that also includes `pal.h` itself gets the checkout's
  copy as well, and PAL can stop at a redefinition such as "redefinition of '__pal_c_assert'".
- **The plan's words above each promise.** The `//` comment above each `_ensures` that states one of the plan's
  invariants is that invariant's sentence, word for word, as the plan titles its fold. One invariant over several
  clauses carries it above the first; a clause that states none by itself carries none, and a fact the build needs
  opens with `// Note:`. `pdd-kit tool plan check` refuses any other promise comment.
- **Why an assumption is safe** goes in a `// TRUSTED: <why>` comment, one per assumption, directly above the contract of
  each outside function PAL assumes: where the spec header states it, which PAL's own run on the header places, else the
  declaration PAL reads it at, the last one it sees, which must state the contract, so a bare redeclaration never carries
  it. Put one above each `_include_pulse`, at the place PAL gives the module it writes, and one above or inside each
  declaration for each `_inline_pulse` it holds. A `_pal_admit` passes the check and never prove, whatever comment it has,
  and so does an `admit` or `assume` in a `_ghost_stmt`.
- **SPOTs and client proofs** are the library's own C tests (see **Specify**). A Pulse rewrite of a unit PAL can't annotate sits in
  `<Module>/` beside the original C.

The following example shows a library header and its spec header:

```c
/* include/frame.h */
#include "pal.h"
int frame_len(const uint8_t *buf, size_t n)
    _requires(/* ownership of buf first, then the functional facts */)
    _ensures(/* what a caller may rely on, for a frame and for -1 */);

/* src/pal_specs.h, read only by PAL */
// TRUSTED: the board support package's big-endian load; its vendor tests cover every alignment.
uint16_t bsp_load_be16(const uint8_t *p) _requires(/* … */) _ensures(/* … */);
```

PAL is built under `.pdd-kit/vendor/pal` (or where `PDD_KIT_PAL_HOME` points); F* comes with its bundled Z3 and KaRaMeL, and
`pdd-kit tool pulse-c toolchain` says which are installed. Check these facts against the installed PAL and F*.

## Commands

Check a unit by translating its C and then checking each module F* gets, interfaces first, the way PAL's own test makefile
does (printed by `pdd-kit tool pulse-c knowledge`):

```sh
pal -I "$PAL/test" -I <dir of the C> -I <dir of its headers> --include <the library's pal_specs.h> --outdir out file.c   # never --palow-permissive or --only-function
cat out/diagnostics.json                                       # `{}` is clean; read it whatever PAL exits with
fstar.exe --cache_checked_modules --cache_dir cache --already_cached Prims,FStar,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore \
  --include "$PAL/pulse" --include "$PAL/pulse/_cache" --include out --report_assumes warn out/<Module>.fsti    # then out/<Module>.fst
```

The check finds the header folders itself: `-I` for each C file's folder and for the folder each quoted `#include` is
found in, followed through the headers, with any `pal_specs.h` there preincluded. Write project headers with quotes
(`#include "frame.h"`), since the check doesn't follow an angle-bracket include of one, and PAL then can't find the
header; on a direct `pal` run, pass the same folders. Read F*'s lines for each module: one saying it verified the module
(an interface, an implementation), and a `Warning 335` for each top-level `assume` it sees. Read in the generated module
which assumptions PAL itself writes (target facts such as `Palow_little_endian`, and the addresses of globals, at the
installed PAL); any other is yours to read. The prove command from `pdd-kit tool pulse-c knowledge` is the
same run with F*'s messages as JSON, then the trust gate: `pdd-kit tool pulse-c trust` in prove, and in CI the committed
`.github/pdd-kit/trust-gate.mjs`, which `pdd-kit tool pulse-c trust-gate` writes. It fails on PAL's diagnostics other than
`{}`; on F*'s 335 for anything but the target facts PAL itself writes, and on any 296; on any `admit`, `assume`, `assume_`, `magic`,
`tadmit`, solver override (`check_with`, `set_vconfig`, `z3smtopt`, `z3cliopt`, a tactic's `set_options`) or option beyond
a solver limit in the generated F*, beyond what PAL itself writes for target facts, globals, literals and outside
functions' contracts; on `_pal_admit` in the C as PAL's preprocessor prints it, however a macro spells it, and on an
escape inside any annotation; on a body PAL took as an outside function's; on C the build compiles otherwise than PAL
reads it: the gate reads each C file as PAL's clang reads it, with C2PULSE, and as the build's compiler does (`$CC`, else
`cc`, with `$CPPFLAGS` and `$CFLAGS`, or the compilation database PAL reads), and every file of the repository either
compiler opens, by its own dependency output, must read token for token the same in both, pal.h's annotations taken out and the two asserts and each number's
spelling read alike, so code behind `#ifdef C2PULSE`, `__clang__` or any other test that differs fails, whatever it
declares; on a `#line` directive or a GNU line marker in a file of the repository, since the comparison goes by the
file each line comes from; on a build that reads another C standard than PAL, since the build must read the one PAL reads (its line
says which each reads and names the `-std` flag to put in `$CFLAGS`, or the standard to set in the build that writes the
compilation database); and unless each outside function PAL assumes, each module PAL writes beyond its own kinds
(`_include_pulse` text, however it got into the translation) and each `_inline_pulse` its IR shows carries its own
TRUSTED comment, with no TRUSTED comment anywhere else. A function whose body another C file's run proves against the
same contract, as a SPOT's call into its library is in CI, needs none when the build's objects (`nm`) show that file
defines it with external linkage, strongly, and no other C file of the repository defines it; a `static` or weak
definition, or a second one, fails. Every function PAL proves a body for with external linkage must be, in its file's
object, that one strong definition (`T`): one the object holds only as a call, not at all, or weakly fails, as a C99
`inline` without `extern`, an asm label or a weak attribute leaves it; only a function declared `static` is exempt. A line
of `nm`'s listing or of a compiler's dependency file that the gate can't read fails, and so does a symbol whose `nm`
letter doesn't say what the link binds (`i`, an indirect function; `u`, a unique global). PAL keeps nothing of a file
whose compilation database command names it any other way than as the absolute path PAL is given, such as a path
relative to the command's folder, so `check` and the gate refuse that database: write the command with the file's
absolute path, as CMake and Bear do. Each function a C file of the run defines needs a module PAL wrote for that
definition, with a body, which F* verified with no error and no escape, at the line the definition starts on: the gate
reads the definitions from clang's AST of the file, as PAL's clang reads it, so a translation that lost one, or kept
nothing, fails with an `UNPROVED` line. PAL leaves out only a function `_pal_ignore` marks on every declaration, its own
anchors for pal.h's Pulse blocks, and a header's definition, which it proves only where the code it translates calls it;
each prints a `SKIP` line. A unit's own prove sees only its files, so a call
into a file outside the unit needs a TRUSTED comment there.

| Tool | What it prints |
|---|---|
| `pdd-kit tool pulse-c survey <file.c>…` | the constructs the installed PAL refuses, as its own diagnostics name them; none means the C is verified in place. Type errors PAL's later passes report on C that isn't annotated yet (`(internal, after …) not an array type: uint8_t*`) are listed after it: they are annotations to add (`_array` on a pointer you index), never a reason for a rewrite |
| `pdd-kit tool pulse-c report <file.c>…` | PAL's diagnostics, F*'s messages and escape reports per module, and the lines of the C and of the generated F* that carry the markers in the cheat catalogue |
| `pdd-kit tool pulse-c toolchain` | the installed F*, krml, krmllib and Z3, each compared with the sha256 pdd-kit expects: MATCH or DIFFERENT |

A unit the survey reports an unsupported construct for (never from memory or a list; `survey` decides) is a Pulse rewrite
in `<Module>/<Module>.fst` beside the original C (the unit's name, capitalised, `_` for what F* doesn't allow). Check it
like any Pulse program, then extract it with F*'s Custard and KaRaMeL (the extract command from `pdd-kit tool pulse-c knowledge`):
`fstar.exe --codegen KrmlC --custard_split --custard_entry_module <M>` on its checked file, then
`krml -warn-error @1..28 -skip-makefiles -skip-compilation -bundle <M>=* -skip-linking <M>.krml -tmpdir out`, every
KaRaMeL warning fatal. The C lands beside the rewrite in `<Module>/`, and extracting again writes the same bytes. The
original C stays the reference: the harness in `<Module>/crosscheck/` runs the extracted C against it, and the host builds
the extracted C once it agrees.

## The work

**Scope.** Specify and prove only the functions the plan or request names, and the callees their proofs need. Leave
every other function as it is, even one the same file or its tests use; when a callee needs a contract the request
doesn't settle, say so and stop rather than choose one. A function you leave alone keeps the contract PAL gives it by
default when that translates and verifies. One that doesn't (a type you annotated now asks more of it, or a test calls
it in a way its default contract can't carry) gets `_pal_ignore` on its first declaration: PAL skips it, verified code
can't call it, and the tests that call it get `_pal_ignore` too and stay runtime tests. Say in the report what you left
out and why.

**Model.** There is no model to write for annotated C: the C is the program. Each entrypoint in scope (an exported function, a
handler, `main`) is annotated and proved as itself; each call it makes outside verification (the C library, I/O, a callback) is an
external declaration with a contract, a trusted piece. Before you decide PAL can't annotate a construct, read its source and probe it
(see **Find out what PAL supports**). For a rewrite, stay in KaRaMeL's subset (machine integers, ghost code erased, `inline_for_extraction` where
`krmlextraction` says) and give the extracted C the original's signature. Mark each line you port `// src: <source line>`
and each annotation or helper you add `// synth: <what it is for>`.

**Specify.** A contract is an annotated prototype: ownership first (which pointers it reads, writes, consumes or allocates), then
the functional `_requires` and `_ensures`, saying what a failing call leaves unchanged as well as what success gives. A
SPOT is a proof-oriented test in the library's own C tests: a function marked `// pdd_spot: <what it pins>` that calls the
function on one concrete input and asserts the exact answer, which PAL checks (under `C2PULSE` `assert` becomes a checked
assertion) and the test binary runs:

```c
// pdd_spot: incrementing 3 gives 4.
static void spot_inc_three(void) {
    int32_t r = inc(3);
    assert(r == 4);
}

#ifdef PDD_REFUTE_INC_THREE_IS_FIVE
// pdd_refute: inc_three_is_five
static void refute_inc_three_is_five(void) {
    int32_t r = inc(3);
    assert(r == 5);
}
#endif
```

Include `<assert.h>` before the library's header, and keep the tests out of the folder that holds `pal_specs.h`.
Under `C2PULSE` `pal.h` redefines `assert` as PAL's checked assertion, and every later `#include <assert.h>` defines it
again as the plain one. Probe a plain `assert` through the installed PAL to see why the order matters: where PAL can't
translate it, its diagnostics say so (for example, "an ill-formed statement").
Translate the test file with the library's header and not its sources: a function PAL has no body for is an external
declaration whose contract it assumes, so a SPOT sees contracts and never bodies. The refuted twin, the same call with a
wrong answer, sits inside `#ifdef PDD_REFUTE_<NAME>` so neither build sees it; turn it on for one PAL run and it must not
verify, and the F* failure it gives is the evidence. A SPOT that admits or assumes anything of its own proves nothing.
A SPOT checks in seconds to a few minutes: run F* on each SPOT's module on its own, never only on a whole file, and simplify
one that runs longer. Pass the input as an `_array` parameter whose contents a `_requires` states rather than an
uninitialized local array, keep one call to the unit per SPOT, and check independent modules in parallel with a bounded
number of jobs: two calls into separate local arrays in one SPOT took 40 minutes of F* in a real run.

**Prove.** Annotate the C: loop invariants, `_ghost_stmt` lemmas and rewrites, never a weaker contract. Run PAL, then F* one module
at a time with `--report_assumes warn`, and read both tools' diagnostics. A goal F* can't close is stuck, never admitted; debug it
at the F* file and carry the fix back into the `_ghost_stmt`.

**Attack**, as a verifier or an adversary:
1. Run `check` yourself and read `diagnostics.json` and F*'s lines. A `Verified module` line for every module PAL wrote, `TranslationErrors` included, is the evidence only with a `Func_` module for each function the C defines: the check passes when PAL keeps nothing of the C. The verdict is prove's trust account, never the check alone.
2. Run `pdd-kit tool pulse-c report` on the unit. Read every `ASSUMPTION` beyond PAL's target facts and global addresses, and every `generated … admit`, `assume_` or `assume val` line: F* reports none of those.
3. Run `pdd-kit tool pulse-c toolchain` and read each MATCH or DIFFERENT, and `diff` each committed `pal.h` with the PAL checkout's `test/pal.h`.
4. Build the C twice, `gcc -E file.c > gcc.i` and `clang -E file.c > clang.i`, and diff them: PAL parses with clang, and what ships may not.
5. Compare each stub's and SPOT's text with the plan's accepted commit (`git show <commit>:<the user's file>`), never with the worktree's copy.
6. Write your own SPOTs, each with the exact answer. Negate the goal, install a violating input as a `_requires`, and try to prove it: a proof is the counterexample.
7. Mutation-test the spec: while planning, `pdd-kit tool pulse-c mutate --kind spec` on the function's `_requires` and `_ensures` in the user's file with the SPOTs, the soundness and completeness checks over the plan's intent examples (T), and your held-out checks as the check and the SPOT files named with `--input`; after the proof, `--kind code` on the implementation with `prove` as the check and the spec and proofs named with `--input`. A mutant that survives is a clause or a behavior nothing pins. While you fix survivors, rerun with `--sample <n>` or `--budget <seconds>`, which stop at the first survivor; `pdd-kit tool pulse-c spec-quality` judges only a full run, so run the full set once, without either, before it. Keep your held-out checks in your scratch folder and pass that folder to `spec-quality` with `--scratch`: outside the project, the gate reads only the files there and the plan's own files.
8. Plant a canary: `int32_t canary(void) _ensures(return == 1 && return == 2) { return 1; }` must fail, and so must a lemma `x + 1 == x`. If F* accepts either, its solver or its options are not the ones pdd-kit installs.
9. Hunt the cheat catalogue in [attacking.md](references/attacking.md), and attack the running code as its table shows.

## Find out what PAL supports

What PAL supports is checked against the installed tool: run it on a small probe, or read its source; never docs, memory
or a list. A probe is the smallest C file with the construct, through `pal` without `--palow-permissive`: its
`diagnostics.json` names each construct its front end refuses and each body, contract or declaration Palow can't translate
(`--palow-permissive` leaves those as comments in the generated F* instead, so a survey never passes it). Its source is
`cpp/impl.cpp` and `src/clang.rs` for the front end, `src/pass/emit_palow.rs` for Palow, and `src/main.rs` for how a gap
becomes an error, in the PAL checkout the commands use; `test/` holds C it annotates and verifies and C it refuses.
`pdd-kit tool pulse-c source` checks PAL out at the commit pdd-kit builds and prints where they are, and
`pdd-kit tool pulse-c source fstar` does the same for F* and Pulse. When PAL isn't built, say what you read in its source
and that nothing ran.

### Search structurally with `ast_grep`

Where the `ast_grep` tool is available, prefer it to text search for C function definitions, assertions and F*/Pulse
declarations: it matches by syntax tree and skips comments and strings (`$NAME` one node, `$$$` any run). PAL's
`_requires(...)`/`_ensures(...)` between a declarator and its body don't parse as standard C, so read those with `report`
or text search:
- C (`.c`): `$RET $NAME($$$) { $$$ }` (function definitions) and `_assert($COND);` (PAL assertions)
- F* (`.fst`/`.fsti`): `val $NAME $$$ : $TYPE` (`val` declarations, with or without parameters) and `let rec $NAME $$$ = $BODY` (recursive definitions)
- Pulse (`.fst` with `#lang-pulse`): `fn $NAME $$$ { $$$ }` (unattributed Pulse functions, including `ghost fn` and functions with `returns`), `[@@$ATTR] fn $NAME $$$ { $$$ }` (attributed Pulse functions such as `[@@allow_ambiguous]`), and `fn $NAME $$$ requires $PRE ensures $POST { $$$ }` (unattributed Pulse functions with a single `requires` and a single `ensures` and no `returns` clause)
