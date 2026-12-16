Status: draft

# `offerStatusLine` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `setup`, `statusLine`, `OpenCode`, `TLA+` |

# Summary

- **What it does:** Offers a status line or renews one that belongs to this profile.
- **Entrypoints:**
  - `pdd-kit setup` → `offerStatusLine`: Offers a status line or renews one that belongs to this profile.

[Module](__plan__.md) · [Research](../../../../research/packages/setup/status-line/offer-status-line.md) · [Proof strategy](../../../../research/packages/setup/status-line/offer-status-line.md#proof-strategy) · [Source](../../../../packages/setup/src/status-line.ts)

[Status line eligibility scope and limits](../../../../research/packages/setup/settings-eligibility.md) · [Status line setup and removal scope and limits](../../../../research/packages/setup/status-line/profile-ownership.md) · [StatusLine correspondence](../../../../research/packages/setup/status-line/settings-ownership-model.md) · [StatusLineEligibility correspondence](../../../../research/packages/setup/settings-checks-model.md)

**Conditions and security:** An unusable command or a dangling settings link cannot authorize an edit. A saved setting belongs to the profile that accepted it. A new saved command must not be overwritten.

Related operations: [`OpenCode.install`](../agents/install-opencode.md), [`restoreStatusLine`](restore-status-line.md).

## Decisions

[Review: Status line eligibility](../../../../research/packages/setup/settings-eligibility.md#intent-review).

[Review: Status line setup and removal](../../../../research/packages/setup/status-line/profile-ownership.md#intent-review).

# Entrypoints

## 1. `pdd-kit setup` → [`offerStatusLine`](https://github.com/githubnext/pdd-kit/blob/ccee0db54547744c5dcc2efa3dad65ccfad34a24/packages/setup/src/status-line.ts#L164-L249)

- **Description:** Offers a status line or renews one that belongs to this profile.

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

[`StatusLineSpec.tla:4-62`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L4-L62)

```tla
\* An offer for another pdd-kit command finds the line setup itself wrote, in the file its live record names.
OwnedChange ==
    /\ req.mode # "restore" /\ initial.rec.kind = "live" /\ initial.rec.file = req.file
    /\ initial[req.file].line = initial.rec.wrote /\ initial.rec.wrote # req.cmd

SavedIntact == initial.saved = (IF initial.rec.original THEN "mine" ELSE "missing")
Renewing == OwnedChange /\ req.mode # "no" /\ SavedIntact /\ ~req.dry

\* Setup skips the prompt for a saved command or another profile's record and keeps any command that appears during the prompt.
KeepsOwner ==
    req.mode # "restore" =>
    /\ (initial.saved # "missing" \/ (initial.rec.kind = "live" /\ initial.rec.file # req.file))
       => ~asked /\ IF Renewing THEN disk.saved = initial.saved ELSE disk = initial
    /\ entry.saved # "missing" => IF Renewing THEN disk.saved = entry.saved ELSE disk = entry

\* Setup needs a real yes to install. It records the previous setting before writing and keeps a live record on refusal.
Consent ==
    req.mode # "restore" /\ ~Renewing =>
    LET line == entry[req.file].line
        yes == ~req.dry /\ (req.mode = "yes" \/ (asked /\ req.mode = "askYes"))
        prior == IF line = "missing" THEN "empty" ELSE line
        offered == initial[req.file].line
        already == line = req.cmd \/ (line = "padded1" /\ req.cmd = "kit1")
        eligible == ~OwnedChange /\ ~already /\ line # "bad" /\ entry.saved = "missing" /\
                    (entry.rec.kind # "live" \/ entry.rec.file = req.file) /\
                    prior = (IF offered = "missing" THEN "empty" ELSE offered)
        personal == line = "mine"
    IN /\ req.dry \/ req.mode = "no" => ~asked /\ disk = initial
       /\ phase = "offered" /\ already /\ offered = line => ~asked /\ result = "set" /\ disk = initial
       /\ ~yes => /\ disk.A = entry.A /\ disk.B = entry.B /\ disk.saved = entry.saved
                   /\ (disk.rec # entry.rec => asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ disk.rec.kind = "declined")
       /\ phase = "write" => disk.A = entry.A /\ disk.B = entry.B
       /\ phase = "write" \/ (phase = "offered" /\ result = "added") =>
            /\ yes /\ eligible /\ disk.rec.kind = "live" /\ disk.rec.file = req.file
            /\ disk.rec.created = (line = "missing") /\ disk.rec.before = prior
            /\ disk.rec.wrote = req.cmd /\ disk.rec.written = [line |-> req.cmd, extra |-> FALSE]
            /\ disk.rec.original = personal
            /\ disk.saved = IF personal THEN "mine" ELSE "missing"
       /\ phase = "offered" =>
            /\ (result = "added" <=> yes /\ eligible)
            /\ IF result = "added" THEN disk[req.file].line = req.cmd
               ELSE IF asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ entry.saved = "missing"
                    THEN disk.rec.kind = "declined" ELSE disk = entry

\* Setup renews its own line without asking and keeps the earlier setting. The saved command must match the record, including when setup saved none.
Renew ==
    LET target == [initial[req.file] EXCEPT !.line = req.cmd]
        updated == [initial EXCEPT !.rec.wrote = req.cmd, !.rec.written = target]
    IN /\ phase = "offered" => (result = "renewed" <=> Renewing)
       /\ phase = "renew" => OwnedChange /\ req.mode # "no"
       /\ phase \in {"renewRecord", "renewWrite"} => Renewing
       /\ OwnedChange =>
           /\ ~asked
           /\ IF Renewing
              THEN disk = CASE phase = "renewWrite" -> updated
                            [] phase = "offered" -> [updated EXCEPT ![req.file] = target]
                            [] OTHER -> initial
              ELSE /\ disk = initial
                   /\ phase = "offered" => result = IF req.mode = "no" THEN "declined" ELSE IF ~SavedIntact THEN "saved" ELSE "dry"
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

<details>
<summary>Setup skips the prompt for a saved command or another profile's record and keeps any command that appears during the prompt.</summary>

```mermaid
flowchart LR
    a["Setup manages A: saved command echo sky"] --> b["Offer for B: different settings file, no question"] --> c["B stays empty. A keeps its record and saved command."]
    classDef profile fill:#e5eef9,color:#173b6a,stroke:#173b6a
    class a,b,c profile
```

**Caption:** The blue boxes follow an offer for profile B. B stays empty and A keeps its record and saved command, `echo sky`.

**Formal model**

[`StatusLineSpec.tla:4-62`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L4-L62)

```tla
\* An offer for another pdd-kit command finds the line setup itself wrote, in the file its live record names.
OwnedChange ==
    /\ req.mode # "restore" /\ initial.rec.kind = "live" /\ initial.rec.file = req.file
    /\ initial[req.file].line = initial.rec.wrote /\ initial.rec.wrote # req.cmd

SavedIntact == initial.saved = (IF initial.rec.original THEN "mine" ELSE "missing")
Renewing == OwnedChange /\ req.mode # "no" /\ SavedIntact /\ ~req.dry

\* Setup skips the prompt for a saved command or another profile's record and keeps any command that appears during the prompt.
KeepsOwner ==
    req.mode # "restore" =>
    /\ (initial.saved # "missing" \/ (initial.rec.kind = "live" /\ initial.rec.file # req.file))
       => ~asked /\ IF Renewing THEN disk.saved = initial.saved ELSE disk = initial
    /\ entry.saved # "missing" => IF Renewing THEN disk.saved = entry.saved ELSE disk = entry

Consent ==
    req.mode # "restore" /\ ~Renewing =>
    LET line == entry[req.file].line
        yes == ~req.dry /\ (req.mode = "yes" \/ (asked /\ req.mode = "askYes"))
        prior == IF line = "missing" THEN "empty" ELSE line
        offered == initial[req.file].line
        already == line = req.cmd \/ (line = "padded1" /\ req.cmd = "kit1")
        eligible == ~OwnedChange /\ ~already /\ line # "bad" /\ entry.saved = "missing" /\
                    (entry.rec.kind # "live" \/ entry.rec.file = req.file) /\
                    prior = (IF offered = "missing" THEN "empty" ELSE offered)
        personal == line = "mine"
    IN /\ req.dry \/ req.mode = "no" => ~asked /\ disk = initial
       /\ phase = "offered" /\ already /\ offered = line => ~asked /\ result = "set" /\ disk = initial
       /\ ~yes => /\ disk.A = entry.A /\ disk.B = entry.B /\ disk.saved = entry.saved
                   /\ (disk.rec # entry.rec => asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ disk.rec.kind = "declined")
       /\ phase = "write" => disk.A = entry.A /\ disk.B = entry.B
       /\ phase = "write" \/ (phase = "offered" /\ result = "added") =>
            /\ yes /\ eligible /\ disk.rec.kind = "live" /\ disk.rec.file = req.file
            /\ disk.rec.created = (line = "missing") /\ disk.rec.before = prior
            /\ disk.rec.wrote = req.cmd /\ disk.rec.written = [line |-> req.cmd, extra |-> FALSE]
            /\ disk.rec.original = personal
            /\ disk.saved = IF personal THEN "mine" ELSE "missing"
       /\ phase = "offered" =>
            /\ (result = "added" <=> yes /\ eligible)
            /\ IF result = "added" THEN disk[req.file].line = req.cmd
               ELSE IF asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ entry.saved = "missing"
                    THEN disk.rec.kind = "declined" ELSE disk = entry

Renew ==
    LET target == [initial[req.file] EXCEPT !.line = req.cmd]
        updated == [initial EXCEPT !.rec.wrote = req.cmd, !.rec.written = target]
    IN /\ phase = "offered" => (result = "renewed" <=> Renewing)
       /\ phase = "renew" => OwnedChange /\ req.mode # "no"
       /\ phase \in {"renewRecord", "renewWrite"} => Renewing
       /\ OwnedChange =>
           /\ ~asked
           /\ IF Renewing
              THEN disk = CASE phase = "renewWrite" -> updated
                            [] phase = "offered" -> [updated EXCEPT ![req.file] = target]
                            [] OTHER -> initial
              ELSE /\ disk = initial
                   /\ phase = "offered" => result = IF req.mode = "no" THEN "declined" ELSE IF ~SavedIntact THEN "saved" ELSE "dry"
```

**Tests**

<details>
<summary>Scenario: profile B cannot replace A's record by declining</summary>

```gherkin
@test @checked @SpotOtherProfile
Scenario: profile B cannot replace A's record by declining
  Given A has the saved command echo sky and B has no settings
  And the person would answer no
  When setup offers B a line outside a dry run
  Then setup reports the other profile without asking
  And B stays empty and A keeps its record and command
```

</details>

<details>
<summary>Scenario: asking B or changing anything would be wrong</summary>

```gherkin
@test @refuted @RefutedOtherProfile
Scenario: asking B or changing anything would be wrong
  Given A has the saved command echo sky and B has no settings
  And the person would answer no outside a dry run
  When a claim says setup asks B or changes the files or record
  Then TLC finds a second offer with neither effect
```

</details>

<details>
<summary>Scenario: copying A's setting to B does not transfer ownership</summary>

```gherkin
@test @checked @SpotCopiedProfile
Scenario: copying A's setting to B does not transfer ownership
  Given setup manages A and B has a copy of A's kit1 setting
  When setup runs for kit2 in B with --status-line yes outside a dry run
  Then setup reports the other profile without asking
  And both profiles, the saved command and the record stay unchanged
```

</details>

<details>
<summary>Scenario: the same setting in another profile cannot authorize renewal</summary>

```gherkin
@test @refuted @RefutedCopiedProfile
Scenario: the same setting in another profile cannot authorize renewal
  Given B has a copy of the kit1 setting that setup wrote in A
  When a claim says an explicit yes for kit2 in B renews the line
  Then TLC finds an offer that reports the other profile instead
```

</details>

<details>
<summary>Scenario: a record alone protects A</summary>

```gherkin
@test @checked @RejectsProfileWrite
Scenario: a record alone protects A
  Given setup manages A and has no saved command
  And B does not already have the requested command, kit2
  When an example adds kit2 to B after an explicit yes
  Then the rule rejects that write
```

</details>

<details>
<summary>Scenario: a saved command blocks a retry after manual clearing</summary>

```gherkin
@test @checked @SpotSavedCommand
Scenario: a saved command blocks a retry after manual clearing
  Given A now holds empty settings but echo sky remains saved
  When setup retries with --status-line yes outside a dry run
  Then it reports the saved command and leaves everything unchanged
```

</details>

<details>
<summary>Scenario: an explicit yes cannot reuse the stale command</summary>

```gherkin
@test @refuted @RefutedSavedCommand
Scenario: an explicit yes cannot reuse the stale command
  Given A has empty settings and echo sky remains saved
  When a claim says another yes installs the line
  Then TLC finds a retry that reports the saved command instead
```

</details>

<details>
<summary>Scenario: a saved command appears during the prompt</summary>

```gherkin
@integration @passed
Scenario: a saved command appears during the prompt
  Given Claude has either a personal command or no status line
  When another writer saves echo other during the question and the person says yes
  Then setup reports the saved command and neither replaces it nor installs a line that would run it
```

</details>

<details>
<summary>Scenario: another profile acquires the restore record during the prompt</summary>

```gherkin
@integration @passed
Scenario: another profile acquires the restore record during the prompt
  Given setup is waiting for an answer in profile A
  When another setup installs the line in B before A answers yes or no
  Then A remains empty and B keeps its record through the first setup's final save
  And uninstall removes the settings file setup made for B
```

</details>

<details>
<summary>Scenario: two actual Claude profiles share one restore record</summary>

```gherkin
@integration @passed
Scenario: two actual Claude profiles share one restore record
  Given setup installed its line over echo old-line in Claude profile A
  When setup runs with yes and then interactively in empty profile B
  Then it asks nothing in B and leaves B empty
  And uninstall restores A byte for byte and removes the saved command
```

</details>

<details>
<summary>Scenario: clearing the setting does not reinstall the saved command</summary>

```gherkin
@integration @passed
Scenario: clearing the setting does not reinstall the saved command
  Given the person removes statusLine after setup saved echo old-line
  When setup retries with yes and uninstall follows
  Then the settings remain empty and uninstall removes the saved command
```

</details>

</details>

<details>
<summary>Setup needs a real yes to install. It records the previous setting before writing and keeps a live record on refusal.</summary>

```mermaid
flowchart LR
  ask["A has no settings file"] --> answer{"Yes outside a dry run?"}
  answer -- no --> keep["No settings write"]
  answer -- yes --> same{"Same profile, record and setting, and no saved command?"}
  same -- no --> keep
  same -- yes --> record["Record the current settings state"] --> write["Write kit1"]
```

**Caption:** A yes applies to the offered setting. If only unrelated settings appeared, setup preserves them and records that it did not create the file.

**Formal model**

[`StatusLineSpec.tla:4-62`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L4-L62)

```tla
\* An offer for another pdd-kit command finds the line setup itself wrote, in the file its live record names.
OwnedChange ==
    /\ req.mode # "restore" /\ initial.rec.kind = "live" /\ initial.rec.file = req.file
    /\ initial[req.file].line = initial.rec.wrote /\ initial.rec.wrote # req.cmd

SavedIntact == initial.saved = (IF initial.rec.original THEN "mine" ELSE "missing")
Renewing == OwnedChange /\ req.mode # "no" /\ SavedIntact /\ ~req.dry

KeepsOwner ==
    req.mode # "restore" =>
    /\ (initial.saved # "missing" \/ (initial.rec.kind = "live" /\ initial.rec.file # req.file))
       => ~asked /\ IF Renewing THEN disk.saved = initial.saved ELSE disk = initial
    /\ entry.saved # "missing" => IF Renewing THEN disk.saved = entry.saved ELSE disk = entry

\* Setup needs a real yes to install. It records the previous setting before writing and keeps a live record on refusal.
Consent ==
    req.mode # "restore" /\ ~Renewing =>
    LET line == entry[req.file].line
        yes == ~req.dry /\ (req.mode = "yes" \/ (asked /\ req.mode = "askYes"))
        prior == IF line = "missing" THEN "empty" ELSE line
        offered == initial[req.file].line
        already == line = req.cmd \/ (line = "padded1" /\ req.cmd = "kit1")
        eligible == ~OwnedChange /\ ~already /\ line # "bad" /\ entry.saved = "missing" /\
                    (entry.rec.kind # "live" \/ entry.rec.file = req.file) /\
                    prior = (IF offered = "missing" THEN "empty" ELSE offered)
        personal == line = "mine"
    IN /\ req.dry \/ req.mode = "no" => ~asked /\ disk = initial
       /\ phase = "offered" /\ already /\ offered = line => ~asked /\ result = "set" /\ disk = initial
       /\ ~yes => /\ disk.A = entry.A /\ disk.B = entry.B /\ disk.saved = entry.saved
                   /\ (disk.rec # entry.rec => asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ disk.rec.kind = "declined")
       /\ phase = "write" => disk.A = entry.A /\ disk.B = entry.B
       /\ phase = "write" \/ (phase = "offered" /\ result = "added") =>
            /\ yes /\ eligible /\ disk.rec.kind = "live" /\ disk.rec.file = req.file
            /\ disk.rec.created = (line = "missing") /\ disk.rec.before = prior
            /\ disk.rec.wrote = req.cmd /\ disk.rec.written = [line |-> req.cmd, extra |-> FALSE]
            /\ disk.rec.original = personal
            /\ disk.saved = IF personal THEN "mine" ELSE "missing"
       /\ phase = "offered" =>
            /\ (result = "added" <=> yes /\ eligible)
            /\ IF result = "added" THEN disk[req.file].line = req.cmd
               ELSE IF asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ entry.saved = "missing"
                    THEN disk.rec.kind = "declined" ELSE disk = entry

Renew ==
    LET target == [initial[req.file] EXCEPT !.line = req.cmd]
        updated == [initial EXCEPT !.rec.wrote = req.cmd, !.rec.written = target]
    IN /\ phase = "offered" => (result = "renewed" <=> Renewing)
       /\ phase = "renew" => OwnedChange /\ req.mode # "no"
       /\ phase \in {"renewRecord", "renewWrite"} => Renewing
       /\ OwnedChange =>
           /\ ~asked
           /\ IF Renewing
              THEN disk = CASE phase = "renewWrite" -> updated
                            [] phase = "offered" -> [updated EXCEPT ![req.file] = target]
                            [] OTHER -> initial
              ELSE /\ disk = initial
                   /\ phase = "offered" => result = IF req.mode = "no" THEN "declined" ELSE IF ~SavedIntact THEN "saved" ELSE "dry"
```

**Tests**

<details>
<summary>Scenario: a no keeps the live record</summary>

```gherkin
@test @checked @SpotLiveDecline
Scenario: a no keeps the live record
  Given setup created A and someone cleared the setting with no saved command
  When setup retries interactively outside a dry run and the person would answer no
  Then setup asks and reports the refusal
  And it keeps the live record and files
```

</details>

<details>
<summary>Scenario: a new refusal cannot erase the old record</summary>

```gherkin
@test @refuted @RefutedLiveDecline
Scenario: a new refusal cannot erase the old record
  Given A has empty settings and a live record without a saved command
  When a claim says an interactive no replaces that record with declined
  Then TLC finds that the live record remains
```

</details>

<details>
<summary>Scenario: yes overrides an earlier refusal</summary>

```gherkin
@test @checked @SpotOverride
Scenario: yes overrides an earlier refusal
  Given the record says declined and no settings or saved file exists
  When the person passes yes outside a dry run
  Then setup creates A with kit1 and records that it created A without asking
```

</details>

<details>
<summary>Scenario: an earlier refusal does not prevent an explicit yes</summary>

```gherkin
@test @refuted @RefutedOverride
Scenario: an earlier refusal does not prevent an explicit yes
  Given A has only a remembered no
  When a claim says A stays missing after an explicit yes
  Then TLC finds that setup creates A
```

</details>

<details>
<summary>Scenario: writing before an answer fails the consent rule</summary>

```gherkin
@test @checked @RejectsEarlyInstall
Scenario: writing before an answer fails the consent rule
  Given A is absent and setup is asking for consent
  When an example installs kit1 before a no
  Then the rule rejects that write
```

</details>

<details>
<summary>Scenario: the settings must still be unchanged just before the write</summary>

```gherkin
@test @checked @RejectsPrematureWrite
Scenario: the settings must still be unchanged just before the write
  Given setup recorded kit1 for a missing profile A after a yes
  And the next step writes the settings
  When an example already shows kit1 in A at this point
  Then the consent rule rejects the early change
```

</details>

<details>
<summary>Scenario: the first installation needs a new record with the file hash</summary>

```gherkin
@test @checked @RejectsIncompleteRecord
Scenario: the first installation needs a new record with the file hash
  Given the first offer reports that setup added kit1 to A
  When one example keeps the previous record instead
  And another records the file as missing instead of recording its new hash
  Then the consent rule rejects both records
```

</details>

<details>
<summary>Scenario: losing the previous command fails the consent rule</summary>

```gherkin
@test @checked @RejectsLostCommand
Scenario: losing the previous command fails the consent rule
  Given A has echo sky
  When a proposed installation reaches the settings write without saving echo sky
  Then the rule rejects that state
```

</details>

<details>
<summary>Scenario: skipping an eligible install fails the consent rule</summary>

```gherkin
@test @checked @RejectsSkippedInstall
Scenario: skipping an eligible install fails the consent rule
  Given A can accept kit1 and setup has consent
  When an example instead returns declined without changes
  Then the rule rejects that result
```

</details>

<details>
<summary>Scenario: a terminal refusal suppresses the next question</summary>

```gherkin
@integration @passed
Scenario: a terminal refusal suppresses the next question
  Given two fresh Claude profiles in separate homes
  When one person answers y and another answers n
  Then setup adds a line only in the first home
  And setup skips the next question in the second home and leaves its settings absent
  And an explicit yes later adds the command there
```

</details>

<details>
<summary>Scenario: no terminal and no option leave settings alone</summary>

```gherkin
@integration @passed
Scenario: no terminal and no option leave settings alone
  Given Claude, Copilot and Droid have no settings
  When setup runs without a terminal or an option
  Then setup creates no status lines and tells the person how to add them
```

</details>

<details>
<summary>Scenario: the no flag suppresses the question</summary>

```gherkin
@integration @passed
Scenario: the no flag suppresses the question
  Given a terminal with y ready to answer
  When setup receives --status-line no
  Then setup asks no question and creates no Claude settings
```

</details>

<details>
<summary>Scenario: the caller rejects an invalid option</summary>

```gherkin
@integration @passed
Scenario: the caller rejects an invalid option
  Given a Claude profile
  When the command receives --status-line maybe
  Then the command rejects maybe and names yes and no
```

</details>

<details>
<summary>Scenario: a dry run describes the change without printing the old command</summary>

```gherkin
@integration @passed
Scenario: a dry run describes the change without printing the old command
  Given Claude has a private command
  When setup receives --dry-run --status-line yes
  Then setup describes the proposed line without printing the private command or writing it
```

</details>

<details>
<summary>Scenario: the record and saved command have private permissions</summary>

```gherkin
@integration @passed
Scenario: the record and saved command have private permissions
  Given Claude has a private command and setup has a previous record
  When setup saves the command
  Then the saved command and setup.json have mode 0600
  And the new command folder has mode 0700
  And the settings files keep their permissions
  And setup prints no private token and leaves no temporary file beside Claude's settings
```

</details>

<details>
<summary>Scenario: an interactive no leaves setup.json usable</summary>

```gherkin
@integration @passed
Scenario: an interactive no leaves setup.json usable
  Given setup created Claude settings and someone cleared the setting
  When the next offer gets n
  Then the statusLine record in setup.json stays unchanged
```

</details>

<details>
<summary>Scenario: three agents accept new commands</summary>

```gherkin
@integration @passed
Scenario: three agents accept new commands
  Given Claude uses the opus model
  When setup receives --status-line yes
  Then Claude keeps opus and Claude, Copilot and Droid each get their own command
```

</details>

<details>
<summary>Scenario: profile options select the settings file</summary>

```gherkin
@integration @passed
Scenario: profile options select the settings file
  Given CLAUDE_CONFIG_DIR and COPILOT_HOME name custom folders
  When setup receives yes
  Then both custom settings files contain command lines
```

</details>

<details>
<summary>Scenario: the shell reads the quoted Droid path as one word</summary>

```gherkin
@integration @passed
Scenario: the shell reads the quoted Droid path as one word
  Given the home folder ends in it's home
  When setup writes Droid's command
  Then sh reads the executable path as one word
```

</details>

<details>
<summary>Scenario: setup keeps agent options while saving personal commands</summary>

```gherkin
@integration @passed
Scenario: setup keeps agent options while saving personal commands
  Given Claude has padding 2 and an interval of 3 and Droid has 2 rows
  And Copilot has padding 1 and a dark theme
  When setup adds its own command
  Then Claude and Copilot keep those options and Droid gets 3 rows
  And setup saves each agent's personal command separately
  And the next setup asks nothing, keeps the files and reports Droid's line already set
```

</details>

<details>
<summary>Scenario: invalid settings prevent an edit</summary>

```gherkin
@integration @passed
Scenario: invalid settings prevent an edit
  Given Claude has an array, Copilot a static line and Droid invalid JSON
  When setup receives yes
  Then setup reports each problem and leaves all three files alone
```

</details>

<details>
<summary>Scenario: setup edits the target of a working link</summary>

```gherkin
@integration @passed
Scenario: setup edits the target of a working link
  Given Claude settings link to an existing empty JSON object
  When setup adds the line
  Then the link remains and its target contains a command
```

</details>

<details>
<summary>Scenario: a dangling link is not a working link</summary>

```gherkin
@integration @passed
Scenario: a dangling link is not a working link
  Given Claude's settings and OpenCode's tui.json are links to absent files
  When setup runs with --status-line yes
  Then both rows fail and name the absent target
  And each link stays and nothing is written through it
```

</details>

<details>
<summary>Scenario: Claude's simulated Windows command uses a bare path</summary>

```gherkin
@unit @passed
Scenario: Claude's simulated Windows command uses a bare path
  Given a Windows home ending in Ann Lee
  When setup constructs the default Claude command
  Then its path starts with ~/AppData/Local/
  And setup keeps a personal command if it finds one
  And setup declines a drive path containing a space and a quote outside that home
  And it accepts the bare path D:/tools/pdd-kit/bin/pdd-kit.cmd
```

</details>

<details>
<summary>Scenario: simulated Windows setup keeps a personal Droid command</summary>

```gherkin
@unit @passed
Scenario: simulated Windows setup keeps a personal Droid command
  Given Droid has mine.cmd on a simulated Windows machine
  When setup receives yes
  Then it keeps mine.cmd
  And for empty settings it double quotes Copilot's path and single quotes Droid's path
```

</details>

<details>
<summary>Scenario: a % in the path blocks Copilot's Windows command</summary>

```gherkin
@unit @passed
Scenario: a % in the path blocks Copilot's Windows command
  Given a simulated Windows pdd-kit path that contains %USERNAME%
  When setup receives yes for Copilot CLI
  Then it writes nothing and says that cmd.exe reads % as a variable even inside quotes
```

</details>

<details>
<summary>Scenario: PowerShell parses Claude's command on Windows</summary>

```gherkin
@integration @planned
Scenario: PowerShell parses Claude's command on Windows
  Given setup on Windows adds Claude's line with --status-line yes
  When PowerShell parses the command starting with ~/AppData/Local/pdd-kit/bin/pdd-kit.cmd
  Then the parser reports no errors and counts five command elements
```

</details>

<details>
<summary>Scenario: consent does not follow a redirected link</summary>

```gherkin
@integration @passed
Scenario: consent does not follow a redirected link
  Given two identical settings files or two empty profile folders
  When the settings link or profile folder link switches to the second target during the prompt
  Then a yes changes neither target and setup reports the change
```

</details>

<details>
<summary>Scenario: consent does not cover a new personal command</summary>

```gherkin
@integration @passed
Scenario: consent does not cover a new personal command
  Given Claude's settings have no status line
  When a personal command appears before the person says yes
  Then setup names the changed setting and leaves the command in place without saving or wrapping it
```

</details>

<details>
<summary>Scenario: unrelated edits survive a first yes</summary>

```gherkin
@integration @passed
Scenario: unrelated edits survive a first yes
  Given the linked profile folder has no settings file
  When the person saves the opus model during the prompt and says yes
  Then setup adds the line without changing the model
  And uninstall keeps the file with just the model
```

</details>

<details>
<summary>Scenario: the model accepts the observed offer results</summary>

```gherkin
@differential @passed
Scenario: the model accepts the observed offer results
  Given 200 generated Claude traces with seed 645, 300 with 9a1f and 150 with 4dd1
  And each run also includes the same 48 fixed cases
  When setup runs in temporary homes and the model follows the calls
  Then the model matches whether setup asked, its reply and the modeled files and record after each offer
  And V8 records 247 of 265 lines of status-line.ts in each replay, excluding blank lines and comments
```

</details>

</details>

<details>
<summary>Setup renews its own line without asking and keeps the earlier setting. The saved command must match the record, including when setup saved none.</summary>

```mermaid
flowchart LR
  found["A still has the exact kit1 setting setup recorded"] --> veto{"--status-line no?"}
  veto -- yes --> keep["Leave A, the record and the saved command alone"]
  veto -- no --> saved{"Did setup save a command?"}
  saved -- yes --> match{"Regular file with the recorded hash?"}
  saved -- no --> absent{"Saved command absent?"}
  match -- no --> keep
  absent -- no --> keep
  match -- yes --> dry{"Dry run?"}
  absent -- yes --> dry
  dry -- yes --> keep
  dry -- no --> record["Record kit2 and the new file hash"] --> write["Write kit2 and keep A's other settings"]
```

**Caption:** Setup asks nothing when switching A from `kit1` to `kit2`. If setup saved no command, the saved command path must still be empty.

**Formal model**

[`StatusLineSpec.tla:4-62`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L4-L62)

```tla
\* An offer for another pdd-kit command finds the line setup itself wrote, in the file its live record names.
OwnedChange ==
    /\ req.mode # "restore" /\ initial.rec.kind = "live" /\ initial.rec.file = req.file
    /\ initial[req.file].line = initial.rec.wrote /\ initial.rec.wrote # req.cmd

SavedIntact == initial.saved = (IF initial.rec.original THEN "mine" ELSE "missing")
Renewing == OwnedChange /\ req.mode # "no" /\ SavedIntact /\ ~req.dry

KeepsOwner ==
    req.mode # "restore" =>
    /\ (initial.saved # "missing" \/ (initial.rec.kind = "live" /\ initial.rec.file # req.file))
       => ~asked /\ IF Renewing THEN disk.saved = initial.saved ELSE disk = initial
    /\ entry.saved # "missing" => IF Renewing THEN disk.saved = entry.saved ELSE disk = entry

Consent ==
    req.mode # "restore" /\ ~Renewing =>
    LET line == entry[req.file].line
        yes == ~req.dry /\ (req.mode = "yes" \/ (asked /\ req.mode = "askYes"))
        prior == IF line = "missing" THEN "empty" ELSE line
        offered == initial[req.file].line
        already == line = req.cmd \/ (line = "padded1" /\ req.cmd = "kit1")
        eligible == ~OwnedChange /\ ~already /\ line # "bad" /\ entry.saved = "missing" /\
                    (entry.rec.kind # "live" \/ entry.rec.file = req.file) /\
                    prior = (IF offered = "missing" THEN "empty" ELSE offered)
        personal == line = "mine"
    IN /\ req.dry \/ req.mode = "no" => ~asked /\ disk = initial
       /\ phase = "offered" /\ already /\ offered = line => ~asked /\ result = "set" /\ disk = initial
       /\ ~yes => /\ disk.A = entry.A /\ disk.B = entry.B /\ disk.saved = entry.saved
                   /\ (disk.rec # entry.rec => asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ disk.rec.kind = "declined")
       /\ phase = "write" => disk.A = entry.A /\ disk.B = entry.B
       /\ phase = "write" \/ (phase = "offered" /\ result = "added") =>
            /\ yes /\ eligible /\ disk.rec.kind = "live" /\ disk.rec.file = req.file
            /\ disk.rec.created = (line = "missing") /\ disk.rec.before = prior
            /\ disk.rec.wrote = req.cmd /\ disk.rec.written = [line |-> req.cmd, extra |-> FALSE]
            /\ disk.rec.original = personal
            /\ disk.saved = IF personal THEN "mine" ELSE "missing"
       /\ phase = "offered" =>
            /\ (result = "added" <=> yes /\ eligible)
            /\ IF result = "added" THEN disk[req.file].line = req.cmd
               ELSE IF asked /\ req.mode = "askNo" /\ entry.rec.kind = "none" /\ entry.saved = "missing"
                    THEN disk.rec.kind = "declined" ELSE disk = entry

\* Setup renews its own line without asking and keeps the earlier setting. The saved command must match the record, including when setup saved none.
Renew ==
    LET target == [initial[req.file] EXCEPT !.line = req.cmd]
        updated == [initial EXCEPT !.rec.wrote = req.cmd, !.rec.written = target]
    IN /\ phase = "offered" => (result = "renewed" <=> Renewing)
       /\ phase = "renew" => OwnedChange /\ req.mode # "no"
       /\ phase \in {"renewRecord", "renewWrite"} => Renewing
       /\ OwnedChange =>
           /\ ~asked
           /\ IF Renewing
              THEN disk = CASE phase = "renewWrite" -> updated
                            [] phase = "offered" -> [updated EXCEPT ![req.file] = target]
                            [] OTHER -> initial
              ELSE /\ disk = initial
                   /\ phase = "offered" => result = IF req.mode = "no" THEN "declined" ELSE IF ~SavedIntact THEN "saved" ELSE "dry"
```

**Tests**

<details>
<summary>Scenario: a later setup from another path renews setup's own line</summary>

```gherkin
@test @checked @SpotRenewed
Scenario: a later setup from another path renews setup's own line
  Given A holds kit1, which the live record says setup wrote over echo sky
  And the saved command is unchanged
  When setup runs for kit2 without an option or a dry run
  And there is no terminal or the person would answer no
  Then setup asks nothing and writes kit2
  And echo sky stays saved
  And only the written setting and the settings file hash change in the record
```

</details>

<details>
<summary>Scenario: a renewal never records kit1 as the earlier setting</summary>

```gherkin
@test @refuted @RefutedRenewed
Scenario: a renewal never records kit1 as the earlier setting
  Given setup wrote kit1 over echo sky in A and the saved command still matches
  When a claim says renewal for kit2 records kit1 as the earlier setting
  Then TLC finds a run that keeps echo sky instead
```

</details>

<details>
<summary>Scenario: the no option stops a renewal</summary>

```gherkin
@test @checked @SpotNoRenewal
Scenario: the no option stops a renewal
  Given A holds kit1 over echo sky and the saved command still matches
  When setup runs for kit2 with --status-line no outside a dry run
  Then setup reports the refusal without asking
  And the settings, saved command and record stay unchanged
```

</details>

<details>
<summary>Scenario: the first yes does not override the no option</summary>

```gherkin
@test @refuted @RefutedNoRenewal
Scenario: the first yes does not override the no option
  Given A holds kit1 over echo sky and the saved command still matches
  When a claim says setup renews for kit2 despite --status-line no
  Then TLC finds that setup declines the renewal
```

</details>

<details>
<summary>Scenario: a dry run only previews the renewal</summary>

```gherkin
@test @checked @SpotDryRenewal
Scenario: a dry run only previews the renewal
  Given A holds kit1 over echo sky and the saved command still matches
  When setup previews kit2 with no terminal and no status line option
  Then setup reports a dry run without asking
  And the settings, saved command and record stay unchanged
```

</details>

<details>
<summary>Scenario: a preview cannot record kit2 as written</summary>

```gherkin
@test @refuted @RefutedDryRenewal
Scenario: a preview cannot record kit2 as written
  Given A holds kit1 over echo sky and the saved command still matches
  When a claim says a dry run without a terminal or option records kit2 as written
  Then TLC finds that the record still names kit1
```

</details>

<details>
<summary>Scenario: the saved command changed, disappeared or became a link</summary>

```gherkin
@test @checked @SpotChangedSaved
Scenario: the saved command changed, disappeared or became a link
  Given setup saved echo sky and wrote kit1 in A
  And the saved file changed, disappeared or became a link
  When setup runs for kit2 with --status-line yes, even on a dry run
  Then setup reports the saved command without asking
  And the settings, saved command and record stay as setup found them
```

</details>

<details>
<summary>Scenario: a yes cannot authorize a changed saved command</summary>

```gherkin
@test @refuted @RefutedChangedSaved
Scenario: a yes cannot authorize a changed saved command
  Given A holds kit1 and the file where setup saved echo sky has changed
  When a claim says an explicit yes renews the line for kit2 outside a dry run
  Then TLC finds a run that reports the saved command instead
```

</details>

<details>
<summary>Scenario: a saved command appears before renewal</summary>

```gherkin
@test @checked @SpotUnexpectedSaved
Scenario: a saved command appears before renewal
  Given setup wrote kit1 in A without saving a command
  And a command file appeared before the next offer
  When setup runs for kit2 with --status-line yes outside a dry run
  Then setup reports the saved command without asking
  And both profiles, the new command and the record stay unchanged
```

</details>

<details>
<summary>Scenario: a command that setup did not save blocks the write</summary>

```gherkin
@test @refuted @RefutedUnexpectedSaved
Scenario: a command that setup did not save blocks the write
  Given setup recorded no saved command for kit1 and a command file appeared before the next offer
  When a claim says an explicit yes for kit2 replaces kit1 in A
  Then TLC finds that A still holds kit1
```

</details>

<details>
<summary>Scenario: a change to padding prevents automatic renewal</summary>

```gherkin
@test @checked @SpotEditedOptions
Scenario: a change to padding prevents automatic renewal
  Given A still runs kit1 but the person changed its padding to 7
  When setup runs for kit2 outside a dry run without a terminal or option
  Then setup skips the offer without asking
  And the settings, saved command and record stay unchanged
```

</details>

<details>
<summary>Scenario: the command alone cannot identify setup's setting</summary>

```gherkin
@test @refuted @RefutedEditedOptions
Scenario: the command alone cannot identify setup's setting
  Given A still runs kit1 but the person changed its padding
  When a claim says setup renews for kit2 with no terminal or option
  Then TLC finds an offer that skips the change
```

</details>

<details>
<summary>Scenario: reporting a renewal without meeting its conditions fails the rule</summary>

```gherkin
@test @checked @RejectsFalseRenewal
Scenario: reporting a renewal without meeting its conditions fails the rule
  Given an offer meets any one of these conditions
    | Reason the offer cannot renew the line                       |
    | It is a dry run or uses --status-line no                     |
    | The live record is missing or names another profile          |
    | The full setting differs from the one setup recorded         |
    | The recorded command already matches the requested command   |
    | The saved file changed, appeared unexpectedly or is a link   |
    | Setup recorded a saved command but its file disappeared      |
  When an example changes only the reply to say setup renewed the line
  Then the rule rejects that reply
```

</details>

<details>
<summary>Scenario: forgetting the saved command fails the renewal rule</summary>

```gherkin
@test @checked @RejectsLostOriginal
Scenario: forgetting the saved command fails the renewal rule
  Given setup renewed kit1 for kit2 over the saved command echo sky
  When an example drops the saved command hash from the record
  Then the rule rejects that record
```

</details>

<details>
<summary>Scenario: the record must have the new hash before the settings write</summary>

```gherkin
@test @checked @RejectsStaleFingerprint
Scenario: the record must have the new hash before the settings write
  Given setup has recorded kit2 and is about to write the settings file
  When an example keeps the file hash from kit1 in the record
  Then the rule rejects that record
```

</details>

<details>
<summary>Scenario: a second pdd-kit path renews the line, and uninstall still restores the person's command</summary>

```gherkin
@unit @passed
Scenario: a second pdd-kit path renews the line, and uninstall still restores the person's command
  Given Claude's settings ran echo old-line with padding 2 before setup added its line for /first/pdd-kit
  When setup runs for /second/pdd-kit with no terminal, after a dry run that writes nothing
  Then the line runs /second/pdd-kit with padding 2
  And the record's settings path, creation flag, earlier setting and saved command hash carry over
  And setup keeps the saved file unchanged without printing the person's command
  And uninstall puts back echo old-line byte for byte and removes the saved command
```

</details>

<details>
<summary>Scenario: a changed saved command blocks a renewal</summary>

```gherkin
@unit @passed
Scenario: a changed saved command blocks a renewal
  Given setup saved echo old-line, and the saved file now runs echo something-else
  When setup runs for /second/pdd-kit with yes
  Then it names the changed saved command and leaves the settings as they were
```

</details>

<details>
<summary>Scenario: setup leaves an unexpected Claude command alone</summary>

```gherkin
@unit @passed
Scenario: setup leaves an unexpected Claude command alone
  Given setup created Claude's settings without saving a command
  And someone then saved echo other in statusline/claude.json
  When setup runs from another path with --status-line yes
  Then the call succeeds without changing the settings bytes or the record
  And the saved command remains echo other
```

</details>

<details>
<summary>Scenario: the replay checks the entire record after renewal</summary>

```gherkin
@differential @passed
Scenario: the replay checks the entire record after renewal
  Given the 48 fixed Claude cases include a renewal over echo sky with padding 2 and an interval of 3
  When setup renews the line for kit2
  Then the saved command still matches
  And only the command in the written setting and the settings file hash change in the record
  And the hash matches the new file and the stored record matches the one in memory
```

</details>

</details>

# Glossary

[Glossary](../eligibility-glossary.md)

[Glossary](glossary.md)
