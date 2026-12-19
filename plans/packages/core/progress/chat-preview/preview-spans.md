Status: draft

# `previewSpans` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit contributors | `core`, `interface`, `behavior` |

# Summary

- **What it does:** Lays out a preview as styled text spans, wrapping its title, card, chat heading, speaker labels and messages to the width given.
- **Entrypoints:**
  - `previewSpans(preview, columns, style, options)` → `previewSpans`: Lays out a preview as styled text spans, wrapping its title, card, chat heading, speaker labels and messages to the width given.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/progress/chat-preview/preview-spans.md) · [Proof strategy](../../../../../research/packages/core/progress/chat-preview/preview-spans.md#proof-strategy) · [Source](../../../../../packages/core/src/progress/chat-preview.ts)

[PDD Kit: show where verification stands, in every agent's terminal](../../../../../research/packages/core/progress/verification-progress.md) · [PDD Kit: open the chat behind each step and decision from /pdd-status](../../../../../research/packages/core/progress/status-chat-links.md) · [Chat sources by agent](../../../../../research/packages/core/progress/agent-observations.md)

**Conditions and security:** Message text is escaped before wrapping. This does not sanitize every field of a caller-built preview, such as the title or a reader's refusal reason.

**Boundary case:** Given a marked tool message containing ESC followed by '[31mred', a line feed and 'done' with no timestamp, previewSpans renders it at 40 columns in the default style. The required outcome: the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC.

**Formal coverage:** The scenarios specify observable behavior. No end-to-end proof is claimed.

## Decisions

This is a proposed acceptance rule, not a reviewed proof claim.

# Entrypoints

## 1. `previewSpans(preview, columns, style, options)` → [`previewSpans`](https://github.com/githubnext/pdd-kit/blob/09fd6a9e53cef8bbb215e94800e8fa5d20948b53/packages/core/src/progress/chat-preview.ts#L123-L154)

- **Description:** Lays out a preview as styled text spans, wrapping its title, card, chat heading, speaker labels and messages to the width given.

### Invariants

<details>
<summary>In a chat message body, line feeds split lines and other C0 and C1 controls appear as visible escape text rather than raw control characters.</summary>

```mermaid
flowchart LR
    before["a marked tool message containing ESC followed by &#x27;[31mred&#x27;, a line feed and &#x27;done&#x27; with no timestamp"] --> call["previewSpans renders it at 40 columns in the default style"] --> result["the heading reads &#x27;Tool · this step&#x27; and the indented body lines show the literal text &#x27;&#92;u{1b}[31mred&#x27; and &#x27;done&#x27; without a raw ESC"]
```

**Caption:** In a chat message body, line feeds split lines and other C0 and C1 controls appear as visible escape text rather than raw control characters.

**Tests**

<details>
<summary>Scenario: the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC</summary>

```gherkin
@integration @planned
Scenario: the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC
  Given a marked tool message containing ESC followed by '[31mred', a line feed and 'done' with no timestamp
  When previewSpans renders it at 40 columns in the default style
  Then the heading reads 'Tool · this step' and the indented body lines show the literal text '\u{1b}[31mred' and 'done' without a raw ESC
```

</details>

</details>

<details>
<summary>Titles, file paths, evidence, session IDs, speaker labels and messages wrap to the available terminal columns, with a minimum width of one column.</summary>

```mermaid
flowchart LR
    before["the title &#x27;What it should do, and how to check it&#x27;"] --> call["previewSpans lays it out 16 columns wide"] --> result["three title lines &#x27;What it should&#x27;, &#x27;do, and how to&#x27;, &#x27;check it&#x27;; no line over 16 characters"]
```

**Caption:** Words wrap at spaces. Longer words split between displayed characters, so an accent stays with its letter. If one character needs two columns but only one is available, the preview shows an ellipsis or an ASCII dot.

**Tests**

<details>
<summary>Scenario: A step's preview at 16 columns</summary>

```gherkin
@integration @passed
Scenario: A step's preview at 16 columns
  Given a recorded step titled 'What it should do, and how to check it' with a found Pi chat
  When  pdd-kit tool progress open 1 --width 16 prints its preview
  Then  every printed line is at most 16 characters
  And   the title prints as 'What it should', 'do, and how to' and 'check it'
```

</details>

<details>
<summary>Scenario: A session ID inside the panel's border</summary>

```gherkin
@integration @passed
Scenario: A session ID inside the panel's border
  Given a found Pi chat with session '11111111-2222-4333-8444-555555555555'
  When  previewRows draws its preview 40 columns wide
  Then  every row is at most 40 characters
  And   one row holds the whole session ID between the borders
```

</details>

<details>
<summary>Scenario: The selected file in a narrow preview</summary>

```gherkin
@integration @passed
Scenario: The selected file in a narrow preview
  Given a title that looks like the file pointer and a list with two available files
  When  the panel selects the second available file at widths from 1 through 40 columns
  Then  every preview row fits its width in both Unicode and ASCII
  And   the selected row is the file, not the title
```

</details>

<details>
<summary>Scenario: A message at one column</summary>

```gherkin
@integration @passed
Scenario: A message at one column
  Given a found Pi chat whose marked agent message is 'ok'
  When  previewSpans lays it out 1 column wide
  Then  its last two lines are 'o' and 'k'
  And   wrapText splits 'a𐐀b' at 1 column into 'a', '𐐀' and 'b', and 'ab' at -3 columns into 'a' and 'b'
```

</details>

</details>

<details>
<summary>When a marked message's label and ' · this step' don't fit on one line, 'this step' takes its own line.</summary>

```mermaid
flowchart LR
    A["Tool · 00:00 · this step (24 characters)"] -->|fits| B["one line"]
    A -->|16 columns| C["&#x27;Tool · 00:00&#x27;, then &#x27;this step&#x27;"]
```

**Caption:** The cue moves to the next line. It is never cut, so the marked message is named in words at any width.

**Tests**

<details>
<summary>Scenario: The marked tool message at 16 columns</summary>

```gherkin
@integration @passed
Scenario: The marked tool message at 16 columns
  Given the marked message is a tool result at 00:00
  When  pdd-kit tool progress open 1 --width 16 prints its preview
  Then  the line 'Tool · 00:00' is followed by the line 'this step'
```

</details>

</details>

<details>
<summary>With omitTitle, the lines start at the card, so a dialog that draws the title itself doesn't show it twice.</summary>

```mermaid
flowchart LR
    A["OpenCode 2 in a 32-column terminal: a 24-column body"] --> B["dialog title: Contracts written and checked"]
    A --> C["previewSpans with omitTitle"] --> D["body starts &#x27;Wrote the contracts ...&#x27;"]
```

**Caption:** The dialog draws the title. The body leaves it out, however many lines the title would take.

**Tests**

<details>
<summary>Scenario: OpenCode 2's card in a 32-column dialog</summary>

```gherkin
@integration @passed
Scenario: OpenCode 2's card in a 32-column dialog
  Given OpenCode 2 runs /pdd-status in a 32-column terminal
  When  the person opens the 'Contracts written and checked' step
  Then  the dialog's title is 'Contracts written and checked'
  And   its body starts with 'Wrote the contracts '
```

</details>

</details>

<details>
<summary>In ASCII style, the loading line reads 'Reading the chat...' with three dots instead of an ellipsis.</summary>

```mermaid
flowchart LR
    A["chat still loading"] -->|Unicode| B["Reading the chat…"]
    A -->|ASCII| C["Reading the chat..."]
```

**Caption:** The ASCII line is two characters longer, so it wraps like any other line.

**Tests**

<details>
<summary>Scenario: The loading line in a 21-column ASCII panel</summary>

```gherkin
@integration @passed
Scenario: The loading line in a 21-column ASCII panel
  Given a loading preview and an ASCII terminal
  When  previewRows draws it 21 columns wide
  Then  every row is at most 21 characters
  And   the rows show 'Reading the' and 'chat...'
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
