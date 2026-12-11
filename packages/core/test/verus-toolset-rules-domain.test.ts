import { test } from "node:test";
import assert from "node:assert/strict";

import { bundleOf, headerOf, keyOf, lookup, toolchainArchives, trimmedEnd, tripleOf, valueOf } from "../src/backends/verus/toolset-rules.ts";

// The toolset rules read a channel manifest a line at a time, as scripts/tools/verus/pins.mjs's regular expressions read
// it before them. The domain is the one manifest whose SHA-256 the code pins: ASCII lines, each ending in at most spaces,
// tabs and a carriage return. These check the rules against those expressions, kept here, on generated manifests in
// that domain, and the platform tables against the ones pins.mjs held.

const oldTriples: Record<string, string> = {
    "linux-x64": "x86_64-unknown-linux-gnu",
    "linux-arm64": "aarch64-unknown-linux-gnu",
    "darwin-arm64": "aarch64-apple-darwin",
    "darwin-x64": "x86_64-apple-darwin",
    "win32-x64": "x86_64-pc-windows-msvc",
    "win32-arm64": "aarch64-pc-windows-msvc",
};
const oldBundles: Record<string, string> = {
    "linux-x64": "x86-linux",
    "linux-arm64": "arm64-linux",
    "darwin-arm64": "arm64-macos",
    "darwin-x64": "x86-macos",
    "win32-x64": "x86-win",
    "win32-arm64": "arm64-win",
};

/** pins.mjs's reading of a manifest's sections before the rules. */
function oldSections(lines: string[]) {
    const sections = new Map<string, Map<string, string>>();
    let current: Map<string, string> | undefined;
    for (const line of lines) {
        const header = /^\[(.+)\]\s*$/.exec(line);
        if (header) {
            current = new Map();
            sections.set(header[1]!, current);
        } else if (current) {
            const pair = /^([a-z_]+) = "(.*)"\s*$/.exec(line) ?? /^([a-z_]+) = (true|false)\s*$/.exec(line);
            if (pair) current.set(pair[1]!, pair[2]!);
        }
    }
    return sections;
}

/** pins.mjs's components before the rules, or its failure, as the rules name it. */
function oldComponents(lines: string[], triple: string) {
    const sections = oldSections(lines);
    const renamed = (name: string) => sections.get(`renames.${name}`)?.get("to") ?? name;
    const components = [["rustc", triple], ["cargo", triple], ["rust-std", triple], ["rust-src", '"*"'], [renamed("rustfmt"), triple], [renamed("clippy"), triple]] as const;
    const out: { name: string; url: string; sha256: string }[] = [];
    for (const [k, [name, target]] of components.entries()) {
        const section = sections.get(`pkg.${name}.target.${target}`);
        if (section?.get("available") !== "true") return { status: "unavailable", failed: k, failedName: name, out };
        const url = section.get("xz_url") ?? section.get("url");
        const sha256 = section.get("xz_hash") ?? section.get("hash");
        if (!url || !/^[0-9a-f]{64}$/.test(sha256 ?? "")) return { status: "unlisted", failed: k, failedName: name, out };
        out.push({ name, url, sha256: sha256! });
    }
    return { status: "listed", failed: 0, failedName: "", out };
}

/** A seeded generator (mulberry32), so a failure names inputs that can be run again. */
function generator(seed: number) {
    let state = seed >>> 0;
    return (n: number) => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) % n;
    };
}

const triple = "x86_64-unknown-linux-gnu";
const hex = "0123456789abcdef";

/** A manifest of the rust channel's shape, with every way a line or a section can vary in the domain. */
function manifest(next: (n: number) => number): string[] {
    const lines: string[] = [];
    const end = () => ["", " ", "\t", "\r", " \r", "  "][next(6)]!;
    const hash = () => {
        if (next(6) === 0) return "nothex";
        const digits = Array.from({ length: next(8) === 0 ? 63 : 64 }, () => hex[next(16)]!);
        if (next(6) === 0) digits[next(digits.length)] = "gGz-"[next(4)]!;
        return digits.join("");
    };
    const names = ["rustc", "cargo", "rust-std", "rust-src", "rustfmt", "rustfmt-preview", "clippy", "clippy-preview", "miri"];
    const renameRustfmt = next(2) === 0;
    const renameClippy = next(2) === 0;
    if (renameRustfmt) lines.push(`[renames.rustfmt]${end()}`, `to = "rustfmt-preview"${end()}`);
    if (renameClippy) lines.push(`[renames.clippy]${end()}`, `to = "clippy-preview"${end()}`);
    // Half the manifests list every component the toolchain needs, as the real one does, each perhaps spoiled once.
    if (next(2) === 0) {
        const needed = [["rustc", triple], ["cargo", triple], ["rust-std", triple], ["rust-src", '"*"'], [renameRustfmt ? "rustfmt-preview" : "rustfmt", triple], [renameClippy ? "clippy-preview" : "clippy", triple]];
        for (const [name, target] of needed) {
            lines.push(`[pkg.${name}.target.${target}]${end()}`, `available = ${next(30) === 0 ? "false" : "true"}${end()}`);
            if (next(2) === 0) lines.push(`url = "https://static.rust-lang.org/dist/${name}.tar.gz"${end()}`, `hash = "${next(30) === 0 ? "nothex" : Array.from({ length: 64 }, () => hex[next(16)]!).join("")}"${end()}`);
            if (next(2) === 0 || lines.at(-1)!.startsWith("available")) lines.push(`xz_url = "https://static.rust-lang.org/dist/${name}.tar.xz"${end()}`, `xz_hash = "${Array.from({ length: 64 }, () => hex[next(16)]!).join("")}"${end()}`);
        }
    }
    for (let s = 0; s < 4 + next(10); s++) {
        const name = names[next(names.length)]!;
        const target = name === "rust-src" || next(5) === 0 ? '"*"' : next(4) === 0 ? "aarch64-apple-darwin" : triple;
        lines.push(next(10) === 0 ? `# comment ${s}` : `[pkg.${name}.target.${target}]${end()}`);
        for (let k = 0; k < 1 + next(6); k++) {
            const key = ["available", "url", "hash", "xz_url", "xz_hash", "version", "Url", "x_y", "a"][next(9)]!;
            const value = key === "available" ? (next(4) === 0 ? "false" : "true")
                : key.endsWith("hash") ? hash()
                : next(8) === 0 ? "" : `https://static.rust-lang.org/dist/${name}-${s}-${k}.tar.xz`;
            const form = next(12);
            lines.push(form === 0 ? `${key}="${value}"` : form === 1 ? `${key} = ${value}` : key === "available" && next(2) === 0 ? `${key} = ${value}${end()}` : `${key} = "${value}"${end()}`);
        }
        if (next(6) === 0) lines.push("");
        if (next(4) === 0) lines.push(["a]", "]", "[", "[]", "[a", "a[b]", " [a]", "x = [y]", "[a] b", "[[a]]"][next(10)]!);
        if (next(4) === 0) {
            const key = ["a", "x", "url", "hash", "available"][next(5)]!;
            lines.push([`${key} : "v"`, `${key} - true`, `${key}  = "v"`, `${key} ="v"`, `${key} = "v`, `${key} = "`, `${key} = 'v'`, `${key} = "v" x`, `${key}=true`, `${key} = True`][next(10)]!);
        }
    }
    return lines;
}

test("tripleOf and bundleOf are the tables pins.mjs held, and name no other platform", () => {
    for (const platform of [...Object.keys(oldTriples), "linux-x64-musl", "linux-arm64-musl", "", "darwin", "win32"]) {
        assert.equal(tripleOf(platform), oldTriples[platform] ?? "", platform);
        assert.equal(bundleOf(platform), oldBundles[platform] ?? "", platform);
    }
});

test("trimmedEnd, headerOf, keyOf and valueOf read each line as pins.mjs's expressions did", () => {
    const next = generator(3);
    for (let i = 0; i < 300; i++) {
        for (const line of manifest(next)) {
            assert.equal(trimmedEnd(line, line.length), line.replace(/\s*$/, "").length, JSON.stringify(line));
            const header = /^\[(.+)\]\s*$/.exec(line);
            assert.equal(headerOf(line), header ? header[1] : "", JSON.stringify(line));
            if (header) continue;
            const pair = /^([a-z_]+) = "(.*)"\s*$/.exec(line) ?? /^([a-z_]+) = (true|false)\s*$/.exec(line);
            assert.equal(keyOf(line), pair ? pair[1] : "", JSON.stringify(line));
            if (pair) assert.equal(valueOf(line), pair[2], JSON.stringify(line));
        }
    }
});

test("lookup gives each section's key the value pins.mjs's sections gave it", () => {
    const next = generator(5);
    for (let i = 0; i < 300; i++) {
        const lines = manifest(next);
        const sections = oldSections(lines);
        for (const header of [...sections.keys(), "pkg.none.target.none", ""]) {
            for (const key of ["available", "url", "hash", "xz_url", "xz_hash", "to", "version", ""]) {
                const old = sections.get(header)?.get(key);
                assert.deepEqual(lookup(lines, header, key), { found: old !== undefined, value: old ?? "" }, JSON.stringify([header, key]));
            }
        }
    }
});

test("toolchainArchives takes the components pins.mjs took, or stops at the same one, and reads no manifest that isn't the pinned one", () => {
    const next = generator(7);
    const counts = { listed: 0, unavailable: 0, unlisted: 0 };
    for (let i = 0; i < 3000; i++) {
        const lines = manifest(next);
        const old = oldComponents(lines, triple);
        const rules = toolchainArchives(lines, "a".repeat(64), "a".repeat(64), triple);
        counts[old.status as keyof typeof counts]++;
        assert.equal(rules.status, old.status);
        assert.deepEqual([rules.failed, rules.failedName], [old.failed, old.failedName]);
        if (old.status === "listed") assert.deepEqual(rules.names.map((name, k) => ({ name, url: rules.urls[k], sha256: rules.hashes[k] })), old.out);
        assert.deepEqual(toolchainArchives(lines, "a".repeat(64), "b".repeat(64), triple), { status: "hash", failed: 0, failedName: "", names: [], urls: [], hashes: [] });
    }
    assert.ok(counts.listed > 0 && counts.unavailable > 0 && counts.unlisted > 0, JSON.stringify(counts));
});

test("toolchainArchives reads a manifest longer than the real one without running out of stack, as pins.mjs did", () => {
    const next = generator(11);
    const lines: string[] = [];
    while (lines.length < 30_000) lines.push(...manifest(next));
    // The last word on every component the toolchain needs, as the real manifest's sections are, so every one is read.
    for (const [name, target] of [["rustc", triple], ["cargo", triple], ["rust-std", triple], ["rust-src", '"*"'], ["rustfmt-preview", triple], ["clippy-preview", triple], ["rustfmt", triple], ["clippy", triple]]) {
        lines.push(`[pkg.${name}.target.${target}]`, "available = true", `xz_url = "https://static.rust-lang.org/dist/${name}.tar.xz"`, `xz_hash = "${"ab".repeat(32)}"`);
    }
    const old = oldComponents(lines, triple);
    assert.equal(old.status, "listed");
    const rules = toolchainArchives(lines, "a".repeat(64), "a".repeat(64), triple);
    assert.equal(rules.status, "listed");
    assert.deepEqual(rules.names.map((name, k) => ({ name, url: rules.urls[k], sha256: rules.hashes[k] })), old.out);
});
