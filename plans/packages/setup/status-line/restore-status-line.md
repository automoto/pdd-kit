Status: draft

# `restoreStatusLine` Specification

| Author(s) | Tags |
| --- | --- |
| PDD Kit maintainers | `setup`, `uninstall`, `statusLine`, `TLA+` |

# Summary

- **What it does:** Uninstall checks the listed record and settings path before restoring the earlier setting or keeping a later edit.
- **Entrypoints:**
  - `pdd-kit uninstall` → `restoreStatusLine`: Uninstall checks the listed record and settings path before restoring the earlier setting or keeping a later edit.

[Module](__plan__.md) · [Research](../../../../research/packages/setup/status-line/restore-status-line.md) · [Proof strategy](../../../../research/packages/setup/status-line/restore-status-line.md#proof-strategy) · [Source](../../../../packages/setup/src/status-line.ts)

[Status line setup and removal scope and limits](../../../../research/packages/setup/status-line/profile-ownership.md) · [StatusLine correspondence](../../../../research/packages/setup/status-line/settings-ownership-model.md)

**Conditions and security:** Restore only a matching live record and preserve unrelated settings. A preview changes nothing.

Related operations: [`offerStatusLine`](offer-status-line.md).

## Decisions

[Review: Status line setup and removal](../../../../research/packages/setup/status-line/profile-ownership.md#intent-review).

# Entrypoints

## 1. `pdd-kit uninstall` → [`restoreStatusLine`](https://github.com/githubnext/pdd-kit/blob/276804007dee0da860a6dceefcdc71e6ea32c5ab/packages/setup/src/status-line.ts#L305-L356)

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

[Glossary](glossary.md)
