---
description: >
  Extract verified F*/Pulse code to C with F*'s Custard backend (--codegen C, or --codegen KrmlC then
  krml) and shape code to extract cleanly: machine integers, erased ghost code, inline_for_extraction,
  entry modules, unprefixed names, bundles, KaRaMeL warnings, matching an existing C signature. Use
  when F*/Pulse code must become C, extraction fails, or the C looks wrong.
license: Apache-2.0
metadata:
    upstream-repo: https://github.com/FStarLang/proof-copilot
    upstream-path: plugins/proof-copilot/skills/krmlextraction
    upstream-commit: c833a8cccf76fbffeaea0db18c65b4edd2ade0af
    pdd-kit-changes: Rewritten for the F* pdd-kit installs, extracting through Custard (--codegen C or KrmlC + krml) with every option read from the installed fstar.exe --help; upstream's fstar2-branch commands and links to unshipped setup skills removed; description made pushier.
name: krmlextraction
---

# Extracting F* and Pulse to C

Ask the installed F\* how it extracts: the `--codegen` and `--custard_*` entries of `fstar.exe --help`. The commands
in this skill go through Custard, F\*'s whole-program backend; an option older instructions use (`--codegen krml`,
`--extract_module`) is one to look up in `--help` before you rely on it.

Two routes:

| Route | Command | Gives |
|---|---|---|
| **C directly** | `--codegen C` | one self-contained `.c`/`.h` pair, no runtime library needed |
| **Through KaRaMeL** | `--codegen KrmlC`, then `krml` | KaRaMeL's C: bundles, `-no-prefix`, its warnings; includes `krmllib.h` |

Pick the direct route for a small library a C build only links; take the KaRaMeL route when you need its bundling or a
project (pdd-kit's `pulse-c` extract command among them) already uses it.

## 1. Check everything first

Extraction reads checked files. Check every module the code reaches, interfaces included, into one cache:

```bash
fstar.exe --cache_checked_modules --cache_dir _cache Spec.fst
fstar.exe --cache_checked_modules --cache_dir _cache Impl.fsti
fstar.exe --cache_checked_modules --cache_dir _cache Impl.fst
```

Skipping one gives Error 317 `Cross-module inlining expects all modules to be checked first. Module Impl.fsti was not
checked.`

## 2a. C directly

To write one `.c` and `.h` pair, run:

```bash
fstar.exe --cache_checked_modules --cache_dir _cache \
  --codegen C --custard_entry_module Impl --custard_c_no_prefix Impl \
  -o out/impl.c Impl.fst                                # writes out/impl.c and out/impl.h
```

- `--custard_entry_module M` makes every top-level definition of `M` public; `--custard_entry M.f` names single roots;
  `--custard_main M.f` makes a program. Only what the roots reach is emitted.
- `--custard_c_no_prefix M` drops the `M_` prefix from `M`'s public names.
- Without `-o`, the files are `Custard.c`/`Custard.h` in `--odir`.

## 2b. Through KaRaMeL

To extract through KaRaMeL, write a `.krml` file with F\* and pass it to `krml`:

```bash
fstar.exe --cache_dir _cache --codegen KrmlC --custard_split --custard_entry_module Impl \
  -o work/Impl.krml _cache/Impl.fst.checked
(cd work && krml -warn-error @1..28 -skip-makefiles -skip-compilation -skip-linking \
  -bundle 'Impl=*' -no-prefix Impl Impl.krml -tmpdir out)
```

- `-bundle 'Api1+Api2=Pattern,...[rename=Name]'`: modules matching the patterns go into one C file; only the API
  modules' declarations are public, the rest become `static`. A bundle with no API part (`-bundle 'Spec.*'`) emits
  nothing for those modules.
- `-no-prefix M` drops `M_` from `M`'s names.
- The C includes `krmllib.h`. `krml -locate-krmllib` prints KaRaMeL's library folder; in the F\* release,
  `krmllib.h` is in `include/krml` two parent folders up from it and the minimal headers are in its `dist/minimal`. To compile
  the extracted C, run:

  ```bash
  K="$(krml -locate-krmllib)"
  cc -I "$K/../../include/krml" -I "$K/dist/minimal" -c work/out/Impl.c
  ```
- Read every warning before downgrading one; `-warn-error @1..28` makes them all fatal, which is how pdd-kit runs it.

The following table lists the warnings and whether to downgrade each:

| Warning | Means | Downgrade? |
|---|---|---|
| 2 | function not implemented (for example, a Pulse builtin KaRaMeL translates itself) | only for that known builtin |
| 9, 17 | a global needs a runtime initializer (`krmlinit.c`) | only if `krmlinit_globals()` runs before use |
| 4 | type error | no: wrong C |
| 6 | variable-length array | no |
| 11, 15 | a non-Low\* expression or function reached extraction (spec code, unbounded types) | no: restructure |
| 18 | bundle collision | no |

## Write code that extracts

- **Machine types only in extracted code:** `UInt8/16/32/64.t` become `uintN_t`, `SizeT.t` becomes `size_t`, `bool`
  stays, a Pulse array becomes a pointer. Whether a type has a C form, extract a small probe that uses it (try `nat`,
  `int`, `list`, `string`, `Seq.seq`): where it has none, Custard stops with an error that names the type and the chain
  that reached it (such as `Error 368 ... Prims.int has no C representation ... Reached through: <the chain>`). Move
  such types into specs, `erased` arguments and lemmas.
- **Erased things vanish:** ghost and implicit (`#x: erased t`) parameters, `Lemma`s and `squash` proofs produce no C.
  Spec modules nothing extracted calls produce nothing.
- **`inline_for_extraction`** on a small helper (a conversion, a bitfield accessor) inlines it into its callers instead
  of emitting a function. `noextract` keeps a definition out entirely.
- **Interfaces** decide what callers see: keep proof-only helpers out of the `.fsti`.
- **Polymorphic library calls** (tuple projections like `snd`) may need their library module extracted too or show up
  as undefined symbols; destructuring (`let (a, b) = p in`) avoids them.

## Match a C signature someone else calls

The extracted function keeps its F\* name (minus the prefix you dropped) and its non-ghost parameters in order, with
the C types in **Write code that extracts**. To replace an existing C function, name the Pulse `fn` exactly as the C one, keep the parameter order
and widths, and check the result against the callers' header: compile the calling code against the extracted header,
and diff the prototypes. Where the extracted header drops a qualifier the original has (a `const uint8_t *` there
that is a `uint8_t *` here, if Custard doesn't emit `const`), decide whether the callers' header or a thin wrapper
absorbs that. Pick the output
filename with `-o` (route 2a) or `[rename=Name]` (route 2b) so the header is the one the callers include.

## Check the C

- Build it with the consumer's own compiler and flags, and run the consumer's tests.
- Extracting again from the same sources must write the same bytes; generated files say "Do not edit", and a diff
  against a fresh extraction shows a hand edit.
- Missing function in the C: it is ghost, a `Lemma`, unreachable from the roots, or hidden by a bundle.
- A field or argument disappeared: `--custard_dump_layouts` says what Custard erased or collapsed.
- `--custard_warn_any` reports every place Custard lost track of a representation; each is less checked than the rest.
- In pdd-kit, a Pulse rewrite's C is checked against the original C it replaces (pulse-c's crosscheck), on boundary
  inputs as well as typical ones.
