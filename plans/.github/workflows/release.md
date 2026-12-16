Status: draft

# `release.yml` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Checks and installs all eight archives for a pushed bare tag before publishing them on GitHub with SHA256SUMS and build provenance.
- **Entrypoints:**
  - `release.yml` → `release`, `archiveDifferences`, `isReleaseTag`: Checks and installs all eight archives for a pushed bare tag before publishing them on GitHub with SHA256SUMS and build provenance.

[Module](__plan__.md) · [Research](../../../research/.github/workflows/release.md) · [Proof strategy](../../../research/.github/workflows/release.md#proof-strategy) · [Source](../../../.github/workflows/release.yml)

[PDD Kit scope and limits](../../../research/verification-scope.md)

**Conditions and security:** Only publish a release for a matching tag after all platform archives pass their install checks.

Related operations: [`install.sh`](../../scripts/install/install.md).

## Decisions

[Review: PDD Kit](../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `release.yml` → [`release`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L1-L573), [`archiveDifferences`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L314-L324), `isReleaseTag`

- **Description:** Checks and installs all eight archives for a pushed bare tag before publishing them on GitHub with SHA256SUMS and build provenance.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`release-rules.ts:314-324`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L314-L324)

```typescript
export function archiveDifferences(a: ArchiveEntry[], b: ArchiveEntry[]): ArchiveDifference[] {
  //@ requires forall(i: nat, forall(j: nat, i < j && j < a.length ==> a[i].name !== a[j].name))
  //@ requires forall(i: nat, forall(j: nat, i < j && j < b.length ==> b[i].name !== b[j].name))
  // Two release archives compare equal apart from the native module only when every other entry matches in name, kind, mode and bytes
  //@ ensures \result.length === 0 ==> forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i])))
  //@ ensures \result.length === 0 ==> forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && sameEntry(a[i], b[j])))
  //@ ensures \result.length === 0 ==> (moduleCount(a, a.length) === 1 && moduleCount(b, b.length) === 1)
  //@ ensures \result.length === 0 ==> (forall(i: nat, i < a.length ==> isShippableEntry(a[i])) && forall(j: nat, j < b.length ==> isShippableEntry(b[j])))
  //@ ensures \result.length === 0 ==> forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> (a[i].name !== b[j].name && a[i].content !== b[j].content)))
  // Note: and the converse: two archives that hold the same entries, but each its own native module, compare equal.
  //@ ensures (forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i]))) && forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && sameEntry(a[i], b[j]))) && moduleCount(a, a.length) === 1 && moduleCount(b, b.length) === 1 && forall(i: nat, i < a.length ==> isShippableEntry(a[i])) && forall(j: nat, j < b.length ==> isShippableEntry(b[j])) && forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> (a[i].name !== b[j].name && a[i].content !== b[j].content)))) ==> \result.length === 0
```

[`release-rules.ts:387-389`](https://github.com/githubnext/pdd-kit/blob/39afb8e719c2a9b95a38080bfa7170791805319f/packages/core/src/release-rules.ts#L387-L389)

```typescript
export function isReleaseTag(tag: string): boolean {
  // The release notes take a bare version as the tag, except for the checkout's placeholder 0.0.0
  //@ ensures \result === (tag !== "0.0.0" && isReleaseVersion(tag))
```

</details>

### Invariants

<details>
<summary>The workflow checks the tagged commit for 0.0.0 and writes the tag's version only in each build's copy</summary>

```mermaid
flowchart LR
    repo["commit from main tagged 0.0.1"] --> check{"all PDD Kit versions at 0.0.0?"}
    check -->|no| stop["stop before the build"]
    check -->|yes| tag{"bare release tag?"}
    tag -->|no| stop
    tag -->|0.0.1| build["write 0.0.1 in each build's copy"]
    build --> tree["save that tree for git archive"]
```

**Caption:** The [version check](https://github.com/githubnext/pdd-kit/blob/7e1a3ea79d79d4e7c0cb9ff457a195ca74a4dee9/scripts/release-version.mjs#L155-L163) reads 0.0.1 from the first release tag while main keeps 0.0.0. [Each build](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L177-L185) writes 0.0.1 into its own copy before it runs npm.

**Tests**

<details>
<summary>Scenario: the repository carries the checkout version</summary>

```gherkin
@integration @passed
Scenario: the repository carries the checkout version
  Given the repository's tracked manifests, lockfiles, native crate and loader
  When  release-version.mjs checks them for 0.0.0
  Then  it exits 0
```

</details>

<details>
<summary>Scenario: a release number throughout the checkout still fails</summary>

```gherkin
@integration @passed
Scenario: a release number throughout the checkout still fails
  Given every version in the test checkout is 0.0.1
  When  release-version.mjs checks the checkout
  Then  it exits 1, names package.json and points to --set 0.0.0
```

</details>

<details>
<summary>Scenario: a plugin in a hidden folder still carries 0.1.0</summary>

```gherkin
@integration @passed
Scenario: a plugin in a hidden folder still carries 0.1.0
  Given the checkout uses 0.0.0 except for the Claude Code plugin
  When  release-version.mjs checks the checkout
  Then  it exits 1 and names the plugin's manifest, 0.1.0 and --set 0.0.0
```

</details>

<details>
<summary>Scenario: the dependency in a compact manifest still gets the checkout version</summary>

```gherkin
@integration @passed
Scenario: the dependency in a compact manifest still gets the checkout version
  Given the root package.json names @githubnext/pdd-kit-core 0.1.0 with no spaces around the colon
  When  release-version.mjs checks it and then runs with --set 0.0.0
  Then  the check names the dependency and 0.1.0
  And   --set writes 0.0.0 without adding spaces
```

</details>

<details>
<summary>Scenario: the npm lockfile names the wrong workspace version</summary>

```gherkin
@integration @passed
Scenario: the npm lockfile names the wrong workspace version
  Given the root package in package-lock.json requires @githubnext/pdd-kit-core 0.1.0 instead of 0.0.0
  When  release-version.mjs checks the checkout
  Then  it exits 1 and names the lockfile, the dependency and 0.1.0
```

</details>

<details>
<summary>Scenario: the npm lockfile omits a workspace dependency</summary>

```gherkin
@integration @passed
Scenario: the npm lockfile omits a workspace dependency
  Given the root package requires @githubnext/pdd-kit-core 0.0.0 but package-lock.json omits the dependency
  When  release-version.mjs checks the checkout
  Then  it exits 1 and names the lockfile and @githubnext/pdd-kit-core
```

</details>

<details>
<summary>Scenario: the native loader expects another version</summary>

```gherkin
@integration @passed
Scenario: the native loader expects another version
  Given packages/natives/index.js checks for 0.1.0 instead of 0.0.0
  When  release-version.mjs checks the checkout
  Then  it exits 1 and names packages/natives/index.js and 0.1.0
```

</details>

<details>
<summary>Scenario: the loader's message alone does not establish its version</summary>

```gherkin
@integration @passed
Scenario: the loader's message alone does not establish its version
  Given the message names 0.0.0 but the loader compares bindingPackageVersion without stripping build metadata
  When  release-version.mjs checks the checkout
  Then  it exits 1 and reports no version for the loader's check
```

</details>

<details>
<summary>Scenario: reading a release tag leaves the checkout at 0.0.0</summary>

```gherkin
@integration @passed
Scenario: reading a release tag leaves the checkout at 0.0.0
  Given a checkout at 0.0.0
  When  release-version.mjs reads 0.0.1 and then 0.2.0-rc.1
  Then  the first call prints version=0.0.1 and prerelease=false
  And   the second prints version=0.2.0-rc.1 and prerelease=true
  And   the checkout still passes the check for 0.0.0
```

</details>

<details>
<summary>Scenario: a tag the workflow cannot use gives no version to the build</summary>

```gherkin
@integration @passed
Scenario: a tag the workflow cannot use gives no version to the build
  Given 0.0.0, v0.1.0-alpha.3, 0.0.1-rc..1 or 0.0.1 followed by a newline and prerelease=true
  When  release-version.mjs checks the tag
  Then  it exits 1 and writes nothing to standard output
```

</details>

<details>
<summary>Scenario: --set changes PDD Kit's versions and can restore 0.0.0</summary>

```gherkin
@integration @passed
Scenario: --set changes PDD Kit's versions and can restore 0.0.0
  Given a test checkout at 0.1.0
  When  release-version.mjs runs with --set 0.2.0-rc.1
  Then  the root package, its PDD Kit dependency, the plugin, both lockfiles and the native loader name 0.2.0-rc.1
  And   the registry package, workspace link and test fixture keep their values
  And   after --set 0.0.0 the checkout passes the version check
```

</details>

<details>
<summary>Scenario: --set refuses an incomplete version</summary>

```gherkin
@integration @passed
Scenario: --set refuses an incomplete version
  Given a test checkout at 0.2.0
  When  release-version.mjs runs with --set 0.2
  Then  it exits 2 and leaves the root package.json unchanged
```

</details>

</details>

<details>
<summary>Each archive carries the tag's version and its platform's native module, without tests, CI files, proof files or native sources</summary>

```mermaid
flowchart LR
    tag["tag 0.0.1, checkout 0.0.0"] --> stamp["write 0.0.1 in the build's copy"]
    stamp --> files["git archive of the saved tree, without development files"]
    stamp --> build["build pdd-kit-natives.linux-x64-gnu.node"]
    files --> tar["pdd-kit-0.0.1-linux-x64.tar.gz"]
    build --> tar
```

**Caption:** The build saves the files with version 0.0.1 before it installs dependencies or compiles the native module. It [packs that snapshot](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/.github/workflows/release.yml#L239-L248) with the module, not the checkout at 0.0.0.

**Tests**

<details>
<summary>Scenario: the release build checks each archive's contents</summary>

```gherkin
@integration @passed
Scenario: the release build checks each archive's contents
  Given a release run on a pull request
  When  the build job packs each archive
  Then  it holds the native module but no tests, workflows, native sources or packages/natives/kernel
```

</details>

<details>
<summary>Scenario: the archive ships the Lean file PDD Kit runs but not the proofs of PDD Kit</summary>

```gherkin
@integration @passed
Scenario: the archive ships the Lean file PDD Kit runs but not the proofs of PDD Kit
  Given the tracked files and the paths that git archive packs
  When  the test compares both lists
  Then  the archive includes PddKitAudit.lean
  And   it excludes .pdd-kit, models, the Lake files, generated Lean files, proofs and proof tests
```

</details>

<details>
<summary>Scenario: the Linux x64 archive reports the tag's version</summary>

```gherkin
@integration @passed
Scenario: the Linux x64 archive reports the tag's version
  Given a Linux x64 build with version 0.0.1
  When  the build unpacks and installs pdd-kit-0.0.1-linux-x64.tar.gz
  Then  pdd-kit --version reports pdd-kit 0.0.1
  And   pdd-kit mcp answers an ast_grep call
```

</details>

</details>

<details>
<summary>Only a pushed release tag publishes the archives, after the workflow lists their checksums, attests their build provenance and checks each install</summary>

```mermaid
flowchart LR
    build["8 archives"] --> sums["SHA256SUMS: 8 lines"] --> tag{"pushed release tag?"}
    tag -->|yes| attest["attest the archives and add the bundle's checksum"] --> check["check each install and verify provenance"]
    check -->|all pass| pub["GitHub Release"]
    check -->|failure or skipped install| stop["no release"]
    tag -->|no| trial["check installs without attestations"] --> stop
```

**Caption:** A push of 0.0.1 adds the provenance bundle's checksum as the ninth line in SHA256SUMS before the [install checks](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/tests/release-install.test.ts#L83-L123). Pull requests and manual branch runs publish nothing.

**Tests**

<details>
<summary>Scenario: the first bare tag publishes only after all eight platforms pass</summary>

```gherkin
@integration @planned
Scenario: the first bare tag publishes only after all eight platforms pass
  Given a push of tag 0.0.1
  When  the workflow builds for x64 and arm64 on Linux with glibc, Linux with musl, macOS and Windows
  Then  it attests all eight archives and adds the provenance bundle's checksum to SHA256SUMS
  And   each installer must verify provenance and install a working pdd-kit 0.0.1 with ast_grep
  And   only after every install passes does the workflow publish the eight archives, the bundle and SHA256SUMS on GitHub
  And   it marks 0.0.1 as the latest release and publishes no npm packages
```

</details>

<details>
<summary>Scenario: a prerelease does not replace the latest stable release</summary>

```gherkin
@integration @planned
Scenario: a prerelease does not replace the latest stable release
  Given a push of tag 0.2.0-rc.1
  When  all the install checks pass
  Then  the workflow creates the GitHub Release with --prerelease and --latest=false
```

</details>

<details>
<summary>Scenario: a pull request or manual branch run tests 0.0.1 without publishing it</summary>

```gherkin
@integration @planned
Scenario: a pull request or manual branch run tests 0.0.1 without publishing it
  Given a pull request that starts the release workflow or a manual run on a branch
  When  the workflow builds and installs the archives
  Then  the installers check the archives for 0.0.1 against SHA256SUMS
  And   the workflow neither attests the archives nor publishes a release
```

</details>

<details>
<summary>Scenario: the Bash installer uses the Linux x64 build before publication</summary>

```gherkin
@integration @passed
Scenario: the Bash installer uses the Linux x64 build before publication
  Given the Linux x64 archive for 0.0.1 and a stand-in for gh that serves it without attestations
  When  the release test runs install.sh in a temporary home
  Then  the installed command reports pdd-kit 0.0.1
  And   the installed pdd-kit mcp finds add through ast_grep
```

</details>

<details>
<summary>Scenario: the install check cannot substitute a prefixed tag</summary>

```gherkin
@integration @passed
Scenario: the install check cannot substitute a prefixed tag
  Given the install test serves the build for 0.2.0
  When  the test requests SHA256SUMS for v0.2.0
  Then  the stand-in for gh exits 1 and says it cannot find release v0.2.0
```

</details>

<details>
<summary>Scenario: the install check keeps an older release's exact tag</summary>

```gherkin
@integration @passed
Scenario: the install check keeps an older release's exact tag
  Given the install test serves the published release v0.1.0-alpha.3
  When  the test requests SHA256SUMS for v0.1.0-alpha.3
  Then  the stand-in for gh returns that release's test file
```

</details>

<details>
<summary>Scenario: a branch forwards the provenance check for a published release</summary>

```gherkin
@integration @passed
Scenario: a branch forwards the provenance check for a published release
  Given a branch run with a published release and the option for builds without attestations
  When  the test asks the stand-in for gh attestation verify --help
  Then  it passes the request to the test's gh and returns its exit code 7
```

</details>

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

<details>
<summary>Two release archives compare equal apart from the native module only when every other entry matches in name, kind, mode and bytes</summary>

```mermaid
flowchart LR
  A["README.md same, gnu module vs musl module"] -->|only the native modules differ| A1["equal"]
  B["bin/pdd-kit 0755 vs 0644, same bytes"] -->|mode differs| B1["differ"]
  C["CLAUDE.md a link vs a file, same bytes"] -->|kind differs| C1["differ"]
  D["extra.md in the folder alone"] -->|name only one side| D1["differ"]
  E["gnu and musl modules, same bytes"] -->|a copied module| E1["differ"]
```

**Caption:** archiveDifferences finds no difference only when the two archives differ in nothing but their own native modules: a lost executable bit, a link for a file, a file on one side only or a copied module each makes them differ.

**Formal spec**

[`release-rules.ts:314-324`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L314-L324)

```typescript
export function archiveDifferences(a: ArchiveEntry[], b: ArchiveEntry[]): ArchiveDifference[] {
  //@ requires forall(i: nat, forall(j: nat, i < j && j < a.length ==> a[i].name !== a[j].name))
  //@ requires forall(i: nat, forall(j: nat, i < j && j < b.length ==> b[i].name !== b[j].name))
  // Two release archives compare equal apart from the native module only when every other entry matches in name, kind, mode and bytes
  //@ ensures \result.length === 0 ==> forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i])))
  //@ ensures \result.length === 0 ==> forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && sameEntry(a[i], b[j])))
  //@ ensures \result.length === 0 ==> (moduleCount(a, a.length) === 1 && moduleCount(b, b.length) === 1)
  //@ ensures \result.length === 0 ==> (forall(i: nat, i < a.length ==> isShippableEntry(a[i])) && forall(j: nat, j < b.length ==> isShippableEntry(b[j])))
  //@ ensures \result.length === 0 ==> forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> (a[i].name !== b[j].name && a[i].content !== b[j].content)))
  // Note: and the converse: two archives that hold the same entries, but each its own native module, compare equal.
  //@ ensures (forall(i: nat, i < a.length && !isNativeModuleName(a[i].name) ==> exists(j: nat, j < b.length && sameEntry(b[j], a[i]))) && forall(j: nat, j < b.length && !isNativeModuleName(b[j].name) ==> exists(i: nat, i < a.length && sameEntry(a[i], b[j]))) && moduleCount(a, a.length) === 1 && moduleCount(b, b.length) === 1 && forall(i: nat, i < a.length ==> isShippableEntry(a[i])) && forall(j: nat, j < b.length ==> isShippableEntry(b[j])) && forall(i: nat, forall(j: nat, i < a.length && j < b.length && isNativeModule(a[i]) && isNativeModule(b[j]) ==> (a[i].name !== b[j].name && a[i].content !== b[j].content)))) ==> \result.length === 0
```

[`release-rules.ts:107-110`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L107-L110)

```typescript
//@ pure
export function sameEntry(x: ArchiveEntry, y: ArchiveEntry): boolean {
  return x.name === y.name && x.kind === y.kind && x.mode === y.mode && x.content === y.content;
}
```

[`release-rules.ts:86-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L86-L96)

```typescript
//@ pure
export function isNativeModuleName(name: string): boolean {
  // Note: a call is the rule itself, which the loops' proofs rely on.
  //@ ensures \result === isNativeModuleName(name)
  return (
    name.length > 38 &&
    name.slice(0, 33) === "packages/natives/pdd-kit-natives." &&
    name.slice(name.length - 5, name.length) === ".node" &&
    name.slice(33, name.length - 5).indexOf("/") < 0
  );
}
```

[`release-rules.ts:99-104`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L99-L104)

```typescript
//@ pure
export function isNativeModule(entry: ArchiveEntry): boolean {
  // Note: a call is the rule itself, which the loops' proofs rely on.
  //@ ensures \result === isNativeModule(entry)
  return isNativeModuleName(entry.name) && entry.kind === "file";
}
```

[`release-rules.ts:113-119`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L113-L119)

```typescript
//@ pure
export function moduleCount(entries: ArchiveEntry[], n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0 || n > entries.length) return 0;
  return moduleCount(entries, n - 1) + (isNativeModule(entries[n - 1]!) ? 1 : 0);
}
```

[`release-rules.ts:152-157`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L152-L157)

```typescript
//@ pure
export function isShippableEntry(entry: ArchiveEntry): boolean {
  // Note: a call is the rule itself, which the loops' proofs rely on.
  //@ ensures \result === isShippableEntry(entry)
  return (entry.kind === "file" || entry.kind === "link") && (!isNativeModuleName(entry.name) || entry.kind === "file");
}
```

[`release-rules.ts:62-64`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L62-L64)

```typescript
export function shippedPath(path: string): boolean {
  // Note: the rule itself, which the spot functions below rely on.
  //@ ensures \result === (path.slice(0, 24) !== "packages/natives/vendor/" || baseNameOf(path, path.length).slice(0, 7) === "LICENSE" || baseNameOf(path, path.length).slice(0, 6) === "NOTICE")
```

[`release-rules.ts:75-78`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/release-rules.ts#L75-L78)

```typescript
export function mentionedMarkersIn(text: string): string[] {
  //@ ensures \result.length === (text.indexOf("gh-release-" + "shim") >= 0 ? 1 : 0) + (text.indexOf("PDD_KIT_RELEASE_" + "TEST") >= 0 ? 1 : 0)
  //@ ensures text.indexOf("gh-release-" + "shim") >= 0 ==> \result.length >= 1 && \result[0] === "gh-release-" + "shim"
  //@ ensures text.indexOf("PDD_KIT_RELEASE_" + "TEST") >= 0 ==> \result.length >= 1 && \result[\result.length - 1] === "PDD_KIT_RELEASE_" + "TEST"
```

**Tests**

<details>
<summary>Scenario: the same files, each archive with its own native module</summary>

```gherkin
@test @proved @spotOwnModulesEqual
Scenario: the same files, each archive with its own native module
  Given README.md the same in both, a module pdd-kit-natives.linux-x64-gnu.node in one and a module pdd-kit-natives.linux-x64-musl.node in the other
  When  the two archives are compared
  Then  they compare equal
```

</details>

<details>
<summary>Scenario: the same files, each archive with its own native module: the wrong answer</summary>

```gherkin
@test @refuted @refuteOwnModulesEqual
Scenario: the same files, each archive with its own native module: the wrong answer
  Given README.md the same in both, a module pdd-kit-natives.linux-x64-gnu.node in one and a module pdd-kit-natives.linux-x64-musl.node in the other
  When  the two archives are compared
  Then  Lean can't prove they differ
```

</details>

<details>
<summary>Scenario: a file whose bytes differ</summary>

```gherkin
@test @proved @spotBytesDiffer
Scenario: a file whose bytes differ
  Given README.md with other bytes in each archive
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: a file whose bytes differ: the wrong answer</summary>

```gherkin
@test @refuted @refuteBytesDiffer
Scenario: a file whose bytes differ: the wrong answer
  Given README.md with other bytes in each archive
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: a file whose permission bits differ, such as a lost executable bit</summary>

```gherkin
@test @proved @spotModeDiffers
Scenario: a file whose permission bits differ, such as a lost executable bit
  Given bin/pdd-kit at 0755 in the sibling and 0644 in the folder, the same bytes
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: a file whose permission bits differ, such as a lost executable bit: the wrong answer</summary>

```gherkin
@test @refuted @refuteModeDiffers
Scenario: a file whose permission bits differ, such as a lost executable bit: the wrong answer
  Given bin/pdd-kit at 0755 in the sibling and 0644 in the folder, the same bytes
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: a link where the sibling has a file</summary>

```gherkin
@test @proved @spotLinkForFile
Scenario: a link where the sibling has a file
  Given CLAUDE.md a link in one archive and a file with the same bytes in the other
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: a link where the sibling has a file: the wrong answer</summary>

```gherkin
@test @refuted @refuteLinkForFile
Scenario: a link where the sibling has a file: the wrong answer
  Given CLAUDE.md a link in one archive and a file with the same bytes in the other
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: a file only the folder holds</summary>

```gherkin
@test @proved @spotExtraFile
Scenario: a file only the folder holds
  Given extra.md in the folder alone
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: a file only the folder holds: the wrong answer</summary>

```gherkin
@test @refuted @refuteExtraFile
Scenario: a file only the folder holds: the wrong answer
  Given extra.md in the folder alone
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: two native modules with the same bytes</summary>

```gherkin
@test @proved @spotCopiedModule
Scenario: two native modules with the same bytes
  Given a module pdd-kit-natives.linux-x64-gnu.node and a module pdd-kit-natives.linux-x64-musl.node with the same bytes
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: two native modules with the same bytes: the wrong answer</summary>

```gherkin
@test @refuted @refuteCopiedModule
Scenario: two native modules with the same bytes: the wrong answer
  Given a module pdd-kit-natives.linux-x64-gnu.node and a module pdd-kit-natives.linux-x64-musl.node with the same bytes
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: the same native module in both</summary>

```gherkin
@test @proved @spotSameModule
Scenario: the same native module in both
  Given a module pdd-kit-natives.linux-x64-gnu.node in both archives, with other bytes
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: the same native module in both: the wrong answer</summary>

```gherkin
@test @refuted @refuteSameModule
Scenario: the same native module in both: the wrong answer
  Given a module pdd-kit-natives.linux-x64-gnu.node in both archives, with other bytes
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: an archive with two native modules</summary>

```gherkin
@test @proved @spotTwoModules
Scenario: an archive with two native modules
  Given a module pdd-kit-natives.linux-x64-gnu.node in the sibling, and two modules in the folder
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: an archive with two native modules: the wrong answer</summary>

```gherkin
@test @refuted @refuteTwoModules
Scenario: an archive with two native modules: the wrong answer
  Given a module pdd-kit-natives.linux-x64-gnu.node in the sibling, and two modules in the folder
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: a link under a native module's name</summary>

```gherkin
@test @proved @spotLinkedModule
Scenario: a link under a native module's name
  Given a module pdd-kit-natives.linux-x64-gnu.node in the sibling, and a link named like a module pdd-kit-natives.linux-x64-musl.node in the folder
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: a link under a native module's name: the wrong answer</summary>

```gherkin
@test @refuted @refuteLinkedModule
Scenario: a link under a native module's name: the wrong answer
  Given a module pdd-kit-natives.linux-x64-gnu.node in the sibling, and a link named like a module pdd-kit-natives.linux-x64-musl.node in the folder
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: a pipe, even in both archives</summary>

```gherkin
@test @proved @spotPipeInBoth
Scenario: a pipe, even in both archives
  Given a pipe named pipe in both archives
  When  the two archives are compared
  Then  they differ
```

</details>

<details>
<summary>Scenario: a pipe, even in both archives: the wrong answer</summary>

```gherkin
@test @refuted @refutePipeInBoth
Scenario: a pipe, even in both archives: the wrong answer
  Given a pipe named pipe in both archives
  When  the two archives are compared
  Then  Lean can't prove they compare equal
```

</details>

<details>
<summary>Scenario: a vendored grammar's source</summary>

```gherkin
@test @proved @spotGrammarSourceLeftOut
Scenario: a vendored grammar's source
  Given the path packages/natives/vendor/tree-sitter-rust/src/parser.c
  When  the path rule decides whether it ships
  Then  it stays out
```

</details>

<details>
<summary>Scenario: a vendored grammar's source: the wrong answer</summary>

```gherkin
@test @refuted @refuteGrammarSourceLeftOut
Scenario: a vendored grammar's source: the wrong answer
  Given the path packages/natives/vendor/tree-sitter-rust/src/parser.c
  When  the path rule decides whether it ships
  Then  Lean can't prove it ships
```

</details>

<details>
<summary>Scenario: a vendored grammar's license</summary>

```gherkin
@test @proved @spotGrammarLicenseShips
Scenario: a vendored grammar's license
  Given the path packages/natives/vendor/tree-sitter-rust/LICENSE-MIT
  When  the path rule decides whether it ships
  Then  it ships
```

</details>

<details>
<summary>Scenario: a vendored grammar's license: the wrong answer</summary>

```gherkin
@test @refuted @refuteGrammarLicenseShips
Scenario: a vendored grammar's license: the wrong answer
  Given the path packages/natives/vendor/tree-sitter-rust/LICENSE-MIT
  When  the path rule decides whether it ships
  Then  Lean can't prove it stays out
```

</details>

<details>
<summary>Scenario: a source under a folder named LICENSE</summary>

```gherkin
@test @proved @spotLicenseFolderLeftOut
Scenario: a source under a folder named LICENSE
  Given the path packages/natives/vendor/LICENSE/parser.c
  When  the path rule decides whether it ships
  Then  it stays out
```

</details>

<details>
<summary>Scenario: a source under a folder named LICENSE: the wrong answer</summary>

```gherkin
@test @refuted @refuteLicenseFolderLeftOut
Scenario: a source under a folder named LICENSE: the wrong answer
  Given the path packages/natives/vendor/LICENSE/parser.c
  When  the path rule decides whether it ships
  Then  Lean can't prove it ships
```

</details>

<details>
<summary>Scenario: a file outside the vendored grammars</summary>

```gherkin
@test @proved @spotOtherFileShips
Scenario: a file outside the vendored grammars
  Given the path packages/core/src/cli.ts
  When  the path rule decides whether it ships
  Then  it ships
```

</details>

<details>
<summary>Scenario: a file outside the vendored grammars: the wrong answer</summary>

```gherkin
@test @refuted @refuteOtherFileShips
Scenario: a file outside the vendored grammars: the wrong answer
  Given the path packages/core/src/cli.ts
  When  the path rule decides whether it ships
  Then  Lean can't prove it stays out
```

</details>

<details>
<summary>Scenario: a text naming the stand-in for gh</summary>

```gherkin
@test @proved @spotOneMarkerCount
Scenario: a text naming the stand-in for gh
  Given the text run gh-release-shim first
  When  the marker rule reads it
  Then  it names one marker
```

</details>

<details>
<summary>Scenario: a text naming the stand-in for gh: the wrong answer</summary>

```gherkin
@test @refuted @refuteOneMarkerCount
Scenario: a text naming the stand-in for gh: the wrong answer
  Given the text run gh-release-shim first
  When  the marker rule reads it
  Then  Lean can't prove it names two
```

</details>

<details>
<summary>Scenario: the one marker such a text names</summary>

```gherkin
@test @proved @spotOneMarkerName
Scenario: the one marker such a text names
  Given the text run gh-release-shim first
  When  the marker rule reads it
  Then  the marker is gh-release-shim
```

</details>

<details>
<summary>Scenario: the one marker such a text names: the wrong answer</summary>

```gherkin
@test @refuted @refuteOneMarkerName
Scenario: the one marker such a text names: the wrong answer
  Given the text run gh-release-shim first
  When  the marker rule reads it
  Then  Lean can't prove it is PDD_KIT_RELEASE_TEST
```

</details>

<details>
<summary>Scenario: a text naming both markers, one twice</summary>

```gherkin
@test @proved @spotBothMarkersCount
Scenario: a text naming both markers, one twice
  Given the text PDD_KIT_RELEASE_TEST=1 gh-release-shim PDD_KIT_RELEASE_TEST
  When  the marker rule reads it
  Then  it names two markers
```

</details>

<details>
<summary>Scenario: a text naming both markers, one twice: the wrong answer</summary>

```gherkin
@test @refuted @refuteBothMarkersCount
Scenario: a text naming both markers, one twice: the wrong answer
  Given the text PDD_KIT_RELEASE_TEST=1 gh-release-shim PDD_KIT_RELEASE_TEST
  When  the marker rule reads it
  Then  Lean can't prove it names three
```

</details>

<details>
<summary>Scenario: the first of both markers</summary>

```gherkin
@test @proved @spotBothMarkersFirst
Scenario: the first of both markers
  Given the text PDD_KIT_RELEASE_TEST=1 gh-release-shim PDD_KIT_RELEASE_TEST
  When  the marker rule reads it
  Then  the first is gh-release-shim
```

</details>

<details>
<summary>Scenario: the first of both markers: the wrong answer</summary>

```gherkin
@test @refuted @refuteBothMarkersFirst
Scenario: the first of both markers: the wrong answer
  Given the text PDD_KIT_RELEASE_TEST=1 gh-release-shim PDD_KIT_RELEASE_TEST
  When  the marker rule reads it
  Then  Lean can't prove it is PDD_KIT_RELEASE_TEST
```

</details>

<details>
<summary>Scenario: the second of both markers</summary>

```gherkin
@test @proved @spotBothMarkersSecond
Scenario: the second of both markers
  Given the text PDD_KIT_RELEASE_TEST=1 gh-release-shim PDD_KIT_RELEASE_TEST
  When  the marker rule reads it
  Then  the second is PDD_KIT_RELEASE_TEST
```

</details>

<details>
<summary>Scenario: the second of both markers: the wrong answer</summary>

```gherkin
@test @refuted @refuteBothMarkersSecond
Scenario: the second of both markers: the wrong answer
  Given the text PDD_KIT_RELEASE_TEST=1 gh-release-shim PDD_KIT_RELEASE_TEST
  When  the marker rule reads it
  Then  Lean can't prove it is gh-release-shim
```

</details>

<details>
<summary>Scenario: a spot's file: its name, permission bits 0644 and its bytes as given</summary>

```gherkin
@test @proved @spotFile
Scenario: a spot's file: its name, permission bits 0644 and its bytes as given
  Given the name README.md and the bytes a
  When  spotFile makes the entry
  Then  it is the file README.md, at 0644, holding a
```

</details>

<details>
<summary>Scenario: a spot's native module for a platform, at 0755</summary>

```gherkin
@test @proved @spotModule
Scenario: a spot's native module for a platform, at 0755
  Given the platform linux-x64-gnu and the bytes m
  When  spotModule makes the entry
  Then  it is the file packages/natives/pdd-kit-natives.linux-x64-gnu.node, at 0755, holding m
```

</details>

<details>
<summary>Scenario: a spot's entry of any kind, with no permission bits</summary>

```gherkin
@test @proved @spotEntry
Scenario: a spot's entry of any kind, with no permission bits
  Given the name CLAUDE.md, the kind link and the target AGENTS.md
  When  spotEntry makes the entry
  Then  it is the link CLAUDE.md, with permission bits 0, to AGENTS.md
```

</details>

<details>
<summary>Scenario: compare passes two unpacked archives that differ only in their native module, and names every other difference</summary>

```gherkin
@integration @passed
Scenario: compare passes two unpacked archives that differ only in their native module, and names every other difference
  Given two unpacked archives on disk, glibc's and musl's
  When  release-archive.mjs compares them
  Then  it passes the pair that differ only in their native module
  And   it names a changed, a missing and an extra file, a shared module, a copied module and two modules
```

</details>

<details>
<summary>Scenario: compare reads a link as a link, never following it: one in only one archive, or to another target, is a difference</summary>

```gherkin
@integration @passed
Scenario: compare reads a link as a link, never following it: one in only one archive, or to another target, is a difference
  Given archives on disk holding links, names held as raw bytes and pipes
  When  release-archive.mjs compares them
  Then  a link in one only, to another target or for a file is a difference, and a pipe fails
```

</details>

<details>
<summary>Scenario: no file a release archive ships mentions the release test's stand-in for gh</summary>

```gherkin
@integration @passed
Scenario: no file a release archive ships mentions the release test's stand-in for gh
  Given the repository's files the pathspecs pack and the path rule keeps
  When  each is read
  Then  none names a marker
```

</details>

</details>

<details>
<summary>The release notes take a bare version as the tag, except for the checkout's placeholder 0.0.0</summary>

```mermaid
flowchart LR
  A["0.0.1"] --> A1["release tag"]
  B["0.2.0-rc.1"] --> B1["prerelease tag"]
  C["v0.0.1"] -->|leading v| R["refused"]
  D["0.0.0"] -->|checkout version| R
  E["02.0.0"] -->|leading 0| R
  F["0.2.0+build.1"] -->|build metadata| R
```

**Caption:** The tag is the version itself, such as 0.0.1 or 0.2.0-rc.1. Although 0.0.0 has the right form, the [release notes](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/scripts/release-notes.mjs#L9-L48) refuse it.

**Formal spec**

[`release-rules.ts:387-389`](https://github.com/githubnext/pdd-kit/blob/39afb8e719c2a9b95a38080bfa7170791805319f/packages/core/src/release-rules.ts#L387-L389)

```typescript
export function isReleaseTag(tag: string): boolean {
  // The release notes take a bare version as the tag, except for the checkout's placeholder 0.0.0
  //@ ensures \result === (tag !== "0.0.0" && isReleaseVersion(tag))
```

[`release-rules.ts:394-397`](https://github.com/githubnext/pdd-kit/blob/39afb8e719c2a9b95a38080bfa7170791805319f/packages/core/src/release-rules.ts#L394-L397)

```typescript
export function releaseTagOf(version: string): string {
  // Note: the identity function used by the release tag examples.
  //@ ensures isReleaseTag(\result) === (version !== "0.0.0" && isReleaseVersion(version))
  //@ ensures \result === version
```

[`release-rules.ts:368-384`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/packages/core/src/release-rules.ts#L368-L384)

```typescript
//@ pure
export function isReleaseVersion(version: string): boolean {
  const dash = version.indexOf("-");
  const core = dash < 0 ? version : version.slice(0, dash);
  const firstDot = core.indexOf(".");
  const rest = core.slice(firstDot + 1, core.length);
  const secondDot = rest.indexOf(".");
  if (secondDot < 0) return false;
  const patch = rest.slice(secondDot + 1, rest.length);
  return (
    isVersionNumber(core.slice(0, firstDot)) &&
    isVersionNumber(rest.slice(0, secondDot)) &&
    patch.indexOf(".") < 0 &&
    isVersionNumber(patch) &&
    (dash < 0 || identifiersFrom(version.slice(dash + 1, version.length), 0, 0))
  );
}
```

[`release-rules.ts:344-347`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/packages/core/src/release-rules.ts#L344-L347)

```typescript
//@ pure
export function isVersionNumber(text: string): boolean {
  return text.length > 0 && allDigitsTo(text, text.length) && (text === "0" || text.slice(0, 1) !== "0");
}
```

[`release-rules.ts:334-341`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/packages/core/src/release-rules.ts#L334-L341)

```typescript
//@ pure
export function allDigitsTo(text: string, n: number): boolean {
  //@ type n nat
  //@ decreases n
  if (n === 0) return true;
  if (n > text.length) return false;
  return "0123456789".indexOf(text.slice(n - 1, n)) >= 0 && allDigitsTo(text, n - 1);
}
```

[`release-rules.ts:353-362`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/packages/core/src/release-rules.ts#L353-L362)

```typescript
//@ pure
export function identifiersFrom(text: string, i: number, start: number): boolean {
  //@ type i nat
  //@ type start nat
  //@ decreases text.length - i
  if (i >= text.length) return text.length > start;
  const c = text.slice(i, i + 1);
  if (c === ".") return i > start && identifiersFrom(text, i + 1, i + 1);
  return "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".indexOf(c) >= 0 && identifiersFrom(text, i + 1, start);
}
```

[`release-rules.ts:402-403`](https://github.com/githubnext/pdd-kit/blob/72527a11a47deaec179ceedac29a8e22e6eb66a4/packages/core/src/release-rules.ts#L402-L403)

```typescript
export function isPrerelease(version: string): boolean {
  //@ ensures \result === (version.indexOf("-") >= 0)
```

**Tests**

<details>
<summary>Scenario: a stable release's tag</summary>

```gherkin
@test @proved @spotStableTag
Scenario: a stable release's tag
  Given the tag 0.0.1
  When  isReleaseTag checks it
  Then  it returns true
```

</details>

<details>
<summary>Scenario: a stable release's tag: the wrong answer</summary>

```gherkin
@test @refuted @refuteStableTag
Scenario: a stable release's tag: the wrong answer
  Given the tag 0.0.1
  When  a test claims isReleaseTag returns false
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: a prerelease's tag</summary>

```gherkin
@test @proved @spotPrereleaseTag
Scenario: a prerelease's tag
  Given the tag 0.2.0-rc.1
  When  isReleaseTag checks it
  Then  it returns true
```

</details>

<details>
<summary>Scenario: a prerelease's tag: the wrong answer</summary>

```gherkin
@test @refuted @refutePrereleaseTag
Scenario: a prerelease's tag: the wrong answer
  Given the tag 0.2.0-rc.1
  When  a test claims isReleaseTag returns false
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: a tag with a leading v</summary>

```gherkin
@test @proved @spotTagWithV
Scenario: a tag with a leading v
  Given the tag v0.0.1
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: a tag with a leading v: the wrong answer</summary>

```gherkin
@test @refuted @refuteTagWithV
Scenario: a tag with a leading v: the wrong answer
  Given the tag v0.0.1
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: the checkout's placeholder</summary>

```gherkin
@test @proved @spotPlaceholderTag
Scenario: the checkout's placeholder
  Given the tag 0.0.0
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: the checkout's placeholder: the wrong answer</summary>

```gherkin
@test @refuted @refutePlaceholderTag
Scenario: the checkout's placeholder: the wrong answer
  Given the tag 0.0.0
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: a leading 0</summary>

```gherkin
@test @proved @spotLeadingZero
Scenario: a leading 0
  Given the tag 02.0.0
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: a leading 0: the wrong answer</summary>

```gherkin
@test @refuted @refuteLeadingZero
Scenario: a leading 0: the wrong answer
  Given the tag 02.0.0
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: a version with two parts</summary>

```gherkin
@test @proved @spotTwoParts
Scenario: a version with two parts
  Given the tag 0.2
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: a version with two parts: the wrong answer</summary>

```gherkin
@test @refuted @refuteTwoParts
Scenario: a version with two parts: the wrong answer
  Given the tag 0.2
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: a dash inside a prerelease identifier</summary>

```gherkin
@test @proved @spotDashInPrerelease
Scenario: a dash inside a prerelease identifier
  Given the tag 0.2.0-rc-1
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: a dash inside a prerelease identifier: the wrong answer</summary>

```gherkin
@test @refuted @refuteDashInPrerelease
Scenario: a dash inside a prerelease identifier: the wrong answer
  Given the tag 0.2.0-rc-1
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: an empty prerelease identifier</summary>

```gherkin
@test @proved @spotEmptyIdentifier
Scenario: an empty prerelease identifier
  Given the tag 0.2.0-rc..1
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: an empty prerelease identifier: the wrong answer</summary>

```gherkin
@test @refuted @refuteEmptyIdentifier
Scenario: an empty prerelease identifier: the wrong answer
  Given the tag 0.2.0-rc..1
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: build metadata</summary>

```gherkin
@test @proved @spotBuildMetadata
Scenario: build metadata
  Given the tag 0.2.0+build.1
  When  isReleaseTag checks it
  Then  it returns false
```

</details>

<details>
<summary>Scenario: build metadata: the wrong answer</summary>

```gherkin
@test @refuted @refuteBuildMetadata
Scenario: build metadata: the wrong answer
  Given the tag 0.2.0+build.1
  When  a test claims isReleaseTag returns true
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: the tag of a prerelease version</summary>

```gherkin
@test @proved @spotPrereleaseTagOf
Scenario: the tag of a prerelease version
  Given the version 0.2.0-rc.1
  When  releaseTagOf returns its tag
  Then  the tag is 0.2.0-rc.1
```

</details>

<details>
<summary>Scenario: the tag of a prerelease version: the wrong answer</summary>

```gherkin
@test @refuted @refutePrereleaseTagOf
Scenario: the tag of a prerelease version: the wrong answer
  Given the version 0.2.0-rc.1
  When  a test claims releaseTagOf returns v0.2.0-rc.1
  Then  Lean refuses the claim
```

</details>

<details>
<summary>Scenario: a prerelease version</summary>

```gherkin
@test @proved @spotPrereleaseFlag
Scenario: a prerelease version
  Given the version 0.2.0-rc.1
  When  the version check says whether it is a prerelease
  Then  it is
```

</details>

<details>
<summary>Scenario: a prerelease version: the wrong answer</summary>

```gherkin
@test @refuted @refutePrereleaseFlag
Scenario: a prerelease version: the wrong answer
  Given the version 0.2.0-rc.1
  When  the version check says whether it is a prerelease
  Then  Lean can't prove it isn't
```

</details>

<details>
<summary>Scenario: a stable version</summary>

```gherkin
@test @proved @spotStableFlag
Scenario: a stable version
  Given the version 0.2.0
  When  the version check says whether it is a prerelease
  Then  it isn't
```

</details>

<details>
<summary>Scenario: a stable version: the wrong answer</summary>

```gherkin
@test @refuted @refuteStableFlag
Scenario: a stable version: the wrong answer
  Given the version 0.2.0
  When  the version check says whether it is a prerelease
  Then  Lean can't prove it is
```

</details>

<details>
<summary>Scenario: the tag check agrees with the version pattern except for 0.0.0</summary>

```gherkin
@differential @passed
Scenario: the tag check agrees with the version pattern except for 0.0.0
  Given examples including 0.0.0 and 0.0.1, plus 20,000 strings generated with seed 17
  When  Node compares the version and tag checks with the test's pattern
  Then  isReleaseVersion agrees with the pattern and isReleaseTag also excludes 0.0.0
  And   releaseTagOf keeps each input unchanged
  And   adding a leading v never gives a release tag
```

</details>

<details>
<summary>Scenario: the prerelease commands fetch the installers from their own tag</summary>

```gherkin
@integration @passed
Scenario: the prerelease commands fetch the installers from their own tag
  Given the tag 0.2.0-rc.1 and the flag true
  When  release-notes.mjs writes the Install section
  Then  each command fetches install.sh or install.ps1 from 0.2.0-rc.1 instead of main
  And   each command passes 0.2.0-rc.1 to the installer
```

</details>

<details>
<summary>Scenario: all four install commands name the stable version</summary>

```gherkin
@integration @passed
Scenario: all four install commands name the stable version
  Given the tag 0.0.1 and the flag false
  When  release-notes.mjs writes the Install section
  Then  the two shell commands pass --version 0.0.1 and the two PowerShell commands pass -Version 0.0.1
  And   the section does not mention a prerelease
```

</details>

<details>
<summary>Scenario: the notes refuse a prefixed tag, the checkout version or an invalid flag</summary>

```gherkin
@integration @passed
Scenario: the notes refuse a prefixed tag, the checkout version or an invalid flag
  Given v0.0.1 false, v0.1.0-alpha.3 true, 0.0.0 false, 0.0.1 yes or 0.0.1 with no flag
  When  release-notes.mjs runs
  Then  it exits 2, prints usage on standard error and writes nothing to standard output
```

</details>

</details>

# Glossary

[Glossary](../../glossary.md)
