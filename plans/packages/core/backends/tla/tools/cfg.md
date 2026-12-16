Status: draft

# `pdd-kit tool tla cfg` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Validates a JSON model description and prints or writes its TLC configuration.
- **Entrypoints:**
  - `pdd-kit tool tla cfg` → `cfg`, `isOperatorName`, `modelIndex`: Validates a JSON model description and prints or writes its TLC configuration.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/tla/tools/cfg.md) · [Proof strategy](../../../../../../research/packages/core/backends/tla/tools/cfg.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/tla/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** Validation checks the model description, not the operators in the TLA+ module. The stated fairness is written as a comment, not added to the specification.

**Boundary case:** Given model.json names specification Spec, "properties": ["EventuallyDone"], fairness none, symmetry Perms and checkDeadlock true, and MC.cfg contains a prior configuration, I run pdd-kit tool tla cfg model.json --out MC.cfg. The required outcome: the command explains that symmetry can hide a liveness violation, exits 1 and leaves MC.cfg unchanged.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool tla cfg` → [`cfg`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tla/tools.ts#L94), [`isOperatorName`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L71-L73), `modelIndex`

- **Description:** Validates a JSON model description and prints or writes its TLC configuration.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`tlc-config-rules.ts:71-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L71-L73)

```typescript
export function isOperatorName(text: string): boolean {
  // The model check takes a formula only as an operator's name: an ASCII letter or underscore, then ASCII letters, digits and underscores
  //@ ensures \result <==> (text.length >= 1 && isNameStart(text.slice(0, 1)) && forall(k: nat, k < text.length ==> isWordChar(text.slice(k, k + 1))))
```

[`tla-backend-rules.ts:193-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L193-L198)

```typescript
export function modelIndex(args: string[], name: string): number {
  //@ type k nat
  // The cfg tool reads the model from the first argument that is not an option and not the value after --out
  //@ ensures \result >= 0 - 1 && \result < args.length
  //@ ensures \result >= 0 ==> !isOptionWord(args[\result]) && !(\result > 0 && args[\result - 1] === name)
  //@ ensures forall(j: nat, j < args.length && (\result < 0 || j < \result) ==> isOptionWord(args[j]) || (j > 0 && args[j - 1] === name))
```

</details>

### Invariants

<details>
<summary>A temporal property combined with symmetry causes exit 1 before an existing output configuration is overwritten.</summary>

```mermaid
flowchart LR
    before["model.json names specification Spec, &quot;properties&quot;: [&quot;EventuallyDone&quot;], fairness none, symmetry Perms and checkDeadlock true, and MC.cfg contains a prior configuration"] --> call["I run pdd-kit tool tla cfg model.json --out MC.cfg"] --> result["the command explains that symmetry can hide a liveness violation, exits 1 and leaves MC.cfg unchanged"]
```

**Caption:** A temporal property combined with symmetry causes exit 1 before an existing output configuration is overwritten.

**Tests**

<details>
<summary>Scenario: the command explains that symmetry can hide a liveness violation, exits 1 and leaves MC.cfg unchanged</summary>

```gherkin
@integration @planned
Scenario: the command explains that symmetry can hide a liveness violation, exits 1 and leaves MC.cfg unchanged
  Given model.json names specification Spec, "properties": ["EventuallyDone"], fairness none, symmetry Perms and checkDeadlock true, and MC.cfg contains a prior configuration
  When I run pdd-kit tool tla cfg model.json --out MC.cfg
  Then the command explains that symmetry can hide a liveness violation, exits 1 and leaves MC.cfg unchanged
```

</details>

</details>

<details>
<summary>The model check takes a formula only as an operator's name: an ASCII letter or underscore, then ASCII letters, digits and underscores</summary>

```mermaid
flowchart LR
  A["TypeOK"] --> Y["name"]
  B["x > 0"] --> N["not a name"]
```

**Caption:** isOperatorName takes TypeOK as an operator's name and refuses the expression x > 0.

**Formal spec**

[`tlc-config-rules.ts:71-73`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L71-L73)

```typescript
export function isOperatorName(text: string): boolean {
  // The model check takes a formula only as an operator's name: an ASCII letter or underscore, then ASCII letters, digits and underscores
  //@ ensures \result <==> (text.length >= 1 && isNameStart(text.slice(0, 1)) && forall(k: nat, k < text.length ==> isWordChar(text.slice(k, k + 1))))
```

[`tlc-config-rules.ts:78-80`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L78-L80)

```typescript
export function isConstantName(text: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given name.
  //@ ensures \result <==> (text.length >= 1 && isNameStart(text.slice(0, 1)) && forall(k: nat, k < text.length ==> (isWordChar(text.slice(k, k + 1)) || text.slice(k, k + 1) === "!")))
```

**Tests**

<details>
<summary>Scenario: operators' and constants' names</summary>

```gherkin
@test @proved @spotNames
Scenario: operators' and constants' names
  Given TypeOK, _x1, 1st, Perms!, the empty text, N! and !N
  When  the name checks read them
  Then  TypeOK and _x1 are operators' names, the others aren't, and N! is a constant's name and !N isn't
```

</details>

<details>
<summary>Scenario: an expression is no operator's name</summary>

```gherkin
@test @proved @spotExpressionIsNoName
Scenario: an expression is no operator's name
  Given the text x > 0
  When  the name check reads it
  Then  it is not an operator's name
```

</details>

<details>
<summary>Scenario: an expression is an operator's name</summary>

```gherkin
@test @refuted @refuteExpressionIsName
Scenario: an expression is an operator's name
  Given the text x > 0
  When  the name check reads it
  Then  Lean can't prove it is an operator's name
```

</details>

</details>

<details>
<summary>The cfg tool reads the model from the first argument that is not an option and not the value after --out</summary>

```mermaid
flowchart LR
  a["--out MC.cfg model.json other.json"] --> m["the model is model.json, index 2"]
  b["--verbose --out model.json"] --> n["no model, index -1"]
```

**Caption:** Options and --out's value are skipped, and the first argument left is the model.

**Formal spec**

[`tla-backend-rules.ts:193-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L193-L198)

```typescript
export function modelIndex(args: string[], name: string): number {
  //@ type k nat
  // The cfg tool reads the model from the first argument that is not an option and not the value after --out
  //@ ensures \result >= 0 - 1 && \result < args.length
  //@ ensures \result >= 0 ==> !isOptionWord(args[\result]) && !(\result > 0 && args[\result - 1] === name)
  //@ ensures forall(j: nat, j < args.length && (\result < 0 || j < \result) ==> isOptionWord(args[j]) || (j > 0 && args[j - 1] === name))
```

[`tla-backend-rules.ts:27-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L27-L29)

```typescript
export function isOptionWord(arg: string): boolean {
  // Note: the rule itself, which the model rule's contract names.
  //@ ensures \result <==> arg.slice(0, 2) === "--"
```

**Tests**

<details>
<summary>Scenario: the model is the first argument that is neither an option nor --out's value</summary>

```gherkin
@test @proved @spotModelAfterOut
Scenario: the model is the first argument that is neither an option nor --out's value
  Given the arguments --out MC.cfg model.json other.json
  When  the model rule looks for the model
  Then  it is at index 2, model.json
```

</details>

<details>
<summary>Scenario: options and --out's value name no model</summary>

```gherkin
@test @proved @spotNoModel
Scenario: options and --out's value name no model
  Given the arguments --verbose --out model.json
  When  the model rule looks for the model
  Then  there is none, -1
```

</details>

<details>
<summary>Scenario: --out's value taken for the model</summary>

```gherkin
@test @refuted @refuteOutValueTakenForTheModel
Scenario: --out's value taken for the model
  Given the arguments of spotModelAfterOut
  When  the model rule looks for the model
  Then  Lean can't prove it is at index 1, MC.cfg
```

</details>

<details>
<summary>Scenario: an option taken for the model</summary>

```gherkin
@test @refuted @refuteOptionTakenForTheModel
Scenario: an option taken for the model
  Given the arguments of spotNoModel
  When  the model rule looks for the model
  Then  Lean can't prove it is at index 0, --verbose
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
