/**
 * Which of PATH's folders a program may come from, read from PATH's text, kept apart from the environment and the file
 * system so that it is proved, and how a child's PATH is written back from such folders. The runtime functions scan
 * with loops; the readers below them are their specification, which runs only in this file's proofs and tests.
 * JavaScript counts a text in UTF-16 code units and the proof counts it in code points; the folders come out the same
 * either way, since every character the rules look at (`;`, `"`, `:`, `/`, `\`, a drive letter and JavaScript's trim
 * spaces) is one code unit.
 */

/** Whether `c` is one of the characters JavaScript's trim takes off a text's ends: its white space and line ends. */
export function isTrimSpace(c: string): boolean {
  // Note: a call is the rule itself, this one expression, which a test compares with JavaScript's trim on every code unit.
  //@ ensures \result === isTrimSpace(c)
  return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}

/** Where `text`'s first character from `start` on that isn't a trim space is, or `text`'s length when there is none. */
//@ pure
export function firstKept(text: string, start: number): number {
  //@ type start nat
  //@ decreases text.length - start
  if (start < text.length && isTrimSpace(text.slice(start, start + 1))) return firstKept(text, start + 1);
  return start;
}

/** Where `text`'s last character before `end` that isn't a trim space ends, going no lower than `start`. */
//@ pure
export function lastKept(text: string, start: number, end: number): number {
  //@ type end nat
  //@ decreases end
  if (end > 0 && end > start && isTrimSpace(text.slice(end - 1, end))) return lastKept(text, start, end - 1);
  return end;
}

/** `text` with the trim spaces taken off both ends, one at a time, as JavaScript's trim does: the reader `trimmed` is held to. */
//@ pure
export function trimSpec(text: string): string {
  return text.slice(firstKept(text, 0), lastKept(text, firstKept(text, 0), text.length));
}

/** `text` with the trim spaces taken off both ends, as JavaScript's trim does. */
export function trimmed(text: string): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === trimSpec(text)
  let start = 0;
  while (start < text.length) {
    //@ invariant start <= text.length
    //@ invariant firstKept(text, start) === firstKept(text, 0)
    //@ done_with firstKept(text, 0) === start
    //@ decreases text.length - start
    if (!isTrimSpace(text.slice(start, start + 1))) break;
    start = start + 1;
  }
  let end = text.length;
  while (end > start) {
    //@ invariant start === firstKept(text, 0) && start <= end && end <= text.length
    //@ invariant lastKept(text, start, end) === lastKept(text, start, text.length)
    //@ done_with lastKept(text, start, text.length) === end
    //@ decreases end
    if (!isTrimSpace(text.slice(end - 1, end))) break;
    end = end - 1;
  }
  return text.slice(start, end);
}

/** `folders` with `folder`, trimmed, after them, unless the trimmed folder is empty. */
//@ pure
export function keptFolder(folders: string[], folder: string): string[] {
  if (trimSpec(folder) === "") return folders;
  return [...folders, trimSpec(folder)];
}

/**
 * How Windows reads `path`, PATH's text, from its character `i` on, when `quoted` says a double quote is open, `folder`
 * is the folder read so far and `folders` the folders before it: `;` ends a folder except inside double quotes, the
 * quotes are no part of a folder, and each folder is trimmed and kept only when that leaves something.
 */
//@ pure
export function readWindowsFrom(path: string, i: number, quoted: boolean, folder: string, folders: string[]): string[] {
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return keptFolder(folders, folder);
  const c = path.slice(i, i + 1);
  if (c === "\"") return readWindowsFrom(path, i + 1, !quoted, folder, folders);
  if (c === ";" && !quoted) return readWindowsFrom(path, i + 1, quoted, "", keptFolder(folders, folder));
  return readWindowsFrom(path, i + 1, quoted, folder + c, folders);
}

/** PATH's folders as Windows reads them: `;` ends one, except inside double quotes, which are no part of a folder. */
export function windowsPathFolders(path: string): string[] {
  //@ type i nat
  //@ ensures \result === readWindowsFrom(path, 0, false, "", [])
  const folders: string[] = [];
  let folder = "";
  let quoted = false;
  let i = 0;
  while (i < path.length) {
    //@ invariant i <= path.length
    //@ invariant readWindowsFrom(path, i, quoted, folder, folders) === readWindowsFrom(path, 0, false, "", [])
    //@ decreases path.length - i
    const c = path.slice(i, i + 1);
    if (c === "\"") quoted = !quoted;
    else if (c === ";" && !quoted) {
      const kept = trimmed(folder);
      if (kept !== "") folders.push(kept);
      folder = "";
    } else folder = folder + c;
    i = i + 1;
  }
  const last = trimmed(folder);
  if (last !== "") folders.push(last);
  return folders;
}

/** How a POSIX shell splits `path`, PATH's text, from its character `i` on, with `folder` read so far and `folders` before it: `:` ends one. */
//@ pure
export function readPosixFrom(path: string, i: number, folder: string, folders: string[]): string[] {
  //@ type i nat
  //@ decreases path.length - i
  if (i >= path.length) return [...folders, folder];
  const c = path.slice(i, i + 1);
  if (c === ":") return readPosixFrom(path, i + 1, "", [...folders, folder]);
  return readPosixFrom(path, i + 1, folder + c, folders);
}

/** PATH's folders as a POSIX shell splits them at each `:`, empty ones included. */
export function posixPathFolders(path: string): string[] {
  //@ type i nat
  //@ ensures \result === readPosixFrom(path, 0, "", [])
  const folders: string[] = [];
  let folder = "";
  let i = 0;
  while (i < path.length) {
    //@ invariant i <= path.length
    //@ invariant readPosixFrom(path, i, folder, folders) === readPosixFrom(path, 0, "", [])
    //@ decreases path.length - i
    const c = path.slice(i, i + 1);
    if (c === ":") {
      folders.push(folder);
      folder = "";
    } else folder = folder + c;
    i = i + 1;
  }
  folders.push(folder);
  return folders;
}

/** Whether `c` is a separator in a Windows path: `\` or `/`. */
export function isSeparator(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c === "\\" || c === "/")
  return c === "\\" || c === "/";
}

/** Whether `c` is one ASCII letter, a drive's name. */
export function isDriveLetter(c: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given character.
  //@ ensures \result <==> (c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z")))
  return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
}

/** Whether a Windows path names its drive (`C:\`) or its server and share (`\\server\share`), so no folder resolves it again. */
export function qualified(path: string): boolean {
  //@ ensures \result <==> ((isDriveLetter(path.slice(0, 1)) && path.slice(1, 2) === ":" && isSeparator(path.slice(2, 3))) || (isSeparator(path.slice(0, 1)) && isSeparator(path.slice(1, 2)) && exists(j: nat, 3 <= j && isSeparator(path.slice(j, j + 1)) && forall(k: nat, 2 <= k && k < j ==> !isSeparator(path.slice(k, k + 1))) && path.slice(j + 1, j + 2) !== "" && !isSeparator(path.slice(j + 1, j + 2)))))
  if (isDriveLetter(path.slice(0, 1)) && path.slice(1, 2) === ":" && isSeparator(path.slice(2, 3))) return true;
  if (!isSeparator(path.slice(0, 1)) || !isSeparator(path.slice(1, 2))) return false;
  const rest = path.slice(2, path.length);
  const backslash = rest.indexOf("\\");
  const slash = rest.indexOf("/");
  const first = backslash < 0 ? slash : slash < 0 ? backslash : backslash < slash ? backslash : slash;
  if (first < 1) return false;
  const share = rest.slice(first + 1, first + 2);
  return share !== "" && !isSeparator(share);
}

/** Whether a POSIX folder is absolute: it starts with `/`. */
export function rooted(folder: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
  //@ ensures \result <==> folder.slice(0, 1) === "/"
  return folder.slice(0, 1) === "/";
}

/** The folders of `folders` that name their drive or share, in their order. */
//@ pure
export function keptQualified(folders: string[]): string[] {
  return folders.filter(qualified);
}

/** The folders of `folders` that start with `/`, in their order. */
//@ pure
export function keptRooted(folders: string[]): string[] {
  return folders.filter(rooted);
}

/** The folders of a Windows PATH a program may come from: those that name their drive or share, in PATH's order. */
export function windowsAbsoluteFolders(path: string): string[] {
  // The PATH rule takes a folder from PATH only when it is absolute by the platform's rule, keeps PATH's order, and keeps a quoted semicolon inside its folder
  //@ ensures \result === keptQualified(readWindowsFrom(path, 0, false, "", []))
  // Note: each folder it gives names its drive or share, the condition the folders have to meet.
  //@ ensures forall(k: nat, k < \result.length ==> qualified(\result[k]))
  return windowsPathFolders(path).filter(qualified);
}

/** The folders of a POSIX PATH a program may come from: those that start with `/`, in PATH's order. */
export function posixAbsoluteFolders(path: string): string[] {
  // Note: the POSIX side of the PATH rule.
  //@ ensures \result === keptRooted(readPosixFrom(path, 0, "", []))
  //@ ensures forall(k: nat, k < \result.length ==> rooted(\result[k]))
  return posixPathFolders(path).filter(rooted);
}

/** Whether `folder` reads back as itself from a Windows PATH: it has something, no double quote, and no trim space at either end. */
export function plainFolder(folder: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
  //@ ensures \result <==> (folder.length > 0 && folder.indexOf("\"") < 0 && !isTrimSpace(folder.slice(0, 1)) && !isTrimSpace(folder.slice(folder.length - 1, folder.length)))
  return folder.length > 0 && folder.indexOf("\"") < 0 && !isTrimSpace(folder.slice(0, 1)) && !isTrimSpace(folder.slice(folder.length - 1, folder.length));
}

/** `folder` as a Windows PATH writes it: in double quotes when it holds `;`, as it is otherwise. */
export function quotedFolder(folder: string): string {
  // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
  //@ ensures \result === (folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder)
  return folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder;
}

/** The text the Windows writer gives for `folders`: each folder as quotedFolder writes it, joined by `;`. */
//@ pure
export function windowsText(folders: string[]): string {
  //@ decreases folders.length
  if (folders.length === 0) return "";
  if (folders.length === 1) return quotedFolder(folders[0]!);
  return quotedFolder(folders[0]!) + ";" + windowsText(folders.slice(1));
}

/**
 * The text of a Windows PATH that holds exactly `folders`, in their order: each folder that holds `;` in double quotes,
 * and the folders joined by `;`. childEnv and programEnvironment in program-launch.ts write a child's PATH with it.
 */
export function windowsPathText(folders: string[]): string {
  // The PATH writer encodes folders as a Windows PATH that reads back as exactly those folders, in their order, when each folder is plain
  //@ ensures forall(k: nat, k < folders.length ==> plainFolder(folders[k])) ==> readWindowsFrom(\result, 0, false, "", []) === folders
  // Note: the encoding itself, so a caller can tell the text it gets.
  //@ ensures \result === windowsText(folders)
  return folders.map(folder => (folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder)).join(";");
}

/** The text the POSIX writer gives for `folders`: the folders joined by `:`. */
//@ pure
export function posixText(folders: string[]): string {
  //@ decreases folders.length
  if (folders.length === 0) return "";
  if (folders.length === 1) return folders[0]!;
  return folders[0] + ":" + posixText(folders.slice(1));
}

/**
 * The text of a POSIX PATH that holds exactly `folders`, in their order, joined by `:`. programEnvironment in
 * program-launch.ts writes a child's PATH with it. An empty list encodes to `""`: a caller with no admissible folder
 * left refuses to look a program up on PATH at all, since an empty PATH, or none, still lets a bare name be found.
 */
export function posixPathText(folders: string[]): string {
  // Note: the POSIX side of the PATH writer: every folder, and nothing else, read back in order.
  //@ ensures folders.length > 0 && forall(k: nat, k < folders.length ==> rooted(folders[k]) && folders[k].indexOf(":") < 0) ==> readPosixFrom(\result, 0, "", []) === folders
  // Note: the encoding itself, so a caller can tell the text it gets.
  //@ ensures \result === posixText(folders)
  return folders.join(":");
}

/**
 * The PATH a program pdd-kit starts gets from `path`, PATH's text, on Windows when `windows` and elsewhere otherwise:
 * its absolute folders (`windowsAbsoluteFolders`, `posixAbsoluteFolders`), in their order, as the PATH writer writes
 * them, so the program reads back exactly those folders; "" when there are none, and then programEnvironment in
 * program-launch.ts leaves PATH out, and childEnv gives Windows' own folder instead.
 */
export function absolutePathText(path: string, windows: boolean): string {
  // A started program's PATH reads back as exactly PATH's absolute folders, in their order, whenever there is one
  //@ ensures windows ==> readWindowsFrom(\result, 0, false, "", []) === keptQualified(readWindowsFrom(path, 0, false, "", []))
  //@ ensures !windows && keptRooted(readPosixFrom(path, 0, "", [])).length > 0 ==> readPosixFrom(\result, 0, "", []) === keptRooted(readPosixFrom(path, 0, "", []))
  // A started program's PATH is empty, and so left out, exactly when PATH has no absolute folder
  //@ ensures \result === "" <==> (windows ? keptQualified(readWindowsFrom(path, 0, false, "", [])).length === 0 : keptRooted(readPosixFrom(path, 0, "", [])).length === 0)
  // Note: the text itself, so a caller can tell the text it gets.
  //@ ensures \result === (windows ? windowsText(keptQualified(readWindowsFrom(path, 0, false, "", []))) : posixText(keptRooted(readPosixFrom(path, 0, "", []))))
  return windows ? windowsPathText(windowsAbsoluteFolders(path)) : posixPathText(posixAbsoluteFolders(path));
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by path-folders.test.ts.
// They sit here, beside the readers their contracts name: lsc 0.6.6 writes an imported function's contract into a test
// module with those readers unqualified and without their module, so a spot in path-folders.test.ts can't build.

// pdd_spot: Windows PATH's folders come out in PATH's order.
//@ ensures \result === ["C:\\a", "D:\\b"]
export function spotWindowsOrder(): string[] {
  return windowsAbsoluteFolders("C:\\a;D:\\b");
}

// pdd_spot: a semicolon inside double quotes stays inside its folder, and the quotes are no part of it.
//@ ensures \result === ["D:\\x;y", "C:\\z"]
export function spotQuotedSemicolon(): string[] {
  return windowsAbsoluteFolders("\"D:\\x;y\";C:\\z");
}

// pdd_spot: an empty or relative entry is never taken: ., tools, \tools, C:tools and empty ones.
//@ ensures \result.length === 0
export function spotRelativeDropped(): string[] {
  return windowsAbsoluteFolders(".;tools;\\tools;C:tools;;");
}

// pdd_spot: a server and share folder is taken.
//@ ensures \result === ["\\\\server\\share\\bin"]
export function spotShareKept(): string[] {
  return windowsAbsoluteFolders("\\\\server\\share\\bin");
}

// pdd_spot: a folder is read without the spaces around it.
//@ ensures \result === ["C:\\a"]
export function spotFolderTrimmed(): string[] {
  return windowsPathFolders(" C:\\a ;");
}

// pdd_spot: the trim takes tabs, spaces and line ends off both ends and nothing else.
//@ ensures \result === "a b"
export function spotTrimmed(): string {
  return trimmed("\t a b \n");
}

// pdd_spot: a drive with a forward slash is qualified.
//@ ensures \result === true
export function spotDriveSlash(): boolean {
  return qualified("C:/x");
}

// pdd_spot: a drive with no separator after it names a folder relative to that drive's current one.
//@ ensures \result === false
export function spotDriveRelative(): boolean {
  return qualified("C:x");
}

// pdd_spot: a server with no share isn't qualified.
//@ ensures \result === false
export function spotServerOnly(): boolean {
  return qualified("\\\\server");
}

// pdd_spot: a server whose share is empty isn't qualified.
//@ ensures \result === false
export function spotShareEmpty(): boolean {
  return qualified("//server//x");
}

// pdd_spot: POSIX PATH keeps only folders that start with /, in order, and doesn't trim them.
//@ ensures \result === ["/usr/bin", "/opt/a b "]
export function spotPosixFolders(): string[] {
  return posixAbsoluteFolders("/usr/bin::.:rel:/opt/a b ");
}

// pdd_spot: a POSIX PATH that ends in : has an empty folder last.
//@ ensures \result === ["a", ""]
export function spotPosixTrailingColon(): string[] {
  return posixPathFolders("a:");
}

// pdd_spot: the Windows writer quotes a folder with a semicolon and leaves the others as they are.
//@ ensures \result === "C:\\a;\"D:\\x;y\""
export function spotWindowsText(): string {
  return windowsPathText(["C:\\a", "D:\\x;y"]);
}

// pdd_spot: what the Windows writer writes reads back as the same folders.
//@ ensures \result === ["C:\\a", "D:\\x;y"]
export function spotWindowsRoundTrip(): string[] {
  return windowsAbsoluteFolders(windowsPathText(["C:\\a", "D:\\x;y"]));
}

// pdd_spot: the POSIX writer joins the folders with :.
//@ ensures \result === "/a:/b"
export function spotPosixText(): string {
  return posixPathText(["/a", "/b"]);
}

// pdd_spot: what the POSIX writer writes reads back, unfiltered, as the same folders and nothing else.
//@ ensures \result === ["/a", "/b c"]
export function spotPosixRoundTrip(): string[] {
  return posixPathFolders(posixPathText(["/a", "/b c"]));
}

// pdd_spot: one folder, so a PATH with no : at all, reads back as that folder.
//@ ensures \result === ["/a"]
export function spotPosixOneFolder(): string[] {
  return posixPathFolders(posixPathText(["/a"]));
}

// pdd_spot: no folders encode to an empty text; a caller with no admissible folder refuses PATH lookup instead.
//@ ensures \result === ""
export function spotPosixEmpty(): string {
  return posixPathText([]);
}

// pdd_spot: a started program's PATH on Windows keeps the absolute folders, the quoted one quoted again, and nothing else.
//@ ensures \result === "C:\\a;\"D:\\x;y\""
export function spotChildPathWindows(): string {
  return absolutePathText("C:\\a;tools;\"D:\\x;y\";;", true);
}

// pdd_spot: a started program's PATH elsewhere keeps the folders that start with /, and nothing else.
//@ ensures \result === "/usr/bin:/opt/a"
export function spotChildPathPosix(): string {
  return absolutePathText("/usr/bin::.:rel:/opt/a", false);
}

// pdd_spot: a PATH with no absolute folder gives a started program none, on Windows or elsewhere.
//@ ensures \result === ""
export function spotChildPathNone(): string {
  return absolutePathText(".;tools;C:tools", true) + absolutePathText("bin::.", false);
}
