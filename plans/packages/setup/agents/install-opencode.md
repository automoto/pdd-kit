Status: draft

# `OpenCode.install` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `setup`, `statusLine`, `OpenCode`, `TLA+` |

# Summary

- **What it does:** Checks the relevant OpenCode files before adding the plugin URL.
- **Entrypoints:**
  - `OpenCode.install`: Checks the relevant OpenCode files before adding the plugin URL.

[Module](__plan__.md) · [Research](../../../../research/packages/setup/agents/install-opencode.md) · [Proof strategy](../../../../research/packages/setup/agents/install-opencode.md#proof-strategy) · [Source](../../../../packages/setup/src/agents.ts)

[Status line eligibility scope and limits](../../../../research/packages/setup/settings-eligibility.md) · [StatusLineEligibility correspondence](../../../../research/packages/setup/settings-checks-model.md)

**Conditions and security:** Check all applicable OpenCode lists before writing. A bad file must not permit partial edits.

Related operations: [`OpenCode.uninstall`](open-code-uninstall.md), [`offerStatusLine`](../status-line/offer-status-line.md).

## Decisions

[Review: Status line eligibility](../../../../research/packages/setup/settings-eligibility.md#intent-review).

# Entrypoints

## 1. [`OpenCode.install`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L605-L619)

- **Description:** Checks the relevant OpenCode files before adding the plugin URL.

### Formal Model

<details>
<summary>Formal model</summary>

[`StatusLineEligibilitySpec.tla:6-7`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L6-L7)

```tla
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}
```

[`StatusLineEligibilitySpec.tla:33-55`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L33-L55)

```tla
\* OpenCode reports the first bad file without changing any list, including cli.json in the checks only for removal.
Preflight ==
    Len(entry) = 3 =>
    LET errors == {j \in DOMAIN entry : (j # 3 \/ req.route = "uninstall") /\ Bad(entry[j])}
    IN /\ errors # {} =>
           /\ disk = entry
           /\ phase = "done" =>
                /\ fault \in errors /\ (\A j \in errors : fault <= j)
                /\ result = IF Broken(entry[fault]) THEN "dangling" ELSE entry[fault].body
       /\ req.route = "install" => disk[3] = entry[3]

\* For usable lists, OpenCode previews or applies the plugin change at each resolved path without replacing links.
Lists ==
    Len(entry) = 3 =>
    LET add == req.route = "install"
        files == IF add THEN {1, 2} ELSE {1, 2, 3}
        edits == {j \in files : (entry[j].body = "kit") # add}
        edited == [j \in DOMAIN entry |-> IF j \in edits THEN [entry[j] EXCEPT !.body = IF add THEN "kit" ELSE "empty"] ELSE entry[j]]
    IN /\ req.dry => disk = entry
       /\ (\A j \in files : ~Bad(entry[j])) /\ phase = "done" =>
           /\ disk = IF req.dry THEN entry ELSE edited
           /\ result = IF add THEN IF edits = {} THEN "already" ELSE "installed"
                       ELSE IF edits = {} THEN "nothing" ELSE "removed"
```

</details>

### Invariants

<details>
<summary>OpenCode reports the first bad file without changing any list, including cli.json in the checks only for removal.</summary>

```mermaid
flowchart LR
  A[Read opencode.json] --> B[Read tui.json]
  B -->|Install| D{Any problem?}
  B -->|Remove| C[Read cli.json]
  C --> D
  D -->|Yes| E[Report first problem and keep all files]
  D -->|No| F[Consider edits]
```

**Caption:** A dangling `tui.json` stops both calls before any write. A dangling `cli.json` stops only removal.

**Formal model**

[`StatusLineEligibilitySpec.tla:6-7`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L6-L7)

```tla
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}
```

[`StatusLineEligibilitySpec.tla:33-55`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L33-L55)

```tla
\* OpenCode reports the first bad file without changing any list, including cli.json in the checks only for removal.
Preflight ==
    Len(entry) = 3 =>
    LET errors == {j \in DOMAIN entry : (j # 3 \/ req.route = "uninstall") /\ Bad(entry[j])}
    IN /\ errors # {} =>
           /\ disk = entry
           /\ phase = "done" =>
                /\ fault \in errors /\ (\A j \in errors : fault <= j)
                /\ result = IF Broken(entry[fault]) THEN "dangling" ELSE entry[fault].body
       /\ req.route = "install" => disk[3] = entry[3]

Lists ==
    Len(entry) = 3 =>
    LET add == req.route = "install"
        files == IF add THEN {1, 2} ELSE {1, 2, 3}
        edits == {j \in files : (entry[j].body = "kit") # add}
        edited == [j \in DOMAIN entry |-> IF j \in edits THEN [entry[j] EXCEPT !.body = IF add THEN "kit" ELSE "empty"] ELSE entry[j]]
    IN /\ req.dry => disk = entry
       /\ (\A j \in files : ~Bad(entry[j])) /\ phase = "done" =>
           /\ disk = IF req.dry THEN entry ELSE edited
           /\ result = IF add THEN IF edits = {} THEN "already" ELSE "installed"
                       ELSE IF edits = {} THEN "nothing" ELSE "removed"
```

**Tests**

<details>
<summary>Scenario: A missing terminal target blocks installation</summary>

```gherkin
@test @checked @SpotPreflightTui
Scenario: A missing terminal target blocks installation
  Given tui.json is a dangling link and the other two files are absent
  When OpenCode installation runs outside a preview
  Then it reports the missing target of tui.json and keeps all three paths unchanged
```

</details>

<details>
<summary>Scenario: Installation cannot partially create the first list</summary>

```gherkin
@test @refuted @RefutedPartialInstall
Scenario: Installation cannot partially create the first list
  Given tui.json is a dangling link and the other two files are absent
  When a claim says installation writes the plugin to opencode.json
  Then TLC finds opencode.json still absent
```

</details>

<details>
<summary>Scenario: A missing third target blocks removal</summary>

```gherkin
@test @checked @SpotPreflightCli
Scenario: A missing third target blocks removal
  Given opencode.json and tui.json link to lists with the plugin and cli.json is a dangling link
  When OpenCode removal runs outside a preview
  Then it reports the missing target of cli.json and leaves all three paths unchanged
```

</details>

<details>
<summary>Scenario: Removal cannot partially clear the first list</summary>

```gherkin
@test @refuted @RefutedPartialRemoval
Scenario: Removal cannot partially clear the first list
  Given the first two linked lists contain the plugin and cli.json is a dangling link
  When a claim says removal clears the plugin from the first list
  Then TLC finds the plugin still listed
```

</details>

<details>
<summary>Scenario: The rule rejects a partial edit even with an error reply</summary>

```gherkin
@test @checked @RejectsPartialEdit
Scenario: The rule rejects a partial edit even with an error reply
  Given the first list lacks the plugin and tui.json is a dangling link
  When an example adds the plugin to the first list but reports the error
  Then the rule rejects that edit
```

</details>

<details>
<summary>Scenario: The rule rejects a hidden error</summary>

```gherkin
@test @checked @RejectsHiddenFailure
Scenario: The rule rejects a hidden error
  Given opencode.json is a dangling link
  When an example reports installed with no file change
  Then the rule rejects that reply
```

</details>

<details>
<summary>Scenario: OpenCode reports the first missing target</summary>

```gherkin
@test @checked @RejectsLaterFault
Scenario: OpenCode reports the first missing target
  Given opencode.json and tui.json both link to missing files
  When an example reports the second link as the first error
  Then the rule rejects that reply
```

</details>

<details>
<summary>Scenario: Claude Code and OpenCode both name the missing target</summary>

```gherkin
@integration @passed
Scenario: Claude Code and OpenCode both name the missing target
  Given the Claude Code settings link and the OpenCode tui.json link point to missing dotfiles
  When setup runs with --status-line yes
  Then setup exits with 1 and names both targets in the failed rows
  And each link keeps its original target and both targets remain absent
```

</details>

<details>
<summary>Scenario: A directory is not a missing settings file</summary>

```gherkin
@integration @passed
Scenario: A directory is not a missing settings file
  Given a directory occupies opencode.json or tui.json
  When setup runs for OpenCode
  Then it reports a read failure and creates no other file there
```

</details>

</details>

<details>
<summary>For usable lists, OpenCode previews or applies the plugin change at each resolved path without replacing links.</summary>

```mermaid
flowchart TD
  A{Does the URL need to change?} -->|No| B[Leave list alone]
  A -->|Yes| C{Preview?}
  C -->|Yes| D[Report change only]
  C -->|No| E[Add or remove URL at resolved path]
```

**Caption:** The reply describes the planned change even during a preview. Only a real run can edit a list.

**Formal model**

[`StatusLineEligibilitySpec.tla:6-7`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L6-L7)

```tla
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}
```

[`StatusLineEligibilitySpec.tla:33-55`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L33-L55)

```tla
Preflight ==
    Len(entry) = 3 =>
    LET errors == {j \in DOMAIN entry : (j # 3 \/ req.route = "uninstall") /\ Bad(entry[j])}
    IN /\ errors # {} =>
           /\ disk = entry
           /\ phase = "done" =>
                /\ fault \in errors /\ (\A j \in errors : fault <= j)
                /\ result = IF Broken(entry[fault]) THEN "dangling" ELSE entry[fault].body
       /\ req.route = "install" => disk[3] = entry[3]

\* For usable lists, OpenCode previews or applies the plugin change at each resolved path without replacing links.
Lists ==
    Len(entry) = 3 =>
    LET add == req.route = "install"
        files == IF add THEN {1, 2} ELSE {1, 2, 3}
        edits == {j \in files : (entry[j].body = "kit") # add}
        edited == [j \in DOMAIN entry |-> IF j \in edits THEN [entry[j] EXCEPT !.body = IF add THEN "kit" ELSE "empty"] ELSE entry[j]]
    IN /\ req.dry => disk = entry
       /\ (\A j \in files : ~Bad(entry[j])) /\ phase = "done" =>
           /\ disk = IF req.dry THEN entry ELSE edited
           /\ result = IF add THEN IF edits = {} THEN "already" ELSE "installed"
                       ELSE IF edits = {} THEN "nothing" ELSE "removed"
```

**Tests**

<details>
<summary>Scenario: Installation ignores a dangling cli.json</summary>

```gherkin
@test @checked @SpotSkipCli
Scenario: Installation ignores a dangling cli.json
  Given the first two files are live links and only the second lists the plugin
  And cli.json is a dangling link
  When installation runs outside a preview
  Then installation succeeds and both linked lists contain the plugin while cli.json stays dangling
```

</details>

<details>
<summary>Scenario: Installation does not report a third-file error</summary>

```gherkin
@test @refuted @RefutedChecksCli
Scenario: Installation does not report a third-file error
  Given two live linked lists with the plugin only in tui.json and a dangling cli.json
  When a claim says installation reports the missing third target
  Then TLC finds a successful installation
```

</details>

<details>
<summary>Scenario: Removal follows a working cli.json link</summary>

```gherkin
@test @checked @SpotRemoveCli
Scenario: Removal follows a working cli.json link
  Given opencode.json is absent and the linked tui.json lacks the plugin
  And the linked cli.json lists the plugin
  When removal runs outside a preview
  Then removal clears that URL and keeps both links intact
  And opencode.json stays absent
```

</details>

<details>
<summary>Scenario: Removal cannot leave the only linked URL behind</summary>

```gherkin
@test @refuted @RefutedLeftCli
Scenario: Removal cannot leave the only linked URL behind
  Given opencode.json is absent and only cli.json lists the plugin among the two linked files
  When a claim says removal leaves the URL in cli.json
  Then TLC finds the linked list without that URL
```

</details>

<details>
<summary>Scenario: The rule rejects a missed third list</summary>

```gherkin
@test @checked @RejectsMissedRemoval
Scenario: The rule rejects a missed third list
  Given removal finds three usable paths and the plugin in cli.json
  When an example restores that URL after a real removal
  Then the list rule rejects the remaining URL
```

</details>

<details>
<summary>Scenario: Linked dotfiles retain other settings</summary>

```gherkin
@integration @passed
Scenario: Linked dotfiles retain other settings
  Given the first two OpenCode links name dotfiles with theme mine
  When setup adds the plugin and a linked cli.json also lists the plugin alongside theirs
  And uninstall runs with --yes
  Then all links remain and the two theme values and the other plugin survive
```

</details>

<details>
<summary>Scenario: Replay compares the three real methods with their model</summary>

```gherkin
@differential @passed
Scenario: Replay compares the three real methods with their model
  Given temporary profiles including a dangling link and a command path containing 50%
  When the replay runs 200 generated calls with seed 645 and 26 fixed cases
  Then TLC finds no mismatch in the reply, reported file on failure, prompt, record kind or file observations
```

</details>

</details>

# Glossary

[Glossary](../eligibility-glossary.md)
