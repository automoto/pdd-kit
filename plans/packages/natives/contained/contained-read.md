Status: draft

# `containedRead` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `natives`, `interface`, `behavior` |

# Summary

- **What it does:** Reads a regular file as UTF-8 and returns its text and file identity together.
- **Entrypoints:**
  - `containedRead` → `contained_read`: Reads a regular file as UTF-8 and returns its text and file identity together.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-read.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-read.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

**Conditions and security:** The reader rejects links, non-files and invalid UTF-8. Holding the handle does not freeze concurrent edits to the same file.

**Boundary case:** Given on Linux, files 8:41 and 8:52 hold red and blue respectively, a rename swaps the file at color from 8:41 to 8:52 during containedRead(7, ["color"]). The required outcome: a successful result pairs red with 8:41 or blue with 8:52, never red with 8:52.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `containedRead` → [`contained_read`](https://github.com/githubnext/pdd-kit/blob/65714b3bb140feac8076adb4d2b22cd8c48404f5/packages/natives/src/contained.rs#L762)

- **Description:** Reads a regular file as UTF-8 and returns its text and file identity together.

### Invariants

<details>
<summary>A successful read reports the device:number of the same open file that supplied the text, even if the name changes hands.</summary>

```mermaid
flowchart LR
    before["on Linux, files 8:41 and 8:52 hold red and blue respectively"] --> call["a rename swaps the file at color from 8:41 to 8:52 during containedRead(7, [&quot;color&quot;])"] --> result["a successful result pairs red with 8:41 or blue with 8:52, never red with 8:52"]
```

**Caption:** A successful read reports the device:number of the same open file that supplied the text, even if the name changes hands.

**Tests**

<details>
<summary>Scenario: a successful result pairs red with 8:41 or blue with 8:52, never red with 8:52</summary>

```gherkin
@integration @planned
Scenario: a successful result pairs red with 8:41 or blue with 8:52, never red with 8:52
  Given on Linux, files 8:41 and 8:52 hold red and blue respectively
  When a rename swaps the file at color from 8:41 to 8:52 during containedRead(7, ["color"])
  Then a successful result pairs red with 8:41 or blue with 8:52, never red with 8:52
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
