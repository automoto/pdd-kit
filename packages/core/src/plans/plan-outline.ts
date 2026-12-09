/** Reading the HTML tag a line of a plan's Markdown opens with, such as a fold's `<details>`. */

/** The characters an attribute's value or a `<summary>` escapes as an entity, as HTML writes them. */
const entities: Record<string, string> = { quot: "\"", amp: "&", lt: "<", gt: ">", apos: "'", nbsp: "\u00a0" };

/** Text as the reader sees it, with each entity (`&quot;`, `&#38;`, `&#x22;`) read as the character it stands for. */
export const decodeEntities = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (whole, hex: string | undefined, decimal: string | undefined, name: string | undefined) =>
    hex ? String.fromCodePoint(parseInt(hex, 16)) : decimal ? String.fromCodePoint(Number(decimal)) : entities[name!.toLowerCase()] ?? whole);

/**
 * A tag that opens a line: its name, its attributes, each value decoded once, whether it closes itself (`/>`), and
 * what follows it on the line. A quoted value holds any character, `>` included. Undefined when the line opens no tag,
 * or its tag runs on past the line.
 */
export interface OpeningTag {
  name: string;
  attributes: Map<string, string>;
  selfClosing: boolean;
  rest: string;
}

export function openingTag(line: string): OpeningTag | undefined {
  const opened = /^\s*<([A-Za-z][\w-]*)/.exec(line);
  if (!opened) return undefined;
  const attributes = new Map<string, string>();
  let at = opened[0].length;
  while (at < line.length) {
    while (/\s/.test(line[at] ?? "")) at++;
    if (line.startsWith("/>", at)) return { name: opened[1]!, attributes, selfClosing: true, rest: line.slice(at + 2) };
    if (line[at] === ">") return { name: opened[1]!, attributes, selfClosing: false, rest: line.slice(at + 1) };
    const name = /^[A-Za-z_:][\w:.-]*/.exec(line.slice(at))?.[0];
    if (!name) return undefined;
    at += name.length;
    while (/\s/.test(line[at] ?? "")) at++;
    if (line[at] !== "=") {
      attributes.set(name, "");
      continue;
    }
    at++;
    while (/\s/.test(line[at] ?? "")) at++;
    const quote = line[at];
    if (quote === "\"" || quote === "'") {
      const end = line.indexOf(quote, at + 1);
      if (end < 0) return undefined;
      attributes.set(name, decodeEntities(line.slice(at + 1, end)));
      at = end + 1;
    } else {
      const value = /^[^\s/>]+/.exec(line.slice(at))?.[0] ?? "";
      attributes.set(name, decodeEntities(value));
      at += value.length;
    }
  }
  return undefined;
}
