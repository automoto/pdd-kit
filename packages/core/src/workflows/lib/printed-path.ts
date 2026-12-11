/**
 * How an account prints a path a project chose, and text a tool wrote. It imports nothing, since the committed trust
 * gates carry it.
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

/**
 * Text a tool wrote, in a log or its output, as a refusal or an account prints it: each C0 or C1 control as `\u{…}`,
 * since a terminal acts on it (ESC and U+009B start a sequence, a newline starts a line the tool never wrote). DEL is
 * left as it is: it starts no sequence, and JSON.stringify, which names a character a reader refuses, leaves it so too.
 */
export const printedText = (text: string): string => text.replace(/[\u0000-\u001f\u0080-\u009f]/g, char => `\\u{${char.charCodeAt(0).toString(16)}}`);
