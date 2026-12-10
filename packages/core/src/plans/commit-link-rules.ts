/**
 * How plan check tells whether a link to code names the commit its lines come from, and where in a link that commit
 * stands. plan-shape.ts reads the plan's Markdown, and the URL standard's parts of a link (its host, path and `version`
 * parameter), and asks these rules what they mean; this file only decides, so LemmaScript proves it
 * (commit-link-rules.proof.lean).
 *
 * The rules read a link as the regular expressions they replaced did, without the `u` flag: `\s` is JavaScript's white
 * space, and a case-insensitive comparison folds only ASCII letters. The pure readers below are the specification,
 * written as recursions over the text; they run only in this file's proofs and tests, except where a recursion is
 * bounded by a short word. Plan check runs loops. The proofs read text as Lean's strings of Unicode characters, where
 * Node counts UTF-16 code units, so a position means something else in each and only the answers carry over;
 * test/commit-link-rules-domain.test.ts checks them in Node against the regular expressions, astral characters and lone
 * surrogates included.
 */

/**
 * Whether `c` is one character of the class `kind`: 0 any character but `/` and white space (`[^/\s]`), 1 a URL scheme's
 * character (`[A-Za-z0-9+.-]`), 2 a hexadecimal digit in either case, 3 an ASCII letter, and 4, or any other class, white
 * space as `\s` reads it.
 */
//@ pure
export function inClass(c: string, kind: number): boolean {
  // Note: a call is the class test itself, which the loops below rely on.
  //@ ensures \result === inClass(c, kind)
  if (c.length !== 1) return false;
  const space = " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
  if (kind === 0) return c !== "/" && !space;
  if (kind === 1) return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+.-".indexOf(c) >= 0;
  if (kind === 2) return "0123456789ABCDEFabcdef".indexOf(c) >= 0;
  if (kind === 3) return "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz".indexOf(c) >= 0;
  return space;
}

/** `c` with an ASCII capital letter made small, as a case-insensitive comparison folds it; any other text as it is. */
//@ pure
export function asciiLower(c: string): string {
  // Note: a call is the fold itself, which the comparisons below rely on.
  //@ ensures \result === asciiLower(c)
  const k = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c);
  if (c.length === 1 && k >= 0) return "abcdefghijklmnopqrstuvwxyz".slice(k, k + 1);
  return c;
}

/** Whether the text at `i + k` onward starts with `lower`'s characters from `k`, ASCII letters in either case. */
//@ pure
export function sameIgnoringCase(s: string, i: number, lower: string, k: number): boolean {
  //@ type i nat
  //@ type k nat
  // Note: a call is the comparison itself, which the rules below rely on; it runs at most as many times as `lower` is long.
  //@ ensures \result === sameIgnoringCase(s, i, lower, k)
  //@ decreases lower.length - k
  if (k >= lower.length) return true;
  if (asciiLower(s.slice(i + k, i + k + 1)) !== lower.slice(k, k + 1)) return false;
  return sameIgnoringCase(s, i, lower, k + 1);
}

/** The first position from `at` whose character isn't of the class `kind`, or the text's end. */
//@ pure
export function runEndFrom(s: string, at: number, kind: number): number {
  //@ type at nat
  //@ type \result nat
  //@ decreases s.length - at
  if (at >= s.length) return at;
  if (!inClass(s.slice(at, at + 1), kind)) return at;
  return runEndFrom(s, at + 1, kind);
}

/** The same position, as a loop. */
export function runEnd(s: string, at: number, kind: number): number {
  //@ type at nat
  //@ type i nat
  //@ type \result nat
  // Note: the position is the reader's, which every reading below relies on.
  //@ ensures \result === runEndFrom(s, at, kind)
  let i = at;
  let going = i < s.length && inClass(s.slice(i, i + 1), kind);
  while (going) {
    //@ invariant at <= i
    //@ invariant going === (i < s.length && inClass(s.slice(i, i + 1), kind))
    //@ invariant runEndFrom(s, at, kind) === runEndFrom(s, i, kind)
    //@ decreases s.length - i
    i = i + 1;
    going = i < s.length && inClass(s.slice(i, i + 1), kind);
  }
  return i;
}

/** Whether `s` is a commit's hex name, as `^[0-9a-f]{7,40}$` reads it in any case: 7 to 40 hexadecimal digits. */
//@ pure
export function isCommitName(s: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on; its run is at most 40 characters, since the length is checked first.
  //@ ensures \result === isCommitName(s)
  return s.length >= 7 && s.length <= 40 && runEndFrom(s, 0, 2) === s.length;
}

/** Whether a link opens with a URL scheme and its colon, as `^[a-z][a-z0-9+.-]*:` reads it in any case. */
//@ pure
export function startsWithScheme(s: string): boolean {
  return inClass(s.slice(0, 1), 3) && s.slice(runEndFrom(s, 1, 1), runEndFrom(s, 1, 1) + 1) === ":";
}

/** The same test, with the scheme scanned by a loop. */
export function hasScheme(s: string): boolean {
  //@ type e nat
  // Note: the test is the reader's, which the link rule relies on.
  //@ ensures \result === startsWithScheme(s)
  if (!inClass(s.slice(0, 1), 3)) return false;
  const e = runEnd(s, 1, 1);
  return s.slice(e, e + 1) === ":";
}

/** Where `https://` or `http://` at the start of a link ends, in any case, or 0 when neither is there. */
//@ pure
export function urlStartEnd(s: string): number {
  //@ type \result nat
  // Note: a call is the reading itself, which the link's ref relies on.
  //@ ensures \result === urlStartEnd(s)
  if (!sameIgnoringCase(s, 0, "http", 0)) return 0;
  if (asciiLower(s.slice(4, 5)) === "s") return s.slice(5, 8) === "://" ? 8 : 0;
  return s.slice(4, 7) === "://" ? 7 : 0;
}

/** Where `blob/`, `src/`, `tree/` or `raw/` at `i` ends, in any case, or 0 when none of them is there. */
//@ pure
export function refKindEnd(s: string, i: number): number {
  //@ type i nat
  //@ type \result nat
  // Note: a call is the reading itself, which the link's ref relies on.
  //@ ensures \result === refKindEnd(s, i)
  if (sameIgnoringCase(s, i, "blob/", 0)) return i + 5;
  if (sameIgnoringCase(s, i, "src/", 0)) return i + 4;
  if (sameIgnoringCase(s, i, "tree/", 0)) return i + 5;
  if (sameIgnoringCase(s, i, "raw/", 0)) return i + 4;
  return 0;
}

/**
 * The ref a link to a code host's file names at `e`, as `(?:-\/)?(?:blob|src|tree|raw)\/([^/\s]+)\/` reads it in any
 * case: after an optional `-/`, one of those words and a slash, the characters up to the next slash, with no white space
 * before it; "" when the pattern doesn't match there.
 */
//@ pure
export function refFrom(s: string, e: number): string {
  //@ type e nat
  //@ type b nat
  const b = s.slice(e, e + 2) === "-/" ? e + 2 : e;
  const r = refKindEnd(s, b);
  if (r === 0) return "";
  const t = runEndFrom(s, r, 0);
  return t > r && s.slice(t, t + 1) === "/" ? s.slice(r, t) : "";
}

/** The same ref, with its run scanned by a loop. */
export function refAt(s: string, e: number): string {
  //@ type e nat
  //@ type b nat
  // Note: the ref is the reader's, which the link's ref relies on.
  //@ ensures \result === refFrom(s, e)
  const b = s.slice(e, e + 2) === "-/" ? e + 2 : e;
  const r = refKindEnd(s, b);
  if (r === 0) return "";
  const t = runEnd(s, r, 0);
  return t > r && s.slice(t, t + 1) === "/" ? s.slice(r, t) : "";
}

/**
 * The ref after the first slash from `q` where the pattern finds one, with no white space from where the search
 * started up to that slash, or else the ref at `from`: the order in which the pattern's lazy `(?:[^\s]*?\/)?` tries
 * its places.
 */
//@ pure
export function refAfterSlash(s: string, q: number, from: number): string {
  //@ type q nat
  //@ type from nat
  //@ decreases s.length - q
  if (q >= s.length || inClass(s.slice(q, q + 1), 4)) return refFrom(s, from);
  if (s.slice(q, q + 1) === "/" && refFrom(s, q + 1) !== "") return refFrom(s, q + 1);
  return refAfterSlash(s, q + 1, from);
}

/**
 * The ref a link to a code host's file names: what
 * `^https?:\/\/[^/\s]+\/(?:[^\s]*?\/)?(?:-\/)?(?:blob|src|tree|raw)\/([^/\s]+)\/` captures, in any case, or "" when the
 * link doesn't have that shape.
 */
//@ pure
export function linkRef(s: string): string {
  const p = urlStartEnd(s);
  const h = runEndFrom(s, p, 0);
  if (p === 0 || h === p || s.slice(h, h + 1) !== "/") return "";
  return refAfterSlash(s, h + 1, h + 1);
}

/** The same ref, with its places tried by a loop. */
export function codeRef(s: string): string {
  //@ type q nat
  //@ type h nat
  // Note: the ref is the reader's, which the link rule relies on.
  //@ ensures \result === linkRef(s)
  const p = urlStartEnd(s);
  const h = runEnd(s, p, 0);
  if (p === 0 || h === p || s.slice(h, h + 1) !== "/") return "";
  let q = h + 1;
  let found = "";
  let scanning = q < s.length && !inClass(s.slice(q, q + 1), 4);
  while (scanning) {
    //@ invariant h + 1 <= q
    //@ invariant scanning === (found === "" && q < s.length && !inClass(s.slice(q, q + 1), 4))
    //@ invariant found === "" ==> refAfterSlash(s, q, h + 1) === linkRef(s)
    //@ invariant found !== "" ==> found === linkRef(s)
    //@ decreases s.length - q
    if (s.slice(q, q + 1) === "/") found = refAt(s, q + 1);
    q = q + 1;
    scanning = found === "" && q < s.length && !inClass(s.slice(q, q + 1), 4);
  }
  return found !== "" ? found : refAt(s, h + 1);
}

/**
 * Whether a link is to a git repository on Azure DevOps: its host is dev.azure.com or ends in .dev.azure.com or
 * .visualstudio.com, in any case, and its path holds `/_git/`.
 */
//@ pure
export function azureGitLink(hostname: string, pathname: string): boolean {
  // Note: a call is the rule itself, which the link rule relies on.
  //@ ensures \result === azureGitLink(hostname, pathname)
  const n = hostname.length;
  const devAzure = n >= 13 && sameIgnoringCase(hostname, n - 13, "dev.azure.com", 0) && (n === 13 || hostname.slice(n - 14, n - 13) === ".");
  const visualStudio = n >= 17 && sameIgnoringCase(hostname, n - 17, ".visualstudio.com", 0);
  return (devAzure || visualStudio) && pathname.indexOf("/_git/") >= 0;
}

/**
 * Whether a link to code names the commit its lines come from, read from its `target` and, when the URL standard
 * parses it (`parsed`), its host name, its path, and whether it has a `version` parameter and what that is. A link to a
 * heading of the plan, to a root path or to a mail address is no link to code. A link with no scheme names no commit:
 * a code host opens it at the repository's default branch. Two slashes start a link to another host with no scheme,
 * not a root path. An Azure DevOps repository's link names one in its `version`, `GC` and a commit's hex name; any
 * other link names one when its ref, after `blob/`, `src/`, `tree/` or `raw/` on a code host, is a commit's hex name,
 * and a link with no such ref is no link to code.
 */
export function linkPinsCommit(target: string, parsed: boolean, hostname: string, pathname: string, hasVersion: boolean, version: string): boolean {
  // A link to a heading, a root path or a mail address needs no commit, and a link with no scheme, two slashes included, names none
  //@ ensures target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0) ==> \result
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && !startsWithScheme(target) ==> !\result
  // An Azure DevOps repository's link names its commit exactly when its version is GC and a commit's hex name, in any case
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && parsed && azureGitLink(hostname, pathname) ==> (\result <==> hasVersion && sameIgnoringCase(version, 0, "gc", 0) && isCommitName(version.slice(2, version.length)))
  // Any other link to a code host's file names its commit exactly when its ref after blob, src, tree or raw is a commit's hex name of 7 to 40 digits
  //@ ensures !(target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) && startsWithScheme(target) && !(parsed && azureGitLink(hostname, pathname)) ==> (\result <==> linkRef(target) === "" || isCommitName(linkRef(target)))
  if (target.slice(0, 1) === "#" || target.slice(0, 1) === "/" && target.slice(1, 2) !== "/" || sameIgnoringCase(target, 0, "mailto:", 0)) return true;
  if (!hasScheme(target)) return false;
  if (parsed && azureGitLink(hostname, pathname)) return hasVersion && sameIgnoringCase(version, 0, "gc", 0) && isCommitName(version.slice(2, version.length));
  const ref = codeRef(target);
  return ref === "" || isCommitName(ref);
}

/** Whether `part` is `word`, a lowercase word, with ASCII letters in either case. */
//@ pure
export function isWord(part: string, word: string): boolean {
  // Note: a call is the rule itself, which the commit's place relies on.
  //@ ensures \result === isWord(part, word)
  return part.length === word.length && sameIgnoringCase(part, 0, word, 0);
}

/** Whether `part` is `blob`, `tree` or `raw`, in any case: the words before a ref on GitHub and GitLab. */
//@ pure
export function treeWord(part: string): boolean {
  // Note: a call is the rule itself, which the commit's place relies on.
  //@ ensures \result === treeWord(part)
  return isWord(part, "blob") || isWord(part, "tree") || isWord(part, "raw");
}

/** The first position from `i` of a part that is `-`, or the number of parts when none from there is; commitPart finds it with a loop. */
//@ pure
export function dashFrom(parts: string[], i: number): number {
  //@ type i nat
  //@ type \result nat
  //@ decreases parts.length - i
  if (i >= parts.length) return i;
  if (parts[i] === "-") return i;
  return dashFrom(parts, i + 1);
}

/**
 * Which of a link's path parts (its path split at `/`, the empty part before the first slash included) is the commit
 * or branch it names, on the host `host` (lowercase), or -1 when the link has none: GitHub's `/<owner>/<repo>/blob|tree|raw/<ref>/…`
 * and Bitbucket's `/<owner>/<repo>/src/<ref>/…`, read by their host first, then on any other host a GitLab path's ref
 * after its first `-` part and `blob`, `tree` or `raw`. The words are read in any case.
 */
export function commitPart(host: string, parts: string[]): number {
  // A link to code is compared without its ref: GitHub's after blob, tree or raw, Bitbucket's after src, and elsewhere the ref after GitLab's first -/blob, -/tree or -/raw
  //@ ensures host === "github.com" ==> \result === (parts.length > 5 && treeWord(parts[3]) ? 4 : -1)
  //@ ensures host === "bitbucket.org" ==> \result === (parts.length > 5 && isWord(parts[3], "src") ? 4 : -1)
  //@ ensures host !== "github.com" && host !== "bitbucket.org" && dashFrom(parts, 0) > 2 && parts.length > dashFrom(parts, 0) + 3 && treeWord(parts[dashFrom(parts, 0) + 1]) ==> \result === dashFrom(parts, 0) + 2
  //@ ensures host !== "github.com" && host !== "bitbucket.org" && !(dashFrom(parts, 0) > 2 && parts.length > dashFrom(parts, 0) + 3 && treeWord(parts[dashFrom(parts, 0) + 1])) ==> \result === -1
  //@ type g nat
  if (host === "github.com") return parts.length > 5 && treeWord(parts[3]!) ? 4 : -1;
  if (host === "bitbucket.org") return parts.length > 5 && isWord(parts[3]!, "src") ? 4 : -1;
  let g = 0;
  let going = g < parts.length && parts[g] !== "-";
  while (going) {
    //@ invariant dashFrom(parts, 0) === dashFrom(parts, g)
    //@ invariant going === (g < parts.length && parts[g] !== "-")
    //@ decreases parts.length - g
    g = g + 1;
    going = g < parts.length && parts[g] !== "-";
  }
  return g > 2 && parts.length > g + 3 && treeWord(parts[g + 1]!) ? g + 2 : -1;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by
// commit-link-rules.test.ts. Each gives the link rule the parts the URL standard reads from its link.

// pdd_spot: a GitHub permalink names its commit, a short one too.
//@ ensures \result === true
export function spotPermalink(): boolean {
  return linkPinsCommit("https://github.com/o/r/blob/6b4e8c6/a.rs#L1", true, "github.com", "/o/r/blob/6b4e8c6/a.rs", false, "");
}

// pdd_spot: a link to a branch names no commit.
//@ ensures \result === false
export function spotBranchLink(): boolean {
  return linkPinsCommit("https://github.com/o/r/blob/main/a.rs#L1", true, "github.com", "/o/r/blob/main/a.rs", false, "");
}

// pdd_spot: a repository-relative link names no commit.
//@ ensures \result === false
export function spotRelativePath(): boolean {
  return linkPinsCommit("src/a.rs#L1-L2", false, "", "", false, "");
}

// pdd_spot: a link that starts with two slashes is to another host with no scheme, and names no commit.
//@ ensures \result === false
export function spotProtocolRelative(): boolean {
  return linkPinsCommit("//github.com/o/r/blob/main/a.rs", false, "", "", false, "");
}

// pdd_spot: a root path, a heading and a mail address, in any case, are no links to code.
//@ ensures \result === true
export function spotNoCodeLinks(): boolean {
  return linkPinsCommit("/docs/a.md", false, "", "", false, "") && linkPinsCommit("#glossary", false, "", "", false, "")
    && linkPinsCommit("MAILTO:a@b.c", true, "", "", false, "");
}

// pdd_spot: a page that isn't a code host's file needs no commit.
//@ ensures \result === true
export function spotPageLink(): boolean {
  return linkPinsCommit("https://example.org/paper.pdf", true, "example.org", "/paper.pdf", false, "");
}

// pdd_spot: a GitLab permalink names its commit after -/blob, its hex in capitals.
//@ ensures \result === true
export function spotGitLabPermalink(): boolean {
  return linkPinsCommit("https://gitlab.com/g/p/-/blob/0123ABCD/a.rs", true, "gitlab.com", "/g/p/-/blob/0123ABCD/a.rs", false, "");
}

// pdd_spot: the ref is the first one the pattern finds after the shortest path, here a branch after a commit.
//@ ensures \result === false
export function spotLaterRef(): boolean {
  return linkPinsCommit("https://h/blob/abc1234/x/blob/main/y", true, "h", "/blob/abc1234/x/blob/main/y", false, "");
}

// pdd_spot: six hex digits are too few for a commit's name.
//@ ensures \result === false
export function spotShortHex(): boolean {
  return linkPinsCommit("https://github.com/o/r/blob/abc123/a.rs", true, "github.com", "/o/r/blob/abc123/a.rs", false, "");
}

// pdd_spot: an Azure DevOps link names its commit in its version, GC and a commit's hex name.
//@ ensures \result === true
export function spotAzureCommit(): boolean {
  return linkPinsCommit("https://dev.azure.com/o/p/_git/r?version=GC0123abc", true, "dev.azure.com", "/o/p/_git/r", true, "GC0123abc");
}

// pdd_spot: an Azure DevOps link to a branch, GB and its name, names no commit.
//@ ensures \result === false
export function spotAzureBranch(): boolean {
  return linkPinsCommit("https://dev.azure.com/o/p/_git/r?version=GBmain", true, "dev.azure.com", "/o/p/_git/r", true, "GBmain");
}

// pdd_spot: an Azure DevOps link with no version names no commit.
//@ ensures \result === false
export function spotAzureNoVersion(): boolean {
  return linkPinsCommit("https://o.visualstudio.com/p/_git/r?path=/a.rs", true, "o.visualstudio.com", "/p/_git/r", false, "");
}

// pdd_spot: a GitHub link's ref is its fifth part, after blob.
//@ ensures \result === 4
export function spotGitHubRefPart(): number {
  return commitPart("github.com", ["", "o", "r", "blob", "main", "a.rs"]);
}

// pdd_spot: a GitHub link to a whole tree, with no file after its ref, has no ref part.
//@ ensures \result === -1
export function spotGitHubTreeRoot(): number {
  return commitPart("github.com", ["", "o", "r", "tree", "main"]);
}

// pdd_spot: a Bitbucket link's ref follows src.
//@ ensures \result === 4
export function spotBitbucketRefPart(): number {
  return commitPart("bitbucket.org", ["", "o", "r", "src", "main", "a.rs"]);
}

// pdd_spot: a GitLab link's ref follows its first - part and blob, on any host.
//@ ensures \result === 5
export function spotGitLabRefPart(): number {
  return commitPart("git.example.com", ["", "g", "p", "-", "Blob", "main", "a.rs"]);
}

// pdd_spot: a link on another host with no - part has no ref part.
//@ ensures \result === -1
export function spotOtherHostRefPart(): number {
  return commitPart("example.org", ["", "o", "r", "blob", "main", "a.rs"]);
}

// pdd_spot: a branch of seven letters or more is still no commit's hex name.
//@ ensures \result === false
export function spotLongBranchLink(): boolean {
  return linkPinsCommit("https://github.com/o/r/blob/release/a.rs", true, "github.com", "/o/r/blob/release/a.rs", false, "");
}

// pdd_spot: 41 hex digits are too many for a commit's name.
//@ ensures \result === false
export function spotLongHex(): boolean {
  return linkPinsCommit("https://github.com/o/r/blob/0123456789abcdef0123456789abcdef012345678/a.rs", true, "github.com",
    "/o/r/blob/0123456789abcdef0123456789abcdef012345678/a.rs", false, "");
}

// pdd_spot: an Azure DevOps version of GC and a branch's name names no commit.
//@ ensures \result === false
export function spotAzureGcBranch(): boolean {
  return linkPinsCommit("https://dev.azure.com/o/p/_git/r?version=GCrelease", true, "dev.azure.com", "/o/p/_git/r", true, "GCrelease");
}

// pdd_spot: a GitLab - part right after the path's start, before any owner or project, marks no ref.
//@ ensures \result === -1
export function spotEarlyDashRefPart(): number {
  return commitPart("git.example.com", ["", "-", "blob", "main", "a.rs"]);
}

// pdd_spot: on Bitbucket the ref follows src, never blob.
//@ ensures \result === -1
export function spotBitbucketBlobRefPart(): number {
  return commitPart("bitbucket.org", ["", "o", "r", "blob", "main", "a.rs"]);
}

// pdd_spot: an Azure DevOps version of GB and hex digits names a branch, not a commit.
//@ ensures \result === false
export function spotAzureGbHex(): boolean {
  return linkPinsCommit("https://dev.azure.com/o/p/_git/r?version=GB0123abc", true, "dev.azure.com", "/o/p/_git/r", true, "GB0123abc");
}

// pdd_spot: an Azure DevOps version's GC is read in any case.
//@ ensures \result === true
export function spotAzureLowerGc(): boolean {
  return linkPinsCommit("https://dev.azure.com/o/p/_git/r?version=gc0123abc", true, "dev.azure.com", "/o/p/_git/r", true, "gc0123abc");
}

// pdd_spot: a host that only ends in dev.azure.com is no Azure DevOps host, and its link has no code host's ref.
//@ ensures \result === true
export function spotNotAzureHost(): boolean {
  return linkPinsCommit("https://xdev.azure.com/o/p/_git/r?version=GBmain", true, "xdev.azure.com", "/o/p/_git/r", true, "GBmain");
}

// pdd_spot: an Azure DevOps link whose path holds no /_git/ is no repository's link, and has no code host's ref.
//@ ensures \result === true
export function spotAzureNoGit(): boolean {
  return linkPinsCommit("https://dev.azure.com/o/p/r?version=GBmain", true, "dev.azure.com", "/o/p/r", true, "GBmain");
}

// pdd_spot: a link to a tree at a branch names no commit.
//@ ensures \result === false
export function spotTreeBranchLink(): boolean {
  return linkPinsCommit("https://github.com/o/r/tree/main/docs", true, "github.com", "/o/r/tree/main/docs", false, "");
}

// pdd_spot: a raw link at a commit names it.
//@ ensures \result === true
export function spotRawPermalink(): boolean {
  return linkPinsCommit("https://github.com/o/r/raw/6b4e8c6/a.rs", true, "github.com", "/o/r/raw/6b4e8c6/a.rs", false, "");
}

// pdd_spot: a Bitbucket link to a branch, after src, names no commit.
//@ ensures \result === false
export function spotSrcBranchLink(): boolean {
  return linkPinsCommit("https://bitbucket.org/o/r/src/main/a.rs", true, "bitbucket.org", "/o/r/src/main/a.rs", false, "");
}

// pdd_spot: a GitLab link to a branch, after -/tree, names no commit.
//@ ensures \result === false
export function spotGitLabBranchLink(): boolean {
  return linkPinsCommit("https://gitlab.com/g/p/-/tree/main/docs", true, "gitlab.com", "/g/p/-/tree/main/docs", false, "");
}

// pdd_spot: a full commit's 40 hex digits name it.
//@ ensures \result === true
export function spotFullCommit(): boolean {
  return linkPinsCommit("https://github.com/o/r/blob/0123456789abcdef0123456789abcdef01234567/a.rs", true, "github.com",
    "/o/r/blob/0123456789abcdef0123456789abcdef01234567/a.rs", false, "");
}

// pdd_spot: a GitHub link's ref after raw is its fifth part too.
//@ ensures \result === 4
export function spotGitHubRawRefPart(): number {
  return commitPart("github.com", ["", "o", "r", "raw", "main", "a.rs"]);
}

// pdd_spot: a GitHub link to a folder in a tree has its ref after tree.
//@ ensures \result === 4
export function spotGitHubTreeRefPart(): number {
  return commitPart("github.com", ["", "o", "r", "Tree", "main", "docs"]);
}
