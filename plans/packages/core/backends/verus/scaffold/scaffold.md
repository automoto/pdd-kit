Status: draft

# `pdd-kit tool verus scaffold` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Adds Verus's layout and vstd dependency to a Rust crate, in place, so its code can be specified and proved.
- **Entrypoints:**
  - `pdd-kit tool verus scaffold` → `scaffoldCrate`, `is_one_name`, `first_not_one_name`, `manifestPlan`, `tableStart`, `tableEnd`, `passes`, `trimmed`, `withDeclaration`: Adds Verus's layout and vstd dependency to a Rust crate, in place, so its code can be specified and proved.

[Module](__plan__.md) · [Research](../../../../../../research/packages/core/backends/verus/scaffold/scaffold.md) · [Proof strategy](../../../../../../research/packages/core/backends/verus/scaffold/scaffold.md#proof-strategy) · [Source](../../../../../../packages/core/src/backends/verus/scaffold.ts)

[PDD Kit scope and limits](../../../../../../research/verification-scope.md)

**Conditions and security:** Start with a Rust crate. Refuse a bad path component before creating anything below the bound folder.

Related operations: [`pdd-kit tool <backend> <tool>`](../../tool-cli/run-tool.md).

## Decisions

[Review: PDD Kit](../../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool verus scaffold` → [`scaffoldCrate`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold.ts#L129-L223), [`is_one_name`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L32-L35), `first_not_one_name`, `manifestPlan`, `tableStart`, `tableEnd`, `passes`, `trimmed`, `withDeclaration`

- **Description:** Adds Verus's layout and vstd dependency to a Rust crate, in place, so its code can be specified and proved.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`contained.rs:32-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L32-L35)

```rust
pub fn is_one_name(part: &str, windows: bool) -> (r: bool)
    ensures
        // The one-name rule accepts a name only when it is one entry of a folder: not empty, . or .., with no / or NUL, and on Windows with no \ or : and no . or space at its end
        r == names_one_entry(part.spec_bytes(), windows),
```

[`contained.rs:62-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L62-L68)

```rust
pub fn first_not_one_name(parts: &[String], windows: bool) -> (r: Option<usize>)
    ensures
        // A walk passes the check only when each of its parts names one entry of a folder
        r is None ==> forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A walk that fails the check is refused for its first part that doesn't name one entry of a folder
        r matches Some(at) ==> at < parts@.len() && !names_one_entry(encode_utf8(parts@[at as int]@), windows)
            && forall|i: int| 0 <= i < at ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
```

[`scaffold-rules.ts:308-315`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L308-L315)

```typescript
export function manifestPlan(hasVstd: boolean, verifyTrue: boolean, verifySet: boolean, workspaceLints: boolean, hasRustLints: boolean, mentionsRefute: boolean, setsUnexpectedCfgs: boolean): ManifestPlan {
  // The scaffold rule adds vstd, verify = true and the cfg lint only where each is missing, and only notes a verify or lint setting that is there already
  //@ ensures \result.addVstd === !hasVstd
  //@ ensures \result.addVerify === (!verifyTrue && !verifySet)
  //@ ensures \result.noteVerify === (!verifyTrue && verifySet)
  //@ ensures \result.noteWorkspaceLints === workspaceLints
  //@ ensures \result.addLint === (!workspaceLints && (!hasRustLints || (!mentionsRefute && !setsUnexpectedCfgs)))
  //@ ensures \result.noteUnexpectedCfgs === (!workspaceLints && hasRustLints && !mentionsRefute && setsUnexpectedCfgs)
```

[`scaffold-rules.ts:234-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L234-L237)

```typescript
export function tableStart(lines: string[], header: string): number {
  //@ type k nat
  // The table rule finds a table at the first line that is its header once trimmed
  //@ ensures \result === headerFrom(lines, header, 0)
```

[`scaffold-rules.ts:261-266`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L261-L266)

```typescript
export function tableEnd(lines: string[], start: number): number {
  //@ type start nat
  //@ type k nat
  //@ requires start < lines.length
  // The table rule ends a table at the next line whose first character other than white space is [, or at the end
  //@ ensures \result === tableEndFrom(lines, start + 1)
```

[`scaffold-rules.ts:219-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L219-L221)

```typescript
export function passes(line: string, test: LineTest, key: string, marks: string): boolean {
  // The line rule reads a key at the start of a line after white space, and a value after white space and =, as the manifest regular expressions read one line
  //@ ensures \result === lineHas(line, test, key, marks)
```

[`scaffold-rules.ts:210-212`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L210-L212)

```typescript
export function trimmed(line: string): string {
  // The trim rule takes off the white space at both ends of a line that JavaScript's trim takes off, and nothing else
  //@ ensures \result === trimmedOf(line)
```

[`scaffold-rules.ts:333-340`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L333-L340)

```typescript
export function withDeclaration(text: string, header: number, declaration: string): string {
  //@ type header nat
  //@ requires header <= text.length
  // The spec module rule puts the declaration first in a root with no header, and otherwise right after the line its doc comments and inner attributes end on, keeping the text around it
  //@ ensures header === 0 ==> \result === declaration + "\n" + text
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") < 0 ==> \result === text + "\n" + declaration + "\n"
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") >= 0 && text.slice(header + text.slice(header).indexOf("\n") + 1, header + text.slice(header).indexOf("\n") + 2) === "\n" ==> \result === text.slice(0, header + text.slice(header).indexOf("\n") + 1) + "\n" + declaration + text.slice(header + text.slice(header).indexOf("\n") + 1)
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") >= 0 && text.slice(header + text.slice(header).indexOf("\n") + 1, header + text.slice(header).indexOf("\n") + 2) !== "\n" ==> \result === text.slice(0, header + text.slice(header).indexOf("\n") + 1) + "\n" + declaration + "\n" + text.slice(header + text.slice(header).indexOf("\n") + 1)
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

[`contained.rs:32-35`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L32-L35)

```rust
pub fn is_one_name(part: &str, windows: bool) -> (r: bool)
    ensures
        // The one-name rule accepts a name only when it is one entry of a folder: not empty, . or .., with no / or NUL, and on Windows with no \ or : and no . or space at its end
        r == names_one_entry(part.spec_bytes(), windows),
```

[`contained.rs:13-17`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L13-L17)

```rust
/// A byte that no name of one folder entry may hold: `/` and NUL everywhere, and on Windows also `\` and `:`, which
/// names a stream of a file.
pub open spec fn refused_byte(byte: u8, windows: bool) -> bool {
    byte == 0x2f || byte == 0 || (windows && (byte == 0x5c || byte == 0x3a))
}
```

[`contained.rs:19-28`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L19-L28)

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

[`contained.rs:62-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L62-L68)

```rust
pub fn first_not_one_name(parts: &[String], windows: bool) -> (r: Option<usize>)
    ensures
        // A walk passes the check only when each of its parts names one entry of a folder
        r is None ==> forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        r matches Some(at) ==> at < parts@.len() && !names_one_entry(encode_utf8(parts@[at as int]@), windows)
            && forall|i: int| 0 <= i < at ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
```

[`contained.rs:19-28`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L19-L28)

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

[`contained.rs:62-68`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L62-L68)

```rust
pub fn first_not_one_name(parts: &[String], windows: bool) -> (r: Option<usize>)
    ensures
        r is None ==> forall|i: int| 0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A walk that fails the check is refused for its first part that doesn't name one entry of a folder
        r matches Some(at) ==> at < parts@.len() && !names_one_entry(encode_utf8(parts@[at as int]@), windows)
            && forall|i: int| 0 <= i < at ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
```

[`contained.rs:19-28`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/contained.rs#L19-L28)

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

<details>
<summary>The scaffold rule adds vstd, verify = true and the cfg lint only where each is missing, and only notes a verify or lint setting that is there already</summary>

```mermaid
flowchart LR
  V["no vstd in [dependencies]"] -->|"vstd"| ADD["added"]
  F["no verify in [package.metadata.verus]"] -->|"verify = true"| ADD
  L["no [lints.rust]"] -->|"the cfg lint"| ADD
  VF["verify = false"] --> NOTE["noted, never changed"]
  W["[lints] workspace = true"] --> NOTE
  U["[lints.rust] sets unexpected_cfgs"] --> NOTE
  M["[lints.rust] mentions pdd_refute"] --> KEEP["left as it is"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class ADD ok
  class NOTE wait
```

**Caption:** What scaffold does with each setting a manifest holds: vstd, verify = true and the cfg lint are added only where missing (green); a verify set to false, the workspace's lints or an unexpected_cfgs already there is only noted (yellow), and a [lints.rust] that mentions pdd_refute is left as it is. Value domain: keys, marks and headers are ASCII at every caller; white space is JavaScript's 25 \s characters; withDeclaration's header is counted in UTF-16 code units by its caller, so the proof's index differs on astral text before it, and Node's answer is tested; lone surrogates are tested in Node only (test/scaffold-rules-domain.test.ts). The committed test: [`scaffold-rules-domain.test.ts:1-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/scaffold-rules-domain.test.ts#L1-L147).

**Formal spec**

[`scaffold-rules.ts:308-315`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L308-L315)

```typescript
export function manifestPlan(hasVstd: boolean, verifyTrue: boolean, verifySet: boolean, workspaceLints: boolean, hasRustLints: boolean, mentionsRefute: boolean, setsUnexpectedCfgs: boolean): ManifestPlan {
  // The scaffold rule adds vstd, verify = true and the cfg lint only where each is missing, and only notes a verify or lint setting that is there already
  //@ ensures \result.addVstd === !hasVstd
  //@ ensures \result.addVerify === (!verifyTrue && !verifySet)
  //@ ensures \result.noteVerify === (!verifyTrue && verifySet)
  //@ ensures \result.noteWorkspaceLints === workspaceLints
  //@ ensures \result.addLint === (!workspaceLints && (!hasRustLints || (!mentionsRefute && !setsUnexpectedCfgs)))
  //@ ensures \result.noteUnexpectedCfgs === (!workspaceLints && hasRustLints && !mentionsRefute && setsUnexpectedCfgs)
```

**Tests**

<details>
<summary>Scenario: a manifest with none of the three gets all three</summary>

```gherkin
@test @proved @spotFreshManifest
Scenario: a manifest with none of the three gets all three
  Given nothing set
  When  the plan is made
  Then  vstd, verify = true and the lint are added, with no note
```

</details>

<details>
<summary>Scenario: a manifest set up already gets nothing</summary>

```gherkin
@test @proved @spotSetUpManifest
Scenario: a manifest set up already gets nothing
  Given vstd, verify = true and a [lints.rust] that mentions pdd_refute
  When  the plan is made
  Then  nothing is added or noted
```

</details>

<details>
<summary>Scenario: verify set to false is noted, never set</summary>

```gherkin
@test @proved @spotVerifyFalseNoted
Scenario: verify set to false is noted, never set
  Given verify set but not true
  When  the plan is made
  Then  it is noted, not added
```

</details>

<details>
<summary>Scenario: workspace lints get a note and no lint table</summary>

```gherkin
@test @proved @spotWorkspaceLintsNoted
Scenario: workspace lints get a note and no lint table
  Given [lints] workspace = true
  When  the plan is made
  Then  the workspace's lints are noted, no lint added
```

</details>

<details>
<summary>Scenario: an existing unexpected_cfgs is noted, never edited</summary>

```gherkin
@test @proved @spotUnexpectedCfgsNoted
Scenario: an existing unexpected_cfgs is noted, never edited
  Given [lints.rust] sets unexpected_cfgs without pdd_refute
  When  the plan is made
  Then  it is noted, no lint added
```

</details>

<details>
<summary>Scenario: a [lints.rust] with neither gets the lint</summary>

```gherkin
@test @proved @spotRustLintsWithoutCfgs
Scenario: a [lints.rust] with neither gets the lint
  Given [lints.rust] with no pdd_refute and no unexpected_cfgs
  When  the plan is made
  Then  the lint is added
```

</details>

<details>
<summary>Scenario: a [lints.rust] that mentions pdd_refute is left as it is</summary>

```gherkin
@test @proved @spotRefuteMentionedKept
Scenario: a [lints.rust] that mentions pdd_refute is left as it is
  Given [lints.rust] mentions pdd_refute and sets unexpected_cfgs
  When  the plan is made
  Then  nothing is added or noted for lints
```

</details>

<details>
<summary>Scenario: the workspace's lints come first</summary>

```gherkin
@test @proved @spotWorkspaceLintsFirst
Scenario: the workspace's lints come first
  Given workspace lints and a [lints.rust] setting unexpected_cfgs
  When  the plan is made
  Then  only the workspace's lints are noted
```

</details>

<details>
<summary>Scenario: verify set to false being overwritten doesn't prove</summary>

```gherkin
@test @refuted @refuteVerifyFalseOverwritten
Scenario: verify set to false being overwritten doesn't prove
  Given verify set but not true
  When  the plan is made
  Then  the claim that it isn't noted fails to prove
```

</details>

<details>
<summary>Scenario: workspace lints getting a lint table doesn't prove</summary>

```gherkin
@test @refuted @refuteWorkspaceLintsGetTable
Scenario: workspace lints getting a lint table doesn't prove
  Given [lints] workspace = true
  When  the plan is made
  Then  the claim fails to prove
```

</details>

<details>
<summary>Scenario: a set-up manifest being changed doesn't prove</summary>

```gherkin
@test @refuted @refuteSetUpManifestChanged
Scenario: a set-up manifest being changed doesn't prove
  Given everything set
  When  the plan is made
  Then  the claim fails to prove
```

</details>

<details>
<summary>Scenario: a mentioned pdd_refute being noted doesn't prove</summary>

```gherkin
@test @refuted @refuteMentionedRefuteNoted
Scenario: a mentioned pdd_refute being noted doesn't prove
  Given [lints.rust] mentions pdd_refute
  When  the plan is made
  Then  the claim fails to prove
```

</details>

<details>
<summary>Scenario: [lints.rust] being noted over the workspace's lints doesn't prove</summary>

```gherkin
@test @refuted @refuteRustLintsNotedOverWorkspace
Scenario: [lints.rust] being noted over the workspace's lints doesn't prove
  Given workspace lints and unexpected_cfgs
  When  the plan is made
  Then  the claim fails to prove
```

</details>

</details>

<details>
<summary>The table rule finds a table at the first line that is its header once trimmed</summary>

```mermaid
flowchart LR
  A["line 0: [package]"] -->|"not the header"| B["line 1: name = shop"]
  B -->|"not the header"| C["line 2: ' [dependencies] ', the header once trimmed"]
  C --> R["the table starts at 2"]
  C -.->|"never read"| D["line 4: [dependencies] again"]
  N["a manifest with only [package]"] --> M["-1: no table"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class R ok
```

**Caption:** The table rule reads the lines from the top and stops at the first that is [dependencies] once trimmed: here line 2, written ' [dependencies] ', which starts the table (green), so a second [dependencies] further down is never it; a manifest with only [package] gives -1. Value domain: keys, marks and headers are ASCII at every caller; white space is JavaScript's 25 \s characters; withDeclaration's header is counted in UTF-16 code units by its caller, so the proof's index differs on astral text before it, and Node's answer is tested; lone surrogates are tested in Node only (test/scaffold-rules-domain.test.ts). The committed test: [`scaffold-rules-domain.test.ts:1-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/scaffold-rules-domain.test.ts#L1-L147).

**Formal spec**

[`scaffold-rules.ts:234-237`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L234-L237)

```typescript
export function tableStart(lines: string[], header: string): number {
  //@ type k nat
  // The table rule finds a table at the first line that is its header once trimmed
  //@ ensures \result === headerFrom(lines, header, 0)
```

[`scaffold-rules.ts:141-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L141-L147)

```typescript
export function headerFrom(lines: string[], header: string, i: number): number {
  //@ type i nat
  //@ decreases lines.length - i
  if (i >= lines.length) return 0 - 1;
  if (trimmedOf(lines[i]!) === "[" + header + "]") return i;
  return headerFrom(lines, header, i + 1);
}
```

**Tests**

<details>
<summary>Scenario: the table starts at its indented header line</summary>

```gherkin
@test @proved @spotTableStart
Scenario: the table starts at its indented header line
  Given lines with " [dependencies] " at index 2
  When  the dependencies table is found
  Then  it starts at 2
```

</details>

<details>
<summary>Scenario: no such table gives -1</summary>

```gherkin
@test @proved @spotNoTable
Scenario: no such table gives -1
  Given a manifest with only [package]
  When  the dependencies table is found
  Then  it is -1
```

</details>

<details>
<summary>Scenario: with the header twice the table is the first</summary>

```gherkin
@test @proved @spotFirstOfTwoHeaders
Scenario: with the header twice the table is the first
  Given [dependencies] at 0 and 2
  When  the dependencies table is found
  Then  it starts at 0
```

</details>

<details>
<summary>Scenario: the indented header not being found doesn't prove</summary>

```gherkin
@test @refuted @refuteIndentedHeaderNotFound
Scenario: the indented header not being found doesn't prove
  Given " [dependencies] " at index 2
  When  the dependencies table is found
  Then  the claim of -1 fails to prove
```

</details>

<details>
<summary>Scenario: the second header being taken doesn't prove</summary>

```gherkin
@test @refuted @refuteSecondHeaderTaken
Scenario: the second header being taken doesn't prove
  Given [dependencies] at 0 and 2
  When  the dependencies table is found
  Then  the claim of 2 fails to prove
```

</details>

</details>

<details>
<summary>The table rule ends a table at the next line whose first character other than white space is [, or at the end</summary>

```mermaid
flowchart LR
  A["line 0: [dependencies]"] --> B["line 1: vstd = ..."]
  B --> C["line 2: '  [lints]', first character other than white space: ["]
  C --> R["the table ends at 2"]
  E["[dependencies] and one line, nothing after"] --> R2["it ends at 2, the number of lines"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class R,R2 ok
```

**Caption:** The table rule ends [dependencies] at the next line that opens a table, even one indented as '  [lints]': here line 2 (green). A table with nothing after it ends at the end, 2 for a manifest of two lines. Value domain: keys, marks and headers are ASCII at every caller; white space is JavaScript's 25 \s characters; withDeclaration's header is counted in UTF-16 code units by its caller, so the proof's index differs on astral text before it, and Node's answer is tested; lone surrogates are tested in Node only (test/scaffold-rules-domain.test.ts). The committed test: [`scaffold-rules-domain.test.ts:1-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/scaffold-rules-domain.test.ts#L1-L147).

**Formal spec**

[`scaffold-rules.ts:261-266`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L261-L266)

```typescript
export function tableEnd(lines: string[], start: number): number {
  //@ type start nat
  //@ type k nat
  //@ requires start < lines.length
  // The table rule ends a table at the next line whose first character other than white space is [, or at the end
  //@ ensures \result === tableEndFrom(lines, start + 1)
```

[`scaffold-rules.ts:151-158`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L151-L158)

```typescript
export function tableEndFrom(lines: string[], i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases lines.length - i
  if (i >= lines.length) return lines.length;
  if (opensTable(lines[i]!)) return i;
  return tableEndFrom(lines, i + 1);
}
```

**Tests**

<details>
<summary>Scenario: a table ends at the next indented header</summary>

```gherkin
@test @proved @spotTableEnd
Scenario: a table ends at the next indented header
  Given [dependencies], a line, "  [lints]"
  When  the end is found
  Then  it is 2
```

</details>

<details>
<summary>Scenario: the last table ends at the end</summary>

```gherkin
@test @proved @spotLastTableEnd
Scenario: the last table ends at the end
  Given [dependencies] and one line
  When  the end is found
  Then  it is 2
```

</details>

<details>
<summary>Scenario: the table running to the end doesn't prove</summary>

```gherkin
@test @refuted @refuteTableEndsAtManifestEnd
Scenario: the table running to the end doesn't prove
  Given an indented [lints] at 2
  When  the end is found
  Then  the claim of 4 fails to prove
```

</details>

</details>

<details>
<summary>The line rule reads a key at the start of a line after white space, and a value after white space and =, as the manifest regular expressions read one line</summary>

```mermaid
flowchart LR
  A["'  vstd = {...}'"] --> Y["sets vstd"]
  B["'vstd.workspace = true'"] --> Y
  C["'vstdx = ...'"] --> N["doesn't set vstd"]
  D["'#35; vstd = ...'"] --> N
  E["'verify = true', then a tab"] --> T["verify = true on the whole line"]
  F["'verify = true #35; on'"] --> NT["not on the whole line"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  classDef bad fill:#f8d7da,stroke:#c62828
  classDef wait fill:#fff3cd,stroke:#b8860b
  class Y,T ok
  class N,NT bad
```

**Caption:** How the line rule reads one manifest line, as the regular expressions it replaces did: '  vstd = {...}' and 'vstd.workspace = true' set vstd (green), but the longer key vstdx and a commented-out line don't (red); 'verify = true' counts on the whole line with only white space after it, so a trailing comment stops it. Value domain: keys, marks and headers are ASCII at every caller; white space is JavaScript's 25 \s characters; withDeclaration's header is counted in UTF-16 code units by its caller, so the proof's index differs on astral text before it, and Node's answer is tested; lone surrogates are tested in Node only (test/scaffold-rules-domain.test.ts). The committed test: [`scaffold-rules-domain.test.ts:1-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/scaffold-rules-domain.test.ts#L1-L147).

**Formal spec**

[`scaffold-rules.ts:219-221`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L219-L221)

```typescript
export function passes(line: string, test: LineTest, key: string, marks: string): boolean {
  // The line rule reads a key at the start of a line after white space, and a value after white space and =, as the manifest regular expressions read one line
  //@ ensures \result === lineHas(line, test, key, marks)
```

[`scaffold-rules.ts:283-287`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L283-L287)

```typescript
export function anyLine(lines: string[], start: number, stop: number, test: LineTest, key: string, marks: string): boolean {
  //@ type start nat
  //@ type stop nat
  //@ type k nat
  //@ ensures \result === anyLineFrom(lines, start, stop, test, key, marks)
```

[`scaffold-rules.ts:125-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L125-L130)

```typescript
export function lineHas(line: string, test: LineTest, key: string, marks: string): boolean {
  if (test === "sets") return setsKey(line, key, marks);
  if (test === "true") return setsTrue(line, key, false);
  if (test === "trueLine") return setsTrue(line, key, true);
  return line.indexOf(key) >= 0;
}
```

[`scaffold-rules.ts:101-106`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L101-L106)

```typescript
export function setsKey(line: string, key: string, marks: string): boolean {
  const first = spaceEnd(line, 0);
  if (line.slice(first, first + key.length) !== key) return false;
  const after = spaceEnd(line, first + key.length);
  return after < line.length && marks.indexOf(line.slice(after, after + 1)) >= 0;
}
```

[`scaffold-rules.ts:113-121`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L113-L121)

```typescript
export function setsTrue(line: string, key: string, wholeLine: boolean): boolean {
  const first = spaceEnd(line, 0);
  if (line.slice(first, first + key.length) !== key) return false;
  const equals = spaceEnd(line, first + key.length);
  if (line.slice(equals, equals + 1) !== "=") return false;
  const value = spaceEnd(line, equals + 1);
  if (line.slice(value, value + 4) !== "true") return false;
  return !wholeLine || spaceEnd(line, value + 4) === line.length;
}
```

**Tests**

<details>
<summary>Scenario: vstd set with = or a dotted key</summary>

```gherkin
@test @proved @spotVstdSet
Scenario: vstd set with = or a dotted key
  Given "  vstd = {...}" and "vstd.workspace = true"
  When  each is tested for vstd
  Then  both set it
```

</details>

<details>
<summary>Scenario: a longer key, a comment and a bare key don't set vstd</summary>

```gherkin
@test @proved @spotVstdNotSet
Scenario: a longer key, a comment and a bare key don't set vstd
  Given "vstdx = ...", "# vstd = ...", "vstd"
  When  each is tested for vstd
  Then  none sets it
```

</details>

<details>
<summary>Scenario: verify = true counts with white space after it only</summary>

```gherkin
@test @proved @spotVerifyTrue
Scenario: verify = true counts with white space after it only
  Given "verify = true \t", "verify = true # on", "verify = false"
  When  each is tested for verify = true on the whole line
  Then  only the first counts
```

</details>

<details>
<summary>Scenario: workspace = true counts with a comment after it</summary>

```gherkin
@test @proved @spotWorkspaceTrue
Scenario: workspace = true counts with a comment after it
  Given "workspace = true # inherit"
  When  it is tested for workspace = true
  Then  it counts
```

</details>

<details>
<summary>Scenario: pdd_refute anywhere in a line</summary>

```gherkin
@test @proved @spotMentionsRefute
Scenario: pdd_refute anywhere in a line
  Given a check-cfg line with pdd_refute
  When  it is tested for pdd_refute
  Then  it holds it
```

</details>

<details>
<summary>Scenario: vstd inside the dependencies table, none after</summary>

```gherkin
@test @proved @spotVstdInTable
Scenario: vstd inside the dependencies table, none after
  Given a dependencies table with vstd, then [lints]
  When  ranges are searched
  Then  vstd in 1..2, none in 2..4
```

</details>

<details>
<summary>Scenario: a match just past the range isn't read</summary>

```gherkin
@test @proved @spotLineAtEndNotRead
Scenario: a match just past the range isn't read
  Given vstd at index 2
  When  the range 1..2 is searched
  Then  no line sets vstd
```

</details>

<details>
<summary>Scenario: a longer key setting vstd doesn't prove</summary>

```gherkin
@test @refuted @refuteLongerKeySetsVstd
Scenario: a longer key setting vstd doesn't prove
  Given "vstdx = ..."
  When  it is tested
  Then  the claim fails to prove
```

</details>

<details>
<summary>Scenario: verify = true with a comment counting doesn't prove</summary>

```gherkin
@test @refuted @refuteCommentedVerifyTrue
Scenario: verify = true with a comment counting doesn't prove
  Given "verify = true # on"
  When  it is tested
  Then  the claim fails to prove
```

</details>

<details>
<summary>Scenario: a match past the range being read doesn't prove</summary>

```gherkin
@test @refuted @refuteLineAtEndRead
Scenario: a match past the range being read doesn't prove
  Given vstd at index 2
  When  the range 1..2 is searched
  Then  the claim fails to prove
```

</details>

</details>

<details>
<summary>The trim rule takes off the white space at both ends of a line that JavaScript's trim takes off, and nothing else</summary>

```mermaid
flowchart LR
  A["tab, space, [lints], space, no-break space"] -->|"trimmed"| B["[lints]"]
  C["two spaces, a tab, a space"] -->|"trimmed"| D["the empty string"]
```

**Caption:** The trim rule takes off what JavaScript's trim does at both ends: a tab, spaces and the no-break space U+00A0 around [lints] leave [lints], and a line of only white space leaves the empty string. Value domain: keys, marks and headers are ASCII at every caller; white space is JavaScript's 25 \s characters; withDeclaration's header is counted in UTF-16 code units by its caller, so the proof's index differs on astral text before it, and Node's answer is tested; lone surrogates are tested in Node only (test/scaffold-rules-domain.test.ts). The committed test: [`scaffold-rules-domain.test.ts:1-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/scaffold-rules-domain.test.ts#L1-L147).

**Formal spec**

[`scaffold-rules.ts:210-212`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L210-L212)

```typescript
export function trimmed(line: string): string {
  // The trim rule takes off the white space at both ends of a line that JavaScript's trim takes off, and nothing else
  //@ ensures \result === trimmedOf(line)
```

[`scaffold-rules.ts:93-97`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L93-L97)

```typescript
export function trimmedOf(line: string): string {
  const start = spaceEnd(line, 0);
  const stop = spaceStart(line, line.length);
  return start < stop ? line.slice(start, stop) : "";
}
```

[`scaffold-rules.ts:71-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L71-L78)

```typescript
export function spaceEnd(text: string, i: number): number {
  //@ type \result nat
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return i;
  if (isSpace(text.slice(i, i + 1))) return spaceEnd(text, i + 1);
  return i;
}
```

[`scaffold-rules.ts:82-89`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L82-L89)

```typescript
export function spaceStart(text: string, j: number): number {
  //@ type \result nat
  //@ type j nat
  //@ decreases j
  if (j === 0) return 0;
  if (isSpace(text.slice(j - 1, j))) return spaceStart(text, j - 1);
  return j;
}
```

**Tests**

<details>
<summary>Scenario: tabs and a no-break space are trimmed</summary>

```gherkin
@test @proved @spotTrimmedHeader
Scenario: tabs and a no-break space are trimmed
  Given "\t [lints] \u00a0"
  When  it is trimmed
  Then  it is "[lints]"
```

</details>

<details>
<summary>Scenario: white space trims to nothing</summary>

```gherkin
@test @proved @spotTrimmedBlank
Scenario: white space trims to nothing
  Given "  \t "
  When  it is trimmed
  Then  it is ""
```

</details>

<details>
<summary>Scenario: a trailing space kept doesn't prove</summary>

```gherkin
@test @refuted @refuteTrailingSpaceKept
Scenario: a trailing space kept doesn't prove
  Given "\t [lints] \u00a0"
  When  it is trimmed
  Then  the claim of "[lints] " fails to prove
```

</details>

</details>

<details>
<summary>The spec module rule puts the declaration first in a root with no header, and otherwise right after the line its doc comments and inner attributes end on, keeping the text around it</summary>

```mermaid
flowchart LR
  subgraph Before["Before: the header ends at 30"]
    B1["//! Shop."] --> B2["#35;![allow(dead_code)]"] --> B3["pub mod handlers;"]
  end
  subgraph After["After"]
    A1["//! Shop."] --> A2["#35;![allow(dead_code)]"] --> A3["a blank line"] --> A4["#35;[cfg(verus_only)] mod verus_specs;"] --> A5["a blank line"] --> A6["pub mod handlers;"]
  end
  classDef ok fill:#d4edda,stroke:#2e7d32
  class A4 ok
```

**Caption:** A root whose header, a doc comment and an inner attribute, ends at 30 gets the spec module declaration (green) right after the attribute's line, with a blank line before and after it and the rest kept. A root with no header gets it first, and one that is all header gets it at the end. Value domain: keys, marks and headers are ASCII at every caller; white space is JavaScript's 25 \s characters; withDeclaration's header is counted in UTF-16 code units by its caller, so the proof's index differs on astral text before it, and Node's answer is tested; lone surrogates are tested in Node only (test/scaffold-rules-domain.test.ts). The committed test: [`scaffold-rules-domain.test.ts:1-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/scaffold-rules-domain.test.ts#L1-L147).

**Formal spec**

[`scaffold-rules.ts:333-340`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/scaffold-rules.ts#L333-L340)

```typescript
export function withDeclaration(text: string, header: number, declaration: string): string {
  //@ type header nat
  //@ requires header <= text.length
  // The spec module rule puts the declaration first in a root with no header, and otherwise right after the line its doc comments and inner attributes end on, keeping the text around it
  //@ ensures header === 0 ==> \result === declaration + "\n" + text
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") < 0 ==> \result === text + "\n" + declaration + "\n"
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") >= 0 && text.slice(header + text.slice(header).indexOf("\n") + 1, header + text.slice(header).indexOf("\n") + 2) === "\n" ==> \result === text.slice(0, header + text.slice(header).indexOf("\n") + 1) + "\n" + declaration + text.slice(header + text.slice(header).indexOf("\n") + 1)
  //@ ensures header !== 0 && text.slice(header).indexOf("\n") >= 0 && text.slice(header + text.slice(header).indexOf("\n") + 1, header + text.slice(header).indexOf("\n") + 2) !== "\n" ==> \result === text.slice(0, header + text.slice(header).indexOf("\n") + 1) + "\n" + declaration + "\n" + text.slice(header + text.slice(header).indexOf("\n") + 1)
```

**Tests**

<details>
<summary>Scenario: no header puts the declaration first</summary>

```gherkin
@test @proved @spotNoHeader
Scenario: no header puts the declaration first
  Given "pub mod handlers;\n" and header 0
  When  the declaration is placed
  Then  it comes first with a blank line after
```

</details>

<details>
<summary>Scenario: the declaration goes after the inner attribute's line</summary>

```gherkin
@test @proved @spotAfterAttribute
Scenario: the declaration goes after the inner attribute's line
  Given a doc comment and #![allow(dead_code)], header 30
  When  the declaration is placed
  Then  it follows the attribute's line with blank lines around
```

</details>

<details>
<summary>Scenario: a blank line after the header isn't doubled</summary>

```gherkin
@test @proved @spotBlankLineKept
Scenario: a blank line after the header isn't doubled
  Given "//! Shop.\n\npub mod handlers;\n", header 9
  When  the declaration is placed
  Then  one blank line before it
```

</details>

<details>
<summary>Scenario: a root that is all header gets it at the end</summary>

```gherkin
@test @proved @spotHeaderOnly
Scenario: a root that is all header gets it at the end
  Given "#![no_std]", header 10
  When  the declaration is placed
  Then  it is appended
```

</details>

<details>
<summary>Scenario: the declaration before the attribute doesn't prove</summary>

```gherkin
@test @refuted @refuteDeclarationBeforeAttribute
Scenario: the declaration before the attribute doesn't prove
  Given the attribute root, header 30
  When  the declaration is placed
  Then  the claim fails to prove
```

</details>

<details>
<summary>Scenario: a doubled blank line doesn't prove</summary>

```gherkin
@test @refuted @refuteBlankLineDoubled
Scenario: a doubled blank line doesn't prove
  Given "//! Shop.\n\npub mod handlers;\n", header 9
  When  the declaration is placed
  Then  the claim fails to prove
```

</details>

</details>

<details>
<summary>scaffold sets a crate up in place, adding only what is missing</summary>

```mermaid
flowchart LR
  S["pdd-kit tool verus scaffold --crate shop"] --> M["Cargo.toml: vstd, verify = true and the cfg lint, each only if missing"]
  S --> R["src/lib.rs: the verus_specs declaration after its header"]
  S --> K["the rest of the crate, left as it is"]
  classDef ok fill:#d4edda,stroke:#2e7d32
  class M,R ok
```

**Caption:** What scaffold changes in a crate set up in place, as the integration tests check on real crates and 3,000 generated manifests: only the missing manifest settings and the spec module declaration are added (green), and everything else in the crate stays as it was.

**Tests**

<details>
<summary>Scenario: verus-in-place.test.ts's scaffold, manifest and spec-module tests (31 pass, 17 skipped without Verus)</summary>

```gherkin
@integration @passed
Scenario: verus-in-place.test.ts's scaffold, manifest and spec-module tests (31 pass, 17 skipped without Verus)
  Given crates and roots in the test's temporary folders
  When  manifestInPlace, rootWithSpecModule and scaffoldCrate run
  Then  the tests' assertions hold
```

</details>

<details>
<summary>Scenario: scaffold-rules-domain.test.ts: manifestInPlace against the old code on 3,000 generated manifests, LS/PS in strings and comments, astral roots</summary>

```gherkin
@integration @passed
Scenario: scaffold-rules-domain.test.ts: manifestInPlace against the old code on 3,000 generated manifests, LS/PS in strings and comments, astral roots
  Given generated manifests and roots
  When  the rules and the old regular expressions read them
  Then  they agree, but for the approved LS/PS reading
```

</details>

</details>

# Glossary

[Glossary](../../../../../glossary.md)
