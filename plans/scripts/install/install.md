Status: draft

# `install.sh` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Installs or updates PDD Kit, its command and its agents from a checked release or from the checkout that holds the installer.
- **Entrypoints:**
  - `install.sh`, `recordEntries`, `planRemoval`: Installs or updates PDD Kit, its command and its agents from a checked release or from the checkout that holds the installer.

[Module](__plan__.md) · [Research](../../../research/scripts/install/install.md) · [Proof strategy](../../../research/scripts/install/install.md#proof-strategy) · [Source](../../../scripts/install.sh)

[PDD Kit scope and limits](../../../research/verification-scope.md)

**Conditions and security:** Verify the selected archive before replacing an existing copy. A changed checksum must leave the current installation usable. Check the release archive before replacing files.

Related operations: [`install.ps1`](install-powershell.md), [`install.cmd`](install-cmd.md), [`pdd-kit uninstall`](../../packages/setup/uninstall/uninstall.md), [`release.yml`](../../.github/workflows/release.md).

## Decisions

[Review: PDD Kit](../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. [`install.sh`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/install.sh#L1-L570), [`recordEntries`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L45-L52), `planRemoval`

- **Description:** Installs or updates PDD Kit, its command and its agents from a checked release or from the checkout that holds the installer.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`copy-plan.ts:45-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L45-L52)

```typescript
export function recordEntries(found: Found[]): Entry[] {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The record lists each regular file with its SHA-256 and each link with its target, and never the copy's own .git folder or any other kind of file
  //@ ensures forall(i: nat, i < found.length && found[i].kind === "file" ==> exists(k: nat, k < \result.length && \result[k].name === found[i].name && \result[k].holds === "sha256:" + found[i].digestOrTarget))
  //@ ensures forall(i: nat, i < found.length && found[i].kind === "link" ==> exists(k: nat, k < \result.length && \result[k].name === found[i].name && \result[k].holds === "link:" + found[i].digestOrTarget))
  //@ ensures forall(k: nat, k < \result.length ==> exists(i: nat, i < found.length && \result[k].name === found[i].name && ((found[i].kind === "file" && \result[k].holds === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && \result[k].holds === "link:" + found[i].digestOrTarget))))
  //@ ensures forall(k: nat, forall(m: nat, k < \result.length && m < \result.length && \result[k].name === \result[m].name ==> k === m))
  //@ ensures \result.length <= found.length
```

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L83)

```typescript
export function planRemoval(recorded: Map<string, string>, found: Found[]): RemovalPlan {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The removal plan removes an entry only when the record lists it with the SHA-256 or link target it has now
  //@ ensures forall(k: nat, k < \result.remove.length ==> exists(i: nat, i < found.length && \result.remove[k] === found[i].name && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))))
  //@ ensures forall(i: nat, i < found.length ==> ((found[i].name in \result.remove) <==> !(found[i].name in \result.keep)))
  //@ ensures forall(i: nat, i < found.length && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget)) ==> found[i].name in \result.remove)
  //@ ensures forall(i: nat, i < found.length && !(recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))) ==> found[i].name in \result.keep)
  //@ ensures forall(k: nat, k < \result.keep.length ==> exists(i: nat, i < found.length && \result.keep[k] === found[i].name))
  //@ ensures \result.remove.length + \result.keep.length === found.length
```

</details>

### Invariants

<details>
<summary>The record lists each regular file with its SHA-256 and each link with its target, and never the copy's own .git folder or any other kind of file</summary>

```mermaid
flowchart LR
    copy["installed copy: bin/pdd-kit.mjs, docs -> ../docs, .git, a pipe"] --> rec{"what is it?"}
    rec -- "regular file" --> f["recorded: sha256:9f2c..."]
    rec -- "link" --> l["recorded: link:../docs"]
    rec -- ".git or a pipe" --> n["not recorded"]
```

**Caption:** Of a copy with one file, one link, a .git folder and a pipe, the record lists the file by its SHA-256 and the link by its target, and leaves the .git and the pipe out. Value domain: Names, SHA-256 digests, link targets and record texts may be any JavaScript strings: the rules only compare strings for equality and put the ASCII prefix sha256: or link: before one, never measure, index or order them, so the proof's result holds in Node on every string Lean can also hold (astral characters included), and for strings with a lone surrogate a committed Node test pins the contract as Node runs it. The committed test: [`copy-plan-domain.test.ts:1-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/copy-plan-domain.test.ts#L1-L131).

**Formal spec**

[`copy-plan.ts:45-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L45-L52)

```typescript
export function recordEntries(found: Found[]): Entry[] {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The record lists each regular file with its SHA-256 and each link with its target, and never the copy's own .git folder or any other kind of file
  //@ ensures forall(i: nat, i < found.length && found[i].kind === "file" ==> exists(k: nat, k < \result.length && \result[k].name === found[i].name && \result[k].holds === "sha256:" + found[i].digestOrTarget))
  //@ ensures forall(i: nat, i < found.length && found[i].kind === "link" ==> exists(k: nat, k < \result.length && \result[k].name === found[i].name && \result[k].holds === "link:" + found[i].digestOrTarget))
  //@ ensures forall(k: nat, k < \result.length ==> exists(i: nat, i < found.length && \result[k].name === found[i].name && ((found[i].kind === "file" && \result[k].holds === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && \result[k].holds === "link:" + found[i].digestOrTarget))))
  //@ ensures forall(k: nat, forall(m: nat, k < \result.length && m < \result.length && \result[k].name === \result[m].name ==> k === m))
  //@ ensures \result.length <= found.length
```

**Tests**

<details>
<summary>Scenario: a read file and a link are recorded, and the .git folder, a pipe and an unread file are not</summary>

```gherkin
@test @proved @spotRecord
Scenario: a read file and a link are recorded, and the .git folder, a pipe and an unread file are not
  Given a.txt, a file read with SHA-256 d1, and l, a link to a.txt
  And   .git, the copy's .git folder, p, a pipe, and u, a file left unread
  When  the record is made from them
  Then  it lists a.txt with sha256:d1 and l with link:a.txt
  And   every name it lists is a.txt or l
```

</details>

<details>
<summary>Scenario: refuted: the record lists .git</summary>

```gherkin
@test @refuted @refuteRecordGit
Scenario: refuted: the record lists .git
  Given a.txt, a file read with SHA-256 d1, and .git, the copy's .git folder
  When  the record is made from them
  Then  it lists .git
```

</details>

<details>
<summary>Scenario: refuted: the record lists the link l as a file</summary>

```gherkin
@test @refuted @refuteRecordLinkAsFile
Scenario: refuted: the record lists the link l as a file
  Given l, a link to a.txt
  When  the record is made from it
  Then  it lists l with sha256:a.txt
```

</details>

<details>
<summary>Scenario: records the new copy also when its path goes through a link, as macOS's temporary folder does</summary>

```gherkin
@integration @passed
Scenario: records the new copy also when its path goes through a link, as macOS's temporary folder does
  Given a release installed into a home whose path goes through a link
  When  install.sh finishes
  Then  the copy holds the installer's record of what it put there
```

</details>

<details>
<summary>Scenario: installs the latest release for this machine, puts the command in ~/.local/bin, and runs pdd-kit setup</summary>

```gherkin
@integration @passed
Scenario: installs the latest release for this machine, puts the command in ~/.local/bin, and runs pdd-kit setup
  Given a release of PDD Kit 0.3.0 installed by install.sh
  When  the installer records its new copy
  Then  the record lists bin/pdd-kit.mjs and node_modules/.package-lock.json with their SHA-256
```

</details>

<details>
<summary>Scenario: two file names that read back as the same text are one entry, as they were before</summary>

```gherkin
@integration @passed
Scenario: two file names that read back as the same text are one entry, as they were before
  Given a copy holding a file named U+FFFD and a file whose name is the raw byte 0xff
  When  the installer records it and plans its removal
  Then  the record lists U+FFFD once, with the SHA-256 of the U+FFFD file
  And   the plan removes U+FFFD once and keeps nothing
```

</details>

Still open: the record leaves out only the copy's top-level .git; a .git deeper in the copy is recorded like any other folder's files. Should the record leave out a .git at any depth? Until someone answers, the plan assumes only the top-level one, as the installer has always done.

</details>

<details>
<summary>The removal plan removes an entry only when the record lists it with the SHA-256 or link target it has now</summary>

```mermaid
flowchart LR
    e["bin/pdd-kit.mjs, now sha256:9f2c"] --> same{"the record says sha256:9f2c?"}
    same -- yes --> rm["planned for removal"]
    same -- "no: someone edited it" --> keep["kept and named"]
```

**Caption:** A file whose SHA-256 still matches the record is planned for removal; one that changed since the install is kept and named. Value domain: Names, SHA-256 digests, link targets and record texts may be any JavaScript strings: the rules only compare strings for equality and put the ASCII prefix sha256: or link: before one, never measure, index or order them, so the proof's result holds in Node on every string Lean can also hold (astral characters included), and for strings with a lone surrogate a committed Node test pins the contract as Node runs it. The committed test: [`copy-plan-domain.test.ts:1-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/copy-plan-domain.test.ts#L1-L131).

**Formal spec**

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L83)

```typescript
export function planRemoval(recorded: Map<string, string>, found: Found[]): RemovalPlan {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The removal plan removes an entry only when the record lists it with the SHA-256 or link target it has now
  //@ ensures forall(k: nat, k < \result.remove.length ==> exists(i: nat, i < found.length && \result.remove[k] === found[i].name && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))))
  //@ ensures forall(i: nat, i < found.length ==> ((found[i].name in \result.remove) <==> !(found[i].name in \result.keep)))
  //@ ensures forall(i: nat, i < found.length && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget)) ==> found[i].name in \result.remove)
  //@ ensures forall(i: nat, i < found.length && !(recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))) ==> found[i].name in \result.keep)
  //@ ensures forall(k: nat, k < \result.keep.length ==> exists(i: nat, i < found.length && \result.keep[k] === found[i].name))
  //@ ensures \result.remove.length + \result.keep.length === found.length
```

[`copy-plan.ts:31-33`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L31-L33)

```typescript
export function removable(recorded: Map<string, string>, found: Found): boolean {
  // Note: the rule planRemoval applies to each entry, and removeCopy applies again to each file just before it goes.
  //@ ensures \result === (recorded.has(found.name) && ((found.kind === "file" && recorded.get(found.name) === "sha256:" + found.digestOrTarget) || (found.kind === "link" && recorded.get(found.name) === "link:" + found.digestOrTarget)))
```

**Tests**

<details>
<summary>Scenario: the unchanged file and link the record lists are removed, and nothing else</summary>

```gherkin
@test @proved @spotPlan
Scenario: the unchanged file and link the record lists are removed, and nothing else
  Given a record listing a.txt with sha256:d1, l with link:a.txt, b with sha256:old, .git with git, p with other and u with file
  And   a.txt read with SHA-256 d1, l a link to a.txt, b read with SHA-256 new, c read with SHA-256 d3, .git, p a pipe and u unread
  When  the removal is planned
  Then  remove holds a.txt and l
  And   remove holds none of b, c, .git, p and u
```

</details>

<details>
<summary>Scenario: refuted: a file whose SHA-256 changed from old to new is removed</summary>

```gherkin
@test @refuted @refutePlanChangedFile
Scenario: refuted: a file whose SHA-256 changed from old to new is removed
  Given a record listing b with sha256:old
  And   b read with SHA-256 new
  When  the removal is planned
  Then  remove holds b
```

</details>

<details>
<summary>Scenario: refuted: the .git folder is removed because a record lists it as git</summary>

```gherkin
@test @refuted @refutePlanGit
Scenario: refuted: the .git folder is removed because a record lists it as git
  Given a record listing .git with git
  And   .git, the copy's .git folder
  When  the removal is planned
  Then  remove holds .git
```

</details>

<details>
<summary>Scenario: the rule takes a file or a link only when the record lists it with its own SHA-256 or target, in its own form</summary>

```gherkin
@test @proved @spotRemovable
Scenario: the rule takes a file or a link only when the record lists it with its own SHA-256 or target, in its own form
  Given a record listing f with sha256:d, l with link:t, lf with sha256:t, fl with link:d and .git with git
  When  the rule is asked about f read as d, f read as x, l to t, l to u, an unlisted n, the link lf to t, the file fl read as d, and .git
  Then  it takes f read as d and l to t
  And   it takes none of the other six
```

</details>

<details>
<summary>Scenario: refuted: the rule takes f, recorded as sha256:d, when it is read as x</summary>

```gherkin
@test @refuted @refuteRemovableChangedFile
Scenario: refuted: the rule takes f, recorded as sha256:d, when it is read as x
  Given a record listing f with sha256:d
  When  the rule is asked about f read as x
  Then  it takes f
```

</details>

<details>
<summary>Scenario: an update removes only the files the installer put in the copy it replaces, and names the ones it keeps</summary>

```gherkin
@integration @passed
Scenario: an update removes only the files the installer put in the copy it replaces, and names the ones it keeps
  Given an installed copy where one recorded file was edited
  When  install.sh updates to a newer release
  Then  the edited file stays in the old copy, and the installer names it
```

</details>

<details>
<summary>Scenario: a hand-edited record that lists the .git folder, a pipe and an unread file plans to keep them</summary>

```gherkin
@integration @passed
Scenario: a hand-edited record that lists the .git folder, a pipe and an unread file plans to keep them
  Given a copy with a .git folder, a pipe x, a file y and a file z.txt
  And   a record listing .git as git, x as other, y as file and z.txt with its SHA-256
  When  uninstall plans the copy's removal
  Then  it removes z.txt and keeps .git, x and y
```

</details>

</details>

<details>
<summary>The installer refuses a release archive whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit</summary>

```mermaid
flowchart LR
    dl["pdd-kit-0.1.0-linux-x64.tar.gz"] --> sum{"SHA-256 matches SHA256SUMS?"}
    sum -- no --> stop["Refused: the installed PDD Kit stays"]
    sum -- yes --> next["verified, then unpacked"]
```

**Caption:** An archive whose SHA-256 differs from its line in SHA256SUMS is refused before anything changes.

**Tests**

<details>
<summary>Scenario: refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit</summary>

```gherkin
@integration @passed
Scenario: refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit
  Given an installed PDD Kit and a release whose archive doesn't match SHA256SUMS
  When  install.sh runs
  Then  it refuses the archive
  And   the installed PDD Kit is unchanged
```

</details>

<details>
<summary>Scenario: on Windows, refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit</summary>

```gherkin
@integration @passed
Scenario: on Windows, refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit
  Given an installed PDD Kit on Windows and a release whose archive doesn't match SHA256SUMS
  When  install.ps1 runs
  Then  it refuses the archive
  And   the installed PDD Kit is unchanged
```

</details>

</details>

<details>
<summary>The installer refuses a ~/.pdd-kit or a ~/.pdd-kit/app that is a link or a junction, and puts nothing through it</summary>

```mermaid
flowchart LR
    data["~/.pdd-kit -> /tmp/elsewhere"] --> real{"a real folder?"}
    real -- "no: a link" --> stop["Refused: nothing written to /tmp/elsewhere"]
    real -- yes --> go["installs into it"]
```

**Caption:** A ~/.pdd-kit that is a link to /tmp/elsewhere is refused, so nothing is written where it points.

**Tests**

<details>
<summary>Scenario: refuses a ~/.pdd-kit that is a link, and puts nothing in the folder it points to</summary>

```gherkin
@integration @passed
Scenario: refuses a ~/.pdd-kit that is a link, and puts nothing in the folder it points to
  Given ~/.pdd-kit is a link to another folder
  When  install.sh runs
  Then  it refuses
  And   the folder the link points to is unchanged
```

</details>

<details>
<summary>Scenario: refuses a ~/.pdd-kit/app that is a link, and removes nothing through it</summary>

```gherkin
@integration @passed
Scenario: refuses a ~/.pdd-kit/app that is a link, and removes nothing through it
  Given ~/.pdd-kit/app is a link to a copy elsewhere
  When  install.sh runs
  Then  it refuses
  And   nothing is removed through the link
```

</details>

<details>
<summary>Scenario: on Windows, refuses a ~/.pdd-kit that is a junction, and puts nothing in the folder it points to</summary>

```gherkin
@integration @passed
Scenario: on Windows, refuses a ~/.pdd-kit that is a junction, and puts nothing in the folder it points to
  Given ~/.pdd-kit is a junction on Windows
  When  install.ps1 runs
  Then  it refuses
  And   the folder the junction points to is unchanged
```

</details>

</details>

<details>
<summary>The installers keep the exact tag for downloads and provenance checks, including an older tag's v, but omit the v from file names</summary>

```mermaid
flowchart LR
    old["v0.1.0-alpha.3"] --> oldref["release and certificate: v0.1.0-alpha.3"]
    oldref --> oldfile["pdd-kit-0.1.0-alpha.3-linux-x64.tar.gz"]
    current["0.0.1"] --> ref["release and certificate: 0.0.1"]
    ref --> file["pdd-kit-0.0.1-linux-x64.tar.gz"]
    invalid["0.0.0 or v0.0.0"] --> stop["refuse before download"]
```

**Caption:** An explicit tag selects that release. With no version or prerelease option, the installers prefer GitHub's latest stable release, even if its version number is lower.

**Tests**

<details>
<summary>Scenario: install.sh updates an older prerelease to 0.0.1</summary>

```gherkin
@integration @passed
Scenario: install.sh updates an older prerelease to 0.0.1
  Given the test releases v0.1.0-alpha.3 and 0.0.1, which GitHub lists as the latest stable release
  When  install.sh runs with --version v0.1.0-alpha.3 and then without options
  Then  the command reports 0.1.0-alpha.3 and then 0.0.1
  And   the test's gh receives the workflow's certificate identity at refs/tags/v0.1.0-alpha.3 and then refs/tags/0.0.1
```

</details>

<details>
<summary>Scenario: install.ps1 updates an older prerelease to 0.0.1</summary>

```gherkin
@integration @planned
Scenario: install.ps1 updates an older prerelease to 0.0.1
  Given the test releases v0.1.0-alpha.3 and 0.0.1, which GitHub lists as the latest stable release
  When  install.ps1 runs with -Minimal -Version v0.1.0-alpha.3 and then with -Minimal alone
  Then  the command reports 0.1.0-alpha.3 and then 0.0.1
  And   the test's gh receives the workflow's certificate identity at refs/tags/v0.1.0-alpha.3 and then refs/tags/0.0.1
```

</details>

<details>
<summary>Scenario: without a sign-in, install.sh takes the latest stable tag from GitHub's JSON</summary>

```gherkin
@integration @passed
Scenario: without a sign-in, install.sh takes the latest stable tag from GitHub's JSON
  Given the test response from releases/latest names 0.0.1
  When  install.sh runs without a sign-in on Linux x64
  Then  it downloads releases/download/0.0.1/pdd-kit-0.0.1-linux-x64.tar.gz
```

</details>

<details>
<summary>Scenario: the bundle for a bare tag needs no sign-in or release lookup</summary>

```gherkin
@integration @passed
Scenario: the bundle for a bare tag needs no sign-in or release lookup
  Given gh has no sign-in and the test release lookup fails
  When  install.sh runs with --version=0.0.1
  Then  it downloads releases/download/0.0.1/pdd-kit-0.0.1-provenance.sigstore.json
  And   it asks gh to verify the archive with the bundle and the workflow's identity at refs/tags/0.0.1
  And   the command reports 0.0.1
```

</details>

<details>
<summary>Scenario: install.sh refuses the checkout version and malformed tags</summary>

```gherkin
@integration @passed
Scenario: install.sh refuses the checkout version and malformed tags
  Given tags including 0.0.0, v0.0.0, vv0.0.1 and 0.0.1-rc..1
  When  install.sh reads them from --version
  Then  it exits 2 before any download
  And   a lookup that returns 0.0.0 or 0.0.1-rc..1 makes --dry-run exit 1
  And   --dry-run with --version 0.3.0-rc.1 succeeds
```

</details>

<details>
<summary>Scenario: install.ps1 refuses the checkout version and malformed tags</summary>

```gherkin
@integration @planned
Scenario: install.ps1 refuses the checkout version and malformed tags
  Given tags including 0.0.0, v0.0.0, vv0.0.1 and 0.0.1-rc..1
  When  install.ps1 reads them from -Version
  Then  it exits 2 before any download
```

</details>

<details>
<summary>Scenario: a missing or invalid stable tag does not select a prerelease on Windows</summary>

```gherkin
@integration @planned
Scenario: a missing or invalid stable tag does not select a prerelease on Windows
  Given the latest stable release lookup returns HTTP 200 with no tag, 0.0.0 or 0.0.1-rc..1
  When  install.ps1 runs with -Minimal
  Then  it exits 1 instead of installing the listed prerelease v0.4.0
```

</details>

<details>
<summary>Scenario: -Prerelease selects the newest release on Windows</summary>

```gherkin
@integration @planned
Scenario: -Prerelease selects the newest release on Windows
  Given 0.0.1 is stable and 0.0.2-rc.1 is the newest release
  When  install.ps1 runs with -Minimal -Prerelease
  Then  it installs 0.0.2-rc.1 and identifies it as a prerelease
  And   combining -Prerelease with -Version 0.0.1 exits 2
```

</details>

</details>

<details>
<summary>Each installer and the native module's loader pick, on every machine a release is built for, the build the platform rule names</summary>

```mermaid
flowchart LR
  T["Rust target x86_64-unknown-linux-musl"] -->|platform rule| P["linux-x64-musl"]
  P --> A["install.sh asks for pdd-kit-0.3.0-linux-x64-musl.tar.gz"]
  T -->|binding.mjs| N["linux-x64-musl"]
  N --> M["index.js loads pdd-kit-natives.linux-x64-musl.node"]
```

**Caption:** For the musl x64 build, the platform rule names the archive install.sh asks for, and binding.mjs and index.js name and load the module built into it.

**Tests**

<details>
<summary>Scenario: each release archive is named for its machine by the proved platform rule</summary>

```gherkin
@integration @passed
Scenario: each release archive is named for its machine by the proved platform rule
  Given the release workflow's eight builds, each with its archive's platform and its Rust target
  When  the platform rule names each target's machine: x86_64-unknown-linux-musl as linux, x64, musl
  Then  the name is that build's archive platform, linux-x64-musl
```

</details>

<details>
<summary>Scenario: install.sh picks, for every system and node processor, the release the proved platform rule names, and none for a machine no release is built for</summary>

```gherkin
@integration @passed
Scenario: install.sh picks, for every system and node processor, the release the proved platform rule names, and none for a machine no release is built for
  Given uname -s of Linux with glibc, Linux with musl, Darwin and FreeBSD, and a node for x64, arm64, ia32 or riscv64
  When  install.sh's platform_name names the machine
  Then  it gives the platform rule's name when a release has it, such as linux-arm64-musl, and nothing otherwise, such as for FreeBSD or riscv64
```

</details>

<details>
<summary>Scenario: install.ps1 picks, for every node.exe processor, the release the proved platform rule names, and none for one no release is built for</summary>

```gherkin
@integration @passed
Scenario: install.ps1 picks, for every node.exe processor, the release the proved platform rule names, and none for one no release is built for
  Given a node.exe for x64, arm64, ia32 or riscv64
  When  install.ps1's Get-PlatformName names the machine
  Then  it gives win32-x64 or win32-arm64 as the platform rule does, and nothing for ia32 or riscv64
```

</details>

<details>
<summary>Scenario: each installer names exactly the release platforms in what it tells a machine with none</summary>

```gherkin
@integration @passed
Scenario: each installer names exactly the release platforms in what it tells a machine with none
  Given the release workflow's eight builds
  When  install.sh and install.ps1 name the platforms releases are built for
  Then  each names exactly those eight
```

</details>

<details>
<summary>Scenario: binding.mjs names each release build's machine as the release workflow names that build's module, and knows every one</summary>

```gherkin
@integration @passed
Scenario: binding.mjs names each release build's machine as the release workflow names that build's module, and knows every one
  Given each build's machine, such as win32 on x64
  When  binding.mjs's platformName names it
  Then  it is the build's napi name, win32-x64-msvc, and binding.mjs's PLATFORMS lists all eight
```

</details>

<details>
<summary>Scenario: the native module's loader, on each release build's machine, loads the module built into that release, and no other release's</summary>

```gherkin
@integration @passed
Scenario: the native module's loader, on each release build's machine, loads the module built into that release, and no other release's
  Given process.platform, process.arch and /usr/bin/ldd stubbed to each build's machine, such as linux, x64 and a musl ldd
  When  napi-rs's loader, packages/natives/index.js, loads the native module
  Then  of the release builds' modules it asks only for pdd-kit-natives.linux-x64-musl.node, then the package @githubnext/pdd-kit-natives-linux-x64-musl
```

</details>

</details>

<details>
<summary>Each installer checks a release archive against its SHA-256 in SHA256SUMS before it unpacks it, on every machine a release is built for</summary>

```mermaid
flowchart LR
  S["SHA256SUMS"] --> C{"archive's SHA-256 listed?"}
  F["pdd-kit-0.3.0-darwin-arm64.tar.gz"] --> C
  C -->|no| R["refused: nothing unpacked, no npm"]
  C -->|yes| U["unpacked"]
```

**Caption:** install.sh downloads SHA256SUMS and the archive the platform rule names, and refuses an archive whose SHA-256 differs before tar or npm runs.

**Tests**

<details>
<summary>Scenario: on every macOS and Linux machine a release is built for, asks for the archive the platform rule names, and refuses it before unpacking when its SHA-256 doesn't match SHA256SUMS</summary>

```gherkin
@integration @passed
Scenario: on every macOS and Linux machine a release is built for, asks for the archive the platform rule names, and refuses it before unpacking when its SHA-256 doesn't match SHA256SUMS
  Given a release v0.3.0 whose SHA256SUMS lists another SHA-256 for the archive of darwin, linux or linux musl on x64 or arm64
  When  install.sh installs it on that machine
  Then  it asks for SHA256SUMS, then pdd-kit-0.3.0-<the rule's platform>.tar.gz, and refuses it: does not match its SHA-256
  And   it never runs tar or npm
```

</details>

<details>
<summary>Scenario: on both Windows processors a release is built for, install.ps1 and install.cmd ask for the archive the platform rule names</summary>

```gherkin
@integration @passed
Scenario: on both Windows processors a release is built for, install.ps1 and install.cmd ask for the archive the platform rule names
  Given a release v0.3.0 whose SHA256SUMS lists another SHA-256 for the win32-x64 or win32-arm64 archive
  When  install.ps1, or install.cmd beside it, installs it with a node.exe for that processor
  Then  it asks for SHA256SUMS, then pdd-kit-0.3.0-<the rule's platform>.zip, and refuses it: does not match its SHA-256
  And   it never runs npm, which runs only on an unpacked copy
```

</details>

</details>

<details>
<summary>The installer installs a release archive only when its SHA-256 matches SHA256SUMS and, where gh 2.52 or later can check it, gh verifies its build provenance, and otherwise it warns</summary>

```mermaid
sequenceDiagram
    participant R as release.yml
    participant I as install.sh
    R->>I: archive + SHA256SUMS + attestation bundle
    I->>I: SHA-256 matches? If not, refuse
    alt gh 2.52 or later, signed in to github.com
        I->>I: gh attestation verify through GitHub's API, refuse if it fails
    else gh 2.52 or later, not signed in, SHA256SUMS lists the bundle
        I->>I: check the bundle's SHA-256, then gh attestation verify --bundle, refuse if either fails
    else no gh, a gh older than 2.52, or no bundle without a sign-in
        I->>I: warn now and again last: provenance not checked, and how to check it
    end
    I-->>I: install, or refuse and keep the old copy
```

**Caption:** The installer always checks the SHA-256 before it changes anything. A signed-in gh 2.52 or later verifies the provenance through GitHub's API. Without a sign-in, it verifies with the release's attestation bundle. With no gh, an older gh, or no bundle and no sign-in, the installer warns twice that it checked the SHA-256 only, and says how to check the provenance.

**Tests**

<details>
<summary>Scenario: refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit</summary>

```gherkin
@integration @passed
Scenario: refuses a release file whose SHA-256 doesn't match SHA256SUMS, and keeps the installed PDD Kit
  Given a release whose archive doesn't match SHA256SUMS
  When  install.sh runs
  Then  it refuses the archive
```

</details>

<details>
<summary>Scenario: refuses a release file gh can't verify the build provenance of</summary>

```gherkin
@integration @passed
Scenario: refuses a release file gh can't verify the build provenance of
  Given a release whose attestation gh can't verify
  When  install.sh runs with a gh that has gh attestation
  Then  it refuses the archive
```

</details>

<details>
<summary>Scenario: a gh that holds a sign-in gh auth status can't confirm still checks build provenance, and refuses a file it can't verify</summary>

```gherkin
@integration @passed
Scenario: a gh that holds a sign-in gh auth status can't confirm still checks build provenance, and refuses a file it can't verify
  Given a gh signed in to github.com that gh auth status can't confirm, and a file gh can't verify
  When  install.sh runs
  Then  gh checks the provenance
  And   it refuses the file
```

</details>

<details>
<summary>Scenario: a gh that isn't signed in checks build provenance with the release's attestation bundle, and refuses a bundle that doesn't verify or match SHA256SUMS</summary>

```gherkin
@integration @passed
Scenario: a gh that isn't signed in checks build provenance with the release's attestation bundle, and refuses a bundle that doesn't verify or match SHA256SUMS
  Given a gh that isn't signed in, and a release whose SHA256SUMS lists its attestation bundle
  When  install.sh runs
  Then  gh verifies the file with the bundle
  And   it refuses a bundle that doesn't verify or doesn't match SHA256SUMS
```

</details>

<details>
<summary>Scenario: without a gh that can check build provenance it installs the release, and says at once and again last that the provenance wasn't checked, and how to check it</summary>

```gherkin
@integration @passed
Scenario: without a gh that can check build provenance it installs the release, and says at once and again last that the provenance wasn't checked, and how to check it
  Given no gh that can check build provenance
  When  install.sh runs
  Then  it installs the release
  And   it warns at once and again last that the provenance wasn't checked, and how to check it
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
