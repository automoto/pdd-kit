Status: draft

# `pdd-kit tool verus report` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Runs Cargo and Verus after cleaning workspace packages and summarizes the results by package and function.
- **Entrypoints:**
  - `pdd-kit tool verus report` → `report`, `jsonObjectTexts`, `functionResults`, `Verus`, `verified`, `describeReports`: Runs Cargo and Verus after cleaning workspace packages and summarizes the results by package and function.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/verus/tools/report.md) · [Proof strategy](../../../../../../research/packages/core/backends/verus/tools/report.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/verus/tools.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** The report relies on Cargo and Verus output. A successful CLI exit indicates a report was produced, not that every function was verified.

**Boundary case:** Given one Verus result for crate ledger lists ledger::debit twice, first with success false and later with success true, I run pdd-kit tool verus report --crate ledger. The required outcome: that result contains one FAILED line for ledger::debit and no verified line for it.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool verus report` → [`report`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/core/src/backends/verus/tools.ts#L123), [`jsonObjectTexts`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L35-L37), `functionResults`, `Verus`, `verified`, `describeReports`

- **Description:** Runs Cargo and Verus after cleaning workspace packages and summarizes the results by package and function.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`verus-result-rules.ts:35-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L35-L37)

```typescript
export function jsonObjectTexts(text: string): string[] {
  // The Verus output reader takes each top-level brace-delimited text in the output, from an opening brace to the brace that closes it, counting no brace inside a string
  //@ ensures \result === objectTextsFrom(text, 0, 0, false, 0, [])
```

[`verus-result-rules.ts:76-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L76-L82)

```typescript
export function functionResults(entries: FunctionEntry[]): FunctionResult[] {
  // The Verus report reader lists each function Verus names once, and no function Verus doesn't name
  //@ ensures forall(k: nat, k < entries.length ==> exists(m: nat, m < \result.length && \result[m].name === entries[k].name))
  //@ ensures forall(k: nat, k < \result.length ==> exists(j: nat, j < entries.length && entries[j].name === \result[k].name))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].name !== \result[b].name))
  // The Verus report reader marks a function verified only when every result Verus lists for it is a success
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].verified <==> forall(j: nat, j < entries.length && entries[j].name === \result[k].name ==> entries[j].success)))
```

[`verus-result-rules.ts:158-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L158-L162)

```typescript
export function describeReports(reports: ReportSummary[]): string[] {
  // The Verus report reader prints only the line that says Verus printed no verification results exactly when it is given no report
  //@ ensures reports.length === 0 <==> (\result.length === 1 && \result[0] === "Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below.")
  // The Verus report reader prints each report's header and then one line for each function, verified or FAILED as its verdict says
  //@ ensures reports.length > 0 ==> \result === reportLinesFrom(reports, 0, [])
```

</details>

### Invariants

<details>
<summary>Within one verification report, a function listed more than once appears once as FAILED if any of its checks failed.</summary>

```mermaid
flowchart LR
    before["one Verus result for crate ledger lists ledger::debit twice, first with success false and later with success true"] --> call["I run pdd-kit tool verus report --crate ledger"] --> result["that result contains one FAILED line for ledger::debit and no verified line for it"]
```

**Caption:** Within one verification report, a function listed more than once appears once as FAILED if any of its checks failed.

**Tests**

<details>
<summary>Scenario: that result contains one FAILED line for ledger::debit and no verified line for it</summary>

```gherkin
@integration @planned
Scenario: that result contains one FAILED line for ledger::debit and no verified line for it
  Given one Verus result for crate ledger lists ledger::debit twice, first with success false and later with success true
  When I run pdd-kit tool verus report --crate ledger
  Then that result contains one FAILED line for ledger::debit and no verified line for it
```

</details>

</details>

<details>
<summary>The Verus output reader takes each top-level brace-delimited text in the output, from an opening brace to the brace that closes it, counting no brace inside a string</summary>

```mermaid
flowchart LR
    out["output a{#quot;x#quot;:1}b{#quot;y#quot;:{}}"] --> r["output reader"]
    r --> o1["{#quot;x#quot;:1}"]
    r --> o2["{#quot;y#quot;:{}}"]
    s["output {#quot;x#quot;:#quot;}#quot;}"] --> r2["output reader"] --> o3["one text: the brace in the string closes nothing"]
```

**Caption:** The reader takes each top-level brace-delimited text whole, leaves out the text between, and ignores a brace inside a string; JSON.parse comes later. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:35-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L35-L37)

```typescript
export function jsonObjectTexts(text: string): string[] {
  // The Verus output reader takes each top-level brace-delimited text in the output, from an opening brace to the brace that closes it, counting no brace inside a string
  //@ ensures \result === objectTextsFrom(text, 0, 0, false, 0, [])
```

[`verus-result-rules.ts:9-28`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L9-L28)

```typescript
//@ pure
export function objectTextsFrom(text: string, i: number, depth: number, inString: boolean, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type depth nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return found;
  const c = text.slice(i, i + 1);
  if (inString) {
    if (c === "\\") return objectTextsFrom(text, i + 2, depth, true, start, found);
    if (c === "\"") return objectTextsFrom(text, i + 1, depth, false, start, found);
    return objectTextsFrom(text, i + 1, depth, true, start, found);
  }
  if (c === "\"" && depth > 0) return objectTextsFrom(text, i + 1, depth, true, start, found);
  if (c === "{" && depth === 0) return objectTextsFrom(text, i + 1, 1, false, i, found);
  if (c === "{") return objectTextsFrom(text, i + 1, depth + 1, false, start, found);
  if (c === "}" && depth === 1) return objectTextsFrom(text, i + 1, 0, false, start, [...found, text.slice(start, i + 1)]);
  if (c === "}" && depth > 1) return objectTextsFrom(text, i + 1, depth - 1, false, start, found);
  return objectTextsFrom(text, i + 1, depth, false, start, found);
}
```

**Tests**

<details>
<summary>Scenario: each top-level object is taken from the output, text between them left out, an inner object kept inside its own</summary>

```gherkin
@test @proved @spotTwoObjects
Scenario: each top-level object is taken from the output, text between them left out, an inner object kept inside its own
  Given the output a{"x":1}b{"y":{}}
  When  the output reader takes its objects
  Then  it takes {"x":1} and {"y":{}}, in that order, and nothing else
```

</details>

<details>
<summary>Scenario: a closing brace inside a string doesn't close the object</summary>

```gherkin
@test @proved @spotBraceInString
Scenario: a closing brace inside a string doesn't close the object
  Given the output {"x":"}"}
  When  the output reader takes its objects
  Then  it takes the whole of {"x":"}"} as one object
```

</details>

<details>
<summary>Scenario: an escaped quote inside a string doesn't end the string</summary>

```gherkin
@test @proved @spotEscapedQuote
Scenario: an escaped quote inside a string doesn't end the string
  Given the output {"x":"\"}"}
  When  the output reader takes its objects
  Then  it takes the whole of {"x":"\"}"} as one object
```

</details>

<details>
<summary>Scenario: an object the output never closes isn't taken</summary>

```gherkin
@test @proved @spotUnclosed
Scenario: an object the output never closes isn't taken
  Given the output {"x":1
  When  the output reader takes its objects
  Then  it takes none
```

</details>

<details>
<summary>Scenario: a closing brace outside every object is passed over</summary>

```gherkin
@test @proved @spotStrayClose
Scenario: a closing brace outside every object is passed over
  Given the output }{}
  When  the output reader takes its objects
  Then  it takes {} only
```

</details>

<details>
<summary>Scenario: a brace inside a string closes the object (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteBraceInString
Scenario: a brace inside a string closes the object (a wrong answer that must not prove)
  Given the output {"x":"}"}
  When  the output reader takes its objects
  Then  the claim that it would end the object at the brace inside the string, taking {"x":"} does not prove
```

</details>

<details>
<summary>Scenario: an escaped quote ends the string (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteEscapedQuote
Scenario: an escaped quote ends the string (a wrong answer that must not prove)
  Given the output {"x":"\"}"}
  When  the output reader takes its objects
  Then  the claim that it would take no object, the escaped quote ending the string does not prove
```

</details>

<details>
<summary>Scenario: an unclosed object is taken (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteUnclosed
Scenario: an unclosed object is taken (a wrong answer that must not prove)
  Given the output {"x":1
  When  the output reader takes its objects
  Then  the claim that it would take one object does not prove
```

</details>

<details>
<summary>Scenario: each reader keeps its contract in Node on astral characters and lone surrogates: the loop answers as the reading it is proved equal to</summary>

```gherkin
@integration @passed
Scenario: each reader keeps its contract in Node on astral characters and lone surrogates: the loop answers as the reading it is proved equal to
  Given generated outputs, lines and files with astral characters, lone surrogates and surrogates out of order
  When  jsonObjectTexts, jsonLines, bracketDepth and innerAttributeLines read each in Node
  Then  each answers as the reading its contract names
```

</details>

<details>
<summary>Scenario: the output reader reads a long output with no stack to spare</summary>

```gherkin
@integration @passed
Scenario: the output reader reads a long output with no stack to spare
  Given an object a million characters long, and a million opening braces
  When  the output reader reads them
  Then  it takes the object, and nothing from the braces, without running out of stack
```

</details>

<details>
<summary>Scenario: the report tool reads Verus's output as the code it replaced did, through JSON.parse, the headers and the order by name</summary>

```gherkin
@integration @passed
Scenario: the report tool reads Verus's output as the code it replaced did, through JSON.parse, the headers and the order by name
  Given generated Verus outputs: reports, other objects and noise, with names that compare equal by locale
  When  jsonObjects and describeResults and the code they replaced read each
  Then  both take the same objects and print the same lines
```

</details>

<details>
<summary>Scenario: Verus's JSON results print as one line per package and one per function, and say so when Verus printed none</summary>

```gherkin
@integration @passed
Scenario: Verus's JSON results print as one line per package and one per function, and say so when Verus printed none
  Given two Verus JSON reports with noise between them
  When  jsonObjects and describeResults read the output
  Then  both reports are taken and each prints its header and its functions' lines
```

</details>

</details>

<details>
<summary>The Verus report reader lists each function Verus names once, and no function Verus doesn't name</summary>

```mermaid
flowchart LR
    e["results: f success, g success, f failure"] --> r["report reader"] --> v["verdicts: f once, g once, no other name"]
```

**Caption:** Three results that name two functions give exactly two verdicts, one for each name. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:76-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L76-L82)

```typescript
export function functionResults(entries: FunctionEntry[]): FunctionResult[] {
  // The Verus report reader lists each function Verus names once, and no function Verus doesn't name
  //@ ensures forall(k: nat, k < entries.length ==> exists(m: nat, m < \result.length && \result[m].name === entries[k].name))
  //@ ensures forall(k: nat, k < \result.length ==> exists(j: nat, j < entries.length && entries[j].name === \result[k].name))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].name !== \result[b].name))
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].verified <==> forall(j: nat, j < entries.length && entries[j].name === \result[k].name ==> entries[j].success)))
```

**Tests**

<details>
<summary>Scenario: a report that lists no function gives no verdict</summary>

```gherkin
@test @proved @spotNoFunctions
Scenario: a report that lists no function gives no verdict
  Given a report that lists no function
  When  the report reader gives each function's verdict
  Then  it gives none
```

</details>

<details>
<summary>Scenario: a report with no function gives a verdict (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteNoFunctions
Scenario: a report with no function gives a verdict (a wrong answer that must not prove)
  Given a report that lists no function
  When  the report reader gives each function's verdict
  Then  the claim that it would give one does not prove
```

</details>

<details>
<summary>Scenario: the function verdicts keep their contracts in Node on names with astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the function verdicts keep their contracts in Node on names with astral characters and lone surrogates
  Given generated function results whose names hold astral characters and lone surrogates
  When  functionResults reads them in Node
  Then  every listed name has one verdict and no other name has one
```

</details>

</details>

<details>
<summary>The Verus report reader marks a function verified only when every result Verus lists for it is a success</summary>

```mermaid
flowchart LR
    f["f: success, failure"] --> nf["f FAILED"]
    g["g: success, success"] --> ng["g verified"]
```

**Caption:** One failure among a function's results makes it FAILED; it is verified only when every result is a success. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:76-82`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L76-L82)

```typescript
export function functionResults(entries: FunctionEntry[]): FunctionResult[] {
  //@ ensures forall(k: nat, k < entries.length ==> exists(m: nat, m < \result.length && \result[m].name === entries[k].name))
  //@ ensures forall(k: nat, k < \result.length ==> exists(j: nat, j < entries.length && entries[j].name === \result[k].name))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a].name !== \result[b].name))
  // The Verus report reader marks a function verified only when every result Verus lists for it is a success
  //@ ensures forall(k: nat, k < \result.length ==> (\result[k].verified <==> forall(j: nat, j < entries.length && entries[j].name === \result[k].name ==> entries[j].success)))
```

**Tests**

<details>
<summary>Scenario: a function Verus lists once as a success and once as a failure gets one verdict, not verified</summary>

```gherkin
@test @proved @spotFailedOnceFails
Scenario: a function Verus lists once as a success and once as a failure gets one verdict, not verified
  Given the results f success and f failure
  When  the report reader gives each function's verdict
  Then  it gives one verdict, for f
  And   f is not verified
```

</details>

<details>
<summary>Scenario: a function every result lists as a success gets one verdict, verified</summary>

```gherkin
@test @proved @spotAllSucceeded
Scenario: a function every result lists as a success gets one verdict, verified
  Given the results g success and g success
  When  the report reader gives each function's verdict
  Then  it gives one verdict, for g
  And   g is verified
```

</details>

<details>
<summary>Scenario: a function that failed once is verified (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteFailedOnceFails
Scenario: a function that failed once is verified (a wrong answer that must not prove)
  Given the results f success and f failure
  When  the report reader gives each function's verdict
  Then  the claim that it would mark f verified does not prove
```

</details>

<details>
<summary>Scenario: the function verdicts keep their contracts in Node on names with astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the function verdicts keep their contracts in Node on names with astral characters and lone surrogates
  Given generated function results whose names hold astral characters and lone surrogates
  When  functionResults reads them in Node
  Then  a function is verified exactly when every result listed for it is a success
```

</details>

</details>

<details>
<summary>The Verus report reader prints only the line that says Verus printed no verification results exactly when it is given no report</summary>

```mermaid
flowchart TD
    q{"reports given?"} -- none --> n["only the line: Verus printed no verification results ..."]
    q -- some --> h["first line: result 1: and the first report's header"]
```

**Caption:** Given no report, the reader prints only the no-results line; given any, its first line is the first report's header instead. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:158-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L158-L162)

```typescript
export function describeReports(reports: ReportSummary[]): string[] {
  // The Verus report reader prints only the line that says Verus printed no verification results exactly when it is given no report
  //@ ensures reports.length === 0 <==> (\result.length === 1 && \result[0] === "Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below.")
  //@ ensures reports.length > 0 ==> \result === reportLinesFrom(reports, 0, [])
```

**Tests**

<details>
<summary>Scenario: an output with no verification results is reported as a run that checked nothing</summary>

```gherkin
@test @proved @spotNothingChecked
Scenario: an output with no verification results is reported as a run that checked nothing
  Given an output with no verification results
  When  the report reader describes it
  Then  it prints the one line "Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below."
```

</details>

<details>
<summary>Scenario: an output with no results prints no line (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteNothingChecked
Scenario: an output with no results prints no line (a wrong answer that must not prove)
  Given an output with no verification results
  When  the report reader describes it
  Then  the claim that it would print no line does not prove
```

</details>

<details>
<summary>Scenario: Verus's JSON results print as one line per package and one per function, and say so when Verus printed none</summary>

```gherkin
@integration @passed
Scenario: Verus's JSON results print as one line per package and one per function, and say so when Verus printed none
  Given an output that holds only a cargo line
  When  describeResults reads it
  Then  it says Verus printed no verification results
```

</details>

</details>

<details>
<summary>The Verus report reader prints each report's header and then one line for each function, verified or FAILED as its verdict says</summary>

```mermaid
flowchart LR
    rep["report h: f not verified, g verified"] --> l1["result 1: h"] --> l2["FAILED f"] --> l3["verified g"]
```

**Caption:** A report prints its header numbered from 1, then one line for each function, FAILED or verified as its verdict says. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:158-162`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L158-L162)

```typescript
export function describeReports(reports: ReportSummary[]): string[] {
  //@ ensures reports.length === 0 <==> (\result.length === 1 && \result[0] === "Verus printed no verification results: either it didn't run (cargo found the crate fresh), the package sets no `verify = true` under [package.metadata.verus], or the run failed before verifying. Read the output below.")
  // The Verus report reader prints each report's header and then one line for each function, verified or FAILED as its verdict says
  //@ ensures reports.length > 0 ==> \result === reportLinesFrom(reports, 0, [])
```

[`verus-result-rules.ts:149-155`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L149-L155)

```typescript
//@ pure
export function reportLinesFrom(reports: ReportSummary[], r: number, lines: string[]): string[] {
  //@ type r nat
  //@ decreases reports.length - r
  if (r >= reports.length) return lines;
  return reportLinesFrom(reports, r + 1, functionLinesFrom(reports[r]!.functions, 0, [...lines, "result " + numberText(r + 1) + ": " + reports[r]!.header]));
}
```

[`verus-result-rules.ts:140-146`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L140-L146)

```typescript
//@ pure
export function functionLinesFrom(functions: FunctionResult[], k: number, lines: string[]): string[] {
  //@ type k nat
  //@ decreases functions.length - k
  if (k >= functions.length) return lines;
  return functionLinesFrom(functions, k + 1, [...lines, functionLine(functions[k]!)]);
}
```

[`verus-result-rules.ts:133-137`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L133-L137)

```typescript
export function functionLine(result: FunctionResult): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given verdict.
  //@ ensures \result === (result.verified ? "  verified " : "  FAILED   ") + result.name
  return (result.verified ? "  verified " : "  FAILED   ") + result.name;
}
```

[`verus-result-rules.ts:125-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L125-L130)

```typescript
//@ pure
export function numberText(value: number): string {
  // Note: a call is the function itself, which describeReports' proof relies on.
  //@ ensures \result === numberText(value)
  return `${value}`;
}
```

**Tests**

<details>
<summary>Scenario: a report prints its header numbered from 1, then a line for each function, FAILED or verified as its verdict says</summary>

```gherkin
@test @proved @spotReportLines
Scenario: a report prints its header numbered from 1, then a line for each function, FAILED or verified as its verdict says
  Given one report with header h, f not verified and g verified
  When  the report reader describes it
  Then  it prints "result 1: h", "  FAILED   f" and "  verified g", in that order
```

</details>

<details>
<summary>Scenario: a failed function printed as verified (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteReportLines
Scenario: a failed function printed as verified (a wrong answer that must not prove)
  Given one report with header h, f not verified and g verified
  When  the report reader describes it
  Then  the claim that it would print "  verified f" does not prove
```

</details>

<details>
<summary>Scenario: the report lines keep their contracts in Node on headers and names with astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the report lines keep their contracts in Node on headers and names with astral characters and lone surrogates
  Given generated reports whose headers and names hold astral characters and lone surrogates
  When  describeReports reads them in Node
  Then  it prints the header line numbered from 1 and then each function's line
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
