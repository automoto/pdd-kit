import { chatLinkSpans, chatPlacesIn, type ChatPlace } from "./chat-place.ts";
import { isPlanKey, planFile, readProjectFile } from "./progress-record.ts";

export interface Decision { title: string; text: string; place?: ChatPlace }

/** `text` with each link to the chat taken out. */
function withoutChatLinks(text: string): string {
  let out = "";
  let from = 0;
  for (const span of chatLinkSpans(text)) {
    out += text.slice(from, span.start).trimEnd();
    from = span.end;
  }
  return out + text.slice(from);
}

/** An item's leading bold words, and what follows them: `**Rounding.** Half up.` is `Rounding.` and `Half up.`. */
function leadingBold(text: string): { title: string; rest: string } | undefined {
  if (!text.startsWith("**")) return undefined;
  const close = text.indexOf("**", 2);
  return close < 0 ? undefined : { title: text.slice(2, close), rest: text.slice(close + 2).trimStart() };
}

/** The top-level list items of `markdown`, each with its continuation lines joined into one paragraph. */
function listItems(markdown: string): string[] {
  const items: string[] = [];
  let current: string[] | undefined;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^[-*] /.test(line)) {
      if (current !== undefined) items.push(current.join(" "));
      current = [line.slice(2).trim()];
    } else if (current !== undefined && /^\s/.test(line) && line.trim() !== "") current.push(line.trim());
    else if (current !== undefined) {
      items.push(current.join(" "));
      current = undefined;
    }
  }
  if (current !== undefined) items.push(current.join(" "));
  return items;
}

/**
 * The answered questions of a Decisions section, in order: each list item that gives an **Answer:** or links to the chat.
 * The title is the item's leading bold words, without their last full stop.
 */
export function decisionsIn(markdown: string): Decision[] {
  return listItems(markdown).flatMap(item => {
    const places = chatPlacesIn(item);
    if (places.length === 0 && !item.includes("**Answer:**")) return [];
    const plain = withoutChatLinks(item).trim();
    const bold = leadingBold(plain);
    const title = bold === undefined ? plain.slice(0, 60) : bold.title.endsWith(".") ? bold.title.slice(0, -1) : bold.title;
    return [{ title, text: bold?.rest ?? plain, ...places.length === 0 ? {} : { place: places.at(-1)! } }];
  });
}

export async function planDecisions(root: string, slug: string): Promise<Decision[]> {
  if (!isPlanKey(slug)) return [];
  const text = await readProjectFile(root, planFile(root, slug)).catch(() => undefined);
  if (!text) return [];
  const { planBlocks } = await import("../plans/contract-names.ts");
  const answers: Decision[] = [];
  let inDecisions = false;
  for (const block of planBlocks(text.replace(/\r\n?/g, "\n"))) {
    if (block.kind === "heading" && block.level <= 2) {
      if (inDecisions || block.title === "Entrypoints") break;
      inDecisions = block.level === 2 && block.title === "Decisions";
    } else if (inDecisions && block.kind === "text" && !block.folded) {
      answers.push(...decisionsIn(block.text));
    }
  }
  return answers;
}
