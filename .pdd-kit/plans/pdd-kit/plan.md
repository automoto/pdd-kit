# PDD Kit Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** installs PDD Kit into a person's coding agents, routes each unit of code to a proof backend, runs that backend's pinned tools, and serves structural code search.
- **Entrypoints:**
  - `install.sh`, `install.ps1`, `install.cmd` → `install.sh`, `install.ps1`, `removable`, `recordEntries`, `planRemoval`: Installs or updates PDD Kit's copy, its command and its agents from a checked release, or from source when no release fits the machine.
  - `pdd-kit setup` → `runSetup`: Adds PDD Kit to each coding agent it finds on this machine, with that agent's own commands, or updates what it added.
  - `pdd-kit uninstall` → `runUninstall`, `removable`, `recordEntries`, `planRemoval`, `safeFolder`, `isMarkFor`, `foldersBetween`: Removes PDD Kit from each agent and from this machine, keeping anything PDD Kit can't show it made.
  - `pdd-kit` → `parseCommandLine`, `isCommandWord`, `routeLeadingWords`, `routeParsed`: Reads pdd-kit's command line and routes it to tool, mcp, setup, uninstall or help.
  - `pdd-kit tool backend` → `resolveBackend`, `subjectModel`, `inPlaceFirst`, `languageApplies`, `firstRoute`, `afterAnswer`: Names the proof backend that checks a unit of code, and why, or why none does.
  - `pdd-kit tool plan check` → `checkPlan`: Checks that a plan has the readable plan's shape and that its scenarios match the unit's tests.
  - `pdd-kit tool env`, `sessionEnvironment` → `formatSessionEnvironment`, `sessionEnvironment`, `shQuote`, `powershellQuote`, `shPathLine`, `powershellPathLine`: Gives an agent session the folders to put first on its PATH, the pinned Verus then pdd-kit's command, and prints them as shell lines.
  - `pdd-kit tool <backend> <tool>` → `runTool`, `isSafeGroupId`, `isMarkFor`, `markLine`: Runs one proof backend's tool, installing its pinned toolchain first when it is missing.
  - `pdd-kit mcp` → `runMcpServer`, `negotiateVersion`, `insideFolder`, `McpRootsSpec`: Serves the ast_grep tool to a coding agent over the Model Context Protocol on stdin and stdout.
  - `ast_grep` → `runAstGrep`, `validSkip`, `nextPageSkip`, `limitLine`: Searches code by its syntax tree, in 62 grammars, for agents with a PDD Kit extension and through pdd-kit mcp.
  - native `astGrep` → `ast_grep`, `page_size`, `page`, `translate`: The Rust search behind ast_grep: it walks the paths, parses each file and returns one ordered page of matches.
  - `pdd-kit tool verus scaffold` → `scaffoldCrate`, `is_one_name`, `first_not_one_name`: Adds Verus's layout and vstd dependency to a Rust crate, in place, so its code can be specified and proved.
  - `pdd-kit-atomic`, `pdd-kit-pi`, the OpenCode and Amp plugins, the session-start hook, `pdd-kit-mcp` → `pddKit`, `pddKit`, `pddKit`, `pddKit`, `session-env.mjs`, `pdd-kit-mcp`: Connects PDD Kit to an agent session: the ast_grep tool, the skills, the pldb server, and the pdd-kit command on the session's PATH.
  - `release.yml` → `release`: Builds one archive per platform from a version tag, checks and installs each, then publishes them with SHA256SUMS and build provenance.
  - `install.sh`, `pdd-kit uninstall` → `install.sh`, `runUninstall`: The installer records what it puts in its copy, and uninstall removes from the copy only what that record shows unchanged.
  - `pdd-kit tool <backend> <tool>`, `pdd-kit uninstall` → `pinnedToolHome`, `runUninstall`: An install marks the tool folder it made, and uninstall --purge removes a tool folder only by that mark.
  - `release.yml`, `install.sh` → `release`, `install.sh`: A release publishes checksums and provenance, and the installer installs an archive only when its checksum matches and, with a gh that can check attestations, its provenance too.
  - `pdd-kit mcp`, `ast_grep`, native `astGrep` → `runMcpServer`, `runAstGrep`, `ast_grep`: The MCP server, the tool and the native search together keep a roots-capable client's searches inside its roots.
  - `ast_grep`, native `astGrep` → `runAstGrep`, `ast_grep`, `validSkip`, `nextPageSkip`, `limitLine`: The tool pages the native search's ordered matches, and its limit line names where the next page starts.
  - `pdd-kit tool env`, `pdd-kit-atomic`, `pdd-kit-pi`, the OpenCode plugin → `sessionEnvironment`, `pddKit`, `pddKit`, `pddKit`: Every agent session, with an extension or a session hook, gets its PATH from the one sessionEnvironment.

```mermaid
flowchart LR
    rel["release.yml: archives, SHA256SUMS, provenance"] --> inst["installers"]
    inst --> copy[("installed copy + record")]
    inst --> setup["pdd-kit setup"] --> agents["agents: extensions and plugins"]
    agents --> env["sessionEnvironment"]
    agents --> mcp["pdd-kit mcp"] --> ag["ast_grep + native search"]
    agents --> tool["pdd-kit tool: backend, plan check, a backend's tool"]
    tool --> tools[("tools folder + marks")]
    un["pdd-kit uninstall"] --> copy
    un --> tools
```

**Caption:** How the entrypoints reach each other: a release feeds the installers, the installers fill the installed copy and set up the agents, each agent session reaches pdd-kit's commands, and uninstall reads what the installers and the tool installs left behind.

# Entrypoints

## 1. `install.sh`, `install.ps1`, `install.cmd` → [`install.sh`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/scripts/install.sh#L1-L462), [`install.ps1`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/scripts/install.ps1#L1-L570), [`removable`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L31-L39), [`recordEntries`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L45-L68), [`planRemoval`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L99)

- **Description:** Installs or updates PDD Kit's copy, its command and its agents from a checked release, or from source when no release fits the machine.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`copy-plan.ts:45-52`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L45-L52)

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

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L83)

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

[`copy-plan.ts:31-33`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L31-L33)

```typescript
export function removable(recorded: Map<string, string>, found: Found): boolean {
  // Note: the rule planRemoval applies to each entry, and removeCopy applies again to each file just before it goes.
  //@ ensures \result === (recorded.has(found.name) && ((found.kind === "file" && recorded.get(found.name) === "sha256:" + found.digestOrTarget) || (found.kind === "link" && recorded.get(found.name) === "link:" + found.digestOrTarget)))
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

**Caption:** Of a copy with one file, one link, a .git folder and a pipe, the record lists the file by its SHA-256 and the link by its target, and leaves the .git and the pipe out.

**Formal spec**

[`copy-plan.ts:45-52`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L45-L52)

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

**Caption:** A file whose SHA-256 still matches the record is planned for removal; one that changed since the install is kept and named.

**Formal specs**

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L83)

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

[`copy-plan.ts:31-33`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L31-L33)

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

## 2. `pdd-kit setup` → [`runSetup`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/index.ts#L75-L123)

- **Description:** Adds PDD Kit to each coding agent it finds on this machine, with that agent's own commands, or updates what it added.

### Invariants

<details>
<summary>Setup never takes a program from a relative PATH entry</summary>

```mermaid
flowchart LR
    path["PATH = ./bin:/usr/bin"] --> pick{"an absolute folder?"}
    pick -- "./bin: no" --> skip["skipped"]
    pick -- "/usr/bin: yes" --> use["claude found in /usr/bin"]
```

**Caption:** With PATH ./bin:/usr/bin, setup skips ./bin and runs the agent from /usr/bin.

**Tests**

<details>
<summary>Scenario: never takes a program from a relative PATH entry</summary>

```gherkin
@integration @passed
Scenario: never takes a program from a relative PATH entry
  Given PATH holds ./bin, with a program named claude in it, before /usr/bin
  When  pdd-kit setup runs
  Then  it never runs ./bin/claude
```

</details>

</details>

<details>
<summary>Setup never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source</summary>

```mermaid
flowchart LR
    found["a plugin named pdd-kit from github.com/someone/fork"] --> ours{"from PDD Kit's own source?"}
    ours -- no --> keep["left as it is, and named"]
    ours -- yes --> upd["updated"]
```

**Caption:** A pdd-kit plugin that another source installed is left as it is.

**Tests**

<details>
<summary>Scenario: never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source</summary>

```gherkin
@integration @passed
Scenario: never takes over or removes a marketplace, server, extension, power or plugin named pdd-kit from another source
  Given an agent holds a plugin named pdd-kit from another source
  When  pdd-kit setup runs
  Then  that plugin is unchanged
```

</details>

</details>

## 3. `pdd-kit uninstall` → [`runUninstall`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L206-L347), [`removable`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L31-L39), [`recordEntries`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L45-L68), [`planRemoval`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L99), [`safeFolder`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L86-L91), [`isMarkFor`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L69-L79), [`foldersBetween`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L98-L115)

- **Description:** Removes PDD Kit from each agent and from this machine, keeping anything PDD Kit can't show it made.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L83)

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

[`copy-plan.ts:31-33`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L31-L33)

```typescript
export function removable(recorded: Map<string, string>, found: Found): boolean {
  // Note: the rule planRemoval applies to each entry, and removeCopy applies again to each file just before it goes.
  //@ ensures \result === (recorded.has(found.name) && ((found.kind === "file" && recorded.get(found.name) === "sha256:" + found.digestOrTarget) || (found.kind === "link" && recorded.get(found.name) === "link:" + found.digestOrTarget)))
```

[`removal-rules.ts:86-88`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L86-L88)

```typescript
export function safeFolder(target: string, home: string, root: string, separator: string): boolean {
  // The folder rule never allows removing a filesystem root, the home folder, or a folder that holds the home folder
  //@ ensures \result <==> (target !== root && target !== home && !exists(rest: string, home === target + separator + rest))
```

[`removal-rules.ts:69-71`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L69-L71)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`removal-rules.ts:98-103`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L98-L103)

```typescript
export function foldersBetween(data: string, path: string, separator: string): string[] {
  //@ type end nat
  //@ requires separator.length === 1
  //@ requires exists(rest: string, path === data + separator + rest)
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

**Caption:** A link that still points where the record says is planned for removal; a retargeted one is kept.

**Formal specs**

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L83)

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

[`copy-plan.ts:31-33`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L31-L33)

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

**Caption:** Three entries in, three out: each one lands in remove or keep, never both.

**Formal spec**

[`copy-plan.ts:74-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L74-L83)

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

**Caption:** With the home at /home/ada, the rule refuses /, /home/ada and /home, and allows /home/ada/.pdd-kit/app.

**Formal spec**

[`removal-rules.ts:86-88`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L86-L88)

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
<summary>Scenario: decides which folders are safe to remove as the comparison before the rule did</summary>

```gherkin
@integration @passed
Scenario: decides which folders are safe to remove as the comparison before the rule did
  Given 14 targets and homes, with POSIX, drive, UNC and non-BMP names
  When  safeFolder and the old comparison decide
  Then  they agree on each
```

</details>

<details>
<summary>Scenario: reads a mark as uninstall did before the rule, for every name the rule covers</summary>

```gherkin
@integration @passed
Scenario: reads a mark as uninstall did before the rule, for every name the rule covers
  Given 4 plain names and 12 texts each, laid out right and wrong
  When  isMarkFor on the latin1 text and the old regex with byte compare decide
  Then  they agree on each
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

</details>

<details>
<summary>The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes</summary>

```mermaid
flowchart LR
    m[".pdd-kit-tool.json"] --> exact{"exactly one install's line for verus 0.2026.11.29?"}
    exact -- yes --> rm["--purge removes the folder"]
    exact -- "indented, extra keys, or another version" --> keep["kept"]
```

**Caption:** Only the exact one-line mark an install wrote lets --purge remove the folder; the same record laid out otherwise is kept.

**Formal spec**

[`removal-rules.ts:69-71`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L69-L71)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The purge mark rule accepts a tool folder's mark only when it is exactly the one line an install of that tool and version writes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`removal-rules.ts:13-15`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L13-L15)

```typescript
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c >= " " && c <= "~" && c !== "\"" && c !== "\\")
```

[`removal-rules.ts:20-22`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L20-L22)

```typescript
export function isIdChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c === "-"))
```

[`removal-rules.ts:59-61`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L59-L61)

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

**Caption:** For /d/tools/verus/1.0 in the data folder /d, the folders between are /d/tools/verus and /d/tools.

**Formal spec**

[`removal-rules.ts:98-103`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/removal-rules.ts#L98-L103)

```typescript
export function foldersBetween(data: string, path: string, separator: string): string[] {
  //@ type end nat
  //@ requires separator.length === 1
  //@ requires exists(rest: string, path === data + separator + rest)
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

## 4. `pdd-kit` → [`parseCommandLine`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli.ts#L84-L104), [`isCommandWord`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L24-L27), [`routeLeadingWords`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L33-L48), [`routeParsed`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L54-L94)

- **Description:** Reads pdd-kit's command line and routes it to tool, mcp, setup, uninstall or help.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`cli-route.ts:33-41`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L33-L41)

```typescript
export function routeLeadingWords(args: string[]): LeadingRoute {
  // The command line rule hands every word after tool to the tool unchanged, options included
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  // The command line rule hands every word after setup or uninstall to setup unchanged
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
```

[`cli-route.ts:54-71`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L54-L71)

```typescript
export function routeParsed(positionals: string[], help: boolean, version: boolean): RoutedRequest {
  // The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error
  //@ ensures positionals.length > 0 && !isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "pdd-kit has no command \"" + positionals[0] + "\"." }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && !isCommandWord(positionals[1]) ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals[1] + "\"." }
  //@ ensures version && positionals.length === 0 ==> \result === { command: "version" }
  //@ ensures version && positionals.length > 0 && isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "--version takes no command." }
  //@ ensures !version && positionals.length === 0 && help ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 0 && !help ==> \result === { command: "usage-error", problem: "Name a command." }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "tool" && help ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "tool" && !(positionals.length === 1 && help) ==> \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "mcp" && help ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "mcp" && !help ==> \result === { command: "mcp" }
  //@ ensures !version && positionals.length > 1 && positionals[0] === "mcp" && !help ==> \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"" + positionals.slice(1).join(" ") + "\"." }
  //@ ensures !version && positionals.length === 1 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "tool" ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "mcp" ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && (positionals[1] === "help" || positionals[1] === "setup" || positionals[1] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length > 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals.slice(1).join(" ") + "\"." }
```

[`cli-route.ts:24-25`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L24-L25)

```typescript
export function isCommandWord(word: string): boolean {
  //@ ensures \result <==> word === "tool" || word === "mcp" || word === "setup" || word === "uninstall" || word === "help"
```

</details>

### Invariants

<details>
<summary>The command line rule hands every word after tool to the tool unchanged, options included</summary>

```mermaid
flowchart LR
    argv["tool verus report --axioms src/lib.rs"] --> route["command line rule"] --> tool["tool gets: verus report --axioms src/lib.rs"]
```

**Caption:** Everything after tool, the option --axioms included, reaches the tool as it was typed.

**Formal spec**

[`cli-route.ts:33-41`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L33-L41)

```typescript
export function routeLeadingWords(args: string[]): LeadingRoute {
  // The command line rule hands every word after tool to the tool unchanged, options included
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
```

**Tests**

<details>
<summary>Scenario: pdd-kit tool hands the tool its options as they are, --help included</summary>

```gherkin
@test @proved @spotToolKeepsOptions
Scenario: pdd-kit tool hands the tool its options as they are, --help included
  Given the words tool verus --help -x --
  When  the command line rule routes the words before parseArgs
  Then  the request is tool with the words verus --help -x --
```

</details>

<details>
<summary>Scenario: an option before tool leaves the words to parseArgs</summary>

```gherkin
@test @proved @spotOptionFirstParses
Scenario: an option before tool leaves the words to parseArgs
  Given the words --help tool
  When  the command line rule routes the words before parseArgs
  Then  parseArgs reads the words
```

</details>

<details>
<summary>Scenario: tool drops its options</summary>

```gherkin
@test @refuted @refuteToolDropsOptions
Scenario: tool drops its options
  Given the words tool verus --help
  When  the command line rule routes the words before parseArgs
  Then  the request is tool with the word verus alone
```

</details>

<details>
<summary>Scenario: pdd-kit tool with nothing after it hands the tool no words</summary>

```gherkin
@test @proved @spotToolAlone
Scenario: pdd-kit tool with nothing after it hands the tool no words
  Given the words tool
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "tool", args: [] }
```

</details>

<details>
<summary>Scenario: no words at all leave parseArgs to read them</summary>

```gherkin
@test @proved @spotNoWordsParse
Scenario: no words at all leave parseArgs to read them
  Given the words no words
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

<details>
<summary>Scenario: help tool leaves parseArgs to read the words</summary>

```gherkin
@test @proved @spotHelpToolParse
Scenario: help tool leaves parseArgs to read the words
  Given the words help tool
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

<details>
<summary>Scenario: help alone leaves parseArgs to read it</summary>

```gherkin
@test @proved @spotHelpAloneParse
Scenario: help alone leaves parseArgs to read it
  Given the words help
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

<details>
<summary>Scenario: a second word other than setup or uninstall after help leaves parseArgs to read them</summary>

```gherkin
@test @proved @spotSetupHelpWord
Scenario: a second word other than setup or uninstall after help leaves parseArgs to read them
  Given the words help mcp
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

</details>

<details>
<summary>The command line rule hands every word after setup or uninstall to setup unchanged</summary>

```mermaid
flowchart LR
    argv["uninstall --purge --yes"] --> route["command line rule"] --> setup["setup package gets: --purge --yes"]
```

**Caption:** uninstall --purge --yes reaches the setup package as --purge --yes.

**Formal spec**

[`cli-route.ts:33-41`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L33-L41)

```typescript
export function routeLeadingWords(args: string[]): LeadingRoute {
  //@ ensures args.length > 0 && args[0] === "tool" ==> \result === { command: "tool", args: args.slice(1) }
  // The command line rule hands every word after setup or uninstall to setup unchanged
  //@ ensures args.length > 0 && args[0] === "setup" ==> \result === { command: "setup", args: args.slice(1) }
  //@ ensures args.length > 0 && args[0] === "uninstall" ==> \result === { command: "uninstall", args: args.slice(1) }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "setup" ==> \result === { command: "setup", args: ["--help"] }
  //@ ensures args.length === 2 && args[0] === "help" && args[1] === "uninstall" ==> \result === { command: "uninstall", args: ["--help"] }
  //@ ensures (args.length === 0 || (args[0] !== "tool" && args[0] !== "setup" && args[0] !== "uninstall")) && !(args.length === 2 && args[0] === "help" && (args[1] === "setup" || args[1] === "uninstall")) ==> \result === { command: "parse" }
```

**Tests**

<details>
<summary>Scenario: pdd-kit setup hands setup every word after it, options it doesn't know included</summary>

```gherkin
@test @proved @spotSetupKeepsWords
Scenario: pdd-kit setup hands setup every word after it, options it doesn't know included
  Given the words setup --dry-run --agents claude --no-such-option
  When  the command line rule routes the words before parseArgs
  Then  the request is setup with the words --dry-run --agents claude --no-such-option
```

</details>

<details>
<summary>Scenario: pdd-kit uninstall hands setup every word after it</summary>

```gherkin
@test @proved @spotUninstallKeepsWords
Scenario: pdd-kit uninstall hands setup every word after it
  Given the words uninstall --yes --purge
  When  the command line rule routes the words before parseArgs
  Then  the request is uninstall with the words --yes --purge
```

</details>

<details>
<summary>Scenario: pdd-kit help uninstall asks uninstall for its own help</summary>

```gherkin
@test @proved @spotHelpUninstall
Scenario: pdd-kit help uninstall asks uninstall for its own help
  Given the words help uninstall
  When  the command line rule routes the words before parseArgs
  Then  the request is uninstall with the word --help
```

</details>

<details>
<summary>Scenario: setup's options are read by parseArgs first</summary>

```gherkin
@test @refuted @refuteSetupParsed
Scenario: setup's options are read by parseArgs first
  Given the words setup --help
  When  the command line rule routes the words before parseArgs
  Then  parseArgs reads the words
```

</details>

<details>
<summary>Scenario: pdd-kit setup alone hands setup no words</summary>

```gherkin
@test @proved @spotSetupAlone
Scenario: pdd-kit setup alone hands setup no words
  Given the words setup
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "setup", args: [] }
```

</details>

<details>
<summary>Scenario: pdd-kit uninstall alone hands setup no words</summary>

```gherkin
@test @proved @spotUninstallAlone
Scenario: pdd-kit uninstall alone hands setup no words
  Given the words uninstall
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "uninstall", args: [] }
```

</details>

<details>
<summary>Scenario: pdd-kit help setup asks setup for its own help</summary>

```gherkin
@test @proved @spotHelpSetup
Scenario: pdd-kit help setup asks setup for its own help
  Given the words help setup
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "setup", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: help setup with a word after it leaves parseArgs to read them</summary>

```gherkin
@test @proved @spotHelpSetupMoreParse
Scenario: help setup with a word after it leaves parseArgs to read them
  Given the words help setup x
  When  the command line rule routes the words before parseArgs
  Then  the request is { command: "parse" }
```

</details>

</details>

<details>
<summary>The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error</summary>

```mermaid
flowchart LR
    argv["pdd-kit instal"] --> known{"tool, mcp, setup, uninstall or help?"}
    known -- no --> err["usage error"]
    known -- yes --> run["routed"]
```

**Caption:** A mistyped command, instal, is a usage error rather than a guess.

**Formal specs**

[`cli-route.ts:54-71`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L54-L71)

```typescript
export function routeParsed(positionals: string[], help: boolean, version: boolean): RoutedRequest {
  // The command line rule makes a first word, or a help topic, that names no pdd-kit command a usage error
  //@ ensures positionals.length > 0 && !isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "pdd-kit has no command \"" + positionals[0] + "\"." }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && !isCommandWord(positionals[1]) ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals[1] + "\"." }
  //@ ensures version && positionals.length === 0 ==> \result === { command: "version" }
  //@ ensures version && positionals.length > 0 && isCommandWord(positionals[0]) ==> \result === { command: "usage-error", problem: "--version takes no command." }
  //@ ensures !version && positionals.length === 0 && help ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 0 && !help ==> \result === { command: "usage-error", problem: "Name a command." }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "tool" && help ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "tool" && !(positionals.length === 1 && help) ==> \result === { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
  //@ ensures !version && positionals.length > 0 && positionals[0] === "mcp" && help ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 1 && positionals[0] === "mcp" && !help ==> \result === { command: "mcp" }
  //@ ensures !version && positionals.length > 1 && positionals[0] === "mcp" && !help ==> \result === { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"" + positionals.slice(1).join(" ") + "\"." }
  //@ ensures !version && positionals.length === 1 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "tool" ==> \result === { command: "tool", args: ["--help"] }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && positionals[1] === "mcp" ==> \result === { command: "help", topic: "mcp" }
  //@ ensures !version && positionals.length === 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") && (positionals[1] === "help" || positionals[1] === "setup" || positionals[1] === "uninstall") ==> \result === { command: "help", topic: undefined }
  //@ ensures !version && positionals.length > 2 && (positionals[0] === "help" || positionals[0] === "setup" || positionals[0] === "uninstall") ==> \result === { command: "usage-error", problem: "pdd-kit help takes one command, not \"" + positionals.slice(1).join(" ") + "\"." }
```

[`cli-route.ts:24-25`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli-route.ts#L24-L25)

```typescript
export function isCommandWord(word: string): boolean {
  //@ ensures \result <==> word === "tool" || word === "mcp" || word === "setup" || word === "uninstall" || word === "help"
```

**Tests**

<details>
<summary>Scenario: a command pdd-kit doesn't have is a usage error that names it</summary>

```gherkin
@test @proved @spotUnknownCommand
Scenario: a command pdd-kit doesn't have is a usage error that names it
  Given the positionals provision
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit has no command "provision".
```

</details>

<details>
<summary>Scenario: an unknown command is a usage error even with --help and --version</summary>

```gherkin
@test @proved @spotUnknownCommandBeatsOptions
Scenario: an unknown command is a usage error even with --help and --version
  Given the positionals provision tool, with --help and --version
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit has no command "provision".
```

</details>

<details>
<summary>Scenario: pdd-kit help with a topic that names no command is a usage error</summary>

```gherkin
@test @proved @spotUnknownHelpTopic
Scenario: pdd-kit help with a topic that names no command is a usage error
  Given the positionals help provision
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit help takes one command, not "provision".
```

</details>

<details>
<summary>Scenario: uninstall names a pdd-kit command, and Uninstall, in another case, names none</summary>

```gherkin
@test @proved @spotCommandWords
Scenario: uninstall names a pdd-kit command, and Uninstall, in another case, names none
  Given the words uninstall and Uninstall
  When  the command line rule checks each
  Then  uninstall names a command and Uninstall names none
```

</details>

<details>
<summary>Scenario: pdd-kit --help tool is the tool's own help</summary>

```gherkin
@test @proved @spotHelpTool
Scenario: pdd-kit --help tool is the tool's own help
  Given the positionals tool, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is tool with the word --help
```

</details>

<details>
<summary>Scenario: pdd-kit help mcp is the mcp help</summary>

```gherkin
@test @proved @spotHelpMcp
Scenario: pdd-kit help mcp is the mcp help
  Given the positionals help mcp
  When  the command line rule routes what parseArgs read
  Then  the request is help with the topic mcp
```

</details>

<details>
<summary>Scenario: pdd-kit mcp --help prints the mcp help, whatever words follow mcp</summary>

```gherkin
@test @proved @spotMcpHelpWithWords
Scenario: pdd-kit mcp --help prints the mcp help, whatever words follow mcp
  Given the positionals mcp provision, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is help with the topic mcp
```

</details>

<details>
<summary>Scenario: pdd-kit mcp with words after it is a usage error that quotes them</summary>

```gherkin
@test @proved @spotMcpWords
Scenario: pdd-kit mcp with words after it is a usage error that quotes them
  Given the positionals mcp a b
  When  the command line rule routes what parseArgs read
  Then  the request is the usage error pdd-kit mcp takes no arguments, not "a b".
```

</details>

<details>
<summary>Scenario: an unknown command with --help prints the help</summary>

```gherkin
@test @refuted @refuteUnknownCommandIsHelp
Scenario: an unknown command with --help prints the help
  Given the positionals provision, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is help
```

</details>

<details>
<summary>Scenario: an unknown help topic prints the help</summary>

```gherkin
@test @refuted @refuteUnknownHelpTopicIsHelp
Scenario: an unknown help topic prints the help
  Given the positionals help provision
  When  the command line rule routes what parseArgs read
  Then  the request is help
```

</details>

<details>
<summary>Scenario: --version alone is the version</summary>

```gherkin
@test @proved @spotVersion
Scenario: --version alone is the version
  Given no positionals, with --version
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "version" }
```

</details>

<details>
<summary>Scenario: --version with a command is a usage error</summary>

```gherkin
@test @proved @spotVersionWithCommand
Scenario: --version with a command is a usage error
  Given the positionals tool, with --version
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "--version takes no command." }
```

</details>

<details>
<summary>Scenario: --help alone is the help</summary>

```gherkin
@test @proved @spotHelpNoCommand
Scenario: --help alone is the help
  Given no positionals, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: no command at all is a usage error</summary>

```gherkin
@test @proved @spotNameACommand
Scenario: no command at all is a usage error
  Given no positionals
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "Name a command." }
```

</details>

<details>
<summary>Scenario: tool after an option, with no --help, is a usage error</summary>

```gherkin
@test @proved @spotToolNotFirst
Scenario: tool after an option, with no --help, is a usage error
  Given the positionals tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
```

</details>

<details>
<summary>Scenario: tool with --help and words after it is a usage error</summary>

```gherkin
@test @proved @spotToolHelpWords
Scenario: tool with --help and words after it is a usage error
  Given the positionals tool verus, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit tool comes first, with nothing before it: pdd-kit tool <backend> <tool> [args…]." }
```

</details>

<details>
<summary>Scenario: mcp --help is the mcp help</summary>

```gherkin
@test @proved @spotMcpHelpAlone
Scenario: mcp --help is the mcp help
  Given the positionals mcp, with --help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: "mcp" }
```

</details>

<details>
<summary>Scenario: mcp alone serves MCP</summary>

```gherkin
@test @proved @spotMcpAlone
Scenario: mcp alone serves MCP
  Given the positionals mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "mcp" }
```

</details>

<details>
<summary>Scenario: mcp with one word after it is a usage error that quotes it</summary>

```gherkin
@test @proved @spotMcpOneWord
Scenario: mcp with one word after it is a usage error that quotes it
  Given the positionals mcp a
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit mcp takes no arguments, not \"a\"." }
```

</details>

<details>
<summary>Scenario: help alone is the help</summary>

```gherkin
@test @proved @spotHelpAlone
Scenario: help alone is the help
  Given the positionals help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup alone after parseArgs is the help</summary>

```gherkin
@test @proved @spotSetupHelpOnly
Scenario: setup alone after parseArgs is the help
  Given the positionals setup
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: uninstall alone after parseArgs is the help</summary>

```gherkin
@test @proved @spotUninstallHelpOnly
Scenario: uninstall alone after parseArgs is the help
  Given the positionals uninstall
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup with tool after it is the tool's help</summary>

```gherkin
@test @proved @spotSetupTopicTool
Scenario: setup with tool after it is the tool's help
  Given the positionals setup tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "tool", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: uninstall with tool after it is the tool's help</summary>

```gherkin
@test @proved @spotUninstallTopicTool
Scenario: uninstall with tool after it is the tool's help
  Given the positionals uninstall tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "tool", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: help tool after parseArgs is the tool's help</summary>

```gherkin
@test @proved @spotHelpTopicTool
Scenario: help tool after parseArgs is the tool's help
  Given the positionals help tool
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "tool", args: ["--help"] }
```

</details>

<details>
<summary>Scenario: setup with mcp after it is the mcp help</summary>

```gherkin
@test @proved @spotSetupTopicMcp
Scenario: setup with mcp after it is the mcp help
  Given the positionals setup mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: "mcp" }
```

</details>

<details>
<summary>Scenario: uninstall with mcp after it is the mcp help</summary>

```gherkin
@test @proved @spotUninstallTopicMcp
Scenario: uninstall with mcp after it is the mcp help
  Given the positionals uninstall mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: "mcp" }
```

</details>

<details>
<summary>Scenario: help help is the help</summary>

```gherkin
@test @proved @spotHelpTopicHelp
Scenario: help help is the help
  Given the positionals help help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: help setup after parseArgs is the help</summary>

```gherkin
@test @proved @spotHelpTopicSetup
Scenario: help setup after parseArgs is the help
  Given the positionals help setup
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup uninstall after parseArgs is the help</summary>

```gherkin
@test @proved @spotSetupTopicUninstall
Scenario: setup uninstall after parseArgs is the help
  Given the positionals setup uninstall
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: uninstall help after parseArgs is the help</summary>

```gherkin
@test @proved @spotUninstallTopicHelp
Scenario: uninstall help after parseArgs is the help
  Given the positionals uninstall help
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "help", topic: undefined }
```

</details>

<details>
<summary>Scenario: setup with a word that names no command after it is a usage error</summary>

```gherkin
@test @proved @spotSetupTopicUnknown
Scenario: setup with a word that names no command after it is a usage error
  Given the positionals setup provision
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
```

</details>

<details>
<summary>Scenario: uninstall with a word that names no command after it is a usage error</summary>

```gherkin
@test @proved @spotUninstallTopicUnknown
Scenario: uninstall with a word that names no command after it is a usage error
  Given the positionals uninstall provision
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"provision\"." }
```

</details>

<details>
<summary>Scenario: help with two words after it is a usage error that quotes both</summary>

```gherkin
@test @proved @spotHelpTwoTopics
Scenario: help with two words after it is a usage error that quotes both
  Given the positionals help tool mcp
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"tool mcp\"." }
```

</details>

<details>
<summary>Scenario: setup with two words after it is a usage error that quotes both</summary>

```gherkin
@test @proved @spotSetupTwoTopics
Scenario: setup with two words after it is a usage error that quotes both
  Given the positionals setup a b
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }
```

</details>

<details>
<summary>Scenario: uninstall with two words after it is a usage error that quotes both</summary>

```gherkin
@test @proved @spotUninstallTwoTopics
Scenario: uninstall with two words after it is a usage error that quotes both
  Given the positionals uninstall a b
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit help takes one command, not \"a b\"." }
```

</details>

<details>
<summary>Scenario: an unknown command with --version names the command</summary>

```gherkin
@test @proved @spotUnknownWithVersion
Scenario: an unknown command with --version names the command
  Given the positionals provision, with --version
  When  the command line rule routes what parseArgs read
  Then  the request is { command: "usage-error", problem: "pdd-kit has no command \"provision\"." }
```

</details>

Still open: pdd-kit mcp --help foo prints the mcp help and ignores foo; the rule claims only the first word and a help topic.

</details>

<details>
<summary>pdd-kit exits 2 on a usage error and says where the commands are listed</summary>

```mermaid
flowchart LR
    err["usage error: no command instal"] --> out["stderr: Run pdd-kit help ..."] --> code["exit 2"]
```

**Caption:** A usage error prints the hint to stderr and exits 2.

**Tests**

<details>
<summary>Scenario: a command pdd-kit doesn't have exits 2 and says where the commands are listed</summary>

```gherkin
@integration @passed
Scenario: a command pdd-kit doesn't have exits 2 and says where the commands are listed
  Given pdd-kit installed
  When  pdd-kit instal runs
  Then  it exits 2
  And   stderr names pdd-kit help
```

</details>

</details>

## 5. `pdd-kit tool backend` → [`resolveBackend`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/resolve.ts#L180-L221), [`subjectModel`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L23-L32), [`inPlaceFirst`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L35-L39), [`languageApplies`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L42-L46), [`firstRoute`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L53-L92), [`afterAnswer`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L99-L125)

- **Description:** Names the proof backend that checks a unit of code, and why, or why none does.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L53-L83)

```typescript
export function firstRoute(
  hasPlan: boolean,
  plan: string,
  hasUnitSetting: boolean,
  unitSetting: string,
  subject: SubjectOrNone,
  hasLanguageSetting: boolean,
  languageSetting: string,
  hasLanguageDefault: boolean,
  languageDefault: string,
): Route {
  // The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it
  //@ ensures \result.via === "plan" <==> hasPlan
  //@ ensures \result.via === "plan" ==> \result.backend === plan
  //@ ensures \result.via === "unit-setting" <==> (!hasPlan && hasUnitSetting)
  //@ ensures \result.via === "unit-setting" ==> \result.backend === unitSetting
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures \result.via === "subject-model" <==> (!hasPlan && !hasUnitSetting && subject === "protocol")
  //@ ensures \result.via === "subject-model" ==> \result.backend === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result.via === "language-setting" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && hasLanguageSetting)
  //@ ensures \result.via === "language-setting" ==> \result.backend === languageSetting
  //@ ensures \result.via === "language-default" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault)
  //@ ensures \result.via === "language-default" ==> \result.backend === languageDefault
  //@ ensures (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine" ==> \result.model === "tla"
  //@ ensures \result.model !== "" ==> (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine"
  //@ ensures \result.via === "no-language-model" <==> (!hasPlan && !hasUnitSetting && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "no-language-model" ==> \result.backend === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures \result.via === "none" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "none" ==> \result.backend === "" && \result.model === ""
```

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L99-L115)

```typescript
export function afterAnswer(route: Route, ok: boolean, first: boolean, hasFallback: boolean, fallback: string, tried: string[]): Next {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result.action === "accept" <==> ok
  //@ ensures \result.action === "model" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && first && route.model !== "" && !(route.model in tried))
  //@ ensures \result.action === "model" ==> \result.backend === route.model
  // The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it
  //@ ensures \result.action === "stop" <==> (!ok && (route.via === "plan" || route.via === "unit-setting"))
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures \result.action === "trusted" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && !hasFallback)
  //@ ensures \result.action === "fallback" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && hasFallback && !(fallback in tried))
  //@ ensures \result.action === "fallback" ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && ((first && route.model !== "" && route.model in tried) || ((!first || route.model === "") && hasFallback && fallback in tried)))
  //@ ensures \result.action === "repeat" && first && route.model !== "" ==> \result.backend === route.model
  //@ ensures \result.action === "repeat" && (!first || route.model === "") ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" ==> \result.backend in tried
  //@ ensures (\result.action === "model" || \result.action === "fallback") ==> !(\result.backend in tried)
  //@ ensures (\result.action === "accept" || \result.action === "stop" || \result.action === "trusted") ==> \result.backend === ""
```

[`route-rules.ts:42-44`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L42-L44)

```typescript
export function languageApplies(hasPlan: boolean, hasUnitSetting: boolean, subject: SubjectOrNone): boolean {
  // Note: the caller reads the language setting and the default only when this holds, as the code before the rule did.
  //@ ensures \result <==> (!hasPlan && !hasUnitSetting && subject !== "protocol")
```

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures subject === "protocol" ==> \result === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures subject === "state-machine" ==> \result === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

[`route-rules.ts:35-37`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L35-L37)

```typescript
export function inPlaceFirst(subject: SubjectOrNone): boolean {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result <==> subject === "state-machine"
```

</details>

### Invariants

<details>
<summary>The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it</summary>

```mermaid
flowchart LR
    unit["src/cache.rs::put, plan names verus"] --> refuse{"verus takes it?"}
    refuse -- yes --> v["verus"]
    refuse -- no --> stop["stops, with verus's reason"]
```

**Caption:** When the plan names verus and verus refuses the unit, resolution stops rather than picking another backend.

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L53-L83)

```typescript
export function firstRoute(
  hasPlan: boolean,
  plan: string,
  hasUnitSetting: boolean,
  unitSetting: string,
  subject: SubjectOrNone,
  hasLanguageSetting: boolean,
  languageSetting: string,
  hasLanguageDefault: boolean,
  languageDefault: string,
): Route {
  // The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it
  //@ ensures \result.via === "plan" <==> hasPlan
  //@ ensures \result.via === "plan" ==> \result.backend === plan
  //@ ensures \result.via === "unit-setting" <==> (!hasPlan && hasUnitSetting)
  //@ ensures \result.via === "unit-setting" ==> \result.backend === unitSetting
  //@ ensures \result.via === "subject-model" <==> (!hasPlan && !hasUnitSetting && subject === "protocol")
  //@ ensures \result.via === "subject-model" ==> \result.backend === "tla"
  //@ ensures \result.via === "language-setting" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && hasLanguageSetting)
  //@ ensures \result.via === "language-setting" ==> \result.backend === languageSetting
  //@ ensures \result.via === "language-default" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault)
  //@ ensures \result.via === "language-default" ==> \result.backend === languageDefault
  //@ ensures (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine" ==> \result.model === "tla"
  //@ ensures \result.model !== "" ==> (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine"
  //@ ensures \result.via === "no-language-model" <==> (!hasPlan && !hasUnitSetting && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "no-language-model" ==> \result.backend === "tla"
  //@ ensures \result.via === "none" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "none" ==> \result.backend === "" && \result.model === ""
```

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L99-L115)

```typescript
export function afterAnswer(route: Route, ok: boolean, first: boolean, hasFallback: boolean, fallback: string, tried: string[]): Next {
  //@ ensures \result.action === "accept" <==> ok
  //@ ensures \result.action === "model" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && first && route.model !== "" && !(route.model in tried))
  //@ ensures \result.action === "model" ==> \result.backend === route.model
  // The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it
  //@ ensures \result.action === "stop" <==> (!ok && (route.via === "plan" || route.via === "unit-setting"))
  //@ ensures \result.action === "trusted" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && !hasFallback)
  //@ ensures \result.action === "fallback" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && hasFallback && !(fallback in tried))
  //@ ensures \result.action === "fallback" ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && ((first && route.model !== "" && route.model in tried) || ((!first || route.model === "") && hasFallback && fallback in tried)))
  //@ ensures \result.action === "repeat" && first && route.model !== "" ==> \result.backend === route.model
  //@ ensures \result.action === "repeat" && (!first || route.model === "") ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" ==> \result.backend in tried
  //@ ensures (\result.action === "model" || \result.action === "fallback") ==> !(\result.backend in tried)
  //@ ensures (\result.action === "accept" || \result.action === "stop" || \result.action === "trusted") ==> \result.backend === ""
```

[`route-rules.ts:42-44`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L42-L44)

```typescript
export function languageApplies(hasPlan: boolean, hasUnitSetting: boolean, subject: SubjectOrNone): boolean {
  // Note: the caller reads the language setting and the default only when this holds, as the code before the rule did.
  //@ ensures \result <==> (!hasPlan && !hasUnitSetting && subject !== "protocol")
```

**Tests**

<details>
<summary>Scenario: the plan's backend wins over every other choice</summary>

```gherkin
@test @proved @spotPlanWins
Scenario: the plan's backend wins over every other choice
  Given the plan names verus, the project's setting for the unit names lemmascript, the subject is a protocol, the language setting names pulse-c and the language default is lemmascript
  When  the routing rule picks the unit's first backend
  Then  it picks verus
```

</details>

<details>
<summary>Scenario: the unit's setting can't beat the plan's backend</summary>

```gherkin
@test @refuted @refutePlanWins
Scenario: the unit's setting can't beat the plan's backend
  Given the same choices as above
  When  a proof claims the rule picks lemmascript
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: with no plan backend, the project's setting for the unit wins over the protocol's model</summary>

```gherkin
@test @proved @spotUnitSettingNext
Scenario: with no plan backend, the project's setting for the unit wins over the protocol's model
  Given no plan backend, the project's setting for the unit names lemmascript, the subject is a protocol, the language setting names pulse-c and the language default is verus
  When  the routing rule picks the unit's first backend
  Then  it picks lemmascript
```

</details>

<details>
<summary>Scenario: a protocol's model can't beat the project's setting for the unit</summary>

```gherkin
@test @refuted @refuteUnitSettingNext
Scenario: a protocol's model can't beat the project's setting for the unit
  Given the same choices as above
  When  a proof claims the rule picks tla
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a refusal of the unit's setting stops resolution, although a fallback is named</summary>

```gherkin
@test @proved @spotExplicitRefusalStops
Scenario: a refusal of the unit's setting stops resolution, although a fallback is named
  Given the project's setting for the unit chose lemmascript, and lemmascript is the only backend tried
  When  lemmascript refuses the unit on the first answer and names tla as its fallback
  Then  the action is stop
```

</details>

<details>
<summary>Scenario: the rule can't fall back from an explicit choice</summary>

```gherkin
@test @refuted @refuteExplicitRefusalStops
Scenario: the rule can't fall back from an explicit choice
  Given the same refusal as above
  When  a proof claims the action is fallback
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a backend that takes the unit is kept, even an explicit choice</summary>

```gherkin
@test @proved @spotTakenIsKept
Scenario: a backend that takes the unit is kept, even an explicit choice
  Given the plan chose verus, and verus is the only backend tried
  When  verus takes the unit on the first answer
  Then  the action is accept
```

</details>

<details>
<summary>Scenario: a route chosen by plan with no model, on a later answer, no fallback named, and verus tried: the action is stop, naming no backend</summary>

```gherkin
@test @proved @spotNextPlanRefusedLaterTriedVerus
Scenario: a route chosen by plan with no model, on a later answer, no fallback named, and verus tried: the action is stop, naming no backend
  Given a route chosen by plan with no model, on a later answer, no fallback named, and verus tried
  When  the backend refuses the unit
  Then  the action is stop, naming no backend
```

</details>

<details>
<summary>Scenario: a route chosen by plan with no model, on a later answer, no fallback named, and verus tried: never the action trusted</summary>

```gherkin
@test @refuted @refuteNextPlanRefusedLaterTriedVerus
Scenario: a route chosen by plan with no model, on a later answer, no fallback named, and verus tried: never the action trusted
  Given a route chosen by plan with no model, on a later answer, no fallback named, and verus tried
  When  a proof claims the action is trusted
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit and the subject state-machine: it gives true</summary>

```gherkin
@test @proved @spotLanguageAppliesStateMachine
Scenario: no plan backend, no setting for the unit and the subject state-machine: it gives true
  Given no plan backend, no setting for the unit and the subject state-machine
  When  languageApplies is asked
  Then  it gives true
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit and the subject state-machine: never the answer false</summary>

```gherkin
@test @refuted @refuteLanguageAppliesStateMachine
Scenario: no plan backend, no setting for the unit and the subject state-machine: never the answer false
  Given no plan backend, no setting for the unit and the subject state-machine
  When  a proof claims it gives false
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a plan backend, no setting for the unit and the subject state-machine: it gives false</summary>

```gherkin
@test @proved @spotLanguageAppliesPlanStateMachine
Scenario: a plan backend, no setting for the unit and the subject state-machine: it gives false
  Given a plan backend, no setting for the unit and the subject state-machine
  When  languageApplies is asked
  Then  it gives false
```

</details>

<details>
<summary>Scenario: a plan backend, no setting for the unit and the subject state-machine: never the answer true</summary>

```gherkin
@test @refuted @refuteLanguageAppliesPlanStateMachine
Scenario: a plan backend, no setting for the unit and the subject state-machine: never the answer true
  Given a plan backend, no setting for the unit and the subject state-machine
  When  a proof claims it gives true
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default: the route is unit-setting, backend "lemmascript", model ""</summary>

```gherkin
@test @proved @spotRouteUnitSettingProtocol
Scenario: no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default: the route is unit-setting, backend "lemmascript", model ""
  Given no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default
  When  the routing rule picks the unit's first backend
  Then  the route is unit-setting, backend "lemmascript", model ""
```

</details>

<details>
<summary>Scenario: no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default: never the route none</summary>

```gherkin
@test @refuted @refuteRouteUnitSettingProtocol
Scenario: no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default: never the route none
  Given no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default
  When  a proof claims the route is none
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default: the route is plan, backend "verus", model ""</summary>

```gherkin
@test @proved @spotRoutePlanProtocol
Scenario: the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default: the route is plan, backend "verus", model ""
  Given the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default
  When  the routing rule picks the unit's first backend
  Then  the route is plan, backend "verus", model ""
```

</details>

<details>
<summary>Scenario: the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default: never the route none</summary>

```gherkin
@test @refuted @refuteRoutePlanProtocol
Scenario: the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default: never the route none
  Given the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default
  When  a proof claims the route is none
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: an explicit override is never replaced silently: a refusal of the plan's or the unit's setting stops the plan, fallback or not</summary>

```gherkin
@integration @passed
Scenario: an explicit override is never replaced silently: a refusal of the plan's or the unit's setting stops the plan, fallback or not
  Given the plan names a backend that refuses the unit
  When  resolution runs
  Then  it stops with the backend's reason
```

</details>

</details>

<details>
<summary>The routing rule sends a protocol to TLA+ unless the plan or the project names its backend</summary>

```mermaid
flowchart LR
    unit["src/sync.ts::handshake, subject protocol"] --> named{"plan or project names a backend?"}
    named -- no --> tla["tla"]
    named -- yes --> it["that backend"]
```

**Caption:** A protocol unit goes to TLA+ whatever its language, unless the plan or the project names its backend.

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L53-L83)

```typescript
export function firstRoute(
  hasPlan: boolean,
  plan: string,
  hasUnitSetting: boolean,
  unitSetting: string,
  subject: SubjectOrNone,
  hasLanguageSetting: boolean,
  languageSetting: string,
  hasLanguageDefault: boolean,
  languageDefault: string,
): Route {
  //@ ensures \result.via === "plan" <==> hasPlan
  //@ ensures \result.via === "plan" ==> \result.backend === plan
  //@ ensures \result.via === "unit-setting" <==> (!hasPlan && hasUnitSetting)
  //@ ensures \result.via === "unit-setting" ==> \result.backend === unitSetting
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures \result.via === "subject-model" <==> (!hasPlan && !hasUnitSetting && subject === "protocol")
  //@ ensures \result.via === "subject-model" ==> \result.backend === "tla"
  //@ ensures \result.via === "language-setting" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && hasLanguageSetting)
  //@ ensures \result.via === "language-setting" ==> \result.backend === languageSetting
  //@ ensures \result.via === "language-default" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault)
  //@ ensures \result.via === "language-default" ==> \result.backend === languageDefault
  //@ ensures (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine" ==> \result.model === "tla"
  //@ ensures \result.model !== "" ==> (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine"
  //@ ensures \result.via === "no-language-model" <==> (!hasPlan && !hasUnitSetting && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "no-language-model" ==> \result.backend === "tla"
  //@ ensures \result.via === "none" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "none" ==> \result.backend === "" && \result.model === ""
```

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures subject === "protocol" ==> \result === "tla"
  //@ ensures subject === "state-machine" ==> \result === "tla"
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

[`route-rules.ts:42-44`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L42-L44)

```typescript
export function languageApplies(hasPlan: boolean, hasUnitSetting: boolean, subject: SubjectOrNone): boolean {
  // Note: the caller reads the language setting and the default only when this holds, as the code before the rule did.
  //@ ensures \result <==> (!hasPlan && !hasUnitSetting && subject !== "protocol")
```

**Tests**

<details>
<summary>Scenario: a protocol goes to TLA+ ahead of the project's setting for its language</summary>

```gherkin
@test @proved @spotProtocolGoesToTla
Scenario: a protocol goes to TLA+ ahead of the project's setting for its language
  Given no plan backend, no project setting for the unit, the subject is a protocol, and the language setting and the language default both name lemmascript
  When  the routing rule picks the unit's first backend
  Then  it picks tla
```

</details>

<details>
<summary>Scenario: the language setting can't beat a protocol's model</summary>

```gherkin
@test @refuted @refuteProtocolGoesToTla
Scenario: the language setting can't beat a protocol's model
  Given the same choices as above
  When  a proof claims the rule picks lemmascript
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default: the route is subject-model, backend "tla", model ""</summary>

```gherkin
@test @proved @spotRouteProtocolLanguageSetting
Scenario: no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default: the route is subject-model, backend "tla", model ""
  Given no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default
  When  the routing rule picks the unit's first backend
  Then  the route is subject-model, backend "tla", model ""
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default: never the route none</summary>

```gherkin
@test @refuted @refuteRouteProtocolLanguageSetting
Scenario: no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default: never the route none
  Given no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default
  When  a proof claims the route is none
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the subject protocol: it gives "tla"</summary>

```gherkin
@test @proved @spotModelProtocol
Scenario: the subject protocol: it gives "tla"
  Given the subject protocol
  When  subjectModel is asked
  Then  it gives "tla"
```

</details>

<details>
<summary>Scenario: the subject protocol: never the answer ""</summary>

```gherkin
@test @refuted @refuteModelProtocol
Scenario: the subject protocol: never the answer ""
  Given the subject protocol
  When  a proof claims it gives ""
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise</summary>

```mermaid
flowchart LR
    unit["src/door.rs::step, subject state-machine"] --> takes{"verus takes it?"}
    takes -- yes --> v["verus, in place"]
    takes -- no --> tla["tla"]
```

**Caption:** A Rust state machine goes to Verus when Verus takes it, and to TLA+ when Verus refuses it.

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L53-L83)

```typescript
export function firstRoute(
  hasPlan: boolean,
  plan: string,
  hasUnitSetting: boolean,
  unitSetting: string,
  subject: SubjectOrNone,
  hasLanguageSetting: boolean,
  languageSetting: string,
  hasLanguageDefault: boolean,
  languageDefault: string,
): Route {
  //@ ensures \result.via === "plan" <==> hasPlan
  //@ ensures \result.via === "plan" ==> \result.backend === plan
  //@ ensures \result.via === "unit-setting" <==> (!hasPlan && hasUnitSetting)
  //@ ensures \result.via === "unit-setting" ==> \result.backend === unitSetting
  //@ ensures \result.via === "subject-model" <==> (!hasPlan && !hasUnitSetting && subject === "protocol")
  //@ ensures \result.via === "subject-model" ==> \result.backend === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result.via === "language-setting" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && hasLanguageSetting)
  //@ ensures \result.via === "language-setting" ==> \result.backend === languageSetting
  //@ ensures \result.via === "language-default" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault)
  //@ ensures \result.via === "language-default" ==> \result.backend === languageDefault
  //@ ensures (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine" ==> \result.model === "tla"
  //@ ensures \result.model !== "" ==> (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine"
  //@ ensures \result.via === "no-language-model" <==> (!hasPlan && !hasUnitSetting && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "no-language-model" ==> \result.backend === "tla"
  //@ ensures \result.via === "none" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "none" ==> \result.backend === "" && \result.model === ""
```

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L99-L115)

```typescript
export function afterAnswer(route: Route, ok: boolean, first: boolean, hasFallback: boolean, fallback: string, tried: string[]): Next {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result.action === "accept" <==> ok
  //@ ensures \result.action === "model" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && first && route.model !== "" && !(route.model in tried))
  //@ ensures \result.action === "model" ==> \result.backend === route.model
  //@ ensures \result.action === "stop" <==> (!ok && (route.via === "plan" || route.via === "unit-setting"))
  //@ ensures \result.action === "trusted" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && !hasFallback)
  //@ ensures \result.action === "fallback" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && hasFallback && !(fallback in tried))
  //@ ensures \result.action === "fallback" ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && ((first && route.model !== "" && route.model in tried) || ((!first || route.model === "") && hasFallback && fallback in tried)))
  //@ ensures \result.action === "repeat" && first && route.model !== "" ==> \result.backend === route.model
  //@ ensures \result.action === "repeat" && (!first || route.model === "") ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" ==> \result.backend in tried
  //@ ensures (\result.action === "model" || \result.action === "fallback") ==> !(\result.backend in tried)
  //@ ensures (\result.action === "accept" || \result.action === "stop" || \result.action === "trusted") ==> \result.backend === ""
```

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  //@ ensures subject === "protocol" ==> \result === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures subject === "state-machine" ==> \result === "tla"
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

[`route-rules.ts:35-37`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L35-L37)

```typescript
export function inPlaceFirst(subject: SubjectOrNone): boolean {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result <==> subject === "state-machine"
```

**Tests**

<details>
<summary>Scenario: a state machine goes to its language's default first</summary>

```gherkin
@test @proved @spotStateMachineLanguageFirst
Scenario: a state machine goes to its language's default first
  Given no plan backend, no project setting for the unit or the language, the subject is a state machine and the language default is lemmascript
  When  the routing rule picks the unit's first backend
  Then  it picks lemmascript
```

</details>

<details>
<summary>Scenario: a state machine can't skip its language's backend</summary>

```gherkin
@test @refuted @refuteStateMachineLanguageFirst
Scenario: a state machine can't skip its language's backend
  Given the same choices as above
  When  a proof claims the rule picks tla
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the state machine's route keeps TLA+ as the model its subject names</summary>

```gherkin
@test @proved @spotStateMachineKeepsModel
Scenario: the state machine's route keeps TLA+ as the model its subject names
  Given the same choices as above
  When  the routing rule picks the unit's first backend
  Then  the route's model is tla
```

</details>

<details>
<summary>Scenario: when the language's backend refuses a state machine, TLA+ is asked next</summary>

```gherkin
@test @proved @spotRefusedStateMachineGoesToTla
Scenario: when the language's backend refuses a state machine, TLA+ is asked next
  Given the language default lemmascript was chosen for a state machine, with tla as its model, and lemmascript is the only backend tried
  When  lemmascript refuses the unit on the first answer and names no fallback
  Then  the next backend is tla
```

</details>

<details>
<summary>Scenario: a refused state machine can't be left with no backend</summary>

```gherkin
@test @refuted @refuteRefusedStateMachineGoesToTla
Scenario: a refused state machine can't be left with no backend
  Given the same refusal as above
  When  a proof claims the rule names no next backend
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a state machine in a language no backend verifies in place goes straight to TLA+</summary>

```gherkin
@test @proved @spotStateMachineWithoutLanguage
Scenario: a state machine in a language no backend verifies in place goes straight to TLA+
  Given no plan backend, no project setting, no language setting or default, and the subject is a state machine
  When  the routing rule picks the unit's first backend
  Then  it picks tla
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default: the route is no-language-model, backend "tla", model ""</summary>

```gherkin
@test @proved @spotRouteStateMachine
Scenario: no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default: the route is no-language-model, backend "tla", model ""
  Given no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default
  When  the routing rule picks the unit's first backend
  Then  the route is no-language-model, backend "tla", model ""
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default: never the route none</summary>

```gherkin
@test @refuted @refuteRouteStateMachine
Scenario: no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default: never the route none
  Given no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default
  When  a proof claims the route is none
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: no plan or unit setting, a state machine, no language setting, language default pulse-csharp: the route is language-default, backend "pulse-csharp", model "tla"</summary>

```gherkin
@test @proved @spotRouteStateMachineLanguageDefault
Scenario: no plan or unit setting, a state machine, no language setting, language default pulse-csharp: the route is language-default, backend "pulse-csharp", model "tla"
  Given no plan backend, no setting for the unit, the subject is state-machine, no language setting, the language default is pulse-csharp
  When  the routing rule picks the unit's first backend
  Then  the route is language-default, backend "pulse-csharp", model "tla"
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is state-machine, no language setting, the language default is pulse-csharp: never the route none</summary>

```gherkin
@test @refuted @refuteRouteStateMachineLanguageDefault
Scenario: no plan backend, no setting for the unit, the subject is state-machine, no language setting, the language default is pulse-csharp: never the route none
  Given no plan backend, no setting for the unit, the subject is state-machine, no language setting, the language default is pulse-csharp
  When  a proof claims the route is none
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried: the action is model, naming tla</summary>

```gherkin
@test @proved @spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus
Scenario: a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried: the action is model, naming tla
  Given a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried
  When  the backend refuses the unit
  Then  the action is model, naming tla
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried: never the action trusted</summary>

```gherkin
@test @refuted @refuteNextSubjectModelWithModelRefusedFirstFallbackTriedVerus
Scenario: a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried: never the action trusted
  Given a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried
  When  a proof claims the action is trusted
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: no plan or unit setting, a state machine, the language setting names pulse-c, no language default: the route is language-setting, backend "pulse-c", model "tla"</summary>

```gherkin
@test @proved @spotRouteStateMachineLanguageSetting
Scenario: no plan or unit setting, a state machine, the language setting names pulse-c, no language default: the route is language-setting, backend "pulse-c", model "tla"
  Given no plan backend, no setting for the unit, the subject is state-machine, the language setting names pulse-c, no language default
  When  the routing rule picks the unit's first backend
  Then  the route is language-setting, backend "pulse-c", model "tla"
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is state-machine, the language setting names pulse-c, no language default: never the route none</summary>

```gherkin
@test @refuted @refuteRouteStateMachineLanguageSetting
Scenario: no plan backend, no setting for the unit, the subject is state-machine, the language setting names pulse-c, no language default: never the route none
  Given no plan backend, no setting for the unit, the subject is state-machine, the language setting names pulse-c, no language default
  When  a proof claims the route is none
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the subject state-machine: it gives "tla"</summary>

```gherkin
@test @proved @spotModelStateMachine
Scenario: the subject state-machine: it gives "tla"
  Given the subject state-machine
  When  subjectModel is asked
  Then  it gives "tla"
```

</details>

<details>
<summary>Scenario: the subject state-machine: never the answer ""</summary>

```gherkin
@test @refuted @refuteModelStateMachine
Scenario: the subject state-machine: never the answer ""
  Given the subject state-machine
  When  a proof claims it gives ""
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the subject protocol: it gives false</summary>

```gherkin
@test @proved @spotInPlaceFirstProtocol
Scenario: the subject protocol: it gives false
  Given the subject protocol
  When  inPlaceFirst is asked
  Then  it gives false
```

</details>

<details>
<summary>Scenario: the subject protocol: never the answer true</summary>

```gherkin
@test @refuted @refuteInPlaceFirstProtocol
Scenario: the subject protocol: never the answer true
  Given the subject protocol
  When  a proof claims it gives true
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead</summary>

```mermaid
flowchart LR
    unit["app/main.py::serve, no subject"] --> any{"a backend takes python?"}
    any -- no --> tb["no backend: tests asked for"]
    any -- yes --> it["that backend"]
```

**Caption:** A Python unit with no subject, which no backend verifies, gets no backend and a request for tests.

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L53-L83)

```typescript
export function firstRoute(
  hasPlan: boolean,
  plan: string,
  hasUnitSetting: boolean,
  unitSetting: string,
  subject: SubjectOrNone,
  hasLanguageSetting: boolean,
  languageSetting: string,
  hasLanguageDefault: boolean,
  languageDefault: string,
): Route {
  //@ ensures \result.via === "plan" <==> hasPlan
  //@ ensures \result.via === "plan" ==> \result.backend === plan
  //@ ensures \result.via === "unit-setting" <==> (!hasPlan && hasUnitSetting)
  //@ ensures \result.via === "unit-setting" ==> \result.backend === unitSetting
  //@ ensures \result.via === "subject-model" <==> (!hasPlan && !hasUnitSetting && subject === "protocol")
  //@ ensures \result.via === "subject-model" ==> \result.backend === "tla"
  //@ ensures \result.via === "language-setting" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && hasLanguageSetting)
  //@ ensures \result.via === "language-setting" ==> \result.backend === languageSetting
  //@ ensures \result.via === "language-default" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault)
  //@ ensures \result.via === "language-default" ==> \result.backend === languageDefault
  //@ ensures (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine" ==> \result.model === "tla"
  //@ ensures \result.model !== "" ==> (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine"
  //@ ensures \result.via === "no-language-model" <==> (!hasPlan && !hasUnitSetting && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "no-language-model" ==> \result.backend === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures \result.via === "none" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "none" ==> \result.backend === "" && \result.model === ""
```

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L99-L115)

```typescript
export function afterAnswer(route: Route, ok: boolean, first: boolean, hasFallback: boolean, fallback: string, tried: string[]): Next {
  //@ ensures \result.action === "accept" <==> ok
  //@ ensures \result.action === "model" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && first && route.model !== "" && !(route.model in tried))
  //@ ensures \result.action === "model" ==> \result.backend === route.model
  //@ ensures \result.action === "stop" <==> (!ok && (route.via === "plan" || route.via === "unit-setting"))
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures \result.action === "trusted" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && !hasFallback)
  //@ ensures \result.action === "fallback" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && hasFallback && !(fallback in tried))
  //@ ensures \result.action === "fallback" ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && ((first && route.model !== "" && route.model in tried) || ((!first || route.model === "") && hasFallback && fallback in tried)))
  //@ ensures \result.action === "repeat" && first && route.model !== "" ==> \result.backend === route.model
  //@ ensures \result.action === "repeat" && (!first || route.model === "") ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" ==> \result.backend in tried
  //@ ensures (\result.action === "model" || \result.action === "fallback") ==> !(\result.backend in tried)
  //@ ensures (\result.action === "accept" || \result.action === "stop" || \result.action === "trusted") ==> \result.backend === ""
```

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  //@ ensures subject === "protocol" ==> \result === "tla"
  //@ ensures subject === "state-machine" ==> \result === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: stateful code in a language no backend verifies in place gets no backend</summary>

```gherkin
@test @proved @spotNoBackendStaysTrusted
Scenario: stateful code in a language no backend verifies in place gets no backend
  Given no plan backend, no project setting, no language setting or default, and the subject is stateful or async code
  When  the routing rule picks the unit's first backend
  Then  it picks no backend ("")
```

</details>

<details>
<summary>Scenario: stateful code has no model to go to</summary>

```gherkin
@test @refuted @refuteNoBackendStaysTrusted
Scenario: stateful code has no model to go to
  Given the same choices as above
  When  a proof claims the rule picks tla
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a default that refuses and names no fallback leaves the unit with no backend</summary>

```gherkin
@test @proved @spotRefusalWithoutFallbackStaysTrusted
Scenario: a default that refuses and names no fallback leaves the unit with no backend
  Given the language default lemmascript was chosen, the subject names no model, and lemmascript is the only backend tried
  When  lemmascript refuses the unit on the first answer and names no fallback
  Then  the action is trusted
```

</details>

<details>
<summary>Scenario: the rule can't invent a fallback</summary>

```gherkin
@test @refuted @refuteRefusalWithoutFallbackStaysTrusted
Scenario: the rule can't invent a fallback
  Given the same refusal as above
  When  a proof claims the action is fallback
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: on a later answer the repeated backend is the fallback, although the route's model was tried too</summary>

```gherkin
@test @proved @spotRepeatNamesTheFallback
Scenario: on a later answer the repeated backend is the fallback, although the route's model was tried too
  Given the language default verus was chosen with tla as its model, and verus, tla and lemmascript were tried
  When  a backend refuses on a later answer and names lemmascript as its fallback
  Then  the repeated backend is lemmascript
```

</details>

<details>
<summary>Scenario: the rule can't name the model when it repeats a later fallback</summary>

```gherkin
@test @refuted @refuteRepeatNamesTheFallback
Scenario: the rule can't name the model when it repeats a later fallback
  Given the same refusal as above
  When  a proof claims the repeated backend is tla
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a fallback that already refused the unit is named, not asked again</summary>

```gherkin
@test @proved @spotTriedFallbackRepeats
Scenario: a fallback that already refused the unit is named, not asked again
  Given the language default verus was chosen, and verus and lemmascript were tried
  When  verus refuses again on a later answer and names verus as its fallback
  Then  the action is repeat
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: the action is repeat, naming lemmascript</summary>

```gherkin
@test @proved @spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript
Scenario: a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: the action is repeat, naming lemmascript
  Given a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried
  When  the backend refuses the unit
  Then  the action is repeat, naming lemmascript
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: never the action trusted</summary>

```gherkin
@test @refuted @refuteNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript
Scenario: a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: never the action trusted
  Given a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried
  When  a proof claims the action is trusted
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried: the action is fallback, naming lemmascript</summary>

```gherkin
@test @proved @spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla
Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried: the action is fallback, naming lemmascript
  Given a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried
  When  the backend refuses the unit
  Then  the action is fallback, naming lemmascript
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried: never the action trusted</summary>

```gherkin
@test @refuted @refuteNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla
Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried: never the action trusted
  Given a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried
  When  a proof claims the action is trusted
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default: the route is none, backend "", model ""</summary>

```gherkin
@test @proved @spotRoutePureFunction
Scenario: no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default: the route is none, backend "", model ""
  Given no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default
  When  the routing rule picks the unit's first backend
  Then  the route is none, backend "", model ""
```

</details>

<details>
<summary>Scenario: no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default: never the route plan</summary>

```gherkin
@test @refuted @refuteRoutePureFunction
Scenario: no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default: never the route plan
  Given no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default
  When  a proof claims the route is plan
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried: the action is repeat, naming tla</summary>

```gherkin
@test @proved @spotNextSubjectModelWithModelRefusedFirstTriedVerusTla
Scenario: a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried: the action is repeat, naming tla
  Given a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried
  When  the backend refuses the unit
  Then  the action is repeat, naming tla
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried: never the action trusted</summary>

```gherkin
@test @refuted @refuteNextSubjectModelWithModelRefusedFirstTriedVerusTla
Scenario: a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried: never the action trusted
  Given a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried
  When  a proof claims the action is trusted
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the subject pure-function: it gives ""</summary>

```gherkin
@test @proved @spotModelPureFunction
Scenario: the subject pure-function: it gives ""
  Given the subject pure-function
  When  subjectModel is asked
  Then  it gives ""
```

</details>

<details>
<summary>Scenario: the subject pure-function: never the answer "tla"</summary>

```gherkin
@test @refuted @refuteModelPureFunction
Scenario: the subject pure-function: never the answer "tla"
  Given the subject pure-function
  When  a proof claims it gives "tla"
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried: the action is trusted, naming no backend</summary>

```gherkin
@test @proved @spotNextSubjectModelRefusedFirstTriedVerus
Scenario: a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried: the action is trusted, naming no backend
  Given a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried
  When  the backend refuses the unit
  Then  the action is trusted, naming no backend
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried: never the action fallback</summary>

```gherkin
@test @refuted @refuteNextSubjectModelRefusedFirstTriedVerus
Scenario: a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried: never the action fallback
  Given a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried
  When  a proof claims the action is fallback
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: the action is repeat, naming lemmascript</summary>

```gherkin
@test @proved @spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript
Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: the action is repeat, naming lemmascript
  Given a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried
  When  the backend refuses the unit
  Then  the action is repeat, naming lemmascript
```

</details>

<details>
<summary>Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: never the action trusted</summary>

```gherkin
@test @refuted @refuteNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript
Scenario: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: never the action trusted
  Given a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried
  When  a proof claims the action is trusted
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: a refusal that names no fallback resolves to a trusted boundary with tests, not to another backend</summary>

```gherkin
@integration @passed
Scenario: a refusal that names no fallback resolves to a trusted boundary with tests, not to another backend
  Given a backend that refuses a unit and names no fallback
  When  resolution runs
  Then  the unit is a trusted boundary with tests
```

</details>

</details>

<details>
<summary>pdd-kit tool backend reports the routing rule's answer for each unit, with each tool's own refusal</summary>

```mermaid
flowchart LR
    cmd["pdd-kit tool backend src/parser.rs::parse"] --> rule["routing rule"] --> out["parse: verus, in place"]
```

**Caption:** The command prints the backend the rule chose and why.

**Tests**

<details>
<summary>Scenario: pdd-kit tool backend says a Rust unit that Verus refuses stays a trusted boundary with tests, and shows Verus's own refusal</summary>

```gherkin
@integration @passed
Scenario: pdd-kit tool backend says a Rust unit that Verus refuses stays a trusted boundary with tests, and shows Verus's own refusal
  Given a Rust unit that Verus refuses, src/parse.rs::parse_header
  When  pdd-kit tool backend runs on it
  Then  it says no backend verifies it and it stays a trusted boundary with tests
  And   it shows Verus's own refusal
```

</details>

<details>
<summary>Scenario: resolution order: the plan's override, the unit's setting, the language's setting, then its default; a language no backend claims stays a trusted boundary</summary>

```gherkin
@integration @passed
Scenario: resolution order: the plan's override, the unit's setting, the language's setting, then its default; a language no backend claims stays a trusted boundary
  Given a Rust unit Parse in src/parse.rs, backends tla, verus (which takes it) and pulse-c, and settings mapping src/parse.rs to pulse-c and rust to tla
  When  resolveBackend runs with the plan naming verus, then with no plan, then with only the language setting, then with no settings
  Then  it picks verus by plan-override, then pulse-c by project-setting, then tla by project-setting, then verus by language-default
  And   a Python unit no backend claims gets backend null with "No backend verifies python in place"
```

</details>

<details>
<summary>Scenario: an explicit override is never replaced silently: a refusal of the plan's or the unit's setting stops the plan, fallback or not</summary>

```gherkin
@integration @passed
Scenario: an explicit override is never replaced silently: a refusal of the plan's or the unit's setting stops the plan, fallback or not
  Given a C# unit Service that pulse-csharp refuses with a fallback, and a Rust unit Parse that verus refuses
  When  resolveBackend runs with the plan or the unit's setting naming the refusing backend
  Then  it throws a BackendResolutionStop whose message says the explicit choice is never replaced
```

</details>

<details>
<summary>Scenario: a setting the routing rule never reaches is never read: a plan override or the unit's setting wins over unregistered or unreadable settings, backends and subjects</summary>

```gherkin
@integration @passed
Scenario: a setting the routing rule never reaches is never read: a plan override or the unit's setting wins over unregistered or unreadable settings, backends and subjects
  Given a Rust unit Parse, a backend verus that takes it, a backend with no languages and one whose languages getter throws, settings naming dafny for rust or holding null maps, and a unit whose subject getter throws
  When  resolveBackend runs with the plan naming verus, or with the unit's setting naming verus
  Then  it picks verus exactly as the code did before it read settings in the rule's order, with the same why
  And   a protocol unit goes to tla without reading the language setting or default
  And   with no override, a state machine's subject is read exactly once
```

</details>

<details>
<summary>Scenario: a refusal that names no fallback resolves to a trusted boundary with tests, not to another backend</summary>

```gherkin
@integration @passed
Scenario: a refusal that names no fallback resolves to a trusted boundary with tests, not to another backend
  Given a Rust unit Parse that verus refuses, naming no fallback
  When  resolveBackend runs with no settings
  Then  it returns backend null, refusedBy verus, and why ending "it stays a trusted boundary with tests."
```

</details>

<details>
<summary>Scenario: a default the backend refuses takes the fallback it names, and the plan records the refusal</summary>

```gherkin
@integration @passed
Scenario: a default the backend refuses takes the fallback it names, and the plan records the refusal
  Given a C# unit Service that pulse-csharp refuses, naming tla as its fallback
  When  resolveBackend runs with no settings
  Then  it picks tla by fallback, fellBackFrom pulse-csharp
```

</details>

<details>
<summary>Scenario: a choice no registered backend can carry out stops the plan and says why</summary>

```gherkin
@integration @passed
Scenario: a choice no registered backend can carry out stops the plan and says why
  Given the plan or a language setting naming dafny, a fallback naming karamel, and two backends whose fallbacks name each other
  When  resolveBackend runs
  Then  it throws a BackendResolutionStop naming the unregistered backend, or ending "Its fallback ping already refused Increment."
```

</details>

<details>
<summary>Scenario: subject rule: a protocol between several actors goes to TLA+, in whatever language it is written, ahead of the project's language setting</summary>

```gherkin
@integration @passed
Scenario: subject rule: a protocol between several actors goes to TLA+, in whatever language it is written, ahead of the project's language setting
  Given a unit whose subject is a protocol
  When  resolveBackend runs with and without a language setting
  Then  it picks tla
```

</details>

<details>
<summary>Scenario: subject rule: when the language's own backend refuses a state machine, its model takes it, even where the backend names no fallback; stateful code has no model</summary>

```gherkin
@integration @passed
Scenario: subject rule: when the language's own backend refuses a state machine, its model takes it, even where the backend names no fallback; stateful code has no model
  Given a state machine and stateful code whose language's backend refuses them, naming no fallback
  When  resolveBackend runs
  Then  the state machine goes to tla; the stateful code gets backend null
```

</details>

<details>
<summary>Scenario: subject rule: a state machine in a language no backend verifies in place goes straight to TLA+, stateful code there stays a trusted boundary, and a language setting is still honored</summary>

```gherkin
@integration @passed
Scenario: subject rule: a state machine in a language no backend verifies in place goes straight to TLA+, stateful code there stays a trusted boundary, and a language setting is still honored
  Given a state machine and stateful code in a language no backend claims
  When  resolveBackend runs
  Then  the state machine goes to tla; the stateful code gets backend null
```

</details>

<details>
<summary>Scenario: every subject, language and in-place answer resolves by one rule: the language's backend when its tool accepts, TLA+ for a protocol or a refused state machine, else a trusted boundary</summary>

```gherkin
@integration @passed
Scenario: every subject, language and in-place answer resolves by one rule: the language's backend when its tool accepts, TLA+ for a protocol or a refused state machine, else a trusted boundary
  Given every subject (and none), several languages, and an in-place backend that accepts or refuses
  When  resolveBackend runs on each
  Then  each result matches the one rule the test states
```

</details>

<details>
<summary>Scenario: subject rule: the plan's choice and the project's setting for the unit come before the subject, and a subject's backend that refuses the unit falls back like a default</summary>

```gherkin
@integration @passed
Scenario: subject rule: the plan's choice and the project's setting for the unit come before the subject, and a subject's backend that refuses the unit falls back like a default
  Given a protocol unit with a plan backend or a project setting for the unit
  When  resolveBackend runs
  Then  the plan's backend, then the unit's setting, is chosen
```

</details>

</details>

## 6. `pdd-kit tool plan check` → [`checkPlan`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/plans/plan-check.ts#L35-L49)

- **Description:** Checks that a plan has the readable plan's shape and that its scenarios match the unit's tests.

### Invariants

<details>
<summary>Plan check refuses a plan whose sections are out of the shape, or missing</summary>

```mermaid
flowchart LR
    plan["# Summary, # Glossary, # Entrypoints"] --> order{"Summary, Entrypoints, Glossary in order?"}
    order -- no --> refused["refused, naming the section"]
    order -- yes --> next["next check"]
```

**Caption:** A plan with its Glossary before its Entrypoints is refused, and the message names the section.

**Tests**

<details>
<summary>Scenario: a section out of the shape, or missing, is refused</summary>

```gherkin
@integration @passed
Scenario: a section out of the shape, or missing, is refused
  Given a plan whose Glossary comes before its Entrypoints
  When  plan check runs
  Then  it fails and names the section
```

</details>

</details>

<details>
<summary>Plan check refuses a link to code that names no commit</summary>

```mermaid
flowchart LR
    l["src/refunds.rs#L38-L48 on main"] --> c{"names a commit?"}
    c -- no --> refused["refused"]
    c -- yes --> ok["kept"]
```

**Caption:** A link to code at main, rather than at a commit, is refused.

**Tests**

<details>
<summary>Scenario: a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece</summary>

```gherkin
@integration @passed
Scenario: a link to code names the commit its lines come from, in a heading, a formal group and a trusted piece
  Given a plan linking code at main
  When  plan check runs
  Then  it fails on that link
```

</details>

</details>

<details>
<summary>Plan check reads a promise comment as an invariant's sentence word for word, ignoring only spaces, a final period and the first letter's case</summary>

```mermaid
flowchart LR
    c["// The PATH line puts ... after them."] --> s{"the title, word for word?"}
    s -- yes --> ok["the clause states that invariant"]
    s -- "one word differs" --> no["refused"]
```

**Caption:** A comment that differs from its invariant's title by one word is refused; a final period is not a difference.

**Tests**

<details>
<summary>Scenario: a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period</summary>

```gherkin
@integration @passed
Scenario: a sentence wraps over lines or stacks with another, and compares without its spaces or its closing period
  Given a promise comment wrapped over two lines, ending with a period
  When  plan check compares it with its invariant's title
  Then  they match
```

</details>

</details>

<details>
<summary>Plan check refuses an invariant without its tests, their status, its formal group or its storyboard</summary>

```mermaid
flowchart LR
    f["invariant fold with no **Tests**"] --> t{"tests with a status tag?"}
    t -- no --> refused["refused"]
    t -- yes --> ok["kept"]
```

**Caption:** An invariant that shows no test, or a test with no status, is refused.

**Tests**

<details>
<summary>Scenario: an invariant without its tests, their status, its formal group or its storyboard is refused</summary>

```gherkin
@integration @passed
Scenario: an invariant without its tests, their status, its formal group or its storyboard is refused
  Given an invariant fold with no Tests group
  When  plan check runs
  Then  it fails on that invariant
```

</details>

</details>

## 7. `pdd-kit tool env`, `sessionEnvironment` → [`formatSessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/session.ts#L58-L68), [`sessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/session.ts#L36-L46), [`shQuote`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L156-L174), [`powershellQuote`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L177-L195), [`shPathLine`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L198-L214), [`powershellPathLine`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L217-L232)

- **Description:** Gives an agent session the folders to put first on its PATH, the pinned Verus then pdd-kit's command, and prints them as shell lines.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`shell-words.ts:156-174`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L156-L174)

```typescript
export function shQuote(text: string): string {
  //@ type i nat
  // The sh quoting turns each path or value into one sh word that sh reads back as exactly that text
  //@ ensures forall(p: string, readShWord(\result, p).ok && readShWord(\result, p).text === text)
  // Note: the exact word, which the PATH line's proof builds on.
  //@ ensures \result === "'" + shQuotedPrefix(text, text.length) + "'"
  let out = "'";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out === "'" + shQuotedPrefix(text, i)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (c === "'") out = out + "'\\''";
    else out = out + c;
    i = i + 1;
  }
  return out + "'";
}
```

[`shell-words.ts:177-195`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L177-L195)

```typescript
export function powershellQuote(text: string): string {
  //@ type i nat
  // The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text
  //@ ensures forall(s: string, forall(p: string, readPowershellExpression(\result, s, p).ok && readPowershellExpression(\result, s, p).text === text))
  // Note: the exact string, which the PATH line's proof builds on.
  //@ ensures \result === "'" + powershellQuotedPrefix(text, text.length) + "'"
  let out = "'";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out === "'" + powershellQuotedPrefix(text, i)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (isPowershellQuote(c)) out = out + c + c;
    else out = out + c;
    i = i + 1;
  }
  return out + "'";
}
```

[`shell-words.ts:198-214`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L198-L214)

```typescript
export function shPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(p: string, readShPathLine(\result, p).ok && readShPathLine(\result, p).text === folders.join(":") + ":" + p)
  let out = "export PATH=";
  let k = 0;
  while (k < folders.length) {
    //@ invariant k <= folders.length
    //@ invariant out === shPathPrefix(folders, k)
    //@ decreases folders.length - k
    if (k > 0) out = out + ":";
    out = out + shQuote(folders[k]!);
    k = k + 1;
  }
  return out + ":\"$PATH\"";
}
```

[`shell-words.ts:217-232`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L217-L232)

```typescript
export function powershellPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(s: string, forall(p: string, readPowershellPathLine(\result, s, p).ok && readPowershellPathLine(\result, s, p).text === folders.join(s) + s + p))
  let out = "$env:PATH = ";
  let k = 0;
  while (k < folders.length) {
    //@ invariant k <= folders.length
    //@ invariant out === powershellPathPrefix(folders, k)
    //@ decreases folders.length - k
    out = out + powershellQuote(folders[k]!) + " + [IO.Path]::PathSeparator + ";
    k = k + 1;
  }
  return out + "$env:PATH";
}
```

</details>

### Invariants

<details>
<summary>The sh quoting turns each path or value into one sh word that sh reads back as exactly that text</summary>

```mermaid
flowchart LR
    p["/home/ada/it's mine"] --> q["sh quoting"] --> w["'/home/ada/it'\\''s mine'"] --> back["sh reads: /home/ada/it's mine"]
```

**Caption:** A folder named with a space and a quote comes back from sh as the same folder name.

**Formal spec**

[`shell-words.ts:156-174`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L156-L174)

```typescript
export function shQuote(text: string): string {
  //@ type i nat
  // The sh quoting turns each path or value into one sh word that sh reads back as exactly that text
  //@ ensures forall(p: string, readShWord(\result, p).ok && readShWord(\result, p).text === text)
  // Note: the exact word, which the PATH line's proof builds on.
  //@ ensures \result === "'" + shQuotedPrefix(text, text.length) + "'"
  let out = "'";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out === "'" + shQuotedPrefix(text, i)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (c === "'") out = out + "'\\''";
    else out = out + c;
    i = i + 1;
  }
  return out + "'";
}
```

[`shell-words.ts:45-49`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L45-L49)

```typescript
export function readShWord(word: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readShWord(word, path)
  return readShFrom(word, 0, 0, "", path);
}
```

[`shell-words.ts:23-41`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L23-L41)

```typescript
export function readShFrom(word: string, i: number, state: number, acc: string, path: string): WordReading {
  //@ type i nat
  //@ decreases word.length - i
  if (i >= word.length) return state === 0 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = word.slice(i, i + 1);
  if (state === 1) {
    if (c === "'") return readShFrom(word, i + 1, 0, acc, path);
    return readShFrom(word, i + 1, 1, acc + c, path);
  }
  if (state === 2) {
    if (c === "\n") return { ok: false, text: "" };
    return readShFrom(word, i + 1, 0, acc + c, path);
  }
  if (c === "'") return readShFrom(word, i + 1, 1, acc, path);
  if (c === "\\") return readShFrom(word, i + 1, 2, acc, path);
  if (c === ":") return readShFrom(word, i + 1, 0, acc + ":", path);
  if (word.slice(i, i + 7) === "\"$PATH\"") return readShFrom(word, i + 7, 0, acc + path, path);
  return { ok: false, text: "" };
}
```

[`shell-words.ts:117-123`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L117-L123)

```typescript
export function shQuotedPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return shQuotedPrefix(text, n - 1) + (c === "'" ? "'\\''" : c);
}
```

[`shell-words.spec.lean:131-138`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.spec.lean#L131-L138)

```lean
theorem readShWord_quote (t : String) (path : String) :
    Pure.readShWord ("'" ++ Pure.shQuotedPrefix t t.length ++ "'") path = { ok := true, text := t } := by
  rw [Pure.readShWord, readShFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.shQuotedPrefix t t.length ++ "'").toList = '\'' :: (shBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, shQuotedPrefix_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, shRun_word]
  simp [shRun]
```

**Tests**

<details>
<summary>Scenario: spotShQuoteApostrophe</summary>

```gherkin
@test @proved @spotShQuoteApostrophe
Scenario: spotShQuoteApostrophe
  Given the value it's
  When  the sh quoting writes it
  Then  the word is 'it'\''s'
```

</details>

<details>
<summary>Scenario: refuteShQuoteApostrophe</summary>

```gherkin
@test @refuted @refuteShQuoteApostrophe
Scenario: refuteShQuoteApostrophe
  Given the value it's
  When  the sh quoting writes it
  Then  the word is 'it's'
```

</details>

<details>
<summary>Scenario: spotShQuoteEmpty</summary>

```gherkin
@test @proved @spotShQuoteEmpty
Scenario: spotShQuoteEmpty
  Given an empty value
  When  the sh quoting writes it
  Then  the word is ''
```

</details>

<details>
<summary>Scenario: spotShReaderRefusesSpace</summary>

```gherkin
@test @proved @spotShReaderRefusesSpace
Scenario: spotShReaderRefusesSpace
  Given the word a b, with an unquoted space
  When  the sh reader reads it
  Then  it doesn't read it
```

</details>

<details>
<summary>Scenario: spotShReaderPath</summary>

```gherkin
@test @proved @spotShReaderPath
Scenario: spotShReaderPath
  Given the word 'x':"$PATH" and the PATH /p
  When  the sh reader reads it
  Then  it reads x:/p
```

</details>

<details>
<summary>Scenario: spotShQuoteRoundTrip</summary>

```gherkin
@test @proved @spotShQuoteRoundTrip
Scenario: spotShQuoteRoundTrip
  Given the value a'b c
  When  sh reads the word the sh quoting writes, with the PATH /p
  Then  it reads a'b c
```

</details>

</details>

<details>
<summary>The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text</summary>

```mermaid
flowchart LR
    p["C:\\Users\\Ada\\it’s"] --> q["PowerShell quoting"] --> w["'C:\\Users\\Ada\\it’’s'"] --> back["PowerShell reads: C:\\Users\\Ada\\it’s"]
```

**Caption:** A curly quote, which PowerShell also reads as a quote, is doubled, so the name comes back whole.

**Formal spec**

[`shell-words.ts:177-195`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L177-L195)

```typescript
export function powershellQuote(text: string): string {
  //@ type i nat
  // The PowerShell quoting turns each path or value into one string that PowerShell reads back as exactly that text
  //@ ensures forall(s: string, forall(p: string, readPowershellExpression(\result, s, p).ok && readPowershellExpression(\result, s, p).text === text))
  // Note: the exact string, which the PATH line's proof builds on.
  //@ ensures \result === "'" + powershellQuotedPrefix(text, text.length) + "'"
  let out = "'";
  let i = 0;
  while (i < text.length) {
    //@ invariant i <= text.length
    //@ invariant out === "'" + powershellQuotedPrefix(text, i)
    //@ decreases text.length - i
    const c = text.slice(i, i + 1);
    if (isPowershellQuote(c)) out = out + c + c;
    else out = out + c;
    i = i + 1;
  }
  return out + "'";
}
```

[`shell-words.ts:100-104`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L100-L104)

```typescript
export function readPowershellExpression(expr: string, separator: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readPowershellExpression(expr, separator, path)
  return readPowershellFrom(expr, 0, 0, "", separator, path);
}
```

[`shell-words.ts:75-96`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L75-L96)

```typescript
export function readPowershellFrom(expr: string, i: number, state: number, acc: string, separator: string, path: string): WordReading {
  //@ type i nat
  //@ decreases expr.length - i
  if (i >= expr.length) return state === 2 ? { ok: true, text: acc } : { ok: false, text: "" };
  const c = expr.slice(i, i + 1);
  if (state === 1) {
    if (isPowershellQuote(c)) {
      const next = expr.slice(i + 1, i + 2);
      if (isPowershellQuote(next)) return readPowershellFrom(expr, i + 2, 1, acc + next, separator, path);
      return readPowershellFrom(expr, i + 1, 2, acc, separator, path);
    }
    return readPowershellFrom(expr, i + 1, 1, acc + c, separator, path);
  }
  if (state === 2) {
    if (expr.slice(i, i + 3) === " + ") return readPowershellFrom(expr, i + 3, 0, acc, separator, path);
    return { ok: false, text: "" };
  }
  if (isPowershellQuote(c)) return readPowershellFrom(expr, i + 1, 1, acc, separator, path);
  if (expr.slice(i, i + 24) === "[IO.Path]::PathSeparator") return readPowershellFrom(expr, i + 24, 2, acc + separator, separator, path);
  if (expr.slice(i, i + 9) === "$env:PATH") return readPowershellFrom(expr, i + 9, 2, acc + path, separator, path);
  return { ok: false, text: "" };
}
```

[`shell-words.ts:62-66`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L62-L66)

```typescript
export function isPowershellQuote(c: string): boolean {
  // Note: the call is the function itself, which the quoting loop's proof relies on.
  //@ ensures \result === isPowershellQuote(c)
  return c === "'" || c === "‘" || c === "’" || c === "‚" || c === "‛";
}
```

[`shell-words.ts:127-133`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L127-L133)

```typescript
export function powershellQuotedPrefix(text: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = text.slice(n - 1, n);
  return powershellQuotedPrefix(text, n - 1) + (isPowershellQuote(c) ? c + c : c);
}
```

[`shell-words.spec.lean:293-301`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.spec.lean#L293-L301)

```lean
theorem readPowershellExpression_quote (t separator path : String) :
    Pure.readPowershellExpression ("'" ++ Pure.powershellQuotedPrefix t t.length ++ "'") separator path =
      { ok := true, text := t } := by
  rw [Pure.readPowershellExpression, readPowershellFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.powershellQuotedPrefix t t.length ++ "'").toList = '\'' :: (psBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, powershellQuotedPrefix_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, psRun_string _ _ _ _ _ (by simp [noQuoteFirst, isPowershellQuote_empty])]
  simp [psRun]
```

**Tests**

<details>
<summary>Scenario: spotPowershellQuoteSmartQuote</summary>

```gherkin
@test @proved @spotPowershellQuoteSmartQuote
Scenario: spotPowershellQuoteSmartQuote
  Given the value a’b, with a right single quotation mark
  When  the PowerShell quoting writes it
  Then  the string is 'a’’b'
```

</details>

<details>
<summary>Scenario: refutePowershellQuoteSmartQuote</summary>

```gherkin
@test @refuted @refutePowershellQuoteSmartQuote
Scenario: refutePowershellQuoteSmartQuote
  Given the value a’b, with a right single quotation mark
  When  the PowerShell quoting writes it
  Then  the string is 'a’b'
```

</details>

<details>
<summary>Scenario: spotPowershellQuoteRoundTrip</summary>

```gherkin
@test @proved @spotPowershellQuoteRoundTrip
Scenario: spotPowershellQuoteRoundTrip
  Given the value O‘Neil’s
  When  PowerShell reads the string the PowerShell quoting writes, with the separator ; and the PATH C:/x
  Then  it reads O‘Neil’s
```

</details>

</details>

<details>
<summary>The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them</summary>

```mermaid
flowchart LR
    f["verus folder, pdd-kit bin"] --> line["export PATH=verus:pdd-kit:$PATH"] --> after["the old PATH, after them"]
```

**Caption:** The pinned Verus comes first, then pdd-kit's folder, then everything PATH held before.

**Formal specs**

[`shell-words.ts:198-214`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L198-L214)

```typescript
export function shPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(p: string, readShPathLine(\result, p).ok && readShPathLine(\result, p).text === folders.join(":") + ":" + p)
  let out = "export PATH=";
  let k = 0;
  while (k < folders.length) {
    //@ invariant k <= folders.length
    //@ invariant out === shPathPrefix(folders, k)
    //@ decreases folders.length - k
    if (k > 0) out = out + ":";
    out = out + shQuote(folders[k]!);
    k = k + 1;
  }
  return out + ":\"$PATH\"";
}
```

[`shell-words.ts:217-232`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L217-L232)

```typescript
export function powershellPathLine(folders: string[]): string {
  //@ type k nat
  //@ requires folders.length > 0
  // The PATH line puts the given folders first, in order, and keeps the PATH the shell had after them
  //@ ensures forall(s: string, forall(p: string, readPowershellPathLine(\result, s, p).ok && readPowershellPathLine(\result, s, p).text === folders.join(s) + s + p))
  let out = "$env:PATH = ";
  let k = 0;
  while (k < folders.length) {
    //@ invariant k <= folders.length
    //@ invariant out === powershellPathPrefix(folders, k)
    //@ decreases folders.length - k
    out = out + powershellQuote(folders[k]!) + " + [IO.Path]::PathSeparator + ";
    k = k + 1;
  }
  return out + "$env:PATH";
}
```

[`shell-words.ts:53-58`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L53-L58)

```typescript
export function readShPathLine(line: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readShPathLine(line, path)
  if (line.slice(0, 12) !== "export PATH=") return { ok: false, text: "" };
  return readShFrom(line, 12, 0, "", path);
}
```

[`shell-words.ts:108-113`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L108-L113)

```typescript
export function readPowershellPathLine(line: string, separator: string, path: string): WordReading {
  // Note: a call is the reader itself, which the spot functions below rely on.
  //@ ensures \result === readPowershellPathLine(line, separator, path)
  if (line.slice(0, 12) !== "$env:PATH = ") return { ok: false, text: "" };
  return readPowershellFrom(line, 12, 0, "", separator, path);
}
```

[`shell-words.ts:137-143`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L137-L143)

```typescript
export function shPathPrefix(folders: string[], k: number): string {
  //@ type k nat
  //@ decreases k
  if (k === 0) return "export PATH=";
  const folder = folders[k - 1]!;
  return shPathPrefix(folders, k - 1) + (k > 1 ? ":" : "") + "'" + shQuotedPrefix(folder, folder.length) + "'";
}
```

[`shell-words.ts:147-153`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L147-L153)

```typescript
export function powershellPathPrefix(folders: string[], k: number): string {
  //@ type k nat
  //@ decreases k
  if (k === 0) return "$env:PATH = ";
  const folder = folders[k - 1]!;
  return powershellPathPrefix(folders, k - 1) + "'" + powershellQuotedPrefix(folder, folder.length) + "' + [IO.Path]::PathSeparator + ";
}
```

[`shell-words.spec.lean:374-392`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.spec.lean#L374-L392)

```lean
theorem readShPathLine_line (folders : Array String) (path : String) (h : 0 < folders.size) :
    Pure.readShPathLine (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") path =
      { ok := true, text := String.intercalate ":" folders.toList ++ ":" ++ path } := by
  have e : (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"").toList =
      "export PATH=".toList ++ (shJoin folders.toList ++ ":\"$PATH\"".toList) := by
    rw [String.toList_append, shPathPrefix_eq folders folders.size (Nat.le_refl _), ← Array.length_toList,
      List.take_length, List.append_assoc]
  have hhead : JSString.slice (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") 0 12 = "export PATH=" := by
    rw [JSString.slice, e]
    simp
  rw [Pure.readShPathLine]
  simp only [hhead, ne_eq, not_true_eq_false, ↓reduceIte]
  rw [readShFrom_eq, e, List.drop_left' (by decide)]
  obtain ⟨f, fs, hfs⟩ : ∃ f fs, folders.toList = f :: fs := by
    cases hl : folders.toList with
    | nil => simp [← Array.length_toList, hl] at h
    | cons f fs => exact ⟨f, fs, rfl⟩
  rw [hfs, shRun_shJoin]
  simp (config := { decide := true }) [shRun, String.append_assoc]
```

[`shell-words.spec.lean:462-480`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.spec.lean#L462-L480)

```lean
theorem readPowershellPathLine_line (folders : Array String) (separator path : String) (h : 0 < folders.size) :
    Pure.readPowershellPathLine (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") separator path =
      { ok := true, text := String.intercalate separator folders.toList ++ separator ++ path } := by
  have e : (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH").toList =
      "$env:PATH = ".toList ++ (psTerms folders.toList ++ "$env:PATH".toList) := by
    rw [String.toList_append, powershellPathPrefix_eq folders folders.size (Nat.le_refl _), ← Array.length_toList,
      List.take_length, List.append_assoc]
  have hhead : JSString.slice (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") 0 12 = "$env:PATH = " := by
    rw [JSString.slice, e]
    simp
  rw [Pure.readPowershellPathLine]
  simp only [hhead, ne_eq, not_true_eq_false, ↓reduceIte]
  rw [readPowershellFrom_eq, e, List.drop_left' (by decide), psRun_terms]
  obtain ⟨f, fs, hfs⟩ : ∃ f fs, folders.toList = f :: fs := by
    cases hl : folders.toList with
    | nil => simp [← Array.length_toList, hl] at h
    | cons f fs => exact ⟨f, fs, rfl⟩
  rw [hfs, join_separated]
  simp (config := { decide := true }) [psRun, String.append_assoc]
```

**Tests**

<details>
<summary>Scenario: spotShPathLineOrder</summary>

```gherkin
@test @proved @spotShPathLineOrder
Scenario: spotShPathLineOrder
  Given the folders /a b and /c
  And   the shell's PATH /usr/bin
  When  sh reads the sh PATH line
  Then  it reads the line, and PATH is /a b:/c:/usr/bin
```

</details>

<details>
<summary>Scenario: refuteShPathLineOrder</summary>

```gherkin
@test @refuted @refuteShPathLineOrder
Scenario: refuteShPathLineOrder
  Given the folders /a b and /c
  And   the shell's PATH /usr/bin
  When  sh reads the sh PATH line
  Then  PATH is /usr/bin:/a b:/c
```

</details>

<details>
<summary>Scenario: spotPowershellPathLineOrder</summary>

```gherkin
@test @proved @spotPowershellPathLineOrder
Scenario: spotPowershellPathLineOrder
  Given the folders C:/a and D:/b, the separator ; and the PATH C:/Windows
  When  PowerShell reads the PowerShell PATH line
  Then  it reads the line, and PATH is C:/a;D:/b;C:/Windows
```

</details>

<details>
<summary>Scenario: spotShPathLineOneFolder</summary>

```gherkin
@test @proved @spotShPathLineOneFolder
Scenario: spotShPathLineOneFolder
  Given the one folder /x and the shell's PATH /usr/bin
  When  sh reads the sh PATH line
  Then  PATH is /x:/usr/bin
```

</details>

<details>
<summary>Scenario: spotPowershellPathLineOneFolder</summary>

```gherkin
@test @proved @spotPowershellPathLineOneFolder
Scenario: spotPowershellPathLineOneFolder
  Given the one folder C:/x, the separator ; and the PATH C:/Windows
  When  PowerShell reads the PowerShell PATH line
  Then  PATH is C:/x;C:/Windows
```

</details>

<details>
<summary>Scenario: spotShPathLineReaderRefusesOtherLine</summary>

```gherkin
@test @proved @spotShPathLineReaderRefusesOtherLine
Scenario: spotShPathLineReaderRefusesOtherLine
  Given the line export PATHS='/x', which sets another variable
  When  the sh PATH line reader reads it
  Then  it doesn't read it as a PATH line
```

</details>

<details>
<summary>Scenario: spotPowershellPathLineReaderRefusesOtherLine</summary>

```gherkin
@test @proved @spotPowershellPathLineReaderRefusesOtherLine
Scenario: spotPowershellPathLineReaderRefusesOtherLine
  Given the line $env:PATHS = '/x', which sets another variable
  When  the PowerShell PATH line reader reads it
  Then  it doesn't read it as a PATH line
```

</details>

Still open: A folder that holds the path separator (: for sh, ; on Windows) is written and read back exactly, but a shell then splits PATH there, so it can't stand as one folder; an empty folder would be the session's folder. The folders sessionEnvironment gives are absolute paths, and that is tested, not proved.

</details>

<details>
<summary>pdd-kit tool env writes the PATH line, then one line per variable, with each path and value quoted by the proved rules</summary>

```mermaid
flowchart LR
    env["pdd-kit tool env"] --> lines["export lines"] --> sh["sh sources them"] --> path["PATH and VERUS_Z3_PATH as intended"]
```

**Caption:** Sourcing the printed lines gives the PATH and VERUS_Z3_PATH the session should have.

**Tests**

<details>
<summary>Scenario: the PowerShell lines assign $env:PATH and $env:VERUS_Z3_PATH, doubling a quote inside a folder's name</summary>

```gherkin
@integration @passed
Scenario: the PowerShell lines assign $env:PATH and $env:VERUS_Z3_PATH, doubling a quote inside a folder's name
  Given a folder name holding a quote
  When  pdd-kit tool env --shell powershell runs
  Then  the quote is doubled inside the value
```

</details>

<details>
<summary>Scenario: the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote</summary>

```gherkin
@integration @passed
Scenario: the sh lines put the pinned Verus, then pdd-kit, first on PATH and name its Z3, quoting a folder with a space and a quote
  Given a tools folder named Ada's tools with the pinned Verus
  When  sh sources pdd-kit tool env's lines
  Then  PATH starts with Verus's folder, then pdd-kit's, then the old PATH
```

</details>

<details>
<summary>Scenario: PowerShell runs the lines to the same PATH and VERUS_Z3_PATH whatever quotes a folder's name holds</summary>

```gherkin
@integration @passed
Scenario: PowerShell runs the lines to the same PATH and VERUS_Z3_PATH whatever quotes a folder's name holds
  Given a tools folder named O’Neil‘s ‚tools‛ and Ada's
  When  PowerShell runs pdd-kit tool env --shell powershell's lines
  Then  PATH is Verus's folder, pdd-kit's, then /usr/bin, and VERUS_Z3_PATH names its Z3
```

</details>

<details>
<summary>Scenario: the proved quoting writes exactly what the previous quoting wrote, astral characters and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the proved quoting writes exactly what the previous quoting wrote, astral characters and lone surrogates included
  Given 2920 texts built from quotes of each kind, $, newlines, 😀, lone surrogates and empty strings
  When  the proved functions and the previous ones quote them and build PATH lines
  Then  both write the same text
```

</details>

<details>
<summary>Scenario: each POSIX shell reads every quoted value back as exactly that text</summary>

```gherkin
@integration @passed
Scenario: each POSIX shell reads every quoted value back as exactly that text
  Given every text without a lone surrogate
  When  sh, dash and bash read export X=<quoted text>
  Then  X is exactly the text
```

</details>

<details>
<summary>Scenario: each POSIX shell reads the PATH line as the folders first, in order, then the PATH it had</summary>

```gherkin
@integration @passed
Scenario: each POSIX shell reads the PATH line as the folders first, in order, then the PATH it had
  Given pairs of those texts as folders and the PATH /old:/x
  When  sh, dash and bash run the sh PATH line
  Then  PATH is the folders joined by :, then :/old:/x
```

</details>

<details>
<summary>Scenario: on each word the test builds that the sh reader reads, each POSIX shell reads the same text</summary>

```gherkin
@integration @passed
Scenario: on each word the test builds that the sh reader reads, each POSIX shell reads the same text
  Given words of quoted text, escapes, colons and "$PATH"
  When  the sh reader reads a word
  Then  sh, dash and bash read the same text from it
```

</details>

<details>
<summary>Scenario: PowerShell reads every quoted value back as exactly that text, and its PATH line as the folders first</summary>

```gherkin
@integration @passed
Scenario: PowerShell reads every quoted value back as exactly that text, and its PATH line as the folders first
  Given 160 texts and the folders C:/O’Neil and D:/a 'b'
  When  PowerShell 7.5.4 reads their quoted strings and runs the PATH line
  Then  it reads each text back, and PATH is the folders first, then old
```

</details>

<details>
<summary>Scenario: on each expression the test builds, PowerShell evaluates it to the same text the PowerShell reader reads</summary>

```gherkin
@integration @passed
Scenario: on each expression the test builds, PowerShell evaluates it to the same text the PowerShell reader reads
  Given expressions of quoted strings with doubled quotes of each kind, [IO.Path]::PathSeparator and $env:PATH
  When  the PowerShell reader reads each one
  Then  PowerShell 7.5.4 evaluates it to the same text
```

</details>

</details>

<details>
<summary>sessionEnvironment puts the pinned Verus first only from pdd-kit's tools folder or ~/.local/verus, never from the session's project or another release</summary>

```mermaid
flowchart LR
    look["where is Verus 0.2026.11.29?"] --> tools{"tools folder or ~/.local/verus?"}
    tools -- yes --> first["first on PATH"]
    tools -- "only ./.verus in the project" --> no["not on PATH"]
```

**Caption:** A Verus bundle in the project's own .verus folder never reaches PATH; only the pinned one where only the person writes does.

**Tests**

<details>
<summary>Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release</summary>

```gherkin
@integration @passed
Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release
  Given a project holding its own .verus folder
  When  a session starts
  Then  PATH starts with the tools folder's pinned Verus, not the project's
```

</details>

</details>

<details>
<summary>sessionEnvironment names VERUS_Z3_PATH only when it is unset and the pinned Verus bundle holds z3</summary>

```mermaid
flowchart LR
    z["VERUS_Z3_PATH already /opt/z3"] --> set{"unset?"}
    set -- no --> keep["stays /opt/z3"]
    set -- yes --> name["the bundle's z3"]
```

**Caption:** A Z3 the person already named stays theirs.

**Tests**

<details>
<summary>Scenario: without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs</summary>

```gherkin
@integration @passed
Scenario: without the pinned Verus installed, only pdd-kit goes on PATH, and a Z3 the person named stays theirs
  Given VERUS_Z3_PATH set by the person and no pinned Verus
  When  pdd-kit tool env runs
  Then  only pdd-kit's folder goes on PATH
  And   VERUS_Z3_PATH is not printed
```

</details>

</details>

<details>
<summary>pdd-kit tool env always exits 0, and a problem prints a note on stderr and nothing on stdout</summary>

```mermaid
flowchart LR
    run["pdd-kit tool env --shell fish"] --> err["stderr: a note"] --> code["exit 0, stdout empty"]
```

**Caption:** A call it can't serve still exits 0, so a session hook never fails.

**Tests**

<details>
<summary>Scenario: a call it can't read still exits 0, for a session hook, with a note on stderr and nothing on stdout</summary>

```gherkin
@integration @passed
Scenario: a call it can't read still exits 0, for a session hook, with a note on stderr and nothing on stdout
  Given a call with an unknown shell
  When  pdd-kit tool env runs
  Then  it exits 0
  And   stdout is empty
```

</details>

</details>

## 8. `pdd-kit tool <backend> <tool>` → [`runTool`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-cli.ts#L159-L242), [`isSafeGroupId`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group-rules.ts#L7-L15), [`isMarkFor`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L67-L77), [`markLine`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L57-L61)

- **Description:** Runs one proof backend's tool, installing its pinned toolchain first when it is missing.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`process-group-rules.ts:7-15`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group-rules.ts#L7-L15)

```typescript
export function isSafeGroupId(pid: number, ownPid: number, ownGroup: number | undefined): boolean {
  // The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known
  //@ ensures \result ==> (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup))
  //@ ensures (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup)) ==> \result
  if (!(2 <= pid && pid <= 2147483647)) return false;
  if (pid === ownPid) return false;
  if (ownGroup !== undefined && pid === ownGroup) return false;
  return true;
}
```

[`tool-mark.ts:67-69`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L67-L69)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`tool-mark.ts:57-59`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L57-L59)

```typescript
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
```

[`tool-mark.test.ts:174-181`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.test.ts#L174-L181)

```typescript
//@ requires forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1)))
//@ requires forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1)))
//@ requires id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1)))
// The mark an install writes passes the mark check for the same tool and version
//@ ensures \result === true
export function writtenMarkPasses(tool: string, version: string, id: string): boolean {
  return isMarkFor(markLine(tool, version, id), tool, version);
}
```

</details>

### Invariants

<details>
<summary>A tool download that pdd-kit pins by SHA-256 is unpacked or kept only after its SHA-256 matches the pin</summary>

```mermaid
flowchart LR
    d["verus-0.2026.11.29-x86-linux.zip"] --> sum{"SHA-256 is the pinned one?"}
    sum -- no --> stop["stops, naming both hashes; nothing installed"]
    sum -- yes --> unpack["unpacked, then moved into the tools folder"]
```

**Caption:** A download whose SHA-256 isn't the pinned one stops the install before anything is unpacked.

**Tests**

<details>
<summary>Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks anything</summary>

```gherkin
@integration @passed
Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks anything
  Given a Verus download
  When  the documented install runs
  Then  it checks the SHA-256 before it unpacks
```

</details>

<details>
<summary>Scenario: a download whose SHA-256 isn't the pinned one is never installed: the install stops naming both hashes</summary>

```gherkin
@integration @passed
Scenario: a download whose SHA-256 isn't the pinned one is never installed: the install stops naming both hashes
  Given a TLA+ tools download with the wrong SHA-256
  When  the install runs
  Then  it stops naming both hashes
  And   nothing is installed
```

</details>

</details>

<details>
<summary>The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known</summary>

```mermaid
flowchart LR
    pid["PID 4242, own PID 100, own group 100"] --> r{"2..2147483647, not 100?"}
    r -- yes --> ok["signal group 4242"]
    r -- "0, 1, 100, 2147483648" --> no["refused"]
```

**Caption:** Group 4242 may be signalled; 0, 1, pdd-kit's own 100 and 2147483648 are refused.

**Formal spec**

[`process-group-rules.ts:7-15`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group-rules.ts#L7-L15)

```typescript
export function isSafeGroupId(pid: number, ownPid: number, ownGroup: number | undefined): boolean {
  // The process group rule accepts a PID only from 2 to 2147483647, never pdd-kit's own PID, and never its own process group when that group is known
  //@ ensures \result ==> (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup))
  //@ ensures (2 <= pid && pid <= 2147483647 && pid !== ownPid && (ownGroup === undefined || pid !== ownGroup)) ==> \result
  if (!(2 <= pid && pid <= 2147483647)) return false;
  if (pid === ownPid) return false;
  if (ownGroup !== undefined && pid === ownGroup) return false;
  return true;
}
```

**Tests**

<details>
<summary>Scenario: spotLowestPid</summary>

```gherkin
@test @proved @spotLowestPid
Scenario: spotLowestPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: spotInitPid</summary>

```gherkin
@test @proved @spotInitPid
Scenario: spotInitPid
  Given own PID 100 and an unknown own group
  When  the rule checks 1
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotHighestPid</summary>

```gherkin
@test @proved @spotHighestPid
Scenario: spotHighestPid
  Given own PID 100 and own group 200
  When  the rule checks 2147483647
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: spotWrappingPid</summary>

```gherkin
@test @proved @spotWrappingPid
Scenario: spotWrappingPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2147483648
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotOwnPid</summary>

```gherkin
@test @proved @spotOwnPid
Scenario: spotOwnPid
  Given own PID 100 and an unknown own group
  When  the rule checks 100
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotKnownOwnGroup</summary>

```gherkin
@test @proved @spotKnownOwnGroup
Scenario: spotKnownOwnGroup
  Given own PID 100 and own group 200
  When  the rule checks 200
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: spotOtherGroup</summary>

```gherkin
@test @proved @spotOtherGroup
Scenario: spotOtherGroup
  Given own PID 100 and own group 200
  When  the rule checks 300
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: spotUnknownGroup</summary>

```gherkin
@test @proved @spotUnknownGroup
Scenario: spotUnknownGroup
  Given own PID 100 and an unknown own group
  When  the rule checks 200
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteKnownOwnGroup</summary>

```gherkin
@test @refuted @refuteKnownOwnGroup
Scenario: refuteKnownOwnGroup
  Given own PID 100 and own group 200
  When  the rule checks 200
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteWrappingPid</summary>

```gherkin
@test @refuted @refuteWrappingPid
Scenario: refuteWrappingPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2147483648
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteOwnPid</summary>

```gherkin
@test @refuted @refuteOwnPid
Scenario: refuteOwnPid
  Given own PID 100 and an unknown own group
  When  the rule checks 100
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteUnknownGroup</summary>

```gherkin
@test @refuted @refuteUnknownGroup
Scenario: refuteUnknownGroup
  Given own PID 100 and an unknown own group
  When  the rule checks 200
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: refuteHighestPid</summary>

```gherkin
@test @refuted @refuteHighestPid
Scenario: refuteHighestPid
  Given own PID 100 and own group 200
  When  the rule checks 2147483647
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: refuteOtherGroup</summary>

```gherkin
@test @refuted @refuteOtherGroup
Scenario: refuteOtherGroup
  Given own PID 100 and own group 200
  When  the rule checks 300
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: refuteInitPid</summary>

```gherkin
@test @refuted @refuteInitPid
Scenario: refuteInitPid
  Given own PID 100 and an unknown own group
  When  the rule checks 1
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuteLowestPid</summary>

```gherkin
@test @refuted @refuteLowestPid
Scenario: refuteLowestPid
  Given own PID 100 and an unknown own group
  When  the rule checks 2
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: isSafeGroupId refuses NaN, a number the proof's integers don't include</summary>

```gherkin
@unit @passed
Scenario: isSafeGroupId refuses NaN, a number the proof's integers don't include
  Given own PID 100, with the own group unknown and with own group 200
  When  the rule checks NaN
  Then  it refuses it both times
```

</details>

Still open: Off Linux, or when /proc/self/stat can't be read, the own group is unknown and the rule promises nothing about it: a PID that is the real own group is accepted there. Reading it on macOS needs getpgrp(), through the native module or a spawn.

</details>

<details>
<summary>pdd-kit checks every process group it signals with that rule, and refuses a PID that isn't an integer</summary>

```mermaid
flowchart LR
    stop["stop a tool's commands"] --> check["process group rule"] --> kill["process.kill(-4242)"]
    check -- refused --> none["no signal sent"]
```

**Caption:** Every process group signal goes through the rule first, and a refused PID sends nothing.

**Tests**

<details>
<summary>Scenario: isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids</summary>

```gherkin
@integration @passed
Scenario: isSafeProcessGroupId refuses 0, 1, negatives, non-integers, int32 wraps, own pid and own pgid, and accepts valid group ids
  Given the PIDs 0, 1, -5, 2.5, 4294967296, its own PID and its own group
  When  each is checked
  Then  each is refused
```

</details>

<details>
<summary>Scenario: packages/core/src/process-group.ts is the sole tracked JS/TS file calling process.kill with a negated or unsafe pid, and no tracked shell script uses kill -- -PGID</summary>

```gherkin
@integration @passed
Scenario: packages/core/src/process-group.ts is the sole tracked JS/TS file calling process.kill with a negated or unsafe pid, and no tracked shell script uses kill -- -PGID
  Given the repository's tracked files
  When  the scan runs
  Then  only process-group.ts signals a process group
```

</details>

</details>

<details>
<summary>The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes</summary>

```mermaid
flowchart LR
    m[".pdd-kit-tool.json"] --> exact{"exactly the line for lemmascript 0.6.6?"}
    exact -- yes --> ours["PDD Kit's install"]
    exact -- "extra key, indented, or id ABC" --> not["not PDD Kit's"]
```

**Caption:** Only the exact line an install writes marks a folder as PDD Kit's; an uppercase id or extra key doesn't.

**Formal specs**

[`tool-mark.ts:67-69`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L67-L69)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  // The mark check accepts a mark only when it is exactly the one line an install of that tool and version writes, with an id of lowercase hex and dashes
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`tool-mark.ts:57-59`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L57-L59)

```typescript
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
```

[`tool-mark.ts:11-13`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L11-L13)

```typescript
export function isNameChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c >= " " && c <= "~" && c !== "\"" && c !== "\\")
```

[`tool-mark.ts:18-20`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L18-L20)

```typescript
export function isIdChar(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c === "-"))
```

**Tests**

<details>
<summary>Scenario: the line an install of tla 1.8 writes under id 4e5f-6a is tla 1.8's mark</summary>

```gherkin
@test @proved @spotAcceptsInstalledLine
Scenario: the line an install of tla 1.8 writes under id 4e5f-6a is tla 1.8's mark
  Given the text {"tool":"tla","version":"1.8","id":"4e5f-6a"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: the installed line is rejected</summary>

```gherkin
@test @refuted @refuteAcceptsInstalledLine
Scenario: refuted: the installed line is rejected
  Given the text {"tool":"tla","version":"1.8","id":"4e5f-6a"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: an id of dashes alone is lowercase hex and dashes, so the line is a mark</summary>

```gherkin
@test @proved @spotAcceptsDashId
Scenario: an id of dashes alone is lowercase hex and dashes, so the line is a mark
  Given the text {"tool":"tla","version":"1.8","id":"-"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: an id of dashes alone is rejected</summary>

```gherkin
@test @refuted @refuteAcceptsDashId
Scenario: refuted: an id of dashes alone is rejected
  Given the text {"tool":"tla","version":"1.8","id":"-"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: an empty id is no install id, so the line is no mark</summary>

```gherkin
@test @proved @spotRejectsEmptyId
Scenario: an empty id is no install id, so the line is no mark
  Given the text {"tool":"tla","version":"1.8","id":""} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an empty id is accepted</summary>

```gherkin
@test @refuted @refuteRejectsEmptyId
Scenario: refuted: an empty id is accepted
  Given the text {"tool":"tla","version":"1.8","id":""} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: uppercase hex is no install id, so the line is no mark</summary>

```gherkin
@test @proved @spotRejectsUppercaseId
Scenario: uppercase hex is no install id, so the line is no mark
  Given the text {"tool":"tla","version":"1.8","id":"4E5F"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an uppercase id is accepted</summary>

```gherkin
@test @refuted @refuteRejectsUppercaseId
Scenario: refuted: an uppercase id is accepted
  Given the text {"tool":"tla","version":"1.8","id":"4E5F"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the same record laid out with a space is no mark</summary>

```gherkin
@test @proved @spotRejectsOtherLayout
Scenario: the same record laid out with a space is no mark
  Given the text {"tool":"tla", "version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: another layout is accepted</summary>

```gherkin
@test @refuted @refuteRejectsOtherLayout
Scenario: refuted: another layout is accepted
  Given the text {"tool":"tla", "version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the line without its newline is no mark</summary>

```gherkin
@test @proved @spotRejectsMissingNewline
Scenario: the line without its newline is no mark
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} with no newline
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: the line without its newline is accepted</summary>

```gherkin
@test @refuted @refuteRejectsMissingNewline
Scenario: refuted: the line without its newline is accepted
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} with no newline
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the line with a second newline is no mark</summary>

```gherkin
@test @proved @spotRejectsSecondNewline
Scenario: the line with a second newline is no mark
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and two newlines
  When  the mark check reads it for tla 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: the line with a second newline is accepted</summary>

```gherkin
@test @refuted @refuteRejectsSecondNewline
Scenario: refuted: the line with a second newline is accepted
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and two newlines
  When  the mark check reads it for tla 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: tla 1.8's mark is not tla 1.9's</summary>

```gherkin
@test @proved @spotRejectsOtherVersion
Scenario: tla 1.8's mark is not tla 1.9's
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.9
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: tla 1.8's mark is tla 1.9's</summary>

```gherkin
@test @refuted @refuteRejectsOtherVersion
Scenario: refuted: tla 1.8's mark is tla 1.9's
  Given the text {"tool":"tla","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for tla 1.9
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: a tool named with a backslash has no mark the check accepts, even its own line</summary>

```gherkin
@test @proved @spotRejectsBackslashName
Scenario: a tool named with a backslash has no mark the check accepts, even its own line
  Given the text {"tool":"a\b","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for the tool a\b at 1.8
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: a backslash name's own line is accepted</summary>

```gherkin
@test @refuted @refuteRejectsBackslashName
Scenario: refuted: a backslash name's own line is accepted
  Given the text {"tool":"a\b","version":"1.8","id":"4e5f"} and a newline
  When  the mark check reads it for the tool a\b at 1.8
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: a tilde may stand in a tool's name or version</summary>

```gherkin
@test @proved @spotNameCharTilde
Scenario: a tilde may stand in a tool's name or version
  Given the character ~
  When  the name rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a tilde is no name character</summary>

```gherkin
@test @refuted @refuteNameCharTilde
Scenario: refuted: a tilde is no name character
  Given the character ~
  When  the name rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: a double quote may not, since the line writes names as they are</summary>

```gherkin
@test @proved @spotNameCharQuote
Scenario: a double quote may not, since the line writes names as they are
  Given the character "
  When  the name rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: a double quote is a name character</summary>

```gherkin
@test @refuted @refuteNameCharQuote
Scenario: refuted: a double quote is a name character
  Given the character "
  When  the name rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: a dash is an install id's character</summary>

```gherkin
@test @proved @spotIdCharDash
Scenario: a dash is an install id's character
  Given the character -
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a dash is no id character</summary>

```gherkin
@test @refuted @refuteIdCharDash
Scenario: refuted: a dash is no id character
  Given the character -
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: an uppercase A is not</summary>

```gherkin
@test @proved @spotIdCharUppercase
Scenario: an uppercase A is not
  Given the character A
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an uppercase A is an id character</summary>

```gherkin
@test @refuted @refuteIdCharUppercase
Scenario: refuted: an uppercase A is an id character
  Given the character A
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: for a plain tool and version, isMarkFor on the latin1 text decides every mark as the old regex check did</summary>

```gherkin
@integration @passed
Scenario: for a plain tool and version, isMarkFor on the latin1 text decides every mark as the old regex check did
  Given more than 500 texts: the tla 1.8 line with each character dropped, replaced or doubled, and other ids
  When  each is read as UTF-8 and as latin1 bytes
  Then  isMarkFor on the latin1 text agrees with the old regex check every time
```

</details>

<details>
<summary>Scenario: text outside printable ASCII is never a mark, in node as in the proof</summary>

```gherkin
@integration @passed
Scenario: text outside printable ASCII is never a mark, in node as in the proof
  Given names and texts with a non-BMP character, a lone surrogate, é, DEL, a tab or a quote
  When  node runs the rule on them
  Then  none of them is a mark, as the proof says
```

</details>

<details>
<summary>Scenario: latin1 reads each byte as the one character of the same code</summary>

```gherkin
@integration @passed
Scenario: latin1 reads each byte as the one character of the same code
  Given the 256 bytes 0 to 255
  When  they are read as latin1
  Then  each is the one character of the same code, and back
```

</details>

<details>
<summary>Scenario: a space may stand in a tool's name or version</summary>

```gherkin
@test @proved @spotNameCharSpace
Scenario: a space may stand in a tool's name or version
  Given the character space
  When  the name rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a space is no name character</summary>

```gherkin
@test @refuted @refuteNameCharSpace
Scenario: refuted: a space is no name character
  Given the character space
  When  the name rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: 0 is an install id's character</summary>

```gherkin
@test @proved @spotIdCharZero
Scenario: 0 is an install id's character
  Given the character 0
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: 0 is no id character</summary>

```gherkin
@test @refuted @refuteIdCharZero
Scenario: refuted: 0 is no id character
  Given the character 0
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: 9 is one too</summary>

```gherkin
@test @proved @spotIdCharNine
Scenario: 9 is one too
  Given the character 9
  When  the id rule reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: 9 is no id character</summary>

```gherkin
@test @refuted @refuteIdCharNine
Scenario: refuted: 9 is no id character
  Given the character 9
  When  the id rule reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: verus is a plain name</summary>

```gherkin
@test @proved @spotPlainName
Scenario: verus is a plain name
  Given the name verus
  When  the plain-name check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: verus is not plain</summary>

```gherkin
@test @refuted @refutePlainName
Scenario: refuted: verus is not plain
  Given the name verus
  When  the plain-name check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: a name that starts with a double quote is not</summary>

```gherkin
@test @proved @spotPlainNameQuoteFirst
Scenario: a name that starts with a double quote is not
  Given the name "verus
  When  the plain-name check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: a leading quote is plain</summary>

```gherkin
@test @refuted @refutePlainNameQuoteFirst
Scenario: refuted: a leading quote is plain
  Given the name "verus
  When  the plain-name check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: an empty id is no install id</summary>

```gherkin
@test @proved @spotMarkIdEmpty
Scenario: an empty id is no install id
  Given the id ""
  When  the id check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: refuted: an empty id is an install id</summary>

```gherkin
@test @refuted @refuteMarkIdEmpty
Scenario: refuted: an empty id is an install id
  Given the id ""
  When  the id check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: one lowercase hex digit is an install id</summary>

```gherkin
@test @proved @spotMarkIdOneChar
Scenario: one lowercase hex digit is an install id
  Given the id a
  When  the id check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: a one-character id is no install id</summary>

```gherkin
@test @refuted @refuteMarkIdOneChar
Scenario: refuted: a one-character id is no install id
  Given the id a
  When  the id check reads it
  Then  it rejects it
```

</details>

<details>
<summary>Scenario: lowercase hex and dashes make an install id</summary>

```gherkin
@test @proved @spotMarkIdHexAndDashes
Scenario: lowercase hex and dashes make an install id
  Given the id 4e5f-6a
  When  the id check reads it
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: refuted: hex and dashes make no install id</summary>

```gherkin
@test @refuted @refuteMarkIdHexAndDashes
Scenario: refuted: hex and dashes make no install id
  Given the id 4e5f-6a
  When  the id check reads it
  Then  it rejects it
```

</details>

</details>

<details>
<summary>The mark an install writes passes the mark check for the same tool and version</summary>

```mermaid
flowchart LR
    w["install writes the mark for verus 0.2026.11.29, id 9c-11"] --> c["mark check for verus 0.2026.11.29"] --> yes["accepted"]
```

**Caption:** What an install writes is exactly what the check accepts for the same tool and version. The proof covers a tool and version of printable ASCII without a quote or backslash, and an install id, which every tool PDD Kit installs meets: PDD Kit installs and marks no tool outside that domain, and both readers use the proved check alone.

**Formal specs**

[`tool-mark.ts:57-59`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L57-L59)

```typescript
export function markLine(tool: string, version: string, id: string): string {
  // Note: the line itself, so a proof that imports this file can read what an install writes.
  //@ ensures \result === "{\"tool\":\"" + tool + "\",\"version\":\"" + version + "\",\"id\":\"" + id + "\"}\n"
```

[`tool-mark.ts:67-69`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L67-L69)

```typescript
export function isMarkFor(text: string, tool: string, version: string): boolean {
  //@ ensures \result <==> (forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1))) && forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1))) && exists(id: string, id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1))) && text === markLine(tool, version, id)))
```

[`tool-mark.test.ts:174-181`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.test.ts#L174-L181)

```typescript
//@ requires forall(k: nat, k < tool.length ==> isNameChar(tool.slice(k, k + 1)))
//@ requires forall(k: nat, k < version.length ==> isNameChar(version.slice(k, k + 1)))
//@ requires id.length > 0 && forall(k: nat, k < id.length ==> isIdChar(id.slice(k, k + 1)))
// The mark an install writes passes the mark check for the same tool and version
//@ ensures \result === true
export function writtenMarkPasses(tool: string, version: string, id: string): boolean {
  return isMarkFor(markLine(tool, version, id), tool, version);
}
```

**Tests**

<details>
<summary>Scenario: a plain tool and version with an install id: the line written passes the check</summary>

```gherkin
@test @proved @writtenMarkPasses
Scenario: a plain tool and version with an install id: the line written passes the check
  Given a tool and version of printable ASCII without a quote or backslash, and an id of lowercase hex and dashes
  When  the mark check reads the line markLine writes for them
  Then  it accepts it
```

</details>

<details>
<summary>Scenario: the line an install of tla 1.8 writes under id 4e5f</summary>

```gherkin
@test @proved @spotMarkLine
Scenario: the line an install of tla 1.8 writes under id 4e5f
  Given the tool tla, the version 1.8 and the id 4e5f
  When  markLine writes the line
  Then  it is {"tool":"tla","version":"1.8","id":"4e5f"} and a newline
```

</details>

<details>
<summary>Scenario: refuted: the line has no newline</summary>

```gherkin
@test @refuted @refuteMarkLine
Scenario: refuted: the line has no newline
  Given the tool tla, the version 1.8 and the id 4e5f
  When  markLine writes the line
  Then  it is {"tool":"tla","version":"1.8","id":"4e5f"} with no newline
```

</details>

<details>
<summary>Scenario: every tool pdd-kit marks has a name and version of printable ASCII without a quote or backslash</summary>

```gherkin
@integration @passed
Scenario: every tool pdd-kit marks has a name and version of printable ASCII without a quote or backslash
  Given every pinned tool and every backend source checkout pdd-kit installs
  When  the test reads each one's name and version
  Then  each is printable ASCII without a quote or backslash
```

</details>

<details>
<summary>Scenario: for every tool pdd-kit marks, the mark line is the JSON record of the tool, its version and the id, and a newline</summary>

```gherkin
@integration @passed
Scenario: for every tool pdd-kit marks, the mark line is the JSON record of the tool, its version and the id, and a newline
  Given every tool pdd-kit installs and a random UUID
  When  markLine writes its line
  Then  it equals JSON.stringify's record and a newline, and the check accepts it
```

</details>

<details>
<summary>Scenario: randomUUID gives an install id: lowercase hex and dashes</summary>

```gherkin
@integration @passed
Scenario: randomUUID gives an install id: lowercase hex and dashes
  Given 1000 calls to randomUUID
  When  the id rule reads each
  Then  each is an install id
```

</details>

</details>

<details>
<summary>An install marks a folder it makes, repairs a folder as PDD Kit's only under its mark, and installs and marks nothing for a tool whose name or version is outside the proved names</summary>

```mermaid
flowchart LR
    dir["~/.pdd-kit/tools/verus/1.0"] --> made{"made now, or already marked?"}
    made -- "neither: someone made it" --> keep["left unmarked, contents kept"]
    made -- yes --> mark["marked anew when done"]
```

**Caption:** A tool folder someone made before the install is never marked; an already marked one is repaired and marked anew.

**Tests**

<details>
<summary>Scenario: a tool that isn't in pdd-kit's tools folder is installed into <tools>/<tool>/<version> with a mark naming it, and a later run reuses that copy without installing again</summary>

```gherkin
@integration @passed
Scenario: a tool that isn't in pdd-kit's tools folder is installed into <tools>/<tool>/<version> with a mark naming it, and a later run reuses that copy without installing again
  Given an empty tools folder
  When  pdd-kit installs widget 1.2.3 twice
  Then  its folder holds a mark naming widget, 1.2.3 and a 36-character id, and the second run installs nothing
```

</details>

<details>
<summary>Scenario: an install into a tool's folder that was there already leaves it unmarked, and keeps what was in it</summary>

```gherkin
@integration @passed
Scenario: an install into a tool's folder that was there already leaves it unmarked, and keeps what was in it
  Given widget 1.2.3's folder already holding notes.md and no mark
  When  pdd-kit installs widget 1.2.3 into it
  Then  notes.md is kept and the folder has no mark
```

</details>

<details>
<summary>Scenario: an install marks its folder with the JSON line for a plain version, and repairs a folder under that mark</summary>

```gherkin
@integration @passed
Scenario: an install marks its folder with the JSON line for a plain version, and repairs a folder under that mark
  Given widget at 1.2.3
  When  pdd-kit installs it, then installs it again after its tool file is gone
  Then  the folder holds the JSON line with an install id, and a new id after the repair
```

</details>

<details>
<summary>Scenario: a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there</summary>

```gherkin
@integration @passed
Scenario: a tool whose version is outside the proved names gets no install and no mark, even with a folder of its own JSON line there
  Given widget at a version holding é and a non-BMP character, a tab, a quote or a backslash
  When  pdd-kit installs it, with no folder and then with a folder holding that version's JSON line as its mark
  Then  the install is refused with nothing installed, no folder is made, and the folder and its mark stay as they were
```

</details>

<details>
<summary>Scenario: a folder that was there before, with a mark laid out otherwise, stays unmarked after an install into it</summary>

```gherkin
@integration @passed
Scenario: a folder that was there before, with a mark laid out otherwise, stays unmarked after an install into it
  Given widget's folder holding the record laid out with a space
  When  pdd-kit installs widget into it
  Then  that file is kept as it was
```

</details>

<details>
<summary>Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks it outside the checkout, and only then moves it into pdd-kit's tools folder, marked as PDD Kit's</summary>

```gherkin
@integration @passed
Scenario: the documented Verus install checks the zip's SHA-256 before it unpacks it outside the checkout, and only then moves it into pdd-kit's tools folder, marked as PDD Kit's
  Given the Verus install script and a local release zip
  When  it installs, repairs, and finds marks pdd-kit's own install wrote and foreign ones
  Then  it marks only folders that are PDD Kit's, under a new id on repair
```

</details>

<details>
<summary>Scenario: the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes</summary>

```gherkin
@integration @passed
Scenario: the install script, the core's install in place, and uninstall --purge take the same marks as PDD Kit's, and only the record an install writes
  Given marks laid out canonically, indented, nested, inside other text, and with more in them
  When  the Verus install script, the core's install in place and uninstall --purge each read every one
  Then  all three take the same marks as PDD Kit's: only the record an install writes
```

</details>

<details>
<summary>Scenario: a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal</summary>

```gherkin
@integration @passed
Scenario: a tool whose name or version holds a tab or a quote is never PDD Kit's: the core's install refuses it, and uninstall --purge never lists its folder for removal
  Given folders of verus named with a tab or a quote, and of verus at a version with a tab, each holding JSON.stringify's line as its mark
  When  the core's install in place and uninstall --purge read each
  Then  the install refuses the tool, and uninstall --purge lists none of them for removal
```

</details>

<details>
<summary>Scenario: a repair of PDD Kit's folder while uninstall --purge asks keeps the repaired tool</summary>

```gherkin
@integration @passed
Scenario: a repair of PDD Kit's folder while uninstall --purge asks keeps the repaired tool
  Given a marked tool folder that uninstall --purge has listed
  When  an install repairs it before uninstall goes on
  Then  the repaired tool is kept
```

</details>

</details>

<details>
<summary>A failed install command stops with the tool, its version, the command, its error and the hosts to allow, and a relocatable tool's half-made copy never takes the tool's place</summary>

```mermaid
flowchart LR
    i["install lemmascript 0.6.6 in a staging folder"] --> fail["npm fails: ECONNREFUSED"] --> stop["stop: tool, version, command, error, hosts"]
    fail --> none["staging folder removed; nothing at the tool's place"]
```

**Caption:** A failed command names everything needed to fix it, and a relocatable tool's staging folder never moves into place.

**Tests**

<details>
<summary>Scenario: an install that fails stops with the tool, its version, the command and its error, and the hosts to allow; it leaves no half-made copy to be taken for the tool</summary>

```gherkin
@integration @passed
Scenario: an install that fails stops with the tool, its version, the command and its error, and the hosts to allow; it leaves no half-made copy to be taken for the tool
  Given an install whose command fails
  When  a tool needs that tool
  Then  it stops with the tool, version, command, error and hosts
  And   no folder is left at the tool's place
```

</details>

</details>

## 9. `pdd-kit mcp` → [`runMcpServer`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L138-L144), [`negotiateVersion`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.ts#L4-L12), [`insideFolder`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.ts#L19-L25), [`McpRootsSpec`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

- **Description:** Serves the ast_grep tool to a coding agent over the Model Context Protocol on stdin and stdout.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`protocol-rules.ts:4-9`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.ts#L4-L9)

```typescript
export function negotiateVersion(versions: readonly string[], requested: string): string {
  //@ requires versions.length > 0
  // The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise
  //@ ensures exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === requested
  //@ ensures !exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === versions[0]
  //@ ensures exists(i: nat, i < versions.length && versions[i] === \result)
```

[`protocol-rules.ts:19-22`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.ts#L19-L22)

```typescript
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
```

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

</details>

### Formal Model

<details>
<summary>Formal model</summary>

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

</details>

### Invariants

<details>
<summary>The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise</summary>

```mermaid
flowchart LR
    req["initialize, protocolVersion 2025-03-26"] --> known{"spoken by the server?"}
    known -- yes --> same["answers 2025-03-26"]
    known -- "1999-01-01: no" --> newest["answers 2025-11-25"]
```

**Caption:** A client asking for 2025-03-26 gets it; one asking for 1999-01-01 gets the newest, 2025-11-25.

**Formal spec**

[`protocol-rules.ts:4-9`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.ts#L4-L9)

```typescript
export function negotiateVersion(versions: readonly string[], requested: string): string {
  //@ requires versions.length > 0
  // The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise
  //@ ensures exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === requested
  //@ ensures !exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === versions[0]
  //@ ensures exists(i: nat, i < versions.length && versions[i] === \result)
```

**Tests**

<details>
<summary>Scenario: a client asking for a version the server speaks gets that version</summary>

```gherkin
@test @proved @spotSpokenVersion
Scenario: a client asking for a version the server speaks gets that version
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "2025-06-18"
  Then  the rule returns "2025-06-18"
```

</details>

<details>
<summary>Scenario: a client asking for a version the server doesn't speak gets the newest</summary>

```gherkin
@test @proved @spotUnknownVersion
Scenario: a client asking for a version the server doesn't speak gets the newest
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "1999-01-01"
  Then  the rule returns "2025-11-25"
```

</details>

<details>
<summary>Scenario: a server that speaks one version answers with it when the client asks for another</summary>

```gherkin
@test @proved @spotSingleVersion
Scenario: a server that speaks one version answers with it when the client asks for another
  Given the versions ["2025-11-25"]
  When  the client asks for "2024-11-05"
  Then  the rule returns "2025-11-25"
```

</details>

<details>
<summary>Scenario: refuted: an unknown version is echoed back</summary>

```gherkin
@test @refuted @refuteUnknownVersionEchoed
Scenario: refuted: an unknown version is echoed back
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "1999-01-01"
  Then  the rule returns "1999-01-01"
```

</details>

<details>
<summary>Scenario: refuted: a spoken version is replaced by the newest</summary>

```gherkin
@test @refuted @refuteSpokenVersionReplaced
Scenario: refuted: a spoken version is replaced by the newest
  Given the versions ["2025-11-25", "2025-06-18", "2024-11-05"]
  When  the client asks for "2025-06-18"
  Then  the rule returns "2025-11-25"
```

</details>

<details>
<summary>Scenario: lists its protocol versions newest first, none of them empty, so the first is the newest</summary>

```gherkin
@integration @passed
Scenario: lists its protocol versions newest first, none of them empty, so the first is the newest
  Given pdd-kit mcp's protocol versions
  When  the test reads them in order
  Then  each is a YYYY-MM-DD date, later than the one after it
```

</details>

<details>
<summary>Scenario: answers an initialize whose protocol version isn't a string with its newest version</summary>

```gherkin
@integration @passed
Scenario: answers an initialize whose protocol version isn't a string with its newest version
  Given a new pdd-kit mcp server for each input
  When  a client initializes with the protocol version 20251125, or with none
  Then  each answer names the server's newest version
```

</details>

</details>

<details>
<summary>The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..</summary>

```mermaid
flowchart LR
    p["/work/app/src relative to /work/app is src"] --> r{"empty, or relative with a first segment other than ..?"}
    r -- "src, ..cache: yes" --> in["inside"]
    r -- "../etc: no" --> out["outside"]
```

**Caption:** src and a folder named ..cache are inside the root; ../etc is outside.

**Formal spec**

[`protocol-rules.ts:19-22`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.ts#L19-L22)

```typescript
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
```

[`protocol-rules.spec.lean:51-53`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/protocol-rules.spec.lean#L51-L53)

```lean
theorem indexOf_eq_zero_iff_slice (s t : String) (ht : t.toList.length = 3) :
    JSString.indexOf s t = 0 ↔ JSString.slice s 0 3 = t := by
  rw [indexOf_eq_zero_iff_isPrefixOf s t (fun e => by simp [e] at ht), slice_zero_eq_iff_isPrefixOf s t 3 (by simp [ht])]
```

**Tests**

<details>
<summary>Scenario: the root folder itself, whose relative path is empty, counts as inside</summary>

```gherkin
@test @proved @spotRootItself
Scenario: the root folder itself, whose relative path is empty, counts as inside
  Given the relative path "" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a file below the root counts as inside</summary>

```gherkin
@test @proved @spotBelowRoot
Scenario: a file below the root counts as inside
  Given the relative path "src/cache.rs" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a folder whose name starts with one dot counts as inside</summary>

```gherkin
@test @proved @spotDotFolder
Scenario: a folder whose name starts with one dot counts as inside
  Given the relative path ".github/workflows" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a sibling of the root counts as outside</summary>

```gherkin
@test @proved @spotSibling
Scenario: a sibling of the root counts as outside
  Given the relative path "../other/src" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: the root's parent counts as outside</summary>

```gherkin
@test @proved @spotParent
Scenario: the root's parent counts as outside
  Given the relative path ".." that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: a folder named ..cache inside the root counts as inside: its first segment is ..cache, not ..</summary>

```gherkin
@test @proved @spotDotDotName
Scenario: a folder named ..cache inside the root counts as inside: its first segment is ..cache, not ..
  Given the relative path "..cache" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a file in a folder named ..cache inside the root counts as inside</summary>

```gherkin
@test @proved @spotDotDotNameChild
Scenario: a file in a folder named ..cache inside the root counts as inside
  Given the relative path "..cache/x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: the same file, as path.win32.relative writes it, counts as inside</summary>

```gherkin
@test @proved @spotDotDotNameWindowsChild
Scenario: the same file, as path.win32.relative writes it, counts as inside
  Given the relative path "..cache\\x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: a file in the root's parent counts as outside</summary>

```gherkin
@test @proved @spotParentChild
Scenario: a file in the root's parent counts as outside
  Given the relative path "../x" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: the same file, as path.win32.relative writes it, counts as outside</summary>

```gherkin
@test @proved @spotParentWindowsChild
Scenario: the same file, as path.win32.relative writes it, counts as outside
  Given the relative path "..\\x" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: a folder on another Windows drive, whose relative path is absolute, counts as outside</summary>

```gherkin
@test @proved @spotOtherDrive
Scenario: a folder on another Windows drive, whose relative path is absolute, counts as outside
  Given the relative path "D:\\work\\src" that is absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: a sibling of the root counts as inside</summary>

```gherkin
@test @refuted @refuteSiblingInside
Scenario: refuted: a sibling of the root counts as inside
  Given the relative path "../other/src" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: a folder on another drive counts as inside</summary>

```gherkin
@test @refuted @refuteOtherDriveInside
Scenario: refuted: a folder on another drive counts as inside
  Given the relative path "D:\\work\\src" that is absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: the root folder itself counts as outside</summary>

```gherkin
@test @refuted @refuteRootItselfOutside
Scenario: refuted: the root folder itself counts as outside
  Given the relative path "" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: a folder named ..cache inside the root counts as outside</summary>

```gherkin
@test @refuted @refuteDotDotNameOutside
Scenario: refuted: a folder named ..cache inside the root counts as outside
  Given the relative path "..cache" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: a file in a folder named ..cache counts as outside</summary>

```gherkin
@test @refuted @refuteDotDotNameChildOutside
Scenario: refuted: a file in a folder named ..cache counts as outside
  Given the relative path "..cache/x" that is not absolute
  When  the roots rule reads it
  Then  it counts as outside
```

</details>

<details>
<summary>Scenario: refuted: the root's parent counts as inside</summary>

```gherkin
@test @refuted @refuteParentInside
Scenario: refuted: the root's parent counts as inside
  Given the relative path ".." that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: a file in the root's parent counts as inside</summary>

```gherkin
@test @refuted @refuteParentChildInside
Scenario: refuted: a file in the root's parent counts as inside
  Given the relative path "../x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: refuted: that file, as path.win32.relative writes it, counts as inside</summary>

```gherkin
@test @refuted @refuteParentWindowsChildInside
Scenario: refuted: that file, as path.win32.relative writes it, counts as inside
  Given the relative path "..\\x" that is not absolute
  When  the roots rule reads it
  Then  it counts as inside
```

</details>

<details>
<summary>Scenario: resolves relative paths from the client's root, not the folder the agent started it in</summary>

```gherkin
@integration @passed
Scenario: resolves relative paths from the client's root, not the folder the agent started it in
  Given a client with one root
  When  it calls ast_grep with a relative path
  Then  the path resolves from the root
```

</details>

<details>
<summary>Scenario: a client with roots that lists no local folder may search nothing, not everything</summary>

```gherkin
@integration @passed
Scenario: a client with roots that lists no local folder may search nothing, not everything
  Given a client with roots that lists no local folder
  When  it calls ast_grep
  Then  the call is refused
```

</details>

<details>
<summary>Scenario: asks for absolute paths when the agent starts it in its plugin folder and names no project</summary>

```gherkin
@integration @passed
Scenario: asks for absolute paths when the agent starts it in its plugin folder and names no project
  Given pdd-kit mcp started in its plugin folder, with no roots
  When  a call names a relative path
  Then  the call asks for absolute paths
```

</details>

<details>
<summary>Scenario: searches a missing path inside a root reached through a link the same way as through the root itself</summary>

```gherkin
@integration @passed
Scenario: searches a missing path inside a root reached through a link the same way as through the root itself
  Given a client whose root is a link to the project
  When  it calls ast_grep on missing.rs, and on missing.rs with lib.rs
  Then  the first answers "ast_grep path does not exist: missing.rs", and the second searches lib.rs
```

</details>

<details>
<summary>Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`</summary>

```gherkin
@integration @passed
Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`
  Given a root holding out-link, a link to a folder outside it
  When  it calls ast_grep on out-link/missing.rs, and on out-link/../escape.rs
  Then  the first is refused as outside the roots, and the second never shows the outside file
```

</details>

<details>
<summary>Scenario: refuses a path through a link that loops</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link that loops
  Given a root holding loop, a link to itself
  When  it calls ast_grep on loop, and on loop/missing.rs
  Then  each is refused as outside the roots
```

</details>

<details>
<summary>Scenario: searches a folder inside a root whose name starts with `..`, such as `..cache`, and still refuses the root's parent</summary>

```gherkin
@integration @passed
Scenario: searches a folder inside a root whose name starts with `..`, such as `..cache`, and still refuses the root's parent
  Given a root holding the folder ..cache with kept.rs
  When  it calls ast_grep on ..cache, ..cache/kept.rs and its absolute path, then on .. and ../elsewhere/secret.rs
  Then  the first three search kept.rs, and the last two are refused as outside the roots
```

</details>

<details>
<summary>Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later
  Given a root holding dangling-out and dangling-in, links to missing targets outside and inside it
  When  it calls ast_grep on each, and on each with /sub.rs
  Then  each is refused as outside the roots
```

</details>

<details>
<summary>Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses</summary>

```gherkin
@integration @passed
Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses
  Given chains of two links ending inside the root, outside it, and at a missing target
  When  it calls ast_grep on the first link of each
  Then  the chain ending inside is searched, and the others are refused
```

</details>

</details>

<details>
<summary>With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as pdd-kit mcp
    S->>C: roots/list (request 2)
    C-->>S: roots [/work/app]
    C->>S: ast_grep in /work/app/src
    S-->>C: matches from /work/app/src
```

**Caption:** After the client lists /work/app, a call searches /work/app/src with that answer's roots.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

\* With a client that declares roots, a tool call starts a search only with the folders the latest roots/list request's answer lists, and starts none while that answer lists no local folder
SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks SearchStartsOnlyWithLatestAnswer over every behavior of the model</summary>

```gherkin
@test @checked @SearchStartsOnlyWithLatestAnswer
Scenario: TLC checks SearchStartsOnlyWithLatestAnswer over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  SearchStartsOnlyWithLatestAnswer holds in every behavior
```

</details>

<details>
<summary>Scenario: a call into the folder the client listed is searched</summary>

```gherkin
@test @checked @SpotListedFolderSearched
Scenario: a call into the folder the client listed is searched
  Given a client with roots that answered roots/list request 1 with f1
  When  it calls ast_grep on a file in f1
  Then  the call's search runs
```

</details>

<details>
<summary>Scenario: a call outside the listed folder is refused</summary>

```gherkin
@test @checked @SpotOutsidePathRefused
Scenario: a call outside the listed folder is refused
  Given a client with roots that answered request 1 with f1
  When  it calls ast_grep on a file in f2
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: a client that listed no folder may search nothing</summary>

```gherkin
@test @checked @SpotNoFolderRefused
Scenario: a client that listed no folder may search nothing
  Given a client with roots that answered request 1 with no folder
  When  it calls ast_grep on a file in f1
  Then  the call is refused: no folder it may search
```

</details>

<details>
<summary>Scenario: a call waiting for one answer searches with the answer to the request that replaced it</summary>

```gherkin
@test @checked @SpotCallWaitsForReplacingRequest
Scenario: a call waiting for one answer searches with the answer to the request that replaced it
  Given a call on f2 waiting for request 1, and request 2 sent after it
  When  the client answers request 1 with f2 and request 2 with f1
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: two calls waiting for the same answer each get their own decision</summary>

```gherkin
@test @checked @SpotTwoCallsEachAnswered
Scenario: two calls waiting for the same answer each get their own decision
  Given calls on f1 and f2 waiting for request 1
  When  the client answers request 1 with f1
  Then  the f1 call is searched and the f2 call is refused as outside
```

</details>

<details>
<summary>Scenario: a client without roots has no fence</summary>

```gherkin
@test @checked @SpotPlainClientUnfenced
Scenario: a client without roots has no fence
  Given a client that declared no roots
  When  it calls ast_grep on a file in no listed folder
  Then  the search runs, and the call is never refused for roots
```

</details>

<details>
<summary>Scenario: a second initialize keeps the roots the client listed</summary>

```gherkin
@test @checked @SpotReinitializeKeepsRoots
Scenario: a second initialize keeps the roots the client listed
  Given a client with roots that answered request 1 with f1 and got a search on f1
  When  it sends initialize again and calls on f1
  Then  the second call is searched too
```

</details>

<details>
<summary>Scenario: a second initialize without roots keeps the session's roots capability</summary>

```gherkin
@test @checked @SpotReinitializeKeepsCapabilities
Scenario: a second initialize without roots keeps the session's roots capability
  Given a client with roots whose request 1 is pending
  When  it sends initialize without roots, answers request 1 with no folder, and calls on f1
  Then  it still declares roots, and the call is refused: no folder
```

</details>

<details>
<summary>Scenario: a missing path inside the listed folder is searched</summary>

```gherkin
@test @checked @SpotMissingInsideSearched
Scenario: a missing path inside the listed folder is searched
  Given a client with roots that answered request 1 with f1
  When  it calls ast_grep on a path in f1 that doesn't exist, under an existing folder of f1
  Then  the call's search runs
```

</details>

<details>
<summary>Scenario: a path through a link whose target doesn't exist is refused, wherever the link points</summary>

```gherkin
@test @checked @SpotDanglingLinkRefused
Scenario: a path through a link whose target doesn't exist is refused, wherever the link points
  Given a client with roots that answered request 1 with f1 and f2
  When  it calls on a link in f1 to a missing target outside the folders, and on one to a missing target in f1
  Then  both calls are refused as outside its roots
```

</details>

<details>
<summary>Scenario: a path through a link that leaves the folders is refused, also when the rest of it is missing</summary>

```gherkin
@test @checked @SpotLinkOutRefused
Scenario: a path through a link that leaves the folders is refused, also when the rest of it is missing
  Given a client with roots that answered request 1 with f1
  When  it calls on a file through a link in f1 to a folder outside, and on a missing path under that link
  Then  both calls are refused as outside its roots
```

</details>

<details>
<summary>Scenario: a path through a link that loops is refused</summary>

```gherkin
@test @checked @SpotLoopRefused
Scenario: a path through a link that loops is refused
  Given a client with roots that answered request 1 with f1
  When  it calls on a link in f1 that loops
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: refuted: a path through a dangling link is searched</summary>

```gherkin
@test @refuted @RefutedDanglingSearched
Scenario: refuted: a path through a dangling link is searched
  Given a client with roots that answered request 1 with f1 and f2
  When  it calls on a link in f1 to a missing target outside the folders
  Then  TLC finds a behavior where it is never searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a missing path inside the listed folder is refused</summary>

```gherkin
@test @refuted @RefutedMissingInsideRefused
Scenario: refuted: a missing path inside the listed folder is refused
  Given a client with roots that answered request 1 with f1
  When  it calls on a missing path in f1
  Then  TLC finds a behavior where it is searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that falls back to the name of a path whose link points at nothing (the dangling-link bypass)</summary>

```gherkin
@test @refuted @RefutedSpecLexicalFallback
Scenario: refuted: a server that falls back to the name of a path whose link points at nothing (the dangling-link bypass)
  Given the latest answer lists f1, and a call's path in f1 goes through a link to a missing target outside the folders
  When  a broken server admits the call by the path's name in f1, as realpath(path).catch(() => path) did
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches through a link whose missing target would be in the folder</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsDanglingInside
Scenario: refuted: a server that searches through a link whose missing target would be in the folder
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as danglingToInside
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches through a link that loops</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsLoop
Scenario: refuted: a server that searches through a link that loops
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as loop
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches through a link that leaves the folders</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsLinkOut
Scenario: refuted: a server that searches through a link that leaves the folders
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as outside
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches a missing path under a link that leaves the folders</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsMissingUnderLink
Scenario: refuted: a server that searches a missing path under a link that leaves the folders
  Given the latest answer lists f1
  When  a broken server admits a call on f1 whose check read its path as missingUnderOutsideLink
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a client that listed no folder gets a search</summary>

```gherkin
@test @refuted @RefutedNoFolderSearches
Scenario: refuted: a client that listed no folder gets a search
  Given a client with roots that answered request 1 with no folder
  When  it calls ast_grep on a file in f1
  Then  TLC finds a behavior where no search runs (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a second initialize withdraws the listed roots (the old behavior)</summary>

```gherkin
@test @refuted @RefutedReinitializeWithdrawsRoots
Scenario: refuted: a second initialize withdraws the listed roots (the old behavior)
  Given a client with roots that answered request 1 with f1
  When  it sends initialize again with roots and calls on f1
  Then  TLC finds a behavior where the call is never refused (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a second initialize without roots drops the roots capability (the old behavior)</summary>

```gherkin
@test @refuted @RefutedReinitializeDropsRoots
Scenario: refuted: a second initialize without roots drops the roots capability (the old behavior)
  Given a client with roots whose request 1 is pending
  When  it sends initialize without roots
  Then  TLC finds a behavior where it keeps declaring roots (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that starts a search on f2 while the answer lists only f1</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsOutside
Scenario: refuted: a server that starts a search on f2 while the answer lists only f1
  Given the latest answer lists f1
  When  a broken server admits a call on f2 with the fence {f1, f2}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches with the answer to a replaced request</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsReplaced
Scenario: refuted: a server that searches with the answer to a replaced request
  Given request 2 is pending and request 1 was answered with f1
  When  a broken server admits a call on f1 with request 1's folders
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches with the folders of an answer that came after its wait ended</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsLate
Scenario: refuted: a server that searches with the folders of an answer that came after its wait ended
  Given request 1 answered with f1 only after its 5 seconds
  When  a broken server admits a call on f1 with {f1}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that starts a search for a path outside the latest answer, with the right fence</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsOutsideFenced
Scenario: refuted: a server that starts a search for a path outside the latest answer, with the right fence
  Given the latest answer lists f1
  When  a broken server admits a call on f2 with the fence {f1}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that searches with other folders than the latest answer lists</summary>

```gherkin
@test @refuted @RefutedSpecAdmitsNarrower
Scenario: refuted: a server that searches with other folders than the latest answer lists
  Given the latest answer lists f1 and f2
  When  a broken server admits a call on f1 with the fence {f1}
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client whose root is the project
  When  it calls with an absolute, a parent, a linked and a glob path outside it
  Then  each is refused as outside its roots, and a link inside the root is skipped
```

</details>

<details>
<summary>Scenario: searches a missing path inside a root reached through a link the same way as through the root itself</summary>

```gherkin
@integration @passed
Scenario: searches a missing path inside a root reached through a link the same way as through the root itself
  Given a root reached through a link
  When  the client calls on a missing path under it
  Then  it is searched as through the root itself
```

</details>

<details>
<summary>Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`</summary>

```gherkin
@integration @passed
Scenario: refuses a missing path reached through a link that leaves the root, and never reads outside through `..`
  Given a link in the root to a folder outside
  When  the client calls on a missing path under it, or through `..`
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link whose target doesn't exist, outside the root or inside it, since the target could be made outside later
  Given links in the root to a missing target outside it and to one inside it
  When  the client calls on each link and on a path under it
  Then  each call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses</summary>

```gherkin
@integration @passed
Scenario: follows a chain of links to its end: inside the root it searches, outside it or dangling it refuses
  Given chains of two links ending inside the root, outside it, and at a missing target
  When  the client calls on each, with and without a child path
  Then  the one inside is searched, and the others are refused
```

</details>

<details>
<summary>Scenario: refuses a path through a link that loops</summary>

```gherkin
@integration @passed
Scenario: refuses a path through a link that loops
  Given a link in the root that loops
  When  the client calls on it
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: a client with roots that lists no local folder may search nothing, not everything</summary>

```gherkin
@integration @passed
Scenario: a client with roots that lists no local folder may search nothing, not everything
  Given a client with roots that lists nothing, a remote share or an https URL
  When  it calls on a file in the project
  Then  the call is refused: no folder it may search
```

</details>

<details>
<summary>Scenario: leaves out a root whose folder doesn't exist, and grants nothing when that was the only one</summary>

```gherkin
@integration @passed
Scenario: leaves out a root whose folder doesn't exist, and grants nothing when that was the only one
  Given roots naming a missing folder, alone or beside the project
  When  the client calls on lib.rs
  Then  it is searched beside the project, and refused alone
```

</details>

<details>
<summary>Scenario: a call whose paths were checked against roots withdrawn meanwhile waits and checks them again</summary>

```gherkin
@integration @passed
Scenario: a call whose paths were checked against roots withdrawn meanwhile waits and checks them again
  Given a call checked against the project while roots/list_changed arrives
  When  the new answer lists only another folder
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: a call waiting for one roots answer searches with the answer to the request that replaced it</summary>

```gherkin
@integration @passed
Scenario: a call waiting for one roots answer searches with the answer to the request that replaced it
  Given a call waiting for request 1 while request 2 is sent
  When  request 1 lists the project and request 2 lists elsewhere
  Then  the call searches elsewhere
```

</details>

<details>
<summary>Scenario: refuses a second initialize and keeps the session's capabilities and roots</summary>

```gherkin
@integration @passed
Scenario: refuses a second initialize and keeps the session's capabilities and roots
  Given a client with roots, before and after its roots answer
  When  it sends initialize again
  Then  it gets -32600, and the roots it listed still apply
```

</details>

</details>

<details>
<summary>An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as pdd-kit mcp
    S->>C: roots/list (request 1)
    S->>C: roots/list (request 2)
    C-->>S: answer to 1: [/]
    C-->>S: answer to 2: [/work/app]
    Note over S: roots stay [/work/app]
```

**Caption:** A late answer to request 1, naming /, can't widen the roots that request 2 set to /work/app.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

\* An answer to a roots/list request that a newer request replaced, or that came after its 5-second wait ended, changes nothing
StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks StaleAnswerChangesNothing over every behavior of the model</summary>

```gherkin
@test @checked @StaleAnswerChangesNothing
Scenario: TLC checks StaleAnswerChangesNothing over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  StaleAnswerChangesNothing holds in every behavior
```

</details>

<details>
<summary>Scenario: an answer to a replaced request can't bring back its roots</summary>

```gherkin
@test @checked @SpotStaleAnswerIgnored
Scenario: an answer to a replaced request can't bring back its roots
  Given requests 1 and 2 sent, and request 2 answered with f1
  When  request 1's answer, f2, comes after it, and the client calls on f2
  Then  the call is refused as outside its roots
```

</details>

<details>
<summary>Scenario: an answer after the 5-second wait grants nothing</summary>

```gherkin
@test @checked @SpotLateAnswerIgnored
Scenario: an answer after the 5-second wait grants nothing
  Given request 1's 5 seconds have passed with no answer
  When  the client answers it with f1 and calls on f1
  Then  the call is refused: no folder
```

</details>

<details>
<summary>Scenario: an error answer grants nothing</summary>

```gherkin
@test @checked @SpotErrorAnswerGrantsNothing
Scenario: an error answer grants nothing
  Given request 1 answered with a JSON-RPC error
  When  the client calls on f1
  Then  the call is refused: no folder
```

</details>

<details>
<summary>Scenario: a result sent after an error answer is not the latest answer, and grants nothing</summary>

```gherkin
@test @checked @SpotResultAfterErrorIgnored
Scenario: a result sent after an error answer is not the latest answer, and grants nothing
  Given request 1 answered with a JSON-RPC error
  When  the client then answers request 1 with f1 and calls on f1
  Then  the result never counts as the latest answer, and the call is refused: no folder
```

</details>

<details>
<summary>Scenario: refuted: an answer to a replaced request grants its folder</summary>

```gherkin
@test @refuted @RefutedStaleAnswerGrants
Scenario: refuted: an answer to a replaced request grants its folder
  Given requests 1 and 2, request 2 answered with f1, then request 1 with f2
  When  the client calls on f2
  Then  TLC finds a behavior where it is never searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: an answer after the 5-second wait grants its folder</summary>

```gherkin
@test @refuted @RefutedLateAnswerGrants
Scenario: refuted: an answer after the 5-second wait grants its folder
  Given request 1 answered with f1 after its wait ended
  When  the client calls on f1
  Then  TLC finds a behavior where it is never searched (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that sets the fence from a replaced request's answer</summary>

```gherkin
@test @refuted @RefutedSpecStaleSetsFence
Scenario: refuted: a server that sets the fence from a replaced request's answer
  Given request 2 is pending
  When  a broken server sets the fence to request 1's answer, f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that sets the fence from a late answer</summary>

```gherkin
@test @refuted @RefutedSpecLateSetsFence
Scenario: refuted: a server that sets the fence from a late answer
  Given request 1's wait ended before its answer, f1, came
  When  a broken server sets the fence to f1
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that moves the workspace to a replaced request's folder</summary>

```gherkin
@test @refuted @RefutedSpecStaleMovesWorkspace
Scenario: refuted: a server that moves the workspace to a replaced request's folder
  Given request 2 is pending and the workspace is f1
  When  a broken server moves it to request 1's folder, f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that moves the workspace when a replaced request settles after the latest one</summary>

```gherkin
@test @refuted @RefutedSpecStaleMovesSettledWorkspace
Scenario: refuted: a server that moves the workspace when a replaced request settles after the latest one
  Given request 2 settled with f1 and f2, fence {f1, f2}, workspace f1
  When  replaced request 1 settles and a broken server moves the workspace to f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server whose initialize moves the workspace</summary>

```gherkin
@test @refuted @RefutedSpecInitMovesWorkspace
Scenario: refuted: a server whose initialize moves the workspace
  Given a server before initialize, with its start folder as workspace
  When  a broken server handles initialize and moves the workspace to f1
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server whose latest answer sets the fence right but the workspace to a folder it doesn't list</summary>

```gherkin
@test @refuted @RefutedSpecAppliesOtherWorkspace
Scenario: refuted: a server whose latest answer sets the fence right but the workspace to a folder it doesn't list
  Given the latest answer, f1, is being applied
  When  a broken server sets the fence to {f1} and the workspace to f2
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that clears the fence with no new request</summary>

```gherkin
@test @refuted @RefutedSpecStaleClearsFence
Scenario: refuted: a server that clears the fence with no new request
  Given the fence is f1 from the latest answer
  When  a broken server sets it to nothing without asking again
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: a late answer to an earlier roots request can't bring back the roots that replaced it</summary>

```gherkin
@integration @passed
Scenario: a late answer to an earlier roots request can't bring back the roots that replaced it
  Given request 1 answered late with elsewhere after request 2 listed the project
  When  the client calls on elsewhere/secret.rs
  Then  the call is refused
```

</details>

<details>
<summary>Scenario: a client with roots that never answers may search nothing, and a late answer grants nothing</summary>

```gherkin
@integration @passed
Scenario: a client with roots that never answers may search nothing, and a late answer grants nothing
  Given a client that doesn't answer roots/list for 5 seconds
  When  it calls, then answers late and calls again
  Then  both calls are refused: no folder
```

</details>

</details>

<details>
<summary>The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none</summary>

```mermaid
stateDiagram-v2
    state "call 7 pending" as P
    state "answered once" as A
    state "cancelled, no answer" as X
    P --> A: search ends
    P --> X: notifications/cancelled
    A --> A: a second answer refused
```

**Caption:** Call 7 is answered once, or, cancelled before its answer, not at all.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

\* The server writes exactly one response for each tool call, except a call whose cancellation it reads before the call finishes, which gets none
OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks OneResponsePerCall over every behavior of the model</summary>

```gherkin
@test @checked @OneResponsePerCall
Scenario: TLC checks OneResponsePerCall over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  OneResponsePerCall holds in every behavior
```

</details>

<details>
<summary>Scenario: a call cancelled while it waits for the roots gets no response</summary>

```gherkin
@test @checked @SpotCancelledWhileWaitingDropped
Scenario: a call cancelled while it waits for the roots gets no response
  Given a call on f1 waiting for request 1
  When  the client cancels it, then answers request 1 with no folder
  Then  the call finishes with no response
```

</details>

<details>
<summary>Scenario: a call cancelled while it waits gets no refusal for a path outside the roots</summary>

```gherkin
@test @checked @SpotCancelledOutsideDropped
Scenario: a call cancelled while it waits gets no refusal for a path outside the roots
  Given a call on f2 waiting for request 1
  When  the client cancels it, then answers request 1 with f1
  Then  the call finishes with no response
```

</details>

<details>
<summary>Scenario: a call cancelled during its search gets no response</summary>

```gherkin
@test @checked @SpotCancelledWhileSearchingDropped
Scenario: a call cancelled during its search gets no response
  Given a call on f1 whose search is running
  When  the client cancels it
  Then  no response is written for it
```

</details>

<details>
<summary>Scenario: a cancellation after the response changes nothing</summary>

```gherkin
@test @checked @SpotCancelAfterResponseIgnored
Scenario: a cancellation after the response changes nothing
  Given a call on f1 that got its response
  When  the client cancels it
  Then  it has exactly one response
```

</details>

<details>
<summary>Scenario: a cancellation read after the call finished, before its write, changes nothing</summary>

```gherkin
@test @checked @SpotCancelAfterFinishWritten
Scenario: a cancellation read after the call finished, before its write, changes nothing
  Given a call on f1 whose handler has returned its result but not yet written it
  When  the server reads the client's cancellation
  Then  the call's one response is still written
```

</details>

<details>
<summary>Scenario: a call with invalid arguments is answered at once</summary>

```gherkin
@test @checked @SpotInvalidCallAnswered
Scenario: a call with invalid arguments is answered at once
  Given a client with roots
  When  it calls ast_grep with invalid arguments
  Then  the call gets one invalid-arguments response
```

</details>

<details>
<summary>Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the no-folder refusal</summary>

```gherkin
@test @refuted @RefutedCancelledWaitingRefused
Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the no-folder refusal
  Given a call on f1 waiting for request 1, which the client cancels
  When  the client answers request 1 with no folder
  Then  TLC finds a behavior with no refusal (counterexample); on the pre-fix model this claim held
```

</details>

<details>
<summary>Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the outside refusal</summary>

```gherkin
@test @refuted @RefutedCancelledOutsideRefused
Scenario: refuted (the pre-fix behavior): a call cancelled while waiting gets the outside refusal
  Given a call on f2 waiting for request 1, which the client cancels
  When  the client answers request 1 with f1
  Then  TLC finds a behavior with no refusal (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a cancellation read after the call finished drops its response</summary>

```gherkin
@test @refuted @RefutedCancelAfterFinishDropped
Scenario: refuted: a cancellation read after the call finished drops its response
  Given a call on f1 whose handler has returned its result
  When  the server reads the client's cancellation
  Then  TLC finds the behavior where the response is written (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a cancellation never reaches a running search</summary>

```gherkin
@test @refuted @RefutedNoCancelDuringSearch
Scenario: refuted: a cancellation never reaches a running search
  Given a call on f1 whose search is running
  When  the client cancels it
  Then  TLC finds the behavior where it does (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that writes two responses for one call</summary>

```gherkin
@test @refuted @RefutedSpecWritesTwice
Scenario: refuted: a server that writes two responses for one call
  Given a call that finished with a result
  When  a broken server writes it twice
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that answers a call whose cancellation it read</summary>

```gherkin
@test @refuted @RefutedSpecAnswersCancelled
Scenario: refuted: a server that answers a call whose cancellation it read
  Given a waiting call whose cancellation the server read
  When  a broken server writes the no-folder refusal for it
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that never answers a call</summary>

```gherkin
@test @refuted @RefutedSpecNeverAnswers
Scenario: refuted: a server that never answers a call
  Given a call waiting for request 2
  When  a broken server never moves again
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: drops the answer to a call the client cancelled, and keeps serving</summary>

```gherkin
@integration @passed
Scenario: drops the answer to a call the client cancelled, and keeps serving
  Given a call searching a large file
  When  the client cancels it and sends ping
  Then  ping is answered and the call never is
```

</details>

<details>
<summary>Scenario: drops the answer to a call cancelled while it waits for the roots, whether the roots then grant nothing or leave its path outside</summary>

```gherkin
@integration @passed
Scenario: drops the answer to a call cancelled while it waits for the roots, whether the roots then grant nothing or leave its path outside
  Given a call cancelled while it waits for roots/list
  When  the answer lists no folder, or a folder its path is outside
  Then  the call gets no response
```

</details>

<details>
<summary>Scenario: returns bad arguments and refusals as tool errors the model can read</summary>

```gherkin
@integration @passed
Scenario: returns bad arguments and refusals as tool errors the model can read
  Given a client
  When  it calls with bad arguments, a URL, or an unknown tool
  Then  each gets one error response
```

</details>

</details>

<details>
<summary>After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled</summary>

```mermaid
sequenceDiagram
    participant C as Client
    participant S as pdd-kit mcp
    C->>S: ast_grep (call 3)
    C->>S: stdin closes
    S-->>C: answer to call 3
    Note over S: then the server ends
```

**Caption:** Call 3, pending when stdin closed, is answered before the server ends. The model's property covers tool calls only: a roots/list resolution still pending may finish after the server returns.

**Formal models**

[`McpRootsSpec.tla:37-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRootsSpec.tla#L37-L78)

```tla
HasLatestAnswer == asked > 0 /\ heardIn[asked]

StartsSearch(c) == callSt[c] # "searching" /\ callSt'[c] = "searching"

StartsWithLatestAnswer ==
    \A c \in Calls :
        (rootsCap /\ StartsSearch(c)) =>
            /\ HasLatestAnswer
            /\ target[c] \in heard[asked]
            /\ admKind'[c] \in {"inside", "missingInside"}
            /\ admFence'[c] = heard[asked]

LatestWorkspaces == IF heard[asked] = {} THEN {"started"} ELSE heard[asked]

FenceFollowsLatestAnswer ==
    <<fence, workspace>>' # <<fence, workspace>> =>
        \/ ~inited /\ inited' /\ workspace' = workspace
        \/ asked' = asked + 1 /\ fence' = {} /\ workspace' = workspace
        \/ /\ asked' = asked /\ HasLatestAnswer
           /\ req[asked] = "received" /\ req'[asked] = "settled"
           /\ fence' = heard[asked] /\ workspace' \in LatestWorkspaces

SearchStartsOnlyWithLatestAnswer == [][StartsWithLatestAnswer]_vars

StaleAnswerChangesNothing == [][FenceFollowsLatestAnswer]_vars

AtMostOneResponse == [](\A c \in Calls : nresp[c] <= 1 /\ (cancelRead[c] => nresp[c] = 0))

EveryCallAnswered == \A c \in Calls : (callSt[c] # "none") ~> (nresp[c] >= 1 \/ cancelRead[c])

OneResponsePerCall == AtMostOneResponse /\ EveryCallAnswered

\* After stdin closes, the server ends only once it has handled every message it read, writing each tool call's response or dropping it as cancelled
EndsOnlyWhenHandled ==
    [](ended => \A c \in Calls :
                    \/ callSt[c] = "none"
                    \/ callSt[c] = "done" /\ (nresp[c] = 1 \/ cancelRead[c]))

StdinCloseLeadsToEnd == ~stdinOpen ~> ended
```

[`MCMcpRoots.cfg:1-19`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/MCMcpRoots.cfg#L1-L19)

```tla
\* Constants: two calls interleave, two folders let an answer grant one and not the other, and two roots/list requests
\* let a newer request replace an older one, so a stale answer, a replaced wait and a late answer are all reachable.
\* Checked once with three requests, and once with three calls, for the safety properties.
\* Fairness the temporal properties rest on: Spec's Fairness: weak fairness on each roots/list timer (Expire), each realpath of an answer's folders (Apply), each resumed call handler (Wake, Check), each search (SearchEnds: runAstGrep returns or throws), each response write (Write), and the end of runMcpServer (End); none on the client
CONSTANTS
    Calls = {"c1", "c2"}
    Folders = {"f1", "f2"}
    Outside = "out"
    MaxAsks = 2
SPECIFICATION Spec
INVARIANTS
    TypeOK
PROPERTIES
    SearchStartsOnlyWithLatestAnswer
    StaleAnswerChangesNothing
    OneResponsePerCall
    EndsOnlyWhenHandled
    StdinCloseLeadsToEnd
CHECK_DEADLOCK TRUE
```

[`McpRoots.tla:365-373`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRoots.tla#L365-L373)

```tla
Fairness ==   \* synth: the fairness the code gives
    /\ \A r \in Requests : WF_vars(Expire(r)) /\ WF_vars(\E w \in Workspaces : Apply(r, w))   \* synth: a set timer fires, and realpath returns
    /\ \A c \in Calls : /\ WF_vars(Wake(c))   \* synth: a resumed handler runs
                        /\ WF_vars(\E b \in BOOLEAN, k \in PathKinds : Check(c, b, k))   \* synth: path checks end
                        /\ WF_vars(\E b \in BOOLEAN : SearchEnds(c, b))   \* synth: a search ends: runAstGrep returns or throws
                        /\ WF_vars(Write(c))   \* synth: a returned answer is written
    /\ WF_vars(End)   \* synth: the loop over handled messages ends

Spec == Init /\ [][Next]_vars /\ Fairness   \* synth: the behaviors of the server
```

**Tests**

<details>
<summary>Scenario: TLC checks EndsOnlyWhenHandled over every behavior of the model</summary>

```gherkin
@test @checked @EndsOnlyWhenHandled
Scenario: TLC checks EndsOnlyWhenHandled over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  EndsOnlyWhenHandled holds in every behavior
```

</details>

<details>
<summary>Scenario: TLC checks StdinCloseLeadsToEnd over every behavior of the model</summary>

```gherkin
@test @checked @StdinCloseLeadsToEnd
Scenario: TLC checks StdinCloseLeadsToEnd over every behavior of the model
  Given two calls, two folders and up to two roots/list requests, and the fairness the code gives
  When  TLC explores all 1,470,941 reachable states (MCMcpRoots.cfg)
  Then  StdinCloseLeadsToEnd holds in every behavior
```

</details>

<details>
<summary>Scenario: closing stdin answers a call still waiting for the roots before the server ends</summary>

```gherkin
@test @checked @SpotCloseAnswersPendingCall
Scenario: closing stdin answers a call still waiting for the roots before the server ends
  Given a call on f1 waiting for request 1
  When  the client closes stdin
  Then  the call is refused (no folder) and the server ends after that
```

</details>

<details>
<summary>Scenario: refuted: the server ends before a pending call is answered</summary>

```gherkin
@test @refuted @RefutedEndsBeforePendingCall
Scenario: refuted: the server ends before a pending call is answered
  Given a call on f1 waiting for request 1
  When  the client closes stdin
  Then  TLC finds a behavior where the server ends with the call answered (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that ends while a call still waits</summary>

```gherkin
@test @refuted @RefutedSpecEndsWhileWaiting
Scenario: refuted: a server that ends while a call still waits
  Given stdin closed and a call waiting
  When  a broken server ends
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that ends before writing a finished call's response</summary>

```gherkin
@test @refuted @RefutedSpecEndsBeforeWrite
Scenario: refuted: a server that ends before writing a finished call's response
  Given stdin closed and a call finished with a result not yet written
  When  a broken server ends
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that finishes a call without writing its response, then ends</summary>

```gherkin
@test @refuted @RefutedSpecEndsAfterDroppingResponse
Scenario: refuted: a server that finishes a call without writing its response, then ends
  Given stdin closed and a call done with a result but no response written, and no cancellation read
  When  a broken server ends
  Then  the spec rejects it (counterexample)
```

</details>

<details>
<summary>Scenario: refuted: a server that never ends after stdin closes</summary>

```gherkin
@test @refuted @RefutedSpecNeverEnds
Scenario: refuted: a server that never ends after stdin closes
  Given stdin closed and no call pending
  When  a broken server never ends
  Then  the spec rejects StdinCloseLeadsToEnd (counterexample)
```

</details>

<details>
<summary>Scenario: the message traces of recorded runs of the real server are traces of the model</summary>

```gherkin
@test @checked @TraceUnfinished
Scenario: the message traces of recorded runs of the real server are traces of the model
  Given 100 seeded client scripts (seed u8-2026-12-09) and 27 edge cases, each run against the real pdd-kit mcp until it exits 0, with calls on paths through real links (to the out folder, dangling outside and inside, looping) and missing paths
  When  each run's messages in and out are replayed into McpRoots with TLC (crosscheck/replay.mjs), each path check reading the way the run made the call's path resolve, and TLC checks TraceUnfinished (crosscheck/TraceMcpRoots.tla), which a behavior that reads and writes the whole log violates
  Then  TLC violates TraceUnfinished for each of the 127 traces, so the model takes every one: 0 disagreements, and the runs executed 86.9% of runMcpServer's lines
```

</details>

<details>
<summary>Scenario: finishes the calls already made when the client closes stdin</summary>

```gherkin
@integration @passed
Scenario: finishes the calls already made when the client closes stdin
  Given a call sent just before stdin closes
  When  the server exits
  Then  the call's answer was written first
```

</details>

</details>

<details>
<summary>With a client that declares roots, pdd-kit mcp refuses or skips every path outside them, including through a link, while the folders don't change during the call</summary>

```mermaid
flowchart LR
    call["ast_grep paths: /etc, ../x, link-to-/etc"] --> fence["roots fence: /work/app"] --> out["each refused or skipped"]
```

**Caption:** Absolute, parent and linked paths outside /work/app are refused or skipped.

**Tests**

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client with the root /work/app
  When  it calls ast_grep on /etc, ../x and a link to /etc
  Then  each is refused or skipped
```

</details>

</details>

<details>
<summary>pdd-kit mcp writes nothing but JSON-RPC to stdout</summary>

```mermaid
flowchart LR
    s["pdd-kit mcp"] -- "JSON-RPC only" --> out["stdout"]
    s -- "diagnostics" --> err["stderr"]
```

**Caption:** Diagnostics go to stderr, so the client never reads a stray line.

**Tests**

<details>
<summary>Scenario: writes nothing but JSON-RPC to stdout, negotiates the version, and answers ping</summary>

```gherkin
@integration @passed
Scenario: writes nothing but JSON-RPC to stdout, negotiates the version, and answers ping
  Given a client connected over stdio
  When  it asks for 2025-06-18, then 1999-01-01
  Then  the answers name 2025-06-18, then 2025-11-25, and every stdout line is JSON-RPC
```

</details>

</details>

## 10. `ast_grep` → [`runAstGrep`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep.ts#L244-L263), [`validSkip`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L4-L10), [`nextPageSkip`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L12-L16), [`limitLine`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L23-L28)

- **Description:** Searches code by its syntax tree, in 62 grammars, for agents with a PDD Kit extension and through pdd-kit mcp.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`ast-grep-paging.ts:12-14`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L12-L14)

```typescript
export function nextPageSkip(skip: number, shown: number, total: number): number {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === skip + shown
```

[`ast-grep-paging.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L23-L25)

```typescript
export function limitLine(skip: number, shown: number, total: number): string {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === "Result limit reached: matches " + decimal(skip + 1) + "-" + decimal(skip + shown) + " of " + decimal(total) + " shown. Page with skip: " + decimal(skip + shown) + ", or narrow paths."
```

[`ast-grep-paging.ts:4-8`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L4-L8)

```typescript
export function validSkip(value: number): boolean {
  // The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page
  //@ ensures value > 4294967295 ==> !\result
  //@ ensures value < 0 ==> !\result
  //@ ensures value >= 0 && value <= 4294967295 ==> \result
```

</details>

### Invariants

<details>
<summary>When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown</summary>

```mermaid
flowchart LR
    page["skip 50, 50 shown of 130"] --> line["matches 51-100 of 130 shown. Page with skip: 100"]
```

**Caption:** With skip 50 and 50 matches shown of 130, the line names skip 100, the first match not yet shown.

**Formal specs**

[`ast-grep-paging.ts:12-14`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L12-L14)

```typescript
export function nextPageSkip(skip: number, shown: number, total: number): number {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === skip + shown
```

[`ast-grep-paging.ts:23-25`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L23-L25)

```typescript
export function limitLine(skip: number, shown: number, total: number): string {
  // When more matches remain, the limit line names the skip that starts the next page: the skip used plus the matches shown
  //@ ensures \result === "Result limit reached: matches " + decimal(skip + 1) + "-" + decimal(skip + shown) + " of " + decimal(total) + " shown. Page with skip: " + decimal(skip + shown) + ", or narrow paths."
```

[`ast-grep-paging.ts:18-21`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L18-L21)

```typescript
//@ pure
function decimal(value: number): string {
  return `${value}`;
}
```

[`ast-grep-paging.proof.lean:11-16`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.proof.lean#L11-L16)

```lean
/-- While the native page lies inside a total that fits a u32, the next page's skip is one the skip rule takes. -/
theorem nextPageSkip_taken_by_skip_rule (skip shown total : Int) (h_skip : skip ≥ 0) (h_shown : shown ≥ 0)
    (h_inside : skip + shown < total) (h_total : total ≤ 4294967295) :
    Pure.validSkip (Pure.nextPageSkip skip shown total) = true := by
  simp [Pure.validSkip, Pure.nextPageSkip]
  omega
```

**Tests**

<details>
<summary>Scenario: the first page of 50 matches names skip 50 for the second</summary>

```gherkin
@test @proved @spotFirstPageNamesSecond
Scenario: the first page of 50 matches names skip 50 for the second
  Given skip 0, 50 matches shown, 155 in all
  When  the next page's skip is computed
  Then  it is 50
```

</details>

<details>
<summary>Scenario: the second page of 50 matches names skip 100 for the third</summary>

```gherkin
@test @proved @spotSecondPageNamesThird
Scenario: the second page of 50 matches names skip 100 for the third
  Given skip 50, 50 matches shown, 155 in all
  When  the next page's skip is computed
  Then  it is 100
```

</details>

<details>
<summary>Scenario: the next skip can't be the matches shown alone</summary>

```gherkin
@test @refuted @refuteNextSkipIsTheMatchesShownAlone
Scenario: the next skip can't be the matches shown alone
  Given skip 50, 50 matches shown, 155 in all
  When  a proof claims the next skip is 50
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the next skip can't pass over a match</summary>

```gherkin
@test @refuted @refuteNextSkipPassesOneMatch
Scenario: the next skip can't pass over a match
  Given skip 50, 50 matches shown, 155 in all
  When  a proof claims the next skip is 101
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the next skip can't show the last match again</summary>

```gherkin
@test @refuted @refuteNextSkipRepeatsTheLastMatch
Scenario: the next skip can't show the last match again
  Given skip 50, 50 matches shown, 155 in all
  When  a proof claims the next skip is 99
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page</summary>

```mermaid
flowchart LR
    s["skip 4294967296"] --> r{"at most 4294967295?"}
    r -- no --> err["refused: skip must be 0 to 4294967295"]
    r -- yes --> ok["used"]
```

**Caption:** A skip one past the native search's u32 offset is refused rather than read as 0.

**Formal spec**

[`ast-grep-paging.ts:4-8`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L4-L8)

```typescript
export function validSkip(value: number): boolean {
  // The skip rule refuses a skip above 4294967295 instead of wrapping it round to the first page
  //@ ensures value > 4294967295 ==> !\result
  //@ ensures value < 0 ==> !\result
  //@ ensures value >= 0 && value <= 4294967295 ==> \result
```

**Tests**

<details>
<summary>Scenario: zero, the first page, is a skip the rule takes</summary>

```gherkin
@test @proved @spotTakesZeroSkip
Scenario: zero, the first page, is a skip the rule takes
  Given the skip 0
  When  the skip rule checks it
  Then  it takes it
```

</details>

<details>
<summary>Scenario: the largest u32 is a skip the rule takes</summary>

```gherkin
@test @proved @spotTakesLargestSkip
Scenario: the largest u32 is a skip the rule takes
  Given the skip 4294967295
  When  the skip rule checks it
  Then  it takes it
```

</details>

<details>
<summary>Scenario: one past the largest u32, which the native offset would wrap to 0, is refused</summary>

```gherkin
@test @proved @spotRefusesWrappingSkip
Scenario: one past the largest u32, which the native offset would wrap to 0, is refused
  Given the skip 4294967296
  When  the skip rule checks it
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: a negative skip is refused</summary>

```gherkin
@test @proved @spotRefusesNegativeSkip
Scenario: a negative skip is refused
  Given the skip -1
  When  the skip rule checks it
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: the rule can't take 4294967296</summary>

```gherkin
@test @refuted @refuteWrappingSkipIsTaken
Scenario: the rule can't take 4294967296
  Given the skip 4294967296
  When  a proof claims the rule takes it
  Then  LemmaScript refuses the claim
```

</details>

<details>
<summary>Scenario: the rule can't refuse 0</summary>

```gherkin
@test @refuted @refuteZeroSkipIsRefused
Scenario: the rule can't refuse 0
  Given the skip 0
  When  a proof claims the rule refuses it
  Then  LemmaScript refuses the claim
```

</details>

</details>

<details>
<summary>ast_grep refuses every skip the skip rule refuses, and every skip that isn't a finite number, and floors a fractional skip it takes</summary>

```mermaid
flowchart LR
    s["skip 2.7, NaN, -1, 4294967296"] --> r{"finite and the skip rule takes it?"}
    r -- "2.7: yes" --> fl["searched from skip 2"]
    r -- "NaN, -1, 4294967296: no" --> err["refused"]
```

**Caption:** A fractional skip is floored after the rule takes it; NaN, a negative and a wrapping skip are refused.

**Tests**

<details>
<summary>Scenario: validates pattern, skip, path entries, invalid globs, and external URLs</summary>

```gherkin
@integration @passed
Scenario: validates pattern, skip, path entries, invalid globs, and external URLs
  Given lib.rs with 2 matching functions
  When  ast_grep runs with skip -1, Infinity, 4294967296, 4294967295.5 and NaN
  Then  each is refused: skip must be a number from 0 to 4294967295
  And   skip 4294967295 gives "2 matches in 1 file; nothing at skip 4294967295"
  And   skip 0.9 shows the 2 matches
```

</details>

</details>

<details>
<summary>ast_grep shows the limit line exactly when the native search reports more matches</summary>

```mermaid
flowchart LR
    native["native search: limitReached true"] --> text["result text ends with the limit line"]
```

**Caption:** The limit line follows the native search's own flag.

**Tests**

<details>
<summary>Scenario: uses exact no-match and result-limit messages</summary>

```gherkin
@integration @passed
Scenario: uses exact no-match and result-limit messages
  Given 55 matches of "1" in one file
  When  ast_grep runs with no skip, with skip 3 and with skip 50
  Then  the text ends with "matches 1-50 of 55 shown. Page with skip: 50, or narrow paths."
  And   at skip 3 it ends with "matches 4-53 of 55 shown. Page with skip: 53, or narrow paths."
  And   at skip 50 it has no limit line
```

</details>

</details>

<details>
<summary>Every agent gets ast_grep with the same name, description and parameters, natively or through pdd-kit mcp</summary>

```mermaid
flowchart LR
    core["astGrepTool"] --> native["Atomic, Pi, OpenCode, Amp"]
    core --> mcp["pdd-kit mcp: Claude Code, Copilot CLI, ..."]
```

**Caption:** One tool definition reaches every agent unchanged.

**Tests**

<details>
<summary>Scenario: offers ast_grep with the native tool's name, description and parameters, and its guidance as instructions</summary>

```gherkin
@integration @passed
Scenario: offers ast_grep with the native tool's name, description and parameters, and its guidance as instructions
  Given a client of pdd-kit mcp
  When  it lists tools
  Then  ast_grep has the native tool's name, description and parameters
```

</details>

<details>
<summary>Scenario: the plugin registers ast_grep with the core's text and parameters</summary>

```gherkin
@integration @passed
Scenario: the plugin registers ast_grep with the core's text and parameters
  Given the Amp plugin
  When  it loads
  Then  ast_grep has the core's name, description and parameters
```

</details>

<details>
<summary>Scenario: OpenCode 1: ast_grep has the core's description and parameters</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1: ast_grep has the core's description and parameters
  Given the OpenCode plugin
  When  it loads
  Then  ast_grep has the core's description and parameters
```

</details>

</details>

## 11. native `astGrep` → [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L101-L122), [`page_size`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L21-L29), [`page`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L33-L53), [`translate`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L105-L143)

- **Description:** The Rust search behind ast_grep: it walks the paths, parses each file and returns one ordered page of matches.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`paging.rs:21-26`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L21-L26)

```rust
pub fn page_size(limit: Option<u32>) -> (r: usize)
    ensures
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r >= 1,
        limit is None ==> r == 50,
        limit matches Some(n) ==> r == (if n == 0 { 1 } else { n as int }),
```

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L33-L45)

```rust
pub fn page<T>(all: Vec<T>, offset: usize, limit: usize) -> (r: (Vec<T>, bool, usize))
    ensures
        // A page is the slice of the ordered matches that starts at offset, clamped to the total
        r.0@ == all@.subrange(
            page_start(all@.len(), offset as nat) as int,
            page_end(all@.len(), offset as nat, limit as nat) as int,
        ),
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r.0@.len() <= limit,
        // limitReached is true exactly when matches remain after the page
        r.1 == (page_end(all@.len(), offset as nat, limit as nat) < all@.len()),
        // totalMatches counts the matches on every page
        r.2 == all@.len(),
```

[`sigils.rs:105-109`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L105-L109)

```rust
pub fn translate(expando: char, query: &str) -> (r: Vec<char>)
    ensures
        // A pattern keeps every character except $ sigils, which become the language's expando exactly when their run of $ comes before an ASCII letter A to Z or _, or is three long
        r@.len() == query@.len(),
        forall|i: int| 0 <= i < query@.len() ==> #[trigger] r@[i] == translated(query@, expando, i),
```

</details>

### Invariants

<details>
<summary>A page holds at most limit matches; limit is at least 1, and 50 when unset</summary>

```mermaid
flowchart LR
    all["130 matches, limit unset"] --> page["page of 50"]
    z["limit 0"] --> one["page of 1"]
```

**Caption:** With no limit set, a page holds 50 of the 130 matches; a limit of 0 still gives pages of 1.

**Formal specs**

[`paging.rs:21-26`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L21-L26)

```rust
pub fn page_size(limit: Option<u32>) -> (r: usize)
    ensures
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r >= 1,
        limit is None ==> r == 50,
        limit matches Some(n) ==> r == (if n == 0 { 1 } else { n as int }),
```

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L33-L45)

```rust
pub fn page<T>(all: Vec<T>, offset: usize, limit: usize) -> (r: (Vec<T>, bool, usize))
    ensures
        r.0@ == all@.subrange(
            page_start(all@.len(), offset as nat) as int,
            page_end(all@.len(), offset as nat, limit as nat) as int,
        ),
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r.0@.len() <= limit,
        r.1 == (page_end(all@.len(), offset as nat, limit as nat) < all@.len()),
        r.2 == all@.len(),
```

**Tests**

<details>
<summary>Scenario: no limit set gives a page a capacity of 50</summary>

```gherkin
@test @proved @spot_page_size_defaults_to_fifty
Scenario: no limit set gives a page a capacity of 50
  Given no limit
  When  the page size is chosen
  Then  it is 50
```

</details>

<details>
<summary>Scenario: a limit of 0 still gives a page a capacity of 1</summary>

```gherkin
@test @proved @spot_page_size_zero_is_one
Scenario: a limit of 0 still gives a page a capacity of 1
  Given the limit 0
  When  the page size is chosen
  Then  it is 1
```

</details>

<details>
<summary>Scenario: a limit of 7 gives a page a capacity of 7</summary>

```gherkin
@test @proved @spot_page_size_seven
Scenario: a limit of 7 gives a page a capacity of 7
  Given the limit 7
  When  the page size is chosen
  Then  it is 7
```

</details>

<details>
<summary>Scenario: a limit of 0 never gives a page a capacity of 0</summary>

```gherkin
@test @refuted @refute_page_size_zero_is_zero
Scenario: a limit of 0 never gives a page a capacity of 0
  Given the limit 0
  When  a proof claims the page size is 0
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a page never holds more matches than its limit</summary>

```gherkin
@test @refuted @refute_page_longer_than_limit
Scenario: a page never holds more matches than its limit
  Given the matches 10, 20, 30, 40, 50, offset 0 and limit 2
  When  a proof claims the page holds 3 matches
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A page is the slice of the ordered matches that starts at offset, clamped to the total</summary>

```mermaid
flowchart LR
    m["matches 10, 20, 30, 40, 50"] --> p["offset 1, limit 2"] --> s["page: 20, 30"]
    m --> q["offset 7"] --> e["page: empty"]
```

**Caption:** Offset 1 with limit 2 gives 20 and 30; an offset past the end gives an empty page, never a wrapped one.

**Formal spec**

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L33-L45)

```rust
pub fn page<T>(all: Vec<T>, offset: usize, limit: usize) -> (r: (Vec<T>, bool, usize))
    ensures
        // A page is the slice of the ordered matches that starts at offset, clamped to the total
        r.0@ == all@.subrange(
            page_start(all@.len(), offset as nat) as int,
            page_end(all@.len(), offset as nat, limit as nat) as int,
        ),
        r.0@.len() <= limit,
        r.1 == (page_end(all@.len(), offset as nat, limit as nat) < all@.len()),
        r.2 == all@.len(),
```

[`paging.rs:9-12`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L9-L12)

```rust
/// Where a page of `total` matches starts: at `offset`, or at the end when `offset` is past it.
pub open spec fn page_start(total: nat, offset: nat) -> nat {
    if offset <= total { offset } else { total }
}
```

[`paging.rs:14-18`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L14-L18)

```rust
/// Where a page of `limit` matches out of `total` that starts at `page_start` ends: `limit` past its start, or at the
/// end when fewer matches remain.
pub open spec fn page_end(total: nat, offset: nat, limit: nat) -> nat {
    if page_start(total, offset) + limit <= total { page_start(total, offset) + limit } else { total }
}
```

**Tests**

<details>
<summary>Scenario: a middle page</summary>

```gherkin
@test @proved @spot_page_middle
Scenario: a middle page
  Given the matches 10, 20, 30, 40, 50, offset 1 and limit 2
  When  the page is taken
  Then  it holds 20 and 30
  And   limitReached is true
  And   the total is 5
```

</details>

<details>
<summary>Scenario: the last page holds what remains</summary>

```gherkin
@test @proved @spot_page_last
Scenario: the last page holds what remains
  Given the matches 10, 20, 30, 40, 50, offset 3 and limit 4
  When  the page is taken
  Then  it holds 40 and 50
  And   limitReached is false
  And   the total is 5
```

</details>

<details>
<summary>Scenario: an offset at the end gives an empty page</summary>

```gherkin
@test @proved @spot_page_offset_at_end
Scenario: an offset at the end gives an empty page
  Given the matches 10, 20, 30, offset 3 and limit 2
  When  the page is taken
  Then  it is empty
  And   limitReached is false
  And   the total is 3
```

</details>

<details>
<summary>Scenario: an offset past the end gives an empty page</summary>

```gherkin
@test @proved @spot_page_offset_past_end
Scenario: an offset past the end gives an empty page
  Given the matches 10, 20, 30, offset 7 and limit 2
  When  the page is taken
  Then  it is empty
  And   limitReached is false
  And   the total is 3
```

</details>

<details>
<summary>Scenario: the largest limit doesn't overflow</summary>

```gherkin
@test @proved @spot_page_limit_does_not_overflow
Scenario: the largest limit doesn't overflow
  Given the matches 10, 20, 30, offset 1 and limit 18446744073709551615
  When  the page is taken
  Then  it holds 20 and 30
  And   limitReached is false
  And   the total is 3
```

</details>

<details>
<summary>Scenario: no matches give an empty page</summary>

```gherkin
@test @proved @spot_page_of_nothing
Scenario: no matches give an empty page
  Given no matches, offset 0 and limit 50
  When  the page is taken
  Then  it is empty
  And   limitReached is false
  And   the total is 0
```

</details>

<details>
<summary>Scenario: the page starts at the offset</summary>

```gherkin
@test @refuted @refute_page_ignores_offset
Scenario: the page starts at the offset
  Given the matches 10, 20, 30, 40, 50, offset 1 and limit 2
  When  a proof claims the page's first match is 10
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: an offset past the end doesn't wrap to the first page</summary>

```gherkin
@test @refuted @refute_offset_past_end_wraps
Scenario: an offset past the end doesn't wrap to the first page
  Given the matches 10, 20, 30, offset 7 and limit 2
  When  a proof claims the page holds 2 matches
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: an offset plus a limit past the largest number doesn't wrap</summary>

```gherkin
@test @refuted @refute_limit_overflow_wraps
Scenario: an offset plus a limit past the largest number doesn't wrap
  Given the matches 10, 20, 30, offset 1 and limit 18446744073709551615
  When  a proof claims the page is empty
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: ordering_paging_and_limit_reached_are_global</summary>

```gherkin
@integration @passed
Scenario: ordering_paging_and_limit_reached_are_global
  Given matches in two files
  When  astGrep runs with offsets and limits across them
  Then  each page is the next run of the ordered matches
  And   limitReached says whether more remain
```

</details>

</details>

<details>
<summary>limitReached is true exactly when matches remain after the page</summary>

```mermaid
flowchart LR
    p["page ends at 3 of 5"] --> r{"matches after it?"}
    r -- yes --> t["limitReached true"]
    r -- "page ends at 5 of 5" --> f["limitReached false"]
```

**Caption:** A page that ends before the fifth match sets limitReached; the last page doesn't.

**Formal spec**

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L33-L45)

```rust
pub fn page<T>(all: Vec<T>, offset: usize, limit: usize) -> (r: (Vec<T>, bool, usize))
    ensures
        r.0@ == all@.subrange(
            page_start(all@.len(), offset as nat) as int,
            page_end(all@.len(), offset as nat, limit as nat) as int,
        ),
        r.0@.len() <= limit,
        // limitReached is true exactly when matches remain after the page
        r.1 == (page_end(all@.len(), offset as nat, limit as nat) < all@.len()),
        r.2 == all@.len(),
```

[`paging.rs:9-12`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L9-L12)

```rust
/// Where a page of `total` matches starts: at `offset`, or at the end when `offset` is past it.
pub open spec fn page_start(total: nat, offset: nat) -> nat {
    if offset <= total { offset } else { total }
}
```

[`paging.rs:14-18`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L14-L18)

```rust
/// Where a page of `limit` matches out of `total` that starts at `page_start` ends: `limit` past its start, or at the
/// end when fewer matches remain.
pub open spec fn page_end(total: nat, offset: nat, limit: nat) -> nat {
    if page_start(total, offset) + limit <= total { page_start(total, offset) + limit } else { total }
}
```

**Tests**

<details>
<summary>Scenario: limitReached is true while matches remain</summary>

```gherkin
@test @refuted @refute_limit_reached_false_with_more_left
Scenario: limitReached is true while matches remain
  Given the matches 10, 20, 30, 40, 50, offset 1 and limit 2
  When  a proof claims limitReached is false
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>totalMatches counts the matches on every page</summary>

```mermaid
flowchart LR
    p1["page 1"] --> t["totalMatches 130"]
    p2["page 2"] --> t
    p3["page 3"] --> t
```

**Caption:** Every page reports the same total, 130, the count of all matches.

**Formal spec**

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/paging.rs#L33-L45)

```rust
pub fn page<T>(all: Vec<T>, offset: usize, limit: usize) -> (r: (Vec<T>, bool, usize))
    ensures
        r.0@ == all@.subrange(
            page_start(all@.len(), offset as nat) as int,
            page_end(all@.len(), offset as nat, limit as nat) as int,
        ),
        r.0@.len() <= limit,
        r.1 == (page_end(all@.len(), offset as nat, limit as nat) < all@.len()),
        // totalMatches counts the matches on every page
        r.2 == all@.len(),
```

**Tests**

<details>
<summary>Scenario: a middle page</summary>

```gherkin
@test @proved @spot_page_middle
Scenario: a middle page
  Given the matches 10, 20, 30, 40, 50, offset 1 and limit 2
  When  the page is taken
  Then  it holds 20 and 30
  And   limitReached is true
  And   the total is 5
```

</details>

<details>
<summary>Scenario: the last page holds what remains</summary>

```gherkin
@test @proved @spot_page_last
Scenario: the last page holds what remains
  Given the matches 10, 20, 30, 40, 50, offset 3 and limit 4
  When  the page is taken
  Then  it holds 40 and 50
  And   limitReached is false
  And   the total is 5
```

</details>

<details>
<summary>Scenario: an offset at the end gives an empty page</summary>

```gherkin
@test @proved @spot_page_offset_at_end
Scenario: an offset at the end gives an empty page
  Given the matches 10, 20, 30, offset 3 and limit 2
  When  the page is taken
  Then  it is empty
  And   limitReached is false
  And   the total is 3
```

</details>

<details>
<summary>Scenario: an offset past the end gives an empty page</summary>

```gherkin
@test @proved @spot_page_offset_past_end
Scenario: an offset past the end gives an empty page
  Given the matches 10, 20, 30, offset 7 and limit 2
  When  the page is taken
  Then  it is empty
  And   limitReached is false
  And   the total is 3
```

</details>

<details>
<summary>Scenario: the largest limit doesn't overflow</summary>

```gherkin
@test @proved @spot_page_limit_does_not_overflow
Scenario: the largest limit doesn't overflow
  Given the matches 10, 20, 30, offset 1 and limit 18446744073709551615
  When  the page is taken
  Then  it holds 20 and 30
  And   limitReached is false
  And   the total is 3
```

</details>

<details>
<summary>Scenario: no matches give an empty page</summary>

```gherkin
@test @proved @spot_page_of_nothing
Scenario: no matches give an empty page
  Given no matches, offset 0 and limit 50
  When  the page is taken
  Then  it is empty
  And   limitReached is false
  And   the total is 0
```

</details>

Still open: search reports totalMatches with Rust's `as u32` cast before napi, so a search of more than 4294967295 matches would wrap. Until someone answers, the plan assumes no search reaches that.

</details>

<details>
<summary>Matches are ordered by path, then byteStart, then byteEnd, across all files</summary>

```mermaid
flowchart LR
    a["a.rs @10"] --> b["a.rs @40"] --> c["b.rs @5"]
```

**Caption:** Matches come in path order, then by where they start and end in the file.

**Tests**

<details>
<summary>Scenario: ordering_paging_and_limit_reached_are_global</summary>

```gherkin
@integration @passed
Scenario: ordering_paging_and_limit_reached_are_global
  Given matches in two files
  When  astGrep pages them
  Then  they come ordered by path, then byte offsets, across both files
```

</details>

<details>
<summary>Scenario: finds Rust entrypoints, captures metavariables, groups line-number output, and reports parse errors non-fatally</summary>

```gherkin
@integration @passed
Scenario: finds Rust entrypoints, captures metavariables, groups line-number output, and reports parse errors non-fatally
  Given a project with matches in several files
  When  the native search runs
  Then  the matches come ordered by path, then offset
```

</details>

</details>

<details>
<summary>With roots, a file is searched only when its real path, resolved as the search finds it, is inside one root; any other candidate is skipped and reported in parseErrors</summary>

```mermaid
flowchart LR
    f["src/link -> /etc/passwd"] --> real{"real path inside /work/app?"}
    real -- no --> skip["skipped, reported"]
    real -- yes --> search["searched"]
```

**Caption:** A link inside the project to /etc/passwd is skipped and reported, never searched.

**Tests**

<details>
<summary>Scenario: roots_keep_the_search_inside_them_even_through_a_symbolic_link</summary>

```gherkin
@integration @passed
Scenario: roots_keep_the_search_inside_them_even_through_a_symbolic_link
  Given a root folder holding a link to a file outside it
  When  astGrep searches the root with roots set to it
  Then  the file behind the link is skipped and reported in parseErrors
```

</details>

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client with the root /work/app
  When  it calls ast_grep through a link to /etc
  Then  the linked file is skipped
```

</details>

Still open: push_file checks a candidate's real path when the search finds it, and search reads the file later by that path. A folder swapped for a link in between isn't covered. Until someone answers, the plan assumes the searched tree doesn't change during a search.

</details>

<details>
<summary>A pattern keeps every character except $ sigils, which become the language's expando exactly when their run of $ comes before an ASCII letter A to Z or _, or is three long</summary>

```mermaid
flowchart LR
    p["fn $NAME($$$ARGS) costs $5"] --> t["translate for Rust, expando µ"] --> r["fn µNAME(µµµARGS) costs $5"]
```

**Caption:** $NAME and $$$ARGS become metavariables; the $ before 5 stays a dollar sign.

**Formal spec**

[`sigils.rs:105-109`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L105-L109)

```rust
pub fn translate(expando: char, query: &str) -> (r: Vec<char>)
    ensures
        // A pattern keeps every character except $ sigils, which become the language's expando exactly when their run of $ comes before an ASCII letter A to Z or _, or is three long
        r@.len() == query@.len(),
        forall|i: int| 0 <= i < query@.len() ==> #[trigger] r@[i] == translated(query@, expando, i),
```

[`sigils.rs:8-14`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L8-L14)

```rust
/// Where the run of `$` that holds position `i` of `q` ends: the first position at or after `i` that isn't a `$`,
/// or the end of `q`.
pub open spec fn run_end(q: Seq<char>, i: int) -> int
    decreases q.len() - i,
{
    if 0 <= i < q.len() && q[i] == '$' { run_end(q, i + 1) } else { i }
}
```

[`sigils.rs:16-21`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L16-L21)

```rust
/// Where the run of `$` that holds position `i` of `q` starts.
pub open spec fn run_start(q: Seq<char>, i: int) -> int
    decreases i,
{
    if 0 < i <= q.len() && q[i - 1] == '$' { run_start(q, i - 1) } else { i }
}
```

[`sigils.rs:23-26`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L23-L26)

```rust
/// A character that, right after a run of `$`, makes the run a metavariable's sigil: an ASCII letter `A` to `Z`, or `_`.
pub open spec fn names_metavariable(c: char) -> bool {
    ('A' <= c && c <= 'Z') || c == '_'
}
```

[`sigils.rs:28-32`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L28-L32)

```rust
/// Whether the `$` at position `i` of `q` is a metavariable's sigil: its run comes before an ASCII letter `A` to `Z`
/// or `_`, or the run is three `$` long, as `$$$` is.
pub open spec fn is_sigil(q: Seq<char>, i: int) -> bool {
    (run_end(q, i) < q.len() && names_metavariable(q[run_end(q, i)])) || run_end(q, i) - run_start(q, i) == 3
}
```

[`sigils.rs:34-37`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/sigils.rs#L34-L37)

```rust
/// What position `i` of `q` becomes: a sigil becomes `expando`, and every other character stays.
pub open spec fn translated(q: Seq<char>, expando: char, i: int) -> char {
    if q[i] == '$' && is_sigil(q, i) { expando } else { q[i] }
}
```

**Tests**

<details>
<summary>Scenario: a $ before an uppercase letter</summary>

```gherkin
@test @proved @spot_sigil_before_uppercase
Scenario: a $ before an uppercase letter
  Given the pattern "$A" and the expando µ
  When  the pattern is translated
  Then  it is µA
```

</details>

<details>
<summary>Scenario: a $ before an uppercase letter doesn't stay</summary>

```gherkin
@test @refuted @refute_sigil_before_uppercase_stays
Scenario: a $ before an uppercase letter doesn't stay
  Given the pattern "$A" and the expando µ
  When  a proof claims its first character is $
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a $ before a lowercase letter</summary>

```gherkin
@test @proved @spot_dollar_before_lowercase_stays
Scenario: a $ before a lowercase letter
  Given the pattern "$a" and the expando µ
  When  the pattern is translated
  Then  it is $a
```

</details>

<details>
<summary>Scenario: a $ before a lowercase letter doesn't become the expando</summary>

```gherkin
@test @refuted @refute_dollar_before_lowercase_becomes_expando
Scenario: a $ before a lowercase letter doesn't become the expando
  Given the pattern "$a" and the expando µ
  When  a proof claims its first character is µ
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: three $ at the end</summary>

```gherkin
@test @proved @spot_three_trailing_dollars
Scenario: three $ at the end
  Given the pattern "$$$" and the expando µ
  When  the pattern is translated
  Then  it is µµµ
```

</details>

<details>
<summary>Scenario: the last of three trailing $ doesn't stay</summary>

```gherkin
@test @refuted @refute_three_trailing_dollars_stay
Scenario: the last of three trailing $ doesn't stay
  Given the pattern "$$$" and the expando µ
  When  a proof claims its third character is $
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: two $ at the end</summary>

```gherkin
@test @proved @spot_two_trailing_dollars_stay
Scenario: two $ at the end
  Given the pattern "$$" and the expando µ
  When  the pattern is translated
  Then  it is $$
```

</details>

<details>
<summary>Scenario: four $ before a lowercase letter</summary>

```gherkin
@test @proved @spot_four_dollars_before_lowercase_stay
Scenario: four $ before a lowercase letter
  Given the pattern "$$$$x" and the expando µ
  When  the pattern is translated
  Then  it is 5 characters long
  And   its first and fourth characters are $
  And   its fifth character is x
```

</details>

<details>
<summary>Scenario: four $ aren't read as a three-$ sigil</summary>

```gherkin
@test @refuted @refute_four_dollars_become_expando
Scenario: four $ aren't read as a three-$ sigil
  Given the pattern "$$$$x" and the expando µ
  When  a proof claims its first character is µ
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a $ before an uppercase letter outside ASCII</summary>

```gherkin
@test @proved @spot_dollar_before_non_ascii_uppercase_stays
Scenario: a $ before an uppercase letter outside ASCII
  Given the pattern "$É" and the expando µ
  When  the pattern is translated
  Then  it is $É
```

</details>

<details>
<summary>Scenario: a $ before an uppercase letter outside ASCII doesn't become the expando</summary>

```gherkin
@test @refuted @refute_dollar_before_non_ascii_uppercase_becomes_expando
Scenario: a $ before an uppercase letter outside ASCII doesn't become the expando
  Given the pattern "$É" and the expando µ
  When  a proof claims its first character is µ
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a character outside ASCII, and a $ before _</summary>

```gherkin
@test @proved @spot_unicode_kept_and_underscore_sigil
Scenario: a character outside ASCII, and a $ before _
  Given the pattern "é$_" and the expando µ
  When  the pattern is translated
  Then  it is éµ_, 3 characters long
```

</details>

<details>
<summary>Scenario: the length counts characters, not bytes</summary>

```gherkin
@test @refuted @refute_length_counts_bytes
Scenario: the length counts characters, not bytes
  Given the pattern "é$_", 4 UTF-8 bytes, and the expando µ
  When  a proof claims the result is 4 long
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: an empty pattern</summary>

```gherkin
@test @proved @spot_empty_pattern
Scenario: an empty pattern
  Given the pattern "" and the expando µ
  When  the pattern is translated
  Then  it is empty
```

</details>

<details>
<summary>Scenario: every_registered_language_matches_a_metavariable_case</summary>

```gherkin
@integration @passed
Scenario: every_registered_language_matches_a_metavariable_case
  Given each registered language and a pattern with a metavariable
  When  astGrep searches a sample of that language
  Then  the metavariable matches
```

</details>

<details>
<summary>Scenario: every_metavariable_form_works_in_dafny_lean_and_tlaplus</summary>

```gherkin
@integration @passed
Scenario: every_metavariable_form_works_in_dafny_lean_and_tlaplus
  Given $NAME, $$$ and $_ patterns in Dafny, Lean and TLA+
  When  astGrep searches samples of each
  Then  every form matches
```

</details>

</details>

## 12. `pdd-kit tool verus scaffold` → [`scaffoldCrate`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/verus/scaffold.ts#L129-L223), [`is_one_name`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L32-L58), [`first_not_one_name`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L62-L83)

- **Description:** Adds Verus's layout and vstd dependency to a Rust crate, in place, so its code can be specified and proved.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`contained.rs:32-35`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L32-L35)

```rust
pub fn is_one_name(part: &str, windows: bool) -> (r: bool)
    ensures
        // The one-name rule accepts a name only when it is one entry of a folder: not empty, . or .., with no / or NUL, and on Windows with no \ or : and no . or space at its end
        r == names_one_entry(part.spec_bytes(), windows),
```

[`contained.rs:62-68`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L62-L68)

```rust
pub fn first_not_one_name(parts: &[String], windows: bool) -> (r: Option<usize>)
    ensures
        // A walk passes the check only when each of its parts names one entry of a folder
        r is None ==> forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A walk that fails the check is refused for its first part that doesn't name one entry of a folder
        r matches Some(at) ==> at < parts@.len() && !names_one_entry(encode_utf8(parts@[at as int]@), windows)
            && forall|i: int| 0 <= i < at ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
```

</details>

### Invariants

<details>
<summary>The one-name rule accepts a name only when it is one entry of a folder: not empty, . or .., with no / or NUL, and on Windows with no \ or : and no . or space at its end</summary>

```mermaid
flowchart LR
    n["src, .., a/b, nul byte, con. on Windows"] --> r{"one entry of a folder?"}
    r -- "src: yes" --> ok["accepted"]
    r -- "the rest: no" --> no["refused"]
```

**Caption:** src is one entry of a folder; .., a/b, a name with a NUL byte and, on Windows, con. are refused.

**Formal spec**

[`contained.rs:32-35`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L32-L35)

```rust
pub fn is_one_name(part: &str, windows: bool) -> (r: bool)
    ensures
        // The one-name rule accepts a name only when it is one entry of a folder: not empty, . or .., with no / or NUL, and on Windows with no \ or : and no . or space at its end
        r == names_one_entry(part.spec_bytes(), windows),
```

[`contained.rs:13-17`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L13-L17)

```rust
/// A byte that no name of one folder entry may hold: `/` and NUL everywhere, and on Windows also `\` and `:`, which
/// names a stream of a file.
pub open spec fn refused_byte(byte: u8, windows: bool) -> bool {
    byte == 0x2f || byte == 0 || (windows && (byte == 0x5c || byte == 0x3a))
}
```

[`contained.rs:19-28`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L19-L28)

```rust
/// Whether the bytes `name` name one entry of a folder: not empty, not `.` or `..`, with no refused byte, and on
/// Windows with no `.` or space at the end, which Windows' own path handling drops but an open relative to a folder
/// handle keeps.
pub open spec fn names_one_entry(name: Seq<u8>, windows: bool) -> bool {
    &&& name.len() > 0
    &&& !(name.len() == 1 && name[0] == 0x2e)
    &&& !(name.len() == 2 && name[0] == 0x2e && name[1] == 0x2e)
    &&& forall|i: int| 0 <= i < name.len() ==> !refused_byte(#[trigger] name[i], windows)
    &&& !(windows && (name[name.len() - 1] == 0x2e || name[name.len() - 1] == 0x20))
}
```

**Tests**

<details>
<summary>Scenario: a plain name</summary>

```gherkin
@test @proved @spot_plain_name
Scenario: a plain name
  Given the name Cargo.toml
  When  the one-name check runs for Linux and for Windows
  Then  it accepts it on both
```

</details>

<details>
<summary>Scenario: a leading dot, or two dots inside a name</summary>

```gherkin
@test @proved @spot_dots_inside_a_name
Scenario: a leading dot, or two dots inside a name
  Given the names .gitignore and a..b
  When  the one-name check runs for Windows
  Then  it accepts both
```

</details>

<details>
<summary>Scenario: empty, . and ..</summary>

```gherkin
@test @proved @spot_empty_dot_and_dot_dot
Scenario: empty, . and ..
  Given the names "", . and ..
  When  the one-name check runs for Linux
  Then  it refuses each
```

</details>

<details>
<summary>Scenario: .. is never one name</summary>

```gherkin
@test @refuted @refute_dot_dot_is_a_name
Scenario: .. is never one name
  Given the name ..
  When  a proof claims the check accepts it for Linux
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a slash</summary>

```gherkin
@test @proved @spot_slash_is_refused
Scenario: a slash
  Given the name a/b
  When  the one-name check runs for Linux and for Windows
  Then  it refuses it on both
```

</details>

<details>
<summary>Scenario: a name with a slash is never one name</summary>

```gherkin
@test @refuted @refute_slash_is_a_name
Scenario: a name with a slash is never one name
  Given the name a/b
  When  a proof claims the check accepts it for Linux
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a NUL byte</summary>

```gherkin
@test @proved @spot_nul_is_refused
Scenario: a NUL byte
  Given the name a, NUL, b
  When  the one-name check runs for Linux
  Then  it refuses it
```

</details>

<details>
<summary>Scenario: a backslash and a colon</summary>

```gherkin
@test @proved @spot_backslash_and_colon_depend_on_windows
Scenario: a backslash and a colon
  Given the names a\b and c:
  When  the one-name check runs for Linux and for Windows
  Then  it accepts both for Linux
  And   it refuses both for Windows
```

</details>

<details>
<summary>Scenario: a stream name is never one name on Windows</summary>

```gherkin
@test @refuted @refute_windows_stream_is_a_name
Scenario: a stream name is never one name on Windows
  Given the name file.rs:stream
  When  a proof claims the check accepts it for Windows
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a trailing dot or space</summary>

```gherkin
@test @proved @spot_trailing_dot_and_space_on_windows
Scenario: a trailing dot or space
  Given the names "name." and "name "
  When  the one-name check runs for Windows and for Linux
  Then  it refuses both for Windows
  And   it accepts both for Linux
```

</details>

<details>
<summary>Scenario: a trailing dot is never one name on Windows</summary>

```gherkin
@test @refuted @refute_windows_trailing_dot_is_a_name
Scenario: a trailing dot is never one name on Windows
  Given the name "name."
  When  a proof claims the check accepts it for Windows
  Then  Verus rejects the claim
```

</details>

Still open: The rule decides by bytes alone: a name it accepts may still be one a file system refuses.

</details>

<details>
<summary>A walk passes the check only when each of its parts names one entry of a folder</summary>

```mermaid
flowchart LR
    w["the walk src, lib.rs"] --> c{"each part one entry of a folder?"}
    c -- yes --> pass["passes: the walk opens them"]
    c -- "src, ..: no" --> refused["refused before any folder is made or opened"]
```

**Caption:** The walk src, lib.rs passes; the walk src, .. is refused before any folder is made or opened.

**Formal spec**

[`contained.rs:62-68`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L62-L68)

```rust
pub fn first_not_one_name(parts: &[String], windows: bool) -> (r: Option<usize>)
    ensures
        // A walk passes the check only when each of its parts names one entry of a folder
        r is None ==> forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        r matches Some(at) ==> at < parts@.len() && !names_one_entry(encode_utf8(parts@[at as int]@), windows)
            && forall|i: int| 0 <= i < at ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
```

[`contained.rs:19-28`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L19-L28)

```rust
/// Whether the bytes `name` name one entry of a folder: not empty, not `.` or `..`, with no refused byte, and on
/// Windows with no `.` or space at the end, which Windows' own path handling drops but an open relative to a folder
/// handle keeps.
pub open spec fn names_one_entry(name: Seq<u8>, windows: bool) -> bool {
    &&& name.len() > 0
    &&& !(name.len() == 1 && name[0] == 0x2e)
    &&& !(name.len() == 2 && name[0] == 0x2e && name[1] == 0x2e)
    &&& forall|i: int| 0 <= i < name.len() ==> !refused_byte(#[trigger] name[i], windows)
    &&& !(windows && (name[name.len() - 1] == 0x2e || name[name.len() - 1] == 0x20))
}
```

**Tests**

<details>
<summary>Scenario: a walk of plain names</summary>

```gherkin
@test @proved @spot_walk_of_names
Scenario: a walk of plain names
  Given the parts src and lib.rs
  When  the walk check runs for Linux and for Windows
  Then  it refuses none of them on either
```

</details>

<details>
<summary>Scenario: a walk through .. never passes</summary>

```gherkin
@test @refuted @refute_walk_with_dot_dot_is_opened
Scenario: a walk through .. never passes
  Given the parts src and ..
  When  a proof claims the walk check refuses none of them for Linux
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a colon in a walk</summary>

```gherkin
@test @proved @spot_walk_follows_the_systems_rule
Scenario: a colon in a walk
  Given the parts a:b and lib.rs
  When  the walk check runs for Linux and for Windows
  Then  it refuses none of them for Linux
  And   it refuses the walk at part 0, a:b, for Windows
```

</details>

<details>
<summary>Scenario: a walk through a stream name never passes on Windows</summary>

```gherkin
@test @refuted @refute_windows_walk_through_a_stream_is_opened
Scenario: a walk through a stream name never passes on Windows
  Given the parts src and file.rs:stream
  When  a proof claims the walk check refuses none of them for Windows
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a write is refused for a part that isn't one name before any folder on its way is made</summary>

```gherkin
@integration @passed
Scenario: a write is refused for a part that isn't one name before any folder on its way is made
  Given an empty folder that the native module binds
  When  a new file is written at the parts made, .. and lib.rs below it
  Then  the write fails with: ".." isn't one name in a folder
  And   the folder is still empty
```

</details>

<details>
<summary>Scenario: a write follows the one-name rule of the system it runs on: a folder name ending in a dot is refused on Windows only</summary>

```gherkin
@integration @passed
Scenario: a write follows the one-name rule of the system it runs on: a folder name ending in a dot is refused on Windows only
  Given an empty folder
  When  a new file is written at crate./src/lib.rs below it through contained-writes.ts, as scaffold writes
  Then  on Windows the write fails with: "crate." isn't one name in a folder, and the folder stays empty
  And   on Linux and macOS the file is written
```

</details>

Still open: The check reads the parts it is given. The native module's walk_to passes it the same parts, in order, that it then opens; that glue is trusted (see the TCB) and tested.

</details>

<details>
<summary>A walk that fails the check is refused for its first part that doesn't name one entry of a folder</summary>

```mermaid
flowchart LR
    w["the walk a, .., b/c"] --> first["first part that isn't one name: .."] --> refused["refused for .., not for b/c"]
```

**Caption:** In the walk a, .., b/c, the refusal names .., the first part that isn't one name, and not the later b/c.

**Formal spec**

[`contained.rs:62-68`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L62-L68)

```rust
pub fn first_not_one_name(parts: &[String], windows: bool) -> (r: Option<usize>)
    ensures
        r is None ==> forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A walk that fails the check is refused for its first part that doesn't name one entry of a folder
        r matches Some(at) ==> at < parts@.len() && !names_one_entry(encode_utf8(parts@[at as int]@), windows)
            && forall|i: int| 0 <= i < at ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
```

[`contained.rs:19-28`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/src/contained.rs#L19-L28)

```rust
/// Whether the bytes `name` name one entry of a folder: not empty, not `.` or `..`, with no refused byte, and on
/// Windows with no `.` or space at the end, which Windows' own path handling drops but an open relative to a folder
/// handle keeps.
pub open spec fn names_one_entry(name: Seq<u8>, windows: bool) -> bool {
    &&& name.len() > 0
    &&& !(name.len() == 1 && name[0] == 0x2e)
    &&& !(name.len() == 2 && name[0] == 0x2e && name[1] == 0x2e)
    &&& forall|i: int| 0 <= i < name.len() ==> !refused_byte(#[trigger] name[i], windows)
    &&& !(windows && (name[name.len() - 1] == 0x2e || name[name.len() - 1] == 0x20))
}
```

**Tests**

<details>
<summary>Scenario: the first bad part of a walk</summary>

```gherkin
@test @proved @spot_walk_refused_at_its_first_bad_part
Scenario: the first bad part of a walk
  Given the parts src, .. and a/b, and the parts .. and a/b
  When  the walk check runs for Linux on each
  Then  it refuses the first walk at part 1, which is ..
  And   it refuses the second walk at part 0, which is ..
```

</details>

<details>
<summary>Scenario: a walk is never refused for a later part</summary>

```gherkin
@test @refuted @refute_walk_refused_at_a_later_part
Scenario: a walk is never refused for a later part
  Given the parts .. and a/b
  When  a proof claims the walk check refuses the walk at part 1 for Linux
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>Scaffold writes a new file only where nothing was when it checked, and never through a link present when it checked</summary>

```mermaid
flowchart LR
    w["write src/verus_specs.rs"] --> there{"a file or link there already?"}
    there -- yes --> keep["left as it is"]
    there -- no --> write["written"]
```

**Caption:** A file or a link already at src/verus_specs.rs is left as it is.

**Tests**

<details>
<summary>Scenario: a new file is written only where nothing is: a file already there keeps its text</summary>

```gherkin
@integration @passed
Scenario: a new file is written only where nothing is: a file already there keeps its text
  Given a crate that already has src/verus_specs.rs
  When  scaffold writes it
  Then  the file keeps its text
```

</details>

<details>
<summary>Scenario: a new file is never written through a link, even one whose target is gone</summary>

```gherkin
@integration @passed
Scenario: a new file is never written through a link, even one whose target is gone
  Given src/verus_specs.rs is a link whose target is gone
  When  scaffold writes it
  Then  nothing is written through the link
```

</details>

</details>

<details>
<summary>Scaffold edits a file in place only when no folder on its way was a link when it checked, and writes nothing otherwise</summary>

```mermaid
flowchart LR
    e["edit Cargo.toml in crate/"] --> link{"crate/ or Cargo.toml a link?"}
    link -- yes --> no["refused, nothing written"]
    link -- no --> yes["edited in place"]
```

**Caption:** An edit through a linked folder is refused, and the file stays as it was. Below the folder it starts from, scaffold reads what it decides from, Cargo.toml and whether src/lib.rs, src/main.rs and src/verus_specs/mod.rs exist, and writes, all through folder handles, and refuses a link on the way, so a folder swapped for a link never takes a read or a write outside. Each read and write walks the folders again, so two of them can see different files when the folders change between them.

**Tests**

<details>
<summary>Scenario: an edit refuses a file reached through a linked folder, and a file that is a link, and writes nothing</summary>

```gherkin
@integration @passed
Scenario: an edit refuses a file reached through a linked folder, and a file that is a link, and writes nothing
  Given a Cargo.toml reached through a linked folder
  When  scaffold edits it
  Then  the edit is refused
  And   nothing is written
```

</details>

</details>

## 13. `pdd-kit-atomic`, `pdd-kit-pi`, the OpenCode and Amp plugins, the session-start hook, `pdd-kit-mcp` → [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/atomic-extension/index.ts#L34-L61), [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/pi-extension/index.ts#L34-L63), [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/opencode-plugin/index.ts#L17-L38), [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/amp-plugin/.plugin-root/index.ts#L25-L45), [`session-env.mjs`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/claude-code-plugin/.plugin-root/scripts/session-env.mjs#L1-L30), [`pdd-kit-mcp`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/claude-code-plugin/.plugin-root/scripts/pdd-kit-mcp#L1-L11)

- **Description:** Connects PDD Kit to an agent session: the ast_grep tool, the skills, the pldb server, and the pdd-kit command on the session's PATH.

### Invariants

<details>
<summary>After session start, a session's shell finds the pdd-kit command</summary>

```mermaid
flowchart LR
    start["session_start"] --> env["sessionEnvironment"] --> path["PATH: verus, pdd-kit bin, then the rest"] --> shell["pdd-kit tool backend runs"]
```

**Caption:** Session start puts sessionEnvironment's folders first on PATH, so the shell finds pdd-kit.

**Tests**

<details>
<summary>Scenario: a session's shell finds the pdd-kit command after session start</summary>

```gherkin
@integration @passed
Scenario: a session's shell finds the pdd-kit command after session start
  Given the Atomic extension loaded
  When  a session starts and its shell runs pdd-kit
  Then  the command runs
```

</details>

<details>
<summary>Scenario: the session-start hook appends pdd-kit tool env's exports to the agent's env file</summary>

```gherkin
@integration @passed
Scenario: the session-start hook appends pdd-kit tool env's exports to the agent's env file
  Given Claude Code's session-start hook
  When  a session starts
  Then  the env file holds pdd-kit tool env's export lines
```

</details>

<details>
<summary>Scenario: OpenCode 1: the shell gets pdd-kit first on PATH, once</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1: the shell gets pdd-kit first on PATH, once
  Given the OpenCode plugin loaded
  When  a shell starts for the session
  Then  pdd-kit's folder comes first on PATH, once
```

</details>

</details>

<details>
<summary>The extensions offer every PDD Kit skill, except one already installed for all agents in ~/.agents/skills</summary>

```mermaid
flowchart LR
    skills["pdd-plan, verus, tla"] --> there{"already in ~/.agents/skills?"}
    there -- "verus: yes" --> skip["not offered twice"]
    there -- "pdd-plan, tla: no" --> offer["offered"]
```

**Caption:** A skill the installer already put in ~/.agents/skills isn't offered a second time.

**Tests**

<details>
<summary>Scenario: offers every PDD Kit skill, except one already installed for all agents</summary>

```gherkin
@integration @passed
Scenario: offers every PDD Kit skill, except one already installed for all agents
  Given verus installed in ~/.agents/skills
  When  the extension lists its skills
  Then  it offers every skill but verus
```

</details>

<details>
<summary>Scenario: every core skill is registered from the plugin's own skills folder, and nothing is written at load</summary>

```gherkin
@integration @passed
Scenario: every core skill is registered from the plugin's own skills folder, and nothing is written at load
  Given the Amp plugin
  When  it loads
  Then  it registers every core skill from its own skills folder
  And   it writes nothing
```

</details>

<details>
<summary>Scenario: OpenCode 2: setup registers ast_grep with the core's parameters, every core skill, pldb and the PATH hook</summary>

```gherkin
@integration @passed
Scenario: OpenCode 2: setup registers ast_grep with the core's parameters, every core skill, pldb and the PATH hook
  Given the OpenCode 2 plugin
  When  setup runs
  Then  it registers every core skill and pldb
```

</details>

</details>

<details>
<summary>The extensions offer the pldb research-paper server the core names</summary>

```mermaid
flowchart LR
    core["pldbServer: https://pldb.kirancodes.me/mcp"] --> ext["registerMcpServer"] --> agent["the agent lists pldb"]
```

**Caption:** The server the core names is the one each session gets.

**Tests**

<details>
<summary>Scenario: the package offers the research-paper server the core names</summary>

```gherkin
@integration @passed
Scenario: the package offers the research-paper server the core names
  Given the Atomic extension loaded
  When  it registers MCP servers
  Then  it registers pldb at the core's URL
```

</details>

<details>
<summary>Scenario: OpenCode 1: the config hook adds the skills folder and pldb, once, and keeps the person's own pldb</summary>

```gherkin
@integration @passed
Scenario: OpenCode 1: the config hook adds the skills folder and pldb, once, and keeps the person's own pldb
  Given the OpenCode plugin
  When  its config hook runs
  Then  it adds pldb at the core's URL, once
  And   it keeps a pldb the person already has
```

</details>

</details>

<details>
<summary>The MCP start script runs Node only from an absolute PATH folder, never from the project folder or a relative PATH entry</summary>

```mermaid
flowchart LR
    path["PATH = .:/usr/bin"] --> pick{"absolute folder with node?"}
    pick -- ". : no" --> skip["skipped"]
    pick -- "/usr/bin: yes" --> run["runs /usr/bin/node"]
```

**Caption:** A node in the project folder is never run; the first absolute folder's node is.

**Tests**

<details>
<summary>Scenario: the MCP start script runs the launcher with the Node in the first absolute PATH folder that has one, whatever its name holds, never a node from the project folder or a relative PATH entry</summary>

```gherkin
@integration @passed
Scenario: the MCP start script runs the launcher with the Node in the first absolute PATH folder that has one, whatever its name holds, never a node from the project folder or a relative PATH entry
  Given a node in the project folder and one in /usr/bin
  When  the MCP start script runs
  Then  it runs /usr/bin/node
```

</details>

</details>

## 14. `release.yml` → [`release`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/.github/workflows/release.yml#L1-L436)

- **Description:** Builds one archive per platform from a version tag, checks and installs each, then publishes them with SHA256SUMS and build provenance.

### Invariants

<details>
<summary>A release archive holds the tagged commit's files minus tests, CI files, the native module's sources and the proof files, plus the built native module</summary>

```mermaid
flowchart LR
    tag["v0.1.0-alpha.3"] --> files["git archive minus tests, CI files, natives sources, .pdd-kit, models, the natives kernel, Lake files, Lean proofs, proof tests"] --> add["+ pdd-kit-natives.linux-x64-gnu.node"] --> tar["pdd-kit-...-linux-x64.tar.gz"]
```

**Caption:** Each archive is the tagged commit's shipped files plus that platform's native module. The proof files stay out: .pdd-kit/, models/, packages/natives/kernel/, the Lake files, the generated and proof Lean files and the proof tests beside the code; a Lean file the code runs, such as PddKitAudit.lean, ships.

**Tests**

<details>
<summary>Scenario: the release build checks each archive's contents</summary>

```gherkin
@integration @passed
Scenario: the release build checks each archive's contents
  Given a release run on a pull request
  When  the build job packs each archive
  Then  it holds no tests, workflows or native sources, and holds the native module
```

</details>

</details>

<details>
<summary>Every published archive is listed in SHA256SUMS, and a pushed tag attests each archive's build provenance before the installers are checked</summary>

```mermaid
flowchart LR
    build["5 archives"] --> sums["SHA256SUMS: 5 lines"] --> attest["attest each archive"] --> check["install-check"] --> pub["GitHub Release"]
```

**Caption:** Checksums and attestations exist before any install check runs, and the release comes last.

**Tests**

<details>
<summary>Scenario: the v0.1.0-alpha.3 release run publishes five archives with SHA256SUMS and attestations</summary>

```gherkin
@integration @passed
Scenario: the v0.1.0-alpha.3 release run publishes five archives with SHA256SUMS and attestations
  Given the tag v0.1.0-alpha.3
  When  the release workflow runs
  Then  SHA256SUMS has five lines
  And   each archive is attested before install-check
```

</details>

</details>

## 15. `install.sh`, `pdd-kit uninstall` → [`install.sh`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/scripts/install.sh#L1-L462), [`runUninstall`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L206-L347)

- **Description:** The installer records what it puts in its copy, and uninstall removes from the copy only what that record shows unchanged.

### Invariants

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

## 16. `pdd-kit tool <backend> <tool>`, `pdd-kit uninstall` → [`pinnedToolHome`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/install.ts#L194-L275), [`runUninstall`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L206-L347)

- **Description:** An install marks the tool folder it made, and uninstall --purge removes a tool folder only by that mark.

### Invariants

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

## 17. `release.yml`, `install.sh` → [`release`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/.github/workflows/release.yml#L1-L436), [`install.sh`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/scripts/install.sh#L1-L462)

- **Description:** A release publishes checksums and provenance, and the installer installs an archive only when its checksum matches and, with a gh that can check attestations, its provenance too.

### Invariants

<details>
<summary>The installer installs a release archive only when its SHA-256 matches the release's SHA256SUMS, and, with a gh that can check attestations, only when gh verifies its build provenance</summary>

```mermaid
sequenceDiagram
    participant R as release.yml
    participant I as install.sh
    R->>I: archive + SHA256SUMS + attestation
    I->>I: SHA-256 matches? If not, refuse
    alt gh runs gh attestation verify
        I->>I: gh attestation verify, refuse if it fails
    else gh has no gh attestation
        I->>I: warn: checked against its SHA-256 only
    else no gh
        I->>I: checked against its SHA-256 only, with no warning
    end
    I-->>I: install, or refuse and keep the old copy
```

**Caption:** The installer always checks the checksum before it changes anything. With a gh that has gh attestation, it checks the attestation too; with a gh that doesn't, it warns that it checked the SHA-256 only; with no gh, it checks the SHA-256 only and says nothing more.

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

</details>

## 18. `pdd-kit mcp`, `ast_grep`, native `astGrep` → [`runMcpServer`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L138-L144), [`runAstGrep`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep.ts#L244-L263), [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L101-L122)

- **Description:** The MCP server, the tool and the native search together keep a roots-capable client's searches inside its roots.

### Invariants

<details>
<summary>With a client that declares roots, no file outside its roots is searched, even through a link, while the folders searched don't change</summary>

```mermaid
flowchart LR
    roots["roots: /work/app"] --> server["latest roots answer"] --> paths["paths checked against roots"] --> native["each file's real path checked"] --> out["/etc via a link: skipped"]
```

**Caption:** Three checks in a row keep the search inside /work/app: the roots in force, the paths named, and each file's real path.

**Tests**

<details>
<summary>Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped</summary>

```gherkin
@integration @passed
Scenario: keeps every call inside the client's roots: absolute, parent and linked paths outside them are refused or skipped
  Given a client with the root /work/app
  When  it calls ast_grep on /etc, ../x and a link to /etc
  Then  each is refused or skipped
```

</details>

Still open: the roots in force are checked by the TLA+ model and the paths by LemmaScript, and each file's real path is tested, with realpath and canonicalize trusted between them; is a test that searches through a link swapped mid-search needed? Until someone answers, the plan assumes paths don't change during a search.

</details>

## 19. `ast_grep`, native `astGrep` → [`runAstGrep`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep.ts#L244-L263), [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L101-L122), [`validSkip`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L4-L10), [`nextPageSkip`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L12-L16), [`limitLine`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L23-L28)

- **Description:** The tool pages the native search's ordered matches, and its limit line names where the next page starts.

### Formal Model

<details>
<summary>Formal model</summary>

[`AstGrepPagingSpec.tla:18-33`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/AstGrepPagingSpec.tla#L18-L33)

```tla
Ascending(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295
ExactlyOnceInOrder ==
    /\ Len(shown) <= Cardinality(keys)
    /\ shown = SubSeq(Ascending(keys), 1, Len(shown))
    /\ done /\ ~refused => Len(shown) = Cardinality(keys)

\* Asking a skip again shows the page it showed before.
StableCursor == stable

\* Every skip the limit line names is one the skip rule takes, so paging never stops on a refusal.
NamedSkipTaken == ~refused /\ skip <= MaxSkip

\* Following the skips the limit line names comes to a page without one.
PagingEnds == <>done
```

[`AstGrepPaging.tla:38-63`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/AstGrepPaging.tla#L38-L63)

```tla
\* page_start and page_end in natives/kernel/src/paging.rs.
PageStart(total, offset) == IF offset <= total THEN offset ELSE total
PageEnd(total, offset, size) ==
    IF PageStart(total, offset) + size <= total THEN PageStart(total, offset) + size ELSE total

\* page_size in natives/kernel/src/paging.rs.
PageSize(l) == IF l = 0 THEN 1 ELSE l

\* validSkip and nextPageSkip in packages/core/src/tools/ast-grep-paging.ts.
ValidSkip(v) == v >= 0 /\ v <= MaxSkip
NextPageSkip(s, n) == s + n

Range(seq) == {seq[i] : i \in DOMAIN seq}

\* The orders a walk of the files can find a set of matches in.
Walks(S) == {w \in [1..Cardinality(S) -> S] : Range(w) = S}

\* A set of keys in ascending order, as the native search sorts its matches.
Sorted(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* The page the native search returns for a walk: its matches sorted, then sliced.
Page(walk, offset, size) ==
    LET all == Sorted(Range(walk))
    IN SubSeq(all, PageStart(Len(all), offset) + 1, PageEnd(Len(all), offset, size))

LimitReached(total, offset, size) == PageEnd(total, offset, size) < total
```

[`AstGrepPaging.tla:75-102`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/AstGrepPaging.tla#L75-L102)

```tla
\* The client asks for the page the limit line named (skip 0 first).
Follow ==
    /\ ~done
    /\ IF ~ValidSkip(skip)
       THEN /\ refused' = TRUE
            /\ done' = TRUE
            /\ UNCHANGED <<keys, limit, skip, shown, asked, stable>>
       ELSE \E walk \in Walks(keys) :
              LET page == Page(walk, skip, PageSize(limit))
              IN /\ shown' = shown \o page
                 /\ asked' = asked \cup {<<skip, page>>}
                 /\ IF LimitReached(Cardinality(keys), skip, PageSize(limit))
                    THEN skip' = NextPageSkip(skip, Len(page)) /\ done' = done
                    ELSE done' = TRUE /\ skip' = skip
                 /\ UNCHANGED <<keys, limit, stable, refused>>

\* The client asks a skip it asked before again, and compares the page with the one it got then.
AskAgain ==
    \E s \in {a[1] : a \in asked}, walk \in Walks(keys) :
        /\ stable' = (stable /\ <<s, Page(walk, s, PageSize(limit))>> \in asked)
        /\ UNCHANGED <<keys, limit, skip, shown, done, asked, refused>>

Next == Follow \/ AskAgain

\* The client keeps following the skips the limit line names; asking again is its choice.
Fairness == WF_vars(Follow)

Spec == Init /\ [][Next]_vars /\ Fairness
```

[`MCAstGrepPaging.cfg:1-17`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/MCAstGrepPaging.cfg#L1-L17)

```tla
\* Constants: up to five matches, which three pages of two or five pages of one cover, and the limit arguments 0
\* (page_size takes it as 1), 1, 2 and 3; MaxSkip, 5, stands for 4294967295, the largest skip the skip rule takes.
\* Fairness the temporal property rests on: Spec's Fairness, weak fairness on Follow, the client asking the skip the
\* limit line named; none on AskAgain
CONSTANTS
    MaxTotal = 5
    Limits = {0, 1, 2, 3}
    MaxSkip = 5
SPECIFICATION Spec
INVARIANTS
    TypeOK
    ExactlyOnceInOrder
    StableCursor
    NamedSkipTaken
PROPERTIES
    PagingEnds
CHECK_DEADLOCK TRUE
```

</details>

### Invariants

<details>
<summary>While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295</summary>

```mermaid
flowchart LR
    p1["skip 0: matches 1-50"] --> p2["skip 50: matches 51-100"] --> p3["skip 100: matches 101-130"]
```

**Caption:** 130 matches in three pages, each starting where the last ended, while the pattern, its options, the effective roots and the searched files, and so the ordered matches, are unchanged between calls.

**Formal models**

[`AstGrepPagingSpec.tla:18-33`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/AstGrepPagingSpec.tla#L18-L33)

```tla
Ascending(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* While the files searched don't change, paging ast_grep with each skip the limit line names shows every match exactly once, up to skip 4294967295
ExactlyOnceInOrder ==
    /\ Len(shown) <= Cardinality(keys)
    /\ shown = SubSeq(Ascending(keys), 1, Len(shown))
    /\ done /\ ~refused => Len(shown) = Cardinality(keys)

\* Asking a skip again shows the page it showed before.
StableCursor == stable

\* Every skip the limit line names is one the skip rule takes, so paging never stops on a refusal.
NamedSkipTaken == ~refused /\ skip <= MaxSkip

\* Following the skips the limit line names comes to a page without one.
PagingEnds == <>done
```

[`AstGrepPaging.tla:38-63`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/AstGrepPaging.tla#L38-L63)

```tla
\* page_start and page_end in natives/kernel/src/paging.rs.
PageStart(total, offset) == IF offset <= total THEN offset ELSE total
PageEnd(total, offset, size) ==
    IF PageStart(total, offset) + size <= total THEN PageStart(total, offset) + size ELSE total

\* page_size in natives/kernel/src/paging.rs.
PageSize(l) == IF l = 0 THEN 1 ELSE l

\* validSkip and nextPageSkip in packages/core/src/tools/ast-grep-paging.ts.
ValidSkip(v) == v >= 0 /\ v <= MaxSkip
NextPageSkip(s, n) == s + n

Range(seq) == {seq[i] : i \in DOMAIN seq}

\* The orders a walk of the files can find a set of matches in.
Walks(S) == {w \in [1..Cardinality(S) -> S] : Range(w) = S}

\* A set of keys in ascending order, as the native search sorts its matches.
Sorted(S) == [i \in 1..Cardinality(S) |-> CHOOSE x \in S : Cardinality({y \in S : y < x}) = i - 1]

\* The page the native search returns for a walk: its matches sorted, then sliced.
Page(walk, offset, size) ==
    LET all == Sorted(Range(walk))
    IN SubSeq(all, PageStart(Len(all), offset) + 1, PageEnd(Len(all), offset, size))

LimitReached(total, offset, size) == PageEnd(total, offset, size) < total
```

[`AstGrepPaging.tla:75-102`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/AstGrepPaging.tla#L75-L102)

```tla
\* The client asks for the page the limit line named (skip 0 first).
Follow ==
    /\ ~done
    /\ IF ~ValidSkip(skip)
       THEN /\ refused' = TRUE
            /\ done' = TRUE
            /\ UNCHANGED <<keys, limit, skip, shown, asked, stable>>
       ELSE \E walk \in Walks(keys) :
              LET page == Page(walk, skip, PageSize(limit))
              IN /\ shown' = shown \o page
                 /\ asked' = asked \cup {<<skip, page>>}
                 /\ IF LimitReached(Cardinality(keys), skip, PageSize(limit))
                    THEN skip' = NextPageSkip(skip, Len(page)) /\ done' = done
                    ELSE done' = TRUE /\ skip' = skip
                 /\ UNCHANGED <<keys, limit, stable, refused>>

\* The client asks a skip it asked before again, and compares the page with the one it got then.
AskAgain ==
    \E s \in {a[1] : a \in asked}, walk \in Walks(keys) :
        /\ stable' = (stable /\ <<s, Page(walk, s, PageSize(limit))>> \in asked)
        /\ UNCHANGED <<keys, limit, skip, shown, done, asked, refused>>

Next == Follow \/ AskAgain

\* The client keeps following the skips the limit line names; asking again is its choice.
Fairness == WF_vars(Follow)

Spec == Init /\ [][Next]_vars /\ Fairness
```

[`MCAstGrepPaging.cfg:1-17`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/AstGrepPaging/MCAstGrepPaging.cfg#L1-L17)

```tla
\* Constants: up to five matches, which three pages of two or five pages of one cover, and the limit arguments 0
\* (page_size takes it as 1), 1, 2 and 3; MaxSkip, 5, stands for 4294967295, the largest skip the skip rule takes.
\* Fairness the temporal property rests on: Spec's Fairness, weak fairness on Follow, the client asking the skip the
\* limit line named; none on AskAgain
CONSTANTS
    MaxTotal = 5
    Limits = {0, 1, 2, 3}
    MaxSkip = 5
SPECIFICATION Spec
INVARIANTS
    TypeOK
    ExactlyOnceInOrder
    StableCursor
    NamedSkipTaken
PROPERTIES
    PagingEnds
CHECK_DEADLOCK TRUE
```

**Tests**

<details>
<summary>Scenario: TLC checks ExactlyOnceInOrder over every behavior of up to five matches and the limit arguments 0 to 3: the pages shown are the first matches in order, each once</summary>

```gherkin
@test @checked @ExactlyOnceInOrder
Scenario: TLC checks ExactlyOnceInOrder over every behavior of up to five matches and the limit arguments 0 to 3: the pages shown are the first matches in order, each once
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  the pages shown are the first matches in order, each once, and every match when it stops
```

</details>

<details>
<summary>Scenario: TLC checks StableCursor over every behavior of up to five matches and the limit arguments 0 to 3: a skip asked again shows the page it showed before</summary>

```gherkin
@test @checked @StableCursor
Scenario: TLC checks StableCursor over every behavior of up to five matches and the limit arguments 0 to 3: a skip asked again shows the page it showed before
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  a skip asked again shows the page it showed before
```

</details>

<details>
<summary>Scenario: TLC checks NamedSkipTaken over every behavior of up to five matches and the limit arguments 0 to 3: every skip the limit line names is one the skip rule takes</summary>

```gherkin
@test @checked @NamedSkipTaken
Scenario: TLC checks NamedSkipTaken over every behavior of up to five matches and the limit arguments 0 to 3: every skip the limit line names is one the skip rule takes
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  every skip the limit line names is one the skip rule takes
```

</details>

<details>
<summary>Scenario: TLC checks PagingEnds over every behavior of up to five matches and the limit arguments 0 to 3: paging comes to a page without a limit line</summary>

```gherkin
@test @checked @PagingEnds
Scenario: TLC checks PagingEnds over every behavior of up to five matches and the limit arguments 0 to 3: paging comes to a page without a limit line
  Given up to five matches, the limit arguments 0 to 3, and MaxSkip 5 for 4294967295
  When  a client pages from skip 0 with each skip the limit line names, and asks any skip again
  Then  paging comes to a page without a limit line
```

</details>

<details>
<summary>Scenario: while the files don't change, following each skip the limit line names shows every match exactly once, in order, through the tool the extensions call and through pdd-kit mcp</summary>

```gherkin
@integration @passed
Scenario: while the files don't change, following each skip the limit line names shows every match exactly once, in order, through the tool the extensions call and through pdd-kit mcp
  Given 130 matches of "1" in a.py, b/c.py and d.py
  When  runAstGrep and pdd-kit mcp's ast_grep each page from skip 0 with each skip the limit line names, asking each skip twice
  Then  the skips are 0, 50 and 100
  And   every match shows once, in path and offset order
  And   a skip asked again shows the same text, and the two surfaces page the same way
```

</details>

Still open: the native page is proved by Verus and the limit line by LemmaScript, with the napi conversion of a skip to the native u32 offset trusted. The model checks their composition for small bounds: keys and limit fixed, each match a distinct sort key, and at most MaxTotal matches with MaxTotal no more than MaxSkip. nextPageSkip_taken_by_skip_rule proves only that a named skip is one the skip rule takes when the total is at most 4294967295; it doesn't extend the exactly-once check to that range. A test pages a real search of 130 matches end to end through both surfaces. Should a page say when the results changed since the first page, for example by its total? Until someone answers, the plan assumes the pattern, its options, the effective roots and the searched files, and so the ordered matches, are unchanged between calls, and that the total fits a u32: a change between calls can repeat or skip a match.

</details>

## 20. `pdd-kit tool env`, `pdd-kit-atomic`, `pdd-kit-pi`, the OpenCode plugin → [`sessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/session.ts#L36-L46), [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/atomic-extension/index.ts#L34-L61), [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/pi-extension/index.ts#L34-L63), [`pddKit`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/apps/opencode-plugin/index.ts#L17-L38)

- **Description:** Every agent session, with an extension or a session hook, gets its PATH from the one sessionEnvironment.

### Invariants

<details>
<summary>Every agent session gets the folders sessionEnvironment names first on its PATH, and never a folder of the session's own project</summary>

```mermaid
flowchart LR
    se["sessionEnvironment"] --> atomic["Atomic, Pi: session_start; OpenCode: shell.env"]
    se --> hook["Claude Code, Droid: pdd-kit tool env hook"]
    atomic --> path["PATH: verus, pdd-kit, rest"]
    hook --> path
```

**Caption:** Both kinds of agent take the same folders from the same function.

**Tests**

<details>
<summary>Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release</summary>

```gherkin
@integration @passed
Scenario: every session puts the pinned Verus first on PATH from pdd-kit's tools folder, else ~/.local/verus, and never from the project or another release
  Given a project with its own .verus folder
  When  a session starts
  Then  PATH starts with the pinned Verus from the tools folder
```

</details>

<details>
<summary>Scenario: a session's shell finds the pdd-kit command after session start</summary>

```gherkin
@integration @passed
Scenario: a session's shell finds the pdd-kit command after session start
  Given the Pi extension loaded
  When  a session starts and its shell runs pdd-kit
  Then  the command runs
```

</details>

</details>

# Glossary

<details>
<summary>Glossary</summary>

Shared vocabulary for humans and agents.

## Installing

**Installed copy**:
The folder ~/.pdd-kit/app that the **installer** fills from a release or a fresh clone, such as the files of pdd-kit 0.1.0-alpha.3.
_Avoid_: app folder, install folder

**Installer**:
scripts/install.sh, install.ps1 or install.cmd, which downloads a checked release, or clones and builds when none fits, and puts the **installed copy** and the pdd-kit command in place.
_Avoid_: setup script

**Record**:
The file .pdd-kit-installer in the **installed copy**, mapping each path the **installer** put there to its SHA-256 or link target, such as bin/pdd-kit.mjs to sha256:9f2c.
_Avoid_: manifest, inventory

**Removal plan**:
The list of entries of the **installed copy** that an update or uninstall removes, and the list it keeps, decided from the **record** and what each entry holds now.
_Avoid_: cleanup list

**Data folder**:
~/.pdd-kit, which holds the **installed copy**, setup.json and the **tools folder**.
_Avoid_: home folder, state folder

**Folder rule**:
The check that a folder uninstall removes is not a filesystem root, the home folder, or a folder above the home folder.
_Avoid_: safety check

## Proof tools

**Pinned tool**:
A proof tool at the exact version, commit or SHA-256 that pdd-kit's code names, such as lemmascript 0.6.6.
_Avoid_: dependency, toolchain version

**Tools folder**:
~/.pdd-kit/tools, or PDD_KIT_TOOLS_HOME, with one folder per **pinned tool** and version, such as ~/.pdd-kit/tools/verus/0.2026.11.29.f823b28.
_Avoid_: cache

**Tool mark**:
The one line .pdd-kit-tool.json an install leaves in the folder it made, {"tool":…,"version":…,"id":…} and a newline, which tells PDD Kit's own install from anything else there.
_Avoid_: marker, stamp

**Mark check**:
The rule that a **tool mark** is exactly the line an install of that tool and version writes, with an id of lowercase hex and dashes.
_Avoid_: mark parse

**Purge mark rule**:
The **mark check** as uninstall --purge applies it to a folder in the **tools folder**.
_Avoid_: purge check

**Process group rule**:
The rule that a process group pdd-kit signals has a PID from 2 to 2147483647 and is not pdd-kit's own process or, when known, its own group.
_Avoid_: kill guard

## Routing

**Unit**:
The code one plan entry verifies, named as file::function, such as src/cache.rs::put.
_Avoid_: target, module

**Backend**:
One of verus, lemmascript, pulse-c, pulse-csharp or tla, the tool that checks a **unit**.
_Avoid_: verifier, prover

**Subject**:
What a **unit** is about: protocol, state-machine, pure-function or stateful-or-async.
_Avoid_: kind, category

**Routing rule**:
The order that picks a **unit**'s **backend**: the plan's choice, the project's setting for the unit, TLA+ for a protocol, the project's setting for the language, then the language's default.
_Avoid_: resolver policy

**Trusted boundary**:
A **unit** no **backend** takes, which tests check and the proofs assume.
_Avoid_: unverified unit

## Agents and search

**Command line rule**:
How pdd-kit reads its first words: tool, mcp, setup, uninstall or help, and everything after tool, setup or uninstall left for that command.
_Avoid_: argument parser

**Roots**:
The local folders an MCP client lists in its answer to roots/list, such as file:///work/app, which bound where ast_grep searches.
_Avoid_: workspace, allowed paths

**Roots rule**:
The check that a path is a root or inside one, read from the path relative to that root.
_Avoid_: fence check

**Version rule**:
How pdd-kit mcp picks the protocol version it answers initialize with.
_Avoid_: negotiation

**Limit line**:
The last line of an ast_grep result when more matches remain, such as Result limit reached: matches 51-100 of 130 shown. Page with skip: 100, or narrow paths.
_Avoid_: pagination notice

**Skip rule**:
The check that an ast_grep skip is from 0 to 4294967295, the native search's u32 offset.
_Avoid_: offset validation

**sh quoting**:
Writing a path or value as one POSIX single-quoted word, each ' in it written as '\''.
_Avoid_: escaping

**PowerShell quoting**:
Writing a path or value as one PowerShell single-quoted string, each quote PowerShell reads as one, ' ‘ ’ ‚ ‛, doubled.
_Avoid_: escaping

## Proved rules

**readShWord**:
What a POSIX shell reads from a whole word, as the sh reader models quote removal: readShWord("'it'\\''s'", "") reads it's.

**readShPathLine**:
The value an sh line export PATH=… gives PATH when the shell's PATH was the second argument: export PATH='/a':"$PATH" with /usr/bin gives /a:/usr/bin.

**readPowershellExpression**:
What PowerShell makes of single-quoted strings, [IO.Path]::PathSeparator and $env:PATH joined by +: 'a’’b' reads a’b.

**readPowershellPathLine**:
The value a PowerShell line $env:PATH = … gives PATH for a given separator and previous PATH.

**shQuotedPrefix**:
The inside of a text's first n characters as sh quoting writes them, each ' as '\''; it fixes the exact word the PATH line's proof builds on.

**powershellQuotedPrefix**:
The inside of a text's first n characters as PowerShell quoting writes them, each quote twice.

**WordReading**:
What a reader made of a word: ok says whether it reads the word, text is what it read, such as { ok: true, text: "it's" }.

**shPathPrefix**:
The first k folders of an sh PATH line as shPathLine writes them, after export PATH= and with : between the quoted folders: shPathPrefix(["/a b", "/c"], 2) is export PATH='/a b':'/c'. The loop's invariant names it.

**powershellPathPrefix**:
The first k folders of a PowerShell PATH line as powershellPathLine writes them, after $env:PATH = and each followed by + [IO.Path]::PathSeparator +: powershellPathPrefix(["C:/a"], 1) is $env:PATH = 'C:/a' + [IO.Path]::PathSeparator + . The loop's invariant names it.

**readShFrom**:
The sh reader itself, from index i in a state (0 outside quotes, 1 inside single quotes, 2 after a backslash) with the text read so far; readShWord is readShFrom from index 0, outside quotes, with nothing read.

**readPowershellFrom**:
The PowerShell reader itself, from index i in a state (0 where a term starts, 1 inside a string, 2 after a term) with the value so far; readPowershellExpression is readPowershellFrom from index 0 where a term starts.

**isPowershellQuote**:
Whether a one-character string is one PowerShell reads as a single quote: ' ‘ ’ ‚ or ‛. isPowershellQuote("’") is true.

**decimal**:
The text JavaScript writes for an integer in a template literal, its decimal digits with a leading minus when negative: decimal(100) is "100". In the proof it is Lean's toString of an Int, which matches for integers below 1e21 in size.

**page_start**:
Where a page of total matches starts: at offset, or at the end when offset is past it. For 5 matches and offset 7 it is 5.

**page_end**:
Where that page ends: limit past its start, or at the end when fewer matches remain. For 5 matches, offset 1 and limit 2 it is 3.

**run_end**:
For a position inside a run of $ in a pattern, the first position after the run. In "$$A" it is 2 for positions 0 and 1.

**run_start**:
For a position inside a run of $ in a pattern, the position where the run starts. In "x$$" it is 1 for positions 1 and 2.

**names_metavariable**:
Whether a character after a run of $ makes the run a metavariable's sigil: an ASCII letter A to Z, or _. É doesn't.

**is_sigil**:
Whether the $ at a position is a metavariable's sigil: its run comes before a names_metavariable character, or is exactly three $ long.

**translated**:
What one position of a pattern becomes: the expando for a $ that is_sigil, and the same character otherwise.

**Page**:
The run of the ordered matches that astGrep returns for one offset and limit.

**Character**:
One Unicode scalar value, Rust's char. A pattern's length counts characters, so é$_ is 3 long, though it is 4 UTF-8 bytes.

**Sigil**:
The $ that starts a metavariable in an ast-grep pattern, such as $NAME or $$$ARGS.

**Expando**:
The character a language's grammar accepts where a metavariable stands, such as µ, which ast-grep reads as $.

**refused_byte**:
A byte no folder entry's name may hold: / and NUL on every system, and on Windows also \ and :, which names a stream of a file.

**names_one_entry**:
Whether a name's bytes name one entry of a folder: not empty, . or .., with no refused_byte, and on Windows not ending in . or a space.

**encode_utf8**:
vstd's UTF-8 encoding of a text as bytes: encode_utf8 of "é" is 0xc3, 0xa9. A String's view, written parts@[i]@, is its characters, so this gives its bytes.

**isNameChar**:
Whether one character may stand in a tool's name or version as the mark writes it: printable ASCII from space to ~, except " and \. For example ~ is one and " isn't.

**isIdChar**:
Whether one character may stand in an install id: a digit, a to f, or -. For example - is one and A isn't.

**markLine**:
The one line an install writes as a tool folder's mark: {"tool":"tla","version":"1.8","id":"4e5f"} and a newline, for tla 1.8 under the id 4e5f.

**isPlainName**:
Whether every character of a name is one isNameChar allows. verus is plain; a name with a tab, a quote or é is not.

**isMarkId**:
Whether a string is an install's id: one or more characters isIdChar allows. 4e5f-6a is one; an empty string is not.

**isCommandWord**:
Whether a word names one of pdd-kit's five commands, tool, mcp, setup, uninstall and help, exactly as written: isCommandWord("uninstall") is true and isCommandWord("Uninstall") is false.

**roots/list**:
The MCP request the server sends the client to learn the folders it may search; the client answers with its roots.

**fence**:
The real paths of the folders the latest roots/list answer listed; every search of a client with roots stays inside them.

**HasLatestAnswer**:
The client's first answer to the newest roots/list request came while that request's 5-second wait still ran.

**AtMostOneResponse**:
No call ever has two responses written, and a call whose cancellation the server read before it finished has none.

**EveryCallAnswered**:
Every call the server read eventually has a response written, or its cancellation read before it finished.

**StartsWithLatestAnswer**:
A search that starts for a client with roots names a target in the latest answer, on a path the admitting check read as inside or missing inside, and runs with exactly that answer's folders.

**PathKinds**:
The seven ways a path check can read a path named in a folder: inside, missingInside, outside (through a link that leaves the folders), missingUnderOutsideLink, danglingToOutside, danglingToInside (through a link whose target doesn't exist) and loop. Only inside and missingInside have a real path in the folder.

**admKind**:
The way the check that admitted a call read its path.

**FenceFollowsLatestAnswer**:
The fence and the workspace change only at initialize, when a new roots/list request empties the fence, or to the latest answer's folders and one of them (or the start folder) as workspace.

**workspace**:
The folder relative paths resolve from: the first usable folder of the latest roots/list answer, or the folder the server started in.

**LatestWorkspaces**:
The workspaces the latest answer allows: its folders, or the start folder when it lists none.

**cancelRead**:
The server read the call's notifications/cancelled while it still tracked the call, before the call finished.

## Checking

**Invariant**:
A rule about what the code does that must hold in every case, checked by its **tests** and, where the tools allow, by a **formal spec** or **formal model**.
_Avoid_: property, guarantee, promise

**Test**:
One concrete example of an **invariant**, with real values, checked against a **formal spec**, a **formal model**, or the running app.
_Avoid_: SPOT

**Formal spec**:
The contract written on the code itself and proved against it.

**Formal model**:
A description of the code's behavior in a modeling language, checked in place of the code.

**TCB (Trusted Computing Base)**:
What the proofs assume without checking it: the pieces in the Trusted Computing Base section.
_Avoid_: assumptions list

## Relationships

- An **installed copy** has one **record**, and the **record** lists many paths.
- A **removal plan** puts each entry of the **installed copy** in exactly one of its two lists.
- A **tools folder** holds many **pinned tools**, each with at most one **tool mark**.
- A **unit** has at most one **subject** and gets one **backend**, or becomes a **trusted boundary**.
- An MCP client lists many **roots**; each ast_grep call searches inside them.

## Flagged ambiguities

- "proved" meant both the decision rule a **unit**'s core states and the command that uses it. Settled: a proof covers the rule; the command's use of it is a separate **invariant** its integration **tests** check.
- "first word" of pdd-kit's command line meant both the first argument and the first positional word. Settled: it is the first positional word after option parsing, so a leading --help is an option, not a command.
- "the same file" meant both equal bytes and an equal SHA-256. Settled: the **removal plan** compares SHA-256 digests, and SHA-256 is trusted to resist second preimages.

## Trusted Computing Base

**lsc's translation** *(assumed)*:
LemmaScript's lsc 0.6.6 turns each proved TypeScript function into Lean with node's meaning, on the inputs each rule states. Its numbers are integers, and its strings count Lean characters, not UTF-16 code units, so a rule's proof says nothing about text outside the Basic Multilingual Plane or a non-integer number unless the rule excludes it. → [`lsc.ts:17-26`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/lemmascript/lsc.ts#L17-L26)

**The command around each proved rule** *(assumed)*:
Each entrypoint calls its proved rule with the values it reads from the file system, the command line or the client, and acts on the answer; lsc refuses each entrypoint's own file, so integration tests check that use. → [`uninstall.ts:206-347`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L206-L347)

**Node's path functions** *(assumed)*:
path.relative, isAbsolute, dirname and parse(…).root return the text Node documents for the platform's separator. → [`server.ts:46-50`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L46-L50)

**realpath, lstat and readlink** *(assumed)*:
fs.realpath gives a path with no link in it, lstat tells a link from what it points to, and readlink gives a link's target. → [`installed-copy.ts:33-51`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/installed-copy.ts#L33-L51)

**SHA-256** *(assumed)*:
The removal plan compares SHA-256 digests; an equal digest stands for unchanged bytes because SHA-256 resists second preimages. → [`installed-copy.ts:24`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/installed-copy.ts#L24-L24)

**process.kill** *(assumed)*:
process.kill(-pid, signal) signals the process group pid through libuv's uv_kill, and the rule's bounds keep pid inside a signed 32-bit pid_t. → [`process-group.ts:60-65`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group.ts#L60-L65)


**resolveProjectRoot and git** *(assumed)*:
The project root a search or a plan check starts from is the folder git and the project's manifests name. → [`project-root.ts:14-44`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/project-root.ts#L14-L44)

**The napi conversion** *(assumed)*:
napi-rs passes ast_grep's offset, limit and the native result's numbers between TypeScript and Rust unchanged within u32. → [`ast-grep.ts:244-263`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep.ts#L244-L263)

**The native search's libraries** *(assumed)*:
dunce::canonicalize gives a file's real path, the ignore crate's walk lists each file under the paths once, and each tree-sitter grammar parses its language. → [`ast.rs:101-122`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L101-L122)



**sh reader (readShFrom)** *(assumed)*:
A POSIX shell removes quotes as readShFrom models it: single quotes keep every character, a backslash outside quotes keeps the next one except a newline, : is itself and "$PATH" is PATH's value. The tests check it against sh, dash and bash on every word they build that it reads: evidence on exercised words, not a proof that it equals a shell's parser. → [`shell-words.ts:23-41`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L23-L41)

**PowerShell reader (readPowershellFrom)** *(assumed)*:
PowerShell reads a single-quoted string as readPowershellFrom models it: ' ‘ ’ ‚ ‛ all quote, and two in a row are the second of them; a + b concatenates. The tests check it against PowerShell 7.5.4 here, and against pwsh on CI where it runs, on every expression they build: evidence on exercised expressions, not a proof that it equals PowerShell's parser. → [`shell-words.ts:75-96`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L75-L96)

**lsc-translation** *(assumed)*:
lsc 0.6.6 translates shell-words.ts faithfully into Lean. The Lean strings are lists of Unicode characters where JavaScript's are UTF-16 code units: the quoting copies every unit that isn't one of the five BMP quote characters, which are never surrogates, so it agrees on every string. The tests compare it with the previous quoting, lone surrogates included. → [`shell-words.ts:156-232`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/shell-words.ts#L156-L232)

**formatSessionEnvironment's variable lines** *(assumed)*:
session.ts writes export NAME= and $env:NAME = before each quoted value; the names are pdd-kit's own (VERUS_Z3_PATH), and the tool env tests run them. → [`session.ts:58-68`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/session.ts#L58-L68)

**validateSkip** *(assumed)*:
undefined becomes 0; a value that isn't a finite number is refused before the skip rule runs; Math.floor runs only after the rule takes the raw number. → [`ast-grep.ts:330-336`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep.ts#L330-L336)

**formatResult's limit guard** *(assumed)*:
The limit line is pushed exactly when the native result's limitReached is true, with shown = matches.length and total = totalMatches. → [`ast-grep.ts:496-496`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep.ts#L496-L496)

**native result (the bounds nextPageSkip_taken_by_skip_rule assumes)** *(assumed)*:
page() (packages/natives/kernel/src/paging.rs, proved with Verus) returns limitReached exactly when matches remain after the page, so skip + shown < total; total <= 4294967295 holds while the real count fits a u32, since ast.rs casts it with as u32. → [`ast.rs:250-257`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L250-L257)

**napi u32 offset** *(assumed)*:
A JS number from 0 to 4294967295 reaches the native offset: Option<u32> unchanged. → [`ast.rs:25-25`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L25-L25)

**lsc-translation and template rendering** *(assumed)*:
number is Lean Int (number-is-int), and `${n}` of an integer below 1e21 in size is Lean toString n; JS renders -0 as "0". → [`ast-grep-paging.ts:18-21`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/tools/ast-grep-paging.ts#L18-L21)

**ast_grep and the napi conversions** *(assumed)*:
napi passes options to search unchanged and returns search's result, or its error, as the promise. The offset arrives as a u32 and search widens it to usize; Rust's as u32 casts narrow the result's counts and byte offsets, which truncate above 4294967295 before napi sees them. → [`ast.rs:101-122`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L101-L122)

**search** *(assumed)*:
search reads each candidate file once, matches with ast-grep-core, sorts the matches by path, then byteStart, then byteEnd, counts the files with matches, and hands the sorted list to page. → [`ast.rs:152-260`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L152-L260)

**push_file with dunce::canonicalize and Path::starts_with** *(assumed)*:
canonicalize resolves every link in a path, and starts_with compares whole path components. → [`ast.rs:498-516`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/ast.rs#L498-L516)

**pre_process_pattern's collect into a String** *(assumed)*:
Collecting translate's characters into a String keeps them and their order. → [`language.rs:26-28`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/language.rs#L26-L28)

**The compiler** *(assumed)*:
CI builds the shipped module with its stable rustc, while Verus checked the kernel with rustc 1.100.0. The proved functions use only integer, slice and Vec operations that mean the same in both, and CI runs the kernel's tests with 1.100.0. → [`Cargo.toml:1-7`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/kernel/Cargo.toml#L1-L7)

**cap-std 4.0.3's handle-relative opens** *(assumed)*:
Each create_dir and open_dir_nofollow in enter and walk_existing, and each open_with in open_to_edit ([`contained.rs:116-129`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L116-L129)), contained_write_new ([`contained.rs:264-276`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L264-L276)) and contained_read ([`contained.rs:213-242`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L213-L242)), names one entry relative to a folder handle already open, and follows no link: a symbolic link, or on Windows a name-surrogate reparse point, is refused. contained-writes.test.ts tests links, a folder swapped during an edit, a swapped bound folder and a racing swapper. → [`contained.rs:62-78`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L62-L78)

**walk_to, the napi glue around the check** *(assumed)*:
walk_to ([`contained.rs:149-163`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L149-L163)), which a write and an edit use, and walk_existing ([`contained.rs:168-193`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L168-L193)), which containedRead and containedKind use, check the parts below the folder the walk already holds with first_not_one_name and cfg!(windows) before they make or open any of them, refuse with the part the check names, and then enter exactly those folders, in order, without following a link. containedKind reads the last part's kind with symlink_metadata and doesn't open the last part ([`contained.rs:196-211`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L196-L211)); containedRead opens it without following a link ([`contained.rs:213-242`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L213-L242)). cfg!(windows) is true exactly in the build for Windows. Two integration tests check the write preflight on six runners, and the lookups have tests of their own ([`contained-writes.test.ts:111-159`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/test/contained-writes.test.ts#L111-L159)). → [`contained.rs:149-161`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/natives/src/contained.rs#L149-L161)

**number-is-int** *(assumed)*:
lsc gives number Lean's unbounded Int. The caller passes only integers (typeof and Number.isInteger), and the rule's bounds also refuse NaN, which a node test pins. → [`process-group.ts:49-53`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group.ts#L49-L53)

**currentProcessGroupId** *(assumed)*:
On Linux it reads this process's group from /proc/self/stat (parseLinuxStatPgrp, tested). Off Linux or when the read fails it is undefined, and the rule then promises nothing about the own group. → [`process-group.ts:29-36`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group.ts#L29-L36)

**process.pid** *(assumed)*:
Node's PID of this process, an integer. → [`process-group.ts:49-53`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/process-group.ts#L49-L53)

**Buffer.toString("latin1")** *(assumed)*:
Reading bytes as latin1 gives one character per byte, of the same code, so a text of printable ASCII equals the bytes it came from character for character. A test checks all 256 bytes both ways. → [`install.ts:51-54`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/install.ts#L51-L54)

**randomUUID** *(assumed)*:
node's randomUUID returns lowercase hex and dashes, so the id an install writes is an install id. A test checks 1000 of them. → [`install.ts:229-229`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/install.ts#L229-L229)

**lsc 0.6.6's translation (lsc-translation)** *(assumed)*:
lsc turns the TypeScript into the Lean that is proved. The rule's answer doesn't depend on how JS and Lean count non-BMP text: any text, tool or version holding a character outside printable ASCII gets false in both, as the proof and a node test show. → [`tool-mark.ts:1-77`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/tool-mark.ts#L1-L77)

**the walk (contents)** *(assumed)*:
It gives each name once, the later of two that decode to the same text winning, skips the record file, reads every regular file when there is no record, makes only the copy's top-level .git a git entry, and never reads a pipe. readdirSync, lstatSync and readlinkSync are trusted. → [`installed-copy.ts:25-51`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/installed-copy.ts#L25-L51)

**readRecord and JSON** *(assumed)*:
The record holds only strings, as the installer writes it; readRecord checks only that files is an object. A non-string value for a regular file makes the walk throw a TypeError, exactly as the base code did; for any other kind it never equals a string, so the entry is kept. Follow-up: read a record with a non-string value as no record. → [`installed-copy.ts:59-67`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/installed-copy.ts#L59-L67)

**removeCopy's deletion** *(assumed)*:
It plans with copyPlan, then reads the record from disk again as before and decides each file with that second record: none means nothing is removed, a changed SHA-256 keeps the file (both as before), and a file the second record no longer lists is kept (base threw a TypeError there). Folders on a file's way must be folders, not links; removable is applied to what the file holds now just before unlinkSync; the record and emptied folders go last. That cleanup is outside the proved plan. → [`installed-copy.ts:112-135`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/installed-copy.ts#L112-L135)

**lsc 0.6.6 translation** *(assumed)*:
The core only compares and joins strings, with no length, index or slice, so UTF-16 code units and Lean's scalar values agree; readdir never yields a lone surrogate. → [`copy-plan.ts:1-99`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/copy-plan.ts#L1-L99)

**realPathAsStored** *(assumed)*:
It returns the path as the file system names it, with links resolved and no trailing separator but a root's, or throws. safeToRemove passes both the folder and the home folder through it, so the folder rule compares two real paths. → [`programs.ts:105-111`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/programs.ts#L105-L111)

**parse(target).root** *(assumed)*:
node:path's parse gives the root of target's own path: / on POSIX, the drive or UNC share root on Windows. The folder rule refuses exactly that string. → [`uninstall.ts:82-89`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L82-L89)

**the separator per platform** *(assumed)*:
safeToRemove passes \ on win32 and / elsewhere to the folder rule, as before. A real path on that platform uses that separator. → [`uninstall.ts:91-92`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L91-L92)

**readRegularFile and the latin1 decode** *(assumed)*:
readRegularFile returns the bytes of a regular file of its own, never through a link. Decoding as latin1 maps each byte b to the one character U+00bb, so the text equals markLine's printable-ASCII line exactly when the bytes are that line's bytes (tested over all 256 bytes). markedTool gives every tool and version to the rule, with no other check. → [`uninstall.ts:102-112`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L102-L112)

**pinnedToolHome's refusal and its mark** *(assumed)*:
pinnedToolHome, the core's install of a pinned tool, refuses a tool or version that isn't plain (printable ASCII without " or \) before it makes a folder or writes a mark, and marks a folder it installed with markLine(tool, version, randomUUID()) (line 229). The core's markLine and isMarkFor are the same text as this file's, which removal-rules.test.ts checks, and randomUUID gives lowercase hex and dashes. So the rule's 'the line an install writes' is the line the core's install writes, and a folder whose name isn't plain never has one. → [`install.ts:194-229`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/install.ts#L194-L229)

**the Verus install script's mark** *(assumed)*:
The install script verusInstallLines prints for Verus writes {"tool":"verus","version":"<version>","id":"<id>"} and a newline, with the pinned version and an id of od's lowercase hex, which is markLine's line for that tool, version and id. tests/tool-mark.test.ts checks that the script, the core's install and uninstall --purge take the same marks. → [`account.ts:2014-2020`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/verus/account.ts#L2014-L2020)

**path.join and path.sep** *(assumed)*:
The data folder and every path --purge removes are made by this host's path.join from a data folder and readdir names, so each path is the data folder, this host's separator and names with no separator, empty name or trailing separator in them. That establishes foldersBetween's requires; the folders between are split at path.sep. → [`uninstall.ts:319-323`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L319-L323)

**lstat and realFolder on each folder between** *(assumed)*:
The caller removes a path only when the data folder and every folder foldersBetween lists are real folders by lstat and the path is still the one listed. The proof covers which folders are listed, not the file system checks. → [`uninstall.ts:319-328`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/setup/src/uninstall.ts#L319-L328)

**parseArgs (node:util)** *(assumed)*:
Strict, with positionals allowed and boolean help (-h) and version (-v): positionals are the words that aren't options, in order, and an unknown option or a value given to --help or --version throws ERR_PARSE_ARGS_UNKNOWN_OPTION or ERR_PARSE_ARGS_INVALID_OPTION_VALUE, which cli.ts turns into its usage error. → [`cli.ts:89-101`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli.ts#L89-L101)

**parseCommandLine's adapters** *(assumed)*:
The tool, setup and uninstall routes are returned as the rule writes them, and parse goes to parseArgs. Help with no topic, which the rule writes with topic undefined, becomes { command: "help" }, the request's shape before the rule moved. → [`cli.ts:84-104`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli.ts#L84-L104)

**runCli and bin/pdd-kit.mjs** *(assumed)*:
runCli returns 2 for a usage error, and bin/pdd-kit.mjs sets process.exitCode to it. → [`cli.ts:110-122`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/cli.ts#L110-L122)

**path.relative and path.isAbsolute** *(assumed)*:
On two absolute paths of one platform, relative(from, to) is empty when they name the same folder, a path whose first segment is .. when to is outside from on the same root, absolute or parent-relative when they sit on different roots (a drive or UNC share), and to's segments below from otherwise. path.win32 folds case, so a Windows directory that is case-sensitive is compared case-insensitively; the filesystem's case semantics are assumed to match path.relative's. relative writes .. segments only at the start, as many as it takes to go up (../../x), and writes / on POSIX and \ on Windows, so the first segment, up to the first / or \, decides. → [`server.ts:47-50`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L47-L50)

**realpath and realPathOf** *(assumed)*:
realpath resolves every link of a path that exists. For a path that doesn't, realPathOf walks up with lstat to the nearest entry that exists, a link counting as one, reads that entry's real path, and appends the rest; when that real path can't be read (a dangling link, a loop, a folder it can't read), the path is refused. path.resolve collapses .. lexically first. This is the pure predicate at admission, not an I/O sandbox. → [`server.ts:85-108`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L85-L108)

**runAstGrep (the search)** *(assumed)*:
A search that starts ends: it returns or throws, also when aborted, and it searches only inside the roots it is given. The model's weak fairness on SearchEnds rests on the first; the second rests on the native search's own roots check and on the proved roots rule, insideFolder. → [`server.ts:245-246`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L245-L246)

**lstat, realpath, fileURLToPath, realPathOf and pathOutside** *(assumed)*:
Resolving the listed roots and the call's paths returns or fails. realPathOf gives a path's real path when it exists, its nearest existing entry's real path with the rest appended when it doesn't, and undefined through a link whose target doesn't exist or that loops; pathOutside refuses a path whose real path is undefined or outside every root (the roots rule it uses, insideFolder, is proved). The model abstracts a call's path to the folder it is named in and one of seven ways it resolves (PathKinds, RealPathOf), and containment to membership. The trace replay checks the seven ways against real links on Linux. → [`server.ts:86-116`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L86-L116)

**Node's event loop and readline** *(assumed)*:
Lines are read one at a time, in order, and a handler runs without interruption until its next await. Each model action is one such piece. → [`server.ts:333-339`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L333-L339)

**setTimeout (the 5-second wait)** *(assumed)*:
A timer that is set fires, unless its answer cleared it first (weak fairness on Expire). → [`server.ts:168-175`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L168-L175)

**output.write (stdout)** *(assumed)*:
"Writes" is the server's act; delivery and flushing are the transport's. Node drains stdout before the process exits. → [`server.ts:145-145`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/mcp/server.ts#L145-L145)

**The client** *(assumed)*:
It follows the MCP lifecycle: initialize before any other message, its own id for each call, cancellations only for its calls, and answers only to requests the server sent. Tool calls before initialize are outside the model. → [`McpRoots.tla:28-31`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/McpRoots.tla#L28-L31)

**The model's fidelity** *(assumed)*:
McpRoots is a translation of runMcpServer, tagged line by line, within the model's bounds on clients, requests and answers; the server's own steps and its 5-second timer are fair. The trace replay shows that the message traces of 127 recorded runs, the lines read and written, are traces of the model; it does not cover the folders handed to the native search, and it does not prove that every behavior of the code is one of the model's. → [`replay.mjs:1-3`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/models/tla/McpRoots/crosscheck/replay.mjs#L1-L3)

**choose's inputs** *(assumed)*:
The has-flags and strings choose passes are the plan's override, unitSetting's match, the first language setting whose key normalizes to the unit's language, and defaultBackend's id; a missing one passes false and "". The subject is unit.subject or "none". choose reads the unit's setting only with no plan backend, the unit's subject (once) only when neither the plan nor the unit's setting chose, passing "none" otherwise, and the language setting and default only when languageApplies holds (the default only when no language setting matched): the order the code before the rule read them in. Passing false and "" for an unread one leaves the route unchanged, which firstRoute's iff clauses imply and the node cross-check confirms on every input. → [`resolve.ts:122-130`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/resolve.ts#L122-L130)

**choose's wording and registered()** *(assumed)*:
choose maps each route.via to its chosenBy and why text, and registered() maps an id to the first registered backend with that id, throwing a BackendResolutionStop for an unregistered one. The language-default route uses defaultBackend's own object. → [`resolve.ts:135-145`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/resolve.ts#L135-L145)

**resolveBackend's loop** *(assumed)*:
Each answer is backend.supports(); the loop returns on ok, calls afterAnswer with support.ok, first, whether support.fallback is set and tried, and acts on the action: stop throws, trusted returns backend null, repeat throws, model and fallback ask the next backend. first is true only for the route's own backend, which matches the old object-identity test because registered ids are unique (registryProblems checks it) and every later backend's id is outside tried, which holds the first's. Aborts and registration failures are tested, not proved. → [`resolve.ts:194-219`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/resolve.ts#L194-L219)

**subjectRule and the subject tables** *(assumed)*:
subjectRule returns subjectModel's model ("" as undefined) and inPlaceFirst for a subject, and subjectBackends and inPlaceFirstSubjects are built from the same two functions. → [`registry-rules.ts:21-48`](https://github.com/githubnext/pdd-kit/blob/40629bac7852b0ae9b91051367c9e98edc057fb3/packages/core/src/backends/registry-rules.ts#L21-L48)

</details>
