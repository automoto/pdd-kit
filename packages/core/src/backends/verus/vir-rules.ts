/**
 * The decisions of the VIR log reader, as plain functions of text with no regular expression, so each is proved as
 * written: where one top-level form of the log starts and ends, which tokens it holds and how deep each sits, what a
 * quoted string's escapes stand for, and how a path splits into its crate and segments. verus/vir.ts builds the log's
 * nodes from them and words their refusals.
 */

/** Whether `c` is a character Verus writes between the log's tokens: a space, a newline, a tab or a carriage return. */
//@ pure
export function isVirBlank(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isVirBlank(c)
  return c === " " || c === "\n" || c === "\t" || c === "\r";
}

/** Whether `c` ends an atom: a parenthesis, a quote, or a character JavaScript's `\s` matches. */
//@ pure
export function endsAtom(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === endsAtom(c)
  return c === "(" || c === ")" || c === "\"" || " \t\n\u000b\u000c\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}

/** Whether `c` is a control character, U+0000 to U+001F or U+007F to U+009F, which Verus never writes outside a string. */
//@ pure
export function isControl(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isControl(c)
  return "\u0000\u0001\u0002\u0003\u0004\u0005\u0006\u0007\u0008\u0009\u000a\u000b\u000c\u000d\u000e\u000f\u0010\u0011\u0012\u0013\u0014\u0015\u0016\u0017\u0018\u0019\u001a\u001b\u001c\u001d\u001e\u001f\u007f\u0080\u0081\u0082\u0083\u0084\u0085\u0086\u0087\u0088\u0089\u008a\u008b\u008c\u008d\u008e\u008f\u0090\u0091\u0092\u0093\u0094\u0095\u0096\u0097\u0098\u0099\u009a\u009b\u009c\u009d\u009e\u009f".indexOf(c) >= 0;
}

/** Whether `c` is printable ASCII, U+0020 to U+007E: the only characters Verus writes inside a string unescaped. */
//@ pure
export function isPrintable(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isPrintable(c)
  return c.length === 1 && " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~".indexOf(c) >= 0;
}

/** A position in a text, as `slice` counts it. */
export interface VirStop {
  at: number; //@ type nat
}

/** The position `at`. */
export function virStop(at: number): VirStop {
  //@ type at nat
  //@ ensures \result.at === at
  return { at };
}

/** Where an atom that starts at `start` ends: the first character from `start` on that ends an atom, or the text's end. */
export function atomEnd(text: string, start: number): VirStop {
  //@ type start nat
  //@ type end nat
  //@ requires start <= text.length
  //@ ensures start <= \result.at && \result.at <= text.length
  //@ ensures forall(p: nat, start <= p && p < \result.at ==> !endsAtom(text.slice(p, p + 1)))
  //@ ensures \result.at === text.length || endsAtom(text.slice(\result.at, \result.at + 1))
  let end = start;
  let found = false;
  while (!found && end < text.length) {
    //@ invariant start <= end && end <= text.length
    //@ invariant forall(p: nat, start <= p && p < end ==> !endsAtom(text.slice(p, p + 1)))
    //@ invariant found ==> endsAtom(text.slice(end, end + 1))
    //@ decreases text.length - end + (found ? 0 : 1)
    if (endsAtom(text.slice(end, end + 1))) found = true;
    else end = end + 1;
  }
  return virStop(end);
}

/** The first position from `start` to `end` that holds a control character, or `end` when none does. */
export function firstControl(text: string, start: number, end: number): VirStop {
  //@ type start nat
  //@ type end nat
  //@ type at nat
  //@ requires start <= end && end <= text.length
  //@ ensures start <= \result.at && \result.at <= end
  //@ ensures forall(p: nat, start <= p && p < \result.at ==> !isControl(text.slice(p, p + 1)))
  //@ ensures \result.at === end || isControl(text.slice(\result.at, \result.at + 1))
  let at = start;
  let found = false;
  while (!found && at < end) {
    //@ invariant start <= at && at <= end
    //@ invariant forall(p: nat, start <= p && p < at ==> !isControl(text.slice(p, p + 1)))
    //@ invariant found ==> isControl(text.slice(at, at + 1))
    //@ decreases end - at + (found ? 0 : 1)
    if (isControl(text.slice(at, at + 1))) found = true;
    else at = at + 1;
  }
  return virStop(at);
}

/**
 * Where reading the quoted string whose text starts at `at` stops, as Verus's printer writes a string: at the first
 * quote no backslash escapes, at the first character no backslash escapes that isn't printable ASCII, or at the text's
 * end. A backslash escapes the character after it, unless a backslash escapes the backslash; `escaped` says whether one
 * escapes the character at `at`.
 */
//@ pure
export function stringStop(text: string, at: number, escaped: boolean): number {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return text.length;
  const c = text.slice(at, at + 1);
  if (!escaped && (c === "\"" || !isPrintable(c))) return at;
  return stringStop(text, at + 1, c === "\\" && !escaped);
}

/**
 * How the quoted string that opens at `open` reads: `close` is where reading stopped, as `stringStop` says; `closed`
 * whether it stopped at a quote, and `printable` whether it stopped anywhere but at a character that isn't printable.
 */
export interface VirStringScan {
  close: number; //@ type nat
  closed: boolean;
  printable: boolean;
}

/** The scan of the string whose quote is at `open`. */
export function scanVirString(text: string, open: number): VirStringScan {
  //@ type open nat
  //@ type at nat
  //@ requires open < text.length && text.slice(open, open + 1) === "\""
  // Reading a string stops at the first quote no backslash escapes, at the first character no backslash escapes that isn't printable ASCII, or at the text's end, and says which of the three it stopped at.
  //@ ensures \result.close === stringStop(text, open + 1, false)
  //@ ensures \result.closed <==> (\result.close < text.length && text.slice(\result.close, \result.close + 1) === "\"")
  //@ ensures \result.printable <==> (\result.close === text.length || isPrintable(text.slice(\result.close, \result.close + 1)))
  let backslash = false;
  let stop = false;
  let at = open + 1;
  while (!stop && at < text.length) {
    //@ invariant open < at && at <= text.length
    //@ invariant !stop ==> stringStop(text, open + 1, false) === stringStop(text, at, backslash)
    //@ invariant stop ==> stringStop(text, open + 1, false) === at && at < text.length
    //@ decreases text.length - at + (stop ? 0 : 1)
    const c = text.slice(at, at + 1);
    if (!backslash && (c === "\"" || !isPrintable(c))) stop = true;
    else {
      backslash = c === "\\" && !backslash;
      at = at + 1;
    }
  }
  const last = text.slice(at, at + 1);
  return { close: at, closed: at < text.length && last === "\"", printable: at === text.length || isPrintable(last) };
}

/**
 * The value of a quoted string's text `raw` (its quotes left out), as pieces: `texts[0]`, then the character of
 * `codes[0]`, then `texts[1]`, and so on. `\\` is a backslash and `\n` a newline; `\u{…}` is the character of that
 * hexadecimal code, which Verus writes for every other character. `ok` is false, with no pieces, for any other escape, a
 * `\u{…}` with no closing brace or no hexadecimal digit, or a code past U+10FFFF or of a surrogate, all of which Verus
 * never writes.
 */
export interface VirEscapes {
  ok: boolean;
  texts: string[];
  codes: number[];
}

/** The value of a hexadecimal digit, in either case, or 16 for any other character. */
//@ pure
export function hexDigit(c: string): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === hexDigit(c)
  //@ ensures 0 <= \result && \result <= 16
  //@ ensures \result < 16 <==> (c.length === 1 && ("0123456789abcdef".indexOf(c) >= 0 || "0123456789ABCDEF".indexOf(c) >= 0))
  // A hexadecimal digit's value is its place among 0 to 9 and then a to f, or A to F.
  //@ ensures \result < 16 ==> "0123456789abcdef".slice(\result, \result + 1) === c || "0123456789ABCDEF".slice(\result, \result + 1) === c
  if (c.length !== 1) return 16;
  const lower = "0123456789abcdef".indexOf(c);
  if (lower >= 0) return lower;
  const upper = "0123456789ABCDEF".indexOf(c);
  if (upper >= 0) return upper;
  return 16;
}

/** Where the run of hexadecimal digits that starts at `from` in `raw` ends. */
//@ pure
export function hexRunEnd(raw: string, from: number): number {
  //@ type from nat
  //@ type \result nat
  //@ decreases raw.length - from
  if (from >= raw.length || hexDigit(raw.slice(from, from + 1)) === 16) return from;
  return hexRunEnd(raw, from + 1);
}

/**
 * The value of the hexadecimal digits of `raw` from `from` to `to`, read from the left. Once it passes U+10FFFF the
 * digits after it are left unread, so it never grows past what a number holds exactly.
 */
//@ pure
export function hexValue(raw: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ decreases to
  if (to <= from) return 0;
  const high = hexValue(raw, from, to - 1);
  if (high > 1114111) return high;
  return high * 16 + hexDigit(raw.slice(to - 1, to));
}

/**
 * The escapes of `raw` read from its character `at` on, as `VirEscapes` says, after the pieces `texts` and `codes` and
 * the text `current` read before it.
 */
//@ pure
export function escapesFrom(raw: string, at: number, current: string, texts: string[], codes: number[]): VirEscapes {
  //@ type at nat
  //@ decreases raw.length - at
  if (at >= raw.length) return { ok: true, texts: [...texts, current], codes };
  const c = raw.slice(at, at + 1);
  if (c !== "\\") return escapesFrom(raw, at + 1, current + c, texts, codes);
  const next = raw.slice(at + 1, at + 2);
  if (next === "\\") return escapesFrom(raw, at + 2, current + "\\", texts, codes);
  if (next === "n") return escapesFrom(raw, at + 2, current + "\n", texts, codes);
  if (next === "u" && raw.slice(at + 2, at + 3) === "{") {
    const close = hexRunEnd(raw, at + 3);
    const code = hexValue(raw, at + 3, close);
    if (close > at + 3 && raw.slice(close, close + 1) === "}" && code <= 1114111 && !(55296 <= code && code <= 57343)) {
      return escapesFrom(raw, close + 1, "", [...texts, current], [...codes, code]);
    }
  }
  return { ok: false, texts: [], codes: [] };
}

/** The escapes of `raw` read, as `VirEscapes` says. */
export function readVirEscapes(raw: string): VirEscapes {
  //@ type at nat
  //@ type close nat
  // A string with no backslash reads back as exactly its text.
  //@ ensures \result.ok ==> \result.texts.length === \result.codes.length + 1
  //@ ensures \result.ok ==> forall(k: nat, k < \result.codes.length ==> 0 <= \result.codes[k] && \result.codes[k] <= 1114111 && !(55296 <= \result.codes[k] && \result.codes[k] <= 57343))
  //@ ensures raw.indexOf("\\") < 0 ==> \result.ok && \result.texts.length === 1 && \result.texts[0] === raw && \result.codes.length === 0
  // A string's escapes read as Verus writes them: \\ is a backslash, \n a newline and \u{…} the character of that hexadecimal code, and a string with any other escape is refused.
  //@ ensures \result === escapesFrom(raw, 0, "", [], [])
  const texts: string[] = [];
  const codes: number[] = [];
  let current = "";
  let ok = true;
  let at = 0;
  while (ok && at < raw.length) {
    //@ invariant at <= raw.length
    //@ invariant texts.length === codes.length
    //@ invariant forall(k: nat, k < codes.length ==> 0 <= codes[k] && codes[k] <= 1114111 && !(55296 <= codes[k] && codes[k] <= 57343))
    //@ invariant raw.indexOf("\\") < 0 ==> ok && codes.length === 0 && current === raw.slice(0, at)
    //@ invariant ok ==> escapesFrom(raw, at, current, texts, codes) === escapesFrom(raw, 0, "", [], [])
    //@ invariant !ok ==> !escapesFrom(raw, 0, "", [], []).ok && escapesFrom(raw, 0, "", [], []).texts.length === 0 && escapesFrom(raw, 0, "", [], []).codes.length === 0
    //@ decreases raw.length - at + (ok ? 1 : 0)
    const c = raw.slice(at, at + 1);
    if (c !== "\\") {
      current = current + c;
      at = at + 1;
    } else {
      const next = raw.slice(at + 1, at + 2);
      if (next === "\\") {
        current = current + "\\";
        at = at + 2;
      } else if (next === "n") {
        current = current + "\n";
        at = at + 2;
      } else if (next === "u" && raw.slice(at + 2, at + 3) === "{") {
        let close = at + 3;
        let code = 0;
        let more = true;
        while (more && close < raw.length) {
          //@ invariant at + 3 <= close && close <= raw.length
          //@ invariant 0 <= code
          //@ invariant code === hexValue(raw, at + 3, close)
          //@ invariant more ==> hexRunEnd(raw, at + 3) === hexRunEnd(raw, close)
          //@ invariant !more ==> hexRunEnd(raw, at + 3) === close
          //@ decreases raw.length - close + (more ? 1 : 0)
          const digit = hexDigit(raw.slice(close, close + 1));
          if (digit === 16) more = false;
          else {
            if (code <= 1114111) code = code * 16 + digit;
            close = close + 1;
          }
        }
        if (close === at + 3 || raw.slice(close, close + 1) !== "}" || code > 1114111 || (55296 <= code && code <= 57343)) ok = false;
        else {
          texts.push(current);
          codes.push(code);
          current = "";
          at = close + 1;
        }
      } else ok = false;
    }
  }
  if (!ok) return { ok: false, texts: [], codes: [] };
  texts.push(current);
  return { ok: true, texts, codes };
}

/**
 * What reading the log at one place finds: a blank (`kind` `blank`), or a token of `kind` `(`, `)`, `atom` or `str` that
 * ends at `end`, with `depth` lists open after it; or, when `problem` isn't `""`, why the log can't be read there, as
 * `VirFormScan` says, with `bad` where. A problem has no kind and ends where it starts, with `depth` as it was; `bad` is
 * 0 unless it names a character.
 */
export interface VirStep {
  kind: string;
  end: number; //@ type nat
  depth: number; //@ type nat
  problem: string;
  bad: number; //@ type nat
}

/** A step. */
export function virStep(kind: string, end: number, depth: number, problem: string, bad: number): VirStep {
  //@ type end nat
  //@ type depth nat
  //@ type bad nat
  //@ ensures \result.kind === kind && \result.end === end && \result.depth === depth && \result.problem === problem && \result.bad === bad
  return { kind, end, depth, problem, bad };
}

/** What reading `text` at `at`, `depth` lists deep, finds, as `VirStep` says. */
export function readToken(text: string, at: number, depth: number): VirStep {
  //@ type at nat
  //@ type depth nat
  //@ requires at < text.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char"
  //@ ensures \result.problem === "" ==> \result.kind === "blank" || \result.kind === "(" || \result.kind === ")" || \result.kind === "atom" || \result.kind === "str"
  //@ ensures \result.problem === "" && \result.kind === "blank" ==> isVirBlank(text.slice(at, at + 1))
  //@ ensures \result.problem === "" && \result.kind !== "blank" ==> at < \result.end && \result.end <= text.length
  //@ ensures \result.problem === "" && \result.kind === "(" ==> text.slice(at, at + 1) === "(" && \result.end === at + 1 && \result.depth === depth + 1
  //@ ensures \result.problem === "" && \result.kind === ")" ==> text.slice(at, at + 1) === ")" && \result.end === at + 1 && \result.depth + 1 === depth
  //@ ensures \result.problem === "" && \result.kind === "str" ==> text.slice(at, at + 1) === "\"" && \result.end === stringStop(text, at + 1, false) + 1 && \result.end <= text.length && text.slice(\result.end - 1, \result.end) === "\"" && \result.depth === depth
  //@ ensures \result.problem === "" && \result.kind === "atom" ==> forall(p: nat, at <= p && p < \result.end ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && (\result.end === text.length || endsAtom(text.slice(\result.end, \result.end + 1))) && \result.depth === depth
  //@ ensures \result.problem === "unbalanced" ==> text.slice(at, at + 1) === ")" && depth === 0
  //@ ensures \result.problem === "string-char" ==> text.slice(at, at + 1) === "\"" && \result.bad === stringStop(text, at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> text.slice(at, at + 1) === "\"" && stringStop(text, at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(at, at + 1)) && text.slice(at, at + 1) !== "(" && text.slice(at, at + 1) !== ")" && text.slice(at, at + 1) !== "\"" && forall(p: nat, at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem === "" && \result.kind === "blank" ==> \result.end === at + 1 && \result.depth === depth
  //@ ensures \result.problem !== "" ==> \result.kind === "" && \result.end === at && \result.depth === depth
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
  const c = text.slice(at, at + 1);
  if (isVirBlank(c)) return virStep("blank", at + 1, depth, "", 0);
  if (c === "(") return virStep("(", at + 1, depth + 1, "", 0);
  if (c === ")") {
    if (depth === 0) return virStep("", at, depth, "unbalanced", 0);
    return virStep(")", at + 1, depth - 1, "", 0);
  }
  if (c === "\"") {
    const scan = scanVirString(text, at);
    if (!scan.printable) return virStep("", at, depth, "string-char", scan.close);
    if (!scan.closed) return virStep("", at, depth, "string-end", 0);
    return virStep("str", scan.close + 1, depth, "", 0);
  }
  const atom = atomEnd(text, at);
  const end = atom.at;
  const first = firstControl(text, at, end);
  const control = first.at;
  if (end === at) return virStep("", at, depth, "atom-char", at);
  if (control < end) return virStep("", at, depth, "atom-char", control);
  return virStep("atom", end, depth, "", 0);
}

/**
 * One top-level form of the log read from `start`: its tokens, where reading continues, and, when the log can't be read
 * there, why. The tokens are four lists of one length: each token's kind, `(`, `)`, `atom` or a quoted string with its
 * quotes, `str`; where it starts and ends, as `slice(start, end)` takes it; and how many lists are open after it. Lists
 * of numbers, not an object for each token, so a large form's tokens take half the memory. `problem` is `""`, or
 * `unbalanced` (a `)` with no list open, at `at`), `string-char` (the string that opens at `at` holds a character
 * Verus writes escaped, at `bad`), `string-end` (the string at `at` never closes), `atom-char` (the atom at `at` is
 * empty or holds a control character, at `bad`) or `unclosed` (the text ends with a list open). No tokens and no
 * problem means only blanks were left. `at` and `bad` are 0 where they name no place. A string's escapes are read
 * apart, by readVirEscapes.
 */
export interface VirFormScan {
  kinds: string[];
  starts: number[];
  ends: number[];
  depths: number[];
  next: number; //@ type nat
  problem: string;
  at: number; //@ type nat
  bad: number; //@ type nat
}

/** The next top-level form of `text` from `start`, as `VirFormScan` says. */
export function readVirForm(text: string, start: number): VirFormScan {
  //@ type start nat
  //@ type at nat
  //@ type depth nat
  //@ type where nat
  //@ type bad nat
  //@ requires start <= text.length
  //@ ensures start <= \result.next && \result.next <= text.length
  //@ ensures \result.starts.length === \result.kinds.length && \result.ends.length === \result.kinds.length && \result.depths.length === \result.kinds.length
  //@ ensures \result.problem === "" || \result.problem === "unbalanced" || \result.problem === "string-char" || \result.problem === "string-end" || \result.problem === "atom-char" || \result.problem === "unclosed"
  //@ ensures \result.problem === "" && \result.kinds.length === 0 ==> \result.next === text.length && forall(p: nat, start <= p && p < text.length ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k < \result.kinds.length ==> start <= \result.starts[k] && \result.starts[k] < \result.ends[k] && \result.ends[k] <= \result.next)
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, start <= p && p < \result.starts[0] ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length > 0 ==> forall(p: nat, \result.ends[\result.kinds.length - 1] <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.kinds.length === 0 ==> forall(p: nat, start <= p && p < \result.next ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.ends[k] <= \result.starts[k + 1] && forall(p: nat, \result.ends[k] <= p && p < \result.starts[k + 1] ==> isVirBlank(text.slice(p, p + 1))))
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.next === \result.ends[\result.kinds.length - 1]
  // Every form the VIR reader reads with no problem spans balanced parentheses: it closes each list it opens, closes none it didn't, and holds only blanks between its tokens.
  //@ ensures \result.kinds.length > 0 ==> \result.kinds[0] !== ")" && (\result.kinds[0] === "(" ==> \result.depths[0] === 1) && (\result.kinds[0] !== "(" ==> \result.depths[0] === 0)
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> (\result.kinds[k + 1] === "(" ==> \result.depths[k + 1] === \result.depths[k] + 1) && (\result.kinds[k + 1] === ")" ==> \result.depths[k + 1] + 1 === \result.depths[k]) && ((\result.kinds[k + 1] === "atom" || \result.kinds[k + 1] === "str") ==> \result.depths[k + 1] === \result.depths[k]))
  //@ ensures forall(k: nat, k + 1 < \result.kinds.length ==> \result.depths[k] > 0)
  //@ ensures \result.problem === "" && \result.kinds.length > 0 ==> \result.depths[\result.kinds.length - 1] === 0
  //@ ensures \result.problem === "unclosed" ==> \result.next === text.length && \result.kinds.length > 0 && \result.depths[\result.kinds.length - 1] > 0
  // The VIR reader refuses a form where it stops reading: at a ) closing no list, at a string's first character Verus writes escaped or at its missing end, and at an atom's first character no atom holds.
  //@ ensures \result.problem === "unbalanced" ==> \result.kinds.length === 0 && start <= \result.at && \result.at < text.length && text.slice(\result.at, \result.at + 1) === ")" && forall(p: nat, start <= p && p < \result.at ==> isVirBlank(text.slice(p, p + 1)))
  //@ ensures \result.problem === "string-char" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && \result.bad === stringStop(text, \result.at + 1, false) && \result.bad < text.length && !isPrintable(text.slice(\result.bad, \result.bad + 1))
  //@ ensures \result.problem === "string-end" ==> \result.at < text.length && text.slice(\result.at, \result.at + 1) === "\"" && stringStop(text, \result.at + 1, false) === text.length
  //@ ensures \result.problem === "atom-char" ==> \result.at <= \result.bad && \result.bad < text.length && !isVirBlank(text.slice(\result.at, \result.at + 1)) && text.slice(\result.at, \result.at + 1) !== "(" && text.slice(\result.at, \result.at + 1) !== ")" && text.slice(\result.at, \result.at + 1) !== "\"" && forall(p: nat, \result.at <= p && p < \result.bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((\result.bad === \result.at && endsAtom(text.slice(\result.bad, \result.bad + 1))) || (isControl(text.slice(\result.bad, \result.bad + 1)) && !endsAtom(text.slice(\result.bad, \result.bad + 1))))
  //@ ensures \result.problem !== "" && \result.problem !== "unclosed" ==> \result.next === \result.at
  //@ ensures forall(k: nat, k < \result.kinds.length ==> \result.kinds[k] === "(" || \result.kinds[k] === ")" || \result.kinds[k] === "atom" || \result.kinds[k] === "str")
  //@ ensures forall(k: nat, k < \result.kinds.length && (\result.kinds[k] === "(" || \result.kinds[k] === ")") ==> \result.ends[k] === \result.starts[k] + 1 && text.slice(\result.starts[k], \result.ends[k]) === \result.kinds[k])
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "str" ==> text.slice(\result.starts[k], \result.starts[k] + 1) === "\"" && forall(p: nat, p === \result.starts[k] + 1 ==> \result.ends[k] === stringStop(text, p, false) + 1) && \result.ends[k] <= text.length && text.slice(\result.ends[k] - 1, \result.ends[k]) === "\"")
  // Every atom the VIR reader reads is a whole run of the log's characters with no blank, parenthesis, quote or control character in it, read back exactly as the log wrote it.
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> forall(p: nat, \result.starts[k] <= p && p < \result.ends[k] ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))))
  //@ ensures forall(k: nat, k < \result.kinds.length && \result.kinds[k] === "atom" ==> \result.ends[k] === text.length || endsAtom(text.slice(\result.ends[k], \result.ends[k] + 1)))
  //@ ensures \result.problem === "" || \result.problem === "unclosed" ==> \result.at === 0
  //@ ensures \result.problem !== "string-char" && \result.problem !== "atom-char" ==> \result.bad === 0
  const kinds: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  const depths: number[] = [];
  let depth = 0;
  let at = start;
  let problem = "";
  let where = 0;
  let bad = 0;
  let done = false;
  while (!done && at < text.length) {
    //@ invariant start <= at && at <= text.length
    //@ invariant starts.length === kinds.length && ends.length === kinds.length && depths.length === kinds.length
    //@ invariant problem === "" || problem === "unbalanced" || problem === "string-char" || problem === "string-end" || problem === "atom-char"
    //@ invariant problem !== "" ==> done
    //@ invariant done && problem === "" ==> kinds.length > 0 && depths[kinds.length - 1] === 0 && at === ends[kinds.length - 1]
    //@ invariant (kinds.length === 0 ==> depth === 0) && (kinds.length > 0 ==> depth === depths[kinds.length - 1])
    //@ invariant !done && kinds.length > 0 ==> depth > 0
    //@ invariant kinds.length === 0 ==> forall(p: nat, start <= p && p < at ==> isVirBlank(text.slice(p, p + 1)))
    //@ invariant kinds.length > 0 ==> ends[kinds.length - 1] <= at && forall(p: nat, ends[kinds.length - 1] <= p && p < at ==> isVirBlank(text.slice(p, p + 1)))
    //@ invariant forall(k: nat, k < kinds.length ==> start <= starts[k] && starts[k] < ends[k] && ends[k] <= at)
    //@ invariant kinds.length > 0 ==> forall(p: nat, start <= p && p < starts[0] ==> isVirBlank(text.slice(p, p + 1)))
    //@ invariant forall(k: nat, k + 1 < kinds.length ==> ends[k] <= starts[k + 1] && forall(p: nat, ends[k] <= p && p < starts[k + 1] ==> isVirBlank(text.slice(p, p + 1))))
    //@ invariant kinds.length > 0 ==> kinds[0] !== ")" && (kinds[0] === "(" ==> depths[0] === 1) && (kinds[0] !== "(" ==> depths[0] === 0)
    //@ invariant forall(k: nat, k + 1 < kinds.length ==> (kinds[k + 1] === "(" ==> depths[k + 1] === depths[k] + 1) && (kinds[k + 1] === ")" ==> depths[k + 1] + 1 === depths[k]) && ((kinds[k + 1] === "atom" || kinds[k + 1] === "str") ==> depths[k + 1] === depths[k]))
    //@ invariant forall(k: nat, k + 1 < kinds.length ==> depths[k] > 0)
    //@ invariant forall(k: nat, k < kinds.length ==> kinds[k] === "(" || kinds[k] === ")" || kinds[k] === "atom" || kinds[k] === "str")
    //@ invariant forall(k: nat, k < kinds.length && (kinds[k] === "(" || kinds[k] === ")") ==> ends[k] === starts[k] + 1 && text.slice(starts[k], ends[k]) === kinds[k])
    //@ invariant forall(k: nat, k < kinds.length && kinds[k] === "str" ==> text.slice(starts[k], starts[k] + 1) === "\"" && forall(p: nat, p === starts[k] + 1 ==> ends[k] === stringStop(text, p, false) + 1) && ends[k] <= text.length && text.slice(ends[k] - 1, ends[k]) === "\"")
    //@ invariant forall(k: nat, k < kinds.length && kinds[k] === "atom" ==> forall(p: nat, starts[k] <= p && p < ends[k] ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))))
    //@ invariant forall(k: nat, k < kinds.length && kinds[k] === "atom" ==> ends[k] === text.length || endsAtom(text.slice(ends[k], ends[k] + 1)))
    //@ invariant problem === "unbalanced" ==> kinds.length === 0 && start <= where && where < text.length && text.slice(where, where + 1) === ")" && forall(p: nat, start <= p && p < where ==> isVirBlank(text.slice(p, p + 1)))
    //@ invariant problem === "string-char" ==> where < text.length && text.slice(where, where + 1) === "\"" && bad === stringStop(text, where + 1, false) && bad < text.length && !isPrintable(text.slice(bad, bad + 1))
    //@ invariant problem === "string-end" ==> where < text.length && text.slice(where, where + 1) === "\"" && stringStop(text, where + 1, false) === text.length
    //@ invariant problem === "atom-char" ==> where <= bad && bad < text.length && !isVirBlank(text.slice(where, where + 1)) && text.slice(where, where + 1) !== "(" && text.slice(where, where + 1) !== ")" && text.slice(where, where + 1) !== "\"" && forall(p: nat, where <= p && p < bad ==> !endsAtom(text.slice(p, p + 1)) && !isControl(text.slice(p, p + 1))) && ((bad === where && endsAtom(text.slice(bad, bad + 1))) || (isControl(text.slice(bad, bad + 1)) && !endsAtom(text.slice(bad, bad + 1))))
    //@ invariant problem !== "" ==> at === where
    //@ invariant problem === "" ==> where === 0
    //@ invariant problem !== "string-char" && problem !== "atom-char" ==> bad === 0
    //@ decreases text.length - at + (done ? 0 : 1)
    const step = readToken(text, at, depth);
    if (step.problem !== "") {
      problem = step.problem;
      where = at;
      bad = step.bad;
      done = true;
    } else if (step.kind === "blank") {
      at = at + 1;
    } else {
      depth = step.depth;
      kinds.push(step.kind);
      starts.push(at);
      ends.push(step.end);
      depths.push(depth);
      at = step.end;
      done = depth === 0;
    }
  }
  if (problem === "" && depth > 0) problem = "unclosed";
  return { kinds, starts, ends, depths, next: at, problem, at: where, bad };
}

/** Whether `c` is one decimal digit. */
//@ pure
export function isDecimalDigit(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isDecimalDigit(c)
  return c.length === 1 && "0123456789".indexOf(c) >= 0;
}

/** Where the run of decimal digits that starts at `from` in `text` ends. */
//@ pure
export function digitRunEnd(text: string, from: number): number {
  //@ type from nat
  //@ decreases text.length - from
  if (from >= text.length || !isDecimalDigit(text.slice(from, from + 1))) return from;
  return digitRunEnd(text, from + 1);
}

/** Where the run of decimal digits that starts at `from` in `text` ends, as `digitRunEnd` says. */
export function digitRun(text: string, from: number): VirStop {
  //@ type from nat
  //@ type at nat
  //@ ensures \result.at === digitRunEnd(text, from)
  let at = from;
  let more = true;
  while (more && at < text.length) {
    //@ invariant from <= at
    //@ invariant more ==> digitRunEnd(text, from) === digitRunEnd(text, at)
    //@ invariant !more ==> digitRunEnd(text, from) === at
    //@ decreases text.length - at + (more ? 1 : 0)
    if (isDecimalDigit(text.slice(at, at + 1))) at = at + 1;
    else more = false;
  }
  return virStop(at);
}

/** Whether `text` starts with `head`. */
//@ pure
export function startsWithText(text: string, head: string): boolean {
  return text.slice(0, head.length) === head;
}

/**
 * One segment of a path as the pinned Verus prints it (`Display for Segment`): a name (`kind` `name`) in the value or
 * type namespace (`type`) with the digits of rustc's disambiguator (`digits`, `""` for none), a segment with no name
 * (`kind` `unnamed`, its text in `name`; `foreign` for a foreign block's), or one Verus never writes (`kind` `bad`). A
 * segment that isn't a name has no namespace and no disambiguator, and keeps its text in `name`.
 */
export interface VirSegmentRead {
  kind: string;
  type: boolean;
  digits: string;
  name: string;
  foreign: boolean;
}

/** A segment read. */
export function segmentRead(kind: string, type: boolean, digits: string, name: string, foreign: boolean): VirSegmentRead {
  //@ ensures \result.kind === kind && \result.type === type && \result.digits === digits && \result.name === name && \result.foreign === foreign
  return { kind, type, digits, name, foreign };
}

/** The mark a segment's text starts with, as the shape of a name or a segment with no name, or `""` for none. */
//@ pure
export function markOf(text: string): string {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === markOf(text)
  if (startsWithText(text, "t%")) return "t%";
  if (startsWithText(text, "tdis%")) return "tdis%";
  if (startsWithText(text, "vdis%")) return "vdis%";
  if (startsWithText(text, "ctor%")) return "ctor%";
  if (startsWithText(text, "impl&%")) return "impl&%";
  if (startsWithText(text, "foreign_mod%")) return "foreign_mod%";
  if (startsWithText(text, "opaque%")) return "opaque%";
  if (startsWithText(text, "closure%")) return "closure%";
  if (startsWithText(text, "anon_const%")) return "anon_const%";
  return "";
}

/** Whether `mark` is the mark of a segment with no name that ends in its number: `impl&%`, `foreign_mod%`, `opaque%`, `closure%` or `anon_const%`. */
//@ pure
export function isNumberedMark(mark: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isNumberedMark(mark)
  return mark === "impl&%" || mark === "foreign_mod%" || mark === "opaque%" || mark === "closure%" || mark === "anon_const%";
}

/** How `segment` reads, as `VirSegmentRead` says. */
export function readVirSegment(segment: string): VirSegmentRead {
  //@ ensures \result.kind === "name" || \result.kind === "unnamed" || \result.kind === "bad"
  // A segment of a VIR path reads back as written: its mark, disambiguator and name rejoin to its text, and a text that starts with a mark is read as that mark's shape or refused, never as a plain name.
  //@ ensures \result.kind === "name" && \result.type && \result.digits === "" ==> segment === "t%" + \result.name
  //@ ensures \result.kind === "name" && \result.digits !== "" ==> segment === (\result.type ? "tdis%" : "vdis%") + \result.digits + "%" + \result.name
  //@ ensures \result.kind === "name" && !\result.type && \result.digits === "" ==> segment === \result.name && markOf(segment) === ""
  //@ ensures \result.kind === "unnamed" ==> \result.name === segment && markOf(segment) !== "" && markOf(segment) !== "t%" && markOf(segment) !== "tdis%" && markOf(segment) !== "vdis%"
  //@ ensures segment === "" ==> \result.kind === "bad"
  //@ ensures markOf(segment) === "" && segment !== "" ==> \result.kind === "name" && !\result.type && \result.digits === "" && \result.name === segment
  //@ ensures markOf(segment) === "t%" ==> (segment.length > 2 ==> \result.kind === "name" && \result.type && \result.digits === "" && \result.name === segment.slice(2, segment.length)) && (segment.length <= 2 ==> \result.kind === "bad")
  // A disambiguated name is its mark, then digits with no leading zero, then %, then a name that isn't empty.
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") ==> (\result.kind === "name" <==> (digitRunEnd(segment, 5) > 5 && segment.slice(5, 6) !== "0" && segment.slice(digitRunEnd(segment, 5), digitRunEnd(segment, 5) + 1) === "%" && digitRunEnd(segment, 5) + 1 < segment.length)) && \result.kind !== "unnamed"
  //@ ensures (markOf(segment) === "tdis%" || markOf(segment) === "vdis%") && \result.kind === "name" ==> (\result.type <==> markOf(segment) === "tdis%") && \result.digits === segment.slice(5, digitRunEnd(segment, 5)) && \result.name === segment.slice(digitRunEnd(segment, 5) + 1, segment.length)
  // A segment with no name is ctor% with digits that have no leading zero, or none, or another mark with digits after it, and nothing else.
  //@ ensures markOf(segment) === "ctor%" ==> (\result.kind === "unnamed" <==> (segment.slice(5, 6) !== "0" && digitRunEnd(segment, 5) === segment.length)) && \result.kind !== "name"
  //@ ensures isNumberedMark(markOf(segment)) ==> (\result.kind === "unnamed" <==> (segment.length > markOf(segment).length && digitRunEnd(segment, markOf(segment).length) === segment.length)) && \result.kind !== "name"
  //@ ensures \result.kind === "unnamed" ==> (\result.foreign <==> markOf(segment) === "foreign_mod%")
  // A segment that isn't a name has no namespace and no disambiguator and keeps its text, and only a foreign block's is foreign.
  //@ ensures \result.kind !== "unnamed" ==> !\result.foreign
  //@ ensures \result.kind !== "name" ==> !\result.type && \result.digits === "" && \result.name === segment
  const mark = markOf(segment);
  if (mark === "t%" && segment.length > 2) return segmentRead("name", true, "", segment.slice(2, segment.length), false);
  if (mark === "tdis%" || mark === "vdis%") {
    const disRun = digitRun(segment, 5);
    const end = disRun.at;
    if (end > 5 && segment.slice(5, 6) !== "0" && segment.slice(end, end + 1) === "%" && end + 1 < segment.length) {
      return segmentRead("name", mark === "tdis%", segment.slice(5, end), segment.slice(end + 1, segment.length), false);
    }
    return segmentRead("bad", false, "", segment, false);
  }
  if (mark === "ctor%" && segment.slice(5, 6) !== "0") {
    const ctorRun = digitRun(segment, 5);
    if (ctorRun.at === segment.length) return segmentRead("unnamed", false, "", segment, false);
  }
  if (isNumberedMark(mark) && segment.length > mark.length) {
    const numberRun = digitRun(segment, mark.length);
    if (numberRun.at === segment.length) return segmentRead("unnamed", false, "", segment, mark === "foreign_mod%");
  }
  if (segment === "" || mark !== "") return segmentRead("bad", false, "", segment, false);
  return segmentRead("name", false, "", segment, false);
}

/**
 * A path as the pinned Verus prints it (`vir::printer::path_to_node`): its crate, before the first `::`, and the text of
 * each segment after it, split at each `::` from the left. `crate` is false for a path with no crate before a `::`.
 */
export interface VirPathParts {
  crate: boolean;
  krate: string;
  segments: string[];
}

/**
 * The segments of `rest` from its character `at` on, the current one begun at `from`, after `found`: `rest` cut at each
 * `::` from the left, as JavaScript's `split("::")` cuts it.
 */
//@ pure
export function segmentsFrom(rest: string, at: number, from: number, found: string[]): string[] {
  //@ type at nat
  //@ type from nat
  //@ decreases rest.length - at
  if (at >= rest.length) return [...found, rest.slice(from, rest.length)];
  if (rest.slice(at, at + 2) === "::") return segmentsFrom(rest, at + 2, at + 2, [...found, rest.slice(from, at)]);
  return segmentsFrom(rest, at + 1, from, found);
}

/** The first `n` segments joined by `::`. */
//@ pure
export function joinSegments(segments: string[], n: number): string {
  //@ type n nat
  //@ decreases n
  if (n === 0 || n > segments.length) return "";
  if (n === 1) return segments[0]!;
  return joinSegments(segments, n - 1) + "::" + segments[n - 1]!;
}

/** The `::`-separated segments of `rest`, as `segmentsFrom` cuts them. */
export function splitSegments(rest: string): string[] {
  //@ type at nat
  //@ type from nat
  //@ ensures \result === segmentsFrom(rest, 0, 0, [])
  const segments: string[] = [];
  let at = 0;
  let from = 0;
  while (at < rest.length) {
    //@ invariant from <= at
    //@ invariant segmentsFrom(rest, at, from, segments) === segmentsFrom(rest, 0, 0, [])
    //@ decreases rest.length - at
    if (rest.slice(at, at + 2) === "::") {
      segments.push(rest.slice(from, at));
      at = at + 2;
      from = at;
    } else at = at + 1;
  }
  segments.push(rest.slice(from, rest.length));
  return segments;
}

/** The parts of the path `text`, as `VirPathParts` says. */
export function readVirPathParts(text: string): VirPathParts {
  //@ ensures \result.crate <==> text.indexOf("::") > 0
  //@ ensures \result.crate ==> \result.krate === text.slice(0, text.indexOf("::"))
  //@ ensures \result.crate ==> (\result.segments.length === 0 <==> text.indexOf("::") + 2 === text.length)
  //@ ensures \result.crate && \result.segments.length > 0 ==> \result.segments === segmentsFrom(text.slice(text.indexOf("::") + 2, text.length), 0, 0, [])
  // A VIR path reads back as written: its crate, the text before its first ::, and its segments rejoin to it.
  //@ ensures \result.crate && \result.segments.length === 0 ==> text === \result.krate + "::"
  //@ ensures \result.crate && \result.segments.length > 0 ==> text === \result.krate + "::" + joinSegments(\result.segments, \result.segments.length)
  //@ ensures !\result.crate ==> \result.krate === "" && \result.segments.length === 0
  const at = text.indexOf("::");
  if (at <= 0) return { crate: false, krate: "", segments: [] };
  const rest = text.slice(at + 2, text.length);
  if (rest === "") return { crate: true, krate: text.slice(0, at), segments: [] };
  const segments = splitSegments(rest);
  return { crate: true, krate: text.slice(0, at), segments };
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by vir-rules.test.ts. They
// sit here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another
// module with those helpers unqualified and without their module, so a spot in vir-rules.test.ts can't build.

// pdd_spot: an atom at the top of the log is one form, read whole.
//@ ensures \result.problem === "" && \result.next === 1 && \result.kinds.length === 1 && \result.at === 0 && \result.bad === 0
export function spotTopAtom(): VirFormScan {
  return readVirForm("a", 0);
}

// pdd_spot: an atom ends at the blank after it.
//@ ensures \result.at === 1
export function spotAtomEnd(): VirStop {
  return atomEnd("a b", 0);
}

// pdd_spot: only blanks left is no form and no problem.
//@ ensures \result.problem === "" && \result.kinds.length === 0 && \result.next === 2
export function spotOnlyBlanks(): VirFormScan {
  return readVirForm(" \n", 0);
}

// pdd_spot: a ) that closes no list is refused where it is.
//@ ensures \result.problem === "unbalanced" && \result.at === 1 && \result.bad === 0
export function spotStrayClose(): VirFormScan {
  return readVirForm(" )", 0);
}

// pdd_spot: what the reader finds in a ) that closes no list is that problem, and no form.
//@ ensures \result === "unbalanced"
export function spotStrayCloseProblem(): string {
  const scan = readVirForm(" )", 0);
  return scan.problem;
}

// pdd_spot: a blank is one character long and leaves as many lists open as before it.
//@ ensures \result.problem === "" && \result.kind === "blank" && \result.end === 1 && \result.depth === 1 && \result.bad === 0
export function spotBlankStep(): VirStep {
  return readToken(" a", 0, 1);
}

// pdd_spot: reading stops at a ) that closes no list, where it is, with no token.
//@ ensures \result.problem === "unbalanced" && \result.kind === "" && \result.end === 1 && \result.depth === 0 && \result.bad === 0
export function spotStrayCloseStep(): VirStep {
  return readToken(" )", 1, 0);
}

// pdd_spot: what the reader finds in a vertical tab is a character no atom holds, never a blank.
//@ ensures \result === "atom-char"
export function spotVerticalTabProblem(): string {
  const scan = readVirForm("\u000b", 0);
  return scan.problem;
}

// pdd_spot: a list the text ends inside is refused as never closed.
//@ ensures \result.problem === "unclosed" && \result.next === 1 && \result.at === 0 && \result.bad === 0
export function spotUnclosedForm(): VirFormScan {
  return readVirForm("(", 0);
}

// pdd_spot: a string the text ends inside is refused where it opens.
//@ ensures \result.problem === "string-end" && \result.at === 0 && \result.bad === 0
export function spotUnclosedString(): VirFormScan {
  return readVirForm("\"ab", 0);
}

// pdd_spot: a raw newline inside a string, which Verus writes as \n, is refused where it is.
//@ ensures \result.problem === "string-char" && \result.at === 0 && \result.bad === 2
export function spotRawNewlineInString(): VirFormScan {
  return readVirForm("\"a\nb\"", 0);
}

// pdd_spot: a vertical tab, which JavaScript's \s matches and Verus never writes, is refused where it is, never skipped as a blank.
//@ ensures \result.problem === "atom-char" && \result.at === 0 && \result.bad === 0
export function spotVerticalTab(): VirFormScan {
  return readVirForm("\u000b", 0);
}

// pdd_spot: a tab after an atom, which is a control character and a blank, ends the atom and is never refused.
//@ ensures \result.problem === "" && \result.kinds.length === 1 && \result.next === 1
export function spotTabAfterAtom(): VirFormScan {
  return readVirForm("a\t", 0);
}

// pdd_spot: an atom that holds a control character is refused at that character.
//@ ensures \result.problem === "atom-char" && \result.at === 0 && \result.bad === 1
export function spotControlInAtom(): VirFormScan {
  return readVirForm("a\u0000b", 0);
}

// pdd_spot: an atom that holds a C1 control, here U+009B, which a terminal reads as the start of a sequence, is refused at that character.
//@ ensures \result.problem === "atom-char" && \result.at === 0 && \result.bad === 1
export function spotC1ControlInAtom(): VirFormScan {
  return readVirForm("a\u009bb", 0);
}

// pdd_spot: a quote a backslash escapes doesn't close the string, and a space is a character it holds as itself.
//@ ensures \result.close === 6 && \result.closed === true
export function spotEscapedQuote(): VirStringScan {
  return scanVirString("\"a \\\"b\"", 0);
}

// pdd_spot: a string with no backslash reads back as its text.
//@ ensures \result.ok === true && \result.texts.length === 1 && \result.texts[0] === "a b" && \result.codes.length === 0
export function spotNoBackslash(): VirEscapes {
  return readVirEscapes("a b");
}

// pdd_spot: \\ reads as a backslash, \n as a newline, and \u{…} as the character of its code, in either case.
//@ ensures \result.ok === true && \result.texts.length === 3 && \result.texts[0] === "a\\b\nc" && \result.texts[1] === "d" && \result.texts[2] === "" && \result.codes.length === 2 && \result.codes[0] === 74 && \result.codes[1] === 128512
export function spotEscapes(): VirEscapes {
  return readVirEscapes("a\\\\b\\nc\\u{4A}d\\u{1f600}");
}

// pdd_spot: \u{…} with the code of a surrogate, which is no character, is one Verus never writes, and refuses the whole string, with no pieces.
//@ ensures \result.ok === false && \result.texts.length === 0 && \result.codes.length === 0
export function spotSurrogateEscape(): VirEscapes {
  return readVirEscapes("a\\u{41}b\\u{d800}");
}

// pdd_spot: an uppercase hexadecimal digit has its lowercase one's value: B is 11.
//@ ensures \result === 11
export function spotUppercaseDigit(): number {
  return hexDigit("B");
}

// pdd_spot: t%io is the name io in the type namespace.
//@ ensures \result.kind === "name" && \result.type === true && \result.digits === "" && \result.name === "io" && \result.foreign === false
export function spotTypeName(): VirSegmentRead {
  return readVirSegment("t%io");
}

// pdd_spot: t% with no name after it is one Verus never writes.
//@ ensures \result.kind === "bad" && \result.type === false && \result.digits === "" && \result.name === "t%" && \result.foreign === false
export function spotTypeMarkAlone(): VirSegmentRead {
  return readVirSegment("t%");
}

// pdd_spot: vdis%10%helper is the name helper in the value namespace, with rustc's disambiguator 10.
//@ ensures \result.kind === "name" && \result.type === false && \result.digits === "10" && \result.name === "helper"
export function spotDisambiguated(): VirSegmentRead {
  return readVirSegment("vdis%10%helper");
}

// pdd_spot: a disambiguator with a leading zero is one Verus never writes.
//@ ensures \result.kind === "bad"
export function spotLeadingZero(): VirSegmentRead {
  return readVirSegment("tdis%01%A");
}

// pdd_spot: ctor% with no number is a segment with no name.
//@ ensures \result.kind === "unnamed" && \result.name === "ctor%" && \result.foreign === false
export function spotBareCtor(): VirSegmentRead {
  return readVirSegment("ctor%");
}

// pdd_spot: impl&% with no number is one Verus never writes.
//@ ensures \result.kind === "bad"
export function spotImplWithoutNumber(): VirSegmentRead {
  return readVirSegment("impl&%");
}

// pdd_spot: a closure's segment has no name, and isn't foreign.
//@ ensures \result.kind === "unnamed" && \result.name === "closure%2" && \result.foreign === false
export function spotClosure(): VirSegmentRead {
  return readVirSegment("closure%2");
}

// pdd_spot: a foreign block's segment has no name, and is foreign.
//@ ensures \result.kind === "unnamed" && \result.name === "foreign_mod%3" && \result.foreign === true
export function spotForeignBlock(): VirSegmentRead {
  return readVirSegment("foreign_mod%3");
}

// pdd_spot: a name Verus makes for an item of its own, which holds % but starts with no mark, is a plain name.
//@ ensures \result.kind === "name" && \result.type === false && \result.digits === "" && \result.name === "clone_clause_autoderived%"
export function spotOwnMarkName(): VirSegmentRead {
  return readVirSegment("clone_clause_autoderived%");
}

// pdd_spot: a crate's root module is its name and ::, with no segment.
//@ ensures \result.crate === true && \result.krate === "increment" && \result.segments.length === 0
export function spotRootModule(): VirPathParts {
  return readVirPathParts("increment::");
}

// pdd_spot: a path splits into its crate and each segment.
//@ ensures \result.crate === true && \result.krate === "app" && \result.segments.length === 2 && \result.segments[0] === "t%io" && \result.segments[1] === "read_input"
export function spotPathSegments(): VirPathParts {
  return readVirPathParts("app::t%io::read_input");
}

// pdd_spot: three colons cut at the first two, as split("::") cuts them.
//@ ensures \result.crate === true && \result.krate === "a" && \result.segments.length === 1 && \result.segments[0] === ":b"
export function spotTripleColon(): VirPathParts {
  return readVirPathParts("a:::b");
}

// pdd_spot: a path with nothing before its first :: names no crate.
//@ ensures \result.crate === false && \result.krate === "" && \result.segments.length === 0
export function spotNoCrate(): VirPathParts {
  return readVirPathParts("::a");
}
