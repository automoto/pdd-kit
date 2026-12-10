/**
 * C as a preprocessor printed it with `-E`: its tokens, each with the file and line the preprocessor's line markers
 * give it, and the top-level declarations those tokens make. pulse-c's trust gate reads two such outputs of each C file,
 * one as PAL reads it (clang with C2PULSE and PAL's own flags, the spec headers preincluded) and one as the build
 * compiles it, and compares what PAL proved in them; it finds `_pal_admit` and every other annotation in the first,
 * however a macro spelled it. Declarations are matched by the names they declare, never by the files the line markers
 * name, since a `#line` directive can rename those. It imports only Node's own modules, since the committed trust gate
 * carries it.
 */

/**
 * One token: its text, its kind, the file and line the line markers give it, the files it was included through (the
 * file itself last), its own tokens when it is a `#pragma` line, and `key`, what it is compared by when that isn't its
 * text (a number's value and type).
 */
export type CToken = { text: string; kind: "identifier" | "number" | "string" | "char" | "punctuator" | "pragma"; file: string; line: number; stack?: readonly string[]; pragma?: CToken[]; key?: string };

const digraphs: Record<string, string> = { "<:": "[", ":>": "]", "<%": "{", "%>": "}", "%:": "#", "%:%:": "##" };
const tokenPattern = /\s+|((?:u8|[uUL])?"(?:[^"\\\n]|\\.)*")|((?:u8|[uUL])?'(?:[^'\\\n]|\\.)*')|([A-Za-z_$\u0080-\uffff][\w$\u0080-\uffff]*)|(\.?\d(?:[eEpP][+-]|[\w.'])*)|(%:%:|\.\.\.|<<=|>>=|->|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||[*/%+\-&^|]=|##|<:|:>|<%|%>|%:|::|\S)/gy;

/** The tokens of one line of C, each placed at `file` and `line`. */
function lineTokens(text: string, file: string, line: number): CToken[] {
  const found: CToken[] = [];
  tokenPattern.lastIndex = 0;
  for (let match = tokenPattern.exec(text); match !== null && match[0] !== ""; match = tokenPattern.exec(text)) {
    const [, string, char, identifier, number, punctuator] = match;
    if (string !== undefined) found.push({ text: string, kind: "string", file, line });
    else if (char !== undefined) found.push({ text: char, kind: "char", file, line });
    else if (identifier !== undefined) found.push({ text: identifier, kind: "identifier", file, line });
    else if (number !== undefined) found.push({ text: number, kind: "number", file, line });
    else if (punctuator !== undefined) found.push({ text: digraphs[punctuator] ?? punctuator, kind: "punctuator", file, line });
  }
  return found;
}

const marker = /^#\s*(\d+)\s+"((?:[^"\\]|\\.)*)"((?:\s+\d+)*)\s*$/;

/**
 * A line marker's file name with its escapes undone: `\\` and `\"`, and `\ooo`, one byte of the name in octal, as clang
 * and GCC write each byte of a name outside printable ASCII. The bytes are the name's UTF-8.
 */
const markerFile = (quoted: string) => {
  const bytes: number[] = [];
  for (const [, octal, escaped, plain] of quoted.matchAll(/\\([0-7]{1,3})|\\(.)|([^\\]+)/gs)) {
    if (octal !== undefined) bytes.push(parseInt(octal, 8) & 0xff);
    else bytes.push(...Buffer.from(escaped ?? plain!, "utf8"));
  }
  return Buffer.from(bytes).toString("utf8");
};

/**
 * The tokens of a preprocessor's `-E` output, each at the file and line its line markers give. A line that is still a
 * directive (`#pragma`, `#ident`) is one token of kind `pragma`, its text with its spacing evened out and its own
 * tokens kept, since a `#pragma clang attribute` can carry an attribute.
 */
export function preprocessedTokens(output: string): CToken[] {
  const tokens: CToken[] = [];
  let file = "";
  let line = 1;
  // The files the preprocessor is in, as its markers' flags give them: 1 enters a file, 2 returns to one.
  let stack: readonly string[] = [];
  for (const text of output.replace(/\r\n/g, "\n").split("\n")) {
    const mark = marker.exec(text);
    if (mark) {
      line = Number(mark[1]);
      file = markerFile(mark[2]!);
      const flags = mark[3]!.trim().split(/\s+/);
      if (flags.includes("1")) stack = [...stack, file];
      else if (flags.includes("2")) stack = [...stack.slice(0, -2), file];
      else stack = [...stack.slice(0, -1), file];
      continue;
    }
    const placed = (found: CToken[]) => found.map(token => ({ ...token, stack }));
    if (/^\s*#/.test(text)) {
      const inner = placed(lineTokens(text.replace(/^\s*#\s*/, ""), file, line));
      tokens.push({ text: `#${inner.map(token => token.text).join(" ")}`, kind: "pragma", file, line, stack, pragma: inner });
    } else tokens.push(...placed(lineTokens(text, file, line)));
    line++;
  }
  return tokens;
}

/**
 * The place of each line of a preprocessor's `-E` output, `output`'s line n at index n - 1: the file and line its line
 * markers give, as `preprocessedTokens` reads them; undefined for a line marker itself.
 */
export function outputPlaces(output: string): ({ file: string; line: number } | undefined)[] {
  const places: ({ file: string; line: number } | undefined)[] = [];
  let file = "";
  let line = 1;
  for (const text of output.replace(/\r\n/g, "\n").split("\n")) {
    const mark = marker.exec(text);
    if (mark) {
      line = Number(mark[1]);
      file = markerFile(mark[2]!);
      places.push(undefined);
      continue;
    }
    places.push({ file, line });
    line++;
  }
  return places;
}

/**
 * The lines of a C source that hold a `#line` directive or a GNU line marker (`# 12 "file"`), as the preprocessor reads
 * them: lines spliced at a backslash, comments gone, and `%:` and `??=` read as `#`. Either renames the lines that
 * follow in the preprocessor's output, so the gate refuses them in the repository's files; directives are lexical, so
 * no macro can make one.
 */
export function lineDirectives(text: string): number[] {
  const found: number[] = [];
  const physical = text.replace(/\r\n?/g, "\n").split("\n");
  let inComment = false;
  for (let index = 0; index < physical.length; index++) {
    const start = index + 1;
    let logical = physical[index]!;
    while (/\\\s*$/.test(logical) && index + 1 < physical.length) logical = logical.replace(/\\\s*$/, "") + physical[++index]!;
    let code = "";
    for (let at = 0; at < logical.length; at++) {
      if (inComment) {
        if (logical.startsWith("*/", at)) { inComment = false; at++; code += " "; }
        continue;
      }
      const char = logical[at]!;
      if (logical.startsWith("/*", at)) { inComment = true; at++; continue; }
      if (logical.startsWith("//", at)) break;
      if (char === "\"" || char === "'") {
        let end = at + 1;
        while (end < logical.length && logical[end] !== char) end += logical[end] === "\\" ? 2 : 1;
        code += logical.slice(at, end + 1);
        at = end;
        continue;
      }
      code += char;
    }
    const directive = /^\s*(?:#|%:|\?\?=)\s*(\S+)/.exec(code);
    if (directive && (/^line\b/.test(directive[1]!) || /^\d/.test(directive[1]!))) found.push(start);
  }
  return found;
}

/** The limits of C's integer types where these compilers run: long is 64 bits but on Windows. */
const longBits = process.platform === "win32" ? 32n : 64n;
const integerTypes: Record<string, bigint> = {
  int: 2n ** 31n - 1n, "unsigned int": 2n ** 32n - 1n, long: 2n ** (longBits - 1n) - 1n, "unsigned long": 2n ** longBits - 1n,
  "long long": 2n ** 63n - 1n, "unsigned long long": 2n ** 64n - 1n,
};

/** An integer constant's value and type, as C's rules for its base and suffix give it, or undefined when it is no plain one. */
function integerKey(text: string): string | undefined {
  const match = /^(0[xX][0-9a-fA-F']+|0[bB][01']+|0[0-7']*|[1-9][0-9']*)(?:([uU])(ll|LL|l|L)?|(ll|LL|l|L)([uU])?)?$/.exec(text);
  if (!match) return undefined;
  const digits = match[1]!.replace(/'/g, "");
  const value = /^0[xXbB]/.test(digits) ? BigInt(digits) : digits.length > 1 && digits.startsWith("0") ? BigInt(`0o${digits.slice(1)}`) : BigInt(digits);
  const unsigned = match[2] !== undefined || match[5] !== undefined;
  const size = (match[3] ?? match[4] ?? "").toLowerCase();
  const decimal = /^[1-9]/.test(digits) || digits === "0";
  const ladder = size === "ll" ? ["long long"] : size === "l" ? ["long", "long long"] : ["int", "long", "long long"];
  const types = ladder.flatMap(type => unsigned ? [`unsigned ${type}`] : decimal ? [type] : [type, `unsigned ${type}`]);
  const type = types.find(name => value <= integerTypes[name]!);
  return type === undefined ? undefined : `${value}:${type}`;
}

/** The binary formats of C's floating types here: their significand bits and exponent range; long double is x87's on x86, else IEEE quad. */
const floatFormats: Record<string, { bits: number; emin: number; emax: number }> = {
  float: { bits: 24, emin: -126, emax: 127 },
  double: { bits: 53, emin: -1022, emax: 1023 },
  "long double": ["x64", "ia32"].includes(process.arch) ? { bits: 64, emin: -16382, emax: 16383 } : { bits: 113, emin: -16382, emax: 16383 },
};

/** n/d rounded to nearest, ties to even, in `format`: its significand and exponent, `inf` past its range, `0` for zero. */
function rounded(n: bigint, d: bigint, format: { bits: number; emin: number; emax: number }): { m: bigint; exp: number } | "inf" | "0" {
  if (n === 0n) return "0";
  let e = n.toString(2).length - d.toString(2).length;
  if (e >= 0 ? n < d << BigInt(e) : n << BigInt(-e) < d) e--;
  let exp = Math.max(e, format.emin) - (format.bits - 1);
  const num = exp >= 0 ? n : n << BigInt(-exp);
  const den = exp >= 0 ? d << BigInt(exp) : d;
  let m = num / den;
  const rest = num - m * den;
  if (2n * rest > den || (2n * rest === den && (m & 1n) === 1n)) m++;
  if (m === 1n << BigInt(format.bits)) { m >>= 1n; exp++; }
  return exp + format.bits - 1 > format.emax ? "inf" : { m, exp };
}

/** A floating constant's exact value as a fraction, and its type by its suffix, or undefined when it is no plain one. */
function floatingValue(text: string): { n: bigint; d: bigint; type: string } | undefined {
  const type = (suffix: string | undefined) => suffix === undefined ? "double" : /[fF]/.test(suffix) ? "float" : "long double";
  const hex = /^0[xX]([0-9a-fA-F']*)(?:\.([0-9a-fA-F']*))?[pP]([+-]?\d+)([fFlL])?$/.exec(text);
  if (hex && (hex[1] || hex[2])) {
    const whole = hex[1]!.replace(/'/g, "");
    const fraction = (hex[2] ?? "").replace(/'/g, "");
    const exponent = Number(hex[3]) - 4 * fraction.length;
    const mantissa = BigInt(`0x${whole}${fraction}` === "0x" ? "0" : `0x${whole}${fraction}`);
    return exponent >= 0 ? { n: mantissa << BigInt(exponent), d: 1n, type: type(hex[4]) } : { n: mantissa, d: 1n << BigInt(-exponent), type: type(hex[4]) };
  }
  const decimal = /^([\d']*)(?:\.([\d']*))?(?:[eE]([+-]?\d+))?([fFlL])?$/.exec(text);
  if (!decimal || !(decimal[1] || decimal[2]) || (decimal[2] === undefined && decimal[3] === undefined)) return undefined;
  const whole = decimal[1]!.replace(/'/g, "");
  const fraction = (decimal[2] ?? "").replace(/'/g, "");
  const exponent = Number(decimal[3] ?? 0) - fraction.length;
  const mantissa = BigInt(`${whole}${fraction}` || "0");
  return exponent >= 0 ? { n: mantissa * 10n ** BigInt(exponent), d: 1n, type: type(decimal[4]) } : { n: mantissa, d: 10n ** BigInt(-exponent), type: type(decimal[4]) };
}

/** A rounded value as a key: `<significand>p<exponent>:<type>`. */
const roundedKey = (value: ReturnType<typeof rounded>, type: string) => `${typeof value === "string" ? value : `${value.m}p${value.exp}`}:${type}`;

/**
 * The tokens with each number keyed by its value and type, as C reads it, and `((double)x)` of a floating constant keyed
 * as the double it is: the build's compiler and PAL's spell the same limits differently (`0x7fffffff` and `2147483647`
 * for `INT_MAX`, `((double)1.797…e+308L)` and `1.797…e+308` for `DBL_MAX`), and the same value of the same type is the
 * same constant.
 */
export function withLiteralKeys(tokens: readonly CToken[]): CToken[] {
  const keyed: CToken[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    const cast = tokens.slice(index, index + 6).map(next => next.text);
    const inner = cast.length === 6 && cast.join(" ").startsWith("( ( double )") && cast[5] === ")" ? floatingValue(cast[4]!) : undefined;
    if (inner !== undefined) {
      const once = rounded(inner.n, inner.d, floatFormats[inner.type]!);
      const twice = typeof once === "string" ? once : rounded(once.exp >= 0 ? once.m << BigInt(once.exp) : once.m, once.exp >= 0 ? 1n : 1n << BigInt(-once.exp), floatFormats.double!);
      keyed.push({ ...token, text: cast.join(""), kind: "number", key: roundedKey(twice, "double") });
      index += 5;
      continue;
    }
    if (token.kind !== "number") {
      keyed.push(token);
      continue;
    }
    const integer = integerKey(token.text);
    const floating = integer === undefined ? floatingValue(token.text) : undefined;
    keyed.push(integer !== undefined ? { ...token, key: integer } : floating !== undefined ? { ...token, key: roundedKey(rounded(floating.n, floating.d, floatFormats[floating.type]!), floating.type) } : token);
  }
  return keyed;
}

const simpleEscapes: Record<string, string> = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", "\\": "\\", "\"": "\"", "'": "'", "?": "?" };

/** What a C string literal holds, its prefix and escapes read as the compiler reads them. */
function literalValue(text: string): string {
  const body = text.replace(/^(?:u8|[uUL])?"/, "").slice(0, -1);
  return body.replace(/\\(x[0-9A-Fa-f]+|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}|[0-7]{1,3}|.)/g, (_, escape: string) => {
    if (/^[xuU]/.test(escape)) return String.fromCodePoint(Number.parseInt(escape.slice(1), 16));
    if (/^[0-7]/.test(escape)) return String.fromCodePoint(Number.parseInt(escape, 8));
    return simpleEscapes[escape] ?? escape;
  });
}

/** The value of the string literals starting at `at`, adjacent ones joined as the compiler joins them, and how many tokens they are. */
export function stringAt(tokens: readonly CToken[], at: number): { value: string; count: number } | undefined {
  let count = 0;
  let value = "";
  while (tokens[at + count]?.kind === "string") value += literalValue(tokens[at + count++]!.text);
  return count ? { value, count } : undefined;
}

const opening = new Set(["(", "[", "{"]);
const closing = new Set([")", "]", "}"]);

/** The index of the bracket that closes the one at `at`, counting every kind of bracket, or -1. */
export function matching(tokens: readonly CToken[], at: number): number {
  let depth = 0;
  for (let index = at; index < tokens.length; index++) {
    const text = tokens[index]!.text;
    if (opening.has(text)) depth++;
    else if (closing.has(text) && --depth === 0) return index;
  }
  return -1;
}

/** Whether `tokens` from `at` is `annotate (` or `__annotate__ (` and a string, and the string's value. */
function annotationAt(tokens: readonly CToken[], at: number): string | undefined {
  const name = tokens[at]?.text;
  if ((name !== "annotate" && name !== "__annotate__") || tokens[at + 1]?.text !== "(") return undefined;
  return stringAt(tokens, at + 2)?.value;
}

export type PalAnnotation = { value: string; token: CToken };

/** Every `annotate` attribute whose string starts with `pal-` in `tokens`, those a `#pragma` line carries included: PAL reads each by that string. */
export function palAnnotations(tokens: readonly CToken[]): PalAnnotation[] {
  const found: PalAnnotation[] = [];
  const scan = (list: readonly CToken[]) => {
    for (const [index, token] of list.entries()) {
      if (token.kind === "pragma") scan(token.pragma ?? []);
      const value = annotationAt(list, index);
      if (value?.startsWith("pal-")) found.push({ value, token });
    }
  };
  scan(tokens);
  return found;
}

/**
 * Whether the attribute list between `from` and `to` (exclusive, inside the attribute's brackets) holds only `annotate`
 * attributes whose strings start with `pal-`: pal.h's annotations, which carry the contract and expand to nothing in a
 * build. `scoped` reads C23's `clang::annotate`.
 */
function onlyPalAnnotations(tokens: readonly CToken[], from: number, to: number, scoped: boolean): boolean {
  let index = from;
  let items = 0;
  while (index < to) {
    let at = index;
    if (scoped) {
      if (!["clang", "__clang__"].includes(tokens[at]?.text ?? "") || tokens[at + 1]?.text !== "::") return false;
      at += 2;
    }
    if (!annotationAt(tokens, at)?.startsWith("pal-")) return false;
    const close = matching(tokens, at + 1);
    if (close < 0 || close >= to) return false;
    items++;
    index = close + 1;
    if (index < to && tokens[index]?.text !== ",") return false;
    if (index < to) index++;
  }
  return items > 0;
}

const synthetic = (texts: readonly string[], at: CToken): CToken[] => texts.map(text => ({ text, kind: /^\d/.test(text) ? "number" : "punctuator", file: at.file, line: at.line }) as CToken);

/**
 * `tokens` as PAL reads them with pal.h's annotations taken out, so they read as the build reads them: each
 * `__attribute__((annotate("pal-…")))` and `[[clang::annotate("pal-…")]]` goes, with the anchor function pal.h puts after
 * the second (`_include_pulse`, `_let`, `_type`), and the statement `_assert` and `_ghost_stmt` make becomes the
 * `((void)0)` they are in a build. An attribute list that mixes a `pal-` annotation with anything else stays.
 */
export function withoutPalAnnotations(tokens: readonly CToken[]): CToken[] {
  const kept: CToken[] = [];
  const gnuGroup = (at: number) => {
    if (!["__attribute__", "__attribute"].includes(tokens[at]?.text ?? "") || tokens[at + 1]?.text !== "(" || tokens[at + 2]?.text !== "(") return -1;
    const inner = matching(tokens, at + 2);
    const outer = matching(tokens, at + 1);
    return inner > 0 && outer === inner + 1 && onlyPalAnnotations(tokens, at + 3, inner, false) ? outer : -1;
  };
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    // ({ __attribute__((annotate("pal-assert", n))) {} }), a statement in PAL's reading and ((void)0) in the build's.
    if (token.text === "(" && tokens[index + 1]?.text === "{") {
      const group = gnuGroup(index + 2);
      const value = group > 0 ? annotationAt(tokens, index + 5) : undefined;
      if (group > 0 && (value === "pal-assert" || value === "pal-ghost-stmt") && tokens.slice(group + 1, group + 5).map(next => next.text).join(" ") === "{ } } )") {
        kept.push(...synthetic(["(", "(", "void", ")", "0", ")"], token));
        index = group + 4;
        continue;
      }
    }
    const group = gnuGroup(index);
    if (group > 0) {
      index = group;
      continue;
    }
    if (token.text === "[" && tokens[index + 1]?.text === "[") {
      const inner = matching(tokens, index + 1);
      const outer = matching(tokens, index);
      if (inner > 0 && outer === inner + 1 && onlyPalAnnotations(tokens, index + 2, inner, true)) {
        index = outer;
        const anchor = tokens.slice(index + 1, index + 8).map(next => next.text);
        if (anchor[0] === "void" && /^__pal_\w+_anchor_\d+$/.test(anchor[1] ?? "") && anchor.slice(2).join(" ") === "( void ) { }") index += 7;
        continue;
      }
    }
    kept.push(token);
  }
  return kept;
}

/** The tokens with each `__pal_c_assert (x)`, the assert pal.h gives PAL, read as `assert (x)`. */
export function withPalAssert(tokens: readonly CToken[]): CToken[] {
  return tokens.map((token, index) => token.text === "__pal_c_assert" && tokens[index + 1]?.text === "(" ? { ...token, text: "assert" } : token);
}

/** One token of an assert's expansion, or a hole: the asserted expression, any string (its text, the file), or the line number. */
type AssertPart = { text: string } | { hole: "expression" | "string" | "number" };

/** The probe an assert expansion is read from: `assert(pddKitAssertProbe)` alone on line `assertProbeLine`. */
export const assertProbeExpression = "pdd_kit_assert_probe_expression";
export const assertProbeLine = 4321;
export const assertProbeSource = `#include <assert.h>\nvoid pdd_kit_assert_probe(void) {\n#line ${assertProbeLine}\nassert(${assertProbeExpression});\n}\n`;

/**
 * How the build expands `assert(x)`, read from its `-E` output of `assertProbeSource`, with the expression, every string
 * and the line number as holes; none when the expansion drops the expression, as `NDEBUG` makes it.
 */
export function assertExpansion(output: string): AssertPart[] | undefined {
  const tokens = preprocessedTokens(output).filter(token => token.kind !== "pragma");
  const start = tokens.findIndex((token, index) => token.text === "pdd_kit_assert_probe" && tokens[index + 1]?.text === "(");
  const open = tokens.findIndex((token, index) => index > start && token.text === "{");
  const close = start < 0 || open < 0 ? -1 : matching(tokens, open);
  if (close < 0) return undefined;
  const body = tokens.slice(open + 1, close);
  if (body.at(-1)?.text === ";") body.pop();
  if (!body.some(token => token.text === assertProbeExpression)) return undefined;
  return body.map(token => token.text === assertProbeExpression ? { hole: "expression" }
    : token.kind === "string" ? { hole: "string" }
    : token.text === String(assertProbeLine) ? { hole: "number" }
    : { text: token.text });
}

/** The tokens with each expansion of the build's assert read back as `assert (x)`, so it compares with PAL's. */
export function withBuildAssert(tokens: readonly CToken[], expansion: readonly AssertPart[] | undefined): CToken[] {
  if (expansion === undefined || !expansion.length) return [...tokens];
  const result: CToken[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const matched = matchAssert(tokens, index, expansion);
    if (matched === undefined) {
      result.push(tokens[index]!);
      continue;
    }
    result.push({ ...tokens[index]!, text: "assert", kind: "identifier" }, ...synthetic(["("], tokens[index]!), ...matched.expression, ...synthetic([")"], tokens[matched.end - 1]!));
    index = matched.end - 1;
  }
  return result;
}

/** Whether `expansion` matches `tokens` at `at`: where it ends, and the expression it asserts. */
function matchAssert(tokens: readonly CToken[], at: number, expansion: readonly AssertPart[]): { end: number; expression: CToken[] } | undefined {
  let position = at;
  let expression: CToken[] | undefined;
  for (const [part, step] of expansion.entries()) {
    if ("text" in step) {
      if (tokens[position]?.text !== step.text) return undefined;
      position++;
    } else if (step.hole === "string") {
      const string = stringAt(tokens, position);
      if (string === undefined) return undefined;
      position += string.count;
    } else if (step.hole === "number") {
      if (tokens[position]?.kind !== "number") return undefined;
      position++;
    } else if (expression === undefined) {
      const next = expansion[part + 1];
      const end = next !== undefined && "text" in next ? balancedUntil(tokens, position, next.text) : -1;
      if (end <= position) return undefined;
      expression = tokens.slice(position, end);
      position = end;
    } else {
      for (const token of expression) if (tokens[position++]?.text !== token.text) return undefined;
    }
  }
  return expression === undefined ? undefined : { end: position, expression };
}

/** Where, from `at`, the first `stop` outside any bracket opened after `at` is, or -1. */
function balancedUntil(tokens: readonly CToken[], at: number, stop: string): number {
  let depth = 0;
  for (let index = at; index < tokens.length; index++) {
    const text = tokens[index]!.text;
    if (depth === 0 && text === stop) return index;
    if (opening.has(text)) depth++;
    else if (closing.has(text) && --depth < 0) return -1;
  }
  return -1;
}

const keywords = new Set([
  "auto", "break", "case", "char", "const", "continue", "default", "do", "double", "else", "enum", "extern", "float", "for", "goto", "if", "inline", "int",
  "long", "register", "restrict", "return", "short", "signed", "sizeof", "static", "struct", "switch", "typedef", "union", "unsigned", "void", "volatile",
  "while", "_Alignas", "_Alignof", "_Atomic", "_Bool", "_Complex", "_Generic", "_Imaginary", "_Noreturn", "_Static_assert", "_Thread_local", "alignas",
  "alignof", "bool", "constexpr", "false", "nullptr", "static_assert", "thread_local", "true", "typeof", "typeof_unqual", "__attribute__", "__attribute",
  "__declspec", "__extension__", "__inline", "__inline__", "__restrict", "__restrict__", "__volatile__", "__const", "__signed__", "__typeof__", "__typeof",
  "__asm__", "__asm", "asm", "__builtin_va_list", "__int128", "__label__", "__thread", "_Float16", "_Float32", "_Float64", "_Float128", "__float128",
]);

/**
 * One top-level declaration: its tokens, whether it is a function definition, the function it defines or declares
 * (the first identifier outside any bracket that a parameter list follows), the objects it declares, and the struct,
 * union or enum tag it names, with whether it defines its members.
 */
export type CDeclaration = { tokens: CToken[]; body: boolean; functions: string[]; objects: string[]; tag?: string; members: boolean };

/** What a declaration's tokens declare, read from those outside every bracket. */
function declared(tokens: readonly CToken[], body: boolean): Omit<CDeclaration, "tokens" | "body"> {
  const functions: string[] = [];
  const objects: string[] = [];
  let tag: string | undefined;
  let members = false;
  let depth = 0;
  let initializer = false;
  for (const [index, token] of tokens.entries()) {
    const text = token.text;
    if (opening.has(text)) {
      if (depth === 0 && text === "{" && body) break;
      depth++;
      continue;
    }
    if (closing.has(text)) {
      depth--;
      continue;
    }
    if (depth !== 0) continue;
    if (text === "=") initializer = true;
    else if (text === ",") initializer = false;
    if (initializer || token.kind !== "identifier" || keywords.has(text)) continue;
    // What follows the name, past any attribute or asm label between it and its declarator's end.
    let after = index + 1;
    while (["__attribute__", "__attribute", "__asm__", "__asm", "asm"].includes(tokens[after]?.text ?? "") && tokens[after + 1]?.text === "(") {
      const close = matching(tokens, after + 1);
      if (close < 0) break;
      after = close + 1;
    }
    const next = tokens[after]?.text;
    let before = index - 1;
    while (tokens[before]?.text === ")") {
      let depth_ = 0;
      let open = before;
      for (; open >= 0; open--) {
        const close = tokens[open]!.text;
        if (closing.has(close)) depth_++;
        else if (opening.has(close) && --depth_ === 0) break;
      }
      if (!["__attribute__", "__attribute", "__declspec", "_Alignas", "alignas"].includes(tokens[open - 1]?.text ?? "")) break;
      before = open - 2;
    }
    const keyword = tokens[before]?.text;
    if (keyword === "struct" || keyword === "union" || keyword === "enum") {
      if (tag === undefined) {
        tag = text;
        members = next === "{";
      }
      continue;
    }
    if (next === "(") functions.push(text);
    else if (next === "=" || next === ";" || next === "," || next === "[" || next === undefined) objects.push(text);
  }
  return { functions, objects, ...tag === undefined ? {} : { tag }, members };
}

/** Whether the tokens before a top-level `{` head a function definition: a parameter list ends them, attributes and asm labels aside, and no `=` precedes. */
function headsFunction(head: readonly CToken[]): boolean {
  let depth = 0;
  for (const token of head) {
    if (opening.has(token.text)) depth++;
    else if (closing.has(token.text)) depth--;
    else if (depth === 0 && token.text === "=") return false;
  }
  let end = head.length - 1;
  for (;;) {
    if (head[end]?.text !== ")") return false;
    let depth_ = 0;
    let open = end;
    for (; open >= 0; open--) {
      const text = head[open]!.text;
      if (closing.has(text)) depth_++;
      else if (opening.has(text) && --depth_ === 0) break;
    }
    const before = head[open - 1]?.text ?? "";
    const attribute = ["__attribute__", "__attribute", "__declspec", "asm", "__asm__", "__asm"].includes(before) ? open - 1
      : before === "(" && ["__attribute__", "__attribute"].includes(head[open - 2]?.text ?? "") ? open - 2 : -1;
    if (attribute < 0) return true;
    end = attribute - 1;
  }
}

/** The top-level declarations `tokens` make, a function definition ending with its body's `}`; a `#pragma` between them is no part of one. */
export function topLevelDeclarations(tokens: readonly CToken[]): CDeclaration[] {
  const declarations: CDeclaration[] = [];
  let current: CToken[] = [];
  let depth = 0;
  let body = false;
  const finish = () => {
    declarations.push({ tokens: current, body, ...declared(current, body) });
    current = [];
    body = false;
  };
  for (const token of tokens) {
    if (token.kind === "pragma" && depth === 0 && !current.length) continue;
    if (token.text === "{" && depth === 0) body = headsFunction(current);
    current.push(token);
    if (opening.has(token.text)) depth++;
    else if (closing.has(token.text)) {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && token.text === "}" && body) finish();
    } else if (token.text === ";" && depth === 0) finish();
  }
  if (current.length) finish();
  return declarations;
}

/**
 * Where two token lists first differ, widened to whole statements: from the first token that differs to where they run
 * on alike again (four tokens alike, or both at their end), each widened back to the start of its statement and on to
 * its end, and the first of `a`'s tokens there (or the one before, when `a` has none). Tokens are alike by `key`, else
 * by text. Undefined when the lists are the same.
 */
export function difference(a: readonly CToken[], b: readonly CToken[]): { at: CToken | undefined; a: CToken[]; b: CToken[]; resume: [number, number] } | undefined {
  const same = (x: CToken, y: CToken) => (x.key ?? x.text) === (y.key ?? y.text);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && same(a[prefix]!, b[prefix]!)) prefix++;
  if (prefix === a.length && prefix === b.length) return undefined;
  const alike = (i: number, j: number) => {
    for (let k = 0; k < 4; k++) {
      const x = a[i + k];
      const y = b[j + k];
      if (x === undefined || y === undefined) return x === undefined && y === undefined;
      if (!same(x, y)) return false;
    }
    return true;
  };
  let endA = a.length;
  let endB = b.length;
  search: for (let skipped = 1; skipped <= 400; skipped++) {
    for (let fromA = 0; fromA <= skipped; fromA++) {
      const i = prefix + fromA;
      const j = prefix + skipped - fromA;
      if (i <= a.length && j <= b.length && alike(i, j)) {
        endA = i;
        endB = j;
        break search;
      }
    }
  }
  let start = prefix;
  while (start > 0 && ![";", "{", "}"].includes(a[start - 1]!.text)) start--;
  const widened = (list: readonly CToken[], end: number) => {
    while (end < list.length && end > start && ![";", "}"].includes(list[end - 1]!.text)) end++;
    return list.slice(start, end);
  };
  return { at: a[start] ?? a[start - 1], a: widened(a, endA), b: widened(b, endB), resume: [endA, endB] };
}

/** Each place two token lists differ, as `difference` gives the first, up to `most` of them. */
export function differences(a: readonly CToken[], b: readonly CToken[], most = 10): NonNullable<ReturnType<typeof difference>>[] {
  const found: NonNullable<ReturnType<typeof difference>>[] = [];
  let fromA = 0;
  let fromB = 0;
  while (found.length < most) {
    const next = difference(a.slice(fromA), b.slice(fromB));
    if (next === undefined) break;
    found.push(next);
    if (next.resume[0] === 0 && next.resume[1] === 0) break;
    fromA += next.resume[0];
    fromB += next.resume[1];
  }
  return found;
}

/** Tokens as text, a long run cut short. */
export function shown(tokens: readonly CToken[]): string {
  const texts = tokens.map(token => token.text);
  return texts.length > 16 ? `${texts.slice(0, 16).join(" ")} …` : texts.join(" ");
}
