Status: draft

# `pdd-kit tool tla tlc` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs the pinned TLC checker and reports a pass, counterexample, incomplete check or error for a TLA+ model.
- **Entrypoints:**
  - `pdd-kit tool tla tlc` → `tlc`, `configGaps`, `readConfigTokens`, `tlcConfigTokens`, `optionValue`, `specIndex`, `tlcOptions`, `configFileOf`, `isCompletionLine`, `completeRun`, `tlcVerdict`, `uncheckedReasons`: Runs the pinned TLC checker and reports a pass, counterexample, incomplete check or error for a TLA+ model.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/tla/tools/tlc.md) · [Proof strategy](../../../../../../research/packages/core/backends/tla/tools/tlc.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/tla/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** A pass concerns only the model under the selected constants and constraints. It does not prove that production code implements that model.

**Boundary case:** Given Counter.cfg specifies Spec and CHECK_DEADLOCK TRUE with no invariant or property, and TLC completes with zero states left and exit 0, I run pdd-kit tool tla tlc Counter.tla -deadlock. The required outcome: the CLI prints UNCHECKED, explains that TLC checked nothing and exits 1.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool tla tlc` → [`tlc`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/tla/tools.ts#L44), [`configGaps`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L334-L338), `readConfigTokens`, `tlcConfigTokens`, `optionValue`, `specIndex`, `tlcOptions`, `configFileOf`, `isCompletionLine`, `completeRun`, `tlcVerdict`, `uncheckedReasons`

- **Description:** Runs the pinned TLC checker and reports a pass, counterexample, incomplete check or error for a TLA+ model.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`tlc-config-rules.ts:334-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L334-L338)

```typescript
export function configGaps(hasInvariant: boolean, hasProperty: boolean, hasSymmetry: boolean, checkDeadlock: boolean): string[] {
  // The configuration rule names a gap exactly when a configuration checks no invariant, no property and no deadlock, or declares symmetry while it checks a property
  //@ ensures \result.includes("checks-nothing") <==> (!hasInvariant && !hasProperty && !checkDeadlock)
  //@ ensures \result.includes("liveness-under-symmetry") <==> (hasProperty && hasSymmetry)
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "checks-nothing" || \result[k] === "liveness-under-symmetry"))
```

[`tlc-config-rules.ts:278-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L278-L287)

```typescript
export function readConfigTokens(tokens: string[]): ConfigReading {
  //@ type at nat
  // The configuration reader reads at least one invariant exactly when a token other than a keyword follows INVARIANT or INVARIANTS with no keyword between them
  //@ ensures \result.invariants.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  // The configuration reader reads at least one property exactly when a token other than a keyword follows PROPERTY or PROPERTIES with no keyword between them
  //@ ensures \result.properties.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  // The configuration reader reads symmetry as declared exactly when SYMMETRY is followed by a token other than a keyword
  //@ ensures \result.hasSymmetry <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
  // The configuration reader reads deadlock checking as off exactly when the last CHECK_DEADLOCK followed by a token other than a keyword is followed by FALSE
  //@ ensures !\result.checkDeadlock <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
```

[`tlc-config-rules.ts:205-208`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L205-L208)

```typescript
export function tlcConfigTokens(text: string): string[] {
  //@ type at nat
  // Each token the configuration reader reads is nonempty: a run of ASCII letters, digits and underscores, a token that starts with a double quote, or one other character that isn't a space
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].length >= 1 && (forall(i: nat, i < \result[k].length ==> isWordChar(\result[k].slice(i, i + 1))) || \result[k].slice(0, 1) === "\"" || (\result[k].length === 1 && !isSpaceChar(\result[k])))))
```

[`tla-backend-rules.ts:130-135`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L130-L135)

```typescript
export function optionValue(args: string[], name: string): OptionValue {
  //@ type k nat
  // A TLA+ tool's option takes the argument right after its first occurrence, and has no value when that occurrence comes last or there is none
  //@ ensures \result.given <==> exists(k: nat, k + 1 < args.length && args[k] === name && forall(j: nat, j < k ==> args[j] !== name))
  //@ ensures forall(k: nat, k + 1 < args.length && args[k] === name && forall(j: nat, j < k ==> args[j] !== name) ==> \result.value === args[k + 1])
  //@ ensures !\result.given ==> \result.value === ""
```

[`tla-backend-rules.ts:148-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L148-L153)

```typescript
export function specIndex(args: string[], name: string): number {
  //@ type k nat
  // The TLC tool checks the first argument ending in .tla that is neither --config nor the value after one
  //@ ensures \result >= 0 - 1 && \result < args.length
  //@ ensures \result >= 0 ==> isTlaName(args[\result]) && args[\result] !== name && !(\result > 0 && args[\result - 1] === name)
  //@ ensures forall(j: nat, j < args.length && (\result < 0 || j < \result) ==> !(isTlaName(args[j]) && !isOptionOrValue(args, name, j)))
```

[`tla-backend-rules.ts:167-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L167-L170)

```typescript
export function tlcOptions(args: string[], name: string, spec: string): string[] {
  //@ type k nat
  // The TLC tool hands TLC every other argument, in order, all but --config, the value after one, and the spec
  //@ ensures \result === optionsFrom(args, name, spec, 0)
```

[`tla-backend-rules.ts:184-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L184-L187)

```typescript
export function configFileOf(specPath: string): string {
  // The TLC tool reads the configuration beside the spec when --config names none, the spec's path with .cfg in place of its .tla
  //@ ensures isTlaName(specPath) ==> \result === specPath.slice(0, specPath.length - 4) + ".cfg"
  //@ ensures !isTlaName(specPath) ==> \result === specPath
```

[`tlc-outcome-rules.ts:34-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L34-L36)

```typescript
export function isCompletionLine(line: string): boolean {
  // The completion line is exactly what TLC prints when it found no error
  //@ ensures \result <==> line === "Model checking completed. No error has been found."
```

[`tlc-outcome-rules.ts:82-84`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L82-L84)

```typescript
export function completeRun(seen: TlcSeen): boolean {
  // The TLC rule counts a run as complete exactly when TLC printed its completion line and a final count with no state left on its queue, and the run has no unchecked mark
  //@ ensures \result <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
```

[`tlc-outcome-rules.ts:90-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L90-L96)

```typescript
export function tlcVerdict(seen: TlcSeen): string {
  // The TLC rule says PASS exactly for a complete run that named no violation and printed no error
  //@ ensures \result === "pass" <==> (!seen.violation && !seen.error && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  // The TLC rule says COUNTEREXAMPLE exactly when TLC named a violation, and ERROR exactly when it printed an error and named none
  //@ ensures \result === "counterexample" <==> seen.violation
  //@ ensures \result === "error" <==> (!seen.violation && seen.error)
  //@ ensures \result === "pass" || \result === "counterexample" || \result === "error" || \result === "unchecked"
```

[`tlc-outcome-rules.ts:107-120`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L107-L120)

```typescript
export function uncheckedReasons(seen: TlcSeen): string[] {
  // The TLC rule names a reason exactly when a run falls short of complete
  //@ ensures (\result.length === 0) <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  //@ ensures \result.includes("timeout") <==> seen.timedOut
  //@ ensures \result.includes("simulation") <==> seen.simulation
  //@ ensures \result.includes("depth-first") <==> seen.depthFirst
  //@ ensures \result.includes("not-completed") <==> !seen.completed
  //@ ensures \result.includes("not-counted") <==> !seen.counted
  //@ ensures \result.includes("left-on-queue") <==> (seen.counted && seen.leftOnQueue > 0)
  //@ ensures \result.includes("liveness-under-symmetry") <==> seen.livenessUnderSymmetry
  //@ ensures \result.includes("checks-nothing") <==> seen.checksNothing
  //@ ensures \result.includes("failed-exit") <==> (seen.failedExit && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.livenessUnderSymmetry && !seen.checksNothing)
  // The TLC rule names no reason but these nine codes
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "timeout" || \result[k] === "simulation" || \result[k] === "depth-first" || \result[k] === "not-completed" || \result[k] === "not-counted" || \result[k] === "left-on-queue" || \result[k] === "liveness-under-symmetry" || \result[k] === "checks-nothing" || \result[k] === "failed-exit"))
```

</details>

### Invariants

<details>
<summary>An otherwise successful TLC run is UNCHECKED if -deadlock disables the only check in the configuration.</summary>

```mermaid
flowchart LR
    before["Counter.cfg specifies Spec and CHECK_DEADLOCK TRUE with no invariant or property, and TLC completes with zero states left and exit 0"] --> call["I run pdd-kit tool tla tlc Counter.tla -deadlock"] --> result["the CLI prints UNCHECKED, explains that TLC checked nothing and exits 1"]
```

**Caption:** An otherwise successful TLC run is UNCHECKED if -deadlock disables the only check in the configuration.

**Tests**

<details>
<summary>Scenario: the CLI prints UNCHECKED, explains that TLC checked nothing and exits 1</summary>

```gherkin
@integration @planned
Scenario: the CLI prints UNCHECKED, explains that TLC checked nothing and exits 1
  Given Counter.cfg specifies Spec and CHECK_DEADLOCK TRUE with no invariant or property, and TLC completes with zero states left and exit 0
  When I run pdd-kit tool tla tlc Counter.tla -deadlock
  Then the CLI prints UNCHECKED, explains that TLC checked nothing and exits 1
```

</details>

</details>

<details>
<summary>The configuration rule names a gap exactly when a configuration checks no invariant, no property and no deadlock, or declares symmetry while it checks a property</summary>

```mermaid
flowchart LR
  A["no invariant, no property, deadlock off"] --> N["checks-nothing"]
  B["property and symmetry"] --> L["liveness-under-symmetry"]
  C["anything else"] --> Z["no gap"]
```

**Caption:** configGaps names checks-nothing for a configuration that checks no invariant, property or deadlock, and liveness-under-symmetry for a property under symmetry.

**Formal spec**

[`tlc-config-rules.ts:334-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L334-L338)

```typescript
export function configGaps(hasInvariant: boolean, hasProperty: boolean, hasSymmetry: boolean, checkDeadlock: boolean): string[] {
  // The configuration rule names a gap exactly when a configuration checks no invariant, no property and no deadlock, or declares symmetry while it checks a property
  //@ ensures \result.includes("checks-nothing") <==> (!hasInvariant && !hasProperty && !checkDeadlock)
  //@ ensures \result.includes("liveness-under-symmetry") <==> (hasProperty && hasSymmetry)
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "checks-nothing" || \result[k] === "liveness-under-symmetry"))
```

**Tests**

<details>
<summary>Scenario: a configuration that checks nothing</summary>

```gherkin
@test @proved @spotChecksNothing
Scenario: a configuration that checks nothing
  Given no invariant, no property and deadlock checking off
  When  the configuration rule names its gaps
  Then  it names checks-nothing, and no symmetry gap
```

</details>

<details>
<summary>Scenario: a property checked under symmetry</summary>

```gherkin
@test @proved @spotPropertyUnderSymmetry
Scenario: a property checked under symmetry
  Given a property and symmetry
  When  the configuration rule names its gaps
  Then  it names liveness-under-symmetry, and not checks-nothing
```

</details>

<details>
<summary>Scenario: symmetry with invariants and no property</summary>

```gherkin
@test @proved @spotSymmetryWithoutProperty
Scenario: symmetry with invariants and no property
  Given invariants, symmetry and no property
  When  the configuration rule names its gaps
  Then  it names no gap
```

</details>

<details>
<summary>Scenario: invariants, properties and deadlock checking with no symmetry</summary>

```gherkin
@test @proved @spotNoStrayGap
Scenario: invariants, properties and deadlock checking with no symmetry
  Given invariants, properties, deadlock checking and no symmetry
  When  the configuration rule names its gaps
  Then  it names no gap at all
```

</details>

<details>
<summary>Scenario: symmetry without a property is a gap</summary>

```gherkin
@test @refuted @refuteSymmetryAloneIsGap
Scenario: symmetry without a property is a gap
  Given invariants, symmetry and no property
  When  the configuration rule names its gaps
  Then  Lean can't prove it names liveness-under-symmetry
```

</details>

<details>
<summary>Scenario: a gap outside the two is named</summary>

```gherkin
@test @refuted @refuteStrayGap
Scenario: a gap outside the two is named
  Given any configuration
  When  the configuration rule names its gaps
  Then  Lean can't prove it names a third kind of gap
```

</details>

<details>
<summary>Scenario: checking deadlock checks nothing</summary>

```gherkin
@test @refuted @refuteDeadlockChecksNothing
Scenario: checking deadlock checks nothing
  Given no invariant, no property and deadlock checking on
  When  the configuration rule names its gaps
  Then  Lean can't prove it names checks-nothing
```

</details>

<details>
<summary>Scenario: the regular-expression reader and the character loops agree on every generated configuration</summary>

```gherkin
@integration @passed
Scenario: the regular-expression reader and the character loops agree on every generated configuration
  Given 40,000 seeded configurations, every scan start, and 40,000 seeded names
  When  the earlier regular expressions and the rules read each
  Then  they give the same tokens, reading, gaps and answers
```

</details>

</details>

<details>
<summary>The configuration reader reads at least one invariant exactly when a token other than a keyword follows INVARIANT or INVARIANTS with no keyword between them</summary>

```mermaid
flowchart LR
  I["INVARIANT"] --> S["Safe"] --> R["an invariant"]
  I2["INVARIANT"] --> K["PROPERTY"] --> X["no invariant"]
```

**Caption:** INVARIANT Safe reads an invariant; INVARIANT followed straight by the keyword PROPERTY reads none.

**Formal spec**

[`tlc-config-rules.ts:278-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L278-L287)

```typescript
export function readConfigTokens(tokens: string[]): ConfigReading {
  //@ type at nat
  // The configuration reader reads at least one invariant exactly when a token other than a keyword follows INVARIANT or INVARIANTS with no keyword between them
  //@ ensures \result.invariants.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  //@ ensures \result.properties.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  //@ ensures \result.hasSymmetry <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
  //@ ensures !\result.checkDeadlock <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
```

[`tlc-config-rules.ts:242-244`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L242-L244)

```typescript
export function isConfigKeyword(token: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given token.
  //@ ensures \result <==> (token === "CONSTANT" || token === "CONSTANTS" || token === "CONSTRAINT" || token === "CONSTRAINTS" || token === "ACTION_CONSTRAINT" || token === "ACTION_CONSTRAINTS" || token === "INVARIANT" || token === "INVARIANTS" || token === "INIT" || token === "NEXT" || token === "VIEW" || token === "SYMMETRY" || token === "SPECIFICATION" || token === "PROPERTY" || token === "PROPERTIES" || token === "TYPE" || token === "TYPE_CONSTRAINT" || token === "CHECK_DEADLOCK")
```

[`tlc-config-rules.ts:252-256`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L252-L256)

```typescript
export function listOf(keyword: string): string {
  //@ ensures \result === "invariants" <==> (keyword === "INVARIANT" || keyword === "INVARIANTS")
  //@ ensures \result === "properties" <==> (keyword === "PROPERTY" || keyword === "PROPERTIES")
  //@ ensures \result === "constraints" <==> (keyword === "CONSTRAINT" || keyword === "CONSTRAINTS" || keyword === "ACTION_CONSTRAINT" || keyword === "ACTION_CONSTRAINTS")
  //@ ensures \result === "invariants" || \result === "properties" || \result === "constraints" || \result === ""
```

**Tests**

<details>
<summary>Scenario: INVARIANT Safe reads an invariant</summary>

```gherkin
@test @proved @spotInvariantRead
Scenario: INVARIANT Safe reads an invariant
  Given the tokens INIT Init NEXT Next INVARIANT Safe
  When  the configuration reader reads the tokens
  Then  it reads an invariant, no property and no symmetry
```

</details>

<details>
<summary>Scenario: a keyword ends a list</summary>

```gherkin
@test @proved @spotKeywordEndsList
Scenario: a keyword ends a list
  Given the tokens INVARIANT PROPERTY Live
  When  the configuration reader reads the tokens
  Then  it reads a property and no invariant
```

</details>

<details>
<summary>Scenario: an invariant list runs past a keyword</summary>

```gherkin
@test @refuted @refuteListPastKeyword
Scenario: an invariant list runs past a keyword
  Given the tokens INVARIANT PROPERTY Live
  When  the configuration reader reads the tokens
  Then  Lean can't prove it reads an invariant
```

</details>

</details>

<details>
<summary>The configuration reader reads at least one property exactly when a token other than a keyword follows PROPERTY or PROPERTIES with no keyword between them</summary>

```mermaid
flowchart LR
  P["PROPERTY"] --> L["Live"] --> R["a property"]
```

**Caption:** PROPERTY Live reads a property.

**Formal spec**

[`tlc-config-rules.ts:278-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L278-L287)

```typescript
export function readConfigTokens(tokens: string[]): ConfigReading {
  //@ type at nat
  //@ ensures \result.invariants.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  // The configuration reader reads at least one property exactly when a token other than a keyword follows PROPERTY or PROPERTIES with no keyword between them
  //@ ensures \result.properties.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  //@ ensures \result.hasSymmetry <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
  //@ ensures !\result.checkDeadlock <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
```

**Tests**

<details>
<summary>Scenario: PROPERTY Live and SYMMETRY Perms read a property and symmetry</summary>

```gherkin
@test @proved @spotPropertyAndSymmetry
Scenario: PROPERTY Live and SYMMETRY Perms read a property and symmetry
  Given the tokens SPECIFICATION Spec PROPERTY Live SYMMETRY Perms
  When  the configuration reader reads the tokens
  Then  it reads a property and symmetry
```

</details>

</details>

<details>
<summary>The configuration reader reads symmetry as declared exactly when SYMMETRY is followed by a token other than a keyword</summary>

```mermaid
flowchart LR
  S["SYMMETRY"] --> P["Perms"] --> Y["symmetry"]
  S2["SYMMETRY"] --> K["PROPERTY"] --> N["no symmetry"]
```

**Caption:** SYMMETRY Perms declares symmetry; SYMMETRY followed by a keyword declares none.

**Formal spec**

[`tlc-config-rules.ts:278-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L278-L287)

```typescript
export function readConfigTokens(tokens: string[]): ConfigReading {
  //@ type at nat
  //@ ensures \result.invariants.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  //@ ensures \result.properties.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  // The configuration reader reads symmetry as declared exactly when SYMMETRY is followed by a token other than a keyword
  //@ ensures \result.hasSymmetry <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
  //@ ensures !\result.checkDeadlock <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
```

**Tests**

<details>
<summary>Scenario: a keyword is never symmetry's value</summary>

```gherkin
@test @proved @spotKeywordIsNoValue
Scenario: a keyword is never symmetry's value
  Given the tokens SYMMETRY PROPERTY Live
  When  the configuration reader reads the tokens
  Then  it declares no symmetry, and reads a property
```

</details>

<details>
<summary>Scenario: a keyword is symmetry's value</summary>

```gherkin
@test @refuted @refuteKeywordAsSymmetry
Scenario: a keyword is symmetry's value
  Given the tokens SYMMETRY PROPERTY Live
  When  the configuration reader reads the tokens
  Then  Lean can't prove it declares symmetry
```

</details>

</details>

<details>
<summary>The configuration reader reads deadlock checking as off exactly when the last CHECK_DEADLOCK followed by a token other than a keyword is followed by FALSE</summary>

```mermaid
flowchart LR
  A["CHECK_DEADLOCK FALSE"] --> B["CHECK_DEADLOCK TRUE"] --> C["checking on"]
  D["CHECK_DEADLOCK FALSE"] --> E["CHECK_DEADLOCK INIT"] --> F["checking off"]
```

**Caption:** The last CHECK_DEADLOCK with a value decides; one followed by a keyword has no value.

**Formal spec**

[`tlc-config-rules.ts:278-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L278-L287)

```typescript
export function readConfigTokens(tokens: string[]): ConfigReading {
  //@ type at nat
  //@ ensures \result.invariants.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "INVARIANT" || tokens[k] === "INVARIANTS") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  //@ ensures \result.properties.length > 0 <==> exists(j: nat, j < tokens.length && !isConfigKeyword(tokens[j]) && exists(k: nat, k < j && (tokens[k] === "PROPERTY" || tokens[k] === "PROPERTIES") && forall(m: nat, k < m && m < j ==> !isConfigKeyword(tokens[m]))))
  //@ ensures \result.hasSymmetry <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "SYMMETRY" && !isConfigKeyword(tokens[k + 1]))
  // The configuration reader reads deadlock checking as off exactly when the last CHECK_DEADLOCK followed by a token other than a keyword is followed by FALSE
  //@ ensures !\result.checkDeadlock <==> exists(k: nat, k + 1 < tokens.length && tokens[k] === "CHECK_DEADLOCK" && tokens[k + 1] === "FALSE" && forall(m: nat, k < m && m + 1 < tokens.length && tokens[m] === "CHECK_DEADLOCK" ==> isConfigKeyword(tokens[m + 1])))
```

**Tests**

<details>
<summary>Scenario: CHECK_DEADLOCK FALSE turns deadlock checking off</summary>

```gherkin
@test @proved @spotDeadlockOff
Scenario: CHECK_DEADLOCK FALSE turns deadlock checking off
  Given the tokens INIT Init NEXT Next CHECK_DEADLOCK FALSE
  When  the configuration reader reads the tokens
  Then  deadlock checking is off, with no invariant, property or symmetry
```

</details>

<details>
<summary>Scenario: the last CHECK_DEADLOCK with a value decides</summary>

```gherkin
@test @proved @spotLastDeadlockWins
Scenario: the last CHECK_DEADLOCK with a value decides
  Given the tokens CHECK_DEADLOCK FALSE CHECK_DEADLOCK TRUE
  When  the configuration reader reads the tokens
  Then  deadlock checking is on
```

</details>

<details>
<summary>Scenario: a CHECK_DEADLOCK followed by a keyword has no value</summary>

```gherkin
@test @proved @spotDeadlockWithoutValue
Scenario: a CHECK_DEADLOCK followed by a keyword has no value
  Given the tokens CHECK_DEADLOCK FALSE CHECK_DEADLOCK INIT Init
  When  the configuration reader reads the tokens
  Then  deadlock checking is off
```

</details>

<details>
<summary>Scenario: the first CHECK_DEADLOCK wins</summary>

```gherkin
@test @refuted @refuteFirstDeadlockWins
Scenario: the first CHECK_DEADLOCK wins
  Given the tokens CHECK_DEADLOCK FALSE CHECK_DEADLOCK TRUE
  When  the configuration reader reads the tokens
  Then  Lean can't prove deadlock checking is off
```

</details>

</details>

<details>
<summary>Each token the configuration reader reads is nonempty: a run of ASCII letters, digits and underscores, a token that starts with a double quote, or one other character that isn't a space</summary>

```mermaid
flowchart LR
  T["INVARIANT TypeOK \* comment"] --> A["INVARIANT"]
  T --> B["TypeOK"]
```

**Caption:** tlcConfigTokens reads INVARIANT TypeOK followed by a line comment as two word tokens and drops the comment.

**Formal spec**

[`tlc-config-rules.ts:205-208`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L205-L208)

```typescript
export function tlcConfigTokens(text: string): string[] {
  //@ type at nat
  // Each token the configuration reader reads is nonempty: a run of ASCII letters, digits and underscores, a token that starts with a double quote, or one other character that isn't a space
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].length >= 1 && (forall(i: nat, i < \result[k].length ==> isWordChar(\result[k].slice(i, i + 1))) || \result[k].slice(0, 1) === "\"" || (\result[k].length === 1 && !isSpaceChar(\result[k])))))
```

[`tlc-config-rules.ts:158-163`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L158-L163)

```typescript
export function lineEnd(text: string, from: Index): Index {
  //@ type at nat
  //@ ensures (from <= text.length ==> from <= \result) && \result <= text.length
  //@ ensures \result === text.length || text.slice(\result, \result + 1) === "\n"
  //@ ensures forall(k: nat, from <= k && k < \result ==> text.slice(k, k + 1) !== "\n")
  //@ ensures text.length < from ==> \result === text.length
```

[`tlc-config-rules.ts:179-184`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L179-L184)

```typescript
export function wordEnd(text: string, from: Index): Index {
  //@ type at nat
  //@ ensures (from <= text.length ==> from <= \result) && \result <= text.length
  //@ ensures forall(k: nat, from <= k && k < \result ==> isWordChar(text.slice(k, k + 1)))
  //@ ensures \result === text.length || !isWordChar(text.slice(\result, \result + 1))
  //@ ensures text.length < from ==> \result === text.length
```

[`tlc-config-rules.ts:94-99`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L94-L99)

```typescript
export function blockCommentEnd(text: string, start: Index): Index {
  //@ type at nat
  //@ type end nat
  //@ ensures (start <= text.length ==> start <= \result) && \result <= text.length
  //@ ensures \result === text.length || (start + 2 <= \result && text.slice(\result - 2, \result) === "*)")
  //@ ensures text.length < start ==> \result === text.length
```

[`tlc-config-rules.ts:130-133`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-config-rules.ts#L130-L133)

```typescript
export function stringEnd(text: string, start: Index): Index {
  //@ type at nat
  //@ type end nat
  //@ ensures \result === 0 || (start + 2 <= \result && \result <= text.length && text.slice(\result - 1, \result) === "\"")
```

**Tests**

<details>
<summary>Scenario: a line feed where the scan starts ends the line there</summary>

```gherkin
@test @proved @spotLineEndsAtOnce
Scenario: a line feed where the scan starts ends the line there
  Given the text of two line feeds
  When  the line scan starts at 0
  Then  the line ends at 0
```

</details>

<details>
<summary>Scenario: a line ends at its second line feed</summary>

```gherkin
@test @refuted @refuteLineEndsLater
Scenario: a line ends at its second line feed
  Given the text of two line feeds
  When  the line scan starts at 0
  Then  Lean can't prove the line ends at 1
```

</details>

</details>

<details>
<summary>A TLA+ tool's option takes the argument right after its first occurrence, and has no value when that occurrence comes last or there is none</summary>

```mermaid
flowchart LR
  a["Spec.tla --config MC.cfg -workers 4"] --> v1["--config is MC.cfg"]
  b["--config a.cfg --config b.cfg"] --> v2["--config is a.cfg"]
  c["Spec.tla --config"] --> v3["--config has no value"]
```

**Caption:** An option's value is the argument after its first occurrence, and an option that comes last has none.

**Formal spec**

[`tla-backend-rules.ts:130-135`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L130-L135)

```typescript
export function optionValue(args: string[], name: string): OptionValue {
  //@ type k nat
  // A TLA+ tool's option takes the argument right after its first occurrence, and has no value when that occurrence comes last or there is none
  //@ ensures \result.given <==> exists(k: nat, k + 1 < args.length && args[k] === name && forall(j: nat, j < k ==> args[j] !== name))
  //@ ensures forall(k: nat, k + 1 < args.length && args[k] === name && forall(j: nat, j < k ==> args[j] !== name) ==> \result.value === args[k + 1])
  //@ ensures !\result.given ==> \result.value === ""
```

**Tests**

<details>
<summary>Scenario: --config's value is the argument after it</summary>

```gherkin
@test @proved @spotConfigValue
Scenario: --config's value is the argument after it
  Given the arguments Spec.tla --config MC.cfg -workers 4
  When  the option rule reads --config
  Then  it has the value MC.cfg
```

</details>

<details>
<summary>Scenario: the first --config gives the value, whatever comes later</summary>

```gherkin
@test @proved @spotFirstConfig
Scenario: the first --config gives the value, whatever comes later
  Given the arguments --config a.cfg --config b.cfg
  When  the option rule reads --config
  Then  it has the value a.cfg
```

</details>

<details>
<summary>Scenario: a --config that comes last gives no value</summary>

```gherkin
@test @proved @spotConfigLast
Scenario: a --config that comes last gives no value
  Given the arguments Spec.tla --config
  When  the option rule reads --config
  Then  it has no value
```

</details>

<details>
<summary>Scenario: the option taken for its value</summary>

```gherkin
@test @refuted @refuteConfigValueIsTheOption
Scenario: the option taken for its value
  Given the arguments of spotConfigValue
  When  the option rule reads --config
  Then  Lean can't prove its value is --config
```

</details>

<details>
<summary>Scenario: the last --config wins</summary>

```gherkin
@test @refuted @refuteLastConfigWins
Scenario: the last --config wins
  Given the arguments of spotFirstConfig
  When  the option rule reads --config
  Then  Lean can't prove its value is b.cfg
```

</details>

<details>
<summary>Scenario: a trailing --config given a value</summary>

```gherkin
@test @refuted @refuteTrailingConfigGiven
Scenario: a trailing --config given a value
  Given the arguments of spotConfigLast
  When  the option rule reads --config
  Then  Lean can't prove it has a value
```

</details>

</details>

<details>
<summary>The TLC tool checks the first argument ending in .tla that is neither --config nor the value after one</summary>

```mermaid
flowchart LR
  a["--config Model.tla Spec.tla Other.tla"] --> s["the spec is Spec.tla, index 2"]
  b["-workers 4 Spec.tlax .tl"] --> n["no spec, index -1"]
```

**Caption:** Model.tla is --config's value, so the spec is Spec.tla. A name ending .tlax is no spec.

**Formal spec**

[`tla-backend-rules.ts:148-153`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L148-L153)

```typescript
export function specIndex(args: string[], name: string): number {
  //@ type k nat
  // The TLC tool checks the first argument ending in .tla that is neither --config nor the value after one
  //@ ensures \result >= 0 - 1 && \result < args.length
  //@ ensures \result >= 0 ==> isTlaName(args[\result]) && args[\result] !== name && !(\result > 0 && args[\result - 1] === name)
  //@ ensures forall(j: nat, j < args.length && (\result < 0 || j < \result) ==> !(isTlaName(args[j]) && !isOptionOrValue(args, name, j)))
```

[`tla-backend-rules.ts:19-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L19-L21)

```typescript
export function isTlaName(arg: string): boolean {
  // Note: the rule itself, which the spec rule's and the configuration rule's contracts name.
  //@ ensures \result <==> (arg.length >= 4 && arg.slice(arg.length - 4, arg.length) === ".tla")
```

[`tla-backend-rules.ts:35-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L35-L39)

```typescript
export function isOptionOrValue(args: string[], name: string, k: number): boolean {
  //@ type k nat
  // Note: the rule itself, which the spec rule's and the options rule's contracts name.
  //@ requires k < args.length
  //@ ensures \result <==> (args[k] === name || (k > 0 && args[k - 1] === name))
```

**Tests**

<details>
<summary>Scenario: the spec is the first .tla argument that isn't --config's value</summary>

```gherkin
@test @proved @spotSpecAfterConfig
Scenario: the spec is the first .tla argument that isn't --config's value
  Given the arguments --config Model.tla Spec.tla Other.tla
  When  the spec rule looks for the spec
  Then  it is at index 2, Spec.tla
```

</details>

<details>
<summary>Scenario: arguments with no .tla name no spec</summary>

```gherkin
@test @proved @spotNoSpec
Scenario: arguments with no .tla name no spec
  Given the arguments -workers 4 Spec.tlax .tl
  When  the spec rule looks for the spec
  Then  there is none, -1
```

</details>

<details>
<summary>Scenario: --config's value taken for the spec</summary>

```gherkin
@test @refuted @refuteConfigValueTakenForTheSpec
Scenario: --config's value taken for the spec
  Given the arguments of spotSpecAfterConfig
  When  the spec rule looks for the spec
  Then  Lean can't prove it is at index 1, Model.tla
```

</details>

<details>
<summary>Scenario: a .tlax argument taken for a spec</summary>

```gherkin
@test @refuted @refuteTlaxTakenForASpec
Scenario: a .tlax argument taken for a spec
  Given the arguments of spotNoSpec
  When  the spec rule looks for the spec
  Then  Lean can't prove it is at index 2, Spec.tlax
```

</details>

</details>

<details>
<summary>The TLC tool hands TLC every other argument, in order, all but --config, the value after one, and the spec</summary>

```mermaid
flowchart LR
  a["-workers 4 --config MC.cfg Spec.tla -deadlock"] --> r["options rule, spec Spec.tla"]
  r --> o["-workers 4 -deadlock"]
```

**Caption:** TLC gets every other argument in its order, without --config, its value or the spec.

**Formal spec**

[`tla-backend-rules.ts:167-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L167-L170)

```typescript
export function tlcOptions(args: string[], name: string, spec: string): string[] {
  //@ type k nat
  // The TLC tool hands TLC every other argument, in order, all but --config, the value after one, and the spec
  //@ ensures \result === optionsFrom(args, name, spec, 0)
```

[`tla-backend-rules.ts:45-51`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L45-L51)

```typescript
export function optionsFrom(args: string[], name: string, spec: string, i: number): string[] {
  //@ type i nat
  //@ decreases args.length - i
  if (i >= args.length) return [];
  if (!isOptionOrValue(args, name, i) && args[i] !== spec) return [args[i]!].concat(optionsFrom(args, name, spec, i + 1));
  return optionsFrom(args, name, spec, i + 1);
}
```

[`tla-backend-rules.ts:35-39`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L35-L39)

```typescript
export function isOptionOrValue(args: string[], name: string, k: number): boolean {
  //@ type k nat
  // Note: the rule itself, which the spec rule's and the options rule's contracts name.
  //@ requires k < args.length
  //@ ensures \result <==> (args[k] === name || (k > 0 && args[k - 1] === name))
```

**Tests**

<details>
<summary>Scenario: TLC gets the other arguments, in order, without --config, its value or the spec</summary>

```gherkin
@test @proved @spotOptionsKept
Scenario: TLC gets the other arguments, in order, without --config, its value or the spec
  Given the arguments -workers 4 --config MC.cfg Spec.tla -deadlock and the spec Spec.tla
  When  the options rule picks TLC's arguments
  Then  they are -workers 4 -deadlock, in that order
```

</details>

<details>
<summary>Scenario: every argument the same as the spec is left out, not only the first</summary>

```gherkin
@test @proved @spotSpecRepeated
Scenario: every argument the same as the spec is left out, not only the first
  Given the arguments Spec.tla -deadlock Spec.tla and the spec Spec.tla
  When  the options rule picks TLC's arguments
  Then  they are -deadlock alone
```

</details>

<details>
<summary>Scenario: --config and its value handed to TLC</summary>

```gherkin
@test @refuted @refuteConfigHandedToTlc
Scenario: --config and its value handed to TLC
  Given the arguments of spotOptionsKept
  When  the options rule picks TLC's arguments
  Then  Lean can't prove there are 5
```

</details>

<details>
<summary>Scenario: TLC's arguments reordered</summary>

```gherkin
@test @refuted @refuteOptionsReordered
Scenario: TLC's arguments reordered
  Given the arguments of spotOptionsKept
  When  the options rule picks TLC's arguments
  Then  Lean can't prove the first is 4
```

</details>

<details>
<summary>Scenario: a repeated spec handed to TLC</summary>

```gherkin
@test @refuted @refuteRepeatedSpecHandedToTlc
Scenario: a repeated spec handed to TLC
  Given the arguments of spotSpecRepeated
  When  the options rule picks TLC's arguments
  Then  Lean can't prove there are 2
```

</details>

</details>

<details>
<summary>The TLC tool reads the configuration beside the spec when --config names none, the spec's path with .cfg in place of its .tla</summary>

```mermaid
flowchart LR
  a["/w/models/tla/A/MCA.tla"] --> c["/w/models/tla/A/MCA.cfg"]
  b["/w/MCA.tla.bak"] --> k["/w/MCA.tla.bak, unchanged"]
```

**Caption:** Only a final .tla becomes .cfg; any other path is kept as it is.

**Formal spec**

[`tla-backend-rules.ts:184-187`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L184-L187)

```typescript
export function configFileOf(specPath: string): string {
  // The TLC tool reads the configuration beside the spec when --config names none, the spec's path with .cfg in place of its .tla
  //@ ensures isTlaName(specPath) ==> \result === specPath.slice(0, specPath.length - 4) + ".cfg"
  //@ ensures !isTlaName(specPath) ==> \result === specPath
```

[`tla-backend-rules.ts:19-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tla-backend-rules.ts#L19-L21)

```typescript
export function isTlaName(arg: string): boolean {
  // Note: the rule itself, which the spec rule's and the configuration rule's contracts name.
  //@ ensures \result <==> (arg.length >= 4 && arg.slice(arg.length - 4, arg.length) === ".tla")
```

**Tests**

<details>
<summary>Scenario: the configuration beside a spec has its name with .cfg for .tla</summary>

```gherkin
@test @proved @spotConfigBeside
Scenario: the configuration beside a spec has its name with .cfg for .tla
  Given the spec /w/models/tla/A/MCA.tla and no --config
  When  the configuration file rule names the configuration
  Then  it is /w/models/tla/A/MCA.cfg
```

</details>

<details>
<summary>Scenario: a path that doesn't end in .tla is kept as it is</summary>

```gherkin
@test @proved @spotOtherPathKept
Scenario: a path that doesn't end in .tla is kept as it is
  Given the path /w/MCA.tla.bak
  When  the configuration file rule names the configuration
  Then  it is /w/MCA.tla.bak
```

</details>

<details>
<summary>Scenario: the configuration keeps .tla</summary>

```gherkin
@test @refuted @refuteConfigKeepsTla
Scenario: the configuration keeps .tla
  Given the spec of spotConfigBeside
  When  the configuration file rule names the configuration
  Then  Lean can't prove it is /w/models/tla/A/MCA.tla
```

</details>

<details>
<summary>Scenario: a .tla inside the name replaced</summary>

```gherkin
@test @refuted @refuteInnerTlaReplaced
Scenario: a .tla inside the name replaced
  Given the path of spotOtherPathKept
  When  the configuration file rule names the configuration
  Then  Lean can't prove it is /w/MCA.cfg.bak
```

</details>

</details>

<details>
<summary>The completion line is exactly what TLC prints when it found no error</summary>

```mermaid
flowchart LR
  A["Model checking completed. No error has been found."] -->|isCompletionLine| Y[completed]
  B["Model checking completed."] -->|isCompletionLine| N[not completed]
  C["Error: The behavior up to this point is:"] -->|isErrorLine| T[trace header, no error]
  D["Error: Invariant Bounded is violated."] -->|isErrorLine| E[error line]
```

**Caption:** Only the exact completion line counts as completed, and a trace header is never read as an error. Value domain: .

**Formal spec**

[`tlc-outcome-rules.ts:34-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L34-L36)

```typescript
export function isCompletionLine(line: string): boolean {
  // The completion line is exactly what TLC prints when it found no error
  //@ ensures \result <==> line === "Model checking completed. No error has been found."
```

[`tlc-outcome-rules.ts:53-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L53-L54)

```typescript
export function isErrorLine(line: string): boolean {
  //@ ensures \result <==> (line.length >= 7 && line.slice(0, 7) === "Error: " && line !== "Error: The behavior up to this point is:" && line !== "Error: The following behavior constitutes a counter-example:")
```

[`tlc-outcome-rules.ts:47-48`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L47-L48)

```typescript
export function isTraceHeader(line: string): boolean {
  //@ ensures \result <==> (line === "Error: The behavior up to this point is:" || line === "Error: The following behavior constitutes a counter-example:")
```

[`tlc-outcome-rules.ts:59-60`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L59-L60)

```typescript
export function isSimulationLine(line: string): boolean {
  //@ ensures \result <==> (line.length >= 25 && line.slice(0, 25) === "Running Random Simulation")
```

[`tlc-outcome-rules.ts:65-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L65-L66)

```typescript
export function isDepthFirstLine(line: string): boolean {
  //@ ensures \result <==> (line.length >= 26 && line.slice(0, 26) === "Running depth-first search")
```

[`tlc-outcome-rules.ts:71-72`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L71-L72)

```typescript
export function isSymmetryLivenessWarning(line: string): boolean {
  //@ ensures \result <==> (line.length >= 65 && line.slice(0, 65) === "Warning: Declaring symmetry during liveness checking is dangerous")
```

**Tests**

<details>
<summary>Scenario: the completion line is TLC's line exactly, and a trace header is no error line.</summary>

```gherkin
@test @proved @spotLines
Scenario: the completion line is TLC's line exactly, and a trace header is no error line.
  Given TLC's completion line, "Model checking completed.", an invariant's error line, a trace header, a simulation's first line, a depth-first search's first line and the symmetry warning
  When  the line tests read each
  Then  only the exact completion line completes, the trace header is no error line, and each mode and the warning are read from their first words
```

</details>

<details>
<summary>Scenario: trace_header_is_an_error</summary>

```gherkin
@test @refuted @refuteTraceHeaderIsError
Scenario: trace_header_is_an_error
  Given the line "Error: The behavior up to this point is:"
  When  the line tests read it
  Then  it is an error line, which it can't be
```

</details>

<details>
<summary>Scenario: node agrees with the line tests' contracts on every line, astral characters and lone surrogates among them</summary>

```gherkin
@integration @passed
Scenario: node agrees with the line tests' contracts on every line, astral characters and lone surrogates among them
  Given TLC's lines and near misses, each with an astral character, a lone surrogate or a word appended
  When  node runs each line test
  Then  each answers as its contract reads in JavaScript
```

</details>

</details>

<details>
<summary>The TLC rule counts a run as complete exactly when TLC printed its completion line and a final count with no state left on its queue, and the run has no unchecked mark</summary>

```mermaid
flowchart TD
  R[run] --> Q{"completion line, final count, 0 states left on queue?"}
  Q -- no --> U[not complete]
  Q -- yes --> M{"any unchecked mark: simulation, depth-first, timeout, exit 12, symmetry with a property, checks nothing?"}
  M -- yes --> U
  M -- no --> C[complete]
```

**Caption:** A run counts as complete only after a full count with an empty queue and no unchecked mark. Value domain: .

**Formal spec**

[`tlc-outcome-rules.ts:82-84`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L82-L84)

```typescript
export function completeRun(seen: TlcSeen): boolean {
  // The TLC rule counts a run as complete exactly when TLC printed its completion line and a final count with no state left on its queue, and the run has no unchecked mark
  //@ ensures \result <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
```

**Tests**

<details>
<summary>Scenario: liveness checked under symmetry leaves a completed run unchecked.</summary>

```gherkin
@test @proved @spotSymmetryLiveness
Scenario: liveness checked under symmetry leaves a completed run unchecked.
  Given a completed, counted run that checked temporal properties under symmetry
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

<details>
<summary>Scenario: a configuration that checks nothing leaves a completed run unchecked.</summary>

```gherkin
@test @proved @spotChecksNothing
Scenario: a configuration that checks nothing leaves a completed run unchecked.
  Given a completed, counted run whose configuration checks nothing
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

<details>
<summary>Scenario: a depth-first run is unchecked, however it ended.</summary>

```gherkin
@test @proved @spotDepthFirst
Scenario: a depth-first run is unchecked, however it ended.
  Given a completed, counted run of a depth-first search
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

<details>
<summary>Scenario: a run that never printed the completion line is unchecked, with every other fact of a pass.</summary>

```gherkin
@test @proved @spotNotCompletedUnchecked
Scenario: a run that never printed the completion line is unchecked, with every other fact of a pass.
  Given a run with every fact of a pass but the completion line
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

<details>
<summary>Scenario: a simulation run is unchecked, with every other fact of a pass.</summary>

```gherkin
@test @proved @spotSimulationUnchecked
Scenario: a simulation run is unchecked, with every other fact of a pass.
  Given a simulation run with every other fact of a pass
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

<details>
<summary>Scenario: a run a timeout stopped is unchecked, with every other fact of a pass.</summary>

```gherkin
@test @proved @spotTimeoutUnchecked
Scenario: a run a timeout stopped is unchecked, with every other fact of a pass.
  Given a run a timeout stopped, with every other fact of a pass
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

<details>
<summary>Scenario: a run that exited other than 0 is unchecked, with every other fact of a pass.</summary>

```gherkin
@test @proved @spotFailedExitUnchecked
Scenario: a run that exited other than 0 is unchecked, with every other fact of a pass.
  Given a run that exited other than 0, with every other fact of a pass
  When  the TLC rule gives its verdict
  Then  the verdict is "unchecked"
```

</details>

</details>

<details>
<summary>The TLC rule says PASS exactly for a complete run that named no violation and printed no error</summary>

```mermaid
flowchart TD
  S[seen] --> V{violation?}
  V -- yes --> X[not PASS]
  V -- no --> E{error?}
  E -- yes --> X
  E -- no --> C{complete run?}
  C -- "no: 1 state left on queue" --> X
  C -- yes --> P[PASS]
```

**Caption:** PASS needs no violation, no error and a complete run; one state left on the queue already blocks it. Value domain: .

**Formal spec**

[`tlc-outcome-rules.ts:90-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L90-L96)

```typescript
export function tlcVerdict(seen: TlcSeen): string {
  // The TLC rule says PASS exactly for a complete run that named no violation and printed no error
  //@ ensures \result === "pass" <==> (!seen.violation && !seen.error && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  //@ ensures \result === "counterexample" <==> seen.violation
  //@ ensures \result === "error" <==> (!seen.violation && seen.error)
  //@ ensures \result === "pass" || \result === "counterexample" || \result === "error" || \result === "unchecked"
```

**Tests**

<details>
<summary>Scenario: a run that completed, counted no state left on its queue and found nothing is a pass.</summary>

```gherkin
@test @proved @spotCompleteRunPasses
Scenario: a run that completed, counted no state left on its queue and found nothing is a pass.
  Given a run that printed the completion line and a final count with 0 states left on its queue
  And   no violation, no error and no unchecked mark
  When  the TLC rule gives its verdict
  Then  the verdict is "pass"
```

</details>

<details>
<summary>Scenario: left_on_queue_passes</summary>

```gherkin
@test @refuted @refuteLeftOnQueuePasses
Scenario: left_on_queue_passes
  Given a run that completed and counted, with 1 state left on its queue
  When  the TLC rule gives its verdict
  Then  the verdict is "pass", which it can't be
```

</details>

<details>
<summary>Scenario: uncounted_run_passes</summary>

```gherkin
@test @refuted @refuteUncountedPasses
Scenario: uncounted_run_passes
  Given a run that completed with no final count
  When  the TLC rule gives its verdict
  Then  the verdict is "pass", which it can't be
```

</details>

<details>
<summary>Scenario: TLC's output reads as pass only when it explored every state: a counterexample comes with its trace as steps</summary>

```gherkin
@integration @passed
Scenario: TLC's output reads as pass only when it explored every state: a counterexample comes with its trace as steps
  Given recorded TLC outputs: a pass, an invariant, an initial state, a deadlock and an action property violated
  When  parseTlcOutput reads each
  Then  only the pass reads as pass, and each violation is a counterexample with its trace
```

</details>

<details>
<summary>Scenario: a run that hit a bound or may have missed a violation is unchecked, never a pass, whatever TLC's exit code was</summary>

```gherkin
@integration @passed
Scenario: a run that hit a bound or may have missed a violation is unchecked, never a pass, whatever TLC's exit code was
  Given recorded runs that hit a bound, a simulation, a timeout, liveness under symmetry and a configuration that checks nothing
  When  parseTlcOutput reads each with its exit code
  Then  each is unchecked with its reasons
```

</details>

<details>
<summary>Scenario: real TLC: a tiny spec passes, a violated invariant gives its trace, and a simulation or a depth bound is unchecked</summary>

```gherkin
@integration @passed
Scenario: real TLC: a tiny spec passes, a violated invariant gives its trace, and a simulation or a depth bound is unchecked
  Given the pinned TLC jar and tiny specs
  When  TLC checks each and parseTlcOutput reads its output
  Then  the pass passes, the violation is a counterexample, and simulation and a depth bound are unchecked
```

</details>

<details>
<summary>Scenario: the TLC rule gives every run the verdict, violation, reasons and counts the inline decision gave</summary>

```gherkin
@integration @passed
Scenario: the TLC rule gives every run the verdict, violation, reasons and counts the inline decision gave
  Given parseTlcOutput's earlier inline decision, transcribed
  When  it and the TLC rule read the same 30,000 seeded runs with their exit codes, timeouts, configurations and options
  Then  they give the same verdict, violation, reasons and counts for every run
```

</details>

</details>

<details>
<summary>The TLC rule says COUNTEREXAMPLE exactly when TLC named a violation, and ERROR exactly when it printed an error and named none</summary>

```mermaid
flowchart LR
  A["Error: Invariant Bounded is violated."] --> CE[COUNTEREXAMPLE]
  B["Error: TLC threw an unexpected exception."] --> ER[ERROR]
  A2["violation and error together"] --> CE
```

**Caption:** A named violation always gives COUNTEREXAMPLE, and an error without one gives ERROR. Value domain: .

**Formal spec**

[`tlc-outcome-rules.ts:90-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L90-L96)

```typescript
export function tlcVerdict(seen: TlcSeen): string {
  //@ ensures \result === "pass" <==> (!seen.violation && !seen.error && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  // The TLC rule says COUNTEREXAMPLE exactly when TLC named a violation, and ERROR exactly when it printed an error and named none
  //@ ensures \result === "counterexample" <==> seen.violation
  //@ ensures \result === "error" <==> (!seen.violation && seen.error)
  //@ ensures \result === "pass" || \result === "counterexample" || \result === "error" || \result === "unchecked"
```

**Tests**

<details>
<summary>Scenario: a named violation is a counterexample, even with an error printed and no completion line.</summary>

```gherkin
@test @proved @spotViolationWins
Scenario: a named violation is a counterexample, even with an error printed and no completion line.
  Given a run that named a violation, printed an error, never completed and exited other than 0
  When  the TLC rule gives its verdict
  Then  the verdict is "counterexample"
```

</details>

<details>
<summary>Scenario: an error with no violation is an error.</summary>

```gherkin
@test @proved @spotErrorWithoutViolation
Scenario: an error with no violation is an error.
  Given a run that printed an error, named no violation and exited other than 0
  When  the TLC rule gives its verdict
  Then  the verdict is "error"
```

</details>

<details>
<summary>Scenario: error_hides_violation</summary>

```gherkin
@test @refuted @refuteErrorHidesViolation
Scenario: error_hides_violation
  Given a completed run that named a violation and printed an error
  When  the TLC rule gives its verdict
  Then  the verdict is "error", which it can't be
```

</details>

</details>

<details>
<summary>The TLC rule names a reason exactly when a run falls short of complete</summary>

```mermaid
flowchart LR
  S1["simulation, no completion line, no count"] --> R1["simulation, not-completed, not-counted"]
  S2["3 states left on queue"] --> R2[left-on-queue]
  S3["exit 12, nothing else"] --> R3[failed-exit]
  S4["timeout, exit 12"] --> R4[timeout]
```

**Caption:** Every unchecked run gets its reasons, and an exit failure is named only when nothing else explains it. Value domain: .

**Formal spec**

[`tlc-outcome-rules.ts:107-120`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L107-L120)

```typescript
export function uncheckedReasons(seen: TlcSeen): string[] {
  // The TLC rule names a reason exactly when a run falls short of complete
  //@ ensures (\result.length === 0) <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  //@ ensures \result.includes("timeout") <==> seen.timedOut
  //@ ensures \result.includes("simulation") <==> seen.simulation
  //@ ensures \result.includes("depth-first") <==> seen.depthFirst
  //@ ensures \result.includes("not-completed") <==> !seen.completed
  //@ ensures \result.includes("not-counted") <==> !seen.counted
  //@ ensures \result.includes("left-on-queue") <==> (seen.counted && seen.leftOnQueue > 0)
  //@ ensures \result.includes("liveness-under-symmetry") <==> seen.livenessUnderSymmetry
  //@ ensures \result.includes("checks-nothing") <==> seen.checksNothing
  //@ ensures \result.includes("failed-exit") <==> (seen.failedExit && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.livenessUnderSymmetry && !seen.checksNothing)
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "timeout" || \result[k] === "simulation" || \result[k] === "depth-first" || \result[k] === "not-completed" || \result[k] === "not-counted" || \result[k] === "left-on-queue" || \result[k] === "liveness-under-symmetry" || \result[k] === "checks-nothing" || \result[k] === "failed-exit"))
```

**Tests**

<details>
<summary>Scenario: a run that completed and counted, but left 3 states on its queue, is unchecked for the states it left.</summary>

```gherkin
@test @proved @spotLeftOnQueue
Scenario: a run that completed and counted, but left 3 states on its queue, is unchecked for the states it left.
  Given a run that completed and counted, with 3 states left on its queue
  When  the TLC rule lists its reasons
  Then  they hold "left-on-queue", and neither "not-completed" nor "not-counted"
```

</details>

<details>
<summary>Scenario: a simulation run that printed no completion line and no count is unchecked for all three, and not for a queue.</summary>

```gherkin
@test @proved @spotSimulation
Scenario: a simulation run that printed no completion line and no count is unchecked for all three, and not for a queue.
  Given a simulation run that printed no completion line and no final count
  When  the TLC rule lists its reasons
  Then  they hold "simulation", "not-completed" and "not-counted", and not "left-on-queue"
```

</details>

<details>
<summary>Scenario: an exit other than 0 is a reason when nothing else explains the run.</summary>

```gherkin
@test @proved @spotFailedExitAlone
Scenario: an exit other than 0 is a reason when nothing else explains the run.
  Given a run that completed and counted 0 states left, and exited other than 0
  When  the TLC rule lists its reasons
  Then  they hold "failed-exit"
```

</details>

<details>
<summary>Scenario: an exit other than 0 after a timeout gives the timeout, not the exit.</summary>

```gherkin
@test @proved @spotTimeoutExplainsExit
Scenario: an exit other than 0 after a timeout gives the timeout, not the exit.
  Given a run that completed and counted 0 states left, then a timeout stopped it and it exited other than 0
  When  the TLC rule lists its reasons
  Then  they hold "timeout", and not "failed-exit"
```

</details>

<details>
<summary>Scenario: a complete run that found nothing has no reason at all.</summary>

```gherkin
@test @proved @spotCompleteRunHasNoReason
Scenario: a complete run that found nothing has no reason at all.
  Given a run that completed and counted 0 states left, with no unchecked mark
  When  the TLC rule lists its reasons
  Then  there are none
```

</details>

<details>
<summary>Scenario: a depth-first run, liveness under symmetry and a configuration that checks nothing each give their own reason.</summary>

```gherkin
@test @proved @spotMarksGiveReasons
Scenario: a depth-first run, liveness under symmetry and a configuration that checks nothing each give their own reason.
  Given a completed, counted depth-first run that checked liveness under symmetry with a configuration that checks nothing
  When  the TLC rule lists its reasons
  Then  they hold "depth-first", "liveness-under-symmetry" and "checks-nothing"
```

</details>

<details>
<summary>Scenario: failed_exit_alone_gives_no_reason</summary>

```gherkin
@test @refuted @refuteFailedExitSilent
Scenario: failed_exit_alone_gives_no_reason
  Given a run that completed and counted 0 states left, and exited other than 0
  When  the TLC rule lists its reasons
  Then  there are none, which can't be
```

</details>

</details>

<details>
<summary>The TLC rule names no reason but these nine codes</summary>

```mermaid
flowchart LR
  S["every unchecked mark"] --> R["timeout, simulation, depth-first, not-completed, not-counted, liveness-under-symmetry, checks-nothing"]
  R --> D["each one output.ts describes"]
  X["stray"] -. never .-> R
```

**Caption:** Every reason the rule names is one of the nine codes output.ts has a message for. Value domain: .

**Formal spec**

[`tlc-outcome-rules.ts:107-120`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/tla/tlc-outcome-rules.ts#L107-L120)

```typescript
export function uncheckedReasons(seen: TlcSeen): string[] {
  //@ ensures (\result.length === 0) <==> (seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.failedExit && !seen.livenessUnderSymmetry && !seen.checksNothing)
  //@ ensures \result.includes("timeout") <==> seen.timedOut
  //@ ensures \result.includes("simulation") <==> seen.simulation
  //@ ensures \result.includes("depth-first") <==> seen.depthFirst
  //@ ensures \result.includes("not-completed") <==> !seen.completed
  //@ ensures \result.includes("not-counted") <==> !seen.counted
  //@ ensures \result.includes("left-on-queue") <==> (seen.counted && seen.leftOnQueue > 0)
  //@ ensures \result.includes("liveness-under-symmetry") <==> seen.livenessUnderSymmetry
  //@ ensures \result.includes("checks-nothing") <==> seen.checksNothing
  //@ ensures \result.includes("failed-exit") <==> (seen.failedExit && seen.completed && seen.counted && seen.leftOnQueue <= 0 && !seen.simulation && !seen.depthFirst && !seen.timedOut && !seen.livenessUnderSymmetry && !seen.checksNothing)
  // The TLC rule names no reason but these nine codes
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k] === "timeout" || \result[k] === "simulation" || \result[k] === "depth-first" || \result[k] === "not-completed" || \result[k] === "not-counted" || \result[k] === "left-on-queue" || \result[k] === "liveness-under-symmetry" || \result[k] === "checks-nothing" || \result[k] === "failed-exit"))
```

**Tests**

<details>
<summary>Scenario: no reason is ever a code outside the nine, here for a run with every unchecked mark.</summary>

```gherkin
@test @proved @spotNoStrayReason
Scenario: no reason is ever a code outside the nine, here for a run with every unchecked mark.
  Given a run with every unchecked mark
  When  the TLC rule lists its reasons
  Then  none of them is "stray"
```

</details>

<details>
<summary>Scenario: a_stray_reason_is_named</summary>

```gherkin
@test @refuted @refuteStrayReason
Scenario: a_stray_reason_is_named
  Given a run with every unchecked mark
  When  the TLC rule lists its reasons
  Then  one of them is "stray", which it can't be
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
