// The trust gate of this project's proofs in place, for lemmascript, verus, checked the way
// `pdd-kit tool <backend> trust` checks them: every assumption the tool's own output shows (lsc's externs and Lean's
// axioms; the assumptions in Verus's account of each crate) carries its own `// TRUSTED: <why>` comment directly above
// it, no TRUSTED comment sits on nothing, and an assume or an admit fails whatever comment it has. For Verus it also
// expands each crate as the build and as the verifier compiles it and fails on any difference, and it verifies each
// proof-oriented test and requires each refuted one to fail. It needs Node.js 18 or later; for Verus, cargo and Verus
// 0.2026.11.29.f823b28, the verus on PATH or, when PATH has none, the release in pdd-kit's tools folder, which it finds
// itself (it stops when that Verus is another release); for LemmaScript, lsc and lake on PATH and PddKitAudit.lean
// beside it. `pdd-kit tool <backend> trust-gate` wrote it from the code of `pdd-kit tool <backend> trust`, so both
// decide alike; it adds its backend to the ones this file serves, and writes it again for a newer pdd-kit or Verus.
//
//   node .github/pdd-kit/trust-gate.mjs lemmascript [--root <dir>] [--audit <PddKitAudit.lean>] <file.ts>...
//   node .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]
//   node .github/pdd-kit/trust-gate.mjs --help
//
// It exits 0 only when the account is justified, 1 when it isn't or can't be read, and 2 on a backend it doesn't serve
// or a mistake in its arguments. --help alone, or right after a backend, prints how to call it and exits 0.
// pdd-kit trust gate for: lemmascript, verus
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, constants, existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { access, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, extname, isAbsolute, join, posix, relative, resolve, sep, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import * as node_child_process from "node:child_process";
import * as node_crypto from "node:crypto";
import * as node_fs from "node:fs";
import * as node_fs_promises from "node:fs/promises";
import * as node_os from "node:os";
import * as node_path from "node:path";

const kitGate = await (async () => {
// backends/lean-kit/audit-rules.ts
const module_backends_lean_kit_audit_rules = (() => {
/**
 * The rules pdd-kit reads the Lean audit program's records by, and judges each audited constant by, as functions of
 * plain values. The caller parses each line as JSON and passes in what it found: an object's own keys, the JSON shape of
 * each value (`null`, `boolean`, `integer`, `number`, `string`, `strings` for an array of strings only, `array` or
 * `object`), and the text of each string value.
 */
/** Whether `axiom` is one of Lean's three standard axioms. */
function isStandardAxiom(axiom) {
    //@ ensures \result <==> (axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound")
    return axiom === "propext" || axiom === "Classical.choice" || axiom === "Quot.sound";
}
/** Whether `axiom` is one a proof brings in when it trusts compiled evaluation, as `native_decide` and `Lean.ofReduceBool` do. */
function isNativeAxiom(axiom) {
    //@ ensures \result <==> (axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0)
    return axiom === "Lean.ofReduceBool" || axiom === "Lean.ofReduceNat" || axiom === "Lean.trustCompiler" || axiom.indexOf("native_decide") >= 0;
}
/** Whether the trust gate lets a proof rest on `axiom`, given the axioms lsc wrote for the externs it assumes. */
function isAllowedAxiom(axiom, externAxioms) {
    // The trust gate lets a proof rest on an axiom only when it is one of Lean's three standard axioms or one lsc wrote for an extern, and never on sorryAx or a native-code axiom
    //@ ensures \result <==> (isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom)))
    return isStandardAxiom(axiom) || (externAxioms.includes(axiom) && axiom !== "sorryAx" && !isNativeAxiom(axiom));
}
/**
 * Whether the trust gate accepts an audited constant: its axioms, its kind, whether it is an axiom lsc wrote for an
 * extern, and whether it carries `@[extern]` or `@[implemented_by]`.
 */
function passesGate(axioms, externAxioms, kind, externAxiom, extern, implementedBy) {
    //@ type i nat
    // The trust gate accepts a constant only when every axiom it rests on is allowed, it is no axiom lsc didn't write, and it carries no @[extern] or @[implemented_by]
    //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isAllowedAxiom(axioms[k], externAxioms)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy)
    let passes = !(kind === "axiom" && !externAxiom) && !extern && !implementedBy;
    let i = 0;
    while (i < axioms.length) {
        //@ invariant i <= axioms.length
        //@ invariant passes <==> (forall(k: nat, k < i ==> isAllowedAxiom(axioms[k], externAxioms)) && !(kind === "axiom" && !externAxiom) && !extern && !implementedBy)
        //@ decreases axioms.length - i
        if (!isAllowedAxiom(axioms[i], externAxioms))
            passes = false;
        i = i + 1;
    }
    return passes;
}
/**
 * Whether the axiom report leaves an audited constant unmarked: its axioms, its kind, whether its declaration is in the
 * source, and whether it carries `@[extern]` or `@[implemented_by]`.
 */
function isUnmarked(axioms, kind, declared, extern, implementedBy) {
    //@ type i nat
    // The axiom report leaves a constant unmarked only when it rests on standard axioms alone, declares no axiom or opaque, and carries no @[extern] or @[implemented_by]
    //@ ensures \result <==> (forall(k: nat, k < axioms.length ==> isStandardAxiom(axioms[k])) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy)
    let unmarked = !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy;
    let i = 0;
    while (i < axioms.length) {
        //@ invariant i <= axioms.length
        //@ invariant unmarked <==> (forall(k: nat, k < i ==> isStandardAxiom(axioms[k])) && !(declared && (kind === "axiom" || kind === "opaque")) && !extern && !implementedBy)
        //@ decreases axioms.length - i
        if (!isStandardAxiom(axioms[i]))
            unmarked = false;
        i = i + 1;
    }
    return unmarked;
}
/** Whether `kind` is one of the kinds of constant the audit prints. */
function isAuditKind(kind) {
    //@ ensures \result <==> (kind === "theorem" || kind === "def" || kind === "axiom" || kind === "opaque" || kind === "inductive" || kind === "constructor" || kind === "recursor" || kind === "quot")
    return kind === "theorem" || kind === "def" || kind === "axiom" || kind === "opaque" || kind === "inductive" || kind === "constructor" || kind === "recursor" || kind === "quot";
}
/** Whether a value of JSON shape `shape`, and text `text` when it is a string, is one the audit prints for `field`. */
function fieldFits(field, shape, text) {
    //@ ensures \result <==> (((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0) || (field === "kind" && shape === "string" && isAuditKind(text)) || ((field === "declared" || field === "extern") && shape === "boolean") || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings") || (field === "type" && shape === "string") || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string")))
    return ((field === "name" || field === "user_name" || field === "module") && shape === "string" && text.length > 0)
        || (field === "kind" && shape === "string" && isAuditKind(text))
        || ((field === "declared" || field === "extern") && shape === "boolean")
        || ((field === "levels" || field === "type_uses" || field === "value_uses" || field === "axioms") && shape === "strings")
        || (field === "type" && shape === "string")
        || ((field === "value" || field === "implemented_by") && (shape === "null" || shape === "string"));
}
/** Whether an object with own keys `keys`, value shapes `shapes` and texts `texts` is exactly one audit record. */
function isAuditRecord(keys, shapes, texts) {
    //@ type i nat
    //@ requires keys.length === shapes.length && keys.length === texts.length
    // The audit reader takes a line as a constant only when it has exactly the audit's thirteen fields, each with the shape the audit prints it in
    //@ ensures \result <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
    let fits = keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind")
        && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses")
        && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms");
    let i = 0;
    while (i < keys.length) {
        //@ invariant i <= keys.length
        //@ invariant fits <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < i ==> fieldFits(keys[k], shapes[k], texts[k])))
        //@ decreases keys.length - i
        if (!fieldFits(keys[i], shapes[i], texts[i]))
            fits = false;
        i = i + 1;
    }
    return fits;
}
/** Whether a `states` object with own keys `keys`, value shapes `shapes` and texts `texts` names exactly a theorem and the def it states. */
function isStatesPair(keys, shapes, texts) {
    //@ requires keys.length === shapes.length && keys.length === texts.length
    //@ ensures \result <==> (keys.length === 2 && keys.includes("theorem") && keys.includes("def") && shapes[0] === "string" && shapes[1] === "string" && texts[0].length > 0 && texts[1].length > 0)
    return keys.length === 2 && keys.includes("theorem") && keys.includes("def") && shapes[0] === "string" && shapes[1] === "string"
        && texts[0].length > 0 && texts[1].length > 0;
}
/**
 * The name of the theorem in a `states` pair the caller has already checked with isStatesPair: the text of its
 * `theorem` key, its first key or its second. It validates nothing; anything but two keys and two texts gives "".
 */
function statedTheorem(keys, texts) {
    //@ ensures \result === (keys.length === 2 && texts.length === 2 ? (keys[0] === "theorem" ? texts[0] : texts[1]) : "")
    if (keys.length !== 2 || texts.length !== 2)
        return "";
    return keys[0] === "theorem" ? texts[0] : texts[1];
}
/**
 * What one line of the audit's output is, from its object's own keys, value shapes and texts, and for a `states` line
 * those of its `states` object: `module`, `count` (the closing count, unless one was read before), `states` (unless
 * `stated`: the reader already holds a pair for the theorem it names), `constant`, or `problem`.
 */
function auditLineKind(keys, shapes, texts, pairKeys, pairShapes, pairTexts, counted, stated) {
    //@ requires keys.length === shapes.length && keys.length === texts.length && pairKeys.length === pairShapes.length && pairKeys.length === pairTexts.length
    //@ ensures \result === "module" <==> (keys.length === 1 && keys[0] === "module" && shapes[0] === "string")
    //@ ensures \result === "count" <==> (keys.length === 1 && keys[0] === "constants" && shapes[0] === "integer" && !counted)
    //@ ensures \result === "states" <==> (keys.length === 1 && keys[0] === "states" && isStatesPair(pairKeys, pairShapes, pairTexts) && !stated)
    //@ ensures \result === "constant" <==> (keys.length === 13 && keys.includes("name") && keys.includes("user_name") && keys.includes("module") && keys.includes("kind") && keys.includes("declared") && keys.includes("levels") && keys.includes("type") && keys.includes("value") && keys.includes("type_uses") && keys.includes("value_uses") && keys.includes("extern") && keys.includes("implemented_by") && keys.includes("axioms") && forall(k: nat, k < keys.length ==> fieldFits(keys[k], shapes[k], texts[k])))
    // The audit reader takes a line as a module, the first count, a theorem's first states pair or a constant only in exactly that record's shape, and as a problem otherwise
    //@ ensures \result === "module" || \result === "count" || \result === "states" || \result === "constant" || \result === "problem"
    if (keys.length === 1 && keys[0] === "module" && shapes[0] === "string")
        return "module";
    if (keys.length === 1 && keys[0] === "constants" && shapes[0] === "integer" && !counted)
        return "count";
    if (keys.length === 1 && keys[0] === "states" && isStatesPair(pairKeys, pairShapes, pairTexts) && !stated)
        return "states";
    if (isAuditRecord(keys, shapes, texts))
        return "constant";
    return "problem";
}
return { isStandardAxiom, isNativeAxiom, isAllowedAxiom, passesGate, isUnmarked, isAuditKind, fieldFits, isAuditRecord, isStatesPair, statedTheorem, auditLineKind };
})();

// backends/lean-kit/audit-records.ts
const module_backends_lean_kit_audit_records = (() => {
/**
 * The records pdd-kit's Lean audit program (PddKitAudit.lean) prints, read without any package beyond Node's own, so the
 * committed trust gate reads them as `pdd-kit tool lemmascript report --axioms` does.
 */
const { auditLineKind, isAuditRecord, statedTheorem } = module_backends_lean_kit_audit_rules;
/** The JSON shape of a parsed value, as the audit rules name it. */
function shapeOf(value) {
    if (value === null)
        return "null";
    if (typeof value === "boolean")
        return "boolean";
    if (typeof value === "number")
        return Number.isInteger(value) ? "integer" : "number";
    if (typeof value === "string")
        return "string";
    if (Array.isArray(value))
        return value.every(entry => typeof entry === "string") ? "strings" : "array";
    return "object";
}
/** A parsed value's own keys, the shape of each value and the text of each string value, as the audit rules read an object; nothing for any other value. */
function fieldsOf(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        return { keys: [], shapes: [], texts: [] };
    const record = value;
    const keys = Object.keys(record);
    return { keys, shapes: keys.map(key => shapeOf(record[key])), texts: keys.map(key => typeof record[key] === "string" ? record[key] : "") };
}
/** Whether `value` is exactly one audit record: every field of {@link AuditedConstant}, each of its type, and no other. */
function isAuditedConstant(value) {
    const { keys, shapes, texts } = fieldsOf(value);
    return isAuditRecord(keys, shapes, texts);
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
        const { keys, shapes, texts } = fieldsOf(value);
        const record = value;
        const pair = keys.length === 1 && keys[0] === "states" ? fieldsOf(record.states) : { keys: [], shapes: [], texts: [] };
        const stated = states.has(statedTheorem(pair.keys, pair.texts));
        const kind = auditLineKind(keys, shapes, texts, pair.keys, pair.shapes, pair.texts, count !== undefined, stated);
        if (kind === "module")
            modules.push(texts[0]);
        else if (kind === "count")
            count = record.constants;
        else if (kind === "states") {
            const { theorem, def } = record.states;
            states.set(theorem, def);
        }
        else if (kind === "constant")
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
return { isAuditedConstant, parseLeanAudit };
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

// readers/lean-commands.ts
const module_readers_lean_commands = (() => {
/**
 * A reader of what the LemmaScript trust account's reading of a Lean file, command by command, prints (`commandsProgram`,
 * run with `lean --run`): one JSON object a line. The first gives the file's header: the byte after its last token, each
 * import it read as another module, by its range and that module, and whether it imported one the file doesn't. Each next
 * line is a command (the commands its `in`s chain, each with its syntax kind and range, and the ranges of its arguments
 * when the reading gives them), and the last counts the commands. In their place, a line can give the error Lean reported reading the file.
 * A range is a pair of UTF-8 byte offsets, of a source's first byte and of the byte after it. The reader reads its input
 * whole: a line that is none of these is returned as unread, on which the caller refuses rather than guess where a command
 * starts or ends.
 */
const isRange = (value) => Array.isArray(value) && value.length === 2 && value.every(Number.isSafeInteger) && 0 <= value[0] && value[0] <= value[1];
const isRenamed = (value) => typeof value === "object" && value !== null && typeof value.module === "string" && isRange(value.range);
const isPart = (value) => typeof value === "object" && value !== null && typeof value.kind === "string" && isRange(value.range);
/** `stdout`, the reading's output, read whole. */
function readLeanCommands(stdout) {
    const read = { header: undefined, records: [], count: undefined, error: undefined, unread: [] };
    for (const line of stdout.split("\n")) {
        if (line.trim() === "")
            continue;
        let value;
        try {
            value = JSON.parse(line);
        }
        catch {
            read.unread.push(line);
            continue;
        }
        const entry = (typeof value === "object" && value !== null ? value : {});
        const keys = Object.keys(entry).sort().join(",");
        if (keys === "added,header,renamed" && Number.isSafeInteger(entry.header) && entry.header >= 0 && Array.isArray(entry.renamed) && entry.renamed.every(isRenamed) && typeof entry.added === "boolean" && read.header === undefined && !read.records.length) {
            read.header = { end: entry.header, renamed: entry.renamed, added: entry.added };
        }
        else if ((keys === "parts" || keys === "args,parts") && Array.isArray(entry.parts) && entry.parts.length && entry.parts.every(isPart)
            && (entry.args === undefined || Array.isArray(entry.args) && entry.args.every(arg => arg === null || isRange(arg))) && read.count === undefined) {
            read.records.push({ parts: entry.parts, ...entry.args === undefined ? {} : { args: entry.args } });
        }
        else if (keys === "commands" && Number.isSafeInteger(entry.commands) && read.count === undefined)
            read.count = entry.commands;
        else if (keys === "error" && typeof entry.error?.text === "string" && (entry.error.line === undefined || Number.isSafeInteger(entry.error.line))) {
            read.error ??= { line: entry.error.line, text: entry.error.text };
        }
        else
            read.unread.push(line);
    }
    return read;
}
return { readLeanCommands };
})();

// backends/path-folders.ts
const module_backends_path_folders = (() => {
/**
 * Which of PATH's folders a program may come from, read from PATH's text, kept apart from the environment and the file
 * system so that it is proved, and how a child's PATH is written back from such folders. The runtime functions scan
 * with loops; the readers below them are their specification, which runs only in this file's proofs and tests.
 * JavaScript counts a text in UTF-16 code units and the proof counts it in code points; the folders come out the same
 * either way, since every character the rules look at (`;`, `"`, `:`, `/`, `\`, a drive letter and JavaScript's trim
 * spaces) is one code unit.
 */
/** Whether `c` is one of the characters JavaScript's trim takes off a text's ends: its white space and line ends. */
function isTrimSpace(c) {
    // Note: a call is the rule itself, this one expression, which a test compares with JavaScript's trim on every code unit.
    //@ ensures \result === isTrimSpace(c)
    return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/** Where `text`'s first character from `start` on that isn't a trim space is, or `text`'s length when there is none. */
//@ pure
function firstKept(text, start) {
    //@ type start nat
    //@ decreases text.length - start
    if (start < text.length && isTrimSpace(text.slice(start, start + 1)))
        return firstKept(text, start + 1);
    return start;
}
/** Where `text`'s last character before `end` that isn't a trim space ends, going no lower than `start`. */
//@ pure
function lastKept(text, start, end) {
    //@ type end nat
    //@ decreases end
    if (end > 0 && end > start && isTrimSpace(text.slice(end - 1, end)))
        return lastKept(text, start, end - 1);
    return end;
}
/** `text` with the trim spaces taken off both ends, one at a time, as JavaScript's trim does: the reader `trimmed` is held to. */
//@ pure
function trimSpec(text) {
    return text.slice(firstKept(text, 0), lastKept(text, firstKept(text, 0), text.length));
}
/** `text` with the trim spaces taken off both ends, as JavaScript's trim does. */
function trimmed(text) {
    //@ type start nat
    //@ type end nat
    //@ ensures \result === trimSpec(text)
    let start = 0;
    while (start < text.length) {
        //@ invariant start <= text.length
        //@ invariant firstKept(text, start) === firstKept(text, 0)
        //@ done_with firstKept(text, 0) === start
        //@ decreases text.length - start
        if (!isTrimSpace(text.slice(start, start + 1)))
            break;
        start = start + 1;
    }
    let end = text.length;
    while (end > start) {
        //@ invariant start === firstKept(text, 0) && start <= end && end <= text.length
        //@ invariant lastKept(text, start, end) === lastKept(text, start, text.length)
        //@ done_with lastKept(text, start, text.length) === end
        //@ decreases end
        if (!isTrimSpace(text.slice(end - 1, end)))
            break;
        end = end - 1;
    }
    return text.slice(start, end);
}
/** `folders` with `folder`, trimmed, after them, unless the trimmed folder is empty. */
//@ pure
function keptFolder(folders, folder) {
    if (trimSpec(folder) === "")
        return folders;
    return [...folders, trimSpec(folder)];
}
/**
 * How Windows reads `path`, PATH's text, from its character `i` on, when `quoted` says a double quote is open, `folder`
 * is the folder read so far and `folders` the folders before it: `;` ends a folder except inside double quotes, the
 * quotes are no part of a folder, and each folder is trimmed and kept only when that leaves something.
 */
//@ pure
function readWindowsFrom(path, i, quoted, folder, folders) {
    //@ type i nat
    //@ decreases path.length - i
    if (i >= path.length)
        return keptFolder(folders, folder);
    const c = path.slice(i, i + 1);
    if (c === "\"")
        return readWindowsFrom(path, i + 1, !quoted, folder, folders);
    if (c === ";" && !quoted)
        return readWindowsFrom(path, i + 1, quoted, "", keptFolder(folders, folder));
    return readWindowsFrom(path, i + 1, quoted, folder + c, folders);
}
/** PATH's folders as Windows reads them: `;` ends one, except inside double quotes, which are no part of a folder. */
function windowsPathFolders(path) {
    //@ type i nat
    //@ ensures \result === readWindowsFrom(path, 0, false, "", [])
    const folders = [];
    let folder = "";
    let quoted = false;
    let i = 0;
    while (i < path.length) {
        //@ invariant i <= path.length
        //@ invariant readWindowsFrom(path, i, quoted, folder, folders) === readWindowsFrom(path, 0, false, "", [])
        //@ decreases path.length - i
        const c = path.slice(i, i + 1);
        if (c === "\"")
            quoted = !quoted;
        else if (c === ";" && !quoted) {
            const kept = trimmed(folder);
            if (kept !== "")
                folders.push(kept);
            folder = "";
        }
        else
            folder = folder + c;
        i = i + 1;
    }
    const last = trimmed(folder);
    if (last !== "")
        folders.push(last);
    return folders;
}
/** How a POSIX shell splits `path`, PATH's text, from its character `i` on, with `folder` read so far and `folders` before it: `:` ends one. */
//@ pure
function readPosixFrom(path, i, folder, folders) {
    //@ type i nat
    //@ decreases path.length - i
    if (i >= path.length)
        return [...folders, folder];
    const c = path.slice(i, i + 1);
    if (c === ":")
        return readPosixFrom(path, i + 1, "", [...folders, folder]);
    return readPosixFrom(path, i + 1, folder + c, folders);
}
/** PATH's folders as a POSIX shell splits them at each `:`, empty ones included. */
function posixPathFolders(path) {
    //@ type i nat
    //@ ensures \result === readPosixFrom(path, 0, "", [])
    const folders = [];
    let folder = "";
    let i = 0;
    while (i < path.length) {
        //@ invariant i <= path.length
        //@ invariant readPosixFrom(path, i, folder, folders) === readPosixFrom(path, 0, "", [])
        //@ decreases path.length - i
        const c = path.slice(i, i + 1);
        if (c === ":") {
            folders.push(folder);
            folder = "";
        }
        else
            folder = folder + c;
        i = i + 1;
    }
    folders.push(folder);
    return folders;
}
/** Whether `c` is a separator in a Windows path: `\` or `/`. */
function isSeparator(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c === "\\" || c === "/")
    return c === "\\" || c === "/";
}
/** Whether `c` is one ASCII letter, a drive's name. */
function isDriveLetter(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z")))
    return c.length === 1 && ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"));
}
/** Whether a Windows path names its drive (`C:\`) or its server and share (`\\server\share`), so no folder resolves it again. */
function qualified(path) {
    //@ ensures \result <==> ((isDriveLetter(path.slice(0, 1)) && path.slice(1, 2) === ":" && isSeparator(path.slice(2, 3))) || (isSeparator(path.slice(0, 1)) && isSeparator(path.slice(1, 2)) && exists(j: nat, 3 <= j && isSeparator(path.slice(j, j + 1)) && forall(k: nat, 2 <= k && k < j ==> !isSeparator(path.slice(k, k + 1))) && path.slice(j + 1, j + 2) !== "" && !isSeparator(path.slice(j + 1, j + 2)))))
    if (isDriveLetter(path.slice(0, 1)) && path.slice(1, 2) === ":" && isSeparator(path.slice(2, 3)))
        return true;
    if (!isSeparator(path.slice(0, 1)) || !isSeparator(path.slice(1, 2)))
        return false;
    const rest = path.slice(2, path.length);
    const backslash = rest.indexOf("\\");
    const slash = rest.indexOf("/");
    const first = backslash < 0 ? slash : slash < 0 ? backslash : backslash < slash ? backslash : slash;
    if (first < 1)
        return false;
    const share = rest.slice(first + 1, first + 2);
    return share !== "" && !isSeparator(share);
}
/** Whether a POSIX folder is absolute: it starts with `/`. */
function rooted(folder) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
    //@ ensures \result <==> folder.slice(0, 1) === "/"
    return folder.slice(0, 1) === "/";
}
/** The folders of `folders` that name their drive or share, in their order. */
//@ pure
function keptQualified(folders) {
    return folders.filter(qualified);
}
/** The folders of `folders` that start with `/`, in their order. */
//@ pure
function keptRooted(folders) {
    return folders.filter(rooted);
}
/** The folders of a Windows PATH a program may come from: those that name their drive or share, in PATH's order. */
function windowsAbsoluteFolders(path) {
    // The PATH rule takes a folder from PATH only when it is absolute by the platform's rule, keeps PATH's order, and keeps a quoted semicolon inside its folder
    //@ ensures \result === keptQualified(readWindowsFrom(path, 0, false, "", []))
    // Note: each folder it gives names its drive or share, the condition the folders have to meet.
    //@ ensures forall(k: nat, k < \result.length ==> qualified(\result[k]))
    return windowsPathFolders(path).filter(qualified);
}
/** The folders of a POSIX PATH a program may come from: those that start with `/`, in PATH's order. */
function posixAbsoluteFolders(path) {
    // Note: the POSIX side of the PATH rule.
    //@ ensures \result === keptRooted(readPosixFrom(path, 0, "", []))
    //@ ensures forall(k: nat, k < \result.length ==> rooted(\result[k]))
    return posixPathFolders(path).filter(rooted);
}
/** Whether `folder` reads back as itself from a Windows PATH: it has something, no double quote, and no trim space at either end. */
function plainFolder(folder) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
    //@ ensures \result <==> (folder.length > 0 && folder.indexOf("\"") < 0 && !isTrimSpace(folder.slice(0, 1)) && !isTrimSpace(folder.slice(folder.length - 1, folder.length)))
    return folder.length > 0 && folder.indexOf("\"") < 0 && !isTrimSpace(folder.slice(0, 1)) && !isTrimSpace(folder.slice(folder.length - 1, folder.length));
}
/** `folder` as a Windows PATH writes it: in double quotes when it holds `;`, as it is otherwise. */
function quotedFolder(folder) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given folder.
    //@ ensures \result === (folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder)
    return folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder;
}
/** The text the Windows writer gives for `folders`: each folder as quotedFolder writes it, joined by `;`. */
//@ pure
function windowsText(folders) {
    //@ decreases folders.length
    if (folders.length === 0)
        return "";
    if (folders.length === 1)
        return quotedFolder(folders[0]);
    return quotedFolder(folders[0]) + ";" + windowsText(folders.slice(1));
}
/**
 * The text of a Windows PATH that holds exactly `folders`, in their order: each folder that holds `;` in double quotes,
 * and the folders joined by `;`. An encoding rule for a child's PATH; no shipped code writes a child's PATH with it yet.
 */
function windowsPathText(folders) {
    // The PATH writer encodes folders as a Windows PATH that reads back as exactly those folders, in their order, when each folder is plain
    //@ ensures forall(k: nat, k < folders.length ==> plainFolder(folders[k])) ==> readWindowsFrom(\result, 0, false, "", []) === folders
    // Note: the encoding itself, so a caller can tell the text it gets.
    //@ ensures \result === windowsText(folders)
    return folders.map(folder => (folder.indexOf(";") >= 0 ? "\"" + folder + "\"" : folder)).join(";");
}
/** The text the POSIX writer gives for `folders`: the folders joined by `:`. */
//@ pure
function posixText(folders) {
    //@ decreases folders.length
    if (folders.length === 0)
        return "";
    if (folders.length === 1)
        return folders[0];
    return folders[0] + ":" + posixText(folders.slice(1));
}
/**
 * The text of a POSIX PATH that holds exactly `folders`, in their order, joined by `:`. An encoding rule for a child's
 * PATH; no shipped code writes a child's PATH with it yet. An empty list encodes to `""`: a caller with no admissible
 * folder left refuses to look a program up on PATH at all, since an empty PATH, or none, still lets a bare name be found.
 */
function posixPathText(folders) {
    // Note: the POSIX side of the PATH writer: every folder, and nothing else, read back in order.
    //@ ensures folders.length > 0 && forall(k: nat, k < folders.length ==> rooted(folders[k]) && folders[k].indexOf(":") < 0) ==> readPosixFrom(\result, 0, "", []) === folders
    // Note: the encoding itself, so a caller can tell the text it gets.
    //@ ensures \result === posixText(folders)
    return folders.join(":");
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by path-folders.test.ts.
// They sit here, beside the readers their contracts name: lsc 0.6.6 writes an imported function's contract into a test
// module with those readers unqualified and without their module, so a spot in path-folders.test.ts can't build.
// pdd_spot: Windows PATH's folders come out in PATH's order.
//@ ensures \result === ["C:\\a", "D:\\b"]
function spotWindowsOrder() {
    return windowsAbsoluteFolders("C:\\a;D:\\b");
}
// pdd_spot: a semicolon inside double quotes stays inside its folder, and the quotes are no part of it.
//@ ensures \result === ["D:\\x;y", "C:\\z"]
function spotQuotedSemicolon() {
    return windowsAbsoluteFolders("\"D:\\x;y\";C:\\z");
}
// pdd_spot: an empty or relative entry is never taken: ., tools, \tools, C:tools and empty ones.
//@ ensures \result.length === 0
function spotRelativeDropped() {
    return windowsAbsoluteFolders(".;tools;\\tools;C:tools;;");
}
// pdd_spot: a server and share folder is taken.
//@ ensures \result === ["\\\\server\\share\\bin"]
function spotShareKept() {
    return windowsAbsoluteFolders("\\\\server\\share\\bin");
}
// pdd_spot: a folder is read without the spaces around it.
//@ ensures \result === ["C:\\a"]
function spotFolderTrimmed() {
    return windowsPathFolders(" C:\\a ;");
}
// pdd_spot: the trim takes tabs, spaces and line ends off both ends and nothing else.
//@ ensures \result === "a b"
function spotTrimmed() {
    return trimmed("\t a b \n");
}
// pdd_spot: a drive with a forward slash is qualified.
//@ ensures \result === true
function spotDriveSlash() {
    return qualified("C:/x");
}
// pdd_spot: a drive with no separator after it names a folder relative to that drive's current one.
//@ ensures \result === false
function spotDriveRelative() {
    return qualified("C:x");
}
// pdd_spot: a server with no share isn't qualified.
//@ ensures \result === false
function spotServerOnly() {
    return qualified("\\\\server");
}
// pdd_spot: a server whose share is empty isn't qualified.
//@ ensures \result === false
function spotShareEmpty() {
    return qualified("//server//x");
}
// pdd_spot: POSIX PATH keeps only folders that start with /, in order, and doesn't trim them.
//@ ensures \result === ["/usr/bin", "/opt/a b "]
function spotPosixFolders() {
    return posixAbsoluteFolders("/usr/bin::.:rel:/opt/a b ");
}
// pdd_spot: a POSIX PATH that ends in : has an empty folder last.
//@ ensures \result === ["a", ""]
function spotPosixTrailingColon() {
    return posixPathFolders("a:");
}
// pdd_spot: the Windows writer quotes a folder with a semicolon and leaves the others as they are.
//@ ensures \result === "C:\\a;\"D:\\x;y\""
function spotWindowsText() {
    return windowsPathText(["C:\\a", "D:\\x;y"]);
}
// pdd_spot: what the Windows writer writes reads back as the same folders.
//@ ensures \result === ["C:\\a", "D:\\x;y"]
function spotWindowsRoundTrip() {
    return windowsAbsoluteFolders(windowsPathText(["C:\\a", "D:\\x;y"]));
}
// pdd_spot: the POSIX writer joins the folders with :.
//@ ensures \result === "/a:/b"
function spotPosixText() {
    return posixPathText(["/a", "/b"]);
}
// pdd_spot: what the POSIX writer writes reads back, unfiltered, as the same folders and nothing else.
//@ ensures \result === ["/a", "/b c"]
function spotPosixRoundTrip() {
    return posixPathFolders(posixPathText(["/a", "/b c"]));
}
// pdd_spot: one folder, so a PATH with no : at all, reads back as that folder.
//@ ensures \result === ["/a"]
function spotPosixOneFolder() {
    return posixPathFolders(posixPathText(["/a"]));
}
// pdd_spot: no folders encode to an empty text; a caller with no admissible folder refuses PATH lookup instead.
//@ ensures \result === ""
function spotPosixEmpty() {
    return posixPathText([]);
}
return { isTrimSpace, firstKept, lastKept, trimSpec, trimmed, keptFolder, readWindowsFrom, windowsPathFolders, readPosixFrom, posixPathFolders, isSeparator, isDriveLetter, qualified, rooted, keptQualified, keptRooted, windowsAbsoluteFolders, posixAbsoluteFolders, plainFolder, quotedFolder, windowsText, windowsPathText, posixText, posixPathText, spotWindowsOrder, spotQuotedSemicolon, spotRelativeDropped, spotShareKept, spotFolderTrimmed, spotTrimmed, spotDriveSlash, spotDriveRelative, spotServerOnly, spotShareEmpty, spotPosixFolders, spotPosixTrailingColon, spotWindowsText, spotWindowsRoundTrip, spotPosixText, spotPosixRoundTrip, spotPosixOneFolder, spotPosixEmpty };
})();

// backends/path-program.ts
const module_backends_path_program = (() => {
const { posixAbsoluteFolders, qualified, windowsAbsoluteFolders, windowsPathFolders } = module_backends_path_folders;
/**
 * The folders of `env`'s PATH that a program may come from, in their order: on Windows those that name their drive or
 * share (see `qualified`; `\folder` names neither), with PATH's name in any case, elsewhere those that start with `/`.
 * Never a relative or empty entry, which names a folder the command runs in.
 */
function absolutePathFolders(env = process.env, platform = process.platform) {
    if (platform !== "win32")
        return posixAbsoluteFolders(env.PATH ?? "");
    const key = Object.keys(env).find(name => name.toUpperCase() === "PATH");
    return windowsAbsoluteFolders(key === undefined ? "" : env[key] ?? "");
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
return { qualified, windowsPathFolders, absolutePathFolders, programOnPath, absolutePathLines };
})();

// program-launch.ts
const module_program_launch = (() => {
const { absolutePathFolders, programOnPath, qualified } = module_backends_path_program;
/** Why a launch started nothing, when {@link resolveProgram} or {@link commandProgram} found no program for `program`. */
const notOnPath = (program) => `${program} isn't in any absolute folder of PATH, so it wasn't started`;
/**
 * `env` for a program pdd-kit starts. On Windows it sets NoDefaultCurrentDirectoryInExePath, which Microsoft documents
 * for this: a program that looks up another by its bare name, as cmd.exe does for each command of a .cmd or .bat file
 * (`node` in npm's shims), then searches PATH only, never first the folder it runs in, which can hold a program of the
 * same name. pdd-kit's plugin launchers and installer set it for the same reason. Its PATH keeps only the folders that
 * name their drive or share (`absolutePathFolders`), as `resolveProgram` reads it: the variable keeps the search out
 * of the folder only where PATH doesn't name it, and a relative entry names a folder wherever the program runs. Each of
 * the two is kept once: of PATH's spellings, the one Node hands a child on Windows, the first in sort order. A PATH
 * with no such folder, or none at all, becomes Windows' own folder (`windowsFolder`): an empty or missing PATH names the
 * folder a shell such as Git for Windows' sh runs in, and Node hands a child with none the parent's own.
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
const absolute = (path, platform) => platform === "win32" ? qualified(path) : path.startsWith("/");
/**
 * The program `command` names: itself when it is an absolute path on `platform`, else the program of that name where
 * PATH's absolute folders in `env` have it (see programOnPath), with or without `.exe` on Windows. Undefined when they
 * have none, and for a relative path, such as `./git` or `bin/git`, which names a file in the folder a command runs in.
 */
function resolveProgram(command, env = process.env, platform = process.platform) {
    if (absolute(command, platform))
        return command;
    if (command === "" || /[\\/]/.test(command) || (platform === "win32" && command.includes(":")))
        return undefined;
    const path = pathName(env, platform);
    const name = platform === "win32" ? command.replace(/\.exe$/i, "") : command;
    return programOnPath(name, path === undefined ? {} : { [path]: env[path] }, platform);
}
/**
 * The one of `env`'s spellings of PATH a program started with it gets, and the one a program is looked up in: on
 * Windows, where PATH's name has any case, the first in sort order, as Node hands it on.
 */
function pathName(env, platform) {
    return Object.keys(env).filter(name => platform === "win32" ? name.toUpperCase() === "PATH" : name === "PATH").sort()[0];
}
/**
 * The program a command's first word names, as a command run in `cwd` starts it: an absolute path as it is; a relative
 * path such as `./gradlew` after `cwd`, as written, which the command's caller named, so the file system reads it as
 * it would from `cwd`; and a bare name from PATH's absolute folders in `env` ({@link resolveProgram}), never from
 * `cwd`. Undefined when those folders hold none, for a Windows
 * path that names a drive but no folder on it (`C:tools\x.exe`), which Windows reads from that drive's own current
 * folder rather than `cwd`, and when the path from `cwd` still names no drive.
 */
function commandProgram(command, cwd, env = process.env, platform = process.platform) {
    if (absolute(command, platform) || !(platform === "win32" ? /[\\/:]/.test(command) : command.includes("/")))
        return resolveProgram(command, env, platform);
    if (platform === "win32" && /^[A-Za-z]:(?![\\/])/.test(command))
        return undefined;
    const path = platform === "win32" ? win32.resolve(cwd, command) : followed(cwd, command);
    return absolute(path, platform) ? path : undefined;
}
/**
 * `command` after `cwd`, joined as written, never normalized: the file system reads the whole path when the program
 * starts, so a `..` after a link goes up from where the link led, as it would from `cwd`, and a trailing `/` still
 * names a folder.
 */
function followed(cwd, command) {
    return `${posix.isAbsolute(cwd) ? cwd : `${process.cwd()}/${cwd}`}/${command}`;
}
/** `path` as a program to start: a tool pdd-kit installed, or a file it placed. Refused unless it is absolute on `platform`. */
function programAt(path, platform = process.platform) {
    if (!absolute(path, platform))
        throw new TypeError(`pdd-kit starts a program only by an absolute path, not ${JSON.stringify(path)}`);
    return path;
}
/** The Node that runs pdd-kit. */
const thisNode = programAt(process.execPath);
/**
 * Whether the variable `name` is state bash reads when it starts, whatever it was started to run: BASH_ENV, a file it
 * runs first; SHELLOPTS and BASHOPTS, options it turns on; and an exported function (`BASH_FUNC_git%%`, or
 * `BASH_FUNC_git()` from older bash), which runs in place of the program of that name. bash started as sh reads the
 * functions too.
 */
const shellState = (name) => name === "BASH_ENV" || name === "SHELLOPTS" || name === "BASHOPTS" || /^BASH_FUNC_.+(%%|\(\))$/.test(name);
/**
 * The environment a program pdd-kit starts gets: PATH keeps only its absolute folders, in their order, as the shell
 * lines pdd-kit writes do (absolutePathLines), so a program the started one looks up by its bare name can't come from
 * the folder it runs in either; with none, PATH is left out and the system's own default applies. Of PATH's spellings
 * on Windows, the one {@link pathName} picks is read and kept, the one a program is looked up in. A shell's startup state
 * ({@link shellState}) is left out, so a shell it starts runs what it is given and nothing else. On Windows it also gets
 * {@link childEnv}'s variable, which keeps cmd.exe's lookups out of the current folder.
 */
function programEnvironment(env = process.env, platform = process.platform) {
    const spelled = (name) => platform === "win32" ? name.toUpperCase() : name;
    const kept = Object.fromEntries(Object.entries(env).filter(([name]) => spelled(name) !== "PATH" && !shellState(spelled(name))));
    const path = pathName(env, platform);
    if (path === undefined)
        return childEnv(kept, platform);
    const folders = absolutePathFolders({ [path]: env[path] }, platform);
    if (folders.length > 0) {
        kept[path] = platform === "win32" ? folders.map(folder => folder.includes(";") ? `"${folder}"` : folder).join(";") : folders.join(":");
    }
    return childEnv(kept, platform);
}
/** Windows' command interpreter by an absolute path: ComSpec when it names one, else cmd.exe in SystemRoot's System32. */
function commandInterpreter(env) {
    const named = (wanted) => Object.entries(env).find(([name]) => name.toUpperCase() === wanted)?.[1];
    const comSpec = named("COMSPEC");
    if (comSpec !== undefined && qualified(comSpec))
        return comSpec;
    const root = named("SYSTEMROOT");
    return win32.join(root !== undefined && qualified(root) ? root : "C:\\Windows", "System32", "cmd.exe");
}
/**
 * How `program` starts with `args` on `platform`: as itself, except for a .cmd or .bat file on Windows, which only
 * cmd.exe runs. cmd reads its own command line, so it gets one as is: `/d /v:off /s /c` and the whole command in quotes.
 * A word of letters, digits and `_ . - + @ # $ ~ : / \` alone goes as it is, since the batch file sees a word's quotes
 * too, as in `%1`; any other word, an empty one or one with a space, `,`, `;`, `=`, `(` or `)` among others, is in
 * quotes of its own, where neither cmd nor the batch file's own arguments split it. A word cmd could read as more than
 * a word is refused rather than escaped: one with a
 * quote, `%`, `!`, `^`, `&`, `|`, `<`, `>` or a line break, or a trailing backslash, which a program reading its
 * arguments the C runtime's way takes as escaping the closing quote. bash starts only with --norc and --noprofile as its
 * first two arguments, where no option before them can take one as its value: Debian's and Ubuntu's bash runs ~/.bashrc
 * first when it isn't interactive but its stdin is a socket, as Node's default stdio is, or SSH_CLIENT is set. On
 * Windows a name is read as Windows reads it, without trailing dots and spaces.
 */
function invocation(program, args, env = process.env, platform = process.platform) {
    if (!absolute(program, platform))
        throw new TypeError(`pdd-kit starts a program only by an absolute path, not ${JSON.stringify(program)}`);
    const name = platform === "win32" ? win32.basename(program).toLowerCase().replace(/[. ]+$/, "") : posix.basename(program);
    if ((platform === "win32" ? name.replace(/\.(exe|com)$/, "") : name) === "bash" && !(args.slice(0, 2).includes("--norc") && args.slice(0, 2).includes("--noprofile"))) {
        throw new TypeError("bash starts only with --norc and --noprofile as its first two arguments: without them a bash started with a socket for stdin, or in an SSH session, runs the person's ~/.bashrc first");
    }
    if (platform !== "win32" || !/\.(cmd|bat)$/.test(name))
        return { file: program, args: [...args], verbatim: false };
    const words = [program, ...args];
    const unsafe = words.find(word => /["%!^&|<>\r\n]|\\$/.test(word));
    if (unsafe !== undefined) {
        throw new TypeError(`cmd.exe could read ${JSON.stringify(unsafe)} as more than one word, so ${win32.basename(program)} wasn't started: a word handed to a .cmd or .bat file has no quote, %, !, ^, &, |, <, >, line break or trailing backslash`);
    }
    const word = (text) => /^[\w.\-+@#$~:/\\]+$/.test(text) ? text : `"${text}"`;
    return { file: commandInterpreter(env), args: ["/d", "/v:off", "/s", "/c", `"${words.map(word).join(" ")}"`], verbatim: true };
}
/**
 * The options a start runs with: the caller's, with the environment {@link programEnvironment} gives, no shell, and
 * Windows' quoting as {@link invocation} decided it. A shell, a different argv[0] or a caller's own quoting is refused,
 * since each would change what was checked: a program reads its name from argv[0], as bash does to act as sh.
 */
function prepared(program, args, options) {
    if (options.shell)
        throw new TypeError("pdd-kit never starts a program through a shell: start the shell itself as the program");
    if (options.argv0 !== undefined)
        throw new TypeError("pdd-kit starts a program under its own name: argv0 isn't taken");
    if (options.windowsVerbatimArguments !== undefined)
        throw new TypeError("the door decides how Windows hands a program its arguments: windowsVerbatimArguments isn't taken");
    const env = programEnvironment(options.env ?? process.env, process.platform);
    const started = invocation(program, args, env);
    return { file: started.file, args: started.args, options: { ...options, env, shell: false, windowsVerbatimArguments: started.verbatim } };
}
function spawnProgram(program, args, options = {}) {
    const started = prepared(program, args, options);
    return spawn(started.file, started.args, started.options);
}
function spawnProgramSync(program, args, options = {}) {
    const started = prepared(program, args, options);
    return spawnSync(started.file, started.args, started.options);
}
/** child_process.execFile of `program`, started as {@link spawnProgram} starts it, with its output as text. */
function execProgram(program, args, options, callback) {
    const started = prepared(program, args, options);
    return execFile(started.file, started.args, { ...started.options, encoding: "utf8" }, callback);
}
function execProgramSync(program, args, options = {}) {
    const started = prepared(program, args, options);
    return execFileSync(started.file, started.args, started.options);
}
return { notOnPath, childEnv, searchPathOnly, resolveProgram, commandProgram, programAt, thisNode, programEnvironment, invocation, spawnProgram, spawnProgramSync, execProgram, execProgramSync };
})();

// leaves-folder.ts
const module_leaves_folder = (() => {
const { insideFolder } = module_mcp_protocol_rules;
/**
 * Whether `relativePath`, what `path.relative(folder, path)` gives, leads out of `folder`: it is absolute, as for a path
 * on another drive, or its first segment, up to the first `/` or `\`, is `..` itself. A name that merely starts with
 * two dots, such as `..cache`, stays inside. It is the roots rule `pdd-kit mcp` proves, `insideFolder`, negated.
 */
const leavesFolder = (relativePath) => !insideFolder(relativePath, isAbsolute(relativePath));
/**
 * `path`'s path relative to `folder`, both followed through every link, or undefined when it leads out of `folder`, as
 * through a link inside `folder` that leads outside, or when either can't be resolved.
 */
async function realPathWithin(folder, path) {
    const [realFolder, real] = await Promise.all([realpath(folder).catch(() => undefined), realpath(path).catch(() => undefined)]);
    if (realFolder === undefined || real === undefined)
        return undefined;
    const within = relative(realFolder, real);
    return leavesFolder(within) ? undefined : within;
}
return { leavesFolder, realPathWithin };
})();

// backends/tools-home.ts
const module_backends_tools_home = (() => {
/**
 * Where pdd-kit keeps the backends' tools it installs, one folder per tool and version, shared by every project and run
 * on the machine: PDD_KIT_TOOLS_HOME, else ~/.pdd-kit/tools. It imports only Node's own modules, since the committed
 * trust gate finds the pinned lsc there too.
 */
const toolsHome = (env = process.env) => env.PDD_KIT_TOOLS_HOME?.trim() || join(homedir(), ".pdd-kit", "tools");
return { toolsHome };
})();

// backends/lemmascript/pins.ts
const module_backends_lemmascript_pins = (() => {
// The pins of LemmaScript's tools. It imports nothing, since the committed trust gate reads the lemmascript pin too.
/** The `lemmascript` npm release the backend is pinned to, and the commits of LemmaScript's tag and of Velvet's `lemma2` branch it needs beside it. */
const lscPin = {
    version: "0.6.19",
    tag: "v0.6.19",
    commit: "b360450d23a5b82be14dd40a7e6d861cc537b5b0",
    velvetCommit: "22ed7829f4a90e786eed9b193d29fe46e61fe949",
    mathlib: "5ed2965256430c3649e86755f9576b54eca72435",
    lean: "leanprover/lean4:v4.34.0",
};
/** The ts-morph the pinned lsc carries in its package, whose TypeScript compiler the soundness checks read the unit with. */
const lscTsMorph = "25.0.1";
return { lscPin, lscTsMorph };
})();

// backends/lemmascript/lsc-package.ts
const module_backends_lemmascript_lsc_package = (() => {
/**
 * The lemmascript package pdd-kit installs for itself at the pin, read from the folder it installs it in, never from
 * PATH: the `lsc` every run of it starts, and the compiled pipeline and ts-morph the soundness checks and the trust gate
 * read the unit with, so what they read is what lsc ran. It imports only Node's own modules and pdd-kit modules that do,
 * since the committed trust gate carries it.
 */
const { leavesFolder } = module_leaves_folder;
const { realPathAsStored } = module_workflows_lib_repository_paths;
const { toolsHome } = module_backends_tools_home;
const { lscPin } = module_backends_lemmascript_pins;
/** The folder pdd-kit installs the pinned lemmascript package in, as it lays out each tool: `lemmascript/<version>` in its tools folder. */
const lscHome = (env = process.env) => join(toolsHome(env), "lemmascript", lscPin.version);
/** Why lemmascript `version` in `folder` can't be run, as `lscPackage` and `lscPackageScript` both say it. */
const lscMissing = (version, folder, why) => `lemmascript ${version} isn't installed as PDD Kit installs it in ${folder}: ${why}. Install it there with the command PDD Kit's LemmaScript knowledge prints`;
/** Whether `path` is below `folder`, both real paths, by the folder rule (`leavesFolder`): never the folder itself. */
function inside(folder, path) {
    const rel = relative(folder, path);
    return rel !== "" && !leavesFolder(rel);
}
/**
 * The lemmascript package at `version` that pdd-kit installed in `given`, spelled as Node.js resolves it: its `lsc` entry (`entry`), the folder of its
 * compiled pipeline (`dist`), and the ts-morph file its entry loads (`morph`). Links are followed, and each must stay
 * where it belongs: the package inside `folder`, its entry a file inside the package, ts-morph inside `folder`, where npm
 * installs the package's own dependencies. Anything else throws, saying what is wrong where; a folder that is there but
 * isn't the pinned package is never passed over for another lsc.
 */
function lscPackage(version, given) {
    // The folder as Node.js spells it, absolute and with no `.` or `..` left, before any link in it is followed: the
    // folder the install lines make, which they spell the same way.
    const folder = resolve(given);
    const stop = (why) => {
        throw new Error(lscMissing(version, folder, why));
    };
    const real = (path, what) => {
        try {
            return realPathAsStored(path);
        }
        catch {
            return stop(`${what} isn't there`);
        }
    };
    const home = real(folder, "the folder");
    const pkg = real(join(home, "node_modules", "lemmascript"), "node_modules/lemmascript");
    if (!inside(home, pkg))
        stop(`node_modules/lemmascript leads to ${pkg}, outside the folder`);
    let manifest;
    try {
        manifest = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
    }
    catch {
        stop("node_modules/lemmascript has no package.json it can read");
    }
    if (manifest?.name !== "lemmascript")
        stop(`node_modules/lemmascript's package.json names ${JSON.stringify(manifest?.name)}, not lemmascript`);
    if (manifest?.version !== version)
        stop(`node_modules/lemmascript is version ${String(manifest?.version)}`);
    const bins = manifest?.bin;
    const bin = typeof bins === "string" ? bins : typeof bins === "object" && bins !== null ? bins.lsc : undefined;
    if (typeof bin !== "string")
        return stop("its package.json names no lsc command");
    const entry = real(resolve(pkg, bin), `its lsc command, ${bin},`);
    if (!inside(pkg, entry) || !statSync(entry).isFile())
        stop(`its lsc command, ${bin}, isn't a file inside the package`);
    let morph = "";
    try {
        morph = realPathAsStored(createRequire(entry).resolve("ts-morph"));
    }
    catch {
        stop("lsc's ts-morph can't be found from it");
    }
    if (!inside(home, morph))
        stop(`lsc would load ts-morph from ${morph}, outside the folder`);
    return { entry, dist: dirname(entry), morph };
}
/**
 * `lscHome` as a JavaScript expression for `node -e`, for the shell lines of the commands pdd-kit prints: the folder from
 * PDD_KIT_TOOLS_HOME, trimmed, else ~/.pdd-kit/tools, as tools-home.ts reads it, resolved as Node.js does. A test holds
 * it to `lscHome`.
 */
const lscHomeSource = `require("node:path").resolve((process.env.PDD_KIT_TOOLS_HOME ?? "").trim() || require("node:path").join(require("node:os").homedir(), ".pdd-kit", "tools"), "lemmascript", ${JSON.stringify(lscPin.version)})`;
/**
 * `lscPackage` as a script for `node -e <script>`, on the pinned version in `lscHome`'s folder (`lscHomeSource`), for the shell lines of the commands pdd-kit prints,
 * which run without pdd-kit: it makes the same checks, prints the entry on success, and on failure prints the same
 * message to standard error and exits 1. A test holds the two to the same verdicts and words.
 */
const lscPackageScript = [
    'const { readFileSync, realpathSync, statSync } = require("node:fs");',
    'const { createRequire } = require("node:module");',
    'const { isAbsolute, join, relative, resolve } = require("node:path");',
    `const version = ${JSON.stringify(lscPin.version)};`,
    `const folder = ${lscHomeSource};`,
    // No backtick, so the script prints whole inside the backticks of the commands knowledge shows.
    'const stop = why => { process.stderr.write("lemmascript " + version + " isn\'t installed as PDD Kit installs it in " + folder + ": " + why + ". Install it there with the command PDD Kit\'s LemmaScript knowledge prints\\n"); process.exit(1); };',
    'const inside = (outer, path) => { const rel = relative(outer, path); const start = rel.slice(0, 3); return rel !== "" && !isAbsolute(rel) && rel !== ".." && start !== "../" && start !== "..\\\\"; };',
    'const stored = path => { try { return realpathSync.native(path); } catch { return realpathSync(path); } };',
    'const real = (path, what) => { try { return stored(path); } catch { return stop(what + " isn\'t there"); } };',
    'const home = real(folder, "the folder");',
    'const pkg = real(join(home, "node_modules", "lemmascript"), "node_modules/lemmascript");',
    'if (!inside(home, pkg)) stop("node_modules/lemmascript leads to " + pkg + ", outside the folder");',
    'let manifest; try { manifest = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")); } catch { stop("node_modules/lemmascript has no package.json it can read"); }',
    'if (manifest?.name !== "lemmascript") stop("node_modules/lemmascript\'s package.json names " + JSON.stringify(manifest?.name) + ", not lemmascript");',
    'if (manifest?.version !== version) stop("node_modules/lemmascript is version " + String(manifest?.version));',
    'const bins = manifest?.bin;',
    'const bin = typeof bins === "string" ? bins : typeof bins === "object" && bins !== null ? bins.lsc : undefined;',
    'if (typeof bin !== "string") stop("its package.json names no lsc command");',
    'const entry = real(resolve(pkg, bin), "its lsc command, " + bin + ",");',
    'if (!inside(pkg, entry) || !statSync(entry).isFile()) stop("its lsc command, " + bin + ", isn\'t a file inside the package");',
    'let morph = ""; try { morph = stored(createRequire(entry).resolve("ts-morph")); } catch { stop("lsc\'s ts-morph can\'t be found from it"); }',
    'if (!inside(home, morph)) stop("lsc would load ts-morph from " + morph + ", outside the folder");',
    "process.stdout.write(entry);",
].join("\n");
return { lscHome, lscPackage, lscHomeSource, lscPackageScript };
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
 *   which proves it there (a function it defines: an extern there is an assumption, not a proof); and any TRUSTED
 *   comment that sits on no `//@ extern`;
 * - such an import whose definition gives a parameter or the result another type than the importing file's opaque (a
 *   `//@ type` line, as `nat` for a `number`), whose axiom then holds for values the proof never covered.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { parseLeanAudit } = module_backends_lean_kit_audit_records;
const { isAllowedAxiom, isNativeAxiom, passesGate } = module_backends_lean_kit_audit_rules;
const { legacyRoot } = module_backends_layout;
const { blockTop, matchTrusted, readSourceText, verdict } = module_backends_trust_kit_sites;
const { pinnedLeanEnvironment } = module_backends_lean_kit_elan;
const { readLeanCommands } = module_readers_lean_commands;
const { commandProgram, notOnPath, resolveProgram, spawnProgram } = module_program_launch;
const { realPathAsStored, shownPath } = module_workflows_lib_repository_paths;
const { lscHome, lscPackage } = module_backends_lemmascript_lsc_package;
const { lscPin } = module_backends_lemmascript_pins;
/** Node's own process runner, as the committed trust gate has it. */
const spawnRun = (argv, cwd, env) => new Promise(done => {
    const file = commandProgram(argv[0], cwd, env ?? process.env);
    if (file === undefined)
        return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
    const child = spawnProgram(file, argv.slice(1), { cwd, env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    child.on("error", error => done({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on("close", code => done({ code, stdout, stderr }));
});
/** The signature of a function or an extern in lsc's report. */
function signatureOf(entry) {
    const params = Array.isArray(entry.params) ? entry.params.map((param, index) => ({ name: typeof param?.name === "string" ? param.name : `#${index + 1}`, ...param?.type === undefined ? {} : { type: param.type } })) : undefined;
    const positions = Array.isArray(entry.tsParams) ? entry.tsParams.map(position => ({ kind: typeof position?.kind === "string" ? position.kind : "", binds: strings(position?.binds) ? position.binds : [] })) : undefined;
    return { ...params === undefined ? {} : { params }, ...positions === undefined ? {} : { positions }, ...entry.returnTy === undefined ? {} : { result: entry.returnTy } };
}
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
    const types = new Map();
    for (const entry of Array.isArray(report.typeDecls) ? report.typeDecls : [])
        if (typeof entry?.name === "string")
            types.set(entry.name, entry);
    const functions = [];
    const signatures = new Map();
    const typed = new Map();
    for (const entry of report.functions) {
        if (typeof entry?.name !== "string")
            return "a function in its report has no name";
        functions.push(entry.name);
        const own = signatureOf(entry);
        signatures.set(entry.name, own);
        const annotations = Array.isArray(entry.typeAnnotations) ? entry.typeAnnotations : [];
        const names = new Set([...(own.params ?? []).map(param => param.name), "\\result"]);
        // One per name: lsc reports a line before the function and the same line in its body each.
        const named = new Map();
        for (const annotation of annotations)
            if (typeof annotation?.name === "string" && typeof annotation.type === "string" && names.has(annotation.name) && !named.has(annotation.name))
                named.set(annotation.name, annotation.type);
        typed.set(entry.name, [...named].map(([name, type]) => ({ name, type })));
    }
    const externs = [];
    for (const entry of report.externs) {
        if (typeof entry?.qualified !== "string" || !strings(entry.requires) || !strings(entry.ensures))
            return "an extern in its report has no name or contract";
        externs.push({ qualified: entry.qualified, flat: typeof entry.flat === "string" ? entry.flat : entry.qualified.replace(/\./g, "_"), requires: entry.requires, ensures: entry.ensures, signature: signatureOf(entry) });
    }
    return { functions, signatures, typed, externs, types };
}
/** The declarations compared for each exporter and importer, by name: what `typeDifference` found, kept as long as the reports are. */
const comparedDeclarations = new WeakMap();
const declarationsCompared = (exporter, importer) => {
    const byImporter = comparedDeclarations.get(exporter) ?? new WeakMap();
    comparedDeclarations.set(exporter, byImporter);
    const declarations = byImporter.get(importer) ?? new Map();
    byImporter.set(importer, declarations);
    return declarations;
};
/**
 * Why two Lean types lsc reports, `there` in the definition's file and `here` in the importing file's, may not be the
 * same type, or nothing when they are: the same structure, where a `user` type names a declaration of each file's Lean
 * (`typeDecls`) that is the same in both, field by field and recursively. A `user` type a file declares nowhere in its
 * report can't be shown the same. The declarations' TypeScript spellings (`tsType`) aren't compared, only lsc's types.
 *
 * Each pair of declarations is walked once for an exporter and importer (`declarationsCompared`). One still being walked,
 * reached again through a cycle, is taken as the same; so a pair found the same during a comparison that ends
 * different may have rested on that, and is forgotten. A difference never rests on one, and is kept.
 */
function typeDifference(there, here, exporter, importer) {
    const declarations = declarationsCompared(exporter, importer);
    const tentative = [];
    const walk = (there, here) => {
        if (Array.isArray(there) || Array.isArray(here)) {
            if (!Array.isArray(there) || !Array.isArray(here) || there.length !== here.length)
                return "of another shape";
            for (const [index, item] of there.entries()) {
                const why = walk(item, here[index]);
                if (why !== undefined)
                    return why;
            }
            return undefined;
        }
        if (typeof there !== "object" || there === null || typeof here !== "object" || here === null)
            return there === here ? undefined : "of another shape";
        const a = there;
        const b = here;
        if (a.kind === "user" && b.kind === "user" && typeof a.name === "string" && a.name === b.name) {
            const name = a.name;
            if (declarations.has(name))
                return declarations.get(name);
            const mine = exporter.types.get(name);
            const theirs = importer.types.get(name);
            let why = `whose declaration of ${name} lsc's report doesn't give in both files`;
            if (mine !== undefined && theirs !== undefined) {
                declarations.set(name, undefined);
                tentative.push(name);
                why = walk(mine, theirs) === undefined ? undefined : `whose ${name} the two files' Lean declares otherwise`;
            }
            declarations.set(name, why);
            return why;
        }
        const keys = (record) => Object.keys(record).filter(key => key !== "tsType").sort();
        if (JSON.stringify(keys(a)) !== JSON.stringify(keys(b)))
            return "of another shape";
        for (const key of keys(a)) {
            const why = walk(a[key], b[key]);
            if (why !== undefined)
                return why;
        }
        return undefined;
    };
    const why = walk(there, here);
    if (why !== undefined)
        for (const name of tentative)
            if (declarations.get(name) === undefined)
                declarations.delete(name);
    return why;
}
/**
 * Why the importing file's opaque `extern` may not be the definition of `name` in `exporter` that the proof there
 * proves, or nothing when it is: each parameter or result a `//@ type` line types; and unless lsc's two reports show the
 * same Lean type for each argument and the result, the gate grants no proof. Arguments are matched by place, since the
 * call's signature may name them otherwise; a destructured argument binds names the call's signature doesn't have, so
 * it can't be compared, and isn't proved. So the gate proves an import only on the evidence of both reports.
 */
function typedImport(extern, exporter, importer, name) {
    const own = exporter.signatures.get(name) ?? {};
    const typed = exporter.typed.get(name) ?? [];
    const differs = typed.map(entry => `where //@ type gives ${entry.name === "\\result" ? "its result" : `its parameter ${entry.name}`} the type ${entry.type}`);
    const theirs = extern.signature;
    const arguments_ = (count) => `${count} argument${count === 1 ? "" : "s"}`;
    const show = (type) => JSON.stringify(type);
    if (own.positions === undefined || own.params === undefined || theirs.params === undefined)
        differs.push("whose arguments lsc's report doesn't list for both the definition and the call, so the gate can't compare them");
    else if (own.positions.length !== theirs.params.length)
        differs.push(`which takes ${arguments_(own.positions.length)} there, not ${arguments_(theirs.params.length)} as here`);
    else
        own.positions.forEach((position, index) => {
            if (position.kind !== "simple" && position.kind !== "rest") {
                differs.push(`whose argument ${index + 1} is destructured (${position.binds.join(", ")}), which the gate can't compare with the call's: take it whole and read its fields in the body`);
                return;
            }
            const param = own.params.find(candidate => candidate.name === position.binds[0]);
            if (param === undefined) {
                differs.push(`whose argument ${index + 1} lsc's report doesn't name, so the gate can't compare it`);
                return;
            }
            if (typed.some(entry => entry.name === param.name))
                return;
            const other = theirs.params[index];
            if (param.type === undefined || other.type === undefined) {
                differs.push(`whose parameter ${param.name} (argument ${index + 1}) lsc's report gives no Lean type on both sides, so the gate can't compare it`);
                return;
            }
            const why = typeDifference(param.type, other.type, exporter, importer);
            if (why !== undefined)
                differs.push(`where its parameter ${param.name} (argument ${index + 1}) is ${show(param.type)}, not ${show(other.type)} as here, ${why}`);
        });
    if (!typed.some(entry => entry.name === "\\result")) {
        if (own.result === undefined || theirs.result === undefined)
            differs.push("whose result lsc's report gives no Lean type on both sides, so the gate can't compare it");
        else {
            const why = typeDifference(own.result, theirs.result, exporter, importer);
            if (why !== undefined)
                differs.push(`where its result is ${show(own.result)}, not ${show(theirs.result)} as here, ${why}`);
        }
    }
    return { typed: typed.length > 0, differs };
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
 * The TypeScript compiler the pinned lsc translates with, from the lemmascript package pdd-kit installed (`lscPackage`):
 * lsc reads TypeScript through ts-morph, which carries it, so the gate parses and resolves imports exactly as lsc's own
 * compiler does. Undefined when that package isn't installed there.
 */
function lscTypeScript(env = process.env) {
    try {
        const { entry, morph } = lscPackage(lscPin.version, lscHome(env));
        return createRequire(entry)(morph).ts;
    }
    catch {
        return undefined;
    }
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
/**
 * `work` on each of `items`, at most `jobs` at once (a whole number from 1; anything else is 1), with its results in the
 * items' order. When one item's work throws, no more start, and it throws that error once the work already started has
 * ended, cleanup included. It throws unless every item's work finished, so no item is ever left out.
 */
async function eachAtMost(items, jobs, work) {
    const limit = Number.isFinite(jobs) && jobs >= 1 ? Math.floor(jobs) : 1;
    const results = [];
    let next = 0;
    let finished = 0;
    let failure;
    const worker = async () => {
        while (failure === undefined && next < items.length) {
            const index = next++;
            try {
                results[index] = await work(items[index]);
                finished++;
            }
            catch (error) {
                failure ??= { error };
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    if (failure !== undefined)
        throw failure.error;
    if (finished !== items.length)
        throw new Error(`${finished} of ${items.length} files' accounts finished`);
    return results;
}
/**
 * lsc reads every TypeScript file of the project, so while one refute check's lsc gen runs, no other scratch copy may
 * be there to read or vanish: the copies' lsc gen runs take turns, and each copy is there only for its own.
 */
let lscGenTurn = Promise.resolve();
function inTurn(work) {
    const turn = lscGenTurn.then(work, work);
    lscGenTurn = turn.catch(() => undefined);
    return turn;
}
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
    // The pinned lsc pdd-kit installed, run by this Node.js: never an lsc on PATH.
    let lsc;
    try {
        lsc = lscPackage(lscPin.version, lscHome()).entry;
    }
    catch (error) {
        fail(`PROBLEM    the pinned lsc can't run, so nothing lsc assumes can be read: ${error instanceof Error ? error.message : String(error)}`);
    }
    const typescript = options.typescript ?? lscTypeScript();
    const resolutions = new Map();
    let missingTypeScript = false;
    const needTypeScript = (why) => {
        if (typescript === undefined && !missingTypeScript) {
            missingTypeScript = true;
            fail(`PROBLEM    TypeScript's compiler, which the pinned lsc carries, can't be loaded, so ${why} can't be read`);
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
        if (lsc === undefined)
            continue;
        const result = await run([process.execPath, lsc, "extract", file], root, env);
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
            // The copy goes beside the file, where lsc reads the file's imports and settings from, under a name no one can know
            // before. Opening it with "wx" is what makes it the check's own: from then on it is removed, however the write or
            // lsc goes; a refused open leaves whatever was there. The name doesn't hold the file's, so a file whose name is near
            // the system's limit still has room for its copy.
            const copy = join(dirname(file), `.pdd-kit-noverify-${randomBytes(8).toString("hex")}.ts`);
            const owned = await open(copy, "wx");
            try {
                try {
                    await owned.writeFile(source.lines.map(line => line.replace(/^([ \t]*)\/\/@ verify\b/, "$1//  verify")).join("\n"));
                }
                finally {
                    await owned.close();
                }
                const all = await run([process.execPath, lsc, "extract", copy], root, env);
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
            const proved = input !== undefined && name !== undefined && name !== "default" && extracted.get(input)?.functions.includes(name) === true;
            const which = checkedAs !== undefined && input === undefined
                ? `which this gate checks only as ${show(checkedAs)}, another name of that source, which reads its own imports from where that name puts it`
                : "which no file this gate checks proves";
            // The importing file's Lean takes the function as an opaque over its TypeScript types, and its contract as an axiom
            // over every value of them: a binder the definition gives another type, as a //@ type line does (nat for a
            // number), makes that axiom say what the proof never covered, which can prove anything (upstream LemmaScript#469).
            const mismatch = proved ? typedImport(extern, extracted.get(input), report, name) : { typed: false, differs: [] };
            if (mismatch.differs.length)
                fail(`IMPORT     ${show(file)}${binding === undefined ? "" : `:${binding.line}`}  imports ${extern.qualified} from ${show(input)}, ${mismatch.differs.join(", ")}: lsc's opaque ${extern.flat} here takes the types the call declares, and its axiom ${extern.flat}_spec holds for every value of them, so unless lsc shows they are the definition's, it can prove what the proof there never covered. ${mismatch.typed ? "Drop the //@ type line and state the bound as a //@ requires, or don't import the function" : "Declare the function's parameters and result alike in both files, with no destructured parameter and no alias lsc types otherwise, or don't import the function"}`);
            else if (proved)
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
            const git = resolveProgram("git");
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
    // Lean's own account of each file's built modules, one file at a time in each Lean run: a SPOT file's types declare
    // the opaque functions its code file defines, so the two can't load into one environment. The files' runs go side by
    // side, at most `jobs` at once, and their lines come out in the files' order.
    const accounts = await eachAtMost(files, options.jobs ?? 1, async (file) => {
        const account = { lines: [], problems: 0 };
        const failed = (line) => { account.problems++; account.lines.push(line); };
        const report = extracted.get(file);
        if (report === undefined)
            return account;
        const pkg = await lakePackage(file, root);
        if (pkg === undefined) {
            failed(`PROBLEM    ${show(file)} has no Lake package (no lakefile beside its package.json), so Lean's audit can't read its proof`);
            return account;
        }
        const base = file.replace(/\.[cm]?ts$/, "");
        const modules = [];
        for (const part of leanParts)
            if (await readFile(`${base}.${part}.lean`).then(() => true, () => false))
                modules.push(`«${basename(base)}.${part}»`);
        const lean = await pinnedLeanEnvironment(pkg, env);
        if ("problem" in lean) {
            failed(`PROBLEM    Lean's audit of ${show(file)} didn't run: ${lean.problem}`);
            return account;
        }
        const audit = await run([lean.lake, "env", lean.lean, "--run", options.auditProgram, ...modules], pkg, lean.env);
        const parsed = parseLeanAudit(audit.stdout, modules);
        if (audit.code !== 0)
            failed(`PROBLEM    Lean's audit of ${show(file)} exited ${audit.code ?? "without starting"}: ${(audit.stderr || "").trim().split("\n").slice(-3).join(" ")}`);
        for (const problem of parsed.problems)
            failed(`PROBLEM    Lean's audit of ${show(file)}: ${problem}`);
        const byName = new Map(parsed.constants.map(constant => [constant.name, constant]));
        /** The axioms lsc writes for the externs it assumes, as `<module>\0<name>`. */
        const generated = new Set(report.externs.filter(extern => extern.requires.length || extern.ensures.length).map(extern => `«${basename(base)}.types»\0${extern.flat}_spec`));
        for (const name of report.functions) {
            const theorem = byName.get(`${name}.spec`);
            const triple = byName.get(`${name}.spec_triple`);
            if (theorem?.kind === "theorem" && triple?.kind === "def" && parsed.states.get(theorem.name) === triple.name)
                account.lines.push(`proved     ${name}  ${show(file)}  ${theorem.module} proves ${name}.spec, the generated ${name}.spec_triple`);
            else
                failed(`NO PROOF   ${name}  ${show(file)}  no theorem ${name}.spec states the generated ${name}.spec_triple: write prove_correct ${name} in its .proof.lean`);
        }
        const externAxioms = [...new Set([...generated].map(entry => entry.split("\0")[1]))];
        for (const constant of parsed.constants) {
            const externAxiom = generated.has(`${constant.module}\0${constant.name}`);
            if (!passesGate(constant.axioms, externAxioms, constant.kind, externAxiom, constant.extern, constant.implemented_by !== null)) {
                failed(`LEAN       ${constant.module} ${constant.kind} ${constant.user_name}: ${escapes(constant, externAxioms, externAxiom).join("; ")}`);
            }
        }
        const refuted = refutes.get(file);
        if (refuted !== undefined)
            for (const result of await refuteCheck({ file, source: sources.get(file), refutes: refuted, root, pkg, lean, lsc: lsc, run, env, show, typescript }))
                if (result.ok)
                    account.lines.push(result.line);
                else
                    failed(result.line);
        return account;
    });
    for (const account of accounts) {
        lines.push(...account.lines);
        problems += account.problems;
    }
    lines.push(verdict(problems));
    return { text: lines.join("\n"), ok: problems === 0 };
}
/** Why one audited constant fails the gate, whatever comment the source has: `externAxioms` are the axioms lsc wrote for externs, and `externAxiom` whether the constant is one. */
function escapes(constant, externAxioms, externAxiom) {
    const why = [];
    if (constant.axioms.includes("sorryAx"))
        why.push("it depends on sorryAx, a proof left open");
    const native = constant.axioms.filter(isNativeAxiom);
    if (native.length)
        why.push(`native_decide trusts the compiler: ${native.join(", ")}`);
    const other = constant.axioms.filter(axiom => axiom !== "sorryAx" && !isNativeAxiom(axiom) && !isAllowedAxiom(axiom, externAxioms));
    if (other.length)
        why.push(`it depends on an axiom lsc didn't write for an extern: ${other.join(", ")}`);
    if (constant.kind === "axiom" && !externAxiom)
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
 * lines, which are left out. Lake names the file by its real path, which differs from `path` when a link is on the way (as
 * macOS's /var is to /private/var), so a message is about `path` when it names either. `elsewhere` holds the errors Lean
 * reports about any other file, each with its file's name, which no account of `path` may pass over; other files'
 * information and warnings are left out. `malformed` when a line about `path` doesn't have the shape Lean gives a
 * message, so what Lean said can't be read.
 */
function leanMessages(stdout, path) {
    const names = new Set([path]);
    try {
        names.add(realPathAsStored(path));
    }
    catch {
        // A file that is gone has no real path: only its own name names it.
    }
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
        if (typeof message?.fileName !== "string" || !names.has(message.fileName)) {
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
/** The syntax kind the pinned Lean gives Velvet's `prove_correct` command, as the program below prints it. */
const proveCorrectKind = "commandProve_correct_By_";
/**
 * The commands that can scope a `prove_correct` with `in` and that Lean's tactics take as well, as `set_option … in` and
 * `open … in` a tactic: the check carries them onto each attempt it builds from that proof's script.
 */
const carriedKinds = new Set(["Lean.Parser.Command.set_option", "Lean.Parser.Command.open"]);
/**
 * The Lean program the check reads a proof file's commands with, as `lake env lean --run <program> <kind> <file> <module>
 * [<import>=<module>...]`. It imports what the file's header does, each `<import>` as its `<module>`, and `<module>` too
 * when the header doesn't. It then parses the file one command at a time, as Lean's frontend does: each with the
 * environment and scope the commands before it left. It elaborates every command but those of syntax kind `<kind>`, so the
 * commands after one parse with the syntax, notation and `open`s it declares. Its first JSON line gives the byte after
 * the header's last token (0 when it has none), the range of each import it read as another module, with that module,
 * and whether it added `<module>`, which it imports after the header's own. Each next line is a command: the commands its `in`s chain (`a in b in c` as `a`, `b` and `c`), each with
 * its syntax kind and the UTF-8 byte range of its source, and for a command of `<kind>` the ranges of its arguments too.
 * The last line counts the commands. The first error Lean reports reading the file, or elaborating a command it
 * elaborates, is printed in their place, with its line, and the program exits 1.
 */
const commandsProgram = [
    "import Lean",
    "open Lean Elab",
    "",
    "/-- `stx`'s source, as the UTF-8 byte offsets of its first token's first byte and of the byte after its last token. -/",
    "def range (stx : Syntax) : Json :=",
    "  match stx.getPos?, stx.getTailPos? with",
    "  | some start, some stop => toJson [start.byteIdx, stop.byteIdx]",
    "  | _, _ => Json.null",
    "",
    "/-- The commands `a in b in c` chains, in order: `a`, `b` and `c`. Any other command alone. -/",
    "partial def chained (stx : Syntax) : Array Syntax :=",
    "  if stx.isOfKind ``Parser.Command.in then chained stx[0] ++ chained stx[2] else #[stx]",
    "",
    "/-- An error Lean reports, as the line it prints. -/",
    "def failed (message : Message) : IO Json := do",
    "  return Json.mkObj [(\"error\", Json.mkObj [(\"line\", toJson message.pos.line), (\"column\", toJson message.pos.column), (\"text\", toJson (← message.data.toString))])]",
    "",
    "def main (args : List String) : IO UInt32 := do",
    "  let proof :: path :: required :: renames := args",
    "    | IO.eprintln \"usage: lean --run PddKitCommands.lean <the syntax kind of the commands to leave out> <file> <a module it imports> [<module>=<the module to import for it>...]\"; return 2",
    "  unsafe enableInitializersExecution",
    "  let input ← IO.FS.readFile path",
    "  let inputCtx := Parser.mkInputContext input path",
    "  let (header, start, messages) ← Parser.parseHeader inputCtx",
    "  let mapping := renames.filterMap fun rename => match rename.splitOn \"=\" with",
    "    | [source, target] => some (Name.mkSimple source, target)",
    "    | _ => none",
    "  let renamed := header.raw[2].getArgs.filterMap fun stx => do",
    "    let name ← (stx.getArgs.filter (·.isIdent)).back?",
    "    (mapping.lookup name.getId).map fun target => Json.mkObj [(\"range\", range name), (\"module\", toJson target)]",
    "  let imports := (headerToImports header).map fun i => { i with module := ((mapping.lookup i.module).map Name.mkSimple).getD i.module }",
    "  let added := !imports.any (·.module == Name.mkSimple required)",
    "  let (env, messages) ← processHeaderCore (HeaderSyntax.startPos header) (if added then imports.push { module := Name.mkSimple required } else imports) (HeaderSyntax.isModule header) {} messages inputCtx",
    "  if let some message := messages.toList.find? (·.severity == .error) then",
    "    IO.println (← failed message).compress",
    "    return 1",
    "  IO.println (Json.mkObj [(\"header\", toJson ((header.raw.getTailPos?.map (·.byteIdx)).getD 0)), (\"renamed\", toJson renamed), (\"added\", toJson added)]).compress",
    "  let mut state := Command.mkState env {} {}",
    "  let mut parser := start",
    "  let mut count := 0",
    "  repeat",
    "    let scope := state.scopes.head!",
    "    let context : Parser.ParserModuleContext := { env := state.env, options := scope.opts, currNamespace := scope.currNamespace, openDecls := scope.openDecls }",
    "    let (command, next, parsed) := Parser.parseCommand inputCtx context parser {}",
    "    if let some message := parsed.toList.find? (·.severity == .error) then",
    "      IO.println (← failed message).compress",
    "      return 1",
    "    if Parser.isTerminalCommand command then break",
    "    let parts := chained command",
    "    let last := parts.back!",
    "    let shown := parts.map fun part => Json.mkObj [(\"kind\", toJson part.getKind.toString), (\"range\", range part)]",
    "    count := count + 1",
    "    if last.getKind.toString == proof then",
    "      IO.println (Json.mkObj [(\"parts\", toJson shown), (\"args\", toJson (last.getArgs.map range))]).compress",
    "    else",
    "      IO.println (Json.mkObj [(\"parts\", toJson shown)]).compress",
    "      let context : Command.Context := { fileName := path, fileMap := inputCtx.fileMap, cmdPos := parser.pos, snap? := none, cancelTk? := none }",
    "      match ← EIO.toIO' (((Command.elabCommandTopLevel command : Command.CommandElabM Unit) context).run state) with",
    "      | .ok ((), after) =>",
    "        if let some message := after.messages.reportedPlusUnreported.toList.find? (·.severity == .error) then",
    "          IO.println (← failed message).compress",
    "          return 1",
    "        state := after",
    "      | .error (error : Exception) =>",
    "        IO.println (Json.mkObj [(\"error\", Json.mkObj [(\"text\", toJson (← error.toMessageData.toString))])]).compress",
    "        return 1",
    "    parser := next",
    "  IO.println (Json.mkObj [(\"commands\", toJson count)]).compress",
    "  return 0",
];
/**
 * The test's `.proof.lean`, `text`, as the check reads it, cut where Lean's reading of its commands, `read`, says, with
 * each import Lean read as another module naming that module, and the import Lean added, `required`, after the header's
 * own, where Lean imports it (`header`). It keeps the header and every command but the
 * `prove_correct` blocks, each whole with the commands its `in`s chain, as lines. Each block
 * gives its name, its tactic script, and the `set_option` and `open` commands that scope it, which an attempt from its
 * script carries. A block scoped by any other command is a problem, at that command's byte: Lean's tactics have no form
 * of it, so the attempt can't carry it.
 */
function proofParts(text, header, required, read) {
    const bytes = Buffer.from(text, "utf8");
    const slice = ([start, stop]) => bytes.subarray(start, stop).toString("utf8");
    /** The source from `range`, after spaces as wide as what comes before it on its line, so its own lines keep their columns. */
    const lines = (range) => {
        const line = range[0] === 0 ? 0 : bytes.lastIndexOf(0x0a, range[0] - 1) + 1;
        return `${" ".repeat([...slice([line, range[0]])].length)}${slice(range)}`.split("\n");
    };
    const kept = [];
    const scripts = [];
    let from = 0;
    const edits = [
        ...header.renamed.map(({ range, module }) => ({ range, text: `«${module}»` })),
        ...header.added ? [{ range: [header.end, header.end], text: header.end === 0 ? `import «${required}»\n` : `\nimport «${required}»` }] : [],
    ];
    for (const { range, text } of edits) {
        if (range[0] < from || range[1] > bytes.length)
            return { problem: "Lean's reading of it gives imports that overlap or run past its end", at: range[0] };
        kept.push(bytes.subarray(from, range[0]), Buffer.from(text, "utf8"));
        from = range[1];
    }
    for (const command of read) {
        const block = command.parts.at(-1);
        if (block.kind !== proveCorrectKind)
            continue;
        const [start, stop] = [command.parts[0].range[0], block.range[1]];
        if (start < from || stop > bytes.length)
            return { problem: "Lean's reading of it gives commands that overlap or run past its end", at: start };
        const scope = command.parts.slice(0, -1);
        const other = scope.find(part => !carriedKinds.has(part.kind));
        if (other !== undefined)
            return { problem: `\`${shown(slice(other.range))}\` scopes a prove_correct, and an attempt from its script can't carry it, since Lean's tactics have only \`set_option … in\` and \`open … in\`: write it inside the proof, or for the whole file`, at: other.range[0] };
        const name = command.args?.[1];
        const script = command.args?.[3];
        if (!name || !script)
            return { problem: "Lean's reading of it gives a prove_correct without its name and script", at: start };
        kept.push(bytes.subarray(from, start));
        from = stop;
        scripts.push({ name: slice(name), scope: scope.map(part => lines(part.range)), script: lines(script) });
    }
    kept.push(bytes.subarray(from));
    return { kept: Buffer.concat(kept).toString("utf8").split("\n"), scripts };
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
 * attempt's work doesn't use up the next one's. An attempt's budget is the one its options give: Lean's tactic
 * `set_option maxHeartbeats … in`, which an attempt carries from the proof it comes from, changes the option and not the
 * budget, so `pdd_kit_attempt` sets the budget from the option.
 */
const attemptTactic = [
    "open Lean Elab Tactic in",
    "elab \"pdd_kit_attempt \" t:tactic : tactic => do",
    "  let saved ← saveState",
    "  let log ← Core.getMessageLog",
    "  let goals ← getGoals",
    "  Core.setMessageLog {}",
    "  let budget := Core.getMaxHeartbeats (← getOptions)",
    "  let ok ← withTheReader Core.Context (fun context => { context with maxHeartbeats := budget }) <| withCurrHeartbeats <| tryCatchRuntimeEx",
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
 * ones do. Lean then reads the test's `.proof.lean` command by command (`commandsProgram`), and one Lean run checks every
 * refuted SPOT: after the proof file's imports and commands, without its `prove_correct` blocks (each cut whole, with the
 * commands that scope it with `in`), each refuted SPOT's `prove_correct` tries the attempts in turn (grind; simp with the
 * contracts the scratch types state, and decide; each SPOT's own script, with the SPOT's name changed to the refuted
 * one's, under the `set_option` and `open` commands that scope its proof), each through `pdd_kit_attempt`, and last runs
 * a bare `velvet_vcgen` and fails with a marker holding a fresh random nonce. A block with no error means Lean proved
 * it: NOT REFUTED. A block whose every error is that marker, at that `fail`, means every attempt failed where the claim
 * was reached: refuted. Anything else, and any failure on the way, is a problem. It removes only the files it made.
 */
async function refuteCheck(options) {
    const { file, source, root, pkg, lean, lsc, run, env, show } = options;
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
    const folder = await mkdtemp(join(tmpdir(), "pdd-kit-refute-"));
    const ownModule = new RegExp(`«${escaped(own)}\\.(types|spec|def)»`, "g");
    /** An import line with the test file's own modules named as the scratch copy's. */
    const mapped = (line) => /^import\s/.test(line) ? line.replace(ownModule, `«${stem}.$1»`) : line;
    try {
        if (Object.values(paths).some(path => existsSync(path)))
            return whole(`${show(paths.ts)} or a file named after it is already there`);
        const copy = refuteCopy(source, new Set(options.refutes.map(refute => refute.skip)), options.typescript);
        if ("problem" in copy)
            return whole(copy.problem);
        const spec = await readFile(ownFile("spec"), "utf8").catch(() => undefined);
        if (spec !== undefined) {
            await writeFile(paths.spec, spec.split("\n").map(mapped).join("\n"), { flag: "wx" });
            created.push(paths.spec);
        }
        // The copy is there only while its own lsc gen runs, alone; lake builds what lsc wrote, never the copy.
        const gen = await inTurn(async () => {
            await writeFile(paths.ts, copy.text, { flag: "wx" });
            try {
                return await run([process.execPath, lsc, "gen", "--backend=lean", paths.ts], root, env);
            }
            finally {
                await rm(paths.ts, { force: true });
            }
        });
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
        const text = (await readFile(ownFile("proof"), "utf8").catch(() => "")).replace(/\r\n/g, "\n");
        /** Where the proof file holds the 1-based `line`. */
        const at = (line) => line === undefined ? show(ownFile("proof")) : `${show(ownFile("proof"))}:${line}`;
        const program = join(folder, "PddKitCommands.lean");
        const reading = join(folder, `${stem}.proof.lean`);
        await writeFile(program, commandsProgram.join("\n"));
        await writeFile(reading, text);
        // Lean reads the header's imports of the test's own modules as the scratch copy's, and imports the copy's def when the header doesn't.
        const imports = ["types", "spec", "def"].map(part => `${own}.${part}=${stem}.${part}`);
        const commands = await run([lean.lake, "env", lean.lean, "--run", program, proveCorrectKind, reading, `${stem}.def`, ...imports], pkg, { ...leanEnv, LC_ALL: "C" });
        const commandsRead = readLeanCommands(commands.stdout);
        if (commandsRead.error !== undefined)
            return whole(`Lean stops reading ${at(commandsRead.error.line)}: ${shown(commandsRead.error.text)}`);
        if (commandsRead.unread.length || commandsRead.header === undefined || commandsRead.count !== commandsRead.records.length)
            return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, isn't whole: ${commandsRead.unread.length ? `it printed ${shown(commandsRead.unread[0])}` : "it doesn't open with the file's header and close with the count of its commands"}`);
        if (commands.code !== 0)
            return whole(`Lean's reading of ${show(ownFile("proof"))}, command by command, exited ${commands.code ?? "without starting"}: ${tail(commands)}`);
        const parts = proofParts(text, commandsRead.header, `${stem}.def`, commandsRead.records);
        if ("problem" in parts)
            return whole(`${at(Buffer.from(text, "utf8").subarray(0, parts.at).toString("utf8").split("\n").length)}: ${parts.problem}`);
        const { kept, scripts } = parts;
        const types = await readFile(paths.types, "utf8").catch(() => "");
        const axioms = [...new Set([...types.matchAll(/^(?:@\[[^\]\n]*\]\s*)?axiom\s+([^\s({:]+)/gm)].map(match => match[1]))];
        const mirrors = new Set([...types.matchAll(/^def\s+([^\s({:]+)/gm)].map(match => match[1]));
        const nonce = randomBytes(8).toString("hex");
        const marker = `pdd-kit refute ${nonce} unproved`;
        const check = [...kept, "", ...attemptTactic, ""];
        /** Each attempt at proving `name`: grind; simp with the contracts the scratch types state; each SPOT's own script, as `name`'s, under the commands that scope that SPOT's proof. */
        const attemptsAt = (name) => {
            const pure = mirrors.has(name) ? [`Pure.${name}`] : [];
            const lemmas = [...pure, ...axioms];
            const vcgen = `velvet_vcgen [${name}] with (expose_names; try finish)`;
            const attempts = [
                [vcgen, `all_goals (first | grind${pure.length ? ` | (simp only [Pure.${name}] at *; grind)` : ""})`],
                [vcgen, `all_goals (try simp (config := { decide := true })${lemmas.length ? ` [${lemmas.join(", ")}]` : ""} at *)`, "all_goals (first | grind | decide)"],
            ].map(script => ({ scope: [], script }));
            const seen = new Set(attempts.map(attempt => JSON.stringify(attempt)));
            for (const { name: spot, scope, script } of scripts) {
                const adapted = { scope: scope.map(command => command.map(line => renamed(line, spot, name))), script: indented(script.map(line => renamed(line, spot, name)), 0) };
                if (seen.has(JSON.stringify(adapted)))
                    continue;
                seen.add(JSON.stringify(adapted));
                attempts.push(adapted);
            }
            return attempts;
        };
        /**
         * One block: `head`, then `first` over the attempts, each through pdd_kit_attempt under the commands that scope it, as
         * Lean's tactics `set_option … in` and `open … in`, and last `reach` failing with the marker. Its lines, and the
         * marker's line and column.
         */
        const block = (head, attempts, reach) => {
            const start = check.length + 1;
            check.push(head, "  first");
            for (const { scope, script } of attempts) {
                const opening = [...scope.flatMap(command => indented(command, 6).map((line, index, all) => index === all.length - 1 ? `${line} in` : line)), "      pdd_kit_attempt ("];
                check.push(`    | ${opening[0].slice(6)}`, ...opening.slice(1), ...indented(script, 8), "      )");
            }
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
        const spot = scripts.find(entry => !refutes.some(refute => refute.name === entry.name))?.name;
        const theorem = spot === undefined ? `pddKitControl_${nonce}` : `${spot}.spec`;
        const control = spot === undefined ? block(`theorem ${theorem} : True := by`, [{ scope: [], script: ["trivial"] }], []) : block(`prove_correct ${spot} by`, attemptsAt(spot), [`velvet_vcgen [${spot}]`]);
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

// backends/fstar-kit/fstar-unicode.ts
const module_backends_fstar_kit_fstar_unicode = (() => {
/*
 * Copied from F* (https://github.com/FStarLang/FStar), src/parser/FStarC.Parser.Unicode.fst at the commits
 * `auditedFStarCommits` in fstar-scan-rules.ts names: its seven range tables, unchanged.
 *
 * Copyright 2008-2025 Microsoft Research
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * LICENSE-FStar.txt, beside this file in pdd-kit's source, holds a copy of the License, and so does the trust gate
 * pdd-kit writes.
 */
/**
 * The Unicode general categories F*'s lexer sorts characters outside ASCII by: lowercase, uppercase and titlecase
 * letters, other and modifier letters, space separators and math symbols. F*'s generator wrote the tables from sedlex's
 * Unicode 17.0.0 tables, so the scan sorts each character as the pinned F* does, whatever Unicode the running Node has.
 * Each is hexadecimal ranges `lo-hi`, separated by commas.
 */
const lowercaseLetters = "61-7a,b5-b5,df-f6,f8-ff,101-101,103-103,105-105,107-107,109-109,10b-10b,10d-10d,10f-10f,111-111,113-113,115-115,117-117,119-119,11b-11b,11d-11d,11f-11f,121-121,123-123,125-125,127-127,129-129,12b-12b,12d-12d,12f-12f,131-131,133-133,135-135,137-138,13a-13a,13c-13c,13e-13e,140-140,142-142,144-144,146-146,148-149,14b-14b,14d-14d,14f-14f,151-151,153-153,155-155,157-157,159-159,15b-15b,15d-15d,15f-15f,161-161,163-163,165-165,167-167,169-169,16b-16b,16d-16d,16f-16f,171-171,173-173,175-175,177-177,17a-17a,17c-17c,17e-180,183-183,185-185,188-188,18c-18d,192-192,195-195,199-19b,19e-19e,1a1-1a1,1a3-1a3,1a5-1a5,1a8-1a8,1aa-1ab,1ad-1ad,1b0-1b0,1b4-1b4,1b6-1b6,1b9-1ba,1bd-1bf,1c6-1c6,1c9-1c9,1cc-1cc,1ce-1ce,1d0-1d0,1d2-1d2,1d4-1d4,1d6-1d6,1d8-1d8,1da-1da,1dc-1dd,1df-1df,1e1-1e1,1e3-1e3,1e5-1e5,1e7-1e7,1e9-1e9,1eb-1eb,1ed-1ed,1ef-1f0,1f3-1f3,1f5-1f5,1f9-1f9,1fb-1fb,1fd-1fd,1ff-1ff,201-201,203-203,205-205,207-207,209-209,20b-20b,20d-20d,20f-20f,211-211,213-213,215-215,217-217,219-219,21b-21b,21d-21d,21f-21f,221-221,223-223,225-225,227-227,229-229,22b-22b,22d-22d,22f-22f,231-231,233-239,23c-23c,23f-240,242-242,247-247,249-249,24b-24b,24d-24d,24f-293,296-2af,371-371,373-373,377-377,37b-37d,390-390,3ac-3ce,3d0-3d1,3d5-3d7,3d9-3d9,3db-3db,3dd-3dd,3df-3df,3e1-3e1,3e3-3e3,3e5-3e5,3e7-3e7,3e9-3e9,3eb-3eb,3ed-3ed,3ef-3f3,3f5-3f5,3f8-3f8,3fb-3fc,430-45f,461-461,463-463,465-465,467-467,469-469,46b-46b,46d-46d,46f-46f,471-471,473-473,475-475,477-477,479-479,47b-47b,47d-47d,47f-47f,481-481,48b-48b,48d-48d,48f-48f,491-491,493-493,495-495,497-497,499-499,49b-49b,49d-49d,49f-49f,4a1-4a1,4a3-4a3,4a5-4a5,4a7-4a7,4a9-4a9,4ab-4ab,4ad-4ad,4af-4af,4b1-4b1,4b3-4b3,4b5-4b5,4b7-4b7,4b9-4b9,4bb-4bb,4bd-4bd,4bf-4bf,4c2-4c2,4c4-4c4,4c6-4c6,4c8-4c8,4ca-4ca,4cc-4cc,4ce-4cf,4d1-4d1,4d3-4d3,4d5-4d5,4d7-4d7,4d9-4d9,4db-4db,4dd-4dd,4df-4df,4e1-4e1,4e3-4e3,4e5-4e5,4e7-4e7,4e9-4e9,4eb-4eb,4ed-4ed,4ef-4ef,4f1-4f1,4f3-4f3,4f5-4f5,4f7-4f7,4f9-4f9,4fb-4fb,4fd-4fd,4ff-4ff,501-501,503-503,505-505,507-507,509-509,50b-50b,50d-50d,50f-50f,511-511,513-513,515-515,517-517,519-519,51b-51b,51d-51d,51f-51f,521-521,523-523,525-525,527-527,529-529,52b-52b,52d-52d,52f-52f,560-588,10d0-10fa,10fd-10ff,13f8-13fd,1c80-1c88,1c8a-1c8a,1d00-1d2b,1d6b-1d77,1d79-1d9a,1e01-1e01,1e03-1e03,1e05-1e05,1e07-1e07,1e09-1e09,1e0b-1e0b,1e0d-1e0d,1e0f-1e0f,1e11-1e11,1e13-1e13,1e15-1e15,1e17-1e17,1e19-1e19,1e1b-1e1b,1e1d-1e1d,1e1f-1e1f,1e21-1e21,1e23-1e23,1e25-1e25,1e27-1e27,1e29-1e29,1e2b-1e2b,1e2d-1e2d,1e2f-1e2f,1e31-1e31,1e33-1e33,1e35-1e35,1e37-1e37,1e39-1e39,1e3b-1e3b,1e3d-1e3d,1e3f-1e3f,1e41-1e41,1e43-1e43,1e45-1e45,1e47-1e47,1e49-1e49,1e4b-1e4b,1e4d-1e4d,1e4f-1e4f,1e51-1e51,1e53-1e53,1e55-1e55,1e57-1e57,1e59-1e59,1e5b-1e5b,1e5d-1e5d,1e5f-1e5f,1e61-1e61,1e63-1e63,1e65-1e65,1e67-1e67,1e69-1e69,1e6b-1e6b,1e6d-1e6d,1e6f-1e6f,1e71-1e71,1e73-1e73,1e75-1e75,1e77-1e77,1e79-1e79,1e7b-1e7b,1e7d-1e7d,1e7f-1e7f,1e81-1e81,1e83-1e83,1e85-1e85,1e87-1e87,1e89-1e89,1e8b-1e8b,1e8d-1e8d,1e8f-1e8f,1e91-1e91,1e93-1e93,1e95-1e9d,1e9f-1e9f,1ea1-1ea1,1ea3-1ea3,1ea5-1ea5,1ea7-1ea7,1ea9-1ea9,1eab-1eab,1ead-1ead,1eaf-1eaf,1eb1-1eb1,1eb3-1eb3,1eb5-1eb5,1eb7-1eb7,1eb9-1eb9,1ebb-1ebb,1ebd-1ebd,1ebf-1ebf,1ec1-1ec1,1ec3-1ec3,1ec5-1ec5,1ec7-1ec7,1ec9-1ec9,1ecb-1ecb,1ecd-1ecd,1ecf-1ecf,1ed1-1ed1,1ed3-1ed3,1ed5-1ed5,1ed7-1ed7,1ed9-1ed9,1edb-1edb,1edd-1edd,1edf-1edf,1ee1-1ee1,1ee3-1ee3,1ee5-1ee5,1ee7-1ee7,1ee9-1ee9,1eeb-1eeb,1eed-1eed,1eef-1eef,1ef1-1ef1,1ef3-1ef3,1ef5-1ef5,1ef7-1ef7,1ef9-1ef9,1efb-1efb,1efd-1efd,1eff-1f07,1f10-1f15,1f20-1f27,1f30-1f37,1f40-1f45,1f50-1f57,1f60-1f67,1f70-1f7d,1f80-1f87,1f90-1f97,1fa0-1fa7,1fb0-1fb4,1fb6-1fb7,1fbe-1fbe,1fc2-1fc4,1fc6-1fc7,1fd0-1fd3,1fd6-1fd7,1fe0-1fe7,1ff2-1ff4,1ff6-1ff7,210a-210a,210e-210f,2113-2113,212f-212f,2134-2134,2139-2139,213c-213d,2146-2149,214e-214e,2184-2184,2c30-2c5f,2c61-2c61,2c65-2c66,2c68-2c68,2c6a-2c6a,2c6c-2c6c,2c71-2c71,2c73-2c74,2c76-2c7b,2c81-2c81,2c83-2c83,2c85-2c85,2c87-2c87,2c89-2c89,2c8b-2c8b,2c8d-2c8d,2c8f-2c8f,2c91-2c91,2c93-2c93,2c95-2c95,2c97-2c97,2c99-2c99,2c9b-2c9b,2c9d-2c9d,2c9f-2c9f,2ca1-2ca1,2ca3-2ca3,2ca5-2ca5,2ca7-2ca7,2ca9-2ca9,2cab-2cab,2cad-2cad,2caf-2caf,2cb1-2cb1,2cb3-2cb3,2cb5-2cb5,2cb7-2cb7,2cb9-2cb9,2cbb-2cbb,2cbd-2cbd,2cbf-2cbf,2cc1-2cc1,2cc3-2cc3,2cc5-2cc5,2cc7-2cc7,2cc9-2cc9,2ccb-2ccb,2ccd-2ccd,2ccf-2ccf,2cd1-2cd1,2cd3-2cd3,2cd5-2cd5,2cd7-2cd7,2cd9-2cd9,2cdb-2cdb,2cdd-2cdd,2cdf-2cdf,2ce1-2ce1,2ce3-2ce4,2cec-2cec,2cee-2cee,2cf3-2cf3,2d00-2d25,2d27-2d27,2d2d-2d2d,a641-a641,a643-a643,a645-a645,a647-a647,a649-a649,a64b-a64b,a64d-a64d,a64f-a64f,a651-a651,a653-a653,a655-a655,a657-a657,a659-a659,a65b-a65b,a65d-a65d,a65f-a65f,a661-a661,a663-a663,a665-a665,a667-a667,a669-a669,a66b-a66b,a66d-a66d,a681-a681,a683-a683,a685-a685,a687-a687,a689-a689,a68b-a68b,a68d-a68d,a68f-a68f,a691-a691,a693-a693,a695-a695,a697-a697,a699-a699,a69b-a69b,a723-a723,a725-a725,a727-a727,a729-a729,a72b-a72b,a72d-a72d,a72f-a731,a733-a733,a735-a735,a737-a737,a739-a739,a73b-a73b,a73d-a73d,a73f-a73f,a741-a741,a743-a743,a745-a745,a747-a747,a749-a749,a74b-a74b,a74d-a74d,a74f-a74f,a751-a751,a753-a753,a755-a755,a757-a757,a759-a759,a75b-a75b,a75d-a75d,a75f-a75f,a761-a761,a763-a763,a765-a765,a767-a767,a769-a769,a76b-a76b,a76d-a76d,a76f-a76f,a771-a778,a77a-a77a,a77c-a77c,a77f-a77f,a781-a781,a783-a783,a785-a785,a787-a787,a78c-a78c,a78e-a78e,a791-a791,a793-a795,a797-a797,a799-a799,a79b-a79b,a79d-a79d,a79f-a79f,a7a1-a7a1,a7a3-a7a3,a7a5-a7a5,a7a7-a7a7,a7a9-a7a9,a7af-a7af,a7b5-a7b5,a7b7-a7b7,a7b9-a7b9,a7bb-a7bb,a7bd-a7bd,a7bf-a7bf,a7c1-a7c1,a7c3-a7c3,a7c8-a7c8,a7ca-a7ca,a7cd-a7cd,a7cf-a7cf,a7d1-a7d1,a7d3-a7d3,a7d5-a7d5,a7d7-a7d7,a7d9-a7d9,a7db-a7db,a7f6-a7f6,a7fa-a7fa,ab30-ab5a,ab60-ab68,ab70-abbf,fb00-fb06,fb13-fb17,ff41-ff5a,10428-1044f,104d8-104fb,10597-105a1,105a3-105b1,105b3-105b9,105bb-105bc,10cc0-10cf2,10d70-10d85,118c0-118df,16e60-16e7f,16ebb-16ed3,1d41a-1d433,1d44e-1d454,1d456-1d467,1d482-1d49b,1d4b6-1d4b9,1d4bb-1d4bb,1d4bd-1d4c3,1d4c5-1d4cf,1d4ea-1d503,1d51e-1d537,1d552-1d56b,1d586-1d59f,1d5ba-1d5d3,1d5ee-1d607,1d622-1d63b,1d656-1d66f,1d68a-1d6a5,1d6c2-1d6da,1d6dc-1d6e1,1d6fc-1d714,1d716-1d71b,1d736-1d74e,1d750-1d755,1d770-1d788,1d78a-1d78f,1d7aa-1d7c2,1d7c4-1d7c9,1d7cb-1d7cb,1df00-1df09,1df0b-1df1e,1df25-1df2a,1e922-1e943";
const uppercaseLetters = "41-5a,c0-d6,d8-de,100-100,102-102,104-104,106-106,108-108,10a-10a,10c-10c,10e-10e,110-110,112-112,114-114,116-116,118-118,11a-11a,11c-11c,11e-11e,120-120,122-122,124-124,126-126,128-128,12a-12a,12c-12c,12e-12e,130-130,132-132,134-134,136-136,139-139,13b-13b,13d-13d,13f-13f,141-141,143-143,145-145,147-147,14a-14a,14c-14c,14e-14e,150-150,152-152,154-154,156-156,158-158,15a-15a,15c-15c,15e-15e,160-160,162-162,164-164,166-166,168-168,16a-16a,16c-16c,16e-16e,170-170,172-172,174-174,176-176,178-179,17b-17b,17d-17d,181-182,184-184,186-187,189-18b,18e-191,193-194,196-198,19c-19d,19f-1a0,1a2-1a2,1a4-1a4,1a6-1a7,1a9-1a9,1ac-1ac,1ae-1af,1b1-1b3,1b5-1b5,1b7-1b8,1bc-1bc,1c4-1c4,1c7-1c7,1ca-1ca,1cd-1cd,1cf-1cf,1d1-1d1,1d3-1d3,1d5-1d5,1d7-1d7,1d9-1d9,1db-1db,1de-1de,1e0-1e0,1e2-1e2,1e4-1e4,1e6-1e6,1e8-1e8,1ea-1ea,1ec-1ec,1ee-1ee,1f1-1f1,1f4-1f4,1f6-1f8,1fa-1fa,1fc-1fc,1fe-1fe,200-200,202-202,204-204,206-206,208-208,20a-20a,20c-20c,20e-20e,210-210,212-212,214-214,216-216,218-218,21a-21a,21c-21c,21e-21e,220-220,222-222,224-224,226-226,228-228,22a-22a,22c-22c,22e-22e,230-230,232-232,23a-23b,23d-23e,241-241,243-246,248-248,24a-24a,24c-24c,24e-24e,370-370,372-372,376-376,37f-37f,386-386,388-38a,38c-38c,38e-38f,391-3a1,3a3-3ab,3cf-3cf,3d2-3d4,3d8-3d8,3da-3da,3dc-3dc,3de-3de,3e0-3e0,3e2-3e2,3e4-3e4,3e6-3e6,3e8-3e8,3ea-3ea,3ec-3ec,3ee-3ee,3f4-3f4,3f7-3f7,3f9-3fa,3fd-42f,460-460,462-462,464-464,466-466,468-468,46a-46a,46c-46c,46e-46e,470-470,472-472,474-474,476-476,478-478,47a-47a,47c-47c,47e-47e,480-480,48a-48a,48c-48c,48e-48e,490-490,492-492,494-494,496-496,498-498,49a-49a,49c-49c,49e-49e,4a0-4a0,4a2-4a2,4a4-4a4,4a6-4a6,4a8-4a8,4aa-4aa,4ac-4ac,4ae-4ae,4b0-4b0,4b2-4b2,4b4-4b4,4b6-4b6,4b8-4b8,4ba-4ba,4bc-4bc,4be-4be,4c0-4c1,4c3-4c3,4c5-4c5,4c7-4c7,4c9-4c9,4cb-4cb,4cd-4cd,4d0-4d0,4d2-4d2,4d4-4d4,4d6-4d6,4d8-4d8,4da-4da,4dc-4dc,4de-4de,4e0-4e0,4e2-4e2,4e4-4e4,4e6-4e6,4e8-4e8,4ea-4ea,4ec-4ec,4ee-4ee,4f0-4f0,4f2-4f2,4f4-4f4,4f6-4f6,4f8-4f8,4fa-4fa,4fc-4fc,4fe-4fe,500-500,502-502,504-504,506-506,508-508,50a-50a,50c-50c,50e-50e,510-510,512-512,514-514,516-516,518-518,51a-51a,51c-51c,51e-51e,520-520,522-522,524-524,526-526,528-528,52a-52a,52c-52c,52e-52e,531-556,10a0-10c5,10c7-10c7,10cd-10cd,13a0-13f5,1c89-1c89,1c90-1cba,1cbd-1cbf,1e00-1e00,1e02-1e02,1e04-1e04,1e06-1e06,1e08-1e08,1e0a-1e0a,1e0c-1e0c,1e0e-1e0e,1e10-1e10,1e12-1e12,1e14-1e14,1e16-1e16,1e18-1e18,1e1a-1e1a,1e1c-1e1c,1e1e-1e1e,1e20-1e20,1e22-1e22,1e24-1e24,1e26-1e26,1e28-1e28,1e2a-1e2a,1e2c-1e2c,1e2e-1e2e,1e30-1e30,1e32-1e32,1e34-1e34,1e36-1e36,1e38-1e38,1e3a-1e3a,1e3c-1e3c,1e3e-1e3e,1e40-1e40,1e42-1e42,1e44-1e44,1e46-1e46,1e48-1e48,1e4a-1e4a,1e4c-1e4c,1e4e-1e4e,1e50-1e50,1e52-1e52,1e54-1e54,1e56-1e56,1e58-1e58,1e5a-1e5a,1e5c-1e5c,1e5e-1e5e,1e60-1e60,1e62-1e62,1e64-1e64,1e66-1e66,1e68-1e68,1e6a-1e6a,1e6c-1e6c,1e6e-1e6e,1e70-1e70,1e72-1e72,1e74-1e74,1e76-1e76,1e78-1e78,1e7a-1e7a,1e7c-1e7c,1e7e-1e7e,1e80-1e80,1e82-1e82,1e84-1e84,1e86-1e86,1e88-1e88,1e8a-1e8a,1e8c-1e8c,1e8e-1e8e,1e90-1e90,1e92-1e92,1e94-1e94,1e9e-1e9e,1ea0-1ea0,1ea2-1ea2,1ea4-1ea4,1ea6-1ea6,1ea8-1ea8,1eaa-1eaa,1eac-1eac,1eae-1eae,1eb0-1eb0,1eb2-1eb2,1eb4-1eb4,1eb6-1eb6,1eb8-1eb8,1eba-1eba,1ebc-1ebc,1ebe-1ebe,1ec0-1ec0,1ec2-1ec2,1ec4-1ec4,1ec6-1ec6,1ec8-1ec8,1eca-1eca,1ecc-1ecc,1ece-1ece,1ed0-1ed0,1ed2-1ed2,1ed4-1ed4,1ed6-1ed6,1ed8-1ed8,1eda-1eda,1edc-1edc,1ede-1ede,1ee0-1ee0,1ee2-1ee2,1ee4-1ee4,1ee6-1ee6,1ee8-1ee8,1eea-1eea,1eec-1eec,1eee-1eee,1ef0-1ef0,1ef2-1ef2,1ef4-1ef4,1ef6-1ef6,1ef8-1ef8,1efa-1efa,1efc-1efc,1efe-1efe,1f08-1f0f,1f18-1f1d,1f28-1f2f,1f38-1f3f,1f48-1f4d,1f59-1f59,1f5b-1f5b,1f5d-1f5d,1f5f-1f5f,1f68-1f6f,1fb8-1fbb,1fc8-1fcb,1fd8-1fdb,1fe8-1fec,1ff8-1ffb,2102-2102,2107-2107,210b-210d,2110-2112,2115-2115,2119-211d,2124-2124,2126-2126,2128-2128,212a-212d,2130-2133,213e-213f,2145-2145,2183-2183,2c00-2c2f,2c60-2c60,2c62-2c64,2c67-2c67,2c69-2c69,2c6b-2c6b,2c6d-2c70,2c72-2c72,2c75-2c75,2c7e-2c80,2c82-2c82,2c84-2c84,2c86-2c86,2c88-2c88,2c8a-2c8a,2c8c-2c8c,2c8e-2c8e,2c90-2c90,2c92-2c92,2c94-2c94,2c96-2c96,2c98-2c98,2c9a-2c9a,2c9c-2c9c,2c9e-2c9e,2ca0-2ca0,2ca2-2ca2,2ca4-2ca4,2ca6-2ca6,2ca8-2ca8,2caa-2caa,2cac-2cac,2cae-2cae,2cb0-2cb0,2cb2-2cb2,2cb4-2cb4,2cb6-2cb6,2cb8-2cb8,2cba-2cba,2cbc-2cbc,2cbe-2cbe,2cc0-2cc0,2cc2-2cc2,2cc4-2cc4,2cc6-2cc6,2cc8-2cc8,2cca-2cca,2ccc-2ccc,2cce-2cce,2cd0-2cd0,2cd2-2cd2,2cd4-2cd4,2cd6-2cd6,2cd8-2cd8,2cda-2cda,2cdc-2cdc,2cde-2cde,2ce0-2ce0,2ce2-2ce2,2ceb-2ceb,2ced-2ced,2cf2-2cf2,a640-a640,a642-a642,a644-a644,a646-a646,a648-a648,a64a-a64a,a64c-a64c,a64e-a64e,a650-a650,a652-a652,a654-a654,a656-a656,a658-a658,a65a-a65a,a65c-a65c,a65e-a65e,a660-a660,a662-a662,a664-a664,a666-a666,a668-a668,a66a-a66a,a66c-a66c,a680-a680,a682-a682,a684-a684,a686-a686,a688-a688,a68a-a68a,a68c-a68c,a68e-a68e,a690-a690,a692-a692,a694-a694,a696-a696,a698-a698,a69a-a69a,a722-a722,a724-a724,a726-a726,a728-a728,a72a-a72a,a72c-a72c,a72e-a72e,a732-a732,a734-a734,a736-a736,a738-a738,a73a-a73a,a73c-a73c,a73e-a73e,a740-a740,a742-a742,a744-a744,a746-a746,a748-a748,a74a-a74a,a74c-a74c,a74e-a74e,a750-a750,a752-a752,a754-a754,a756-a756,a758-a758,a75a-a75a,a75c-a75c,a75e-a75e,a760-a760,a762-a762,a764-a764,a766-a766,a768-a768,a76a-a76a,a76c-a76c,a76e-a76e,a779-a779,a77b-a77b,a77d-a77e,a780-a780,a782-a782,a784-a784,a786-a786,a78b-a78b,a78d-a78d,a790-a790,a792-a792,a796-a796,a798-a798,a79a-a79a,a79c-a79c,a79e-a79e,a7a0-a7a0,a7a2-a7a2,a7a4-a7a4,a7a6-a7a6,a7a8-a7a8,a7aa-a7ae,a7b0-a7b4,a7b6-a7b6,a7b8-a7b8,a7ba-a7ba,a7bc-a7bc,a7be-a7be,a7c0-a7c0,a7c2-a7c2,a7c4-a7c7,a7c9-a7c9,a7cb-a7cc,a7ce-a7ce,a7d0-a7d0,a7d2-a7d2,a7d4-a7d4,a7d6-a7d6,a7d8-a7d8,a7da-a7da,a7dc-a7dc,a7f5-a7f5,ff21-ff3a,10400-10427,104b0-104d3,10570-1057a,1057c-1058a,1058c-10592,10594-10595,10c80-10cb2,10d50-10d65,118a0-118bf,16e40-16e5f,16ea0-16eb8,1d400-1d419,1d434-1d44d,1d468-1d481,1d49c-1d49c,1d49e-1d49f,1d4a2-1d4a2,1d4a5-1d4a6,1d4a9-1d4ac,1d4ae-1d4b5,1d4d0-1d4e9,1d504-1d505,1d507-1d50a,1d50d-1d514,1d516-1d51c,1d538-1d539,1d53b-1d53e,1d540-1d544,1d546-1d546,1d54a-1d550,1d56c-1d585,1d5a0-1d5b9,1d5d4-1d5ed,1d608-1d621,1d63c-1d655,1d670-1d689,1d6a8-1d6c0,1d6e2-1d6fa,1d71c-1d734,1d756-1d76e,1d790-1d7a8,1d7ca-1d7ca,1e900-1e921";
const titlecaseLetters = "1c5-1c5,1c8-1c8,1cb-1cb,1f2-1f2,1f88-1f8f,1f98-1f9f,1fa8-1faf,1fbc-1fbc,1fcc-1fcc,1ffc-1ffc";
const otherLetters = "aa-aa,ba-ba,1bb-1bb,1c0-1c3,294-295,5d0-5ea,5ef-5f2,620-63f,641-64a,66e-66f,671-6d3,6d5-6d5,6ee-6ef,6fa-6fc,6ff-6ff,710-710,712-72f,74d-7a5,7b1-7b1,7ca-7ea,800-815,840-858,860-86a,870-887,889-88f,8a0-8c8,904-939,93d-93d,950-950,958-961,972-980,985-98c,98f-990,993-9a8,9aa-9b0,9b2-9b2,9b6-9b9,9bd-9bd,9ce-9ce,9dc-9dd,9df-9e1,9f0-9f1,9fc-9fc,a05-a0a,a0f-a10,a13-a28,a2a-a30,a32-a33,a35-a36,a38-a39,a59-a5c,a5e-a5e,a72-a74,a85-a8d,a8f-a91,a93-aa8,aaa-ab0,ab2-ab3,ab5-ab9,abd-abd,ad0-ad0,ae0-ae1,af9-af9,b05-b0c,b0f-b10,b13-b28,b2a-b30,b32-b33,b35-b39,b3d-b3d,b5c-b5d,b5f-b61,b71-b71,b83-b83,b85-b8a,b8e-b90,b92-b95,b99-b9a,b9c-b9c,b9e-b9f,ba3-ba4,ba8-baa,bae-bb9,bd0-bd0,c05-c0c,c0e-c10,c12-c28,c2a-c39,c3d-c3d,c58-c5a,c5c-c5d,c60-c61,c80-c80,c85-c8c,c8e-c90,c92-ca8,caa-cb3,cb5-cb9,cbd-cbd,cdc-cde,ce0-ce1,cf1-cf2,d04-d0c,d0e-d10,d12-d3a,d3d-d3d,d4e-d4e,d54-d56,d5f-d61,d7a-d7f,d85-d96,d9a-db1,db3-dbb,dbd-dbd,dc0-dc6,e01-e30,e32-e33,e40-e45,e81-e82,e84-e84,e86-e8a,e8c-ea3,ea5-ea5,ea7-eb0,eb2-eb3,ebd-ebd,ec0-ec4,edc-edf,f00-f00,f40-f47,f49-f6c,f88-f8c,1000-102a,103f-103f,1050-1055,105a-105d,1061-1061,1065-1066,106e-1070,1075-1081,108e-108e,1100-1248,124a-124d,1250-1256,1258-1258,125a-125d,1260-1288,128a-128d,1290-12b0,12b2-12b5,12b8-12be,12c0-12c0,12c2-12c5,12c8-12d6,12d8-1310,1312-1315,1318-135a,1380-138f,1401-166c,166f-167f,1681-169a,16a0-16ea,16f1-16f8,1700-1711,171f-1731,1740-1751,1760-176c,176e-1770,1780-17b3,17dc-17dc,1820-1842,1844-1878,1880-1884,1887-18a8,18aa-18aa,18b0-18f5,1900-191e,1950-196d,1970-1974,1980-19ab,19b0-19c9,1a00-1a16,1a20-1a54,1b05-1b33,1b45-1b4c,1b83-1ba0,1bae-1baf,1bba-1be5,1c00-1c23,1c4d-1c4f,1c5a-1c77,1ce9-1cec,1cee-1cf3,1cf5-1cf6,1cfa-1cfa,2135-2138,2d30-2d67,2d80-2d96,2da0-2da6,2da8-2dae,2db0-2db6,2db8-2dbe,2dc0-2dc6,2dc8-2dce,2dd0-2dd6,2dd8-2dde,3006-3006,303c-303c,3041-3096,309f-309f,30a1-30fa,30ff-30ff,3105-312f,3131-318e,31a0-31bf,31f0-31ff,3400-4dbf,4e00-a014,a016-a48c,a4d0-a4f7,a500-a60b,a610-a61f,a62a-a62b,a66e-a66e,a6a0-a6e5,a78f-a78f,a7f7-a7f7,a7fb-a801,a803-a805,a807-a80a,a80c-a822,a840-a873,a882-a8b3,a8f2-a8f7,a8fb-a8fb,a8fd-a8fe,a90a-a925,a930-a946,a960-a97c,a984-a9b2,a9e0-a9e4,a9e7-a9ef,a9fa-a9fe,aa00-aa28,aa40-aa42,aa44-aa4b,aa60-aa6f,aa71-aa76,aa7a-aa7a,aa7e-aaaf,aab1-aab1,aab5-aab6,aab9-aabd,aac0-aac0,aac2-aac2,aadb-aadc,aae0-aaea,aaf2-aaf2,ab01-ab06,ab09-ab0e,ab11-ab16,ab20-ab26,ab28-ab2e,abc0-abe2,ac00-d7a3,d7b0-d7c6,d7cb-d7fb,f900-fa6d,fa70-fad9,fb1d-fb1d,fb1f-fb28,fb2a-fb36,fb38-fb3c,fb3e-fb3e,fb40-fb41,fb43-fb44,fb46-fbb1,fbd3-fd3d,fd50-fd8f,fd92-fdc7,fdf0-fdfb,fe70-fe74,fe76-fefc,ff66-ff6f,ff71-ff9d,ffa0-ffbe,ffc2-ffc7,ffca-ffcf,ffd2-ffd7,ffda-ffdc,10000-1000b,1000d-10026,10028-1003a,1003c-1003d,1003f-1004d,10050-1005d,10080-100fa,10280-1029c,102a0-102d0,10300-1031f,1032d-10340,10342-10349,10350-10375,10380-1039d,103a0-103c3,103c8-103cf,10450-1049d,10500-10527,10530-10563,105c0-105f3,10600-10736,10740-10755,10760-10767,10800-10805,10808-10808,1080a-10835,10837-10838,1083c-1083c,1083f-10855,10860-10876,10880-1089e,108e0-108f2,108f4-108f5,10900-10915,10920-10939,10940-10959,10980-109b7,109be-109bf,10a00-10a00,10a10-10a13,10a15-10a17,10a19-10a35,10a60-10a7c,10a80-10a9c,10ac0-10ac7,10ac9-10ae4,10b00-10b35,10b40-10b55,10b60-10b72,10b80-10b91,10c00-10c48,10d00-10d23,10d4a-10d4d,10d4f-10d4f,10e80-10ea9,10eb0-10eb1,10ec2-10ec4,10ec6-10ec7,10f00-10f1c,10f27-10f27,10f30-10f45,10f70-10f81,10fb0-10fc4,10fe0-10ff6,11003-11037,11071-11072,11075-11075,11083-110af,110d0-110e8,11103-11126,11144-11144,11147-11147,11150-11172,11176-11176,11183-111b2,111c1-111c4,111da-111da,111dc-111dc,11200-11211,11213-1122b,1123f-11240,11280-11286,11288-11288,1128a-1128d,1128f-1129d,1129f-112a8,112b0-112de,11305-1130c,1130f-11310,11313-11328,1132a-11330,11332-11333,11335-11339,1133d-1133d,11350-11350,1135d-11361,11380-11389,1138b-1138b,1138e-1138e,11390-113b5,113b7-113b7,113d1-113d1,113d3-113d3,11400-11434,11447-1144a,1145f-11461,11480-114af,114c4-114c5,114c7-114c7,11580-115ae,115d8-115db,11600-1162f,11644-11644,11680-116aa,116b8-116b8,11700-1171a,11740-11746,11800-1182b,118ff-11906,11909-11909,1190c-11913,11915-11916,11918-1192f,1193f-1193f,11941-11941,119a0-119a7,119aa-119d0,119e1-119e1,119e3-119e3,11a00-11a00,11a0b-11a32,11a3a-11a3a,11a50-11a50,11a5c-11a89,11a9d-11a9d,11ab0-11af8,11bc0-11be0,11c00-11c08,11c0a-11c2e,11c40-11c40,11c72-11c8f,11d00-11d06,11d08-11d09,11d0b-11d30,11d46-11d46,11d60-11d65,11d67-11d68,11d6a-11d89,11d98-11d98,11db0-11dd8,11dda-11ddb,11ee0-11ef2,11f02-11f02,11f04-11f10,11f12-11f33,11fb0-11fb0,12000-12399,12480-12543,12f90-12ff0,13000-1342f,13441-13446,13460-143fa,14400-14646,16100-1611d,16800-16a38,16a40-16a5e,16a70-16abe,16ad0-16aed,16b00-16b2f,16b63-16b77,16b7d-16b8f,16d43-16d6a,16f00-16f4a,16f50-16f50,17000-18cd5,18cff-18d1e,18d80-18df2,1b000-1b122,1b132-1b132,1b150-1b152,1b155-1b155,1b164-1b167,1b170-1b2fb,1bc00-1bc6a,1bc70-1bc7c,1bc80-1bc88,1bc90-1bc99,1df0a-1df0a,1e100-1e12c,1e14e-1e14e,1e290-1e2ad,1e2c0-1e2eb,1e4d0-1e4ea,1e5d0-1e5ed,1e5f0-1e5f0,1e6c0-1e6de,1e6e0-1e6e2,1e6e4-1e6e5,1e6e7-1e6ed,1e6f0-1e6f4,1e6fe-1e6fe,1e7e0-1e7e6,1e7e8-1e7eb,1e7ed-1e7ee,1e7f0-1e7fe,1e800-1e8c4,1ee00-1ee03,1ee05-1ee1f,1ee21-1ee22,1ee24-1ee24,1ee27-1ee27,1ee29-1ee32,1ee34-1ee37,1ee39-1ee39,1ee3b-1ee3b,1ee42-1ee42,1ee47-1ee47,1ee49-1ee49,1ee4b-1ee4b,1ee4d-1ee4f,1ee51-1ee52,1ee54-1ee54,1ee57-1ee57,1ee59-1ee59,1ee5b-1ee5b,1ee5d-1ee5d,1ee5f-1ee5f,1ee61-1ee62,1ee64-1ee64,1ee67-1ee6a,1ee6c-1ee72,1ee74-1ee77,1ee79-1ee7c,1ee7e-1ee7e,1ee80-1ee89,1ee8b-1ee9b,1eea1-1eea3,1eea5-1eea9,1eeab-1eebb,20000-2a6df,2a700-2b81d,2b820-2cead,2ceb0-2ebe0,2ebf0-2ee5d,2f800-2fa1d,30000-3134a,31350-33479";
const modifierLetters = "2b0-2c1,2c6-2d1,2e0-2e4,2ec-2ec,2ee-2ee,374-374,37a-37a,559-559,640-640,6e5-6e6,7f4-7f5,7fa-7fa,81a-81a,824-824,828-828,8c9-8c9,971-971,e46-e46,ec6-ec6,10fc-10fc,17d7-17d7,1843-1843,1aa7-1aa7,1c78-1c7d,1d2c-1d6a,1d78-1d78,1d9b-1dbf,2071-2071,207f-207f,2090-209c,2c7c-2c7d,2d6f-2d6f,2e2f-2e2f,3005-3005,3031-3035,303b-303b,309d-309e,30fc-30fe,a015-a015,a4f8-a4fd,a60c-a60c,a67f-a67f,a69c-a69d,a717-a71f,a770-a770,a788-a788,a7f1-a7f4,a7f8-a7f9,a9cf-a9cf,a9e6-a9e6,aa70-aa70,aadd-aadd,aaf3-aaf4,ab5c-ab5f,ab69-ab69,ff70-ff70,ff9e-ff9f,10780-10785,10787-107b0,107b2-107ba,10d4e-10d4e,10d6f-10d6f,10ec5-10ec5,11dd9-11dd9,16b40-16b43,16d40-16d42,16d6b-16d6c,16f93-16f9f,16fe0-16fe1,16fe3-16fe3,16ff2-16ff3,1aff0-1aff3,1aff5-1affb,1affd-1affe,1e030-1e06d,1e137-1e13d,1e4eb-1e4eb,1e6ff-1e6ff,1e94b-1e94b";
const spaceSeparators = "20-20,a0-a0,1680-1680,2000-200a,202f-202f,205f-205f,3000-3000";
const mathSymbols = "2b-2b,3c-3e,7c-7c,7e-7e,ac-ac,b1-b1,d7-d7,f7-f7,3f6-3f6,606-608,2044-2044,2052-2052,207a-207c,208a-208c,2118-2118,2140-2144,214b-214b,2190-2194,219a-219b,21a0-21a0,21a3-21a3,21a6-21a6,21ae-21ae,21ce-21cf,21d2-21d2,21d4-21d4,21f4-22ff,2320-2321,237c-237c,239b-23b3,23dc-23e1,25b7-25b7,25c1-25c1,25f8-25ff,266f-266f,27c0-27c4,27c7-27e5,27f0-27ff,2900-2982,2999-29d7,29dc-29fb,29fe-2aff,2b30-2b44,2b47-2b4c,fb29-fb29,fe62-fe62,fe64-fe66,ff0b-ff0b,ff1c-ff1e,ff5c-ff5c,ff5e-ff5e,ffe2-ffe2,ffe9-ffec,10d8e-10d8f,1cef0-1cef0,1d6c1-1d6c1,1d6db-1d6db,1d6fb-1d6fb,1d715-1d715,1d735-1d735,1d74f-1d74f,1d76f-1d76f,1d789-1d789,1d7a9-1d7a9,1d7c3-1d7c3,1eef0-1eef1,1f8d0-1f8d8";
return { lowercaseLetters, uppercaseLetters, titlecaseLetters, otherLetters, modifierLetters, spaceSeparators, mathSymbols };
})();

// backends/fstar-kit/fstar-scan-rules.ts
const module_backends_fstar_kit_fstar_scan_rules = (() => {
/*
 * Adapted from F* (https://github.com/FStarLang/FStar), src/parser/FStarC.Parser.Lexer.fst at the commits
 * `auditedFStarCommits` names: its rules, matchers and token choice, translated to TypeScript and changed to blank
 * comments and strings and to mark escapes instead of producing tokens.
 *
 * Copyright 2008-2025 Microsoft Research
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * LICENSE-FStar.txt, beside this file in pdd-kit's source, holds a copy of the License, and so does the trust gate
 * pdd-kit writes.
 */
/**
 * The F* source scan's rules: which text of an F* or Pulse file F* reads as code, and the escape hatches, solver
 * overrides, admitting options and hidden characters the scan marks in it. The lexer is a port of F*'s own lexer at
 * the pinned commits (FStarC.Parser.Lexer, which Pulse's grammar lexes fenced blocks and `#lang-` sections with too):
 * at each token it takes the longest match among F*'s rules, a tie going to the earlier rule, so every token ends where
 * F*'s ends. A comment or a string starts only where F* starts one: never inside a longer token (`.(*` is `.(` and `*`,
 * `\//` is `\/` and `/`, `'a''"'` is the name `'a''` and a string), and always after one (`#check'"'` is a pragma and
 * a character literal). The scan blanks every comment and string body and keeps every line feed, so each mark lands on
 * the line F* reports.
 */
const { lowercaseLetters, mathSymbols, modifierLetters, otherLetters, spaceSeparators, titlecaseLetters, uppercaseLetters } = module_backends_fstar_kit_fstar_unicode;
/**
 * The F* commits whose lexer (src/parser/FStarC.Parser.Lexer.fst), Unicode tables (src/parser/FStarC.Parser.Unicode.fst)
 * and code point reading (src/basic/FStarC.String-ocaml.fst) this scan follows: the release pulse-c pins and the source
 * build pal-csharp pins. The three files are the same at both. fstar-scan-rules.test.ts fails when either pin moves
 * to a commit not named here: compare those files there, and port what changed.
 */
const auditedFStarCommits = ["362e792b3aa882f1766b95c7450e3fe63081163d", "b6b10e72d9cd42a56e5b09c25208de61119bf484"];
/** The code point at `i` in `text`, a surrogate pair read as one, or -1 past the end. */
function codePointAt(text, i) {
    return i >= 0 && i < text.length ? text.codePointAt(i) : -1;
}
/** Where the code point at `i` in `text` ends. */
function nextAt(text, i) {
    return codePointAt(text, i) > 0xffff ? i + 2 : i + 1;
}
/** A table of `fstar-unicode.ts` as a flat list of its ranges' bounds: `[lo0, hi0, lo1, hi1, …]`. */
function decode(ranges) {
    return ranges.split(/[,-]/).map(hex => parseInt(hex, 16));
}
const lowercase = decode(lowercaseLetters);
const uppercase = decode(uppercaseLetters);
const titlecase = decode(titlecaseLetters);
const otherLetter = decode(otherLetters);
const modifierLetter = decode(modifierLetters);
const spaceSeparator = decode(spaceSeparators);
const mathSymbol = decode(mathSymbols);
/** Whether the code point `c` is in one of `table`'s ranges, found by binary search as F* finds it. */
function inCategory(c, table) {
    let lo = 0;
    let hi = table.length / 2;
    while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (c < table[2 * mid])
            hi = mid;
        else if (c > table[2 * mid + 1])
            lo = mid + 1;
        else
            return true;
    }
    return false;
}
function isDigit(c) {
    return c >= 48 && c <= 57;
}
function isHex(c) {
    return isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102);
}
function isLower(c) {
    return c < 128 ? c >= 97 && c <= 122 : inCategory(c, lowercase);
}
function isIdentStart(c) {
    return c === 95 || c === 39 || isLower(c);
}
function isConstructorStart(c) {
    if (c < 0)
        return false;
    return c < 128 ? c >= 65 && c <= 90 : inCategory(c, uppercase) || inCategory(c, titlecase);
}
function isIdentChar(c) {
    if (c < 0)
        return false;
    if (c < 128)
        return (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || isDigit(c) || c === 39 || c === 95;
    return inCategory(c, lowercase) || inCategory(c, uppercase) || inCategory(c, otherLetter) || inCategory(c, modifierLetter);
}
function isAnyWhite(c) {
    return c === 32 || c === 9 || c === 11 || c === 12 || c === 0xa0 || c === 0xfeff || (c >= 128 && inCategory(c, spaceSeparator));
}
function isNewlineChar(c) {
    return c === 10 || c === 13 || c === 0x2028 || c === 0x2029;
}
function isOpChar(c) {
    return c >= 0 && c < 128 && "!$%&*+-.<>=?^|~:@#\\/".includes(String.fromCharCode(c));
}
function isSymbolChar(c) {
    return c >= 0 && c < 128 && "!~?|&=<>$@^+-*/%.:".includes(String.fromCharCode(c));
}
/** The fixed tokens F* tries first: splices, quotations, `seq![` and the pragmas. */
const earlyLiterals = ["%splice", "%splice_t", "`%", "`#", "`@", "seq![", "#show-options", "#set-options", "#reset-options", "#push-options", "#pop-options", "#restart-solver", "#print-effects-graph", "#check", "#eval"];
/** The pragmas whose string sets options. */
const optionPragmas = ["#set-options", "#reset-options", "#push-options"];
/** The keywords F* reads together with the operator characters after them, as in `let!`. */
const keywordOperators = ["match", "if", "let", "exists", "∃", "forall", "∀", "and", ";"];
/** F*'s ASCII operator tokens. */
const operatorTokens = ["~", "-", "/\\", "\\/", "<:", "$:", "<@", "(|", "|)", "#", "u#", "&", "()", "(", ")", ",", "~>", "->", "<--", "<-", "<==>", "==>", ".", "?.", "?", ".[|", ".[", ".(|", ".(", "$", "{:pattern", "{:well-founded", ":", "::", ":=", ";", "=", "%[", "returns$", "!{", "[@@@", "[@@", "[@", "[|", "{|", "[", "|>", "]", "|]", "|}", "{", "|", "}"];
/** F*'s mixfix operator tokens. */
const mixfixTokens = [".[]<-", ".()<-", ".(||)<-", ".[||]<-", ".[]", ".()", ".(||)", ".[||]"];
function matchLit(text, i, literal) {
    return text.startsWith(literal, i) ? i + literal.length : -1;
}
function star(text, i, f) {
    let j = i;
    while (f(codePointAt(text, j)))
        j = nextAt(text, j);
    return j;
}
function plus(text, i, f) {
    return f(codePointAt(text, i)) ? star(text, nextAt(text, i), f) : -1;
}
function matchNewline(text, i) {
    const c = codePointAt(text, i);
    if (c === 13 && text.charCodeAt(i + 1) === 10)
        return i + 2;
    return isNewlineChar(c) ? nextAt(text, i) : -1;
}
function matchIdent(text, i) {
    return isIdentStart(codePointAt(text, i)) ? star(text, nextAt(text, i), isIdentChar) : -1;
}
function matchConstructor(text, i) {
    return isConstructorStart(codePointAt(text, i)) ? star(text, nextAt(text, i), isIdentChar) : -1;
}
/** Where the escape at `i` ends: `\` and one of `\"'bfntrv0`, `\x` and two hex digits, or `\u` and four; -1 for none. */
function matchEscape(text, i) {
    if (text.charAt(i) !== "\\")
        return -1;
    const c = text.charAt(i + 1);
    const hex = (k) => isHex(text.charCodeAt(i + k));
    if (c !== "" && "\\\"'bfntrv0".includes(c))
        return i + 2;
    if (c === "x" && hex(2) && hex(3))
        return i + 4;
    if (c === "u" && hex(2) && hex(3) && hex(4) && hex(5))
        return i + 6;
    return -1;
}
/** The code point the escape or character at `i` stands for. */
function unescape(text, i) {
    if (text.charAt(i) !== "\\")
        return codePointAt(text, i);
    const c = text.charAt(i + 1);
    const simple = { "0": 0, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13 };
    if (c in simple)
        return simple[c];
    if (c === "u")
        return parseInt(text.slice(i + 2, i + 6), 16);
    if (c === "x")
        return parseInt(text.slice(i + 2, i + 4), 16);
    return codePointAt(text, i + 1);
}
function matchChar(text, i) {
    const c = codePointAt(text, i);
    if (c < 0)
        return -1;
    return c !== 92 ? nextAt(text, i) : matchEscape(text, i);
}
function matchCharLit(text, i, withB) {
    if (text.charAt(i) !== "'")
        return -1;
    const j = matchChar(text, i + 1);
    if (j < 0 || text.charAt(j) !== "'")
        return -1;
    if (withB)
        return text.charAt(j + 1) === "B" ? j + 2 : -1;
    return j + 1;
}
function matchInteger(text, i) {
    return plus(text, i, isDigit);
}
function matchXInteger(text, i) {
    if (text.charAt(i) !== "0")
        return -1;
    const c = text.charAt(i + 1);
    if (c === "x" || c === "X")
        return plus(text, i + 2, isHex);
    if (c === "o" || c === "O")
        return plus(text, i + 2, d => d >= 48 && d <= 55);
    if (c === "b" || c === "B")
        return plus(text, i + 2, d => d === 48 || d === 49);
    return -1;
}
function anyIntegerEnds(text, i) {
    return [matchInteger(text, i), matchXInteger(text, i)].filter(e => e >= 0);
}
function matchIntSuffix(text, i, suffix) {
    return Math.max(-1, ...anyIntegerEnds(text, i).map(e => matchLit(text, e, suffix)));
}
function matchIntUSuffix(text, i, suffix) {
    return Math.max(-1, ...anyIntegerEnds(text, i).map(e => (text.charAt(e) === "u" || text.charAt(e) === "U" ? matchLit(text, e + 1, suffix) : -1)));
}
function matchFloatp(text, i) {
    const j = matchInteger(text, i);
    return j < 0 || text.charAt(j) !== "." ? -1 : star(text, j + 1, isDigit);
}
function skipSign(text, k) {
    return text.charAt(k) === "+" || text.charAt(k) === "-" ? k + 1 : k;
}
function isE(c) {
    return c === "e" || c === "E";
}
function matchFloate(text, i) {
    const j = matchInteger(text, i);
    if (j < 0)
        return -1;
    const exponent = (k) => (isE(text.charAt(k)) ? matchInteger(text, skipSign(text, k + 1)) : -1);
    const withDot = text.charAt(j) === "." ? exponent(star(text, j + 1, isDigit)) : -1;
    return Math.max(exponent(j), withDot);
}
function matchReal(text, i) {
    const j = matchFloatp(text, i);
    return j >= 0 && text.charAt(j) === "R" ? j + 1 : -1;
}
/** A number with identifier characters after it, which F* rejects. */
function matchBadNumber(text, i) {
    const xi = matchXInteger(text, i);
    const xieee = xi >= 0 ? matchLit(text, xi, "LF") : -1;
    const j = matchInteger(text, i);
    const floatpMin = j >= 0 && text.charAt(j) === "." ? j + 1 : -1;
    const exponentMin = (k) => {
        if (!isE(text.charAt(k)))
            return -1;
        const d = skipSign(text, k + 1);
        return isDigit(text.charCodeAt(d)) ? d + 1 : -1;
    };
    const floateMin = j < 0 ? -1 : floatpMin < 0 ? exponentMin(j) : Math.max(exponentMin(j), exponentMin(star(text, floatpMin, isDigit)));
    const ends = [j, xi, matchFloatp(text, i), matchFloate(text, i), xieee, floatpMin, floateMin];
    return Math.max(-1, ...ends.map(e => (e < 0 ? -1 : plus(text, e, isIdentChar))));
}
/** Where the double-backtick identifier at `i` ends: two backticks, one or more characters other than a line end, a backtick only before such a character, and two backticks. */
function matchBacktickIdent(text, i) {
    if (text.charAt(i) !== "`" || text.charAt(i + 1) !== "`")
        return -1;
    const ok = (c) => c >= 0 && c !== 96 && !isNewlineChar(c);
    let j = i + 2;
    let n = 0;
    for (;;) {
        const c = codePointAt(text, j);
        if (ok(c))
            j = nextAt(text, j);
        else if (c === 96 && ok(codePointAt(text, j + 1)))
            j = nextAt(text, j + 1);
        else
            return n > 0 && c === 96 && text.charAt(j + 1) === "`" ? j + 2 : -1;
        n++;
    }
}
/** Where `[i, e)` stops: at its first `//`, which starts a line comment even inside an operator. */
function noComment(text, i, e) {
    for (let j = i; j + 1 < e; j++)
        if (text.charAt(j) === "/" && text.charAt(j + 1) === "/")
            return j;
    return e;
}
/** F*'s choice of token at `i`: the longest match among its rules, a tie going to the earlier rule, and where it ends. */
function select(text, i) {
    const c = codePointAt(text, i);
    if (c === 32 || c === 9 || c === 11 || c === 12)
        return { rule: "white", end: plus(text, i, isAnyWhite) };
    if (c === 10 || c === 13)
        return { rule: "white", end: matchNewline(text, i) };
    let rule = "any";
    let end = -1;
    const attempt = (r, e) => {
        if (e > i && e > end) {
            rule = r;
            end = e;
        }
    };
    for (const literal of earlyLiterals)
        attempt("early", matchLit(text, i, literal));
    if (c === 96) {
        const e = matchLit(text, i, "```");
        if (e >= 0)
            attempt("block", matchIdent(text, e));
    }
    if (c === 35) {
        const e = matchLit(text, i, "#lang-");
        if (e >= 0)
            attempt("lang", matchIdent(text, e));
    }
    if (c === 95)
        for (const literal of ["__SOURCE_FILE__", "__LINE__", "__FILELINE__"])
            attempt("code", matchLit(text, i, literal));
    if (c >= 128) {
        attempt("white", plus(text, i, isAnyWhite));
        attempt("white", matchNewline(text, i));
    }
    if (c === 39) {
        attempt("code", matchCharLit(text, i, false));
        attempt("code", matchCharLit(text, i, true));
    }
    attempt("code", c === 96 ? i + 1 : -1);
    for (const literal of keywordOperators) {
        const e = matchLit(text, i, literal);
        if (e >= 0)
            attempt("keywordOperator", plus(text, e, isOpChar));
    }
    if (c === 59)
        attempt("code", matchLit(text, i, ";;"));
    attempt("ident", matchIdent(text, i));
    attempt("name", matchConstructor(text, i));
    if (isDigit(c)) {
        attempt("code", Math.max(-1, ...anyIntegerEnds(text, i)));
        attempt("code", Math.max(matchIntUSuffix(text, i, "y"), matchIntSuffix(text, i, "z")));
        attempt("code", matchIntSuffix(text, i, "y"));
        for (const suffix of ["s", "l", "L"]) {
            attempt("code", matchIntUSuffix(text, i, suffix));
            attempt("code", matchIntSuffix(text, i, suffix));
        }
        attempt("code", matchIntSuffix(text, i, "sz"));
        attempt("code", matchReal(text, i));
        attempt("code", matchBadNumber(text, i));
    }
    if (c === 40)
        attempt("comment", matchLit(text, i, "(*"));
    if (c === 47) {
        attempt("inFStar", matchLit(text, i, "// IN F*:"));
        attempt("lineComment", matchLit(text, i, "//"));
    }
    attempt("string", c === 34 ? i + 1 : -1);
    if (c === 96)
        attempt("backtick", matchBacktickIdent(text, i));
    if (c === 60)
        attempt("code", matchLit(text, i, "<|"));
    if (c === 124)
        attempt("code", matchLit(text, i, "|>"));
    if (c === 46)
        attempt("code", matchLit(text, i, ".."));
    for (const literal of operatorTokens)
        attempt("code", matchLit(text, i, literal));
    if (isOpChar(c)) {
        const after = (e) => (e < 0 ? -1 : star(text, e, isSymbolChar));
        const oneOf = (chars) => (chars.includes(String.fromCharCode(c)) ? i + 1 : -1);
        attempt("code", c === 60 ? i + 1 : -1);
        attempt("greater", c === 62 ? star(text, i + 1, isSymbolChar) : -1);
        attempt("operator", after(matchLit(text, i, "**")));
        attempt("operator", after(matchLit(text, i, "|->")));
        for (const chars of ["!~?", "|", "&", "=<", "$", "@^", "+-", "*/%"])
            attempt("operator", after(oneOf(chars)));
    }
    if (c >= 128)
        attempt("code", inCategory(c, mathSymbol) ? nextAt(text, i) : -1);
    for (const literal of mixfixTokens)
        attempt("code", matchLit(text, i, literal));
    return { rule, end };
}
/** Where the comment whose body starts at `i` ends: comments nest, and one F* never closes ends with the text. */
function commentEnd(text, i) {
    let depth = 1;
    let j = i;
    while (j < text.length) {
        if (text.startsWith("(*", j)) {
            depth++;
            j += 2;
        }
        else if (matchNewline(text, j) >= 0)
            j = matchNewline(text, j);
        else if (text.startsWith("*)", j)) {
            depth--;
            j += 2;
            if (depth === 0)
                return j;
        }
        else
            j = nextAt(text, j);
    }
    return j;
}
/** The string whose body starts at `i`: where its body ends, whether a quote closes it, and its value with the escapes read. */
function stringLiteral(text, i) {
    let value = "";
    let j = i;
    for (;;) {
        const c = codePointAt(text, j);
        if (c < 0)
            return { body: j, closed: false, value };
        if (c === 34)
            return { body: j, closed: true, value };
        if (c === 92 && matchNewline(text, j + 1) >= 0) {
            j = star(text, matchNewline(text, j + 1), isAnyWhite);
        }
        else if (c === 92 && matchEscape(text, j) >= 0) {
            value += String.fromCodePoint(unescape(text, j));
            j = matchEscape(text, j);
        }
        else if (isNewlineChar(c)) {
            value += text.slice(j, matchNewline(text, j));
            j = matchNewline(text, j);
        }
        else {
            value += String.fromCodePoint(c);
            j = nextAt(text, j);
        }
    }
}
function blank(text) {
    return text.replace(/[^\n]/g, " ");
}
/** `text` lexed as F* lexes it from its start: the text with comments and string bodies blanked, the tokens F* reads as code, and its option pragmas. */
function lex(text) {
    let blanked = "";
    const tokens = [];
    const pragmas = [];
    let pending;
    let i = 0;
    while (i < text.length) {
        const { rule, end: matched } = select(text, i);
        const end = matched > i ? matched : nextAt(text, i);
        if (rule === "white" || rule === "inFStar") {
            blanked += text.slice(i, end);
            i = end;
            continue;
        }
        if (rule === "comment") {
            const e = commentEnd(text, end);
            blanked += blank(text.slice(i, e));
            i = e;
            continue;
        }
        const truncated = rule === "operator" || rule === "keywordOperator" ? noComment(text, i, end) : rule === "greater" ? noComment(text, i + 1, end) : end;
        if (rule === "lineComment" || truncated === i) {
            const e = star(text, i, c => c >= 0 && !isNewlineChar(c));
            blanked += blank(text.slice(i, e));
            i = e;
            continue;
        }
        if (pending !== undefined && rule === "string")
            pending.options = stringLiteral(text, end).value;
        pending = undefined;
        if (rule === "early" && optionPragmas.includes(text.slice(i, end))) {
            pending = { at: i, options: undefined };
            pragmas.push(pending);
        }
        if (rule === "string") {
            const literal = stringLiteral(text, end);
            const e = literal.closed ? literal.body + 1 : literal.body;
            blanked += `"${blank(text.slice(end, literal.body))}${literal.closed ? "\"" : ""}`;
            tokens.push({ start: i, end: e, rule });
            i = e;
        }
        else if (rule === "block") {
            const close = text.indexOf("```", end);
            const stop = close < 0 ? text.length : close;
            const inner = lex(text.slice(end, stop));
            blanked += text.slice(i, end) + inner.blanked + (close < 0 ? "" : "```");
            tokens.push({ start: i, end, rule });
            for (const token of inner.tokens)
                tokens.push({ start: token.start + end, end: token.end + end, rule: token.rule });
            for (const pragma of inner.pragmas)
                pragmas.push({ at: pragma.at + end, options: pragma.options });
            if (close >= 0)
                tokens.push({ start: close, end: close + 3, rule });
            i = close < 0 ? stop : close + 3;
        }
        else {
            blanked += text.slice(i, truncated);
            tokens.push({ start: i, end: truncated, rule });
            i = truncated;
        }
    }
    return { blanked, tokens, pragmas };
}
/**
 * `source` with what F* doesn't read as code blanked: each character of a comment and of a string's body becomes a
 * space, except a line feed, which stays. Everything else, the quotes around strings included, is kept as it is, so
 * the result has the source's length and its line feeds in the same places.
 */
function blankFStar(source) {
    return lex(source).blanked;
}
/** Whether `name` is an escape hatch's name: Prims' admits and coercions, the admitting attributes, the tactics' admits and Pulse's. */
function isEscapeName(name) {
    return name === "admit" || name === "admitted" || name === "admit_termination" || name === "admit1" || name === "admit_all" || name === "admit_dump" || name === "admit_dump_t" || name === "tadmit" || name === "tadmit_t" || name === "magic" || name === "unsafe_coerce" || name === "_assume" || name === "assume" || name === "assume_" || name === "stt_admit" || name === "as_atomic";
}
/** Whether `name` hands the solver options of its own from inside a module. */
function isSolverOverride(name) {
    return name === "check_with" || name === "set_vconfig" || name === "z3smtopt" || name === "z3cliopt" || name === "set_options";
}
/** Whether `option`, an option's name without its dashes, only tunes the solver or unfolding and admits nothing. */
function isHarmlessOption(option) {
    return option === "z3rlimit" || option === "z3rlimit_factor" || option === "z3seed" || option === "fuel" || option === "ifuel" || option === "initial_fuel" || option === "max_fuel" || option === "initial_ifuel" || option === "max_ifuel" || option === "z3refresh" || option === "split_queries";
}
/** Whether `c` is one ASCII letter, digit or underscore: what `\w` matches. */
function isWordChar(c) {
    return c.length === 1 && ((c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_");
}
/** Whether `c` is a character JavaScript's `\s` matches: its white space and line ends. */
function isSpace(c) {
    return c === "\t" || c === "\n" || c === "\u000b" || c === "\u000c" || c === "\r" || c === " " || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/** Whether `c` makes a line read differently from how it renders: a bidirectional control, or white space other than a space or tab. */
function isHiddenChar(c) {
    return c === "\u061c" || c === "\u200e" || c === "\u200f" || (c.length === 1 && c >= "\u202a" && c <= "\u202e") || (c.length === 1 && c >= "\u2066" && c <= "\u2069") || c === "\u0085" || c === "\u00a0" || c === "\u1680" || (c.length === 1 && c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/**
 * The name each of `tokens` that names something holds, where `source` is the text they were read from: a name's text,
 * a double-backtick name's text and the part after its last dot, or none. A name right after a dot that comes right
 * after a name in lowercase, a literal or a bracket is a record's field (`x.admit`) and isn't one; a name after a
 * capitalized name and a dot is in that module (`Prims.admit`), and one after a dot with white space or a comment
 * before it is one too, since F* reads `Prims .admit` as `Prims.admit`.
 */
function namesOf(source, tokens) {
    return tokens.map((token, index) => {
        const text = source.slice(token.start, token.end);
        if (token.rule === "backtick") {
            const inner = text.slice(2, -2);
            return [inner, inner.slice(inner.lastIndexOf(".") + 1)];
        }
        if (token.rule !== "ident")
            return undefined;
        const dot = tokens[index - 1];
        const before = tokens[index - 2];
        const field = dot !== undefined && dot.end === token.start && source.slice(dot.start, dot.end) === "." && before !== undefined && before.end === dot.start && before.rule !== "name";
        return field ? undefined : [text];
    });
}
/** The options `text`, a pragma's option string, sets, in order: each `--` and the word characters after it. */
function optionNames(text) {
    const names = [];
    let k = 0;
    while (k < text.length) {
        if (text.slice(k, k + 2) === "--" && isWordChar(text.slice(k + 2, k + 3))) {
            let e = k + 3;
            while (e < text.length && isWordChar(text.slice(e, e + 1)))
                e = e + 1;
            names.push(text.slice(k + 2, e));
            k = e;
        }
        else
            k = k + 1;
    }
    return names;
}
/** Whether a blanked line starts with white space and then `#lang-`. */
function isIndentedLang(line) {
    let k = 0;
    while (k < line.length && isSpace(line.slice(k, k + 1)))
        k = k + 1;
    return k > 0 && line.slice(k, k + 6) === "#lang-";
}
/** Whether a blanked line starts, after any white space, with three backticks. */
function isFenceLine(line) {
    let k = 0;
    while (k < line.length && isSpace(line.slice(k, k + 1)))
        k = k + 1;
    return line.slice(k, k + 3) === "```";
}
/** Whether `line` holds a hidden character. */
function hasHiddenChar(line) {
    for (const c of line)
        if (isHiddenChar(c))
            return true;
    return false;
}
/** The start of each line of `text` as F* counts lines, which a line feed, a carriage return, both, or Unicode's line or paragraph separator ends. */
function lineStarts(text) {
    const starts = [0];
    for (let i = 0; i < text.length; i++) {
        const end = matchNewline(text, i);
        if (end >= 0) {
            starts.push(end);
            i = end - 1;
        }
    }
    return starts;
}
/**
 * The marks for each line of `source`, in line order, a line being what a line feed ends: on each line, its escape
 * names and solver overrides, each once with the column of every token that holds it, in the order F*'s tokens hold
 * them; then the admitting options its pragmas
 * set; then a `#lang-` line with spaces before it and a fenced block, each at the start of a line as F* counts lines;
 * then a hidden character, and U+FFFD, which a byte that isn't UTF-8 reads as here and F* reads otherwise, so the scan
 * can't follow F* past it.
 */
function scanMarks(source) {
    const { blanked, tokens, pragmas } = lex(source);
    const feeds = [];
    for (let i = 0; i < source.length; i++)
        if (source.charAt(i) === "\n")
            feeds.push(i);
    const lineOf = (at) => {
        let lo = 0;
        let hi = feeds.length;
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (feeds[mid] < at)
                lo = mid + 1;
            else
                hi = mid;
        }
        return lo + 1;
    };
    const byLine = new Map();
    const add = (line, marker, at) => {
        const marks = byLine.get(line) ?? [];
        const mark = marks.find(found => found.marker === marker) ?? { line, marker, columns: [] };
        if (!marks.includes(mark))
            marks.push(mark);
        if (at !== undefined)
            mark.columns.push(at - (line === 1 ? 0 : feeds[line - 2] + 1));
        byLine.set(line, marks);
    };
    const names = namesOf(source, tokens);
    tokens.forEach((token, index) => {
        for (const name of names[index] ?? []) {
            if (isEscapeName(name))
                add(lineOf(token.start), name, token.start);
            else if (isSolverOverride(name))
                add(lineOf(token.start), name + ": solver options set from inside the module", token.start);
        }
    });
    for (const pragma of pragmas) {
        for (const option of optionNames(pragma.options ?? ""))
            if (!isHarmlessOption(option))
                add(lineOf(pragma.at), "option --" + option, pragma.at);
    }
    const starts = lineStarts(blanked);
    starts.forEach((start, index) => {
        const text = blanked.slice(start, starts[index + 1] ?? blanked.length);
        if (isIndentedLang(text))
            add(lineOf(start), "#lang line with leading spaces: F* checks what follows, but a grammar reads it as opaque");
        if (isFenceLine(text))
            add(lineOf(start), "fenced block F* checks as Pulse");
    });
    for (const [index, text] of source.split("\n").entries()) {
        if (hasHiddenChar(text))
            add(index + 1, "hidden or non-ASCII whitespace character");
        if (text.includes("\ufffd"))
            add(index + 1, "U+FFFD, what a byte that isn't UTF-8 reads as: F* reads such bytes differently, so the scan can't follow it past them");
    }
    return [...byLine.keys()].sort((a, b) => a - b).flatMap(line => byLine.get(line));
}
return { auditedFStarCommits, blankFStar, isEscapeName, isSolverOverride, isHarmlessOption, isSpace, isHiddenChar, optionNames, scanMarks };
})();

// backends/fstar-kit/report.ts
const module_backends_fstar_kit_report = (() => {
const { readFStarOutput } = module_readers_fstar;
const { scanMarks } = module_backends_fstar_kit_fstar_scan_rules;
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
/**
 * The lines of F* or Pulse source that name an escape hatch or a solver override where F* reads code, set an option other
 * than a solver limit, switch to opaque code (`#lang-` or a fenced block) or hold a character that makes the file read
 * differently from how it renders. The source is split into tokens the way F*'s lexer splits it, so a comment or a string
 * hides only what it hides from F*: a string holding `(*` or `//`, a character literal holding a quote, `// IN F*:`, a
 * name ending in a prime and a pragma's string with escapes in it all leave the code after them scanned. Each mark
 * names the column of every token it is for. A plain scan for generated or short files: the grammar's view is the
 * compiler's.
 */
function scanFStarSource(source) {
    const original = source.split("\n");
    return scanMarks(source).map(mark => ({ line: mark.line, marker: mark.marker, text: original[mark.line - 1].trim().slice(0, 160), columns: mark.columns }));
}
/** The variables in `env` that change what F* checks or which solver answers for it, with their values: FSTAR_*, OTHERFLAGS, ADMIT, Z3*, and the dynamic loader's LD_* and DYLD_*. */
function fstarEnvironmentNotes(env) {
    return Object.entries(env)
        .filter(([name]) => name.startsWith("FSTAR_") || name === "OTHERFLAGS" || name === "ADMIT" || name.startsWith("Z3") || name.startsWith("LD_") || name.startsWith("DYLD_"))
        .map(([name, value]) => `${name}=${value}`);
}
return { escapeReport, tacticAdmit, readFStarMessages, describeFStarOutput, escapeNames, solverOverrides, scanFStarSource, fstarEnvironmentNotes };
})();

// readers/depfile-names.ts
const module_readers_depfile_names = (() => {
/**
 * Make's reading of the rule a dependency file holds, as plain functions of text with no regular expression, so each is
 * proved as written: the names the rule lists, split at the blanks no backslash escapes, and each name with Make's
 * escapes undone. readers/depfile.ts reads every dependency file through them.
 */
/** Whether `c` is a blank Make splits a rule's names at: a space or a tab. */
function isBlank(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c === " " || c === "\t")
    return c === " " || c === "\t";
}
/** The span from `start` to `end`. */
function nameSpan(start, end) {
    //@ type start nat
    //@ type end nat
    //@ ensures \result.start === start && \result.end === end
    return { start, end };
}
/**
 * The names a rule's prerequisites are written as: each longest run of characters that holds no blank a backslash doesn't
 * escape. A backslash escapes the character after it, a blank or a backslash too, unless a backslash escapes it. A
 * backslash that ends the rule escapes nothing, and is `dangling`.
 */
function ruleNames(rule) {
    // Any rule text splits in order into names at exactly the blanks no backslash escapes, every other character kept in its name, and an unescaped backslash at its end left over as dangling.
    //@ type i nat
    //@ type start nat
    //@ ensures \result.escapes.length === rule.length && (rule.length > 0 ==> \result.escapes[0] === false)
    //@ ensures forall(p: nat, p + 1 < rule.length ==> (\result.escapes[p + 1] <==> (rule.slice(p, p + 1) === "\\" && !\result.escapes[p])))
    //@ ensures \result.dangling <==> (rule.length > 0 && rule.slice(rule.length - 1, rule.length) === "\\" && !\result.escapes[rule.length - 1])
    //@ ensures \result.names.length === \result.spans.length
    //@ ensures forall(k: nat, k < \result.names.length ==> \result.spans[k].start < \result.spans[k].end && \result.spans[k].end <= rule.length && \result.names[k] === rule.slice(\result.spans[k].start, \result.spans[k].end))
    //@ ensures forall(k: nat, k < \result.names.length ==> forall(p: nat, \result.spans[k].start <= p && p < \result.spans[k].end ==> !(isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) && !(\result.dangling && p + 1 === rule.length)))
    //@ ensures forall(k: nat, k + 1 < \result.names.length ==> \result.spans[k].end < \result.spans[k + 1].start && forall(p: nat, \result.spans[k].end <= p && p < \result.spans[k + 1].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]))
    //@ ensures \result.names.length > 0 ==> forall(p: nat, p < \result.spans[0].start ==> isBlank(rule.slice(p, p + 1)) && !\result.escapes[p])
    //@ ensures \result.names.length > 0 ==> forall(p: nat, \result.spans[\result.names.length - 1].end <= p && p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
    //@ ensures \result.names.length === 0 ==> forall(p: nat, p < rule.length ==> (isBlank(rule.slice(p, p + 1)) && !\result.escapes[p]) || (\result.dangling && p + 1 === rule.length))
    const names = [];
    const spans = [];
    const escapes = [];
    let escaped = false;
    let inName = false;
    let start = 0;
    let i = 0;
    while (i < rule.length) {
        //@ invariant i <= rule.length && start <= i
        //@ invariant escapes.length === i && (i > 0 ==> escapes[0] === false)
        //@ invariant forall(p: nat, p + 1 < i ==> (escapes[p + 1] <==> (rule.slice(p, p + 1) === "\\" && !escapes[p])))
        //@ invariant (i === 0 ==> escaped === false) && (i > 0 ==> (escaped <==> (rule.slice(i - 1, i) === "\\" && !escapes[i - 1])))
        //@ invariant names.length === spans.length
        //@ invariant forall(k: nat, k < names.length ==> spans[k].start < spans[k].end && spans[k].end <= i && names[k] === rule.slice(spans[k].start, spans[k].end))
        //@ invariant forall(k: nat, k < names.length ==> forall(p: nat, spans[k].start <= p && p < spans[k].end ==> !(isBlank(rule.slice(p, p + 1)) && !escapes[p]) && !(p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p])))
        //@ invariant forall(k: nat, k + 1 < names.length ==> spans[k].end < spans[k + 1].start && forall(p: nat, spans[k].end <= p && p < spans[k + 1].start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p]))
        //@ invariant inName ==> (names.length === 0 || spans[names.length - 1].end < start) && forall(p: nat, start <= p && p < i ==> !(isBlank(rule.slice(p, p + 1)) && !escapes[p]) && !(p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p]))
        //@ invariant inName && names.length > 0 ==> forall(p: nat, spans[names.length - 1].end <= p && p < start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p])
        //@ invariant inName && names.length === 0 ==> forall(p: nat, p < start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p])
        //@ invariant !inName && names.length > 0 ==> forall(p: nat, spans[names.length - 1].end <= p && p < i ==> (isBlank(rule.slice(p, p + 1)) && !escapes[p]) || (p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p]))
        //@ invariant !inName && names.length === 0 ==> forall(p: nat, p < i ==> (isBlank(rule.slice(p, p + 1)) && !escapes[p]) || (p + 1 === rule.length && rule.slice(p, p + 1) === "\\" && !escapes[p]))
        //@ invariant names.length > 0 ==> forall(p: nat, p < spans[0].start ==> isBlank(rule.slice(p, p + 1)) && !escapes[p])
        //@ invariant (inName ==> start < i) && (!inName && names.length > 0 ==> spans[names.length - 1].end < i)
        //@ decreases rule.length - i
        const c = rule.slice(i, i + 1);
        escapes.push(escaped);
        const apart = (isBlank(c) && !escaped) || (i + 1 === rule.length && c === "\\" && !escaped);
        if (apart && inName) {
            names.push(rule.slice(start, i));
            spans.push(nameSpan(start, i));
            inName = false;
        }
        else if (!apart && !inName) {
            inName = true;
            start = i;
        }
        escaped = c === "\\" && !escaped;
        i = i + 1;
    }
    if (inName) {
        names.push(rule.slice(start, rule.length));
        spans.push(nameSpan(start, rule.length));
    }
    const dangling = rule.length > 0 && rule.slice(rule.length - 1, rule.length) === "\\" && !escapes[rule.length - 1];
    return { names, spans, escapes, dangling };
}
/**
 * A name as Make reads it, its escapes undone: `$$` is one `$`, and a run of backslashes before a blank, a `#` or the
 * name's end is halved, as GCC and clang double them there. Every other backslash, such as each of a Windows path's,
 * is the name's own and stays.
 */
function unescapeName(word) {
    // Any name with no blank, no #, no $ and no backslash at its end, such as a Windows path with none of these, reads back exactly as written, every backslash kept.
    //@ type i nat
    //@ type j nat
    //@ ensures (forall(k: nat, k < word.length ==> !isBlank(word.slice(k, k + 1)) && word.slice(k, k + 1) !== "#" && word.slice(k, k + 1) !== "$") && (word === "" || word.slice(word.length - 1, word.length) !== "\\")) ==> \result === word
    let out = "";
    let i = 0;
    while (i < word.length) {
        //@ invariant i <= word.length
        //@ invariant (forall(k: nat, k < word.length ==> !isBlank(word.slice(k, k + 1)) && word.slice(k, k + 1) !== "#" && word.slice(k, k + 1) !== "$") && (word === "" || word.slice(word.length - 1, word.length) !== "\\")) ==> out === word.slice(0, i)
        //@ decreases word.length - i
        const c = word.slice(i, i + 1);
        if (c === "$" && word.slice(i + 1, i + 2) === "$") {
            out = out + "$";
            i = i + 2;
        }
        else if (c === "\\") {
            // The run of backslashes from here: all of them, and one for each two.
            let all = "";
            let halved = "";
            let odd = false;
            let j = i;
            while (j < word.length && word.slice(j, j + 1) === "\\") {
                //@ invariant i <= j && j <= word.length
                //@ invariant all === word.slice(i, j)
                //@ invariant forall(k: nat, i <= k && k < j ==> word.slice(k, k + 1) === "\\")
                //@ decreases word.length - j
                all = all + "\\";
                if (odd)
                    halved = halved + "\\";
                odd = !odd;
                j = j + 1;
            }
            const next = word.slice(j, j + 1);
            out = out + (j === word.length || isBlank(next) || next === "#" ? halved : all);
            i = j;
        }
        else {
            out = out + c;
            i = i + 1;
        }
    }
    return out;
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by depfile-names.test.ts. They sit
// here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in depfile-names.test.ts can't build.
// pdd_spot: a Windows path's backslashes are the path's own, so the name reads back exactly as written.
//@ ensures \result === "C:\\Users\\RUNNER~1\\a.c"
function spotWindowsPathKept() {
    return unescapeName("C:\\Users\\RUNNER~1\\a.c");
}
// pdd_spot: a name with nothing Make escapes reads back as written.
//@ ensures \result === "inc/b.h"
function spotPlainName() {
    return unescapeName("inc/b.h");
}
// pdd_spot: a rule of two names split by a space lists exactly those two, in order.
//@ ensures \result.length === 2 && \result[0] === "a.c" && \result[1] === "b.h"
function spotTwoNames() {
    const read = ruleNames("a.c b.h");
    return read.names;
}
// pdd_spot: a blank a backslash escapes stays inside its name.
//@ ensures \result.length === 2 && \result[0] === "my\\ file.h" && \result[1] === "x.h"
function spotEscapedBlank() {
    const read = ruleNames("my\\ file.h x.h");
    return read.names;
}
// pdd_spot: a backslash that ends a rule escapes nothing: it dangles, and the names before it are read.
//@ ensures \result.dangling === true && \result.names.length === 1 && \result.names[0] === "a.c"
function spotDangling() {
    return ruleNames("a.c \\");
}
// pdd_spot: a rule that ends in a backslash with nothing after it to escape has it dangling.
//@ ensures \result === true
function spotDanglingBackslash() {
    const read = ruleNames("a.c \\");
    return read.dangling;
}
// pdd_spot: a rule that doesn't end in a backslash has none dangling.
//@ ensures \result === false
function spotNoDangling() {
    const read = ruleNames(" a.c b\\ c.h");
    return read.dangling;
}
return { isBlank, nameSpan, ruleNames, unescapeName, spotWindowsPathKept, spotPlainName, spotTwoNames, spotEscapedBlank, spotDangling, spotDanglingBackslash, spotNoDangling };
})();

// readers/depfile.ts
const module_readers_depfile = (() => {
const { ruleNames, unescapeName } = module_readers_depfile_names;
/** Where a line's targets end: the first colon no backslash escapes with a blank or the line's end after it, so a drive letter's (`C:\`) never ends them. */
const separator = /(?<!\\):(?:\s|$)/;
/**
 * The files a compiler opened, from the dependency file `-MD -MF` had it write: every prerequisite of its rule, read
 * from `cwd`, Make's escapes undone; and each line that isn't what GCC or clang write. A `#line` directive or line marker
 * renames lines, never what the compiler opened.
 *
 * GCC and clang write one rule with prerequisites, the file they compiled first, and with -MP an empty rule for each
 * header after it ("header.h:"), which names no prerequisite. A line that isn't a rule, a rule with no target, a first
 * rule that names nothing, a second rule with prerequisites, a backslash that escapes nothing, a `$` that isn't Make's
 * `$$` escape, and a file with no rule at all are unread, so what the compiler opened can't be told from it. The first
 * rule's names are split and unescaped by depfile-names.ts.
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
    const named = ruleNames(first ?? "");
    // GCC and clang name the file they compiled first, so a first rule that names nothing isn't one they wrote.
    if (first !== undefined && !named.names.length)
        unread.push("its first rule names no prerequisite");
    if (named.dangling)
        unread.push(`its first rule holds "\\", a backslash that escapes nothing`);
    for (const name of named.names) {
        if (/\$(?!\$)/.test(name.replace(/\$\$/g, "")))
            unread.push(`"${name}" holds a $ that isn't Make's $$ escape`);
        else
            files.push(resolve(cwd, unescapeName(name)));
    }
    return { records: files, unread };
}
return { readDepfile };
})();

// readers/git-list.ts
const module_readers_git_list = (() => {
/**
 * The reader of a NUL-separated listing git prints with `-z` (`git ls-files -z`, `git diff --name-only -z`): each entry
 * ends with a NUL, so a path is read exactly as git names it, whatever characters it holds. A listing that doesn't end
 * with a NUL was cut short, and an empty entry is none git prints, so each is unread rather than read as a path or as
 * nothing. Given the bytes git printed, a listing that isn't UTF-8 is unread too, never read with a name changed.
 */
/** The entries of a `-z` listing, in git's order, and each part of it that isn't one. */
function readNulList(output) {
    let text;
    if (typeof output === "string")
        text = output;
    else {
        try {
            text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(output);
        }
        catch {
            return { records: [], unread: ["the listing isn't UTF-8, so a name in it can't be read as git wrote it"] };
        }
    }
    if (text === "")
        return { records: [], unread: [] };
    const parts = text.split("\0");
    const last = parts.pop();
    const unread = [];
    if (last !== "")
        unread.push(`"${last}" ends the listing without a NUL, so it may be cut short`);
    const records = [];
    for (const [at, part] of parts.entries()) {
        if (part === "")
            unread.push(`entry ${at + 1} is empty, which git never lists`);
        else
            records.push(part);
    }
    return { records, unread };
}
return { readNulList };
})();

// readers/nm-line.ts
const module_readers_nm_line = (() => {
/**
 * The grammar of one line of an `nm -P` listing, and what its letter says of the symbol, as plain functions of text with
 * no regular expression and no table, so each is proved as written. readers/nm.ts reads every `nm -P` listing through
 * them.
 */
/** Whether `c` is a letter `nm -P` prints for a definition another object can't override. */
function isStrongLetter(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
    //@ ensures \result <==> (c === "T" || c === "D" || c === "B" || c === "R" || c === "G" || c === "S" || c === "A")
    return c === "T" || c === "D" || c === "B" || c === "R" || c === "G" || c === "S" || c === "A";
}
/** Whether `c` is a letter `nm -P` prints for a definition any strong one overrides: a weak one, or a common one. */
function isWeakLetter(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
    //@ ensures \result <==> (c === "W" || c === "V" || c === "C" || c === "c")
    return c === "W" || c === "V" || c === "C" || c === "c";
}
/** Whether `c` is a letter `nm -P` prints for a symbol the object needs from another one. */
function isUndefinedLetter(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
    //@ ensures \result <==> (c === "U" || c === "w" || c === "v")
    return c === "U" || c === "w" || c === "v";
}
/** Whether `c` is a letter `nm -P` prints for a definition only its own object's file sees. */
function isLocalLetter(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
    //@ ensures \result <==> (c === "t" || c === "d" || c === "b" || c === "r" || c === "g" || c === "s" || c === "a")
    return c === "t" || c === "d" || c === "b" || c === "r" || c === "g" || c === "s" || c === "a";
}
/**
 * Whether `c` is a letter GNU or LLVM `nm -P` documents: one of the four classes above, or one whose binding the letter
 * doesn't tell (`i` an indirect function, `I` an indirect reference, `N` and `n` debugging, `p` a stack unwind section,
 * `u` a unique global, `-` a stabs symbol, `?` one nm can't place).
 */
function isNmLetter(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given letter.
    //@ ensures \result <==> (isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c) || c === "i" || c === "I" || c === "N" || c === "n" || c === "p" || c === "u" || c === "-" || c === "?")
    return isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c)
        || c === "i" || c === "I" || c === "N" || c === "n" || c === "p" || c === "u" || c === "-" || c === "?";
}
/**
 * What the link makes of a symbol with the ELF `nm -P` letter `c`: `strong`, `weak`, `undefined`, `local`, or `unknown`
 * for a letter that doesn't tell its binding and for any other text.
 */
function symbolClass(c) {
    // Any text reads as a strong, weak, undefined or local nm -P letter exactly as the ELF letter table GNU and LLVM nm document lists it, and as unknown otherwise.
    //@ ensures \result === "strong" <==> isStrongLetter(c)
    //@ ensures \result === "weak" <==> isWeakLetter(c)
    //@ ensures \result === "undefined" <==> isUndefinedLetter(c)
    //@ ensures \result === "local" <==> isLocalLetter(c)
    //@ ensures \result === "unknown" <==> !(isStrongLetter(c) || isWeakLetter(c) || isUndefinedLetter(c) || isLocalLetter(c))
    if (isStrongLetter(c))
        return "strong";
    if (isWeakLetter(c))
        return "weak";
    if (isUndefinedLetter(c))
        return "undefined";
    if (isLocalLetter(c))
        return "local";
    return "unknown";
}
/** Whether `c` is one hexadecimal digit, of either case. */
function isHexDigit(c) {
    // Note: the rule itself, so a proof that imports this file can apply it to a given character.
    //@ ensures \result <==> (c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F"))
    return c.length === 1 && (c >= "0" && c <= "9" || c >= "a" && c <= "f" || c >= "A" && c <= "F");
}
/**
 * A line of `nm -P` as nm prints one symbol: spaces, its name (no space in it), one space and a letter nm documents, then
 * nothing, or a space and its value in hex, or that and a space and its size in hex, then spaces. A symbol nm prints with
 * no value is one the object needs from another: a definition always has its address, so one without is not read.
 */
function readPosixLine(line) {
    // Any line of text reads as an nm -P symbol exactly when it is spaces, a name, a space, an nm letter, a hex value with an optional hex size or neither, then spaces, with a value unless it is needed.
    //@ type at nat
    //@ type end nat
    //@ type valueEnd nat
    //@ type sizeEnd nat
    //@ type i nat
    //@ ensures \result.at <= line.length && forall(i: nat, i < \result.at ==> line.slice(i, i + 1) === " ") && (\result.at === line.length || line.slice(\result.at, \result.at + 1) !== " ")
    //@ ensures \result.at + \result.name.length <= line.length && \result.name === line.slice(\result.at, \result.at + \result.name.length)
    //@ ensures forall(i: nat, \result.at <= i && i < \result.at + \result.name.length ==> line.slice(i, i + 1) !== " ") && (\result.at + \result.name.length === line.length || line.slice(\result.at + \result.name.length, \result.at + \result.name.length + 1) === " ")
    //@ ensures \result.letter === line.slice(\result.at + \result.name.length + 1, \result.at + \result.name.length + 2)
    //@ ensures (\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.at + \result.name.length + 3 + \result.value.length <= line.length && \result.value === line.slice(\result.at + \result.name.length + 3, \result.at + \result.name.length + 3 + \result.value.length) && forall(i: nat, i < \result.value.length ==> isHexDigit(\result.value.slice(i, i + 1))) && (\result.at + \result.name.length + 3 + \result.value.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length)))
    //@ ensures !(\result.at + \result.name.length + 2 < line.length && line.slice(\result.at + \result.name.length + 2, \result.at + \result.name.length + 3) === " ") ==> \result.value === ""
    //@ ensures (\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= line.length && \result.size === line.slice(\result.at + \result.name.length + 4 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length) && forall(i: nat, i < \result.size.length ==> isHexDigit(\result.size.slice(i, i + 1))) && (\result.at + \result.name.length + 4 + \result.value.length + \result.size.length === line.length || !isHexDigit(line.slice(\result.at + \result.name.length + 4 + \result.value.length + \result.size.length, \result.at + \result.name.length + 5 + \result.value.length + \result.size.length)))
    //@ ensures !(\result.value !== "" && \result.at + \result.name.length + 3 + \result.value.length < line.length && line.slice(\result.at + \result.name.length + 3 + \result.value.length, \result.at + \result.name.length + 4 + \result.value.length) === " ") ==> \result.size === ""
    //@ ensures \result.value === "" ==> (\result.ok <==> (\result.name.length > 0 && \result.at + \result.name.length + 2 <= line.length && isUndefinedLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 2 <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
    //@ ensures \result.value !== "" && \result.size === "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 3 + \result.value.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
    //@ ensures \result.size !== "" ==> (\result.ok <==> (\result.name.length > 0 && isNmLetter(\result.letter) && forall(i: nat, \result.at + \result.name.length + 4 + \result.value.length + \result.size.length <= i && i < line.length ==> line.slice(i, i + 1) === " ")))
    let at = 0;
    while (at < line.length && line.slice(at, at + 1) === " ") {
        //@ invariant at <= line.length
        //@ invariant forall(i: nat, i < at ==> line.slice(i, i + 1) === " ")
        //@ decreases line.length - at
        at = at + 1;
    }
    let end = at;
    while (end < line.length && line.slice(end, end + 1) !== " ") {
        //@ invariant at <= end && end <= line.length
        //@ invariant forall(i: nat, at <= i && i < end ==> line.slice(i, i + 1) !== " ")
        //@ decreases line.length - end
        end = end + 1;
    }
    const letter = line.slice(end + 1, end + 2);
    // The value: the hex digits after the space after the letter, all of them.
    let valueEnd = end + 3;
    let value = "";
    if (end + 2 < line.length && line.slice(end + 2, end + 3) === " ") {
        const first = isHexDigit(line.slice(valueEnd, valueEnd + 1));
        let hex = valueEnd < line.length && first;
        while (hex) {
            //@ invariant end + 3 <= valueEnd && valueEnd <= line.length
            //@ invariant forall(i: nat, end + 3 <= i && i < valueEnd ==> isHexDigit(line.slice(i, i + 1)))
            //@ invariant hex <==> (valueEnd < line.length && isHexDigit(line.slice(valueEnd, valueEnd + 1)))
            //@ decreases line.length - valueEnd
            valueEnd = valueEnd + 1;
            const next = isHexDigit(line.slice(valueEnd, valueEnd + 1));
            hex = valueEnd < line.length && next;
        }
        value = line.slice(end + 3, valueEnd);
    }
    // The size: the hex digits after the space after the value, all of them.
    let sizeEnd = valueEnd + 1;
    let size = "";
    if (value !== "" && valueEnd < line.length && line.slice(valueEnd, valueEnd + 1) === " ") {
        const first = isHexDigit(line.slice(sizeEnd, sizeEnd + 1));
        let hex = sizeEnd < line.length && first;
        while (hex) {
            //@ invariant valueEnd + 1 <= sizeEnd && sizeEnd <= line.length
            //@ invariant forall(i: nat, valueEnd + 1 <= i && i < sizeEnd ==> isHexDigit(line.slice(i, i + 1)))
            //@ invariant hex <==> (sizeEnd < line.length && isHexDigit(line.slice(sizeEnd, sizeEnd + 1)))
            //@ decreases line.length - sizeEnd
            sizeEnd = sizeEnd + 1;
            const next = isHexDigit(line.slice(sizeEnd, sizeEnd + 1));
            hex = sizeEnd < line.length && next;
        }
        size = line.slice(valueEnd + 1, sizeEnd);
    }
    // Only spaces may follow what was read.
    let blank = true;
    let i = value === "" ? end + 2 : size === "" ? valueEnd : sizeEnd;
    const rest = i;
    while (i < line.length) {
        //@ invariant rest <= i && i <= line.length || rest >= line.length && i === rest
        //@ invariant blank <==> forall(k: nat, rest <= k && k < i ==> line.slice(k, k + 1) === " ")
        //@ decreases line.length - i
        if (line.slice(i, i + 1) !== " ")
            blank = false;
        i = i + 1;
    }
    const nmLetter = isNmLetter(letter);
    const neededLetter = isUndefinedLetter(letter);
    const ok = end > at && end + 2 <= line.length && nmLetter && blank && (value !== "" || neededLetter);
    return { ok, at, name: line.slice(at, end), letter, value, size };
}
// The spot functions: exact answers, each proved from the contracts above alone, and each run by nm-line.test.ts. They sit
// here, beside the helpers their contracts name: lsc 0.6.6 writes an imported function's contract into another module
// with those helpers unqualified and without their module, so a spot in nm-line.test.ts can't build.
// pdd_spot: T, a global function or data, is a strong definition.
//@ ensures \result === "strong"
function spotStrongT() {
    return symbolClass("T");
}
// pdd_spot: W, a weak definition, is weak.
//@ ensures \result === "weak"
function spotWeakW() {
    return symbolClass("W");
}
// pdd_spot: w, a weak reference, is one the object needs.
//@ ensures \result === "undefined"
function spotUndefinedWeakReference() {
    return symbolClass("w");
}
// pdd_spot: t, a static function, is local.
//@ ensures \result === "local"
function spotLocalT() {
    return symbolClass("t");
}
// pdd_spot: i, an indirect function, tells no binding, so it is unknown.
//@ ensures \result === "unknown"
function spotIndirectUnknown() {
    return symbolClass("i");
}
// pdd_spot: u, a unique global, tells no binding either.
//@ ensures \result === "unknown"
function spotUniqueUnknown() {
    return symbolClass("u");
}
// pdd_spot: two letters are no letter nm prints.
//@ ensures \result === "unknown"
function spotTwoLettersUnknown() {
    return symbolClass("TT");
}
// pdd_spot: a line GNU nm prints for a defined symbol reads as its name, letter, value and size.
//@ ensures \result.ok === true && \result.at === 0 && \result.name === "strong_fn" && \result.letter === "T" && \result.value === "0" && \result.size === "f"
function spotDefinedLine() {
    return readPosixLine("strong_fn T 0 f");
}
// pdd_spot: the value is every hex digit before the space after it, never a prefix of them.
//@ ensures \result.ok === true && \result.value === "1e" && \result.size === "f"
function spotWholeValue() {
    return readPosixLine("weak_fn W 1e f");
}
// pdd_spot: a line GNU nm prints for a symbol the object needs, padded with spaces where a value would be, reads with no value.
//@ ensures \result.ok === true && \result.name === "undef_fn" && \result.letter === "U" && \result.value === "" && \result.size === ""
function spotUndefinedPadded() {
    return readPosixLine("undef_fn U         ");
}
// pdd_spot: LLVM nm's line for the same symbol, with a value and size of 0, reads too.
//@ ensures \result.ok === true && \result.name === "undef_fn" && \result.letter === "U" && \result.value === "0" && \result.size === "0"
function spotUndefinedZeros() {
    return readPosixLine("undef_fn U 0 0");
}
// pdd_spot: spaces before the name are read past.
//@ ensures \result.ok === true && \result.at === 2 && \result.name === "f" && \result.value === "10" && \result.size === ""
function spotLeadingSpaces() {
    return readPosixLine("  f T 10");
}
// pdd_spot: a weak definition with no value isn't read, since only a symbol the object needs has none.
//@ ensures \result === false
function spotDefinitionWithoutValue() {
    const read = readPosixLine("weak_fn W");
    return read.ok;
}
// pdd_spot: a letter nm doesn't document isn't read.
//@ ensures \result === false
function spotUndocumentedLetter() {
    const read = readPosixLine("f Z 0 0");
    return read.ok;
}
// pdd_spot: a name with a space in it isn't read as a shorter name.
//@ ensures \result === false
function spotNameWithSpaces() {
    const read = readPosixLine("name with spaces T 0 0");
    return read.ok;
}
// pdd_spot: what follows the letter is spaces and hex digits only.
//@ ensures \result === false
function spotTextAfterValue() {
    const read = readPosixLine("f T 0 zz");
    return read.ok;
}
return { isStrongLetter, isWeakLetter, isUndefinedLetter, isLocalLetter, isNmLetter, symbolClass, isHexDigit, readPosixLine, spotStrongT, spotWeakW, spotUndefinedWeakReference, spotLocalT, spotIndirectUnknown, spotUniqueUnknown, spotTwoLettersUnknown, spotDefinedLine, spotWholeValue, spotUndefinedPadded, spotUndefinedZeros, spotLeadingSpaces, spotDefinitionWithoutValue, spotUndocumentedLetter, spotNameWithSpaces, spotTextAfterValue };
})();

// readers/nm.ts
const module_readers_nm = (() => {
/**
 * Readers of what an object holds, as its own bytes and `nm` say: the object's format from its first bytes, and the
 * symbols of an `nm -P` listing (ELF and COFF) or an `nm -m` listing (Mach-O). Each reads its input whole: every line is
 * a symbol it recognizes, a symbol that names no C function, or a line it returns as unread, on which the caller refuses
 * rather than guess what the object defines.
 */
const { readPosixLine, symbolClass: classOf } = module_readers_nm_line;
/** What the link makes of a symbol with the ELF `nm -P` letter `type`: `unknown` for every letter that doesn't tell its binding, and for any other text. */
function symbolClass(type) {
    return classOf(type);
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
 * Each line of an `nm -P` listing that is one symbol, read as nm-line.ts's grammar reads it: its name, its letter and its
 * value in hex, if nm printed one; and each line that isn't, a definition with no value among them.
 */
function posixLines(listing) {
    const entries = [];
    const unread = [];
    for (const line of listing.split(/\r?\n/)) {
        if (!line.trim())
            continue;
        const read = readPosixLine(line);
        if (!read.ok)
            unread.push(line.trim());
        else
            entries.push([read.name, read.letter, read.value || undefined]);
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

// backends/pulse-c/llvm.ts
const module_backends_pulse_c_llvm = (() => {
/** The LLVM major version the pinned PAL builds with: its build.rs asks `llvm-config-23` and `clang++-23` first. */
const palLlvmMajor = 23;
/** The folder, under PAL's git-ignored target/, of links that give PAL's build `clang`, `clang++` and `llvm-config` from that one LLVM. */
const palLlvmLinks = `llvm-${palLlvmMajor}-bin`;
/** Clang and the LLVM and libclang development packages PAL builds and links against, as apt names them. */
const palLlvmPackages = `clang-${palLlvmMajor} llvm-${palLlvmMajor}-dev libclang-${palLlvmMajor}-dev libclang-cpp${palLlvmMajor}-dev`;
/**
 * A shell command that exits 0 when PAL's LLVM is here and works, as PAL's build uses it: clang++-23 compiles a C++
 * program against Clang's headers and links it with libclang-cpp and LLVM's libraries, all where llvm-config-23 says
 * they are, and it runs and names Clang 23. It asks no package database, which a sandbox may have none of: what it runs
 * is all under /usr. PAL's install stops at it when it passes.
 */
const palLlvmReady = [
    "( w=$(mktemp -d) && trap 'rm -rf \"$w\"' EXIT",
    "printf '%s\\n' '#include <clang/Basic/Version.h>' '#include <cstdio>' 'int main() { std::puts(clang::getClangFullVersion().c_str()); }' > \"$w/p.cpp\"",
    `l=$(llvm-config-${palLlvmMajor} --libdir) && clang++-${palLlvmMajor} $(llvm-config-${palLlvmMajor} --cxxflags) "$w/p.cpp" -o "$w/p" $(llvm-config-${palLlvmMajor} --ldflags) -lclang-cpp $(llvm-config-${palLlvmMajor} --libs) -Wl,-rpath,"$l"`,
    `"$w/p" | grep -q "clang version ${palLlvmMajor}\\." )`,
].join(" && ");
/**
 * LLVM's apt signing key, which pulse-c's install adds apt.llvm.org's archive of Clang 23 with when the distribution has
 * none: the install refuses a key without this SHA-256 before anything runs as root, and apt then checks every package
 * from that archive against it. The key is apt.llvm.org's since 2013, fingerprint 6084F3CF814B57C1CF12EFD515CF4D18AF4F7421.
 * The install's shell line names both values, and a test holds it to these.
 */
const palLlvmAptKey = { url: "https://apt.llvm.org/llvm-snapshot.gpg.key", sha256: "8b2a587ffd672c4687e7581dad4b2f6c1bb2ad6b480cd9771ba2ff48e0b8c75d" };
return { palLlvmMajor, palLlvmLinks, palLlvmPackages, palLlvmReady, palLlvmAptKey };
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
const { commandProgram, notOnPath, spawnProgram } = module_program_launch;
const { coffSymbols, machOSymbols, objectFormat, posixSymbols, probePrefix } = module_readers_nm;
const { palLlvmLinks, palLlvmMajor } = module_backends_pulse_c_llvm;
/** The file PAL's command line is kept in, beside the modules PAL wrote: one argument a line, PAL's own path first, then every argument before `--outdir`. */
const palArgvFile = "pal.argv";
/** Runs `argv` in `cwd` with `env`, giving back its exit code and output. */
function runCommand(argv, cwd, env = process.env) {
    return new Promise(done => {
        const file = commandProgram(argv[0], cwd, env);
        if (file === undefined)
            return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
        const child = spawnProgram(file, argv.slice(1), { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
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
/** The clang PAL was built with: the link PAL's build makes beside it, else `clang-23`. */
function palClang(command) {
    const linked = join(dirname(dirname(command.pal)), palLlvmLinks, "clang");
    return existsSync(linked) ? linked : `clang-${palLlvmMajor}`;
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
                word += command[index] === "\\" && /["\\$\x60]/.test(command[index + 1] ?? "") ? command[++index] : command[index];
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
 * The `--driver-mode=` clang takes from a program's name, as its driver does when no flag gives one (clang's
 * `ToolChain::getTargetAndModeFromProgramName` and `Driver::getDriverMode` in LLVM 20, which PAL's ClangTool runs): the
 * first of clang's suffixes the name ends with, tried again without `.exe`, then without a trailing version, then
 * without its last `-part`. None for a C compiler's name, or one clang doesn't know.
 */
function driverMode(program) {
    const windows = process.platform === "win32";
    let name = program.split(windows ? /[\\/]/ : /\//).pop() ?? "";
    if (windows)
        name = name.toLowerCase();
    const suffixes = [["clang"], ["clang++", "g++"], ["clang-c++", "g++"], ["clang-cc"], ["clang-cpp", "cpp"], ["clang-g++", "g++"], ["clang-gcc"], ["clang-cl", "cl"], ["cc"], ["cpp", "cpp"], ["cl", "cl"], ["++", "g++"], ["flang", "flang"], ["flang-new", "flang"], ["clang-dxc", "dxc"]];
    const find = (candidate) => suffixes.find(([suffix]) => candidate.endsWith(suffix));
    let found = find(name);
    if (found === undefined && name.endsWith(".exe"))
        found = find(name = name.slice(0, -4));
    if (found === undefined)
        found = find(name = name.replace(/[0-9.]+$/, ""));
    if (found === undefined && name.includes("-"))
        found = find(name.slice(0, name.lastIndexOf("-")));
    return found?.[1] === undefined ? undefined : "--driver-mode=" + found[1];
}
/**
 * The target clang's tooling reads from a program's name (clang's addTargetAndModeForProgramName and
 * ToolChain::getTargetAndModeFromProgramName in LLVM 20, which PAL's database runs through): what comes before the last
 * `-` ahead of the driver suffix the name ends with, found as `driverMode` finds it (arm-none-eabi-gcc-13 gives
 * arm-none-eabi). None when the name has no such part. Clang puts `--target=` it first only when it is a target LLVM
 * knows, which the reading can't ask, so a command whose program's name has one must give its target itself.
 */
function programTarget(program) {
    const windows = process.platform === "win32";
    let original = program.split(windows ? /[\\/]/ : /\//).pop() ?? "";
    if (windows)
        original = original.toLowerCase();
    const suffixes = ["clang", "clang++", "clang-c++", "clang-cc", "clang-cpp", "clang-g++", "clang-gcc", "clang-cl", "cc", "cpp", "cl", "++", "flang", "flang-new", "clang-dxc"];
    const at = (candidate) => {
        const suffix = suffixes.find(one => candidate.endsWith(one));
        return suffix === undefined ? -1 : candidate.length - suffix.length;
    };
    let name = original;
    let pos = at(name);
    if (pos < 0 && name.endsWith(".exe"))
        pos = at(name = name.slice(0, -4));
    if (pos < 0)
        pos = at(name = name.replace(/[0-9.]+$/, ""));
    if (pos < 0 && name.includes("-"))
        pos = at(name.slice(0, name.lastIndexOf("-")));
    const last = pos < 0 ? -1 : original.lastIndexOf("-", pos);
    return last < 0 ? undefined : original.slice(0, last);
}
/** A path as PAL spells it in what it compares: with `/` for `\` on Windows. */
function palSpelled(path) {
    return process.platform === "win32" ? path.split("\\").join("/") : path;
}
/**
 * A database's command for `file`, from its compiler (none for compile_flags.txt) and its other words. The words are
 * split at the first `--` before any is read, as clang's driver reads every word after it as an input. Output flags are
 * taken out before it, as PAL's ClangTool takes them out. The file is taken out where a word spells it exactly as PAL's
 * input, which must be one word, never an option's operand as well: the driver's input (see `driverInput`) is the one
 * the check and the gate compare with PAL's.
 */
function databaseEntry(database, directory, compiler, words, file) {
    const marker = words.indexOf("--");
    const before = marker < 0 ? words : words.slice(0, marker);
    const tail = marker < 0 ? undefined : words.slice(marker + 1);
    const isFile = (word) => palSpelled(word) === palSpelled(file);
    const spelled = words.filter(isFile).length;
    const mode = [...words].reverse().find(word => word.startsWith("--driver-mode=")) ?? (compiler === undefined ? undefined : driverMode(compiler));
    // What the reading can't rebuild as clang reads it: words an argument file holds, which clang reads in its place; a -x
    // after the file, which the rebuilt command would put before it, where it changes the file's language; and a target
    // the program's name gives, which clang's tooling puts first when LLVM knows it.
    const indirect = words.find(word => word.startsWith("@"));
    const at = before.findIndex(isFile);
    const language = at < 0 ? undefined : before.slice(at + 1).find(word => word.startsWith("-x") || word.startsWith("--language"));
    const target = compiler === undefined || words.some(word => word.startsWith("--target=") || word === "-target") ? undefined : programTarget(compiler);
    const problem = indirect !== undefined ? "it reads words from the argument file " + indirect + ", which the reading doesn't expand as clang does"
        : compiler === undefined ? undefined
            : spelled === 0 ? "its words never spell " + file + " as the absolute path PAL is given, and PAL translates none of a file its command names any other way: write the command with the file's absolute path, as CMake and Bear do"
                : spelled !== 1 ? "its words spell " + file + " " + spelled + " times, so the file it compiles can't be told from an option's operand"
                    : language !== undefined ? "its " + language + " comes after the file, where clang applies it to no file, and the rebuilt command, the file last, would apply it to the file: put it before the file"
                        : target !== undefined ? "its compiler's name begins with " + target + ", which clang reads as the target to compile for when LLVM knows it: give the command --target=" + target + ", or name the compiler without it"
                            : undefined;
    return {
        database, directory, compiler, flags: withoutOutput(before.filter(word => !isFile(word))),
        ...compiler === undefined ? {} : { words: [...words] },
        ...tail === undefined ? {} : { after: tail.filter(word => !isFile(word)) },
        ...mode === undefined ? {} : { mode },
        ...problem === undefined ? {} : { problem },
    };
}
/**
 * The command the nearest compilation database above `file` gives it, as clang's `autoDetectFromSource`, which PAL
 * uses, finds it: none when there is no database, and why when the database has no single entry for the file.
 */
async function databaseCommand(file) {
    return databaseLookup(file);
}
/**
 * `databaseCommand`'s reading, synchronous and in plain JavaScript once its types are taken out, so `databaseScript`
 * carries its very text.
 */
function databaseLookup(given) {
    // The file as a database names it: absolute, with no . or .. part, as ./-name.c has one.
    const file = resolve(given);
    for (let dir = dirname(file);; dir = dirname(dir)) {
        const json = join(dir, "compile_commands.json");
        if (existsSync(json)) {
            let entries;
            try {
                entries = JSON.parse(readFileSync(json, "utf8"));
            }
            catch (error) {
                return json + " can't be read: " + (error instanceof Error ? error.message : String(error));
            }
            const mine = (Array.isArray(entries) ? entries : []).filter(entry => typeof entry.file === "string" && resolve(entry.directory ?? dir, entry.file) === file);
            if (mine.length !== 1)
                return json + " has " + (mine.length ? "more than one entry" : "no entry") + " for " + file + ", so PAL has no single command for it";
            const entry = mine[0];
            const argv = Array.isArray(entry.arguments) ? entry.arguments : shellWords(entry.command ?? "");
            return databaseEntry(json, resolve(dir, entry.directory ?? "."), argv[0] ?? "", argv.slice(1), file);
        }
        // One flag a line, as clang's FixedCompilationDatabase reads it: split at each line feed, the whitespace around each
        // trimmed, a blank line left out. Its program is "clang-tool", with no driver mode of its own, and the file follows.
        const flags = join(dir, "compile_flags.txt");
        if (existsSync(flags))
            return databaseEntry(flags, dir, undefined, readFileSync(flags, "utf8").split("\n").map(line => line.replace(/^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g, "")).filter(Boolean), file);
        if (dirname(dir) === dir)
            return undefined;
    }
}
/**
 * The one input of the one compiler job in what clang's driver prints for `-###`, spelled as the command's words name
 * it, or why there is no such input: `-###` prints each job as one line of quoted words, the `-cc1` job ending in `-x`,
 * the input's language, and the input.
 */
function compiledInput(printed) {
    const jobs = printed.split(/\r?\n/).filter(line => /^\s*"[^"]*"\s+"-cc1"(?:\s|$)/.test(line));
    if (jobs.length !== 1)
        return { problem: "the driver makes " + jobs.length + " compiler jobs of it, where PAL needs one" };
    const job = [...jobs[0].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(match => match[1].replace(/\\(.)/g, "$1"));
    const [x, , input] = job.slice(-3);
    if (x !== "-x" || input === undefined)
        return { problem: "the driver's compiler job ends in no input" };
    return { input };
}
/**
 * A Node.js script, which the check writes to a file and runs with node, that prints the compilation database PAL
 * reads for the absolute file its first argument names, by `databaseLookup`'s own text: nothing when there is none,
 * else the folder its command runs in, its driver mode (or an empty line), each flag, one a line, and then `--` and
 * what follows it when the command has one.
 * It exits 2, saying why, when the database has no single command for the file, can't be read, or has a flag with a
 * line break, which a line can't hold; and when the reader finds a problem with the command, before any clang runs on
 * it and any flag of it is printed. Given PAL's absolute input for the file and the clang PAL is built with as its
 * second and third arguments, it also asks that clang's driver, in the command's folder and mode, which file the
 * command compiles (`compiledInput`), and exits 2 unless it is PAL's input, spelled as PAL spells it, named by one word.
 */
const databaseScript = () => [
    'const { existsSync, readFileSync } = require("node:fs");',
    'const { spawnSync } = require("node:child_process");',
    'const { dirname, join, resolve } = require("node:path");',
    shellWords.toString(),
    withoutOutput.toString(),
    driverMode.toString(),
    programTarget.toString(),
    palSpelled.toString(),
    databaseEntry.toString(),
    databaseLookup.toString(),
    compiledInput.toString(),
    "const found = databaseLookup(process.argv[2]);",
    'if (typeof found === "string") { console.error(found); process.exit(2); }',
    // A command the reader can't rebuild as clang reads it stops here, before any clang runs on it or any flag of it is printed.
    'if (found !== undefined && found.problem !== undefined) { console.error(found.database + "\'s command for " + process.argv[2] + " can\'t be read as PAL reads it: " + found.problem); process.exit(2); }',
    "const [input, clang] = process.argv.slice(3);",
    "if (input !== undefined && found !== undefined && found.words !== undefined) {",
    '  const ran = spawnSync(clang, [...found.mode === undefined ? [] : [found.mode], "-###", "-fsyntax-only", ...found.words], { cwd: found.directory, encoding: "utf8" });',
    '  const driven = ran.status === 0 ? compiledInput((ran.stdout ?? "") + (ran.stderr ?? "")) : { problem: clang + " -### exits " + (ran.status ?? ran.error) + ": " + ((ran.stderr ?? "").trim().split("\\n").pop() ?? "") };',
    '  const why = "problem" in driven ? "can\'t be read as the driver of PAL\'s clang reads it (" + driven.problem + "), so which file PAL translates can\'t be told" : palSpelled(driven.input) !== palSpelled(input) ? "compiles " + driven.input + ", and PAL translates none of a file its command names any other way than as the absolute path PAL is given, " + palSpelled(input) + ": write the command with the absolute path of the file, as CMake and Bear do" : undefined;',
    '  if (why !== undefined) { console.error(found.database + "\'s command for " + input + " " + why); process.exit(2); }',
    "}",
    'const lines = found === undefined ? [] : [found.directory, found.mode ?? "", ...found.flags, ...found.after === undefined ? [] : ["--", ...found.after]];',
    'if (lines.some(line => line.includes("\\n"))) { console.error(found.database + " has a flag with a line break, which a line can\'t hold"); process.exit(2); }',
    'process.stdout.write(lines.map(line => line + "\\n").join(""));',
].join("\n");
/**
 * The file the driver of the clang PAL is built with compiles for a compilation database's command, as PAL's ClangTool
 * runs that driver from the command's folder (cpp/impl.cpp's parse_file at the pinned commit): the one input of its one
 * compiler job, spelled as the command's words name it, read from what `-###` prints (`compiledInput`); or why it can't
 * be told. Only the driver tells a file it compiles from an option's operand that names the same file. The driver runs
 * in the command's mode, its last `--driver-mode=` or the one clang takes from the compiler's name (`driverMode`).
 */
async function driverInput(command, directory, compiler, words) {
    const mode = [...words].reverse().find(word => word.startsWith("--driver-mode=")) ?? (compiler === undefined ? undefined : driverMode(compiler));
    const argv = [palClang(command), ...mode === undefined ? [] : [mode], "-###", "-fsyntax-only", ...words];
    const ran = await runCommand(argv, directory);
    if (ran.code !== 0)
        return { problem: `${showCommand(argv)} exits ${ran.code ?? "without starting"}: ${errorTail(ran)}` };
    return compiledInput(`${ran.stdout}${ran.stderr}`);
}
/**
 * A compile command's flags as PAL's ClangTool runs them, by the argument adjusters every ClangTool applies (clang's
 * Tooling.cpp and ArgumentsAdjusters.cpp in LLVM 20, which the pinned PAL links): no output (`-o` with its value, and
 * any flag that starts with `-o`), no `-c`, `-S`, `-save-temps` or diagnostic colors (with a `-Xclang` before one), and
 * no dependency file (`-MF`, `-MT` and `-MQ` with their values, any other flag that starts with `-M`, and
 * `/showIncludes`). So a command that writes a dependency file beside its object writes none here.
 */
function withoutOutput(flags) {
    const kept = [];
    for (let index = 0; index < flags.length; index++) {
        const flag = flags[index];
        if (flag === "-o" || flag === "-MF" || flag === "-MT" || flag === "-MQ")
            index++;
        else if (flag.startsWith("-o") || flag.startsWith("-M") || flag.startsWith("/showIncludes") || flag.startsWith("-showIncludes"))
            continue;
        else if (flag === "-c" || flag === "-S" || flag.startsWith("-save-temps") || flag.startsWith("--save-temps") || flag.startsWith("-fcolor-diagnostics") || flag.startsWith("-fdiagnostics-color")) {
            if (kept.at(-1) === "-Xclang")
                kept.pop();
        }
        else
            kept.push(flag);
    }
    return kept;
}
/**
 * The preprocessor as PAL runs it on `file`, printing what PAL reads with `-E`, and with `mode`'s further flags: in the
 * database's driver mode, and every flag before a database command's `--`, with the file after it.
 */
function palPreprocessor(command, database, file, cwd, mode = []) {
    return {
        argv: [
            palClang(command), ...database?.mode === undefined ? [] : [database.mode], ...command.options, "-DC2PULSE", "-fno-builtin", "-D_FORTIFY_SOURCE=0", ...database?.flags ?? [],
            "-E", ...mode, ...command.includes.flatMap(header => ["-include", header]), ...database?.after === undefined ? [] : ["--", ...database.after], file,
        ],
        cwd: database?.directory ?? cwd,
    };
}
/** Splits a flags variable such as `$CFLAGS` into words, the way a shell does unquoted. */
const envWords = (name) => (process.env[name] ?? "").split(/\s+/).filter(Boolean);
/** The build's compiler on `file`, with `mode` (`-E` to preprocess, or `-c -o <object>`) before the file and before a database command's `--`; `includes` are the `-I` folders PAL had, which a build with no database gets too. */
function buildCommand(database, includes, file, mode, cwd) {
    if (database !== undefined)
        return { argv: [database.compiler ?? (process.env.CC || "cc"), ...database.flags, ...mode, ...database.after === undefined ? [] : ["--", ...database.after], file], cwd: database.directory };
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
return { palArgvFile, runCommand, readPalCommand, databaseCommand, databaseLookup, databaseScript, driverInput, palPreprocessor, buildCommand, showCommand, errorTail, objectSymbols, preprocessProbe };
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
 *   func_<name>`. What PAL writes excuses only the one `assume` its declaration starts with: never a second `assume` or
 *   another mark on its line, and nothing in a file with a line end other than a line feed, which F* reads as a new
 *   line where this gate sees none;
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
const { resolveProgram, spawnProgramSync } = module_program_launch;
const { escapeReport, readFStarMessages, scanFStarSource, tacticAdmit } = module_backends_fstar_kit_report;
const { matchTrusted, readSourceText, verdict } = module_backends_trust_kit_sites;
const { readDepfile } = module_readers_depfile;
const { readNulList } = module_readers_git_list;
const { symbolClass } = module_readers_nm;
const { buildCommand, databaseCommand, driverInput, errorTail, objectSymbols, palArgvFile, palPreprocessor, preprocessProbe, readPalCommand, runCommand, showCommand, } = module_backends_pulse_c_build;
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
/**
 * Every C file the git PATH's absolute folders name tracks in the repository at `root`; when no git repository holds `root`,
 * every C file under it outside hidden folders and node_modules; or why which C files the repository holds can't be told:
 * git's listing fails or can't be read, or a folder the walk must read can't be, or holds a name that isn't UTF-8.
 */
async function repositoryCFiles(root) {
    const git = resolveProgram("git");
    // Read as the bytes git printed, so a name that isn't UTF-8 is refused rather than changed in the decoding.
    const listed = git === undefined ? undefined : spawnProgramSync(git, ["ls-files", "-z", "--", "*.c"], { cwd: root, env: { ...process.env, LC_ALL: "C" }, maxBuffer: 1 << 28 });
    if (listed?.status === 0) {
        const read = readNulList(listed.stdout);
        return read.unread.length ? `git ls-files -z lists them in a way pdd-kit can't read (${read.unread.slice(0, 3).join("; ")})` : read.records.map(file => resolve(root, file));
    }
    // In a repository the walk is no listing: git can track C files in the hidden folders and node_modules it skips.
    const repository = await gitRepositoryOf(root);
    if (repository !== undefined) {
        if (listed === undefined)
            return `git isn't in the PATH's absolute folders, and ${repository}`;
        const failed = listed.error ? `can't be run (${listed.error.message})` : listed.signal ? `is stopped by ${listed.signal}` : `exits ${listed.status}`;
        return `git ls-files -z ${failed} (run it in ${root} to see why)`;
    }
    const found = [];
    const unreadable = [];
    const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    const walk = async (dir) => {
        // Names read as the bytes the folder holds, so one that isn't UTF-8 is refused rather than changed in the decoding.
        const entries = await readdir(dir, { withFileTypes: true, encoding: "buffer" }).catch((error) => { unreadable.push(`the folder ${dir} can't be read (${error.code ?? error.message})`); return []; });
        for (const entry of entries) {
            let name;
            try {
                name = utf8.decode(entry.name);
            }
            catch {
                unreadable.push(`the folder ${dir} holds a name that isn't UTF-8`);
                continue;
            }
            if (name.startsWith(".") || name === "node_modules")
                continue;
            if (entry.isDirectory())
                await walk(join(dir, name));
            else if (name.endsWith(".c"))
                found.push(join(dir, name));
        }
    };
    await walk(root);
    return unreadable.length ? unreadable.slice(0, 3).join("; ") : found;
}
/**
 * What makes `root` part of a git repository, as git finds one from the folder it runs in: GIT_DIR, or a .git in that folder's
 * real path or a folder above it; or that whether one does can't be told. None when no folder from the real path up to the
 * filesystem's root holds a .git. A real path that can't be found, or a .git that can't be looked at, counts as one.
 */
async function gitRepositoryOf(root) {
    if (process.env.GIT_DIR)
        return `GIT_DIR=${process.env.GIT_DIR} names a git repository`;
    // git looks up from the folder the system gives it, a path with no links in it: the folders above a link are not its.
    let real;
    try {
        real = realPathAsStored(root);
    }
    catch (error) {
        return `whether a git repository holds ${root} can't be told, since its real path can't be found (${error.code ?? String(error)})`;
    }
    for (let dir = real;; dir = dirname(dir)) {
        const marker = join(dir, ".git");
        const absent = await lstat(marker).then(() => false, (error) => error.code === "ENOENT" || error.code === "ENOTDIR");
        if (!absent)
            return `${marker} makes this a git repository`;
        if (dirname(dir) === dir)
            return undefined;
    }
}
/**
 * What PAL read of `file` and what the build compiles of it, from both preprocessors' `-E` output, or why they can't
 * be read. The build's assert is read from its expansion of a probe, built the same way. `database` is the command the
 * gate checked for the file, never one read again: what both preprocessors run is what was checked.
 */
async function readBoth(file, command, cwd, expansions, database) {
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
    /** Each file whose database command the gate refused, by why: no compiler runs on it for any later check. */
    const refused = new Map();
    const symbols = new Map();
    /** The symbols of the object the build compiles of `file`, once each; a file with no build command is one it can't compile. */
    const symbolsOf = (file) => {
        if (!symbols.has(file)) {
            symbols.set(file, (async () => {
                if (!databases.has(file))
                    databases.set(file, databaseCommand(file));
                const database = await databases.get(file);
                if (typeof database === "string")
                    return { reason: database, compiled: false };
                // A command the gate refused is never run, for this check either: its object may define anything, so it counts as one compiled.
                if (refused.has(file))
                    return { reason: refused.get(file), compiled: true };
                // A command the reading can't rebuild is never run: its object may define anything, so it counts as one compiled.
                if (database?.problem !== undefined)
                    return { reason: `${database.database}'s command for it can't be read as PAL reads it: ${database.problem}`, compiled: true };
                return objectSymbols(file, (source, mode) => buildCommand(database, [...includes], source, mode, cwd));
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
                const lineFeedsOnly = !/[\r\u2028\u2029]/.test(body);
                if (!lineFeedsOnly)
                    fail(`ESCAPE     generated ${file}: a line end other than a line feed (a carriage return alone, or U+2028 or U+2029), which F* reads as a new line, so no line counts as one PAL wrote`);
                for (const marker of scanFStarSource(body)) {
                    const declaration = /^ */.exec(generated[marker.line - 1])[0].length;
                    const wrote = lineFeedsOnly && marker.marker === "assume" && marker.columns.length === 1 && marker.columns[0] === declaration ? palWrote(generated, marker.line - 1, module, origin) : undefined;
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
            // A command the reading can't rebuild as clang reads it is refused before any compiler runs on it: its driver, its
            // preprocessors and its object are never asked, and nothing more of the file is read. The file is taken out of the
            // command's other words where one spells it as PAL's input; a word an option takes that spells it too would leave
            // the build's command and PAL's preprocessor without that option's operand.
            const refuse = (why) => {
                refused.set(file, why);
                fail(`PAL        ${show(file)}  ${why}`);
            };
            if (typeof database === "object" && database.problem !== undefined) {
                refuse(`${show(database.database)}'s command for it can't be read as PAL reads it: ${database.problem}`);
                continue;
            }
            if (typeof database === "object" && database.words !== undefined) {
                const driven = await driverInput(command, database.directory, database.compiler, database.words);
                if ("problem" in driven) {
                    refuse(`${show(database.database)}'s command for it can't be read as the driver of PAL's clang reads it (${driven.problem}), so which file PAL translates can't be told`);
                    continue;
                }
                if (palSpelling(driven.input) !== input) {
                    refuse(`${show(database.database)}'s command for it compiles ${driven.input}, and PAL translates none of a file its command names any other way than as the absolute path PAL is given, ${input}: write the command with the file's absolute path, as CMake and Bear do`);
                    continue;
                }
            }
            const reading = await readBoth(file, command, cwd, expansions, database);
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
    const listing = links.length ? await repositoryCFiles(root) : [];
    const repository = typeof listing === "string" ? [] : listing;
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
        const unread = typeof listing === "string" ? [`the repository's C files can't be told, since ${listing}, so whether another of them defines ${link.name} can't be told`] : [];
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

// readers/palcs-ranges.ts
const module_readers_palcs_ranges = (() => {
/**
 * The reader of palcs's `source_range_info.json` (pal-csharp's R2.2): for each construct palcs emitted, the module it is
 * in, its name, and the C# span it came from. The shape is palcs's own, at the pinned pal-csharp (Pal.Tool's
 * `Provenance`): an array of `{ module, file, construct, source: { file, range: { start, end } } }`, each position a
 * 0-based `{ line, character }`. Every entry not in that shape is unread, so a caller refuses rather than take a construct
 * it can't place for one palcs never emitted.
 */
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const hasExactly = (value, keys) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const isPosition = (value) => isObject(value) && hasExactly(value, ["line", "character"]) && Number.isSafeInteger(value.line) && Number.isSafeInteger(value.character) && value.line >= 0 && value.character >= 0;
/** The construct one entry of the array names, or undefined when the entry isn't in palcs's shape. */
function constructOf(entry) {
    if (!isObject(entry) || !hasExactly(entry, ["module", "file", "construct", "source"]))
        return undefined;
    const { module, file, construct, source } = entry;
    if (typeof module !== "string" || typeof file !== "string" || typeof construct !== "string" || !isObject(source) || !hasExactly(source, ["file", "range"]))
        return undefined;
    const { range } = source;
    if (typeof source.file !== "string" || !isObject(range) || !hasExactly(range, ["start", "end"]) || !isPosition(range.start) || !isPosition(range.end))
        return undefined;
    return { module, construct, file: source.file, line: range.start.line, character: range.start.character };
}
/** What `source_range_info.json` holds, read whole: each construct, and each entry, or the whole text, it can't read. */
function readSourceRanges(text) {
    let value;
    try {
        value = JSON.parse(text);
    }
    catch (error) {
        return { records: [], unread: [`source_range_info.json isn't JSON: ${error instanceof Error ? error.message : String(error)}`] };
    }
    if (!Array.isArray(value))
        return { records: [], unread: ["source_range_info.json isn't a list of constructs"] };
    const records = [];
    const unread = [];
    value.forEach((entry, at) => {
        const read = constructOf(entry);
        if (read === undefined)
            unread.push(`source_range_info.json's entry ${at} isn't a construct and its C# span: ${JSON.stringify(entry).slice(0, 200)}`);
        else
            records.push(read);
    });
    return { records, unread };
}
return { readSourceRanges };
})();

// trust/ledger-rules.ts
const module_trust_ledger_rules = (() => {
/**
 * The decision behind every trust account's verdict, on plain data. An account records the inputs it was given
 * (sources), what it had to check in them (obligations), what the tools' own output shows was checked (evidence), what
 * it found wrong (refusals), the tool records it couldn't read (unread) and the sources it couldn't read whole
 * (incomplete). It is justified only on positive evidence for every obligation, with every source accounted for:
 * noticing nothing wrong is never enough. ledger.ts prints the lines; this file only decides, so LemmaScript proves it.
 */
/** Whether `among` holds a fact of `fact`'s kind and key. */
function hasMatch(fact, among) {
    //@ type k nat
    // Note: the match rule itself, by kind and key, so a proof that imports this file can apply it.
    //@ ensures \result <==> exists(j: nat, j < among.length && among[j].kind === fact.kind && among[j].key === fact.key)
    let found = false;
    let k = 0;
    while (k < among.length) {
        //@ invariant k <= among.length
        //@ invariant found <==> exists(j: nat, j < k && among[j].kind === fact.kind && among[j].key === fact.key)
        //@ decreases among.length - k
        if (among[k].kind === fact.kind && among[k].key === fact.key)
            found = true;
        k = k + 1;
    }
    return found;
}
/** How many of `facts` have no fact of their kind and key in `among`. */
function unmatchedCount(facts, among) {
    //@ type i nat
    // Note: a count, never negative, that is 0 exactly when every fact has a match, which problemCount's proof uses.
    //@ ensures \result >= 0
    //@ ensures \result === 0 <==> forall(m: nat, m < facts.length ==> exists(j: nat, j < among.length && among[j].kind === facts[m].kind && among[j].key === facts[m].key))
    let count = 0;
    let i = 0;
    while (i < facts.length) {
        //@ invariant i <= facts.length
        //@ invariant count >= 0
        //@ invariant count === 0 <==> forall(m: nat, m < i ==> exists(j: nat, j < among.length && among[j].kind === facts[m].kind && among[j].key === facts[m].key))
        //@ decreases facts.length - i
        if (!hasMatch(facts[i], among))
            count = count + 1;
        i = i + 1;
    }
    return count;
}
/** Whether the source `name` is accounted for: an obligation was enumerated from it, or `empty` lists it. */
function accountedFor(name, obligations, empty) {
    //@ type k nat
    //@ type d nat
    // Note: the rule itself, so a proof that imports this file can apply it.
    //@ ensures \result <==> (exists(j: nat, j < obligations.length && obligations[j].source === name) || exists(d: nat, d < empty.length && empty[d] === name))
    let found = false;
    let k = 0;
    while (k < obligations.length) {
        //@ invariant k <= obligations.length
        //@ invariant found <==> exists(j: nat, j < k && obligations[j].source === name)
        //@ decreases obligations.length - k
        if (obligations[k].source === name)
            found = true;
        k = k + 1;
    }
    let listed = false;
    let d = 0;
    while (d < empty.length) {
        //@ invariant d <= empty.length
        //@ invariant listed <==> exists(e: nat, e < d && empty[e] === name)
        //@ decreases empty.length - d
        if (empty[d] === name)
            listed = true;
        d = d + 1;
    }
    return found || listed;
}
/** How many of `sources` aren't accounted for. */
function unaccountedCount(sources, obligations, empty) {
    //@ type i nat
    // Note: a count, never negative, that is 0 exactly when every source is accounted for, which problemCount's proof uses.
    //@ ensures \result >= 0
    //@ ensures \result === 0 <==> forall(s: nat, s < sources.length ==> (exists(j: nat, j < obligations.length && obligations[j].source === sources[s]) || exists(d: nat, d < empty.length && empty[d] === sources[s])))
    let count = 0;
    let i = 0;
    while (i < sources.length) {
        //@ invariant i <= sources.length
        //@ invariant count >= 0
        //@ invariant count === 0 <==> forall(s: nat, s < i ==> (exists(j: nat, j < obligations.length && obligations[j].source === sources[s]) || exists(d: nat, d < empty.length && empty[d] === sources[s])))
        //@ decreases sources.length - i
        if (!accountedFor(sources[i], obligations, empty))
            count = count + 1;
        i = i + 1;
    }
    return count;
}
/**
 * How many problems the account's verdict names: each refusal, unread record and incomplete source, a missing set of
 * sources, each source not accounted for, each obligation with no evidence of its kind and key, and each piece of
 * evidence with no obligation.
 */
function problemCount(ledger) {
    // Note: a count, never negative, which the verdict's last line names.
    //@ ensures \result >= 0
    // A trust account counts no problem when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
    //@ ensures \result === 0 <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
    let missing = 0;
    if (ledger.sources.length === 0)
        missing = 1;
    const unaccounted = unaccountedCount(ledger.sources, ledger.obligations, ledger.empty);
    const uncovered = unmatchedCount(ledger.obligations, ledger.evidence);
    const stray = unmatchedCount(ledger.evidence, ledger.obligations);
    return ledger.refusals.length + ledger.unread.length + ledger.incomplete.length + missing + unaccounted + uncovered + stray;
}
/** Whether the account is justified: it has no problem at all. */
function justified(ledger) {
    // A trust account is justified when, and only when, nothing was refused, left unread or read only in part, it has sources, each accounted for, and its obligations and evidence match
    //@ ensures \result <==> (ledger.refusals.length === 0 && ledger.unread.length === 0 && ledger.incomplete.length === 0 && ledger.sources.length > 0 && forall(s: nat, s < ledger.sources.length ==> (exists(j: nat, j < ledger.obligations.length && ledger.obligations[j].source === ledger.sources[s]) || exists(d: nat, d < ledger.empty.length && ledger.empty[d] === ledger.sources[s]))) && forall(m: nat, m < ledger.obligations.length ==> exists(j: nat, j < ledger.evidence.length && ledger.evidence[j].kind === ledger.obligations[m].kind && ledger.evidence[j].key === ledger.obligations[m].key)) && forall(j: nat, j < ledger.evidence.length ==> exists(m: nat, m < ledger.obligations.length && ledger.obligations[m].kind === ledger.evidence[j].kind && ledger.obligations[m].key === ledger.evidence[j].key)))
    return problemCount(ledger) === 0;
}
return { hasMatch, unmatchedCount, accountedFor, unaccountedCount, problemCount, justified };
})();

// trust/ledger.ts
const module_trust_ledger = (() => {
/**
 * The ledger a trust account fills as it reads, and the verdict it ends with. An account records each input it was
 * given (a source), each obligation it has to check, which names the source it was enumerated from, and each piece of
 * evidence the tools' own output shows; each problem it finds, each tool record it can't read and each source it can't
 * read whole, printing their lines as it goes. The verdict adds a line for a missing set of sources, each source not
 * accounted for, each obligation with no evidence and each piece of evidence with no obligation, then the last line,
 * which ledger-rules.ts decides: `trust account: justified` only on positive evidence for every obligation, with every
 * source accounted for. A ledger's facts are private to it, so only this module adds to them or reads them, and only a
 * ledger this module made can be judged. It imports only ledger-rules.ts, so the committed trust gate can carry it.
 */
const { accountedFor, hasMatch, justified, problemCount } = module_trust_ledger_rules;
/** The last line of an account that holds, which the prove command and CI read. */
const justifiedLine = "trust account: justified";
/** The line for an obligation no evidence covers. */
const uncoveredLine = (fact) => `UNPROVED   ${fact.where}  ${fact.kind} ${fact.key}: the tools' output holds no evidence for it`;
/** The line for evidence that covers no obligation. */
const strayLine = (fact) => `STRAY      ${fact.where}  ${fact.kind} ${fact.key}: evidence for nothing the account had to check`;
/** One trust account's ledger. A new one has no source, so nothing it could be justified on. */
class TrustLedger {
    #facts = { sources: [], empty: [], obligations: [], evidence: [], refusals: [], unread: [], incomplete: [] };
    /**
     * Records `name`, an input the account was given, which it must account for: by an obligation enumerated from it, or
     * by its obligation source's word that it holds nothing to check.
     */
    source(name) {
        this.#facts.sources.push(name);
    }
    /**
     * Records something the account has to check, enumerated from the source `from`: `kind` names what checks it, `key`
     * which one, so that evidence of the same kind and key, and only that, covers it; `where` is only shown. A source the
     * account wasn't given is a problem, and the line naming it comes back for the account to print.
     */
    obligation(from, kind, key, where) {
        this.#facts.obligations.push({ kind, key, source: from, where });
        return this.#unknown(from);
    }
    /** Records what the tools' own output shows was checked, for the obligation of the same kind and key. */
    evidence(kind, key, where) {
        this.#facts.evidence.push({ kind, key, source: "", where });
    }
    /** Records a problem the account found, and gives back `line`, its line, for the account to print. */
    refusal(line) {
        this.#facts.refusals.push(line);
        return line;
    }
    /** Records a tool record the account can't read, and gives back `line`, its line, for the account to print. */
    unread(line) {
        this.#facts.unread.push(line);
        return line;
    }
    /** Records a source the account couldn't read whole, and gives back `line`, its line, for the account to print. */
    incomplete(line) {
        this.#facts.incomplete.push(line);
        return line;
    }
    /**
     * The records a tool-output reader read, after recording each record it couldn't read as unread, its line, `UNREAD`
     * and `subject` before the reader's own words, added to `lines` for the account to print.
     */
    records(read, subject, lines) {
        for (const entry of read.unread)
            lines.push(this.unread(`UNREAD     ${subject}: ${entry}`));
        return read.records;
    }
    /**
     * Says that the obligation source read all of the source `name` and found nothing in it to check. Only that source
     * calls it, after reading everything: a read that fails records the source as incomplete instead. A source the account
     * wasn't given is a problem, and the line naming it comes back for the account to print.
     */
    nothingToCheck(name) {
        this.#facts.empty.push(name);
        return this.#unknown(name);
    }
    /** The refusal of a source the account wasn't given, which an obligation or a declaration named: its line. */
    #unknown(name) {
        return this.#facts.sources.includes(name) ? undefined : this.refusal(`UNKNOWN    ${name}: not a source the account was given`);
    }
    /**
     * The lines the verdict adds after the account's own, ending with its last line, and whether the account holds: a
     * line for a missing set of sources, each source not accounted for, each obligation no evidence of its kind and key
     * covers, and each piece of evidence that covers no obligation, then `trust account: justified` only when the ledger
     * has no problem at all, else how many.
     */
    verdict() {
        const facts = this.#facts;
        const lines = [];
        if (facts.sources.length === 0)
            lines.push("EMPTY      the account was given nothing to check: an account with no source proves nothing");
        for (const name of facts.sources)
            if (!accountedFor(name, facts.obligations, facts.empty))
                lines.push(`SKIPPED    ${name}: no obligation was enumerated from it, and nothing says it holds none`);
        for (const fact of facts.obligations)
            if (!hasMatch(fact, facts.evidence))
                lines.push(uncoveredLine(fact));
        for (const fact of facts.evidence)
            if (!hasMatch(fact, facts.obligations))
                lines.push(strayLine(fact));
        const holds = justified(facts);
        lines.push(holds ? justifiedLine : `trust account: ${problemCount(facts)} problem(s): read the lines above`);
        return { lines, justified: holds };
    }
}
return { justifiedLine, TrustLedger };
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
            // `command` runs the dotnet program itself, never a shell function of that name. No MSBuild node or compiler
            // server outlives the build (MSBuild reads UseSharedCompilation from the environment, as a property): the
            // install would wait for one, which holds what the install gives its commands.
            '(cd "$d" && export MSBUILDDISABLENODEREUSE=1 UseSharedCompilation=false && command "$dotnet" build Pal.slnx)',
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
const { commandProgram, notOnPath, spawnProgram } = module_program_launch;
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
    const file = commandProgram(argv[0], cwd, env);
    if (file === undefined)
        return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
    const child = spawnProgram(file, argv.slice(1), { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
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
 *   throws where palcs takes the arithmetic to wrap;
 * - a member pal-csharp must verify with no function in a module F* verified cleanly at the C# start palcs's provenance
 *   (`source_range_info.json`) records for it: each method, constructor, operator, property or indexer with a body in
 *   the files given, and each lambda palcs lifts, as the C# compiler reads them (`palcsObligations`), unless
 *   pal-csharp's own rules exempt it, which the account prints. A module counts only when F* says it verified it, with
 *   no error and no escape, so a member palcs silently skips, or one F* never verified, is unproved.
 *
 * It imports only Node's own modules and pdd-kit modules that do, since the committed trust gate carries it.
 */
const { pathFrom, repositoryPath, shownPath } = module_workflows_lib_repository_paths;
const { escapeReport, scanFStarSource, tacticAdmit } = module_backends_fstar_kit_report;
const { readFStarOutput } = module_readers_fstar;
const { readSourceRanges } = module_readers_palcs_ranges;
const { commandProgram, notOnPath, spawnProgram } = module_program_launch;
const { TrustLedger } = module_trust_ledger;
const { matchTrusted, readSourceText } = module_backends_trust_kit_sites;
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
using Microsoft.CodeAnalysis.Operations;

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

// The members pal-csharp must verify, each a \`member\` line at the token palcs's provenance records for it: each method,
// constructor, operator, property or indexer with a body in the files given, and each lambda in one. A member pal-csharp's
// own rules exempt carries why in its message: a ghost member, an override of a [Model], a specification binding, a
// member of a specification type, of an exception class, a [Region] class's constructor, or, under
// [assembly: TranslateAnnotatedOnly], an unannotated member; and a lambda passed to PalLang or to another assembly.
bool PalAttribute(AttributeData a) => a.AttributeClass?.ContainingNamespace?.ToDisplayString() == "PalLang";
bool PalNamed(ISymbol? s, params string[] names) => s is not null && s.GetAttributes().Any(a => PalAttribute(a) && names.Contains(a.AttributeClass!.Name));
bool Annotated(ISymbol? s) => s is not null && s.GetAttributes().Any(PalAttribute);
var annotatedOnly = compilation.Assembly.GetAttributes().Any(a => PalAttribute(a) && a.AttributeClass!.Name == "TranslateAnnotatedOnlyAttribute");
bool SpecTypeDeclaration(INamedTypeSymbol? t) => t is not null && (PalNamed(t, "SpecTypeAttribute") || t.GetMembers().Any(m => PalNamed(m, "SpecOpAttribute", "SpecCtorAttribute", "RegionOpAttribute")));
bool ModelChain(ISymbol? s) => s switch
{
    IPropertySymbol p => PalNamed(p, "ModelAttribute") || ModelChain(p.OverriddenProperty),
    IMethodSymbol m => PalNamed(m, "ModelAttribute") || ModelChain(m.OverriddenMethod),
    _ => false,
};
// The framework's System.Exception, from the assembly that declares System.Object, so a type the code declares with
// the same name is never taken for it.
var frameworkException = compilation.GetSpecialType(SpecialType.System_Object).ContainingAssembly.GetTypeByMetadataName("System.Exception");
bool ExceptionClass(INamedTypeSymbol? t)
{
    for (var at = t; at is not null; at = at.BaseType) if (frameworkException is not null && SymbolEqualityComparer.Default.Equals(at, frameworkException)) return true;
    return false;
}
// Whether converting a value to the target type runs no code: an identity conversion, or an implicit numeric, constant,
// null or default literal, enumeration, reference, boxing or nullable one, never to a tuple; not a user-defined one,
// one bound at run time (dynamic), or any other kind, which may call code (a tuple's elements, an interpolated string
// handler, a span, a collection or a target-typed new).
bool PlainConversion(ExpressionSyntax value, ITypeSymbol? target, SemanticModel model)
{
    if (target is null) return false;
    var conversion = model.ClassifyConversion(value, target);
    if (!conversion.Exists || conversion.IsUserDefined || conversion.IsDynamic) return false;
    return conversion.IsIdentity || conversion.IsImplicit && (conversion.IsNumeric || conversion.IsConstantExpression || conversion.IsNullLiteral
        || conversion.IsDefaultLiteral || conversion.IsEnumeration || conversion.IsReference || conversion.IsBoxing
        || conversion.IsNullable && target is INamedTypeSymbol { TypeArguments: [{ IsTupleType: false }] });
}
// Whether a constructor of the type only stores parameters and constants in the new object's own instance fields and
// auto-properties, as pal-csharp models it, the record it builds: each store's destination an instance field or an
// auto-property the type declares, through no setter code and no user-defined conversion; and the constructor it chains
// to, written or not, one that does the same, or System.Object's or System.Exception's own, given only parameters and
// constants.
bool ChainsToStores(IMethodSymbol target, int depth) => target.ContainingType.SpecialType == SpecialType.System_Object
    || frameworkException is not null && SymbolEqualityComparer.Default.Equals(target.ContainingType, frameworkException)
    || target.DeclaringSyntaxReferences.Length > 0 && target.DeclaringSyntaxReferences.All(r => r.GetSyntax() is ConstructorDeclarationSyntax next && OnlyStores(next, compilation.GetSemanticModel(next.SyntaxTree), target.ContainingType, depth + 1));
bool OnlyStores(ConstructorDeclarationSyntax c, SemanticModel model, INamedTypeSymbol type, int depth = 0)
{
    bool Plain(ExpressionSyntax x) => model.GetConstantValue(x).HasValue || model.GetSymbolInfo(x).Symbol is IParameterSymbol;
    bool Own(ISymbol? destination) => destination switch
    {
        IFieldSymbol { IsStatic: false } field => SymbolEqualityComparer.Default.Equals(field.ContainingType, type),
        IPropertySymbol { IsStatic: false } property => SymbolEqualityComparer.Default.Equals(property.ContainingType, type)
            && type.GetMembers().OfType<IFieldSymbol>().Any(f => SymbolEqualityComparer.Default.Equals(f.AssociatedSymbol, property)),
        _ => false,
    };
    bool Store(ExpressionSyntax x) => x is AssignmentExpressionSyntax a && a.IsKind(SyntaxKind.SimpleAssignmentExpression)
        && (a.Left is IdentifierNameSyntax || a.Left is MemberAccessExpressionSyntax { Expression: ThisExpressionSyntax })
        && model.GetSymbolInfo(a.Left).Symbol is { } destination && Own(destination) && Plain(a.Right)
        && PlainConversion(a.Right, model.GetTypeInfo(a.Left).Type, model);
    if (depth > 8) return false;
    if (c.Initializer is { } chained)
    {
        if (model.GetSymbolInfo(chained).Symbol is not IMethodSymbol target || !ChainsToStores(target, depth)) return false;
        if (!chained.ArgumentList.Arguments.All(argument => Plain(argument.Expression) && PlainConversion(argument.Expression, model.GetTypeInfo(argument.Expression).ConvertedType, model))) return false;
    }
    // Without an initializer, a class's constructor still calls its base type's, the one the compiler binds, given only
    // the constant defaults of its optional parameters; a struct's calls none.
    else if ((model.GetOperation(c) as IConstructorBodyOperation)?.Initializer is { } implicitCall)
    {
        if (implicitCall is not IExpressionStatementOperation { Operation: IInvocationOperation call } || !ChainsToStores(call.TargetMethod, depth)
            || !call.Arguments.All(argument => argument.ArgumentKind == ArgumentKind.DefaultValue && argument.Value.ConstantValue.HasValue)) return false;
    }
    else if (!type.IsValueType) return false;
    if (c.ExpressionBody is { } arrow) return Store(arrow.Expression);
    return c.Body is null || c.Body.Statements.All(statement => statement is ExpressionStatementSyntax { Expression: var x } && Store(x));
}
// Whether an initializer runs no code of its own: a constant, a default, or an empty array (new T[0], Array.Empty<T>(),
// which pal-csharp reads as a fresh empty array, R22.8), with any ! or parentheses around it.
bool NoCode(ExpressionSyntax value, SemanticModel model, ITypeSymbol? target)
{
    if (!PlainConversion(value, target, model)) return false;
    while (value is PostfixUnaryExpressionSyntax { RawKind: (int)SyntaxKind.SuppressNullableWarningExpression } or ParenthesizedExpressionSyntax)
        value = value is PostfixUnaryExpressionSyntax suppressed ? suppressed.Operand : ((ParenthesizedExpressionSyntax)value).Expression;
    if (model.GetConstantValue(value).HasValue || value.IsKind(SyntaxKind.DefaultLiteralExpression) || value is DefaultExpressionSyntax) return true;
    if (value is ArrayCreationExpressionSyntax { Initializer: null } array && array.Type.RankSpecifiers.Count == 1 && array.Type.RankSpecifiers[0].Sizes is [var size] && model.GetConstantValue(size) is { HasValue: true, Value: 0 }) return true;
    return value is InvocationExpressionSyntax { ArgumentList.Arguments.Count: 0 } call && model.GetSymbolInfo(call).Symbol is IMethodSymbol { Name: "Empty", ContainingType: var type } && type.ToDisplayString() == "System.Array";
}
// Whether a field's or a property's initializer is code the account asks about: not a specification's, and under
// [assembly: TranslateAnnotatedOnly] only in a type pal-csharp's annotations reach.
bool InitializerAsked(ISymbol member)
{
    if (PalNamed(member, "SpecAttribute", "ModelAttribute") || member.ContainingType is not { } owner || SpecTypeDeclaration(owner) || PalNamed(owner, "SpecAttribute")) return false;
    return !annotatedOnly || owner.GetAttributes().Any(PalAttribute) || owner.GetMembers().Any(m => Annotated(m) || m is IPropertySymbol p && (Annotated(p.GetMethod) || Annotated(p.SetMethod)));
}
string? Exempt(ISymbol symbol)
{
    if (PalNamed(symbol, "SpecAttribute", "LemmaAttribute", "ModelAttribute")) return "ghost: a [Spec], [Lemma] or [Model]";
    if (ModelChain(symbol)) return "an override of a [Model], a specification (R9.6)";
    if (PalNamed(symbol, "SpecOpAttribute", "SpecCtorAttribute", "SpecCaseAttribute", "SpecBindingAttribute")) return "a specification binding, its F* meaning trusted as written";
    if (SpecTypeDeclaration(symbol.ContainingType)) return "a member of a specification type (R11.1a)";
    // An exception class's, or a [Region] class's, constructor that only stores its parameters and constants in the
    // object's own fields: pal-csharp models it as the record it builds and never compiles its body. Any other code in
    // such a class is asked for, and unproved when palcs passes it over.
    if (symbol is IMethodSymbol { MethodKind: MethodKind.Constructor } ctor && (ExceptionClass(symbol.ContainingType) || PalNamed(symbol.ContainingType, "RegionAttribute"))
        && ctor.DeclaringSyntaxReferences.All(r => r.GetSyntax() is ConstructorDeclarationSyntax c && OnlyStores(c, compilation.GetSemanticModel(c.SyntaxTree), ctor.ContainingType)))
        return ExceptionClass(symbol.ContainingType) ? "an exception class's constructor that only stores its parameters, in palcs's Exceptions module (R19.1)" : "a [Region] class's constructor that only stores its parameters (R27.16)";
    // A property's or an indexer's contract may sit on the property or on an accessor (R22.13).
    var annotated = Annotated(symbol) || symbol is IMethodSymbol { AssociatedSymbol: { } owner } && Annotated(owner)
        || symbol is IPropertySymbol p && (Annotated(p.GetMethod) || Annotated(p.SetMethod));
    if (annotatedOnly && !annotated) return "unannotated, outside [assembly: TranslateAnnotatedOnly]'s scope (R20.1, R22.3)";
    return null;
}
void PrintMember(SyntaxToken token, string name, string role, string? exempt, string kind = "member", ISymbol? function = null)
{
    var span = token.GetLocation().GetLineSpan();
    // The function palcs names for it (Pal.Compiler's Naming.Of, R2.1), so a setter's evidence is told from a getter's by its name.
    var named = function is null ? null : Pal.Compiler.Frontend.Naming.Of(function);
    Console.WriteLine(JsonSerializer.Serialize(new { kind, file = span.Path, line = span.StartLinePosition.Line + 1, character = span.StartLinePosition.Character, name, role, message = exempt, function = named }));
}
bool HasBody(SyntaxNode? body) => body is not null;
var given = new HashSet<string>(args.Select(Path.GetFullPath));
foreach (var tree in compilation.SyntaxTrees.Where(t => given.Contains(Path.GetFullPath(t.FilePath))))
{
    var model = compilation.GetSemanticModel(tree);
    // The lambdas palcs lifts into functions of their own in a member it verifies: each passed, with each lambda around
    // it, to a method the compilation declares. One passed to PalLang (Pal.Forall) is specification, and one passed to
    // a method from another assembly (LINQ) is read through that method's image, so neither is a function of its own.
    void Lambdas(SyntaxNode member, ISymbol symbol)
    {
        foreach (var lambda in member.DescendantNodes().OfType<AnonymousFunctionExpressionSyntax>())
        {
            var lifted = true;
            for (SyntaxNode? at = lambda; at is not null && at != member; at = at.Parent)
            {
                if (at is not AnonymousFunctionExpressionSyntax || at.Parent is not ArgumentSyntax { Parent.Parent: InvocationExpressionSyntax call }) continue;
                var target = model.GetSymbolInfo(call).Symbol as IMethodSymbol;
                if (target is null || target.ContainingNamespace?.ToDisplayString() == "PalLang" || target.OriginalDefinition.DeclaringSyntaxReferences.IsEmpty) lifted = false;
            }
            PrintMember(lambda.GetFirstToken(), $"a lambda in {symbol.ToDisplayString()}", "", lifted ? null : "passed to PalLang or to a method another assembly declares, so no function of its own");
        }
    }
    foreach (var node in tree.GetRoot().DescendantNodes())
    {
        switch (node)
        {
            // A method or a constructor, at its name as palcs's provenance records it; an operator, a conversion and any
            // other method declaration at its first token, as palcs takes it (Pal.Compiler's Candidate.Identifier).
            case BaseMethodDeclarationSyntax method when method.Body is not null || method.ExpressionBody is not null:
            {
                if (model.GetDeclaredSymbol(method) is not IMethodSymbol symbol) continue;
                if (method is DestructorDeclarationSyntax) { PrintMember(method.GetFirstToken(), symbol.ToDisplayString(), "", "a destructor, a member shape the trust account doesn't classify", "unclassified"); continue; }
                var token = method switch { MethodDeclarationSyntax m => m.Identifier, ConstructorDeclarationSyntax c => c.Identifier, _ => method.GetFirstToken() };
                var exempt = Exempt(symbol);
                PrintMember(token, symbol.ToDisplayString(), "", exempt);
                if (exempt is null) Lambdas(method, symbol);
                continue;
            }
            // A property or an indexer: each accessor with a body is a function of its own (R9.20, R22.13), all at the
            // property's name or the indexer's this, a setter apart from the getter by its role.
            case BasePropertyDeclarationSyntax property when property is PropertyDeclarationSyntax or IndexerDeclarationSyntax:
            {
                if (model.GetDeclaredSymbol(property) is not IPropertySymbol symbol) continue;
                var token = property is PropertyDeclarationSyntax named ? named.Identifier : ((IndexerDeclarationSyntax)property).ThisKeyword;
                if (property is PropertyDeclarationSyntax { Initializer.Value: var value } && !NoCode(value, model, symbol.Type) && InitializerAsked(symbol))
                    PrintMember(token, symbol.ToDisplayString(), "", "a property initializer that runs code, which the trust account doesn't classify", "unclassified");
                var arrow = property is PropertyDeclarationSyntax p ? p.ExpressionBody : ((IndexerDeclarationSyntax)property).ExpressionBody;
                if (arrow is not null)
                {
                    var exempt = Exempt(symbol);
                    PrintMember(token, symbol.ToDisplayString(), "get", exempt);
                    if (exempt is null) Lambdas(property, symbol);
                    continue;
                }
                foreach (var accessor in property.AccessorList is null ? Enumerable.Empty<AccessorDeclarationSyntax>() : property.AccessorList.Accessors)
                {
                    if (accessor.Body is null && accessor.ExpressionBody is null) continue;
                    var role = accessor.Keyword.ValueText;
                    if (role is not ("get" or "set" or "init")) { PrintMember(accessor.Keyword, $"{symbol.ToDisplayString()}.{role}", role, "an accessor the trust account doesn't classify", "unclassified"); continue; }
                    var exempt = Exempt(symbol) ?? (model.GetDeclaredSymbol(accessor) is { } method ? Exempt(method) : null);
                    PrintMember(token, $"{symbol.ToDisplayString()}.{role}", role == "get" ? "get" : "set", exempt, "member", model.GetDeclaredSymbol(accessor));
                    if (exempt is null) Lambdas(accessor, symbol);
                }
                continue;
            }
            // A field's or an auto-property's initializer that runs code when the object, or the type, is made; palcs passes
            // such code over.
            case VariableDeclaratorSyntax { Initializer.Value: var value, Parent.Parent: FieldDeclarationSyntax or EventFieldDeclarationSyntax } variable
                when !NoCode(value, model, (model.GetDeclaredSymbol(variable) as IFieldSymbol)?.Type ?? (model.GetDeclaredSymbol(variable) as IEventSymbol)?.Type):
            {
                var field = model.GetDeclaredSymbol(variable);
                if (field is null || !InitializerAsked(field)) continue;
                PrintMember(variable.Identifier, field.ToDisplayString(), "", $"{(field is IEventSymbol ? "an event's" : "a field")} initializer that runs code, which the trust account doesn't classify", "unclassified");
                continue;
            }
            // Executable code in a shape the account doesn't classify: never passed over, never exempt.
            case EventDeclarationSyntax e when e.AccessorList?.Accessors.Any(a => a.Body is not null || a.ExpressionBody is not null) == true:
                PrintMember(e.Identifier, model.GetDeclaredSymbol(e)?.ToDisplayString() ?? e.Identifier.ValueText, "", "an event with accessors, a member shape the trust account doesn't classify", "unclassified");
                continue;
            case LocalFunctionStatementSyntax local when local.Body is not null || local.ExpressionBody is not null:
                PrintMember(local.Identifier, local.Identifier.ValueText, "", "a local function, a member shape the trust account doesn't classify", "unclassified");
                continue;
            case GlobalStatementSyntax global:
                PrintMember(global.GetFirstToken(), "a top-level statement", "", "a top-level statement, which the trust account doesn't classify", "unclassified");
                continue;
            case TypeDeclarationSyntax type when type.ParameterList is not null:
                // A primary constructor has no body of its own: its parameters are captured, or for a record are its
                // properties, which the compiler writes. Arguments it passes to a base constructor are code it runs.
                if (type.BaseList?.Types.OfType<PrimaryConstructorBaseTypeSyntax>().Any(b => b.ArgumentList.Arguments.Count > 0) == true)
                    PrintMember(type.Identifier, model.GetDeclaredSymbol(type)?.ToDisplayString() ?? type.Identifier.ValueText, "", "a primary constructor's arguments to its base, which the trust account doesn't classify", "unclassified");
                continue;
        }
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
    const childEnvironment = { ...process.env, ...env };
    const file = commandProgram(argv[0], cwd, childEnvironment);
    if (file === undefined)
        return done({ code: null, stdout: "", stderr: notOnPath(argv[0]) });
    const child = spawnProgram(file, argv.slice(1), { cwd, env: childEnvironment, stdio: ["ignore", "pipe", "pipe"] });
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
/** The key a member is matched by: its file, the 0-based line and character palcs records, and whether it is a setter. */
const memberKey = (file, line, character, setter) => `${file}:${line}:${character}${setter ? ":set" : ""}`;
/**
 * The obligation source of a palcs run: each member the markers program reads that pal-csharp's rules don't exempt, an
 * obligation of kind `verified` keyed by its file, the 0-based line and character palcs's provenance records for it, and
 * whether it is a setter, from the file it is in; and each piece of executable code the markers program can't classify,
 * unread. An exempt member gets a line saying why. A file the markers were read for whole with nothing
 * to verify is declared to hold nothing to check; when the markers couldn't be read, no file is.
 */
function palcsObligations(ledger, members, files, show, key) {
    const lines = [];
    const asked = new Set();
    for (const member of members ?? []) {
        const from = show(member.file);
        if (member.kind === "unclassified") {
            lines.push(ledger.unread(`UNREAD     ${from}:${member.line}  ${member.name}: ${member.message ?? "a member shape the trust account doesn't classify"}`));
            asked.add(key(member.file));
            continue;
        }
        if (member.message) {
            lines.push(`EXEMPT     ${from}:${member.line}  ${member.name}: ${member.message}`);
            continue;
        }
        asked.add(key(member.file));
        const unknown = ledger.obligation(from, "verified", memberKey(key(member.file), member.line - 1, member.character ?? -1, member.role === "set"), `${from}:${member.line} ${member.name}`);
        if (unknown !== undefined)
            lines.push(unknown);
    }
    if (members !== undefined)
        for (const file of files)
            if (!asked.has(key(file)))
                ledger.nothingToCheck(show(file));
    return lines;
}
/** The trust account of one palcs run, as lines ending with the verdict, and whether it holds. */
async function palcsTrust(options) {
    const root = resolve(options.root);
    const out = resolve(root, options.out);
    const show = (path) => shownPath(root, path);
    /** One key for every spelling of a file the tools and the build report (a link, a Windows 8.3 short name): its repository path. */
    const key = (path) => repositoryPath(root, path) ?? resolve(path);
    const lines = [];
    const ledger = new TrustLedger();
    const fail = (line) => { lines.push(ledger.refusal(line)); };
    const files = options.files.map(file => resolve(root, file));
    for (const file of files)
        ledger.source(show(file));
    const diagnostics = await readFile(join(out, "diagnostics.json"), "utf8").catch(() => undefined);
    if (diagnostics === undefined)
        lines.push(ledger.incomplete(`PALCS      ${show(out)}/diagnostics.json is missing`));
    else {
        let entries = [];
        try {
            entries = JSON.parse(diagnostics);
            if (!Array.isArray(entries))
                throw new Error("not a list");
        }
        catch (error) {
            lines.push(ledger.incomplete(`PALCS      diagnostics.json isn't a list of diagnostics: ${error instanceof Error ? error.message : String(error)}`));
        }
        for (const entry of entries) {
            const at = `${show(resolve(root, entry.file ?? ""))}:${(entry.range?.start?.line ?? -1) + 1}`;
            if (entry.code === "PALCS0900" || entry.code === "PALCS0902")
                fail(`ASSUMPTION ${entry.code} ${at}  ${entry.message ?? ""}  (an [Admit] or a Pal.Assume is never trusted, whatever comment it has: prove it instead)`);
            else if (entry.severity === "error")
                fail(`PALCS      ${entry.code ?? "?"} ${at}  ${entry.message ?? ""}`);
        }
    }
    // The modules F* verified with no error and no escape, by module name: the evidence a member was verified comes only from these.
    const verified = new Set();
    const modules = (await readdir(out).catch(() => [])).filter(name => name.endsWith(".fst") || name.endsWith(".fsti")).sort();
    for (const name of modules) {
        const messages = await readFile(join(out, `${name}.messages`), "utf8").catch(() => undefined);
        let clean = messages !== undefined;
        if (messages === undefined)
            lines.push(ledger.incomplete(`F*         ${name}: F* wasn't run on it, or its messages weren't kept in ${name}.messages`));
        else {
            const before = lines.length;
            const read = ledger.records(readFStarOutput(messages), `${name}.messages`, lines);
            if (lines.length > before)
                clean = false;
            const issues = read.flatMap(record => record.kind === "issue" ? [record.issue] : []);
            const errorsReported = Math.max(0, ...read.flatMap(record => record.kind === "errors" ? [record.count] : []));
            // F*'s own count of the errors it reported is evidence of an error even when none of them is in the file.
            if (errorsReported > 0 && !issues.some(issue => issue.level === "Error")) {
                clean = false;
                fail(`F*         ${name}: F* says it reported ${errorsReported} error(s), and none of them is in its messages`);
            }
            for (const issue of issues) {
                const at = `${basename(issue.file ?? name)}:${issue.line}`;
                if (issue.level === "Error") {
                    clean = false;
                    fail(`F*         ERROR ${issue.number ?? -1} ${at}: ${issue.text.slice(0, 300)}`);
                }
                else if (issue.number === escapeReport || issue.number === tacticAdmit) {
                    clean = false;
                    fail(`ESCAPE     F* reports ${issue.number}, ${at}: ${issue.text.slice(0, 300)}`);
                }
            }
            if (clean)
                for (const record of read)
                    if (record.kind === "verified" && !record.iface && `${record.module}.fst` === name)
                        verified.add(record.module);
        }
        const escapes = scanFStarSource(await readFile(join(out, name), "utf8"));
        if (escapes.length)
            verified.delete(name.replace(/\.fsti?$/, ""));
        for (const marker of escapes)
            fail(`ESCAPE     generated ${name}:${marker.line}: ${marker.marker}: ${marker.text}  (an assume or admit is never trusted, whatever comment it has: prove it instead)`);
    }
    // What palcs records of the C# each construct came from, read whole; matched to the members below.
    const ranges = await readFile(join(out, "source_range_info.json"), "utf8").catch(() => undefined);
    if (ranges === undefined)
        lines.push(ledger.incomplete(`PALCS      ${show(out)}/source_range_info.json is missing: palcs's record of the C# each construct came from wasn't kept`));
    const constructs = ranges === undefined ? [] : ledger.records(readSourceRanges(ranges), "source_range_info.json", lines);
    const sources = new Map();
    for (const path of files) {
        const text = await readFile(path, "utf8").catch(() => undefined);
        if (text === undefined)
            lines.push(ledger.incomplete(`PROBLEM    ${show(path)} can't be read`));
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
        lines.push(ledger.incomplete(`PROBLEM    ${markers}`));
    else {
        for (const marker of markers) {
            if (marker.kind === "member" || marker.kind === "unclassified")
                continue;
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
    const members = typeof markers === "string" ? undefined : markers.filter(marker => marker.kind === "member" || marker.kind === "unclassified");
    lines.push(...palcsObligations(ledger, members, files, show, key));
    // Each function palcs emitted for a member, from a module F* verified cleanly: the member's evidence, at its C# start.
    // A setter's function is the one palcs names for the setter (Naming.Of, R2.1); every other function at a member's
    // start, a getter's, a method's, a view's variant of it (R32.13), is the member's own.
    const setters = new Set((members ?? []).filter(member => member.role === "set" && member.function).map(member => `${memberKey(key(member.file), member.line - 1, member.character ?? -1, false)}\0${member.function}`));
    for (const construct of constructs) {
        if (!construct.construct.startsWith("func_") || construct.module !== `Func_${construct.construct.slice(5)}` || !verified.has(construct.module))
            continue;
        const at = memberKey(key(resolve(root, construct.file)), construct.line, construct.character, false);
        ledger.evidence("verified", memberKey(key(resolve(root, construct.file)), construct.line, construct.character, setters.has(`${at}\0${construct.construct.slice(5)}`)), construct.module);
    }
    const ir = await readFile(join(out, palcsIrFile), "utf8").catch(() => undefined);
    if (ir === undefined)
        lines.push(ledger.incomplete(`PALCS      ${show(out)}/${palcsIrFile} is missing: the IR \`palcs --print-ir\` prints, which shows each Pal.InlinePulse, wasn't kept`));
    else
        for (const inline of irInlinePulses(ir, root))
            sites.push(place("Pal.InlinePulse, raw Pulse pal-csharp takes as written", inline.file, inline.line));
    const trust = matchTrusted(sites, [...sources.values()], options.owned ?? (() => true), root);
    for (const line of trust.lines)
        lines.push(/^(?:MISSING|STRAY) /.test(line) ? ledger.refusal(line) : line);
    const verdict = ledger.verdict();
    lines.push(...verdict.lines);
    return { text: lines.join("\n"), ok: verdict.justified };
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
return { trustedAttributes, palcsIrFile, palcsBin, releaseBuild, boundMarkers, irInlinePulses, palcsObligations, palcsTrust, csharpProjectFiles };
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
const { resolveProgram, spawnProgramSync } = module_program_launch;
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
    const git = resolveProgram("git");
    const top = git === undefined ? undefined : spawnProgramSync(git, ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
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

/* src/backends/fstar-kit/LICENSE-FStar.txt, the license the code above from src/backends/fstar-kit comes under:

Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   Copyright 2008-2014 Nikhil Swamy and Microsoft Research

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
*/
return trustGateModule;
})();

const verusGate = await (async () => {
// platform-rules.ts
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

// system.ts
const module_backends_verus_system = (() => {
const { buildFor, platformLabel, platformName, rowFor } = module_backends_verus_platform_rules;
/**
 * The machine a tool's install runs on, as pdd-kit names it to choose the tool's build: Node's `<platform>-<arch>`
 * (`linux-x64`, `darwin-arm64`, `win32-x64`, ...), with `-musl` after it on a Linux whose C library is musl, such as
 * Alpine Linux (`linux-x64-musl`). A Linux build named without `-musl` is a glibc one, which doesn't run on musl. Node
 * and the sh lines of an install tell musl apart by asking the C library, never by `uname`, which names a musl Linux as
 * it names a glibc one. A pin lists its builds by these names, so a build it gains for musl is installed with no other
 * change. This module is ../system.ts as it is, kept here because trust-gate.mjs's Verus body is built from this
 * folder's modules alone; verus-environment.test.ts holds the two the same.
 */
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

// unzip.ts
const module_backends_verus_unzip = (() => {
/**
 * The sh lines that find what unpacks a zip on this machine, for `unzipLine`: the system's own unzip where there is
 * one; else, under Git for Windows or MSYS2 (`MINGW*`, `MSYS*`), Windows' own tar.exe, a bsdtar that reads zips from
 * Windows 10 1803 on, named by its full path in System32 (`cygpath -u -S`) as curl.exe is. Git for Windows ships no
 * unzip since 2.56.1(2). They read `$system`, `uname -s` and `uname -m` joined by a dash, and set `unzip_program`, the
 * system's unzip by its absolute path or nothing (never a function or alias of that name, which `command -v` names
 * first), and `unzip_tar`. The Verus install unpacks its zip this way. This module is ../unzip.ts as it is, kept here
 * because trust-gate.mjs's Verus body is built from this folder's modules alone; verus-environment.test.ts holds the
 * two the same.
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

// rusttext.ts
const module_backends_verus_rusttext = (() => {
/**
 * Reading Rust source as rustc lexes it, enough for the checks that need to know where code, comments and strings are:
 * line and block comments (block comments nest), string, byte-string, C-string and raw-string literals (`r`, `br` and
 * `cr`) with any number of `#`s, and char literals as against lifetimes. Nothing here parses Rust; it only says which characters are code.
 */
/** `text` with every comment and literal blanked to spaces (newlines kept, so offsets and lines stay), the comments, and where each literal is. */
function maskRust(text) {
    const out = text.split("");
    const comments = [];
    const literals = [];
    const blank = (from, to) => {
        for (let at = from; at < to; at++)
            if (out[at] !== "\n")
                out[at] = " ";
    };
    let line = 1;
    const lineAt = (from, to) => {
        for (let at = from; at < to; at++)
            if (text[at] === "\n")
                line++;
    };
    let at = 0;
    while (at < text.length) {
        const char = text[at];
        const next = text[at + 1];
        if (char === "/" && next === "/") {
            let end = at;
            while (end < text.length && text[end] !== "\n")
                end++;
            comments.push({ start: at, end, line, lineComment: true, text: text.slice(at, end) });
            blank(at, end);
            at = end;
        }
        else if (char === "/" && next === "*") {
            let depth = 0;
            let end = at;
            while (end < text.length) {
                if (text[end] === "/" && text[end + 1] === "*") {
                    depth++;
                    end += 2;
                }
                else if (text[end] === "*" && text[end + 1] === "/") {
                    depth--;
                    end += 2;
                    if (depth === 0)
                        break;
                }
                else
                    end++;
            }
            comments.push({ start: at, end, line, lineComment: false, text: text.slice(at, end) });
            blank(at, end);
            lineAt(at, end);
            at = end;
        }
        else if (/[rbc]/.test(char) && !/[A-Za-z0-9_]/.test(text[at - 1] ?? "")) {
            // A raw string (`r"…"`, `br#"…"#`, a C string's `cr#"…"#`), a byte string or C string (`b"…"`, `c"…"`), or a byte.
            const raw = /^(?:br|cr|r)(#*)"/.exec(text.slice(at, at + 260));
            const byte = /^[bc]"/.exec(text.slice(at, at + 2)) ?? /^b'/.exec(text.slice(at, at + 2));
            if (raw) {
                const close = `"${raw[1]}`;
                const from = at + raw[0].length;
                const end = text.indexOf(close, from);
                const stop = end < 0 ? text.length : end + close.length;
                literals.push({ start: at, end: stop });
                blank(at, stop);
                lineAt(at, stop);
                at = stop;
            }
            else if (byte) {
                const stop = quoted(text, at + 1, text[at + 1]);
                literals.push({ start: at, end: stop });
                blank(at, stop);
                lineAt(at, stop);
                at = stop;
            }
            else {
                if (char === "\n")
                    line++;
                at++;
            }
        }
        else if (char === "\"") {
            const stop = quoted(text, at, "\"");
            literals.push({ start: at, end: stop });
            blank(at, stop);
            lineAt(at, stop);
            at = stop;
        }
        else if (char === "'") {
            // A char literal is one character or one escape between quotes; anything else is a lifetime or a label.
            const literal = /^'(?:\\(?:u\{[0-9a-fA-F_]*\}|x[0-9a-fA-F]{2}|.)|[^\\'\n])'/u.exec(text.slice(at, at + 16));
            if (literal) {
                literals.push({ start: at, end: at + literal[0].length });
                blank(at, at + literal[0].length);
                at += literal[0].length;
            }
            else
                at++;
        }
        else {
            if (char === "\n")
                line++;
            at++;
        }
    }
    return { code: out.join(""), comments, literals };
}
/** Just past the quote that closes the literal opening at `at` with `quote`, honouring backslash escapes. */
function quoted(text, at, quote) {
    let end = at + 1;
    while (end < text.length && text[end] !== quote)
        end += text[end] === "\\" ? 2 : 1;
    return Math.min(end + 1, text.length);
}
/** The offset just past the bracket that closes the one at `open` in masked code, or the text's end. */
function closingBracket(code, open) {
    let depth = 0;
    for (let at = open; at < code.length; at++) {
        const char = code[at];
        if (char === "(" || char === "[" || char === "{")
            depth++;
        else if ((char === ")" || char === "]" || char === "}") && --depth === 0)
            return at + 1;
    }
    return code.length;
}
/** The line (1-based) of offset `at`. */
const lineOf = (text, at) => {
    let line = 1;
    for (let index = 0; index < at && index < text.length; index++)
        if (text[index] === "\n")
            line++;
    return line;
};
/** Every `verus! { … }` body in masked code, as offsets, the braces included. */
function verusBlocks(code) {
    const blocks = [];
    for (const match of code.matchAll(/\bverus\s*!\s*\{/g)) {
        const open = match.index + match[0].length - 1;
        if (blocks.some(block => block.start <= open && open < block.end))
            continue;
        blocks.push({ start: open, end: closingBracket(code, open) });
    }
    return blocks;
}
/** Each outer attribute in masked code (`#[…]`, spaces allowed after `#`), with its offsets and its text. */
function attributes(code) {
    const found = [];
    for (const match of code.matchAll(/#\s*!?\s*\[/g)) {
        const open = match.index + match[0].length - 1;
        const end = closingBracket(code, open);
        found.push({ start: match.index, end, inner: code.slice(open + 1, end - 1) });
    }
    return found;
}
/** The identifier of masked Rust `code` that ends at offset `end`, read backwards, or "" when none does. */
function wordEndingAt(code, end) {
    let start = end;
    while (start >= 0 && /[A-Za-z0-9_]/.test(code[start]))
        start--;
    return code.slice(start + 1, end + 1);
}
return { maskRust, closingBracket, lineOf, verusBlocks, attributes, wordEndingAt };
})();

// derives.ts
const module_backends_verus_derives = (() => {
const { closingBracket, maskRust } = module_backends_verus_rusttext;
/**
 * Which macro rustc ran for each derive, read from rustc's own record of its macro expansions: the hygiene data that
 * `-Zunpretty=expanded,hygiene -Zverbose-internals` prints after the expanded crate. For each expansion it records the
 * kind of macro and the name the code wrote, where the code invoked it, the expansion it ran in, and the macro's
 * definition (`macro_def_id`, `def_site`); for each syntax context, the expansion that made it. The trust account
 * credits a derive's impl to the compiler only when this record shows rustc's built-in derive wrote it (see account.ts).
 * The record is rustc's debug output, read line by line by its indentation: anything else in it reads as no record, and
 * no derive is credited.
 */
/** `probe/src/lib.rs:6:14: 6:19 (#0)`, as rustc prints a span. */
function readSpan(text) {
    const found = /^(.+):(\d+):(\d+): (\d+):(\d+) \(#(\d+)\)$/.exec(text.trim());
    if (!found)
        return undefined;
    return { file: found[1], from: [Number(found[2]), Number(found[3])], to: [Number(found[4]), Number(found[5])], root: found[6] === "0" };
}
/** The number of a local expansion as rustc prints its id (`crate0::{{expn12}}`), or none for another crate's. */
const localExpansion = (text) => {
    const found = /^crate0::\{\{expn(\d+)\}\}$/.exec(text.trim());
    return found ? Number(found[1]) : undefined;
};
/** The leading spaces of a line. */
const indentOf = (line) => line.length - line.trimStart().length;
/**
 * The fields of the debug-printed struct whose fields start at line `at`, each indented by `indent`: each field's name
 * and its value, a value spread over several lines joined with its spaces left out. It stops at the first line indented
 * less, the struct's closing brace.
 */
function fieldsAt(lines, at, indent) {
    const fields = new Map();
    let index = at;
    while (index < lines.length && indentOf(lines[index]) >= indent) {
        const line = lines[index];
        const found = indentOf(line) === indent ? /^\s*([a-z_]+): (.*)$/.exec(line) : null;
        if (!found) {
            index++;
            continue;
        }
        let value = found[2];
        index++;
        if (/[([{]$/.test(value)) {
            const parts = [value];
            while (index < lines.length && indentOf(lines[index]) > indent)
                parts.push(lines[index++].trim());
            if (index < lines.length)
                parts.push(lines[index++].trim());
            value = parts.join("");
        }
        fields.set(found[1], value.replace(/,$/, ""));
    }
    return { fields, next: index };
}
/** The lines of the list named `name` directly in the record, between its `[` and its `]`, each list entry indented by 8. */
function listLines(lines, name) {
    const start = lines.indexOf(`    ${name}: [`);
    if (start < 0)
        return undefined;
    const end = lines.indexOf("    ],", start + 1);
    return end < 0 ? undefined : lines.slice(start + 1, end);
}
/** An expansion from the fields rustc prints for it. */
function expansionOf(fields) {
    const kind = /^Macro\((\w+),"((?:[^"\\]|\\.)*)",?\)$/.exec((fields.get("kind") ?? "").replace(/\s+/g, ""));
    const parent = localExpansion(fields.get("parent") ?? "");
    const call = readSpan(fields.get("call_site") ?? "");
    const definition = /^Some\(DefId\(\d+:(\d+) ~ (.+)\),?\)$/.exec(fields.get("macro_def_id") ?? "");
    const site = fields.get("def_site") ?? "";
    return {
        kind: kind?.[1] ?? "",
        name: kind?.[2]?.replace(/\\(.)/g, "$1") ?? "",
        ...parent === undefined ? {} : { parent },
        ...call === undefined ? {} : { call },
        ...definition === null || !readSpan(site) ? {} : { macro: { path: definition[2].replace(/\[[0-9a-f]+\]/g, ""), identity: `${definition[1]} ~ ${definition[2]} @ ${site.replace(/ \(#\d+\)$/, "")}` } },
    };
}
/**
 * rustc's record of its macro expansions, read from what `-Zunpretty=expanded,hygiene -Zverbose-internals` prints: the
 * last `HygieneData` comment in `output`, its local expansions in order (an entry rustc left empty reads as none), and
 * its syntax contexts in order. Undefined when there is no such record, or it doesn't read as one.
 */
function readHygiene(output) {
    const start = output.lastIndexOf("\n/*\nHygieneData {\n");
    if (start < 0)
        return undefined;
    const lines = output.slice(start + 4).split("\n");
    const local = listLines(lines, "local_expn_data");
    const contexts = listLines(lines, "syntax_context_data");
    if (local === undefined || contexts === undefined)
        return undefined;
    const expansions = [];
    for (let at = 0; at < local.length;) {
        const line = local[at];
        if (line === "        None,") {
            expansions.push(undefined);
            at++;
        }
        else if (line === "        Some(" && local[at + 1] === "            ExpnData {") {
            const { fields, next } = fieldsAt(local, at + 2, 16);
            if (local[next] !== "            }," || local[next + 1] !== "        ),")
                return undefined;
            expansions.push(expansionOf(fields));
            at = next + 2;
        }
        else
            return undefined;
    }
    const made = [];
    for (let at = 0; at < contexts.length;) {
        if (contexts[at] !== "        SyntaxContextData {")
            return undefined;
        const { fields, next } = fieldsAt(contexts, at + 1, 12);
        if (contexts[next] !== "        },")
            return undefined;
        made.push(localExpansion(fields.get("outer_expn") ?? ""));
        at = next + 1;
    }
    return { expansions, contexts: made };
}
/**
 * The expansion that made the syntax context written in the hygiene comment right after `automatically_derived` in an
 * impl's attributes (`#[automatically_derived /* 442#4 *\/]`): the derive that wrote the impl.
 */
function derivingExpansion(attributes, record) {
    const context = /\bautomatically_derived\s*\/\*\s*\d+#(\d+)\s*\*\/\s*\]/.exec(attributes)?.[1];
    const made = context === undefined ? undefined : record.contexts[Number(context)];
    return made === undefined ? undefined : record.expansions[made];
}
/**
 * The derives written in each `derive(…)` among the attributes of masked Rust `code` from `from` to `to` (a `cfg_attr`'s
 * among them), in order. A word that only ends in `derive` (`my_derive`) isn't one.
 */
function deriveEntries(code, from, to) {
    const entries = [];
    const attributes = code.slice(from, to);
    for (let found = attributes.indexOf("derive"); found >= 0; found = attributes.indexOf("derive", found + 6)) {
        if (/[A-Za-z0-9_]/.test(attributes[found - 1] ?? "") || /[A-Za-z0-9_]/.test(attributes[found + 6] ?? ""))
            continue;
        let open = found + 6;
        while (/\s/.test(attributes[open] ?? ""))
            open++;
        if (attributes[open] !== "(")
            continue;
        const close = closingBracket(attributes, open);
        let at = open + 1;
        for (const entry of attributes.slice(open + 1, close - 1).split(",")) {
            const lead = entry.length - entry.trimStart().length;
            const path = entry.replace(/\s+/g, "");
            if (path)
                entries.push({ path, name: path.split("::").at(-1), start: from + at + lead, end: from + at + entry.trimEnd().length });
            at += entry.length + 1;
        }
    }
    return entries;
}
/**
 * A lookup over `places`, all in one file: for a stretch from `start` to `end`, one of the places around it (starting at
 * or before `start` and ending at or after `end`) whose value `differs` says differs, if any. It sorts the places once
 * and answers each lookup with a binary search, so `n` lookups over `m` places take time that grows as (n + m) log m.
 */
function aroundLookup(places, differs) {
    const sorted = [...places].sort((a, b) => a.start - b.start);
    // For each prefix of the places by start, the one that differs and ends last.
    const furthest = [];
    let best;
    for (const place of sorted) {
        if (differs(place.value) && (best === undefined || place.end > best.end))
            best = place;
        furthest.push(best);
    }
    return (start, end) => {
        let low = 0;
        let high = sorted.length;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (sorted[middle].start <= start)
                low = middle + 1;
            else
                high = middle;
        }
        const found = low === 0 ? undefined : furthest[low - 1];
        return found !== undefined && found.end >= end ? found : undefined;
    };
}
/**
 * Lookups over places in many files (`places`, each with its file), grouped by file in one pass: for a stretch of a file
 * from `start` to `end` and a key `except`, one of that file's places around the stretch whose value's `key` isn't
 * `except`, if any (see aroundLookup). Each file's lookup for each `except` is built once, when first asked.
 */
function aroundIndex(places, key) {
    const byFile = new Map();
    for (const place of places) {
        let list = byFile.get(place.file);
        if (list === undefined)
            byFile.set(place.file, list = []);
        list.push({ start: place.start, end: place.end, value: place.value });
    }
    const lookups = new Map();
    return (file, start, end, except) => {
        const id = `${file}\0${except}`;
        let lookup = lookups.get(id);
        if (lookup === undefined)
            lookups.set(id, lookup = aroundLookup(byFile.get(file) ?? [], value => key(value) !== except));
        return lookup(start, end);
    };
}
/** Rust's punctuation of more than one character, the longest first, which a token is read as when its characters are written together. */
const joined = ["<<=", ">>=", "...", "..=", "::", "->", "=>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "^=", "&=", "|=", "<<", ">>", ".."];
/**
 * The tokens of Rust `text`, as far as comparing two expansions needs: each literal (a string, raw string, byte string
 * or char) as written, every character of it kept; each identifier, keyword, lifetime and number; and each piece of
 * punctuation, characters written together read as Rust's longest punctuation they make (`&&` is one token, `& &` two).
 * Comments, rustc's record's among them, and whitespace separate tokens and are left out.
 */
function rustTokens(text) {
    const { code, literals } = maskRust(text);
    const found = [];
    let literal = 0;
    for (let at = 0; at < code.length;) {
        while (literal < literals.length && literals[literal].end <= at)
            literal++;
        const next = literals[literal];
        if (next !== undefined && next.start === at) {
            found.push(text.slice(next.start, next.end));
            at = next.end;
            continue;
        }
        const rest = code.slice(at, at + 64);
        const word = /^(?:r#)?[\p{ID_Start}_][\p{ID_Continue}]*|^'[\p{ID_Start}_][\p{ID_Continue}]*|^[0-9][0-9A-Za-z_]*(?:\.[0-9][0-9A-Za-z_]*)?/u.exec(rest);
        if (/^\s/.test(rest))
            at++;
        else if (word !== null) {
            // A word longer than the look-ahead is read to its end.
            let end = at + word[0].length;
            while (end < code.length && /[\p{ID_Continue}]/u.test(code[end]))
                end++;
            found.push(code.slice(at, end));
            at = end;
        }
        else {
            const punctuation = joined.find(piece => code.startsWith(piece, at)) ?? code[at];
            found.push(punctuation);
            at += punctuation.length;
        }
    }
    return found;
}
/**
 * Rust `text`, perhaps printed by rustc with its record (`-Zunpretty=expanded,hygiene`), as one string of its tokens
 * (see rustTokens), so that the same expansion printed with and without the record reads alike. A comma right before a
 * closing brace, which rustc's printer writes or leaves out by how it breaks lines, is left out, as it changes nothing
 * the brace closes; one inside a literal is part of the literal.
 */
function recordFreeTokens(text) {
    const found = rustTokens(text);
    return found.filter((token, index) => !(token === "," && found[index + 1] === "}")).join("\u0000");
}
/**
 * For a text with `marks` put in it (each at the offset `at` of the text before any mark was put in, `length`
 * characters long, in the order of `at`; marks at one offset in the order they sit), the offset in the text without the
 * marks of an offset in the text with them, or none for an offset inside a mark. Each answer is one binary search.
 */
function unmarkedOffset(marks) {
    const starts = [];
    const before = [];
    let shift = 0;
    for (const mark of marks) {
        starts.push(mark.at + shift);
        before.push(shift);
        shift += mark.length;
    }
    return offset => {
        let low = 0;
        let high = starts.length;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (starts[middle] <= offset)
                low = middle + 1;
            else
                high = middle;
        }
        if (low === 0)
            return offset;
        const last = low - 1;
        const end = starts[last] + marks[last].length;
        return offset < end ? undefined : offset - before[last] - marks[last].length;
    };
}
return { readSpan, readHygiene, derivingExpansion, deriveEntries, aroundLookup, aroundIndex, rustTokens, recordFreeTokens, unmarkedOffset };
})();

// ascii.ts
const module_backends_verus_ascii = (() => {
const { maskRust } = module_backends_verus_rusttext;
/**
 * Verus's `--log vir` panics on an identifier that isn't ASCII, such as `fn 未验证`, and leaves a partial log. The vir tool
 * then reads a renamed copy of the crate instead: each non-ASCII identifier becomes an ASCII stand-in in the copy, and every
 * line the tool prints maps the stand-ins back, so the account names the source's own identifiers. Only the code is
 * renamed: a word in a char or string literal or a comment (`'é'`, `"café"`, `// café`) is text, not an identifier, and
 * the copy keeps it as the source writes it.
 */
const identifier = /[\p{ID_Start}_][\p{ID_Continue}]*/gu;
const nonAscii = /[^\x00-\x7F]/;
/** Each distinct identifier in the code of `texts` (see maskRust) that has a non-ASCII character, mapped to a stand-in no source uses. */
function asciiStandIns(texts) {
    const found = new Set();
    for (const text of texts)
        for (const match of maskRust(text).code.matchAll(identifier))
            if (nonAscii.test(match[0]))
                found.add(match[0]);
    const taken = (name) => texts.some(text => text.includes(name));
    const standIns = new Map();
    let next = 0;
    for (const name of [...found].sort()) {
        let standIn;
        do
            standIn = `pdd_kit_ident_${next++}`;
        while (taken(standIn));
        standIns.set(name, standIn);
    }
    return standIns;
}
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const whole = (name) => new RegExp(`(?<![\\p{ID_Continue}])${escape(name)}(?![\\p{ID_Continue}])`, "gu");
/**
 * Rust source `text` with each identifier of its code in `standIns` replaced by its stand-in, whole identifiers only;
 * its literals and comments stay as written.
 */
function toStandIns(text, standIns) {
    const { code } = maskRust(text);
    const pieces = [];
    let at = 0;
    for (const match of code.matchAll(identifier)) {
        const standIn = standIns.get(match[0]);
        if (standIn === undefined)
            continue;
        pieces.push(text.slice(at, match.index), standIn);
        at = match.index + match[0].length;
    }
    pieces.push(text.slice(at));
    return pieces.join("");
}
/** `text` with each stand-in replaced by the identifier it stands for. */
function fromStandIns(text, standIns) {
    let out = text;
    for (const [name, standIn] of standIns)
        out = out.replace(whole(standIn), name);
    return out;
}
return { asciiStandIns, toStandIns, fromStandIns };
})();

// vir.ts
const module_backends_verus_vir = (() => {
/**
 * Reader for the VIR log Verus writes with `--log vir`, `crate.vir` in the log directory: the crate Verus verifies, as
 * Verus itself elaborated it, after macro expansion and name resolution, merged with the crates it imports, pruned,
 * and written once it passes `vir::well_formed`, where `--no-cheating` is checked, and before any SMT query. Every
 * function there has its fully resolved path (`increment::io::read_input`, see {@link readVirPath}), its mode, its typed
 * parameters, its requires and ensures as resolved expressions, its body as macros expanded it, and the attributes
 * Verus read; every `assume`, `admit` and `assume_` is an `AssertAssume` with `:is_assume true`, whatever macro wrote it,
 * and so is each `assume(has_resolved(…))` Verus's own resolution inference adds for a value that goes out of use,
 * which the reader sets apart (see inferredResolution) and the account checks with `--no-cheating`, since a macro can
 * write one that looks the same.
 *
 * The format is the derive-generated debug S-expression of `vir::ast`, an internal interface that changes with the
 * Verus release: this reader is written for the pinned release (`verusRelease`) and fails on anything that
 * doesn't look like it, a log with no closing `arch_word_bits` item (a partial write), an unbalanced or unterminated
 * form, a string escape or a path segment that release never writes, or a function that lacks a field the reader needs.
 */
class VirLogError extends Error {
}
/**
 * A quoted string of the log as it was before Verus escaped it (`air::printer::escape`): `\\` is a backslash, `\n` a
 * newline and `\u{…}` the character of that hexadecimal code, which is how a quote, a tab or a character outside
 * ASCII is written; undefined for any other escape, which `air::printer::unescape` refuses too.
 */
function unescape(text) {
    let out = "";
    for (let at = 0; at < text.length; at++) {
        if (text[at] !== "\\") {
            out += text[at];
            continue;
        }
        const next = text[++at];
        if (next === "\\")
            out += "\\";
        else if (next === "n")
            out += "\n";
        else if (next === "u" && text[at + 1] === "{") {
            const end = text.indexOf("}", at + 2);
            const hex = end === -1 ? "" : text.slice(at + 2, end);
            const code = Number.parseInt(hex, 16);
            if (!/^[0-9a-f]+$/i.test(hex) || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff))
                return undefined;
            out += String.fromCodePoint(code);
            at = end;
        }
        else
            return undefined;
    }
    return out;
}
/**
 * Each top-level form of the S-expressions in `text`, a `(…)` list of atoms, quoted strings (unescaped) and lists, handed
 * to `onForm` as soon as it closes and kept nowhere else, so the log of a large crate is never held as one tree: the
 * shared crate of a large workspace can write a 152 MB log, whose whole tree a CI runner's Node heap doesn't hold.
 */
function eachVirForm(text, onForm) {
    const stack = [[]];
    const delimiter = /[\s()"]/;
    const add = (node) => stack.length === 1 ? onForm(node) : stack.at(-1).push(node);
    let index = 0;
    while (index < text.length) {
        const char = text[index];
        if (char === " " || char === "\n" || char === "\t" || char === "\r")
            index++;
        else if (char === "(") {
            stack.push([]);
            index++;
        }
        else if (char === ")") {
            const items = stack.pop();
            if (!stack.length)
                throw new VirLogError(`an unbalanced ) at offset ${index}`);
            add({ t: "list", i: items });
            index++;
        }
        else if (char === "\"") {
            let end = index + 1;
            while (end < text.length && text[end] !== "\"") {
                // `air::printer::escape` writes a string's characters as printable ASCII and spaces, and escapes every other.
                const code = text.charCodeAt(end);
                if (code < 0x20 || code > 0x7e)
                    throw new VirLogError(`the string that starts at offset ${index} holds ${JSON.stringify(text[end])} at offset ${end}, a character Verus writes escaped`);
                end += text[end] === "\\" ? 2 : 1;
            }
            if (end >= text.length)
                throw new VirLogError(`a string that starts at offset ${index} never ends`);
            const value = unescape(text.slice(index + 1, end));
            if (value === undefined)
                throw new VirLogError(`the string at offset ${index} has an escape Verus never writes: ${text.slice(index, Math.min(end + 1, index + 200))}`);
            add({ t: "str", s: value });
            index = end + 1;
        }
        else {
            let end = index;
            while (end < text.length && !delimiter.test(text[end]))
                end++;
            // Verus separates atoms with spaces and newlines only, and writes no control character outside a string: any other
            // character is a log this reader can't trust, and is refused rather than read as an empty atom or skipped.
            const atom = text.slice(index, end);
            if (!atom || /[\u0000-\u001f\u007f]/.test(atom))
                throw new VirLogError(`${JSON.stringify(atom ? atom.match(/[\u0000-\u001f\u007f]/)[0] : char)} at offset ${index} is a character Verus never writes outside a string`);
            add({ t: "atom", s: atom });
            index = end;
        }
    }
    if (stack.length !== 1)
        throw new VirLogError("a form is never closed");
}
/** The S-expressions in `text`: each top-level form, a `(…)` list of atoms, quoted strings (unescaped) and lists. */
function parseVir(text) {
    const forms = [];
    eachVirForm(text, form => forms.push(form));
    return forms;
}
const isList = (node) => node?.t === "list";
const isAtom = (node, text) => node?.t === "atom" && (text === undefined || node.s === text);
/** A list's `:key value` pairs, from the second element on: `(Function :name (Fun …) :mode Exec …)`. */
function fieldsOf(list) {
    const fields = new Map();
    for (let index = 1; index < list.i.length; index++) {
        const key = list.i[index];
        if (isAtom(key) && key.s.startsWith(":") && index + 1 < list.i.length)
            fields.set(key.s.slice(1), list.i[++index]);
    }
    return fields;
}
/** The text of an atom, or undefined when the node is anything else. */
const atomText = (node) => node?.t === "atom" ? node.s : undefined;
/** Where a span string, `src/../spec/increment.rs:6:1: 6:36 (#0)`, points: its file as rustc was given it, and its first line. */
function parseSpan(span) {
    const found = /^(.*):(\d+):(\d+): (\d+):(\d+) \(#(\d+)\)$/.exec(span);
    return found ? { file: found[1], line: Number(found[2]), column: Number(found[3]), macro: found[6] !== "0" } : { file: span, line: 1, column: 1, macro: false };
}
/**
 * A path as the log prints it (`vir::printer::path_to_node`): the crate, then `::` and each segment, so that the root
 * module of a crate with no segment is `increment::`. A name is a Rust identifier, or one Verus makes for an item of its
 * own, which may hold `%` but never starts with one of the marks above (`clone_clause_autoderived%`, `default%…`); a
 * segment that starts with a mark and isn't that mark's shape fails, so a path is never misread.
 */
function readVirPath(text) {
    const at = text.indexOf("::");
    if (at <= 0)
        throw new VirLogError(`a path that names no crate: ${text}`);
    const rest = text.slice(at + 2);
    const segments = rest === "" ? [] : rest.split("::").map((segment) => {
        const marked = /^(?:t%|([tv])dis%([1-9][0-9]*)%)(.+)$/s.exec(segment);
        if (marked)
            return { namespace: marked[1] === "v" ? "value" : "type", name: marked[3], disambiguator: Number(marked[2] ?? 0) };
        const unnamed = /^(?:ctor%(?:[1-9][0-9]*)?|impl&%[0-9]+|(foreign_mod)%[0-9]+|opaque%[0-9]+|closure%[0-9]+|anon_const%[0-9]+)$/.exec(segment);
        if (unnamed)
            return { namespace: undefined, text: segment, foreign: unnamed[1] !== undefined };
        if (segment === "" || /^(?:t%|tdis%|vdis%|ctor%|impl&%|foreign_mod%|opaque%|closure%|anon_const%)/.test(segment))
            throw new VirLogError(`a path segment the pinned Verus never writes, ${JSON.stringify(segment)}, in ${text}`);
        return { namespace: "value", name: segment, disambiguator: 0 };
    });
    return { krate: text.slice(0, at), segments };
}
/** `text`, a name read from Rust code (the crate's source, a build's expansion, rustc's own source or output), as a {@link RustName}; never a path of the log. */
const rustName = (text) => text;
/** The last segment of a Rust name, `Clone` for `core::clone::Clone`. */
const lastRustSegment = (name) => name.split("::").at(-1);
/** The path of the item `path` is in: the impl `app::impl&%0` of its method `app::impl&%0::get`. */
const parentPath = (path) => path.slice(0, path.lastIndexOf("::"));
/**
 * The Rust name of a path of the log, as Verus's `path_as_friendly_rust_name` writes it and as Rust code names the item:
 * each name without its namespace or disambiguator, and a foreign block's segment left out, since Rust declares a
 * foreign item in the module around the block, so `increment::t%io::read_input` is `increment::io::read_input`. Two
 * paths Verus keeps apart (a `const _` and another, `mod m` and `fn m`) can have one Rust name, so a path of the log
 * keeps Verus's text as its identity, and this is the one way any of them meets a name read from Rust code, written by
 * a person, or printed.
 */
function friendlyName(path) {
    const { krate, segments } = readVirPath(path);
    return [krate, ...segments.flatMap(segment => segment.namespace === undefined ? segment.foreign ? [] : [segment.text] : [segment.name])].join("::");
}
/** The text a node prints as, with each form on one line: how a path or a name reads in a message. */
function printNode(node) {
    if (node.t === "atom")
        return node.s;
    if (node.t === "str")
        return `"${node.s}"`;
    return `(${node.i.map(printNode).join(" ")})`;
}
const requiredFields = ["name", "owning_module", "mode", "item_kind", "attrs", "proxy", "require", "ensure"];
/** The atom `node` is, as a path of the log, or undefined for any other node. */
const pathText = (node) => atomText(node);
/** The path in `(Fun :path x)` or `(Dt Path x)`, or undefined. */
function pathOf(node) {
    if (!isList(node))
        return undefined;
    const [head, second, third] = node.i;
    if (isAtom(head, "Fun") && isAtom(second, ":path"))
        return pathText(third);
    if (isAtom(head, "Dt") && isAtom(second, "Path"))
        return pathText(third);
    return undefined;
}
/** Each place in `node`, with the span of the nearest form around it that has one, where `visit` finds something. */
function walk(node, span, visit, parent) {
    if (!isList(node))
        return;
    const own = (isAtom(node.i[0], "@") || isAtom(node.i[0], "@@")) && node.i[1]?.t === "str" ? node.i[1].s : span;
    visit(node, parent, own);
    for (const child of node.i)
        walk(child, own, visit, node);
}
function spanAt(span, fallback) {
    if (span === undefined)
        return fallback;
    const { file, line } = parseSpan(span);
    return { file, line };
}
/** The function in a `(@ "span" (Function …))` form. */
function functionOf(form, spanText) {
    const body = form.i[2];
    if (!isList(body))
        throw new VirLogError("a Function form holds no fields");
    const fields = fieldsOf(body);
    for (const name of requiredFields)
        if (!fields.has(name))
            throw new VirLogError(`a Function form has no :${name}`);
    const path = pathOf(fields.get("name"));
    if (path === undefined)
        throw new VirLogError(`a Function form's :name isn't a (Fun :path …): ${printNode(fields.get("name"))}`);
    const attrs = fields.get("attrs");
    if (!isList(attrs) || !isAtom(attrs.i[0], "FunctionAttrs"))
        throw new VirLogError(`the function ${path} has no FunctionAttrs`);
    const attributes = new Map([...fieldsOf(attrs)].map(([key, value]) => [key, printNode(value)]));
    const proxy = fields.get("proxy");
    const declared = parseSpan(spanText);
    const assumptions = [];
    const resolutions = [];
    const undeclaredCalls = [];
    walk(body, spanText, (list, parent, span) => {
        const head = list.i.findIndex(item => isAtom(item, "AssertAssume"));
        if (head !== -1 && list.i.some((item, at) => isAtom(item, ":is_assume") && isAtom(list.i[at + 1], "true")))
            (inferredResolution(list, span) ? resolutions : assumptions).push(spanAt(span, declared));
        if (isAtom(list.i[0], "CallTargetAttrs") && fieldsOf(list).get("assume_external_allowed") && isAtom(fieldsOf(list).get("assume_external_allowed"), "true")) {
            const callee = parent?.i.map(pathOf).find(entry => entry !== undefined);
            undeclaredCalls.push({ callee, ...spanAt(span, declared) });
        }
    });
    return {
        path, span: { file: declared.file, line: declared.line, column: declared.column }, owningModule: pathText(fields.get("owning_module")) ?? "", mode: atomText(fields.get("mode")) ?? "", itemKind: printNode(fields.get("item_kind")),
        proxy: proxy !== undefined && !isAtom(proxy, "None") ? printNode(proxy) : undefined, attributes, assumptions, resolutions, undeclaredCalls, kind: fields.get("kind"),
    };
}
/** The span and the `(> …)` form of an expression, `(@@ "span" (> …) type)`, or undefined for any other node. */
function spannedExpression(node) {
    if (!isList(node) || !isAtom(node.i[0], "@@") || node.i[1]?.t !== "str" || !isList(node.i[2]) || !isAtom(node.i[2].i[0], ">"))
        return undefined;
    return { span: node.i[1].s, form: node.i[2] };
}
/**
 * Whether the `(> AssertAssume …)` form `assume`, at `span`, is one Verus's resolution inference wrote
 * (`resolution_inference::make_assume`), not the crate: `assume(has_resolved(p))` of a place `p` that goes out of use,
 * under the `IsVariant` conditions its enum fields need, with the assume, `has_resolved` and the read of `p` all at
 * the place's own span and the read a spec read with no id (`place_to_spec_expr`'s `u64::MAX`). A macro can write one
 * that looks the same (a proc macro's tokens all have its call's span), so the account has `--no-cheating` find any
 * written in the crate (see checkResolutions in account.ts).
 */
function inferredResolution(assume, span) {
    let expression = spannedExpression(fieldsOf(assume).get("expr"));
    while (expression !== undefined && isAtom(expression.form.i[1], "Logical") && isList(expression.form.i[2]) && printNode(expression.form.i[2]) === "(LogicalOp Implies)")
        expression = spannedExpression(expression.form.i[4]);
    if (expression === undefined || expression.span !== span || !isAtom(expression.form.i[1], "UnaryOpr") || !isList(expression.form.i[2]) || !isAtom(expression.form.i[2].i[1], "HasResolved"))
        return false;
    const read = spannedExpression(expression.form.i[3]);
    const kind = read === undefined ? undefined : read.form.i[3];
    return read !== undefined && read.span === span && isAtom(read.form.i[1], "ReadPlace") && isList(kind) && printNode(kind) === "(UnfinalizedReadKind :preliminary_kind (ReadKind Spec) :id 18446744073709551615)";
}
/**
 * Each atom of `node` that is a path the reader names items by, wherever it is: in `(Fun :path x)` and `(Dt Path x)`,
 * and after `:owning_module`, `:def_path` (an `impl Trait`'s type, `(Typ Opaque :def_path app::f::opaque%0 …)`),
 * `:trait_path` and `:impl_path`.
 */
function pathAtoms(node, found) {
    if (!isList(node))
        return;
    const [head, second, third] = node.i;
    if (((isAtom(head, "Fun") && isAtom(second, ":path")) || (isAtom(head, "Dt") && isAtom(second, "Path"))) && isAtom(third))
        found.add(third.s);
    for (let at = 0; at < node.i.length; at++) {
        const item = node.i[at];
        if ([":owning_module", ":def_path", ":trait_path", ":impl_path"].some(key => isAtom(node.i[at - 1], key)) && isAtom(item) && item.s !== "None")
            found.add(item.s);
        pathAtoms(item, found);
    }
}
/** Fails, naming it, on a path of `forms` the reader names items by that isn't written as the pinned Verus writes one ({@link readVirPath}). */
function checkPaths(form) {
    const found = new Set();
    if (isList(form) && ["trait", "trait_impl", "external_type", "module_id", "group_id"].some(head => isAtom(form.i[0], head)))
        for (const item of form.i.slice(1))
            if (isAtom(item))
                found.add(item.s);
    pathAtoms(form, found);
    for (const path of found)
        readVirPath(path);
}
/**
 * The functions, datatypes and external items of the VIR log `text`, each by its path as Verus printed it, which tells
 * apart every two items Verus keeps apart ({@link friendlyName} gives its Rust name). Fails with a `VirLogError`, naming
 * why, on a log this reader can't be sure it read whole: it is not balanced, a string or a path isn't written as the
 * pinned Verus writes one, a function or datatype lacks a field, or it doesn't end with the `arch_word_bits` item Verus
 * writes last.
 */
function readVirLog(text) {
    const log = { functions: [], datatypes: [], externalFns: [], externalTypes: [], traitImpls: new Map(), traits: new Set() };
    let last = undefined;
    eachVirForm(text, form => {
        last = form;
        if (!isList(form))
            throw new VirLogError("a top-level form of the log isn't a list");
        checkPaths(form);
        const [head, second, third] = form.i;
        if (isAtom(head, "@") && second?.t === "str" && isList(third) && ["Function", "Datatype", "AssocTypeImpl"].some(kind => isAtom(third.i[0], kind))) {
            if (isAtom(third.i[0], "Function"))
                log.functions.push(functionOf(form, second.s));
            else if (isAtom(third.i[0], "Datatype")) {
                const fields = fieldsOf(third);
                const path = pathOf(fields.get("name"));
                const transparency = fields.get("transparency");
                if (path === undefined || transparency === undefined)
                    throw new VirLogError("a Datatype form has no :name or :transparency");
                const proxy = fields.get("proxy");
                const declared = parseSpan(second.s);
                log.datatypes.push({
                    path, span: { file: declared.file, line: declared.line }, owningModule: pathText(fields.get("owning_module")) ?? "",
                    transparent: isList(transparency) && transparency.i.some(item => isAtom(item, "WhenVisible")), proxy: proxy !== undefined && !isAtom(proxy, "None"),
                    destructor: isAtom(fields.get("destructor"), "true"),
                });
            }
        }
        else if (isAtom(head, "external_fn")) {
            const path = pathOf(second);
            if (path === undefined)
                throw new VirLogError("an external_fn form names no function");
            log.externalFns.push(path);
        }
        else if (isAtom(head, "external_type")) {
            const path = pathText(second);
            if (path === undefined)
                throw new VirLogError("an external_type form names no type");
            log.externalTypes.push(path);
        }
        else if (isAtom(head, "trait")) {
            const path = form.i.length === 2 ? pathText(second) : undefined;
            if (path === undefined)
                throw new VirLogError("a trait form isn't (trait <path>)");
            log.traits.add(path);
        }
        else if (isAtom(head, "trait_impl")) {
            const [impl, trait] = [pathText(second), pathText(third)];
            if (impl === undefined || trait === undefined)
                throw new VirLogError("a trait_impl form names no impl or no trait");
            log.traitImpls.set(impl, trait);
        }
        else if (!["group_id", "module_id", "arch_word_bits"].some(kind => isAtom(head, kind))) {
            // `vir::printer::write_krate` writes these forms and no other; a damaged or unknown one isn't skipped.
            throw new VirLogError(`a top-level form of the log isn't one the pinned Verus writes: ${printNode(form).slice(0, 200)}`);
        }
    });
    if (!isList(last) || !isAtom(last.i[0], "arch_word_bits"))
        throw new VirLogError("the log doesn't end with the arch_word_bits item Verus writes last, so it may be partial");
    return log;
}
/** Whether a path is vstd's, which Verus's own `--no-cheating` exempts and the pinned release provides. */
const isVstdPath = (path) => path === "vstd" || path.startsWith("vstd::");
/**
 * The trait impls of `crate.impl_names`, the file `--log impl-names` writes, by their path in `log`, the VIR log of the
 * same run: one line per impl, `<impl>   ###   <trait>   ###   <the trait's type arguments, Self first>   ###   <span>`.
 * Verus writes both from one list of the crate's trait impls, so the lines are in the order of the log's `trait_impl`
 * forms; and it names each impl and trait there by its {@link friendlyName}, which leaves out the disambiguator that
 * tells two impls in two `const _` blocks apart. So each line is the log's impl at its own place in that order, and must
 * name it and its trait. A line of another shape, or a file that doesn't list the log's impls so, fails, so a format this
 * reader doesn't know is never read as no impls, and no impl takes another's place.
 */
function readImplNames(text, log) {
    const impls = new Map();
    const lines = text.split("\n").filter(line => line.trim());
    const paths = [...log.traitImpls];
    if (lines.length !== paths.length)
        throw new VirLogError(`the impl names list ${lines.length} impl(s), and the VIR log ${paths.length}`);
    for (const [index, line] of lines.entries()) {
        const parts = line.split("   ###   ");
        if (parts.length !== 4)
            throw new VirLogError(`a line of the impl names isn't <impl> ### <trait> ### <types> ### <span>: ${line.slice(0, 200)}`);
        const [impl, trait, types, span] = parts;
        const [path, traitPath] = paths[index];
        if (impl.trim() !== friendlyName(path) || trait.trim() !== friendlyName(traitPath))
            throw new VirLogError(`line ${index + 1} of the impl names is ${impl.trim()} of ${trait.trim()}, and the VIR log's impl there is ${path} of ${traitPath}`);
        let depth = 0;
        let end = types.length;
        for (let at = 0; at < types.length; at++) {
            if ("<([".includes(types[at]))
                depth++;
            else if (">)]".includes(types[at]))
                depth--;
            else if (types[at] === "," && depth === 0) {
                end = at;
                break;
            }
        }
        const where = parseSpan(span.trim());
        impls.set(path, { trait: rustName(trait.trim()), self: rustName(types.slice(0, end).trim()), file: where.file, line: where.line, macro: where.macro });
    }
    return impls;
}
/**
 * The traits of `log` whose every method, as the log has them, is a spec or proof function, by their paths as the log
 * prints them.
 */
function ghostTraits(log) {
    return new Set([...log.traits].filter(trait => {
        const methods = log.functions.filter(fn => fn.path.startsWith(`${trait}::`) && !fn.path.slice(trait.length + 2).includes("::"));
        return methods.length > 0 && methods.every(fn => fn.mode === "Spec" || fn.mode === "Proof");
    }));
}
/**
 * The Rust names of the traits of `log` whose every method, as the log has them, is a spec or proof function: a plain
 * build keeps each as a trait with no method, in the type namespace of its path.
 */
function ghostTraitPaths(log) {
    return new Set([...ghostTraits(log)].map(friendlyName));
}
/**
 * The Rust names of the ghost items of `log` that a verifier-only `use` may import, by their full paths: every spec or
 * proof function (spec consts among them), and every trait whose methods, as the log has them, are all spec or proof
 * functions, at a path where the log holds nothing else. A `use` brings in every item at its path, in the type, value and
 * macro namespaces alike, so a path that also holds an exec function, a type, a trait with a method that runs, or a
 * function or type Verus ignores isn't ghost: importing it for the verifier alone would bring that in too. Verus prints a
 * name in the type namespace apart from one in the value namespace (`t%Get` and `Get`), and a `use` names both, so the
 * paths are compared by their Rust names.
 */
function ghostPaths(log) {
    const traits = ghostTraits(log);
    const ghost = new Set([...log.functions.filter(fn => fn.mode === "Spec" || fn.mode === "Proof").map(fn => fn.path), ...traits].map(friendlyName));
    const runs = [
        ...log.functions.filter(fn => fn.mode !== "Spec" && fn.mode !== "Proof").map(fn => fn.path),
        ...log.datatypes.map(datatype => datatype.path),
        ...[...log.traits].filter(trait => !traits.has(trait)),
        ...log.externalFns,
        ...log.externalTypes,
    ];
    for (const path of runs)
        ghost.delete(friendlyName(path));
    return ghost;
}
return { VirLogError, eachVirForm, parseVir, fieldsOf, atomText, parseSpan, readVirPath, rustName, lastRustSegment, parentPath, friendlyName, printNode, pathText, readVirLog, isVstdPath, readImplNames, ghostTraitPaths, ghostPaths };
})();

// trust.ts
const module_backends_verus_trust = (() => {
const { fieldsOf, friendlyName, isVstdPath, parentPath, printNode } = module_backends_verus_vir;
/**
 * The `FunctionAttrs` flags that are proof strategy or Verus's modelling of the function, and never trust; and
 * `no_cheating_trusted`, which `#[verus::trusted]` sets to let `--no-cheating` accept the function's assumptions, each of
 * which this account lists on its own, and which changes nothing Verus checks without that flag.
 */
const benignAttributes = new Set([
    "inline", "broadcast_forall", "broadcast_forall_only", "no_auto_trigger", "bit_vector", "atomic", "is_decrease_by", "check_recommends", "nonlinear", "spinoff_prover", "memoize",
    "print_zero_args", "print_as_method", "prophecy_dependent", "size_of_broadcast_proof", "is_type_invariant_fn", "is_unsafe", "impls_cannot_extend_spec", "is_async", "is_drop", "has_trivial_clone",
    "no_cheating_trusted",
]);
/** The `FunctionAttrs` fields that aren't flags: a function or a set of places, a number, or none. */
const structuralAttributes = new Set(["auto_ext_equal", "autospec", "rlimit"]);
/** The crates whose own items the log holds and nothing here reports: the standard library's and vstd's. */
const toolchainRoots = new Set(["std", "core", "alloc", "vstd", "verus_builtin", "verus_builtin_macros", "verus_state_machines_macros"]);
const isToolchainPath = (path) => toolchainRoots.has(path.split("::")[0]);
/** The `FunctionAttrs` flags that are trust, by their name, and whether each is an unproved assumption. */
const trustFlags = {
    is_external_body: { id: "external_body", assumption: false, detail: "the body is trusted, not verified" },
    exec_assume_termination: { id: "assume_termination", assumption: true, detail: "#[verifier::assume_termination] assumes the function terminates, never a trusted piece" },
    exec_allows_no_decreases_clause: { id: "exec_allows_no_decreases_clause", assumption: false, detail: "#[verifier::exec_allows_no_decreases_clause] lets the function not terminate, and --no-cheating doesn't reject it" },
    integer_ring: { id: "integer_ring", assumption: false, detail: "#[verifier::integer_ring] hands the goal to Singular, a solver nothing here pins" },
    assume_compatibility_with_trait_spec: { id: "assume_compatibility_with_trait_spec", assumption: false, detail: "#[verifier::assume_compatibility_with_trait_spec] takes the method as keeping its trait's specification, unchecked, and --no-cheating rejects it" },
};
/**
 * What the VIR log of a crate shows Verus trusting or assuming, read from Verus's own log and nothing else: every
 * assumption the proofs rest on, wherever it is written, in the crate or in any crate the verified code links. That is
 * what `--no-cheating` rejects (`well_formed`'s checks: an `external_body` or `assume_specification` function, an
 * `assume` or `admit`, `assume_termination`, `assume_compatibility_with_trait_spec`, and a call made through
 * `assume_externals_available_without_declaration`)
 * and what it lets through (`exec_allows_no_decreases_clause`, an opaque or specified datatype, a method of a trait impl
 * Verus ignores), the project's own specs of standard-library types and functions among them. Items owned by vstd, which
 * Verus's `--no-cheating` exempts too, and the standard library's and vstd's external items are left out; code Verus
 * ignores that verified code can't reach is marked `ignored`. Each has the path Verus resolved it to, wherever and however
 * a macro wrote it.
 */
function trustItems(log, scope = {}) {
    const items = [];
    const functions = new Set(log.functions.map(entry => entry.path));
    const datatypes = new Set(log.datatypes.map(entry => entry.path));
    const ours = (path) => scope.crate === undefined || path.split("::")[0] === scope.crate;
    for (const fn of log.functions) {
        if (isVstdPath(fn.owningModule) || !ours(fn.owningModule))
            continue;
        const at = (id, assumption, detail, span = fn.span) => items.push({ id, path: fn.path, file: span.file, line: span.line, assumption, ignored: false, detail });
        for (const [flag, value] of fn.attributes) {
            if (value !== "true") {
                if (value !== "false" && !structuralAttributes.has(flag) && !benignAttributes.has(flag) && !(flag in trustFlags))
                    at("unknown-attribute", false, `Verus prints ${flag} = ${value}, which this audit doesn't know`);
                continue;
            }
            const trust = trustFlags[flag];
            // A spec function with no body Verus may read (`uninterp spec fn`, or `external_body` on a spec fn) is uninterpreted:
            // it states nothing, so it assumes nothing; what the proofs assume of it is in the contracts that mention it. A
            // const or a static is another matter, whatever mode Verus gives it: code that runs reads its value.
            if (flag === "is_external_body" && fn.mode === "Spec" && /^\(ItemKind Function\b/.test(fn.itemKind))
                continue;
            if (trust)
                at(trust.id, trust.assumption, trust.detail);
            else if (!benignAttributes.has(flag))
                at("unknown-attribute", false, `Verus prints ${flag} = true, a flag this audit doesn't know, so it can't tell whether it trusts the function`);
        }
        if (fn.proxy !== undefined)
            at("assume_specification", false, "the contract of a library function, taken on trust");
        for (const assumption of fn.assumptions)
            at("assume", true, "an assume, an admit or an assume_ in the function, however a macro wrote it, is an unproved assumption, never a trusted piece", assumption);
        for (const call of fn.undeclaredCalls.filter(entry => entry.callee === undefined || !functions.has(entry.callee)))
            at("assume_externals_available_without_declaration", false, `calls ${call.callee === undefined ? "a function" : friendlyName(call.callee)}, which Verus has no declaration for, through assume_externals_available_without_declaration`, call);
    }
    // The types whose Drop impl Verus checks: each verified `drop`'s impl is for the type its trait arguments name.
    const verifiedDrops = new Set(log.functions.filter(fn => fn.attributes.get("is_drop") === "true").flatMap(fn => {
        const kind = fn.kind;
        return (kind === undefined ? undefined : /:trait_typ_args \(\(Typ Datatype \(Dt Path (\S+?)\)/.exec(printNode(kind))?.[1]) ?? [];
    }));
    for (const datatype of log.datatypes) {
        // Who wrote the spec decides, not the type it is about: vstd's specs of the standard library's types are the
        // toolchain's, and the project's own spec of one (an `external_type_specification` of `std::net::IpAddr`) is trust.
        if (isVstdPath(datatype.owningModule) || isToolchainPath(datatype.owningModule) || !ours(datatype.owningModule))
            continue;
        if (!datatype.transparent)
            items.push({ id: "external_body", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, detail: "the type is opaque to Verus, an external_body, so what its functions say of it is trusted" });
        if (datatype.proxy)
            items.push({ id: "external_type_specification", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, detail: "an external_type_specification declares a library type on trust" });
        // A type of the crate Verus knows, which verified code can hold, with a Drop impl Verus doesn't check: its drop
        // runs wherever verified code lets such a value go. A spec of one of the crate's own types doesn't cover its drop,
        // which the crate writes too; another crate's type's drop is its spec's trust.
        if (datatype.destructor && !verifiedDrops.has(datatype.path) && (!datatype.proxy || datatype.path.split("::")[0] === scope.crate))
            items.push({ id: "drop", path: datatype.path, file: datatype.span.file, line: datatype.span.line, assumption: false, ignored: false, trait: "core::t%ops::t%drop::t%Drop", detail: "the Drop impl of a type verified code can hold, which Verus ignores: it runs wherever verified code lets such a value go, unchecked" });
    }
    for (const path of log.externalFns) {
        if (isToolchainPath(path) || functions.has(path) || !ours(path))
            continue;
        const owner = parentPath(path);
        const trait = log.traitImpls.get(owner);
        const named = scope.implNames?.get(owner);
        // Verus's log lists the impls of each trait it knows (declared in verus!, or given a spec by vstd or the project),
        // and an impl of one that Verus ignores is always trust: verified code can reach it in ways no call graph shows (an
        // `.await`, a generic function's trait bound). An impl of a trait Verus doesn't know isn't listed, and verified code
        // can't call it by name, as the pinned Verus refuses.
        if (trait !== undefined)
            items.push({ id: "external", path, file: named?.file ?? "", line: named?.line ?? 1, assumption: false, ignored: false, trait, ...named === undefined ? {} : { macro: named.macro, implFor: named.self }, detail: `a method of an impl of ${friendlyName(trait)}${named === undefined ? "" : ` for ${named.self}`} that Verus ignores, derived or written by hand: verified code reaching it relies on the trait's contract, which nothing checks for it` });
        else
            items.push({ id: "external", path, file: "", line: 1, assumption: false, ignored: true, detail: /::impl&%\d+::drop$/.test(path) ? "the drop of a Drop impl Verus ignores; when the type is one verified code can hold, its own `drop` item needs the TRUSTED comment" : "Verus ignores the function, which is declared outside verus! or marked external, and verified code can't call it without a contract" });
    }
    for (const path of log.externalTypes) {
        if (isToolchainPath(path) || datatypes.has(path) || !ours(path))
            continue;
        items.push({ id: "external", path, file: "", line: 1, assumption: false, ignored: true, detail: "Verus ignores the type, which is declared outside verus! or marked external" });
    }
    return items;
}
/** One line per item, for a reader: its kind, its full path as Rust names it, where it is, and what Verus does with it. */
const describeTrustItems = (items) => items.map(item => `${item.assumption ? "ASSUMPTION" : item.ignored ? "ignored   " : "trusted   "} ${item.id}  ${friendlyName(item.path)}  ${item.file ? `${item.file}:${item.line}` : "(no source location)"}  ${item.detail}`);
/** The line `trust --expect` ends with when Verus's trust account is exactly the list of trusted pieces. */
const trustMatches = (file) => `trust account: matches ${file}`;
/**
 * Verus's account of what it trusts, compared with a trust list, as the earlier layout keeps one beside its crate: one
 * `<id> <path>` per line, such as `external_body app::io::read_input`, blank lines and `#` comments ignored, each path
 * as Rust names it. Each line is one piece: two items Verus keeps apart that Rust names alike (in `mod m` and in `fn m`)
 * need a line each. Every item Verus trusts that the list doesn't name, and every listed piece Verus doesn't trust, is
 * printed; an assumption (`assume`, `admit`, `assume_termination`) is never a trusted piece, so it differs even when
 * listed, and code Verus ignores that verified code can't reach needs no line. The last line is {@link trustMatches}
 * only when both agree.
 */
function compareTrust(items, expected, file) {
    const listed = new Map();
    for (const line of expected.split("\n")) {
        const key = line.replace(/#.*/, "").trim().split(/\s+/).join(" ");
        if (key)
            listed.set(key, (listed.get(key) ?? 0) + 1);
    }
    const left = new Map(listed);
    const pieces = new Map();
    for (const item of items) {
        if (item.assumption || item.ignored)
            continue;
        const key = `${item.id} ${friendlyName(item.path)}`;
        pieces.set(key, (pieces.get(key) ?? new Set()).add(item.path));
    }
    // Each piece takes a line that names it: the trusted ones first, then code Verus ignores, which may be listed too.
    const taken = new Map();
    for (const item of [...items.filter(entry => !entry.ignored), ...items.filter(entry => entry.ignored)]) {
        if (item.assumption || taken.has(`${item.id} ${item.path}`))
            continue;
        const key = `${item.id} ${friendlyName(item.path)}`;
        const count = left.get(key) ?? 0;
        if (count)
            left.set(key, count - 1);
        taken.set(`${item.id} ${item.path}`, count > 0);
    }
    const lines = [`--- the trusted items compared with ${file}, the plan's trusted pieces`];
    for (const item of items) {
        const key = `${item.id} ${friendlyName(item.path)}`;
        const where = item.file ? `${item.file}:${item.line}` : "(no source location)";
        if (item.assumption)
            lines.push(`NOT LISTED ${key}  ${item.file}:${item.line}  an assumption is never a trusted piece`);
        else if (!item.ignored && !taken.get(`${item.id} ${item.path}`))
            lines.push(`NOT LISTED ${key}  ${where}${listed.has(key) ? `  (the list names it ${listed.get(key)} time(s), and Verus keeps ${pieces.get(key).size} item(s) of this name apart: name it once for each)` : ""}`);
    }
    for (const [key, count] of left)
        if (count > 0)
            lines.push(`LISTED BUT NOT FOUND ${key}  (the list names it${listed.get(key) > count ? ` ${listed.get(key)} time(s), more than the ${listed.get(key) - count} item(s) of this name Verus has` : ", and Verus doesn't trust it under that name"})`);
    lines.push(lines.length === 1 ? trustMatches(file) : `trust account: DIFFERS from ${file}`);
    return lines;
}
return { trustItems, describeTrustItems, trustMatches, compareTrust };
})();

// attribute-rules.ts
const module_backends_verus_attribute_rules = (() => {
/**
 * The rules the Verus trust account reads a Rust attribute by, from its text with comments and literals masked: the
 * attribute rustc reads, whether it names one of the six linking attributes or can't be read, and whether one the build
 * alone applies is taken on trust. They are apart from the I/O around them so that they are proved with LemmaScript.
 * The proofs read strings as Unicode characters and Node reads them as UTF-16 code units. On a well-formed string the
 * two give the same booleans, the same classifications and the same returned text. An index counts characters in the
 * proofs and code units in Node, so after an astral character it differs: `segmentStart("\u{1F600}::Trait")` is 3 in
 * Lean and 4 in Node. justify.ts calls no function that takes or returns an index. The tests check lone surrogates in
 * Node.
 */
/** Whether `c` is an ASCII letter, digit or `_`, a character of an identifier's ASCII spelling. */
//@ pure
function isWordChar(c) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === isWordChar(c)
    return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || (c >= "0" && c <= "9") || c === "_";
}
/** Whether `c` is an ASCII letter or `_`, a character an identifier's ASCII spelling may start with. */
//@ pure
function isIdentStart(c) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === isIdentStart(c)
    return (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
}
/** Whether `c` is a character JavaScript's `\s` matches, the spaces the account's readings skip. */
//@ pure
function isSpaceChar(c) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === isSpaceChar(c)
    return c === " " || c === "\t" || c === "\n" || c === "\v" || c === "\f" || c === "\r" || c === "\u00a0" || c === "\u1680" ||
        (c >= "\u2000" && c <= "\u200a") || c === "\u2028" || c === "\u2029" || c === "\u202f" || c === "\u205f" || c === "\u3000" || c === "\ufeff";
}
/** Whether a raw identifier's `r#` starts at `j` of `text`: not after a word character, and before an identifier's start. */
//@ pure
function rawPrefixAt(text, j) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === rawPrefixAt(text, j)
    //@ type j nat
    return text.slice(j, j + 2) === "r#" && isIdentStart(text.slice(j + 2, j + 3)) && (j === 0 || !isWordChar(text.slice(j - 1, j)));
}
/** Whether rustc's reading keeps the character at `k` of `text`: every one but a raw identifier's `r#`. */
//@ pure
function keptAt(text, k) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === keptAt(text, k)
    //@ type k nat
    return !rawPrefixAt(text, k) && (k === 0 || !rawPrefixAt(text, k - 1));
}
/** The first `n` characters of `text` as rustc reads their names: each raw identifier by its plain name, `r#cfg` as `cfg`. */
//@ pure
function plainPrefix(text, n) {
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return "";
    return plainPrefix(text, n - 1) + (keptAt(text, n - 1) ? text.slice(n - 1, n) : "");
}
/** An attribute's `text` as rustc reads its names: each raw identifier by its plain name. */
function plainAttribute(text) {
    //@ type k nat
    // Note: rustc reads `r#path` as `path`, which every rule below reads the attribute by.
    //@ ensures \result === plainPrefix(text, text.length)
    let out = "";
    let k = 0;
    while (k < text.length) {
        //@ invariant k <= text.length
        //@ invariant out === plainPrefix(text, k)
        //@ decreases text.length - k
        if (keptAt(text, k))
            out = out + text.slice(k, k + 1);
        k = k + 1;
    }
    return out;
}
/** Whether `name` stands at `i` of `text` as a whole word: no word character just before it or just after it. */
//@ pure
function wordAt(text, i, name) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === wordAt(text, i, name)
    //@ type i nat
    return text.slice(i, i + name.length) === name && (i === 0 || !isWordChar(text.slice(i - 1, i))) && !isWordChar(text.slice(i + name.length, i + name.length + 1));
}
/**
 * The name of the linking attribute, one of the six the account lists, `no_mangle`, `export_name`, `link_section`,
 * `global_allocator`, `panic_handler` or `used`, that stands at `i` of `text` as a whole word, or "".
 */
//@ pure
function linkingNameAt(text, i) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === linkingNameAt(text, i)
    //@ type i nat
    if (wordAt(text, i, "no_mangle"))
        return "no_mangle";
    if (wordAt(text, i, "export_name"))
        return "export_name";
    if (wordAt(text, i, "link_section"))
        return "link_section";
    if (wordAt(text, i, "global_allocator"))
        return "global_allocator";
    if (wordAt(text, i, "panic_handler"))
        return "panic_handler";
    if (wordAt(text, i, "used"))
        return "used";
    return "";
}
/** The linking attribute's name that stands first in `text` as a whole word, or "" when none does. */
function firstLinkingName(text) {
    //@ type i nat
    //@ ensures \result === "" ==> forall(j: nat, j < text.length ==> linkingNameAt(text, j) === "")
    //@ ensures \result !== "" ==> exists(j: nat, j < text.length && linkingNameAt(text, j) === \result && forall(k: nat, k < j ==> linkingNameAt(text, k) === ""))
    let found = "";
    let i = 0;
    while (i < text.length && found === "") {
        //@ invariant i <= text.length
        //@ invariant found === "" ==> forall(j: nat, j < i ==> linkingNameAt(text, j) === "")
        //@ invariant found !== "" ==> exists(j: nat, j < i && linkingNameAt(text, j) === found && forall(k: nat, k < j ==> linkingNameAt(text, k) === ""))
        //@ decreases text.length - i
        found = linkingNameAt(text, i);
        i = i + 1;
    }
    return found;
}
/**
 * Whether `text` from `i` reads as an attribute's path, as `^\s*(?:::\s*)?[A-Za-z_][A-Za-z0-9_]*(?:\s*::\s*[A-Za-z_][A-Za-z0-9_]*)*\s*(?:[=([{]|$)`
 * reads it: spaces, an optional leading `::`, identifiers joined by `::`, then the end or `=`, `(`, `[` or `{`. `state` is
 * 0 before the path, 1 where an identifier must start, 2 inside one and 3 in the spaces after one. readsAsPath reads it
 * with a loop.
 */
//@ pure
function pathFrom(text, i, state) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === pathFrom(text, i, state)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return state === 2 || state === 3;
    const c = text.slice(i, i + 1);
    if (state === 0 || state === 1) {
        if (isSpaceChar(c))
            return pathFrom(text, i + 1, state);
        if (state === 0 && text.slice(i, i + 2) === "::")
            return pathFrom(text, i + 2, 1);
        if (isIdentStart(c))
            return pathFrom(text, i + 1, 2);
        return false;
    }
    if (state === 2 && isWordChar(c))
        return pathFrom(text, i + 1, 2);
    if (isSpaceChar(c))
        return pathFrom(text, i + 1, 3);
    if (text.slice(i, i + 2) === "::")
        return pathFrom(text, i + 2, 1);
    return c === "=" || c === "(" || c === "[" || c === "{";
}
/** Whether `text` reads as an attribute's path, as pathFrom reads it from its start, in a loop, so no length exhausts the stack. */
function readsAsPath(text) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === pathFrom(text, 0, 0)
    let i = 0;
    let state = 0;
    let done = false;
    let answer = false;
    while (i < text.length && !done) {
        //@ invariant !done ==> pathFrom(text, i, state) === pathFrom(text, 0, 0)
        //@ invariant done ==> answer === pathFrom(text, 0, 0)
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (state === 0 || state === 1) {
            if (isSpaceChar(c)) {
                i = i + 1;
            }
            else if (state === 0 && text.slice(i, i + 2) === "::") {
                state = 1;
                i = i + 2;
            }
            else if (isIdentStart(c)) {
                state = 2;
                i = i + 1;
            }
            else {
                answer = false;
                done = true;
                i = text.length;
            }
        }
        else if (state === 2 && isWordChar(c)) {
            i = i + 1;
        }
        else if (isSpaceChar(c)) {
            state = 3;
            i = i + 1;
        }
        else if (text.slice(i, i + 2) === "::") {
            state = 1;
            i = i + 2;
        }
        else {
            answer = c === "=" || c === "(" || c === "[" || c === "{";
            done = true;
            i = text.length;
        }
    }
    if (!done)
        answer = state === 2 || state === 3;
    return answer;
}
/**
 * Whether `text` from `i` reads as the linking attribute `name` itself, as `^\s*(?:unsafe\s*\(\s*)?<name>(?![A-Za-z0-9_])`
 * reads the whole of it: spaces, then `name` as a whole word, or `unsafe`, spaces, `(`, spaces and `name`. `state` is 0
 * before `name` or `unsafe`, 1 after `unsafe` and 2 after its `(`.
 */
//@ pure
function appliedFrom(text, i, state, name) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === appliedFrom(text, i, state, name)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return false;
    if (isSpaceChar(text.slice(i, i + 1)))
        return appliedFrom(text, i + 1, state, name);
    if (state === 1)
        return text.slice(i, i + 1) === "(" && appliedFrom(text, i + 1, 2, name);
    if (wordAt(text, i, name))
        return true;
    return state === 0 && text.slice(i, i + 6) === "unsafe" && appliedFrom(text, i + 6, 1, name);
}
/** Whether `text` is the linking attribute `name` itself, as appliedFrom reads it from its start, in a loop. */
function isAppliedAttribute(text, name) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === appliedFrom(text, 0, 0, name)
    let i = 0;
    let state = 0;
    let done = false;
    let answer = false;
    while (i < text.length && !done) {
        //@ invariant !done ==> appliedFrom(text, i, state, name) === appliedFrom(text, 0, 0, name)
        //@ invariant done ==> answer === appliedFrom(text, 0, 0, name)
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (isSpaceChar(c)) {
            i = i + 1;
        }
        else if (state === 1 && c === "(") {
            state = 2;
            i = i + 1;
        }
        else if (state === 1) {
            answer = false;
            done = true;
            i = text.length;
        }
        else if (wordAt(text, i, name)) {
            answer = true;
            done = true;
            i = text.length;
        }
        else if (state === 0 && text.slice(i, i + 6) === "unsafe") {
            state = 1;
            i = i + 6;
        }
        else {
            answer = false;
            done = true;
            i = text.length;
        }
    }
    if (!done)
        answer = false;
    return answer;
}
/** How the attribute whose masked text between its brackets is `text` names one of the six linking attributes, or that it can't be read. */
function linkingOf(text) {
    // An attribute that names one of the six linking attributes as a whole word, or can't be read, is never classed as none
    //@ ensures \result.how === "none" ==> plainPrefix(text, text.length).indexOf("$") < 0 && forall(j: nat, j < plainPrefix(text, text.length).length ==> linkingNameAt(plainPrefix(text, text.length), j) === "")
    // Note: what is listed, and why.
    //@ ensures \result.how === "unread" <==> (plainPrefix(text, text.length).indexOf("$") >= 0 || !pathFrom(plainPrefix(text, text.length), 0, 0))
    //@ ensures \result.how === "none" || \result.how === "unread" || \result.how === "applied" || \result.how === "conditional"
    //@ ensures (\result.how === "applied" || \result.how === "conditional") ==> \result.name !== "" && exists(j: nat, j < plainPrefix(text, text.length).length && linkingNameAt(plainPrefix(text, text.length), j) === \result.name)
    //@ ensures \result.how === "applied" <==> (\result.how !== "unread" && \result.name !== "" && appliedFrom(plainPrefix(text, text.length), 0, 0, \result.name))
    const plain = plainAttribute(text);
    const readable = readsAsPath(plain);
    if (plain.indexOf("$") >= 0 || !readable)
        return { how: "unread", name: "" };
    const name = firstLinkingName(plain);
    if (name === "")
        return { how: "none", name: "" };
    const applied = isAppliedAttribute(plain, name);
    return { how: applied ? "applied" : "conditional", name };
}
/**
 * Where the head `cfg_attr(not(verus_keep_ghost),` of `text`, read from `i` with spaces between its tokens, ends: just
 * after its `,`, or -1 when `text` doesn't start so. `state` counts the tokens read: `cfg_attr`, `(`, `not`, `(`,
 * `verus_keep_ghost`, `)`, then the `,`.
 */
//@ pure
function cfgAttrHeadFrom(text, i, state) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === cfgAttrHeadFrom(text, i, state)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return 0 - 1;
    if (isSpaceChar(text.slice(i, i + 1)))
        return cfgAttrHeadFrom(text, i + 1, state);
    if (state === 0 && text.slice(i, i + 8) === "cfg_attr")
        return cfgAttrHeadFrom(text, i + 8, 1);
    if ((state === 1 || state === 3) && text.slice(i, i + 1) === "(")
        return cfgAttrHeadFrom(text, i + 1, state + 1);
    if (state === 2 && text.slice(i, i + 3) === "not")
        return cfgAttrHeadFrom(text, i + 3, 3);
    if (state === 4 && text.slice(i, i + 16) === "verus_keep_ghost")
        return cfgAttrHeadFrom(text, i + 16, 5);
    if (state === 5 && text.slice(i, i + 1) === ")")
        return cfgAttrHeadFrom(text, i + 1, 6);
    if (state === 6 && text.slice(i, i + 1) === ",")
        return i + 1;
    return 0 - 1;
}
/** Where the first `n` characters of `text` end once the spaces at their end are left out. */
//@ pure
function trailingEnd(text, n) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === trailingEnd(text, n)
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return 0;
    if (isSpaceChar(text.slice(n - 1, n)))
        return trailingEnd(text, n - 1);
    return n;
}
/** Where the spaces at `i` of `text` end: the first index from `i` that isn't a space, or the end. */
//@ pure
function leadingEnd(text, i) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === leadingEnd(text, i)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return i;
    if (isSpaceChar(text.slice(i, i + 1)))
        return leadingEnd(text, i + 1);
    return i;
}
/** `text` without the spaces at its start and end, as JavaScript's `trim` leaves it. */
//@ pure
function trimmed(text) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === trimmed(text)
    return text.slice(leadingEnd(text, 0), trailingEnd(text, text.length));
}
/** Whether the attribute's `text` is one the build alone applies, and the attribute it applies. */
//@ pure
function buildOnlyOf(text) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === buildOnlyOf(text)
    const head = cfgAttrHeadFrom(text, 0, 0);
    const close = trailingEnd(text, text.length);
    if (head < 0 || close - 1 < head || text.slice(close - 1, close) !== ")")
        return { listed: false, payload: "" };
    return { listed: true, payload: trimmed(text.slice(head, close - 1)) };
}
/**
 * The attribute path that `text` from `i` starts with, as `^((?:::)?[A-Za-z_][A-Za-z0-9_]*(?:\s*::\s*[A-Za-z_][A-Za-z0-9_]*)*)`
 * reads it, with the spaces in it left out, or "" when it starts with none. `acc` is the path read so far; `state` is 0
 * at the start, 1 after a leading `::`, 2 inside an identifier, 3 in the spaces after one, and 4 after a `::` between
 * identifiers and the spaces after it.
 */
//@ pure
function pathReadFrom(text, i, state, acc) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === pathReadFrom(text, i, state, acc)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return state >= 2 ? acc : "";
    const c = text.slice(i, i + 1);
    if (state === 0 && text.slice(i, i + 2) === "::")
        return pathReadFrom(text, i + 2, 1, "::");
    if (state <= 1)
        return isIdentStart(c) ? pathReadFrom(text, i + 1, 2, acc + c) : "";
    if (state === 2 && isWordChar(c))
        return pathReadFrom(text, i + 1, 2, acc + c);
    if (state === 4) {
        if (isSpaceChar(c))
            return pathReadFrom(text, i + 1, 4, acc);
        return isIdentStart(c) ? pathReadFrom(text, i + 1, 2, acc + "::" + c) : acc;
    }
    if (isSpaceChar(c))
        return pathReadFrom(text, i + 1, 3, acc);
    if (text.slice(i, i + 2) === "::")
        return pathReadFrom(text, i + 2, 4, acc);
    return acc;
}
/** Whether `c` is one of the digits 0 to 9. */
//@ pure
function isDigit(c) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === isDigit(c)
    return c >= "0" && c <= "9";
}
/**
 * Where the prelude path `path` starts with, `^(?:::)?(?:core|std)::prelude::(?:v1|rust_\d+)::`, ends, read from `i`, or
 * 0 when it starts with none: an attribute written by its prelude path, `::core::prelude::v1::test`, is the same one.
 * `state` is 0 at the start, 1 after a leading `::`, 2 after `core::prelude::` or `std::prelude::` and 3 in an edition's
 * digits.
 */
//@ pure
function preludeFrom(path, i, state) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === preludeFrom(path, i, state)
    //@ type i nat
    //@ decreases path.length - i
    if (i >= path.length)
        return 0;
    if (state === 0 && path.slice(i, i + 2) === "::")
        return preludeFrom(path, i + 2, 1);
    if (state <= 1 && path.slice(i, i + 15) === "core::prelude::")
        return preludeFrom(path, i + 15, 2);
    if (state <= 1 && path.slice(i, i + 14) === "std::prelude::")
        return preludeFrom(path, i + 14, 2);
    if (state === 2 && path.slice(i, i + 4) === "v1::")
        return i + 4;
    if (state === 2 && path.slice(i, i + 5) === "rust_" && isDigit(path.slice(i + 5, i + 6)))
        return preludeFrom(path, i + 6, 3);
    if (state === 3 && isDigit(path.slice(i, i + 1)))
        return preludeFrom(path, i + 1, 3);
    if (state === 3 && path.slice(i, i + 2) === "::")
        return i + 2;
    return 0;
}
/** The path of the attribute `payload` applies, its spaces and prelude path left out, or "" when it starts with none. */
//@ pure
function attributePath(payload) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === attributePath(payload)
    const path = pathReadFrom(payload, 0, 0, "");
    return path.slice(preludeFrom(path, 0, 0), path.length);
}
/** Where the head `cfg_attr(not(verus_keep_ghost),` of `text` ends, as cfgAttrHeadFrom reads it from its start, in a loop. */
function cfgAttrHeadEnd(text) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === cfgAttrHeadFrom(text, 0, 0)
    let i = 0;
    let state = 0;
    let done = false;
    let answer = 0 - 1;
    while (i < text.length && !done) {
        //@ invariant !done ==> cfgAttrHeadFrom(text, i, state) === cfgAttrHeadFrom(text, 0, 0)
        //@ invariant done ==> answer === cfgAttrHeadFrom(text, 0, 0)
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (isSpaceChar(c)) {
            i = i + 1;
        }
        else if (state === 0 && text.slice(i, i + 8) === "cfg_attr") {
            state = 1;
            i = i + 8;
        }
        else if ((state === 1 || state === 3) && c === "(") {
            state = state + 1;
            i = i + 1;
        }
        else if (state === 2 && text.slice(i, i + 3) === "not") {
            state = 3;
            i = i + 3;
        }
        else if (state === 4 && text.slice(i, i + 16) === "verus_keep_ghost") {
            state = 5;
            i = i + 16;
        }
        else if (state === 5 && c === ")") {
            state = 6;
            i = i + 1;
        }
        else if (state === 6 && c === ",") {
            answer = i + 1;
            done = true;
            i = text.length;
        }
        else {
            answer = 0 - 1;
            done = true;
            i = text.length;
        }
    }
    if (!done)
        answer = 0 - 1;
    return answer;
}
/** Where the first `n` characters of `text` end without the spaces at their end, as trailingEnd reads it, in a loop. */
function trailingEndOf(text, n) {
    //@ type n nat
    //@ type k nat
    // Note: the reading that runs.
    //@ ensures \result === trailingEnd(text, n)
    let k = n;
    let done = false;
    let answer = 0;
    while (k > 0 && !done) {
        //@ invariant !done ==> trailingEnd(text, k) === trailingEnd(text, n)
        //@ invariant done ==> answer === trailingEnd(text, n)
        //@ decreases k
        if (isSpaceChar(text.slice(k - 1, k))) {
            k = k - 1;
        }
        else {
            answer = k;
            done = true;
            k = 0;
        }
    }
    if (!done)
        answer = 0;
    return answer;
}
/** Where the spaces at `i` of `text` end, as leadingEnd reads it, in a loop. */
function leadingEndOf(text, i) {
    //@ type i nat
    //@ type k nat
    // Note: the reading that runs.
    //@ ensures \result === leadingEnd(text, i)
    let k = i;
    let done = false;
    let answer = 0;
    while (k < text.length && !done) {
        //@ invariant !done ==> leadingEnd(text, k) === leadingEnd(text, i)
        //@ invariant done ==> answer === leadingEnd(text, i)
        //@ decreases text.length - k
        if (isSpaceChar(text.slice(k, k + 1))) {
            k = k + 1;
        }
        else {
            answer = k;
            done = true;
            k = text.length;
        }
    }
    if (!done)
        answer = k;
    return answer;
}
/** `text` without the spaces at its start and end, as trimmed reads it, in loops. */
function trimText(text) {
    // Note: the reading that runs.
    //@ ensures \result === trimmed(text)
    const from = leadingEndOf(text, 0);
    const to = trailingEndOf(text, text.length);
    return text.slice(from, to);
}
/** Whether the attribute's `text` is one the build alone applies, and the attribute it applies, as buildOnlyOf reads it, in loops. */
function readBuildOnly(text) {
    // Note: the reading that runs.
    //@ ensures \result === buildOnlyOf(text)
    const head = cfgAttrHeadEnd(text);
    if (head < 0)
        return { listed: false, payload: "" };
    const close = trailingEndOf(text, text.length);
    if (close - 1 < head || text.slice(close - 1, close) !== ")")
        return { listed: false, payload: "" };
    const payload = trimText(text.slice(head, close - 1));
    return { listed: true, payload };
}
/** The attribute path `text` starts with, as pathReadFrom reads it from its start, in a loop. */
function readPath(text) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === pathReadFrom(text, 0, 0, "")
    let i = 0;
    let state = 0;
    let acc = "";
    let done = false;
    let answer = "";
    while (i < text.length && !done) {
        //@ invariant !done ==> pathReadFrom(text, i, state, acc) === pathReadFrom(text, 0, 0, "")
        //@ invariant done ==> answer === pathReadFrom(text, 0, 0, "")
        //@ decreases text.length - i
        const c = text.slice(i, i + 1);
        if (state === 0 && text.slice(i, i + 2) === "::") {
            state = 1;
            acc = "::";
            i = i + 2;
        }
        else if (state <= 1) {
            if (isIdentStart(c)) {
                state = 2;
                acc = acc + c;
                i = i + 1;
            }
            else {
                answer = "";
                done = true;
                i = text.length;
            }
        }
        else if (state === 2 && isWordChar(c)) {
            acc = acc + c;
            i = i + 1;
        }
        else if (state === 4) {
            if (isSpaceChar(c)) {
                i = i + 1;
            }
            else if (isIdentStart(c)) {
                state = 2;
                acc = acc + "::" + c;
                i = i + 1;
            }
            else {
                answer = acc;
                done = true;
                i = text.length;
            }
        }
        else if (isSpaceChar(c)) {
            state = 3;
            i = i + 1;
        }
        else if (text.slice(i, i + 2) === "::") {
            state = 4;
            i = i + 2;
        }
        else {
            answer = acc;
            done = true;
            i = text.length;
        }
    }
    if (!done)
        answer = state >= 2 ? acc : "";
    return answer;
}
/** Where the prelude path `path` starts with ends, as preludeFrom reads it from its start, in a loop. */
function preludeEnd(path) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === preludeFrom(path, 0, 0)
    let i = 0;
    let state = 0;
    let done = false;
    let answer = 0;
    while (i < path.length && !done) {
        //@ invariant !done ==> preludeFrom(path, i, state) === preludeFrom(path, 0, 0)
        //@ invariant done ==> answer === preludeFrom(path, 0, 0)
        //@ decreases path.length - i
        if (state === 0 && path.slice(i, i + 2) === "::") {
            state = 1;
            i = i + 2;
        }
        else if (state <= 1 && path.slice(i, i + 15) === "core::prelude::") {
            state = 2;
            i = i + 15;
        }
        else if (state <= 1 && path.slice(i, i + 14) === "std::prelude::") {
            state = 2;
            i = i + 14;
        }
        else if (state === 2 && path.slice(i, i + 4) === "v1::") {
            answer = i + 4;
            done = true;
            i = path.length;
        }
        else if (state === 2 && path.slice(i, i + 5) === "rust_" && isDigit(path.slice(i + 5, i + 6))) {
            state = 3;
            i = i + 6;
        }
        else if (state === 3 && isDigit(path.slice(i, i + 1))) {
            i = i + 1;
        }
        else if (state === 3 && path.slice(i, i + 2) === "::") {
            answer = i + 2;
            done = true;
            i = path.length;
        }
        else {
            answer = 0;
            done = true;
            i = path.length;
        }
    }
    if (!done)
        answer = 0;
    return answer;
}
/** The path of the attribute `payload` applies, as attributePath reads it, in loops. */
function attributePathOf(payload) {
    // Note: the reading that runs.
    //@ ensures \result === attributePath(payload)
    const path = readPath(payload);
    const from = preludeEnd(path);
    return path.slice(from, path.length);
}
/**
 * Whether `path` names one of rustc's own attributes that can drop the item or a statement (`cfg`, `test`), give a module
 * another file (`path`), or change what the item links as or how it is laid out.
 */
//@ pure
function isBuiltinAttribute(path) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === isBuiltinAttribute(path)
    return path === "cfg" || path === "cfg_attr" || path === "path" || path === "test" || path === "bench" || path === "ignore" ||
        path === "should_panic" || path === "automatically_derived" || path === "macro_export" || path === "proc_macro" ||
        path === "proc_macro_derive" || path === "proc_macro_attribute" || path === "export_name" || path === "link_section" ||
        path === "no_mangle" || path === "used" || path === "link" || path === "link_name" || path === "link_ordinal" ||
        path === "repr" || path === "target_feature" || path === "global_allocator" || path === "panic_handler" ||
        path === "instruction_set" || path === "naked" || path === "unsafe";
}
/** How deep in brackets `text` is after its first `n` characters: each `(`, `[` or `{` one deeper, each `)`, `]` or `}` one less. */
//@ pure
function depthAfter(text, n) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === depthAfter(text, n)
    //@ type n nat
    //@ decreases n
    if (n === 0)
        return 0;
    const c = text.slice(n - 1, n);
    if (c === "(" || c === "[" || c === "{")
        return depthAfter(text, n - 1) + 1;
    if (c === ")" || c === "]" || c === "}")
        return depthAfter(text, n - 1) - 1;
    return depthAfter(text, n - 1);
}
/** Whether `payload` holds a `,` outside every bracket, so that it names more than one attribute. */
function hasTopLevelComma(payload) {
    //@ type i nat
    //@ ensures \result <==> exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0)
    let depth = 0;
    let comma = false;
    let i = 0;
    while (i < payload.length && !comma) {
        //@ invariant i <= payload.length
        //@ invariant depth === depthAfter(payload, i)
        //@ invariant comma <==> exists(j: nat, j < i && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0)
        //@ decreases payload.length - i
        const c = payload.slice(i, i + 1);
        if (c === "," && depth === 0)
            comma = true;
        if (c === "(" || c === "[" || c === "{")
            depth = depth + 1;
        if (c === ")" || c === "]" || c === "}")
            depth = depth - 1;
        i = i + 1;
    }
    return comma;
}
/** Where the last segment of `text` from `i` starts, `start` so far: just after the last `::`, read from the left as `split` does. */
//@ pure
function segmentStartFrom(text, i, start) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === segmentStartFrom(text, i, start)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length)
        return start;
    if (text.slice(i, i + 2) === "::")
        return segmentStartFrom(text, i + 2, i + 2);
    return segmentStartFrom(text, i + 1, start);
}
/**
 * The last segment of a trait or type written in source, as the TRUSTED comment names it: generics left out, the text
 * after its last `::`, and a raw identifier by its plain name; `core::cmp::PartialEq<Q>` is `PartialEq`.
 */
//@ pure
function lastSegment(text) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === lastSegment(text)
    const angle = text.indexOf("<");
    const generic = angle >= 0 ? text.slice(0, angle) : text;
    const cut = trimmed(generic);
    const last = trimmed(cut.slice(segmentStartFrom(cut, 0, 0), cut.length));
    return last.slice(0, 2) === "r#" ? last.slice(2, last.length) : last;
}
/** The last segments of the comma-separated entries of `text` from `i`, the current one starting at `start`, the empty ones left out. */
//@ pure
function entryNamesFrom(text, i, start) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === entryNamesFrom(text, i, start)
    //@ type i nat
    //@ decreases text.length - i
    if (i >= text.length) {
        const lastName = lastSegment(text.slice(start, text.length));
        return lastName === "" ? [] : [lastName];
    }
    if (text.slice(i, i + 1) !== ",")
        return entryNamesFrom(text, i + 1, start);
    const name = lastSegment(text.slice(start, i));
    const rest = entryNamesFrom(text, i + 1, i + 1);
    return name === "" ? rest : [name].concat(rest);
}
/**
 * The names the TRUSTED comment of an item the build alone applies `payload` to must mention: for a `derive`, each trait
 * it derives (`derive(Deserialize)` is `Deserialize`), and otherwise the last segment of the attribute's `path`.
 */
//@ pure
function buildOnlyNames(payload, path) {
    // Note: a call is the rule itself, which the proofs that call it rely on.
    //@ ensures \result === buildOnlyNames(payload, path)
    const paren = payload.indexOf("(");
    if (path === "derive" && paren >= 0 && paren < payload.length - 1 && payload.slice(payload.length - 1, payload.length) === ")") {
        const derived = entryNamesFrom(payload.slice(paren + 1, payload.length - 1), 0, 0);
        if (derived.length > 0)
            return derived;
    }
    return [path === "" ? "?" : lastSegment(path)];
}
/** Where the last segment of `text` starts, as segmentStartFrom reads it from its start, in a loop. */
function segmentStart(text) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === segmentStartFrom(text, 0, 0)
    let i = 0;
    let start = 0;
    while (i < text.length) {
        //@ invariant segmentStartFrom(text, i, start) === segmentStartFrom(text, 0, 0)
        //@ decreases text.length - i
        if (text.slice(i, i + 2) === "::") {
            start = i + 2;
            i = i + 2;
        }
        else {
            i = i + 1;
        }
    }
    return start;
}
/** The last segment of a trait or type written in source, as lastSegment reads it, in loops. */
function lastSegmentOf(text) {
    // Note: the reading that runs.
    //@ ensures \result === lastSegment(text)
    const angle = text.indexOf("<");
    const generic = angle >= 0 ? text.slice(0, angle) : text;
    const cut = trimText(generic);
    const from = segmentStart(cut);
    const last = trimText(cut.slice(from, cut.length));
    return last.slice(0, 2) === "r#" ? last.slice(2, last.length) : last;
}
/** The last segments of the comma-separated entries of `text`, the empty ones left out, as entryNamesFrom reads them, in a loop. */
function entryNames(text) {
    //@ type i nat
    // Note: the reading that runs.
    //@ ensures \result === entryNamesFrom(text, 0, 0)
    const names = [];
    let start = 0;
    let i = 0;
    while (i < text.length) {
        //@ invariant names.concat(entryNamesFrom(text, i, start)) === entryNamesFrom(text, 0, 0)
        //@ decreases text.length - i
        if (text.slice(i, i + 1) === ",") {
            const name = lastSegmentOf(text.slice(start, i));
            if (name !== "")
                names.push(name);
            start = i + 1;
        }
        i = i + 1;
    }
    const lastName = lastSegmentOf(text.slice(start, text.length));
    if (lastName !== "")
        names.push(lastName);
    return names;
}
/** The names the TRUSTED comment of a build-only attribute must mention, as buildOnlyNames reads them, in loops. */
function namesOf(payload, path) {
    // Note: the reading that runs.
    //@ ensures \result === buildOnlyNames(payload, path)
    const paren = payload.indexOf("(");
    if (path === "derive" && paren >= 0 && paren < payload.length - 1 && payload.slice(payload.length - 1, payload.length) === ")") {
        const derived = entryNames(payload.slice(paren + 1, payload.length - 1));
        if (derived.length > 0)
            return derived;
    }
    if (path === "")
        return ["?"];
    const last = lastSegmentOf(path);
    return [last];
}
/**
 * Why the attribute `payload`, which the build alone applies to what follows it, can't be taken on trust, or "" when it
 * can: "several" when it names more than one attribute or none, "builtin" when it is one of rustc's own, and
 * "statement" when it isn't on an item, so it could change a statement or an expression.
 */
function buildOnlyRefusal(payload, path, onItem) {
    // A build-only attribute that is rustc's own, names several attributes or none, or isn't on an item is refused
    //@ ensures \result === "" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && onItem)
    // Note: which refusal it is.
    //@ ensures \result === "several" <==> (exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) || payload === "" || path === "")
    //@ ensures \result === "builtin" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && isBuiltinAttribute(path))
    //@ ensures \result === "statement" <==> (!exists(j: nat, j < payload.length && payload.slice(j, j + 1) === "," && depthAfter(payload, j) === 0) && payload !== "" && path !== "" && !isBuiltinAttribute(path) && !onItem)
    if (hasTopLevelComma(payload) || payload === "" || path === "")
        return "several";
    if (isBuiltinAttribute(path))
        return "builtin";
    if (!onItem)
        return "statement";
    return "";
}
/** Whether `name` stands in `text` as a whole word, as `(?<![A-Za-z0-9_])<name>(?![A-Za-z0-9_])` finds it. */
function mentions(text, name) {
    //@ type i nat
    //@ ensures \result <==> exists(j: nat, j <= text.length && wordAt(text, j, name))
    let found = false;
    let i = 0;
    while (i <= text.length && !found) {
        //@ invariant i <= text.length + 1
        //@ invariant found <==> exists(j: nat, j < i && wordAt(text, j, name))
        //@ decreases text.length + 1 - i
        if (wordAt(text, i, name))
            found = true;
        i = i + 1;
    }
    return found;
}
/** Whether `comment` mentions each of `names` as a whole word. */
function mentionsAll(comment, names) {
    //@ type k nat
    //@ ensures \result <==> forall(j: nat, j < names.length ==> exists(i: nat, i <= comment.length && wordAt(comment, i, names[j])))
    let all = true;
    let k = 0;
    while (k < names.length && all) {
        //@ invariant k <= names.length
        //@ invariant all <==> forall(j: nat, j < k ==> exists(i: nat, i <= comment.length && wordAt(comment, i, names[j])))
        //@ decreases names.length - k
        if (!mentions(comment, names[k]))
            all = false;
        k = k + 1;
    }
    return all;
}
/**
 * Whether an attribute the build alone applies is taken on trust: it isn't refused (`refusal` is ""), and one of the
 * TRUSTED `comments` on its item mentions each of the `names` it must.
 */
function takenOnTrust(refusal, comments, names) {
    //@ type k nat
    // A build-only attribute is taken on trust only when it isn't refused and one TRUSTED comment on its item names it
    //@ ensures \result <==> (refusal === "" && exists(c: nat, c < comments.length && forall(j: nat, j < names.length ==> exists(i: nat, i <= comments[c].length && wordAt(comments[c], i, names[j])))))
    if (refusal !== "")
        return false;
    let any = false;
    let k = 0;
    while (k < comments.length && !any) {
        //@ invariant k <= comments.length
        //@ invariant any <==> exists(c: nat, c < k && forall(j: nat, j < names.length ==> exists(i: nat, i <= comments[c].length && wordAt(comments[c], i, names[j]))))
        //@ decreases comments.length - k
        if (mentionsAll(comments[k], names))
            any = true;
        k = k + 1;
    }
    return any;
}
// pdd_spot: rustc reads a raw identifier by its plain name.
//@ ensures \result === "cfg(a)"
function spotRawIdentifierPlain() {
    return plainAttribute("r#cfg(a)");
}
// pdd_spot: an r# after a word character is no raw identifier's.
//@ ensures \result === "br#x"
function spotRawAfterWordKept() {
    return plainAttribute("br#x");
}
// pdd_spot: a linking attribute written raw is the linking attribute itself.
//@ ensures \result === "applied"
function spotRawUsedApplied() {
    const found = linkingOf("r#used");
    return found.how;
}
// pdd_spot: a linking attribute inside unsafe(…) is the linking attribute itself.
//@ ensures \result === "applied"
function spotUnsafeUsedApplied() {
    const found = linkingOf("unsafe(used)");
    return found.how;
}
// pdd_spot: a linking attribute through cfg_attr is listed, though the build may not apply it.
//@ ensures \result === "conditional"
function spotCfgAttrUsedConditional() {
    const found = linkingOf("cfg_attr(a,used)");
    return found.how;
}
// pdd_spot: an attribute a macro's variable stands for can't be read, so it is listed.
//@ ensures \result === "unread"
function spotMacroVariableUnread() {
    const found = linkingOf("$a");
    return found.how;
}
// pdd_spot: a longer name that holds a linking attribute's is none.
//@ ensures \result === "none"
function spotUnusedNone() {
    const found = linkingOf("unused");
    return found.how;
}
// pdd_spot: the build-only head is read with spaces between its tokens, and the payload trimmed.
//@ ensures \result === "x"
function spotBuildOnlyPayload() {
    const found = readBuildOnly("cfg_attr( not(verus_keep_ghost) , x )");
    return found.payload;
}
// pdd_spot: a path written by its prelude path is the attribute itself.
//@ ensures \result === "test"
function spotPreludePath() {
    return attributePathOf("::std::prelude::v1::test");
}
// pdd_spot: rustc's own path attribute is refused as built in.
//@ ensures \result === "builtin"
function spotPathRefused() {
    return buildOnlyRefusal("path = x", "path", true);
}
// pdd_spot: an attribute that names two attributes is refused.
//@ ensures \result === "several"
function spotTwoAttributesRefused() {
    return buildOnlyRefusal("a, b", "a", true);
}
// pdd_spot: a comma inside brackets names one attribute only, and a framework's macro on an item may be trusted.
//@ ensures \result === ""
function spotBracketedCommaKept() {
    return buildOnlyRefusal("x(a, b)", "x", true);
}
// pdd_spot: a derive names each trait it derives by its last segment, generics left out.
//@ ensures \result.length === 2 && \result[0] === "B" && \result[1] === "C"
function spotDeriveNames() {
    return namesOf("derive(a::B, C<T>)", "derive");
}
// pdd_spot: a TRUSTED comment that names the attribute takes it on trust.
//@ ensures \result === true
function spotNamedTaken() {
    return takenOnTrust("", ["// TRUSTED: x"], ["x"]);
}
// pdd_spot: a TRUSTED comment that doesn't name the attribute takes nothing on trust.
//@ ensures \result === false
function spotUnnamedNotTaken() {
    return takenOnTrust("", ["// TRUSTED: r"], ["path"]);
}
// pdd_spot: a refused attribute is never taken on trust, whatever its comment says.
//@ ensures \result === false
function spotRefusedNotTaken() {
    return takenOnTrust("builtin", ["// TRUSTED: path"], ["path"]);
}
// pdd_spot: comments that each name some of the attribute's names, none of them all, take nothing on trust.
//@ ensures \result === false
function spotSplitNamesNotTaken() {
    return takenOnTrust("", ["// TRUSTED: B", "// TRUSTED: C"], ["B", "C"]);
}
// pdd_spot: each of rustc's own attributes that can drop an item, give a module another file, or change what it links as is built in.
//@ ensures \result === true
function spotEveryBuiltin() {
    return isBuiltinAttribute("cfg") &&
        isBuiltinAttribute("cfg_attr") &&
        isBuiltinAttribute("path") &&
        isBuiltinAttribute("test") &&
        isBuiltinAttribute("bench") &&
        isBuiltinAttribute("ignore") &&
        isBuiltinAttribute("should_panic") &&
        isBuiltinAttribute("automatically_derived") &&
        isBuiltinAttribute("macro_export") &&
        isBuiltinAttribute("proc_macro") &&
        isBuiltinAttribute("proc_macro_derive") &&
        isBuiltinAttribute("proc_macro_attribute") &&
        isBuiltinAttribute("export_name") &&
        isBuiltinAttribute("link_section") &&
        isBuiltinAttribute("no_mangle") &&
        isBuiltinAttribute("used") &&
        isBuiltinAttribute("link") &&
        isBuiltinAttribute("link_name") &&
        isBuiltinAttribute("link_ordinal") &&
        isBuiltinAttribute("repr") &&
        isBuiltinAttribute("target_feature") &&
        isBuiltinAttribute("global_allocator") &&
        isBuiltinAttribute("panic_handler") &&
        isBuiltinAttribute("instruction_set") &&
        isBuiltinAttribute("naked") &&
        isBuiltinAttribute("unsafe");
}
// pdd_spot: each linking attribute's name, standing alone, reads as that linking attribute.
//@ ensures \result === true
function spotEveryLinkingName() {
    return linkingNameAt("no_mangle", 0) === "no_mangle" &&
        linkingNameAt("export_name", 0) === "export_name" &&
        linkingNameAt("link_section", 0) === "link_section" &&
        linkingNameAt("global_allocator", 0) === "global_allocator" &&
        linkingNameAt("panic_handler", 0) === "panic_handler" &&
        linkingNameAt("used", 0) === "used";
}
// pdd_spot: the character classes' edges: a to z, A to Z and _ start an identifier, 0 to 9 are digits and word characters but start none, and JavaScript's whitespace, U+1680 to U+FEFF included, is space.
//@ ensures \result === true
function spotCharacterClasses() {
    return isIdentStart("a") && isIdentStart("z") && isIdentStart("A") && isIdentStart("Z") && isIdentStart("_") &&
        !isIdentStart("0") && !isIdentStart("9") && !isIdentStart("$") && !isIdentStart("{") &&
        isWordChar("0") && isWordChar("9") && isWordChar("z") && !isWordChar("$") && !isWordChar(":") &&
        isDigit("0") && isDigit("9") && !isDigit("a") && !isDigit("/") &&
        isSpaceChar(" ") && isSpaceChar("\u1680") && isSpaceChar("\u2000") && isSpaceChar("\u200a") && isSpaceChar("\u2028") &&
        isSpaceChar("\u3000") && isSpaceChar("\ufeff") && !isSpaceChar("\u200b") && !isSpaceChar("a");
}
// pdd_spot: a raw identifier after a bracket is read by its plain name too.
//@ ensures \result === "x(cfg)"
function spotRawAfterBracket() {
    return plainAttribute("x(r#cfg)");
}
return { isWordChar, isIdentStart, isSpaceChar, rawPrefixAt, keptAt, plainPrefix, plainAttribute, wordAt, linkingNameAt, firstLinkingName, pathFrom, readsAsPath, appliedFrom, isAppliedAttribute, linkingOf, cfgAttrHeadFrom, trailingEnd, leadingEnd, trimmed, buildOnlyOf, pathReadFrom, isDigit, preludeFrom, attributePath, cfgAttrHeadEnd, trailingEndOf, leadingEndOf, trimText, readBuildOnly, readPath, preludeEnd, attributePathOf, isBuiltinAttribute, depthAfter, hasTopLevelComma, segmentStartFrom, lastSegment, entryNamesFrom, buildOnlyNames, segmentStart, lastSegmentOf, entryNames, namesOf, buildOnlyRefusal, mentions, mentionsAll, takenOnTrust, spotRawIdentifierPlain, spotRawAfterWordKept, spotRawUsedApplied, spotUnsafeUsedApplied, spotCfgAttrUsedConditional, spotMacroVariableUnread, spotUnusedNone, spotBuildOnlyPayload, spotPreludePath, spotPathRefused, spotTwoAttributesRefused, spotBracketedCommaKept, spotDeriveNames, spotNamedTaken, spotUnnamedNotTaken, spotRefusedNotTaken, spotSplitNamesNotTaken, spotEveryBuiltin, spotEveryLinkingName, spotCharacterClasses, spotRawAfterBracket };
})();

// justify.ts
const module_backends_verus_justify = (() => {
const { existsSync, realpathSync } = node_fs;
const { readFile } = node_fs_promises;
const { basename, dirname, isAbsolute, join, relative, resolve, sep } = node_path;
const { attributePathOf, buildOnlyRefusal, firstLinkingName, lastSegmentOf, linkingOf, mentions, namesOf, plainAttribute, readBuildOnly, takenOnTrust } = module_backends_verus_attribute_rules;
const { attributes, closingBracket, lineOf, maskRust, verusBlocks, wordEndingAt } = module_backends_verus_rusttext;
const { friendlyName } = module_backends_verus_vir;
/**
 * Whether every assumption a crate's proofs rest on carries its reason where it is written: a `// TRUSTED: <why>` comment
 * in the comments and attributes directly above it, the way Rust's `// SAFETY:` comment sits above an `unsafe` block.
 * The assumptions are what Verus's own log shows it trusting, each where Verus or rustc places it: a trait impl Verus
 * ignores and verified code reaches is placed by rustc (`--log impl-names`), at the impl, or at the derive or macro that
 * wrote it; a `Drop` impl Verus ignores on a type verified code can hold is found by the type's name; and each
 * `external_trait_specification`, each attribute the build alone applies, and each build script is read from the source.
 * Each trusted item has a TRUSTED line of its own, and a TRUSTED comment that sits on none of them is a mistake too.
 */
async function readSource(path) {
    const text = await readFile(path, "utf8");
    const { code, comments } = maskRust(text);
    const covered = new Uint8Array(code.length);
    for (const attribute of attributes(code))
        covered.fill(1, attribute.start, attribute.end);
    const attributeOnly = new Set();
    let start = 0;
    code.split("\n").forEach((line, index) => {
        let any = false;
        let other = false;
        for (let at = 0; at < line.length; at++) {
            if (covered[start + at])
                any = true;
            else if (!/\s/.test(line[at]))
                other = true;
        }
        if (any && !other)
            attributeOnly.add(index + 1);
        start += line.length + 1;
    });
    return { path, text, code, comments, verus: verusBlocks(code), attributeOnly };
}
/** A TRUSTED comment: `// TRUSTED: <why>`, or `// TRUSTED(<trait>): <why>` for one of several impls written at one place. */
const trustedComment = /^\/\/\s*TRUSTED(?:\([^)]*\))?:\s*\S/;
/** The trait a `// TRUSTED(<trait>): …` comment names, spaces and a leading `::` left out, or none for a plain one. */
const trustedTag = (comment) => /^\/\/\s*TRUSTED\(([^)]*)\):/.exec(comment.text.trim())?.[1].replace(/\s+/g, "").replace(/^::/, "");
/** Whether line `at` of `source` holds comments only, or attributes only. */
const aboveCode = (source, at) => source.attributeOnly.has(at) || (source.code.split("\n")[at - 1]?.trim() === "" && source.text.split("\n")[at - 1]?.trim() !== "");
/** The first line of the block of comment and attribute lines directly above `line`; a blank line or code ends it. */
function blockTop(source, line) {
    let top = line;
    for (let at = line - 1; at >= 1 && aboveCode(source, at); at--)
        top = at;
    return top;
}
/** The line of the item a place inside its attributes or comments belongs to: a derive's own place is the type it is on. */
function itemLine(source, line) {
    const last = source.text.split("\n").length;
    let at = line;
    while (at < last && aboveCode(source, at))
        at++;
    return at;
}
/** The TRUSTED comments of `source` between lines `top` and `line`, inclusive. */
const trustedBetween = (source, top, line) => source.comments.filter(comment => comment.lineComment && comment.line >= top && comment.line <= line && trustedComment.test(comment.text.trim()));
const inVerus = (source, at) => source.verus.some(block => block.start <= at && at < block.end);
/** The line each offset of `code` is on, found by a binary search over where its lines start. */
function lineStarts(code) {
    const starts = [0];
    for (let at = code.indexOf("\n"); at >= 0; at = code.indexOf("\n", at + 1))
        starts.push(at + 1);
    return offset => {
        let low = 0;
        let high = starts.length - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (starts[middle] <= offset)
                low = middle;
            else
                high = middle - 1;
        }
        return low + 1;
    };
}
/** Whether the attribute at `start` of masked `code` is an inner one, `#![…]`, spaces allowed between `#` and `!` as rustc allows them. */
function isInnerAttribute(code, start) {
    const inner = /#\s*!/y;
    inner.lastIndex = start;
    return inner.test(code);
}
const externalAttribute = /^\s*verifier\s*(?:::\s*external|\(\s*external\s*\))\s*$/;
/** The stretches of `source` Verus skips inside `verus!`: each item marked `#[verifier::external]`, a module's whole body included. */
function externalRegions(source) {
    const regions = [];
    for (const attribute of attributes(source.code)) {
        if (!externalAttribute.test(plainAttribute(attribute.inner)))
            continue;
        const start = pastAttributes(source.code, attribute.end);
        let end = start;
        let depth = 0;
        for (; end < source.code.length; end++) {
            const char = source.code[end];
            if (char === "(" || char === "[" || char === "<")
                depth++;
            else if (char === ")" || char === "]" || char === ">")
                depth--;
            else if (char === ";" && depth <= 0) {
                end++;
                break;
            }
            else if (char === "{") {
                end = closingBracket(source.code, end);
                break;
            }
        }
        regions.push({ start: attribute.start, end });
    }
    return regions;
}
/** The names `source` imports a trait or anything else under: `use core::ops::Drop as Gone;` makes `Gone` mean `Drop`. */
function importAliases(source) {
    const aliases = new Map();
    for (const statement of source.code.matchAll(/\buse\b([^;]*);/g)) {
        for (const rename of statement[1].matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s+as\s+([A-Za-z_][A-Za-z0-9_]*)/g))
            aliases.set(rename[2], rename[1]);
    }
    return aliases;
}
/**
 * Each impl header of `source` that implements a trait: where it is, the trait's last segment (an alias `use` makes is
 * read back to the trait's own name), the self type, and whether Verus skips it: outside `verus!`, or inside an item
 * marked `#[verifier::external]`, such as a whole module.
 */
function traitImpls(source) {
    const found = [];
    const regions = externalRegions(source);
    const aliases = importAliases(source);
    const code = source.code;
    const lines = lineStarts(code);
    for (const match of code.matchAll(/\bimpl\b/g)) {
        // What comes before it, read backwards: nothing, a `;`, a brace, an attribute's `]`, or `unsafe` or `default`.
        let back = match.index - 1;
        while (back >= 0 && /\s/.test(code[back]))
            back--;
        const word = wordEndingAt(code, back);
        if (!(back < 0 || ";{}]".includes(code[back]) || word === "unsafe" || word === "default"))
            continue;
        let at = match.index + 4;
        while (/\s/.test(source.code[at] ?? ""))
            at++;
        if (source.code[at] === "<") {
            let depth = 0;
            for (; at < source.code.length; at++) {
                if (source.code[at] === "<")
                    depth++;
                else if (source.code[at] === ">" && --depth === 0) {
                    at++;
                    break;
                }
            }
        }
        let end = at;
        while (end < code.length && code[end] !== "{" && code[end] !== ";")
            end++;
        const header = code.slice(at, end);
        const split = /^(.*?)\bfor\b(.*)$/s.exec(header);
        if (!split)
            continue;
        const line = lines(match.index);
        const external = regions.some(region => region.start <= match.index && match.index < region.end);
        const written = lastSegmentOf(split[1].replace(/^\s*!/, ""));
        const where = /\bwhere\b/.exec(split[2]);
        found.push({ at: match.index, line, trait: aliases.get(written) ?? written, self: (where === null ? split[2] : split[2].slice(0, where.index)).trim(), outside: !inVerus(source, match.index) || external });
    }
    return found;
}
/** Where the item after offset `at` of `code` starts: past the whitespace and the outer attributes before it, each read to its closing bracket. */
function pastAttributes(code, at) {
    for (;;) {
        while (at < code.length && /\s/.test(code[at]))
            at++;
        const outer = /^#\s*\[/.exec(code.slice(at, at + 64));
        if (!outer)
            return at;
        at = closingBracket(code, at + outer[0].length - 1);
    }
}
/**
 * Each `#[cfg_attr(not(verus_keep_ghost), <attribute>)]` of `source` inside `verus!`: an attribute the build applies and
 * Verus never sees, such as a UI framework's `component` macro, which rewrites the item in the shipped build only. One
 * on an item (a function, a type, a module, a static or a const), naming one attribute that isn't rustc's own, may be
 * taken on trust; any other is `refused`: one that names several, one of rustc's own attributes, or one on a statement
 * or an expression. One outside `verus!` is never one of these, so it stays a difference between the two expansions.
 * `names` are what the item's TRUSTED comment must mention: the attribute path's last segment, or for a `derive`, each
 * trait it derives (`derive(Deserialize)` is `Deserialize`).
 */
function buildOnlyAttributes(source) {
    const found = [];
    for (const attribute of attributes(source.code)) {
        if (isInnerAttribute(source.code, attribute.start) || !inVerus(source, attribute.start))
            continue;
        const listed = readBuildOnly(plainAttribute(attribute.inner));
        if (!listed.listed)
            continue;
        const payload = listed.payload;
        const path = attributePathOf(payload);
        const start = pastAttributes(source.code, attribute.end);
        const item = /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|extern\s+"[^"]*")\s+)*(?:fn|struct|enum|union|trait|type|mod|static|const)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(source.code.slice(start));
        const refusal = buildOnlyRefusal(payload, path, item !== null);
        const refused = refusal === "several" ? "it names more than one attribute, or none"
            : refusal === "builtin" ? `#[${path}] is rustc's own attribute, not a framework's macro`
                : refusal === "statement" ? "it isn't on an item (a function, a type, a module, a static or a const), so it could change a statement or an expression"
                    : undefined;
        const names = namesOf(payload, path);
        found.push({ start: attribute.start, end: attribute.end, attribute: payload.replace(/\s+/g, " "), names, item: item?.[1] ?? "?", line: lineOf(source.code, item ? start + item[0].length - item[1].length : attribute.end), ...refused === undefined ? {} : { refused } });
    }
    return found;
}
/** The build-only attributes of `sources` that aren't refused and whose item carries a TRUSTED comment naming the attribute: the ones the account takes on trust, and the expansions may differ by. */
function listedBuildOnlyAttributes(sources) {
    return sources.flatMap(source => buildOnlyAttributes(source)
        .filter(found => found.refused === undefined && takenOnTrust("", trustedBetween(source, blockTop(source, found.line), found.line).map(comment => comment.text), found.names))
        .map(found => ({ source, ...found })));
}
/**
 * Each `#[cfg(not(verus_keep_ghost))] mod <name>` of `source`: a module only the build compiles, such as glue a pinned
 * Verus can't compile. Verified code can't reach it; the expansions check that it stays out of every name and trait
 * verified code uses, and its TRUSTED comment lists it as unverified code.
 */
function buildOnlyModules(source) {
    const found = [];
    for (const attribute of attributes(source.code)) {
        if (isInnerAttribute(source.code, attribute.start) || !/^\s*cfg\s*\(\s*not\s*\(\s*verus_keep_ghost\s*\)\s*\)\s*$/.test(plainAttribute(attribute.inner)))
            continue;
        const start = pastAttributes(source.code, attribute.end);
        const item = /^(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)\s*[;{]/.exec(source.code.slice(start));
        if (item)
            found.push({ name: item[1], line: lineOf(source.code, start + item[0].indexOf(item[1], 3)) });
    }
    return found;
}
/** The build-only modules of `sources` whose declaration carries a TRUSTED comment, by name, with how many of each. */
function listedBuildOnlyModules(sources) {
    const names = new Map();
    for (const source of sources) {
        for (const found of buildOnlyModules(source)) {
            if (trustedBetween(source, blockTop(source, found.line), found.line).length)
                names.set(found.name, (names.get(found.name) ?? 0) + 1);
        }
    }
    return names;
}
/**
 * Each attribute of `source` that links or installs its item by other means than its name (`#[no_mangle]`,
 * `#[export_name]`, `#[link_section]`, `#[global_allocator]`, `#[panic_handler]`, `#[used]`): it can change what verified
 * code does at link or run time, so it is trust. An attribute counts wherever such a name stands in it as a whole word,
 * so one written with a raw identifier (`#[r#no_mangle]`), inside `unsafe(…)`, applied through `cfg_attr`, or written
 * inside its item (`#![no_mangle]` in a function's body) counts too, and so does one whose name can't be read (see
 * linkingOf). `line` is the line of its item.
 */
function linkingAttributes(source) {
    return attributes(source.code).flatMap(attribute => {
        const found = linkingOf(attribute.inner);
        if (found.how !== "applied" && found.how !== "conditional" && found.how !== "unread")
            return [];
        const name = found.how === "unread" ? plainAttribute(attribute.inner).replace(/\s+/g, " ").trim() : found.name;
        return [{ name, how: found.how, line: itemLine(source, lineOf(source.code, attribute.start)) }];
    });
}
/** The inline modules of masked Rust `code`, `mod <name> { … }`, each with where it starts, at its `pub` when it has one, and its braces. */
function inlineModules(code) {
    return [...code.matchAll(/(?<![A-Za-z0-9_])(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+(?:r#)?([A-Za-z_][A-Za-z0-9_]*)\s*\{/g)].map(match => {
        const open = match.index + match[0].length - 1;
        return { name: match[1], at: match.index, open, close: closingBracket(code, open) };
    });
}
/** The brace of masked Rust `code` that `at` sits directly inside, or -1 at the top; a `verus!` call's braces hold items as their module does, so they enclose nothing. */
function enclosingBrace(code, at) {
    let depth = 0;
    for (let back = at - 1; back >= 0; back--) {
        const char = code[back];
        if (char === "}")
            depth++;
        else if (char === "{") {
            if (depth > 0)
                depth--;
            else if (!/(?<![A-Za-z0-9_:])verus\s*!\s*$/.test(code.slice(Math.max(0, back - 32), back)))
                return back;
        }
    }
    return -1;
}
/** The attributes of masked Rust `code` written directly before offset `at`, nearest last. */
function attributesBefore(code, at) {
    const found = [];
    let cursor = at;
    for (const attribute of attributes(code).filter(entry => entry.end <= at).reverse()) {
        if (code.slice(attribute.end, cursor).trim() !== "")
            break;
        cursor = attribute.start;
        found.unshift(attribute);
    }
    return found;
}
/**
 * Whether one of an item's or a module's attributes can leave it out of the build or move it: any `cfg` but the
 * build-only `cfg(not(verus_keep_ghost))`, which the build always keeps, and any `cfg_attr`, whose payload, a `cfg`, a
 * `path` or a macro, can drop, move or rewrite the item even where its condition holds.
 */
const guarded = (inners) => inners.some(inner => {
    const plain = plainAttribute(inner);
    return /^\s*cfg_attr\s*\(/.test(plain) || (/^\s*cfg\s*\(/.test(plain) && !/^\s*cfg\s*\(\s*not\s*\(\s*verus_keep_ghost\s*\)\s*\)\s*$/.test(plain));
});
/** The `macro_rules!` bodies of masked Rust `code`, where a `mod` declares nothing until the macro is used. */
function macroBodies(code) {
    return [...code.matchAll(/\bmacro_rules\s*!\s*(?:r#)?[A-Za-z_][A-Za-z0-9_]*\s*[({[]/g)].map(match => {
        const open = match.index + match[0].length - 1;
        return { open, close: closingBracket(code, open) };
    });
}
const itemHead = /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|safe|default)\s+|extern(?:\s+"[^"]*")?\s+)*(?:fn|static(?:\s+mut)?|const|struct|enum|union|trait|type|mod)\s+(?:r#)?([A-Za-z_][A-Za-z0-9_]*)/;
/**
 * Where a linking attribute of Rust `text` stands: the linking attribute's name, its `spelled` text with its arguments
 * (see attributeSpelling), so that one attribute matches only another with the same arguments, the item it is on (one written
 * after it, or for an inner one the function or module it is written in, from its `pub` or qualifiers on, so that the
 * attributes before it are read), the inline modules around that item,
 * outermost first, whether the attribute holds a macro's `$` (`unread`), whether it is in a `macro_rules!` body
 * (`inMacro`), a template no build applies until the macro is used, and whether the attribute, the item or one of those
 * modules is `guarded`. `item` is undefined when the item isn't one a module holds directly, by name: one in a
 * function's body or an impl, or none.
 */
/**
 * The attribute between `start` and `end` of Rust `text`, as one spelling compares it with another: its literals as they
 * are written, every other space and comment left out, and each raw identifier by its plain name. `code` is `text` with
 * comments and literals masked, and `literals` where they are.
 */
function attributeSpelling(text, code, literals, start, end) {
    let spelled = "";
    for (let at = start; at < end; at++) {
        if (literals.some(literal => literal.start <= at && at < literal.end))
            spelled += text[at];
        else if (code.startsWith("r#", at) && /[A-Za-z_]/.test(code[at + 2] ?? "") && !/[A-Za-z0-9_]/.test(code[at - 1] ?? ""))
            at++;
        else if (!/\s/.test(code[at]))
            spelled += code[at];
    }
    return spelled;
}
function linkingPlaces(text) {
    const { code, literals } = maskRust(text);
    const mods = inlineModules(code);
    const macros = macroBodies(code);
    return attributes(code).flatMap(attribute => {
        const plain = plainAttribute(attribute.inner);
        const name = firstLinkingName(plain);
        if (name === "")
            return [];
        let itemAt;
        let item;
        if (isInnerAttribute(code, attribute.start)) {
            const brace = enclosingBrace(code, attribute.start);
            const headStart = brace < 0 ? -1 : Math.max(code.lastIndexOf(";", brace), code.lastIndexOf("}", brace), code.lastIndexOf("{", brace - 1)) + 1;
            const head = brace < 0 ? undefined : [...code.slice(headStart, brace).matchAll(/(?<![A-Za-z0-9_])(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|safe|default)\s+|extern(?:\s+"[^"]*")?\s+)*(?:fn|mod)\s+(?:r#)?([A-Za-z_][A-Za-z0-9_]*)/g)].at(-1);
            itemAt = head === undefined ? attribute.start : headStart + head.index;
            item = head?.[1];
        }
        else {
            itemAt = pastAttributes(code, attribute.end);
            item = itemHead.exec(code.slice(itemAt, itemAt + 400))?.[1];
        }
        const around = enclosingBrace(code, itemAt);
        const inside = mods.filter(mod => mod.open < itemAt && itemAt < mod.close).sort((a, b) => a.open - b.open);
        if (around >= 0 && !mods.some(mod => mod.open === around))
            item = undefined;
        const own = attributesBefore(code, itemAt).map(entry => entry.inner);
        return [{ name, at: attribute.start, spelled: attributeSpelling(text, code, literals, attribute.start, attribute.end).replace(/^#!?/, "#"), item, modules: inside.map(mod => mod.name), unread: plain.includes("$"), inMacro: macros.some(body => body.open < attribute.start && attribute.start < body.close), guarded: guarded([attribute.inner, ...own, ...inside.flatMap(mod => attributesBefore(code, mod.at).map(entry => entry.inner))]) }];
    });
}
/**
 * The module of each source file a crate builds, from its root file down the `mod <name>;` declarations rustc follows
 * (`<dir>/<name>.rs` or `<dir>/<name>/mod.rs`), and whether a declaration on the way can leave it out of the build. A
 * declaration with a `path` attribute, on it or on an inline module around it, isn't followed, since where rustc reads
 * it from isn't told here, and neither is one in a `macro_rules!` body, which declares nothing until the macro is used.
 */
function moduleFiles(sources, roots) {
    const real = (path) => realPathAsStored(path);
    const byPath = new Map(sources.map(source => [real(source.path), source]));
    const found = new Map();
    const queue = roots.filter(root => existsSync(root)).map(real).filter(root => byPath.has(root)).map(path => ({ path, modules: [], guarded: false, root: true }));
    while (queue.length) {
        const file = queue.shift();
        if (found.has(file.path))
            continue;
        found.set(file.path, { modules: file.modules, guarded: file.guarded });
        const source = byPath.get(file.path);
        const mods = inlineModules(source.code);
        const macros = macroBodies(source.code);
        const dir = file.root || basename(file.path) === "mod.rs" ? dirname(file.path) : join(dirname(file.path), basename(file.path, ".rs"));
        for (const declared of source.code.matchAll(/(?<![A-Za-z0-9_])(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+(?:r#)?([A-Za-z_][A-Za-z0-9_]*)\s*;/g)) {
            const at = declared.index;
            if (macros.some(body => body.open < at && at < body.close))
                continue;
            const own = attributesBefore(source.code, at).map(entry => entry.inner);
            const inside = mods.filter(mod => mod.open < at && at < mod.close).sort((a, b) => a.open - b.open);
            const routed = [...own, ...inside.flatMap(mod => attributesBefore(source.code, mod.at).map(entry => entry.inner))];
            if (routed.some(inner => /(?<![A-Za-z0-9_])path\s*=/.test(plainAttribute(inner))))
                continue;
            const folder = join(dir, ...inside.map(mod => mod.name));
            const modules = [...file.modules, ...inside.map(mod => mod.name), declared[1]];
            const isGuarded = file.guarded || guarded([...own, ...inside.flatMap(mod => attributesBefore(source.code, mod.at).map(entry => entry.inner))]);
            for (const candidate of [join(folder, `${declared[1]}.rs`), join(folder, declared[1], "mod.rs")]) {
                if (existsSync(candidate) && byPath.has(real(candidate)))
                    queue.push({ path: real(candidate), modules, guarded: isGuarded, root: false });
            }
        }
    }
    return found;
}
/**
 * The linking attributes of a glue binary's build that no TRUSTED linking attribute of its sources stands for, each as a
 * reason. `expanded` is the Rust text of the build's expansion, and `roots` its crate's root files. Each linking
 * attribute the build holds is matched, one to one, with a TRUSTED one of the sources by the attribute as it is spelled,
 * its arguments included (an `export_name` or a `link_section` names what it does), the modules around its item and the
 * item's name. A `macro_rules!` body is a template on both sides: the expansion keeps
 * the definition, and what each use wrote stands where the use is; a TRUSTED attribute in one stands for none, since
 * where and how often the macro is used isn't told here. One that a macro wrote, one on no item a module holds
 * directly, and one whose only match is a site that may be missing from the build or moved in it (see guarded) each
 * stands unmatched.
 */
function unmatchedLinking(expanded, sources, roots) {
    const files = moduleFiles(sources, roots);
    const listed = new Map();
    const guardedSites = new Map();
    for (const source of sources) {
        const file = files.get(realPathAsStored(source.path));
        if (file === undefined)
            continue;
        for (const place of linkingPlaces(source.text)) {
            if (place.item === undefined || place.unread || place.inMacro)
                continue;
            const line = itemLine(source, lineOf(source.code, place.at));
            if (!trustedBetween(source, blockTop(source, line), line).length)
                continue;
            const key = `${place.spelled} on ${[...file.modules, ...place.modules, place.item].join("::")}`;
            if (file.guarded || place.guarded)
                guardedSites.set(key, `${source.path}:${line}`);
            else
                listed.set(key, (listed.get(key) ?? 0) + 1);
        }
    }
    const reasons = [];
    for (const place of linkingPlaces(expanded)) {
        // A macro_rules! definition stays in the expansion; what each use of it wrote stands where the use is.
        if (place.inMacro)
            continue;
        if (place.item === undefined) {
            reasons.push(`${place.spelled} at line ${lineOf(expanded, place.at)} of what it builds stands on no item a module holds directly, so which TRUSTED attribute stands for it can't be told`);
            continue;
        }
        const key = `${place.spelled} on ${[...place.modules, place.item].join("::")}`;
        const left = listed.get(key) ?? 0;
        if (left > 0)
            listed.set(key, left - 1);
        else if (guardedSites.has(key))
            reasons.push(`${key}, whose TRUSTED attribute at ${guardedSites.get(key)} a cfg can leave out of the build, so it can't be told to be the one the build holds`);
        else
            reasons.push(`${key}, which no TRUSTED attribute of the sources is on (a macro may have written it: write it by hand, with its comment)`);
    }
    return reasons;
}
/** The folders whose files are never a project's own source: build output, version control, and installed packages. */
const notSource = new Set(["target", ".git", "node_modules", ".lake"]);
/**
 * Where `path` really is, named as its file system names it: every link followed, and each name as its folder holds it,
 * so every spelling of one file (in another case where names compare without case, or by Windows' 8.3 short name) gives
 * the same path; Node's realpathSync keeps the spelling it was given. Where the system's own lookup fails, Node's is
 * used, and a path neither resolves throws. It is contained.ts's realPathAsStored again, since the trust gate's Verus
 * part carries only the Verus modules.
 */
function realPathAsStored(path) {
    try {
        return realpathSync.native(path);
    }
    catch {
        return realpathSync(path);
    }
}
/**
 * The file in the project at `root` that a source file Verus or rustc names resolves to, tried beside the crate and
 * each folder above it up to `root`; or undefined, when it isn't there or isn't the project's own source: a path that
 * leads outside `root` (absolute, `..`, or through a symbolic link), or into build output, such as a build script's
 * OUT_DIR, or another folder `notSource` names.
 */
function resolveFile(file, crate, root) {
    if (!file)
        return undefined;
    // Each named as the file system stores it, so a spelling of the project's own file in another case, or by its 8.3
    // short name, is still inside it.
    const real = (path) => {
        try {
            return realPathAsStored(path);
        }
        catch {
            return undefined;
        }
    };
    const base = real(root) ?? resolve(root);
    const targets = [process.env.CARGO_TARGET_DIR].filter((dir) => !!dir).map(dir => real(dir) ?? resolve(dir));
    const own = (path) => {
        const at = real(path);
        if (at === undefined || !(at === base || at.startsWith(`${base}${sep}`)))
            return undefined;
        if (targets.some(dir => at === dir || at.startsWith(`${dir}${sep}`)))
            return undefined;
        return relative(base, at).split(sep).some(segment => notSource.has(segment)) ? undefined : path;
    };
    if (isAbsolute(file))
        return existsSync(file) ? own(file) : undefined;
    for (let at = resolve(crate);; at = resolve(at, "..")) {
        const candidate = join(at, file);
        if (existsSync(candidate))
            return own(candidate);
        if (at === resolve(root) || at === resolve(at, ".."))
            return undefined;
    }
}
/** The first line of `source` that holds code, which a file's leading comments sit above. */
const firstCodeLine = (source) => {
    const at = source.code.search(/\S/);
    return at < 0 ? 1 : lineOf(source.code, at);
};
function justify(items, sources, crate, root, files, buildScripts = [], resolved, logsRead = true) {
    const byPath = new Map(sources.map(source => [source.path, source]));
    const sites = [];
    const lines = [];
    let missing = 0;
    const claimedByAssumptions = new Set();
    const add = (site) => {
        if (!sites.some(other => other.source === site.source && other.line === site.line && other.label === site.label && other.item === site.item))
            sites.push({ ...site, top: blockTop(site.source, site.line) });
    };
    const where = (source, line) => `${relative(crate, source.path).split(sep).join("/")}:${line}`;
    for (const item of items) {
        if (item.ignored)
            continue;
        // A trait impl Verus lists is placed by the impl the build compiles (account.ts), never by a name.
        if (item.trait !== undefined && item.id === "external")
            continue;
        if (item.id === "drop") {
            if (!resolved?.drops.has(item.path)) {
                missing++;
                lines.push(`MISSING    drop ${friendlyName(item.path)}  (rustc finds a Drop impl for it that Verus ignores, and which impl the build compiles for it is unknown, so it can't be placed)`);
            }
            continue;
        }
        const path = resolveFile(item.file, crate, root);
        const source = path === undefined ? undefined : byPath.get(path);
        if (item.assumption) {
            missing++;
            if (source !== undefined)
                for (const comment of trustedBetween(source, blockTop(source, item.line), item.line))
                    claimedByAssumptions.add(comment);
            lines.push(`ASSUMPTION ${item.id} ${friendlyName(item.path)}  ${source === undefined ? `${item.file}:${item.line}` : where(source, item.line)}  (an assume, an admit or an assume_termination is never trusted, whatever comment it has: prove it instead)`);
            continue;
        }
        if (source === undefined) {
            missing++;
            lines.push(`MISSING    ${item.id} ${friendlyName(item.path)}  ${item.file ? `${item.file}:${item.line}` : "(no source location)"}  (${item.trait !== undefined && !item.file ? "Verus's impl names don't place this impl" : "it is placed outside this project's own sources, in build output, or in a file that can't be read"}, so its TRUSTED comment can't be checked)`);
            continue;
        }
        add({ label: `${item.id} ${friendlyName(item.path)}`, source, line: item.line, item: item.path });
    }
    for (const source of sources) {
        for (const attribute of attributes(source.code)) {
            if (/(?<![A-Za-z0-9_])automatically_derived(?![A-Za-z0-9_])/.test(plainAttribute(attribute.inner))) {
                missing++;
                lines.push(`HAND-WRITTEN #[automatically_derived]  ${where(source, lineOf(source.code, attribute.start))}  (Verus reads an impl marked so as a derive's own and checks it differently, so only a derive may write it)`);
            }
            if (!/\bexternal_trait_specification\b/.test(attribute.inner))
                continue;
            const start = pastAttributes(source.code, attribute.end);
            const after = /^(?:pub(?:\s*\([^)]*\))?\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(source.code.slice(start));
            const line = lineOf(source.code, after ? start + after[0].length - after[1].length : attribute.end);
            add({ label: `external_trait_specification ${after?.[1] ?? "?"}`, source, line, item: `external_trait_specification ${after?.[1] ?? "?"} ${line}` });
        }
        for (const found of linkingAttributes(source))
            add({ label: found.how === "unread" ? `#[${found.name}] on the item here, whose name pdd-kit can't read, so it may link or install the item outside Rust's names and change what verified code does at link or run time` : `#[${found.name}] on the item here, which links or installs it outside Rust's names and can change what verified code does at link or run time`, source, line: found.line, item: `linking ${found.name} ${found.line}` });
        for (const found of buildOnlyModules(source))
            add({ label: `unverified build-only code: mod ${found.name}, which only the build compiles`, source, line: found.line, item: `build-only mod ${found.name} ${found.line}` });
        for (const found of buildOnlyAttributes(source)) {
            if (found.refused !== undefined) {
                missing++;
                lines.push(`REFUSED    #[cfg_attr(not(verus_keep_ghost), ${found.attribute})]  ${where(source, found.line)}  (${found.refused}: only a framework's macro on an item is taken on trust)`);
            }
            else
                add({ label: `the build applies #[${found.attribute}] to ${found.item}, which Verus doesn't see`, source, line: found.line, item: `build-only ${found.attribute} on ${found.item} ${found.line}`, names: found.names });
        }
    }
    for (const site of resolved?.sites ?? [])
        add({ label: site.label, source: site.source, line: site.line, item: site.item, tags: site.tags });
    for (const line of resolved?.missing ?? []) {
        missing++;
        lines.push(line);
    }
    for (const script of buildScripts) {
        const source = byPath.get(script);
        if (source === undefined) {
            missing++;
            lines.push(`MISSING    build script ${relative(crate, script).split(sep).join("/")}  (it can't be read, so its TRUSTED comment can't be checked)`);
        }
        else
            add({ label: `build script ${relative(crate, script).split(sep).join("/")}, which runs before every build and can change what it compiles`, source, line: firstCodeLine(source), item: script, always: true });
    }
    let elsewhere = 0;
    const mine = (site) => site.always === true || files === undefined || files.has(site.source.path) || [...files].some(file => file.endsWith(sep) && site.source.path.startsWith(file));
    // Each trusted item takes a TRUSTED line of its own from the comments above it, the nearest first, and each TRUSTED
    // line is one item's: a line no item takes is stray. Where several trait impls are written at one place (a derive's),
    // each takes the `// TRUSTED(<trait>): …` line that names its trait; a plain one serves an impl written alone.
    const used = new Set();
    const chosen = new Map();
    const ordered = sites.sort((a, b) => a.source.path.localeCompare(b.source.path) || a.line - b.line);
    const implsAt = (site) => new Set(ordered.filter(other => other.source === site.source && other.line === site.line && other.tags !== undefined).map(other => other.item)).size;
    for (const site of ordered) {
        const all = trustedBetween(site.source, site.top, site.line);
        const key = `${site.source.path}\0${site.line}\0${site.item}`;
        if (!chosen.has(key)) {
            const fits = (entry) => {
                const tag = trustedTag(entry);
                if (tag !== undefined)
                    return site.tags?.includes(tag) === true;
                return !(site.tags !== undefined && implsAt(site) > 1);
            };
            const comment = all.filter(entry => !used.has(entry) && fits(entry) && (site.names === undefined || site.names.every(name => mentions(entry.text, name)))).at(-1);
            if (comment !== undefined)
                used.add(comment);
            chosen.set(key, comment);
        }
        const comment = chosen.get(key);
        if (comment !== undefined)
            lines.push(`justified  ${site.label}  ${where(site.source, site.line)}  ${comment.text.trim()}`);
        else if (!mine(site)) {
            elsewhere++;
            lines.push(`note: no TRUSTED comment on ${site.label}  ${where(site.source, site.line)}, in a file this plan doesn't own`);
        }
        else {
            missing++;
            const sharing = new Set(ordered.filter(other => other.source === site.source && other.line === site.line && other.item !== site.item).map(other => other.item)).size;
            const why = site.tags !== undefined && implsAt(site) > 1 ? `${implsAt(site)} trusted impls are written here, and each needs a line of its own naming its trait: // TRUSTED(${site.tags[0]}): <why>`
                : sharing ? `${sharing} other trusted item(s) share this line, and each needs a TRUSTED line of its own: put each on its own line`
                    : site.names !== undefined && all.length ? `the TRUSTED comment above it doesn't name ${site.names.join(" and ")}, what it takes on trust`
                        : all.length ? "the TRUSTED comment above it is another trusted item's, and each needs its own"
                            : "no \"// TRUSTED: <why>\" in the comments directly above it";
            lines.push(`MISSING    ${site.label}  ${where(site.source, site.line)}  (${why})`);
        }
    }
    let stray = 0;
    for (const source of sources) {
        for (const comment of source.comments) {
            if (!comment.lineComment || !trustedComment.test(comment.text.trim()) || used.has(comment) || claimedByAssumptions.has(comment))
                continue;
            if (files !== undefined && !files.has(source.path) && ![...files].some(file => file.endsWith(sep) && source.path.startsWith(file)))
                continue;
            if (!logsRead) {
                lines.push(`UNJUDGED   ${where(source, comment.line)}  "${comment.text.trim()}": a VIR log wasn't read, so what the verifier takes on trust here is unknown`);
                continue;
            }
            stray++;
            lines.push(`STRAY      ${where(source, comment.line)}  "${comment.text.trim()}" sits on nothing the verifier takes on trust`);
        }
    }
    return { lines, missing, stray, elsewhere };
}
return { readSource, blockTop, itemLine, traitImpls, pastAttributes, buildOnlyAttributes, listedBuildOnlyAttributes, buildOnlyModules, listedBuildOnlyModules, linkingAttributes, unmatchedLinking, realPathAsStored, resolveFile, justify };
})();

// expand.ts
const module_backends_verus_expand = (() => {
const { readFile } = node_fs_promises;
const { attributes, closingBracket, maskRust, wordEndingAt } = module_backends_verus_rusttext;
const { rustName } = module_backends_verus_vir;
/**
 * Whether the verifier compiles what the build compiles. The crate is expanded twice with rustc's own
 * `-Zunpretty=expanded`: once as a plain build (`cargo rustc`), and once by Verus itself (`cargo verus verify -- -Zunpretty=expanded`),
 * whose second pass is the crate with Verus's cfgs, its build scripts and macros, and the ghost code erased. rustc does
 * the cfg evaluation, the macro expansion, `#[path]` and `include!`, so no spelling of a cfg, no macro, no file outside a
 * scan and no build script that looks for the verifier can hide a difference. The two must hold the same items, Verus's
 * own attributes aside: what may differ is only what the crate compiles for the verifier alone, its ghost items (spec and
 * proof functions, specs of outside code), the `use` items of the spec module or of vstd, and the spec module itself,
 * which must hold nothing that runs.
 */
/** The attributes Verus writes or reads on an item, which a plain build doesn't have or ignores: `#[verus::…]`, `#[verifier::…]`, `#[verifier(…)]`. */
const verusAttribute = /^#\s*\[\s*(?:verus\s*::|verifier\s*(?:::|\())/;
/**
 * What marks an item as ghost in Verus's expansion: a spec or proof function, by the mark `verus!` writes or the mode
 * attribute Verus also reads (`#[verifier::spec]`, which macros such as a state machine's write), or a spec of outside
 * code.
 */
const ghostMarker = /#\s*\[\s*verus\s*::\s*internal\s*\(\s*(?:spec|proof|external_fn_specification|external_trait_specification|broadcast_forall)\b|#\s*\[\s*verifier\s*::\s*external_(?:type|trait|fn)_specification\b|#\s*\[\s*verifier\s*(?:::\s*(?:spec|proof)\b|\(\s*(?:spec|proof)\b)/;
/** The marker Verus's `#[derive(Structural)]` puts on the const block it writes. */
const structuralWrapper = /#\s*\[\s*verus\s*::\s*internal\s*\(\s*structural_const_wrapper\s*\)\s*\]/;
/** The head of an impl of vstd's `Structural` marker, as that derive writes it. */
const structuralImpl = /^unsafe impl(?:<[^{]*?>)? ?(?:::)?(?:vstd::prelude|verus_builtin)::Structural for\b/;
/** The one function such an impl holds: a check, at compile time, that each field's type is Structural. */
const structuralCheck = /^(?:#\[(?:inline|doc\(hidden\))\] )*fn assert_receiver_is_structural\(&self\) -> \(\) \{(?:let _: [^;{}]*; ?)*\}$/;
/** The body Verus's erased pass leaves a proof or spec function it erases whole: a call to panic, its signature gone. */
const erasedStub = /^\{\s*::core::panicking::panic\("not implemented"\)\s*\}$/;
/**
 * `text` with its comments blanked (`clean`), and also with every attribute of Verus's own blanked, wherever it is
 * (`keyed`): rustc ignores those, and Verus writes some inside bodies (`#[verifier::invariant_block]`), so they are no
 * difference between what the verifier checks and what ships.
 */
function prepare(text, mask) {
    const plain = text.split("");
    for (const comment of mask.comments)
        for (let at = comment.start; at < comment.end; at++)
            if (plain[at] !== "\n")
                plain[at] = " ";
    const clean = plain.join("");
    for (const attribute of attributes(mask.code)) {
        if (!verusAttribute.test(mask.code.slice(attribute.start, attribute.end).replace(/^#\s*!/, "#")))
            continue;
        for (let at = attribute.start; at < attribute.end; at++)
            if (plain[at] !== "\n")
                plain[at] = " ";
    }
    const literal = new Uint8Array(text.length);
    for (const span of mask.literals)
        literal.fill(1, span.start, span.end);
    return { clean, keyed: plain.join(""), literal };
}
/**
 * The text of `ranges` of `prepared.keyed` as an item's key, each literal kept as it is written: spaces collapsed where
 * both pretty printers put them alike (none inside brackets' edges, one elsewhere), a trailing comma before `}` or `]`
 * dropped, and each empty block that stands as a statement dropped, which is what Verus's erased pass leaves of a
 * `proof { … }` block a plain build drops whole.
 */
function keyOf(prepared, ranges) {
    const literals = [];
    const code = ranges.map(([from, to]) => {
        let out = "";
        for (let at = from; at < to;) {
            let end = at;
            const inLiteral = prepared.literal[at] === 1;
            while (end < to && (prepared.literal[end] === 1) === inLiteral)
                end++;
            if (inLiteral) {
                literals.push(prepared.keyed.slice(at, end));
                out += `\u0001${literals.length - 1}\u0001`;
            }
            else
                out += prepared.keyed.slice(at, end);
            at = end;
        }
        return out;
    }).join(" ");
    // A trailing comma before `}` or `]` is optional and printed either way; before `)` it makes a one-element tuple.
    let key = code.replace(/\s+/g, " ").replace(/([({[]) /g, "$1").replace(/ ([)}\]])/g, "$1").replace(/,([}\]])/g, "$1");
    for (let before = ""; before !== key;) {
        before = key;
        key = key.replace(/([{;}]) ?\{\} ?;?/g, "$1");
    }
    return key.trim().replace(/\u0001(\d+)\u0001/g, (_, index) => literals[Number(index)]);
}
/**
 * The items of expanded Rust `text` between `from` and `to`, nested into each `mod name { … }`; inner attributes
 * (`#![…]`) are left out. An impl's items are read as a module's are: its key keeps only the items that aren't ghost,
 * an impl that holds nothing that runs (only type aliases and spec or proof functions) is ghost, and so is an inherent
 * impl left empty, as a plain build leaves one whose functions were all spec or proof.
 */
function expandedItems(text, from = 0, to = text.length, mask = maskRust(text), context = {}) {
    const { code } = mask;
    const prepared = context.prepared ?? prepare(text, mask);
    const { clean, keyed } = prepared;
    context = { ...context, prepared };
    const path = context.path ?? "";
    const items = [];
    let at = from;
    while (at < to) {
        while (at < to && /\s/.test(code[at]))
            at++;
        if (at >= to)
            break;
        const inner = /^#\s*!\s*\[/.exec(code.slice(at, at + 8));
        if (inner) {
            at = closingBracket(code, at + inner[0].length - 1);
            continue;
        }
        // The item's own outer attributes, whose text in `keyed` has Verus's blanked.
        const start = at;
        let ghost = false;
        let structural = false;
        for (;;) {
            while (at < to && /\s/.test(code[at]))
                at++;
            const outer = /^#\s*\[/.exec(code.slice(at, at + 4));
            if (!outer)
                break;
            const end = closingBracket(code, at + outer[0].length - 1);
            const attribute = clean.slice(at, end);
            if (ghostMarker.test(attribute))
                ghost = true;
            if (structuralWrapper.test(attribute))
                structural = true;
            at = end;
        }
        const itemStart = at;
        let depth = 0;
        let end = to;
        let body = -1;
        for (; at < to; at++) {
            const char = code[at];
            if (char === "(" || char === "[" || char === "{") {
                if (char === "{" && depth === 0 && body < 0)
                    body = at;
                depth++;
            }
            else if (char === ")" || char === "]" || char === "}") {
                depth--;
                if (char === "}" && depth === 0) {
                    end = at + 1;
                    let next = end;
                    while (next < to && /\s/.test(code[next]))
                        next++;
                    if (code[next] === ";")
                        end = next + 1;
                    break;
                }
            }
            else if (char === ";" && depth === 0) {
                end = at + 1;
                break;
            }
        }
        at = end;
        // Spaces only where both pretty printers put them alike: none inside brackets' edges, one elsewhere.
        const collapse = (piece) => piece.replace(/\s+/g, " ").replace(/([({[]) /g, "$1").replace(/ ([)}\]])/g, "$1").trim();
        const head = collapse(keyed.slice(itemStart, body < 0 ? end : body));
        const module = /^(?:pub(?:\s*\([^)]*\))?\s+)?mod\s+([A-Za-z_][A-Za-z0-9_]*)$/.exec(head)?.[1];
        if (module !== undefined && body >= 0) {
            items.push({ key: `mod ${module}`, ghost, module, items: expandedItems(text, body + 1, end - 1, mask, { ...context, path: `${path}::${module}` }) });
            continue;
        }
        const container = body >= 0 ? /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:unsafe\s+|auto\s+)*(impl|trait)\b/.exec(head)?.[1] : undefined;
        if (container !== undefined) {
            const members = expandedItems(text, body + 1, end - 1, mask, { ...context, path: `${path}::${container}` });
            const running = members.filter(entry => !entry.ghost && !erasedLeftover(entry.key));
            const nothingRuns = members.length > 0 && members.every(entry => entry.ghost || /^type\b/.test(entry.key) || erasedLeftover(entry.key));
            const inherent = container === "impl" && !/\bfor\b/.test(withoutGenerics(head));
            items.push({ key: `${keyOf(prepared, [[start, body]])} {${running.map(entry => entry.key).join(" ")}}`, ghost: ghost || (container === "impl" && (nothingRuns || (inherent && !running.length))), items: members, head, heading: keyOf(prepared, [[start, body]]) });
            continue;
        }
        // What `#[derive(Structural)]` writes for the verifier alone: a const block of `Structural` impls, a marker vstd
        // reads, each with nothing in it but the check that every field is Structural too.
        if (structural && body >= 0 && /^const _ ?: ?\(\) ?=$/.test(head)) {
            const inner = expandedItems(text, body + 1, closingBracket(code, body) - 1, mask, context);
            if (inner.length > 0 && inner.every(entry => entry.head !== undefined && structuralImpl.test(entry.head) && entry.items.length > 0 && entry.items.every(member => structuralCheck.test(member.key)))) {
                items.push({ key: keyOf(prepared, [[start, end]]), ghost: true });
                continue;
            }
        }
        const name = /^(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|default|extern\s+"[^"]*")\s+)*(?:fn|const)\s+([A-Za-z_][A-Za-z0-9_]*)/.exec(head)?.[1];
        // A function an earlier pass marks ghost, left in the erased pass as a stub with no marker and no signature.
        const stub = name !== undefined && body >= 0 && context.ghostNames?.has(`${path}::${name}`) === true && erasedStub.test(collapse(clean.slice(body, end)));
        items.push({ key: keyOf(prepared, [[start, end]]), ghost: ghost || stub, ...name === undefined ? {} : { name } });
    }
    return items;
}
/** The functions `items` (an earlier pass of Verus's expansion) mark ghost, as `<module path>::<name>`, `::impl::` before a method's name. */
function ghostNames(items, path = "") {
    const names = new Set();
    for (const item of items) {
        if (item.module !== undefined)
            for (const name of ghostNames(item.items, `${path}::${item.module}`))
                names.add(name);
        else if (item.items !== undefined)
            for (const name of ghostNames(item.items, `${path}::${/^(?:pub(?:\s*\([^)]*\))?\s+)?(?:unsafe\s+|auto\s+)*trait\b/.test(item.key) ? "trait" : "impl"}`))
                names.add(name);
        else if (item.ghost && item.name !== undefined)
            names.add(`${path}::${item.name}`);
    }
    return names;
}
/**
 * Verus prints each crate it compiles once for each of its two passes; of the last crate's, the first still carries
 * Verus's markers on everything ghost. (A binary's run compiles its package's library first, which prints its own two.)
 */
function firstPass(output) {
    const starts = [...output.matchAll(/^#!\[feature\(prelude_import\)\]/gm)].map(match => match.index);
    return starts.length > 1 ? output.slice(starts.at(-2), starts.at(-1)) : undefined;
}
/** `text` with every `<…>` it holds left out, nested ones included, read bracket by bracket (`->` and `=>` are no brackets). */
function withoutGenerics(text) {
    let out = "";
    let depth = 0;
    for (let at = 0; at < text.length; at++) {
        const char = text[at];
        if (char === "<")
            depth++;
        else if (char === ">" && text[at - 1] !== "-" && text[at - 1] !== "=")
            depth = Math.max(0, depth - 1);
        else if (depth === 0)
            out += char;
    }
    return out;
}
/** Verus prints the crate once for each pass; the last is the one with the ghost code erased, the code the build compiles. */
function erasedPass(output) {
    const starts = [...output.matchAll(/^#!\[feature\(prelude_import\)\]/gm)].map(match => match.index);
    if (!starts.length)
        return undefined;
    const last = output.slice(starts.at(-1));
    return /::vstd::prelude::(?:requires|ensures)\(/.test(last) ? undefined : last;
}
/** What erasing a ghost item leaves behind in Verus's expansion: an empty `const _`, which does nothing. */
function erasedLeftover(key) {
    return /^const _ ?: ?\( ?\) ?= ?\( ?\) ?;$/.test(key);
}
/** An item's key without the `#[allow(…)]` lint attributes it starts with, which change nothing it compiles to. */
const withoutLints = (key) => key.replace(/^(?:#\[allow\([^()\]]*\)\] ?)+/, "");
/** Whether a use tree renames anything with `as`. */
const renames = (tree) => /(?:^|[^A-Za-z0-9_])as(?:$|[^A-Za-z0-9_])/.test(tree.replace(/::|[{},]/g, " "));
/** The paths a use tree, spaces removed, names: `a::{b,c::d}` is `a::b` and `a::c::d`; undefined for a glob or a rename. */
function useTreePaths(tree) {
    if (tree.includes("*") || renames(tree))
        return undefined;
    const paths = [];
    const read = (prefix, at) => {
        let segment = "";
        for (; at < tree.length; at++) {
            const char = tree[at];
            if (char === "{") {
                const base = `${prefix}${segment}`.replace(/::$/, "");
                at = read(base ? `${base}::` : "", at + 1);
                segment = "";
                continue;
            }
            if (char === "," || char === "}") {
                if (segment)
                    paths.push(segment === "self" ? prefix.replace(/::$/, "") : `${prefix}${segment}`);
                segment = "";
                if (char === "}")
                    return at;
                continue;
            }
            segment += char;
        }
        if (segment)
            paths.push(`${prefix}${segment}`);
        return at;
    };
    read("", 0);
    return paths;
}
/**
 * Where an imported path written in the module `module` (`backend::handlers`, as Rust names it) can lead, as a full path:
 * from the crate root (`crate::`), from the module or a module above it (`self::`, `super::`), or from a crate it
 * depends on, or a module the import's first segment names in `module`.
 */
function fullPaths(path, module, crate) {
    const segments = path.split("::");
    if (segments[0] === "")
        return [rustName(segments.slice(1).join("::"))];
    if (segments[0] === "crate")
        return [rustName([crate, ...segments.slice(1)].join("::"))];
    let base = module.split("::");
    let at = 0;
    if (segments[0] === "self")
        at = 1;
    else if (segments[0] === "super") {
        while (segments[at] === "super") {
            base = base.slice(0, -1);
            at++;
        }
    }
    else
        return [rustName([...base, ...segments].join("::")), rustName(segments.join("::"))];
    return [rustName([...base, ...segments.slice(at)].join("::"))];
}
/**
 * A `use` the verifier alone may see: `use ::vstd::prelude::*;`, written with its leading `::`, which only a crate can
 * answer (a bare `vstd` is any name the module has first, `use crate::evil as vstd;` among them, and on edition 2015
 * `::vstd` is the crate root's), when `::vstd` is vstd itself (`trusted`), one whose path starts at the crate's spec module,
 * `crate::verus_specs::…`, and, with `scope`, one that renames nothing, holds no glob, and whose every name is, by its
 * full path in Verus's log, a spec or proof function, or a trait whose every method is one, and at which a plain build
 * finds nothing (see GhostScope): ghost code, which the build erases and code that runs can't call, so it can't stand in
 * for something the build calls. Anything else (a type, a trait with a method that runs, a function that runs, a glob,
 * an `as`, a ghost item's path that also holds something the build compiles) could bring in, under a name the build
 * gives to something else, an item that runs.
 */
const ghostUse = (key, module, scope) => {
    const use = /^(?:pub(?:\s*\([^)]*\))?\s+)?use\s+([^]*);$/.exec(withoutLints(key))?.[1];
    if (use === undefined)
        return false;
    const tree = use.trim().replace(/\s*(::|[{},])\s*/g, "$1");
    if (tree === "::vstd::prelude::*" && scope?.edition !== "2015") {
        scope?.externs?.add("vstd");
        return scope?.trusted?.has("vstd") === true;
    }
    if (renames(tree))
        return false;
    if (/^crate::verus_specs(?:::|$)/.test(tree))
        return true;
    const paths = useTreePaths(tree);
    if (paths === undefined || scope === undefined || module === undefined)
        return false;
    return paths.length > 0 && paths.every(path => {
        const candidates = fullPaths(path, module, scope.crate);
        if (!candidates.some(full => scope.ghost.has(full)))
            return false;
        for (const full of candidates)
            scope.imported?.add(full);
        return scope.resolving !== undefined && !candidates.some(full => scope.resolving.has(full));
    });
};
/** Why a `use` only the verifier compiles isn't one it may have alone, for the line that reports it. */
function useReason(key, module, scope) {
    const tree = /^(?:pub(?:\s*\([^)]*\))?\s+)?use\s+([^]*);$/.exec(withoutLints(key))?.[1]?.trim().replace(/\s*(::|[{},])\s*/g, "$1");
    if (tree === undefined)
        return "";
    if (renames(tree))
        return "; a verifier-only use renames nothing";
    if (/^(?:::)?vstd::prelude::\*$/.test(tree)) {
        if (scope?.edition === "2015")
            return "; on edition 2015 `::vstd` is the crate root's, so import vstd's prelude for the build too";
        if (tree.startsWith("::"))
            return scope === undefined ? "; Verus's log couldn't be read, so what `::vstd` binds here wasn't checked: import its prelude for the build too" : "; `::vstd` here isn't the crates.io vstd the installed `cargo verus new` writes, as the line on what `::vstd` binds says, so import its prelude for the build too";
        return "; write it `use ::vstd::prelude::*;`, with its leading `::`, which only a crate answers: a bare `vstd` is any name the module has first";
    }
    const paths = useTreePaths(tree);
    if (paths === undefined)
        return "; a verifier-only use has no glob but `::vstd::prelude::*` and the spec module's";
    if (scope === undefined || module === undefined)
        return "; Verus's log, which says what is ghost, couldn't be read";
    const others = paths.filter(path => !fullPaths(path, module, scope.crate).some(full => scope.ghost.has(full)));
    if (others.length)
        return `; ${others.join(", ")} ${others.length === 1 ? "isn't a spec or proof function, or a trait of only those," : "aren't spec or proof functions, or traits of only those,"} at a path where Verus's log holds nothing else, so import ${others.length === 1 ? "it" : "them"} for the build too, or name ${others.length === 1 ? "it" : "them"} by full path in ghost code`;
    const built = paths.filter(path => scope.resolving === undefined || fullPaths(path, module, scope.crate).some(full => scope.resolving.has(full)));
    if (scope.resolving === undefined)
        return "; whether a plain build finds something at its path wasn't checked, so it may bring in, for the verifier alone, an item the build has there";
    const unbound = [...new Set(built.flatMap(path => fullPaths(path, module, scope.crate)).map(full => full.split("::")[0]).filter(first => first !== scope.crate && scope.externs?.has(first) && !scope.trusted?.has(first)))];
    return `; a plain build finds something at ${built.join(", ")} too (a function, type, trait, type alias, const, module or macro), which a use brings in with the ghost item, for the verifier alone${unbound.length ? ` (${unbound.map(name => `\`::${name}\``).join(", ")} isn't exactly the crate Verus's log names ${unbound.join(", ")}, as the line on what it binds says, so a trait there must have nothing at all at its path)` : ""}: name the ghost item by full path in ghost code`;
}
/** A `use` inside the spec module that makes something visible outside it: `pub use`, `pub(crate) use` and the like. */
const reExport = (key) => /^pub\b(?:\s*\([^)]*\))?\s*use\b/.test(key);
/**
 * What in the spec module (or a module inside it) isn't ghost, as lines to print: anything that runs, and any `pub use`,
 * which would let code outside reach, under the spec module's name, an item the build compiles elsewhere.
 */
function specModuleProblems(items, path, scope) {
    const out = [];
    for (const inner of items) {
        if (inner.module !== undefined)
            out.push(...specModuleProblems(inner.items, `${path}::${inner.module}`, scope));
        else if (reExport(inner.key) && !ghostUse(inner.key.replace(/^pub\b(?:\s*\([^)]*\))?\s*/, ""), undefined, scope))
            out.push(`RE-EXPORT FROM THE SPEC MODULE ${path}: ${short(inner.key)}  (a pub use there lets verifier-only code reach something the build compiles elsewhere under the spec module's name)`);
        else if (!inner.ghost && !erasedLeftover(inner.key) && !/^use\b/.test(inner.key))
            out.push(`RUNS IN THE SPEC MODULE ${path}: ${short(inner.key)}  (the spec module is compiled only for the verifier, so nothing in it may run: only specs and lemmas)`);
    }
    return out;
}
const short = (key) => key.length > 140 ? `${key.slice(0, 140)}…` : key;
/**
 * What differs between a plain build's expansion and the verifier's, as lines to print: each item the build compiles
 * and the verifier doesn't, each item only the verifier compiles that isn't ghost, a ghost `use` or the spec module, and
 * anything in the spec module that runs.
 */
function expansionDifferences(plain, verifier, path = "crate", top = true, scope, module = scope?.crate, buildOnly) {
    if (top && buildOnly !== undefined)
        buildOnly = { ...buildOnly, modules: new Map(buildOnly.modules), uses: allUses(plain) };
    const out = [];
    const left = new Map();
    for (const item of plain)
        if (item.module === undefined && item.heading === undefined)
            left.set(item.key, (left.get(item.key) ?? 0) + 1);
    const plainModules = new Map(plain.filter(item => item.module !== undefined).map(item => [item.module, item]));
    // Impls and traits are paired by their heads, in order, and compared member by member.
    const plainContainers = plain.filter(item => item.heading !== undefined);
    for (const item of verifier) {
        if (item.heading !== undefined) {
            const at = plainContainers.findIndex(other => other.heading === item.heading);
            if (at === -1) {
                if (!item.ghost)
                    out.push(`COMPILED ONLY FOR THE VERIFIER ${path}: ${short(item.key)}  (the build compiles something else here, so what the verifier checks isn't what ships)`);
                continue;
            }
            const [other] = plainContainers.splice(at, 1);
            out.push(...memberDifferences(other.items, item.items, `${path}: ${short(item.heading)}`));
            continue;
        }
        if (item.module !== undefined) {
            const other = plainModules.get(item.module);
            plainModules.delete(item.module);
            if (other)
                out.push(...expansionDifferences(other.items, item.items, `${path}::${item.module}`, false, scope, module === undefined ? undefined : `${module}::${item.module}`, buildOnly));
            else if (top && item.module === "verus_specs")
                out.push(...specModuleProblems(item.items, `${path}::verus_specs`, scope));
            else
                out.push(`COMPILED ONLY FOR THE VERIFIER ${path}: mod ${item.module}  (the build never compiles it, so what the verifier checks there isn't what ships)`);
            continue;
        }
        const count = left.get(item.key) ?? 0;
        if (count > 0)
            left.set(item.key, count - 1);
        else if (!item.ghost && !ghostUse(item.key, module, scope) && !erasedLeftover(item.key))
            out.push(`COMPILED ONLY FOR THE VERIFIER ${path}: ${short(item.key)}  (the build compiles something else here, so what the verifier checks isn't what ships${/^(?:pub(?:\s*\([^)]*\))?\s+)?use\b/.test(withoutLints(item.key)) ? useReason(item.key, module, scope) : ""})`);
    }
    for (const [key, count] of left)
        for (let index = 0; index < count; index++)
            out.push(`COMPILED OUT UNDER THE VERIFIER ${path}: ${short(key)}  (the build ships it and no proof sees it)`);
    for (const other of plainContainers)
        out.push(`COMPILED OUT UNDER THE VERIFIER ${path}: ${short(other.key)}  (the build ships it and no proof sees it)`);
    for (const [name, other] of plainModules) {
        const listed = buildOnly?.modules.get(name) ?? 0;
        if (listed > 0) {
            buildOnly.modules.set(name, listed - 1);
            out.push(...buildOnlyProblems(name, other, verifier, path, buildOnly.uses));
        }
        else
            out.push(`COMPILED OUT UNDER THE VERIFIER ${path}: mod ${name}  (the build ships it and no proof sees it)`);
    }
    return out;
}
/** Every `use` item of `items`, however deep their modules go. */
function allUses(items) {
    return items.flatMap(item => item.module !== undefined ? allUses(item.items) : /^(?:pub(?:\([^)]*\))? )?use\b/.test(withoutAttributes(item.key)) ? [withoutAttributes(item.key)] : []);
}
/** An item's key without the outer attributes it starts with. */
function withoutAttributes(key) {
    let text = key;
    while (text.startsWith("#[")) {
        let depth = 0;
        let quoted = false;
        let at = 1;
        for (; at < text.length; at++) {
            const char = text[at];
            if (quoted) {
                if (char === "\\")
                    at++;
                else if (char === "\"")
                    quoted = false;
            }
            else if (char === "\"")
                quoted = true;
            else if (char === "[")
                depth++;
            else if (char === "]" && --depth === 0)
                break;
        }
        text = text.slice(at + 1).trimStart();
    }
    return text;
}
/** The name an item binds in its module: a module's, a function's, a type's, a trait's, a const's, a static's, a macro's, or the last name a `use` brings in. */
function boundNames(item) {
    if (item.module !== undefined)
        return [item.module];
    const text = withoutAttributes(item.key);
    const named = /^(?:pub(?:\([^)]*\))? )?(?:(?:const|async|unsafe|default|auto|extern "[^"]*") )*(?:fn|struct|enum|union|trait|type|const|static|mod|macro_rules!) ?(?:mut )?([A-Za-z_][A-Za-z0-9_]*)/.exec(text)?.[1];
    if (named !== undefined)
        return [named];
    const use = /^(?:pub(?:\([^)]*\))? )?use ([^]*);$/.exec(text)?.[1];
    if (use === undefined)
        return [];
    return [...use.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*(?=[,}]|$)/g)].map(match => match[1]).filter(name => name !== "self");
}
/** The stretches of masked Rust `code` that are `macro_rules!` definitions, whose tokens are a pattern, not items. */
function macroDefinitions(code) {
    return [...code.matchAll(/\bmacro_rules\s*!\s*[A-Za-z_][A-Za-z0-9_]*\s*[{([]/g)].map(match => ({ start: match.index, end: closingBracket(code, match.index + match[0].length - 1) }));
}
const itemKeywords = new Set(["fn", "struct", "enum", "union", "trait", "impl", "mod", "static", "type", "const"]);
const itemQualifiers = new Set(["const", "async", "unsafe", "default", "extern", "auto"]);
/**
 * Where each item of masked Rust `code` starts that sits at an item's place (the start, or after a `;`, a brace or an
 * attribute's `]`): a `fn`, `struct`, `enum`, `union`, `trait`, `impl`, `mod`, `static`, `type` or `const`, after its
 * visibility and qualifiers, and a macro call (but `verus!`'s), read in one pass token by token, so the time it takes
 * grows with the code's length alone. Literals and comments are spaces in masked code, so `extern "C"` reads as
 * `extern`.
 */
function itemHeads(code) {
    const heads = [];
    const length = code.length;
    const word = (at) => {
        let end = at;
        while (end < length && /[A-Za-z0-9_]/.test(code[end]))
            end++;
        return code.slice(at, end);
    };
    const space = (at) => {
        while (at < length && /\s/.test(code[at]))
            at++;
        return at;
    };
    let last = "";
    for (let at = 0; at < length;) {
        const char = code[at];
        if (/\s/.test(char)) {
            at++;
            continue;
        }
        if (!/[A-Za-z_]/.test(char)) {
            last = char;
            at++;
            continue;
        }
        const start = at;
        let token = word(at);
        let next = at + token.length;
        if (last === "" || ";{}]".includes(last)) {
            // The head: `pub`, `pub(…)`, the qualifiers, then the item's keyword or a macro's path and `!`.
            let read = start;
            let current = token;
            if (current === "pub") {
                read = space(read + 3);
                if (code[read] === "(") {
                    const close = code.indexOf(")", read);
                    read = close < 0 ? length : space(close + 1);
                }
                current = word(read);
            }
            while (itemQualifiers.has(current)) {
                const after = space(read + current.length);
                const following = word(after);
                if (current === "const" && !itemQualifiers.has(following) && !itemKeywords.has(following))
                    break;
                read = after;
                current = following;
            }
            if (itemKeywords.has(current))
                heads.push(start);
            else if (current === token && current !== "" && current !== "verus") {
                // A macro call: a path of identifiers joined by `::`, then `!`.
                let after = read + current.length;
                while (code.startsWith("::", after) && /[A-Za-z_]/.test(code[after + 2] ?? ""))
                    after += 2 + word(after + 2).length;
                if (code[space(after)] === "!")
                    heads.push(start);
            }
            next = Math.max(next, read + current.length);
            token = current;
        }
        last = code[next - 1] ?? "";
        at = next;
    }
    return heads;
}
/**
 * How many functions masked Rust `code` holds directly between offsets `open` (a body's `{`) and `close` (its `}`): an
 * impl's or a trait's own `fn` items, never one in a function's body. One pass over the body.
 */
function functionCount(code, open, close) {
    const body = code.slice(open + 1, close);
    const heads = itemHeads(body);
    let count = 0;
    let depth = 0;
    let next = 0;
    for (let at = 0; at < body.length && next < heads.length; at++) {
        while (next < heads.length && heads[next] === at) {
            if (depth === 0) {
                // Past the visibility and qualifiers to the item's keyword.
                let read = at;
                for (;;) {
                    while (/\s/.test(body[read] ?? ""))
                        read++;
                    if (body[read] === "(") {
                        read = body.indexOf(")", read) + 1 || body.length;
                        continue;
                    }
                    let end = read;
                    while (/[A-Za-z0-9_]/.test(body[end] ?? ""))
                        end++;
                    const word = body.slice(read, end);
                    if (word === "fn")
                        count++;
                    if (!["pub", "const", "async", "unsafe", "default", "extern"].includes(word) || end === read)
                        break;
                    read = end;
                }
            }
            next++;
        }
        if (body[at] === "{" || body[at] === "(" || body[at] === "[")
            depth++;
        else if (body[at] === "}" || body[at] === ")" || body[at] === "]")
            depth--;
    }
    return count;
}
/**
 * Where each of `positions` of masked Rust `code` sits: the modules around it, outermost first, and whether it sits
 * directly in a module (or at the top) rather than in a block (a function's body, a const block, an impl's or a trait's
 * body, or any module inside one). A module written in a block is part of the block, and `macro_rules!` definitions
 * hold no modules.
 */
function placesOf(code, positions) {
    const macros = macroDefinitions(code);
    const mods = [...code.matchAll(/\bmod\s+([A-Za-z_][A-Za-z0-9_]*)\s*\{/g)].filter(match => !macros.some(macro => macro.start <= match.index && match.index < macro.end)).map(match => ({ name: match[1], at: match.index, open: match.index + match[0].length - 1 }));
    // The innermost open brace around each module and each position, read in one pass. A `verus! { … }` call's braces
    // hold items as its module does, so they enclose nothing.
    const transparent = new Set([...code.matchAll(/(?<![A-Za-z0-9_:])verus\s*!\s*\{/g)].map(match => match.index + match[0].length - 1));
    const enclosing = new Map();
    const wanted = [...new Set([...mods.map(mod => mod.at), ...positions])].sort((a, b) => a - b);
    const stack = [];
    let next = 0;
    for (let at = 0; at <= code.length && next < wanted.length; at++) {
        while (next < wanted.length && wanted[next] === at) {
            let inner;
            for (let index = stack.length - 1; index >= 0 && inner === undefined; index--)
                if (!transparent.has(stack[index]))
                    inner = stack[index];
            enclosing.set(wanted[next++], inner);
        }
        if (code[at] === "{")
            stack.push(at);
        else if (code[at] === "}")
            stack.pop();
    }
    const moduleBraces = new Map();
    for (const mod of mods) {
        const around = enclosing.get(mod.at);
        if (around === undefined || moduleBraces.has(around))
            moduleBraces.set(mod.open, mod);
    }
    const modulesAround = (open) => {
        const names = [];
        for (let brace = open; brace !== undefined && moduleBraces.has(brace);) {
            const mod = moduleBraces.get(brace);
            names.unshift(mod.name);
            brace = enclosing.get(mod.at);
        }
        return names;
    };
    return new Map(positions.map(at => {
        const around = enclosing.get(at);
        return [at, { modules: modulesAround(around), direct: around === undefined || moduleBraces.has(around), enclosing: around ?? -1 }];
    }));
}
/**
 * Every impl of Rust `text` (a build's expansion), wherever it is written: in a module, or in a function's body or a
 * const block, where an impl applies all the same. An `impl` counts where an item may start: at the start, after a `;`,
 * a brace or an attribute's `]`, with `unsafe` or `default` before it. The impls of a `macro_rules!` definition are a
 * pattern, and are left out. Only a module that is itself directly in a module counts as one: a module written in a
 * block is part of the block.
 */
function implsIn(text, mask = maskRust(text)) {
    const { code } = mask;
    const macros = macroDefinitions(code);
    const outsideMacros = (at) => !macros.some(macro => macro.start <= at && at < macro.end);
    const previous = (at) => {
        let back = at - 1;
        while (back >= 0 && /\s/.test(code[back]))
            back--;
        return back;
    };
    const candidates = [];
    for (const match of code.matchAll(/\bimpl\b/g)) {
        if (!outsideMacros(match.index))
            continue;
        let start = match.index;
        let back = previous(start);
        for (;;) {
            const word = wordEndingAt(code, back);
            if (word !== "unsafe" && word !== "default")
                break;
            start = back + 1 - word.length;
            back = previous(start);
        }
        if (back < 0 || ";{}]".includes(code[back]))
            candidates.push({ start, keyword: match.index });
    }
    const places = placesOf(code, candidates.map(found => found.start));
    return candidates.map(({ start, keyword }) => {
        let at = keyword + 4;
        while (/\s/.test(code[at] ?? ""))
            at++;
        if (code[at] === "<") {
            let depth = 0;
            for (; at < code.length; at++) {
                if (code[at] === "<")
                    depth++;
                else if (code[at] === ">" && code[at - 1] !== "-" && code[at - 1] !== "=" && --depth === 0) {
                    at++;
                    break;
                }
            }
        }
        let open = at;
        while (open < code.length && code[open] !== "{" && code[open] !== ";")
            open++;
        const place = places.get(start);
        let boundary = start;
        while (boundary > 0 && !";{}".includes(code[boundary - 1]))
            boundary--;
        const close = code[open] === "{" ? closingBracket(code, open) : Math.min(open + 1, code.length);
        return {
            at: start,
            end: close,
            modules: place.modules,
            direct: place.direct,
            enclosing: place.enclosing,
            head: code.slice(start, open).replace(/\s+/g, " ").trim(),
            body: code[open] === "{" ? code.slice(open, close) : "",
            bodyAt: code[open] === "{" ? open : -1,
            attributes: text.slice(boundary, start),
        };
    });
}
/**
 * The trait an impl's head names as written, with its type arguments, spaces, a leading `::` and a negative impl's `!`
 * left out (`core::clone::Clone`, `From<sqlx::Error>`), or none for an inherent impl.
 */
function implTraitWritten(head) {
    return implParts(head)?.trait;
}
/** The type an impl's head names it for as written, its `where` clause and spaces left out (`Box<P>`, `crate::P`). */
function implSelfWritten(head) {
    return implParts(head)?.self;
}
function implParts(head) {
    let at = /^(?:(?:default|unsafe)\s+)*impl\s*/.exec(head)?.[0].length;
    if (at === undefined)
        return undefined;
    if (head[at] === "<") {
        let depth = 0;
        for (; at < head.length; at++) {
            if (head[at] === "<")
                depth++;
            else if (head[at] === ">" && head[at - 1] !== "-" && head[at - 1] !== "=" && --depth === 0) {
                at++;
                break;
            }
        }
    }
    const rest = head.slice(at);
    let depth = 0;
    for (let index = 0; index < rest.length; index++) {
        if ("<([".includes(rest[index]))
            depth++;
        else if (">)]".includes(rest[index]) && rest[index - 1] !== "-" && rest[index - 1] !== "=")
            depth--;
        else if (depth === 0 && rest.startsWith(" for ", index)) {
            const self = rest.slice(index + 5);
            const where = self.indexOf(" where ");
            return { trait: rest.slice(0, index).replace(/\s+/g, "").replace(/^!/, "").replace(/^::/, ""), self: (where < 0 ? self : self.slice(0, where)).replace(/\s+/g, "") };
        }
    }
    return undefined;
}
/** The trait an impl's head names, as written (its last path segment, a negative impl's `!` left out), and the type it is for, or none for an inherent impl. */
function implTrait(head) {
    const plain = withoutGenerics(head);
    const where = plain.indexOf(" where ");
    const parts = /^((?:default )?unsafe )?(?:default )?impl ?(.*?) for (.*)$/.exec(where < 0 ? plain : plain.slice(0, where));
    return parts ? { unsafe: parts[1] !== undefined, trait: parts[2].replace(/^!/, "").trim().split("::").at(-1).trim(), self: parts[3].trim() } : undefined;
}
/** The attributes that make an item reachable from outside Rust's names: linked by symbol, or installed by the runtime. */
const linkingAttribute = /#\[(?:unsafe\()?(?:no_mangle|export_name|link_section|global_allocator|panic_handler|used)\b/;
/** Every key of `items`, however deep their modules go. */
const allKeys = (items) => items.flatMap(item => item.module !== undefined ? [`mod ${item.module}`, ...allKeys(item.items)] : [item.key]);
/**
 * Why the build-only module `name` at `path`, as the build compiles it (`module`), isn't code verified code can't reach,
 * as lines to print, or none: it must not take the place of an item the verifier compiles under its name (`siblings`),
 * implement any trait, carry an attribute that links or installs an item by other means than its name, or be
 * glob-imported or renamed by a `use` (`uses`) into a module other code lives in.
 */
function buildOnlyProblems(name, module, siblings, path, uses) {
    const out = [];
    const where = `BUILD-ONLY MODULE ${path}::${name}`;
    const why = "(verified code can't reach a module only the build compiles only as long as it stays out of every name and trait verified code uses)";
    if (siblings.some(item => boundNames(item).includes(name)))
        out.push(`${where}: the verifier compiles another item named ${name} in its place  ${why}`);
    // No trait impl at all, wherever in the module it is written (a function's body or a derive's const block included):
    // an impl reaches past the module through its trait, on any type, and verified code may rely on that trait's
    // contract or run the impl (a Drop) without naming the module.
    const heads = new Set(allKeys(module.items).flatMap(key => implsIn(key)).filter(impl => implTrait(impl.head) !== undefined).map(impl => impl.head));
    for (const head of heads)
        out.push(`${where}: ${short(head)} implements a trait, which reaches past the module  ${why}`);
    const linking = allKeys(module.items).find(key => linkingAttribute.test(key));
    if (linking !== undefined)
        out.push(`${where}: ${short(linking)} carries an attribute that links or installs it outside Rust's names  ${why}`);
    for (const use of uses) {
        if (new RegExp(`(?<![A-Za-z0-9_])${name}::\\*|(?<![A-Za-z0-9_])${name} as (?![A-Za-z0-9_]*::)`).test(use))
            out.push(`${where}: ${short(use)} glob-imports or renames it  ${why}`);
    }
    return out;
}
/**
 * What differs between the members of one impl or trait as a plain build and as the verifier compile it: a member only
 * the verifier has must be ghost, and every member the build has must be the verifier's too, ghost or not (a macro
 * may write a stub the build compiles and Verus reads as a spec, which verified code can't call).
 */
function memberDifferences(plain, verifier, where) {
    const out = [];
    const left = new Map();
    for (const member of plain)
        if (!erasedLeftover(member.key))
            left.set(member.key, (left.get(member.key) ?? 0) + 1);
    for (const member of verifier) {
        const count = left.get(member.key) ?? 0;
        if (count > 0)
            left.set(member.key, count - 1);
        else if (!member.ghost && !erasedLeftover(member.key))
            out.push(`COMPILED ONLY FOR THE VERIFIER ${where} { ${short(member.key)} }  (the build compiles something else here, so what the verifier checks isn't what ships)`);
    }
    for (const [key, count] of left)
        for (let index = 0; index < count; index++)
            out.push(`COMPILED OUT UNDER THE VERIFIER ${where} { ${short(key)} }  (the build ships it and no proof sees it)`);
    return out;
}
/** What a build script says that would let it tell a verifier run from a build: the variables cargo-verus sets, or Verus's cfgs. */
const lookingForVerus = /\bRUSTC_WRAPPER\b|__VERUS|\bVERUS_|CARGO_CFG_VERUS|verus/i;
/** Why the build script at `path` is refused, or nothing when it doesn't look for the verifier. */
async function buildScriptProblem(path) {
    const text = await readFile(path, "utf8").catch(() => undefined);
    if (text === undefined)
        return undefined;
    const match = lookingForVerus.exec(maskRust(text).code.replace(/\s+/g, " ") + text.replace(/\s+/g, " "));
    return match ? `BUILD SCRIPT ${path} mentions \`${match[0]}\`: a build script that can tell a verifier run from a build can hand the verifier other cfgs or code than what ships` : undefined;
}
return { expandedItems, ghostNames, firstPass, withoutGenerics, erasedPass, useTreePaths, expansionDifferences, macroDefinitions, itemHeads, functionCount, placesOf, implsIn, implTraitWritten, implSelfWritten, implTrait, buildScriptProblem };
})();

// verus-run.ts
const module_readers_verus_run = (() => {
/** The records cargo's `--message-format=json` writes that say nothing a refutation reads. */
const quietReasons = new Set(["compiler-artifact", "build-script-executed", "build-finished"]);
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isCount = (value) => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isPlace = (value) => typeof value === "number" && Number.isInteger(value) && value >= 1;
/** A cargo compiler-message's diagnostic, or undefined when it doesn't hold what one holds. */
function diagnosticOf(record) {
    const target = record.target;
    const message = record.message;
    if (typeof record.package_id !== "string")
        return undefined;
    if (!isObject(target) || typeof target.name !== "string" || !Array.isArray(target.kind) || !target.kind.every(kind => typeof kind === "string"))
        return undefined;
    if (!isObject(message) || typeof message.level !== "string" || typeof message.message !== "string" || !Array.isArray(message.spans))
        return undefined;
    const spans = [];
    for (const span of message.spans) {
        if (!isObject(span) || typeof span.file_name !== "string" || typeof span.is_primary !== "boolean")
            return undefined;
        if (!isPlace(span.line_start) || !isPlace(span.column_start) || !isPlace(span.line_end) || !isPlace(span.column_end))
            return undefined;
        spans.push({ file: span.file_name, lineStart: span.line_start, columnStart: span.column_start, lineEnd: span.line_end, columnEnd: span.column_end, primary: span.is_primary });
    }
    return { packageId: record.package_id, target: { name: target.name, kind: target.kind }, level: message.level, message: message.message, spans };
}
/** A Verus `--output-json` document, or undefined when it doesn't hold what one holds. */
function documentOf(value) {
    if (!isObject(value) || !isObject(value["func-details"]) || !isObject(value["verification-results"]))
        return undefined;
    const results = value["verification-results"];
    if (!isCount(results.verified) || !isCount(results.errors) || typeof results["encountered-vir-error"] !== "boolean")
        return undefined;
    return { functions: Object.keys(value["func-details"]), verified: results.verified, errors: results.errors, virError: results["encountered-vir-error"] };
}
/**
 * The standard output of `cargo verus verify --message-format=json -- --output-json`, read whole. It holds these lines,
 * as the pinned cargo and Verus write them:
 * - One JSON line per cargo record (`{"reason": …}`). A `compiler-message` gives a diagnostic with its package, target,
 *   level and spans. A compiler-artifact, build-script-executed or build-finished record says nothing a refutation reads.
 * - Verus's JSON document for each crate it was given `--output-json` for, over many lines from a line `{` to a line `}`.
 * - Verus's plain `verification results:: N verified, M errors` line for a crate it wasn't given that flag for, such as
 *   vstd, and blank lines.
 * Every other line, a record of another reason, and a record or document that doesn't hold what it must, is unread,
 * named in the words the caller prints.
 */
function readVerusRun(stdout) {
    const diagnostics = [];
    const documents = [];
    const unread = [];
    const lines = stdout.split(/\r?\n/);
    for (let at = 0; at < lines.length; at++) {
        const line = lines[at];
        if (!line.trim() || /^verification results:: \d+ verified, \d+ errors?$/.test(line.trim()))
            continue;
        if (line === "{") {
            const end = lines.indexOf("}", at);
            if (end < 0) {
                unread.push("a Verus document that never ends");
                break;
            }
            let parsed;
            try {
                parsed = JSON.parse(lines.slice(at, end + 1).join("\n"));
            }
            catch {
                parsed = undefined;
            }
            const document = documentOf(parsed);
            if (document === undefined)
                unread.push(`a Verus document that isn't one, at line ${at + 1}`);
            else
                documents.push(document);
            at = end;
            continue;
        }
        let record;
        try {
            record = line.startsWith("{") ? JSON.parse(line) : undefined;
        }
        catch {
            record = undefined;
        }
        if (!isObject(record) || typeof record.reason !== "string") {
            unread.push(`"${line.length > 200 ? `${line.slice(0, 200)}…` : line}"`);
            continue;
        }
        if (quietReasons.has(record.reason))
            continue;
        if (record.reason !== "compiler-message") {
            unread.push(`a cargo record of reason "${record.reason}"`);
            continue;
        }
        const diagnostic = diagnosticOf(record);
        if (diagnostic === undefined)
            unread.push(`a compiler-message that isn't one, at line ${at + 1}`);
        else
            diagnostics.push(diagnostic);
    }
    return { records: { diagnostics, documents }, unread };
}
return { readVerusRun };
})();

// account.ts
const module_backends_verus_account = (() => {
const { spawn } = node_child_process;
const { createHash, randomBytes } = node_crypto;
const { accessSync, constants, existsSync, lstatSync, readdirSync, readlinkSync, statSync } = node_fs;
const { cp, mkdtemp, readdir, readFile, rm, stat, writeFile } = node_fs_promises;
const { homedir, tmpdir } = node_os;
const { basename, delimiter, dirname, isAbsolute, join, relative, resolve, sep } = node_path;
const { asciiStandIns, fromStandIns, toStandIns } = module_backends_verus_ascii;
const { hostPlatform, patternsOf, platformsText, systemLine } = module_backends_verus_system;
const { findUnzipLines, unzipLine } = module_backends_verus_unzip;
const { aroundIndex, deriveEntries, derivingExpansion, readHygiene, recordFreeTokens, unmarkedOffset } = module_backends_verus_derives;
const { buildScriptProblem, erasedPass, expandedItems, expansionDifferences, firstPass, functionCount, ghostNames, implSelfWritten, implsIn, implTrait, implTraitWritten, itemHeads, macroDefinitions, placesOf, withoutGenerics } = module_backends_verus_expand;
const { justify, listedBuildOnlyAttributes, listedBuildOnlyModules, pastAttributes, readSource, realPathAsStored, resolveFile, traitImpls, unmatchedLinking } = module_backends_verus_justify;
const { attributes, closingBracket, lineOf, maskRust, wordEndingAt } = module_backends_verus_rusttext;
const { readVerusRun } = module_readers_verus_run;
const { compareTrust, describeTrustItems, trustItems, trustMatches } = module_backends_verus_trust;
const { eachVirForm, fieldsOf, friendlyName, ghostPaths, ghostTraitPaths, isVstdPath, lastRustSegment, parentPath, pathText, printNode, readImplNames, readVirLog, rustName, VirLogError } = module_backends_verus_vir;
/**
 * Verus's trust account of a crate compared with the plan's list of trusted pieces, as `pdd-kit tool verus trust` prints
 * it and as `node .github/pdd-kit/trust-gate.mjs verus`, the trust gate a project commits, runs it in CI. Both run this code: the
 * script is this module and the modules it imports, as JavaScript, so it runs with Node.js and Verus alone and decides
 * exactly as the tool does. Everything here uses Node's own modules only.
 *
 * The trust boundary: the repository's committed files and the caller's environment are untrusted; programs installed
 * under the system's and the Rust toolchain's folders are trusted; a machine whose installed programs an attacker can
 * change is out of scope. So every command the account runs gets only what it needs, never the caller's environment (see
 * accountRunner), and what the caller's environment or a committed file would hand the build that ships fails the account
 * (see buildEnvironment, buildConfigProblems). For the programs the build runs, that is one invariant: for each program
 * P it runs by name (toolchainProgram), every file any program that starts P by its name could take, both its folder and
 * itself, each where it really is with links followed, lies in the trusted folders (trustedFolders: where the real
 * toolchain resolves) and in none of the untrusted ones (the project, its repository, the temporary folder), or the
 * account fails naming P; and when none fails, the account's own commands, on a PATH of only the trusted folders, run
 * that same P. On POSIX every starter (execvp, posix_spawnp, Rust's Command, Node's child_process, a shell) takes the
 * first executable file named P on PATH, which a filesystem that ignores case (macOS's APFS as it comes) finds under a
 * name in any case: so in a folder that isn't trusted a name in any case is P's, and in a trusted one such a name is held
 * to where it really is too. On Windows Rust's Command takes `P.exe` on PATH, Node's child_process `P.com` or
 * `P.exe` in the current folder and then on PATH, cmd the same with PATHEXT's extensions, and PowerShell `P.ps1` too:
 * so every `P.<extension>` any of them may add, in the crate's folder or anywhere on PATH, is one such file.
 */
const quickTimeoutMs = 120_000;
const builtKinds = ["lib", "rlib", "dylib", "cdylib", "staticlib", "proc-macro"];
const lastChars = (text, length) => text.length > length ? text.slice(-length) : text;
async function cargoMetadata(crate, run, graph) {
    const result = await run(["cargo", "metadata", ...graph ? [] : ["--no-deps"], "--format-version", "1"], { cwd: crate, timeoutMs: quickTimeoutMs });
    if (result.exit_code !== 0) {
        const said = lastChars(`${result.stderr}${result.error === undefined || result.stderr.includes(result.error) ? "" : result.error}`.trim(), 600);
        // A cargo that didn't start says nothing on stderr: the reason is the error starting it, and the fix is Rust's install.
        // One that started and was stopped by a signal has no exit code either, and no error starting it.
        if (result.error !== undefined)
            return { error: `cargo couldn't start in ${crate} (${said}): install Rust with rustup (the pdd-setup skill installs the toolchain Verus pins), then run this again` };
        return { error: `cargo metadata failed in ${crate}${result.timed_out ? ", timed out" : result.exit_code === null ? ", stopped by a signal" : ""}: ${said || `${result.exit_code === null ? "no exit code" : `exit ${result.exit_code}`}, with nothing on stderr`}` };
    }
    return { metadata: JSON.parse(result.stdout) };
}
/** The packages `cargo metadata` lists for the crate at `crate`: its own, or with `graph` every package of its build graph; and its workspace's root, where it says. */
async function cargoPackages(crate, run, graph) {
    const found = await cargoMetadata(crate, run, graph);
    return found.error !== undefined ? found : { packages: found.metadata.packages, ...found.metadata.workspace_root === undefined ? {} : { workspaceRoot: found.metadata.workspace_root } };
}
/** The facts `VirFacts` holds, read from the log of the crate `crate`: trait-impl methods of every mode, spec and proof ones among them. */
function virFacts(log, crate) {
    const methods = [];
    for (const fn of log.functions) {
        const kind = fn.kind;
        if (fn.owningModule.split("::")[0] !== crate || kind === undefined || kind.t !== "list" || kind.i[1]?.t !== "atom" || kind.i[1].s !== "TraitMethodImpl")
            continue;
        const fields = fieldsOf(kind);
        const impl = pathText(fields.get("impl_path"));
        const trait = pathText(fields.get("trait_path"));
        if (impl === undefined || trait === undefined)
            continue;
        const self = /^\(\(Typ Datatype \(Dt Path ([^\s()]+)\)/.exec(printNode(fields.get("trait_typ_args") ?? { t: "atom", s: "" }))?.[1];
        methods.push({ file: fn.span.file, line: fn.span.line, column: fn.span.column ?? 1, exec: fn.mode === "Exec", impl, trait, ...self === undefined ? {} : { self } });
    }
    return { traits: new Set([...log.traits, ...log.traitImpls.values()].map(trait => lastRustSegment(friendlyName(trait)))), types: new Set(log.datatypes.filter(entry => !entry.proxy).map(entry => friendlyName(entry.path))), methods };
}
/**
 * Offsets and lines of a text: the line an offset is on, and the offset of a line and a column counted in characters,
 * as rustc counts them, each found by a binary search over where the lines start.
 */
function lineIndex(text) {
    const starts = [0];
    for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1))
        starts.push(at + 1);
    const lineOf = (offset) => {
        let low = 0;
        let high = starts.length - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (starts[middle] <= offset)
                low = middle;
            else
                high = middle - 1;
        }
        return low + 1;
    };
    const offsetOf = (line, column) => {
        const start = starts[line - 1];
        if (start === undefined)
            return -1;
        let at = start;
        for (let characters = 1; characters < column && at < text.length && text[at] !== "\n"; characters++)
            at += text.codePointAt(at) > 0xffff ? 2 : 1;
        return at;
    };
    return { lineOf, offsetOf };
}
/**
 * The target directory the account's own builds of the crate at `crate` use: one per checkout of its project, inside
 * `CARGO_TARGET_DIR`, which the operator sets, or else inside the `target` folder of the crate's workspace, as
 * `cargo metadata` reports the workspace in `metadata`, or of the crate itself. A Rust project keeps that folder out of
 * version control, and the account's source scans, build copies and trust checks treat any folder named `target` as
 * build output, never as the project's source. A `build.target-dir` the checkout configures is not used: the checkout
 * chose it, and a folder of another name would be read as source. The account builds and cleans in a `target` folder
 * only while it really is inside the checkout, links followed; outside it, only where the operator names. Cargo knows a
 * path package by its place in its workspace, not by its folder, so two checkouts of one project that share a target
 * directory, as a shared build cache is, share the crate's build: a build of one checkout leaves the other's
 * crate fresh, even between its `cargo clean -p` and its verification, and Verus doesn't run on it. The crates of one
 * workspace in a checkout share it, so the first run there builds vstd once. It throws when no such folder is inside
 * the checkout; trustAccount says why first (see accountTargetProblem).
 */
const accountTarget = (crate, metadata) => {
    const placed = accountTargetPlace(crate, metadata);
    if ("problem" in placed)
        throw new Error(placed.problem);
    return placed.target;
};
/** Why the account has no folder to build the crate at `crate` in, or nothing when it has one (see accountTarget). */
const accountTargetProblem = (crate, metadata) => {
    const placed = accountTargetPlace(crate, metadata);
    return "problem" in placed ? placed.problem : undefined;
};
/** The folders, beside one another, in which the account builds and cleans for one checkout: see accountTarget. */
const accountFolders = (checkout) => [checkout, `${checkout}-plain`, `${checkout}-ascii`];
function accountTargetPlace(crate, metadata) {
    const project = projectRootOf(crate);
    const checkout = createHash("sha256").update(project).digest("hex").slice(0, 16);
    // A relative CARGO_TARGET_DIR is taken from the crate, as cargo run there takes it, so the account's builds of the
    // crate and of its copies, which run in other folders, share one folder.
    if (process.env.CARGO_TARGET_DIR)
        return { target: join(resolve(crate, process.env.CARGO_TARGET_DIR), "pdd-kit-account", checkout) };
    const root = realPath(project);
    const candidates = [...new Set([...metadata.workspace_root === undefined ? [] : [join(metadata.workspace_root, "target")], join(resolve(crate), "target")])];
    // Each folder the account builds and cleans in, where it really is: inside the checkout, below a folder named
    // `target`, which the source scans, the build copies and resolveFile read as build output.
    const usable = (folder) => accountFolders(checkout).every(name => buildOutputOf(join(folder, "pdd-kit-account", name), root));
    const inside = candidates.find(usable);
    if (inside !== undefined)
        return { target: join(inside, "pdd-kit-account", checkout) };
    const first = join(candidates[0], "pdd-kit-account");
    return { problem: `ACCOUNT TARGET: the folders the account would build and clean in, ${first}/${checkout} and those beside it, aren't all inside the checkout ${project} below a folder named target where they really are, with links followed (${physicalPath(join(first, checkout)) ?? "a link there leads nowhere"}): set CARGO_TARGET_DIR to a folder for the account's builds, or keep the crate's target folder a real folder inside the checkout` };
}
/**
 * Whether `path` really is build output of the checkout at `root` (a real path): with its links followed, it is inside
 * `root`, below a folder named `target` there. A link on the way that can't be followed is never.
 */
function buildOutputOf(path, root) {
    const physical = physicalPath(path);
    return physical !== undefined && physical !== root && under(physical, [root]) && relative(root, physical).split(sep).includes("target");
}
/**
 * Where `path` really is: its nearest part that exists (a link among them, even one that leads nowhere), with its links
 * followed (see realPathAsStored), and the rest of `path` as written below it; undefined when a link there can't be
 * followed.
 */
function physicalPath(path) {
    const rest = [];
    let at = resolve(path);
    for (; dirname(at) !== at; at = dirname(at)) {
        try {
            lstatSync(at);
            break;
        }
        catch {
            rest.unshift(basename(at));
        }
    }
    try {
        return join(realPathAsStored(at), ...rest);
    }
    catch {
        return undefined;
    }
}
/** The name a Cargo target's crate has in paths, `web_frontend` for the target `web-frontend`. */
const crateNameOf = (target) => target.replace(/-/g, "_");
/**
 * Runs Verus with `--log vir` on one target of the crate at `crate`, whose crate is named `crateName`, and reads its log,
 * counting only that crate's own items, with where rustc places each trait impl (`--log impl-names`). `project` is the
 * project the crate belongs to (see projectRootOf).
 */
async function targetAccount(crate, packageName, crateName, flags, run, verusVersion, target, verusArgs = [], project = projectRootOf(crate), metadata) {
    // Verus empties its log directory at the start of every invocation, so each crate target gets a run and a directory of its own.
    // Every `cargo clean -p` here runs with no time limit: it waits for cargo's lock on a target directory another build
    // holds, and one cut short leaves the crate fresh, so Verus wouldn't run and the account would fail for nothing.
    const logs = await mkdtemp(join(tmpdir(), "pdd-kit-verus-vir-"));
    try {
        await run(["cargo", "clean", "-p", packageName, "--target-dir", target], { cwd: crate });
        const command = ["cargo", "verus", "verify", "--target-dir", target, "--fwd-verus-args-to", "roots", "-p", packageName, ...flags, "--", ...verusArgs, "--log", "vir", "--log", "impl-names", "--log-dir", logs];
        const result = await run(command, { cwd: crate });
        const output = `${result.stdout}${result.stderr}`;
        const outcome = { exit: result.exit_code, output, ...verificationErrors(output) === undefined ? {} : { errors: verificationErrors(output) } };
        const lines = [`$ ${command.join(" ")}   (in ${crate})`, `exit ${result.exit_code ?? "none"}${result.timed_out ? ", timed out" : ""}`];
        const text = await readFile(join(logs, "crate.vir"), "utf8").catch(() => undefined);
        if (text === undefined)
            return { ...outcome, lines: [...lines, "Verus wrote no VIR log, so nothing was read. Last output:", lastChars(output, 1_500)], unreadable: "no log" };
        try {
            const log = readVirLog(text);
            const own = log.functions.filter(entry => !isVstdPath(entry.owningModule) && entry.owningModule.split("::")[0] === crateName);
            lines.push(`--- ${own.length} function(s) Verus checked or trusts in ${crateName} (a function marked #[verifier::external], or outside verus!, is not in the log; a verified crate it depends on is audited on its own)`);
            for (const fn of own)
                lines.push(`${fn.span.file}:${fn.span.line} ${fn.mode} ${friendlyName(fn.path)}`);
            const names = await readFile(join(logs, "crate.impl_names"), "utf8").then(names => readImplNames(names, log)).catch((error) => error instanceof VirLogError ? error : undefined);
            if (!(names instanceof Map))
                lines.push(`Verus's impl names (--log impl-names) can't be read${names === undefined ? "" : `: ${names.message}`}, so no trait impl Verus ignores has a place for its TRUSTED comment`);
            const items = trustItems(log, { crate: crateName, ...names instanceof Map ? { implNames: names } : {} });
            lines.push(`--- ${items.length} trusted or assumed item(s)`, ...items.length ? describeTrustItems(items) : ["none"]);
            // The crate's own functions and datatypes, each with the file it is in, which tells a binary's from its library's of one name.
            const verified = new Set([...own.map(fn => `${fn.path} ${fn.span.file}`), ...log.datatypes.filter(entry => !isVstdPath(entry.owningModule) && entry.owningModule.split("::")[0] === crateName).map(entry => `${entry.path} ${entry.span.file}`)]);
            const resolutions = await checkResolutions(text, log, own, crate, project, crateName, packageName, flags, run, target, verusArgs, metadata);
            lines.push(...resolutions.lines);
            return { ...outcome, lines, items, ...names instanceof Map ? { implNames: names } : {}, ghost: ghostPaths(log), ghostTraits: ghostTraitPaths(log), verified, vir: virFacts(log, crateName), problems: resolutions.problems };
        }
        catch (error) {
            const why = error instanceof VirLogError ? error.message : String(error);
            return { ...outcome, lines: [...lines, `The VIR log can't be read: ${why}. Its format is the pinned Verus release's (${verusVersion}); read crate.vir by hand with \`--log vir\`.`, lastChars(result.stderr, 600)], unreadable: why };
        }
    }
    finally {
        await rm(logs, { recursive: true, force: true });
    }
}
/**
 * Verus's refusal of an opaque spec of a library type, an `external_type_specification` with `external_body`, in code
 * `--no-cheating` doesn't trust (rust_verify/src/rust_to_vir_adts.rs), which it makes before it checks any function.
 */
const opaqueSpecRefusal = "`external_type_specification` cannot be used with `external_body` in untrusted code";
/**
 * Whether an `assume(has_resolved(…))` the log reads as Verus's own resolution inference (`VirFunction.resolutions` of
 * `functions`, the target's own; `log` is the whole log, read from `text`) may be one the crate wrote, as lines to print
 * and problems that fail the account: a macro can write one with the same spans, and the log can't tell them apart.
 * Verus checks `--no-cheating` on each function before its resolution inference adds assumes of its own, so a run with
 * it reports every `assume` written in the crate, whatever wrote it, except in a function `#[verus::trusted]` lets
 * assume. So when there are any, the target runs again with `--no-cheating --no-verify`. It must get as far as writing
 * its log, which Verus writes only once every function passed that check, and report no more `assume`s than the log
 * shows as the crate's; and no `#[verus::trusted]` function may hold one that reads as Verus's. A run that stops only on
 * {@link opaqueSpecRefusal} is run again on a copy with each such spec, and the crate's own type one is of,
 * `#[verus::trusted]` (see markedSpecs), and that run counts only if its log is the crate's, the same in every form
 * spans and strings aside (see logDrift): it checked the crate that was verified, and the marks changed nothing else.
 */
async function checkResolutions(text, log, functions, crate, project, crateName, packageName, flags, run, target, verusArgs, metadata) {
    const inferred = functions.filter(fn => fn.resolutions.length);
    if (!inferred.length)
        return { lines: [], problems: [] };
    const label = `${packageName} ${flags.join(" ")}`;
    const count = inferred.reduce((sum, fn) => sum + fn.resolutions.length, 0);
    const problems = inferred.filter(fn => fn.attributes.get("no_cheating_trusted") === "true").map(fn => `TRUSTED RESOLUTION ${label}: ${friendlyName(fn.path)} (${fn.span.file}:${fn.span.line}) is #[verus::trusted], which lets --no-cheating accept its assumes, and holds an assume(has_resolved(…)) at ${fn.resolutions.map(at => `${at.file}:${at.line}`).join(", ")} that reads as Verus's own resolution inference, which a macro can write alike: take #[verus::trusted] off it`);
    const shown = functions.filter(fn => fn.attributes.get("no_cheating_trusted") !== "true").reduce((sum, fn) => sum + fn.assumptions.length, 0);
    const lines = [];
    const noCheating = async (where, shownAs) => {
        const logs = await mkdtemp(join(tmpdir(), "pdd-kit-verus-no-cheating-"));
        try {
            await run(["cargo", "clean", "-p", packageName, "--target-dir", target], { cwd: where });
            const command = ["cargo", "verus", "verify", "--target-dir", target, "--fwd-verus-args-to", "roots", "-p", packageName, ...flags, "--", ...verusArgs, "--no-verify", "--no-cheating", "--log", "vir", "--log-dir", logs];
            const result = await run(command, { cwd: where });
            const output = `${result.stdout}${result.stderr}`;
            const written = await readFile(join(logs, "crate.vir"), "utf8").catch(() => undefined);
            const reported = output.split("`assume`/`admit` not allowed with `--no-cheating`").length - 1;
            const cut = cutShort(result);
            lines.push(`$ ${command.join(" ")}   (${shownAs}): ${cut !== undefined ? cut : written === undefined ? `stopped before checking every function (exit ${result.exit_code ?? "none"})` : `${reported} assume or admit written in the crate, beside the ${count} assume(has_resolved(…)) the log reads as Verus's own resolution inference`}`);
            return { output, reported, log: written, cut };
        }
        finally {
            await rm(logs, { recursive: true, force: true });
        }
    };
    let pass = await noCheating(crate, `in ${crate}`);
    let unchecked;
    // A run counts only when it ran to its end: Verus writes its log before the diagnostics it defers, so a run stopped
    // after the log can have left refusals unprinted. And its log counts only when it reads whole and is the crate's.
    if (pass.cut !== undefined)
        unchecked = pass.cut;
    else if (pass.log !== undefined) {
        const drift = logDrift(text, pass.log);
        if (drift.length)
            unchecked = `its log isn't the crate's, so it may have been cut short or checked other code than Verus verified: ${drift.join("; ")}`;
    }
    else {
        const errors = [...pass.output.matchAll(/^error(?:\[[A-Z0-9]+\])?: (.*)$/gm)].map(match => match[1]).filter(error => !/^could not compile /.test(error));
        const others = errors.filter(error => error !== opaqueSpecRefusal);
        if (!errors.length || others.length)
            unchecked = `it stopped before checking every function, on ${others.length ? others.map(error => JSON.stringify(error)).join(", ") : "no error it named"}`;
        else {
            const copy = await markedSpecs(crate, project, run, log, crateName, metadata);
            if ("problem" in copy)
                unchecked = `it stopped on ${JSON.stringify(opaqueSpecRefusal)}, and ${copy.problem}`;
            else {
                try {
                    pass = await noCheating(copy.crate, "in a copy with each opaque external_type_specification #[verus::trusted]");
                }
                finally {
                    await copy.copy.remove();
                }
                if (pass.cut !== undefined)
                    unchecked = pass.cut;
                else if (pass.log === undefined)
                    unchecked = "it stopped before checking every function even with each opaque external_type_specification #[verus::trusted]";
                else {
                    const drift = logDrift(text, pass.log);
                    if (drift.length)
                        unchecked = `with each opaque external_type_specification #[verus::trusted], its log isn't the crate's, so it checked other code than Verus verified: ${drift.join("; ")}`;
                }
            }
        }
    }
    if (unchecked !== undefined)
        problems.push(`UNCHECKED RESOLUTION ${label}: the log shows ${count} assume(has_resolved(…)) that read as Verus's own resolution inference, and Verus with --no-cheating, which finds any written in the crate, didn't check them: ${unchecked}; so whether the crate wrote one is unknown: ${lastChars(pass.output.trim(), 600)}`);
    else if (pass.reported > shown)
        problems.push(`WRITTEN RESOLUTION ${label}: Verus with --no-cheating, checked before its resolution inference adds assumes of its own, reports ${pass.reported} assume or admit written in the crate, and its log shows ${shown} as the crate's, so the crate wrote ${pass.reported - shown} of the assume(has_resolved(…)) the log reads as Verus's own (in ${inferred.map(fn => friendlyName(fn.path)).join(", ")}), as a macro can: each is an unproved assumption`);
    return { lines, problems };
}
/**
 * Why a cargo run didn't run to its end, or undefined when it did: it exited 0, or it exited with the compiler's closing
 * count of exactly the errors it printed (`could not compile … due to N previous errors`), so every diagnostic, the ones
 * Verus defers past its log among them, was printed, and the runner kept all of it. A run that couldn't start, was
 * stopped by a signal or a deadline, had its output cut by the runner, or exited otherwise, is cut short.
 */
function cutShort(result) {
    if (result.error !== undefined)
        return `it couldn't be run: ${result.error}`;
    if (result.timed_out || result.exit_code === null)
        return `it was stopped${result.timed_out ? " at its deadline" : " by a signal"} before it ran to its end`;
    // The runner keeps only so much output: a count of refusals read from part of it says nothing.
    if (result.stdout_truncated || result.stderr_truncated)
        return "its output was more than the runner keeps, so the errors it printed can't all be counted";
    if (result.exit_code === 0)
        return undefined;
    const output = `${result.stdout}${result.stderr}`;
    const closings = [...output.matchAll(/^error: could not compile `[^`]+` \([^)]*\) due to (\d+) previous errors?(?:; \d+ warnings? emitted)?$/gm)].map(match => Number(match[1]));
    const errors = (output.match(/^error(?:\[[A-Z0-9]+\])?: /gm) ?? []).length - closings.length;
    return closings.length === 1 && closings[0] === errors ? undefined : `it exited ${result.exit_code} without the compiler's count of the errors it printed, so it may not have run to its end`;
}
/**
 * A digest of a top-level form of a VIR log that two logs of the same code share: every string (a span, a file's name)
 * left out, and each closure type's number, rustc's DefIndex of the closure (`TypX::AnonymousClosure`'s last field),
 * which an attribute elsewhere in the crate shifts, replaced by its order of first appearance in the log so far
 * (`closures`, one map for the whole log), so one closure named in two forms stays one, and two stay two.
 */
function formDigest(form, closures) {
    const blank = (node) => {
        if (node.t === "str")
            return { t: "str", s: "" };
        if (node.t !== "list")
            return node;
        const last = node.i.at(-1);
        const closure = node.i[0]?.t === "atom" && node.i[0].s === "Typ" && node.i[1]?.t === "atom" && node.i[1].s === "AnonymousClosure" && last?.t === "atom";
        return { t: "list", i: node.i.map((item, at) => {
                if (!closure || at !== node.i.length - 1 || item.t !== "atom")
                    return blank(item);
                if (!closures.has(item.s))
                    closures.set(item.s, `closure${closures.size}`);
                return { t: "atom", s: closures.get(item.s) };
            }) };
    };
    return createHash("sha256").update(printNode(blank(form))).digest("hex");
}
/** A function's Rust name, or a form's head, to name a form that differs. */
function formName(form) {
    const fn = form.t === "list" && form.i[2]?.t === "list" ? fieldsOf(form.i[2]).get("name") : undefined;
    const path = fn?.t === "list" && fn.i[1]?.t === "atom" && fn.i[1].s === ":path" ? pathText(fn.i[2]) : undefined;
    return path !== undefined ? `function ${friendlyName(path)}` : form.t === "list" ? printNode(form.i[form.i[0]?.t === "atom" && form.i[0].s === "@" && form.i[2]?.t === "list" ? 2 : 0]).split(" ")[0].replace(/^\(/, "") : printNode(form);
}
/**
 * How the VIR log `retry` of the run with `--no-cheating` on a copy with marked specs differs from `original`, the log of
 * the crate as Verus verified it: each form of either, in order, must be the other's, by its {@link formDigest}. A form
 * that differs, a function, a datatype, a trait or an impl, means the marks changed what Verus compiled (a macro or a
 * build script that saw them, a function they made trusted), so that run's count says nothing of the crate. Each
 * difference is named by the function's Rust name, or the form's head. Each log is read one form at a time and only
 * its digests are kept, so two logs of a large crate fit in the heap.
 */
function logDrift(original, retry) {
    const forms = (text) => {
        const read = [];
        const closures = new Map();
        eachVirForm(text, form => read.push({ digest: formDigest(form, closures), name: formName(form) }));
        return read;
    };
    let before;
    let after;
    try {
        [before, after] = [forms(original), forms(retry)];
    }
    catch (error) {
        if (!(error instanceof VirLogError))
            throw error;
        return [`a log can't be read: ${error.message}`];
    }
    const drift = [];
    if (before.length !== after.length)
        drift.push(`it holds ${after.length} forms, and the crate's ${before.length}`);
    for (let at = 0; at < Math.min(before.length, after.length) && drift.length < 4; at++)
        if (before[at].digest !== after[at].digest)
            drift.push(`${before[at].name} differs`);
    return drift;
}
/**
 * Whether the struct, enum or union whose item starts at `at` in masked Rust `code` holds nothing an item could be nested
 * in, so trust given to it reaches nothing else (`no_cheating::effective_trust` walks an item's parents). An item can be
 * nested only in a block, so its definition holds no brace but its body's and an enum variant's fields' (a variant's
 * name and its brace directly in the enum's body, never in a parenthesis or a bracket), no `=` (a discriminant, a
 * generic default), macro call or `where`, and its generics no bound.
 */
function plainType(code, at) {
    const head = /^(?:pub(?:\s*\([^)]*\))?\s+)?(struct|enum|union)\s+[A-Za-z_][A-Za-z0-9_]*/.exec(code.slice(at, at + 400));
    if (head === null)
        return false;
    let end = at + head[0].length;
    while (end < code.length && !"{(;".includes(code[end]))
        end++;
    const generics = code.slice(at + head[0].length, end);
    if (code[end] === "(")
        end = closingBracket(code, end);
    while (end < code.length && !"{;".includes(code[end]))
        end++;
    const body = code[end] === "{" ? end : -1;
    end = body >= 0 ? closingBracket(code, end) : end + 1;
    if (/[=!:{}]/.test(generics) || /[=!]|\bwhere\b/.test(code.slice(at, end)))
        return false;
    const open = [];
    for (let index = at; index < end; index++) {
        const char = code[index];
        if (char === "{") {
            const variant = head[1] === "enum" && open.length === 1 && open[0] === "{" && /[A-Za-z0-9_]\s*$/.test(code.slice(body, index));
            if (index !== body && !variant)
                return false;
            open.push(char);
        }
        else if (char === "(" || char === "[")
            open.push(char);
        else if (char === "}" || char === ")" || char === "]")
            open.pop();
    }
    return true;
}
/** rustc's own derives, by their last segment, which write what they write whatever else the item carries. */
const builtinDerives = new Set(["Clone", "Copy", "Debug", "Default", "Eq", "Hash", "Ord", "PartialEq", "PartialOrd"]);
function itemAttributes(code, at) {
    const found = [];
    let cursor = at;
    for (const attribute of attributes(code).filter(entry => entry.end <= at).reverse()) {
        if (code.slice(attribute.end, cursor).trim() !== "")
            break;
        cursor = attribute.start;
        found.push(attribute);
    }
    return found;
}
/**
 * Whether the outer attributes of the item at `at` in masked Rust `code` are all ones no macro reads: Verus's own
 * (`verifier::…`), doc comments, lints, `cfg`, `repr`, `non_exhaustive`, `must_use`, and `derive` of rustc's own derives
 * only. A derive or an attribute macro sees every attribute of its item, a mark among them, and can write other code
 * when it does.
 */
function inertAttributes(code, at) {
    for (const attribute of itemAttributes(code, at)) {
        const inner = attribute.inner.trim();
        const derive = /^derive\s*\(([^]*)\)$/.exec(inner);
        if (derive) {
            if (!derive[1].split(",").map(entry => entry.replace(/\s+/g, "").replace(/^::/, "")).filter(Boolean).every(path => {
                const segments = path.split("::");
                return (segments.length === 1 || segments[0] === "core" || segments[0] === "std") && builtinDerives.has(segments.at(-1));
            }))
                return false;
        }
        else if (!/^(?:verifier\s*(?:::|\()|doc\b|allow\b|warn\b|deny\b|forbid\b|expect\b|cfg\s*\(|repr\s*\(|non_exhaustive$|must_use\b)/.test(inner))
            return false;
    }
    return true;
}
/**
 * A copy of the crate at `crate`'s build (see copyBuild), in which each opaque spec of a library type, an item marked
 * `external_type_specification` in a package of the build, is `#[verus::trusted]`, so the run with `--no-cheating` gets
 * past {@link opaqueSpecRefusal}; with the crate's own folder in the copy. Trust reaches every item nested in the one it
 * marks, so a spec is marked only when it is one plain `struct S(Type);` with no block, array, macro call or `where` in
 * it, outside any `macro_rules!` body. Trusted code may name only trusted items of the crate, so where a spec is of a
 * type of the crate `crateName` (its path in `log`, Verus's own reading of the spec), that one type is marked too, found
 * by its module and name in the crate's own sources (`src/a/b.rs` or `src/a/b/mod.rs` is the module `a::b`) and held to
 * {@link plainType}; a type it names in turn isn't. A macro that read a mark could write other code, so a marked item
 * carries no attribute but inert ones (see inertAttributes). A spec or a type that can't be marked so is the problem.
 */
async function markedSpecs(crate, project, run, log, crateName, metadata) {
    let graph = metadata;
    if (graph === undefined) {
        const found = await cargoMetadata(crate, run, true);
        if (found.error !== undefined)
            return { problem: `which folders the build needs is unknown: ${found.error}` };
        graph = found.metadata;
    }
    const build = buildFolders(crate, graph, project);
    const marks = new Map();
    const mark = (source, at) => {
        if (!marks.has(source.path))
            marks.set(source.path, { source, at: new Set() });
        marks.get(source.path).at.add(at);
    };
    const where = (path, code, at) => `${relative(build.base, realPath(path)).split(sep).join("/")}:${lineOf(code, at)}`;
    for (const folder of build.packages) {
        for (const path of await rustSources(folder)) {
            const source = await readSource(path);
            const bodies = macroDefinitions(source.code);
            for (const spec of attributes(source.code).filter(attribute => /\bexternal_type_specification\b/.test(attribute.inner))) {
                const at = pastAttributes(source.code, spec.end);
                const opaque = itemAttributes(source.code, at).some(attribute => /^\s*(?:verifier|verus)\s*(?:::|\()/.test(attribute.inner) && /\bexternal_body\b/.test(attribute.inner));
                if (!opaque)
                    continue;
                const item = /^(?:pub(?:\s*\([^)]*\))?\s+)?struct\s+[A-Za-z_][A-Za-z0-9_]*\s*(?:<[^;{}[\]!]*>)?\s*\([^;{}[\]!]*\)\s*;/.exec(source.code.slice(at, at + 2000));
                if (item === null || /\bwhere\b/.test(item[0]) || bodies.some(body => body.start <= spec.start && spec.start < body.end))
                    return { problem: `the external_type_specification at ${where(path, source.code, spec.start)} isn't one plain struct S(Type); with no block, array, macro call or where in it, outside any macro_rules! body, so trust given to it could reach an item nested in it` };
                if (!inertAttributes(source.code, at))
                    return { problem: `the external_type_specification at ${where(path, source.code, spec.start)} carries a derive or an attribute macro, which would see the #[verus::trusted] it is marked with and could write other code for it` };
                mark(source, at);
            }
        }
    }
    const own = log.datatypes.filter(entry => entry.proxy && !entry.transparent && entry.path.split("::")[0] === crateName).map(entry => friendlyName(entry.path).split("::").slice(1));
    if (own.length) {
        const sources = await Promise.all((await rustSources(join(crate, "src"))).map(readSource));
        for (const named of own) {
            const found = [];
            for (const source of sources) {
                const file = relative(join(crate, "src"), source.path).replace(/\.rs$/, "").split(sep);
                const fileModules = file.length === 1 && ["lib", "main"].includes(file[0]) ? [] : file.at(-1) === "mod" ? file.slice(0, -1) : file;
                const bodies = macroDefinitions(source.code);
                const heads = itemHeads(source.code).filter(at => !bodies.some(body => body.start <= at && at < body.end) && new RegExp(`^(?:pub(?:\\s*\\([^)]*\\))?\\s+)?(?:struct|enum|union)\\s+${named.at(-1)}\\b`).test(source.code.slice(at, at + 400)));
                const places = placesOf(source.code, heads);
                for (const at of heads)
                    if (places.get(at).direct && [...fileModules, ...places.get(at).modules].join("::") === named.slice(0, -1).join("::"))
                        found.push({ source, at });
            }
            if (found.length !== 1)
                return { problem: `the crate's type ${crateName}::${named.join("::")}, which an external_type_specification is of, is defined ${found.length ? `${found.length} times` : "nowhere"} its sources show directly in a module, so it can't be marked #[verus::trusted] for the spec to name it` };
            const [{ source, at }] = found;
            if (!plainType(source.code, at))
                return { problem: `the crate's type ${crateName}::${named.join("::")} at ${where(source.path, source.code, at)}, which an external_type_specification is of, holds a block, a =, a macro call, a where or a generic bound, where an item could be nested, so trust given to it could reach that item` };
            if (!inertAttributes(source.code, at))
                return { problem: `the crate's type ${crateName}::${named.join("::")} at ${where(source.path, source.code, at)}, which an external_type_specification is of, carries a derive or an attribute macro other than rustc's own derives, which would see the #[verus::trusted] it is marked with and could write other code for it` };
            mark(source, at);
        }
    }
    const copy = await copyBuild(build);
    for (const { source, at } of marks.values()) {
        let text = source.text;
        for (const position of [...at].sort((a, b) => b - a))
            text = `${text.slice(0, position)}#[verus::trusted] ${text.slice(position)}`;
        await writeFile(copy.at(source.path), text);
    }
    return { copy, crate: copy.at(crate) };
}
/**
 * `path` with every link in it followed and each name as the file system stores it (see realPathAsStored), or `path`
 * itself when it can't be: so the folders the trust boundary compares are the same whichever spelling names them.
 */
function realPath(path) {
    try {
        return realPathAsStored(path);
    }
    catch {
        return resolve(path);
    }
}
function buildFolders(crate, metadata, project = projectRootOf(crate)) {
    const packages = [...new Set([realPath(crate), ...metadata.packages.flatMap(entry => entry.source == null && entry.manifest_path !== undefined ? [realPath(dirname(entry.manifest_path))] : [])])];
    const all = [...new Set([realPath(project), ...metadata.workspace_root === undefined ? [] : [realPath(metadata.workspace_root)], ...packages])].sort((a, b) => a.length - b.length);
    const folders = all.filter((folder, index) => !all.slice(0, index).some(outer => folder === outer || folder.startsWith(`${outer}${sep}`)));
    const split = folders.map(folder => folder.split(sep));
    const common = split[0].slice(0, split.reduce((length, folder) => {
        let at = 0;
        while (at < length && folder[at] === split[0][at])
            at++;
        return at;
    }, split[0].length));
    return { base: common.join(sep) || sep, folders, packages };
}
/** A copy of `build`'s folders in a new temporary folder, each at its place under `base`, build output and version control left out. */
async function copyBuild(build) {
    const root = realPath(await mkdtemp(join(tmpdir(), "pdd-kit-verus-copy-")));
    const at = (path) => {
        const place = relative(build.base, realPath(path));
        if (place === ".." || place.startsWith(`..${sep}`) || isAbsolute(place))
            throw new Error(`${path} isn't under ${build.base}, the folder a copy of the build is of`);
        return join(root, place);
    };
    const copy = { at, original: text => text.split(root).join(build.base), remove: () => rm(root, { recursive: true, force: true }) };
    try {
        for (const folder of build.folders)
            await cp(folder, at(folder), { recursive: true, filter: source => !/(^|[\\/])(target|\.git|node_modules|\.lake)$/.test(source) });
    }
    catch (error) {
        await copy.remove();
        throw error;
    }
    return copy;
}
/** Every .rs file under `dir`, skipping build output and version control. */
async function rustSources(dir) {
    const found = [];
    for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
        if ([".git", "target", "node_modules", ".lake"].includes(entry.name))
            continue;
        const path = join(dir, entry.name);
        if (entry.isDirectory())
            found.push(...await rustSources(path));
        else if (entry.name.endsWith(".rs"))
            found.push(path);
    }
    return found;
}
/**
 * The same target's account from a copy of the project in which every non-ASCII identifier has an ASCII stand-in, since
 * Verus's VIR logger panics on such an identifier; every printed line names the source's own identifiers again. The copy
 * is of the crate's build (see buildFolders), so `#[path]` modules and path dependencies come along.
 */
async function renamedAccount(crate, packageName, crateName, flags, run, verusVersion, metadata) {
    const build = buildFolders(crate, metadata);
    const sources = (await Promise.all(build.folders.map(rustSources))).flat();
    const texts = await Promise.all(sources.map(path => readFile(path, "utf8")));
    const standIns = asciiStandIns(texts);
    if (!standIns.size)
        return undefined;
    const copy = await copyBuild(build);
    try {
        for (const [index, path] of sources.entries())
            await writeFile(copy.at(path), toStandIns(texts[index], standIns));
        // One target directory for every renamed copy of this crate, so what the tool prints names no temporary folder.
        const account = await targetAccount(copy.at(crate), packageName, crateName, flags, run, verusVersion, `${accountTarget(crate, metadata)}-ascii`, [], copy.at(projectRootOf(crate)));
        const back = (text) => fromStandIns(copy.original(text), standIns);
        return {
            exit: account.exit, output: account.output, ...account.errors === undefined ? {} : { errors: account.errors },
            lines: [`Verus's VIR log could not be read for ${packageName}, and its sources have ${standIns.size} non-ASCII identifier(s) (${[...standIns.keys()].join(", ")}), which this Verus's --log vir didn't get past. Read instead from a copy in which each has an ASCII stand-in; every name below is mapped back:`, ...account.lines.map(back)],
            ...account.items === undefined ? {} : { items: account.items.map(item => ({ ...item, path: back(item.path), file: back(item.file), detail: back(item.detail) })) },
            ...account.ghost === undefined ? {} : { ghost: new Set([...account.ghost].map(back)) },
            ...account.ghostTraits === undefined ? {} : { ghostTraits: new Set([...account.ghostTraits].map(back)) },
            ...account.verified === undefined ? {} : { verified: new Set([...account.verified].map(back)) },
            ...account.vir === undefined ? {} : { vir: { traits: new Set([...account.vir.traits].map(back)), types: new Set([...account.vir.types].map(back)), methods: account.vir.methods.map(method => ({ ...method, file: back(method.file), impl: back(method.impl), trait: back(method.trait), ...method.self === undefined ? {} : { self: back(method.self) } })) } },
            ...account.problems === undefined ? {} : { problems: account.problems.map(back) },
            ...account.unreadable === undefined ? {} : { unreadable: account.unreadable },
        };
    }
    finally {
        await copy.remove();
    }
}
/** The crate's one spec module: `#[cfg(verus_only)] mod verus_specs;` at its root, src/verus_specs.rs or src/verus_specs/mod.rs. */
const specModuleName = "verus_specs";
/**
 * The spec module's files, from the crate's folder: src/verus_specs.rs, and every file under src/verus_specs/ (its
 * mod.rs and the submodules it declares). A path that ends in `/` is the folder; a plan's gate and the account read it
 * alike.
 */
const specModulePaths = [`src/${specModuleName}.rs`, `src/${specModuleName}/`];
/** `files` from the crate's folder as absolute paths, a folder kept as one that ends in the separator. */
const absoluteFiles = (crate, files) => new Set(files.map(file => /[\\/]$/.test(file) ? `${resolve(crate, file)}${sep}` : resolve(crate, file)));
/** The ids of the specs of code outside `verus!`, which belong in the crate's spec module. */
const outsideSpecs = new Set(["assume_specification", "external_type_specification", "external_trait_specification"]);
/** `text` as one word of a POSIX shell command: as it is when nothing in it is special to the shell, else in single quotes. */
const shellWord = (text) => /^[\w@%+=:,./-]+$/.test(text) ? text : `'${text.replaceAll("'", `'\\''`)}'`;
/** Whether a package is one Verus verifies: `verify = true` under `[package.metadata.verus]`, or nothing known of it. */
const verifies = (entry) => entry.metadata === undefined || entry.metadata?.verus?.verify === true;
/** The project the crate at `dir` belongs to: the nearest folder at or above it with a `.git`, or `dir` itself. */
function projectRootOf(dir) {
    for (let at = resolve(dir);; at = dirname(at)) {
        if (existsSync(join(at, ".git")))
            return at;
        if (dirname(at) === at)
            return resolve(dir);
    }
}
/** The last line a verification run prints with its counts, read as the number of errors, or undefined when it printed none. */
const verificationErrors = (output) => {
    const counts = [...output.matchAll(/verification results:: (\d+) verified, (\d+) errors?/g)];
    return counts.length ? counts.reduce((sum, match) => sum + Number(match[2]), 0) : undefined;
};
/** Whether a command printed an expansion at all: an empty one, as when cargo finds the crate fresh, is nothing to check, never a clean result. */
const expansionPrinted = (output) => /^#!\[feature\(prelude_import\)\]/m.test(output);
/**
 * The flags that make rustc print its expansion followed by its record of each macro expansion: the macro that ran, by
 * its definition, where the code invoked it, and the syntax context of each name it wrote (see derives.ts).
 */
const expansionRecord = ["-Zunpretty=expanded,hygiene", "-Zverbose-internals"];
/**
 * The expansion of one target of the crate at `where` as a plain build compiles it, after `cargo clean -p`, in a target
 * directory of its own beside the account's (named for `crate`, the crate `where` is a copy of, if it is one), with the
 * Rust Verus runs on, whatever the crate's own build uses (see toolchainNote). `print` are the flags that say what
 * rustc prints: the expansion, or with {@link expansionRecord} the expansion and rustc's record of it.
 */
async function plainExpansion(where, packageName, flags, run, metadata, crate = where, print = ["-Zunpretty=expanded"]) {
    const target = `${accountTarget(crate, metadata)}-plain`;
    const verus = await verusToolchain(run, where);
    const env = { RUSTC_BOOTSTRAP: "1", ..."toolchain" in verus ? { RUSTUP_TOOLCHAIN: verus.toolchain } : {} };
    await run(["cargo", "clean", "-p", packageName, "--target-dir", target], { cwd: where, env });
    return run(["cargo", "rustc", "-q", "-p", packageName, ...flags, "--target-dir", target, "--", ...print], { cwd: where, env });
}
/** The Rust toolchain the Verus on PATH runs on, as `verus --version` names it (`1.100.0-x86_64-unknown-linux-gnu`), or why it names none. */
async function verusToolchain(run, cwd) {
    const version = await run(["verus", "--version"], { cwd, timeoutMs: quickTimeoutMs });
    const toolchain = /^\s*Toolchain:\s*(\S+)/m.exec(`${version.stdout}${version.stderr}`)?.[1];
    return toolchain === undefined ? { error: `\`verus --version\` names no toolchain: ${lastChars(`${version.stdout}${version.stderr}`.trim(), 300)}` } : { toolchain };
}
/**
 * A note when the crate's own build compiles with another rustc than the one Verus checked the proofs with (its
 * rust-toolchain.toml, or the machine's default toolchain): the compiler is part of what the proofs trust, and the
 * binary that ships is that other compiler's. The expansions are compared with Verus's own Rust either way (see
 * plainExpansion), since what they check is what Verus's cfgs erase, not what two compilers write.
 */
async function toolchainNote(crate, run) {
    const verus = await verusToolchain(run, crate);
    if ("error" in verus)
        return undefined;
    const rustc = async (env) => {
        const out = (await run(["rustc", "-vV"], { cwd: crate, timeoutMs: quickTimeoutMs, ...env === undefined ? {} : { env } })).stdout;
        const release = /^release:\s*(\S+)/m.exec(out)?.[1];
        return release === undefined ? undefined : { release, build: `${release} ${/^commit-hash:\s*(\S+)/m.exec(out)?.[1] ?? ""}` };
    };
    const [own, checked] = [await rustc(), await rustc({ RUSTUP_TOOLCHAIN: verus.toolchain })];
    if (own === undefined || checked === undefined || own.build === checked.build)
        return undefined;
    return `note: the shipped binary is built by rustc ${own.release} while proofs were checked with ${checked.release}; pin ${checked.release} in rust-toolchain.toml to make them the same`;
}
/**
 * The crate's expansions, a plain build's and Verus's own (see expand.ts), compared item by item. Each runs after
 * `cargo clean -p`, since cargo would otherwise find the crate fresh and print nothing; the plain ones in a target
 * directory of their own, so the verifier's build is left as it was. The crate as it ships must expand, so an attribute
 * the build alone applies that doesn't exist fails here. When the crate has build-only attributes its TRUSTED comments
 * name (`buildOnly`, see justify.ts), the plain expansion compared is of a copy of the project with just those attributes
 * removed: it must still hold exactly the verifier's items, so those attributes, which the account lists as trust, are
 * the only difference between what ships and what was verified. Verus's first pass, which still marks every ghost
 * function, names the ones its erased pass leaves as unmarked stubs. For a binary of a package that also has a library
 * (`besideLibrary`), only the binary is compiled again (see forgetBinary).
 */
async function compareExpansions(crate, packageName, flags, run, metadata, buildOnly = [], scope, besideLibrary = false, buildOnlyModules = new Map()) {
    const expand = (where) => plainExpansion(where, packageName, flags, run, metadata, crate);
    const failed = (why) => ({ lines: [`$ cargo rustc -p ${packageName} ${flags.join(" ")} -- -Zunpretty=expanded   (failed)`], problems: [`UNEXPANDED ${packageName} ${flags.join(" ")}: so whether the verifier compiles what the build does is unknown; ${why}`] });
    const shipped = await expand(crate);
    if (shipped.exit_code === 0 && !expansionPrinted(shipped.stdout))
        return failed("the plain build printed no expansion, so there is nothing to compare: cargo may have found the crate fresh");
    if (shipped.exit_code !== 0)
        return failed(`the crate as it ships doesn't expand, so it doesn't build (an attribute the build alone applies that doesn't exist fails here too): ${lastChars(shipped.stderr.trim(), 600)}`);
    const build = buildOnly.length ? buildFolders(crate, metadata) : undefined;
    const copy = build === undefined ? undefined : await copyBuild(build);
    try {
        let plain = shipped;
        if (copy !== undefined && build !== undefined) {
            for (const source of new Set(buildOnly.map(found => found.source))) {
                let text = source.text;
                for (const found of buildOnly.filter(entry => entry.source === source).sort((a, b) => b.start - a.start))
                    text = `${text.slice(0, found.start)}${text.slice(found.start, found.end).replace(/[^\n]/g, " ")}${text.slice(found.end)}`;
                await writeFile(copy.at(source.path), text);
            }
            plain = await expand(copy.at(crate));
            if (plain.exit_code === 0 && !expansionPrinted(plain.stdout))
                return failed("the plain build of a copy without the build-only attributes printed no expansion, so there is nothing to compare");
            if (plain.exit_code !== 0)
                return failed(`the expansion of a copy without the build-only attributes failed: ${lastChars(plain.stderr.trim(), 600)}`);
        }
        if (!besideLibrary)
            await run(["cargo", "clean", "-p", packageName, "--target-dir", accountTarget(crate, metadata)], { cwd: crate });
        else {
            // The library is built as it is verified, and only the binary is compiled again.
            await run(["cargo", "verus", "verify", "--target-dir", accountTarget(crate, metadata), "--fwd-verus-args-to", "roots", "-p", packageName, "--lib"], { cwd: crate });
            await forgetBinary(accountTarget(crate, metadata), packageName, flags[1]);
        }
        const verifier = await run(["cargo", "verus", "verify", "--target-dir", accountTarget(crate, metadata), "--fwd-verus-args-to", "roots", "-p", packageName, ...flags, "--", "-Zunpretty=expanded"], { cwd: crate });
        const removed = buildOnly.map(found => `#[${found.attribute}] on ${found.item}`).join(", ");
        const command = `cargo rustc -p ${packageName} ${flags.join(" ")} -- -Zunpretty=expanded${copy === undefined ? "" : `, as it ships and on a copy without the build-only attributes the TRUSTED comments name (${removed})`}, and cargo verus verify -p ${packageName} ${flags.join(" ")} -- -Zunpretty=expanded`;
        const erased = erasedPass(verifier.stdout);
        const first = firstPass(verifier.stdout);
        if (erased === undefined || first === undefined) {
            const problem = `UNEXPANDED ${packageName} ${flags.join(" ")}: so whether the verifier compiles what the build does is unknown; Verus printed no ${erased === undefined ? "expansion with the ghost code erased" : "first pass before it"}: ${lastChars(`${verifier.stdout.slice(-300)}${verifier.stderr}`.trim(), 600)}`;
            return { lines: [`$ ${command}   (failed)`], problems: [problem] };
        }
        const plainItems = expandedItems(plain.stdout);
        const verifierItems = expandedItems(erased, undefined, undefined, undefined, { ghostNames: ghostNames(expandedItems(first)) });
        // The full paths of the ghost items verifier-only uses import, which a first comparison collects, and which of them
        // a plain build finds something at too, which no such use may import.
        let ghostScope;
        const imports = [];
        if (scope !== undefined) {
            const imported = new Set();
            const externs = new Set();
            expansionDifferences(plainItems, verifierItems, packageName, true, { ...scope, imported, externs }, scope.crate, { modules: buildOnlyModules, uses: [] });
            const traits = scope.traits ?? new Set();
            // A ghost trait of another crate, which the build keeps, is asked about less strictly only when `::<its crate>`
            // binds the crate Verus's log names so.
            for (const path of imported)
                if (traits.has(path) && path.split("::")[0] !== scope.crate)
                    externs.add(path.split("::")[0]);
            let trusted = new Set();
            if (imported.size || externs.size) {
                const bound = await trustedExterns(packageName, flags, run, metadata, plainItems, externs, scope.edition);
                trusted = bound.trusted;
                imports.push(...bound.lines);
            }
            const found = imported.size ? await resolvingInBuild(crate, packageName, flags, run, metadata, scope.root, scope.crate, [...imported], traits, trusted) : { resolving: new Set(), lines: [] };
            imports.push(...found.lines);
            ghostScope = { ...scope, resolving: found.resolving, externs, trusted };
        }
        const differences = expansionDifferences(plainItems, verifierItems, packageName, true, ghostScope, scope?.crate, { modules: buildOnlyModules, uses: [] });
        return { lines: [`$ ${command}: ${differences.length ? `${differences.length} difference(s)` : `the same items, ghost code, the spec module and its uses aside${copy === undefined ? "" : ", so those attributes are the only difference"}`}`, ...imports], problems: differences };
    }
    finally {
        if (copy !== undefined)
            await copy.remove();
    }
}
/**
 * Which of `paths`, the full paths of ghost items verifier-only uses import (`<crate>::…` for the crate's own, another
 * crate's otherwise), a plain build of the crate finds something else at, in any namespace: rustc's own name resolution,
 * under `cargo check` of a copy of the project whose crate root, `root`, ends with a module of probes, each on a line of
 * its own and with no attribute, which a `#![forbid]` would refuse.
 *
 * A spec or proof function is erased from a plain build, so at such a path the build must find nothing at all
 * (`use <path> as _;` fails, E0432). A trait of `traits`, whose every method is a spec or proof function, stays in the
 * build with no method, in the type namespace, which holds one item a path, so at its path the build must find nothing in
 * the value namespace (`let _ = <path>;` fails, E0423 or E0425) and nothing in the macro namespace (`<path>!{}` fails,
 * E0433). A probe finds nothing only when every error about it is one of those, at the probe's own line and in no macro's
 * expansion: an error inside what a macro expanded to means the macro is there. Any other error, a private item's E0603
 * among them, means the build finds something. rustc names a file from the folder of the crate's workspace
 * (`workspaceRoot`), when that is known.
 *
 * A path of the crate's own is asked as `crate::…` and as another crate's of the same name. When `::<crate>` names a
 * crate (a binary's library of the same name), a trait of `traits` at such a path may be either crate's, so the path
 * must hold nothing at all in either. So must another crate's trait unless the crate's name is one of `trusted`, which
 * bind exactly the crate Verus's log names so (see trustedExterns): the item the build has at the path is then the trait
 * itself. When the check fails elsewhere, every path counts as one the build finds something else at.
 */
async function resolvingInBuild(crate, packageName, flags, run, metadata, root, crateName, paths, traits, trusted) {
    const all = { resolving: new Set(paths) };
    if (root === undefined)
        return { ...all, lines: [`The crate root of ${packageName} ${flags.join(" ")} isn't known, so whether a plain build finds something at ${paths.join(", ")}, which verifier-only uses import, wasn't checked`] };
    const build = buildFolders(crate, metadata);
    const copy = await copyBuild(build);
    try {
        const rootCopy = copy.at(root);
        const where = copy.at(crate);
        const text = await readFile(rootCopy, "utf8");
        const before = text.endsWith("\n") ? text : `${text}\n`;
        const probes = [{ kind: "any", line: `use ::${crateName} as _;` }];
        const asked = (form, kind) => kind === "any" ? `use ${form} as _;` : kind === "value" ? `const _: () = { let _ = ${form}; };` : `${form}!{}`;
        for (const path of paths) {
            const [first, ...rest] = path.split("::");
            const own = first === crateName && rest.length > 0;
            const relaxed = traits.has(path) && (own || trusted.has(first));
            const forms = [...own ? [`crate::${rest.join("::")}`] : [], `::${path}`];
            const kinds = !relaxed ? ["any"] : own ? ["value", "macro", "any"] : ["value", "macro"];
            for (const form of forms)
                for (const kind of kinds)
                    probes.push({ path, own, relaxed, kind, line: asked(form, kind) });
        }
        const missing = { any: ["E0432", "E0433"], value: ["E0423", "E0425", "E0433"], macro: ["E0433"] };
        const firstLine = before.split("\n").length + 2;
        await writeFile(rootCopy, `${before}\nmod __pdd_kit_ghost_imports {\n${probes.map((probe, index) => `    mod p${index} { ${probe.line} }`).join("\n")}\n}\n`);
        const command = ["cargo", "check", "-p", packageName, ...flags, "--message-format=json", "--target-dir", `${accountTarget(crate, metadata)}-plain`];
        const result = await run(command, { cwd: where, env: { RUSTC_BOOTSTRAP: "1" } });
        // Compared without links, which cargo resolves: a temporary folder on macOS is under one.
        const bases = metadata.workspace_root === undefined ? [where, copy.at(build.base)] : [copy.at(metadata.workspace_root)];
        const inRoot = (span) => (isAbsolute(span.file_name) ? [span.file_name] : bases.map(base => resolve(base, span.file_name))).includes(rootCopy);
        // For each probe, whether an error said its name is missing, and whether any other error was about it.
        const said = probes.map(() => ({ missing: false, found: false }));
        let elsewhere = false;
        for (const line of result.stdout.split("\n")) {
            if (!line.startsWith("{"))
                continue;
            let message;
            try {
                message = JSON.parse(line).message;
            }
            catch {
                continue;
            }
            if (message?.level !== "error" || message.spans === undefined)
                continue;
            // The probes an error is about: each line one of its places, its notes' or the macro calls they are in sits on.
            const about = new Set();
            const read = (diagnostic) => {
                for (const first of diagnostic.spans ?? []) {
                    for (let span = first; span; span = span.expansion?.span)
                        if (inRoot(span) && probes[span.line_start - firstLine] !== undefined)
                            about.add(span.line_start - firstLine);
                }
                for (const child of diagnostic.children ?? [])
                    read(child);
            };
            read(message);
            if (!about.size) {
                elsewhere = true;
                continue;
            }
            const primary = message.spans.find(span => span.is_primary);
            for (const index of about) {
                const plain = primary !== undefined && !primary.expansion && inRoot(primary) && primary.line_start - firstLine === index;
                if (plain && missing[probes[index].kind].includes(message.code?.code ?? ""))
                    said[index].missing = true;
                else
                    said[index].found = true;
            }
        }
        const shown = `$ ${command.slice(0, 4 + flags.length).join(" ")}, on a copy whose crate root also asks, in a plain build, what is at the path of each ghost item a verifier-only use imports`;
        if (result.exit_code === null || (result.exit_code !== 0 && elsewhere))
            return { ...all, lines: [`${shown}: it failed elsewhere, so every such path counts as one the build finds something else at: ${lastChars(result.stderr.trim(), 600)}`] };
        const absent = (index) => said[index].missing && !said[index].found;
        // `::<crate>` names a crate: the crate's own paths may lead to another crate of its name.
        const twin = !absent(0);
        const resolving = new Set(paths.filter(path => {
            const asks = probes.map((probe, index) => ({ probe, index })).filter(({ probe }) => probe.path === path);
            const strict = asks[0]?.probe.relaxed !== true || (asks[0].probe.own === true && twin);
            return asks.some(({ probe, index }) => (strict ? probe.kind === "any" : probe.kind !== "any") && !absent(index));
        }));
        return { resolving, lines: [`${shown}: the build finds something else at ${resolving.size ? [...resolving].join(", ") : "none of them"}`] };
    }
    finally {
        await copy.remove();
    }
}
/** The source `cargo metadata` gives a package from crates.io. */
const cratesIo = "registry+https://github.com/rust-lang/crates.io-index";
/** The version of vstd from crates.io that the installed `cargo verus new` writes for a new crate, or why there is none. */
async function newCrateVstd(run) {
    const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-verus-new-"));
    try {
        const made = await run(["cargo", "verus", "new", "--lib", "probe"], { cwd: scratch, timeoutMs: quickTimeoutMs });
        const manifest = made.exit_code === 0 ? await readFile(join(scratch, "probe", "Cargo.toml"), "utf8").catch(() => "") : "";
        const version = /^\s*vstd\s*=\s*"=([^"]+)"\s*$/m.exec(manifest)?.[1];
        return version === undefined ? { error: `\`cargo verus new --lib\` wrote no vstd dependency from crates.io (exit ${made.exit_code ?? "none"}): ${lastChars(`${manifest}${made.stderr}`.trim(), 300)}` } : { version };
    }
    finally {
        await rm(scratch, { recursive: true, force: true });
    }
}
/**
 * Which of the extern names `names` bind, in a plain build of the target `flags` of the package `packageName`, exactly
 * the crate Verus's log means by that name. The log names another crate's items by its library's name, whatever a
 * manifest calls the dependency, while `::<name>` is the dependency the package's manifest names so (the resolve graph of
 * `metadata`, renames included; a binary also has its package's library) unless an `extern crate … as <name>;` at the
 * crate root of the plain build's expansion (`root`) binds the name to another crate. So a name is trusted only when no
 * such item rebinds it, it binds one package, and that package is the only one of the build graph whose library has the
 * name. vstd must also be the crates.io vstd the installed `cargo verus new` writes, which no path, git source or patch
 * replaces. On edition 2015 none is: `::<name>` is whatever the crate root has by that name, a `use` among them. Each
 * name that isn't trusted has a line saying what it binds.
 */
async function trustedExterns(packageName, flags, run, metadata, root, names, edition) {
    const trusted = new Set();
    const lines = [];
    const library = (entry) => {
        const target = entry.targets?.find(candidate => candidate.kind.some(kind => builtKinds.includes(kind)));
        return target === undefined ? undefined : crateNameOf(target.name);
    };
    const described = (entry) => entry === undefined ? "a package cargo metadata doesn't list" : `${entry.name} ${entry.version ?? ""} from ${entry.source ?? (entry.manifest_path === undefined ? "a path" : dirname(entry.manifest_path))}`;
    const own = metadata.packages.find(entry => entry.name === packageName && metadata.workspace_members?.includes(entry.id ?? ""));
    const node = metadata.resolve?.nodes.find(candidate => candidate.id === own?.id);
    // Every `extern crate X as N;` among the root's items: any item that ends so is one, whatever attributes it has.
    const rebound = new Map();
    for (const item of root) {
        const found = /(?:^|\W)extern crate (?:r#)?(\w+) ?(?:as (?:r#)?(\w+) ?)?;$/.exec(item.key);
        if (found?.[2] !== undefined && found[2] !== found[1])
            rebound.set(found[2], found[1]);
    }
    let vstd;
    for (const name of [...names].sort()) {
        const not = (why) => lines.push(`\`::${name}\` in ${packageName} ${flags.join(" ")} isn't exactly the crate Verus's log names ${name}: ${why}`);
        if (edition === "2015") {
            not("on edition 2015 it is whatever the crate root has by that name");
            continue;
        }
        if (rebound.has(name)) {
            not(`the crate root's \`extern crate ${rebound.get(name)} as ${name};\` binds it`);
            continue;
        }
        const bound = new Set((node?.deps ?? []).filter(dep => dep.name === name && (dep.dep_kinds ?? [{ kind: null }]).some(kind => (kind.kind ?? null) === null)).map(dep => dep.pkg));
        if (flags[0] === "--bin" && own?.id !== undefined && library(own) === name)
            bound.add(own.id);
        if (bound.size !== 1) {
            not(bound.size ? `${bound.size} packages are dependencies of ${packageName} by that name` : `${packageName} has no dependency by that name`);
            continue;
        }
        const entry = metadata.packages.find(candidate => candidate.id === [...bound][0]);
        const named = metadata.packages.filter(candidate => library(candidate) === name);
        if (named.length !== 1 || named[0] !== entry) {
            not(`it binds ${described(entry)}, while ${named.length === 1 ? `the library named ${name} is ${described(named[0])}` : `the libraries of ${named.length} packages are named ${name}`}`);
            continue;
        }
        if (name === "vstd") {
            vstd ??= await newCrateVstd(run);
            if ("error" in vstd) {
                not(`which vstd the installed Verus pairs with is unknown: ${vstd.error}`);
                continue;
            }
            if (entry.name !== "vstd" || entry.source !== cratesIo || entry.version !== vstd.version) {
                not(`it binds ${described(entry)}, not the crates.io vstd ${vstd.version} the installed \`cargo verus new\` writes`);
                continue;
            }
        }
        trusted.add(name);
    }
    return { trusted, lines };
}
/**
 * Makes Cargo compile the binary `binary` of the package `packageName` again in the target directory `target`, and only
 * it: its fingerprint folder, `<profile>/build/<package>/<hash>/fingerprint` as the pinned toolchain's Cargo lays a build
 * out, is removed. `cargo clean -p` would also clean the package's library, which Verus, taking its arguments per
 * package, would then compile only to print its expansion, leaving the binary nothing to link; and a newer time on the
 * binary's file isn't enough where Cargo checks sources by their content.
 */
async function forgetBinary(target, packageName, binary) {
    for (const profile of await readdir(target).catch(() => [])) {
        for (const units of [join(target, profile, "build", packageName), join(target, profile, "debug", "build", packageName)]) {
            for (const unit of await readdir(units).catch(() => [])) {
                const dir = join(units, unit, "fingerprint");
                if ((await readdir(dir).catch(() => [])).includes(`bin-${binary}`))
                    await rm(dir, { recursive: true, force: true });
            }
        }
    }
}
/**
 * The source item whose expansion holds an unmarked impl, a derive's or a macro's: the region from that item's mark to
 * the next source item's mark in the same module, the impl's module, holds the impl, and the two items are written one
 * after the other in one file. Only items directly in a module count, never one in a body. An impl in no such region,
 * or between marks that aren't neighbours in the source (a mark a macro dropped, or out of order), has none.
 */
function regions(sites, marks, code) {
    // The order of the items written directly in each module of each source file, each with its marker item.
    const order = new Map();
    const lasts = new Map();
    for (const source of new Set(sites.map(site => site.source))) {
        const own = [...sites.entries()].filter(([, site]) => site.source === source && site.kind === "item").sort(([, a], [, b]) => a.at - b.at);
        const places = placesOf(source.code, own.map(([, site]) => site.at));
        for (const [index, site] of own) {
            const file = `${source.path}\0${places.get(site.at).modules.join("::")}`;
            const position = lasts.has(file) ? lasts.get(file) + 1 : 0;
            lasts.set(file, position);
            order.set(index, { file, position });
        }
    }
    const macros = macroDefinitions(code);
    const shown = marks.filter(mark => order.has(mark.index) && !macros.some(macro => macro.start <= mark.at && mark.at < macro.end));
    const places = placesOf(code, shown.map(mark => mark.at));
    // Each module's marker items in the expansion, in order.
    const byModule = new Map();
    for (const mark of shown) {
        const place = places.get(mark.at);
        if (!place.direct)
            continue;
        const module = place.modules.join("::");
        if (!byModule.has(module))
            byModule.set(module, []);
        byModule.get(module).push(mark);
    }
    return (at, modules) => {
        const inModule = byModule.get(modules.join("::")) ?? [];
        let low = 0;
        let high = inModule.length;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (inModule[middle].at < at)
                low = middle + 1;
            else
                high = middle;
        }
        const before = inModule[low - 1];
        if (before === undefined)
            return undefined;
        let after = low;
        while (after < inModule.length && inModule[after].index === before.index)
            after++;
        const own = order.get(before.index);
        const next = inModule[after] === undefined ? undefined : order.get(inModule[after].index);
        if (next === undefined ? own.position !== lasts.get(own.file) : next.file !== own.file || next.position !== own.position + 1)
            return undefined;
        return { source: sites[before.index].source, line: sites[before.index].line, mark: before.at, index: before.index };
    };
}
/** A trait by its last segment with its type arguments, however its path is written: `Clone` for `::core::clone::Clone`. */
const traitKey = (trait) => {
    const path = trait.includes("<") ? trait.slice(0, trait.indexOf("<")) : trait;
    return `${path.split("::").at(-1)}${trait.slice(path.length)}`;
};
/** Rust's tokens, whitespace and its spans aside: what two expansions of the same tokens print alike. */
const tokens = (text) => text.replace(/\s+/g, " ").replace(/ (?=[^A-Za-z0-9_])|(?<=[^A-Za-z0-9_]) /g, "").trim();
/** The full path a type written in the module `module` (`app::handlers`) names, as far as its words tell. */
function typePath(written, module, crateName) {
    const path = withoutGenerics(written).replace(/^&\s*(?:mut\s+)?/, "").replace(/\s+/g, "");
    const segments = path.split("::");
    if (segments[0] === "")
        return rustName(segments.slice(1).join("::"));
    if (segments[0] === "crate")
        return rustName([crateName, ...segments.slice(1)].join("::"));
    let base = module.split("::");
    let at = 0;
    if (segments[0] === "self")
        at = 1;
    while (segments[at] === "super") {
        base = base.slice(0, -1);
        at++;
    }
    return rustName([...base, ...segments.slice(at)].join("::"));
}
/**
 * Each name a `use … as <name>` anywhere in masked Rust `code` gives, with every name it was given for, followed through
 * renames of renames: the only way code gives a trait another name.
 */
function traitRenames(code) {
    const given = new Map();
    for (const use of code.matchAll(/\buse\b([^;]*);/g)) {
        for (const rename of use[1].matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s+as\s+([A-Za-z_][A-Za-z0-9_]*)/g)) {
            if (!given.has(rename[2]))
                given.set(rename[2], new Set());
            given.get(rename[2]).add(rename[1]);
        }
    }
    const names = (name, seen = new Set()) => {
        if (seen.has(name))
            return seen;
        seen.add(name);
        for (const original of given.get(name) ?? [])
            names(original, seen);
        return seen;
    };
    return new Map([...given.keys()].map(name => [name, names(name)]));
}
/** The last place before `at` in `code` that isn't whitespace, or -1. */
function lastNonSpace(code, at) {
    let back = at - 1;
    while (back >= 0 && /\s/.test(code[back]))
        back--;
    return back;
}
/**
 * Where the marker item of each item written directly in a module of `source` goes (`insert`), for the item whose head
 * is at `at`. It goes after the item before it and after any doc comment for the module itself (`//!`, `/*!`) in
 * between, since rustc reads those only before the module's first item. It goes before the item's own outer attributes
 * and `///` docs. An item in a `macro_rules!` body has none.
 */
function itemMarkPlaces(source) {
    const code = source.code;
    const bodies = macroDefinitions(code);
    const heads = itemHeads(code).filter(at => !bodies.some(body => body.start <= at && at < body.end));
    const placed = placesOf(code, heads);
    const moduleDocs = source.comments.filter(comment => /^(?:\/\/!|\/\*!)/.test(comment.text));
    const places = [];
    for (const head of heads) {
        if (!placed.get(head).direct)
            continue;
        // Past the item's outer attributes, and its doc comments, which the masked code holds as spaces.
        let start = head;
        for (;;) {
            const back = lastNonSpace(code, start);
            if (back < 0 || code[back] !== "]")
                break;
            let depth = 0;
            let open = back;
            for (; open >= 0; open--) {
                if (code[open] === "]")
                    depth++;
                else if (code[open] === "[" && --depth === 0)
                    break;
            }
            const hash = lastNonSpace(code, open);
            if (hash < 0 || code[hash] !== "#")
                break;
            start = hash;
        }
        let insert = lastNonSpace(code, start) + 1;
        // The last module doc comment that ends before the item's attributes, in source order: when it starts after the
        // item before it, it is the module's, and the marker follows it.
        let low = 0;
        let high = moduleDocs.length;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (moduleDocs[middle].end <= start)
                low = middle + 1;
            else
                high = middle;
        }
        const last = moduleDocs[low - 1];
        if (last !== undefined && last.start >= insert)
            insert = last.end;
        places.push({ at: head, insert });
    }
    return places;
}
/**
 * Every trait impl one target of the crate compiles, wherever it is written (a module, a function's body, a const
 * block), read from the build's expansion of a copy of the project in which each trait impl and each struct, enum and
 * union written in `sources` carries a mark with a nonce of this run. An impl with no mark is one a macro or a derive
 * wrote; a derive's follows the type it is on. The marks must come back as they went in: any other mark, or one written
 * outside a `macro_rules!` body that the expansion holds more than once, fails; a mark the expansion doesn't hold is an
 * impl the build leaves out (a test module's), or one a macro wrote again without its attributes, which then has no
 * mark and can't be placed. Each `#[automatically_derived]` impl is compared with what rustc's own derive writes for the
 * same type definition, as the build expands it, in a file of its own with nothing imported (referenceDerives); one it
 * equals is the compiler's only when rustc's record of the build's expansions shows the derive that writes it is rustc's
 * built-in one (writtenByBuiltin). `problems` say why, when that record can't be read, no impl is the compiler's.
 */
async function compiledImpls(crate, packageName, crateName, flags, edition, run, metadata, sources, packageDir) {
    const project = projectRootOf(crate);
    const nonce = randomBytes(8).toString("hex");
    // Each trait impl written in the sources carries a mark as an attribute; each item written directly in a module
    // (inside `verus!` too, whose braces hold the module's items) has a marker item of its own before it, after the item
    // before it, which no macro on it, and no cfg, can take away: a macro writes what it writes for an item after the
    // item's marker and before the next item's.
    const sites = [];
    for (const source of sources) {
        const code = source.code;
        const lines = lineIndex(source.text);
        const bodies = macroDefinitions(code);
        const inMacro = (at) => bodies.some(body => body.start <= at && at < body.end);
        const previous = (at) => lastNonSpace(code, at);
        for (const impl of traitImpls(source)) {
            // From `unsafe` or `default` before the `impl`, read backwards a word at a time.
            let at = impl.at;
            for (;;) {
                const back = previous(at);
                const word = wordEndingAt(code, back);
                if (word !== "unsafe" && word !== "default")
                    break;
                at = back + 1 - word.length;
            }
            let open = impl.at;
            while (open < code.length && code[open] !== "{" && code[open] !== ";")
                open++;
            const stop = code[open] === "{" ? closingBracket(code, open) : open + 1;
            sites.push({ kind: "site", source, at, stop, insert: at, line: lines.lineOf(at), end: lines.lineOf(stop), inMacro: inMacro(at) });
        }
        for (const { at, insert } of itemMarkPlaces(source)) {
            const line = lines.lineOf(at);
            sites.push({ kind: "item", source, at, stop: at, insert, line, end: line, inMacro: false });
        }
    }
    const build = buildFolders(crate, metadata);
    const copy = await copyBuild(build);
    try {
        // Each source as the copy holds it: its text there, and the marks put in it, by where in the source each goes.
        const copied = new Map();
        for (const source of new Set(sites.map(site => site.source))) {
            let text = source.text;
            const marks = [];
            // From the end, an impl's own mark before a marker item at one place, so the marker item comes first.
            const own = [...sites.entries()].filter(([, site]) => site.source === source).sort(([, a], [, b]) => b.insert - a.insert || (a.kind === "site" ? -1 : 1));
            for (const [index, site] of own) {
                const mark = site.kind === "site" ? `#[doc = "pdd-kit-site-${nonce}-${index}"] ` : `\n#[doc = "pdd-kit-item-${nonce}-${index}"] const _: () = ();\n`;
                text = `${text.slice(0, site.insert)}${mark}${text.slice(site.insert)}`;
                marks.push({ at: site.insert, length: mark.length });
            }
            await writeFile(copy.at(source.path), text);
            copied.set(copy.at(source.path), { source, text, marks: marks.reverse() });
        }
        const expanded = await plainExpansion(copy.at(crate), packageName, flags, run, metadata, crate);
        if (expanded.exit_code !== 0)
            return { error: lastChars(expanded.stderr.trim(), 600) };
        if (!expansionPrinted(expanded.stdout))
            return { error: "the plain build printed no expansion, so no impl it compiles can be read" };
        const seen = new Map();
        const marks = [];
        for (const match of expanded.stdout.matchAll(/pdd-kit-(?:site|item)-[A-Za-z0-9_-]*/g)) {
            const mark = new RegExp(`^pdd-kit-(site|item)-${nonce}-(\\d+)$`).exec(match[0]);
            if (mark === null || sites[Number(mark[2])]?.kind !== mark[1])
                return { error: `the expansion holds a mark this run didn't write, ${match[0]}, so where each impl is written can't be told` };
            seen.set(Number(mark[2]), (seen.get(Number(mark[2])) ?? 0) + 1);
            if (mark[1] === "item")
                marks.push({ at: match.index, index: Number(mark[2]) });
        }
        // Each mark comes back once at most, but an impl's in a `macro_rules!` body's, once per call.
        for (const [index, count] of seen)
            if (count > 1 && !sites[index].inMacro)
                return { error: `the ${sites[index].kind === "site" ? "impl" : "item"} written at ${relative(project, sites[index].source.path)}:${sites[index].line} comes back ${count} times, so where each impl is written can't be told` };
        const text = expanded.stdout;
        const mask = maskRust(text);
        const region = regions(sites, marks, mask.code);
        const given = traitRenames(mask.code);
        const impls = [];
        const derivedOf = new Map();
        const definitionsOf = new Map();
        for (const match of mask.code.matchAll(/(?<![A-Za-z0-9_])(?:struct|enum|union)\s+((?:r#)?[A-Za-z_][A-Za-z0-9_]*)/g)) {
            const name = unraw(match[1]);
            if (!definitionsOf.has(name))
                definitionsOf.set(name, []);
            definitionsOf.get(name).push(match.index);
        }
        const definitionPlaces = placesOf(mask.code, [...definitionsOf.values()].flat());
        for (const impl of implsIn(text, mask)) {
            const parts = implTrait(impl.head);
            const written = implTraitWritten(impl.head);
            if (parts === undefined || written === undefined)
                continue;
            const mark = new RegExp(`#\\[doc = "pdd-kit-site-${nonce}-(\\d+)"\\]`).exec(impl.attributes)?.[1];
            const derived = /#\[automatically_derived\]/.test(impl.attributes);
            const site = mark === undefined ? undefined : sites[Number(mark)];
            const compiled = {
                traits: [...given.get(parts.trait) ?? [parts.trait]].map(rustName), trait: written, self: typePath(parts.self, [crateName, ...impl.modules].join("::"), crateName), unsafe: parts.unsafe, derived,
                // The type as a reader names it: its full path, or as written when it is more than a path (`Box<P>`, `&T`).
                shown: /^[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*$/.test(implSelfWritten(impl.head) ?? "") ? typePath(parts.self, [crateName, ...impl.modules].join("::"), crateName) : implSelfWritten(impl.head),
                methods: impl.bodyAt < 0 ? 0 : functionCount(mask.code, impl.bodyAt, impl.end - 1),
                ...site === undefined ? {} : { site: { index: Number(mark), source: site.source, at: site.at, stop: site.stop, line: site.line, end: site.end, inMacro: site.inMacro } },
            };
            const owner = site === undefined ? region(impl.at, impl.modules) : undefined;
            if (owner !== undefined)
                compiled.region = { source: owner.source, line: owner.line };
            impls.push(compiled);
            // Compared with rustc's own derive only when it can be one: no source wrote its text (it has no mark), the edition
            // isn't 2015 (where `::core` can be the crate's own module), and it sits in the region of the struct, enum or union
            // it is for, defined in the same enclosing brace (no other item of that name can be there), whose source carries a
            // `#[derive(…)]`. Its definition is the last of that name after the region's marker.
            if (!derived || site !== undefined || owner === undefined || edition === "2015")
                continue;
            const name = unraw(withoutGenerics(parts.self).replace(/^&\s*(?:mut\s+)?/, "").trim().split("::").at(-1));
            const found = (definitionsOf.get(name) ?? []).filter(at => at > owner.mark && at < impl.at).at(-1);
            if (found === undefined || definitionPlaces.get(found).enclosing !== impl.enclosing)
                continue;
            const derives = deriveNames(sites[owner.index], name);
            if (!derives.length)
                continue;
            let start = found;
            while (start > 0 && !";{}".includes(mask.code[start - 1]))
                start--;
            let end = found + /^(?:struct|enum|union)\s+(?:r#)?[A-Za-z_][A-Za-z0-9_]*/.exec(mask.code.slice(found))[0].length;
            for (let depth = 0; end < mask.code.length; end++) {
                const char = mask.code[end];
                if (char === "(" || char === "[")
                    depth++;
                else if (char === ")" || char === "]")
                    depth--;
                else if (depth === 0 && char === "{") {
                    end = closingBracket(mask.code, end);
                    break;
                }
                else if (depth === 0 && char === ";") {
                    end++;
                    break;
                }
            }
            const definition = text.slice(start, end);
            if (!derivedOf.has(start))
                derivedOf.set(start, { definition, derives, name, site: sites[owner.index], impls: [] });
            derivedOf.get(start).impls.push({ impl: compiled, text: text.slice(impl.at, impl.end), at: impl.at });
        }
        const types = [...derivedOf.values()];
        const references = await referenceDerives(types.map(({ definition, derives }) => ({ definition, derives })), crate, edition, run);
        if ("error" in references)
            return references;
        for (const [index, { impls: derived }] of types.entries()) {
            const written = references.impls[index];
            for (const { impl, text: implText } of derived) {
                const reference = written.get(traitKey(impl.trait));
                if (reference !== undefined)
                    impl.reference = reference === recordFreeTokens(implText);
            }
        }
        const problems = [];
        // For each impl of a trait rustc's derive writes for its type, rustc's record of the same copy's expansions says
        // which macro wrote it: only one rustc's built-in derive wrote can be the compiler's, and for any other the account
        // names the macro that ran. That record comes with a second expansion of the copy, so each impl is matched with its
        // own in that expansion, in order and token for token, and the credit is decided from that one: its tokens and the
        // macro its `automatically_derived` comes from. When the two expansions don't hold the same derived impls, one for
        // one, none is credited and the account fails.
        const candidates = types.flatMap((type, index) => type.impls.filter(({ impl }) => impl.reference !== undefined).map(entry => ({ type, index, ...entry })));
        if (candidates.length) {
            const recorded = await plainExpansion(copy.at(crate), packageName, flags, run, metadata, crate, expansionRecord);
            const record = recorded.exit_code === 0 ? readHygiene(recorded.stdout) : undefined;
            const derivedHeads = (output, mask) => implsIn(output, mask).filter(head => /#\[automatically_derived\b/.test(head.attributes));
            const compared = derivedHeads(text, mask);
            const recordedHeads = record === undefined ? [] : derivedHeads(recorded.stdout);
            const key = (output, head, read) => `${head.modules.join("::")}\0${implTraitWritten(head.head)}\0${implSelfWritten(head.head)}\0${read(output.slice(head.at, head.end))}`;
            const same = record !== undefined && compared.length === recordedHeads.length && compared.every((head, index) => key(text, head, part => recordFreeTokens(part)) === key(recorded.stdout, recordedHeads[index], part => recordFreeTokens(part)));
            const why = recorded.exit_code !== 0 ? `rustc stopped: ${lastChars(recorded.stderr.trim(), 600)}`
                : record === undefined ? "rustc printed no record of its expansions that reads as one"
                    : !same ? "the expansion rustc recorded doesn't hold the derived impls the account compared, one for one and token for token"
                        : references.writers === undefined ? `rustc's record of its own derives in a file with nothing imported can't be read: ${references.unread}`
                            : undefined;
            if (why !== undefined)
                problems.push(`UNREAD ${packageName} ${flags.join(" ")}: which macro wrote each derived impl is unknown, so none is trusted as the compiler's: ${why}`);
            // Each impl compared, by where it is, with its own in the expansion rustc recorded.
            const recordedOf = new Map();
            if (why === undefined)
                for (const [index, head] of compared.entries())
                    recordedOf.set(head.at, recordedHeads[index]);
            const proven = writtenByBuiltin(record, copy.at(crate), copied, packageDir);
            for (const { type, index, impl, at } of candidates) {
                const writer = references.writers?.[index]?.get(traitKey(impl.trait));
                const own = recordedOf.get(at);
                // The evidence comes from the one expansion rustc recorded: the impl there is what the built-in writes, token for
                // token, and the macro that wrote it, from its own `automatically_derived`.
                impl.builtin = why !== undefined ? { refused: why }
                    : writer === undefined || own === undefined ? { refused: "rustc's record doesn't say which of its derives writes it" }
                        : impl.reference === true && recordFreeTokens(recorded.stdout.slice(own.at, own.end)) !== references.impls[index].get(traitKey(impl.trait)) ? { refused: "the impl in the expansion rustc recorded isn't what rustc's built-in derive writes, token for token" }
                            : proven(type.site, type.name, writer, derivingExpansion(own.attributes, record));
            }
        }
        return { impls, problems };
    }
    finally {
        await copy.remove();
    }
}
/**
 * The derives the source writes on the struct, enum or union `name` that the item `site` is: each entry of each
 * `#[derive(…)]` of its attributes, with where it is written, and none when the item isn't that type.
 */
function deriveEntriesOf(site, name) {
    const code = site.source.code;
    let at = site.at;
    const space = () => { while (at < code.length && /\s/.test(code[at]))
        at++; };
    // A word, a raw identifier's `r#` included.
    const word = () => {
        const start = at;
        if (code.startsWith("r#", at))
            at += 2;
        while (at < code.length && /[A-Za-z0-9_]/.test(code[at]))
            at++;
        return code.slice(start, at);
    };
    let keyword = word();
    if (keyword === "pub") {
        space();
        if (code[at] === "(")
            at = closingBracket(code, at);
        space();
        keyword = word();
    }
    space();
    if (!["struct", "enum", "union"].includes(keyword) || unraw(word()) !== unraw(name))
        return [];
    return deriveEntries(code, site.insert, site.at);
}
/** An identifier without its raw prefix: rustc prints `r#Name` as `Name` where `Name` isn't a keyword, and `r#type` as written. */
const unraw = (name) => name.replace(/^r#/, "");
/**
 * The names of the derives the source writes on the type `name` that the item `site` is (see deriveEntriesOf), a bare
 * one or one under `core::` or `std::` by its last segment. Another path names a proc macro's derive, never rustc's.
 */
function deriveNames(site, name) {
    const names = deriveEntriesOf(site, name).map(entry => entry.path.replace(/^::/, "").split("::")).filter(segments => segments.length === 1 || segments[0] === "core" || segments[0] === "std").map(segments => segments.at(-1));
    return [...new Set(names.filter(Boolean))];
}
/**
 * What rustc's own derive writes for each type definition in `types`, by the trait each impl is of (as written, with its
 * type arguments), in tokens: each definition, as the build expanded it, goes in a module of its own in a file with
 * nothing imported, under `#[derive(…)]` with the names of the traits its impls are of, which rustc expands as the
 * build did (the same toolchain, Verus's, as plainExpansion uses, run in the crate's folder, and edition; the definition
 * already has its cfgs applied).
 * A name rustc has no derive of (a byproduct such as `StructuralPartialEq`, or a proc macro's) is left out, and rustc's
 * own derives write what they write beside it. Names that don't resolve in the file (the definition's field types) don't
 * stop the expansion. Each impl is held as its tokens, its literals as written (see recordFreeTokens). `writers` says, by the same trait, which of rustc's derives wrote each impl, read
 * from rustc's record of the same file's expansions; when that record can't be read, `unread` says why.
 */
async function referenceDerives(types, crate, edition, run) {
    if (!types.length)
        return { impls: [], writers: [] };
    const scratch = await mkdtemp(join(tmpdir(), "pdd-kit-verus-derive-"));
    const verus = await verusToolchain(run, crate);
    const env = { RUSTC_BOOTSTRAP: "1", ..."toolchain" in verus ? { RUSTUP_TOOLCHAIN: verus.toolchain } : {} };
    try {
        let refused = new Set();
        for (let attempt = 0; attempt < 2; attempt++) {
            const file = types.map((type, index) => `mod pdd_kit_reference_${index} {\n#[derive(${type.derives.filter(name => !refused.has(name)).join(", ")})]\n${type.definition}\n}\n`).join("\n");
            await writeFile(join(scratch, "reference.rs"), file);
            const expand = (print) => run(["rustc", "--edition", edition, "--crate-type", "lib", "--crate-name", "pdd_kit_reference", ...print, join(scratch, "reference.rs")], { cwd: crate, timeoutMs: quickTimeoutMs, env });
            const expanded = await expand(["-Zunpretty=expanded"]);
            if (!expansionPrinted(expanded.stdout))
                return { error: `rustc printed no expansion of the reference derives: ${lastChars(expanded.stderr.trim(), 600)}` };
            const unknown = new Set([...expanded.stderr.matchAll(/cannot find derive macro `([A-Za-z_][A-Za-z0-9_]*)`/g)].map(match => match[1]));
            if (unknown.size && attempt === 0) {
                refused = unknown;
                continue;
            }
            const impls = types.map(() => new Map());
            const mask = maskRust(expanded.stdout);
            for (const impl of implsIn(expanded.stdout, mask)) {
                const index = /^pdd_kit_reference_(\d+)$/.exec(impl.modules[0] ?? "")?.[1];
                const trait = implTraitWritten(impl.head);
                if (index === undefined || trait === undefined || !/#\[automatically_derived\]/.test(impl.attributes))
                    continue;
                impls[Number(index)].set(traitKey(trait), recordFreeTokens(expanded.stdout.slice(impl.at, impl.end)));
            }
            // The same file again, with rustc's record of its expansions: the derive each impl's `automatically_derived` comes from.
            const recorded = await expand(expansionRecord);
            const record = readHygiene(recorded.stdout);
            if (record === undefined)
                return { impls, unread: `rustc printed no record of them: ${lastChars(recorded.stderr.trim(), 600)}` };
            const writers = types.map(() => new Map());
            for (const impl of implsIn(recorded.stdout)) {
                const index = /^pdd_kit_reference_(\d+)$/.exec(impl.modules[0] ?? "")?.[1];
                const trait = implTraitWritten(impl.head);
                const derive = derivingExpansion(impl.attributes, record);
                const attribute = derive?.parent === undefined ? undefined : record.expansions[derive.parent];
                if (index === undefined || trait === undefined || derive?.kind !== "Derive" || derive.macro === undefined || attribute?.kind !== "Attr" || attribute.macro === undefined)
                    continue;
                writers[Number(index)].set(traitKey(trait), { name: derive.name, identity: derive.macro.identity, path: derive.macro.path, attribute: attribute.macro.identity });
            }
            return { impls, writers };
        }
        return { error: "rustc's derives couldn't be expanded" };
    }
    finally {
        await rm(scratch, { recursive: true, force: true });
    }
}
/**
 * Whether the macro that wrote a derived impl (`producer`, from rustc's record of an expansion of the copy, see
 * compiledImpls) is rustc's built-in derive, written on the type itself: for the type `name` that the item `site` is,
 * and the derive of rustc's that writes the impl's trait in the reference file (`writer`), the producer must be a
 * derive rustc ran from the very place in the source of an entry of the type's `#[derive(…)]` by that name, written
 * there as rustc ran it, the macro rustc means by that name where nothing is imported, under the `derive` attribute it
 * means there, invoked from around the entry; and no other attribute macro ran from a place around that entry. So a
 * derive of that name imported from elsewhere (`use other::Clone;`), one defined in the crate, another of rustc's
 * renamed to it, a `derive` attribute of another macro's (even one that hands rustc's built-in its tokens placed where
 * the code wrote them), and a derive a `macro_rules!` body writes are never the built-in. The record names places in
 * the copy (`copied`, by each file's path there, from `copyCrate`, the crate's own folder there), which are read back
 * as places in the sources through the marks the copy put in each. It says the derive's place, named from
 * `packageDir`, and the built-in's path, or why the producer isn't the built-in.
 */
function writtenByBuiltin(record, copyCrate, copied, packageDir) {
    const indexes = new Map();
    /** The copied file rustc names `file`: as given when absolute, else below the crate's folder in the copy or a folder above it. */
    const copiedFile = (file) => {
        if (isAbsolute(file))
            return copied.has(file) ? file : undefined;
        for (let at = copyCrate;; at = dirname(at)) {
            if (copied.has(join(at, file)))
                return join(at, file);
            if (at === dirname(at))
                return undefined;
        }
    };
    /**
     * Where in the sources an expansion was invoked: the source, and the offsets there of the first and the past-last
     * character, read from the copy's place by taking away the marks put before it; none when it is in no copied file or
     * in a mark.
     */
    const placeOf = (expansion) => {
        const call = expansion?.call;
        const path = call === undefined ? undefined : copiedFile(call.file);
        if (call === undefined || path === undefined)
            return undefined;
        const file = copied.get(path);
        if (!indexes.has(path))
            indexes.set(path, { offsetOf: lineIndex(file.text).offsetOf, back: unmarkedOffset(file.marks) });
        const { offsetOf, back } = indexes.get(path);
        const [from, to] = [offsetOf(...call.from), offsetOf(...call.to)];
        const start = from < 0 ? undefined : back(from);
        const end = to < 1 ? undefined : back(to - 1);
        return start === undefined || end === undefined ? undefined : { source: file.source, start, end: end + 1, root: call.root };
    };
    // Each attribute macro rustc ran from a place in the sources, to find those of another macro around a derive.
    const attributeMacros = aroundIndex((record?.expansions ?? []).flatMap(expansion => {
        const place = expansion?.kind === "Attr" && expansion.call?.root ? placeOf(expansion) : undefined;
        return place === undefined ? [] : [{ file: place.source.path, start: place.start, end: place.end, value: expansion }];
    }), expansion => expansion.macro?.identity);
    const sourceLines = new Map();
    return (site, name, writer, producer) => {
        if (!sourceLines.has(site.source))
            sourceLines.set(site.source, lineIndex(site.source.text));
        const lines = sourceLines.get(site.source);
        const where = (entry) => `#[derive(${entry.path})] at ${relative(packageDir, site.source.path).split(sep).join("/")}:${lines.lineOf(entry.start)}`;
        const named = deriveEntriesOf(site, name).filter(entry => entry.name === writer.name);
        // Another attribute macro around a derive of that name could hand rustc's built-in derive tokens placed where the
        // code wrote the derive, and so pass for it.
        for (const entry of named) {
            const other = attributeMacros(site.source.path, entry.start, entry.end, writer.attribute);
            if (other !== undefined)
                return { refused: `the attribute written around ${where(entry)} ran ${other.value.macro === undefined ? "no macro rustc found" : other.value.macro.path}, not rustc's built-in derive` };
        }
        if (producer === undefined || producer.kind !== "Derive")
            return { refused: producer === undefined ? "rustc's record doesn't say which macro wrote it" : `rustc's record shows ${producer.macro === undefined ? "a macro" : producer.macro.path} wrote it, not a derive` };
        const at = placeOf(producer);
        const entry = at === undefined || at.source !== site.source ? undefined : named.find(found => found.start === at.start && found.end === at.end);
        if (entry === undefined)
            return { refused: `rustc's record shows the derive ${producer.name} that wrote it isn't a #[derive(${writer.name})] the type's source writes${at?.root === false ? ", as a macro wrote it" : ""}` };
        if (!at.root)
            return { refused: `rustc's record shows a macro wrote ${where(entry)}` };
        if (producer.name !== entry.path || producer.macro?.identity !== writer.identity)
            return { refused: `rustc ran ${producer.macro === undefined ? "no macro it found" : producer.macro.path} for ${where(entry)}, not its built-in ${writer.path}` };
        const attribute = producer.parent === undefined ? undefined : record?.expansions[producer.parent];
        const around = placeOf(attribute);
        if (attribute?.kind !== "Attr" || attribute.macro?.identity !== writer.attribute || around === undefined || !around.root || around.source !== site.source || around.start > entry.start || entry.end > around.end) {
            return { refused: `the derive attribute that ran ${where(entry)} is ${attribute?.macro === undefined ? "no macro rustc found" : attribute.macro.path}${attribute?.macro?.identity === writer.attribute ? " invoked from another place" : ""}, not rustc's built-in derive written there` };
        }
        return { derive: `#[derive(${entry.path})]`, macro: writer.path, source: site.source, line: lines.lineOf(entry.start) };
    };
}
/** Whether masked Rust `code` holds an attribute that applies `lang = …`, each attribute read to its closing bracket. */
function langAttribute(code) {
    for (let at = code.indexOf("#"); at >= 0; at = code.indexOf("#", at + 1)) {
        let open = at + 1;
        while (/\s/.test(code[open] ?? ""))
            open++;
        if (code[open] !== "[")
            continue;
        const close = closingBracket(code, open);
        if (/\blang\s*=/.test(code.slice(open, close)))
            return true;
        at = close - 1;
    }
    return false;
}
/**
 * The traits rustc uses on its own, read from the standard library's source of the toolchain Verus runs on (rust-src,
 * which setup installs): each trait that carries a `#[lang = …]` item, on itself or on one of its methods, and each auto
 * trait. Code reaches their impls without naming them (an operator, a `for`, an `.await`, a drop, a thread), so an impl
 * of one that Verus doesn't check is trust. Read once per run; why it can't be read when it can't.
 */
const rustcTraits = new Map();
async function langTraits(run, cwd) {
    const verus = await verusToolchain(run, cwd);
    if ("error" in verus)
        return verus;
    const { toolchain } = verus;
    if (!rustcTraits.has(toolchain))
        rustcTraits.set(toolchain, (async () => {
            const printed = await run(["rustc", "--print", "sysroot"], { cwd, timeoutMs: quickTimeoutMs, env: { RUSTUP_TOOLCHAIN: toolchain } });
            const sysroot = printed.stdout.trim();
            if (printed.exit_code !== 0 || !isAbsolute(sysroot))
                return { error: `\`rustc --print sysroot\` for ${toolchain} exits ${printed.exit_code ?? "with no code"} and prints ${JSON.stringify(sysroot)}, not a folder: ${lastChars(printed.stderr.trim(), 300)}` };
            const library = join(sysroot, "lib", "rustlib", "src", "rust", "library");
            const crates = await Promise.all(["core", "alloc", "std"].map(async (crate) => ({ crate, files: await rustSources(join(library, crate, "src")) })));
            const empty = crates.filter(entry => !entry.files.length).map(entry => entry.crate);
            if (empty.length)
                return { error: `the standard library's source of ${toolchain} (${empty.join(", ")}) isn't installed in ${library}: run \`rustup component add rust-src --toolchain ${toolchain}\`` };
            const files = crates.flatMap(entry => entry.files);
            const traits = new Set();
            const found = new Map();
            for (const file of files) {
                const text = await readFile(file, "utf8");
                if (!/\btrait\b/.test(text))
                    continue;
                const { code } = maskRust(text);
                for (const match of code.matchAll(/\b(auto\s+)?trait\s+([A-Za-z_][A-Za-z0-9_]*)\b[^;{]*\{/g)) {
                    const open = match.index + match[0].length - 1;
                    const body = code.slice(open, closingBracket(code, open));
                    // The trait's own attributes: what lies between the item before it (or the block it opens) and the keyword,
                    // comments and literals blanked, so a brace or a semicolon there is code.
                    const before = code.slice(0, match.index);
                    const attributes = before.slice(Math.max(before.lastIndexOf(";"), before.lastIndexOf("}"), before.lastIndexOf("{")) + 1);
                    // `#[lang = …]`, or a `cfg_attr` that applies it, on the trait or on one of its items.
                    if (match[1] !== undefined || langAttribute(attributes) || langAttribute(body)) {
                        traits.add(rustName(match[2]));
                        const crate = relative(library, file).split(sep)[0];
                        const counts = found.get(crate) ?? { lang: 0, auto: 0 };
                        if (match[1] !== undefined)
                            counts.auto++;
                        else
                            counts.lang++;
                        found.set(crate, counts);
                    }
                }
            }
            // A whole source has lang-item and auto traits in core, and lang-item or auto traits in std: one that hasn't is cut short.
            const core = found.get("core");
            if (!core?.lang || !core.auto || !(found.get("std")?.lang || found.get("std")?.auto))
                return { error: `the standard library's source in ${library} has ${core?.lang ?? 0} lang-item and ${core?.auto ?? 0} auto trait(s) in core and ${(found.get("std")?.lang ?? 0) + (found.get("std")?.auto ?? 0)} in std, so it isn't whole, and the traits rustc uses on its own can't be told: run \`rustup component add rust-src --toolchain ${toolchain}\` again` };
            return traits;
        })());
    return rustcTraits.get(toolchain);
}
/** The place of offset `at` of `text`. */
const placeOf = (text, at) => {
    const lineStart = text.lastIndexOf("\n", at - 1) + 1;
    return { line: lineOf(text, at), column: Array.from(text.slice(lineStart, at)).length + 1 };
};
/** Whether place `a` comes at or before place `b`. */
const atOrBefore = (a, b) => a.line < b.line || (a.line === b.line && a.column <= b.column);
/**
 * The refuted proof-oriented tests in `text`, and each spelling of one the checks don't read. A refuted test is a test
 * function gated by exactly `#[cfg(pdd_refute = <literal>)]` (or `#[r#cfg(…)]`), one equality and nothing else: a `fn`
 * whose outer attributes, in any order, are that one and `#[test]` among others. Under `--cfg pdd_refute="<name>"` only
 * the items so gated change, so a verification error inside one is that test's. Its item runs from its first outer
 * attribute to its body's closing brace. The literal is read as rustc reads it, with comments allowed between `=` and it:
 * a plain string gives what is between its quotes, and a raw string (`r"…"`, `r#"…"#`) what is between its delimiters;
 * anything else (an escape, another kind of literal) is given as written, so refuteNameProblem refuses it. Every other
 * `pdd_refute = <string>` in the code is a spelling the checks don't read, given back so it is refused rather than left
 * out: in a cfg predicate of any other shape (`all(…)`, `not(…)`), on an item that isn't a test function, in a
 * `#[cfg_attr]`, an inner `#![cfg]`, a `cfg!` or another macro. A `pdd_refute` set to anything else (a
 * `let pdd_refute = …`) is code.
 */
function refutedItems(text) {
    const { code, literals } = maskRust(text);
    const outer = attributes(code).filter(attribute => !/^#\s*!/.test(code.slice(attribute.start, attribute.end)));
    /** The outer attributes around `attribute` that stand together before one item, only blanks between them. */
    const group = (attribute) => {
        const members = [attribute];
        for (let at = outer.indexOf(attribute); at > 0 && !code.slice(outer[at - 1].end, outer[at].start).trim(); at--)
            members.unshift(outer[at - 1]);
        for (let at = outer.indexOf(attribute); at < outer.length - 1 && !code.slice(outer[at].end, outer[at + 1].start).trim(); at++)
            members.push(outer[at + 1]);
        return members;
    };
    const items = [];
    const unsupported = [];
    const refuse = (at, written, why) => unsupported.push(`line ${lineOf(text, at)}: pdd_refute = ${written} ${why}, where the checks don't read it: write #[cfg(pdd_refute = "<name>")] and #[test] on the refuted test function itself`);
    for (const match of code.matchAll(/\bpdd_refute\s*=/g)) {
        const after = match.index + match[0].length;
        const literal = literals.find(entry => entry.start >= after);
        const written = literal === undefined || code.slice(after, literal.start).trim() ? undefined : text.slice(literal.start, literal.end);
        const gate = outer.find(attribute => attribute.start <= match.index && match.index < attribute.end && /^\s*(?:r#)?cfg\s*\(/.test(attribute.inner));
        if (gate === undefined) {
            if (written !== undefined && /^[bc]?r?#*"/.test(written))
                refuse(match.index, written, "outside an outer #[cfg(…)] attribute");
            continue;
        }
        const shown = written ?? text.slice(after, text.indexOf("\n", after) < 0 ? text.length : text.indexOf("\n", after)).trim();
        // The predicate is this one equality: with the literal blanked, nothing but `cfg(pdd_refute =` and `)`.
        if (written === undefined || !/^\s*(?:r#)?cfg\s*\(\s*pdd_refute\s*=\s*\)\s*$/.test(gate.inner)) {
            refuse(match.index, shown, "in a cfg predicate that isn't the single equality");
            continue;
        }
        const members = group(gate);
        const last = members[members.length - 1];
        const head = /^\s*(?:pub(?:\s*\([^)]*\))?\s+)?(?:(?:const|async|unsafe|extern(?:\s*"[^"]*")?|exec|proof|spec|open|closed|default)\s+)*fn\b/.exec(code.slice(last.end));
        const open = head === null ? -1 : code.indexOf("{", last.end + head[0].length);
        if (head === null || open < 0 || !members.some(attribute => /^\s*test\s*$/.test(attribute.inner))) {
            refuse(match.index, shown, "on an item that isn't a #[test] function");
            continue;
        }
        const raw = /^r(#*)"([^]*)"\1$/.exec(written);
        const plain = /^"([^"\\]*)"$/.exec(written);
        // The function's name is a Rust identifier, which may be any Unicode one (`fn vérifier`).
        const fn = /^\s*(?:r#)?([\p{XID_Start}_]\p{XID_Continue}*)/u.exec(code.slice(last.end + head[0].length))?.[1] ?? "";
        items.push({ name: raw?.[2] ?? plain?.[1] ?? written, fn, start: placeOf(text, members[0].start), end: placeOf(text, closingBracket(code, open) - 1) });
    }
    return { items, unsupported };
}
/** Whether two Rust identifiers are one, as rustc reads them: in Unicode's NFC form. */
const sameIdentifier = (a, b) => a.normalize("NFC") === b.normalize("NFC");
/**
 * What one run of a refuted test, enabled alone in one test target (`at`), came to. Each outcome is bound to the
 * package, the target and the test's own item (`items`, from its first attribute to its closing brace):
 * - Rejected only when all of these hold: the run failed (1 to 125); the Verus document of the target's crate (its
 *   functions named `<crate>::…`) counts an error and no VIR error; and a diagnostic of that package and cargo target,
 *   at the error level, has a primary span whose file, from the workspace root, is the item's file, and whose every
 *   character lies inside the item.
 * - Verified when the run exits 0, that document counts no error, and the one function the run's VIR log declares inside
 *   the item, in its file and named as the test's function, is among the document's functions: the contract allows the
 *   answer the test rules out.
 * - Absent when the run exits 0 with no error and its VIR log declares no such function: the target doesn't compile the
 *   test, so its run says nothing of it.
 * - Interrupted when the run couldn't run (126, 127) or a signal ended it: it judged nothing.
 * Anything else can't be told to be the test's own outcome: output the runner cut short or that can't be read, no VIR
 * log to tell which function is the test, two such functions, a VIR error, an error elsewhere.
 */
function judgeRefute(run, at, items) {
    const { read, exitCode } = run;
    if (exitCode === null || exitCode >= 126)
        return { verdict: "interrupted", why: exitCode === null ? "the run was stopped by a signal" : `the run exited ${exitCode}, a program that couldn't run` };
    if (run.truncated)
        return { verdict: "unattributed", why: "its output was more than the runner keeps, so it can't be read whole" };
    if (read.unread.length)
        return { verdict: "unattributed", why: `its output holds ${read.unread.length} record(s) that can't be read, each shown as UNREAD` };
    const { crate } = at;
    if (at.shared)
        return { verdict: "unattributed", why: `the run also builds another target of the package whose crate is ${crate}, and Verus's results name a crate, so this target's can't be told apart` };
    const documents = read.records.documents.filter(document => document.functions.some(name => name.startsWith(`${crate}::`)));
    if (documents.length !== 1)
        return { verdict: "unattributed", why: documents.length ? `Verus wrote ${documents.length} results for ${crate}` : `Verus wrote no results for ${crate}` };
    const document = documents[0];
    if (document.virError)
        return { verdict: "unattributed", why: "Verus stopped at a VIR error" };
    if (exitCode === 0 && document.errors !== 0)
        return { verdict: "unattributed", why: `the run exits 0 with ${document.errors} error(s)` };
    if (exitCode === 0) {
        if (run.functions === undefined) {
            return { verdict: "unattributed", why: run.logRefused
                    ? "the pinned Verus stops with no results when asked for a VIR log of this run (its log can't print some names, such as a non-ASCII identifier), so which of its functions is the test can't be told"
                    : "Verus wrote no VIR log that can be read, so which of its functions is the test can't be told" };
        }
        const declared = run.functions.filter(fn => fn.name.startsWith(`${crate}::`) && items.some(item => sameIdentifier(fn.name.split("::").at(-1), item.fn)
            && resolve(at.workspace, fn.file) === item.file && atOrBefore(item.start, fn) && atOrBefore(fn, item.end)));
        if (!declared.length)
            return { verdict: "absent", why: `Verus's VIR log for ${crate} declares no function of the test, so this target doesn't compile it` };
        if (declared.length > 1)
            return { verdict: "unattributed", why: `Verus's VIR log for ${crate} declares ${declared.length} functions of the test's name inside it` };
        const own = declared[0].name;
        return document.functions.includes(own) ? { verdict: "verified", why: "Verus verifies it" } : { verdict: "unattributed", why: `Verus's results for ${crate} don't list ${own}` };
    }
    if (document.errors === 0)
        return { verdict: "unattributed", why: `the run exits ${exitCode} with no verification error` };
    if (at.packageId === undefined)
        return { verdict: "unattributed", why: "cargo metadata gives the package no id, so its diagnostics can't be told from another package's" };
    const inside = read.records.diagnostics.some(diagnostic => diagnostic.level === "error" && diagnostic.packageId === at.packageId && diagnostic.target.name === at.target.name && diagnostic.target.kind.join() === at.target.kind.join()
        && diagnostic.spans.some(span => span.primary && items.some(item => resolve(at.workspace, span.file) === item.file
            && atOrBefore(item.start, { line: span.lineStart, column: span.columnStart }) && atOrBefore({ line: span.lineEnd, column: span.columnEnd }, item.end))));
    return inside ? { verdict: "rejected", why: "Verus rejects it, as it must" } : { verdict: "unattributed", why: `${document.errors} verification error(s), none of them inside the refuted test` };
}
/**
 * The test targets of a package whose refuted tests Verus runs, one at a time: its library's and each binary's unit
 * tests, and each integration test. `shared` is whether the run builds another target of the package whose crate has the
 * same name: a binary's or an integration test's run also builds the library, and an integration test's builds each
 * binary, and Verus's results name a crate, never a target, so those of two crates of one name can't be told apart.
 */
function refuteTargets(entry) {
    const isLib = (target) => target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind));
    const all = entry.targets ?? [];
    const sharedWith = (target, kinds) => all.some(other => other !== target && kinds(other) && crateNameOf(other.name) === crateNameOf(target.name));
    return [...all]
        .sort((a, b) => Number(isLib(b)) - Number(isLib(a)))
        .flatMap(target => isLib(target) ? [{ target, crate: crateNameOf(target.name), flags: ["--lib", "--profile", "test"], shared: false }]
        : target.kind.includes("bin") ? [{ target, crate: crateNameOf(target.name), flags: ["--bin", target.name, "--profile", "test"], shared: sharedWith(target, isLib) }]
            : target.kind.includes("test") ? [{ target, crate: crateNameOf(target.name), flags: ["--test", target.name], shared: sharedWith(target, other => isLib(other) || other.kind.includes("bin")) }] : []);
}
/**
 * The order of what a refuted test's runs came to, best first: a later one is what the test came to over all its runs.
 * A target that doesn't compile the test says nothing of it, so a test every target leaves out can't be judged.
 */
const verdictOrder = ["rejected", "absent", "interrupted", "unattributed", "verified"];
/**
 * Each refuted test of `items` enabled alone in each test target of the package `entry` at `crate`, until one target's
 * run rejects it (judgeRefute): its lines and problems as the account prints them, and what the runs came to over all
 * the tests: refuted when Verus rejected each; else verified when it verified one in a target that compiles it; else
 * unattributed when one's failure can't be told to be its own, or no target compiles one; else interrupted. `targetDir`, when given, is where cargo builds, cleaned of the package
 * before each run; else cargo builds where its environment says.
 */
async function refuteRuns(crate, entry, items, run, workspace, targetDir) {
    const lines = [];
    const problems = [];
    let outcome = "rejected";
    const targets = refuteTargets(entry);
    for (const name of [...new Set(items.map(item => item.name))].sort()) {
        const unusable = refuteNameProblem(name);
        if (unusable !== undefined) {
            problems.push(unusable);
            if (verdictOrder.indexOf("unattributed") > verdictOrder.indexOf(outcome))
                outcome = "unattributed";
            continue;
        }
        // Under --cfg pdd_refute="<name>" every item so gated changes: a name on two tests can't tell whose error it is.
        const named = items.filter(item => item.name === name);
        if (named.length > 1) {
            problems.push(`REFUTE NAME "${name}" names ${named.length} refuted tests (${named.map(item => `${relative(crate, item.file)} line ${item.start.line}`).join(", ")}): give each its own name, so Verus's error can be told to be one test's`);
            if (verdictOrder.indexOf("unattributed") > verdictOrder.indexOf(outcome))
                outcome = "unattributed";
            continue;
        }
        const reported = [];
        /** The runs whose output wasn't read whole (a record that can't be read, or cut short): with one, no outcome of the test's runs is taken as whole. */
        const partialRuns = [];
        let found;
        for (const { target, crate: crateName, flags, shared } of targets) {
            const dir = targetDir === undefined ? [] : ["--target-dir", targetDir];
            // In the C locale, as the reader reads what the tools print.
            const verify = async (verusArgs, functions) => {
                if (targetDir !== undefined)
                    await run(["cargo", "clean", "-p", entry.name, ...dir], { cwd: crate });
                const result = await run(["cargo", "verus", "verify", ...dir, "--fwd-verus-args-to", "roots", "-p", entry.name, ...flags, "--message-format=json", "--", "--cfg", `pdd_refute="${name}"`, "--output-json", ...verusArgs], { cwd: crate, env: { LC_ALL: "C" } });
                return { read: readVerusRun(result.stdout), truncated: result.stdout_truncated === true, exitCode: result.exit_code, functions: await functions?.() };
            };
            /** The run with a VIR log of its own, which tells which function is the test. */
            const logged = async () => {
                const logs = await mkdtemp(join(tmpdir(), "pdd-kit-verus-refute-"));
                try {
                    return await verify(["--log", "vir", "--log-dir", logs], () => readFile(join(logs, "crate.vir"), "utf8")
                        .then(text => readVirLog(text).functions.map(fn => ({ name: friendlyName(fn.path), file: fn.span.file, line: fn.span.line, column: fn.span.column ?? 1 })))
                        .catch(() => undefined));
                }
                finally {
                    await rm(logs, { recursive: true, force: true });
                }
            };
            // Each record a run's output holds that the reader can't read is a line of its own, never dropped or folded, and
            // so is an output the runner cut short; either way the run wasn't read whole.
            const unread = (run) => {
                for (const entry of run.read.unread)
                    problems.push(`UNREAD     ${flags.join(" ")} run of ${name}: ${entry}`);
                if (run.truncated)
                    problems.push(`INCOMPLETE ${flags.join(" ")} run of ${name}: its output was more than the runner keeps, so it wasn't read whole`);
                if (run.read.unread.length || run.truncated)
                    partialRuns.push(flags.join(" "));
            };
            let ran = await logged();
            unread(ran);
            // The pinned Verus's VIR printer stops on a name it can't print (a non-ASCII identifier) before it verifies
            // anything: the run fails with no log and no verification error counted. It runs once more without the log: its
            // error spans still tell a rejection, and a clean run is then one no function can be told to be the test of.
            const counted = ran.read.records.documents.some(document => document.errors > 0 && document.functions.some(fn => fn.startsWith(`${crateName}::`)));
            if (ran.functions === undefined && !counted && !ran.truncated && ran.exitCode !== null && ran.exitCode > 0 && ran.exitCode < 126) {
                ran = { ...await verify([]), logRefused: true };
                unread(ran);
            }
            const verdict = judgeRefute(ran, { packageId: entry.id, target, crate: crateName, workspace, shared }, named);
            if (verdict.verdict === "rejected") {
                found = "rejected";
                break;
            }
            reported.push(`${flags.join(" ")}: ${verdict.why}`);
            if (found === undefined || verdictOrder.indexOf(verdict.verdict) > verdictOrder.indexOf(found))
                found = verdict.verdict;
        }
        // A rejection in one target doesn't make up for a run whose output couldn't be read whole: the test isn't refuted,
        // as its UNREAD and INCOMPLETE lines already fail the account.
        if (found === "rejected" && partialRuns.length) {
            problems.push(`NOT REFUTED ${name}: Verus rejects it inside the test, but the output of its ${partialRuns.join(", ")} run couldn't be read whole (an UNREAD or INCOMPLETE line above), so its runs weren't read whole`);
            found = "unattributed";
        }
        else if (found === "rejected")
            lines.push(`refuted    ${name}  (Verus rejects it, as it must)`);
        else
            problems.push(`NOT REFUTED ${name}: with --cfg pdd_refute="${name}" Verus rejects it inside the test in no test target (${reported.join("; ") || "the package has none"}), so the contract allows the answer this test was written to rule out, or its failure can't be told to be the test's`);
        const came = found === undefined || found === "absent" ? "unattributed" : found;
        if (verdictOrder.indexOf(came) > verdictOrder.indexOf(outcome))
            outcome = came;
    }
    return { lines, problems, outcome: outcome === "rejected" ? "refuted" : outcome };
}
/**
 * Why Verus can't be run with the refuted test `name` (a `pdd_refute = "<name>"`), or undefined when it can: the name is
 * a Rust identifier, ASCII letters, digits and _, not starting with a digit, so `--cfg pdd_refute="<name>"` reads it as
 * written, as one argument or one shell word.
 */
const refuteNameProblem = (name) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? undefined
    : `REFUTE NAME ${JSON.stringify(name)}: a refuted test's name in #[cfg(pdd_refute = "<name>")] must be a Rust identifier (ASCII letters, digits and _, not starting with a digit), so Verus reads --cfg pdd_refute="<name>" as written: rename it`;
/**
 * Each proof-oriented test of the crate (a `#[test]` the verifier proves, marked `pdd_spot`) verified in every test
 * target the package has (its library's and each binary's unit tests, `--profile test`, and each integration test),
 * one at a time with `--log vir`, so the trust items in test code join the account and an `assume` there fails it as
 * anywhere; and each refuted one (`#[cfg(pdd_refute = "<name>")]`, off by default) enabled alone, which Verus must
 * reject in some test target: a refuted test that verifies means the contract allows an answer it was meant to rule out.
 */
async function proofTests(crate, entry, sources, run, verusVersion, metadata) {
    const packageName = entry.name;
    const refuted = sources.map(source => ({ source, ...refutedItems(source.text) }));
    const unsupported = refuted.flatMap(({ source, unsupported: lines }) => lines.map(line => `REFUTE FORM ${source.path} ${line}`));
    const gated = refuted.flatMap(({ source, items: found }) => found.map(item => ({ ...item, file: source.path })));
    const refutes = [...new Set(gated.map(item => item.name))].sort();
    if (!refutes.length && !unsupported.length && !sources.some(source => /\bpdd_spot\b/.test(source.text)))
        return { lines: [], problems: [], items: [], complete: true };
    const isLib = (target) => target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind));
    const testTargets = [...entry.targets ?? []]
        .sort((a, b) => Number(isLib(b)) - Number(isLib(a)))
        .flatMap(target => isLib(target) ? [{ name: crateNameOf(target.name), flags: ["--lib", "--profile", "test"] }]
        : target.kind.includes("bin") ? [{ name: crateNameOf(target.name), flags: ["--bin", target.name, "--profile", "test"] }]
            : target.kind.includes("test") ? [{ name: crateNameOf(target.name), flags: ["--test", target.name] }] : []);
    const lines = [];
    const problems = [...unsupported];
    const items = [];
    let complete = true;
    for (const { name, flags } of testTargets) {
        const account = await targetAccount(crate, packageName, name, flags, run, verusVersion, accountTarget(crate, metadata), [], projectRootOf(crate), metadata);
        lines.push(...account.lines);
        problems.push(...account.problems ?? []);
        if (account.items === undefined)
            complete = false;
        else
            items.push(...account.items);
        if (account.exit !== 0 || account.errors !== 0)
            problems.push(`SPOTS FAIL ${packageName} ${flags.join(" ")}: with its tests compiled, the crate doesn't verify, so a proof-oriented test's answer doesn't follow from the contracts: ${lastChars(account.output.trim(), 800)}`);
    }
    if (gated.length) {
        const refuted = await refuteRuns(crate, entry, gated, run, metadata.workspace_root ?? crate, accountTarget(crate, metadata));
        lines.push(...refuted.lines);
        problems.push(...refuted.problems);
    }
    return { lines, problems, items, complete };
}
/** The `-C` keys of rustflags that change only how code is generated or which warnings rustc gives, never what it compiles. */
const codegenKeys = new Set(["target-cpu", "opt-level", "debuginfo", "codegen-units", "split-debuginfo", "strip", "force-frame-pointers", "incremental", "lto"]);
/**
 * The keys of a cargo profile that change only how code is generated, as {@link codegenKeys} does, and `overflow-checks`
 * when it keeps them on: any other (`panic`, `rpath`, `debug-assertions`, overflow checks off) changes how the code runs.
 */
const profileKeys = new Set(["inherits", "opt-level", "debug", "split-debuginfo", "strip", "codegen-units", "incremental", "lto", "trim-paths"]);
/**
 * Whether a link argument only picks a standard linker or one of its plain options: any other can put other code in the
 * shipped binary at link time (`-Wl,--wrap=f`, `--defsym`, a linker script, an object or an archive on the link line).
 */
const plainLinkArg = (arg) => /^(?:-fuse-ld=(?:lld|mold|gold|bfd)|-Wl,-O1|-Wl,--as-needed|-Wl,-z,(?:relro|now)|-Wl,--compress-debug-sections=[a-z-]+|-Wl,--build-id(?:=[a-z0-9]+)?)$/.test(arg);
/** Whether a linker is a standard one named bare, as PATH finds it, and no path to a program of the project's or anyone's. */
const plainLinker = (linker) => /^(?:cc|gcc|clang(?:-\d+)?|ld\.lld|mold|lld-link|rust-lld|link)(?:\.exe)?$/i.test(linker);
/**
 * The programs the build runs by their names, which PATH finds: cargo, rustup and the toolchain it proxies, a C compiler
 * and the linker (the default `cc` or `link.exe`, a configured one, the `ld.<name>` of `-fuse-ld`), and Verus, its
 * driver and its solver.
 */
const toolchainProgram = /^(?:cc|c\+\+|gcc|g\+\+|clang(?:\+\+)?(?:-\d+)?|ld(?:\..+)?|lld(?:-link)?|ld64\.lld|mold|collect2|as|ar|link|rust-lld|cargo(?:-.+)?|rustc|rustdoc|rustup|verus|rust_verify|z3)$/i;
/**
 * Why the rustflags `flags` can make rustc compile other code than cargo metadata shows, each flag that can, named with
 * where it was set (`where`, given the flag's index), or nothing when every one is a lint flag (`-D`, `-W`, `-A`, `-F`,
 * `--cap-lints`), a `-C` key that changes only code generation (`target_cpu` as `target-cpu`), or a plain link argument
 * or linker (see plainLinkArg, plainLinker).
 */
function rustflagProblems(flags, where, label = "CONFIG") {
    const problems = [];
    let first = 0;
    const refuse = (flag, why) => problems.push(`BUILD ${label} ${where(first)}: \`${flag}\` ${why}, so what Verus checked may not be what rustc builds or what ships`);
    for (let at = 0; at < flags.length; at++) {
        first = at;
        const flag = flags[at];
        const lint = /^(?:-[DWAF]|--(?:deny|warn|allow|forbid|cap-lints))(=?)(.*)$/.exec(flag);
        if (lint) {
            if (lint[1] === "" && lint[2] === "")
                at++;
            continue;
        }
        const codegen = /^(?:-C|--codegen)(=?)(.*)$/.exec(flag);
        if (codegen === null) {
            // An option given its value as the next word, `--cfg evil` or `-L dir`, is one flag.
            const shown = /^(?:-[A-Za-z]|--[a-z-]+)$/.test(flag) && flags[at + 1] !== undefined && !flags[at + 1].startsWith("-") ? `${flag} ${flags[++at]}` : flag;
            refuse(shown, /^--extern|^-L|^--sysroot|^--cfg|^-Z/.test(flag) ? "hands rustc a crate, a search path, a standard library, a cfg or an unstable option cargo metadata doesn't show" : "is a flag that can change what rustc compiles");
            continue;
        }
        const option = codegen[1] === "" && codegen[2] === "" ? flags[++at] ?? "" : codegen[2];
        const [written, value = ""] = option.split(/=(.*)/s);
        const key = written.replaceAll("_", "-");
        if (codegenKeys.has(key))
            continue;
        if (key === "link-arg" && plainLinkArg(value))
            continue;
        if (key === "link-args" && value.split(/\s+/).filter(Boolean).every(plainLinkArg))
            continue;
        if (key === "linker" && plainLinker(value))
            continue;
        refuse(`-C ${option}`, key === "link-arg" || key === "link-args" ? "can put other code in the binary at link time" : key === "linker" ? "links with a program other than a standard linker" : "changes what rustc compiles, or how it behaves at run time");
    }
    return problems;
}
/**
 * The variables the account's own commands take from the caller's environment, and nothing more: where the user's home
 * and Rust's homes are and which of its toolchains runs (RUSTUP_TOOLCHAIN, as the build that ships runs it; buildConfigProblems
 * checks where it really is), the locale, the temporary folder, Windows' own, and the network's (a proxy, certificates, a
 * registry's token), which change no byte of a locked crate. PATH is rebuilt and VERUS_Z3_PATH set (see buildEnvironment).
 */
const passedVariables = /^(?:HOME|USER|LOGNAME|USERNAME|LANG|TMPDIR|TMP|TEMP|SystemRoot|SYSTEMROOT|SystemDrive|windir|ComSpec|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|ProgramData|ProgramFiles|ProgramFiles\(x86\)|ProgramW6432|CommonProgramFiles|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|OS|HTTPS?_PROXY|https?_proxy|NO_PROXY|no_proxy|SSL_CERT_FILE|SSL_CERT_DIR|SSH_AUTH_SOCK|CARGO_HOME|RUSTUP_HOME|RUSTUP_TOOLCHAIN|CARGO_REGISTRY_TOKEN|CARGO_REGISTRIES_[A-Z0-9_]+_TOKEN|CARGO_(?:HTTP|NET)_[A-Z0-9_]+)$/;
/**
 * The environment a crate's account runs in, and what in the caller's environment `env` would make the build that ships
 * there other than what Verus checked (see the trust boundary at the top of this module). `env` in the result is the
 * whole environment of every command the account runs (see accountRunner): only {@link passedVariables}; PATH with only
 * the caller's folders that are trusted (trustedFolders), never one in the project or the
 * temporary folder (`untrusted`, where committed files and a run's own copies are); and VERUS_Z3_PATH naming the Z3
 * beside the Verus that PATH finds, the real program with its links followed. So nothing else the caller has (a Z3 of its
 * own, a loader, compiler or linker search path, flags, a program of its own) reaches cargo, rustc, Verus, Z3 or the
 * linker. The problems are what the build that ships, in the caller's environment, would run otherwise: each program it
 * runs by name (see toolchainProgram) that the caller's PATH finds, with its links followed, outside the trusted folders,
 * or in a folder of the project or the temporary folder, as the folder PATH names or the program it links to, with no
 * exemption; CARGO_HOME or RUSTUP_HOME in the project; a VERUS_Z3_PATH naming another Z3; and each variable that hands
 * rustc, a C compiler, the linker or the loader other code, flags or programs.
 */
function buildEnvironment(crate, verusVersion, env = process.env, platform = process.platform) {
    const problems = [];
    const lines = [];
    const windows = platform === "win32";
    // The caller's temporary folder, as os.tmpdir() reads it from the environment.
    const temporary = (windows ? env.TEMP || env.TMP : env.TMPDIR || env.TMP || env.TEMP) || tmpdir();
    const untrusted = [...new Set([projectRootOf(crate), crate, temporary].map(realPath))];
    const inside = (folder) => under(folder, untrusted);
    const trusted = trustedFolders(env, platform).filter(folder => !inside(folder));
    const isTrusted = (file) => under(file, trusted) && !inside(file);
    const pathName = Object.keys(env).find(name => name.toUpperCase() === "PATH") ?? "PATH";
    const entries = (env[pathName] ?? "").split(delimiter);
    // Each program the build runs by name, as each program that starts one finds it. On POSIX every one of them (execvp,
    // posix_spawnp, Rust's Command, Node's child_process, a shell) runs the first executable file of that name on PATH. On
    // Windows they don't agree: Rust's Command takes `<name>.exe` only, cmd and PowerShell take PATHEXT's extensions in its
    // order (PowerShell `.ps1` too), Node's child_process `.com` or `.exe`, and cmd and Node look in the current folder,
    // the crate's, before PATH. So on Windows every file any of them could take there is held to it, wherever on PATH.
    const fix = (folder) => `install it under ${trusted.join(", ")}, or take ${folder} off PATH`;
    // On Windows cmd and Node look in the current folder, the crate's, before PATH: what is there runs whatever PATH says.
    const inCrate = (program, found, as) => `BUILD ENV PATH: ${program} is ${found}${as}, in the crate's own folder, which cmd and Node search before PATH on Windows, so the build that ships here may not be what Verus checked: remove it from the crate's folder`;
    const seen = new Set();
    const kept = [];
    const reported = new Set();
    for (const entry of windows ? [undefined, ...entries] : entries) {
        // An empty or relative entry is the current folder's, the crate's; on Windows the crate's is searched first.
        const folder = entry === undefined ? crate : entry && isAbsolute(entry) ? entry : resolve(crate, entry || ".");
        const named = entry || "the empty entry";
        const real = realPath(folder);
        // Where the folder really is: the account runs its commands in several folders, where a relative entry, or one a link
        // leads elsewhere later, would name another.
        if (entry !== undefined && isTrusted(real))
            kept.push(real);
        for (const { name, program: written } of programsIn(folder, env, platform)) {
            // Windows compares names without case. Elsewhere a filesystem may too (macOS's APFS as it comes), and what a folder
            // holds can't be asked which, since the folder may be the attacker's: so a name in any case is the program's, in a
            // folder that isn't trusted (refusing one that nothing runs costs a rename), and in a trusted one, where a name in
            // another case runs only where the filesystem ignores case, it is held to where it really is, apart from the order.
            const program = written.toLowerCase();
            const variant = !windows && written !== program && isTrusted(real);
            if (!toolchainProgram.test(program) || (!windows && !variant && seen.has(program)))
                continue;
            const file = join(folder, name);
            const found = realPath(file);
            if (!existsSync(found) || !statSync(found).isFile())
                continue;
            if (!windows) {
                // A file it can't execute is skipped, and the next one on PATH runs.
                try {
                    accessSync(file, constants.X_OK);
                }
                catch {
                    continue;
                }
                if (!variant)
                    seen.add(program);
            }
            const as = found === file ? "" : ` (${file})`;
            // The folder PATH names and the program it gives, each where it really is: a link elsewhere is as trusted as the
            // folder it sits in, which can point it at anything later, and the account's own PATH keeps only trusted folders.
            const problem = entry === undefined ? inCrate(program, found, as)
                : inside(real) || inside(found) ? `BUILD ENV PATH: ${program} is ${found}${as}, in a folder of the project or the temporary folder, so the build that ships here may not be what Verus checked: ${fix(named)}`
                    : !isTrusted(real) || !isTrusted(found) ? `BUILD ENV PATH: ${program} is ${found}${as}, outside the folders the system, the Rust toolchain and PDD Kit install programs in, so the build that ships here may not be what Verus checked: ${fix(named)}`
                        : undefined;
            if (problem !== undefined && !reported.has(problem)) {
                reported.add(problem);
                problems.push(problem);
            }
        }
    }
    // Whether a program `folder` gives that a lookup would run, the first time its name appears (`taken`), really is
    // somewhere not trusted. Each name as written: a lookup that keeps case runs the first file of exactly that name, and
    // one that doesn't may run any of them, so each is held to it the first time it appears. On Windows, where a starter
    // may take any of a name's files, every one of them is.
    // Verus starts the programs beside its own root itself, never through PATH: rust_verify, and z3 and cvc5 unless
    // VERUS_Z3_PATH and VERUS_CVC5_PATH name others (source/verus/src/main.rs at the pinned release). Its root is the folder
    // of the program as it runs, after one link followed as it follows one (a relative one from the working folder, the
    // crate's), and, to hold every reading to it, the folder it really is in.
    const besideVerus = (file) => {
        const roots = new Set([dirname(realPath(file))]);
        try {
            if (lstatSync(file).isSymbolicLink()) {
                const target = readlinkSync(file);
                roots.add(dirname(isAbsolute(target) ? target : resolve(crate, target)));
                roots.add(dirname(resolve(dirname(file), target)));
            }
        }
        catch {
            // Not a link it can read: its real folder is the root.
        }
        return [...roots].flatMap(root => ["rust_verify", "z3", "cvc5"].map(name => join(root, windows ? `${name}.exe` : name)));
    };
    // Every program of the folder is looked at, so a Verus whose own rust_verify, z3 or cvc5 isn't trusted is refused even
    // when another program before it in the folder already isn't trusted.
    const runsUntrusted = (folder, taken) => programsIn(folder, env, platform).map(({ name, program: written }) => {
        if (!toolchainProgram.test(written.toLowerCase()) || (!windows && taken.has(written)))
            return false;
        const file = join(folder, name);
        const found = realPath(file);
        if (!existsSync(found) || !statSync(found).isFile())
            return false;
        if (!windows) {
            try {
                accessSync(file, constants.X_OK);
            }
            catch {
                return false;
            }
            taken.add(written);
        }
        if (!isTrusted(found))
            return true;
        // A Verus whose own rust_verify, z3 or cvc5 isn't trusted is as untrusted as they are: it would start them itself.
        if (written.toLowerCase() !== "verus")
            return false;
        const beside = besideVerus(file).find(path => existsSync(path) && !isTrusted(realPath(path)));
        if (beside === undefined)
            return false;
        const real = realPath(beside);
        const problem = `BUILD ENV PATH: verus is ${found}${found === file ? "" : ` (${file})`}, whose ${basename(beside)} beside it, ${real}, is ${inside(real) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}, so the build that ships here may not be what Verus checked: install Verus in pdd-kit's tools folder with its own ${basename(beside)}`;
        if (!problems.includes(problem))
            problems.push(problem);
        return true;
    }).some(Boolean);
    // Fail closed: a trusted folder holding a program the account's own PATH would run that really is somewhere not trusted
    // (a link into the project, say) leaves that PATH, and what PATH runs is found again, so no command the account runs
    // ever starts a program that isn't trusted, even before the refusal above fails the account.
    for (let dropped = true; dropped;) {
        dropped = false;
        const taken = new Set();
        for (const folder of kept) {
            if (!runsUntrusted(folder, taken))
                continue;
            kept.splice(kept.indexOf(folder), 1);
            dropped = true;
            break;
        }
    }
    // With no verus on that PATH, the pinned release in pdd-kit's tools folder, where pdd-kit's own install and the documented
    // one put it, goes first on it when it really is in a trusted folder and every program in it is: so neither a CI job nor
    // a shell has to put it on PATH, and nothing from it runs before that is known.
    if (onPath("verus", { PATH: kept.join(delimiter), PATHEXT: cleanPathExtensions }, platform) === undefined) {
        const tools = env.PDD_KIT_TOOLS_HOME?.trim() || join(env.HOME || env.USERPROFILE || homedir(), ".pdd-kit", "tools");
        const release = realPath(join(tools, "verus", verusVersion, ".verus", `verus-${verusBundleName(platform)}`));
        if (existsSync(release) && statSync(release).isDirectory() && isTrusted(release) && !runsUntrusted(release, new Set()))
            kept.unshift(release);
    }
    // The Verus the account runs, the first on its own PATH as Rust's Command finds it, and the Z3 beside the real program.
    const verus = onPath("verus", { PATH: kept.join(delimiter), PATHEXT: cleanPathExtensions }, platform);
    const z3 = verus === undefined ? undefined : join(dirname(verus), windows ? "z3.exe" : "z3");
    const beside = z3 !== undefined && existsSync(z3) ? realPath(z3) : undefined;
    // The Z3 is run by name too, through VERUS_Z3_PATH: it is held to the same folders as every other program.
    if (beside !== undefined && !isTrusted(beside))
        problems.push(`BUILD ENV z3: the Z3 beside ${verus}, ${beside}, is ${inside(beside) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}, so the account doesn't run Verus with it: install Verus in pdd-kit's tools folder with its own Z3`);
    const bundled = beside !== undefined && isTrusted(beside) ? beside : undefined;
    const variable = (name) => env[name] === undefined || env[name] === "" ? undefined : env[name];
    if (variable("VERUS_Z3_PATH") !== undefined && realPath(variable("VERUS_Z3_PATH")) !== bundled)
        problems.push(`BUILD ENV VERUS_Z3_PATH=${variable("VERUS_Z3_PATH")} isn't the Z3 of the Verus on PATH${bundled === undefined ? "" : `, ${bundled}`}: the account checks with that one, and anything else this environment runs Verus with may answer otherwise`);
    for (const name of ["CARGO_HOME", "RUSTUP_HOME"])
        if (variable(name) !== undefined && inside(realPath(variable(name))))
            problems.push(`BUILD ENV ${name}=${variable(name)} is a folder of the project or the temporary folder, whose configuration, crates or toolchains a committed file can be`);
    for (const [name, value] of Object.entries(env)) {
        if (value === undefined || value === "")
            continue;
        const refuse = (why) => problems.push(`BUILD ENV ${name}=${value}: ${why}, so the build that ships here may not be what Verus checked`);
        if (["RUSTC", "RUSTC_WRAPPER", "RUSTC_WORKSPACE_WRAPPER", "CARGO_BUILD_RUSTC", "CARGO_BUILD_RUSTC_WRAPPER", "CARGO_BUILD_RUSTC_WORKSPACE_WRAPPER"].includes(name))
            refuse("cargo runs it in place of rustc or around it");
        else if (name === "CARGO_ENCODED_RUSTFLAGS")
            problems.push(...rustflagProblems(value.split("\x1f"), () => name, "ENV"));
        else if (name === "RUSTFLAGS" || name === "CARGO_BUILD_RUSTFLAGS" || /^CARGO_(?:TARGET|PROFILE|HOST)_.*RUSTFLAGS$/.test(name))
            problems.push(...rustflagProblems(value.split(/\s+/).filter(Boolean), () => name, "ENV"));
        else if (/^CARGO_(?:TARGET_.+|HOST)_LINKER$/.test(name)) {
            if (!plainLinker(value))
                refuse("links with a program other than a standard linker");
        }
        else if (/^CARGO_TARGET_.+_RUNNER$/.test(name))
            lines.push(`note: ${name}=${value} runs the built binaries; it changes nothing that is built`);
        else if (/^CARGO_PROFILE_[A-Z0-9_]+_(?:PANIC|RPATH|DEBUG_ASSERTIONS)$/.test(name) || (/^CARGO_PROFILE_[A-Z0-9_]+_OVERFLOW_CHECKS$/.test(name) && value !== "true"))
            refuse("changes how the code runs, beyond how it is generated");
        else if (name === "CARGO_BUILD_TARGET" && /\.json$|^\[/.test(value.trim()))
            refuse("builds for a target spec file or several targets");
        else if (/^CARGO_UNSTABLE_/.test(name))
            refuse("turns on an unstable cargo option");
        else if (name === "CARGO_ALIAS_VERUS")
            refuse("makes `cargo verus` run something else");
        else if (/^(?:LD_PRELOAD|LD_AUDIT|LD_LIBRARY_PATH|DYLD_.+|COMPILER_PATH|GCC_EXEC_PREFIX|LIBRARY_PATH|CPATH|C_INCLUDE_PATH|CPLUS_INCLUDE_PATH|(?:CC|CXX|LD|AR|CFLAGS|CXXFLAGS|LDFLAGS)(?:_.+)?|(?:MOLD|LLVM|CLANG)_.+)$/.test(name))
            refuse("hands a C compiler, the linker or the loader other code, programs, flags or search paths");
    }
    const clean = {};
    for (const [name, value] of Object.entries(env))
        if (value !== undefined && passedVariables.test(name))
            clean[name] = value;
    clean[pathName] = kept.join(delimiter);
    if (windows)
        clean.PATHEXT = cleanPathExtensions;
    if (bundled !== undefined)
        clean.VERUS_Z3_PATH = bundled;
    return { env: clean, untrusted, trusted, problems, lines };
}
/**
 * The name Verus gives its release bundle for a platform, as Node names the platform: the processor (`x86` for x64),
 * then the system (`macos` for darwin, `win` for win32), as in the release's `verus-<version>-arm64-macos.zip`, which
 * unpacks to `verus-arm64-macos`. A platform Verus ships no bundle for gets a name the same way, which no release has.
 */
const verusBundleName = (platform = process.platform, arch = process.arch) => `${arch === "x64" ? "x86" : arch}-${platform === "darwin" ? "macos" : platform === "win32" ? "win" : platform}`;
/**
 * The platforms `release` has a bundle for that pdd-kit knows the name of (see verusBundleName): Node's
 * `<platform>-<arch>`. A digest under another name, such as a musl Linux's, installs nothing until pdd-kit knows what
 * Verus names that bundle: it is never given the name of another platform's.
 */
const verusPlatforms = (release) => Object.keys(release.sha256).filter(platform => /^[a-z0-9]+-[a-z0-9]+$/.test(platform));
/**
 * The shell script that installs `release`'s Verus bundle for the machine it runs on, which it reads from `uname` and,
 * on Linux, its C library (see system.ts), so the same script serves a CI runner and a person's machine, whichever
 * wrote it; or, given `platform` (as Node names it, such as `win32-arm64`), that platform's bundle, as the account names
 * the one it looks for: a Node that runs emulated, x64 on an ARM64 machine, looks for another bundle than `uname` names.
 * It is one command a line, so `.join("; ")` is the same script on one line. A machine `release` has no bundle for, such
 * as a Linux whose C library is musl, stops it before anything is downloaded, naming the platforms it has bundles for.
 * Nothing of the bundle lands where a program runs from before it is checked: it downloads the zip into a folder mktemp
 * makes, outside every folder the account trusts; stops unless the zip's SHA-256 is the one `release` pins
 * for that bundle; unpacks it there; and only then moves that `.verus` into pdd-kit's tools folder,
 * `${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/<version>`, where the account finds and trusts it. The folder is PDD
 * Kit's when this script makes it (one `mkdir`, which fails when it is there) or when its mark is, byte for byte, the one
 * line an install writes for this version (the same test `pdd-kit uninstall --purge` and pdd-kit's own installs apply).
 * Then the script last leaves that mark, `.pdd-kit-tool.json` naming the tool, its version and a random id of this
 * install, by which `pdd-kit uninstall --purge` knows the folder is PDD Kit's to remove. A repair takes the old mark away
 * before it touches the bundle, so an uninstall that listed the folder while the repair ran keeps what the repair put
 * there. A folder that was there before without the mark stays unmarked, and so does one whose id couldn't be read from
 * /dev/urandom. Every program it runs is the system's own (`command -p`, and Windows' own curl under Git for Windows),
 * never one PATH names. VERUS_RELEASES_URL names a mirror in GitHub's layout, which the checksum holds to as well.
 */
function verusInstallLines(release, only) {
    const platforms = verusPlatforms(release);
    const rows = only === undefined ? patternsOf(platforms) : [[only, "*"]];
    const bundles = rows.flatMap(([platform, patterns]) => {
        const [system, arch] = platform.split("-");
        return platforms.includes(platform) ? [`${patterns}) bundle=${verusBundleName(system, arch)} pinned=${release.sha256[platform]} ;;`] : [];
    });
    // The id of the mark an install leaves, `{"tool":"verus","version":"<version>","id":"<id>"}`, as sed reads it from that
    // one line; the mark is PDD Kit's only when that record under that id is the whole file, byte for byte.
    const markId = `s/^{"tool":"verus","version":"${release.version.replace(/[.[\]*^$\\/]/g, "\\$&")}","id":"\\([0-9a-f-]\\{1,\\}\\)"}$/\\1/p`;
    return [
        "set -eu",
        `version=${release.version}`,
        systemLine,
        `case "$system" in ${bundles.join(" ")} *) echo "Verus $version has no build for ${only ?? "this machine ($system)"}, so nothing was installed: pdd-kit installs it on ${platformsText(platforms)}" >&2; exit 1 ;; esac`,
        'work="$(command -p mktemp -d)"',
        "trap 'command -p rm -rf \"$work\"' EXIT",
        'zip="$work/verus.zip"',
        // Git for Windows' own folders hold no curl: Windows' is the system's own there.
        `case "$system" in MINGW* | MSYS*) curl="$(command -p cygpath -u -S)/curl.exe" ;; *) curl="$(command -p -v curl)" || { echo "there is no curl in the system's folders, so nothing was installed" >&2; exit 1; } ;; esac`,
        `"$curl" --proto '=https,file' --tlsv1.2 -sSfL -o "$zip" "\${VERUS_RELEASES_URL:-https://github.com/verus-lang/verus/releases/download}/release/$version/verus-$version-$bundle.zip"`,
        'sum="$(command -p sha256sum "$zip" 2>/dev/null || command -p shasum -a 256 "$zip")"',
        `[ "\${sum%% *}" = "$pinned" ] || { echo "verus-$version-$bundle.zip has SHA-256 \${sum%% *}, not the $pinned pdd-kit pins, so nothing was installed" >&2; exit 1; }`,
        ...findUnzipLines,
        unzipLine('"$zip"', '"$work/.verus"'),
        'dest="${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/$version"',
        'mark="$dest/.pdd-kit-tool.json"',
        'command -p mkdir -p "${dest%/*}"',
        `if command -p mkdir "$dest" 2>/dev/null; then own=yes; elif [ -f "$mark" ] && [ ! -L "$mark" ] && old="$(command -p sed -n '${markId}' "$mark")" && [ -n "$old" ] && command -p printf '{"tool":"verus","version":"%s","id":"%s"}\\n' "$version" "$old" | command -p cmp -s - "$mark"; then own=yes; command -p rm -f "$mark"; else own=no; fi`,
        'command -p rm -rf "$dest/.verus"',
        'command -p mv "$work/.verus" "$dest/.verus"',
        `if [ "$own" = yes ] && id="$(command -p od -An -N16 -tx1 /dev/urandom | command -p tr -d ' \\n')" && [ -n "$id" ]; then command -p printf '{"tool":"verus","version":"%s","id":"%s"}\\n' "$version" "$id" > "$mark"; fi`,
    ];
}
/** The folder of pdd-kit's tools folder that holds `version`'s bundle for a platform, as a shell word. */
const verusToolsBundle = (version, platform = process.platform, arch = process.arch) => `\${PDD_KIT_TOOLS_HOME:-$HOME/.pdd-kit/tools}/verus/${version}/.verus/verus-${verusBundleName(platform, arch)}`;
/**
 * Why the account can't run Verus `version`, with the fix, when the PATH it runs every command with (`environment`'s, of
 * trusted folders only) has no verus: the verus the caller's PATH has, where it really is and why the account doesn't
 * trust it, or none at all; then, after taking a refused one off PATH, the command that installs the release in pdd-kit's
 * tools folder, where the account finds it itself. Undefined when that PATH has a verus.
 */
function missingVerus(environment, release, platform = process.platform) {
    if (accountVerus(environment, platform) !== undefined)
        return undefined;
    const refused = environment.problems.map(line => /^BUILD ENV PATH: verus(?:\.exe)? is (.+?)(?: \(([^)]*)\))?, (in a folder of the project or the temporary folder|outside the folders the system, the Rust toolchain and PDD Kit install programs in|whose \S+ beside it, .+? is (?:in a folder of the project or the temporary folder|outside the folders the system, the Rust toolchain and PDD Kit install programs in)), /.exec(line)).find(found => found !== null);
    const why = refused === undefined ? "there is no verus on PATH"
        : refused[3].startsWith("whose ") ? `the verus on PATH, ${refused[1]}, would run ${refused[3].slice("whose ".length).replace(/ beside it, /, " from beside it, ")}, where the account never runs a program`
            : `the verus on PATH, ${refused[1]}, is ${refused[3]}, where the account never runs a program`;
    // The account finds the release in pdd-kit's tools folder itself: PATH needs nothing, but a Verus it refuses has to leave it.
    const leave = refused === undefined ? "" : `Take ${dirname(refused[2] ?? refused[1])} off PATH, and i`;
    // A platform the release has no bundle for, such as a Linux whose C library is musl, has nothing to install.
    const here = hostPlatform(platform);
    if (!verusPlatforms(release).includes(here))
        return { why, fix: `Verus ${release.version} has no build for this platform, ${here}, so pdd-kit can't install it here: pdd-kit installs it on ${platformsText(verusPlatforms(release))}. Check this crate on one of those platforms.` };
    return { why, fix: `${leave || "I"}nstall Verus ${release.version} in pdd-kit's tools folder, outside the checkout, with the command below, which checks the release's SHA-256 before it unpacks anything; the account finds it there itself. Then run this again:\n  ${verusInstallLines(release, here).join("; ")}` };
}
/** The verus the account runs: the first on the PATH of `environment`, as Rust's Command finds it. */
function accountVerus(environment, platform = process.platform) {
    const path = Object.entries(environment.env).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "";
    return onPath("verus", { PATH: path, PATHEXT: cleanPathExtensions }, platform);
}
/**
 * The one way the account runs a command, for the crate at `crate`: `spawner`, with the environment buildEnvironment
 * makes of the caller's, `env`, as each command's whole environment, beside what a command adds. Every command the
 * account runs, cargo, rustc, Verus and the build alike, goes through the `run` it returns, and nothing in this module
 * spawns a process otherwise: the caller's environment is untrusted.
 */
function accountRunner(crate, spawner, verusVersion, env = process.env) {
    const environment = buildEnvironment(crate, verusVersion, env);
    return { run: (argv, options) => spawner(argv, { ...options, clean: true, env: { ...environment.env, ...options.env } }), environment };
}
/** Whether `file` is one of `folders` or inside one. */
const under = (file, folders) => folders.some(folder => file === folder || file.startsWith(`${folder}${sep}`));
/**
 * The folders the trust boundary trusts programs from (see the top of this module), each where it really is, with its
 * links followed: the system's own; cargo's and rustup's homes, at their defaults and where the caller names them
 * (CARGO_HOME's `bin`, RUSTUP_HOME); the Verus releases PDD Kit installs (`verus` in PDD_KIT_TOOLS_HOME, or its
 * default); and the folder of the Node.js running the account, which is as trusted as the account itself. A layered
 * home, such as a machine image's, links each toolchain and release to the image's read-only copy (`<image>/rustup/toolchains/<toolchain>`,
 * `<image>/pdd-kit-tools/verus/<version>`): where that link really leads is trusted, and so are the image's `bin`, where
 * its rustup proxies are, and its rustup's own. Never where a link or a wrapper sits: buildEnvironment trusts none of
 * these inside the project or the temporary folder.
 */
function trustedFolders(env, platform = process.platform) {
    const home = env.HOME || env.USERPROFILE || homedir();
    const system = platform === "win32"
        ? [env.SystemRoot ?? env.SYSTEMROOT, env.ProgramFiles, env["ProgramFiles(x86)"]]
        : ["/usr", "/bin", "/sbin", "/opt", "/nix/store", "/home/linuxbrew/.linuxbrew", "/Library/Developer", "/Applications"];
    const homes = (named, fallback) => [...new Set([named, join(home, fallback)].filter((folder) => !!folder))];
    // What each entry of `folder` that is a link really is, when it is `<root>/<kind>/<name>` outside the home: the
    // copy a layered home links to, and the `bin` folders of its image, `<root>/bin` and `<root>/../bin`.
    const linked = (folder, kind) => {
        try {
            return readdirSync(folder).flatMap(name => {
                const entry = join(folder, name);
                if (!lstatSync(entry).isSymbolicLink())
                    return [];
                const real = realPath(entry);
                if (basename(dirname(real)) !== kind || under(real, [realPath(dirname(folder))]))
                    return [];
                const root = dirname(dirname(real));
                return [real, join(root, "bin"), join(dirname(root), "bin")];
            });
        }
        catch {
            return [];
        }
    };
    const rustup = homes(env.RUSTUP_HOME, ".rustup").flatMap(folder => [folder, ...linked(join(folder, "toolchains"), "toolchains")]);
    const cargo = homes(env.CARGO_HOME, ".cargo").map(folder => join(folder, "bin"));
    const verus = homes(env.PDD_KIT_TOOLS_HOME, join(".pdd-kit", "tools")).flatMap(folder => [join(folder, "verus"), ...linked(join(folder, "verus"), "verus")]);
    return [...new Set([...system, ...rustup, ...cargo, ...verus, dirname(realPath(process.execPath))].filter((folder) => !!folder && existsSync(folder)).map(realPath))];
}
/** The linkers `flags` name: `-C linker=<name>`, and the `ld.<name>` a C compiler runs for `-fuse-ld=<name>`. */
function linkersIn(flags) {
    const named = [];
    for (let at = 0; at < flags.length; at++) {
        // `-C linker=x`, `-Clinker=x`, `-C=linker=x` and `--codegen linker=x` alike, as rustc reads them (see rustflagProblems).
        const codegen = /^(?:-C|--codegen)(=?)(.*)$/s.exec(flags[at]);
        const option = codegen === null ? "" : codegen[1] === "" && codegen[2] === "" ? flags[++at] ?? "" : codegen[2];
        const linker = /^linker=(.*)$/s.exec(option)?.[1];
        if (linker !== undefined)
            named.push(linker);
        for (const match of option.matchAll(/-fuse-ld=([a-z]+)/g))
            named.push(`ld.${match[1]}`);
    }
    return named;
}
/** The PATHEXT every command the account runs on Windows gets (see buildEnvironment). */
const cleanPathExtensions = ".COM;.EXE;.BAT;.CMD";
/**
 * Each extension a program that starts another by its bare name on Windows may add: `.exe` (Rust's Command), `.com`
 * (Node's child_process), `.ps1` (PowerShell), the PATHEXT the account's commands get, and each of the caller's own,
 * which its shells use: lower case, as Windows compares names.
 */
const windowsExtensions = (env) => [...new Set([".exe", ".com", ".ps1", ...cleanPathExtensions.split(";"), ...(Object.entries(env).find(([key]) => key.toUpperCase() === "PATHEXT")?.[1] ?? "").split(";")]
        .filter(extension => /^\.[^.\\/:]+$/.test(extension)).map(extension => extension.toLowerCase()))];
/**
 * The programs in `folder` a process may start by a bare name, each with that name: elsewhere each file by its own; on
 * Windows each file with an extension any starter may add (windowsExtensions), by its name without it.
 */
function programsIn(folder, env, platform) {
    let names;
    try {
        names = readdirSync(folder);
    }
    catch {
        return [];
    }
    if (platform !== "win32")
        return names.map(name => ({ name, program: name }));
    const extensions = windowsExtensions(env);
    return names.flatMap(name => extensions.filter(extension => name.toLowerCase().endsWith(extension) && name.length > extension.length).map(extension => ({ name, program: name.slice(0, -extension.length) })));
}
/**
 * Where `name`, a program run by name, is on the PATH of `env`, as Rust's Command finds it (cargo, rustc and Verus start
 * the programs this looks for), with its links followed, or undefined when it isn't: the first executable file of that
 * name, as the filesystem finds it; on Windows the first `<name>.exe`, or `name` itself when it has an extension, its case
 * ignored.
 */
function onPath(name, env, platform = process.platform) {
    const path = Object.entries(env).find(([key]) => key.toUpperCase() === "PATH")?.[1] ?? "";
    const wanted = platform !== "win32" || windowsExtensions(env).some(extension => name.toLowerCase().endsWith(extension)) ? name : `${name}.exe`;
    for (const dir of path.split(delimiter)) {
        const folder = dir || ".";
        let found;
        if (platform === "win32") {
            try {
                const match = readdirSync(folder).find(entry => entry.toLowerCase() === wanted.toLowerCase());
                if (match !== undefined)
                    found = join(folder, match);
            }
            catch {
                continue;
            }
        }
        else
            found = join(folder, wanted);
        if (found === undefined || !existsSync(found) || !statSync(found).isFile())
            continue;
        if (platform !== "win32") {
            try {
                accessSync(found, constants.X_OK);
            }
            catch {
                continue;
            }
        }
        return realPath(found);
    }
    return undefined;
}
/**
 * The cargo configuration of the crate at `crate` (`cargo config get`, from its folder up and CARGO_HOME, read with the
 * account's `run`), read for what can make Verus check, or the build ship, other code than cargo metadata shows: any
 * `[env]` variable, which cargo hands every program it runs, rustc and the linker among them; a compiler wrapper or
 * another rustc; a source replacement; `paths` overrides; a `[patch]`; an `[unstable]` option; a build script's output
 * overridden; an `alias` for `verus`; rustflags beyond lints and code generation (see rustflagProblems); a profile key
 * that changes how the code runs; a target spec file; an alternative registry's index a file of the project sets; and a
 * linker, set there or in the caller's environment `env` (with `-C linker` or `-fuse-ld`, too), that isn't a standard
 * one named bare, or that the caller's PATH finds in a folder of the project or the temporary folder
 * (`environment.untrusted`), or outside the system's and the Rust toolchain's folders, or doesn't find at all for a
 * target this build links for; and the toolchain rustup's proxies run, the crate's own build's and Verus's, outside the
 * trusted folders. As lines to print (a runner, which changes nothing that is built, is a note) and problems that fail
 * the account, each naming the key and the file it came from, or the variable, and a linker's problem the program PATH
 * finds and what to do. The keys are read as paths, a key with a dot in it (`cfg(target_feature =
 * "sse4.2")`) one segment.
 */
async function buildConfigProblems(crate, run, environment, env = process.env) {
    const lines = [];
    const problems = [];
    const inside = (file) => under(file, environment.untrusted);
    const ask = async (format) => run(["cargo", "config", "get", "-Zunstable-options", ...format], { cwd: crate, timeoutMs: quickTimeoutMs, env: { RUSTC_BOOTSTRAP: "1" } });
    const [json, shown] = [await ask(["--format", "json"]), await ask(["--show-origin"])];
    if (json.exit_code !== 0)
        return { lines, problems: [`UNREAD build configuration: \`cargo config get\` failed in ${crate}, so whether it hands rustc other code or flags than cargo metadata shows is unknown: ${lastChars(json.stderr.trim(), 400)}`] };
    // Where each key was set: the file `--show-origin` names on its line; for an array, which cargo merges from every file
    // that sets it, the file of each element.
    const origins = new Map();
    const elements = new Map();
    for (const entry of configEntries(shown.stdout)) {
        const key = JSON.stringify(configKey(entry));
        const origin = /#\s*([^#\n]+)$/m.exec(entry)?.[1]?.trim();
        if (origin !== undefined)
            origins.set(key, origin);
        elements.set(key, [...entry.matchAll(/^\s+".*",?\s*#\s*([^#\n]+)$/gm)].map(match => match[1].trim()));
    }
    let parsed;
    try {
        parsed = JSON.parse(json.stdout);
    }
    catch {
        return { lines, problems: [`UNREAD build configuration: \`cargo config get\` in ${crate} printed no configuration, so whether it hands rustc other code or flags than cargo metadata shows is unknown: ${lastChars(json.stdout.trim(), 200)}`] };
    }
    const keys = [];
    const flatten = (value, path) => {
        if (value !== null && typeof value === "object" && !Array.isArray(value))
            for (const [key, inner] of Object.entries(value))
                flatten(inner, [...path, key]);
        else
            keys.push([path, value]);
    };
    flatten(parsed, []);
    const originOf = (path) => origins.get(JSON.stringify(path)) ?? origins.get(JSON.stringify([...path, "value"]));
    const from = (path) => `${path.join(".")} (${originOf(path) ?? "cargo's configuration"})`;
    const variables = new Set();
    const strings = (value) => Array.isArray(value) ? value.map(String) : String(value).split(/\s+/).filter(Boolean);
    // The linkers the build that ships here runs by name, each with where it was set and, when it was set for one target,
    // that target's triple.
    const linkers = [];
    const tripleOf = (path) => path[0] === "target" && !path[1].startsWith("cfg(") ? path[1] : undefined;
    for (const [path, value] of keys) {
        const refuse = (why) => problems.push(`BUILD CONFIG ${from(path)} = ${JSON.stringify(value)}: ${why}, so what Verus checked may not be what rustc builds or what ships`);
        const [head, second] = path;
        if (head === "env") {
            // A variable set as a table, `{ value, force, relative }`, is one key.
            if (variables.has(second))
                continue;
            variables.add(second);
            problems.push(`BUILD CONFIG ${from(["env", second])}: sets ${second} for every program cargo runs, rustc, a C compiler and the linker among them, so what Verus checked may not be what rustc builds or what ships`);
        }
        else if (head === "build" && ["rustc", "rustc-wrapper", "rustc-workspace-wrapper"].includes(second))
            refuse("cargo runs it in place of rustc or around it");
        else if (head === "build" && second === "target" && (Array.isArray(value) || /\.json$/.test(String(value))))
            refuse("builds for a target spec file or several targets");
        else if (head === "source" && path.at(-1) === "replace-with")
            refuse("replaces a source of crates with another, and cargo metadata still names the first");
        else if (head === "registries" && path.length === 3 && path[2] === "index" && second !== "crates-io" && originOf(path) !== undefined && inside(realPath(originOf(path))))
            refuse("names another index for a registry from a file of the project, which can hand an unlocked build other bytes");
        else if (head === "paths")
            refuse("overrides dependencies with local folders");
        else if (head === "patch" || head === "replace")
            refuse("puts other crates in place of the ones the manifests name");
        else if (head === "unstable")
            refuse("turns on an unstable cargo option");
        else if (head === "alias" && second === "verus")
            refuse("makes `cargo verus` run something else");
        else if ((head === "build" || head === "host" || head === "target" || head === "profile") && path.at(-1) === "rustflags") {
            const flags = strings(value);
            problems.push(...rustflagProblems(flags, index => `${path.join(".")} (${elements.get(JSON.stringify(path))?.[index] ?? originOf(path) ?? "cargo's configuration"})`));
            for (const name of linkersIn(flags))
                linkers.push({ name, where: `CONFIG ${from(path)}`, triple: tripleOf(path) });
        }
        else if (head === "profile" && path.length >= 3) {
            const key = path.at(-1);
            if (!(profileKeys.has(key) || (key === "overflow-checks" && value === true)))
                refuse("changes how the code runs, beyond how it is generated");
        }
        else if ((head === "target" || head === "host") && path.at(-1) === "linker" && path.length <= 3) {
            if (!plainLinker(String(value)))
                refuse("links with a program other than a standard linker");
            else
                linkers.push({ name: String(value), where: `CONFIG ${from(path)}`, triple: tripleOf(path) });
        }
        else if (head === "target" && path.at(-1) === "runner" && path.length === 3)
            lines.push(`note: ${from(path)} runs the built binaries; it changes nothing that is built`);
        else if (head === "target" && path.length > 3)
            refuse("overrides what a package's build script tells rustc");
    }
    for (const [name, value] of Object.entries(env)) {
        if (value === undefined || value === "")
            continue;
        const triple = /^CARGO_TARGET_(.+)_LINKER$/.exec(name)?.[1];
        if (triple !== undefined || name === "CARGO_HOST_LINKER")
            linkers.push({ name: value, where: `ENV ${name}`, ...triple === undefined ? {} : { triple } });
        else if (name === "CARGO_ENCODED_RUSTFLAGS")
            for (const linker of linkersIn(value.split("\x1f")))
                linkers.push({ name: linker, where: `ENV ${name}` });
        else if (name === "RUSTFLAGS" || name === "CARGO_BUILD_RUSTFLAGS" || /^CARGO_(?:TARGET|PROFILE|HOST)_.*RUSTFLAGS$/.test(name))
            for (const linker of linkersIn(value.split(/\s+/).filter(Boolean)))
                linkers.push({ name: linker, where: `ENV ${name}` });
    }
    // The targets this build links for: the host's, which rustc names, and the one cargo is told to build for. A linker set
    // for another target never runs here; one set for every target, or by a cfg(…) key, may.
    const snake = (triple) => triple.toUpperCase().replace(/[-.]/g, "_");
    const triples = new Set();
    if (linkers.length) {
        const host = /^host: (\S+)$/m.exec((await run(["rustc", "-vV"], { cwd: crate, timeoutMs: quickTimeoutMs })).stdout)?.[1];
        const build = parsed.build?.target;
        for (const triple of [host, typeof build === "string" ? build : env.CARGO_BUILD_TARGET])
            if (triple)
                triples.add(snake(triple));
    }
    // A linker named bare is whatever the caller's PATH finds first, which the build that ships here runs: the trust
    // boundary trusts it only from the trusted folders (see trustedFolders), and one PATH doesn't find, for a target this
    // build links for, is a program nobody knows.
    const { trusted } = environment;
    for (const { name, where, triple } of linkers) {
        // Any other is refused as it is (see plainLinker, plainLinkArg).
        if (!plainLinker(name) && !/^ld\.(?:lld|mold|gold|bfd)$/.test(name))
            continue;
        const fix = `install ${name} under ${trusted.join(", ")}, or ${where.startsWith("ENV") ? "unset the variable" : "remove the key"}`;
        const found = onPath(name, env);
        if (found === undefined) {
            if (triple === undefined || triples.size === 0 || triples.has(snake(triple)))
                problems.push(`BUILD ${where}: the linker ${name} isn't on PATH, so which program links what ships here isn't known: ${fix}`);
        }
        else if (inside(found))
            problems.push(`BUILD ${where}: the linker ${name} is ${found}, a program of the project or the temporary folder, so what ships may not be what Verus checked: ${fix}`);
        else if (!under(found, trusted))
            problems.push(`BUILD ${where}: the linker ${name} is ${found}, outside the folders the system, the Rust toolchain and PDD Kit install programs in, so what ships may not be what Verus checked: ${fix}`);
    }
    // The toolchains rustup's proxies run, with their links followed: the crate's own build's (the caller's
    // RUSTUP_TOOLCHAIN when it names one, else the crate's rust-toolchain.toml or the default) and Verus's.
    const verus = await verusToolchain(run, crate);
    for (const [whose, toolchain] of [["the crate's own build", env.RUSTUP_TOOLCHAIN || undefined], ...("toolchain" in verus ? [["Verus", verus.toolchain]] : [])]) {
        const printed = await run(["rustc", "--print", "sysroot"], { cwd: crate, timeoutMs: quickTimeoutMs, ...toolchain === undefined ? {} : { env: { RUSTUP_TOOLCHAIN: toolchain } } });
        const sysroot = printed.stdout.trim();
        // A toolchain that doesn't run fails what it is asked for elsewhere.
        if (printed.exit_code !== 0 || !isAbsolute(sysroot))
            continue;
        const found = realPath(sysroot);
        if (inside(found) || !under(found, trusted))
            problems.push(`BUILD ENV rustc: ${whose} compiles with the toolchain at ${found}, ${inside(found) ? "in a folder of the project or the temporary folder" : "outside the folders the system, the Rust toolchain and PDD Kit install programs in"}, so the build that ships here may not be what Verus checked: install it under ${trusted.join(", ")}`);
    }
    return { lines, problems };
}
/** The key an entry of `cargo config get --show-origin` sets, as its segments without the quotes TOML writes around them: `target`, `cfg(unix)`, `runner` for `target.'cfg(unix)'.runner = …`. */
function configKey(entry) {
    const segments = [];
    let at = 0;
    while (at < entry.length && entry[at] !== "=" && entry[at] !== " ") {
        const quote = entry[at] === "'" || entry[at] === '"' ? entry[at] : undefined;
        const end = quote === undefined ? entry.slice(at).search(/[.= ]/) : entry.indexOf(quote, at + 1);
        const stop = end === -1 ? entry.length : quote === undefined ? at + end : end;
        segments.push(entry.slice(quote === undefined ? at : at + 1, stop));
        at = quote === undefined ? stop : stop + 1;
        if (entry[at] === ".")
            at++;
    }
    return segments;
}
/** The entries of `cargo config get --show-origin`: each starts at a line that begins in column 0 with its key and runs over the indented lines of its array or table. */
function configEntries(text) {
    const entries = [];
    for (const line of text.split("\n")) {
        if (line === "" || line.startsWith("#"))
            continue;
        if (/^[A-Za-z_]/.test(line))
            entries.push(line);
        else if (entries.length)
            entries[entries.length - 1] += `\n${line}`;
    }
    return entries;
}
/** The line `trust` ends with when every assumption carries its TRUSTED comment and nothing is compiled differently for the verifier. */
const trustJustified = "trust account: justified";
/**
 * The trusted items of one target's log (`items`) that are methods of an impl that target's build compiles and the
 * account trusts as the compiler's (`compilers`, each with its type, its trait and the place rustc's record gives the
 * derive that wrote it), so that, compared with a trust list, they need no line. Each must be a method of an impl Verus
 * ignores whose entry in rustc's impl names for that log (`implNames`, every trait impl the log holds, checked or not)
 * names a credited impl's type and trait, each by the full path rustc and Verus resolved, at that derive's own place;
 * and no other impl among those names may be of that trait for that type. An impl written for the type through an
 * alias, or of another trait with the same last name, is never one of these, nor is an item of a test build's log,
 * which no target's build compiles.
 */
function compilersItemsOf(items, implNames, compilers, crate, root) {
    if (implNames === undefined || !compilers.length)
        return [];
    const selfOf = (self) => withoutGenerics(self).replace(/\s+/g, "");
    // Every impl the log holds, by type and trait.
    const implsOf = new Map();
    for (const name of implNames.values()) {
        const key = `${selfOf(name.self)}\0${name.trait}`;
        implsOf.set(key, (implsOf.get(key) ?? 0) + 1);
    }
    const credited = new Set(compilers.map(entry => `${entry.self}\0${entry.trait}\0${entry.path}\0${entry.line}`));
    return items.filter(item => {
        if (item.id !== "external" || item.trait === undefined || item.ignored)
            return false;
        const name = implNames.get(parentPath(item.path));
        if (name === undefined)
            return false;
        const key = `${selfOf(name.self)}\0${name.trait}`;
        const path = resolveFile(name.file, crate, root);
        return implsOf.get(key) === 1 && name.trait === friendlyName(item.trait) && path !== undefined && credited.has(`${key}\0${path}\0${name.line}`);
    });
}
/**
 * Verus's own account of what it trusts in each library and binary target of the crate at `opened`, read from its VIR log
 * (from a renamed copy when its logger panics on a non-ASCII identifier), with every check that keeps that account whole:
 * the crate expanded as the build and as the verifier compiles it must hold the same items (expand.ts), a build script
 * must not look for the verifier, a spec of outside code must sit in the spec module, which may define no macro, the
 * proof-oriented tests must verify and each refuted one must be rejected, and some target must hold code Verus
 * verifies. The impls Verus's log can't show (an impl of a trait rustc uses on its own, an unsafe impl, a Drop impl, an
 * impl of a known trait for a type Verus doesn't know that verified code still reaches) are read from what the build
 * compiles. Then, with `expectFile`, the account is compared
 * with a trust list, as the earlier layout keeps one beside its crate; without, each assumption must carry its
 * `// TRUSTED: <why>` comment (justify.ts), and `files` limits that to the files one plan owns. `matches` is true only
 * when every log was read and every check passed. Every command runs through accountRunner, with `spawner`.
 */
async function trustAccount(opened, expectFile, spawner, release, files) {
    const verusVersion = release.version;
    // The crate as cargo and rustc name it, with its links followed, so a place either reports is one of the sources read here.
    const crate = realPath(opened);
    const { run, environment } = accountRunner(crate, spawner, verusVersion);
    // Without a verus it trusts, the account reads no log: say where the verus is, or that there is none, and the install.
    const noVerus = missingVerus(environment, release);
    if (noVerus !== undefined)
        return { lines: [`VERUS: ${noVerus.why}, so no VIR log was read. ${noVerus.fix}`, expectFile === undefined ? "trust account: NOT JUSTIFIED (no VIR log was read)" : `trust account: DIFFERS from ${expectFile}`], matches: false };
    // Cargo's metadata of the build graph, read once: the workspace's packages, and the folders every copy of it holds.
    const found = await cargoMetadata(crate, run, true);
    if (found.error !== undefined)
        return { lines: [found.error], matches: false };
    // The folder the account builds and cleans in must be one it may use, before anything builds there.
    const placement = accountTargetProblem(crate, found.metadata);
    if (placement !== undefined)
        return { lines: [placement, expectFile === undefined ? "trust account: NOT JUSTIFIED (no VIR log was read)" : `trust account: DIFFERS from ${expectFile}`], matches: false };
    const members = new Set(found.metadata.workspace_members ?? found.metadata.packages.map(entry => entry.id));
    const workspace = found.metadata.packages.filter(entry => entry.id === undefined || members.has(entry.id));
    const here = workspace.filter(entry => entry.manifest_path === undefined || resolve(dirname(entry.manifest_path)) === resolve(crate));
    // A crate scaffold hasn't set up: Verus would check nothing in it, so say how to set it up instead of checking it.
    if (here.length && !here.some(verifies))
        return { lines: [`NOT SET UP ${crate}: package ${here.map(entry => entry.name).join(", ")} doesn't set verify = true under [package.metadata.verus], so Verus would check nothing in it. Run pdd-kit tool verus scaffold --crate ${shellWord(crate)}, which sets it up, then run this again.`, expectFile === undefined ? "trust account: NOT JUSTIFIED (no VIR log was read)" : `trust account: DIFFERS from ${expectFile}`], matches: false };
    const lines = [];
    const packages = here.length ? here : workspace.filter(entry => {
        if (verifies(entry))
            return true;
        lines.push(`note: package ${entry.name} doesn't set verify = true under [package.metadata.verus], so Verus checks nothing in it and its account isn't read`);
        return false;
    });
    const note = await toolchainNote(resolve(crate), run);
    if (note !== undefined)
        lines.push(note);
    const root = projectRootOf(crate);
    const all = [];
    // The items of each target's own log that are methods of an impl that target's build compiles and the account trusts
    // as the compiler's (see compilersImpl): compared with a trust list, they need no line.
    const compilersItems = new Set();
    const sources = [];
    const config = await buildConfigProblems(crate, run, environment);
    lines.push(...environment.lines, ...config.lines);
    const problems = [...environment.problems, ...config.problems];
    const buildScripts = [];
    const glue = [];
    let verifiedTargets = 0;
    /** Targets whose Verus run failed (1 to 125) with no verification result counting an error, as when rustc refuses the code, and targets whose verification failed. */
    let refusedTargets = 0;
    let failedTargets = 0;
    const resolved = { sites: [], missing: [], drops: new Set() };
    let complete = true;
    for (const entry of packages) {
        const dir = entry.manifest_path === undefined ? resolve(crate) : dirname(entry.manifest_path);
        const own = [];
        const packageSources = await Promise.all((await rustSources(dir)).sort().map(readSource));
        const buildOnly = listedBuildOnlyAttributes(packageSources);
        const buildOnlyCode = listedBuildOnlyModules(packageSources);
        // The library first: a binary's log also holds the items of the library it uses, which aren't the binary's own.
        const libraryItems = new Set();
        const isLibrary = (target) => target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind));
        for (const target of [...entry.targets ?? []].sort((a, b) => Number(isLibrary(b)) - Number(isLibrary(a)))) {
            const flags = target.kind.some(kind => kind !== "bin" && builtKinds.includes(kind)) ? ["--lib"] : target.kind.includes("bin") ? ["--bin", target.name] : undefined;
            if (target.kind.includes("custom-build") && target.src_path !== undefined) {
                buildScripts.push(resolve(target.src_path));
                const problem = await buildScriptProblem(target.src_path);
                if (problem !== undefined)
                    problems.push(problem);
            }
            if (flags === undefined)
                continue;
            let account = await targetAccount(crate, entry.name, crateNameOf(target.name), flags, run, verusVersion, accountTarget(crate, found.metadata), [], projectRootOf(crate), found.metadata);
            if (account.unreadable !== undefined)
                account = await renamedAccount(crate, entry.name, crateNameOf(target.name), flags, run, verusVersion, found.metadata) ?? account;
            lines.push(...account.lines);
            problems.push(...account.problems ?? []);
            // The crate must verify: a log Verus wrote before it failed is no account of verified code, and Verus writes none
            // for a crate it refuses before its solver runs.
            if ((account.errors ?? 0) === 0 && account.exit !== null && account.exit > 0 && account.exit < 126)
                refusedTargets++;
            if ((account.errors ?? 0) > 0)
                failedTargets++;
            if (account.exit !== 0 || (account.errors ?? 0) > 0)
                problems.push(`NOT VERIFIED ${entry.name} ${flags.join(" ")}: cargo verus verify exits ${account.exit ?? "with no code"}${account.errors === undefined ? "" : ` with ${account.errors} verification error(s)`}${account.items === undefined ? "" : ", so its log accounts for code Verus didn't verify"}: ${lastChars(account.output.trim(), 600)}`);
            if (account.items === undefined)
                complete = false;
            else
                own.push(...account.items);
            if (flags[0] === "--lib")
                for (const item of account.verified ?? [])
                    libraryItems.add(item);
            // A binary whose own crate Verus's log, read whole, shows nothing of (no function, no type, beside its library's)
            // holds no code any proof is about: it is unverified glue, trusted as a whole, and its expansions aren't compared. A
            // library never is: other crates' proofs may rest on it. Each linking attribute in what it builds still needs a
            // TRUSTED attribute of its own in the sources, since it can change what verified code does at link or run time.
            if (flags[0] === "--bin" && account.items !== undefined && account.verified !== undefined && [...account.verified].every(item => libraryItems.has(item))) {
                glue.push(`unverified glue  ${entry.name} ${flags.join(" ")}  the crate ${crateNameOf(target.name)} holds no code Verus verifies (no function or type of its own in Verus's log), so what it compiles is trusted as a whole, and its build isn't compared with what the verifier compiles`);
                const shipped = await plainExpansion(crate, entry.name, flags, run, found.metadata);
                if (shipped.exit_code === 0 && !expansionPrinted(shipped.stdout))
                    problems.push(`UNEXPANDED ${entry.name} ${flags.join(" ")}: the plain build printed no expansion, so its linking attributes can't be counted`);
                else if (shipped.exit_code !== 0)
                    problems.push(`UNEXPANDED ${entry.name} ${flags.join(" ")}: the crate as it ships doesn't expand, so it doesn't build: ${lastChars(shipped.stderr.trim(), 600)}`);
                else {
                    // Each linking attribute it builds is matched with its own TRUSTED site, never a total: a TRUSTED attribute on
                    // an item the build leaves out, or in another target's files, must not stand for another one.
                    if (target.src_path === undefined)
                        problems.push(`UNREAD ${entry.name} ${flags.join(" ")}: cargo metadata names no root file for the binary, so which of the sources it builds, and so which TRUSTED attribute stands for each linking attribute it holds, can't be told`);
                    else
                        for (const reason of unmatchedLinking(shipped.stdout, packageSources, [resolve(target.src_path)]))
                            problems.push(`LINKING ATTRIBUTES IN GLUE ${entry.name} ${flags.join(" ")}: what it builds holds ${reason}`);
                }
                continue;
            }
            // Every trait impl the build compiles is read from its expansion, and each that is trust is placed where it is
            // written, one TRUSTED line per impl. Trust: an impl Verus doesn't verify (by its log, never by where it sits) of a
            // trait Verus knows or rustc uses on its own (a lang item's or an auto trait), and every unsafe impl. An impl
            // rustc's built-in derive writes token for token, from a derive rustc's own record shows is that built-in, is
            // trusted as part of the compiler and needs none; one marked `#[automatically_derived]` that rustc's built-in
            // derive doesn't write is forged.
            const compiled = await compiledImpls(crate, entry.name, crateNameOf(target.name), flags, target.edition ?? "2021", run, found.metadata, packageSources, dir);
            const rustcUses = await langTraits(run, crate);
            if (!("error" in compiled))
                problems.push(...compiled.problems);
            if ("error" in compiled)
                problems.push(`UNEXPANDED ${entry.name} ${flags.join(" ")}: so which impls the build compiles is unknown: ${compiled.error}`);
            else if ("error" in rustcUses)
                problems.push(`UNREAD ${entry.name} ${flags.join(" ")}: so which traits rustc uses on its own is unknown: ${rustcUses.error}`);
            else if (account.vir === undefined)
                problems.push(`UNREAD ${entry.name} ${flags.join(" ")}: Verus's log wasn't read, so which impls it verified is unknown`);
            else {
                const vir = account.vir;
                const where = (source, line) => `${relative(dir, source.path).split(sep).join("/")}:${line}`;
                // Verified: the compiler's own record says Verus checked it. Each impl path in the log whose every method starts
                // inside this impl's exact span (and in no impl written inside it) belongs to it alone; the impl is verified
                // when as many paths belong to it as the expansion has copies of it (one per call of the macro_rules! it is
                // written in), and each copy takes one of its own: of the copy's trait, for its Self type, with a function of
                // any mode, and with as many that run as the copy has. Where it sits, or a line number, never decides.
                const verifiedImpls = new Set();
                const indexes = new Map();
                const spans = compiled.impls.flatMap(impl => impl.site === undefined ? [] : [impl.site]);
                const paths = new Map();
                for (const method of vir.methods) {
                    const path = resolveFile(method.file, dir, root);
                    const source = path === undefined ? undefined : packageSources.find(candidate => candidate.path === path);
                    let owner;
                    if (source !== undefined) {
                        if (!indexes.has(source))
                            indexes.set(source, lineIndex(source.text));
                        const offset = indexes.get(source).offsetOf(method.line, method.column);
                        let innermost;
                        for (const span of spans)
                            if (span.source === source && span.at <= offset && offset < span.stop && (innermost === undefined || span.at > innermost.at))
                                innermost = { index: span.index, at: span.at };
                        owner = innermost?.index;
                    }
                    const entry = paths.get(method.impl) ?? { methods: [], owner, mixed: false };
                    if (entry.methods.length && entry.owner !== owner)
                        entry.mixed = true;
                    entry.methods.push(method);
                    paths.set(method.impl, entry);
                }
                const bySite = new Map();
                for (const impl of compiled.impls)
                    if (impl.site !== undefined)
                        bySite.set(impl.site.index, [...bySite.get(impl.site.index) ?? [], impl]);
                for (const [index, copies] of bySite) {
                    const owned = [...paths.values()].filter(entry => !entry.mixed && entry.owner === index);
                    if (owned.length !== copies.length)
                        continue;
                    const taken = new Set();
                    const matched = copies.filter(copy => {
                        const fit = owned.find(entry => !taken.has(entry)
                            && copy.traits.includes(lastRustSegment(friendlyName(entry.methods[0].trait)))
                            && (entry.methods[0].self === undefined || !/^[A-Za-z_][A-Za-z0-9_:]*$/.test(copy.shown) || friendlyName(entry.methods[0].self) === copy.self)
                            && entry.methods.filter(method => method.exec).length === copy.methods);
                        if (fit !== undefined)
                            taken.add(fit);
                        return fit !== undefined;
                    });
                    if (matched.length === copies.length)
                        for (const copy of copies)
                            verifiedImpls.add(copy);
                }
                const verified = (impl) => verifiedImpls.has(impl);
                const tagsOf = (trait) => {
                    const path = trait.includes("<") ? trait.slice(0, trait.indexOf("<")) : trait;
                    const name = path.split("::").at(-1);
                    return [...new Set([trait, `${name}${trait.slice(path.length)}`, name])];
                };
                const drops = (account.items ?? []).filter(item => item.id === "drop" && !item.ignored);
                for (const drop of drops) {
                    resolved.drops.add(drop.path);
                    const impl = compiled.impls.find(found => found.traits.includes(rustName("Drop")) && found.self === friendlyName(drop.path));
                    if (impl === undefined)
                        resolved.missing.push(`MISSING    drop ${friendlyName(drop.path)}  (rustc finds a Drop impl for it that Verus ignores, and none the build compiles is for it by its full path, so it can't be placed: write it as impl Drop for the type's own name in its own module)`);
                }
                const generated = [];
                const credited = [];
                for (const impl of compiled.impls) {
                    const lang = impl.traits.find(trait => rustcUses.has(trait));
                    const known = impl.traits.find(trait => vir.traits.has(trait));
                    if (!impl.unsafe && lang === undefined && known === undefined)
                        continue;
                    const at = impl.site ?? impl.region;
                    const place = at === undefined ? "" : `  ${where(at.source, at.line)}`;
                    // Trusted as part of the compiler: what rustc's built-in derive writes, token for token, and by rustc's own record
                    // of the build, written by the derive on the type that is that built-in. An impl of a trait rustc's derive
                    // writes whose derive isn't that built-in (another macro of that name, or a macro's `derive`) is `notBuiltin`,
                    // whatever its tokens, and the account names the macro that ran.
                    const builtin = impl.derived && impl.reference !== undefined ? impl.builtin ?? { refused: "rustc's record of the build wasn't read" } : undefined;
                    if (impl.reference === true && builtin !== undefined && "derive" in builtin) {
                        credited.push({ self: impl.self, trait: withoutGenerics(impl.trait).replace(/\s+/g, "").replace(/^::/, ""), path: builtin.source.path, line: builtin.line });
                        generated.push(`compiler-trusted  impl ${impl.trait} for ${impl.shown}${place}  (${builtin.derive} at ${where(builtin.source, builtin.line)} is rustc's built-in ${builtin.macro}, by rustc's own record of the build, and the impl is what it writes, token for token)`);
                        continue;
                    }
                    const notBuiltin = builtin !== undefined && "refused" in builtin ? builtin.refused : undefined;
                    // Forged where a derive's mark can't be a derive's: on an impl whose text a source writes (rustc's derive writes
                    // none there, as a `#[$a]` in a macro_rules! body would hide from a reading of the source), or, when it isn't
                    // the compiler's, on a type whose own definition Verus reads: there Verus reads the mark as a derive's and
                    // takes the impl in or leaves it out by its trait. On any other type, one an external_type_specification gives a
                    // spec among them, Verus treats the impl as it treats any other, so it is a macro's impl like the rest
                    // (typed-builder's, for a UI framework's component; thiserror's Display).
                    if (impl.derived && (impl.site !== undefined || vir.types.has(impl.self))) {
                        problems.push(`FORGED #[automatically_derived] impl ${impl.trait} for ${impl.shown}${place}: ${impl.site !== undefined ? "a source writes this impl's text (a macro_rules! body's `#[$attribute]` among them), and only rustc's derive may mark an impl so" : notBuiltin !== undefined ? `${impl.reference === true ? "its tokens are what rustc's built-in derive writes, but" : "rustc's built-in derive on the type's definition doesn't write it, token for token, and"} the derive that writes it isn't that built-in (${notBuiltin}), and only rustc's built-in derive may mark an impl so on a type Verus reads` : "rustc's own derive on the type's definition doesn't write it, token for token, so a macro wrote it and marked it as a derive's"}`);
                        continue;
                    }
                    if (!impl.unsafe && verified(impl))
                        continue;
                    const what = impl.unsafe ? `unsafe impl ${impl.trait} for ${impl.shown}, an axiom whatever its trait` : `trait impl ${impl.trait} for ${impl.shown}, ${lang !== undefined ? "a trait rustc uses on its own" : "a trait Verus knows"}, which Verus doesn't verify${notBuiltin === undefined ? "" : `, written by a derive that isn't rustc's built-in (${notBuiltin})`}`;
                    if (at === undefined) {
                        resolved.missing.push(`MISSING    ${what}  (a ${impl.derived ? "derive" : "macro"} wrote it, and nothing places it where a TRUSTED comment can sit: write the impl by hand, with its comment)`);
                        continue;
                    }
                    resolved.sites.push({ label: what, source: at.source, line: at.line, item: `impl ${impl.trait} for ${impl.shown}${impl.site === undefined ? "" : ` #${impl.site.index}`}`, tags: tagsOf(impl.trait) });
                }
                if (generated.length)
                    lines.push(`--- ${generated.length} impl(s) rustc's built-in derives write, trusted as part of the compiler, so they need no TRUSTED comment`, ...generated);
                for (const item of compilersItemsOf(account.items ?? [], account.implNames, credited, dir, root))
                    compilersItems.add(item);
                // Every impl Verus's log lists as one it doesn't check of a trait it knows is among those read here: the build
                // compiles at least as many impls of that trait that Verus doesn't verify.
                const listed = new Map();
                for (const item of account.items ?? []) {
                    if (item.ignored || item.trait === undefined || item.id !== "external")
                        continue;
                    const trait = lastRustSegment(friendlyName(item.trait));
                    if (!listed.has(trait))
                        listed.set(trait, new Set());
                    listed.get(trait).add(parentPath(item.path));
                }
                for (const [trait, owners] of listed) {
                    const read = compiled.impls.filter(impl => impl.traits.includes(trait) && !verified(impl)).length;
                    if (read < owners.size)
                        resolved.missing.push(`MISSING    ${owners.size} impl(s) of ${trait} that Verus lists and doesn't check, and the build's expansion shows ${read} it doesn't verify, so some can't be placed`);
                }
            }
            // A target counts as verified only when Verus's log holds a function or a type of its own: a library whose every
            // item sits outside verus! has nothing an account could be about.
            if ([...account.verified ?? []].some(item => flags[0] === "--lib" || !libraryItems.has(item)))
                verifiedTargets++;
            const besideLibrary = flags[0] === "--bin" && (entry.targets ?? []).some(other => other.kind.some(kind => kind !== "bin" && builtKinds.includes(kind)));
            const expansion = await compareExpansions(crate, entry.name, flags, run, found.metadata, buildOnly, account.ghost === undefined ? undefined : { crate: crateNameOf(target.name), ghost: account.ghost, traits: account.ghostTraits ?? new Set(), ...target.edition === undefined ? {} : { edition: target.edition }, ...target.src_path === undefined ? {} : { root: resolve(target.src_path) } }, besideLibrary, buildOnlyCode);
            lines.push(...expansion.lines);
            problems.push(...expansion.problems);
        }
        all.push(...own);
        sources.push(...packageSources);
        const rootTarget = (entry.targets ?? []).find(target => target.kind.includes("lib")) ?? (entry.targets ?? []).find(target => target.kind.includes("bin"));
        const specDir = rootTarget?.src_path === undefined ? join(dir, "src") : dirname(rootTarget.src_path);
        const specFiles = packageSources.map(source => source.path).filter(path => path === join(specDir, `${specModuleName}.rs`) || path.startsWith(`${join(specDir, specModuleName)}${sep}`));
        if (specFiles.length) {
            for (const item of own) {
                if (!outsideSpecs.has(item.id))
                    continue;
                const path = resolveFile(item.file, dir, root);
                if (path === undefined || !specFiles.includes(path))
                    problems.push(`OUTSIDE THE SPEC MODULE ${item.id} ${friendlyName(item.path)}  ${item.file}:${item.line}  (a spec of code outside verus! goes in ${relative(dir, join(specDir, `${specModuleName}.rs`)).split(sep).join("/")}, the one place for it: Verus refuses a second spec of one type, and two plans writing one each pass alone and break the crate together)`);
            }
            for (const source of packageSources.filter(source => specFiles.includes(source.path))) {
                if (/\bmacro_rules\s*!|#\s*\[\s*macro_export\b/.test(source.code))
                    problems.push(`MACRO IN THE SPEC MODULE ${relative(dir, source.path).split(sep).join("/")}: a macro defined there writes its specs wherever it is called, out of the one place for them`);
            }
            // A trait's spec with no method leaves no item in Verus's log, so its place is read from the source.
            for (const source of packageSources.filter(source => !specFiles.includes(source.path))) {
                for (const match of source.code.matchAll(/#\s*\[\s*verifier\s*(?:::|\()\s*external_trait_specification\b/g))
                    problems.push(`OUTSIDE THE SPEC MODULE external_trait_specification  ${relative(dir, source.path).split(sep).join("/")}:${source.code.slice(0, match.index).split("\n").length}  (a spec of code outside verus! goes in ${relative(dir, join(specDir, `${specModuleName}.rs`)).split(sep).join("/")}, the one place for it)`);
            }
        }
        const tests = await proofTests(dir, entry, packageSources, run, verusVersion, found.metadata);
        lines.push(...tests.lines);
        problems.push(...tests.problems);
        if (!tests.complete)
            complete = false;
        // What the tests' logs add: the items of test code, and of anything else only test builds compile.
        // A test build's item of a path a production item has is left out as that item, but not as one of the compiler's:
        // that build's impl at the path is another compilation's, so it keeps its own line.
        const seen = new Set(all.filter(item => !compilersItems.has(item)).map(item => `${item.id} ${item.path}`));
        for (const item of tests.items)
            if (!seen.has(`${item.id} ${item.path}`)) {
                seen.add(`${item.id} ${item.path}`);
                all.push(item);
            }
    }
    if (!lines.length)
        return { lines: [`${crate} builds no library or binary crate.`], matches: false };
    // An account with nothing verified holds no assumption only because there is nothing to check: it fails, never passes.
    if (verifiedTargets === 0 && complete)
        problems.push(`NOTHING VERIFIED ${crate}: no target of it holds a function or a type of its own that Verus verifies, so its account has nothing to hold`);
    const declared = all.filter(item => outsideSpecs.has(item.id));
    if (declared.length)
        lines.push("--- outside specs the crate declares (a plan reuses these and never declares one again)", ...declared.map(item => `declared   ${item.id} ${friendlyName(item.path)}`));
    if (glue.length)
        lines.push(`--- ${glue.length} target(s) of unverified glue, trusted as a whole`, ...glue);
    if (problems.length)
        lines.push(`--- ${problems.length} place(s) that make the account fail whatever its comments or list say`, ...problems);
    const ignored = all.filter(item => item.ignored);
    if (ignored.length)
        lines.push(`--- ${ignored.length} item(s) Verus ignores, which verified code can't call without a contract and so need no TRUSTED comment`);
    const refusal = refusedTargets > 0 && failedTargets === 0 ? { refused: true } : {};
    if (expectFile !== undefined) {
        const expected = await readFile(resolve(expectFile), "utf8").catch(() => undefined);
        if (expected === undefined)
            lines.push(`--- ${expectFile} can't be read, so nothing was compared`, `trust account: DIFFERS from ${expectFile}`);
        else if (!complete)
            lines.push(`--- a VIR log above couldn't be read, so the trust account is incomplete`, `trust account: DIFFERS from ${expectFile}`);
        else {
            const compared = compareTrust(all.filter(item => !compilersItems.has(item)), expected, expectFile);
            if (problems.length && compared.at(-1) === trustMatches(expectFile))
                compared[compared.length - 1] = `trust account: DIFFERS from ${expectFile}`;
            lines.push(...compared);
        }
        const matches = lines.at(-1) === trustMatches(expectFile);
        return { lines, matches, ...matches ? {} : refusal };
    }
    // A file Verus places an item in, under the project but outside the crate's folder (a #[path] module), is read too.
    const known = new Set(sources.map(source => source.path));
    for (const item of all) {
        if (item.ignored || item.trait !== undefined)
            continue;
        const path = resolveFile(item.file, resolve(crate), root);
        if (path === undefined || known.has(path))
            continue;
        known.add(path);
        const source = await readSource(path).catch(() => undefined);
        if (source !== undefined)
            sources.push(source);
    }
    // A listed file or folder that holds no source read here would leave nothing to hold to its comments: a typo, or a
    // file a plan names that moved, fails, as justify decides what a file owns.
    const read = sources.map(source => source.path);
    const unread = (files ?? []).filter(file => {
        const path = [...absoluteFiles(crate, [file])][0];
        return !read.some(source => source === path || (path.endsWith(sep) && source.startsWith(path)));
    });
    const listed = read.filter(path => path.startsWith(`${resolve(crate)}${sep}`)).map(path => relative(crate, path).split(sep).join("/")).sort();
    for (const file of unread)
        lines.push(`FILES      ${file} names no source the account read, so no TRUSTED comment was checked for it. The crate's sources: ${listed.slice(0, 20).join(", ")}${listed.length > 20 ? `, and ${listed.length - 20} more` : ""}`);
    const justified = justify(all, sources, resolve(crate), root, files === undefined ? undefined : absoluteFiles(crate, files), buildScripts, resolved, complete);
    lines.push(`--- every assumption and where its reason is written${files === undefined ? "" : `, for the files ${files.join(", ")}`}`, ...justified.lines);
    const ok = complete && !problems.length && !unread.length && justified.missing === 0 && justified.stray === 0;
    lines.push(ok ? trustJustified : `trust account: NOT JUSTIFIED${complete ? "" : " (a VIR log couldn't be read)"}`);
    return { lines, matches: ok, ...ok ? {} : refusal };
}
/** Runs a command the way the committed script does, with Node's own `spawn`. */
const spawnCommand = (argv, options) => new Promise(done => {
    const env = options.clean ? { ...options.env } : { ...process.env, ...options.env };
    // On Windows Node looks for a program named by its bare name in the folder it runs in before PATH, and so does what that
    // program starts by name unless NoDefaultCurrentDirectoryInExePath is set: there the program is found here, in the
    // command's own PATH folders that name their drive or share (never an empty or relative entry, which names the folder
    // the runner is in), and the variable is set.
    const windows = process.platform === "win32";
    const pathName = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0];
    const folders = (pathName === undefined ? "" : env[pathName] ?? "").split(";").filter(folder => /^([A-Za-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/.test(folder));
    // The extensions as onPath reads them from the whole environment: PATHEXT by whichever spelling comes first.
    const extensions = Object.keys(env).find(name => name.toUpperCase() === "PATHEXT");
    const program = !windows || /[\\/:]/.test(argv[0]) ? argv[0] : folders.length ? onPath(argv[0], { PATH: folders.join(";"), PATHEXT: extensions === undefined ? undefined : env[extensions] }, "win32") : undefined;
    if (program === undefined) {
        const missing = `${argv[0]} isn't on the command's PATH, so it wasn't started`;
        return done({ exit_code: null, stdout: "", stderr: missing, timed_out: false, error: missing });
    }
    if (windows) {
        for (const name of Object.keys(env))
            if (name.toUpperCase() === "NODEFAULTCURRENTDIRECTORYINEXEPATH")
                delete env[name];
        env.NoDefaultCurrentDirectoryInExePath = "1";
    }
    const child = spawn(program, argv.slice(1), { cwd: options.cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    const stdout = [];
    const stderr = [];
    let timedOut = false;
    const timer = options.timeoutMs === undefined ? undefined : setTimeout(() => {
        timedOut = true;
        child.kill("SIGKILL");
    }, options.timeoutMs);
    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    const finish = (code, error) => {
        clearTimeout(timer);
        done({ exit_code: code, stdout: Buffer.concat(stdout).toString("utf8"), stderr: `${Buffer.concat(stderr).toString("utf8")}${error ? error.message : ""}`, timed_out: timedOut, ...error === undefined ? {} : { error: error.message } });
    };
    child.on("error", error => finish(null, error));
    child.on("close", code => finish(code));
});
/** How the committed gate is called for Verus. */
const verusGateCall = "node .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]";
const verusGateUsage = `usage: ${verusGateCall}`;
/** Why a --files with no file in it is refused: it would limit the check to nothing. */
const noFiles = "--files names no file: list the files the check is limited to, separated by commas";
/** Why --files and --expect together are refused: a trust list is compared with the whole crate's account, so --files would limit nothing. */
const filesWithExpect = "--files and --expect can't be given together: --expect compares the whole crate's account with the trust list, so --files would limit nothing";
/**
 * The options of `node trust-gate.mjs verus`: `--crate <dir>`, `--files <file,...>` (the files one plan owns, relative to the
 * crate) and `--expect <file>` (a trust list, as the earlier layout keeps one), each as two words or as `--name=value`.
 * `--help` or `-h` by itself asks for the usage, and anywhere else is a mistake. Anything else, a missing or empty value,
 * or an option given twice is a mistake to stop on.
 */
function verusGateOptions(args) {
    if (args.length === 1 && (args[0] === "--help" || args[0] === "-h"))
        return { help: true };
    // The gate's 0 means it checked: a help word in a call that checks something is a mistake, never a pass.
    const help = args.find(arg => arg === "--help" || arg === "-h");
    if (help !== undefined)
        return { error: `${help} asks for the usage alone: give it by itself, never in a call that checks something` };
    const values = new Map();
    for (let index = 0; index < args.length; index++) {
        const arg = args[index];
        const equals = arg.indexOf("=");
        const name = equals === -1 ? arg : arg.slice(0, equals);
        if (name !== "--expect" && name !== "--crate" && name !== "--files")
            return { error: arg.startsWith("-") ? `${name} isn't an option of trust-gate.mjs verus` : `trust-gate.mjs verus takes no argument ${JSON.stringify(arg)}` };
        const value = equals === -1 ? args[++index] : arg.slice(equals + 1);
        if (value === undefined || value === "" || (equals === -1 && value.startsWith("-")))
            return { error: `${name} needs a value` };
        if (values.has(name))
            return { error: `${name} is given twice` };
        values.set(name, value);
    }
    const expect = values.get("--expect");
    const crate = values.get("--crate");
    const files = values.get("--files")?.split(",").map(file => file.trim()).filter(Boolean);
    if (files !== undefined && !files.length)
        return { error: noFiles };
    if (files !== undefined && expect !== undefined)
        return { error: filesWithExpect };
    return { ...expect === undefined ? {} : { expect }, ...crate === undefined ? {} : { crate }, ...files === undefined ? {} : { files } };
}
/**
 * Names the Z3 of the Verus release bundle in `folder` in VERUS_Z3_PATH, for every `cargo verus` this process starts,
 * unless one is named already or the bundle has none. `verus` names it for its driver itself when it is unset, and the
 * driver records the name among the inputs of every crate it builds, so a Cargo that has it unset finds every crate,
 * vstd among them, changed on every run and verifies it again; with it named, a crate nothing changed in stays fresh.
 */
function nameVerusZ3(folder) {
    const z3 = join(folder, process.platform === "win32" ? "z3.exe" : "z3");
    if (!process.env.VERUS_Z3_PATH && existsSync(z3))
        process.env.VERUS_Z3_PATH = z3;
}
/** The release `verus --version`, run with `run`, names, or why there is none. */
async function installedVerus(cwd, run) {
    const result = await run(["verus", "--version"], { cwd, timeoutMs: quickTimeoutMs });
    const version = /^\s*Version:\s*(\S+)/m.exec(result.stdout)?.[1];
    if (result.exit_code === 0 && version !== undefined)
        return { version };
    return { problem: result.exit_code === null && !result.timed_out ? "there is no verus on PATH" : `\`verus --version\` printed no version (exit ${result.exit_code ?? "none"}): ${lastChars(`${result.stdout}${result.stderr}`.trim(), 300)}` };
}
/**
/**
 * What `node trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]` does: checks that the
 * Verus the account runs is `release`, the one the script was written for, prints the trust account of the crate
 * (`--crate`, else the current folder) and returns 0 only when it is justified, or matches the list `--expect` names. A
 * mistake in its arguments, or a crate folder that isn't there, returns 2 and runs nothing; a Verus of another release,
 * or none, returns 1. `--help` by itself prints the usage and returns 0, running nothing.
 */
async function checkTrust(args, release) {
    const verusVersion = release.version;
    const options = verusGateOptions(args);
    if ("error" in options) {
        process.stderr.write(`trust-gate.mjs verus: ${options.error}.\n${verusGateUsage}\n`);
        return 2;
    }
    if ("help" in options) {
        process.stdout.write(`${verusGateUsage}\n`);
        return 0;
    }
    const crate = resolve(options.crate ?? process.cwd());
    if (!(await stat(crate).catch(() => undefined))?.isDirectory()) {
        process.stderr.write(`trust-gate.mjs verus: --crate ${crate} isn't a folder.\n${verusGateUsage}\n`);
        return 2;
    }
    const { run, environment } = accountRunner(crate, spawnCommand, verusVersion);
    const noVerus = missingVerus(environment, release);
    if (noVerus !== undefined) {
        process.stderr.write(`trust-gate.mjs verus reads the VIR log of Verus ${verusVersion}, and ${noVerus.why}, so it compared nothing. ${noVerus.fix}\n`);
        return 1;
    }
    const verus = await installedVerus(process.cwd(), run);
    if ("problem" in verus || verus.version !== verusVersion) {
        const program = accountVerus(environment);
        const found = "problem" in verus ? verus.problem : `the Verus on PATH${program === undefined ? "" : `, ${program},`} is ${verus.version}`;
        process.stderr.write(`trust-gate.mjs verus reads the VIR log of Verus ${verusVersion}, and ${found}, so it compared nothing. Install Verus ${verusVersion} in pdd-kit's tools folder, outside the checkout, with the command below, which checks the release's SHA-256 before it unpacks anything, and take the Verus of another release off PATH: the check finds the tools folder's itself when PATH has no verus. Or write trust-gate.mjs again with \`pdd-kit tool verus trust-gate\` from the pdd-kit whose Verus is the one CI installs, and commit it. To install:\n  ${verusInstallLines(release, `${process.platform}-${process.arch}`).join("; ")}\n`);
        return 1;
    }
    const account = await trustAccount(crate, options.expect, spawnCommand, release, options.files);
    process.stdout.write(`${account.lines.join("\n")}\n`);
    return account.matches ? 0 : 1;
}
return { cargoPackages, accountTarget, accountTargetProblem, accountFolders, cutShort, logDrift, specModuleName, specModulePaths, itemMarkPlaces, langTraits, refutedItems, judgeRefute, refuteTargets, refuteRuns, refuteNameProblem, buildEnvironment, verusBundleName, verusPlatforms, verusInstallLines, verusToolsBundle, missingVerus, accountRunner, onPath, buildConfigProblems, configEntries, trustJustified, trustAccount, spawnCommand, verusGateCall, noFiles, filesWithExpect, verusGateOptions, nameVerusZ3, checkTrust };
})();

const verusGateModule = module_backends_verus_account;
return verusGateModule;
})();

const served = ["lemmascript","verus"];
const usage = "node .github/pdd-kit/trust-gate.mjs lemmascript [--root <dir>] [--audit <PddKitAudit.lean>] <file.ts>...\nnode .github/pdd-kit/trust-gate.mjs verus [--crate <dir>] [--files <file,...>] [--expect <trusted.txt>]";
const [backend, ...rest] = process.argv.slice(2);
if ((backend === "--help" || backend === "-h") && !rest.length) console.log(`usage: ${usage.replaceAll("\n", "\n       ")}`);
else if (backend === "--help" || backend === "-h") {
  console.error(`${backend} asks for the usage alone: give it by itself, or right after the backend, never in a call that checks something.\nusage: ${usage.replaceAll("\n", "\n       ")}`);
  process.exitCode = 2;
}
else if (backend === "verus") process.exitCode = await verusGate.checkTrust(rest, {"version":"0.2026.11.29.f823b28","sha256":{"linux-x64":"1cb9ec46bb68674a46697f1abb50b2471eda7bd91604cc5fca616821678acb16","linux-arm64":"04d4734090552428266cf1b15435f0b604603c4b9ec02dbb1dd1120e62bc3e09","darwin-arm64":"ba1f2414ad310b244e5ce69d92346cce69f63d03a3ebb74e452f5e064335e45d","darwin-x64":"41e7fc6f9b479404c2b62eaaa3ba3ea818e0b5aa7841afb51cafc5419f2d989c","win32-x64":"40e564b0cb5d2407185a1f0a8c5598734ca2c13878284b53b055fe9cc13002e4","win32-arm64":"8d693ef5bcbd53623bf91251f98807dd63fa3f30a5b9e6555f43ddf71877e34e"}});
else if (served.includes(backend) || (backend === "pulse-csharp-files" && served.includes("pulse-csharp"))) {
  const gateResult = await kitGate.trustGate(process.argv.slice(2), decodeURIComponent(new URL("./PddKitAudit.lean", import.meta.url).pathname));
  if (gateResult.exitCode === 2) console.error(gateResult.text);
  else console.log(gateResult.text);
  process.exitCode = gateResult.exitCode;
} else {
  const add = ["lemmascript","pulse-c","pulse-csharp","verus"].includes(backend) ? ` Add it with \`pdd-kit tool ${backend} trust-gate\` and commit the file it writes.` : "";
  console.error(`${backend === undefined ? "trust-gate.mjs needs the backend to check first." : `trust-gate.mjs serves ${served.join(", ")}, not ${backend}.${add}`}\nusage: ${usage.replaceAll("\n", "\n       ")}`);
  process.exitCode = 2;
}
