import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, constants, existsSync, realpathSync, statSync } from "node:fs";
import { access, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, delimiter, dirname, extname, isAbsolute, join, posix, relative, resolve, sep, win32 } from "node:path";
import { fileURLToPath } from "node:url";

// backends/lean-kit/audit-records.ts
const module_backends_lean_kit_audit_records = (() => {
/**
 * The records pdd-kit's Lean audit program (PddKitAudit.lean) prints, read without any package beyond Node's own, so the
 * committed trust gate reads them as `pdd-kit tool lemmascript report --axioms` does.
 */
/** The only axioms an accepted declaration may depend on. */
const standardAxioms = ["propext", "Classical.choice", "Quot.sound"];
/** Core axioms a proof brings in when it trusts compiled evaluation, as `native_decide` and `Lean.ofReduceBool` do. */
const nativeAxioms = ["Lean.ofReduceBool", "Lean.ofReduceNat", "Lean.trustCompiler"];
const kinds = new Set(["theorem", "def", "axiom", "opaque", "inductive", "constructor", "recursor", "quot"]);
const fields = ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"];
const text = (value, nonEmpty = false) => typeof value === "string" && (!nonEmpty || value.length > 0);
const texts = (value) => Array.isArray(value) && value.every(entry => typeof entry === "string");
/** Whether `value` is exactly one audit record: every field of {@link AuditedConstant}, each of its type, and no other. */
function isAuditedConstant(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        return false;
    const record = value;
    return Object.keys(record).length === fields.length && fields.every(field => Object.hasOwn(record, field))
        && text(record.name, true) && text(record.user_name, true) && text(record.module, true) && kinds.has(record.kind)
        && typeof record.declared === "boolean" && texts(record.levels) && text(record.type) && (record.value === null || text(record.value))
        && texts(record.type_uses) && texts(record.value_uses) && typeof record.extern === "boolean"
        && (record.implemented_by === null || text(record.implemented_by)) && texts(record.axioms);
}
/** Whether `value` is exactly one `states` line: the theorem `<f>.spec` and the def `<f>.spec_triple` it states, and nothing else. */
function isStatesLine(value) {
    const states = value.states;
    if (!states || typeof states !== "object" || Array.isArray(states))
        return false;
    const pair = states;
    return Object.keys(pair).length === 2 && text(pair.theorem, true) && text(pair.def, true);
}
/**
 * Reads the audit program's output. A line that isn't one of its records, a missing or wrong closing count, a name
 * printed twice, an asked-for module that isn't the project's (its .olean isn't under `.lake/build`), or a `states`
 * line for a theorem the audit didn't print is a problem. `states` maps each theorem `<f>.spec` to the def
 * `<f>.spec_triple` that Lean's kernel finds it states.
 */
function parseLeanAudit(stdout, requested) {
    const modules = [];
    const constants = [];
    const problems = [];
    const states = new Map();
    let count;
    stdout.split("\n").forEach((line, index) => {
        if (!line.trim())
            return;
        let value;
        try {
            value = JSON.parse(line);
        }
        catch {
            problems.push(`line ${index + 1} isn't JSON: ${line.slice(0, 200)}`);
            return;
        }
        const record = value && typeof value === "object" && !Array.isArray(value) ? value : {};
        const keys = Object.keys(record);
        if (keys.length === 1 && typeof record.module === "string")
            modules.push(record.module);
        else if (keys.length === 1 && Number.isInteger(record.constants) && count === undefined)
            count = record.constants;
        else if (keys.length === 1 && isStatesLine(record) && !states.has(record.states.theorem))
            states.set(record.states.theorem, record.states.def);
        else if (isAuditedConstant(value))
            constants.push(value);
        else
            problems.push(`line ${index + 1} isn't an audit record: ${line.slice(0, 200)}`);
    });
    if (count === undefined)
        problems.push("the audit didn't finish: its closing count is missing");
    else if (count !== constants.length)
        problems.push(`the audit printed ${constants.length} constants but counted ${count}`);
    const seen = new Set();
    for (const { name } of constants) {
        if (seen.has(name))
            problems.push(`the audit printed ${name} twice`);
        seen.add(name);
    }
    for (const module of requested) {
        if (!modules.includes(module))
            problems.push(`${module} isn't one of this project's built modules, so the audit didn't read it`);
    }
    for (const theorem of states.keys()) {
        if (!seen.has(theorem))
            problems.push(`the audit says ${theorem} states ${states.get(theorem)}, but didn't print ${theorem}`);
    }
    return { modules, constants, problems, states };
}
return { standardAxioms, nativeAxioms, isAuditedConstant, parseLeanAudit };
})();

// backends/layout.ts
const module_backends_layout = (() => {
/**
 * The folder a model backend (TLA+) keeps its project in: `models/<backend id>`, models, specs, SPOTs and client
 * proofs together. An in-place backend (Verus, LemmaScript, PAL, pal-csharp) has no folder of its own: it proves the
 * user's code where it lives and keeps everything else in the user's crate or package too.
 */
const modelRoot = (id) => `models/${id}`;
/**
 * Where the earlier layout kept a backend's files, `verified/<backend id>`. A project that still has it is read and
 * verified there, but nothing new is created under it.
 */
const legacyRoot = (id) => `verified/${id}`;
/**
 * A shell snippet that sets `$d` to a model backend's folder: `models/<id>`, or the earlier `verified/<id>` when only that
 * one is there.
 */
const modelFolderShell = (id) => `d=${modelRoot(id)}; [ -d "$d" ] || [ ! -d ${legacyRoot(id)} ] || d=${legacyRoot(id)}`;
const shellWord = (text) => `'${text.replaceAll("'", `'\\''`)}'`;
/**
 * The command that runs one entry of a unit's crosscheck harness (`field` of its manifest.json, such as `run_model`), in
 * `folder`, or in `legacy`, where the earlier layout kept it, when only that one is there.
 */
const crosscheckCommand = (field, folder, legacy) => ({
    argv: ["sh", "-c", [
            `d=${shellWord(folder)}; [ -d "$d" ] || [ ! -d ${shellWord(legacy)} ] || d=${shellWord(legacy)}`,
            'cd "$d"',
            `exec node -e ${shellWord(`const { ${field}: [command, ...args] } = JSON.parse(require('node:fs').readFileSync('manifest.json', 'utf8')); process.exit(require('node:child_process').spawnSync(command, args, { stdio: 'inherit' }).status ?? 1)`)}`,
        ].join("\n")],
});
/** Where an in-place backend's contract for a unit goes: on the function itself, in the unit's own source file. */
const unitSource = "<the unit's own source file>";
/** An in-place backend's root: the crate, package, library or project the unit's code is in, by its placeholder (`<crate>`, `<package>`, ...). */
const isUnitPackage = (root) => /^<[a-z]+>$/.test(root);
return { modelRoot, legacyRoot, modelFolderShell, crosscheckCommand, unitSource, isUnitPackage };
})();

// mcp/protocol-rules.ts
const module_mcp_protocol_rules = (() => {
/** The decisions `pdd-kit mcp` makes on plain values, kept apart from its I/O so that they are proved. */
/** The protocol version initialize answers with: `requested` when `versions` holds it, else `versions[0]`, the newest. */
function negotiateVersion(versions, requested) {
    //@ requires versions.length > 0
    // The version rule returns the client's protocol version when the server speaks it, and the server's newest version otherwise
    //@ ensures exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === requested
    //@ ensures !exists(i: nat, i < versions.length && versions[i] === requested) ==> \result === versions[0]
    //@ ensures exists(i: nat, i < versions.length && versions[i] === \result)
    if (versions.includes(requested))
        return requested;
    return versions[0];
}
/**
 * Whether a folder counts as a root folder or inside it, read from `relativePath`, what `path.relative(root, folder)`
 * gives, and whether that is absolute. A relative path whose first segment is `..` is outside, with `/` or `\` ending
 * the segment; a folder named `..cache` is a folder like any other.
 */
function insideFolder(relativePath, isAbsolute) {
    // The roots rule counts a path as inside a root only when its path relative to that root is empty, or is relative and its first segment, up to the first / or \, isn't ..
    //@ ensures \result ==> (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0))
    //@ ensures (relativePath === "" || (!isAbsolute && relativePath !== ".." && relativePath.indexOf("../") !== 0 && relativePath.indexOf("..\\") !== 0)) ==> \result
    const start = relativePath.slice(0, 3);
    return relativePath === "" || (!isAbsolute && relativePath !== ".." && start !== "../" && start !== "..\\");
}
return { negotiateVersion, insideFolder };
})();

// path-rules.ts
const module_path_rules = (() => {
const { insideFolder } = module_mcp_protocol_rules;
/** The first `n` characters of `text`, each `separator` among them written as `/`. */
//@ pure
function slashedPrefix(text, separator, n) {
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return "";
    const char = text.slice(n - 1, n);
    return slashedPrefix(text, separator, n - 1) + (char === separator ? "/" : char);
}
/**
 * A path as a repository shows it, read from `relativePath`, what `path.relative(folder, path)` gives, whether that is
 * absolute, and the separator the system writes between names, `/` or `\` as `path.sep` gives it: `.` for the folder
 * itself, undefined for a path the folder rule counts as outside it, and otherwise the same names with `/` between them.
 * The proof reads strings as Unicode characters and Node as UTF-16 code units; they agree on well-formed strings with
 * either separator.
 */
function fromRelative(relativePath, isAbsolute, separator) {
    //@ type at nat
    //@ requires separator === "/" || separator === "\\"
    // A path as a repository shows it is . for the folder itself, nothing for a path the folder rule counts as outside, and otherwise its names with / for the separator
    //@ ensures relativePath === "" ==> \result === "."
    //@ ensures relativePath !== "" && !insideFolder(relativePath, isAbsolute) ==> \result === undefined
    //@ ensures relativePath !== "" && insideFolder(relativePath, isAbsolute) ==> \result === slashedPrefix(relativePath, separator, relativePath.length)
    if (relativePath === "")
        return ".";
    if (!insideFolder(relativePath, isAbsolute))
        return undefined;
    let shown = "";
    let at = 0;
    while (at < relativePath.length) {
        //@ invariant at <= relativePath.length
        //@ invariant shown === slashedPrefix(relativePath, separator, at)
        //@ decreases relativePath.length - at
        const char = relativePath.slice(at, at + 1);
        shown = shown + (char === separator ? "/" : char);
        at = at + 1;
    }
    return shown;
}
// pdd_spot: the folder itself shows as ".".
//@ ensures \result === "."
function spotFolderItself() {
    return fromRelative("", false, "/");
}
// pdd_spot: a path inside the folder keeps its names, already joined by "/".
//@ ensures \result === "src/a.ts"
function spotPosixPath() {
    return fromRelative("src/a.ts", false, "/");
}
// pdd_spot: Windows' separator becomes "/".
//@ ensures \result === "src/a.ts"
function spotWindowsSeparator() {
    return fromRelative("src\\a.ts", false, "\\");
}
// pdd_spot: a name that merely starts with two dots, such as ..cache, is inside.
//@ ensures \result === "..cache/a"
function spotDotDotNameInside() {
    return fromRelative("..cache/a", false, "/");
}
// pdd_spot: a path whose first segment is .. is outside.
//@ ensures \result === undefined
function spotParentOutside() {
    return fromRelative("../a.ts", false, "/");
}
// pdd_spot: .. itself is outside.
//@ ensures \result === undefined
function spotParentItselfOutside() {
    return fromRelative("..", false, "/");
}
// pdd_spot: an absolute path, such as one on another drive, is outside.
//@ ensures \result === undefined
function spotAbsoluteOutside() {
    return fromRelative("D:\\a", true, "\\");
}
// pdd_spot: on POSIX, a first name that starts with ..\ is outside too, as the folder rule says.
//@ ensures \result === undefined
function spotBackslashParentOnPosix() {
    return fromRelative("..\\a.c", false, "/");
}
return { fromRelative, spotFolderItself, spotPosixPath, spotWindowsSeparator, spotDotDotNameInside, spotParentOutside, spotParentItselfOutside, spotAbsoluteOutside, spotBackslashParentOnPosix };
})();

// workflows/lib/repository-paths.ts
const module_workflows_lib_repository_paths = (() => {
/**
 * Paths as a repository names them, for comparing and showing them alike on every system: the real path of a file,
 * and its path from the repository's real top with `/` between names. The trust accounts and the spec-quality gate
 * read paths through these, so a link, a name in another case, or a Windows 8.3 short name is one file to them. It
 * imports only Node's own modules and the pure path rules, since the committed trust gate carries it.
 */
const { fromRelative } = module_path_rules;
/**
 * Where `path` really is, named as its file system names it: every link followed, and each name as its folder holds it.
 * On a file system that compares names without case (macOS's APFS as it comes, Windows) or that knows Windows' 8.3
 * short names, every spelling of one file gives the same path, which a comparison for trust or containment needs:
 * Node's realpathSync keeps the spelling it was given. Where the system's own lookup fails, Node's is used, and a path
 * neither resolves throws, as realpathSync does. With `systemOnly`, only the system's own lookup is asked, and its error
 * is thrown: for a link whose end must be where the file system says it is, never where Node's reading of its parts,
 * which can settle a `..` before the folder before it is known, would put it.
 */
function realPathAsStored(path, systemOnly = false) {
    try {
        return realpathSync.native(path);
    }
    catch (error) {
        if (systemOnly)
            throw error;
        return realpathSync(path);
    }
}
/**
 * `path` as the repository at `root` names it: from the repository's real top to `path`'s real path, each name as its
 * folder holds it, with `/` between names on every system. Undefined when either real path can't be read or `path`
 * is outside, as the folder rule decides. Every spelling of one file (through a link, in another case on a case-blind
 * file system, or by its Windows 8.3 short name) gives one repository path, so a trust account compares and shows
 * them alike.
 */
function repositoryPath(root, path) {
    let from;
    try {
        from = relative(realPathAsStored(root), realPathAsStored(path));
    }
    catch {
        return undefined;
    }
    return fromRelative(from, isAbsolute(from), sep);
}
/**
 * `path` from `root` as written, no link followed, with `/` between names on every system; the path as given when it is
 * outside `root`, as the folder rule decides. A tool that must not act through a link (mutate writes only to a file
 * reached through none) names files by this, never by their real path, which would name the link's target instead.
 */
function pathFrom(root, path) {
    const from = relative(resolve(root), resolve(path));
    return (fromRelative(from, isAbsolute(from), sep) ?? path);
}
/**
 * How a trust account names `path` in what it prints: its repository path; else, for a path that isn't there to
 * resolve, its path from `root` as written.
 */
const shownPath = (root, path) => repositoryPath(root, path) ?? pathFrom(root, path);
return { realPathAsStored, repositoryPath, pathFrom, shownPath };
})();

// backends/trust-kit/sites.ts
const module_backends_trust_kit_sites = (() => {
/**
 * The trust account of a TypeScript, C or C# source, as the LemmaScript, pulse-c and pulse-csharp gates check it: each
 * assumption the tool's own output shows (a site) carries its own `// TRUSTED: <why>` comment in the comments directly
 * above it (and, in C#, the attribute lines among them), and every TRUSTED comment sits on one. Where several sites
 * share one block of comments, as two attributes of one member do, the block holds one TRUSTED comment for each.
 * Nothing here parses a language: it reads which characters are comments, literals and code, enough to find comment
 * blocks and to keep a comment or a string from faking or hiding one. It imports only Node's own modules, since the
 * committed trust gate carries it.
 */
const { shownPath } = module_workflows_lib_repository_paths;
/** Where a quoted literal that opens at `at` (on `quote`) ends, past its closing quote, a backslash escaping the next character. */
function quotedEnd(text, at, quote) {
    let end = at + 1;
    while (end < text.length && text[end] !== quote && !(quote !== "`" && text[end] === "\n"))
        end += text[end] === "\\" ? 2 : 1;
    return Math.min(end + 1, text.length);
}
/** A C or C# character literal: one character or escape sequence between quotes. */
const charLiteral = /^'(?:\\(?:x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|[0-7]{1,3}|[^\n])|[^\\'\n])'/;
/** `text` with comments and literal contents blanked to spaces (newlines kept), the same with only the comments blanked, and its line comments. */
function maskSource(text, language) {
    const out = text.split("");
    const plain = text.split("");
    const comments = [];
    const blank = (from, to, comment = false) => {
        for (let index = from; index < to; index++) {
            if (out[index] !== "\n")
                out[index] = " ";
            if (comment && plain[index] !== "\n")
                plain[index] = " ";
        }
    };
    let line = 1;
    const count = (from, to) => {
        for (let index = from; index < to; index++)
            if (text[index] === "\n")
                line++;
    };
    let at = 0;
    let lineStart = true;
    while (at < text.length) {
        const char = text[at];
        const next = text[at + 1];
        if (char === "\n") {
            line++;
            at++;
            lineStart = true;
            continue;
        }
        if (lineStart && /[ \t]/.test(char)) {
            at++;
            continue;
        }
        const startOfLine = lineStart;
        lineStart = false;
        let end;
        if (char === "/" && next === "/") {
            end = text.indexOf("\n", at);
            if (end < 0)
                end = text.length;
            comments.push({ line, text: text.slice(at, end) });
            blank(at, end, true);
        }
        else if (char === "/" && next === "*") {
            const close = text.indexOf("*/", at + 2);
            end = close < 0 ? text.length : close + 2;
            blank(at, end, true);
        }
        else if (language !== "typescript" && startOfLine && char === "#") {
            // A preprocessor line, with its backslash continuations: none of it is code the gates read.
            end = at;
            while (end < text.length && !(text[end] === "\n" && text[end - 1] !== "\\" && !(text[end - 1] === "\r" && text[end - 2] === "\\")))
                end++;
            blank(at, end);
        }
        else if (language === "csharp" && text.startsWith("\"\"\"", at)) {
            let quotes = 0;
            while (text[at + quotes] === "\"")
                quotes++;
            const close = text.indexOf("\"".repeat(quotes), at + quotes);
            end = close < 0 ? text.length : close + quotes;
            blank(at + 1, end - 1);
        }
        else if (language === "csharp" && (char === "@" || char === "$") && /^[@$]{1,2}"/.test(text.slice(at, at + 3)) && text.slice(at, at + 3).includes("@")) {
            const open = text.indexOf("\"", at);
            end = open + 1;
            while (end < text.length && !(text[end] === "\"" && text[end + 1] !== "\""))
                end += text[end] === "\"" ? 2 : 1;
            end = Math.min(end + 1, text.length);
            blank(open + 1, end - 1);
        }
        else if (char === "\"" || (language === "typescript" && (char === "'" || char === "`"))) {
            end = quotedEnd(text, at, char);
            blank(at + 1, end - 1);
        }
        else if (char === "'" && charLiteral.test(text.slice(at, at + 16))) {
            // In C and C#, a quote opens a literal only when one closes it a character or an escape later: in the Pulse text
            // of an annotation, `x'` and `'a` are names.
            end = at + charLiteral.exec(text.slice(at, at + 16))[0].length;
            blank(at + 1, end - 1);
        }
        else {
            at++;
            continue;
        }
        count(at, end);
        if (text[end - 1] === "\n")
            lineStart = true;
        at = end;
    }
    return { code: out.join(""), uncommented: plain.join(""), comments };
}
/** The 1-based lines of C# `code` on which every character of code belongs to an attribute list, `[...]` opening a line. */
function attributeOnlyLines(code) {
    const inside = new Uint8Array(code.length);
    let index = 0;
    while (index < code.length) {
        const lineStart = index;
        while (index < code.length && (code[index] === " " || code[index] === "\t"))
            index++;
        if (code[index] === "[") {
            let depth = 0;
            let end = index;
            for (; end < code.length; end++) {
                if (code[end] === "[")
                    depth++;
                else if (code[end] === "]" && --depth === 0)
                    break;
            }
            inside.fill(1, index, end + 1);
            // Further lists on the same line, `[A] [B]`, are attributes too.
            index = end + 1;
            while (index < code.length && code[index] !== "\n") {
                if (code[index] === "[") {
                    let nested = 0;
                    let close = index;
                    for (; close < code.length; close++) {
                        if (code[close] === "[")
                            nested++;
                        else if (code[close] === "]" && --nested === 0)
                            break;
                    }
                    inside.fill(1, index, close + 1);
                    index = close + 1;
                }
                else if (/\s/.test(code[index]))
                    index++;
                else
                    break;
            }
        }
        const newline = code.indexOf("\n", index);
        index = newline < 0 ? code.length : newline + 1;
        if (index <= lineStart)
            index = lineStart + 1;
    }
    const only = new Set();
    let line = 1;
    let sawCode = false;
    let allInside = true;
    for (let at = 0; at <= code.length; at++) {
        if (at === code.length || code[at] === "\n") {
            if (sawCode && allInside)
                only.add(line);
            line++;
            sawCode = false;
            allInside = true;
        }
        else if (!/\s/.test(code[at])) {
            sawCode = true;
            if (!inside[at])
                allInside = false;
        }
    }
    return only;
}
function readSourceText(path, text, language) {
    const normalized = text.replace(/\r\n/g, "\n");
    const { code, uncommented, comments } = maskSource(normalized, language);
    return { path, language, lines: normalized.split("\n"), code: code.split("\n"), uncommented: uncommented.split("\n"), comments, attributeOnly: language === "csharp" ? attributeOnlyLines(code) : new Set() };
}
const trustedComment = /^\/\/\s*TRUSTED:\s*\S/;
const isTrusted = (comment) => trustedComment.test(comment.text.trim());
/** Whether line `line` of `source` holds a comment and no code. */
const commentOnly = (source, line) => (source.code[line - 1] ?? "").trim() === "" && (source.lines[line - 1] ?? "").trim() !== "";
/** The first line of the comments (and, in C#, attribute lines) directly above `line`; a blank line or code ends them. `line` itself when there are none. */
function blockTop(source, line) {
    let top = line;
    for (let at = line - 1; at >= 1; at--) {
        if (!commentOnly(source, at) && !source.attributeOnly.has(at))
            break;
        top = at;
    }
    return top;
}
/** The TRUSTED comments of `source` from line `top` to line `line`, inclusive. */
const trustedBetween = (source, top, line) => source.comments.filter(comment => comment.line >= top && comment.line <= line && isTrusted(comment));
const where = (source, line, root) => `${shownPath(root, source.path)}:${line}`;
/**
 * Each site with its TRUSTED comment or MISSING, then each TRUSTED comment in an `owned` source that sits on no site as
 * STRAY. Sites whose comment blocks start on the same line are one group, and the group needs exactly one TRUSTED
 * comment per site that isn't optional (and takes at most one more per optional site), so one comment never covers
 * two assumptions.
 */
function matchTrusted(sites, sources, owned, root) {
    const lines = [];
    let problems = 0;
    const groups = new Map();
    for (const site of sites) {
        if (site.source === undefined || !site.anchors.length) {
            if (site.optional)
                continue;
            problems++;
            lines.push(`MISSING    ${site.label}  (no source this gate read holds it, so its TRUSTED comment can't be checked)`);
            continue;
        }
        const source = site.source;
        const line = site.anchors.find(anchor => trustedBetween(source, blockTop(source, anchor), anchor).length) ?? site.anchors[0];
        const top = blockTop(source, line);
        const key = `${source.path}\0${top}`;
        const group = groups.get(key) ?? { source, top, bottom: line, sites: [] };
        group.bottom = Math.max(group.bottom, line, site.through ?? line);
        group.sites.push({ label: site.label, line, optional: site.optional === true });
        groups.set(key, group);
    }
    const claimed = new Set();
    for (const group of [...groups.values()].sort((a, b) => a.source.path.localeCompare(b.source.path) || a.top - b.top)) {
        const comments = trustedBetween(group.source, group.top, group.bottom);
        group.sites.sort((a, b) => Number(a.optional) - Number(b.optional) || a.line - b.line);
        const required = group.sites.filter(site => !site.optional).length;
        for (const comment of comments.slice(0, group.sites.length))
            claimed.add(comment);
        for (const [index, site] of group.sites.entries()) {
            const comment = comments[index];
            if (comment !== undefined)
                lines.push(`justified  ${site.label}  ${where(group.source, site.line, root)}  ${comment.text.trim()}`);
            else if (!site.optional) {
                problems++;
                lines.push(`MISSING    ${site.label}  ${where(group.source, site.line, root)}  (${comments.length ? `${required} assumptions share the comments above it and only ${comments.length} TRUSTED comment(s) sit there: each needs its own` : "no \"// TRUSTED: <why>\" in the comments directly above it"})`);
            }
        }
        for (const extra of comments.slice(group.sites.length)) {
            problems++;
            claimed.add(extra);
            lines.push(`STRAY      ${where(group.source, extra.line, root)}  "${extra.text.trim()}" is one TRUSTED comment more than the ${group.sites.length} assumption(s) it sits above`);
        }
    }
    for (const source of sources) {
        if (!owned(source.path))
            continue;
        for (const comment of source.comments) {
            if (!isTrusted(comment) || claimed.has(comment))
                continue;
            problems++;
            lines.push(`STRAY      ${where(source, comment.line, root)}  "${comment.text.trim()}" sits on nothing the tool takes on trust`);
        }
    }
    return { lines, problems };
}
/** The gate's last line, which the prove command and CI read: `trust account: justified` only when nothing failed. */
const verdict = (problems) => problems ? `trust account: ${problems} problem(s): read the lines above` : "trust account: justified";
return { maskSource, readSourceText, isTrusted, blockTop, trustedBetween, matchTrusted, verdict };
})();

// backends/verus/platform-rules.ts
const module_backends_verus_platform_rules = (() => {
/**
 * The rules system.ts applies to name a machine's platform and to choose a pinned tool's build for it, apart from asking
 * the machine, which Node's report and the sh lines in system.ts do: the name a platform gets, the one of a pin's builds
 * that runs here, the `case` patterns a platform's row of an install's sh guard takes, and how a person reads a
 * platform's name. It lives in verus/ because the Verus part of trust-gate.mjs is built from that folder's modules
 * alone, and both system.ts and verus/system.ts call it.
 */
/** A platform as pdd-kit names it: Node's `<platform>-<arch>`, with `-musl` after it when the C library is musl. */
function platformName(platform, arch, musl) {
    // The platform rule names a machine by its os and arch, with -musl after them exactly when its C library is musl
    //@ ensures musl ==> \result === platform + "-" + arch + "-musl"
    //@ ensures !musl ==> \result === platform + "-" + arch
    if (musl)
        return platform + "-" + arch + "-musl";
    return platform + "-" + arch;
}
/**
 * The one of `platforms`, a pin's builds, whose build runs on `here`: `here` itself, else, on Windows on ARM64,
 * win32-x64, whose build it runs emulated.
 */
function buildFor(platforms, here) {
    // The build rule takes a pin's build only when it is named exactly for this machine, or win32-x64 for an ARM64 Windows, which runs it emulated, so a musl machine never gets a glibc build
    //@ ensures \result.found <==> ((here in platforms) || (here === "win32-arm64" && ("win32-x64" in platforms)))
    //@ ensures (here in platforms) ==> \result.build === here
    //@ ensures \result.found ==> (\result.build === here || (here === "win32-arm64" && \result.build === "win32-x64"))
    //@ ensures \result.found ==> (\result.build in platforms)
    //@ ensures !\result.found ==> \result.build === ""
    if (platforms.includes(here))
        return { found: true, build: here };
    if (here === "win32-arm64" && platforms.includes("win32-x64"))
        return { found: true, build: "win32-x64" };
    return { found: false, build: "" };
}
/**
 * The row of `platform`, whose machines' `$system` matches `patterns`, among the rows of `platforms`, a pin's builds:
 * there only when `platforms` has `platform`, and win32-x64's takes an ARM64 Windows too, by `arm64Patterns`, when
 * `platforms` has no win32-arm64 build, as {@link buildFor} takes win32-x64's build for it.
 */
function rowFor(platform, patterns, arm64Patterns, platforms) {
    // The install's machine check has a platform's row only when the pin has that platform's build, and an ARM64 Windows joins the win32-x64 row only when the pin has no win32-arm64 build
    //@ ensures \result.listed <==> (platform in platforms)
    //@ ensures !\result.listed ==> \result.patterns === ""
    //@ ensures (platform in platforms) && platform === "win32-x64" && !("win32-arm64" in platforms) ==> \result.patterns === arm64Patterns + " | " + patterns
    //@ ensures (platform in platforms) && (platform !== "win32-x64" || ("win32-arm64" in platforms)) ==> \result.patterns === patterns
    if (!platforms.includes(platform))
        return { listed: false, patterns: "" };
    if (platform === "win32-x64" && !platforms.includes("win32-arm64"))
        return { listed: true, patterns: arm64Patterns + " | " + patterns };
    return { listed: true, patterns: patterns };
}
/** `platform` as a person reads it: a Linux platform named without `-musl`, `linux-<arch>`, is named a glibc one. */
function platformLabel(platform) {
    // A Linux platform named with no C library reads as a glibc one, and every other platform reads as its own name
    //@ ensures platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0 ==> \result === platform + " with glibc"
    //@ ensures !(platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0) ==> \result === platform
    if (platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0)
        return platform + " with glibc";
    return platform;
}
return { platformName, buildFor, rowFor, platformLabel };
})();

// backends/system.ts
const module_backends_system = (() => {
/**
 * The machine a tool's install runs on, as pdd-kit names it to choose the tool's build: Node's `<platform>-<arch>`
 * (`linux-x64`, `darwin-arm64`, `win32-x64`, ...), with `-musl` after it on a Linux whose C library is musl, such as
 * Alpine Linux (`linux-x64-musl`). A Linux build named without `-musl` is a glibc one, which doesn't run on musl. Node
 * and the sh lines of an install tell musl apart by asking the C library, never by `uname`, which names a musl Linux as
 * it names a glibc one. A pin lists its builds by these names, so a build it gains for musl is installed with no other
 * change. This module is verus/system.ts as it is, kept there because trust-gate.mjs's Verus body is built from that
 * folder's modules alone; verus-environment.test.ts holds the two the same.
 */
const { buildFor, platformLabel, platformName, rowFor } = module_backends_verus_platform_rules;
let muslHost;
/** Whether this process runs on a Linux whose C library is musl: Node's own report of the process names no glibc. */
function onMusl() {
    if (process.platform !== "linux")
        return false;
    muslHost ??= !process.report.getReport().header?.glibcVersionRuntime;
    return muslHost;
}
/**
 * A platform as pdd-kit names it (see the module), for `platform` and `arch` as Node names them; with `-musl` when this
 * process runs on a musl Linux and `platform` is Linux.
 */
const hostPlatform = (platform = process.platform, arch = process.arch, musl = platform === "linux" && onMusl()) => platformName(platform, arch, musl);
/**
 * The sh line that sets `$system` to what `uname -s` and `uname -m` print, joined by a dash, with `-musl` after it on a
 * Linux whose C library is musl. musl's `ldd --version` prints its name on stderr and exits 1, so its words are read,
 * never its exit status; glibc's names GNU libc or GLIBC. With no ldd that says either, the dynamic loaders decide: a
 * musl one alone (`/lib/ld-musl-*.so.1`) is musl, glibc's alone (`ld-linux*.so.*` in /lib or /lib64) glibc, and both or
 * neither `-unknown-libc`, which no build is for, so an install stops rather than guess. `run` comes before each
 * program's name: `command -p `, the system's own, for {@link systemLine}, or nothing, for a script that runs every
 * program from PATH.
 */
const systemLineOf = (run) => `system="$(${run}uname -s)-$(${run}uname -m)"; case "$system" in Linux-*) case "$(${run}ldd --version 2>&1 || :)" in *musl*) system="$system-musl" ;; *GLIBC* | *"GNU libc"*) ;; *) libc=; for loader in /lib/ld-musl-*.so.1 /lib/ld-linux*.so.* /lib64/ld-linux*.so.*; do [ -e "$loader" ] || continue; case "$loader" in */ld-musl-*) libc="$libc musl" ;; *) libc="$libc glibc" ;; esac; done; case "$libc" in " musl") system="$system-musl" ;; *musl* | "") system="$system-unknown-libc" ;; esac ;; esac ;; esac`;
/** {@link systemLineOf} with the system's own uname and ldd (`command -p`), never one PATH names. */
const systemLine = systemLineOf("command -p ");
/**
 * Each platform with the `case` patterns of `$system` (see systemLine) on its machines, in the order they are tried.
 * On Windows they are Git for Windows' or MSYS2's, whose `uname -s` reads like `MINGW64_NT-10.0-26100`. On an ARM64
 * Windows it runs as x86_64 and says so in `uname -m`, but `uname -s` ends in `-ARM64`, so ARM64 is tried first. Each
 * Linux platform is there twice: for glibc, and with `-musl` for musl.
 */
const systemPatterns = [
    ["linux-x64", "Linux-x86_64"],
    ["linux-arm64", "Linux-aarch64 | Linux-arm64"],
    ["darwin-arm64", "Darwin-arm64"],
    ["darwin-x64", "Darwin-x86_64"],
    ["win32-arm64", "MINGW*-ARM64-* | MSYS*-ARM64-* | MINGW*-aarch64 | MSYS*-aarch64"],
    ["win32-x64", "MINGW*-x86_64 | MSYS*-x86_64"],
].flatMap(([platform, patterns]) => platform.startsWith("linux-") ? [[platform, patterns], [`${platform}-musl`, patterns.split(" | ").map(pattern => `${pattern}-musl`).join(" | ")]] : [[platform, patterns]]);
/** `platforms`, as a person reads them: a Linux one without `-musl` is named a glibc one. */
const platformsText = (platforms) => platforms.map(platform => platformLabel(platform)).join(", ");
/**
 * The sh line, after systemLine, that stops an install before it downloads anything on a machine `what` has no build
 * for: `builds` are the names its pin gives its builds (platforms, or target triples), in the pin's order, and `rows`
 * the `case` patterns of `$system` each runs on, {@link patternsOf}'s for platforms. The message names every build.
 */
const buildGuardLine = (what, builds, rows = patternsOf(builds)) => `case "$system" in ${rows.length ? `${rows.map(([, patterns]) => patterns).join(" | ")}) ;; ` : ""}*) echo "${what} has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${platformsText(builds)}" >&2; exit 1 ;; esac`;
/**
 * {@link systemPatterns}, the rows of the platforms in `platforms` alone, such as those a pin has a build for. Windows on
 * ARM64 runs an x64 build emulated, so where `platforms` has win32-x64 and not win32-arm64, the win32-x64 row takes an
 * ARM64 Windows too, whether its shell reads the machine as ARM64 or as x86_64 (see buildHere).
 */
const patternsOf = (platforms) => systemPatterns.flatMap(([platform, patterns]) => {
    const row = rowFor(platform, patterns, systemPatterns.find(([other]) => other === "win32-arm64")[1], [...platforms]);
    return row.listed ? [[platform, row.patterns]] : [];
});
/**
 * The one of `platforms`, such as those a pin has a build for, whose build runs on `here`: `here` itself, else on Windows
 * on ARM64 win32-x64, whose build it runs emulated, as {@link patternsOf}'s rows take it; undefined when none does.
 */
const buildHere = (platforms, here = hostPlatform()) => {
    const pick = buildFor([...platforms], here);
    return pick.found ? pick.build : undefined;
};
return { hostPlatform, systemLineOf, systemLine, systemPatterns, platformsText, buildGuardLine, patternsOf, buildHere };
})();

// backends/unzip.ts
const module_backends_unzip = (() => {
/**
 * The sh lines that find what unpacks a zip on this machine, for `unzipLine`: the system's own unzip where there is
 * one; else, under Git for Windows or MSYS2 (`MINGW*`, `MSYS*`), Windows' own tar.exe, a bsdtar that reads zips from
 * Windows 10 1803 on, named by its full path in System32 (`cygpath -u -S`) as curl.exe is. Git for Windows ships no
 * unzip since 2.56.1(2). They read `$system`, `uname -s` and `uname -m` joined by a dash, and set `unzip_program`, the
 * system's unzip by its absolute path or nothing (never a function or alias of that name, which `command -v` names
 * first), and `unzip_tar`. lean-kit's elan and Lean installs unpack their zips this way, and the Verus install with
 * verus/unzip.ts, this module's copy (see there).
 */
const findUnzipLines = [
    'unzip_program="$(unset -f unzip 2>/dev/null || :; unalias unzip 2>/dev/null || :; command -p -v unzip)" || unzip_program=',
    'case "$unzip_program" in /*) ;; *) unzip_program= ;; esac',
    'unzip_tar=; if [ -z "$unzip_program" ]; then case "$system" in MINGW* | MSYS*) unzip_tar="$(command -p cygpath -u -S)/tar.exe"; [ -x "$unzip_tar" ] || unzip_tar= ;; esac; fi',
];
/**
 * The one sh command, after `findUnzipLines`, that unpacks the zip `zip` into the folder `into`, which it makes; each
 * is a shell word, such as `"$work/verus.zip"`. It runs `command -p unzip`, which no function of that name replaces, or
 * Windows' tar.exe by its full path. With neither it stops before unpacking anything: under Git for Windows saying
 * where each comes from, elsewhere to install unzip. No entry lands outside `into`: unzip drops a path's `..` and
 * bsdtar refuses an entry with one, and both take an absolute path as one inside `into`.
 */
const unzipLine = (zip, into) => `if [ -n "$unzip_program" ]; then command -p unzip -oq ${zip} -d ${into}; elif [ -n "$unzip_tar" ]; then command -p mkdir -p ${into}; "$unzip_tar" -xf "$(command -p cygpath -w ${zip})" -C "$(command -p cygpath -w ${into})"; else case "$system" in MINGW* | MSYS*) echo "there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip" ;; *) echo "there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager" ;; esac >&2; exit 1; fi`;
return { findUnzipLines, unzipLine };
})();

// backends/lean-kit/pins.ts
const module_backends_lean_kit_pins = (() => {
/**
 * The pinned Lean toolchain: the toolchain LemmaScript pins (`lscPin.lean`, src/backends/lemmascript/lsc.ts), with the
 * commit its release's tag names, where `pdd-kit tool lemmascript source` reads Lean's own source, and each zip archive
 * the release publishes, by the target it is built for, with the SHA-256 the GitHub release lists for it. Each archive
 * holds one folder, `lean-<version>-<platform>`, the toolchain itself, with its `bin/lean`.
 */
const leanToolchainPin = {
    toolchain: "leanprover/lean4:v4.34.0",
    version: "4.34.0",
    commit: "293d5d0c0c3f3dded4688b3ccd6a33939ac5102b",
    archives: {
        "x86_64-unknown-linux-gnu": { file: "lean-4.34.0-linux.zip", sha256: "5f14e0f3762058a529b1598f4355e6787c5f155be1bcce72ae288b9c35e3adb4" },
        "aarch64-unknown-linux-gnu": { file: "lean-4.34.0-linux_aarch64.zip", sha256: "e66b1de1a849cc8eac59a79884462f58d4776965e40e1b4ecf7bb43fd87c612f" },
        "x86_64-apple-darwin": { file: "lean-4.34.0-darwin.zip", sha256: "75a2a4b8e3d35680e8f51fae5a42c79702f463dd73ee1520fb61e5a9143e336c" },
        "aarch64-apple-darwin": { file: "lean-4.34.0-darwin_aarch64.zip", sha256: "b19b8afd6327112d45305fb71a420e60ddf0ef7d7049108b03e1451df4eda88e" },
        "x86_64-pc-windows-msvc": { file: "lean-4.34.0-windows.zip", sha256: "d382797e1abb1becd1b22593c059c223bf0698f6593bb9cdeddbf7fe23f54ca0" },
    },
};
/**
 * The elan that installs and runs that toolchain: elan's release `version`, whose tag names `commit`, and each archive the
 * release publishes, by the target it is built for, with the SHA-256 the GitHub release lists for it. Each archive holds
 * one file, `elan-init` (`elan-init.exe` on Windows), the installer elan's own elan-init.sh downloads and runs.
 */
const elanPin = {
    version: "4.4.0",
    commit: "3cc76985a1becb3c03cd65c1c5007e6f186ae474",
    archives: {
        "x86_64-unknown-linux-gnu": { file: "elan-x86_64-unknown-linux-gnu.tar.gz", sha256: "0e8250aa2be86c7af929ade68db617af9edc8b9ccf6eaf5ece228250d0d032e2" },
        "aarch64-unknown-linux-gnu": { file: "elan-aarch64-unknown-linux-gnu.tar.gz", sha256: "45cde3006f82f98804c94cf2ca4949d117060a5f3cc8afa62f523759947ee21f" },
        "x86_64-apple-darwin": { file: "elan-x86_64-apple-darwin.tar.gz", sha256: "a5123096d662216ceaf69d68d6bbabb118c024d20d270bf0d639a830dd4ff97e" },
        "aarch64-apple-darwin": { file: "elan-aarch64-apple-darwin.tar.gz", sha256: "27af24edeace839730e8c9119783f12d5f694327d4771605021ca09db1ab0a87" },
        "x86_64-pc-windows-msvc": { file: "elan-x86_64-pc-windows-msvc.zip", sha256: "63f50605424284927799702347e2bdbd99d017b9d80ae083c65ee2189c4caf75" },
    },
};
/**
 * The commands elan is, at the pinned elan: elan runs as the command its file is named, so elan-init installs it as each
 * (its `TOOLS`, src/elan-cli/self_update.rs at v4.4.0), as hard links of one file, with no other way.
 */
const elanCommands = ["elan", "lean", "leanpkg", "leanchecker", "leanc", "leanmake", "lake", "lean-beam", "lean-beam-mcp"];
/** The folder elan keeps a toolchain in, under its `toolchains`: `leanprover/lean4:v4.34.0` is `leanprover--lean4---v4.34.0`. */
const elanToolchainFolder = (toolchain) => toolchain.replaceAll("/", "--").replaceAll(":", "---");
return { leanToolchainPin, elanPin, elanCommands, elanToolchainFolder };
})();

// backends/lean-kit/elan.ts
const module_backends_lean_kit_elan = (() => {
const { buildGuardLine, systemLine } = module_backends_system;
const { findUnzipLines, unzipLine } = module_backends_unzip;
const { elanPin, elanToolchainFolder, leanToolchainPin } = module_backends_lean_kit_pins;
/**
 * Each target elan and Lean may publish an archive for, with what `$system` (system.ts's systemLine) reads on the
 * machines it runs on, as `case` patterns: `uname -s` and `uname -m` joined by a dash, and `-musl` after them on a Linux
 * whose C library is musl. On Windows they are Git for Windows' or MSYS2's, whose `uname -s` reads like
 * `MINGW64_NT-10.0-26100`; elan and Lean ship one Windows build, for x86_64, which an ARM64 Windows runs emulated. A
 * pin's archives are tried in this order, those it has alone, so a musl build a release adds is taken with no other change.
 */
const targets = [
    ["x86_64-unknown-linux-gnu", "Linux-x86_64"],
    ["x86_64-unknown-linux-musl", "Linux-x86_64-musl"],
    ["aarch64-unknown-linux-gnu", "Linux-aarch64 | Linux-arm64"],
    ["aarch64-unknown-linux-musl", "Linux-aarch64-musl | Linux-arm64-musl"],
    ["aarch64-apple-darwin", "Darwin-arm64"],
    ["x86_64-apple-darwin", "Darwin-x86_64"],
    ["x86_64-pc-windows-msvc", "MINGW* | MSYS*"],
];
/** The rows of {@link targets} `archives` has an archive for. */
const targetsOf = (archives) => targets.filter(([target]) => Object.hasOwn(archives, target));
/**
 * The lines that download `what`'s release archive for the machine into `$work/$archive` and stop unless its SHA-256 is
 * the pinned one: they pick the archive from `$system` (system.ts's systemLine: `uname`, and on Linux its C library), and
 * a machine with none stops before anything is downloaded, naming the targets there are archives for; they fetch it
 * from `release` with the system's own curl (`command -p`, and Windows' own curl under Git for Windows), reading no
 * curl configuration file (`--disable`, which curl takes only as its first argument), over https, and
 * compare its SHA-256 with the pin before anything else reads it. They expect `$work`, a folder of the script's own.
 */
function checkedDownload(what, release, archives) {
    const rows = targetsOf(archives).map(([target, patterns]) => `${patterns}) archive=${archives[target].file} pinned=${archives[target].sha256} ;;`);
    return [
        `case "$system" in ${rows.join(" ")} *) echo "${what} has no build for this machine ($system), so nothing was installed: pdd-kit installs it on ${Object.keys(archives).join(", ")}" >&2; exit 1 ;; esac`,
        `case "$system" in MINGW* | MSYS*) curl="$(command -p cygpath -u -S)/curl.exe" ;; *) curl="$(command -p -v curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
        `"$curl" --disable --proto '=https' --tlsv1.2 -sSfL -o "$work/$archive" "${release}/$archive"`,
        'sum="$(command -p sha256sum "$work/$archive" 2>/dev/null || command -p shasum -a 256 "$work/$archive")"',
        `[ "\${sum%% *}" = "$pinned" ] || { echo "$archive has SHA-256 \${sum%% *}, not the $pinned pdd-kit pins, so nothing was installed" >&2; exit 1; }`,
    ];
}
/**
 * The shell line that unsets every variable in the environment whose name is one of `names` in any case, as Windows reads
 * names. It lists and matches the names in the C locale, where case is ASCII's whatever locale the shell runs in: in a
 * Turkish one, `i` isn't `I` in another case. The commands after it keep the shell's locale. awk lists the names from
 * ENVIRON, so the script holds only names, never a value, and a trace of it shows no secret the environment holds. It
 * stops when awk or grep fails, even after part of its output, rather than go on with a spelling it couldn't see; only
 * grep's "no match" goes on.
 */
const unsetEverySpelling = (names) => {
    const refuse = `{ command -p printf '%s\\n' "the environment's variable names can't be read, so elan didn't run and downloaded nothing" >&2; exit 1; }`;
    return [
        `spelling_names="$(LC_ALL=C command -p awk 'BEGIN { for (name in ENVIRON) print name }')" || ${refuse}`,
        `spelling_status=0; spelled="$(command -p printf '%s\\n' "$spelling_names" | LC_ALL=C command -p grep -ixE '${names.join("|")}')" || spelling_status=$?`,
        `[ "$spelling_status" -le 1 ] || ${refuse}`,
        'for name in $spelled; do unset "$name"; done',
    ].join("; ");
};
/**
 * The lines that settle the elan home and export it as ELAN_HOME, so every later line and every elan and lake they run
 * use the one folder these lines checked, and nothing derives it again after a `cd`. elan 4.4.0 joins a present
 * ELAN_HOME, an empty one included, to the folder each of its commands runs in (`elan_home`, src/elan-utils/src/utils.rs),
 * so a relative or empty one names a different folder in each Lake package. With no ELAN_HOME the home is HOME's `.elan`.
 * The path must be absolute by the rules of the system the script runs on: it starts with `/` on Linux and macOS; under
 * Git for Windows, `cygpath -w` gives it as Windows names it, and it starts with a drive letter and a separator, or is a
 * UNC path with both a server and a share. They stop on an empty one, a relative one, one with a control character, which a GITHUB_PATH line can't
 * carry, and one with PATH's separator (`:`, or `;` on Windows), which would split the toolchain's folder on PATH, naming
 * the variable. `pinnedLeanInstalled` applies the same rules. Before they export ELAN_HOME, they remove every other
 * spelling of it, such as `Elan_Home`, which Windows reads as the same name. They set `elan_dir` to the same folder as the
 * shell's own tools spell it, for the lines after them.
 */
function elanHomeLines() {
    const refuse = (what) => `{ command -p printf '%s\\n' "${what}, so elan didn't run and downloaded nothing: set ELAN_HOME to an absolute path" >&2; exit 1; }`;
    return [
        'case "$(command -p uname -s)" in MINGW* | MSYS* | CYGWIN*) windows=1 ;; *) windows= ;; esac',
        'if [ -n "${ELAN_HOME+set}" ]; then elan_home="$ELAN_HOME"; named=ELAN_HOME; else elan_home="${HOME:-}"; named=HOME; fi',
        `case "$named:$elan_home" in ELAN_HOME:) ${refuse(homeRefusals.emptyElanHome)} ;; HOME:) ${refuse(homeRefusals.emptyHome)} ;; *[[:cntrl:]]*) ${refuse(`$named ${homeRefusals.control}`)} ;; esac`,
        '[ -z "$windows" ] || elan_home="$(command -p cygpath -w "$elan_home")"',
        `case "$windows:$elan_home" in :/*:*) ${refuse(`$named ${homeRefusals.separator}`)} ;; :/*) ;; 1:*";"*) ${refuse(`$named ${homeRefusals.separator}`)} ;; 1:[A-Za-z]:[/\\\\]* | 1:\\\\\\\\[!/\\\\]*[/\\\\][!/\\\\]*) ;; *) ${refuse(`$named ${homeRefusals.relative}`)} ;; esac`,
        'if [ "$named" = ELAN_HOME ]; then :; elif [ -n "$windows" ]; then elan_home="$elan_home\\.elan"; else elan_home="$elan_home/.elan"; fi',
        // Every other spelling of ELAN_HOME goes before the one checked is exported: a shell tells them apart, but Windows
        // reads names in any case, so elan there could read another.
        unsetEverySpelling(["ELAN_HOME"]),
        'ELAN_HOME="$elan_home"',
        "export ELAN_HOME",
        // The same folder as this shell's own tools spell it, for the lines after these: under Git for Windows, cygpath -u's
        // spelling of the one ELAN_HOME exported.
        'if [ -n "$windows" ]; then elan_dir="$(command -p cygpath -u "$ELAN_HOME")"; else elan_dir="$ELAN_HOME"; fi',
    ];
}
/** What `elanHomeLines` and `pinnedLeanInstalled` say when they refuse a home, after the variable's name where it has none. */
const homeRefusals = {
    emptyElanHome: "ELAN_HOME is set but empty, which elan reads as the folder each command runs in",
    emptyHome: "ELAN_HOME isn't set and HOME is empty",
    control: "holds a control character",
    relative: "isn't an absolute path on this system, and elan reads a relative one from the folder each command runs in",
    separator: "holds PATH's separator, which the pinned toolchain's folder can't carry on PATH",
};
/**
 * The shell script that installs the pinned elan, `elanPin`, the way elan's own elan-init.sh does at that release: it
 * downloads the release's archive for the machine, checked as `checkedDownload` checks it, unpacks the one `elan-init`
 * in it and runs `elan-init -y --default-toolchain none`. It leaves an elan already on PATH as it is. Under GitHub Actions
 * it adds elan's bin folder to `$GITHUB_PATH`, as Windows names it on Windows, so the steps after it find `elan` and
 * `lake`. It is one command a line, so `.join("\n")` is the script.
 */
function elanInstallLines() {
    // elan is installed only to run the pinned Lean: on a machine Lean has no build for, such as a Linux whose C library
    // is musl, it stops first, before it downloads anything.
    return [
        "set -eu",
        systemLine,
        buildGuardLine(`Lean ${leanToolchainPin.version}`, Object.keys(leanToolchainPin.archives), targetsOf(leanToolchainPin.archives)),
        "if command -v elan >/dev/null; then exit 0; fi",
        ...elanHomeLines(),
        'work="$(command -p mktemp -d)"',
        "trap 'command -p rm -rf \"$work\"' EXIT",
        ...checkedDownload(`elan ${elanPin.version}`, `https://github.com/leanprover/elan/releases/download/v${elanPin.version}`, elanPin.archives),
        'command -p mkdir "$work/elan"',
        ...findUnzipLines,
        `case "$archive" in *.zip) ${unzipLine('"$work/$archive"', '"$work/elan"')} ;; *) command -p tar -xzf "$work/$archive" -C "$work/elan" ;; esac`,
        'init="$work/elan/elan-init"',
        '[ -f "$init" ] || init="$init.exe"',
        '"$init" -y --default-toolchain none',
        'bin="$elan_dir/bin"',
        'case "$system" in MINGW* | MSYS*) bin="$(command -p cygpath -w "$bin")" ;; esac',
        `[ -z "\${GITHUB_PATH:-}" ] || command -p printf '%s\\n' "$bin" >> "$GITHUB_PATH"`,
    ];
}
/**
 * The shell script that installs the pinned Lean toolchain, `leanToolchainPin`, where elan looks for it, so elan never
 * downloads it: elan names the toolchain `leanprover/lean4:v4.34.0` the folder `leanprover--lean4---v4.34.0` under its
 * `toolchains` (`Toolchain::from`, src/elan/toolchain.rs at elan 4.4.0), and runs a toolchain whose folder is there
 * without installing it (`exists`, `install_from_dist_if_not_installed`). The script downloads the release's zip for the
 * machine, checked as `checkedDownload` checks it, into a folder it makes beside that one, unzips it there, and moves its
 * one toolchain folder, which must hold `bin/lean`, into place: it gives the folder elan's name inside its own folder,
 * then moves it into `toolchains`. That move fails when a folder of the name is there and holds anything, on Linux, macOS
 * and Windows alike, so the run never writes into a folder another install made. A toolchain folder already there is
 * left as it is, and so is everything in it. When another install puts one there between the run's look and its move,
 * the run uses it if it holds `bin/lean`, and stops otherwise. It runs no elan, so it needs none on PATH. It is one
 * command a line, so `.join("\n")` is the script.
 */
function leanToolchainInstallLines() {
    return [
        "set -eu",
        ...elanHomeLines(),
        'toolchains="$elan_dir/toolchains"',
        `dest="$toolchains/${elanToolchainFolder(leanToolchainPin.toolchain)}"`,
        'if [ -e "$dest" ]; then exit 0; fi',
        systemLine,
        'command -p mkdir -p "$toolchains"',
        'work="$(command -p mktemp -d "$toolchains/.pdd-kit-lean.XXXXXX")"',
        "trap 'command -p rm -rf \"$work\"' EXIT",
        ...checkedDownload(`Lean ${leanToolchainPin.version}`, `https://github.com/leanprover/lean4/releases/download/v${leanToolchainPin.version}`, leanToolchainPin.archives),
        ...findUnzipLines,
        unzipLine('"$work/$archive"', '"$work/lean"'),
        'set -- "$work/lean"/*',
        '[ "$#" = 1 ] && { [ -f "$1/bin/lean" ] || [ -f "$1/bin/lean.exe" ]; } || { echo "$archive holds no one toolchain folder with bin/lean, so nothing was installed" >&2; exit 1; }',
        'command -p mkdir "$work/place"',
        'command -p mv "$1" "$work/place/${dest##*/}"',
        `command -p mv "$work/place/\${dest##*/}" "$toolchains/" 2>/dev/null || { [ -f "$dest/bin/lean" ] || [ -f "$dest/bin/lean.exe" ]; } || { command -p printf '%s\\n' "the toolchain couldn't be moved to $dest, and no toolchain with bin/lean is there, so nothing was installed" >&2; exit 1; }`,
    ];
}
/**
 * The shell lines that let elan run only the pinned Lean toolchain, never one it would download. elan 4.4.0 downloads
 * any toolchain it selects that isn't installed, with no checksum and no setting that turns that off
 * (`Cfg::find_override_toolchain_or_default`, src/elan/config.rs, and `Toolchain::install_from_dist_if_not_installed`,
 * src/elan/toolchain.rs). So these lines settle the elan home as `elanHomeLines` does and export it, and stop unless the
 * pinned toolchain's `bin` there holds an executable `lean` and `lake` under this system's names (`lean.exe` and
 * `lake.exe` under Git for Windows). They set LAKE and LEAN to those programs' absolute paths: the commands after them
 * run `"$LAKE"` (and `"$LAKE" env "$LEAN"` where they need Lake's environment), never a `lake` or `lean` PATH names, so
 * an unusable pinned program can't fall through to another. They remove every spelling of ELAN_TOOLCHAIN and of each of
 * `leanOverrides`, the variables Lake reads to pick a toolchain or a program, then set the pinned toolchain's own, as
 * `pinnedLeanChildEnvironment` does: LAKE_OVERRIDE_LEAN false, so Lake uses the Lean beside it, LEAN and LEAN_SYSROOT the
 * pinned lean and toolchain folder, and ELAN empty, so Lake starts no elan. They put that `bin` first on PATH, for the tools the pinned lake starts itself, and export `ELAN_TOOLCHAIN` naming the
 * toolchain, which elan takes before any directory override or lean-toolchain file (`Cfg::find_override`) should anything
 * still ask elan.
 */
function pinnedLeanLines() {
    return [
        ...elanHomeLines(),
        `lean_home="$elan_dir/toolchains/${elanToolchainFolder(leanToolchainPin.toolchain)}"`,
        'lean_bin="$lean_home/bin"',
        'if [ -n "$windows" ]; then exe=.exe; else exe=; fi',
        'LAKE="$lean_bin/lake$exe"',
        'LEAN="$lean_bin/lean$exe"',
        `{ [ -f "$LAKE" ] && [ -x "$LAKE" ] && [ -f "$LEAN" ] && [ -x "$LEAN" ]; } || { command -p printf '%s\\n' "${missingLean("$lean_home")}" >&2; exit 1; }`,
        // Every spelling of ELAN_TOOLCHAIN and of each variable Lake reads to pick a toolchain or a program goes (Windows reads
        // names in any case), then the pinned toolchain's own, as pinnedLeanChildEnvironment gives them.
        unsetEverySpelling(["ELAN_TOOLCHAIN", ...leanOverrides]),
        'LAKE_OVERRIDE_LEAN=false',
        'LEAN="$lean_bin/lean$exe"',
        'LEAN_SYSROOT="$lean_home"',
        "ELAN=",
        "export LAKE_OVERRIDE_LEAN LEAN LEAN_SYSROOT ELAN",
        'PATH="$lean_bin:$PATH"',
        "export PATH",
        `ELAN_TOOLCHAIN=${leanToolchainPin.toolchain}`,
        "export ELAN_TOOLCHAIN",
    ];
}
/** The toolchain names a refusal prints as they are: any other text a lean-toolchain holds is the repository's, never printed. */
const toolchainName = /^leanprover\/lean4:v[0-9]+\.[0-9]+\.[0-9]+(-rc[0-9]+)?$/;
/**
 * The shell lines that stop unless the Lake package in the current folder names the pinned toolchain in its
 * lean-toolchain, so a package that asks for another toolchain is never built with the pinned one in its place, nor
 * handed to elan to download. The refusal prints what the file names only when it is a toolchain name
 * (`toolchainName`), and the folder with its control characters taken out, so a repository's text can't start a line of
 * its own in a CI log.
 */
function pinnedLeanPackageLines() {
    const refusal = (says) => `command -p printf '%s\\n' "$here/lean-toolchain ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name ${leanToolchainPin.toolchain} there" >&2`;
    return [
        `named="$(command -p sed -n '1s/[[:space:]]*$//p' lean-toolchain 2>/dev/null || :)"`,
        `[ "$named" = ${leanToolchainPin.toolchain} ] || { here="$(pwd | command -p tr -d '[:cntrl:]')"; if command -p printf '%s\\n' "$named" | command -p grep -Eqx '${toolchainName.source.slice(1, -1).replaceAll("\\/", "/")}'; then ${refusal(`names $named, not ${leanToolchainPin.toolchain}`)}; else ${refusal(`doesn't name ${leanToolchainPin.toolchain}`)}; fi; exit 1; }`,
    ];
}
/**
 * The variables Lake reads, at the pinned Lean, to pick a toolchain or a program it runs, besides PATH, ELAN_HOME and
 * ELAN_TOOLCHAIN: `findInstall?`, `findLeanInstall?`, `findLakeInstall?` and `findElanInstall?`, and `LeanInstall.get`'s
 * `findAr` and `setCc`, in Lake's Config/InstallPath.lean, and `getCurl` in Util/Url.lean.
 */
const leanOverrides = ["LAKE_OVERRIDE_LEAN", "LEAN", "LEAN_SYSROOT", "LAKE_HOME", "ELAN", "LEAN_CC", "LEAN_AR", "CURL"];
/**
 * The environment for every Lean and Lake process pdd-kit starts: `env` without any spelling of PATH, ELAN_HOME,
 * ELAN_TOOLCHAIN or `leanOverrides` (Windows reads names in any case), then the pinned toolchain's own: its `bin` first
 * on PATH, ELAN_HOME the home checked, ELAN_TOOLCHAIN naming it, LAKE_OVERRIDE_LEAN false, so Lake uses the Lean beside
 * it, LEAN and LEAN_SYSROOT that lean and the toolchain's folder, and ELAN empty, so Lake starts no elan.
 */
function pinnedLeanChildEnvironment(env, pinned, platform = process.platform) {
    const replaced = new Set(["PATH", "ELAN_HOME", "ELAN_TOOLCHAIN", ...leanOverrides]);
    const pathKey = Object.keys(env).find(key => key.toUpperCase() === "PATH") ?? "PATH";
    const path = [pinned.bin, ...env[pathKey] ? [env[pathKey]] : []].join(platform === "win32" ? ";" : ":");
    const kept = Object.fromEntries(Object.entries(env).filter(([key]) => !replaced.has(key.toUpperCase())));
    return {
        ...kept,
        [pathKey]: path, ELAN_HOME: pinned.home, ELAN_TOOLCHAIN: leanToolchainPin.toolchain,
        LAKE_OVERRIDE_LEAN: "false", LEAN: pinned.lean, LEAN_SYSROOT: pinned.folder, ELAN: "",
    };
}
/** What a check says when the pinned toolchain isn't in `folder` with an executable `bin/lean` and `bin/lake`. */
const missingLean = (folder) => `Lean ${leanToolchainPin.version} isn't where elan finds it (${folder}), so elan didn't run and downloaded nothing: install it with PDD Kit's pinned Lean install first`;
/**
 * The pinned Lean toolchain in the elan home `env` names, by the rules `elanHomeLines` applies on `platform`: the
 * absolute paths of its own `lake` and `lean`, which every `lake` and `lake env lean` pdd-kit runs are, and the
 * environment `pinnedLeanChildEnvironment` makes from `env` for that toolchain, with ELAN_HOME the home checked,
 * normalized. Or why Lean
 * mustn't run: the home is empty, relative on this system, or holds a control character or PATH's separator, or the
 * toolchain's `bin` doesn't hold an executable `lean` and `lake` there under this system's names. It never falls back to a
 * lake on PATH.
 */
async function pinnedLeanInstalled(env = process.env, platform = process.platform) {
    const windows = platform === "win32";
    const paths = windows ? win32 : posix;
    const named = env.ELAN_HOME !== undefined ? "ELAN_HOME" : "HOME";
    const given = env.ELAN_HOME ?? env.HOME ?? (windows ? homedir() : "");
    const refuse = (what) => ({ problem: `${what}, so elan didn't run and downloaded nothing: set ELAN_HOME to an absolute path` });
    if (given === "")
        return refuse(named === "ELAN_HOME" ? homeRefusals.emptyElanHome : homeRefusals.emptyHome);
    if (/[\x00-\x1f\x7f]/.test(given))
        return refuse(`${named} ${homeRefusals.control}`);
    // Fully qualified once normalized: a drive's root, or a UNC path with a server and a share, on Windows.
    const normalized = paths.normalize(given);
    if (!(windows ? /^([A-Za-z]:\\|\\\\[^\\]+\\[^\\]+)/.test(normalized) : normalized.startsWith("/")))
        return refuse(`${named} ${homeRefusals.relative}`);
    if (normalized.includes(windows ? ";" : ":"))
        return refuse(`${named} ${homeRefusals.separator}`);
    const home = named === "ELAN_HOME" ? normalized : paths.join(normalized, ".elan");
    const folder = paths.join(home, "toolchains", elanToolchainFolder(leanToolchainPin.toolchain));
    const bin = paths.join(folder, "bin");
    const program = (name) => paths.join(bin, windows ? `${name}.exe` : name);
    const runnable = async (path) => (await stat(path).catch(() => undefined))?.isFile() === true && (windows || await access(path, constants.X_OK).then(() => true, () => false));
    if (!await runnable(program("lean")) || !await runnable(program("lake")))
        return { problem: missingLean(folder) };
    return { lake: program("lake"), lean: program("lean"), env: pinnedLeanChildEnvironment(env, { home, folder, bin, lean: program("lean") }, platform) };
}
/**
 * The environment to run lake or lean with in the Lake package at `dir`, as `pinnedLeanLines` and
 * `pinnedLeanPackageLines` allow it: `pinnedLeanInstalled`'s, once the package's lean-toolchain names the pinned
 * toolchain. Or why elan mustn't run there. Like the shell lines, it prints what the file names only when it is a
 * toolchain name, and the path with its control characters taken out.
 */
async function pinnedLeanEnvironment(dir, env = process.env) {
    const file = (process.platform === "win32" ? win32 : posix).join(dir, "lean-toolchain");
    const named = (await readFile(file, "utf8").catch(() => "")).split("\n")[0].trimEnd();
    if (named !== leanToolchainPin.toolchain) {
        const shown = file.replace(/[\x00-\x1f\x7f]/g, "");
        const says = toolchainName.test(named) ? `names ${named}, not ${leanToolchainPin.toolchain}` : `doesn't name ${leanToolchainPin.toolchain}`;
        return { problem: `${shown} ${says}, the toolchain PDD Kit pins and checks, so elan didn't run and downloaded nothing: name ${leanToolchainPin.toolchain} there` };
    }
    return pinnedLeanInstalled(env, process.platform);
}
return { elanInstallLines, leanToolchainInstallLines, pinnedLeanLines, pinnedLeanPackageLines, leanOverrides, pinnedLeanChildEnvironment, pinnedLeanInstalled, pinnedLeanEnvironment };
})();

// backends/path-program.ts
const module_backends_path_program = (() => {
/** PATH's folders as Windows reads them: `;` ends one, except inside double quotes, which are no part of a folder. */
function windowsPathFolders(path) {
    const folders = [];
    let folder = "";
    let quoted = false;
    for (const character of path) {
        if (character === "\"")
            quoted = !quoted;
        else if (character === ";" && !quoted) {
            folders.push(folder);
            folder = "";
        }
        else
            folder += character;
    }
    folders.push(folder);
    return folders.map(entry => entry.trim()).filter(Boolean);
}
/** Whether a Windows path names its drive (`C:\`) or its server and share (`\\server\share`), so no folder resolves it again. */
const qualified = (path) => /^[A-Za-z]:[\\/]/.test(path) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+/.test(path);
/**
 * The folders of `env`'s PATH that a program may come from, in their order: on Windows those that name their drive or
 * share (see `qualified`; `\folder` names neither), with PATH's name in any case, elsewhere those that start with `/`.
 * Never a relative or empty entry, which names a folder the command runs in.
 */
function absolutePathFolders(env = process.env, platform = process.platform) {
    if (platform !== "win32")
        return (env.PATH ?? "").split(":").filter(folder => folder.startsWith("/"));
    const key = Object.keys(env).find(name => name.toUpperCase() === "PATH");
    return windowsPathFolders(key === undefined ? "" : env[key] ?? "").filter(qualified);
}
/**
 * Where the program `name` is in `env`'s PATH, as a command run anywhere finds it, reading only `absolutePathFolders`,
 * so a folder the command runs in can't put a program of its own in its place: the first executable file `name`, or
 * `name.exe` on Windows. Undefined when there is none. Run it by the path this gives, never by its name: Windows looks
 * in the current folder first for a name.
 */
function programOnPath(name, env = process.env, platform = process.platform) {
    const paths = platform === "win32" ? win32 : posix;
    const file = platform === "win32" ? `${name}.exe` : name;
    for (const folder of absolutePathFolders(env, platform)) {
        const path = paths.join(folder, file);
        try {
            if (!statSync(path).isFile())
                continue;
            if (platform !== "win32")
                accessSync(path, constants.X_OK);
            return path;
        }
        catch {
            continue;
        }
    }
    return undefined;
}
/**
 * Shell lines that keep only PATH's absolute folders, in their order, and export it, so every program the lines after
 * them name, such as `git` or `lsc`, comes from one of those folders, never from a relative or empty entry that names a
 * folder the command runs in. They use only the shell's own commands while PATH changes. With no absolute folder they
 * stop: an empty PATH would search the current folder. Git for Windows' shell writes PATH with `/` folders too.
 */
const absolutePathLines = [
    'path_left="${PATH:-}:"',
    "path_kept=",
    'while [ -n "$path_left" ]; do',
    '  path_folder="${path_left%%:*}"',
    '  path_left="${path_left#*:}"',
    '  case "$path_folder" in /*) path_kept="${path_kept:+$path_kept:}$path_folder" ;; esac',
    "done",
    `[ -n "$path_kept" ] || { printf '%s\\n' "PATH names no absolute folder, so no program can be found outside the folder this runs in: nothing ran" >&2; exit 1; }`,
    'PATH="$path_kept"',
    "export PATH",
    "unset path_left path_kept path_folder",
];
return { windowsPathFolders, qualified, absolutePathFolders, programOnPath, absolutePathLines };
})();

// program-launch.ts
const module_program_launch = (() => {
const { absolutePathFolders, programOnPath, qualified } = module_backends_path_program;
/**
 * The file a launch starts for `program`, its argv[0]: as given when it names a folder, or anywhere but Windows. On
 * Windows a bare name becomes its `.exe` in `env`'s PATH (`programOnPath`), since Windows' own search, which Node runs
 * in the process that starts the program, looks in the folder the program runs in first. Undefined when PATH's drive or
 * share folders hold none.
 */
function launchFile(program, env = process.env, platform = process.platform) {
    if (platform !== "win32" || /[\\/:]/.test(program))
        return program;
    return programOnPath(program.replace(/\.exe$/i, ""), env, platform);
}
/** Why a launch started nothing, when `launchFile` found no file for `program`. */
const notOnPath = (program) => `${program} isn't in any folder PATH names by its drive or share, so it wasn't started`;
/**
 * `env` for a program pdd-kit starts. On Windows it sets NoDefaultCurrentDirectoryInExePath, which Microsoft documents
 * for this: a program that looks up another by its bare name, as cmd.exe does for each command of a .cmd or .bat file
 * (`node` in npm's shims), then searches PATH only, never first the folder it runs in, which can hold a program of the
 * same name. pdd-kit's plugin launchers and installer set it for the same reason. Its PATH keeps only the folders that
 * name their drive or share (`absolutePathFolders`), as `launchFile` reads it: the variable keeps the search out of the
 * folder only where PATH doesn't name it, and a relative entry names a folder wherever the program runs. Each of the two
 * is kept once: of PATH's spellings, the one Node hands a child on Windows, the first in sort order. A PATH with no such
 * folder, or none at all, becomes Windows' own folder (`windowsFolder`): an empty or missing PATH names the folder a
 * shell such as Git for Windows' sh runs in.
 */
function childEnv(env = process.env, platform = process.platform) {
    if (platform !== "win32")
        return env;
    const path = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0] ?? "Path";
    const others = Object.entries(env).filter(([name]) => !["PATH", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(name.toUpperCase()));
    const folders = absolutePathFolders({ [path]: env[path] }, platform).map(folder => folder.includes(";") ? `"${folder}"` : folder);
    return { ...Object.fromEntries(others), [path]: folders.length ? folders.join(";") : windowsFolder(env), NoDefaultCurrentDirectoryInExePath: "1" };
}
/**
 * Windows' own programs' folder: `System32` in SystemRoot when that names its drive or share and holds no `;` or `"`,
 * which PATH would read as more than one folder, else in `C:\Windows`.
 */
function windowsFolder(env) {
    const name = Object.keys(env).filter(key => key.toUpperCase() === "SYSTEMROOT").sort()[0];
    const root = name === undefined ? undefined : env[name];
    return win32.join(root !== undefined && qualified(root) && !/[;"]/.test(root) ? root : "C:\\Windows", "System32");
}
/**
 * Sets {@link childEnv}'s variable in `env`, pdd-kit's own environment unless another is given. Node's own search for a
 * program pdd-kit starts by a bare name reads it from there, so on Windows that search then skips the folder pdd-kit
 * runs in too, and so does every program that inherits the environment. The `pdd-kit` command sets it first.
 */
function searchPathOnly(env = process.env, platform = process.platform) {
    if (platform !== "win32")
        return;
    for (const name of Object.keys(env))
        if (name.toUpperCase() === "NODEFAULTCURRENTDIRECTORYINEXEPATH")
            delete env[name];
    env.NoDefaultCurrentDirectoryInExePath = "1";
}
return { launchFile, notOnPath, childEnv, searchPathOnly };
})();

// backends/lemmascript/trust.ts
const module_backends_lemmascript_trust = (() => {
/**
 * LemmaScript's trust gate, which the prove command runs through `pdd-kit tool lemmascript trust` and CI through the
 * committed trust gate: what the proofs of a set of TypeScript files assume is what `lsc` and Lean say they assume, and
 * each assumption carries its own `// TRUSTED: <why>` comment. For each file it reads `lsc extract` (the functions lsc
 * takes into its model and the externs it assumes) and Lean's audit of the built modules (PddKitAudit.lean, which
 * replays every constant through the kernel), and fails on
 *
 * - a function lsc extracts with no theorem `<f>.spec` whose statement Lean's kernel finds definitionally equal to the
 *   generated def `<f>.spec_triple`, the theorem `prove_correct <f>` proves;
 * - a `//@ skip` (lsc leaves the statement or function out of the model), except on a whole function of a `*.test.ts`
 *   file marked `// pdd_refute: <name>`, a refuted SPOT, which no file outside the tests may import;
 * - a refuted SPOT that Lean proves, or doesn't reach, with its `//@ skip` off (see `refuteCheck`);
 * - a `//@ verify` that leaves a function out (lsc then extracts only the functions that carry it);
 * - `sorryAx`, `native_decide`'s axioms, `@[extern]` or `@[implemented_by]` on any constant of the modules, and any axiom
 *   but Lean's three standard ones and the `<f>_spec` lsc writes for an extern;
 * - an extern lsc assumes (an `opaque <f>` and its `axiom <f>_spec` in `.types.lean`) that isn't an `//@ extern` site
 *   carrying a TRUSTED comment, unless it is a function imported from a file of the repository the gate also checks,
 *   which proves it there; and any TRUSTED comment that sits on no `//@ extern`.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { nativeAxioms, parseLeanAudit, standardAxioms } = module_backends_lean_kit_audit_records;
const { legacyRoot } = module_backends_layout;
const { blockTop, matchTrusted, readSourceText, verdict } = module_backends_trust_kit_sites;
const { pinnedLeanEnvironment } = module_backends_lean_kit_elan;
const { childEnv, launchFile, notOnPath } = module_program_launch;
const { realPathAsStored, shownPath } = module_workflows_lib_repository_paths;
const { programOnPath } = module_backends_path_program;
/** Node's own process runner, as the committed trust gate has it. */
const spawnRun = (argv, cwd, env) => new Promise(done => {
    const childEnvironment = childEnv(env ?? process.env);
    const file = launchFile(argv[0], childEnvironment);
    if (file === undefined)
        return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
    const child = spawn(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on("close", code => done({ code, stdout, stderr }));
});
const strings = (value) => Array.isArray(value) && value.every(entry => typeof entry === "string");
/** `lsc extract`'s report, read for what the gate needs: each function's name and each extern's names and contract. */
function readExtract(stdout) {
    let value;
    try {
        value = JSON.parse(stdout);
    }
    catch {
        return "it printed no JSON";
    }
    const report = value;
    if (!Array.isArray(report?.functions) || !Array.isArray(report.externs))
        return "its report has no functions and externs";
    const functions = [];
    for (const entry of report.functions) {
        if (typeof entry?.name !== "string")
            return "a function in its report has no name";
        functions.push(entry.name);
    }
    const externs = [];
    for (const entry of report.externs) {
        if (typeof entry?.qualified !== "string" || !strings(entry.requires) || !strings(entry.ensures))
            return "an extern in its report has no name or contract";
        externs.push({ qualified: entry.qualified, flat: typeof entry.flat === "string" ? entry.flat : entry.qualified.replace(/\./g, "_"), requires: entry.requires, ensures: entry.ensures });
    }
    return { functions, externs };
}
/** lsc's line directive, as it reads one: `//@ <keyword>` first on its line (tools/src/extract.ts, hasLineDirective). */
const directive = (keyword) => new RegExp(`^[ \\t]*//@ ${keyword}\\b`);
/** The name a line declares a function under: `function f`, `export async function f`, `const f =`, else nothing. */
const declaredFunction = (code) => /^\s*(?:export\s+)?(?:declare\s+)?(?:async\s+)?function\s*\*?\s*([\w$]+)/.exec(code)?.[1] ?? /^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=]*)?=/.exec(code)?.[1];
/** The first line at or after `line` that holds code, which the comments above belong to. */
function codeAfter(source, line) {
    for (let at = line; at <= source.code.length; at++)
        if (source.code[at - 1].trim() !== "")
            return at;
    return undefined;
}
/** Each `//@ extern` line of `source`: the name it states, or the name of the function it sits above, and the line of that function. */
function externSites(source) {
    const found = [];
    for (const comment of source.comments) {
        if (!directive("extern").test(comment.text))
            continue;
        const at = codeAfter(source, comment.line + 1);
        const named = /^[ \t]*\/\/@ extern[ \t]+(\S+)/.exec(comment.text)?.[1];
        if (at === undefined)
            continue;
        found.push({ name: named ?? declaredFunction(source.code[at - 1]), line: at });
    }
    return found;
}
/**
 * The TypeScript compiler the installed lsc translates with: lsc reads TypeScript through ts-morph, which carries it, so
 * the gate parses and resolves imports exactly as lsc's own compiler does. Undefined when lsc isn't on PATH as a
 * Node package (a fake one, say).
 */
function lscTypeScript(env = process.env) {
    for (const folder of (env.PATH ?? "").split(delimiter).filter(Boolean)) {
        const lsc = join(folder, "lsc");
        if (!existsSync(lsc))
            continue;
        try {
            return createRequire(realpathSync(lsc))("ts-morph").ts;
        }
        catch {
            return undefined;
        }
    }
    return undefined;
}
const scriptKind = (ts, file) => {
    const extension = extname(file).toLowerCase();
    return extension === ".tsx" ? ts.ScriptKind.TSX : extension === ".jsx" ? ts.ScriptKind.JSX : [".js", ".mjs", ".cjs"].includes(extension) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
};
/** The value bindings a file's import declarations make, as TypeScript parses them: each local name, what it imports, from where, and the declaration's line. */
function importBindings(ts, file, text) {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
    const found = [];
    const kind = ts.SyntaxKind;
    ts.forEachChild(tree, statement => {
        if (statement.kind !== kind.ImportDeclaration)
            return;
        const specifier = statement.moduleSpecifier;
        const clause = statement.importClause;
        if (clause === undefined || clause.isTypeOnly || typeof specifier?.text !== "string")
            return;
        const line = tree.getLineAndCharacterOfPosition(statement.getStart()).line + 1;
        if (clause.name)
            found.push({ local: clause.name.text, imported: "default", specifier: specifier.text, line });
        const named = clause.namedBindings;
        if (named !== undefined && named.kind === kind.NamespaceImport && named.name)
            found.push({ local: named.name.text, imported: "*", specifier: specifier.text, line });
        for (const element of named?.elements ?? [])
            if (!element.isTypeOnly)
                found.push({ local: element.name.text, imported: element.propertyName?.text ?? element.name.text, specifier: specifier.text, line });
    });
    return found;
}
/** Every module a file names, as TypeScript parses it: import and export-from declarations, `import x = require(…)`, `import(…)` and `require(…)` with a literal. */
function moduleSpecifiers(ts, file, text) {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
    const kind = ts.SyntaxKind;
    const found = [];
    const literal = (node) => node?.kind === kind.StringLiteral || node?.kind === kind.NoSubstitutionTemplateLiteral ? String(node.text) : undefined;
    const visit = (node) => {
        if (node.kind === kind.ImportDeclaration || node.kind === kind.ExportDeclaration) {
            const name = literal(node.moduleSpecifier);
            if (name !== undefined)
                found.push(name);
        }
        else if (node.kind === kind.ExternalModuleReference) {
            const name = literal(node.expression);
            if (name !== undefined)
                found.push(name);
        }
        else if (node.kind === kind.CallExpression) {
            const callee = node.expression;
            const first = node.arguments?.[0];
            if ((callee.kind === kind.ImportKeyword || (callee.kind === kind.Identifier && callee.text === "require")) && literal(first) !== undefined)
                found.push(literal(first));
        }
        ts.forEachChild(node, visit);
    };
    visit(tree);
    return found;
}
/** Where TypeScript resolves `specifier` from `file`, with the nearest tsconfig.json's options and JavaScript allowed, or nothing. */
function resolveWith(ts, cache, specifier, file) {
    const config = ts.findConfigFile(dirname(file), path => ts.sys.fileExists(path)) ?? "";
    let options = cache.get(config);
    if (options === undefined) {
        const read = config ? ts.readConfigFile(config, path => ts.sys.readFile(path)).config : undefined;
        options = { ...read === undefined ? {} : ts.parseJsonConfigFileContent(read, ts.sys, dirname(config)).options, allowJs: true };
        cache.set(config, options);
    }
    const found = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule?.resolvedFileName;
    return found === undefined ? undefined : resolve(found);
}
const isTestFile = (file) => /\.test\.[cm]?[jt]sx?$/.test(file);
/** The Lake package a TypeScript file builds in, as the backend's commands find it (see `lake_package` in index.ts). */
async function lakePackage(file, root) {
    const exists = (path) => readFile(path).then(() => true, () => false);
    const hasLakefile = async (dir) => await exists(join(dir, "lakefile.lean")) || await exists(join(dir, "lakefile.toml"));
    let dir = dirname(file);
    while (!await exists(join(dir, "package.json")) && dir !== root && dirname(dir) !== dir)
        dir = dirname(dir);
    if (!await exists(join(dir, "package.json")))
        dir = root;
    if (await hasLakefile(dir))
        return dir;
    const legacy = join(root, legacyRoot("lemmascript"));
    return await hasLakefile(legacy) ? legacy : undefined;
}
const leanParts = ["types", "def", "spec", "proof"];
/** The trust account of `files`, as lines ending with the verdict, and whether it holds. */
async function lemmascriptTrust(options) {
    const run = options.run ?? spawnRun;
    const root = resolve(options.root);
    /** A file as the gate shows it: its path from the project's real top, the same for every way of naming it. */
    const show = (path) => shownPath(root, path);
    /** Which file `path` names: its real path as the system names it, or the path itself where that can't be read. */
    const identity = (path) => {
        try {
            return realPathAsStored(path);
        }
        catch {
            return resolve(path);
        }
    };
    // Each file by the one name it was given, which the tools run on and its scratch copy is written beside. Two names of one
    // file (through a link, in another case, by an 8.3 name) are refused, never read as one: each name is a module of its
    // own, which may be a test where the other isn't, or read its imports from elsewhere.
    const named = new Map();
    const twice = [];
    for (const file of options.files.map(file => resolve(file))) {
        const first = named.get(identity(file));
        if (first === undefined)
            named.set(identity(file), file);
        else if (first !== file)
            twice.push([first, file]);
    }
    const files = [...named.values()].sort((a, b) => show(a) < show(b) ? -1 : show(a) > show(b) ? 1 : 0);
    /** The name this gate reads the file at `path` by, when it is one of the files it checks, however `path` names it. */
    const checked = (path) => named.get(identity(path));
    const lines = [];
    let problems = 0;
    const fail = (line) => { problems++; lines.push(line); };
    for (const [first, second] of twice)
        fail(`PROBLEM    ${show(first)} is named twice, as ${first} and ${second}: name each file once, since each name is read as a module of its own`);
    const env = { ...process.env, LSC_RUN_LOG: "false" };
    const extracted = new Map();
    const sources = new Map();
    const sites = [];
    const typescript = options.typescript ?? lscTypeScript();
    const resolutions = new Map();
    let missingTypeScript = false;
    const needTypeScript = (why) => {
        if (typescript === undefined && !missingTypeScript) {
            missingTypeScript = true;
            fail(`PROBLEM    TypeScript's compiler, which lsc carries, isn't on PATH, so ${why} can't be read`);
        }
        return typescript;
    };
    for (const file of files) {
        const text = await readFile(file, "utf8").catch(() => undefined);
        if (text === undefined) {
            fail(`PROBLEM    ${show(file)} can't be read`);
            continue;
        }
        sources.set(file, readSourceText(file, text, "typescript"));
        const result = await run(["lsc", "extract", file], root, env);
        const report = result.code === 0 ? readExtract(result.stdout) : `it exited ${result.code ?? "without starting"}: ${(result.stderr || result.stdout).trim().split("\n").slice(-3).join(" ")}`;
        if (typeof report === "string") {
            fail(`PROBLEM    lsc extract ${show(file)} failed, so nothing it assumes can be read: ${report}`);
            continue;
        }
        extracted.set(file, report);
    }
    /** The refuted SPOTs of each test file that holds one, which nothing outside the tests may import. */
    const refutes = new Map();
    for (const file of files) {
        const source = sources.get(file);
        const report = extracted.get(file);
        if (source === undefined || report === undefined)
            continue;
        // //@ skip: never, but on a refuted SPOT. lsc reads a directive on any line of a comment, a block comment's too, so every line is read.
        for (const [index, raw] of source.lines.entries()) {
            if (!directive("skip").test(raw))
                continue;
            const comment = { line: index + 1 };
            const at = codeAfter(source, comment.line + 1);
            const top = at === undefined ? undefined : blockTop(source, at);
            // A refuted SPOT is a whole top-level function: its declaration starts the line, below a block of comments that holds the skip and its pdd_refute.
            const name = at === undefined || top === undefined || comment.line < top || /^\s/.test(source.code[at - 1]) ? undefined : declaredFunction(source.code[at - 1]);
            const refuted = isTestFile(file) && name !== undefined && source.comments.some(other => other.line >= top && other.line < at && /^\/\/\s*pdd_refute:\s*\S/.test(other.text.trim()));
            if (!refuted) {
                fail(`SKIP       ${show(file)}:${comment.line}  //@ skip leaves ${name === undefined ? "a statement" : `${name}`} out of what lsc verifies, whatever comment it has: verify it instead (only a refuted SPOT, a whole function of a *.test.ts marked // pdd_refute: <name>, may carry it)`);
                continue;
            }
            refutes.set(file, [...refutes.get(file) ?? [], { name, at: at, skip: comment.line }]);
        }
        // //@ verify: lsc then extracts only the functions that carry it, so the rest would pass unproved.
        if (source.lines.some(line => directive("verify").test(line))) {
            const copy = join(dirname(file), `${basename(file).replace(/\.[cm]?ts$/, "")}.pdd-kit-noverify-${process.pid}.ts`);
            try {
                await writeFile(copy, source.lines.map(line => line.replace(/^([ \t]*)\/\/@ verify\b/, "$1//  verify")).join("\n"));
                const all = await run(["lsc", "extract", copy], root, env);
                const every = all.code === 0 ? readExtract(all.stdout) : "it failed";
                if (typeof every === "string")
                    fail(`PROBLEM    ${show(file)} has //@ verify, and lsc extract without it ${every}, so what it leaves out can't be read`);
                else
                    for (const left of every.functions.filter(name => !report.functions.includes(name)))
                        fail(`VERIFY     ${show(file)}: //@ verify leaves ${left} out of what lsc verifies: verify every function, or move it out of the file`);
            }
            finally {
                await rm(copy, { force: true });
            }
        }
        // Each extern lsc assumes: an //@ extern site with its TRUSTED comment, or a function a checked file proves.
        const placed = externSites(source);
        for (const extern of report.externs) {
            const at = placed.filter(site => site.name === extern.qualified).map(site => site.line);
            const contract = extern.requires.length || extern.ensures.length ? `whose contract is the axiom ${extern.flat}_spec` : "with no contract";
            if (at.length) {
                sites.push({ label: `//@ extern ${extern.qualified} (lsc's opaque ${extern.flat}, ${contract})`, source, anchors: at });
                continue;
            }
            // Not an //@ extern: a function imported from another file, which the code calls. It is proved only when the file
            // it comes from is one this gate checks and lsc reads the function there; otherwise lsc assumes it, an opaque
            // function (deterministic and pure) and any contract an axiom, and the import carries its TRUSTED comment.
            const ts = needTypeScript(`the import ${extern.qualified} comes from`);
            if (ts === undefined)
                continue;
            const head = extern.qualified.split(".")[0];
            const binding = importBindings(ts, file, source.lines.join("\n")).find(entry => entry.local === head);
            const from = binding === undefined ? undefined : resolveWith(ts, resolutions, binding.specifier, file);
            const name = binding?.imported === "*" ? extern.qualified.split(".").slice(1).join(".") : binding?.imported;
            const checkedAs = from === undefined ? undefined : checked(from);
            // The import is proved by the file this gate checked only under the very name it imports: each name of one source
            // reads its own imports from where that name puts it, so another name of it is another module of that source.
            const input = checkedAs !== undefined && checkedAs === from ? checkedAs : undefined;
            const proved = input !== undefined && name !== undefined && name !== "default" && (extracted.get(input)?.functions.includes(name) || extracted.get(input)?.externs.some(other => other.qualified === name));
            const which = checkedAs !== undefined && input === undefined
                ? `which this gate checks only as ${show(checkedAs)}, another name of that source, which reads its own imports from where that name puts it`
                : "which no file this gate checks proves";
            if (proved)
                lines.push(`proved     ${extern.qualified}  imported from ${show(input)}, which this gate checks too`);
            else
                sites.push({ label: `imported ${extern.qualified}, ${which} (lsc's opaque ${extern.flat}, assumed deterministic and pure, ${contract})`, ...binding === undefined ? {} : { source }, anchors: binding === undefined ? [] : [binding.line] });
        }
    }
    // A refuted SPOT is never code anything outside the tests uses: no other file may import its test file at all, as
    // TypeScript resolves the imports, re-exports, dynamic imports and requires of every tracked script.
    if (refutes.size) {
        const ts = needTypeScript("which files import a refuted SPOT");
        if (ts !== undefined) {
            const git = programOnPath("git");
            const listed = git === undefined ? { code: null, stdout: "", stderr: "no git in an absolute folder of PATH" } : await run([git, "ls-files", "-z", "--", "*.ts", "*.tsx", "*.mts", "*.cts", "*.js", "*.jsx", "*.mjs", "*.cjs"], root);
            if (listed.code !== 0)
                fail(`PROBLEM    git ls-files failed, so which files import a refuted SPOT can't be read: ${listed.stderr.trim().slice(0, 200)}`);
            for (const importer of listed.stdout.split("\0").filter(Boolean).map(path => resolve(root, path)).filter(path => !isTestFile(path) && !path.split(sep).includes("node_modules"))) {
                const text = await readFile(importer, "utf8").catch(() => undefined);
                if (text === undefined)
                    continue;
                for (const specifier of new Set(moduleSpecifiers(ts, importer, text))) {
                    const target = resolveWith(ts, resolutions, specifier, importer);
                    const refuted = target === undefined ? undefined : checked(target);
                    if (target !== undefined && refuted !== undefined && refutes.has(refuted))
                        fail(`SKIP       ${show(importer)} imports ${show(target)}, which holds a refuted SPOT: a refuted SPOT is never code anything outside the tests uses`);
                }
            }
        }
    }
    const trust = matchTrusted(sites, [...sources.values()], () => true, root);
    lines.push(...trust.lines);
    problems += trust.problems;
    // Lean's own account of each file's built modules, one file at a time: a SPOT file's types declare the opaque
    // functions its code file defines, so the two can't load into one environment.
    for (const file of files) {
        const report = extracted.get(file);
        if (report === undefined)
            continue;
        const pkg = await lakePackage(file, root);
        if (pkg === undefined) {
            fail(`PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so Lean's audit can't read its proof`);
            continue;
        }
        const base = file.replace(/\.[cm]?ts$/, "");
        const modules = [];
        for (const part of leanParts)
            if (await readFile(`${base}.${part}.lean`).then(() => true, () => false))
                modules.push(`«${basename(base)}.${part}»`);
        const lean = await pinnedLeanEnvironment(pkg, env);
        if ("problem" in lean) {
            fail(`PROBLEM    Lean's audit of ${show(file)} didn't run: ${lean.problem}`);
            continue;
        }
        const audit = await run([lean.lake, "env", lean.lean, "--run", options.auditProgram, ...modules], pkg, lean.env);
        const parsed = parseLeanAudit(audit.stdout, modules);
        if (audit.code !== 0)
            fail(`PROBLEM    Lean's audit of ${show(file)} exited ${audit.code ?? "without starting"}: ${(audit.stderr || "").trim().split("\n").slice(-3).join(" ")}`);
        for (const problem of parsed.problems)
            fail(`PROBLEM    Lean's audit of ${show(file)}: ${problem}`);
        const byName = new Map(parsed.constants.map(constant => [constant.name, constant]));
        /** The axioms lsc writes for the externs it assumes, as `<module>\0<name>`. */
        const generated = new Set(report.externs.filter(extern => extern.requires.length || extern.ensures.length).map(extern => `«${basename(base)}.types»\0${extern.flat}_spec`));
        for (const name of report.functions) {
            const theorem = byName.get(`${name}.spec`);
            const triple = byName.get(`${name}.spec_triple`);
            if (theorem?.kind === "theorem" && triple?.kind === "def" && parsed.states.get(theorem.name) === triple.name)
                lines.push(`proved     ${name}  ${show(file)}  ${theorem.module} proves ${name}.spec, the generated ${name}.spec_triple`);
            else
                fail(`NO PROOF   ${name}  ${show(file)}  no theorem ${name}.spec states the generated ${name}.spec_triple: write prove_correct ${name} in its .proof.lean`);
        }
        const names = new Set([...generated].map(entry => entry.split("\0")[1]));
        const allowed = (axiom) => standardAxioms.includes(axiom) || names.has(axiom);
        for (const constant of parsed.constants) {
            const why = escapes(constant, allowed, generated);
            if (why.length)
                fail(`LEAN       ${constant.module} ${constant.kind} ${constant.user_name}: ${why.join("; ")}`);
        }
        const refuted = refutes.get(file);
        if (refuted !== undefined)
            for (const result of await refuteCheck({ file, source: sources.get(file), refutes: refuted, root, pkg, lean, run, env, show, typescript }))
                if (result.ok)
                    lines.push(result.line);
                else
                    fail(result.line);
    }
    lines.push(verdict(problems));
    return { text: lines.join("\n"), ok: problems === 0 };
}
/** What makes one audited constant fail the gate, whatever comment the source has. */
function escapes(constant, allowed, generated) {
    const why = [];
    if (constant.axioms.includes("sorryAx"))
        why.push("it depends on sorryAx, a proof left open");
    const native = constant.axioms.filter(axiom => nativeAxioms.includes(axiom) || axiom.includes("native_decide"));
    if (native.length)
        why.push(`native_decide trusts the compiler: ${native.join(", ")}`);
    const other = constant.axioms.filter(axiom => axiom !== "sorryAx" && !native.includes(axiom) && !allowed(axiom));
    if (other.length)
        why.push(`it depends on an axiom lsc didn't write for an extern: ${other.join(", ")}`);
    if (constant.kind === "axiom" && !generated.has(`${constant.module}\0${constant.name}`))
        why.push("an axiom lsc didn't write for an extern");
    if (constant.extern)
        why.push("@[extern]: compiled code runs foreign code in its place");
    if (constant.implemented_by !== null)
        why.push(`@[implemented_by ${constant.implemented_by}]`);
    return why;
}
/** `text` as one line of an account: its first line, without control characters, at most 300 characters. */
const shown = (text) => text.split("\n")[0].replace(/[\x00-\x1f\x7f]/g, "").slice(0, 300);
/** The last lines a run printed, as one line of an account. */
const tail = (result) => shown((result.stderr || result.stdout).trim().split("\n").slice(-3).join(" "));
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * The messages about `path` in the output of `lake lean <path> -- --json`: one JSON object a line, beside lake's own log
 * lines, which are left out. `elsewhere` holds the errors Lean reports about any other file, each with its file's name,
 * which no account of `path` may pass over; other files' information and warnings are left out. `malformed` when a line
 * about `path` doesn't have the shape Lean gives a message, so what Lean said can't be read.
 */
function leanMessages(stdout, path) {
    const messages = [];
    const elsewhere = [];
    let malformed = false;
    for (const line of stdout.split("\n")) {
        if (!line.startsWith("{"))
            continue;
        let value;
        try {
            value = JSON.parse(line);
        }
        catch {
            continue;
        }
        const message = value;
        const shaped = typeof message?.severity === "string" && typeof message.pos?.line === "number" && typeof message.pos.column === "number" && typeof message.data === "string";
        const read = shaped ? { severity: message.severity, line: message.pos.line, column: message.pos.column, text: message.data } : undefined;
        if (message?.fileName !== path) {
            if (typeof message?.fileName === "string" && message.severity === "error")
                elsewhere.push({ ...read ?? { severity: "error", line: 0, column: 0, text: "" }, file: message.fileName });
            continue;
        }
        if (read === undefined)
            malformed = true;
        else
            messages.push(read);
    }
    return { messages, elsewhere, malformed };
}
/** A `.proof.lean`'s lines, its imports left out, as the lines it declares itself, without its `prove_correct` blocks, and each block's tactic script. */
function proofParts(lines) {
    const helpers = [];
    const scripts = [];
    for (let at = 0; at < lines.length;) {
        const head = /^prove_correct\s+(\S+)\s+by\b[ \t]*(.*)$/.exec(lines[at]);
        if (head === null) {
            helpers.push(lines[at]);
            at++;
            continue;
        }
        const script = head[2].trim() === "" ? [] : [head[2]];
        for (at++; at < lines.length && (lines[at].trim() === "" || /^\s/.test(lines[at])); at++)
            script.push(lines[at]);
        while (script.length && script.at(-1).trim() === "")
            script.pop();
        scripts.push({ name: head[1], script });
    }
    return { helpers, scripts };
}
/** `script`'s lines moved so the least indented starts at `column`. */
function indented(script, column) {
    const depth = Math.min(...script.filter(line => line.trim() !== "").map(line => line.length - line.trimStart().length));
    return script.map(line => line.trim() === "" ? "" : `${" ".repeat(column)}${line.slice(depth)}`);
}
/** `line` with the Lean name `from`, and `Pure.from`, as `to`. */
const renamed = (line, from, to) => line.replace(new RegExp(`(?<![\\w.'!?])${escaped(from)}(?![\\w'!?])`, "g"), to).replace(new RegExp(`(?<![\\w.'!?])Pure\\.${escaped(from)}(?![\\w'!?])`, "g"), `Pure.${to}`);
/**
 * The Lean the check defines before the refuted SPOTs. `pdd_kit_attempt t` runs `t` with error recovery and
 * `errToSorry` off, and holds only when `t` closes every goal with no error logged and no `sorry` in the proof. Otherwise
 * it puts the state and the messages back as they were and fails, so `first` tries the next attempt: some tactics
 * (`obtain`'s term, a nested `by` with goals left) log an error and go on with a `sorry`, whatever `first` asks. An
 * attempt that runs out of Lean's limits (recursion depth, heartbeats) fails too, as one that can't close its goals
 * does, and each attempt, and the last step, `pdd_kit_reach`, gets the declaration's whole heartbeat budget, so one
 * attempt's work doesn't use up the next one's.
 */
const attemptTactic = [
    "open Lean Elab Tactic in",
    "elab \"pdd_kit_attempt \" t:tactic : tactic => do",
    "  let saved ← saveState",
    "  let log ← Core.getMessageLog",
    "  let goals ← getGoals",
    "  Core.setMessageLog {}",
    "  let ok ← withCurrHeartbeats <| tryCatchRuntimeEx",
    "      (do",
    "        Term.withoutErrToSorry <| withoutRecover <| evalTactic t",
    "        let whole ← goals.allM fun goal => do return !(← instantiateMVars (.mvar goal)).hasSorry",
    "        pure ((← getUnsolvedGoals).isEmpty && whole && !(← Core.getMessageLog).hasErrors))",
    "      (fun _ => pure false)",
    "  Core.setMessageLog log",
    "  unless ok do",
    "    saved.restore",
    "    Core.setMessageLog log",
    "    throwError \"pdd-kit: the attempt failed\"",
    "open Lean Elab Tactic in",
    "elab \"pdd_kit_reach \" t:tactic : tactic => withCurrHeartbeats (evalTactic t)",
];
/** The comments of `text` as TypeScript's parser reads it, by their start and end offsets: the trivia before and after each token. */
function commentRanges(ts, file, text) {
    const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind(ts, file));
    const found = new Map();
    const visit = (node) => {
        for (const range of [...ts.getLeadingCommentRanges(text, node.pos) ?? [], ...ts.getTrailingCommentRanges(text, node.end) ?? []])
            found.set(range.pos, range.end);
        for (const child of node.getChildren(tree))
            visit(child);
    };
    visit(tree);
    return [...found].map(([pos, end]) => ({ pos, end }));
}
/**
 * The text of the scratch copy the refuted-SPOT check generates, from the test file's `source`: the `//@ skip` lines of
 * its refuted SPOTs (`skips`, by line) turned off, and each `//@ lean-module` directive line turned off, since lsc names
 * the files it writes after it. Every other byte is the test file's, so lsc reads each clause as it is written. Each line
 * it turns off must start with its directive, inside a comment as TypeScript, the compiler lsc reads with, parses the file
 * (pdd-kit's own masking doesn't follow a template nested in another's `${}`). Or why no such copy can be made: lsc takes
 * `//@ lean-module <name>` anywhere in the text, inside a string or a clause too, so one anywhere else would either have
 * the copy's files written over the test file's own or, turned off, change what the test file states.
 */
function refuteCopy(source, skips, typescript) {
    const text = source.lines.join("\n");
    const starts = [];
    for (let at = 0, index = 0; index < source.lines.length; at += source.lines[index].length + 1, index++)
        starts.push(at);
    let comments;
    /** Whether column `at` of line `index` starts the line's code and lies in a comment TypeScript reads. */
    const directive = (index, at) => {
        const line = source.lines[index];
        if (at !== line.length - line.trimStart().length || typescript === undefined)
            return false;
        comments ??= commentRanges(typescript, source.path, text);
        const offset = starts[index] + at;
        return comments.some(range => range.pos <= offset && offset < range.end);
    };
    const needs = "TypeScript's compiler, which lsc carries, isn't on PATH, so which lines are comments can't be read";
    const lines = [];
    for (const [index, line] of source.lines.entries()) {
        let copy = line;
        if (skips.has(index + 1)) {
            const at = line.length - line.trimStart().length;
            if (typescript === undefined)
                return { problem: needs };
            if (!/^\/\/@ skip\b/.test(line.slice(at)) || !directive(index, at))
                return { problem: `line ${index + 1} holds a refuted SPOT's \`//@ skip\` that TypeScript doesn't read as a comment, so a copy with it off would change what the test file states` };
            copy = `${line.slice(0, at)}//  skip${line.slice(at + "//@ skip".length)}`;
        }
        for (const match of line.matchAll(/\/\/@ lean-module [A-Za-z0-9_.-]+/g)) {
            if (typescript === undefined)
                return { problem: needs };
            if (!directive(index, match.index))
                return { problem: `line ${index + 1} holds \`//@ lean-module <name>\` other than as a comment line of its own, which lsc reads as the name of the files it writes, so a copy can't be generated without writing over the test file's own generated files or changing what it states` };
            copy = `${copy.slice(0, match.index)}//  lean-module${copy.slice(match.index + "//@ lean-module".length)}`;
        }
        lines.push(copy);
    }
    return { text: lines.join("\n") };
}
/**
 * Whether each refuted SPOT of the test file `file` fails as it must, as the account's lines, each failing the account
 * unless `ok`. A scratch copy of the test file, beside it, has every refuted SPOT's `//@ skip` off, and every `//@
 * lean-module` comment too, since lsc names the files it writes after it. lsc generates it, and its types, spec (the test's own
 * `.spec.lean`, importing the copy's modules) and def build one at a time, each seeing only its own imports, as the real
 * ones do. Then one Lean run checks every refuted SPOT: after the test's `.proof.lean` imports and declarations, without
 * its `prove_correct` blocks, each refuted SPOT's `prove_correct` tries the attempts in turn (grind; simp with the
 * contracts the scratch types state, and decide; each SPOT's own script, with the SPOT's name changed to the refuted
 * one's), each through `pdd_kit_attempt`, and last runs a bare `velvet_vcgen` and fails with a marker holding a fresh
 * random nonce. A block with no error means Lean proved it: NOT REFUTED. A block whose every error is that marker, at
 * that `fail`, means every attempt failed where the claim was reached: refuted. Anything else, and any failure on the
 * way, is a problem. It removes only the files it made.
 */
async function refuteCheck(options) {
    const { file, source, root, pkg, lean, run, env, show } = options;
    /** One block per refuted SPOT, however many //@ skip lines it carries. */
    const refutes = options.refutes.filter((refute, index) => options.refutes.findIndex(other => other.name === refute.name) === index);
    const whole = (why) => [{ ok: false, line: `PROBLEM    the refuted SPOTs of ${show(file)} can't be checked: ${why}` }];
    const dir = dirname(file);
    // The test file's own Lean modules, and the .spec.lean and .proof.lean written for them, are named as lsc names them:
    // after its `//@ lean-module <name>` when it has one (lsc reads the first anywhere in the text), else after the file.
    const own = /\/\/@ lean-module ([A-Za-z0-9_.-]+)/.exec(source.lines.join("\n"))?.[1] ?? basename(file.replace(/\.[cm]?ts$/, ""));
    /** One of the test file's own Lean files beside it, as lsc joins its name: `.` and `..` stay names in its folder. */
    const ownFile = (part) => join(dirname(file), `${own}.${part}.lean`);
    const stem = `${basename(file.replace(/\.[cm]?ts$/, ""))}.pdd-kit-refute-${process.pid}-${randomBytes(6).toString("hex")}`;
    const scratch = join(dir, stem);
    const paths = { ts: `${scratch}.ts`, types: `${scratch}.types.lean`, spec: `${scratch}.spec.lean`, def: `${scratch}.def.lean`, check: `${scratch}.check.lean` };
    const created = [];
    let folder;
    const ownModule = new RegExp(`«${escaped(own)}\\.(types|spec|def)»`, "g");
    /** An import line with the test file's own modules named as the scratch copy's. */
    const mapped = (line) => /^import\s/.test(line) ? line.replace(ownModule, `«${stem}.$1»`) : line;
    try {
        if (Object.values(paths).some(path => existsSync(path)))
            return whole(`${show(paths.ts)} or a file named after it is already there`);
        const copy = refuteCopy(source, new Set(options.refutes.map(refute => refute.skip)), options.typescript);
        if ("problem" in copy)
            return whole(copy.problem);
        await writeFile(paths.ts, copy.text, { flag: "wx" });
        created.push(paths.ts);
        const spec = await readFile(ownFile("spec"), "utf8").catch(() => undefined);
        if (spec !== undefined) {
            await writeFile(paths.spec, spec.split("\n").map(mapped).join("\n"), { flag: "wx" });
            created.push(paths.spec);
        }
        const gen = await run(["lsc", "gen", "--backend=lean", paths.ts], root, env);
        for (const path of [paths.types, paths.def])
            if (existsSync(path))
                created.push(path);
        if (gen.code !== 0)
            return whole(`lsc gen exited ${gen.code ?? "without starting"}: ${tail(gen)}`);
        const wrote = gen.stdout.split("\n").map(line => /^Generated: (.+)$/.exec(line.trim())?.[1]).filter(path => path !== undefined).map(path => resolve(root, path));
        const foreign = wrote.filter(path => path !== paths.types && path !== paths.def);
        if (foreign.length)
            return whole(`lsc gen wrote ${foreign.map(show).join(", ")}, not only the scratch copy's own files`);
        if (!existsSync(paths.def))
            return whole(`lsc gen wrote no ${show(paths.def)}`);
        folder = await mkdtemp(join(tmpdir(), "pdd-kit-refute-"));
        const leanEnv = { ...lean.env, LEAN_PATH: folder };
        for (const part of ["types", "spec", "def"]) {
            const path = paths[part];
            if (!existsSync(path))
                continue;
            const built = await run([lean.lake, "lean", path, "--", "-R", dir, "-o", join(folder, `${stem}.${part}.olean`), "--json"], pkg, leanEnv);
            const read = leanMessages(built.stdout, path);
            const error = read.messages.find(message => message.severity === "error");
            const other = read.elsewhere[0];
            if (built.code !== 0 || error !== undefined || other !== undefined || read.malformed)
                return whole(`the scratch copy's ${part} doesn't build: ${error !== undefined ? `line ${error.line}: ${shown(error.text)}` : other !== undefined ? `Lean reports an error in ${shown(other.file)}: ${shown(other.text)}` : `lake lean exited ${built.code ?? "without starting"}: ${tail(built)}`}`);
        }
        const proof = (await readFile(ownFile("proof"), "utf8").catch(() => "")).replace(/\r\n/g, "\n").split("\n");
        const imports = proof.filter(line => /^import\s/.test(line)).map(mapped);
        if (!imports.some(line => line.includes(`«${stem}.def»`)))
            imports.unshift(`import «${stem}.def»`);
        const { helpers, scripts } = proofParts(proof.filter(line => !/^import\s/.test(line)));
        const types = await readFile(paths.types, "utf8").catch(() => "");
        const axioms = [...new Set([...types.matchAll(/^(?:@\[[^\]\n]*\]\s*)?axiom\s+([^\s({:]+)/gm)].map(match => match[1]))];
        const mirrors = new Set([...types.matchAll(/^def\s+([^\s({:]+)/gm)].map(match => match[1]));
        const nonce = randomBytes(8).toString("hex");
        const marker = `pdd-kit refute ${nonce} unproved`;
        const check = [...imports, ...helpers, "", ...attemptTactic, ""];
        /** Each attempt at proving `name`: grind; simp with the contracts the scratch types state; each SPOT's own script, as `name`'s. */
        const attemptsAt = (name) => {
            const pure = mirrors.has(name) ? [`Pure.${name}`] : [];
            const lemmas = [...pure, ...axioms];
            const vcgen = `velvet_vcgen [${name}] with (expose_names; try finish)`;
            const attempts = [
                [vcgen, `all_goals (first | grind${pure.length ? ` | (simp only [Pure.${name}] at *; grind)` : ""})`],
                [vcgen, `all_goals (try simp (config := { decide := true })${lemmas.length ? ` [${lemmas.join(", ")}]` : ""} at *)`, "all_goals (first | grind | decide)"],
            ];
            const seen = new Set(attempts.map(attempt => attempt.join("\n")));
            for (const { name: spot, script } of scripts) {
                if (!script.length)
                    continue;
                const adapted = indented(script.map(line => renamed(line, spot, name)), 0);
                if (seen.has(adapted.join("\n")))
                    continue;
                seen.add(adapted.join("\n"));
                attempts.push(adapted);
            }
            return attempts;
        };
        /** One block: `head`, then `first` over the attempts, each through pdd_kit_attempt, and last `reach` failing with the marker. Its lines, and the marker's line and column. */
        const block = (head, attempts, reach) => {
            const start = check.length + 1;
            check.push(head, "  first");
            for (const attempt of attempts)
                check.push("    | pdd_kit_attempt (", ...indented(attempt, 8), "      )");
            const last = `        first | done | fail ${JSON.stringify(marker)}`;
            check.push("    | pdd_kit_reach (", ...reach.map(line => `        ${line}`), last);
            const at = { start, line: check.length, column: last.indexOf("fail "), end: check.length + 1 };
            check.push("      )", "");
            return at;
        };
        const blocks = refutes.map(({ name }) => block(`prove_correct ${name} by`, attemptsAt(name), [`velvet_vcgen [${name}]`]));
        // The control: a SPOT of the test, by the same attempts (its own script among them), or else True. It must prove,
        // and `#print axioms` must then show it proved with no sorry, so the run did reach the attempts and they can succeed
        // there: a quiet run where nothing proves is the environment's, not a refutation.
        const spot = scripts.find(entry => entry.script.length && !refutes.some(refute => refute.name === entry.name))?.name;
        const theorem = spot === undefined ? `pddKitControl_${nonce}` : `${spot}.spec`;
        const control = spot === undefined ? block(`theorem ${theorem} : True := by`, [["trivial"]], []) : block(`prove_correct ${spot} by`, attemptsAt(spot), [`velvet_vcgen [${spot}]`]);
        check.push(`#print axioms ${theorem}`, "");
        const printed = check.length - 1;
        await writeFile(paths.check, check.join("\n"), { flag: "wx" });
        created.push(paths.check);
        const ran = await run([lean.lake, "lean", paths.check, "--", "-R", dir, "--json"], pkg, leanEnv);
        const read = leanMessages(ran.stdout, paths.check);
        const errors = read.messages.filter(message => message.severity === "error");
        if (read.malformed)
            return whole("a message Lean printed about the check doesn't have the shape of one");
        if (read.elsewhere.length)
            return whole(`Lean reports an error in ${shown(read.elsewhere[0].file)}, not the check: ${shown(read.elsewhere[0].text)}`);
        if ((ran.code !== 0 && ran.code !== 1) || (ran.code === 1) !== (errors.length > 0))
            return whole(`lake lean exited ${ran.code ?? "without starting"} with ${errors.length} error(s): ${tail(ran)}`);
        const inside = (message, at) => message.line >= at.start && message.line <= at.end;
        const stray = errors.find(message => ![...blocks, control].some(at => inside(message, at)));
        if (stray !== undefined)
            return whole(`Lean reports an error outside them, in the test's own Lean the check runs again, at line ${stray.line}: ${shown(stray.text)}`);
        const controlError = errors.find(message => inside(message, control));
        const proved = read.messages.some(message => message.severity === "information" && message.line === printed && message.text.startsWith(`'${theorem}' `) && !message.text.includes("sorryAx"));
        if (controlError !== undefined || !proved)
            return whole(`the check's control, ${spot === undefined ? "True" : `the SPOT ${spot}`}, doesn't prove there${controlError === undefined ? "" : `: ${shown(controlError.text)}`}, so a refuted SPOT that doesn't prove there says nothing`);
        const results = [];
        refutes.forEach((refute, index) => {
            const at = blocks[index];
            const where = `${refute.name}  ${show(file)}:${refute.at}`;
            const mine = errors.filter(message => inside(message, at));
            const other = mine.find(message => message.line !== at.line || message.column !== at.column || !message.text.startsWith(`${marker}\n`) && message.text !== marker);
            if (!mine.length)
                results.push({ ok: false, line: `NOT REFUTED ${where}  with its //@ skip off, Lean proves it, so the contract allows the answer this refuted SPOT was written to rule out` });
            else if (other === undefined)
                results.push({ ok: true, line: `refuted    ${where}  Lean doesn't prove it with its //@ skip off, as it must` });
            else
                results.push({ ok: false, line: `PROBLEM    ${where}  with its //@ skip off, Lean didn't reach its claim: ${shown(other.text)}` });
        });
        return results;
    }
    finally {
        for (const path of created)
            await rm(path, { force: true });
        if (folder !== undefined)
            await rm(folder, { recursive: true, force: true });
    }
}
return { spawnRun, readExtract, lscTypeScript, importBindings, moduleSpecifiers, lakePackage, lemmascriptTrust, attemptTactic, refuteCopy };
})();

// readers/fstar.ts
const module_readers_fstar = (() => {
/**
 * The reader of what F* prints when it checks a file with `--message_format json`: each issue as the JSON line F* prints
 * for it, and each of F*'s own lines that say what it verified or how many errors it reported. Every other line is
 * unread, so a caller refuses rather than take a line it can't read as nothing said.
 *
 * The shapes are F*'s own (FStarC.Errors' `json_of_issue`, FStarC.Range.Type's `json_of_range`, and FStarC.Main's
 * `finished_message`, at the pinned F*): an issue is `{ msg, level, range, number, ctx }`, its level one of `Error`,
 * `Warning`, `Info` and `NotImplemented`, its range `null` or `{ def, use }`, each a file and two positions.
 */
const levels = new Set(["Error", "Warning", "Info", "NotImplemented"]);
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value, keys) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const isPosition = (value) => isObject(value) && hasExactly(value, ["line", "col"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.col);
const isPlace = (value) => isObject(value) && hasExactly(value, ["file_name", "start_pos", "end_pos"]) && typeof value.file_name === "string" && isPosition(value.start_pos) && isPosition(value.end_pos);
const isStrings = (value) => Array.isArray(value) && value.every(entry => typeof entry === "string");
/** The issue a JSON line holds, or undefined when the line isn't one in F*'s shape. */
function issueOf(line) {
    let value;
    try {
        value = JSON.parse(line);
    }
    catch {
        return undefined;
    }
    if (!isObject(value) || !hasExactly(value, ["msg", "level", "range", "number", "ctx"]))
        return undefined;
    const { msg, level, range, number, ctx } = value;
    if (!isStrings(msg) || typeof level !== "string" || !levels.has(level) || !isStrings(ctx))
        return undefined;
    if (number !== null && !Number.isSafeInteger(number))
        return undefined;
    let at;
    if (range !== null) {
        if (!isObject(range) || !hasExactly(range, ["def", "use"]) || !isPlace(range.def))
            return undefined;
        const use = range.use;
        if (!isPlace(use))
            return undefined;
        at = use;
    }
    return { level: level, number: number === null ? undefined : number, text: msg.join(" "), file: at?.file_name, line: at?.start_pos.line ?? 0 };
}
/**
 * Each line of what F* printed, read whole: an issue, a module or interface it verified, or its count of errors; and
 * each other line that isn't blank, unread.
 */
function readFStarOutput(output) {
    const records = [];
    const unread = [];
    for (const line of output.split(/\r?\n/)) {
        if (line === "")
            continue;
        const verified = /^Verified (module|i'face \(or impl\+i'face\)): (\S+)$/.exec(line);
        // F* prints its count as OCaml shows an int: "1 error was", or a count from 2, with no leading zero, "errors were".
        const errors = /^(?:(1) error was|([2-9]|[1-9][0-9]{1,14}) errors were) reported \(see above\)$/.exec(line);
        const issue = line.startsWith("{") ? issueOf(line) : undefined;
        if (issue !== undefined)
            records.push({ kind: "issue", issue });
        else if (verified !== null)
            records.push({ kind: "verified", module: verified[2], iface: verified[1] !== "module" });
        else if (errors !== null)
            records.push({ kind: "errors", count: Number(errors[1] ?? errors[2]) });
        else if (line === "All verification conditions discharged successfully")
            records.push({ kind: "errors", count: 0 });
        else
            unread.push(line);
    }
    return { records, unread };
}
return { readFStarOutput };
})();

// backends/fstar-kit/report.ts
const module_backends_fstar_kit_report = (() => {
const { readFStarOutput } = module_readers_fstar;
/** F*'s escape-hatch report: every use of `assume`, `admit`, `magic`, `unsafe_coerce`, a top-level `assume` and the options that admit queries, under `--report_assumes`. */
const escapeReport = 335;
/** "Tactics admitted goal": a goal a tactic such as `tadmit` admitted, which `--report_assumes` reports only as this warning. */
const tacticAdmit = 296;
/**
 * Each issue F* printed in `output`, read by readers/fstar.ts, its number -1 when F* gives none; the most errors F* says it
 * reported, 0 when it says none; and each line that isn't an issue or one of F*'s own lines of what it verified or
 * reported, which a reader can't use.
 */
function readFStarMessages(output) {
    const read = readFStarOutput(output);
    const messages = read.records.flatMap(record => record.kind === "issue" ? [{ ...record.issue, number: record.issue.number ?? -1 }] : []);
    const errorsReported = Math.max(0, ...read.records.flatMap(record => record.kind === "errors" ? [record.count] : []));
    return { messages, errorsReported, unreadable: read.unread };
}
/**
 * What F* said, as lines to read: each module it verified, each error, each escape hatch it reported (335, from
 * `--report_assumes`) and each goal a tactic admitted (296), by file and line. F* reports nothing for `assume val`,
 * `[@@admitted]` or Pulse's own `admit()`, `assume_` and `assume p`, so an empty list of escapes says only that F* saw none.
 */
function describeFStarOutput(output) {
    const read = readFStarOutput(output);
    const lines = read.records.flatMap(record => record.kind === "verified" ? [`F* says: Verified ${record.iface ? "i'face (or impl+i'face)" : "module"}: ${record.module}`] : []);
    for (const record of read.records) {
        if (record.kind !== "issue")
            continue;
        const message = record.issue;
        const where = `${message.file ?? "?"}:${message.line}`;
        if (message.level === "Error")
            lines.push(`ERROR ${message.number ?? -1} ${where}: ${message.text}`);
        else if (message.number === escapeReport)
            lines.push(`ASSUMPTION reported (335) ${where}: ${message.text}`);
        else if (message.number === tacticAdmit)
            lines.push(`ADMITTED GOAL reported (296) ${where}: ${message.text}`);
    }
    if (read.unread.length)
        lines.push(`${read.unread.length} line(s) F* printed that pdd-kit can't read; read the raw output`);
    return lines;
}
/**
 * The names whose every use is an escape hatch, in F* or Pulse: Prims' `admit`, `magic`, `unsafe_coerce` and `_assume`
 * (what the `assume` keyword desugars to); the `admitted` and `admit_termination` attributes; the tactics library's
 * admits; and Pulse's `assume_`, `stt_admit` and `as_atomic`.
 */
const escapeNames = [
    "admit", "admitted", "admit_termination", "admit1", "admit_all", "admit_dump", "admit_dump_t", "tadmit", "tadmit_t",
    "magic", "unsafe_coerce", "_assume", "assume", "assume_", "stt_admit", "as_atomic",
];
/**
 * The names that hand the solver options of their own from inside a module, past every `#set-options`: F*'s VConfig
 * (`check_with`, `set_vconfig`), the raw solver options it carries (`z3smtopt`, `z3cliopt`), with which an `(assert
 * false)` sent to Z3 proves anything, and a tactic's `set_options` (`FStar.Tactics.set_options "--admit_smt_queries
 * true"`).
 */
const solverOverrides = ["check_with", "set_vconfig", "z3smtopt", "z3cliopt", "set_options"];
/** The options a `#set-options`, `#push-options` or `#reset-options` line may set without admitting anything: they tune the solver and unfolding. */
const harmlessOptions = new Set(["z3rlimit", "z3rlimit_factor", "z3seed", "fuel", "ifuel", "initial_fuel", "max_fuel", "initial_ifuel", "max_ifuel", "z3refresh", "split_queries"]);
/**
 * The lines of F* or Pulse source that name an escape hatch or a solver override, set an option other than a solver limit, switch to opaque
 * code (`#lang-` or a fenced block) or hold a character that makes the file read differently from how it renders. A
 * plain scan with comments and strings blanked, for generated or short files: the grammar's view is the compiler's.
 */
function scanFStarSource(source) {
    const blanked = source.replace(/\(\*[\s\S]*?\*\)/g, match => match.replace(/[^\n]/g, " ")).replace(/\/\/[^\n]*/g, match => " ".repeat(match.length)).replace(/"(?:[^"\\\n]|\\.)*"/g, match => `"${" ".repeat(match.length - 2)}"`);
    const found = [];
    const lines = blanked.split("\n");
    const original = source.split("\n");
    for (const [index, line] of lines.entries()) {
        const note = (marker) => found.push({ line: index + 1, marker, text: original[index].trim().slice(0, 160) });
        for (const name of new Set(line.match(/(?<![\w'.])(?:[A-Z][\w']*\.)*[a-z_][\w']*/g)?.map(word => word.split(".").at(-1)) ?? [])) {
            if (escapeNames.includes(name))
                note(name);
            else if (solverOverrides.includes(name))
                note(`${name}: solver options set from inside the module`);
        }
        const pragma = /^\s*#(?:set|push|reset)-options\s+"([^"]*)"/.exec(original[index]);
        if (pragma)
            for (const option of pragma[1].match(/--[\w]+/g) ?? [])
                if (!harmlessOptions.has(option.slice(2)))
                    note(`option ${option}`);
        if (/^\s+#lang-/.test(line))
            note("#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque");
        if (/^\s*```/.test(line))
            note("fenced block F* checks as Pulse");
        if (/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]/.test(original[index]))
            note("hidden or non-ASCII whitespace character");
    }
    return found;
}
/** The variables in `env` that change what F* checks or which solver answers for it, with their values: FSTAR_*, OTHERFLAGS, ADMIT, Z3*, and the dynamic loader's LD_* and DYLD_*. */
function fstarEnvironmentNotes(env) {
    return Object.entries(env)
        .filter(([name]) => name.startsWith("FSTAR_") || name === "OTHERFLAGS" || name === "ADMIT" || name.startsWith("Z3") || name.startsWith("LD_") || name.startsWith("DYLD_"))
        .map(([name, value]) => `${name}=${value}`);
}
return { escapeReport, tacticAdmit, readFStarMessages, describeFStarOutput, escapeNames, solverOverrides, scanFStarSource, fstarEnvironmentNotes };
})();

// readers/depfile.ts
const module_readers_depfile = (() => {
/** Where a line's targets end: the first colon no backslash escapes with a blank or the line's end after it, so a drive letter's (`C:\`) never ends them. */
const separator = /(?<!\\):(?:\s|$)/;
/** One name of a rule: each character a blank or backslash doesn't end, or a backslash and the character it escapes. */
const word = /(?:\\.|[^\s\\])+/g;
/**
 * The files a compiler opened, from the dependency file `-MD -MF` had it write: every prerequisite of its rule, read
 * from `cwd`, Make's escapes undone; and each line that isn't what GCC or clang write. A `#line` directive or line marker
 * renames lines, never what the compiler opened.
 *
 * GCC and clang write one rule with prerequisites, the file they compiled first, and with -MP an empty rule for each
 * header after it ("header.h:"), which names no prerequisite. A line that isn't a rule, a rule with no target, a first
 * rule that names nothing, a second rule with prerequisites, a backslash that escapes nothing, a `$` that isn't Make's `$$` escape, and a file
 * with no rule at all are unread, so what the compiler opened can't be told from it.
 */
function readDepfile(dependencies, cwd) {
    const unread = [];
    const lines = dependencies.replace(/\\\r?\n/g, " ").split(/\r?\n/).filter(line => line.trim());
    const rules = lines.filter(line => separator.test(line));
    unread.push(...lines.filter(line => !separator.test(line)).map(line => `"${line.trim()}" isn't a rule`));
    unread.push(...rules.filter(line => !line.slice(0, line.search(separator)).trim()).map(line => `"${line.trim()}" names no target`));
    const [first, ...rest] = rules.map(line => line.slice(line.search(separator) + 1));
    if (first === undefined)
        unread.push("it holds no rule");
    unread.push(...rest.filter(rule => rule.trim()).map(rule => `a second rule names "${rule.trim()}"`));
    const files = [];
    // Make escapes a space as "\ " (GCC a tab too, as "\" and the tab), a # as "\#" (each backslash before them doubled)
    // and $ as "$$", nothing else: the other backslashes of a Windows path are the path's own, and stay. The doubled backslashes that end a name before the space
    // after it are halved too; a prerequisite is a file, whose name never ends in a folder's backslash.
    const unescaped = (name) => name.replace(/\$\$/g, "$").replace(/(\\+)([ \t#])/g, (_, slashes, char) => "\\".repeat(slashes.length >> 1) + char)
        .replace(/\\+$/, slashes => "\\".repeat(slashes.length >> 1));
    const words = first?.match(word) ?? [];
    // GCC and clang name the file they compiled first, so a first rule that names nothing isn't one they wrote.
    if (first !== undefined && !words.length)
        unread.push("its first rule names no prerequisite");
    if (first?.replace(word, "").trim())
        unread.push(`its first rule holds "${first.replace(word, "").trim()}", a backslash that escapes nothing`);
    for (const name of words) {
        if (/\$(?!\$)/.test(name.replace(/\$\$/g, "")))
            unread.push(`"${name}" holds a $ that isn't Make's $$ escape`);
        else
            files.push(resolve(cwd, unescaped(name)));
    }
    return { records: files, unread };
}
return { readDepfile };
})();

// readers/nm.ts
const module_readers_nm = (() => {
/**
 * Readers of what an object holds, as its own bytes and `nm` say: the object's format from its first bytes, and the
 * symbols of an `nm -P` listing (ELF and COFF) or an `nm -m` listing (Mach-O). Each reads its input whole: every line is
 * a symbol it recognizes, a symbol that names no C function, or a line it returns as unread, on which the caller refuses
 * rather than guess what the object defines.
 */
const classes = new Map([
    ..."TDBRGSA".split("").map(letter => [letter, "strong"]),
    ..."WVCc".split("").map(letter => [letter, "weak"]),
    ..."Uwv".split("").map(letter => [letter, "undefined"]),
    ..."tdbrgsa".split("").map(letter => [letter, "local"]),
]);
/** The letters GNU and LLVM `nm -P` print, each with what binding it tells or doesn't. */
const letters = new Set([...classes.keys(), ..."iINnpu-?".split("")]);
/** What the link makes of a symbol with the ELF `nm -P` letter `type`: `unknown` for every letter that doesn't tell its binding, and for any other text. */
function symbolClass(type) {
    return classes.get(type) ?? "unknown";
}
/**
 * The `ObjectFormat` of an object, from its first bytes: ELF, Mach-O (32 or 64-bit, one architecture) or COFF; or why
 * it can't be told. LLVM bitcode, as `-flto` writes, is refused: what such an object's link binds is decided at link
 * time, after every object's code is merged, which no listing of one object tells.
 */
function objectFormat(header) {
    const bytes = (...expected) => expected.every((byte, at) => header[at] === byte);
    if (bytes(0x7f, 0x45, 0x4c, 0x46))
        return { machO: false, coff: false };
    if (bytes(0x64, 0x86) || bytes(0x64, 0xaa) || bytes(0x4c, 0x01))
        return { machO: false, coff: true };
    if (bytes(0xcf, 0xfa, 0xed, 0xfe) || bytes(0xce, 0xfa, 0xed, 0xfe))
        return { machO: true, coff: false };
    if (bytes(0x42, 0x43, 0xc0, 0xde) || bytes(0xde, 0xc0, 0x17, 0x0b))
        return "the object is LLVM bitcode, as -flto makes, whose link is decided only when every object's code is merged: build without -flto for the trust account";
    return `the object is in a format pdd-kit doesn't read (it starts ${[...header.slice(0, 4)].map(byte => byte.toString(16).padStart(2, "0")).join(" ")}), so what it defines can't be told`;
}
/**
 * The prefix the build puts on every C name, from a probe the build's own command compiles: one function of a name no
 * header of the repository can know, read from the listing of its object. `-fleading-underscore` and the target both
 * decide it, so it is read, never assumed from the format; a listing that shows no such function, or one with anything
 * but underscores before its name, tells nothing.
 */
function probePrefix(listing, name) {
    const found = listing.split("\n").flatMap(line => line.trim().split(/\s+/)).filter(word => word.endsWith(name));
    if (found.length !== 1)
        return undefined;
    const prefix = found[0].slice(0, -name.length);
    return /^_{0,2}$/.test(prefix) ? prefix : undefined;
}
/** A symbol's C name: the compiler's prefix taken off once; one without the prefix names no C function. */
const cName = (symbol, prefix) => !prefix ? symbol : symbol.startsWith(prefix) ? symbol.slice(prefix.length) : undefined;
/**
 * Each line of an `nm -P` listing, as nm prints one symbol: its name, a letter nm documents, and for a defined symbol its
 * value and size in hex; and each line that isn't one, a name with a space in it included, or a definition with no value.
 */
function posixLines(listing) {
    const entries = [];
    const unread = [];
    for (const line of listing.split(/\r?\n/)) {
        if (!line.trim())
            continue;
        const parsed = /^(\S+) (\S)(?: ([0-9a-fA-F]+)(?: ([0-9a-fA-F]+))?)? *$/.exec(line.trimStart());
        // Only a symbol the object needs from another one is printed without a value; a definition always has its address.
        if (parsed === null || !letters.has(parsed[2]) || (parsed[3] === undefined && symbolClass(parsed[2]) !== "undefined"))
            unread.push(line.trim());
        else
            entries.push([parsed[1], parsed[2], parsed[3]]);
    }
    return { entries, unread };
}
/** The symbols `nm -P` lists of an ELF object, by C name, and each line that isn't a symbol with a letter nm documents. */
function posixSymbols(listing, prefix) {
    const { entries, unread } = posixLines(listing);
    const records = [];
    for (const [symbol, type] of entries) {
        const name = cName(symbol, prefix);
        if (name !== undefined)
            records.push({ name, type });
    }
    return { records, unread };
}
/**
 * The symbols `nm -P` lists of a COFF object, by C name and the `nm -P` class an ELF object's symbol of the same C has,
 * and each line it can't read. COFF has no weak definition of its own: a weak function or variable is a weak external
 * that defaults to its body, the definition `.weak.<symbol>.<suffix>` beside it, and a weak reference is one that defaults
 * to the absolute 0. GNU nm letters every weak external `w`, and LLVM's `W`, whatever its default. So a weak external is
 * read by its one default, as ELF letters each: code makes it `W`, data `V`, and the absolute 0 `w`. A weak external with
 * no default listed, two defaults, a default of another class, or an absolute one other than 0 is unread, so the account
 * refuses rather than guess what binds. A default's name holds the symbol as the object spells it, before the prefix
 * comes off.
 */
function coffSymbols(listing, prefix) {
    const { entries, unread } = posixLines(listing);
    const records = [];
    for (const [symbol, type] of entries) {
        let read = type;
        if (/^[wWvV]$/.test(type)) {
            const defaults = entries.filter(([name]) => name.startsWith(`.weak.${symbol}.`));
            const [, kind = "", value = ""] = defaults.length === 1 ? defaults[0] : [];
            read = /^[Tt]$/.test(kind) ? "W" : /^[BbDdRr]$/.test(kind) ? "V" : kind === "A" && /^0+$/.test(value) ? "w" : "";
            if (!read) {
                unread.push(`${symbol} ${type}, a weak external whose default ${defaults.length ? `is ${defaults.map(([name, of, at]) => `${name} ${of}${at === undefined ? "" : ` ${at}`}`).join(" and ")}` : "nm doesn't list"}`);
                continue;
            }
        }
        const name = cName(symbol, prefix);
        if (name !== undefined)
            records.push({ name, type: read });
    }
    return { records, unread };
}
/**
 * Each `nm -m` label of a Mach-O definition, as the `nm -P` class an ELF object's symbol of the same C has, in the code
 * section (`__TEXT,__text`) and in any other: a private external is a hidden one, which ELF lists as `T` too; every
 * weak one is weak whatever else it is; and data, constant data too, is never a function. `nm -P` can't be read on
 * Mach-O, since it prints a weak definition, an alternate entry and a resolver all as `T`.
 */
const machOLabels = new Map([
    ["external", ["T", "D"]],
    ["private external", ["T", "D"]],
    ["weak external", ["W", "V"]],
    ["weak private external", ["W", "V"]],
    ["weak external automatically hidden", ["W", "V"]],
    ["non-external", ["t", "d"]],
    ["(was a private external) non-external", ["t", "d"]],
]);
/** The labels of a symbol the object needs from another one. */
const machOUndefined = new Map([["external", "U"], ["weak external", "w"]]);
/** The `nm -m` notes that don't change what the link binds; any other note (`[alt entry]`, `[symbol resolver]`) does. */
const machONotes = new Set(["[no dead strip]", "[referenced dynamically]"]);
/**
 * The symbols `nm -m` lists of a Mach-O object, by C name and `nm -P` class, and each line with a section, label or note
 * the table above doesn't name, or an address where nm prints none, which the account refuses on rather than guess what
 * binds.
 */
function machOSymbols(listing, prefix) {
    const records = [];
    const unread = [];
    for (const line of listing.split(/\r?\n/).filter(entry => entry.trim())) {
        const parsed = /^([0-9a-fA-F]+)?\s*\(([^)]*)\)\s+(?:\(alignment [^)]*\)\s+)?(.*?)\s*(\S+)$/.exec(line);
        if (parsed === null) {
            unread.push(line.trim());
            continue;
        }
        const [, address, where, described, symbol] = parsed;
        // A symbol the object needs from another one has no address, and every other one has its own.
        if ((address === undefined) !== (where === "undefined")) {
            unread.push(`${symbol} in (${where}) ${address === undefined ? "with no address" : `at ${address}, where a symbol the object needs has none`}`);
            continue;
        }
        const notes = described.match(/\[[^\]]*\]/g) ?? [];
        const label = described.replace(/\[[^\]]*\]/g, " ").trim().replace(/\s+/g, " ");
        const unknown = notes.find(note => !machONotes.has(note));
        const section = /^([^,\s]+),([^,\s]+)$/.exec(where);
        const type = unknown !== undefined ? undefined
            : where === "undefined" ? machOUndefined.get(label)
                : where === "common" ? (label === "external" ? "C" : undefined)
                    : section !== null ? machOLabels.get(label)?.[where === "__TEXT,__text" ? 0 : 1]
                        : undefined;
        if (type === undefined) {
            unread.push(`${symbol} in (${where}) as "${described.trim()}"`);
            continue;
        }
        const name = cName(symbol, prefix);
        if (name !== undefined)
            records.push({ name, type });
    }
    return { records, unread };
}
return { symbolClass, objectFormat, probePrefix, posixSymbols, coffSymbols, machOSymbols };
})();

// backends/pulse-c/build.ts
const module_backends_pulse_c_build = (() => {
/**
 * The commands pulse-c's trust gate runs to read C the way PAL read it and the way the build compiles it: the
 * preprocessor as PAL runs it (the clang PAL was built with, `-DC2PULSE -fno-builtin -D_FORTIFY_SOURCE=0` first, as
 * cpp/impl.cpp's `parse_file` puts them at the pinned commit, then PAL's own `-I`, `-D` and `--include`), the build's
 * preprocessor and compiler, and `nm` on what it compiles. Both read a compilation database the way PAL does, the
 * nearest `compile_commands.json` or `compile_flags.txt` above the file (clang's `autoDetectFromSource`); without one,
 * the build is `$CC` (else `cc`) with `$CPPFLAGS`, `$CFLAGS` and PAL's own `-I` folders. It imports only Node's own
 * modules, the nm reader and program-launch.ts (whose own import is path-program.ts), since the committed trust gate
 * carries it.
 */
const { childEnv, launchFile, notOnPath } = module_program_launch;
const { coffSymbols, machOSymbols, objectFormat, posixSymbols, probePrefix } = module_readers_nm;
/** The file PAL's command line is kept in, beside the modules PAL wrote: one argument a line, PAL's own path first, then every argument before `--outdir`. */
const palArgvFile = "pal.argv";
/** Runs `argv` in `cwd` with `env`, giving back its exit code and output. */
function runCommand(argv, cwd, env = process.env) {
    return new Promise(done => {
        const childEnvironment = childEnv(env);
        const file = launchFile(argv[0], childEnvironment);
        if (file === undefined)
            return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
        const child = spawn(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
        const stdout = [];
        const stderr = [];
        child.stdout.on("data", chunk => stdout.push(chunk));
        child.stderr.on("data", chunk => stderr.push(chunk));
        child.on("error", error => done({ code: null, stdout: "", stderr: error.message }));
        child.on("close", code => done({ code, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") }));
    });
}
/** PAL's command line from `pal.argv`, relative paths read from `cwd`, or why it can't be read. */
function readPalCommand(text, cwd) {
    const words = text.replace(/\r\n/g, "\n").split("\n");
    if (words.at(-1) === "")
        words.pop();
    const pal = words.shift();
    if (pal === undefined || !pal)
        return "it is empty";
    const options = [];
    const includes = [];
    for (let index = 0; index < words.length; index++) {
        const word = words[index];
        const value = (name) => word === name ? words[++index] : word.startsWith(name) && word.length > name.length ? word.slice(name.length) : undefined;
        const include = value("-I");
        const define = include === undefined ? value("-D") : undefined;
        const pre = include === undefined && define === undefined ? value("--include") : undefined;
        if (include !== undefined)
            options.push("-I", resolve(cwd, include));
        else if (define !== undefined)
            options.push("-D", define);
        else if (pre !== undefined)
            includes.push(resolve(cwd, pre));
        else
            return `it holds ${word}, which isn't an -I, -D or --include`;
    }
    const absolute = resolve(cwd, pal);
    return { pal: absolute, home: dirname(dirname(dirname(absolute))), options, includes };
}
/** The clang PAL was built with: the link PAL's build makes beside it, else `clang-20`. */
function palClang(command) {
    const linked = join(dirname(dirname(command.pal)), "llvm-20-bin", "clang");
    return existsSync(linked) ? linked : "clang-20";
}
/** Splits a compile command the way a POSIX shell splits words, quotes and backslashes read. */
function shellWords(command) {
    const words = [];
    let word = "";
    let started = false;
    for (let index = 0; index < command.length; index++) {
        const char = command[index];
        if (/\s/.test(char)) {
            if (started)
                words.push(word);
            word = "";
            started = false;
        }
        else if (char === "'") {
            const end = command.indexOf("'", index + 1);
            word += command.slice(index + 1, end < 0 ? command.length : end);
            index = end < 0 ? command.length : end;
            started = true;
        }
        else if (char === "\"") {
            index++;
            for (; index < command.length && command[index] !== "\""; index++)
                word += command[index] === "\\" && /["\\$`]/.test(command[index + 1] ?? "") ? command[++index] : command[index];
            started = true;
        }
        else {
            word += char === "\\" ? command[++index] ?? "" : char;
            started = true;
        }
    }
    if (started)
        words.push(word);
    return words;
}
/**
 * The command the nearest compilation database above `file` gives it, as clang's `autoDetectFromSource`, which PAL
 * uses, finds it: none when there is no database, and why when the database has no single entry for the file.
 */
async function databaseCommand(file) {
    for (let dir = dirname(file);; dir = dirname(dir)) {
        const json = join(dir, "compile_commands.json");
        if (existsSync(json)) {
            let entries;
            try {
                entries = JSON.parse(await readFile(json, "utf8"));
            }
            catch (error) {
                return `${json} can't be read: ${error instanceof Error ? error.message : String(error)}`;
            }
            const mine = (Array.isArray(entries) ? entries : []).filter(entry => typeof entry.file === "string" && resolve(entry.directory ?? dir, entry.file) === file);
            if (mine.length !== 1)
                return `${json} has ${mine.length ? "more than one entry" : "no entry"} for ${file}, so PAL has no single command for it`;
            const entry = mine[0];
            const argv = Array.isArray(entry.arguments) ? entry.arguments : shellWords(entry.command ?? "");
            const directory = resolve(dir, entry.directory ?? ".");
            const named = argv.slice(1).filter((word, at, words) => words[at - 1] !== "-o" && !word.startsWith("-") && resolve(directory, word) === file);
            return { database: json, directory, compiler: argv[0], flags: withoutOutput(argv.slice(1), file, directory), named };
        }
        const flags = join(dir, "compile_flags.txt");
        if (existsSync(flags))
            return { database: flags, directory: dir, compiler: undefined, flags: (await readFile(flags, "utf8")).split(/\r?\n/).filter(Boolean) };
        if (dirname(dir) === dir)
            return undefined;
    }
}
/** A compile command's flags with the file it compiles, `-c` and `-o <file>` taken out. */
function withoutOutput(flags, file, directory) {
    const kept = [];
    for (let index = 0; index < flags.length; index++) {
        const flag = flags[index];
        if (flag === "-o")
            index++;
        else if (flag === "-c" || flag.startsWith("-o") && flag.length > 2)
            continue;
        else if (!flag.startsWith("-") && resolve(directory, flag) === file)
            continue;
        else
            kept.push(flag);
    }
    return kept;
}
/** The preprocessor as PAL runs it on `file`, printing what PAL reads with `-E`, and with `mode`'s further flags. */
function palPreprocessor(command, database, file, cwd, mode = []) {
    return {
        argv: [palClang(command), ...command.options, "-DC2PULSE", "-fno-builtin", "-D_FORTIFY_SOURCE=0", ...database?.flags ?? [], "-E", ...mode, file, ...command.includes.flatMap(header => ["-include", header])],
        cwd: database?.directory ?? cwd,
    };
}
/** Splits a flags variable such as `$CFLAGS` into words, the way a shell does unquoted. */
const envWords = (name) => (process.env[name] ?? "").split(/\s+/).filter(Boolean);
/** The build's compiler on `file`, with `mode` (`-E` to preprocess, or `-c -o <object>`) before the file; `includes` are the `-I` folders PAL had, which a build with no database gets too. */
function buildCommand(database, includes, file, mode, cwd) {
    if (database !== undefined)
        return { argv: [database.compiler ?? (process.env.CC || "cc"), ...database.flags, ...mode, file], cwd: database.directory };
    return { argv: [process.env.CC || "cc", ...envWords("CPPFLAGS"), ...envWords("CFLAGS"), ...includes.flatMap(dir => ["-I", dir]), ...mode, file], cwd };
}
/** `argv` as one line to print, each word quoted when it needs it. */
const showCommand = (argv) => argv.map(word => /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, "'\\''")}'`).join(" ");
/** The last lines of a command's error output, on one line. */
const errorTail = (ran) => (ran.stderr || ran.stdout).trim().split("\n").slice(-3).join(" ");
/**
 * The symbols of the object the build's compiler makes of `file`, by C name and `nm -P` class, compiled with the build's
 * own command into a temporary folder; or why they can't be read. The object's own format says how to list it (a
 * Mach-O object with `nm -m`, any other with `nm -P`), and a probe the same command compiles says the prefix the build
 * puts on a C name.
 */
async function objectSymbols(file, command) {
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-object-"));
    try {
        // The dependency file a -MD or -MF of the build's own would write goes here too, never into the repository.
        const compile = (source, object) => command(source, ["-MD", "-MF", `${object}.d`, "-c", "-o", object]);
        const nm = process.env.NM || "nm";
        const object = join(dir, "object.o");
        const built = compile(file, object);
        const compiled = await runCommand(built.argv, built.cwd);
        if (compiled.code !== 0)
            return { reason: `${showCommand(built.argv)} exits ${compiled.code ?? "without starting"}: ${errorTail(compiled)}`, compiled: false };
        const format = await readFile(object).then(objectFormat, (error) => `${showCommand(built.argv)} wrote no object pdd-kit can read: ${error.message}`);
        if (typeof format === "string")
            return { reason: format, compiled: true };
        const flag = format.machO ? "-m" : "-P";
        // nm's listing is read as nm prints it with no locale of the user's, as every tool output pdd-kit reads is.
        const listing = (path) => runCommand([nm, flag, path], dir, { ...process.env, LC_ALL: "C" });
        const name = `pdd_kit_probe_${randomBytes(8).toString("hex")}`;
        const source = join(dir, "probe.c");
        // Declared first, as a build that turns -Wmissing-prototypes into an error needs.
        await writeFile(source, `int ${name}(void);\nint ${name}(void) { return 0; }\n`);
        const probed = compile(source, join(dir, "probe.o"));
        const probe = await runCommand(probed.argv, probed.cwd);
        const probeFormat = probe.code === 0 ? await readFile(join(dir, "probe.o")).then(objectFormat, () => undefined) : undefined;
        const probeListing = typeof probeFormat === "object" && probeFormat.machO === format.machO && probeFormat.coff === format.coff ? await listing(join(dir, "probe.o")) : undefined;
        const prefix = probeListing?.code === 0 ? probePrefix(probeListing.stdout, name) : undefined;
        if (prefix === undefined)
            return { reason: `the build's command doesn't compile a probe function into an object nm ${flag} lists it in, so how it names a C function can't be told: ${showCommand(probed.argv)}${probe.code !== 0 ? ` exits ${probe.code ?? "without starting"}: ${errorTail(probe)}` : ""}`, compiled: true };
        const listed = await listing(object);
        if (listed.code !== 0)
            return { reason: `nm ${flag} exits ${listed.code ?? "without starting"} on what ${showCommand(built.argv)} compiles: ${errorTail(listed)}`, compiled: true };
        const read = format.machO ? machOSymbols(listed.stdout, prefix) : format.coff ? coffSymbols(listed.stdout, prefix) : posixSymbols(listed.stdout, prefix);
        if (read.unread.length)
            return { reason: `nm ${flag} lists ${read.unread.length === 1 ? "a line" : `${read.unread.length} lines`} pdd-kit can't read as a symbol the link binds (${read.unread.slice(0, 3).join("; ")}${read.unread.length > 3 ? "; …" : ""}), so what ${showCommand(built.argv)} compiles defines can't be told`, compiled: true };
        return { prefix, symbols: read.records };
    }
    finally {
        await rm(dir, { recursive: true, force: true });
    }
}
/** A preprocessor's `-E` output of a probe, `source` in a temporary folder, run by the command `command` makes for it and the dependency file it may write. */
async function preprocessProbe(source, command) {
    const dir = await mkdtemp(join(tmpdir(), "pdd-kit-probe-"));
    try {
        const probe = join(dir, "pdd_kit_probe.c");
        await writeFile(probe, source);
        // A dependency file the command's flags ask for (-MD, -MF) goes here, never where the build's own -MF names.
        const run = command(probe, join(dir, "pdd_kit_probe.d"));
        return await runCommand(run.argv, run.cwd);
    }
    finally {
        await rm(dir, { recursive: true, force: true });
    }
}
return { palArgvFile, runCommand, readPalCommand, databaseCommand, palPreprocessor, buildCommand, showCommand, errorTail, objectSymbols, preprocessProbe };
})();

// backends/pulse-c/preprocessed.ts
const module_backends_pulse_c_preprocessed = (() => {
/**
 * C as a preprocessor printed it with `-E`: its tokens, each with the file and line the preprocessor's line markers
 * give it, and the top-level declarations those tokens make. pulse-c's trust gate reads two such outputs of each C file,
 * one as PAL reads it (clang with C2PULSE and PAL's own flags, the spec headers preincluded) and one as the build
 * compiles it, and compares what PAL proved in them; it finds `_pal_admit` and every other annotation in the first,
 * however a macro spelled it. Declarations are matched by the names they declare, never by the files the line markers
 * name, since a `#line` directive can rename those. It imports only Node's own modules, since the committed trust gate
 * carries it.
 */
const digraphs = { "<:": "[", ":>": "]", "<%": "{", "%>": "}", "%:": "#", "%:%:": "##" };
const tokenPattern = /\s+|((?:u8|[uUL])?"(?:[^"\\\n]|\\.)*")|((?:u8|[uUL])?'(?:[^'\\\n]|\\.)*')|([A-Za-z_$\u0080-\uffff][\w$\u0080-\uffff]*)|(\.?\d(?:[eEpP][+-]|[\w.'])*)|(%:%:|\.\.\.|<<=|>>=|->|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||[*/%+\-&^|]=|##|<:|:>|<%|%>|%:|::|\S)/gy;
/** The tokens of one line of C, each placed at `file` and `line`. */
function lineTokens(text, file, line) {
    const found = [];
    tokenPattern.lastIndex = 0;
    for (let match = tokenPattern.exec(text); match !== null && match[0] !== ""; match = tokenPattern.exec(text)) {
        const [, string, char, identifier, number, punctuator] = match;
        if (string !== undefined)
            found.push({ text: string, kind: "string", file, line });
        else if (char !== undefined)
            found.push({ text: char, kind: "char", file, line });
        else if (identifier !== undefined)
            found.push({ text: identifier, kind: "identifier", file, line });
        else if (number !== undefined)
            found.push({ text: number, kind: "number", file, line });
        else if (punctuator !== undefined)
            found.push({ text: digraphs[punctuator] ?? punctuator, kind: "punctuator", file, line });
    }
    return found;
}
const marker = /^#\s*(\d+)\s+"((?:[^"\\]|\\.)*)"((?:\s+\d+)*)\s*$/;
/**
 * A line marker's file name with its escapes undone: `\\` and `\"`, and `\ooo`, one byte of the name in octal, as clang
 * and GCC write each byte of a name outside printable ASCII. The bytes are the name's UTF-8.
 */
const markerFile = (quoted) => {
    const bytes = [];
    for (const [, octal, escaped, plain] of quoted.matchAll(/\\([0-7]{1,3})|\\(.)|([^\\]+)/gs)) {
        if (octal !== undefined)
            bytes.push(parseInt(octal, 8) & 0xff);
        else
            bytes.push(...Buffer.from(escaped ?? plain, "utf8"));
    }
    return Buffer.from(bytes).toString("utf8");
};
/**
 * The tokens of a preprocessor's `-E` output, each at the file and line its line markers give. A line that is still a
 * directive (`#pragma`, `#ident`) is one token of kind `pragma`, its text with its spacing evened out and its own
 * tokens kept, since a `#pragma clang attribute` can carry an attribute.
 */
function preprocessedTokens(output) {
    const tokens = [];
    let file = "";
    let line = 1;
    // The files the preprocessor is in, as its markers' flags give them: 1 enters a file, 2 returns to one.
    let stack = [];
    for (const text of output.replace(/\r\n/g, "\n").split("\n")) {
        const mark = marker.exec(text);
        if (mark) {
            line = Number(mark[1]);
            file = markerFile(mark[2]);
            const flags = mark[3].trim().split(/\s+/);
            if (flags.includes("1"))
                stack = [...stack, file];
            else if (flags.includes("2"))
                stack = [...stack.slice(0, -2), file];
            else
                stack = [...stack.slice(0, -1), file];
            continue;
        }
        const placed = (found) => found.map(token => ({ ...token, stack }));
        if (/^\s*#/.test(text)) {
            const inner = placed(lineTokens(text.replace(/^\s*#\s*/, ""), file, line));
            tokens.push({ text: `#${inner.map(token => token.text).join(" ")}`, kind: "pragma", file, line, stack, pragma: inner });
        }
        else
            tokens.push(...placed(lineTokens(text, file, line)));
        line++;
    }
    return tokens;
}
/**
 * The lines of a C source that hold a `#line` directive or a GNU line marker (`# 12 "file"`), as the preprocessor reads
 * them: lines spliced at a backslash, comments gone, and `%:` and `??=` read as `#`. Either renames the lines that
 * follow in the preprocessor's output, so the gate refuses them in the repository's files; directives are lexical, so
 * no macro can make one.
 */
function lineDirectives(text) {
    const found = [];
    const physical = text.replace(/\r\n?/g, "\n").split("\n");
    let inComment = false;
    for (let index = 0; index < physical.length; index++) {
        const start = index + 1;
        let logical = physical[index];
        while (/\\\s*$/.test(logical) && index + 1 < physical.length)
            logical = logical.replace(/\\\s*$/, "") + physical[++index];
        let code = "";
        for (let at = 0; at < logical.length; at++) {
            if (inComment) {
                if (logical.startsWith("*/", at)) {
                    inComment = false;
                    at++;
                    code += " ";
                }
                continue;
            }
            const char = logical[at];
            if (logical.startsWith("/*", at)) {
                inComment = true;
                at++;
                continue;
            }
            if (logical.startsWith("//", at))
                break;
            if (char === "\"" || char === "'") {
                let end = at + 1;
                while (end < logical.length && logical[end] !== char)
                    end += logical[end] === "\\" ? 2 : 1;
                code += logical.slice(at, end + 1);
                at = end;
                continue;
            }
            code += char;
        }
        const directive = /^\s*(?:#|%:|\?\?=)\s*(\S+)/.exec(code);
        if (directive && (/^line\b/.test(directive[1]) || /^\d/.test(directive[1])))
            found.push(start);
    }
    return found;
}
/** The limits of C's integer types where these compilers run: long is 64 bits but on Windows. */
const longBits = process.platform === "win32" ? 32n : 64n;
const integerTypes = {
    int: 2n ** 31n - 1n, "unsigned int": 2n ** 32n - 1n, long: 2n ** (longBits - 1n) - 1n, "unsigned long": 2n ** longBits - 1n,
    "long long": 2n ** 63n - 1n, "unsigned long long": 2n ** 64n - 1n,
};
/** An integer constant's value and type, as C's rules for its base and suffix give it, or undefined when it is no plain one. */
function integerKey(text) {
    const match = /^(0[xX][0-9a-fA-F']+|0[bB][01']+|0[0-7']*|[1-9][0-9']*)(?:([uU])(ll|LL|l|L)?|(ll|LL|l|L)([uU])?)?$/.exec(text);
    if (!match)
        return undefined;
    const digits = match[1].replace(/'/g, "");
    const value = /^0[xXbB]/.test(digits) ? BigInt(digits) : digits.length > 1 && digits.startsWith("0") ? BigInt(`0o${digits.slice(1)}`) : BigInt(digits);
    const unsigned = match[2] !== undefined || match[5] !== undefined;
    const size = (match[3] ?? match[4] ?? "").toLowerCase();
    const decimal = /^[1-9]/.test(digits) || digits === "0";
    const ladder = size === "ll" ? ["long long"] : size === "l" ? ["long", "long long"] : ["int", "long", "long long"];
    const types = ladder.flatMap(type => unsigned ? [`unsigned ${type}`] : decimal ? [type] : [type, `unsigned ${type}`]);
    const type = types.find(name => value <= integerTypes[name]);
    return type === undefined ? undefined : `${value}:${type}`;
}
/** The binary formats of C's floating types here: their significand bits and exponent range; long double is x87's on x86, else IEEE quad. */
const floatFormats = {
    float: { bits: 24, emin: -126, emax: 127 },
    double: { bits: 53, emin: -1022, emax: 1023 },
    "long double": ["x64", "ia32"].includes(process.arch) ? { bits: 64, emin: -16382, emax: 16383 } : { bits: 113, emin: -16382, emax: 16383 },
};
/** n/d rounded to nearest, ties to even, in `format`: its significand and exponent, `inf` past its range, `0` for zero. */
function rounded(n, d, format) {
    if (n === 0n)
        return "0";
    let e = n.toString(2).length - d.toString(2).length;
    if (e >= 0 ? n < d << BigInt(e) : n << BigInt(-e) < d)
        e--;
    let exp = Math.max(e, format.emin) - (format.bits - 1);
    const num = exp >= 0 ? n : n << BigInt(-exp);
    const den = exp >= 0 ? d << BigInt(exp) : d;
    let m = num / den;
    const rest = num - m * den;
    if (2n * rest > den || (2n * rest === den && (m & 1n) === 1n))
        m++;
    if (m === 1n << BigInt(format.bits)) {
        m >>= 1n;
        exp++;
    }
    return exp + format.bits - 1 > format.emax ? "inf" : { m, exp };
}
/** A floating constant's exact value as a fraction, and its type by its suffix, or undefined when it is no plain one. */
function floatingValue(text) {
    const type = (suffix) => suffix === undefined ? "double" : /[fF]/.test(suffix) ? "float" : "long double";
    const hex = /^0[xX]([0-9a-fA-F']*)(?:\.([0-9a-fA-F']*))?[pP]([+-]?\d+)([fFlL])?$/.exec(text);
    if (hex && (hex[1] || hex[2])) {
        const whole = hex[1].replace(/'/g, "");
        const fraction = (hex[2] ?? "").replace(/'/g, "");
        const exponent = Number(hex[3]) - 4 * fraction.length;
        const mantissa = BigInt(`0x${whole}${fraction}` === "0x" ? "0" : `0x${whole}${fraction}`);
        return exponent >= 0 ? { n: mantissa << BigInt(exponent), d: 1n, type: type(hex[4]) } : { n: mantissa, d: 1n << BigInt(-exponent), type: type(hex[4]) };
    }
    const decimal = /^([\d']*)(?:\.([\d']*))?(?:[eE]([+-]?\d+))?([fFlL])?$/.exec(text);
    if (!decimal || !(decimal[1] || decimal[2]) || (decimal[2] === undefined && decimal[3] === undefined))
        return undefined;
    const whole = decimal[1].replace(/'/g, "");
    const fraction = (decimal[2] ?? "").replace(/'/g, "");
    const exponent = Number(decimal[3] ?? 0) - fraction.length;
    const mantissa = BigInt(`${whole}${fraction}` || "0");
    return exponent >= 0 ? { n: mantissa * 10n ** BigInt(exponent), d: 1n, type: type(decimal[4]) } : { n: mantissa, d: 10n ** BigInt(-exponent), type: type(decimal[4]) };
}
/** A rounded value as a key: `<significand>p<exponent>:<type>`. */
const roundedKey = (value, type) => `${typeof value === "string" ? value : `${value.m}p${value.exp}`}:${type}`;
/**
 * The tokens with each number keyed by its value and type, as C reads it, and `((double)x)` of a floating constant keyed
 * as the double it is: the build's compiler and PAL's spell the same limits differently (`0x7fffffff` and `2147483647`
 * for `INT_MAX`, `((double)1.797…e+308L)` and `1.797…e+308` for `DBL_MAX`), and the same value of the same type is the
 * same constant.
 */
function withLiteralKeys(tokens) {
    const keyed = [];
    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
        const cast = tokens.slice(index, index + 6).map(next => next.text);
        const inner = cast.length === 6 && cast.join(" ").startsWith("( ( double )") && cast[5] === ")" ? floatingValue(cast[4]) : undefined;
        if (inner !== undefined) {
            const once = rounded(inner.n, inner.d, floatFormats[inner.type]);
            const twice = typeof once === "string" ? once : rounded(once.exp >= 0 ? once.m << BigInt(once.exp) : once.m, once.exp >= 0 ? 1n : 1n << BigInt(-once.exp), floatFormats.double);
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
        keyed.push(integer !== undefined ? { ...token, key: integer } : floating !== undefined ? { ...token, key: roundedKey(rounded(floating.n, floating.d, floatFormats[floating.type]), floating.type) } : token);
    }
    return keyed;
}
const simpleEscapes = { n: "\n", t: "\t", r: "\r", a: "\x07", b: "\b", f: "\f", v: "\v", "\\": "\\", "\"": "\"", "'": "'", "?": "?" };
/** What a C string literal holds, its prefix and escapes read as the compiler reads them. */
function literalValue(text) {
    const body = text.replace(/^(?:u8|[uUL])?"/, "").slice(0, -1);
    return body.replace(/\\(x[0-9A-Fa-f]+|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}|[0-7]{1,3}|.)/g, (_, escape) => {
        if (/^[xuU]/.test(escape))
            return String.fromCodePoint(Number.parseInt(escape.slice(1), 16));
        if (/^[0-7]/.test(escape))
            return String.fromCodePoint(Number.parseInt(escape, 8));
        return simpleEscapes[escape] ?? escape;
    });
}
/** The value of the string literals starting at `at`, adjacent ones joined as the compiler joins them, and how many tokens they are. */
function stringAt(tokens, at) {
    let count = 0;
    let value = "";
    while (tokens[at + count]?.kind === "string")
        value += literalValue(tokens[at + count++].text);
    return count ? { value, count } : undefined;
}
const opening = new Set(["(", "[", "{"]);
const closing = new Set([")", "]", "}"]);
/** The index of the bracket that closes the one at `at`, counting every kind of bracket, or -1. */
function matching(tokens, at) {
    let depth = 0;
    for (let index = at; index < tokens.length; index++) {
        const text = tokens[index].text;
        if (opening.has(text))
            depth++;
        else if (closing.has(text) && --depth === 0)
            return index;
    }
    return -1;
}
/** Whether `tokens` from `at` is `annotate (` or `__annotate__ (` and a string, and the string's value. */
function annotationAt(tokens, at) {
    const name = tokens[at]?.text;
    if ((name !== "annotate" && name !== "__annotate__") || tokens[at + 1]?.text !== "(")
        return undefined;
    return stringAt(tokens, at + 2)?.value;
}
/** Every `annotate` attribute whose string starts with `pal-` in `tokens`, those a `#pragma` line carries included: PAL reads each by that string. */
function palAnnotations(tokens) {
    const found = [];
    const scan = (list) => {
        for (const [index, token] of list.entries()) {
            if (token.kind === "pragma")
                scan(token.pragma ?? []);
            const value = annotationAt(list, index);
            if (value?.startsWith("pal-"))
                found.push({ value, token });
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
function onlyPalAnnotations(tokens, from, to, scoped) {
    let index = from;
    let items = 0;
    while (index < to) {
        let at = index;
        if (scoped) {
            if (!["clang", "__clang__"].includes(tokens[at]?.text ?? "") || tokens[at + 1]?.text !== "::")
                return false;
            at += 2;
        }
        if (!annotationAt(tokens, at)?.startsWith("pal-"))
            return false;
        const close = matching(tokens, at + 1);
        if (close < 0 || close >= to)
            return false;
        items++;
        index = close + 1;
        if (index < to && tokens[index]?.text !== ",")
            return false;
        if (index < to)
            index++;
    }
    return items > 0;
}
const synthetic = (texts, at) => texts.map(text => ({ text, kind: /^\d/.test(text) ? "number" : "punctuator", file: at.file, line: at.line }));
/**
 * `tokens` as PAL reads them with pal.h's annotations taken out, so they read as the build reads them: each
 * `__attribute__((annotate("pal-…")))` and `[[clang::annotate("pal-…")]]` goes, with the anchor function pal.h puts after
 * the second (`_include_pulse`, `_let`, `_type`), and the statement `_assert` and `_ghost_stmt` make becomes the
 * `((void)0)` they are in a build. An attribute list that mixes a `pal-` annotation with anything else stays.
 */
function withoutPalAnnotations(tokens) {
    const kept = [];
    const gnuGroup = (at) => {
        if (!["__attribute__", "__attribute"].includes(tokens[at]?.text ?? "") || tokens[at + 1]?.text !== "(" || tokens[at + 2]?.text !== "(")
            return -1;
        const inner = matching(tokens, at + 2);
        const outer = matching(tokens, at + 1);
        return inner > 0 && outer === inner + 1 && onlyPalAnnotations(tokens, at + 3, inner, false) ? outer : -1;
    };
    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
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
                if (anchor[0] === "void" && /^__pal_\w+_anchor_\d+$/.test(anchor[1] ?? "") && anchor.slice(2).join(" ") === "( void ) { }")
                    index += 7;
                continue;
            }
        }
        kept.push(token);
    }
    return kept;
}
/** The tokens with each `__pal_c_assert (x)`, the assert pal.h gives PAL, read as `assert (x)`. */
function withPalAssert(tokens) {
    return tokens.map((token, index) => token.text === "__pal_c_assert" && tokens[index + 1]?.text === "(" ? { ...token, text: "assert" } : token);
}
/** The probe an assert expansion is read from: `assert(pddKitAssertProbe)` alone on line `assertProbeLine`. */
const assertProbeExpression = "pdd_kit_assert_probe_expression";
const assertProbeLine = 4321;
const assertProbeSource = `#include <assert.h>\nvoid pdd_kit_assert_probe(void) {\n#line ${assertProbeLine}\nassert(${assertProbeExpression});\n}\n`;
/**
 * How the build expands `assert(x)`, read from its `-E` output of `assertProbeSource`, with the expression, every string
 * and the line number as holes; none when the expansion drops the expression, as `NDEBUG` makes it.
 */
function assertExpansion(output) {
    const tokens = preprocessedTokens(output).filter(token => token.kind !== "pragma");
    const start = tokens.findIndex((token, index) => token.text === "pdd_kit_assert_probe" && tokens[index + 1]?.text === "(");
    const open = tokens.findIndex((token, index) => index > start && token.text === "{");
    const close = start < 0 || open < 0 ? -1 : matching(tokens, open);
    if (close < 0)
        return undefined;
    const body = tokens.slice(open + 1, close);
    if (body.at(-1)?.text === ";")
        body.pop();
    if (!body.some(token => token.text === assertProbeExpression))
        return undefined;
    return body.map(token => token.text === assertProbeExpression ? { hole: "expression" }
        : token.kind === "string" ? { hole: "string" }
            : token.text === String(assertProbeLine) ? { hole: "number" }
                : { text: token.text });
}
/** The tokens with each expansion of the build's assert read back as `assert (x)`, so it compares with PAL's. */
function withBuildAssert(tokens, expansion) {
    if (expansion === undefined || !expansion.length)
        return [...tokens];
    const result = [];
    for (let index = 0; index < tokens.length; index++) {
        const matched = matchAssert(tokens, index, expansion);
        if (matched === undefined) {
            result.push(tokens[index]);
            continue;
        }
        result.push({ ...tokens[index], text: "assert", kind: "identifier" }, ...synthetic(["("], tokens[index]), ...matched.expression, ...synthetic([")"], tokens[matched.end - 1]));
        index = matched.end - 1;
    }
    return result;
}
/** Whether `expansion` matches `tokens` at `at`: where it ends, and the expression it asserts. */
function matchAssert(tokens, at, expansion) {
    let position = at;
    let expression;
    for (const [part, step] of expansion.entries()) {
        if ("text" in step) {
            if (tokens[position]?.text !== step.text)
                return undefined;
            position++;
        }
        else if (step.hole === "string") {
            const string = stringAt(tokens, position);
            if (string === undefined)
                return undefined;
            position += string.count;
        }
        else if (step.hole === "number") {
            if (tokens[position]?.kind !== "number")
                return undefined;
            position++;
        }
        else if (expression === undefined) {
            const next = expansion[part + 1];
            const end = next !== undefined && "text" in next ? balancedUntil(tokens, position, next.text) : -1;
            if (end <= position)
                return undefined;
            expression = tokens.slice(position, end);
            position = end;
        }
        else {
            for (const token of expression)
                if (tokens[position++]?.text !== token.text)
                    return undefined;
        }
    }
    return expression === undefined ? undefined : { end: position, expression };
}
/** Where, from `at`, the first `stop` outside any bracket opened after `at` is, or -1. */
function balancedUntil(tokens, at, stop) {
    let depth = 0;
    for (let index = at; index < tokens.length; index++) {
        const text = tokens[index].text;
        if (depth === 0 && text === stop)
            return index;
        if (opening.has(text))
            depth++;
        else if (closing.has(text) && --depth < 0)
            return -1;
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
/** What a declaration's tokens declare, read from those outside every bracket. */
function declared(tokens, body) {
    const functions = [];
    const objects = [];
    let tag;
    let members = false;
    let depth = 0;
    let initializer = false;
    for (const [index, token] of tokens.entries()) {
        const text = token.text;
        if (opening.has(text)) {
            if (depth === 0 && text === "{" && body)
                break;
            depth++;
            continue;
        }
        if (closing.has(text)) {
            depth--;
            continue;
        }
        if (depth !== 0)
            continue;
        if (text === "=")
            initializer = true;
        else if (text === ",")
            initializer = false;
        if (initializer || token.kind !== "identifier" || keywords.has(text))
            continue;
        // What follows the name, past any attribute or asm label between it and its declarator's end.
        let after = index + 1;
        while (["__attribute__", "__attribute", "__asm__", "__asm", "asm"].includes(tokens[after]?.text ?? "") && tokens[after + 1]?.text === "(") {
            const close = matching(tokens, after + 1);
            if (close < 0)
                break;
            after = close + 1;
        }
        const next = tokens[after]?.text;
        let before = index - 1;
        while (tokens[before]?.text === ")") {
            let depth_ = 0;
            let open = before;
            for (; open >= 0; open--) {
                const close = tokens[open].text;
                if (closing.has(close))
                    depth_++;
                else if (opening.has(close) && --depth_ === 0)
                    break;
            }
            if (!["__attribute__", "__attribute", "__declspec", "_Alignas", "alignas"].includes(tokens[open - 1]?.text ?? ""))
                break;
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
        if (next === "(")
            functions.push(text);
        else if (next === "=" || next === ";" || next === "," || next === "[" || next === undefined)
            objects.push(text);
    }
    return { functions, objects, ...tag === undefined ? {} : { tag }, members };
}
/** Whether the tokens before a top-level `{` head a function definition: a parameter list ends them, attributes and asm labels aside, and no `=` precedes. */
function headsFunction(head) {
    let depth = 0;
    for (const token of head) {
        if (opening.has(token.text))
            depth++;
        else if (closing.has(token.text))
            depth--;
        else if (depth === 0 && token.text === "=")
            return false;
    }
    let end = head.length - 1;
    for (;;) {
        if (head[end]?.text !== ")")
            return false;
        let depth_ = 0;
        let open = end;
        for (; open >= 0; open--) {
            const text = head[open].text;
            if (closing.has(text))
                depth_++;
            else if (opening.has(text) && --depth_ === 0)
                break;
        }
        const before = head[open - 1]?.text ?? "";
        const attribute = ["__attribute__", "__attribute", "__declspec", "asm", "__asm__", "__asm"].includes(before) ? open - 1
            : before === "(" && ["__attribute__", "__attribute"].includes(head[open - 2]?.text ?? "") ? open - 2 : -1;
        if (attribute < 0)
            return true;
        end = attribute - 1;
    }
}
/** The top-level declarations `tokens` make, a function definition ending with its body's `}`; a `#pragma` between them is no part of one. */
function topLevelDeclarations(tokens) {
    const declarations = [];
    let current = [];
    let depth = 0;
    let body = false;
    const finish = () => {
        declarations.push({ tokens: current, body, ...declared(current, body) });
        current = [];
        body = false;
    };
    for (const token of tokens) {
        if (token.kind === "pragma" && depth === 0 && !current.length)
            continue;
        if (token.text === "{" && depth === 0)
            body = headsFunction(current);
        current.push(token);
        if (opening.has(token.text))
            depth++;
        else if (closing.has(token.text)) {
            depth = Math.max(0, depth - 1);
            if (depth === 0 && token.text === "}" && body)
                finish();
        }
        else if (token.text === ";" && depth === 0)
            finish();
    }
    if (current.length)
        finish();
    return declarations;
}
/**
 * Where two token lists first differ, widened to whole statements: from the first token that differs to where they run
 * on alike again (four tokens alike, or both at their end), each widened back to the start of its statement and on to
 * its end, and the first of `a`'s tokens there (or the one before, when `a` has none). Tokens are alike by `key`, else
 * by text. Undefined when the lists are the same.
 */
function difference(a, b) {
    const same = (x, y) => (x.key ?? x.text) === (y.key ?? y.text);
    let prefix = 0;
    while (prefix < a.length && prefix < b.length && same(a[prefix], b[prefix]))
        prefix++;
    if (prefix === a.length && prefix === b.length)
        return undefined;
    const alike = (i, j) => {
        for (let k = 0; k < 4; k++) {
            const x = a[i + k];
            const y = b[j + k];
            if (x === undefined || y === undefined)
                return x === undefined && y === undefined;
            if (!same(x, y))
                return false;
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
    while (start > 0 && ![";", "{", "}"].includes(a[start - 1].text))
        start--;
    const widened = (list, end) => {
        while (end < list.length && end > start && ![";", "}"].includes(list[end - 1].text))
            end++;
        return list.slice(start, end);
    };
    return { at: a[start] ?? a[start - 1], a: widened(a, endA), b: widened(b, endB), resume: [endA, endB] };
}
/** Each place two token lists differ, as `difference` gives the first, up to `most` of them. */
function differences(a, b, most = 10) {
    const found = [];
    let fromA = 0;
    let fromB = 0;
    while (found.length < most) {
        const next = difference(a.slice(fromA), b.slice(fromB));
        if (next === undefined)
            break;
        found.push(next);
        if (next.resume[0] === 0 && next.resume[1] === 0)
            break;
        fromA += next.resume[0];
        fromB += next.resume[1];
    }
    return found;
}
/** Tokens as text, a long run cut short. */
function shown(tokens) {
    const texts = tokens.map(token => token.text);
    return texts.length > 16 ? `${texts.slice(0, 16).join(" ")} …` : texts.join(" ");
}
return { preprocessedTokens, lineDirectives, withLiteralKeys, stringAt, matching, palAnnotations, withoutPalAnnotations, withPalAssert, assertProbeExpression, assertProbeLine, assertProbeSource, assertExpansion, withBuildAssert, topLevelDeclarations, difference, differences, shown };
})();

// backends/pulse-c/trust.ts
const module_backends_pulse_c_trust = (() => {
/**
 * pulse-c's trust gate, which the prove command runs through `pdd-kit tool pulse-c trust` and CI through the committed
 * trust gate, after PAL has translated the C (and printed its IR with `--print-ir`, kept as `pal.ir` in its output
 * folder) and F* has checked every module it wrote with `--report_assumes warn --message_format json`, each module's
 * messages kept beside it as `<module file>.messages`. Every fact it decides on comes from PAL's and F*'s own output: the
 * modules PAL wrote, what is in them, its source_range_info.json (the C each came from), its IR and F*'s messages. The C
 * is read only to find a `// TRUSTED: <why>` comment at a place that output points to, and to check what is written
 * there. It fails on
 *
 * - PAL's diagnostics other than `{}`, and a module F* wasn't run on or reported an error for;
 * - an escape F* reports, 335 (`--report_assumes`) or 296 (a goal a tactic admitted), but PAL's own three target facts
 *   (`Palow_little_endian`, `Palow_ptr_64`, `Palow_max_align`, which src/pass/emit_palow.rs writes into every
 *   implementation, `target_assumption`);
 * - any line of the generated F* that `scanFStarSource` marks (`admit`, `assume_`, `magic`, `assume val`, an option other
 *   than a solver limit, a solver override, and the rest), but what PAL itself writes (emit_palow.rs at the pinned
 *   commit): those target facts, a global's `addr_var_`, `var_`, `acquire_var_`, `elem_off_var_` and `acquire_elem_var_`
 *   in its `Global_` module, a literal's `acquire_literal_<n>` share, and an outside function's assumed contract, the body
 *   `(* external: the contract is assumed *) assume (pure False); unreachable ()` or a `_pure` one's `assume val
 *   func_<name>`;
 * - `_pal_admit`, however a macro spelled it: an `annotate("pal-admit")` attribute anywhere in the C as PAL's
 *   preprocessor prints it (see preprocessed.ts), and an assumed contract of a function whose declaration, where PAL's
 *   output places it, has a body there;
 * - C the build compiles otherwise than PAL read it: every file of the repository either compiler opened, by its own
 *   dependency output, compared token for token between the C as PAL's preprocessor prints it and as the build's
 *   prints it (build.ts says which commands those are), pal.h's annotations taken out and assert and numbers read
 *   alike; a file only one of them opens (but a spec header and what only it includes); a #line directive or line marker
 *   in those files, which would rename the lines whose file the comparison goes by, and a line marker naming a file its
 *   compiler never opened; and a C standard PAL reads that the build doesn't;
 * - an outside function PAL assumes without its own TRUSTED comment above the declaration PAL's output places it at,
 *   which must state the functional contract assumed, unless another of the gate's runs wrote a proved
 *   (non-external) module for it with the same contract, which proves it there only when the build's objects (`nm`)
 *   show that run's file defines it with external linkage, strongly, and no other C file of the repository defines it
 *   too, so it is the one definition the link binds; the same holds for every function PAL proved a body for with
 *   external linkage, whose file's object must hold it as T, never only U, nothing or W; only one declared static is
 *   exempt;
 * - a C file whose compilation database command names it any other way than as the absolute path PAL is given, of which
 *   PAL keeps nothing;
 * - a module that isn't one of PAL's own kinds (`Func_`, `Global_`, `Struct_`, `Union_`, `Type_`, `Let_`, `Funcptr_`,
 *   `ArrayFill`, `TranslationErrors`), so `_include_pulse` text, however it got into the translation, without its TRUSTED
 *   comment at the place PAL's output gives it; and each `_inline_pulse` PAL's IR shows in a declaration without its
 *   own TRUSTED comment at, or above, that declaration;
 * - and a TRUSTED comment that sits on none of them.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { realPathAsStored, shownPath } = module_workflows_lib_repository_paths;
const { programOnPath } = module_backends_path_program;
const { escapeReport, readFStarMessages, scanFStarSource, tacticAdmit } = module_backends_fstar_kit_report;
const { matchTrusted, readSourceText, verdict } = module_backends_trust_kit_sites;
const { readDepfile } = module_readers_depfile;
const { symbolClass } = module_readers_nm;
const { buildCommand, databaseCommand, errorTail, objectSymbols, palArgvFile, palPreprocessor, preprocessProbe, readPalCommand, runCommand, showCommand, } = module_backends_pulse_c_build;
const { assertExpansion, assertProbeSource, differences, lineDirectives, palAnnotations, preprocessedTokens, shown, topLevelDeclarations, withBuildAssert, withLiteralKeys, withPalAssert, withoutPalAnnotations, } = module_backends_pulse_c_preprocessed;
/** The file `pal --print-ir` is kept in, beside the modules PAL wrote. */
const palIrFile = "pal.ir";
const targetFact = /^assume Palow_(?:little_endian : Pulse\.Lib\.C\.Palow\.Target\.little_endian == (?:true|false)|ptr_64 : Pulse\.Lib\.C\.Palow\.Target\.ptr_64 == (?:true|false)|max_align : FStar\.SizeT\.v Pulse\.Lib\.C\.Palow\.Target\.max_align == \d+)$/;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The module kinds PAL itself writes, each named for the C declaration it came from (emit_palow.rs at the pinned commit). */
const palModule = /^(?:Func|Global|Struct|Union|Type|Let|Funcptr)_(.+)\.fst$/;
const palFiles = new Set(["ArrayFill.fst", "TranslationErrors.fst"]);
/** PAL's own map from each module it wrote to the C declaration it came from (source_range_info.json), 1-based lines. */
async function origins(out, root) {
    const text = await readFile(join(out, "source_range_info.json"), "utf8").catch(() => undefined);
    if (text === undefined)
        return "PAL wrote no source_range_info.json";
    try {
        const info = JSON.parse(text);
        const map = new Map();
        for (const file of info.sourceFiles ?? []) {
            const uri = file.uri ?? "";
            const path = uri.startsWith("file:///./") ? resolve(root, uri.slice("file:///./".length)) : uri.startsWith("file://") ? fileURLToPath(uri) : undefined;
            for (const module of file.modules ?? []) {
                if (typeof module.fstFile !== "string" || typeof module.declName !== "string")
                    continue;
                const range = module.sourceRange;
                map.set(module.fstFile, {
                    declName: module.declName, file: path,
                    start: { line: (range?.start?.line ?? -1) + 1, character: range?.start?.character ?? 0 },
                    end: { line: (range?.end?.line ?? -1) + 1, character: range?.end?.character ?? 0 },
                });
            }
        }
        return map;
    }
    catch (error) {
        return `PAL's source_range_info.json can't be read: ${error instanceof Error ? error.message : String(error)}`;
    }
}
/**
 * Whether a line of generated F* is one of PAL's own facts (`pal`), an outside function's assumed contract (`external`
 * for a body PAL had none of, `pure` for a `_pure` declaration), or neither, by what PAL writes there and in which module.
 */
function palWrote(lines, index, module, origin) {
    const line = lines[index];
    if (targetFact.test(line))
        return "pal";
    if (origin === undefined)
        return undefined;
    const name = escapeRegex(origin.declName);
    if (module === `Global_${origin.declName}` && new RegExp(`^assume val (?:addr_var_${name}|addr_var_${name}_not_null|var_${name}|acquire_var_${name}|elem_off_var_${name}|acquire_elem_var_${name}) :`).test(line))
        return "pal";
    if (module !== `Func_${origin.declName}`)
        return undefined;
    if (/^assume val acquire_literal_\d+ : unit -> stt_ghost unit emp_inames emp$/.test(line))
        return "pal";
    if (new RegExp(`^assume val func_${name} `).test(line))
        return "pure";
    if (line === "  assume (pure False);" && lines[index - 1] === "  (* external: the contract is assumed *)" && lines[index - 2] === "{" && lines[index + 1] === "  unreachable ()" && lines[index + 2] === "}")
        return "external";
    return undefined;
}
/** The contract of `Func_<name>` in its interface (or, for a `_pure` function, its implementation), or none. */
function contractOf(name, fst, fsti) {
    const lines = (fsti ?? "").split("\n");
    const at = lines.findIndex(line => line.startsWith(`fn func_${name} `) || line === `fn func_${name}`);
    if (at >= 0)
        return { text: lines.slice(at).join("\n").trim(), divergent: lines[at - 1] === "divergent" };
    const pure = new RegExp(`^(?:assume val|let(?: rec)?) func_${escapeRegex(name)} ([^]*?)(?: =\\n|\\n\\n|$)`, "m").exec(fst);
    return pure ? { text: pure[1].trim(), divergent: false } : undefined;
}
/** One declaration of PAL's IR: the name it declares (none for an `_include_pulse` or what has no call shape) and how many `_inline_pulse` it holds. */
function irDeclarations(ir) {
    const found = [];
    for (const chunk of ir.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
        const text = chunk.split("\n").filter(line => !line.startsWith("// ")).join("\n").trim();
        if (!text)
            continue;
        const first = text.split("\n")[0];
        const let_ = /^_let(?:_rec)?\(|^_letimpure\(/.test(first);
        const name = /^_include_pulse\(/.test(first) ? undefined : (let_ ? /^\w+\(.*?([A-Za-z_]\w*)\s*\(/ : /([A-Za-z_]\w*)\s*\(/).exec(first)?.[1];
        found.push({ name, inline: (text.match(/(?<![\w$])_inline_pulse\s*\(/g) ?? []).length, text });
    }
    return found;
}
/** The C standard a preprocessor command reads, as its `__STDC_VERSION__`. */
async function standard(command) {
    const probe = await preprocessProbe("pdd_kit_standard __STDC_VERSION__\n", command);
    const tokens = preprocessedTokens(probe.stdout);
    const at = tokens.findIndex(token => token.text === "pdd_kit_standard");
    return probe.code === 0 && at >= 0 ? tokens[at + 1]?.text ?? "?" : "?";
}
/** The year in the names of the C standards a `__STDC_VERSION__` stands for, as `-std` and CMake's `CMAKE_C_STANDARD` spell them. */
const standardYears = new Map([["199901L", "99"], ["201112L", "11"], ["201710L", "17"], ["202311L", "23"]]);
/** How to make the build read the C standard PAL reads, `__STDC_VERSION__ pal`: the flag to set, where to set it, and its name in CMake. */
function standardFix(pal) {
    const year = standardYears.get(pal);
    if (year === undefined)
        return "pin the build to the standard PAL reads with -std in $CFLAGS, or give both a compilation database that names one";
    return `build it as C${year}, the standard PAL reads: put -std=c${year} in $CFLAGS (CFLAGS=-std=c${year}; -std=gnu${year} keeps GNU extensions), or, when a compilation database gives the flags, set C${year} in the build that writes it (CMake: CMAKE_C_STANDARD ${year})`;
}
/** The tokens' files as paths, read from the folder the preprocessor ran in; `<built-in>` and the like stay as they are. */
const located = (tokens, cwd) => tokens.map(token => token.file.startsWith("<") ? token : { ...token, file: resolve(cwd, token.file) });
/** The `-I` folders PAL had that the build has too: all but the PAL checkout's own `test`, which holds its pal.h. */
const buildIncludes = (command) => command.options.flatMap((option, index) => option === "-I" && command.options[index + 1] !== join(command.home, "test") ? [command.options[index + 1]] : []);
/** Every C file the git PATH's absolute folders name tracks in the repository at `root`, else every C file under it outside hidden folders. */
async function repositoryCFiles(root) {
    const git = programOnPath("git");
    const listed = git === undefined ? undefined : spawnSync(git, ["ls-files", "-z", "--", "*.c"], { cwd: root, encoding: "utf8" });
    if (listed?.status === 0)
        return listed.stdout.split("\0").filter(Boolean).map(file => resolve(root, file));
    const found = [];
    const walk = async (dir) => {
        for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
            if (entry.name.startsWith(".") || entry.name === "node_modules")
                continue;
            if (entry.isDirectory())
                await walk(join(dir, entry.name));
            else if (entry.name.endsWith(".c"))
                found.push(join(dir, entry.name));
        }
    };
    await walk(root);
    return found;
}
/**
 * What PAL read of `file` and what the build compiles of it, from both preprocessors' `-E` output, or why they can't
 * be read. The build's assert is read from its expansion of a probe, built the same way.
 */
async function readBoth(file, command, cwd, expansions) {
    const database = await databaseCommand(file);
    if (typeof database === "string")
        return database;
    const includes = buildIncludes(command);
    const dependencies = await mkdtemp(join(tmpdir(), "pdd-kit-dependencies-"));
    const [palDependencies, buildDependencies] = [join(dependencies, "pal.d"), join(dependencies, "build.d")];
    const pal = palPreprocessor(command, database, file, cwd, ["-MD", "-MF", palDependencies]);
    const build = buildCommand(database, includes, file, ["-E", "-MD", "-MF", buildDependencies], cwd);
    const [palOutput, buildOutput, opened] = await (async () => {
        try {
            const ranPal = await runCommand(pal.argv, pal.cwd);
            const ranBuild = await runCommand(build.argv, build.cwd);
            const read = (path, from) => readFile(path, "utf8").then(text => readDepfile(text, from), () => undefined);
            return [ranPal, ranBuild, { pal: await read(palDependencies, pal.cwd), build: await read(buildDependencies, build.cwd) }];
        }
        finally {
            await rm(dependencies, { recursive: true, force: true });
        }
    })();
    if (palOutput.code !== 0)
        return `PAL's preprocessor fails on it: ${showCommand(pal.argv)}: ${errorTail(palOutput)}`;
    if (buildOutput.code !== 0)
        return `the build's preprocessor fails on it: ${showCommand(build.argv)}: ${errorTail(buildOutput)}`;
    if (opened.pal === undefined || opened.build === undefined)
        return "a preprocessor wrote no dependency file, so the files it opened can't be read";
    for (const [who, depfile] of [["PAL's", opened.pal], ["the build's", opened.build]]) {
        if (depfile.unread.length)
            return `${who} preprocessor wrote a dependency file pdd-kit can't read whole (${depfile.unread.slice(0, 3).join("; ")}), so the files it opened can't be told`;
    }
    const key = JSON.stringify(buildCommand(database, includes, "", ["-E"], cwd));
    if (!expansions.has(key)) {
        const probe = await preprocessProbe(assertProbeSource, (probeFile, dependencies) => buildCommand(database, includes, probeFile, ["-E", "-MD", "-MF", dependencies], cwd));
        expansions.set(key, probe.code === 0 ? assertExpansion(probe.stdout) : undefined);
    }
    const tokens = located(preprocessedTokens(palOutput.stdout), pal.cwd);
    const standards = {
        pal: await standard((probeFile, dependencies) => palPreprocessor(command, database, probeFile, cwd, ["-MD", "-MF", dependencies])),
        build: await standard((probeFile, dependencies) => buildCommand(database, includes, probeFile, ["-E", "-MD", "-MF", dependencies], cwd)),
    };
    return {
        standards,
        file,
        tokens,
        raw: topLevelDeclarations(tokens),
        read: withLiteralKeys(withPalAssert(withoutPalAnnotations(tokens))),
        build: withLiteralKeys(withBuildAssert(withoutPalAnnotations(located(preprocessedTokens(buildOutput.stdout), build.cwd)), expansions.get(key))),
        command: build,
        opened: { pal: opened.pal.records, build: opened.build.records },
    };
}
/** The tokens of a declaration outside every bracket: its specifiers, qualifiers and names. */
function outermost(tokens) {
    let depth = 0;
    const kept = [];
    for (const token of tokens) {
        if (["(", "[", "{"].includes(token.text))
            depth++;
        else if ([")", "]", "}"].includes(token.text))
            depth--;
        else if (depth === 0)
            kept.push(token);
    }
    return kept;
}
/**
 * A path spelled as PAL spells a file on Windows (src/vfs.rs at the pinned commit), `/` for each `\`, to be compared
 * with the absolute path PAL makes of its input; as it is elsewhere. It names no repository path and keys nothing.
 */
const palSpelling = (path) => sep === "\\" ? path.replace(/\\/g, "/") : path;
/**
 * The path PAL makes of an input it is given (Rust's std::path::absolute, src/vfs.rs and src/main.rs at the pinned
 * commit): on POSIX the current folder, as getcwd gives it, then the path's parts with `.` parts and repeated slashes
 * dropped and `..` kept; on Windows the full path, with / for \.
 */
function palInput(path) {
    if (sep === "\\")
        return palSpelling(resolve(path));
    const lead = path.startsWith("//") && !path.startsWith("///") ? "//" : "/";
    const parts = (path.startsWith("/") ? path : `${process.cwd()}/${path}`).split("/").filter(part => part !== "" && part !== ".");
    return `${lead}${parts.join("/")}`;
}
/** The tokens of each file, in the order the preprocessor printed them. */
function byFile(tokens) {
    const files = new Map();
    for (const token of tokens)
        files.set(token.file, [...files.get(token.file) ?? [], token]);
    return files;
}
/** The name of the top-level declaration each token is part of: the function it defines or declares, else an object, else a tag. */
function declarationNames(tokens) {
    const names = new Map();
    for (const declaration of topLevelDeclarations(tokens)) {
        const name = declaration.functions[0] ?? declaration.objects[0] ?? declaration.tag;
        if (name !== undefined)
            for (const token of declaration.tokens)
                names.set(token, name);
    }
    return names;
}
/** The top-level declarations of function `name` in what PAL read, with a token on the lines PAL's output gives for it, in the file it gives. */
const declarationsAt = (readings, origin, name) => readings.flatMap(reading => reading.raw).filter(declaration => declaration.functions.includes(name) && declaration.tokens.some(token => token.file === origin.file && token.line >= origin.start.line && token.line <= origin.end.line));
/** The trust account of PAL's runs, as lines ending with the verdict, and whether it holds. */
async function palTrust(options) {
    const root = resolve(options.root);
    const show = (path) => shownPath(root, path);
    const lines = [];
    let problems = 0;
    const fail = (line) => { problems++; lines.push(line); };
    const sources = new Map();
    const read = async (path) => {
        if (!sources.has(path)) {
            const text = await readFile(path, "utf8").catch(() => undefined);
            if (text === undefined)
                return undefined;
            sources.set(path, readSourceText(path, text, "c"));
        }
        return sources.get(path);
    };
    const functions = [];
    /** Each contract a run's spec headers state, where PAL's run on the header alone places it. */
    const stated = [];
    const sites = [];
    const place = async (origin) => origin?.file === undefined ? undefined : await read(origin.file);
    const at = (token) => token === undefined ? "?" : `${show(token.file)}:${token.line}`;
    /** What PAL read of each run's C files, and the build's command for each, by run. */
    const readings = [];
    const expansions = new Map();
    const includes = new Set();
    const links = [];
    const cwd = process.cwd();
    const realRoot = realPathAsStored(root);
    /**
     * Whether `file` is one of the repository's, its real path inside the repository's, however a compiler spells it;
     * undefined when its real path can't be read, which tells nothing either way.
     */
    const ours = (file) => {
        let real;
        try {
            real = realPathAsStored(file);
        }
        catch {
            return undefined;
        }
        return real === realRoot || real.startsWith(`${realRoot}${sep}`);
    };
    const directives = new Map();
    /** The lines of `file` that hold a #line directive or a line marker, read once each; undefined when it can't be read. */
    const directivesIn = (file) => {
        if (!directives.has(file))
            directives.set(file, readFile(file, "utf8").then(lineDirectives, () => undefined));
        return directives.get(file);
    };
    /** Fails each #line directive or line marker in the repository's `file`, and the file when it can't be read to tell. */
    const refuseDirectives = async (file) => {
        const found = await directivesIn(file);
        if (found === undefined)
            fail(`DRIFT      ${show(file)}  can't be read, so whether a #line directive or line marker in it renames the lines after it can't be told`);
        else
            for (const line of found)
                fail(`DRIFT      ${show(file)}:${line}  a #line directive or line marker renames the lines after it, so what PAL proved in them can't be told from what the build compiles: remove it`);
    };
    const palHeaders = new Map();
    /** Whether `file` is a pal.h that is the PAL checkout's own, byte for byte. */
    const isPalHeader = (file, home) => {
        if (!palHeaders.has(file))
            palHeaders.set(file, basename(file) !== "pal.h" ? Promise.resolve(false) : Promise.all([readFile(file, "utf8"), readFile(join(home, "test", "pal.h"), "utf8")]).then(([mine, pal]) => mine === pal, () => false));
        return palHeaders.get(file);
    };
    const databases = new Map();
    /** The build's preprocessor on `file`, its dependency file, if its flags ask for one, kept out of the repository. */
    const preprocessed = async (database, file) => {
        const dir = await mkdtemp(join(tmpdir(), "pdd-kit-preprocessed-"));
        try {
            return await runCommand(buildCommand(database, [...includes], file, ["-E", "-MD", "-MF", join(dir, "deps.d")], cwd).argv, cwd);
        }
        finally {
            await rm(dir, { recursive: true, force: true });
        }
    };
    const symbols = new Map();
    /** The symbols of the object the build compiles of `file`, once each; a file with no build command is one it can't compile. */
    const symbolsOf = (file) => {
        if (!symbols.has(file)) {
            symbols.set(file, (async () => {
                if (!databases.has(file))
                    databases.set(file, databaseCommand(file));
                const database = await databases.get(file);
                return typeof database === "string" ? { reason: database, compiled: false } : objectSymbols(file, (source, mode) => buildCommand(database, [...includes], source, mode, cwd));
            })());
        }
        return symbols.get(file);
    };
    for (const [index, run] of options.runs.entries()) {
        const out = resolve(root, run.out);
        const diagnostics = (await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined))?.trim();
        if (diagnostics !== "{}")
            fail(`PAL        ${show(out)}/diagnostics.json is ${diagnostics === undefined ? "missing" : `not {}: ${diagnostics.slice(0, 300)}`}`);
        const names = (await readdir(out).catch(() => [])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
        const map = await origins(out, root);
        if (typeof map === "string") {
            fail(`PAL        ${map}`);
            continue;
        }
        for (const file of [...run.files, ...run.specs.map(spec => spec.file)])
            if (await read(resolve(root, file)) === undefined)
                fail(`PROBLEM    ${show(resolve(root, file))} can't be read`);
        // Where each spec header states a contract, by PAL's own run on the header alone.
        for (const spec of run.specs) {
            if (spec.out === undefined)
                continue;
            const specMap = await origins(resolve(root, spec.out), root);
            if (typeof specMap === "string")
                continue;
            for (const [file, origin] of specMap) {
                if (!file.startsWith("Func_") || origin.file === undefined)
                    continue;
                const module = file.slice(0, -".fst".length);
                const fst = await readFile(join(resolve(root, spec.out), file), "utf8").then(found => found.replace(/\r\n/g, "\n"), () => "");
                const fsti = await readFile(join(resolve(root, spec.out), `${module}.fsti`), "utf8").then(found => found.replace(/\r\n/g, "\n"), () => undefined);
                stated.push({ run: index, origin, contract: contractOf(origin.declName, fst, fsti) });
            }
        }
        const errored = new Set();
        for (const name of names) {
            const module = name.replace(/\.fsti?$/, "");
            const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
            if (messages === undefined) {
                fail(`F*         ${name}: F* wasn't run on it, or its messages weren't kept in ${name}.messages`);
                errored.add(module);
                continue;
            }
            const { messages: read_, errorsReported, unreadable } = readFStarMessages(messages);
            for (const line of unreadable)
                fail(`F*         ${name}: a line F* printed that pdd-kit can't read: ${line.slice(0, 200)}`);
            // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
            if (errorsReported > 0 && !read_.some(message => message.level === "Error")) {
                fail(`F*         ${name}: F* says it reported ${errorsReported} error(s), and none of them is in its messages`);
                errored.add(module);
            }
            for (const message of read_) {
                const at = `${basename(message.file ?? name)}:${message.line}`;
                if (message.level === "Error") {
                    fail(`F*         ERROR ${message.number} ${at}: ${message.text.slice(0, 300)}`);
                    errored.add(basename(message.file ?? name).replace(/\.fsti?$/, ""));
                }
                else if (message.number === tacticAdmit)
                    fail(`ESCAPE     F* reports 296, a goal a tactic admitted, ${at}: ${message.text.slice(0, 300)}`);
                else if (message.number === escapeReport) {
                    // F* checks a module's dependencies with it when their checked files aren't there yet, so a target fact can be another generated module's.
                    const about = basename(message.file ?? "").replace(/\.fsti?$/, "");
                    const reported = /^Admitting a top-level assumption (\S+)\.Palow_(?:little_endian|ptr_64|max_align)$/.exec(message.text.trim());
                    const line = names.includes(`${about}.fst`) ? (await readFile(join(out, `${about}.fst`), "utf8")).replace(/\r\n/g, "\n").split("\n")[message.line - 1] : undefined;
                    if (reported?.[1] === about && line !== undefined && targetFact.test(line))
                        continue;
                    fail(`ESCAPE     F* reports 335, ${at}: ${message.text.slice(0, 300)}`);
                }
            }
        }
        for (const name of names.filter(entry => entry.endsWith(".fst"))) {
            const module = name.slice(0, -".fst".length);
            const origin = map.get(name);
            const text = (await readFile(join(out, name), "utf8")).replace(/\r\n/g, "\n");
            const fsti = await readFile(join(out, `${module}.fsti`), "utf8").then(found => found.replace(/\r\n/g, "\n"), () => undefined);
            let assumed;
            let escapes = 0;
            for (const [file, body] of [[name, text], ...fsti === undefined ? [] : [[`${module}.fsti`, fsti]]]) {
                const generated = body.split("\n");
                for (const marker of scanFStarSource(body)) {
                    const wrote = palWrote(generated, marker.line - 1, module, origin);
                    if (wrote === "pal")
                        continue;
                    if ((wrote === "external" || wrote === "pure") && file === name) {
                        assumed = wrote;
                        continue;
                    }
                    escapes++;
                    fail(`ESCAPE     generated ${file}:${marker.line}: ${marker.marker}: ${marker.text}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
                }
            }
            const standard = palFiles.has(name) || palModule.exec(name)?.[1] === origin?.declName;
            if (!standard) {
                const source = await place(origin);
                sites.push(source === undefined
                    ? { label: `module ${module}, Pulse an _include_pulse brings in that PAL places in no source this gate read`, anchors: [] }
                    : { label: `module ${module}, raw Pulse an _include_pulse brings in`, source, anchors: [origin.start.line] });
                continue;
            }
            if (origin === undefined || module !== `Func_${origin.declName}`)
                continue;
            functions.push({ run: index, module, origin, kind: assumed ?? "defined", contract: contractOf(origin.declName, text, fsti), clean: !escapes && !errored.has(module) });
        }
        // Each _inline_pulse PAL's IR shows, at the declaration PAL's output places.
        const ir = await readFile(join(out, palIrFile), "utf8").catch(() => undefined);
        if (ir === undefined)
            fail(`PAL        ${show(out)}/${palIrFile} is missing: the IR \`pal --print-ir\` prints, which shows each _inline_pulse, wasn't kept`);
        for (const declaration of ir === undefined ? [] : irDeclarations(ir)) {
            if (!declaration.inline)
                continue;
            const origin = [...map.values()].find(found => found.declName === declaration.name);
            const source = await place(origin);
            for (let count = 0; count < declaration.inline; count++) {
                sites.push(source === undefined || origin === undefined
                    ? { label: `_inline_pulse in ${declaration.name ?? declaration.text.split("\n")[0].slice(0, 60)}, which PAL places in no source this gate read`, anchors: [] }
                    : { label: `_inline_pulse in ${declaration.name}, raw Pulse the proof takes as written`, source, anchors: [origin.start.line], through: origin.end.line });
            }
        }
        // The C as PAL read it and as the build compiles it, from both preprocessors.
        const argv = await readFile(join(out, palArgvFile), "utf8").catch(() => undefined);
        const command = argv === undefined ? `${show(out)}/${palArgvFile} is missing` : readPalCommand(argv, cwd);
        const here = [];
        readings.push(here);
        if (typeof command === "string") {
            fail(`PAL        PAL's command line can't be read (${command}), so the C can't be read as PAL read it`);
            continue;
        }
        for (const dir of buildIncludes(command))
            includes.add(dir);
        for (const entry of run.files) {
            const file = resolve(root, entry);
            const input = palInput(entry);
            // PAL opens its input as the system reads it, where `..` after a link leads out of the link's target; the gate reads
            // the file by its path with `..` folded. Unless both name one file, what PAL read can't be told. Only the system's own
            // lookup tells: Node's JavaScript realpath folds `..` itself before it looks, so it is never the fallback here.
            if (palInput(file) !== input) {
                let same = false;
                try {
                    same = realpathSync.native(input) === realpathSync.native(file);
                }
                catch {
                    same = false;
                }
                if (!same) {
                    fail(`PAL        ${show(file)}  PAL is given ${input}, whose \`..\` doesn't reach the same file as ${file}, so what PAL read can't be told: name the file without \`..\``);
                    continue;
                }
            }
            // PAL keeps a declaration only when clang names its file exactly as the absolute path PAL makes of its input
            // (std::path::absolute, with / for \ on Windows: src/vfs.rs and src/main.rs; src/pass/prune.rs), and clang names the
            // file as the compilation database's command spells it, from the command's folder: spelled any other way, as a path
            // relative to that folder is, PAL keeps none of the file.
            if (!databases.has(file))
                databases.set(file, databaseCommand(file));
            const database = await databases.get(file);
            if (typeof database === "object" && database.named !== undefined && (!database.named.length || database.named.some(name => palSpelling(name) !== input))) {
                fail(`PAL        ${show(file)}  ${show(database.database)}'s command for it ${database.named.length ? `names it ${database.named.join(" and ")}` : "doesn't name it"}, and PAL translates none of a file its command names any other way than as the absolute path PAL is given, ${input}: write the command with the file's absolute path, as CMake and Bear do`);
            }
            const reading = await readBoth(file, command, cwd, expansions);
            if (typeof reading === "string") {
                fail(`DRIFT      ${show(file)}  ${reading}, so what PAL proved can't be compared with what the build compiles`);
                // Directives are lexical: the file holds them whether or not a preprocessor read it, and one may be why it didn't.
                await refuseDirectives(file);
                continue;
            }
            here.push(reading);
            lines.push(`compared   ${show(file)}  as PAL reads it and as the build compiles it: ${showCommand(reading.command.argv.filter((word, at, argv) => word !== "-MD" && word !== "-MF" && argv[at - 1] !== "-MF"))}`);
        }
        // _pal_admit, however a macro spelled it: the annotation PAL reads it by.
        const admits = new Map();
        for (const reading of here)
            for (const annotation of palAnnotations(reading.tokens))
                if (annotation.value === "pal-admit")
                    admits.set(at(annotation.token), annotation.token);
        for (const [where] of admits)
            fail(`ASSUMPTION ${where}  _pal_admit assumes the function's contract, whatever comment it has: prove it instead`);
        // Every file of the repository each C file reads, as PAL reads it and as the build compiles it, token for token:
        // pal.h's annotations taken out, assert and numbers read alike, and nothing else. Which files those are comes from
        // each compiler's own record of the files it opened (-MD), which no directive can change. The file a token belongs
        // to comes from the line markers, which a #line directive or a GNU line marker would rename, so the repository's
        // files may hold neither, and a marker may name no file but one its compiler opened. pal.h is PAL's own, and a
        // spec header and what only it brings in are the proof's alone.
        const specs = new Set(command.includes);
        for (const reading of here) {
            const opened = { pal: new Set(reading.opened.pal), build: new Set(reading.opened.build) };
            const files = [];
            for (const file of new Set([...opened.pal, ...opened.build])) {
                const mine = ours(file);
                if (mine === undefined)
                    fail(`DRIFT      ${show(file)}  a compiler opened it, but its real path can't be read, so whether it is one of the repository's files can't be told`);
                else if (mine)
                    files.push(file);
            }
            for (const file of files)
                await refuseDirectives(file);
            for (const [view, tokens, files_] of [["PAL's preprocessor", reading.tokens, opened.pal], ["the build's preprocessor", reading.build, opened.build]]) {
                const named = new Set(tokens.map(token => token.file).filter(file => !file.startsWith("<")));
                for (const file of named) {
                    if (!files_.has(file) || !existsSync(file))
                        fail(`DRIFT      ${show(file)}  ${view} labels lines of ${show(reading.file)} with it, a file it never opened${existsSync(file) ? "" : " and that doesn't exist"}, so what those lines are can't be told`);
                }
            }
            if (reading.standards.pal !== reading.standards.build) {
                fail(`DRIFT      ${show(reading.file)}  PAL reads it as C of __STDC_VERSION__ ${reading.standards.pal} and the build as ${reading.standards.build}: ${standardFix(reading.standards.pal)}`);
            }
            const palFiles = byFile(reading.read);
            const buildFiles = byFile(reading.build);
            const palNames = declarationNames(reading.read);
            const buildNames = declarationNames(reading.build);
            for (const file of files) {
                if (await isPalHeader(file, command.home))
                    continue;
                const pal = palFiles.get(file) ?? [];
                const build = buildFiles.get(file) ?? [];
                if (!opened.build.has(file)) {
                    // A file only PAL opens: a spec header, or one only a spec header brings in, is the proof's alone.
                    if (specs.has(file) || (pal.length && pal.every(token => token.stack?.some(entry => specs.has(resolve(reading.command.cwd, entry))) ?? false)))
                        continue;
                    fail(`DRIFT      ${show(file)}  PAL reads it in ${show(reading.file)}, and the build doesn't`);
                    continue;
                }
                if (!opened.pal.has(file)) {
                    fail(`DRIFT      ${show(file)}  the build reads it in ${show(reading.file)}, and PAL doesn't`);
                    continue;
                }
                for (const differs of differences(pal, build)) {
                    const where = differs.a[0] ?? differs.b[0] ?? differs.at;
                    const name = where && (palNames.get(where) ?? buildNames.get(where));
                    fail(`DRIFT      ${at(where)}  ${name === undefined ? "" : `in ${name}: `}PAL reads \`${shown(differs.a) || "nothing"}\` where the build compiles \`${shown(differs.b) || "nothing"}\``);
                }
            }
        }
        // Each function PAL proved a body for with external linkage: the link must bind that body, so the object of the
        // file whose C defines it must hold its one strong definition, whatever the C says of it (`inline`, `extern
        // inline`, a weak attribute, an asm label); only one declared static binds no other file's calls. PAL renames a
        // static function apart from another file's of the same name.
        for (const reading of here) {
            for (const proved of functions.filter(entry => entry.run === index && entry.kind === "defined" && !/^__pal_tu_[0-9a-f]+_/.test(entry.origin.declName))) {
                const name = proved.origin.declName;
                const declarations = reading.raw.filter(declaration => declaration.functions.includes(name));
                if (!declarations.some(declaration => declaration.body && declaration.functions[0] === name))
                    continue;
                if (declarations.some(declaration => outermost(declaration.tokens).some(token => token.text === "static")))
                    continue;
                links.push({ name, binder: reading.file });
            }
        }
    }
    for (const assumed of functions.filter(entry => entry.kind !== "defined")) {
        const { origin, contract } = assumed;
        const name = origin.declName;
        if (origin.file !== undefined && basename(origin.file) === "pal.h") {
            lines.push(`pal.h      ${name}  an outside function pal.h itself declares`);
            continue;
        }
        const source = await place(origin);
        // A declaration with a body PAL wrote no body for is one it was told not to read: _pal_admit, however spelled.
        const declarations = declarationsAt(readings[assumed.run] ?? [], origin, name);
        if (declarations.some(declaration => declaration.body)) {
            fail(`ASSUMPTION ${at(declarations.find(declaration => declaration.body).tokens[0])}  ${name} has a body that PAL took as an outside function's (_pal_admit, however it is spelled), whatever comment it has: prove it instead`);
            continue;
        }
        const proved = functions.find(other => other.kind === "defined" && other.clean && other.origin.declName === name && other.contract !== undefined && contract !== undefined
            && other.contract.text === contract.text && (!other.contract.divergent || contract.divergent));
        const label = `${assumed.kind === "pure" ? "the _pure" : "the"} outside function ${name}, whose contract PAL assumes`;
        if (proved !== undefined && proved.origin.file !== undefined) {
            lines.push(`proved     ${name}  PAL wrote a proved ${proved.module} with the same contract from ${show(proved.origin.file)}`);
            const definer = (readings[proved.run] ?? []).find(reading => reading.raw.some(declaration => declaration.body && declaration.functions[0] === name));
            links.push({ name, binder: definer?.file ?? proved.origin.file });
            sites.push({ label, ...source === undefined ? {} : { source }, anchors: source === undefined ? [] : [origin.start.line], optional: true });
            continue;
        }
        // The comment sits on the contract: where a spec header states it, by PAL's run on the header alone; else on the
        // declaration PAL reads it at, which must then show the contract it takes on trust.
        const spec = stated.find(entry => entry.run === assumed.run && entry.origin.declName === name && entry.contract !== undefined && entry.contract.text === contract?.text);
        const specSource = await place(spec?.origin);
        if (spec !== undefined && specSource !== undefined) {
            sites.push({ label, source: specSource, anchors: [spec.origin.start.line] });
            continue;
        }
        if (source === undefined) {
            sites.push({ label, anchors: [] });
            continue;
        }
        const functional = contract !== undefined && /\b(?:requires|ensures) +pure\b|\bPure\b/.test(contract.text);
        if (!declarations.length) {
            fail(`MISSING    ${label}  ${show(source.path)}:${origin.start.line}  (PAL places its declaration here, but the C as PAL's preprocessor prints it has no declaration of ${name} on these lines, so whether it states the contract can't be read)`);
            continue;
        }
        const states = declarations.some(declaration => palAnnotations(declaration.tokens).some(annotation => annotation.value === "pal-requires" || annotation.value === "pal-ensures"));
        if (functional && !states) {
            fail(`MISSING    ${label}  ${show(source.path)}:${origin.start.line}  (PAL reads its contract at this declaration, which doesn't state it: write the contract and its TRUSTED comment on the declaration PAL reads, the last one it sees, or remove the redeclaration)`);
            continue;
        }
        sites.push({ label, source, anchors: [origin.start.line] });
    }
    // Each function whose proved body the link must bind: the object of the file whose C defines it holds its one strong
    // definition (nm's T), and no other object of the repository's C defines it. What the object holds is what the link
    // can bind, whatever the C says.
    const checked = new Set();
    const repository = links.length ? await repositoryCFiles(root) : [];
    const object = (file) => show(file).replace(/\.c$/, ".o");
    const holds = (name, types) => !types.length ? `no symbol ${name}`
        : types.map(type => type === "U" ? `only U ${name}, a call it leaves to another object`
            : type === "W" || type === "V" ? `${type} ${name}, a weak definition any strong one overrides`
                : type === "T" ? `T ${name}` : /^[a-z]$/.test(type) ? `${type} ${name}, a definition only its own file sees` : `${type} ${name}`).join(" and ");
    for (const link of links) {
        if (checked.has(`${link.name}\0${link.binder}`))
            continue;
        checked.add(`${link.name}\0${link.binder}`);
        const definitions = [];
        const unread = [];
        let mine = [];
        /** The prefix each object's build puts on a C name: objects whose builds disagree can name one linker symbol with two C names. */
        const prefixes = new Map();
        for (const file of [...new Set([...repository, link.binder].filter(entry => entry.endsWith(".c")))]) {
            const found = await symbolsOf(file);
            if ("reason" in found) {
                // An object the build made but whose symbols can't be read may define anything, an asm label naming any symbol.
                if (file === link.binder || found.compiled) {
                    unread.push(`${object(file)} can't be read (${found.reason})${file === link.binder ? "" : `, so whether it defines ${link.name} can't be told`}`);
                    continue;
                }
                // A file that doesn't compile can't define the function if its preprocessed C never names it.
                const database = await (databases.get(file) ?? databaseCommand(file));
                const named = typeof database === "string" ? undefined : await preprocessed(database, file);
                if (named?.code !== 0 || preprocessedTokens(named.stdout).some(token => token.text === link.name))
                    unread.push(`${show(file)} doesn't compile with the build's command, so whether it defines ${link.name} can't be read (${found.reason})`);
                continue;
            }
            prefixes.set(file, found.prefix);
            const types = found.symbols.filter(entry => entry.name === link.name).map(entry => entry.type);
            // A letter that doesn't tell whether the symbol is a definition the link can bind (an indirect function, a
            // unique global) can't be read as one or as none.
            for (const type of types.filter(entry => symbolClass(entry) === "unknown"))
                unread.push(`${object(file)} holds ${type} ${link.name}, which doesn't tell whether the link can bind it`);
            if (file === link.binder)
                mine = types;
            else
                for (const type of types.filter(entry => symbolClass(entry) === "strong" || symbolClass(entry) === "weak"))
                    definitions.push({ file, type });
        }
        if (new Set(prefixes.values()).size > 1) {
            const named = [...prefixes].map(([file, prefix]) => `${object(file)} ${prefix ? `puts ${prefix} before each C name` : "names each C function as written"}`);
            unread.push(`the build names C functions differently from object to object (${named.join(", ")}), so which definitions the link takes as one symbol can't be told`);
        }
        if (!unread.length && !definitions.length && mine.length === 1 && mine[0] === "T") {
            lines.push(`linked     ${link.name}  ${object(link.binder)} holds T ${link.name}, the one definition of it in the repository's C`);
            continue;
        }
        const why = [];
        if (mine.length !== 1 || mine[0] !== "T")
            why.push(`${object(link.binder)} holds ${holds(link.name, mine)}`);
        const strong = definitions.filter(definition => definition.type === "T");
        if (definitions.length)
            why.push(mine[0] !== "T" && strong.length === 1 && definitions.length === 1 ? `the link binds ${object(strong[0].file)}'s T ${link.name}` : `${definitions.map(definition => `${object(definition.file)} holds ${definition.type} ${link.name}`).join(" and ")} too`);
        why.push(...unread);
        fail(`LINK       ${link.name}  PAL proved its body in ${show(link.binder)}, which the link must bind, but ${why.join(", and ")}`);
    }
    const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
    lines.push(...trust.lines);
    problems += trust.problems;
    lines.push(verdict(problems));
    return { text: lines.join("\n"), ok: problems === 0 };
}
return { palIrFile, irDeclarations, palTrust };
})();

// readers/dotnet-sdks.ts
const module_readers_dotnet_sdks = (() => {
/**
 * The SDKs `dotnet --list-sdks` lists, one a line as `<version> [<folder>]`, by version; and each other line that holds
 * anything, so a listing that can't be read is told from one that lists no SDK.
 */
function readDotnetSdks(listing) {
    const records = [];
    const unread = [];
    for (const line of listing.split(/\r?\n/).map(entry => entry.trim()).filter(Boolean)) {
        const listed = /^(\S+) \[.+\]$/.exec(line);
        if (listed)
            records.push(listed[1]);
        else
            unread.push(`"${line}" isn't an SDK's version and folder`);
    }
    return { records, unread };
}
return { readDotnetSdks };
})();

// backends/tools-home.ts
const module_backends_tools_home = (() => {
/**
 * Where pdd-kit keeps the backends' tools it installs, one folder per tool and version, shared by every project and run
 * on the machine: PDD_KIT_TOOLS_HOME, else ~/.pdd-kit/tools.
 */
const toolsHome = (env = process.env) => env.PDD_KIT_TOOLS_HOME?.trim() || join(homedir(), ".pdd-kit", "tools");
return { toolsHome };
})();

// backends/sh.ts
const module_backends_sh = (() => {
const { qualified, windowsPathFolders } = module_backends_path_program;
/**
 * The sh every POSIX system has, Git for Windows' shell included, by the path that no PATH lookup can change: a command
 * names it so, never `sh` alone, which a relative or empty PATH entry could find in the folder the command runs in.
 */
const posixSh = "/bin/sh";
/**
 * The sh that runs a backend's own command line, which is an sh script on every system: `posixSh` on Linux and macOS. On
 * Windows, Git for Windows' sh.exe by its absolute path, never cmd: the one in the Git folder of the git.exe on PATH
 * (Git's `cmd`, `bin` or `mingw64\bin` folder), else in Git's usual install folders. Only a path that names its drive or
 * its share counts, so a relative one is never found again in the folder the check runs in. Undefined on Windows with
 * none.
 */
function shProgram(platform = process.platform, env = process.env, exists = existsSync) {
    if (platform !== "win32")
        return posixSh;
    const roots = [];
    for (const folder of windowsPathFolders(env.Path ?? env.PATH ?? "").filter(qualified)) {
        if (!exists(win32.join(folder, "git.exe")))
            continue;
        const parent = win32.dirname(folder);
        const name = win32.basename(folder).toLowerCase();
        if (name === "bin" && win32.basename(parent).toLowerCase() === "mingw64")
            roots.push(win32.dirname(parent));
        else if (name === "cmd" || name === "bin")
            roots.push(parent);
    }
    for (const programs of [env.ProgramW6432, env.ProgramFiles, env["ProgramFiles(x86)"]])
        if (programs)
            roots.push(win32.join(programs, "Git"));
    if (env.LOCALAPPDATA)
        roots.push(win32.join(env.LOCALAPPDATA, "Programs", "Git"));
    for (const root of roots.filter(qualified)) {
        for (const sh of [win32.join(root, "bin", "sh.exe"), win32.join(root, "usr", "bin", "sh.exe")])
            if (exists(sh))
                return sh;
    }
    return undefined;
}
/** The argv that runs the command line `line` in sh, as `shProgram` finds it; undefined on a Windows with no sh. */
function shArgv(line, platform = process.platform, env = process.env, exists = existsSync) {
    const sh = shProgram(platform, env, exists);
    return sh === undefined ? undefined : [sh, "-c", line];
}
return { posixSh, shProgram, shArgv };
})();

// backends/pulse-csharp/setup.ts
const module_backends_pulse_csharp_setup = (() => {
const { absolutePathLines } = module_backends_path_program;
const { posixSh } = module_backends_sh;
const { buildGuardLine, systemLine } = module_backends_system;
/** pal-csharp at the commit the design pins; it has no tags. */
const palcsPin = { tool: "pal-csharp", version: "b569258c78f65366a5591f75f82b558d6f3f52db", source: "https://github.com/FStarLang/pal-csharp" };
/**
 * The F* pal-csharp builds from source by its own `tools/fstar-source.txt`: F* PR #4798 (native Pulse exceptions) at
 * `head`, with master's `merged` merged in by tools/install-fstar.sh under a fixed identity and date, the merge it
 * checks being `commit`, and Z3 5.3.0. `fstar.exe --version` names no nightly for it, which records the commit it built
 * in tools/fstar/version.txt. `z3Builds` is the Z3 5.3.0 build for each platform, as system.ts names it, that F*'s
 * `.scripts/get_fstar_z3.sh` at `head` downloads for that build, as pal-csharp's `make tools` runs it, with no `--kernel`
 * or `--arch`. There is none for a Linux whose C library is musl (its Linux builds need glibc), and none for Windows:
 * the script reads `uname -s` as Windows only under Cygwin, never under Git for Windows' sh, which pdd-kit runs, and has
 * no ARM64 Windows build. So pal-csharp can't be installed there.
 */
const palcsFStar = {
    version: "pal-csharp's source build of F* PR #4798",
    commit: "b6b10e72d9cd42a56e5b09c25208de61119bf484",
    head: "dae442be92f59010232789ec9d4eb4ce6fce6a5e",
    merged: "b09d608ca5a580ceebbb3ffae3d8cad4bbbfaf69",
    z3: "5.3.0",
    z3Builds: {
        "linux-x64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3_solver-5.3.0.0-py3-none-manylinux_2_27_x86_64.whl",
        "linux-arm64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-glibc-2.38.zip",
        "darwin-x64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-x64-osx-13.3.zip",
        "darwin-arm64": "https://github.com/Z3Prover/z3/releases/download/z3-5.3.0/z3-5.3.0-arm64-osx-13.3.zip",
    },
};
/**
 * The .NET SDK pdd-kit's own .NET projects build with (palcs, the trust account's TrustMarkers program, the il tool's stock
 * build, and the tool set's palcs), pinned in each one's global.json with no roll-forward. A user's own project builds
 * with whatever SDK its own global.json selects.
 */
const palcsSdkPin = { tool: "dotnet-sdk", version: "10.0.405", source: "https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json" };
/** The global.json pdd-kit writes in each .NET project of its own: `palcsSdkPin`'s SDK, and no other. */
const sdkGlobalJson = `${JSON.stringify({ sdk: { version: palcsSdkPin.version, rollForward: "disable" } })}\n`;
/** Where pdd-setup and CI install the pinned SDK, as a shell word, for messages: its own folder in pdd-kit's tools folder, one per tool and version. */
const dotnetSdkFolder = `"\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/${palcsSdkPin.tool}/${palcsSdkPin.version}"`;
/**
 * Shell lines that set `sdk` to that folder as tools-home.ts's `toolsHome` makes it: PDD_KIT_TOOLS_HOME without the
 * whitespace around it, else ~/.pdd-kit/tools when it is unset or blank, and absolute and normalized as `path.resolve` makes it;
 * and define `pinned_sdk`, which succeeds when `$sdk/dotnet --list-sdks`, run with the environment a build there gets
 * (`pinnedEnv`), exits 0 and lists the pinned SDK.
 */
const pinnedEnv = 'DOTNET_ROOT="$sdk" DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1';
const pinnedSdkLines = [
    'tools="${PDD_KIT_TOOLS_HOME:-}"',
    'tools="${tools#"${tools%%[![:space:]]*}"}"',
    'tools="${tools%"${tools##*[![:space:]]}"}"',
    '[ -n "$tools" ] || tools="$HOME/.pdd-kit/tools"',
    // Absolute from the real folder the script runs in, as Node's process.cwd() is, then as Node's path.resolve makes it:
    // each empty or `.` part dropped and each `..` taking away the part before it, never by following a link.
    'case "$tools" in (/*) ;; (*) tools="$(pwd -P)/$tools";; esac',
    `tools="$(IFS=/; set -f; norm=""; for part in $tools; do case "$part" in ("" | .) ;; (..) norm="\${norm%/*}";; (*) norm="$norm/$part";; esac; done; printf '%s' "\${norm:-/}")"`,
    `sdk="$tools/${palcsSdkPin.tool}/${palcsSdkPin.version}"`,
    // The listing read whole, as readers/dotnet-sdks.ts reads it: each line, trimmed, either blank or `<version> [<folder>]`,
    // and one of them the pinned version's; a line that is neither means the listing isn't taken.
    `listed_sdk() { awk '{ sub(/^[[:space:]]+/, ""); sub(/[[:space:]]+$/, "") } $0 != "" { if ($0 !~ /^[^[:space:]]+ \\[.+\\]$/) bad = 1; else if (index($0, "${palcsSdkPin.version} ") == 1) found = 1 } END { exit !(found && !bad) }'; }`,
    `pinned_sdk() { sdks="$(${pinnedEnv} "$sdk/dotnet" --list-sdks 2>/dev/null)" && printf '%s\\n' "$sdks" | listed_sdk; }`,
];
/**
 * Shell lines that set `dotnet` to the program pdd-kit's own .NET builds run: the pinned folder's, when it lists the
 * pinned SDK (`pinned_sdk`), with DOTNET_ROOT on that folder and no telemetry or first-run setup, so no other
 * installation's SDKs or workloads mix in; else `dotnet` from PATH, whose SDK the build's global.json then checks.
 */
const pinnedDotnetLines = [
    ...pinnedSdkLines,
    "if pinned_sdk; then",
    '    dotnet="$sdk/dotnet"',
    `    ${pinnedEnv}`,
    "    export DOTNET_ROOT DOTNET_CLI_TELEMETRY_OPTOUT DOTNET_SKIP_FIRST_TIME_EXPERIENCE",
    "else",
    "    dotnet=dotnet",
    "fi",
];
/**
 * Shell lines, after `d` names a pal-csharp checkout, that define `palcs`: palcs.dll run by the tools folder's dotnet when
 * that folder has the pinned SDK (`pinned_sdk`), so the framework-dependent program runs on the .NET runtime that folder
 * holds, whatever DOTNET_ROOT or an architecture's DOTNET_ROOT_<arch> names; else palcs's own launcher, on the
 * machine's runtime, as before.
 */
const palcsLines = [
    ...pinnedSdkLines,
    'if pinned_sdk; then palcs_dotnet="$sdk/dotnet"; else palcs_dotnet=""; fi',
    'palcs() { if [ -n "$palcs_dotnet" ]; then "$palcs_dotnet" "$d/src/Pal.Tool/bin/Debug/net10.0/palcs.dll" "$@"; else "$d/src/Pal.Tool/bin/Debug/net10.0/palcs" "$@"; fi; }',
];
/**
 * The lines that stop pal-csharp's install first, before it downloads anything, on a machine its Z3 has no build for
 * (see palcsFStar), such as a Linux whose C library is musl.
 */
const palcsGuard = [systemLine, buildGuardLine(`pal-csharp's Z3 ${palcsFStar.z3}`, Object.keys(palcsFStar.z3Builds))];
/** Where pdd-setup checks pal-csharp out and builds it, under the project, git-ignored. */
const palcsCheckout = ".pdd-kit/vendor/pal-csharp";
/** The opam switch pal-csharp's F* source build runs in, with the packages its CI installs. */
const opamSwitch = "pal-csharp";
const opamPackages = ["ocamlfind", "batteries", "pprint", "ppx_deriving", "ppx_deriving_yojson", "stdint", "yojson", "zarith"];
/** The pieces of a pal-csharp checkout the commands use: the built `palcs`, the annotations assembly, the Pulse library with its checked files, the F* `make tools` installs and the Z3 in that install. */
const palcsPaths = (home) => ({
    palcs: join(home, "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs"),
    palcsDll: join(home, "src", "Pal.Tool", "bin", "Debug", "net10.0", "palcs.dll"),
    annotations: join(home, "src", "Pal.Annotations", "bin", "Debug", "net10.0", "Pal.Annotations.dll"),
    library: join(home, "pulse"),
    libraryCache: join(home, "pulse", "_cache"),
    fstar: join(home, "tools", "fstar", "bin", "fstar.exe"),
    fstarVersion: join(home, "tools", "fstar", "version.txt"),
    z3: join(home, "tools", "fstar", "lib", "fstar", `z3-${palcsFStar.z3}`, "bin", "z3"),
});
const pins = [
    palcsPin,
    palcsSdkPin,
    { tool: "ocaml", version: "5.3.0, with opam's ocamlfind batteries pprint ppx_deriving ppx_deriving_yojson stdint yojson zarith", source: "https://opam.ocaml.org" },
    { tool: "fstar", version: palcsFStar.commit, source: "pal-csharp's tools/fstar-source.txt: FStarLang/FStar PR #4798 merged with master, built by make tools" },
    { tool: "z3", version: palcsFStar.z3, source: "pal-csharp's tools/fstar-source.txt" },
];
/**
 * The .NET SDK pdd-kit pins (`palcsSdkPin`), for setup and CI alike, through Microsoft's install script when that exact
 * SDK isn't installed: the first of pal-csharp's installs, so on a machine its Z3 has no build for it stops first (see
 * palcsGuard). It goes into its own folder in pdd-kit's tools folder (`dotnetSdkFolder`), where palcs's build and
 * pdd-kit's own .NET projects take it from, never onto PATH: a system dotnet without it can stay first there.
 */
const dotnetInstall = {
    argv: [posixSh, "-c", [
            ...palcsGuard,
            ...absolutePathLines,
            ...pinnedSdkLines,
            "pinned_sdk && exit 0",
            `sdks="$(command dotnet --list-sdks 2>/dev/null)" && printf '%s\\n' "$sdks" | listed_sdk && exit 0`,
            // Microsoft's script, in a file of this run's own, asked for the pinned SDK and no other.
            'script="$(mktemp)"',
            `trap 'rm -f "$script"' EXIT`,
            `curl -fsSL https://dot.net/v1/dotnet-install.sh -o "$script" && bash "$script" --version ${palcsSdkPin.version} --install-dir "$sdk" --no-path`,
        ].join("\n")],
};
/** opam, a switch with OCaml 5.3.0, and the packages pal-csharp's CI installs before its F* source build. */
const ocamlInstall = {
    argv: [posixSh, "-c", [
            "set -eu",
            "command -v opam >/dev/null || { mkdir -p \"$HOME/.local/bin\" && curl -fsSL https://github.com/ocaml/opam/releases/download/2.3.0/opam-2.3.0-x86_64-linux -o \"$HOME/.local/bin/opam\" && chmod +x \"$HOME/.local/bin/opam\"; export PATH=\"$HOME/.local/bin:$PATH\"; }",
            "[ -d \"${OPAMROOT:-$HOME/.opam}\" ] || opam init --bare --yes --disable-sandboxing --no-setup",
            `opam switch list --short | grep -qx ${opamSwitch} || opam switch create ${opamSwitch} 5.3.0 --yes`,
            // `unsafe-yes` lets opam install the system packages they need (libgmp-dev for zarith) through the system's package manager instead of stopping to ask.
            `opam install --switch ${opamSwitch} --yes --confirm-level=unsafe-yes ${opamPackages.join(" ")}`,
        ].join("\n")],
};
/** pal-csharp at its pinned commit under .pdd-kit/vendor/pal-csharp, its F* built from source (`make tools`, about an hour cold), `palcs` (`dotnet build Pal.slnx`) and its Pulse library (`make lib`). */
const palcsInstall = {
    argv: [posixSh, "-c", [
            "set -eu",
            // Every program below comes from PATH's absolute folders, so after the cd into the checkout a `dotnet` there never
            // runs; and with no CDPATH, that cd enters the checkout and no folder of the same name elsewhere.
            ...absolutePathLines,
            "unset CDPATH",
            `d=${palcsCheckout}`,
            `[ -d "$d/.git" ] || git clone https://github.com/FStarLang/pal-csharp "$d"`,
            `git -C "$d" fetch --quiet origin ${palcsPin.version}`,
            `git -C "$d" checkout --quiet --detach ${palcsPin.version}`,
            `eval "$(opam env --switch ${opamSwitch} --set-switch)"`,
            // opam's environment rewrites PATH: keep only its absolute folders again before anything else runs.
            ...absolutePathLines,
            // pal-csharp's F* build makes a merge commit with a fixed identity and date, so `fstar.exe --version` names the
            // pinned result; it runs without the user's global or system git configuration, which could sign the merge and
            // change its hash.
            // FSTAR_OPAM_DEPS=1 has pal-csharp's script install F*'s own opam dependencies (memtrace and the rest) first.
            'FSTAR_OPAM_DEPS=1 OPAMCONFIRMLEVEL=unsafe-yes GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 make -C "$d" tools',
            // palcs builds with the pinned SDK alone: its global.json in the checkout, read from there, by the pinned folder's
            // dotnet when it has that SDK.
            `printf '%s\\n' '${sdkGlobalJson.trim()}' > "$d/global.json"`,
            ...pinnedDotnetLines,
            // `command` runs the dotnet program itself, never a shell function of that name.
            '(cd "$d" && command "$dotnet" build Pal.slnx)',
            'make -C "$d" lib',
        ].join("\n")],
};
/** setup is done when `palcs` translates a smoke C# file with no error and pal-csharp's F* verifies every module it wrote. */
const palcsSmoke = {
    argv: [posixSh, "-c", [
            "set -eu",
            `d=${palcsCheckout}`,
            ...palcsLines,
            'w="$(mktemp -d)"',
            "trap 'rm -rf \"$w\"' EXIT",
            "printf '%s\\n' 'using PalLang;' 'public static class Smoke {' '  [Requires(\"x < 100\")]' '  [Ensures(\"Result == x + 1\")]' '  public static int Inc(int x) => x + 1;' '}' > \"$w/Smoke.cs\"",
            'palcs -o "$w/out" "$w/Smoke.cs"',
            `for f in "$w"/out/*.fsti "$w"/out/*.fst; do [ -e "$f" ] || continue; "$d/tools/fstar/bin/fstar.exe" --cache_checked_modules --cache_dir "$w/cache" --already_cached Prims,FStar,Pulse,Pulse.Main,Pulse.Nolib,Pulse.Class,Pulse.Lib,PulseCore --include "$d/pulse" --include "$d/pulse/_cache" --include "$w/out" "$f"; done`,
        ].join("\n")],
};
return { palcsPin, palcsFStar, palcsSdkPin, sdkGlobalJson, dotnetSdkFolder, palcsLines, palcsCheckout, opamSwitch, palcsPaths, pins, dotnetInstall, ocamlInstall, palcsInstall, palcsSmoke };
})();

// backends/pulse-csharp/dotnet.ts
const module_backends_pulse_csharp_dotnet = (() => {
const { childEnv, launchFile, notOnPath } = module_program_launch;
const { readDotnetSdks } = module_readers_dotnet_sdks;
const { programOnPath } = module_backends_path_program;
const { toolsHome } = module_backends_tools_home;
const { dotnetSdkFolder, palcsSdkPin, sdkGlobalJson } = module_backends_pulse_csharp_setup;
/** How to get the pinned SDK, for a refusal. */
const sdkInstallHint = `install .NET SDK ${palcsSdkPin.version} exactly (pdd-setup does: https://dot.net/v1/dotnet-install.sh --version ${palcsSdkPin.version} --install-dir ${dotnetSdkFolder}, the folder pdd-kit takes it from), or put a dotnet that has it on PATH`;
/** The folder pdd-setup installs the pinned SDK in (setup.ts's `dotnetSdkFolder`): its own in pdd-kit's tools folder. */
const dotnetSdkHome = (env = process.env) => resolve(toolsHome(env), palcsSdkPin.tool, palcsSdkPin.version);
/**
 * What `program` runs with besides `env`: for the pinned folder's dotnet, DOTNET_ROOT on that folder and no telemetry or
 * first-run setup, so no other installation's SDKs or workloads mix in; nothing for any other dotnet.
 */
function dotnetEnv(program, env = process.env) {
    const home = dotnetSdkHome(env);
    return dirname(program) === home ? { DOTNET_ROOT: home, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1" } : {};
}
const run = (argv, cwd, env) => new Promise(done => {
    const childEnvironment = childEnv(env);
    const file = launchFile(argv[0], childEnvironment);
    if (file === undefined)
        return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
    const child = spawn(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on("close", code => done({ code, stdout, stderr }));
});
/**
 * The dotnet on PATH, from its absolute folders only, so a folder a command runs in can't put a dotnet of its own in its
 * place. It runs the user's own project, which selects its own SDK by its global.json. Throws when there is none.
 */
function dotnetProgram(env = process.env) {
    const program = programOnPath("dotnet", env);
    if (program === undefined)
        throw new Error(`dotnet isn't on PATH: ${sdkInstallHint}.`);
    return program;
}
/**
 * The tools folder's dotnet (`dotnetSdkHome`), when `dotnet --list-sdks` there, run with `dotnetEnv` and LC_ALL=C in
 * `cwd`, exits 0 and lists the pinned SDK, with no line it can't read; else undefined.
 */
async function pinnedDotnet(env, cwd) {
    const pinned = join(dotnetSdkHome(env), process.platform === "win32" ? "dotnet.exe" : "dotnet");
    if (!existsSync(pinned))
        return undefined;
    const listed = await run([pinned, "--list-sdks"], cwd, { ...env, ...dotnetEnv(pinned, env), LC_ALL: "C" });
    if (listed.code !== 0)
        return undefined;
    const sdks = readDotnetSdks(listed.stdout);
    return !sdks.unread.length && sdks.records.includes(palcsSdkPin.version) ? pinned : undefined;
}
/**
 * The tools folder's dotnet when it has the pinned SDK (see `pinnedDotnet`), asked in `cwd`, else undefined: the muxer
 * pdd-kit runs its own framework-dependent programs, such as palcs, through, so they run on the .NET runtime that folder
 * holds.
 */
const pinnedDotnetProgram = (cwd, env = process.env) => pinnedDotnet(env, cwd);
const checked = new Map();
/**
 * The dotnet pdd-kit's own projects build with, checked to run exactly the pinned SDK in a project of pdd-kit's own: the
 * pinned folder's (`dotnetSdkHome`) when `dotnet --list-sdks` there lists that SDK, else the dotnet on PATH (see
 * `dotnetProgram`). In a folder holding only `sdkGlobalJson`, its `dotnet --version`, run with `dotnetEnv`, must print
 * the pinned version. Every .NET project pdd-kit builds itself (palcs's, the trust account's TrustMarkers, the il tool's
 * stock build) builds with this dotnet, `dotnetEnv` and that global.json. Throws, saying how to install the pinned SDK,
 * otherwise. A dotnet checked once isn't checked again.
 */
function dotnetSdk(env = process.env) {
    const pinned = join(dotnetSdkHome(env), process.platform === "win32" ? "dotnet.exe" : "dotnet");
    const onPath = programOnPath("dotnet", env);
    // What else picks the SDK a dotnet runs: a check under other values of these says nothing of this one.
    const key = JSON.stringify([pinned, onPath ?? null, ...["DOTNET_ROOT", "DOTNET_ROOT_X64", "DOTNET_ROOT_ARM64", "DOTNET_ROOT_X86", "DOTNET_MULTILEVEL_LOOKUP"].map(name => env[name] ?? null)]);
    const known = checked.get(key);
    if (known !== undefined)
        return known;
    const check = (async () => {
        const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-dotnet-sdk-"));
        try {
            const program = await pinnedDotnet(env, scratch) ?? dotnetProgram(env);
            await writeFile(join(scratch, "global.json"), sdkGlobalJson);
            const version = await run([program, "--version"], scratch, { ...env, ...dotnetEnv(program, env) });
            const reported = version.stdout.trim();
            if (version.code === 0 && reported === palcsSdkPin.version)
                return program;
            const said = version.code === 0 ? `runs SDK ${reported || "(nothing)"}` : `can't run it: ${(version.stdout + version.stderr).trim().split("\n").slice(-2).join(" ")}`;
            throw new Error(`pdd-kit's own .NET projects build with .NET SDK ${palcsSdkPin.version} exactly, and ${program}, under a global.json that pins it, ${said}: ${sdkInstallHint}.`);
        }
        finally {
            await rm(scratch, { recursive: true, force: true });
        }
    })();
    checked.set(key, check);
    check.catch(() => checked.delete(key));
    return check;
}
/** The SDK `dotnet --version` reports in `folder`, as the project there selects it by its own global.json; for the record. */
async function projectSdk(program, folder, env = process.env) {
    const version = await run([program, "--version"], folder, env);
    return version.code === 0 && version.stdout.trim() ? version.stdout.trim() : `unknown (dotnet --version exited ${version.code ?? "without starting"})`;
}
return { sdkInstallHint, dotnetSdkHome, dotnetEnv, dotnetProgram, pinnedDotnetProgram, dotnetSdk, projectSdk };
})();

// backends/pulse-csharp/trust.ts
const module_backends_pulse_csharp_trust = (() => {
/**
 * pulse-csharp's trust gate, which the prove command runs through `pdd-kit tool pulse-csharp trust` and CI through the
 * committed trust gate, after palcs has translated the C# (with `--print-ir`, its output kept as `palcs.ir` beside the
 * modules) and pal-csharp's F* has checked every module it wrote with `--report_assumes warn --message_format json`, each
 * module's messages kept beside it as `<module file>.messages`. Every fact it decides on comes from the tools' own output:
 * palcs's diagnostics, IR and modules, F*'s messages, and the C# compiler's own binding of the code, through the
 * compilation palcs itself makes (`Pal.Compiler.Frontend.Loader.Create` in the pinned pal-csharp, read by a small program
 * built against it, so an alias, a `global using`, a partial class, a Unicode escape or a string can't hide or fake an
 * attribute). The C# is read only to find a `// TRUSTED: <why>` comment at a line that output points to. It fails on
 *
 * - palcs's `[Admit]` (PALCS0900) and `Pal.Assume` (PALCS0902) warnings, whatever comment they have, any error it
 *   reports, and C# the compiler can't bind;
 * - a module F* wasn't run on or reported an error for, and any escape F* reports, 335 or 296;
 * - any line of the generated F* that `scanFStarSource` marks (`admit`, `assume`, `magic`, an option other than a solver
 *   limit, a solver override), the raw Pulse an `[IncludePulse]` or `[PulseBody]` brings in included;
 * - each of what pal-csharp's own source names as trust beyond those two (src/Pal.Annotations/Attributes.cs and
 *   doc/soundness-campaign.md, "Trust that must not be hidden", at the pinned commit) without its own TRUSTED comment:
 *   user-supplied Pulse (`[PulseBody]`, `[IncludePulse]`, `[IncludePulseFile]`, `[PulseType]`, and each
 *   `Pal.InlinePulse` palcs's IR shows, in code or a contract's string), the specification bindings (`[SpecBinding]`,
 *   `[SpecType]`, `[SpecOp]`, `[SpecCtor]`, `[SpecCase]`, `[RegionOp]`) and `[NonNull]`, which generates no null
 *   obligation; and a TRUSTED comment that sits on none of them. `[Plain]`, `[Wrapping]` and `Pal.Unreachable` aren't
 *   trust by that source: a plain class derives nothing (doc/translation.md R12.1), wrapping arithmetic is C#'s own
 *   (R22.14), and an unreachable point is a proof obligation (R27.48);
 * - C# the project's Release build compiles otherwise than palcs read it, as `dotnet msbuild` evaluates that build and
 *   the C# compiler reads both (see `markersProgram`), and `[Wrapping]` where that build checks overflow, since it
 *   throws where palcs takes the arithmetic to wrap.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { pathFrom, repositoryPath, shownPath } = module_workflows_lib_repository_paths;
const { escapeReport, readFStarMessages, scanFStarSource, tacticAdmit } = module_backends_fstar_kit_report;
const { childEnv, launchFile, notOnPath } = module_program_launch;
const { matchTrusted, readSourceText, verdict } = module_backends_trust_kit_sites;
const { dotnetEnv, dotnetProgram, dotnetSdk, projectSdk } = module_backends_pulse_csharp_dotnet;
const { sdkGlobalJson } = module_backends_pulse_csharp_setup;
/** The attributes whose every use is trust pal-csharp takes, each of which needs its TRUSTED comment. */
const trustedAttributes = ["PulseBody", "IncludePulse", "IncludePulseFile", "PulseType", "SpecBinding", "SpecType", "SpecOp", "SpecCtor", "SpecCase", "RegionOp", "NonNull"];
/** The file palcs's `--print-ir` output is kept in, beside the modules it wrote. */
const palcsIrFile = "palcs.ir";
/** palcs's build folder in a pal-csharp checkout, which holds the compiler, its annotations and the Roslyn it binds with. */
const palcsBin = (home) => join(home, "src", "Pal.Tool", "bin", "Debug", "net10.0");
/**
 * The program that reads, from the compilation palcs makes of the given files, every attribute the compiler binds to a
 * type in PalLang, each error the compilation has, and each attribute it can't bind: one JSON line apiece with its file
 * and line. Given the build's preprocessor symbols (PDD_KIT_BUILD_DEFINES, with PDD_KIT_BUILD_FILES, the files the build
 * compiles, PDD_KIT_BUILD_LANGVERSION, PDD_KIT_BUILD_USINGS, its global usings, and PDD_KIT_BUILD_NAME, what to call it),
 * it compiles the same files as the build does and prints a `drift` line for each member that isn't a [Spec] or a
 * [Lemma] and reads otherwise there: other tokens, a name bound to another symbol or an expression of another type, or
 * a call ghost in one (PalLang's, a [Spec], a [Lemma], or erased by [Conditional]) and not erased in the other, the C#
 * compiler's own reading of both; a member ghost in one and not the other; a member only the build has; one only palcs's
 * compilation has that isn't ghost or a trust marker; and an error the build has. A ghost member may be absent from the
 * build: what would call it there binds to nothing or to another member, which the bindings compared find.
 */
const markersProgram = `using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

var compilation = Pal.Compiler.Frontend.Loader.Create(args);
void Print(string kind, Location location, string name, string? message = null)
{
    var span = location.GetLineSpan();
    Console.WriteLine(JsonSerializer.Serialize(new { kind, file = span.Path, line = span.StartLinePosition.Line + 1, name, message }));
}
foreach (var error in compilation.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error)) Print("error", error.Location, error.GetMessage());
foreach (var tree in compilation.SyntaxTrees)
{
    var model = compilation.GetSemanticModel(tree);
    foreach (var attribute in tree.GetRoot().DescendantNodes().OfType<AttributeSyntax>())
    {
        var info = model.GetSymbolInfo(attribute);
        var type = (info.Symbol ?? info.CandidateSymbols.FirstOrDefault())?.ContainingType;
        if (type is null) Print("unbound", attribute.GetLocation(), attribute.Name.ToString());
        else if (type.ContainingNamespace?.ToDisplayString() == "PalLang") Print("attribute", attribute.GetLocation(), type.Name);
    }
}

var defines = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_DEFINES");
if (defines is null) return;
var buildName = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_NAME") ?? "the build";
string[] trustMarkers = [${trustedAttributes.map(name => `"${name}Attribute"`).join(", ")}];
var compiled = new HashSet<string>((Environment.GetEnvironmentVariable("PDD_KIT_BUILD_FILES") ?? "").Split('\\n', StringSplitOptions.RemoveEmptyEntries).Select(Path.GetFullPath));
var options = ((CSharpParseOptions)compilation.SyntaxTrees.First().Options).WithPreprocessorSymbols(defines.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
var langVersion = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_LANGVERSION");
if (!string.IsNullOrEmpty(langVersion) && LanguageVersionFacts.TryParse(langVersion, out var version)) options = options.WithLanguageVersion(version);
var pairs = compilation.SyntaxTrees.Select(tree => (Pal: tree, Build: compiled.Contains(Path.GetFullPath(tree.FilePath)) ? CSharpSyntaxTree.ParseText(tree.GetText(), options, tree.FilePath) : null)).ToList();
var build = compilation.RemoveAllSyntaxTrees().AddSyntaxTrees(pairs.Where(pair => pair.Build is not null).Select(pair => pair.Build!));
var usings = Environment.GetEnvironmentVariable("PDD_KIT_BUILD_USINGS") ?? "";
if (usings.Trim().Length > 0) build = build.AddSyntaxTrees(CSharpSyntaxTree.ParseText(usings, options, "PddKitGlobalUsings.g.cs"));
foreach (var error in build.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error)) Print("drift", error.Location, "", $"{buildName} doesn't compile it as palcs's compilation does: {error.GetMessage()}");

bool HasPalAttribute(ISymbol? symbol, params string[] names) => symbol is not null && symbol.GetAttributes().Any(a => a.AttributeClass?.ContainingNamespace?.ToDisplayString() == "PalLang" && names.Contains(a.AttributeClass.Name));
bool Ghost(ISymbol? symbol) => HasPalAttribute(symbol, "SpecAttribute", "LemmaAttribute");
var releaseSymbols = new HashSet<string>(options.PreprocessorSymbolNames);
List<string> Conditions(ISymbol? symbol) => symbol is IMethodSymbol method
    ? (method.ReducedFrom ?? method).OriginalDefinition.GetAttributes().Where(a => a.AttributeClass?.ToDisplayString() == "System.Diagnostics.ConditionalAttribute").Select(a => a.ConstructorArguments.FirstOrDefault().Value as string).OfType<string>().ToList()
    : [];
// Ghost: a [Spec] or a [Lemma], or a method whose every [Conditional] symbol the Release build leaves undefined, so it
// never runs there; the same rule on both sides, read against the Release build's symbols.
bool GhostMember(ISymbol? symbol, SyntaxTree? release)
{
    if (Ghost(symbol)) return true;
    var conditions = Conditions(symbol);
    return conditions.Count > 0 && conditions.All(c => release is null ? !releaseSymbols.Contains(c) : !Defined(release, c));
}
string Why(ISymbol? symbol) => symbol is null ? "absent"
    : HasPalAttribute(symbol, "LemmaAttribute") ? "a [Lemma]" : HasPalAttribute(symbol, "SpecAttribute") ? "a [Spec]"
    : Conditions(symbol).Count > 0 ? $"{string.Join(", ", Conditions(symbol).Select(c => $"[Conditional(\\"{c}\\")]"))}"
    : "ordinary code";
string Named(MemberDeclarationSyntax node, ISymbol? symbol) => symbol?.ToDisplayString() ?? node.Kind().ToString();
string Id(ISymbol? symbol) => symbol is null ? "" : $"{symbol.Kind}:{symbol.GetDocumentationCommentId() ?? symbol.ToDisplayString()}";
string Shown(ISymbol? symbol) => symbol is null ? "nothing" : symbol.ToDisplayString();
bool Header(SyntaxNode node, SyntaxNode root) => node == root || node is not MemberDeclarationSyntax;
List<SyntaxToken> Tokens(MemberDeclarationSyntax node) => (node is BaseTypeDeclarationSyntax ? node.DescendantTokens(child => Header(child, node)) : node.DescendantTokens()).ToList();
List<SyntaxNode> Nodes(MemberDeclarationSyntax node) => (node is BaseTypeDeclarationSyntax ? node.DescendantNodes(child => Header(child, node)).Where(child => child is not MemberDeclarationSyntax) : node.DescendantNodes()).ToList();
bool Defined(SyntaxTree tree, string name)
{
    var symbols = new HashSet<string>(tree.Options.PreprocessorSymbolNames);
    foreach (var directive in tree.GetRoot().DescendantNodes(descendIntoTrivia: true).OfType<DirectiveTriviaSyntax>().Where(d => d.IsActive))
    {
        if (directive is DefineDirectiveTriviaSyntax define) symbols.Add(define.Name.ValueText);
        else if (directive is UndefDirectiveTriviaSyntax undefine) symbols.Remove(undefine.Name.ValueText);
    }
    return symbols.Contains(name);
}
Dictionary<string, (MemberDeclarationSyntax Node, ISymbol? Symbol)> Members(SyntaxTree tree, SemanticModel model)
{
    var members = new Dictionary<string, (MemberDeclarationSyntax, ISymbol?)>();
    var seen = new Dictionary<string, int>();
    foreach (var node in tree.GetRoot().DescendantNodes().OfType<MemberDeclarationSyntax>())
    {
        if (node is BaseNamespaceDeclarationSyntax) continue;
        var symbol = node is BaseFieldDeclarationSyntax field ? field.Declaration.Variables.Select(v => model.GetDeclaredSymbol(v)).FirstOrDefault() : model.GetDeclaredSymbol(node);
        var id = symbol?.GetDocumentationCommentId() ?? node.Kind().ToString();
        var count = seen.GetValueOrDefault(id);
        seen[id] = count + 1;
        members[$"{id}#{count}"] = (node, symbol);
    }
    return members;
}
string Text(IEnumerable<SyntaxToken> tokens)
{
    var texts = tokens.Select(t => t.Text).ToList();
    return texts.Count == 0 ? "nothing" : texts.Count > 16 ? string.Join(" ", texts.Take(16)) + " …" : string.Join(" ", texts);
}
void Differs(List<SyntaxToken> pal, List<SyntaxToken> built, string name)
{
    var prefix = 0;
    while (prefix < pal.Count && prefix < built.Count && pal[prefix].Text == built[prefix].Text) prefix++;
    var suffix = 0;
    while (suffix < pal.Count - prefix && suffix < built.Count - prefix && pal[pal.Count - 1 - suffix].Text == built[built.Count - 1 - suffix].Text) suffix++;
    while (prefix > 0 && pal[prefix - 1].Text is not (";" or "{" or "}")) prefix--;
    int End(List<SyntaxToken> list)
    {
        var last = list.Count - suffix;
        while (last < list.Count && last > prefix && list[last - 1].Text is not (";" or "}")) last++;
        return last;
    }
    var palPart = pal.Skip(prefix).Take(End(pal) - prefix).ToList();
    var builtPart = built.Skip(prefix).Take(End(built) - prefix).ToList();
    var at = palPart.Count > 0 ? palPart[0] : prefix > 0 ? pal[prefix - 1] : pal.FirstOrDefault();
    Print("drift", at.GetLocation(), name, $"palcs reads \`{Text(palPart)}\` where {buildName} compiles \`{Text(builtPart)}\`");
}
void Bound(MemberDeclarationSyntax pal, SemanticModel palModel, MemberDeclarationSyntax built, SemanticModel buildModel, string name)
{
    var palNodes = Nodes(pal);
    var builtNodes = Nodes(built);
    for (var index = 0; index < palNodes.Count && index < builtNodes.Count; index++)
    {
        var (p, b) = (palNodes[index], builtNodes[index]);
        if (p.RawKind != b.RawKind) { Print("drift", p.GetLocation(), name, $"\`{p}\` parses as a {p.Kind()} in palcs's compilation and as a {b.Kind()} in {buildName}"); return; }
        var (ps, bs) = (palModel.GetSymbolInfo(p).Symbol, buildModel.GetSymbolInfo(b).Symbol);
        if (Id(ps) != Id(bs)) { Print("drift", p.GetLocation(), name, $"\`{p}\` is {Shown(ps)} in palcs's compilation and {Shown(bs)} in {buildName}"); return; }
        if (p is ExpressionSyntax)
        {
            var (pt, bt) = (palModel.GetTypeInfo(p), buildModel.GetTypeInfo(b));
            if (Id(pt.Type) != Id(bt.Type) || Id(pt.ConvertedType) != Id(bt.ConvertedType)) { Print("drift", p.GetLocation(), name, $"\`{p}\` is a {Shown(pt.ConvertedType)} in palcs's compilation and a {Shown(bt.ConvertedType)} in {buildName}"); return; }
        }
        if (p is InvocationExpressionSyntax && ps is IMethodSymbol method)
        {
            // A call is ghost in palcs's reading when its target is PalLang's, a [Spec], a [Lemma], or erased there by
            // [Conditional]; the Release build must erase it too, by [Conditional] on a symbol it leaves undefined (a
            // target it doesn't have counts as erased), and must not erase a call palcs reads as running.
            var target = (method.ReducedFrom ?? method).OriginalDefinition;
            var conditions = Conditions(target);
            var ghost = target.ContainingNamespace?.ToDisplayString() == "PalLang" || Ghost(target) || (conditions.Count > 0 && !conditions.Any(c => Defined(p.SyntaxTree, c)));
            var released = Conditions(bs);
            var erased = bs is null || (released.Count > 0 && !released.Any(c => Defined(b.SyntaxTree, c)));
            var shown = target.ContainingNamespace?.ToDisplayString() == "PalLang" ? "PalLang's" : Why(target);
            if (ghost && !erased) Print("drift", p.GetLocation(), name, $"the call to {target.ToDisplayString()}, {shown}, runs in {buildName} and not in palcs's compilation");
            else if (!ghost && erased) Print("drift", p.GetLocation(), name, $"the call to {target.ToDisplayString()}, {shown}, runs in palcs's compilation and not in {buildName}");
        }
    }
}
foreach (var (palTree, buildTree) in pairs)
{
    var palModel = compilation.GetSemanticModel(palTree);
    var palMembers = Members(palTree, palModel);
    var buildModel = buildTree is null ? null : build.GetSemanticModel(buildTree);
    var buildMembers = buildTree is null ? [] : Members(buildTree, buildModel!);
    foreach (var (key, (node, symbol)) in buildMembers)
    {
        if (!palMembers.TryGetValue(key, out var pal)) { Print("drift", node.GetLocation(), Named(node, symbol), $"{buildName} compiles it, and palcs's compilation has no such member"); continue; }
        // A member ghost in one and not the other runs where the proof took it for ghost, or the reverse.
        var (palGhost, builtGhost) = (GhostMember(pal.Symbol, buildTree), GhostMember(symbol, buildTree));
        if (palGhost != builtGhost) { Print("drift", node.GetLocation(), Named(pal.Node, pal.Symbol), $"it is {Why(pal.Symbol)} in palcs's compilation and {(builtGhost ? Why(symbol) : "ordinary code")} in {buildName}"); continue; }
        if (palGhost) continue;
        var (palTokens, builtTokens) = (Tokens(pal.Node), Tokens(node));
        if (!palTokens.Select(t => t.Text).SequenceEqual(builtTokens.Select(t => t.Text))) Differs(palTokens, builtTokens, Named(pal.Node, pal.Symbol));
        else Bound(pal.Node, palModel, node, buildModel!, Named(pal.Node, pal.Symbol));
    }
    foreach (var (key, (node, symbol)) in palMembers)
    {
        // A ghost member may be absent from the build: what would run it there names nothing, or names another member,
        // which the bindings compared above find.
        if (buildMembers.ContainsKey(key) || node is BaseTypeDeclarationSyntax || GhostMember(symbol, buildTree) || HasPalAttribute(symbol, trustMarkers)) continue;
        Print("drift", node.GetLocation(), Named(node, symbol), buildTree is null ? $"palcs's compilation has it, and {buildName} doesn't compile its file" : $"palcs's compilation has it, and {buildName} has no such member");
    }
}
`;
const escapeXml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;");
const runIn = (argv, cwd, env = {}) => new Promise(done => {
    const childEnvironment = childEnv({ ...process.env, ...env });
    const file = launchFile(argv[0], childEnvironment);
    if (file === undefined)
        return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
    const child = spawn(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on("close", code => done({ code, stdout, stderr }));
});
/** The project that compiles `file`: the one .csproj in the nearest folder above it that has one, up to `root`; or why there is none. */
async function projectOf(file, root) {
    for (let dir = dirname(file);; dir = dirname(dir)) {
        const projects = (await readdir(dir).catch(() => [])).filter(name => name.endsWith(".csproj"));
        if (projects.length === 1)
            return join(dir, projects[0]);
        if (projects.length > 1)
            throw new Error(`${dir} holds ${projects.length} projects, so which one compiles ${file} can't be told`);
        if (dir === root || dirname(dir) === dir)
            throw new Error(`no project above ${file} compiles it`);
    }
}
/**
 * The Release build of `project`, else of the project above the first of `files`, as `dotnet msbuild` evaluates it
 * (running the SDK's AddImplicitDefineConstants target for its implicit symbols), with the SDK the project's own
 * global.json selects, the one its real build uses; or why it can't be read. A build that compiles no file can't be read.
 */
async function releaseBuild(files, root, project) {
    let csproj;
    let dotnet;
    try {
        csproj = project === undefined ? await projectOf(resolve(root, files[0]), resolve(root)) : resolve(root, project);
        dotnet = dotnetProgram();
    }
    catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    const sdk = await projectSdk(dotnet, dirname(csproj));
    const evaluated = await runIn([dotnet, "msbuild", csproj, "-t:AddImplicitDefineConstants", "-getProperty:DefineConstants", "-getProperty:CheckForOverflowUnderflow", "-getProperty:LangVersion", "-getItem:Compile", "-getItem:Using", "-p:Configuration=Release", "-nologo"], dirname(csproj));
    if (evaluated.code !== 0)
        return `dotnet msbuild can't evaluate the Release build of ${csproj}: ${(evaluated.stdout + evaluated.stderr).trim().split("\n").slice(-3).join(" ")}`;
    try {
        const value = JSON.parse(evaluated.stdout);
        const usings = (value.Items?.Using ?? []).map(item => `global using ${item.Static === "true" ? "static " : ""}${item.Alias ? `${item.Alias} = ` : ""}global::${item.Identity};`);
        const compiled = (value.Items?.Compile ?? []).map(item => item.FullPath ?? resolve(dirname(csproj), item.Identity ?? "")).filter(file => !file.split(sep).some(part => part === "obj" || part === "bin"));
        if (!compiled.length)
            return `dotnet msbuild evaluates the Release build of ${csproj} with no Compile item outside obj and bin (.NET SDK ${sdk})`;
        return {
            project: csproj,
            name: `the Release build of ${relative(resolve(root), csproj).split(sep).join("/")}`,
            defines: value.Properties?.DefineConstants ?? "",
            langVersion: value.Properties?.LangVersion ?? "",
            checksOverflow: (value.Properties?.CheckForOverflowUnderflow ?? "").toLowerCase() === "true",
            files: compiled,
            usings: usings.join("\n"),
            sdk,
        };
    }
    catch (error) {
        return `dotnet msbuild printed no Release build of ${csproj}: ${error instanceof Error ? error.message : String(error)}`;
    }
}
/**
 * The PalLang attributes of `files` as the compiler binds them in palcs's own compilation, and with `build`, how each
 * member drifts from what that build compiles, by the program built once per pal-csharp checkout and program into that
 * checkout's obj folder, which its git ignores; or why they can't be read. The program runs the checkout's own compiler
 * anyway, so keeping it there trusts nothing beyond the checkout, unlike the temporary folder, where other users can
 * write. Since the checkout can sit inside the user's repository, the build reads none of that repository's .NET
 * settings: its own global.json pins the .NET SDK pdd-kit pins, with no roll-forward, and no Directory.Build,
 * Directory.Packages, .editorconfig or .globalconfig file or MSBuild response file above its folder is read. NuGet's
 * configuration still applies, though the program has no package to restore. The folder is named by everything the
 * build is made from, so a program built otherwise is never run.
 */
async function boundMarkers(home, files, cwd, build) {
    const bin = palcsBin(home);
    const csproj = [
        "<Project Sdk=\"Microsoft.NET.Sdk\">",
        "  <PropertyGroup>",
        "    <TargetFramework>net10.0</TargetFramework>",
        "    <OutputType>Exe</OutputType>",
        "    <AssemblyName>TrustMarkers</AssemblyName>",
        "    <Nullable>enable</Nullable>",
        "    <ImplicitUsings>enable</ImplicitUsings>",
        "    <ImportDirectoryBuildProps>false</ImportDirectoryBuildProps>",
        "    <ImportDirectoryBuildTargets>false</ImportDirectoryBuildTargets>",
        "  </PropertyGroup>",
        "  <ItemGroup>",
        ...["Pal.Compiler", "Pal.Annotations", "Microsoft.CodeAnalysis", "Microsoft.CodeAnalysis.CSharp"].map(name => `    <Reference Include="${name}"><HintPath>${escapeXml(join(bin, `${name}.dll`))}</HintPath></Reference>`),
        "  </ItemGroup>",
        "</Project>",
        "",
    ].join("\n");
    const globalJson = sdkGlobalJson;
    const options = ["-c", "Release", "-nologo", "-noAutoResponse",
        ...["ImportDirectoryBuildProps", "ImportDirectoryBuildTargets", "ImportDirectoryPackagesProps", "DiscoverEditorConfigFiles", "DiscoverGlobalAnalyzerConfigFiles"].map(name => `-p:${name}=false`)];
    const recipe = createHash("sha256").update([markersProgram, csproj, globalJson, ...options].join("\n")).digest("hex").slice(0, 16);
    const project = join(home, "obj", `pdd-kit-trust-markers-${recipe}`);
    const program = join(project, "bin", "TrustMarkers.dll");
    let dotnet;
    try {
        dotnet = await dotnetSdk();
    }
    catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    if (!existsSync(program)) {
        await mkdir(project, { recursive: true });
        await writeFile(join(project, "TrustMarkers.csproj"), csproj);
        await writeFile(join(project, "Program.cs"), markersProgram);
        await writeFile(join(project, "global.json"), globalJson);
        const built = await runIn([dotnet, "build", join(project, "TrustMarkers.csproj"), "-o", join(project, "bin"), ...options], project, dotnetEnv(dotnet));
        if (built.code !== 0)
            return `the program that reads palcs's compilation doesn't build against ${bin}: ${(built.stdout + built.stderr).trim().split("\n").slice(-5).join(" ")}`;
    }
    const read = await runIn([dotnet, program, ...files], cwd, build === undefined ? dotnetEnv(dotnet) : {
        ...dotnetEnv(dotnet),
        PDD_KIT_BUILD_DEFINES: build.defines, PDD_KIT_BUILD_FILES: build.files.join("\n"), PDD_KIT_BUILD_LANGVERSION: build.langVersion, PDD_KIT_BUILD_USINGS: build.usings, PDD_KIT_BUILD_NAME: build.name,
    });
    if (read.code !== 0)
        return `the program that reads palcs's compilation exited ${read.code ?? "without starting"}: ${read.stderr.trim().split("\n").slice(-3).join(" ")}`;
    const markers = [];
    for (const line of read.stdout.split("\n").filter(Boolean)) {
        try {
            const value = JSON.parse(line);
            markers.push({ ...value, file: resolve(cwd, value.file) });
        }
        catch {
            return `the program that reads palcs's compilation printed a line that isn't JSON: ${line.slice(0, 200)}`;
        }
    }
    return markers;
}
/** Each `Pal.InlinePulse` palcs's IR shows, by the file and line palcs gives it, once each. */
function irInlinePulses(ir, cwd) {
    const found = new Map();
    for (const match of ir.matchAll(/IrInlinePulse \{ Loc = (.+?)\((\d+),(\d+)\)/g))
        found.set(`${match[1]}\0${match[2]}\0${match[3]}`, { file: resolve(cwd, match[1]), line: Number(match[2]) });
    return [...found.values()];
}
/** The trust account of one palcs run, as lines ending with the verdict, and whether it holds. */
async function palcsTrust(options) {
    const root = resolve(options.root);
    const out = resolve(root, options.out);
    const show = (path) => shownPath(root, path);
    /** One key for every spelling of a file the tools and the build report (a link, a Windows 8.3 short name): its repository path. */
    const key = (path) => repositoryPath(root, path) ?? resolve(path);
    const lines = [];
    let problems = 0;
    const fail = (line) => { problems++; lines.push(line); };
    const diagnostics = await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined);
    if (diagnostics === undefined)
        fail(`PALCS      ${show(out)}/diagnostics.json is missing`);
    else {
        let entries = [];
        try {
            entries = JSON.parse(diagnostics);
            if (!Array.isArray(entries))
                throw new Error("not a list");
        }
        catch (error) {
            fail(`PALCS      diagnostics.json isn't a list of diagnostics: ${error instanceof Error ? error.message : String(error)}`);
        }
        for (const entry of entries) {
            const at = `${show(resolve(root, entry.file ?? ""))}:${(entry.range?.start?.line ?? -1) + 1}`;
            if (entry.code === "PALCS0900" || entry.code === "PALCS0902")
                fail(`ASSUMPTION ${entry.code} ${at}  ${entry.message ?? ""}  (an [Admit] or a Pal.Assume is never trusted, whatever comment it has: prove it instead)`);
            else if (entry.severity === "error")
                fail(`PALCS      ${entry.code ?? "?"} ${at}  ${entry.message ?? ""}`);
        }
    }
    const modules = (await readdir(out).catch(() => [])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
    for (const name of modules) {
        const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
        if (messages === undefined)
            fail(`F*         ${name}: F* wasn't run on it, or its messages weren't kept in ${name}.messages`);
        else {
            const read = readFStarMessages(messages);
            for (const line of read.unreadable)
                fail(`F*         ${name}: a line F* printed that pdd-kit can't read: ${line.slice(0, 200)}`);
            // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
            if (read.errorsReported > 0 && !read.messages.some(message => message.level === "Error"))
                fail(`F*         ${name}: F* says it reported ${read.errorsReported} error(s), and none of them is in its messages`);
            for (const message of read.messages) {
                const at = `${basename(message.file ?? name)}:${message.line}`;
                if (message.level === "Error")
                    fail(`F*         ERROR ${message.number} ${at}: ${message.text.slice(0, 300)}`);
                else if (message.number === escapeReport || message.number === tacticAdmit)
                    fail(`ESCAPE     F* reports ${message.number}, ${at}: ${message.text.slice(0, 300)}`);
            }
        }
        for (const marker of scanFStarSource(await readFile(join(out, name), "utf8")))
            fail(`ESCAPE     generated ${name}:${marker.line}: ${marker.marker}: ${marker.text}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
    }
    const files = options.files.map(file => resolve(root, file));
    const sources = new Map();
    for (const path of files) {
        const text = await readFile(path, "utf8").catch(() => undefined);
        if (text === undefined)
            fail(`PROBLEM    ${show(path)} can't be read`);
        else
            sources.set(key(path), readSourceText(path, text, "csharp"));
    }
    const sites = [];
    const place = (label, file, line) => {
        const source = sources.get(key(file));
        return source === undefined ? { label: `${label}, which the tools place outside the files given (${show(file)}:${line})`, anchors: [] } : { label, source, anchors: [line] };
    };
    // What the build that ships compiles, which palcs's compilation must match member for member.
    const build = options.build ?? await releaseBuild(files, root, options.project);
    if (typeof build === "string")
        fail(`DRIFT      ${build}, so what palcs proved can't be compared with what the build compiles`);
    else {
        lines.push(`compared   ${files.map(show).join(" ")}  as palcs reads them and as ${build.name} compiles them, with .NET SDK ${build.sdk} as the project's own global.json selects`);
        // As written, as the compiler helper matches the Release build's trees to palcs's: a file the build reaches by another
        // spelling (through a link) is refused, never taken for the file palcs read, which the helper doesn't compare it with.
        if (options.project !== undefined)
            for (const file of build.files.filter(entry => !files.includes(entry)))
                fail(`DRIFT      ${pathFrom(root, file)}  ${build.name} compiles it, and palcs translated it with none of the project's other files`);
    }
    const markers = options.markers ?? await boundMarkers(options.palcs, files, root, typeof build === "string" ? undefined : build);
    if (typeof markers === "string")
        fail(`PROBLEM    ${markers}`);
    else {
        for (const marker of markers) {
            if (marker.kind === "error")
                fail(`C#         ${show(marker.file)}:${marker.line}  the compiler can't compile it as palcs does: ${marker.name}`);
            else if (marker.kind === "unbound")
                fail(`C#         ${show(marker.file)}:${marker.line}  the compiler binds the attribute [${marker.name}] to nothing, so what it is can't be read`);
            else if (marker.kind === "drift")
                fail(`DRIFT      ${show(marker.file)}:${marker.line}  ${marker.name ? `${marker.name}: ` : ""}${marker.message ?? ""}`);
            else {
                const name = marker.name.replace(/Attribute$/, "");
                if (trustedAttributes.includes(name))
                    sites.push(place(`[${name}], which pal-csharp takes on trust`, marker.file, marker.line));
                if (name === "Wrapping" && typeof build !== "string" && build.checksOverflow)
                    fail(`OVERFLOW   ${show(marker.file)}:${marker.line}  [Wrapping] has palcs take this arithmetic as two's complement, but ${build.name} checks overflow (CheckForOverflowUnderflow), where it throws`);
            }
        }
    }
    const ir = await readFile(join(out, palcsIrFile), "utf8").catch(() => undefined);
    if (ir === undefined)
        fail(`PALCS      ${show(out)}/${palcsIrFile} is missing: the IR \`palcs --print-ir\` prints, which shows each Pal.InlinePulse, wasn't kept`);
    else
        for (const inline of irInlinePulses(ir, root))
            sites.push(place("Pal.InlinePulse, raw Pulse pal-csharp takes as written", inline.file, inline.line));
    const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
    lines.push(...trust.lines);
    problems += trust.problems;
    lines.push(verdict(problems));
    return { text: lines.join("\n"), ok: problems === 0 };
}
/**
 * The C# files the project `csproj` compiles with PAL defined, as MSBuild itself evaluates its Compile items, when the
 * project references pal-csharp's annotations (a Reference, ProjectReference or PackageReference naming
 * Pal.Annotations); none when it doesn't. CI translates each such project's files with palcs, as one compilation.
 */
async function csharpProjectFiles(csproj, cwd) {
    let dotnet;
    try {
        dotnet = dotnetProgram();
    }
    catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    const project = resolve(cwd, csproj);
    // From the project's own folder, as releaseBuild evaluates it: the SDK its own global.json selects.
    const evaluated = await runIn([dotnet, "msbuild", project, "-getItem:Compile", "-getItem:Reference", "-getItem:ProjectReference", "-getItem:PackageReference", "-p:DefineConstants=PAL", "-nologo"], dirname(project));
    if (evaluated.code !== 0)
        return `dotnet msbuild can't evaluate ${csproj}: ${(evaluated.stdout + evaluated.stderr).trim().split("\n").slice(-3).join(" ")}`;
    try {
        const items = JSON.parse(evaluated.stdout).Items ?? {};
        const references = [...items.Reference ?? [], ...items.ProjectReference ?? [], ...items.PackageReference ?? []];
        if (!references.some(item => /Pal\.Annotations/i.test(`${item.Identity ?? ""} ${item.HintPath ?? ""}`)))
            return [];
        const compiled = (items.Compile ?? []).map(item => item.FullPath ?? resolve(dirname(project), item.Identity ?? "")).filter(file => !file.split(sep).some(part => part === "obj" || part === "bin"));
        if (!compiled.length)
            return `dotnet msbuild evaluates ${csproj}, which references pal-csharp's annotations, with no Compile item outside obj and bin`;
        return compiled;
    }
    catch (error) {
        return `dotnet msbuild printed no items for ${csproj}: ${error instanceof Error ? error.message : String(error)}`;
    }
}
return { trustedAttributes, palcsIrFile, palcsBin, releaseBuild, boundMarkers, irInlinePulses, palcsTrust, csharpProjectFiles };
})();

// backends/trust-kit/main.ts
const module_backends_trust_kit_main = (() => {
/**
 * The trust gates of the LemmaScript, pulse-c and pulse-csharp backends behind one command line, which `pdd-kit tool
 * <backend> trust` runs for the prove command and the committed `.github/pdd-kit/trust-gate.mjs` runs in CI, so both
 * decide alike. It imports only Node's own modules and pdd-kit modules that do.
 *
 *   lemmascript [--audit <PddKitAudit.lean>] <file.ts>...
 *   pulse-c [--whole] --run <out> <file.c>... [--spec <pal_specs.h> [--spec-out <out>]]... [--run <out> ...]...
 *   pulse-csharp --out <out> --palcs <pal-csharp checkout> [--project <project.csproj>] <file.cs>...
 *   pulse-csharp-files <project.csproj>   the C# files a project that references Pal.Annotations compiles, one a line
 *
 * Paths are relative to the current folder, and `--root <dir>` names the repository (the git top level, else the
 * current folder). pulse-c's TRUSTED comments are checked for strays in the C files it is given, and with `--whole`, as
 * CI runs it over every file, in the headers too. It prints the account and returns 0 when it ends with `trust account:
 * justified`, 1 when it doesn't, and 2 on a mistake in its arguments. `--help` or `-h`, alone or right after the
 * backend, prints how to call it, for that backend or for every one, and returns 0; anywhere else it is a mistake.
 */
const { lemmascriptTrust } = module_backends_lemmascript_trust;
const { programOnPath } = module_backends_path_program;
const { palTrust } = module_backends_pulse_c_trust;
const { csharpProjectFiles, palcsTrust } = module_backends_pulse_csharp_trust;
/** How the gate is called for each backend it runs; each also takes --root <dir>, the repository, by default git's top level. */
const trustGateUsages = {
    "lemmascript": "node .github/pdd-kit/trust-gate.mjs lemmascript [--root <dir>] [--audit <PddKitAudit.lean>] <file.ts>...",
    "pulse-c": "node .github/pdd-kit/trust-gate.mjs pulse-c [--root <dir>] [--whole] --run <out> <file.c>... [--spec <pal_specs.h> [--spec-out <out>]]... [--run <out> ...]...",
    "pulse-csharp": "node .github/pdd-kit/trust-gate.mjs pulse-csharp [--root <dir>] --out <out> --palcs <pal-csharp checkout> [--project <project.csproj>] <file.cs>...",
    "pulse-csharp-files": "node .github/pdd-kit/trust-gate.mjs pulse-csharp-files <project.csproj>",
};
/** The usage of the gate for `backend`, or of every backend when it names none the gate runs. */
const usageOf = (backend) => {
    const lines = backend !== undefined && Object.hasOwn(trustGateUsages, backend) ? [trustGateUsages[backend]] : Object.values(trustGateUsages);
    return `usage: ${lines.join("\n       ")}`;
};
/** A call the gate can't read: what is wrong with it, said first, then how to call the gate for `backend`; exit 2. */
const refused = (backend, why) => ({ text: `${why}\n${usageOf(backend)}`, exitCode: 2 });
/** The repository the current folder is in: git's top level, asked of the git PATH's absolute folders name, else the current folder. */
function repositoryRoot() {
    const git = programOnPath("git");
    const top = git === undefined ? undefined : spawnSync(git, ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
    return top?.status === 0 && top.stdout.trim() ? top.stdout.trim() : process.cwd();
}
/** Runs the gate `args` name, `auditProgram` being PddKitAudit.lean unless `--audit` names another, and gives back what to print and the exit code. */
async function trustGate(args, auditProgram) {
    const [backend, ...rest] = args;
    // Help is a call of its own: alone, or right after the backend. A gate's 0 means it checked, so a help word anywhere
    // else, an option's value or a file, makes the call a mistake rather than a pass.
    const isHelp = (word) => word === "--help" || word === "-h";
    const known = backend !== undefined && Object.hasOwn(trustGateUsages, backend);
    if (args.length === 1 && isHelp(backend))
        return { text: usageOf(undefined), exitCode: 0 };
    if (args.length === 2 && known && isHelp(args[1]))
        return { text: usageOf(backend), exitCode: 0 };
    const help = args.find(isHelp);
    if (help !== undefined)
        return refused(known ? backend : undefined, known || isHelp(backend) ? `${help} asks for the usage alone: give it by itself, or right after the backend, never in a call that checks something.` : `trust-gate has no backend ${backend}.`);
    const words = [...rest];
    let root;
    const at = words.indexOf("--root");
    if (at >= 0) {
        root = words[at + 1];
        words.splice(at, 2);
        if (root === undefined)
            return refused(backend, "--root needs the repository's folder.");
    }
    const top = resolve(root ?? repositoryRoot());
    if (backend === "lemmascript") {
        const audit = words.indexOf("--audit");
        const program = audit >= 0 ? words[audit + 1] : auditProgram;
        if (audit >= 0)
            words.splice(audit, 2);
        if (program === undefined)
            return refused(backend, "--audit needs the audit program, PddKitAudit.lean.");
        const option = words.find(word => word.startsWith("--"));
        if (option !== undefined)
            return refused(backend, `trust-gate lemmascript has no option ${option}.`);
        if (!words.length)
            return refused(backend, "trust-gate lemmascript needs the .ts files to check.");
        const result = await lemmascriptTrust({ files: words.map(file => resolve(file)), root: top, auditProgram: resolve(program) });
        return { text: result.text, exitCode: result.ok ? 0 : 1 };
    }
    if (backend === "pulse-c") {
        const runs = [];
        // A file as PAL makes it absolute: on Windows the full path, as GetFullPathName gives it, which folds `..` and reads a
        // drive-relative path; elsewhere the current folder, with one separator after it even at the root, and the word as
        // given, `..` kept, for the gate compares it with the compilation database as PAL does.
        const here = process.cwd().endsWith(sep) ? process.cwd() : `${process.cwd()}${sep}`;
        const given = (word) => sep === "\\" ? resolve(word) : isAbsolute(word) ? word : `${here}${word}`;
        let whole = false;
        for (let index = 0; index < words.length; index++) {
            const word = words[index];
            if (word === "--whole")
                whole = true;
            else if (word === "--run" && words[index + 1] !== undefined)
                runs.push({ files: [], specs: [], out: resolve(words[++index]) });
            else if (word === "--spec" && words[index + 1] !== undefined && runs.length)
                runs.at(-1).specs.push({ file: resolve(words[++index]) });
            else if (word === "--spec-out" && words[index + 1] !== undefined && runs.at(-1)?.specs.length)
                runs.at(-1).specs.at(-1).out = resolve(words[++index]);
            else if (!word.startsWith("--") && runs.length)
                runs.at(-1).files.push(given(word));
            else if (!runs.length && !word.startsWith("--"))
                return refused(backend, `trust-gate pulse-c reads ${word} only after a --run <out>, which names the folder PAL writes that run's modules into.`);
            else
                return refused(backend, ["--run", "--spec", "--spec-out"].includes(word) ? `${word} needs a value${word === "--run" ? "" : " after a --run with its files"}.` : `trust-gate pulse-c has no option ${word}.`);
        }
        if (!runs.length)
            return refused(backend, "trust-gate pulse-c needs a --run <out> and the .c files of that run.");
        if (runs.some(run => !run.files.length))
            return refused(backend, `--run ${runs.find(run => !run.files.length).out} needs the .c files PAL translates in that run.`);
        const owned = new Set(runs.flatMap(run => run.files.map(file => resolve(file))));
        const result = await palTrust({ runs: runs, root: top, ...whole ? {} : { owned: (path) => owned.has(path) } });
        return { text: result.text, exitCode: result.ok ? 0 : 1 };
    }
    if (backend === "pulse-csharp") {
        const option = (name) => {
            const at = words.indexOf(name);
            if (at < 0)
                return undefined;
            const value = words[at + 1];
            words.splice(at, 2);
            return value ?? "";
        };
        const dir = option("--out");
        const palcs = option("--palcs");
        const project = option("--project");
        const unknown = words.find(word => word.startsWith("--"));
        if (unknown !== undefined)
            return refused(backend, `trust-gate pulse-csharp has no option ${unknown}.`);
        if (!dir || !palcs || project === "")
            return refused(backend, `trust-gate pulse-csharp needs ${[...!dir ? ["--out <out>"] : [], ...!palcs ? ["--palcs <pal-csharp checkout>"] : [], ...project === "" ? ["the value of --project"] : []].join(" and ")}.`);
        if (!words.length)
            return refused(backend, "trust-gate pulse-csharp needs the .cs files to check.");
        const result = await palcsTrust({ files: words.map(file => resolve(file)), out: resolve(dir), palcs: resolve(palcs), root: top, ...project === undefined ? {} : { project: resolve(project) } });
        return { text: result.text, exitCode: result.ok ? 0 : 1 };
    }
    if (backend === "pulse-csharp-files") {
        if (words.length !== 1)
            return refused(backend, "trust-gate pulse-csharp-files needs one project file, <project.csproj>.");
        const files = await csharpProjectFiles(words[0], process.cwd());
        return typeof files === "string" ? { text: files, exitCode: 1 } : { text: files.join("\n"), exitCode: 0 };
    }
    return refused(undefined, backend === undefined ? "trust-gate needs the backend to check first." : `trust-gate has no backend ${backend}.`);
}
return { trustGateUsages, trustGate };
})();

const trustGateModule = module_backends_trust_kit_main;
