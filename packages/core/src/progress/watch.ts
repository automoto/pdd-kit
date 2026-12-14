/**
 * `pdd-kit tool progress watch`: the /pdd-status panel, full-screen in a terminal of its own, for a person to keep
 * beside any agent. It supplies the panel's host from a plain terminal: the alternate screen, raw keys, columns that
 * count as the terminal draws them, and the terminal palette `show` prints with.
 */
import { terminalStyle } from "./render.ts";
import { progressPanel, type PanelKey, type ProgressPanelHost } from "./view.ts";
import { missingTerminal, screenWindow, watchAction } from "./watch-rules.ts";

/** How long a lone Esc waits for the rest of an escape sequence before it counts as the Esc key, as terminal libraries wait. */
export const escapeWaitMs = 50;

const csi = /^\x1b\[[0-?]*[ -/]*[@-~]/;
const csiStart = /^\x1b\[[0-?]*[ -/]*$/;

/**
 * The keys in `input`, each a whole key as the terminal sent it, and the start of an escape sequence at its end, which
 * the next read may finish. Esc followed by another key is Alt with that key, and Esc Esc is Esc and then the second.
 */
export function splitKeys(input: string): { keys: string[]; rest: string } {
  const keys: string[] = [];
  let at = 0;
  while (at < input.length) {
    const point = String.fromCodePoint(input.codePointAt(at)!);
    if (point !== "\x1b") {
      keys.push(point);
      at += point.length;
      continue;
    }
    const tail = input.slice(at);
    const next = tail[1];
    if (next === undefined) return { keys, rest: tail };
    if (next === "[") {
      const sequence = csi.exec(tail)?.[0];
      if (sequence === undefined && csiStart.test(tail)) return { keys, rest: tail };
      keys.push(sequence ?? "\x1b[");
      at += sequence?.length ?? 2;
    } else if (next === "O") {
      if (tail.length < 3) return { keys, rest: tail };
      const third = String.fromCodePoint(tail.codePointAt(2)!);
      keys.push(`\x1bO${third}`);
      at += 2 + third.length;
    } else if (next === "\x1b") {
      keys.push("\x1b");
      at += 1;
    } else {
      const alt = String.fromCodePoint(tail.codePointAt(1)!);
      keys.push(`\x1b${alt}`);
      at += 1 + alt.length;
    }
  }
  return { keys, rest: "" };
}

/** The key that what is left of a read stands for once no more of it came in time: a lone Esc is the Esc key, the rest nothing. */
export const unfinishedKeys = (rest: string): string[] => rest === "\x1b" ? ["\x1b"] : [];

/** Which of the panel's keys a key from `splitKeys` is: the arrows, Enter, Page Up and Page Down. */
export function panelKeyOf(key: string): PanelKey | undefined {
  const action = watchAction(key);
  return action === "close" || action === "interrupt" || action === "other" ? undefined : action;
}

/** Whether a key closes the panel, or in a preview goes back to the list: Esc, or q. */
export const closesPanel = (key: string): boolean => watchAction(key) === "close";

/** Ctrl-C, which raw mode hands over as a key instead of a signal: it closes the panel from anywhere. */
export { interruptKey } from "./watch-rules.ts";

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
  if (/\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u.test(grapheme)) return 2;
  return wideRanges.some(([low, high]) => first >= low && first <= high) ? 2 : 1;
}

/** `text` without its colour and other escape sequences. */
export const withoutAnsi = (text: string): string => text.replace(ansi, "");

/**
 * How many columns `text` takes in a terminal. Escape sequences take none. The panel's own marks, box lines and bar
 * cells take one, as they do outside East Asian locales, and East Asian wide characters and emoji take two.
 */
export function columnsOf(text: string): number {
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
 * The lines that fit `rows`: all of them when they fit; else the box's top and bottom edges, the keys in the bottom
 * one, and as much of what lies between as fits, scrolled so the row the pointer is on stays in view.
 */
export function screenLines(lines: readonly string[], rows: number, ascii: boolean): string[] {
  if (!Number.isSafeInteger(rows)) return [];
  const pointer = ascii ? "| > " : "│ ▸ ";
  const at = lines.slice(1, -1).findIndex(line => withoutAnsi(line).startsWith(pointer));
  const { framed, start, end } = screenWindow(lines.length, rows, at);
  const visible = lines.slice(start, end);
  return framed ? [lines[0]!, ...visible, lines.at(-1)!] : visible;
}

/** The terminal a person reads the panel in: its keys come in on `input`. */
export interface WatchInput extends NodeJS.ReadableStream {
  isTTY?: boolean;
  isRaw?: boolean;
  setRawMode?(mode: boolean): unknown;
}

/** The terminal the panel is drawn on, which says how many columns and rows it has and emits resize when that changes. */
export interface WatchOutput extends NodeJS.WritableStream {
  isTTY?: boolean;
  columns?: number;
  rows?: number;
}

/** Why the panel can't open on `input` and `output`, or undefined when both are a terminal. */
export function watchRefusal(input: { isTTY?: boolean }, output: { isTTY?: boolean }): string | undefined {
  const missing = missingTerminal(input.isTTY === true, output.isTTY === true);
  if (missing === "") return undefined;
  return `pdd-kit tool progress watch needs a terminal to draw in and read keys from, and its ${missing}: run pdd-kit tool progress show --format checklist instead.`;
}

const enter = "\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[2J";
const leave = "\x1b[?2026l\x1b[0m\x1b[?7h\x1b[?25h\x1b[?1049l";

/**
 * Shows the progress panel of the project `cwd` is in on the terminal, until the person closes it with q, Esc at the
 * list or Ctrl-C, `signal` aborts, or the terminal goes away. It draws on the alternate screen with the cursor hidden
 * and reads keys in raw mode, and puts each back as it was on every way out. Resolves 0 when closed, and 1 when the
 * output failed; rejects, after putting the terminal back, when the panel threw.
 */
export async function watchPanel(cwd: string, input: WatchInput, output: WatchOutput, signal: AbortSignal, env: Readonly<Record<string, string | undefined>> = process.env): Promise<number> {
  if (signal.aborted) return 0;
  const style = terminalStyle(env, true);
  const ascii = style.ascii === true;
  const wasRaw = input.isRaw === true;
  const rows = () => output.rows || 24;
  const columns = () => output.columns || 80;
  return await new Promise<number>((resolve, reject) => {
    let finished = false;
    let gone = false;
    let entered = false;
    let scheduled = false;
    let rest = "";
    let waiting: NodeJS.Timeout | undefined;
    const write = (text: string) => {
      if (!gone) output.write(text);
    };
    const restore = () => {
      try {
        if (entered) write(leave);
      } finally {
        input.setRawMode?.(wasRaw);
      }
    };
    const finish = (code: number, error?: unknown) => {
      if (finished) return;
      finished = true;
      clearTimeout(waiting);
      panel.dispose();
      input.off("data", received);
      input.off("end", ended);
      input.off("close", ended);
      input.off("error", inputFailed);
      output.off("resize", requestRender);
      output.off("error", failed);
      output.off("close", failed);
      signal.removeEventListener("abort", aborted);
      process.off("exit", restore);
      try {
        restore();
        input.pause();
      } catch (restoreError) {
        reject(error ?? restoreError);
        return;
      }
      if (error === undefined) resolve(code);
      else reject(error);
    };
    const draw = () => {
      scheduled = false;
      if (finished) return;
      try {
        const width = columns();
        const height = rows();
        const lines = screenLines(panel.render(width).map(line => fitColumns(line, width, ascii ? "..." : "…")), height, ascii);
        const drawn = lines.map((line, index) => `\x1b[${index + 1};1H\x1b[2K${line}`).join("");
        write(`\x1b[?2026h${drawn}${lines.length < height ? `\x1b[${lines.length + 1};1H\x1b[J` : ""}\x1b[?2026l`);
      } catch (error) {
        finish(1, error);
      }
    };
    function requestRender() {
      if (scheduled || finished) return;
      scheduled = true;
      setImmediate(draw);
    }
    const press = (keys: readonly string[]) => {
      for (const key of keys) {
        if (finished) return;
        if (watchAction(key) === "interrupt") finish(0);
        else panel.handleInput(key);
      }
    };
    function received(chunk: string | Buffer) {
      clearTimeout(waiting);
      try {
        const split = splitKeys(rest + chunk.toString());
        rest = split.rest;
        press(split.keys);
        if (rest !== "" && !finished) {
          waiting = setTimeout(() => {
            const left = rest;
            rest = "";
            try {
              press(unfinishedKeys(left));
            } catch (error) {
              finish(1, error);
            }
          }, escapeWaitMs);
        }
      } catch (error) {
        finish(1, error);
      }
    }
    function ended() {
      finish(0);
    }
    function inputFailed(error: Error) {
      finish(1, error);
    }
    function failed() {
      gone = true;
      finish(1);
    }
    function aborted() {
      finish(0);
    }
    const host: ProgressPanelHost = {
      requestRender,
      close: () => finish(0),
      isClose: closesPanel,
      keyOf: panelKeyOf,
      measure: columnsOf,
      fit: (text, width) => fitColumns(text, width, ascii ? "..." : "…"),
      ...style.paint === undefined ? {} : { paint: style.paint },
      rows,
      ascii,
    };
    const panel = progressPanel(cwd, host);
    process.once("exit", restore);
    signal.addEventListener("abort", aborted, { once: true });
    output.on("error", failed);
    output.on("close", failed);
    output.on("resize", requestRender);
    input.on("end", ended);
    input.on("close", ended);
    input.on("error", inputFailed);
    try {
      input.setRawMode?.(true);
      input.setEncoding("utf8");
      entered = true;
      write(enter);
      if (finished) return;
      input.on("data", received);
      input.resume();
      requestRender();
    } catch (error) {
      finish(1, error);
    }
  });
}
