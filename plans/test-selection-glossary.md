[Module](__plan__.md)

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## File selection

**Unit file**:
A path in the input's `file` field, such as a.ts. The `present` flag records whether the caller found it.
_Avoid_: test only

**Beside file**:
The candidate test path in `beside`, such as a.test.ts. The caller sets `marked` when it reads a marker in that file.
_Avoid_: every test in the package

**SPOT marker**:
The text `pdd_spot` or `pdd_refute`. The caller searches for either substring, not a parsed test declaration.
_Avoid_: proof

**Found**:
[One observation](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L11-L12) with `file`, `present`, `beside` and `marked`. The contract places no condition on agreement among records.
_Avoid_: filesystem snapshot

**selectSpotFiles**:
The [selector](packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md#invariants) from an array of **Found** records to a list of path strings. A marked path can qualify even when its own unit is missing.
_Avoid_: file reader

**CI source check**:
A [check of tracked files](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L78) before continuous integration divides the units. A committed unit has a tracked generated definition.
_Avoid_: proof of the selector

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proven against it.

**Formal model**:
A description of the code's behaviour in a modelling language, checked in place of the code.

**Checker**:
Lean checks the [proofs](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.proof.lean#L7-L116) of the selector and six examples on LemmaScript's translation. Node tests run the TypeScript.
_Avoid_: test runner for both

**Refuted test**:
A wrong claim that Lean did not prove with the gate's proof attempts after removing `//@ skip`. Failure to find a proof alone does not prove the opposite.
_Avoid_: exhaustive proof search

**Differential test**:
A comparison of two results on the same input, such as the [ordered lists](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/test/spot-file-rules-domain.test.ts#L12-L33) from seed 109.
_Avoid_: proof for all inputs

**ensures**:
A statement about `\result`, the array the [selector](packages/core/backends/lemmascript/spot-file-rules/select-spot-files.md#invariants) returns. The operator `==>` means “if the left side holds, the right side holds.”
_Avoid_: caller requirement

**nat**:
A nonnegative integer, such as index 0. The `type` annotations give the loop counters this type.
_Avoid_: arbitrary JavaScript number

**forall**:
A condition for every value, such as every index less than the array length.
_Avoid_: one example

**exists**:
A condition that at least one value meets, such as the index of a.ts in the result.
_Avoid_: exactly one

## Relationships

- Each **Found** record names one **unit file** and one **beside file**.
- Zero or more records can name the same path. At most one entry in the result names it.
- A path listed as a unit qualifies if any record lists that unit as present. A marker alone cannot qualify that path.

## Flagged ambiguities

- “Read once” means one entry per selected string. Discovery can read a shared file twice before calling the selector.
- “Same file” means equal path strings. Different spellings or links to one file need not match.
- “Marked” includes a file with only wrong claims. A read exception leaves the flag false.
- Local commands look for a.test.ts beside a.mts or a.cts. The [CI pairing rule](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L26-L32) instead keeps the extension. A separate scan checks files with `//@` line comments outside two fixture folders.

## Trusted Computing Base

**Translation and values** *(assumed)*:
LemmaScript translates the TypeScript faithfully for plain, dense arrays of data records and unchanged built-ins. The comparison with Node assumes safe integer arithmetic, representable array sizes and strings within the Basic Multilingual Plane. → [`spot-file-rules.ts:12-56`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/spot-file-rules.ts#L12-L56)

**File discovery** *(assumed)*:
For the checks to cover real files, the caller must supply correct paths and flags. The proof does not check read failures or concurrent changes. → [`index.ts:309-322`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L309-L322)

**Local build and check** *(assumed)*:
The local build must find the marked file. The check step must pass the selected paths to the checker and report its result. Tests cover these calls, not a proof. → [`index.ts:225-246`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L225-L246), [`index.ts:295-326`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/packages/core/src/backends/lemmascript/index.ts#L295-L326)

**CI file discovery** *(assumed)*:
CI must read the complete tracked list and match each source to its generated file. This check does not inspect untracked files. → [`unit-sources.ts:59-94`](https://github.com/githubnext/pdd-kit/blob/da8f7f7505ee6bfdddac511e7eead91592a15448/.github/scripts/unit-sources.ts#L59-L94)

</details>
