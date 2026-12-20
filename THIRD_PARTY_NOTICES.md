# Third-party notices

This reference records the third-party content that PDD Kit includes, with its upstream source, revision and license,
and the tools that PDD Kit downloads when you use a proof backend. It is for contributors who audit provenance or update
copied content.

## Skills adapted from other projects

The following skills in `apps/skills/core/` were first copied from another repository and then changed for PDD Kit. Each
skill keeps the upstream license file as `LICENSE.md` in its folder, records its upstream repository, path and commit in
the `metadata` of its `SKILL.md`, and describes what PDD Kit changed in `metadata.pdd-kit-changes`. Each agent
integration under `apps/` that ships its own copy of the skills ships these folders unchanged, license files included.

| Skill | Upstream repository | Upstream path | Upstream commit | License |
| --- | --- | --- | --- | --- |
| `fstar-coder` | [FStarLang/proof-copilot](https://github.com/FStarLang/proof-copilot) | `plugins/proof-copilot/agents/fstar-coder.md` | `c833a8cccf76fbffeaea0db18c65b4edd2ade0af` | Apache-2.0 |
| `fstarverifier` | [FStarLang/proof-copilot](https://github.com/FStarLang/proof-copilot) | `plugins/proof-copilot/skills/fstarverifier` | `c833a8cccf76fbffeaea0db18c65b4edd2ade0af` | Apache-2.0 |
| `krmlextraction` | [FStarLang/proof-copilot](https://github.com/FStarLang/proof-copilot) | `plugins/proof-copilot/skills/krmlextraction` | `c833a8cccf76fbffeaea0db18c65b4edd2ade0af` | Apache-2.0 |
| `proofdebugging` | [FStarLang/proof-copilot](https://github.com/FStarLang/proof-copilot) | `plugins/proof-copilot/skills/proofdebugging` | `c833a8cccf76fbffeaea0db18c65b4edd2ade0af` | Apache-2.0 |
| `smtprofiling` | [FStarLang/proof-copilot](https://github.com/FStarLang/proof-copilot) | `plugins/proof-copilot/skills/smtprofiling` | `c833a8cccf76fbffeaea0db18c65b4edd2ade0af` | Apache-2.0 |
| `specreview` | [FStarLang/proof-copilot](https://github.com/FStarLang/proof-copilot) | `plugins/proof-copilot/skills/specreview` | `c833a8cccf76fbffeaea0db18c65b4edd2ade0af` | Apache-2.0 |
| `pal-proving` | [FStarLang/pal](https://github.com/FStarLang/pal) | `doc/skill.md` | `124d56f895fe5c09529c577e8b3ae87fe8aa7603` | Apache-2.0 |
| `lean-mwe` | [leanprover/skills](https://github.com/leanprover/skills) | `skills/lean-mwe` | `7d3da0282e7b724b07620e45cf212f2e05e19334` | Apache-2.0 |
| `lean-proof` | [leanprover/skills](https://github.com/leanprover/skills) | `skills/lean-proof` | `7d3da0282e7b724b07620e45cf212f2e05e19334` | Apache-2.0 |
| `lean4` | [cameronfreer/lean4-skills](https://github.com/cameronfreer/lean4-skills) | `plugins/lean4/skills/lean4` | `3f913c66251b8712bb58e6ce83a453fa96e3f94f` | MIT |

None of these upstream repositories ships a `NOTICE` file.

## LemmaScript guidance

`apps/skills/core/lemmascript-typescript/references/annotations.md` and `claimcheck.md` describe LemmaScript's `//@`
annotation language, the `lsc` commands and `lsc claimcheck`. PDD Kit wrote them from these MIT-licensed sources, and
copies no text from them:

| Source | Revision | License |
| --- | --- | --- |
| [midspiral/lemmascript](https://github.com/midspiral/lemmascript): `SPEC.md`, `SPEC_LEAN.md` and `tools/src/` | commit `736fb7ce5ef89555b566bdbcca0c8fe057fbb205` (0.6.6) | MIT, Copyright (c) 2026 midspiral |
| [midspiral/lemmascript-claimcheck](https://github.com/midspiral/lemmascript-claimcheck): the npm package's `README.md` and `dist/` | `lemmascript-claimcheck` 0.2.1 | MIT, Copyright (c) 2026 midspiral |

## Source adapted from F\*

The F\* source scan follows F\*'s own lexer so that it reads generated F\* as F\* does. Two files in
`packages/core/src/backends/fstar-kit/` come from [FStarLang/FStar](https://github.com/FStarLang/FStar). Each file keeps
F\*'s copyright and license notice in its header and names its upstream path and commits. The trust gate that
`pdd-kit tool <backend> trust-gate` writes carries both files, headers included. `LICENSE-FStar.txt`, in the same
folder, holds F\*'s license, and the generated gate holds a copy of it, so a project that commits only the gate
also has the license.

| File | Upstream path | Upstream commits | What PDD Kit changed | License |
| --- | --- | --- | --- | --- |
| `fstar-scan-rules.ts` | `src/parser/FStarC.Parser.Lexer.fst` | `362e792b3aa882f1766b95c7450e3fe63081163d`, `b6b10e72d9cd42a56e5b09c25208de61119bf484` | Translated to TypeScript; blanks comments and strings and marks escapes instead of producing tokens | Apache-2.0, Copyright 2008-2025 Microsoft Research |
| `fstar-unicode.ts` | `src/parser/FStarC.Parser.Unicode.fst` | `362e792b3aa882f1766b95c7450e3fe63081163d`, `b6b10e72d9cd42a56e5b09c25208de61119bf484` | Nothing: the seven range tables are copied unchanged | Apache-2.0, Copyright 2008-2025 Microsoft Research |

The first commit is the F\* release that the C backend pins, and the second is the F\* source build that pal-csharp
pins. Both files are the same at the two commits. F\* ships no `NOTICE` file.

## Tree-sitter grammars vendored in the native module

The native module in `packages/natives/` compiles the following grammars from source files kept under
`packages/natives/vendor/`. Each folder holds the upstream license file and a `PROVENANCE` file that records the
upstream repository and commit, how the files were obtained, the SHA-256 of each kept file, and why the grammar is
vendored. None of them is modified.

| Folder | Upstream repository | License |
| --- | --- | --- |
| `tree-sitter-fstar` | [FStarLang/tree-sitter-fstar](https://github.com/FStarLang/tree-sitter-fstar) | MIT |
| `tree-sitter-just` | [casey/tree-sitter-just](https://github.com/casey/tree-sitter-just) | Apache-2.0 (the repository's `LICENSE`; its package metadata declares MIT) |
| `tree-sitter-lean` | [Julian/tree-sitter-lean](https://github.com/Julian/tree-sitter-lean) | MIT |
| `tree-sitter-perl` | [ganezdragon/tree-sitter-perl](https://github.com/ganezdragon/tree-sitter-perl) | MIT |
| `tree-sitter-verus` | [secure-foundations/tree-sitter-verus](https://github.com/secure-foundations/tree-sitter-verus) | MIT (a fork of tree-sitter-rust that keeps its license) |

## Rust crates

The native module builds on [ast-grep](https://github.com/ast-grep/ast-grep), [tree-sitter](https://github.com/tree-sitter/tree-sitter),
[napi-rs](https://github.com/napi-rs/napi-rs) and [cap-std](https://github.com/bytecodealliance/cap-std), and on the other
crates that `packages/natives/Cargo.lock` lists. Each crate is licensed under MIT, Apache-2.0, a choice of MIT or
Apache-2.0, Apache-2.0 with the LLVM exception, or another permissive license (BSD, ISC, Zlib, CC0-1.0, Unicode-3.0 or
the Unlicense). cap-std and the crates it uses offer Apache-2.0 with the LLVM exception, and `winx` on Windows uses only
that license. To list each crate with its license, run the following command:

```bash
cargo metadata --format-version 1 --manifest-path packages/natives/Cargo.toml
```

## Tools that PDD Kit downloads

PDD Kit includes none of the following tools. When you use a proof backend, `pdd-kit` downloads or builds the version
that `packages/core/src/backends/` pins, checks it, and installs it for its own use. Most tools go under
`~/.pdd-kit/tools` (or `PDD_KIT_TOOLS_HOME`). The .NET SDK and the OCaml switch that the C# backend needs come from
their own installers when your machine has none. Each tool stays under its own license.

| Tool | Project | License |
| --- | --- | --- |
| Verus | [verus-lang/verus](https://github.com/verus-lang/verus) | MIT |
| Lean 4 and elan | [leanprover/lean4](https://github.com/leanprover/lean4), [leanprover/elan](https://github.com/leanprover/elan) | Apache-2.0 |
| LemmaScript (`lsc`) | [midspiral/lemmascript](https://github.com/midspiral/lemmascript) | MIT |
| F\* and Pulse | [FStarLang/FStar](https://github.com/FStarLang/FStar) | Apache-2.0 |
| Z3 | [Z3Prover/z3](https://github.com/Z3Prover/z3) | MIT |
| KaRaMeL | [FStarLang/karamel](https://github.com/FStarLang/karamel) | Apache-2.0 |
| PAL | [FStarLang/pal](https://github.com/FStarLang/pal) | Apache-2.0 |
| pal-csharp | [FStarLang/pal-csharp](https://github.com/FStarLang/pal-csharp) | Apache-2.0 |
| TLA+ tools (TLC, SANY) | [tlaplus/tlaplus](https://github.com/tlaplus/tlaplus) | MIT |
| Apalache | [apalache-mc/apalache](https://github.com/apalache-mc/apalache) | Apache-2.0 |
| Gobra | [viperproject/gobra](https://github.com/viperproject/gobra) | MPL-2.0 (Public Domain and BSD-3-Clause exceptions listed in `LICENSE`) |
| .NET SDK | [dotnet/sdk](https://github.com/dotnet/sdk) | MIT |
| OCaml and opam | [ocaml/ocaml](https://github.com/ocaml/ocaml), [ocaml/opam](https://github.com/ocaml/opam) | LGPL-2.1 with the OCaml linking exception |

TLC and Apalache run on the Java runtime that your system already has; PDD Kit does not install one.

## Tool set releases

The `tools` workflow (`.github/workflows/tools.yml`) builds the listed tools for each platform and publishes them as
a GitHub Release tagged `tools-YYYY.MM.DD[.n]`. Each archive in the release carries two things:

- `licenses/`, with the license and notice files of everything the archive holds.
- `pdd-kit-build.json`, which names the archive's upstream sources by URL and SHA-256 or by commit.

The archives also hold these components:

| Component | Archive | Project | License |
| --- | --- | --- | --- |
| LLVM and Clang 23 libraries that `pal` loads, Clang's builtin headers, and the libraries they load from the build machine's distribution (Linux), Homebrew (Apple silicon macOS), [conda-forge](https://conda-forge.org) (Intel macOS, listed in `licenses/conda.txt`) or MSYS2 (Windows), each listed in `licenses/` | `pal` | [llvm/llvm-project](https://github.com/llvm/llvm-project) and each library's own project | Apache-2.0 WITH LLVM-exception; each other library's own license, kept in `licenses/` |
| GNU libiconv 1.18, which `pal` loads on Intel macOS, as conda-forge built it | `pal` | [GNU libiconv](https://www.gnu.org/software/libiconv/), [conda-forge/libiconv-feedstock](https://github.com/conda-forge/libiconv-feedstock) | LGPL-2.1-only. The release also carries its source archive and conda-forge's recipe, unchanged, and `licenses/libiconv/SOURCE.txt` names them |
| GNU libiconv 1.19.1, which `pal` loads on Windows, as MSYS2's UCRT64 package built it | `pal` | [GNU libiconv](https://www.gnu.org/software/libiconv/), [MSYS2](https://packages.msys2.org/base/mingw-w64-libiconv) | LGPL-2.1-or-later. The release also carries MSYS2's source package, unchanged, and `licenses/mingw-w64-ucrt-x86_64-libiconv/SOURCE.txt` names it |
| F\* and z3, inside `pal` as PAL's package bundles them | `pal` | [FStarLang/FStar](https://github.com/FStarLang/FStar), [Z3Prover/z3](https://github.com/Z3Prover/z3) | Apache-2.0; MIT |
| The Rust crates compiled into `pal`, listed in its `licenses/crates.txt` | `pal` | [crates.io](https://crates.io) | MIT, Apache-2.0, or both |
| Rust 1.100.0 and rustup | `rust` | [rust-lang/rust](https://github.com/rust-lang/rust), [rust-lang/rustup](https://github.com/rust-lang/rustup) | MIT OR Apache-2.0 |
| Eclipse Temurin JRE 21 | `temurin-jre` | [adoptium/jdk21u](https://github.com/adoptium/jdk21u) | GPL-2.0 WITH Classpath-exception-2.0. The release also carries the JRE's source archive, unchanged |
| .NET runtime 10.0 | `dotnet-runtime` | [dotnet/runtime](https://github.com/dotnet/runtime) | MIT |
| Roslyn and the other NuGet packages that `palcs` uses | `pal-csharp` | [dotnet/roslyn](https://github.com/dotnet/roslyn) and [nuget.org](https://www.nuget.org) | MIT |
| The OCaml runtime, linked into F\* | `fstar` | [ocaml/ocaml](https://github.com/ocaml/ocaml) | LGPL-2.1 with the OCaml linking exception |
| GMP 6.3.0 (macOS: built from source; Windows: the F\* release's DLL), also inside `pal` with F\* | `fstar`, `pal` | [gmplib.org](https://gmplib.org) | LGPL-3.0-or-later OR GPL-2.0-or-later. The release also carries its source archive, unchanged, and `licenses/` names it |
| zstd 1.5.7 (macOS) | `fstar` | [facebook/zstd](https://github.com/facebook/zstd) | BSD-3-Clause OR GPL-2.0 |
| LemmaScript's npm dependencies | `lemmascript` | [npmjs.com](https://www.npmjs.com) | Each package's own license, kept in its folder |
| Mathlib, Velvet and the other Lake packages that LemmaScript uses | `lemmascript-lake` | [leanprover-community/mathlib4](https://github.com/leanprover-community/mathlib4) and the packages LemmaScript's `lake-manifest.json` names | Each package's own license, kept in its folder (mathlib: Apache-2.0) |
| Gobra and Viper (Silver, Silicon, Carbon, ViperServer), plus Go stdlib stubs | `gobra` | [viperproject/gobra](https://github.com/viperproject/gobra) | MPL-2.0; Go Authors BSD-3-Clause for `stubs/sync` and `builtin/` |
| Z3 4.16.0 for Gobra | `gobra-z3` | [Z3Prover/z3](https://github.com/Z3Prover/z3) | MIT |

The `pal` archive is PAL's own package, as PAL's `make package` (`opt/package.sh`) builds it at the pinned commit, unchanged.
