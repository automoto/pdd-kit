/**
 * How pdd-kit-setup prints a path, as pdd-kit's core does (packages/core/src/workflows/lib/printed-path.ts). It imports
 * nothing.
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
 * The tail of what a program wrote, as pdd-kit-setup prints it: its line breaks (a line feed, or a carriage return
 * right before one) and tabs as they are, and every other C0 or C1 control as `\u{…}`, since a terminal acts on it, as
 * pdd-kit's core prints a tool's output (packages/core/src/workflows/lib/printed-path.ts). DEL is left as it is.
 */
export const printedTail = (text: string): string => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u0080-\u009f]|\r(?!\n)/g, char => `\\u{${char.charCodeAt(0).toString(16)}}`);
