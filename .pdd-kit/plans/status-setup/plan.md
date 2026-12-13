# Status line setup and removal Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `setup`, `uninstall`, `statusLine`, `TLA+` |

# Summary

- **What it does:** Setup can update its own status line for a new PDD Kit path without asking again. An unexpected saved command blocks the update. Uninstall can still restore the person's earlier setting without losing other keys added before the update.
- **Entrypoints:**
  - `pdd-kit setup` → `offerStatusLine`: Setup offers one agent a status line and keeps the earlier setting for uninstall when it renews its own line.
  - `pdd-kit uninstall` → `restoreStatusLine`: Uninstall checks the listed record and settings path before restoring the earlier setting or keeping a later edit.

# Entrypoints

## 1. `pdd-kit setup` → [`offerStatusLine`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L164-L277)

- **Description:** Setup offers one agent a status line and keeps the earlier setting for uninstall when it renews its own line.

### Formal Model

<details>
<summary>Formal model</summary>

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
<summary>Setup skips the prompt for a saved command or another profile's record and keeps any command that appears during the prompt.</summary>

![Setup keeps profile A's command when it sees profile B](plan.assets/profiles.svg)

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

## 2. `pdd-kit uninstall` → [`restoreStatusLine`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L305-L356)

- **Description:** Uninstall checks the listed record and settings path before restoring the earlier setting or keeping a later edit.

### Formal Model

<details>
<summary>Formal model</summary>

[`StatusLineSpec.tla:64-85`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L64-L85)

```tla
\* Uninstall changes nothing on a dry run, without a matching live record and path, or when it cannot read the settings.
Bound ==
    LET refusal == IF entry.rec.kind # "live" THEN "none" ELSE IF ~req.bound THEN "unbound"
                   ELSE IF entry[req.file].line = "bad" THEN "problem" ELSE ""
    IN req.mode = "restore" =>
       /\ req.dry \/ refusal # "" => disk = entry
       /\ phase = "restored" /\ refusal # "" => result = refusal

\* With permission, uninstall restores only matching settings and drops the record. It deletes a file it created only if the bytes match and no other settings remain.
Undo ==
    LET old == entry[req.file]
        r == entry.rec
        remove == r.created /\ ~old.extra /\ old = r.written
        nextLine == IF remove THEN "missing" ELSE r.before
        current == IF old.line = "missing" THEN "empty" ELSE old.line
    IN phase = "restored" /\ req.bound /\ r.kind = "live" /\ old.line # "bad" =>
       /\ result = IF current = r.wrote THEN (IF remove THEN "removed" ELSE "put")
                   ELSE IF current = r.before THEN "same" ELSE "changed"
       /\ ~req.dry =>
           /\ disk[req.file] = IF current = r.wrote THEN [old EXCEPT !.line = nextLine] ELSE old
           /\ disk.saved = IF r.original /\ entry.saved = "mine" THEN "missing" ELSE entry.saved
           /\ disk.rec.kind = "none" /\ disk.B = entry.B
```

</details>

### Invariants

<details>
<summary>Uninstall changes nothing on a dry run, without a matching live record and path, or when it cannot read the settings.</summary>

```mermaid
flowchart LR
  listed["Listed target: claude.json"] --> record{"Does the live record still match?"}
  record -- No --> keep["Keep files and record"]
  record -- Yes --> target{"Still claude.json?"}
  target -- "No: other.json" --> keep
  target -- Yes --> read{"Can uninstall read the settings or confirm the file is absent?"}
  read -- No --> keep
  read -- Yes --> dry{"Dry run?"}
  dry -- Yes --> keep
  dry -- No --> restore["Check whether the setting still matches"]
```

**Caption:** Changing the target from `claude.json` to `other.json` blocks restoration even when both files have identical bytes.

**Formal model**

[`StatusLineSpec.tla:64-85`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L64-L85)

```tla
\* Uninstall changes nothing on a dry run, without a matching live record and path, or when it cannot read the settings.
Bound ==
    LET refusal == IF entry.rec.kind # "live" THEN "none" ELSE IF ~req.bound THEN "unbound"
                   ELSE IF entry[req.file].line = "bad" THEN "problem" ELSE ""
    IN req.mode = "restore" =>
       /\ req.dry \/ refusal # "" => disk = entry
       /\ phase = "restored" /\ refusal # "" => result = refusal

Undo ==
    LET old == entry[req.file]
        r == entry.rec
        remove == r.created /\ ~old.extra /\ old = r.written
        nextLine == IF remove THEN "missing" ELSE r.before
        current == IF old.line = "missing" THEN "empty" ELSE old.line
    IN phase = "restored" /\ req.bound /\ r.kind = "live" /\ old.line # "bad" =>
       /\ result = IF current = r.wrote THEN (IF remove THEN "removed" ELSE "put")
                   ELSE IF current = r.before THEN "same" ELSE "changed"
       /\ ~req.dry =>
           /\ disk[req.file] = IF current = r.wrote THEN [old EXCEPT !.line = nextLine] ELSE old
           /\ disk.saved = IF r.original /\ entry.saved = "mine" THEN "missing" ELSE entry.saved
           /\ disk.rec.kind = "none" /\ disk.B = entry.B
```

**Tests**

<details>
<summary>Scenario: a mismatched listing keeps the saved command</summary>

```gherkin
@test @checked @SpotListing
Scenario: a mismatched listing keeps the saved command
  Given A still has kit1 and echo sky remains saved
  When uninstall receives a mismatched listing outside a dry run
  Then uninstall reports the mismatch and keeps the files and record
```

</details>

<details>
<summary>Scenario: the wrong listing cannot authorize cleanup</summary>

```gherkin
@test @refuted @RefutedListing
Scenario: the wrong listing cannot authorize cleanup
  Given A has kit1 and the listing no longer matches
  When a claim says uninstall removes the saved echo sky command
  Then TLC finds that the command remains
```

</details>

<details>
<summary>Scenario: an example that removes an unlisted command fails</summary>

```gherkin
@test @checked @RejectsUnlistedRemoval
Scenario: an example that removes an unlisted command fails
  Given the listing no longer matches and echo sky remains saved
  When an example removes that saved file
  Then the rule rejects the removal
```

</details>

<details>
<summary>Scenario: uninstall cannot report a restore when the checks fail</summary>

```gherkin
@test @checked @RejectsFalseRestore
Scenario: uninstall cannot report a restore when the checks fail
  Given the listing does not match, the live record is absent or A contains invalid JSON
  When an example leaves everything unchanged but reports that uninstall put back the setting
  Then the listing and read checks reject that reply even on a dry run
```

</details>

<details>
<summary>Scenario: a listing from before renewal no longer matches</summary>

```gherkin
@differential @passed
Scenario: a listing from before renewal no longer matches
  Given one of the 48 fixed cases lists kit1 over the saved command echo sky
  And setup renews the line for kit2 after the person adds the night theme
  When uninstall uses the listing for kit1
  Then it reports a mismatch and keeps the settings, saved command and renewed record
```

</details>

<details>
<summary>Scenario: changing a link or record during confirmation stops restoration</summary>

```gherkin
@integration @passed
Scenario: changing a link or record during confirmation stops restoration
  Given Claude settings point to claude.json
  When the person redirects the link to other.json with identical bytes during confirmation
  Then uninstall keeps both files and reports a change
  And changing the recorded path during confirmation also prevents restoration
```

</details>

</details>

<details>
<summary>With permission, uninstall restores only matching settings and drops the record. It deletes a file it created only if the bytes match and no other settings remain.</summary>

```mermaid
flowchart TD
  match{"Does A still have the exact kit2 setting setup wrote?"} -- No --> keep["Leave A alone"]
  match -- Yes --> created{"Did setup create A?"}
  created -- Yes --> alone{"Is statusLine the only key now?"}
  alone -- Yes --> same{"Does A match the hash from renewal?"}
  same -- Yes --> remove["Remove A"]
  same -- No --> undo["Restore only the earlier setting"]
  alone -- No --> undo
  created -- No --> undo
  undo --> cleanup["Remove only the unchanged command setup saved, then drop the record"]
  keep --> cleanup
  remove --> cleanup
```

**Caption:** With permission, uninstall keeps a theme added before renewal even when A matches the new hash. A later change to the status line also survives.

**Formal model**

[`StatusLineSpec.tla:64-85`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L64-L85)

```tla
Bound ==
    LET refusal == IF entry.rec.kind # "live" THEN "none" ELSE IF ~req.bound THEN "unbound"
                   ELSE IF entry[req.file].line = "bad" THEN "problem" ELSE ""
    IN req.mode = "restore" =>
       /\ req.dry \/ refusal # "" => disk = entry
       /\ phase = "restored" /\ refusal # "" => result = refusal

\* With permission, uninstall restores only matching settings and drops the record. It deletes a file it created only if the bytes match and no other settings remain.
Undo ==
    LET old == entry[req.file]
        r == entry.rec
        remove == r.created /\ ~old.extra /\ old = r.written
        nextLine == IF remove THEN "missing" ELSE r.before
        current == IF old.line = "missing" THEN "empty" ELSE old.line
    IN phase = "restored" /\ req.bound /\ r.kind = "live" /\ old.line # "bad" =>
       /\ result = IF current = r.wrote THEN (IF remove THEN "removed" ELSE "put")
                   ELSE IF current = r.before THEN "same" ELSE "changed"
       /\ ~req.dry =>
           /\ disk[req.file] = IF current = r.wrote THEN [old EXCEPT !.line = nextLine] ELSE old
           /\ disk.saved = IF r.original /\ entry.saved = "mine" THEN "missing" ELSE entry.saved
           /\ disk.rec.kind = "none" /\ disk.B = entry.B
```

**Tests**

<details>
<summary>Scenario: an unrelated edit saves a created file</summary>

```gherkin
@test @checked @SpotCreated
Scenario: an unrelated edit saves a created file
  Given setup created A with kit1 and uninstall has permission
  When the person adds a theme before uninstall
  Then the theme remains without a status line
  And without the edit uninstall removes A
```

</details>

<details>
<summary>Scenario: creating a file does not authorize losing later edits</summary>

```gherkin
@test @refuted @RefutedCreated
Scenario: creating a file does not authorize losing later edits
  Given setup created A with kit1 and the person added a theme
  And uninstall has permission to restore the line
  When a claim says uninstall removes A
  Then TLC finds that A still exists
```

</details>

<details>
<summary>Scenario: a completed restore cannot keep the old record</summary>

```gherkin
@test @checked @RejectsRetainedRecord
Scenario: a completed restore cannot keep the old record
  Given A now runs echo night instead of kit1
  And uninstall has permission and finishes its work on A
  When an example keeps the old live record without changing the other results
  Then the restore rule rejects that record even though uninstall kept the edit
```

</details>

<details>
<summary>Scenario: losing the theme fails the restore rule</summary>

```gherkin
@test @checked @RejectsLostEdit
Scenario: losing the theme fails the restore rule
  Given setup created A and its recorded setting still matches kit1 or kit2
  And the person added a theme
  And uninstall has permission to restore the line
  When an example deletes the whole file instead
  Then the rule rejects the deletion
```

</details>

<details>
<summary>Scenario: changing the line does not protect an unchanged saved file</summary>

```gherkin
@test @checked @SpotEdited
Scenario: changing the line does not protect an unchanged saved file
  Given A now runs echo night and the saved command is still echo sky
  When uninstall has permission
  Then it reports the change and keeps echo night
  And it removes the saved command and drops the record
```

</details>

<details>
<summary>Scenario: a later personal command wins</summary>

```gherkin
@test @refuted @RefutedEdited
Scenario: a later personal command wins
  Given A now runs echo night and the saved command is still echo sky
  And uninstall has permission to restore the line
  When a claim says uninstall restores echo sky
  Then TLC finds that echo night remains
```

</details>

<details>
<summary>Scenario: uninstall after a renewal puts back the person's command</summary>

```gherkin
@test @checked @SpotTheirsAfterRenewal
Scenario: uninstall after a renewal puts back the person's command
  Given A holds kit2 after a renewal, and the record says echo sky was there before
  And the saved command is unchanged
  When uninstall has permission
  Then it restores echo sky and removes the saved command
```

</details>

<details>
<summary>Scenario: uninstall after a renewal does not restore kit1</summary>

```gherkin
@test @refuted @RefutedKitAfterRenewal
Scenario: uninstall after a renewal does not restore kit1
  Given A holds kit2 after renewal and echo sky is still saved
  And uninstall has permission to restore the line
  When a claim says uninstall restores kit1
  Then TLC finds a run that restores echo sky
```

</details>

<details>
<summary>Scenario: the theme was already present when setup renewed the line</summary>

```gherkin
@test @checked @SpotThemeAfterRenewal
Scenario: the theme was already present when setup renewed the line
  Given setup created A and the person added a theme before renewal for kit2
  And A still holds kit2
  When uninstall has permission
  Then it removes only the status line and leaves A on disk
  And the theme stays if present and stays absent if the person removed it after renewal
```

</details>

<details>
<summary>Scenario: a matching hash does not authorize deleting the theme</summary>

```gherkin
@test @refuted @RefutedThemeAfterRenewal
Scenario: a matching hash does not authorize deleting the theme
  Given setup created A and renewed it for kit2 after the person added a theme
  And A still matches the file that setup wrote on renewal
  And uninstall has permission to restore the line
  When a claim says uninstall deletes A
  Then TLC finds a run that keeps A with the theme
```

</details>

<details>
<summary>Scenario: Claude keeps the night theme added before renewal</summary>

```gherkin
@unit @passed
Scenario: Claude keeps the night theme added before renewal
  Given setup created Claude's settings file and the person then added the night theme
  When setup renews its line from another path without a terminal or option
  And uninstall restores the line using the new listing
  Then the file contains only the night theme
```

</details>

<details>
<summary>Scenario: a dry run keeps files and a real uninstall restores the fixtures</summary>

```gherkin
@integration @passed
Scenario: a dry run keeps files and a real uninstall restores the fixtures
  Given Claude had ~/bin/mine.sh and Copilot had a dark theme and Droid had no file
  When the person previews uninstall and then confirms
  Then the preview keeps the saved command and Droid file
  And uninstall restores the two original files byte for byte for this layout and removes Droid's file
  And uninstall removes the saved command, its empty folder and the status line record
```

</details>

<details>
<summary>Scenario: unrelated edits survive in old and new files</summary>

```gherkin
@integration @passed
Scenario: unrelated edits survive in old and new files
  Given Claude changes from opus to sonnet and Droid gains a trusted folder
  When uninstall restores mine.sh
  Then Claude keeps sonnet and Droid keeps the trusted folder
```

</details>

<details>
<summary>Scenario: both edited commands survive</summary>

```gherkin
@integration @passed
Scenario: both edited commands survive
  Given the person changes the line to theirs.sh and the saved command to edited.sh
  When uninstall runs
  Then it keeps both files and reports both changes
```

</details>

<details>
<summary>Scenario: a path in place of a hash does not authorize deletion</summary>

```gherkin
@integration @passed
Scenario: a path in place of a hash does not authorize deletion
  Given someone replaces the recorded hash with an object naming another file
  When uninstall runs
  Then the unrelated file survives and uninstall reports that it kept the saved command
  And Claude's setting again runs mine.sh
```

</details>

<details>
<summary>Scenario: the model accepts the observed restore results</summary>

```gherkin
@differential @passed
Scenario: the model accepts the observed restore results
  Given 200 generated Claude traces with seed 645, 300 with 9a1f and 150 with 4dd1
  And each run also includes the same 48 fixed cases
  When the real restore runs in temporary homes
  Then the model matches the reply classes, settings, saved commands and in-memory records
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Status lines

**Profile**:
A resolved settings path for one agent. A is the first path. B starts without a file and can receive a copy of A before the second offer.
_Avoid_: account

**Setting**:
The whole `statusLine` value in a **profile**, including its options. `mine` means `echo sky` and `theirs` means `echo night`. `kit1` and `kit2` use different PDD Kit paths. `padded1` and `padded2` keep those commands but change the padding to 7 in the [replay](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L72-L106).
_Avoid_: entire file

**Restore record**:
One [record per agent](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/machine.ts#L27-L53) with the path, creation flag (`created`), earlier **setting** (`before`), last written setting (`wrote`) and hashes. `live` means this record exists. `declined` remembers a no instead. `none` means setup has neither.
_Avoid_: backup

**Renewal**:
Setup's update of its own **setting** for a PDD Kit command at another path. Setup keeps the **restore record**'s path, `created`, `before` and `original`, even when the settings file now has other keys.
_Avoid_: second install

**Saved command**:
A separate file for a personal command such as `echo sky`. The record holds its hash in `original` only if setup saved one. The model uses a yes or no for `original`.
_Avoid_: saved settings

**File hash (`written`)**:
The SHA-256 hash of the entire settings file that setup last wrote. The model uses the **file** value instead of the hash.
_Avoid_: hash of the command

**Permission**:
A restore outside a dry run with a matching listing and no settings read error. The listing binds the serialized live **restore record** and the path as it resolves now. A missing file counts as no setting.
_Avoid_: operating system permission

**Request (`req`)**:
One offer or restore for a **profile** (`file`). `cmd` names the requested command. `mode` distinguishes the [options and the case with no terminal or option](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L528-L550) (`yes`, `no`, `skip`), possible answers (`askYes`, `askNo`) and `restore`. `dry` marks a preview and `bound` represents the listing comparison.
_Avoid_: session

**Observed state (`disk`, `initial`, `entry`)**:
Two **profiles**, the **saved command** and the in-memory **restore record**. `initial` is the state at the start of the call. `entry` starts with that state and includes any modeled changes during the prompt.
_Avoid_: durable storage

**File**:
A **setting** and an `extra` flag for one other key, the night theme. `empty` has no status line, `missing` has no file and `bad` represents invalid JSON. The theme can appear before or after **renewal** or disappear after renewal.
_Avoid_: bytes

**Step (`phase`)**:
The current point in the call. `write` precedes the first settings write. On **renewal**, `renew` checks the saved command. `renewRecord` precedes the record update and `renewWrite` precedes the settings update. `offered` and `restored` mark replies. `asked` records a prompt and `result` classifies the reply.
_Avoid_: completion guarantee

## Checking

**Invariant**:
A rule that must hold in every reachable state of the **formal model** within its bounds.
_Avoid_: unbounded proof

**Test**:
One concrete example of an **invariant** checked against a **formal model** or the running code.
_Avoid_: SPOT

**Formal spec**:
A contract on the code itself. This plan has no such proof.
_Avoid_: model

**Formal model**:
A description of the code's behavior in TLA+ that TLC checks instead of the code.
_Avoid_: TypeScript proof

**TLC**:
The tool that checks the TLA+ model, not the TypeScript. The [five rules and 13 checks of wrong outcomes](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/MCStatusLine.cfg#L1-L9) passed on 12,684 distinct states. The [16 examples](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpots.cfg#L1-L7) passed on the same number of states. Both searches finished with no queued states.
_Avoid_: proof of all executions

**Differential test**:
A comparison of the model with calls to setup and uninstall for temporary Claude profiles on [generated traces](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L20-L30) and [48 fixed cases](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L31-L51). All three seeds gave zero disagreements. The replay runs neither Claude itself nor other agents. The [replay](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/TraceStatusLine.tla#L9-L30) checks the setting and saved command during the prompt and the results at call boundaries, not every internal write. The [Claude tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/replay.mjs#L151-L214) also compare the stored record, hashes and restored setting on the calls they exercise.
_Avoid_: proof of correspondence

**Line coverage**:
The share of `status-line.ts` that the [replay measured](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/coverage.mjs#L1-L35) with V8, Node's JavaScript engine. Each seed reached 247 of 265 lines (93.21%), excluding blank lines and comments. The measurement uses the innermost V8 range at the first nonspace character on each line. It counts neither branches nor checks of the result. The [replay files](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/crosscheck/manifest.json#L1-L17) include the [shared helper for reading coverage reports](https://github.com/githubnext/pdd-kit/blob/7fdde84a4273559a9db13907fbb717ff030ed5a0/models/tla/McpRoots/crosscheck/coverage.mjs#L43-L81).
_Avoid_: branch coverage

**Wrong outcome**:
A possible error, such as saving the old file hash on renewal. The [checks](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L4-L61) substitute a wrong result or file state and check that the rule rejects it. Separately, TLC found a counterexample to each of [16 wrong claims](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpots.tla#L4-L73).
_Avoid_: observed bug

**Mutation test**:
A test of whether the checks notice a deliberate change. The quality checks for planning and after proof passed for the default selection, not every possible change. Of 237 available changes to the rules, the checks tried 30, detected 20 and could not judge nine. One had the same meaning. Of 307 available model changes, the checks tried 60, detected 37 and could not judge 17. Six had the same meaning.
_Avoid_: proof of the TypeScript

**Equivalent change**:
A change in notation that leaves the meaning intact. Seven changes replaced the first `/\` bullet with `\/`. An independent comparison with SANY, the TLA+ parser, confirmed the same two conditions in the same order at each site. The new “or” list has only one item, so that item still joins the next with “and”. The sites were [Consent](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineSpec.tla#L42-L46), [both lists in ListAndRestore](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L47-L53), [Recheck](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L87-L94), [Record](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L97-L101), [RenewRecord](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L112-L114) and [ReadRestore](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L124-L129).
_Avoid_: missed error

**KeepsOwner**:
The [rule for offers](#1-pdd-kit-setup--offerstatusline) that protects a different **profile** and a **saved command**. The [Claude tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L632-L693) cover a second profile, a cleared setting and a later refusal.
_Avoid_: multiple records per agent

**Consent**:
The [rule for installation](#1-pdd-kit-setup--offerstatusline) that requires a yes for the same **setting** setup offered. Setup records what it found before writing. A [first interactive no](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L403-L422) can write `declined` without editing settings. The [order and record checks](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L16-L23) reject an early settings change, a stale first record or a missing file hash. A **renewal** needs no new yes.
_Avoid_: no writes of any kind on refusal

**Bound**:
The [rule for leaving files and records alone](#2-pdd-kit-uninstall--restorestatusline) without **permission**. Uninstall checks for a live record, then a matching listing, then a settings read error. A dry run can still report what uninstall would change. A [failed check rules out a restore reply](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L51-L53) even then.
_Avoid_: a file content check alone

**Undo**:
The [rule for restoration](#2-pdd-kit-uninstall--restorestatusline) using the listed **restore record**. With **permission**, uninstall [drops that record](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLineClients.tla#L55-L57) even if the person changed the **setting**. It removes the unchanged command setup saved even in that case. A [path in place of a hash](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L612-L630) does not authorize removal.
_Avoid_: full rollback

**OwnedChange**:
An [offer for a different command](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L128-L139) where the live **restore record** matches the resolved **profile** and the full **setting**. A copy in B or a change to padding does not qualify.
_Avoid_: same command text

**SavedIntact**:
The [check against `original`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L258-L266). If setup recorded a hash, the **saved command** must be a readable regular file with that hash. Otherwise the path must be empty, with no file or link there.
_Avoid_: no change reported

**Renewing**:
An [offer that renews the line](#1-pdd-kit-setup--offerstatusline). It meets **OwnedChange** and **SavedIntact**, runs outside a dry run and does not use `--status-line no`.
_Avoid_: reinstall

**Renew**:
The [rule for renewal](#1-pdd-kit-setup--offerstatusline). Setup asks nothing for **OwnedChange**. It honors `--status-line no` first, checks the saved command next and only then previews or writes. On renewal, setup updates `wrote` and `written` before it writes the new **setting**.
_Avoid_: new consent

## Relationships

- One agent has at most one live **restore record** and one **saved command** across both **profiles**. The [setup tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L363-L401) exercise three agents with [separate commands and options](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L593-L640).
- One modeled history has one initial offer, at most one retry after installation, and one restore if it reaches the end.
- One **request** has at most one prompt. Setup rechecks ownership, the resolved path and the **saved command** on either answer. Only a yes triggers another settings read.

## Flagged ambiguities

- “Restored” means the earlier **setting**, not the whole file. After **renewal**, uninstall restores the person's original setting, not `kit1`, if the renewed setting still matches and uninstall has **permission**.
- “No” at the prompt can save a refusal. The [`--status-line no` option](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L171-L180) stops renewal without saving a refusal. Renewal needs no prompt because the person already agreed.
- “Same setting” means [equal after sorting object keys](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L40-L47). Setup can report “already set” for the same command even if the person changed its padding. An offer for a different command then follows the normal consent rules, not renewal.
- “Unchanged file” alone does not justify deletion. Setup must have created the file, `statusLine` must be its only key and the bytes must match the last **file hash**.
- “Windows” in the [command tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L655-L705) means a simulated platform. The [Copilot test](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L741-L751) checks that setup writes no command for a path with `%`. The [PowerShell test](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup-windows.test.ts#L191-L202) requires Windows and did not run here.
- A [working settings link](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L642-L653) has an existing target. Setup [refuses a dangling link](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L719-L739) and leaves it in place. The renewal model covers neither settings links nor Windows command construction.
- “Checked” means that TLC found no violation within these bounds. The fixed cases reached the conditions for all 16 examples and all 13 checks of wrong outcomes. Only the model tried those wrong outcomes, not the TypeScript.
- A mutation score of 100% counts only the selected changes that the checks could judge and that changed the meaning. It excludes seven equivalent changes and 26 changes the checks could not judge. It says nothing about unselected changes or line coverage.

## Trusted Computing Base

**Translation of the calls** *(assumed)*:
The hand-written TLA+ model covers one agent outside Windows, two profiles, at most two offers and one restore. It uses four commands, two settings with edited padding and one theme. Calls do not overlap or crash. Settings can change between calls and during an interactive yes. A saved command can appear during either prompt reply. The model does not require a call to finish. → [`StatusLine.tla:1-145`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/models/tla/StatusLine/StatusLine.tla#L1-L145)

**Settings and prompt** *(assumed)*:
The model assumes no outside change to the profile path or record during a call. The [prompt tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L424-L526) exercise changes to both in temporary homes. Prompt replies reduce to yes or no. The model checks reply categories, not output text, cleanup messages or command execution. → [`status-line.ts:164-249`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L164-L249)

**Saved command identity** *(assumed)*:
Only `mine` matches the recorded command. `changed` can also mean a file appeared where setup saved none. `link` means a link at the saved file, not a linked parent folder. The [renewal tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L753-L849) exercise matching, changed and unexpected files. The model assumes the [file checks](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/programs.ts#L153-L189) distinguish absence from a link and read only a regular file. → [`status-line.ts:258-277`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L258-L277)

**Path and listing comparison** *(assumed)*:
The model takes agreement of the serialized record and resolved path as one input. The [listing tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L574-L610) change a link or the record during confirmation. The model does not check identity changes after comparison. → [`status-line.ts:279-312`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L279-L312)

**Equality and cleanup** *(assumed)*:
The model assumes equal file values mean identical bytes and excludes formatting-only edits and hash collisions. The theme stands for all keys besides `statusLine`. The [uninstall tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/uninstall.test.ts#L476-L552) exercise changes to other keys and commands. The model assumes real directories for the data folder and the folder with the saved command. → [`status-line.ts:314-356`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L314-L356)

**File operations** *(assumed)*:
JSON updates retain other settings. Each file operation succeeds separately. The checks exclude partial writes, exceptions and races between the checks and writes. The [setup tests](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/test/setup.test.ts#L552-L591), not the model, check permissions and whether setup prints the private command. → [`json-file.ts:5-42`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/json-file.ts#L5-L42)

**Record persistence** *(assumed)*:
[Setup saves the record](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L233-L277) before writing the setting. The model treats the record update and its save as one step. Restore drops the record in memory. Its caller saves later, outside this check. → [`uninstall.ts:347-360`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/uninstall.ts#L347-L360)

</details>
