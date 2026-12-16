Status: draft

# `astGrep` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** The Rust search behind ast_grep: it walks the paths, parses each file and returns one ordered page of matches.
- **Entrypoints:**
  - `astGrep` → `ast_grep`, `page_size`, `page`, `translate`, `special_name`, `extension_start`, `classify`, `pulse_pragma_lines`, `has_glob`, `mentions_node_modules`, `glob_free_prefix`, `scope_of`: The Rust search behind ast_grep: it walks the paths, parses each file and returns one ordered page of matches.

[Module](__plan__.md) · [Research](../../../../research/packages/natives/ast/ast-grep.md) · [Proof strategy](../../../../research/packages/natives/ast/ast-grep.md#proof-strategy) · [Source](../../../../packages/natives/src/ast.rs)

[PDD Kit scope and limits](../../../../research/verification-scope.md) · [AstGrepPaging correspondence](../../../../research/packages/paging-order-model.md)

**Conditions and security:** Read the requested paths under any supplied roots. Report parse errors and apply the page limit after ordering.

Related operations: [`ast_grep`](../../core/tools/ast-grep/ast-grep.md).

## Decisions

[Review: PDD Kit](../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `astGrep` → [`ast_grep`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/src/ast.rs#L102-L123), [`page_size`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L21-L26), `page`, `translate`, `special_name`, `extension_start`, `classify`, `pulse_pragma_lines`, `has_glob`, `mentions_node_modules`, `glob_free_prefix`, `scope_of`

- **Description:** The Rust search behind ast_grep: it walks the paths, parses each file and returns one ordered page of matches.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`paging.rs:21-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L21-L26)

```rust
pub fn page_size(limit: Option<u32>) -> (r: usize)
    ensures
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r >= 1,
        limit is None ==> r == 50,
        limit matches Some(n) ==> r == (if n == 0 { 1 } else { n as int }),
```

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L33-L45)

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

[`sigils.rs:105-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L105-L109)

```rust
pub fn translate(expando: char, query: &str) -> (r: Vec<char>)
    ensures
        // A pattern keeps every character except $ sigils, which become the language's expando exactly when their run of $ comes before an ASCII letter A to Z or _, or is three long
        r@.len() == query@.len(),
        forall|i: int| 0 <= i < query@.len() ==> #[trigger] r@[i] == translated(query@, expando, i),
```

[`language_rules.rs:213-216`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L213-L216)

```rust
pub fn special_name(name: &str) -> (r: Option<Special>)
    ensures
        // A file's whole name decides its language first: make, just, CMake, Docker, Emacs Lisp or a shell's start-up file
        r == special_of(name.spec_bytes()),
```

[`language_rules.rs:247-251`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L247-L251)

```rust
pub fn extension_start(name: &str) -> (r: Option<usize>)
    ensures
        // A file's extension is what follows its last dot, unless that dot starts the name or the name is ..
        r matches Some(k) ==> extension_at(name.spec_bytes(), k as int),
        r is None ==> no_extension(name.spec_bytes()),
```

[`language_rules.rs:278-283`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L278-L283)

```rust
pub fn classify(name: &str) -> (r: Choice)
    ensures
        // A file's special name wins over its extension, and a file with neither has no language
        special_of(name.spec_bytes()) matches Some(s) ==> r == Choice::Special(s),
        special_of(name.spec_bytes()) is None ==> (r matches Choice::Extension(k) && extension_at(name.spec_bytes(), k as int))
            || (r is Neither && no_extension(name.spec_bytes())),
```

[`language_rules.rs:448-453`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L448-L453)

```rust
pub fn pulse_pragma_lines(source: &str) -> (r: Vec<usize>)
    ensures
        // An F* file switches to Pulse on each line that is exactly #lang-pulse once white space is taken off its end, and on no other
        forall|k: int| 0 <= k < r@.len() ==> pragma_line_at(source.spec_bytes(), #[trigger] r@[k] as int),
        forall|k: int, l: int| 0 <= k < l < r@.len() ==> r@[k] < r@[l],
        forall|i: int| pragma_line_at(source.spec_bytes(), i) ==> r@.contains(i as usize),
```

[`scope.rs:54-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L54-L57)

```rust
pub fn has_glob(value: &str) -> (r: bool)
    ensures
        // A target is a glob exactly when it holds *, ?, [ or {
        r == holds_glob(value.spec_bytes()),
```

[`scope.rs:111-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L111-L114)

```rust
pub fn mentions_node_modules(target: &str) -> (r: bool)
    ensures
        // A search goes inside node_modules folders only when a part of its target, split at / or \\, is node_modules
        r == names_node_modules(target.spec_bytes()),
```

[`scope.rs:145-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L145-L150)

```rust
pub fn glob_free_prefix(parts: &[String]) -> (r: usize)
    ensures
        // A glob's base is its path's components up to the first one that holds a glob byte
        r <= parts@.len(),
        forall|k: int| 0 <= k < r ==> !holds_glob(encode_utf8(#[trigger] parts@[k]@)),
        r < parts@.len() ==> holds_glob(encode_utf8(parts@[r as int]@)),
```

[`scope.rs:170-179`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L170-L179)

```rust
pub fn scope_of(trimmed: &str) -> (r: Scope)
    ensures
        // An empty target is skipped, a target with a glob byte is read as a glob, and any other as a file or folder's path
        trimmed.spec_bytes().len() == 0 ==> r is Skip,
        trimmed.spec_bytes().len() > 0 && holds_glob(trimmed.spec_bytes()) ==> r == (Scope::Glob {
            node_modules: names_node_modules(trimmed.spec_bytes()),
        }),
        trimmed.spec_bytes().len() > 0 && !holds_glob(trimmed.spec_bytes()) ==> r == (Scope::Named {
            node_modules: names_node_modules(trimmed.spec_bytes()),
        }),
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

[`paging.rs:21-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L21-L26)

```rust
pub fn page_size(limit: Option<u32>) -> (r: usize)
    ensures
        // A page holds at most limit matches; limit is at least 1, and 50 when unset
        r >= 1,
        limit is None ==> r == 50,
        limit matches Some(n) ==> r == (if n == 0 { 1 } else { n as int }),
```

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L33-L45)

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

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L33-L45)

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

[`paging.rs:9-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L9-L12)

```rust
/// Where a page of `total` matches starts: at `offset`, or at the end when `offset` is past it.
pub open spec fn page_start(total: nat, offset: nat) -> nat {
    if offset <= total { offset } else { total }
}
```

[`paging.rs:14-18`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L14-L18)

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

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L33-L45)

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

[`paging.rs:9-12`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L9-L12)

```rust
/// Where a page of `total` matches starts: at `offset`, or at the end when `offset` is past it.
pub open spec fn page_start(total: nat, offset: nat) -> nat {
    if offset <= total { offset } else { total }
}
```

[`paging.rs:14-18`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L14-L18)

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

[`paging.rs:33-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/paging.rs#L33-L45)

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

[`sigils.rs:105-109`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L105-L109)

```rust
pub fn translate(expando: char, query: &str) -> (r: Vec<char>)
    ensures
        // A pattern keeps every character except $ sigils, which become the language's expando exactly when their run of $ comes before an ASCII letter A to Z or _, or is three long
        r@.len() == query@.len(),
        forall|i: int| 0 <= i < query@.len() ==> #[trigger] r@[i] == translated(query@, expando, i),
```

[`sigils.rs:8-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L8-L14)

```rust
/// Where the run of `$` that holds position `i` of `q` ends: the first position at or after `i` that isn't a `$`,
/// or the end of `q`.
pub open spec fn run_end(q: Seq<char>, i: int) -> int
    decreases q.len() - i,
{
    if 0 <= i < q.len() && q[i] == '$' { run_end(q, i + 1) } else { i }
}
```

[`sigils.rs:16-21`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L16-L21)

```rust
/// Where the run of `$` that holds position `i` of `q` starts.
pub open spec fn run_start(q: Seq<char>, i: int) -> int
    decreases i,
{
    if 0 < i <= q.len() && q[i - 1] == '$' { run_start(q, i - 1) } else { i }
}
```

[`sigils.rs:23-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L23-L26)

```rust
/// A character that, right after a run of `$`, makes the run a metavariable's sigil: an ASCII letter `A` to `Z`, or `_`.
pub open spec fn names_metavariable(c: char) -> bool {
    ('A' <= c && c <= 'Z') || c == '_'
}
```

[`sigils.rs:28-32`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L28-L32)

```rust
/// Whether the `$` at position `i` of `q` is a metavariable's sigil: its run comes before an ASCII letter `A` to `Z`
/// or `_`, or the run is three `$` long, as `$$$` is.
pub open spec fn is_sigil(q: Seq<char>, i: int) -> bool {
    (run_end(q, i) < q.len() && names_metavariable(q[run_end(q, i)])) || run_end(q, i) - run_start(q, i) == 3
}
```

[`sigils.rs:34-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/sigils.rs#L34-L37)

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

<details>
<summary>A file's whole name decides its language first: make, just, CMake, Docker, Emacs Lisp or a shell's start-up file</summary>

```mermaid
flowchart LR
  A["Makefile"] -->|whole name| A1["Make"]
  B[".bashrc"] -->|whole name, its leading dot kept| B1["Bash"]
  C["Dockerfile.dev"] -->|whole name, before its .dev| C1["Dockerfile"]
```

**Caption:** special_name reads the whole name first: Makefile is Make, .bashrc is Bash, and Dockerfile.dev is Dockerfile, though it has a dot.

**Formal spec**

[`language_rules.rs:213-216`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L213-L216)

```rust
pub fn special_name(name: &str) -> (r: Option<Special>)
    ensures
        // A file's whole name decides its language first: make, just, CMake, Docker, Emacs Lisp or a shell's start-up file
        r == special_of(name.spec_bytes()),
```

[`language_rules.rs:47-66`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L47-L66)

```rust
pub open spec fn special_of(n: Seq<u8>) -> Option<Special> {
    if n == b"Makefile"@ || n == b"makefile"@ || n == b"GNUmakefile"@ {
        Some(Special::Make)
    } else if n == b"Justfile"@ || n == b"justfile"@ {
        Some(Special::Just)
    } else if n == b"CMakeLists.txt"@ {
        Some(Special::Cmake)
    } else if n == b"Dockerfile"@ || n == b"dockerfile"@ || starts_with(n, b"Dockerfile."@) || starts_with(
        n,
        b"dockerfile."@,
    ) || n == b"Containerfile"@ || n == b"containerfile"@ {
        Some(Special::Dockerfile)
    } else if n == b".emacs"@ {
        Some(Special::EmacsLisp)
    } else if shell_rc_name(dotless(n)) {
        Some(Special::Bash)
    } else {
        None
    }
}
```

[`language_rules.rs:39-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L39-L44)

```rust
pub open spec fn shell_rc_name(n: Seq<u8>) -> bool {
    n == b"zshrc"@ || n == b"zshenv"@ || n == b"zprofile"@ || n == b"zlogin"@ || n == b"zlogout"@
        || n == b"zsh_aliases"@ || n == b"bashrc"@ || n == b"bash_profile"@ || n == b"bash_login"@
        || n == b"bash_logout"@ || n == b"bash_aliases"@ || n == b"profile"@ || n == b"kshrc"@
        || n == b"mkshrc"@ || n == b"shrc"@
}
```

[`language_rules.rs:34-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L34-L36)

```rust
pub open spec fn dotless(n: Seq<u8>) -> Seq<u8> {
    if n.len() > 0 && n[0] == 0x2e { n.subrange(1, n.len() as int) } else { n }
}
```

[`language_rules.rs:29-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L29-L31)

```rust
pub open spec fn starts_with(n: Seq<u8>, p: Seq<u8>) -> bool {
    p.len() <= n.len() && n.subrange(0, p.len() as int) == p
}
```

**Tests**

<details>
<summary>Scenario: a file named Makefile is a makefile</summary>

```gherkin
@test @proved @spot_makefile_is_make
Scenario: a file named Makefile is a makefile
  Given the name "Makefile"
  When  special_name reads it
  Then  it is Make
```

</details>

<details>
<summary>Scenario: Makefile isn't left to its extension</summary>

```gherkin
@test @refuted @refute_makefile_has_no_special_name
Scenario: Makefile isn't left to its extension
  Given the name "Makefile"
  When  a proof claims it has no special name
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a shell's start-up file named with its leading dot is Bash</summary>

```gherkin
@test @proved @spot_dotted_shell_start_up_file_is_bash
Scenario: a shell's start-up file named with its leading dot is Bash
  Given the name ".bashrc"
  When  special_name reads it
  Then  it is Bash
```

</details>

<details>
<summary>Scenario: the leading dot doesn't hide a start-up file's name</summary>

```gherkin
@test @refuted @refute_dotted_shell_start_up_file_is_not_bash
Scenario: the leading dot doesn't hide a start-up file's name
  Given the name ".bashrc"
  When  a proof claims it has no special name
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a name that starts with Dockerfile. is a Dockerfile</summary>

```gherkin
@test @proved @spot_dockerfile_with_a_suffix_is_docker
Scenario: a name that starts with Dockerfile. is a Dockerfile
  Given the name "Dockerfile.dev"
  When  special_name reads it
  Then  it is Dockerfile
```

</details>

<details>
<summary>Scenario: Dockerfile.dev isn't left to its extension</summary>

```gherkin
@test @refuted @refute_dockerfile_with_a_suffix_has_no_special_name
Scenario: Dockerfile.dev isn't left to its extension
  Given the name "Dockerfile.dev"
  When  a proof claims it has no special name
  Then  Verus refuses the claim
```

</details>

</details>

<details>
<summary>A file's extension is what follows its last dot, unless that dot starts the name or the name is ..</summary>

```mermaid
flowchart LR
  A["a.tar.gz"] -->|after the last dot| A1["extension at byte 6: gz"]
  B["a..b"] -->|after the last of two dots| B1["extension at byte 3: b"]
  C[".bashrc"] -->|its only dot starts the name| C1["no extension"]
  D[".."] -->|the name is ..| D1["no extension"]
```

**Caption:** extension_start puts a.tar.gz's extension at byte 6 (gz) and a..b's at byte 3 (b), and gives .bashrc and .. none.

**Formal spec**

[`language_rules.rs:247-251`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L247-L251)

```rust
pub fn extension_start(name: &str) -> (r: Option<usize>)
    ensures
        // A file's extension is what follows its last dot, unless that dot starts the name or the name is ..
        r matches Some(k) ==> extension_at(name.spec_bytes(), k as int),
        r is None ==> no_extension(name.spec_bytes()),
```

[`language_rules.rs:70-75`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L70-L75)

```rust
pub open spec fn extension_at(n: Seq<u8>, k: int) -> bool {
    &&& 2 <= k <= n.len()
    &&& n[k - 1] == 0x2e
    &&& forall|j: int| k <= j < n.len() ==> n[j] != 0x2e
    &&& n != b".."@
}
```

[`language_rules.rs:79-81`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L79-L81)

```rust
pub open spec fn no_extension(n: Seq<u8>) -> bool {
    n == b".."@ || forall|j: int| 1 <= j < n.len() ==> n[j] != 0x2e
}
```

**Tests**

<details>
<summary>Scenario: a.tar.gz has the extension gz</summary>

```gherkin
@test @proved @spot_extension_starts_after_the_last_dot
Scenario: a.tar.gz has the extension gz
  Given the name "a.tar.gz"
  When  extension_start reads it
  Then  the extension starts at byte 6
```

</details>

<details>
<summary>Scenario: a.tar.gz's extension isn't tar.gz</summary>

```gherkin
@test @refuted @refute_extension_starts_after_the_first_dot
Scenario: a.tar.gz's extension isn't tar.gz
  Given the name "a.tar.gz"
  When  a proof claims the extension starts at byte 2
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a..b has the extension b</summary>

```gherkin
@test @proved @spot_extension_starts_after_the_last_of_two_dots
Scenario: a..b has the extension b
  Given the name "a..b"
  When  extension_start reads it
  Then  the extension starts at byte 3
```

</details>

<details>
<summary>Scenario: a..b's extension isn't .b</summary>

```gherkin
@test @refuted @refute_extension_starts_at_the_last_of_two_dots
Scenario: a..b's extension isn't .b
  Given the name "a..b"
  When  a proof claims the extension starts at byte 2
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: .bashrc, whose one dot starts it, has no extension</summary>

```gherkin
@test @proved @spot_leading_dot_alone_gives_no_extension
Scenario: .bashrc, whose one dot starts it, has no extension
  Given the name ".bashrc"
  When  extension_start reads it
  Then  there is no extension
```

</details>

<details>
<summary>Scenario: foo. has an empty extension</summary>

```gherkin
@test @proved @spot_trailing_dot_gives_an_empty_extension
Scenario: foo. has an empty extension
  Given the name "foo."
  When  extension_start reads it
  Then  the extension starts at byte 4, the end of the name
```

</details>

<details>
<summary>Scenario: .. has no extension</summary>

```gherkin
@test @proved @spot_dot_dot_has_no_extension
Scenario: .. has no extension
  Given the name ".."
  When  extension_start reads it
  Then  there is no extension
```

</details>

<details>
<summary>Scenario: .. isn't a name with an empty extension</summary>

```gherkin
@test @refuted @refute_dot_dot_has_an_empty_extension
Scenario: .. isn't a name with an empty extension
  Given the name ".."
  When  a proof claims the extension starts at byte 2
  Then  Verus refuses the claim
```

</details>

</details>

<details>
<summary>A file's special name wins over its extension, and a file with neither has no language</summary>

```mermaid
flowchart LR
  A["CMakeLists.txt"] -->|special name first| A1["CMake, not txt"]
  B["main.rs"] -->|no special name| B1["extension at byte 5: rs"]
  C["README"] -->|neither| C1["no language"]
```

**Caption:** classify takes CMakeLists.txt's special name CMake over its txt extension, reads main.rs by its extension, and gives README no language.

**Formal spec**

[`language_rules.rs:278-283`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L278-L283)

```rust
pub fn classify(name: &str) -> (r: Choice)
    ensures
        // A file's special name wins over its extension, and a file with neither has no language
        special_of(name.spec_bytes()) matches Some(s) ==> r == Choice::Special(s),
        special_of(name.spec_bytes()) is None ==> (r matches Choice::Extension(k) && extension_at(name.spec_bytes(), k as int))
            || (r is Neither && no_extension(name.spec_bytes())),
```

**Tests**

<details>
<summary>Scenario: Makefile is decided by its name</summary>

```gherkin
@test @proved @spot_special_name_wins_over_extension
Scenario: Makefile is decided by its name
  Given the name "Makefile"
  When  classify reads it
  Then  the choice is the special name Make
```

</details>

<details>
<summary>Scenario: main.rs is decided by its extension</summary>

```gherkin
@test @proved @spot_extension_decides_a_plain_name
Scenario: main.rs is decided by its extension
  Given the name "main.rs"
  When  classify reads it
  Then  the choice is the extension at byte 5
```

</details>

<details>
<summary>Scenario: main.rs isn't left without a language</summary>

```gherkin
@test @refuted @refute_plain_name_has_no_language
Scenario: main.rs isn't left without a language
  Given the name "main.rs"
  When  a proof claims the choice is neither
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: the kernel language rule agrees with the special names and Path::extension</summary>

```gherkin
@integration @passed
Scenario: the kernel language rule agrees with the special names and Path::extension
  Given every name joined from up to 3 of 15 pieces (dots, multi-byte text, the special names)
  When  the module's test compares classify and extension_start with the special-name list and Path::extension
  Then  each name gets the same special name and the same extension
```

</details>

</details>

<details>
<summary>An F* file switches to Pulse on each line that is exactly #lang-pulse once white space is taken off its end, and on no other</summary>

```mermaid
flowchart LR
  A["#lang-pulse, then a line feed"] -->|exactly the pragma| A1["Pulse from byte 0"]
  B["#lang-pulse, a space, a tab, CR LF"] -->|white space off its end| B1["Pulse from byte 0"]
  C["two spaces, then #lang-pulse"] -->|white space before it| C1["not the pragma"]
  D["#lang-pulse x"] -->|more text on the line| D1["not the pragma"]
```

**Caption:** pulse_pragma_lines finds #lang-pulse alone on a line, even with a space, a tab and CR after it, and not after two spaces or with x after it.

**Formal spec**

[`language_rules.rs:448-453`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L448-L453)

```rust
pub fn pulse_pragma_lines(source: &str) -> (r: Vec<usize>)
    ensures
        // An F* file switches to Pulse on each line that is exactly #lang-pulse once white space is taken off its end, and on no other
        forall|k: int| 0 <= k < r@.len() ==> pragma_line_at(source.spec_bytes(), #[trigger] r@[k] as int),
        forall|k: int, l: int| 0 <= k < l < r@.len() ==> r@[k] < r@[l],
        forall|i: int| pragma_line_at(source.spec_bytes(), i) ==> r@.contains(i as usize),
```

[`language_rules.rs:358-360`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L358-L360)

```rust
pub open spec fn pragma_line_at(s: Seq<u8>, i: int) -> bool {
    line_start(s, i) && is_pragma_line(s.subrange(i, line_end(s, i)))
}
```

[`language_rules.rs:353-355`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L353-L355)

```rust
pub open spec fn line_start(s: Seq<u8>, i: int) -> bool {
    0 <= i < s.len() && (i == 0 || s[i - 1] == 0x0a)
}
```

[`language_rules.rs:339-349`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L339-L349)

```rust
pub open spec fn line_end(s: Seq<u8>, i: int) -> int
    decreases s.len() - i,
{
    if i < 0 || i >= s.len() {
        s.len() as int
    } else if s[i] == 0x0a {
        i + 1
    } else {
        line_end(s, i + 1)
    }
}
```

[`language_rules.rs:334-336`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L334-L336)

```rust
pub open spec fn is_pragma_line(line: Seq<u8>) -> bool {
    starts_with(line, pragma()) && all_white(line.subrange(pragma().len() as int, line.len() as int))
}
```

[`language_rules.rs:321-331`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L321-L331)

```rust
pub open spec fn all_white(w: Seq<u8>) -> bool
    decreases w.len(),
{
    if w.len() == 0 {
        true
    } else if white_space_len(w) == 0 {
        false
    } else {
        all_white(w.subrange(white_space_len(w), w.len() as int))
    }
}
```

[`language_rules.rs:301-318`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/language_rules.rs#L301-L318)

```rust
pub open spec fn white_space_len(w: Seq<u8>) -> int {
    if w.len() >= 1 && ((0x09 <= w[0] && w[0] <= 0x0d) || w[0] == 0x20) {
        1
    } else if w.len() >= 2 && w[0] == 0xc2 && (w[1] == 0x85 || w[1] == 0xa0) {
        2
    } else if w.len() >= 3 && w[0] == 0xe1 && w[1] == 0x9a && w[2] == 0x80 {
        3
    } else if w.len() >= 3 && w[0] == 0xe2 && w[1] == 0x80 && ((0x80 <= w[2] && w[2] <= 0x8a) || w[2] == 0xa8
        || w[2] == 0xa9 || w[2] == 0xaf) {
        3
    } else if w.len() >= 3 && w[0] == 0xe2 && w[1] == 0x81 && w[2] == 0x9f {
        3
    } else if w.len() >= 3 && w[0] == 0xe3 && w[1] == 0x80 && w[2] == 0x80 {
        3
    } else {
        0
    }
}
```

**Tests**

<details>
<summary>Scenario: a first line that is #lang-pulse is found</summary>

```gherkin
@test @proved @spot_pragma_on_the_first_line_is_found
Scenario: a first line that is #lang-pulse is found
  Given the source "#lang-pulse\nlet x\n"
  When  pulse_pragma_lines reads it
  Then  the first line found starts at byte 0
```

</details>

<details>
<summary>Scenario: white space after #lang-pulse doesn't hide the pragma</summary>

```gherkin
@test @proved @spot_pragma_with_white_space_at_its_end_is_found
Scenario: white space after #lang-pulse doesn't hide the pragma
  Given the source "#lang-pulse \t\r\n"
  When  pulse_pragma_lines reads it
  Then  the first line found starts at byte 0
```

</details>

<details>
<summary>Scenario: #lang-pulse with white space after it is still the pragma</summary>

```gherkin
@test @refuted @refute_pragma_with_white_space_at_its_end_is_missed
Scenario: #lang-pulse with white space after it is still the pragma
  Given the source "#lang-pulse \t\r\n"
  When  a proof claims no line starting at byte 0 is found
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a pragma on the second line is found where that line starts</summary>

```gherkin
@test @proved @spot_pragma_after_another_line_is_found_there
Scenario: a pragma on the second line is found where that line starts
  Given the source "x\n#lang-pulse\n"
  When  pulse_pragma_lines reads it
  Then  the first line found starts at byte 2
```

</details>

<details>
<summary>Scenario: #lang-pulse with more text after it is no pragma</summary>

```gherkin
@test @proved @spot_text_after_the_pragma_keeps_the_line_f_star
Scenario: #lang-pulse with more text after it is no pragma
  Given the source "#lang-pulse x"
  When  pulse_pragma_lines reads it
  Then  no line found starts at byte 0
```

</details>

<details>
<summary>Scenario: #lang-pulse x doesn't switch the file to Pulse</summary>

```gherkin
@test @refuted @refute_text_after_the_pragma_switches_to_pulse
Scenario: #lang-pulse x doesn't switch the file to Pulse
  Given the source "#lang-pulse x"
  When  a proof claims the line at byte 0 is found
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: #lang-pulse after indentation is no pragma</summary>

```gherkin
@test @proved @spot_indented_pragma_keeps_the_line_f_star
Scenario: #lang-pulse after indentation is no pragma
  Given the source "  #lang-pulse\n"
  When  pulse_pragma_lines reads it
  Then  no line found starts at byte 0
```

</details>

<details>
<summary>Scenario: indentation keeps #lang-pulse from being the pragma</summary>

```gherkin
@test @refuted @refute_indented_pragma_switches_to_pulse
Scenario: indentation keeps #lang-pulse from being the pragma
  Given the source "  #lang-pulse\n"
  When  a proof claims the line at byte 0 is found
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: two pragma lines are found at their starts, in order</summary>

```gherkin
@test @proved @spot_each_pragma_line_is_found_in_order
Scenario: two pragma lines are found at their starts, in order
  Given the source "#lang-pulse\n#lang-pulse\n"
  When  pulse_pragma_lines reads it
  Then  the lines found start at bytes 0 and 12, in that order
```

</details>

<details>
<summary>Scenario: the second pragma line is found too</summary>

```gherkin
@test @refuted @refute_second_pragma_line_is_missed
Scenario: the second pragma line is found too
  Given the source "#lang-pulse\n#lang-pulse\n"
  When  a proof claims exactly one line is found
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: an ideographic space, U+3000, after #lang-pulse is white space</summary>

```gherkin
@test @proved @spot_unicode_white_space_after_the_pragma_is_white_space
Scenario: an ideographic space, U+3000, after #lang-pulse is white space
  Given the source "#lang-pulse" then U+3000 then "\n"
  When  pulse_pragma_lines reads it
  Then  the first line found starts at byte 0
```

</details>

<details>
<summary>Scenario: U+3000 after #lang-pulse doesn't hide the pragma</summary>

```gherkin
@test @refuted @refute_unicode_white_space_after_the_pragma_is_text
Scenario: U+3000 after #lang-pulse doesn't hide the pragma
  Given the source "#lang-pulse" then U+3000 then "\n"
  When  a proof claims no line starting at byte 0 is found
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: the kernel finds the pulse pragma lines that trim_end finds</summary>

```gherkin
@integration @passed
Scenario: the kernel finds the pulse pragma lines that trim_end finds
  Given #lang-pulse followed by each Unicode scalar value, and every source joined from up to 4 of 11 pieces
  When  the module's test compares pulse_pragma_lines with split_inclusive and trim_end
  Then  both find the same lines
```

</details>

</details>

<details>
<summary>A target is a glob exactly when it holds *, ?, [ or {</summary>

```mermaid
flowchart LR
  A["src/*.rs"] -->|holds *| A1["a glob"]
  B["{a,b}.ts"] -->|holds a brace| B1["a glob"]
  C["src/main.rs"] -->|none of the four| C1["no glob"]
```

**Caption:** has_glob reads src/*.rs and {a,b}.ts as globs, and src/main.rs, which holds none of *, ?, [ and {, as no glob.

**Formal spec**

[`scope.rs:54-57`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L54-L57)

```rust
pub fn has_glob(value: &str) -> (r: bool)
    ensures
        // A target is a glob exactly when it holds *, ?, [ or {
        r == holds_glob(value.spec_bytes()),
```

[`scope.rs:29-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L29-L31)

```rust
pub open spec fn holds_glob(n: Seq<u8>) -> bool {
    exists|i: int| 0 <= i < n.len() && glob_byte(#[trigger] n[i])
}
```

[`scope.rs:24-26`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L24-L26)

```rust
pub open spec fn glob_byte(b: u8) -> bool {
    b == 0x2a || b == 0x3f || b == 0x5b || b == 0x7b
}
```

**Tests**

<details>
<summary>Scenario: a target with * is a glob</summary>

```gherkin
@test @proved @spot_star_makes_a_glob
Scenario: a target with * is a glob
  Given the target "src/*.rs"
  When  has_glob reads it
  Then  it is a glob
```

</details>

<details>
<summary>Scenario: a target with none of * ? [ { is no glob</summary>

```gherkin
@test @proved @spot_plain_path_is_no_glob
Scenario: a target with none of * ? [ { is no glob
  Given the target "src/main.rs"
  When  has_glob reads it
  Then  it is no glob
```

</details>

<details>
<summary>Scenario: src/main.rs isn't a glob</summary>

```gherkin
@test @refuted @refute_plain_path_is_a_glob
Scenario: src/main.rs isn't a glob
  Given the target "src/main.rs"
  When  a proof claims it is a glob
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a target with { is a glob</summary>

```gherkin
@test @proved @spot_brace_makes_a_glob
Scenario: a target with { is a glob
  Given the target "{a,b}.ts"
  When  has_glob reads it
  Then  it is a glob
```

</details>

</details>

<details>
<summary>A search goes inside node_modules folders only when a part of its target, split at / or \\, is node_modules</summary>

```mermaid
flowchart LR
  A["a/node_modules/b"] -->|a part is node_modules| A1["searched inside"]
  B["a, backslash, node_modules"] -->|backslash splits parts too| B1["searched inside"]
  C["node_modules2/x"] -->|no part is exactly node_modules| C1["kept out"]
```

**Caption:** mentions_node_modules finds the node_modules part in a/node_modules/b and after a backslash, and none in node_modules2/x.

**Formal spec**

[`scope.rs:111-114`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L111-L114)

```rust
pub fn mentions_node_modules(target: &str) -> (r: bool)
    ensures
        // A search goes inside node_modules folders only when a part of its target, split at / or \\, is node_modules
        r == names_node_modules(target.spec_bytes()),
```

[`scope.rs:48-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L48-L50)

```rust
pub open spec fn names_node_modules(n: Seq<u8>) -> bool {
    exists|i: int| node_modules_at(n, i)
}
```

[`scope.rs:39-45`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L39-L45)

```rust
pub open spec fn node_modules_at(n: Seq<u8>, i: int) -> bool {
    &&& 0 <= i
    &&& i + 12 <= n.len()
    &&& i == 0 || separator(n[i - 1])
    &&& i + 12 == n.len() || separator(n[i + 12])
    &&& n.subrange(i, i + 12) == b"node_modules"@
}
```

[`scope.rs:34-36`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L34-L36)

```rust
pub open spec fn separator(b: u8) -> bool {
    b == 0x2f || b == 0x5c
}
```

**Tests**

<details>
<summary>Scenario: a target with a node_modules part names it</summary>

```gherkin
@test @proved @spot_node_modules_part_is_named
Scenario: a target with a node_modules part names it
  Given the target "a/node_modules/b"
  When  mentions_node_modules reads it
  Then  it names node_modules
```

</details>

<details>
<summary>Scenario: a/node_modules/b names node_modules</summary>

```gherkin
@test @refuted @refute_node_modules_part_is_missed
Scenario: a/node_modules/b names node_modules
  Given the target "a/node_modules/b"
  When  a proof claims it doesn't
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a node_modules part after a backslash counts</summary>

```gherkin
@test @proved @spot_backslash_separates_parts
Scenario: a node_modules part after a backslash counts
  Given the target "a\\node_modules"
  When  mentions_node_modules reads it
  Then  it names node_modules
```

</details>

<details>
<summary>Scenario: node_modules2 is no node_modules part</summary>

```gherkin
@test @proved @spot_node_modules_as_a_prefix_is_no_part
Scenario: node_modules2 is no node_modules part
  Given the target "node_modules2/x"
  When  mentions_node_modules reads it
  Then  it doesn't name node_modules
```

</details>

<details>
<summary>Scenario: node_modules2 isn't node_modules</summary>

```gherkin
@test @refuted @refute_node_modules_as_a_prefix_is_a_part
Scenario: node_modules2 isn't node_modules
  Given the target "node_modules2/x"
  When  a proof claims it names node_modules
  Then  Verus refuses the claim
```

</details>

</details>

<details>
<summary>A glob's base is its path's components up to the first one that holds a glob byte</summary>

```mermaid
flowchart LR
  A["src, *.rs"] -->|*.rs holds a glob byte| A1["base: src, 1 part"]
  B["src, lib"] -->|no part holds one| B1["base: src/lib, 2 parts"]
```

**Caption:** glob_free_prefix stops src/*.rs's base before *.rs, at 1 part, and keeps both parts of src/lib.

**Formal spec**

[`scope.rs:145-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L145-L150)

```rust
pub fn glob_free_prefix(parts: &[String]) -> (r: usize)
    ensures
        // A glob's base is its path's components up to the first one that holds a glob byte
        r <= parts@.len(),
        forall|k: int| 0 <= k < r ==> !holds_glob(encode_utf8(#[trigger] parts@[k]@)),
        r < parts@.len() ==> holds_glob(encode_utf8(parts@[r as int]@)),
```

**Tests**

<details>
<summary>Scenario: src/*.rs's base is src</summary>

```gherkin
@test @proved @spot_glob_base_stops_at_the_first_glob_part
Scenario: src/*.rs's base is src
  Given the parts "src" and "*.rs"
  When  glob_free_prefix counts them
  Then  1 part makes the base
```

</details>

<details>
<summary>Scenario: src/*.rs's base isn't the whole path</summary>

```gherkin
@test @refuted @refute_glob_base_takes_every_part
Scenario: src/*.rs's base isn't the whole path
  Given the parts "src" and "*.rs"
  When  a proof claims 2 parts make the base
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: with no glob part, every part is the base</summary>

```gherkin
@test @proved @spot_glob_base_of_a_path_with_no_glob_is_every_part
Scenario: with no glob part, every part is the base
  Given the parts "src" and "lib"
  When  glob_free_prefix counts them
  Then  2 parts make the base
```

</details>

<details>
<summary>Scenario: src/lib's base keeps lib</summary>

```gherkin
@test @refuted @refute_glob_base_of_a_path_with_no_glob_stops_early
Scenario: src/lib's base keeps lib
  Given the parts "src" and "lib"
  When  a proof claims 1 part makes the base
  Then  Verus refuses the claim
```

</details>

</details>

<details>
<summary>An empty target is skipped, a target with a glob byte is read as a glob, and any other as a file or folder's path</summary>

```mermaid
flowchart LR
  A["empty target"] --> A1["Skip"]
  B["src/**/*.rs"] -->|holds *| B1["Glob, node_modules false"]
  C["node_modules"] -->|no glob byte| C1["Named, node_modules true"]
```

**Caption:** scope_of skips an empty target, reads src/**/*.rs as a glob kept out of node_modules folders, and node_modules as that folder's path, searched inside.

**Formal spec**

[`scope.rs:170-179`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/natives/kernel/src/scope.rs#L170-L179)

```rust
pub fn scope_of(trimmed: &str) -> (r: Scope)
    ensures
        // An empty target is skipped, a target with a glob byte is read as a glob, and any other as a file or folder's path
        trimmed.spec_bytes().len() == 0 ==> r is Skip,
        trimmed.spec_bytes().len() > 0 && holds_glob(trimmed.spec_bytes()) ==> r == (Scope::Glob {
            node_modules: names_node_modules(trimmed.spec_bytes()),
        }),
        trimmed.spec_bytes().len() > 0 && !holds_glob(trimmed.spec_bytes()) ==> r == (Scope::Named {
            node_modules: names_node_modules(trimmed.spec_bytes()),
        }),
```

**Tests**

<details>
<summary>Scenario: an empty target is skipped</summary>

```gherkin
@test @proved @spot_empty_target_is_skipped
Scenario: an empty target is skipped
  Given the trimmed target ""
  When  scope_of decides
  Then  it is Skip
```

</details>

<details>
<summary>Scenario: a glob is read as a glob, outside node_modules folders</summary>

```gherkin
@test @proved @spot_glob_target_is_searched_under_its_base
Scenario: a glob is read as a glob, outside node_modules folders
  Given the trimmed target "src/**/*.rs"
  When  scope_of decides
  Then  it is Glob with node_modules false
```

</details>

<details>
<summary>Scenario: src/**/*.rs isn't read as one path</summary>

```gherkin
@test @refuted @refute_glob_target_is_read_as_a_path
Scenario: src/**/*.rs isn't read as one path
  Given the trimmed target "src/**/*.rs"
  When  a proof claims it is Named
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: a target that is node_modules is read as that folder, inside it</summary>

```gherkin
@test @proved @spot_node_modules_folder_is_searched_inside
Scenario: a target that is node_modules is read as that folder, inside it
  Given the trimmed target "node_modules"
  When  scope_of decides
  Then  it is Named with node_modules true
```

</details>

<details>
<summary>Scenario: a target that is node_modules goes inside it</summary>

```gherkin
@test @refuted @refute_node_modules_folder_is_searched_without_it
Scenario: a target that is node_modules goes inside it
  Given the trimmed target "node_modules"
  When  a proof claims it is Named with node_modules false
  Then  Verus refuses the claim
```

</details>

<details>
<summary>Scenario: the kernel scope agrees with the rules it replaced</summary>

```gherkin
@integration @passed
Scenario: the kernel scope agrees with the rules it replaced
  Given every target joined from up to 4 of 14 pieces (globs, / and \\, node_modules2, ., .., é, white space)
  When  the module's test trims it and compares scope_of, has_glob, mentions_node_modules and glob_base with the replaced functions
  Then  each decision and each glob base is the same
```

</details>

</details>

# Glossary

[Glossary](../../../glossary.md)
