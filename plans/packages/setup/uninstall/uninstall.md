Status: draft

# `pdd-kit uninstall` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Removes PDD Kit from each agent and from this machine, keeping anything PDD Kit can't show it made.
- **Entrypoints:**
  - `pdd-kit uninstall` → `runUninstall`, `planRemoval`, `safeFolder`, `isMarkFor`, `foldersBetween`: Removes PDD Kit from each agent and from this machine, keeping anything PDD Kit can't show it made.

[Module](__plan__.md) · [Research](../../../../research/packages/setup/uninstall/uninstall.md) · [Proof strategy](../../../../research/packages/setup/uninstall/uninstall.md#proof-strategy) · [Source](../../../../packages/setup/src/uninstall.ts)

[PDD Kit scope and limits](../../../../research/verification-scope.md) · [SetupProtocol correspondence](../../../../research/packages/setup/interrupted-setup-model.md)

**Conditions and security:** Use the saved setup and copy records. Never infer ownership from a filename alone. Keep changes made after installation. Purge only marked tool folders.

Related operations: [`install.sh`](../../../scripts/install/install.md), [`pdd-kit tool <backend> <tool>`](../../core/backends/tool-cli/run-tool.md), [`pdd-kit setup`](../setup.md).

## Decisions

[Review: PDD Kit](../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit uninstall` → [`runUninstall`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/uninstall.ts#L234-L407), [`planRemoval`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L83), `safeFolder`, `isMarkFor`, `foldersBetween`

- **Description:** Removes PDD Kit from each agent and from this machine, keeping anything PDD Kit can't show it made.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L83)

```typescript
export function planRemoval(recorded: Map<string, string>, found: Found[]): RemovalPlan {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  // The removal plan removes an entry only when the record lists it with the SHA-256 or link target it has now
  //@ ensures forall(k: nat, k < \result.remove.length ==> exists(i: nat, i < found.length && \result.remove[k] === found[i].name && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))))
  // The removal plan puts every entry it is given in exactly one of remove and keep
  //@ ensures forall(i: nat, i < found.length ==> ((found[i].name in \result.remove) <==> !(found[i].name in \result.keep)))
  //@ ensures forall(i: nat, i < found.length && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget)) ==> found[i].name in \result.remove)
  //@ ensures forall(i: nat, i < found.length && !(recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))) ==> found[i].name in \result.keep)
  //@ ensures forall(k: nat, k < \result.keep.length ==> exists(i: nat, i < found.length && \result.keep[k] === found[i].name))
  //@ ensures \result.remove.length + \result.keep.length === found.length
```

[`removal-rules.ts:86-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L86-L88)

```typescript
export function safeFolder(target: string, home: string, root: string, separator: string): boolean {
  // The folder rule never allows removing a filesystem root, the home folder, or a folder that holds the home folder
  //@ ensures \result <==> (target !== root && target !== home && !exists(rest: string, home === target + separator + rest))
```

[`removal-rules.ts:69-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L69-L71)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`removal-rules.ts:98-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L98-L104)

```typescript
export function foldersBetween(data: string, path: string, separator: string): string[] {
  //@ type end nat
  //@ requires separator.length === 1
  //@ requires exists(rest: string, path === data + separator + rest)
  //@ requires path.length >= 1
  // The folders between the data folder and a path are each of the path's ancestors strictly inside the data folder
  //@ ensures forall(folder: string, folder in \result <==> (exists(rest: string, rest.length > 0 && path === folder + separator + rest) && exists(inner: string, inner.length > 0 && folder === data + separator + inner)))
```

</details>

### Invariants

<details>
<summary>The removal plan removes an entry only when the record lists it with the SHA-256 or link target it has now</summary>

```mermaid
flowchart LR
    e["docs, now link:../docs"] --> same{"the record says link:../docs?"}
    same -- yes --> rm["planned for removal"]
    same -- "no: retargeted" --> keep["kept and named"]
```

**Caption:** A link that still points where the record says is planned for removal; a retargeted one is kept. Value domain: Names, SHA-256 digests, link targets and record texts may be any JavaScript strings: the rules only compare strings for equality and put the ASCII prefix sha256: or link: before one, never measure, index or order them, so the proof's result holds in Node on every string Lean can also hold (astral characters included), and for strings with a lone surrogate a committed Node test pins the contract as Node runs it. The committed test: [`copy-plan-domain.test.ts:1-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/copy-plan-domain.test.ts#L1-L131).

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
<summary>Scenario: keeps a recorded file that changed, or one that a link took the folder of, while it asked</summary>

```gherkin
@integration @passed
Scenario: keeps a recorded file that changed, or one that a link took the folder of, while it asked
  Given a recorded file that changes after uninstall lists it
  When  the person answers yes
  Then  that file stays, and uninstall names it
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
<summary>The removal plan puts every entry it is given in exactly one of remove and keep</summary>

```mermaid
flowchart LR
    in["a.mjs, b.mjs, notes.txt"] --> plan["removal plan"]
    plan --> rm["remove: a.mjs"]
    plan --> keep["keep: b.mjs, notes.txt"]
```

**Caption:** Three entries in, three out: each one lands in remove or keep, never both. Value domain: Names, SHA-256 digests, link targets and record texts may be any JavaScript strings: the rules only compare strings for equality and put the ASCII prefix sha256: or link: before one, never measure, index or order them, so the proof's result holds in Node on every string Lean can also hold (astral characters included), and for strings with a lone surrogate a committed Node test pins the contract as Node runs it. The committed test: [`copy-plan-domain.test.ts:1-131`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/copy-plan-domain.test.ts#L1-L131).

**Formal spec**

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/copy-plan.ts#L74-L83)

```typescript
export function planRemoval(recorded: Map<string, string>, found: Found[]): RemovalPlan {
  //@ requires forall(i: nat, forall(j: nat, i < found.length && j < found.length && found[i].name === found[j].name ==> i === j))
  //@ ensures forall(k: nat, k < \result.remove.length ==> exists(i: nat, i < found.length && \result.remove[k] === found[i].name && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))))
  // The removal plan puts every entry it is given in exactly one of remove and keep
  //@ ensures forall(i: nat, i < found.length ==> ((found[i].name in \result.remove) <==> !(found[i].name in \result.keep)))
  //@ ensures forall(i: nat, i < found.length && recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget)) ==> found[i].name in \result.remove)
  //@ ensures forall(i: nat, i < found.length && !(recorded.has(found[i].name) && ((found[i].kind === "file" && recorded.get(found[i].name) === "sha256:" + found[i].digestOrTarget) || (found[i].kind === "link" && recorded.get(found[i].name) === "link:" + found[i].digestOrTarget))) ==> found[i].name in \result.keep)
  //@ ensures forall(k: nat, k < \result.keep.length ==> exists(i: nat, i < found.length && \result.keep[k] === found[i].name))
  //@ ensures \result.remove.length + \result.keep.length === found.length
```

**Tests**

<details>
<summary>Scenario: each of seven entries is in exactly one list</summary>

```gherkin
@test @proved @spotPlan
Scenario: each of seven entries is in exactly one list
  Given the record and the seven entries of the removal SPOT
  When  the removal is planned
  Then  remove holds a.txt and l
  And   keep holds b, c, .git, p and u
  And   remove holds none of b, c, .git, p and u
  And   every name in remove is a.txt or l, and every name in keep is b, c, .git, p or u
```

</details>

<details>
<summary>Scenario: keeps every file someone put in PDD Kit's folders, and a toolchain folder PDD Kit didn't mark, also with --purge</summary>

```gherkin
@integration @passed
Scenario: keeps every file someone put in PDD Kit's folders, and a toolchain folder PDD Kit didn't mark, also with --purge
  Given a file someone added to the installed copy
  When  pdd-kit uninstall --purge --yes runs
  Then  that file stays, and uninstall names it
```

</details>

<details>
<summary>Scenario: removing a copy whose record changes a file's SHA-256 after the plan keeps that file, as before</summary>

```gherkin
@integration @passed
Scenario: removing a copy whose record changes a file's SHA-256 after the plan keeps that file, as before
  Given a copy holding a.txt and b.txt, recorded by the installer
  And   a record that, by the removal, lists a.txt with another SHA-256
  When  the copy is removed
  Then  a.txt is kept and b.txt is removed
```

</details>

<details>
<summary>Scenario: removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains</summary>

```gherkin
@integration @passed
Scenario: removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains
  Given a world where the installer recorded its copy
  When  pdd-kit uninstall --yes runs
  Then  the copy is removed
```

</details>

</details>

<details>
<summary>The folder rule never allows removing a filesystem root, the home folder, or a folder that holds the home folder</summary>

```mermaid
flowchart LR
    t["folder to remove"] --> r{"/, /home/ada, or /home?"}
    r -- yes --> no["never removed"]
    r -- "/home/ada/.pdd-kit/app" --> ok["allowed"]
```

**Caption:** With the home at /home/ada, the rule refuses /, /home/ada and /home, and allows /home/ada/.pdd-kit/app. Value domain: Every input to the removal rules is a string, and no number crosses into them; the proofs read strings as Unicode characters, which agree with Node's UTF-16 on well-formed strings with the separator / or \; lone surrogates, which have no Lean reading, are sampled in Node tests of the rules on strings; a mark's text is read as latin1, one character per byte. The committed test: [`removal-rules.test.ts:1-173`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/removal-rules.test.ts#L1-L173).

**Formal spec**

[`removal-rules.ts:86-88`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L86-L88)

```typescript
export function safeFolder(target: string, home: string, root: string, separator: string): boolean {
  // The folder rule never allows removing a filesystem root, the home folder, or a folder that holds the home folder
  //@ ensures \result <==> (target !== root && target !== home && !exists(rest: string, home === target + separator + rest))
```

**Tests**

<details>
<summary>Scenario: the home folder itself is kept</summary>

```gherkin
@test @proved @spotKeepsHome
Scenario: the home folder itself is kept
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home/ann
  Then  it does not allow removing it
```

</details>

<details>
<summary>Scenario: the home folder is not removable</summary>

```gherkin
@test @refuted @refuteKeepsHome
Scenario: the home folder is not removable
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home/ann
  Then  the claim that it allows removing it does not prove
```

</details>

<details>
<summary>Scenario: the folder that holds the home folder is kept</summary>

```gherkin
@test @proved @spotKeepsFolderAboveHome
Scenario: the folder that holds the home folder is kept
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home
  Then  it does not allow removing it
```

</details>

<details>
<summary>Scenario: the folder above home is not removable</summary>

```gherkin
@test @refuted @refuteKeepsFolderAboveHome
Scenario: the folder above home is not removable
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home
  Then  the claim that it allows removing it does not prove
```

</details>

<details>
<summary>Scenario: the filesystem root is kept</summary>

```gherkin
@test @proved @spotKeepsRoot
Scenario: the filesystem root is kept
  Given home /home/ann, root /, separator /
  When  the folder rule checks /
  Then  it does not allow removing it
```

</details>

<details>
<summary>Scenario: the root is not removable</summary>

```gherkin
@test @refuted @refuteKeepsRoot
Scenario: the root is not removable
  Given home /home/ann, root /, separator /
  When  the folder rule checks /
  Then  the claim that it allows removing it does not prove
```

</details>

<details>
<summary>Scenario: a Windows drive root is kept</summary>

```gherkin
@test @proved @spotKeepsDriveRoot
Scenario: a Windows drive root is kept
  Given home C:\Users\ann, root C:\, separator \
  When  the folder rule checks C:\
  Then  it does not allow removing it
```

</details>

<details>
<summary>Scenario: a drive root is not removable</summary>

```gherkin
@test @refuted @refuteKeepsDriveRoot
Scenario: a drive root is not removable
  Given home C:\Users\ann, root C:\, separator \
  When  the folder rule checks C:\
  Then  the claim that it allows removing it does not prove
```

</details>

<details>
<summary>Scenario: the Windows folder that holds the home folder is kept</summary>

```gherkin
@test @proved @spotKeepsUsers
Scenario: the Windows folder that holds the home folder is kept
  Given home C:\Users\ann, root C:\, separator \
  When  the folder rule checks C:\Users
  Then  it does not allow removing it
```

</details>

<details>
<summary>Scenario: C:\Users is not removable</summary>

```gherkin
@test @refuted @refuteKeepsUsers
Scenario: C:\Users is not removable
  Given home C:\Users\ann, root C:\, separator \
  When  the folder rule checks C:\Users
  Then  the claim that it allows removing it does not prove
```

</details>

<details>
<summary>Scenario: PDD Kit's data folder in the home folder may be removed</summary>

```gherkin
@test @proved @spotRemovesDataFolder
Scenario: PDD Kit's data folder in the home folder may be removed
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home/ann/.pdd-kit
  Then  it allows removing it
```

</details>

<details>
<summary>Scenario: the data folder is not kept</summary>

```gherkin
@test @refuted @refuteRemovesDataFolder
Scenario: the data folder is not kept
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home/ann/.pdd-kit
  Then  the claim that it keeps it does not prove
```

</details>

<details>
<summary>Scenario: a folder whose name only starts like the home folder's does not hold it</summary>

```gherkin
@test @proved @spotRemovesPrefixSibling
Scenario: a folder whose name only starts like the home folder's does not hold it
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home/an
  Then  it allows removing it
```

</details>

<details>
<summary>Scenario: a prefix sibling is not kept</summary>

```gherkin
@test @refuted @refuteRemovesPrefixSibling
Scenario: a prefix sibling is not kept
  Given home /home/ann, root /, separator /
  When  the folder rule checks /home/an
  Then  the claim that it keeps it does not prove
```

</details>

<details>
<summary>Scenario: removes nothing in a ~/.pdd-kit that is a link: neither the installer's copy in it nor, with --purge, the rest</summary>

```gherkin
@integration @passed
Scenario: removes nothing in a ~/.pdd-kit that is a link: neither the installer's copy in it nor, with --purge, the rest
  Given ~/.pdd-kit is a link
  When  pdd-kit uninstall --purge --yes runs
  Then  nothing is removed through the link
```

</details>

</details>

<details>
<summary>Uninstall --purge removes a tool folder only when the purge mark rule accepts its mark, the folder rule allows the data folder, and every folder between is a real folder</summary>

```mermaid
flowchart LR
    t["~/.pdd-kit/tools/verus/1.0"] --> mark{"its mark accepted?"}
    mark -- no --> keep["kept"]
    mark -- yes --> folders{"data folder allowed, every folder between a real folder?"}
    folders -- no --> keep
    folders -- yes --> rm["removed"]
```

**Caption:** A tool folder goes only under its own mark, in an allowed data folder reached through real folders; anything else stays.

**Tests**

<details>
<summary>Scenario: finds the same folders between as dirname did, for every path join writes</summary>

```gherkin
@integration @passed
Scenario: finds the same folders between as dirname did, for every path join writes
  Given data folders and paths made by path.posix.join and path.win32.join, drive and UNC roots included
  When  foldersBetween and the old dirname loop list the folders between
  Then  both lists are equal
```

</details>

<details>
<summary>Scenario: takes a trailing separator for no folder, as dirname did, and a doubled one for both folders it separates</summary>

```gherkin
@integration @passed
Scenario: takes a trailing separator for no folder, as dirname did, and a doubled one for both folders it separates
  Given /some/data/child/ and /d/a//b
  When  foldersBetween lists the folders between
  Then  the first gives none, as dirname, and the second gives /d/a/ and /d/a
```

</details>

<details>
<summary>Scenario: covers names whose line is the JSON an install writes, and takes no mark for any other name, not even JSON's line</summary>

```gherkin
@integration @passed
Scenario: covers names whose line is the JSON an install writes, and takes no mark for any other name, not even JSON's line
  Given verus, 0.9 and the printable ASCII punctuation but " and \, and names with ", \, a tab, é, an emoji, DEL or a lone surrogate
  When  isPlainName checks them, markLine and JSON.stringify write the plain ones, and isMarkFor reads JSON.stringify's line for each of the others at 0.9
  Then  the plain names give the same line, and each other name is not plain and gets no mark
```

</details>

<details>
<summary>Scenario: decodes each byte as latin1 to the one character of the same code</summary>

```gherkin
@integration @passed
Scenario: decodes each byte as latin1 to the one character of the same code
  Given each byte 0 to 255
  When  Buffer decodes it as latin1
  Then  it is one character of that code
```

</details>

<details>
<summary>Scenario: --purge keeps a toolchain whose name or version is outside the mark rule's names, whatever its mark says, since PDD Kit never installs one</summary>

```gherkin
@integration @passed
Scenario: --purge keeps a toolchain whose name or version is outside the mark rule's names, whatever its mark says, since PDD Kit never installs one
  Given tools/vérus/1.0, tools/ve<tab>rus/1.0, tools/ve"rus/1.0, tools/a\b/1.0 and tools/verus/1.0<tab>2, each marked with JSON.stringify's line
  When  uninstall --purge --dry-run lists, and then uninstall --purge --yes runs
  Then  none of the five is among what the list removes, and each is among what it keeps
  And   after --purge --yes each of their marks is still there, and the installed verus is gone
```

</details>

<details>
<summary>Scenario: --purge keeps a toolchain whose tool folder became a link while it asked, and names the link</summary>

```gherkin
@integration @passed
Scenario: --purge keeps a toolchain whose tool folder became a link while it asked, and names the link
  Given a marked tools/verus/1.0
  When  tools/verus becomes a link to a moved copy while uninstall asks
  Then  the moved toolchain stays and the output names tools/verus
```

</details>

<details>
<summary>Scenario: --purge removes setup's record and the toolchains PDD Kit installed only after the person types purge, or with --yes</summary>

```gherkin
@integration @passed
Scenario: --purge removes setup's record and the toolchains PDD Kit installed only after the person types purge, or with --yes
  Given an installed world with a marked verus 1.0
  When  uninstall --purge runs and the person types purge
  Then  ~/.pdd-kit is gone
```

</details>

<details>
<summary>Scenario: keeps every file someone put in PDD Kit's folders, and a toolchain folder PDD Kit didn't mark, also with --purge</summary>

```gherkin
@integration @passed
Scenario: keeps every file someone put in PDD Kit's folders, and a toolchain folder PDD Kit didn't mark, also with --purge
  Given files someone put in ~/.pdd-kit and unmarked toolchain folders
  When  uninstall runs, with and without --purge
  Then  each of them stays
```

</details>

<details>
<summary>Scenario: --purge keeps a toolchain folder whose mark is a link, even to a mark PDD Kit wrote</summary>

```gherkin
@integration @passed
Scenario: --purge keeps a toolchain folder whose mark is a link, even to a mark PDD Kit wrote
  Given tools/verus/2.0 whose mark is a link to a written mark
  When  uninstall --purge --yes runs
  Then  verus 2.0 stays and is named
```

</details>

<details>
<summary>Scenario: --purge keeps a ~/.pdd-kit that is a link</summary>

```gherkin
@integration @passed
Scenario: --purge keeps a ~/.pdd-kit that is a link
  Given ~/.pdd-kit is a link
  When  uninstall --purge --yes runs
  Then  nothing in it is removed
```

</details>

<details>
<summary>Scenario: safeFolder holds exactly when its contract does, on astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: safeFolder holds exactly when its contract does, on astral characters and lone surrogates
  Given 6,498 targets and homes under / and C:\, built from h, 😀, lone surrogates, surrogates out of order, é and e with a combining accent
  When  safeFolder decides, and its contract runs as JavaScript with every suffix of the home tried as the rest
  Then  the two agree on each
```

</details>

<details>
<summary>Scenario: foldersBetween lists exactly the folders its contract names, on astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: foldersBetween lists exactly the folders its contract names, on astral characters and lone surrogates
  Given 312 paths under the data folders "", /h, /<lone high surrogate> and C:\<lone low surrogate>😀, with empty, astral and lone-surrogate names
  When  foldersBetween lists the folders between, and its contract runs as JavaScript over every prefix of the path
  Then  each listed folder meets the contract, and each prefix that meets it is listed
```

</details>

<details>
<summary>Scenario: isMarkFor holds exactly when its contract does, on astral characters and lone surrogates in the names and the text</summary>

```gherkin
@integration @passed
Scenario: isMarkFor holds exactly when its contract does, on astral characters and lone surrogates in the names and the text
  Given 10,998 texts, tools and versions with astral characters and lone surrogates in the names, the ids and the text
  When  isMarkFor decides, and its contract runs as JavaScript with every slice of the text tried as the id
  Then  the two agree on each
```

</details>

</details>

<details>
<summary>The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes</summary>

```mermaid
flowchart LR
    m[".pdd-kit-tool.json"] --> exact{"exactly one install's line for verus 0.2026.11.29?"}
    exact -- yes --> rm["--purge removes the folder"]
    exact -- "indented, extra keys, or another version" --> keep["kept"]
```

**Caption:** Only the exact one-line mark an install wrote lets --purge remove the folder; the same record laid out otherwise is kept. Value domain: Every input to the removal rules is a string, and no number crosses into them; the proofs read strings as Unicode characters, which agree with Node's UTF-16 on well-formed strings with the separator / or \; lone surrogates, which have no Lean reading, are sampled in Node tests of the rules on strings; a mark's text is read as latin1, one character per byte. The committed test: [`removal-rules.test.ts:1-173`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/removal-rules.test.ts#L1-L173).

**Formal spec**

[`removal-rules.ts:69-71`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L69-L71)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`removal-rules.ts:13-15`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L13-L15)

```typescript
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c >= " " && c <= "~" && c !== "\"" && c !== "\\")
```

[`removal-rules.ts:20-22`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L20-L22)

```typescript
export function isIdChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c === "-"))
```

[`removal-rules.ts:59-61`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L59-L61)

```typescript
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
```

**Tests**

<details>
<summary>Scenario: a tab is not a name character</summary>

```gherkin
@test @proved @spotNameCharTab
Scenario: a tab is not a name character
  Given the character tab
  When  the name rule checks it
  Then  it is not a name character
```

</details>

<details>
<summary>Scenario: a tab is not taken as a name character</summary>

```gherkin
@test @refuted @refuteNameCharTab
Scenario: a tab is not taken as a name character
  Given the character tab
  When  the name rule checks it
  Then  the claim that it is one does not prove
```

</details>

<details>
<summary>Scenario: a dash is an id character</summary>

```gherkin
@test @proved @spotIdCharDash
Scenario: a dash is an id character
  Given the character -
  When  the id rule checks it
  Then  it is an id character
```

</details>

<details>
<summary>Scenario: a dash is not refused</summary>

```gherkin
@test @refuted @refuteIdCharDash
Scenario: a dash is not refused
  Given the character -
  When  the id rule checks it
  Then  the claim that it is not one does not prove
```

</details>

<details>
<summary>Scenario: the line an install of verus 0.9 writes under id 4e5f</summary>

```gherkin
@test @proved @spotMarkLine
Scenario: the line an install of verus 0.9 writes under id 4e5f
  Given tool verus, version 0.9, id 4e5f
  When  markLine writes the line
  Then  it is {"tool":"verus","version":"0.9","id":"4e5f"} and a newline
```

</details>

<details>
<summary>Scenario: the line ends with its newline</summary>

```gherkin
@test @refuted @refuteMarkLine
Scenario: the line ends with its newline
  Given tool verus, version 0.9, id 4e5f
  When  markLine writes the line
  Then  the claim that it has no newline does not prove
```

</details>

<details>
<summary>Scenario: --purge takes the line an install wrote as the mark</summary>

```gherkin
@test @proved @spotPurgeAcceptsInstalledMark
Scenario: --purge takes the line an install wrote as the mark
  Given the text {"tool":"verus","version":"0.9","id":"4e5f-6a"} and a newline
  When  the purge mark rule reads it for verus 0.9
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the installed line is not refused</summary>

```gherkin
@test @refuted @refutePurgeAcceptsInstalledMark
Scenario: the installed line is not refused
  Given the text {"tool":"verus","version":"0.9","id":"4e5f-6a"} and a newline
  When  the purge mark rule reads it for verus 0.9
  Then  the claim that it refuses it does not prove
```

</details>

<details>
<summary>Scenario: verus 0.9's mark in verus 1.0's folder is no mark</summary>

```gherkin
@test @proved @spotPurgeRejectsOtherVersion
Scenario: verus 0.9's mark in verus 1.0's folder is no mark
  Given the text {"tool":"verus","version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for verus 1.0
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: another version's mark is not accepted</summary>

```gherkin
@test @refuted @refutePurgeRejectsOtherVersion
Scenario: another version's mark is not accepted
  Given the text {"tool":"verus","version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for verus 1.0
  Then  the claim that it accepts it does not prove
```

</details>

<details>
<summary>Scenario: the same record with a space is no mark</summary>

```gherkin
@test @proved @spotPurgeRejectsOtherLayout
Scenario: the same record with a space is no mark
  Given the text {"tool":"verus", "version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for verus 0.9
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: another layout is not accepted</summary>

```gherkin
@test @refuted @refutePurgeRejectsOtherLayout
Scenario: another layout is not accepted
  Given the text {"tool":"verus", "version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for verus 0.9
  Then  the claim that it accepts it does not prove
```

</details>

<details>
<summary>Scenario: a tool named with a tab has no mark the rule accepts</summary>

```gherkin
@test @proved @spotPurgeRejectsTabName
Scenario: a tool named with a tab has no mark the rule accepts
  Given the text {"tool":"ve<tab>rus","version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for ve<tab>rus 0.9
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: a tab name is not accepted by the rule</summary>

```gherkin
@test @refuted @refutePurgeRejectsTabName
Scenario: a tab name is not accepted by the rule
  Given the text {"tool":"ve<tab>rus","version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for ve<tab>rus 0.9
  Then  the claim that it accepts it does not prove
```

</details>

<details>
<summary>Scenario: the digit 0 is an id character</summary>

```gherkin
@test @proved @spotIdCharZero
Scenario: the digit 0 is an id character
  Given the character 0
  When  the id rule checks it
  Then  it is an id character
```

</details>

<details>
<summary>Scenario: 0 is not refused</summary>

```gherkin
@test @refuted @refuteIdCharZero
Scenario: 0 is not refused
  Given the character 0
  When  the id rule checks it
  Then  the claim that it is not one does not prove
```

</details>

<details>
<summary>Scenario: the digit 9 is an id character</summary>

```gherkin
@test @proved @spotIdCharNine
Scenario: the digit 9 is an id character
  Given the character 9
  When  the id rule checks it
  Then  it is an id character
```

</details>

<details>
<summary>Scenario: 9 is not refused</summary>

```gherkin
@test @refuted @refuteIdCharNine
Scenario: 9 is not refused
  Given the character 9
  When  the id rule checks it
  Then  the claim that it is not one does not prove
```

</details>

<details>
<summary>Scenario: an uppercase A is not an id character</summary>

```gherkin
@test @proved @spotIdCharUppercase
Scenario: an uppercase A is not an id character
  Given the character A
  When  the id rule checks it
  Then  it is not an id character
```

</details>

<details>
<summary>Scenario: A is not taken as an id character</summary>

```gherkin
@test @refuted @refuteIdCharUppercase
Scenario: A is not taken as an id character
  Given the character A
  When  the id rule checks it
  Then  the claim that it is one does not prove
```

</details>

<details>
<summary>Scenario: 4e5f-6a is an install's id</summary>

```gherkin
@test @proved @spotMarkIdHexAndDashes
Scenario: 4e5f-6a is an install's id
  Given the id 4e5f-6a
  When  the id check reads it
  Then  it is an id
```

</details>

<details>
<summary>Scenario: 4e5f-6a is not refused</summary>

```gherkin
@test @refuted @refuteMarkIdHexAndDashes
Scenario: 4e5f-6a is not refused
  Given the id 4e5f-6a
  When  the id check reads it
  Then  the claim that it is not an id does not prove
```

</details>

<details>
<summary>Scenario: a space is a name character</summary>

```gherkin
@test @proved @spotNameCharSpace
Scenario: a space is a name character
  Given the character space
  When  the name rule checks it
  Then  it is a name character
```

</details>

<details>
<summary>Scenario: a space is not refused</summary>

```gherkin
@test @refuted @refuteNameCharSpace
Scenario: a space is not refused
  Given the character space
  When  the name rule checks it
  Then  the claim that it is not one does not prove
```

</details>

<details>
<summary>Scenario: a tilde is a name character</summary>

```gherkin
@test @proved @spotNameCharTilde
Scenario: a tilde is a name character
  Given the character ~
  When  the name rule checks it
  Then  it is a name character
```

</details>

<details>
<summary>Scenario: a tilde is not refused</summary>

```gherkin
@test @refuted @refuteNameCharTilde
Scenario: a tilde is not refused
  Given the character ~
  When  the name rule checks it
  Then  the claim that it is not one does not prove
```

</details>

<details>
<summary>Scenario: verus is a plain name</summary>

```gherkin
@test @proved @spotPlainName
Scenario: verus is a plain name
  Given the name verus
  When  the plain-name check reads it
  Then  it is plain
```

</details>

<details>
<summary>Scenario: verus is not refused</summary>

```gherkin
@test @refuted @refutePlainName
Scenario: verus is not refused
  Given the name verus
  When  the plain-name check reads it
  Then  the claim that it is not plain does not prove
```

</details>

<details>
<summary>Scenario: a name that starts with a quote is not plain</summary>

```gherkin
@test @proved @spotPlainNameQuoteFirst
Scenario: a name that starts with a quote is not plain
  Given the name "verus
  When  the plain-name check reads it
  Then  it is not plain
```

</details>

<details>
<summary>Scenario: a leading quote is not accepted</summary>

```gherkin
@test @refuted @refutePlainNameQuoteFirst
Scenario: a leading quote is not accepted
  Given the name "verus
  When  the plain-name check reads it
  Then  the claim that it is plain does not prove
```

</details>

<details>
<summary>Scenario: an empty id is no id</summary>

```gherkin
@test @proved @spotMarkIdEmpty
Scenario: an empty id is no id
  Given the empty id
  When  the id check reads it
  Then  it is not an id
```

</details>

<details>
<summary>Scenario: the empty id is not accepted</summary>

```gherkin
@test @refuted @refuteMarkIdEmpty
Scenario: the empty id is not accepted
  Given the empty id
  When  the id check reads it
  Then  the claim that it is an id does not prove
```

</details>

<details>
<summary>Scenario: a one-character id is an id</summary>

```gherkin
@test @proved @spotMarkIdOneChar
Scenario: a one-character id is an id
  Given the id a
  When  the id check reads it
  Then  it is an id
```

</details>

<details>
<summary>Scenario: a one-character id is not refused</summary>

```gherkin
@test @refuted @refuteMarkIdOneChar
Scenario: a one-character id is not refused
  Given the id a
  When  the id check reads it
  Then  the claim that it is not an id does not prove
```

</details>

<details>
<summary>Scenario: a version that starts with a quote has no mark the rule accepts</summary>

```gherkin
@test @proved @spotPurgeRejectsQuotedVersion
Scenario: a version that starts with a quote has no mark the rule accepts
  Given the text {"tool":"verus","version":""1","id":"4e5f"} and a newline
  When  the purge mark rule reads it for verus "1
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: a quoted version is not accepted</summary>

```gherkin
@test @refuted @refutePurgeRejectsQuotedVersion
Scenario: a quoted version is not accepted
  Given the text {"tool":"verus","version":""1","id":"4e5f"} and a newline
  When  the purge mark rule reads it for verus "1
  Then  the claim that it accepts it does not prove
```

</details>

<details>
<summary>Scenario: a tool name that starts with a quote has no mark the rule accepts</summary>

```gherkin
@test @proved @spotPurgeRejectsQuotedTool
Scenario: a tool name that starts with a quote has no mark the rule accepts
  Given the text {"tool":""v","version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for "v 0.9
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: a quoted tool name is not accepted</summary>

```gherkin
@test @refuted @refutePurgeRejectsQuotedTool
Scenario: a quoted tool name is not accepted
  Given the text {"tool":""v","version":"0.9","id":"4e5f"} and a newline
  When  the purge mark rule reads it for "v 0.9
  Then  the claim that it accepts it does not prove
```

</details>

<details>
<summary>Scenario: --purge removes setup's record and the toolchains PDD Kit installed only after the person types purge, or with --yes</summary>

```gherkin
@integration @passed
Scenario: --purge removes setup's record and the toolchains PDD Kit installed only after the person types purge, or with --yes
  Given a toolchain folder PDD Kit marked
  When  pdd-kit uninstall --purge runs and the person types purge
  Then  the folder is removed
```

</details>

</details>

<details>
<summary>The folders between the data folder and a path are each of the path's ancestors strictly inside the data folder</summary>

```mermaid
flowchart LR
    p["/d/tools/verus/1.0"] --> a["/d/tools/verus"] --> b["/d/tools"] --> stop["/d: the data folder, left out"]
```

**Caption:** For /d/tools/verus/1.0 in the data folder /d, the folders between are /d/tools/verus and /d/tools. Value domain: Every input to the removal rules is a string, and no number crosses into them; the proofs read strings as Unicode characters, which agree with Node's UTF-16 on well-formed strings with the separator / or \; lone surrogates, which have no Lean reading, are sampled in Node tests of the rules on strings; a mark's text is read as latin1, one character per byte. The committed test: [`removal-rules.test.ts:1-173`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/test/removal-rules.test.ts#L1-L173).

**Formal spec**

[`removal-rules.ts:98-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/setup/src/removal-rules.ts#L98-L104)

```typescript
export function foldersBetween(data: string, path: string, separator: string): string[] {
  //@ type end nat
  //@ requires separator.length === 1
  //@ requires exists(rest: string, path === data + separator + rest)
  //@ requires path.length >= 1
  // The folders between the data folder and a path are each of the path's ancestors strictly inside the data folder
  //@ ensures forall(folder: string, folder in \result <==> (exists(rest: string, rest.length > 0 && path === folder + separator + rest) && exists(inner: string, inner.length > 0 && folder === data + separator + inner)))
```

**Tests**

<details>
<summary>Scenario: a one-letter folder with a one-letter folder in it is between</summary>

```gherkin
@test @proved @spotFoldersOfShortNames
Scenario: a one-letter folder with a one-letter folder in it is between
  Given data /h/.pdd-kit, path /h/.pdd-kit/t/a, separator /
  When  foldersBetween lists the folders between
  Then  the list holds /h/.pdd-kit/t
```

</details>

<details>
<summary>Scenario: a one-letter folder is not left out</summary>

```gherkin
@test @refuted @refuteFoldersOfShortNames
Scenario: a one-letter folder is not left out
  Given data /h/.pdd-kit, path /h/.pdd-kit/t/a, separator /
  When  foldersBetween lists the folders between
  Then  the claim that the list lacks /h/.pdd-kit/t does not prove
```

</details>

<details>
<summary>Scenario: the folders between ~/.pdd-kit and a toolchain's folder</summary>

```gherkin
@test @proved @spotFoldersOfToolchain
Scenario: the folders between ~/.pdd-kit and a toolchain's folder
  Given data /h/.pdd-kit, path /h/.pdd-kit/tools/verus/0.9, separator /
  When  foldersBetween lists the folders between
  Then  the list holds /h/.pdd-kit/tools and /h/.pdd-kit/tools/verus
```

</details>

<details>
<summary>Scenario: the data folder is never between</summary>

```gherkin
@test @refuted @refuteDataFolderBetween
Scenario: the data folder is never between
  Given data /h/.pdd-kit, path /h/.pdd-kit/tools/verus/0.9, separator /
  When  foldersBetween lists the folders between
  Then  the claim that the list holds /h/.pdd-kit does not prove, and its negation is proved
```

</details>

<details>
<summary>Scenario: the path itself is never between</summary>

```gherkin
@test @refuted @refuteToolchainFolderBetween
Scenario: the path itself is never between
  Given data /h/.pdd-kit, path /h/.pdd-kit/tools/verus/0.9, separator /
  When  foldersBetween lists the folders between
  Then  the claim that the list holds /h/.pdd-kit/tools/verus/0.9 does not prove, and its negation is proved
```

</details>

<details>
<summary>Scenario: none lie between ~/.pdd-kit and setup's record</summary>

```gherkin
@test @proved @spotNoFoldersOfRecord
Scenario: none lie between ~/.pdd-kit and setup's record
  Given data /h/.pdd-kit, path /h/.pdd-kit/setup.json, separator /
  When  foldersBetween lists the folders between
  Then  the list is empty
```

</details>

<details>
<summary>Scenario: no folder is between the data folder and its record</summary>

```gherkin
@test @refuted @refuteNoFoldersOfRecord
Scenario: no folder is between the data folder and its record
  Given data /h/.pdd-kit, path /h/.pdd-kit/setup.json, separator /
  When  foldersBetween lists the folders between
  Then  the claim that the list holds one does not prove
```

</details>

<details>
<summary>Scenario: the shortest path the rule takes has none between</summary>

```gherkin
@test @proved @spotNoFoldersOfSeparator
Scenario: the shortest path the rule takes has none between
  Given data "" (empty), path /, separator /
  When  foldersBetween lists the folders between
  Then  the list is empty
```

</details>

<details>
<summary>Scenario: no folder is between an empty data folder and its separator</summary>

```gherkin
@test @refuted @refuteNoFoldersOfSeparator
Scenario: no folder is between an empty data folder and its separator
  Given data "" (empty), path /, separator /
  When  foldersBetween lists the folders between
  Then  the claim that the list holds one does not prove
```

</details>

<details>
<summary>Scenario: on Windows the folders between are found by its separator</summary>

```gherkin
@test @proved @spotFoldersOnWindows
Scenario: on Windows the folders between are found by its separator
  Given data C:\Users\ann\.pdd-kit, path C:\Users\ann\.pdd-kit\tools\verus\0.9, separator \
  When  foldersBetween lists the folders between
  Then  the list holds C:\Users\ann\.pdd-kit\tools
```

</details>

<details>
<summary>Scenario: the Windows data folder is never between</summary>

```gherkin
@test @refuted @refuteFoldersOnWindows
Scenario: the Windows data folder is never between
  Given data C:\Users\ann\.pdd-kit, path C:\Users\ann\.pdd-kit\tools\verus\0.9, separator \
  When  foldersBetween lists the folders between
  Then  the claim that the list holds C:\Users\ann\.pdd-kit does not prove
```

</details>

</details>

<details>
<summary>Uninstall removes nothing without --yes when no one is there to ask</summary>

```mermaid
flowchart LR
    run["pdd-kit uninstall, no terminal"] --> yes{"--yes given?"}
    yes -- no --> none["nothing removed, exit 1"]
    yes -- yes --> go["removes what it listed"]
```

**Caption:** Run with no one at the terminal and no --yes, uninstall lists what it would remove and removes nothing.

**Tests**

<details>
<summary>Scenario: removes nothing without --yes when no one is there to ask</summary>

```gherkin
@integration @passed
Scenario: removes nothing without --yes when no one is there to ask
  Given PDD Kit installed and no terminal
  When  pdd-kit uninstall runs without --yes
  Then  nothing is removed
```

</details>

</details>

<details>
<summary>Uninstall removes from the installed copy only the files and links the installer recorded that still hold what it recorded, then the record and the folders left empty, and keeps everything else</summary>

```mermaid
flowchart LR
    inst["install.sh records 412 files"] --> rec["record"]
    edit["the person edits one file, adds notes.txt"] --> un["pdd-kit uninstall"]
    rec --> un --> out["removes 411, keeps the edited file and notes.txt"]
```

**Caption:** Of 412 recorded files, uninstall removes the 411 unchanged ones and keeps the edited one and the added notes.txt.

**Tests**

<details>
<summary>Scenario: removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains</summary>

```gherkin
@integration @passed
Scenario: removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains
  Given PDD Kit installed by install.sh
  When  pdd-kit uninstall --yes runs
  Then  the copy is removed
  And   the toolchains stay
```

</details>

<details>
<summary>Scenario: keeps a recorded file that changed, or one that a link took the folder of, while it asked</summary>

```gherkin
@integration @passed
Scenario: keeps a recorded file that changed, or one that a link took the folder of, while it asked
  Given a recorded file that changes while uninstall asks
  When  the person answers yes
  Then  that file stays
```

</details>

Still open: a record that holds a value other than a string for a regular file makes uninstall stop with a TypeError, as it always has. Should uninstall read such a record as no record? Until someone answers, the plan assumes a record holds only the strings the installer writes.

</details>

<details>
<summary>Every mark an install writes is one uninstall --purge accepts, and a tool whose name or version the mark rule doesn't cover gets no install, no mark and no purge</summary>

```mermaid
flowchart LR
    w["install writes the verus 1.0 mark with markLine"] --> core["isMarkFor in the core"] --> yes1["accepted"]
    w --> purge["isMarkFor in uninstall --purge"] --> yes2["accepted"]
    t["a tool named with a tab or a quote"] --> no["refused: no install, no mark, never purged"]
```

**Caption:** Both readers use the proved isMarkFor, so they accept the marks an install writes and refuse the test's malformed ones. A tool whose name holds a tab or a quote is never installed, so it never gets a mark. The rule checks an id's form, not its value.

**Tests**

<details>
<summary>Scenario: the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes</summary>

```gherkin
@integration @passed
Scenario: the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes
  Given the marks each install path writes, and marks with another layout, name or version, or a malformed id
  When  each reader checks them
  Then  all accept the written marks
  And   none accepts the malformed ones
```

</details>

<details>
<summary>Scenario: a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal</summary>

```gherkin
@integration @passed
Scenario: a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal
  Given folders of a tool named with a tab or a quote, each holding JSON.stringify's line as its mark
  When  the core's install runs
  And   uninstall --purge runs
  Then  the install refuses each
  And   uninstall --purge lists none of the folders for removal, and lists them as kept
```

</details>

<details>
<summary>Scenario: a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there</summary>

```gherkin
@integration @passed
Scenario: a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there
  Given a version holding a tab, a quote or a backslash
  When  pdd-kit installs it
  Then  the install is refused
  And   no folder or mark is made
```

</details>

Still open: the two rules live in two packages, core and setup, each proved against the same sentence; should setup import core's rule instead of keeping its own? Until someone answers, the plan assumes two proved copies, which a test keeps in agreement.

</details>

# Glossary

[Glossary](../../../glossary.md)
