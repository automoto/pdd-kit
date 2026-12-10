import { test } from "node:test";
import assert from "node:assert/strict";

import { channelOf, entryStep, linkStep, rustFiles, stepVerdict, trustLine, type RefuteOutcome } from "../src/backends/verus/backend-rules.ts";

// The Verus backend rules' proof reads a string as Lean's, a list of Unicode characters, which holds every well-formed
// string and no lone surrogate, and counts characters where Node counts UTF-16 code units. These check the rules in Node
// against what index.ts computed before them, on names the proof can't hold (lone and reversed surrogates) as well as
// astral characters, every name the walk skips, and names that end in .rs, .rsx or rs.
const names = ["", "rs", ".rs", "a.rs", "lib.rs", "a.rsx", "a.RS", "target", ".git", "node_modules", ".lake", "targets", ".gitx", "src", "Cargo.toml",
    "😀.rs", "a.r😀", "\uD83D.rs", "a.rs\uDE00", "\uDE00\uD83D", "é.rs", "e\u0301.rs", "-", "a-b", "😀-x", "a-😀-b", "😀r", "x😀", "1.100.0-x86_64-unknown-linux-gnu", "nightly", "-x", "x-"];

test("channelOf is the text before the first dash, as split('-')[0] gave it", () => {
    for (const name of names) assert.equal(channelOf(name), name.split("-")[0], JSON.stringify(name));
});

test("rustFiles keeps the names that end in .rs, in order, as filter(endsWith('.rs')) did", () => {
    assert.deepEqual(rustFiles([...names]), names.filter(name => name.endsWith(".rs")));
    for (const name of names) assert.deepEqual(rustFiles([name, name]), name.endsWith(".rs") ? [name, name] : [], JSON.stringify(name));
});

type Kind = "folder" | "file" | "link" | "other";

/** What crateRefutes did with an entry before the rules, as its branches read, and whether it statted the entry's link. */
function before(name: string, kind: Kind, linkToFolder: boolean) {
    if ([".git", "target", "node_modules", ".lake"].includes(name)) return { step: "skip", statted: false };
    const rust = name.endsWith(".rs");
    if (kind === "folder") return { step: "walk", statted: false };
    if (kind === "file") return { step: rust ? "read" : "pass", statted: false };
    if (kind === "link") return { step: rust || linkToFolder ? "refuseLink" : "pass", statted: true };
    return { step: rust ? "refuseOther" : "pass", statted: false };
}

/** What crateRefutes does with an entry through the rules: a link is statted, and linkStep asked, only on entryStep's statLink. */
function after(name: string, kind: Kind, linkToFolder: boolean) {
    const step = entryStep(name, kind);
    return step === "statLink" ? { step: linkStep(name, linkToFolder), statted: true } : { step, statted: false };
}

test("entryStep and linkStep do with each entry what crateRefutes's branches did, statting the same links", () => {
    for (const name of names) {
        for (const kind of ["folder", "file", "link", "other"] as const) {
            for (const linkToFolder of [false, true]) assert.deepEqual(after(name, kind, linkToFolder), before(name, kind, linkToFolder), JSON.stringify([name, kind, linkToFolder]));
        }
    }
});

test("stepVerdict gives the exit status verusCheckStep gave at each of its returns", () => {
    const exit = { pass: 0, fail: 1, unjudged: 125, interrupted: null } as const;
    const outcomes: RefuteOutcome[] = ["refuted", "verified", "unattributed", "interrupted"];
    for (const outcome of outcomes) {
        for (const listed of [false, true]) {
            for (const found of [false, true]) {
                assert.equal(exit[stepVerdict(2, 3, listed, found, outcome)], 1, "a test the checks can't read fails it");
                assert.equal(exit[stepVerdict(0, 0, listed, found, outcome)], 0, "no refuted test passes it");
                const later = !listed || !found ? 125 : { refuted: 0, verified: 1, unattributed: 125, interrupted: null }[outcome];
                assert.equal(exit[stepVerdict(0, 3, listed, found, outcome)], later, JSON.stringify([listed, found, outcome]));
            }
        }
    }
});

test("trustLine is the line verusProveFor wrote", () => {
    for (const files of [[], ["src/lib.rs"]]) {
        assert.equal(trustLine(files.length > 0), `if [ -s trusted.txt ]; then pdd-kit tool verus trust --crate . --expect trusted.txt; else pdd-kit tool verus trust --crate .${files.length ? ' --files "$files"' : ""}; fi`);
    }
});
