Status: draft

# `containedEdit` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Edits a file below a bound folder through the folder handles a walk opens, one name at a time, never through a link.
- **Entrypoints:**
  - `containedEdit` → `contained_edit`, `walk_to`, `walk_existing`, `absent`, `is_link`, `write_refused`, `open_to_edit`: Edits a file below a bound folder through the folder handles a walk opens, one name at a time, never through a link.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/contained/contained-edit.md) · [Proof strategy](../../../../research/packages/natives/contained/contained-edit.md#proof-strategy) · [Source](../../../../packages/natives/src/contained.rs)

[PDD Kit scope and limits](../../../../research/verification-scope.md)

**Conditions and security:** Start with an open folder handle and individual names. A link on the walk does not authorize an edit outside that folder.

## Decisions

[Review: PDD Kit](../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `containedEdit` → [`contained_edit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/contained.rs#L1550-L1573), [`walk_to`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L188-L204), `walk_existing`, `absent`, `is_link`, `write_refused`, `open_to_edit`

- **Description:** Edits a file below a bound folder through the folder handles a walk opens, one name at a time, never through a link.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`walk.rs:188-204`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L188-L204)

```rust
pub fn walk_to<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], create: bool, windows: bool) -> (r: Result<
    Vec<S::Dir>,
    WalkFail<S::Fail>,
>)
    ensures
        // A walk opens nothing unless every part is one name in a folder
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a walk that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // Each folder a walk enters is opened by its name in the folder before it, and none through a link
        r matches Ok(folders) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
        // Note: a walk that doesn't create makes nothing.
        !create ==> final(system).made() == old(system).made(),
```

[`walk.rs:264-279`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L264-L279)

```rust
pub fn walk_existing<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], windows: bool) -> (r: Result<
    Option<Vec<S::Dir>>,
    WalkFail<S::Fail>,
>)
    ensures
        // Note: a lookup opens nothing unless every part is one name in a folder.
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a lookup that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A lookup's walk makes nothing, and each folder it enters is opened by its name in the folder before it, none through a link
        final(system).made() == old(system).made(),
        r matches Ok(Some(folders)) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
```

[`walk.rs:115-124`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L115-L124)

```rust
pub fn absent<F>(found: &Result<Option<Kind>, F>) -> (r: Absent)
    ensures
        // A part a lookup can't open is missing when nothing, a file or another kind is there, a link refused when a link is, and a failure otherwise
        r == match found {
            Ok(None) => Absent::Missing,
            Ok(Some(Kind::File)) => Absent::Missing,
            Ok(Some(Kind::Other)) => Absent::Missing,
            Ok(Some(Kind::Link)) => Absent::Link,
            _ => Absent::Failure,
        },
```

[`walk.rs:136-139`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L136-L139)

```rust
pub fn is_link<F>(found: &Result<Option<Kind>, F>) -> (r: bool)
    ensures
        // A write that can't open a part is refused as reached through a link only when a link is at its name
        r == (found matches Ok(Some(Kind::Link))),
```

[`walk.rs:163-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L163-L170)

```rust
pub fn write_refused(error: WriteError, code: Option<i32>, windows: bool) -> (r: Option<Refusal>)
    ensures
        // A write the system refuses is EROFS on a read-only volume, EPERM on Windows or for errno 1, EACCES for another denial, and any other error isn't a refusal
        r == match error {
            WriteError::ReadOnly => Some(Refusal::Erofs),
            WriteError::Denied => if windows || code == Some(1i32) { Some(Refusal::Eperm) } else { Some(Refusal::Eacces) },
            WriteError::Other => None::<Refusal>,
        },
```

[`walk.rs:344-353`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L344-L353)

```rust
pub fn open_to_edit<S: FolderSystem>(system: &mut S, at: &S::Dir, name: &str, windows: bool) -> (r: Result<
    (S::File, Option<(Refusal, S::Fail)>),
    EditFail<S::Fail>,
>)
    ensures
        // An edit's file is opened to write, or only to read with the refusal that says why
        r matches Ok((file, refused)) ==> (refused is None ==> S::opened_as(&file) is ReadWrite) && (refused is Some
            ==> S::opened_as(&file) is Read),
        // Note: an edit makes no folder.
        final(system).made() == old(system).made(),
```

</details>

### Invariants

<details>
<summary>A walk opens nothing unless every part is one name in a folder</summary>

```mermaid
flowchart LR
  A["parts"] --> B{"each one name?"}
  B -- no --> R["refused: nothing opened"]
  B -- yes --> W["walk"]
```

**Caption:** No write or lookup below a bound folder ever opens a path a name like .. or a/b could redirect.

**Formal spec**

[`walk.rs:188-204`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L188-L204)

```rust
pub fn walk_to<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], create: bool, windows: bool) -> (r: Result<
    Vec<S::Dir>,
    WalkFail<S::Fail>,
>)
    ensures
        // A walk opens nothing unless every part is one name in a folder
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a walk that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        r matches Ok(folders) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
        // Note: a walk that doesn't create makes nothing.
        !create ==> final(system).made() == old(system).made(),
```

**Tests**

<details>
<summary>Scenario: a part naming a parent is refused first</summary>

```gherkin
@test @proved @spot_refused_before_opening
Scenario: a part naming a parent is refused first
  Given a walk to a/../c.txt
  When  the walk is made
  Then  the file system is never touched
```

</details>

<details>
<summary>Scenario: a refused walk never touches the file system</summary>

```gherkin
@test @refuted @refute_refused_walk_touches
Scenario: a refused walk never touches the file system
  Given the same walk
  When  a proof claims the file system was touched
  Then  Verus rejects the claim
```

</details>

<details>
<summary>Scenario: a first part naming a parent, or no part, is refused first</summary>

```gherkin
@test @proved @spot_first_or_no_part_refused
Scenario: a first part naming a parent, or no part, is refused first
  Given walks and lookups to ../c.txt and to nothing
  When  each is made
  Then  the file system is never touched
```

</details>

</details>

<details>
<summary>Each folder a walk enters is opened by its name in the folder before it, and none through a link</summary>

```mermaid
flowchart LR
  R["bound folder"] --> A["a, opened in it"] --> B["b, opened in a"] --> F["c.txt, in b"]
```

**Caption:** A folder swapped for a link can't redirect a write: each part is opened in the handle of the one before it, never through a link.

**Formal spec**

[`walk.rs:188-204`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L188-L204)

```rust
pub fn walk_to<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], create: bool, windows: bool) -> (r: Result<
    Vec<S::Dir>,
    WalkFail<S::Fail>,
>)
    ensures
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a walk that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // Each folder a walk enters is opened by its name in the folder before it, and none through a link
        r matches Ok(folders) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
        // Note: a walk that doesn't create makes nothing.
        !create ==> final(system).made() == old(system).made(),
```

[`walk.rs:37-95`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L37-L95)

```rust
pub trait FolderSystem {
    /// A handle of an open folder.
    type Dir;
    /// A handle of an open file.
    type File;
    /// An error the system gave.
    type Fail;

    /// How the file `file` is a handle of was opened.
    spec fn opened_as(file: &Self::File) -> Access;

    /// The names by which the folder `dir` is a handle of was opened below the bound folder, each in the folder before it:
    /// empty for the bound folder.
    spec fn reached_by(dir: &Self::Dir) -> Seq<Seq<char>>;

    /// Whether a link was followed on the way to the folder `dir` is a handle of, the bound folder's own path included.
    spec fn through_link(dir: &Self::Dir) -> bool;

    /// How many folders this system has made.
    spec fn made(&self) -> nat;

    /// Whether this system has had a call.
    spec fn touched(&self) -> bool;

    /// open_folder of `part` in the folder `at`, made first when `create` and nothing is there, without following a link
    /// at the name: the folder's handle, or the system's error.
    fn open_folder(&mut self, at: &Self::Dir, part: &str, create: bool) -> (r: Result<Self::Dir, Self::Fail>)
        ensures
            // Note: A folder opened by its name in a folder is reached by that name, through no link the folder before it wasn't reached through.
            r matches Ok(dir) ==> Self::reached_by(&dir) == Self::reached_by(at).push(part@) && Self::through_link(&dir)
                == Self::through_link(at),
            // Note: Without create, nothing is made.
            !create ==> final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// open_file of `name` in the folder `at` as `access` says, without following a link at the name: the file's handle,
    /// or the system's error with what kind of error it is for a write and its raw code.
    fn open_file(&mut self, at: &Self::Dir, name: &str, access: Access) -> (r: Result<Self::File, (Self::Fail, WriteError, Option<i32>)>)
        ensures
            // Note: A file is opened as it was asked to be.
            r matches Ok(file) ==> Self::opened_as(&file) == access,
            // Note: Opening a file makes no folder.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// kind_at of `part` in the folder `at`, looked up as itself: what is there, nothing when nothing is, or the system's
    /// error.
    fn kind_at(&mut self, at: &Self::Dir, part: &str) -> (r: Result<Option<Kind>, Self::Fail>)
        ensures
            // Note: A lookup makes nothing.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a write's walk enters each folder by its name</summary>

```gherkin
@test @proved @spot_write_walk_enters_each_folder
Scenario: a write's walk enters each folder by its name
  Given a walk to a/b/c.txt that doesn't create
  When  the walk is made
  Then  it enters a and then b, through no link, and makes nothing
```

</details>

<details>
<summary>Scenario: a write's walk never enters a folder through a link</summary>

```gherkin
@test @refuted @refute_write_walk_through_link
Scenario: a write's walk never enters a folder through a link
  Given the same walk
  When  a proof claims b was reached through a link
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A lookup's walk makes nothing, and each folder it enters is opened by its name in the folder before it, none through a link</summary>

```mermaid
flowchart LR
  R["bound folder"] --> A["a"] --> B["b"]
  A -.missing.-> N["nothing: none made"]
```

**Caption:** Looking a name up below a bound folder never makes a folder, and sees what a write there would reach.

**Formal spec**

[`walk.rs:264-279`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L264-L279)

```rust
pub fn walk_existing<S: FolderSystem>(system: &mut S, root: &S::Dir, parts: &[String], windows: bool) -> (r: Result<
    Option<Vec<S::Dir>>,
    WalkFail<S::Fail>,
>)
    ensures
        // Note: a lookup opens nothing unless every part is one name in a folder.
        (r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> final(system).touched() == old(system).touched(),
        // Note: a lookup that goes on past the names had a name, and every part is one name in a folder.
        !(r matches Err(WalkFail::NoName) || r matches Err(WalkFail::NotOneName(_))) ==> parts@.len() > 0 && forall|i: int|
            0 <= i < parts@.len() ==> names_one_entry(encode_utf8(#[trigger] parts@[i]@), windows),
        // A lookup's walk makes nothing, and each folder it enters is opened by its name in the folder before it, none through a link
        final(system).made() == old(system).made(),
        r matches Ok(Some(folders)) ==> folders@.len() + 1 == parts@.len() && forall|i: int|
            0 <= i < folders@.len() ==> S::reached_by(&#[trigger] folders@[i]) == S::reached_by(root) + parts@.subrange(0, i + 1).map_values(
                |part: String| part@,
            ) && S::through_link(&folders@[i]) == S::through_link(root),
```

[`walk.rs:37-95`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L37-L95)

```rust
pub trait FolderSystem {
    /// A handle of an open folder.
    type Dir;
    /// A handle of an open file.
    type File;
    /// An error the system gave.
    type Fail;

    /// How the file `file` is a handle of was opened.
    spec fn opened_as(file: &Self::File) -> Access;

    /// The names by which the folder `dir` is a handle of was opened below the bound folder, each in the folder before it:
    /// empty for the bound folder.
    spec fn reached_by(dir: &Self::Dir) -> Seq<Seq<char>>;

    /// Whether a link was followed on the way to the folder `dir` is a handle of, the bound folder's own path included.
    spec fn through_link(dir: &Self::Dir) -> bool;

    /// How many folders this system has made.
    spec fn made(&self) -> nat;

    /// Whether this system has had a call.
    spec fn touched(&self) -> bool;

    /// open_folder of `part` in the folder `at`, made first when `create` and nothing is there, without following a link
    /// at the name: the folder's handle, or the system's error.
    fn open_folder(&mut self, at: &Self::Dir, part: &str, create: bool) -> (r: Result<Self::Dir, Self::Fail>)
        ensures
            // Note: A folder opened by its name in a folder is reached by that name, through no link the folder before it wasn't reached through.
            r matches Ok(dir) ==> Self::reached_by(&dir) == Self::reached_by(at).push(part@) && Self::through_link(&dir)
                == Self::through_link(at),
            // Note: Without create, nothing is made.
            !create ==> final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// open_file of `name` in the folder `at` as `access` says, without following a link at the name: the file's handle,
    /// or the system's error with what kind of error it is for a write and its raw code.
    fn open_file(&mut self, at: &Self::Dir, name: &str, access: Access) -> (r: Result<Self::File, (Self::Fail, WriteError, Option<i32>)>)
        ensures
            // Note: A file is opened as it was asked to be.
            r matches Ok(file) ==> Self::opened_as(&file) == access,
            // Note: Opening a file makes no folder.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// kind_at of `part` in the folder `at`, looked up as itself: what is there, nothing when nothing is, or the system's
    /// error.
    fn kind_at(&mut self, at: &Self::Dir, part: &str) -> (r: Result<Option<Kind>, Self::Fail>)
        ensures
            // Note: A lookup makes nothing.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a lookup enters each folder and makes nothing</summary>

```gherkin
@test @proved @spot_walk_enters_each_folder_by_its_name
Scenario: a lookup enters each folder and makes nothing
  Given a lookup of a/b/c.txt
  When  the lookup is made
  Then  it makes nothing, and enters a and b through no link
```

</details>

<details>
<summary>Scenario: a lookup never enters a folder through a link</summary>

```gherkin
@test @refuted @refute_walk_through_link
Scenario: a lookup never enters a folder through a link
  Given the same lookup
  When  a proof claims b was reached through a link
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A part a lookup can't open is missing when nothing, a file or another kind is there, a link refused when a link is, and a failure otherwise</summary>

```mermaid
flowchart LR
  A["nothing, file, other"] --> M["missing"]
  B["link"] --> L["refused"]
  C["folder, or lookup failed"] --> F["failure"]
```

**Caption:** A lookup reports a missing name only when nothing it could walk into is there.

**Formal spec**

[`walk.rs:115-124`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L115-L124)

```rust
pub fn absent<F>(found: &Result<Option<Kind>, F>) -> (r: Absent)
    ensures
        // A part a lookup can't open is missing when nothing, a file or another kind is there, a link refused when a link is, and a failure otherwise
        r == match found {
            Ok(None) => Absent::Missing,
            Ok(Some(Kind::File)) => Absent::Missing,
            Ok(Some(Kind::Other)) => Absent::Missing,
            Ok(Some(Kind::Link)) => Absent::Link,
            _ => Absent::Failure,
        },
```

**Tests**

<details>
<summary>Scenario: what is there decides</summary>

```gherkin
@test @proved @spot_absent_by_what_is_there
Scenario: what is there decides
  Given nothing, a file, another kind, a link, a folder, and a failed lookup at the name
  When  the absent rule reads each
  Then  the first three are missing, the link is refused, and the last two are failures
```

</details>

<details>
<summary>Scenario: a folder that won't open is never missing</summary>

```gherkin
@test @refuted @refute_unopened_folder_missing
Scenario: a folder that won't open is never missing
  Given a folder at the name
  When  a proof claims the part is missing
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A write that can't open a part is refused as reached through a link only when a link is at its name</summary>

```mermaid
flowchart LR
  A["link at the name"] --> L["refused as a link"]
  B["anything else"] --> E["the system's error"]
```

**Caption:** A write's error names a link only when one is there.

**Formal spec**

[`walk.rs:136-139`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L136-L139)

```rust
pub fn is_link<F>(found: &Result<Option<Kind>, F>) -> (r: bool)
    ensures
        // A write that can't open a part is refused as reached through a link only when a link is at its name
        r == (found matches Ok(Some(Kind::Link))),
```

**Tests**

<details>
<summary>Scenario: a link refusal only for a link</summary>

```gherkin
@test @proved @spot_link_only_when_a_link_is_there
Scenario: a link refusal only for a link
  Given a link, a folder, nothing, and a failed lookup at the name
  When  the link rule reads each
  Then  only the first is a link
```

</details>

<details>
<summary>Scenario: a failed lookup is never a link</summary>

```gherkin
@test @refuted @refute_failed_lookup_is_a_link
Scenario: a failed lookup is never a link
  Given a failed lookup
  When  a proof claims a link is there
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>A write the system refuses is EROFS on a read-only volume, EPERM on Windows or for errno 1, EACCES for another denial, and any other error isn't a refusal</summary>

```mermaid
flowchart LR
  A["read-only"] --> E1["EROFS"]
  B["denied, Windows or errno 1"] --> E2["EPERM"]
  C["denied"] --> E3["EACCES"]
  D["other"] --> N["not a refusal"]
```

**Caption:** An edit says why a file it read can't be written, by the code Node names it.

**Formal spec**

[`walk.rs:163-170`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L163-L170)

```rust
pub fn write_refused(error: WriteError, code: Option<i32>, windows: bool) -> (r: Option<Refusal>)
    ensures
        // A write the system refuses is EROFS on a read-only volume, EPERM on Windows or for errno 1, EACCES for another denial, and any other error isn't a refusal
        r == match error {
            WriteError::ReadOnly => Some(Refusal::Erofs),
            WriteError::Denied => if windows || code == Some(1i32) { Some(Refusal::Eperm) } else { Some(Refusal::Eacces) },
            WriteError::Other => None::<Refusal>,
        },
```

**Tests**

<details>
<summary>Scenario: the refusal codes</summary>

```gherkin
@test @proved @spot_write_refused_codes
Scenario: the refusal codes
  Given a read-only volume, a denial with errno 1, 13, and on Windows, and another error
  When  the refusal rule reads each
  Then  EROFS, EPERM, EACCES, EPERM, and no refusal
```

</details>

<details>
<summary>Scenario: errno 13 on Linux is never EPERM</summary>

```gherkin
@test @refuted @refute_eacces_reads_as_eperm
Scenario: errno 13 on Linux is never EPERM
  Given a denial with errno 13 on Linux
  When  a proof claims EPERM
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>An edit's file is opened to write, or only to read with the refusal that says why</summary>

```mermaid
flowchart LR
  A["open to write"] -- refused --> B["open to read, with the refusal"]
  A -- other error --> E["link or failure"]
```

**Caption:** An edit of a file that can't be written still reads it, and says why nothing was written.

**Formal spec**

[`walk.rs:344-353`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L344-L353)

```rust
pub fn open_to_edit<S: FolderSystem>(system: &mut S, at: &S::Dir, name: &str, windows: bool) -> (r: Result<
    (S::File, Option<(Refusal, S::Fail)>),
    EditFail<S::Fail>,
>)
    ensures
        // An edit's file is opened to write, or only to read with the refusal that says why
        r matches Ok((file, refused)) ==> (refused is None ==> S::opened_as(&file) is ReadWrite) && (refused is Some
            ==> S::opened_as(&file) is Read),
        // Note: an edit makes no folder.
        final(system).made() == old(system).made(),
```

[`walk.rs:37-95`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/walk.rs#L37-L95)

```rust
pub trait FolderSystem {
    /// A handle of an open folder.
    type Dir;
    /// A handle of an open file.
    type File;
    /// An error the system gave.
    type Fail;

    /// How the file `file` is a handle of was opened.
    spec fn opened_as(file: &Self::File) -> Access;

    /// The names by which the folder `dir` is a handle of was opened below the bound folder, each in the folder before it:
    /// empty for the bound folder.
    spec fn reached_by(dir: &Self::Dir) -> Seq<Seq<char>>;

    /// Whether a link was followed on the way to the folder `dir` is a handle of, the bound folder's own path included.
    spec fn through_link(dir: &Self::Dir) -> bool;

    /// How many folders this system has made.
    spec fn made(&self) -> nat;

    /// Whether this system has had a call.
    spec fn touched(&self) -> bool;

    /// open_folder of `part` in the folder `at`, made first when `create` and nothing is there, without following a link
    /// at the name: the folder's handle, or the system's error.
    fn open_folder(&mut self, at: &Self::Dir, part: &str, create: bool) -> (r: Result<Self::Dir, Self::Fail>)
        ensures
            // Note: A folder opened by its name in a folder is reached by that name, through no link the folder before it wasn't reached through.
            r matches Ok(dir) ==> Self::reached_by(&dir) == Self::reached_by(at).push(part@) && Self::through_link(&dir)
                == Self::through_link(at),
            // Note: Without create, nothing is made.
            !create ==> final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// open_file of `name` in the folder `at` as `access` says, without following a link at the name: the file's handle,
    /// or the system's error with what kind of error it is for a write and its raw code.
    fn open_file(&mut self, at: &Self::Dir, name: &str, access: Access) -> (r: Result<Self::File, (Self::Fail, WriteError, Option<i32>)>)
        ensures
            // Note: A file is opened as it was asked to be.
            r matches Ok(file) ==> Self::opened_as(&file) == access,
            // Note: Opening a file makes no folder.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;

    /// kind_at of `part` in the folder `at`, looked up as itself: what is there, nothing when nothing is, or the system's
    /// error.
    fn kind_at(&mut self, at: &Self::Dir, part: &str) -> (r: Result<Option<Kind>, Self::Fail>)
        ensures
            // Note: A lookup makes nothing.
            final(self).made() == old(self).made(),
            // Note: A call touches the system.
            final(self).touched(),
    ;
}
```

**Tests**

<details>
<summary>Scenario: a refused edit reads only</summary>

```gherkin
@test @proved @spot_refused_edit_reads_only
Scenario: a refused edit reads only
  Given a file whose write is refused with errno 13
  When  the edit opens it
  Then  it is opened only to read, with the refusal, and nothing is made
```

</details>

<details>
<summary>Scenario: a refused edit never holds its file to write</summary>

```gherkin
@test @refuted @refute_refused_edit_writes
Scenario: a refused edit never holds its file to write
  Given the same file
  When  a proof claims it is open to write
  Then  Verus rejects the claim
```

</details>

</details>

<details>
<summary>Each method of the native module's FolderSystem names its call and assumes exactly its contract's clauses</summary>

```mermaid
flowchart LR
  T["FolderSystem: each method's contract"] --> C{"test reads both"}
  N["native method: TRUSTED reason"] --> C
  C -- "call and clauses match" --> P["passes"]
  C -- "a method, call or clause differs" --> F["fails, naming it"]
```

**Caption:** What the proofs assume of each file-system call is what contained.rs's comment says it relies on, so a change to either fails CI until both agree.

**Tests**

<details>
<summary>Scenario: each method of the native module's FolderSystem names its call and assumes exactly its contract's clauses</summary>

```gherkin
@integration @passed
Scenario: each method of the native module's FolderSystem names its call and assumes exactly its contract's clauses
  Given the kernel's FolderSystem trait and contained.rs's implementation
  When  tests/natives-install-lock-trust.test.ts reads both
  Then  every trait method has an implementation whose TRUSTED reason names its call and lists its Note clauses
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
