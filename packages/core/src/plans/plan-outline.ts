/** Reading the HTML tag a line of a plan's Markdown opens with, such as a fold's `<details>`. */

import { readTag } from "./outline-rules.ts";

/** Text as the reader sees it, with each entity (`&quot;`, `&#38;`, `&#x22;`) read as the character it stands for. */
export { decodeEntities } from "./outline-rules.ts";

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
  const tag = readTag(line);
  if (!tag.ok) return undefined;
  // A name written twice keeps its first place and its last value, as the tag's attributes read.
  const attributes = new Map<string, string>();
  tag.names.forEach((name, index) => attributes.set(name, tag.values[index]!));
  return { name: tag.name, attributes, selfClosing: tag.selfClosing, rest: tag.rest };
}
