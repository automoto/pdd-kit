/**
 * The decisions scripts/tools/manifest.mjs makes before it writes a tool set's SHA256SUMS and tools-manifest.json:
 * whether the set's tag and commit are well formed, which names one list has that another lacks (the inventory's
 * archives against the set's, both ways), which parts of a tool in parts are missing, which pinned source archives the
 * set holds under another SHA-256, and which archive names SHA256SUMS lists. The script lists the folder, reads each
 * archive's pdd-kit-build.json and the inventory, hashes each archive and writes both files; those stay trusted.
 *
 * Value domain: any strings; a part count is a whole number, as the script's part check makes it. Text is read a
 * character at a time, so a position counts characters, where Node counts UTF-16 code units: only the answers carry
 * over, and test/tool-manifest-rules-domain.test.ts compares them with the regular expressions and the Set and Map
 * code they replaced, astral characters and lone surrogates included.
 */

/**
 * Whether `tag` names a tool set as tools.yml tags one: `tools-YYYY.MM.DD`, then maybe a dot and a run number. Each
 * character from the year on is a digit, but the dots after the year and the month, and the one before a run number.
 */
export function isToolsTag(tag: string): boolean {
  //@ type i nat
  // The manifest's tag is tools-, a four-digit year, a dot, a two-digit month, a dot and a two-digit day, then maybe a dot and one or more digits, and nothing else
  //@ ensures \result <==> (tag.slice(0, 6) === "tools-" && tag.slice(10, 11) === "." && tag.slice(13, 14) === "." && (tag.length === 16 || (tag.length > 17 && tag.slice(16, 17) === ".")) && forall(k: nat, k < tag.length && 6 <= k && k !== 10 && k !== 13 && k !== 16 ==> "0123456789".indexOf(tag.slice(k, k + 1)) >= 0))
  if (tag.slice(0, 6) !== "tools-" || tag.slice(10, 11) !== "." || tag.slice(13, 14) !== ".") return false;
  if (tag.length !== 16 && !(tag.length > 17 && tag.slice(16, 17) === ".")) return false;
  let digits = true;
  let i = 6;
  while (digits && i < tag.length) {
    //@ invariant 6 <= i && i <= tag.length
    //@ invariant digits ==> forall(k: nat, k < i && 6 <= k && k !== 10 && k !== 13 && k !== 16 ==> "0123456789".indexOf(tag.slice(k, k + 1)) >= 0)
    //@ invariant !digits ==> 6 <= i - 1 && i - 1 !== 10 && i - 1 !== 13 && i - 1 !== 16 && "0123456789".indexOf(tag.slice(i - 1, i)) < 0
    //@ decreases tag.length - i
    digits = i === 10 || i === 13 || i === 16 || "0123456789".indexOf(tag.slice(i, i + 1)) >= 0;
    i = i + 1;
  }
  return digits;
}

/** Whether `commit` names a commit as git's full hex name: 40 lowercase hex digits. */
export function isCommit(commit: string): boolean {
  //@ type i nat
  // The manifest's commit is exactly 40 lowercase hex digits
  //@ ensures \result <==> (commit.length === 40 && forall(k: nat, k < commit.length ==> "0123456789abcdef".indexOf(commit.slice(k, k + 1)) >= 0))
  if (commit.length !== 40) return false;
  let hex = true;
  let i = 0;
  while (hex && i < commit.length) {
    //@ invariant i <= commit.length
    //@ invariant hex ==> forall(k: nat, k < i ==> "0123456789abcdef".indexOf(commit.slice(k, k + 1)) >= 0)
    //@ invariant !hex ==> i >= 1 && "0123456789abcdef".indexOf(commit.slice(i - 1, i)) < 0
    //@ decreases commit.length - i
    hex = "0123456789abcdef".indexOf(commit.slice(i, i + 1)) >= 0;
    i = i + 1;
  }
  return hex;
}

/**
 * The names of `want` that no name of `have` is, each once, in the order they first come in `want`: the archives the
 * inventory names that the set lacks, or, the other way round, the archives the set has that the inventory doesn't name.
 */
export function unlisted(want: string[], have: string[]): string[] {
  //@ type i nat
  // A name is reported exactly when no name of the other list is it, and each such name once
  //@ ensures forall(j: nat, j < \result.length ==> want.includes(\result[j]) && !have.includes(\result[j]))
  //@ ensures forall(k: nat, k < want.length && !have.includes(want[k]) ==> \result.includes(want[k]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  // No name is reported exactly when every name is in the other list, so the set holds exactly the inventory's archives when neither way reports one
  //@ ensures \result.length === 0 <==> forall(k: nat, k < want.length ==> have.includes(want[k]))
  //@ ensures \result.length <= want.length
  const missing: string[] = [];
  let i = 0;
  while (i < want.length) {
    //@ invariant i <= want.length
    //@ invariant forall(j: nat, j < missing.length ==> want.includes(missing[j]) && !have.includes(missing[j]))
    //@ invariant forall(k: nat, k < i && !have.includes(want[k]) ==> missing.includes(want[k]))
    //@ invariant forall(a: nat, forall(b: nat, a < b && b < missing.length ==> missing[a] !== missing[b]))
    //@ invariant missing.length === 0 <==> forall(k: nat, k < i ==> have.includes(want[k]))
    //@ invariant missing.length <= i
    //@ decreases want.length - i
    const name = want[i]!;
    if (!have.includes(name) && !missing.includes(name)) missing.push(name);
    i = i + 1;
  }
  return missing;
}

/** The names of `files`, each once, in the order they first come: the archives SHA256SUMS lists. */
export function eachOnce(files: string[]): string[] {
  // SHA256SUMS lists every archive of the set and each once, though an alias lists one archive for two platforms
  //@ ensures forall(k: nat, k < files.length ==> \result.includes(files[k]))
  //@ ensures forall(j: nat, j < \result.length ==> files.includes(\result[j]))
  //@ ensures forall(a: nat, forall(b: nat, a < b && b < \result.length ==> \result[a] !== \result[b]))
  //@ ensures \result.length <= files.length
  return unlisted(files, []);
}

/** The part numbers from 1 to `parts` that `have` doesn't hold, in order: the parts of a tool in parts the set lacks. */
export function missingParts(have: number[], parts: number): number[] {
  //@ type n nat
  // A tool in parts is whole only with every part from 1 to its count, and each part it lacks is reported once, in order
  //@ ensures forall(j: nat, j < \result.length ==> 1 <= \result[j] && \result[j] <= parts && !have.includes(\result[j]))
  //@ ensures forall(m: nat, 1 <= m && m <= parts && !have.includes(m) ==> \result.includes(m))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length === 0 || \result.length <= parts
  const missing: number[] = [];
  if (parts < 1) return missing;
  let n = 1;
  while (n <= parts) {
    //@ invariant 1 <= n && n <= parts + 1
    //@ invariant forall(j: nat, j < missing.length ==> 1 <= missing[j] && missing[j] < n && !have.includes(missing[j]))
    //@ invariant forall(m: nat, 1 <= m && m < n && !have.includes(m) ==> missing.includes(m))
    //@ invariant forall(j: nat, j + 1 < missing.length ==> missing[j] < missing[j + 1])
    //@ invariant missing.length + 1 <= n
    //@ decreases (parts + 1 - n).toNat
    if (!have.includes(n)) missing.push(n);
    n = n + 1;
  }
  return missing;
}

/**
 * The places of `wantFiles` whose file `haveFiles` holds under another SHA-256 than the one `wantSums` pins there, in
 * order; each list of names is read in step with its list of SHA-256s.
 */
export function wrongSums(wantFiles: string[], wantSums: string[], haveFiles: string[], haveSums: string[]): number[] {
  //@ type k nat
  //@ type i nat
  // A source archive the inventory pins is refused when the set holds its name with any other SHA-256
  //@ ensures forall(j: nat, j < \result.length ==> 0 <= \result[j] && \result[j] < wantFiles.length && \result[j] < wantSums.length && exists(h: nat, h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[\result[j]] && haveSums[h] !== wantSums[\result[j]]))
  //@ ensures forall(p: nat, forall(h: nat, p < wantFiles.length && p < wantSums.length && h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[p] && haveSums[h] !== wantSums[p] ==> \result.includes(p)))
  //@ ensures forall(j: nat, j + 1 < \result.length ==> \result[j] < \result[j + 1])
  //@ ensures \result.length <= wantFiles.length
  const wrong: number[] = [];
  let k = 0;
  while (k < wantFiles.length && k < wantSums.length) {
    //@ invariant k <= wantFiles.length && k <= wantSums.length
    //@ invariant forall(j: nat, j < wrong.length ==> 0 <= wrong[j] && wrong[j] < k && exists(h: nat, h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[wrong[j]] && haveSums[h] !== wantSums[wrong[j]]))
    //@ invariant forall(p: nat, forall(h: nat, p < k && h < haveFiles.length && h < haveSums.length && haveFiles[h] === wantFiles[p] && haveSums[h] !== wantSums[p] ==> wrong.includes(p)))
    //@ invariant forall(j: nat, j + 1 < wrong.length ==> wrong[j] < wrong[j + 1])
    //@ invariant wrong.length <= k
    //@ decreases wantFiles.length - k
    const file = wantFiles[k]!;
    const sum = wantSums[k]!;
    let differs = false;
    let i = 0;
    while (i < haveFiles.length && i < haveSums.length) {
      //@ invariant i <= haveFiles.length && i <= haveSums.length
      //@ invariant differs <==> exists(h: nat, h < i && haveFiles[h] === file && haveSums[h] !== sum)
      //@ decreases haveFiles.length - i
      if (haveFiles[i] === file && haveSums[i] !== sum) differs = true;
      i = i + 1;
    }
    if (differs) wrong.push(k);
    k = k + 1;
  }
  return wrong;
}
