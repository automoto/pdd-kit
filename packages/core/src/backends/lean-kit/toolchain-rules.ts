/**
 * The rules pdd-kit's Lean and Lake processes are started by, as functions of plain values: which variables of the
 * environment such a process never inherits, the ones it gets from the pinned toolchain instead, and how a toolchain's
 * name splits into the repository and tag elan reads. The callers read the environment, write each name in upper case
 * with Node's `toUpperCase`, and check that each part of a toolchain's name is one safe folder name.
 */

/** A variable of the environment a Lean or Lake process gets: its name and its value. */
export type Setting = { name: string; value: string };

/**
 * The variables Lake reads, at the pinned Lean, to pick a toolchain or a program it runs, besides PATH, ELAN_HOME and
 * ELAN_TOOLCHAIN: `findInstall?`, `findLeanInstall?`, `findLakeInstall?` and `findElanInstall?`, and `LeanInstall.get`'s
 * `findAr` and `setCc`, in Lake's Config/InstallPath.lean, and `getCurl` in Util/Url.lean.
 */
//@ pure
export function leanOverrides(): string[] {
  return ["LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "LAKE_HOME", "ELAN", "LEAN_CC", "LEAN_AR", "CURL"];
}

/** Whether a Lean or Lake process gets the pinned toolchain's own value for a variable named `upper` in upper case. */
//@ pure
export function replacedName(upper: string): boolean {
  // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
  //@ ensures \result <==> (upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || (upper in leanOverrides()))
  return upper === "PATH" || upper === "ELAN_HOME" || upper === "ELAN_TOOLCHAIN" || leanOverrides().includes(upper);
}

/** Which variables of an environment a Lean or Lake process keeps, given each one's name in upper case, in order. */
export function keptVariables(uppers: string[]): boolean[] {
  // A Lean process keeps every variable of pdd-kit's environment but each spelling, in any case, of PATH, ELAN_HOME, ELAN_TOOLCHAIN and the variables Lake reads to pick a toolchain or program
  //@ ensures \result.length === uppers.length
  //@ ensures forall(k: nat, k < uppers.length ==> (\result[k] <==> !replacedName(uppers[k])))
  //@ type at nat
  const kept: boolean[] = [];
  let at = 0;
  while (at < uppers.length) {
    //@ invariant at <= uppers.length
    //@ invariant kept.length === at
    //@ invariant forall(k: nat, k < at ==> (kept[k] <==> !replacedName(uppers[k])))
    //@ decreases uppers.length - at
    kept.push(!replacedName(uppers[at]!));
    at = at + 1;
  }
  return kept;
}

/**
 * The index of the first variable named PATH in any case, given each one's name in upper case, in order, or the number
 * of variables when none is: the PATH whose value a Lean or Lake process's PATH keeps after the toolchain's `bin`.
 */
export function pathIndex(uppers: string[]): number {
  // The PATH rule picks the first variable named PATH in any case, the one whose value a Lean process keeps after the toolchain's bin, and none when the environment has none
  //@ ensures 0 <= \result && \result <= uppers.length
  //@ ensures \result < uppers.length ==> uppers[\result] === "PATH"
  //@ ensures forall(k: nat, k < \result ==> uppers[k] !== "PATH")
  //@ type at nat
  let at = 0;
  while (at < uppers.length) {
    //@ invariant at <= uppers.length
    //@ invariant forall(k: nat, k < at ==> uppers[k] !== "PATH")
    //@ decreases uppers.length - at
    //@ done_with at < uppers.length ==> uppers[at] === "PATH"
    if (uppers[at] === "PATH") break;
    at = at + 1;
  }
  return at;
}

/**
 * The variables a Lean or Lake process gets from the pinned toolchain: `pathName`, the spelling of PATH the environment
 * has (PATH when it has none), with the toolchain's `bin` first and the environment's `path` after it, joined by `;` on
 * Windows and `:` elsewhere; ELAN_HOME the elan home checked; ELAN_TOOLCHAIN naming the toolchain; LAKE_OVERRIDE_LEAN
 * false, so Lake uses the Lean beside it; LEAN and LEAN_SYSROOT that `lean` and the toolchain's `folder`; and ELAN empty,
 * so Lake starts no elan.
 */
export function pinnedSettings(pathName: string, path: string, bin: string, home: string, toolchain: string, lean: string, folder: string, windows: boolean): Setting[] {
  // A Lean process's environment names the pinned toolchain, its home, lean and folder, puts its bin first on PATH, and leaves Lake no Lean or elan to pick on its own
  //@ ensures \result.length === 7
  //@ ensures \result[0].name === pathName
  //@ ensures path === "" ==> \result[0].value === bin
  //@ ensures path !== "" && windows ==> \result[0].value === bin + ";" + path
  //@ ensures path !== "" && !windows ==> \result[0].value === bin + ":" + path
  //@ ensures \result[1].name === "ELAN_HOME" && \result[1].value === home
  //@ ensures \result[2].name === "ELAN_TOOLCHAIN" && \result[2].value === toolchain
  //@ ensures \result[3].name === "LAKE_OVERRIDE_LEAN" && \result[3].value === "false"
  //@ ensures \result[4].name === "LEAN" && \result[4].value === lean
  //@ ensures \result[5].name === "LEAN_SYSROOT" && \result[5].value === folder
  //@ ensures \result[6].name === "ELAN" && \result[6].value === ""
  const separator = windows ? ";" : ":";
  const joined = path === "" ? bin : bin + separator + path;
  return [
    { name: pathName, value: joined },
    { name: "ELAN_HOME", value: home },
    { name: "ELAN_TOOLCHAIN", value: toolchain },
    { name: "LAKE_OVERRIDE_LEAN", value: "false" },
    { name: "LEAN", value: lean },
    { name: "LEAN_SYSROOT", value: folder },
    { name: "ELAN", value: "" },
  ];
}

/** A toolchain's name split at its first colon: `ok` when its repository is one owner and one name, each without `/`. */
export type ToolchainParts = { ok: boolean; owner: string; name: string; version: string };

/**
 * A toolchain's name, with the white space around it already taken off, split as elan reads it: the repository before
 * its first colon and the version after it, or Lean's own repository, leanprover/lean4, and the whole name when it has
 * no colon. The repository must be an owner and a name around one `/`; either may be empty here, and the caller
 * checks that each is a folder name.
 */
export function toolchainParts(text: string): ToolchainParts {
  // The parts rule splits a toolchain name at its first colon, or reads Lean's own repository when it has none, and takes the repository as an owner and a name only around exactly one slash
  //@ ensures text.indexOf(":") < 0 ==> \result.ok && \result.owner === "leanprover" && \result.name === "lean4" && \result.version === text
  //@ ensures text.indexOf(":") >= 0 ==> \result.version === text.slice(text.indexOf(":") + 1, text.length)
  //@ ensures text.indexOf(":") >= 0 ==> (\result.ok <==> exists(o: string, exists(n: string, o.indexOf("/") < 0 && n.indexOf("/") < 0 && o + "/" + n === text.slice(0, text.indexOf(":")))))
  //@ ensures text.indexOf(":") >= 0 && \result.ok ==> \result.owner + "/" + \result.name === text.slice(0, text.indexOf(":")) && \result.owner.indexOf("/") < 0 && \result.name.indexOf("/") < 0
  //@ ensures !\result.ok ==> \result.owner === "" && \result.name === ""
  const colon = text.indexOf(":");
  if (colon < 0) return { ok: true, owner: "leanprover", name: "lean4", version: text };
  const repository = text.slice(0, colon);
  const version = text.slice(colon + 1, text.length);
  const slash = repository.indexOf("/");
  if (slash < 0) return { ok: false, owner: "", name: "", version: version };
  const name = repository.slice(slash + 1, repository.length);
  if (name.indexOf("/") >= 0) return { ok: false, owner: "", name: "", version: version };
  return { ok: true, owner: repository.slice(0, slash), name: name, version: version };
}

/** Whether `c` is one ASCII digit. */
//@ pure
export function isDigit(c: string): boolean {
  // Note: the rule itself, so a proof that calls it reads its answer.
  //@ ensures \result <==> (c.length === 1 && c >= "0" && c <= "9")
  return c.length === 1 && c >= "0" && c <= "9";
}

/**
 * Where the run of ASCII digits in `s` that starts at `p` ends: `p` itself when none starts there. A specification,
 * recursive one character at a time: {@link digitsEndOf} reads the run with a loop.
 */
//@ pure
function digitsEnd(s: string, p: number): number {
  // Note: the end of the longest run of digits from `p`, which each part of a release number is.
  //@ type p nat
  //@ type \result nat
  //@ decreases s.length - p
  //@ ensures p <= \result
  //@ ensures p <= s.length ==> \result <= s.length
  //@ ensures forall(k: nat, p <= k && k < \result ==> isDigit(s.slice(k, k + 1)))
  //@ ensures \result < s.length ==> !isDigit(s.slice(\result, \result + 1))
  if (p >= s.length || !isDigit(s.slice(p, p + 1))) return p;
  return digitsEnd(s, p + 1);
}

/**
 * Whether `t` is a release number as elan reads one: three runs of ASCII digits joined by dots, and then, for a release
 * candidate, `-rc` and a fourth run, with nothing after them. A specification, built on {@link digitsEnd}:
 * {@link releaseNumberOf} decides it with loops.
 */
//@ pure
export function isReleaseNumber(t: string): boolean {
  // The tag rule writes a bare release number with a v before it, keeps every other version as written, and refuses a channel, which names no version
  //@ ensures \result <==> exists(p: nat, exists(q: nat, exists(r: nat, 0 < p && p + 1 < q && q + 1 < r && r <= t.length && forall(k: nat, k < p ==> isDigit(t.slice(k, k + 1))) && t.slice(p, p + 1) === "." && forall(k: nat, p < k && k < q ==> isDigit(t.slice(k, k + 1))) && t.slice(q, q + 1) === "." && forall(k: nat, q < k && k < r ==> isDigit(t.slice(k, k + 1))) && (r === t.length || (t.slice(r, r + 3) === "-rc" && r + 3 < t.length && forall(k: nat, r + 3 <= k && k < t.length ==> isDigit(t.slice(k, k + 1))))))))
  const major = digitsEnd(t, 0);
  if (major === 0 || t.slice(major, major + 1) !== ".") return false;
  const minor = digitsEnd(t, major + 1);
  if (minor === major + 1 || t.slice(minor, minor + 1) !== ".") return false;
  const patch = digitsEnd(t, minor + 1);
  if (patch === minor + 1) return false;
  if (patch === t.length) return true;
  return t.slice(patch, patch + 3) === "-rc" && patch + 3 < t.length && digitsEnd(t, patch + 3) === t.length;
}

/** Where the run of ASCII digits in `s` that starts at `p` ends, as {@link digitsEnd} says, read with a loop. */
export function digitsEndOf(s: string, p: number): number {
  // Note: the loop that reads what digitsEnd specifies, so a long run of digits takes no stack.
  //@ type p nat
  //@ type \result nat
  //@ ensures \result === digitsEnd(s, p)
  //@ type at nat
  let at = p;
  while (at < s.length) {
    //@ invariant p <= at
    //@ invariant digitsEnd(s, at) === digitsEnd(s, p)
    //@ decreases s.length - at
    //@ done_with at < s.length ==> !isDigit(s.slice(at, at + 1))
    if (!isDigit(s.slice(at, at + 1))) break;
    at = at + 1;
  }
  return at;
}

/** Whether `t` is a release number, as {@link isReleaseNumber} says, decided with {@link digitsEndOf}'s loops. */
export function releaseNumberOf(t: string): boolean {
  // The tag rule writes a bare release number with a v before it, keeps every other version as written, and refuses a channel, which names no version
  //@ ensures \result === isReleaseNumber(t)
  const major = digitsEndOf(t, 0);
  if (major === 0 || t.slice(major, major + 1) !== ".") return false;
  const minor = digitsEndOf(t, major + 1);
  if (minor === major + 1 || t.slice(minor, minor + 1) !== ".") return false;
  const patch = digitsEndOf(t, minor + 1);
  if (patch === minor + 1) return false;
  if (patch === t.length) return true;
  if (t.slice(patch, patch + 3) !== "-rc" || patch + 3 >= t.length) return false;
  const candidate = digitsEndOf(t, patch + 3);
  return candidate === t.length;
}

/**
 * The tag elan checks out for the version after a toolchain's colon: `v` and the version when it is a bare release
 * number, else the version as written; `ok` is false for a channel, `stable`, `nightly` or `beta`, which names no
 * version until elan resolves it.
 */
export type ToolchainTag = { ok: boolean; tag: string };

export function toolchainTag(version: string): ToolchainTag {
  // The tag rule writes a bare release number with a v before it, keeps every other version as written, and refuses a channel, which names no version
  //@ ensures isReleaseNumber(version) ==> \result.tag === "v" + version
  //@ ensures !isReleaseNumber(version) ==> \result.tag === version
  //@ ensures \result.ok <==> (\result.tag !== "stable" && \result.tag !== "nightly" && \result.tag !== "beta")
  const release = releaseNumberOf(version);
  const tag = release ? "v" + version : version;
  return { ok: tag !== "stable" && tag !== "nightly" && tag !== "beta", tag: tag };
}

// The spot functions of the rules whose contracts name a helper (replacedName, leanOverrides and isReleaseNumber) sit
// here: lsc writes an imported function's contract into another module with those helpers unqualified and without
// their module, so such a spot in toolchain-rules.test.ts can't build. The refuted spots there call these. The parts
// rule's contract names none, so its spots are in toolchain-rules.test.ts, proved from its contract alone.

// pdd_spot: a variable Lake doesn't read is kept.
//@ ensures \result === true
export function spotKeepsOtherVariable(): boolean {
  const kept = keptVariables(["HOME", "LEAN_CC"]);
  return kept[0]!;
}

// pdd_spot: a variable Lake reads to pick a compiler is dropped.
//@ ensures \result === false
export function spotDropsOverride(): boolean {
  const kept = keptVariables(["HOME", "LEAN_CC"]);
  return kept[1]!;
}

// pdd_spot: an inherited ELAN_TOOLCHAIN is dropped.
//@ ensures \result === false
export function spotDropsToolchainVariable(): boolean {
  const kept = keptVariables(["ELAN_TOOLCHAIN"]);
  return kept[0]!;
}

// pdd_spot: an inherited PATH is dropped, since the toolchain's own PATH replaces it.
//@ ensures \result === false
export function spotDropsPath(): boolean {
  const kept = keptVariables(["PATH"]);
  return kept[0]!;
}

// pdd_spot: a name that only starts with one Lake reads is kept.
//@ ensures \result === true
export function spotKeepsLongerName(): boolean {
  const kept = keptVariables(["LEAN_CCX"]);
  return kept[0]!;
}

// pdd_spot: on Windows the toolchain's bin comes first on PATH, before the PATH the environment had, after a semicolon.
//@ ensures \result === "C:\\lean\\bin;C:\\Windows"
export function spotPathFirstOnWindows(): string {
  return pinnedSettings("Path", "C:\\Windows", "C:\\lean\\bin", "C:\\elan", "leanprover/lean4:v4.34.0", "C:\\lean\\bin\\lean.exe", "C:\\lean", true)[0]!.value;
}

// pdd_spot: with no PATH in the environment, PATH is the toolchain's bin alone.
//@ ensures \result === "/lean/bin"
export function spotPathAloneWhenEmpty(): string {
  return pinnedSettings("PATH", "", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[0]!.value;
}

// pdd_spot: PATH keeps the spelling the environment gave it.
//@ ensures \result === "Path"
export function spotPathKeepsSpelling(): string {
  return pinnedSettings("Path", "C:\\Windows", "C:\\lean\\bin", "C:\\elan", "leanprover/lean4:v4.34.0", "C:\\lean\\bin\\lean.exe", "C:\\lean", true)[0]!.name;
}

// pdd_spot: ELAN_TOOLCHAIN names the pinned toolchain.
//@ ensures \result === "leanprover/lean4:v4.34.0"
export function spotNamesPinnedToolchain(): string {
  return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[2]!.value;
}

// pdd_spot: LAKE_OVERRIDE_LEAN is false, so Lake uses the Lean beside it.
//@ ensures \result === "false"
export function spotOverrideLeanOff(): string {
  return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[3]!.value;
}

// pdd_spot: ELAN is empty, so Lake starts no elan.
//@ ensures \result === ""
export function spotElanEmpty(): string {
  return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[6]!.value;
}

// pdd_spot: the first spelling of PATH is the one whose value PATH keeps.
//@ ensures \result === 1
export function spotFirstPath(): number {
  return pathIndex(["HOME", "PATH", "PATH"]);
}

// pdd_spot: with no PATH, the index is the number of variables.
//@ ensures \result === 2
export function spotNoPath(): number {
  return pathIndex(["HOME", "LANG"]);
}

// pdd_spot: a bare release number reads as its v tag.
//@ ensures \result === "v4.20.0"
export function spotBareRelease(): string {
  const read = toolchainTag("4.20.0");
  return read.tag;
}

// pdd_spot: a bare release candidate reads as its v tag.
//@ ensures \result === "v4.20.0-rc2"
export function spotReleaseCandidate(): string {
  const read = toolchainTag("4.20.0-rc2");
  return read.tag;
}

// pdd_spot: a release written with its v stays as written.
//@ ensures \result === "v4.34.0"
export function spotTaggedRelease(): string {
  const read = toolchainTag("v4.34.0");
  return read.tag;
}

// pdd_spot: two parts are no release number, and stay as written.
//@ ensures \result === "4.20"
export function spotTwoParts(): string {
  const read = toolchainTag("4.20");
  return read.tag;
}

// pdd_spot: -rc with no number after it is no release number.
//@ ensures \result === "4.20.0-rc"
export function spotRcWithoutNumber(): string {
  const read = toolchainTag("4.20.0-rc");
  return read.tag;
}

// pdd_spot: a channel names no toolchain.
//@ ensures \result === false
export function spotChannel(): boolean {
  const read = toolchainTag("stable");
  return read.ok;
}

// pdd_spot: a dated nightly is a tag, not a channel.
//@ ensures \result === true
export function spotDatedNightly(): boolean {
  const read = toolchainTag("nightly-2026-11-01");
  return read.ok;
}

// pdd_spot: on Linux and macOS the toolchain's bin comes first on a nonempty PATH, before it, after a colon.
//@ ensures \result === "/lean/bin:/usr/bin:/bin"
export function spotPathFirstOnPosix(): string {
  return pinnedSettings("PATH", "/usr/bin:/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[0]!.value;
}

// pdd_spot: ELAN_HOME is the elan home checked.
//@ ensures \result === "/elan"
export function spotElanHome(): string {
  return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[1]!.value;
}

// pdd_spot: LEAN is the pinned toolchain's own lean.
//@ ensures \result === "/lean/bin/lean"
export function spotLeanProgram(): string {
  return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[4]!.value;
}

// pdd_spot: LEAN_SYSROOT is the pinned toolchain's folder.
//@ ensures \result === "/lean"
export function spotLeanSysroot(): string {
  return pinnedSettings("PATH", "/usr/bin", "/lean/bin", "/elan", "leanprover/lean4:v4.34.0", "/lean/bin/lean", "/lean", false)[5]!.value;
}
