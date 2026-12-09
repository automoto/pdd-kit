import "./support/setup.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { aroundIndex, aroundLookup, deriveEntries, derivingExpansion, readHygiene, readSpan, recordFreeTokens, rustTokens, unmarkedOffset, type Placed } from "../src/backends/verus/derives.ts";
import { implsIn, implTraitWritten } from "../src/backends/verus/expand.ts";
import { maskRust } from "../src/backends/verus/rusttext.ts";
import { assertLinearTime } from "./support/linear-time.ts";

/**
 * record.rs, and what the pinned toolchain's rustc prints for it with `-Zunpretty=expanded,hygiene -Zverbose-internals`
 * (`rustc --edition 2021 --crate-type lib --crate-name record`, with RUSTC_BOOTSTRAP=1), the paths of the standard
 * library's sources as rustc names them when rust-src isn't installed.
 */
const fixtures = fileURLToPath(new URL("./fixtures/verus-derives/", import.meta.url));
const source = () => readFile(`${fixtures}record.rs`, "utf8");
const printed = () => readFile(`${fixtures}record.out`, "utf8");
/** What the same rustc prints for record.rs with `-Zunpretty=expanded` alone, without its record. */
const printedPlain = () => readFile(`${fixtures}record.plain.out`, "utf8");

test("rustc's record names the macro each derive ran and where the code wrote it: core's built-ins by any path, a built-in renamed, a crate's own derive of a built-in's name, and a derive a macro_rules! body writes", async () => {
    const record = readHygiene(await printed());
    assert.ok(record !== undefined, "the record reads");
    const derives = record.expansions.filter(expansion => expansion?.kind === "Derive").map(expansion => {
        const call = expansion!.call!;
        return `${expansion!.name} at ${call.from.join(":")}-${call.to.join(":")}${call.root ? "" : " (a macro wrote it)"} ran ${expansion!.macro?.path}`;
    });
    assert.deepEqual(derives, [
        "Clone at 3:14-3:19 ran core::clone::Clone",
        "PartialEq at 3:21-3:30 ran core::cmp::PartialEq",
        "core::cmp::Eq at 3:32-3:45 ran core::cmp::Eq",
        "Dup at 8:14-8:17 ran core::clone::Clone",
        "Clone at 18:14-18:19 ran record::local::Clone",
        "Clone at 22:42-22:47 (a macro wrote it) ran core::clone::Clone",
        "core::clone::Clone at 27:9-27:31 ran core::clone::Clone",
        "PartialEq at 28:9-28:18 ran core::cmp::PartialEq",
    ]);
    const clone = record.expansions.find(expansion => expansion?.name === "Clone" && expansion.call?.from[0] === 3)!;
    const local = record.expansions.find(expansion => expansion?.name === "Clone" && expansion.call?.from[0] === 18)!;
    const renamed = record.expansions.find(expansion => expansion?.name === "Dup")!;
    assert.equal(renamed.macro?.identity, clone.macro?.identity, "a renamed built-in is the same macro");
    assert.notEqual(local.macro?.identity, clone.macro?.identity, "a crate's own Clone isn't the built-in, by name alone the same");
    assert.match(clone.macro!.identity, /^3760 ~ core\[62e9\]::clone::Clone @ \/rustc\/0ef1bc386059596dada8fb65b50425aab2ea637a\/library\/core\/src\/clone\.rs:289:1: 289:16$/);
    const attribute = record.expansions[clone.parent!]!;
    assert.deepEqual([attribute.kind, attribute.name, attribute.macro?.path, attribute.call?.root], ["Attr", "derive", "core::macros::builtin::derive", true], "it ran under core's own derive attribute, which the code wrote");
});

test("each derived impl in rustc's expansion leads, through the context of its automatically_derived, to the derive that wrote it", async () => {
    const output = await printed();
    const record = readHygiene(output)!;
    const writers = implsIn(output).flatMap(impl => {
        const derive = derivingExpansion(impl.attributes, record);
        return derive === undefined ? [] : [`${implTraitWritten(impl.head)} for ${impl.head.split(" for ").at(-1)} by ${derive.name} (${derive.macro?.path})`];
    });
    assert.deepEqual(writers, [
        "core::clone::Clone for B by Clone (core::clone::Clone)",
        "core::marker::StructuralPartialEq for B by PartialEq (core::cmp::PartialEq)",
        "core::cmp::PartialEq for B by PartialEq (core::cmp::PartialEq)",
        "core::cmp::Eq for B by core::cmp::Eq (core::cmp::Eq)",
        "core::clone::Clone for R by Dup (core::clone::Clone)",
        "core::clone::Clone for L by Clone (record::local::Clone)",
        "core::clone::Clone for M by Clone (core::clone::Clone)",
        "core::clone::Clone for F by core::clone::Clone (core::clone::Clone)",
        "core::marker::StructuralPartialEq for F by PartialEq (core::cmp::PartialEq)",
        "core::cmp::PartialEq for F by PartialEq (core::cmp::PartialEq)",
    ]);
});

test("each derive written in the source sits exactly where rustc's record says the code invoked it, whatever spaces, comments, line breaks and characters come before it", async () => {
    const text = await source();
    const { code } = maskRust(text);
    const lines = text.split("\n");
    /** A place in `text` as rustc prints one: its line, and its column in characters from 1. */
    const place = (offset: number) => {
        const before = text.slice(0, offset).split("\n");
        return `${before.length}:${[...before.at(-1)!].length + 1}`;
    };
    const entries = deriveEntries(code, 0, code.length).map(entry => `${entry.path} at ${place(entry.start)}-${place(entry.end)}`);
    assert.deepEqual(entries, [
        "Clone at 3:14-3:19",
        "PartialEq at 3:21-3:30",
        "core::cmp::Eq at 3:32-3:45",
        "Dup at 8:14-8:17",
        "Clone at 18:14-18:19",
        "Clone at 22:42-22:47",
        "core::clone::Clone at 27:9-27:31",
        "PartialEq at 28:9-28:18",
    ], "the same places the record gives, the derive() of a macro_rules! derive aside, which names none");
    assert.equal(lines[25], "    /*é*/#[derive(", "a character of two bytes comes before the formatted derive");
    assert.deepEqual(deriveEntries(code, 0, code.length).find(entry => entry.start === text.indexOf("core :: clone"))?.name, "Clone", "a path with spaces is read by its last segment");
    assert.deepEqual(deriveEntries("#[my_derive(Clone)] #[derive_more(Clone)]", 0, 41), [], "a word that only contains derive names none");
});

test("an expansion printed with rustc's record reads, impl by impl, as the same expansion printed without it, while a literal's every character, a one-element tuple's comma and where one token ends and the next starts still count", async () => {
    const [annotated, plain] = [await printed(), await printedPlain()];
    const heads = (output: string) => implsIn(output).filter(head => /#\[automatically_derived\b/.test(head.attributes)).map(head => recordFreeTokens(output.slice(head.at, head.end)));
    const [recorded, unrecorded] = [heads(annotated), heads(plain)];
    assert.equal(recorded.length, 10, "the record's expansion holds the ten derived impls");
    assert.deepEqual(recorded, unrecorded);
    assert.notEqual(annotated.includes("/* 442#4 */"), plain.includes("/* 442#4 */"), "one has the record's comments and the other doesn't");
    assert.equal(recordFreeTokens("S { a: 1, }"), recordFreeTokens("S {\n    a: 1\n}"), "a trailing comma before a brace and line breaks change nothing");
    assert.equal(recordFreeTokens("x /* 550#4 */ /* a note */ }"), recordFreeTokens("x }"), "comments are no tokens");
    for (const [one, other, what] of [
        ["f(\"a  b\")", "f(\"a b\")", "two spaces in a string literal"],
        ["f(\"a,}\")", "f(\"a}\")", "a comma in a string literal"],
        ["c == 'a'", "c == ' a'", "a char literal and what isn't one"],
        ["(x,)", "(x)", "a one-element tuple's comma"],
        ["a && b", "a & &b", "logical and, and a bit-and of a reference"],
        ["a..=b", "a.. =b", "an inclusive range, and a range then an equals sign"],
        ["r#\"a\nb\"#", "r#\"a b\"#", "a raw string's line break"],
    ] as const) assert.notEqual(recordFreeTokens(one), recordFreeTokens(other), what);
    assert.deepEqual(rustTokens("fn r#type<'a>(x: &'a u8) -> f64 { 1.5f64 + x.0 as f64 } // done"), ["fn", "r#type", "<", "'a", ">", "(", "x", ":", "&", "'a", "u8", ")", "->", "f64", "{", "1.5f64", "+", "x", ".", "0", "as", "f64", "}"]);
});

test("an offset in a text with marks put in it reads back as the offset of the same character in the text without them, and one inside a mark as none", () => {
    const original = "abcdefghij";
    const marks = [{ at: 0, length: 2 }, { at: 3, length: 3 }, { at: 3, length: 1 }, { at: 10, length: 2 }];
    // The marked text, built one piece at a time, with where each of its characters came from.
    let marked = "";
    const from: (number | undefined)[] = [];
    for (let at = 0; at <= original.length; at++) {
        for (const mark of marks.filter(found => found.at === at)) {
            marked += "#".repeat(mark.length);
            from.push(...Array(mark.length).fill(undefined));
        }
        if (at < original.length) {
            marked += original[at];
            from.push(at);
        }
    }
    assert.equal(marked, "##abc####defghij##");
    const back = unmarkedOffset(marks);
    assert.deepEqual([...marked].map((_, offset) => back(offset)), from);
    assert.equal(back(marked.length), original.length, "the end of the marked text reads back as the end of the text");
});

test("rustc's spans read with their file, lines, columns and whether the code wrote them, and anything that isn't rustc's record reads as none", async () => {
    assert.deepEqual(readSpan("C:\\work\\src\\lib.rs:3:14: 3:19 (#0)"), { file: "C:\\work\\src\\lib.rs", from: [3, 14], to: [3, 19], root: true });
    assert.deepEqual(readSpan("src/lib.rs:22:42: 22:47 (#9)"), { file: "src/lib.rs", from: [22, 42], to: [22, 47], root: false });
    assert.equal(readSpan("no-location (#0)"), undefined);
    const output = await printed();
    assert.equal(readHygiene(output.slice(0, output.indexOf("HygieneData {"))), undefined, "no record");
    assert.equal(readHygiene(output.slice(0, output.indexOf("    syntax_context_data: ["))), undefined, "a record cut short");
    assert.equal(readHygiene(output.replace("            ExpnData {\n", "            ExpnInfo {\n")), undefined, "an entry of another shape");
});

test("the lookup of an attribute around a derive finds one of another macro exactly when one starts at or before the derive and ends at or after it, as a check of every place finds", () => {
    // A generator of small numbers from a fixed seed, so every run checks the same 2,000 cases.
    let seed = 7;
    const next = (below: number) => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed % below;
    };
    for (let round = 0; round < 2_000; round++) {
        const places: Placed<string>[] = Array.from({ length: next(6) }, () => {
            const start = next(20);
            return { start, end: start + next(10), value: next(3) === 0 ? "derive" : `other${next(2)}` };
        });
        const lookup = aroundLookup(places, value => value !== "derive");
        const start = next(25);
        const end = start + next(6);
        const expected = places.filter(place => place.value !== "derive" && place.start <= start && end <= place.end);
        const found = lookup(start, end);
        if (expected.length === 0) assert.equal(found, undefined, JSON.stringify({ places, start, end }));
        else assert.ok(found !== undefined && expected.includes(found), JSON.stringify({ places, start, end, found }));
    }
    assert.equal(aroundLookup([], () => true)(0, 1), undefined, "no places, none around");
});

test("reading rustc's record and a source's derives takes time that grows linearly with them", () => {
    const entry = (count: number) => {
        const code = "#[derive(Clone, core :: cmp :: PartialEq)] pub struct S;\n".repeat(count);
        return () => deriveEntries(code, 0, code.length);
    };
    const record = async (count: number) => {
        const output = await printed();
        const start = output.indexOf("    local_expn_data: [\n") + "    local_expn_data: [\n".length;
        const end = output.indexOf("    ],\n", start);
        const entries = output.slice(start, end);
        const grown = `${output.slice(0, start)}${entries.repeat(count)}${output.slice(end)}`;
        return () => readHygiene(grown);
    };
    assertLinearTime("derive entries", { size: "1,000 types", run: entry(1_000) }, { size: "100,000 types", run: entry(100_000) }, 100);
    const lookups = (count: number) => {
        const places = Array.from({ length: count }, (_, index) => ({ start: index * 10, end: index * 10 + 5, value: index % 2 === 0 }));
        return () => {
            const lookup = aroundLookup(places, value => value);
            for (let index = 0; index < count; index++) lookup(index * 10 + 1, index * 10 + 2);
        };
    };
    assertLinearTime("attributes around derives", { size: "1,000 places and lookups", run: lookups(1_000) }, { size: "100,000 places and lookups", run: lookups(100_000) }, 100);
    const indexed = (count: number) => {
        const places = Array.from({ length: count }, (_, index) => ({ file: "src/lib.rs", start: index * 10, end: index * 10 + 5, value: index % 2 === 0 ? "derive" : "other" }));
        return () => {
            const lookup = aroundIndex(places, value => value);
            for (let index = 0; index < count; index++) lookup("src/lib.rs", index * 10 + 1, index * 10 + 2, "derive");
        };
    };
    assertLinearTime("attribute macros of one file, grouped and looked up", { size: "1,000 attribute macros", run: indexed(1_000) }, { size: "100,000 attribute macros", run: indexed(100_000) }, 100);
    const unmarked = (count: number) => {
        const marks = Array.from({ length: count }, (_, index) => ({ at: index * 10, length: 3 }));
        return () => {
            const back = unmarkedOffset(marks);
            for (let index = 0; index < count; index++) back(index * 13 + 5);
        };
    };
    const lexed = (count: number) => {
        const text = "impl ::core::clone::Clone for S { fn clone(&self) -> Self { S { a: \"x, }\".len() as u8, } } } // c\n".repeat(count);
        return () => rustTokens(text);
    };
    assertLinearTime("an impl's tokens", { size: "1,000 impls", run: lexed(1_000) }, { size: "100,000 impls", run: lexed(100_000) }, 100);
    assertLinearTime("offsets read back through marks", { size: "1,000 marks", run: unmarked(1_000) }, { size: "100,000 marks", run: unmarked(100_000) }, 100);
    return Promise.all([record(10), record(1_000)]).then(([small, large]) => {
        assertLinearTime("rustc's record", { size: "10 copies", run: small }, { size: "1,000 copies", run: large }, 100);
    });
});
