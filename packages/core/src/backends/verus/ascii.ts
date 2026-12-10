/**
 * Verus's `--log vir` panics on an identifier that isn't ASCII, such as `fn 未验证`, and leaves a partial log. The vir tool
 * then reads a renamed copy of the crate instead: each non-ASCII identifier becomes an ASCII stand-in in the copy, and every
 * line the tool prints maps the stand-ins back, so the account names the source's own identifiers. Only the code is
 * renamed: a word in a char or string literal or a comment (`'é'`, `"café"`, `// café`) is text, not an identifier, and
 * the copy keeps it as the source writes it.
 */
import { readBack, toStandInPoints } from "./ascii-rules.ts";
import { maskRust } from "./rusttext.ts";

const identifier = /[\p{ID_Start}_][\p{ID_Continue}]*/gu;
const nonAscii = /[^\x00-\x7F]/;

/** Each distinct identifier in the code of `texts` (see maskRust) that has a non-ASCII character, mapped to a stand-in no source uses. */
export function asciiStandIns(texts: readonly string[]): Map<string, string> {
    const found = new Set<string>();
    for (const text of texts) for (const match of maskRust(text).code.matchAll(identifier)) if (nonAscii.test(match[0])) found.add(match[0]);
    const taken = (name: string) => texts.some(text => text.includes(name));
    const standIns = new Map<string, string>();
    let next = 0;
    for (const name of [...found].sort()) {
        let standIn: string;
        do standIn = `pdd_kit_ident_${next++}`; while (taken(standIn));
        standIns.set(name, standIn);
    }
    return standIns;
}

const identifierStart = /^[\p{ID_Start}_]$/u;
const identifierPart = /^\p{ID_Continue}$/u;

/** The distinct code points of `points` that can start an identifier, and those that can continue one. */
function identifierTables(points: readonly string[]): { startChars: string[]; partChars: string[] } {
    const distinct = [...new Set(points)];
    return { startChars: distinct.filter(point => identifierStart.test(point)), partChars: distinct.filter(point => identifierPart.test(point)) };
}

/**
 * Rust source `text` with each identifier of its code in `standIns` replaced by its stand-in, whole identifiers only;
 * its literals and comments stay as written.
 */
export function toStandIns(text: string, standIns: ReadonlyMap<string, string>): string {
    const { code } = maskRust(text);
    const points = Array.from(text);
    const masked: boolean[] = [];
    let at = 0;
    for (const point of points) {
        masked.push(code.slice(at, at + point.length) !== point);
        at += point.length;
    }
    const { startChars, partChars } = identifierTables(points);
    const keys = [...standIns.keys()];
    const names = keys.map(name => Array.from(name));
    const index = new Map(keys.map((name, place) => [name, place]));
    const replaced = toStandInPoints(points, masked, startChars, partChars, names, index, [...standIns.values()].map(standIn => Array.from(standIn)));
    return replaced.join("");
}

/** `text` with each stand-in replaced by the identifier it stands for. */
export function fromStandIns(text: string, standIns: ReadonlyMap<string, string>): string {
    const points = Array.from(text);
    const names = [...standIns.keys()].map(name => Array.from(name));
    const { partChars } = identifierTables([...points, ...names.flat()]);
    return readBack(points, partChars, names, [...standIns.values()].map(standIn => Array.from(standIn))).join("");
}
