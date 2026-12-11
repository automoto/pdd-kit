/**
 * How an account prints a path a project chose. It imports nothing, since the committed trust gates carry it.
 */

/**
 * A path as an account prints it: as it is, unless it holds a control character a terminal acts on (C0, DEL or C1) or
 * starts with `"`. Then it is quoted as JSON writes a string, with DEL and each C1 control written as `\u00XX` too, so a
 * name can't drive the terminal, and no two paths print alike.
 */
export function printedPath(path: string): string {
  if (!/^"|[\u0000-\u001f\u007f-\u009f]/.test(path)) return path;
  return JSON.stringify(path).replace(/[\u007f-\u009f]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
