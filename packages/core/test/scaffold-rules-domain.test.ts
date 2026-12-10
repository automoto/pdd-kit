import { test } from "node:test";
import assert from "node:assert/strict";

import { isSpace, passes, tableEnd, tableStart, trimmed } from "../src/backends/verus/scaffold-rules.ts";
import { manifestInPlace, rootWithSpecModule } from "../src/backends/verus/scaffold.ts";

// The scaffold rules' proof reads a string as Lean's, a list of Unicode characters, which holds every well-formed string
// and no lone surrogate, and it counts characters where Node counts UTF-16 code units. These check the rules in Node
// against what scaffold read a manifest's lines with before, the regular expressions below and String.prototype.trim, on
// lines the proof can't hold (lone and reversed surrogates) as well as astral characters, every white space character,
// and a CR, LS or PS at a line's end, as a CRLF file has. The rules split a manifest only at \n: a CR, LS or PS inside a
// line, which TOML doesn't allow, is a character of the line to them, where the multiline regular expressions began a
// new line there.
const before = {
    vstd: /^\s*vstd\s*[=.]/m,
    verifyTrue: /^\s*verify\s*=\s*true\s*$/m,
    verifySet: /^\s*verify\s*=/m,
    workspaceTrue: /^\s*workspace\s*=\s*true/m,
    unexpectedCfgs: /^\s*unexpected_cfgs\s*=/m,
    package: /^\s*\[package\]\s*$/m,
    opensTable: /^\s*\[/,
};

const spaces = [..." \t\u000b\u000c\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"];
const pieces = ["vstd", "vstdx", "verify", "workspace", "unexpected_cfgs", "pdd_refute", "true", "false", "=", ".", "[", "]", "[package]", "#", "x", "\"0.1\"", "😀", "\uD83D", "\uDE00", "é", "e\u0301", ...spaces, ...spaces];
const ends = ["", "", "", "\r", "\u2028", "\u2029", " \r"];

/** A seeded generator, so a failure names a line that can be run again. */
function random(seed: number) {
    let state = seed >>> 0;
    return (n: number) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state % n;
    };
}

function lines(): string[] {
    const next = random(30062);
    const made = [
        "", " ", "vstd = \"0.1\"", "  vstd.workspace = true", "vstd", "verify = true", "verify=true\t", "verify = true # on", "verify = false",
        "workspace = true", "workspace=truex", "unexpected_cfgs = { level = \"warn\" }", "[package]", " [package] \u00a0", "[packages]", "\ufeff[package]",
        "  [lints]", "\uD800vstd = 1", "vstd\uDC00= 1", "verify = true\r", "verify = true\u2028", "😀vstd = 1",
    ];
    for (let i = 0; i < 6000; i++) {
        let line = "";
        for (let n = next(9); n > 0; n--) line += pieces[next(pieces.length)];
        // A CR, LS or PS only at the end, where TOML's CRLF puts one.
        made.push(line.replace(/[\r\u2028\u2029]/g, " ") + ends[next(ends.length)]);
    }
    return made;
}

test("isSpace is JavaScript's \\s on every UTF-16 code unit", () => {
    for (let unit = 0; unit < 0x10000; unit++) {
        const c = String.fromCharCode(unit);
        assert.equal(isSpace(c), /\s/.test(c), `U+${unit.toString(16)}`);
    }
});

test("trimmed is String.prototype.trim, and each line test is the regular expression scaffold read the line with before", () => {
    for (const line of lines()) {
        const shown = JSON.stringify(line);
        assert.equal(trimmed(line), line.trim(), shown);
        assert.equal(passes(line, "sets", "vstd", "=."), before.vstd.test(line), `vstd ${shown}`);
        assert.equal(passes(line, "trueLine", "verify", ""), before.verifyTrue.test(line), `verify = true ${shown}`);
        assert.equal(passes(line, "sets", "verify", "="), before.verifySet.test(line), `verify = ${shown}`);
        assert.equal(passes(line, "true", "workspace", ""), before.workspaceTrue.test(line), `workspace ${shown}`);
        assert.equal(passes(line, "sets", "unexpected_cfgs", "="), before.unexpectedCfgs.test(line), `unexpected_cfgs ${shown}`);
        assert.equal(passes(line, "holds", "pdd_refute", ""), line.includes("pdd_refute"), `pdd_refute ${shown}`);
        assert.equal(tableStart([line], "package") === 0, before.package.test(line), `[package] ${shown}`);
        assert.equal(tableEnd(["[t]", line], 0) === 1, before.opensTable.test(line), `opens a table ${shown}`);
    }
});

/** scaffold's manifest edit before the rules, word for word, as the oracle the rules are checked against. */
const legacyLintLine = "unexpected_cfgs = { level = \"warn\", check-cfg = ['cfg(verus_only)', 'cfg(verus_keep_ghost)', 'cfg(pdd_refute, values(any()))'] }";
function legacyTable(text: string, header: string): { start: number; end: number; body: string } | undefined {
    const lines = text.split("\n");
    const at = lines.findIndex(line => line.trim() === `[${header}]`);
    if (at === -1) return undefined;
    let end = at + 1;
    while (end < lines.length && !/^\s*\[/.test(lines[end]!)) end++;
    return { start: at, end, body: lines.slice(at + 1, end).join("\n") };
}
function legacyAddToTable(text: string, header: string, line: string): string {
    const found = legacyTable(text, header);
    if (found === undefined) return `${text.trimEnd()}\n\n[${header}]\n${line}\n`;
    const lines = text.split("\n");
    lines.splice(found.start + 1, 0, line);
    return lines.join("\n");
}
function legacyManifestInPlace(text: string, vstdLine: string): { text: string; added: string[]; notes: string[] } {
    let out = text;
    const added: string[] = [];
    const notes: string[] = [];
    if (!/^\s*vstd\s*[=.]/m.test(legacyTable(out, "dependencies")?.body ?? "")) {
        out = legacyAddToTable(out, "dependencies", vstdLine);
        added.push(`the dependency ${vstdLine}`);
    }
    const metadata = legacyTable(out, "package.metadata.verus");
    if (!/^\s*verify\s*=\s*true\s*$/m.test(metadata?.body ?? "")) {
        if (/^\s*verify\s*=/m.test(metadata?.body ?? "")) notes.push("[package.metadata.verus] sets verify to something other than true: Verus checks nothing in the crate until it is true");
        else {
            out = legacyAddToTable(out, "package.metadata.verus", "verify = true");
            added.push("verify = true under [package.metadata.verus]");
        }
    }
    const lints = legacyTable(out, "lints");
    const rust = legacyTable(out, "lints.rust");
    if (/^\s*workspace\s*=\s*true/m.test(lints?.body ?? "")) notes.push(`the crate takes its lints from its workspace: add 'cfg(verus_only)', 'cfg(verus_keep_ghost)' and 'cfg(pdd_refute, values(any()))' to check-cfg of unexpected_cfgs under the workspace's [workspace.lints.rust], or a plain build warns about them`);
    else if (rust === undefined) {
        out = legacyAddToTable(out, "lints.rust", legacyLintLine);
        added.push("the cfg lint for verus_only, verus_keep_ghost and pdd_refute under [lints.rust]");
    } else if (!rust.body.includes("pdd_refute")) {
        if (/^\s*unexpected_cfgs\s*=/m.test(rust.body)) notes.push("[lints.rust] already sets unexpected_cfgs: add 'cfg(verus_only)', 'cfg(verus_keep_ghost)' and 'cfg(pdd_refute, values(any()))' to its check-cfg, or a plain build warns about them");
        else {
            out = legacyAddToTable(out, "lints.rust", legacyLintLine);
            added.push("the cfg lint for verus_only, verus_keep_ghost and pdd_refute under [lints.rust]");
        }
    }
    return { text: out.endsWith("\n") ? out : `${out}\n`, added, notes };
}

const vstdLine = "vstd = { git = \"https://github.com/verus-lang/verus\", rev = \"0\" }";

test("manifestInPlace edits and notes every generated manifest as scaffold did before, where TOML has a line break only at \\n", () => {
    const next = random(62062);
    const headers = ["[package]", "[dependencies]", " [dependencies] ", "[package.metadata.verus]", "[lints]", "[lints.rust]", "[workspace]", "[dev-dependencies]"];
    const body = ["name = \"shop\"", "vstd = \"0.0\"", "vstd.workspace = true", "serde = \"1\"", "verify = true", "verify = false", "verify = true # on", "workspace = true",
        "unexpected_cfgs = { level = \"warn\" }", "x = ['cfg(pdd_refute)']", "# vstd = 1", "", "  ", "\t", "note = \"😀 \\uD83D\"", "é = 1", "[[bin]]"];
    for (let i = 0; i < 3000; i++) {
        const lines: string[] = [];
        for (let n = next(12); n > 0; n--) lines.push(next(3) === 0 ? headers[next(headers.length)]! : body[next(body.length)]!);
        const text = lines.join(next(4) === 0 ? "\r\n" : "\n") + ["", "\n", "\n\n", "  "][next(4)];
        assert.deepEqual(manifestInPlace(text, vstdLine), legacyManifestInPlace(text, vstdLine), JSON.stringify(text));
    }
});

test("a U+2028 or U+2029 inside a quoted string or a comment is no line break, so it never hides that verify is missing", () => {
    for (const separator of ["\u2028", "\u2029"]) {
        for (const line of [`note = "x${separator}verify = true"`, `# x${separator}verify = true`]) {
            const text = `[package]\nname = "shop"\n\n[package.metadata.verus]\n${line}\n`;
            const now = manifestInPlace(text, vstdLine);
            assert.ok(now.added.includes("verify = true under [package.metadata.verus]"), JSON.stringify(line));
            assert.match(now.text, /\[package\.metadata\.verus\]\nverify = true\n/);
            assert.ok(!legacyManifestInPlace(text, vstdLine).added.includes("verify = true under [package.metadata.verus]"), "the old reader took the text after the separator for a line");
        }
    }
});

test("the spec module goes after the header on a crate root with astral characters before it, where Node counts the header in UTF-16 code units", () => {
    assert.equal(rootWithSpecModule("//! Shop 😀🛒.\n#![allow(dead_code)]\npub mod a;\n"), "//! Shop 😀🛒.\n#![allow(dead_code)]\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod a;\n");
    assert.equal(rootWithSpecModule("//! 😀\n\npub mod a;\n"), "//! 😀\n\n#[cfg(verus_only)]\nmod verus_specs;\n\npub mod a;\n");
    assert.equal(rootWithSpecModule("#![doc = \"😀\"]"), "#![doc = \"😀\"]\n#[cfg(verus_only)]\nmod verus_specs;\n\n");
});
