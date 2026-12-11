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

/**
 * The tail of what a tool wrote, as a refusal, an account or a message prints it: its line breaks (a line feed, or a
 * carriage return right before one, as Windows ends a line) and tabs as they are, so a compiler's lines stay lines, and
 * every other C0 or C1 control as `\u{…}`, as printedText writes it, since a terminal acts on it (ESC and U+009B start a
 * sequence, any other carriage return writes over a line). DEL is left as it is, as printedText leaves it.
 */
export const printedTail = (text: string): string => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\u009f]|\r(?!\n)/g, char => `\\u{${char.charCodeAt(0).toString(16)}}`);
