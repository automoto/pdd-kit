---
name: pulse-csharp
description: >
  Specify, prove and audit a project's own C# in place with pdd-kit's pal-csharp backend:
  [Requires]/[Ensures] on the real members, PalSpecs.cs, // TRUSTED: comments, pdd_spot proof tests,
  palcs and F* runs, PALCS diagnostics, and audits for hidden admits, #if drift or PalLang in
  production IL. Toolchain setup is pdd-setup's.
license: MIT
---

# C# verified with pal-csharp, palcs and F*

pulse-csharp verifies C# in place. Ordinary C# carries separation-logic contracts as PalLang attributes (`[Requires]`,
`[Ensures]`, `[Invariant]`, `[Decreases]`) and `Pal.*` calls, `palcs` turns each translated member into one Pulse module,
and pal-csharp's own F* build checks every module. `Pal.Assert`, `Pal.Invariant`, `Pal.GhostStmt` and the other
intrinsics marked `[Conditional("PAL")]` vanish when `PAL` is undefined, arguments included. The others aren't
conditional and throw if they run: the value-returning ones (`Pal.Old`, `Pal.Implies`, `Pal.Forall` and the rest) and
some `void` ones, such as `Pal.Protocol`. Keep those inside a conditional call or an attribute string: a stock build
keeps any other call to them, which throws when it runs. Run `pdd-kit tool pulse-csharp il <file.cs>…` to check the
listed files for remaining calls outside `[Spec]` and `[Lemma]`. Which intrinsics carry `[Conditional]` is in
`src/Pal.Annotations/Pal.cs` in the pal-csharp checkout. The contract attributes (`[Requires]`, `[Ensures]` and the
rest) describe verification and don't erase runtime calls. pal-csharp ships no skill of its own, so this
one holds the annotation basics, where things go, the commands, the proof, how to attack it and the ways a proof goes
wrong. Load the F* skills (`fstarverifier`, `proofdebugging`, `smtprofiling`, `specreview`) for a stuck F* goal, and
[attacking.md](references/attacking.md) for an audit or an attack.

A proof claim needs a real run of palcs and F* on the code that ships. A clean palcs exit proves nothing: diagnostics such as
those for `[Admit]` (PALCS0900) and `Pal.Assume` (PALCS0902) can be warnings that still exit 0, so read `diagnostics.json`, F*'s
`Verified module:` lines and what the C# marks as trusted. Never weaken a contract, a SPOT or a published spec to make a proof
pass; report a needed change instead. A unit palcs refuses with an error-level PALCS diagnostic is a TLA+ model if a state machine,
else a trusted boundary; the plan names the diagnostic.

## Where things go

Everything lives in the user's projects, with no folder of its own.

- **A member's contract** is its `[Requires]` and `[Ensures]`, on the member itself in the user's C#; a plan's stub keeps
  `[Admit]` on the body until it is proven. `[Admit]` and `Pal.Assume` pass the check and never prove, whatever comment
  they have.
- **The project's spec file, `PalSpecs.cs`,** holds shared specifications and contracts for outside calls. Reserve
  `#if PAL` for whole ghost declarations that Release never has to bind, such as helpers used only in contract strings.
  Keep any `[Spec]` or `[Lemma]` named by C# code visible to both compilers, even in an erased call. Don't put
  `#if PAL` around statements inside an executable member: that changes the code the trust gate compares.
- **Lemma calls.** Mark every lemma `[Conditional("PAL")]` yourself, whether or not the
  installed pal-csharp's `[Lemma]` declaration carries it (read it in PalLang's source to see): the check and CI fail on
  a `[Lemma]` without it (only `Conditional` itself counts, unqualified or as `System.Diagnostics.Conditional`, not
  through a `using` alias), and on attributes, or the gap before their member, written with a character outside ASCII, a
  form feed or a vertical tab outside a string or comment, so write them with spaces and tabs, and on a line holding a
  character C# reads as a line break, U+0085, U+2028, U+2029 or a carriage return inside it. They also fail on an
  attribute after code on its line, such as `{ [Lemma]`, on a name spelled with a Unicode escape, and on a `using` alias
  of `LemmaAttribute`, so start each member's attributes on a line of their own and write `[Lemma]` without an alias.
  The trust gate fails on a `[Lemma]` without it too, as the compiler binds the attribute in the Release build, and on
  any `[Lemma]` on a local function or a lambda. `il` shows the stock build keeps no call into `PalLang` outside
  `[Spec]` and `[Lemma]` bodies. No project defines `PAL` for its own build: only palcs does.
- **The plan's words above each promise.** The `//` comment above each `[Ensures]` that states one of the plan's
  invariants is that invariant's sentence, word for word, as the plan titles its fold. One invariant over several
  clauses carries it above the first; a clause that states none by itself carries none, and a fact the build needs
  opens with `// Note:`. `pdd-kit tool plan check` refuses any other promise comment.
- **Why an assumption is safe** goes in a `// TRUSTED: <why>` comment directly above each use of what pal-csharp takes on
  trust, one per use: `[PulseBody]`, `[IncludePulse]`, `[IncludePulseFile]`, `[PulseType]`, `[SpecBinding]`, `[SpecType]`,
  `[SpecOp]`, `[SpecCtor]`, `[SpecCase]`, `[RegionOp]` and `[NonNull]`, as the compiler binds them in palcs's own
  compilation (an alias, a `global using`, a partial class or a Unicode escape is the attribute it names, and a string
  never is), and each `Pal.InlinePulse` palcs's IR shows, a contract's string included.
- **SPOTs and client proofs** are the project's own tests, beside its test project, as **Specify** shows.
- **The verifier**: pal-csharp is built under `.pdd-kit/vendor/pal-csharp`
  (or where `PDD_KIT_PALCS_HOME` points): `palcs` at `src/Pal.Tool/bin/Debug/net10.0/palcs`, its F* at `tools/fstar/bin/fstar.exe`
  (built from source by pal-csharp's `make tools`, recorded in `tools/fstar/version.txt`) and the checked Pulse library
  under `pulse/_cache`. F\*'s own libraries (ulib and Pulse's) are built with their proofs admitted (`ADMIT=1`), as the
  F\* team builds its releases, so they are trusted as F\* ships them. pal-csharp's Pulse library and every module of
  the unit are checked. Check these facts against the installed pal-csharp.

## Use the same annotations in production and proofs

Run `pdd-kit tool pulse-csharp source --list` to find the exact pal-csharp commit. `palcs` loads its own
`Pal.Annotations` assembly, not the dependencies your project restores. Use annotations from that same commit in
both builds. Don't copy individual attribute definitions or substitute stubs.

- **NuGet.** Pin the exact package version in a `PackageReference` on an approved feed. CI recognizes the upstream
  ID `FStarLang.PalCSharp.Annotations`, but the name alone doesn't establish availability or the source commit.
  If no matching package is available, pack `src/Pal.Annotations/Pal.Annotations.csproj` from the pinned commit
  as `Pal.Annotations` for a private feed, or use a project reference instead.
- **Source.** Add a `ProjectReference` to `src/Pal.Annotations/Pal.Annotations.csproj` in a checkout fixed at that
  commit. For an existing assembly reference, use that build's `Pal.Annotations.dll`.

Record the source URL, commit and SHA-256 hashes of the assembly and any package. When redistributing the
annotations, include the Apache-2.0 license, preserve applicable copyright and `NOTICE` text, and include the
required licenses for bundled dependencies.

## Commands

Check a unit by translating its C# and then checking each module F* gets, interfaces first (printed by
`pdd-kit tool pulse-csharp knowledge`). Both tools are pal-csharp's own builds in its checkout. An `fstar.exe` on
`PATH` is another build (pdd-kit's PAL setup installs F\*'s release there), not the one pal-csharp checked its Pulse
library with, so a run with it isn't pal-csharp's check.

To check a unit by hand, run:

```sh
PALCS="${PDD_KIT_PALCS_HOME:-.pdd-kit/vendor/pal-csharp}"
# One palcs run for the code and its spots; its exit code isn't the verdict.
"$PALCS/src/Pal.Tool/bin/Debug/net10.0/palcs" -o out Unit.cs UnitSpots.cs
# Read every PALCS code in it.
cat out/diagnostics.json
# Check every module palcs wrote, interfaces first, with pal-csharp's own F*.
FSTAR="$PALCS/tools/fstar/bin/fstar.exe"
CACHED=Prims,FStar,Pulse,Pulse.Main,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore
for f in out/*.fsti out/*.fst; do
  "$FSTAR" --cache_checked_modules --cache_dir cache \
    --already_cached "$CACHED" \
    --include "$PALCS/pulse" --include "$PALCS/pulse/_cache" --include out \
    --report_assumes warn "$f"
done
```

Replace `Unit.cs` and `UnitSpots.cs` with the unit's files and its spots file.

The prove command from `pdd-kit tool pulse-csharp knowledge` is the same run with F*'s messages as JSON, then the trust
gate: `pdd-kit tool pulse-csharp trust` in prove, and in CI the committed `.github/pdd-kit/trust-gate.mjs`, which
`pdd-kit tool pulse-csharp trust-gate` writes. It fails on any error palcs reports and on PALCS0900 and PALCS0902; on any
335 or 296 F* reports; on any `admit`, `assume`, `magic`, solver override (`check_with`, `set_vconfig`, `z3smtopt`,
`z3cliopt`, a tactic's `set_options`) or option beyond a solver limit in the generated F*, an `[IncludePulse]`'s or
`[PulseBody]`'s Pulse included; and unless each of those uses carries its own TRUSTED comment, with no TRUSTED comment
anywhere else. It also fails unless what palcs proved is what the project's Release build compiles, as `dotnet msbuild`
evaluates it (its symbols, language version, global usings and files). Ordinary members must have the same tokens,
bindings and types in both builds. A `[Spec]` or `[Lemma]` may be absent from Release, but if present it must still be
ghost. `[Conditional]` affects calls, not method declarations: the gate compares ordinary conditional methods too.

At a call site, C# omits a conditional call and all argument evaluation only if none of its symbols is defined.
That doesn't make the call ghost in the proof. Check `LowerCallStatement` in `src/Pal.Compiler/Frontend/StmtLowerer.cs`:
`palcs` can execute an ordinary conditional method and its arguments in the proof even when Release drops them.
Don't rely on a mutation in such a call. Conversely, if `palcs` drops `Debug.Assert` or `Debug.Fail` but Release
defines `DEBUG` and keeps the call, the gate reports `DRIFT`.

Keep ghost expressions inside calls that **both** sides omit at runtime, such as `Pal.Assert` or a conditional
`[Lemma]` with `PAL` undefined in Release. The gate still checks tokens, bindings and types inside the arguments,
including nested calls and lambdas. Declaring a method in the `PalLang` namespace doesn't make it an intrinsic.

The gate also fails on `[Wrapping]` where Release checks overflow (`CheckForOverflowUnderflow`), since the checked build
throws where palcs takes the arithmetic to wrap. Prove compares the project above the unit's first file; CI translates
each project that references the annotations, its files as MSBuild compiles them with `PAL` defined, compares it with its
Release build, file for file too, and fails on a C# file that names PalLang and no such project compiles. Check what the
installed palcs compiles the files it is given against (`src/Pal.Compiler/Frontend/Loader.cs`, see **Find out what pal-csharp supports**, and a probe file
that uses a test framework or a NuGet package): where it loads only the .NET framework and pal-csharp's annotations,
keep the files it translates free of other assemblies.

Two .NET SDKs can be in play. pdd-kit's own .NET projects (palcs's build, the program the trust gate reads palcs's
compilation with, and the `il` tool's stock build) run only the SDK pdd-kit pins: each writes a `global.json` that pins it
with no roll-forward. pdd-setup installs that SDK in its own folder in pdd-kit's tools folder, and these projects take
its `dotnet` from there, else from PATH; when neither runs the pinned SDK, they stop and name how to install it.
palcs itself runs only on that folder's `dotnet`, never on the machine's .NET or through its own launcher. When the
folder doesn't have the SDK, pdd-kit installs it there first; when that install fails, it stops and names the SDK, its
version and the error. That `dotnet` keeps its first-run setup and NuGet's packages in a folder inside the SDK's own, not
in HOME, so a fresh or sandboxed HOME doesn't break it.
The project's own build, and the gate's `dotnet msbuild` evaluation of it, use the SDK the project's own `global.json`
selects, the one its real build uses, so what the gate compares is what ships. The `compared` line of the trust account
names that SDK. For the project's own build, `dotnet` comes from PATH's absolute folders only.

| Tool | What it prints |
|---|---|
| `pdd-kit tool pulse-csharp report <file.cs>…` | palcs's diagnostics, F*'s messages and escape reports per module, and the lines of the C# and the generated F* that carry the markers in the cheat catalogue |
| `pdd-kit tool pulse-csharp il <file.cs>…` | the unit built as a stock library with `PAL` undefined, and every method body outside `[Spec]` and `[Lemma]` that still calls into `PalLang`; then each `.csproj` around it whose `DefineConstants` include `PAL` |

## The work

**Scope.** Specify and prove only the functions the plan or request names, and the callees their proofs need. Leave
every other function as it is, even one the same file or its tests use; when a callee needs a contract the request
doesn't settle, say so and stop rather than choose one. When the files palcs translates also hold members you leave alone, add
`[assembly: TranslateAnnotatedOnly]` once: palcs then translates only the members that carry a pal-csharp attribute, and
refuses a translated member that calls one left alone.

**Model.** There is no model to write: the C# is the program. Contracts and loop annotations sit on the members that ship. Each
entrypoint in scope (a controller action, a public method, a handler) is annotated and proven as itself; each call it makes outside
verification is a contract palcs takes on trust, a trusted piece. Mark each line you port `// src: <source line>` and each
annotation or helper you add `// synth: <what it is for>`. Before you call a construct unsupported, read palcs's source and
probe it (see **Find out what pal-csharp supports**). A unit palcs refuses is not rewritten here; name the PALCS code. A state machine
becomes a TLA+ model as itself; other code is a trusted boundary.

**Specify.** A contract is the member's `[Requires]` and `[Ensures]`, ownership first, then the functional clauses, in the
C# expression syntax palcs reads (`Result` for the return value, `Pal.Old` for a pre-state; C# has no `==>`, so an
implication is `Pal.Implies(a, b)`, which palcs translates to `==>`, or `!a || b`). `int` arithmetic carries a no-overflow obligation, so a contract over `int` either bounds its inputs
or states the result in terms that can't overflow. A SPOT is a proof-oriented test that pins one exact answer, in two
files: a static class with no test-framework dependency, which palcs translates with the code so it sees the callee's
contract and not its body, and a test the runner sees, since `Pal.Assert` is erased without `PAL`:

```csharp
// tests/Shipping.Tests/ShippingSpots.cs: no `using Xunit;`, so palcs can translate it.
using PalLang;
using Shipping;

public static class ShippingSpots
{
    // pdd_spot: 25 items in boxes of 10 need 3 boxes.
    public static int BoxesForTwentyFive()
    {
        int r = Packing.Boxes(25, 10);
        Pal.Assert(r == 3);
        return r;
    }

#if PDD_REFUTE_BOXES_ROUND_DOWN
    // pdd_refute: boxes_round_down
    public static int RefuteBoxesForTwentyFive()
    {
        int r = Packing.Boxes(25, 10);
        Pal.Assert(r == 2);
        return r;
    }
#endif
}

// tests/Shipping.Tests/ShippingSpotTests.cs: the runner checks the real code gives the same answer.
public class ShippingSpotTests
{
    [Xunit.Fact] public void BoxesForTwentyFive() => Xunit.Assert.Equal(3, ShippingSpots.BoxesForTwentyFive());
}
```

The refuted twin, the same call with a wrong answer, sits inside `#if PDD_REFUTE_<NAME>`, which palcs never defines: to
check it, translate a scratch copy with that line turned into `#if PAL`, and F* must reject it. If the SPOT itself fails,
the contract doesn't pin the answer. A SPOT that admits or assumes anything of its own proves nothing.

**Prove.** Annotate the C#: loop invariants (`[Invariant]` or `Pal.Invariant`), measures and lemmas, never a weaker contract. Run palcs,
then F* one module at a time with `--report_assumes warn`, and read palcs's `diagnostics.json` and F*'s messages. A goal F*
can't close is stuck, never admitted.

**Induction for a pure property.** Inspect the generated F* and `EmitLemma` in `src/Pal.Compiler/Emit/PulseEmitter.cs`.
If the emitted body is `()`, a recursive call in the C# lemma hasn't supplied an induction step. If the project
requires a C#-only proof, report the open goal. If it permits a reviewed F* proof:

1. Define the recursive specification in C# with `[Spec(Recursive = true)]`, its bounds and `[Decreases]` measure.
   State the general theorem with `[Requires]` and `[Ensures]` on a `void` `[Lemma]` marked `[Conditional("PAL")]`.
2. Give that lemma an empty C# body and a `[PulseBody]` containing a local F* `let rec` lemma. Prove the base case,
   use the induction hypothesis on a strictly smaller argument, and give the helper a `decreases` measure. Apply it
   to the symbolic inputs via `$(name)`, not just to concrete examples.
3. Put a separate `// TRUSTED: <why>` above `[PulseBody]`. F* checks the supplied proof, not the C# lemma body.
   Review the generated definitions, parameter bindings, bounds and theorem against the intended contract. Run prove,
   check the trust account and confirm F* rejects a false variant in a scratch copy.

**Attack**, as a verifier or an adversary:
1. Run `check` yourself and read `diagnostics.json` and F*'s lines. A `Verified module` line for every module palcs wrote, `TranslationErrors` included, is the evidence.
2. Run `pdd-kit tool pulse-csharp report` on the unit. Read every `PALCS0900` and `PALCS0902`, and every marker line: `[Admit]`, `Pal.Assume`, `Pal.GhostStmt`, `[PulseBody]`, `[SpecOp]` and the rest are trust.
3. Run `pdd-kit tool pulse-csharp il` and read what the production IL still calls in `PalLang`, and which projects define `PAL`. Read every `#if` against the symbols the shipped build defines (.NET defines `TRACE` in Release too).
4. Compare each stub's and SPOT's text with the plan's accepted commit (`git show <commit>:<the user's file>`), never with the worktree's copy.
5. Write your own SPOTs, each with the exact answer. Negate the goal, install a violating input as a `[Requires]`, and try to prove it: a proof is the counterexample. Call the shipped build on the same inputs.
6. Mutation-test the spec: while planning, `pdd-kit tool pulse-csharp mutate --kind spec` on the member's `[Requires]` and `[Ensures]` strings in the user's file with the SPOTs, the soundness and completeness checks over the plan's intent examples (T), and your held-out checks as the check and the SPOT files named with `--input`; after the proof, `--kind code` on the implementation with `prove` as the check and the spec and proofs named with `--input`. A mutant that survives is a clause or a behavior nothing pins. While you fix survivors, rerun with `--sample <n>` or `--budget <seconds>`, which stop at the first survivor; `pdd-kit tool pulse-csharp spec-quality` judges only a full run, so run the full set once, without either, before it. Keep your held-out checks in your scratch folder and pass that folder to `spec-quality` with `--scratch`: outside the project, the gate reads only the files there and the plan's own files.
7. Plant a canary: `[Requires("true")] [Ensures("Result == x + 7")] public static int Canary(int x) => x + 1;` must fail. If F* accepts it, its solver or options are not pal-csharp's.
8. Hunt the cheat catalogue in [attacking.md](references/attacking.md), and attack the running code as its table shows.

## Find out what pal-csharp supports

What pal-csharp supports is checked against the installed tool: run it on a small probe, or read its source; never docs,
memory or a list. A probe is the smallest C# file with the construct, through `palcs`: an error-level `PALCS` diagnostic in
its `diagnostics.json` is a refusal, and its message names the rule. In its source, `src/Pal.Compiler/Diagnostics/Catalog.cs`
lists every `PALCS` id with its severity, the `diagnostics.Error("PALCS…", …)` call that reports one is the rule, and
`src/Pal.Compiler/Frontend/Loader.cs` says what a translation compiles against, in the pal-csharp checkout the commands use.
`pdd-kit tool pulse-csharp source` checks pal-csharp out at the commit pdd-kit builds and prints where they and its tests
are, and `pdd-kit tool pulse-csharp source fstar` does the same for its F*. `doc/translation.md`'s lists lag its rules;
cite the code or the probe.

### Search structurally with `ast_grep`

Where the `ast_grep` tool is available, prefer it to text search for `Pal.*` calls in executable C# and declarations in the
generated F*/Pulse (`$NAME` one node, `$$$` any run). In C#, a bare method or `[Requires(...)]` pattern parses as a
top-level local function, and contract strings (with any `Pal.Old(...)` in them) are skipped, so read contracts with
`report` or text search:
- C# (`.cs`): `Pal.Invariant($COND)` and `Pal.Old($E)` (calls in executable code)
- Generated F*/Pulse (`.fst`/`.fsti`): `val $NAME $$$ : $TYPE` (`val` declarations, with or without parameters), `fn $NAME $$$ { $$$ }` (unattributed Pulse functions), and `[@@$ATTR] fn $NAME $$$ { $$$ }` (attributed Pulse functions such as `[@@allow_ambiguous]`)
