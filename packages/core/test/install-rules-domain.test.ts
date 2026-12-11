import { test } from "node:test";
import assert from "node:assert/strict";

import { glibcAllows, glibcAtLeast, installRemedy, isPortableName } from "../src/backends/install-rules.ts";

// The install rules' proof reads a version's fields as Lean's integers, which hold any number of digits, and a string
// as Lean's, a list of Unicode characters. These check the rules in Node against what install.ts computed before them:
// equal on versions of digit fields, the domain a pin or this machine gives, and never at least where the old reading
// wasn't, outside it (spaces, signs, exponents, hex, letters, astral characters and lone surrogates).

/** What install.ts read a glibc comparison as before the rules. */
function oldAtLeast(version: string, floor: string): boolean {
    const [have, need] = [version, floor].map(text => text.split(".").map(Number));
    for (let index = 0; index < Math.max(have!.length, need!.length); index++) {
        const [a, b] = [have![index] ?? 0, need![index] ?? 0];
        if (a !== b) return a > b;
    }
    return true;
}

/** What artifactInstall decided before the rules: the highest floor, then the machine's glibc against it. */
function oldAllows(host: string | undefined, floors: string[]): boolean {
    if (floors.length === 0) return true;
    const floor = floors.reduce((a, b) => oldAtLeast(a, b) ? a : b);
    return host !== undefined && oldAtLeast(host, floor);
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

const named = ["", "0", "2", "2.0", "2.38", "2.4", "2.38.1", "2.038", "02.38", "2.", ".38", "2..38", ".", "..", "999999999999999.1", "2.17", "2.39", "2.19", "2.20", "9", "10", "100.0.1"];

function domainVersions(): string[] {
    const next = generator(7);
    const versions = [...named];
    for (let i = 0; i < 3000; i++) {
        const fields = Array.from({ length: 1 + next(4) }, () => next(5) === 0 ? "" : String(next(5) === 0 ? next(1000) : next(40)).padStart(1 + next(2), "0"));
        versions.push(fields.join("."));
    }
    return versions;
}

const outside = [" 2.38", "2.38 ", "+2.38", "-2.38", "2e1.38", "0x2.38", "2.x", "x", "2.38-1", "Infinity", "2.😀", "2.\uD83D", "2.\uDE00\uD83D", "٢.٣٨", "2,38"];

test("glibcAtLeast reads versions of digit fields as split('.').map(Number) did", () => {
    const versions = domainVersions();
    const next = generator(11);
    for (let i = 0; i < 6000; i++) {
        const [a, b] = [versions[next(versions.length)]!, versions[next(versions.length)]!];
        assert.equal(glibcAtLeast(a, b), oldAtLeast(a, b), JSON.stringify([a, b]));
    }
    for (const a of named) for (const b of named) assert.equal(glibcAtLeast(a, b), oldAtLeast(a, b), JSON.stringify([a, b]));
});

test("generated versions differ: the comparison sees fields of one to three digits, in versions of one to four fields", () => {
    const versions = domainVersions();
    assert.ok(new Set(versions).size > 2000, String(new Set(versions).size));
    assert.ok(versions.some(version => version.split(".").length === 4));
    assert.ok(versions.some(version => version.split(".").some(field => field.length === 3)));
});

test("a version as long as any string reads in one pass, without the stack: 20,000 leading zeros, and 20,000 fields", () => {
    const zeros = `${"0".repeat(20_000)}2`;
    assert.equal(glibcAtLeast(zeros, "2"), true);
    assert.equal(glibcAtLeast(zeros, "3"), false);
    assert.equal(glibcAtLeast("2", zeros), true);
    assert.equal(oldAtLeast(zeros, "2"), true);
    const fields = Array.from({ length: 20_000 }, () => "1").join(".");
    assert.equal(glibcAtLeast(fields, `${fields}.1`), false);
    assert.equal(glibcAtLeast(`${fields}.1`, fields), true);
    assert.equal(glibcAtLeast(`${"0.".repeat(15_000)}1`, `${"0.".repeat(15_000)}0`), true);
    assert.equal(oldAtLeast(`${"0.".repeat(15_000)}1`, `${"0.".repeat(15_000)}0`), true);
    assert.equal(glibcAllows(true, zeros, ["2", "1.9"]), true);
});

test("outside that domain, glibcAtLeast takes a version as at least another only where the old reading did", () => {
    for (const a of [...named, ...outside]) {
        for (const b of [...named, ...outside]) {
            if (glibcAtLeast(a, b)) assert.ok(oldAtLeast(a, b), JSON.stringify([a, b]));
        }
    }
    assert.equal(glibcAtLeast(" 2.38", "2.38"), false, "a field Number would read with its space is unreadable");
    assert.equal(glibcAtLeast("2.38", "2.38-1"), false);
});

test("glibcAllows decides as the highest floor against the machine's glibc did", () => {
    const versions = domainVersions();
    const next = generator(13);
    for (let i = 0; i < 3000; i++) {
        const floors = Array.from({ length: next(4) }, () => versions[next(versions.length)]!);
        const host = next(10) === 0 ? undefined : versions[next(versions.length)]!;
        assert.equal(glibcAllows(host !== undefined, host ?? "", floors), oldAllows(host, floors), JSON.stringify([host, floors]));
    }
});

test("installRemedy's text is the one install.ts wrote", () => {
    const next = generator(17);
    const hostNames = ["github.com", "apt.llvm.org", "registry.npmjs.org", "😀.example", ""];
    for (let i = 0; i < 200; i++) {
        const hosts = Array.from({ length: next(4) }, () => hostNames[next(hostNames.length)]!);
        const remedy = next(3) === 0 ? undefined : ["run this again online", "", "install it yourself"][next(3)];
        const platform = (["linux", "win32", "darwin"] as const)[next(3)]!;
        const network = `Its install downloads from ${hosts.join(", ")}: when a network or sandbox blocks them, allow them; otherwise ${remedy ?? "check the network, or install it with pdd-setup"}. Then run this again.`;
        const old = platform !== "win32" ? network : `This is Windows, and its install ran here as it is: when what it said is pal 124d56f8 itself not installing on Windows, check this unit on Linux, such as in WSL. ${network}`;
        assert.equal(installRemedy("pal", "124d56f8", hosts, remedy !== undefined, remedy ?? "", platform === "win32"), old, JSON.stringify([hosts, remedy, platform]));
    }
});

test("isPortableName takes exactly the names of lowercase ASCII letters, digits and . _ - + that don't end in . and aren't a Windows device name", () => {
    const reference = (name: string) => /^[a-z0-9._+-]+$/.test(name) && !name.endsWith(".") && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(name);
    const named = ["", ".", "..", "a", "verus", "CON", "con", "cOn.txt", "CON.", "CONX", "xCON", "nul.tar.gz", "COM0", "com9", "COM10", "LPT1.x", "lpt", "AUX", "PRN", "1.2.", "1.2 ", " 1", "a b", "a:b", "a<b", "a|b", "a?b", "a*b", "a\"b", "a/b", "a\\b", "x+y_z", "v4.34.0", "é", "😀", "\uD83D", "a\tb", "Widget", "WIDGET", "a".repeat(300), `${"a".repeat(299)}.`];
    for (const name of named) assert.equal(isPortableName(name), reference(name), JSON.stringify(name));
    const next = generator(19);
    const alphabet = ["a", "Z", "0", "9", ".", "_", "-", "+", " ", ":", "*", "c", "o", "n", "C", "O", "N", "l", "p", "t", "1", "é", "\uDE00"];
    for (let i = 0; i < 5000; i++) {
        const name = Array.from({ length: next(7) }, () => alphabet[next(alphabet.length)]!).join("");
        assert.equal(isPortableName(name), reference(name), JSON.stringify(name));
    }
});
