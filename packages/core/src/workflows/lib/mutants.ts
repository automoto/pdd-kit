/**
 * Source mutants for judging a formal spec: small, single edits to a file (a relational, arithmetic or logical operator
 * swapped, a boolean flipped, a constant moved by one, a negation dropped, and in TLA+ a conjunct dropped) that a strong
 * spec, its SPOTs, its tests or its differential harness should notice. Edits never land inside a comment or a string.
 * The list is deterministic for a file's text: the same text gives the same mutants, in the same order, with the same ids.
 */

import { applied, keyOrder, sampledIndices } from "./mutant-rules.ts";
import type { MutationKind } from "./verdicts.ts";

/**
 * The comment and string syntax a file's mutants are found under, by its extension. TypeScript, C#, C and Rust are C-like,
 * and each also has a spec written into the code's own file: LemmaScript's `//@` lines in TypeScript, pal-csharp's spec
 * attributes in C#, PAL's annotation macros in C, and Verus's spec in Rust.
 */
export type MutantLanguage = "c-like" | "typescript" | "csharp" | "c" | "rust" | "lean" | "tla" | "python" | "fstar";

export interface Mutant {
    /** Stable within one file's text: `<operator>@<line>:<column>`, with a suffix when one site has several edits. */
    id: string;
    operator: string;
    /** 1-based line and column of the edit. */
    line: number;
    column: number;
    original: string;
    replacement: string;
    /** The whole line before and after the edit, for a reader. */
    before: string;
    after: string;
    /** Where the edit starts and ends in the file's text, as UTF-16 offsets. */
    start: number;
    end: number;
}

const extensions: Record<string, MutantLanguage> = {
    rs: "rust", c: "c", h: "c", cc: "c-like", cpp: "c-like", cs: "csharp", ts: "typescript", tsx: "c-like", js: "c-like", mjs: "c-like", cjs: "c-like", go: "c-like", java: "c-like", dfy: "c-like",
    lean: "lean", tla: "tla", py: "python", fst: "fstar", fsti: "fstar",
};

/** The mutant language of a path, by its extension; undefined for a file this module has no syntax for. */
export function mutantLanguage(path: string): MutantLanguage | undefined {
    const extension = /\.([A-Za-z0-9]+)$/.exec(path)?.[1]?.toLowerCase();
    return extension === undefined ? undefined : extensions[extension];
}

/** A C# attribute whose string argument is pal-csharp's spec, as in `[Requires("x > 0")]`. */
const specAttribute = /(?:\[|,)\s*(?:Requires|Ensures|Invariant|LoopInvariant|Decreases)\(\s*$/;

/**
 * Marks each UTF-16 offset of `text` that is code (true) or inside a comment or a string literal (false). A spec written
 * where a comment or a string would be is code: LemmaScript's `//@` lines in TypeScript, and pal-csharp's spec attributes'
 * strings in C#.
 */
export const codeMask = (text: string, language: MutantLanguage): boolean[] => masks(text, language).code;

/**
 * The offsets of `text` that are code, as {@link codeMask} gives them, and those that are a spec written into the code's
 * own file: a LemmaScript `//@` line, from its `//@` to its end; a pal-csharp spec attribute's string, quotes included;
 * a PAL annotation macro's call ({@link markPal}); and Verus's spec ({@link markVerus}). Rust and C are read by their
 * own lexers ({@link lexRust}, {@link lexC}), and their spec is found among their tokens, so a spec written as an
 * example in a comment or a string is no spec, and a comment between two tokens changes nothing.
 */
function masks(text: string, language: MutantLanguage): { code: boolean[]; spec: boolean[] } {
    const spec = new Array<boolean>(text.length).fill(false);
    const mark = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) spec[at] = true; };
    if (language === "rust" || language === "c") {
        const { code, tokens } = language === "rust" ? lexRust(text) : lexC(text);
        const markTokens: MarkTokens = (from, to) => { if (to > from) mark(tokens[from]!.start, tokens[to - 1]!.end); };
        if (language === "rust") markVerus(tokens, markTokens);
        else markPal(tokens, markTokens);
        return { code, spec };
    }
    const mask = new Array<boolean>(text.length).fill(true);
    const hide = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) mask[at] = false; };
    const lineComment = language === "lean" ? "--" : language === "tla" ? "\\*" : language === "python" ? "#" : "//";
    const cLike = language === "c-like" || language === "typescript" || language === "csharp";
    const blockOpen = language === "lean" ? "/-" : language === "tla" || language === "fstar" ? "(*" : cLike ? "/*" : undefined;
    const blockClose = language === "lean" ? "-/" : language === "tla" || language === "fstar" ? "*)" : "*/";
    const nests = language === "lean" || language === "tla" || language === "fstar";
    let at = 0;
    let specStringEnd = -1;
    while (at < text.length) {
        if (at === specStringEnd) {
            hide(at, at + 1);
            at++;
            continue;
        }
        if (language === "typescript" && text.startsWith("//@", at)) {
            const end = text.indexOf("\n", at);
            mark(at, end === -1 ? text.length : end);
            hide(at, at + 3);
            at += 3;
            continue;
        }
        if (text.startsWith(lineComment, at)) {
            const end = text.indexOf("\n", at);
            const stop = end === -1 ? text.length : end;
            hide(at, stop);
            at = stop;
            continue;
        }
        if (blockOpen !== undefined && text.startsWith(blockOpen, at)) {
            let depth = 1;
            let scan = at + blockOpen.length;
            while (scan < text.length && depth > 0) {
                if (nests && text.startsWith(blockOpen, scan)) { depth++; scan += blockOpen.length; continue; }
                if (text.startsWith(blockClose, scan)) { depth--; scan += blockClose.length; continue; }
                scan++;
            }
            hide(at, scan);
            at = scan;
            continue;
        }
        if (language === "python" && (text.startsWith('"""', at) || text.startsWith("'''", at))) {
            const quote = text.slice(at, at + 3);
            const end = text.indexOf(quote, at + 3);
            const stop = end === -1 ? text.length : end + 3;
            hide(at, stop);
            at = stop;
            continue;
        }
        const char = text[at]!;
        const quoted = char === "\"" || (char === "`" && cLike) || (char === "'" && (language === "python" || isCharLiteral(text, at)));
        if (quoted) {
            let scan = at + 1;
            while (scan < text.length && text[scan] !== char && !(char !== "`" && text[scan] === "\n")) scan += text[scan] === "\\" ? 2 : 1;
            if (char === "\"" && language === "csharp" && specAttribute.test(text.slice(Math.max(0, at - 60), at))) {
                mark(at, scan + 1);
                hide(at, at + 1);
                specStringEnd = scan;
                at++;
                continue;
            }
            hide(at, scan + 1);
            at = scan + 1;
            continue;
        }
        at++;
    }
    return { code: mask, spec };
}

/**
 * A token of a Rust or C file: a word (a name, a keyword or a number), a literal (a string or a char), a lifetime or a
 * label, or punctuation. Comments, white space and C's line splices are no token, so what the scan below reads can't
 * change with a comment between two tokens. `start` and `end` are offsets into the file.
 */
interface Token {
    text: string;
    kind: "word" | "literal" | "lifetime" | "punct";
    start: number;
    end: number;
}

/** The punctuation of more than one character that the scan tells apart, longest first. */
const punctuation = ["<==>", "==>", "===", "!==", "->", "=>", "::", "==", "!=", "<=", ">=", "&&", "||"];

/** A character of a Rust or C name, as their lexers read names: Unicode's identifier characters, digits and `_`. */
const isNameChar = (char: string | undefined) => char !== undefined && /\p{XID_Continue}/u.test(char);

/** Whether the code point at `at`, or the one that ends just before it with `before`, is a name's character. */
const nameCharAt = (text: string, at: number, before = false) => {
    const start = before ? at - (/[\udc00-\udfff]/.test(text[at - 1] ?? "") && /[\ud800-\udbff]/.test(text[at - 2] ?? "") ? 2 : 1) : at;
    return start >= 0 && start < text.length && isNameChar(String.fromCodePoint(text.codePointAt(start)!));
};

/** The offset just past the name that starts at `at`, read by code points; `at` itself when no name starts there. */
const nameEnd = (text: string, at: number) => {
    let end = at;
    while (end < text.length && nameCharAt(text, end)) end += text.codePointAt(end)! > 0xffff ? 2 : 1;
    return end;
};

/**
 * The tokens of `text` past `at`, as {@link Token}s: each name and number is one word, a raw name such as `r#type` too;
 * the longest of {@link punctuation} or one character is punctuation. `literal` reads a string or a char at `at`,
 * `lifetime` a lifetime, `number` a number and `comment` a comment, each giving where it ends; without `number`, a
 * number is read as a name.
 */
function tokenize(text: string, comment: (at: number) => number | undefined, literal: (at: number) => number | undefined, lifetime: (at: number) => number | undefined, number: (at: number) => number | undefined = () => undefined): Token[] {
    const tokens: Token[] = [];
    let at = 0;
    while (at < text.length) {
        if (/\s/.test(text[at]!)) {
            at++;
            continue;
        }
        const skip = comment(at);
        if (skip !== undefined) {
            at = skip;
            continue;
        }
        let end = literal(at);
        let kind: Token["kind"] = "literal";
        if (end === undefined && (end = lifetime(at)) !== undefined) kind = "lifetime";
        else if (end === undefined && (end = number(at)) !== undefined) kind = "word";
        else if (end === undefined && nameCharAt(text, at)) {
            kind = "word";
            end = nameEnd(text, text.startsWith("r#", at) && nameCharAt(text, at + 2) ? at + 2 : at);
        } else if (end === undefined) {
            kind = "punct";
            end = at + (punctuation.find(token => text.startsWith(token, at))?.length ?? 1);
        }
        tokens.push({ text: text.slice(at, end), kind, start: at, end });
        at = end;
    }
    return tokens;
}

/**
 * Rust's tokens, by the rules of Rust's lexer, and the offsets that are code: all but comments and literals. A line or
 * doc comment runs to its line's end; block comments nest, and one left open runs to the end. A string, byte string or
 * C string runs on over escapes and lines; a raw string (`r"…"`, `br#"…"#`, `cr##"…"##`) ends only at its own `"` and
 * hashes. A `'` opens a char or byte literal only before an escape, or before one character and a `'`; otherwise it
 * begins a lifetime or a label, as in `&'a T`, `&'r#a T` or `'outer: loop`.
 */
function lexRust(text: string): { code: boolean[]; tokens: Token[] } {
    const comment = (at: number) => {
        if (text.startsWith("//", at)) {
            const end = text.indexOf("\n", at);
            return end === -1 ? text.length : end;
        }
        if (!text.startsWith("/*", at)) return undefined;
        let depth = 0;
        for (let scan = at; scan < text.length; scan++) {
            if (text.startsWith("/*", scan)) depth++, scan++;
            else if (text.startsWith("*/", scan) && --depth === 0) return scan + 2;
            else if (text.startsWith("*/", scan)) scan++;
        }
        return text.length;
    };
    const literal = (at: number) => {
        if (nameCharAt(text, at, true)) return undefined;
        const raw = /^[bc]?r(#*)"/.exec(text.slice(at, at + 260));
        if (raw) {
            const end = text.indexOf(`"${raw[1]}`, at + raw[0].length);
            return end === -1 ? text.length : end + 1 + raw[1]!.length;
        }
        const quote = /^[bc]?"/.exec(text.slice(at, at + 2))?.[0].length ?? (text.startsWith("b'", at) ? 2 : text[at] === "'" ? 1 : 0);
        if (quote === 0) return undefined;
        const open = at + quote - 1;
        if (text[open] === "\"") return quotedEnd(text, open, true);
        if (text[open + 1] === "\\") return quotedEnd(text, open, false);
        const width = (text.codePointAt(open + 1) ?? 0) > 0xffff ? 2 : 1;
        return text[open + 1 + width] === "'" && text[open + 1] !== "\n" ? open + 2 + width : undefined;
    };
    const lifetime = (at: number) => {
        const name = text.startsWith("r#", at + 1) && nameCharAt(text, at + 3) ? at + 3 : at + 1;
        const end = text[at] === "'" ? nameEnd(text, name) : name;
        return end > name ? end : undefined;
    };
    const tokens = tokenize(text, comment, literal, lifetime, at => rustNumber(text, at));
    const code = new Array<boolean>(text.length).fill(false);
    for (const token of tokens) if (token.kind !== "literal") for (let at = token.start; at < token.end; at++) code[at] = true;
    return { code, tokens };
}

/**
 * The offset just past the number that starts at `at`, by the rules of rustc's lexer; undefined when no digit is there.
 * A number is its digits, with a base prefix (`0x`, `0o`, `0b`); a fraction when a `.` follows that starts neither a
 * range nor a name, so `1.5`, `2.` and the `0.1` of `x.0.1` are each one number, while `1..3` and `1.max(2)` aren't;
 * an exponent (`1e-3`); and a suffix that is a name (`1u32`, `1.5f64`, `0.5real`).
 */
function rustNumber(text: string, at: number): number | undefined {
    if (!/[0-9]/.test(text[at] ?? "")) return undefined;
    let end = at + 1;
    const digits = (pattern: RegExp) => { while (end < text.length && pattern.test(text[end]!)) end++; };
    const exponent = () => {
        end++;
        if (text[end] === "+" || text[end] === "-") end++;
        digits(/[0-9_]/);
    };
    const startsName = (offset: number) => text[offset] === "_" || (offset < text.length && /\p{XID_Start}/u.test(String.fromCodePoint(text.codePointAt(offset)!)));
    if (text[at] === "0" && (text[end] === "b" || text[end] === "o")) end++, digits(/[0-9_]/);
    else if (text[at] === "0" && text[end] === "x") end++, digits(/[0-9a-fA-F_]/);
    else digits(/[0-9_]/);
    if (text[end] === "." && text[end + 1] !== "." && !startsName(end + 1)) {
        end++;
        if (/[0-9]/.test(text[end] ?? "")) {
            digits(/[0-9_]/);
            if (text[end] === "e" || text[end] === "E") exponent();
        }
    } else if (text[end] === "e" || text[end] === "E") exponent();
    return startsName(end) ? nameEnd(text, end) : end;
}

/**
 * C's tokens and the offsets that are code, by C's translation phases. Phase 2 comes first: each line that ends in a
 * backslash is joined to the next ({@link spliced}), so a splice can fall inside a name, inside the pair that opens or
 * closes a comment, or before an annotation's `(`, and a `//` comment goes on over it; the splices aren't code. Then a
 * `//` comment runs to its line's end, a block comment to its first close (they don't nest), and a string or char
 * literal runs on over escapes to its line's end at the latest. Trigraphs aren't read, as C23 and GNU C read none: a
 * `??/` is no backslash.
 */
function lexC(text: string): { code: boolean[]; tokens: Token[] } {
    const offsets = spliced(text);
    const logical = offsets.map(at => text[at]).join("");
    const comment = (at: number) => {
        if (logical.startsWith("//", at)) {
            const end = logical.indexOf("\n", at);
            return end === -1 ? logical.length : end;
        }
        if (!logical.startsWith("/*", at)) return undefined;
        const end = logical.indexOf("*/", at + 2);
        return end === -1 ? logical.length : end + 2;
    };
    const literal = (at: number) => (logical[at] === "\"" || logical[at] === "'" ? quotedEnd(logical, at, false) : undefined);
    const tokens = tokenize(logical, comment, literal, () => undefined).map(token => ({ ...token, start: offsets[token.start]!, end: offsets[token.end - 1]! + 1 }));
    const code = new Array<boolean>(text.length).fill(false);
    for (const token of tokens) if (token.kind !== "literal") for (let at = token.start; at < token.end; at++) code[at] = !isSplice(text, at);
    return { code, tokens };
}

/**
 * The offset of each character C reads in `text` after joining each line that ends in a backslash to the next one
 * (translation phase 2): every offset but those of each backslash-newline, or backslash-CR-LF, pair.
 */
function spliced(text: string): number[] {
    const offsets: number[] = [];
    for (let at = 0; at < text.length; at++) {
        if (text[at] === "\\" && text[at + 1] === "\n") at++;
        else if (text[at] === "\\" && text[at + 1] === "\r" && text[at + 2] === "\n") at += 2;
        else offsets.push(at);
    }
    return offsets;
}

/** Whether the offset `at` is part of a line splice: a backslash before a newline, or the newline (or CR-LF) after one. */
const isSplice = (text: string, at: number) =>
    (text[at] === "\\" && (text[at + 1] === "\n" || (text[at + 1] === "\r" && text[at + 2] === "\n")))
    || (text[at] === "\n" && (text[at - 1] === "\\" || (text[at - 1] === "\r" && text[at - 2] === "\\")))
    || (text[at] === "\r" && text[at - 1] === "\\" && text[at + 1] === "\n");

/** The offset just past the string or the escaped char literal that opens at `at`; with `lines`, it may run over lines. */
function quotedEnd(text: string, at: number, lines: boolean): number {
    const quote = text[at]!;
    let scan = at + 1;
    while (scan < text.length && text[scan] !== quote && (lines || text[scan] !== "\n")) scan += text[scan] === "\\" ? 2 : 1;
    return Math.min(scan + 1, text.length);
}

/**
 * The kind and the offsets of each token of a Rust or C file, as its own lexer reads them ({@link lexRust}, {@link lexC});
 * undefined for another language.
 */
export function sourceTokens(text: string, language: MutantLanguage): { kind: Token["kind"]; start: number; end: number }[] | undefined {
    if (language !== "rust" && language !== "c") return undefined;
    return (language === "rust" ? lexRust(text) : lexC(text)).tokens.map(({ kind, start, end }) => ({ kind, start, end }));
}

/** Marks the offsets of `tokens` from the one at `from` to the one before `to`. */
type MarkTokens = (from: number, to: number) => void;

/**
 * PAL's annotation macros that take arguments, as the pinned PAL's `test/pal.h` defines them: each is empty in a plain C
 * build, so all it holds is spec. Its `_container_of` is C, not an annotation.
 */
const palAnnotations = new Set(["_requires", "_ensures", "_preserves", "_preserves_value", "_same_as_old", "_refine", "_refines", "_refine_always", "_refine_uninit", "_refine_value", "_invariant", "_decreases", "_assert", "_ghost_stmt", "_ghost_arg", "_include_pulse", "_inline_pulse", "_let", "_let_rec", "_letimpure", "_type", "_do_while_first", "_do_while_cond"]);

/** Marks each call of a PAL annotation macro among C's `tokens`, from its name to its closing parenthesis. */
function markPal(tokens: readonly Token[], mark: MarkTokens) {
    tokens.forEach((token, at) => {
        if (token.kind === "word" && palAnnotations.has(token.text) && tokens[at + 1]?.text === "(") mark(at, closeOf(tokens, at + 1));
    });
}

/**
 * What the pinned Verus's syntax takes after a function's signature, each part running to the body: a prover (`by`),
 * an atomic spec (`atomically (…) { … }`), clauses, and ghost parameters (`with`).
 */
const signatureClauses = new Set(["by", "atomically", "requires", "recommends", "ensures", "default_ensures", "returns", "decreases", "opens_invariants", "no_unwind", "with"]);

/** The clauses it takes after a loop's head (`while`, `for` or `loop`), and after a closure's parameters. */
const loopClauses = new Set(["invariant_except_break", "invariant", "invariant_ensures", "ensures", "decreases"]);
const closureClauses = new Set(["requires", "ensures", "opens_invariants"]);

/** Verus's macros whose whole call is spec: its proof macros and the pinned Verus's state_machines_macros. */
const verusSpecMacros = new Set(["proof", "proof_decl", "proof_with", "state_machine", "tokenized_state_machine", "tokenized_state_machine_vstd", "case_on_next", "case_on_next_strong", "case_on_init"]);

const opens = (token: Token | undefined) => token !== undefined && token.kind === "punct" && (token.text === "(" || token.text === "[" || token.text === "{");
const closes = (token: Token | undefined) => token !== undefined && token.kind === "punct" && (token.text === ")" || token.text === "]" || token.text === "}");
const punct = (token: Token | undefined, ...texts: string[]) => token !== undefined && token.kind === "punct" && texts.includes(token.text);
const word = (token: Token | undefined, ...texts: string[]) => token !== undefined && token.kind === "word" && (texts.length === 0 || texts.includes(token.text));

/**
 * The Rust name a word spells: a raw name such as `r#verus` names `verus`. A macro or an attribute is found by its name;
 * Verus's keywords, which the scan matches by their spelling, never are raw, so `r#requires` stays a name.
 */
const rustName = (token: Token) => (token.text.startsWith("r#") ? token.text.slice(2) : token.text);

/**
 * Marks Verus's spec among Rust's `tokens`: anywhere, a `#[verus_spec …]` attribute and a call of one of
 * {@link verusSpecMacros}; and inside a `verus!` call, what {@link markVerusItems} names. What's left is the code a Rust
 * build keeps.
 */
function markVerus(tokens: readonly Token[], mark: MarkTokens) {
    tokens.forEach((token, at) => {
        if (punct(token, "#")) {
            const open = punct(tokens[at + 1], "!") ? at + 2 : at + 1;
            if (punct(tokens[open], "[") && word(tokens[open + 1]) && rustName(tokens[open + 1]!) === "verus_spec") mark(at, closeOf(tokens, open));
        } else if (word(token) && punct(tokens[at + 1], "!") && opens(tokens[at + 2])) {
            if (rustName(token) === "verus") markVerusItems(tokens, mark, at + 3, closeOf(tokens, at + 2) - 1);
            else if (verusSpecMacros.has(rustName(token))) mark(at, closeOf(tokens, at + 2));
        }
    });
}

/**
 * Marks the spec among `tokens` from `from` to `end`, the inside of a `verus!` call: the clauses after each function's
 * signature, each loop's head and each closure's parameters; each spec, proof or axiom function or constant, and each
 * `assume_specification`, whole; each `proof { … }` block; each ghost `assert(…)`, `assert forall` or `assume(…)`, with
 * its `by` part; each `let ghost` and `let tracked`; and each `Ghost(…)` and `Tracked(…)`. The pinned Verus's keywords
 * are names too where its syntax takes no keyword, as in `let requires = x > 3;`, `s.invariant` or `s.assert(2)`, and
 * those stay code.
 */
function markVerusItems(tokens: readonly Token[], mark: MarkTokens, from: number, end: number) {
    let at = from;
    while (at < end) {
        const token = tokens[at]!;
        if (punct(token, "|", "||") && opensClosure(tokens, at, from)) {
            at = closureSpec(tokens, mark, at, end);
            continue;
        }
        if (!word(token) || (at > from && punct(tokens[at - 1], ".", "::"))) {
            at++;
            continue;
        }
        const next = tokens[at + 1];
        let stop: number | undefined;
        if (token.text === "fn") {
            const { spec, body } = signatureParts(tokens, at + 1, end);
            if (spec !== undefined) mark(spec, body);
            at = Math.max(body, at + 1);
            continue;
        }
        if (word(token, "while", "loop") || (word(token, "for") && opensLoop(tokens, at, from))) {
            at = headSpec(tokens, mark, token.text, at + 1, end);
            continue;
        }
        if (word(token, "proof") && punct(next, "{")) stop = closeOf(tokens, at + 1);
        else if (word(token, "spec", "proof", "axiom")) {
            const item = word(token, "spec") && punct(next, "(") ? closeOf(tokens, at + 1) : at + 1;
            if (word(tokens[item], "const")) stop = statementEnd(tokens, item + 1, end);
            else if (word(tokens[item], "fn")) {
                const { body } = signatureParts(tokens, item + 1, end);
                stop = punct(tokens[body], "{") ? closeOf(tokens, body) : punct(tokens[body], ";") ? body + 1 : body;
            }
        } else if (word(token, "assume_specification") && punct(next, "<", "[")) stop = statementEnd(tokens, at + 1, end);
        else if (word(token, "assert", "assume") && (punct(next, "(") || (word(token, "assert") && word(next, "forall")))) stop = statementEnd(tokens, at + 1, end);
        else if (word(token, "let") && word(next, "ghost", "tracked") && !punct(tokens[at + 2], "=", ":")) stop = statementEnd(tokens, at + 1, end);
        else if (word(token, "Ghost", "Tracked") && punct(next, "(")) stop = closeOf(tokens, at + 1);
        if (stop !== undefined) mark(at, stop);
        at = Math.max(stop ?? at + 1, at + 1);
    }
}

/**
 * The parts of the signature of the function whose `fn` ends at `from`: where its spec starts, the first of
 * {@link signatureClauses} after its name, generics, parameters, return type and `where` clause; and where its body's
 * `{` or its `;` is. A `{` inside a type's `<…>` is a const generic's block, as in `-> Answer<{ 7 }>`. The name may be
 * a raw or Unicode name, or a `macro_rules!` variable, such as `$name`.
 */
function signatureParts(tokens: readonly Token[], from: number, end: number): { spec?: number; body: number } {
    let at = from;
    if (punct(tokens[at], "$")) at++;
    if (word(tokens[at])) at++;
    if (punct(tokens[at], "<")) at = angleEnd(tokens, at);
    if (!punct(tokens[at], "(")) return { body: at };
    let depth = 0;
    let angles = 0;
    for (at = closeOf(tokens, at); at < end; at++) {
        const token = tokens[at]!;
        if (punct(token, "<")) angles++;
        else if (punct(token, ">") && angles > 0) angles--;
        if (depth === 0) {
            if (word(token) && signatureClauses.has(token.text) && angles === 0 && endsType(tokens, at, from)) return { spec: at, body: clauseEnd(tokens, at, end, signatureClauses) };
            if (punct(token, "{") && angles > 0) {
                at = closeOf(tokens, at) - 1;
                continue;
            }
            if (punct(token, "{", ";")) return { body: at };
        }
        if (punct(token, "(", "[")) depth++;
        else if (punct(token, ")", "]")) {
            if (depth === 0) return { body: at };
            depth--;
        }
    }
    return { body: end };
}

/**
 * Whether the token at `at` follows a whole type, parameter list or bound, so that a clause can start there: a name that
 * isn't a word a type goes on after (`dyn`, `impl`, `mut` and the like), a generic's `>`, a closing bracket, or the
 * comma that ends a `where` clause. The word right after `->`, `::` or `:` is a type's name, even one spelled like a
 * clause, as in `-> ensures<7>`, and so is one after a reference's lifetime, as in `-> &'a ensures<7>`. A lifetime that
 * ends a bound, as in `impl Fn() + 'a`, ends a type.
 */
function endsType(tokens: readonly Token[], at: number, from: number): boolean {
    const before = tokens[at - 1];
    if (at - 1 < from || before === undefined) return false;
    if (punct(before, ")", "]", ",", ">")) return true;
    if (before.kind === "lifetime") return !punct(tokens[at - 2], "&", "&&");
    return word(before) && !["dyn", "impl", "mut", "where", "fn", "for", "as", "const", "unsafe", "extern", "in"].includes(before.text);
}

/**
 * Marks the clauses of the loop whose `while`, `for` or `loop` ends at `from`: from the first of {@link loopClauses}
 * that ends its head to the body's `{`. A `while` takes its condition first and a `for` its pattern and iterator, both
 * read as {@link scanExpression} reads an expression. Returns where scanning goes on: the body.
 */
function headSpec(tokens: readonly Token[], mark: MarkTokens, loop: string, from: number, end: number): number {
    let head = from;
    if (loop === "for") {
        head = end;
        for (let at = from, depth = 0; at < end; at++) {
            if (depth === 0 && word(tokens[at], "in")) {
                head = at + 1;
                break;
            }
            if (depth === 0 && punct(tokens[at], ";")) return at;
            if (opens(tokens[at])) depth++;
            else if (closes(tokens[at]) && --depth < 0) return at;
        }
    }
    const stop = scanExpression(tokens, head, end, loop !== "loop", text => loopClauses.has(text));
    if (!word(tokens[stop]) || !loopClauses.has(tokens[stop]!.text)) return stop;
    const body = clauseEnd(tokens, stop, end);
    mark(stop, body);
    return body;
}

/**
 * Whether the `for` at `at` opens a loop: it starts a statement or an expression, as after `return` or `=`, not the
 * trait's `for` in `impl View for TreeMap<K, V>` (after a type) or a bound's `for<'a>`.
 */
function opensLoop(tokens: readonly Token[], at: number, from: number): boolean {
    if (punct(tokens[at + 1], "<")) return false;
    const before = tokens[at - 1];
    if (at - 1 < from || before === undefined) return true;
    if (punct(before, ">", ")", "]")) return false;
    if (word(before)) return ["return", "break", "yield", "in", "else", "if", "while", "match", "loop", "unsafe", "move"].includes(before.text);
    return before.kind === "punct";
}

/** Whether the `|` or `||` at `at` opens a closure's parameters: it starts an expression, not an `|` or `||` between two. */
function opensClosure(tokens: readonly Token[], at: number, from: number): boolean {
    const before = tokens[at - 1];
    if (at - 1 < from || before === undefined) return true;
    return punct(before, "(", ",", "=", "{", ";", "[", ":", "=>") || word(before, "move", "return");
}

/**
 * Marks the clauses of the closure whose parameters open at `at`: after the parameters and any `->` return type, from
 * the first of {@link closureClauses} to the body's `{`. Returns where scanning goes on: the body when there are clauses,
 * and otherwise just past the `|`, as for a `|` that turns out to open no parameters.
 */
function closureSpec(tokens: readonly Token[], mark: MarkTokens, at: number, end: number): number {
    let close = at + 1;
    if (punct(tokens[at], "|")) {
        for (let depth = 0; close < end; close++) {
            if (opens(tokens[close])) depth++;
            else if (closes(tokens[close]) && --depth < 0) return at + 1;
            else if (depth === 0 && punct(tokens[close], ";")) return at + 1;
            else if (depth === 0 && punct(tokens[close], "|")) break;
        }
        if (!punct(tokens[close], "|")) return at + 1;
        close++;
    }
    let next = close;
    if (punct(tokens[next], "->")) {
        let depth = 0;
        let angles = 0;
        for (next++; next < end; next++) {
            const token = tokens[next]!;
            if (punct(token, "<")) angles++;
            else if (punct(token, ">") && angles > 0) angles--;
            if (depth === 0 && angles === 0 && (punct(token, "{") || (word(token) && closureClauses.has(token.text) && endsType(tokens, next, close)))) break;
            if (punct(token, "{") && angles > 0) next = closeOf(tokens, next) - 1;
            else if (punct(token, "(", "[")) depth++;
            else if (punct(token, ")", "]")) depth--;
        }
    }
    if (!word(tokens[next]) || !closureClauses.has(tokens[next]!.text)) return at + 1;
    const stop = clauseEnd(tokens, next, end);
    mark(next, stop);
    return stop;
}

/** The index just past the `>` that closes the generics opening at `open`. */
function angleEnd(tokens: readonly Token[], open: number): number {
    let depth = 0;
    for (let at = open; at < tokens.length; at++) {
        if (punct(tokens[at], "<")) depth++;
        else if (punct(tokens[at], ">") && --depth === 0) return at + 1;
    }
    return tokens.length;
}

/**
 * Where a Verus clause that starts at `from` ends, as {@link scanExpression} reads the clause's expressions. `clauses`
 * names the clauses that may follow it in a function's signature, where Verus takes a block followed by a `,` as one
 * of the clause's expressions; a loop's or a closure's clauses take none.
 */
const clauseEnd = (tokens: readonly Token[], from: number, end: number, clauses?: ReadonlySet<string>) => scanExpression(tokens, from, end, true, undefined, clauses);

/**
 * The words in an expression that wait for a block after a condition or a scrutinee (`if x { … }`, `match x { … }`,
 * `atomically (au) { … }`), and those whose block follows them at once (`unsafe { … }`, `loop { … }` and the rest).
 */
const blockWords = new Set(["if", "match", "atomically"]);
const blockPrefixes = new Set(["unsafe", "loop", "async", "const"]);

/**
 * Scans an expression from `from` as Rust reads a condition or a Verus clause, where a `{` ends it: a `{` where an
 * operand is due is a block in it, and so is the block that one of {@link blockWords}, {@link blockPrefixes} or an
 * `else` in it waits for, as in `while if { x < 3 } { true } else { false } invariant …` or
 * `while unsafe { x < 3 } invariant …`. Where a function's clause or its next expression starts, after one of
 * `clauses` or a `,`, a `{` is the body unless a `,` follows its block, as the pinned Verus reads
 * `requires x < 7, { x < 9 }, { x != 3 }`; without `clauses`, as in a loop's or a closure's clauses, it is the body.
 * Returns the index of the first `{` that is the body, of a `;`, of a bracket that closes what holds the expression, or
 * of the first word that `stop` accepts after a whole operand while nothing waits for its block. `due` says whether an
 * operand is due at `from`.
 */
function scanExpression(tokens: readonly Token[], from: number, end: number, due: boolean, stop?: (word: string) => boolean, clauses?: ReadonlySet<string>): number {
    let depth = 0;
    let operand = !due;
    let start = false;
    const waiting: string[] = [];
    for (let at = from; at < end; at++) {
        const token = tokens[at]!;
        if (depth > 0) {
            if (opens(token)) depth++;
            else if (closes(token) && --depth === 0) operand = true;
            continue;
        }
        if (token.kind === "literal" || token.kind === "lifetime") {
            operand = true;
            start = false;
            continue;
        }
        if (token.kind === "word") {
            if (operand && waiting.length === 0 && stop?.(token.text)) return at;
            if (blockWords.has(token.text)) waiting.push(token.text);
            start = token.text !== "atomically" && clauses?.has(token.text) === true && waiting.length === 0;
            operand = start || (!blockWords.has(token.text) && !blockPrefixes.has(token.text) && !["else", "in", "as", "move", "return"].includes(token.text));
            continue;
        }
        if (punct(token, "{") && start) {
            const close = closeOf(tokens, at);
            if (!punct(tokens[close], ",")) return at;
            at = close - 1;
            operand = true;
            start = false;
            continue;
        }
        if (punct(token, "{") && (!operand || waiting.length > 0)) {
            if (operand) waiting.pop();
            at = closeOf(tokens, at) - 1;
            operand = true;
            continue;
        }
        if (punct(token, "{", ";") || closes(token)) return at;
        start = punct(token, ",") && clauses !== undefined;
        if (opens(token)) depth++;
        else if (punct(token, ",")) operand = true;
        else if (!punct(token, "?")) operand = false;
    }
    return end;
}

/**
 * Where a ghost statement that starts at `from` ends: just past its `;`, just past the block a `by` gives it, or at a
 * bracket that closes what holds it.
 */
function statementEnd(tokens: readonly Token[], from: number, end: number): number {
    let depth = 0;
    let by = false;
    for (let at = from; at < end; at++) {
        const token = tokens[at]!;
        if (depth === 0) {
            if (word(token)) {
                by ||= token.text === "by";
                continue;
            }
            if (punct(token, ";")) return at + 1;
            if (punct(token, "{") && by) return closeOf(tokens, at);
        }
        if (opens(token)) depth++;
        else if (closes(token)) {
            if (depth === 0) return at;
            depth--;
        }
    }
    return end;
}

/** The index just past the bracket that closes the one at `open`; `tokens.length` when none does. */
function closeOf(tokens: readonly Token[], open: number): number {
    let depth = 0;
    for (let at = open; at < tokens.length; at++) {
        if (opens(tokens[at])) depth++;
        else if (closes(tokens[at]) && --depth === 0) return at + 1;
    }
    return tokens.length;
}

/** A `'` that opens a character literal (`'a'`, `'\n'`, `'\u{1F600}'`), not a Rust lifetime or a Lean prime. */
function isCharLiteral(text: string, at: number): boolean {
    if (text[at + 1] === "\\") return /^'\\(?:u\{[0-9A-Fa-f]{1,6}\}|x[0-9A-Fa-f]{2}|.)'/.test(text.slice(at, at + 12));
    return text[at + 2] === "'" && text[at + 1] !== "'";
}

interface Operator {
    name: string;
    /** Every occurrence: the matched text at its offset, and the replacements to try. */
    find(text: string): Iterable<{ index: number; original: string; replacements: readonly string[] }>;
}

/**
 * Each match of `pattern` whose text maps to replacements, the match's group 1 (or the whole match) being what is
 * replaced, and only where `keep` accepts the site.
 */
const swap = (name: string, pattern: RegExp, table: Readonly<Record<string, readonly string[]>>, keep: (text: string, index: number, original: string) => boolean = () => true): Operator => ({
    name,
    *find(text) {
        for (const match of text.matchAll(pattern)) {
            const original = match[1] ?? match[0];
            const offset = match.index + (match[1] === undefined ? 0 : match[0].indexOf(match[1]));
            const replacements = table[original];
            if (replacements?.length && keep(text, offset, original)) yield { index: offset, original, replacements };
        }
    },
});

/**
 * A lone `<` or `>` in a C-like language is a comparison only with a space beside it: `Vec<u8>`, `List<T>` and `a->b`
 * are type arguments and arrows, and mutating them only makes code that doesn't compile.
 */
const spacedAngle = (text: string, index: number, original: string) =>
    (original !== "<" && original !== ">") || /\s/.test(text[index - 1] ?? "") || /\s/.test(text[index + 1] ?? "");

/** Decimal integer literals not part of an identifier, a float or a version-like token; each moves by one. */
const constants: Operator = {
    name: "constant",
    *find(text) {
        for (const match of text.matchAll(/(?<![\w$'])(?<!\d\.)(\d+)(?!\w|\.\d)/g)) {
            const value = BigInt(match[1]!);
            yield { index: match.index, original: match[1]!, replacements: value === 0n ? ["1"] : [(value + 1n).toString(), (value - 1n).toString()] };
        }
    },
};

/** Operators by language. Longer tokens come first in each pattern so `<=` is never read as `<`. */
function operators(language: MutantLanguage): Operator[] {
    switch (language) {
        case "c-like":
        case "typescript":
        case "csharp":
        case "c":
        case "rust":
        case "fstar":
            return [
                swap("relational", /(?<![<>=!&|+\-*/%^])(===|!==|<=|>=|==|!=|<|>)(?![<>=])/g, { "===": ["!=="], "!==": ["==="], "<=": ["<"], ">=": [">"], "<": ["<="], ">": [">="], "==": ["!="], "!=": ["=="] }, spacedAngle),
                swap("arithmetic", /(?<![+\-*/%=<>!&|^])([+\-*%])(?![+\-*/%=>&|])/g, { "+": ["-"], "-": ["+"], "*": ["+"], "%": ["*"] }),
                swap("increment", /(\+\+|--|\+=|-=)/g, { "++": ["--"], "--": ["++"], "+=": ["-="], "-=": ["+="] }),
                swap("logical", /(&&|\|\|)/g, { "&&": ["||"], "||": ["&&"] }),
                swap("boolean", /\b(true|false)\b/g, { true: ["false"], false: ["true"] }),
                swap("negation", /(?<![\w)\]!])(!)(?=[A-Za-z_(])/g, { "!": [""] }),
                constants,
            ];
        case "lean":
            return [
                swap("relational", /(≤|≥|≠|<=|>=|!=|==|(?<![<>=:!])=(?![=>])|(?<![<>-])<(?![=\-|])|(?<![=<>-])>(?![=]))/g, { "≤": ["<"], "≥": [">"], "≠": ["="], "<=": ["<"], ">=": [">"], "!=": ["=="], "==": ["!="], "=": ["≠"], "<": ["≤"], ">": ["≥"] }),
                swap("arithmetic", /(?<![+\-*/%=<>!&|^:])([+*%]|-(?![->]))(?![+\-*/%=>&|])/g, { "+": ["-"], "-": ["+"], "*": ["+"], "%": ["*"] }),
                swap("logical", /(∧|∨|&&|\|\|)/g, { "∧": ["∨"], "∨": ["∧"], "&&": ["||"], "||": ["&&"] }),
                swap("boolean", /\b(true|false|True|False)\b/g, { true: ["false"], false: ["true"], True: ["False"], False: ["True"] }),
                swap("negation", /(¬)/g, { "¬": [""] }),
                constants,
            ];
        case "tla":
            return [
                swap("relational", /(=<|<=(?!>)|>=|\\leq|\\geq|(?<![=<>\\#/~[])=(?![=<>])|#|(?<![=<\\-])<(?![=<>-])|(?<![=<>~|-])>(?![=>]))/g, { "=<": ["<"], "<=": ["<"], ">=": [">"], "\\leq": ["<"], "\\geq": [">"], "=": ["#"], "#": ["="], "<": ["<="], ">": [">="] }),
                swap("arithmetic", /(?<![+\-*\\/%=<>!&|^:])([+*%]|-(?![->]))(?![+\-*/%=>&|\\])/g, { "+": ["-"], "-": ["+"], "*": ["+"], "%": ["*"] }),
                swap("logical", /(\/\\|\\\/)/g, { "/\\": ["\\/"], "\\/": ["/\\"] }),
                swap("boolean", /\b(TRUE|FALSE)\b/g, { TRUE: ["FALSE"], FALSE: ["TRUE"] }),
                swap("negation", /(~)(?=[\s(A-Za-z])/g, { "~": [""] }),
                constants,
            ];
        case "python":
            return [
                swap("relational", /(?<![<>=!-])(<=|>=|==|!=|<|>)(?![<>=])/g, { "<=": ["<"], ">=": [">"], "<": ["<="], ">": [">="], "==": ["!="], "!=": ["=="] }),
                swap("arithmetic", /(?<![+\-*/%=<>!&|^])([+\-*%])(?![+\-*/%=>&|])/g, { "+": ["-"], "-": ["+"], "*": ["+"], "%": ["*"] }),
                swap("logical", /\b(and|or)\b/g, { and: ["or"], or: ["and"] }),
                swap("boolean", /\b(True|False)\b/g, { True: ["False"], False: ["True"] }),
                swap("negation", /\b(not )/g, { "not ": [""] }),
                constants,
            ];
    }
}

/** TLA+'s conjunct drop: a line of a definition that is one `/\` conjunct, deleted whole (a weaker action or invariant). */
function* droppedConjuncts(text: string, mask: readonly boolean[]): Iterable<{ index: number; original: string; replacements: readonly string[] }> {
    const lines = text.split("\n");
    let offset = 0;
    for (let index = 0; index < lines.length; index++) {
        const line = lines[index]!;
        const lead = /^(\s*)\/\\/.exec(line);
        // The first conjunct right after `==` heads the definition; a later one, or one indented under another, is droppable.
        if (lead && mask[offset + lead[1]!.length] && index > 0 && !/==\s*$/.test(lines[index - 1]!)) {
            yield { index: offset, original: `${line}\n`, replacements: [""] };
        }
        offset += line.length + 1;
    }
}

/**
 * Every mutant of `text`, in file order, for a run of `kind`. In a file that holds its own spec (a TypeScript file's
 * LemmaScript `//@` lines, a C# file's pal-csharp spec attributes) a spec run takes only the spec's sites and a code run
 * only the others, so the two divide the file's mutants between them. A file with no such spec is all one thing, and every
 * kind takes all of it, as does a model run or no kind.
 */
export function mutantsOf(text: string, language: MutantLanguage, kind?: MutationKind): Mutant[] {
    const { code: mask, spec } = masks(text, language);
    const split = (kind === "spec" || kind === "code") && spec.includes(true);
    const inKind = (index: number) => !split || spec[index] === (kind === "spec");
    const lineStarts = [0];
    for (let at = 0; at < text.length; at++) if (text[at] === "\n") lineStarts.push(at + 1);
    const lineOf = (offset: number) => {
        let low = 0;
        let high = lineStarts.length - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (lineStarts[middle]! <= offset) low = middle;
            else high = middle - 1;
        }
        return low;
    };
    const lineText = (line: number) => text.slice(lineStarts[line]!, (lineStarts[line + 1] ?? text.length + 1) - 1);
    const found: Mutant[] = [];
    const sites = [
        ...operators(language).flatMap(operator => [...operator.find(text)].map(site => ({ ...site, operator: operator.name }))),
        ...language === "tla" ? [...droppedConjuncts(text, mask)].map(site => ({ ...site, operator: "drop-conjunct" })) : [],
    ];
    const seen = new Set<string>();
    for (const site of sites) {
        if (!mask[site.index] || (site.original.length > 0 && !mask[site.index + site.original.length - 1]) || !inKind(site.index)) continue;
        const line = lineOf(site.index);
        const column = site.index - lineStarts[line]! + 1;
        site.replacements.forEach((replacement, which) => {
            const key = `${site.index}:${site.original}:${replacement}`;
            if (seen.has(key)) return;
            seen.add(key);
            const before = lineText(line);
            const local = site.index - lineStarts[line]!;
            const after = site.operator === "drop-conjunct" ? "" : `${before.slice(0, local)}${replacement}${before.slice(local + site.original.length)}`;
            found.push({
                id: `${site.operator}@${line + 1}:${column}${site.replacements.length > 1 ? `.${which + 1}` : ""}`,
                operator: site.operator, line: line + 1, column, original: site.original, replacement, before, after,
                start: site.index, end: site.index + site.original.length,
            });
        });
    }
    return found.sort((left, right) => left.start - right.start || left.id.localeCompare(right.id));
}

/** `text` with one mutant applied. */
export const applyMutant = (text: string, mutant: Pick<Mutant, "start" | "end" | "replacement">) =>
    applied(text, mutant.start, mutant.end, mutant.replacement);

/** A seeded generator of whole numbers in [0, 2^32): the same seed gives the same sample. */
function random(seed: string): () => number {
    let state = 2166136261;
    for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return (mixed ^ (mixed >>> 14)) >>> 0;
    };
}

/**
 * A run's candidate mutants: each file's of `kind`, in the order the files are given, and in each file in the order
 * mutantsOf gives them, with the file each belongs to. mutate takes its run's mutants from these, and the spec-quality
 * gate rebuilds a run's from them, so the two never pick differently.
 */
export function runMutants(files: readonly { file: string; text: string; language: MutantLanguage }[], kind: MutationKind): (Mutant & { file: string })[] {
    return files.flatMap(({ file, text, language }) => mutantsOf(text, language, kind).map(mutant => ({ ...mutant, file })));
}

/**
 * The index of each of `mutants` in the order `seed` gives them: one mutant of each operator first, then the rest. The
 * same mutants and seed give the same order, so any prefix of it is a sample a rerun can compare with.
 */
export function mutantOrder(mutants: readonly Pick<Mutant, "operator">[], seed: string): number[] {
    const next = random(seed);
    const keys = mutants.map(() => next());
    // With mutantsOf's fixed set of operator kinds, the sort keeps this O(n log n) for a long list. keyOrder checks the
    // sort's result and sorts by itself if it ever isn't sorted.
    const byKey = keys.map((_, index) => index).sort((left, right) => keys[left]! - keys[right]! || left - right);
    return keyOrder(mutants.map(mutant => mutant.operator), keys, byKey);
}

/**
 * At most `max` of `mutants`, picked by `seed` and returned in file order. Every operator that has a site keeps at least
 * one mutant when `max` allows, so a sample is never all one kind of edit.
 */
export function sampleMutants<T extends Pick<Mutant, "operator">>(mutants: readonly T[], max: number, seed: string): T[] {
    // A list no longer than max is the sample, which sampledIndices would give too, without ordering it first.
    if (mutants.length <= max) return [...mutants];
    return sampledIndices(mutantOrder(mutants, seed), max).map(index => mutants[index]!);
}
