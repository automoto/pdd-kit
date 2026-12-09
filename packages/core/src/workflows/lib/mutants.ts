/**
 * Source mutants for judging a formal spec: small, single edits to a file (a relational, arithmetic or logical operator
 * swapped, a boolean flipped, a constant moved by one, a negation dropped, and in TLA+ a conjunct dropped) that a strong
 * spec, its SPOTs, its tests or its differential harness should notice. Edits never land inside a comment or a string.
 * The list is deterministic for a file's text: the same text gives the same mutants, in the same order, with the same ids.
 */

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
 * a PAL annotation macro's call ({@link markPal}); and Verus's spec ({@link markVerus}).
 */
function masks(text: string, language: MutantLanguage): { code: boolean[]; spec: boolean[] } {
    const mask = new Array<boolean>(text.length).fill(true);
    const spec = new Array<boolean>(text.length).fill(false);
    const hide = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) mask[at] = false; };
    const mark = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) spec[at] = true; };
    const lineComment = language === "lean" ? "--" : language === "tla" ? "\\*" : language === "python" ? "#" : "//";
    const cLike = language === "c-like" || language === "typescript" || language === "csharp" || language === "c" || language === "rust";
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
    if (language === "c") markPal(text, mask, mark);
    if (language === "rust") markVerus(text, mask, mark);
    return { code: mask, spec };
}

/**
 * PAL's annotation macros that take arguments, as the pinned PAL's `test/pal.h` defines them: each is empty in a plain C
 * build, so all it holds is spec. Its `_container_of` is C, not an annotation.
 */
const palAnnotations = /\b(?:_requires|_ensures|_preserves|_preserves_value|_same_as_old|_refine|_refines|_refine_always|_refine_uninit|_refine_value|_invariant|_decreases|_assert|_ghost_stmt|_ghost_arg|_include_pulse|_inline_pulse|_let|_let_rec|_letimpure|_type|_do_while_first|_do_while_cond)\b/g;

/** Marks each call of a PAL annotation macro in `text`, from its name to its closing parenthesis. */
function markPal(text: string, code: readonly boolean[], mark: (from: number, to: number) => void) {
    for (const match of text.matchAll(palAnnotations)) {
        const open = nextCode(text, code, match.index + match[0].length);
        if (code[match.index] && text[open] === "(") mark(match.index, closeOf(text, code, open));
    }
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

/**
 * Marks Verus's spec in a Rust file: anywhere, a `#[verus_spec …]` attribute and a call of one of
 * {@link verusSpecMacros}; and inside a `verus!` call, what {@link markVerusItems} names. What's left is the code a Rust
 * build keeps. A macro's name, its `!` and its bracket may have white space and comments between them.
 */
function markVerus(text: string, code: readonly boolean[], mark: (from: number, to: number) => void) {
    for (let at = 0; at < text.length; at++) {
        if (text[at] === "#" && code[at]) {
            const bang = nextCode(text, code, at + 1);
            const open = text[bang] === "!" ? nextCode(text, code, bang + 1) : bang;
            if (text[open] === "[" && wordAt(text, code, nextCode(text, code, open + 1)) === "verus_spec") mark(at, closeOf(text, code, open));
            continue;
        }
        const word = wordAt(text, code, at);
        if (word === undefined) continue;
        const bang = nextCode(text, code, at + word.length);
        const open = nextCode(text, code, bang + 1);
        if (text[bang] === "!" && "([{".includes(text[open] ?? ")")) {
            if (word === "verus") markVerusItems(text, code, mark, open + 1, closeOf(text, code, open) - 1);
            else if (verusSpecMacros.has(word)) mark(at, closeOf(text, code, open));
        }
        at += word.length - 1;
    }
}

/**
 * Marks the spec in `text` from `from` to `end`, the inside of a `verus!` call: the clauses after each function's
 * signature, each loop's head and each closure's parameters; each spec, proof or axiom function or constant, and each
 * `assume_specification`, whole; each `proof { … }` block; each ghost `assert(…)`, `assert forall` or `assume(…)`, with
 * its `by` part; each `let ghost` and `let tracked`; and each `Ghost(…)` and `Tracked(…)`. The pinned Verus's keywords
 * are names too where its syntax takes no keyword, as in `let requires = x > 3;`, `s.invariant` or `s.assert(2)`, and
 * those stay code.
 */
function markVerusItems(text: string, code: readonly boolean[], mark: (from: number, to: number) => void, from: number, end: number) {
    let at = from;
    while (at < end) {
        if (text[at] === "|" && code[at] && opensClosure(text, code, at, from)) {
            at = closureSpec(text, code, mark, at, end);
            continue;
        }
        const word = wordAt(text, code, at);
        if (word === undefined || follows(text, code, at, from, ".") || follows(text, code, at, from, "::")) {
            at += word?.length ?? 1;
            continue;
        }
        const after = at + word.length;
        const next = nextCode(text, code, after);
        let stop: number | undefined;
        if (word === "fn") {
            at = signatureSpec(text, code, mark, after, end);
            continue;
        }
        if (word === "while" || word === "loop" || (word === "for" && opensLoop(text, code, at, from))) {
            at = headSpec(text, code, mark, word, after, end);
            continue;
        }
        if (word === "proof" && text[next] === "{") stop = closeOf(text, code, next);
        else if (word === "spec" || word === "proof" || word === "axiom") {
            const item = word === "spec" && text[next] === "(" ? nextCode(text, code, closeOf(text, code, next)) : next;
            const kind = wordAt(text, code, item);
            if (kind === "const") stop = statementEnd(text, code, item + kind.length, end);
            else if (kind === "fn") {
                const { body } = signatureParts(text, code, item + kind.length, end);
                stop = text[body] === "{" ? closeOf(text, code, body) : text[body] === ";" ? body + 1 : body;
            }
        } else if (word === "assume_specification" && (text[next] === "<" || text[next] === "[")) stop = statementEnd(text, code, after, end);
        else if ((word === "assert" || word === "assume") && (text[next] === "(" || (word === "assert" && wordAt(text, code, next) === "forall"))) stop = statementEnd(text, code, after, end);
        else if (word === "let" && ["ghost", "tracked"].includes(wordAt(text, code, next) ?? "") && !"=:".includes(text[nextCode(text, code, next + 5)] ?? "=")) {
            stop = statementEnd(text, code, next, end);
        } else if ((word === "Ghost" || word === "Tracked") && text[next] === "(") stop = closeOf(text, code, next);
        if (stop !== undefined) mark(at, stop);
        at = Math.max(stop ?? after, after);
    }
}

/**
 * Marks the spec of the function whose `fn` ends at `from` ({@link signatureParts}). Returns where scanning goes on: the
 * body, or the `;`.
 */
function signatureSpec(text: string, code: readonly boolean[], mark: (from: number, to: number) => void, from: number, end: number): number {
    const { spec, body } = signatureParts(text, code, from, end);
    if (spec !== undefined) mark(spec, body);
    return body;
}

/**
 * The parts of the signature of the function whose `fn` ends at `from`: where its spec starts, the first of
 * {@link signatureClauses} after its name, generics, parameters, return type and `where` clause; and where its body's
 * `{` or its `;` is. A `{` inside a type's `<…>` is a const generic's block, as in `-> Answer<{ 7 }>`. The name may be
 * a `macro_rules!` variable, such as `$name`.
 */
function signatureParts(text: string, code: readonly boolean[], from: number, end: number): { spec?: number; body: number } {
    let at = nextCode(text, code, from);
    if (text[at] === "$") at++;
    at = nextCode(text, code, at + (wordAt(text, code, at)?.length ?? 0));
    if (text[at] === "<") at = nextCode(text, code, angleEnd(text, code, at));
    if (text[at] !== "(") return { body: at };
    let depth = 0;
    let angles = 0;
    for (at = closeOf(text, code, at); at < end; at++) {
        if (!code[at]) continue;
        const char = text[at]!;
        if (char === "<") angles++;
        else if (char === ">" && angles > 0 && text[at - 1] !== "-" && text[at - 1] !== "=") angles--;
        if (depth === 0) {
            const word = wordAt(text, code, at);
            if (word !== undefined) {
                if (signatureClauses.has(word) && angles === 0 && endsType(text, code, at, from)) return { spec: at, body: clauseEnd(text, code, at, end, signatureClauses) };
                at += word.length - 1;
                continue;
            }
            if (char === "{" && angles > 0) {
                at = closeOf(text, code, at) - 1;
                continue;
            }
            if (char === "{" || char === ";") return { body: at };
        }
        if (char === "(" || char === "[") depth++;
        else if (char === ")" || char === "]") {
            if (depth === 0) return { body: at };
            depth--;
        }
    }
    return { body: end };
}

/**
 * Whether the word at `at` follows a whole type, parameter list or bound, so that a clause can start there: a name that
 * isn't a word a type goes on after (`dyn`, `impl`, `mut` and the like), a generic's `>`, a closing bracket, or the
 * comma that ends a `where` clause. The word right after `->`, `::` or `:` is a type's name, even one spelled like a
 * clause, as in `-> ensures<7>`, and so is one inside a type's `<…>`, which the caller leaves out.
 */
function endsType(text: string, code: readonly boolean[], at: number, from: number): boolean {
    let before = at - 1;
    while (before >= from && (!code[before] || /\s/.test(text[before]!))) before--;
    if (before < from) return false;
    const char = text[before]!;
    if (char === ")" || char === "]" || char === ",") return true;
    if (char === ">") return text[before - 1] !== "-" && text[before - 1] !== "=";
    if (!isWordChar(char)) return false;
    let start = before;
    while (start > from && isWordChar(text[start - 1])) start--;
    return !["dyn", "impl", "mut", "where", "fn", "for", "as", "const", "unsafe", "extern", "in"].includes(text.slice(start, before + 1));
}

/**
 * Marks the clauses of the loop whose `while`, `for` or `loop` ends at `from`: from the first of {@link loopClauses}
 * that ends its head to the body's `{`. A `while` takes its condition first and a `for` its pattern and iterator, both
 * read as {@link scanExpression} reads an expression. Returns where scanning goes on: the body.
 */
function headSpec(text: string, code: readonly boolean[], mark: (from: number, to: number) => void, loop: string, from: number, end: number): number {
    let head = from;
    if (loop === "for") {
        head = end;
        for (let at = from, depth = 0; at < end; at++) {
            if (!code[at]) continue;
            const char = text[at]!;
            if (depth === 0 && wordAt(text, code, at) === "in") {
                head = at + 2;
                break;
            }
            if (depth === 0 && char === ";") return at;
            if (char === "(" || char === "[" || char === "{") depth++;
            else if ((char === ")" || char === "]" || char === "}") && --depth < 0) return at;
        }
    }
    const stop = scanExpression(text, code, head, end, loop !== "loop", word => loopClauses.has(word));
    const word = wordAt(text, code, stop);
    if (word === undefined || !loopClauses.has(word)) return stop;
    const body = clauseEnd(text, code, stop, end);
    mark(stop, body);
    return body;
}

/** Whether the code before `at`, past white space and comments back to `from`, ends with `token`: a `.` or `::` makes the word at `at` a field, a method or a path's part, never a keyword. */
function follows(text: string, code: readonly boolean[], at: number, from: number, token: string): boolean {
    let before = at - 1;
    while (before >= from && (!code[before] || /\s/.test(text[before]!))) before--;
    return before - token.length + 1 >= from && text.startsWith(token, before - token.length + 1);
}

/**
 * Whether the `for` at `at` opens a loop: it starts a statement or an expression, as after `return` or `=`, not the
 * trait's `for` in `impl View for TreeMap<K, V>` (after a type) or a bound's `for<'a>`.
 */
function opensLoop(text: string, code: readonly boolean[], at: number, from: number): boolean {
    if (text[nextCode(text, code, at + 3)] === "<") return false;
    let before = at - 1;
    while (before >= from && (!code[before] || /\s/.test(text[before]!))) before--;
    if (before < from) return true;
    const char = text[before]!;
    if (char === ">") return text[before - 1] === "=";
    if (char === ")" || char === "]") return false;
    if (!isWordChar(char)) return true;
    let start = before;
    while (start > from && isWordChar(text[start - 1])) start--;
    return ["return", "break", "yield", "in", "else", "if", "while", "match", "loop", "unsafe", "move"].includes(text.slice(start, before + 1));
}

/** Whether the `|` at `at` opens a closure's parameters: it starts an expression, not an `|` or `||` between two. */
function opensClosure(text: string, code: readonly boolean[], at: number, from: number): boolean {
    let before = at - 1;
    while (before >= from && (!code[before] || /\s/.test(text[before]!))) before--;
    if (before < from || "(,={;[:".includes(text[before]!) || (text[before] === ">" && text[before - 1] === "=")) return true;
    let start = before + 1;
    while (start > from && isWordChar(text[start - 1])) start--;
    return ["move", "return"].includes(text.slice(start, before + 1));
}

/**
 * Marks the clauses of the closure whose parameters open at `at`: after the parameters and any `->` return type, from
 * the first of {@link closureClauses} to the body's `{`. Returns where scanning goes on: the body when there are clauses,
 * and otherwise just past the `|`, as for a `|` that turns out to open no parameters.
 */
function closureSpec(text: string, code: readonly boolean[], mark: (from: number, to: number) => void, at: number, end: number): number {
    let close = at + 1;
    if (text[close] !== "|") {
        for (let depth = 0; close < end; close++) {
            if (!code[close]) continue;
            const char = text[close]!;
            if (char === "(" || char === "[" || char === "{") depth++;
            else if (char === ")" || char === "]" || char === "}") depth--;
            else if ((char === "|" || char === ";") && depth === 0) break;
            if (depth < 0) break;
        }
        if (text[close] !== "|") return at + 1;
    }
    let next = nextCode(text, code, close + 1);
    if (text.startsWith("->", next)) {
        const from = next;
        let depth = 0;
        let angles = 0;
        for (next += 2; next < end; next++) {
            if (!code[next]) continue;
            const char = text[next]!;
            if (char === "<") angles++;
            else if (char === ">" && angles > 0 && text[next - 1] !== "-" && text[next - 1] !== "=") angles--;
            if (depth === 0 && angles === 0 && (char === "{" || (closureClauses.has(wordAt(text, code, next) ?? "") && endsType(text, code, next, from)))) break;
            if (char === "{" && angles > 0) next = closeOf(text, code, next) - 1;
            else if (char === "(" || char === "[") depth++;
            else if (char === ")" || char === "]") depth--;
        }
    }
    const word = wordAt(text, code, next);
    if (word === undefined || !closureClauses.has(word)) return at + 1;
    const stop = clauseEnd(text, code, next + word.length, end);
    mark(next, stop);
    return stop;
}

/** The offset just past the `>` that closes the generics opening at `open`, an `->` inside them left alone. */
function angleEnd(text: string, code: readonly boolean[], open: number): number {
    let depth = 0;
    for (let at = open; at < text.length; at++) {
        if (!code[at]) continue;
        if (text[at] === "<") depth++;
        else if (text[at] === ">" && text[at - 1] !== "-" && --depth === 0) return at + 1;
    }
    return text.length;
}

/**
 * Where a Verus clause that starts at `from` ends, as {@link scanExpression} reads the clause's expressions. `clauses`
 * names the clauses that may follow it in a function's signature, where Verus takes a block followed by a `,` as one
 * of the clause's expressions; a loop's or a closure's clauses take none.
 */
const clauseEnd = (text: string, code: readonly boolean[], from: number, end: number, clauses?: ReadonlySet<string>) => scanExpression(text, code, from, end, true, undefined, clauses);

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
 * `while unsafe { x < 3 } invariant …`. Where a
 * function's clause or its next expression starts, after one of `clauses` or a `,`, a `{` is the body unless a `,`
 * follows its block, as the pinned Verus reads `requires x < 7, { x < 9 }, { x != 3 }`; without `clauses`, as in a
 * loop's or a closure's clauses, it is the body. Returns the offset of the first `{` that is the body, of a `;`, of a
 * bracket that closes what holds the expression, or of the first word that `stop` accepts after a whole operand while
 * nothing waits for its block. `due` says whether an operand is due at `from`.
 */
function scanExpression(text: string, code: readonly boolean[], from: number, end: number, due: boolean, stop?: (word: string) => boolean, clauses?: ReadonlySet<string>): number {
    let depth = 0;
    let operand = !due;
    let start = false;
    const waiting: string[] = [];
    for (let at = from; at < end; at++) {
        const char = text[at]!;
        if (!code[at]) {
            if (depth === 0 && (char === "\"" || char === "'")) {
                operand = true;
                start = false;
            }
            continue;
        }
        if (/\s/.test(char)) continue;
        if (depth > 0) {
            if (char === "(" || char === "[" || char === "{") depth++;
            else if ((char === ")" || char === "]" || char === "}") && --depth === 0) operand = true;
            continue;
        }
        const word = wordAt(text, code, at);
        if (word !== undefined) {
            if (operand && waiting.length === 0 && stop?.(word)) return at;
            if (blockWords.has(word)) waiting.push(word);
            start = word !== "atomically" && clauses?.has(word) === true && waiting.length === 0;
            operand = start || !blockWords.has(word) && !blockPrefixes.has(word) && !["else", "in", "as", "move", "return"].includes(word);
            at += word.length - 1;
            continue;
        }
        if (char === "{" && start) {
            const close = closeOf(text, code, at);
            if (text[nextCode(text, code, close)] !== ",") return at;
            at = close - 1;
            operand = true;
            start = false;
            continue;
        }
        if (char === "{" && (!operand || waiting.length > 0)) {
            if (operand) waiting.pop();
            at = closeOf(text, code, at) - 1;
            operand = true;
            continue;
        }
        if (char === "{" || char === ";" || char === ")" || char === "]" || char === "}") return at;
        start = char === "," && clauses !== undefined;
        if (char === "(" || char === "[") depth++;
        else if (char === ",") operand = true;
        else if (char !== "?") operand = false;
    }
    return end;
}

/**
 * Where a ghost statement that starts at `from` ends: just past its `;`, just past the block a `by` gives it, or at a
 * bracket that closes what holds it.
 */
function statementEnd(text: string, code: readonly boolean[], from: number, end: number): number {
    let depth = 0;
    let by = false;
    for (let at = from; at < end; at++) {
        if (!code[at]) continue;
        const char = text[at]!;
        if (depth === 0) {
            const word = wordAt(text, code, at);
            if (word !== undefined) {
                by ||= word === "by";
                at += word.length - 1;
                continue;
            }
            if (char === ";") return at + 1;
            if (char === "{" && by) return closeOf(text, code, at);
        }
        if (char === "(" || char === "[" || char === "{") depth++;
        else if (char === ")" || char === "]" || char === "}") {
            if (depth === 0) return at;
            depth--;
        }
    }
    return end;
}

const isWordChar = (char: string | undefined) => char !== undefined && /[A-Za-z0-9_]/.test(char);

/** The word of code that starts at `at`, or undefined when no word starts there. */
function wordAt(text: string, code: readonly boolean[], at: number): string | undefined {
    if (!code[at] || !isWordChar(text[at]) || isWordChar(text[at - 1])) return undefined;
    let end = at;
    while (isWordChar(text[end])) end++;
    return text.slice(at, end);
}

/** The offset of the first code character at or after `from` that isn't white space, or `text.length`. */
function nextCode(text: string, code: readonly boolean[], from: number): number {
    let at = from;
    while (at < text.length && (!code[at] || /\s/.test(text[at]!))) at++;
    return at;
}

/** The offset just past the bracket that closes the one at `open`, counting only code; `text.length` when none does. */
function closeOf(text: string, code: readonly boolean[], open: number): number {
    let depth = 0;
    for (let at = open; at < text.length; at++) {
        if (!code[at]) continue;
        const char = text[at]!;
        if (char === "(" || char === "[" || char === "{") depth++;
        else if ((char === ")" || char === "]" || char === "}") && --depth === 0) return at + 1;
    }
    return text.length;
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
    `${text.slice(0, mutant.start)}${mutant.replacement}${text.slice(mutant.end)}`;

/** A seeded generator in [0, 1): the same seed gives the same sample. */
function random(seed: string): () => number {
    let state = 2166136261;
    for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The index of each of `mutants` in the order `seed` gives them: one mutant of each operator first, then the rest. The
 * same mutants and seed give the same order, so any prefix of it is a sample a rerun can compare with.
 */
export function mutantOrder(mutants: readonly Pick<Mutant, "operator">[], seed: string): number[] {
    const next = random(seed);
    const order = mutants.map((mutant, index) => ({ mutant, index, key: next() }));
    const byOperator = new Map<string, typeof order>();
    for (const entry of order) byOperator.set(entry.mutant.operator, [...byOperator.get(entry.mutant.operator) ?? [], entry]);
    const first = [...byOperator.values()].map(entries => entries.reduce((best, entry) => entry.key < best.key ? entry : best).index);
    const firsts = new Set(first);
    return [...first, ...[...order].sort((left, right) => left.key - right.key).map(entry => entry.index).filter(index => !firsts.has(index))];
}

/**
 * At most `max` of `mutants`, picked by `seed` and returned in file order. Every operator that has a site keeps at least
 * one mutant when `max` allows, so a sample is never all one kind of edit.
 */
export function sampleMutants<T extends Pick<Mutant, "operator">>(mutants: readonly T[], max: number, seed: string): T[] {
    if (mutants.length <= max) return [...mutants];
    return mutantOrder(mutants, seed).slice(0, Math.max(0, max)).sort((left, right) => left - right).map(index => mutants[index]!);
}
