/**
 * Which characters of a C source are comments, literal contents and preprocessor lines, as every C dialect gcc and clang
 * lex reads them alike. Dialects disagree on what decides a comment: GNU C reads raw strings (`R"x(...)x"`), ISO C
 * before C23 reads trigraphs (`??/` is a backslash), and C23 reads a quote inside a number as a digit separator
 * (`1'000`) where C before it reads a character constant. The gates can't tell which dialect a build compiles, so the
 * source is read once as each of ISO C17, GNU C17, ISO C23 and GNU C23, and a comment counts only where all four read
 * the same one: a TRUSTED comment can't be forged in a literal one dialect sees, nor hidden in one. gcc's and clang's
 * versions also disagree on whether `$`, a character past ASCII or a universal character name goes on in an identifier
 * or a number; where a raw string or a C23 number turns on one, a reading stops, and no comment after it counts. It
 * imports nothing, since the committed trust gate carries it.
 */

/** A C dialect, by its `-std` name, and what it reads differently from the others. */
export type CDialect = { std: string; trigraphs: boolean; rawStrings: boolean; digitSeparators: boolean };

/**
 * Whose lexer a reading follows where gcc's, clang's and the standard's differ. gcc and clang splice a backslash that
 * spaces and tabs part from its newline, where the standard splices only a bare one, and clang takes a `\n\r` after the
 * backslash as one newline. clang takes `$`, `@` and a backtick in a raw string's delimiter, and gcc doesn't.
 */
export type CLexer = "iso" | "gcc" | "clang";

/** ISO C17, GNU C17, ISO C23 and GNU C23, as gcc and clang read them. */
export const cDialects: CDialect[] = [
  { std: "c17", trigraphs: true, rawStrings: false, digitSeparators: false },
  { std: "gnu17", trigraphs: false, rawStrings: true, digitSeparators: false },
  { std: "c23", trigraphs: false, rawStrings: false, digitSeparators: true },
  { std: "gnu23", trigraphs: false, rawStrings: true, digitSeparators: true },
];

/** In a reading's `blanks`, the bit that says the code blanks a character, and the bit that says the uncommented text does. */
const blankCode = 1;
const blankComment = 2;

/** One dialect's reading: per UTF-16 code unit, which texts blank it (`blankCode`, `blankComment`); and each line comment, from its first slash to the newline that ends it, in the order they start. */
export type CReading = { blanks: Uint8Array; comments: { start: number; end: number }[] };

const trigraphs: Record<string, string> = { "=": "#", "/": "\\", "'": "^", "(": "[", ")": "]", "!": "|", "<": "{", ">": "}", "-": "~" };
const identifierChar = (char: string | undefined) => char !== undefined && /[A-Za-z0-9_]/.test(char);

/**
 * Whether gcc and clang may differ, by version and dialect, on whether `char` (with `next` after it) goes on in an
 * identifier or a number: `$`, a character past ASCII, or the backslash of a universal character name.
 */
const unsettledChar = (char: string | undefined, next: string | undefined) => char !== undefined && (char === "$" || char > "\x7f" || (char === "\\" && next !== undefined && "uUN".includes(next)));

/** How many characters the newline at `index` of `text` takes: `\r\n` two, a lone `\r` or `\n` one, anything else none. */
const newlineWidth = (text: string, index: number) => text[index] === "\r" ? (text[index + 1] === "\n" ? 2 : 1) : text[index] === "\n" ? 1 : 0;

/**
 * `text` after translation phases 1 and 2 as `dialect` performs them with `lexer`'s line splices: each trigraph one
 * character where the dialect reads trigraphs, each newline (`\r\n`, `\r` or `\n`) one `\n`, and each backslash before
 * a newline gone with the newline. `at[k]` is where logical character k starts in `text`, and `at[chars.length]` is the
 * text's length.
 */
function logicalChars(text: string, dialect: CDialect, lexer: CLexer): { chars: string; at: Uint32Array } {
  // The logical text is the text's own runs between what phases 1 and 2 replace, so it takes no more than one copy.
  const runs: string[] = [];
  let copied = 0;
  const replace = (from: number, to: number, by: string) => {
    runs.push(text.slice(copied, from), by);
    copied = to;
  };
  const at = new Uint32Array(text.length + 1);
  let count = 0;
  let index = 0;
  while (index < text.length) {
    const replaced = dialect.trigraphs && text.startsWith("??", index) ? trigraphs[text[index + 2] ?? ""] : undefined;
    const char = replaced ?? text[index]!;
    const width = replaced === undefined ? 1 : 3;
    if (char === "\\") {
      let after = index + width;
      if (lexer !== "iso") while (text[after] === " " || text[after] === "\t" || text[after] === "\v" || text[after] === "\f") after++;
      const newline = lexer === "clang" && text[after] === "\n" && text[after + 1] === "\r" ? 2 : newlineWidth(text, after);
      if (newline > 0) {
        replace(index, after + newline, "");
        index = after + newline;
        continue;
      }
    }
    at[count++] = index;
    const newline = newlineWidth(text, index);
    if (replaced !== undefined) replace(index, index + width, replaced);
    else if (newline > 0 && text[index] !== "\n") replace(index, index + newline, "\n");
    index += newline || width;
  }
  runs.push(text.slice(copied));
  at[count] = text.length;
  return { chars: runs.join(""), at: at.subarray(0, count + 1) };
}

/**
 * Where the delimiter of a raw string whose opening quote ends at `open` ends, as `lexer` reads it in `text` as written:
 * at the `(` after up to 16 characters the lexer takes in a delimiter (printable ASCII but space, `(`, `)` and a
 * backslash, and for gcc but `$`, `@` and a backtick), or undefined when no `(` follows them.
 */
function rawDelimiterEnd(text: string, open: number, lexer: CLexer): number | undefined {
  let end = open;
  while (end - open < 16 && end < text.length && text[end]! > " " && text[end]! < "\x7f" && !"()\\".includes(text[end]!) && (lexer === "clang" || !"$@`".includes(text[end]!))) end++;
  return text[end] === "(" ? end : undefined;
}

/**
 * `text` as `dialect` lexes it, with `lexer`'s line splices and raw-string delimiters. A
 * preprocessor line (a `#`, or its digraph `%:`, first on its logical line, block comments aside) is blanked in the code
 * to the newline that ends it, and its comments are neither recorded nor blanked in the uncommented text, as the gates
 * have always read it.
 */
export function readC(text: string, dialect: CDialect, lexer: CLexer): CReading {
  const blanks = new Uint8Array(text.length);
  const comments: { start: number; end: number }[] = [];
  const { chars, at } = logicalChars(text, dialect, lexer);
  const blank = (from: number, to: number, isComment: boolean) => {
    for (let index = from; index < to; index++) {
      if (text[index] === "\n" || text[index] === "\r") continue;
      blanks[index]! |= isComment ? blankCode | blankComment : blankCode;
    }
  };
  // Where the contents of a literal that opened just before `k` on `quote` end, at its closing quote, or at the newline
  // (or the text's end) where no quote closes it; and where the literal ends. A backslash escapes the next character.
  const closeQuote = (k: number, quote: string): { contents: number; end: number } => {
    while (k < chars.length && chars[k] !== "\n") {
      if (chars[k] === "\\") k += 2;
      else if (chars[k] === quote) return { contents: k, end: k + 1 };
      else k++;
    }
    const end = Math.min(k, chars.length);
    return { contents: end, end };
  };
  // Whether gcc and clang may differ on whether an identifier ends before logical character k: after an unsettled
  // character, or after a universal character name (`\u00e9`, `\U000000e9`, or `\N{...}` and `\u{...}` closing on `}`).
  const unsettledBefore = (k: number) => unsettledChar(chars[k - 1], chars[k]) || chars[k - 1] === "}" || /\\(?:u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})$/.test(chars.slice(Math.max(0, k - 10), k));
  let k = 0;
  let lineStart = true;
  let directive = -1;
  const endDirective = (end: number) => {
    if (directive >= 0) blank(at[directive]!, end, false);
    directive = -1;
  };
  while (k < chars.length) {
    const char = chars[k]!;
    const next = chars[k + 1];
    if (char === "\n") {
      endDirective(at[k]!);
      lineStart = true;
      k++;
      continue;
    }
    if (char === " " || char === "\t" || char === "\r" || char === "\v" || char === "\f") {
      k++;
      continue;
    }
    if (char === "/" && next === "/") {
      let end = k;
      while (end < chars.length && chars[end] !== "\n") end++;
      if (directive < 0) {
        comments.push({ start: at[k]!, end: at[end]! });
        blank(at[k]!, at[end]!, true);
      }
      k = end;
      continue;
    }
    if (char === "/" && next === "*") {
      let end = k + 2;
      while (end < chars.length && !(chars[end] === "*" && chars[end + 1] === "/")) end++;
      end = Math.min(end + 2, chars.length);
      if (directive < 0) blank(at[k]!, at[end]!, true);
      k = end;
      continue; // a block comment is white space: a # after it still opens a preprocessor line
    }
    if (lineStart && (char === "#" || (char === "%" && next === ":"))) {
      directive = k;
      lineStart = false;
      k += char === "#" ? 1 : 2;
      continue;
    }
    lineStart = false;
    // Where whether a raw string or a number starts turns on a character gcc and clang may differ on, the reading stops:
    // it records no comment and blanks nothing from there on, so the readings agree on none.
    const rawPrefix = dialect.rawStrings ? /^(?:u8|u|U|L)?R"/.exec(chars.slice(k, k + 4)) : null;
    if ((rawPrefix !== null || (dialect.digitSeparators && /[0-9]/.test(char))) && unsettledBefore(k)) return { blanks, comments };
    const raw = rawPrefix !== null && !identifierChar(chars[k - 1]) ? rawPrefix : null;
    if (raw !== null) {
      // A raw string undoes phases 1 and 2: its delimiter, and the first `)delimiter"` that ends it, are read in the text
      // as written. gcc and clang both read one whose delimiter they refuse up to the next quote.
      const open = at[k + raw[0].length - 1]! + 1;
      const delimiterEnd = rawDelimiterEnd(text, open, lexer);
      const close = delimiterEnd === undefined ? "\"" : `)${text.slice(open, delimiterEnd)}"`;
      const closing = text.indexOf(close, delimiterEnd ?? open);
      const end = closing < 0 ? text.length : closing + close.length;
      blank(open, closing < 0 ? end : end - 1, false);
      while (k < chars.length && at[k]! < end) k++;
      continue;
    }
    if (char === "\"" || char === "'") {
      const { contents, end } = closeQuote(k + 1, char);
      blank(at[k + 1]!, at[contents]!, false);
      k = end;
      continue;
    }
    // A number: a digit outside an identifier, or a dot and a digit; in C23 a quote between its characters is a separator.
    if ((/[0-9]/.test(char) && !identifierChar(chars[k - 1])) || (char === "." && /[0-9]/.test(next ?? ""))) {
      k++;
      for (;;) {
        const c = chars[k];
        if (c === undefined) break;
        if (dialect.digitSeparators && unsettledChar(c, chars[k + 1])) return { blanks, comments };
        if (/[eEpP]/.test(c) && (chars[k + 1] === "+" || chars[k + 1] === "-")) k += 2;
        else if (/[0-9A-Za-z_.]/.test(c)) k++;
        else if (dialect.digitSeparators && c === "'" && identifierChar(chars[k + 1])) k += 2;
        else break;
      }
      continue;
    }
    k++;
  }
  endDirective(text.length);
  return { blanks, comments };
}

/** The comments of `agreed` that `reading` records too, from the same slash to the same newline; both lists in the order they start. */
function agreedComments(agreed: { start: number; end: number }[], reading: { start: number; end: number }[]): { start: number; end: number }[] {
  let next = 0;
  return agreed.filter(({ start, end }) => {
    while (next < reading.length && reading[next]!.start < start) next++;
    return next < reading.length && reading[next]!.start === start && reading[next]!.end === end;
  });
}

/** `text` with each UTF-16 code unit whose `blanks` have `bit` blanked to a space, run by run. */
export function blankedText(text: string, blanks: Uint8Array, bit: number): string {
  const runs: string[] = [];
  let index = 0;
  while (index < text.length) {
    const blanked = (blanks[index]! & bit) !== 0;
    let end = index + 1;
    while (end < text.length && ((blanks[end]! & bit) !== 0) === blanked) end++;
    runs.push(blanked ? " ".repeat(end - index) : text.slice(index, end));
    index = end;
  }
  return runs.join("");
}

/**
 * `text` with comments and literal contents blanked to spaces (newlines kept) and C's preprocessor lines blanked too;
 * the same with only the comments blanked; and its line comments, each with the 1-based line it starts on (`\r\n`, `\r`
 * and `\n` each end a line). Each dialect is read three times, with gcc's lexer, clang's and the standard's bare line
 * splices. A character is blanked only where every reading blanks it, and a line comment counts only where every
 * reading reads it from the same slash to the same newline.
 */
export function maskC(text: string): { code: string; uncommented: string; comments: { line: number; text: string }[] } {
  // The readings are agreed one at a time, so only the one being read is held beside what they agree on so far: a byte
  // per UTF-16 code unit, however many dialects there are.
  const blanks = new Uint8Array(text.length).fill(blankCode | blankComment);
  let agreed: { start: number; end: number }[] | undefined;
  for (const dialect of cDialects) {
    for (const lexer of ["iso", "gcc", "clang"] as const) {
      const reading = readC(text, dialect, lexer);
      for (let index = 0; index < text.length; index++) blanks[index]! &= reading.blanks[index]!;
      agreed = agreed === undefined ? reading.comments : agreedComments(agreed, reading.comments);
    }
  }
  const code = blankedText(text, blanks, blankCode);
  const uncommented = blankedText(text, blanks, blankComment);
  let line = 1;
  let counted = 0;
  const comments = agreed!.map(({ start, end }) => {
    for (; counted < start; counted++) if (text[counted] === "\r" || (text[counted] === "\n" && text[counted - 1] !== "\r")) line++;
    return { line, text: text.slice(start, end) };
  });
  return { code, uncommented, comments };
}
