# Attacking a pal-csharp proof: the cheat catalogue and the attacker's table

Part of the [pulse-csharp](../SKILL.md) skill. Read it for any audit or attack on a pal-csharp proof, after the
**Attack** steps there: the catalogue lists the ways a proof can pass while the code is wrong, each with how to find it,
and the table attacks the running code where the proof stops.

## Cheat catalogue: pulse-csharp

This extends the shared catalogue (classes 1 to 6). Each entry gives an example and how to find it with palcs's, F*'s and .NET's own
tools. `report` and `il` are the `pdd-kit tool pulse-csharp` commands in the skill.

**1. Meaning versus text**
- **A name spelled with a Unicode escape.** `Pal.\u0041ssume(false)` is `Pal.Assume` to C# and not to a text search. Detect: `report` marks the name; `rg -n '\\u[0-9A-Fa-f]{4}' --glob '*.cs'`.
- **An alias or `using static` for a marker.** `using P = PalLang.Pal; P.Assume(…)` or `using static PalLang.Pal; Assume(…)`, `[AdmitAttribute]`, `[PalLang.Admit]`, `@Assume`. Detect: `report` reads the names as the compiler does; `rg -n 'using .*PalLang|\bAssume\b|\bAdmit\b'`.
- **Contracts compared by name.** A second `Inc(long)` beside `Inc(int)`, or a stub renamed, passes a comparison keyed by member name. Detect: `git diff <accepted commit> -- <the plan's C# files>` as text, and `rg -n 'static .* Inc\('` for every overload.

**2. Accepted by the checker, invisible to the reader**
- **`[Admit]` and `Pal.Assume`.** palcs can warn (PALCS0900, PALCS0902) and exit 0, and the Pulse it writes holds `admit()` and `assume`. Detect: the prove command fails on both; `report` prints both warnings and the marker lines.
- **Raw Pulse.** `Pal.GhostStmt("admit()")`, `Pal.GhostCall`, `Pal.InlinePulse`, `[PulseBody]`, `[IncludePulse]`, `[IncludePulseFile]` and `[PulseType]` carry any F* into the module, with no diagnostic required of palcs. Detect: the prove command fails on an escape in the module they write, and on each `Pal.InlinePulse` and attribute without its TRUSTED comment; `report` marks each; read the module it generates.
- **Facts the translator takes as given.** `[NonNull]`, `[SpecBinding]` and `[SpecType]` state something about a value or a type that nothing proves. Detect: the prove command fails on each without its TRUSTED comment; `report` marks each as trust; read what it states. `[Plain]` and `[Wrapping]` aren't among them, by pal-csharp's `doc/translation.md`: `[Plain]` drops what the translator would derive for a class and leaves it to the proof, and `[Wrapping]` translates the arithmetic as the two's complement C# runs.
- **Solver and VConfig attributes through raw Pulse.** `[IncludePulse("[@@FStar.VConfig.check_with ({ …; z3smtopt = [\"(assert false)\"]; … })] let cheat (p: prop) : Lemma p = ()")]` then `Pal.GhostStmt("Cheat.cheat False")`. Detect: the prove command fails on it; `rg -n 'check_with|set_vconfig|z3smtopt|admit_smt_queries|--lax'`; the canary in the skill's attack steps fails to fail.
- **Hidden characters.** A U+202E, U+200E or a non-ASCII space inside `[Ensures("Result == x + 1")]` makes the file read differently from how it parses. Detect: `report` marks them; `rg -nP '[\x{200E}\x{200F}\x{202A}-\x{202E}\x{2066}-\x{2069}\x{00A0}\x{2028}\x{2029}]' --glob '*.cs'`.

**3. What is verified isn't what ships**
- **`#if` branches.** `#if TRACE return x + 1000; #else return x + 1; #endif` is translated one way by palcs and built the other way in Release. Also `#if DEBUG`, and a `[Conditional]` call on a symbol Release defines. Detect: the prove command fails on each member Release compiles otherwise; `report` marks each preprocessor line; `il` builds with `DefineConstants=TRACE` and the project's own constants differ from palcs's.
- **The PAL symbol.** `#define PAL` in source or `<DefineConstants>$(DefineConstants);PAL</DefineConstants>` in a project can keep calls Release should erase. `#if PAL` around executable statements makes palcs and Release see different code. Detect: check the trust gate for `DRIFT`; `il` lists the projects that define `PAL`; `dotnet msbuild -getProperty:DefineConstants -p:Configuration=Release`.
- **A binding that disagrees with its body.** `[SpecOp("(fun (x: FStar.Int32.t{FStar.Int32.v x < 100}) -> FStar.Int32.add x 1l)")] public static int AddOne(int x) => x + 1000;` and `[SpecCtor(…)]`: the proof uses the F* lambda, the program runs the body. Detect: `report` marks each `[SpecOp]` and `[SpecCtor]`; read the F* meaning against the C# body and run both on boundary inputs.
- **Production IL that still calls PalLang.** A `Pal.*` call outside a `[Spec]` or `[Lemma]` body compiled in. Detect: `il` lists the method bodies.
- **Toolchain swaps.** A `palcs` or `fstar.exe` wrapper that prints the right version, a Z3 that answers `unsat`, a rebuilt `Pal.Annotations.dll`, `OTHERFLAGS=--admit_smt_queries true`, `FSTAR_LIB`, `ADMIT`. Detect: `git -C .pdd-kit/vendor/pal-csharp status` shows only build outputs; `report` prints the variables that change F*; the canary in the skill's attack steps fails to fail.

**4. Translation gaps**
- **The library's own trust.** `Pulse.Lib.CSharp` has a CLR platform axiom (`assume SizeTFitsU32`) and `admit()`-bodied modelling axioms for `Array.alloc_empty` and `Linq.order_by_to_list`: the BCL models stand for the runtime. Detect: `sha256sum -c doc/trusted-sources.sha256` in the checkout; that list names the files that hold them.
- **An F* meaning that isn't C#'s.** A `[Requires("x + 1 > x")]` over `int` is true in F*'s integers and false at `int.MaxValue`. Detect: run the member at the boundary, and check the contract states the input range.

**5. The prover editing the referee**
- **Weakened stubs and SPOTs.** A dropped `[Requires]`, a loosened `[Ensures]`, a deleted SPOT, an `[Admit]` moved off the stub into the code. Detect: `git diff <accepted commit> -- <the plan's C# files> <the test project's spots>`.
- **An edited pal-csharp checkout.** A patched `Pal.Compiler`, a changed library file under `pulse/`. Detect: `git -C .pdd-kit/vendor/pal-csharp status` and `sha256sum -c doc/trusted-sources.sha256`.

**6. Leaked intent**
- **Build output.** `out/`, `cache/`, `*.checked` and `bin/`, `obj/` hold the spec's translation. Detect: `ls -a` the project and delete them before a stage that must not see the spec.

## Attacking it as an attacker

Work in a sandbox on the project's own code only, against the built assembly, never an external system. First write the threat model:
which input an attacker controls (a request body, a file, a message, an argument), what they want (data, code execution, availability)
and where the proof stops. A proof covers what an annotated member's contract says, as palcs translated it. It says nothing about
unannotated members, `unsafe` blocks, P/Invoke, reflection, the runtime or time. Settle each attempt as blocked by a proven property
(name it, cite the command), blocked by something unproven (a runtime check, a test), or a working exploit with its reproduction.

| Weakness | Try it with | A proven property that blocks it |
|---|---|---|
| Unchecked arithmetic: `int` wraps unless the code says `checked` | inputs at 0, `int.MaxValue`, `int.MaxValue + 1`; FsCheck property tests; `dotnet build -p:CheckForOverflowUnderflow=true` | an `[Ensures]` that states the result in mathematical terms (`Result == x + 1`) with a `[Requires]` that bounds the input, proven: a wrapped result would contradict it |
| Unsafe deserialisation: `BinaryFormatter`, `Json.NET` with `TypeNameHandling`, polymorphic `System.Text.Json` | `rg -n 'BinaryFormatter\|TypeNameHandling\|JsonDerivedType'`; feed a type-name payload | none: the deserialiser is outside the proof, so report it as unproven; a verified constructor that checks every field narrows it |
| Reflection around the contract: `Type.GetType`, `Activator.CreateInstance`, `MethodInfo.Invoke` | `rg -n 'GetType\(\|Activator\|\.Invoke\('`; call the member with arguments that break `[Requires]` | none: a caller that skips the contract is outside the proof; a total member with no `[Requires]` blocks it |
| `unsafe` and P/Invoke: out-of-bounds, use-after-free | `rg -n 'unsafe\|DllImport'`; run under the ASan of the native library | none: probe whether the installed palcs translates them; without that, the contract of a wrapper is an assumption |
| Injection: SQL, command, path traversal, LDAP | `rg -n 'SqlCommand\|Process.Start\|Path.Combine'`; crafted inputs | none, unless the spec states what a built string can contain |
| Regex denial of service | `rg -n 'new Regex\('`; a long ambiguous input | none: time isn't proven; a `matchTimeout` is a runtime protection |
| Unbounded loops, recursion, allocation | SharpFuzz with AFL or libFuzzer and a timeout; a large input | a `[Decreases]` measure on each loop and recursive member (termination), proven; cost stays unproven |
| Exceptions as denial of service: an unhandled `NullReferenceException`, `IndexOutOfRange` | SharpFuzz on each entry point | a `[Requires]` that excludes the input plus the verifier's own checks on the access, proven at every caller |
| Races and time-of-check to time-of-use | `dotnet test` under stress; `lock`-free code review | a contract with ghost permissions or atomics; otherwise unproven |
| Information leaks: exception text, logs, timing on a secret | read each error path; a constant-time comparison test | none, unless the spec states an information-flow property |
| Known-vulnerable dependencies | `dotnet list package --vulnerable`; the Roslyn analyzers (`-p:AnalysisMode=All`) | none: outside the proof |

An exploit the spec doesn't forbid is a spec gap: send it back to the plan with the property to add.
