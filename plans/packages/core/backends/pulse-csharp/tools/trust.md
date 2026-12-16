Status: draft

# `pdd-kit tool pulse-csharp trust` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Checks palcs and F* evidence against each required C# member, its trusted assumptions and the project's Release build.
- **Entrypoints:**
  - `pdd-kit tool pulse-csharp trust` → `trust`, `readRecords`, `unreadEntries`: Checks palcs and F* evidence against each required C# member, its trusted assumptions and the project's Release build.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/pulse-csharp/tools/trust.md) · [Proof strategy](../../../../../../research/packages/core/backends/pulse-csharp/tools/trust.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/pulse-csharp/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** The gate relies on the supplied translation artifacts, F* messages and project evaluation. A comment can explain permitted assumptions but cannot turn Pal.Assume into a proof.

**Boundary case:** Given src/Ledger.cs calls Pal.Assume on line 12 below a TRUSTED reason and out/cs/diagnostics.json reports PALCS0902 there as a warning, I run pdd-kit tool pulse-csharp trust --out out/cs --palcs /opt/palcs src/Ledger.cs. The required outcome: the account prints ASSUMPTION PALCS0902 for line 12 and exits 1.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool pulse-csharp trust` → [`trust`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/pulse-csharp/tools.ts#L142), [`readRecords`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L47-L53), `unreadEntries`

- **Description:** Checks palcs and F* evidence against each required C# member, its trusted assumptions and the project's Release build.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`palcs-ranges-rules.ts:47-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L47-L53)

```typescript
export function readRecords(entries: RangeEntry[]): PalcsConstruct[] {
  //@ type i nat
  // Every entry that places a construct is a record, in order, as its module, construct, file and the start of its range, and nothing else is
  //@ ensures \result.length === readBefore(entries, entries.length)
  //@ ensures forall(k: nat, k < entries.length && entryRead(entries[k]) ==> readBefore(entries, k) < \result.length)
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].module === entries[k].module && \result[j].construct === entries[k].construct && \result[j].file === entries[k].file))
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].line === entries[k].startLine && \result[j].character === entries[k].startCharacter))
```

[`palcs-ranges-rules.ts:71-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L71-L76)

```typescript
export function unreadEntries(entries: RangeEntry[]): number[] {
  //@ type i nat
  // Every entry that places no construct is unread, by its index, in order, and nothing else is, so with the records every entry is told
  //@ ensures \result.length + readBefore(entries, entries.length) === entries.length
  //@ ensures forall(k: nat, k < entries.length && !entryRead(entries[k]) ==> readBefore(entries, k) <= k && k < \result.length + readBefore(entries, k))
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && !entryRead(entries[k]) && j + readBefore(entries, k) === k && j < \result.length ==> \result[j] === k))
```

</details>

### Invariants

<details>
<summary>A PALCS0902 warning for Pal.Assume fails the gate even with a TRUSTED reason directly above the call.</summary>

```mermaid
flowchart LR
    before["src/Ledger.cs calls Pal.Assume on line 12 below a TRUSTED reason and out/cs/diagnostics.json reports PALCS0902 there as a warning"] --> call["I run pdd-kit tool pulse-csharp trust --out out/cs --palcs /opt/palcs src/Ledger.cs"] --> result["the account prints ASSUMPTION PALCS0902 for line 12 and exits 1"]
```

**Caption:** A PALCS0902 warning for Pal.Assume fails the gate even with a TRUSTED reason directly above the call.

**Tests**

<details>
<summary>Scenario: the account prints ASSUMPTION PALCS0902 for line 12 and exits 1</summary>

```gherkin
@integration @planned
Scenario: the account prints ASSUMPTION PALCS0902 for line 12 and exits 1
  Given src/Ledger.cs calls Pal.Assume on line 12 below a TRUSTED reason and out/cs/diagnostics.json reports PALCS0902 there as a warning
  When I run pdd-kit tool pulse-csharp trust --out out/cs --palcs /opt/palcs src/Ledger.cs
  Then the account prints ASSUMPTION PALCS0902 for line 12 and exits 1
```

</details>

</details>

<details>
<summary>Every entry that places a construct is a record, in order, as its module, construct, file and the start of its range, and nothing else is</summary>

```mermaid
flowchart LR
  P["entry 0, Pay: in palcs's shape, 5:4 to 9:1"] --> R["record 0: Pay, line 5, character 4"]
  U["entry 1: not in palcs's shape"] --> N1["no record"]
  F["entry 2, Fee: in palcs's shape, 5:4 to -1:4"] --> N2["no record"]
```

**Caption:** Only an entry in palcs's shape whose start and end are both 0 or more is a record, in order, at its range's start.

**Formal spec**

[`palcs-ranges-rules.ts:47-53`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L47-L53)

```typescript
export function readRecords(entries: RangeEntry[]): PalcsConstruct[] {
  //@ type i nat
  // Every entry that places a construct is a record, in order, as its module, construct, file and the start of its range, and nothing else is
  //@ ensures \result.length === readBefore(entries, entries.length)
  //@ ensures forall(k: nat, k < entries.length && entryRead(entries[k]) ==> readBefore(entries, k) < \result.length)
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].module === entries[k].module && \result[j].construct === entries[k].construct && \result[j].file === entries[k].file))
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && entryRead(entries[k]) && j === readBefore(entries, k) && j < \result.length ==> \result[j].line === entries[k].startLine && \result[j].character === entries[k].startCharacter))
```

[`palcs-ranges-rules.ts:35-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L35-L41)

```typescript
export function readBefore(entries: RangeEntry[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n < 1 || n > entries.length) return 0;
  return readBefore(entries, n - 1) + (entryRead(entries[n - 1]!) ? 1 : 0);
}
```

[`palcs-ranges-rules.ts:27-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L27-L31)

```typescript
export function entryRead(entry: RangeEntry): boolean {
  // Note: the call is the function itself, which readRecords and unreadEntries rely on.
  //@ ensures \result === entryRead(entry)
  return entry.shaped && positionRead(entry.startLine, entry.startCharacter) && positionRead(entry.endLine, entry.endCharacter);
}
```

[`palcs-ranges-rules.ts:21-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L21-L23)

```typescript
export function positionRead(line: number, character: number): boolean {
  return line >= 0 && character >= 0;
}
```

**Tests**

<details>
<summary>Scenario: an entry in palcs's shape at positions palcs writes is a record, at its range's start.</summary>

```gherkin
@test @proved @spotRecordStart
Scenario: an entry in palcs's shape at positions palcs writes is a record, at its range's start.
  Given the sample entries, each starting at line 5, character 4: Pay.cs's construct Pay in module M, ending at 9:1, in palcs's shape; an entry not in palcs's shape, ending where it starts; and Fee.cs's construct Fee, ending at line -1, in palcs's shape
  When  readRecords reads them
  Then  there is one record, at line 5
```

</details>

<details>
<summary>Scenario: a record starts at its range's start character.</summary>

```gherkin
@test @proved @spotRecordCharacter
Scenario: a record starts at its range's start character.
  Given the sample entries, each starting at line 5, character 4: Pay.cs's construct Pay in module M, ending at 9:1, in palcs's shape; an entry not in palcs's shape, ending where it starts; and Fee.cs's construct Fee, ending at line -1, in palcs's shape
  When  readRecords reads them
  Then  the one record's character is 4
```

</details>

<details>
<summary>Scenario: a record names the construct its entry names.</summary>

```gherkin
@test @proved @spotRecordConstruct
Scenario: a record names the construct its entry names.
  Given the sample entries, each starting at line 5, character 4: Pay.cs's construct Pay in module M, ending at 9:1, in palcs's shape; an entry not in palcs's shape, ending where it starts; and Fee.cs's construct Fee, ending at line -1, in palcs's shape
  When  readRecords reads them
  Then  the one record's construct is Pay
```

</details>

<details>
<summary>Scenario: a position at line 0 and character 0 is one palcs writes.</summary>

```gherkin
@test @proved @spotOriginRead
Scenario: a position at line 0 and character 0 is one palcs writes.
  Given line 0 and character 0
  When  positionRead reads them
  Then  it is true
```

</details>

<details>
<summary>Scenario: refuted: the sample's record at its range's end line, 9</summary>

```gherkin
@test @refuted @refuteRecordAtRangeEnd
Scenario: refuted: the sample's record at its range's end line, 9
  Given the claim that the sample's record is at its range's end, line 9
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the sample's record at its range's end character, 1</summary>

```gherkin
@test @refuted @refuteRecordAtEndCharacter
Scenario: refuted: the sample's record at its range's end character, 1
  Given the claim that the sample's record is at its range's end character, 1
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: line 0, character 0 not a position palcs writes</summary>

```gherkin
@test @refuted @refuteOriginUnread
Scenario: refuted: line 0, character 0 not a position palcs writes
  Given the claim that line 0, character 0 isn't a position palcs writes
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: the reader reads every entry as it did before its decisions were proved, on 120,000 generated lists</summary>

```gherkin
@integration @passed
Scenario: the reader reads every entry as it did before its decisions were proved, on 120,000 generated lists
  Given 120,000 generated lists of entries, at the value domain's edges (0, -1, -0, the largest safe integer, 2^53, 1.5, text) and of every other shape
  When  readSourceRanges and the reader as it was read each
  Then  their records and unread lines are the same
```

</details>

<details>
<summary>Scenario: a position at line 0 and character 0, or at the largest safe integer, is read; one at -1, a fraction or an unsafe integer is not</summary>

```gherkin
@integration @passed
Scenario: a position at line 0 and character 0, or at the largest safe integer, is read; one at -1, a fraction or an unsafe integer is not
  Given one entry at each of those positions
  When  readSourceRanges reads it
  Then  it is a record, or unread, as listed
```

</details>

<details>
<summary>Scenario: pulse-csharp: palcs's own source_range_info.json reads whole, each construct by its module, name and 0-based C# start</summary>

```gherkin
@integration @passed
Scenario: pulse-csharp: palcs's own source_range_info.json reads whole, each construct by its module, name and 0-based C# start
  Given palcs's own source_range_info.json from the pulse-csharp fixtures
  When  readSourceRanges reads it
  Then  nothing is unread, there are 5 records, and func_Counter_Increment is at line 64, character 16 of /project/Counter.cs
```

</details>

</details>

<details>
<summary>Every entry that places no construct is unread, by its index, in order, and nothing else is, so with the records every entry is told</summary>

```mermaid
flowchart LR
  P["entry 0, Pay: a record"] --> R["records"]
  U["entry 1: not in palcs's shape"] --> U0["unread 0: entry 1"]
  F["entry 2, Fee: ends at line -1"] --> U1["unread 1: entry 2"]
  R --> All["every entry told, once"]
  U0 --> All
  U1 --> All
```

**Caption:** Each entry that isn't a record is unread by its index, in order, so the records and the unread entries tell every entry once.

**Formal spec**

[`palcs-ranges-rules.ts:71-76`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L71-L76)

```typescript
export function unreadEntries(entries: RangeEntry[]): number[] {
  //@ type i nat
  // Every entry that places no construct is unread, by its index, in order, and nothing else is, so with the records every entry is told
  //@ ensures \result.length + readBefore(entries, entries.length) === entries.length
  //@ ensures forall(k: nat, k < entries.length && !entryRead(entries[k]) ==> readBefore(entries, k) <= k && k < \result.length + readBefore(entries, k))
  //@ ensures forall(k: nat, forall(j: nat, k < entries.length && !entryRead(entries[k]) && j + readBefore(entries, k) === k && j < \result.length ==> \result[j] === k))
```

[`palcs-ranges-rules.ts:35-41`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L35-L41)

```typescript
export function readBefore(entries: RangeEntry[], n: number): number {
  //@ type n nat
  //@ type \result nat
  //@ decreases n
  if (n < 1 || n > entries.length) return 0;
  return readBefore(entries, n - 1) + (entryRead(entries[n - 1]!) ? 1 : 0);
}
```

[`palcs-ranges-rules.ts:27-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L27-L31)

```typescript
export function entryRead(entry: RangeEntry): boolean {
  // Note: the call is the function itself, which readRecords and unreadEntries rely on.
  //@ ensures \result === entryRead(entry)
  return entry.shaped && positionRead(entry.startLine, entry.startCharacter) && positionRead(entry.endLine, entry.endCharacter);
}
```

[`palcs-ranges-rules.ts:21-23`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/readers/palcs-ranges-rules.ts#L21-L23)

```typescript
export function positionRead(line: number, character: number): boolean {
  return line >= 0 && character >= 0;
}
```

**Tests**

<details>
<summary>Scenario: an entry not in palcs's shape is unread, by its index.</summary>

```gherkin
@test @proved @spotUnshapedUnread
Scenario: an entry not in palcs's shape is unread, by its index.
  Given the sample entries, each starting at line 5, character 4: Pay.cs's construct Pay in module M, ending at 9:1, in palcs's shape; an entry not in palcs's shape, ending where it starts; and Fee.cs's construct Fee, ending at line -1, in palcs's shape
  When  unreadEntries reads them
  Then  two are unread, the first being entry 1
```

</details>

<details>
<summary>Scenario: an entry whose range ends before line 0 is unread, though it is in palcs's shape.</summary>

```gherkin
@test @proved @spotNegativeEndUnread
Scenario: an entry whose range ends before line 0 is unread, though it is in palcs's shape.
  Given the sample entries, each starting at line 5, character 4: Pay.cs's construct Pay in module M, ending at 9:1, in palcs's shape; an entry not in palcs's shape, ending where it starts; and Fee.cs's construct Fee, ending at line -1, in palcs's shape
  When  unreadEntries reads them
  Then  two are unread, the second being entry 2
```

</details>

<details>
<summary>Scenario: a position at character -1 is not.</summary>

```gherkin
@test @proved @spotNegativeCharacter
Scenario: a position at character -1 is not.
  Given line 0 and character -1
  When  positionRead reads them
  Then  it is false
```

</details>

<details>
<summary>Scenario: no entries are neither records nor unread.</summary>

```gherkin
@test @proved @spotEmpty
Scenario: no entries are neither records nor unread.
  Given no entries
  When  readRecords and unreadEntries read them
  Then  there are 0 records and 0 unread entries
```

</details>

<details>
<summary>Scenario: refuted: the sample's entry not in palcs's shape not unread</summary>

```gherkin
@test @refuted @refuteUnshapedRecorded
Scenario: refuted: the sample's entry not in palcs's shape not unread
  Given the claim that spotUnshapedUnread gives 3, the sample's length, as it would were the entry not in palcs's shape read and one entry unread
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: the sample's entry ending at line -1 not unread</summary>

```gherkin
@test @refuted @refuteNegativeEndRecorded
Scenario: refuted: the sample's entry ending at line -1 not unread
  Given the claim that spotNegativeEndUnread gives 3, the sample's length, as it would were the entry ending at line -1 read and one entry unread
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: line 0, character -1 a position palcs writes</summary>

```gherkin
@test @refuted @refuteNegativeCharacterRead
Scenario: refuted: line 0, character -1 a position palcs writes
  Given the claim that line 0, character -1 is a position palcs writes
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: refuted: no entries giving a record or an unread entry</summary>

```gherkin
@test @refuted @refuteEmptyNotEmpty
Scenario: refuted: no entries giving a record or an unread entry
  Given the claim that no entries give 1 record or unread entry
  When  Lean checks it with its //@ skip off
  Then  it doesn't prove
```

</details>

<details>
<summary>Scenario: pulse-csharp: an entry out of palcs's shape, or text that isn't its list, is unread, never a construct</summary>

```gherkin
@integration @passed
Scenario: pulse-csharp: an entry out of palcs's shape, or text that isn't its list, is unread, never a construct
  Given an entry in palcs's shape, then the same with an extra key, with a line of 1.5, with a construct that is a number, and a bare string
  When  readSourceRanges reads them
  Then  the first is the one record, the other four are unread, the first of them entry 1
  And   text that is an object, or isn't JSON, is one unread line
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
