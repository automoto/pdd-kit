Status: draft

# `pdd-kit tool lemmascript trust` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Builds the unit's Lean modules and audits the proofs and assumptions behind the TypeScript functions lsc extracts.
- **Entrypoints:**
  - `pdd-kit tool lemmascript trust` → `trust`, `passesGate`, `isAllowedAxiom`, `isUnmarked`, `isAuditRecord`, `auditLineKind`, `blankLean`, `watchedWords`, `usesLocalInstance`, `usesSetOption`, `hasHiddenCharacter`, `dotRaws`, `stringBraces`, `keptVariables`, `replacedName`, `pathIndex`, `pinnedSettings`, `placeLines`: Builds the unit's Lean modules and audits the proofs and assumptions behind the TypeScript functions lsc extracts.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/lemmascript/tools/trust.md) · [Proof strategy](../../../../../../research/packages/core/backends/lemmascript/tools/trust.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/lemmascript/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** The path is not authority to substitute a different Lean audit. The gate checks its contents and uses the carried program rather than reopening the supplied copy for execution.

**Boundary case:** Given local/PddKitAudit.lean has the bundled filename but one line of its program has been removed, I run pdd-kit tool lemmascript trust --audit local/PddKitAudit.lean src/clamp.ts. The required outcome: the command exits 2 and rejects the changed audit program before building the unit.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool lemmascript trust` → [`trust`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/lemmascript/tools.ts#L195), [`passesGate`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L31-L34), `isAllowedAxiom`, `isUnmarked`, `isAuditRecord`, `auditLineKind`, `blankLean`, `watchedWords`, `usesLocalInstance`, `usesSetOption`, `hasHiddenCharacter`, `dotRaws`, `stringBraces`, `keptVariables`, `replacedName`, `pathIndex`, `pinnedSettings`, `placeLines`

- **Description:** Builds the unit's Lean modules and audits the proofs and assumptions behind the TypeScript functions lsc extracts.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`audit-rules.ts:31-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L31-L34)

```typescript
export function passesGate(axioms: string[], externAxioms: string[], kind: string, externAxiom: boolean, extern: boolean, implementedBy: boolean): boolean {
  //@ type i nat
  // The trust gate accepts a constant only when every axiom it rests on is allowed, it is no axiom lsc didn't write, and it carries no @[extern] or @[implemented_by]
  //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isAllowedAxiom(axioms[k], externAxioms)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy)
```

[`audit-rules.ts:21-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L21-L23)

```typescript
export function isAllowedAxiom(axiom: string, externAxioms: string[]): boolean {
  // The trust gate lets a proof rest on an axiom only when it is one of Lean's three standard axioms or one lsc wrote for an extern, and never on sorryAx or a native-code axiom
  //@ ensures \result <==> (isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom)))
```

[`audit-rules.ts:51-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L51-L54)

```typescript
export function isUnmarked(axioms: string[], kind: string, declared: boolean, extern: boolean, implementedBy: boolean): boolean {
  //@ type i nat
  // The axiom report leaves a constant unmarked only when it rests on standard axioms alone, declares no axiom or opaque, and carries no @[extern] or @[implemented_by]
  //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isStandardAxiom(axioms[k])) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy)
```

[`audit-rules.ts:85-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L85-L89)

```typescript
export function isAuditRecord(keys: string[], shapes: string[], texts: string[]): boolean {
  //@ type i nat
  //@ requires keys.length === shapes.length && keys.length === texts.length
  // The audit reader takes a line as a constant only when it has exactly the audit's thirteen fields, each with the shape the audit prints it in
  //@ ensures \result <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
```

[`audit-rules.ts:127-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L127-L134)

```typescript
export function auditLineKind(keys: string[], shapes: string[], texts: string[], pairKeys: string[], pairShapes: string[], pairTexts: string[], counted: boolean, stated: boolean): string {
  //@ requires keys.length === shapes.length && keys.length === texts.length && pairKeys.length === pairShapes.length && pairKeys.length === pairTexts.length
  //@ ensures \result === "module" <==> (keys.length === 1 && keys[0] === "module" && shapes[0] === "string")
  //@ ensures \result === "count" <==> (keys.length === 1 && keys[0] === "constants" && shapes[0] === "integer" && !counted)
  //@ ensures \result === "states" <==> (keys.length === 1 && keys[0] === "states" && isStatesPair(pairKeys, pairShapes, pairTexts) && !stated)
  //@ ensures \result === "constant" <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
  // The audit reader takes a line as a module, the first count, a theorem's first states pair or a constant only in exactly that record's shape, and as a problem otherwise
  //@ ensures \result === "module" || \result === "count" || \result === "states" || \result === "constant" || \result === "problem"
```

[`marker-rules.ts:227-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L227-L232)

```typescript
export function blankLean(source: string): string {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)))
```

[`marker-rules.ts:332-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L332-L338)

```typescript
export function watchedWords(line: string, watched: string[]): string[] {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures forall(j: nat, j < watched.length ==> (\result.includes(watched[j]) <==> exists(p: nat, p < line.length && wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === watched[j])))
  // Note: only watched words, each once, so markers.ts reports a word once on a line however often the line uses it.
  //@ ensures forall(j: nat, j < \result.length ==> watched.includes(\result[j]))
  //@ ensures forall(j: nat, j < \result.length ==> forall(m: nat, m < j ==> \result[m] !== \result[j]))
```

[`marker-rules.ts:409-412`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L409-L412)

```typescript
export function usesLocalInstance(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && (instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)))
```

[`marker-rules.ts:456-459`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L456-L459)

```typescript
export function usesSetOption(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && setOptionAt(line, p, spaces))
```

[`marker-rules.ts:516-519`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L516-L519)

```typescript
export function hasHiddenCharacter(line: string, hidden: string): boolean {
  //@ type i nat
  // The Lean marker scan reports each line that holds a hidden or non-ASCII whitespace character, in comments and strings too
  //@ ensures \result <==> exists(k: nat, k < line.length && hidden.indexOf(line.slice(k, k + 1)) >= 0)
```

[`marker-rules.ts:491-496`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L491-L496)

```typescript
export function dotRaws(source: string): string {
  //@ type i nat
  // The Lean marker scan flags each line with a dot right before r and a quote that goes on no name, where Lean's grammar decides whether a raw string starts
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === dotRawCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2), source.slice(k + 2, k + 3)))
```

[`marker-rules.ts:266-271`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L266-L271)

```typescript
export function stringBraces(source: string): string {
  //@ type i nat
  // The Lean marker scan flags each line with a brace in a plain string, which a syntax around the string may read as an interpolated string whose braces hold code
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === braceCharacter(lexStateAt(source, k), source.slice(k, k + 1)))
```

[`toolchain-rules.ts:30-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L30-L33)

```typescript
export function keptVariables(uppers: string[]): boolean[] {
  // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
  //@ ensures \result.length === uppers.length
  //@ ensures forall(k: nat, k < uppers.length ==> (\result[k] <==> !replacedName(uppers[k])))
```

[`toolchain-rules.ts:22-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L22-L27)

```typescript
//@ pure
export function replacedName(upper: string): boolean {
  // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
  //@ ensures \result <==> (upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || (upper in leanOverrides()))
  return upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || leanOverrides().includes(upper);
}
```

[`toolchain-rules.ts:52-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L52-L56)

```typescript
export function pathIndex(uppers: string[]): number {
  // The PATH rule picks the first variable named PATH in any case, the one whose value a Lean process keeps after the toolchain's bin, and none when the environment has none
  //@ ensures 0 <= \result && \result <= uppers.length
  //@ ensures \result < uppers.length ==> uppers[\result] === "PATH"
  //@ ensures forall(k: nat, k < \result ==> uppers[k] !== "PATH")
```

[`toolchain-rules.ts:77-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L77-L89)

```typescript
export function pinnedSettings(pathName: string, path: string, bin: string, home: string, toolchain: string, lean: string, folder: string, windows: boolean): Setting[] {
  // A Lean process's environment names the pinned toolchain, its home, lean and folder, puts its bin first on PATH, and leaves Lake no Lean or elan to pick on its own
  //@ ensures \result.length === 7
  //@ ensures \result[0].name === pathName
  //@ ensures path === "" ==> \result[0].value === bin
  //@ ensures path !== "" && windows ==> \result[0].value === bin + ";" + path
  //@ ensures path !== "" && !windows ==> \result[0].value === bin + ":" + path
  //@ ensures \result[1].name === "ELAN_HOME" && \result[1].value === home
  //@ ensures \result[2].name === "ELAN_TOOLCHAIN" && \result[2].value === toolchain
  //@ ensures \result[3].name === "LAKE_OVERRIDE_LEAN" && \result[3].value === "false"
  //@ ensures \result[4].name === "LEAN" && \result[4].value === lean
  //@ ensures \result[5].name === "LEAN_SYSROOT" && \result[5].value === folder
  //@ ensures \result[6].name === "ELAN" && \result[6].value === ""
```

[`lean-commands-rules.ts:21-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/lean-commands-rules.ts#L21-L44)

```typescript
/**
 * Where the lines of kinds `kinds` go. The first header is the file's header, unless a command came before it; each
 * command before the count is one of the file's commands; the first count is the count; and the first error is Lean's
 * error. Each later error is an error too, and is left out: Lean's first one stops the reading. Every other line that
 * isn't blank is unread: a line that isn't JSON or is no line the reading prints, a header after the header or after a
 * command, and a command or a count after the count.
 */
export function placeLines(kinds: number[]): LinePlaces {
  // Each line but a blank one or a later error is the header, a command, the count, the error or unread; the header precedes the commands, they the count, each first of its kind.
  //@ ensures \result.header === -1 || (0 <= \result.header && \result.header < kinds.length && kinds[\result.header] === 2)
  //@ ensures \result.count === -1 || (0 <= \result.count && \result.count < kinds.length && kinds[\result.count] === 4)
  //@ ensures \result.error === -1 || (0 <= \result.error && \result.error < kinds.length && kinds[\result.error] === 5)
  //@ ensures forall(k: nat, k < \result.records.length ==> 0 <= \result.records[k] && \result.records[k] < kinds.length && kinds[\result.records[k]] === 3)
  //@ ensures forall(k: nat, k < \result.unread.length ==> 0 <= \result.unread[k] && \result.unread[k] < kinds.length && kinds[\result.unread[k]] !== 0 && kinds[\result.unread[k]] !== 5)
  //@ ensures forall(k: nat, k + 1 < \result.records.length ==> \result.records[k] < \result.records[k + 1])
  //@ ensures forall(k: nat, k + 1 < \result.unread.length ==> \result.unread[k] < \result.unread[k + 1])
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.header < \result.records[k] && (\result.count === -1 || \result.records[k] < \result.count))
  //@ ensures forall(k: nat, k < \result.unread.length ==> \result.unread[k] !== \result.header && \result.unread[k] !== \result.count)
  //@ ensures forall(k: nat, k < \result.unread.length && kinds[\result.unread[k]] === 3 ==> 0 <= \result.count && \result.count < \result.unread[k])
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] !== 0 && kinds[p] !== 5 ==> p === \result.header || p === \result.count || exists(k: nat, k < \result.records.length && \result.records[k] === p) || exists(k: nat, k < \result.unread.length && \result.unread[k] === p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 3 && (\result.count === -1 || p < \result.count) ==> exists(k: nat, k < \result.records.length && \result.records[k] === p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 2 ==> (0 <= \result.header && \result.header <= p) || exists(k: nat, k < \result.records.length && \result.records[k] < p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 4 ==> 0 <= \result.count && \result.count <= p)
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 5 ==> 0 <= \result.error && \result.error <= p)
```

</details>

### Invariants

<details>
<summary>An --audit file that differs from the bundled audit program beyond CRLF line endings is refused with exit 2.</summary>

```mermaid
flowchart LR
    before["local/PddKitAudit.lean has the bundled filename but one line of its program has been removed"] --> call["I run pdd-kit tool lemmascript trust --audit local/PddKitAudit.lean src/clamp.ts"] --> result["the command exits 2 and rejects the changed audit program before building the unit"]
```

**Caption:** An --audit file that differs from the bundled audit program beyond CRLF line endings is refused with exit 2.

**Tests**

<details>
<summary>Scenario: the command exits 2 and rejects the changed audit program before building the unit</summary>

```gherkin
@integration @planned
Scenario: the command exits 2 and rejects the changed audit program before building the unit
  Given local/PddKitAudit.lean has the bundled filename but one line of its program has been removed
  When I run pdd-kit tool lemmascript trust --audit local/PddKitAudit.lean src/clamp.ts
  Then the command exits 2 and rejects the changed audit program before building the unit
```

</details>

</details>

<details>
<summary>The trust gate accepts a constant only when every axiom it rests on is allowed, it is no axiom lsc didn't write, and it carries no @[extern] or @[implemented_by]</summary>

```mermaid
flowchart LR
  A["theorem f.spec, axioms propext, Quot.sound"] -->|passes| P["accepted"]
  B["axiom clamp_spec that lsc wrote, axioms clamp_spec"] -->|passes| P
  C["theorem g.spec, axioms propext, Lean.ofReduceBool"] -->|fails| F["refused"]
  D["axiom clamp_spec, not written by lsc"] -->|fails| F
  E["def h with @[extern]"] -->|fails| F
```

**Caption:** passesGate accepts f.spec on propext and Quot.sound and the axiom lsc wrote for clamp, and refuses a native axiom, an axiom lsc didn't write, and an @[extern] def. Value domain: the rules compare names, kinds and shapes only for equality, ask only whether a text is empty, and search an axiom's name only for the ASCII text native_decide; Lean characters and UTF-16 agree on all of this for well-formed strings. test/audit-rules-domain.test.ts checks lone surrogates and the numbers JSON.parse gives. The committed test: [`audit-rules-domain.test.ts:1-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/audit-rules-domain.test.ts#L1-L178).

**Formal specs**

[`audit-rules.ts:31-34`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L31-L34)

```typescript
export function passesGate(axioms: string[], externAxioms: string[], kind: string, externAxiom: boolean, extern: boolean, implementedBy: boolean): boolean {
  //@ type i nat
  // The trust gate accepts a constant only when every axiom it rests on is allowed, it is no axiom lsc didn't write, and it carries no @[extern] or @[implemented_by]
  //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isAllowedAxiom(axioms[k], externAxioms)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy)
```

[`audit-rules.ts:21-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L21-L23)

```typescript
export function isAllowedAxiom(axiom: string, externAxioms: string[]): boolean {
  //@ ensures \result <==> (isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom)))
```

[`audit-rules.ts:9-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L9-L10)

```typescript
export function isStandardAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound")
```

[`audit-rules.ts:15-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L15-L16)

```typescript
export function isNativeAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0)
```

**Tests**

<details>
<summary>Scenario: A theorem resting on standard axioms alone passes the gate</summary>

```gherkin
@test @proved @spotGateStandard
Scenario: A theorem resting on standard axioms alone passes the gate
  Given passesGate(["propext", "Quot.sound"], [], "theorem", false, false, false)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteGateStandard
Scenario: a proof that it gives false fails
  Given passesGate(["propext", "Quot.sound"], [], "theorem", false, false, false)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A theorem resting on a native-code axiom fails the gate</summary>

```gherkin
@test @proved @spotGateNative
Scenario: A theorem resting on a native-code axiom fails the gate
  Given passesGate(["propext", "Lean.ofReduceBool"], [], "theorem", false, false, false)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteGateNative
Scenario: a proof that it gives true fails
  Given passesGate(["propext", "Lean.ofReduceBool"], [], "theorem", false, false, false)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: The axiom lsc wrote for an extern passes the gate</summary>

```gherkin
@test @proved @spotGateExternAxiom
Scenario: The axiom lsc wrote for an extern passes the gate
  Given passesGate(["clamp_spec"], ["clamp_spec"], "axiom", true, false, false)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteGateExternAxiom
Scenario: a proof that it gives false fails
  Given passesGate(["clamp_spec"], ["clamp_spec"], "axiom", true, false, false)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: An axiom named as an extern's, but not one lsc wrote, fails the gate</summary>

```gherkin
@test @proved @spotGateOtherAxiom
Scenario: An axiom named as an extern's, but not one lsc wrote, fails the gate
  Given passesGate(["clamp_spec"], ["clamp_spec"], "axiom", false, false, false)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteGateOtherAxiom
Scenario: a proof that it gives true fails
  Given passesGate(["clamp_spec"], ["clamp_spec"], "axiom", false, false, false)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A def carrying @[extern] fails the gate</summary>

```gherkin
@test @proved @spotGateExtern
Scenario: A def carrying @[extern] fails the gate
  Given passesGate(["propext"], [], "def", false, true, false)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteGateExtern
Scenario: a proof that it gives true fails
  Given passesGate(["propext"], [], "def", false, true, false)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A def carrying @[implemented_by] fails the gate</summary>

```gherkin
@test @proved @spotGateImplementedBy
Scenario: A def carrying @[implemented_by] fails the gate
  Given passesGate(["propext"], [], "def", false, false, true)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteGateImplementedBy
Scenario: a proof that it gives true fails
  Given passesGate(["propext"], [], "def", false, false, true)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: the axiom rules keep their contracts in Node on names with astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the axiom rules keep their contracts in Node on names with astral characters and lone surrogates
  Given 3,000 generated axiom lists, extern lists, kinds and flags, names with lone surrogates included
  When  passesGate and isUnmarked decide each
  Then  each answer is the contract restated in JavaScript
```

</details>

<details>
<summary>Scenario: LemmaScript: //@ skip, a //@ verify that leaves a function out, and sorry, native_decide, @[extern], @[implemented_by] or a hand-written axiom fail whatever comment they have</summary>

```gherkin
@integration @passed
Scenario: LemmaScript: //@ skip, a //@ verify that leaves a function out, and sorry, native_decide, @[extern], @[implemented_by] or a hand-written axiom fail whatever comment they have
  Given a fake audit of a project with a sorry, a native_decide theorem, an @[extern] def, an @[implemented_by] def and a hand-written axiom
  When  the trust gate reads it
  Then  it fails each with its reason
```

</details>

</details>

<details>
<summary>The trust gate lets a proof rest on an axiom only when it is one of Lean's three standard axioms or one lsc wrote for an extern, and never on sorryAx or a native-code axiom</summary>

```mermaid
flowchart LR
  A["propext"] -->|standard| Y["allowed"]
  B["clamp_spec, an extern axiom"] -->|lsc wrote it| Y
  C["sorryAx, even listed as an extern axiom"] --> N["refused"]
  D["Lean.ofReduceBool, even listed as an extern axiom"] --> N
  E["big._native.native_decide.ax_1_1"] -->|native code| N
```

**Caption:** isAllowedAxiom allows propext and the extern axiom clamp_spec, and refuses sorryAx and native-code axioms even when they are listed as extern axioms. Value domain: the rules compare names, kinds and shapes only for equality, ask only whether a text is empty, and search an axiom's name only for the ASCII text native_decide; Lean characters and UTF-16 agree on all of this for well-formed strings. test/audit-rules-domain.test.ts checks lone surrogates and the numbers JSON.parse gives. The committed test: [`audit-rules-domain.test.ts:1-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/audit-rules-domain.test.ts#L1-L178).

**Formal spec**

[`audit-rules.ts:21-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L21-L23)

```typescript
export function isAllowedAxiom(axiom: string, externAxioms: string[]): boolean {
  // The trust gate lets a proof rest on an axiom only when it is one of Lean's three standard axioms or one lsc wrote for an extern, and never on sorryAx or a native-code axiom
  //@ ensures \result <==> (isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom)))
```

[`audit-rules.ts:9-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L9-L10)

```typescript
export function isStandardAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound")
```

[`audit-rules.ts:15-16`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L15-L16)

```typescript
export function isNativeAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0)
```

**Tests**

<details>
<summary>Scenario: Propext is one of Lean's three standard axioms</summary>

```gherkin
@test @proved @spotStandardPropext
Scenario: Propext is one of Lean's three standard axioms
  Given isStandardAxiom("propext")
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteStandardPropext
Scenario: a proof that it gives false fails
  Given isStandardAxiom("propext")
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: Lean.ofReduceBool, which native_decide brings in, trusts compiled code</summary>

```gherkin
@test @proved @spotNativeReduceBool
Scenario: Lean.ofReduceBool, which native_decide brings in, trusts compiled code
  Given isNativeAxiom("Lean.ofReduceBool")
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteNativeReduceBool
Scenario: a proof that it gives false fails
  Given isNativeAxiom("Lean.ofReduceBool")
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: Classical.choice and Quot.sound are standard too, and sorryAx is not</summary>

```gherkin
@test @proved @spotStandardAll
Scenario: Classical.choice and Quot.sound are standard too, and sorryAx is not
  Given isStandardAxiom("Classical.choice") && isStandardAxiom("Quot.sound") && !isStandardAxiom("sorryAx")
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteStandardAll
Scenario: a proof that it gives false fails
  Given isStandardAxiom("Classical.choice") && isStandardAxiom("Quot.sound") && !isStandardAxiom("sorryAx")
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: Lean.ofReduceNat, Lean.trustCompiler and any name holding native_decide trust compiled code, and propext does not</summary>

```gherkin
@test @proved @spotNativeAll
Scenario: Lean.ofReduceNat, Lean.trustCompiler and any name holding native_decide trust compiled code, and propext does not
  Given isNativeAxiom("Lean.ofReduceNat") && isNativeAxiom("Lean.trustCompiler") && isNativeAxiom("big._native.native_decide.ax_1_1") && !isNativeAxiom("propext")
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteNativeAll
Scenario: a proof that it gives false fails
  Given isNativeAxiom("Lean.ofReduceNat") && isNativeAxiom("Lean.trustCompiler") && isNativeAxiom("big._native.native_decide.ax_1_1") && !isNativeAxiom("propext")
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: The axiom lsc wrote for an extern is one a proof may rest on</summary>

```gherkin
@test @proved @spotAllowedExtern
Scenario: The axiom lsc wrote for an extern is one a proof may rest on
  Given isAllowedAxiom("clamp_spec", ["clamp_spec"])
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteAllowedExtern
Scenario: a proof that it gives false fails
  Given isAllowedAxiom("clamp_spec", ["clamp_spec"])
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: SorryAx is never allowed, even named among the extern axioms</summary>

```gherkin
@test @proved @spotAllowedSorry
Scenario: SorryAx is never allowed, even named among the extern axioms
  Given isAllowedAxiom("sorryAx", ["sorryAx"])
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteAllowedSorry
Scenario: a proof that it gives true fails
  Given isAllowedAxiom("sorryAx", ["sorryAx"])
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A native-code axiom is never allowed, even named among the extern axioms</summary>

```gherkin
@test @proved @spotAllowedNative
Scenario: A native-code axiom is never allowed, even named among the extern axioms
  Given isAllowedAxiom("Lean.ofReduceBool", ["Lean.ofReduceBool"])
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteAllowedNative
Scenario: a proof that it gives true fails
  Given isAllowedAxiom("Lean.ofReduceBool", ["Lean.ofReduceBool"])
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

</details>

<details>
<summary>The axiom report leaves a constant unmarked only when it rests on standard axioms alone, declares no axiom or opaque, and carries no @[extern] or @[implemented_by]</summary>

```mermaid
flowchart LR
  A["theorem on propext, Classical.choice, Quot.sound"] --> U["unmarked: counted as standard"]
  B["theorem on clamp_spec"] --> M["marked"]
  C["declared opaque"] --> M
  D["declared axiom"] --> M
  E["def with @[implemented_by]"] --> M
```

**Caption:** isUnmarked counts a theorem on the three standard axioms, and marks one on an extern axiom, a declared opaque or axiom, and an @[implemented_by] def. Value domain: the rules compare names, kinds and shapes only for equality, ask only whether a text is empty, and search an axiom's name only for the ASCII text native_decide; Lean characters and UTF-16 agree on all of this for well-formed strings. test/audit-rules-domain.test.ts checks lone surrogates and the numbers JSON.parse gives. The committed test: [`audit-rules-domain.test.ts:1-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/audit-rules-domain.test.ts#L1-L178).

**Formal spec**

[`audit-rules.ts:51-54`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L51-L54)

```typescript
export function isUnmarked(axioms: string[], kind: string, declared: boolean, extern: boolean, implementedBy: boolean): boolean {
  //@ type i nat
  // The axiom report leaves a constant unmarked only when it rests on standard axioms alone, declares no axiom or opaque, and carries no @[extern] or @[implemented_by]
  //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isStandardAxiom(axioms[k])) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy)
```

[`audit-rules.ts:9-10`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L9-L10)

```typescript
export function isStandardAxiom(axiom: string): boolean {
  //@ ensures \result <==> (axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound")
```

**Tests**

<details>
<summary>Scenario: The report leaves a theorem resting on the three standard axioms unmarked</summary>

```gherkin
@test @proved @spotUnmarkedStandard
Scenario: The report leaves a theorem resting on the three standard axioms unmarked
  Given isUnmarked(["propext", "Classical.choice", "Quot.sound"], "theorem", true, false, false)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteUnmarkedStandard
Scenario: a proof that it gives false fails
  Given isUnmarked(["propext", "Classical.choice", "Quot.sound"], "theorem", true, false, false)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: The report marks a declared opaque</summary>

```gherkin
@test @proved @spotUnmarkedOpaque
Scenario: The report marks a declared opaque
  Given isUnmarked([], "opaque", true, false, false)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteUnmarkedOpaque
Scenario: a proof that it gives true fails
  Given isUnmarked([], "opaque", true, false, false)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: The report marks a theorem resting on an extern's axiom, which the gate accepts</summary>

```gherkin
@test @proved @spotUnmarkedExternAxiom
Scenario: The report marks a theorem resting on an extern's axiom, which the gate accepts
  Given isUnmarked(["clamp_spec"], "theorem", true, false, false)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteUnmarkedExternAxiom
Scenario: a proof that it gives true fails
  Given isUnmarked(["clamp_spec"], "theorem", true, false, false)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: The report marks a declared axiom, an @[extern] and an @[implemented_by], and not an axiom it didn't declare</summary>

```gherkin
@test @proved @spotUnmarkedMarks
Scenario: The report marks a declared axiom, an @[extern] and an @[implemented_by], and not an axiom it didn't declare
  Given !isUnmarked([], "axiom", true, false, false) && isUnmarked([], "axiom", false, false, false) && !isUnmarked(["propext"], "def", true, true, false) &&  …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteUnmarkedMarks
Scenario: a proof that it gives false fails
  Given !isUnmarked([], "axiom", true, false, false) && isUnmarked([], "axiom", false, false, false) && !isUnmarked(["propext"], "def", true, true, false) &&  …)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

</details>

<details>
<summary>The audit reader takes a line as a constant only when it has exactly the audit's thirteen fields, each with the shape the audit prints it in</summary>

```mermaid
flowchart LR
  A["13 fields: name P.f.spec, kind theorem, declared true, axioms [], value null, ..."] -->|every field in its shape| C["constant"]
  B["12 fields: axioms missing"] --> X["not a constant"]
  D["13 fields, type twice and axioms missing"] --> X
  E["13 fields, axioms [1], not all text"] --> X
```

**Caption:** isAuditRecord takes a record with all thirteen fields in their shapes as a constant, and refuses one missing a field, naming a field twice, or holding a field in the wrong shape. Value domain: the rules compare names, kinds and shapes only for equality, ask only whether a text is empty, and search an axiom's name only for the ASCII text native_decide; Lean characters and UTF-16 agree on all of this for well-formed strings. test/audit-rules-domain.test.ts checks lone surrogates and the numbers JSON.parse gives. The committed test: [`audit-rules-domain.test.ts:1-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/audit-rules-domain.test.ts#L1-L178).

**Formal spec**

[`audit-rules.ts:85-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L85-L89)

```typescript
export function isAuditRecord(keys: string[], shapes: string[], texts: string[]): boolean {
  //@ type i nat
  //@ requires keys.length === shapes.length && keys.length === texts.length
  // The audit reader takes a line as a constant only when it has exactly the audit's thirteen fields, each with the shape the audit prints it in
  //@ ensures \result <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
```

[`audit-rules.ts:74-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L74-L75)

```typescript
export function fieldFits(field: string, shape: string, text: string): boolean {
  //@ ensures \result <==> (((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0) || (field === "kind" && shape === "string" && isAuditKind(text)) || ((field === "declared" || field === "extern") && shape === "boolean") || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings") || (field === "type" && shape === "string") || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string")))
```

[`audit-rules.ts:68-69`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L68-L69)

```typescript
export function isAuditKind(kind: string): boolean {
  //@ ensures \result <==> (kind === "theorem" || kind === "def" || kind === "axiom" || kind === "opaque" || kind === "inductive" || kind === "constructor" || kind === "recursor" || kind === "quot")
```

**Tests**

<details>
<summary>Scenario: A kind the audit prints fits the kind field, and one it doesn't print doesn't</summary>

```gherkin
@test @proved @spotFieldKind
Scenario: A kind the audit prints fits the kind field, and one it doesn't print doesn't
  Given isAuditKind("quot") && fieldFits("kind", "string", "recursor") && !fieldFits("kind", "string", "lemma")
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteFieldKind
Scenario: a proof that it gives true fails
  Given fieldFits("kind", "string", "lemma")
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: Each of the eight kinds the audit prints is a kind, and lemma is not</summary>

```gherkin
@test @proved @spotAuditKinds
Scenario: Each of the eight kinds the audit prints is a kind, and lemma is not
  Given isAuditKind("theorem") && isAuditKind("def") && isAuditKind("axiom") && isAuditKind("opaque") && isAuditKind("inductive") && isAuditKind("constructor" …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteAuditKinds
Scenario: a proof that it gives false fails
  Given isAuditKind("theorem") && isAuditKind("def") && isAuditKind("axiom") && isAuditKind("opaque") && isAuditKind("inductive") && isAuditKind("constructor" …)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: Each field takes the shapes the audit prints it in: a value or implemented_by as text, an empty type, and never an empty name, a declared flag as text, axioms of other values</summary>

```gherkin
@test @proved @spotFieldShapes
Scenario: Each field takes the shapes the audit prints it in: a value or implemented_by as text, an empty type, and never an empty name, a declared flag as text, axioms of other values
  Given fieldFits("implemented_by", "string", "P.f.impl") && fieldFits("value", "string", "") && fieldFits("type", "string", "") && fieldFits("levels", "strin …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteFieldShapes
Scenario: a proof that it gives false fails
  Given fieldFits("implemented_by", "string", "P.f.impl") && fieldFits("value", "string", "") && fieldFits("type", "string", "") && fieldFits("levels", "strin …)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A record with the audit's thirteen fields, each in the audit's shape, is an audit record</summary>

```gherkin
@test @proved @spotRecordWhole
Scenario: A record with the audit's thirteen fields, each in the audit's shape, is an audit record
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "a …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteRecordWhole
Scenario: a proof that it gives false fails
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "a …)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A record of thirteen fields that names one field twice, and so lacks another, isn't an audit record, whichever field it lacks</summary>

```gherkin
@test @proved @spotRecordEachField
Scenario: A record of thirteen fields that names one field twice, and so lacks another, isn't an audit record, whichever field it lacks
  Given !isAuditRecord(["type", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", " …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteRecordEachField
Scenario: a proof that it gives true fails
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "t …)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A record whose axioms field is missing is not an audit record</summary>

```gherkin
@test @proved @spotRecordMissingAxioms
Scenario: A record whose axioms field is missing is not an audit record
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by"], [ …)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteRecordMissingAxioms
Scenario: a proof that it gives true fails
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by"], [ …)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A record whose axioms field holds something other than strings is not an audit record</summary>

```gherkin
@test @proved @spotRecordAxiomsNotStrings
Scenario: A record whose axioms field holds something other than strings is not an audit record
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "a …)
  When  the rule decides it
  Then  the answer is false
```

</details>

<details>
<summary>Scenario: a proof that it gives true fails</summary>

```gherkin
@test @refuted @refuteRecordAxiomsNotStrings
Scenario: a proof that it gives true fails
  Given isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "a …)
  When  a proof claims the answer is true
  Then  Lean rejects the claim
```

</details>

</details>

<details>
<summary>The audit reader takes a line as a module, the first count, a theorem's first states pair or a constant only in exactly that record's shape, and as a problem otherwise</summary>

```mermaid
flowchart LR
  A["{module: P}"] --> M["module"]
  B["{constants: 36}, first"] --> C["count"]
  B2["{constants: 36}, after a count"] --> X["problem"]
  D["{states: {theorem: P.f.spec, def: P.f.spec_triple}}, new"] --> S["states"]
  D2["the same theorem again"] --> X
  E["{constants: 1.5}"] --> X
```

**Caption:** auditLineKind reads a module line, the first whole-number count and a theorem's first states pair, and makes a second count, a repeated theorem and a count of 1.5 problems. Value domain: the rules compare names, kinds and shapes only for equality, ask only whether a text is empty, and search an axiom's name only for the ASCII text native_decide; Lean characters and UTF-16 agree on all of this for well-formed strings. test/audit-rules-domain.test.ts checks lone surrogates and the numbers JSON.parse gives. The committed test: [`audit-rules-domain.test.ts:1-178`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/audit-rules-domain.test.ts#L1-L178).

**Formal spec**

[`audit-rules.ts:127-134`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L127-L134)

```typescript
export function auditLineKind(keys: string[], shapes: string[], texts: string[], pairKeys: string[], pairShapes: string[], pairTexts: string[], counted: boolean, stated: boolean): string {
  //@ requires keys.length === shapes.length && keys.length === texts.length && pairKeys.length === pairShapes.length && pairKeys.length === pairTexts.length
  //@ ensures \result === "module" <==> (keys.length === 1 && keys[0] === "module" && shapes[0] === "string")
  //@ ensures \result === "count" <==> (keys.length === 1 && keys[0] === "constants" && shapes[0] === "integer" && !counted)
  //@ ensures \result === "states" <==> (keys.length === 1 && keys[0] === "states" && isStatesPair(pairKeys, pairShapes, pairTexts) && !stated)
  //@ ensures \result === "constant" <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
  // The audit reader takes a line as a module, the first count, a theorem's first states pair or a constant only in exactly that record's shape, and as a problem otherwise
  //@ ensures \result === "module" || \result === "count" || \result === "states" || \result === "constant" || \result === "problem"
```

[`audit-rules.ts:105-107`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L105-L107)

```typescript
export function isStatesPair(keys: string[], shapes: string[], texts: string[]): boolean {
  //@ requires keys.length === shapes.length && keys.length === texts.length
  //@ ensures \result <==> (keys.length === 2 && keys.includes("theorem") && keys.includes("def") && shapes[0] === "string" && shapes[1] === "string" && texts[0].length > 0 && texts[1].length > 0)
```

[`audit-rules.ts:116-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L116-L117)

```typescript
export function statedTheorem(keys: string[], texts: string[]): string {
  //@ ensures \result === (keys.length === 2 && texts.length === 2 ? (keys[0] === "theorem" ? texts[0] : texts[1]) : "")
```

[`audit-rules.ts:74-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/audit-rules.ts#L74-L75)

```typescript
export function fieldFits(field: string, shape: string, text: string): boolean {
  //@ ensures \result <==> (((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0) || (field === "kind" && shape === "string" && isAuditKind(text)) || ((field === "declared" || field === "extern") && shape === "boolean") || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings") || (field === "type" && shape === "string") || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string")))
```

**Tests**

<details>
<summary>Scenario: A states pair names its theorem by its theorem key, in either order</summary>

```gherkin
@test @proved @spotStatesPairOrder
Scenario: A states pair names its theorem by its theorem key, in either order
  Given isStatesPair(["def", "theorem"], ["string", "string"], ["P.f.spec_triple", "P.f.spec"]) && statedTheorem(["def", "theorem"], ["P.f.spec_triple", "P.f. …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives "P.f.spec_triple" fails</summary>

```gherkin
@test @refuted @refuteStatesPairOrder
Scenario: a proof that it gives "P.f.spec_triple" fails
  Given statedTheorem(["def", "theorem"], ["P.f.spec_triple", "P.f.spec"])
  When  a proof claims the answer is "P.f.spec_triple"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A states object with either text empty, either value not text, or either key another is no pair</summary>

```gherkin
@test @proved @spotStatesPairRejects
Scenario: A states object with either text empty, either value not text, or either key another is no pair
  Given !isStatesPair(["theorem", "def"], ["string", "string"], ["", "P.f.spec_triple"]) && !isStatesPair(["theorem", "def"], ["string", "string"], ["P.f.spec …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteStatesPairRejects
Scenario: a proof that it gives false fails
  Given !isStatesPair(["theorem", "def"], ["string", "string"], ["", "P.f.spec_triple"]) && !isStatesPair(["theorem", "def"], ["string", "string"], ["P.f.spec …)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: An object that isn't a pair names no theorem: the empty text</summary>

```gherkin
@test @proved @spotStatedTheoremNoPair
Scenario: An object that isn't a pair names no theorem: the empty text
  Given statedTheorem(["theorem"], ["P.f.spec"])
  When  the rule decides it
  Then  the answer is ""
```

</details>

<details>
<summary>Scenario: a proof that it gives "P.f.spec" fails</summary>

```gherkin
@test @refuted @refuteStatedTheoremNoPair
Scenario: a proof that it gives "P.f.spec" fails
  Given statedTheorem(["theorem"], ["P.f.spec"])
  When  a proof claims the answer is "P.f.spec"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: Two keys with one text, or one key with two texts, name no theorem</summary>

```gherkin
@test @proved @spotStatedTheoremLengths
Scenario: Two keys with one text, or one key with two texts, name no theorem
  Given statedTheorem(["theorem", "def"], ["P.f.spec"]) === "" && statedTheorem(["theorem"], ["P.f.spec", "P.f.spec_triple"]) === ""
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteStatedTheoremLengths
Scenario: a proof that it gives false fails
  Given statedTheorem(["theorem", "def"], ["P.f.spec"]) === "" && statedTheorem(["theorem"], ["P.f.spec", "P.f.spec_triple"]) === ""
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A line naming one module is a module line</summary>

```gherkin
@test @proved @spotLineModule
Scenario: A line naming one module is a module line
  Given auditLineKind(["module"], ["string"], ["P"], [], [], [], false, false)
  When  the rule decides it
  Then  the answer is "module"
```

</details>

<details>
<summary>Scenario: a proof that it gives "problem" fails</summary>

```gherkin
@test @refuted @refuteLineModule
Scenario: a proof that it gives "problem" fails
  Given auditLineKind(["module"], ["string"], ["P"], [], [], [], false, false)
  When  a proof claims the answer is "problem"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: The first closing count is the count</summary>

```gherkin
@test @proved @spotLineFirstCount
Scenario: The first closing count is the count
  Given auditLineKind(["constants"], ["integer"], [""], [], [], [], false, false)
  When  the rule decides it
  Then  the answer is "count"
```

</details>

<details>
<summary>Scenario: a proof that it gives "problem" fails</summary>

```gherkin
@test @refuted @refuteLineFirstCount
Scenario: a proof that it gives "problem" fails
  Given auditLineKind(["constants"], ["integer"], [""], [], [], [], false, false)
  When  a proof claims the answer is "problem"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A states line for a theorem the reader holds no pair for is a states line</summary>

```gherkin
@test @proved @spotLineStates
Scenario: A states line for a theorem the reader holds no pair for is a states line
  Given auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, false)
  When  the rule decides it
  Then  the answer is "states"
```

</details>

<details>
<summary>Scenario: a proof that it gives "problem" fails</summary>

```gherkin
@test @refuted @refuteLineStates
Scenario: a proof that it gives "problem" fails
  Given auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, false)
  When  a proof claims the answer is "problem"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A line with the thirteen fields in the audit's shapes is a constant</summary>

```gherkin
@test @proved @spotLineConstant
Scenario: A line with the thirteen fields in the audit's shapes is a constant
  Given auditLineKind(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "a …)
  When  the rule decides it
  Then  the answer is "constant"
```

</details>

<details>
<summary>Scenario: a proof that it gives "problem" fails</summary>

```gherkin
@test @refuted @refuteLineConstant
Scenario: a proof that it gives "problem" fails
  Given auditLineKind(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "a …)
  When  a proof claims the answer is "problem"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A module that isn't text, or a count that isn't a whole number, is a problem</summary>

```gherkin
@test @proved @spotLineShapes
Scenario: A module that isn't text, or a count that isn't a whole number, is a problem
  Given auditLineKind(["module"], ["integer"], [""], [], [], [], false, false) === "problem" && auditLineKind(["constants"], ["number"], [""], [], [], [], fal …)
  When  the rule decides it
  Then  the answer is true
```

</details>

<details>
<summary>Scenario: a proof that it gives false fails</summary>

```gherkin
@test @refuted @refuteLineShapes
Scenario: a proof that it gives false fails
  Given auditLineKind(["module"], ["integer"], [""], [], [], [], false, false) === "problem" && auditLineKind(["constants"], ["number"], [""], [], [], [], fal …)
  When  a proof claims the answer is false
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A second closing count is a problem</summary>

```gherkin
@test @proved @spotLineSecondCount
Scenario: A second closing count is a problem
  Given auditLineKind(["constants"], ["integer"], [""], [], [], [], true, false)
  When  the rule decides it
  Then  the answer is "problem"
```

</details>

<details>
<summary>Scenario: a proof that it gives "count" fails</summary>

```gherkin
@test @refuted @refuteLineSecondCount
Scenario: a proof that it gives "count" fails
  Given auditLineKind(["constants"], ["integer"], [""], [], [], [], true, false)
  When  a proof claims the answer is "count"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: A states line for a theorem the reader already holds a pair for is a problem</summary>

```gherkin
@test @proved @spotLineStatedTwice
Scenario: A states line for a theorem the reader already holds a pair for is a problem
  Given auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, true)
  When  the rule decides it
  Then  the answer is "problem"
```

</details>

<details>
<summary>Scenario: a proof that it gives "states" fails</summary>

```gherkin
@test @refuted @refuteLineStatedTwice
Scenario: a proof that it gives "states" fails
  Given auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, true)
  When  a proof claims the answer is "states"
  Then  Lean rejects the claim
```

</details>

<details>
<summary>Scenario: audit output that is cut short, garbled, repeated or missing a module is a problem</summary>

```gherkin
@integration @passed
Scenario: audit output that is cut short, garbled, repeated or missing a module is a problem
  Given the captured audit output of a probe project, cut short, with a line that isn't JSON, a constant printed twice, a missing module, a states line for an unprinted theorem, and a theorem stated twice
  When  parseLeanAudit reads each
  Then  it reports each as the problem it is
```

</details>

<details>
<summary>Scenario: the reader takes each generated line as auditLineKind's contract says, names with lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the reader takes each generated line as auditLineKind's contract says, names with lone surrogates included
  Given 2,000 generated module, states and constant lines, with lone surrogates and wrong shapes
  When  parseLeanAudit reads each line alone
  Then  it takes each as the contract restated in JavaScript says
```

</details>

<details>
<summary>Scenario: the reader takes a line by the JSON shape of its values: integers, fractions, ±Infinity, -0 and 2^53±1</summary>

```gherkin
@integration @passed
Scenario: the reader takes a line by the JSON shape of its values: integers, fractions, ±Infinity, -0 and 2^53±1
  Given closing counts 0, -0, 2.0, 1e3, 2^53±1, 1.5, 1e400, -1e400 and NaN, and constants whose declared or axioms field has the wrong shape
  When  parseLeanAudit reads each
  Then  it reads a count only for an integer, and takes no constant with a wrong shape
```

</details>

</details>

<details>
<summary>The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears</summary>

```mermaid
flowchart LR
  A["line 1: x -- sorry"] -->|line comment blanked| N["not reported"]
  B["line 2: s := #quot;sorry#quot;"] -->|string blanked| N
  C["line 3: /- a /- b -/ sorry -/ x"] -->|nested block comment blanked| N
  D["line 4: sorry"] --> R["reported: sorry, line 4"]
  style R fill:#f8d7da
  style N fill:#d4edda
```

**Caption:** Only the sorry on line 4 stands outside a comment or string, so it alone is reported, on its own line (red); the line comment, the string and the nested block comment hide theirs (green). Value domain: no rule takes a number at its boundary; the only numbers are positions below a string's length. The proof reads strings as Unicode characters and Node as UTF-16 code units. Every character the rules compare against is ASCII or in the BMP, so a character outside the BMP (one character in the proof, two code units in Node) matches none of them in either reading, and in a comment it blanks to one space in the proof and two in Node, each reading keeping its own length and newlines. test/marker-rules-domain.test.ts reads every contract as JavaScript on 3,000 generated sources with an astral character and both lone surrogates and checks each rule against it. The committed test: [`marker-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/marker-rules-domain.test.ts#L1-L62).

**Formal specs**

[`marker-rules.ts:227-232`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L227-L232)

```typescript
export function blankLean(source: string): string {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === blankCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2)))
```

[`marker-rules.ts:332-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L332-L338)

```typescript
export function watchedWords(line: string, watched: string[]): string[] {
  //@ type i nat
  // The Lean marker scan reports every watched word outside the comments and strings it reads, on the line where it appears
  //@ ensures forall(j: nat, j < watched.length ==> (\result.includes(watched[j]) <==> exists(p: nat, p < line.length && wordStartsAt(line, p) && line.slice(p, nameEnd(line, p)) === watched[j])))
  // Note: only watched words, each once, so markers.ts reports a word once on a line however often the line uses it.
  //@ ensures forall(j: nat, j < \result.length ==> watched.includes(\result[j]))
  //@ ensures forall(j: nat, j < \result.length ==> forall(m: nat, m < j ==> \result[m] !== \result[j]))
```

[`marker-rules.ts:104-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L104-L106)

```typescript
function interpolates(name: string): boolean {
  return name === "s!" || name === "f!" || name === "println!";
}
```

[`marker-rules.ts:122-151`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L122-L151)

```typescript
function codeStep(state: LexState, c: string, next: string): LexState {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === codeStep(state, c, next)
  const stack = state.stack;
  if (state.seen === 1) return { depth: state.depth, mode: 0, word: state.word, count: 0, seen: 0, stack: stack, name: state.name + c };
  if (c === "-" && next === "-") return { depth: state.depth, mode: 1, word: 0, count: 0, seen: 0, stack: stack, name: state.name };
  if (c === "\"") return { depth: state.depth, mode: interpolates(state.name) ? 14 : 2, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "{" && stack !== "") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: stack + "b", name: "" };
  if (c === "}" && stack.length > 0 && stack.slice(stack.length - 1) === "h") return { depth: state.depth, mode: 14, word: 0, count: 0, seen: 0, stack: stack.slice(0, stack.length - 1), name: "" };
  if (c === "}" && stack.length > 0) return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: stack.slice(0, stack.length - 1), name: "" };
  if (c === "\u00ab") return { depth: state.depth, mode: 5, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "'" && state.word === 1) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: 0, stack: stack, name: state.name + c };
  if (c === "`" && (isNameStart(next) || isHalf(next) || next === "\u00ab")) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: 0, stack: stack, name: c };
  if (c === "'" && next !== "'") return { depth: state.depth, mode: 6, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  const number = state.word >= 2 && state.word <= 9 ? numberWord(state.word, c, next) : 0;
  if (number > 0) return { depth: state.depth, mode: 0, word: number, count: 0, seen: 0, stack: stack, name: "" };
  if (isDigit(c) && (state.word === 12 || state.word === 13)) return { depth: state.depth, mode: 0, word: 12, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "." && next === ".") return { depth: state.depth, mode: 0, word: 11, count: 0, seen: 0, stack: stack, name: "" };
  if (c === "." && state.word !== 11 && (isNameStart(next) || isHalf(next) || next === "\u00ab")) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: 0, stack: stack, name: state.word === 1 || state.word === 10 ? state.name + c : "" };
  if (c === "." && state.word !== 11) return { depth: state.depth, mode: 0, word: 13, count: 0, seen: 0, stack: stack, name: "" };
  const unit = isHalf(c) && isHalf(next) ? c + next : c;
  const seen = isHalf(c) && isHalf(next) ? 1 : 0;
  if (state.word === 1 && isNameRest(unit)) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: seen, stack: stack, name: state.name + c };
  if (c === "r" && (next === "\"" || next === "#")) return { depth: state.depth, mode: 10, word: 0, count: 0, seen: 0, stack: stack, name: "" };
  if (isNameStart(unit)) return { depth: state.depth, mode: 0, word: 1, count: 0, seen: seen, stack: stack, name: c };
  if (c === "0" && (next === "x" || next === "X" || next === "o" || next === "O" || next === "b" || next === "B")) return { depth: state.depth, mode: 0, word: 7, count: 0, seen: 0, stack: stack, name: "" };
  if (isDigit(c)) return { depth: state.depth, mode: 0, word: 2, count: 0, seen: 0, stack: stack, name: "" };
  if (c === " " || c === "\t" || c === "\n" || c === "\r") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: stack, name: state.name };
  return { depth: state.depth, mode: 0, word: 0, count: 0, seen: seen, stack: stack, name: "" };
}
```

[`marker-rules.ts:165-191`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L165-L191)

```typescript
function lexStep(state: LexState, c: string, next: string): LexState {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === lexStep(state, c, next)
  if (state.mode === 15) return { depth: state.depth, mode: 14, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 14 && c === "{") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack + "h", name: "" };
  if (state.mode === 14) return { depth: state.depth, mode: c === "\\" ? 15 : c === "\"" ? 0 : 14, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 4) return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack, name: state.name };
  if (state.mode === 3) return { depth: state.depth, mode: 2, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 2) return { depth: state.depth, mode: c === "\\" ? 3 : c === "\"" ? 0 : 2, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 1) return { depth: state.depth, mode: c === "\n" ? 0 : 1, word: 0, count: 0, seen: 0, stack: state.stack, name: state.name };
  if (state.mode === 5) return { depth: state.depth, mode: c === "\u00bb" ? 0 : 5, word: c === "\u00bb" ? 10 : 0, count: 0, seen: 0, stack: state.stack, name: c === "\u00bb" ? c : "" };
  if (state.mode === 6) return { depth: state.depth, mode: c === "\\" ? 7 : isHalf(c) && isHalf(next) ? 13 : 9, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 7) return { depth: state.depth, mode: c === "x" || c === "u" ? 8 : 9, word: 0, count: c === "x" ? 2 : c === "u" ? 4 : 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 8) return { depth: state.depth, mode: state.count <= 1 ? 9 : 8, word: 0, count: state.count - 1, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 13) return { depth: state.depth, mode: 9, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 9 && c === "'") return { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 10 && c === "#") return { depth: state.depth, mode: 10, word: 0, count: state.count + 1, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 10 && c === "\"") return { depth: state.depth, mode: 11, word: 0, count: state.count, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 11) return { depth: state.depth, mode: c === "\"" ? (state.count === 0 ? 0 : 12) : 11, word: 0, count: state.count, seen: 0, stack: state.stack, name: "" };
  if (state.mode === 12 && c === "#") return { depth: state.depth, mode: state.seen + 1 === state.count ? 0 : 12, word: 0, count: state.count, seen: state.seen + 1 === state.count ? 0 : state.seen + 1, stack: state.stack, name: "" };
  if (state.mode === 12) return { depth: state.depth, mode: c === "\"" ? 12 : 11, word: 0, count: state.count, seen: 0, stack: state.stack, name: "" };
  const code: LexState = state.mode === 0 ? state : { depth: state.depth, mode: 0, word: 0, count: 0, seen: 0, stack: state.stack, name: "" };
  if (c === "/" && next === "-") return { depth: code.depth + 1, mode: 4, word: 0, count: 0, seen: 0, stack: state.stack, name: code.name };
  if (code.depth > 0 && c === "-" && next === "/") return { depth: code.depth - 1, mode: 4, word: 0, count: 0, seen: 0, stack: state.stack, name: code.name };
  if (code.depth > 0) return code;
  return codeStep(code, c, next);
}
```

[`marker-rules.ts:195-200`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L195-L200)

```typescript
export function lexStateAt(source: string, k: number): LexState {
  //@ type k nat
  //@ decreases k
  if (k === 0) return { depth: 0, mode: 0, word: 0, count: 0, seen: 0, stack: "", name: "" };
  return lexStep(lexStateAt(source, k - 1), source.slice(k - 1, k), source.slice(k, k + 1));
}
```

[`marker-rules.ts:209-216`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L209-L216)

```typescript
export function blankCharacter(state: LexState, c: string, next: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === blankCharacter(state, c, next)
  if (c === "\n") return "\n";
  if ((state.mode === 0 && state.depth === 0 && !(c === "/" && next === "-") && !(c === "-" && next === "-") && !(c === "'" && state.word !== 1 && next !== "'" && state.seen !== 1)) || state.mode === 10) return c;
  if (((state.mode === 2 || state.mode === 14) && c === "\"") || (state.mode === 5 && c === "\u00bb") || ((state.mode === 11 || state.mode === 12) && (c === "\"" || c === "#"))) return c;
  return " ";
}
```

[`marker-rules.ts:301-307`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L301-L307)

```typescript
export function wordStartsAt(line: string, p: number): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === wordStartsAt(line, p)
  const c = line.slice(p, p + 1);
  const before = p === 0 ? "" : line.slice(p - 1, p);
  return c !== "" && isWordCharacter(c) && "0123456789".indexOf(c) < 0 && !isNameCharacter(before) && before !== "." && before !== "«";
}
```

[`marker-rules.ts:292-297`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L292-L297)

```typescript
export function nameEnd(line: string, p: number): number {
  //@ type p nat
  //@ decreases line.length - p
  if (p >= line.length || !isNameCharacter(line.slice(p, p + 1))) return p;
  return nameEnd(line, p + 1);
}
```

[`marker-rules.ts:20-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L20-L24)

```typescript
function isWordCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordCharacter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
```

[`marker-rules.ts:28-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L28-L32)

```typescript
function isNameCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isNameCharacter(c)
  return isWordCharacter(c) || c === "'";
}
```

[`marker-rules.spec.lean:68-79`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.spec.lean#L68-L79)

```lean
theorem blankCharacter_newline (state : LexState) (c next : String) :
    Pure.blankCharacter state c next = "\n" ↔ c = "\n" := by
  unfold Pure.blankCharacter
  split
  · simp_all
  · rename_i h
    split
    · simp_all
    · split
      · simp_all
      · simp only [h, iff_false]
        decide
```

**Tests**

<details>
<summary>Scenario: spotLineCommentBlanked</summary>

```gherkin
@test @proved @spotLineCommentBlanked
Scenario: spotLineCommentBlanked
  Given the Lean source x -- sorry, a newline and y
  When  the scan blanks it
  Then  it reads x and nine spaces, a newline and y
```

</details>

<details>
<summary>Scenario: refuteLineCommentKept</summary>

```gherkin
@test @refuted @refuteLineCommentKept
Scenario: refuteLineCommentKept
  Given the Lean source x -- sorry, a newline and y
  When  the scan blanks it
  Then  it reads x -- sorry, a newline and y
```

</details>

<details>
<summary>Scenario: spotNestedBlockBlanked</summary>

```gherkin
@test @proved @spotNestedBlockBlanked
Scenario: spotNestedBlockBlanked
  Given the Lean source /- a /- b -/ sorry -/x
  When  the scan blanks it
  Then  it reads 21 spaces and x
```

</details>

<details>
<summary>Scenario: refuteInnerBlockClosesComment</summary>

```gherkin
@test @refuted @refuteInnerBlockClosesComment
Scenario: refuteInnerBlockClosesComment
  Given the Lean source /- a /- b -/ sorry -/x
  When  the scan blanks it
  Then  it reads 18 spaces, -/ and x
```

</details>

<details>
<summary>Scenario: spotStringBlanked</summary>

```gherkin
@test @proved @spotStringBlanked
Scenario: spotStringBlanked
  Given the Lean source s := "sorry"
  When  the scan blanks it
  Then  it reads s := " and five spaces and "
```

</details>

<details>
<summary>Scenario: spotStringGapKeepsLine</summary>

```gherkin
@test @proved @spotStringGapKeepsLine
Scenario: spotStringGapKeepsLine
  Given a string "a\ then a newline, b", a newline and sorry
  When  the scan blanks it
  Then  it reads ", two spaces, a newline, a space, ", a newline and sorry
  And   the sorry stays on line 3
```

</details>

<details>
<summary>Scenario: refuteStringGapDropsLine</summary>

```gherkin
@test @refuted @refuteStringGapDropsLine
Scenario: refuteStringGapDropsLine
  Given a string "a\ then a newline, b", a newline and sorry
  When  the scan blanks it
  Then  it reads ", three spaces, ", a newline and sorry, on line 2
```

</details>

<details>
<summary>Scenario: spotOpenThenSlashStaysOpen</summary>

```gherkin
@test @proved @spotOpenThenSlashStaysOpen
Scenario: spotOpenThenSlashStaysOpen
  Given the Lean source /-/ sorry
  When  the scan blanks it
  Then  it reads nine spaces
```

</details>

<details>
<summary>Scenario: spotWatchedWordUsed</summary>

```gherkin
@test @proved @spotWatchedWordUsed
Scenario: spotWatchedWordUsed
  Given the line axiom a : sorry = sorry
  And   the watched words sorry, admit and axiom
  When  the scan reads the watched words it uses
  Then  sorry is among them
```

</details>

<details>
<summary>Scenario: refuteUsedWordMissed</summary>

```gherkin
@test @refuted @refuteUsedWordMissed
Scenario: refuteUsedWordMissed
  Given the line axiom a : sorry = sorry
  And   the watched words sorry, admit and axiom
  When  the scan reads the watched words it uses
  Then  sorry is not among them
```

</details>

<details>
<summary>Scenario: spotUnusedWordNotReported</summary>

```gherkin
@test @proved @spotUnusedWordNotReported
Scenario: spotUnusedWordNotReported
  Given the line axiom a : sorry = sorry
  And   the watched words sorry, admit and axiom
  When  the scan reads the watched words it uses
  Then  admit is not among them
```

</details>

<details>
<summary>Scenario: spotLongerNamesNotReported</summary>

```gherkin
@test @proved @spotLongerNamesNotReported
Scenario: spotLongerNamesNotReported
  Given the line Foo.sorry «sorry» sorry' x_sorry sorry_x
  And   the watched word sorry
  When  the scan reads the watched words it uses
  Then  sorry is not among them
```

</details>

<details>
<summary>Scenario: refuteDottedNameReported</summary>

```gherkin
@test @refuted @refuteDottedNameReported
Scenario: refuteDottedNameReported
  Given the line Foo.sorry «sorry» sorry' x_sorry sorry_x
  And   the watched word sorry
  When  the scan reads the watched words it uses
  Then  sorry is among them
```

</details>

<details>
<summary>Scenario: spotMinusIsCode</summary>

```gherkin
@test @proved @spotMinusIsCode
Scenario: spotMinusIsCode
  Given the Lean source a-b sorry
  When  the scan blanks it
  Then  it reads a-b sorry
```

</details>

<details>
<summary>Scenario: refuteMinusStartsComment</summary>

```gherkin
@test @refuted @refuteMinusStartsComment
Scenario: refuteMinusStartsComment
  Given the Lean source a-b sorry
  When  the scan blanks it
  Then  it reads a and eight spaces
```

</details>

<details>
<summary>Scenario: spotEmptyStringThenCode</summary>

```gherkin
@test @proved @spotEmptyStringThenCode
Scenario: spotEmptyStringThenCode
  Given the Lean source "" sorry
  When  the scan blanks it
  Then  it reads "" sorry
```

</details>

<details>
<summary>Scenario: refuteEmptyStringRunsOn</summary>

```gherkin
@test @refuted @refuteEmptyStringRunsOn
Scenario: refuteEmptyStringRunsOn
  Given the Lean source "" sorry
  When  the scan blanks it
  Then  it reads "" and six spaces
```

</details>

<details>
<summary>Scenario: spotEscapedQuoteStaysInString</summary>

```gherkin
@test @proved @spotEscapedQuoteStaysInString
Scenario: spotEscapedQuoteStaysInString
  Given the Lean source "a\"sorry" x
  When  the scan blanks it
  Then  it reads ", eight spaces, " and x after a space
```

</details>

<details>
<summary>Scenario: refuteEscapedQuoteEndsString</summary>

```gherkin
@test @refuted @refuteEscapedQuoteEndsString
Scenario: refuteEscapedQuoteEndsString
  Given the Lean source "a\"sorry" x
  When  the scan blanks it
  Then  it reads ", three spaces, sorry, " and x after a space
```

</details>

<details>
<summary>Scenario: spotWordAtLineStart</summary>

```gherkin
@test @proved @spotWordAtLineStart
Scenario: spotWordAtLineStart
  Given the line sorry
  And   the watched word sorry
  When  the scan reads the watched words it uses
  Then  sorry is among them
```

</details>

<details>
<summary>Scenario: spotLetterOrDigitBesideIsNone</summary>

```gherkin
@test @proved @spotLetterOrDigitBesideIsNone
Scenario: spotLetterOrDigitBesideIsNone
  Given the line Xsorry 0sorry sorryX sorry0
  And   the watched word sorry
  When  the scan reads the watched words it uses
  Then  sorry is not among them
```

</details>

<details>
<summary>Scenario: refuteLetterOrDigitBesideReported</summary>

```gherkin
@test @refuted @refuteLetterOrDigitBesideReported
Scenario: refuteLetterOrDigitBesideReported
  Given the line Xsorry 0sorry sorryX sorry0
  And   the watched word sorry
  When  the scan reads the watched words it uses
  Then  sorry is among them
```

</details>

<details>
<summary>Scenario: spotDigitStartsNoWord</summary>

```gherkin
@test @proved @spotDigitStartsNoWord
Scenario: spotDigitStartsNoWord
  Given the line 1sorry
  And   the watched word 1sorry
  When  the scan reads the watched words it uses
  Then  1sorry is not among them
```

</details>

<details>
<summary>Scenario: spotCharLiteralHoldsQuote</summary>

```gherkin
@test @proved @spotCharLiteralHoldsQuote
Scenario: spotCharLiteralHoldsQuote
  Given the Lean source c := '"' sorry
  When  the scan blanks it
  Then  it reads c :=, four spaces and sorry
```

</details>

<details>
<summary>Scenario: refuteCharLiteralOpensString</summary>

```gherkin
@test @refuted @refuteCharLiteralOpensString
Scenario: refuteCharLiteralOpensString
  Given the Lean source c := '"' sorry
  When  the scan blanks it
  Then  it reads c := '" and seven spaces
```

</details>

<details>
<summary>Scenario: spotRawStringBackslash</summary>

```gherkin
@test @proved @spotRawStringBackslash
Scenario: spotRawStringBackslash
  Given the Lean source r"\" sorry
  When  the scan blanks it
  Then  it reads r", a space, " and sorry
```

</details>

<details>
<summary>Scenario: refuteRawBackslashEscapes</summary>

```gherkin
@test @refuted @refuteRawBackslashEscapes
Scenario: refuteRawBackslashEscapes
  Given the Lean source r"\" sorry
  When  the scan blanks it
  Then  it reads r" and eight spaces
```

</details>

<details>
<summary>Scenario: spotRawStringHashes</summary>

```gherkin
@test @proved @spotRawStringHashes
Scenario: spotRawStringHashes
  Given the Lean source r#"a"b"# sorry
  When  the scan blanks it
  Then  it reads r#", a space, ", a space, "# and sorry
```

</details>

<details>
<summary>Scenario: spotPrimeGoesOnName</summary>

```gherkin
@test @proved @spotPrimeGoesOnName
Scenario: spotPrimeGoesOnName
  Given the Lean source x'"a" sorry
  When  the scan blanks it
  Then  it reads x'", a space, " and sorry
```

</details>

<details>
<summary>Scenario: spotEscapeLiteralThenName</summary>

```gherkin
@test @proved @spotEscapeLiteralThenName
Scenario: spotEscapeLiteralThenName
  Given the Lean source f '\n'sorry
  When  the scan blanks it
  Then  it reads f, five spaces and sorry
```

</details>

<details>
<summary>Scenario: refuteClosingQuoteKept</summary>

```gherkin
@test @refuted @refuteClosingQuoteKept
Scenario: refuteClosingQuoteKept
  Given the Lean source f '\n'sorry
  When  the scan blanks it
  Then  it reads f ', two spaces and 'sorry
```

</details>

<details>
<summary>Scenario: spotNumberThenCharLiteral</summary>

```gherkin
@test @proved @spotNumberThenCharLiteral
Scenario: spotNumberThenCharLiteral
  Given the Lean source 1'"' sorry
  When  the scan blanks it
  Then  it reads 1, four spaces and sorry
```

</details>

<details>
<summary>Scenario: spotGuillemetNameHoldsQuote</summary>

```gherkin
@test @proved @spotGuillemetNameHoldsQuote
Scenario: spotGuillemetNameHoldsQuote
  Given the Lean source «a"b» sorry
  When  the scan blanks it
  Then  it reads «, three spaces, » and sorry
```

</details>

<details>
<summary>Scenario: spotHexEscapeLiteral</summary>

```gherkin
@test @proved @spotHexEscapeLiteral
Scenario: spotHexEscapeLiteral
  Given the Lean source '\x41'sorry
  When  the scan blanks it
  Then  it reads six spaces and sorry
```

</details>

<details>
<summary>Scenario: spotQualifiedNameThenString</summary>

```gherkin
@test @proved @spotQualifiedNameThenString
Scenario: spotQualifiedNameThenString
  Given the Lean source Foo.r"\"" sorry
  When  the scan blanks it
  Then  it reads Foo.r", two spaces, " and sorry
```

</details>

<details>
<summary>Scenario: refuteQualifiedROpensRawString</summary>

```gherkin
@test @refuted @refuteQualifiedROpensRawString
Scenario: refuteQualifiedROpensRawString
  Given the Lean source Foo.r"\"" sorry
  When  the scan blanks it
  Then  it reads Foo.r", a space, "" and six spaces
```

</details>

<details>
<summary>Scenario: spotGuillemetQualifiedThenString</summary>

```gherkin
@test @proved @spotGuillemetQualifiedThenString
Scenario: spotGuillemetQualifiedThenString
  Given the Lean source «a».r"\"" sorry
  When  the scan blanks it
  Then  it reads «, a space, ».r", two spaces, " and sorry
```

</details>

<details>
<summary>Scenario: spotNameLiteralThenString</summary>

```gherkin
@test @proved @spotNameLiteralThenString
Scenario: spotNameLiteralThenString
  Given the Lean source `r"\"" sorry
  When  the scan blanks it
  Then  it reads `r", two spaces, " and sorry
```

</details>

<details>
<summary>Scenario: spotDotNameThenString</summary>

```gherkin
@test @proved @spotDotNameThenString
Scenario: spotDotNameThenString
  Given the Lean source (x).r"\"" sorry
  When  the scan blanks it
  Then  it reads (x).r", two spaces, " and sorry
```

</details>

<details>
<summary>Scenario: spotFieldIndexThenName</summary>

```gherkin
@test @proved @spotFieldIndexThenName
Scenario: spotFieldIndexThenName
  Given the Lean source s.1.r"\"" x
  When  the scan blanks it
  Then  it reads s.1.r", two spaces, " and x
```

</details>

<details>
<summary>Scenario: spotDotDotThenRawString</summary>

```gherkin
@test @proved @spotDotDotThenRawString
Scenario: spotDotDotThenRawString
  Given the Lean source ..r#"\"# x
  When  the scan blanks it
  Then  it reads ..r#", a space, "# and x
```

</details>

<details>
<summary>Scenario: spotRawStringThenString</summary>

```gherkin
@test @proved @spotRawStringThenString
Scenario: spotRawStringThenString
  Given the Lean source r#"\"#"x" sorry
  When  the scan blanks it
  Then  it reads r#", a space, "#", a space, " and sorry
```

</details>

<details>
<summary>Scenario: spotInterpolatedHoleString</summary>

```gherkin
@test @proved @spotInterpolatedHoleString
Scenario: spotInterpolatedHoleString
  Given the Lean source s!"{"\""}" x
  When  the scan blanks it
  Then  it reads s!", a space, ", two spaces, "}" and x
```

</details>

<details>
<summary>Scenario: refuteHoleStringClosesOuter</summary>

```gherkin
@test @refuted @refuteHoleStringClosesOuter
Scenario: refuteHoleStringClosesOuter
  Given the Lean source s!"{"\""}" x
  When  the scan blanks it
  Then  it reads s!"{", a space, ""}" and x
```

</details>

<details>
<summary>Scenario: spotInterpolatingNames</summary>

```gherkin
@test @proved @spotInterpolatingNames
Scenario: spotInterpolatingNames
  Given the names s!, println!, dbg_trace, panic! and throwError
  When  the scan asks which take an interpolated string
  Then  s! and println! do, and dbg_trace, panic! and throwError don't
```

</details>

<details>
<summary>Scenario: spotEscapedBraceIsText</summary>

```gherkin
@test @proved @spotEscapedBraceIsText
Scenario: spotEscapedBraceIsText
  Given the Lean source s!"\{" x
  When  the scan blanks it
  Then  it reads s!", two spaces, " and x
```

</details>

<details>
<summary>Scenario: spotCommentKeepsInterpolation</summary>

```gherkin
@test @proved @spotCommentKeepsInterpolation
Scenario: spotCommentKeepsInterpolation
  Given the Lean source s!--, a newline, then "{"\""}"x
  When  the scan blanks it
  Then  it reads s!, two spaces, a newline, then ", a space, ", two spaces, "}" and x
```

</details>

<details>
<summary>Scenario: spotNameLiteralIsPlain</summary>

```gherkin
@test @proved @spotNameLiteralIsPlain
Scenario: spotNameLiteralIsPlain
  Given the Lean source `s! "{" x
  When  the scan blanks it
  Then  it reads `s! ", a space, " and x
```

</details>

<details>
<summary>Scenario: spotGuillemetQualifierIsPlain</summary>

```gherkin
@test @proved @spotGuillemetQualifierIsPlain
Scenario: spotGuillemetQualifierIsPlain
  Given the Lean source «a».s! "{" x
  When  the scan blanks it
  Then  it reads «, a space, ».s! ", a space, " and x
```

</details>

<details>
<summary>Scenario: spotHoleRawStringClosesHole</summary>

```gherkin
@test @proved @spotHoleRawStringClosesHole
Scenario: spotHoleRawStringClosesHole
  Given the Lean source s!"{r#"\"#}" x
  When  the scan blanks it
  Then  it reads s!", a space, r#", a space, "#}" and x
```

</details>

<details>
<summary>Scenario: the Lean marker scan reports what its regular expressions did, on every code unit and on generated source with no string gap</summary>

```gherkin
@integration @passed
Scenario: the Lean marker scan reports what its regular expressions did, on every code unit and on generated source with no string gap
  Given each UTF-16 code unit c in local c instance, x c y, set_option c pp.all and c sorry
  And   20,000 generated Lean sources with no string gap
  When  the scan and the regular expressions it replaced read each
  Then  they report the same markers, lines and text
```

</details>

<details>
<summary>Scenario: a string gap keeps the lines after it: the sorry on line 4 is reported on line 4, with line 4's text</summary>

```gherkin
@integration @passed
Scenario: a string gap keeps the lines after it: the sorry on line 4 is reported on line 4, with line 4's text
  Given a string with a gap on lines 1 and 2, a theorem on line 3 and sorry on line 4
  When  the scan reads it
  Then  it reports sorry on line 4 with the text sorry
```

</details>

<details>
<summary>Scenario: a long comment is read in one pass: the sorry after 100,000 characters of comment is reported on its own line</summary>

```gherkin
@integration @passed
Scenario: a long comment is read in one pass: the sorry after 100,000 characters of comment is reported on its own line
  Given a 90,000-character line comment, then a 100,000-character block comment and sorry on line 2
  When  the scan reads it
  Then  it reports sorry on line 2 alone
```

</details>

<details>
<summary>Scenario: each rule answers as its contract reads in Node, on source with characters outside the BMP and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: each rule answers as its contract reads in Node, on source with characters outside the BMP and lone surrogates
  Given 3,000 generated Lean sources with an astral character and both lone surrogates
  When  each rule reads them, and each lines
  Then  each answer is what its contract says, read as JavaScript
```

</details>

<details>
<summary>Scenario: the scans name a shadowed Math, a patched built-in, a ghost write, a skip, a negative index, a Unicode escape and, in the Lean, a sorry, an axiom and a macro</summary>

```gherkin
@integration @passed
Scenario: the scans name a shadowed Math, a patched built-in, a ghost write, a skip, a negative index, a Unicode escape and, in the Lean, a sorry, an axiom and a macro
  Given Lean with sorry in a comment, an axiom, native_decide, a macro, a local instance, set_option debug.skipKernelTC and a sorry
  When  the scan reads it
  Then  it reports each on its line, and not the sorry in the comment
```

</details>

Still open: A character literal such as '"' is read as code with a string after it, and a raw string such as r"\" as an ordinary string, so the scan can miss a word after either. Lean's own audit, report --axioms, is the account of what a declaration depends on, and neither gap touches it.

</details>

<details>
<summary>The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads</summary>

```mermaid
flowchart LR
  A["local instance : Inhabited Nat"] --> F["flagged"]
  B["scoped instance foo"] --> F
  C["set_option maxRecDepth 1000"] --> F
  D["local instances"] --> K["not flagged"]
  E["nonlocal instance"] --> K
  G["set_option trace.Meta true"] --> K
  style F fill:#f8d7da
  style K fill:#d4edda
```

**Caption:** A local or scoped instance and set_option maxRecDepth change what Lean checks, so their lines are flagged (red); local instances, nonlocal instance and a trace option change nothing and aren't (green). Value domain: no rule takes a number at its boundary; the only numbers are positions below a string's length. The proof reads strings as Unicode characters and Node as UTF-16 code units. Every character the rules compare against is ASCII or in the BMP, so a character outside the BMP (one character in the proof, two code units in Node) matches none of them in either reading, and in a comment it blanks to one space in the proof and two in Node, each reading keeping its own length and newlines. test/marker-rules-domain.test.ts reads every contract as JavaScript on 3,000 generated sources with an astral character and both lone surrogates and checks each rule against it. The committed test: [`marker-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/marker-rules-domain.test.ts#L1-L62).

**Formal specs**

[`marker-rules.ts:409-412`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L409-L412)

```typescript
export function usesLocalInstance(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && (instanceAfterAt(line, p, "local", spaces) || instanceAfterAt(line, p, "scoped", spaces)))
```

[`marker-rules.ts:456-459`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L456-L459)

```typescript
export function usesSetOption(line: string, spaces: string): boolean {
  //@ type i nat
  // The Lean marker scan flags each line with a local or scoped instance or a watched set_option, outside the comments and strings it reads
  //@ ensures \result <==> exists(p: nat, p < line.length && setOptionAt(line, p, spaces))
```

[`marker-rules.ts:390-394`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L390-L394)

```typescript
export function instanceAfterAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  const after = spaceEnd(line, p + keyword.length, spaces);
  return keywordAt(line, p, keyword, spaces) && line.slice(after, after + 8) === "instance" && !isWordCharacter(line.slice(after + 8, after + 9));
}
```

[`marker-rules.ts:383-386`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L383-L386)

```typescript
function keywordAt(line: string, p: number, keyword: string, spaces: string): boolean {
  //@ type p nat
  return line.slice(p, p + keyword.length) === keyword && (p === 0 || !isWordCharacter(line.slice(p - 1, p))) && spaceEnd(line, p + keyword.length, spaces) > p + keyword.length;
}
```

[`marker-rules.ts:438-441`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L438-L441)

```typescript
export function setOptionAt(line: string, p: number, spaces: string): boolean {
  //@ type p nat
  return keywordAt(line, p, "set_option", spaces) && watchedOptionAt(line, spaceEnd(line, p + 10, spaces));
}
```

[`marker-rules.ts:430-434`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L430-L434)

```typescript
function watchedOptionAt(line: string, p: number): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === watchedOptionAt(line, p)
  return line.slice(p, p + 18) === "debug.skipKernelTC" || line.slice(p, p + 11) === "maxRecDepth" || line.slice(p, p + 12) === "autoImplicit" || line.slice(p, p + 3) === "pp." || line.slice(p, p + 7) === "linter.";
}
```

[`marker-rules.ts:359-364`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L359-L364)

```typescript
export function spaceEnd(line: string, p: number, spaces: string): number {
  //@ type p nat
  //@ decreases line.length - p
  if (p >= line.length || spaces.indexOf(line.slice(p, p + 1)) < 0) return p;
  return spaceEnd(line, p + 1, spaces);
}
```

[`marker-rules.ts:20-24`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L20-L24)

```typescript
function isWordCharacter(c: string): boolean {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === isWordCharacter(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: spotLocalInstance</summary>

```gherkin
@test @proved @spotLocalInstance
Scenario: spotLocalInstance
  Given the line local instance : Inhabited Nat, with a space as the spaces
  When  the scan reads it
  Then  it uses a local instance
```

</details>

<details>
<summary>Scenario: spotScopedInstance</summary>

```gherkin
@test @proved @spotScopedInstance
Scenario: spotScopedInstance
  Given the line scoped, a tab, a space and instance foo, with a space and a tab as the spaces
  When  the scan reads it
  Then  it uses a local instance
```

</details>

<details>
<summary>Scenario: spotLocalInstancesIsNone</summary>

```gherkin
@test @proved @spotLocalInstancesIsNone
Scenario: spotLocalInstancesIsNone
  Given the line local instances
  When  the scan reads it
  Then  it uses no local instance
```

</details>

<details>
<summary>Scenario: spotNonlocalIsNone</summary>

```gherkin
@test @proved @spotNonlocalIsNone
Scenario: spotNonlocalIsNone
  Given the line nonlocal instance
  When  the scan reads it
  Then  it uses no local instance
```

</details>

<details>
<summary>Scenario: refuteNonlocalReported</summary>

```gherkin
@test @refuted @refuteNonlocalReported
Scenario: refuteNonlocalReported
  Given the line nonlocal instance
  When  the scan reads it
  Then  it uses a local instance
```

</details>

<details>
<summary>Scenario: spotSetOptionMaxRecDepth</summary>

```gherkin
@test @proved @spotSetOptionMaxRecDepth
Scenario: spotSetOptionMaxRecDepth
  Given the line set_option maxRecDepth 1000
  When  the scan reads it
  Then  it uses a set_option that changes what is checked
```

</details>

<details>
<summary>Scenario: spotSetOptionTraceIsNone</summary>

```gherkin
@test @proved @spotSetOptionTraceIsNone
Scenario: spotSetOptionTraceIsNone
  Given the line set_option trace.Meta true
  When  the scan reads it
  Then  it uses no such set_option
```

</details>

<details>
<summary>Scenario: refuteTraceOptionReported</summary>

```gherkin
@test @refuted @refuteTraceOptionReported
Scenario: refuteTraceOptionReported
  Given the line set_option trace.Meta true
  When  the scan reads it
  Then  it uses a set_option that changes what is checked
```

</details>

<details>
<summary>Scenario: spotSetOptionNoSpaceIsNone</summary>

```gherkin
@test @proved @spotSetOptionNoSpaceIsNone
Scenario: spotSetOptionNoSpaceIsNone
  Given the line set_optionmaxRecDepth
  When  the scan reads it
  Then  it uses no such set_option
```

</details>

<details>
<summary>Scenario: spotLocalInstanceAtLineEnd</summary>

```gherkin
@test @proved @spotLocalInstanceAtLineEnd
Scenario: spotLocalInstanceAtLineEnd
  Given the line local instance
  When  the scan reads it
  Then  it uses a local instance
```

</details>

<details>
<summary>Scenario: spotSetOptionSkipKernelTC</summary>

```gherkin
@test @proved @spotSetOptionSkipKernelTC
Scenario: spotSetOptionSkipKernelTC
  Given the line set_option debug.skipKernelTC true
  When  the scan reads it
  Then  it uses a set_option that changes what is checked
```

</details>

<details>
<summary>Scenario: spotSetOptionAutoImplicit</summary>

```gherkin
@test @proved @spotSetOptionAutoImplicit
Scenario: spotSetOptionAutoImplicit
  Given the line set_option autoImplicit false
  When  the scan reads it
  Then  it uses a set_option that changes what is checked
```

</details>

<details>
<summary>Scenario: spotSetOptionPp</summary>

```gherkin
@test @proved @spotSetOptionPp
Scenario: spotSetOptionPp
  Given the line set_option pp.all true
  When  the scan reads it
  Then  it uses a set_option that changes how a statement reads
```

</details>

<details>
<summary>Scenario: refutePpOptionMissed</summary>

```gherkin
@test @refuted @refutePpOptionMissed
Scenario: refutePpOptionMissed
  Given the line set_option pp.all true
  When  the scan reads it
  Then  it uses no such set_option
```

</details>

<details>
<summary>Scenario: spotSetOptionLinter</summary>

```gherkin
@test @proved @spotSetOptionLinter
Scenario: spotSetOptionLinter
  Given the line set_option linter.unusedVariables false
  When  the scan reads it
  Then  it uses a set_option that changes what is checked
```

</details>

</details>

<details>
<summary>The Lean marker scan reports each line that holds a hidden or non-ASCII whitespace character, in comments and strings too</summary>

```mermaid
flowchart LR
  A["-- a U+202E b, in a comment"] --> F["reported"]
  B["s := #quot;a U+00A0 b#quot;, in a string"] --> F
  C["x := a b, plain spaces"] --> K["not reported"]
  style F fill:#f8d7da
  style K fill:#d4edda
```

**Caption:** A right-to-left override (U+202E) in a comment and a no-break space (U+00A0) in a string are reported, since they hide what a line says (red); a line with only plain spaces isn't (green). Value domain: no rule takes a number at its boundary; the only numbers are positions below a string's length. The proof reads strings as Unicode characters and Node as UTF-16 code units. Every character the rules compare against is ASCII or in the BMP, so a character outside the BMP (one character in the proof, two code units in Node) matches none of them in either reading, and in a comment it blanks to one space in the proof and two in Node, each reading keeping its own length and newlines. test/marker-rules-domain.test.ts reads every contract as JavaScript on 3,000 generated sources with an astral character and both lone surrogates and checks each rule against it. The committed test: [`marker-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/marker-rules-domain.test.ts#L1-L62).

**Formal spec**

[`marker-rules.ts:516-519`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L516-L519)

```typescript
export function hasHiddenCharacter(line: string, hidden: string): boolean {
  //@ type i nat
  // The Lean marker scan reports each line that holds a hidden or non-ASCII whitespace character, in comments and strings too
  //@ ensures \result <==> exists(k: nat, k < line.length && hidden.indexOf(line.slice(k, k + 1)) >= 0)
```

**Tests**

<details>
<summary>Scenario: spotHiddenCharacter</summary>

```gherkin
@test @proved @spotHiddenCharacter
Scenario: spotHiddenCharacter
  Given the line a|b, with | as the hidden characters
  When  the scan reads it
  Then  it holds a hidden character
```

</details>

<details>
<summary>Scenario: refuteHiddenCharacterMissed</summary>

```gherkin
@test @refuted @refuteHiddenCharacterMissed
Scenario: refuteHiddenCharacterMissed
  Given the line a|b, with | as the hidden characters
  When  the scan reads it
  Then  it holds no hidden character
```

</details>

<details>
<summary>Scenario: spotNoHiddenCharacter</summary>

```gherkin
@test @proved @spotNoHiddenCharacter
Scenario: spotNoHiddenCharacter
  Given the line ab, with | as the hidden characters
  When  the scan reads it
  Then  it holds no hidden character
```

</details>

</details>

<details>
<summary>The Lean marker scan flags each line with a dot right before r and a quote that goes on no name, where Lean's grammar decides whether a raw string starts</summary>

```mermaid
flowchart LR
  A["(x).r#quot;#quot;: a dot after a bracket"] --> M["marked"]
  B["s.1.r#quot;#quot;: a dot after a field index"] --> M
  C["?.r# and two quotes and #: a dot after a token"] --> M
  D["Foo.r#quot;a#quot;: a dot right after a name"] --> N["not marked"]
  E["«a».r#quot;c#quot;: a dot after a name in guillemets"] --> N
  style M fill:#fff3cd
  style N fill:#d4edda
```

**Caption:** A dot before r and a quote after a bracket, a field index or a token is marked (yellow), since only Lean's grammar says whether a raw string starts there; one right after a name goes on the name and isn't (green). Value domain: no rule takes a number at its boundary; the only numbers are positions below a string's length. The proof reads strings as Unicode characters and Node as UTF-16 code units. Every character the rules compare against is ASCII or in the BMP, so a character outside the BMP (one character in the proof, two code units in Node) matches none of them in either reading, and in a comment it blanks to one space in the proof and two in Node, each reading keeping its own length and newlines. test/marker-rules-domain.test.ts reads every contract as JavaScript on 3,000 generated sources with an astral character and both lone surrogates and checks each rule against it. The committed test: [`marker-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/marker-rules-domain.test.ts#L1-L62).

**Formal spec**

[`marker-rules.ts:491-496`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L491-L496)

```typescript
export function dotRaws(source: string): string {
  //@ type i nat
  // The Lean marker scan flags each line with a dot right before r and a quote that goes on no name, where Lean's grammar decides whether a raw string starts
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === dotRawCharacter(lexStateAt(source, k), source.slice(k, k + 1), source.slice(k + 1, k + 2), source.slice(k + 2, k + 3)))
```

[`marker-rules.ts:479-488`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L479-L488)

```typescript
export function dotRawCharacter(state: LexState, c: string, next: string, after: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === dotRawCharacter(state, c, next, after)
  if (c === "\n") return "\n";
  if (c !== "." || next !== "r" || (after !== "\"" && after !== "#")) return " ";
  const word = state.mode === 0 ? state.word : 0;
  const read = lexStep(state, c, next);
  if (read.mode === 0 && read.depth === 0 && read.word === 1 && word !== 1 && word !== 10) return ".";
  return " ";
}
```

**Tests**

<details>
<summary>Scenario: spotDotRawMarked</summary>

```gherkin
@test @proved @spotDotRawMarked
Scenario: spotDotRawMarked
  Given the Lean source f (x).r"" s.1.r"" ?.r#""#
  When  the dot scan reads it
  Then  it marks the dot after (x), the dot after s.1 and the dot after ?, and nothing else
```

</details>

<details>
<summary>Scenario: spotDotRawAfterNameIsNone</summary>

```gherkin
@test @proved @spotDotRawAfterNameIsNone
Scenario: spotDotRawAfterNameIsNone
  Given the Lean source Foo.r"a" x?.r"b" «a».r"c"
  When  the dot scan reads it
  Then  it marks nothing
```

</details>

<details>
<summary>Scenario: refuteDotRawAfterNameMarked</summary>

```gherkin
@test @refuted @refuteDotRawAfterNameMarked
Scenario: refuteDotRawAfterNameMarked
  Given the Lean source Foo.r"a" x?.r"b" «a».r"c"
  When  the dot scan reads it
  Then  it marks the dot after Foo
```

</details>

Still open: Where the scan marks a dot, Lean's grammar decides whether the r after it starts a name or a raw string; the scan reads a name, so a marker after it may be missed, and leanMarkers says so on that line.

</details>

<details>
<summary>The Lean marker scan flags each line with a brace in a plain string, which a syntax around the string may read as an interpolated string whose braces hold code</summary>

```mermaid
flowchart LR
  A["f #quot;{#quot; x: a brace in a plain string"] --> M["marked"]
  B["s!#quot;{x}#quot;: the hole of an interpolated string"] --> N["not marked: its brace is code"]
  style M fill:#fff3cd
  style N fill:#d4edda
```

**Caption:** A brace inside a plain string is marked (yellow), since a syntax around the string may read it as code; the brace that opens an s! string's hole is code already and isn't (green). Value domain: no rule takes a number at its boundary; the only numbers are positions below a string's length. The proof reads strings as Unicode characters and Node as UTF-16 code units. Every character the rules compare against is ASCII or in the BMP, so a character outside the BMP (one character in the proof, two code units in Node) matches none of them in either reading, and in a comment it blanks to one space in the proof and two in Node, each reading keeping its own length and newlines. test/marker-rules-domain.test.ts reads every contract as JavaScript on 3,000 generated sources with an astral character and both lone surrogates and checks each rule against it. The committed test: [`marker-rules-domain.test.ts:1-62`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/marker-rules-domain.test.ts#L1-L62).

**Formal spec**

[`marker-rules.ts:266-271`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L266-L271)

```typescript
export function stringBraces(source: string): string {
  //@ type i nat
  // The Lean marker scan flags each line with a brace in a plain string, which a syntax around the string may read as an interpolated string whose braces hold code
  //@ ensures \result.length === source.length
  //@ ensures forall(k: nat, k < source.length ==> (\result.slice(k, k + 1) === "\n" <==> source.slice(k, k + 1) === "\n"))
  //@ ensures forall(k: nat, k < source.length ==> \result.slice(k, k + 1) === braceCharacter(lexStateAt(source, k), source.slice(k, k + 1)))
```

[`marker-rules.ts:257-263`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/marker-rules.ts#L257-L263)

```typescript
export function braceCharacter(state: LexState, c: string): string {
  // Note: the call is the function itself, which the proofs of the loops that call it rely on.
  //@ ensures \result === braceCharacter(state, c)
  if (c === "\n") return "\n";
  if (state.mode === 2 && c === "{") return "{";
  return " ";
}
```

**Tests**

<details>
<summary>Scenario: spotPlainBraceMarked</summary>

```gherkin
@test @proved @spotPlainBraceMarked
Scenario: spotPlainBraceMarked
  Given the Lean source f "{" x
  When  the brace scan reads it
  Then  it marks the brace in the string, and nothing else
```

</details>

<details>
<summary>Scenario: spotInterpolatedBraceUnmarked</summary>

```gherkin
@test @proved @spotInterpolatedBraceUnmarked
Scenario: spotInterpolatedBraceUnmarked
  Given the Lean source s!"{x}"
  When  the brace scan reads it
  Then  it marks nothing: that brace opens the hole of an interpolated string
```

</details>

Still open: Where the scan marks a brace in a string, a syntax around the string, as throwErrorAt's or trace's, may read it as an interpolated string whose braces hold code; the scan reads a plain string, and leanMarkers says so on that line.

</details>

<details>
<summary>A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program</summary>

```mermaid
flowchart LR
  E["HOME, LEAN_CC, Elan_Toolchain, PATH, KEPT"] --> U["upper case, by Node"] --> R["kept-variable rule"]
  R --> K["HOME, KEPT kept"]
  R --> D["LEAN_CC, ELAN_TOOLCHAIN, PATH dropped"]
```

**Caption:** Every spelling of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the eight variables Lake reads to pick a toolchain or program is dropped; every other variable is kept as it was.

**Formal specs**

[`toolchain-rules.ts:30-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L30-L33)

```typescript
export function keptVariables(uppers: string[]): boolean[] {
  // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
  //@ ensures \result.length === uppers.length
  //@ ensures forall(k: nat, k < uppers.length ==> (\result[k] <==> !replacedName(uppers[k])))
```

[`toolchain-rules.ts:22-27`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L22-L27)

```typescript
//@ pure
export function replacedName(upper: string): boolean {
  // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
  //@ ensures \result <==> (upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || (upper in leanOverrides()))
  return upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || leanOverrides().includes(upper);
}
```

**Tests**

<details>
<summary>Scenario: a variable Lake doesn't read is kept</summary>

```gherkin
@test @proved @spotKeepsOtherVariable
Scenario: a variable Lake doesn't read is kept
  Given the names "HOME" and "LEAN_CC"
  When  the kept-variable rule reads the names in upper case
  Then  HOME is kept
```

</details>

<details>
<summary>Scenario: a variable Lake reads to pick a compiler is dropped</summary>

```gherkin
@test @proved @spotDropsOverride
Scenario: a variable Lake reads to pick a compiler is dropped
  Given the names "HOME" and "LEAN_CC"
  When  the kept-variable rule reads the names in upper case
  Then  LEAN_CC is dropped
```

</details>

<details>
<summary>Scenario: an inherited ELAN_TOOLCHAIN is dropped</summary>

```gherkin
@test @proved @spotDropsToolchainVariable
Scenario: an inherited ELAN_TOOLCHAIN is dropped
  Given the name "ELAN_TOOLCHAIN"
  When  the kept-variable rule reads the names in upper case
  Then  it is dropped
```

</details>

<details>
<summary>Scenario: an inherited PATH is dropped</summary>

```gherkin
@test @proved @spotDropsPath
Scenario: an inherited PATH is dropped
  Given the name "PATH"
  When  the kept-variable rule reads the names in upper case
  Then  it is dropped
```

</details>

<details>
<summary>Scenario: a longer name is kept</summary>

```gherkin
@test @proved @spotKeepsLongerName
Scenario: a longer name is kept
  Given the name "LEAN_CCX"
  When  the kept-variable rule reads the names in upper case
  Then  it is kept
```

</details>

<details>
<summary>Scenario: another variable dropped</summary>

```gherkin
@test @refuted @refuteKeepsOtherVariable
Scenario: another variable dropped
  Given the names "HOME" and "LEAN_CC"
  When  the kept-variable rule reads the names in upper case
  Then  Lean can't prove that HOME is dropped
```

</details>

<details>
<summary>Scenario: an override kept</summary>

```gherkin
@test @refuted @refuteDropsOverride
Scenario: an override kept
  Given the names "HOME" and "LEAN_CC"
  When  the kept-variable rule reads the names in upper case
  Then  Lean can't prove that LEAN_CC is kept
```

</details>

<details>
<summary>Scenario: an inherited toolchain kept</summary>

```gherkin
@test @refuted @refuteDropsToolchainVariable
Scenario: an inherited toolchain kept
  Given the name "ELAN_TOOLCHAIN"
  When  the kept-variable rule reads the names in upper case
  Then  Lean can't prove that it is kept
```

</details>

<details>
<summary>Scenario: an inherited PATH kept beside the new one</summary>

```gherkin
@test @refuted @refuteDropsPath
Scenario: an inherited PATH kept beside the new one
  Given the name "PATH"
  When  the kept-variable rule reads the names in upper case
  Then  Lean can't prove that it is kept
```

</details>

<details>
<summary>Scenario: a longer name dropped</summary>

```gherkin
@test @refuted @refuteKeepsLongerName
Scenario: a longer name dropped
  Given the name "LEAN_CCX"
  When  the kept-variable rule reads the names in upper case
  Then  Lean can't prove that it is dropped
```

</details>

</details>

<details>
<summary>The PATH rule picks the first variable named PATH in any case, the one whose value a Lean process keeps after the toolchain's bin, and none when the environment has none</summary>

```mermaid
flowchart LR
  E["HOME, PATH, PATH"] --> P["PATH rule"] --> I["index 1"]
  N["HOME, LANG"] --> P2["PATH rule"] --> J["index 2: none"]
```

**Caption:** The PATH a Lean process keeps after the toolchain's bin is the first variable named PATH in any case; with none, the index is the number of variables.

**Formal spec**

[`toolchain-rules.ts:52-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L52-L56)

```typescript
export function pathIndex(uppers: string[]): number {
  // The PATH rule picks the first variable named PATH in any case, the one whose value a Lean process keeps after the toolchain's bin, and none when the environment has none
  //@ ensures 0 <= \result && \result <= uppers.length
  //@ ensures \result < uppers.length ==> uppers[\result] === "PATH"
  //@ ensures forall(k: nat, k < \result ==> uppers[k] !== "PATH")
```

**Tests**

<details>
<summary>Scenario: the first PATH of two</summary>

```gherkin
@test @proved @spotFirstPath
Scenario: the first PATH of two
  Given the names "HOME", "PATH" and "PATH"
  When  the PATH rule looks for PATH
  Then  the index is 1
```

</details>

<details>
<summary>Scenario: no PATH</summary>

```gherkin
@test @proved @spotNoPath
Scenario: no PATH
  Given the names "HOME" and "LANG"
  When  the PATH rule looks for PATH
  Then  the index is 2, the number of names
```

</details>

<details>
<summary>Scenario: the last PATH taken</summary>

```gherkin
@test @refuted @refuteFirstPath
Scenario: the last PATH taken
  Given the names "HOME", "PATH" and "PATH"
  When  the PATH rule looks for PATH
  Then  Lean can't prove that the index is 2
```

</details>

<details>
<summary>Scenario: a missing PATH found first</summary>

```gherkin
@test @refuted @refuteNoPath
Scenario: a missing PATH found first
  Given the names "HOME" and "LANG"
  When  the PATH rule looks for PATH
  Then  Lean can't prove that the index is 0
```

</details>

</details>

<details>
<summary>A Lean process's environment names the pinned toolchain, its home, lean and folder, puts its bin first on PATH, and leaves Lake no Lean or elan to pick on its own</summary>

```mermaid
flowchart LR
  S["pinned toolchain: bin, home, lean, folder"] --> R["settings rule"]
  R --> P["PATH = bin, then the PATH kept"]
  R --> E["ELAN_HOME, ELAN_TOOLCHAIN = the pin"]
  R --> L["LAKE_OVERRIDE_LEAN = false, LEAN, LEAN_SYSROOT"]
  R --> X["ELAN = empty"]
```

**Caption:** A Lean process gets the pinned toolchain's own seven variables, its bin first on PATH, so Lake uses the Lean beside it and starts no elan.

**Formal spec**

[`toolchain-rules.ts:77-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lean-kit/toolchain-rules.ts#L77-L89)

```typescript
export function pinnedSettings(pathName: string, path: string, bin: string, home: string, toolchain: string, lean: string, folder: string, windows: boolean): Setting[] {
  // A Lean process's environment names the pinned toolchain, its home, lean and folder, puts its bin first on PATH, and leaves Lake no Lean or elan to pick on its own
  //@ ensures \result.length === 7
  //@ ensures \result[0].name === pathName
  //@ ensures path === "" ==> \result[0].value === bin
  //@ ensures path !== "" && windows ==> \result[0].value === bin + ";" + path
  //@ ensures path !== "" && !windows ==> \result[0].value === bin + ":" + path
  //@ ensures \result[1].name === "ELAN_HOME" && \result[1].value === home
  //@ ensures \result[2].name === "ELAN_TOOLCHAIN" && \result[2].value === toolchain
  //@ ensures \result[3].name === "LAKE_OVERRIDE_LEAN" && \result[3].value === "false"
  //@ ensures \result[4].name === "LEAN" && \result[4].value === lean
  //@ ensures \result[5].name === "LEAN_SYSROOT" && \result[5].value === folder
  //@ ensures \result[6].name === "ELAN" && \result[6].value === ""
```

**Tests**

<details>
<summary>Scenario: PATH first on Windows</summary>

```gherkin
@test @proved @spotPathFirstOnWindows
Scenario: PATH first on Windows
  Given the PATH "C:\Windows" spelled "Path", bin "C:\lean\bin", on Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  PATH is "C:\lean\bin;C:\Windows"
```

</details>

<details>
<summary>Scenario: PATH first on Linux and macOS</summary>

```gherkin
@test @proved @spotPathFirstOnPosix
Scenario: PATH first on Linux and macOS
  Given the PATH "/usr/bin:/bin", bin "/lean/bin", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  PATH is "/lean/bin:/usr/bin:/bin"
```

</details>

<details>
<summary>Scenario: PATH alone when empty</summary>

```gherkin
@test @proved @spotPathAloneWhenEmpty
Scenario: PATH alone when empty
  Given an empty PATH, bin "/lean/bin"
  When  the settings rule gives the pinned toolchain's variables
  Then  PATH is "/lean/bin"
```

</details>

<details>
<summary>Scenario: PATH keeps its spelling</summary>

```gherkin
@test @proved @spotPathKeepsSpelling
Scenario: PATH keeps its spelling
  Given the PATH spelled "Path"
  When  the settings rule gives the pinned toolchain's variables
  Then  the first variable is named "Path"
```

</details>

<details>
<summary>Scenario: ELAN_HOME</summary>

```gherkin
@test @proved @spotElanHome
Scenario: ELAN_HOME
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  ELAN_HOME is "/elan"
```

</details>

<details>
<summary>Scenario: ELAN_TOOLCHAIN</summary>

```gherkin
@test @proved @spotNamesPinnedToolchain
Scenario: ELAN_TOOLCHAIN
  Given the toolchain "leanprover/lean4:v4.34.0"
  When  the settings rule gives the pinned toolchain's variables
  Then  ELAN_TOOLCHAIN is "leanprover/lean4:v4.34.0"
```

</details>

<details>
<summary>Scenario: LAKE_OVERRIDE_LEAN</summary>

```gherkin
@test @proved @spotOverrideLeanOff
Scenario: LAKE_OVERRIDE_LEAN
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  LAKE_OVERRIDE_LEAN is "false"
```

</details>

<details>
<summary>Scenario: LEAN</summary>

```gherkin
@test @proved @spotLeanProgram
Scenario: LEAN
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  LEAN is "/lean/bin/lean"
```

</details>

<details>
<summary>Scenario: LEAN_SYSROOT</summary>

```gherkin
@test @proved @spotLeanSysroot
Scenario: LEAN_SYSROOT
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  LEAN_SYSROOT is "/lean"
```

</details>

<details>
<summary>Scenario: ELAN</summary>

```gherkin
@test @proved @spotElanEmpty
Scenario: ELAN
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  ELAN is empty
```

</details>

<details>
<summary>Scenario: the toolchain's bin after PATH</summary>

```gherkin
@test @refuted @refutePathFirstOnWindows
Scenario: the toolchain's bin after PATH
  Given the PATH "C:\Windows", bin "C:\lean\bin", on Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that PATH is "C:\Windows;C:\lean\bin"
```

</details>

<details>
<summary>Scenario: the toolchain's bin after a POSIX PATH</summary>

```gherkin
@test @refuted @refutePathFirstOnPosix
Scenario: the toolchain's bin after a POSIX PATH
  Given the PATH "/usr/bin:/bin", bin "/lean/bin", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that PATH is "/usr/bin:/bin:/lean/bin"
```

</details>

<details>
<summary>Scenario: an empty PATH joined</summary>

```gherkin
@test @refuted @refutePathAloneWhenEmpty
Scenario: an empty PATH joined
  Given an empty PATH, bin "/lean/bin"
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that PATH is "/lean/bin:"
```

</details>

<details>
<summary>Scenario: PATH's spelling changed</summary>

```gherkin
@test @refuted @refutePathKeepsSpelling
Scenario: PATH's spelling changed
  Given the PATH spelled "Path"
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that it is named "PATH"
```

</details>

<details>
<summary>Scenario: ELAN_HOME dropped</summary>

```gherkin
@test @refuted @refuteElanHome
Scenario: ELAN_HOME dropped
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that ELAN_HOME is empty
```

</details>

<details>
<summary>Scenario: the default toolchain named</summary>

```gherkin
@test @refuted @refuteNamesPinnedToolchain
Scenario: the default toolchain named
  Given the toolchain "leanprover/lean4:v4.34.0"
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that ELAN_TOOLCHAIN is "stable"
```

</details>

<details>
<summary>Scenario: Lake picking its own Lean</summary>

```gherkin
@test @refuted @refuteOverrideLeanOff
Scenario: Lake picking its own Lean
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that LAKE_OVERRIDE_LEAN is "true"
```

</details>

<details>
<summary>Scenario: lean from PATH</summary>

```gherkin
@test @refuted @refuteLeanProgram
Scenario: lean from PATH
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that LEAN is "lean"
```

</details>

<details>
<summary>Scenario: the bin folder as the sysroot</summary>

```gherkin
@test @refuted @refuteLeanSysroot
Scenario: the bin folder as the sysroot
  Given the PATH "/usr/bin", bin "/lean/bin", home "/elan", lean "/lean/bin/lean", folder "/lean", off Windows
  When  the settings rule gives the pinned toolchain's variables
  Then  Lean can't prove that LEAN_SYSROOT is "/lean/bin"
```

</details>

<details>
<summary>Scenario: pdd-kit's own Lean runs get the same answer: ELAN_HOME and ELAN_TOOLCHAIN naming the home checked and the pinned toolchain, or why not</summary>

```gherkin
@integration @passed
Scenario: pdd-kit's own Lean runs get the same answer: ELAN_HOME and ELAN_TOOLCHAIN naming the home checked and the pinned toolchain, or why not
  Given an elan home with the pinned toolchain, and an environment with ELAN_TOOLCHAIN other, three spellings of LAKE_OVERRIDE_LEAN and LEAN_CC
  When  pinnedLeanEnvironment reads it
  Then  lake and lean are the toolchain's own, PATH starts with its bin, ELAN_HOME and ELAN_TOOLCHAIN name the home and the pin
  And   no spelling of an inherited Lake override is left, only the pinned toolchain's own
```

</details>

<details>
<summary>Scenario: a build hands the pinned lake no spelling of an inherited Lake override, ELAN_HOME or ELAN_TOOLCHAIN, only the pinned toolchain's own</summary>

```gherkin
@integration @passed
Scenario: a build hands the pinned lake no spelling of an inherited Lake override, ELAN_HOME or ELAN_TOOLCHAIN, only the pinned toolchain's own
  Given an environment with every spelling of the Lake overrides
  When  pinnedLeanLines run a build
  Then  the pinned lake sees only the pinned toolchain's own
```

</details>

</details>

<details>
<summary>Each line but a blank one or a later error is the header, a command, the count, the error or unread; the header precedes the commands, they the count, each first of its kind.</summary>

```mermaid
flowchart LR
    o["lean --run commandsProgram: stdout"] --> s["split at each newline"]
    s --> k["lineOf: JSON.parse and shape check, one kind a line"]
    k --> p{"placeLines(kinds)"}
    p -- "first header, no command before" --> h["header"]
    p -- "command before the count" --> c["commands, in order"]
    p -- "first count" --> n["count"]
    p -- "first error" --> e["error"]
    p -- "blank, or a later error" --> x["left out"]
    p -- "every other line" --> u["unread: the trust account refuses"]
```

**Caption:** Every line that isn't blank or a later error lands in exactly one place, so a line the reading doesn't expect can only be unread, and the trust account refuses rather than guess where a command starts or ends.

**Formal spec**

[`lean-commands-rules.ts:21-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/lean-commands-rules.ts#L21-L44)

```typescript
/**
 * Where the lines of kinds `kinds` go. The first header is the file's header, unless a command came before it; each
 * command before the count is one of the file's commands; the first count is the count; and the first error is Lean's
 * error. Each later error is an error too, and is left out: Lean's first one stops the reading. Every other line that
 * isn't blank is unread: a line that isn't JSON or is no line the reading prints, a header after the header or after a
 * command, and a command or a count after the count.
 */
export function placeLines(kinds: number[]): LinePlaces {
  // Each line but a blank one or a later error is the header, a command, the count, the error or unread; the header precedes the commands, they the count, each first of its kind.
  //@ ensures \result.header === -1 || (0 <= \result.header && \result.header < kinds.length && kinds[\result.header] === 2)
  //@ ensures \result.count === -1 || (0 <= \result.count && \result.count < kinds.length && kinds[\result.count] === 4)
  //@ ensures \result.error === -1 || (0 <= \result.error && \result.error < kinds.length && kinds[\result.error] === 5)
  //@ ensures forall(k: nat, k < \result.records.length ==> 0 <= \result.records[k] && \result.records[k] < kinds.length && kinds[\result.records[k]] === 3)
  //@ ensures forall(k: nat, k < \result.unread.length ==> 0 <= \result.unread[k] && \result.unread[k] < kinds.length && kinds[\result.unread[k]] !== 0 && kinds[\result.unread[k]] !== 5)
  //@ ensures forall(k: nat, k + 1 < \result.records.length ==> \result.records[k] < \result.records[k + 1])
  //@ ensures forall(k: nat, k + 1 < \result.unread.length ==> \result.unread[k] < \result.unread[k + 1])
  //@ ensures forall(k: nat, k < \result.records.length ==> \result.header < \result.records[k] && (\result.count === -1 || \result.records[k] < \result.count))
  //@ ensures forall(k: nat, k < \result.unread.length ==> \result.unread[k] !== \result.header && \result.unread[k] !== \result.count)
  //@ ensures forall(k: nat, k < \result.unread.length && kinds[\result.unread[k]] === 3 ==> 0 <= \result.count && \result.count < \result.unread[k])
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] !== 0 && kinds[p] !== 5 ==> p === \result.header || p === \result.count || exists(k: nat, k < \result.records.length && \result.records[k] === p) || exists(k: nat, k < \result.unread.length && \result.unread[k] === p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 3 && (\result.count === -1 || p < \result.count) ==> exists(k: nat, k < \result.records.length && \result.records[k] === p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 2 ==> (0 <= \result.header && \result.header <= p) || exists(k: nat, k < \result.records.length && \result.records[k] < p))
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 4 ==> 0 <= \result.count && \result.count <= p)
  //@ ensures forall(p: nat, p < kinds.length && kinds[p] === 5 ==> 0 <= \result.error && \result.error <= p)
```

**Tests**

<details>
<summary>Scenario: a header, two commands and their count are the header, the commands and the count</summary>

```gherkin
@test @proved @spotWholeReading
Scenario: a header, two commands and their count are the header, the commands and the count
  Given lines of kinds [2, 3, 3, 4]
  When  placeLines places them
  Then  the header is line 0, the commands are lines 1 and 2, and the count is line 3
  And   there is no error and nothing is unread
```

</details>

<details>
<summary>Scenario: a blank line is in no place, and unread neither</summary>

```gherkin
@test @proved @spotBlankLeftOut
Scenario: a blank line is in no place, and unread neither
  Given lines of kinds [0, 2, 0]
  When  placeLines places them
  Then  the header is line 1, there are no commands and no count
  And   nothing is unread
```

</details>

<details>
<summary>Scenario: a header after a command is unread, and the command stays a command</summary>

```gherkin
@test @proved @spotHeaderAfterCommandUnread
Scenario: a header after a command is unread, and the command stays a command
  Given lines of kinds [3, 2]
  When  placeLines places them
  Then  there is no header, the one command is line 0
  And   the one unread line is line 1
```

</details>

<details>
<summary>Scenario: refuted: a header after a command read, so nothing is unread</summary>

```gherkin
@test @refuted @refuteHeaderAfterCommandRead
Scenario: refuted: a header after a command read, so nothing is unread
  Given lines of kinds [3, 2]
  When  placeLines places them
  Then  the unread lines aren't none
```

</details>

<details>
<summary>Scenario: a command after the count is unread</summary>

```gherkin
@test @proved @spotCommandAfterCountUnread
Scenario: a command after the count is unread
  Given lines of kinds [3, 4, 3]
  When  placeLines places them
  Then  there is one command, the count is line 1
  And   the one unread line is line 2
```

</details>

<details>
<summary>Scenario: refuted: a command after the count read as a command</summary>

```gherkin
@test @refuted @refuteCommandAfterCountRead
Scenario: refuted: a command after the count read as a command
  Given lines of kinds [3, 4, 3]
  When  placeLines places them
  Then  there aren't two commands
```

</details>

<details>
<summary>Scenario: Lean's first error is its error, a later one is left out, and neither is unread</summary>

```gherkin
@test @proved @spotFirstErrorKept
Scenario: Lean's first error is its error, a later one is left out, and neither is unread
  Given lines of kinds [5, 5]
  When  placeLines places them
  Then  the error is line 0
  And   nothing is unread
```

</details>

<details>
<summary>Scenario: refuted: the later error kept as Lean's error</summary>

```gherkin
@test @refuted @refuteLaterErrorKept
Scenario: refuted: the later error kept as Lean's error
  Given lines of kinds [5, 5]
  When  placeLines places them
  Then  the error isn't line 1
```

</details>

<details>
<summary>Scenario: a line that isn't JSON, and JSON that is no line the reading prints, are unread</summary>

```gherkin
@test @proved @spotStrangeLinesUnread
Scenario: a line that isn't JSON, and JSON that is no line the reading prints, are unread
  Given lines of kinds [1, 6, 9]
  When  placeLines places them
  Then  the unread lines are lines 0, 1 and 2, in order
```

</details>

<details>
<summary>Scenario: refuted: a JSON line the reading doesn't print dropped</summary>

```gherkin
@test @refuted @refuteStrangeLineDropped
Scenario: refuted: a JSON line the reading doesn't print dropped
  Given lines of kinds [6]
  When  placeLines places them
  Then  the unread lines aren't none
```

</details>

<details>
<summary>Scenario: refuted: the second count read as the count</summary>

```gherkin
@test @refuted @refuteSecondCountRead
Scenario: refuted: the second count read as the count
  Given lines of kinds [4, 4]
  When  placeLines places them
  Then  the count isn't line 1
```

</details>

<details>
<summary>Scenario: an output of no lines, or of blank lines only, reads as nothing, with nothing unread</summary>

```gherkin
@integration @passed
Scenario: an output of no lines, or of blank lines only, reads as nothing, with nothing unread
  Given an output of no lines, and one of blank lines only
  When  the reader reads it
  Then  it reads no header, commands, count or error, and nothing unread
```

</details>

<details>
<summary>Scenario: a whole reading reads as its header, its commands in order, and their count, blank lines left out</summary>

```gherkin
@integration @passed
Scenario: a whole reading reads as its header, its commands in order, and their count, blank lines left out
  Given a header with one renamed import, a blank line, a command, a command chained with `in` and its arguments, and a count of 2
  When  the reader reads it
  Then  it reads that header, both commands in order with the second's parts and arguments, and the count 2, with nothing unread
```

</details>

<details>
<summary>Scenario: a header after a command, a second header, a command after the count and a second count are unread</summary>

```gherkin
@integration @passed
Scenario: a header after a command, a second header, a command after the count and a second count are unread
  Given a header after a command, a second header, and a command and a second count after the count
  When  the reader reads each
  Then  each of them is unread, and the command before the header is a command
```

</details>

<details>
<summary>Scenario: a header after the count, with no command before it, is the header</summary>

```gherkin
@integration @passed
Scenario: a header after the count, with no command before it, is the header
  Given a count, then a header, with no command before it
  When  the reader reads it
  Then  the header is the header
```

</details>

<details>
<summary>Scenario: Lean's first error is the error, with or without its line; a later one is left out, and neither is unread</summary>

```gherkin
@integration @passed
Scenario: Lean's first error is the error, with or without its line; a later one is left out, and neither is unread
  Given an error with no line, then an error on line 3
  When  the reader reads it
  Then  the first is the error, with no line, and nothing is unread
```

</details>

<details>
<summary>Scenario: a line that isn't JSON, JSON that is no line the reading prints, and a near miss of each line are unread, in order</summary>

```gherkin
@integration @passed
Scenario: a line that isn't JSON, JSON that is no line the reading prints, and a near miss of each line are unread, in order
  Given ten lines: not JSON, an array, a number, null, an object of another shape, and near misses of a header, a command and the count and an error
  When  the reader reads them
  Then  all ten are unread, in order
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
