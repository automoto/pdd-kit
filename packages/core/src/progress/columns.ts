const ansi = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const graphemes = new Intl.Segmenter();

/** East Asian wide and fullwidth characters, which a terminal draws two columns wide. */
const wideRanges: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f], [0x2329, 0x232a], [0x2e80, 0x303e], [0x3041, 0x33ff], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xa000, 0xa4cf],
  [0xa960, 0xa97f], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe10, 0xfe19], [0xfe30, 0xfe6f], [0xff00, 0xff60], [0xffe0, 0xffe6],
  [0x20000, 0x2fffd], [0x30000, 0x3fffd],
];

/** How many columns a terminal gives one grapheme: none for a control or a lone mark, two for a wide one or an emoji. */
function graphemeColumns(grapheme: string): number {
  const first = grapheme.codePointAt(0)!;
  if (first < 0x20 || (first >= 0x7f && first < 0xa0) || /^[\p{Mn}\p{Me}\p{Cf}]/u.test(grapheme)) return 0;
  if (/\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|[0-9#*]\uFE0F?\u20E3/u.test(grapheme)) return 2;
  return wideRanges.some(([low, high]) => first >= low && first <= high) ? 2 : 1;
}

/** `text` without its colour and other escape sequences. */
export const withoutAnsi = (text: string): string => text.replace(ansi, "");

/**
 * How many columns `text` takes in a terminal. Escape sequences take none. The panel's own marks, box lines and bar
 * cells take one, as they do outside East Asian locales, and East Asian wide characters and emoji take two.
 */
export function columnsOf(text: string): number {
  if (/^[\x20-\x7e]*$/.test(text)) return text.length;
  let columns = 0;
  for (const { segment } of graphemes.segment(withoutAnsi(text))) columns += graphemeColumns(segment);
  return columns;
}

/**
 * `text` cut to `width` columns, ending in `ellipsis` when cut. Its escape sequences are kept up to the cut, and a cut
 * text that had any ends by resetting them, so its colour never runs on past it.
 */
export function fitColumns(text: string, width: number, ellipsis = "…"): string {
  if (columnsOf(text) <= width) return text;
  const room = width - columnsOf(ellipsis);
  if (room < 0) return [...ellipsis].slice(0, Math.max(0, width)).join("");
  let fitted = "";
  let used = 0;
  let styled = false;
  let full = false;
  const take = (plain: string) => {
    for (const { segment } of graphemes.segment(plain)) {
      if (full) return;
      const columns = graphemeColumns(segment);
      if (used + columns > room) {
        full = true;
        return;
      }
      fitted += segment;
      used += columns;
    }
  };
  let last = 0;
  for (const match of text.matchAll(ansi)) {
    take(text.slice(last, match.index));
    if (!full) {
      fitted += match[0];
      styled = true;
    }
    last = match.index + match[0].length;
  }
  take(text.slice(last));
  return `${fitted}${styled ? "\x1b[0m" : ""}${ellipsis}`;
}

/**
 * `text`, which holds no escape sequences, broken into pieces of at most `room` columns each, at grapheme boundaries,
 * so nothing is cut or dropped. A grapheme wider than `room` gets a piece of its own.
 */
export function splitColumns(text: string, room: number, measure = graphemeColumns): string[] {
  const pieces: string[] = [];
  let piece = "";
  let used = 0;
  for (const { segment } of graphemes.segment(text)) {
    const size = measure(segment);
    if (piece !== "" && used + size > room) {
      pieces.push(piece);
      piece = "";
      used = 0;
    }
    piece += segment;
    used += size;
  }
  pieces.push(piece);
  return pieces;
}

export function wrapText(text: string, columns: number, measure = columnsOf, overflow = "…"): string[] {
  const room = Math.max(1, columns);
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    let used = 0;
    for (const word of paragraph.split(" ")) {
      for (const piece of splitColumns(word, room, measure === columnsOf ? graphemeColumns : measure)) {
        const size = measure(piece);
        if (line !== "" && used + 1 + size > room) {
          lines.push(line);
          line = "";
          used = 0;
        }
        if (line !== "") {
          line += " ";
          used++;
        }
        line += size > room ? overflow : piece;
        used += size > room ? 1 : size;
      }
    }
    lines.push(line);
  }
  return lines;
}
