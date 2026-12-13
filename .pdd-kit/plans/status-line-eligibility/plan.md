# Status line eligibility Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `setup`, `statusLine`, `OpenCode`, `TLA+` |

# Summary

- **What it does:** Setup leaves dangling links in place and writes no Copilot status line for a Windows command path containing `%`. A skipped edit need not fail the call. TLC checked a model of one call on stable paths, not the TypeScript.
- **Entrypoints:**
  - `pdd-kit setup` → `offerStatusLine`: Offers a first status line for Claude Code, Copilot CLI or Droid and reports whether setup can add it.
  - `pdd-kit setup` → `OpenCode.install`, `pdd-kit uninstall` → `OpenCode.uninstall`: Checks the relevant OpenCode files before adding or removing the plugin URL.

# Entrypoints

## 1. `pdd-kit setup` → [`offerStatusLine`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L164-L249)

- **Description:** Offers a first status line for Claude Code, Copilot CLI or Droid and reports whether setup can add it.

### Formal Model

<details>
<summary>Formal model</summary>

[`StatusLineEligibilitySpec.tla:5-31`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L5-L31)

```tla
Blocked == req.route = "winCopilot" /\ req.percent
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}

\* Only a real yes with a usable command and readable or absent settings adds a line, after recording whether setup creates the file.
OfferWrites ==
    Len(entry) = 1 =>
    LET file == entry[1]
        eligible == ~Blocked /\ ~Bad(file) /\ ~req.dry /\ req.mode \in {"ask", "yes"}
        before == IF req.mode = "prior" THEN "declined" ELSE "none"
        saved == IF file.body = "gone" THEN "created" ELSE "edited"
    IN /\ asked => eligible /\ req.mode = "ask"
       /\ rec = IF eligible /\ phase \in {"write", "done"} THEN saved ELSE before
       /\ disk = IF eligible /\ phase = "done" THEN <<[file EXCEPT !.body = "kit"]>> ELSE entry
       /\ phase = "done" => (asked <=> eligible /\ req.mode = "ask")

\* Windows Copilot reports a percent path before a decline, a skipped prompt or a settings failure.
OfferReply ==
    Len(entry) = 1 /\ phase = "done" =>
    LET file == entry[1]
    IN result = IF Blocked THEN "percent"
                ELSE CASE req.mode \in {"no", "prior"} -> "declined"
                       [] req.mode = "skip" -> "skip"
                       [] OTHER -> IF Broken(file) THEN "dangling"
                                   ELSE IF Bad(file) THEN file.body
                                   ELSE IF ~req.dry THEN "added"
                                   ELSE IF req.mode = "yes" THEN "wouldAdd" ELSE "wouldAsk"
```

</details>

### Invariants

<details>
<summary>Only a real yes with a usable command and readable or absent settings adds a line, after recording whether setup creates the file.</summary>

```mermaid
flowchart TD
  A{Usable command?} -->|No| K[Keep settings and record]
  A -->|Yes| B{Settings path}
  B -->|Dangling link or bad file| K
  B -->|Absent or valid| C{Yes outside a preview?}
  C -->|No| K
  C -->|Yes| D[Save created or edited]
  D --> E[Write at the resolved path]
```

**Caption:** An absent file can become a new file. A link to an absent file stays a link to an absent file.

**Formal model**

[`StatusLineEligibilitySpec.tla:5-31`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L5-L31)

```tla
Blocked == req.route = "winCopilot" /\ req.percent
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}

\* Only a real yes with a usable command and readable or absent settings adds a line, after recording whether setup creates the file.
OfferWrites ==
    Len(entry) = 1 =>
    LET file == entry[1]
        eligible == ~Blocked /\ ~Bad(file) /\ ~req.dry /\ req.mode \in {"ask", "yes"}
        before == IF req.mode = "prior" THEN "declined" ELSE "none"
        saved == IF file.body = "gone" THEN "created" ELSE "edited"
    IN /\ asked => eligible /\ req.mode = "ask"
       /\ rec = IF eligible /\ phase \in {"write", "done"} THEN saved ELSE before
       /\ disk = IF eligible /\ phase = "done" THEN <<[file EXCEPT !.body = "kit"]>> ELSE entry
       /\ phase = "done" => (asked <=> eligible /\ req.mode = "ask")

OfferReply ==
    Len(entry) = 1 /\ phase = "done" =>
    LET file == entry[1]
    IN result = IF Blocked THEN "percent"
                ELSE CASE req.mode \in {"no", "prior"} -> "declined"
                       [] req.mode = "skip" -> "skip"
                       [] OTHER -> IF Broken(file) THEN "dangling"
                                   ELSE IF Bad(file) THEN file.body
                                   ELSE IF ~req.dry THEN "added"
                                   ELSE IF req.mode = "yes" THEN "wouldAdd" ELSE "wouldAsk"
```

**Tests**

<details>
<summary>Scenario: A normal Windows path allows a new Copilot file</summary>

```gherkin
@test @checked @SpotCreatesCopilot
Scenario: A normal Windows path allows a new Copilot file
  Given Windows Copilot has no settings file and the command path contains no percent sign
  When setup gets an explicit yes outside a preview
  Then setup adds the line in a regular file and records that it created the file
```

</details>

<details>
<summary>Scenario: Skipping an eligible Windows installation would be wrong</summary>

```gherkin
@test @refuted @RefutedSkipsCopilot
Scenario: Skipping an eligible Windows installation would be wrong
  Given Windows Copilot has no settings file and the path contains no percent sign
  When a claim says an explicit yes outside a preview leaves the file absent
  Then TLC finds a new file
```

</details>

<details>
<summary>Scenario: Copilot using sh can update a live link</summary>

```gherkin
@test @checked @SpotShellLink
Scenario: Copilot using sh can update a live link
  Given Copilot uses sh and the path contains a percent sign
  And settings.json links to a valid file without a line
  When setup asks outside a preview and gets a yes
  Then setup adds the line through the link and records an edit
```

</details>

<details>
<summary>Scenario: A percent sign does not rule out sh</summary>

```gherkin
@test @refuted @RefutedShellPercent
Scenario: A percent sign does not rule out sh
  Given Copilot uses sh with a live settings link and a percent sign in the path
  When a claim predicts the Windows warning after a yes at the prompt
  Then TLC finds an added line instead
```

</details>

<details>
<summary>Scenario: Claude Code keeps a dangling link</summary>

```gherkin
@test @checked @SpotGoneTarget
Scenario: Claude Code keeps a dangling link
  Given Claude Code has a dangling settings link and a command path without a percent sign
  When setup gets an explicit yes outside a preview
  Then setup reports a missing target and leaves the link, missing target and absent record unchanged
```

</details>

<details>
<summary>Scenario: A dangling link is not a place for a new file</summary>

```gherkin
@test @refuted @RefutedReplacesLink
Scenario: A dangling link is not a place for a new file
  Given Claude Code has a dangling settings link and a plain command path
  When a claim says an explicit yes replaces the link
  Then TLC finds the link still there
```

</details>

<details>
<summary>Scenario: The rule rejects replacing a link even with the expected reply</summary>

```gherkin
@test @checked @RejectsReplacement
Scenario: The rule rejects replacing a link even with the expected reply
  Given a dangling settings link
  When a hypothetical offer puts a regular file there without changing the reply
  Then the write rule rejects that file
```

</details>

<details>
<summary>Scenario: A preview cannot ask</summary>

```gherkin
@test @checked @RejectsPreviewPrompt
Scenario: A preview cannot ask
  Given a preview with a terminal and no option
  When an example records a question at the decision step
  Then the write rule rejects that question
```

</details>

<details>
<summary>Scenario: An interactive addition needs a prompt</summary>

```gherkin
@test @checked @RejectsOmittedPrompt
Scenario: An interactive addition needs a prompt
  Given an interactive addition with no option
  When an example omits the question from the completed offer
  Then the write rule rejects the omission
```

</details>

<details>
<summary>Scenario: The record precedes the settings write</summary>

```gherkin
@test @checked @RejectsMissingRecord
Scenario: The record precedes the settings write
  Given setup is about to write settings
  When an example removes the record at that step
  Then the write rule rejects the missing record
```

</details>

<details>
<summary>Scenario: Claude Code updates the dotfile itself</summary>

```gherkin
@integration @passed
Scenario: Claude Code updates the dotfile itself
  Given settings.json links to claude-settings.json containing an empty object
  When setup runs with --status-line yes
  Then the link still names that dotfile and the dotfile holds a command
```

</details>

</details>

<details>
<summary>Windows Copilot reports a percent path before a decline, a skipped prompt or a settings failure.</summary>

```mermaid
flowchart TD
  A{Windows Copilot and percent?} -->|Yes| B[Success with explanation]
  A -->|No| C{No or remembered no?}
  C -->|Yes| D[Success with decline]
  C -->|No| E{No option and no terminal?}
  E -->|Yes| F[Success without a message]
  E -->|No| G{Bad file or dangling link?}
  G -->|Yes| H[Failure with reason]
  G -->|No| I[Preview or add]
```

**Caption:** A missing target fails an explicit yes with a usable path. The Windows Copilot warning takes priority even over that failure.

**Formal model**

[`StatusLineEligibilitySpec.tla:5-31`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpec.tla#L5-L31)

```tla
Blocked == req.route = "winCopilot" /\ req.percent
Broken(f) == f.link /\ f.body = "gone"
Bad(f) == Broken(f) \/ f.body \in {"unreadable", "invalid"}

OfferWrites ==
    Len(entry) = 1 =>
    LET file == entry[1]
        eligible == ~Blocked /\ ~Bad(file) /\ ~req.dry /\ req.mode \in {"ask", "yes"}
        before == IF req.mode = "prior" THEN "declined" ELSE "none"
        saved == IF file.body = "gone" THEN "created" ELSE "edited"
    IN /\ asked => eligible /\ req.mode = "ask"
       /\ rec = IF eligible /\ phase \in {"write", "done"} THEN saved ELSE before
       /\ disk = IF eligible /\ phase = "done" THEN <<[file EXCEPT !.body = "kit"]>> ELSE entry
       /\ phase = "done" => (asked <=> eligible /\ req.mode = "ask")

\* Windows Copilot reports a percent path before a decline, a skipped prompt or a settings failure.
OfferReply ==
    Len(entry) = 1 /\ phase = "done" =>
    LET file == entry[1]
    IN result = IF Blocked THEN "percent"
                ELSE CASE req.mode \in {"no", "prior"} -> "declined"
                       [] req.mode = "skip" -> "skip"
                       [] OTHER -> IF Broken(file) THEN "dangling"
                                   ELSE IF Bad(file) THEN file.body
                                   ELSE IF ~req.dry THEN "added"
                                   ELSE IF req.mode = "yes" THEN "wouldAdd" ELSE "wouldAsk"
```

**Tests**

<details>
<summary>Scenario: Droid cannot ask without a terminal</summary>

```gherkin
@test @checked @SpotNoTerminal
Scenario: Droid cannot ask without a terminal
  Given Droid has a dangling settings link and a plain command path
  When setup has no option or terminal outside a preview
  Then the offer succeeds without a message or question and leaves the link and missing target unchanged
```

</details>

<details>
<summary>Scenario: Not every dangling link fails the offer</summary>

```gherkin
@test @refuted @RefutedAlwaysFails
Scenario: Not every dangling link fails the offer
  Given Droid has a dangling settings link and a plain command path
  When a claim predicts failure without an option or terminal
  Then TLC finds a skipped offer instead
```

</details>

<details>
<summary>Scenario: Windows Copilot keeps the settings absent</summary>

```gherkin
@test @checked @SpotPercentKept
Scenario: Windows Copilot keeps the settings absent
  Given Windows Copilot has no settings and the command path contains a percent sign
  When setup gets an explicit yes outside a preview
  Then the offer succeeds with a percent warning and creates neither settings nor a record
```

</details>

<details>
<summary>Scenario: Quoting does not make the path eligible</summary>

```gherkin
@test @refuted @RefutedQuotedPercent
Scenario: Quoting does not make the path eligible
  Given Windows Copilot has no settings and the command path contains a percent sign
  When a claim says an explicit yes installs the command
  Then TLC finds no settings file
```

</details>

<details>
<summary>Scenario: Both problems occur together</summary>

```gherkin
@test @checked @SpotCommandFirst
Scenario: Both problems occur together
  Given Windows Copilot has a percent sign in the command path and a dangling settings link
  When setup has a terminal and no option outside a preview
  Then the offer succeeds with a percent warning without asking or changing the link or target
```

</details>

<details>
<summary>Scenario: The missing target does not override the command warning</summary>

```gherkin
@test @refuted @RefutedLinkFirst
Scenario: The missing target does not override the command warning
  Given Windows Copilot has a percent path and a dangling link with a prompt available
  When a claim predicts a missing target failure
  Then TLC finds a percent warning instead
```

</details>

<details>
<summary>Scenario: The wrong failure is still wrong when no file changes</summary>

```gherkin
@test @checked @RejectsPercentFailure
Scenario: The wrong failure is still wrong when no file changes
  Given a Windows Copilot command path with a percent sign
  When an example reports a dangling link instead of the warning
  Then the reply rule rejects that result even with unchanged files
```

</details>

<details>
<summary>Scenario: A simulated Windows profile contains a variable name</summary>

```gherkin
@unit @passed
Scenario: A simulated Windows profile contains a variable name
  Given a simulated Windows Copilot command under C:\Users\ann%USERNAME%
  When the offer gets an explicit yes
  Then it returns success explaining that cmd.exe reads variables inside quotes and creates no .copilot folder
```

</details>

<details>
<summary>Scenario: A simulated Windows path with spaces works</summary>

```gherkin
@unit @passed
Scenario: A simulated Windows path with spaces works
  Given the simulated Windows home is named windows home
  When Copilot gets an explicit yes with no previous line
  Then the saved command puts the executable path in double quotes
```

</details>

</details>

## 2. `pdd-kit setup` → [`OpenCode.install`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L605-L619), `pdd-kit uninstall` → [`OpenCode.uninstall`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L620-L626)

- **Description:** Checks the relevant OpenCode files before adding or removing the plugin URL.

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

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Inputs and effects

**Offer**:
One call for a profile without a status line, live record or saved command. The profile can have a remembered no.
_Avoid_: renewal

**Request (`req`)**:
One offer or OpenCode operation. `route` selects Claude Code, Copilot or Droid using sh, Copilot on Windows, OpenCode installation or OpenCode removal. `dry` means preview.
_Avoid_: whole setup run

**Mode**:
`yes` and `no` are explicit options. Without an option, `prior` has a remembered no. `skip` has no terminal and `ask` has a terminal with a yes ready. OpenCode uses `none`.
_Avoid_: consent inferred from installation

**Blocked**:
The Windows Copilot route with `percent` true. A single `%` anywhere in the executable path suffices. [Command selection](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L117-L132) can stop the offer before a read.
_Avoid_: only a matched pair

**File**:
`link` records whether a symbolic link occupies the path. `body` describes the file there or at its fixed target. `gone` means absent, `unreadable` a read error other than missing, and `invalid` malformed JSON. `empty` means valid settings without this line or plugin. `kit` means the added line or the plugin URL is present.
_Avoid_: missing link for missing target

**Broken**:
A link whose target is absent. An [absent path without a link](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L78-L96) also has body `gone` but is not broken.
_Avoid_: unreadable file

**Bad**:
A broken link, unreadable file or invalid file. A readable but malformed document is bad.
_Avoid_: absent path

**Observations (`entry`, `disk`)**:
Files before and during the call. `Len` counts one file for offers and three for OpenCode, including the unexamined third file during installation.
_Avoid_: full file contents

**Step (`phase`)**:
The call's current step. `write` precedes the settings write and `done` marks the reply. `asked` records whether a prompt occurred. `fault` holds the first failed read's position or zero.
_Avoid_: progress guarantee

**Record (`rec`)**:
`none` means no record and `declined` means a remembered no. `created` and `edited` distinguish adding a file from changing one.
_Avoid_: backup

**Reply (`result`)**:
`dangling`, `invalid` and `unreadable` denote failures. `percent`, `declined` and `skip` denote success without adding a line. `skip` has no completion message. `wouldAsk` and `wouldAdd` describe previews. `added` denotes an actual addition.
_Avoid_: permission to write

## Checking

**Invariant**:
A rule that must hold in every reachable state of the bounded **formal model**.
_Avoid_: proof of the program

**Test**:
One concrete check of an **invariant** against the model or running code.
_Avoid_: SPOT

**Formal spec**:
A contract on the code itself. This plan has no such proof.
_Avoid_: model

**Formal model**:
A TLA+ description of the calls. The checker TLC explored 26,255 distinct states per [main configuration](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/MCStatusLineEligibility.cfg#L1-L5) and [example configuration](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpots.cfg#L1-L4). Both queues emptied.
_Avoid_: all possible executions

**OfferWrites**:
The rule for changing settings, asking and recording an addition. A preview never adds a line.
_Avoid_: return code

**OfferReply**:
The rule for the outcome a caller receives. A remembered no takes priority over a read problem without an explicit option.
_Avoid_: filesystem effect

**Preflight**:
The rule for failures before any OpenCode write. The file order is `opencode.json`, `tui.json`, then `cli.json` only on removal.
_Avoid_: rollback

**Lists**:
The rule for OpenCode's plugin URL. Installation reports `installed` or `already`. Removal reports `removed` or `nothing`. A preview uses the same replies.
_Avoid_: statusLine command

## Relationships

- One [modeled call](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibility.tla#L1-L75) has a fixed request and fixed input paths. It cannot overlap another call.
- [Examples and false claims](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibilitySpots.tla#L4-L51) use the same starting cases. Each false claim produced a counterexample. [Separate checks](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/StatusLineEligibilityClients.tla#L4-L41) substitute wrong effects or replies.
- The [setup tests](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/test/setup.test.ts#L642-L751) cover linked settings and simulated Windows commands. The [removal test](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/test/uninstall.test.ts#L695-L722) covers three live links.

## Flagged ambiguities

- “No write” concerns modeled settings and status line records. The [outer setup loop](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/index.ts#L137-L162) can install an integration and save state even after an offer fails.
- “Success” can mean that setup explains why it kept existing settings. A [skipped offer](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/index.ts#L93-L103) can also lead to advice from the caller.
- “Checked” means TLC completed the finite searches. The tests rejected 23 altered rules and 50 altered model variants. Independent review confirmed that three surviving changes preserve the same logic. The checker could not evaluate 14 changes.
- The [replay coverage check](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/crosscheck/coverage.mjs#L1-L63) covered 228 of 262 selected source lines. It does not establish equivalence for every input.

## Trusted Computing Base

**Translation and bounds** *(assumed)*:
The hand translation groups resolution, reading and link inspection into one step per file. Each path and target stays distinct and stable. The model excludes retries, renewal, status line restoration, external edits and crashes. → [`StatusLineEligibility.tla:1-40`](https://github.com/githubnext/pdd-kit/blob/8274b4125f4b50025afd45794e9514d8cb1066fb/models/tla/StatusLineEligibility/StatusLineEligibility.tla#L1-L40)

**Link identity** *(assumed)*:
The filesystem distinguishes a missing path from a missing target. It resolves live links and returns the target text of dangling links. No parent changes, chains, cycles or junctions enter the check. → [`programs.ts:145-163`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/programs.ts#L145-L163)

**Command selection** *(assumed)*:
The [Copilot definition](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L461-L472) selects cmd on Windows. The model uses only the percent flag. Tests simulate Windows on Linux. No test here runs cmd.exe or checks variable expansion. → [`status-line.ts:56-65`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L56-L65)

**Consent and persistence** *(assumed)*:
An interactive answer is yes. The reread sees the same settings. No live record or saved command intervenes. A saved record persists before the next write. → [`status-line.ts:171-248`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L171-L248)

**OpenCode files** *(assumed)*:
No `.jsonc` alternative exists. Each valid list represents only whether the exact URL occurs. The model does not check formatting, unrelated values or duplicate entries. → [`agents.ts:298-347`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/agents.ts#L298-L347)

**File operations** *(assumed)*:
Each write succeeds separately at the resolved path. Failure during a write and changes between checking and writing lie outside the model. → [`json-file.ts:5-42`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/json-file.ts#L5-L42)

**Trace comparison** *(assumed)*:
The [recorder](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/crosscheck/replay.mjs#L44-L126) maps synthetic files and actual replies to the same categories. Replay compares input and output, not every internal read or write. It checks at most eight modeled transitions before return. → [`TraceEligibility.tla:5-20`](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/StatusLineEligibility/crosscheck/TraceEligibility.tla#L5-L20)

</details>
