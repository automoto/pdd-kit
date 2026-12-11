import { commandAction, continuationRefused, insertionVerdict, optionsEndAfter, parameterLength, pathOperand, shellQuoteWord } from "./shell-line-rules.ts";
import { shQuote } from "./shell-words.ts";

/**
 * Shell lines built from a template, where every value is one sh word with its exact characters. `sh` quotes each
 * string it is given with the proved `shQuote`, so no value becomes syntax, a glob, a split or an expansion. Text that
 * `sh`, `sh.raw` or `sh.path` built is inserted as it is, never quoted twice.
 *
 * `sh` reads the template as a POSIX shell does, as far as quoting goes, so a value only ever lands where the shell reads
 * a word: never inside quotes, a comment, backticks, an arithmetic or parameter expansion, or a here-document. What the
 * reader does with each character, where a value may land, the `--` rule and how `sh.path` and `shellQuote` write a
 * word are the proved rules of shell-line-rules.ts; the reader's frames and the template stay here.
 */

const shellTextBrand: unique symbol = Symbol("shell text");
const shellArgumentBrand: unique symbol = Symbol("shell argument");

/**
 * Where a word went into shell text: its offset, the value as given (for messages), and whether it starts with a `-`
 * that a program would read as an option if the word started there.
 */
type Insertion = { readonly at: number; readonly shown: string; readonly dash: boolean };

/** Shell text that `sh`, `sh.raw` or `sh.path` built. Another `sh` template inserts it as it is. */
export interface ShellText {
  readonly [shellTextBrand]: true;
  readonly text: string;
  /** Where each word was inserted, so a template that inserts this text checks each one again where it lands. */
  readonly insertions: readonly Insertion[];
  toString(): string;
}

/** A value that starts with `-` on purpose, such as a flag, which `sh` quotes but doesn't refuse. */
interface ShellArgument {
  readonly [shellArgumentBrand]: true;
  readonly value: string;
}

type ShellWord = string | ShellText | ShellArgument;

/**
 * Where the shell reader is. A command frame is the top level or the inside of `$(…)` or `(…)`, where the shell reads
 * words. Of the word it is reading, it keeps whether the word has started, its unquoted text (to tell a `--` word),
 * whether any of it was quoted, whether it is a redirection's operand, and how many literal characters it holds since
 * its last expansion: a parameter, a command substitution or a glob can be empty or split the word, so only literal
 * characters after the last one keep a value from starting a word. Of the simple command, it keeps whether a `--` word
 * ended its options.
 */
type CommandFrame = {
  kind: "command"; nested: boolean; started: boolean; word: string; quoted: boolean; literal: number; redirect: boolean; optionsEnded: boolean;
};
type Frame =
  | CommandFrame
  | { kind: "single" | "double"; owner: CommandFrame }
  | { kind: "backtick" | "comment" | "parameter" | "escape" }
  | { kind: "arithmetic"; depth: number };

/** A POSIX shell's reading of quotes, comments and expansions, fed the line's text piece by piece. */
class ShellReader {
  private readonly frames: Frame[] = [this.command(false)];
  /** Where the text after the last lone `$` starts: a quote there would make it bash's `$'…'` or `$"…"`. */
  private afterLoneDollar = -1;

  private command(nested: boolean): CommandFrame {
    return { kind: "command", nested, started: false, word: "", quoted: false, literal: 0, redirect: false, optionsEnded: false };
  }

  private get current(): Frame {
    return this.frames[this.frames.length - 1]!;
  }

  /** The command frame where the next character would be read as part of a word, or undefined inside quotes and the like. */
  wordFrame(): CommandFrame | undefined {
    return this.current.kind === "command" ? this.current : undefined;
  }

  /** Whether every quote, expansion, comment and escape the text opened is closed. */
  balanced(): boolean {
    return this.frames.length === 1;
  }

  private endWord(frame: CommandFrame) {
    if (!frame.started) return;
    frame.optionsEnded = optionsEndAfter(frame.word, frame.quoted, frame.redirect, frame.optionsEnded);
    Object.assign(frame, { started: false, word: "", quoted: false, literal: 0, redirect: false });
  }

  private endCommand(frame: CommandFrame) {
    this.endWord(frame);
    frame.redirect = false;
    frame.optionsEnded = false;
  }

  /** Reads the expansion `$…` at `text[i]`, opening `$(`, `$((` or `${`; returns how many characters it read. */
  private expansion(text: string, i: number): number {
    if (text[i + 1] === "(" && text[i + 2] === "(") {
      this.frames.push({ kind: "arithmetic", depth: 2 });
      return 3;
    }
    if (text[i + 1] === "(") {
      this.frames.push(this.command(true));
      return 2;
    }
    if (text[i + 1] === "{") {
      this.frames.push({ kind: "parameter" });
      return 2;
    }
    const length = parameterLength(text, i);
    if (length === 1) this.afterLoneDollar = i + 1;
    return length;
  }

  /** Checks that a word inserted at `at`, as `insertion` says, lands where the shell reads a word. */
  private check(insertion: Insertion, at: number): void {
    const frame = this.wordFrame();
    const verdict = insertionVerdict(frame !== undefined, this.afterLoneDollar === at, insertion.dash, frame?.literal ?? 0, frame?.optionsEnded ?? false, frame?.redirect ?? false);
    if (verdict === "not-a-word") {
      throw new Error(`sh puts a value only where the shell reads a word, never inside quotes, a comment, backticks, an arithmetic or parameter expansion, or right after a lone $: ${JSON.stringify(insertion.shown)}`);
    }
    if (verdict === "option") {
      throw new Error(`The value ${JSON.stringify(insertion.shown)} starts with "-", so a program would read it as an option. Put it after a "--" word, pass a path through sh.path, or mark a flag with sh.arg.`);
    }
  }

  /**
   * Reads the whole of `text`, so an operator split across two inserted pieces, such as `<` and `<`, is read as one, and
   * checks each insertion, in offset order, where the reader stands when it reaches it.
   */
  read(text: string, insertions: readonly Insertion[] = []): void {
    let next = 0;
    for (let i = 0; ;) {
      while (next < insertions.length && insertions[next]!.at <= i) this.check(insertions[next]!, insertions[next++]!.at);
      if (i >= text.length) return;
      const c = text[i]!;
      const frame = this.current;
      // The shell removes a backslash before a newline before it reads words, outside single quotes and comments, so
      // `$` or `<` before one joins what follows it: sh doesn't build them.
      if (continuationRefused(c, text[i + 1] ?? "", frame.kind)) {
        throw new Error("sh doesn't build line continuations: the shell removes a backslash before a newline before it reads words, so what follows joins what came before. Write the line whole, or end it and start another.");
      }
      switch (frame.kind) {
        case "escape":
          this.frames.pop();
          i++;
          break;
        case "single":
          if (c === "'") this.frames.pop();
          else frame.owner.literal++;
          i++;
          break;
        case "double":
          if (c === "\"") this.frames.pop();
          else if (c === "$") {
            frame.owner.literal = 0;
            i += this.expansion(text, i);
            break;
          } else if (c === "`") {
            frame.owner.literal = 0;
            this.frames.push({ kind: "backtick" });
          } else {
            frame.owner.literal++;
            if (c === "\\") this.frames.push({ kind: "escape" });
          }
          i++;
          break;
        case "backtick":
          if (c === "\\") this.frames.push({ kind: "escape" });
          else if (c === "`") this.frames.pop();
          i++;
          break;
        case "comment":
          if (c === "\n") this.frames.pop();
          else i++;
          break;
        case "arithmetic":
          if (c === "(") frame.depth++;
          else if (c === ")" && --frame.depth === 0) this.frames.pop();
          i++;
          break;
        case "parameter":
          if (c === "}") this.frames.pop();
          else if (c === "\\") this.frames.push({ kind: "escape" });
          else if (c === "'" || c === "\"") this.frames.push({ kind: c === "'" ? "single" : "double", owner: this.command(true) });
          else if (c === "$") {
            i += this.expansion(text, i);
            break;
          }
          i++;
          break;
        case "command":
          i += this.readCommand(frame, text, i);
          break;
      }
    }
  }

  /** Reads one character, or one operator or expansion, at `text[i]` in a command frame; returns how many it read. */
  private readCommand(frame: CommandFrame, text: string, i: number): number {
    const c = text[i]!;
    const action = commandAction(c, text[i + 1] ?? "", frame.started);
    switch (action) {
      case "single-quote":
      case "double-quote":
        Object.assign(frame, { started: true, quoted: true });
        this.frames.push({ kind: action === "single-quote" ? "single" : "double", owner: frame });
        break;
      case "escape":
        // A backslash makes the character after it literal.
        Object.assign(frame, { started: true, word: `${frame.word}\\`, literal: frame.literal + 1 });
        this.frames.push({ kind: "escape" });
        break;
      case "backtick":
        Object.assign(frame, { started: true, literal: 0 });
        this.frames.push({ kind: "backtick" });
        break;
      case "expansion":
        Object.assign(frame, { started: true, word: `${frame.word}$`, literal: 0 });
        return this.expansion(text, i);
      case "comment":
        this.frames.push({ kind: "comment" });
        break;
      case "word-end":
        this.endWord(frame);
        break;
      case "command-end":
        this.endCommand(frame);
        break;
      case "subshell":
        this.endCommand(frame);
        this.frames.push(this.command(true));
        break;
      case "subshell-end":
        this.endCommand(frame);
        if (frame.nested) this.frames.pop();
        break;
      case "here-document":
        throw new Error("sh doesn't build here-documents: a value in one would be read as the document's text, not as a word. Pass the text through a file or printf '%s' instead.");
      case "redirection":
      case "redirection-pair":
        // A redirection: the word after it is its operand, never an option or a `--`. `>&`, `<&`, `>>`, `>|` and `<>` are one operator.
        this.endWord(frame);
        frame.redirect = true;
        return action === "redirection-pair" ? 2 : 1;
      case "glob":
        // A glob or a tilde can expand to a name that starts with `-`, as a parameter can.
        Object.assign(frame, { started: true, word: frame.word + c, literal: 0 });
        break;
      default:
        Object.assign(frame, { started: true, word: frame.word + c, literal: frame.literal + 1 });
    }
    return 1;
  }
}

const shellText = (text: string, insertions: readonly Insertion[] = []): ShellText =>
  Object.freeze({ [shellTextBrand]: true as const, text, insertions: Object.freeze([...insertions]), toString: () => text });

const isShellText = (value: unknown): value is ShellText => typeof value === "object" && value !== null && shellTextBrand in value;
const isShellArgument = (value: unknown): value is ShellArgument => typeof value === "object" && value !== null && shellArgumentBrand in value;

/** Reads `text` whole, checking each insertion where it lands, and requires it to close everything it opens. */
function checked(text: string, insertions: readonly Insertion[]): ShellText {
  const reader = new ShellReader();
  reader.read(text, insertions);
  if (!reader.balanced()) throw new Error(`Shell text must close every quote, expansion, comment and escape it opens: ${JSON.stringify(text)}`);
  return shellText(text, insertions);
}

/**
 * A shell line from a template. Each interpolated string becomes one quoted sh word, and each array one word per item,
 * separated by spaces. A value that `sh`, `sh.raw` or `sh.path` built goes in as it is. The whole line is then read as a
 * POSIX shell reads it, so every word inserted, here or in text built before, lands where the shell reads a word, and
 * the line must close every quote and expansion it opens. A string that starts with `-` is refused where it would start
 * a word, since a program would read it as an option, unless a `--` word came before it in the same command. A word
 * starts again after an expansion or a glob, which can be empty or split it, and a redirection's operand is never a `--`.
 */
export function sh(strings: TemplateStringsArray, ...values: readonly (ShellWord | readonly ShellWord[])[]): ShellText {
  let text = strings[0]!;
  const insertions: Insertion[] = [];
  values.forEach((value, index) => {
    const items: readonly ShellWord[] = Array.isArray(value) ? value : [value as ShellWord];
    items.forEach((item, at) => {
      if (at > 0) text += " ";
      if (isShellText(item)) {
        insertions.push({ at: text.length, shown: item.text, dash: false }, ...item.insertions.map(inner => ({ ...inner, at: inner.at + text.length })));
        text += item.text;
      } else {
        const word = isShellArgument(item) ? item.value : item;
        insertions.push({ at: text.length, shown: word, dash: !isShellArgument(item) && word.startsWith("-") });
        text += shQuote(word);
      }
    });
    text += strings[index + 1]!;
  });
  return checked(text, insertions.sort((a, b) => a.at - b.at));
}

/** Shell syntax inserted as it is. It takes a literal only, which the shell-lines class guard checks at each call. */
sh.raw = (literal: string): ShellText => checked(literal, []);

/** A path as an operand, quoted. A relative path that starts with `-` gets `./` before it, so no program reads it as an option. */
sh.path = (path: string): ShellText => shellText(shQuote(pathOperand(path)), [{ at: 0, shown: path, dash: false }]);

/** A value that starts with `-` on purpose, such as a flag a caller passes on. It's still quoted. */
sh.arg = (value: string): ShellArgument => Object.freeze({ [shellArgumentBrand]: true as const, value });

/** `word` for a POSIX shell: as it is when every character is plain, otherwise quoted by the proved `shQuote`. */
export const shellQuote = (word: string) => shellQuoteWord(word, shQuote(word));
