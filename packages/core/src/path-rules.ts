import { insideFolder } from "./mcp/protocol-rules.ts";

/** The first `n` characters of `text`, each `separator` among them written as `/`. */
//@ pure
function slashedPrefix(text: string, separator: string, n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0) return "";
  const char = text.slice(n - 1, n);
  return slashedPrefix(text, separator, n - 1) + (char === separator ? "/" : char);
}

/**
 * A path as a repository shows it, read from `relativePath`, what `path.relative(folder, path)` gives, whether that is
 * absolute, and the separator the system writes between names, `/` or `\` as `path.sep` gives it: `.` for the folder
 * itself, undefined for a path the folder rule counts as outside it, and otherwise the same names with `/` between them.
 * The proof reads strings as Unicode characters and Node as UTF-16 code units; they agree on well-formed strings with
 * either separator.
 */
export function fromRelative(relativePath: string, isAbsolute: boolean, separator: string): string | undefined {
  //@ type at nat
  //@ requires separator === "/" || separator === "\\"
  // A path as a repository shows it is . for the folder itself, nothing for a path the folder rule counts as outside, and otherwise its names with / for the separator
  //@ ensures relativePath === "" ==> \result === "."
  //@ ensures relativePath !== "" && !insideFolder(relativePath, isAbsolute) ==> \result === undefined
  //@ ensures relativePath !== "" && insideFolder(relativePath, isAbsolute) ==> \result === slashedPrefix(relativePath, separator, relativePath.length)
  if (relativePath === "") return ".";
  if (!insideFolder(relativePath, isAbsolute)) return undefined;
  let shown = "";
  let at = 0;
  while (at < relativePath.length) {
    //@ invariant at <= relativePath.length
    //@ invariant shown === slashedPrefix(relativePath, separator, at)
    //@ decreases relativePath.length - at
    const char = relativePath.slice(at, at + 1);
    shown = shown + (char === separator ? "/" : char);
    at = at + 1;
  }
  return shown;
}

// pdd_spot: the folder itself shows as ".".
//@ ensures \result === "."
export function spotFolderItself(): string | undefined {
  return fromRelative("", false, "/");
}

// pdd_spot: a path inside the folder keeps its names, already joined by "/".
//@ ensures \result === "src/a.ts"
export function spotPosixPath(): string | undefined {
  return fromRelative("src/a.ts", false, "/");
}

// pdd_spot: Windows' separator becomes "/".
//@ ensures \result === "src/a.ts"
export function spotWindowsSeparator(): string | undefined {
  return fromRelative("src\\a.ts", false, "\\");
}

// pdd_spot: a name that merely starts with two dots, such as ..cache, is inside.
//@ ensures \result === "..cache/a"
export function spotDotDotNameInside(): string | undefined {
  return fromRelative("..cache/a", false, "/");
}

// pdd_spot: a path whose first segment is .. is outside.
//@ ensures \result === undefined
export function spotParentOutside(): string | undefined {
  return fromRelative("../a.ts", false, "/");
}

// pdd_spot: .. itself is outside.
//@ ensures \result === undefined
export function spotParentItselfOutside(): string | undefined {
  return fromRelative("..", false, "/");
}

// pdd_spot: an absolute path, such as one on another drive, is outside.
//@ ensures \result === undefined
export function spotAbsoluteOutside(): string | undefined {
  return fromRelative("D:\\a", true, "\\");
}

// pdd_spot: on POSIX, a first name that starts with ..\ is outside too, as the folder rule says.
//@ ensures \result === undefined
export function spotBackslashParentOnPosix(): string | undefined {
  return fromRelative("..\\a.c", false, "/");
}
