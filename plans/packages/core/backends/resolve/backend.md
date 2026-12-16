Status: draft

# `pdd-kit tool backend` Specification

| Author(s) | Tags |
| --- | --- |
| Alex Lavaee | `installer`, `cli`, `mcp`, `proof-backends`, `security` |

# Summary

- **What it does:** Names the proof backend that checks a unit of code, and why, or why none does.
- **Entrypoints:**
  - `pdd-kit tool backend` → `resolveBackend`, `firstRoute`, `afterAnswer`, `languageApplies`, `subjectModel`, `inPlaceFirst`, `splitAtStar`, `chooseAlias`, `fillTarget`, `isRelativeSpecifier`, `isTypeScriptPath`, `compiledSource`, `staysInRoot`, `withoutComments`, `withoutTrailingCommas`, `placeProblems`, `claimProblems`, `registryFaults`, `folderProblems`, `skillProblems`, `subjectNamed`, `withoutLocation`, `isTestPath`, `firstMentioned`, `exactSetting`, `folderSetting`, `tlaModuleName`, `jsonLines`, `innerAttributeLines`: Names the proof backend that checks a unit of code, and why, or why none does.

[Module](__plan__.md) · [Research](../../../../../research/packages/core/backends/resolve/backend.md) · [Proof strategy](../../../../../research/packages/core/backends/resolve/backend.md#proof-strategy) · [Source](../../../../../packages/core/src/backends/resolve.ts)

[PDD Kit scope and limits](../../../../../research/verification-scope.md)

**Conditions and security:** Start with files in the target project. A setting cannot make a tool accept an unsupported unit.

Related operations: [`pdd-kit tool <backend> <tool>`](../tool-cli/run-tool.md).

## Decisions

[Review: PDD Kit](../../../../../research/verification-scope.md#intent-review).

# Entrypoints

## 1. `pdd-kit tool backend` → [`resolveBackend`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/resolve.ts#L179-L220), [`firstRoute`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L83), `afterAnswer`, `languageApplies`, `subjectModel`, `inPlaceFirst`, `splitAtStar`, `chooseAlias`, `fillTarget`, `isRelativeSpecifier`, `isTypeScriptPath`, `compiledSource`, `staysInRoot`, `withoutComments`, `withoutTrailingCommas`, `placeProblems`, `claimProblems`, `registryFaults`, `folderProblems`, `skillProblems`, `subjectNamed`, `withoutLocation`, `isTestPath`, `firstMentioned`, `exactSetting`, `folderSetting`, `tlaModuleName`, `jsonLines`, `innerAttributeLines`

- **Description:** Names the proof backend that checks a unit of code, and why, or why none does.

### Formal Spec

<details>
<summary>Formal spec</summary>

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L83)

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

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L99-L115)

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

[`route-rules.ts:42-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L42-L44)

```typescript
export function languageApplies(hasPlan: boolean, hasUnitSetting: boolean, subject: SubjectOrNone): boolean {
  // Note: the caller reads the language setting and the default only when this holds, as the code before the rule did.
  //@ ensures \result <==> (!hasPlan && !hasUnitSetting && subject !== "protocol")
```

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures subject === "protocol" ==> \result === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures subject === "state-machine" ==> \result === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

[`route-rules.ts:35-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L35-L37)

```typescript
export function inPlaceFirst(subject: SubjectOrNone): boolean {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result <==> subject === "state-machine"
```

[`import-rules.ts:14-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L14-L20)

```typescript
export function splitAtStar(text: string): StarSplit {
  // The star rule splits a tsconfig paths key or target around its one star, keeps one without a star as written, and marks one with two or more stars
  //@ ensures \result.stars === 0 || \result.stars === 1 || \result.stars === 2
  //@ ensures \result.stars === 0 <==> text.indexOf("*") < 0
  //@ ensures \result.stars === 0 ==> \result.head === text
  //@ ensures \result.stars === 1 ==> (text === \result.head + "*" + \result.tail && \result.head.indexOf("*") < 0 && \result.tail.indexOf("*") < 0)
  //@ ensures forall(h: string, forall(t: string, text === h + "*" + t && h.indexOf("*") < 0 && t.indexOf("*") < 0 ==> \result.stars === 1))
```

[`import-rules.ts:43-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L43-L50)

```typescript
export function chooseAlias(keys: string[], specifier: string): AliasChoice {
  //@ type i nat
  // The alias rule picks the paths key that is the specifier itself, or else the first of the one-star keys around the specifier with the longest prefix, and captures what its star stands for
  //@ ensures \result.index >= 0 - 1 && \result.index < keys.length
  //@ ensures \result.index >= 0 ==> ((splitAtStar(keys[\result.index]).stars === 0 && keys[\result.index] === specifier && \result.captured === "") || (splitAtStar(keys[\result.index]).stars === 1 && encloses(specifier, splitAtStar(keys[\result.index]).head, splitAtStar(keys[\result.index]).tail) && \result.captured === specifier.slice(splitAtStar(keys[\result.index]).head.length, specifier.length - splitAtStar(keys[\result.index]).tail.length)))
  //@ ensures forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 0 && keys[j] === specifier ==> (\result.index >= 0 && keys[\result.index] === specifier && splitAtStar(keys[\result.index]).stars === 0))
  //@ ensures forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> \result.index >= 0)
  //@ ensures \result.index >= 0 && splitAtStar(keys[\result.index]).stars === 1 ==> forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> (splitAtStar(keys[j]).head.length <= splitAtStar(keys[\result.index]).head.length && (j < \result.index ==> splitAtStar(keys[j]).head.length < splitAtStar(keys[\result.index]).head.length)))
```

[`import-rules.ts:87-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L87-L91)

```typescript
export function fillTarget(target: string, captured: string): FilledTarget {
  // A paths target with one star names the captured text in its place, one without a star names itself, and one with two or more stars names nothing
  //@ ensures \result.usable <==> splitAtStar(target).stars !== 2
  //@ ensures splitAtStar(target).stars === 0 ==> \result.path === target
  //@ ensures splitAtStar(target).stars === 1 ==> \result.path === splitAtStar(target).head + captured + splitAtStar(target).tail
```

[`import-rules.ts:99-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L99-L101)

```typescript
export function isRelativeSpecifier(specifier: string): boolean {
  // An import resolves from the importing file's folder exactly when its specifier starts with ./ or ../, and through the tsconfig aliases otherwise
  //@ ensures \result <==> (specifier.slice(0, 2) === "./" || specifier.slice(0, 3) === "../")
```

[`import-rules.ts:113-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L113-L115)

```typescript
export function isTypeScriptPath(path: string): boolean {
  // A module path names a TypeScript file as written exactly when it ends in .ts, .mts or .cts
  //@ ensures \result <==> (hasSuffix(path, ".ts") || hasSuffix(path, ".mts") || hasSuffix(path, ".cts"))
```

[`import-rules.ts:123-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L123-L126)

```typescript
export function compiledSource(path: string): CompiledSource {
  // A module path ending in .js, .mjs or .cjs names the TypeScript file it is compiled from, the same path with its final js written as ts
  //@ ensures \result.found <==> (hasSuffix(path, ".js") || hasSuffix(path, ".mjs") || hasSuffix(path, ".cjs"))
  //@ ensures \result.found ==> \result.source === path.slice(0, path.length - 2) + "ts"
```

[`import-rules.ts:144-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L144-L147)

```typescript
export function staysInRoot(within: string, isAbsolute: boolean, separator: string): boolean {
  //@ requires separator === "/" || separator === "\\"
  // An import counts only a file whose path from the project root is not empty, is relative, has no first segment of .., and passes through no node_modules folder
  //@ ensures \result <==> (within !== "" && !isAbsolute && within !== ".." && within.indexOf("../") !== 0 && within.indexOf("..\\") !== 0 && !hasNodeModulesSegment(within, separator))
```

[`jsonc-rules.ts:47-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L47-L52)

```typescript
export function withoutComments(text: string): Stripped {
  //@ type at nat
  //@ type mode nat
  // The tsconfig reader drops each comment outside a string, writes a line comment and its newline as one newline, keeps every string as written, and refuses a block comment that never closes
  //@ ensures \result.ok === commentRule(text, 0, 0).ok
  //@ ensures \result.text === commentRule(text, 0, 0).text
```

[`jsonc-rules.ts:144-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L144-L148)

```typescript
export function withoutTrailingCommas(text: string): string {
  //@ type at nat
  //@ type mode nat
  // The tsconfig reader drops a comma outside a string that only JSON whitespace separates from a closing brace or bracket, and keeps every other character as written
  //@ ensures \result === commaRule(text, 0, 0)
```

[`registry-check-rules.ts:81-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L81-L86)

```typescript
export function placeProblems(backend: BackendFacts, unitSource: string): string[] {
  // The registry check passes a layout only when, in place, its spec is the unit's source and its places start with its root, and as a model, its root is models/ then its id, and its places start with it
  //@ ensures backend.inPlace ==> (\result.length === 0 <==> backend.spec === unitSource && forall(i: nat, i < backend.places.length ==> beginsWith(backend.places[i], backend.root)))
  //@ ensures !backend.inPlace ==> (\result.length === 0 <==> backend.root === backend.modelRoot && beginsWith(backend.spec, backend.modelRoot + "/") && forall(i: nat, i < backend.places.length ==> beginsWith(backend.places[i], backend.modelRoot + "/")))
  //@ ensures backend.inPlace ==> forall(i: nat, i < backend.places.length && !beginsWith(backend.places[i], backend.root) ==> exists(k: nat, k < \result.length && \result[k] === backend.id + " puts " + backend.places[i] + " outside the unit's own " + backend.root))
  //@ ensures !backend.inPlace ==> forall(i: nat, i < backend.places.length && !beginsWith(backend.places[i], backend.modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backend.id + " puts " + backend.places[i] + " outside " + backend.modelRoot))
```

[`registry-check-rules.ts:158-161`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L158-L161)

```typescript
export function claimProblems(backends: BackendFacts[], at: number): string[] {
  //@ requires at < backends.length
  // The registry check passes a backend's claims only when each is a language key that no backend before it claims
  //@ ensures \result.length === 0 <==> forall(c: nat, c < backends[at].claims.length ==> backends[at].claims[c].normalizes && backends[at].claims[c].key === backends[at].claims[c].name && forall(j: nat, j < at ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[at].claims[c].name)))
```

[`registry-check-rules.ts:201-206`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L201-L206)

```typescript
export function registryFaults(backends: BackendFacts[], unitSource: string): string[] {
  // The registry check passes only when ids are unique, each place a layout names starts with its root (models/ then its id for a model), and each claimed language is a key no other backend claims
  //@ ensures \result.length === 0 <==> forall(i: nat, i < backends.length ==> forall(j: nat, j < i ==> backends[j].id !== backends[i].id) && (backends[i].inPlace ==> backends[i].spec === unitSource && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].root))) && (!backends[i].inPlace ==> backends[i].root === backends[i].modelRoot && beginsWith(backends[i].spec, backends[i].modelRoot + "/") && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].modelRoot + "/"))) && forall(c: nat, c < backends[i].claims.length ==> backends[i].claims[c].normalizes && backends[i].claims[c].key === backends[i].claims[c].name && forall(j: nat, j < i ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[i].claims[c].name))))
  // The registry check reports each entry of an in-place backend's places list that doesn't start with its root, and each entry of a model backend's that doesn't start with models/ then its id
  //@ ensures forall(i: nat, i < backends.length && backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].root) ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside the unit's own " + backends[i].root)))
  //@ ensures forall(i: nat, i < backends.length && !backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside " + backends[i].modelRoot)))
```

[`registry-check-rules.ts:245-247`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L245-L247)

```typescript
export function folderProblems(folders: FolderFacts[], registered: string[]): string[] {
  // The registry check passes only when each backend folder exports, under its camelCase name, a listed backend whose id is the folder's name, and each registered backend has a folder
  //@ ensures \result.length === 0 <==> forall(f: nat, f < folders.length ==> folders[f].hasIndex && folders[f].exportsBackend && folders[f].exportedId === folders[f].name && folders[f].listed) && forall(r: nat, r < registered.length ==> exists(f: nat, f < folders.length && folders[f].name === registered[r]))
```

[`registry-check-rules.ts:276-280`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L276-L280)

```typescript
export function skillProblems(skills: SkillFacts[]): string[] {
  // The registry check reports every skill a backend names whose SKILL.md doesn't exist, and nothing for a skill whose file exists
  //@ ensures \result.length === 0 <==> forall(s: nat, s < skills.length ==> skills[s].present)
  //@ ensures forall(s: nat, s < skills.length && !skills[s].present ==> exists(k: nat, k < \result.length && \result[k] === skills[s].backend + " names the skill " + skills[s].skill + ", and " + skills[s].skill + "/SKILL.md doesn't exist"))
  //@ ensures forall(k: nat, k < \result.length ==> exists(s: nat, s < skills.length && !skills[s].present && \result[k] === skills[s].backend + " names the skill " + skills[s].skill + ", and " + skills[s].skill + "/SKILL.md doesn't exist"))
```

[`registry-check-rules.ts:296-299`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L296-L299)

```typescript
export function subjectNamed(word: string, subjects: string[]): string {
  // The subject rule returns the word when the given subjects list contains it, and empty otherwise
  //@ ensures subjects.includes(word) ==> \result === word
  //@ ensures !subjects.includes(word) ==> \result === ""
```

[`unit-rules.ts:113-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L113-L117)

```typescript
export function withoutLocation(text: string): string {
  //@ type pos nat
  //@ type cut nat
  // A unit's file is its path without the line range or anchor an agent may write after it, the text before the first place one starts
  //@ ensures exists(k: nat, k <= text.length && \result === text.slice(0, k) && (k === text.length || locationAt(text, k)) && forall(j: nat, j < k ==> !locationAt(text, j)))
```

[`unit-rules.ts:195-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L195-L198)

```typescript
export function isTestPath(path: string): boolean {
  //@ type pos nat
  // A path is a test when a folder above it is named test, tests, or tests with two underscores on each side, or its name starts with test_, or ends in _test, .test or .spec and one more extension
  //@ ensures \result === (exists(i: nat, i < path.length && testFolderAt(path, i)) || isTestName(path.slice(lastNameStart(path, path.length), path.length)))
```

[`unit-rules.ts:246-251`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L246-L251)

```typescript
export function firstMentioned(text: string, paths: string[]): number {
  //@ type pos nat
  // A unit's source written as a phrase names the first of the unit's files the phrase mentions, in the order the plan lists them
  //@ ensures \result >= 0 - 1 && \result < paths.length
  //@ ensures \result >= 0 ==> mentionsFrom(text, paths[\result], 0)
  //@ ensures forall(j: nat, j < paths.length && (\result < 0 || j < \result) ==> !mentionsFrom(text, paths[j], 0))
```

[`unit-rules.ts:267-272`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L267-L272)

```typescript
export function exactSetting(candidates: string[], keys: string[]): number {
  //@ type pos nat
  // The exact setting is the first candidate that is a settings key, or no setting when none is
  //@ ensures \result >= 0 - 1 && \result < candidates.length
  //@ ensures \result >= 0 ==> keys.includes(candidates[\result])
  //@ ensures forall(j: nat, j < candidates.length && (\result < 0 || j < \result) ==> !keys.includes(candidates[j]))
```

[`unit-rules.ts:402-408`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L402-L408)

```typescript
export function folderSetting(paths: string[], keys: string[]): number {
  //@ type pos nat
  // Otherwise the project setting is the folder key holding the unit's source path or one of its files that is longest in UTF-16 code units without its trailing slashes, the first in the settings
  //@ ensures \result >= 0 - 1 && \result < keys.length
  //@ ensures \result >= 0 ==> folderKey(keys[\result], paths)
  //@ ensures forall(k: nat, k < keys.length && folderKey(keys[k], paths) ==> \result >= 0 && keyWidth(keys[k]) <= keyWidth(keys[\result]))
  //@ ensures forall(k: nat, \result >= 0 && k < \result && folderKey(keys[k], paths) ==> keyWidth(keys[k]) < keyWidth(keys[\result]))
```

[`unit-rules.ts:460-465`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L460-L465)

```typescript
export function tlaModuleName(name: string): string {
  //@ type pos nat
  // A unit's TLA+ module name joins its runs of ASCII letters and digits, each run's first character capitalized if lowercase, with U before it if it starts with a digit, and Unit if there is no run
  //@ ensures moduleWordsPrefix(name, name.length) === "" ==> \result === "Unit"
  //@ ensures moduleWordsPrefix(name, name.length) !== "" && isLocationDigit(moduleWordsPrefix(name, name.length).slice(0, 1)) ==> \result === "U" + moduleWordsPrefix(name, name.length)
  //@ ensures moduleWordsPrefix(name, name.length) !== "" && !isLocationDigit(moduleWordsPrefix(name, name.length).slice(0, 1)) ==> \result === moduleWordsPrefix(name, name.length)
```

[`verus-result-rules.ts:209-211`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L209-L211)

```typescript
export function jsonLines(output: string): string[] {
  // The Verus probe takes as diagnostic candidates exactly the lines of the output, cut at each newline, that start with a brace
  //@ ensures \result === jsonLinesFrom(output, 0, 0, [])
```

[`verus-result-rules.ts:300-302`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L300-L302)

```typescript
export function innerAttributeLines(lines: string[]): boolean[] {
  // The Verus probe marks to move before verus! exactly the opening marker lines a file starts with, passing over plain comment lines, and stops at its first other line
  //@ ensures \result === movedLinesFrom(lines, 0, 0, 0, [])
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

**Caption:** When the plan names verus and verus refuses the unit, resolution stops rather than picking another backend. Value domain: The routing rule takes only booleans, the subject, via and action enums, and backend ids, which it returns unchanged or compares only for equality, never by length, index or order, and it uses no numbers. The proofs and Node agree on every well-formed id, an astral character or a surrogate pair included; ids with lone or out-of-order surrogates are checked only against each contract restated in JavaScript, because Lean has no character for an unpaired surrogate. The committed test: [`route-rules-domain.test.ts:1-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/route-rules-domain.test.ts#L1-L140).

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L83)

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

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L99-L115)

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

[`route-rules.ts:42-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L42-L44)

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

**Caption:** A protocol unit goes to TLA+ whatever its language, unless the plan or the project names its backend. Value domain: The routing rule takes only booleans, the subject, via and action enums, and backend ids, which it returns unchanged or compares only for equality, never by length, index or order, and it uses no numbers. The proofs and Node agree on every well-formed id, an astral character or a surrogate pair included; ids with lone or out-of-order surrogates are checked only against each contract restated in JavaScript, because Lean has no character for an unpaired surrogate. The committed test: [`route-rules-domain.test.ts:1-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/route-rules-domain.test.ts#L1-L140).

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L83)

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

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures subject === "protocol" ==> \result === "tla"
  //@ ensures subject === "state-machine" ==> \result === "tla"
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

[`route-rules.ts:42-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L42-L44)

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

**Caption:** A Rust state machine goes to Verus when Verus takes it, and to TLA+ when Verus refuses it. Value domain: The routing rule takes only booleans, the subject, via and action enums, and backend ids, which it returns unchanged or compares only for equality, never by length, index or order, and it uses no numbers. The proofs and Node agree on every well-formed id, an astral character or a surrogate pair included; ids with lone or out-of-order surrogates are checked only against each contract restated in JavaScript, because Lean has no character for an unpaired surrogate. The committed test: [`route-rules-domain.test.ts:1-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/route-rules-domain.test.ts#L1-L140).

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L83)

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

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L99-L115)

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

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L23-L29)

```typescript
export function subjectModel(subject: SubjectOrNone): string {
  //@ ensures subject === "protocol" ==> \result === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures subject === "state-machine" ==> \result === "tla"
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
```

[`route-rules.ts:35-37`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L35-L37)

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

**Caption:** A Python unit with no subject, which no backend verifies, gets no backend and a request for tests. Value domain: The routing rule takes only booleans, the subject, via and action enums, and backend ids, which it returns unchanged or compares only for equality, never by length, index or order, and it uses no numbers. The proofs and Node agree on every well-formed id, an astral character or a surrogate pair included; ids with lone or out-of-order surrogates are checked only against each contract restated in JavaScript, because Lean has no character for an unpaired surrogate. The committed test: [`route-rules-domain.test.ts:1-140`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/route-rules-domain.test.ts#L1-L140).

**Formal specs**

[`route-rules.ts:53-83`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L53-L83)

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

[`route-rules.ts:99-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L99-L115)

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

[`route-rules.ts:23-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/route-rules.ts#L23-L29)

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

<details>
<summary>The star rule splits a tsconfig paths key or target around its one star, keeps one without a star as written, and marks one with two or more stars</summary>

```mermaid
flowchart LR
    a["@app/*"] --> one["one star: head @app/, tail empty"]
    b["lib"] --> none["no star: lib as written"]
    c["*/*"] --> two["two or more: marked"]
```

**Caption:** The star rule splits a key or target around its one star, keeps one with none, and marks one with more. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:14-20`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L14-L20)

```typescript
export function splitAtStar(text: string): StarSplit {
  // The star rule splits a tsconfig paths key or target around its one star, keeps one without a star as written, and marks one with two or more stars
  //@ ensures \result.stars === 0 || \result.stars === 1 || \result.stars === 2
  //@ ensures \result.stars === 0 <==> text.indexOf("*") < 0
  //@ ensures \result.stars === 0 ==> \result.head === text
  //@ ensures \result.stars === 1 ==> (text === \result.head + "*" + \result.tail && \result.head.indexOf("*") < 0 && \result.tail.indexOf("*") < 0)
  //@ ensures forall(h: string, forall(t: string, text === h + "*" + t && h.indexOf("*") < 0 && t.indexOf("*") < 0 ==> \result.stars === 1))
```

**Tests**

<details>
<summary>Scenario: spotStarAtEnd</summary>

```gherkin
@test @proved @spotStarAtEnd
Scenario: spotStarAtEnd
  Given the paths key "@app/*"
  When  the star rule splits it
  Then  it has one star, with head "@app/" and tail ""
```

</details>

<details>
<summary>Scenario: spotStarInMiddle</summary>

```gherkin
@test @proved @spotStarInMiddle
Scenario: spotStarInMiddle
  Given the paths target "src/*.ts"
  When  the star rule splits it
  Then  it has one star, with head "src/" and tail ".ts"
```

</details>

<details>
<summary>Scenario: spotNoStar</summary>

```gherkin
@test @proved @spotNoStar
Scenario: spotNoStar
  Given the paths key "lib"
  When  the star rule splits it
  Then  it has no star, with head "lib"
```

</details>

<details>
<summary>Scenario: spotTwoStars</summary>

```gherkin
@test @proved @spotTwoStars
Scenario: spotTwoStars
  Given the paths key "*/*"
  When  the star rule splits it
  Then  it is marked as having two or more stars
```

</details>

<details>
<summary>Scenario: refuteTwoStarsAsOne</summary>

```gherkin
@test @refuted @refuteTwoStarsAsOne
Scenario: refuteTwoStarsAsOne
  Given the paths key "*/*"
  When  the star rule splits it
  Then  it has one star
```

</details>

</details>

<details>
<summary>The alias rule picks the paths key that is the specifier itself, or else the first of the one-star keys around the specifier with the longest prefix, and captures what its star stands for</summary>

```mermaid
flowchart LR
    s["specifier"] --> ex{"a key equal to it, with no star?"}
    ex -- yes --> pick1["that key, captures nothing"]
    ex -- no --> st{"one-star keys around it?"}
    st -- yes --> pick2["the first with the longest prefix, captures the middle"]
    st -- no --> none["no key"]
```

**Caption:** The alias rule prefers an exact key, then the first one-star key with the longest prefix around the specifier. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:43-50`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L43-L50)

```typescript
export function chooseAlias(keys: string[], specifier: string): AliasChoice {
  //@ type i nat
  // The alias rule picks the paths key that is the specifier itself, or else the first of the one-star keys around the specifier with the longest prefix, and captures what its star stands for
  //@ ensures \result.index >= 0 - 1 && \result.index < keys.length
  //@ ensures \result.index >= 0 ==> ((splitAtStar(keys[\result.index]).stars === 0 && keys[\result.index] === specifier && \result.captured === "") || (splitAtStar(keys[\result.index]).stars === 1 && encloses(specifier, splitAtStar(keys[\result.index]).head, splitAtStar(keys[\result.index]).tail) && \result.captured === specifier.slice(splitAtStar(keys[\result.index]).head.length, specifier.length - splitAtStar(keys[\result.index]).tail.length)))
  //@ ensures forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 0 && keys[j] === specifier ==> (\result.index >= 0 && keys[\result.index] === specifier && splitAtStar(keys[\result.index]).stars === 0))
  //@ ensures forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> \result.index >= 0)
  //@ ensures \result.index >= 0 && splitAtStar(keys[\result.index]).stars === 1 ==> forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> (splitAtStar(keys[j]).head.length <= splitAtStar(keys[\result.index]).head.length && (j < \result.index ==> splitAtStar(keys[j]).head.length < splitAtStar(keys[\result.index]).head.length)))
```

[`import-rules.ts:29-31`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L29-L31)

```typescript
export function encloses(specifier: string, head: string, tail: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given key.
  //@ ensures \result <==> (specifier.length >= head.length + tail.length && specifier.slice(0, head.length) === head && specifier.slice(specifier.length - tail.length, specifier.length) === tail)
```

**Tests**

<details>
<summary>Scenario: spotEncloses</summary>

```gherkin
@test @proved @spotEncloses
Scenario: spotEncloses
  Given the specifier "@app/x.ts", the prefix "@app/" and the suffix ".ts"
  When  the alias rule checks whether they enclose it
  Then  they do
```

</details>

<details>
<summary>Scenario: spotLongestPrefix</summary>

```gherkin
@test @proved @spotLongestPrefix
Scenario: spotLongestPrefix
  Given the keys "@/*" and "@app/*" and the specifier "@app/x"
  When  the alias rule picks a key
  Then  it picks "@app/*", at index 1
  And   its star captures "x"
```

</details>

<details>
<summary>Scenario: refuteShorterPrefix</summary>

```gherkin
@test @refuted @refuteShorterPrefix
Scenario: refuteShorterPrefix
  Given the keys "@/*" and "@app/*" and the specifier "@app/x"
  When  the alias rule picks a key
  Then  it picks "@/*", at index 0
```

</details>

<details>
<summary>Scenario: spotExactWins</summary>

```gherkin
@test @proved @spotExactWins
Scenario: spotExactWins
  Given the keys "*" and "lib" and the specifier "lib"
  When  the alias rule picks a key
  Then  it picks "lib", at index 1
  And   it captures ""
```

</details>

<details>
<summary>Scenario: refuteStarBeatsExact</summary>

```gherkin
@test @refuted @refuteStarBeatsExact
Scenario: refuteStarBeatsExact
  Given the keys "*" and "lib" and the specifier "lib"
  When  the alias rule picks a key
  Then  it picks "*", at index 0
```

</details>

<details>
<summary>Scenario: spotFirstOfEqualPrefixes</summary>

```gherkin
@test @proved @spotFirstOfEqualPrefixes
Scenario: spotFirstOfEqualPrefixes
  Given the keys "a/*" and "a/*.ts" and the specifier "a/b.ts"
  When  the alias rule picks a key
  Then  it picks "a/*", at index 0
  And   its star captures "b.ts"
```

</details>

<details>
<summary>Scenario: spotNoKeyMatches</summary>

```gherkin
@test @proved @spotNoKeyMatches
Scenario: spotNoKeyMatches
  Given the key "@/*" and the specifier "lodash"
  When  the alias rule picks a key
  Then  it picks none: index -1
```

</details>

<details>
<summary>Scenario: spotTwoStarKeyNeverMatches</summary>

```gherkin
@test @proved @spotTwoStarKeyNeverMatches
Scenario: spotTwoStarKeyNeverMatches
  Given the key "*/*" and the specifier "a/b"
  When  the alias rule picks a key
  Then  it picks none: index -1
```

</details>

<details>
<summary>Scenario: spotPrefixSuffixNoOverlap</summary>

```gherkin
@test @proved @spotPrefixSuffixNoOverlap
Scenario: spotPrefixSuffixNoOverlap
  Given the key "ab*ba" and the specifier "aba"
  When  the alias rule picks a key
  Then  it picks none: index -1, since the prefix and suffix would overlap
```

</details>

</details>

<details>
<summary>A paths target with one star names the captured text in its place, one without a star names itself, and one with two or more stars names nothing</summary>

```mermaid
flowchart LR
    t1["src/* with x"] --> p1["src/x"]
    t2["vendor/lib.ts with x"] --> p2["vendor/lib.ts"]
    t3["*/* with x"] --> p3["nothing"]
```

**Caption:** A target names the captured text in place of its one star, itself with none, and nothing with more. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:87-91`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L87-L91)

```typescript
export function fillTarget(target: string, captured: string): FilledTarget {
  // A paths target with one star names the captured text in its place, one without a star names itself, and one with two or more stars names nothing
  //@ ensures \result.usable <==> splitAtStar(target).stars !== 2
  //@ ensures splitAtStar(target).stars === 0 ==> \result.path === target
  //@ ensures splitAtStar(target).stars === 1 ==> \result.path === splitAtStar(target).head + captured + splitAtStar(target).tail
```

**Tests**

<details>
<summary>Scenario: spotFillStar</summary>

```gherkin
@test @proved @spotFillStar
Scenario: spotFillStar
  Given the target "src/*" and the captured text "x"
  When  the target rule fills it
  Then  it names "src/x"
```

</details>

<details>
<summary>Scenario: spotFillNoStar</summary>

```gherkin
@test @proved @spotFillNoStar
Scenario: spotFillNoStar
  Given the target "vendor/lib.ts" and the captured text "x"
  When  the target rule fills it
  Then  it names "vendor/lib.ts"
```

</details>

<details>
<summary>Scenario: spotFillTwoStars</summary>

```gherkin
@test @proved @spotFillTwoStars
Scenario: spotFillTwoStars
  Given the target "*/*" and the captured text "x"
  When  the target rule fills it
  Then  it names nothing
```

</details>

<details>
<summary>Scenario: refuteFillTwoStars</summary>

```gherkin
@test @refuted @refuteFillTwoStars
Scenario: refuteFillTwoStars
  Given the target "*/*" and the captured text "x"
  When  the target rule fills it
  Then  it names a usable path
```

</details>

</details>

<details>
<summary>An import resolves from the importing file's folder exactly when its specifier starts with ./ or ../, and through the tsconfig aliases otherwise</summary>

```mermaid
flowchart LR
    s["specifier"] --> q{"starts with ./ or ../?"}
    q -- yes --> f["the importing file's folder"]
    q -- no --> a["the tsconfig aliases"]
```

**Caption:** A specifier starting with ./ or ../ resolves from the importing file's folder; any other goes through the aliases. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:99-101`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L99-L101)

```typescript
export function isRelativeSpecifier(specifier: string): boolean {
  // An import resolves from the importing file's folder exactly when its specifier starts with ./ or ../, and through the tsconfig aliases otherwise
  //@ ensures \result <==> (specifier.slice(0, 2) === "./" || specifier.slice(0, 3) === "../")
```

**Tests**

<details>
<summary>Scenario: spotRelativeDot</summary>

```gherkin
@test @proved @spotRelativeDot
Scenario: spotRelativeDot
  Given the specifier "./a"
  When  the import rule reads it
  Then  it resolves from the importing file's folder
```

</details>

<details>
<summary>Scenario: spotRelativeDotDot</summary>

```gherkin
@test @proved @spotRelativeDotDot
Scenario: spotRelativeDotDot
  Given the specifier "../a"
  When  the import rule reads it
  Then  it resolves from the importing file's folder
```

</details>

<details>
<summary>Scenario: spotDotDotNameNotRelative</summary>

```gherkin
@test @proved @spotDotDotNameNotRelative
Scenario: spotDotDotNameNotRelative
  Given the specifier "..x/a"
  When  the import rule reads it
  Then  it goes through the tsconfig aliases
```

</details>

<details>
<summary>Scenario: refuteDotDotNameRelative</summary>

```gherkin
@test @refuted @refuteDotDotNameRelative
Scenario: refuteDotDotNameRelative
  Given the specifier "..x/a"
  When  the import rule reads it
  Then  it resolves from the importing file's folder
```

</details>

<details>
<summary>Scenario: spotPackageNotRelative</summary>

```gherkin
@test @proved @spotPackageNotRelative
Scenario: spotPackageNotRelative
  Given the specifier "lodash"
  When  the import rule reads it
  Then  it goes through the tsconfig aliases
```

</details>

</details>

<details>
<summary>A module path names a TypeScript file as written exactly when it ends in .ts, .mts or .cts</summary>

```mermaid
flowchart LR
    p["module path"] --> q{"ends in .ts, .mts or .cts?"}
    q -- yes --> ts["a TypeScript file as written"]
    q -- no --> no["not as written"]
```

**Caption:** A module path names a TypeScript file as written exactly when it ends in .ts, .mts or .cts. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:113-115`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L113-L115)

```typescript
export function isTypeScriptPath(path: string): boolean {
  // A module path names a TypeScript file as written exactly when it ends in .ts, .mts or .cts
  //@ ensures \result <==> (hasSuffix(path, ".ts") || hasSuffix(path, ".mts") || hasSuffix(path, ".cts"))
```

[`import-rules.ts:106-108`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L106-L108)

```typescript
export function hasSuffix(text: string, suffix: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given path.
  //@ ensures \result <==> (text.length >= suffix.length && text.slice(text.length - suffix.length, text.length) === suffix)
```

**Tests**

<details>
<summary>Scenario: spotHasSuffix</summary>

```gherkin
@test @proved @spotHasSuffix
Scenario: spotHasSuffix
  Given the paths "a/b.ts" and "a/b.tsx" and the suffix ".ts"
  When  the suffix rule checks each
  Then  "a/b.ts" ends with it
  And   "a/b.tsx" doesn't
```

</details>

<details>
<summary>Scenario: spotTsIsTypeScript</summary>

```gherkin
@test @proved @spotTsIsTypeScript
Scenario: spotTsIsTypeScript
  Given the module path "a/b.ts"
  When  the TypeScript path rule reads it
  Then  it names a TypeScript file
```

</details>

<details>
<summary>Scenario: spotCtsIsTypeScript</summary>

```gherkin
@test @proved @spotCtsIsTypeScript
Scenario: spotCtsIsTypeScript
  Given the module path "a/b.cts"
  When  the TypeScript path rule reads it
  Then  it names a TypeScript file
```

</details>

<details>
<summary>Scenario: spotMtsIsTypeScript</summary>

```gherkin
@test @proved @spotMtsIsTypeScript
Scenario: spotMtsIsTypeScript
  Given the module path "a/b.mts"
  When  the TypeScript path rule reads it
  Then  it names a TypeScript file
```

</details>

<details>
<summary>Scenario: spotJsNotTypeScript</summary>

```gherkin
@test @proved @spotJsNotTypeScript
Scenario: spotJsNotTypeScript
  Given the module path "a/b.js"
  When  the TypeScript path rule reads it
  Then  it doesn't name a TypeScript file as written
```

</details>

</details>

<details>
<summary>A module path ending in .js, .mjs or .cjs names the TypeScript file it is compiled from, the same path with its final js written as ts</summary>

```mermaid
flowchart LR
    j["a/b.js"] --> t["a/b.ts"]
    m["a/b.mjs"] --> mt["a/b.mts"]
    c["a/b.cjs"] --> ct["a/b.cts"]
    o["a/b.json"] --> n["no compiled module"]
```

**Caption:** A compiled module path names the TypeScript file beside it, its final js written as ts. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:123-126`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L123-L126)

```typescript
export function compiledSource(path: string): CompiledSource {
  // A module path ending in .js, .mjs or .cjs names the TypeScript file it is compiled from, the same path with its final js written as ts
  //@ ensures \result.found <==> (hasSuffix(path, ".js") || hasSuffix(path, ".mjs") || hasSuffix(path, ".cjs"))
  //@ ensures \result.found ==> \result.source === path.slice(0, path.length - 2) + "ts"
```

[`import-rules.ts:106-108`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L106-L108)

```typescript
export function hasSuffix(text: string, suffix: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given path.
  //@ ensures \result <==> (text.length >= suffix.length && text.slice(text.length - suffix.length, text.length) === suffix)
```

**Tests**

<details>
<summary>Scenario: spotMjsSource</summary>

```gherkin
@test @proved @spotMjsSource
Scenario: spotMjsSource
  Given the module path "a/b.mjs"
  When  the compiled-source rule reads it
  Then  it is compiled from "a/b.mts"
```

</details>

<details>
<summary>Scenario: spotJsSource</summary>

```gherkin
@test @proved @spotJsSource
Scenario: spotJsSource
  Given the module path "a/b.js"
  When  the compiled-source rule reads it
  Then  it is compiled from "a/b.ts"
```

</details>

<details>
<summary>Scenario: spotCjsSource</summary>

```gherkin
@test @proved @spotCjsSource
Scenario: spotCjsSource
  Given the module path "a/b.cjs"
  When  the compiled-source rule reads it
  Then  it is compiled from "a/b.cts"
```

</details>

<details>
<summary>Scenario: spotJsonNotCompiled</summary>

```gherkin
@test @proved @spotJsonNotCompiled
Scenario: spotJsonNotCompiled
  Given the path "a/b.json"
  When  the compiled-source rule reads it
  Then  it names no compiled module
```

</details>

<details>
<summary>Scenario: refuteJsonCompiled</summary>

```gherkin
@test @refuted @refuteJsonCompiled
Scenario: refuteJsonCompiled
  Given the path "a/b.json"
  When  the compiled-source rule reads it
  Then  it names a compiled module
```

</details>

</details>

<details>
<summary>An import counts only a file whose path from the project root is not empty, is relative, has no first segment of .., and passes through no node_modules folder</summary>

```mermaid
flowchart LR
    w["path from the project root"] --> e{"empty?"}
    e -- no --> f{"inside by the roots rule?"}
    f -- yes --> n{"through node_modules?"}
    n -- no --> ok["counts"]
    e -- yes --> out["doesn't count"]
    f -- no --> out
    n -- yes --> out
```

**Caption:** An import counts only a file inside the root by the roots rule, other than the root itself, in no node_modules folder. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-import-rules.test.ts. The committed test: [`lemmascript-import-rules.test.ts:1-96`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-import-rules.test.ts#L1-L96).

**Formal spec**

[`import-rules.ts:144-147`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L144-L147)

```typescript
export function staysInRoot(within: string, isAbsolute: boolean, separator: string): boolean {
  //@ requires separator === "/" || separator === "\\"
  // An import counts only a file whose path from the project root is not empty, is relative, has no first segment of .., and passes through no node_modules folder
  //@ ensures \result <==> (within !== "" && !isAbsolute && within !== ".." && within.indexOf("../") !== 0 && within.indexOf("..\\") !== 0 && !hasNodeModulesSegment(within, separator))
```

[`import-rules.ts:132-135`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/import-rules.ts#L132-L135)

```typescript
export function hasNodeModulesSegment(path: string, separator: string): boolean {
  //@ requires separator === "/" || separator === "\\"
  // Note: the rule itself, so a proof that imports this file can apply it to a given path.
  //@ ensures \result <==> exists(before: string, exists(after: string, separator + path + separator === before + separator + "node_modules" + separator + after))
```

[`protocol-rules.ts:19-22`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/mcp/protocol-rules.ts#L19-L22)

```typescript
export function insideFolder(relativePath: string, isAbsolute: boolean): boolean {
  //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
  //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
```

**Tests**

<details>
<summary>Scenario: spotNodeModulesInside</summary>

```gherkin
@test @proved @spotNodeModulesInside
Scenario: spotNodeModulesInside
  Given the path "a/node_modules/b.ts" with separator "/"
  When  the node_modules rule reads it
  Then  it has a node_modules segment
```

</details>

<details>
<summary>Scenario: spotNodeModulesWhole</summary>

```gherkin
@test @proved @spotNodeModulesWhole
Scenario: spotNodeModulesWhole
  Given the path "node_modules" with separator "/"
  When  the node_modules rule reads it
  Then  it has a node_modules segment
```

</details>

<details>
<summary>Scenario: spotNodeModulesLonger</summary>

```gherkin
@test @proved @spotNodeModulesLonger
Scenario: spotNodeModulesLonger
  Given the path "a/node_modules_x/b.ts" with separator "/"
  When  the node_modules rule reads it
  Then  it has no node_modules segment
```

</details>

<details>
<summary>Scenario: refuteNodeModulesLonger</summary>

```gherkin
@test @refuted @refuteNodeModulesLonger
Scenario: refuteNodeModulesLonger
  Given the path "a/node_modules_x/b.ts" with separator "/"
  When  the node_modules rule reads it
  Then  it has a node_modules segment
```

</details>

<details>
<summary>Scenario: spotNodeModulesBackslash</summary>

```gherkin
@test @proved @spotNodeModulesBackslash
Scenario: spotNodeModulesBackslash
  Given the path "a\node_modules\b.ts" with separator "\" (Windows)
  When  the node_modules rule reads it
  Then  it has a node_modules segment
```

</details>

<details>
<summary>Scenario: spotRootItself</summary>

```gherkin
@test @proved @spotRootItself
Scenario: spotRootItself
  Given the path from the root "", not absolute, on POSIX
  When  the import rule checks it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: refuteRootItself</summary>

```gherkin
@test @refuted @refuteRootItself
Scenario: refuteRootItself
  Given the path from the root "", not absolute, on POSIX
  When  the import rule checks it
  Then  it counts
```

</details>

<details>
<summary>Scenario: spotStricterThanFolderRule</summary>

```gherkin
@test @proved @spotStricterThanFolderRule
Scenario: spotStricterThanFolderRule
  Given the paths from the root "" and "node_modules/x/a.ts", not absolute, on POSIX
  When  the roots rule (insideFolder) and the import rule check each
  Then  the roots rule counts both inside
  And   the import rule counts neither
```

</details>

<details>
<summary>Scenario: spotFileInside</summary>

```gherkin
@test @proved @spotFileInside
Scenario: spotFileInside
  Given the path from the root "src/a.ts", not absolute, on POSIX
  When  the import rule checks it
  Then  it counts
```

</details>

<details>
<summary>Scenario: spotDotDotNamedFolderInside</summary>

```gherkin
@test @proved @spotDotDotNamedFolderInside
Scenario: spotDotDotNamedFolderInside
  Given the path from the root "..cache/a.ts", not absolute, on POSIX
  When  the import rule checks it
  Then  it counts
```

</details>

<details>
<summary>Scenario: spotParentOutside</summary>

```gherkin
@test @proved @spotParentOutside
Scenario: spotParentOutside
  Given the path from the root "../x/a.ts", not absolute, on POSIX
  When  the import rule checks it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotNodeModulesOutside</summary>

```gherkin
@test @proved @spotNodeModulesOutside
Scenario: spotNodeModulesOutside
  Given the path from the root "node_modules/x/a.ts", not absolute, on POSIX
  When  the import rule checks it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotAbsoluteOutside</summary>

```gherkin
@test @proved @spotAbsoluteOutside
Scenario: spotAbsoluteOutside
  Given the path from the root "/a.ts", absolute, on POSIX
  When  the import rule checks it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotParentItselfOutside</summary>

```gherkin
@test @proved @spotParentItselfOutside
Scenario: spotParentItselfOutside
  Given the path from the root "..", not absolute, on POSIX
  When  the import rule checks it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotBackslashParentOutside</summary>

```gherkin
@test @proved @spotBackslashParentOutside
Scenario: spotBackslashParentOutside
  Given the path from the root "..\x", not absolute, on Windows (separator "\")
  When  the import rule checks it
  Then  it doesn't count
```

</details>

<details>
<summary>Scenario: spotBackslashNodeModulesOutside</summary>

```gherkin
@test @proved @spotBackslashNodeModulesOutside
Scenario: spotBackslashNodeModulesOutside
  Given the path from the root "a\node_modules\b.ts", not absolute, on Windows (separator "\")
  When  the import rule checks it
  Then  it doesn't count
```

</details>

</details>

<details>
<summary>The import rules give in Node what their contracts say on UTF-16 strings, characters outside the BMP and lone surrogates included, with both separators</summary>

```mermaid
flowchart LR
    g["keys, specifiers, targets and paths with stars, astral characters and lone surrogates"] --> code["the rules in Node"]
    g --> spec["their contracts read as JavaScript"]
    code --> same["the same answer"]
    spec --> same
```

**Caption:** Each import rule gives in Node exactly what its contract says, on every kind of UTF-16 text.

**Tests**

<details>
<summary>Scenario: the star, alias and target rules keep their contracts on keys, specifiers and targets with stars, astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the star, alias and target rules keep their contracts on keys, specifiers and targets with stars, astral characters and lone surrogates
  Given 90 generated keys and 90 specifiers built from *, @, /, letters, dots, astral characters and lone surrogates
  When  the star, alias and target rules run on each, three keys at a time
  Then  each result keeps its rule's contract read as JavaScript
```

</details>

<details>
<summary>Scenario: the specifier, TypeScript path and inside-the-root rules keep their contracts on paths with astral characters and lone surrogates, with both separators</summary>

```gherkin
@integration @passed
Scenario: the specifier, TypeScript path and inside-the-root rules keep their contracts on paths with astral characters and lone surrogates, with both separators
  Given 400 generated paths and the edge paths "", ".", "..", "../", "./", node_modules, C:\x and /abs
  When  each path rule runs with / and with \, absolute and not
  Then  each result keeps its rule's contract read as JavaScript
```

</details>

</details>

<details>
<summary>The LemmaScript backend resolves an import as TypeScript does: relative first, then the tsconfig aliases, and only to a TypeScript file inside the project root</summary>

```mermaid
flowchart LR
    s["specifier"] --> r{"relative?"}
    r -- yes --> f["the importing file's folder"]
    r -- no --> a["the alias rule and its targets, in order"]
    f --> p["probe .ts, then index files"]
    a --> p
    p --> in{"stays in the root?"}
    in -- yes --> file["the file"]
    in -- no --> none["nothing"]
```

**Caption:** resolveImport tries the importing folder or the aliases, probes files, and keeps only one inside the root.

**Tests**

<details>
<summary>Scenario: a tsconfig paths alias resolves as TypeScript matches it: an exact key first, else the key with the longest prefix before its one star, the targets in order</summary>

```gherkin
@integration @passed
Scenario: a tsconfig paths alias resolves as TypeScript matches it: an exact key first, else the key with the longest prefix before its one star, the targets in order
  Given a project whose tsconfig paths has exact, one-star, longer-prefix and two-star keys
  When  imports through each alias resolve
  Then  each resolves to the file TypeScript picks, or to nothing
```

</details>

<details>
<summary>Scenario: an import into a folder whose name starts with `..` resolves inside the repository, and one that leaves it through `..` or a link resolves nowhere</summary>

```gherkin
@integration @passed
Scenario: an import into a folder whose name starts with `..` resolves inside the repository, and one that leaves it through `..` or a link resolves nowhere
  Given imports into ..cache, through .. and through a link out of the repository
  When  they resolve
  Then  the ..cache one resolves inside, and the others resolve nowhere
```

</details>

<details>
<summary>Scenario: an import is allowed when a file of the repository exports it as a stateless function or a primitive constant, and refused otherwise, with the reason</summary>

```gherkin
@integration @passed
Scenario: an import is allowed when a file of the repository exports it as a stateless function or a primitive constant, and refused otherwise, with the reason
  Given files importing stateless functions, constants and stateful exports of the repository
  When  the backend checks each
  Then  it allows the stateless ones and refuses the rest, with the reason
```

</details>

<details>
<summary>Scenario: an import from a package is taken when the file states its contract beside it, an //@ extern on a function declaration; a mention no contract names is still refused</summary>

```gherkin
@integration @passed
Scenario: an import from a package is taken when the file states its contract beside it, an //@ extern on a function declaration; a mention no contract names is still refused
  Given a file importing a package function with an //@ extern contract beside it, and one without
  When  the backend checks each
  Then  it takes the first and refuses the second
```

</details>

<details>
<summary>Scenario: a production build of a file whose imports carry their contracts beside them holds no contract code, and the call goes to the package itself</summary>

```gherkin
@integration @passed
Scenario: a production build of a file whose imports carry their contracts beside them holds no contract code, and the call goes to the package itself
  Given a file whose package imports carry //@ extern contracts
  When  TypeScript builds it
  Then  the build holds no contract code, and the call goes to the package
```

</details>

</details>

<details>
<summary>The tsconfig reader drops each comment outside a string, writes a line comment and its newline as one newline, keeps every string as written, and refuses a block comment that never closes</summary>

```mermaid
stateDiagram-v2
    [*] --> code
    code --> string: "
    string --> code: "
    string --> escape: backslash
    escape --> string: any
    code --> line: //
    line --> code: newline, kept
    code --> block: /*
    block --> code: */
    block --> [*]: end, not readable
```

**Caption:** The comment rule reads one character at a time, keeping code and strings and dropping comments. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-jsonc-rules.test.ts. The committed test: [`lemmascript-jsonc-rules.test.ts:1-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-jsonc-rules.test.ts#L1-L40).

**Formal spec**

[`jsonc-rules.ts:47-52`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L47-L52)

```typescript
export function withoutComments(text: string): Stripped {
  //@ type at nat
  //@ type mode nat
  // The tsconfig reader drops each comment outside a string, writes a line comment and its newline as one newline, keeps every string as written, and refuses a block comment that never closes
  //@ ensures \result.ok === commentRule(text, 0, 0).ok
  //@ ensures \result.text === commentRule(text, 0, 0).text
```

[`jsonc-rules.ts:14-44`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L14-L44)

```typescript
export function commentRule(text: string, at: number, mode: number): Stripped {
  //@ type at nat
  //@ type mode nat
  //@ decreases text.length - at
  if (at >= text.length) {
    if (mode === 3) return { ok: true, text: "\n" };
    return { ok: mode !== 4, text: "" };
  }
  const c = text.slice(at, at + 1);
  if (mode === 1 || mode === 2) {
    const after = mode === 2 ? 1 : c === "\"" ? 0 : c === "\\" ? 2 : 1;
    const inString = commentRule(text, at + 1, after);
    return { ok: inString.ok, text: c + inString.text };
  }
  if (mode === 3) {
    if (c === "\n") {
      const afterLine = commentRule(text, at + 1, 0);
      return { ok: afterLine.ok, text: "\n" + afterLine.text };
    }
    return commentRule(text, at + 1, 3);
  }
  if (mode === 4) {
    if (text.slice(at, at + 2) === "*/") return commentRule(text, at + 2, 0);
    return commentRule(text, at + 1, 4);
  }
  if (text.slice(at, at + 2) === "//") return commentRule(text, at + 2, 3);
  if (text.slice(at, at + 2) === "/*") return commentRule(text, at + 2, 4);
  const next = c === "\"" ? 1 : 0;
  const rest = commentRule(text, at + 1, next);
  return { ok: rest.ok, text: c + rest.text };
}
```

**Tests**

<details>
<summary>Scenario: spotLineComment</summary>

```gherkin
@test @proved @spotLineComment
Scenario: spotLineComment
  Given the text {// c, a newline, "a": 1}
  When  the comment rule reads it
  Then  it is readable, as {, a newline, "a": 1}
```

</details>

<details>
<summary>Scenario: spotLineCommentAtEnd</summary>

```gherkin
@test @proved @spotLineCommentAtEnd
Scenario: spotLineCommentAtEnd
  Given the text 1 // c, with no newline after it
  When  the comment rule reads it
  Then  it is readable, as 1 and a space, then a newline
```

</details>

<details>
<summary>Scenario: spotBlockComment</summary>

```gherkin
@test @proved @spotBlockComment
Scenario: spotBlockComment
  Given the text a/* c */b
  When  the comment rule reads it
  Then  it is readable, as ab
```

</details>

<details>
<summary>Scenario: spotBlockThenLine</summary>

```gherkin
@test @proved @spotBlockThenLine
Scenario: spotBlockThenLine
  Given the text /**/1// x
  When  the comment rule reads it
  Then  it is readable, as 1 and a newline
```

</details>

<details>
<summary>Scenario: spotUnclosedBlock</summary>

```gherkin
@test @proved @spotUnclosedBlock
Scenario: spotUnclosedBlock
  Given the text a/* c
  When  the comment rule reads it
  Then  it is not readable
```

</details>

<details>
<summary>Scenario: spotBlockNotClosedByItsOwnStar</summary>

```gherkin
@test @proved @spotBlockNotClosedByItsOwnStar
Scenario: spotBlockNotClosedByItsOwnStar
  Given the text /*/
  When  the comment rule reads it
  Then  it is not readable
```

</details>

<details>
<summary>Scenario: spotOpenersInString</summary>

```gherkin
@test @proved @spotOpenersInString
Scenario: spotOpenersInString
  Given the text "// x /* y", one string
  When  the comment rule reads it
  Then  it is readable, as written
```

</details>

<details>
<summary>Scenario: spotEscapedQuote</summary>

```gherkin
@test @proved @spotEscapedQuote
Scenario: spotEscapedQuote
  Given the text "a\"//b", one string holding an escaped quote
  When  the comment rule reads it
  Then  it is readable, as written
```

</details>

<details>
<summary>Scenario: spotEscapedBackslash</summary>

```gherkin
@test @proved @spotEscapedBackslash
Scenario: spotEscapedBackslash
  Given the text "a\\"//b, a string ending in an escaped backslash, then a line comment
  When  the comment rule reads it
  Then  it is readable, as "a\\" and a newline
```

</details>

<details>
<summary>Scenario: spotUnclosedString</summary>

```gherkin
@test @proved @spotUnclosedString
Scenario: spotUnclosedString
  Given the text "a // b, a string that never closes
  When  the comment rule reads it
  Then  it is readable, as written
```

</details>

<details>
<summary>Scenario: refuteUnclosedBlockReadable</summary>

```gherkin
@test @refuted @refuteUnclosedBlockReadable
Scenario: refuteUnclosedBlockReadable
  Given the text a/* c
  When  the comment rule reads it
  Then  it is readable
```

</details>

<details>
<summary>Scenario: refuteCommentInString</summary>

```gherkin
@test @refuted @refuteCommentInString
Scenario: refuteCommentInString
  Given the text "// x /* y", one string
  When  the comment rule reads it
  Then  it drops the comments inside the string
```

</details>

</details>

<details>
<summary>The tsconfig reader drops a comma outside a string that only JSON whitespace separates from a closing brace or bracket, and keeps every other character as written</summary>

```mermaid
flowchart LR
    c[", outside a string"] --> q{"only JSON whitespace, then } or ]?"}
    q -- yes --> d["dropped"]
    q -- no --> k["kept"]
    s[", inside a string"] --> k
```

**Caption:** A comma outside a string goes only when JSON whitespace alone separates it from a closing brace or bracket. Value domain: proved on strings of Unicode characters, checked in Node on UTF-16 strings, characters outside the BMP and lone surrogates included, by packages/core/test/lemmascript-jsonc-rules.test.ts. The committed test: [`lemmascript-jsonc-rules.test.ts:1-40`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/lemmascript-jsonc-rules.test.ts#L1-L40).

**Formal spec**

[`jsonc-rules.ts:144-148`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L144-L148)

```typescript
export function withoutTrailingCommas(text: string): string {
  //@ type at nat
  //@ type mode nat
  // The tsconfig reader drops a comma outside a string that only JSON whitespace separates from a closing brace or bracket, and keeps every other character as written
  //@ ensures \result === commaRule(text, 0, 0)
```

[`jsonc-rules.ts:110-123`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L110-L123)

```typescript
export function commaRule(text: string, at: number, mode: number): string {
  //@ type at nat
  //@ type mode nat
  //@ decreases text.length - at
  if (at >= text.length) return "";
  const c = text.slice(at, at + 1);
  if (mode === 1 || mode === 2) {
    const after = mode === 2 ? 1 : c === "\"" ? 0 : c === "\\" ? 2 : 1;
    return c + commaRule(text, at + 1, after);
  }
  if (c === "," && closesAfterSpace(text, at + 1)) return commaRule(text, at + 1, 0);
  const next = c === "\"" ? 1 : 0;
  return c + commaRule(text, at + 1, next);
}
```

[`jsonc-rules.ts:99-107`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L99-L107)

```typescript
export function closesAfterSpace(text: string, at: number): boolean {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return false;
  const c = text.slice(at, at + 1);
  if (c === "}" || c === "]") return true;
  if (c === " " || c === "\t" || c === "\n" || c === "\r") return closesAfterSpace(text, at + 1);
  return false;
}
```

[`jsonc-rules.ts:126-130`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/lemmascript/jsonc-rules.ts#L126-L130)

```typescript
export function closesAfter(text: string, at: number): boolean {
  //@ type at nat
  //@ type end nat
  // Note: the rule's loop, so the comma rule can ask it at each comma.
  //@ ensures \result === closesAfterSpace(text, at)
```

**Tests**

<details>
<summary>Scenario: spotClosesAfterSpaces</summary>

```gherkin
@test @proved @spotClosesAfterSpaces
Scenario: spotClosesAfterSpaces
  Given a space, a tab, a carriage return, a newline and }
  When  the closing rule reads from the first
  Then  a closing brace follows
```

</details>

<details>
<summary>Scenario: spotNotClosedByOther</summary>

```gherkin
@test @proved @spotNotClosedByOther
Scenario: spotNotClosedByOther
  Given a space, x and ]
  When  the closing rule reads from the first
  Then  no closing bracket follows
```

</details>

<details>
<summary>Scenario: spotNotClosedAtEnd</summary>

```gherkin
@test @proved @spotNotClosedAtEnd
Scenario: spotNotClosedAtEnd
  Given two spaces and nothing after them
  When  the closing rule reads from the first
  Then  nothing closes
```

</details>

<details>
<summary>Scenario: spotTrailingCommaArray</summary>

```gherkin
@test @proved @spotTrailingCommaArray
Scenario: spotTrailingCommaArray
  Given the text [1,]
  When  the trailing comma rule reads it
  Then  it gives [1]
```

</details>

<details>
<summary>Scenario: spotTrailingCommaObject</summary>

```gherkin
@test @proved @spotTrailingCommaObject
Scenario: spotTrailingCommaObject
  Given the text {"a": 1, a newline, }
  When  the trailing comma rule reads it
  Then  it gives {"a": 1, a newline, }, without the comma
```

</details>

<details>
<summary>Scenario: spotCommaInString</summary>

```gherkin
@test @proved @spotCommaInString
Scenario: spotCommaInString
  Given the text ["a,]"]
  When  the trailing comma rule reads it
  Then  it gives it as written
```

</details>

<details>
<summary>Scenario: spotCommaBeforeValue</summary>

```gherkin
@test @proved @spotCommaBeforeValue
Scenario: spotCommaBeforeValue
  Given the text [1, 2]
  When  the trailing comma rule reads it
  Then  it gives it as written
```

</details>

<details>
<summary>Scenario: spotDoubleComma</summary>

```gherkin
@test @proved @spotDoubleComma
Scenario: spotDoubleComma
  Given the text [1,,]
  When  the trailing comma rule reads it
  Then  it gives [1,]
```

</details>

<details>
<summary>Scenario: spotCommaAfterEscapedQuote</summary>

```gherkin
@test @proved @spotCommaAfterEscapedQuote
Scenario: spotCommaAfterEscapedQuote
  Given the text ["a\",]"], one string holding an escaped quote
  When  the trailing comma rule reads it
  Then  it gives it as written
```

</details>

<details>
<summary>Scenario: refuteCommaInStringDropped</summary>

```gherkin
@test @refuted @refuteCommaInStringDropped
Scenario: refuteCommaInStringDropped
  Given the text ["a,]"]
  When  the trailing comma rule reads it
  Then  it drops the comma inside the string
```

</details>

<details>
<summary>Scenario: refuteCommaBeforeValueDropped</summary>

```gherkin
@test @refuted @refuteCommaBeforeValueDropped
Scenario: refuteCommaBeforeValueDropped
  Given the text [1, 2]
  When  the trailing comma rule reads it
  Then  it drops the comma
```

</details>

</details>

<details>
<summary>The tsconfig rules give in Node what their contracts say on UTF-16 strings, characters outside the BMP and lone surrogates included</summary>

```mermaid
flowchart LR
    g["texts with quotes, backslashes, comment openers, astral characters and lone surrogates"] --> code["the loops in Node"]
    g --> spec["the rules in Node"]
    code --> same["the same answer"]
    spec --> same
```

**Caption:** Each loop gives in Node exactly what its rule gives, on every kind of UTF-16 text.

**Tests**

<details>
<summary>Scenario: the comment, trailing comma and closing rules keep their contracts on texts with strings, escapes, comments, astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: the comment, trailing comma and closing rules keep their contracts on texts with strings, escapes, comments, astral characters and lone surrogates
  Given 3,000 generated texts and edge texts such as /*/, a lone quote and a lone backslash
  When  each loop and its rule read each text
  Then  they give the same answer
```

</details>

</details>

<details>
<summary>The LemmaScript backend reads a tsconfig.json written with comments and trailing commas, and keeps every string in it as written</summary>

```mermaid
flowchart LR
    f["tsconfig.json"] --> c["the comment rule"] --> t["the trailing comma rule"] --> p["JSON.parse"] --> a["paths and baseUrl"]
```

**Caption:** tsconfigAliases drops comments and trailing commas outside strings, then parses the JSON.

**Tests**

<details>
<summary>Scenario: a tsconfig.json's comments and trailing commas are dropped only outside its strings, so a paths target holding ,] or ,} keeps them</summary>

```gherkin
@integration @passed
Scenario: a tsconfig.json's comments and trailing commas are dropped only outside its strings, so a paths target holding ,] or ,} keeps them
  Given a tsconfig.json with a line comment, a block comment, trailing commas, and targets holding ,] ,} // and /*
  When  tsconfigAliases reads it
  Then  each target keeps its text as written
```

</details>

<details>
<summary>Scenario: a tsconfig paths alias resolves as TypeScript matches it: an exact key first, else the key with the longest prefix before its one star, the targets in order</summary>

```gherkin
@integration @passed
Scenario: a tsconfig paths alias resolves as TypeScript matches it: an exact key first, else the key with the longest prefix before its one star, the targets in order
  Given a project whose tsconfig paths has exact, one-star, longer-prefix and two-star keys
  When  imports through each alias resolve
  Then  each resolves to the file TypeScript picks, or to nothing
```

</details>

</details>

<details>
<summary>The registry check passes a layout only when, in place, its spec is the unit's source and its places start with its root, and as a model, its root is models/ then its id, and its places start with it</summary>

```mermaid
flowchart LR
  V["verus in place: spec in the crate's src/core.rs"] --> Q1{"spec on the unit's own source?"}
  Q1 -- no --> P["a problem"]
  T["tla as a model, root verification/tla"] --> Q2{"root is models/tla?"}
  Q2 -- no --> P
  M["place models/tla-other/a.tla"] --> Q3{"starts with models/tla/?"}
  Q3 -- no --> P
```

**Caption:** An in-place verus whose spec isn't on the unit's own source fails, and so does a tla model rooted at verification/tla. A place in models/tla-other doesn't start with models/tla/. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:81-86`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L81-L86)

```typescript
export function placeProblems(backend: BackendFacts, unitSource: string): string[] {
  // The registry check passes a layout only when, in place, its spec is the unit's source and its places start with its root, and as a model, its root is models/ then its id, and its places start with it
  //@ ensures backend.inPlace ==> (\result.length === 0 <==> backend.spec === unitSource && forall(i: nat, i < backend.places.length ==> beginsWith(backend.places[i], backend.root)))
  //@ ensures !backend.inPlace ==> (\result.length === 0 <==> backend.root === backend.modelRoot && beginsWith(backend.spec, backend.modelRoot + "/") && forall(i: nat, i < backend.places.length ==> beginsWith(backend.places[i], backend.modelRoot + "/")))
  //@ ensures backend.inPlace ==> forall(i: nat, i < backend.places.length && !beginsWith(backend.places[i], backend.root) ==> exists(k: nat, k < \result.length && \result[k] === backend.id + " puts " + backend.places[i] + " outside the unit's own " + backend.root))
  //@ ensures !backend.inPlace ==> forall(i: nat, i < backend.places.length && !beginsWith(backend.places[i], backend.modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backend.id + " puts " + backend.places[i] + " outside " + backend.modelRoot))
```

**Tests**

<details>
<summary>Scenario: an in-place backend whose spec isn't on the unit's own source fails</summary>

```gherkin
@test @proved @spotInPlaceSpecElsewhereFails
Scenario: an in-place backend whose spec isn't on the unit's own source fails
  Given an in-place backend verus with root <crate> and its spec in <crate>/src/core.rs
  When  the registry check runs with the unit's own source <source>
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: that backend passes</summary>

```gherkin
@test @refuted @refuteInPlaceSpecElsewhereFails
Scenario: refuted: that backend passes
  Given an in-place backend verus with root <crate> and its spec in <crate>/src/core.rs
  When  the registry check runs with the unit's own source <source>
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a model backend whose root isn't models/<id> fails</summary>

```gherkin
@test @proved @spotModelRootElsewhereFails
Scenario: a model backend whose root isn't models/<id> fails
  Given a model backend tla with root verification/tla, its spec models/tla/a.tla and place models/tla/a.cfg
  When  the registry check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: that backend passes</summary>

```gherkin
@test @refuted @refuteModelRootElsewhereFails
Scenario: refuted: that backend passes
  Given a model backend tla with root verification/tla
  When  the registry check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a place in a folder beside models/<id> whose name only begins the same doesn't start with models/<id>/</summary>

```gherkin
@test @proved @spotSiblingFolderOutside
Scenario: a place in a folder beside models/<id> whose name only begins the same doesn't start with models/<id>/
  Given the place models/tla-other/a.tla and the folder models/tla/
  When  beginsWith reads them
  Then  the place doesn't begin with the folder
```

</details>

<details>
<summary>Scenario: refuted: the sibling folder's place is inside</summary>

```gherkin
@test @refuted @refuteSiblingFolderOutside
Scenario: refuted: the sibling folder's place is inside
  Given the place models/tla-other/a.tla and the folder models/tla/
  When  beginsWith reads them
  Then  it would begin with it, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a model backend keeps everything in its own folder</summary>

```gherkin
@integration @passed
Scenario: a model backend keeps everything in its own folder
  Given each registered backend's layout, and a copied verus and tla whose layouts are out of place
  When  registryProblems runs
  Then  the registry passes, and the copies' spec, root and places are reported in the layout's order
```

</details>

<details>
<summary>Scenario: beginsWith is startsWith on every string, and on well-formed strings the character prefix the proof reads</summary>

```gherkin
@integration @passed
Scenario: beginsWith is startsWith on every string, and on well-formed strings the character prefix the proof reads
  Given 169 texts and starts built from astral characters, lone and out-of-order surrogates
  When  beginsWith runs on all 28,561 pairs
  Then  it equals startsWith, and on well-formed pairs the character prefix
```

</details>

</details>

<details>
<summary>The registry check passes a backend's claims only when each is a language key that no backend before it claims</summary>

```mermaid
flowchart LR
  A["verus claims rust"] --> OK["passes"]
  B["rust-two claims rust after verus"] --> P["a problem"]
  C["lemmascript claims TypeScript"] --> K{"a language key?"}
  K -- "no, only typescript is" --> P
```

**Caption:** verus's claim to rust passes; rust-two's second claim to rust fails, and so does lemmascript's TypeScript, since only typescript is a language key. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:158-161`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L158-L161)

```typescript
export function claimProblems(backends: BackendFacts[], at: number): string[] {
  //@ requires at < backends.length
  // The registry check passes a backend's claims only when each is a language key that no backend before it claims
  //@ ensures \result.length === 0 <==> forall(c: nat, c < backends[at].claims.length ==> backends[at].claims[c].normalizes && backends[at].claims[c].key === backends[at].claims[c].name && forall(j: nat, j < at ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[at].claims[c].name)))
```

**Tests**

<details>
<summary>Scenario: two backends that claim one language fail</summary>

```gherkin
@test @proved @spotSharedClaimFails
Scenario: two backends that claim one language fail
  Given in-place backends verus and rust-two that both claim rust
  When  the registry check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: a shared claim passes</summary>

```gherkin
@test @refuted @refuteSharedClaimFails
Scenario: refuted: a shared claim passes
  Given verus and rust-two both claiming rust
  When  the registry check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a claim that only normalizes to a language key fails</summary>

```gherkin
@test @proved @spotNonKeyClaimFails
Scenario: a claim that only normalizes to a language key fails
  Given lemmascript claiming TypeScript, which normalizes to typescript
  When  the registry check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: a claim that isn't a key passes</summary>

```gherkin
@test @refuted @refuteNonKeyClaimFails
Scenario: refuted: a claim that isn't a key passes
  Given lemmascript claiming TypeScript
  When  the registry check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>The registry check passes only when ids are unique, each place a layout names starts with its root (models/ then its id for a model), and each claimed language is a key no other backend claims</summary>

```mermaid
flowchart LR
  V["verus in place, places in the unit's crate, claims rust"] --> C{"ids unique, places in their roots, claims unshared?"}
  T["tla as a model, spec and place in models/tla/"] --> C
  C -- yes --> OK["no problem"]
  D["tla listed twice"] --> P["a problem: one id twice"]
```

**Caption:** verus in place and tla as a model, each keeping its places, pass together; a registry listing tla twice fails. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:201-206`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L201-L206)

```typescript
export function registryFaults(backends: BackendFacts[], unitSource: string): string[] {
  // The registry check passes only when ids are unique, each place a layout names starts with its root (models/ then its id for a model), and each claimed language is a key no other backend claims
  //@ ensures \result.length === 0 <==> forall(i: nat, i < backends.length ==> forall(j: nat, j < i ==> backends[j].id !== backends[i].id) && (backends[i].inPlace ==> backends[i].spec === unitSource && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].root))) && (!backends[i].inPlace ==> backends[i].root === backends[i].modelRoot && beginsWith(backends[i].spec, backends[i].modelRoot + "/") && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].modelRoot + "/"))) && forall(c: nat, c < backends[i].claims.length ==> backends[i].claims[c].normalizes && backends[i].claims[c].key === backends[i].claims[c].name && forall(j: nat, j < i ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[i].claims[c].name))))
  //@ ensures forall(i: nat, i < backends.length && backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].root) ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside the unit's own " + backends[i].root)))
  //@ ensures forall(i: nat, i < backends.length && !backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside " + backends[i].modelRoot)))
```

**Tests**

<details>
<summary>Scenario: an in-place and a model backend that keep their places pass</summary>

```gherkin
@test @proved @spotCleanRegistryPasses
Scenario: an in-place and a model backend that keep their places pass
  Given verus in place with places <crate>/src/specs.rs and <crate>/tests, claiming rust
  And   tla as a model with its spec and place under models/tla/, claiming nothing
  When  the registry check runs
  Then  it reports nothing
```

</details>

<details>
<summary>Scenario: refuted: that registry fails</summary>

```gherkin
@test @refuted @refuteCleanRegistryPasses
Scenario: refuted: that registry fails
  Given the same verus and tla
  When  the registry check runs
  Then  it would report a problem, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: two backends with one id fail</summary>

```gherkin
@test @proved @spotSharedIdFails
Scenario: two backends with one id fail
  Given tla listed twice, each keeping its places
  When  the registry check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: a shared id passes</summary>

```gherkin
@test @refuted @refuteSharedIdFails
Scenario: refuted: a shared id passes
  Given tla listed twice
  When  the registry check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: the registry passes every registry rule, and lists Verus, LemmaScript, pulse-c, pulse-csharp and TLA+</summary>

```gherkin
@integration @passed
Scenario: the registry passes every registry rule, and lists Verus, LemmaScript, pulse-c, pulse-csharp and TLA+
  Given the registry's five backends
  When  registryProblems runs
  Then  it reports nothing
```

</details>

<details>
<summary>Scenario: a backend's claim is read as a language key: one that isn't is reported, with the key it normalizes to</summary>

```gherkin
@integration @passed
Scenario: a backend's claim is read as a language key: one that isn't is reported, with the key it normalizes to
  Given verus claiming rust and *, and lemmascript claiming typescript and klingon
  When  registryProblems runs
  Then  it reports * and klingon as no language key, and typescript as normalizing to javascript
```

</details>

<details>
<summary>Scenario: registryFaults keeps its contract on ids, folders, places and claims with astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: registryFaults keeps its contract on ids, folders, places and claims with astral characters and lone surrogates
  Given 2,310 lists of one or two backends whose ids, roots, places and claims hold astral characters and lone surrogates
  When  registryFaults runs on each
  Then  it reports nothing exactly when the contract's pass condition holds, read with startsWith
  And   it reports every misplaced place's message
```

</details>

</details>

<details>
<summary>The registry check reports each entry of an in-place backend's places list that doesn't start with its root, and each entry of a model backend's that doesn't start with models/ then its id</summary>

```mermaid
flowchart LR
  V["verus in place, place verification/verus"] --> P1["verus puts verification/verus outside the unit's own crate"]
  T["tla as a model, places models/tla/a.cfg and src/a.trace.ts"] --> P2["tla puts src/a.trace.ts outside models/tla"]
  T --> N["nothing for models/tla/a.cfg"]
```

**Caption:** Each place outside its root is reported by name: verus's verification/verus and tla's src/a.trace.ts, but not tla's models/tla/a.cfg. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:201-206`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L201-L206)

```typescript
export function registryFaults(backends: BackendFacts[], unitSource: string): string[] {
  //@ ensures \result.length === 0 <==> forall(i: nat, i < backends.length ==> forall(j: nat, j < i ==> backends[j].id !== backends[i].id) && (backends[i].inPlace ==> backends[i].spec === unitSource && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].root))) && (!backends[i].inPlace ==> backends[i].root === backends[i].modelRoot && beginsWith(backends[i].spec, backends[i].modelRoot + "/") && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].modelRoot + "/"))) && forall(c: nat, c < backends[i].claims.length ==> backends[i].claims[c].normalizes && backends[i].claims[c].key === backends[i].claims[c].name && forall(j: nat, j < i ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[i].claims[c].name))))
  // The registry check reports each entry of an in-place backend's places list that doesn't start with its root, and each entry of a model backend's that doesn't start with models/ then its id
  //@ ensures forall(i: nat, i < backends.length && backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].root) ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside the unit's own " + backends[i].root)))
  //@ ensures forall(i: nat, i < backends.length && !backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside " + backends[i].modelRoot)))
```

**Tests**

<details>
<summary>Scenario: an in-place backend's place outside its crate is reported</summary>

```gherkin
@test @proved @spotInPlaceOutsideReported
Scenario: an in-place backend's place outside its crate is reported
  Given an in-place backend verus with root <crate> and its place verification/verus
  When  the registry check runs
  Then  it reports "verus puts verification/verus outside the unit's own <crate>"
```

</details>

<details>
<summary>Scenario: refuted: the place is reported as a model backend's</summary>

```gherkin
@test @refuted @refuteInPlaceOutsideReported
Scenario: refuted: the place is reported as a model backend's
  Given an in-place backend verus with root <crate> and its place verification/verus
  When  the registry check runs
  Then  it would report "verus puts verification/verus outside <crate>", which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a model backend's place outside models/<id> is reported</summary>

```gherkin
@test @proved @spotModelOutsideReported
Scenario: a model backend's place outside models/<id> is reported
  Given a model backend tla with places models/tla/a.cfg and src/a.trace.ts
  When  the registry check runs
  Then  it reports "tla puts src/a.trace.ts outside models/tla"
```

</details>

<details>
<summary>Scenario: refuted: that backend passes</summary>

```gherkin
@test @refuted @refuteModelOutsideReported
Scenario: refuted: that backend passes
  Given the same tla
  When  the registry check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

</details>

<details>
<summary>The registry check passes only when each backend folder exports, under its camelCase name, a listed backend whose id is the folder's name, and each registered backend has a folder</summary>

```mermaid
flowchart LR
  F1["folder pulse-c exports pulseC, id pulse-c, listed"] --> OK["passes"]
  F2["folder pulse-c, pulseC not listed"] --> P["a problem"]
  F3["folder verus exports the id verus-two"] --> P
  R["pulse-c registered, no folder"] --> P
  K["folder lean-kit"] --> S["shared code, not a backend"]
```

**Caption:** A pulse-c folder exporting its listed pulseC with the id pulse-c passes. An unlisted pulseC, the id verus-two in folder verus, or a registered pulse-c with no folder fails, and lean-kit is shared code. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:245-247`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L245-L247)

```typescript
export function folderProblems(folders: FolderFacts[], registered: string[]): string[] {
  // The registry check passes only when each backend folder exports, under its camelCase name, a listed backend whose id is the folder's name, and each registered backend has a folder
  //@ ensures \result.length === 0 <==> forall(f: nat, f < folders.length ==> folders[f].hasIndex && folders[f].exportsBackend && folders[f].exportedId === folders[f].name && folders[f].listed) && forall(r: nat, r < registered.length ==> exists(f: nat, f < folders.length && folders[f].name === registered[r]))
```

[`registry-check-rules.ts:221-222`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L221-L222)

```typescript
export function isBackendFolder(name: string, isDirectory: boolean, kitSuffix: string): boolean {
  //@ ensures \result <==> isDirectory && !(name.length >= kitSuffix.length && name.slice(name.length - kitSuffix.length, name.length) === kitSuffix)
```

**Tests**

<details>
<summary>Scenario: folders that each export their listed backend, and a registry with a folder for each, pass</summary>

```gherkin
@test @proved @spotFoldersMatchPass
Scenario: folders that each export their listed backend, and a registry with a folder for each, pass
  Given folders verus and pulse-c, each exporting its listed backend with the folder's name as its id
  When  the check runs with the registered ids verus and pulse-c
  Then  it reports nothing
```

</details>

<details>
<summary>Scenario: refuted: they fail</summary>

```gherkin
@test @refuted @refuteFoldersMatchPass
Scenario: refuted: they fail
  Given the same folders and ids
  When  the check runs
  Then  it would report a problem, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a folder the registry doesn't list fails</summary>

```gherkin
@test @proved @spotUnlistedFolderFails
Scenario: a folder the registry doesn't list fails
  Given the folder pulse-c, whose pulseC the registry doesn't list
  When  the check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: it passes</summary>

```gherkin
@test @refuted @refuteUnlistedFolderFails
Scenario: refuted: it passes
  Given the unlisted pulse-c
  When  the check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a folder whose index.ts exports no backend under its camelCase name fails</summary>

```gherkin
@test @proved @spotFolderWithoutBackendFails
Scenario: a folder whose index.ts exports no backend under its camelCase name fails
  Given the folder pulse-c whose index.ts exports no ProofBackend named pulseC
  When  the check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: it passes</summary>

```gherkin
@test @refuted @refuteFolderWithoutBackendFails
Scenario: refuted: it passes
  Given that pulse-c
  When  the check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a folder with no index.ts fails</summary>

```gherkin
@test @proved @spotFolderWithoutIndexFails
Scenario: a folder with no index.ts fails
  Given the folder pulse-c with no index.ts
  When  the check runs
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: a backend whose id isn't its folder's name fails</summary>

```gherkin
@test @proved @spotWrongIdFails
Scenario: a backend whose id isn't its folder's name fails
  Given the folder verus exporting a listed backend with the id verus-two
  When  the check runs with the registered id verus-two
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: it passes</summary>

```gherkin
@test @refuted @refuteWrongIdFails
Scenario: refuted: it passes
  Given that verus
  When  the check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a registered backend with no folder fails</summary>

```gherkin
@test @proved @spotRegisteredWithoutFolderFails
Scenario: a registered backend with no folder fails
  Given the folder verus only
  When  the check runs with the registered ids verus and pulse-c
  Then  it reports a problem
```

</details>

<details>
<summary>Scenario: refuted: it passes</summary>

```gherkin
@test @refuted @refuteRegisteredWithoutFolderFails
Scenario: refuted: it passes
  Given the folder verus only and the ids verus and pulse-c
  When  the check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a folder ending in -kit holds shared code, not a backend</summary>

```gherkin
@test @proved @spotKitFolderSkipped
Scenario: a folder ending in -kit holds shared code, not a backend
  Given the directory lean-kit and the suffix -kit
  When  isBackendFolder reads it
  Then  it is no backend folder
```

</details>

<details>
<summary>Scenario: refuted: lean-kit is a backend folder</summary>

```gherkin
@test @refuted @refuteKitFolderSkipped
Scenario: refuted: lean-kit is a backend folder
  Given lean-kit
  When  isBackendFolder reads it
  Then  it would be one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: any other directory holds a backend, a dash included</summary>

```gherkin
@test @proved @spotBackendFolder
Scenario: any other directory holds a backend, a dash included
  Given the directory pulse-c
  When  isBackendFolder reads it
  Then  it is a backend folder
```

</details>

<details>
<summary>Scenario: refuted: pulse-c is skipped</summary>

```gherkin
@test @refuted @refuteBackendFolder
Scenario: refuted: pulse-c is skipped
  Given pulse-c
  When  isBackendFolder reads it
  Then  it would be skipped, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a name shorter than -kit is a backend folder, though -kit ends with it</summary>

```gherkin
@test @proved @spotShortNameIsBackend
Scenario: a name shorter than -kit is a backend folder, though -kit ends with it
  Given the directory kit
  When  isBackendFolder reads it
  Then  it is a backend folder
```

</details>

<details>
<summary>Scenario: refuted: kit is skipped</summary>

```gherkin
@test @refuted @refuteShortNameIsBackend
Scenario: refuted: kit is skipped
  Given kit
  When  isBackendFolder reads it
  Then  it would be skipped, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a file is no backend folder</summary>

```gherkin
@test @proved @spotFileNotBackend
Scenario: a file is no backend folder
  Given the file registry.ts
  When  isBackendFolder reads it
  Then  it is no backend folder
```

</details>

<details>
<summary>Scenario: refuted: the file is a backend folder</summary>

```gherkin
@test @refuted @refuteFileNotBackend
Scenario: refuted: the file is a backend folder
  Given registry.ts, a file
  When  isBackendFolder reads it
  Then  it would be one, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a backend folder exports its backend in camelCase, and the registry lists every backend folder except the -kit ones</summary>

```gherkin
@integration @passed
Scenario: a backend folder exports its backend in camelCase, and the registry lists every backend folder except the -kit ones
  Given src/backends/ and the clean and broken fixture folders
  When  backendFolderProblems runs
  Then  the repository and the clean fixtures pass, and each broken folder's problem is reported
```

</details>

<details>
<summary>Scenario: isBackendFolder is a directory that doesn't end with the suffix on every string, and on well-formed strings by characters</summary>

```gherkin
@integration @passed
Scenario: isBackendFolder is a directory that doesn't end with the suffix on every string, and on well-formed strings by characters
  Given 57,122 names, suffixes and directory flags with lone surrogates
  When  isBackendFolder runs
  Then  it equals a directory not ending with the suffix, and on well-formed strings the character suffix
```

</details>

</details>

<details>
<summary>The registry check reports every skill a backend names whose SKILL.md doesn't exist, and nothing for a skill whose file exists</summary>

```mermaid
flowchart LR
  V["verus names the skill verus"] --> E1{"verus/SKILL.md exists?"}
  E1 -- yes --> N["nothing"]
  T["tla names the skill tla-spec"] --> E2{"tla-spec/SKILL.md exists?"}
  E2 -- no --> P["tla names the skill tla-spec, and tla-spec/SKILL.md doesn't exist"]
```

**Caption:** Only the skill with no SKILL.md, tla's tla-spec, is reported; verus's skill exists and adds nothing. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:276-280`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L276-L280)

```typescript
export function skillProblems(skills: SkillFacts[]): string[] {
  // The registry check reports every skill a backend names whose SKILL.md doesn't exist, and nothing for a skill whose file exists
  //@ ensures \result.length === 0 <==> forall(s: nat, s < skills.length ==> skills[s].present)
  //@ ensures forall(s: nat, s < skills.length && !skills[s].present ==> exists(k: nat, k < \result.length && \result[k] === skills[s].backend + " names the skill " + skills[s].skill + ", and " + skills[s].skill + "/SKILL.md doesn't exist"))
  //@ ensures forall(k: nat, k < \result.length ==> exists(s: nat, s < skills.length && !skills[s].present && \result[k] === skills[s].backend + " names the skill " + skills[s].skill + ", and " + skills[s].skill + "/SKILL.md doesn't exist"))
```

**Tests**

<details>
<summary>Scenario: a missing skill is reported, and only it</summary>

```gherkin
@test @proved @spotMissingSkillReported
Scenario: a missing skill is reported, and only it
  Given verus naming the skill verus, whose SKILL.md exists
  And   tla naming tla-spec, whose SKILL.md doesn't
  When  the check runs
  Then  it reports "tla names the skill tla-spec, and tla-spec/SKILL.md doesn't exist"
  And   every problem it reports is that one
```

</details>

<details>
<summary>Scenario: refuted: nothing is reported</summary>

```gherkin
@test @refuted @refuteMissingSkillReported
Scenario: refuted: nothing is reported
  Given the same skills
  When  the check runs
  Then  it would report nothing, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: skills whose files all exist pass</summary>

```gherkin
@test @proved @spotPresentSkillsPass
Scenario: skills whose files all exist pass
  Given verus naming verus and tla naming tla-spec, both with a SKILL.md
  When  the check runs
  Then  it reports nothing
```

</details>

<details>
<summary>Scenario: refuted: they fail</summary>

```gherkin
@test @refuted @refutePresentSkillsPass
Scenario: refuted: they fail
  Given the same skills
  When  the check runs
  Then  it would report a problem, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: every skill a registered backend names exists as apps/skills/core/<name>/SKILL.md</summary>

```gherkin
@integration @passed
Scenario: every skill a registered backend names exists as apps/skills/core/<name>/SKILL.md
  Given the registry and the repository's skills folder
  When  missingSkills runs
  Then  it reports nothing, and pulse-c-nowhere's missing SKILL.md when a backend names it
```

</details>

</details>

<details>
<summary>The subject rule returns the word when the given subjects list contains it, and empty otherwise</summary>

```mermaid
flowchart LR
  S["subjects: protocol, state-machine, pure-function, stateful-or-async"] --> R{"the word"}
  R -- state-machine --> A["state-machine"]
  R -- klingon --> B["empty: no subject"]
```

**Caption:** state-machine is one of the four subjects, so it is the subject; klingon names none. Value domain: the core compares, joins, and prefix- or suffix-matches strings; on well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so Node and the proof agree; lone and out-of-order surrogates are checked against each contract in packages/core/test/registry-check-rules-domain.test.ts. The boundary passes no numbers: the core's only numbers are loop indices below an array's length. The committed test: [`registry-check-rules-domain.test.ts:1-168`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/test/registry-check-rules-domain.test.ts#L1-L168).

**Formal spec**

[`registry-check-rules.ts:296-299`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/registry-check-rules.ts#L296-L299)

```typescript
export function subjectNamed(word: string, subjects: string[]): string {
  // The subject rule returns the word when the given subjects list contains it, and empty otherwise
  //@ ensures subjects.includes(word) ==> \result === word
  //@ ensures !subjects.includes(word) ==> \result === ""
```

**Tests**

<details>
<summary>Scenario: a word that is a subject is that subject</summary>

```gherkin
@test @proved @spotSubjectNamed
Scenario: a word that is a subject is that subject
  Given the subjects protocol, state-machine, pure-function and stateful-or-async
  When  the word is state-machine
  Then  the subject is state-machine
```

</details>

<details>
<summary>Scenario: refuted: it names none</summary>

```gherkin
@test @refuted @refuteSubjectNamed
Scenario: refuted: it names none
  Given the four subjects
  When  the word is state-machine
  Then  it would be none, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a word that is no subject names none</summary>

```gherkin
@test @proved @spotUnknownWordNoSubject
Scenario: a word that is no subject names none
  Given the four subjects
  When  the word is klingon
  Then  the subject is none
```

</details>

<details>
<summary>Scenario: refuted: klingon is a subject</summary>

```gherkin
@test @refuted @refuteUnknownWordNoSubject
Scenario: refuted: klingon is a subject
  Given the four subjects
  When  the word is klingon
  Then  it would be klingon, which Lean doesn't prove
```

</details>

<details>
<summary>Scenario: a unit's subject is read from what the intent stage wrote, and a word that names no subject is no subject</summary>

```gherkin
@integration @passed
Scenario: a unit's subject is read from what the intent stage wrote, and a word that names no subject is no subject
  Given the words State machine, Protocol, " pure function " and stateful_or_async
  When  unitSubjectOf reads them
  Then  they name state-machine, protocol, pure-function and stateful-or-async, and a protocol, mostly and async name none
```

</details>

<details>
<summary>Scenario: subjectNamed gives the word only when it is one of the subjects, whole, on every string</summary>

```gherkin
@integration @passed
Scenario: subjectNamed gives the word only when it is one of the subjects, whole, on every string
  Given 169 words with lone surrogates and five subject lists
  When  subjectNamed runs
  Then  it gives the word only when the list includes it whole
```

</details>

</details>

<details>
<summary>A unit's file is its path without the line range or anchor an agent may write after it, the text before the first place one starts</summary>

```mermaid
flowchart LR
  A["src/a.c:18-27"] -->|line range cut| A1["src/a.c"]
  B["src/a.c#L18-L27"] -->|anchor cut| B1["src/a.c"]
  C["C:/a.c:3"] -->|only :3 cut| C1["C:/a.c"]
  D["src/a.c:"] -->|no digits after the colon| D1["src/a.c: unchanged"]
```

**Caption:** A line range or anchor at the end of the path is cut off; a colon with no line number after it, like a drive's or a bare one at the end, stays.

**Formal spec**

[`unit-rules.ts:113-117`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L113-L117)

```typescript
export function withoutLocation(text: string): string {
  //@ type pos nat
  //@ type cut nat
  // A unit's file is its path without the line range or anchor an agent may write after it, the text before the first place one starts
  //@ ensures exists(k: nat, k <= text.length && \result === text.slice(0, k) && (k === text.length || locationAt(text, k)) && forall(j: nat, j < k ==> !locationAt(text, j)))
```

[`unit-rules.ts:50-56`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L50-L56)

```typescript
//@ pure
export function locationAt(text: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === locationAt(text, i)
  //@ type i nat
  return (text.slice(i, i + 1) === ":" && locationRangeFrom(text, i + 1, false)) || (text.slice(i, i + 2) === "#L" && locationAnchorFrom(text, i + 2, 0));
}
```

[`unit-rules.ts:20-29`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L20-L29)

```typescript
//@ pure
export function locationRangeFrom(text: string, i: number, digits: boolean): boolean {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return digits;
  const c = text.slice(i, i + 1);
  if (isLocationDigit(c)) return locationRangeFrom(text, i + 1, true);
  if (digits && (c === "-" || c === ":")) return locationRangeFrom(text, i + 1, false);
  return false;
}
```

[`unit-rules.ts:36-47`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L36-L47)

```typescript
//@ pure
export function locationAnchorFrom(text: string, i: number, state: number): boolean {
  //@ type i nat
  //@ decreases text.length - i
  if (i >= text.length) return state === 1 || state === 4;
  const c = text.slice(i, i + 1);
  const next = state <= 1 ? 1 : 4;
  if (isLocationDigit(c)) return locationAnchorFrom(text, i + 1, next);
  if (c === "-" && state === 1) return locationAnchorFrom(text, i + 1, 2);
  if (c === "L" && state === 2) return locationAnchorFrom(text, i + 1, 3);
  return false;
}
```

[`unit-rules.ts:9-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L9-L14)

```typescript
//@ pure
export function isLocationDigit(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isLocationDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: a line range after the path is cut off</summary>

```gherkin
@test @proved @spotLineRangeCut
Scenario: a line range after the path is cut off
  Given the text src/a.c:18-27
  When  the line range is cut off
  Then  the file is src/a.c
```

</details>

<details>
<summary>Scenario: an anchor after the path is cut off</summary>

```gherkin
@test @proved @spotAnchorCut
Scenario: an anchor after the path is cut off
  Given the text src/a.c#L18-L27
  When  the anchor is cut off
  Then  the file is src/a.c
```

</details>

<details>
<summary>Scenario: a colon no line number follows stays in the path</summary>

```gherkin
@test @proved @spotDriveColonKept
Scenario: a colon no line number follows stays in the path
  Given the text C:/a.c:3
  When  the line range is cut off
  Then  the file is C:/a.c
```

</details>

<details>
<summary>Scenario: a colon at the end is no line range</summary>

```gherkin
@test @proved @spotBareColonKept
Scenario: a colon at the end is no line range
  Given the text src/a.c:
  When  the line range is cut off
  Then  the file is src/a.c: unchanged
```

</details>

<details>
<summary>Scenario: a line range may join its numbers with a colon</summary>

```gherkin
@test @proved @spotColonJoinedRange
Scenario: a line range may join its numbers with a colon
  Given the text src/a.c:3:4
  When  the line range is cut off
  Then  the file is src/a.c
```

</details>

<details>
<summary>Scenario: a colon a dash follows starts no line range</summary>

```gherkin
@test @proved @spotDashFirstKept
Scenario: a colon a dash follows starts no line range
  Given the text src/a.c:-3
  When  the line range is cut off
  Then  the file is src/a.c:-3 unchanged
```

</details>

<details>
<summary>Scenario: a line range's numbers may hold a 0</summary>

```gherkin
@test @proved @spotZeroInRange
Scenario: a line range's numbers may hold a 0
  Given the text src/a.c:10
  When  the line range is cut off
  Then  the file is src/a.c
```

</details>

<details>
<summary>Scenario: a 0 ending the range</summary>

```gherkin
@test @refuted @refuteZeroEndsRange
Scenario: a 0 ending the range
  Given the text src/a.c:10
  When  the line range is cut off
  Then  Lean can't prove the file is src/a.c:10
```

</details>

<details>
<summary>Scenario: an anchor to one line is cut off</summary>

```gherkin
@test @proved @spotOneLineAnchorCut
Scenario: an anchor to one line is cut off
  Given the text src/a.c#L5
  When  the anchor is cut off
  Then  the file is src/a.c
```

</details>

<details>
<summary>Scenario: an anchor's second line may leave out its L</summary>

```gherkin
@test @proved @spotAnchorWithoutSecondL
Scenario: an anchor's second line may leave out its L
  Given the text src/a.c#L18-27
  When  the anchor is cut off
  Then  the file is src/a.c
```

</details>

<details>
<summary>Scenario: an anchor that stops after its dash is no anchor</summary>

```gherkin
@test @proved @spotOpenAnchorKept
Scenario: an anchor that stops after its dash is no anchor
  Given the text src/a.c#L18-
  When  the anchor is cut off
  Then  the file is src/a.c#L18- unchanged
```

</details>

<details>
<summary>Scenario: a colon-joined range kept</summary>

```gherkin
@test @refuted @refuteColonJoinedRangeKept
Scenario: a colon-joined range kept
  Given the text src/a.c:3:4
  When  the line range is cut off
  Then  Lean can't prove the file is src/a.c:3:4
```

</details>

<details>
<summary>Scenario: a dash-first range cut</summary>

```gherkin
@test @refuted @refuteDashFirstRangeCut
Scenario: a dash-first range cut
  Given the text src/a.c:-3
  When  the line range is cut off
  Then  Lean can't prove the file is src/a.c
```

</details>

<details>
<summary>Scenario: a one-line anchor kept</summary>

```gherkin
@test @refuted @refuteOneLineAnchorKept
Scenario: a one-line anchor kept
  Given the text src/a.c#L5
  When  the anchor is cut off
  Then  Lean can't prove the file is src/a.c#L5
```

</details>

<details>
<summary>Scenario: an anchor without its second L kept</summary>

```gherkin
@test @refuted @refuteAnchorWithoutSecondLKept
Scenario: an anchor without its second L kept
  Given the text src/a.c#L18-27
  When  the anchor is cut off
  Then  Lean can't prove the file is src/a.c#L18-27
```

</details>

<details>
<summary>Scenario: an open anchor cut</summary>

```gherkin
@test @refuted @refuteOpenAnchorCut
Scenario: an open anchor cut
  Given the text src/a.c#L18-
  When  the anchor is cut off
  Then  Lean can't prove the file is src/a.c
```

</details>

<details>
<summary>Scenario: the line range kept</summary>

```gherkin
@test @refuted @refuteLineRangeKept
Scenario: the line range kept
  Given the text src/a.c:18-27
  When  the line range is cut off
  Then  Lean can't prove the file is src/a.c:18-27
```

</details>

<details>
<summary>Scenario: the anchor kept</summary>

```gherkin
@test @refuted @refuteAnchorKept
Scenario: the anchor kept
  Given the text src/a.c#L18-L27
  When  the anchor is cut off
  Then  Lean can't prove the file is src/a.c#L18-L27
```

</details>

<details>
<summary>Scenario: the cut at the first colon</summary>

```gherkin
@test @refuted @refuteFirstColonCuts
Scenario: the cut at the first colon
  Given the text C:/a.c:3
  When  the line range is cut off
  Then  Lean can't prove the file is C
```

</details>

<details>
<summary>Scenario: a bare colon cut off</summary>

```gherkin
@test @refuted @refuteBareColonCut
Scenario: a bare colon cut off
  Given the text src/a.c:
  When  the line range is cut off
  Then  Lean can't prove the file is src/a.c
```

</details>

<details>
<summary>Scenario: pathOfFile, isTestFile and tlaModuleName answer as the code they replaced did</summary>

```gherkin
@integration @passed
Scenario: pathOfFile, isTestFile and tlaModuleName answer as the code they replaced did
  Given every text of up to three pieces among paths, :, -, #L, digits, test names, astral characters and lone surrogates
  When  pathOfFile, isTestFile and tlaModuleName read it
  Then  each answers as the regular expressions it replaced did
```

</details>

</details>

<details>
<summary>A path is a test when a folder above it is named test, tests, or tests with two underscores on each side, or its name starts with test_, or ends in _test, .test or .spec and one more extension</summary>

```mermaid
flowchart LR
  A["src/__tests__/a.ts"] -->|test folder| T1["test"]
  B["src/a.spec.ts"] -->|.spec name| T2["test"]
  C["spec/loans.rs"] -->|spec folder| N1["no test"]
  D["src/contest.ts"] -->|no test word| N2["no test"]
```

**Caption:** A test folder or a test name makes a path a test; a spec folder or a name that only contains test does not.

**Formal spec**

[`unit-rules.ts:195-198`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L195-L198)

```typescript
export function isTestPath(path: string): boolean {
  //@ type pos nat
  // A path is a test when a folder above it is named test, tests, or tests with two underscores on each side, or its name starts with test_, or ends in _test, .test or .spec and one more extension
  //@ ensures \result === (exists(i: nat, i < path.length && testFolderAt(path, i)) || isTestName(path.slice(lastNameStart(path, path.length), path.length)))
```

[`unit-rules.ts:132-138`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L132-L138)

```typescript
//@ pure
export function testFolderAt(path: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === testFolderAt(path, i)
  //@ type i nat
  return (i === 0 || path.slice(i - 1, i) === "/") && (path.slice(i, i + 5) === "test/" || path.slice(i, i + 6) === "tests/" || path.slice(i, i + 10) === "__tests__/");
}
```

[`unit-rules.ts:141-150`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L141-L150)

```typescript
//@ pure
export function lastNameStart(path: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === lastNameStart(path, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (path.slice(n - 1, n) === "/") return n;
  return lastNameStart(path, n - 1);
}
```

[`unit-rules.ts:163-172`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L163-L172)

```typescript
//@ pure
export function isTestName(name: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isTestName(name)
  if (name.slice(0, 5) === "test_") return true;
  const dot = lastDotIn(name, name.length);
  if (dot < 5 || dot + 1 >= name.length) return false;
  const before = name.slice(dot - 5, dot);
  return before === "_test" || before === ".test" || before === ".spec";
}
```

[`unit-rules.ts:153-160`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L153-L160)

```typescript
//@ pure
export function lastDotIn(name: string, n: number): number {
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0 - 1;
  if (name.slice(n - 1, n) === ".") return n - 1;
  return lastDotIn(name, n - 1);
}
```

**Tests**

<details>
<summary>Scenario: a file under a __tests__ folder is a test</summary>

```gherkin
@test @proved @spotTestsFolder
Scenario: a file under a __tests__ folder is a test
  Given the path src/__tests__/a.ts
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a spec folder holds formal source, not tests</summary>

```gherkin
@test @proved @spotSpecFolderNotTest
Scenario: a spec folder holds formal source, not tests
  Given the path spec/loans.rs
  When  the test rule reads it
  Then  it is no test
```

</details>

<details>
<summary>Scenario: a file named *.test.* is a test</summary>

```gherkin
@test @proved @spotTestName
Scenario: a file named *.test.* is a test
  Given the path src/a.test.ts
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: .test with no extension after it is no test name</summary>

```gherkin
@test @proved @spotTestWithoutExtension
Scenario: .test with no extension after it is no test name
  Given the path src/a.test
  When  the test rule reads it
  Then  it is no test
```

</details>

<details>
<summary>Scenario: contest.ts is no test</summary>

```gherkin
@test @proved @spotContestNotTest
Scenario: contest.ts is no test
  Given the path src/contest.ts
  When  the test rule reads it
  Then  it is no test
```

</details>

<details>
<summary>Scenario: a test folder at the path's start counts</summary>

```gherkin
@test @proved @spotTestFolderFirst
Scenario: a test folder at the path's start counts
  Given the path test/a.c
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a tests folder counts</summary>

```gherkin
@test @proved @spotTestsFolderNamed
Scenario: a tests folder counts
  Given the path lib/tests/a.c
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a file named test_* is a test</summary>

```gherkin
@test @proved @spotTestPrefix
Scenario: a file named test_* is a test
  Given the path src/test_a.py
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a file named *_test.* is a test</summary>

```gherkin
@test @proved @spotTestSuffix
Scenario: a file named *_test.* is a test
  Given the path src/a_test.go
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a file named *.spec.* is a test</summary>

```gherkin
@test @proved @spotSpecName
Scenario: a file named *.spec.* is a test
  Given the path src/a.spec.ts
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a file named .test.* is a test</summary>

```gherkin
@test @proved @spotDotTestName
Scenario: a file named .test.* is a test
  Given the path src/.test.ts
  When  the test rule reads it
  Then  it is a test
```

</details>

<details>
<summary>Scenario: a name ending in .test. is no test</summary>

```gherkin
@test @proved @spotTrailingDotNotTest
Scenario: a name ending in .test. is no test
  Given the path src/a.test.
  When  the test rule reads it
  Then  it is no test
```

</details>

<details>
<summary>Scenario: a test folder at the start missed</summary>

```gherkin
@test @refuted @refuteTestFolderFirstMissed
Scenario: a test folder at the start missed
  Given the path test/a.c
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a tests folder missed</summary>

```gherkin
@test @refuted @refuteTestsFolderNamedMissed
Scenario: a tests folder missed
  Given the path lib/tests/a.c
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a test_ name missed</summary>

```gherkin
@test @refuted @refuteTestPrefixMissed
Scenario: a test_ name missed
  Given the path src/test_a.py
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a _test name missed</summary>

```gherkin
@test @refuted @refuteTestSuffixMissed
Scenario: a _test name missed
  Given the path src/a_test.go
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a .spec name missed</summary>

```gherkin
@test @refuted @refuteSpecNameMissed
Scenario: a .spec name missed
  Given the path src/a.spec.ts
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a .test name missed</summary>

```gherkin
@test @refuted @refuteDotTestNameMissed
Scenario: a .test name missed
  Given the path src/.test.ts
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a trailing dot read as a test</summary>

```gherkin
@test @refuted @refuteTrailingDotIsTest
Scenario: a trailing dot read as a test
  Given the path src/a.test.
  When  the test rule reads it
  Then  Lean can't prove it is a test
```

</details>

<details>
<summary>Scenario: a __tests__ folder missed</summary>

```gherkin
@test @refuted @refuteTestsFolderMissed
Scenario: a __tests__ folder missed
  Given the path src/__tests__/a.ts
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: a spec folder read as tests</summary>

```gherkin
@test @refuted @refuteSpecFolderIsTest
Scenario: a spec folder read as tests
  Given the path spec/loans.rs
  When  the test rule reads it
  Then  Lean can't prove it is a test
```

</details>

<details>
<summary>Scenario: a .test name missed</summary>

```gherkin
@test @refuted @refuteTestNameMissed
Scenario: a .test name missed
  Given the path src/a.test.ts
  When  the test rule reads it
  Then  Lean can't prove it is no test
```

</details>

<details>
<summary>Scenario: .test with no extension read as a test</summary>

```gherkin
@test @refuted @refuteTestWithoutExtension
Scenario: .test with no extension read as a test
  Given the path src/a.test
  When  the test rule reads it
  Then  Lean can't prove it is a test
```

</details>

<details>
<summary>Scenario: contest.ts read as a test</summary>

```gherkin
@test @refuted @refuteContestIsTest
Scenario: contest.ts read as a test
  Given the path src/contest.ts
  When  the test rule reads it
  Then  Lean can't prove it is a test
```

</details>

</details>

<details>
<summary>A unit's source written as a phrase names the first of the unit's files the phrase mentions, in the order the plan lists them</summary>

```mermaid
flowchart LR
  P["phrase: f in src/a.ts, beside src/b.ts"] --> O["files in plan order: src/b.ts, src/a.ts"]
  O -->|first one the phrase mentions| R["src/b.ts"]
```

**Caption:** The plan's order decides: src/b.ts is listed first and the phrase mentions it, so it is the source, whichever the phrase names first.

**Formal spec**

[`unit-rules.ts:246-251`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L246-L251)

```typescript
export function firstMentioned(text: string, paths: string[]): number {
  //@ type pos nat
  // A unit's source written as a phrase names the first of the unit's files the phrase mentions, in the order the plan lists them
  //@ ensures \result >= 0 - 1 && \result < paths.length
  //@ ensures \result >= 0 ==> mentionsFrom(text, paths[\result], 0)
  //@ ensures forall(j: nat, j < paths.length && (\result < 0 || j < \result) ==> !mentionsFrom(text, paths[j], 0))
```

[`unit-rules.ts:216-225`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L216-L225)

```typescript
//@ pure
export function mentionsFrom(text: string, part: string, i: number): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === mentionsFrom(text, part, i)
  //@ type i nat
  //@ decreases text.length - i
  if (text.slice(i, i + part.length) === part) return true;
  if (i >= text.length) return false;
  return mentionsFrom(text, part, i + 1);
}
```

**Tests**

<details>
<summary>Scenario: the plan's order decides, not the phrase's</summary>

```gherkin
@test @proved @spotPlanOrder
Scenario: the plan's order decides, not the phrase's
  Given the phrase f in src/a.ts, beside src/b.ts
  And   the unit's files src/b.ts, then src/a.ts
  When  the phrase's file is chosen
  Then  it is the first file, src/b.ts
```

</details>

<details>
<summary>Scenario: a phrase that mentions no file names none</summary>

```gherkin
@test @proved @spotNoFileMentioned
Scenario: a phrase that mentions no file names none
  Given the phrase the parser
  And   the unit's file src/a.ts
  When  the phrase's file is chosen
  Then  there is none
```

</details>

<details>
<summary>Scenario: the phrase's own order</summary>

```gherkin
@test @refuted @refutePhraseOrderWins
Scenario: the phrase's own order
  Given the phrase f in src/a.ts, beside src/b.ts
  And   the unit's files src/b.ts, then src/a.ts
  When  the phrase's file is chosen
  Then  Lean can't prove it is the second file
```

</details>

<details>
<summary>Scenario: a file the phrase doesn't mention</summary>

```gherkin
@test @refuted @refuteUnmentionedFileNamed
Scenario: a file the phrase doesn't mention
  Given the phrase the parser
  When  the phrase's file is chosen
  Then  Lean can't prove it is src/a.ts
```

</details>

</details>

<details>
<summary>The exact setting is the first candidate that is a settings key, or no setting when none is</summary>

```mermaid
flowchart LR
  C["candidates: Checksum, lib/sum.c::checksum, lib/sum.c"] --> K["keys: lib/sum.c, Checksum"]
  K -->|first candidate that is a key| R["Checksum"]
```

**Caption:** The unit's name comes first among the candidates, so its key wins over the file's.

**Formal spec**

[`unit-rules.ts:267-272`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L267-L272)

```typescript
export function exactSetting(candidates: string[], keys: string[]): number {
  //@ type pos nat
  // The exact setting is the first candidate that is a settings key, or no setting when none is
  //@ ensures \result >= 0 - 1 && \result < candidates.length
  //@ ensures \result >= 0 ==> keys.includes(candidates[\result])
  //@ ensures forall(j: nat, j < candidates.length && (\result < 0 || j < \result) ==> !keys.includes(candidates[j]))
```

**Tests**

<details>
<summary>Scenario: the unit's name comes before its files</summary>

```gherkin
@test @proved @spotNameFirst
Scenario: the unit's name comes before its files
  Given the candidates Checksum, lib/sum.c::checksum, lib/sum.c, lib/sum.c
  And   the keys lib/sum.c and Checksum
  When  the exact setting is chosen
  Then  it is the first candidate, Checksum
```

</details>

<details>
<summary>Scenario: a file before the name</summary>

```gherkin
@test @refuted @refuteFileBeforeName
Scenario: a file before the name
  Given the same candidates and keys
  When  the exact setting is chosen
  Then  Lean can't prove it is the third candidate, lib/sum.c
```

</details>

</details>

<details>
<summary>Otherwise the project setting is the folder key holding the unit's source path or one of its files that is longest in UTF-16 code units without its trailing slashes, the first in the settings</summary>

```mermaid
flowchart LR
  P["path lib/crypto/sum.c"] --> K1["key lib: width 3"]
  P --> K2["key lib/crypto/: width 10 without the slash"]
  K2 -->|longest folder key| R["lib/crypto/"]
  E["key 😀 vs ab"] -->|both width 2: the first wins| R2["😀"]
```

**Caption:** The folder key holding the path that is longest without its trailing slash wins; widths count UTF-16 code units, so an emoji key ties with a two-letter one and the first wins.

**Formal spec**

[`unit-rules.ts:402-408`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L402-L408)

```typescript
export function folderSetting(paths: string[], keys: string[]): number {
  //@ type pos nat
  // Otherwise the project setting is the folder key holding the unit's source path or one of its files that is longest in UTF-16 code units without its trailing slashes, the first in the settings
  //@ ensures \result >= 0 - 1 && \result < keys.length
  //@ ensures \result >= 0 ==> folderKey(keys[\result], paths)
  //@ ensures forall(k: nat, k < keys.length && folderKey(keys[k], paths) ==> \result >= 0 && keyWidth(keys[k]) <= keyWidth(keys[\result]))
  //@ ensures forall(k: nat, \result >= 0 && k < \result && folderKey(keys[k], paths) ==> keyWidth(keys[k]) < keyWidth(keys[\result]))
```

[`unit-rules.ts:310-315`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L310-L315)

```typescript
//@ pure
export function folderKey(key: string, paths: string[]): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === folderKey(key, paths)
  return keyEnd(key, key.length) > 0 && startsAnyFrom(key.slice(0, keyEnd(key, key.length)) + "/", paths, 0);
}
```

[`unit-rules.ts:288-297`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L288-L297)

```typescript
//@ pure
export function keyEnd(key: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === keyEnd(key, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  if (key.slice(n - 1, n) === "/") return keyEnd(key, n - 1);
  return n;
}
```

[`unit-rules.ts:300-307`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L300-L307)

```typescript
//@ pure
export function startsAnyFrom(start: string, paths: string[], j: number): boolean {
  //@ type j nat
  //@ decreases paths.length - j
  if (j >= paths.length) return false;
  if (paths[j]!.slice(0, start.length) === start) return true;
  return startsAnyFrom(start, paths, j + 1);
}
```

[`unit-rules.ts:341-347`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L341-L347)

```typescript
//@ pure
export function keyWidth(key: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === keyWidth(key)
  const trimmed = key.slice(0, keyEnd(key, key.length));
  return widthOf(trimmed, trimmed.length);
}
```

[`unit-rules.ts:330-338`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L330-L338)

```typescript
//@ pure
export function widthOf(text: string, n: number): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === widthOf(text, n)
  //@ type n nat
  //@ decreases n
  if (n === 0) return 0;
  return widthOf(text, n - 1) + unitWidth(text.slice(n - 1, n));
}
```

[`unit-rules.ts:318-323`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L318-L323)

```typescript
//@ pure
export function unitWidth(c: string): number {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === unitWidth(c)
  return c > "\uFFFF" ? 2 : 1;
}
```

**Tests**

<details>
<summary>Scenario: of two folder keys, the one longer without its trailing / wins</summary>

```gherkin
@test @proved @spotDeepestFolder
Scenario: of two folder keys, the one longer without its trailing / wins
  Given the path lib/crypto/sum.c
  And   the keys lib, then lib/crypto/
  When  the folder setting is chosen
  Then  it is lib/crypto/
```

</details>

<details>
<summary>Scenario: a key matches whole folder names only</summary>

```gherkin
@test @proved @spotWholeFolderNames
Scenario: a key matches whole folder names only
  Given the path lib/crypto/sum.c
  And   the keys lib/cry, then lib
  When  the folder setting is chosen
  Then  it is lib
```

</details>

<details>
<summary>Scenario: of two keys for one folder, the first wins</summary>

```gherkin
@test @proved @spotFirstOfEqualFolders
Scenario: of two keys for one folder, the first wins
  Given the path lib/sum.c
  And   the keys lib/, then lib
  When  the folder setting is chosen
  Then  it is lib/
```

</details>

<details>
<summary>Scenario: a key of only slashes names no folder</summary>

```gherkin
@test @proved @spotSlashesNoFolder
Scenario: a key of only slashes names no folder
  Given the path /lib/sum.c
  And   the keys / and //
  When  the folder setting is chosen
  Then  there is none
```

</details>

<details>
<summary>Scenario: the shallower folder</summary>

```gherkin
@test @refuted @refuteShallowFolderWins
Scenario: the shallower folder
  Given the path lib/crypto/sum.c and the keys lib, lib/crypto/
  When  the folder setting is chosen
  Then  Lean can't prove it is lib
```

</details>

<details>
<summary>Scenario: part of a folder name</summary>

```gherkin
@test @refuted @refutePartialFolderNameMatches
Scenario: part of a folder name
  Given the path lib/crypto/sum.c and the keys lib/cry, lib
  When  the folder setting is chosen
  Then  Lean can't prove it is lib/cry
```

</details>

<details>
<summary>Scenario: the last of two keys for one folder</summary>

```gherkin
@test @refuted @refuteLastOfEqualFoldersWins
Scenario: the last of two keys for one folder
  Given the path lib/sum.c and the keys lib/, lib
  When  the folder setting is chosen
  Then  Lean can't prove it is lib
```

</details>

<details>
<summary>Scenario: slashes as a folder</summary>

```gherkin
@test @refuted @refuteSlashesNameAFolder
Scenario: slashes as a folder
  Given the path /lib/sum.c and the keys /, //
  When  the folder setting is chosen
  Then  Lean can't prove it is /
```

</details>

<details>
<summary>Scenario: folderSetting meets its contract on astral characters and lone surrogates</summary>

```gherkin
@integration @passed
Scenario: folderSetting meets its contract on astral characters and lone surrogates
  Given the paths 😀/a.ts and ab/b.ts
  And   the keys 😀, then ab
  When  the folder setting is chosen
  Then  it is 😀, the first, since an emoji is two UTF-16 code units, as wide as ab
```

</details>

</details>

<details>
<summary>A unit's TLA+ module name joins its runs of ASCII letters and digits, each run's first character capitalized if lowercase, with U before it if it starts with a digit, and Unit if there is no run</summary>

```mermaid
flowchart LR
  A["send a Chat message"] --> A1["SendAChatMessage"]
  B["2pc commit"] --> B1["U2pcCommit"]
  C["--"] --> C1["Unit"]
  D["café au lait"] --> D1["CafAuLait"]
```

**Caption:** Runs of ASCII letters and digits are joined with each run capitalized; a leading digit gets U before it, no run gives Unit, and a letter outside ASCII ends a run.

**Formal spec**

[`unit-rules.ts:460-465`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L460-L465)

```typescript
export function tlaModuleName(name: string): string {
  //@ type pos nat
  // A unit's TLA+ module name joins its runs of ASCII letters and digits, each run's first character capitalized if lowercase, with U before it if it starts with a digit, and Unit if there is no run
  //@ ensures moduleWordsPrefix(name, name.length) === "" ==> \result === "Unit"
  //@ ensures moduleWordsPrefix(name, name.length) !== "" && isLocationDigit(moduleWordsPrefix(name, name.length).slice(0, 1)) ==> \result === "U" + moduleWordsPrefix(name, name.length)
  //@ ensures moduleWordsPrefix(name, name.length) !== "" && !isLocationDigit(moduleWordsPrefix(name, name.length).slice(0, 1)) ==> \result === moduleWordsPrefix(name, name.length)
```

[`unit-rules.ts:444-453`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L444-L453)

```typescript
//@ pure
export function moduleWordsPrefix(name: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const c = name.slice(n - 1, n);
  if (!isModuleChar(c)) return moduleWordsPrefix(name, n - 1);
  const starts = n === 1 || !isModuleChar(name.slice(n - 2, n - 1));
  return moduleWordsPrefix(name, n - 1) + (starts ? capitalOf(c) : c);
}
```

[`unit-rules.ts:426-431`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L426-L431)

```typescript
//@ pure
export function isModuleChar(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isModuleChar(c)
  return c !== "" && "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".indexOf(c) >= 0 && c.length === 1;
}
```

[`unit-rules.ts:434-441`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L434-L441)

```typescript
//@ pure
export function capitalOf(c: string): string {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === capitalOf(c)
  const pos = "abcdefghijklmnopqrstuvwxyz".indexOf(c);
  if (c === "" || c.length !== 1 || pos < 0) return c;
  return "ABCDEFGHIJKLMNOPQRSTUVWXYZ".slice(pos, pos + 1);
}
```

[`unit-rules.ts:9-14`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/unit-rules.ts#L9-L14)

```typescript
//@ pure
export function isLocationDigit(c: string): boolean {
  // Note: a call is the rule itself, which the proofs that call it rely on.
  //@ ensures \result === isLocationDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}
```

**Tests**

<details>
<summary>Scenario: words run together, each starting with a capital</summary>

```gherkin
@test @proved @spotModuleWords
Scenario: words run together, each starting with a capital
  Given the unit name send a Chat message
  When  its TLA+ module name is made
  Then  it is SendAChatMessage
```

</details>

<details>
<summary>Scenario: a leading digit gets U before it</summary>

```gherkin
@test @proved @spotLeadingDigit
Scenario: a leading digit gets U before it
  Given the unit name 2pc commit
  When  its TLA+ module name is made
  Then  it is U2pcCommit
```

</details>

<details>
<summary>Scenario: a name with no word is Unit</summary>

```gherkin
@test @proved @spotNoWord
Scenario: a name with no word is Unit
  Given the unit name --
  When  its TLA+ module name is made
  Then  it is Unit
```

</details>

<details>
<summary>Scenario: a capital A is a letter like any other</summary>

```gherkin
@test @proved @spotCapitalAKept
Scenario: a capital A is a letter like any other
  Given the unit name A to Z
  When  its TLA+ module name is made
  Then  it is AToZ
```

</details>

<details>
<summary>Scenario: a capital A dropped</summary>

```gherkin
@test @refuted @refuteCapitalADropped
Scenario: a capital A dropped
  Given the unit name A to Z
  When  its TLA+ module name is made
  Then  Lean can't prove it is ToZ
```

</details>

<details>
<summary>Scenario: the capital rule leaves a text that isn't one character as it is</summary>

```gherkin
@test @proved @spotCapitalOfTwoCharacters
Scenario: the capital rule leaves a text that isn't one character as it is
  Given the text ab
  When  the capital rule reads it
  Then  it is ab
```

</details>

<details>
<summary>Scenario: a two-character text capitalized</summary>

```gherkin
@test @refuted @refuteTwoCharactersCapitalized
Scenario: a two-character text capitalized
  Given the text ab
  When  the capital rule reads it
  Then  Lean can't prove it is Ab
```

</details>

<details>
<summary>Scenario: a letter outside ASCII ends a word</summary>

```gherkin
@test @proved @spotNonAsciiSplits
Scenario: a letter outside ASCII ends a word
  Given the unit name café au lait
  When  its TLA+ module name is made
  Then  it is CafAuLait
```

</details>

<details>
<summary>Scenario: the first word left lowercase</summary>

```gherkin
@test @refuted @refuteFirstWordLowercase
Scenario: the first word left lowercase
  Given the unit name send a Chat message
  When  its TLA+ module name is made
  Then  Lean can't prove it is sendAChatMessage
```

</details>

<details>
<summary>Scenario: a leading digit kept bare</summary>

```gherkin
@test @refuted @refuteLeadingDigitKept
Scenario: a leading digit kept bare
  Given the unit name 2pc commit
  When  its TLA+ module name is made
  Then  Lean can't prove it is 2pcCommit
```

</details>

<details>
<summary>Scenario: an empty module name</summary>

```gherkin
@test @refuted @refuteNoWordEmpty
Scenario: an empty module name
  Given the unit name --
  When  its TLA+ module name is made
  Then  Lean can't prove it is empty
```

</details>

<details>
<summary>Scenario: a letter outside ASCII kept</summary>

```gherkin
@test @refuted @refuteNonAsciiLetterKept
Scenario: a letter outside ASCII kept
  Given the unit name café au lait
  When  its TLA+ module name is made
  Then  Lean can't prove it is CaféAuLait
```

</details>

</details>

<details>
<summary>Otherwise the project setting is the longest key that is a folder holding the unit's source path or one of its files, the first of them in the settings</summary>

```mermaid
flowchart LR
  U["unit Checksum, files lib/crypto/sum.c and sum.h"] --> S1["settings lib and lib/crypto/"]
  S1 --> R1["lib/crypto/"]
  U --> S2["settings lib/crypto and lib/crypto/sum.h"]
  S2 --> R2["lib/crypto/sum.h, an exact file key"]
```

**Caption:** Resolution reports the deepest folder that holds the unit, and an exact file key before any folder.

**Tests**

<details>
<summary>Scenario: a unit's path setting matches its name, source, path or a file first, then the deepest directory that holds it</summary>

```gherkin
@integration @passed
Scenario: a unit's path setting matches its name, source, path or a file first, then the deepest directory that holds it
  Given the unit Checksum with source lib/crypto/sum.c::checksum and files lib/crypto/sum.c, lib/crypto/sum.h
  When  the settings are lib and lib/crypto/, or lib/crypto and lib/crypto/sum.h
  Then  resolution reports the setting for lib/crypto/, then for lib/crypto/sum.h
```

</details>

<details>
<summary>Scenario: a unit's source and project setting are what the code they replaced chose</summary>

```gherkin
@integration @passed
Scenario: a unit's source and project setting are what the code they replaced chose
  Given phrase and :: sources over the same texts, and every three keys among folders, files, the name and lone surrogates
  When  asUnit and unitSetting choose
  Then  each chooses what the replaced code did
```

</details>

</details>

<details>
<summary>The Verus probe takes as diagnostic candidates exactly the lines of the output, cut at each newline, that start with a brace</summary>

```mermaid
flowchart LR
    o["output lines: a, {x}, indented {y}, {z}"] --> p["probe"] --> d["candidates {x} and {z} only"]
```

**Caption:** Only lines that begin with a brace become diagnostic candidates, the last line included; an indented line does not. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:209-211`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L209-L211)

```typescript
export function jsonLines(output: string): string[] {
  // The Verus probe takes as diagnostic candidates exactly the lines of the output, cut at each newline, that start with a brace
  //@ ensures \result === jsonLinesFrom(output, 0, 0, [])
```

[`verus-result-rules.ts:192-203`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L192-L203)

```typescript
//@ pure
export function jsonLinesFrom(output: string, i: number, start: number, found: string[]): string[] {
  //@ type i nat
  //@ type start nat
  //@ decreases output.length - i
  if (i >= output.length) return output.slice(start, start + 1) === "{" ? [...found, output.slice(start, output.length)] : found;
  if (output.slice(i, i + 1) === "\n") {
    const kept = output.slice(start, start + 1) === "{" ? [...found, output.slice(start, i)] : found;
    return jsonLinesFrom(output, i + 1, i + 1, kept);
  }
  return jsonLinesFrom(output, i + 1, start, found);
}
```

**Tests**

<details>
<summary>Scenario: only the lines that start with a brace are read, the last one included, and an indented one is not</summary>

```gherkin
@test @proved @spotJsonLines
Scenario: only the lines that start with a brace are read, the last one included, and an indented one is not
  Given the output lines a, {x}, " {y}" and {z}
  When  the probe takes its diagnostic lines
  Then  it takes {x} and {z}
```

</details>

<details>
<summary>Scenario: an empty output has no diagnostic line</summary>

```gherkin
@test @proved @spotNoJsonLines
Scenario: an empty output has no diagnostic line
  Given an empty output
  When  the probe takes its diagnostic lines
  Then  it takes none
```

</details>

<details>
<summary>Scenario: an indented line read as a diagnostic (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteJsonLines
Scenario: an indented line read as a diagnostic (a wrong answer that must not prove)
  Given the output lines a, {x}, " {y}" and {z}
  When  the probe takes its diagnostic lines
  Then  the claim that it would take " {y}" too does not prove
```

</details>

<details>
<summary>Scenario: what Verus refuses is whatever the installed Verus says, never a list in pdd-kit: a file it reports nothing for is taken, and each error it reports is a reason</summary>

```gherkin
@integration @passed
Scenario: what Verus refuses is whatever the installed Verus says, never a list in pdd-kit: a file it reports nothing for is taken, and each error it reports is a reason
  Given a stand-in Verus that prints rustc's JSON diagnostics
  When  supports() asks it about a file
  Then  each error it reports is a reason, at its line
```

</details>

<details>
<summary>Scenario: real Verus: supports() takes an async fn and refuses an async block and a function pointer type with Verus's own words</summary>

```gherkin
@integration @passed
Scenario: real Verus: supports() takes an async fn and refuses an async block and a function pointer type with Verus's own words
  Given the pinned Verus
  When  supports() asks it about each file
  Then  the refusals are Verus's own diagnostics, at their lines
```

</details>

</details>

<details>
<summary>The Verus probe marks to move before verus! exactly the opening marker lines a file starts with, passing over plain comment lines, and stops at its first other line</summary>

```mermaid
flowchart TD
    l1["//! doc: moved"] --> l2["blank: stays"] --> l3["// plain: stays"] --> l4["#![allow(: moved"] --> l5["x)]: moved"] --> l6["fn f() {}: ends the list"]
```

**Caption:** Opening marker lines are marked to move, plain comment lines between them stay, and the first other line ends the scan. Value domain: no number comes from outside; the positions are the code's own. Strings are proved as Unicode characters and run in Node on UTF-16. Every character the rules test is ASCII, they cut a text only at an ASCII character and return no position, so both readings agree on well-formed text; tests/verus-result-rules.test.ts checks the replaced code against the core on astral characters and lone surrogates.

**Formal spec**

[`verus-result-rules.ts:300-302`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L300-L302)

```typescript
export function innerAttributeLines(lines: string[]): boolean[] {
  // The Verus probe marks to move before verus! exactly the opening marker lines a file starts with, passing over plain comment lines, and stops at its first other line
  //@ ensures \result === movedLinesFrom(lines, 0, 0, 0, [])
```

[`verus-result-rules.ts:264-291`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L264-L291)

```typescript
//@ pure
export function movedLinesFrom(lines: string[], at: number, mode: number, depth: number, moved: boolean[]): boolean[] {
  //@ type at nat
  //@ decreases lines.length - at
  if (at >= lines.length) return moved;
  const line = lines[at]!;
  if (mode === 1) {
    const commentNext = line.indexOf("*/") >= 0 ? 0 : 1;
    return movedLinesFrom(lines, at + 1, commentNext, depth, [...moved, true]);
  }
  if (mode === 2) {
    const stillInside = bracketsFrom(line, 0, depth);
    const attributeNext = stillInside <= 0 ? 0 : 2;
    return movedLinesFrom(lines, at + 1, attributeNext, stillInside, [...moved, true]);
  }
  if (line === "" || (line.slice(0, 2) === "//" && line.slice(0, 3) !== "//!" && line.slice(0, 3) !== "///")) return movedLinesFrom(lines, at + 1, 0, depth, [...moved, false]);
  if (line.slice(0, 3) === "//!") return movedLinesFrom(lines, at + 1, 0, depth, [...moved, true]);
  if (line.slice(0, 3) === "/*!") {
    const openedNext = line.indexOf("*/") >= 0 ? 0 : 1;
    return movedLinesFrom(lines, at + 1, openedNext, depth, [...moved, true]);
  }
  if (line.slice(0, 3) === "#![") {
    const openInside = bracketsFrom(line, 0, 0);
    const openNext = openInside <= 0 ? 0 : 2;
    return movedLinesFrom(lines, at + 1, openNext, openInside, [...moved, true]);
  }
  return moved;
}
```

[`verus-result-rules.ts:242-257`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L242-L257)

```typescript
export function bracketDepth(line: string, depth: number): number {
  // Note: the rule itself, which innerAttributeLines applies to each line of an inner attribute.
  //@ ensures \result === bracketsFrom(line, 0, depth)
  //@ type i nat
  let i = 0;
  let at = depth;
  while (i < line.length) {
    //@ invariant i <= line.length
    //@ invariant bracketsFrom(line, i, at) === bracketsFrom(line, 0, depth)
    //@ decreases line.length - i
    if (line.slice(i, i + 1) === "[") at = at + 1;
    else if (line.slice(i, i + 1) === "]") at = at - 1;
    i = i + 1;
  }
  return at;
}
```

[`verus-result-rules.ts:231-239`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/verus/verus-result-rules.ts#L231-L239)

```typescript
//@ pure
export function bracketsFrom(line: string, i: number, depth: number): number {
  //@ type i nat
  //@ decreases line.length - i
  if (i >= line.length) return depth;
  if (line.slice(i, i + 1) === "[") return bracketsFrom(line, i + 1, depth + 1);
  if (line.slice(i, i + 1) === "]") return bracketsFrom(line, i + 1, depth - 1);
  return bracketsFrom(line, i + 1, depth);
}
```

**Tests**

<details>
<summary>Scenario: inner doc comments and an inner attribute over two lines are moved, blank lines and plain comments among them are not, and the first code line ends the list</summary>

```gherkin
@test @proved @spotOpeningItems
Scenario: inner doc comments and an inner attribute over two lines are moved, blank lines and plain comments among them are not, and the first code line ends the list
  Given the trimmed lines "//! doc", "", "// plain", "#![allow(", "x)]", "fn f() {}" and "//! late"
  When  the probe picks the lines to move before verus!
  Then  it answers moved, not moved, not moved, moved and moved, and nothing for the last two lines
```

</details>

<details>
<summary>Scenario: a /*! comment is moved through the line that closes it</summary>

```gherkin
@test @proved @spotBlockComment
Scenario: a /*! comment is moved through the line that closes it
  Given the trimmed lines "/*! a", "b */" and "use x;"
  When  the probe picks the lines to move before verus!
  Then  it answers moved and moved, and nothing for use x;
```

</details>

<details>
<summary>Scenario: an outer doc comment ends the list, so nothing after it is moved</summary>

```gherkin
@test @proved @spotOuterDocStops
Scenario: an outer doc comment ends the list, so nothing after it is moved
  Given the trimmed lines "/// outer" and "//! inner"
  When  the probe picks the lines to move before verus!
  Then  it answers nothing
```

</details>

<details>
<summary>Scenario: an inner attribute whose brackets never close is moved through the file's last line</summary>

```gherkin
@test @proved @spotUnclosedAttribute
Scenario: an inner attribute whose brackets never close is moved through the file's last line
  Given the trimmed lines "#![a(" and "b"
  When  the probe picks the lines to move before verus!
  Then  it answers moved and moved
```

</details>

<details>
<summary>Scenario: a code line ends nothing (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteOpeningItems
Scenario: a code line ends nothing (a wrong answer that must not prove)
  Given the trimmed lines "//! doc", "", "// plain", "#![allow(", "x)]", "fn f() {}" and "//! late"
  When  the probe picks the lines to move before verus!
  Then  the claim that it would go on past fn f() {} and move the late //! line does not prove
```

</details>

<details>
<summary>Scenario: an outer doc comment moved (a wrong answer that must not prove)</summary>

```gherkin
@test @refuted @refuteOuterDocStops
Scenario: an outer doc comment moved (a wrong answer that must not prove)
  Given the trimmed lines "/// outer" and "//! inner"
  When  the probe picks the lines to move before verus!
  Then  the claim that it would answer for both lines does not prove
```

</details>

<details>
<summary>Scenario: the probe moves the lines the code it replaced moved, each line trimmed as before, Unicode spaces and lone surrogates included</summary>

```gherkin
@integration @passed
Scenario: the probe moves the lines the code it replaced moved, each line trimmed as before, Unicode spaces and lone surrogates included
  Given generated files of inner and outer doc comments, block comments, inner attributes and code
  When  the probe and the code it replaced pick the lines to move
  Then  both move the same lines
```

</details>

<details>
<summary>Scenario: real Verus: a file that opens with inner doc comments or inner attributes is asked about as it is, and a refusal keeps its own line</summary>

```gherkin
@integration @passed
Scenario: real Verus: a file that opens with inner doc comments or inner attributes is asked about as it is, and a refusal keeps its own line
  Given the pinned Verus and files that open with //!, /*! and #![allow(dead_code)]
  When  supports() asks it about each
  Then  the documented file is taken and the refusal names line 5
```

</details>

</details>

# Glossary

[Glossary](../../../../glossary.md)
