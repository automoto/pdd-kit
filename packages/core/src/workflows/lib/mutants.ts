/**
 * Source mutants for judging a formal spec: small, single edits to a file (a relational, arithmetic or logical operator
 * swapped, a boolean flipped, a constant moved by one, a negation dropped, and in TLA+ a conjunct dropped) that a strong
 * spec, its SPOTs, its tests or its differential harness should notice. Edits never land inside a comment or a string.
 * The list is deterministic for a file's text: the same text gives the same mutants, in the same order, with the same ids.
 */

import type { MutationKind } from "./verdicts.ts";

/**
 * The comment and string syntax a file's mutants are found under, by its extension. TypeScript and C# are C-like, and each
 * also has a spec written where a comment or a string would be: LemmaScript's `//@` lines in TypeScript, and pal-csharp's
 * spec attributes in C#.
 */
export type MutantLanguage = "c-like" | "typescript" | "csharp" | "lean" | "tla" | "python" | "fstar";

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
    rs: "c-like", c: "c-like", h: "c-like", cc: "c-like", cpp: "c-like", cs: "csharp", ts: "typescript", tsx: "c-like", js: "c-like", mjs: "c-like", cjs: "c-like", go: "c-like", java: "c-like", dfy: "c-like",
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
 * own file: a LemmaScript `//@` line, from its `//@` to its end, and a pal-csharp spec attribute's string, quotes included.
 */
function masks(text: string, language: MutantLanguage): { code: boolean[]; spec: boolean[] } {
    const mask = new Array<boolean>(text.length).fill(true);
    const spec = new Array<boolean>(text.length).fill(false);
    const hide = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) mask[at] = false; };
    const mark = (from: number, to: number) => { for (let at = from; at < to && at < text.length; at++) spec[at] = true; };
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
